import { BLOCK_ID } from '../data/BlockRegistry';
import type { PRNG } from './PRNG';

/**
 * v2.8.0 — Pure Deterministic World Naturalness Logic (WORLD_GEN_VERSION = 5).
 *
 * Zero Phaser dependencies — directly unit-testable via `node:test`.
 * Powers:
 *  1. Organic depth-curving underground biome boundaries (no vertical seams)
 *  2. 3-tier stratified Frost Glacier geology (Snow -> pure Ice -> Deep Stone + Ice veins)
 *  3. Natural 2-4 tree grove clustering separated by open meadow/bush clearings
 */

export interface ClusteredTreeOptions {
  readonly minClusterSize?: number;
  readonly maxClusterSize?: number;
  readonly intraGroveMin?: number;
  readonly intraGroveMax?: number;
  readonly clearingGapMin?: number;
  readonly clearingGapMax?: number;
  readonly minHeight?: number;
  readonly maxHeight?: number;
  readonly initialOffsetMin?: number;
  readonly initialOffsetMax?: number;
}

export interface ClusteredTreePlacement {
  readonly x: number;
  readonly height: number;
  readonly canopyVariant: 0 | 1 | 2;
  readonly clusterIndex: number;
}

/**
 * Computes an organic horizontal tile offset for an underground biome boundary
 * as a smooth multi-frequency function of depth below the surface and a boundary seed.
 *
 * - At surface (`depthBelowSurface <= 0`), returns `0` so surface biome transitions stay stable.
 * - Underground & Deep Caverns: gently widens to ±14..28 tiles with smooth geological curvature.
 */
export function computeOrganicBiomeBoundaryOffset(
  depthBelowSurface: number,
  boundarySeed: number
): number {
  if (!Number.isFinite(depthBelowSurface) || depthBelowSurface <= 0) {
    return 0;
  }

  // Deterministic phases derived from boundarySeed
  const s = (Math.trunc(boundarySeed) >>> 0) % 100003;
  const p1 = ((s * 0.6180339887) % 1) * Math.PI * 2;
  const p2 = ((s * 0.3819660113 + 0.17) % 1) * Math.PI * 2;
  const p3 = ((s * 0.7548776662 + 0.43) % 1) * Math.PI * 2;

  // Smooth ramp from surface (0) into underground & deep caverns (gently widening with depth)
  const ramp = Math.min(1, depthBelowSurface / 38);
  const smoothRamp = ramp * ramp * (3 - 2 * ramp);
  const depthWidening = 1 + Math.min(0.45, Math.max(0, (depthBelowSurface - 36) / 220));
  const amplitude = smoothRamp * depthWidening;

  // Multi-frequency smooth curve (broad meander + medium bend + gentle rock contour)
  const wave =
    Math.sin(depthBelowSurface * 0.031 + p1) * 14.5 +
    Math.sin(depthBelowSurface * 0.073 + p2) * 7.2 +
    Math.cos(depthBelowSurface * 0.137 + p3) * 3.1;

  const rawOffset = Math.round(wave * amplitude);
  if (rawOffset > 28) {
    return 28;
  }
  if (rawOffset < -28) {
    return -28;
  }
  return rawOffset;
}

/**
 * Resolves the natural Frost Glacier underground block across 3 clean geological strata:
 *  - Top stratum (`0..24` tiles below surface): dense Snow & packed Ice (zero stone noise)
 *  - Middle glacial stratum (`25..95` tiles): dominant pure Ice Block with subtle frozen Deep Stone veins
 *  - Deep glacial stratum (`96+` tiles): dominant Deep Stone interwoven with thick Ice veins
 */
export function resolveFrostStratifiedBlock(
  depthBelowSurface: number,
  noiseVal: number
): number {
  const n = Math.max(-1, Math.min(1, Number.isFinite(noiseVal) ? noiseVal : 0));

  // Stratum 1: Top Snow & Packed Ice blanket (0..24)
  if (depthBelowSurface <= 24) {
    if (depthBelowSurface <= 3) {
      return BLOCK_ID.SNOW_BLOCK;
    }
    if (depthBelowSurface <= 8) {
      return n > 0.28 ? BLOCK_ID.ICE_BLOCK : BLOCK_ID.SNOW_BLOCK;
    }
    // Gradual transition from snow to packed ice between depth 9..24
    const t = (depthBelowSurface - 8) / 16; // 0..1
    const threshold = 0.45 - t * 0.95; // +0.45 down to -0.50
    return n > threshold ? BLOCK_ID.ICE_BLOCK : BLOCK_ID.SNOW_BLOCK;
  }

  // Stratum 2: Pure Glacial Ice Heart (25..95)
  if (depthBelowSurface <= 95) {
    // Soft snow tail right below stratum 1
    if (depthBelowSurface <= 30 && n > 0.72) {
      return BLOCK_ID.SNOW_BLOCK;
    }
    // Narrow subtle frozen stone veins (keeps >= 82% pure ICE_BLOCK, zero salt-and-pepper noise)
    if (n < -0.68) {
      return BLOCK_ID.DEEP_STONE;
    }
    // Smooth onset of deeper rock near the bottom of stratum 2 (85..95)
    if (depthBelowSurface >= 86) {
      const deepBlend = (depthBelowSurface - 85) / 11; // 0..1
      if (n < -0.68 + deepBlend * 0.58) {
        return BLOCK_ID.DEEP_STONE;
      }
    }
    return BLOCK_ID.ICE_BLOCK;
  }

  // Stratum 3: Deep Glacial Bedrock (96+) — dominant Deep Stone with glacial ice bands
  const deepIceThreshold = depthBelowSurface < 112 ? 0.14 : 0.28;
  return n > deepIceThreshold ? BLOCK_ID.ICE_BLOCK : BLOCK_ID.DEEP_STONE;
}

/**
 * Generates natural 2-4 tree grove clusters separated by open meadow/bush clearings
 * so forests read as organic clusters rather than evenly-spaced orchard rows.
 */
export function generateClusteredTreePositions(
  startX: number,
  endX: number,
  rng: PRNG,
  options?: ClusteredTreeOptions
): readonly ClusteredTreePlacement[] {
  const safeStart = Math.floor(startX);
  const safeEnd = Math.floor(endX);
  if (safeEnd < safeStart) {
    return [];
  }

  const minClusterSize = Math.max(1, options?.minClusterSize ?? 2);
  const maxClusterSize = Math.max(minClusterSize, options?.maxClusterSize ?? 4);
  const intraGroveMin = Math.max(3, options?.intraGroveMin ?? 4);
  const intraGroveMax = Math.max(intraGroveMin, options?.intraGroveMax ?? 7);
  const clearingGapMin = Math.max(intraGroveMax + 3, options?.clearingGapMin ?? 13);
  const clearingGapMax = Math.max(clearingGapMin, options?.clearingGapMax ?? 25);
  const minHeight = Math.max(4, options?.minHeight ?? 5);
  const maxHeight = Math.max(minHeight, options?.maxHeight ?? 9);
  const initialOffsetMin = Math.max(0, options?.initialOffsetMin ?? 2);
  const initialOffsetMax = Math.max(initialOffsetMin, options?.initialOffsetMax ?? 9);

  const placements: ClusteredTreePlacement[] = [];
  let cursor = safeStart + rng.nextInt(initialOffsetMin, initialOffsetMax);
  let clusterIndex = 0;

  while (cursor <= safeEnd) {
    const clusterSize = rng.nextInt(minClusterSize, maxClusterSize);

    for (let i = 0; i < clusterSize && cursor <= safeEnd; i += 1) {
      const height = rng.nextInt(minHeight, maxHeight);
      const canopyVariant = rng.nextInt(0, 2) as 0 | 1 | 2;
      placements.push({
        x: cursor,
        height,
        canopyVariant,
        clusterIndex,
      });

      if (i < clusterSize - 1) {
        cursor += rng.nextInt(intraGroveMin, intraGroveMax);
      }
    }

    clusterIndex += 1;
    cursor += rng.nextInt(clearingGapMin, clearingGapMax);
  }

  return placements;
}
