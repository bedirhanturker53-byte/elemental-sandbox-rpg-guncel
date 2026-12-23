import type { BlockDeltaOp, BlockLayer, ChunkDeltaEntry } from '../data/types';
import { CHUNK_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';

export const CHUNK_OVERRIDE_THRESHOLD = 256;
export const CHUNK_TILE_COUNT = CHUNK_SIZE * CHUNK_SIZE; // 1024

/**
 * Encodes an integer tile buffer using [value, runLength, ...] run-length pairs.
 */
export function encodeRLE(data: ArrayLike<number>): number[] {
  const len = data.length;
  if (len === 0) {
    return [];
  }

  const encoded: number[] = [];
  let currentVal = data[0] & 0xffff;
  let runLen = 1;

  for (let i = 1; i < len; i += 1) {
    const val = data[i] & 0xffff;
    if (val === currentVal) {
      runLen += 1;
    } else {
      encoded.push(currentVal, runLen);
      currentVal = val;
      runLen = 1;
    }
  }
  encoded.push(currentVal, runLen);
  return encoded;
}

/**
 * Decodes [value, runLength, ...] pairs back into a Uint16Array of expectedLength.
 */
export function decodeRLE(
  rle: readonly number[],
  expectedLength: number = CHUNK_TILE_COUNT
): Uint16Array {
  if (rle.length % 2 !== 0) {
    throw new Error(`Invalid RLE payload length (${rle.length}): must be even.`);
  }

  const output = new Uint16Array(expectedLength);
  let cursor = 0;

  for (let i = 0; i < rle.length; i += 2) {
    const val = rle[i] & 0xffff;
    const count = Math.floor(rle[i + 1]);
    if (!Number.isFinite(count) || count <= 0) {
      throw new Error(`Invalid RLE run length at index ${i + 1}: ${rle[i + 1]}`);
    }
    if (cursor + count > expectedLength) {
      throw new Error(
        `RLE payload overflow: attempted to write ${cursor + count} > ${expectedLength}`
      );
    }
    output.fill(val, cursor, cursor + count);
    cursor += count;
  }

  if (cursor !== expectedLength) {
    throw new Error(
      `RLE decoded length mismatch: expected ${expectedLength}, got ${cursor}`
    );
  }

  return output;
}

interface ChunkChangeBucket {
  readonly cx: number;
  readonly cy: number;
  readonly ops: Map<string, BlockDeltaOp>;
  readonly changedTileCoords: Set<number>;
  forcedOverride: boolean;
}

function chunkBucketKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function opKey(lx: number, ly: number, layer: BlockLayer): string {
  return `${lx},${ly},${layer}`;
}

/**
 * Hybrid WorldDelta tracker:
 * - Stores sparse block deltas per 32x32 chunk.
 * - Converts a chunk to full ChunkOverride when > 256 unique tiles in that chunk changed.
 * - Uses conditional RLE ('override_rle') ONLY when both encoded arrays are strictly shorter than 1024;
 *   otherwise keeps 'override_raw'.
 */
export class WorldDeltaTracker {
  private readonly chunks = new Map<string, ChunkChangeBucket>();

  public recordChange(
    x: number,
    y: number,
    layer: BlockLayer,
    newBlockId: number,
    liquidLevel?: number
  ): void {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0) {
      return;
    }

    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    const key = chunkBucketKey(cx, cy);

    let bucket = this.chunks.get(key);
    if (!bucket) {
      bucket = {
        cx,
        cy,
        ops: new Map<string, BlockDeltaOp>(),
        changedTileCoords: new Set<number>(),
        forcedOverride: false,
      };
      this.chunks.set(key, bucket);
    }

    const clampedLiquid =
      layer === 'fg' && liquidLevel !== undefined && Number.isFinite(liquidLevel)
        ? Math.max(0, Math.min(8, Math.floor(liquidLevel)))
        : undefined;

    bucket.ops.set(opKey(lx, ly, layer), {
      lx,
      ly,
      layer,
      blockId: newBlockId & 0xffff,
      ...(clampedLiquid !== undefined && clampedLiquid >= 1 && clampedLiquid <= 7
        ? { liquidLevel: clampedLiquid }
        : {}),
    });
    bucket.changedTileCoords.add(ly * CHUNK_SIZE + lx);
  }

  public getModifiedChunkCount(): number {
    return this.chunks.size;
  }

  public getTotalDeltaOpsCount(): number {
    let total = 0;
    for (const bucket of this.chunks.values()) {
      total += bucket.forcedOverride ? CHUNK_TILE_COUNT : bucket.ops.size;
    }
    return total;
  }

  public exportEntries(world: WorldData): ChunkDeltaEntry[] {
    const entries: ChunkDeltaEntry[] = [];

    for (const bucket of this.chunks.values()) {
      const shouldOverride =
        bucket.forcedOverride || bucket.changedTileCoords.size > CHUNK_OVERRIDE_THRESHOLD;

      const baseX = bucket.cx * CHUNK_SIZE;
      const baseY = bucket.cy * CHUNK_SIZE;

      if (!shouldOverride) {
        const changes: BlockDeltaOp[] = [];
        for (const op of bucket.ops.values()) {
          if (op.layer === 'fg') {
            const wx = baseX + op.lx;
            const wy = baseY + op.ly;
            const liveLevel = world.inBounds(wx, wy)
              ? world.getLiquidLevel(wx, wy)
              : (op.liquidLevel ?? 0);
            if (liveLevel >= 1 && liveLevel <= 7) {
              changes.push({
                lx: op.lx,
                ly: op.ly,
                layer: op.layer,
                blockId: op.blockId,
                liquidLevel: liveLevel,
              });
              continue;
            }
          }
          changes.push({
            lx: op.lx,
            ly: op.ly,
            layer: op.layer,
            blockId: op.blockId,
          });
        }
        entries.push({
          cx: bucket.cx,
          cy: bucket.cy,
          mode: 'delta',
          changes,
        });
        continue;
      }

      const fgRaw = new Array<number>(CHUNK_TILE_COUNT).fill(0);
      const bgRaw = new Array<number>(CHUNK_TILE_COUNT).fill(0);
      const liquidRaw = new Array<number>(CHUNK_TILE_COUNT).fill(0);
      let hasPartialLiquid = false;

      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        const wy = baseY + ly;
        if (wy < 0 || wy >= world.height) {
          continue;
        }
        const rowOffset = ly * CHUNK_SIZE;
        for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
          const wx = baseX + lx;
          if (wx < 0 || wx >= world.width) {
            continue;
          }
          const idx = rowOffset + lx;
          fgRaw[idx] = world.getFg(wx, wy);
          bgRaw[idx] = world.getBg(wx, wy);
          const lvl = world.getLiquidLevel(wx, wy);
          liquidRaw[idx] = lvl;
          if (lvl >= 1 && lvl <= 7) {
            hasPartialLiquid = true;
          }
        }
      }

      const fgRle = encodeRLE(fgRaw);
      const bgRle = encodeRLE(bgRaw);

      if (fgRle.length < CHUNK_TILE_COUNT && bgRle.length < CHUNK_TILE_COUNT) {
        const liquidRle = hasPartialLiquid ? encodeRLE(liquidRaw) : undefined;
        entries.push({
          cx: bucket.cx,
          cy: bucket.cy,
          mode: 'override_rle',
          fgRle,
          bgRle,
          ...(liquidRle ? { liquidRle } : {}),
        });
      } else {
        entries.push({
          cx: bucket.cx,
          cy: bucket.cy,
          mode: 'override_raw',
          fg: fgRaw,
          bg: bgRaw,
          ...(hasPartialLiquid ? { liquid: liquidRaw } : {}),
        });
      }
    }

    entries.sort((a, b) => (a.cy !== b.cy ? a.cy - b.cy : a.cx - b.cx));
    return entries;
  }

  /**
   * Re-hydrates tracker state from loaded ChunkDeltaEntry records so subsequent saves retain prior world edits.
   */
  public loadFromEntries(entries: readonly ChunkDeltaEntry[]): void {
    this.chunks.clear();

    for (const entry of entries) {
      const key = chunkBucketKey(entry.cx, entry.cy);
      const bucket: ChunkChangeBucket = {
        cx: entry.cx,
        cy: entry.cy,
        ops: new Map<string, BlockDeltaOp>(),
        changedTileCoords: new Set<number>(),
        forcedOverride: entry.mode !== 'delta',
      };

      if (entry.mode === 'delta') {
        for (const op of entry.changes) {
          bucket.ops.set(opKey(op.lx, op.ly, op.layer), { ...op });
          bucket.changedTileCoords.add(op.ly * CHUNK_SIZE + op.lx);
        }
      }

      this.chunks.set(key, bucket);
    }
  }

  public clear(): void {
    this.chunks.clear();
  }
}

/**
 * Applies saved sparse delta and full chunk override (raw or RLE) entries onto a freshly generated WorldData.
 */
export function applyDeltaToWorld(
  world: WorldData,
  entries: readonly ChunkDeltaEntry[]
): number {
  let appliedChunks = 0;

  for (const entry of entries) {
    const baseX = entry.cx * CHUNK_SIZE;
    const baseY = entry.cy * CHUNK_SIZE;

    if (entry.mode === 'delta') {
      for (const op of entry.changes) {
        const wx = baseX + op.lx;
        const wy = baseY + op.ly;
        if (!world.inBounds(wx, wy)) {
          continue;
        }
        if (op.layer === 'fg') {
          world.setFg(wx, wy, op.blockId, op.liquidLevel);
        } else {
          world.setBg(wx, wy, op.blockId);
        }
      }
      appliedChunks += 1;
      continue;
    }

    const fgData =
      entry.mode === 'override_rle'
        ? decodeRLE(entry.fgRle, CHUNK_TILE_COUNT)
        : entry.fg;
    const bgData =
      entry.mode === 'override_rle'
        ? decodeRLE(entry.bgRle, CHUNK_TILE_COUNT)
        : entry.bg;
    const liquidData =
      entry.mode === 'override_rle'
        ? entry.liquidRle
          ? decodeRLE(entry.liquidRle, CHUNK_TILE_COUNT)
          : null
        : (entry.liquid ?? null);

    for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
      const wy = baseY + ly;
      if (wy < 0 || wy >= world.height) {
        continue;
      }
      const rowOffset = ly * CHUNK_SIZE;
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const wx = baseX + lx;
        if (wx < 0 || wx >= world.width) {
          continue;
        }
        const idx = rowOffset + lx;
        if (idx < fgData.length) {
          const explicitLiquid =
            liquidData && idx < liquidData.length ? liquidData[idx] : undefined;
          world.setFg(wx, wy, fgData[idx], explicitLiquid);
        }
        if (idx < bgData.length) {
          world.setBg(wx, wy, bgData[idx]);
        }
      }
    }
    appliedChunks += 1;
  }

  return appliedChunks;
}
