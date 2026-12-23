import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import type {
  DungeonStructureData,
  TileCoord,
  WorldGenerationResult,
} from '../data/types';
import { PRNG } from './PRNG';
import type { WorldData } from './WorldData';

/**
 * v1.8.0 — Legacy-Save-Safe Deterministic 6th Element (Lightning) Expansion Generator.
 *
 * Appends "Fırtına Zirveleri" (storm_peaks) floating sky archipelago and the central
 * "Fırtına Kulesi" (storm_spire) WITHOUT modifying WorldGenerator.ts (v2),
 * DungeonGenerator.ts, SurfaceFloraGenerator.ts, or FrostExpansionGenerator.ts.
 *
 * Guarantees:
 * - Deterministic per (worldSeed, worldSize) via PRNG.fork('v1_8_0_lightning_expansion').
 * - Band width ~70-95 columns in high sky altitude, >=110 tiles away from spawnTile.x.
 * - Never overlaps dungeons/temples, Frost Glacier Valley, player houses, or edited columns.
 * - Preserves existing player edits (`skipColumns` / `skipTiles` / `protectedBounds`).
 */

export interface LightningProtectedBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface LightningExpansionOptions {
  /** Columns edited by the player in legacy saves; skipped to protect player builds. */
  readonly skipColumns?: ReadonlySet<number>;
  /** Specific foreground tile indices edited by the player. */
  readonly skipTiles?: ReadonlySet<number>;
  /** Protected bounding boxes (e.g. NPC houses / player bases). */
  readonly protectedBounds?: ReadonlyArray<LightningProtectedBounds>;
  /** Existing dungeons/temples to avoid overlapping. */
  readonly dungeonStructures?: readonly DungeonStructureData[];
  /** Frost Glacier Valley horizontal span so Storm Peaks never overlaps Glacier Valley. */
  readonly frostBounds?: { readonly minX: number; readonly maxX: number } | null;
}

export interface LightningExpansionResult {
  readonly applied: boolean;
  readonly biomeId: 'storm_peaks';
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly spireCenterX: number;
  readonly spireCenterY: number;
  readonly spireBounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
  };
  readonly stormPeaksTeleportTarget: TileCoord;
  readonly stormSpireTarget: TileCoord;
  readonly stormStoneCount: number;
  readonly thunderOreCount: number;
  readonly lightningCrystalCount: number;
  readonly copperCoilCount: number;
  readonly skippedColumnsCount: number;
}

const MIN_SPAWN_CLEARANCE = 110;
const EDGE_MARGIN = 36;
const FROST_PADDING = 18;
const DUNGEON_PADDING = 14;

function rangesOverlap(aMin: number, aMax: number, bMin: number, bMax: number): boolean {
  return aMin <= bMax && bMin <= aMax;
}

function isProtectedTile(
  x: number,
  y: number,
  width: number,
  skipColumns: ReadonlySet<number> | undefined,
  skipTiles: ReadonlySet<number> | undefined,
  protectedBounds: ReadonlyArray<LightningProtectedBounds> | undefined
): boolean {
  if (skipColumns && skipColumns.has(x)) {
    return true;
  }
  if (skipTiles && skipTiles.has(y * width + x)) {
    return true;
  }
  if (protectedBounds) {
    for (const box of protectedBounds) {
      if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) {
        return true;
      }
    }
  }
  return false;
}

function selectStormPeaksBand(
  world: WorldData,
  worldResult: WorldGenerationResult,
  rng: PRNG,
  options: LightningExpansionOptions
): { readonly minX: number; readonly maxX: number } {
  const innerBounds = worldResult.worldPlayableBounds;
  const playMinX = innerBounds ? innerBounds.innerMinX : 0;
  const playMaxX = innerBounds ? innerBounds.innerMaxX : world.width;
  const playWidth = Math.max(200, playMaxX - playMinX);
  const spawnX = worldResult.spawnTile.x;
  const bandWidth = Math.max(72, Math.min(92, Math.round(playWidth * 0.052)));
  const minValidStart = playMinX + EDGE_MARGIN;
  const maxValidStart = Math.max(minValidStart, playMaxX - EDGE_MARGIN - bandWidth);

  const frost = options.frostBounds ?? null;
  const dungeons = options.dungeonStructures ?? [];
  const protectedBounds = options.protectedBounds ?? [];
  const skipColumns = options.skipColumns;

  // Prefer the side opposite Frost Glacier Valley so both expansions feel balanced across the world
  const frostCenterX = frost ? Math.round((frost.minX + frost.maxX) * 0.5) : null;
  const preferRight =
    frostCenterX !== null ? frostCenterX < spawnX : rng.nextFloat() >= 0.5;

  const candidateCenters: number[] = [];
  const rightStart = Math.min(
    maxValidStart,
    Math.max(minValidStart, spawnX + MIN_SPAWN_CLEARANCE + 24)
  );
  const leftEnd = Math.max(
    minValidStart,
    Math.min(maxValidStart, spawnX - MIN_SPAWN_CLEARANCE - bandWidth - 24)
  );

  // Build deterministic grid of candidate start X positions across preferred & fallback sides
  const primaryList: number[] = [];
  const secondaryList: number[] = [];

  for (let x = minValidStart; x <= maxValidStart; x += 12) {
    const endX = x + bandWidth - 1;
    // Strictly respect >= 110 tiles away from spawnTile.x
    if (rangesOverlap(x, endX, spawnX - MIN_SPAWN_CLEARANCE, spawnX + MIN_SPAWN_CLEARANCE)) {
      continue;
    }
    const center = x + Math.floor(bandWidth * 0.5);
    const isRightSide = center > spawnX;
    if (isRightSide === preferRight) {
      primaryList.push(x);
    } else {
      secondaryList.push(x);
    }
  }

  // Deterministic preference order: pick middle-outer sky band first
  const idealPrimary = preferRight
    ? Math.round(rightStart + (maxValidStart - rightStart) * 0.45)
    : Math.round(minValidStart + (leftEnd - minValidStart) * 0.55);

  primaryList.sort((a, b) => Math.abs(a - idealPrimary) - Math.abs(b - idealPrimary));
  secondaryList.sort(
    (a, b) => Math.abs(a + bandWidth * 0.5 - spawnX) - Math.abs(b + bandWidth * 0.5 - spawnX)
  );

  for (const x of primaryList) {
    candidateCenters.push(x);
  }
  for (const x of secondaryList) {
    candidateCenters.push(x);
  }

  let bestStart = preferRight ? rightStart : leftEnd;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const startX of candidateCenters) {
    const endX = startX + bandWidth - 1;
    let penalty = 0;

    // Hard avoid Frost Glacier Valley
    if (
      frost &&
      rangesOverlap(startX, endX, frost.minX - FROST_PADDING, frost.maxX + FROST_PADDING)
    ) {
      penalty += 1_000_000;
    }

    // Hard avoid Dungeons / Temples (especially Air Temple in sky!)
    for (const d of dungeons) {
      const dMinX = d.bounds.x - DUNGEON_PADDING;
      const dMaxX = d.bounds.x + d.bounds.width + DUNGEON_PADDING;
      if (rangesOverlap(startX, endX, dMinX, dMaxX)) {
        penalty += d.layer === 'sky' ? 2_000_000 : 120_000;
      }
    }

    // Avoid protected player houses
    for (const box of protectedBounds) {
      if (rangesOverlap(startX, endX, box.minX - 6, box.maxX + 6)) {
        penalty += 500_000;
      }
    }

    // Penalize player-edited columns
    if (skipColumns && skipColumns.size > 0) {
      for (let x = startX; x <= endX; x += 1) {
        if (skipColumns.has(x)) {
          penalty += 1_000;
        }
      }
    }

    // Subtle distance tie-breaker from ideal zone
    penalty += Math.abs(startX - idealPrimary) * 0.5;

    if (penalty < bestScore) {
      bestScore = penalty;
      bestStart = startX;
      if (penalty < 100) {
        break;
      }
    }
  }

  const clampedStart = Math.max(minValidStart, Math.min(maxValidStart, bestStart));
  return {
    minX: clampedStart,
    maxX: Math.min(playMaxX - 2, clampedStart + bandWidth - 1),
  };
}

/**
 * Deterministically stamps the v1.8.0 "Fırtına Zirveleri" (storm_peaks) sky archipelago
 * and "Fırtına Kulesi" (storm_spire) into an already-generated WorldData.
 */
export function applyLightningExpansion(
  world: WorldData,
  worldResult: WorldGenerationResult,
  options: LightningExpansionOptions = {}
): LightningExpansionResult {
  const rng = new PRNG(worldResult.metadata.seed).fork('v1_8_0_lightning_expansion');
  const isV4World = (worldResult.metadata.worldGenVersion ?? 2) >= 4;
  const band = selectStormPeaksBand(world, worldResult, rng, options);

  const skyBounds = worldResult.stats.layers.sky;
  const skyStartY = Math.max(4, skyBounds.startY);
  const skyEndY = Math.max(skyStartY + 34, Math.min(world.height - 60, skyBounds.endY));

  const minX = band.minX;
  const maxX = band.maxX;
  const bandCenterX = Math.floor((minX + maxX) * 0.5);
  const deckY = Math.max(skyStartY + 26, Math.min(skyEndY - 12, Math.floor(skyStartY + (skyEndY - skyStartY) * 0.64)));

  const biomeMinY = Math.max(0, skyStartY);
  const biomeMaxY = Math.min(world.height - 2, skyEndY + 14);

  const skipColumns = options.skipColumns;
  const skipTiles = options.skipTiles;
  const protectedBounds = options.protectedBounds;

  let skippedColumnsCount = 0;
  let stormStoneCount = 0;
  let thunderOreCount = 0;
  let lightningCrystalCount = 0;
  let copperCoilCount = 0;

  const canWrite = (x: number, y: number): boolean => {
    if (!world.inBounds(x, y)) {
      return false;
    }
    return !isProtectedTile(x, y, world.width, skipColumns, skipTiles, protectedBounds);
  };

  const placeFg = (x: number, y: number, blockId: number): boolean => {
    if (!canWrite(x, y)) {
      return false;
    }
    world.setFg(x, y, blockId);
    if (blockId === BLOCK_ID.STORM_STONE) {
      stormStoneCount += 1;
    } else if (blockId === BLOCK_ID.THUNDER_ORE) {
      thunderOreCount += 1;
    } else if (blockId === BLOCK_ID.LIGHTNING_CRYSTAL) {
      lightningCrystalCount += 1;
    } else if (blockId === BLOCK_ID.COPPER_COIL) {
      copperCoilCount += 1;
    }
    return true;
  };

  const placeBg = (x: number, y: number, wallId: number): boolean => {
    if (!canWrite(x, y)) {
      return false;
    }
    world.setBg(x, y, wallId);
    return true;
  };

  // 1. Paint STORM_PEAKS biome map across the high-altitude band (skipping edited columns)
  for (let x = minX; x <= maxX; x += 1) {
    if (skipColumns && skipColumns.has(x)) {
      skippedColumnsCount += 1;
      continue;
    }
    for (let y = biomeMinY; y <= biomeMaxY; y += 1) {
      if (isProtectedTile(x, y, world.width, undefined, skipTiles, protectedBounds)) {
        continue;
      }
      world.setBiome(x, y, BIOME_NUMERIC_ID.STORM_PEAKS);
    }
  }

  // Helper: carve a floating storm island with tapered rocky underside, ore veins, and crystals
  const buildStormIsland = (
    cx: number,
    topY: number,
    halfWidth: number,
    maxThickness: number,
    placeCoils: boolean
  ): void => {
    // Clear sky headroom above island first
    for (let x = cx - halfWidth - 2; x <= cx + halfWidth + 2; x += 1) {
      for (let y = Math.max(biomeMinY + 2, topY - 10); y < topY; y += 1) {
        placeFg(x, y, BLOCK_ID.AIR);
        placeBg(x, y, WALL_ID.NONE);
      }
    }

    for (let dx = -halfWidth; dx <= halfWidth; dx += 1) {
      const x = cx + dx;
      const norm = Math.abs(dx) / Math.max(1, halfWidth);
      const profile = Math.max(0, 1 - norm * norm);
      const ripple = Math.round(Math.sin(dx * 0.65 + cx * 0.13) * 1.1);
      const depth = Math.max(2, Math.round(maxThickness * (0.28 + 0.72 * profile) + ripple));

      for (let dy = 0; dy < depth; dy += 1) {
        const y = topY + dy;
        let blockId: number = BLOCK_ID.STORM_STONE;

        // Deterministic Thunder Ore & Lightning Crystal veins inside island core
        const roll = rng.nextFloat();
        const thunderChance = isV4World ? 0.085 : 0.16;
        const crystalCutoff = isV4World ? 0.135 : 0.25;
        if (dy >= 1 && dy <= depth - 2 && Math.abs(dx) <= halfWidth - 2) {
          if (roll < thunderChance) {
            blockId = BLOCK_ID.THUNDER_ORE;
          } else if (roll < crystalCutoff) {
            blockId = BLOCK_ID.LIGHTNING_CRYSTAL;
          }
        } else if (dy === depth - 1 && Math.abs(dx) % 5 === 0 && norm < 0.7) {
          // Glowing lightning crystal stalactite tip under island
          blockId = BLOCK_ID.LIGHTNING_CRYSTAL;
        }

        placeFg(x, y, blockId);
        if (dy > 0 && dy < depth - 1) {
          placeBg(x, y, WALL_ID.STORM_WALL);
        }
      }
    }

    if (placeCoils) {
      placeFg(cx - Math.max(3, halfWidth - 3), topY - 1, BLOCK_ID.COPPER_COIL);
      placeFg(cx + Math.max(3, halfWidth - 3), topY - 1, BLOCK_ID.COPPER_COIL);
      // Decorative crystal pillar on island crest
      placeFg(cx, topY - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
    }
  };

  // 2. Build 3 primary floating Storm Peaks islands (West, Central Citadel, East)
  const westCenterX = Math.max(minX + 11, bandCenterX - 24);
  const eastCenterX = Math.min(maxX - 11, bandCenterX + 24);
  const westDeckY = deckY + 2;
  const eastDeckY = deckY + 1;

  buildStormIsland(westCenterX, westDeckY, 9, 6, true);
  buildStormIsland(eastCenterX, eastDeckY, 9, 6, true);
  buildStormIsland(bandCenterX, deckY, 15, 8, false);

  // 3. Lower stepping-stone islands for natural vertical ascent from surface/air layer
  const lowerLeftX = Math.max(minX + 8, bandCenterX - 18);
  const lowerRightX = Math.min(maxX - 8, bandCenterX + 18);
  const lowerY = Math.min(biomeMaxY - 4, deckY + 12);
  buildStormIsland(lowerLeftX, lowerY, 5, 4, false);
  buildStormIsland(lowerRightX, lowerY + 2, 5, 4, false);
  placeFg(lowerLeftX, lowerY - 1, BLOCK_ID.COPPER_COIL);
  placeFg(lowerRightX, lowerY + 1, BLOCK_ID.COPPER_COIL);

  // Hanging climbing ropes from outer islands down toward stepping stones
  for (let ry = westDeckY + 4; ry <= lowerY - 1; ry += 1) {
    placeFg(lowerLeftX + 2, ry, BLOCK_ID.CLIMBING_ROPE);
  }
  for (let ry = eastDeckY + 4; ry <= lowerY + 1; ry += 1) {
    placeFg(lowerRightX - 2, ry, BLOCK_ID.CLIMBING_ROPE);
  }

  // 4. Wooden platform bridges linking West & East islands to Central Spire Deck
  for (let bx = westCenterX + 8; bx <= bandCenterX - 14; bx += 1) {
    placeFg(bx, deckY + 1, BLOCK_ID.WOODEN_PLATFORM);
  }
  for (let bx = bandCenterX + 14; bx <= eastCenterX - 8; bx += 1) {
    placeFg(bx, deckY + 1, BLOCK_ID.WOODEN_PLATFORM);
  }

  // 5. Construct the grand central "Fırtına Kulesi" (Storm Spire)
  const spireHalfW = 7;
  const spireHeight = 18;
  const spireMinX = bandCenterX - spireHalfW;
  const spireMaxX = bandCenterX + spireHalfW;
  const spireTopY = Math.max(biomeMinY + 3, deckY - spireHeight);
  const spireFloorY = deckY;

  // Clear space above and around spire first
  for (let x = spireMinX - 4; x <= spireMaxX + 4; x += 1) {
    for (let y = Math.max(biomeMinY + 1, spireTopY - 4); y < spireFloorY; y += 1) {
      placeFg(x, y, BLOCK_ID.AIR);
      placeBg(x, y, WALL_ID.NONE);
    }
  }

  // Ensure solid Storm Stone floor across central deck
  for (let x = bandCenterX - 14; x <= bandCenterX + 14; x += 1) {
    placeFg(x, spireFloorY, BLOCK_ID.STORM_STONE);
  }

  // Build tower walls, back wall, 3 interior floors & upper crown
  for (let y = spireTopY; y < spireFloorY; y += 1) {
    const heightFromFloor = spireFloorY - y;
    // Slight stepped taper on upper crown (top 5 rows)
    const halfSpan = heightFromFloor >= 14 ? spireHalfW - 2 : spireHalfW;
    const leftWallX = bandCenterX - halfSpan;
    const rightWallX = bandCenterX + halfSpan;

    for (let x = leftWallX; x <= rightWallX; x += 1) {
      placeBg(x, y, WALL_ID.STORM_WALL);

      const isSideWall = x === leftWallX || x === rightWallX;
      const isEntranceDoorway = heightFromFloor >= 1 && heightFromFloor <= 4;
      const isWindowSlit =
        (heightFromFloor === 8 || heightFromFloor === 12) &&
        (x === leftWallX || x === rightWallX);

      if (isSideWall && !isEntranceDoorway && !isWindowSlit) {
        placeFg(x, y, BLOCK_ID.STORM_STONE);
      } else if (y === spireTopY) {
        // Spire roof deck
        placeFg(x, y, BLOCK_ID.STORM_STONE);
      } else {
        placeFg(x, y, BLOCK_ID.AIR);
      }
    }
  }

  // Interior one-way platform tiers inside Fırtına Kulesi (ground -> 2nd floor -> 3rd floor -> roof hatch)
  const floor2Y = spireFloorY - 6;
  const floor3Y = spireFloorY - 12;

  for (let x = bandCenterX - spireHalfW + 1; x <= bandCenterX + spireHalfW - 1; x += 1) {
    if (Math.abs(x - bandCenterX) > 1) {
      placeFg(x, floor2Y, BLOCK_ID.WOODEN_PLATFORM);
      placeFg(x, floor3Y, BLOCK_ID.WOODEN_PLATFORM);
    }
  }
  // Roof hatch opening with one-way platforms so player can climb onto the lightning crown!
  placeFg(bandCenterX - 1, spireTopY, BLOCK_ID.WOODEN_PLATFORM);
  placeFg(bandCenterX, spireTopY, BLOCK_ID.WOODEN_PLATFORM);
  placeFg(bandCenterX + 1, spireTopY, BLOCK_ID.WOODEN_PLATFORM);

  // Central climbing rope shaft from ground floor right up to spire summit
  for (let y = spireTopY; y < spireFloorY; y += 1) {
    placeFg(bandCenterX, y, BLOCK_ID.CLIMBING_ROPE);
  }

  // Interior & exterior animated Copper Coils + glowing Lightning Crystal nodes
  // Ground hall coils flanking the center
  placeFg(bandCenterX - 4, spireFloorY - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX + 4, spireFloorY - 1, BLOCK_ID.COPPER_COIL);
  // 2nd floor coils & crystal pillars
  placeFg(bandCenterX - 4, floor2Y - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX + 4, floor2Y - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX - 5, floor2Y - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  placeFg(bandCenterX + 5, floor2Y - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  // 3rd floor crystal conduits
  placeFg(bandCenterX - 3, floor3Y - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  placeFg(bandCenterX + 3, floor3Y - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  // Spire summit crown: twin Copper Coils + central Lightning Crystal spire!
  placeFg(bandCenterX - 4, spireTopY - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX + 4, spireTopY - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX - 2, spireTopY - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  placeFg(bandCenterX + 2, spireTopY - 1, BLOCK_ID.LIGHTNING_CRYSTAL);
  placeFg(bandCenterX - 5, spireTopY - 1, BLOCK_ID.STORM_STONE);
  placeFg(bandCenterX + 5, spireTopY - 1, BLOCK_ID.STORM_STONE);

  // Outer terrace entry coils flanking the tower doors
  placeFg(bandCenterX - 12, spireFloorY - 1, BLOCK_ID.COPPER_COIL);
  placeFg(bandCenterX + 12, spireFloorY - 1, BLOCK_ID.COPPER_COIL);

  // Guaranteed extra Thunder Ore & Lightning Crystal pockets in central foundation
  for (let i = -10; i <= 10; i += 2) {
    const oy = spireFloorY + 2 + (Math.abs(i) % 3);
    if (oy < world.height - 4) {
      placeFg(bandCenterX + i, oy, i % 4 === 0 ? BLOCK_ID.LIGHTNING_CRYSTAL : BLOCK_ID.THUNDER_ORE);
    }
  }

  // 6. Carve guaranteed safe teleport spots (solid Storm Stone floor + 3x4 clear air headroom)
  const peaksSpotX = bandCenterX - 10;
  const peaksSpotY = spireFloorY - 1;
  for (let dx = -1; dx <= 1; dx += 1) {
    placeFg(peaksSpotX + dx, spireFloorY, BLOCK_ID.STORM_STONE);
    for (let dy = 1; dy <= 4; dy += 1) {
      placeFg(peaksSpotX + dx, spireFloorY - dy, BLOCK_ID.AIR);
    }
  }

  const spireSpotX = bandCenterX - 2;
  const spireSpotY = spireFloorY - 1;
  for (let dx = -1; dx <= 1; dx += 1) {
    placeFg(spireSpotX + dx, spireFloorY, BLOCK_ID.STORM_STONE);
    for (let dy = 1; dy <= 4; dy += 1) {
      if (spireSpotX + dx !== bandCenterX) {
        placeFg(spireSpotX + dx, spireFloorY - dy, BLOCK_ID.AIR);
      }
    }
  }

  return Object.freeze({
    applied: true,
    biomeId: 'storm_peaks',
    minX,
    maxX,
    minY: biomeMinY,
    maxY: biomeMaxY,
    spireCenterX: bandCenterX,
    spireCenterY: Math.floor((spireTopY + spireFloorY) * 0.5),
    spireBounds: Object.freeze({
      minX: spireMinX,
      maxX: spireMaxX,
      minY: spireTopY,
      maxY: spireFloorY,
    }),
    stormPeaksTeleportTarget: Object.freeze({ x: peaksSpotX, y: peaksSpotY }),
    stormSpireTarget: Object.freeze({ x: spireSpotX, y: spireSpotY }),
    stormStoneCount,
    thunderOreCount,
    lightningCrystalCount,
    copperCoilCount,
    skippedColumnsCount,
  });
}
