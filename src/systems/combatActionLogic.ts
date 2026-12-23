import type {
  AttackType,
  DamageType,
  DerivedCharacterStats,
  ElementResistances,
  ItemData,
  WeaponType,
} from '../data/types';
import { getSetElementDamageBonus } from './armorSetLogic';
import { calculateDamage } from './damageCalculator';

export const DASH_DURATION_MS = 180;
export const DASH_IFRAME_MS = 220;
export const DASH_SPEED_PX_PER_SEC = 420;
export const SHIELD_PARRY_WINDOW_MS = 200;
export const SHIELD_BLOCK_REDUCTION = 0.6;
export const SHIELD_MOVE_SPEED_MULTIPLIER = 0.5;
export const BOW_MAX_CHARGE_MS = 750;
export const STAFF_SPECIAL_MANA_COST = 15;

export interface DashRuntimeState {
  readonly isDashing: boolean;
  readonly isInvulnerable: boolean;
  readonly direction: -1 | 1;
  readonly dashRemainingMs: number;
  readonly iframeRemainingMs: number;
  readonly cooldownRemainingMs: number;
  readonly cooldownTotalMs: number;
}

export function createInitialDashState(cooldownTotalMs: number = 1125): DashRuntimeState {
  return {
    isDashing: false,
    isInvulnerable: false,
    direction: 1,
    dashRemainingMs: 0,
    iframeRemainingMs: 0,
    cooldownRemainingMs: 0,
    cooldownTotalMs: Math.max(600, Math.round(cooldownTotalMs)),
  };
}

export function triggerDashState(
  state: DashRuntimeState,
  direction: -1 | 1,
  cooldownTotalMs: number
): { readonly next: DashRuntimeState; readonly triggered: boolean } {
  if (state.cooldownRemainingMs > 0 || state.isDashing) {
    return { next: state, triggered: false };
  }

  const safeCooldown = Math.max(600, Math.round(cooldownTotalMs));
  return {
    triggered: true,
    next: {
      isDashing: true,
      isInvulnerable: true,
      direction,
      dashRemainingMs: DASH_DURATION_MS,
      iframeRemainingMs: DASH_IFRAME_MS,
      cooldownRemainingMs: safeCooldown,
      cooldownTotalMs: safeCooldown,
    },
  };
}

export function stepDashState(
  state: DashRuntimeState,
  dtMs: number
): DashRuntimeState {
  const safeDt = Math.max(0, dtMs);
  const dashRemainingMs = Math.max(0, state.dashRemainingMs - safeDt);
  const iframeRemainingMs = Math.max(0, state.iframeRemainingMs - safeDt);
  const cooldownRemainingMs = Math.max(0, state.cooldownRemainingMs - safeDt);

  return {
    ...state,
    dashRemainingMs,
    iframeRemainingMs,
    cooldownRemainingMs,
    isDashing: dashRemainingMs > 0,
    isInvulnerable: iframeRemainingMs > 0,
  };
}

export interface ShieldBlockState {
  readonly isBlocking: boolean;
  readonly blockElapsedMs: number;
  readonly isParryWindow: boolean;
}

export function createInitialShieldState(): ShieldBlockState {
  return {
    isBlocking: false,
    blockElapsedMs: 0,
    isParryWindow: false,
  };
}

export function stepShieldBlockState(
  state: ShieldBlockState,
  holdingBlock: boolean,
  dtMs: number
): ShieldBlockState {
  if (!holdingBlock) {
    if (!state.isBlocking && state.blockElapsedMs === 0) {
      return state;
    }
    return {
      isBlocking: false,
      blockElapsedMs: 0,
      isParryWindow: false,
    };
  }

  const safeDt = Math.max(0, dtMs);
  const elapsed = state.isBlocking ? state.blockElapsedMs + safeDt : 0;
  return {
    isBlocking: true,
    blockElapsedMs: elapsed,
    isParryWindow: elapsed <= SHIELD_PARRY_WINDOW_MS,
  };
}

export type IncomingHitOutcomeType = 'evaded' | 'parried' | 'blocked' | 'hit';

export interface IncomingHitResolution {
  readonly outcome: IncomingHitOutcomeType;
  readonly finalDamage: number;
  readonly label: string;
}

/**
 * Resolves incoming test damage against Dash i-frames, Shield Parry (<=200ms), Shield Block (-60%),
 * and optional Shielded status (-35%) + elemental resistance.
 */
export function resolveIncomingHit(
  rawDamage: number,
  isInvulnerable: boolean,
  shieldState: ShieldBlockState,
  options?: {
    readonly damageType?: DamageType;
    readonly targetDefense?: number;
    readonly targetResistances?: ElementResistances;
    readonly isTargetShielded?: boolean;
    readonly unblockable?: boolean;
  }
): IncomingHitResolution {
  const safeDamage = Math.max(0, Math.round(rawDamage));

  if (isInvulnerable) {
    return {
      outcome: 'evaded',
      finalDamage: 0,
      label: 'KAÇINDI!',
    };
  }

  const unblockable = options?.unblockable === true;
  const effectiveBlocking = !unblockable && shieldState.isBlocking;
  const effectiveParry = !unblockable && shieldState.isBlocking && shieldState.isParryWindow;

  if (effectiveParry) {
    return {
      outcome: 'parried',
      finalDamage: 0,
      label: 'PARRY! (0)',
    };
  }

  const hasMitigationOptions = options !== undefined;

  if (!hasMitigationOptions) {
    if (effectiveBlocking) {
      const blockedDamage = Math.max(1, Math.round(safeDamage * (1 - SHIELD_BLOCK_REDUCTION)));
      return {
        outcome: 'blocked',
        finalDamage: blockedDamage,
        label: `-${blockedDamage} (BLOK)`,
      };
    }

    return {
      outcome: 'hit',
      finalDamage: safeDamage,
      label: `-${safeDamage}`,
    };
  }

  const calc = calculateDamage({
    baseDamage: safeDamage,
    damageType: options.damageType ?? 'physical',
    critChance: 0,
    targetDefense: options.targetDefense ?? 0,
    targetResistances: options.targetResistances,
    isTargetShielded: options.isTargetShielded ?? false,
    isTargetBlocking: effectiveBlocking,
    randomFn: () => 0.99,
  });

  if (effectiveBlocking) {
    return {
      outcome: 'blocked',
      finalDamage: calc.finalDamage,
      label: options.isTargetShielded
        ? `-${calc.finalDamage} (BLOK+KALKAN)`
        : `-${calc.finalDamage} (BLOK)`,
    };
  }

  return {
    outcome: 'hit',
    finalDamage: calc.finalDamage,
    label: unblockable
      ? `-${calc.finalDamage} (KIRILAMAZ!)`
      : options.isTargetShielded
        ? `-${calc.finalDamage} (KALKANLI)`
        : `-${calc.finalDamage}`,
  };
}

export function computeBowChargeRatio(chargeMs: number): number {
  if (chargeMs <= 0) {
    return 0;
  }
  return Math.min(1, Number((chargeMs / BOW_MAX_CHARGE_MS).toFixed(4)));
}

export interface WeaponAttackDamageInput {
  readonly weapon: ItemData;
  readonly attackType: AttackType;
  readonly derived: DerivedCharacterStats;
  readonly bowChargeRatio?: number;
  readonly critRoll?: number; // 0..1 deterministic roll for tests
  readonly targetDefense?: number;
  readonly targetResistances?: ElementResistances;
  readonly isTargetShielded?: boolean;
}

export interface WeaponAttackDamageResult {
  readonly damage: number;
  readonly rawScaledDamage: number;
  readonly isCrit: boolean;
  readonly damageType: DamageType;
  readonly label: string;
}

export function getWeaponDamageType(weapon: ItemData): DamageType {
  if (weapon.element) {
    return weapon.element;
  }
  return 'physical';
}

export function computeWeaponAttackDamage(
  input: WeaponAttackDamageInput
): WeaponAttackDamageResult {
  const weaponType: WeaponType = input.weapon.weaponType ?? 'sword';
  const baseDamage = input.weapon.baseDamage ?? 10;
  const chargeRatio = Math.max(0, Math.min(1, input.bowChargeRatio ?? 0));
  const damageType = getWeaponDamageType(input.weapon);

  let statBonus = input.derived.physicalDamageBonus;
  if (weaponType === 'bow' || weaponType === 'crossbow') {
    statBonus = input.derived.rangedDamageBonus;
  } else if (weaponType === 'staff' || weaponType === 'spellbook' || weaponType === 'summon') {
    statBonus = input.derived.magicDamageBonus + input.derived.equipmentElementalDamage;
  } else if (weaponType === 'dagger' || weaponType === 'boomerang') {
    statBonus = input.derived.physicalDamageBonus * 0.65 + input.derived.rangedDamageBonus * 0.45;
  }

  let bonusCritChance = input.weapon.stats?.critChance ?? 0;
  if (weaponType === 'dagger' && bonusCritChance < 0.15) {
    bonusCritChance = 0.15;
  }

  let multiplier = 1;
  let label = 'Saldırı';

  switch (weaponType) {
    case 'sword':
      if (input.attackType === 'special') {
        multiplier = 1.45;
        label = 'Atılma Kesmesi';
      } else {
        multiplier = 1.0;
        label = 'Kesme';
      }
      break;
    case 'spear':
      if (input.attackType === 'special') {
        multiplier = 1.5;
        label = 'Delici!';
      } else {
        multiplier = 1.05;
        label = 'Saplama';
      }
      break;
    case 'bow':
      if (input.attackType === 'special') {
        multiplier = 1.55;
        label = 'Güç Oku!';
      } else {
        multiplier = 0.65 + chargeRatio * 0.95;
        label = chargeRatio >= 0.85 ? 'Tam Şarj Ok' : 'Ok';
      }
      break;
    case 'staff':
      if (input.attackType === 'special') {
        multiplier = 1.65;
        label = 'Enerji Küresi';
      } else {
        multiplier = 1.0;
        label = 'Enerji Mermisi';
      }
      break;
    case 'shield':
      multiplier = 0.85;
      label = 'Kalkan Darbesi';
      break;
    case 'dagger':
      if (input.attackType === 'special') {
        multiplier = 1.35;
        label = 'Gölge Çift Kesisi';
      } else {
        multiplier = 0.95;
        label = 'Hızlı Saplama';
      }
      break;
    case 'greatsword':
      if (input.attackType === 'special') {
        multiplier = 1.75;
        label = 'Ağır Şok Darbesi';
      } else {
        multiplier = 1.25;
        label = 'Geniş Biçme';
      }
      break;
    case 'warhammer':
      if (input.attackType === 'special') {
        multiplier = 1.7;
        label = 'Sismik Eziş';
      } else {
        multiplier = 1.2;
        label = 'Çekiç Darbesi';
      }
      break;
    case 'crossbow':
      if (input.attackType === 'special') {
        multiplier = 0.88;
        label = '3\'lü Arbalet Yaylımı';
      } else {
        multiplier = 1.25;
        label = 'Delici Cıvata';
      }
      break;
    case 'spellbook':
      if (input.attackType === 'special') {
        multiplier = 1.55;
        label = 'Gelgit Halkası';
      } else {
        multiplier = 1.05;
        label = 'Su Patlaması';
      }
      break;
    case 'boomerang':
      multiplier = input.attackType === 'special' ? 1.2 : 1.0;
      label = 'Bumerang Fırlatışı';
      break;
    case 'yoyo':
      multiplier = input.attackType === 'special' ? 1.1 : 0.92;
      label = 'Yoyo Dönüşü';
      break;
    case 'summon':
      multiplier = 1.0;
      label = 'Minyon Saldırısı';
      break;
  }

  const setAllBonus =
    (input.derived.setAllDamageBonusRatio ?? 0) +
    (input.derived.equipmentAllDamageBonusRatio ?? 0) +
    (input.derived.mealAllDamageBonusRatio ?? 0);
  const isMagicWeapon = weaponType === 'staff' || weaponType === 'spellbook';
  const setMagicBonus = isMagicWeapon
    ? (input.derived.setMagicDamageBonusRatio ?? 0) +
      (input.derived.mealMagicDamageBonusRatio ?? 0) +
      (input.derived.accessoryMagicDamageBonusRatio ?? 0)
    : (input.derived.setPhysicalDamageBonusRatio ?? 0) +
      (input.derived.mealMeleeRangedDamageBonusRatio ?? 0) +
      (input.derived.accessoryPhysicalDamageBonusRatio ?? 0);
  const setElemBonus = getSetElementDamageBonus(input.derived.setElementDamageBonus, damageType);
  const setDamageMult = 1 + setAllBonus + setMagicBonus + setElemBonus;
  const rawScaledDamage = (baseDamage + statBonus * 0.5) * multiplier * setDamageMult;
  const calc = calculateDamage({
    baseDamage: rawScaledDamage,
    damageType,
    critChance: Math.min(0.95, input.derived.critChance + bonusCritChance),
    targetDefense: input.targetDefense ?? 0,
    armorPenetration: input.derived.accessoryArmorPenetration ?? 0,
    targetResistances: input.targetResistances,
    isTargetShielded: input.isTargetShielded ?? false,
    randomFn: input.critRoll !== undefined ? () => input.critRoll as number : undefined,
  });
  const critBonusRatio = input.derived.setCritDamageBonusRatio ?? 0;
  const finalDamage =
    calc.isCrit && critBonusRatio > 0
      ? Math.max(1, Math.round(calc.finalDamage * (1 + critBonusRatio)))
      : calc.finalDamage;

  return {
    damage: finalDamage,
    rawScaledDamage,
    isCrit: calc.isCrit,
    damageType,
    label: calc.isCrit ? `${label} (KRİTİK)` : label,
  };
}

/**
 * Checks whether a target circle lies inside a directional melee sweep/thrust cone.
 */
export function isTargetInMeleeHitbox(
  originX: number,
  originY: number,
  aimAngleRad: number,
  rangePx: number,
  halfArcRad: number,
  targetX: number,
  targetY: number,
  targetRadiusPx: number
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);

  if (dist > rangePx + targetRadiusPx) {
    return false;
  }
  if (dist <= targetRadiusPx + 6) {
    return true;
  }

  const angleToTarget = Math.atan2(dy, dx);
  let delta = angleToTarget - aimAngleRad;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const angularPadding = Math.atan2(targetRadiusPx, Math.max(1, dist));
  return Math.abs(delta) <= halfArcRad + angularPadding;
}

export interface ToolMeleeProfile {
  readonly toolRole: 'pickaxe' | 'axe';
  readonly baseDamage: number;
  readonly rangeTiles: number;
  readonly rangePx: number;
  readonly halfArcRad: number;
  readonly cooldownMs: number;
  readonly knockbackStrength: number;
  readonly damageType: 'physical';
  readonly hasSpecialAttack: false;
  readonly label: string;
}

/**
 * v2.1.0 Tool Melee Profile:
 * Returns a short-range, light physical melee swing profile ONLY for Pickaxes and Axes.
 * Strictly has NO special attack (hasSpecialAttack: false) so right-click stays for world interaction.
 */
export function resolveToolMeleeProfile(
  item: ItemData | null | undefined
): ToolMeleeProfile | null {
  if (!item || item.weaponType !== undefined) {
    return null;
  }

  const isPickaxe = item.toolRole === 'pickaxe' || item.subCategory === 'pickaxe';
  const isAxe = item.toolRole === 'axe' || item.subCategory === 'axe';

  if (!isPickaxe && !isAxe) {
    return null;
  }

  if (isPickaxe) {
    const tier = Math.max(1, Math.floor(item.miningPower ?? 1));
    const baseDamage = tier === 1 ? 5 : Math.min(16, 5 + (tier - 1) * 4);
    const rangeTiles = 1.75;
    return {
      toolRole: 'pickaxe',
      baseDamage,
      rangeTiles,
      rangePx: rangeTiles * 16,
      halfArcRad: 0.72,
      cooldownMs: 400,
      knockbackStrength: 6,
      damageType: 'physical',
      hasSpecialAttack: false,
      label: 'Kazma Darbesi',
    };
  }

  const tier = Math.max(1, Math.floor(item.axePower ?? item.miningPower ?? 1));
  const baseDamage = tier === 1 ? 6 : Math.min(18, 6 + (tier - 1) * 5);
  const rangeTiles = 1.85;
  return {
    toolRole: 'axe',
    baseDamage,
    rangeTiles,
    rangePx: rangeTiles * 16,
    halfArcRad: 0.78,
    cooldownMs: 390,
    knockbackStrength: 7,
    damageType: 'physical',
    hasSpecialAttack: false,
    label: 'Balta Darbesi',
  };
}

export function computeToolMeleeAttackDamage(
  profile: ToolMeleeProfile,
  derived: DerivedCharacterStats,
  critRoll?: number
): WeaponAttackDamageResult {
  const rawScaledDamage = profile.baseDamage + derived.physicalDamageBonus * 0.25;
  const calc = calculateDamage({
    baseDamage: rawScaledDamage,
    damageType: 'physical',
    critChance: Math.min(0.5, derived.critChance * 0.5),
    randomFn: critRoll !== undefined ? () => critRoll : undefined,
  });

  return {
    damage: Math.max(1, calc.finalDamage),
    rawScaledDamage,
    isCrit: calc.isCrit,
    damageType: 'physical',
    label: calc.isCrit ? `${profile.label} (KRİTİK)` : profile.label,
  };
}

