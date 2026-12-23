import type { LayerBounds, WorldLayer, WorldSize } from '../data/types';

export const MAX_LIQUID_LEVEL = 8;
const LAVA_BLOCK_ID = 10;
const WATER_BLOCK_ID = 11;

export const WORLD_DIMENSIONS: Readonly<
  Record<WorldSize, { readonly width: number; readonly height: number }>
> = Object.freeze({
  small: Object.freeze({ width: 800, height: 300 }),
  medium: Object.freeze({ width: 1600, height: 500 }),
  large: Object.freeze({ width: 2400, height: 650 }),
});

export const WORLD_LAYERS: readonly WorldLayer[] = Object.freeze([
  'sky',
  'surface',
  'underground',
  'deep_caverns',
  'lava_world',
]);

export function computeLayerBounds(height: number): Readonly<Record<WorldLayer, LayerBounds>> {
  const skyEnd = Math.floor(height * 0.15);
  const surfaceEnd = Math.floor(height * 0.35);
  const undergroundEnd = Math.floor(height * 0.6);
  const deepCavernsEnd = Math.floor(height * 0.85);

  return Object.freeze({
    sky: Object.freeze({ startY: 0, endY: skyEnd }),
    surface: Object.freeze({ startY: skyEnd, endY: surfaceEnd }),
    underground: Object.freeze({ startY: surfaceEnd, endY: undergroundEnd }),
    deep_caverns: Object.freeze({ startY: undergroundEnd, endY: deepCavernsEnd }),
    lava_world: Object.freeze({ startY: deepCavernsEnd, endY: height }),
  });
}

/**
 * Pure TypedArray world storage (zero JS objects per tile).
 */
export class WorldData {
  public readonly size: WorldSize;
  public readonly width: number;
  public readonly height: number;
  public readonly tileCount: number;
  public readonly fgBlocks: Uint16Array;
  public readonly bgWalls: Uint16Array;
  public readonly lightMap: Uint8Array;
  public readonly biomeMap: Uint8Array;
  public readonly fogMap: Uint8Array;
  public readonly liquidLevels: Uint8Array;
  private readonly layerBounds: Readonly<Record<WorldLayer, LayerBounds>>;

  public constructor(
    size: WorldSize = 'medium',
    customDimensions?: { readonly width: number; readonly height: number }
  ) {
    const dims = customDimensions ?? WORLD_DIMENSIONS[size];
    this.size = size;
    this.width = dims.width;
    this.height = dims.height;
    this.tileCount = this.width * this.height;

    this.fgBlocks = new Uint16Array(this.tileCount);
    this.bgWalls = new Uint16Array(this.tileCount);
    this.lightMap = new Uint8Array(this.tileCount);
    this.biomeMap = new Uint8Array(this.tileCount);
    // Bit-packed fog of war: 1 bit per block
    this.fogMap = new Uint8Array(Math.ceil(this.tileCount / 8));
    // Volumetric liquid fill level: 0 (empty) .. 8 (full block)
    this.liquidLevels = new Uint8Array(this.tileCount);
    this.layerBounds = computeLayerBounds(this.height);
  }

  public inBounds(x: number, y: number): boolean {
    return (
      Number.isInteger(x) &&
      Number.isInteger(y) &&
      x >= 0 &&
      x < this.width &&
      y >= 0 &&
      y < this.height
    );
  }

  public getIndex(x: number, y: number): number {
    return y * this.width + x;
  }

  public getFg(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.fgBlocks[y * this.width + x];
  }

  public setFg(x: number, y: number, blockId: number, liquidLevel?: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const idx = y * this.width + x;
    const masked = blockId & 0xffff;
    this.fgBlocks[idx] = masked;
    if (masked === WATER_BLOCK_ID || masked === LAVA_BLOCK_ID) {
      const resolvedLevel =
        liquidLevel !== undefined && Number.isFinite(liquidLevel)
          ? Math.max(0, Math.min(MAX_LIQUID_LEVEL, Math.floor(liquidLevel)))
          : MAX_LIQUID_LEVEL;
      this.liquidLevels[idx] = resolvedLevel;
    } else {
      this.liquidLevels[idx] = 0;
    }
  }

  public getLiquidLevel(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.liquidLevels[y * this.width + x];
  }

  public setLiquidLevel(x: number, y: number, level: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const clamped = Number.isFinite(level)
      ? Math.max(0, Math.min(MAX_LIQUID_LEVEL, Math.floor(level)))
      : 0;
    this.liquidLevels[y * this.width + x] = clamped;
  }

  /**
   * Synchronizes liquidLevels with fgBlocks without mutating fgBlocks/checksums.
   * Ensures any WATER/LAVA tile written directly to fgBlocks (e.g. during world generation)
   * receives MAX_LIQUID_LEVEL (8) while preserving valid partial levels (1..7) and zeroing non-liquids.
   */
  public syncLiquidLevelsFromBlocks(): number {
    const fg = this.fgBlocks;
    const lvls = this.liquidLevels;
    const len = this.tileCount;
    let synced = 0;

    for (let i = 0; i < len; i += 1) {
      const id = fg[i];
      if (id === WATER_BLOCK_ID || id === LAVA_BLOCK_ID) {
        if (lvls[i] === 0) {
          lvls[i] = MAX_LIQUID_LEVEL;
          synced += 1;
        } else if (lvls[i] > MAX_LIQUID_LEVEL) {
          lvls[i] = MAX_LIQUID_LEVEL;
          synced += 1;
        }
      } else if (lvls[i] !== 0) {
        lvls[i] = 0;
        synced += 1;
      }
    }

    return synced;
  }

  public getBg(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.bgWalls[y * this.width + x];
  }

  public setBg(x: number, y: number, wallId: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    this.bgWalls[y * this.width + x] = wallId & 0xffff;
  }

  public getLight(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.lightMap[y * this.width + x];
  }

  public setLight(x: number, y: number, lightLevel: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    this.lightMap[y * this.width + x] = lightLevel & 0xff;
  }

  public getSkyLight(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return (this.lightMap[y * this.width + x] >>> 4) & 0x0f;
  }

  public setSkyLight(x: number, y: number, val: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const clamped = Math.max(0, Math.min(15, Math.floor(val)));
    const idx = y * this.width + x;
    this.lightMap[idx] = (this.lightMap[idx] & 0x0f) | (clamped << 4);
  }

  public getBlockLight(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.lightMap[y * this.width + x] & 0x0f;
  }

  public setBlockLight(x: number, y: number, val: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const clamped = Math.max(0, Math.min(15, Math.floor(val)));
    const idx = y * this.width + x;
    this.lightMap[idx] = (this.lightMap[idx] & 0xf0) | clamped;
  }

  public getEffectiveLight(x: number, y: number, skyFactor: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    const packed = this.lightMap[y * this.width + x];
    const safeFactor = Math.max(0, Math.min(1, skyFactor));
    const sky = ((packed >>> 4) & 0x0f) * safeFactor;
    const block = packed & 0x0f;
    return sky > block ? sky : block;
  }

  public getBiome(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.biomeMap[y * this.width + x];
  }

  public setBiome(x: number, y: number, biomeId: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    this.biomeMap[y * this.width + x] = biomeId & 0xff;
  }

  public getBiomeId(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return this.biomeMap[y * this.width + x] & 0x0f;
  }

  public getElementIntensity(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return 0;
    }
    return (this.biomeMap[y * this.width + x] >>> 4) & 0x0f;
  }

  public setBiomeCell(x: number, y: number, biomeId: number, intensity: number): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const b = biomeId & 0x0f;
    const clampedIntensity = Math.max(0, Math.min(15, Math.floor(intensity)));
    this.biomeMap[y * this.width + x] = (clampedIntensity << 4) | b;
  }

  public isFogRevealed(x: number, y: number): boolean {
    if (!this.inBounds(x, y)) {
      return false;
    }
    const index = y * this.width + x;
    const byteIndex = index >>> 3;
    const bitMask = 1 << (index & 7);
    return (this.fogMap[byteIndex] & bitMask) !== 0;
  }

  public setFogRevealed(x: number, y: number, revealed: boolean): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    const index = y * this.width + x;
    const byteIndex = index >>> 3;
    const bitMask = 1 << (index & 7);
    if (revealed) {
      this.fogMap[byteIndex] |= bitMask;
    } else {
      this.fogMap[byteIndex] &= ~bitMask;
    }
  }

  public getLayerBounds(): Readonly<Record<WorldLayer, LayerBounds>> {
    return this.layerBounds;
  }

  public getLayerAtY(y: number): WorldLayer {
    const clampedY = Math.max(0, Math.min(this.height - 1, Math.floor(y)));
    if (clampedY < this.layerBounds.sky.endY) {
      return 'sky';
    }
    if (clampedY < this.layerBounds.surface.endY) {
      return 'surface';
    }
    if (clampedY < this.layerBounds.underground.endY) {
      return 'underground';
    }
    if (clampedY < this.layerBounds.deep_caverns.endY) {
      return 'deep_caverns';
    }
    return 'lava_world';
  }

  public getMemoryBytes(): number {
    return (
      this.fgBlocks.byteLength +
      this.bgWalls.byteLength +
      this.lightMap.byteLength +
      this.biomeMap.byteLength +
      this.fogMap.byteLength +
      this.liquidLevels.byteLength
    );
  }

  /**
   * Fast dual-lane 32-bit FNV-1a checksum over fgBlocks and bgWalls for determinism verification.
   */
  public computeChecksum(): string {
    const prime = 0x01000193;
    let fgHash = 0x811c9dc5;
    let bgHash = 0x811c9dc5;

    fgHash = Math.imul(fgHash ^ this.width, prime) >>> 0;
    fgHash = Math.imul(fgHash ^ this.height, prime) >>> 0;
    bgHash = Math.imul(bgHash ^ this.height, prime) >>> 0;
    bgHash = Math.imul(bgHash ^ this.width, prime) >>> 0;

    const fg = this.fgBlocks;
    const bg = this.bgWalls;
    const len = this.tileCount;

    for (let i = 0; i < len; i += 1) {
      fgHash = Math.imul(fgHash ^ fg[i], prime) >>> 0;
      bgHash = Math.imul(bgHash ^ bg[i], prime) >>> 0;
    }

    const fgHex = fgHash.toString(16).toUpperCase().padStart(8, '0');
    const bgHex = bgHash.toString(16).toUpperCase().padStart(8, '0');
    return `${fgHex}-${bgHex}`;
  }
}
