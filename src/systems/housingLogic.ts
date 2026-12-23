import { getBlockById } from '../data/BlockRegistry';
import type { HouseValidationResult, SettlementTier } from '../data/types';

export const HOUSING_MIN_AREA = 20;
export const HOUSING_MAX_AREA = 300;
export const HOUSING_SCAN_LIMIT = 305;
export const HOUSING_MIN_WALL_COVERAGE = 0.95;

export interface HousingWorldReader {
  readonly width: number;
  readonly height: number;
  inBounds(x: number, y: number): boolean;
  getFg(x: number, y: number): number;
  getBg(x: number, y: number): number;
}

export const SETTLEMENT_TIER_LABELS: Readonly<Record<SettlementTier, string>> = Object.freeze({
  camp: 'Kamp',
  outpost: 'Karakol',
  village: 'Köy',
  town: 'Kasaba',
  city: 'Şehir',
});

export const SETTLEMENT_TIER_NEXT_HINTS: Readonly<Record<SettlementTier, string>> = Object.freeze({
  camp: 'Karakol için 2 NPC yerleştir',
  outpost: 'Köy için 3 NPC yerleştir',
  village: 'Kasaba için 4 NPC yerleştir',
  town: 'Şehir için 6 NPC yerleştir',
  city: 'En yüksek yerleşim seviyesi!',
});

export function getSettlementTier(housedNpcCount: number): SettlementTier {
  const safe = Math.max(0, Math.floor(Number.isFinite(housedNpcCount) ? housedNpcCount : 0));
  if (safe >= 6) {
    return 'city';
  }
  if (safe >= 4) {
    return 'town';
  }
  if (safe >= 3) {
    return 'village';
  }
  if (safe >= 2) {
    return 'outpost';
  }
  return 'camp';
}

function isEnclosingTile(world: HousingWorldReader, x: number, y: number): boolean {
  if (!world.inBounds(x, y)) {
    return false;
  }
  const blockDef = getBlockById(world.getFg(x, y));
  return Boolean(blockDef && (blockDef.solid || blockDef.isDoor === true));
}

function resolveStartInteriorTile(
  world: HousingWorldReader,
  startX: number,
  startY: number
): { readonly x: number; readonly y: number } | null {
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (!world.inBounds(sx, sy)) {
    return null;
  }

  if (!isEnclosingTile(world, sx, sy)) {
    return { x: sx, y: sy };
  }

  // If the player is standing right in an open/closed door tile, try immediate horizontal/vertical interior neighbors
  const startBlock = getBlockById(world.getFg(sx, sy));
  if (startBlock?.isDoor) {
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dx, dy] of offsets) {
      const nx = sx + dx;
      const ny = sy + dy;
      if (world.inBounds(nx, ny) && !isEnclosingTile(world, nx, ny)) {
        return { x: nx, y: ny };
      }
    }
  }

  return null;
}

const CARDINAL_OFFSETS: ReadonlyArray<readonly [number, number]> = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]);

/**
 * Pure BFS Flood-Fill Housing Validator (Phase 6.3).
 * Never restricts free building — only evaluates whether an enclosed room is suitable for an NPC.
 *
 * Rules:
 * - Enclosed by solid blocks and/or doors (both closed and open doors count as valid boundaries)
 * - Interior area strictly within 20..300 tiles (hard BFS cap: 305 scanned tiles)
 * - Background wall coverage >= 95% of interior tiles
 * - At least 1 Door (boundary or interior), 1 Light source (lightEmission > 0), 1 Table, 1 Chair
 */
export function validateHousingRoom(
  world: HousingWorldReader,
  startTileX: number,
  startTileY: number
): HouseValidationResult {
  const sx = Math.floor(startTileX);
  const sy = Math.floor(startTileY);
  const seed = resolveStartInteriorTile(world, sx, sy);

  if (!seed) {
    return {
      valid: false,
      roomId: `invalid_${sx}_${sy}`,
      area: 0,
      bounds: { minX: sx, minY: sy, maxX: sx, maxY: sy },
      homeTileX: sx,
      homeTileY: sy,
      hasWalls: false,
      hasDoor: false,
      hasLight: false,
      hasTable: false,
      hasChair: false,
      missingReasons: ['Oda kontrolü için katı olmayan bir iç mekân karosunda bulunmalısın.'],
    };
  }

  const visited = new Set<number>();
  const interiorCoords: Array<{ readonly x: number; readonly y: number }> = [];
  const queueX: number[] = [seed.x];
  const queueY: number[] = [seed.y];
  let head = 0;

  const encode = (x: number, y: number): number => y * world.width + x;
  visited.add(encode(seed.x, seed.y));

  let leaked = false;
  let exceededCap = false;
  let minX = seed.x;
  let maxX = seed.x;
  let minY = seed.y;
  let maxY = seed.y;

  let wallCoveredTiles = 0;
  let hasDoor = false;
  let hasLight = false;
  let hasTable = false;
  let hasChair = false;

  while (head < queueX.length) {
    const cx = queueX[head];
    const cy = queueY[head];
    head += 1;

    if (interiorCoords.length >= HOUSING_SCAN_LIMIT) {
      exceededCap = true;
      break;
    }

    interiorCoords.push({ x: cx, y: cy });
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;

    if (world.getBg(cx, cy) > 0) {
      wallCoveredTiles += 1;
    }

    const fgDef = getBlockById(world.getFg(cx, cy));
    if (fgDef) {
      if (fgDef.lightEmission > 0) {
        hasLight = true;
      }
      if (fgDef.isDoor) {
        hasDoor = true;
      }
      if (fgDef.housingRole === 'table') {
        hasTable = true;
      }
      if (fgDef.housingRole === 'chair') {
        hasChair = true;
      }
    }

    for (let i = 0; i < CARDINAL_OFFSETS.length; i += 1) {
      const [dx, dy] = CARDINAL_OFFSETS[i];
      const nx = cx + dx;
      const ny = cy + dy;

      if (!world.inBounds(nx, ny)) {
        leaked = true;
        continue;
      }

      const neighborDef = getBlockById(world.getFg(nx, ny));
      if (neighborDef && (neighborDef.solid || neighborDef.isDoor)) {
        if (neighborDef.isDoor) {
          hasDoor = true;
        }
        if (neighborDef.lightEmission > 0) {
          hasLight = true;
        }
        continue;
      }

      const key = encode(nx, ny);
      if (!visited.has(key)) {
        if (visited.size >= HOUSING_SCAN_LIMIT) {
          exceededCap = true;
          continue;
        }
        visited.add(key);
        queueX.push(nx);
        queueY.push(ny);
      }
    }
  }

  const area = interiorCoords.length;
  const wallRatio = area > 0 ? wallCoveredTiles / area : 0;
  const hasWalls = area > 0 && wallRatio >= HOUSING_MIN_WALL_COVERAGE;
  const enclosed = !leaked && !exceededCap && area <= HOUSING_MAX_AREA;

  const missingReasons: string[] = [];

  if (leaked) {
    missingReasons.push('Oda tamamen kapalı değil (dışarıya açıklık var).');
  } else if (exceededCap || area > HOUSING_MAX_AREA) {
    missingReasons.push(
      `Oda çok büyük veya dışarıya açık (${area}+ karo; üst sınır ${HOUSING_MAX_AREA} karo).`
    );
  }

  if (area < HOUSING_MIN_AREA) {
    missingReasons.push(
      `Oda alanı çok küçük (${area}/${HOUSING_MIN_AREA} karo; en az ${HOUSING_MIN_AREA} karo gerekli).`
    );
  }

  if (!hasWalls) {
    const pct = Math.floor(wallRatio * 100);
    missingReasons.push(`Arka plan duvarı yetersiz (%${pct}; en az %95 kaplama gerekli).`);
  }

  if (!hasDoor) {
    missingReasons.push('Kapı eksik (en az 1 Ahşap Kapı gerekli).');
  }

  if (!hasLight) {
    missingReasons.push('Işık kaynağı eksik (en az 1 Meşale veya ışık yayan blok gerekli).');
  }

  if (!hasTable) {
    missingReasons.push('Masa eksik (en az 1 Ahşap Masa gerekli).');
  }

  if (!hasChair) {
    missingReasons.push('Sandalye eksik (en az 1 Ahşap Sandalye gerekli).');
  }

  // Pick a grounded interior floor tile near horizontal center for NPC home spawn
  const centerX = (minX + maxX) * 0.5;
  let homeTileX = seed.x;
  let homeTileY = seed.y;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < interiorCoords.length; i += 1) {
    const coord = interiorCoords[i];
    const belowSolid =
      world.inBounds(coord.x, coord.y + 1) &&
      Boolean(getBlockById(world.getFg(coord.x, coord.y + 1))?.solid);
    if (!belowSolid) {
      continue;
    }
    const distFromCenter = Math.abs(coord.x - centerX);
    // Prefer lower floor tiles close to horizontal center
    const score = distFromCenter * 2 - coord.y * 0.05;
    if (score < bestScore) {
      bestScore = score;
      homeTileX = coord.x;
      homeTileY = coord.y;
    }
  }

  const valid =
    enclosed &&
    area >= HOUSING_MIN_AREA &&
    area <= HOUSING_MAX_AREA &&
    hasWalls &&
    hasDoor &&
    hasLight &&
    hasTable &&
    hasChair;

  const roomId = enclosed
    ? `room_${minX}_${minY}_${maxX}_${maxY}`
    : `invalid_${seed.x}_${seed.y}`;

  return {
    valid,
    roomId,
    area,
    bounds: { minX, minY, maxX, maxY },
    homeTileX,
    homeTileY,
    hasWalls,
    hasDoor,
    hasLight,
    hasTable,
    hasChair,
    missingReasons,
  };
}
