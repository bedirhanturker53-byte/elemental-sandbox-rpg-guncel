import { getBossById } from '../data/BossRegistry';
import {
  COLLECTION_CATEGORY_ORDER,
  getAllCollectionEntries,
  getAllPlayerTitles,
  getCollectionEntriesByCategory,
  getCollectionEntryById,
  getPlayerTitleById,
  makeCollectionEntryId,
} from '../data/CollectionRegistry';
import { getCropById } from '../data/CropRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { getFishById } from '../data/FishRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  CollectionCategoryId,
  CollectionCategoryProgress,
  CollectionSaveData,
  CropId,
  FishId,
  PedestalDisplayEntry,
  PlayerTitleDef,
  Rarity,
} from '../data/types';

export interface CollectionStatsSummary {
  readonly totalDiscovered: number;
  readonly totalEntries: number;
  readonly overallPercent: number;
  readonly byCategory: readonly CollectionCategoryProgress[];
}

export interface PedestalPlaceResult {
  readonly ok: boolean;
  readonly pedestals: ReadonlyMap<string, PedestalDisplayEntry>;
  readonly placedEntry?: PedestalDisplayEntry;
  readonly reason?: 'invalid_item' | 'not_displayable' | 'already_occupied';
}

export interface PedestalTakeResult {
  readonly ok: boolean;
  readonly pedestals: ReadonlyMap<string, PedestalDisplayEntry>;
  readonly removedEntry?: PedestalDisplayEntry;
  readonly reason?: 'empty' | 'inventory_full';
}

export function makePedestalKey(x: number, y: number): string {
  return `${Math.floor(x)},${Math.floor(y)}`;
}

/**
 * Pure idempotent collection recorder. Only accepts valid registered CollectionRegistry entry IDs.
 */
export function recordCollectionEntry(
  discoveredIds: ReadonlySet<string>,
  entryId: string
): { readonly discoveredIds: Set<string>; readonly added: boolean } {
  const next = new Set(discoveredIds);
  if (!getCollectionEntryById(entryId) || next.has(entryId)) {
    return { discoveredIds: next, added: false };
  }
  next.add(entryId);
  return { discoveredIds: next, added: true };
}

/**
 * Computes overall and per-category collection counts and percentages across all 9 categories.
 */
export function computeCollectionStats(
  discoveredIds: ReadonlySet<string> | readonly string[]
): CollectionStatsSummary {
  const discoveredSet = discoveredIds instanceof Set ? discoveredIds : new Set(discoveredIds);
  const byCategory: CollectionCategoryProgress[] = [];

  let totalDiscovered = 0;
  let totalEntries = 0;

  for (const categoryId of COLLECTION_CATEGORY_ORDER) {
    const entries = getCollectionEntriesByCategory(categoryId);
    const catTotal = entries.length;
    let catDiscovered = 0;
    for (const entry of entries) {
      if (discoveredSet.has(entry.id)) {
        catDiscovered += 1;
      }
    }
    const percent = catTotal > 0 ? Math.round((catDiscovered / catTotal) * 100) : 0;
    byCategory.push({
      categoryId,
      discoveredCount: catDiscovered,
      totalCount: catTotal,
      percent,
    });
    totalDiscovered += catDiscovered;
    totalEntries += catTotal;
  }

  const overallPercent = totalEntries > 0 ? Math.round((totalDiscovered / totalEntries) * 100) : 0;

  return {
    totalDiscovered,
    totalEntries,
    overallPercent,
    byCategory,
  };
}

/**
 * Evaluates which cosmetic player titles are unlocked given the current discovered entry set.
 * Titles are strictly cosmetic and grant zero combat stat bonuses.
 */
export function getUnlockedTitles(
  discoveredIds: ReadonlySet<string> | readonly string[]
): readonly PlayerTitleDef[] {
  const discoveredSet = discoveredIds instanceof Set ? discoveredIds : new Set(discoveredIds);
  const stats = computeCollectionStats(discoveredSet);
  const catMap = new Map<CollectionCategoryId, CollectionCategoryProgress>();
  for (const progress of stats.byCategory) {
    catMap.set(progress.categoryId, progress);
  }

  const unlocked: PlayerTitleDef[] = [];
  for (const title of getAllPlayerTitles()) {
    if (title.ruleType === 'category_complete' && title.categoryId) {
      const cat = catMap.get(title.categoryId);
      if (cat && cat.totalCount > 0 && cat.discoveredCount >= cat.totalCount) {
        unlocked.push(title);
      }
    } else if (title.ruleType === 'specific_entries' && title.requiredEntryIds) {
      const allDone =
        title.requiredEntryIds.length > 0 &&
        title.requiredEntryIds.every((reqId) => discoveredSet.has(reqId));
      if (allDone) {
        unlocked.push(title);
      }
    } else if (
      title.ruleType === 'overall_percent' &&
      typeof title.requiredOverallPercent === 'number'
    ) {
      if (stats.overallPercent >= title.requiredOverallPercent) {
        unlocked.push(title);
      }
    }
  }

  return unlocked;
}

/**
 * Validates that an equipped title ID is still unlocked; returns null if invalid or locked.
 */
export function resolveActiveTitle(
  activeTitleId: string | null,
  discoveredIds: ReadonlySet<string> | readonly string[]
): PlayerTitleDef | null {
  if (!activeTitleId) {
    return null;
  }
  const title = getPlayerTitleById(activeTitleId);
  if (!title) {
    return null;
  }
  const unlocked = getUnlockedTitles(discoveredIds);
  return unlocked.some((t) => t.id === title.id) ? title : null;
}

/**
 * Determines whether an item can be placed on a Museum Display Pedestal.
 * Allows trophies, weapons, accessories, armor, banners, rare/epic/legendary/mythic treasures, fish & materials
 * while preventing nesting another display_pedestal inside itself.
 */
export function isDisplayableOnPedestal(itemId: string): boolean {
  if (!itemId || itemId === 'display_pedestal') {
    return false;
  }
  return getItemById(itemId) !== undefined;
}

/**
 * Pure pedestal placement helper. Fails cleanly if item is invalid or pedestal is already occupied.
 */
export function placeItemOnPedestal(
  pedestals: ReadonlyMap<string, PedestalDisplayEntry>,
  x: number,
  y: number,
  itemId: string,
  rarity?: Rarity
): PedestalPlaceResult {
  const item = getItemById(itemId);
  if (!item) {
    return { ok: false, pedestals: new Map(pedestals), reason: 'invalid_item' };
  }
  if (!isDisplayableOnPedestal(itemId)) {
    return { ok: false, pedestals: new Map(pedestals), reason: 'not_displayable' };
  }

  const key = makePedestalKey(x, y);
  if (pedestals.has(key)) {
    return { ok: false, pedestals: new Map(pedestals), reason: 'already_occupied' };
  }

  const next = new Map(pedestals);
  const entry: PedestalDisplayEntry = {
    x: Math.floor(x),
    y: Math.floor(y),
    itemId: item.id,
    rarity: rarity ?? item.baseRarity,
  };
  next.set(key, entry);
  return { ok: true, pedestals: next, placedEntry: entry };
}

/**
 * Pure pedestal retrieval helper. If canReceiveItem is false (inventory full), leaves item untouched so zero items are lost.
 */
export function takeItemFromPedestal(
  pedestals: ReadonlyMap<string, PedestalDisplayEntry>,
  x: number,
  y: number,
  canReceiveItem: boolean
): PedestalTakeResult {
  const key = makePedestalKey(x, y);
  const existing = pedestals.get(key);
  if (!existing) {
    return { ok: false, pedestals: new Map(pedestals), reason: 'empty' };
  }
  if (!canReceiveItem) {
    return { ok: false, pedestals: new Map(pedestals), reason: 'inventory_full' };
  }
  const next = new Map(pedestals);
  next.delete(key);
  return { ok: true, pedestals: next, removedEntry: existing };
}

/**
 * Removes a broken pedestal and returns its displayed item (if any) so the caller can drop BOTH item and pedestal.
 */
export function removePedestalAt(
  pedestals: ReadonlyMap<string, PedestalDisplayEntry>,
  x: number,
  y: number
): {
  readonly pedestals: ReadonlyMap<string, PedestalDisplayEntry>;
  readonly droppedDisplayItem: PedestalDisplayEntry | null;
} {
  const key = makePedestalKey(x, y);
  const existing = pedestals.get(key) ?? null;
  const next = new Map(pedestals);
  next.delete(key);
  return {
    pedestals: next,
    droppedDisplayItem: existing,
  };
}

/**
 * Normalizes potentially partial/legacy CollectionSaveData into validated entries.
 */
export function normalizeCollectionSaveData(
  raw?: Partial<CollectionSaveData> | null
): CollectionSaveData {
  const validDiscovered = new Set<string>();
  if (raw && Array.isArray(raw.discoveredIds)) {
    for (const id of raw.discoveredIds) {
      if (typeof id === 'string' && getCollectionEntryById(id)) {
        validDiscovered.add(id);
      }
    }
  }

  const validPedestals: PedestalDisplayEntry[] = [];
  const seenKeys = new Set<string>();
  if (raw && Array.isArray(raw.pedestals)) {
    for (const p of raw.pedestals) {
      if (
        p &&
        typeof p.x === 'number' &&
        Number.isFinite(p.x) &&
        typeof p.y === 'number' &&
        Number.isFinite(p.y) &&
        typeof p.itemId === 'string' &&
        isDisplayableOnPedestal(p.itemId)
      ) {
        const key = makePedestalKey(p.x, p.y);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const item = getItemById(p.itemId);
          validPedestals.push({
            x: Math.floor(p.x),
            y: Math.floor(p.y),
            itemId: p.itemId,
            rarity: p.rarity ?? item?.baseRarity ?? 'common',
          });
        }
      }
    }
  }

  const resolvedTitle = resolveActiveTitle(
    raw && typeof raw.activeTitleId === 'string' ? raw.activeTitleId : null,
    validDiscovered
  );

  // v3.2.0: Normalize enemy & boss kill counts + backwards-compatible backfill from legacy discoveredIds
  const normalizedKillCounts: Record<string, number> = {};
  if (raw && raw.enemyKillCounts && typeof raw.enemyKillCounts === 'object') {
    for (const [creatureId, rawCount] of Object.entries(raw.enemyKillCounts)) {
      if (
        typeof rawCount === 'number' &&
        Number.isFinite(rawCount) &&
        rawCount > 0 &&
        (getEnemyById(creatureId) || getBossById(creatureId))
      ) {
        normalizedKillCounts[creatureId] = Math.floor(rawCount);
      }
    }
  }

  // v3.2.0: Normalize discoveredItemIds + backfill from legacy collection entries & pedestals
  const validDiscoveredItems = new Set<string>();
  if (raw && Array.isArray(raw.discoveredItemIds)) {
    for (const itemId of raw.discoveredItemIds) {
      if (typeof itemId === 'string' && getItemById(itemId)) {
        validDiscoveredItems.add(itemId);
      }
    }
  }
  for (const pedestal of validPedestals) {
    if (getItemById(pedestal.itemId)) {
      validDiscoveredItems.add(pedestal.itemId);
    }
  }

  for (const entryId of validDiscovered) {
    const colonIdx = entryId.indexOf(':');
    if (colonIdx <= 0) {
      continue;
    }
    const prefix = entryId.slice(0, colonIdx);
    const sourceId = entryId.slice(colonIdx + 1);
    if (prefix === 'enemy' && getEnemyById(sourceId)) {
      if ((normalizedKillCounts[sourceId] ?? 0) < 1) {
        normalizedKillCounts[sourceId] = 1;
      }
    } else if (prefix === 'boss' && getBossById(sourceId)) {
      if ((normalizedKillCounts[sourceId] ?? 0) < 1) {
        normalizedKillCounts[sourceId] = 1;
      }
    } else if ((prefix === 'ore' || prefix === 'rare_item') && getItemById(sourceId)) {
      validDiscoveredItems.add(sourceId);
    } else if (prefix === 'fish') {
      const fish = getFishById(sourceId as FishId);
      if (fish && getItemById(fish.itemId)) {
        validDiscoveredItems.add(fish.itemId);
      }
    } else if (prefix === 'plant') {
      const crop = getCropById(sourceId as CropId);
      if (crop && getItemById(crop.harvestItemId)) {
        validDiscoveredItems.add(crop.harvestItemId);
      }
    }
  }

  return {
    discoveredIds: Array.from(validDiscovered).sort(),
    activeTitleId: resolvedTitle?.id ?? null,
    pedestals: validPedestals,
    enemyKillCounts: normalizedKillCounts,
    discoveredItemIds: Array.from(validDiscoveredItems).sort(),
  };
}

export function getSampleCollectionEntryIdsForDev(): readonly string[] {
  const all = getAllCollectionEntries();
  const sample: string[] = [];
  // Complete Biome (5) + Plant (4) + Fish (5) + Structure (5) + select ores/enemies/bosses/rare items
  for (const entry of all) {
    if (
      entry.category === 'biome' ||
      entry.category === 'plant' ||
      entry.category === 'fish' ||
      entry.category === 'structure'
    ) {
      sample.push(entry.id);
    }
  }
  sample.push(
    makeCollectionEntryId('ore', 'copper_ore'),
    makeCollectionEntryId('ore', 'iron_ore'),
    makeCollectionEntryId('ore', 'fire_crystal'),
    makeCollectionEntryId('enemy', 'forest_slime'),
    makeCollectionEntryId('enemy', 'wolf'),
    makeCollectionEntryId('boss', 'ancient_root_guardian'),
    makeCollectionEntryId('rare_item', 'echo_resonator'),
    makeCollectionEntryId('rare_item', 'echo_shard')
  );
  return sample;
}
