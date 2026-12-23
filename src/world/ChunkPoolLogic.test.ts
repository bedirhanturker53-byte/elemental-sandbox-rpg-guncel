import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateRequiredPoolCapacity,
  CHUNK_PIXEL_SIZE,
  CHUNK_SIZE,
  ChunkPoolTracker,
  computeMinSafeZoomForPool,
  computeVisibleChunkRange,
  FIXED_CHUNK_POOL_CAPACITY,
  MAX_DIRTY_CHUNKS_PER_FRAME,
  TILE_SIZE,
} from './ChunkPoolLogic';

describe('ChunkPoolLogic pure chunk pooling & eviction', () => {
  it('computes clamped visible chunk ranges with 1-chunk margin', () => {
    // Medium world: 1600x500 tiles -> 50x16 chunks (indices 0..49, 0..15)
    const rangeAtOrigin = computeVisibleChunkRange(
      0,
      0,
      1024,
      512,
      1600,
      500,
      1,
      CHUNK_SIZE,
      TILE_SIZE
    );
    assert.deepEqual(rangeAtOrigin, {
      minCx: 0,
      maxCx: 3,
      minCy: 0,
      maxCy: 2,
    });

    // Near bottom-right corner clamps cleanly to max chunk indices (49, 15)
    const rangeAtEdge = computeVisibleChunkRange(
      1600 * TILE_SIZE - 400,
      500 * TILE_SIZE - 400,
      800,
      600,
      1600,
      500,
      1,
      CHUNK_SIZE,
      TILE_SIZE
    );
    assert.equal(rangeAtEdge.maxCx, 49);
    assert.equal(rangeAtEdge.maxCy, 15);
    assert.ok(rangeAtEdge.minCx <= rangeAtEdge.maxCx);
    assert.ok(rangeAtEdge.minCy <= rangeAtEdge.maxCy);
  });

  it('never exceeds fixed pool capacity and evicts the farthest off-screen chunk first', () => {
    const capacity = calculateRequiredPoolCapacity(1024, 512, 1.0, 0, CHUNK_PIXEL_SIZE);
    // cols = ceil(1024/512) + 1 = 3, rows = ceil(512/512) + 1 = 2 -> capacity = 6
    assert.equal(capacity, 6);

    const tracker = new ChunkPoolTracker(capacity);
    // Fill all 6 slots with chunks (0..2, 0..1)
    const initialRange = { minCx: 0, maxCx: 2, minCy: 0, maxCy: 1 };
    const firstSync = tracker.syncVisibleRange(initialRange, 1, 0.5);
    assert.equal(firstSync.newlyAssignedSlots.length, 6);
    assert.equal(firstSync.evictedCount, 0);
    assert.equal(tracker.getActiveCount(), 6);
    assert.equal(tracker.getCapacity(), 6);

    // Pan right by 1 chunk to (1..3, 0..1): chunks (0,0) and (0,1) are farthest outside range and must be evicted
    const shiftedRange = { minCx: 1, maxCx: 3, minCy: 0, maxCy: 1 };
    const secondSync = tracker.syncVisibleRange(shiftedRange, 2.5, 0.5);
    assert.equal(secondSync.newlyAssignedSlots.length, 2);
    assert.equal(secondSync.evictedCount, 2);
    assert.equal(tracker.getCapacity(), 6, 'Pool capacity must never grow during camera pan');
    assert.equal(tracker.getActiveCount(), 6);

    // Oldest farthest column cx=0 must be evicted, new column cx=3 must be assigned
    assert.equal(tracker.getSlotAt(0, 0), undefined);
    assert.equal(tracker.getSlotAt(0, 1), undefined);
    assert.notEqual(tracker.getSlotAt(3, 0), undefined);
    assert.notEqual(tracker.getSlotAt(3, 1), undefined);
  });

  it('enforces max 2 dirty chunks per frame and prioritizes chunks closest to camera center', () => {
    const tracker = new ChunkPoolTracker(12);
    const range = { minCx: 0, maxCx: 3, minCy: 0, maxCy: 2 }; // 12 chunks
    tracker.syncVisibleRange(range, 1.5, 1.0);

    assert.equal(tracker.getDirtyQueueLength(), 12);

    const batch1 = tracker.popDirtyBatch(MAX_DIRTY_CHUNKS_PER_FRAME, 1.5, 1.0);
    assert.equal(batch1.length, 2);
    assert.equal(tracker.getDirtyQueueLength(), 10);

    // First batch should be closest to focus (1.5, 1.0), i.e., (1,1) and (2,1)
    const keys1 = batch1.map((s) => `${s.cx},${s.cy}`).sort();
    assert.deepEqual(keys1, ['1,1', '2,1']);

    // Drain remaining chunks strictly <= 2 per frame
    let totalDrained = batch1.length;
    let frames = 1;
    while (tracker.getDirtyQueueLength() > 0) {
      const nextBatch = tracker.popDirtyBatch(MAX_DIRTY_CHUNKS_PER_FRAME, 1.5, 1.0);
      assert.ok(nextBatch.length <= MAX_DIRTY_CHUNKS_PER_FRAME);
      totalDrained += nextBatch.length;
      frames += 1;
    }

    assert.equal(totalDrained, 12);
    assert.equal(frames, 6);
    assert.equal(tracker.getDirtyQueueLength(), 0);
  });

  it('v2.3.1 fixed 30-RT ChunkPool covers 1440x900 Terraria 2.0x (~28x45 blocks) and 1.5x zoom with zero blank edges', () => {
    assert.equal(FIXED_CHUNK_POOL_CAPACITY, 30);

    // At 2.0x on 1440x900: 16px tile renders at 32 CSS px -> 28.125 vertical x 45 horizontal blocks
    const visibleTilesY = 900 / (TILE_SIZE * 2.0);
    const visibleTilesX = 1440 / (TILE_SIZE * 2.0);
    assert.ok(visibleTilesY >= 24 && visibleTilesY <= 29, `Expected ~24-28 vertical blocks, got ${visibleTilesY}`);
    assert.ok(visibleTilesX >= 40 && visibleTilesX <= 46, `Expected ~40-46 horizontal blocks, got ${visibleTilesX}`);

    // Both 2.0x and 1.5x fit comfortably inside fixed 30 RTs with 1-chunk margin
    assert.ok(calculateRequiredPoolCapacity(1440, 900, 2.0) <= FIXED_CHUNK_POOL_CAPACITY);
    assert.ok(calculateRequiredPoolCapacity(1440, 900, 1.5) <= FIXED_CHUNK_POOL_CAPACITY);
    assert.ok(computeMinSafeZoomForPool(1440, 900, FIXED_CHUNK_POOL_CAPACITY) <= 1.5);
  });
});

