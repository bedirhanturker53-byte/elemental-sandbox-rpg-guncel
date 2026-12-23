import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getRecipeById } from '../data/RecipeRegistry';
import { WorldData } from '../world/WorldData';
import {
  evaluateRecipeStatus,
  getMaxCraftableCount,
  getNearbyChestKeys,
  isStationRequirementMet,
  NEARBY_CHEST_RADIUS,
  scanNearbyStations,
  STATION_SCAN_RADIUS,
} from './craftingLogic';

test('scanNearbyStations detects stations within exact 5-block radius and ignores blocks at distance 6', () => {
  const world = new WorldData('small');
  const px = 16;
  const py = 16;

  // Inside 5-block radius (distance 5)
  world.setFg(px + 5, py, BLOCK_ID.WORKBENCH);
  world.setFg(px - 3, py + 4, BLOCK_ID.ANVIL); // sqrt(9+16) = 5

  // Outside 5-block radius (distance 6 and sqrt(37))
  world.setFg(px + 6, py, BLOCK_ID.LOOM);
  world.setFg(px + 4, py + 4, BLOCK_ID.ALCHEMY_TABLE); // sqrt(32) > 5

  const detected = scanNearbyStations(world, px, py, STATION_SCAN_RADIUS);
  assert.equal(detected.workbench, 1);
  assert.equal(detected.anvil, 1);
  assert.equal(detected.loom, undefined);
  assert.equal(detected.alchemy_table, undefined);
});

test('Furnace Lv1 vs Lv2 and alternativeStations (Elemental Forge) rules work accurately', () => {
  const world = new WorldData('small');
  const px = 16;
  const py = 16;

  const ironIngot = getRecipeById('recipe_iron_ingot');
  const fireIronIngot = getRecipeById('recipe_fire_iron_ingot');
  assert.ok(ironIngot);
  assert.ok(fireIronIngot);

  // Place Lv1 Furnace within range
  world.setFg(px + 2, py, BLOCK_ID.FURNACE);
  const lv1Stations = scanNearbyStations(world, px, py);
  assert.equal(lv1Stations.furnace, 1);
  assert.equal(isStationRequirementMet(ironIngot, lv1Stations), true);
  assert.equal(isStationRequirementMet(fireIronIngot, lv1Stations), false);

  // Add Lv2 Advanced Furnace within range -> highest level (2) wins
  world.setFg(px - 2, py, BLOCK_ID.ADVANCED_FURNACE);
  const lv2Stations = scanNearbyStations(world, px, py);
  assert.equal(lv2Stations.furnace, 2);
  assert.equal(isStationRequirementMet(fireIronIngot, lv2Stations), true);

  // Replace both furnaces with Elemental Forge Lv1 -> satisfies alternativeStations
  world.setFg(px + 2, py, BLOCK_ID.AIR);
  world.setFg(px - 2, py, BLOCK_ID.ELEMENTAL_FORGE);
  const forgeStations = scanNearbyStations(world, px, py);
  assert.equal(forgeStations.furnace, undefined);
  assert.equal(forgeStations.elemental_forge, 1);
  assert.equal(isStationRequirementMet(fireIronIngot, forgeStations), true);
  assert.equal(isStationRequirementMet(ironIngot, forgeStations), false);
});

test('evaluateRecipeStatus accurately produces all 4 statuses (locked, unavailable, learned, craftable)', () => {
  const ironSword = getRecipeById('recipe_iron_sword');
  assert.ok(ironSword);

  const emptyMats = new Map<string, number>();
  const richMats = new Map<string, number>([
    ['iron_ingot', 12],
    ['planks', 10],
  ]);

  // 1. Locked
  assert.equal(evaluateRecipeStatus(ironSword, false, { anvil: 1 }, richMats), 'locked');

  // 2. Unlocked but missing station -> unavailable
  assert.equal(evaluateRecipeStatus(ironSword, true, { workbench: 1 }, richMats), 'unavailable');

  // 3. Unlocked + station present, but insufficient materials -> learned
  assert.equal(evaluateRecipeStatus(ironSword, true, { anvil: 1 }, emptyMats), 'learned');

  // 4. Unlocked + station present + sufficient materials -> craftable
  assert.equal(evaluateRecipeStatus(ironSword, true, { anvil: 1 }, richMats), 'craftable');
  assert.equal(getMaxCraftableCount(ironSword, richMats), 2);
});

test('getNearbyChestKeys enforces exact 8-block radius boundary', () => {
  const chests = [
    { key: '24,16', x: 24, y: 16, tier: 1 as const, name: 'A', capacity: 24, slots: [] }, // dist 8 -> inside
    { key: '25,16', x: 25, y: 16, tier: 1 as const, name: 'B', capacity: 24, slots: [] }, // dist 9 -> outside
    { key: '10,10', x: 10, y: 10, tier: 1 as const, name: 'C', capacity: 24, slots: [] }, // dist sqrt(72) > 8 -> outside
    { key: '16,22', x: 16, y: 22, tier: 1 as const, name: 'D', capacity: 24, slots: [] }, // dist 6 -> inside
  ];

  const nearby = getNearbyChestKeys(chests, 16, 16, NEARBY_CHEST_RADIUS);
  assert.deepEqual(nearby, ['16,22', '24,16']);
});
