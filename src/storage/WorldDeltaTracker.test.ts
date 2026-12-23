import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { CHUNK_SIZE } from '../world/ChunkPoolLogic';
import { WorldData } from '../world/WorldData';
import {
  applyDeltaToWorld,
  CHUNK_OVERRIDE_THRESHOLD,
  CHUNK_TILE_COUNT,
  decodeRLE,
  encodeRLE,
  WorldDeltaTracker,
} from './WorldDeltaTracker';

test('WorldDeltaTracker records sparse block changes and applies them accurately onto fresh WorldData', () => {
  const sourceWorld = new WorldData('small');
  const tracker = new WorldDeltaTracker();

  sourceWorld.setFg(10, 12, BLOCK_ID.STONE);
  tracker.recordChange(10, 12, 'fg', BLOCK_ID.STONE);

  sourceWorld.setFg(10, 12, BLOCK_ID.TORCH);
  tracker.recordChange(10, 12, 'fg', BLOCK_ID.TORCH);

  sourceWorld.setBg(40, 20, WALL_ID.STONE_WALL);
  tracker.recordChange(40, 20, 'bg', WALL_ID.STONE_WALL);

  assert.equal(tracker.getModifiedChunkCount(), 2);

  const entries = tracker.exportEntries(sourceWorld);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].mode, 'delta');
  assert.equal(entries[1].mode, 'delta');

  const restoredWorld = new WorldData('small');
  const applied = applyDeltaToWorld(restoredWorld, entries);
  assert.equal(applied, 2);
  assert.equal(restoredWorld.getFg(10, 12), BLOCK_ID.TORCH);
  assert.equal(restoredWorld.getBg(40, 20), WALL_ID.STONE_WALL);
});

test('WorldDeltaTracker switches to override_rle when >256 unique tiles change and RLE is strictly shorter than 1024', () => {
  const world = new WorldData('small');
  const tracker = new WorldDeltaTracker();

  // Mutate 300 uniform tiles in chunk (0, 0) -> highly compressible
  let changed = 0;
  for (let y = 0; y < CHUNK_SIZE && changed < CHUNK_OVERRIDE_THRESHOLD + 44; y += 1) {
    for (let x = 0; x < CHUNK_SIZE && changed < CHUNK_OVERRIDE_THRESHOLD + 44; x += 1) {
      world.setFg(x, y, BLOCK_ID.STONE);
      tracker.recordChange(x, y, 'fg', BLOCK_ID.STONE);
      changed += 1;
    }
  }

  const entries = tracker.exportEntries(world);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].mode, 'override_rle');
  if (entries[0].mode === 'override_rle') {
    assert.ok(entries[0].fgRle.length < CHUNK_TILE_COUNT);
    assert.ok(entries[0].bgRle.length < CHUNK_TILE_COUNT);
  }

  // Round-trip verify exact tile equality across the entire 32x32 chunk
  const freshWorld = new WorldData('small');
  applyDeltaToWorld(freshWorld, entries);
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      assert.equal(freshWorld.getFg(x, y), world.getFg(x, y));
      assert.equal(freshWorld.getBg(x, y), world.getBg(x, y));
    }
  }
});

test('WorldDeltaTracker falls back to override_raw when high-entropy RLE length >= 1024', () => {
  const world = new WorldData('small');
  const tracker = new WorldDeltaTracker();

  // Fill chunk (0, 0) with alternating checkerboard pattern: every single tile differs from previous -> RLE length = 2048 >= 1024
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      const blockId = (x + y) % 2 === 0 ? BLOCK_ID.STONE : BLOCK_ID.DIRT;
      world.setFg(x, y, blockId);
      tracker.recordChange(x, y, 'fg', blockId);
    }
  }

  const entries = tracker.exportEntries(world);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].mode, 'override_raw');

  const freshWorld = new WorldData('small');
  applyDeltaToWorld(freshWorld, entries);
  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let x = 0; x < CHUNK_SIZE; x += 1) {
      assert.equal(freshWorld.getFg(x, y), world.getFg(x, y));
    }
  }
});

test('encodeRLE / decodeRLE round-trip and reject malformed payloads', () => {
  const sample = new Uint16Array(CHUNK_TILE_COUNT);
  sample.fill(BLOCK_ID.DIRT, 0, 500);
  sample.fill(BLOCK_ID.STONE, 500, 1024);

  const encoded = encodeRLE(sample);
  assert.deepEqual(encoded, [BLOCK_ID.DIRT, 500, BLOCK_ID.STONE, 524]);

  const decoded = decodeRLE(encoded, CHUNK_TILE_COUNT);
  assert.deepEqual(decoded, sample);

  assert.throws(() => decodeRLE([1, 2, 3], CHUNK_TILE_COUNT));
  assert.throws(() => decodeRLE([1, 10], CHUNK_TILE_COUNT));
});
