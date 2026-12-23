import type { CropDefinition, CropId } from './types';

export const CROP_DEFINITIONS: readonly CropDefinition[] = Object.freeze([
  Object.freeze({
    id: 'wheat',
    name: 'Buğday',
    seedItemId: 'wheat_seed',
    harvestItemId: 'wheat',
    stages: 3,
    baseGrowMinutes: 180,
    regrows: false,
    baseYield: Object.freeze([2, 3] as const),
  }),
  Object.freeze({
    id: 'carrot',
    name: 'Havuç',
    seedItemId: 'carrot_seed',
    harvestItemId: 'carrot',
    stages: 3,
    baseGrowMinutes: 210,
    regrows: false,
    baseYield: Object.freeze([2, 3] as const),
  }),
  Object.freeze({
    id: 'medicinal_herb',
    name: 'Şifalı Ot',
    seedItemId: 'herb_seed',
    harvestItemId: 'healing_herb',
    stages: 3,
    baseGrowMinutes: 240,
    regrows: true,
    baseYield: Object.freeze([1, 2] as const),
  }),
  Object.freeze({
    id: 'fire_pepper',
    name: 'Ateş Biberi',
    seedItemId: 'fire_pepper_seed',
    harvestItemId: 'fire_pepper',
    stages: 3,
    baseGrowMinutes: 260,
    preferredElement: 'fire',
    regrows: false,
    baseYield: Object.freeze([1, 2] as const),
  }),
  Object.freeze({
    id: 'frost_berry',
    name: 'Ayaz Böğürtleni',
    seedItemId: 'frost_berry_seed',
    harvestItemId: 'frost_berry',
    stages: 3,
    baseGrowMinutes: 240,
    preferredElement: 'frost',
    regrows: true,
    baseYield: Object.freeze([2, 3] as const),
  }),
]);

const CROP_BY_ID = new Map<CropId, CropDefinition>();
const CROP_BY_SEED_ITEM_ID = new Map<string, CropDefinition>();

for (const crop of CROP_DEFINITIONS) {
  CROP_BY_ID.set(crop.id, crop);
  CROP_BY_SEED_ITEM_ID.set(crop.seedItemId, crop);
}

export function getAllCrops(): readonly CropDefinition[] {
  return CROP_DEFINITIONS;
}

export function getCropById(id: CropId): CropDefinition | undefined {
  return CROP_BY_ID.get(id);
}

export function getCropBySeedItemId(itemId: string): CropDefinition | undefined {
  return CROP_BY_SEED_ITEM_ID.get(itemId);
}
