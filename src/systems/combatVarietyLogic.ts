import type {
  ArrowAmmoSpec,
  InventorySlot,
  ItemData,
  MinionTypeId,
  PlayableElementId,
  Rarity,
} from '../data/types';

/**
 * v3.4.0 Pure Combat Variety & Combo Logic (Phaser / DOM independent).
 * Covers:
 * - 3-hit melee combo progression (0.70s reset window, 1.00x / 1.06x / 1.28x finisher)
 * - Boomerang outward + curved return trajectory & max airborne cap
 * - Yoyo spring-tether cursor tracking & timed/release retraction
 * - Special arrow selection (Hotbar -> Main inventory order)
 * - Summoner minion slot capacity (quality-scaled 1..3) & nearest target AI selection
 */

export const MELEE_COMBO_WINDOW_MS = 700;
export const DEFAULT_YOYO_HIT_INTERVAL_SEC = 0.3;
export const MINION_POOL_CAPACITY = 4;
export const MINION_HARD_ACTIVE_CAP = 3;
export const MINION_TARGET_SEARCH_RADIUS_PX = 300;
export const MINION_LEASH_TELEPORT_RADIUS_PX = 420;

export type MeleeComboStep = 1 | 2 | 3;

export interface MeleeComboState {
  readonly step: 0 | MeleeComboStep;
  readonly lastSwingAtMs: number;
}

export interface MeleeComboAdvanceResult {
  readonly nextState: MeleeComboState;
  readonly step: MeleeComboStep;
  readonly damageMultiplier: number;
  readonly arcWidthMultiplier: number;
  readonly knockbackMultiplier: number;
  readonly reverseArc: boolean;
  readonly isFinisher: boolean;
  readonly hitstopMs: number;
  readonly shakeIntensity: number;
  readonly labelSuffix: string;
}

export function createInitialMeleeComboState(): MeleeComboState {
  return { step: 0, lastSwingAtMs: -1_000_000 };
}

/**
 * Advances a 3-hit melee combo within a 0.70s (700ms) window:
 * - Step 1: 1.00x damage, standard swing arc
 * - Step 2: 1.06x damage, fast reverse-angle slash
 * - Step 3 (Finisher): 1.28x damage, +25% arc width, +40% knockback, 35ms hit-stop & combo_finisher SFX
 */
export function advanceMeleeCombo(
  state: MeleeComboState,
  nowMs: number,
  windowMs: number = MELEE_COMBO_WINDOW_MS
): MeleeComboAdvanceResult {
  const withinWindow =
    state.step > 0 && nowMs >= state.lastSwingAtMs && nowMs - state.lastSwingAtMs <= windowMs;

  const nextStep: MeleeComboStep =
    !withinWindow || state.step === 3 ? 1 : state.step === 1 ? 2 : 3;

  const nextState: MeleeComboState = {
    step: nextStep,
    lastSwingAtMs: nowMs,
  };

  if (nextStep === 2) {
    return {
      nextState,
      step: 2,
      damageMultiplier: 1.06,
      arcWidthMultiplier: 1.04,
      knockbackMultiplier: 1.05,
      reverseArc: true,
      isFinisher: false,
      hitstopMs: 0,
      shakeIntensity: 0,
      labelSuffix: 'II',
    };
  }

  if (nextStep === 3) {
    return {
      nextState,
      step: 3,
      damageMultiplier: 1.28,
      arcWidthMultiplier: 1.25,
      knockbackMultiplier: 1.4,
      reverseArc: false,
      isFinisher: true,
      hitstopMs: 35,
      shakeIntensity: 0.0032,
      labelSuffix: 'BİTİRİCİ!',
    };
  }

  return {
    nextState,
    step: 1,
    damageMultiplier: 1.0,
    arcWidthMultiplier: 1.0,
    knockbackMultiplier: 1.0,
    reverseArc: false,
    isFinisher: false,
    hitstopMs: 0,
    shakeIntensity: 0,
    labelSuffix: '',
  };
}

/**
 * High-quality (Epic / Legendary / Mythic) boomerangs allow 2 airborne boomerangs at once;
 * Common..Rare allow 1 airborne boomerang at a time.
 */
export function resolveMaxAirborneBoomerangs(effectiveRarity: Rarity): 1 | 2 {
  if (
    effectiveRarity === 'epic' ||
    effectiveRarity === 'legendary' ||
    effectiveRarity === 'mythic'
  ) {
    return 2;
  }
  return 1;
}

export interface BoomerangMotionState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly traveledPx: number;
  readonly maxRangePx: number;
  readonly returnSpeedPxPerSec: number;
  readonly returning: boolean;
  readonly spinRad: number;
}

export interface BoomerangStepResult {
  readonly next: BoomerangMotionState;
  readonly caughtByPlayer: boolean;
  readonly justSwitchedToReturn: boolean;
}

/**
 * Steps boomerang kinematics:
 * - Outward phase travels up to `maxRangePx` (or switches early on hit/block).
 * - Return phase smoothly curves velocity toward player's current position and catches within 16px.
 */
export function stepBoomerangMotion(
  state: BoomerangMotionState,
  playerX: number,
  playerY: number,
  dtSec: number,
  forceReturn: boolean = false
): BoomerangStepResult {
  const safeDt = Math.min(0.05, Math.max(0, dtSec));
  let returning = state.returning;
  let justSwitchedToReturn = false;

  if (!returning && (forceReturn || state.traveledPx >= state.maxRangePx)) {
    returning = true;
    justSwitchedToReturn = true;
  }

  let vx = state.vx;
  let vy = state.vy;
  let x = state.x;
  let y = state.y;
  let traveledPx = state.traveledPx;

  if (!returning) {
    const progress = state.maxRangePx > 0 ? Math.min(1, traveledPx / state.maxRangePx) : 1;
    // Slight deceleration near apex for crisp boomerang hang-time
    const speedFactor = progress > 0.72 ? Math.max(0.45, 1 - (progress - 0.72) * 1.8) : 1;
    const dx = vx * speedFactor * safeDt;
    const dy = vy * speedFactor * safeDt;
    x += dx;
    y += dy;
    traveledPx += Math.hypot(dx, dy);

    if (traveledPx >= state.maxRangePx) {
      returning = true;
      justSwitchedToReturn = true;
    }
  } else {
    const toX = playerX - x;
    const toY = playerY - y;
    const distToPlayer = Math.hypot(toX, toY);
    if (distToPlayer <= 16) {
      return {
        next: {
          ...state,
          x: playerX,
          y: playerY,
          vx: 0,
          vy: 0,
          returning: true,
          spinRad: state.spinRad + safeDt * 22,
        },
        caughtByPlayer: true,
        justSwitchedToReturn,
      };
    }

    const desiredVx = (toX / distToPlayer) * state.returnSpeedPxPerSec;
    const desiredVy = (toY / distToPlayer) * state.returnSpeedPxPerSec;
    const steer = Math.min(1, safeDt * 12);
    vx = vx + (desiredVx - vx) * steer;
    vy = vy + (desiredVy - vy) * steer;

    // Ensure steady closing speed only once velocity is directed toward the player
    const speed = Math.hypot(vx, vy);
    const movingTowardPlayer = vx * toX + vy * toY > 0;
    const minReturnSpeed = state.returnSpeedPxPerSec * 0.65;
    if (movingTowardPlayer && speed > 0.001 && speed < minReturnSpeed) {
      const scale = minReturnSpeed / speed;
      vx *= scale;
      vy *= scale;
    }

    const stepX = vx * safeDt;
    const stepY = vy * safeDt;
    const stepDist = Math.hypot(stepX, stepY);
    x += stepX;
    y += stepY;

    const postDist = Math.hypot(playerX - x, playerY - y);
    if (postDist <= 16 || (movingTowardPlayer && stepDist >= distToPlayer)) {
      return {
        next: {
          ...state,
          x: playerX,
          y: playerY,
          vx,
          vy,
          returning: true,
          spinRad: state.spinRad + safeDt * 22,
        },
        caughtByPlayer: true,
        justSwitchedToReturn,
      };
    }
  }

  return {
    next: {
      ...state,
      x,
      y,
      vx,
      vy,
      traveledPx,
      returning,
      spinRad: state.spinRad + safeDt * 22,
    },
    caughtByPlayer: false,
    justSwitchedToReturn,
  };
}

export interface YoyoMotionState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly elapsedSec: number;
  readonly maxDurationSec: number;
  readonly tetherRangePx: number;
  readonly followSpring: number;
  readonly retracting: boolean;
  readonly spinRad: number;
}

export interface YoyoStepResult {
  readonly next: YoyoMotionState;
  readonly returnedToHand: boolean;
}

/**
 * Steps Terraria-style yoyo spring tether physics:
 * - While `holdingPrimary` and `elapsedSec < maxDurationSec`, springs toward cursor clamped inside `tetherRangePx`.
 * - Once released or duration expires, rapidly retracts straight back to the player's hand.
 */
export function stepYoyoMotion(
  state: YoyoMotionState,
  handX: number,
  handY: number,
  cursorX: number,
  cursorY: number,
  holdingPrimary: boolean,
  dtSec: number
): YoyoStepResult {
  const safeDt = Math.min(0.05, Math.max(0, dtSec));
  const elapsedSec = state.elapsedSec + safeDt;
  const retracting = state.retracting || !holdingPrimary || elapsedSec >= state.maxDurationSec;

  if (retracting) {
    const toX = handX - state.x;
    const toY = handY - state.y;
    const dist = Math.hypot(toX, toY);
    const retractSpeed = 480;
    if (dist <= 14 || dist <= retractSpeed * safeDt) {
      return {
        next: {
          ...state,
          x: handX,
          y: handY,
          vx: 0,
          vy: 0,
          elapsedSec,
          retracting: true,
          spinRad: state.spinRad + safeDt * 28,
        },
        returnedToHand: true,
      };
    }
    const vx = (toX / dist) * retractSpeed;
    const vy = (toY / dist) * retractSpeed;
    return {
      next: {
        ...state,
        x: state.x + vx * safeDt,
        y: state.y + vy * safeDt,
        vx,
        vy,
        elapsedSec,
        retracting: true,
        spinRad: state.spinRad + safeDt * 28,
      },
      returnedToHand: false,
    };
  }

  // Clamp cursor target to tether range from player hand
  let targetDx = cursorX - handX;
  let targetDy = cursorY - handY;
  const targetDist = Math.hypot(targetDx, targetDy);
  if (targetDist > state.tetherRangePx && targetDist > 0.001) {
    const scale = state.tetherRangePx / targetDist;
    targetDx *= scale;
    targetDy *= scale;
  }
  const desiredX = handX + targetDx;
  const desiredY = handY + targetDy;

  const springK = Math.max(6, state.followSpring);
  const damping = Math.exp(-springK * 0.72 * safeDt);
  let vx = (state.vx + (desiredX - state.x) * springK * 4.2 * safeDt) * damping;
  let vy = (state.vy + (desiredY - state.y) * springK * 4.2 * safeDt) * damping;

  const maxSpeed = 520;
  const speed = Math.hypot(vx, vy);
  if (speed > maxSpeed) {
    const s = maxSpeed / speed;
    vx *= s;
    vy *= s;
  }

  let nextX = state.x + vx * safeDt;
  let nextY = state.y + vy * safeDt;

  // Enforce hard tether radius so moving player pulls yoyo cleanly with the string
  const postDx = nextX - handX;
  const postDy = nextY - handY;
  const postDist = Math.hypot(postDx, postDy);
  if (postDist > state.tetherRangePx && postDist > 0.001) {
    const clampScale = state.tetherRangePx / postDist;
    nextX = handX + postDx * clampScale;
    nextY = handY + postDy * clampScale;
  }

  return {
    next: {
      ...state,
      x: nextX,
      y: nextY,
      vx,
      vy,
      elapsedSec,
      retracting: false,
      spinRad: state.spinRad + safeDt * 28,
    },
    returnedToHand: false,
  };
}

export const SPECIAL_ARROW_SPECS: Readonly<Record<string, ArrowAmmoSpec>> = Object.freeze({
  arrow_fire: Object.freeze({
    bonusDamage: 6,
    speedMultiplier: 1.05,
    pierceCount: 0,
    element: 'fire',
    statusEffectId: 'burning',
    statusDurationMs: 4200,
    statusPower: 6,
    effectLabel: 'Yanma + Kıvılcım',
    accentHex: '#fb923c',
  }),
  arrow_frost: Object.freeze({
    bonusDamage: 5,
    speedMultiplier: 1.04,
    pierceCount: 0,
    element: 'frost',
    statusEffectId: 'chilled',
    statusDurationMs: 4000,
    statusPower: 28,
    effectLabel: 'Yavaşlatma / Donma',
    accentHex: '#7dd3fc',
  }),
  arrow_pierce: Object.freeze({
    bonusDamage: 8,
    speedMultiplier: 1.24,
    pierceCount: 2,
    effectLabel: '2 Düşman Delme · Hızlı',
    accentHex: '#e2e8f0',
  }),
  arrow_lightning: Object.freeze({
    bonusDamage: 9,
    speedMultiplier: 1.18,
    pierceCount: 0,
    element: 'lightning',
    statusEffectId: 'shocked',
    statusDurationMs: 3600,
    statusPower: 22,
    chainLightningCount: 1,
    chainLightningRadiusPx: 120,
    chainDamageRatio: 0.72,
    effectLabel: 'Zincir Yıldırım (+1 Hedef)',
    accentHex: '#facc15',
  }),
  arrow_wood: Object.freeze({
    bonusDamage: 2,
    speedMultiplier: 1.0,
    pierceCount: 0,
    effectLabel: 'Standart Ok',
    accentHex: '#d6d3d1',
  }),
});

export interface SelectedAmmoArrowResult {
  readonly container: 'ammo' | 'hotbar' | 'main';
  readonly slotIndex: number;
  readonly itemId: string;
  readonly itemName: string;
  readonly iconKey: string;
  readonly totalCount: number;
  readonly spec: ArrowAmmoSpec;
}

/**
 * Selects the first available arrow ammo scanning:
 * 1) 4-slot Ammo Quiver (ammoSlots[0..3], top-to-bottom),
 * 2) Hotbar (left-to-right),
 * 3) Main inventory.
 * Returns null if player has no arrow items (bows fall back to basic unlimited arrows without softlocking).
 */
export function selectBestAmmoArrow(
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  resolveItem: (itemId: string) => ItemData | undefined,
  ammoSlots?: ReadonlyArray<InventorySlot | null>
): SelectedAmmoArrowResult | null {
  let firstMatch: {
    container: 'ammo' | 'hotbar' | 'main';
    slotIndex: number;
    itemId: string;
    itemDef: ItemData;
    spec: ArrowAmmoSpec;
  } | null = null;

  const inspectList = (
    list: ReadonlyArray<InventorySlot | null> | undefined,
    container: 'ammo' | 'hotbar' | 'main'
  ) => {
    if (!list) {
      return;
    }
    for (let i = 0; i < list.length; i += 1) {
      const slot = list[i];
      if (!slot || slot.count <= 0) {
        continue;
      }
      const def = resolveItem(slot.itemId);
      if (!def) {
        continue;
      }
      const isArrow = def.ammoType === 'arrow' || SPECIAL_ARROW_SPECS[def.id] !== undefined;
      if (!isArrow) {
        continue;
      }
      const spec = def.arrowSpec ?? SPECIAL_ARROW_SPECS[def.id];
      if (!spec) {
        continue;
      }
      firstMatch = { container, slotIndex: i, itemId: def.id, itemDef: def, spec };
      return;
    }
  };

  inspectList(ammoSlots, 'ammo');
  if (!firstMatch) {
    inspectList(hotbar, 'hotbar');
  }
  if (!firstMatch) {
    inspectList(main, 'main');
  }
  if (!firstMatch) {
    return null;
  }

  const matched = firstMatch as {
    container: 'ammo' | 'hotbar' | 'main';
    slotIndex: number;
    itemId: string;
    itemDef: ItemData;
    spec: ArrowAmmoSpec;
  };

  let totalCount = 0;
  if (ammoSlots) {
    for (const s of ammoSlots) {
      if (s && s.itemId === matched.itemId) {
        totalCount += s.count;
      }
    }
  }
  for (const s of hotbar) {
    if (s && s.itemId === matched.itemId) {
      totalCount += s.count;
    }
  }
  for (const s of main) {
    if (s && s.itemId === matched.itemId) {
      totalCount += s.count;
    }
  }

  return {
    container: matched.container,
    slotIndex: matched.slotIndex,
    itemId: matched.itemId,
    itemName: matched.itemDef.name,
    iconKey: matched.itemDef.iconKey,
    totalCount,
    spec: matched.spec,
  };
}

/**
 * Resolves max concurrent Summoner minion slots from dynamic staff quality:
 * - Common / Uncommon: 1
 * - Rare: 2
 * - Epic / Legendary / Mythic: 3 (hard cap = 3 within fixed 4-slot MinionPool)
 */
export function resolveMaxMinionSlots(effectiveRarity: Rarity | null | undefined): 1 | 2 | 3 {
  if (
    effectiveRarity === 'epic' ||
    effectiveRarity === 'legendary' ||
    effectiveRarity === 'mythic'
  ) {
    return 3;
  }
  if (effectiveRarity === 'rare') {
    return 2;
  }
  return 1;
}

/**
 * Resolves the player's effective summon slot cap (1..3) by taking the highest summon capacity
 * across the active staff and any summon staff owned in Hotbar or Main inventory (v3.4.1).
 * Prevents switching to a lower-rarity staff from truncating active minions and allows a single
 * staff to fill all unlocked summon slots (e.g. 3x Orman Slime or mixed teams).
 */
export function resolvePlayerMaxMinionSlots(
  activeStaffRarity: Rarity | null | undefined,
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  resolveItem: (itemId: string) => ItemData | undefined
): 1 | 2 | 3 {
  let best: 1 | 2 | 3 = resolveMaxMinionSlots(activeStaffRarity);

  const scan = (slots: ReadonlyArray<InventorySlot | null>): void => {
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot || slot.count <= 0) {
        continue;
      }
      const def = resolveItem(slot.itemId);
      if (!def || (def.weaponType !== 'summon' && def.weaponSubtype !== 'summon')) {
        continue;
      }
      const effRarity = slot.rolledRarity ?? slot.rarity ?? def.baseRarity;
      const cap = resolveMaxMinionSlots(effRarity);
      if (cap > best) {
        best = cap;
      }
    }
  };

  scan(hotbar);
  scan(main);
  return best;
}

export interface MinionPoolSlotView {
  readonly active: boolean;
  readonly summonSeq: number;
  readonly ageSec: number;
}

export interface MinionSummonPlan {
  readonly targetIndex: number;
  readonly replacedOldest: boolean;
  readonly effectiveCap: number;
}

/**
 * Pure deterministic summon slot planner (v3.4.1):
 * - Never deduplicates by minionType so a single staff can summon multiple identical minions.
 * - Picks the first inactive pool slot while activeCount < effectiveCap.
 * - Replaces the oldest active minion (lowest summonSeq, tie-breaking by highest ageSec) at cap.
 */
export function planMinionSummonSlot(
  slots: readonly MinionPoolSlotView[],
  maxSlots: number
): MinionSummonPlan {
  const poolLen = Math.max(1, slots.length);
  const effectiveCap = Math.max(1, Math.min(MINION_HARD_ACTIVE_CAP, Math.min(poolLen, Math.floor(maxSlots))));

  let activeCount = 0;
  let firstInactive = -1;
  let oldestIndex = -1;
  let oldestSeq = Number.POSITIVE_INFINITY;
  let oldestAge = -1;

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (!slot.active) {
      if (firstInactive < 0) {
        firstInactive = i;
      }
      continue;
    }
    activeCount += 1;
    if (
      slot.summonSeq < oldestSeq ||
      (slot.summonSeq === oldestSeq && slot.ageSec > oldestAge)
    ) {
      oldestSeq = slot.summonSeq;
      oldestAge = slot.ageSec;
      oldestIndex = i;
    }
  }

  if (activeCount < effectiveCap && firstInactive >= 0) {
    return {
      targetIndex: firstInactive,
      replacedOldest: false,
      effectiveCap,
    };
  }

  return {
    targetIndex: oldestIndex >= 0 ? oldestIndex : 0,
    replacedOldest: true,
    effectiveCap,
  };
}

export interface MinionTargetCandidate {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly isBoss?: boolean;
}

/**
 * Selects the nearest valid combat target within `searchRadiusPx` (default 300px) of the player.
 * Prioritizes closest alive enemy/boss/dummy within leash range.
 */
export function selectMinionTarget(
  playerX: number,
  playerY: number,
  candidates: readonly MinionTargetCandidate[],
  searchRadiusPx: number = MINION_TARGET_SEARCH_RADIUS_PX
): MinionTargetCandidate | null {
  const maxDistSq = searchRadiusPx * searchRadiusPx;
  let best: MinionTargetCandidate | null = null;
  let bestDistSq = maxDistSq + 1;

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    const dx = c.x - playerX;
    const dy = c.y - playerY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= maxDistSq && distSq < bestDistSq) {
      bestDistSq = distSq;
      best = c;
    }
  }

  return best;
}

export interface MinionMetaProfile {
  readonly id: MinionTypeId;
  readonly name: string;
  readonly behavior: 'hop_melee' | 'hover_firebolt' | 'dive_lightning';
  readonly element: PlayableElementId;
  readonly accentHex: string;
  readonly speedPxPerSec: number;
  readonly attackRangePx: number;
}

export const MINION_META_PROFILES: Readonly<Record<MinionTypeId, MinionMetaProfile>> = Object.freeze({
  slime: Object.freeze({
    id: 'slime',
    name: 'Orman Slime Minyonu',
    behavior: 'hop_melee',
    element: 'earth',
    accentHex: '#4ade80',
    speedPxPerSec: 175,
    attackRangePx: 26,
  }),
  ember_imp: Object.freeze({
    id: 'ember_imp',
    name: 'Kor Cini Minyonu',
    behavior: 'hover_firebolt',
    element: 'fire',
    accentHex: '#fb923c',
    speedPxPerSec: 195,
    attackRangePx: 145,
  }),
  storm_raven: Object.freeze({
    id: 'storm_raven',
    name: 'Fırtına Kuzgunu Minyonu',
    behavior: 'dive_lightning',
    element: 'lightning',
    accentHex: '#facc15',
    speedPxPerSec: 255,
    attackRangePx: 34,
  }),
});
