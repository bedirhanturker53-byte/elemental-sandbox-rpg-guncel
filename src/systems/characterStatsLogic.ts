import { getItemById } from '../data/ItemRegistry';
import type {
  ActiveArmorSetBonus,
  ActiveMealBuff,
  CharacterBaseStats,
  CharacterProgressionSaveData,
  CharacterStatKey,
  DerivedCharacterStats,
  ElementResistances,
  EquipmentState,
} from '../data/types';
import { resolveAccessoryAbilities } from './accessoryAbilityLogic';
import { resolveActiveArmorSetBonus } from './armorSetLogic';
import { resolveEffectiveCompanionBonuses } from './companionMountLogic';
import { aggregateEquipmentEnchantBonuses } from './enchantLogic';
import { getSlotScaledEquipmentStats } from './itemQualityLogic';
import { aggregateUpgradeAndGemBonuses } from './upgradeGemLogic';

export const DEFAULT_BASE_STATS: CharacterBaseStats = Object.freeze({
  strength: 5,
  agility: 5,
  intelligence: 5,
  vitality: 5,
  endurance: 5,
});

export const STAT_POINTS_PER_LEVEL = 3;
export const MAX_CHARACTER_LEVEL = 100;
export const PASSIVE_MANA_REGEN_PER_SEC = 4.5;

export const CHARACTER_STAT_KEYS: readonly CharacterStatKey[] = Object.freeze([
  'strength',
  'agility',
  'intelligence',
  'vitality',
  'endurance',
]);

export const CHARACTER_STAT_LABELS: Readonly<Record<CharacterStatKey, string>> = Object.freeze({
  strength: 'Güç (STR)',
  agility: 'Çeviklik (AGI)',
  intelligence: 'Zeka (INT)',
  vitality: 'Canlılık (VIT)',
  endurance: 'Dayanıklılık (END)',
});

export function xpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  // v4.0.1: Steeper RPG progression curve (Lv1->2: 140, Lv2->3: 430, Lv3->4: 829, Lv5->6: 1899, Lv10->11: 5839)
  return Math.floor(140 * Math.pow(safeLevel, 1.62));
}

export function evaluateArmorSetBonuses(
  equipment: EquipmentState
): readonly ActiveArmorSetBonus[] {
  return resolveActiveArmorSetBonus(equipment, getItemById).setBonuses;
}

export function computeDerivedCharacterStats(
  baseStats: CharacterBaseStats,
  equipment: EquipmentState,
  activeMealBuff: ActiveMealBuff | null = null
): DerivedCharacterStats {
  let equipmentDefense = 0;
  let equipmentMaxHealth = 0;
  let equipmentMaxMana = 0;
  let equipmentElementalDamage = 0;
  let equipmentMoveSpeedPct = 0;
  let equipmentCritChance = 0;
  let equipmentAgility = 0;
  let equipmentAllDamageBonusPct = 0;
  const equipmentResistances: Record<string, number> = {};

  for (const slot of Object.values(equipment)) {
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (!item?.stats) {
      continue;
    }
    const scaled = getSlotScaledEquipmentStats(slot, item);
    equipmentDefense += scaled.defense;
    equipmentMaxHealth += scaled.maxHealth;
    equipmentMaxMana += scaled.maxMana;
    equipmentElementalDamage += scaled.elementalDamage;
    equipmentMoveSpeedPct += scaled.moveSpeed;
    equipmentCritChance += scaled.critChance;
    equipmentAgility += scaled.agility;
    equipmentAllDamageBonusPct += scaled.allDamageBonusPct;
    if (item.stats.resistances) {
      for (const [el, val] of Object.entries(item.stats.resistances)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          equipmentResistances[el] = Number(((equipmentResistances[el] ?? 0) + val).toFixed(4));
        }
      }
    }
  }

  const setSummary = resolveActiveArmorSetBonus(equipment, getItemById);
  const activeSetBonuses = setSummary.setBonuses;
  const setDefense = setSummary.totalBonusDefense;
  const setMaxHealth = setSummary.totalBonusMaxHealth;
  const setMaxMana = setSummary.totalBonusMaxMana;

  const enchantBonuses = aggregateEquipmentEnchantBonuses(equipment);
  const upgradeGemBonuses = aggregateUpgradeAndGemBonuses(equipment, null);

  equipmentDefense += upgradeGemBonuses.armorDefense;
  equipmentMaxHealth += upgradeGemBonuses.armorMaxHealth;
  equipmentMaxMana += upgradeGemBonuses.armorMaxMana;
  equipmentMoveSpeedPct += upgradeGemBonuses.armorMoveSpeedPct;
  equipmentCritChance += upgradeGemBonuses.armorCritChancePct / 100;

  for (const el of ['fire', 'water', 'earth', 'air', 'frost', 'lightning'] as const) {
    const gemResist = (upgradeGemBonuses.armorResistances[el] ?? 0) / 100;
    const enchantResist = enchantBonuses.allElementResistanceBonus;
    const added = gemResist + enchantResist;
    if (added > 0) {
      equipmentResistances[el] = Number(
        ((equipmentResistances[el] ?? 0) + added).toFixed(4)
      );
    }
  }
  if (activeMealBuff?.frostResistBonus && activeMealBuff.frostResistBonus > 0) {
    equipmentResistances.frost = Number(
      ((equipmentResistances.frost ?? 0) + activeMealBuff.frostResistBonus).toFixed(4)
    );
  }
  const companionBonuses = resolveEffectiveCompanionBonuses(
    equipment.pet ?? null,
    equipment.mount ?? null,
    false
  );
  if (companionBonuses.fireResistanceBonus > 0) {
    equipmentResistances.fire = Number(
      ((equipmentResistances.fire ?? 0) + companionBonuses.fireResistanceBonus).toFixed(4)
    );
  }

  const effectiveAgility = baseStats.agility + equipmentAgility;

  // v4.0.1 Equipment-First Stat Balance:
  // Stat points provide supportive scaling (~38-40% gentler) while Armor Sets, Weapons, Accessories & Meals lead power.
  const maxHealth = Math.max(
    1,
    Math.round(100 + baseStats.vitality * 6 + equipmentMaxHealth + setMaxHealth)
  );
  const maxMana = Math.max(
    0,
    Math.round(50 + baseStats.intelligence * 5 + equipmentMaxMana + setMaxMana)
  );
  const mealDefenseBonus = activeMealBuff?.defenseBonus ?? 0;
  const mealMoveSpeedBonus = activeMealBuff?.moveSpeedBonus ?? 0;

  const physicalDamageBonus = Number((baseStats.strength * 1.2).toFixed(1));
  const rangedDamageBonus = Number((effectiveAgility * 1.1).toFixed(1));
  const magicDamageBonus = Number((baseStats.intelligence * 1.3).toFixed(1));
  const totalEquipmentDefense = equipmentDefense + enchantBonuses.defenseBonus;
  const defense = Number(
    (baseStats.endurance * 0.9 + totalEquipmentDefense + setDefense + mealDefenseBonus).toFixed(1)
  );
  const mealCritBonus = activeMealBuff?.critChanceBonus ?? 0;
  const critChance = Math.min(
    0.75,
    Number(
      (
        0.05 +
        effectiveAgility * 0.0035 +
        equipmentCritChance +
        setSummary.totalBonusCritChancePct / 100 +
        mealCritBonus
      ).toFixed(4)
    )
  );
  const totalMoveSpeedPct = equipmentMoveSpeedPct + setSummary.totalBonusMoveSpeedPct;
  const baseMoveBonus =
    Math.min(0.4, effectiveAgility * 0.006 + equipmentMoveSpeedPct / 100) +
    setSummary.totalBonusMoveSpeedPct / 100 +
    enchantBonuses.moveSpeedBonusRatio;
  const moveSpeedMultiplier = Number(
    (1 + Math.min(0.7, baseMoveBonus + mealMoveSpeedBonus)).toFixed(4)
  );
  const accessoryAbilities = resolveAccessoryAbilities(equipment, getItemById);
  const rawDashCooldownMs = Math.max(600, 1200 - effectiveAgility * 10);
  const dashCooldownMs = Math.round(
    Math.max(
      420,
      rawDashCooldownMs *
        (1 - enchantBonuses.dashCooldownReductionRatio) *
        (1 - accessoryAbilities.dashCooldownReductionRatio)
    )
  );

  return {
    maxHealth,
    maxMana,
    physicalDamageBonus,
    rangedDamageBonus,
    magicDamageBonus,
    defense,
    critChance,
    moveSpeedMultiplier,
    dashCooldownMs,
    equipmentDefense: totalEquipmentDefense,
    equipmentMaxHealth,
    equipmentMaxMana,
    equipmentElementalDamage,
    equipmentMoveSpeedPct: Number(
      (totalMoveSpeedPct + enchantBonuses.moveSpeedBonusRatio * 100).toFixed(1)
    ),
    equipmentAgility,
    equipmentAllDamageBonusRatio: equipmentAllDamageBonusPct / 100,
    equipmentResistances: equipmentResistances as ElementResistances,
    activeSetBonuses,
    setAllDamageBonusRatio: setSummary.totalAllDamageBonusRatio,
    setPhysicalDamageBonusRatio: setSummary.totalPhysicalDamageBonusRatio,
    setMagicDamageBonusRatio: setSummary.totalMagicDamageBonusRatio,
    setCritDamageBonusRatio:
      setSummary.totalCritDamageBonusRatio + accessoryAbilities.critDamageBonusRatio,
    setHpRegenPerSec: setSummary.totalHpRegenPerSec,
    setElementDamageBonus: setSummary.elementDamageBonus,
    setManaCostReductionRatio: setSummary.manaCostReductionRatio,
    setKnockbackResistRatio: setSummary.knockbackResistRatio,
    setBurnImmune: setSummary.burnImmune,
    setEtherLavaResistRatio: setSummary.etherLavaResistRatio,
    setBonusMaxMinionSlots: setSummary.bonusMaxMinionSlots,
    accessoryDamageReductionRatio: accessoryAbilities.damageReductionRatio,
    accessoryDashCooldownReductionRatio: accessoryAbilities.dashCooldownReductionRatio,
    accessoryManaCostReductionRatio: accessoryAbilities.manaCostReductionRatio,
    accessoryMagicDamageBonusRatio: accessoryAbilities.magicDamageBonusRatio,
    accessoryPhysicalDamageBonusRatio:
      accessoryAbilities.physicalDamageBonusRatio + accessoryAbilities.meleeDamageBonusRatio,
    accessoryArmorPenetration: accessoryAbilities.armorPenetration,
    accessoryBonusMaxMinionSlots: accessoryAbilities.bonusMaxMinionSlots,
    mealAllDamageBonusRatio: activeMealBuff?.allDamageBonus ?? 0,
    mealMagicDamageBonusRatio: activeMealBuff?.magicDamageBonus ?? 0,
    mealMeleeRangedDamageBonusRatio: activeMealBuff?.meleeRangedDamageBonus ?? 0,
    mealManaRegenPerSec: activeMealBuff?.manaRegenPerSec ?? 0,
  };
}

export interface XpGainResult {
  readonly nextLevel: number;
  readonly nextXp: number;
  readonly nextUnspentStatPoints: number;
  readonly levelsGained: number;
}

export function applyXpGain(
  currentLevel: number,
  currentXp: number,
  currentUnspentStatPoints: number,
  gainAmount: number
): XpGainResult {
  const safeGain = Math.max(0, Math.floor(gainAmount));
  let level = Math.max(1, Math.floor(currentLevel));
  let xp = Math.max(0, Math.floor(currentXp)) + safeGain;
  let unspent = Math.max(0, Math.floor(currentUnspentStatPoints));
  let levelsGained = 0;

  while (level < MAX_CHARACTER_LEVEL) {
    const required = xpForNextLevel(level);
    if (xp < required) {
      break;
    }
    xp -= required;
    level += 1;
    unspent += STAT_POINTS_PER_LEVEL;
    levelsGained += 1;
  }

  return {
    nextLevel: level,
    nextXp: xp,
    nextUnspentStatPoints: unspent,
    levelsGained,
  };
}

export interface StatAllocationResult {
  readonly nextBaseStats: CharacterBaseStats;
  readonly nextUnspentStatPoints: number;
  readonly allocated: boolean;
}

export function allocateStatPoint(
  baseStats: CharacterBaseStats,
  unspentStatPoints: number,
  stat: CharacterStatKey
): StatAllocationResult {
  if (unspentStatPoints <= 0) {
    return {
      nextBaseStats: baseStats,
      nextUnspentStatPoints: Math.max(0, Math.floor(unspentStatPoints)),
      allocated: false,
    };
  }

  return {
    nextBaseStats: {
      ...baseStats,
      [stat]: baseStats[stat] + 1,
    },
    nextUnspentStatPoints: Math.floor(unspentStatPoints) - 1,
    allocated: true,
  };
}

function clampStatValue(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(1, Math.min(999, Math.floor(value)));
}

export function normalizeBaseStats(raw: Partial<CharacterBaseStats> | undefined): CharacterBaseStats {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BASE_STATS };
  }
  return {
    strength: clampStatValue(raw.strength, DEFAULT_BASE_STATS.strength),
    agility: clampStatValue(raw.agility, DEFAULT_BASE_STATS.agility),
    intelligence: clampStatValue(raw.intelligence, DEFAULT_BASE_STATS.intelligence),
    vitality: clampStatValue(raw.vitality, DEFAULT_BASE_STATS.vitality),
    endurance: clampStatValue(raw.endurance, DEFAULT_BASE_STATS.endurance),
  };
}

export function normalizeCharacterProgression(
  raw: Partial<CharacterProgressionSaveData> | undefined,
  equipment: EquipmentState
): CharacterProgressionSaveData {
  const level =
    typeof raw?.level === 'number' && Number.isFinite(raw.level)
      ? Math.max(1, Math.min(MAX_CHARACTER_LEVEL, Math.floor(raw.level)))
      : 1;
  const xp =
    typeof raw?.xp === 'number' && Number.isFinite(raw.xp)
      ? Math.max(0, Math.floor(raw.xp))
      : 0;
  const unspentStatPoints =
    typeof raw?.unspentStatPoints === 'number' && Number.isFinite(raw.unspentStatPoints)
      ? Math.max(0, Math.floor(raw.unspentStatPoints))
      : 0;
  const baseStats = normalizeBaseStats(raw?.baseStats);
  const derived = computeDerivedCharacterStats(baseStats, equipment);

  const hp =
    typeof raw?.hp === 'number' && Number.isFinite(raw.hp)
      ? Math.max(1, Math.min(derived.maxHealth, Math.round(raw.hp)))
      : derived.maxHealth;
  const mana =
    typeof raw?.mana === 'number' && Number.isFinite(raw.mana)
      ? Math.max(0, Math.min(derived.maxMana, Math.round(raw.mana)))
      : derived.maxMana;

  return {
    level,
    xp,
    unspentStatPoints,
    baseStats,
    hp,
    mana,
  };
}
