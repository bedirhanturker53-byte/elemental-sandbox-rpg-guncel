import { BLOCK_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  AccessoryAbilities,
  EquipmentSlotKey,
  EquipmentState,
  ItemData,
  WorldLayer,
} from '../data/types';

/**
 * v2.7.0 + v4.1.0 — Pure Single-Source Accessory & Special Helmet Ability Resolver.
 * Zero Phaser / DOM dependencies; unit-tested directly with node:test.
 */

export const UNIVERSAL_ACCESSORY_SLOT_KEYS: readonly EquipmentSlotKey[] = Object.freeze([
  'ring1',
  'ring2',
  'necklace',
  'trinket',
]);

/** Slots inspected for special passive abilities (4 universal accessories + helmet for Miner's Headlamp). */
const ABILITY_EQUIP_SLOT_KEYS: readonly EquipmentSlotKey[] = Object.freeze([
  'helmet',
  'ring1',
  'ring2',
  'necklace',
  'trinket',
]);

export const HARPY_GLIDE_MAX_FALL_SPEED = 92;
export const BASE_MAGNET_RADIUS_TILES = 3.5;

export const DEFAULT_ACCESSORY_ABILITIES: AccessoryAbilities = Object.freeze({
  canDoubleJump: false,
  canSprint: false,
  sprintSpeedMultiplier: 1,
  fallDamageImmune: false,
  fallDamageReductionRatio: 0,
  jumpBoostRatio: 0,
  canGlide: false,
  canWallClimb: false,
  knockbackImmune: false,
  oreSenseRadiusTiles: 0,
  magnetRadiusMultiplier: 1,
  bonusMagnetRadiusTiles: 0,
  hpRegenPerSec: 0,
  manaRegenMultiplier: 1,
  lavaDamageMultiplier: 1,
  fireDamageReductionRatio: 0,
  damageReductionRatio: 0,
  dashCooldownReductionRatio: 0,
  manaCostReductionRatio: 0,
  magicDamageBonusRatio: 0,
  physicalDamageBonusRatio: 0,
  bonusMaxMinionSlots: 0,
  armorPenetration: 0,
  copperDropBonusRatio: 0,
  nightOrUndergroundDamageRatio: 0,
  nightOrUndergroundCritBonus: 0,
  meleeInflictsBurn: false,
  caveLightBonusTiles: 0,
  helmetLightRadiusTiles: 0,
  miningSpeedBonusRatio: 0,
  crimsonAura: false,
  etherDamageReductionRatio: 0,
  periodicHealPulseHp: 0,
  periodicHealPulseSec: 0,
  meleeReflectFrostRatio: 0,
  swimSpeedBonusRatio: 0,
  unlimitedBreath: false,
  meleeDamageBonusRatio: 0,
  critDamageBonusRatio: 0,
  meleeReflectThornsRatio: 0,
  inWaterHpRegenPerSec: 0,
  onKillMagmaSpark: false,
});

export const SPRINT_ACTIVATION_SEC = 0.65;
export const SPRINT_DUST_INTERVAL_SEC = 0.14;
export const WALL_SLIDE_MAX_VY = 72;
export const WALL_JUMP_VX = 220;
export const WALL_JUMP_VY = -336;
export const DOUBLE_JUMP_VY = -345;
export const FALL_DAMAGE_SAFE_TILES = 16;
export const FALL_DAMAGE_PER_TILE = 4;

export interface SprintRuntimeState {
  readonly runDir: -1 | 0 | 1;
  readonly runDurationSec: number;
  readonly isSprinting: boolean;
  readonly dustCooldownSec: number;
}

export const INITIAL_SPRINT_STATE: SprintRuntimeState = Object.freeze({
  runDir: 0,
  runDurationSec: 0,
  isSprinting: false,
  dustCooldownSec: 0,
});

export interface StepSprintInput {
  readonly grounded: boolean;
  readonly moveAxis: -1 | 0 | 1;
  readonly canSprint: boolean;
  readonly sprintSpeedMultiplier: number;
  readonly dtSec: number;
}

export interface StepSprintResult {
  readonly state: SprintRuntimeState;
  readonly speedMultiplier: number;
  readonly sprintDustTriggered: boolean;
}

/**
 * Advances continuous ground-run sprint build-up (0.65s in same direction -> speed boost).
 * Resets immediately on stop, direction change, or losing sprint ability.
 */
export function stepSprintState(
  prev: SprintRuntimeState,
  input: StepSprintInput
): StepSprintResult {
  const safeDt = Math.max(0, Math.min(input.dtSec, 0.05));
  const boostMult = Math.max(1, input.sprintSpeedMultiplier);

  if (!input.canSprint || boostMult <= 1.001 || input.moveAxis === 0) {
    return {
      state: INITIAL_SPRINT_STATE,
      speedMultiplier: 1,
      sprintDustTriggered: false,
    };
  }

  // Keep sprint momentum briefly while airborne if holding the same direction; reset on turn
  if (!input.grounded) {
    if (prev.isSprinting && prev.runDir === input.moveAxis) {
      return {
        state: {
          ...prev,
          dustCooldownSec: Math.max(0, prev.dustCooldownSec - safeDt),
        },
        speedMultiplier: boostMult,
        sprintDustTriggered: false,
      };
    }
    return {
      state:
        prev.runDir === input.moveAxis
          ? { ...prev, dustCooldownSec: Math.max(0, prev.dustCooldownSec - safeDt) }
          : INITIAL_SPRINT_STATE,
      speedMultiplier: 1,
      sprintDustTriggered: false,
    };
  }

  if (prev.runDir !== input.moveAxis) {
    return {
      state: {
        runDir: input.moveAxis,
        runDurationSec: safeDt,
        isSprinting: false,
        dustCooldownSec: 0,
      },
      speedMultiplier: 1,
      sprintDustTriggered: false,
    };
  }

  const nextDuration = prev.runDurationSec + safeDt;
  const isSprinting = nextDuration >= SPRINT_ACTIVATION_SEC;
  let nextDustCooldown = Math.max(0, prev.dustCooldownSec - safeDt);
  let sprintDustTriggered = false;

  if (isSprinting && nextDustCooldown <= 0) {
    sprintDustTriggered = true;
    nextDustCooldown = SPRINT_DUST_INTERVAL_SEC;
  }

  return {
    state: {
      runDir: input.moveAxis,
      runDurationSec: nextDuration,
      isSprinting,
      dustCooldownSec: nextDustCooldown,
    },
    speedMultiplier: isSprinting ? boostMult : 1,
    sprintDustTriggered,
  };
}

/**
 * Computes Terraria-style fall damage for long vertical drops (> 16 tiles).
 * Returns 0 when `fallDamageImmune` is true or fall distance is within safe height.
 * Supports percentage fall damage reduction (e.g. Jel Sıçrama Çizmesi: 0.50).
 */
export function computeFallDamage(
  fallTiles: number,
  fallDamageImmune: boolean,
  fallDamageReductionRatio: number = 0
): number {
  if (fallDamageImmune || !Number.isFinite(fallTiles) || fallTiles <= FALL_DAMAGE_SAFE_TILES) {
    return 0;
  }
  const raw = Math.max(1, Math.round((fallTiles - FALL_DAMAGE_SAFE_TILES) * FALL_DAMAGE_PER_TILE));
  const clampedReduction = Number.isFinite(fallDamageReductionRatio)
    ? Math.max(0, Math.min(0.95, fallDamageReductionRatio))
    : 0;
  return Math.max(1, Math.round(raw * (1 - clampedReduction)));
}

/**
 * Returns true during nighttime OR while underground/deep caverns/lava world.
 */
export function isNightOrUnderground(isNight: boolean, layer: WorldLayer): boolean {
  return isNight || layer === 'underground' || layer === 'deep_caverns' || layer === 'lava_world';
}

/**
 * Resolves conditional night/underground damage & crit bonuses (Gece Avcısı Madalyonu).
 */
export function resolveNightOrUndergroundBonuses(
  abilities: AccessoryAbilities,
  isNight: boolean,
  layer: WorldLayer
): { readonly damageBonusRatio: number; readonly critBonus: number } {
  if (!isNightOrUnderground(isNight, layer)) {
    return { damageBonusRatio: 0, critBonus: 0 };
  }
  return {
    damageBonusRatio: abilities.nightOrUndergroundDamageRatio,
    critBonus: abilities.nightOrUndergroundCritBonus,
  };
}

/**
 * Computes total enemy copper payout with Hırsız Kesesi (+30%) bonus applied.
 */
export function computeBonusEnemyCopper(baseCopper: number, abilities: AccessoryAbilities): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(baseCopper) ? baseCopper : 0));
  if (safe <= 0 || abilities.copperDropBonusRatio <= 0) {
    return safe;
  }
  return Math.round(safe * (1 + abilities.copperDropBonusRatio));
}

/**
 * Combines multiplicative magnet charm + additive tile bonus (Hırsız Kesesi +2.5 karo) + pet bonus.
 */
export function computeEffectiveMagnetMultiplier(
  abilities: AccessoryAbilities,
  companionMagnetBonusPct: number = 0
): number {
  const additiveRatio =
    abilities.bonusMagnetRadiusTiles > 0
      ? abilities.bonusMagnetRadiusTiles / BASE_MAGNET_RADIUS_TILES
      : 0;
  const baseMult = abilities.magnetRadiusMultiplier + additiveRatio;
  return Number((baseMult * (1 + Math.max(0, companionMagnetBonusPct))).toFixed(4));
}

/**
 * Aggregates all equipped accessory & special helmet abilities from a single source:
 * - Booleans use logical OR.
 * - Multipliers/radii/regen/ratios use Math.max (strongest equipped tier wins cleanly).
 * - Additive stats (armorPenetration, bonusMaxMinionSlots) accumulate cleanly across unique slots.
 * - `lavaDamageMultiplier` uses Math.min (lowest damage taken wins).
 */
export function resolveAccessoryAbilities(
  equipment: EquipmentState,
  resolveItem: (itemId: string) => ItemData | undefined = getItemById
): AccessoryAbilities {
  let canDoubleJump = false;
  let canSprint = false;
  let sprintSpeedMultiplier = 1;
  let fallDamageImmune = false;
  let fallDamageReductionRatio = 0;
  let jumpBoostRatio = 0;
  let canGlide = false;
  let canWallClimb = false;
  let knockbackImmune = false;
  let oreSenseRadiusTiles = 0;
  let magnetRadiusMultiplier = 1;
  let bonusMagnetRadiusTiles = 0;
  let hpRegenPerSec = 0;
  let manaRegenMultiplier = 1;
  let lavaDamageMultiplier = 1;
  let fireDamageReductionRatio = 0;
  let damageReductionRatio = 0;
  let dashCooldownReductionRatio = 0;
  let manaCostReductionRatio = 0;
  let magicDamageBonusRatio = 0;
  let physicalDamageBonusRatio = 0;
  let bonusMaxMinionSlots = 0;
  let armorPenetration = 0;
  let copperDropBonusRatio = 0;
  let nightOrUndergroundDamageRatio = 0;
  let nightOrUndergroundCritBonus = 0;
  let meleeInflictsBurn = false;
  let caveLightBonusTiles = 0;
  let helmetLightRadiusTiles = 0;
  let miningSpeedBonusRatio = 0;
  let crimsonAura = false;
  let etherDamageReductionRatio = 0;
  let periodicHealPulseHp = 0;
  let periodicHealPulseSec = 0;
  let meleeReflectFrostRatio = 0;
  let swimSpeedBonusRatio = 0;
  let unlimitedBreath = false;
  let meleeDamageBonusRatio = 0;
  let critDamageBonusRatio = 0;
  let meleeReflectThornsRatio = 0;
  let inWaterHpRegenPerSec = 0;
  let onKillMagmaSpark = false;

  for (let i = 0; i < ABILITY_EQUIP_SLOT_KEYS.length; i += 1) {
    const slotKey = ABILITY_EQUIP_SLOT_KEYS[i];
    const slot = equipment[slotKey];
    if (!slot) {
      continue;
    }
    const def = resolveItem(slot.itemId);
    const spec = def?.accessoryAbilities;
    if (!spec) {
      continue;
    }

    if (spec.canDoubleJump) {
      canDoubleJump = true;
    }
    if (spec.canSprint) {
      canSprint = true;
      if (spec.sprintSpeedMultiplier !== undefined && spec.sprintSpeedMultiplier > sprintSpeedMultiplier) {
        sprintSpeedMultiplier = spec.sprintSpeedMultiplier;
      }
    }
    if (spec.fallDamageImmune) {
      fallDamageImmune = true;
    }
    if (
      spec.fallDamageReductionRatio !== undefined &&
      spec.fallDamageReductionRatio > fallDamageReductionRatio
    ) {
      fallDamageReductionRatio = Math.min(0.9, Math.max(0, spec.fallDamageReductionRatio));
    }
    if (spec.jumpBoostRatio !== undefined && spec.jumpBoostRatio > jumpBoostRatio) {
      jumpBoostRatio = Math.min(0.5, Math.max(0, spec.jumpBoostRatio));
    }
    if (spec.canGlide) {
      canGlide = true;
    }
    if (spec.canWallClimb) {
      canWallClimb = true;
    }
    if (spec.knockbackImmune) {
      knockbackImmune = true;
    }
    if (spec.oreSenseRadiusTiles !== undefined && spec.oreSenseRadiusTiles > oreSenseRadiusTiles) {
      oreSenseRadiusTiles = spec.oreSenseRadiusTiles;
    }
    if (
      spec.magnetRadiusMultiplier !== undefined &&
      spec.magnetRadiusMultiplier > magnetRadiusMultiplier
    ) {
      magnetRadiusMultiplier = spec.magnetRadiusMultiplier;
    }
    if (
      spec.bonusMagnetRadiusTiles !== undefined &&
      spec.bonusMagnetRadiusTiles > bonusMagnetRadiusTiles
    ) {
      bonusMagnetRadiusTiles = spec.bonusMagnetRadiusTiles;
    }
    if (spec.hpRegenPerSec !== undefined && spec.hpRegenPerSec > hpRegenPerSec) {
      hpRegenPerSec = spec.hpRegenPerSec;
    }
    if (spec.manaRegenMultiplier !== undefined && spec.manaRegenMultiplier > manaRegenMultiplier) {
      manaRegenMultiplier = spec.manaRegenMultiplier;
    }
    if (spec.lavaDamageMultiplier !== undefined && spec.lavaDamageMultiplier < lavaDamageMultiplier) {
      lavaDamageMultiplier = Math.max(0.1, spec.lavaDamageMultiplier);
    }
    if (
      spec.fireDamageReductionRatio !== undefined &&
      spec.fireDamageReductionRatio > fireDamageReductionRatio
    ) {
      fireDamageReductionRatio = Math.min(0.75, Math.max(0, spec.fireDamageReductionRatio));
    }
    if (spec.damageReductionRatio !== undefined && spec.damageReductionRatio > damageReductionRatio) {
      damageReductionRatio = Math.min(0.45, Math.max(0, spec.damageReductionRatio));
    }
    if (
      spec.dashCooldownReductionRatio !== undefined &&
      spec.dashCooldownReductionRatio > dashCooldownReductionRatio
    ) {
      dashCooldownReductionRatio = Math.min(0.6, Math.max(0, spec.dashCooldownReductionRatio));
    }
    if (
      spec.manaCostReductionRatio !== undefined &&
      spec.manaCostReductionRatio > manaCostReductionRatio
    ) {
      manaCostReductionRatio = Math.min(0.5, Math.max(0, spec.manaCostReductionRatio));
    }
    if (
      spec.magicDamageBonusRatio !== undefined &&
      spec.magicDamageBonusRatio > magicDamageBonusRatio
    ) {
      magicDamageBonusRatio = Math.min(0.5, Math.max(0, spec.magicDamageBonusRatio));
    }
    if (
      spec.physicalDamageBonusRatio !== undefined &&
      spec.physicalDamageBonusRatio > physicalDamageBonusRatio
    ) {
      physicalDamageBonusRatio = Math.min(0.5, Math.max(0, spec.physicalDamageBonusRatio));
    }
    if (spec.bonusMaxMinionSlots !== undefined && spec.bonusMaxMinionSlots > 0) {
      bonusMaxMinionSlots += Math.floor(spec.bonusMaxMinionSlots);
    }
    if (spec.armorPenetration !== undefined && spec.armorPenetration > 0) {
      armorPenetration += Math.floor(spec.armorPenetration);
    }
    if (
      spec.copperDropBonusRatio !== undefined &&
      spec.copperDropBonusRatio > copperDropBonusRatio
    ) {
      copperDropBonusRatio = Math.min(1.0, Math.max(0, spec.copperDropBonusRatio));
    }
    if (
      spec.nightOrUndergroundDamageRatio !== undefined &&
      spec.nightOrUndergroundDamageRatio > nightOrUndergroundDamageRatio
    ) {
      nightOrUndergroundDamageRatio = Math.min(0.4, Math.max(0, spec.nightOrUndergroundDamageRatio));
    }
    if (
      spec.nightOrUndergroundCritBonus !== undefined &&
      spec.nightOrUndergroundCritBonus > nightOrUndergroundCritBonus
    ) {
      nightOrUndergroundCritBonus = Math.min(0.25, Math.max(0, spec.nightOrUndergroundCritBonus));
    }
    if (spec.meleeInflictsBurn) {
      meleeInflictsBurn = true;
    }
    if (spec.caveLightBonusTiles !== undefined && spec.caveLightBonusTiles > caveLightBonusTiles) {
      caveLightBonusTiles = spec.caveLightBonusTiles;
    }
    if (
      spec.helmetLightRadiusTiles !== undefined &&
      spec.helmetLightRadiusTiles > helmetLightRadiusTiles
    ) {
      helmetLightRadiusTiles = spec.helmetLightRadiusTiles;
    }
    if (
      spec.miningSpeedBonusRatio !== undefined &&
      spec.miningSpeedBonusRatio > miningSpeedBonusRatio
    ) {
      miningSpeedBonusRatio = Math.min(0.5, Math.max(0, spec.miningSpeedBonusRatio));
    }
    if (spec.crimsonAura) {
      crimsonAura = true;
    }
    if (
      spec.etherDamageReductionRatio !== undefined &&
      spec.etherDamageReductionRatio > etherDamageReductionRatio
    ) {
      etherDamageReductionRatio = Math.min(0.75, Math.max(0, spec.etherDamageReductionRatio));
    }
    if (spec.periodicHealPulseHp !== undefined && spec.periodicHealPulseHp > periodicHealPulseHp) {
      periodicHealPulseHp = spec.periodicHealPulseHp;
      periodicHealPulseSec =
        spec.periodicHealPulseSec !== undefined && spec.periodicHealPulseSec > 0
          ? spec.periodicHealPulseSec
          : 5;
    }
    if (
      spec.meleeReflectFrostRatio !== undefined &&
      spec.meleeReflectFrostRatio > meleeReflectFrostRatio
    ) {
      meleeReflectFrostRatio = Math.min(0.6, Math.max(0, spec.meleeReflectFrostRatio));
    }
    if (
      spec.swimSpeedBonusRatio !== undefined &&
      spec.swimSpeedBonusRatio > swimSpeedBonusRatio
    ) {
      swimSpeedBonusRatio = Math.min(1.0, Math.max(0, spec.swimSpeedBonusRatio));
    }
    if (spec.unlimitedBreath) {
      unlimitedBreath = true;
    }
    if (
      spec.meleeDamageBonusRatio !== undefined &&
      spec.meleeDamageBonusRatio > meleeDamageBonusRatio
    ) {
      meleeDamageBonusRatio = Math.min(0.5, Math.max(0, spec.meleeDamageBonusRatio));
    }
    if (
      spec.critDamageBonusRatio !== undefined &&
      spec.critDamageBonusRatio > critDamageBonusRatio
    ) {
      critDamageBonusRatio = Math.min(0.6, Math.max(0, spec.critDamageBonusRatio));
    }
    if (
      spec.meleeReflectThornsRatio !== undefined &&
      spec.meleeReflectThornsRatio > meleeReflectThornsRatio
    ) {
      meleeReflectThornsRatio = Math.min(0.5, Math.max(0, spec.meleeReflectThornsRatio));
    }
    if (
      spec.inWaterHpRegenPerSec !== undefined &&
      spec.inWaterHpRegenPerSec > inWaterHpRegenPerSec
    ) {
      inWaterHpRegenPerSec = Math.min(10, Math.max(0, spec.inWaterHpRegenPerSec));
    }
    if (spec.onKillMagmaSpark) {
      onKillMagmaSpark = true;
    }
  }

  return {
    canDoubleJump,
    canSprint,
    sprintSpeedMultiplier,
    fallDamageImmune,
    fallDamageReductionRatio,
    jumpBoostRatio,
    canGlide,
    canWallClimb,
    knockbackImmune,
    oreSenseRadiusTiles,
    magnetRadiusMultiplier,
    bonusMagnetRadiusTiles,
    hpRegenPerSec,
    manaRegenMultiplier,
    lavaDamageMultiplier,
    fireDamageReductionRatio,
    damageReductionRatio,
    dashCooldownReductionRatio,
    manaCostReductionRatio,
    magicDamageBonusRatio,
    physicalDamageBonusRatio,
    bonusMaxMinionSlots,
    armorPenetration,
    copperDropBonusRatio,
    nightOrUndergroundDamageRatio,
    nightOrUndergroundCritBonus,
    meleeInflictsBurn,
    caveLightBonusTiles,
    helmetLightRadiusTiles,
    miningSpeedBonusRatio,
    crimsonAura,
    etherDamageReductionRatio,
    periodicHealPulseHp,
    periodicHealPulseSec,
    meleeReflectFrostRatio,
    swimSpeedBonusRatio,
    unlimitedBreath,
    meleeDamageBonusRatio,
    critDamageBonusRatio,
    meleeReflectThornsRatio,
    inWaterHpRegenPerSec,
    onKillMagmaSpark,
  };
}

/**
 * Returns localized Turkish `✦` ability callout lines for ItemTooltip & CraftingModal.
 */
export function getAccessoryAbilityLines(item: ItemData): readonly string[] {
  const spec = item.accessoryAbilities;
  if (!spec) {
    return [];
  }
  const lines: string[] = [];

  if (spec.helmetLightRadiusTiles !== undefined && spec.helmetLightRadiusTiles > 0) {
    lines.push(
      `Dinamik Kask Feneri: ${spec.helmetLightRadiusTiles} karo mağara aydınlatması (yan el meşalesi gerekmez)`
    );
  }
  if (spec.miningSpeedBonusRatio !== undefined && spec.miningSpeedBonusRatio > 0) {
    lines.push(`Kazma Hızı: +%${Math.round(spec.miningSpeedBonusRatio * 100)} maden kırma hızı`);
  }
  if (spec.caveLightBonusTiles !== undefined && spec.caveLightBonusTiles > 0) {
    lines.push(`Yankı Görüşü: Karanlık mağaralarda +${spec.caveLightBonusTiles} karo ışık halkası`);
  }
  if (spec.canSprint) {
    const pct = Math.round(((spec.sprintSpeedMultiplier ?? 1.38) - 1) * 100);
    lines.push(`Hızlı Koşu (Sprint): 0.65 sn kesintisiz koşuda +%${pct} hız`);
  }
  if (spec.jumpBoostRatio !== undefined && spec.jumpBoostRatio > 0) {
    lines.push(`Sıçrama Gücü: +%${Math.round(spec.jumpBoostRatio * 100)} zıplama yüksekliği`);
  }
  if (spec.canDoubleJump) {
    lines.push('Çift Zıplama: Havada ek 1 bulut zıplaması sağlar');
  }
  if (spec.canGlide) {
    lines.push('Tüy Süzülüşü: Havada Zıplama tuşuna basılı tutarak yavaşça süzülür');
  }
  if (spec.fallDamageImmune) {
    lines.push('Düşme Hasarı Bağışıklığı: Yüksekten düşme hasarını tamamen engeller');
  } else if (spec.fallDamageReductionRatio !== undefined && spec.fallDamageReductionRatio > 0) {
    lines.push(
      `Düşme Koruması: Düşme hasarını %${Math.round(spec.fallDamageReductionRatio * 100)} azaltır`
    );
  }
  if (spec.canWallClimb) {
    lines.push('Duvar Tutunma & Zıplama: Dikey duvarlarda yavaş kayar ve duvardan zıplar');
  }
  if (spec.knockbackImmune) {
    lines.push('Geri İtme Bağışıklığı: Düşman, boss ve tuzak geri itmelerini engeller');
  }
  if (spec.armorPenetration !== undefined && spec.armorPenetration > 0) {
    lines.push(`Zırh Delme: Hedef savunmasının ${Math.floor(spec.armorPenetration)} puanını yok sayar`);
  }
  if (spec.copperDropBonusRatio !== undefined && spec.copperDropBonusRatio > 0) {
    lines.push(
      `Yağma Bereketi: Düşmanlardan +%${Math.round(spec.copperDropBonusRatio * 100)} fazla Bakır düşer`
    );
  }
  if (spec.bonusMagnetRadiusTiles !== undefined && spec.bonusMagnetRadiusTiles > 0) {
    lines.push(`Eşya Çekimi: +${spec.bonusMagnetRadiusTiles.toFixed(1)} karo ganimet mıknatıs menzili`);
  }
  if (
    (spec.nightOrUndergroundDamageRatio !== undefined && spec.nightOrUndergroundDamageRatio > 0) ||
    (spec.nightOrUndergroundCritBonus !== undefined && spec.nightOrUndergroundCritBonus > 0)
  ) {
    const dmgPct = Math.round((spec.nightOrUndergroundDamageRatio ?? 0) * 100);
    const critPct = Math.round((spec.nightOrUndergroundCritBonus ?? 0) * 100);
    lines.push(`Gece / Yer Altı Avcısı: +%${dmgPct} Tüm Hasar ve +%${critPct} Kritik Şans`);
  }
  if (spec.meleeInflictsBurn) {
    lines.push('Magma Damgası: Yakın dövüş vuruşları hedefe Yanma (DoT) uygular');
  }
  if (spec.fireDamageReductionRatio !== undefined && spec.fireDamageReductionRatio > 0) {
    lines.push(
      `Ateş & Lav Direnci: Gelen ateş ve lav hasarını %${Math.round(spec.fireDamageReductionRatio * 100)} azaltır`
    );
  }
  if (spec.oreSenseRadiusTiles !== undefined && spec.oreSenseRadiusTiles > 0) {
    lines.push(
      `Cevher & Sandık Görüşü: ${spec.oreSenseRadiusTiles} blok çevredeki maden ve sandıkları parlatır`
    );
  }
  if (spec.magnetRadiusMultiplier !== undefined && spec.magnetRadiusMultiplier > 1) {
    const multText = Number.isInteger(spec.magnetRadiusMultiplier)
      ? `${spec.magnetRadiusMultiplier}x`
      : `${spec.magnetRadiusMultiplier.toFixed(1)}x`;
    lines.push(`Hazine Mıknatısı: Eşya çekim menzilini ${multText} katına çıkarır`);
  }
  if (spec.hpRegenPerSec !== undefined && spec.hpRegenPerSec > 0) {
    lines.push(`Pasif Can Yenileme: +${spec.hpRegenPerSec.toFixed(1)} HP/sn`);
  }
  if (spec.manaRegenMultiplier !== undefined && spec.manaRegenMultiplier > 1) {
    const pct = Math.round((spec.manaRegenMultiplier - 1) * 100);
    lines.push(`Hızlı Mana Yenileme: +%${pct} Mana yenilenme hızı`);
  }
  if (
    spec.lavaDamageMultiplier !== undefined &&
    spec.lavaDamageMultiplier < 1 &&
    !spec.fireDamageReductionRatio
  ) {
    const reductionPct = Math.round((1 - spec.lavaDamageMultiplier) * 100);
    lines.push(`Lav Koruması: Lav yanma hasarını %${reductionPct} azaltır`);
  }
  if (spec.damageReductionRatio !== undefined && spec.damageReductionRatio > 0) {
    const pct = Math.round(spec.damageReductionRatio * 100);
    lines.push(`Hasar Azaltma: Tüm gelen hasarları %${pct} azaltır`);
  }
  if (spec.dashCooldownReductionRatio !== undefined && spec.dashCooldownReductionRatio > 0) {
    const pct = Math.round(spec.dashCooldownReductionRatio * 100);
    lines.push(`Atılma Hızı: Atılma bekleme süresini %${pct} kısaltır`);
  }
  if (spec.magicDamageBonusRatio !== undefined && spec.magicDamageBonusRatio > 0) {
    const pct = Math.round(spec.magicDamageBonusRatio * 100);
    lines.push(`Kozmik Büyü Gücü: +%${pct} Büyü Hasarı`);
  }
  if (spec.physicalDamageBonusRatio !== undefined && spec.physicalDamageBonusRatio > 0) {
    const pct = Math.round(spec.physicalDamageBonusRatio * 100);
    lines.push(`Güneş Savaşçısı Gücü: +%${pct} Fiziksel Hasar`);
  }
  if (spec.manaCostReductionRatio !== undefined && spec.manaCostReductionRatio > 0) {
    const pct = Math.round(spec.manaCostReductionRatio * 100);
    lines.push(`Mana Verimi: Büyü ve katalizör mana bedelini %${pct} azaltır`);
  }
  if (spec.crimsonAura) {
    lines.push('Kızıl Göktaşı Halesi: Karakterin etrafında sıcak kızıl ışık halesi yayar');
  }
  if (spec.bonusMaxMinionSlots !== undefined && spec.bonusMaxMinionSlots > 0) {
    lines.push(`Minyon Komutası: +${Math.floor(spec.bonusMaxMinionSlots)} Maks. Minyon Yuvası`);
  }
  if (spec.etherDamageReductionRatio !== undefined && spec.etherDamageReductionRatio > 0) {
    lines.push(
      `Eter Havuzu Koruması: Eter yanma hasarını %${Math.round(spec.etherDamageReductionRatio * 100)} azaltır`
    );
  }
  if (spec.periodicHealPulseHp !== undefined && spec.periodicHealPulseHp > 0) {
    const sec = spec.periodicHealPulseSec ?? 5;
    lines.push(`Uçurum Nabzı: Her ${sec} saniyede bir +${Math.round(spec.periodicHealPulseHp)} Can darbesi yeniler`);
  }
  if (spec.meleeReflectFrostRatio !== undefined && spec.meleeReflectFrostRatio > 0) {
    lines.push(
      `Buz Yansıması: Yakın temas hasarının %${Math.round(spec.meleeReflectFrostRatio * 100)} kadarını saldırgana Buz hasarı olarak yansıtır`
    );
  }
  if (spec.unlimitedBreath) {
    lines.push('Sınırsız Su Altı Nefesi: Su altında nefes azalmaz');
  }
  if (spec.swimSpeedBonusRatio !== undefined && spec.swimSpeedBonusRatio > 0) {
    lines.push(`Akıntı Yüzüşü: Su altında +%${Math.round(spec.swimSpeedBonusRatio * 100)} yüzme hızı`);
  }
  if (spec.meleeDamageBonusRatio !== undefined && spec.meleeDamageBonusRatio > 0) {
    lines.push(`Döküm Gücü: +%${Math.round(spec.meleeDamageBonusRatio * 100)} Yakın Dövüş Hasarı`);
  }
  if (spec.critDamageBonusRatio !== undefined && spec.critDamageBonusRatio > 0) {
    lines.push(`Yarık Odağı: +%${Math.round(spec.critDamageBonusRatio * 100)} Kritik Hasar`);
  }
  if (spec.meleeReflectThornsRatio !== undefined && spec.meleeReflectThornsRatio > 0) {
    lines.push(
      `Diken Yansıması: Yakın temas hasarının %${Math.round(spec.meleeReflectThornsRatio * 100)} kadarını saldırgana geri yansıtır`
    );
  }
  if (spec.inWaterHpRegenPerSec !== undefined && spec.inWaterHpRegenPerSec > 0) {
    lines.push(`Mercan Şifası: Suda beklerken +${spec.inWaterHpRegenPerSec.toFixed(1)} HP/sn yeniler`);
  }
  if (spec.onKillMagmaSpark) {
    lines.push('Magma Saçılımı: Düşman öldürülünce etrafa 3 alevli kıvılcım fırlatır');
  }

  return lines;
}

export function isCombinableAccessory(item: ItemData): boolean {
  return Boolean(item.isCombinableAccessory);
}

const ORE_AND_CHEST_SENSE_BLOCK_IDS: ReadonlySet<number> = new Set<number>([
  BLOCK_ID.COPPER_ORE,
  BLOCK_ID.IRON_ORE,
  BLOCK_ID.GOLD_ORE,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.WATER_SILVER_ORE,
  BLOCK_ID.CORAL_CRYSTAL,
  BLOCK_ID.EARTH_ORE,
  BLOCK_ID.SKY_CRYSTAL,
  BLOCK_ID.SKY_ORE,
  BLOCK_ID.METEOR_ORE,
  BLOCK_ID.METEOR_ORE_BLOCK,
  BLOCK_ID.FROST_IRON_ORE,
  BLOCK_ID.FROST_CRYSTAL,
  BLOCK_ID.THUNDER_ORE,
  BLOCK_ID.LIGHTNING_CRYSTAL,
  BLOCK_ID.VOID_ORE,
  BLOCK_ID.SOLARIUM_ORE,
  BLOCK_ID.SHADOW_ORE,
  BLOCK_ID.ABYSS_CORE_ORE,
  BLOCK_ID.WOODEN_CHEST,
  BLOCK_ID.DUNGEON_CHEST,
  BLOCK_ID.LOCKED_BOSS_CHEST,
]);

/** Returns true if a foreground block should pulse under Miner's Goggles / Spelunker's Charm. */
export function isOreOrChestSenseBlock(blockId: number): boolean {
  return ORE_AND_CHEST_SENSE_BLOCK_IDS.has(blockId);
}

/** Formats active accessory abilities into a concise Turkish summary string for DevTools. */
export function formatActiveAccessorySummary(abilities: AccessoryAbilities): string {
  const tags: string[] = [];
  if (abilities.helmetLightRadiusTiles > 0) tags.push(`Kask Işığı ${abilities.helmetLightRadiusTiles}k`);
  if (abilities.miningSpeedBonusRatio > 0) {
    tags.push(`Kazma +%${Math.round(abilities.miningSpeedBonusRatio * 100)}`);
  }
  if (abilities.caveLightBonusTiles > 0) tags.push(`Yankı +${abilities.caveLightBonusTiles}k`);
  if (abilities.canDoubleJump) tags.push('Çift Zıplama');
  if (abilities.jumpBoostRatio > 0) tags.push(`Sıçrama +%${Math.round(abilities.jumpBoostRatio * 100)}`);
  if (abilities.canGlide) tags.push('Süzülüş');
  if (abilities.canSprint) tags.push(`Sprint ×${abilities.sprintSpeedMultiplier.toFixed(2)}`);
  if (abilities.canWallClimb) tags.push('Duvar Tırmanışı');
  if (abilities.fallDamageImmune) tags.push('Düşme Koruması');
  else if (abilities.fallDamageReductionRatio > 0) {
    tags.push(`Düşme -%${Math.round(abilities.fallDamageReductionRatio * 100)}`);
  }
  if (abilities.knockbackImmune) tags.push('Geri İtme Bağışıklığı');
  if (abilities.armorPenetration > 0) tags.push(`Zırh Delme +${abilities.armorPenetration}`);
  if (abilities.copperDropBonusRatio > 0) {
    tags.push(`Bakır +%${Math.round(abilities.copperDropBonusRatio * 100)}`);
  }
  if (abilities.bonusMagnetRadiusTiles > 0) {
    tags.push(`Çekim +${abilities.bonusMagnetRadiusTiles.toFixed(1)}k`);
  }
  if (abilities.nightOrUndergroundDamageRatio > 0) {
    tags.push(`Gece/Mağara +%${Math.round(abilities.nightOrUndergroundDamageRatio * 100)}`);
  }
  if (abilities.meleeInflictsBurn) tags.push('Yakın Yanma');
  if (abilities.oreSenseRadiusTiles > 0) tags.push(`Cevher ${abilities.oreSenseRadiusTiles}b`);
  if (abilities.magnetRadiusMultiplier > 1) tags.push(`Mıknatıs ×${abilities.magnetRadiusMultiplier.toFixed(1)}`);
  if (abilities.hpRegenPerSec > 0) tags.push(`+${abilities.hpRegenPerSec.toFixed(1)} HP/sn`);
  if (abilities.manaRegenMultiplier > 1) {
    tags.push(`+%${Math.round((abilities.manaRegenMultiplier - 1) * 100)} Mana`);
  }
  if (abilities.lavaDamageMultiplier < 1) {
    tags.push(`Lav -%${Math.round((1 - abilities.lavaDamageMultiplier) * 100)}`);
  }
  if (abilities.damageReductionRatio > 0) {
    tags.push(`Hasar -%${Math.round(abilities.damageReductionRatio * 100)}`);
  }
  if (abilities.dashCooldownReductionRatio > 0) {
    tags.push(`Atılma -%${Math.round(abilities.dashCooldownReductionRatio * 100)}`);
  }
  if (abilities.magicDamageBonusRatio > 0) {
    tags.push(`Büyü +%${Math.round(abilities.magicDamageBonusRatio * 100)}`);
  }
  if (abilities.physicalDamageBonusRatio > 0) {
    tags.push(`Fiziksel +%${Math.round(abilities.physicalDamageBonusRatio * 100)}`);
  }
  if (abilities.manaCostReductionRatio > 0) {
    tags.push(`Mana Bedeli -%${Math.round(abilities.manaCostReductionRatio * 100)}`);
  }
  if (abilities.bonusMaxMinionSlots > 0) {
    tags.push(`+${abilities.bonusMaxMinionSlots} Minyon`);
  }
  if (abilities.etherDamageReductionRatio > 0) {
    tags.push(`Eter -%${Math.round(abilities.etherDamageReductionRatio * 100)}`);
  }
  if (abilities.periodicHealPulseHp > 0) {
    tags.push(`+${abilities.periodicHealPulseHp} HP/${abilities.periodicHealPulseSec}s`);
  }
  if (abilities.meleeReflectFrostRatio > 0) {
    tags.push(`Buz Yansıtma %${Math.round(abilities.meleeReflectFrostRatio * 100)}`);
  }
  if (abilities.unlimitedBreath) tags.push('Sınırsız Nefes');
  if (abilities.swimSpeedBonusRatio > 0) {
    tags.push(`Yüzme +%${Math.round(abilities.swimSpeedBonusRatio * 100)}`);
  }
  if (abilities.meleeDamageBonusRatio > 0) {
    tags.push(`Yakın +%${Math.round(abilities.meleeDamageBonusRatio * 100)}`);
  }
  if (abilities.critDamageBonusRatio > 0) {
    tags.push(`Kritik Hasar +%${Math.round(abilities.critDamageBonusRatio * 100)}`);
  }
  if (abilities.meleeReflectThornsRatio > 0) {
    tags.push(`Diken %${Math.round(abilities.meleeReflectThornsRatio * 100)}`);
  }
  if (abilities.inWaterHpRegenPerSec > 0) {
    tags.push(`Suda +${abilities.inWaterHpRegenPerSec.toFixed(1)} HP/sn`);
  }
  if (abilities.onKillMagmaSpark) {
    tags.push('Magma Kıvılcımı');
  }
  return tags.length > 0 ? tags.join(' · ') : 'Aktif özel aksesuar yeteneği yok';
}
