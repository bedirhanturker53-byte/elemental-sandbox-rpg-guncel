import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { BLOCK_ID } from '../data/BlockRegistry';
import { WorldData } from '../world/WorldData';
import {
  BIOME_DISCOVERY_XP,
  canFastTravel,
  computeCompassInfo,
  computeExploredPercent,
  decodeFogMap,
  encodeFogMap,
  findWaystoneLandingTile,
  MAP_PIN_CATEGORIES,
  resetAllFog,
  revealAllFog,
  revealFogCircle,
} from './explorationLogic';
import { ExplorationSystem } from './ExplorationSystem';

test('revealFogCircle reveals circular region, clamps boundaries, and is idempotent on repeat', () => {
  const world = new WorldData('small');
  assert.equal(computeExploredPercent(world), 0);

  const first = revealFogCircle(world, 50, 30, 8);
  assert.ok(first > 180 && first < 230, `Expected ~pi*8^2 tiles revealed, got ${first}`);
  assert.equal(world.isFogRevealed(50, 30), true);
  assert.equal(world.isFogRevealed(50 + 8, 30), true);
  assert.equal(world.isFogRevealed(50 + 9, 30), false);
  assert.equal(world.isFogRevealed(0, 0), false);

  // Calling again at the exact same tile reveals 0 additional tiles
  const second = revealFogCircle(world, 50, 30, 8);
  assert.equal(second, 0);

  // Corner clamping stays safely inside bounds without throwing
  const corner = revealFogCircle(world, 0, 0, 5);
  assert.ok(corner > 0);
  assert.equal(world.isFogRevealed(0, 0), true);
  assert.ok(computeExploredPercent(world) > 0);

  // Reveal all reaches 100%, reset returns to 0%
  revealAllFog(world);
  assert.equal(computeExploredPercent(world), 100);
  resetAllFog(world);
  assert.equal(computeExploredPercent(world), 0);
});

test('encodeFogMap and decodeFogMap perform bit-exact round-trip and survive corrupted payloads', () => {
  const world = new WorldData('small');
  revealFogCircle(world, 10, 10, 9);
  revealFogCircle(world, 65, 42, 15);
  revealFogCircle(world, 795, 295, 6);

  const encoded = encodeFogMap(world.fogMap);
  assert.ok(encoded.startsWith('rle1:'));
  assert.ok(encoded.length < world.fogMap.length, 'RLE encoding should stay compact for sparse fog');

  const decoded = decodeFogMap(encoded, world.fogMap.length);
  assert.equal(decoded.length, world.fogMap.length);
  for (let i = 0; i < world.fogMap.length; i += 1) {
    assert.equal(decoded[i], world.fogMap[i], `Byte mismatch at index ${i}`);
  }

  // Corrupted / malformed / truncated inputs must safely return a zeroed array without throwing
  const corruptCases = [
    '',
    'invalid-prefix:AAAA',
    'rle1:!!!not-base64!!!',
    'rle1:AAAA', // length % 3 !== 0 after base64 decode (3 bytes => valid count 0 -> invalid!)
    'rle1:________',
  ];
  for (const bad of corruptCases) {
    const recovered = decodeFogMap(bad, world.fogMap.length);
    assert.equal(recovered.length, world.fogMap.length);
    assert.equal(
      recovered.every((b) => b === 0),
      true,
      `Corrupt payload '${bad}' should fall back to clean zeroed fogMap`
    );
  }
});

test('computeCompassInfo calculates straight-line distance and all 8 directional arrows accurately', () => {
  assert.equal(computeCompassInfo(100, 100, { tileX: 110, tileY: 100 }).arrow, '→');
  assert.equal(computeCompassInfo(100, 100, { tileX: 110, tileY: 110 }).arrow, '↘');
  assert.equal(computeCompassInfo(100, 100, { tileX: 100, tileY: 110 }).arrow, '↓');
  assert.equal(computeCompassInfo(100, 100, { tileX: 90, tileY: 110 }).arrow, '↙');
  assert.equal(computeCompassInfo(100, 100, { tileX: 90, tileY: 100 }).arrow, '←');
  assert.equal(computeCompassInfo(100, 100, { tileX: 90, tileY: 90 }).arrow, '↖');
  assert.equal(computeCompassInfo(100, 100, { tileX: 100, tileY: 90 }).arrow, '↑');
  assert.equal(computeCompassInfo(100, 100, { tileX: 110, tileY: 90 }).arrow, '↗');

  const diag = computeCompassInfo(10, 20, { tileX: 13, tileY: 24 });
  assert.equal(diag.distanceTiles, 5);

  const same = computeCompassInfo(42, 42, { tileX: 42, tileY: 42 });
  assert.equal(same.distanceTiles, 0);
  assert.equal(same.cardinalLabel, 'Burada');
});

test('ExplorationSystem awards biome discovery XP idempotently once per biome and emits BIOME_ENTERED', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const biomeEvents: Array<{ biomeId: string; xpAwarded: number }> = [];
  bus.on('BIOME_ENTERED', (ev) => {
    biomeEvents.push({ biomeId: ev.biomeId, xpAwarded: ev.xpAwarded });
  });

  const world = new WorldData('small');
  // Left half = starter_forest (0), right half = fire_volcanic (1)
  for (let y = 0; y < world.height; y += 1) {
    for (let x = 0; x < world.width; x += 1) {
      world.setBiomeCell(x, y, x < 40 ? 0 : 1, 15);
    }
  }

  const system = new ExplorationSystem(bus);
  system.resetForNewWorld(world, 15, 20);
  assert.deepEqual(system.getDiscoveredBiomeIds(), ['starter_forest']);
  assert.equal(biomeEvents.length, 0);

  // Moving within starter_forest gives 0 biome XP
  const stepSame = system.stepPlayerPosition(world, 25, 20);
  assert.equal(stepSame.newlyDiscoveredBiome, null);
  assert.equal(stepSame.xpAwarded, 0);
  assert.equal(biomeEvents.length, 0);

  // First entry into fire_volcanic awards +25 XP and emits BIOME_ENTERED once
  const stepNew = system.stepPlayerPosition(world, 55, 20);
  assert.equal(stepNew.newlyDiscoveredBiome?.biomeId, 'fire_volcanic');
  assert.equal(stepNew.xpAwarded, BIOME_DISCOVERY_XP);
  assert.equal(biomeEvents.length, 1);
  assert.equal(biomeEvents[0].biomeId, 'fire_volcanic');
  assert.equal(biomeEvents[0].xpAwarded, 25);

  // Re-entering fire_volcanic again is strictly idempotent (no second XP award)
  system.stepPlayerPosition(world, 20, 20);
  const stepReenter = system.stepPlayerPosition(world, 60, 20);
  assert.equal(stepReenter.newlyDiscoveredBiome, null);
  assert.equal(stepReenter.xpAwarded, 0);
  assert.equal(biomeEvents.length, 1);
});

test('canFastTravel enforces boss combat and player alive guards; waystone landing tile avoids solid blocks', () => {
  const sampleWaystone = {
    id: 'ws_1',
    name: 'Orman Taşı #1',
    tileX: 25,
    tileY: 20,
    biomeId: 'starter_forest' as const,
    activatedAtIso: new Date().toISOString(),
  };

  // Blocked while boss is active
  const bossBlocked = canFastTravel(true, true, sampleWaystone);
  assert.equal(bossBlocked.ok, false);
  assert.equal(bossBlocked.reason, 'boss_active');
  assert.ok(bossBlocked.message?.includes('Boss'));

  // Blocked while player is dead
  const deadBlocked = canFastTravel(false, false, sampleWaystone);
  assert.equal(deadBlocked.ok, false);
  assert.equal(deadBlocked.reason, 'player_dead');

  // Allowed when safe
  const allowed = canFastTravel(false, true, sampleWaystone);
  assert.equal(allowed.ok, true);

  // Landing tile resolves cleanly on non-solid Waystone tile (or above if obstructed)
  const world = new WorldData('small');
  world.setFg(25, 21, BLOCK_ID.STONE);
  world.setFg(25, 20, BLOCK_ID.ANCIENT_WAYSTONE);
  const landing = findWaystoneLandingTile(world, sampleWaystone);
  assert.equal(landing.x, 25);
  assert.equal(landing.y, 20);

  // Pin categories registry has all 7 required categories
  assert.equal(MAP_PIN_CATEGORIES.length, 7);
});
