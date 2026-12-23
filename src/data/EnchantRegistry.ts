import type { EnchantDefinition, EnchantId, EnchantTargetKind, StatusEffectId } from './types';

export const ENCHANT_DEFINITIONS: readonly EnchantDefinition[] = Object.freeze([
  // Weapon Enchants (4)
  Object.freeze({
    id: 'vampiric',
    name: 'Can Çalma',
    targetKind: 'weapon',
    accentHex: '#f43f5e',
    summary: 'İsabette +3 Can (hedef başına 0.9 sn)',
    description:
      'Silahla yapılan her isabette oyuncuya +3 Can kazandırır (hedef başına 900 ms bekleme süresi).',
    copperCost: 150,
    ingredients: Object.freeze([
      Object.freeze({ itemId: 'coral_crystal', count: 2 }),
      Object.freeze({ itemId: 'obsidian', count: 2 }),
    ]),
    vampiricHealHp: 3,
    vampiricCooldownMs: 900,
  }),
  Object.freeze({
    id: 'blazing_edge',
    name: 'Yakıcı Kenar',
    targetKind: 'weapon',
    accentHex: '#f97316',
    summary: '+%15 Silah Hasarı + Yanma',
    description:
      'Silah hasarını %15 artırır ve isabet ettiği düşmanlara Yanma durumu uygular.',
    copperCost: 150,
    ingredients: Object.freeze([
      Object.freeze({ itemId: 'fire_crystal', count: 2 }),
      Object.freeze({ itemId: 'obsidian', count: 2 }),
    ]),
    weaponDamageBonusRatio: 0.15,
    applyStatusIds: Object.freeze<readonly StatusEffectId[]>(['burning']),
  }),
  Object.freeze({
    id: 'tidal_grip',
    name: 'Gelgit Bağı',
    targetKind: 'weapon',
    accentHex: '#0ea5e9',
    summary: 'İsabette Islak + Yavaşlatma',
    description:
      'Düşmanları ıslatır ve yavaşlatır; Ateş ve Toprak kombo reaksiyonlarını kolayca hazırlar.',
    copperCost: 150,
    ingredients: Object.freeze([
      Object.freeze({ itemId: 'coral_crystal', count: 2 }),
      Object.freeze({ itemId: 'water_silver_ingot', count: 1 }),
    ]),
    applyStatusIds: Object.freeze<readonly StatusEffectId[]>(['wet', 'slow']),
  }),
  Object.freeze({
    id: 'gale_strike',
    name: 'Fırtına Vuruşu',
    targetKind: 'weapon',
    accentHex: '#38bdf8',
    summary: '-%16 Saldırı Bekleme Süresi',
    description:
      'Silah saldırı bekleme süresini %16 kısaltarak çok daha seri kombolar yapmanı sağlar.',
    copperCost: 150,
    ingredients: Object.freeze([
      Object.freeze({ itemId: 'sky_crystal', count: 2 }),
      Object.freeze({ itemId: 'obsidian', count: 2 }),
    ]),
    attackCooldownMultiplier: 0.84,
  }),

  // Armor & Accessory Enchants (2)
  Object.freeze({
    id: 'wind_step',
    name: 'Rüzgâr Adımı',
    targetKind: 'armor_or_accessory',
    accentHex: '#22d3ee',
    summary: '+%10 Hareket Hızı & -%10 Atılma Süresi',
    description:
      'Hareket hızını %10 artırır ve Shift Atılma (Dash) bekleme süresini %10 azaltır.',
    copperCost: 150,
    ingredients: Object.freeze([Object.freeze({ itemId: 'sky_crystal', count: 2 })]),
    moveSpeedBonusRatio: 0.1,
    dashCooldownReductionRatio: 0.1,
  }),
  Object.freeze({
    id: 'stone_ward',
    name: 'Kaya Kalkanı',
    targetKind: 'armor_or_accessory',
    accentHex: '#a855f7',
    summary: '+6 Savunma & +%6 Tüm Element Direnci',
    description:
      'Zırha veya aksesuara +6 Savunma ve Ateş/Su/Toprak/Hava için +%6 direnç ekler.',
    copperCost: 150,
    ingredients: Object.freeze([
      Object.freeze({ itemId: 'obsidian', count: 2 }),
      Object.freeze({ itemId: 'ancient_stone', count: 2 }),
    ]),
    defenseBonus: 6,
    allElementResistanceBonus: 0.06,
  }),
]);

const ENCHANT_BY_ID = new Map<EnchantId, EnchantDefinition>();
for (const enchant of ENCHANT_DEFINITIONS) {
  ENCHANT_BY_ID.set(enchant.id, enchant);
}

export function getEnchantById(id: EnchantId | string | undefined | null): EnchantDefinition | undefined {
  if (!id) {
    return undefined;
  }
  return ENCHANT_BY_ID.get(id as EnchantId);
}

export function getAllEnchants(): readonly EnchantDefinition[] {
  return ENCHANT_DEFINITIONS;
}

export function getEnchantsForTargetKind(kind: EnchantTargetKind): readonly EnchantDefinition[] {
  return ENCHANT_DEFINITIONS.filter((e) => e.targetKind === kind);
}
