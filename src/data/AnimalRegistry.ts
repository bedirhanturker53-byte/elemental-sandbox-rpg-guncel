import type { AnimalDefinition, AnimalTypeId } from './types';

export const ANIMAL_DEFINITIONS: readonly AnimalDefinition[] = Object.freeze([
  Object.freeze({
    id: 'chicken',
    name: 'Tavuk',
    summonItemId: 'chicken_crate',
    productItemId: 'egg',
    productName: 'Yumurta',
    feedItemIds: Object.freeze(['wheat']),
    productionMinutes: 200,
    spriteKey: 'animal_chicken',
    moveSpeed: 28,
    description:
      'Buğday ile beslendiğinde düzenli olarak taze Yumurta üretir. Barınakta daha hızlı üretir.',
  }),
  Object.freeze({
    id: 'cow',
    name: 'İnek',
    summonItemId: 'cow_bell',
    productItemId: 'milk',
    productName: 'Süt',
    feedItemIds: Object.freeze(['wheat']),
    productionMinutes: 260,
    spriteKey: 'animal_cow',
    moveSpeed: 20,
    description:
      'Buğday ile beslendiğinde besleyici Süt üretir. Kapalı/çatılı alanda daha mutlu olur.',
  }),
  // v1.5.0 4 Fantasy Elemental Animals
  Object.freeze({
    id: 'fire_ram',
    name: 'Ateş Koçu',
    summonItemId: 'fire_ram_bell',
    productItemId: 'ember_wool',
    productName: 'Kor Yünü',
    feedItemIds: Object.freeze(['fire_pepper', 'wheat']),
    productionMinutes: 260,
    spriteKey: 'animal_fire_ram',
    moveSpeed: 28,
    preferredElement: 'fire',
    description:
      'Kor boynuzlu ateş hayvanı. Ateş Biberi veya Buğday ile beslenir; Ateş biyomunda +%30 daha hızlı Kor Yünü üretir.',
  }),
  Object.freeze({
    id: 'water_deer',
    name: 'Su Geyiği',
    summonItemId: 'water_deer_horn',
    productItemId: 'aqua_dew',
    productName: 'Su Çiyi',
    feedItemIds: Object.freeze(['healing_herb', 'wheat']),
    productionMinutes: 260,
    spriteKey: 'animal_water_deer',
    moveSpeed: 30,
    preferredElement: 'water',
    description:
      'Berrak mavi ışık saçan zarif su hayvanı. Şifalı Ot veya Buğday ile beslenir; Su kıyısında +%30 daha hızlı Su Çiyi üretir.',
  }),
  Object.freeze({
    id: 'cloud_goat',
    name: 'Bulut Keçisi',
    summonItemId: 'cloud_goat_flute',
    productItemId: 'cloud_fleece',
    productName: 'Bulut Yapağısı',
    feedItemIds: Object.freeze(['carrot', 'wheat']),
    productionMinutes: 260,
    spriteKey: 'animal_cloud_goat',
    moveSpeed: 32,
    preferredElement: 'air',
    description:
      'Tüy gibi hafif gökyüzü hayvanı. Havuç veya Buğday ile beslenir; Hava/Gökyüzü biyomunda +%30 daha hızlı Bulut Yapağısı üretir.',
  }),
  Object.freeze({
    id: 'crystal_beetle',
    name: 'Kristal Böceği',
    summonItemId: 'crystal_beetle_jar',
    productItemId: 'prism_dust',
    productName: 'Prizma Tozu',
    feedItemIds: Object.freeze(['carrot', 'stone']),
    productionMinutes: 280,
    spriteKey: 'animal_crystal_beetle',
    moveSpeed: 22,
    preferredElement: 'earth',
    description:
      'Prizma kabuklu yeraltı böceği. Havuç veya Taş ile beslenir; Toprak biyomunda +%30 daha hızlı Prizma Tozu üretir.',
  }),
]);

const ANIMAL_BY_ID = new Map<AnimalTypeId, AnimalDefinition>();
for (const animal of ANIMAL_DEFINITIONS) {
  ANIMAL_BY_ID.set(animal.id, animal);
}

export function getAnimalById(id: AnimalTypeId): AnimalDefinition | undefined {
  return ANIMAL_BY_ID.get(id);
}

export function getAllAnimals(): readonly AnimalDefinition[] {
  return ANIMAL_DEFINITIONS;
}
