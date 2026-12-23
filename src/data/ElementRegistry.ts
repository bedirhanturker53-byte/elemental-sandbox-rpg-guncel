import type {
  BiomeDefinition,
  BiomeId,
  ElementDefinition,
  ElementId,
} from './types';

const FIRE_ELEMENT: ElementDefinition = Object.freeze({
  id: 'fire',
  name: 'Ateş',
  colorHex: '#e85d2a',
  accentHex: '#ffb347',
  description: 'Yüksek ısı, ışık yayılımı ve volkanik enerji.',
});

const WATER_ELEMENT: ElementDefinition = Object.freeze({
  id: 'water',
  name: 'Su',
  colorHex: '#2f80c9',
  accentHex: '#7ad7f0',
  description: 'Akışkan denge, derin havzalar ve soğutma gücü.',
});

const EARTH_ELEMENT: ElementDefinition = Object.freeze({
  id: 'earth',
  name: 'Toprak',
  colorHex: '#5a8f49',
  accentHex: '#b88652',
  description: 'Sağlam kayaç katmanları, maden damarları ve dayanıklılık.',
});

const AIR_ELEMENT: ElementDefinition = Object.freeze({
  id: 'air',
  name: 'Hava',
  colorHex: '#7aa7d6',
  accentHex: '#e2f1ff',
  description: 'Yüksek gökyüzü adaları, rüzgar ve hareket hızı.',
});

const FROST_ELEMENT: ElementDefinition = Object.freeze({
  id: 'frost',
  name: 'Buz',
  colorHex: '#38bdf8',
  accentHex: '#bae6fd',
  description: 'Kutupların dondurucu kristali, yavaşlatma ve termal şok reaksiyonları.',
});

const LIGHTNING_ELEMENT: ElementDefinition = Object.freeze({
  id: 'lightning',
  name: 'Yıldırım',
  colorHex: '#facc15',
  accentHex: '#67e8f9',
  description: 'Yüksek voltajlı fırtına, zincirleme şimşek ve aşırı yüklenme reaksiyonları.',
});

export const ELEMENT_DEFINITIONS: readonly ElementDefinition[] = Object.freeze([
  FIRE_ELEMENT,
  WATER_ELEMENT,
  EARTH_ELEMENT,
  AIR_ELEMENT,
  FROST_ELEMENT,
  LIGHTNING_ELEMENT,
]);

const ELEMENT_BY_ID: ReadonlyMap<string, ElementDefinition> = new Map<
  string,
  ElementDefinition
>(ELEMENT_DEFINITIONS.map((element) => [element.id, element]));

export function getElementById(id: ElementId): ElementDefinition | undefined {
  return ELEMENT_BY_ID.get(id);
}

export function getAllElements(): readonly ElementDefinition[] {
  return ELEMENT_DEFINITIONS;
}

export const BIOME_NUMERIC_ID = Object.freeze({
  STARTER_FOREST: 0,
  FIRE_VOLCANIC: 1,
  WATER_COAST: 2,
  EARTH_HIGHLANDS: 3,
  AIR_SKY: 4,
  FROST_GLACIER: 5,
  STORM_PEAKS: 6,
  VOID_RIFT: 7,
  CRIMSON_RUINS: 8,
} as const);

export type BiomeNumericId = (typeof BIOME_NUMERIC_ID)[keyof typeof BIOME_NUMERIC_ID];

export const BIOME_DEFINITIONS: readonly BiomeDefinition[] = Object.freeze([
  Object.freeze({
    id: 'starter_forest',
    numericId: BIOME_NUMERIC_ID.STARTER_FOREST,
    name: 'Başlangıç Ormanı',
    dominantElement: 'earth',
    colorHex: '#4ea84b',
    accentHex: '#88d463',
    description: 'Merkez güvenli başlangıç ormanı ve dengeli toprak katmanı.',
  }),
  Object.freeze({
    id: 'fire_volcanic',
    numericId: BIOME_NUMERIC_ID.FIRE_VOLCANIC,
    name: 'Volkanik Bölge',
    dominantElement: 'fire',
    colorHex: '#d95826',
    accentHex: '#ff9642',
    description: 'Volkanik kayalar, ateş demiri damarları ve ışıldayan ateş kristalleri.',
  }),
  Object.freeze({
    id: 'water_coast',
    numericId: BIOME_NUMERIC_ID.WATER_COAST,
    name: 'Deniz Kıyısı',
    dominantElement: 'water',
    colorHex: '#2f80c9',
    accentHex: '#63e0d2',
    description: 'Kumsal kıyılar, su altı mağaraları ve parlayan mercan kristalleri.',
  }),
  Object.freeze({
    id: 'earth_highlands',
    numericId: BIOME_NUMERIC_ID.EARTH_HIGHLANDS,
    name: 'Kadim Dağlar',
    dominantElement: 'earth',
    colorHex: '#6d8a55',
    accentHex: '#b3a384',
    description: 'Yüksek kayalık zirveler, yosunlu taşlar ve kadim toprak cevherleri.',
  }),
  Object.freeze({
    id: 'air_sky',
    numericId: BIOME_NUMERIC_ID.AIR_SKY,
    name: 'Gökyüzü Adaları',
    dominantElement: 'air',
    colorHex: '#7aa7d6',
    accentHex: '#d4f1ff',
    description: 'Bulutlar üzerinde süzülen yüksek adalar ve gökyüzü kristalleri.',
  }),
  Object.freeze({
    id: 'frost_glacier',
    numericId: BIOME_NUMERIC_ID.FROST_GLACIER,
    name: 'Buzul Vadisi',
    dominantElement: 'frost',
    colorHex: '#38bdf8',
    accentHex: '#bae6fd',
    description: 'Kar örtüsü, kaygan buzullar, ayaz demiri damarları ve parlayan buz kristalleri.',
  }),
  Object.freeze({
    id: 'storm_peaks',
    numericId: BIOME_NUMERIC_ID.STORM_PEAKS,
    name: 'Fırtına Zirveleri',
    dominantElement: 'lightning',
    colorHex: '#312e81',
    accentHex: '#facc15',
    description: 'Yüksek fırtına adaları, bakır bobinler, gök gürültüsü cevheri ve Fırtına Kulesi.',
  }),
  Object.freeze({
    id: 'void_rift',
    numericId: BIOME_NUMERIC_ID.VOID_RIFT,
    name: 'Astral Hiçlik Yarığı',
    dominantElement: 'lightning',
    colorHex: '#6d28d9',
    accentHex: '#c084fc',
    description:
      'Batı sınırının ötesindeki mor-obsidyen astral yarık, ışıldayan kristaller ve Hiçlik Cevheri damarları.',
  }),
  Object.freeze({
    id: 'crimson_ruins',
    numericId: BIOME_NUMERIC_ID.CRIMSON_RUINS,
    name: 'Kızıl Güneş Harabeleri',
    dominantElement: 'fire',
    colorHex: '#b91c1c',
    accentHex: '#fbbf24',
    description:
      'Doğu sınırının ötesindeki kızıl kumtaşı çölü, kadim güneş sütunları ve Güneş Altını damarları.',
  }),
]);

const BIOME_BY_ID: ReadonlyMap<BiomeId, BiomeDefinition> = new Map<BiomeId, BiomeDefinition>(
  BIOME_DEFINITIONS.map((biome) => [biome.id, biome])
);

const BIOME_BY_NUMERIC: readonly (BiomeDefinition | undefined)[] = (() => {
  const maxId = BIOME_DEFINITIONS.reduce((m, b) => Math.max(m, b.numericId), 0);
  const arr = new Array<BiomeDefinition | undefined>(maxId + 1).fill(undefined);
  for (const biome of BIOME_DEFINITIONS) {
    arr[biome.numericId] = biome;
  }
  return Object.freeze(arr);
})();

export function getBiomeById(id: BiomeId): BiomeDefinition {
  return BIOME_BY_ID.get(id) ?? BIOME_DEFINITIONS[0];
}

export function getBiomeByNumericId(numericId: number): BiomeDefinition {
  const idx = numericId & 0x0f;
  return BIOME_BY_NUMERIC[idx] ?? BIOME_DEFINITIONS[0];
}

export function getAllBiomes(): readonly BiomeDefinition[] {
  return BIOME_DEFINITIONS;
}
