import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLLECTION_CATEGORY_ORDER,
  getAllCollectionEntries,
  getAllPlayerTitles,
  getCollectionEntriesByCategory,
  makeCollectionEntryId,
} from '../data/CollectionRegistry';
import type { PedestalDisplayEntry } from '../data/types';
import { ECHO_BOSS_IDS } from './bossLogic';
import {
  computeCollectionStats,
  getUnlockedTitles,
  isDisplayableOnPedestal,
  makePedestalKey,
  normalizeCollectionSaveData,
  placeItemOnPedestal,
  recordCollectionEntry,
  removePedestalAt,
  resolveActiveTitle,
  takeItemFromPedestal,
} from './collectionLogic';

test('CollectionRegistry exposes all 9 categories and 10 cosmetic-only player titles (including v1.6.1 Ayaz Fatihi and v1.8.1 Fırtına Fatihi)', () => {
  assert.equal(COLLECTION_CATEGORY_ORDER.length, 9);
  assert.deepEqual(
    [...COLLECTION_CATEGORY_ORDER],
    ['biome', 'ore', 'plant', 'fish', 'enemy', 'boss', 'recipe', 'rare_item', 'structure']
  );

  assert.equal(getCollectionEntriesByCategory('biome').length, 9);
  assert.equal(getCollectionEntriesByCategory('ore').length, 18);
  assert.equal(getCollectionEntriesByCategory('plant').length, 5);
  assert.equal(getCollectionEntriesByCategory('fish').length, 10);
  assert.equal(getCollectionEntriesByCategory('enemy').length, 65);
  assert.equal(getCollectionEntriesByCategory('boss').length, 15);
  assert.ok(getCollectionEntriesByCategory('recipe').length >= 10);
  assert.ok(getCollectionEntriesByCategory('rare_item').length >= 25);
  assert.equal(getCollectionEntriesByCategory('structure').length, 13);

  const titles = getAllPlayerTitles();
  assert.equal(titles.length, 10);
  assert.ok(titles.some((t) => t.id === 'title_frost_conqueror' && t.name === '❄️ Ayaz Fatihi'));
  assert.ok(titles.some((t) => t.id === 'title_storm_conqueror' && t.name === '⚡ Fırtına Fatihi'));
  assert.ok(titles.some((t) => t.id === 'title_echo_conqueror' && t.name === 'Yankı Fatihi'));
  assert.ok(titles.some((t) => t.id === 'title_ancient_collector' && t.name === 'Kadim Koleksiyoncu'));
});

test('recordCollectionEntry is idempotent, ignores unknown IDs, and computeCollectionStats calculates exact percentages', () => {
  const empty = new Set<string>();
  const emptyStats = computeCollectionStats(empty);
  assert.equal(emptyStats.totalDiscovered, 0);
  assert.equal(emptyStats.overallPercent, 0);
  assert.equal(emptyStats.totalEntries, getAllCollectionEntries().length);

  // Unknown entry ignored
  const invalidRes = recordCollectionEntry(empty, 'biome:nonexistent_biome');
  assert.equal(invalidRes.added, false);
  assert.equal(invalidRes.discoveredIds.size, 0);

  // Valid entry added once, duplicate is idempotent
  const entryId = makeCollectionEntryId('biome', 'starter_forest');
  const first = recordCollectionEntry(empty, entryId);
  assert.equal(first.added, true);
  assert.equal(first.discoveredIds.size, 1);

  const second = recordCollectionEntry(first.discoveredIds, entryId);
  assert.equal(second.added, false);
  assert.equal(second.discoveredIds.size, 1);

  // Complete all 9 biomes -> biome category hits 100%
  let current: ReadonlySet<string> = first.discoveredIds;
  for (const biome of getCollectionEntriesByCategory('biome')) {
    current = recordCollectionEntry(current, biome.id).discoveredIds;
  }
  const stats = computeCollectionStats(current);
  const biomeRow = stats.byCategory.find((row) => row.categoryId === 'biome');
  assert.equal(biomeRow?.discoveredCount, 9);
  assert.equal(biomeRow?.totalCount, 9);
  assert.equal(biomeRow?.percent, 100);
});

test('getUnlockedTitles and resolveActiveTitle enforce exact unlock rules for cosmetic titles', () => {
  // No discoveries -> zero unlocked titles, cannot equip locked title
  assert.equal(getUnlockedTitles([]).length, 0);
  assert.equal(resolveActiveTitle('title_echo_conqueror', []), null);

  // Defeating all 4 Ancient Echoes unlocks "Yankı Fatihi"
  const echoIds = ECHO_BOSS_IDS.map((id) => makeCollectionEntryId('boss', id));
  const echoUnlocked = getUnlockedTitles(echoIds);
  assert.ok(echoUnlocked.some((t) => t.id === 'title_echo_conqueror'));
  assert.equal(resolveActiveTitle('title_echo_conqueror', echoIds)?.name, 'Yankı Fatihi');
  assert.equal(resolveActiveTitle('title_explorer', echoIds), null);

  // Completing all 5 fish unlocks "Göl Hükümdarı"
  const fishIds = getCollectionEntriesByCategory('fish').map((e) => e.id);
  const fishUnlocked = getUnlockedTitles(fishIds);
  assert.ok(fishUnlocked.some((t) => t.id === 'title_lake_lord'));

  // Defeating Frost Lord unlocks "❄️ Ayaz Fatihi" cosmetic title
  const frostBossEntry = makeCollectionEntryId('boss', 'frost_lord');
  assert.ok(getUnlockedTitles([frostBossEntry]).some((t) => t.id === 'title_frost_conqueror'));
  assert.equal(resolveActiveTitle('title_frost_conqueror', [frostBossEntry])?.name, '❄️ Ayaz Fatihi');
  assert.equal(isDisplayableOnPedestal('frost_lord_trophy'), true);

  // Defeating Storm Titan unlocks "⚡ Fırtına Fatihi" cosmetic title
  const stormBossEntry = makeCollectionEntryId('boss', 'storm_titan');
  assert.ok(getUnlockedTitles([stormBossEntry]).some((t) => t.id === 'title_storm_conqueror'));
  assert.equal(resolveActiveTitle('title_storm_conqueror', [stormBossEntry])?.name, '⚡ Fırtına Fatihi');
  assert.equal(isDisplayableOnPedestal('storm_titan_trophy'), true);

  // Reaching >= 75% overall collection unlocks "Kadim Koleksiyoncu"
  const allEntries = getAllCollectionEntries();
  const targetCount = Math.ceil(allEntries.length * 0.76);
  const subset = allEntries.slice(0, targetCount).map((e) => e.id);
  const highUnlocked = getUnlockedTitles(subset);
  assert.ok(highUnlocked.some((t) => t.id === 'title_ancient_collector'));
});

test('Museum Display Pedestal helpers prevent nested pedestals, protect items on full inventory, and return displayed item on break', () => {
  assert.equal(isDisplayableOnPedestal('echo_fire_trophy'), true);
  assert.equal(isDisplayableOnPedestal('trophy_void_eye'), true);
  assert.equal(isDisplayableOnPedestal('trophy_crimson_pharaoh'), true);
  assert.equal(isDisplayableOnPedestal('blade_of_balance'), true);
  assert.equal(isDisplayableOnPedestal('display_pedestal'), false);
  assert.equal(isDisplayableOnPedestal('unknown_item_xyz'), false);

  const initial = new Map<string, PedestalDisplayEntry>();

  // Place Echo Fire Trophy on pedestal at (120, 45)
  const placed = placeItemOnPedestal(initial, 120, 45, 'echo_fire_trophy', 'mythic');
  assert.equal(placed.ok, true);
  assert.equal(placed.placedEntry?.itemId, 'echo_fire_trophy');
  assert.equal(placed.pedestals.size, 1);

  // Double placement rejected cleanly
  const dup = placeItemOnPedestal(placed.pedestals, 120, 45, 'blade_of_balance', 'mythic');
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'already_occupied');

  // Retrieve when inventory is FULL -> fails cleanly with ZERO item loss
  const blockedTake = takeItemFromPedestal(placed.pedestals, 120, 45, false);
  assert.equal(blockedTake.ok, false);
  assert.equal(blockedTake.reason, 'inventory_full');
  assert.equal(blockedTake.pedestals.get(makePedestalKey(120, 45))?.itemId, 'echo_fire_trophy');

  // Retrieve when inventory has space -> succeeds and empties pedestal
  const okTake = takeItemFromPedestal(placed.pedestals, 120, 45, true);
  assert.equal(okTake.ok, true);
  assert.equal(okTake.removedEntry?.itemId, 'echo_fire_trophy');
  assert.equal(okTake.pedestals.size, 0);

  // Place again and break pedestal -> removePedestalAt returns displayed item so BOTH item & pedestal can be dropped
  const placedAgain = placeItemOnPedestal(okTake.pedestals, 120, 45, 'echo_prism_amulet', 'mythic');
  assert.equal(placedAgain.ok, true);
  const broken = removePedestalAt(placedAgain.pedestals, 120, 45);
  assert.equal(broken.pedestals.size, 0);
  assert.equal(broken.droppedDisplayItem?.itemId, 'echo_prism_amulet');
  assert.equal(broken.droppedDisplayItem?.rarity, 'mythic');

  // normalizeCollectionSaveData filters invalid entries and locked titles
  const normalized = normalizeCollectionSaveData({
    discoveredIds: [makeCollectionEntryId('biome', 'starter_forest'), 'biome:invalid'],
    activeTitleId: 'title_echo_conqueror',
    pedestals: [
      { x: 10.9, y: 20.1, itemId: 'echo_fire_trophy', rarity: 'mythic' },
      { x: 10, y: 20, itemId: 'blade_of_balance', rarity: 'mythic' }, // duplicate tile ignored
      { x: 11, y: 20, itemId: 'display_pedestal', rarity: 'uncommon' }, // non-displayable ignored
    ],
  });
  assert.deepEqual(normalized.discoveredIds, [makeCollectionEntryId('biome', 'starter_forest')]);
  assert.equal(normalized.activeTitleId, null);
  assert.equal(normalized.pedestals.length, 1);
  assert.equal(normalized.pedestals[0]?.itemId, 'echo_fire_trophy');
});

test('v3.7.0 CollectionSystem.unlockAllCodexForDev unlocks 100% of items, collection entries, enemies (>=5 kills), and bosses (>=1 kill)', async () => {
  const { CollectionSystem } = await import('./CollectionSystem');
  const { getAllItems } = await import('../data/ItemRegistry');
  const { getAllEnemies } = await import('../data/EnemyRegistry');
  const { getAllBosses } = await import('../data/BossRegistry');
  const { TypedEventBus } = await import('../core/EventBus');

  const system = new CollectionSystem(new TypedEventBus());
  const summary = system.unlockAllCodexForDev();

  assert.equal(summary.entriesCount, getAllCollectionEntries().length);
  assert.equal(summary.itemsCount, getAllItems().length);
  assert.equal(summary.enemiesCount, getAllEnemies().length);
  assert.equal(summary.bossesCount, getAllBosses().length);

  const snapshot = system.getSnapshot();
  assert.equal(snapshot.overallPercent, 100);
  assert.equal(snapshot.discoveredItemIds.length, getAllItems().length);

  for (const enemy of getAllEnemies()) {
    assert.ok(
      (snapshot.enemyKillCounts[enemy.id] ?? 0) >= 5,
      `Expected Bestiary Tier 2 kills (>=5) for ${enemy.id}`
    );
  }
  for (const boss of getAllBosses()) {
    assert.ok(
      (snapshot.enemyKillCounts[boss.id] ?? 0) >= 1,
      `Expected Bestiary Tier 2 kills (>=1) for boss ${boss.id}`
    );
  }
});

