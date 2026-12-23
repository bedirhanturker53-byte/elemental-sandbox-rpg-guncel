import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { WORLD_DIMENSIONS, WorldData } from './WorldData';

describe('WorldData TypedArray storage', () => {
  it('allocates exact dimensions and bit-packed fogMap byte length for small, medium, and large', () => {
    const small = new WorldData('small');
    assert.equal(small.width, WORLD_DIMENSIONS.small.width);
    assert.equal(small.height, WORLD_DIMENSIONS.small.height);
    assert.equal(small.tileCount, 800 * 300);
    assert.equal(small.fgBlocks.length, 240_000);
    assert.equal(small.bgWalls.length, 240_000);
    assert.equal(small.lightMap.length, 240_000);
    assert.equal(small.biomeMap.length, 240_000);
    assert.equal(small.fogMap.byteLength, Math.ceil((800 * 300) / 8));

    const medium = new WorldData('medium');
    assert.equal(medium.width, 1600);
    assert.equal(medium.height, 500);
    assert.equal(medium.fogMap.byteLength, Math.ceil((1600 * 500) / 8));

    const large = new WorldData('large');
    assert.equal(large.width, 2400);
    assert.equal(large.height, 650);
    assert.equal(large.fogMap.byteLength, Math.ceil((2400 * 650) / 8));
  });

  it('safely guards out-of-bounds reads and writes and stores fg/bg/light/biome', () => {
    const world = new WorldData('small');

    assert.equal(world.inBounds(0, 0), true);
    assert.equal(world.inBounds(799, 299), true);
    assert.equal(world.inBounds(-1, 0), false);
    assert.equal(world.inBounds(800, 0), false);
    assert.equal(world.inBounds(0, 300), false);
    assert.equal(world.inBounds(1.5, 2), false);

    // Out-of-bounds operations should be safe no-ops / return 0
    world.setFg(-5, 10, BLOCK_ID.STONE);
    world.setBg(900, 10, WALL_ID.STONE_WALL);
    world.setLight(10, 400, 200);
    world.setBiome(-1, -1, 3);
    world.setFogRevealed(800, 0, true);
    assert.equal(world.getFg(-5, 10), 0);
    assert.equal(world.getBg(900, 10), 0);
    assert.equal(world.getLight(10, 400), 0);
    assert.equal(world.getBiome(-1, -1), 0);
    assert.equal(world.isFogRevealed(800, 0), false);

    // Valid in-bounds writes
    world.setFg(42, 17, BLOCK_ID.COPPER_ORE);
    world.setBg(42, 17, WALL_ID.STONE_WALL);
    world.setLight(42, 17, 192);
    world.setBiome(42, 17, 2);

    assert.equal(world.getFg(42, 17), BLOCK_ID.COPPER_ORE);
    assert.equal(world.getBg(42, 17), WALL_ID.STONE_WALL);
    assert.equal(world.getLight(42, 17), 192);
    assert.equal(world.getBiome(42, 17), 2);
  });

  it('packs and unpacks fogMap bits cleanly across byte boundaries', () => {
    const world = new WorldData('small');
    const coords = [
      [0, 0],
      [7, 0],
      [8, 0],
      [9, 0],
      [15, 0],
      [16, 0],
      [799, 299],
    ] as const;

    for (const [x, y] of coords) {
      assert.equal(world.isFogRevealed(x, y), false);
      world.setFogRevealed(x, y, true);
      assert.equal(world.isFogRevealed(x, y), true);
    }

    // Neighbors remain unrevealed
    assert.equal(world.isFogRevealed(1, 0), false);
    assert.equal(world.isFogRevealed(6, 0), false);
    assert.equal(world.isFogRevealed(10, 0), false);
    assert.equal(world.isFogRevealed(798, 299), false);

    // Clearing a single bit leaves adjacent bits intact
    world.setFogRevealed(8, 0, false);
    assert.equal(world.isFogRevealed(8, 0), false);
    assert.equal(world.isFogRevealed(7, 0), true);
    assert.equal(world.isFogRevealed(9, 0), true);
  });

  it('maps vertical Y coordinates across all 5 layers and detects mutations via checksum', () => {
    const world = new WorldData('medium'); // height = 500
    assert.equal(world.getLayerAtY(0), 'sky');
    assert.equal(world.getLayerAtY(74), 'sky');
    assert.equal(world.getLayerAtY(75), 'surface');
    assert.equal(world.getLayerAtY(174), 'surface');
    assert.equal(world.getLayerAtY(175), 'underground');
    assert.equal(world.getLayerAtY(299), 'underground');
    assert.equal(world.getLayerAtY(300), 'deep_caverns');
    assert.equal(world.getLayerAtY(424), 'deep_caverns');
    assert.equal(world.getLayerAtY(425), 'lava_world');
    assert.equal(world.getLayerAtY(499), 'lava_world');

    const initialHash = world.computeChecksum();
    world.setFg(100, 100, BLOCK_ID.STONE);
    const afterFgHash = world.computeChecksum();
    assert.notEqual(initialHash, afterFgHash);

    world.setBg(100, 100, WALL_ID.STONE_WALL);
    const afterBgHash = world.computeChecksum();
    assert.notEqual(afterFgHash, afterBgHash);
  });
});
