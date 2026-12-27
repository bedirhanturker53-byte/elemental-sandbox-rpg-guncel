import { BLOCK_ID } from '../data/BlockRegistry';

export type LeafBiomeVariant = 'forest' | 'ash' | 'pine' | 'palm';

export const LEAF_BIOME_VARIANTS: readonly LeafBiomeVariant[] = Object.freeze([
  'forest',
  'ash',
  'pine',
  'palm',
]);

export const LEAF_BIT_TOP = 1;
export const LEAF_BIT_RIGHT = 2;
export const LEAF_BIT_BOTTOM = 4;
export const LEAF_BIT_LEFT = 8;

/**
 * v4.0.1: 4 deterministic coordinate-hashed canopy cluster variants per (biome, mask)
 * to eliminate repeating square tile patterns inside tree crowns.
 */
export const LEAF_VARIATION_COUNT = 4;

export const TRUNK_CANOPY_SHADOW_FRAME_KEY = 'tile_trunk_canopy_shadow';
export const LEAF_TRUNK_JUNCTION_SHADOW_FRAME_KEY = 'tile_leaf_trunk_junction_shadow';

export interface LeafBiomePalette {
  readonly O: string; // Deep silhouette outline (only on exposed outer sky-facing pixels)
  readonly D: string; // Underside / deep canopy shadow
  readonly M: string; // Primary foliage midtone
  readonly L: string; // Sunlit leaf highlight
  readonly H: string; // Bright crest / accent (sun-kissed tip, ember glow, snow frost)
}

export const LEAF_BIOME_PALETTES: Readonly<Record<LeafBiomeVariant, LeafBiomePalette>> =
  Object.freeze({
    forest: Object.freeze({
      O: '#14331d',
      D: '#225431',
      M: '#34833b',
      L: '#5ec252',
      H: '#b6eb4c',
    }),
    ash: Object.freeze({
      O: '#1c1917',
      D: '#2c2623',
      M: '#47403b',
      L: '#ea580c',
      H: '#facc15',
    }),
    pine: Object.freeze({
      O: '#072422',
      D: '#104e49',
      M: '#166f66',
      L: '#2f9e8f',
      H: '#e0f2fe',
    }),
    palm: Object.freeze({
      O: '#144424',
      D: '#1b6b34',
      M: '#28a745',
      L: '#6ee787',
      H: '#bef264',
    }),
  });

export interface TrunkBranchPalette {
  readonly B: string; // Primary bark
  readonly b: string; // Bark shadow
  readonly k: string; // Bark highlight
  readonly D: string; // Overhanging deep leaf
  readonly M: string; // Overhanging mid leaf
  readonly L: string; // Overhanging lit leaf
  readonly S: string; // Deep canopy cast shadow
  readonly s: string; // Soft canopy cast shadow
}

export const TRUNK_BRANCH_PALETTES: Readonly<Record<LeafBiomeVariant, TrunkBranchPalette>> =
  Object.freeze({
    forest: Object.freeze({
      B: '#6d4c3d',
      b: '#4a3228',
      k: '#8b634b',
      D: '#1d4d2a',
      M: '#2e7d32',
      L: '#52b74a',
      S: 'rgba(10, 22, 16, 0.44)',
      s: 'rgba(10, 22, 16, 0.22)',
    }),
    ash: Object.freeze({
      B: '#44403c',
      b: '#292524',
      k: '#57534e',
      D: '#2c2623',
      M: '#47403b',
      L: '#ea580c',
      S: 'rgba(16, 12, 10, 0.48)',
      s: 'rgba(16, 12, 10, 0.24)',
    }),
    pine: Object.freeze({
      B: '#5c4033',
      b: '#3d281f',
      k: '#7c5846',
      D: '#104e49',
      M: '#166f66',
      L: '#2f9e8f',
      S: 'rgba(7, 24, 28, 0.44)',
      s: 'rgba(7, 24, 28, 0.22)',
    }),
    palm: Object.freeze({
      B: '#8d6e4c',
      b: '#644c33',
      k: '#b08e64',
      D: '#1b6b34',
      M: '#28a745',
      L: '#6ee787',
      S: 'rgba(14, 34, 20, 0.40)',
      s: 'rgba(14, 34, 20, 0.20)',
    }),
  });

export function getLeafVariantForBlockId(blockId: number): LeafBiomeVariant | null {
  switch (blockId) {
    case BLOCK_ID.TREE_LEAVES:
      return 'forest';
    case BLOCK_ID.ASH_TREE_LEAVES:
      return 'ash';
    case BLOCK_ID.PINE_TREE_LEAVES:
      return 'pine';
    case BLOCK_ID.PALM_TREE_LEAVES:
      return 'palm';
    default:
      return null;
  }
}

export function getTrunkVariantForBlockId(blockId: number): LeafBiomeVariant | null {
  switch (blockId) {
    case BLOCK_ID.TREE_TRUNK:
      return 'forest';
    case BLOCK_ID.ASH_TREE_TRUNK:
      return 'ash';
    case BLOCK_ID.PINE_TREE_TRUNK:
      return 'pine';
    case BLOCK_ID.PALM_TREE_TRUNK:
      return 'palm';
    default:
      return null;
  }
}

export function isLeafBlockId(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TREE_LEAVES ||
    blockId === BLOCK_ID.ASH_TREE_LEAVES ||
    blockId === BLOCK_ID.PINE_TREE_LEAVES ||
    blockId === BLOCK_ID.PALM_TREE_LEAVES
  );
}

export function isTreeTrunkBlockId(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TREE_TRUNK ||
    blockId === BLOCK_ID.ASH_TREE_TRUNK ||
    blockId === BLOCK_ID.PINE_TREE_TRUNK ||
    blockId === BLOCK_ID.PALM_TREE_TRUNK
  );
}

/**
 * v5.1.2: Returns the tree biome variant if `(tx, ty)` is the bottom-most base trunk tile
 * of a standing tree (i.e. a trunk tile whose immediate tile below is NOT a trunk of the same variant).
 */
export function getTreeBaseVariantAt(
  fgBlocks: Uint16Array | Uint8Array,
  worldWidth: number,
  worldHeight: number,
  tx: number,
  ty: number
): LeafBiomeVariant | null {
  if (tx < 0 || tx >= worldWidth || ty < 0 || ty >= worldHeight) {
    return null;
  }
  const idx = ty * worldWidth + tx;
  const variant = getTrunkVariantForBlockId(fgBlocks[idx]);
  if (variant === null) {
    return null;
  }
  if (ty + 1 < worldHeight) {
    const belowVariant = getTrunkVariantForBlockId(fgBlocks[idx + worldWidth]);
    if (belowVariant === variant) {
      return null;
    }
  }
  return variant;
}

/**
 * v5.1.2: Measures the vertical tile height of a standing tree from its base trunk `(baseTx, baseTy)`
 * upward through consecutive same-variant trunk and canopy leaf tiles.
 */
export function measureTreeHeightTiles(
  fgBlocks: Uint16Array | Uint8Array,
  worldWidth: number,
  worldHeight: number,
  baseTx: number,
  baseTy: number,
  variant: LeafBiomeVariant
): number {
  const maxScan = 16;
  let topTy = baseTy;
  let seenTrunkTop = baseTy;

  // Walk upward through consecutive trunk tiles first
  for (let dy = 1; dy <= maxScan; dy += 1) {
    const y = baseTy - dy;
    if (y < 0) {
      break;
    }
    const fg = fgBlocks[y * worldWidth + baseTx];
    if (getTrunkVariantForBlockId(fg) === variant) {
      seenTrunkTop = y;
      topTy = y;
    } else if (getLeafVariantForBlockId(fg) === variant) {
      topTy = y;
    } else {
      break;
    }
  }

  // Also check 1 tile left/right above trunk top for overhanging canopy peak
  for (let dy = 1; dy <= 5; dy += 1) {
    const y = seenTrunkTop - dy;
    if (y < 0) {
      break;
    }
    let hasLeafRow = false;
    for (let dx = -1; dx <= 1; dx += 1) {
      const x = baseTx + dx;
      if (x < 0 || x >= worldWidth) {
        continue;
      }
      if (getLeafVariantForBlockId(fgBlocks[y * worldWidth + x]) === variant) {
        hasLeafRow = true;
        break;
      }
    }
    if (hasLeafRow) {
      if (y < topTy) {
        topTy = y;
      }
    } else if (y < topTy) {
      break;
    }
  }

  return Math.max(5, Math.min(13, baseTy - topTy + 1));
}

/**
 * Deterministic tile-coordinate variation selector (0..LEAF_VARIATION_COUNT-1)
 * using `(tx * 31 + ty * 17)` so neighboring canopy tiles show rich organic variety.
 */
export function computeLeafVariationIndex(tx: number, ty: number): number {
  const hash = (Math.imul(tx, 31) + Math.imul(ty, 17)) | 0;
  return ((hash % LEAF_VARIATION_COUNT) + LEAF_VARIATION_COUNT) % LEAF_VARIATION_COUNT;
}

export function getLeafFrameKey(
  variant: LeafBiomeVariant,
  mask: number,
  variationIndex: number = 0
): string {
  const safeMask = Math.max(0, Math.min(15, Math.floor(mask)));
  const safeVar =
    ((Math.floor(variationIndex) % LEAF_VARIATION_COUNT) + LEAF_VARIATION_COUNT) %
    LEAF_VARIATION_COUNT;
  if (safeVar === 0) {
    return `tile_leaves_${variant}_${safeMask}`;
  }
  return `tile_leaves_${variant}_${safeMask}_v${safeVar}`;
}

export function getTrunkBranchFrameKey(variant: LeafBiomeVariant): string {
  return `tile_trunk_branch_${variant}`;
}

/**
 * Computes the 4-bit cardinal leaf neighbor mask (0..15) directly from flat fgBlocks array.
 * Bits: Top=1, Right=2, Bottom=4, Left=8.
 */
export function computeLeafNeighborMaskFast(
  fgBlocks: Uint16Array | Uint8Array,
  worldWidth: number,
  worldHeight: number,
  tx: number,
  ty: number
): number {
  let mask = 0;
  const idx = ty * worldWidth + tx;
  if (ty > 0 && isLeafBlockId(fgBlocks[idx - worldWidth])) {
    mask |= LEAF_BIT_TOP;
  }
  if (tx + 1 < worldWidth && isLeafBlockId(fgBlocks[idx + 1])) {
    mask |= LEAF_BIT_RIGHT;
  }
  if (ty + 1 < worldHeight && isLeafBlockId(fgBlocks[idx + worldWidth])) {
    mask |= LEAF_BIT_BOTTOM;
  }
  if (tx > 0 && isLeafBlockId(fgBlocks[idx - 1])) {
    mask |= LEAF_BIT_LEFT;
  }
  return mask;
}

/**
 * Pure helper for unit testing with boolean neighbor flags.
 */
export function computeLeafNeighborMask(
  hasTop: boolean,
  hasRight: boolean,
  hasBottom: boolean,
  hasLeft: boolean
): number {
  return (
    (hasTop ? LEAF_BIT_TOP : 0) |
    (hasRight ? LEAF_BIT_RIGHT : 0) |
    (hasBottom ? LEAF_BIT_BOTTOM : 0) |
    (hasLeft ? LEAF_BIT_LEFT : 0)
  );
}

// v4.0.1: Organic scalloped foliage edge profiles (2-4px natural leafy tufts & notches, zero straight box lines)
const TOP_WAVE_BY_VARIANT: Readonly<Record<LeafBiomeVariant, readonly number[]>> = Object.freeze({
  forest: [3, 2, 1, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 1, 2, 3],
  ash: [3, 2, 2, 1, 2, 1, 0, 0, 1, 2, 1, 1, 2, 2, 2, 3],
  pine: [4, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3, 4],
  palm: [3, 2, 1, 0, 1, 2, 1, 1, 0, 1, 2, 1, 0, 1, 2, 3],
});

const BOTTOM_WAVE_BY_VARIANT: Readonly<Record<LeafBiomeVariant, readonly number[]>> = Object.freeze({
  forest: [12, 13, 14, 15, 14, 13, 14, 15, 15, 14, 13, 14, 15, 14, 13, 12],
  ash: [12, 13, 14, 14, 15, 13, 14, 15, 14, 13, 14, 15, 14, 13, 13, 12],
  pine: [12, 13, 14, 15, 14, 13, 14, 15, 15, 14, 13, 14, 15, 14, 13, 12],
  palm: [12, 14, 15, 13, 14, 15, 13, 14, 15, 13, 14, 15, 13, 14, 13, 12],
});

const SIDE_WAVE_BY_VARIANT: Readonly<Record<LeafBiomeVariant, readonly number[]>> = Object.freeze({
  forest: [3, 2, 1, 1, 0, 1, 2, 1, 0, 1, 1, 2, 1, 1, 2, 3],
  ash: [3, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 1, 2, 1, 2, 3],
  pine: [3, 2, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 1, 2, 2, 3],
  palm: [3, 2, 1, 0, 1, 1, 2, 0, 1, 2, 1, 0, 1, 2, 2, 3],
});

function leafClusterHash(x: number, y: number, seed: number): number {
  let n = ((x * 374761393 + y * 668265263 + seed * 1442695041) | 0) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return (n ^ (n >>> 16)) % 100;
}

/**
 * Generates a deterministic 16x16 organic rounded pixel-art leaf grid for a given biome variant,
 * 4-bit cardinal neighbor mask, and tile-coordinate variation index (0..3).
 *
 * v4.0.1 Guarantees:
 * - mask === 15 (interior): 100% seamless dappled foliage with ZERO transparent pixels and ZERO dark borders.
 * - Connected neighbor edges NEVER draw dark interior outlines so canopies flow as one cohesive mass.
 * - Outer corners where 2 adjacent edges are exposed are generously rounded via circular arc + organic leaf tufts
 *   (zero 90° sharp square corners).
 * - Top exposed edges receive warm sunlit leaf highlights; underside edges receive deeper canopy shading.
 * - Variation index shifts cluster seeds deterministically by `(tx * 31 + ty * 17)` so no flat square repeats occur.
 */
export function buildOrganicLeafPixelGrid(
  variant: LeafBiomeVariant,
  mask: number,
  variationIndex: number = 0
): readonly string[] {
  const safeMask = Math.max(0, Math.min(15, Math.floor(mask)));
  const safeVar =
    ((Math.floor(variationIndex) % LEAF_VARIATION_COUNT) + LEAF_VARIATION_COUNT) %
    LEAF_VARIATION_COUNT;
  const hasTop = (safeMask & LEAF_BIT_TOP) !== 0;
  const hasRight = (safeMask & LEAF_BIT_RIGHT) !== 0;
  const hasBottom = (safeMask & LEAF_BIT_BOTTOM) !== 0;
  const hasLeft = (safeMask & LEAF_BIT_LEFT) !== 0;

  const topWave = TOP_WAVE_BY_VARIANT[variant];
  const botWave = BOTTOM_WAVE_BY_VARIANT[variant];
  const sideWave = SIDE_WAVE_BY_VARIANT[variant];
  const baseVariantSeed =
    variant === 'forest' ? 11 : variant === 'ash' ? 23 : variant === 'pine' ? 37 : 53;
  const variantSeed = baseVariantSeed + safeVar * 41;
  const waveShift = safeVar * 3;

  // Step 1: Build rounded organic occupancy silhouette (true = leaf pixel, false = transparent sky)
  const solid: boolean[][] = Array.from({ length: 16 }, () => new Array<boolean>(16).fill(true));

  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      let inside = true;

      // Subtle variation-shifted edge waviness on middle span while staying seamless at connected borders
      const topLimit = topWave[(x + waveShift) & 15];
      const botLimit = botWave[(x + waveShift) & 15];
      const leftLimit = sideWave[(y + waveShift) & 15];
      const rightLimit = 15 - sideWave[(15 - y + waveShift) & 15];

      // Keep pixels flush at connected neighbor seams so adjacent tiles never open hairline gaps
      const nearConnectedLeft = hasLeft && x <= 1;
      const nearConnectedRight = hasRight && x >= 14;
      const nearConnectedTop = hasTop && y <= 1;
      const nearConnectedBottom = hasBottom && y >= 14;

      if (!hasTop && !nearConnectedLeft && !nearConnectedRight && y < topLimit) {
        inside = false;
      }
      if (!hasBottom && !nearConnectedLeft && !nearConnectedRight && y > botLimit) {
        inside = false;
      }
      if (!hasLeft && !nearConnectedTop && !nearConnectedBottom && x < leftLimit) {
        inside = false;
      }
      if (!hasRight && !nearConnectedTop && !nearConnectedBottom && x > rightLimit) {
        inside = false;
      }

      // v4.0.1 True circular pixel-art corner rounding (radius ~6px) whenever 2 adjacent sides face sky
      // Eliminates sharp 90° blocky corners completely while preserving plump organic leaf puffs.
      if (inside && !hasTop && !hasLeft) {
        const cx = 6.2;
        const cy = 6.2;
        if (x < cx && y < cy) {
          const dx = cx - x;
          const dy = cy - y;
          if (dx * dx + dy * dy > 34) {
            inside = false;
          }
        }
      }
      if (inside && !hasTop && !hasRight) {
        const cx = 9.8;
        const cy = 6.2;
        if (x > cx && y < cy) {
          const dx = x - cx;
          const dy = cy - y;
          if (dx * dx + dy * dy > 34) {
            inside = false;
          }
        }
      }
      if (inside && !hasBottom && !hasLeft) {
        const cx = 6.0;
        const cy = 9.8;
        if (x < cx && y > cy) {
          const dx = cx - x;
          const dy = y - cy;
          if (dx * dx + dy * dy > 31) {
            inside = false;
          }
        }
      }
      if (inside && !hasBottom && !hasRight) {
        const cx = 10.0;
        const cy = 9.8;
        if (x > cx && y > cy) {
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy > 31) {
            inside = false;
          }
        }
      }

      // Isolated canopy tuft (mask === 0): lush oval crown puff with scalloped edge
      if (inside && !hasTop && !hasBottom && !hasLeft && !hasRight) {
        const dx = (x - 7.5) * 1.02;
        const dy = (y - 7.5) * 1.08;
        if (dx * dx + dy * dy > 54) {
          inside = false;
        }
      }

      solid[y][x] = inside;
    }
  }

  // Helper that treats connected neighbor borders as occupied so interior seams NEVER get dark outlines
  const isOccupied = (x: number, y: number): boolean => {
    if (y < 0) return hasTop;
    if (y > 15) return hasBottom;
    if (x < 0) return hasLeft;
    if (x > 15) return hasRight;
    return solid[y][x];
  };

  // Step 2: Paint organic 5-tone leaf puffs + soft sky-facing contour ONLY on exposed outer edges
  const rows: string[] = [];
  for (let y = 0; y < 16; y += 1) {
    let row = '';
    for (let x = 0; x < 16; x += 1) {
      if (!solid[y][x]) {
        row += '.';
        continue;
      }

      const exposedTop = !isOccupied(x, y - 1);
      const exposedBottom = !isOccupied(x, y + 1);
      const exposedLeft = !isOccupied(x - 1, y);
      const exposedRight = !isOccupied(x + 1, y);

      if (exposedTop || exposedBottom || exposedLeft || exposedRight) {
        // Pine snow-capped upper rim stays bright frost on top crest instead of dark outline
        if (variant === 'pine' && exposedTop && !exposedBottom && y <= 5) {
          row += 'H';
        } else if (exposedTop && !exposedBottom && (variant === 'forest' || variant === 'palm') && (x + safeVar) % 5 === 0) {
          // Soft sunlit leaf-tip highlight dots break up hard outlines along the upper sky crest
          row += 'D';
        } else {
          row += 'O';
        }
        continue;
      }

      // Organic overlapping leaf-puff shading (varied across 4 coordinate hash seeds, seamless across edges)
      const cx = ((x + safeVar) >> 1) + ((y + safeVar) % 4 >= 2 ? 1 : 0);
      const cy = (y + (safeVar >> 1)) >> 1;
      const clusterNoise = leafClusterHash(cx, cy, variantSeed);
      const fineNoise = leafClusterHash(x, y, variantSeed + 13);

      const topLimit = topWave[(x + waveShift) & 15];
      const botLimit = botWave[(x + waveShift) & 15];
      const nearTopSky = !hasTop && y <= topLimit + 4;
      const nearBottomSky = !hasBottom && y >= botLimit - 4;
      const upperCrownBand = !hasTop && y <= topLimit + 6;
      const lowerCrownBand = !hasBottom && y >= botLimit - 6;

      if (variant === 'pine' && !hasTop && y <= topLimit + 3 && fineNoise < 64) {
        row += 'H';
      } else if (nearTopSky) {
        // Sunlit top crown clusters
        if (clusterNoise < 42 || fineNoise < 26) {
          row += 'H';
        } else if (clusterNoise < 84) {
          row += 'L';
        } else {
          row += 'M';
        }
      } else if (nearBottomSky) {
        // Deep underside canopy shadow
        if (clusterNoise < 64) {
          row += 'D';
        } else if (clusterNoise < 92) {
          row += 'M';
        } else {
          row += 'L';
        }
      } else if (upperCrownBand) {
        // Transition from sunlit top to lush mid-canopy
        if (clusterNoise < 20) {
          row += 'H';
        } else if (clusterNoise < 66) {
          row += 'L';
        } else if (clusterNoise < 90) {
          row += 'M';
        } else {
          row += 'D';
        }
      } else if (lowerCrownBand) {
        // Transition from mid-canopy to shaded underside
        if (clusterNoise < 42) {
          row += 'D';
        } else if (clusterNoise < 82) {
          row += 'M';
        } else {
          row += 'L';
        }
      } else {
        // Rich dappled interior leaf clusters (zero flat tiling)
        if (variant === 'ash' && fineNoise < 10) {
          row += 'H'; // Glowing ember spark inside volcanic ash canopy
        } else if (variant === 'ash' && clusterNoise < 24) {
          row += 'L'; // Warm ember vein
        } else if (clusterNoise < 26) {
          row += 'D';
        } else if (clusterNoise < 68) {
          row += 'M';
        } else if (clusterNoise < 92) {
          row += 'L';
        } else {
          row += 'H';
        }
      }
    }
    rows.push(row);
  }

  return rows;
}

/**
 * Subtle canopy underside cast-shadow overlay drawn on top of any tree trunk tile directly beneath leaves (v3.4.1).
 */
export const TRUNK_CANOPY_SHADOW_ROWS: readonly string[] = Object.freeze([
  '....SSSSSSSS....',
  '....SssSSssS....',
  '....s..ss..s....',
  '.....s....s.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

export const TRUNK_CANOPY_SHADOW_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  S: 'rgba(10, 18, 16, 0.42)',
  s: 'rgba(10, 18, 16, 0.22)',
});

/**
 * v4.0.1: Organic trunk-to-canopy top branch & leaf overhang overlay drawn on trunk tiles
 * directly beneath foliage, creating a natural forked-branch join instead of a sharp cut.
 */
export const TRUNK_BRANCH_TRANSITION_ROWS: readonly string[] = Object.freeze([
  '..DDMMDDDDMMDD..',
  '.DMLbBBbbBBbLMD.',
  '..DbBbkBBkbBbD..',
  '...bBSSSSSSBbd..'.replace('d', 'b'),
  '....bSssSSsb....',
  '.....s..ss......',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

/**
 * v4.0.1: Extra deep canopy shading applied on leaf tiles sitting directly above a tree trunk
 * so the inner crown around the trunk feels lush and volumetric.
 */
export const LEAF_TRUNK_JUNCTION_SHADOW_ROWS: readonly string[] = Object.freeze([
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '.....ssssss.....',
  '....sSSSSSSs....',
  '...sSSSSSSSSs...',
  '...SSSSSSSSSS...',
  '....SSSSSSSS....',
  '.....SSSSSS.....',
]);

export const LEAF_TRUNK_JUNCTION_SHADOW_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  S: 'rgba(8, 20, 14, 0.30)',
  s: 'rgba(8, 20, 14, 0.14)',
});
