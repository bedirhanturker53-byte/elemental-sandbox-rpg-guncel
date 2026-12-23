import { BLOCK_SOLID_LUT, isBlockSolid } from '../data/BlockRegistry';

export const BIT_TOP = 1;
export const BIT_RIGHT = 2;
export const BIT_BOTTOM = 4;
export const BIT_LEFT = 8;

export interface AutoTileGrid {
  readonly width: number;
  readonly height: number;
  getFg(x: number, y: number): number;
}

export interface ExposedEdges {
  readonly top: boolean;
  readonly right: boolean;
  readonly bottom: boolean;
  readonly left: boolean;
}

export interface ExposedCorners {
  readonly topLeft: boolean;
  readonly topRight: boolean;
  readonly bottomLeft: boolean;
  readonly bottomRight: boolean;
}

/**
 * Returns true if the given foreground block ID participates in 4-bit solid auto-tiling.
 * Non-solid blocks (platforms, ropes, torches, trees, furniture, liquids) do NOT receive terrain edge rims.
 */
export function isAutoTileSolidBlock(blockId: number): boolean {
  return isBlockSolid(blockId);
}

/**
 * Computes the 4-bit cardinal solid neighbor bitmask (0..15) for tile (x, y).
 * Bits: TOP = 1, RIGHT = 2, BOTTOM = 4, LEFT = 8.
 * Out-of-bounds coordinates are treated as solid so world borders stay visually sealed.
 */
export function computeSolidNeighborMask(world: AutoTileGrid, x: number, y: number): number {
  let mask = 0;

  // Top (y - 1)
  if (y <= 0 || isBlockSolid(world.getFg(x, y - 1))) {
    mask |= BIT_TOP;
  }
  // Right (x + 1)
  if (x >= world.width - 1 || isBlockSolid(world.getFg(x + 1, y))) {
    mask |= BIT_RIGHT;
  }
  // Bottom (y + 1)
  if (y >= world.height - 1 || isBlockSolid(world.getFg(x, y + 1))) {
    mask |= BIT_BOTTOM;
  }
  // Left (x - 1)
  if (x <= 0 || isBlockSolid(world.getFg(x - 1, y))) {
    mask |= BIT_LEFT;
  }

  return mask;
}

/**
 * Allocation-free fast path for ChunkPool inner render loop using flat Uint8Array fgBlocks & BLOCK_SOLID_LUT.
 */
export function computeSolidNeighborMaskFast(
  fgBlocks: Uint16Array | Uint8Array,
  worldWidth: number,
  worldHeight: number,
  x: number,
  y: number
): number {
  const lutLen = BLOCK_SOLID_LUT.length;
  const idx = y * worldWidth + x;
  let mask = 0;

  if (y <= 0) {
    mask |= BIT_TOP;
  } else {
    const id = fgBlocks[idx - worldWidth];
    if (id < lutLen && BLOCK_SOLID_LUT[id] === 1) {
      mask |= BIT_TOP;
    }
  }

  if (x >= worldWidth - 1) {
    mask |= BIT_RIGHT;
  } else {
    const id = fgBlocks[idx + 1];
    if (id < lutLen && BLOCK_SOLID_LUT[id] === 1) {
      mask |= BIT_RIGHT;
    }
  }

  if (y >= worldHeight - 1) {
    mask |= BIT_BOTTOM;
  } else {
    const id = fgBlocks[idx + worldWidth];
    if (id < lutLen && BLOCK_SOLID_LUT[id] === 1) {
      mask |= BIT_BOTTOM;
    }
  }

  if (x <= 0) {
    mask |= BIT_LEFT;
  } else {
    const id = fgBlocks[idx - 1];
    if (id < lutLen && BLOCK_SOLID_LUT[id] === 1) {
      mask |= BIT_LEFT;
    }
  }

  return mask;
}

export function isExposedEdge(mask: number): boolean {
  return (mask & 0x0f) !== 15;
}

export function getExposedEdges(mask: number): ExposedEdges {
  return {
    top: (mask & BIT_TOP) === 0,
    right: (mask & BIT_RIGHT) === 0,
    bottom: (mask & BIT_BOTTOM) === 0,
    left: (mask & BIT_LEFT) === 0,
  };
}

export function getExposedCorners(mask: number): ExposedCorners {
  const top = (mask & BIT_TOP) === 0;
  const right = (mask & BIT_RIGHT) === 0;
  const bottom = (mask & BIT_BOTTOM) === 0;
  const left = (mask & BIT_LEFT) === 0;
  return {
    topLeft: top && left,
    topRight: top && right,
    bottomLeft: bottom && left,
    bottomRight: bottom && right,
  };
}
