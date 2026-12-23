import type { BiomeId, FishDefinition, FishId, WorldLayer } from './types';

export const FISH_DEFINITIONS: readonly FishDefinition[] = Object.freeze([
  Object.freeze({
    id: 'river_trout',
    name: 'Nehir Alabalığı',
    itemId: 'river_trout',
    rarity: 'common',
    weight: 46,
    minRodPower: 1,
    timeCondition: 'any',
    allowedLayers: Object.freeze<readonly WorldLayer[]>(['surface', 'sky']),
    description: 'Yüzey sularında bolca bulunan taze tatlı su balığı. Kamp ateşinde ızgara yapılabilir.',
  }),
  Object.freeze({
    id: 'ocean_perch',
    name: 'Kıyı Levreği',
    itemId: 'ocean_perch',
    rarity: 'uncommon',
    weight: 42,
    minRodPower: 1,
    timeCondition: 'any',
    allowedBiomes: Object.freeze<readonly BiomeId[]>(['water_coast']),
    description: 'Su Kıyısı biyomunun serin sularında yaşayan lezzetli kıyı balığı.',
  }),
  Object.freeze({
    id: 'cave_catfish',
    name: 'Mağara Yayın Balığı',
    itemId: 'cave_catfish',
    rarity: 'uncommon',
    weight: 44,
    minRodPower: 1,
    timeCondition: 'any',
    allowedLayers: Object.freeze<readonly WorldLayer[]>(['underground', 'deep_caverns']),
    description: 'Yeraltı göletlerinin karanlık sularına uyum sağlamış bıyıklı mağara balığı.',
  }),
  Object.freeze({
    id: 'moon_carp',
    name: 'Ay Sazanı',
    itemId: 'moon_carp',
    rarity: 'rare',
    weight: 28,
    minRodPower: 1,
    timeCondition: 'night',
    description: 'Yalnızca gece vakti parlayan gümüşi pullu nadir ay balığı.',
  }),
  Object.freeze({
    id: 'golden_koi',
    name: 'Altın Koi',
    itemId: 'golden_koi',
    rarity: 'rare',
    weight: 16,
    minRodPower: 2,
    timeCondition: 'any',
    description:
      'Demir Olta veya Gökyüzü Oltası ve kaliteli yemle yakalanabilen, yüksek değerde nadir altın balık.',
  }),
  Object.freeze({
    id: 'glacier_pike',
    name: 'Buzul Turnası',
    itemId: 'glacier_pike',
    rarity: 'rare',
    weight: 34,
    minRodPower: 1,
    timeCondition: 'any',
    allowedBiomes: Object.freeze<readonly BiomeId[]>(['frost_glacier']),
    description:
      'Buzul Vadisinin dondurucu göllerinde yaşayan parlak mavi pullu nadir buz balığı.',
  }),
  // v3.9.0 Biome & Storm/Sky Boss-Prep Fish
  Object.freeze({
    id: 'fish_forest_carp',
    name: 'Orman Sazanı',
    itemId: 'fish_forest_carp',
    rarity: 'common',
    weight: 50,
    minRodPower: 1,
    timeCondition: 'any',
    allowedBiomes: Object.freeze<readonly BiomeId[]>(['starter_forest']),
    allowedLayers: Object.freeze<readonly WorldLayer[]>(['surface']),
    description: 'Başlangıç Ormanı göletlerinde bolca yakalanan taze tatlı su sazanı. Izgara Orman Balığı için gerekir.',
  }),
  Object.freeze({
    id: 'fish_frost_trout',
    name: 'Buzul Alabalığı',
    itemId: 'fish_frost_trout',
    rarity: 'uncommon',
    weight: 46,
    minRodPower: 1,
    timeCondition: 'any',
    allowedBiomes: Object.freeze<readonly BiomeId[]>(['frost_glacier']),
    description: 'Buzul biyomunun soğuk sularında yaşayan alabalık. Buzul Alabalığı Çorbası yapımında kullanılır.',
  }),
  Object.freeze({
    id: 'fish_cave_blindfish',
    name: 'Mağara Körbalığı',
    itemId: 'fish_cave_blindfish',
    rarity: 'uncommon',
    weight: 48,
    minRodPower: 1,
    timeCondition: 'any',
    allowedLayers: Object.freeze<readonly WorldLayer[]>(['underground', 'deep_caverns']),
    description: 'Yeraltı mağara havuzlarında yakalanan ışıltılı körbalık. Mağara Şişi yapımında kullanılır.',
  }),
  Object.freeze({
    id: 'fish_sky_koi',
    name: 'Gökyüzü Koi\'si',
    itemId: 'fish_sky_koi',
    rarity: 'rare',
    weight: 42,
    minRodPower: 1,
    timeCondition: 'any',
    allowedBiomes: Object.freeze<readonly BiomeId[]>(['air_sky']),
    allowedLayers: Object.freeze<readonly WorldLayer[]>(['sky']),
    allowDuringStorm: true,
    description: 'Gökyüzü Adası göletlerinde veya Gök Gürültülü Fırtınada yakalanan nadir altın koi. Gökyüzü Ziyafeti için gerekir.',
  }),
]);

const FISH_BY_ID = new Map<FishId, FishDefinition>();
for (const fish of FISH_DEFINITIONS) {
  FISH_BY_ID.set(fish.id, fish);
}

export function getFishById(id: FishId): FishDefinition | undefined {
  return FISH_BY_ID.get(id);
}

export function getAllFish(): readonly FishDefinition[] {
  return FISH_DEFINITIONS;
}
