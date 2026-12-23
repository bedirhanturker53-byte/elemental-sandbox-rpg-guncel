import { BLOCK_ID, isBlockSolid, WALL_ID } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import type { DungeonStructureData, TileCoord, WorldGenerationResult } from '../data/types';
import { isSurfaceFloraBlock, isTreeLeafBlock, isTreeTrunkBlock } from '../systems/treeLogic';
import { createNoise2D, PRNG } from './PRNG';
import type { WorldData } from './WorldData';
import {
  computeOrganicBiomeBoundaryOffset,
  generateClusteredTreePositions,
  resolveFrostStratifiedBlock,
} from './worldNaturalnessLogic';

export interface FrostProtectedBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface FrostExpansionOptions {
  readonly skipColumns?: ReadonlySet<number>;
  readonly skipTiles?: ReadonlySet<number>;
  readonly protectedBounds?: readonly FrostProtectedBounds[];
  readonly dungeonStructures?: readonly DungeonStructureData[];
}

export interface FrostSanctumStructure {
  readonly id: 'frost_sanctum';
  readonly name: string;
  readonly biomeId: 'frost_glacier';
  readonly bounds: FrostProtectedBounds;
  readonly entranceTile: TileCoord;
  readonly centerTile: TileCoord;
}

export interface FrostExpansionResult {
  readonly applied: boolean;
  readonly seed: number;
  readonly bounds: FrostProtectedBounds;
  readonly frostTeleportTarget: TileCoord;
  readonly frostSanctumTarget: TileCoord;
  readonly sanctumStructure: FrostSanctumStructure;
  readonly lakeCenter: TileCoord;
  readonly waterTileCount: number;
  readonly frostIronCount: number;
  readonly frostCrystalCount: number;
  readonly modifiedTiles: number;
}

const MIN_SPAWN_DISTANCE_TILES = 120;
const EDGE_MARGIN_TILES = 18;
const SOFT_EDGE_WIDTH = 10;

const REPLACEABLE_TERRAIN_BLOCKS = new Set<number>([
  BLOCK_ID.GRASS,
  BLOCK_ID.DIRT,
  BLOCK_ID.STONE,
  BLOCK_ID.DEEP_STONE,
  BLOCK_ID.SAND,
  BLOCK_ID.OCEAN_STONE,
  BLOCK_ID.VOLCANIC_ROCK,
  BLOCK_ID.LAVA_ROCK,
  BLOCK_ID.ANCIENT_STONE,
  BLOCK_ID.MOSSY_STONE,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.COPPER_ORE,
  BLOCK_ID.IRON_ORE,
  BLOCK_ID.GOLD_ORE,
  BLOCK_ID.EARTH_ORE,
  BLOCK_ID.WATER_SILVER_ORE,
  BLOCK_ID.CORAL_CRYSTAL,
]);

const VOLCANIC_PURGE_BLOCKS = new Set<number>([
  BLOCK_ID.VOLCANIC_ROCK,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.LAVA_ROCK,
  BLOCK_ID.LAVA,
  BLOCK_ID.ASH_TREE_TRUNK,
  BLOCK_ID.ASH_TREE_LEAVES,
  BLOCK_ID.EMBER_BLOOM,
  BLOCK_ID.VOLCANIC_SPIRE,
]);

const REPLACEABLE_SURFACE_BLOCKS = new Set<number>([
  BLOCK_ID.GRASS,
  BLOCK_ID.DIRT,
  BLOCK_ID.SAND,
  BLOCK_ID.VOLCANIC_ROCK,
  BLOCK_ID.LAVA_ROCK,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.ANCIENT_STONE,
  BLOCK_ID.MOSSY_STONE,
  BLOCK_ID.STONE,
]);

const REPLACEABLE_WALLS = new Set<number>([
  WALL_ID.DIRT_WALL,
  WALL_ID.STONE_WALL,
  WALL_ID.DEEP_STONE_WALL,
  WALL_ID.VOLCANIC_WALL,
  WALL_ID.OCEAN_STONE_WALL,
  WALL_ID.ANCIENT_STONE_WALL,
]);

function isProtectedByBounds(
  x: number,
  y: number,
  boundsList: readonly FrostProtectedBounds[]
): boolean {
  for (let i = 0; i < boundsList.length; i += 1) {
    const b = boundsList[i];
    if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY) {
      return true;
    }
  }
  return false;
}

function findColumnSurfaceY(world: WorldData, x: number, startY: number, endY: number): number {
  for (let y = startY; y < endY; y += 1) {
    const fg = world.getFg(x, y);
    if (
      fg === BLOCK_ID.AIR ||
      isSurfaceFloraBlock(fg) ||
      fg === BLOCK_ID.TORCH ||
      fg === BLOCK_ID.CLOUD_BLOCK
    ) {
      continue;
    }
    if (isBlockSolid(fg) || fg === BLOCK_ID.WATER) {
      return y;
    }
  }
  return Math.floor((startY + endY) * 0.5);
}

function selectGlacierHorizontalBand(
  world: WorldData,
  worldResult: WorldGenerationResult,
  allProtectedBounds: readonly FrostProtectedBounds[],
  skipColumns: ReadonlySet<number> | undefined,
  rng: PRNG
): { minX: number; maxX: number } {
  const innerBounds = worldResult.worldPlayableBounds;
  const playMinX = innerBounds ? innerBounds.innerMinX : 0;
  const playMaxX = innerBounds ? innerBounds.innerMaxX : world.width;
  const playWidth = Math.max(200, playMaxX - playMinX);
  const desiredWidth = Math.min(114, Math.max(92, Math.round(playWidth * 0.125)));
  const spawnX = worldResult.spawnTile.x;
  const minAllowedX = playMinX + EDGE_MARGIN_TILES;
  const maxAllowedStart = playMaxX - EDGE_MARGIN_TILES - desiredWidth;

  const teleportXs: number[] = [];
  for (const coord of Object.values(worldResult.teleportTargets)) {
    if (coord) {
      teleportXs.push(coord.x);
    }
  }

  let bestStart = Math.max(minAllowedX, Math.min(maxAllowedStart, spawnX + MIN_SPAWN_DISTANCE_TILES + 20));
  let bestScore = Number.POSITIVE_INFINITY;

  const candidates: number[] = [];
  for (let startX = minAllowedX; startX <= maxAllowedStart; startX += 8) {
    const endX = startX + desiredWidth - 1;
    // Strict >= 120 tiles separation from spawnTile.x across the whole band
    const distFromSpawn =
      spawnX < startX ? startX - spawnX : spawnX > endX ? spawnX - endX : 0;
    if (distFromSpawn < MIN_SPAWN_DISTANCE_TILES) {
      continue;
    }
    candidates.push(startX);
  }

  // Fallback for unusually narrow custom worlds
  if (candidates.length === 0) {
    const rightStart = Math.min(maxAllowedStart, spawnX + MIN_SPAWN_DISTANCE_TILES);
    const leftStart = Math.max(minAllowedX, spawnX - MIN_SPAWN_DISTANCE_TILES - desiredWidth);
    const rightDist = rightStart - spawnX;
    const leftDist = spawnX - (leftStart + desiredWidth - 1);
    const fallbackStart = rightDist >= leftDist ? rightStart : leftStart;
    return {
      minX: Math.max(minAllowedX, Math.min(maxAllowedStart, fallbackStart)),
      maxX: Math.min(playMaxX - EDGE_MARGIN_TILES, Math.max(minAllowedX, fallbackStart) + desiredWidth - 1),
    };
  }

  const tieBreakerBias = rng.nextFloat() * 0.05;

  for (let i = 0; i < candidates.length; i += 1) {
    const startX = candidates[i];
    const endX = startX + desiredWidth - 1;
    let penalty = 0;

    // Avoid protected structures (dungeons, houses)
    for (let b = 0; b < allProtectedBounds.length; b += 1) {
      const bound = allProtectedBounds[b];
      const overlap = Math.max(0, Math.min(endX, bound.maxX) - Math.max(startX, bound.minX) + 1);
      penalty += overlap * 50;
    }

    // Avoid legacy player-edited columns
    if (skipColumns && skipColumns.size > 0) {
      for (let x = startX; x <= endX; x += 1) {
        if (skipColumns.has(x)) {
          penalty += 30;
        }
      }
    }

    // Avoid overlapping existing biome teleport targets so base biome teleports stay intact
    for (let t = 0; t < teleportXs.length; t += 1) {
      const tx = teleportXs[t];
      if (tx >= startX - 6 && tx <= endX + 6) {
        penalty += 400;
      }
    }

    // Mildly prefer outer flanks of the world so starter forest stays spacious
    const centerFrac = (startX + desiredWidth * 0.5) / world.width;
    const edgePref = Math.abs(centerFrac - 0.5);
    penalty -= edgePref * 20;
    penalty += (i % 3) * tieBreakerBias;

    if (penalty < bestScore) {
      bestScore = penalty;
      bestStart = startX;
    }
  }

  return {
    minX: bestStart,
    maxX: bestStart + desiredWidth - 1,
  };
}

/**
 * Legacy-save-safe, deterministic 5th-element Frost expansion generator (v1.6.0).
 * Runs strictly AFTER WorldGenerator, DungeonGenerator, and SurfaceFloraGenerator
 * and BEFORE applyDeltaToWorld / LightingEngine.
 */
export function applyFrostExpansion(
  world: WorldData,
  worldResult: WorldGenerationResult,
  options: FrostExpansionOptions = {}
): FrostExpansionResult {
  const rng = new PRNG(worldResult.metadata.seed).fork('frost_expansion_v160');
  const noise = createNoise2D(rng.nextUint32());
  const layerBounds = world.getLayerBounds();

  const skipColumns = options.skipColumns;
  const skipTiles = options.skipTiles;

  const allProtectedBounds: FrostProtectedBounds[] = [];
  if (options.protectedBounds) {
    for (const bound of options.protectedBounds) {
      allProtectedBounds.push(bound);
    }
  }
  if (options.dungeonStructures) {
    for (const dungeon of options.dungeonStructures) {
      allProtectedBounds.push({
        minX: dungeon.bounds.x - 2,
        maxX: dungeon.bounds.x + dungeon.bounds.width + 2,
        minY: dungeon.bounds.y - 2,
        maxY: dungeon.bounds.y + dungeon.bounds.height + 2,
      });
    }
  }

  const band = selectGlacierHorizontalBand(
    world,
    worldResult,
    allProtectedBounds,
    skipColumns,
    rng
  );
  const minX = band.minX;
  const maxX = band.maxX;
  const bandWidth = maxX - minX + 1;

  const skyStartY = Math.max(2, layerBounds.sky.endY - 12);
  const surfaceScanStart = layerBounds.sky.endY;
  const surfaceScanEnd = layerBounds.underground.startY + 20;
  const maxFrostDepthY = Math.min(world.height - 12, layerBounds.deep_caverns.endY - 4);

  const isTileEditable = (x: number, y: number): boolean => {
    if (!world.inBounds(x, y)) {
      return false;
    }
    if (Math.abs(x - worldResult.spawnTile.x) < MIN_SPAWN_DISTANCE_TILES) {
      return false;
    }
    if (skipColumns && skipColumns.has(x)) {
      return false;
    }
    if (skipTiles && skipTiles.has(world.getIndex(x, y))) {
      return false;
    }
    if (isProtectedByBounds(x, y, allProtectedBounds)) {
      return false;
    }
    return true;
  };

  let modifiedTiles = 0;
  let frostIronCount = 0;
  let frostCrystalCount = 0;
  let waterTileCount = 0;

  const surfaceYByCol = new Int16Array(bandWidth);
  const isV3World = (worldResult.metadata.worldGenVersion ?? 2) >= 3;
  const isV4World = (worldResult.metadata.worldGenVersion ?? 2) >= 4;
  const isV5World = (worldResult.metadata.worldGenVersion ?? 2) >= 5;

  // 1. Soft-edge glacier terrain & underground frost conversion
  if (isV5World) {
    // Pre-populate surfaceYByCol for the core surface band
    for (let x = minX; x <= maxX; x += 1) {
      surfaceYByCol[x - minX] = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
    }

    const leftSeed = ((worldResult.metadata.seed ^ 0x464c4546) >>> 0);
    const rightSeed = ((worldResult.metadata.seed ^ 0x46524947) >>> 0);
    const scanMinX = Math.max(4, minX - 28);
    const scanMaxX = Math.min(world.width - 5, maxX + 28);

    for (let x = scanMinX; x <= scanMaxX; x += 1) {
      if (skipColumns && skipColumns.has(x)) {
        continue;
      }
      if (Math.abs(x - worldResult.spawnTile.x) < MIN_SPAWN_DISTANCE_TILES) {
        continue;
      }

      const surfaceY =
        x >= minX && x <= maxX
          ? surfaceYByCol[x - minX]
          : findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);

      const inSurfaceBand = x >= minX && x <= maxX;
      const surfEdgeDist = Math.min(x - minX, maxX - x);
      const surfEdgeFactor =
        surfEdgeDist >= SOFT_EDGE_WIDTH
          ? 1.0
          : surfEdgeDist >= 0
            ? (surfEdgeDist + 1) / (SOFT_EDGE_WIDTH + 1)
            : 0;

      const topBiomeY = Math.max(0, Math.min(skyStartY, surfaceY - 18));
      const colDepthOffset = Math.round(noise.sample(x * 0.08, 7.3) * 8);
      const colBottomY = Math.min(maxFrostDepthY, maxFrostDepthY - 4 + colDepthOffset);

      // Paint sky biome strictly over surface glacier band
      if (inSurfaceBand) {
        const colBiomeNoise = (noise.sample(x * 0.14, 1.7) + 1) * 0.5;
        if (surfEdgeFactor >= 0.95 || colBiomeNoise < surfEdgeFactor) {
          for (let y = topBiomeY; y < surfaceY; y += 1) {
            if (isTileEditable(x, y)) {
              world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
            }
          }
        }
      }

      const scanTopY = Math.max(2, surfaceY - 14);
      for (let y = scanTopY; y <= colBottomY; y += 1) {
        if (!isTileEditable(x, y)) {
          continue;
        }

        const depthBelowSurface = y - surfaceY;
        let edgeFactor: number;
        if (depthBelowSurface <= 0) {
          if (!inSurfaceBand) {
            continue;
          }
          edgeFactor = surfEdgeFactor;
        } else {
          const leftOffset = computeOrganicBiomeBoundaryOffset(depthBelowSurface, leftSeed);
          const rightOffset = computeOrganicBiomeBoundaryOffset(depthBelowSurface, rightSeed);
          const effMinX = minX + leftOffset;
          const effMaxX = maxX + rightOffset;
          const edgeDist = Math.min(x - effMinX, effMaxX - x);
          if (edgeDist < 0) {
            continue;
          }
          edgeFactor = edgeDist >= 5 ? 1.0 : (edgeDist + 1) / 6;
        }

        const fg = world.getFg(x, y);
        const bg = world.getBg(x, y);
        const isVolcanicLeftover = VOLCANIC_PURGE_BLOCKS.has(fg);

        const n = noise.sample(x * 0.11, y * 0.11);
        const blendThreshold = edgeFactor * 1.15 + n * 0.35;
        if (blendThreshold < 0.42 && !(inSurfaceBand && isVolcanicLeftover)) {
          continue;
        }

        // Paint organic curved Frost Glacier biome onto every converted underground tile
        if (depthBelowSurface >= 0) {
          world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
        }

        if (bg !== WALL_ID.NONE && REPLACEABLE_WALLS.has(bg) && y >= surfaceY + 2) {
          world.setBg(x, y, WALL_ID.FROST_WALL);
          modifiedTiles += 1;
        }

        if (fg === BLOCK_ID.AIR || fg === BLOCK_ID.WATER) {
          continue;
        }
        if (fg === BLOCK_ID.LAVA) {
          world.setFg(x, y, BLOCK_ID.ICE_BLOCK);
          world.setBg(x, y, WALL_ID.FROST_WALL);
          modifiedTiles += 1;
          continue;
        }
        if (
          fg === BLOCK_ID.ASH_TREE_TRUNK ||
          fg === BLOCK_ID.ASH_TREE_LEAVES ||
          fg === BLOCK_ID.EMBER_BLOOM ||
          fg === BLOCK_ID.VOLCANIC_SPIRE ||
          (inSurfaceBand && (fg === BLOCK_ID.PALM_TREE_TRUNK || fg === BLOCK_ID.PALM_TREE_LEAVES))
        ) {
          world.setFg(x, y, BLOCK_ID.AIR);
          modifiedTiles += 1;
          continue;
        }

        if (depthBelowSurface < 0 && isVolcanicLeftover) {
          world.setFg(x, y, BLOCK_ID.SNOW_BLOCK);
          modifiedTiles += 1;
          continue;
        }

        // 3-tier stratified Frost Glacier geology (0..24 Snow/Ice, 25..95 Pure Ice, 96+ Deep Stone + Ice veins)
        if (
          depthBelowSurface >= 0 &&
          (REPLACEABLE_SURFACE_BLOCKS.has(fg) || REPLACEABLE_TERRAIN_BLOCKS.has(fg) || isVolcanicLeftover)
        ) {
          if (depthBelowSurface >= 10) {
            const oreNoise = noise.sample(x * 0.27 + 41.2, y * 0.27 - 19.8);
            const crystalNoise = noise.sample(x * 0.24 - 13.5, y * 0.24 + 57.1);
            const nearAir =
              world.getFg(x, y - 1) === BLOCK_ID.AIR ||
              world.getFg(x, y + 1) === BLOCK_ID.AIR ||
              world.getFg(x - 1, y) === BLOCK_ID.AIR ||
              world.getFg(x + 1, y) === BLOCK_ID.AIR;

            if (nearAir && crystalNoise > 0.62) {
              world.setFg(x, y, BLOCK_ID.FROST_CRYSTAL);
              frostCrystalCount += 1;
              modifiedTiles += 1;
              continue;
            }
            if (depthBelowSurface >= 12 && oreNoise > 0.72) {
              world.setFg(x, y, BLOCK_ID.FROST_IRON_ORE);
              frostIronCount += 1;
              modifiedTiles += 1;
              continue;
            }
          }

          const stratifiedBlock = resolveFrostStratifiedBlock(depthBelowSurface, n);
          if (fg !== stratifiedBlock) {
            world.setFg(x, y, stratifiedBlock);
            modifiedTiles += 1;
          }
        }
      }
    }

    // Carve 2-3 wide deep glacial ice cavern galleries in the deep stratum (depth >= 96)
    const cavernRng = new PRNG((worldResult.metadata.seed ^ 0x46434156) >>> 0);
    const cavernCount = bandWidth >= 140 ? 3 : 2;
    const centerSurfaceY = surfaceYByCol[Math.floor(bandWidth * 0.5)] ?? surfaceScanStart + 20;
    const deepGalleryMinY = Math.min(maxFrostDepthY - 26, centerSurfaceY + 98);
    const deepGalleryMaxY = Math.max(deepGalleryMinY + 8, maxFrostDepthY - 12);

    for (let c = 0; c < cavernCount; c += 1) {
      const frac = (c + 0.5) / cavernCount;
      const cx = Math.round(minX + bandWidth * (0.2 + frac * 0.6));
      const cy = cavernRng.nextInt(deepGalleryMinY, deepGalleryMaxY);
      const rx = cavernRng.nextInt(10, 15);
      const ry = cavernRng.nextInt(5, 8);
      for (let dy = -ry; dy <= ry; dy += 1) {
        for (let dx = -rx; dx <= rx; dx += 1) {
          const normDist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          const jitter = noise.sample((cx + dx) * 0.16, (cy + dy) * 0.16) * 0.25;
          if (normDist + jitter > 0.96) {
            continue;
          }
          const tx = cx + dx;
          const ty = cy + dy;
          if (!isTileEditable(tx, ty)) {
            continue;
          }
          const cur = world.getFg(tx, ty);
          if (cur !== BLOCK_ID.BEDROCK && cur !== BLOCK_ID.FROST_CRYSTAL) {
            world.setFg(tx, ty, BLOCK_ID.AIR);
            world.setBg(tx, ty, WALL_ID.FROST_WALL);
            modifiedTiles += 1;
          }
        }
      }
    }
  } else {
    for (let x = minX; x <= maxX; x += 1) {
      const colIdx = x - minX;
      const surfaceY = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
      surfaceYByCol[colIdx] = surfaceY;

      if (skipColumns && skipColumns.has(x)) {
        continue;
      }

      const distFromLeft = x - minX;
      const distFromRight = maxX - x;
      const edgeDist = Math.min(distFromLeft, distFromRight);
      const edgeFactor = edgeDist >= SOFT_EDGE_WIDTH ? 1.0 : (edgeDist + 1) / (SOFT_EDGE_WIDTH + 1);

      // Paint biome ID across sky-surface-underground-deep_caverns with noisy edge blend
      const colBiomeNoise = (noise.sample(x * 0.14, 1.7) + 1) * 0.5;
      const convertColumnBiome = edgeFactor >= 0.95 || colBiomeNoise < edgeFactor;

      const topBiomeY = Math.max(0, Math.min(skyStartY, surfaceY - 18));
      const colDepthOffset = Math.round(noise.sample(x * 0.08, 7.3) * 8);
      const colBottomY = Math.min(maxFrostDepthY, maxFrostDepthY - 4 + colDepthOffset);

      if (convertColumnBiome) {
        for (let y = topBiomeY; y <= colBottomY; y += 1) {
          if (!isTileEditable(x, y)) {
            continue;
          }
          world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
        }
      }

      const scanTopY = isV3World ? Math.max(2, surfaceY - 14) : Math.max(2, surfaceY - 4);
      for (let y = scanTopY; y <= colBottomY; y += 1) {
        if (!isTileEditable(x, y)) {
          continue;
        }

        const fg = world.getFg(x, y);
        const bg = world.getBg(x, y);
        const isVolcanicLeftover = VOLCANIC_PURGE_BLOCKS.has(fg);

        const n = noise.sample(x * 0.13, y * 0.13);
        const blendThreshold = edgeFactor * 1.15 + n * 0.35;
        // v2.5.0: In v3 worlds, unconditionally purge all volcanic/lava remnants inside Frost Glacier columns!
        if (blendThreshold < 0.42 && !(isV3World && isVolcanicLeftover)) {
          continue;
        }

        // Replace underground walls with frost wall
        if (bg !== WALL_ID.NONE && REPLACEABLE_WALLS.has(bg) && y >= surfaceY + 2) {
          world.setBg(x, y, WALL_ID.FROST_WALL);
          modifiedTiles += 1;
        }

        if (fg === BLOCK_ID.AIR || fg === BLOCK_ID.WATER) {
          continue;
        }
        if (fg === BLOCK_ID.LAVA) {
          if (isV3World) {
            world.setFg(x, y, BLOCK_ID.ICE_BLOCK);
            world.setBg(x, y, WALL_ID.FROST_WALL);
            modifiedTiles += 1;
          }
          continue;
        }
        if (
          isV3World &&
          (fg === BLOCK_ID.ASH_TREE_TRUNK ||
            fg === BLOCK_ID.ASH_TREE_LEAVES ||
            fg === BLOCK_ID.EMBER_BLOOM ||
            fg === BLOCK_ID.VOLCANIC_SPIRE ||
            (convertColumnBiome && (fg === BLOCK_ID.PALM_TREE_TRUNK || fg === BLOCK_ID.PALM_TREE_LEAVES)))
        ) {
          world.setFg(x, y, BLOCK_ID.AIR);
          modifiedTiles += 1;
          continue;
        }

        const depthBelowSurface = y - surfaceY;
        // If any volcanic/lava rock sat slightly above surfaceY (e.g. an overhang), turn it to snow/ice in v3
        if (isV3World && depthBelowSurface < 0 && isVolcanicLeftover) {
          world.setFg(x, y, BLOCK_ID.SNOW_BLOCK);
          modifiedTiles += 1;
          continue;
        }

        // Surface snow & ice blanket
        if (depthBelowSurface >= 0 && depthBelowSurface <= 5 && REPLACEABLE_SURFACE_BLOCKS.has(fg)) {
          const useIce = depthBelowSurface >= 2 && (n > 0.18 || depthBelowSurface >= 4);
          const nextBlock = useIce ? BLOCK_ID.ICE_BLOCK : BLOCK_ID.SNOW_BLOCK;
          if (fg !== nextBlock) {
            world.setFg(x, y, nextBlock);
            modifiedTiles += 1;
          }
          continue;
        }

        // Sub-surface & underground glacial strata
        if (depthBelowSurface > 5 && REPLACEABLE_TERRAIN_BLOCKS.has(fg)) {
          const oreNoise = noise.sample(x * 0.27 + 41.2, y * 0.27 - 19.8);
          const crystalNoise = noise.sample(x * 0.24 - 13.5, y * 0.24 + 57.1);

          // Check if adjacent to an open cave pocket (for visible glowing frost crystals)
          const nearAir =
            world.getFg(x, y - 1) === BLOCK_ID.AIR ||
            world.getFg(x, y + 1) === BLOCK_ID.AIR ||
            world.getFg(x - 1, y) === BLOCK_ID.AIR ||
            world.getFg(x + 1, y) === BLOCK_ID.AIR;

          const crystalThreshold = isV4World ? 0.62 : 0.48;
          const ironThreshold = isV4World ? 0.72 : 0.56;
          if (depthBelowSurface >= 10 && nearAir && crystalNoise > crystalThreshold) {
            world.setFg(x, y, BLOCK_ID.FROST_CRYSTAL);
            frostCrystalCount += 1;
            modifiedTiles += 1;
          } else if (depthBelowSurface >= 12 && oreNoise > ironThreshold) {
            world.setFg(x, y, BLOCK_ID.FROST_IRON_ORE);
            frostIronCount += 1;
            modifiedTiles += 1;
          } else if (n > -0.05 || (isV3World && isVolcanicLeftover)) {
            world.setFg(x, y, BLOCK_ID.ICE_BLOCK);
            modifiedTiles += 1;
          } else if (depthBelowSurface < 14) {
            world.setFg(x, y, BLOCK_ID.SNOW_BLOCK);
            modifiedTiles += 1;
          }
        }
      }
    }
  }

  const clearTreeAtColumn = (colX: number, baseY: number): void => {
    let hasTrunk = false;
    for (let y = baseY - 14; y <= baseY + 1; y += 1) {
      if (world.inBounds(colX, y) && isTreeTrunkBlock(world.getFg(colX, y))) {
        hasTrunk = true;
        break;
      }
    }
    if (!hasTrunk) {
      return;
    }
    for (let y = baseY - 18; y <= baseY + 1; y += 1) {
      if (isTileEditable(colX, y) && isTreeTrunkBlock(world.getFg(colX, y))) {
        world.setFg(colX, y, BLOCK_ID.AIR);
        modifiedTiles += 1;
      }
      for (let lx = colX - 3; lx <= colX + 3; lx += 1) {
        if (isTileEditable(lx, y) && isTreeLeafBlock(world.getFg(lx, y))) {
          world.setFg(lx, y, BLOCK_ID.AIR);
          modifiedTiles += 1;
        }
      }
    }
  };

  // 2. Carve Frozen Fishing Lake (>= 12 open water columns, rimmed with ice)
  const lakeCenterX = minX + Math.floor(bandWidth * 0.36);
  const lakeSurfaceY = surfaceYByCol[Math.max(0, Math.min(bandWidth - 1, lakeCenterX - minX))];
  const lakeHalfWidth = 8;
  const lakeDepth = 6;

  // Clear complete trees standing in or immediately overhanging the frozen lake so no canopies float
  for (let dx = -lakeHalfWidth - 3; dx <= lakeHalfWidth + 3; dx += 1) {
    clearTreeAtColumn(lakeCenterX + dx, lakeSurfaceY);
  }

  for (let dx = -lakeHalfWidth - 2; dx <= lakeHalfWidth + 2; dx += 1) {
    const x = lakeCenterX + dx;
    const dist = Math.abs(dx);
    const localDepth =
      dist <= lakeHalfWidth
        ? Math.max(2, Math.round(lakeDepth * Math.cos((dist / (lakeHalfWidth + 1)) * (Math.PI * 0.48))))
        : 0;

    // Clear air above lake surface so player can fish cleanly
    for (let y = lakeSurfaceY - 6; y < lakeSurfaceY; y += 1) {
      if (!isTileEditable(x, y)) {
        continue;
      }
      const existing = world.getFg(x, y);
      if (existing !== BLOCK_ID.AIR) {
        world.setFg(x, y, BLOCK_ID.AIR);
        modifiedTiles += 1;
      }
      world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
    }

    if (localDepth > 0) {
      for (let d = 0; d < localDepth; d += 1) {
        const y = lakeSurfaceY + d;
        if (!isTileEditable(x, y)) {
          continue;
        }
        // Thin decorative ice shelf at far ends only; keep >= 13 center columns open water
        if (d === 0 && dist >= lakeHalfWidth - 1) {
          world.setFg(x, y, BLOCK_ID.ICE_BLOCK);
        } else {
          world.setFg(x, y, BLOCK_ID.WATER);
          waterTileCount += 1;
        }
        world.setBg(x, y, WALL_ID.NONE);
        world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
        modifiedTiles += 1;
      }
      // Solid ice lakebed beneath water
      for (let b = 0; b < 2; b += 1) {
        const bedY = lakeSurfaceY + localDepth + b;
        if (!isTileEditable(x, bedY)) {
          continue;
        }
        world.setFg(x, bedY, BLOCK_ID.ICE_BLOCK);
        world.setBiome(x, bedY, BIOME_NUMERIC_ID.FROST_GLACIER);
        modifiedTiles += 1;
      }
    } else {
      // Flat snow/ice shoreline bank
      for (let b = 0; b < 3; b += 1) {
        const bankY = lakeSurfaceY + b;
        if (!isTileEditable(x, bankY)) {
          continue;
        }
        world.setFg(x, bankY, b === 0 ? BLOCK_ID.SNOW_BLOCK : BLOCK_ID.ICE_BLOCK);
        world.setBiome(x, bankY, BIOME_NUMERIC_ID.FROST_GLACIER);
        modifiedTiles += 1;
      }
    }
  }

  // Place decorative glowing Frost Crystals on both lake shores
  const shoreCrystalCoords: readonly TileCoord[] = [
    { x: lakeCenterX - lakeHalfWidth - 2, y: lakeSurfaceY - 1 },
    { x: lakeCenterX + lakeHalfWidth + 2, y: lakeSurfaceY - 1 },
  ];
  for (const sc of shoreCrystalCoords) {
    if (isTileEditable(sc.x, sc.y) && world.getFg(sc.x, sc.y) === BLOCK_ID.AIR) {
      world.setFg(sc.x, sc.y, BLOCK_ID.FROST_CRYSTAL);
      frostCrystalCount += 1;
      modifiedTiles += 1;
    }
  }

  // 3. Place wild Frost Berry bushes (WILD_BUSH on SNOW_BLOCK inside frost_glacier)
  let bushesPlaced = 0;
  for (let x = minX + SOFT_EDGE_WIDTH + 2; x <= maxX - SOFT_EDGE_WIDTH - 2; x += 6) {
    if (Math.abs(x - lakeCenterX) <= lakeHalfWidth + 4) {
      continue;
    }
    if (skipColumns && skipColumns.has(x)) {
      continue;
    }
    const sy = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
    const groundFg = world.getFg(x, sy);
    const aboveFg = world.getFg(x, sy - 1);
    if (
      (groundFg === BLOCK_ID.SNOW_BLOCK || groundFg === BLOCK_ID.ICE_BLOCK) &&
      aboveFg === BLOCK_ID.AIR &&
      isTileEditable(x, sy - 1) &&
      rng.nextFloat() < 0.55
    ) {
      world.setFg(x, sy - 1, BLOCK_ID.WILD_BUSH);
      world.setBiome(x, sy - 1, BIOME_NUMERIC_ID.FROST_GLACIER);
      bushesPlaced += 1;
      modifiedTiles += 1;
    }
    if (bushesPlaced >= 8) {
      break;
    }
  }

  // 4. Carve Underground Buzul Sığınağı (frost_sanctum) chamber (ready for v1.6.1 bosses)
  const sanctumCenterX = minX + Math.floor(bandWidth * 0.64);
  const sanctumSurfaceY = surfaceYByCol[Math.max(0, Math.min(bandWidth - 1, sanctumCenterX - minX))];
  const sanctumHalfW = 13;
  const sanctumInteriorH = 9;
  const sanctumFloorY = Math.min(
    maxFrostDepthY - 8,
    Math.max(sanctumSurfaceY + 26, layerBounds.underground.startY + 12)
  );
  const sanctumCeilingY = sanctumFloorY - sanctumInteriorH;
  const sanctumMinX = sanctumCenterX - sanctumHalfW - 2;
  const sanctumMaxX = sanctumCenterX + sanctumHalfW + 2;
  const sanctumMinY = sanctumCeilingY - 2;
  const sanctumMaxY = sanctumFloorY + 2;

  for (let x = sanctumMinX; x <= sanctumMaxX; x += 1) {
    for (let y = sanctumMinY; y <= sanctumMaxY; y += 1) {
      if (!isTileEditable(x, y)) {
        continue;
      }
      world.setBiome(x, y, BIOME_NUMERIC_ID.FROST_GLACIER);
      const isShell =
        x < sanctumCenterX - sanctumHalfW ||
        x > sanctumCenterX + sanctumHalfW ||
        y < sanctumCeilingY ||
        y > sanctumFloorY;

      if (isShell) {
        const isCornerOre =
          y >= sanctumFloorY &&
          Math.abs(x - sanctumCenterX) >= sanctumHalfW - 2 &&
          (x + y) % 2 === 0;
        world.setFg(x, y, isCornerOre ? BLOCK_ID.FROST_IRON_ORE : BLOCK_ID.ICE_BLOCK);
        world.setBg(x, y, WALL_ID.FROST_WALL);
        if (isCornerOre) {
          frostIronCount += 1;
        }
        modifiedTiles += 1;
      } else {
        world.setFg(x, y, BLOCK_ID.AIR);
        world.setBg(x, y, WALL_ID.FROST_WALL);
        modifiedTiles += 1;
      }
    }
  }

  // Raised ice dais & glowing Frost Crystal lanterns inside Buzul Sığınağı
  for (let dx = -3; dx <= 3; dx += 1) {
    const x = sanctumCenterX + dx;
    if (isTileEditable(x, sanctumFloorY)) {
      world.setFg(x, sanctumFloorY, BLOCK_ID.SNOW_BLOCK);
      modifiedTiles += 1;
    }
  }
  const sanctumCrystalCoords: readonly TileCoord[] = [
    { x: sanctumCenterX - 9, y: sanctumFloorY },
    { x: sanctumCenterX + 9, y: sanctumFloorY },
    { x: sanctumCenterX - 5, y: sanctumCeilingY + 1 },
    { x: sanctumCenterX + 5, y: sanctumCeilingY + 1 },
    { x: sanctumCenterX, y: sanctumCeilingY + 1 },
  ];
  for (const c of sanctumCrystalCoords) {
    if (isTileEditable(c.x, c.y)) {
      world.setFg(c.x, c.y, BLOCK_ID.FROST_CRYSTAL);
      frostCrystalCount += 1;
      modifiedTiles += 1;
    }
  }

  // Guarantee minimum Frost Iron Ore & Frost Crystal veins below surface in glacier core
  if (frostIronCount < 24 || frostCrystalCount < 16) {
    const veinBaseY = Math.min(maxFrostDepthY - 4, sanctumSurfaceY + 14);
    for (let i = 0; i < 10; i += 1) {
      const vx = minX + SOFT_EDGE_WIDTH + 6 + i * 7;
      if (vx > maxX - SOFT_EDGE_WIDTH - 4) {
        break;
      }
      for (let oy = 0; oy < 3; oy += 1) {
        const vy = veinBaseY + oy + (i % 3) * 3;
        if (!isTileEditable(vx, vy)) {
          continue;
        }
        if (world.getFg(vx, vy) !== BLOCK_ID.AIR && world.getFg(vx, vy) !== BLOCK_ID.WATER) {
          if (i % 2 === 0) {
            world.setFg(vx, vy, BLOCK_ID.FROST_IRON_ORE);
            frostIronCount += 1;
          } else {
            world.setFg(vx, vy, BLOCK_ID.FROST_CRYSTAL);
            frostCrystalCount += 1;
          }
          modifiedTiles += 1;
        }
      }
    }
  }

  // 5. Compute safe surface teleport target (right on the snow bank beside the frozen lake)
  const teleportCandidateX = Math.min(maxX - SOFT_EDGE_WIDTH - 2, lakeCenterX + lakeHalfWidth + 4);
  let teleportY = findColumnSurfaceY(world, teleportCandidateX, surfaceScanStart, surfaceScanEnd) - 1;
  // Remove any tree directly on the teleport arrival column so its trunk never floats
  clearTreeAtColumn(teleportCandidateX, teleportY + 1);
  // Ensure 3-tile clear headroom & solid snow/ice ground underneath
  for (let dy = 0; dy <= 2; dy += 1) {
    const cy = teleportY - dy;
    if (isTileEditable(teleportCandidateX, cy)) {
      world.setFg(teleportCandidateX, cy, BLOCK_ID.AIR);
    }
  }
  if (isTileEditable(teleportCandidateX, teleportY + 1)) {
    const below = world.getFg(teleportCandidateX, teleportY + 1);
    if (!isBlockSolid(below)) {
      world.setFg(teleportCandidateX, teleportY + 1, BLOCK_ID.SNOW_BLOCK);
    }
  }
  // Place a welcoming glowing crystal further down the snow bank (leaving immediate right-side combat space open)
  const beaconX = Math.min(maxX - SOFT_EDGE_WIDTH - 1, teleportCandidateX + 7);
  const beaconY = findColumnSurfaceY(world, beaconX, surfaceScanStart, surfaceScanEnd) - 1;
  if (isTileEditable(beaconX, beaconY) && world.getFg(beaconX, beaconY) === BLOCK_ID.AIR) {
    world.setFg(beaconX, beaconY, BLOCK_ID.FROST_CRYSTAL);
    frostCrystalCount += 1;
    modifiedTiles += 1;
  }

  // 5b. v2.5.0+ (World Gen v3/v4): Freeze non-lake ocean shelves inside Frost Glacier into solid snowy terrain
  // and populate the Frost Glacier surface richly with Snowy Pine Trees, Ice Spires & Frost Shrubs.
  if ((worldResult.metadata.worldGenVersion ?? 2) >= 3) {
    // First pass: freeze non-lake coastal water surfaces into a 2-tile snowy ice-sheet crust
    // so Frost Glacier has walkable snowy banks (keeping the carved glacial fishing lake open)
    for (let x = minX + 3; x <= maxX - 3; x += 1) {
      if (Math.abs(x - lakeCenterX) <= lakeHalfWidth + 1) continue;
      if (skipColumns?.has(x)) continue;
      let topNonAirY = -1;
      for (let y = surfaceScanStart; y <= surfaceScanEnd; y += 1) {
        if (world.getFg(x, y) !== BLOCK_ID.AIR) {
          topNonAirY = y;
          break;
        }
      }
      if (topNonAirY >= 2 && world.getFg(x, topNonAirY) === BLOCK_ID.WATER) {
        if (isTileEditable(x, topNonAirY)) {
          world.setFg(x, topNonAirY, BLOCK_ID.SNOW_BLOCK);
          world.setBiome(x, topNonAirY, BIOME_NUMERIC_ID.FROST_GLACIER);
          modifiedTiles += 1;
        }
        if (isTileEditable(x, topNonAirY + 1) && world.getFg(x, topNonAirY + 1) === BLOCK_ID.WATER) {
          world.setFg(x, topNonAirY + 1, BLOCK_ID.ICE_BLOCK);
          world.setBiome(x, topNonAirY + 1, BIOME_NUMERIC_ID.FROST_GLACIER);
          modifiedTiles += 1;
        }
      }
    }

    // Re-sync teleportY after freezing any coastal water beneath teleportCandidateX
    teleportY = findColumnSurfaceY(world, teleportCandidateX, surfaceScanStart, surfaceScanEnd) - 1;
    for (let dy = 0; dy <= 2; dy += 1) {
      const cy = teleportY - dy;
      if (isTileEditable(teleportCandidateX, cy)) {
        world.setFg(teleportCandidateX, cy, BLOCK_ID.AIR);
      }
    }
    if (isTileEditable(teleportCandidateX, teleportY + 1)) {
      const below = world.getFg(teleportCandidateX, teleportY + 1);
      if (!isBlockSolid(below)) {
        world.setFg(teleportCandidateX, teleportY + 1, BLOCK_ID.SNOW_BLOCK);
      }
    }

    const floraRng = new PRNG((worldResult.metadata.seed ^ 0x46525354) >>> 0);
    const plantSnowyPineAt = (x: number, trunkH: number): boolean => {
      if (Math.abs(x - lakeCenterX) <= lakeHalfWidth + 2) return false;
      if (Math.abs(x - teleportCandidateX) <= 2 || Math.abs(x - beaconX) <= 1) return false;
      if (skipColumns?.has(x)) return false;

      const surfY = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
      const baseY = surfY - 1;
      if (!isTileEditable(x, baseY) || world.getFg(x, baseY) !== BLOCK_ID.AIR) return false;
      const ground = world.getFg(x, surfY);
      if (ground !== BLOCK_ID.SNOW_BLOCK && ground !== BLOCK_ID.ICE_BLOCK) return false;

      if (
        world.getFg(x, baseY) !== BLOCK_ID.PINE_TREE_TRUNK &&
        isTreeTrunkBlock(world.getFg(x, baseY - 1)) &&
        world.getFg(x, baseY - 1) !== BLOCK_ID.PINE_TREE_TRUNK
      ) {
        clearTreeAtColumn(x, surfY);
      }

      for (let ty = baseY; ty >= baseY - trunkH - 3; ty -= 1) {
        if (!isTileEditable(x, ty) || world.getFg(x, ty) !== BLOCK_ID.AIR) {
          return false;
        }
      }
      for (let h = 0; h < trunkH; h += 1) {
        world.setFg(x, baseY - h, BLOCK_ID.PINE_TREE_TRUNK);
        modifiedTiles += 1;
      }
      const topY = baseY - trunkH + 1;
      const tiers: ReadonlyArray<{ readonly dy: number; readonly hw: number }> = [
        { dy: 2, hw: 2 },
        { dy: 1, hw: 2 },
        { dy: 0, hw: 1 },
        { dy: -1, hw: 1 },
        { dy: -2, hw: 0 },
      ];
      for (const tier of tiers) {
        for (let dx = -tier.hw; dx <= tier.hw; dx += 1) {
          const lx = x + dx;
          const ly = topY + tier.dy;
          if (
            isTileEditable(lx, ly) &&
            (world.getFg(lx, ly) === BLOCK_ID.AIR || (dx === 0 && tier.dy > 0))
          ) {
            if (world.getFg(lx, ly) === BLOCK_ID.AIR) {
              world.setFg(lx, ly, BLOCK_ID.PINE_TREE_LEAVES);
              modifiedTiles += 1;
            }
          }
        }
      }
      return true;
    };

    if (isV5World) {
      // v2.8.0 World Gen v5: Clustered snowy pine groves separated by open snowy clearings
      const pinePositions = generateClusteredTreePositions(minX + 4, maxX - 4, floraRng, {
        minClusterSize: 2,
        maxClusterSize: 4,
        intraGroveMin: 4,
        intraGroveMax: 7,
        clearingGapMin: 12,
        clearingGapMax: 22,
        minHeight: 5,
        maxHeight: 9,
      });
      const plantedPineXs = new Set<number>();
      for (const p of pinePositions) {
        for (const nudge of [0, -1, 1]) {
          const tx = p.x + nudge;
          if (tx >= minX + 4 && tx <= maxX - 4 && plantSnowyPineAt(tx, p.height)) {
            plantedPineXs.add(tx);
            break;
          }
        }
      }
      // Populate open snowy clearings with Ice Spires & Frost Shrubs
      for (let x = minX + 4; x <= maxX - 4; x += 1) {
        if (plantedPineXs.has(x)) continue;
        if (Math.abs(x - lakeCenterX) <= lakeHalfWidth + 2) continue;
        if (Math.abs(x - teleportCandidateX) <= 2 || Math.abs(x - beaconX) <= 1) continue;
        if (skipColumns?.has(x)) continue;
        const surfY = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
        const baseY = surfY - 1;
        if (!isTileEditable(x, baseY) || world.getFg(x, baseY) !== BLOCK_ID.AIR) continue;
        const ground = world.getFg(x, surfY);
        if (ground !== BLOCK_ID.SNOW_BLOCK && ground !== BLOCK_ID.ICE_BLOCK) continue;
        const roll = floraRng.nextFloat();
        if (roll < 0.14) {
          world.setFg(x, baseY, BLOCK_ID.ICE_SPIRE);
          modifiedTiles += 1;
        } else if (roll < 0.32) {
          world.setFg(x, baseY, BLOCK_ID.FROST_SHRUB);
          modifiedTiles += 1;
        }
      }
    } else {
      let lastPineX = minX - 10;
      for (let x = minX + 4; x <= maxX - 4; x += 1) {
        if (Math.abs(x - lakeCenterX) <= lakeHalfWidth + 2) continue;
        if (Math.abs(x - teleportCandidateX) <= 2 || Math.abs(x - beaconX) <= 1) continue;
        if (skipColumns?.has(x)) continue;

        const surfY = findColumnSurfaceY(world, x, surfaceScanStart, surfaceScanEnd);
        const baseY = surfY - 1;
        if (!isTileEditable(x, baseY) || world.getFg(x, baseY) !== BLOCK_ID.AIR) continue;
        const ground = world.getFg(x, surfY);
        if (ground !== BLOCK_ID.SNOW_BLOCK && ground !== BLOCK_ID.ICE_BLOCK) continue;

        const roll = floraRng.nextFloat();
        if (x - lastPineX >= 5 && roll < 0.32) {
          const trunkH = floraRng.nextInt(5, 8);
          if (plantSnowyPineAt(x, trunkH)) {
            lastPineX = x;
            continue;
          }
        } else if (roll < 0.44) {
          world.setFg(x, baseY, BLOCK_ID.ICE_SPIRE);
          modifiedTiles += 1;
        } else if (roll < 0.62) {
          world.setFg(x, baseY, BLOCK_ID.FROST_SHRUB);
          modifiedTiles += 1;
        }
      }
    }

    // 5c. v4.3.0 (World Gen v9): Dramatic Glacial Ice Rift & Frozen Stone Archway
    if ((worldResult.metadata.worldGenVersion ?? 2) >= 9) {
      const candidateRiftX =
        lakeCenterX > Math.floor((minX + maxX) * 0.5)
          ? Math.max(minX + 14, Math.min(maxX - 14, minX + Math.floor((maxX - minX) * 0.28)))
          : Math.max(minX + 14, Math.min(maxX - 14, minX + Math.floor((maxX - minX) * 0.72)));
      const clearOfLake = Math.abs(candidateRiftX - lakeCenterX) > lakeHalfWidth + 8;
      const clearOfTeleport = Math.abs(candidateRiftX - teleportCandidateX) > 9;
      if (clearOfLake && clearOfTeleport && !skipColumns?.has(candidateRiftX)) {
        const riftSurfY = findColumnSurfaceY(world, candidateRiftX, surfaceScanStart, surfaceScanEnd);
        // Carve 9-tile-wide jagged Ice Rift (12 tiles deep) lined with Ice & Frost Crystals
        for (let dx = -4; dx <= 4; dx += 1) {
          const rx = candidateRiftX + dx;
          if (!world.inBounds(rx, riftSurfY) || skipColumns?.has(rx)) continue;
          const depth = Math.max(3, Math.round(12 * (1 - (Math.abs(dx) / 5) * (Math.abs(dx) / 5))));
          for (let dy = -2; dy <= depth; dy += 1) {
            const ry = riftSurfY + dy;
            if (!isTileEditable(rx, ry)) continue;
            world.setFg(rx, ry, BLOCK_ID.AIR);
            if (dy >= 1) world.setBg(rx, ry, WALL_ID.FROST_WALL);
            modifiedTiles += 1;
          }
          if (isTileEditable(rx, riftSurfY + depth + 1)) {
            world.setFg(
              rx,
              riftSurfY + depth + 1,
              Math.abs(dx) <= 1 ? BLOCK_ID.FROST_CRYSTAL : BLOCK_ID.ICE_BLOCK
            );
            modifiedTiles += 1;
          }
        }
        // Build sculpted Frozen Stone & Ice Archway spanning across the rift
        for (let dx = -5; dx <= 5; dx += 1) {
          const ax = candidateRiftX + dx;
          const archHeight = Math.max(2, 6 - Math.floor((dx * dx) / 6));
          const ay = riftSurfY - archHeight;
          if (isTileEditable(ax, ay)) {
            world.setFg(ax, ay, Math.abs(dx) % 2 === 0 ? BLOCK_ID.ICE_BLOCK : BLOCK_ID.DUNGEON_BRICK);
            modifiedTiles += 1;
          }
          if (Math.abs(dx) === 5) {
            for (let py = 0; py < archHeight; py += 1) {
              if (isTileEditable(ax, riftSurfY - py)) {
                world.setFg(ax, riftSurfY - py, BLOCK_ID.DUNGEON_BRICK);
                modifiedTiles += 1;
              }
            }
          }
        }
      }
    }
  }

  // Safe sanctum teleport target (standing cleanly on the sanctum floor)
  const sanctumStandY = sanctumFloorY - 1;
  const sanctumTeleportTarget: TileCoord = {
    x: sanctumCenterX,
    y: sanctumStandY,
  };

  // Make sure teleportY is valid inside bounds
  teleportY = Math.max(4, Math.min(world.height - 6, teleportY));

  const sanctumStructure: FrostSanctumStructure = Object.freeze({
    id: 'frost_sanctum',
    name: 'Buzul Sığınağı',
    biomeId: 'frost_glacier',
    bounds: Object.freeze({
      minX: sanctumMinX,
      maxX: sanctumMaxX,
      minY: sanctumMinY,
      maxY: sanctumMaxY,
    }),
    entranceTile: Object.freeze({ x: sanctumCenterX, y: sanctumStandY }),
    centerTile: Object.freeze({ x: sanctumCenterX, y: Math.floor((sanctumCeilingY + sanctumFloorY) * 0.5) }),
  });

  return Object.freeze({
    applied: true,
    seed: worldResult.metadata.seed,
    bounds: Object.freeze({
      minX,
      maxX,
      minY: skyStartY,
      maxY: maxFrostDepthY,
    }),
    frostTeleportTarget: Object.freeze({ x: teleportCandidateX, y: teleportY }),
    frostSanctumTarget: Object.freeze(sanctumTeleportTarget),
    sanctumStructure,
    lakeCenter: Object.freeze({ x: lakeCenterX, y: lakeSurfaceY }),
    waterTileCount,
    frostIronCount,
    frostCrystalCount,
    modifiedTiles,
  });
}
