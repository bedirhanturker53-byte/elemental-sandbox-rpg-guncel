import { BLOCK_ID } from '../data/BlockRegistry';
import { FISH_DEFINITIONS, getFishById } from '../data/FishRegistry';
import type {
  BiomeId,
  FishDefinition,
  MaterialPurity,
  Rarity,
  WeatherType,
  WorldEventId,
  WorldLayer,
} from '../data/types';
import type { WorldData } from '../world/WorldData';
import { getWeatherFishingRareBonus } from './weatherLogic';

export const MIN_FISHING_WATER_POOL_TILES = 6;
export const FISHING_CAST_RANGE_TILES = 9;
export const FISHING_CANCEL_DISTANCE_TILES = 12;
export const FISHING_BITE_WINDOW_MS = 2400;
export const FISHING_CATCH_XP = 20;

/**
 * Normalizes both legacy rod powers (1, 2) and v3.9.0 percentage powers (20, 40, 65)
 * onto a unified 0..100 scale (`1 -> 20`, `2 -> 40`).
 */
export function normalizeFishingRodPower(rodPower: number): number {
  if (!Number.isFinite(rodPower) || rodPower <= 0) {
    return 20;
  }
  if (rodPower <= 1) {
    return 20;
  }
  if (rodPower <= 2) {
    return 40;
  }
  return Math.max(10, Math.min(100, Math.round(rodPower)));
}

export interface WaterPoolScanResult {
  readonly valid: boolean;
  readonly poolSize: number;
  readonly isWaterTile: boolean;
}

/**
 * Flood-fills contiguous BLOCK_ID.WATER tiles from (startTileX, startTileY) using 4-directional BFS.
 */
export function scanWaterPool(
  world: WorldData,
  startTileX: number,
  startTileY: number,
  maxScan: number = 120
): WaterPoolScanResult {
  if (!world.inBounds(startTileX, startTileY)) {
    return { valid: false, poolSize: 0, isWaterTile: false };
  }

  if (world.getFg(startTileX, startTileY) !== BLOCK_ID.WATER) {
    return { valid: false, poolSize: 0, isWaterTile: false };
  }

  const limit = Math.max(MIN_FISHING_WATER_POOL_TILES, Math.floor(maxScan));
  const width = world.width;
  const visited = new Set<number>();
  const queueX: number[] = [startTileX];
  const queueY: number[] = [startTileY];
  visited.add(startTileY * width + startTileX);

  let head = 0;
  let count = 0;

  while (head < queueX.length && count < limit) {
    const cx = queueX[head];
    const cy = queueY[head];
    head += 1;
    count += 1;

    const neighbors: readonly (readonly [number, number])[] = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];

    for (const [nx, ny] of neighbors) {
      if (!world.inBounds(nx, ny)) {
        continue;
      }
      const key = ny * width + nx;
      if (visited.has(key)) {
        continue;
      }
      if (world.getFg(nx, ny) !== BLOCK_ID.WATER) {
        continue;
      }
      visited.add(key);
      queueX.push(nx);
      queueY.push(ny);
    }
  }

  return {
    valid: count >= MIN_FISHING_WATER_POOL_TILES,
    poolSize: count,
    isWaterTile: true,
  };
}

export function getFishingWaitDurationMs(
  rodPower: number,
  usingBait: boolean,
  fishingMasteryLevel: number,
  randomFn: () => number = Math.random,
  waitSpeedBonusRatio: number = 0
): number {
  const normalizedPower = normalizeFishingRodPower(rodPower);
  const baseMs = 2500 + Math.max(0, Math.min(1, randomFn())) * 3500;
  const rodMult =
    normalizedPower >= 60 ? 0.68 : normalizedPower >= 35 ? 0.8 : 1.0;
  const baitMult = usingBait ? 0.76 : 1.0;
  const safeLevel = Math.max(1, Math.floor(fishingMasteryLevel));
  const masteryMult = Math.max(0.65, 1 - (safeLevel - 1) * 0.04);
  const speedMult = waitSpeedBonusRatio > 0 ? 1 / (1 + Math.min(1.0, waitSpeedBonusRatio)) : 1.0;
  return Math.max(
    900,
    Math.min(6000, Math.round(baseMs * rodMult * baitMult * masteryMult * speedMult))
  );
}

export function getFishingTreasureChance(
  rodPower: number,
  usingBait: boolean,
  poolSize: number,
  fishingMasteryLevel: number,
  weatherType: WeatherType = 'clear',
  fishingLuckBonus: number = 0
): number {
  const normalizedPower = normalizeFishingRodPower(rodPower);
  const safeLevel = Math.max(1, Math.floor(fishingMasteryLevel));
  const rodBonus = normalizedPower >= 60 ? 0.06 : normalizedPower >= 35 ? 0.03 : 0;
  const baseChance =
    0.15 +
    rodBonus +
    (usingBait ? 0.04 : 0) +
    (poolSize >= 20 ? 0.02 : 0) +
    Math.min(0.08, (safeLevel - 1) * 0.01);
  const weatherMult = 1 + getWeatherFishingRareBonus(weatherType) + Math.max(0, fishingLuckBonus);
  const maxCap = weatherMult > 1 ? 0.42 : 0.3;
  return Math.min(maxCap, Math.round(baseChance * weatherMult * 1000) / 1000);
}

export interface FishingCatchContext {
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly isNight: boolean;
  readonly activeWorldEventId: WorldEventId | null;
  readonly weatherType?: WeatherType;
  readonly rodPower: number;
  readonly usingBait: boolean;
  readonly poolSize: number;
  readonly fishingMasteryLevel: number;
  readonly fishingLuckBonus?: number;
}

export type FishingCatchResult =
  | {
      readonly kind: 'fish';
      readonly fish: FishDefinition;
      readonly itemId: string;
      readonly count: number;
      readonly rarity: Rarity;
      readonly name: string;
    }
  | {
      readonly kind: 'treasure';
      readonly itemId: string | null;
      readonly count: number;
      readonly rarity: Rarity;
      readonly copperAmount: number;
      readonly name: string;
    };

export function getEligibleFish(context: FishingCatchContext): FishDefinition[] {
  const normalizedPower = normalizeFishingRodPower(context.rodPower);
  const isStorm =
    context.weatherType === 'storm' || context.activeWorldEventId === 'elemental_storm';
  const eligible: FishDefinition[] = [];

  for (const fish of FISH_DEFINITIONS) {
    const requiredPower = normalizeFishingRodPower(fish.minRodPower);
    if (requiredPower > normalizedPower) {
      continue;
    }
    if (fish.timeCondition === 'night' && !context.isNight) {
      continue;
    }
    if (fish.timeCondition === 'day' && context.isNight) {
      continue;
    }
    const stormOverride = Boolean(fish.allowDuringStorm && isStorm);
    if (!stormOverride) {
      if (fish.allowedBiomes && !fish.allowedBiomes.includes(context.biomeId)) {
        continue;
      }
      if (fish.allowedLayers && !fish.allowedLayers.includes(context.layer)) {
        continue;
      }
    }
    eligible.push(fish);
  }

  if (eligible.length === 0) {
    const fallback = getFishById('river_trout') ?? FISH_DEFINITIONS[0];
    if (fallback) {
      eligible.push(fallback);
    }
  }
  return eligible;
}

function getEffectiveFishWeight(fish: FishDefinition, context: FishingCatchContext): number {
  let weight = fish.weight;
  const normalizedPower = normalizeFishingRodPower(context.rodPower);
  const isRareOrBetter = fish.rarity === 'rare' || fish.rarity === 'epic';

  if (isRareOrBetter) {
    if (context.usingBait) {
      weight *= 1.45;
    }
    if (normalizedPower >= 60) {
      weight *= 1.6;
    } else if (normalizedPower >= 35) {
      weight *= 1.35;
    }
    if (context.poolSize >= 20) {
      weight *= 1.2;
    }
    if (context.activeWorldEventId === 'elemental_storm') {
      weight *= 1.15;
    }
    const weatherRareBonus = getWeatherFishingRareBonus(context.weatherType ?? 'clear');
    const totalLuckBonus = weatherRareBonus + Math.max(0, context.fishingLuckBonus ?? 0);
    if (totalLuckBonus > 0) {
      weight *= 1 + totalLuckBonus;
    }
    const safeLevel = Math.max(1, Math.floor(context.fishingMasteryLevel));
    weight *= 1 + (safeLevel - 1) * 0.06;
  }

  if (fish.allowedBiomes && fish.allowedBiomes.includes(context.biomeId)) {
    weight *= 1.35;
  }
  if (fish.allowedLayers && fish.allowedLayers.includes(context.layer) && context.layer !== 'surface') {
    weight *= 1.3;
  }

  return Math.max(1, weight);
}

interface TreasureEntry {
  readonly weight: number;
  readonly itemId: string | null;
  readonly count: number;
  readonly rarity: Rarity;
  readonly copperMin?: number;
  readonly copperMax?: number;
  readonly name: string;
}

export const FISHING_TREASURE_TABLE: readonly TreasureEntry[] = Object.freeze([
  // v3.9.0 Fishing Loot Crates
  Object.freeze({
    weight: 28,
    itemId: 'crate_wood',
    count: 1,
    rarity: 'uncommon',
    name: 'Ahşap Ganimet Kasası',
  }),
  Object.freeze({
    weight: 10,
    itemId: 'crate_golden',
    count: 1,
    rarity: 'rare',
    name: 'Altın Ganimet Kasası',
  }),
  Object.freeze({
    weight: 26,
    itemId: null,
    count: 0,
    rarity: 'uncommon',
    copperMin: 35,
    copperMax: 90,
    name: 'Batık Para Kesesi',
  }),
  Object.freeze({
    weight: 16,
    itemId: 'water_silver_ore',
    count: 2,
    rarity: 'rare',
    name: 'Su Gümüşü Cevheri',
  }),
  Object.freeze({
    weight: 12,
    itemId: 'coral_crystal',
    count: 2,
    rarity: 'rare',
    name: 'Mercan Kristali',
  }),
  Object.freeze({
    weight: 12,
    itemId: 'health_potion',
    count: 2,
    rarity: 'common',
    name: 'Can İksiri Şişesi',
  }),
  Object.freeze({
    weight: 6,
    itemId: 'dungeon_key',
    count: 1,
    rarity: 'rare',
    name: 'Paslı Zindan Anahtarı',
  }),
  Object.freeze({
    weight: 4,
    itemId: 'wind_trinket',
    count: 1,
    rarity: 'rare',
    name: 'Kayıp Rüzgâr Tılsımı',
  }),
  // v2.7.0 Fishing Treasure Accessories
  Object.freeze({
    weight: 4,
    itemId: 'wind_boots',
    count: 1,
    rarity: 'rare',
    name: 'Rüzgâr Çizmeleri',
  }),
  Object.freeze({
    weight: 4,
    itemId: 'cloud_bottle',
    count: 1,
    rarity: 'rare',
    name: 'Bulut Şişesi',
  }),
  Object.freeze({
    weight: 4,
    itemId: 'regen_band',
    count: 1,
    rarity: 'rare',
    name: 'Yaşam Yüzüğü',
  }),
  Object.freeze({
    weight: 4,
    itemId: 'mana_band',
    count: 1,
    rarity: 'rare',
    name: 'Yıldız Yüzüğü',
  }),
  Object.freeze({
    weight: 4,
    itemId: 'magnet_charm',
    count: 1,
    rarity: 'uncommon',
    name: 'Hazine Mıknatısı',
  }),
]);

export interface CrateLootItem {
  readonly itemId: string;
  readonly count: number;
  readonly purity?: MaterialPurity;
}

export interface OpenedCrateResult {
  readonly crateId: 'crate_wood' | 'crate_golden';
  readonly copper: number;
  readonly items: readonly CrateLootItem[];
}

const WOOD_CRATE_INGOTS = ['copper_ingot', 'iron_ingot'] as const;
const GOLDEN_CRATE_INGOTS = ['gold_ingot', 'iron_ingot', 'sky_bar'] as const;
const GOLDEN_CRATE_GEMS = [
  'fire_ruby',
  'water_sapphire',
  'earth_emerald',
  'air_topaz',
  'frost_diamond',
  'lightning_citrine',
] as const;

export function isFishingCrateItemId(itemId: string): itemId is 'crate_wood' | 'crate_golden' {
  return itemId === 'crate_wood' || itemId === 'crate_golden';
}

/**
 * Pure deterministic/RNG fishing loot crate opener (v3.9.0):
 * - `crate_wood`: copper + healing/mana potions + copper/iron ingots
 * - `crate_golden`: high copper + Pure/Flawless ingots + rare cut elemental gem
 */
export function openFishingCrate(
  crateId: 'crate_wood' | 'crate_golden',
  randomFn: () => number = Math.random
): OpenedCrateResult {
  const clamp01 = (v: number): number => Math.max(0, Math.min(0.999999, v));
  const pickInt = (min: number, max: number): number =>
    min + Math.floor(clamp01(randomFn()) * (max - min + 1));

  if (crateId === 'crate_wood') {
    const copper = pickInt(55, 120);
    const ingotId = WOOD_CRATE_INGOTS[pickInt(0, WOOD_CRATE_INGOTS.length - 1)];
    const ingotCount = pickInt(3, 6);
    const potionId = clamp01(randomFn()) < 0.6 ? 'health_potion' : 'mana_potion';
    const potionCount = pickInt(2, 3);
    const bonusBait = clamp01(randomFn()) < 0.55;
    const items: CrateLootItem[] = [
      { itemId: ingotId, count: ingotCount },
      { itemId: potionId, count: potionCount },
    ];
    if (bonusBait) {
      items.push({ itemId: 'fishing_bait', count: pickInt(2, 4) });
    }
    return { crateId, copper, items };
  }

  // crate_golden
  const copper = pickInt(185, 360);
  const ingotId = GOLDEN_CRATE_INGOTS[pickInt(0, GOLDEN_CRATE_INGOTS.length - 1)];
  const ingotCount = pickInt(3, 6);
  const purity: MaterialPurity = clamp01(randomFn()) < 0.35 ? 'flawless' : 'pure';
  const gemId = GOLDEN_CRATE_GEMS[pickInt(0, GOLDEN_CRATE_GEMS.length - 1)];
  const gemPurity: MaterialPurity = clamp01(randomFn()) < 0.45 ? 'flawless' : 'pure';
  const items: CrateLootItem[] = [
    { itemId: ingotId, count: ingotCount, purity },
    { itemId: gemId, count: pickInt(1, 2), purity: gemPurity },
    { itemId: 'elixir_of_renewal', count: pickInt(1, 2) },
  ];
  return { crateId, copper, items };
}

export function rollFishingCatch(
  context: FishingCatchContext,
  randomFn: () => number = Math.random
): FishingCatchResult {
  const treasureChance = getFishingTreasureChance(
    context.rodPower,
    context.usingBait,
    context.poolSize,
    context.fishingMasteryLevel,
    context.weatherType ?? 'clear',
    context.fishingLuckBonus ?? 0
  );

  if (randomFn() < treasureChance) {
    const normalizedPower = normalizeFishingRodPower(context.rodPower);
    const weatherRareBonus = getWeatherFishingRareBonus(context.weatherType ?? 'clear');
    const weightedEntries = FISHING_TREASURE_TABLE.map((entry) => {
      let w = entry.weight;
      if (entry.itemId === 'crate_golden') {
        if (normalizedPower >= 60) w *= 1.65;
        else if (normalizedPower >= 35) w *= 1.25;
        if (weatherRareBonus > 0) w *= 1 + weatherRareBonus;
      } else if (entry.itemId === 'crate_wood' && weatherRareBonus > 0) {
        w *= 1 + weatherRareBonus;
      }
      return { entry, weight: w };
    });

    let totalWeight = 0;
    for (const item of weightedEntries) {
      totalWeight += item.weight;
    }
    let roll = Math.max(0, Math.min(0.999999, randomFn())) * totalWeight;
    let picked = weightedEntries[0].entry;
    for (const item of weightedEntries) {
      roll -= item.weight;
      if (roll <= 0) {
        picked = item.entry;
        break;
      }
    }

    const copperAmount =
      picked.copperMin !== undefined && picked.copperMax !== undefined
        ? picked.copperMin + Math.floor(randomFn() * (picked.copperMax - picked.copperMin + 1))
        : 0;

    return {
      kind: 'treasure',
      itemId: picked.itemId,
      count: picked.count,
      rarity: picked.rarity,
      copperAmount,
      name: picked.name,
    };
  }

  const eligible = getEligibleFish(context);
  const weights = eligible.map((fish) => getEffectiveFishWeight(fish, context));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let roll = Math.max(0, Math.min(0.999999, randomFn())) * totalWeight;
  let chosen = eligible[0];
  for (let i = 0; i < eligible.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) {
      chosen = eligible[i];
      break;
    }
  }

  return {
    kind: 'fish',
    fish: chosen,
    itemId: chosen.itemId,
    count: 1,
    rarity: chosen.rarity,
    name: chosen.name,
  };
}
