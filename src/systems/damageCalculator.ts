import type { DamageType, ElementResistances } from '../data/types';

export const CRIT_BASE_CHANCE = 0.05;
export const CRIT_MAX_CHANCE = 0.75;
export const CRIT_DEFAULT_MULTIPLIER = 1.5;

export const MIN_ELEMENT_RESISTANCE = -0.5;
export const MAX_ELEMENT_RESISTANCE = 0.85;
export const SHIELDED_DAMAGE_MULTIPLIER = 0.65; // -35% incoming damage while Shielded
export const BLOCK_DAMAGE_MULTIPLIER = 0.4; // -60% incoming damage while Blocking
export const SHOCKED_CRIT_DAMAGE_MULTIPLIER = 1.2; // +20% incoming crit damage while Shocked

export interface DamageCalculationInput {
  readonly baseDamage: number;
  readonly statBonus?: number;
  readonly extraBonus?: number;
  readonly damageType: DamageType;
  readonly critChance?: number;
  readonly critMultiplier?: number;
  readonly targetDefense?: number;
  readonly armorPenetration?: number;
  readonly targetResistances?: ElementResistances;
  readonly isTargetInvulnerable?: boolean;
  readonly isTargetParrying?: boolean;
  readonly isTargetShielded?: boolean;
  readonly isTargetBlocking?: boolean;
  readonly isTargetShocked?: boolean;
  /** Optional deterministic RNG in [0, 1) for tests. Defaults to Math.random. */
  readonly randomFn?: () => number;
}

export interface DamageCalculationResult {
  readonly finalDamage: number;
  readonly rawDamage: number;
  readonly isCrit: boolean;
  readonly defenseMultiplier: number;
  readonly elementMultiplier: number;
  readonly shieldedMultiplier: number;
  readonly blockedMultiplier: number;
  readonly damageType: DamageType;
  readonly resisted: boolean;
  readonly weak: boolean;
  readonly evaded: boolean;
  readonly parried: boolean;
}

export function clampCritChance(chance: number): number {
  if (!Number.isFinite(chance)) {
    return CRIT_BASE_CHANCE;
  }
  return Math.max(0, Math.min(CRIT_MAX_CHANCE, chance));
}

export function clampElementResistance(resistance: number): number {
  if (!Number.isFinite(resistance)) {
    return 0;
  }
  return Math.max(MIN_ELEMENT_RESISTANCE, Math.min(MAX_ELEMENT_RESISTANCE, resistance));
}

/**
 * Physical defense mitigation: M_savunma = 100 / (100 + Math.max(0, targetDefense)).
 * Strictly applies to 'physical' damage only; elemental damage ignores physical defense (returns 1.0).
 */
export function calculatePhysicalDefenseMultiplier(
  damageType: DamageType,
  targetDefense: number
): number {
  if (damageType !== 'physical') {
    return 1.0;
  }
  const safeDef = Number.isFinite(targetDefense) ? Math.max(0, targetDefense) : 0;
  return 100 / (100 + safeDef);
}

/**
 * Elemental resistance multiplier: M_element = 1 - clamp(resistance, -0.50, 0.85).
 * Strictly applies to elemental damage only ('fire' | 'water' | 'earth' | 'air').
 * Physical damage ignores elemental resistances (returns 1.0).
 */
export function calculateElementMultiplier(
  damageType: DamageType,
  targetResistances?: ElementResistances
): number {
  if (damageType === 'physical') {
    return 1.0;
  }
  const rawRes = targetResistances?.[damageType] ?? 0;
  const clamped = clampElementResistance(rawRes);
  return Number((1 - clamped).toFixed(4));
}

/**
 * Independent Defense & Elemental Resistance Damage Calculator (MASTER_GDD):
 * D_son = (D_temel + D_stat + D_ek) * M_kritik * M_savunma * M_element
 * plus Shielded (-35%) and Block (-60%) modifiers; i-frame or Parry returns 0.
 */
export function calculateDamage(input: DamageCalculationInput): DamageCalculationResult {
  const baseDamage = Math.max(0, Number.isFinite(input.baseDamage) ? input.baseDamage : 0);
  const statBonus = Number.isFinite(input.statBonus ?? 0) ? (input.statBonus ?? 0) : 0;
  const extraBonus = Number.isFinite(input.extraBonus ?? 0) ? (input.extraBonus ?? 0) : 0;
  const rawDamage = Math.max(0, baseDamage + statBonus + extraBonus);

  if (input.isTargetInvulnerable) {
    return {
      finalDamage: 0,
      rawDamage,
      isCrit: false,
      defenseMultiplier: 1,
      elementMultiplier: 1,
      shieldedMultiplier: 1,
      blockedMultiplier: 1,
      damageType: input.damageType,
      resisted: false,
      weak: false,
      evaded: true,
      parried: false,
    };
  }

  if (input.isTargetParrying) {
    return {
      finalDamage: 0,
      rawDamage,
      isCrit: false,
      defenseMultiplier: 1,
      elementMultiplier: 1,
      shieldedMultiplier: 1,
      blockedMultiplier: 1,
      damageType: input.damageType,
      resisted: false,
      weak: false,
      evaded: false,
      parried: true,
    };
  }

  const critChance = clampCritChance(input.critChance ?? CRIT_BASE_CHANCE);
  const baseCritMultiplier =
    input.critMultiplier !== undefined && Number.isFinite(input.critMultiplier) && input.critMultiplier > 1
      ? input.critMultiplier
      : CRIT_DEFAULT_MULTIPLIER;
  const critMultiplier = input.isTargetShocked
    ? Number((baseCritMultiplier * SHOCKED_CRIT_DAMAGE_MULTIPLIER).toFixed(4))
    : baseCritMultiplier;
  const roll = (input.randomFn ?? Math.random)();
  const isCrit = roll < critChance;
  const mCrit = isCrit ? critMultiplier : 1.0;

  const effectiveDefense = Math.max(
    0,
    (input.targetDefense ?? 0) - Math.max(0, input.armorPenetration ?? 0)
  );
  const defenseMultiplier = calculatePhysicalDefenseMultiplier(
    input.damageType,
    effectiveDefense
  );
  const elementMultiplier = calculateElementMultiplier(
    input.damageType,
    input.targetResistances
  );
  const shieldedMultiplier = input.isTargetShielded ? SHIELDED_DAMAGE_MULTIPLIER : 1.0;
  const blockedMultiplier = input.isTargetBlocking ? BLOCK_DAMAGE_MULTIPLIER : 1.0;

  const computed =
    rawDamage *
    mCrit *
    defenseMultiplier *
    elementMultiplier *
    shieldedMultiplier *
    blockedMultiplier;

  const finalDamage = rawDamage > 0 ? Math.max(1, Math.round(computed)) : 0;

  return {
    finalDamage,
    rawDamage,
    isCrit,
    defenseMultiplier,
    elementMultiplier,
    shieldedMultiplier,
    blockedMultiplier,
    damageType: input.damageType,
    resisted: elementMultiplier < 0.999,
    weak: elementMultiplier > 1.001,
    evaded: false,
    parried: false,
  };
}
