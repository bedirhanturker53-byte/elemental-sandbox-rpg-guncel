import { BLOCK_ID, BLOCK_SOLID_LUT, isBlockSolid, WALL_ID } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID, getBiomeByNumericId } from '../data/ElementRegistry';
import type {
  BaseElementId,
  BiomeId,
  LayerBlockStats,
  TeleportTargetKey,
  TileCoord,
  UndergroundCabinData,
  WorldGenerationResult,
  WorldLayer,
  WorldSize,
} from '../data/types';
import { computeWorldLighting } from './LightingEngine';
import { Noise2D, normalizeSeed, PRNG } from './PRNG';
import { WORLD_LAYERS, WorldData } from './WorldData';
import { computeOrganicBiomeBoundaryOffset } from './worldNaturalnessLogic';
import { getV8WorldSpec } from '../systems/worldBarrierLogic';

export const GENERATOR_VERSION = 4;
export const WORLD_GEN_VERSION = 10 as const;
export const DEFAULT_WORLD_SEED = 133742;

const SURFACE_BIOME_COUNT = 4; // 0: STARTER_FOREST, 1: FIRE_VOLCANIC, 2: WATER_COAST, 3: EARTH_HIGHLANDS
const MIN_BIOME_STRIP_WIDTH = 42;
const BIOME_WEIGHT_KERNEL_RADIUS = 16;
const BIOME_WEIGHT_KERNEL_SIGMA = 7.2;
const LAYER_TRANSITION_HALF_BAND = 10;

export interface GeneratedWorldBundle {
  readonly world: WorldData;
  readonly result: WorldGenerationResult;
}

interface SkyIslandInfo {
  readonly centerX: number;
  readonly topY: number;
}

interface BiomeRun {
  biomeId: number;
  start: number;
  end: number; // exclusive
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function smoothstep01(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

/**
 * Fast deterministic 2D hash in [0, 1) for natural organic block dithering.
 */
function hashDither01(x: number, y: number, seed: number): number {
  let h =
    (Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(seed | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

/**
 * Combined low-frequency geological strata noise + fine deterministic hash in [0, 1)
 * so layer & biome transitions interleave in natural rock veins rather than tight seams.
 */
function sampleOrganicDither01(
  ditherNoise: Noise2D,
  x: number,
  y: number,
  seed: number
): number {
  const strata = ditherNoise.sample(x * 0.065, y * 0.14) * 0.5 + 0.5;
  const pocket = ditherNoise.sample(x * 0.17 + 11.3, y * 0.21) * 0.5 + 0.5;
  const micro = hashDither01(x, y, seed);
  const val = strata * 0.52 + pocket * 0.26 + micro * 0.22;
  return val < 0 ? 0 : val >= 1 ? 0.999999 : val;
}

function buildGaussianKernel(radius: number, sigma: number): Float32Array {
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  const invTwoSigmaSq = 1 / (2 * sigma * sigma);
  let sum = 0;

  for (let i = -radius; i <= radius; i += 1) {
    const w = Math.exp(-(i * i) * invTwoSigmaSq);
    kernel[i + radius] = w;
    sum += w;
  }

  for (let i = 0; i < size; i += 1) {
    kernel[i] /= sum;
  }
  return kernel;
}

const BIOME_WEIGHT_KERNEL = buildGaussianKernel(
  BIOME_WEIGHT_KERNEL_RADIUS,
  BIOME_WEIGHT_KERNEL_SIGMA
);

function generateSkyIslands(
  world: WorldData,
  skyRng: PRNG,
  skyNoise: Noise2D,
  skyEndY: number,
  xBounds?: { readonly minX: number; readonly maxX: number }
): SkyIslandInfo[] {
  const width = world.width;
  const minRegionX = xBounds ? xBounds.minX : 0;
  const maxRegionX = xBounds ? xBounds.maxX : width;
  const regionWidth = Math.max(120, maxRegionX - minRegionX);
  const fg = world.fgBlocks;
  const bg = world.bgWalls;
  const islands: SkyIslandInfo[] = [];

  const islandCount = Math.max(5, Math.floor(regionWidth / 160));
  const sectorWidth = Math.floor(regionWidth / islandCount);

  for (let i = 0; i < islandCount; i += 1) {
    const margin = Math.min(28, Math.floor(sectorWidth * 0.24));
    const minX = minRegionX + i * sectorWidth + margin;
    const maxX = Math.max(minX + 1, minRegionX + (i + 1) * sectorWidth - margin);
    let centerX = skyRng.nextInt(minX, maxX);

    const radiusX = skyRng.nextInt(15, 25);
    const thickness = skyRng.nextInt(7, 11);
    const minCenterY = Math.max(10, Math.floor(skyEndY * 0.32));
    const maxCenterY = Math.max(minCenterY + 1, skyEndY - thickness - 4);
    const topY = skyRng.nextInt(minCenterY, maxCenterY);

    // v4.2.0 World Gen v8: keep the center spawn meadow directly sunlit (never shaded by a sky island)
    if (xBounds) {
      const worldCenterX = Math.floor(width / 2);
      const minClearance = radiusX + 20;
      if (Math.abs(centerX - worldCenterX) < minClearance) {
        const shiftDir = centerX >= worldCenterX ? 1 : -1;
        centerX = Math.max(
          minRegionX + radiusX + 6,
          Math.min(maxRegionX - radiusX - 7, worldCenterX + shiftDir * minClearance)
        );
      }
    }

    const startX = Math.max(minRegionX + 3, centerX - radiusX);
    const endX = Math.min(maxRegionX - 4, centerX + radiusX);
    let recordedTopY = topY;

    for (let x = startX; x <= endX; x += 1) {
      const normX = (x - centerX) / radiusX;
      const arch = 1 - normX * normX;
      if (arch <= 0.05) {
        continue;
      }

      const noiseRipple = Math.round(skyNoise.sample(x * 0.09, i * 3.7) * 1.4);
      const colTop = Math.max(5, topY + Math.floor((1 - arch) * 2) + noiseRipple);
      const colBottom = Math.min(
        skyEndY - 2,
        colTop + Math.max(3, Math.round(thickness * Math.sqrt(arch)))
      );

      if (x === centerX) {
        recordedTopY = colTop;
      }

      for (let y = colTop; y <= colBottom; y += 1) {
        const idx = y * width + x;
        const depthFromTop = y - colTop;
        const distFromBottom = colBottom - y;

        if (distFromBottom <= 1 || Math.abs(normX) > 0.82) {
          fg[idx] = BLOCK_ID.CLOUD_BLOCK;
          bg[idx] = WALL_ID.SKY_CLOUD_WALL;
        } else if (depthFromTop === 0) {
          fg[idx] = Math.abs(x - centerX) <= 4 ? BLOCK_ID.SKY_STONE : BLOCK_ID.GRASS;
          bg[idx] = WALL_ID.SKY_CLOUD_WALL;
        } else if (
          depthFromTop >= 1 &&
          depthFromTop <= 3 &&
          Math.abs(x - centerX) >= 3 &&
          Math.abs(x - centerX) <= 8 &&
          ((x + y) & 3) === 0
        ) {
          fg[idx] = BLOCK_ID.SKY_CRYSTAL;
          bg[idx] = WALL_ID.SKY_CLOUD_WALL;
        } else {
          fg[idx] = BLOCK_ID.SKY_STONE;
          bg[idx] = WALL_ID.SKY_CLOUD_WALL;
        }

        world.setBiomeCell(x, y, BIOME_NUMERIC_ID.AIR_SKY, 14);
      }

      // Guarantee a pair of glowing sky crystal pillars flanking the center landing deck
      if (Math.abs(x - centerX) === 5 && colTop >= 5) {
        world.setFg(x, colTop - 1, BLOCK_ID.SKY_CRYSTAL);
        world.setBiomeCell(x, colTop - 1, BIOME_NUMERIC_ID.AIR_SKY, 15);
      }
    }

    islands.push({ centerX, topY: recordedTopY });
  }

  return islands;
}

/**
 * Low-frequency macro biome classification producing broad, coherent continental regions.
 */
function classifyMacroColumnBiome(
  x: number,
  width: number,
  centerX: number,
  starterHalfWidth: number,
  heatNoise: Noise2D,
  moistureNoise: Noise2D,
  warpNoise: Noise2D
): { readonly biomeId: number; readonly intensity: number; readonly heat: number; readonly moisture: number } {
  const edgeWarp = warpNoise.sample(x * 0.008, 1.7) * 9;
  const distFromCenter = Math.abs(x - centerX) + edgeWarp;

  if (distFromCenter < starterHalfWidth) {
    const closeness = Math.max(0, 1 - Math.abs(x - centerX) / starterHalfWidth);
    return {
      biomeId: BIOME_NUMERIC_ID.STARTER_FOREST,
      intensity: Math.max(6, Math.min(15, Math.round(8 + closeness * 7))),
      heat: 0,
      moisture: 0,
    };
  }

  // Lower-frequency macro 2D climate fields so biomes form broad continents, not thin stripes
  const nx = x * 0.0024;
  const heat = heatNoise.fbm(nx, 0.42, 2, 2.0, 0.5) + warpNoise.sample(x * 0.0055, 7.1) * 0.12;
  const moisture =
    moistureNoise.fbm(nx + 13.7, 1.85, 2, 2.0, 0.5) + warpNoise.sample(x * 0.0055, 19.3) * 0.12;

  // Broad regional gradient so Fire, Water, and Earth regions separate naturally across the continent
  const normSide = (x - centerX) / Math.max(1, width * 0.5);
  const adjustedHeat = heat + Math.sin(normSide * Math.PI * 1.15 + 0.5) * 0.22;
  const adjustedMoisture = moisture + Math.cos(normSide * Math.PI * 1.1 - 0.65) * 0.22;

  if (adjustedHeat >= adjustedMoisture && adjustedHeat > 0.05) {
    const intensity = Math.max(5, Math.min(15, Math.round(7 + Math.min(1, adjustedHeat * 1.6) * 8)));
    return {
      biomeId: BIOME_NUMERIC_ID.FIRE_VOLCANIC,
      intensity,
      heat: adjustedHeat,
      moisture: adjustedMoisture,
    };
  }

  if (adjustedMoisture > adjustedHeat && adjustedMoisture > 0.03) {
    const intensity = Math.max(
      5,
      Math.min(15, Math.round(7 + Math.min(1, adjustedMoisture * 1.6) * 8))
    );
    return {
      biomeId: BIOME_NUMERIC_ID.WATER_COAST,
      intensity,
      heat: adjustedHeat,
      moisture: adjustedMoisture,
    };
  }

  const earthStrength = Math.max(0.2, 1 - Math.max(Math.abs(adjustedHeat), Math.abs(adjustedMoisture)));
  return {
    biomeId: BIOME_NUMERIC_ID.EARTH_HIGHLANDS,
    intensity: Math.max(5, Math.min(15, Math.round(7 + earthStrength * 8))),
    heat: adjustedHeat,
    moisture: adjustedMoisture,
  };
}

function collectBiomeRuns(columnBiomes: Uint8Array): BiomeRun[] {
  const width = columnBiomes.length;
  const runs: BiomeRun[] = [];
  if (width === 0) {
    return runs;
  }

  let runStart = 0;
  let current = columnBiomes[0];
  for (let x = 1; x < width; x += 1) {
    if (columnBiomes[x] !== current) {
      runs.push({ biomeId: current, start: runStart, end: x });
      runStart = x;
      current = columnBiomes[x];
    }
  }
  runs.push({ biomeId: current, start: runStart, end: width });
  return runs;
}

/**
 * Run-length cleanup filter: merges any isolated biome strip narrower than `minWidth`
 * into its dominant neighbor while preserving the central Starter Forest core.
 */
function mergeNarrowBiomeStrips(
  columnBiomes: Uint8Array,
  minWidth: number,
  centerX: number
): void {
  const width = columnBiomes.length;

  for (let pass = 0; pass < 8; pass += 1) {
    const runs = collectBiomeRuns(columnBiomes);
    if (runs.length <= 1) {
      return;
    }

    let mergedAny = false;
    // Process narrowest strips first so neighbor widths expand cleanly
    let narrowIdx = -1;
    let narrowestLen = minWidth;

    for (let i = 0; i < runs.length; i += 1) {
      const r = runs[i];
      const len = r.end - r.start;
      // Never dissolve the central Starter Forest anchor run
      if (r.biomeId === BIOME_NUMERIC_ID.STARTER_FOREST && centerX >= r.start && centerX < r.end) {
        continue;
      }
      if (len < narrowestLen) {
        narrowestLen = len;
        narrowIdx = i;
      }
    }

    if (narrowIdx === -1) {
      break;
    }

    const target = runs[narrowIdx];
    const left = narrowIdx > 0 ? runs[narrowIdx - 1] : null;
    const right = narrowIdx + 1 < runs.length ? runs[narrowIdx + 1] : null;

    let replacementBiome = target.biomeId;
    if (left && right) {
      if (left.biomeId === right.biomeId) {
        replacementBiome = left.biomeId;
      } else {
        const leftLen = left.end - left.start;
        const rightLen = right.end - right.start;
        replacementBiome = leftLen >= rightLen ? left.biomeId : right.biomeId;
      }
    } else if (left) {
      replacementBiome = left.biomeId;
    } else if (right) {
      replacementBiome = right.biomeId;
    }

    if (replacementBiome !== target.biomeId) {
      for (let x = target.start; x < target.end; x += 1) {
        columnBiomes[x] = replacementBiome;
      }
      mergedAny = true;
    }

    // Also guard central starter forest run if somehow pinched below minWidth
    if (!mergedAny && width >= minWidth) {
      break;
    }
  }
}

/**
 * Computes Gaussian-smoothed biome weights per column (`width * 4` floats, each row sums to 1.0)
 * and a fast dominant/interior flag per column.
 */
function computeSmoothedBiomeWeights(
  columnBiomes: Uint8Array,
  width: number
): {
  readonly weights: Float32Array;
  readonly isInterior: Uint8Array;
} {
  const weights = new Float32Array(width * SURFACE_BIOME_COUNT);
  const isInterior = new Uint8Array(width);
  const radius = BIOME_WEIGHT_KERNEL_RADIUS;

  for (let x = 0; x < width; x += 1) {
    const baseIdx = x * SURFACE_BIOME_COUNT;
    let w0 = 0;
    let w1 = 0;
    let w2 = 0;
    let w3 = 0;

    for (let d = -radius; d <= radius; d += 1) {
      let sx = x + d;
      if (sx < 0) {
        sx = 0;
      } else if (sx >= width) {
        sx = width - 1;
      }
      const k = BIOME_WEIGHT_KERNEL[d + radius];
      const b = columnBiomes[sx];
      if (b === 0) {
        w0 += k;
      } else if (b === 1) {
        w1 += k;
      } else if (b === 2) {
        w2 += k;
      } else {
        w3 += k;
      }
    }

    weights[baseIdx] = w0;
    weights[baseIdx + 1] = w1;
    weights[baseIdx + 2] = w2;
    weights[baseIdx + 3] = w3;

    const maxW = Math.max(w0, w1, w2, w3);
    isInterior[x] = maxW >= 0.985 ? 1 : 0;
  }

  return { weights, isInterior };
}

function selectWeightedBiome(
  weights: Float32Array,
  x: number,
  dither01: number
): number {
  const baseIdx = x * SURFACE_BIOME_COUNT;
  const w0 = weights[baseIdx];
  if (dither01 < w0) {
    return 0;
  }
  const w1 = w0 + weights[baseIdx + 1];
  if (dither01 < w1) {
    return 1;
  }
  const w2 = w1 + weights[baseIdx + 2];
  if (dither01 < w2) {
    return 2;
  }
  return 3;
}

function resolveBiomeIntensity(weights: Float32Array, x: number, biomeId: number): number {
  const w = weights[x * SURFACE_BIOME_COUNT + (biomeId & 3)];
  return Math.max(6, Math.min(15, Math.round(6 + w * 9)));
}

function isSafeStandingSpot(world: WorldData, x: number, y: number): boolean {
  if (x < 3 || x >= world.width - 3 || y < 3 || y >= world.height - 2) {
    return false;
  }
  const below = world.getFg(x, y + 1);
  if (!isBlockSolid(below) || below === BLOCK_ID.BEDROCK) {
    return false;
  }
  return (
    world.getFg(x, y) === BLOCK_ID.AIR &&
    world.getFg(x, y - 1) === BLOCK_ID.AIR &&
    world.getFg(x, y - 2) === BLOCK_ID.AIR
  );
}

function findSafeSpawnTile(world: WorldData, surfaceHeights: Int32Array): TileCoord {
  const centerX = Math.floor(world.width / 2);
  const maxOffset = Math.floor(world.width * 0.25);

  for (let offset = 0; offset <= maxOffset; offset += 1) {
    const candidates = offset === 0 ? [centerX] : [centerX + offset, centerX - offset];

    for (const x of candidates) {
      if (x < 4 || x >= world.width - 4) {
        continue;
      }
      const groundY = surfaceHeights[x];
      const groundBlock = world.getFg(x, groundY);
      const isStarterGround =
        groundBlock === BLOCK_ID.GRASS || groundBlock === BLOCK_ID.DIRT;
      if (!isStarterGround) {
        continue;
      }
      if (isSafeStandingSpot(world, x, groundY - 1)) {
        return { x, y: groundY - 1 };
      }
    }
  }

  const fallbackGroundY = surfaceHeights[centerX];
  return { x: centerX, y: Math.max(3, fallbackGroundY - 1) };
}

function findSafeBiomeSurfaceTarget(
  world: WorldData,
  surfaceHeights: Int32Array,
  columnBiomes: Uint8Array,
  targetBiomeNumericId: number,
  preferredCenterX: number,
  minScanX = 10,
  maxScanX = world.width - 10
): TileCoord {
  const width = world.width;
  const startScan = Math.max(10, minScanX);
  const endScan = Math.min(width - 10, maxScanX);
  let bestCoord: TileCoord | null = null;
  let bestScore = -1e9;

  for (let x = startScan; x < endScan; x += 1) {
    if (columnBiomes[x] !== targetBiomeNumericId) {
      continue;
    }
    const groundY = surfaceHeights[x];
    const standingY = groundY - 1;
    if (!isSafeStandingSpot(world, x, standingY)) {
      continue;
    }

    // Prefer interior columns of the biome (neighbors share same biome) so the whole screen looks themed
    let neighborMatches = 0;
    for (let dx = -12; dx <= 12; dx += 3) {
      const nx = x + dx;
      if (nx >= startScan && nx < endScan && columnBiomes[nx] === targetBiomeNumericId) {
        neighborMatches += 1;
      }
    }

    const distPenalty = Math.abs(x - preferredCenterX) * 0.004;
    const score = neighborMatches * 10 - distPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestCoord = { x, y: standingY };
    }
  }

  if (bestCoord) {
    return bestCoord;
  }

  // Deterministic fallback: pick first matching column and ensure a small safe dry ledge
  for (let x = startScan; x < endScan; x += 1) {
    if (columnBiomes[x] !== targetBiomeNumericId) {
      continue;
    }
    const groundY = Math.max(6, Math.min(world.height - 6, surfaceHeights[x]));
    const padBlock =
      targetBiomeNumericId === BIOME_NUMERIC_ID.FIRE_VOLCANIC
        ? BLOCK_ID.VOLCANIC_ROCK
        : targetBiomeNumericId === BIOME_NUMERIC_ID.WATER_COAST
          ? BLOCK_ID.SAND
          : BLOCK_ID.ANCIENT_STONE;
    for (let dx = -2; dx <= 2; dx += 1) {
      world.setFg(x + dx, groundY, padBlock);
      world.setFg(x + dx, groundY - 1, BLOCK_ID.AIR);
      world.setFg(x + dx, groundY - 2, BLOCK_ID.AIR);
      world.setFg(x + dx, groundY - 3, BLOCK_ID.AIR);
    }
    return { x, y: groundY - 1 };
  }

  return findSafeSpawnTile(world, surfaceHeights);
}

function findSafeSkyIslandTarget(
  world: WorldData,
  islands: readonly SkyIslandInfo[]
): TileCoord {
  const centerX = Math.floor(world.width / 2);
  let chosen = islands[0];
  let bestDist = Infinity;

  for (const island of islands) {
    const dist = Math.abs(island.centerX - centerX);
    if (dist < bestDist) {
      bestDist = dist;
      chosen = island;
    }
  }

  if (chosen) {
    for (let dx = 0; dx <= 8; dx += 1) {
      const xs = dx === 0 ? [chosen.centerX] : [chosen.centerX + dx, chosen.centerX - dx];
      for (const x of xs) {
        for (let y = Math.max(3, chosen.topY - 3); y <= chosen.topY + 4; y += 1) {
          if (isSafeStandingSpot(world, x, y)) {
            return { x, y };
          }
        }
      }
    }

    const safeY = Math.max(4, chosen.topY);
    for (let dx = -2; dx <= 2; dx += 1) {
      world.setFg(chosen.centerX + dx, safeY, BLOCK_ID.SKY_STONE);
      world.setFg(chosen.centerX + dx, safeY - 1, BLOCK_ID.AIR);
      world.setFg(chosen.centerX + dx, safeY - 2, BLOCK_ID.AIR);
      world.setFg(chosen.centerX + dx, safeY - 3, BLOCK_ID.AIR);
    }
    return { x: chosen.centerX, y: safeY - 1 };
  }

  return { x: centerX, y: 12 };
}

function createSafeLavaWorldTarget(world: WorldData, lavaStartY: number, lavaPoolLevel: number): TileCoord {
  const centerX = Math.floor(world.width / 2);
  const targetY = Math.max(lavaStartY + 5, Math.min(world.height - 8, lavaPoolLevel - 2));

  // Search for a natural solid ledge right near the lava sea level
  for (let offset = 0; offset <= 120; offset += 2) {
    const xs = offset === 0 ? [centerX] : [centerX + offset, centerX - offset];
    for (const x of xs) {
      if (x < 12 || x >= world.width - 12) {
        continue;
      }
      for (let y = lavaStartY + 4; y <= lavaPoolLevel - 1; y += 1) {
        if (isSafeStandingSpot(world, x, y)) {
          // Ensure glowing lava or crystal is nearby so lighting showcases immediately
          world.setFg(x + 4, y + 1, BLOCK_ID.LAVA);
          world.setFg(x - 4, y, BLOCK_ID.FIRE_CRYSTAL);
          return { x, y };
        }
      }
    }
  }

  // Deterministically carve a clean safe basalt landing ledge overlooking a lava pool
  for (let dx = -5; dx <= 5; dx += 1) {
    const x = centerX + dx;
    for (let dy = -3; dy <= 0; dy += 1) {
      world.setFg(x, targetY + dy, BLOCK_ID.AIR);
      world.setBg(x, targetY + dy, WALL_ID.LAVA_ROCK_WALL);
    }
    world.setFg(x, targetY + 1, Math.abs(dx) <= 3 ? BLOCK_ID.LAVA_ROCK : BLOCK_ID.LAVA);
    world.setFg(x, targetY + 2, BLOCK_ID.LAVA_ROCK);
  }
  world.setFg(centerX - 3, targetY, BLOCK_ID.FIRE_CRYSTAL);
  world.setFg(centerX + 3, targetY, BLOCK_ID.FIRE_CRYSTAL);

  return { x: centerX, y: targetY };
}

function createSafeDeepAbyssTarget(
  world: WorldData,
  lavaStartY: number,
  etherPoolLevel: number
): TileCoord {
  const centerX = Math.floor(world.width / 2);
  const targetY = Math.max(lavaStartY + 5, Math.min(world.height - 8, etherPoolLevel - 2));

  // Carve a guaranteed safe obsidian-basalt landing ledge overlooking glowing turquoise ether pools
  for (let dx = -6; dx <= 6; dx += 1) {
    const x = centerX + dx;
    if (!world.inBounds(x, targetY)) continue;
    for (let dy = -4; dy <= 0; dy += 1) {
      if (world.inBounds(x, targetY + dy)) {
        world.setFg(x, targetY + dy, BLOCK_ID.AIR);
        world.setBg(x, targetY + dy, WALL_ID.ABYSS_WALL);
      }
    }
    if (world.inBounds(x, targetY + 1)) {
      world.setFg(x, targetY + 1, Math.abs(dx) <= 4 ? BLOCK_ID.ABYSS_BASALT : BLOCK_ID.ETHER_POOL_BLOCK);
      world.setBg(x, targetY + 1, WALL_ID.ABYSS_WALL);
    }
    if (world.inBounds(x, targetY + 2)) {
      world.setFg(x, targetY + 2, BLOCK_ID.OBSIDIAN_SLATE);
      world.setBg(x, targetY + 2, WALL_ID.ABYSS_WALL);
    }
  }
  if (world.inBounds(centerX - 4, targetY + 1)) {
    world.setFg(centerX - 4, targetY + 1, BLOCK_ID.SHADOW_ORE);
  }
  if (world.inBounds(centerX + 4, targetY + 1)) {
    world.setFg(centerX + 4, targetY + 1, BLOCK_ID.SHADOW_ORE);
  }

  return { x: centerX, y: targetY };
}

/**
 * v2.5.0 World Gen v3: Carves interconnected winding cave tunnels, natural surface cave entrances,
 * cave stalactites/stalagmites/glowing mushrooms/cobwebs, and 4–6 underground mining cabins.
 */
function applyWorldGenV3CavesAndCabins(
  world: WorldData,
  normalizedSeed: number,
  surfaceHeights: Int32Array,
  basinLiquid: Uint8Array,
  centerX: number,
  isV5: boolean = false
): UndergroundCabinData[] {
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const bg = world.bgWalls;
  const bounds = world.getLayerBounds();
  const surfaceEnd = bounds.surface.endY;
  const undergroundEnd = bounds.underground.endY;
  const deepCavernsEnd = bounds.deep_caverns.endY;
  const lavaStart = bounds.lava_world.startY;
  const rng = new PRNG((normalizedSeed ^ 0x56334341) >>> 0);
  const nextRange = (min: number, max: number): number => min + rng.nextFloat() * (max - min);

  const carveDisc = (cx: number, cy: number, radius: number, preserveSurfaceLiquid = true): void => {
    const rCeil = Math.ceil(radius);
    const rSq = radius * radius;
    const minX = Math.max(4, Math.floor(cx) - rCeil);
    const maxX = Math.min(width - 5, Math.floor(cx) + rCeil);
    const minY = Math.max(bounds.surface.startY, Math.floor(cy) - rCeil);
    const maxY = Math.min(height - 7, Math.floor(cy) + rCeil);
    for (let y = minY; y <= maxY; y += 1) {
      const dy = y - cy;
      const dySq = dy * dy;
      const rowOffset = y * width;
      for (let x = minX; x <= maxX; x += 1) {
        const dx = x - cx;
        if (dx * dx + dySq > rSq) {
          continue;
        }
        // Protect spawn sanctuary top crust
        if (Math.abs(x - centerX) <= 18 && y <= surfaceHeights[x] + 10) {
          continue;
        }
        const idx = rowOffset + x;
        const cur = fg[idx];
        if (cur === BLOCK_ID.BEDROCK) {
          continue;
        }
        if (preserveSurfaceLiquid && (cur === BLOCK_ID.WATER || cur === BLOCK_ID.LAVA) && y < surfaceEnd + 8) {
          continue;
        }
        fg[idx] = BLOCK_ID.AIR;
      }
    }
  };

  // 1. Natural Terraria-style sloped surface cave mouths with overhead rock arch (preserves |ΔsurfaceY| <= 2)
  const entranceCount = width >= 1800 ? 5 : width >= 1000 ? 4 : 3;
  const entranceAnchors: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < entranceCount; i += 1) {
    const frac = (i + 0.5) / entranceCount;
    let ex = Math.floor(width * (0.12 + frac * 0.76) + nextRange(-22, 22));
    ex = Math.max(24, Math.min(width - 25, ex));
    if (Math.abs(ex - centerX) < 26) {
      ex = ex < centerX ? Math.max(24, centerX - 30) : Math.min(width - 25, centerX + 30);
    }
    // Shift off surface liquid basins
    for (let shift = 0; shift < 20 && basinLiquid[ex] !== 0; shift += 1) {
      const candidate = ex + (shift % 2 === 0 ? shift : -shift);
      if (candidate >= 24 && candidate <= width - 25 && basinLiquid[candidate] === 0) {
        ex = candidate;
        break;
      }
    }

    const dir = i % 2 === 0 ? 1 : -1;
    const baseSurfY = surfaceHeights[ex];
    // 1-tile recessed natural approach leading directly into a 4-tile tall arched cave mouth (guarantees |ΔsurfaceY| <= 2)
    for (let step = 1; step <= 3; step += 1) {
      const rx = ex + dir * step;
      if (rx < 10 || rx >= width - 10) break;
      const colSurf = surfaceHeights[rx];
      if (
        world.inBounds(rx, colSurf) &&
        fg[colSurf * width + rx] !== BLOCK_ID.WATER &&
        fg[colSurf * width + rx] !== BLOCK_ID.LAVA
      ) {
        fg[colSurf * width + rx] = BLOCK_ID.AIR;
      }
    }
    // Open 4-tile-tall cave mouth right behind the approach while keeping the natural rock arch at colSurf
    const mouthX = ex + dir * 4;
    if (mouthX >= 10 && mouthX < width - 10) {
      const mouthSurf = surfaceHeights[mouthX];
      for (let d = 1; d <= 4; d += 1) {
        const my = mouthSurf + d;
        if (world.inBounds(mouthX, my) && fg[my * width + mouthX] !== BLOCK_ID.WATER && fg[my * width + mouthX] !== BLOCK_ID.LAVA) {
          fg[my * width + mouthX] = BLOCK_ID.AIR;
        }
      }
    }

    // Sub-surface tunnel begins right behind the cave mouth with a natural rock roof intact above
    let wx = ex + dir * 5;
    let wy = baseSurfY + 4;
    let angle = dir > 0 ? 0.52 : Math.PI - 0.52;
    const steps = rng.nextInt(54, 82);
    for (let s = 0; s < steps; s += 1) {
      const radius = s < 8 ? 2.1 : nextRange(2.0, 3.2);
      const colSurf = surfaceHeights[Math.max(0, Math.min(width - 1, Math.round(wx)))];
      // Keep a minimum 2-tile natural rock arch ceiling under the surface beyond the cave mouth
      const safeWy = Math.max(wy, colSurf + Math.ceil(radius) + 2);
      carveDisc(wx, safeWy, radius, true);
      wy = safeWy;
      angle += nextRange(-0.22, 0.22);
      if (s < 12) {
        // Sloping descent away from entrance mouth
        angle = dir > 0 ? Math.max(0.32, Math.min(1.05, angle)) : Math.max(Math.PI - 1.05, Math.min(Math.PI - 0.32, angle));
      } else {
        if (angle < 0.25) angle = 0.25;
        if (angle > Math.PI - 0.25) angle = Math.PI - 0.25;
      }
      wx += Math.cos(angle) * 2.1;
      wy += Math.sin(angle) * 1.85;
      if (wx < 14 || wx > width - 15 || wy > deepCavernsEnd - 12) {
        break;
      }
      if (s === Math.floor(steps * 0.55) || s === steps - 1) {
        entranceAnchors.push({ x: Math.round(wx), y: Math.round(wy) });
      }
    }
  }

  // 2. Interconnected winding underground & deep cavern tunnel worms
  const wormCount = width >= 1800 ? 26 : width >= 1000 ? 20 : 14;
  const wormWaypoints: Array<{ x: number; y: number }> = [...entranceAnchors];

  for (let w = 0; w < wormCount; w += 1) {
    let wx: number;
    let wy: number;
    // Half of worms branch from an existing waypoint to guarantee interconnected cave networks!
    if (wormWaypoints.length > 0 && w % 2 === 1) {
      const anchor = wormWaypoints[rng.nextInt(0, wormWaypoints.length - 1)];
      wx = anchor.x;
      wy = anchor.y;
    } else {
      wx = nextRange(18, width - 19);
      wy = nextRange(surfaceEnd + 8, deepCavernsEnd - 14);
    }

    let angle = nextRange(0, Math.PI * 2);
    const steps = rng.nextInt(44, 78);
    let baseRadius = nextRange(2.0, 3.2);

    for (let s = 0; s < steps; s += 1) {
      baseRadius = Math.max(1.8, Math.min(3.5, baseRadius + nextRange(-0.22, 0.22)));
      carveDisc(wx, wy, baseRadius, true);

      // Gentle meander with horizontal preference in underground galleries
      angle += nextRange(-0.34, 0.34);
      const stepX = Math.cos(angle) * 2.3;
      const stepY = Math.sin(angle) * 1.65;
      wx += stepX;
      wy += stepY;

      if (wx < 12) {
        wx = 12;
        angle = nextRange(-0.6, 0.6);
      } else if (wx > width - 13) {
        wx = width - 13;
        angle = Math.PI + nextRange(-0.6, 0.6);
      }
      if (wy < surfaceEnd + 4) {
        wy = surfaceEnd + 4;
        angle = Math.abs(angle);
      } else if (wy > lavaStart + 8) {
        wy = lavaStart + 8;
        angle = -Math.abs(angle);
      }

      if (s === Math.floor(steps * 0.5)) {
        wormWaypoints.push({ x: Math.round(wx), y: Math.round(wy) });
      }
    }
  }

  // 3. Place 4–6 Underground Abandoned Mining Cabins with timber walls, platform loft, torch, cobwebs & treasure chest
  const cabinCount = width >= 1800 ? 6 : width >= 1000 ? 5 : 4;
  const cabins: UndergroundCabinData[] = [];
  const cabinHalfW = 5;
  const cabinHalfH = 3;

  for (let c = 0; c < cabinCount; c += 1) {
    const bandMinX = Math.floor(width * (0.12 + (c / cabinCount) * 0.76));
    const bandMaxX = Math.floor(width * (0.12 + ((c + 1) / cabinCount) * 0.76)) - 14;
    let cx = rng.nextInt(Math.max(24, bandMinX), Math.max(25, Math.min(width - 25, bandMaxX)));
    if (Math.abs(cx - centerX) < 24) {
      cx = cx < centerX ? Math.max(24, centerX - 28) : Math.min(width - 25, centerX + 28);
    }
    const inDeep = c % 2 === 1;
    const minCy = inDeep ? undergroundEnd + 14 : surfaceEnd + 16;
    const maxCy = inDeep ? deepCavernsEnd - 16 : undergroundEnd - 12;
    const cy = rng.nextInt(Math.min(minCy, maxCy - 1), Math.max(minCy, maxCy));

    const minX = cx - cabinHalfW;
    const maxX = cx + cabinHalfW;
    const minY = cy - cabinHalfH;
    const maxY = cy + cabinHalfH;

    // Carve cabin shell and surrounding short entry passages
    for (let dx = -cabinHalfW - 4; dx <= cabinHalfW + 4; dx += 1) {
      const tx = cx + dx;
      if (tx < 8 || tx >= width - 8) continue;
      if (Math.abs(dx) > cabinHalfW) {
        // Short natural mine entrance connecting cabin to cave tunnels
        for (let dy = 0; dy <= 2; dy += 1) {
          const ty = cy + dy;
          if (world.inBounds(tx, ty)) {
            world.setFg(tx, ty, BLOCK_ID.AIR);
          }
        }
        continue;
      }

      for (let dy = -cabinHalfH; dy <= cabinHalfH; dy += 1) {
        const ty = cy + dy;
        if (!world.inBounds(tx, ty)) continue;

        const isCeiling = dy === -cabinHalfH;
        const isFloor = dy === cabinHalfH;
        const isOuterWall = dx === -cabinHalfW || dx === cabinHalfW;
        const isDoorway = isOuterWall && (dy === 1 || dy === 2);

        world.setBg(tx, ty, WALL_ID.DIRT_WALL);

        if (isCeiling || isFloor) {
          world.setFg(tx, ty, BLOCK_ID.ANCIENT_STONE);
        } else if (isOuterWall && !isDoorway) {
          world.setFg(tx, ty, BLOCK_ID.STONE);
        } else {
          world.setFg(tx, ty, BLOCK_ID.AIR);
        }
      }
    }

    // Interior wooden beams / loft platform, table, chair, torches, cobwebs & treasure chest
    for (let dx = -3; dx <= 3; dx += 1) {
      if (dx !== 0) {
        world.setFg(cx + dx, cy - 1, BLOCK_ID.WOODEN_PLATFORM);
      }
    }
    const chestX = cx;
    const chestY = cy + 2;
    world.setFg(chestX, chestY, BLOCK_ID.WOODEN_CHEST);
    world.setFg(cx - 3, cy + 2, BLOCK_ID.WOODEN_TABLE);
    world.setFg(cx - 2, cy + 2, BLOCK_ID.WOODEN_CHAIR);
    world.setFg(cx - 3, cy - 2, BLOCK_ID.TORCH);
    world.setFg(cx + 3, cy - 2, BLOCK_ID.TORCH);
    world.setFg(cx + 4, cy - 2, BLOCK_ID.COBWEB);
    world.setFg(cx - 4, cy - 2, BLOCK_ID.COBWEB);
    world.setFg(cx + 3, cy + 2, BLOCK_ID.GLOWING_MUSHROOM);

    // Connect cabin cleanly into nearest cave tunnel with a winding drift shaft
    const driftDir = c % 2 === 0 ? 1 : -1;
    let dxPos = cx + driftDir * (cabinHalfW + 3);
    let dyPos = cy + 1;
    for (let s = 0; s < 16; s += 1) {
      carveDisc(dxPos, dyPos, 2.0, true);
      dxPos += driftDir * 2.0;
      dyPos += nextRange(-1.1, 1.1);
      if (dxPos < 10 || dxPos > width - 11 || dyPos < surfaceEnd + 6 || dyPos > deepCavernsEnd - 10) {
        break;
      }
    }

    cabins.push(
      Object.freeze({
        id: `underground_cabin_${c + 1}`,
        centerX: cx,
        centerY: cy,
        chestX,
        chestY,
        bounds: Object.freeze({ minX, maxX, minY, maxY }),
        layer: world.getLayerAtY(cy),
      })
    );
  }

  // 4. Decorate underground & deep cavern tunnels with stalactites, stalagmites, glowing mushrooms & cobwebs
  const isInsideCabin = (x: number, y: number): boolean => {
    for (let i = 0; i < cabins.length; i += 1) {
      const b = cabins[i].bounds;
      if (x >= b.minX - 1 && x <= b.maxX + 1 && y >= b.minY - 1 && y <= b.maxY + 1) {
        return true;
      }
    }
    return false;
  };

  const decorStartY = surfaceEnd + 4;
  const decorEndY = Math.min(lavaStart - 2, height - 10);
  for (let y = decorStartY; y < decorEndY; y += 1) {
    const rowOffset = y * width;
    const isDeep = y >= undergroundEnd;
    for (let x = 6; x < width - 6; x += 1) {
      const idx = rowOffset + x;
      if (fg[idx] !== BLOCK_ID.AIR || bg[idx] === WALL_ID.NONE) {
        continue;
      }
      if (isInsideCabin(x, y)) {
        continue;
      }

      const above = fg[idx - width];
      const below = fg[idx + width];
      const left = fg[idx - 1];
      const right = fg[idx + 1];
      const aboveSolid = above < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[above] === 1;
      const belowSolid = below < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[below] === 1;
      const sideSolid =
        (left < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[left] === 1) ||
        (right < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[right] === 1);

      const h = hashDither01(x, y, normalizedSeed ^ 0x25c0de);

      if (aboveSolid && sideSolid && !belowSolid && h < 0.085) {
        fg[idx] = BLOCK_ID.COBWEB;
      } else if (aboveSolid && !belowSolid && h >= 0.085 && h < 0.195) {
        fg[idx] = BLOCK_ID.STALACTITE;
      } else if (belowSolid && !aboveSolid) {
        const biomeId = world.biomeMap[idx] & 0x0f;
        if (isDeep && biomeId !== BIOME_NUMERIC_ID.FIRE_VOLCANIC && h < 0.085) {
          fg[idx] = BLOCK_ID.GLOWING_MUSHROOM;
        } else if (!isDeep && h < 0.032) {
          fg[idx] = BLOCK_ID.GLOWING_MUSHROOM;
        } else if (h >= 0.12 && h < 0.22) {
          fg[idx] = BLOCK_ID.STALAGMITE;
        }
      }
    }
  }

  // v2.8.0 World Gen v5: Starter Forest natural surface cave mouths (≥2 within 22..75 tiles of spawn)
  // and horizontal/diagonal central cavern connecting galleries (strictly preserving v3/v4 when isV5=false).
  if (isV5) {
    const v5Rng = new PRNG((normalizedSeed ^ 0x56354341) >>> 0);
    const v5Range = (min: number, max: number): number => min + v5Rng.nextFloat() * (max - min);
    const starterAnchors: Array<{ x: number; y: number }> = [];

    // Guaranteed >= 2 natural arched surface cave mouths in Starter Forest (one left, one right of spawn)
    const starterSides: ReadonlyArray<{ readonly sign: -1 | 1; readonly slopeDir: -1 | 1 }> = [
      { sign: -1, slopeDir: -1 },
      { sign: 1, slopeDir: 1 },
    ];

    for (const side of starterSides) {
      let ex = centerX + side.sign * v5Rng.nextInt(32, 62);
      ex = Math.max(24, Math.min(width - 25, ex));

      // Shift off any surface liquid basin while remaining inside 22..75 tiles of spawn
      for (let shift = 0; shift < 26 && basinLiquid[ex] !== 0; shift += 1) {
        const candidate = ex + (shift % 2 === 0 ? shift : -shift);
        const distFromSpawn = Math.abs(candidate - centerX);
        if (
          candidate >= 24 &&
          candidate <= width - 25 &&
          distFromSpawn >= 22 &&
          distFromSpawn <= 75 &&
          basinLiquid[candidate] === 0
        ) {
          ex = candidate;
          break;
        }
      }

      const dir = side.slopeDir;
      const baseSurfY = surfaceHeights[ex];

      // Natural 2-step recessed dirt approach with guaranteed solid floor (preserves |ΔsurfaceY| <= 2)
      const step1X = ex + dir;
      const step2X = ex + dir * 2;
      if (step1X >= 10 && step1X < width - 10) {
        const s1 = surfaceHeights[step1X];
        if (
          world.inBounds(step1X, s1) &&
          world.inBounds(step1X, s1 + 1) &&
          fg[s1 * width + step1X] !== BLOCK_ID.WATER &&
          fg[s1 * width + step1X] !== BLOCK_ID.LAVA
        ) {
          fg[s1 * width + step1X] = BLOCK_ID.AIR;
          if (!BLOCK_SOLID_LUT[fg[(s1 + 1) * width + step1X]]) {
            fg[(s1 + 1) * width + step1X] = BLOCK_ID.DIRT;
          }
        }
      }
      if (step2X >= 10 && step2X < width - 10) {
        const s2 = surfaceHeights[step2X];
        if (
          world.inBounds(step2X, s2) &&
          world.inBounds(step2X, s2 + 2) &&
          fg[s2 * width + step2X] !== BLOCK_ID.WATER &&
          fg[s2 * width + step2X] !== BLOCK_ID.LAVA
        ) {
          fg[s2 * width + step2X] = BLOCK_ID.AIR;
          fg[(s2 + 1) * width + step2X] = BLOCK_ID.AIR;
          if (!BLOCK_SOLID_LUT[fg[(s2 + 2) * width + step2X]]) {
            fg[(s2 + 2) * width + step2X] = BLOCK_ID.DIRT;
          }
        }
      }

      // Open 3-tile-tall arched cave mouth tucked beneath a guaranteed solid grass/dirt roof overhang
      for (let mStep = 3; mStep <= 5; mStep += 1) {
        const mx = ex + dir * mStep;
        if (mx < 10 || mx >= width - 10) break;
        const mouthSurf = surfaceHeights[mx];
        // Guarantee solid top arch roof so surface continuity stays <= 2 everywhere
        if (world.inBounds(mx, mouthSurf) && !BLOCK_SOLID_LUT[fg[mouthSurf * width + mx]]) {
          fg[mouthSurf * width + mx] = BLOCK_ID.GRASS;
        }
        const tunnelTop = mStep === 3 ? 1 : 2;
        const tunnelBot = mStep === 3 ? 4 : 5;
        for (let d = tunnelTop; d <= tunnelBot; d += 1) {
          const my = mouthSurf + d;
          if (
            world.inBounds(mx, my) &&
            fg[my * width + mx] !== BLOCK_ID.WATER &&
            fg[my * width + mx] !== BLOCK_ID.LAVA
          ) {
            fg[my * width + mx] = BLOCK_ID.AIR;
          }
        }
      }

      // Sloping diagonal descent into the Starter Forest underground cave network
      let wx = ex + dir * 6;
      let wy = baseSurfY + 6;
      let angle = dir > 0 ? 0.56 : Math.PI - 0.56;
      const steps = v5Rng.nextInt(58, 84);
      for (let s = 0; s < steps; s += 1) {
        const radius = s < 8 ? 2.2 : v5Range(2.2, 3.3);
        const colSurf = surfaceHeights[Math.max(0, Math.min(width - 1, Math.round(wx)))];
        const safeWy = Math.max(wy, colSurf + Math.ceil(radius) + 3);
        carveDisc(wx, safeWy, radius, true);
        wy = safeWy;
        angle += v5Range(-0.2, 0.2);
        if (s < 14) {
          angle =
            dir > 0
              ? Math.max(0.36, Math.min(1.02, angle))
              : Math.max(Math.PI - 1.02, Math.min(Math.PI - 0.36, angle));
        } else {
          // Gently curve back toward central Starter Forest caverns
          const pullToCenter = wx > centerX + 95 ? 0.14 : wx < centerX - 95 ? -0.14 : 0;
          angle = Math.max(0.22, Math.min(Math.PI - 0.22, angle + pullToCenter));
        }
        wx += Math.cos(angle) * 2.15;
        wy += Math.sin(angle) * 1.85;
        if (wx < 16 || wx > width - 17 || wy > deepCavernsEnd - 14) {
          break;
        }
        if (s === Math.floor(steps * 0.45) || s === Math.floor(steps * 0.85)) {
          starterAnchors.push({ x: Math.round(wx), y: Math.round(wy) });
        }
      }
    }

    // Horizontal & diagonal connecting tunnels bridging central Starter Forest cave pockets
    const corridorSpan = Math.min(130, Math.floor(width * 0.14));
    const corridorLevels: ReadonlyArray<number> = [
      Math.min(undergroundEnd - 10, surfaceEnd + 22),
      Math.min(deepCavernsEnd - 24, undergroundEnd + 16),
      Math.min(deepCavernsEnd - 12, Math.floor((undergroundEnd + deepCavernsEnd) * 0.56)),
    ];

    for (let cIdx = 0; cIdx < corridorLevels.length; cIdx += 1) {
      const targetY = corridorLevels[cIdx];
      let wx = Math.max(18, centerX - corridorSpan + v5Rng.nextInt(-10, 14));
      const endX = Math.min(width - 19, centerX + corridorSpan + v5Rng.nextInt(-14, 10));
      let wy = targetY + v5Range(-6, 6);
      let dyTrend = v5Range(-0.32, 0.32);

      while (wx < endX) {
        const radius = v5Range(2.0, 3.1);
        carveDisc(wx, wy, radius, true);
        dyTrend = Math.max(-0.55, Math.min(0.55, dyTrend + v5Range(-0.18, 0.18)));
        // Gentle pull back toward corridor band
        dyTrend += (targetY - wy) * 0.03;
        wx += v5Range(2.1, 2.7);
        wy = Math.max(surfaceEnd + 12, Math.min(deepCavernsEnd - 14, wy + dyTrend * 1.9));
      }
    }

    // Vertical/diagonal shaft connectors linking the starter cave anchors down to the central galleries
    for (const anchor of starterAnchors) {
      let wx = anchor.x;
      let wy = anchor.y;
      const targetX = centerX + v5Rng.nextInt(-42, 42);
      const targetY = corridorLevels[1];
      const steps = 38;
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        const cx = wx + (targetX - wx) * t + Math.sin(t * Math.PI * 2.5) * 6;
        const cy = wy + (targetY - wy) * t + Math.cos(t * Math.PI * 2) * 3;
        if (cx >= 18 && cx <= width - 19 && cy >= surfaceEnd + 10 && cy <= deepCavernsEnd - 14) {
          carveDisc(cx, cy, v5Range(1.9, 2.7), true);
        }
      }
    }
  }

  return cabins;
}

/**
 * v2.6.0 World Gen v4: Deterministic compact ore pocket stamper (3–8 block veins, rare Gold Ore,
 * zero 20–30 block bands, total map ore ratio kept cleanly within ~2–4.5% of solid terrain).
 */
const V4_ORE_BLOCK_SET = new Set<number>([
  BLOCK_ID.COPPER_ORE,
  BLOCK_ID.IRON_ORE,
  BLOCK_ID.GOLD_ORE,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.WATER_SILVER_ORE,
  BLOCK_ID.CORAL_CRYSTAL,
  BLOCK_ID.EARTH_ORE,
]);

function stampCompactOreVeinsV4(
  world: WorldData,
  normalizedSeed: number,
  surfaceHeights: Int32Array,
  undergroundCabins: readonly UndergroundCabinData[]
): void {
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const biomeMap = world.biomeMap;
  const bounds = world.getLayerBounds();
  const rng = new PRNG((normalizedSeed ^ 0x56344f52) >>> 0);

  const isInsideAnyCabin = (x: number, y: number): boolean => {
    for (let i = 0; i < undergroundCabins.length; i += 1) {
      const b = undergroundCabins[i].bounds;
      if (x >= b.minX - 2 && x <= b.maxX + 2 && y >= b.minY - 2 && y <= b.maxY + 2) {
        return true;
      }
    }
    return false;
  };

  const hasNearbyOre = (cx: number, cy: number, radius: number): boolean => {
    const minX = Math.max(2, cx - radius);
    const maxX = Math.min(width - 3, cx + radius);
    const minY = Math.max(2, cy - radius);
    const maxY = Math.min(height - 5, cy + radius);
    for (let y = minY; y <= maxY; y += 1) {
      const row = y * width;
      for (let x = minX; x <= maxX; x += 1) {
        if (V4_ORE_BLOCK_SET.has(fg[row + x])) {
          return true;
        }
      }
    }
    return false;
  };

  const isEligibleHost = (x: number, y: number, allowedHosts: ReadonlySet<number>): boolean => {
    if (x < 3 || x >= width - 3 || y < bounds.surface.startY + 4 || y >= height - 5) {
      return false;
    }
    if (y < surfaceHeights[x] + 4) {
      return false;
    }
    if (isInsideAnyCabin(x, y)) {
      return false;
    }
    return allowedHosts.has(fg[y * width + x]);
  };

  const stampPocket = (
    originX: number,
    originY: number,
    oreBlockId: number,
    targetSize: number,
    allowedHosts: ReadonlySet<number>,
    maxChebyshevRadius: number
  ): number => {
    if (!isEligibleHost(originX, originY, allowedHosts)) {
      return 0;
    }
    // Keep pockets cleanly isolated so two veins never fuse into giant 15–30 block bands
    if (hasNearbyOre(originX, originY, 2)) {
      return 0;
    }

    const placedX: number[] = [originX];
    const placedY: number[] = [originY];
    const visited = new Set<number>([originY * width + originX]);
    fg[originY * width + originX] = oreBlockId;

    const dirs: ReadonlyArray<readonly [number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let attempts = 0;
    while (placedX.length < targetSize && attempts < targetSize * 8) {
      attempts += 1;
      const pick = rng.nextInt(0, placedX.length - 1);
      const dir = dirs[rng.nextInt(0, 3)];
      const nx = placedX[pick] + dir[0];
      const ny = placedY[pick] + dir[1];
      if (
        Math.abs(nx - originX) > maxChebyshevRadius ||
        Math.abs(ny - originY) > maxChebyshevRadius
      ) {
        continue;
      }
      const nIdx = ny * width + nx;
      if (visited.has(nIdx)) {
        continue;
      }
      if (!isEligibleHost(nx, ny, allowedHosts)) {
        continue;
      }
      // Also guarantee this cell does not bridge into a separate neighboring vein
      let touchesExternalOre = false;
      for (let d = 0; d < dirs.length; d += 1) {
        const ax = nx + dirs[d][0];
        const ay = ny + dirs[d][1];
        const aIdx = ay * width + ax;
        if (!visited.has(aIdx) && ax >= 0 && ax < width && ay >= 0 && ay < height && V4_ORE_BLOCK_SET.has(fg[aIdx])) {
          touchesExternalOre = true;
          break;
        }
      }
      if (touchesExternalOre) {
        continue;
      }

      visited.add(nIdx);
      fg[nIdx] = oreBlockId;
      placedX.push(nx);
      placedY.push(ny);
    }

    return placedX.length;
  };

  const STONE_HOSTS = new Set<number>([BLOCK_ID.STONE, BLOCK_ID.DEEP_STONE, BLOCK_ID.ANCIENT_STONE]);
  const IRON_HOSTS = new Set<number>([
    BLOCK_ID.STONE,
    BLOCK_ID.DEEP_STONE,
    BLOCK_ID.ANCIENT_STONE,
    BLOCK_ID.OCEAN_STONE,
  ]);
  const GOLD_HOSTS = new Set<number>([
    BLOCK_ID.STONE,
    BLOCK_ID.DEEP_STONE,
    BLOCK_ID.ANCIENT_STONE,
    BLOCK_ID.OCEAN_STONE,
    BLOCK_ID.VOLCANIC_ROCK,
  ]);
  const VOLCANIC_HOSTS = new Set<number>([BLOCK_ID.VOLCANIC_ROCK, BLOCK_ID.LAVA_ROCK, BLOCK_ID.DEEP_STONE]);
  const OCEAN_HOSTS = new Set<number>([BLOCK_ID.OCEAN_STONE, BLOCK_ID.DEEP_STONE]);
  const EARTH_HOSTS = new Set<number>([BLOCK_ID.ANCIENT_STONE, BLOCK_ID.DEEP_STONE]);
  const LAVA_HOSTS = new Set<number>([BLOCK_ID.LAVA_ROCK]);

  const worldScale = (width * height) / (1600 * 520);
  const surfaceEnd = bounds.surface.endY;
  const undergroundStart = bounds.underground.startY;
  const undergroundEnd = bounds.underground.endY;
  const deepStart = bounds.deep_caverns.startY;
  const deepEnd = bounds.deep_caverns.endY;
  const lavaStart = bounds.lava_world.startY;
  const lavaEnd = height - 6;

  // 1. Copper Ore: compact 4–8 block pockets in upper underground & lower surface stone
  const copperAttempts = Math.round(720 * worldScale);
  for (let i = 0; i < copperAttempts; i += 1) {
    const x = rng.nextInt(5, width - 6);
    const minY = Math.min(undergroundEnd - 4, surfaceHeights[x] + 7);
    const maxY = Math.max(minY + 1, undergroundEnd + 18);
    const y = rng.nextInt(minY, Math.min(deepEnd - 6, maxY));
    stampPocket(x, y, BLOCK_ID.COPPER_ORE, rng.nextInt(4, 8), STONE_HOSTS, 2);
  }

  // 2. Iron Ore: compact 4–8 block pockets in underground & deep caverns
  const ironAttempts = Math.round(760 * worldScale);
  for (let i = 0; i < ironAttempts; i += 1) {
    const x = rng.nextInt(5, width - 6);
    const minY = Math.max(surfaceHeights[x] + 10, undergroundStart - 4);
    const maxY = Math.max(minY + 1, deepEnd - 4);
    const y = rng.nextInt(minY, maxY);
    stampPocket(x, y, BLOCK_ID.IRON_ORE, rng.nextInt(4, 8), IRON_HOSTS, 2);
  }

  // 3. Rare Gold Ore: compact 3–6 block pockets in lower underground & deep caverns
  const goldAttempts = Math.round(420 * worldScale);
  for (let i = 0; i < goldAttempts; i += 1) {
    const x = rng.nextInt(5, width - 6);
    const minY = Math.max(surfaceEnd + 10, undergroundStart + Math.floor((undergroundEnd - undergroundStart) * 0.35));
    const maxY = Math.max(minY + 1, deepEnd - 3);
    const y = rng.nextInt(minY, maxY);
    stampPocket(x, y, BLOCK_ID.GOLD_ORE, rng.nextInt(3, 6), GOLD_HOSTS, 2);
  }

  // 4. Biome-specific Elemental Ores & Crystals: compact 3–5 block pockets
  const biomeOreAttempts = Math.round(1350 * worldScale);
  for (let i = 0; i < biomeOreAttempts; i += 1) {
    const x = rng.nextInt(5, width - 6);
    const minY = Math.min(deepEnd - 6, surfaceHeights[x] + 6);
    const maxY = Math.max(minY + 1, deepEnd - 3);
    const y = rng.nextInt(minY, maxY);
    const bId = biomeMap[y * width + x] & 0x0f;

    if (bId === BIOME_NUMERIC_ID.FIRE_VOLCANIC) {
      const isCrystal = y >= deepStart - 10 ? rng.nextFloat() < 0.42 : rng.nextFloat() < 0.28;
      stampPocket(
        x,
        y,
        isCrystal ? BLOCK_ID.FIRE_CRYSTAL : BLOCK_ID.FIRE_IRON_ORE,
        rng.nextInt(3, 5),
        VOLCANIC_HOSTS,
        2
      );
    } else if (bId === BIOME_NUMERIC_ID.WATER_COAST) {
      const isCrystal = y >= deepStart - 10 ? rng.nextFloat() < 0.42 : rng.nextFloat() < 0.28;
      stampPocket(
        x,
        y,
        isCrystal ? BLOCK_ID.CORAL_CRYSTAL : BLOCK_ID.WATER_SILVER_ORE,
        rng.nextInt(3, 5),
        OCEAN_HOSTS,
        2
      );
    } else if (bId === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
      stampPocket(x, y, BLOCK_ID.EARTH_ORE, rng.nextInt(3, 5), EARTH_HOSTS, 2);
    }
  }

  // 5. Lava World compact Fire Crystal & Fire Iron pockets (3–5 blocks)
  const lavaOreAttempts = Math.round(280 * worldScale);
  for (let i = 0; i < lavaOreAttempts; i += 1) {
    const x = rng.nextInt(5, width - 6);
    const y = rng.nextInt(lavaStart + 2, Math.max(lavaStart + 3, lavaEnd));
    const oreId = rng.nextFloat() < 0.55 ? BLOCK_ID.FIRE_CRYSTAL : BLOCK_ID.FIRE_IRON_ORE;
    stampPocket(x, y, oreId, rng.nextInt(3, 5), LAVA_HOSTS, 2);
  }
}

/**
 * v3.7.2 WorldGen v6: Organic geological rock & soil pockets inside plain DIRT, STONE,
 * and DEEP_STONE tiles only. Never overwrites ores, cabins, dungeons, chests, bedrock,
 * liquids, air caves, or surface grass/flora.
 */
function applyWorldGenV6NaturalGeology(
  world: WorldData,
  seed: number,
  surfaceHeights: Int32Array
): void {
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const bounds = world.getLayerBounds();
  const rootRng = new PRNG(seed).fork('v6_geology');
  const clayNoise = new Noise2D(rootRng.fork('clay').seed);
  const gravelNoise = new Noise2D(rootRng.fork('gravel').seed);
  const mossNoise = new Noise2D(rootRng.fork('moss').seed);
  const graniteNoise = new Noise2D(rootRng.fork('granite').seed);
  const marbleNoise = new Noise2D(rootRng.fork('marble').seed);
  const slateNoise = new Noise2D(rootRng.fork('slate').seed);
  const edgeSeed = rootRng.fork('edge').seed;

  const yStart = Math.max(1, bounds.surface.startY + 2);
  const yEnd = Math.min(height - 3, bounds.deep_caverns.endY);

  for (let y = yStart; y <= yEnd; y += 1) {
    const rowOffset = y * width;
    const isUnderground = y >= bounds.underground.startY - 6;
    const isDeep = y >= bounds.deep_caverns.startY - 8;

    for (let x = 2; x < width - 2; x += 1) {
      const idx = rowOffset + x;
      const cur = fg[idx];
      if (
        cur !== BLOCK_ID.DIRT &&
        cur !== BLOCK_ID.STONE &&
        cur !== BLOCK_ID.DEEP_STONE
      ) {
        continue;
      }
      const depth = y - surfaceHeights[x];
      if (depth < 4) {
        continue;
      }

      const dither = (hashDither01(x, y, edgeSeed) - 0.5) * 0.08;

      if (cur === BLOCK_ID.DIRT) {
        const clayVal = clayNoise.sample(x * 0.075, y * 0.095) + dither;
        if (clayVal > 0.34) {
          fg[idx] = BLOCK_ID.CLAY_BLOCK;
          continue;
        }
        const gravelVal = gravelNoise.sample(x * 0.09 + 19.4, y * 0.11 - 7.1) + dither;
        if (gravelVal > 0.38) {
          fg[idx] = BLOCK_ID.GRAVEL_BLOCK;
          continue;
        }
      } else if (cur === BLOCK_ID.STONE) {
        if (isUnderground) {
          // Prefer mossy stone near cave air pockets for damp subterranean atmosphere
          const nearAir =
            fg[idx - 1] === BLOCK_ID.AIR ||
            fg[idx + 1] === BLOCK_ID.AIR ||
            fg[idx - width] === BLOCK_ID.AIR ||
            fg[idx + width] === BLOCK_ID.AIR;
          const mossVal = mossNoise.sample(x * 0.082 - 11.2, y * 0.09 + 5.7) + dither;
          if ((nearAir && mossVal > 0.14) || mossVal > 0.42) {
            fg[idx] = BLOCK_ID.MOSSY_STONE;
            continue;
          }
          const gravelVal = gravelNoise.sample(x * 0.085 + 23.1, y * 0.1) + dither;
          if (gravelVal > 0.4) {
            fg[idx] = BLOCK_ID.GRAVEL_BLOCK;
            continue;
          }
          const clayVal = clayNoise.sample(x * 0.07 - 5.3, y * 0.085 + 13.7) + dither;
          if (depth < 42 && clayVal > 0.42) {
            fg[idx] = BLOCK_ID.CLAY_BLOCK;
            continue;
          }
          const slateVal = slateNoise.sample(x * 0.068 + 41.2, y * 0.115) + dither;
          if (slateVal > 0.44) {
            fg[idx] = BLOCK_ID.SLATE_BLOCK;
            continue;
          }
        }
      } else if (cur === BLOCK_ID.DEEP_STONE && isDeep) {
        const graniteVal = graniteNoise.sample(x * 0.062 + 7.9, y * 0.072 - 15.2) + dither;
        if (graniteVal > 0.34) {
          fg[idx] = BLOCK_ID.GRANITE_BLOCK;
          continue;
        }
        const marbleVal = marbleNoise.sample(x * 0.064 - 27.5, y * 0.078 + 9.4) + dither;
        if (marbleVal > 0.36) {
          fg[idx] = BLOCK_ID.MARBLE_BLOCK;
          continue;
        }
        const slateVal = slateNoise.sample(x * 0.072 + 41.2, y * 0.12) + dither;
        if (slateVal > 0.32) {
          fg[idx] = BLOCK_ID.SLATE_BLOCK;
          continue;
        }
        const nearAir =
          fg[idx - 1] === BLOCK_ID.AIR ||
          fg[idx + 1] === BLOCK_ID.AIR ||
          fg[idx - width] === BLOCK_ID.AIR ||
          fg[idx + width] === BLOCK_ID.AIR;
        const mossVal = mossNoise.sample(x * 0.08 - 11.2, y * 0.095 + 5.7) + dither;
        if (nearAir && mossVal > 0.22) {
          fg[idx] = BLOCK_ID.MOSSY_STONE;
        }
      }
    }
  }
}

/**
 * v3.9.0 World Gen v7 post-pass:
 * Enriches floating Sky Islands with puffy cloud undersides, >=6-tile fishable sky ponds,
 * Sunplate Brick mini-temples housing guaranteed sky treasure chests, and Sky Ore veins.
 * Strictly gated behind `worldGenVersion >= 7` so v2..v6 worlds & checksums remain bit-identical.
 */
function applyWorldGenV7SkyIslands(
  world: WorldData,
  normalizedSeed: number,
  skyIslands: readonly SkyIslandInfo[]
): readonly TileCoord[] {
  const rng = new PRNG(normalizedSeed ^ 0x573907a1);
  const skyEndY = world.getLayerBounds().sky.endY;
  const skyChests: TileCoord[] = [];

  for (let i = 0; i < skyIslands.length; i += 1) {
    const island = skyIslands[i];
    const cx = island.centerX;
    const topY = island.topY;

    // 1. Puffy layered CLOUD_BLOCK tufts beneath the island arch
    for (let dx = -12; dx <= 12; dx += 1) {
      const x = cx + dx;
      if (x < 4 || x >= world.width - 4) {
        continue;
      }
      // Find lowest solid block of the island in this column
      let bottomY = -1;
      for (let y = Math.min(skyEndY - 2, topY + 13); y >= topY; y -= 1) {
        const fg = world.getFg(x, y);
        if (fg !== BLOCK_ID.AIR && fg !== BLOCK_ID.WATER) {
          bottomY = y;
          break;
        }
      }
      if (bottomY < 0) {
        continue;
      }
      const puffDepth = Math.abs(dx) % 4 === 0 ? 2 : 1;
      for (let py = 1; py <= puffDepth; py += 1) {
        const ty = bottomY + py;
        if (ty < skyEndY - 1 && world.getFg(x, ty) === BLOCK_ID.AIR) {
          world.setFg(x, ty, BLOCK_ID.CLOUD_BLOCK);
          world.setBg(x, ty, WALL_ID.SKY_CLOUD_WALL);
          world.setBiomeCell(x, ty, BIOME_NUMERIC_ID.AIR_SKY, 14);
        }
      }
    }

    // 2. Fishable Sky Pond (>= 8 tiles of WATER: 4 wide x 2 deep) on the left wing of the island
    const pondStartX = Math.max(5, cx - 10);
    const pondEndX = Math.min(world.width - 6, pondStartX + 3);
    const pondSurfaceY = Math.max(6, topY + 1);
    const pondBottomY = Math.min(skyEndY - 3, pondSurfaceY + 1);
    // Build solid watertight rim around and beneath the pond
    for (let x = pondStartX - 1; x <= pondEndX + 1; x += 1) {
      for (let y = pondSurfaceY; y <= pondBottomY + 1; y += 1) {
        const isBasinWall = x === pondStartX - 1 || x === pondEndX + 1 || y === pondBottomY + 1;
        if (isBasinWall) {
          world.setFg(x, y, y === pondBottomY + 1 ? BLOCK_ID.CLOUD_BLOCK : BLOCK_ID.SKY_STONE);
          world.setBg(x, y, WALL_ID.SKY_CLOUD_WALL);
        } else {
          world.setFg(x, y, BLOCK_ID.WATER);
          world.setBg(x, y, WALL_ID.SKY_CLOUD_WALL);
        }
        world.setBiomeCell(x, y, BIOME_NUMERIC_ID.AIR_SKY, 15);
      }
      // Ensure open air above the pond for clear fishing cast line
      if (x >= pondStartX && x <= pondEndX) {
        for (let clearY = Math.max(2, pondSurfaceY - 3); clearY < pondSurfaceY; clearY += 1) {
          world.setFg(x, clearY, BLOCK_ID.AIR);
        }
      }
    }

    // 3. Sunplate Brick Mini-Temple with guaranteed Sky Chest on the right wing of the island
    const templeCenterX = Math.min(world.width - 8, Math.max(8, cx + 6));
    const floorY = Math.max(8, topY);
    const leftWallX = templeCenterX - 3;
    const rightWallX = templeCenterX + 3;
    const roofY = Math.max(3, floorY - 4);

    // Solid foundation floor under temple so it never floats disconnected
    for (let x = leftWallX; x <= rightWallX; x += 1) {
      world.setFg(x, floorY, BLOCK_ID.SUNPLATE_BRICK);
      world.setBg(x, floorY, WALL_ID.SKY_CLOUD_WALL);
      world.setBiomeCell(x, floorY, BIOME_NUMERIC_ID.AIR_SKY, 15);
      if (floorY + 1 < skyEndY - 1 && world.getFg(x, floorY + 1) === BLOCK_ID.AIR) {
        world.setFg(x, floorY + 1, BLOCK_ID.CLOUD_BLOCK);
        world.setBg(x, floorY + 1, WALL_ID.SKY_CLOUD_WALL);
      }
    }

    // Interior clearance + sunlit back wall + roof + pillars with open side doorways
    for (let y = roofY; y < floorY; y += 1) {
      for (let x = leftWallX; x <= rightWallX; x += 1) {
        world.setBiomeCell(x, y, BIOME_NUMERIC_ID.AIR_SKY, 15);
        if (y === roofY) {
          world.setFg(x, y, BLOCK_ID.SUNPLATE_BRICK);
          world.setBg(x, y, WALL_ID.SKY_CLOUD_WALL);
        } else if ((x === leftWallX || x === rightWallX) && y <= floorY - 3) {
          // Upper corner columns leave a 2-tile tall open entrance on both sides
          world.setFg(x, y, BLOCK_ID.SUNPLATE_BRICK);
          world.setBg(x, y, WALL_ID.SKY_CLOUD_WALL);
        } else {
          world.setFg(x, y, BLOCK_ID.AIR);
          world.setBg(x, y, WALL_ID.SKY_CLOUD_WALL);
        }
      }
    }

    // Decorative Sunplate roof crest & torches
    if (roofY - 1 >= 2) {
      for (let x = leftWallX + 1; x <= rightWallX - 1; x += 1) {
        world.setFg(x, roofY - 1, BLOCK_ID.SUNPLATE_BRICK);
      }
    }
    world.setFg(templeCenterX - 2, floorY - 1, BLOCK_ID.TORCH);
    world.setFg(templeCenterX + 2, floorY - 1, BLOCK_ID.TORCH);

    // Guaranteed Sky Treasure Chest centered inside the Sunplate Mini-Temple
    const chestX = templeCenterX;
    const chestY = floorY - 1;
    world.setFg(chestX, chestY, BLOCK_ID.WOODEN_CHEST);
    skyChests.push(Object.freeze({ x: chestX, y: chestY }));

    // 4. Embed deterministic Sky Ore veins inside the island body (5..8 blocks per island)
    let orePlaced = 0;
    const targetOreCount = 6 + (rng.nextInt(0, 2));
    for (let attempt = 0; attempt < 48 && orePlaced < targetOreCount; attempt += 1) {
      const ox = cx + rng.nextInt(-11, 11);
      const oy = topY + rng.nextInt(2, 6);
      if (!world.inBounds(ox, oy)) {
        continue;
      }
      const existing = world.getFg(ox, oy);
      if (existing === BLOCK_ID.SKY_STONE || existing === BLOCK_ID.CLOUD_BLOCK) {
        world.setFg(ox, oy, BLOCK_ID.SKY_ORE);
        world.setBiomeCell(ox, oy, BIOME_NUMERIC_ID.AIR_SKY, 15);
        orePlaced += 1;
      }
    }
    // Guarantee at least 3 Sky Ore tiles directly under the island center if random pass placed fewer
    for (let dx = -1; dx <= 1 && orePlaced < 3; dx += 1) {
      const ox = cx + dx;
      const oy = Math.min(skyEndY - 3, topY + 2);
      if (world.inBounds(ox, oy) && world.getFg(ox, oy) !== BLOCK_ID.WATER) {
        world.setFg(ox, oy, BLOCK_ID.SKY_ORE);
        orePlaced += 1;
      }
    }
  }

  return Object.freeze(skyChests);
}

/**
 * v4.2.0 World Gen v8: Deterministic Hardmode Outer Realms
 * - Left Outer Wing  [0, innerMinX): Astral Hiçlik Yarığı (void_rift)
 *   Void Stone terrain, Astral Crystal spires, rift caverns, Void Ore veins (pickaxePower >= 65), rift treasure alcoves.
 * - Right Outer Wing [innerMaxX, width): Kızıl Güneş Harabeleri (crimson_ruins)
 *   Crimson Sandstone dunes, Sun Ruin Brick pillars & vaults, catacomb caves, Solarium Ore veins (pickaxePower >= 65).
 */
function applyWorldGenV8OuterRealms(
  world: WorldData,
  seed: number,
  surfaceHeights: Int32Array,
  innerMinX: number,
  innerMaxX: number,
  bounds: ReturnType<WorldData['getLayerBounds']>
): void {
  const width = world.width;
  const height = world.height;
  const fg = world.fgBlocks;
  const bg = world.bgWalls;

  const rng = new PRNG(seed).fork('worldgen_v8_outer_realms');
  const terrainNoise = new Noise2D(rng.fork('outer_terrain').seed);
  const caveNoise = new Noise2D(rng.fork('outer_cave').seed);
  const oreNoise = new Noise2D(rng.fork('outer_ore').seed);

  const surfaceStart = bounds.surface.startY;
  const surfaceEnd = bounds.surface.endY;
  const undergroundStart = bounds.underground.startY;
  const deepEnd = bounds.deep_caverns.endY;
  const minSurfY = surfaceStart + 6;
  const maxSurfY = surfaceEnd - 10;
  const bedrockBaseY = height - 4;

  // 1. Compute seamless surface heights extending left from innerMinX and right from innerMaxX - 1
  const leftAnchorY = surfaceHeights[Math.min(width - 1, innerMinX)];
  let prevY = leftAnchorY;
  for (let x = innerMinX - 1; x >= 0; x -= 1) {
    const dist = innerMinX - x;
    const blend = smoothstep01(dist / 26);
    const wave =
      terrainNoise.fbm(x * 0.011, 2.3, 3, 2.0, 0.5) * 14 +
      terrainNoise.sample(x * 0.036, 5.1) * 4;
    const targetY = Math.max(minSurfY, Math.min(maxSurfY, Math.round(leftAnchorY + wave * blend)));
    const clampedY = Math.max(prevY - 2, Math.min(prevY + 2, targetY));
    surfaceHeights[x] = clampedY;
    prevY = clampedY;
  }

  const rightAnchorY = surfaceHeights[Math.max(0, innerMaxX - 1)];
  prevY = rightAnchorY;
  for (let x = innerMaxX; x < width; x += 1) {
    const dist = x - innerMaxX + 1;
    const blend = smoothstep01(dist / 26);
    const dune =
      terrainNoise.fbm(x * 0.009 + 41.2, 8.7, 3, 2.0, 0.5) * 12 +
      terrainNoise.sample(x * 0.028, 12.4) * 3.5;
    const targetY = Math.max(minSurfY, Math.min(maxSurfY, Math.round(rightAnchorY + dune * blend)));
    const clampedY = Math.max(prevY - 2, Math.min(prevY + 2, targetY));
    surfaceHeights[x] = clampedY;
    prevY = clampedY;
  }

  // 2. Populate Left Wing: Astral Hiçlik Yarığı (void_rift)
  for (let x = 0; x < innerMinX; x += 1) {
    const surfY = surfaceHeights[x];
    for (let y = 0; y < height; y += 1) {
      const idx = y * width + x;
      world.setBiomeCell(x, y, BIOME_NUMERIC_ID.VOID_RIFT, 15);

      if (y < surfY) {
        fg[idx] = BLOCK_ID.AIR;
        bg[idx] = WALL_ID.NONE;
        continue;
      }

      if (y >= height - 2 || (y >= bedrockBaseY && terrainNoise.sample(x * 0.17, y * 0.21) > -0.2)) {
        fg[idx] = BLOCK_ID.BEDROCK;
        bg[idx] = WALL_ID.VOID_WALL;
        continue;
      }

      const depth = y - surfY;
      bg[idx] = WALL_ID.VOID_WALL;

      if (depth <= 2) {
        fg[idx] = BLOCK_ID.VOID_STONE;
        continue;
      }

      const caveVal =
        caveNoise.sample(x * 0.036, y * 0.036) * 0.72 +
        caveNoise.sample(x * 0.081, y * 0.081) * 0.28;
      if (depth >= 7 && caveVal > 0.28) {
        fg[idx] = BLOCK_ID.AIR;
        continue;
      }

      const oreVal = oreNoise.sample(x * 0.16, y * 0.16);
      const crystalVal = oreNoise.sample(x * 0.11 + 19.7, y * 0.11 - 7.3);
      if (y >= undergroundStart - 10 && y < deepEnd + 15 && oreVal > 0.56) {
        fg[idx] = BLOCK_ID.VOID_ORE;
      } else if (depth >= 5 && crystalVal > 0.64) {
        fg[idx] = BLOCK_ID.ASTRAL_CRYSTAL_BLOCK;
      } else {
        fg[idx] = BLOCK_ID.VOID_STONE;
      }
    }

    // Glowing stepped Astral Crystal surface outcrops every ~28 tiles (strict |Δy| <= 2 silhouette)
    if (x >= 14 && x < innerMinX - 14 && x % 28 === 10) {
      const leftH = surfaceHeights[x - 1];
      const rightH = surfaceHeights[x + 1];
      if (Math.abs(leftH - surfY) <= 1 && Math.abs(rightH - surfY) <= 1) {
        if (world.inBounds(x, surfY - 1)) {
          world.setFg(x, surfY - 1, BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
        }
        if (world.inBounds(x, surfY)) {
          world.setFg(x, surfY, BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
        }
        if (world.inBounds(x - 1, leftH)) {
          world.setFg(x - 1, leftH, BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
        }
        if (world.inBounds(x + 1, rightH)) {
          world.setFg(x + 1, rightH, BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
        }
      }
    }
  }

  // Guarantee accessible Void Ore clusters + 2 Rift Alcove chests in Left Wing
  const leftAnchors = [Math.floor(innerMinX * 0.35), Math.floor(innerMinX * 0.72)];
  for (const ax of leftAnchors) {
    const ay = Math.min(deepEnd - 8, Math.max(surfaceHeights[ax] + 18, undergroundStart + 14));
    for (let dy = -3; dy <= 1; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const tx = ax + dx;
        const ty = ay + dy;
        if (!world.inBounds(tx, ty)) continue;
        world.setBg(tx, ty, WALL_ID.VOID_WALL);
        if (dy === 1) {
          world.setFg(tx, ty, Math.abs(dx) <= 1 ? BLOCK_ID.VOID_ORE : BLOCK_ID.VOID_STONE);
        } else if (dy === -3 || Math.abs(dx) === 4) {
          world.setFg(tx, ty, BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
        } else {
          world.setFg(tx, ty, BLOCK_ID.AIR);
        }
      }
    }
    world.setFg(ax, ay, BLOCK_ID.WOODEN_CHEST);
    world.setFg(ax - 2, ay, BLOCK_ID.TORCH);
    world.setFg(ax + 2, ay, BLOCK_ID.TORCH);
    // Rich nearby Void Ore pocket
    for (let dx = -2; dx <= 2; dx += 1) {
      world.setFg(ax + dx, ay + 2, BLOCK_ID.VOID_ORE);
    }
  }

  // 3. Populate Right Wing: Kızıl Güneş Harabeleri (crimson_ruins)
  for (let x = innerMaxX; x < width; x += 1) {
    const surfY = surfaceHeights[x];
    for (let y = 0; y < height; y += 1) {
      const idx = y * width + x;
      world.setBiomeCell(x, y, BIOME_NUMERIC_ID.CRIMSON_RUINS, 15);

      if (y < surfY) {
        fg[idx] = BLOCK_ID.AIR;
        bg[idx] = WALL_ID.NONE;
        continue;
      }

      if (y >= height - 2 || (y >= bedrockBaseY && terrainNoise.sample(x * 0.17, y * 0.21) > -0.2)) {
        fg[idx] = BLOCK_ID.BEDROCK;
        bg[idx] = WALL_ID.CRIMSON_RUIN_WALL;
        continue;
      }

      const depth = y - surfY;
      bg[idx] = WALL_ID.CRIMSON_RUIN_WALL;

      if (depth <= 3) {
        fg[idx] = BLOCK_ID.CRIMSON_SANDSTONE;
        continue;
      }

      const caveVal =
        caveNoise.sample(x * 0.035 + 31.4, y * 0.035) * 0.72 +
        caveNoise.sample(x * 0.079 - 14.1, y * 0.079) * 0.28;
      if (depth >= 8 && caveVal > 0.27) {
        fg[idx] = BLOCK_ID.AIR;
        continue;
      }

      const oreVal = oreNoise.sample(x * 0.16 + 51.3, y * 0.16);
      const brickVal = oreNoise.sample(x * 0.1 + 9.2, y * 0.14);
      if (y >= undergroundStart - 10 && y < deepEnd + 15 && oreVal > 0.56) {
        fg[idx] = BLOCK_ID.SOLARIUM_ORE;
      } else if (depth >= 6 && brickVal > 0.62) {
        fg[idx] = BLOCK_ID.SUN_RUIN_BRICK;
      } else {
        fg[idx] = BLOCK_ID.CRIMSON_SANDSTONE;
      }
    }

    // Stepped Sun Ruin sandstone shrines every ~32 tiles (smooth |Δy| <= 2 silhouette + ruined backdrop walls)
    if (x >= innerMaxX + 16 && x < width - 20 && (x - innerMaxX) % 32 === 12) {
      const spanFlat =
        Math.abs(surfaceHeights[x - 1] - surfY) <= 1 &&
        Math.abs(surfaceHeights[x + 1] - surfY) <= 1 &&
        Math.abs(surfaceHeights[x + 2] - surfY) <= 1 &&
        Math.abs(surfaceHeights[x + 3] - surfY) <= 1;
      if (spanFlat) {
        for (let dx = 0; dx <= 2; dx += 1) {
          const sx = x + dx;
          const sy = surfaceHeights[sx];
          if (world.inBounds(sx, sy - 1)) {
            world.setFg(sx, sy - 1, BLOCK_ID.SUN_RUIN_BRICK);
          }
          // Atmospheric background ruin columns rising behind the stepped altar
          for (let wy = 1; wy <= 5; wy += 1) {
            if (world.inBounds(sx, sy - wy)) {
              world.setBg(sx, sy - wy, WALL_ID.CRIMSON_RUIN_WALL);
            }
          }
        }
        if (world.inBounds(x + 1, surfaceHeights[x + 1] - 2)) {
          world.setFg(x + 1, surfaceHeights[x + 1] - 2, BLOCK_ID.SUN_RUIN_BRICK);
        }
        if (world.inBounds(x + 1, surfaceHeights[x + 1] - 3)) {
          world.setFg(x + 1, surfaceHeights[x + 1] - 3, BLOCK_ID.TORCH);
        }
      }
    }
  }

  // Guarantee accessible Solarium Ore clusters + 2 Sun Ruin Vault chests in Right Wing
  const rightWingSpan = width - innerMaxX;
  const rightAnchors = [
    innerMaxX + Math.floor(rightWingSpan * 0.28),
    innerMaxX + Math.floor(rightWingSpan * 0.65),
  ];
  for (const ax of rightAnchors) {
    const ay = Math.min(deepEnd - 8, Math.max(surfaceHeights[ax] + 18, undergroundStart + 14));
    for (let dy = -3; dy <= 1; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const tx = ax + dx;
        const ty = ay + dy;
        if (!world.inBounds(tx, ty)) continue;
        world.setBg(tx, ty, WALL_ID.CRIMSON_RUIN_WALL);
        if (dy === 1) {
          world.setFg(tx, ty, Math.abs(dx) <= 1 ? BLOCK_ID.SOLARIUM_ORE : BLOCK_ID.SUN_RUIN_BRICK);
        } else if (dy === -3 || Math.abs(dx) === 4) {
          world.setFg(tx, ty, BLOCK_ID.SUN_RUIN_BRICK);
        } else {
          world.setFg(tx, ty, BLOCK_ID.AIR);
        }
      }
    }
    world.setFg(ax, ay, BLOCK_ID.WOODEN_CHEST);
    world.setFg(ax - 2, ay, BLOCK_ID.TORCH);
    world.setFg(ax + 2, ay, BLOCK_ID.TORCH);
    // Rich nearby Solarium Ore pocket
    for (let dx = -2; dx <= 2; dx += 1) {
      world.setFg(ax + dx, ay + 2, BLOCK_ID.SOLARIUM_ORE);
    }
  }
}

/**
 * v4.3.0 World Gen v9 — Organic Biome Transitions, Biome-Specific Surface Landmarks,
 * Varied Outer Realms Terrain/Caves, and Full-Width 2-Tier Deep Abyss (Kara Uçurum).
 * Strictly gated behind `worldGenVersion >= 9` so v2..v8 worlds & checksums remain bit-identical.
 */
function findV9SurfaceY(world: WorldData, x: number, minY: number, maxY: number): number {
  for (let y = minY; y <= maxY; y += 1) {
    const fg = world.getFg(x, y);
    if (fg !== BLOCK_ID.AIR && fg !== BLOCK_ID.WATER && fg !== BLOCK_ID.LAVA) {
      return y;
    }
  }
  return Math.floor((minY + maxY) * 0.5);
}

function applyWorldGenV9OrganicBiomeBorders(
  world: WorldData,
  seed: number,
  surfaceHeights: Int32Array,
  innerMinX: number,
  innerMaxX: number,
  bounds: ReturnType<WorldData['getLayerBounds']>
): void {
  const width = world.width;
  const height = world.height;
  const lavaStart = bounds.lava_world.startY;
  const borderNoise = new Noise2D((seed ^ 0x9b10e431) >>> 0);
  const ditherNoise = new Noise2D((seed ^ 0x5c3a9107) >>> 0);
  const beltHalf = 14;

  // Blend left (void_rift <-> inner) and right (inner <-> crimson_ruins) seams organically
  const blendSeam = (seamX: number, isLeftOuter: boolean): void => {
    for (let y = bounds.surface.startY - 6; y < lavaStart; y += 1) {
      const depthRatio = Math.max(0, (y - bounds.surface.startY) / Math.max(1, lavaStart - bounds.surface.startY));
      const waveShift = Math.round(
        borderNoise.fbm(y * 0.032, isLeftOuter ? 3.1 : 17.4, 3) * (14 + depthRatio * 14)
      );
      const effectiveSeam = Math.max(24, Math.min(width - 24, seamX + waveShift));

      for (let dx = -beltHalf; dx <= beltHalf; dx += 1) {
        const x = effectiveSeam + dx;
        if (x < 12 || x >= width - 12 || y < surfaceHeights[x] - 1) continue;
        const fg = world.getFg(x, y);
        if (fg === BLOCK_ID.AIR || fg === BLOCK_ID.WATER || fg === BLOCK_ID.BEDROCK) continue;
        // Preserve ores, chests, bricks, trees & crystals intact
        if (
          fg === BLOCK_ID.VOID_ORE ||
          fg === BLOCK_ID.SOLARIUM_ORE ||
          fg === BLOCK_ID.DUNGEON_CHEST ||
          fg === BLOCK_ID.WOODEN_CHEST ||
          fg === BLOCK_ID.ASTRAL_CRYSTAL_BLOCK ||
          fg === BLOCK_ID.SUN_RUIN_BRICK
        ) {
          continue;
        }
        const t = (dx + beltHalf) / (beltHalf * 2); // 0 = left side, 1 = right side
        const dither = (ditherNoise.fbm(x * 0.24, y * 0.24, 2) + 1) * 0.5;
        const wantOuter = isLeftOuter ? dither > t : dither < t;
        if (wantOuter) {
          if (isLeftOuter) {
            world.setFg(x, y, BLOCK_ID.VOID_STONE);
            if (world.getBg(x, y) !== WALL_ID.NONE) world.setBg(x, y, WALL_ID.VOID_WALL);
            world.setBiome(x, y, BIOME_NUMERIC_ID.VOID_RIFT);
          } else {
            world.setFg(x, y, BLOCK_ID.CRIMSON_SANDSTONE);
            if (world.getBg(x, y) !== WALL_ID.NONE) world.setBg(x, y, WALL_ID.CRIMSON_RUIN_WALL);
            world.setBiome(x, y, BIOME_NUMERIC_ID.CRIMSON_RUINS);
          }
        }
      }
    }
  };

  blendSeam(innerMinX, true);
  blendSeam(innerMaxX, false);
}

function applyWorldGenV9OuterTerrainAndCaves(
  world: WorldData,
  seed: number,
  surfaceHeights: Int32Array,
  innerMinX: number,
  innerMaxX: number,
  bounds: ReturnType<WorldData['getLayerBounds']>
): void {
  const width = world.width;
  const caveNoise = new Noise2D((seed ^ 0x430c47e1) >>> 0);
  const tunnelNoise = new Noise2D((seed ^ 0x8921af3d) >>> 0);
  const lavaStart = bounds.lava_world.startY;

  const carveWingCaves = (minX: number, maxX: number, wallId: number): void => {
    for (let x = minX; x < maxX; x += 1) {
      const startY = surfaceHeights[x] + 10;
      const endY = lavaStart - 4;
      for (let y = startY; y < endY; y += 1) {
        const fg = world.getFg(x, y);
        if (fg === BLOCK_ID.VOID_ORE || fg === BLOCK_ID.SOLARIUM_ORE || fg === BLOCK_ID.DUNGEON_CHEST) {
          continue;
        }
        const n1 = caveNoise.fbm(x * 0.048, y * 0.056, 3);
        const n2 = Math.abs(tunnelNoise.fbm(x * 0.036, y * 0.036, 2));
        if (n1 > 0.34 || n2 < 0.075) {
          world.setFg(x, y, BLOCK_ID.AIR);
          world.setBg(x, y, wallId);
        }
      }
    }
  };

  carveWingCaves(16, Math.max(20, innerMinX - 18), WALL_ID.VOID_WALL);
  carveWingCaves(Math.min(width - 20, innerMaxX + 18), width - 16, WALL_ID.CRIMSON_RUIN_WALL);
}

function applyWorldGenV9SurfaceLandmarks(
  world: WorldData,
  seed: number,
  surfaceHeights: Int32Array,
  columnBiomes: Uint8Array,
  innerMinX: number,
  innerMaxX: number,
  bounds: ReturnType<WorldData['getLayerBounds']>
): void {
  const width = world.width;
  const centerX = Math.floor(width / 2);
  const surfMinY = Math.max(8, bounds.surface.startY - 22);
  const surfMaxY = Math.min(world.height - 20, bounds.surface.endY + 18);
  const rng = new PRNG((seed ^ 0x4301a4d9) >>> 0);

  const findBiomeLandmarkX = (
    targetBiome: number,
    scanMinX: number,
    scanMaxX: number,
    avoidCenterDist: number
  ): number => {
    let bestX = -1;
    let bestRun = 0;
    let runStart = -1;
    for (let x = scanMinX; x <= scanMaxX; x += 1) {
      const ok = columnBiomes[x] === targetBiome && Math.abs(x - centerX) >= avoidCenterDist;
      if (ok) {
        if (runStart < 0) runStart = x;
        const runLen = x - runStart + 1;
        if (runLen > bestRun) {
          bestRun = runLen;
          bestX = runStart + Math.floor(runLen * 0.5);
        }
      } else {
        runStart = -1;
      }
    }
    return bestX;
  };

  // 1. Starter Forest: Ruined Mossy Stone Watchtower + Ancient Rune Monolith
  const towerX = Math.min(innerMaxX - 24, centerX + 34);
  if (towerX > innerMinX + 20 && towerX < innerMaxX - 20) {
    const baseY = findV9SurfaceY(world, towerX, surfMinY, surfMaxY);
    for (let dx = -4; dx <= 4; dx += 1) {
      // Solid stone foundation
      for (let fy = 0; fy <= 3; fy += 1) {
        world.setFg(towerX + dx, baseY + fy, Math.abs(dx) % 2 === 0 ? BLOCK_ID.MOSSY_STONE : BLOCK_ID.DUNGEON_BRICK);
      }
      // Clear interior & build 11-tile ruined watchtower
      for (let dy = 1; dy <= 11; dy += 1) {
        const y = baseY - dy;
        if (!world.inBounds(towerX + dx, y)) continue;
        const isWallEdge = Math.abs(dx) === 4;
        const isCrenellation = dy === 11 && (dx === -4 || dx === -2 || dx === 2 || dx === 4);
        const isDoorway = isWallEdge && dy <= 3 && dx === -4;
        if (isCrenellation || (isWallEdge && !isDoorway && !(dy >= 9 && dx === 4))) {
          world.setFg(
            towerX + dx,
            y,
            (dx + dy) % 3 === 0 ? BLOCK_ID.MOSSY_STONE : BLOCK_ID.DUNGEON_BRICK
          );
        } else if (dy === 5 || dy === 9) {
          world.setFg(towerX + dx, y, BLOCK_ID.WOODEN_PLATFORM);
        } else {
          world.setFg(towerX + dx, y, BLOCK_ID.AIR);
        }
        if (Math.abs(dx) <= 3 && dy <= 10) {
          world.setBg(towerX + dx, y, WALL_ID.STONE_WALL);
        }
      }
    }
    if (world.inBounds(towerX, baseY - 1)) world.setFg(towerX, baseY - 1, BLOCK_ID.TORCH);
    if (world.inBounds(towerX, baseY - 6)) world.setFg(towerX, baseY - 6, BLOCK_ID.TORCH);
    // Ancient Rune Monolith 9 tiles right of tower
    const monoX = towerX + 9;
    if (monoX < innerMaxX - 10) {
      const monoBaseY = findV9SurfaceY(world, monoX, surfMinY, surfMaxY);
      for (let dy = 1; dy <= 5; dy += 1) {
        world.setFg(monoX, monoBaseY - dy, dy === 4 ? BLOCK_ID.ANCIENT_STONE : BLOCK_ID.MOSSY_STONE);
      }
      world.setFg(monoX - 1, monoBaseY - 1, BLOCK_ID.MOSSY_STONE);
      world.setFg(monoX + 1, monoBaseY - 1, BLOCK_ID.MOSSY_STONE);
    }
  }

  // 2. Earth Highlands: Tall Rocky Crag Peak + Timber-Framed Mineshaft Entrance
  const earthX = findBiomeLandmarkX(BIOME_NUMERIC_ID.EARTH_HIGHLANDS, innerMinX + 24, innerMaxX - 24, 30);
  if (earthX > 0) {
    const cragBaseY = findV9SurfaceY(world, earthX, surfMinY, surfMaxY);
    // Rocky Crag Spire (11 tiles tall)
    for (let dy = 0; dy <= 11; dy += 1) {
      const halfW = Math.max(1, Math.floor((12 - dy) * 0.55));
      for (let dx = -halfW; dx <= halfW; dx += 1) {
        const y = cragBaseY - dy;
        if (!world.inBounds(earthX + dx, y)) continue;
        const block =
          dy >= 9 ? BLOCK_ID.ANCIENT_STONE : (dx + dy) % 3 === 0 ? BLOCK_ID.GRANITE_BLOCK : BLOCK_ID.STONE;
        world.setFg(earthX + dx, y, block);
      }
    }
    // Timber-Framed Mineshaft 11 tiles beside the crag
    const shaftX = Math.max(innerMinX + 18, Math.min(innerMaxX - 18, earthX + 11));
    const shaftY = findV9SurfaceY(world, shaftX, surfMinY, surfMaxY);
    for (let dx = -2; dx <= 2; dx += 1) {
      world.setFg(shaftX + dx, shaftY - 4, BLOCK_ID.PINE_PLANK);
      if (Math.abs(dx) === 2) {
        for (let dy = 1; dy <= 3; dy += 1) {
          world.setFg(shaftX + dx, shaftY - dy, BLOCK_ID.PINE_PLANK);
        }
      } else {
        for (let dy = 1; dy <= 3; dy += 1) {
          world.setFg(shaftX + dx, shaftY - dy, BLOCK_ID.AIR);
        }
      }
    }
    // Descend vertical timber shaft 18 tiles down into a side mining drift
    for (let depth = 0; depth <= 18; depth += 1) {
      const y = shaftY + depth;
      if (!world.inBounds(shaftX, y)) break;
      for (let dx = -1; dx <= 1; dx += 1) {
        world.setFg(shaftX + dx, y, depth % 4 === 0 && dx === 0 ? BLOCK_ID.WOODEN_PLATFORM : BLOCK_ID.AIR);
        world.setBg(shaftX + dx, y, WALL_ID.STONE_WALL);
      }
      if (depth % 5 === 0) {
        world.setFg(shaftX - 2, y, BLOCK_ID.PINE_PLANK);
        world.setFg(shaftX + 2, y, BLOCK_ID.PINE_PLANK);
      }
    }
    const driftY = shaftY + 17;
    for (let dx = -6; dx <= 6; dx += 1) {
      for (let dy = -2; dy <= 0; dy += 1) {
        if (world.inBounds(shaftX + dx, driftY + dy)) {
          world.setFg(shaftX + dx, driftY + dy, BLOCK_ID.AIR);
          world.setBg(shaftX + dx, driftY + dy, WALL_ID.STONE_WALL);
        }
      }
      if (world.inBounds(shaftX + dx, driftY + 1)) {
        world.setFg(shaftX + dx, driftY + 1, Math.abs(dx) % 3 === 0 ? BLOCK_ID.EARTH_ORE : BLOCK_ID.STONE);
      }
    }
    world.setFg(shaftX - 4, driftY, BLOCK_ID.TORCH);
    world.setFg(shaftX + 4, driftY, BLOCK_ID.TORCH);
  }

  // 3. Water Coast: Ruined Stone Lighthouse + Weathered Wooden Pier
  const coastX = findBiomeLandmarkX(BIOME_NUMERIC_ID.WATER_COAST, innerMinX + 24, innerMaxX - 24, 30);
  if (coastX > 0) {
    const lhBaseY = findV9SurfaceY(world, coastX, surfMinY, surfMaxY);
    for (let dx = -3; dx <= 3; dx += 1) {
      for (let fy = 0; fy <= 3; fy += 1) {
        world.setFg(coastX + dx, lhBaseY + fy, BLOCK_ID.OCEAN_STONE);
      }
    }
    for (let dy = 1; dy <= 14; dy += 1) {
      const y = lhBaseY - dy;
      const halfW = dy <= 6 ? 3 : dy <= 11 ? 2 : 2;
      for (let dx = -halfW; dx <= halfW; dx += 1) {
        if (!world.inBounds(coastX + dx, y)) continue;
        const isEdge = Math.abs(dx) === halfW;
        const isRoof = dy === 14;
        const isLanternBand = dy === 12 || dy === 13;
        if (isRoof) {
          world.setFg(coastX + dx, y, BLOCK_ID.GRANITE_BRICK);
        } else if (isLanternBand) {
          world.setFg(coastX + dx, y, dx === 0 && dy === 12 ? BLOCK_ID.CORAL_CRYSTAL : BLOCK_ID.AIR);
          world.setBg(coastX + dx, y, WALL_ID.OCEAN_STONE_WALL);
        } else if (isEdge && !(dy <= 3 && dx === -halfW)) {
          world.setFg(coastX + dx, y, dy % 3 === 0 ? BLOCK_ID.MARBLE_BRICK : BLOCK_ID.GRANITE_BRICK);
        } else if (dy === 5 || dy === 9) {
          world.setFg(coastX + dx, y, BLOCK_ID.WOODEN_PLATFORM);
          world.setBg(coastX + dx, y, WALL_ID.OCEAN_STONE_WALL);
        } else {
          world.setFg(coastX + dx, y, BLOCK_ID.AIR);
          world.setBg(coastX + dx, y, WALL_ID.OCEAN_STONE_WALL);
        }
      }
    }
    // Weathered Wooden Pier extending 12 tiles from lighthouse shore
    const pierDir = coastX < centerX ? -1 : 1;
    for (let step = 4; step <= 15; step += 1) {
      const px = coastX + pierDir * step;
      if (px <= innerMinX + 8 || px >= innerMaxX - 8) break;
      const deckY = lhBaseY - 1;
      world.setFg(px, deckY, BLOCK_ID.PALM_PLANK);
      for (let clearDy = 1; clearDy <= 3; clearDy += 1) {
        if (world.inBounds(px, deckY - clearDy)) world.setFg(px, deckY - clearDy, BLOCK_ID.AIR);
      }
      if (step % 4 === 0) {
        for (let py = 1; py <= 6; py += 1) {
          if (!world.inBounds(px, deckY + py)) break;
          const existing = world.getFg(px, deckY + py);
          if (existing !== BLOCK_ID.AIR && existing !== BLOCK_ID.WATER) break;
          world.setFg(px, deckY + py, BLOCK_ID.WOODEN_PLATFORM);
        }
      }
    }
  }

  // 4. Fire Volcanic: Extinct Basalt Crater Rim + Glowing Ash Altar
  const fireX = findBiomeLandmarkX(BIOME_NUMERIC_ID.FIRE_VOLCANIC, innerMinX + 24, innerMaxX - 24, 30);
  if (fireX > 0) {
    const baseY = findV9SurfaceY(world, fireX, surfMinY, surfMaxY);
    for (let dx = -10; dx <= 10; dx += 1) {
      const x = fireX + dx;
      const absD = Math.abs(dx);
      if (absD >= 6) {
        // Raised crater shoulders
        const rimH = Math.max(1, 5 - (absD - 6));
        for (let dy = 0; dy <= rimH; dy += 1) {
          if (world.inBounds(x, baseY - dy)) {
            world.setFg(x, baseY - dy, BLOCK_ID.VOLCANIC_ROCK);
          }
        }
      } else {
        // Sunken ash caldera floor with central altar dais
        for (let dy = -5; dy <= 2; dy += 1) {
          if (world.inBounds(x, baseY + dy)) {
            world.setFg(x, baseY + dy, BLOCK_ID.AIR);
          }
        }
        world.setFg(x, baseY + 3, BLOCK_ID.VOLCANIC_ROCK);
        world.setFg(x, baseY + 4, BLOCK_ID.VOLCANIC_ROCK);
        if (absD <= 2) {
          world.setFg(x, baseY + 2, BLOCK_ID.DUNGEON_BRICK);
        }
      }
    }
    world.setFg(fireX - 2, baseY + 1, BLOCK_ID.FIRE_CRYSTAL);
    world.setFg(fireX + 2, baseY + 1, BLOCK_ID.FIRE_CRYSTAL);
    world.setFg(fireX, baseY + 1, BLOCK_ID.ANCIENT_STONE);
  }

  // 5. Left Outer Wing (Void Rift): Giant Purple Void Chasm + Floating Fractured Islets + Astral Obelisk
  const voidCenterX = Math.max(36, Math.floor(innerMinX * 0.5));
  if (voidCenterX > 28 && voidCenterX < innerMinX - 28) {
    const groundY = surfaceHeights[voidCenterX];
    // Carve dramatic Void Chasm (16 tiles wide, 24 tiles deep)
    for (let dx = -8; dx <= 8; dx += 1) {
      const x = voidCenterX + dx;
      const maxDepth = Math.round(24 * Math.max(0.25, 1 - (Math.abs(dx) / 9) * (Math.abs(dx) / 9)));
      for (let dy = -4; dy <= maxDepth; dy += 1) {
        const y = groundY + dy;
        if (!world.inBounds(x, y)) continue;
        world.setFg(x, y, BLOCK_ID.AIR);
        if (dy > 2) world.setBg(x, y, WALL_ID.VOID_WALL);
      }
      if (world.inBounds(x, groundY + maxDepth + 1)) {
        world.setFg(x, groundY + maxDepth + 1, Math.abs(dx) <= 2 ? BLOCK_ID.VOID_ORE : BLOCK_ID.ASTRAL_CRYSTAL_BLOCK);
      }
    }
    // 2 Floating Fractured Purple Void Islets above the chasm
    const islets = [
      { cx: voidCenterX - 5, cy: groundY - 12, rx: 5, ry: 2 },
      { cx: voidCenterX + 6, cy: groundY - 18, rx: 6, ry: 3 },
    ];
    for (const isl of islets) {
      for (let dx = -isl.rx; dx <= isl.rx; dx += 1) {
        for (let dy = 0; dy <= isl.ry; dy += 1) {
          const taper = isl.rx - dy * 1.4;
          if (Math.abs(dx) <= taper && world.inBounds(isl.cx + dx, isl.cy + dy)) {
            world.setFg(
              isl.cx + dx,
              isl.cy + dy,
              dy === 0 && Math.abs(dx) % 2 === 0 ? BLOCK_ID.ASTRAL_CRYSTAL_BLOCK : BLOCK_ID.VOID_STONE
            );
          }
        }
      }
    }
    // Glowing Astral Crystal Obelisk + Chest on upper floating islet
    const obX = islets[1].cx;
    const obY = islets[1].cy - 1;
    for (let dy = 0; dy <= 5; dy += 1) {
      if (world.inBounds(obX, obY - dy)) {
        world.setFg(obX, obY - dy, dy >= 3 ? BLOCK_ID.ASTRAL_CRYSTAL_BLOCK : BLOCK_ID.VOID_STONE);
      }
    }
    if (world.inBounds(obX - 2, obY)) {
      world.setFg(obX - 2, obY, BLOCK_ID.DUNGEON_CHEST);
    }
  }

  // 6. Right Outer Wing (Crimson Sun Ruins): Stepped Sun Pyramid with Buried Treasure Chamber + Colonnade
  const pyrX = Math.min(width - 40, innerMaxX + Math.floor((width - innerMaxX) * 0.52));
  if (pyrX > innerMaxX + 30 && pyrX < width - 30) {
    const baseY = surfaceHeights[pyrX];
    // Stepped pyramid 13 levels tall (base width 27 tiles)
    for (let level = 0; level <= 13; level += 1) {
      const halfW = 13 - level;
      const y = baseY - level;
      for (let dx = -halfW; dx <= halfW; dx += 1) {
        if (!world.inBounds(pyrX + dx, y)) continue;
        world.setFg(
          pyrX + dx,
          y,
          level % 3 === 0 || Math.abs(dx) === halfW ? BLOCK_ID.SUN_RUIN_BRICK : BLOCK_ID.CRIMSON_SANDSTONE
        );
        world.setBg(pyrX + dx, y, WALL_ID.CRIMSON_RUIN_WALL);
      }
    }
    // Solid pyramid foundation
    for (let dx = -14; dx <= 14; dx += 1) {
      for (let fy = 1; fy <= 5; fy += 1) {
        if (world.inBounds(pyrX + dx, baseY + fy)) {
          world.setFg(pyrX + dx, baseY + fy, BLOCK_ID.CRIMSON_SANDSTONE);
        }
      }
    }
    // Interior buried treasure chamber with entrance hallway & Dungeon Chest
    for (let dx = -5; dx <= 5; dx += 1) {
      for (let dy = -3; dy <= 0; dy += 1) {
        if (world.inBounds(pyrX + dx, baseY - 2 + dy)) {
          world.setFg(pyrX + dx, baseY - 2 + dy, BLOCK_ID.AIR);
          world.setBg(pyrX + dx, baseY - 2 + dy, WALL_ID.CRIMSON_RUIN_WALL);
        }
      }
    }
    // West entrance portal into pyramid chamber
    for (let dx = -13; dx <= -6; dx += 1) {
      for (let dy = -2; dy <= 0; dy += 1) {
        if (world.inBounds(pyrX + dx, baseY - 2 + dy)) {
          world.setFg(pyrX + dx, baseY - 2 + dy, BLOCK_ID.AIR);
          world.setBg(pyrX + dx, baseY - 2 + dy, WALL_ID.CRIMSON_RUIN_WALL);
        }
      }
    }
    if (world.inBounds(pyrX, baseY - 2)) world.setFg(pyrX, baseY - 2, BLOCK_ID.DUNGEON_CHEST);
    if (world.inBounds(pyrX - 3, baseY - 2)) world.setFg(pyrX - 3, baseY - 2, BLOCK_ID.TORCH);
    if (world.inBounds(pyrX + 3, baseY - 2)) world.setFg(pyrX + 3, baseY - 2, BLOCK_ID.TORCH);
    // Broken desert colonnade pillars beside pyramid
    for (const offset of [-20, -16, 17, 21]) {
      const cx = pyrX + offset;
      if (cx <= innerMaxX + 10 || cx >= width - 10) continue;
      const cy = surfaceHeights[cx];
      const h = rng.nextInt(4, 7);
      for (let dy = 1; dy <= h; dy += 1) {
        if (world.inBounds(cx, cy - dy)) {
          world.setFg(cx, cy - dy, dy === h ? BLOCK_ID.CRIMSON_SANDSTONE : BLOCK_ID.SUN_RUIN_BRICK);
        }
      }
    }
  }
}

function applyWorldGenV9DeepAbyss(
  world: WorldData,
  seed: number,
  columnBiomes: Uint8Array,
  innerMinX: number,
  innerMaxX: number,
  bounds: ReturnType<WorldData['getLayerBounds']>
): void {
  const width = world.width;
  const height = world.height;
  const lavaStart = bounds.lava_world.startY;
  const abyssHeight = height - lavaStart;
  const etherPoolLevel = lavaStart + Math.floor(abyssHeight * 0.62);
  const bedrockBaseY = height - 3;

  const cavernNoise = new Noise2D((seed ^ 0xab155001) >>> 0);
  const slateNoise = new Noise2D((seed ^ 0xab155002) >>> 0);
  const oreNoise = new Noise2D((seed ^ 0xab155003) >>> 0);
  const waveNoise = new Noise2D((seed ^ 0xab155004) >>> 0);
  const rng = new PRNG((seed ^ 0xab155005) >>> 0);

  for (let x = 0; x < width; x += 1) {
    const isOuterLeft = x < innerMinX;
    const isOuterRight = x >= innerMaxX;
    const isOuter = isOuterLeft || isOuterRight;
    const colBiome = isOuterLeft
      ? BIOME_NUMERIC_ID.VOID_RIFT
      : isOuterRight
        ? BIOME_NUMERIC_ID.CRIMSON_RUINS
        : columnBiomes[x];

    const seamWave = Math.round(waveNoise.fbm(x * 0.04, 1.7, 2) * 7);
    const localAbyssStart = Math.max(bounds.deep_caverns.startY + 8, lavaStart + seamWave);

    for (let y = localAbyssStart; y < height; y += 1) {
      // Preserve indestructible bottom bedrock floor
      if (y >= bedrockBaseY) {
        world.setFg(x, y, BLOCK_ID.BEDROCK);
        world.setBg(x, y, WALL_ID.ABYSS_WALL);
        world.setBiome(x, y, colBiome);
        continue;
      }

      world.setBg(x, y, WALL_ID.ABYSS_WALL);
      world.setBiome(x, y, colBiome);

      // Soft upper transition band blending deep caverns into Abyss Basalt
      if (y < lavaStart + 3) {
        const existing = world.getFg(x, y);
        if (existing !== BLOCK_ID.AIR && existing !== BLOCK_ID.BEDROCK) {
          world.setFg(x, y, BLOCK_ID.ABYSS_BASALT);
        }
        continue;
      }

      const relY = (y - lavaStart) / Math.max(1, abyssHeight);
      const cavVal = cavernNoise.fbm(x * 0.038, y * 0.068, 3);
      const isHorizontalChamber = relY >= 0.16 && relY <= 0.84 && cavVal > (isOuter ? 0.02 : 0.06);

      if (isHorizontalChamber) {
        // Organic glowing turquoise Ether Pools in cavern depressions (never a flat wall-to-wall sea)
        const poolRipple = Math.round(waveNoise.fbm(x * 0.055, 9.2, 2) * 3);
        const basinMask = cavernNoise.fbm(x * 0.024, 4.5, 2);
        if (y >= etherPoolLevel + poolRipple && basinMask > -0.15) {
          world.setFg(x, y, BLOCK_ID.ETHER_POOL_BLOCK);
        } else {
          world.setFg(x, y, BLOCK_ID.AIR);
        }
        continue;
      }

      // Solid Deep Abyss rock: Obsidian Slate veins & outer vaults vs Abyss Basalt
      const sVal = slateNoise.fbm(x * 0.075, y * 0.075, 2);
      const useSlate = isOuter ? sVal > -0.18 || relY > 0.55 : sVal > 0.24 || relY > 0.72;
      let blockId: number = useSlate ? BLOCK_ID.OBSIDIAN_SLATE : BLOCK_ID.ABYSS_BASALT;

      // 2-Tier Ore Distribution:
      // Tier 1 Inner: Shadow Ore compact veins; Tier 2 Outer: rich Abyss Core Ore + Shadow Ore
      const oVal = oreNoise.fbm(x * 0.145, y * 0.145, 2);
      if (isOuter && oVal > 0.54) {
        blockId = BLOCK_ID.ABYSS_CORE_ORE;
      } else if (!isOuter && oVal > 0.57) {
        blockId = BLOCK_ID.SHADOW_ORE;
      } else if (isOuter && oVal < -0.60) {
        blockId = BLOCK_ID.SHADOW_ORE;
      }
      world.setFg(x, y, blockId);
    }
  }

  // Place guaranteed compact ore clusters so every seed has unmistakable Tier 1 & Tier 2 pockets
  const placeOreCluster = (cx: number, cy: number, blockId: number, radius: number): void => {
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        if (dx * dx + dy * dy <= radius * radius + 1) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (world.inBounds(tx, ty) && ty > lavaStart + 2 && ty < bedrockBaseY - 1) {
            const cur = world.getFg(tx, ty);
            if (cur === BLOCK_ID.ABYSS_BASALT || cur === BLOCK_ID.OBSIDIAN_SLATE) {
              world.setFg(tx, ty, blockId);
            }
          }
        }
      }
    }
  };

  // Tier 1 Inner Shadow Ore guaranteed pockets
  const innerSpan = Math.max(40, innerMaxX - innerMinX);
  for (let i = 0; i < 16; i += 1) {
    const px = innerMinX + 16 + Math.floor(((i + 0.5) / 16) * (innerSpan - 32));
    const py = rng.nextInt(lavaStart + 4, Math.max(lavaStart + 6, bedrockBaseY - 4));
    placeOreCluster(px, py, BLOCK_ID.SHADOW_ORE, 1);
  }
  // Tier 2 Outer Abyss Core Ore guaranteed pockets (both left & right wings)
  for (let i = 0; i < 10; i += 1) {
    const lx = 16 + Math.floor(((i + 0.5) / 10) * Math.max(24, innerMinX - 32));
    const rx = innerMaxX + 16 + Math.floor(((i + 0.5) / 10) * Math.max(24, width - innerMaxX - 32));
    const pyL = rng.nextInt(lavaStart + 4, Math.max(lavaStart + 6, bedrockBaseY - 4));
    const pyR = rng.nextInt(lavaStart + 4, Math.max(lavaStart + 6, bedrockBaseY - 4));
    placeOreCluster(lx, pyL, BLOCK_ID.ABYSS_CORE_ORE, 2);
    placeOreCluster(rx, pyR, BLOCK_ID.ABYSS_CORE_ORE, 2);
  }
}

export function generateWorld(
  seed: number,
  size: WorldSize = 'medium',
  worldGenVersion: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 = WORLD_GEN_VERSION
): GeneratedWorldBundle {
  const startTime = nowMs();
  const normalizedSeed = normalizeSeed(seed);
  const isV3 = worldGenVersion >= 3;
  const isV4 = worldGenVersion >= 4;
  const isV5 = worldGenVersion >= 5;
  const isV6 = worldGenVersion >= 6;
  const isV7 = worldGenVersion >= 7;
  const isV8 = worldGenVersion >= 8;
  const isV9 = worldGenVersion >= 9;
  const v8Spec = isV8 ? getV8WorldSpec(size) : null;
  const world = v8Spec
    ? new WorldData(size, { width: v8Spec.width, height: v8Spec.height })
    : new WorldData(size);

  const rootRng = new PRNG(normalizedSeed);
  const skyRng = rootRng.fork('sky');
  const skyNoise = new Noise2D(rootRng.fork('sky_noise').seed);
  const surfaceNoise = new Noise2D(rootRng.fork('surface_noise').seed);
  const caveNoise = new Noise2D(rootRng.fork('cave_noise').seed);
  const oreNoise = new Noise2D(rootRng.fork('ore_noise').seed);
  const lavaNoise = new Noise2D(rootRng.fork('lava_noise').seed);
  const heatNoise = new Noise2D(rootRng.fork('biome_heat').seed);
  const moistureNoise = new Noise2D(rootRng.fork('biome_moisture').seed);
  const warpNoise = new Noise2D(rootRng.fork('biome_warp').seed);
  const layerNoise = new Noise2D(rootRng.fork('layer_wave').seed);
  const ditherNoise = new Noise2D(rootRng.fork('transition_dither').seed);
  const ditherSeed = rootRng.fork('dither_hash').seed;

  const width = world.width;
  const height = world.height;
  const innerMinX = v8Spec ? v8Spec.innerMinX : 0;
  const innerMaxX = v8Spec ? v8Spec.innerMaxX : width;
  const innerWidth = innerMaxX - innerMinX;
  const fg = world.fgBlocks;
  const bg = world.bgWalls;
  const bounds = world.getLayerBounds();

  const skyEnd = bounds.sky.endY;
  const surfaceStart = bounds.surface.startY;
  const surfaceEnd = bounds.surface.endY;
  const undergroundEnd = bounds.underground.endY;
  const deepCavernsEnd = bounds.deep_caverns.endY;
  const lavaStart = bounds.lava_world.startY;
  const lavaHeight = height - lavaStart;
  const lavaPoolLevel = lavaStart + Math.floor(lavaHeight * 0.45);
  const bedrockBaseY = height - 4;
  const centerX = Math.floor(width / 2);

  // 1. Precompute macro column biome distribution with guaranteed wide central Starter Forest
  const starterHalfWidth = Math.max(46, Math.floor(innerWidth * 0.085));
  const columnBiomes = new Uint8Array(width);
  const columnHeat = new Float32Array(width);
  const columnMoisture = new Float32Array(width);
  const surfaceBiomeCounts = new Int32Array(5);

  for (let x = 0; x < width; x += 1) {
    const classified = classifyMacroColumnBiome(
      x,
      innerWidth,
      centerX,
      starterHalfWidth,
      heatNoise,
      moistureNoise,
      warpNoise
    );
    columnBiomes[x] = classified.biomeId;
    columnHeat[x] = classified.heat;
    columnMoisture[x] = classified.moisture;
    surfaceBiomeCounts[classified.biomeId] += 1;
  }

  // 2. Guarantee Audit: ensure Fire, Water, and Earth Highlands all form broad continental regions
  const minRequiredColumns = Math.max(64, Math.floor(innerWidth * 0.12));
  const requiredSurfaceBiomes: readonly number[] = [
    BIOME_NUMERIC_ID.FIRE_VOLCANIC,
    BIOME_NUMERIC_ID.WATER_COAST,
    BIOME_NUMERIC_ID.EARTH_HIGHLANDS,
  ];
  const usedPatchCenters: number[] = [centerX];

  const ensureRequiredBiomesPresent = (): void => {
    surfaceBiomeCounts.fill(0);
    for (let x = innerMinX; x < innerMaxX; x += 1) {
      surfaceBiomeCounts[columnBiomes[x]] += 1;
    }

    for (const neededBiome of requiredSurfaceBiomes) {
      if (surfaceBiomeCounts[neededBiome] >= minRequiredColumns) {
        continue;
      }

      const patchHalfWidth = Math.max(36, Math.floor(innerWidth * 0.078));
      let bestAnchorX = innerMinX + Math.floor(innerWidth * 0.2);
      let bestCandidateScore = -1e9;

      for (let x = innerMinX + patchHalfWidth + 12; x < innerMaxX - patchHalfWidth - 12; x += 8) {
        let tooClose = false;
        for (const usedX of usedPatchCenters) {
          if (Math.abs(x - usedX) < starterHalfWidth + patchHalfWidth + 10) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) {
          continue;
        }

        let score = 0;
        if (neededBiome === BIOME_NUMERIC_ID.FIRE_VOLCANIC) {
          score = columnHeat[x] * 2 - columnMoisture[x];
        } else if (neededBiome === BIOME_NUMERIC_ID.WATER_COAST) {
          score = columnMoisture[x] * 2 - columnHeat[x];
        } else {
          score = -Math.abs(columnHeat[x]) - Math.abs(columnMoisture[x]);
        }

        if (score > bestCandidateScore) {
          bestCandidateScore = score;
          bestAnchorX = x;
        }
      }

      usedPatchCenters.push(bestAnchorX);

      const startPx = Math.max(innerMinX, bestAnchorX - patchHalfWidth);
      const endPx = Math.min(innerMaxX - 1, bestAnchorX + patchHalfWidth);
      for (let x = startPx; x <= endPx; x += 1) {
        // Protect central starter forest safe zone
        if (Math.abs(x - centerX) < starterHalfWidth) {
          continue;
        }
        const prev = columnBiomes[x];
        surfaceBiomeCounts[prev] -= 1;
        columnBiomes[x] = neededBiome;
        surfaceBiomeCounts[neededBiome] += 1;
      }
    }
  };

  ensureRequiredBiomesPresent();

  // 2b. Run-length cleanup filter: eliminate isolated biome strips narrower than 42 columns
  if (isV8) {
    const innerSlice = columnBiomes.subarray(innerMinX, innerMaxX);
    mergeNarrowBiomeStrips(innerSlice, MIN_BIOME_STRIP_WIDTH, centerX - innerMinX);
    ensureRequiredBiomesPresent();
    mergeNarrowBiomeStrips(innerSlice, MIN_BIOME_STRIP_WIDTH, centerX - innerMinX);
  } else {
    mergeNarrowBiomeStrips(columnBiomes, MIN_BIOME_STRIP_WIDTH, centerX);
    // Re-check guarantee & run one final cleanup so every world has all 4 biomes AND zero narrow strips
    ensureRequiredBiomesPresent();
    mergeNarrowBiomeStrips(columnBiomes, MIN_BIOME_STRIP_WIDTH, centerX);
  }

  // 2c. Smooth continuous biome weights across ±16 columns (Gaussian kernel)
  const { weights: biomeWeights, isInterior: columnIsInterior } = computeSmoothedBiomeWeights(
    columnBiomes,
    width
  );

  // 3. Weighted continuous surface elevation + 1D smoothing + strict |Δy| <= 2 slope clamp
  const rawHeights = new Float32Array(width);
  const tempHeights = new Float32Array(width);
  const surfaceHeights = new Int32Array(width);

  const surfaceSpan = surfaceEnd - surfaceStart;
  const surfaceBaseY = surfaceStart + Math.floor(surfaceSpan * 0.48);
  const surfaceAmplitude = Math.max(6, Math.floor(surfaceSpan * 0.34));
  const minSurfaceY = surfaceStart + 5;
  const maxSurfaceY = surfaceEnd - 12;
  const waterTableY = surfaceBaseY + Math.floor(surfaceAmplitude * 0.2);

  for (let x = 0; x < width; x += 1) {
    const baseProfile = surfaceNoise.fbm(x * 0.0085, 0.35, 3, 2.0, 0.5);
    const detailProfile = surfaceNoise.sample(x * 0.028, 4.2);

    const hForest = surfaceBaseY + baseProfile * surfaceAmplitude * 0.65 + detailProfile * 1.4;
    const hFire =
      surfaceBaseY +
      baseProfile * surfaceAmplitude * 0.78 -
      surfaceAmplitude * 0.06 +
      detailProfile * 2.6;
    const hWater =
      surfaceBaseY +
      baseProfile * surfaceAmplitude * 0.48 +
      surfaceAmplitude * 0.26 +
      detailProfile * 0.85;
    const hEarth =
      surfaceBaseY +
      baseProfile * surfaceAmplitude * 0.75 -
      surfaceAmplitude * 0.22 +
      detailProfile * 1.75;

    const wIdx = x * SURFACE_BIOME_COUNT;
    let y =
      biomeWeights[wIdx] * hForest +
      biomeWeights[wIdx + 1] * hFire +
      biomeWeights[wIdx + 2] * hWater +
      biomeWeights[wIdx + 3] * hEarth;

    // v2.8.0 World Gen v5: Expressive natural hills, soft valleys, and subtle cliff ledges outside spawn meadow
    const distFromCenter = Math.abs(x - centerX);
    if (isV5 && distFromCenter >= 18) {
      const outerBlend = smoothstep01((distFromCenter - 18) / 14);
      const macroHill = surfaceNoise.fbm(x * 0.0052 + 17.4, 2.1, 3, 2.0, 0.5);
      const ridgeLedge = Math.sin(baseProfile * Math.PI * 1.45) * 2.4;
      const valleyDetail = surfaceNoise.sample(x * 0.017 - 9.3, 6.7) * 3.1;
      y += (macroHill * surfaceAmplitude * 0.38 + ridgeLedge + valleyDetail) * outerBlend;
    }

    // Gentle landing meadow around horizontal center for Starter Forest spawn
    if (distFromCenter < 20) {
      const blend = smoothstep01(distFromCenter / 20);
      y = surfaceBaseY * (1 - blend) + y * blend;
    }

    rawHeights[x] = Math.max(minSurfaceY, Math.min(maxSurfaceY, y));
  }

  // Two passes of 5-tap binomial smoothing [1, 4, 6, 4, 1] / 16
  for (let pass = 0; pass < 2; pass += 1) {
    const src = pass === 0 ? rawHeights : tempHeights;
    const dst = pass === 0 ? tempHeights : rawHeights;
    for (let x = 0; x < width; x += 1) {
      const xm2 = x >= 2 ? x - 2 : 0;
      const xm1 = x >= 1 ? x - 1 : 0;
      const xp1 = x + 1 < width ? x + 1 : width - 1;
      const xp2 = x + 2 < width ? x + 2 : width - 1;
      dst[x] =
        (src[xm2] + 4 * src[xm1] + 6 * src[x] + 4 * src[xp1] + src[xp2]) * 0.0625;
    }
  }

  for (let x = 0; x < width; x += 1) {
    surfaceHeights[x] = Math.max(minSurfaceY, Math.min(maxSurfaceY, Math.round(rawHeights[x])));
  }

  // Symmetric strict slope clamp: guarantees |surfaceHeights[x] - surfaceHeights[x - 1]| <= 2 everywhere
  for (let x = 1; x < width; x += 1) {
    const maxAllowed = surfaceHeights[x - 1] + 2;
    if (surfaceHeights[x] > maxAllowed) {
      surfaceHeights[x] = maxAllowed;
    }
  }
  for (let x = width - 2; x >= 0; x -= 1) {
    const maxAllowed = surfaceHeights[x + 1] + 2;
    if (surfaceHeights[x] > maxAllowed) {
      surfaceHeights[x] = maxAllowed;
    }
  }

  // 3b. Determine naturally contained surface liquid basins (zero floating water walls)
  // 0 = dry, 1 = water basin, 2 = volcanic lava pocket
  const basinLiquid = new Uint8Array(width);
  const basinLevel = new Int32Array(width);
  let scanX = 0;
  while (scanX < width) {
    if (surfaceHeights[scanX] <= waterTableY) {
      scanX += 1;
      continue;
    }
    const basinStart = scanX;
    let maxDepthY = surfaceHeights[scanX];
    let sumWaterWeight = 0;
    let sumFireWeight = 0;
    let touchesSpawnSafe = false;

    while (scanX < width && surfaceHeights[scanX] > waterTableY) {
      if (surfaceHeights[scanX] > maxDepthY) {
        maxDepthY = surfaceHeights[scanX];
      }
      const wIdx = scanX * SURFACE_BIOME_COUNT;
      sumWaterWeight += biomeWeights[wIdx + BIOME_NUMERIC_ID.WATER_COAST] + biomeWeights[wIdx + BIOME_NUMERIC_ID.STARTER_FOREST] * 0.45;
      sumFireWeight += biomeWeights[wIdx + BIOME_NUMERIC_ID.FIRE_VOLCANIC];
      if (Math.abs(scanX - centerX) <= 26) {
        touchesSpawnSafe = true;
      }
      scanX += 1;
    }
    const basinEnd = scanX; // exclusive
    const basinLen = basinEnd - basinStart;

    // Require closed terrain walls on both sides of the basin (not clipped at world edges)
    const closedBothSides = basinStart > 1 && basinEnd < width - 1;
    if (!closedBothSides || touchesSpawnSafe || basinLen < 4) {
      continue;
    }

    const avgWater = sumWaterWeight / basinLen;
    const avgFire = sumFireWeight / basinLen;
    if (avgFire > 0.55 && maxDepthY >= waterTableY + 3) {
      const lavaTop = Math.max(waterTableY + 2, maxDepthY - 2);
      for (let bx = basinStart; bx < basinEnd; bx += 1) {
        if (surfaceHeights[bx] > lavaTop) {
          basinLiquid[bx] = 2;
          basinLevel[bx] = lavaTop;
        }
      }
    } else if (avgWater > 0.35) {
      for (let bx = basinStart; bx < basinEnd; bx += 1) {
        basinLiquid[bx] = 1;
        basinLevel[bx] = waterTableY;
      }
    }
  }

  // 3c. Precompute wavy deterministic 1D layer boundaries & smooth crust thickness per column
  const surfToUnderY = new Int32Array(width);
  const underToDeepY = new Int32Array(width);
  const deepToLavaY = new Int32Array(width);
  const crustThicknessCol = new Int32Array(width);

  for (let x = 0; x < width; x += 1) {
    const waveSurf = Math.round(
      layerNoise.sample(x * 0.0048, 1.3) * 7 + layerNoise.sample(x * 0.015, 3.1) * 4
    );
    const waveDeep = Math.round(
      layerNoise.sample(x * 0.0042, 5.7) * 11 + layerNoise.sample(x * 0.013, 8.9) * 5
    );
    const waveLava = Math.round(
      layerNoise.sample(x * 0.0046, 11.4) * 8 + layerNoise.sample(x * 0.014, 14.2) * 4
    );

    const minSurfUnder = Math.min(surfaceEnd + 11, Math.max(surfaceEnd - 11, surfaceHeights[x] + 10));
    surfToUnderY[x] = Math.max(minSurfUnder, Math.min(surfaceEnd + 11, surfaceEnd + waveSurf));
    underToDeepY[x] = Math.max(
      undergroundEnd - 16,
      Math.min(undergroundEnd + 16, undergroundEnd + waveDeep)
    );
    deepToLavaY[x] = Math.max(
      deepCavernsEnd - 12,
      Math.min(deepCavernsEnd + 12, deepCavernsEnd + waveLava)
    );
    crustThicknessCol[x] = Math.max(
      5,
      Math.min(11, 8 + Math.round(layerNoise.sample(x * 0.032, 21.1) * 3))
    );
  }

  // 4. Mark sky layer biome cells as Air_Sky and generate floating sky islands (top 15%)
  for (let y = 0; y < skyEnd; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      world.biomeMap[rowOffset + x] = (10 << 4) | BIOME_NUMERIC_ID.AIR_SKY;
    }
  }
  const skyIslands = generateSkyIslands(
    world,
    skyRng,
    skyNoise,
    skyEnd,
    isV8 ? { minX: innerMinX, maxX: innerMaxX } : undefined
  );

  // 5. Fill surface, underground, deep_caverns, and lava_world with organic layer & biome transitions
  for (let y = surfaceStart; y < height; y += 1) {
    const rowOffset = y * width;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const surfY = surfaceHeights[x];

      // 5a. Above terrain surface (open air or nestled natural basin liquid)
      if (y < surfY) {
        const colBiome = columnBiomes[x];
        const intensity = resolveBiomeIntensity(biomeWeights, x, colBiome);
        world.biomeMap[idx] = (intensity << 4) | colBiome;

        const liquidType = basinLiquid[x];
        if (liquidType === 1 && y >= basinLevel[x]) {
          fg[idx] = BLOCK_ID.WATER;
        } else if (liquidType === 2 && y >= basinLevel[x]) {
          fg[idx] = BLOCK_ID.LAVA;
        }
        continue;
      }

      // 5b. Unbreakable bottom bedrock floor
      if (y === height - 1) {
        fg[idx] = BLOCK_ID.BEDROCK;
        bg[idx] = WALL_ID.LAVA_ROCK_WALL;
        world.biomeMap[idx] = (15 << 4) | BIOME_NUMERIC_ID.FIRE_VOLCANIC;
        continue;
      }
      if (y >= bedrockBaseY) {
        const bedrockRipple = lavaNoise.sample(x * 0.16, y * 0.2);
        if (y >= height - 2 || bedrockRipple > -0.2) {
          fg[idx] = BLOCK_ID.BEDROCK;
          bg[idx] = WALL_ID.LAVA_ROCK_WALL;
          world.biomeMap[idx] = (15 << 4) | BIOME_NUMERIC_ID.FIRE_VOLCANIC;
          continue;
        }
      }

      // 5c. Determine effective vertical geological layer using wavy boundaries + ±6 tile dither band
      const sUnderY = surfToUnderY[x];
      const uDeepY = underToDeepY[x];
      const dLavaY = deepToLavaY[x];

      // 0 = surface, 1 = underground, 2 = deep_caverns, 3 = lava_world
      let geoLayer = 0;
      let cachedDither = -1;
      const getDither = (): number => {
        if (cachedDither < 0) {
          cachedDither = sampleOrganicDither01(ditherNoise, x, y, ditherSeed);
        }
        return cachedDither;
      };

      if (y < sUnderY - LAYER_TRANSITION_HALF_BAND) {
        geoLayer = 0;
      } else if (y < sUnderY + LAYER_TRANSITION_HALF_BAND) {
        const t = (y - (sUnderY - LAYER_TRANSITION_HALF_BAND)) / (LAYER_TRANSITION_HALF_BAND * 2);
        geoLayer = getDither() < t ? 1 : 0;
      } else if (y < uDeepY - LAYER_TRANSITION_HALF_BAND) {
        geoLayer = 1;
      } else if (y < uDeepY + LAYER_TRANSITION_HALF_BAND) {
        const t = (y - (uDeepY - LAYER_TRANSITION_HALF_BAND)) / (LAYER_TRANSITION_HALF_BAND * 2);
        geoLayer = getDither() < t ? 2 : 1;
      } else if (y < dLavaY - LAYER_TRANSITION_HALF_BAND) {
        geoLayer = 2;
      } else if (y < dLavaY + LAYER_TRANSITION_HALF_BAND) {
        const t = (y - (dLavaY - LAYER_TRANSITION_HALF_BAND)) / (LAYER_TRANSITION_HALF_BAND * 2);
        geoLayer = getDither() < t ? 3 : 2;
      } else {
        geoLayer = 3;
      }

      // 5d. Lava World geological fill
      if (geoLayer === 3) {
        bg[idx] = WALL_ID.LAVA_ROCK_WALL;
        world.biomeMap[idx] = (15 << 4) | BIOME_NUMERIC_ID.FIRE_VOLCANIC;

        const chamberVal =
          lavaNoise.sample(x * 0.038, y * 0.044) * 0.7 +
          lavaNoise.sample(x * 0.082, y * 0.082) * 0.3;
        if (chamberVal > 0.18) {
          fg[idx] = y >= lavaPoolLevel ? BLOCK_ID.LAVA : BLOCK_ID.AIR;
        } else if (isV4) {
          fg[idx] = BLOCK_ID.LAVA_ROCK;
        } else {
          const crystalVal = oreNoise.sample(x * 0.13, y * 0.13);
          if (crystalVal > 0.68) {
            fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
          } else if (crystalVal < -0.66) {
            fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
          } else {
            fg[idx] = BLOCK_ID.LAVA_ROCK;
          }
        }
        continue;
      }

      // 5e. Resolve biome (surface uses smooth horizontal transition; subsurface adds 2D domain warping)
      let sampleX = x;
      if (geoLayer >= 1) {
        const depthBlend = Math.min(1, Math.max(0, (y - surfY - 4) / 28));
        if (isV5) {
          const depthBelowSurf = Math.max(0, y - surfY);
          const organicShift = computeOrganicBiomeBoundaryOffset(
            depthBelowSurf,
            (normalizedSeed ^ 0x42494f4d) >>> 0
          );
          const localWarp = Math.round(warpNoise.sample(x * 0.013, y * 0.021) * 9 * depthBlend);
          sampleX = x + organicShift + localWarp;
        } else {
          const warpShift = Math.round(warpNoise.sample(x * 0.015, y * 0.025) * 18 * depthBlend);
          sampleX = x + warpShift;
        }
        if (sampleX < 0) {
          sampleX = 0;
        } else if (sampleX >= width) {
          sampleX = width - 1;
        }
      }

      const dominantBiome = columnBiomes[sampleX];
      const intensity = resolveBiomeIntensity(biomeWeights, sampleX, dominantBiome);
      world.biomeMap[idx] = (intensity << 4) | dominantBiome;

      // Material biome smoothly dithers across biome borders using smoothed weights (+ 3-5 tile organic blend in v5)
      const nearV5Edge =
        isV5 &&
        geoLayer >= 1 &&
        (columnBiomes[Math.max(0, sampleX - 4)] !== dominantBiome ||
          columnBiomes[Math.min(width - 1, sampleX + 4)] !== dominantBiome);
      const matBiome =
        columnIsInterior[sampleX] === 1 && !nearV5Edge
          ? dominantBiome
          : selectWeightedBiome(biomeWeights, sampleX, getDither());

      // 5f. Surface geological fill
      if (geoLayer === 0) {
        const depth = y - surfY;
        const crustThickness = crustThicknessCol[x];
        // Smooth ±3 tile transition between topsoil crust and sub-crust rock
        const inCrust =
          depth < crustThickness - 2
            ? true
            : depth >= crustThickness + 2
              ? false
              : getDither() >= (depth - (crustThickness - 2)) * 0.25;

        const isSubmerged = basinLiquid[x] === 1 && y >= basinLevel[x];

        if (matBiome === BIOME_NUMERIC_ID.FIRE_VOLCANIC) {
          bg[idx] = WALL_ID.VOLCANIC_WALL;
          if (inCrust) {
            if (isV4) {
              fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
            } else if (isV3) {
              // v2.5.0: Compact, well-spaced volcanic veins (zero massive orange surface blobs)
              const oreVal = oreNoise.sample(x * 0.25, y * 0.25);
              if (depth >= 3 && oreVal > 0.76) {
                fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
              } else if (depth >= 2 && oreVal < -0.72) {
                fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
              } else {
                fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
              }
            } else {
              const oreVal = oreNoise.sample(x * 0.14, y * 0.14);
              if (depth >= 2 && oreVal > 0.64) {
                fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
              } else if (depth >= 1 && oreVal < -0.58) {
                fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
              } else {
                fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
              }
            }
          } else {
            const caveVal = caveNoise.sample(x * 0.055, y * 0.055);
            if (depth > 9 && caveVal > 0.48) {
              fg[idx] = BLOCK_ID.AIR;
            } else if (isV4) {
              fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
            } else if (isV3) {
              const oreVal = oreNoise.sample(x * 0.24, y * 0.24);
              if (oreVal > 0.72) {
                fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
              } else if (oreVal < -0.76) {
                fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
              } else {
                fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
              }
            } else {
              const oreVal = oreNoise.sample(x * 0.12, y * 0.12);
              if (oreVal > 0.6) {
                fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
              } else if (oreVal < -0.68) {
                fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
              } else {
                fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
              }
            }
          }
        } else if (matBiome === BIOME_NUMERIC_ID.WATER_COAST) {
          if (inCrust) {
            fg[idx] = BLOCK_ID.SAND;
            bg[idx] = WALL_ID.DIRT_WALL;
          } else {
            bg[idx] = WALL_ID.OCEAN_STONE_WALL;
            const caveVal = caveNoise.sample(x * 0.052, y * 0.052);
            if (depth > 9 && caveVal > 0.46) {
              fg[idx] = depth < 16 ? BLOCK_ID.WATER : BLOCK_ID.AIR;
            } else if (isV4) {
              fg[idx] = BLOCK_ID.OCEAN_STONE;
            } else {
              const oreVal = oreNoise.sample(x * 0.12, y * 0.12);
              if (oreVal > 0.62) {
                fg[idx] = BLOCK_ID.WATER_SILVER_ORE;
              } else if (oreVal < -0.66) {
                fg[idx] = BLOCK_ID.CORAL_CRYSTAL;
              } else {
                fg[idx] = BLOCK_ID.OCEAN_STONE;
              }
            }
          }
        } else if (matBiome === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
          bg[idx] = WALL_ID.ANCIENT_STONE_WALL;
          if (depth === 0) {
            fg[idx] =
              !isSubmerged && ((x + normalizedSeed) & 3) === 0
                ? BLOCK_ID.GRASS
                : BLOCK_ID.MOSSY_STONE;
          } else if (inCrust) {
            fg[idx] = depth < 3 ? BLOCK_ID.MOSSY_STONE : BLOCK_ID.ANCIENT_STONE;
          } else {
            const caveVal = caveNoise.sample(x * 0.055, y * 0.055);
            if (depth > 10 && caveVal > 0.5) {
              fg[idx] = BLOCK_ID.AIR;
            } else if (isV4) {
              fg[idx] = BLOCK_ID.ANCIENT_STONE;
            } else {
              const oreVal = oreNoise.sample(x * 0.12, y * 0.12);
              if (oreVal > 0.6) {
                fg[idx] = BLOCK_ID.EARTH_ORE;
              } else {
                fg[idx] = BLOCK_ID.ANCIENT_STONE;
              }
            }
          }
        } else {
          // Starter Forest (center safe zone)
          if (depth === 0) {
            fg[idx] = isSubmerged ? BLOCK_ID.DIRT : BLOCK_ID.GRASS;
            bg[idx] = WALL_ID.DIRT_WALL;
          } else if (inCrust) {
            fg[idx] = BLOCK_ID.DIRT;
            bg[idx] = WALL_ID.DIRT_WALL;
          } else {
            bg[idx] = WALL_ID.STONE_WALL;
            const caveVal = caveNoise.sample(x * 0.055, y * 0.055);
            if (depth > 10 && caveVal > 0.52) {
              fg[idx] = BLOCK_ID.AIR;
            } else {
              fg[idx] = BLOCK_ID.STONE;
            }
          }
        }
        continue;
      }

      // 5g. Underground geological fill
      if (geoLayer === 1) {
        const caveVal =
          caveNoise.sample(x * 0.042, y * 0.042) * 0.68 +
          caveNoise.sample(x * 0.088, y * 0.088) * 0.32;
        const oreVal = isV4
          ? 0
          : isV3
            ? oreNoise.sample(x * 0.23, y * 0.23)
            : oreNoise.sample(x * 0.11, y * 0.11);

        if (matBiome === BIOME_NUMERIC_ID.FIRE_VOLCANIC) {
          bg[idx] = WALL_ID.VOLCANIC_WALL;
          if (caveVal > 0.34) {
            fg[idx] = BLOCK_ID.AIR;
          } else if (!isV4 && oreVal > (isV3 ? 0.7 : 0.58)) {
            fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
          } else if (!isV4 && oreVal < (isV3 ? -0.75 : -0.66)) {
            fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
          } else {
            fg[idx] = BLOCK_ID.VOLCANIC_ROCK;
          }
        } else if (matBiome === BIOME_NUMERIC_ID.WATER_COAST) {
          bg[idx] = WALL_ID.OCEAN_STONE_WALL;
          if (caveVal > 0.33) {
            fg[idx] = caveVal > 0.48 ? BLOCK_ID.WATER : BLOCK_ID.AIR;
          } else if (!isV4 && oreVal > (isV3 ? 0.67 : 0.58)) {
            fg[idx] = BLOCK_ID.WATER_SILVER_ORE;
          } else if (!isV4 && oreVal < (isV3 ? -0.72 : -0.66)) {
            fg[idx] = BLOCK_ID.CORAL_CRYSTAL;
          } else {
            fg[idx] = BLOCK_ID.OCEAN_STONE;
          }
        } else if (matBiome === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
          bg[idx] = WALL_ID.ANCIENT_STONE_WALL;
          if (caveVal > 0.34) {
            fg[idx] = BLOCK_ID.AIR;
          } else if (!isV4 && oreVal > (isV3 ? 0.67 : 0.58)) {
            fg[idx] = BLOCK_ID.EARTH_ORE;
          } else if (!isV4 && oreVal < (isV3 ? -0.72 : -0.66)) {
            fg[idx] = BLOCK_ID.IRON_ORE;
          } else {
            fg[idx] = BLOCK_ID.ANCIENT_STONE;
          }
        } else {
          bg[idx] = WALL_ID.STONE_WALL;
          if (caveVal > 0.34) {
            fg[idx] = BLOCK_ID.AIR;
          } else if (!isV4 && oreVal > (isV3 ? 0.68 : 0.62)) {
            fg[idx] = BLOCK_ID.COPPER_ORE;
          } else if (!isV4 && oreVal < (isV3 ? -0.72 : -0.68)) {
            fg[idx] = BLOCK_ID.IRON_ORE;
          } else {
            fg[idx] = BLOCK_ID.STONE;
          }
        }
        continue;
      }

      // 5h. Deep Caverns geological fill (geoLayer === 2)
      const caveVal =
        caveNoise.sample(x * 0.034, y * 0.034) * 0.72 +
        caveNoise.sample(x * 0.072, y * 0.072) * 0.28;
      const oreVal = isV4
        ? 0
        : isV3
          ? oreNoise.sample(x * 0.22 + 17.3, y * 0.22)
          : oreNoise.sample(x * 0.105 + 17.3, y * 0.105);

      if (matBiome === BIOME_NUMERIC_ID.FIRE_VOLCANIC) {
        bg[idx] = WALL_ID.VOLCANIC_WALL;
        if (caveVal > 0.25) {
          fg[idx] = BLOCK_ID.AIR;
        } else if (!isV4 && oreVal > (isV3 ? 0.69 : 0.56)) {
          fg[idx] = BLOCK_ID.FIRE_CRYSTAL;
        } else if (!isV4 && oreVal < (isV3 ? -0.7 : -0.58)) {
          fg[idx] = BLOCK_ID.FIRE_IRON_ORE;
        } else {
          // Interleave volcanic basalt veins with deep stone for a seamless volcanic crust
          const veinVal = ditherNoise.sample(x * 0.055, y * 0.09);
          fg[idx] = veinVal > -0.05 ? BLOCK_ID.VOLCANIC_ROCK : BLOCK_ID.DEEP_STONE;
        }
      } else if (matBiome === BIOME_NUMERIC_ID.WATER_COAST) {
        bg[idx] = WALL_ID.OCEAN_STONE_WALL;
        if (caveVal > 0.25) {
          fg[idx] = BLOCK_ID.AIR;
        } else if (!isV4 && oreVal > (isV3 ? 0.66 : 0.56)) {
          fg[idx] = BLOCK_ID.CORAL_CRYSTAL;
        } else if (!isV4 && oreVal < (isV3 ? -0.68 : -0.58)) {
          fg[idx] = BLOCK_ID.WATER_SILVER_ORE;
        } else {
          fg[idx] = BLOCK_ID.OCEAN_STONE;
        }
      } else if (matBiome === BIOME_NUMERIC_ID.EARTH_HIGHLANDS) {
        bg[idx] = WALL_ID.ANCIENT_STONE_WALL;
        if (caveVal > 0.25) {
          fg[idx] = BLOCK_ID.AIR;
        } else if (!isV4 && oreVal > (isV3 ? 0.66 : 0.56)) {
          fg[idx] = BLOCK_ID.EARTH_ORE;
        } else if (!isV4 && oreVal < (isV3 ? -0.68 : -0.58)) {
          fg[idx] = BLOCK_ID.IRON_ORE;
        } else {
          fg[idx] = BLOCK_ID.ANCIENT_STONE;
        }
      } else {
        bg[idx] = WALL_ID.DEEP_STONE_WALL;
        if (caveVal > 0.25) {
          fg[idx] = BLOCK_ID.AIR;
        } else if (!isV4 && oreVal > (isV3 ? 0.66 : 0.56)) {
          fg[idx] = BLOCK_ID.IRON_ORE;
        } else if (!isV4 && oreVal < (isV3 ? -0.68 : -0.6)) {
          fg[idx] = BLOCK_ID.COPPER_ORE;
        } else {
          fg[idx] = BLOCK_ID.DEEP_STONE;
        }
      }
    }
  }

  // 5i. v2.5.0+ World Gen v3/v4/v5: Interconnected caves, surface cave entrances, cave decor & underground mining cabins
  const undergroundCabins: readonly UndergroundCabinData[] = isV3
    ? Object.freeze(
        applyWorldGenV3CavesAndCabins(world, normalizedSeed, surfaceHeights, basinLiquid, centerX, isV5)
      )
    : Object.freeze([]);

  // 5j. v2.6.0 World Gen v4: Compact 3–8 block ore veins & rare Gold Ore pockets (< 5% map ore ratio)
  if (isV4) {
    stampCompactOreVeinsV4(world, normalizedSeed, surfaceHeights, undergroundCabins);
  }

  // 5k. v3.7.2 World Gen v6: Rich natural geology pockets (clay, gravel, mossy stone, granite, marble, slate)
  if (isV6) {
    applyWorldGenV6NaturalGeology(world, normalizedSeed, surfaceHeights);
  }

  // 5l. v3.9.0 World Gen v7: Enriched Sky Islands (cloud undersides, sky ponds, sunplate mini-temples, sky chests & sky ore)
  const skyChests: readonly TileCoord[] = isV7
    ? applyWorldGenV7SkyIslands(world, normalizedSeed, skyIslands)
    : Object.freeze([]);

  // 5m. v4.2.0 World Gen v8: Hardmode Outer Realms (Left: Astral Void Rift, Right: Crimson Sun Ruins)
  if (isV8) {
    applyWorldGenV8OuterRealms(world, normalizedSeed, surfaceHeights, innerMinX, innerMaxX, bounds);
  }

  // 5n. v4.3.0 World Gen v9: Organic Biome Transitions, Surface Landmarks, Outer Caves & 2-Tier Deep Abyss
  if (isV9) {
    applyWorldGenV9OrganicBiomeBorders(world, normalizedSeed, surfaceHeights, innerMinX, innerMaxX, bounds);
    applyWorldGenV9OuterTerrainAndCaves(world, normalizedSeed, surfaceHeights, innerMinX, innerMaxX, bounds);
    applyWorldGenV9SurfaceLandmarks(
      world,
      normalizedSeed,
      surfaceHeights,
      columnBiomes,
      innerMinX,
      innerMaxX,
      bounds
    );
    applyWorldGenV9DeepAbyss(world, normalizedSeed, columnBiomes, innerMinX, innerMaxX, bounds);
  }

  // 6. Compute safe spawn & biome teleport targets (each guaranteed open headroom + solid ground)
  const spawnTile = findSafeSpawnTile(world, surfaceHeights);
  const targetScanMinX = isV8 ? innerMinX + 10 : 10;
  const targetScanMaxX = isV8 ? innerMaxX - 10 : width - 10;
  const fireTarget = findSafeBiomeSurfaceTarget(
    world,
    surfaceHeights,
    columnBiomes,
    BIOME_NUMERIC_ID.FIRE_VOLCANIC,
    centerX,
    targetScanMinX,
    targetScanMaxX
  );
  const waterTarget = findSafeBiomeSurfaceTarget(
    world,
    surfaceHeights,
    columnBiomes,
    BIOME_NUMERIC_ID.WATER_COAST,
    centerX,
    targetScanMinX,
    targetScanMaxX
  );
  const earthTarget = findSafeBiomeSurfaceTarget(
    world,
    surfaceHeights,
    columnBiomes,
    BIOME_NUMERIC_ID.EARTH_HIGHLANDS,
    centerX,
    targetScanMinX,
    targetScanMaxX
  );
  const airTarget = findSafeSkyIslandTarget(world, skyIslands);
  const lavaTarget = isV9
    ? createSafeDeepAbyssTarget(world, lavaStart, lavaStart + Math.floor(lavaHeight * 0.62))
    : createSafeLavaWorldTarget(world, lavaStart, lavaPoolLevel);

  // Place small landmark glowing crystal outcrops near biome teleport landings for visual & light richness
  if (world.inBounds(fireTarget.x + 4, fireTarget.y + 1)) {
    world.setFg(fireTarget.x + 4, fireTarget.y + 1, BLOCK_ID.FIRE_CRYSTAL);
    world.setFg(fireTarget.x - 4, fireTarget.y + 1, BLOCK_ID.FIRE_IRON_ORE);
  }
  if (world.inBounds(waterTarget.x + 4, waterTarget.y + 1)) {
    world.setFg(waterTarget.x + 4, waterTarget.y + 1, BLOCK_ID.CORAL_CRYSTAL);
    world.setFg(waterTarget.x - 4, waterTarget.y + 1, BLOCK_ID.WATER_SILVER_ORE);
  }
  if (world.inBounds(earthTarget.x + 4, earthTarget.y + 1)) {
    world.setFg(earthTarget.x + 4, earthTarget.y + 1, BLOCK_ID.EARTH_ORE);
    world.setFg(earthTarget.x - 4, earthTarget.y + 1, BLOCK_ID.ANCIENT_STONE);
  }

  const teleportTargets: Readonly<Record<TeleportTargetKey, TileCoord>> = Object.freeze({
    starter_forest: spawnTile,
    fire_volcanic: fireTarget,
    water_coast: waterTarget,
    earth_highlands: earthTarget,
    air_sky: airTarget,
    lava_world: lavaTarget,
  });

  // 7. Compute full-world 0..15 skyLight and blockLight via LightingEngine
  const lightingTimeMs = computeWorldLighting(world);

  // 8. Compute per-layer, per-biome, and per-element stats in a single linear scan
  const layerStatsMutable: Record<WorldLayer, LayerBlockStats> = {
    sky: { layer: 'sky', startY: bounds.sky.startY, endY: bounds.sky.endY, solidBlocks: 0, emptyBlocks: 0, totalBlocks: 0 },
    surface: { layer: 'surface', startY: bounds.surface.startY, endY: bounds.surface.endY, solidBlocks: 0, emptyBlocks: 0, totalBlocks: 0 },
    underground: { layer: 'underground', startY: bounds.underground.startY, endY: bounds.underground.endY, solidBlocks: 0, emptyBlocks: 0, totalBlocks: 0 },
    deep_caverns: { layer: 'deep_caverns', startY: bounds.deep_caverns.startY, endY: bounds.deep_caverns.endY, solidBlocks: 0, emptyBlocks: 0, totalBlocks: 0 },
    lava_world: { layer: 'lava_world', startY: bounds.lava_world.startY, endY: bounds.lava_world.endY, solidBlocks: 0, emptyBlocks: 0, totalBlocks: 0 },
  };

  const elementCountsMutable: Record<BaseElementId, number> = {
    fire: 0,
    water: 0,
    earth: 0,
    air: 0,
  };

  const biomeCountsMutable: Record<BiomeId, number> = {
    starter_forest: 0,
    fire_volcanic: 0,
    water_coast: 0,
    earth_highlands: 0,
    air_sky: 0,
    frost_glacier: 0,
    storm_peaks: 0,
    void_rift: 0,
    crimson_ruins: 0,
  };

  let totalSolid = 0;
  let totalEmpty = 0;
  const biomeMap = world.biomeMap;

  for (const layer of WORLD_LAYERS) {
    const b = bounds[layer];
    let solid = 0;
    let empty = 0;

    for (let y = b.startY; y < b.endY; y += 1) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x += 1) {
        const idx = rowOffset + x;
        const blockId = fg[idx];
        const isSolid = blockId < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[blockId] === 1;
        if (isSolid) {
          solid += 1;
        } else {
          empty += 1;
        }

        const biomeDef = getBiomeByNumericId(biomeMap[idx] & 0x0f);
        biomeCountsMutable[biomeDef.id] += 1;
        if (
          (isSolid || blockId === BLOCK_ID.WATER || blockId === BLOCK_ID.LAVA) &&
          biomeDef.dominantElement !== 'frost' &&
          biomeDef.dominantElement !== 'lightning'
        ) {
          elementCountsMutable[biomeDef.dominantElement] += 1;
        }
      }
    }

    totalSolid += solid;
    totalEmpty += empty;
    layerStatsMutable[layer] = {
      layer,
      startY: b.startY,
      endY: b.endY,
      solidBlocks: solid,
      emptyBlocks: empty,
      totalBlocks: solid + empty,
    };
  }

  const checksum = world.computeChecksum();
  const generationTimeMs = Math.round((nowMs() - startTime) * 100) / 100;
  const memoryBytes = world.getMemoryBytes();
  const memoryMB = Math.round((memoryBytes / (1024 * 1024)) * 100) / 100;

  const result: WorldGenerationResult = {
    metadata: {
      seed: normalizedSeed,
      generatorVersion: GENERATOR_VERSION,
      worldGenVersion,
      size,
      width,
      height,
      generationTimeMs,
      lightingTimeMs,
      memoryBytes,
      memoryMB,
    },
    stats: {
      totalTiles: world.tileCount,
      totalSolid,
      totalEmpty,
      layers: layerStatsMutable,
      elementCounts: Object.freeze(elementCountsMutable),
      biomeCounts: Object.freeze(biomeCountsMutable),
    },
    spawnTile,
    teleportTargets,
    undergroundCabins,
    skyChests,
    ...(isV8 ? { worldPlayableBounds: Object.freeze({ innerMinX, innerMaxX }) } : {}),
    checksum,
  };

  return { world, result };
}
