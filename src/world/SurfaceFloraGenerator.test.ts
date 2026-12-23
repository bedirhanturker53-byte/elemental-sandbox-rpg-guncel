import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { carveDungeonsIntoWorld } from './DungeonGenerator';
import { generateSurfaceFlora } from './SurfaceFloraGenerator';
import { DEFAULT_WORLD_SEED, generateWorld } from './WorldGenerator';

function countTreeTrunksInXRange(
  world: ReturnType<typeof generateWorld>['world'],
  minX: number,
  maxX: number
): number {
  const colsWithTrunk = new Set<number>();
  const startX = Math.max(0, minX);
  const endX = Math.min(world.width - 1, maxX);
  const surface = world.getLayerBounds().surface;

  for (let x = startX; x <= endX; x += 1) {
    for (let y = Math.max(2, surface.startY - 12); y < surface.endY; y += 1) {
      if (world.getFg(x, y) === BLOCK_ID.TREE_TRUNK) {
        colsWithTrunk.add(x);
        break;
      }
    }
  }
  return colsWithTrunk.size;
}

test('SurfaceFloraGenerator is 100% deterministic for identical seed and preserves base world/dungeon checksums', () => {
  const runA = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const runB = generateWorld(DEFAULT_WORLD_SEED, 'small');

  // Base WorldGenerator checksum is untouched
  assert.equal(runA.result.checksum, runB.result.checksum);

  const dungeonsA = carveDungeonsIntoWorld(
    runA.world,
    DEFAULT_WORLD_SEED,
    runA.result.spawnTile,
    runA.result.teleportTargets
  );
  const dungeonsB = carveDungeonsIntoWorld(
    runB.world,
    DEFAULT_WORLD_SEED,
    runB.result.spawnTile,
    runB.result.teleportTargets
  );
  assert.equal(dungeonsA.carvedBlocksCount, dungeonsB.carvedBlocksCount);
  assert.equal(runA.world.computeChecksum(), runB.world.computeChecksum());

  const floraA = generateSurfaceFlora(runA.world, runA.result);
  const floraB = generateSurfaceFlora(runB.world, runB.result);

  assert.equal(floraA.treeCount, floraB.treeCount);
  assert.equal(floraA.bushCount, floraB.bushCount);
  assert.ok(floraA.treeCount >= 12, `Expected plenty of surface trees, got ${floraA.treeCount}`);
  assert.ok(floraA.bushCount >= 6, `Expected surface wild bushes, got ${floraA.bushCount}`);
  assert.equal(runA.world.computeChecksum(), runB.world.computeChecksum());
});

test('SurfaceFloraGenerator guarantees at least 3 trees in starter view (spawnX ± 28) and keeps spawnX ± 2 clear', () => {
  const seeds = [DEFAULT_WORLD_SEED, 424242, 999001];

  for (const seed of seeds) {
    const { world, result } = generateWorld(seed, 'small');
    carveDungeonsIntoWorld(world, seed, result.spawnTile, result.teleportTargets);
    generateSurfaceFlora(world, result);

    const spawnX = result.spawnTile.x;
    const treesNearSpawn = countTreeTrunksInXRange(world, spawnX - 28, spawnX + 28);
    assert.ok(
      treesNearSpawn >= 3,
      `Seed ${seed}: expected >= 3 trees within spawnX ± 28, found ${treesNearSpawn}`
    );

    const treesBlockingSpawn = countTreeTrunksInXRange(world, spawnX - 2, spawnX + 2);
    assert.equal(
      treesBlockingSpawn,
      0,
      `Seed ${seed}: spawnX ± 2 must remain free of tree trunks`
    );
  }
});

test('SurfaceFloraGenerator honors skipColumns and protectedBounds without shifting neighboring trees', () => {
  const baseline = generateWorld(DEFAULT_WORLD_SEED, 'small');
  carveDungeonsIntoWorld(
    baseline.world,
    DEFAULT_WORLD_SEED,
    baseline.result.spawnTile,
    baseline.result.teleportTargets
  );
  generateSurfaceFlora(baseline.world, baseline.result);

  // Locate two distinct tree trunk columns in the baseline world
  const surface = baseline.world.getLayerBounds().surface;
  const treeColumns: number[] = [];
  for (let x = 6; x < baseline.world.width - 6; x += 1) {
    for (let y = surface.startY; y < surface.endY; y += 1) {
      if (baseline.world.getFg(x, y) === BLOCK_ID.TREE_TRUNK) {
        treeColumns.push(x);
        break;
      }
    }
  }
  assert.ok(treeColumns.length >= 4);

  const skippedCol = treeColumns[0];
  const protectedCol = treeColumns[1];
  const unaffectedCol = treeColumns[2];

  const guarded = generateWorld(DEFAULT_WORLD_SEED, 'small');
  carveDungeonsIntoWorld(
    guarded.world,
    DEFAULT_WORLD_SEED,
    guarded.result.spawnTile,
    guarded.result.teleportTargets
  );
  generateSurfaceFlora(guarded.world, guarded.result, {
    skipColumns: new Set<number>([skippedCol]),
    protectedBounds: [
      {
        minX: protectedCol - 2,
        maxX: protectedCol + 2,
        minY: 0,
        maxY: guarded.world.height - 1,
      },
    ],
  });

  assert.equal(countTreeTrunksInXRange(guarded.world, skippedCol, skippedCol), 0);
  assert.equal(countTreeTrunksInXRange(guarded.world, protectedCol, protectedCol), 0);
  assert.equal(
    countTreeTrunksInXRange(guarded.world, unaffectedCol, unaffectedCol),
    1,
    'Unaffected neighboring tree column must remain at exact same coordinate'
  );
});
