/**
 * v3.0.2 Pure Multi-Tile Station Footprint & Solid Ground Placement Logic.
 *
 * Phaser/DOM-free module governing:
 * - Multi-tile station footprint lookup (2x1, 2x2, 3x2) anchored at a SINGLE bottom-left tile (anchorX, anchorY)
 *   for 100% backward save compatibility (zero ghost sub-block IDs in WorldData.fgBlocks).
 * - Strict solid ground / wooden platform support rule across every bottom support tile.
 * - Automatic clearing of replaceable decorative surface flora (tall grass, flowers, mushrooms, bushes, cobwebs)
 *   when placing a station onto solid ground.
 * - Multi-tile anchor hit resolution when right-clicking or mining any tile covered by a station.
 * - Automatic cascade detection of unsupported multi-tile stations when a floor/platform block beneath them is mined.
 */

import { BLOCK_ID } from '../data/BlockRegistry';
import type { BlockDefinition, BlockPlacementSupport, TileCoord } from '../data/types';

export const MAX_STATION_FOOTPRINT_WIDTH = 3;
export const MAX_STATION_FOOTPRINT_HEIGHT = 2;

export const STATION_SOLID_GROUND_NOTICE =
  '🧱 Bu yapı yalnızca düz ve katı bir zemin (veya platform) üstüne yerleştirilebilir!';

export const STATION_CEILING_NOTICE =
  '🧱 Demir Avize yalnızca katı bir tavan bloğunun altına asılabilir!';

export const STATION_WALL_OR_FLOOR_NOTICE =
  '🧱 Silah Rafı arka plan duvarına veya düz bir zemine yerleştirilebilir!';

export const STATION_CEILING_OR_WALL_NOTICE =
  '🧱 Zafer Sancağı katı bir tavan altına veya arka plan duvarına asılabilir!';

export const STATION_BLOCKED_NOTICE =
  '🧱 Yerleştirilecek alanda engel veya başka bir yapı var!';

export interface StationFootprint {
  readonly width: number;
  readonly height: number;
}

export interface WorldFootprintView {
  readonly width: number;
  readonly height: number;
  readonly fgBlocks: Uint16Array | Uint8Array;
  readonly bgWalls?: Uint16Array | Uint8Array;
}

export interface MultiTileAnchorMatch {
  readonly anchorX: number;
  readonly anchorY: number;
  readonly blockId: number;
  readonly width: number;
  readonly height: number;
}

export type MultiTilePlacementFailureReason =
  | 'ok'
  | 'out_of_bounds'
  | 'needs_solid_ground'
  | 'needs_ceiling'
  | 'needs_wall_or_floor'
  | 'needs_ceiling_or_wall'
  | 'blocked_space'
  | 'overlaps_station';

export interface MultiTilePlacementCheck {
  readonly ok: boolean;
  readonly reason: MultiTilePlacementFailureReason;
  readonly floraTilesToClear: readonly TileCoord[];
}

export type BlockDefLookup = (blockId: number) => BlockDefinition | undefined;

const REPLACEABLE_FLORA_IDS: ReadonlySet<number> = new Set<number>([
  BLOCK_ID.TALL_GRASS,
  BLOCK_ID.WILD_FLOWER_RED,
  BLOCK_ID.WILD_FLOWER_BLUE,
  BLOCK_ID.FOREST_MUSHROOM,
  BLOCK_ID.WILD_BUSH,
  BLOCK_ID.EMBER_BLOOM,
  BLOCK_ID.FROST_SHRUB,
  BLOCK_ID.COASTAL_REEDS,
  BLOCK_ID.GLOWING_MUSHROOM,
  BLOCK_ID.COBWEB,
]);

export function getBlockFootprint(def: BlockDefinition | undefined): StationFootprint {
  if (!def) {
    return { width: 1, height: 1 };
  }
  const width = Math.max(1, Math.floor(def.footprintWidth ?? 1));
  const height = Math.max(1, Math.floor(def.footprintHeight ?? 1));
  return { width, height };
}

export function isMultiTileBlock(def: BlockDefinition | undefined): boolean {
  const fp = getBlockFootprint(def);
  return fp.width > 1 || fp.height > 1;
}

export function isReplaceableFloraBlock(blockId: number): boolean {
  return REPLACEABLE_FLORA_IDS.has(blockId);
}

export function isValidStationSupportBlock(def: BlockDefinition | undefined): boolean {
  return Boolean(def && (def.solid || def.isPlatform));
}

export function isValidCeilingSupportBlock(def: BlockDefinition | undefined): boolean {
  return Boolean(def && def.solid);
}

export function isTileWithinStationFootprint(
  tx: number,
  ty: number,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number
): boolean {
  return tx >= anchorX && tx < anchorX + width && ty <= anchorY && ty > anchorY - height;
}

export function getStationWorldPixelOrigin(
  anchorX: number,
  anchorY: number,
  height: number,
  tileSize = 16
): { readonly x: number; readonly y: number } {
  return {
    x: anchorX * tileSize,
    y: (anchorY - Math.max(1, height) + 1) * tileSize,
  };
}

function readFgBlock(world: WorldFootprintView, tx: number, ty: number): number {
  if (tx < 0 || tx >= world.width || ty < 0 || ty >= world.height) {
    return BLOCK_ID.AIR;
  }
  return world.fgBlocks[ty * world.width + tx] ?? BLOCK_ID.AIR;
}

function readBgWall(world: WorldFootprintView, tx: number, ty: number): number {
  if (!world.bgWalls || tx < 0 || tx >= world.width || ty < 0 || ty >= world.height) {
    return 0;
  }
  return world.bgWalls[ty * world.width + tx] ?? 0;
}

export function getSupportNoticeForReason(reason: MultiTilePlacementFailureReason): string {
  switch (reason) {
    case 'needs_ceiling':
      return STATION_CEILING_NOTICE;
    case 'needs_wall_or_floor':
      return STATION_WALL_OR_FLOOR_NOTICE;
    case 'needs_ceiling_or_wall':
      return STATION_CEILING_OR_WALL_NOTICE;
    case 'needs_solid_ground':
      return STATION_SOLID_GROUND_NOTICE;
    default:
      return STATION_BLOCKED_NOTICE;
  }
}

function hasFloorSupport(
  world: WorldFootprintView,
  anchorX: number,
  anchorY: number,
  width: number,
  getBlockDef: BlockDefLookup,
  ignoredTile?: { readonly x: number; readonly y: number }
): boolean {
  const supportY = anchorY + 1;
  if (supportY < 0 || supportY >= world.height) {
    return false;
  }
  for (let sx = anchorX; sx < anchorX + width; sx += 1) {
    if (ignoredTile && sx === ignoredTile.x && supportY === ignoredTile.y) {
      return false;
    }
    if (!isValidStationSupportBlock(getBlockDef(readFgBlock(world, sx, supportY)))) {
      return false;
    }
  }
  return true;
}

function hasCeilingSupport(
  world: WorldFootprintView,
  anchorX: number,
  topY: number,
  width: number,
  getBlockDef: BlockDefLookup,
  ignoredTile?: { readonly x: number; readonly y: number }
): boolean {
  const ceilingY = topY - 1;
  if (ceilingY < 0 || ceilingY >= world.height) {
    return false;
  }
  for (let sx = anchorX; sx < anchorX + width; sx += 1) {
    if (ignoredTile && sx === ignoredTile.x && ceilingY === ignoredTile.y) {
      return false;
    }
    if (!isValidCeilingSupportBlock(getBlockDef(readFgBlock(world, sx, ceilingY)))) {
      return false;
    }
  }
  return true;
}

function hasWallSupport(
  world: WorldFootprintView,
  anchorX: number,
  topY: number,
  anchorY: number,
  width: number,
  checkTopRowOnly: boolean,
  ignoredWallTile?: { readonly x: number; readonly y: number }
): boolean {
  const endY = checkTopRowOnly ? topY : anchorY;
  for (let wy = topY; wy <= endY; wy += 1) {
    for (let wx = anchorX; wx < anchorX + width; wx += 1) {
      if (ignoredWallTile && wx === ignoredWallTile.x && wy === ignoredWallTile.y) {
        return false;
      }
      if (readBgWall(world, wx, wy) === 0) {
        return false;
      }
    }
  }
  return true;
}

export function evaluateSupportRule(
  world: WorldFootprintView,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  placementSupport: BlockPlacementSupport,
  getBlockDef: BlockDefLookup,
  ignoredFgTile?: { readonly x: number; readonly y: number },
  ignoredWallTile?: { readonly x: number; readonly y: number }
): MultiTilePlacementFailureReason {
  const topY = anchorY - height + 1;
  switch (placementSupport) {
    case 'ceiling':
      return hasCeilingSupport(world, anchorX, topY, width, getBlockDef, ignoredFgTile)
        ? 'ok'
        : 'needs_ceiling';
    case 'wall_or_floor': {
      const floorOk = hasFloorSupport(world, anchorX, anchorY, width, getBlockDef, ignoredFgTile);
      const wallOk = hasWallSupport(world, anchorX, topY, anchorY, width, false, ignoredWallTile);
      return floorOk || wallOk ? 'ok' : 'needs_wall_or_floor';
    }
    case 'ceiling_or_wall': {
      const ceilingOk = hasCeilingSupport(world, anchorX, topY, width, getBlockDef, ignoredFgTile);
      const wallOk = hasWallSupport(world, anchorX, topY, anchorY, width, true, ignoredWallTile);
      return ceilingOk || wallOk ? 'ok' : 'needs_ceiling_or_wall';
    }
    case 'floor':
    default:
      return hasFloorSupport(world, anchorX, anchorY, width, getBlockDef, ignoredFgTile)
        ? 'ok'
        : 'needs_solid_ground';
  }
}

/**
 * Resolves any tile (tx, ty) covered by a multi-tile station back to its bottom-left anchor tile.
 * Scans only the bounded neighborhood (tx - 2 .. tx, ty .. ty + 1) since max footprint is 3x2.
 */
export function findMultiTileAnchorAt(
  world: WorldFootprintView,
  tx: number,
  ty: number,
  getBlockDef: BlockDefLookup
): MultiTileAnchorMatch | null {
  if (tx < 0 || tx >= world.width || ty < 0 || ty >= world.height) {
    return null;
  }

  const minAx = Math.max(0, tx - (MAX_STATION_FOOTPRINT_WIDTH - 1));
  const maxAx = Math.min(world.width - 1, tx);
  const minAy = Math.max(0, ty);
  const maxAy = Math.min(world.height - 1, ty + (MAX_STATION_FOOTPRINT_HEIGHT - 1));

  for (let ay = minAy; ay <= maxAy; ay += 1) {
    for (let ax = maxAx; ax >= minAx; ax -= 1) {
      const blockId = readFgBlock(world, ax, ay);
      if (blockId === BLOCK_ID.AIR) {
        continue;
      }
      const def = getBlockDef(blockId);
      const fp = getBlockFootprint(def);
      if (fp.width <= 1 && fp.height <= 1) {
        continue;
      }
      if (isTileWithinStationFootprint(tx, ty, ax, ay, fp.width, fp.height)) {
        return {
          anchorX: ax,
          anchorY: ay,
          blockId,
          width: fp.width,
          height: fp.height,
        };
      }
    }
  }

  return null;
}

/**
 * Validates placing a width x height block anchored at bottom-left tile (anchorX, anchorY)
 * under the specified placementSupport rule ('floor' | 'ceiling' | 'wall_or_floor' | 'ceiling_or_wall').
 */
export function canPlaceMultiTileBlock(
  world: WorldFootprintView,
  anchorX: number,
  anchorY: number,
  width: number,
  height: number,
  getBlockDef: BlockDefLookup,
  placementSupport: BlockPlacementSupport = 'floor'
): MultiTilePlacementCheck {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  const topY = anchorY - safeH + 1;

  if (
    anchorX < 0 ||
    anchorX + safeW > world.width ||
    topY < 0 ||
    anchorY >= world.height ||
    (placementSupport === 'floor' && anchorY + 1 >= world.height) ||
    (placementSupport === 'ceiling' && topY - 1 < 0)
  ) {
    return { ok: false, reason: 'out_of_bounds', floraTilesToClear: [] };
  }

  // 1. Placement support rule check
  const supportCheck = evaluateSupportRule(
    world,
    anchorX,
    anchorY,
    safeW,
    safeH,
    placementSupport,
    getBlockDef
  );
  if (supportCheck !== 'ok') {
    return { ok: false, reason: supportCheck, floraTilesToClear: [] };
  }

  // 2. Clearance, station overlap, and replaceable flora scan inside the footprint
  const floraTilesToClear: TileCoord[] = [];
  for (let fy = topY; fy <= anchorY; fy += 1) {
    for (let fx = anchorX; fx < anchorX + safeW; fx += 1) {
      const existingStation = findMultiTileAnchorAt(world, fx, fy, getBlockDef);
      if (existingStation) {
        return { ok: false, reason: 'overlaps_station', floraTilesToClear: [] };
      }
      const existingId = readFgBlock(world, fx, fy);
      if (existingId === BLOCK_ID.AIR) {
        continue;
      }
      if (isReplaceableFloraBlock(existingId)) {
        floraTilesToClear.push({ x: fx, y: fy });
        continue;
      }
      return { ok: false, reason: 'blocked_space', floraTilesToClear: [] };
    }
  }

  return {
    ok: true,
    reason: 'ok',
    floraTilesToClear,
  };
}

/**
 * Finds all multi-tile stations/decor AND 1x1 placementSupport blocks (e.g. turrets)
 * directly supported by (minedX, minedY) whose support becomes invalid when (minedX, minedY) is mined.
 */
export function findUnsupportedMultiTileStations(
  world: WorldFootprintView,
  minedX: number,
  minedY: number,
  getBlockDef: BlockDefLookup
): readonly MultiTileAnchorMatch[] {
  if (minedX < 0 || minedX >= world.width || minedY < 0 || minedY >= world.height) {
    return [];
  }

  const unsupported: MultiTileAnchorMatch[] = [];
  const seenAnchors = new Set<string>();
  const ignoredFg = { x: minedX, y: minedY };

  // A) Floor-supported blocks sitting above (minedX, minedY) -> anchorY = minedY - 1
  const aboveAnchorY = minedY - 1;
  if (aboveAnchorY >= 0 && aboveAnchorY < world.height) {
    const minAx = Math.max(0, minedX - (MAX_STATION_FOOTPRINT_WIDTH - 1));
    const maxAx = Math.min(world.width - 1, minedX);

    for (let ax = minAx; ax <= maxAx; ax += 1) {
      const blockId = readFgBlock(world, ax, aboveAnchorY);
      if (blockId === BLOCK_ID.AIR) {
        continue;
      }
      const def = getBlockDef(blockId);
      if (!def) {
        continue;
      }
      const fp = getBlockFootprint(def);
      const isMulti = fp.width > 1 || fp.height > 1;
      const hasExplicitSupport = def.placementSupport !== undefined;
      if (!isMulti && !hasExplicitSupport) {
        continue;
      }
      if (minedX < ax || minedX >= ax + fp.width) {
        continue;
      }
      const supportMode: BlockPlacementSupport = def.placementSupport ?? 'floor';
      if (supportMode !== 'floor' && supportMode !== 'wall_or_floor') {
        continue;
      }

      const check = evaluateSupportRule(
        world,
        ax,
        aboveAnchorY,
        fp.width,
        fp.height,
        supportMode,
        getBlockDef,
        ignoredFg
      );
      if (check !== 'ok') {
        const key = `${ax},${aboveAnchorY}`;
        if (!seenAnchors.has(key)) {
          seenAnchors.add(key);
          unsupported.push({
            anchorX: ax,
            anchorY: aboveAnchorY,
            blockId,
            width: fp.width,
            height: fp.height,
          });
        }
      }
    }
  }

  // B) Ceiling-supported blocks hanging directly below (minedX, minedY) -> topY = minedY + 1
  const minBelowAnchorY = minedY + 1;
  const maxBelowAnchorY = Math.min(world.height - 1, minedY + MAX_STATION_FOOTPRINT_HEIGHT);
  const minAx = Math.max(0, minedX - (MAX_STATION_FOOTPRINT_WIDTH - 1));
  const maxAx = Math.min(world.width - 1, minedX);

  for (let ay = minBelowAnchorY; ay <= maxBelowAnchorY; ay += 1) {
    for (let ax = minAx; ax <= maxAx; ax += 1) {
      const blockId = readFgBlock(world, ax, ay);
      if (blockId === BLOCK_ID.AIR) {
        continue;
      }
      const def = getBlockDef(blockId);
      if (!def) {
        continue;
      }
      const supportMode = def.placementSupport;
      if (supportMode !== 'ceiling' && supportMode !== 'ceiling_or_wall') {
        continue;
      }
      const fp = getBlockFootprint(def);
      const topY = ay - fp.height + 1;
      if (topY !== minedY + 1 || minedX < ax || minedX >= ax + fp.width) {
        continue;
      }
      const check = evaluateSupportRule(
        world,
        ax,
        ay,
        fp.width,
        fp.height,
        supportMode,
        getBlockDef,
        ignoredFg
      );
      if (check !== 'ok') {
        const key = `${ax},${ay}`;
        if (!seenAnchors.has(key)) {
          seenAnchors.add(key);
          unsupported.push({
            anchorX: ax,
            anchorY: ay,
            blockId,
            width: fp.width,
            height: fp.height,
          });
        }
      }
    }
  }

  return unsupported;
}

/**
 * Finds wall-mounted multi-tile blocks (weapon_rack, victory_banner) that lose their only support
 * when background wall tile (wallX, wallY) is broken.
 */
export function findUnsupportedBlocksOnWallBreak(
  world: WorldFootprintView,
  wallX: number,
  wallY: number,
  getBlockDef: BlockDefLookup
): readonly MultiTileAnchorMatch[] {
  const match = findMultiTileAnchorAt(world, wallX, wallY, getBlockDef);
  if (!match) {
    return [];
  }
  const def = getBlockDef(match.blockId);
  if (!def || (def.placementSupport !== 'wall_or_floor' && def.placementSupport !== 'ceiling_or_wall')) {
    return [];
  }
  const check = evaluateSupportRule(
    world,
    match.anchorX,
    match.anchorY,
    match.width,
    match.height,
    def.placementSupport,
    getBlockDef,
    undefined,
    { x: wallX, y: wallY }
  );
  return check === 'ok' ? [] : [match];
}
