import { eventBus } from '../core/EventBus';
import type { BucketContents } from '../data/types';
import type { WorldDeltaTracker } from '../storage/WorldDeltaTracker';
import type { ChunkPool } from '../world/ChunkPool';
import { recomputeRegion } from '../world/LightingEngine';
import { CHUNK_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';
import {
  enqueueLiquidNeighbors,
  LIQUID_MAX_STEPS_PER_TICK,
  LIQUID_TICK_INTERVAL_MS,
  stepLocalLiquidSimulation,
  useBucketOnTile,
  type BucketUseResult,
  type LiquidTileChange,
} from '../world/liquidLogic';
import { LOCAL_LIGHTING_RADIUS } from './worldInteractionLogic';

export interface LiquidSystemCallbacks {
  readonly onObsidianFormed?: (x: number, y: number) => void;
}

export class LiquidSystem {
  private world: WorldData;
  private readonly chunkPool: ChunkPool;
  private readonly deltaTracker: WorldDeltaTracker;
  private readonly callbacks: LiquidSystemCallbacks;

  private readonly activeQueue = new Set<number>();
  private tickAccumulatorMs = 0;
  private tickParity = 0;

  constructor(
    world: WorldData,
    chunkPool: ChunkPool,
    deltaTracker: WorldDeltaTracker,
    callbacks: LiquidSystemCallbacks = {}
  ) {
    this.world = world;
    this.chunkPool = chunkPool;
    this.deltaTracker = deltaTracker;
    this.callbacks = callbacks;
  }

  public setWorld(world: WorldData): void {
    this.world = world;
    this.activeQueue.clear();
    this.tickAccumulatorMs = 0;
    this.tickParity = 0;
  }

  public clearQueue(): void {
    this.activeQueue.clear();
    this.tickAccumulatorMs = 0;
  }

  public getActiveQueueSize(): number {
    return this.activeQueue.size;
  }

  public notifyTileChanged(tileX: number, tileY: number): void {
    enqueueLiquidNeighbors(this.world, this.activeQueue, tileX, tileY);
  }

  public useBucket(
    tileX: number,
    tileY: number,
    bucketContents: BucketContents
  ): BucketUseResult {
    const result = useBucketOnTile(
      this.world,
      tileX,
      tileY,
      bucketContents,
      this.activeQueue
    );

    if (result.ok) {
      this.applyVisualAndPersistenceUpdates(result.changedTiles, result.obsidianFormed);
    }
    return result;
  }

  public update(deltaMs: number): void {
    if (this.activeQueue.size === 0) {
      this.tickAccumulatorMs = 0;
      return;
    }

    this.tickAccumulatorMs += deltaMs;
    if (this.tickAccumulatorMs < LIQUID_TICK_INTERVAL_MS) {
      return;
    }

    this.tickAccumulatorMs -= LIQUID_TICK_INTERVAL_MS;
    if (this.tickAccumulatorMs > LIQUID_TICK_INTERVAL_MS) {
      this.tickAccumulatorMs = 0;
    }

    const result = stepLocalLiquidSimulation(
      this.world,
      this.activeQueue,
      LIQUID_MAX_STEPS_PER_TICK,
      this.tickParity
    );
    this.tickParity += 1;

    if (result.changedTiles.length > 0 || result.obsidianFormed.length > 0) {
      this.applyVisualAndPersistenceUpdates(result.changedTiles, result.obsidianFormed);
    }
  }

  private applyVisualAndPersistenceUpdates(
    changedTiles: readonly LiquidTileChange[],
    obsidianFormed: readonly { readonly x: number; readonly y: number }[]
  ): void {
    if (changedTiles.length === 0 && obsidianFormed.length === 0) {
      return;
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    for (const change of changedTiles) {
      this.deltaTracker.recordChange(change.x, change.y, 'fg', change.newId, change.newLevel);
      this.chunkPool.markTileDirty(change.x, change.y);
      if (change.x < minX) minX = change.x;
      if (change.x > maxX) maxX = change.x;
      if (change.y < minY) minY = change.y;
      if (change.y > maxY) maxY = change.y;
    }

    if (Number.isFinite(minX) && Number.isFinite(maxX)) {
      const pad = LOCAL_LIGHTING_RADIUS;
      const clampedMinX = Math.max(0, minX - pad);
      const clampedMaxX = Math.min(this.world.width - 1, maxX + pad);
      const clampedMinY = Math.max(0, minY - pad);
      const clampedMaxY = Math.min(this.world.height - 1, maxY + pad);

      recomputeRegion(this.world, clampedMinX, clampedMinY, clampedMaxX, clampedMaxY);

      const minCx = Math.floor(clampedMinX / CHUNK_SIZE);
      const maxCx = Math.floor(clampedMaxX / CHUNK_SIZE);
      const minCy = Math.floor(clampedMinY / CHUNK_SIZE);
      const maxCy = Math.floor(clampedMaxY / CHUNK_SIZE);
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        for (let cx = minCx; cx <= maxCx; cx += 1) {
          this.chunkPool.markChunkDirty(cx, cy);
        }
      }
    }

    for (const obs of obsidianFormed) {
      this.callbacks.onObsidianFormed?.(obs.x, obs.y);
      eventBus.emit('OBSIDIAN_FORMED', { x: obs.x, y: obs.y });
    }
  }
}
