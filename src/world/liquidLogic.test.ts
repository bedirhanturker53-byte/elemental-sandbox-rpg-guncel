import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { WorldData } from './WorldData';
import {
  encodeLiquidKey,
  enqueueLiquidNeighbors,
  LIQUID_MAX_STEPS_PER_TICK,
  stepLocalLiquidSimulation,
  useBucketOnTile,
} from './liquidLogic';

function countLiquidTiles(world: WorldData, blockId: number, maxX = 64, maxY = 24): number {
  let count = 0;
  for (let y = 0; y < maxY; y += 1) {
    for (let x = 0; x < maxX; x += 1) {
      if (world.getFg(x, y) === blockId) {
        count += 1;
      }
    }
  }
  return count;
}

function buildBasinWorld(): WorldData {
  const world = new WorldData('small');
  // Solid stone floor at y = 18 across test area
  for (let x = 0; x < 64; x += 1) {
    world.setFg(x, 18, BLOCK_ID.STONE);
  }
  return world;
}

test('empty liquid queue performs zero work and mutates zero tiles', () => {
  const world = buildBasinWorld();
  world.setFg(10, 10, BLOCK_ID.WATER);
  const queue = new Set<number>();

  const res = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, 0);
  assert.equal(res.processedCount, 0);
  assert.equal(res.changedTiles.length, 0);
  assert.equal(res.obsidianFormed.length, 0);
  assert.equal(world.getFg(10, 10), BLOCK_ID.WATER);
});

test('water flows downward into air, preserves finite volume, and settles with empty queue', () => {
  const world = buildBasinWorld();
  for (let y = 10; y <= 17; y += 1) {
    world.setFg(9, y, BLOCK_ID.STONE);
    world.setFg(11, y, BLOCK_ID.STONE);
  }
  world.setFg(10, 12, BLOCK_ID.WATER);
  const queue = new Set<number>([encodeLiquidKey(10, 12, world.width)]);

  for (let tick = 0; tick < 12; tick += 1) {
    stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
  }

  assert.equal(world.getFg(10, 17), BLOCK_ID.WATER);
  assert.equal(countLiquidTiles(world, BLOCK_ID.WATER), 1);
  assert.equal(queue.size, 0);
});

test('lateral leveling moves water into adjacent lower pocket without duplicating mass', () => {
  const world = buildBasinWorld();
  world.setFg(9, 16, BLOCK_ID.STONE);
  world.setFg(9, 17, BLOCK_ID.STONE);
  world.setFg(10, 17, BLOCK_ID.STONE);
  world.setFg(12, 16, BLOCK_ID.STONE);
  world.setFg(12, 17, BLOCK_ID.STONE);

  world.setFg(10, 16, BLOCK_ID.WATER);
  const queue = new Set<number>([encodeLiquidKey(10, 16, world.width)]);

  for (let tick = 0; tick < 10; tick += 1) {
    stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
  }

  assert.equal(world.getFg(11, 17), BLOCK_ID.WATER);
  assert.equal(countLiquidTiles(world, BLOCK_ID.WATER), 1);
  assert.equal(queue.size, 0);
});

test('lava flows at half speed (deferred on odd ticks, moves on even ticks)', () => {
  const world = buildBasinWorld();
  world.setFg(15, 10, BLOCK_ID.LAVA);
  const queue = new Set<number>([encodeLiquidKey(15, 10, world.width)]);

  const oddRes = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, 1);
  assert.equal(oddRes.changedTiles.length, 0);
  assert.equal(world.getFg(15, 10), BLOCK_ID.LAVA);
  assert.equal(queue.size, 1);

  const evenRes = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, 2);
  assert.ok(evenRes.changedTiles.length >= 2);
  assert.equal(world.getFg(15, 10), BLOCK_ID.AIR);
  assert.equal(world.getFg(15, 11), BLOCK_ID.LAVA);
});

test('Water and Lava orthogonal contact immediately forms OBSIDIAN during flow and bucket pour', () => {
  const world = buildBasinWorld();
  const queue = new Set<number>();

  world.setFg(8, 17, BLOCK_ID.LAVA);
  const pourRes = useBucketOnTile(world, 7, 17, 'water', queue);
  assert.equal(pourRes.ok, true);
  assert.equal(pourRes.nextBucketItemId, 'iron_bucket');
  assert.equal(pourRes.obsidianFormed.length, 1);
  assert.equal(world.getFg(8, 17), BLOCK_ID.OBSIDIAN);

  world.setFg(20, 17, BLOCK_ID.LAVA);
  world.setFg(20, 14, BLOCK_ID.WATER);
  enqueueLiquidNeighbors(world, queue, 20, 14);

  let totalObsidian = 0;
  for (let tick = 0; tick < 10; tick += 1) {
    const step = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
    totalObsidian += step.obsidianFormed.length;
  }

  assert.ok(totalObsidian >= 1);
  assert.equal(world.getFg(20, 17), BLOCK_ID.OBSIDIAN);
});

test('stepLocalLiquidSimulation respects maxSteps per tick cap', () => {
  const world = buildBasinWorld();
  const queue = new Set<number>();
  const totalQueued = LIQUID_MAX_STEPS_PER_TICK + 16;
  for (let x = 2; x < 2 + totalQueued; x += 1) {
    world.setFg(x, 8, BLOCK_ID.WATER);
    queue.add(encodeLiquidKey(x, 8, world.width));
  }

  assert.equal(queue.size, totalQueued);
  const res = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, 0);
  assert.equal(res.processedCount, LIQUID_MAX_STEPS_PER_TICK);
  assert.ok(queue.size >= 16);
});

test('useBucketOnTile scoops water/lava with empty iron_bucket and rejects non-liquid/non-air targets', () => {
  const world = buildBasinWorld();
  const queue = new Set<number>();
  world.setFg(5, 17, BLOCK_ID.WATER);
  world.setFg(6, 17, BLOCK_ID.LAVA);

  const badScoop = useBucketOnTile(world, 5, 18, 'empty', queue);
  assert.equal(badScoop.ok, false);

  const scoopWater = useBucketOnTile(world, 5, 17, 'empty', queue);
  assert.equal(scoopWater.ok, true);
  assert.equal(scoopWater.nextBucketItemId, 'water_bucket');
  assert.equal(world.getFg(5, 17), BLOCK_ID.AIR);

  const scoopLava = useBucketOnTile(world, 6, 17, 'empty', queue);
  assert.equal(scoopLava.ok, true);
  assert.equal(scoopLava.nextBucketItemId, 'lava_bucket');
  assert.equal(world.getFg(6, 17), BLOCK_ID.AIR);

  const badPour = useBucketOnTile(world, 5, 18, 'water', queue);
  assert.equal(badPour.ok, false);
});

test('v2.2.0 volumetric leveling conserves total liquid mass, spreads across flat basin into partial levels, and settles with empty queue', () => {
  const world = buildBasinWorld();
  // Sealed 8-tile wide flat basin from x = 10..17, walls at x = 9 and x = 18
  for (let y = 12; y <= 17; y += 1) {
    world.setFg(9, y, BLOCK_ID.STONE);
    world.setFg(18, y, BLOCK_ID.STONE);
  }
  const queue = new Set<number>();
  // Drop 3 full water blocks (24 units of volume) at x = 10..12
  for (let x = 10; x <= 12; x += 1) {
    world.setFg(x, 15, BLOCK_ID.WATER);
    queue.add(encodeLiquidKey(x, 15, world.width));
  }

  for (let tick = 0; tick < 80 && queue.size > 0; tick += 1) {
    stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
  }

  let totalVolume = 0;
  const bottomLevels: number[] = [];
  for (let y = 12; y <= 17; y += 1) {
    for (let x = 10; x <= 17; x += 1) {
      totalVolume += world.getLiquidLevel(x, y);
    }
  }
  for (let x = 10; x <= 17; x += 1) {
    bottomLevels.push(world.getLiquidLevel(x, 17));
  }

  assert.equal(totalVolume, 24, 'Total volumetric liquid units must be conserved strictly');
  assert.equal(queue.size, 0, 'Leveled basin must settle cleanly with empty queue');
  const minLvl = Math.min(...bottomLevels);
  const maxLvl = Math.max(...bottomLevels);
  assert.ok(maxLvl - minLvl <= 1, `Expected flat basin levels within ±1, got [${bottomLevels.join(',')}]`);
  assert.ok(minLvl >= 2 && maxLvl <= 4, `Expected partial levels (~3) across 8 tiles, got [${bottomLevels.join(',')}]`);
});

test('v2.2.0 lava volumetric horizontal leveling advances at half speed and conserves mass', () => {
  const world = buildBasinWorld();
  for (let y = 14; y <= 17; y += 1) {
    world.setFg(20, y, BLOCK_ID.STONE);
    world.setFg(25, y, BLOCK_ID.STONE);
  }
  const queue = new Set<number>();
  world.setFg(21, 17, BLOCK_ID.LAVA);
  world.setFg(22, 17, BLOCK_ID.LAVA);
  queue.add(encodeLiquidKey(21, 17, world.width));
  queue.add(encodeLiquidKey(22, 17, world.width));

  // Odd tick: lava does not spread
  const oddRes = stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, 1);
  assert.equal(oddRes.changedTiles.length, 0);

  // Even ticks: lava levels across 4-tile basin (16 units -> level 4 across x=21..24)
  for (let tick = 2; tick < 80 && queue.size > 0; tick += 1) {
    stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
  }

  let totalLavaVolume = 0;
  for (let x = 21; x <= 24; x += 1) {
    assert.equal(world.getFg(x, 17), BLOCK_ID.LAVA);
    totalLavaVolume += world.getLiquidLevel(x, 17);
  }
  assert.equal(totalLavaVolume, 16);
  assert.equal(queue.size, 0);
});

test('v2.2.0 bucket scoops partial liquid tiles and refills matching partial liquid tiles to full level 8', () => {
  const world = buildBasinWorld();
  const queue = new Set<number>();

  world.setFg(30, 17, BLOCK_ID.WATER);
  world.setLiquidLevel(30, 17, 3);
  const scoop = useBucketOnTile(world, 30, 17, 'empty', queue);
  assert.equal(scoop.ok, true);
  assert.equal(scoop.nextBucketItemId, 'water_bucket');
  assert.equal(world.getFg(30, 17), BLOCK_ID.AIR);
  assert.equal(world.getLiquidLevel(30, 17), 0);

  // Pour onto partial water tile (level 3 -> level 8)
  world.setFg(32, 17, BLOCK_ID.WATER);
  world.setLiquidLevel(32, 17, 3);
  const pourPartial = useBucketOnTile(world, 32, 17, 'water', queue);
  assert.equal(pourPartial.ok, true);
  assert.equal(pourPartial.nextBucketItemId, 'iron_bucket');
  assert.equal(world.getFg(32, 17), BLOCK_ID.WATER);
  assert.equal(world.getLiquidLevel(32, 17), 8);

  // Pouring onto already-full water tile is rejected
  const pourFull = useBucketOnTile(world, 32, 17, 'water', queue);
  assert.equal(pourFull.ok, false);
});

test('v2.3.1 generated lake breach: syncLiquidLevelsFromBlocks + breaking side wall flows smoothly into right pit with zero vertical water wall and conserved mass', () => {
  const world = buildBasinWorld();
  // Build sealed outer basin walls at x = 9 and x = 22, floor at y = 18
  for (let y = 12; y <= 18; y += 1) {
    world.setFg(9, y, BLOCK_ID.STONE);
    world.setFg(22, y, BLOCK_ID.STONE);
  }
  // Separating 1-column stone wall at x = 16 (y = 14..17) holding a 6x4 lake on x = 10..15, y = 14..17
  for (let y = 14; y <= 17; y += 1) {
    world.setFg(16, y, BLOCK_ID.STONE);
  }

  // Simulate WorldGenerator raw Uint16Array write (bypassing setFg so liquidLevels starts at 0!)
  for (let y = 14; y <= 17; y += 1) {
    for (let x = 10; x <= 15; x += 1) {
      const idx = world.getIndex(x, y);
      world.fgBlocks[idx] = BLOCK_ID.WATER;
      world.liquidLevels[idx] = 0;
    }
  }

  // Sync levels as GameManager / SaveManager do immediately after world generation / load
  const synced = world.syncLiquidLevelsFromBlocks();
  assert.equal(synced, 24, 'All 24 raw-generated water tiles must synchronize to level 8');
  assert.equal(world.getLiquidLevel(15, 14), 8);

  // Player mines a breach in the separating stone wall at x = 16 (y = 14..17)
  const queue = new Set<number>();
  for (let y = 14; y <= 17; y += 1) {
    world.setFg(16, y, BLOCK_ID.AIR);
    enqueueLiquidNeighbors(world, queue, 16, y);
  }
  assert.ok(queue.size > 0, 'Breaking wall beside generated lake must wake adjacent water tiles');

  // Run simulation until settled
  for (let tick = 0; tick < 260 && queue.size > 0; tick += 1) {
    stepLocalLiquidSimulation(world, queue, LIQUID_MAX_STEPS_PER_TICK, tick);
  }

  // Verify exact mass conservation: 6 * 4 * 8 = 192 units across x = 10..21, y = 13..17
  let totalMass = 0;
  let rightPitMass = 0;
  const columnHeights: number[] = [];
  for (let x = 10; x <= 21; x += 1) {
    let colMass = 0;
    for (let y = 13; y <= 17; y += 1) {
      const lvl = world.getLiquidLevel(x, y);
      colMass += lvl;
      totalMass += lvl;
      if (x >= 17) {
        rightPitMass += lvl;
      }
    }
    columnHeights.push(colMass);
  }

  assert.equal(totalMass, 192, 'Total volumetric water mass (192 units) must be strictly conserved');
  assert.ok(rightPitMass >= 70, `Water must rush into right pit, got rightPitMass=${rightPitMass}`);
  assert.equal(queue.size, 0, 'After leveling across both pits, liquid queue must settle to 0');

  // Verify ZERO vertical hanging water wall: all columns across x = 10..21 equalize within <= 2 units (~0.25 tile)
  const minCol = Math.min(...columnHeights);
  const maxCol = Math.max(...columnHeights);
  assert.ok(
    maxCol - minCol <= 2,
    `Water must level smoothly with zero hanging vertical wall; column totals=[${columnHeights.join(',')}]`
  );
});


