import { isGemId } from '../data/GemRegistry';
import { getItemById, getItemPickaxePower } from '../data/ItemRegistry';
import type {
  InventorySlot,
  ItemData,
  MaterialPurity,
  PurityPreference,
  QualityTier,
  Rarity,
} from '../data/types';

export type ReforgeCatalystOption = 'none' | 'pure' | 'flawless';

export interface QualityTierSpec {
  readonly tier: QualityTier;
  readonly label: string;
  readonly multiplier: number;
  readonly bonusPct: number;
  readonly sockets: number;
  readonly order: number;
  readonly colorHex: string;
}

export const ALL_QUALITY_TIERS: readonly QualityTier[] = Object.freeze([
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
]);

export const QUALITY_TIER_SPECS: Readonly<Record<QualityTier, QualityTierSpec>> = Object.freeze({
  common: Object.freeze({
    tier: 'common',
    label: 'Sıradan',
    multiplier: 1.0,
    bonusPct: 0,
    sockets: 0,
    order: 0,
    colorHex: '#cbd5e1',
  }),
  uncommon: Object.freeze({
    tier: 'uncommon',
    label: 'Sıradışı',
    multiplier: 1.08,
    bonusPct: 8,
    sockets: 1,
    order: 1,
    colorHex: '#4ade80',
  }),
  rare: Object.freeze({
    tier: 'rare',
    label: 'Nadir',
    multiplier: 1.18,
    bonusPct: 18,
    sockets: 2,
    order: 2,
    colorHex: '#60a5fa',
  }),
  epic: Object.freeze({
    tier: 'epic',
    label: 'Epik',
    multiplier: 1.3,
    bonusPct: 30,
    sockets: 3,
    order: 3,
    colorHex: '#c084fc',
  }),
  legendary: Object.freeze({
    tier: 'legendary',
    label: 'Efsanevi',
    multiplier: 1.45,
    bonusPct: 45,
    sockets: 4,
    order: 4,
    colorHex: '#fbbf24',
  }),
});

export interface PurityVisualMeta {
  readonly id: MaterialPurity;
  readonly label: string;
  readonly shortLabel: string;
  readonly badge: string;
  readonly colorHex: string;
  readonly borderHex: string;
  readonly bgHex: string;
  readonly description: string;
  readonly weight: number;
}

export const PURITY_VISUAL_META: Readonly<Record<MaterialPurity, PurityVisualMeta>> = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    label: 'Standart',
    shortLabel: 'Std',
    badge: '',
    colorHex: '#cbd5e1',
    borderHex: '#475569',
    bgHex: '#131d30',
    description: 'Standart saflıkta temel maden/külçe.',
    weight: 0,
  }),
  pure: Object.freeze({
    id: 'pure',
    label: 'Saf',
    shortLabel: 'Saf',
    badge: '✦',
    colorHex: '#67e8f9',
    borderHex: '#22d3ee',
    bgHex: '#0b2d3b',
    description: 'Saf malzeme: üretimde ve yeniden dövmede Nadir/Epik şansını belirgin artırır.',
    weight: 1,
  }),
  flawless: Object.freeze({
    id: 'flawless',
    label: 'Kusursuz',
    shortLabel: 'Ksr',
    badge: '★',
    colorHex: '#fde047',
    borderHex: '#facc15',
    bgHex: '#3b2b0a',
    description: 'Kusursuz malzeme: üretimde Sıradan ihtimalini kaldırır, Epik/Efsanevi şansını zirveye taşır.',
    weight: 2,
  }),
});

export const MAX_QUALITY_SOCKETS = 4;

export function isQualityTier(value: unknown): value is QualityTier {
  return (
    value === 'common' ||
    value === 'uncommon' ||
    value === 'rare' ||
    value === 'epic' ||
    value === 'legendary'
  );
}

export function normalizePurity(value: unknown): MaterialPurity | undefined {
  if (value === 'pure' || value === 'flawless') {
    return value;
  }
  return undefined;
}

export function getEffectivePurity(purity?: MaterialPurity | null): MaterialPurity {
  if (purity === 'flawless') {
    return 'flawless';
  }
  if (purity === 'pure') {
    return 'pure';
  }
  return 'standard';
}

export function getPurityOrder(purity?: MaterialPurity | null): number {
  return PURITY_VISUAL_META[getEffectivePurity(purity)].weight;
}

/**
 * Only ores, ingots/bars, and elemental gems carry 3-tier Material Purity.
 * Common terrain blocks, wood, herbs, potions, and gear NEVER carry purity (prevents bag bloat).
 */
export function isPurityEligibleItem(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  const id = itemDef.id;
  if (isGemId(id)) {
    return true;
  }
  return id.endsWith('_ore') || id.endsWith('_ingot') || id.endsWith('_bar');
}

export function isPurityEligibleItemId(itemId: string): boolean {
  return isPurityEligibleItem(getItemById(itemId));
}

export function isSocketableEquipment(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  if (
    itemDef.storageRole !== undefined ||
    itemDef.armorSlot === 'pet' ||
    itemDef.armorSlot === 'mount' ||
    itemDef.armorSlot === 'backpack' ||
    itemDef.armorSlot === 'ore_bag' ||
    itemDef.armorSlot === 'herb_bag'
  ) {
    return false;
  }
  return (
    itemDef.category === 'weapon' ||
    itemDef.category === 'armor' ||
    itemDef.category === 'accessory'
  );
}

/**
 * Weapons, staves, grimoires, armor, accessories, pickaxes, and axes participate in
 * dynamic equipment quality & Reforging (pets, mounts, storage bags, blocks, materials, potions stay static).
 */
export function isEquipmentQualityEligible(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  if (
    itemDef.storageRole !== undefined ||
    itemDef.armorSlot === 'pet' ||
    itemDef.armorSlot === 'mount' ||
    itemDef.armorSlot === 'backpack' ||
    itemDef.armorSlot === 'ore_bag' ||
    itemDef.armorSlot === 'herb_bag'
  ) {
    return false;
  }
  if (
    itemDef.category === 'weapon' ||
    itemDef.category === 'armor' ||
    itemDef.category === 'accessory' ||
    itemDef.magicRole === 'catalyst' ||
    itemDef.magicRole === 'grimoire'
  ) {
    return true;
  }
  if (
    itemDef.toolRole === 'pickaxe' ||
    itemDef.toolRole === 'axe' ||
    (itemDef.pickaxePower ?? 0) > 0 ||
    (itemDef.miningPower ?? 0) > 0 ||
    (itemDef.axePower ?? 0) > 0
  ) {
    return true;
  }
  return false;
}

export const isDynamicQualityEligible = isEquipmentQualityEligible;

/**
 * v3.7.0 Quality Presentation Policy:
 * Colored rarity frames and quality tier labels are displayed ONLY on items whose stats
 * genuinely scale with dynamic quality (weapons, tools, armor, accessories, staves, grimoires).
 * Blocks, crafting stations, storage bags, standard materials, potions, and meals use clean neutral framing.
 */
export function shouldShowItemRarityPresentation(itemDef: ItemData | null | undefined): boolean {
  return isDynamicQualityEligible(itemDef);
}

export function getNonDynamicItemSubtitle(
  itemDef: ItemData,
  elementName?: string
): string {
  if (itemDef.storageRole === 'backpack') {
    const bonus = itemDef.backpackBonusSlots ?? 10;
    return `Sırt Çantası · +${bonus} Yuva`;
  }
  if (itemDef.storageRole === 'ore_bag') {
    return `Maden Çantası · ${itemDef.pouchCapacity ?? 18} Özel Yuva`;
  }
  if (itemDef.storageRole === 'herb_bag') {
    return `Bitki Çantası · ${itemDef.pouchCapacity ?? 18} Özel Yuva`;
  }
  if (itemDef.storageRole === 'linked_chest') {
    return 'Boyutsal Kese · Uzaktan Sandık Erişimi';
  }
  if (itemDef.category === 'station' || itemDef.subCategory === 'station') {
    return `İstasyon · ${itemDef.name}`;
  }
  if (itemDef.category === 'block') {
    return elementName ? `Blok · ${elementName}` : 'Blok';
  }
  if (itemDef.toolRole === 'fishing_rod') {
    return elementName ? `Olta · ${elementName}` : 'Olta';
  }
  if (itemDef.subCategory === 'crate') {
    return 'Ganimet Kasası · Açılabilir';
  }
  if (itemDef.subCategory === 'fish') {
    return elementName ? `Balık · ${elementName}` : 'Balık';
  }
  if (itemDef.isMeal) {
    return elementName ? `Yemek · ${elementName}` : 'Yemek';
  }
  if (itemDef.category === 'consumable' && itemDef.subCategory === 'potion') {
    return elementName ? `İksir · ${elementName}` : 'İksir';
  }
  if (itemDef.category === 'consumable') {
    return elementName ? `Tüketim · ${elementName}` : 'Tüketim';
  }
  if (itemDef.category === 'processed') {
    return elementName ? `İşlenmiş · ${elementName}` : 'İşlenmiş';
  }
  if (itemDef.category === 'material') {
    return elementName ? `Malzeme · ${elementName}` : 'Malzeme';
  }
  if (itemDef.armorSlot === 'pet') {
    return elementName ? `Evcil Yoldaş · ${elementName}` : 'Evcil Yoldaş';
  }
  if (itemDef.armorSlot === 'mount') {
    return elementName ? `Binek · ${elementName}` : 'Binek';
  }
  if (itemDef.category === 'quest') {
    return elementName ? `Görev Eşyası · ${elementName}` : 'Görev Eşyası';
  }
  return elementName ? `Eşya · ${elementName}` : 'Eşya';
}

/**
 * Strips leaked rolledRarity or arbitrary rarity overrides from non-dynamic-quality items
 * (blocks, stations, potions, meals, materials) so identical stacks always merge cleanly
 * without deleting any item.
 */
export function sanitizeSlotForQualityPolicy(slot: InventorySlot): InventorySlot {
  const def = getItemById(slot.itemId);
  const normalizedPurity = normalizePurity(slot.purity);
  if (!def || isDynamicQualityEligible(def)) {
    return {
      itemId: slot.itemId,
      count: slot.count,
      rarity: slot.rarity,
      ...(slot.rolledRarity ? { rolledRarity: slot.rolledRarity } : {}),
      ...(normalizedPurity ? { purity: normalizedPurity } : {}),
      upgradeLevel: slot.upgradeLevel,
      ...(slot.enchantId ? { enchantId: slot.enchantId } : {}),
      ...(slot.socketedGems && slot.socketedGems.length > 0
        ? { socketedGems: [...slot.socketedGems] }
        : {}),
    };
  }

  const shouldNormalizeRarity = slot.rolledRarity !== undefined || def.category === 'consumable';
  return {
    itemId: slot.itemId,
    count: slot.count,
    rarity: shouldNormalizeRarity ? def.baseRarity : slot.rarity,
    ...(normalizedPurity ? { purity: normalizedPurity } : {}),
    upgradeLevel: slot.upgradeLevel,
    ...(slot.enchantId ? { enchantId: slot.enchantId } : {}),
    ...(slot.socketedGems && slot.socketedGems.length > 0
      ? { socketedGems: [...slot.socketedGems] }
      : {}),
  };
}

export interface ConsumableEffectLine {
  readonly icon: string;
  readonly text: string;
  readonly colorHex: string;
}

/**
 * v3.7.0 Single-source numeric effect lines for potions and meals shown in tooltips & crafting.
 * Values stay synced with SpellSystem.ts & GameScene.ts runtime consumption logic.
 */
export function getConsumableEffectLines(
  itemDef: ItemData | null | undefined
): readonly ConsumableEffectLine[] {
  if (!itemDef) {
    return [];
  }

  const lines: ConsumableEffectLine[] = [];

  if (itemDef.id === 'health_potion') {
    lines.push({ icon: '❤', text: '+50 Can Yeniler', colorHex: '#4ade80' });
    lines.push({ icon: '⚡', text: 'Anında Etki · Savaşta Kullanılabilir', colorHex: '#93c5fd' });
    return lines;
  }

  if (itemDef.id === 'mana_potion') {
    lines.push({ icon: '✦', text: '+45 Mana Yeniler', colorHex: '#60a5fa' });
    lines.push({ icon: '⚡', text: 'Anında Etki · Büyü Enerjisini Tazeler', colorHex: '#93c5fd' });
    return lines;
  }

  if (itemDef.id === 'fire_resist_potion') {
    lines.push({ icon: '🔥', text: '+%50 Ateş Direnci', colorHex: '#fb923c' });
    lines.push({ icon: '⏱', text: 'Süre: 30 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'elixir_of_renewal') {
    lines.push({ icon: '❤', text: '+85 Can Yeniler', colorHex: '#4ade80' });
    lines.push({ icon: '✦', text: '+70 Mana Yeniler', colorHex: '#60a5fa' });
    return lines;
  }

  if (itemDef.id === 'water_breathing_potion') {
    lines.push({ icon: '💧', text: 'Su Altında Nefes Tükenmez', colorHex: '#22d3ee' });
    lines.push({ icon: '⏱', text: 'Süre: 60 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_forest_sap') {
    lines.push({ icon: '🌿', text: '+2 Can/sn & +%10 Hareket Hızı', colorHex: '#4ade80' });
    lines.push({ icon: '⏱', text: 'Süre: 90 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_frost_warmth') {
    lines.push({ icon: '🔥', text: 'Buzul Soğuğu Bağışıklığı & +%25 Buz Direnci', colorHex: '#38bdf8' });
    lines.push({ icon: '⏱', text: 'Süre: 120 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_tide_swift') {
    lines.push({ icon: '🌊', text: 'Suda Serbest Hareket & +%15 Balık Şansı', colorHex: '#22d3ee' });
    lines.push({ icon: '⏱', text: 'Süre: 120 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_volcanic_ward') {
    lines.push({ icon: '🛡', text: '-%40 Ateş/Lav Hasarı & +%10 Ateş Hasarı', colorHex: '#fb923c' });
    lines.push({ icon: '⏱', text: 'Süre: 120 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_astral_feather') {
    lines.push({ icon: '🌌', text: 'Düşük Yerçekimi & +%30 Mana Yenileme', colorHex: '#c084fc' });
    lines.push({ icon: '⏱', text: 'Süre: 90 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_solar_fury') {
    lines.push({ icon: '☀', text: '+%12 Kritik Şans & +%12 Tüm Hasar', colorHex: '#fbbf24' });
    lines.push({ icon: '⏱', text: 'Süre: 90 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'potion_abyss_sight') {
    lines.push({ icon: '👁', text: 'Derinlik Baskısı Bağışıklığı & +6 Karo Işık', colorHex: '#e879f9' });
    lines.push({ icon: '⏱', text: 'Süre: 150 sn', colorHex: '#fde047' });
    return lines;
  }

  if (itemDef.id === 'crate_wood') {
    lines.push({ icon: '📦', text: 'Aç: 55–120 Bakır + 2–3 İksir + 3–6 Külçe', colorHex: '#fde68a' });
    lines.push({ icon: '⚡', text: 'Sağ Tık / Kullan ile hemen açılır', colorHex: '#93c5fd' });
    return lines;
  }

  if (itemDef.id === 'crate_golden') {
    lines.push({ icon: '✨', text: 'Aç: 185–360 Bakır + Saf/Kusursuz Külçe + Nadir Taş', colorHex: '#fde047' });
    lines.push({ icon: '⚡', text: 'Sağ Tık / Kullan ile hemen açılır', colorHex: '#93c5fd' });
    return lines;
  }

  if (itemDef.isMeal) {
    if (typeof itemDef.mealHealHp === 'number' && itemDef.mealHealHp > 0) {
      lines.push({ icon: '❤', text: `+${itemDef.mealHealHp} Can Yeniler`, colorHex: '#4ade80' });
    }
    const buffParts: string[] = [];
    const buff = itemDef.mealBuff;
    if (buff) {
      if (buff.allDamageBonus && buff.allDamageBonus > 0) {
        buffParts.push(`+%${Math.round(buff.allDamageBonus * 100)} Tüm Hasar`);
      }
      if (buff.magicDamageBonus && buff.magicDamageBonus > 0) {
        buffParts.push(`+%${Math.round(buff.magicDamageBonus * 100)} Büyü Hasarı`);
      }
      if (buff.meleeRangedDamageBonus && buff.meleeRangedDamageBonus > 0) {
        buffParts.push(`+%${Math.round(buff.meleeRangedDamageBonus * 100)} Yakın & Menzilli Hasar`);
      }
      if (buff.defenseBonus && buff.defenseBonus > 0) {
        buffParts.push(`+${buff.defenseBonus} Savunma`);
      }
      if (buff.hpRegenPerSec && buff.hpRegenPerSec > 0) {
        buffParts.push(`+${buff.hpRegenPerSec} Can/sn`);
      }
      if (buff.manaRegenPerSec && buff.manaRegenPerSec > 0) {
        buffParts.push(`+${buff.manaRegenPerSec} Mana/sn`);
      }
      if (buff.moveSpeedBonus && buff.moveSpeedBonus > 0) {
        buffParts.push(`+%${Math.round(buff.moveSpeedBonus * 100)} Hareket Hızı`);
      }
      if (buff.miningSpeedBonus && buff.miningSpeedBonus > 0) {
        buffParts.push(`+%${Math.round(buff.miningSpeedBonus * 100)} Kazma Hızı`);
      }
      if (buff.fireDamageBonus && buff.fireDamageBonus > 0) {
        buffParts.push(`+%${Math.round(buff.fireDamageBonus * 100)} Ateş Hasarı`);
      }
      if (buff.frostResistBonus && buff.frostResistBonus > 0) {
        buffParts.push(`+%${Math.round(buff.frostResistBonus * 100)} Buz Direnci`);
      }
    }
    const durationSec = itemDef.mealDurationMs
      ? Math.round(itemDef.mealDurationMs / 1000)
      : 0;
    if (buffParts.length > 0 && durationSec > 0) {
      lines.push({
        icon: '⚡',
        text: `${durationSec} sn: ${buffParts.join(' · ')}`,
        colorHex: '#fde047',
      });
    } else if (durationSec > 0) {
      lines.push({ icon: '⏱', text: `Süre: ${durationSec} sn`, colorHex: '#fde047' });
    }
  }

  return lines;
}

export function getQualitySpecForRarity(rarity: Rarity): {
  readonly tier: Rarity;
  readonly label: string;
  readonly multiplier: number;
  readonly bonusPct: number;
  readonly sockets: number;
  readonly order: number;
  readonly colorHex: string;
} {
  if (rarity === 'mythic') {
    return {
      tier: 'mythic',
      label: 'Mitik',
      multiplier: 1.45,
      bonusPct: 45,
      sockets: 4,
      order: 5,
      colorHex: '#f43f5e',
    };
  }
  return QUALITY_TIER_SPECS[rarity];
}

export function getQualityMultiplier(rarity: Rarity): number {
  return getQualitySpecForRarity(rarity).multiplier;
}

export function getSocketsForRarity(rarity: Rarity): number {
  return getQualitySpecForRarity(rarity).sockets;
}

export function getEffectiveEquipmentRarity(
  slot: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null | undefined,
  itemDef?: ItemData | null
): Rarity {
  if (slot?.rolledRarity) {
    return slot.rolledRarity;
  }
  if (slot?.rarity) {
    return slot.rarity;
  }
  return itemDef?.baseRarity ?? 'common';
}

/**
 * Determines whether a given slot should apply the v2.9.0 dynamic quality stat multiplier.
 * - Any item with explicit `rolledRarity` (v2.9.0 craft/reforge/test kit) ALWAYS scales.
 * - Any item whose rarity differs from its registry `baseRarity` scales.
 * - Legacy pre-v2.9.0 slots with `rolledRarity === undefined` and `rarity === itemDef.baseRarity`
 *   stay at 1.00x base stats for 100% backward compatibility until reforged.
 */
export function shouldApplyQualityScalingToSlot(
  slot: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null | undefined,
  itemDef: ItemData | null | undefined
): boolean {
  if (!slot || !itemDef || !isEquipmentQualityEligible(itemDef)) {
    return false;
  }
  if (slot.rolledRarity !== undefined) {
    return true;
  }
  return slot.rarity !== itemDef.baseRarity;
}

export function getEffectiveQualityMultiplierForSlot(
  slot: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null | undefined,
  itemDef: ItemData | null | undefined
): number {
  if (!shouldApplyQualityScalingToSlot(slot, itemDef)) {
    return 1.0;
  }
  const effectiveRarity = getEffectiveEquipmentRarity(slot, itemDef);
  return getQualityMultiplier(effectiveRarity);
}

/**
 * Dynamic 0..4 gem socket count for equipment.
 * Preserves legacy already-socketed gems cleanly by never returning less than `existingGemCount`.
 */
export function getEquipmentSocketCount(
  itemDef: ItemData | null | undefined,
  rarityOrSlot?: Rarity | Pick<InventorySlot, 'rarity' | 'rolledRarity' | 'socketedGems'> | null
): number {
  if (!itemDef || !isSocketableEquipment(itemDef)) {
    return 0;
  }
  if (typeof rarityOrSlot === 'string') {
    return getSocketsForRarity(rarityOrSlot);
  }
  const effectiveRarity = getEffectiveEquipmentRarity(rarityOrSlot, itemDef);
  const qualitySockets = getSocketsForRarity(effectiveRarity);
  const existingGems = rarityOrSlot?.socketedGems?.length ?? 0;
  return Math.min(MAX_QUALITY_SOCKETS, Math.max(qualitySockets, existingGems));
}

export interface ScaledEquipmentStats {
  readonly rarity: Rarity;
  readonly multiplier: number;
  readonly bonusPct: number;
  readonly baseDamage: number;
  readonly pickaxePower: number;
  readonly axePower: number;
  readonly miningSpeedMultiplier: number;
  readonly woodChopSpeedMultiplier: number;
  readonly defense: number;
  readonly maxHealth: number;
  readonly maxMana: number;
  readonly elementalDamage: number;
  readonly critChance: number;
  readonly moveSpeed: number;
  readonly agility: number;
  readonly allDamageBonusPct: number;
}

function scaleIntStat(value: number | undefined, multiplier: number): number {
  if (!value || value <= 0) {
    return 0;
  }
  if (multiplier <= 1.0001) {
    return Math.round(value);
  }
  return Math.max(1, Math.round(value * multiplier));
}

function scaleFloatStat(value: number | undefined, multiplier: number, decimals: number = 2): number {
  if (!value || value <= 0) {
    return 0;
  }
  const factor = Math.pow(10, decimals);
  return Math.round(value * multiplier * factor) / factor;
}

/**
 * Single-source equipment stat scaling function for weapons, pickaxes/axes, armor, and accessories.
 */
export function applyQualityToEquipmentStats(
  itemDef: ItemData,
  rarity: Rarity
): ScaledEquipmentStats {
  const spec = getQualitySpecForRarity(rarity);
  const mult = isEquipmentQualityEligible(itemDef) ? spec.multiplier : 1.0;
  const rawPickPower = getItemPickaxePower(itemDef);

  return {
    rarity,
    multiplier: mult,
    bonusPct: isEquipmentQualityEligible(itemDef) ? spec.bonusPct : 0,
    baseDamage: scaleIntStat(itemDef.baseDamage, mult),
    pickaxePower: scaleIntStat(rawPickPower, mult),
    axePower: scaleIntStat(itemDef.axePower, mult),
    miningSpeedMultiplier: scaleFloatStat(itemDef.miningSpeedMultiplier, mult, 2),
    woodChopSpeedMultiplier: scaleFloatStat(itemDef.woodChopSpeedMultiplier, mult, 2),
    defense: scaleIntStat(itemDef.stats?.defense, mult),
    maxHealth: scaleIntStat(itemDef.stats?.maxHealth, mult),
    maxMana: scaleIntStat(itemDef.stats?.maxMana, mult),
    elementalDamage: scaleIntStat(itemDef.stats?.elementalDamage, mult),
    critChance: scaleFloatStat(itemDef.stats?.critChance, mult, 4),
    moveSpeed: scaleIntStat(itemDef.stats?.moveSpeed, mult),
    agility: scaleIntStat(itemDef.stats?.agility, mult),
    allDamageBonusPct: scaleIntStat(itemDef.stats?.allDamageBonusPct, mult),
  };
}

export function getSlotScaledEquipmentStats(
  slot: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null | undefined,
  itemDef: ItemData
): ScaledEquipmentStats {
  const effectiveRarity = getEffectiveEquipmentRarity(slot, itemDef);
  if (!shouldApplyQualityScalingToSlot(slot, itemDef)) {
    return applyQualityToEquipmentStats(itemDef, 'common');
  }
  return applyQualityToEquipmentStats(itemDef, effectiveRarity);
}

/**
 * Rolls ore purity when mining ore blocks:
 * Baseline (Lv.1, no spelunker): ~77% standard, ~18% pure, ~5% flawless.
 * Blacksmithing/mining level and Spelunker Goggles/Charm increase Pure & Flawless odds.
 */
export function rollMinedOrePurity(
  rng: () => number = Math.random,
  blacksmithLevel: number = 1,
  hasSpelunker: boolean = false
): MaterialPurity {
  const levelBonus = Math.max(0, Math.min(9, Math.floor(blacksmithLevel) - 1));
  const flawlessChance = Math.min(0.22, 0.05 + levelBonus * 0.008 + (hasSpelunker ? 0.04 : 0));
  const pureChance = Math.min(0.38, 0.18 + levelBonus * 0.015 + (hasSpelunker ? 0.08 : 0));

  const r = Math.max(0, Math.min(0.999999, rng()));
  if (r < flawlessChance) {
    return 'flawless';
  }
  if (r < flawlessChance + pureChance) {
    return 'pure';
  }
  return 'standard';
}

/**
 * Determines smelted ingot/gem purity from consumed purity-eligible ingredients.
 * - Average purity score >= 1.5 (e.g., majority Flawless) -> 'flawless'
 * - Average purity score >= 0.6 (e.g., majority Pure or mix with Flawless) -> 'pure'
 * - Otherwise -> 'standard'
 */
export function resolveSmeltedBarPurity(
  consumedPurities: readonly MaterialPurity[]
): MaterialPurity {
  if (consumedPurities.length === 0) {
    return 'standard';
  }
  let totalScore = 0;
  for (const p of consumedPurities) {
    totalScore += PURITY_VISUAL_META[p].weight;
  }
  const avg = totalScore / consumedPurities.length;
  if (avg >= 1.5) {
    return 'flawless';
  }
  if (avg >= 0.6) {
    return 'pure';
  }
  return 'standard';
}

export type QualityProbabilityTable = Readonly<Record<QualityTier, number>>;

function normalizeProbabilityWeights(
  raw: Record<QualityTier, number>
): QualityProbabilityTable {
  const sum =
    raw.common + raw.uncommon + raw.rare + raw.epic + raw.legendary;
  if (sum <= 0) {
    return Object.freeze({
      common: 100,
      uncommon: 0,
      rare: 0,
      epic: 0,
      legendary: 0,
    });
  }
  const scaled: Record<QualityTier, number> = {
    common: Math.round((raw.common / sum) * 10000) / 100,
    uncommon: Math.round((raw.uncommon / sum) * 10000) / 100,
    rare: Math.round((raw.rare / sum) * 10000) / 100,
    epic: Math.round((raw.epic / sum) * 10000) / 100,
    legendary: Math.round((raw.legendary / sum) * 10000) / 100,
  };
  return Object.freeze(scaled);
}

/**
 * Formats a quality probability percentage for compact UI pills, keeping
 * sub-1% values visible (e.g. %0.15, %0.7) instead of rounding to %0.
 */
export function formatQualityProbabilityPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) {
    return '%0';
  }
  if (pct < 1) {
    return `%${pct.toFixed(2).replace(/\.?0+$/, '')}`;
  }
  if (pct < 10) {
    return `%${pct.toFixed(1).replace(/\.0$/, '')}`;
  }
  return `%${Math.round(pct)}`;
}

/**
 * Computes exact quality probability distribution (percentages summing to ~100%)
 * based on the purity mix of consumed purity-eligible materials + Blacksmithing level.
 *
 * v3.6.2 Rebalanced Rare Quality Curve (Lv.1 Blacksmithing):
 * - All standard (avg 0):  78.0% common / 17.0% uncommon /  4.0% rare /  0.85% epic / 0.15% legendary
 * - All pure     (avg 1):  44.0% common / 36.0% uncommon / 15.0% rare /  4.30% epic / 0.70% legendary
 * - All flawless (avg 2):   0.0% common / 42.0% uncommon / 41.0% rare / 14.50% epic / 2.50% legendary
 * - Peak Lv.10 Flawless:    0.0% common / 24.0% uncommon / 46.4% rare / 25.12% epic / 4.48% legendary (capped <= 5%)
 */
export function getCraftQualityProbabilities(
  materialPurities: readonly MaterialPurity[],
  blacksmithLevel: number = 1
): QualityProbabilityTable {
  let avgScore = 0;
  if (materialPurities.length > 0) {
    let sum = 0;
    for (const p of materialPurities) {
      sum += PURITY_VISUAL_META[p].weight;
    }
    avgScore = sum / materialPurities.length;
  }

  let weights: Record<QualityTier, number>;
  if (avgScore <= 1) {
    const t = Math.max(0, Math.min(1, avgScore));
    weights = {
      common: 78.0 * (1 - t) + 44.0 * t,
      uncommon: 17.0 * (1 - t) + 36.0 * t,
      rare: 4.0 * (1 - t) + 15.0 * t,
      epic: 0.85 * (1 - t) + 4.3 * t,
      legendary: 0.15 * (1 - t) + 0.7 * t,
    };
  } else {
    const t = Math.max(0, Math.min(1, avgScore - 1));
    weights = {
      common: 44.0 * (1 - t) + 0.0 * t,
      uncommon: 36.0 * (1 - t) + 42.0 * t,
      rare: 15.0 * (1 - t) + 41.0 * t,
      epic: 4.3 * (1 - t) + 14.5 * t,
      legendary: 0.7 * (1 - t) + 2.5 * t,
    };
  }

  // Blacksmithing level bonus (Lv.1 = 0 .. Lv.10 = 9 steps) shifts probability upward conservatively
  const lvlSteps = Math.max(0, Math.min(9, Math.floor(blacksmithLevel) - 1));
  if (lvlSteps > 0) {
    const commonDrop = Math.min(weights.common, lvlSteps * 2.5);
    weights.common -= commonDrop;
    weights.uncommon += commonDrop * 0.45;
    weights.rare += commonDrop * 0.38;
    weights.epic += commonDrop * 0.145;
    weights.legendary += commonDrop * 0.025;

    if (avgScore >= 1.5) {
      const uncDrop = Math.min(weights.uncommon * 0.45, lvlSteps * 2.0);
      weights.uncommon -= uncDrop;
      weights.rare += uncDrop * 0.3;
      weights.epic += uncDrop * 0.59;
      weights.legendary += uncDrop * 0.11;
    }
  }

  if (weights.legendary > 5.0) {
    const excess = weights.legendary - 5.0;
    weights.legendary = 5.0;
    weights.epic += excess;
  }

  return normalizeProbabilityWeights(weights);
}

export function rollQualityFromProbabilities(
  probs: QualityProbabilityTable,
  rng: () => number = Math.random
): QualityTier {
  const total =
    probs.common + probs.uncommon + probs.rare + probs.epic + probs.legendary;
  const roll = Math.max(0, Math.min(0.999999, rng())) * total;
  let acc = 0;
  for (const tier of ALL_QUALITY_TIERS) {
    acc += probs[tier];
    if (roll < acc) {
      return tier;
    }
  }
  return 'legendary';
}

export function rollCraftedEquipmentQuality(
  rng: () => number,
  materialPurities: readonly MaterialPurity[],
  blacksmithLevel: number = 1
): QualityTier {
  const probs = getCraftQualityProbabilities(materialPurities, blacksmithLevel);
  return rollQualityFromProbabilities(probs, rng);
}

export interface ReforgeCostSpec {
  readonly copperCost: number;
  readonly baseCopperCost: number;
  readonly preHappinessCopperCost?: number;
  readonly happinessMultiplier?: number;
  readonly discountPct: number;
  readonly ingotItemId: string;
  readonly ingotCount: number;
  readonly catalystPurity: ReforgeCatalystOption;
  readonly catalystCount: number;
}

export function getReforgeIngotIdForItem(itemDef: ItemData): string {
  const id = itemDef.id;
  if (id.includes('abyss') || id === 'acc_obsidian_core') {
    return 'abyss_core_bar';
  }
  if (id.includes('shadow')) {
    return 'shadow_bar';
  }
  if (id.includes('void') || id.includes('astral')) {
    return 'void_bar';
  }
  if (id.includes('solarium') || id.includes('solar') || id.includes('crimson_sun')) {
    return 'solarium_bar';
  }
  if (id.includes('ancient') || id.includes('balance') || id.includes('mythic')) {
    return 'gold_ingot';
  }
  if (id.includes('meteor') || id.includes('starfall')) {
    return 'meteor_ingot';
  }
  if (id.includes('fire') || id.includes('magma') || id.includes('volcanic')) {
    return 'fire_iron_ingot';
  }
  if (id.includes('water') || id.includes('tidal')) {
    return 'water_silver_ingot';
  }
  if (id.includes('frost') || id.includes('ice') || id.includes('glacier')) {
    return 'frost_iron_ingot';
  }
  if (
    id.includes('volt') ||
    id.includes('storm') ||
    id.includes('thunder') ||
    id.includes('lightning') ||
    id.includes('tempest')
  ) {
    return 'volt_ingot';
  }
  if (id.includes('gold')) {
    return 'gold_ingot';
  }
  if (id.includes('copper') || id.includes('wooden') || id.includes('stone') || id.includes('wood')) {
    return 'copper_ingot';
  }
  return 'iron_ingot';
}

export function getBlacksmithDiscountRatio(blacksmithLevel: number): number {
  const lvl = Math.max(1, Math.min(10, Math.floor(blacksmithLevel)));
  return Math.min(0.36, (lvl - 1) * 0.04);
}

/**
 * Calculates Blacksmith NPC Reforge cost (Copper + 1 Metal Ingot + optional Pure/Flawless catalyst ingot).
 * Blacksmithing profession level discounts Copper cost up to 36%.
 */
export function getReforgeCost(
  itemDef: ItemData,
  currentRarity: Rarity,
  blacksmithLevel: number = 1,
  catalystPurity: ReforgeCatalystOption = 'none',
  happinessMultiplier: number = 1.0
): ReforgeCostSpec {
  const tierOrder = getQualitySpecForRarity(currentRarity).order;
  const valueFactor = Math.max(
    30,
    Math.min(600, Math.round((itemDef.baseValueCopper ?? 40) * 0.85))
  );
  const baseCopper = Math.round(valueFactor + tierOrder * 35);
  const discountRatio = getBlacksmithDiscountRatio(blacksmithLevel);
  const preHappinessCopperCost = Math.max(20, Math.round(baseCopper * (1 - discountRatio)));
  const safeMult = Number.isFinite(happinessMultiplier)
    ? Math.max(0.5, Math.min(1.5, happinessMultiplier))
    : 1.0;
  const copperCost =
    Math.abs(safeMult - 1) < 0.0001
      ? preHappinessCopperCost
      : Math.max(15, Math.round(preHappinessCopperCost * safeMult));
  const ingotItemId = getReforgeIngotIdForItem(itemDef);

  return {
    copperCost,
    baseCopperCost: baseCopper,
    preHappinessCopperCost,
    happinessMultiplier: safeMult,
    discountPct: Math.round(discountRatio * 100),
    ingotItemId,
    ingotCount: 1,
    catalystPurity,
    catalystCount: catalystPurity === 'none' ? 0 : 1,
  };
}

/**
 * Returns the minimum QualityTier required so existing socketed gems are NEVER deleted during Reforge.
 */
export function getMinQualityTierForSockets(socketCount: number): QualityTier {
  if (socketCount >= 4) return 'legendary';
  if (socketCount === 3) return 'epic';
  if (socketCount === 2) return 'rare';
  if (socketCount === 1) return 'uncommon';
  return 'common';
}

export function getReforgeProbabilities(
  blacksmithLevel: number = 1,
  catalystPurity: ReforgeCatalystOption = 'none',
  existingGemCount: number = 0
): QualityProbabilityTable {
  const purities: MaterialPurity[] =
    catalystPurity === 'flawless'
      ? ['flawless']
      : catalystPurity === 'pure'
        ? ['pure']
        : ['standard'];

  // Reforging at the Master Blacksmith is slightly luckier than raw standard crafting
  const base = getCraftQualityProbabilities(purities, blacksmithLevel + 1);
  const weights: Record<QualityTier, number> = {
    common: catalystPurity === 'none' ? Math.max(0, base.common * 0.55) : 0,
    uncommon: base.uncommon + (catalystPurity === 'none' ? base.common * 0.35 : 0),
    rare: base.rare + (catalystPurity === 'none' ? base.common * 0.1 : 0),
    epic: base.epic,
    legendary: base.legendary,
  };

  // Floor protection: never roll a quality with fewer sockets than currently socketed gems!
  const minTier = getMinQualityTierForSockets(existingGemCount);
  const minOrder = QUALITY_TIER_SPECS[minTier].order;
  for (const tier of ALL_QUALITY_TIERS) {
    if (QUALITY_TIER_SPECS[tier].order < minOrder) {
      weights[minTier] += weights[tier];
      weights[tier] = 0;
    }
  }

  return normalizeProbabilityWeights(weights);
}

export interface ReforgeOutcome {
  readonly previousRarity: Rarity;
  readonly nextRarity: QualityTier;
  readonly nextSlot: InventorySlot;
  readonly previousSockets: number;
  readonly nextSockets: number;
  readonly upgraded: boolean;
  readonly blacksmithXpAward: number;
}

/**
 * Rolls a Blacksmith NPC Reforge outcome for an equipment slot.
 * Strictly preserves upgradeLevel, enchantId, and ALL existing socketedGems.
 */
export function calculateReforgeOutcome(
  rng: () => number,
  itemDef: ItemData,
  slot: InventorySlot,
  blacksmithLevel: number = 1,
  catalystPurity: ReforgeCatalystOption = 'none'
): ReforgeOutcome {
  const previousRarity = getEffectiveEquipmentRarity(slot, itemDef);
  const existingGems = slot.socketedGems ?? [];
  const previousSockets = getEquipmentSocketCount(itemDef, slot);
  const probs = getReforgeProbabilities(blacksmithLevel, catalystPurity, existingGems.length);

  let rolled = rollQualityFromProbabilities(probs, rng);
  // Guarantee at least existingGems.length sockets
  const minTier = getMinQualityTierForSockets(existingGems.length);
  if (QUALITY_TIER_SPECS[rolled].order < QUALITY_TIER_SPECS[minTier].order) {
    rolled = minTier;
  }

  const nextSlot: InventorySlot = {
    ...slot,
    rarity: rolled,
    rolledRarity: rolled,
  };
  const nextSockets = getEquipmentSocketCount(itemDef, nextSlot);
  const upgraded =
    getQualitySpecForRarity(rolled).order > getQualitySpecForRarity(previousRarity).order;

  const xpBase = catalystPurity === 'flawless' ? 36 : catalystPurity === 'pure' ? 26 : 18;

  return {
    previousRarity,
    nextRarity: rolled,
    nextSlot,
    previousSockets,
    nextSockets,
    upgraded,
    blacksmithXpAward: xpBase,
  };
}

/**
 * Compares two purities for material consumption ordering in CraftingSystem.
 * - 'standard_first': standard (0) -> pure (1) -> flawless (2)
 * - 'pure_first': flawless (2) -> pure (1) -> standard (0)
 */
export function comparePurityForConsumption(
  a: MaterialPurity | undefined,
  b: MaterialPurity | undefined,
  preference: PurityPreference
): number {
  const scoreA = getPurityOrder(a);
  const scoreB = getPurityOrder(b);
  return preference === 'pure_first' ? scoreB - scoreA : scoreA - scoreB;
}

export function formatPurityDisplayPrefix(purity?: MaterialPurity | null): string {
  if (purity === 'flawless') {
    return '★ Kusursuz ';
  }
  if (purity === 'pure') {
    return '✦ Saf ';
  }
  return '';
}

export function getEquipmentQualityBadgeText(
  rarity: Rarity,
  itemDef: ItemData | null | undefined,
  slot?: Pick<InventorySlot, 'rarity' | 'rolledRarity' | 'socketedGems'> | null
): string {
  const spec = getQualitySpecForRarity(rarity);
  const bonusStr = spec.bonusPct > 0 ? `+%${spec.bonusPct} Stat` : 'Temel Stat';
  if (itemDef && isSocketableEquipment(itemDef)) {
    const sockets = slot
      ? getEquipmentSocketCount(itemDef, slot)
      : getEquipmentSocketCount(itemDef, rarity);
    return `Kalite: ${spec.label} (${bonusStr} · ${sockets} Soket)`;
  }
  return `Kalite: ${spec.label} (${bonusStr})`;
}
