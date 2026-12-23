import { getBlockById } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  ChestData,
  InventorySlot,
  NearbyStationsMap,
  Rarity,
  RecipeData,
  RecipeStatus,
  StationRequirement,
  StationType,
} from '../data/types';
import type { WorldData } from '../world/WorldData';

export const STATION_SCAN_RADIUS = 5;
export const NEARBY_CHEST_RADIUS = 8;
export const MAX_TRACKED_RECIPES = 3;

/**
 * Scans foreground tiles within an exact Euclidean radius (default 5 blocks) around the player's
 * tile coordinate and returns the highest stationLevel detected for each StationType.
 */
export function scanNearbyStations(
  world: Pick<WorldData, 'width' | 'height' | 'getFg'>,
  centerTileX: number,
  centerTileY: number,
  radius: number = STATION_SCAN_RADIUS
): NearbyStationsMap {
  const safeRadius = Math.max(0, Math.floor(radius));
  const radiusSq = safeRadius * safeRadius;
  const cx = Math.floor(centerTileX);
  const cy = Math.floor(centerTileY);
  const minX = Math.max(0, cx - safeRadius);
  const maxX = Math.min(world.width - 1, cx + safeRadius);
  const minY = Math.max(0, cy - safeRadius);
  const maxY = Math.min(world.height - 1, cy + safeRadius);

  const detected: Partial<Record<StationType, number>> = {};

  for (let y = minY; y <= maxY; y += 1) {
    const dy = y - cy;
    const dySq = dy * dy;
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      if (dx * dx + dySq > radiusSq) {
        continue;
      }

      const fgId = world.getFg(x, y);
      if (fgId === 0) {
        continue;
      }

      const def = getBlockById(fgId);
      if (!def?.stationType) {
        continue;
      }

      const level = def.stationLevel ?? 1;
      const current = detected[def.stationType] ?? 0;
      if (level > current) {
        detected[def.stationType] = level;
      }
    }
  }

  return detected;
}

export function isSingleStationRequirementMet(
  requirement: StationRequirement,
  nearbyStations: NearbyStationsMap
): boolean {
  const activeLevel = nearbyStations[requirement.type] ?? 0;
  return activeLevel >= requirement.minLevel;
}

/**
 * Checks whether the player currently satisfies the station requirement of a recipe.
 * - requiredStation === null means hand-crafting (always available).
 * - Otherwise either requiredStation OR any entry in alternativeStations must be satisfied.
 */
export function isStationRequirementMet(
  recipe: RecipeData,
  nearbyStations: NearbyStationsMap
): boolean {
  if (recipe.requiredStation === null) {
    return true;
  }

  if (isSingleStationRequirementMet(recipe.requiredStation, nearbyStations)) {
    return true;
  }

  if (recipe.alternativeStations) {
    for (const alt of recipe.alternativeStations) {
      if (isSingleStationRequirementMet(alt, nearbyStations)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Counts available materials for a single RecipeIngredient, summing across
 * `acceptedItemIds` (e.g., WOOD_GROUP_ITEM_IDS) when present (v2.6.0).
 */
export function getIngredientAvailableCount(
  ingredient: RecipeData['ingredients'][number],
  materialCounts: ReadonlyMap<string, number>
): number {
  if (ingredient.acceptedItemIds && ingredient.acceptedItemIds.length > 0) {
    let total = 0;
    for (const id of ingredient.acceptedItemIds) {
      total += materialCounts.get(id) ?? 0;
    }
    return total;
  }
  return materialCounts.get(ingredient.itemId) ?? 0;
}

/**
 * Returns the maximum number of craft operations possible given the available material counts.
 */
export function getMaxCraftableCount(
  recipe: RecipeData,
  materialCounts: ReadonlyMap<string, number>
): number {
  if (recipe.ingredients.length === 0) {
    return 0;
  }

  let maxCrafts = Number.POSITIVE_INFINITY;
  for (const ing of recipe.ingredients) {
    if (ing.count <= 0) {
      continue;
    }
    const have = getIngredientAvailableCount(ing, materialCounts);
    const possible = Math.floor(have / ing.count);
    if (possible < maxCrafts) {
      maxCrafts = possible;
    }
  }

  return Number.isFinite(maxCrafts) ? Math.max(0, maxCrafts) : 0;
}

/**
 * Evaluates a recipe into one of the 4 canonical Phase 3.4 statuses:
 * - 'locked'      : Recipe has not been unlocked yet.
 * - 'unavailable' : Recipe is unlocked, but required station (or minLevel) is not in 5-block range.
 * - 'learned'     : Recipe is unlocked and station is satisfied, but ingredients are insufficient.
 * - 'craftable'   : Recipe is unlocked, station is satisfied, and all ingredients are available.
 */
export function evaluateRecipeStatus(
  recipe: RecipeData,
  isUnlocked: boolean,
  nearbyStations: NearbyStationsMap,
  materialCounts: ReadonlyMap<string, number>
): RecipeStatus {
  if (!isUnlocked) {
    return 'locked';
  }
  if (!isStationRequirementMet(recipe, nearbyStations)) {
    return 'unavailable';
  }
  const maxCraftable = getMaxCraftableCount(recipe, materialCounts);
  return maxCraftable >= 1 ? 'craftable' : 'learned';
}

/**
 * Returns keys of chests located within exact Euclidean distance <= radius (default 8 blocks),
 * sorted deterministically by key.
 */
export function getNearbyChestKeys(
  chests: readonly ChestData[],
  centerTileX: number,
  centerTileY: number,
  radius: number = NEARBY_CHEST_RADIUS
): string[] {
  const safeRadius = Math.max(0, Math.floor(radius));
  const radiusSq = safeRadius * safeRadius;
  const cx = Math.floor(centerTileX);
  const cy = Math.floor(centerTileY);

  const keys: string[] = [];
  for (const chest of chests) {
    const dx = chest.x - cx;
    const dy = chest.y - cy;
    if (dx * dx + dy * dy <= radiusSq) {
      keys.push(chest.key);
    }
  }
  keys.sort();
  return keys;
}

/**
 * Sums total counts per itemId across Hotbar, Main Inventory, and optional nearby chest slot arrays.
 */
export function countMaterialsAcrossSources(
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  nearbyChestSlots: ReadonlyArray<ReadonlyArray<InventorySlot | null>> = []
): Map<string, number> {
  const counts = new Map<string, number>();

  const accumulate = (slots: ReadonlyArray<InventorySlot | null>) => {
    for (const slot of slots) {
      if (!slot || slot.count <= 0) {
        continue;
      }
      counts.set(slot.itemId, (counts.get(slot.itemId) ?? 0) + slot.count);
    }
  };

  accumulate(hotbar);
  accumulate(main);
  for (const chestSlots of nearbyChestSlots) {
    accumulate(chestSlots);
  }

  return counts;
}

/**
 * Pure dry-run capacity check: verifies whether (itemId, count, rarity, upgradeLevel)
 * can fit completely into the given Hotbar + Main Inventory slots without losing any items.
 */
export function canFitItemInInventorySlots(
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  itemId: string,
  count: number,
  rarity?: Rarity,
  upgradeLevel: number = 0,
  purity?: InventorySlot['purity'],
  rolledRarity?: Rarity,
  extraTargetSlots: ReadonlyArray<ReadonlyArray<InventorySlot | null>> = []
): boolean {
  const def = getItemById(itemId);
  const required = Math.floor(count);
  if (!def || required <= 0) {
    return false;
  }

  const resolvedRarity: Rarity = rolledRarity ?? rarity ?? def.baseRarity;
  const normalizedPurity = purity === 'pure' || purity === 'flawless' ? purity : undefined;
  const stackLimit = Math.max(1, def.stackLimit);
  let remaining = required;

  const checkExisting = (slots: ReadonlyArray<InventorySlot | null>) => {
    for (const slot of slots) {
      if (remaining <= 0) {
        return;
      }
      if (
        slot &&
        slot.itemId === itemId &&
        slot.rarity === resolvedRarity &&
        slot.rolledRarity === rolledRarity &&
        slot.purity === normalizedPurity &&
        slot.upgradeLevel === upgradeLevel &&
        slot.enchantId === undefined &&
        (slot.socketedGems === undefined || slot.socketedGems.length === 0) &&
        slot.count < stackLimit
      ) {
        remaining -= Math.min(stackLimit - slot.count, remaining);
      }
    }
  };

  const checkEmpty = (slots: ReadonlyArray<InventorySlot | null>) => {
    for (const slot of slots) {
      if (remaining <= 0) {
        return;
      }
      if (slot === null) {
        remaining -= Math.min(stackLimit, remaining);
      }
    }
  };

  for (const extra of extraTargetSlots) {
    checkExisting(extra);
    checkEmpty(extra);
  }
  checkExisting(hotbar);
  checkExisting(main);
  checkEmpty(hotbar);
  checkEmpty(main);

  return remaining <= 0;
}

/**
 * Pure helper: formats a stable signature string for NearbyStationsMap to avoid redundant UI updates.
 */
export function serializeNearbyStationsKey(stations: NearbyStationsMap): string {
  const entries = Object.entries(stations).sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([k, v]) => `${k}:${v ?? 0}`).join('|');
}
