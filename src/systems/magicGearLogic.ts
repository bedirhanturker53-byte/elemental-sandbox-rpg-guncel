/**
 * v3.0.0 Pure Magic Gear Logic — Staff = Spell Catalyst & Grimoire = Independent Spell Casting.
 *
 * Strictly Phaser-free and DOM-free so every calculation is deterministic and unit-testable.
 * Integrates seamlessly with v2.9.0 dynamic item quality (1.00x..1.45x), v2.0.0 Ancient Forge
 * upgrades (+1..+5), and socketed elemental gems without double-counting.
 */

import { getGemById } from '../data/GemRegistry';
import type {
  ActiveCatalystHudSummary,
  ActiveGrimoireHudSummary,
  InventorySlot,
  ItemData,
  PlayableElementId,
  SpellData,
} from '../data/types';
import { getEffectiveQualityMultiplierForSlot } from './itemQualityLogic';
import { clampUpgradeLevel } from './upgradeGemLogic';

export const CATALYST_UPGRADE_STEP = 0.04;
export const CATALYST_MAX_MANA_REDUCTION = 0.35;
export const CATALYST_MAX_COOLDOWN_REDUCTION = 0.3;
export const CATALYST_MIN_SPELL_MANA_COST = 1;
export const CATALYST_MIN_SPELL_COOLDOWN_MS = 150;

export const GRIMOIRE_UPGRADE_STEP = 0.06;
export const GRIMOIRE_MIN_MANA_COST = 1;
export const GRIMOIRE_MIN_COOLDOWN_MS = 250;

export interface ResolvedCatalystProfile {
  readonly itemId: string;
  readonly itemName: string;
  readonly element: PlayableElementId | 'all';
  readonly elementSpellDamageBonus: number;
  readonly allSpellDamageBonus: number;
  readonly manaCostReduction: number;
  readonly cooldownReduction: number;
  readonly qualityMultiplier: number;
  readonly upgradeLevel: number;
  readonly gemBonusRatio: number;
}

export interface AppliedCatalystSpellCast {
  readonly damageMultiplier: number;
  readonly manaCost: number;
  readonly cooldownMs: number;
  readonly isElementMatch: boolean;
  readonly boostPct: number;
}

export interface ResolvedGrimoireCastSpec {
  readonly itemId: string;
  readonly itemName: string;
  readonly spellId: string;
  readonly spellName: string;
  readonly element: PlayableElementId;
  readonly damageMultiplier: number;
  readonly manaCost: number;
  readonly cooldownMs: number;
  readonly qualityMultiplier: number;
  readonly upgradeLevel: number;
  readonly gemBonusRatio: number;
}

function roundRatio(value: number): number {
  return Math.round(Math.max(0, value) * 1000) / 1000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function summarizeWeaponSocketBonuses(slot: InventorySlot | null | undefined): {
  readonly elementalDamage: number;
  readonly critChancePct: number;
} {
  if (!slot?.socketedGems || slot.socketedGems.length === 0) {
    return { elementalDamage: 0, critChancePct: 0 };
  }
  let elementalDamage = 0;
  let critChancePct = 0;
  for (const gemId of slot.socketedGems) {
    const gem = getGemById(gemId);
    if (!gem) {
      continue;
    }
    elementalDamage += gem.weaponBonus.elementalDamage ?? 0;
    critChancePct += gem.weaponBonus.criticalChance ?? 0;
  }
  return { elementalDamage, critChancePct };
}

function isPlayableElement(value: string | undefined): value is PlayableElementId {
  return (
    value === 'fire' ||
    value === 'water' ||
    value === 'earth' ||
    value === 'air' ||
    value === 'frost' ||
    value === 'lightning'
  );
}

export function isCatalystStaffItem(itemDef: ItemData | null | undefined): boolean {
  return Boolean(itemDef && itemDef.magicRole === 'catalyst' && itemDef.catalystProfile);
}

export function isGrimoireItem(itemDef: ItemData | null | undefined): boolean {
  return Boolean(itemDef && itemDef.magicRole === 'grimoire' && itemDef.grimoireProfile);
}

/**
 * Resolves the active Spell Catalyst Staff bonuses for the held hotbar slot.
 * Scales base CatalystProfile values by:
 *   - v2.9.0 dynamic item quality multiplier (1.00x..1.45x; legacy slots without quality stay 1.00x)
 *   - v2.0.0 Ancient Forge upgrade level (+4% per +1..+5 level)
 *   - Socketed elemental gem attack bonus (contributes +1% spell power per +2 gem attack points)
 * Caps mana cost reduction at 35% and cooldown reduction at 30%.
 */
export function resolveActiveCatalystProfile(
  activeSlot: InventorySlot | null | undefined,
  itemDef: ItemData | null | undefined
): ResolvedCatalystProfile | null {
  if (!itemDef || itemDef.magicRole !== 'catalyst' || !itemDef.catalystProfile) {
    return null;
  }

  const base = itemDef.catalystProfile;
  const qualityMultiplier = activeSlot
    ? getEffectiveQualityMultiplierForSlot(activeSlot, itemDef)
    : 1;
  const upgradeLevel = activeSlot ? clampUpgradeLevel(activeSlot.upgradeLevel) : 0;
  const upgradeFactor = 1 + upgradeLevel * CATALYST_UPGRADE_STEP;
  const scaleFactor = qualityMultiplier * upgradeFactor;

  const gemSummary = summarizeWeaponSocketBonuses(activeSlot);
  const gemBonusRatio = roundRatio(
    gemSummary.elementalDamage * 0.005 + gemSummary.critChancePct * 0.0025
  );

  const elementSpellDamageBonus = roundRatio(base.elementSpellDamageBonus * scaleFactor);
  const allSpellDamageBonus = roundRatio(base.allSpellDamageBonus * scaleFactor + gemBonusRatio);
  const manaCostReduction = roundRatio(
    clamp(base.manaCostReduction * scaleFactor, 0, CATALYST_MAX_MANA_REDUCTION)
  );
  const cooldownReduction = roundRatio(
    clamp(base.cooldownReduction * scaleFactor, 0, CATALYST_MAX_COOLDOWN_REDUCTION)
  );

  return {
    itemId: itemDef.id,
    itemName: itemDef.name,
    element: base.element,
    elementSpellDamageBonus,
    allSpellDamageBonus,
    manaCostReduction,
    cooldownReduction,
    qualityMultiplier,
    upgradeLevel,
    gemBonusRatio,
  };
}

/**
 * Applies an active Spell Catalyst Staff profile to a Q/E/R/F spell cast.
 * - If catalyst.element === spell.element: damage bonus = elementSpellDamageBonus + allSpellDamageBonus
 * - If catalyst.element === 'all' or does not match: damage bonus = allSpellDamageBonus
 * - Mana cost is reduced by manaCostReduction (clamped >= 1)
 * - Cooldown is reduced by cooldownReduction (clamped >= 150ms)
 * Zero double-counting: always computes directly from baseSpell.
 */
export function applyCatalystToSpellCast(
  baseSpell: Pick<SpellData, 'element' | 'manaCost' | 'cooldownMs'>,
  catalyst: ResolvedCatalystProfile | null | undefined
): AppliedCatalystSpellCast {
  const baseMana = Math.max(CATALYST_MIN_SPELL_MANA_COST, Math.round(baseSpell.manaCost));
  const baseCooldown = Math.max(CATALYST_MIN_SPELL_COOLDOWN_MS, Math.round(baseSpell.cooldownMs));

  if (!catalyst) {
    return {
      damageMultiplier: 1,
      manaCost: baseMana,
      cooldownMs: baseCooldown,
      isElementMatch: false,
      boostPct: 0,
    };
  }

  const isElementMatch =
    catalyst.element !== 'all' && catalyst.element === baseSpell.element;
  const totalDamageBonus =
    catalyst.allSpellDamageBonus + (isElementMatch ? catalyst.elementSpellDamageBonus : 0);
  const damageMultiplier = Math.round((1 + Math.max(0, totalDamageBonus)) * 1000) / 1000;
  const manaReduction = clamp(catalyst.manaCostReduction, 0, CATALYST_MAX_MANA_REDUCTION);
  const cooldownReduction = clamp(catalyst.cooldownReduction, 0, CATALYST_MAX_COOLDOWN_REDUCTION);

  const manaCost = Math.max(
    CATALYST_MIN_SPELL_MANA_COST,
    Math.round(baseMana * (1 - manaReduction))
  );
  const cooldownMs = Math.max(
    CATALYST_MIN_SPELL_COOLDOWN_MS,
    Math.round(baseCooldown * (1 - cooldownReduction))
  );

  return {
    damageMultiplier,
    manaCost,
    cooldownMs,
    isElementMatch,
    boostPct: Math.round(totalDamageBonus * 100),
  };
}

/**
 * Resolves the cast parameters of a Grimoire (Büyü Kitabı) held in the active hotbar slot.
 * Grimoires cast their boundSpellId directly via Left-Click without requiring the spell to
 * be unlocked or equipped in Q/E/R/F. Scales damage cleanly via v2.9.0 quality, +1..+5
 * upgrades, and socketed elemental gems.
 */
export function resolveGrimoireCastSpec(
  activeSlot: InventorySlot | null | undefined,
  itemDef: ItemData | null | undefined,
  boundSpell: SpellData | null | undefined
): ResolvedGrimoireCastSpec | null {
  if (
    !itemDef ||
    itemDef.magicRole !== 'grimoire' ||
    !itemDef.grimoireProfile ||
    !boundSpell ||
    boundSpell.id !== itemDef.grimoireProfile.boundSpellId
  ) {
    return null;
  }

  const profile = itemDef.grimoireProfile;
  const qualityMultiplier = activeSlot
    ? getEffectiveQualityMultiplierForSlot(activeSlot, itemDef)
    : 1;
  const upgradeLevel = activeSlot ? clampUpgradeLevel(activeSlot.upgradeLevel) : 0;
  const upgradeFactor = 1 + upgradeLevel * GRIMOIRE_UPGRADE_STEP;

  const gemSummary = summarizeWeaponSocketBonuses(activeSlot);
  const gemBonusRatio = roundRatio(
    gemSummary.elementalDamage * 0.015 + gemSummary.critChancePct * 0.004
  );

  const damageMultiplier =
    Math.round(
      Math.max(0.25, profile.damageMultiplier * qualityMultiplier * upgradeFactor + gemBonusRatio) *
        1000
    ) / 1000;
  const manaCost = Math.max(
    GRIMOIRE_MIN_MANA_COST,
    Math.round(boundSpell.manaCost * Math.max(0.2, profile.manaCostMultiplier))
  );
  const cooldownMs = Math.max(
    GRIMOIRE_MIN_COOLDOWN_MS,
    Math.round(boundSpell.cooldownMs * Math.max(0.25, profile.cooldownMultiplier))
  );

  const element: PlayableElementId = isPlayableElement(boundSpell.element)
    ? boundSpell.element
    : isPlayableElement(itemDef.element)
      ? itemDef.element
      : 'fire';

  return {
    itemId: itemDef.id,
    itemName: itemDef.name,
    spellId: boundSpell.id,
    spellName: boundSpell.name,
    element,
    damageMultiplier,
    manaCost,
    cooldownMs,
    qualityMultiplier,
    upgradeLevel,
    gemBonusRatio,
  };
}

export function buildActiveCatalystHudSummary(
  activeSlot: InventorySlot | null | undefined,
  itemDef: ItemData | null | undefined
): ActiveCatalystHudSummary | null {
  const resolved = resolveActiveCatalystProfile(activeSlot, itemDef);
  if (!resolved) {
    return null;
  }
  return {
    itemId: resolved.itemId,
    itemName: resolved.itemName,
    element: resolved.element,
    elementSpellDamageBonusPct: Math.round(resolved.elementSpellDamageBonus * 100),
    allSpellDamageBonusPct: Math.round(resolved.allSpellDamageBonus * 100),
    manaCostReductionPct: Math.round(resolved.manaCostReduction * 100),
    cooldownReductionPct: Math.round(resolved.cooldownReduction * 100),
  };
}

export function buildActiveGrimoireHudSummary(
  activeSlot: InventorySlot | null | undefined,
  itemDef: ItemData | null | undefined,
  boundSpell: SpellData | null | undefined,
  cooldownRemainingMs: number
): ActiveGrimoireHudSummary | null {
  const spec = resolveGrimoireCastSpec(activeSlot, itemDef, boundSpell);
  if (!spec) {
    return null;
  }
  return {
    itemId: spec.itemId,
    itemName: spec.itemName,
    boundSpellId: spec.spellId,
    boundSpellName: spec.spellName,
    element: spec.element,
    effectiveManaCost: spec.manaCost,
    effectiveCooldownMs: spec.cooldownMs,
    cooldownRemainingMs: Math.max(0, Math.round(cooldownRemainingMs)),
    damageMultiplier: spec.damageMultiplier,
  };
}
