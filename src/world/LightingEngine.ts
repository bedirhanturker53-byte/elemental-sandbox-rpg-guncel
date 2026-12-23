import {
  BLOCK_ID,
  BLOCK_LIGHT_EMISSION_LUT,
  BLOCK_TRANSPARENT_LUT,
} from '../data/BlockRegistry';
import type { WorldData } from './WorldData';

export const MAX_LIGHT_LEVEL = 15;
const SKY_SOLID_ATTENUATION = 3;
const SKY_TRANSPARENT_ATTENUATION = 1;
const BLOCK_SOLID_ATTENUATION = 2;
const BLOCK_TRANSPARENT_ATTENUATION = 1;

/**
 * Returns true if the given tile receives meaningful sky exposure (not sheltered under a solid cave roof).
 */
export function isTileSkyExposed(world: WorldData, tileX: number, tileY: number): boolean {
  return world.getSkyLight(tileX, tileY) > 2;
}

/**
 * Computes effective tile light [0..15] combining skyLight (scaled by skyFactor), static blockLight,
 * and optional dynamic player/held-torch light. Sky-occluded cave tiles (skyLight === 0) strictly
 * evaluate to 0 when unlit regardless of ambient night skyFactor.
 */
export function computeEffectiveTileLight(
  skyLight: number,
  blockLight: number,
  skyFactor: number,
  dynamicLight: number = 0
): number {
  const clampedSkyFactor = Math.max(0, Math.min(1, skyFactor));
  const effSky = skyLight > 0 ? skyLight * clampedSkyFactor : 0;
  const eff = Math.max(effSky, blockLight, dynamicLight);
  return Math.max(0, Math.min(MAX_LIGHT_LEVEL, eff));
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Reusable flat typed queue to keep BFS lighting allocation-free across world rebuilds and region updates.
 */
class FlatIndexQueue {
  private buffer: Int32Array;
  private head = 0;
  private tail = 0;

  public constructor(initialCapacity: number = 65536) {
    this.buffer = new Int32Array(initialCapacity);
  }

  public reset(): void {
    this.head = 0;
    this.tail = 0;
  }

  public ensureCapacity(minCapacity: number): void {
    if (this.buffer.length >= minCapacity) {
      return;
    }
    let nextSize = this.buffer.length;
    while (nextSize < minCapacity) {
      nextSize *= 2;
    }
    const nextBuf = new Int32Array(nextSize);
    nextBuf.set(this.buffer.subarray(this.head, this.tail), 0);
    this.tail -= this.head;
    this.head = 0;
    this.buffer = nextBuf;
  }

  public push(value: number): void {
    if (this.tail >= this.buffer.length) {
      if (this.head > 0) {
        const len = this.tail - this.head;
        this.buffer.copyWithin(0, this.head, this.tail);
        this.head = 0;
        this.tail = len;
      }
      if (this.tail >= this.buffer.length) {
        this.ensureCapacity(this.buffer.length * 2);
      }
    }
    this.buffer[this.tail] = value;
    this.tail += 1;
  }

  public isEmpty(): boolean {
    return this.head >= this.tail;
  }

  public pop(): number {
    const val = this.buffer[this.head];
    this.head += 1;
    return val;
  }
}

const skyQueue = new FlatIndexQueue(131072);
const blockQueue = new FlatIndexQueue(131072);

function isTransparent(blockId: number): boolean {
  return blockId === 0 || (blockId < BLOCK_TRANSPARENT_LUT.length && BLOCK_TRANSPARENT_LUT[blockId] === 1);
}

function getEmission(blockId: number): number {
  return blockId < BLOCK_LIGHT_EMISSION_LUT.length ? BLOCK_LIGHT_EMISSION_LUT[blockId] : 0;
}

function propagateSkyBfs(
  world: WorldData,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): void {
  const width = world.width;
  const fg = world.fgBlocks;
  const lightMap = world.lightMap;

  while (!skyQueue.isEmpty()) {
    const idx = skyQueue.pop();
    const curSky = (lightMap[idx] >>> 4) & 0x0f;
    if (curSky <= 1) {
      continue;
    }

    const x = idx % width;
    const y = (idx - x) / width;

    // Left
    if (x > minX) {
      const nIdx = idx - 1;
      const step = isTransparent(fg[nIdx]) ? SKY_TRANSPARENT_ATTENUATION : SKY_SOLID_ATTENUATION;
      const nextSky = curSky - step;
      if (nextSky > ((lightMap[nIdx] >>> 4) & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0x0f) | (nextSky << 4);
        if (nextSky > 1) {
          skyQueue.push(nIdx);
        }
      }
    }
    // Right
    if (x < maxX) {
      const nIdx = idx + 1;
      const step = isTransparent(fg[nIdx]) ? SKY_TRANSPARENT_ATTENUATION : SKY_SOLID_ATTENUATION;
      const nextSky = curSky - step;
      if (nextSky > ((lightMap[nIdx] >>> 4) & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0x0f) | (nextSky << 4);
        if (nextSky > 1) {
          skyQueue.push(nIdx);
        }
      }
    }
    // Up
    if (y > minY) {
      const nIdx = idx - width;
      const step = isTransparent(fg[nIdx]) ? SKY_TRANSPARENT_ATTENUATION : SKY_SOLID_ATTENUATION;
      const nextSky = curSky - step;
      if (nextSky > ((lightMap[nIdx] >>> 4) & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0x0f) | (nextSky << 4);
        if (nextSky > 1) {
          skyQueue.push(nIdx);
        }
      }
    }
    // Down
    if (y < maxY) {
      const nIdx = idx + width;
      const step = isTransparent(fg[nIdx]) ? SKY_TRANSPARENT_ATTENUATION : SKY_SOLID_ATTENUATION;
      const nextSky = curSky - step;
      if (nextSky > ((lightMap[nIdx] >>> 4) & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0x0f) | (nextSky << 4);
        if (nextSky > 1) {
          skyQueue.push(nIdx);
        }
      }
    }
  }
}

function propagateBlockBfs(
  world: WorldData,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): void {
  const width = world.width;
  const fg = world.fgBlocks;
  const lightMap = world.lightMap;

  while (!blockQueue.isEmpty()) {
    const idx = blockQueue.pop();
    const curBlock = lightMap[idx] & 0x0f;
    if (curBlock <= 1) {
      continue;
    }

    const x = idx % width;
    const y = (idx - x) / width;

    // Left
    if (x > minX) {
      const nIdx = idx - 1;
      const step = isTransparent(fg[nIdx]) ? BLOCK_TRANSPARENT_ATTENUATION : BLOCK_SOLID_ATTENUATION;
      const nextBlock = curBlock - step;
      if (nextBlock > (lightMap[nIdx] & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0xf0) | nextBlock;
        if (nextBlock > 1) {
          blockQueue.push(nIdx);
        }
      }
    }
    // Right
    if (x < maxX) {
      const nIdx = idx + 1;
      const step = isTransparent(fg[nIdx]) ? BLOCK_TRANSPARENT_ATTENUATION : BLOCK_SOLID_ATTENUATION;
      const nextBlock = curBlock - step;
      if (nextBlock > (lightMap[nIdx] & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0xf0) | nextBlock;
        if (nextBlock > 1) {
          blockQueue.push(nIdx);
        }
      }
    }
    // Up
    if (y > minY) {
      const nIdx = idx - width;
      const step = isTransparent(fg[nIdx]) ? BLOCK_TRANSPARENT_ATTENUATION : BLOCK_SOLID_ATTENUATION;
      const nextBlock = curBlock - step;
      if (nextBlock > (lightMap[nIdx] & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0xf0) | nextBlock;
        if (nextBlock > 1) {
          blockQueue.push(nIdx);
        }
      }
    }
    // Down
    if (y < maxY) {
      const nIdx = idx + width;
      const step = isTransparent(fg[nIdx]) ? BLOCK_TRANSPARENT_ATTENUATION : BLOCK_SOLID_ATTENUATION;
      const nextBlock = curBlock - step;
      if (nextBlock > (lightMap[nIdx] & 0x0f)) {
        lightMap[nIdx] = (lightMap[nIdx] & 0xf0) | nextBlock;
        if (nextBlock > 1) {
          blockQueue.push(nIdx);
        }
      }
    }
  }
}

function hasAnyTransparentNeighbor(
  fg: Uint16Array,
  width: number,
  height: number,
  x: number,
  y: number,
  idx: number
): boolean {
  if (x > 0 && isTransparent(fg[idx - 1])) return true;
  if (x + 1 < width && isTransparent(fg[idx + 1])) return true;
  if (y > 0 && isTransparent(fg[idx - width])) return true;
  if (y + 1 < height && isTransparent(fg[idx + width])) return true;
  return false;
}

/**
 * Computes full-world 0..15 skyLight (upper nibble) and blockLight (lower nibble) in world.lightMap.
 * Returns elapsed time in milliseconds.
 */
export function computeWorldLighting(world: WorldData): number {
  const t0 = nowMs();
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const lightMap = world.lightMap;

  lightMap.fill(0);
  skyQueue.reset();
  blockQueue.reset();

  // Pass 1: Direct top-down sunlight column beams
  for (let x = 0; x < width; x += 1) {
    let sky = MAX_LIGHT_LEVEL;
    for (let y = 0; y < height; y += 1) {
      const idx = y * width + x;
      const fgId = fg[idx];
      if (!isTransparent(fgId)) {
        // Seed the tile immediately above the surface so sunlight bleeds softly into surface crust & caves
        if (y > 0 && sky > 1) {
          skyQueue.push(idx - width);
        }
        break;
      }

      if (fgId === BLOCK_ID.WATER) {
        sky = Math.max(0, sky - 1);
      }

      if (sky <= 0) {
        break;
      }

      lightMap[idx] = sky << 4;
    }
  }

  // Enqueue sunlit tiles bordering lower-lit horizontal neighbors (overhangs & cave mouths)
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const curSky = (lightMap[idx] >>> 4) & 0x0f;
      if (curSky <= 1) {
        continue;
      }
      const leftDark = x > 0 && ((lightMap[idx - 1] >>> 4) & 0x0f) < curSky - 1;
      const rightDark = x + 1 < width && ((lightMap[idx + 1] >>> 4) & 0x0f) < curSky - 1;
      if (leftDark || rightDark) {
        skyQueue.push(idx);
      }
    }
  }

  propagateSkyBfs(world, 0, 0, width - 1, height - 1);

  // Pass 2: Seed all block light emitters (Lava, Crystals, Torches, glowing ores)
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const emit = getEmission(fg[idx]);
      if (emit === 0) {
        continue;
      }
      lightMap[idx] = (lightMap[idx] & 0xf0) | emit;
      if (emit > BLOCK_SOLID_ATTENUATION || (emit > 1 && hasAnyTransparentNeighbor(fg, width, height, x, y, idx))) {
        blockQueue.push(idx);
      }
    }
  }

  propagateBlockBfs(world, 0, 0, width - 1, height - 1);

  return Math.round((nowMs() - t0) * 100) / 100;
}

/**
 * Recomputes skyLight and blockLight within a localized region (expanded by MAX_LIGHT_LEVEL).
 * Ready for Phase 3.1 dynamic block mining/placing without full-world lighting stalls.
 */
export function recomputeRegion(
  world: WorldData,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): number {
  const t0 = nowMs();
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const lightMap = world.lightMap;

  const rx0 = Math.max(0, Math.min(width - 1, Math.floor(Math.min(minX, maxX)) - MAX_LIGHT_LEVEL));
  const rx1 = Math.max(0, Math.min(width - 1, Math.floor(Math.max(minX, maxX)) + MAX_LIGHT_LEVEL));
  const ry0 = Math.max(0, Math.min(height - 1, Math.floor(Math.min(minY, maxY)) - MAX_LIGHT_LEVEL));
  const ry1 = Math.max(0, Math.min(height - 1, Math.floor(Math.max(minY, maxY)) + MAX_LIGHT_LEVEL));

  skyQueue.reset();
  blockQueue.reset();

  // Clear interior of expanded region (keep 1-tile outer rim to seed inward light cleanly)
  const innerX0 = rx0 > 0 ? rx0 + 1 : 0;
  const innerX1 = rx1 < width - 1 ? rx1 - 1 : width - 1;
  const innerY0 = ry0 > 0 ? ry0 + 1 : 0;
  const innerY1 = ry1 < height - 1 ? ry1 - 1 : height - 1;

  for (let y = innerY0; y <= innerY1; y += 1) {
    const rowOffset = y * width;
    for (let x = innerX0; x <= innerX1; x += 1) {
      lightMap[rowOffset + x] = 0;
    }
  }

  // Re-cast vertical sky beams for columns [rx0..rx1] down to ry1
  for (let x = rx0; x <= rx1; x += 1) {
    let sky = MAX_LIGHT_LEVEL;
    for (let y = 0; y <= ry1; y += 1) {
      const idx = y * width + x;
      const fgId = fg[idx];
      if (!isTransparent(fgId)) {
        if (y >= ry0 && y > 0 && sky > 1) {
          skyQueue.push(idx - width);
        }
        break;
      }
      if (fgId === BLOCK_ID.WATER) {
        sky = Math.max(0, sky - 1);
      }
      if (sky <= 0) {
        break;
      }
      if (y >= ry0) {
        lightMap[idx] = (lightMap[idx] & 0x0f) | (sky << 4);
      }
    }
  }

  // Seed outer rim + emitters inside [rx0..rx1] x [ry0..ry1]
  for (let y = ry0; y <= ry1; y += 1) {
    const rowOffset = y * width;
    for (let x = rx0; x <= rx1; x += 1) {
      const idx = rowOffset + x;
      const isBorder = x === rx0 || x === rx1 || y === ry0 || y === ry1;

      const curSky = (lightMap[idx] >>> 4) & 0x0f;
      if (curSky > 1) {
        if (
          isBorder ||
          (x > rx0 && ((lightMap[idx - 1] >>> 4) & 0x0f) < curSky - 1) ||
          (x < rx1 && ((lightMap[idx + 1] >>> 4) & 0x0f) < curSky - 1)
        ) {
          skyQueue.push(idx);
        }
      }

      const emit = getEmission(fg[idx]);
      if (emit > 0) {
        if (emit > (lightMap[idx] & 0x0f)) {
          lightMap[idx] = (lightMap[idx] & 0xf0) | emit;
        }
        if (emit > 1) {
          blockQueue.push(idx);
        }
      } else if (isBorder && (lightMap[idx] & 0x0f) > 1) {
        blockQueue.push(idx);
      }
    }
  }

  propagateSkyBfs(world, rx0, ry0, rx1, ry1);
  propagateBlockBfs(world, rx0, ry0, rx1, ry1);

  return Math.round((nowMs() - t0) * 100) / 100;
}
