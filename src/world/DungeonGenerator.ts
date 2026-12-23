import { BLOCK_ID, isBlockSolid, WALL_ID } from '../data/BlockRegistry';
import { getBiomeById } from '../data/ElementRegistry';
import type {
  BaseBiomeId,
  BaseElementId,
  BiomeDungeonMeta,
  BiomeId,
  DungeonAmbushZoneData,
  DungeonChestPlacement,
  DungeonElementSealPlacement,
  DungeonGuardianSpawn,
  DungeonKind,
  DungeonPuzzleDefinition,
  DungeonPuzzleMode,
  DungeonPuzzleRuneCoord,
  DungeonRoomData,
  DungeonRoomEnemySpawn,
  DungeonRoomType,
  DungeonSecretChestPlacement,
  DungeonSecretSwitchPlacement,
  DungeonStructureData,
  DungeonTrapPlacement,
  TeleportTargetKey,
  TileCoord,
  WorldLayer,
  WorldPlayableBounds,
} from '../data/types';
import { generateShuffledRuneOrder, getRuneSealTheme } from '../systems/dungeonLogic';
import {
  BIOME_DUNGEON_DEFINITIONS,
  generateBiomeDungeonRoomGraph,
  type BiomeDungeonDefinition,
  type BiomeDungeonRoomGraph,
} from './biomeDungeonLogic';
import { PRNG } from './PRNG';
import type { WorldData } from './WorldData';

export const CURRENT_DUNGEON_VERSION: 1 | 2 | 3 | 4 | 5 = 5;

export interface DungeonGenerationResult {
  readonly structures: readonly DungeonStructureData[];
  readonly biomeDungeons?: readonly BiomeDungeonMeta[];
  readonly carvedBlocksCount: number;
  readonly dungeonVersion: 1 | 2 | 3 | 4 | 5;
  readonly wiredTiles: readonly string[];
}

interface DungeonBlueprint {
  readonly id: string;
  readonly kind: DungeonKind;
  readonly name: string;
  readonly biomeId: BaseBiomeId;
  readonly preferredLayer: WorldLayer;
  readonly dominantElement: BaseElementId | 'ancient';
  readonly colorHex: string;
  readonly roomTypes: readonly DungeonRoomType[];
  readonly puzzleMode: DungeonPuzzleMode;
  readonly guardianEnemyId: string;
  readonly guardianName: string;
  readonly fallbackXFraction: number;
}

const CRYPT_ROOMS: readonly DungeonRoomType[] = Object.freeze([
  'entrance',
  'combat',
  'trap',
  'puzzle',
  'treasure',
]);
const TEMPLE_ROOMS: readonly DungeonRoomType[] = Object.freeze([
  'entrance',
  'trap',
  'puzzle',
  'treasure',
]);

const DUNGEON_BLUEPRINTS: readonly DungeonBlueprint[] = Object.freeze([
  Object.freeze({
    id: 'dungeon_ancient_crypt',
    kind: 'ancient_crypt',
    name: 'Kadim Mahzen',
    biomeId: 'starter_forest',
    preferredLayer: 'underground',
    dominantElement: 'ancient',
    colorHex: '#c084fc',
    roomTypes: CRYPT_ROOMS,
    puzzleMode: 'sequence',
    guardianEnemyId: 'dark_skeleton',
    guardianName: 'Kadim Mahzen Muhafızı',
    fallbackXFraction: 0.56,
  }),
  Object.freeze({
    id: 'dungeon_fire_temple',
    kind: 'fire_temple',
    name: 'Ateş Tapınağı',
    biomeId: 'fire_volcanic',
    preferredLayer: 'deep_caverns',
    dominantElement: 'fire',
    colorHex: '#f97316',
    roomTypes: TEMPLE_ROOMS,
    puzzleMode: 'sequence',
    guardianEnemyId: 'magma_golem',
    guardianName: 'Ateş Tapınağı Muhafızı',
    fallbackXFraction: 0.18,
  }),
  Object.freeze({
    id: 'dungeon_water_temple',
    kind: 'water_temple',
    name: 'Su Tapınağı',
    biomeId: 'water_coast',
    preferredLayer: 'underground',
    dominantElement: 'water',
    colorHex: '#38bdf8',
    roomTypes: TEMPLE_ROOMS,
    puzzleMode: 'activate_all',
    guardianEnemyId: 'water_elemental',
    guardianName: 'Su Tapınağı Muhafızı',
    fallbackXFraction: 0.35,
  }),
  Object.freeze({
    id: 'dungeon_earth_temple',
    kind: 'earth_temple',
    name: 'Toprak Tapınağı',
    biomeId: 'earth_highlands',
    preferredLayer: 'deep_caverns',
    dominantElement: 'earth',
    colorHex: '#84cc16',
    roomTypes: TEMPLE_ROOMS,
    puzzleMode: 'activate_all',
    guardianEnemyId: 'rock_golem',
    guardianName: 'Toprak Tapınağı Muhafızı',
    fallbackXFraction: 0.72,
  }),
  Object.freeze({
    id: 'dungeon_air_temple',
    kind: 'air_temple',
    name: 'Hava Tapınağı',
    biomeId: 'air_sky',
    preferredLayer: 'sky',
    dominantElement: 'air',
    colorHex: '#bae6fd',
    roomTypes: TEMPLE_ROOMS,
    puzzleMode: 'activate_all',
    guardianEnemyId: 'storm_creature',
    guardianName: 'Hava Tapınağı Muhafızı',
    fallbackXFraction: 0.84,
  }),
]);

const ROOM_INNER_WIDTH = 10;
const ROOM_INNER_HEIGHT = 6;
const SHELL_THICKNESS = 2;
const DIVIDER_THICKNESS = 1;
const MIN_SPAWN_CLEARANCE_TILES = 42;
const MIN_STRUCTURE_PADDING_TILES = 6;

const ROMAN_RUNES = ['I', 'II', 'III'] as const;

export function makeDungeonTileKey(x: number, y: number): string {
  return `${x},${y}`;
}

interface PlacedRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function rectsOverlapWithPadding(a: PlacedRect, b: PlacedRect, pad: number): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    b.x + b.width + pad <= a.x ||
    a.y + a.height + pad <= b.y ||
    b.y + b.height + pad <= a.y
  );
}

function findBiomeXRange(
  world: WorldData,
  biomeId: BiomeId,
  sampleY: number,
  fallbackFraction: number
): { readonly minX: number; readonly maxX: number; readonly centerX: number } {
  const numericId = getBiomeById(biomeId).numericId;
  const clampedY = Math.max(0, Math.min(world.height - 1, Math.floor(sampleY)));
  let minX = -1;
  let maxX = -1;

  for (let x = 12; x < world.width - 12; x += 1) {
    if (world.getBiomeId(x, clampedY) === numericId) {
      if (minX === -1) {
        minX = x;
      }
      maxX = x;
    }
  }

  if (minX !== -1 && maxX - minX >= 40) {
    return { minX, maxX, centerX: Math.floor((minX + maxX) / 2) };
  }

  const centerX = Math.floor(world.width * fallbackFraction);
  return {
    minX: Math.max(12, centerX - 60),
    maxX: Math.min(world.width - 12, centerX + 60),
    centerX,
  };
}

function resolveLayerYBounds(
  world: WorldData,
  layer: WorldLayer,
  totalHeight: number
): { readonly minY: number; readonly maxY: number; readonly preferredY: number } {
  const bands = world.getLayerBounds();
  const band = bands[layer];
  const safeTop = Math.max(6, band.startY + 4);
  const safeBottom = Math.min(world.height - totalHeight - 10, band.endY - totalHeight - 4);
  const minY = Math.min(safeTop, safeBottom);
  const maxY = Math.max(safeTop, safeBottom);
  const preferredY = Math.floor((minY + maxY) / 2);
  return { minY, maxY, preferredY };
}

function distanceToRect(px: number, py: number, rect: PlacedRect): number {
  const cx = Math.max(rect.x, Math.min(px, rect.x + rect.width));
  const cy = Math.max(rect.y, Math.min(py, rect.y + rect.height));
  return Math.hypot(px - cx, py - cy);
}

function chooseDungeonOrigin(
  world: WorldData,
  blueprint: DungeonBlueprint,
  totalWidth: number,
  totalHeight: number,
  spawnTile: { readonly x: number; readonly y: number },
  placedRects: readonly PlacedRect[],
  rng: PRNG,
  teleportTargets?: Readonly<Record<TeleportTargetKey, { readonly x: number; readonly y: number }>>,
  playableBounds?: WorldPlayableBounds
): { readonly x: number; readonly y: number } {
  const yInfo = resolveLayerYBounds(world, blueprint.preferredLayer, totalHeight);
  const surfaceSampleY = world.getLayerBounds().surface.startY + 6;
  const biomeRange = findBiomeXRange(
    world,
    blueprint.biomeId,
    blueprint.preferredLayer === 'sky' ? yInfo.preferredY : surfaceSampleY,
    blueprint.fallbackXFraction
  );

  // Anchor near biome target if available
  let anchorCenterX = biomeRange.centerX;
  const target = teleportTargets?.[blueprint.biomeId];
  if (target && blueprint.kind !== 'ancient_crypt') {
    anchorCenterX = target.x;
  } else if (blueprint.kind === 'ancient_crypt') {
    // Offset slightly from spawn X so it feels like a genuine discovery underground
    const offsetSign = rng.nextFloat() < 0.5 ? 1 : -1;
    anchorCenterX = spawnTile.x + offsetSign * rng.nextInt(32, 54);
  }

  const minBoundX = playableBounds ? playableBounds.innerMinX + 10 : 10;
  const maxBoundX = playableBounds
    ? playableBounds.innerMaxX - totalWidth - 10
    : world.width - totalWidth - 10;
  const clampX = (rawX: number): number =>
    Math.max(minBoundX, Math.min(maxBoundX, Math.floor(rawX)));
  const clampY = (rawY: number): number =>
    Math.max(6, Math.min(world.height - totalHeight - 10, Math.floor(rawY)));

  // Try deterministic candidates around anchor first
  const ySpan = Math.max(0, yInfo.maxY - yInfo.minY);
  for (let attempt = 0; attempt < 48; attempt += 1) {
    const jitterX = attempt === 0 ? 0 : rng.nextInt(-42, 42) + (attempt > 16 ? (attempt - 16) * 14 : 0);
    const jitterY = attempt === 0 ? 0 : ySpan > 0 ? rng.nextInt(-Math.min(12, ySpan), Math.min(12, ySpan)) : 0;
    const candX = clampX(anchorCenterX - Math.floor(totalWidth / 2) + jitterX);
    const candY = clampY(yInfo.preferredY + jitterY);
    const candRect: PlacedRect = { x: candX, y: candY, width: totalWidth, height: totalHeight };

    const farFromSpawn = distanceToRect(spawnTile.x, spawnTile.y, candRect) >= MIN_SPAWN_CLEARANCE_TILES;
    const overlapsExisting = placedRects.some((r) =>
      rectsOverlapWithPadding(candRect, r, MIN_STRUCTURE_PADDING_TILES)
    );

    if (farFromSpawn && !overlapsExisting) {
      return { x: candX, y: candY };
    }
  }

  // Deterministic grid scan fallback guaranteed to find a valid non-overlapping slot
  for (let scanX = 14; scanX < world.width - totalWidth - 14; scanX += 24) {
    const candY = clampY(yInfo.preferredY);
    const candRect: PlacedRect = { x: scanX, y: candY, width: totalWidth, height: totalHeight };
    const farFromSpawn = distanceToRect(spawnTile.x, spawnTile.y, candRect) >= MIN_SPAWN_CLEARANCE_TILES;
    const overlapsExisting = placedRects.some((r) =>
      rectsOverlapWithPadding(candRect, r, MIN_STRUCTURE_PADDING_TILES)
    );
    if (farFromSpawn && !overlapsExisting) {
      return { x: scanX, y: candY };
    }
  }

  return {
    x: clampX(anchorCenterX - Math.floor(totalWidth / 2)),
    y: clampY(yInfo.preferredY),
  };
}

function carveSingleDungeon(
  world: WorldData,
  blueprint: DungeonBlueprint,
  originX: number,
  originY: number
): { readonly structure: DungeonStructureData; readonly carvedCount: number } {
  const roomCount = blueprint.roomTypes.length;
  // Rooms after the trap room step up by 2 tiles so the divider between trap & puzzle
  // naturally forms a chest-height wall mount for a horizontal Dart Trap without blocking movement.
  const trapRoomIndex = blueprint.roomTypes.indexOf('trap');
  const stepUpTiles = 2;

  const totalWidth =
    SHELL_THICKNESS * 2 +
    roomCount * ROOM_INNER_WIDTH +
    (roomCount - 1) * DIVIDER_THICKNESS;
  const totalHeight = SHELL_THICKNESS * 2 + ROOM_INNER_HEIGHT + stepUpTiles;

  let carvedCount = 0;
  const setTile = (x: number, y: number, fg: number, bg: number): void => {
    if (!world.inBounds(x, y)) {
      return;
    }
    world.setFg(x, y, fg);
    world.setBg(x, y, bg);
    carvedCount += 1;
  };

  // 1. Build solid outer shell & dungeon backdrop
  for (let dy = 0; dy < totalHeight; dy += 1) {
    for (let dx = 0; dx < totalWidth; dx += 1) {
      setTile(originX + dx, originY + dy, BLOCK_ID.DUNGEON_BRICK, WALL_ID.DUNGEON_WALL);
    }
  }

  // 2. Compute and carve individual rooms
  const rooms: DungeonRoomData[] = [];
  for (let i = 0; i < roomCount; i += 1) {
    const type = blueprint.roomTypes[i];
    const rx = originX + SHELL_THICKNESS + i * (ROOM_INNER_WIDTH + DIVIDER_THICKNESS);
    // Rooms up to and including trapRoom sit at lower floor; rooms after trapRoom step up by 2 tiles
    const isElevated = trapRoomIndex !== -1 && i > trapRoomIndex;
    const ry = originY + SHELL_THICKNESS + (isElevated ? 0 : stepUpTiles);
    const rw = ROOM_INNER_WIDTH;
    const rh = ROOM_INNER_HEIGHT;

    for (let y = ry; y < ry + rh; y += 1) {
      for (let x = rx; x < rx + rw; x += 1) {
        setTile(x, y, BLOCK_ID.AIR, WALL_ID.DUNGEON_WALL);
      }
    }

    // Place atmospheric luminous temple pillars at room flanks (non-solid, emits light 9)
    const floorY = ry + rh - 1;
    setTile(rx + 1, floorY, BLOCK_ID.TEMPLE_PILLAR, WALL_ID.DUNGEON_WALL);
    setTile(rx + 1, floorY - 1, BLOCK_ID.TEMPLE_PILLAR, WALL_ID.DUNGEON_WALL);
    setTile(rx + rw - 2, floorY, BLOCK_ID.TEMPLE_PILLAR, WALL_ID.DUNGEON_WALL);
    setTile(rx + rw - 2, floorY - 1, BLOCK_ID.TEMPLE_PILLAR, WALL_ID.DUNGEON_WALL);

    rooms.push({
      id: `${blueprint.id}_room_${i}_${type}`,
      type,
      x: rx,
      y: ry,
      width: rw,
      height: rh,
      centerX: rx + Math.floor(rw / 2),
      centerY: floorY,
    });
  }

  // 3. Carve connected doorways (>= 3 tiles tall) between consecutive rooms
  for (let i = 0; i < rooms.length - 1; i += 1) {
    const leftRoom = rooms[i];
    const rightRoom = rooms[i + 1];
    const dividerX = leftRoom.x + leftRoom.width;
    const higherFloorY = Math.min(leftRoom.y + leftRoom.height - 1, rightRoom.y + rightRoom.height - 1);
    // Clear 3-tile-tall doorway aligned with the higher floor so player walks or hops effortlessly
    for (let y = higherFloorY - 2; y <= higherFloorY; y += 1) {
      setTile(dividerX, y, BLOCK_ID.AIR, WALL_ID.DUNGEON_WALL);
    }
  }

  // 4. Populate Traps, Puzzle Runes, Locked Dungeon Chest, and Guardian
  const traps: DungeonTrapPlacement[] = [];
  const addTrap = (type: DungeonTrapPlacement['type'], tileX: number, tileY: number, direction: -1 | 1): void => {
    const blockId =
      type === 'spike'
        ? BLOCK_ID.SPIKE_TRAP
        : type === 'dart'
          ? BLOCK_ID.DART_TRAP
          : BLOCK_ID.FLAME_TRAP;
    setTile(tileX, tileY, blockId, WALL_ID.DUNGEON_WALL);
    traps.push({
      key: makeDungeonTileKey(tileX, tileY),
      type,
      tileX,
      tileY,
      direction,
      dungeonId: blueprint.id,
    });
  };

  const entranceRoom = rooms[0];
  const trapRoom = rooms.find((r) => r.type === 'trap') ?? rooms[1];
  const puzzleRoom = rooms.find((r) => r.type === 'puzzle') ?? rooms[Math.max(1, rooms.length - 2)];
  const treasureRoom = rooms.find((r) => r.type === 'treasure') ?? rooms[rooms.length - 1];
  const combatRoom = rooms.find((r) => r.type === 'combat') ?? trapRoom;

  // Trap room hazards (all 3 trap types across dungeons, every dungeon has at least spike + dart/flame)
  const trapFloorY = trapRoom.y + trapRoom.height - 1;
  // Spike traps on floor
  addTrap('spike', trapRoom.x + 3, trapFloorY, 1);
  addTrap('spike', trapRoom.x + 6, trapFloorY, 1);

  // Dart trap embedded into the 2-tile step divider on the right of the trap room (facing left at player height!)
  const trapDividerX = trapRoom.x + trapRoom.width;
  addTrap('dart', trapDividerX, trapFloorY - 1, -1);

  // Flame trap embedded flush in the floor brick beneath the center of the trap room (fires upward!)
  if (
    blueprint.kind === 'ancient_crypt' ||
    blueprint.kind === 'fire_temple' ||
    blueprint.kind === 'air_temple'
  ) {
    addTrap('flame', trapRoom.x + 5, trapFloorY + 1, 1);
  } else {
    // Water & Earth temples also include a flame trap near puzzle entrance or second spike
    addTrap('flame', trapRoom.x + 4, trapFloorY + 1, 1);
  }

  // Puzzle room: 3 interactive Puzzle Runes spaced cleanly along the floor
  const puzzleFloorY = puzzleRoom.y + puzzleRoom.height - 1;
  const runeOffsets = [2, 5, 8] as const;
  const runes: DungeonPuzzleRuneCoord[] = [];
  for (let i = 0; i < runeOffsets.length; i += 1) {
    const rx = puzzleRoom.x + runeOffsets[i];
    const ry = puzzleFloorY;
    setTile(rx, ry, BLOCK_ID.PUZZLE_RUNE, WALL_ID.DUNGEON_WALL);
    runes.push({
      index: i,
      label: ROMAN_RUNES[i],
      tileX: rx,
      tileY: ry,
    });
  }

  // Treasure room: Locked Dungeon Chest centered on floor
  const treasureFloorY = treasureRoom.y + treasureRoom.height - 1;
  const chestX = treasureRoom.centerX;
  const chestY = treasureFloorY;
  setTile(chestX, chestY, BLOCK_ID.DUNGEON_CHEST, WALL_ID.DUNGEON_WALL);

  const chestKey = makeDungeonTileKey(chestX, chestY);
  const puzzleId = `${blueprint.id}_puzzle`;

  const puzzle: DungeonPuzzleDefinition = {
    id: puzzleId,
    dungeonId: blueprint.id,
    mode: blueprint.puzzleMode,
    element: blueprint.dominantElement,
    runes,
    targetChestKey: chestKey,
  };

  const chest: DungeonChestPlacement = {
    key: chestKey,
    dungeonId: blueprint.id,
    kind: blueprint.kind,
    tileX: chestX,
    tileY: chestY,
    puzzleId,
  };

  // Guardian spawn in combat room (ancient_crypt) or treasure ante-chamber (temples)
  const guardianRoom = blueprint.kind === 'ancient_crypt' ? combatRoom : puzzleRoom;
  const guardianFloorY = guardianRoom.y + guardianRoom.height - 1;
  const guardian: DungeonGuardianSpawn = {
    id: `${blueprint.id}_guardian`,
    dungeonId: blueprint.id,
    enemyId: blueprint.guardianEnemyId,
    displayName: blueprint.guardianName,
    tileX: guardianRoom.centerX,
    tileY: guardianFloorY - 1,
  };

  const entranceSpawnTile = {
    x: entranceRoom.centerX,
    y: entranceRoom.y + entranceRoom.height - 1,
  };

  const structure: DungeonStructureData = {
    id: blueprint.id,
    kind: blueprint.kind,
    name: blueprint.name,
    biomeId: blueprint.biomeId,
    layer: world.getLayerAtY(entranceSpawnTile.y),
    dominantElement: blueprint.dominantElement,
    colorHex: blueprint.colorHex,
    dungeonVersion: 1,
    bounds: {
      x: originX,
      y: originY,
      width: totalWidth,
      height: totalHeight,
    },
    entranceSpawnTile,
    rooms,
    traps,
    puzzle,
    chest,
    guardian,
  };

  return { structure, carvedCount };
}

const V2_DUNGEON_WIDTH = 56;
const V2_DUNGEON_HEIGHT = 24;

function getV2AmbushWaves(kind: DungeonKind): {
  readonly wave1: readonly string[];
  readonly wave2: readonly string[];
} {
  switch (kind) {
    case 'fire_temple':
      return {
        wave1: ['fire_slime', 'fire_slime', 'cave_spider'],
        wave2: ['magma_golem', 'fire_slime', 'magma_golem'],
      };
    case 'water_temple':
      return {
        wave1: ['water_elemental', 'cave_spider', 'water_elemental'],
        wave2: ['water_elemental', 'dark_skeleton', 'water_elemental'],
      };
    case 'earth_temple':
      return {
        wave1: ['rock_golem', 'cave_spider', 'goblin'],
        wave2: ['rock_golem', 'rock_golem', 'dark_skeleton'],
      };
    case 'air_temple':
      return {
        wave1: ['wind_fairy', 'night_bat', 'wind_fairy'],
        wave2: ['storm_creature', 'wind_fairy', 'storm_creature'],
      };
    case 'ancient_crypt':
    default:
      return {
        wave1: ['dark_skeleton', 'cave_spider', 'goblin'],
        wave2: ['dark_skeleton', 'shadow_wolf', 'dark_skeleton'],
      };
  }
}

function getV2SealElement(blueprint: DungeonBlueprint): BaseElementId {
  if (blueprint.dominantElement === 'ancient') {
    return 'fire';
  }
  return blueprint.dominantElement;
}

function addWireSegment(
  wireSet: Set<string>,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  let x = x0;
  let y = y0;
  wireSet.add(`${x},${y}`);
  while (x !== x1) {
    x += x < x1 ? 1 : -1;
    wireSet.add(`${x},${y}`);
  }
  while (y !== y1) {
    y += y < y1 ? 1 : -1;
    wireSet.add(`${x},${y}`);
  }
}

/**
 * v2.1.0 Multi-Floor Puzzle & Ambush Dungeon Complex (56w x 24h, 3 Floors / 5 Rooms):
 * - Floor 1 (Top): Entrance & Trap Corridor (Dungeon Spikes, Pressure Plate -> Dart/Flame Traps, Secret Switch #1)
 * - Floor 2 (Mid): Vertical Shaft & Platform Hall + Secret Treasure Alcove behind Cracked Dungeon Bricks (Bonus Chest + Secret Switch #2)
 * - Floor 3 (Bot): Puzzle Passage (3 Runes, Element Rune Seal, Mechanical Bridge chasm, Unbreakable Vault Gate, auto-wired circuits)
 *                  + Deep Ambush & Guardian Chamber (2-wave ambush lock + Treasure Chest)
 */
function carveSingleDungeonV2(
  world: WorldData,
  blueprint: DungeonBlueprint,
  originX: number,
  originY: number
): { readonly structure: DungeonStructureData; readonly carvedCount: number } {
  const totalWidth = V2_DUNGEON_WIDTH;
  const totalHeight = V2_DUNGEON_HEIGHT;
  let carvedCount = 0;

  const setTile = (tx: number, ty: number, fg: number, bg: number = WALL_ID.DUNGEON_WALL): void => {
    if (!world.inBounds(tx, ty)) {
      return;
    }
    world.setFg(tx, ty, fg);
    world.setBg(tx, ty, bg);
    carvedCount += 1;
  };

  // 1. Solid outer shell & interior dungeon walls
  for (let dy = 0; dy < totalHeight; dy += 1) {
    const wy = originY + dy;
    for (let dx = 0; dx < totalWidth; dx += 1) {
      const wx = originX + dx;
      const isBorder = dx === 0 || dx === totalWidth - 1 || dy === 0 || dy === totalHeight - 1;
      setTile(wx, wy, isBorder ? BLOCK_ID.DUNGEON_BRICK : BLOCK_ID.AIR, WALL_ID.DUNGEON_WALL);
    }
  }

  // Floor dividers:
  // Floor 1 inner: y = +1..+6, floor divider y = +7
  // Floor 2 inner: y = +8..+14, floor divider y = +15
  // Floor 3 inner: y = +16..+22, bottom shell y = +23
  const f1FloorY = originY + 7;
  const f2FloorY = originY + 15;
  const f3FloorY = originY + 23;

  for (let dx = 1; dx < totalWidth - 1; dx += 1) {
    setTile(originX + dx, f1FloorY, BLOCK_ID.DUNGEON_BRICK);
    setTile(originX + dx, f2FloorY, BLOCK_ID.DUNGEON_BRICK);
  }

  // Vertical dividers:
  // Floor 2 Secret Alcove wall at x = +16 (with 3-tile tall CRACKED_DUNGEON_BRICK door at y = +12..+14)
  for (let y = originY + 8; y <= originY + 14; y += 1) {
    const isCrackedDoor = y >= originY + 12;
    setTile(
      originX + 16,
      y,
      isCrackedDoor ? BLOCK_ID.CRACKED_DUNGEON_BRICK : BLOCK_ID.DUNGEON_BRICK
    );
  }

  // Floor 3 Ambush Chamber divider wall at x = +31 (with 3-tile tall UNBREAKABLE DUNGEON_VAULT_GATE_CLOSED at y = +20..+22)
  const vaultGateX = originX + 31;
  const vaultGates: TileCoord[] = [];
  for (let y = originY + 16; y <= originY + 22; y += 1) {
    if (y >= originY + 20) {
      setTile(vaultGateX, y, BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED);
      vaultGates.push({ x: vaultGateX, y });
    } else {
      setTile(vaultGateX, y, BLOCK_ID.DUNGEON_BRICK);
    }
  }

  // Vertical Shaft #1: Floor 1 -> Floor 2 at x = +39..+43 through f1FloorY
  for (let sx = originX + 39; sx <= originX + 43; sx += 1) {
    setTile(sx, f1FloorY, BLOCK_ID.WOODEN_PLATFORM);
  }
  for (let sy = originY + 6; sy <= originY + 14; sy += 1) {
    if (sy !== f1FloorY) {
      setTile(originX + 41, sy, BLOCK_ID.CLIMBING_ROPE);
    }
  }

  // Vertical Shaft #2: Floor 2 -> Floor 3 at x = +48..+52 through f2FloorY
  for (let sx = originX + 48; sx <= originX + 52; sx += 1) {
    setTile(sx, f2FloorY, BLOCK_ID.WOODEN_PLATFORM);
  }
  for (let sy = originY + 13; sy <= originY + 22; sy += 1) {
    if (sy !== f2FloorY) {
      setTile(originX + 50, sy, BLOCK_ID.CLIMBING_ROPE);
    }
  }

  // Floor 2 stepped platforms for traversal
  for (let px = originX + 20; px <= originX + 25; px += 1) {
    setTile(px, originY + 12, BLOCK_ID.WOODEN_PLATFORM);
  }
  for (let px = originX + 30; px <= originX + 36; px += 1) {
    setTile(px, originY + 11, BLOCK_ID.WOODEN_PLATFORM);
  }

  // Lighting & Temple Pillars across all 3 floors
  const pillarPositions: ReadonlyArray<readonly [number, number]> = [
    [originX + 2, originY + 6],
    [originX + 36, originY + 6],
    [originX + 53, originY + 6],
    [originX + 2, originY + 14],
    [originX + 19, originY + 14],
    [originX + 53, originY + 14],
    [originX + 3, originY + 22],
    [originX + 9, originY + 22],
    [originX + 28, originY + 22],
    [originX + 53, originY + 22],
  ];
  for (const [px, py] of pillarPositions) {
    setTile(px, py, BLOCK_ID.TEMPLE_PILLAR);
  }

  const torchPositions: ReadonlyArray<readonly [number, number]> = [
    [originX + 6, originY + 3],
    [originX + 16, originY + 3],
    [originX + 31, originY + 3],
    [originX + 46, originY + 3],
    [originX + 7, originY + 11],
    [originX + 24, originY + 10],
    [originX + 38, originY + 10],
    [originX + 47, originY + 10],
    [originX + 6, originY + 19],
    [originX + 18, originY + 19],
    [originX + 26, originY + 19],
    [originX + 41, originY + 19],
  ];
  for (const [tx, ty] of torchPositions) {
    setTile(tx, ty, BLOCK_ID.TORCH);
  }

  const wireSet = new Set<string>();
  const traps: DungeonTrapPlacement[] = [];

  // Floor 1 Traps: Dungeon Spikes + Wired Pressure Plates -> Dart & Flame Traps
  const f1Spikes: ReadonlyArray<readonly [number, number]> = [
    [originX + 10, originY + 6],
    [originX + 11, originY + 6],
    [originX + 21, originY + 6],
    [originX + 22, originY + 6],
  ];
  for (const [sx, sy] of f1Spikes) {
    setTile(sx, sy, BLOCK_ID.DUNGEON_SPIKES);
  }
  // Classic spike_trap entry for backwards trap telemetry
  setTile(originX + 12, originY + 6, BLOCK_ID.SPIKE_TRAP);
  traps.push({
    key: makeDungeonTileKey(originX + 12, originY + 6),
    dungeonId: blueprint.id,
    type: 'spike',
    tileX: originX + 12,
    tileY: originY + 6,
    direction: 1,
  });

  // Pressure plate #1 -> Dart Trap (mounted on small pedestal)
  const plate1X = originX + 15;
  const plate1Y = originY + 6;
  const dartX = originX + 18;
  const dartY = originY + 5;
  setTile(plate1X, plate1Y, BLOCK_ID.PRESSURE_PLATE);
  setTile(dartX, dartY, BLOCK_ID.DART_TRAP);
  addWireSegment(wireSet, plate1X, plate1Y, dartX, dartY);
  traps.push({
    key: makeDungeonTileKey(dartX, dartY),
    dungeonId: blueprint.id,
    type: 'dart',
    tileX: dartX,
    tileY: dartY,
    direction: -1,
  });

  // Pressure plate #2 -> Flame Trap
  const plate2X = originX + 25;
  const plate2Y = originY + 6;
  const flameX = originX + 28;
  const flameY = originY + 5;
  setTile(plate2X, plate2Y, BLOCK_ID.PRESSURE_PLATE);
  setTile(flameX, flameY, BLOCK_ID.FLAME_TRAP);
  addWireSegment(wireSet, plate2X, plate2Y, flameX, flameY);
  traps.push({
    key: makeDungeonTileKey(flameX, flameY),
    dungeonId: blueprint.id,
    type: 'flame',
    tileX: flameX,
    tileY: flameY,
    direction: -1,
  });

  // Floor 2 Spikes hazard
  setTile(originX + 28, originY + 14, BLOCK_ID.DUNGEON_SPIKES);
  setTile(originX + 29, originY + 14, BLOCK_ID.DUNGEON_SPIKES);

  // Secret Switches (Switch #1 on Floor 1 far corridor, Switch #2 inside Floor 2 Secret Alcove behind Cracked Wall)
  const switch1X = originX + 33;
  const switch1Y = originY + 5;
  const switch2X = originX + 11;
  const switch2Y = originY + 13;
  setTile(switch1X, switch1Y, BLOCK_ID.WALL_LEVER_OFF);
  setTile(switch2X, switch2Y, BLOCK_ID.WALL_LEVER_OFF);

  const secretSwitches: DungeonSecretSwitchPlacement[] = [
    {
      key: makeDungeonTileKey(switch1X, switch1Y),
      dungeonId: blueprint.id,
      tileX: switch1X,
      tileY: switch1Y,
      index: 0,
    },
    {
      key: makeDungeonTileKey(switch2X, switch2Y),
      dungeonId: blueprint.id,
      tileX: switch2X,
      tileY: switch2Y,
      index: 1,
    },
  ];

  // Floor 2 Secret Treasure Alcove Bonus Chest
  const secretChestX = originX + 5;
  const secretChestY = originY + 14;
  setTile(secretChestX, secretChestY, BLOCK_ID.DUNGEON_CHEST);
  const secretChest: DungeonSecretChestPlacement = {
    key: makeDungeonTileKey(secretChestX, secretChestY),
    dungeonId: blueprint.id,
    tileX: secretChestX,
    tileY: secretChestY,
  };

  // Floor 3 Puzzle Passage: Mechanical Bridge over Spikes + Element Rune Seal + 3 Puzzle Runes
  const bridgeTiles: TileCoord[] = [];
  for (let bx = originX + 34; bx <= originX + 37; bx += 1) {
    setTile(bx, originY + 22, BLOCK_ID.DUNGEON_SPIKES);
    setTile(bx, originY + 21, BLOCK_ID.MECHANICAL_BRIDGE_OPEN);
    bridgeTiles.push({ x: bx, y: originY + 21 });
  }

  const sealX = originX + 39;
  const sealY = originY + 20;
  setTile(sealX, sealY, BLOCK_ID.ELEMENT_RUNE_SEAL);
  const elementSeal: DungeonElementSealPlacement = {
    key: makeDungeonTileKey(sealX, sealY),
    dungeonId: blueprint.id,
    element: getV2SealElement(blueprint),
    tileX: sealX,
    tileY: sealY,
  };

  // Auto-wire Element Rune Seal -> Mechanical Bridge -> Vault Gate
  addWireSegment(wireSet, sealX, sealY, originX + 37, originY + 21);
  addWireSegment(wireSet, originX + 37, originY + 21, originX + 34, originY + 21);
  addWireSegment(wireSet, originX + 34, originY + 21, vaultGateX, originY + 21);
  addWireSegment(wireSet, vaultGateX, originY + 20, vaultGateX, originY + 22);

  // Classic 3 Puzzle Runes on Floor 3 Puzzle Passage (keeps v1 rune quests & DevTools working seamlessly)
  const runeLabels = ['I', 'II', 'III'] as const;
  const runes: DungeonPuzzleRuneCoord[] = [];
  const runeBaseX = originX + 42;
  const runeY = originY + 22;
  for (let r = 0; r < 3; r += 1) {
    const rx = runeBaseX + r * 2;
    setTile(rx, runeY, BLOCK_ID.PUZZLE_RUNE);
    runes.push({
      index: r,
      label: runeLabels[r],
      tileX: rx,
      tileY: runeY,
    });
  }

  // Floor 3 Deep Ambush & Guardian Chamber (x = +1..+30, y = +16..+22)
  const mainChestX = originX + 5;
  const mainChestY = originY + 22;
  setTile(mainChestX, mainChestY, BLOCK_ID.DUNGEON_CHEST);

  const puzzleId = `${blueprint.id}_puzzle`;
  const puzzle: DungeonPuzzleDefinition = {
    id: puzzleId,
    dungeonId: blueprint.id,
    mode: blueprint.puzzleMode,
    element: blueprint.dominantElement,
    runes,
    targetChestKey: makeDungeonTileKey(mainChestX, mainChestY),
  };

  const chest: DungeonChestPlacement = {
    key: makeDungeonTileKey(mainChestX, mainChestY),
    dungeonId: blueprint.id,
    kind: blueprint.kind,
    tileX: mainChestX,
    tileY: mainChestY,
    puzzleId,
  };

  const guardian: DungeonGuardianSpawn = {
    id: `${blueprint.id}_guardian`,
    dungeonId: blueprint.id,
    enemyId: blueprint.guardianEnemyId,
    displayName: blueprint.guardianName,
    tileX: originX + 16,
    tileY: originY + 22,
  };

  const waves = getV2AmbushWaves(blueprint.kind);
  const ambushZone: DungeonAmbushZoneData = {
    dungeonId: blueprint.id,
    roomBounds: {
      x: originX + 1,
      y: originY + 16,
      width: 30,
      height: 7,
    },
    gateTiles: vaultGates,
    spawnTiles: [
      { x: originX + 11, y: originY + 21 },
      { x: originX + 18, y: originY + 21 },
      { x: originX + 24, y: originY + 21 },
    ],
    wave1EnemyIds: waves.wave1,
    wave2EnemyIds: waves.wave2,
  };

  const rooms: DungeonRoomData[] = [
    {
      id: `${blueprint.id}_room_0`,
      type: 'entrance',
      x: originX + 1,
      y: originY + 1,
      width: 36,
      height: 6,
      centerX: originX + 5,
      centerY: originY + 5,
    },
    {
      id: `${blueprint.id}_room_1`,
      type: 'trap',
      x: originX + 17,
      y: originY + 8,
      width: 38,
      height: 7,
      centerX: originX + 35,
      centerY: originY + 13,
    },
    {
      id: `${blueprint.id}_room_2`,
      type: 'treasure',
      x: originX + 1,
      y: originY + 8,
      width: 15,
      height: 7,
      centerX: originX + 8,
      centerY: originY + 13,
    },
    {
      id: `${blueprint.id}_room_3`,
      type: 'puzzle',
      x: originX + 32,
      y: originY + 16,
      width: 23,
      height: 7,
      centerX: originX + 43,
      centerY: originY + 21,
    },
    {
      id: `${blueprint.id}_room_4`,
      type: 'guardian',
      x: originX + 1,
      y: originY + 16,
      width: 30,
      height: 7,
      centerX: originX + 16,
      centerY: originY + 21,
    },
  ];

  // Ensure entrance tile & floor underneath are completely clear and solid
  const entranceSpawnTile = {
    x: originX + 4,
    y: originY + 6,
  };
  setTile(entranceSpawnTile.x, entranceSpawnTile.y, BLOCK_ID.AIR);
  setTile(entranceSpawnTile.x, entranceSpawnTile.y - 1, BLOCK_ID.AIR);
  setTile(entranceSpawnTile.x, f1FloorY, BLOCK_ID.DUNGEON_BRICK);
  // Ensure bottom floor is solid
  for (let dx = 0; dx < totalWidth; dx += 1) {
    setTile(originX + dx, f3FloorY, BLOCK_ID.DUNGEON_BRICK);
  }

  const wiredTiles = Array.from(wireSet).sort();

  const structure: DungeonStructureData = {
    id: blueprint.id,
    kind: blueprint.kind,
    name: blueprint.name,
    biomeId: blueprint.biomeId,
    layer: world.getLayerAtY(entranceSpawnTile.y),
    dominantElement: blueprint.dominantElement,
    colorHex: blueprint.colorHex,
    dungeonVersion: 2,
    bounds: {
      x: originX,
      y: originY,
      width: totalWidth,
      height: totalHeight,
    },
    entranceSpawnTile,
    rooms,
    traps,
    puzzle,
    chest,
    guardian,
    secretSwitches,
    vaultGates,
    bridgeTiles,
    elementSeal,
    secretChest,
    ambushZone,
    wiredTiles,
  };

  return { structure, carvedCount };
}

/**
 * v2.6.0 Mystery Dungeon Complex (DUNGEON_VERSION = 3, 56w x 24h, 3 Floors):
 * - Outer walls made of 95% pickaxe power DUNGEON_BRICK (unbreakable early-game).
 * - Ancient Crypt entrance stays OPEN; all 4 Elemental Temples are sealed at their entrance
 *   vestibule by a 3-tile LOCKED_TEMPLE_DOOR_CLOSED unlocked with Ancient Temple Key.
 * - 3 hidden switches spread across a cracked secret wall room, trap corridor, and elevated platform alcove.
 * - Zero floating text spoilers (handled by DungeonSystem when dungeonVersion === 3).
 * - Deepest chamber includes an ornate LOCKED_BOSS_CHEST opened with Boss Vault Key.
 */
function carveSingleDungeonV3(
  world: WorldData,
  blueprint: DungeonBlueprint,
  originX: number,
  originY: number
): { readonly structure: DungeonStructureData; readonly carvedCount: number } {
  const base = carveSingleDungeonV2(world, blueprint, originX, originY);
  let carvedCount = base.carvedCount;

  const setTile = (tx: number, ty: number, fg: number, bg: number = WALL_ID.DUNGEON_WALL): void => {
    if (!world.inBounds(tx, ty)) {
      return;
    }
    world.setFg(tx, ty, fg);
    world.setBg(tx, ty, bg);
    carvedCount += 1;
  };

  // 1. Natural exterior archway into the entrance vestibule so exploring players walk straight to the temple gate
  for (let y = originY + 4; y <= originY + 6; y += 1) {
    setTile(originX, y, BLOCK_ID.AIR, WALL_ID.DUNGEON_WALL);
  }

  // 2. Elemental Temples: seal the vestibule divider at x = originX + 7 with 3-tile LOCKED_TEMPLE_DOOR_CLOSED
  // Ancient Crypt remains OPEN so players can explore it before defeating Ancient Root Guardian!
  let templeEntranceDoors: TileCoord[] | undefined;
  if (blueprint.kind !== 'ancient_crypt') {
    const doorX = originX + 7;
    templeEntranceDoors = [];
    for (let y = originY + 1; y <= originY + 6; y += 1) {
      if (y >= originY + 4) {
        setTile(doorX, y, BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED);
        templeEntranceDoors.push({ x: doorX, y });
      } else {
        setTile(doorX, y, BLOCK_ID.DUNGEON_BRICK);
      }
    }
  }

  // 3. Add a 3rd hidden secret switch on the elevated Floor 2 platform alcove (x = +33, y = +9)
  const switch3X = originX + 33;
  const switch3Y = originY + 9;
  setTile(switch3X, switch3Y, BLOCK_ID.WALL_LEVER_OFF);
  const secretSwitches: DungeonSecretSwitchPlacement[] = [
    ...(base.structure.secretSwitches ?? []),
    {
      key: makeDungeonTileKey(switch3X, switch3Y),
      dungeonId: blueprint.id,
      tileX: switch3X,
      tileY: switch3Y,
      index: 2,
    },
  ];

  // 4. Place ornate LOCKED_BOSS_CHEST at deepest Floor 3 treasure chamber (x = +3, y = +22)
  const bossChestX = originX + 3;
  const bossChestY = originY + 22;
  setTile(bossChestX, bossChestY, BLOCK_ID.LOCKED_BOSS_CHEST);
  // Shift the pillar that sat at (originX + 3, originY + 22) one tile right to (originX + 2, originY + 22)
  setTile(originX + 2, originY + 22, BLOCK_ID.TEMPLE_PILLAR);

  const bossChest = {
    key: makeDungeonTileKey(bossChestX, bossChestY),
    dungeonId: blueprint.id,
    kind: blueprint.kind,
    tileX: bossChestX,
    tileY: bossChestY,
  };

  // Ensure entranceSpawnTile is clearly positioned in the vestibule right in front of the sealed gate
  const entranceSpawnTile = {
    x: originX + 3,
    y: originY + 6,
  };
  setTile(entranceSpawnTile.x, entranceSpawnTile.y, BLOCK_ID.AIR);
  setTile(entranceSpawnTile.x, entranceSpawnTile.y - 1, BLOCK_ID.AIR);
  setTile(entranceSpawnTile.x, originY + 7, BLOCK_ID.DUNGEON_BRICK);

  const structure: DungeonStructureData = {
    ...base.structure,
    dungeonVersion: 3,
    entranceSpawnTile,
    secretSwitches,
    templeEntranceDoors,
    bossChest,
  };

  return { structure, carvedCount };
}

function getDungeonRoomEnemyRoster(kind: DungeonKind): readonly string[] {
  switch (kind) {
    case 'fire_temple':
      return ['fire_slime', 'dark_skeleton', 'magma_golem'];
    case 'water_temple':
      return ['water_elemental', 'cave_spider', 'storm_creature'];
    case 'earth_temple':
      return ['rock_golem', 'dark_skeleton', 'crystal_golem'];
    case 'air_temple':
      return ['wind_fairy', 'storm_creature', 'storm_hawk'];
    case 'ancient_crypt':
    default:
      return ['dark_skeleton', 'cavern_spider', 'shadow_wolf'];
  }
}

/**
 * v3.6.3 Overhauled Multi-Room Mystery Dungeon (DUNGEON_VERSION = 4, 56w x 24h, 3 Floors):
 * - Preserves v1..v3 geometry functions untouched for legacy save checksum compatibility.
 * - Distributes the 3 PUZZLE_RUNEs across 3 distinct rooms/floors (Floor 1 corridor alcove,
 *   Floor 2 elevated platform, Floor 3 puzzle chamber) with a deterministic shuffled sequence
 *   (never left-to-right [0, 1, 2]).
 * - Populates multi-room enemy spawns across entrance corridor, mid trap hall, side treasure approach,
 *   and final puzzle/guardian room so combat flows through the entire dungeon.
 */
function carveSingleDungeonV4(
  world: WorldData,
  blueprint: DungeonBlueprint,
  originX: number,
  originY: number,
  worldSeed: number
): { readonly structure: DungeonStructureData; readonly carvedCount: number } {
  const base = carveSingleDungeonV3(world, blueprint, originX, originY);
  let carvedCount = base.carvedCount;

  const setTile = (tx: number, ty: number, fg: number, bg: number = WALL_ID.DUNGEON_WALL): void => {
    if (!world.inBounds(tx, ty)) {
      return;
    }
    world.setFg(tx, ty, fg);
    world.setBg(tx, ty, bg);
    carvedCount += 1;
  };

  // 1. Clear the 3 clustered Floor 3 runes from v3 so runes are genuinely spread across 3 rooms
  for (const oldRune of base.structure.puzzle.runes) {
    if (world.inBounds(oldRune.tileX, oldRune.tileY)) {
      if (world.getFg(oldRune.tileX, oldRune.tileY) === BLOCK_ID.PUZZLE_RUNE) {
        setTile(oldRune.tileX, oldRune.tileY, BLOCK_ID.AIR);
      }
    }
  }

  // 2. Place 3 distributed PUZZLE_RUNEs across Floor 1, Floor 2 elevated platform, and Floor 3 puzzle room
  const distributedCoords: ReadonlyArray<{ readonly index: number; readonly tx: number; readonly ty: number }> = [
    { index: 0, tx: originX + 36, ty: originY + 6 }, // Floor 1 guard corridor alcove
    { index: 1, tx: originX + 20, ty: originY + 11 }, // Floor 2 elevated trapped platform
    { index: 2, tx: originX + 44, ty: originY + 22 }, // Floor 3 puzzle chamber
  ];

  const distributedRunes: DungeonPuzzleRuneCoord[] = distributedCoords.map((c) => {
    const theme = getRuneSealTheme(c.index);
    setTile(c.tx, c.ty, BLOCK_ID.PUZZLE_RUNE);
    // Ensure clearance above each rune so player can walk up and interact cleanly
    if (world.inBounds(c.tx, c.ty - 1) && isBlockSolid(world.getFg(c.tx, c.ty - 1))) {
      setTile(c.tx, c.ty - 1, BLOCK_ID.AIR);
    }
    return {
      index: c.index,
      label: theme.glyph,
      tileX: c.tx,
      tileY: c.ty,
    };
  });

  const sequenceOrder = generateShuffledRuneOrder(worldSeed, blueprint.id);
  const puzzle: DungeonPuzzleDefinition = {
    ...base.structure.puzzle,
    mode: 'sequence',
    runes: distributedRunes,
    sequenceOrder,
  };

  // 3. Populate multi-room enemy spawns across 4 distinct rooms/floors (8 enemies total per dungeon)
  const roster = getDungeonRoomEnemyRoster(blueprint.kind);
  const roomSpawnSpecs: ReadonlyArray<{
    readonly roomId: string;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly rosterIdx: number;
    readonly isElite?: boolean;
  }> = [
    // Floor 1 Entrance Corridor (right after vestibule)
    { roomId: 'f1_entrance_corridor', offsetX: 16, offsetY: 6, rosterIdx: 0 },
    { roomId: 'f1_entrance_corridor', offsetX: 28, offsetY: 6, rosterIdx: 1 },
    // Floor 1 Far Guard Alcove (near Rune 1)
    { roomId: 'f1_guard_alcove', offsetX: 40, offsetY: 6, rosterIdx: 1 },
    // Floor 2 Mid Trap Hall
    { roomId: 'f2_trap_hall', offsetX: 34, offsetY: 14, rosterIdx: 0 },
    { roomId: 'f2_trap_hall', offsetX: 22, offsetY: 14, rosterIdx: 2 },
    // Floor 2 Side Treasure Approach
    { roomId: 'f2_side_approach', offsetX: 12, offsetY: 14, rosterIdx: 1 },
    // Floor 3 Puzzle & Guardian Approach
    { roomId: 'f3_puzzle_hall', offsetX: 38, offsetY: 22, rosterIdx: 0 },
    { roomId: 'f3_puzzle_hall', offsetX: 48, offsetY: 22, rosterIdx: 2, isElite: true },
  ];

  const roomEnemies: DungeonRoomEnemySpawn[] = roomSpawnSpecs.map((spec, idx) => {
    const tx = originX + spec.offsetX;
    const ty = originY + spec.offsetY;
    // Guarantee non-solid standing clearance for room spawns
    if (world.inBounds(tx, ty) && isBlockSolid(world.getFg(tx, ty))) {
      setTile(tx, ty, BLOCK_ID.AIR);
    }
    return {
      id: `${blueprint.id}_room_mob_${idx}`,
      dungeonId: blueprint.id,
      roomId: spec.roomId,
      enemyId: roster[spec.rosterIdx % roster.length],
      tileX: tx,
      tileY: ty,
      ...(spec.isElite ? { isElite: true } : {}),
    };
  });

  const structure: DungeonStructureData = {
    ...base.structure,
    dungeonVersion: 4,
    puzzle,
    roomEnemies,
  };

  return { structure, carvedCount };
}

/**
 * Deterministically carves 1 Ancient Crypt + 4 Elemental Temples into `world`
 * AFTER `generateWorld()` without modifying `WorldGenerator.ts`.
 * Preserves dungeonVersion=1, 2, 3 identically for legacy saves;
 * defaults to dungeonVersion=4 (distributed shuffled runes, multi-room enemies, unbreakable traps) for new v3.6.3 worlds.
 */
export function carveDungeonsIntoWorld(
  world: WorldData,
  seed: number,
  spawnTile: { readonly x: number; readonly y: number },
  teleportTargets?: Readonly<Record<TeleportTargetKey, { readonly x: number; readonly y: number }>>,
  dungeonVersion: 1 | 2 | 3 | 4 | 5 = CURRENT_DUNGEON_VERSION,
  playableBounds?: WorldPlayableBounds,
  frostBounds?: { readonly minX: number; readonly maxX: number }
): DungeonGenerationResult {
  if (dungeonVersion === 5) {
    return carveBiomeDungeonsV5(
      world,
      seed,
      spawnTile,
      teleportTargets,
      playableBounds,
      frostBounds
    );
  }

  const rng = new PRNG(seed).fork(
    dungeonVersion >= 2 ? 'dungeons_v210_multifloor_v2' : 'dungeons_phase62_v1'
  );
  const structures: DungeonStructureData[] = [];
  const placedRects: PlacedRect[] = [];
  const allWiredTiles = new Set<string>();
  let totalCarved = 0;

  for (const blueprint of DUNGEON_BLUEPRINTS) {
    const roomCount = blueprint.roomTypes.length;
    const totalWidth =
      dungeonVersion >= 2
        ? V2_DUNGEON_WIDTH
        : SHELL_THICKNESS * 2 +
          roomCount * ROOM_INNER_WIDTH +
          (roomCount - 1) * DIVIDER_THICKNESS;
    const totalHeight =
      dungeonVersion >= 2
        ? V2_DUNGEON_HEIGHT
        : SHELL_THICKNESS * 2 + ROOM_INNER_HEIGHT + 2;

    const origin = chooseDungeonOrigin(
      world,
      blueprint,
      totalWidth,
      totalHeight,
      spawnTile,
      placedRects,
      rng,
      teleportTargets,
      playableBounds
    );

    const carved =
      dungeonVersion === 4
        ? carveSingleDungeonV4(world, blueprint, origin.x, origin.y, seed)
        : dungeonVersion === 3
          ? carveSingleDungeonV3(world, blueprint, origin.x, origin.y)
          : dungeonVersion === 2
            ? carveSingleDungeonV2(world, blueprint, origin.x, origin.y)
            : carveSingleDungeon(world, blueprint, origin.x, origin.y);
    structures.push(carved.structure);
    placedRects.push(carved.structure.bounds);
    totalCarved += carved.carvedCount;
    if (carved.structure.wiredTiles) {
      for (const wireKey of carved.structure.wiredTiles) {
        allWiredTiles.add(wireKey);
      }
    }
  }

  return {
    structures,
    carvedBlocksCount: totalCarved,
    dungeonVersion,
    wiredTiles: Array.from(allWiredTiles).sort(),
  };
}

function chooseBiomeDungeonBoundsOrigin(
  world: WorldData,
  def: BiomeDungeonDefinition,
  graphWidth: number,
  graphHeight: number,
  spawnTile: { readonly x: number; readonly y: number },
  placedRects: readonly PlacedRect[],
  rng: PRNG,
  teleportTargets?: Readonly<Record<TeleportTargetKey, { readonly x: number; readonly y: number }>>,
  playableBounds?: WorldPlayableBounds,
  frostBounds?: { readonly minX: number; readonly maxX: number }
): { readonly x: number; readonly y: number } {
  const layers = world.getLayerBounds();
  const minY = Math.max(layers.underground.startY + 8, layers.surface.endY + 10);
  const maxSafeBottom = Math.min(world.height - 28, layers.deep_caverns.endY - 8);
  const maxY = Math.max(minY + 4, maxSafeBottom - graphHeight);

  const innerMinX = playableBounds ? playableBounds.innerMinX : 12;
  const innerMaxX = playableBounds ? playableBounds.innerMaxX : world.width - 12;

  let bandMinX = innerMinX + 10;
  let bandMaxX = innerMaxX - graphWidth - 10;
  let preferredCenterX = Math.floor((innerMinX + innerMaxX) / 2);

  const tpByName = teleportTargets as
    | Readonly<Record<string, { readonly x: number; readonly y: number } | undefined>>
    | undefined;
  if (def.id === 'dungeon_astral_spire') {
    bandMinX = 12;
    bandMaxX = Math.max(bandMinX, innerMinX - graphWidth - 14);
    const voidTarget = tpByName?.['void_rift'];
    preferredCenterX = voidTarget
      ? voidTarget.x
      : Math.floor((12 + Math.max(40, innerMinX - 14)) / 2);
  } else if (def.id === 'dungeon_solar_tomb') {
    bandMinX = Math.min(world.width - graphWidth - 12, innerMaxX + 14);
    bandMaxX = Math.max(bandMinX, world.width - graphWidth - 12);
    const solarTarget = tpByName?.['crimson_ruins'];
    preferredCenterX = solarTarget
      ? solarTarget.x
      : Math.floor((innerMaxX + 14 + world.width - 12) / 2);
  } else if (def.id === 'dungeon_frost_citadel' && frostBounds) {
    bandMinX = Math.max(innerMinX + 8, frostBounds.minX + 4);
    bandMaxX = Math.max(bandMinX, Math.min(innerMaxX - graphWidth - 8, frostBounds.maxX - graphWidth - 4));
    preferredCenterX = Math.floor((frostBounds.minX + frostBounds.maxX) / 2);
  } else {
    const surfaceSampleY = layers.surface.startY + 8;
    const biomeRange = findBiomeXRange(
      world,
      def.biomeId,
      surfaceSampleY,
      def.id === 'dungeon_ash_foundry'
        ? 0.25
        : def.id === 'dungeon_sunken_temple'
          ? 0.38
          : def.id === 'dungeon_frost_citadel'
            ? 0.72
            : 0.52
    );
    const clampedRangeMin = Math.max(innerMinX + 8, biomeRange.minX);
    const clampedRangeMax = Math.min(innerMaxX - graphWidth - 8, biomeRange.maxX - graphWidth);
    if (clampedRangeMax >= clampedRangeMin) {
      bandMinX = clampedRangeMin;
      bandMaxX = clampedRangeMax;
    }
    const tp = teleportTargets?.[def.biomeId as TeleportTargetKey];
    if (def.id === 'dungeon_forest_vault') {
      const sign = rng.nextFloat() < 0.5 ? 1 : -1;
      preferredCenterX = spawnTile.x + sign * rng.nextInt(38, 62);
    } else if (tp) {
      preferredCenterX = tp.x;
    } else {
      preferredCenterX = biomeRange.centerX;
    }
  }

  const clampX = (rawX: number): number =>
    Math.max(bandMinX, Math.min(Math.max(bandMinX, bandMaxX), Math.floor(rawX)));
  const clampY = (rawY: number): number =>
    Math.max(minY, Math.min(maxY, Math.floor(rawY)));

  const preferredY =
    def.id === 'dungeon_ash_foundry' || def.id === 'dungeon_solar_tomb'
      ? clampY(layers.deep_caverns.startY + 8)
      : clampY(minY + Math.floor((maxY - minY) * 0.35));

  let bestX = clampX(preferredCenterX - Math.floor(graphWidth / 2));
  let bestY = preferredY;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let attempt = 0; attempt < 36; attempt += 1) {
    const jitterX = attempt === 0 ? 0 : rng.nextInt(-36, 36);
    const jitterY = attempt === 0 ? 0 : rng.nextInt(-18, 24);
    const cx = clampX(preferredCenterX - Math.floor(graphWidth / 2) + jitterX);
    const cy = clampY(preferredY + jitterY);
    const cand: PlacedRect = { x: cx, y: cy, width: graphWidth, height: graphHeight };

    const overlaps = placedRects.some((r) => rectsOverlapWithPadding(cand, r, 6));
    const spawnDist = distanceToRect(spawnTile.x, spawnTile.y, cand);
    const penalty =
      (overlaps ? 5000 : 0) +
      (spawnDist < 26 ? (26 - spawnDist) * 40 : 0) +
      Math.abs(cx + graphWidth / 2 - preferredCenterX) * 0.6 +
      Math.abs(cy - preferredY) * 0.8;

    if (penalty < bestScore) {
      bestScore = penalty;
      bestX = cx;
      bestY = cy;
      if (!overlaps && spawnDist >= 26 && attempt > 0) {
        break;
      }
    }
  }

  return { x: bestX, y: bestY };
}

function carveSingleBiomeDungeonV5(
  world: WorldData,
  def: BiomeDungeonDefinition,
  graph: BiomeDungeonRoomGraph
): { readonly meta: BiomeDungeonMeta; readonly carvedCount: number } {
  let carvedCount = 0;

  const setTile = (tx: number, ty: number, fg: number, bg: number = def.bgWall): void => {
    if (!world.inBounds(tx, ty)) return;
    world.setFg(tx, ty, fg);
    world.setBg(tx, ty, bg);
    carvedCount += 1;
  };

  const paintShellBlock = (tx: number, ty: number): void => {
    if (!world.inBounds(tx, ty)) return;
    const isTrim = ((tx + ty) & 3) === 0;
    setTile(tx, ty, isTrim ? def.trimBlock : def.wallBlock, def.bgWall);
  };

  // 1. Paint 2-tile outer shells around every room & corridor edge so silhouette is organic
  for (const room of graph.rooms) {
    for (let y = room.y - 2; y <= room.y + room.height + 1; y += 1) {
      for (let x = room.x - 2; x <= room.x + room.width + 1; x += 1) {
        paintShellBlock(x, y);
      }
    }
  }
  for (const edge of graph.edges) {
    // Horizontal segment 1: startX -> elbowX at startY
    const hx1Min = Math.min(edge.startX, edge.elbowX) - 1;
    const hx1Max = Math.max(edge.startX, edge.elbowX) + 1;
    for (let x = hx1Min; x <= hx1Max; x += 1) {
      for (let y = edge.startY - 4; y <= edge.startY + 2; y += 1) {
        paintShellBlock(x, y);
      }
    }
    // Vertical shaft: startY -> endY at elbowX
    const vyMin = Math.min(edge.startY, edge.endY) - 4;
    const vyMax = Math.max(edge.startY, edge.endY) + 2;
    for (let y = vyMin; y <= vyMax; y += 1) {
      for (let x = edge.elbowX - 3; x <= edge.elbowX + 3; x += 1) {
        paintShellBlock(x, y);
      }
    }
    // Horizontal segment 2: elbowX -> endX at endY
    const hx2Min = Math.min(edge.elbowX, edge.endX) - 1;
    const hx2Max = Math.max(edge.elbowX, edge.endX) + 1;
    for (let x = hx2Min; x <= hx2Max; x += 1) {
      for (let y = edge.endY - 4; y <= edge.endY + 2; y += 1) {
        paintShellBlock(x, y);
      }
    }
  }

  // 2. Carve all room interiors (AIR + biome dungeon bg wall)
  for (const room of graph.rooms) {
    for (let y = room.y; y < room.y + room.height; y += 1) {
      for (let x = room.x; x < room.x + room.width; x += 1) {
        setTile(x, y, BLOCK_ID.AIR, def.bgWall);
      }
    }
  }

  // 3. Carve corridors & vertical shafts with wooden platforms & climbing ropes
  for (const edge of graph.edges) {
    const h1Min = Math.min(edge.startX, edge.elbowX);
    const h1Max = Math.max(edge.startX, edge.elbowX);
    for (let x = h1Min; x <= h1Max; x += 1) {
      for (let y = edge.startY - 2; y <= edge.startY; y += 1) {
        setTile(x, y, BLOCK_ID.AIR, def.bgWall);
      }
    }

    const vMin = Math.min(edge.startY, edge.endY) - 2;
    const vMax = Math.max(edge.startY, edge.endY);
    for (let y = vMin; y <= vMax; y += 1) {
      for (let x = edge.elbowX - 1; x <= edge.elbowX + 1; x += 1) {
        setTile(x, y, BLOCK_ID.AIR, def.bgWall);
      }
    }

    const h2Min = Math.min(edge.elbowX, edge.endX);
    const h2Max = Math.max(edge.elbowX, edge.endX);
    for (let x = h2Min; x <= h2Max; x += 1) {
      for (let y = edge.endY - 2; y <= edge.endY; y += 1) {
        setTile(x, y, BLOCK_ID.AIR, def.bgWall);
      }
    }

    // Add climbable platforms + rope inside vertical shafts
    if (edge.hasVerticalShaft) {
      const topY = Math.min(edge.startY, edge.endY);
      const bottomY = Math.max(edge.startY, edge.endY);
      for (let y = topY; y <= bottomY; y += 1) {
        if ((y - topY) % 3 === 0) {
          setTile(edge.elbowX - 1, y, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
          setTile(edge.elbowX, y, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
          setTile(edge.elbowX + 1, y, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
        } else {
          setTile(edge.elbowX, y, BLOCK_ID.CLIMBING_ROPE, def.bgWall);
        }
      }
    }
  }

  // 4. Carve exterior archway into Entrance Hall & build the sealed DUNGEON_SEAL_GATE divider
  const entranceRoom = graph.rooms[0];
  if (entranceRoom) {
    const floorY = entranceRoom.y + entranceRoom.height - 1;
    const archStartX =
      graph.exteriorOpeningSide === 'left'
        ? entranceRoom.x - 2
        : entranceRoom.x + entranceRoom.width;
    const archEndX =
      graph.exteriorOpeningSide === 'left'
        ? entranceRoom.x - 1
        : entranceRoom.x + entranceRoom.width + 1;
    for (let x = archStartX; x <= archEndX; x += 1) {
      for (let y = floorY - 2; y <= floorY; y += 1) {
        setTile(x, y, BLOCK_ID.AIR, def.bgWall);
      }
    }

    // Build vertical wall divider at sealGateX and place 3 vertical DUNGEON_SEAL_GATE tiles
    const gateX = graph.sealGateTiles[0]?.x ?? entranceRoom.x + 5;
    for (let y = entranceRoom.y; y <= floorY; y += 1) {
      if (y >= floorY - 2) {
        setTile(gateX, y, BLOCK_ID.DUNGEON_SEAL_GATE, def.bgWall);
      } else {
        setTile(gateX, y, def.wallBlock, def.bgWall);
      }
    }
  }

  // 5. Decorate special rooms (trap room, treasure room, miniboss arena, lights & platforms)
  for (const room of graph.rooms) {
    const floorY = room.y + room.height - 1;
    // Atmospheric corner lighting
    setTile(room.x + 1, room.y + 1, def.lightBlock, def.bgWall);
    setTile(room.x + room.width - 2, room.y + 1, def.lightBlock, def.bgWall);

    if (room.role === 'trap') {
      const pitStart = room.x + 3;
      const pitEnd = room.x + room.width - 4;
      if (def.trapKind === 'water_pit') {
        for (let x = pitStart; x <= pitEnd; x += 1) {
          setTile(x, floorY + 1, BLOCK_ID.WATER, def.bgWall);
          setTile(x, floorY + 2, BLOCK_ID.WATER, def.bgWall);
          setTile(x, floorY + 3, def.wallBlock, def.bgWall);
          if ((x - pitStart) % 2 === 0) {
            setTile(x, floorY, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
          }
        }
      } else if (def.trapKind === 'ember_bridge') {
        for (let x = pitStart; x <= pitEnd; x += 1) {
          setTile(x, floorY + 1, BLOCK_ID.LAVA, def.bgWall);
          setTile(x, floorY + 2, def.wallBlock, def.bgWall);
          setTile(x, floorY, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
        }
      } else {
        for (let x = pitStart; x <= pitEnd; x += 1) {
          if ((x - pitStart) % 2 === 0) {
            setTile(x, floorY, BLOCK_ID.DUNGEON_SPIKES, def.bgWall);
          }
          setTile(x, floorY - 2, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
        }
      }
    } else if (room.role === 'shaft') {
      const midY = room.y + Math.floor(room.height / 2);
      for (let x = room.x + 2; x <= room.x + room.width - 3; x += 1) {
        setTile(x, midY, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
      }
    } else if (room.role === 'treasure') {
      setTile(room.x + 1, floorY, BLOCK_ID.TEMPLE_PILLAR, def.bgWall);
      setTile(room.x + room.width - 2, floorY, BLOCK_ID.TEMPLE_PILLAR, def.bgWall);
    } else if (room.role === 'miniboss_arena') {
      // Combat platforms 3 tiles above arena floor for mobility during Mini-Boss fight
      const platY = floorY - 3;
      for (let x = room.x + 2; x <= room.x + 6; x += 1) {
        setTile(x, platY, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
      }
      for (let x = room.x + room.width - 7; x <= room.x + room.width - 3; x += 1) {
        setTile(x, platY, BLOCK_ID.WOODEN_PLATFORM, def.bgWall);
      }
      // Arena decorative pillars
      setTile(room.x + 1, floorY, BLOCK_ID.TEMPLE_PILLAR, def.bgWall);
      setTile(room.x + room.width - 2, floorY, BLOCK_ID.TEMPLE_PILLAR, def.bgWall);
    }
  }

  // 6. Place Mini-Boss Altar, Treasure Chests, and Arena Reward Chest (with guaranteed solid floor below)
  for (const chestCoord of graph.treasureChestTiles) {
    setTile(chestCoord.x, chestCoord.y, BLOCK_ID.DUNGEON_CHEST, def.bgWall);
    setTile(chestCoord.x, chestCoord.y - 1, BLOCK_ID.AIR, def.bgWall);
    setTile(chestCoord.x, chestCoord.y + 1, def.wallBlock, def.bgWall);
  }
  setTile(graph.altarTile.x, graph.altarTile.y, BLOCK_ID.DUNGEON_MINIBOSS_ALTAR, def.bgWall);
  setTile(graph.altarTile.x, graph.altarTile.y - 1, BLOCK_ID.AIR, def.bgWall);
  setTile(graph.altarTile.x, graph.altarTile.y + 1, def.wallBlock, def.bgWall);

  setTile(graph.arenaChestTile.x, graph.arenaChestTile.y, BLOCK_ID.DUNGEON_CHEST, def.bgWall);
  setTile(graph.arenaChestTile.x, graph.arenaChestTile.y - 1, BLOCK_ID.AIR, def.bgWall);
  setTile(graph.arenaChestTile.x, graph.arenaChestTile.y + 1, def.wallBlock, def.bgWall);

  // Guarantee entrance spawn is clear with solid floor
  setTile(graph.entranceTile.x, graph.entranceTile.y, BLOCK_ID.AIR, def.bgWall);
  setTile(graph.entranceTile.x, graph.entranceTile.y - 1, BLOCK_ID.AIR, def.bgWall);
  setTile(graph.entranceTile.x, graph.entranceTile.y + 1, def.wallBlock, def.bgWall);

  const meta: BiomeDungeonMeta = {
    id: def.id,
    name: def.name,
    biomeId: def.biomeId,
    outerRealm: def.outerRealm,
    colorHex: def.colorHex,
    bounds: graph.bounds,
    entranceTile: graph.entranceTile,
    sealGateTiles: graph.sealGateTiles,
    altarTile: graph.altarTile,
    treasureChestTiles: graph.treasureChestTiles,
    arenaChestTile: graph.arenaChestTile,
    miniBossEnemyId: def.miniBossEnemyId,
    miniBossName: def.miniBossName,
    relicItemIds: def.relicItemIds,
    rooms: graph.rooms,
    enemySpawns: graph.enemySpawns.map((sp, idx) => ({
      id: `${def.id}_sp_${idx}`,
      dungeonId: def.id,
      roomId: sp.roomId,
      enemyId: sp.enemyId,
      tileX: sp.tileX,
      tileY: sp.tileY,
      isElite: false,
    })),
  };

  return { meta, carvedCount };
}

function carveBiomeDungeonsV5(
  world: WorldData,
  seed: number,
  spawnTile: { readonly x: number; readonly y: number },
  teleportTargets?: Readonly<Record<TeleportTargetKey, { readonly x: number; readonly y: number }>>,
  playableBounds?: WorldPlayableBounds,
  frostBounds?: { readonly minX: number; readonly maxX: number }
): DungeonGenerationResult {
  const rng = new PRNG(seed).fork('biome_dungeons_v5_roomgraph');
  const biomeDungeons: BiomeDungeonMeta[] = [];
  const placedRects: PlacedRect[] = [];
  let totalCarved = 0;

  for (const def of BIOME_DUNGEON_DEFINITIONS) {
    // 1. Measure relative room-graph bounds at (0, 0)
    const relGraph = generateBiomeDungeonRoomGraph(def, 0, 0, seed);
    const origin = chooseBiomeDungeonBoundsOrigin(
      world,
      def,
      relGraph.bounds.width,
      relGraph.bounds.height,
      spawnTile,
      placedRects,
      rng,
      teleportTargets,
      playableBounds,
      frostBounds
    );
    const anchorX = origin.x - relGraph.bounds.x;
    const anchorY = origin.y - relGraph.bounds.y;
    const worldGraph = generateBiomeDungeonRoomGraph(def, anchorX, anchorY, seed);
    const carved = carveSingleBiomeDungeonV5(world, def, worldGraph);
    biomeDungeons.push(carved.meta);
    placedRects.push(carved.meta.bounds);
    totalCarved += carved.carvedCount;
  }

  return {
    structures: [],
    biomeDungeons,
    carvedBlocksCount: totalCarved,
    dungeonVersion: 5,
    wiredTiles: [],
  };
}

/**
 * Verifies via BFS that a DungeonGenerator v5 Biome Dungeon's entrance reaches every
 * room center, every treasure chest, the Mini-Boss Altar, and the Arena Reward Chest
 * once its DUNGEON_SEAL_GATE is unlocked.
 */
export function verifyBiomeDungeonConnectivity(
  world: WorldData,
  dungeon: BiomeDungeonMeta
): {
  readonly connected: boolean;
  readonly reachableTilesCount: number;
  readonly unreachableTargets: readonly string[];
} {
  const { x: minX, y: minY, width, height } = dungeon.bounds;
  const maxX = minX + width - 1;
  const maxY = minY + height - 1;

  const isPassable = (blockId: number): boolean =>
    !isBlockSolid(blockId) ||
    blockId === BLOCK_ID.DUNGEON_SEAL_GATE ||
    blockId === BLOCK_ID.DUNGEON_SEAL_GATE_OPEN;

  const visited = new Set<string>();
  const queue: Array<{ x: number; y: number }> = [];
  const start = dungeon.entranceTile;

  if (world.inBounds(start.x, start.y) && isPassable(world.getFg(start.x, start.y))) {
    visited.add(makeDungeonTileKey(start.x, start.y));
    queue.push({ x: start.x, y: start.y });
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || !world.inBounds(nx, ny)) {
        continue;
      }
      if (!isPassable(world.getFg(nx, ny))) {
        continue;
      }
      const key = makeDungeonTileKey(nx, ny);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }

  const unreachableTargets: string[] = [];
  for (const room of dungeon.rooms) {
    if (!visited.has(makeDungeonTileKey(room.centerX, room.centerY))) {
      unreachableTargets.push(`room:${room.id}`);
    }
  }
  for (const chest of dungeon.treasureChestTiles) {
    if (!visited.has(makeDungeonTileKey(chest.x, chest.y))) {
      unreachableTargets.push(`treasure_chest:${chest.x},${chest.y}`);
    }
  }
  if (!visited.has(makeDungeonTileKey(dungeon.altarTile.x, dungeon.altarTile.y))) {
    unreachableTargets.push(`altar:${dungeon.altarTile.x},${dungeon.altarTile.y}`);
  }
  if (!visited.has(makeDungeonTileKey(dungeon.arenaChestTile.x, dungeon.arenaChestTile.y))) {
    unreachableTargets.push(`arena_chest:${dungeon.arenaChestTile.x},${dungeon.arenaChestTile.y}`);
  }

  return {
    connected: unreachableTargets.length === 0,
    reachableTilesCount: visited.size,
    unreachableTargets,
  };
}

function isDungeonBfsPassable(blockId: number, dungeonVersion: 1 | 2 | 3 | 4): boolean {
  if (!isBlockSolid(blockId)) {
    return true;
  }
  if (dungeonVersion >= 2) {
    return (
      blockId === BLOCK_ID.CRACKED_DUNGEON_BRICK ||
      blockId === BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED ||
      blockId === BLOCK_ID.MECHANICAL_BRIDGE_SOLID ||
      (dungeonVersion >= 3 && blockId === BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED)
    );
  }
  return false;
}

/**
 * Verifies via BFS over traversable tiles that the dungeon entrance reaches every room center,
 * every puzzle rune, secret switches/seal/chest (v2/v3/v4), the treasure chest, boss chest (v3/v4),
 * guardian spawn, and multi-room enemies (v4) with zero soft-locks.
 */
export function verifyDungeonConnectivity(
  world: WorldData,
  structure: DungeonStructureData
): {
  readonly connected: boolean;
  readonly reachableTilesCount: number;
  readonly unreachableTargets: readonly string[];
} {
  const { x: minX, y: minY, width, height } = structure.bounds;
  const maxX = minX + width - 1;
  const maxY = minY + height - 1;
  const version: 1 | 2 | 3 | 4 =
    structure.dungeonVersion === 4
      ? 4
      : structure.dungeonVersion === 3
        ? 3
        : structure.dungeonVersion === 2
          ? 2
          : 1;

  const visited = new Set<string>();
  const queue: Array<{ x: number; y: number }> = [];
  const start = structure.entranceSpawnTile;

  if (isDungeonBfsPassable(world.getFg(start.x, start.y), version)) {
    const startKey = makeDungeonTileKey(start.x, start.y);
    visited.add(startKey);
    queue.push({ x: start.x, y: start.y });
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || !world.inBounds(nx, ny)) {
        continue;
      }
      if (!isDungeonBfsPassable(world.getFg(nx, ny), version)) {
        continue;
      }
      const key = makeDungeonTileKey(nx, ny);
      if (visited.has(key)) {
        continue;
      }
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }

  const unreachableTargets: string[] = [];
  for (const room of structure.rooms) {
    if (!visited.has(makeDungeonTileKey(room.centerX, room.centerY))) {
      unreachableTargets.push(`room:${room.id}`);
    }
  }
  for (const rune of structure.puzzle.runes) {
    if (!visited.has(makeDungeonTileKey(rune.tileX, rune.tileY))) {
      unreachableTargets.push(`rune:${rune.label}`);
    }
  }
  if (!visited.has(makeDungeonTileKey(structure.chest.tileX, structure.chest.tileY))) {
    unreachableTargets.push(`chest:${structure.chest.key}`);
  }
  if (!visited.has(makeDungeonTileKey(structure.guardian.tileX, structure.guardian.tileY))) {
    unreachableTargets.push(`guardian:${structure.guardian.id}`);
  }
  if (structure.secretSwitches) {
    for (const sw of structure.secretSwitches) {
      if (!visited.has(makeDungeonTileKey(sw.tileX, sw.tileY))) {
        unreachableTargets.push(`switch:${sw.key}`);
      }
    }
  }
  if (structure.secretChest) {
    if (!visited.has(makeDungeonTileKey(structure.secretChest.tileX, structure.secretChest.tileY))) {
      unreachableTargets.push(`secret_chest:${structure.secretChest.key}`);
    }
  }
  if (structure.elementSeal) {
    if (!visited.has(makeDungeonTileKey(structure.elementSeal.tileX, structure.elementSeal.tileY))) {
      unreachableTargets.push(`element_seal:${structure.elementSeal.key}`);
    }
  }
  if (structure.bossChest) {
    if (!visited.has(makeDungeonTileKey(structure.bossChest.tileX, structure.bossChest.tileY))) {
      unreachableTargets.push(`boss_chest:${structure.bossChest.key}`);
    }
  }
  if (structure.roomEnemies) {
    for (const mob of structure.roomEnemies) {
      if (!visited.has(makeDungeonTileKey(mob.tileX, mob.tileY))) {
        unreachableTargets.push(`room_enemy:${mob.id}`);
      }
    }
  }

  return {
    connected: unreachableTargets.length === 0,
    reachableTilesCount: visited.size,
    unreachableTargets,
  };
}
