import type { GemDefinition, GemId } from './types';

export const GEM_IDS: readonly GemId[] = Object.freeze([
  'fire_ruby',
  'water_sapphire',
  'earth_emerald',
  'air_topaz',
  'frost_diamond',
  'lightning_citrine',
]);

export const GEM_DEFINITIONS: readonly GemDefinition[] = Object.freeze([
  Object.freeze({
    id: 'fire_ruby',
    name: 'Ateş Yakutu',
    element: 'fire',
    colorHex: '#f97316',
    colorNum: 0xf97316,
    iconKey: 'item_fire_ruby',
    rarity: 'rare',
    weaponBonus: Object.freeze({
      elementalDamage: 6,
    }),
    armorBonus: Object.freeze({
      maxHealth: 15,
      resistance: 8,
    }),
    description:
      'Silaha +6 Ateş Hasarı; Zırh/Aksesuara +15 Maks Can ve +%8 Ateş Direnci kazandırır.',
  }),
  Object.freeze({
    id: 'water_sapphire',
    name: 'Su Safiri',
    element: 'water',
    colorHex: '#38bdf8',
    colorNum: 0x38bdf8,
    iconKey: 'item_water_sapphire',
    rarity: 'rare',
    weaponBonus: Object.freeze({
      elementalDamage: 5,
      criticalChance: 3,
    }),
    armorBonus: Object.freeze({
      maxMana: 20,
      resistance: 8,
    }),
    description:
      'Silaha +5 Su Hasarı ve +%3 Kritik; Zırh/Aksesuara +20 Maks Mana ve +%8 Su Direnci kazandırır.',
  }),
  Object.freeze({
    id: 'earth_emerald',
    name: 'Toprak Zümrüdü',
    element: 'earth',
    colorHex: '#22c55e',
    colorNum: 0x22c55e,
    iconKey: 'item_earth_emerald',
    rarity: 'rare',
    weaponBonus: Object.freeze({
      elementalDamage: 5,
    }),
    armorBonus: Object.freeze({
      defense: 4,
      maxHealth: 15,
      resistance: 8,
    }),
    description:
      'Silaha +5 Toprak Hasarı; Zırh/Aksesuara +4 Savunma, +15 Maks Can ve +%8 Toprak Direnci kazandırır.',
  }),
  Object.freeze({
    id: 'air_topaz',
    name: 'Hava Topazı',
    element: 'air',
    colorHex: '#67e8f9',
    colorNum: 0x67e8f9,
    iconKey: 'item_air_topaz',
    rarity: 'rare',
    weaponBonus: Object.freeze({
      attackSpeedBonus: 6,
      criticalChance: 3,
    }),
    armorBonus: Object.freeze({
      moveSpeed: 6,
      resistance: 8,
    }),
    description:
      'Silaha +%6 Saldırı Hızı ve +%3 Kritik; Zırh/Aksesuara +%6 Hareket Hızı ve +%8 Hava Direnci kazandırır.',
  }),
  Object.freeze({
    id: 'frost_diamond',
    name: 'Buz Elması',
    element: 'frost',
    colorHex: '#bae6fd',
    colorNum: 0xbae6fd,
    iconKey: 'item_frost_diamond',
    rarity: 'epic',
    weaponBonus: Object.freeze({
      elementalDamage: 6,
      criticalChance: 4,
    }),
    armorBonus: Object.freeze({
      defense: 3,
      maxMana: 15,
      resistance: 10,
    }),
    description:
      'Silaha +6 Buz Hasarı ve +%4 Kritik; Zırh/Aksesuara +3 Savunma, +15 Maks Mana ve +%10 Buz Direnci kazandırır.',
  }),
  Object.freeze({
    id: 'lightning_citrine',
    name: 'Yıldırım Sitrini',
    element: 'lightning',
    colorHex: '#facc15',
    colorNum: 0xfacc15,
    iconKey: 'item_lightning_citrine',
    rarity: 'epic',
    weaponBonus: Object.freeze({
      attackSpeedBonus: 8,
      elementalDamage: 4,
    }),
    armorBonus: Object.freeze({
      criticalChance: 5,
      resistance: 10,
    }),
    description:
      'Silaha +%8 Saldırı Hızı ve +4 Yıldırım Hasarı; Zırh/Aksesuara +%5 Kritik ve +%10 Yıldırım Direnci kazandırır.',
  }),
]);

const GEM_BY_ID = new Map<string, GemDefinition>();
for (const gem of GEM_DEFINITIONS) {
  GEM_BY_ID.set(gem.id, gem);
}

export function getGemById(id: string): GemDefinition | undefined {
  return GEM_BY_ID.get(id);
}

export function getAllGems(): readonly GemDefinition[] {
  return GEM_DEFINITIONS;
}

export function isGemId(value: unknown): value is GemId {
  return typeof value === 'string' && GEM_BY_ID.has(value);
}

export function formatGemBonusSummary(
  gem: GemDefinition,
  target: 'weapon' | 'armor'
): string {
  const parts: string[] = [];
  if (target === 'weapon') {
    if (gem.weaponBonus.elementalDamage) {
      parts.push(`+${gem.weaponBonus.elementalDamage} Elem Hasar`);
    }
    if (gem.weaponBonus.criticalChance) {
      parts.push(`+%${gem.weaponBonus.criticalChance} Kritik`);
    }
    if (gem.weaponBonus.attackSpeedBonus) {
      parts.push(`+%${gem.weaponBonus.attackSpeedBonus} Saldırı Hızı`);
    }
  } else {
    if (gem.armorBonus.defense) {
      parts.push(`+${gem.armorBonus.defense} Savunma`);
    }
    if (gem.armorBonus.maxHealth) {
      parts.push(`+${gem.armorBonus.maxHealth} Maks Can`);
    }
    if (gem.armorBonus.maxMana) {
      parts.push(`+${gem.armorBonus.maxMana} Maks Mana`);
    }
    if (gem.armorBonus.moveSpeed) {
      parts.push(`+%${gem.armorBonus.moveSpeed} Hız`);
    }
    if (gem.armorBonus.criticalChance) {
      parts.push(`+%${gem.armorBonus.criticalChance} Kritik`);
    }
    if (gem.armorBonus.resistance) {
      parts.push(`+%${gem.armorBonus.resistance} Direnç`);
    }
  }
  return parts.join(' · ');
}
