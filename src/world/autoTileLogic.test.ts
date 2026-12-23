import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import {
  BIT_BOTTOM,
  BIT_LEFT,
  BIT_RIGHT,
  BIT_TOP,
  computeSolidNeighborMask,
  computeSolidNeighborMaskFast,
  getExposedCorners,
  getExposedEdges,
  isExposedEdge,
} from './autoTileLogic';
import { WorldData } from './WorldData';

test('autoTileLogic computes 0 for isolated block, 14 for top-exposed surface block, and 15 for surrounded interior block', () => {
  const world = new WorldData('small');

  // Isolated solid block at (2, 2)
  world.setFg(2, 2, BLOCK_ID.STONE);
  assert.equal(computeSolidNeighborMask(world, 2, 2), 0);
  assert.equal(isExposedEdge(0), true);
  assert.deepEqual(getExposedEdges(0), { top: true, right: true, bottom: true, left: true });
  assert.deepEqual(getExposedCorners(0), {
    topLeft: true,
    topRight: true,
    bottomLeft: true,
    bottomRight: true,
  });

  // Surface block at (6, 5) with solid neighbors right, bottom, left (top is air) => 2 + 4 + 8 = 14
  world.setFg(6, 5, BLOCK_ID.GRASS);
  world.setFg(5, 5, BLOCK_ID.GRASS);
  world.setFg(7, 5, BLOCK_ID.GRASS);
  world.setFg(6, 6, BLOCK_ID.DIRT);
  const surfaceMask = computeSolidNeighborMask(world, 6, 5);
  assert.equal(surfaceMask, BIT_RIGHT | BIT_BOTTOM | BIT_LEFT);
  assert.equal(surfaceMask, 14);
  assert.equal(isExposedEdge(surfaceMask), true);
  assert.deepEqual(getExposedEdges(surfaceMask), {
    top: true,
    right: false,
    bottom: false,
    left: false,
  });
  assert.deepEqual(getExposedCorners(surfaceMask), {
    topLeft: false,
    topRight: false,
    bottomLeft: false,
    bottomRight: false,
  });

  // Fully surrounded interior block at (6, 6)
  world.setFg(5, 6, BLOCK_ID.DIRT);
  world.setFg(7, 6, BLOCK_ID.DIRT);
  world.setFg(6, 7, BLOCK_ID.DIRT);
  const innerMask = computeSolidNeighborMask(world, 6, 6);
  assert.equal(innerMask, 15);
  assert.equal(isExposedEdge(innerMask), false);
  assert.deepEqual(getExposedEdges(innerMask), {
    top: false,
    right: false,
    bottom: false,
    left: false,
  });
});

test('autoTileLogic ignores non-solid blocks (platforms, ropes, torches) and treats world bounds as solid', () => {
  const world = new WorldData('small');
  world.setFg(4, 4, BLOCK_ID.STONE);
  world.setFg(4, 3, BLOCK_ID.WOODEN_PLATFORM);
  world.setFg(5, 4, BLOCK_ID.CLIMBING_ROPE);
  world.setFg(3, 4, BLOCK_ID.TORCH);
  world.setFg(4, 5, BLOCK_ID.STONE);

  const mask = computeSolidNeighborMask(world, 4, 4);
  assert.equal(mask, BIT_BOTTOM);
  assert.equal(
    computeSolidNeighborMaskFast(world.fgBlocks, world.width, world.height, 4, 4),
    BIT_BOTTOM
  );

  // Top-left corner (0, 0): top & left are out-of-bounds => treated as solid
  world.setFg(0, 0, BLOCK_ID.STONE);
  const cornerMask = computeSolidNeighborMask(world, 0, 0);
  assert.equal(cornerMask, BIT_TOP | BIT_LEFT);
  assert.deepEqual(getExposedCorners(cornerMask), {
    topLeft: false,
    topRight: false,
    bottomLeft: false,
    bottomRight: true,
  });
});
