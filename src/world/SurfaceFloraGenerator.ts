import { BLOCK_ID } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import type { WorldGenerationResult } from '../data/types';
import {
  planBiomeTreeBlocks,
  planTreeBlocks,
  type PlannedTreeTile,
  type TreeSpecies,
} from '../systems/treeLogic';
import { PRNG } from './PRNG';
import type { WorldData } from './WorldData';
import { generateClusteredTreePositions } from './worldNaturalnessLogic';

export interface ProtectedBoundsRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface SurfaceFloraOptions {
  readonly skipColumns?: ReadonlySet<number>;
  readonly skipTiles?: ReadonlySet<number>;
  readonly protectedBounds?: ReadonlyArray<ProtectedBoundsRect>;
}

export interface SurfaceFloraResult {
  readonly treeCount: number;
  readonly bushCount: number;
  readonly decorCount?: number;
}

interface PlannedTree {
  readonly x: number;
  readonly groundY: number;
  readonly height: number;
  readonly species: TreeSpecies;
  readonly canopyVariant: 0 | 1 | 2;
  readonly useV3Layout: boolean;
}

interface PlannedDecor {
  readonly x: number;
  readonly groundY: number;
  readonly blockId: number;
}

const SPAWN_CLEAR_HALF_WIDTH = 2;
const MIN_TREE_SPACING_TILES = 6;
const MIN_BUSH_SPACING_TILES = 3;
const STARTER_VIEW_MIN_OFFSET = 6;
const STARTER_VIEW_MAX_OFFSET = 28;
const GUARANTEED_STARTER_OFFSETS: readonly number[] = Object.freeze([
  -7,
  8,
  -15,
  16,
  -23,
  24,
  -11,
  12,
  -19,
  20,
]);

function isTileInsideProtectedBounds(
  x: number,
  y: number,
  boundsList: ReadonlyArray<ProtectedBoundsRect> | undefined
): boolean {
  if (!boundsList || boundsList.length === 0) {
    return false;
  }
  for (const rect of boundsList) {
    if (
      x >= rect.minX - 1 &&
      x <= rect.maxX + 1 &&
      y >= rect.minY - 1 &&
      y <= rect.maxY + 1
    ) {
      return true;
    }
  }
  return false;
}

function findSurfaceGrassY(
  world: WorldData,
  x: number,
  surfaceStartY: number,
  surfaceEndY: number
): number {
  if (x < 4 || x >= world.width - 4) {
    return -1;
  }
  const scanStart = Math.max(8, surfaceStartY);
  const scanEnd = Math.min(world.height - 4, surfaceEndY);

  for (let y = scanStart; y < scanEnd; y += 1) {
    const fg = world.getFg(x, y);
    if (fg === BLOCK_ID.AIR) {
      continue;
    }
    if (fg === BLOCK_ID.GRASS) {
      return y;
    }
    return -1;
  }
  return -1;
}

function findAnyNaturalSurfaceY(
  world: WorldData,
  x: number,
  surfaceStartY: number,
  surfaceEndY: number
): { readonly y: number; readonly groundBlockId: number } | null {
  if (x < 4 || x >= world.width - 4) {
    return null;
  }
  const scanStart = Math.max(8, surfaceStartY);
  const scanEnd = Math.min(world.height - 4, surfaceEndY);

  for (let y = scanStart; y < scanEnd; y += 1) {
    const fg = world.getFg(x, y);
    if (fg === BLOCK_ID.AIR) {
      continue;
    }
    if (
      fg === BLOCK_ID.GRASS ||
      fg === BLOCK_ID.DIRT ||
      fg === BLOCK_ID.SAND ||
      fg === BLOCK_ID.VOLCANIC_ROCK ||
      fg === BLOCK_ID.STONE
    ) {
      return { y, groundBlockId: fg };
    }
    return null;
  }
  return null;
}

function isFloraEligibleBiome(biomeNumericId: number): boolean {
  return (
    biomeNumericId === BIOME_NUMERIC_ID.STARTER_FOREST ||
    biomeNumericId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS ||
    biomeNumericId === BIOME_NUMERIC_ID.WATER_COAST
  );
}

function getPlannedTreeTiles(tree: PlannedTree): readonly PlannedTreeTile[] {
  if (tree.useV3Layout) {
    return planBiomeTreeBlocks(
      tree.x,
      tree.groundY - 1,
      tree.height,
      tree.species,
      tree.canopyVariant
    );
  }
  return planTreeBlocks(tree.x, tree.groundY - 1, tree.height);
}

function canFitTreeOnCleanTerrain(
  world: WorldData,
  trunkX: number,
  groundY: number,
  height: number,
  species: TreeSpecies,
  canopyVariant: 0 | 1 | 2,
  useV3Layout: boolean,
  expectedGroundBlocks: readonly number[]
): boolean {
  const baseY = groundY - 1;
  if (baseY - height - 4 < 2) {
    return false;
  }
  const groundFg = world.getFg(trunkX, groundY);
  if (!expectedGroundBlocks.includes(groundFg)) {
    return false;
  }

  const planned = useV3Layout
    ? planBiomeTreeBlocks(trunkX, baseY, height, species, canopyVariant)
    : planTreeBlocks(trunkX, baseY, height);
  for (const tile of planned) {
    if (!world.inBounds(tile.x, tile.y)) {
      return false;
    }
    if (world.getFg(tile.x, tile.y) !== BLOCK_ID.AIR) {
      return false;
    }
  }
  return true;
}

function isFarEnoughFromPlannedTrees(
  x: number,
  plannedTreeXs: readonly number[],
  minSpacing: number = MIN_TREE_SPACING_TILES
): boolean {
  for (const existingX of plannedTreeXs) {
    if (Math.abs(x - existingX) < minSpacing) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministic Surface Flora Generator (v1.0.1 + v2.5.0 rich multi-biome v3 flora).
 * Runs strictly AFTER generateWorld() and carveDungeonsIntoWorld(), and BEFORE applyDeltaToWorld().
 * Legacy worlds (worldGenVersion <= 2) execute the exact original v1.0.1 algorithm.
 */
export function generateSurfaceFlora(
  world: WorldData,
  worldResult: WorldGenerationResult,
  options?: SurfaceFloraOptions
): SurfaceFloraResult {
  const isV3World = (worldResult.metadata.worldGenVersion ?? 2) >= 3;
  const isV5World = (worldResult.metadata.worldGenVersion ?? 2) >= 5;
  const rng = new PRNG(worldResult.metadata.seed).fork(
    isV5World ? 'surface_flora_v280' : isV3World ? 'surface_flora_v250' : 'surface_flora_v101'
  );
  const surfaceBounds = world.getLayerBounds().surface;
  const spawnX = worldResult.spawnTile.x;

  // Precompute surface grass Y per column (and full natural surface info for v3)
  const surfaceGrassY = new Int32Array(world.width).fill(-1);
  const surfaceAnyY = new Int32Array(world.width).fill(-1);
  const surfaceGroundBlock = new Uint16Array(world.width);
  const surfaceBiome = new Uint8Array(world.width);

  for (let x = 4; x < world.width - 4; x += 1) {
    if (isV3World) {
      const hit = findAnyNaturalSurfaceY(world, x, surfaceBounds.startY, surfaceBounds.endY);
      if (hit) {
        const biomeId = world.getBiomeId(x, hit.y);
        surfaceAnyY[x] = hit.y;
        surfaceGroundBlock[x] = hit.groundBlockId;
        surfaceBiome[x] = biomeId;
        if (hit.groundBlockId === BLOCK_ID.GRASS && isFloraEligibleBiome(biomeId)) {
          surfaceGrassY[x] = hit.y;
        }
      }
    } else {
      const gy = findSurfaceGrassY(world, x, surfaceBounds.startY, surfaceBounds.endY);
      if (gy > 0) {
        const biomeId = world.getBiomeId(x, gy);
        if (isFloraEligibleBiome(biomeId)) {
          surfaceGrassY[x] = gy;
        }
      }
    }
  }

  const plannedTrees: PlannedTree[] = [];
  const plannedTreeXs: number[] = [];
  const occupiedColumns = new Set<number>();

  const registerPlannedTree = (
    x: number,
    groundY: number,
    height: number,
    species: TreeSpecies = 'forest',
    canopyVariant: 0 | 1 | 2 = 0,
    useV3Layout: boolean = false,
    expectedGroundBlocks: readonly number[] = [BLOCK_ID.GRASS],
    minSpacing: number = MIN_TREE_SPACING_TILES
  ): boolean => {
    if (Math.abs(x - spawnX) <= SPAWN_CLEAR_HALF_WIDTH) {
      return false;
    }
    if (!isFarEnoughFromPlannedTrees(x, plannedTreeXs, minSpacing)) {
      return false;
    }
    if (
      !canFitTreeOnCleanTerrain(
        world,
        x,
        groundY,
        height,
        species,
        canopyVariant,
        useV3Layout,
        expectedGroundBlocks
      )
    ) {
      return false;
    }
    plannedTrees.push({ x, groundY, height, species, canopyVariant, useV3Layout });
    plannedTreeXs.push(x);
    occupiedColumns.add(x);
    return true;
  };

  // Pass 1: Guarantee at least 4 natural trees in the opening starter viewport (spawnX ± 6..28)
  for (const offset of GUARANTEED_STARTER_OFFSETS) {
    const targetX = spawnX + offset;
    const height = isV3World ? rng.nextInt(5, 8) : rng.nextInt(5, 6);
    const variant = (isV3World ? rng.nextInt(0, 2) : 0) as 0 | 1 | 2;
    const searchOffsets = [0, -1, 1, -2, 2];
    for (const nudge of searchOffsets) {
      const cx = targetX + nudge;
      if (cx < 6 || cx >= world.width - 6) {
        continue;
      }
      const dist = Math.abs(cx - spawnX);
      if (dist < STARTER_VIEW_MIN_OFFSET || dist > STARTER_VIEW_MAX_OFFSET) {
        continue;
      }
      const gy = surfaceGrassY[cx];
      if (gy <= 0) {
        continue;
      }
      if (registerPlannedTree(cx, gy, height, 'forest', variant, isV3World)) {
        break;
      }
    }
  }

  // Pass 2: Deterministic biome trees across the full world surface
  if (isV5World) {
    // v2.8.0 World Gen v5: Natural 2-4 tree grove clusters separated by open meadow/bush clearings
    const clusteredTrees = generateClusteredTreePositions(6, world.width - 7, rng, {
      minClusterSize: 2,
      maxClusterSize: 4,
      intraGroveMin: 4,
      intraGroveMax: 7,
      clearingGapMin: 12,
      clearingGapMax: 24,
      minHeight: 5,
      maxHeight: 9,
    });

    for (const candidate of clusteredTrees) {
      const nudges = [0, -1, 1];
      for (const nudge of nudges) {
        const x = candidate.x + nudge;
        if (x < 6 || x >= world.width - 6 || Math.abs(x - spawnX) <= SPAWN_CLEAR_HALF_WIDTH) {
          continue;
        }
        const sy = surfaceAnyY[x];
        if (sy <= 0) {
          continue;
        }
        const biomeId = surfaceBiome[x];
        const groundFg = surfaceGroundBlock[x];
        let placed = false;

        if (biomeId === BIOME_NUMERIC_ID.STARTER_FOREST && groundFg === BLOCK_ID.GRASS) {
          placed = registerPlannedTree(
            x,
            sy,
            candidate.height,
            'forest',
            candidate.canopyVariant,
            true,
            [BLOCK_ID.GRASS],
            4
          );
        } else if (biomeId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS && groundFg === BLOCK_ID.GRASS) {
          placed = registerPlannedTree(
            x,
            sy,
            Math.min(8, candidate.height),
            'forest',
            candidate.canopyVariant,
            true,
            [BLOCK_ID.GRASS],
            5
          );
        } else if (
          biomeId === BIOME_NUMERIC_ID.FIRE_VOLCANIC &&
          groundFg === BLOCK_ID.VOLCANIC_ROCK
        ) {
          placed = registerPlannedTree(
            x,
            sy,
            Math.min(8, candidate.height),
            'ash',
            candidate.canopyVariant,
            true,
            [BLOCK_ID.VOLCANIC_ROCK],
            6
          );
        } else if (biomeId === BIOME_NUMERIC_ID.WATER_COAST) {
          if (groundFg === BLOCK_ID.SAND) {
            placed = registerPlannedTree(
              x,
              sy,
              Math.max(6, Math.min(8, candidate.height)),
              'palm',
              candidate.canopyVariant,
              true,
              [BLOCK_ID.SAND],
              5
            );
          } else if (groundFg === BLOCK_ID.GRASS) {
            placed = registerPlannedTree(
              x,
              sy,
              Math.min(7, candidate.height),
              'forest',
              candidate.canopyVariant,
              true,
              [BLOCK_ID.GRASS],
              5
            );
          }
        }

        if (placed) {
          break;
        }
      }
    }
  } else {
    for (let x = 6; x < world.width - 6; x += 1) {
      if (Math.abs(x - spawnX) <= SPAWN_CLEAR_HALF_WIDTH) {
        continue;
      }

      if (!isV3World) {
        const gy = surfaceGrassY[x];
        if (gy <= 0) {
          continue;
        }
        const biomeId = world.getBiomeId(x, gy);
        const roll = rng.nextFloat();
        const height = rng.nextInt(4, 7);

        let spawnChance = 0.24;
        if (biomeId === BIOME_NUMERIC_ID.STARTER_FOREST) {
          spawnChance = 0.62;
        } else if (biomeId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
          spawnChance = 0.42;
        } else if (biomeId === BIOME_NUMERIC_ID.WATER_COAST) {
          spawnChance = 0.22;
        }

        if (roll < spawnChance) {
          registerPlannedTree(x, gy, height, 'forest', 0, false);
        }
        continue;
      }

      // v2.5.0 Multi-biome varied trees
      const sy = surfaceAnyY[x];
      if (sy <= 0) {
        continue;
      }
      const biomeId = surfaceBiome[x];
      const groundFg = surfaceGroundBlock[x];
      const roll = rng.nextFloat();
      const variant = rng.nextInt(0, 2) as 0 | 1 | 2;

      if (biomeId === BIOME_NUMERIC_ID.STARTER_FOREST && groundFg === BLOCK_ID.GRASS) {
        const height = rng.nextInt(5, 9);
        if (roll < 0.66) {
          registerPlannedTree(x, sy, height, 'forest', variant, true, [BLOCK_ID.GRASS], 6);
        }
      } else if (biomeId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS && groundFg === BLOCK_ID.GRASS) {
        const height = rng.nextInt(5, 8);
        if (roll < 0.44) {
          registerPlannedTree(x, sy, height, 'forest', variant, true, [BLOCK_ID.GRASS], 7);
        }
      } else if (biomeId === BIOME_NUMERIC_ID.FIRE_VOLCANIC && groundFg === BLOCK_ID.VOLCANIC_ROCK) {
        const height = rng.nextInt(5, 8);
        if (roll < 0.30) {
          registerPlannedTree(x, sy, height, 'ash', variant, true, [BLOCK_ID.VOLCANIC_ROCK], 9);
        }
      } else if (biomeId === BIOME_NUMERIC_ID.WATER_COAST) {
        if (groundFg === BLOCK_ID.SAND) {
          const height = rng.nextInt(6, 8);
          if (roll < 0.34) {
            registerPlannedTree(x, sy, height, 'palm', variant, true, [BLOCK_ID.SAND], 8);
          }
        } else if (groundFg === BLOCK_ID.GRASS) {
          const height = rng.nextInt(5, 7);
          if (roll < 0.24) {
            registerPlannedTree(x, sy, height, 'forest', variant, true, [BLOCK_ID.GRASS], 7);
          }
        }
      }
    }
  }

  // Pass 3: Plan Wild Bushes (guaranteeing several visible near spawn + across surface)
  const plannedDecor: PlannedDecor[] = [];
  let lastBushX = -999;

  const tryPlanBushAt = (x: number): boolean => {
    if (x < 5 || x >= world.width - 5) {
      return false;
    }
    if (Math.abs(x - spawnX) <= SPAWN_CLEAR_HALF_WIDTH) {
      return false;
    }
    if (occupiedColumns.has(x)) {
      return false;
    }
    if (Math.abs(x - lastBushX) < MIN_BUSH_SPACING_TILES) {
      return false;
    }
    const gy = surfaceGrassY[x];
    if (gy <= 0) {
      return false;
    }
    if (world.getFg(x, gy - 1) !== BLOCK_ID.AIR) {
      return false;
    }
    plannedDecor.push({ x, groundY: gy, blockId: BLOCK_ID.WILD_BUSH });
    occupiedColumns.add(x);
    lastBushX = x;
    return true;
  };

  // Guaranteed starter bushes near spawn view
  for (const offset of [-5, 5, -12, 12, -20, 20]) {
    for (const nudge of [0, 1, -1]) {
      if (tryPlanBushAt(spawnX + offset + nudge)) {
        break;
      }
    }
  }

  lastBushX = -999;
  for (let x = 5; x < world.width - 5; x += 1) {
    const gy = surfaceGrassY[x];
    if (gy <= 0) {
      continue;
    }
    const biomeId = world.getBiomeId(x, gy);
    const roll = rng.nextFloat();
    let bushChance = 0.12;
    if (biomeId === BIOME_NUMERIC_ID.STARTER_FOREST) {
      bushChance = 0.18;
    } else if (biomeId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
      bushChance = 0.13;
    } else if (biomeId === BIOME_NUMERIC_ID.WATER_COAST) {
      bushChance = 0.08;
    }
    if (roll < bushChance) {
      tryPlanBushAt(x);
    }
  }

  // Pass 3b (v2.5.0 only): Rich ground flora & surface decor across all non-frost biomes
  if (isV3World) {
    // Guarantee lively flowers & tall grass near starter spawn (outside ±2 spawn clear zone)
    const starterFlowerOffsets: ReadonlyArray<readonly [number, number]> = [
      [-4, BLOCK_ID.WILD_FLOWER_RED],
      [4, BLOCK_ID.WILD_FLOWER_BLUE],
      [-9, BLOCK_ID.TALL_GRASS],
      [9, BLOCK_ID.TALL_GRASS],
      [-14, BLOCK_ID.FOREST_MUSHROOM],
      [14, BLOCK_ID.WILD_FLOWER_RED],
      [-18, BLOCK_ID.WILD_FLOWER_BLUE],
      [18, BLOCK_ID.MOSSY_ROCK],
    ];
    for (const [offset, blockId] of starterFlowerOffsets) {
      for (const nudge of [0, 1, -1]) {
        const cx = spawnX + offset + nudge;
        if (
          cx < 5 ||
          cx >= world.width - 5 ||
          Math.abs(cx - spawnX) <= SPAWN_CLEAR_HALF_WIDTH ||
          occupiedColumns.has(cx)
        ) {
          continue;
        }
        const gy = surfaceGrassY[cx];
        if (gy > 0 && world.getFg(cx, gy - 1) === BLOCK_ID.AIR) {
          plannedDecor.push({ x: cx, groundY: gy, blockId });
          occupiedColumns.add(cx);
          break;
        }
      }
    }

    for (let x = 5; x < world.width - 5; x += 1) {
      if (Math.abs(x - spawnX) <= SPAWN_CLEAR_HALF_WIDTH || occupiedColumns.has(x)) {
        continue;
      }
      const sy = surfaceAnyY[x];
      if (sy <= 0 || world.getFg(x, sy - 1) !== BLOCK_ID.AIR) {
        continue;
      }
      const biomeId = surfaceBiome[x];
      const groundFg = surfaceGroundBlock[x];
      const roll = rng.nextFloat();

      if (
        (biomeId === BIOME_NUMERIC_ID.STARTER_FOREST ||
          biomeId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) &&
        groundFg === BLOCK_ID.GRASS
      ) {
        let decorId = 0;
        if (roll < 0.16) {
          decorId = BLOCK_ID.TALL_GRASS;
        } else if (roll < 0.24) {
          decorId = BLOCK_ID.WILD_FLOWER_RED;
        } else if (roll < 0.31) {
          decorId = BLOCK_ID.WILD_FLOWER_BLUE;
        } else if (roll < 0.36) {
          decorId = BLOCK_ID.FOREST_MUSHROOM;
        } else if (roll < 0.40) {
          decorId = BLOCK_ID.MOSSY_ROCK;
        }
        if (decorId !== 0) {
          plannedDecor.push({ x, groundY: sy, blockId: decorId });
          occupiedColumns.add(x);
        }
      } else if (biomeId === BIOME_NUMERIC_ID.FIRE_VOLCANIC && groundFg === BLOCK_ID.VOLCANIC_ROCK) {
        if (roll < 0.14) {
          plannedDecor.push({ x, groundY: sy, blockId: BLOCK_ID.EMBER_BLOOM });
          occupiedColumns.add(x);
        } else if (roll < 0.26) {
          plannedDecor.push({ x, groundY: sy, blockId: BLOCK_ID.VOLCANIC_SPIRE });
          occupiedColumns.add(x);
        }
      } else if (biomeId === BIOME_NUMERIC_ID.WATER_COAST) {
        if (groundFg === BLOCK_ID.SAND && roll < 0.18) {
          plannedDecor.push({ x, groundY: sy, blockId: BLOCK_ID.COASTAL_REEDS });
          occupiedColumns.add(x);
        } else if (groundFg === BLOCK_ID.GRASS && roll < 0.16) {
          plannedDecor.push({
            x,
            groundY: sy,
            blockId: roll < 0.09 ? BLOCK_ID.TALL_GRASS : BLOCK_ID.WILD_FLOWER_BLUE,
          });
          occupiedColumns.add(x);
        }
      }
    }
  }

  // Pass 4: Stamp planned trees & flora into WorldData, honoring skipColumns, skipTiles, and protectedBounds
  const skipColumns = options?.skipColumns;
  const skipTiles = options?.skipTiles;
  const protectedBounds = options?.protectedBounds;

  let treeCount = 0;
  for (const tree of plannedTrees) {
    if (skipColumns?.has(tree.x)) {
      continue;
    }
    const tiles = getPlannedTreeTiles(tree);
    let blocked = false;
    for (const tile of tiles) {
      const packed = (tile.y << 16) | (tile.x & 0xffff);
      if (
        !world.inBounds(tile.x, tile.y) ||
        world.getFg(tile.x, tile.y) !== BLOCK_ID.AIR ||
        skipTiles?.has(packed) ||
        isTileInsideProtectedBounds(tile.x, tile.y, protectedBounds)
      ) {
        blocked = true;
        break;
      }
    }
    if (blocked) {
      continue;
    }
    for (const tile of tiles) {
      world.setFg(tile.x, tile.y, tile.blockId);
    }
    treeCount += 1;
  }

  let bushCount = 0;
  let decorCount = 0;
  for (const decor of plannedDecor) {
    if (skipColumns?.has(decor.x)) {
      continue;
    }
    const by = decor.groundY - 1;
    const packed = (by << 16) | (decor.x & 0xffff);
    if (
      !world.inBounds(decor.x, by) ||
      world.getFg(decor.x, by) !== BLOCK_ID.AIR ||
      skipTiles?.has(packed) ||
      isTileInsideProtectedBounds(decor.x, by, protectedBounds)
    ) {
      continue;
    }
    world.setFg(decor.x, by, decor.blockId);
    if (decor.blockId === BLOCK_ID.WILD_BUSH) {
      bushCount += 1;
    } else {
      decorCount += 1;
    }
  }

  return { treeCount, bushCount, decorCount };
}
