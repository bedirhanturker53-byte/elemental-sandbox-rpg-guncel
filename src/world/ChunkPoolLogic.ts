export const TILE_SIZE = 16;
export const CHUNK_SIZE = 32;
export const CHUNK_PIXEL_SIZE = TILE_SIZE * CHUNK_SIZE; // 512 px
export const MAX_DIRTY_CHUNKS_PER_FRAME = 2;
export const MIN_POOL_CAMERA_ZOOM = 1.0;
export const DEFAULT_CHUNK_MARGIN = 1;
export const FIXED_CHUNK_POOL_CAPACITY = 30;

export interface ChunkCoord {
  readonly cx: number;
  readonly cy: number;
}

export interface ChunkRange {
  readonly minCx: number;
  readonly maxCx: number;
  readonly minCy: number;
  readonly maxCy: number;
}

export interface ChunkSlot {
  readonly slotIndex: number;
  cx: number;
  cy: number;
  assigned: boolean;
  dirty: boolean;
}

export interface ChunkPoolMetrics {
  readonly poolSize: number;
  readonly activeChunks: number;
  readonly dirtyQueueLength: number;
  readonly lastRedrawMs: number;
  readonly avgRedrawMs: number;
}

export interface SyncVisibleResult {
  readonly newlyAssignedSlots: readonly ChunkSlot[];
  readonly evictedCount: number;
}

export function encodeChunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export function calculateRequiredPoolCapacity(
  viewportWidth: number,
  viewportHeight: number,
  minZoom: number = MIN_POOL_CAMERA_ZOOM,
  marginChunks: number = DEFAULT_CHUNK_MARGIN,
  chunkPixelSize: number = CHUNK_PIXEL_SIZE
): number {
  const safeWidth = Math.max(1, viewportWidth);
  const safeHeight = Math.max(1, viewportHeight);
  const safeZoom = Math.max(0.25, minZoom);
  const safeMargin = Math.max(0, Math.floor(marginChunks));
  const safeChunkPx = Math.max(16, chunkPixelSize);

  const visibleWorldW = safeWidth / safeZoom;
  const visibleWorldH = safeHeight / safeZoom;

  const cols = Math.ceil(visibleWorldW / safeChunkPx) + 1 + safeMargin * 2;
  const rows = Math.ceil(visibleWorldH / safeChunkPx) + 1 + safeMargin * 2;
  return cols * rows;
}

/**
 * Computes the minimum safe camera zoom that guarantees the visible viewport + margin
 * fits comfortably inside a fixed ChunkPool capacity (e.g. 30 RTs) without blank edges.
 */
export function computeMinSafeZoomForPool(
  viewportWidth: number,
  viewportHeight: number,
  poolCapacity: number = 30,
  marginChunks: number = DEFAULT_CHUNK_MARGIN,
  chunkPixelSize: number = CHUNK_PIXEL_SIZE,
  floorZoom: number = 1.5
): number {
  const safeCap = Math.max(4, Math.floor(poolCapacity));
  const safeFloor = Math.max(0.5, floorZoom);
  if (
    calculateRequiredPoolCapacity(
      viewportWidth,
      viewportHeight,
      safeFloor,
      marginChunks,
      chunkPixelSize
    ) <= safeCap
  ) {
    return safeFloor;
  }

  // Step up in 0.05 increments until required chunks <= poolCapacity (fast, deterministic)
  for (let z = safeFloor + 0.05; z <= 3.0; z += 0.05) {
    const rounded = Math.round(z * 100) / 100;
    if (
      calculateRequiredPoolCapacity(
        viewportWidth,
        viewportHeight,
        rounded,
        marginChunks,
        chunkPixelSize
      ) <= safeCap
    ) {
      return rounded;
    }
  }
  return 3.0;
}

export function computeVisibleChunkRange(
  viewLeftPx: number,
  viewTopPx: number,
  viewWidthPx: number,
  viewHeightPx: number,
  worldWidthTiles: number,
  worldHeightTiles: number,
  marginChunks: number = DEFAULT_CHUNK_MARGIN,
  chunkSizeTiles: number = CHUNK_SIZE,
  tileSizePx: number = TILE_SIZE
): ChunkRange {
  const chunkPx = chunkSizeTiles * tileSizePx;
  const maxChunkX = Math.max(0, Math.ceil(worldWidthTiles / chunkSizeTiles) - 1);
  const maxChunkY = Math.max(0, Math.ceil(worldHeightTiles / chunkSizeTiles) - 1);
  const margin = Math.max(0, Math.floor(marginChunks));

  const rawMinCx = Math.floor(viewLeftPx / chunkPx) - margin;
  const rawMaxCx = Math.floor((viewLeftPx + Math.max(0, viewWidthPx)) / chunkPx) + margin;
  const rawMinCy = Math.floor(viewTopPx / chunkPx) - margin;
  const rawMaxCy = Math.floor((viewTopPx + Math.max(0, viewHeightPx)) / chunkPx) + margin;

  const minCx = Math.max(0, Math.min(maxChunkX, rawMinCx));
  const maxCx = Math.max(minCx, Math.min(maxChunkX, rawMaxCx));
  const minCy = Math.max(0, Math.min(maxChunkY, rawMinCy));
  const maxCy = Math.max(minCy, Math.min(maxChunkY, rawMaxCy));

  return { minCx, maxCx, minCy, maxCy };
}

function isCoordInRange(cx: number, cy: number, range: ChunkRange): boolean {
  return cx >= range.minCx && cx <= range.maxCx && cy >= range.minCy && cy <= range.maxCy;
}

function squaredDistance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * Pure, Phaser-independent pool slot tracker:
 * - Fixed capacity (no allocations during camera movement)
 * - Farthest-chunk eviction when all pool slots are busy
 * - Prioritized dirty queue drained at <= MAX_DIRTY_CHUNKS_PER_FRAME
 */
export class ChunkPoolTracker {
  private readonly slots: ChunkSlot[] = [];
  private readonly coordToSlot = new Map<string, ChunkSlot>();
  private readonly dirtyQueue: ChunkSlot[] = [];
  private readonly dirtySet = new Set<number>();

  public constructor(initialCapacity: number) {
    const safeCapacity = Math.max(1, Math.floor(initialCapacity));
    for (let i = 0; i < safeCapacity; i += 1) {
      this.slots.push({
        slotIndex: i,
        cx: 0,
        cy: 0,
        assigned: false,
        dirty: false,
      });
    }
  }

  public getCapacity(): number {
    return this.slots.length;
  }

  public getActiveCount(): number {
    return this.coordToSlot.size;
  }

  public getDirtyQueueLength(): number {
    return this.dirtyQueue.length;
  }

  public getSlots(): readonly ChunkSlot[] {
    return this.slots;
  }

  public getSlotAt(cx: number, cy: number): ChunkSlot | undefined {
    return this.coordToSlot.get(encodeChunkKey(cx, cy));
  }

  public expandCapacity(newCapacity: number): number {
    const target = Math.max(this.slots.length, Math.floor(newCapacity));
    const added = target - this.slots.length;
    for (let i = this.slots.length; i < target; i += 1) {
      this.slots.push({
        slotIndex: i,
        cx: 0,
        cy: 0,
        assigned: false,
        dirty: false,
      });
    }
    return added;
  }

  public reset(): void {
    this.coordToSlot.clear();
    this.dirtyQueue.length = 0;
    this.dirtySet.clear();
    for (const slot of this.slots) {
      slot.assigned = false;
      slot.dirty = false;
      slot.cx = 0;
      slot.cy = 0;
    }
  }

  public markChunkDirty(cx: number, cy: number): boolean {
    const slot = this.coordToSlot.get(encodeChunkKey(cx, cy));
    if (!slot) {
      return false;
    }
    slot.dirty = true;
    this.enqueueDirtySlot(slot);
    return true;
  }

  public syncVisibleRange(
    range: ChunkRange,
    focusCx: number,
    focusCy: number
  ): SyncVisibleResult {
    const missingCoords: ChunkCoord[] = [];

    for (let cy = range.minCy; cy <= range.maxCy; cy += 1) {
      for (let cx = range.minCx; cx <= range.maxCx; cx += 1) {
        if (!this.coordToSlot.has(encodeChunkKey(cx, cy))) {
          missingCoords.push({ cx, cy });
        }
      }
    }

    if (missingCoords.length === 0) {
      return { newlyAssignedSlots: [], evictedCount: 0 };
    }

    // Assign chunks closest to the camera center first so visible terrain resolves first.
    missingCoords.sort(
      (a, b) =>
        squaredDistance(a.cx, a.cy, focusCx, focusCy) -
        squaredDistance(b.cx, b.cy, focusCx, focusCy)
    );

    const newlyAssignedSlots: ChunkSlot[] = [];
    let evictedCount = 0;

    for (const coord of missingCoords) {
      const targetSlot = this.acquireSlot(range, focusCx, focusCy);
      if (!targetSlot) {
        break;
      }

      if (targetSlot.assigned) {
        this.coordToSlot.delete(encodeChunkKey(targetSlot.cx, targetSlot.cy));
        evictedCount += 1;
      }

      targetSlot.cx = coord.cx;
      targetSlot.cy = coord.cy;
      targetSlot.assigned = true;
      targetSlot.dirty = true;

      this.coordToSlot.set(encodeChunkKey(coord.cx, coord.cy), targetSlot);
      this.enqueueDirtySlot(targetSlot);
      newlyAssignedSlots.push(targetSlot);
    }

    return { newlyAssignedSlots, evictedCount };
  }

  public popDirtyBatch(
    maxCount: number = MAX_DIRTY_CHUNKS_PER_FRAME,
    focusCx?: number,
    focusCy?: number
  ): ChunkSlot[] {
    const limit = Math.max(0, Math.floor(maxCount));
    if (limit === 0 || this.dirtyQueue.length === 0) {
      return [];
    }

    if (focusCx !== undefined && focusCy !== undefined && this.dirtyQueue.length > 1) {
      this.dirtyQueue.sort(
        (a, b) =>
          squaredDistance(a.cx, a.cy, focusCx, focusCy) -
          squaredDistance(b.cx, b.cy, focusCx, focusCy)
      );
    }

    const batch: ChunkSlot[] = [];
    while (batch.length < limit && this.dirtyQueue.length > 0) {
      const slot = this.dirtyQueue.shift();
      if (!slot) {
        break;
      }
      this.dirtySet.delete(slot.slotIndex);
      if (!slot.assigned || !slot.dirty) {
        continue;
      }
      slot.dirty = false;
      batch.push(slot);
    }

    return batch;
  }

  private enqueueDirtySlot(slot: ChunkSlot): void {
    if (this.dirtySet.has(slot.slotIndex)) {
      return;
    }
    this.dirtySet.add(slot.slotIndex);
    this.dirtyQueue.push(slot);
  }

  private acquireSlot(
    activeRange: ChunkRange,
    focusCx: number,
    focusCy: number
  ): ChunkSlot | null {
    // 1. Prefer any unassigned slot first.
    for (const slot of this.slots) {
      if (!slot.assigned) {
        return slot;
      }
    }

    // 2. Evict the farthest assigned slot outside activeRange.
    let bestOutside: ChunkSlot | null = null;
    let bestOutsideDist = -1;

    for (const slot of this.slots) {
      if (isCoordInRange(slot.cx, slot.cy, activeRange)) {
        continue;
      }
      const dist = squaredDistance(slot.cx, slot.cy, focusCx, focusCy);
      if (dist > bestOutsideDist) {
        bestOutsideDist = dist;
        bestOutside = slot;
      }
    }

    if (bestOutside) {
      return bestOutside;
    }

    // 3. Fallback: if activeRange itself exceeds pool capacity, evict the globally farthest slot.
    let bestAny: ChunkSlot | null = null;
    let bestAnyDist = -1;
    for (const slot of this.slots) {
      const dist = squaredDistance(slot.cx, slot.cy, focusCx, focusCy);
      if (dist > bestAnyDist) {
        bestAnyDist = dist;
        bestAny = slot;
      }
    }
    return bestAny;
  }
}
