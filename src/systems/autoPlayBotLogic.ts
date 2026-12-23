import type { EnemyBehaviorArchetype } from '../data/types';

export type AutoPlayBotTargetKind = 'boss' | 'miniboss' | 'enemy';
export type AutoPlayBotWeaponCategory = 'melee' | 'ranged' | 'magic';

export interface AutoPlayBotTarget {
  readonly id: string;
  readonly name: string;
  readonly kind: AutoPlayBotTargetKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly facing: -1 | 1;
  readonly behaviorArchetype?: EnemyBehaviorArchetype;
  readonly sniperAiming?: boolean;
  readonly shieldActive?: boolean;
}

export interface AutoPlayBotProjectile {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radiusPx: number;
  readonly damage: number;
}

export interface AutoPlayBotPotionSlot {
  readonly itemId: string;
  readonly kind: 'health' | 'mana';
  readonly restoreAmount: number;
  readonly container: 'hotbar' | 'main';
  readonly slotIndex: number;
}

export interface AutoPlayBotSnapshot {
  readonly playerX: number;
  readonly playerY: number;
  readonly playerWidth: number;
  readonly playerHeight: number;
  readonly playerGrounded: boolean;
  readonly playerHp: number;
  readonly playerMaxHp: number;
  readonly playerMana: number;
  readonly playerMaxMana: number;
  readonly dashReady: boolean;
  readonly weaponCategory: AutoPlayBotWeaponCategory;
  readonly weaponRangePx: number;
  readonly wallAheadLeft: boolean;
  readonly wallAheadRight: boolean;
  readonly manualInputActive: boolean;
  readonly targets: readonly AutoPlayBotTarget[];
  readonly incomingProjectiles: readonly AutoPlayBotProjectile[];
  readonly potions: readonly AutoPlayBotPotionSlot[];
}

export interface AutoPlayBotDecision {
  readonly moveX: -1 | 0 | 1;
  readonly jumpPressed: boolean;
  readonly jumpHeld: boolean;
  readonly dashPressed: boolean;
  readonly dashDirection: -1 | 1 | null;
  readonly attackPrimary: boolean;
  readonly aimWorldX: number;
  readonly aimWorldY: number;
  readonly drinkPotion: AutoPlayBotPotionSlot | null;
  readonly activeTargetId: string | null;
  readonly activeTargetName: string | null;
  readonly statusLabel: string;
}

export const BOT_HP_POTION_THRESHOLD = 0.45;
export const BOT_MANA_POTION_THRESHOLD = 0.25;
const PROJECTILE_THREAT_DISTANCE_PX = 96;
const PROJECTILE_THREAT_TIME_SEC = 0.48;
const SNIPER_DODGE_RANGE_PX = 280;
const SHIELD_FLANK_DISTANCE_PX = 128;
const RANGED_IDEAL_MIN_PX = 108;
const RANGED_IDEAL_MAX_PX = 196;

function pickBestPotion(
  potions: readonly AutoPlayBotPotionSlot[],
  kind: 'health' | 'mana'
): AutoPlayBotPotionSlot | null {
  let best: AutoPlayBotPotionSlot | null = null;
  for (let i = 0; i < potions.length; i += 1) {
    const candidate = potions[i];
    if (candidate.kind !== kind || candidate.restoreAmount <= 0) {
      continue;
    }
    if (!best || candidate.restoreAmount > best.restoreAmount) {
      best = candidate;
    }
  }
  return best;
}

function getTargetPriorityWeight(kind: AutoPlayBotTargetKind): number {
  switch (kind) {
    case 'boss':
      return 3;
    case 'miniboss':
      return 2;
    case 'enemy':
      return 1;
  }
}

export function selectPriorityBotTarget(
  playerCenterX: number,
  playerCenterY: number,
  targets: readonly AutoPlayBotTarget[]
): AutoPlayBotTarget | null {
  let chosen: AutoPlayBotTarget | null = null;
  let chosenPriority = -1;
  let chosenDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < targets.length; i += 1) {
    const t = targets[i];
    if (t.hp <= 0) {
      continue;
    }
    const prio = getTargetPriorityWeight(t.kind);
    const dx = t.x - playerCenterX;
    const dy = t.y - playerCenterY;
    const distSq = dx * dx + dy * dy;

    if (prio > chosenPriority || (prio === chosenPriority && distSq < chosenDistSq)) {
      chosen = t;
      chosenPriority = prio;
      chosenDistSq = distSq;
    }
  }
  return chosen;
}

function findImmediateProjectileThreat(
  playerCenterX: number,
  playerCenterY: number,
  projectiles: readonly AutoPlayBotProjectile[]
): AutoPlayBotProjectile | null {
  let closest: AutoPlayBotProjectile | null = null;
  let closestDistSq = PROJECTILE_THREAT_DISTANCE_PX * PROJECTILE_THREAT_DISTANCE_PX;

  for (let i = 0; i < projectiles.length; i += 1) {
    const proj = projectiles[i];
    const rx = playerCenterX - proj.x;
    const ry = playerCenterY - proj.y;
    const distSq = rx * rx + ry * ry;
    if (distSq > closestDistSq) {
      continue;
    }
    const speedSq = proj.vx * proj.vx + proj.vy * proj.vy;
    if (speedSq < 1) {
      continue;
    }
    // Check if projectile velocity vector is moving toward player
    const dot = rx * proj.vx + ry * proj.vy;
    if (dot <= 0) {
      continue;
    }
    const timeToClosest = dot / speedSq;
    if (timeToClosest > PROJECTILE_THREAT_TIME_SEC) {
      continue;
    }
    const closestX = proj.x + proj.vx * timeToClosest;
    const closestY = proj.y + proj.vy * timeToClosest;
    const missDist = Math.hypot(playerCenterX - closestX, playerCenterY - closestY);
    if (missDist <= Math.max(28, proj.radiusPx + 22)) {
      closest = proj;
      closestDistSq = distSq;
    }
  }
  return closest;
}

/**
 * Pure deterministic Auto-Play Bot brain (zero Phaser dependency).
 * Evaluates vitals, enemy projectiles, sniper telegraphs, front-shield flanking,
 * melee/ranged spacing, and obstacle jumping in a single frame decision.
 */
export function computeAutoPlayDecision(snapshot: AutoPlayBotSnapshot): AutoPlayBotDecision {
  const playerCenterX = snapshot.playerX + snapshot.playerWidth * 0.5;
  const playerCenterY = snapshot.playerY + snapshot.playerHeight * 0.5;
  const target = selectPriorityBotTarget(playerCenterX, playerCenterY, snapshot.targets);

  const hpRatio = snapshot.playerMaxHp > 0 ? snapshot.playerHp / snapshot.playerMaxHp : 1;
  const manaRatio = snapshot.playerMaxMana > 0 ? snapshot.playerMana / snapshot.playerMaxMana : 1;

  let drinkPotion: AutoPlayBotPotionSlot | null = null;
  if (hpRatio < BOT_HP_POTION_THRESHOLD) {
    drinkPotion = pickBestPotion(snapshot.potions, 'health');
  } else if (manaRatio < BOT_MANA_POTION_THRESHOLD) {
    drinkPotion = pickBestPotion(snapshot.potions, 'mana');
  }

  // Always yield movement & attacks immediately when real player input is held
  if (snapshot.manualInputActive) {
    return {
      moveX: 0,
      jumpPressed: false,
      jumpHeld: false,
      dashPressed: false,
      dashDirection: null,
      attackPrimary: false,
      aimWorldX: target ? target.x : playerCenterX + 48,
      aimWorldY: target ? target.y : playerCenterY,
      drinkPotion,
      activeTargetId: target?.id ?? null,
      activeTargetName: target?.name ?? null,
      statusLabel: 'Manuel Kontrol (Bot Beklemede)',
    };
  }

  // 1. Urgent Dodge: incoming enemy projectile OR active sniper telegraph lock-on
  const threatProj = findImmediateProjectileThreat(
    playerCenterX,
    playerCenterY,
    snapshot.incomingProjectiles
  );
  let sniperThreat: AutoPlayBotTarget | null = null;
  for (let i = 0; i < snapshot.targets.length; i += 1) {
    const candidate = snapshot.targets[i];
    if (
      candidate.hp > 0 &&
      candidate.sniperAiming &&
      Math.hypot(candidate.x - playerCenterX, candidate.y - playerCenterY) <= SNIPER_DODGE_RANGE_PX
    ) {
      sniperThreat = candidate;
      break;
    }
  }

  if (threatProj || sniperThreat) {
    const threatX = threatProj ? threatProj.x : (sniperThreat?.x ?? playerCenterX);
    const awayDir: -1 | 1 = playerCenterX >= threatX ? 1 : -1;
    const dodgeDir: -1 | 1 =
      (awayDir === -1 && snapshot.wallAheadLeft) || (awayDir === 1 && snapshot.wallAheadRight)
        ? ((awayDir * -1) as -1 | 1)
        : awayDir;

    const useDash = snapshot.dashReady;
    return {
      moveX: dodgeDir,
      jumpPressed: !useDash,
      jumpHeld: !useDash,
      dashPressed: useDash,
      dashDirection: useDash ? dodgeDir : null,
      attackPrimary: target !== null && snapshot.weaponCategory !== 'melee',
      aimWorldX: target ? target.x : threatX,
      aimWorldY: target ? target.y : playerCenterY,
      drinkPotion,
      activeTargetId: target?.id ?? null,
      activeTargetName: target?.name ?? null,
      statusLabel: sniperThreat
        ? useDash
          ? 'Keskin Nişancı Kaçışı (Atılma)'
          : 'Keskin Nişancı Kaçışı (Zıpla)'
        : useDash
          ? 'Mermi Kaçışı (Atılma)'
          : 'Mermi Kaçışı (Zıpla)',
    };
  }

  // 2. Idle if no active combat targets
  if (!target) {
    return {
      moveX: 0,
      jumpPressed: false,
      jumpHeld: false,
      dashPressed: false,
      dashDirection: null,
      attackPrimary: false,
      aimWorldX: playerCenterX + 48,
      aimWorldY: playerCenterY,
      drinkPotion,
      activeTargetId: null,
      activeTargetName: null,
      statusLabel: drinkPotion ? 'İksir İçiliyor' : 'Hedef Aranıyor',
    };
  }

  const dx = target.x - playerCenterX;
  const dy = target.y - playerCenterY;
  const absDx = Math.abs(dx);
  const dist = Math.hypot(dx, dy);
  const towardDir: -1 | 1 = dx >= 0 ? 1 : -1;

  // 3. Front-Shielded Flank Maneuver: if facing the player and within flank range, leap or dash behind it!
  const isFrontShielded =
    target.behaviorArchetype === 'front_shielded' || target.shieldActive === true;
  const playerIsInFrontOfShield =
    (target.facing === 1 && playerCenterX > target.x) ||
    (target.facing === -1 && playerCenterX < target.x);

  if (isFrontShielded && playerIsInFrontOfShield && absDx <= SHIELD_FLANK_DISTANCE_PX) {
    const useDashThrough = snapshot.dashReady && absDx <= 88;
    return {
      moveX: towardDir,
      jumpPressed: !useDashThrough,
      jumpHeld: !useDashThrough,
      dashPressed: useDashThrough,
      dashDirection: useDashThrough ? towardDir : null,
      attackPrimary: false,
      aimWorldX: target.x,
      aimWorldY: target.y,
      drinkPotion,
      activeTargetId: target.id,
      activeTargetName: target.name,
      statusLabel: useDashThrough ? 'Kalkan Arkasına Atılma' : 'Kalkan Üstünden Sıçrama',
    };
  }

  // 4. Weapon-based spacing & engagement
  let moveX: -1 | 0 | 1 = 0;
  let attackPrimary = false;
  let statusLabel = `Saldırı: ${target.name}`;

  const safeRange = Math.max(36, snapshot.weaponRangePx);
  if (snapshot.weaponCategory === 'melee') {
    const desiredCloseDist = Math.max(24, safeRange * 0.78);
    if (absDx > desiredCloseDist) {
      moveX = towardDir;
      statusLabel = `Yaklaşma: ${target.name}`;
    } else if (absDx < 14) {
      moveX = (towardDir * -1) as -1 | 1;
    }
    attackPrimary = dist <= safeRange + 22;
  } else {
    const idealMin = Math.min(RANGED_IDEAL_MIN_PX, Math.max(72, safeRange * 0.45));
    const idealMax = Math.max(RANGED_IDEAL_MAX_PX, Math.min(260, safeRange * 0.85));
    if (absDx < idealMin) {
      const retreatDir = (towardDir * -1) as -1 | 1;
      const blockedBack =
        (retreatDir === -1 && snapshot.wallAheadLeft) ||
        (retreatDir === 1 && snapshot.wallAheadRight);
      moveX = blockedBack ? towardDir : retreatDir;
      statusLabel = blockedBack ? `Köşe Çıkışı: ${target.name}` : `Mesafe Koruma: ${target.name}`;
    } else if (absDx > idealMax) {
      moveX = towardDir;
      statusLabel = `Takip: ${target.name}`;
    }
    attackPrimary = dist <= Math.max(280, safeRange + 110);
  }

  // 5. Obstacle / elevation jump navigation
  const hitWall =
    (moveX === -1 && snapshot.wallAheadLeft) || (moveX === 1 && snapshot.wallAheadRight);
  const targetHigher = dy < -42 && absDx < 160;
  const jumpPressed = (hitWall || targetHigher) && snapshot.playerGrounded;

  if (drinkPotion) {
    statusLabel =
      drinkPotion.kind === 'health' ? 'Can İksiri + Savaş' : 'Mana İksiri + Savaş';
  }

  return {
    moveX,
    jumpPressed,
    jumpHeld: jumpPressed || (!snapshot.playerGrounded && targetHigher),
    dashPressed: false,
    dashDirection: null,
    attackPrimary,
    aimWorldX: target.x,
    aimWorldY: target.y,
    drinkPotion,
    activeTargetId: target.id,
    activeTargetName: target.name,
    statusLabel,
  };
}
