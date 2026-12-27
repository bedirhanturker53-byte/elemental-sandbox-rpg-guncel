import { isBlockSolid } from '../../data/BlockRegistry';
import type { DamageType, StatusEffectId } from '../../data/types';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';

export const PROJECTILE_POOL_CAPACITY = 64;
export const ARROW_GRAVITY_PX_PER_SEC2 = 240;

export type ProjectileOwner = 'player' | 'enemy';

export type ProjectileKind =
  | 'bow_arrow'
  | 'charged_arrow'
  | 'crossbow_bolt'
  | 'staff_bolt'
  | 'staff_orb'
  | 'fireball'
  | 'wind_blade'
  | 'water_bolt'
  | 'stone_bolt'
  | 'tornado'
  | 'magma_bolt'
  | 'storm_bolt'
  | 'boulder'
  | 'trap_dart'
  | 'ice_shard'
  | 'glacier_lance'
  | 'spark_bolt'
  | 'boomerang_wood'
  | 'boomerang_frost'
  | 'boomerang_ember'
  | 'yoyo_iron'
  | 'yoyo_obsidian'
  | 'yoyo_tempest'
  | 'arrow_fire'
  | 'arrow_frost'
  | 'arrow_pierce'
  | 'arrow_lightning'
  | 'starfury_star'
  | 'feather_dart'
  | 'spore_bolt'
  | 'wind_fang_slash'
  | 'yoyo_static_spark'
  | 'void_rift_bolt'
  | 'solarium_wave'
  | 'sun_pierce_arrow'
  | 'void_bolt'
  | 'crimson_beam'
  | 'void_singularity'
  | 'solar_eclipse_wave'
  | 'abyss_crescent'
  | 'abyss_rend_wave'
  | 'ether_wisp_orb'
  | 'tidal_surge_wave'
  | 'astral_homing_arrow'
  | 'solar_phalanx_spark'
  | 'crystal_rail_arrow'
  | 'frost_beam_bolt'
  | 'astral_prism_shot'
  | 'magma_split_spark'
  | 'crystal_lancer_beam'
  | 'frost_sniper_arrow'
  | 'void_prism_beam';

export function isBoomerangProjectileKind(kind: ProjectileKind): boolean {
  return (
    kind === 'boomerang_wood' ||
    kind === 'boomerang_frost' ||
    kind === 'boomerang_ember'
  );
}

export function isYoyoProjectileKind(kind: ProjectileKind): boolean {
  return (
    kind === 'yoyo_iron' ||
    kind === 'yoyo_obsidian' ||
    kind === 'yoyo_tempest' ||
    kind === 'yoyo_static_spark'
  );
}

export interface ProjectileBlockGrid {
  readonly width: number;
  readonly height: number;
  getFg(x: number, y: number): number;
}

export interface ProjectileSlotState {
  active: boolean;
  owner: ProjectileOwner;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  rotationRad: number;
  damage: number;
  damageType: DamageType;
  isCrit: boolean;
  label: string;
  sourceName: string;
  aoeRadiusPx: number;
  piercing: boolean;
  pierceRemaining: number;
  hasHitDummy: boolean;
  hitTargetIds: Set<string>;
  ttlSec: number;
  ageSec: number;
  radiusPx: number;
  statusEffectId: StatusEffectId | null;
  statusDurationMs: number;
  statusPower: number;
  secondaryStatusEffectId: StatusEffectId | null;
  secondaryStatusDurationMs: number;
  secondaryStatusPower: number;
  knockbackStrength: number;
  multiHitIntervalSec: number;
  multiHitTimerSec: number;
  vampiricHealHp: number;
  // v3.4.0 Boomerang fields
  boomerangItemId: string;
  boomerangMaxRangePx: number;
  boomerangReturnSpeed: number;
  boomerangTraveledPx: number;
  boomerangReturning: boolean;
  boomerangReturnDamageMultiplier: number;
  boomerangPierceOnReturn: boolean;
  // v3.4.0 Yoyo fields
  yoyoTetherRangePx: number;
  yoyoMaxDurationSec: number;
  yoyoFollowSpring: number;
  yoyoRetracting: boolean;
  yoyoStringColor: number;
  yoyoGlowColor: number;
  // v3.4.0 Chain Lightning Arrow fields
  chainLightningCount: number;
  chainLightningRadiusPx: number;
  chainDamageRatio: number;
  // v4.4.0 Biome Dungeon Relic projectile fields (wall bounce & gentle homing)
  bouncesRemaining: number;
  homingStrength: number;
  // v4.8.1/v4.8.2 Optional custom 4x3 PNG boss Row 2 VFX sprite override
  customTextureKey: string | null;
  customFrameIndex: number;
  customScale: number;
  customSpinRadPerSec: number;
  onImpactCustomFrame: number | null;
  onImpactDisplayPx: number;
}

export interface SpawnProjectileInput {
  readonly owner?: ProjectileOwner;
  readonly kind: ProjectileKind;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly damage: number;
  readonly damageType?: DamageType;
  readonly isCrit: boolean;
  readonly label: string;
  readonly sourceName?: string;
  readonly ttlSec?: number;
  readonly aoeRadiusPx?: number;
  readonly piercing?: boolean;
  readonly pierceCount?: number;
  readonly statusEffectId?: StatusEffectId | null;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
  readonly secondaryStatusEffectId?: StatusEffectId | null;
  readonly secondaryStatusDurationMs?: number;
  readonly secondaryStatusPower?: number;
  readonly knockbackStrength?: number;
  readonly multiHitIntervalSec?: number;
  readonly vampiricHealHp?: number;
  readonly boomerangItemId?: string;
  readonly boomerangMaxRangePx?: number;
  readonly boomerangReturnSpeed?: number;
  readonly boomerangReturnDamageMultiplier?: number;
  readonly boomerangPierceOnReturn?: boolean;
  readonly yoyoTetherRangePx?: number;
  readonly yoyoMaxDurationSec?: number;
  readonly yoyoFollowSpring?: number;
  readonly yoyoStringColor?: number;
  readonly yoyoGlowColor?: number;
  readonly chainLightningCount?: number;
  readonly chainLightningRadiusPx?: number;
  readonly chainDamageRatio?: number;
  readonly maxBounces?: number;
  readonly homingStrength?: number;
  readonly customTextureKey?: string;
  readonly customFrameIndex?: number;
  readonly customScale?: number;
  readonly customVfxFrame?: number;
  readonly customDisplayPx?: number;
  readonly customSpinRadPerSec?: number;
  readonly customGravityPx?: number;
  readonly onImpactCustomFrame?: number;
  readonly onImpactDisplayPx?: number;
}

export type ProjectileStepOutcome = 'alive' | 'hit_block' | 'expired';

export function createProjectileSlot(): ProjectileSlotState {
  return {
    active: false,
    owner: 'player',
    kind: 'bow_arrow',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gravity: 0,
    rotationRad: 0,
    damage: 0,
    damageType: 'physical',
    isCrit: false,
    label: '',
    sourceName: '',
    aoeRadiusPx: 0,
    piercing: false,
    pierceRemaining: 0,
    hasHitDummy: false,
    hitTargetIds: new Set<string>(),
    ttlSec: 0,
    ageSec: 0,
    radiusPx: 4,
    statusEffectId: null,
    statusDurationMs: 0,
    statusPower: 0,
    secondaryStatusEffectId: null,
    secondaryStatusDurationMs: 0,
    secondaryStatusPower: 0,
    knockbackStrength: 0,
    multiHitIntervalSec: 0,
    multiHitTimerSec: 0,
    vampiricHealHp: 0,
    boomerangItemId: '',
    boomerangMaxRangePx: 180,
    boomerangReturnSpeed: 360,
    boomerangTraveledPx: 0,
    boomerangReturning: false,
    boomerangReturnDamageMultiplier: 1.15,
    boomerangPierceOnReturn: false,
    yoyoTetherRangePx: 140,
    yoyoMaxDurationSec: 4.0,
    yoyoFollowSpring: 10,
    yoyoRetracting: false,
    yoyoStringColor: 0xe2e8f0,
    yoyoGlowColor: 0x94a3b8,
    chainLightningCount: 0,
    chainLightningRadiusPx: 0,
    chainDamageRatio: 0.72,
    bouncesRemaining: 0,
    homingStrength: 0,
    customTextureKey: null,
    customFrameIndex: 0,
    customScale: 1,
    customSpinRadPerSec: 0,
    onImpactCustomFrame: null,
    onImpactDisplayPx: 84,
  };
}

export function getGravityForProjectileKind(kind: ProjectileKind): number {
  if (
    kind === 'bow_arrow' ||
    kind === 'arrow_fire' ||
    kind === 'arrow_frost'
  ) {
    return ARROW_GRAVITY_PX_PER_SEC2;
  }
  if (
    kind === 'charged_arrow' ||
    kind === 'arrow_pierce' ||
    kind === 'arrow_lightning' ||
    kind === 'sun_pierce_arrow'
  ) {
    return ARROW_GRAVITY_PX_PER_SEC2 * 0.45;
  }
  if (kind === 'boulder' || kind === 'stone_bolt') {
    return kind === 'stone_bolt' ? 180 : 320;
  }
  return 0;
}

function getDefaultDamageType(kind: ProjectileKind): DamageType {
  if (
    kind === 'fireball' ||
    kind === 'magma_bolt' ||
    kind === 'boomerang_ember' ||
    kind === 'yoyo_obsidian' ||
    kind === 'arrow_fire' ||
    kind === 'solarium_wave' ||
    kind === 'sun_pierce_arrow' ||
    kind === 'crimson_beam' ||
    kind === 'solar_eclipse_wave' ||
    kind === 'solar_phalanx_spark' ||
    kind === 'magma_split_spark'
  ) {
    return 'fire';
  }
  if (kind === 'water_bolt' || kind === 'tidal_surge_wave') return 'water';
  if (
    kind === 'wind_blade' ||
    kind === 'storm_bolt' ||
    kind === 'tornado' ||
    kind === 'starfury_star' ||
    kind === 'feather_dart' ||
    kind === 'wind_fang_slash'
  ) {
    return 'air';
  }
  if (
    kind === 'boulder' ||
    kind === 'stone_bolt' ||
    kind === 'spore_bolt' ||
    kind === 'crystal_rail_arrow' ||
    kind === 'crystal_lancer_beam'
  ) {
    return 'earth';
  }
  if (
    kind === 'ice_shard' ||
    kind === 'glacier_lance' ||
    kind === 'boomerang_frost' ||
    kind === 'arrow_frost' ||
    kind === 'frost_beam_bolt' ||
    kind === 'frost_sniper_arrow'
  ) {
    return 'frost';
  }
  if (
    kind === 'spark_bolt' ||
    kind === 'yoyo_tempest' ||
    kind === 'yoyo_static_spark' ||
    kind === 'arrow_lightning' ||
    kind === 'void_rift_bolt' ||
    kind === 'void_bolt' ||
    kind === 'void_singularity' ||
    kind === 'abyss_crescent' ||
    kind === 'abyss_rend_wave' ||
    kind === 'ether_wisp_orb' ||
    kind === 'astral_homing_arrow' ||
    kind === 'astral_prism_shot' ||
    kind === 'void_prism_beam'
  ) {
    return 'lightning';
  }
  return 'physical';
}

export function allocateProjectileSlot(slots: readonly ProjectileSlotState[]): number {
  let oldestIndex = 0;
  let oldestAge = -1;

  for (let i = 0; i < slots.length; i += 1) {
    if (!slots[i].active) {
      return i;
    }
    if (slots[i].ageSec > oldestAge) {
      oldestAge = slots[i].ageSec;
      oldestIndex = i;
    }
  }

  return oldestIndex;
}

export function activateProjectileSlot(
  slot: ProjectileSlotState,
  input: SpawnProjectileInput
): void {
  slot.active = true;
  slot.owner = input.owner ?? 'player';
  slot.kind = input.kind;
  slot.x = input.x;
  slot.y = input.y;
  slot.vx = input.vx;
  slot.vy = input.vy;
  slot.gravity =
    input.customGravityPx !== undefined
      ? input.customGravityPx
      : getGravityForProjectileKind(input.kind);
  slot.rotationRad = Math.atan2(input.vy, input.vx);
  slot.damage = Math.max(1, Math.round(input.damage));
  slot.damageType = input.damageType ?? getDefaultDamageType(input.kind);
  slot.isCrit = input.isCrit;
  slot.label = input.label;
  slot.sourceName = input.sourceName ?? input.label;

  if (input.aoeRadiusPx !== undefined) {
    slot.aoeRadiusPx = input.aoeRadiusPx;
  } else if (input.kind === 'void_singularity') {
    slot.aoeRadiusPx = 52;
  } else if (input.kind === 'staff_orb') {
    slot.aoeRadiusPx = 2.5 * TILE_SIZE;
  } else if (input.kind === 'fireball') {
    slot.aoeRadiusPx = 2.2 * TILE_SIZE;
  } else {
    slot.aoeRadiusPx = 0;
  }

  slot.piercing =
    input.piercing ??
    (input.kind === 'charged_arrow' ||
      input.kind === 'crossbow_bolt' ||
      input.kind === 'wind_blade' ||
      input.kind === 'tornado' ||
      input.kind === 'glacier_lance' ||
      isYoyoProjectileKind(input.kind));
  slot.pierceRemaining = Math.max(
    0,
    Math.floor(
      input.pierceCount ??
        (input.kind === 'arrow_pierce' || input.kind === 'solar_eclipse_wave'
          ? 2
          : input.kind === 'void_rift_bolt' ||
              input.kind === 'sun_pierce_arrow' ||
              input.kind === 'abyss_crescent' ||
              input.kind === 'crystal_rail_arrow'
            ? 3
            : input.kind === 'abyss_rend_wave' || input.kind === 'astral_prism_shot'
              ? 4
              : 0)
    )
  );
  slot.hasHitDummy = false;
  slot.hitTargetIds.clear();
  slot.ttlSec =
    input.ttlSec ??
    (isYoyoProjectileKind(input.kind)
      ? (input.yoyoMaxDurationSec ?? 4.5) + 1.5
      : isBoomerangProjectileKind(input.kind)
        ? 4.0
        : input.kind === 'tornado'
          ? 2.8
          : input.kind === 'staff_orb' || input.kind === 'fireball'
            ? 2.2
            : 2.6);
  slot.ageSec = 0;
  slot.radiusPx =
    input.kind === 'tornado'
      ? 11
      : isBoomerangProjectileKind(input.kind) || isYoyoProjectileKind(input.kind)
        ? 8
        : input.kind === 'staff_orb' ||
            input.kind === 'fireball' ||
            input.kind === 'magma_bolt' ||
            input.kind === 'boulder' ||
            input.kind === 'solarium_wave' ||
            input.kind === 'void_singularity' ||
            input.kind === 'solar_eclipse_wave' ||
            input.kind === 'abyss_crescent' ||
            input.kind === 'abyss_rend_wave'
          ? 7
          : input.kind === 'wind_blade' ||
              input.kind === 'storm_bolt' ||
              input.kind === 'water_bolt' ||
              input.kind === 'stone_bolt' ||
              input.kind === 'glacier_lance' ||
              input.kind === 'ice_shard' ||
              input.kind === 'spark_bolt' ||
              input.kind === 'void_rift_bolt' ||
              input.kind === 'void_bolt' ||
              input.kind === 'crimson_beam' ||
              input.kind === 'ether_wisp_orb' ||
              input.kind === 'crystal_rail_arrow' ||
              input.kind === 'frost_beam_bolt' ||
              input.kind === 'astral_prism_shot' ||
              input.kind === 'magma_split_spark' ||
              input.kind === 'crystal_lancer_beam' ||
              input.kind === 'frost_sniper_arrow' ||
              input.kind === 'void_prism_beam'
            ? 5
            : 4;
  slot.statusEffectId = input.statusEffectId ?? null;
  slot.statusDurationMs = input.statusDurationMs ?? 0;
  slot.statusPower = input.statusPower ?? 0;
  slot.secondaryStatusEffectId = input.secondaryStatusEffectId ?? null;
  slot.secondaryStatusDurationMs = input.secondaryStatusDurationMs ?? 0;
  slot.secondaryStatusPower = input.secondaryStatusPower ?? 0;
  slot.knockbackStrength = input.knockbackStrength ?? 0;
  slot.multiHitIntervalSec =
    input.multiHitIntervalSec ??
    (input.kind === 'tornado' ? 0.28 : isYoyoProjectileKind(input.kind) ? 0.3 : 0);
  slot.multiHitTimerSec = 0;
  slot.vampiricHealHp = input.vampiricHealHp ?? 0;

  // v3.4.0 Boomerang state
  slot.boomerangItemId = input.boomerangItemId ?? '';
  slot.boomerangMaxRangePx = input.boomerangMaxRangePx ?? 180;
  slot.boomerangReturnSpeed = input.boomerangReturnSpeed ?? 360;
  slot.boomerangTraveledPx = 0;
  slot.boomerangReturning = false;
  slot.boomerangReturnDamageMultiplier = input.boomerangReturnDamageMultiplier ?? 1.15;
  slot.boomerangPierceOnReturn = input.boomerangPierceOnReturn ?? false;

  // v3.4.0 Yoyo state
  slot.yoyoTetherRangePx = input.yoyoTetherRangePx ?? 140;
  slot.yoyoMaxDurationSec = input.yoyoMaxDurationSec ?? 4.0;
  slot.yoyoFollowSpring = input.yoyoFollowSpring ?? 10;
  slot.yoyoRetracting = false;
  slot.yoyoStringColor = input.yoyoStringColor ?? 0xe2e8f0;
  slot.yoyoGlowColor = input.yoyoGlowColor ?? 0x94a3b8;

  // v3.4.0 Chain Lightning state
  slot.chainLightningCount = Math.max(0, Math.floor(input.chainLightningCount ?? 0));
  slot.chainLightningRadiusPx = input.chainLightningRadiusPx ?? 140;
  slot.chainDamageRatio = input.chainDamageRatio ?? 0.72;

  // v4.4.0 Bounce & Homing state
  slot.bouncesRemaining = Math.max(
    0,
    Math.floor(input.maxBounces ?? (input.kind === 'tidal_surge_wave' ? 3 : 0))
  );
  slot.homingStrength =
    input.homingStrength ?? (input.kind === 'astral_homing_arrow' ? 5.5 : 0);

  // v4.8.1/v4.8.2 Custom Row 2 PNG boss VFX sprite override
  slot.customTextureKey = input.customTextureKey ?? null;
  slot.customFrameIndex = input.customFrameIndex ?? 0;
  slot.customScale = input.customScale ?? 1;
  slot.customSpinRadPerSec = input.customSpinRadPerSec ?? 0;
  slot.onImpactCustomFrame = input.onImpactCustomFrame ?? null;
  slot.onImpactDisplayPx = input.onImpactDisplayPx ?? 84;
}

export function stepProjectile(
  slot: ProjectileSlotState,
  grid: ProjectileBlockGrid,
  dtSec: number
): ProjectileStepOutcome {
  if (!slot.active) {
    return 'expired';
  }

  const clampedDt = Math.min(0.05, Math.max(0, dtSec));
  slot.ageSec += clampedDt;
  if (slot.ageSec >= slot.ttlSec) {
    slot.active = false;
    return 'expired';
  }

  if (slot.multiHitIntervalSec > 0) {
    slot.multiHitTimerSec += clampedDt;
    if (slot.multiHitTimerSec >= slot.multiHitIntervalSec) {
      slot.multiHitTimerSec = 0;
      slot.hitTargetIds.clear();
    }
  }

  slot.vy += slot.gravity * clampedDt;

  const dx = slot.vx * clampedDt;
  const dy = slot.vy * clampedDt;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 6));
  const stepX = dx / steps;
  const stepY = dy / steps;

  for (let s = 0; s < steps; s += 1) {
    const nextX = slot.x + stepX;
    const nextY = slot.y + stepY;
    const tx = Math.floor(nextX / TILE_SIZE);
    const ty = Math.floor(nextY / TILE_SIZE);

    if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) {
      slot.active = false;
      return 'expired';
    }

    const passesThroughBlocks = slot.kind === 'abyss_crescent';
    const blockId = grid.getFg(tx, ty);
    if (!passesThroughBlocks && isBlockSolid(blockId)) {
      if (slot.bouncesRemaining > 0) {
        slot.bouncesRemaining -= 1;
        const prevTx = Math.floor(slot.x / TILE_SIZE);
        const prevTy = Math.floor(slot.y / TILE_SIZE);
        const hitHorizontal = tx !== prevTx;
        const hitVertical = ty !== prevTy;
        if (hitHorizontal) {
          slot.vx = -slot.vx;
        }
        if (hitVertical || !hitHorizontal) {
          slot.vy = -slot.vy;
        }
        slot.hitTargetIds.clear();
        slot.rotationRad = Math.atan2(slot.vy, slot.vx);
        return 'alive';
      }
      slot.x = nextX;
      slot.y = nextY;
      slot.active = false;
      return 'hit_block';
    }

    slot.x = nextX;
    slot.y = nextY;
  }

  slot.rotationRad = Math.atan2(slot.vy, slot.vx);
  return 'alive';
}

export function projectileHitsCircle(
  slot: ProjectileSlotState,
  targetX: number,
  targetY: number,
  targetRadiusPx: number
): boolean {
  if (!slot.active) {
    return false;
  }
  const dx = slot.x - targetX;
  const dy = slot.y - targetY;
  const combined = slot.radiusPx + targetRadiusPx;
  return dx * dx + dy * dy <= combined * combined;
}
