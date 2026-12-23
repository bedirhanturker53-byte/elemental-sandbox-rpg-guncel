import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import type {
  BiomeDungeonId,
  BiomeDungeonMeta,
  BiomeDungeonProgressSaveData,
  BiomeDungeonRoomData,
  BiomeDungeonRoomRole,
  BiomeId,
  TileCoord,
} from '../data/types';
import { PRNG } from './PRNG';

export type BiomeDungeonTrapKind = 'spikes' | 'water_pit' | 'ember_bridge';

export interface BiomeDungeonDefinition {
  readonly id: BiomeDungeonId;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly outerRealm: boolean;
  readonly colorHex: string;
  readonly wallBlock: number;
  readonly trimBlock: number;
  readonly bgWall: number;
  readonly lightBlock: number;
  readonly trapKind: BiomeDungeonTrapKind;
  readonly miniBossEnemyId: string;
  readonly miniBossName: string;
  readonly relicItemIds: readonly [string, string];
  readonly roomEnemyRoster: readonly string[];
  readonly requiredKeyItemId: string | null;
  readonly requiredKeyName: string | null;
  readonly requiredBossId: string | null;
  readonly requiredBossName: string | null;
  readonly requiredPickaxePower: number;
  readonly requiresOuterRealms: boolean;
  readonly requirementLabel: string;
}

export const BIOME_DUNGEON_DEFINITIONS: readonly BiomeDungeonDefinition[] = Object.freeze([
  Object.freeze({
    id: 'dungeon_forest_vault',
    name: 'Kadim Kök Mahzeni',
    biomeId: 'starter_forest',
    outerRealm: false,
    colorHex: '#4ade80',
    wallBlock: BLOCK_ID.MOSSY_STONE,
    trimBlock: BLOCK_ID.DUNGEON_BRICK,
    bgWall: WALL_ID.DUNGEON_WALL,
    lightBlock: BLOCK_ID.TORCH,
    trapKind: 'spikes',
    miniBossEnemyId: 'miniboss_root_golem',
    miniBossName: 'Yosunlu Kök Golemi',
    relicItemIds: ['whip_briar_vine', 'acc_moss_heart'] as const,
    roomEnemyRoster: ['dark_skeleton', 'cavern_spider', 'shadow_wolf'],
    requiredKeyItemId: null,
    requiredKeyName: null,
    requiredBossId: null,
    requiredBossName: null,
    requiredPickaxePower: 45,
    requiresOuterRealms: false,
    requirementLabel: '45+ Kazma Gücü (Demir Kazma ve üstü)',
  }),
  Object.freeze({
    id: 'dungeon_frost_citadel',
    name: 'Donmuş Hisar',
    biomeId: 'frost_glacier',
    outerRealm: false,
    colorHex: '#38bdf8',
    wallBlock: BLOCK_ID.ICE_BLOCK,
    trimBlock: BLOCK_ID.SNOW_BLOCK,
    bgWall: WALL_ID.FROST_WALL,
    lightBlock: BLOCK_ID.FROST_CRYSTAL,
    trapKind: 'spikes',
    miniBossEnemyId: 'miniboss_frost_knight',
    miniBossName: 'Buzul Şövalyesi',
    relicItemIds: ['lance_glacier_piercer', 'acc_frost_mirror'] as const,
    roomEnemyRoster: ['frost_slime', 'frost_wolf', 'ice_wraith'],
    requiredKeyItemId: 'key_frost_dungeon',
    requiredKeyName: 'Buzul Anahtarı',
    requiredBossId: 'ancient_root_guardian',
    requiredBossName: 'Kadim Kök Muhafızı',
    requiredPickaxePower: 0,
    requiresOuterRealms: false,
    requirementLabel: 'Kadim Kök Muhafızı Yenilmiş + Buzul Anahtarı',
  }),
  Object.freeze({
    id: 'dungeon_sunken_temple',
    name: 'Batık Tapınak',
    biomeId: 'water_coast',
    outerRealm: false,
    colorHex: '#14b8a6',
    wallBlock: BLOCK_ID.OCEAN_STONE,
    trimBlock: BLOCK_ID.CORAL_CRYSTAL,
    bgWall: WALL_ID.OCEAN_STONE_WALL,
    lightBlock: BLOCK_ID.TORCH,
    trapKind: 'water_pit',
    miniBossEnemyId: 'miniboss_tide_warden',
    miniBossName: 'Gelgit Gardiyanı',
    relicItemIds: ['tome_abyssal_surge', 'acc_pearl_gill'] as const,
    roomEnemyRoster: ['water_elemental', 'storm_creature', 'cavern_spider'],
    requiredKeyItemId: 'key_tide_dungeon',
    requiredKeyName: 'Gelgit Anahtarı',
    requiredBossId: 'water_guardian',
    requiredBossName: 'Su Muhafızı',
    requiredPickaxePower: 0,
    requiresOuterRealms: false,
    requirementLabel: 'Su Muhafızı Yenilmiş + Gelgit Anahtarı',
  }),
  Object.freeze({
    id: 'dungeon_ash_foundry',
    name: 'Kül Dökümhanesi',
    biomeId: 'fire_volcanic',
    outerRealm: false,
    colorHex: '#f97316',
    wallBlock: BLOCK_ID.OBSIDIAN,
    trimBlock: BLOCK_ID.VOLCANIC_ROCK,
    bgWall: WALL_ID.VOLCANIC_WALL,
    lightBlock: BLOCK_ID.TORCH,
    trapKind: 'ember_bridge',
    miniBossEnemyId: 'miniboss_ember_smith',
    miniBossName: 'Kızıl Demirci',
    relicItemIds: ['hammer_forge_breaker', 'acc_ember_anvil'] as const,
    roomEnemyRoster: ['fire_slime', 'magma_golem', 'dark_skeleton'],
    requiredKeyItemId: 'key_ash_dungeon',
    requiredKeyName: 'Kül Anahtarı',
    requiredBossId: 'fire_guardian',
    requiredBossName: 'Ateş Muhafızı',
    requiredPickaxePower: 0,
    requiresOuterRealms: false,
    requirementLabel: 'Ateş Muhafızı Yenilmiş + Kül Anahtarı',
  }),
  Object.freeze({
    id: 'dungeon_astral_spire',
    name: 'Astral Kule',
    biomeId: 'void_rift',
    outerRealm: true,
    colorHex: '#c084fc',
    wallBlock: BLOCK_ID.VOID_STONE,
    trimBlock: BLOCK_ID.ASTRAL_CRYSTAL_BLOCK,
    bgWall: WALL_ID.VOID_WALL,
    lightBlock: BLOCK_ID.TORCH,
    trapKind: 'spikes',
    miniBossEnemyId: 'miniboss_void_warden',
    miniBossName: 'Hiçlik Gardiyanı',
    relicItemIds: ['bow_astral_weaver', 'acc_rift_compass'] as const,
    roomEnemyRoster: ['void_stalker', 'astral_wisp', 'rift_golem'],
    requiredKeyItemId: 'key_void_vault',
    requiredKeyName: 'Hiçlik Mahzeni Anahtarı',
    requiredBossId: null,
    requiredBossName: null,
    requiredPickaxePower: 0,
    requiresOuterRealms: true,
    requirementLabel: 'Dış Diyarlar Açık + Hiçlik Mahzeni Anahtarı',
  }),
  Object.freeze({
    id: 'dungeon_solar_tomb',
    name: 'Kızıl Firavun Mezarı',
    biomeId: 'crimson_ruins',
    outerRealm: true,
    colorHex: '#f59e0b',
    wallBlock: BLOCK_ID.SUN_RUIN_BRICK,
    trimBlock: BLOCK_ID.CRIMSON_SANDSTONE,
    bgWall: WALL_ID.CRIMSON_RUIN_WALL,
    lightBlock: BLOCK_ID.TORCH,
    trapKind: 'spikes',
    miniBossEnemyId: 'miniboss_solar_commander',
    miniBossName: 'Güneş Komutanı',
    relicItemIds: ['glaive_sun_phalanx', 'acc_scarab_crest'] as const,
    roomEnemyRoster: ['sun_sentinel', 'dune_scorpion', 'scarlet_wraith'],
    requiredKeyItemId: 'key_solar_tomb',
    requiredKeyName: 'Güneş Mezarı Anahtarı',
    requiredBossId: null,
    requiredBossName: null,
    requiredPickaxePower: 0,
    requiresOuterRealms: true,
    requirementLabel: 'Dış Diyarlar Açık + Güneş Mezarı Anahtarı',
  }),
]);

export const BIOME_DUNGEON_IDS: readonly BiomeDungeonId[] = Object.freeze(
  BIOME_DUNGEON_DEFINITIONS.map((d) => d.id)
);

const DUNGEON_BY_ID = new Map<BiomeDungeonId, BiomeDungeonDefinition>(
  BIOME_DUNGEON_DEFINITIONS.map((d) => [d.id, d])
);

const RELIC_TO_DUNGEON = new Map<string, BiomeDungeonDefinition>();
const KEY_TO_DUNGEON = new Map<string, BiomeDungeonDefinition>();
const MINIBOSS_TO_DUNGEON = new Map<string, BiomeDungeonDefinition>();

for (const def of BIOME_DUNGEON_DEFINITIONS) {
  for (const relicId of def.relicItemIds) {
    RELIC_TO_DUNGEON.set(relicId, def);
  }
  if (def.requiredKeyItemId) {
    KEY_TO_DUNGEON.set(def.requiredKeyItemId, def);
  }
  MINIBOSS_TO_DUNGEON.set(def.miniBossEnemyId, def);
}

export const ALL_DUNGEON_RELIC_IDS: readonly string[] = Object.freeze(
  BIOME_DUNGEON_DEFINITIONS.flatMap((d) => d.relicItemIds)
);

export const ALL_DUNGEON_KEY_IDS: readonly string[] = Object.freeze(
  BIOME_DUNGEON_DEFINITIONS.map((d) => d.requiredKeyItemId).filter(
    (id): id is string => typeof id === 'string'
  )
);

export function getBiomeDungeonDefinition(id: BiomeDungeonId): BiomeDungeonDefinition {
  const found = DUNGEON_BY_ID.get(id);
  if (!found) {
    return BIOME_DUNGEON_DEFINITIONS[0];
  }
  return found;
}

export function getBiomeDungeonByMiniBossId(enemyId: string): BiomeDungeonDefinition | undefined {
  return MINIBOSS_TO_DUNGEON.get(enemyId);
}

export function isDungeonRelicItem(itemId: string): boolean {
  return RELIC_TO_DUNGEON.has(itemId);
}

export function getDungeonRelicSourceName(itemId: string): string | null {
  return RELIC_TO_DUNGEON.get(itemId)?.name ?? null;
}

export function getDungeonKeyTargetName(itemId: string): string | null {
  return KEY_TO_DUNGEON.get(itemId)?.name ?? null;
}

export interface DungeonUnlockContext {
  readonly pickaxePower: number;
  readonly defeatedBossIds: readonly string[];
  readonly outerRealmsUnlocked: boolean;
  readonly hasItem: (itemId: string) => boolean;
}

export interface DungeonUnlockCheckResult {
  readonly allowed: boolean;
  readonly consumedKeyItemId: string | null;
  readonly reason: string;
  readonly requirementLabel: string;
}

export function canUnlockBiomeDungeon(
  dungeonId: BiomeDungeonId,
  ctx: DungeonUnlockContext
): DungeonUnlockCheckResult {
  const def = getBiomeDungeonDefinition(dungeonId);
  const defeatedSet = new Set(ctx.defeatedBossIds);

  if (def.requiresOuterRealms && !ctx.outerRealmsUnlocked) {
    return {
      allowed: false,
      consumedKeyItemId: null,
      reason: `🔒 ${def.name} mühürlü: Önce Kadim Sınır Kalkanını kırıp Dış Diyarları açmalısın!`,
      requirementLabel: def.requirementLabel,
    };
  }

  if (def.requiredPickaxePower > 0 && ctx.pickaxePower < def.requiredPickaxePower) {
    return {
      allowed: false,
      consumedKeyItemId: null,
      reason: `🔒 ${def.name} mühürlü: En az ${def.requiredPickaxePower} Kazma Gücü (Demir Kazma+) gerekli!`,
      requirementLabel: def.requirementLabel,
    };
  }

  if (def.requiredBossId && !defeatedSet.has(def.requiredBossId)) {
    return {
      allowed: false,
      consumedKeyItemId: null,
      reason: `🔒 ${def.name} mühürlü: Önce ${def.requiredBossName ?? def.requiredBossId} yenilmeli!`,
      requirementLabel: def.requirementLabel,
    };
  }

  if (def.requiredKeyItemId && !ctx.hasItem(def.requiredKeyItemId)) {
    return {
      allowed: false,
      consumedKeyItemId: null,
      reason: `🔒 ${def.name} mühürlü: ${def.requiredKeyName ?? def.requiredKeyItemId} gerekli!`,
      requirementLabel: def.requirementLabel,
    };
  }

  return {
    allowed: true,
    consumedKeyItemId: def.requiredKeyItemId,
    reason: `🏛 ${def.name} Mührü Açıldı!`,
    requirementLabel: def.requirementLabel,
  };
}

export interface DungeonMineCheckResult {
  readonly allowed: boolean;
  readonly dungeonId?: BiomeDungeonId;
  readonly reason?: string;
}

/**
 * Prevents tunneling around locked biome dungeon gates by protecting all tiles
 * inside a locked dungeon's bounding box (including its 2-tile outer shell).
 */
export function canMineDungeonTile(
  tileX: number,
  tileY: number,
  biomeDungeons: readonly BiomeDungeonMeta[],
  unlockedDungeonIds: readonly BiomeDungeonId[] | ReadonlySet<BiomeDungeonId>
): DungeonMineCheckResult {
  const unlockedSet =
    unlockedDungeonIds instanceof Set
      ? unlockedDungeonIds
      : new Set<BiomeDungeonId>(unlockedDungeonIds);

  for (const dungeon of biomeDungeons) {
    if (unlockedSet.has(dungeon.id)) {
      continue;
    }
    const b = dungeon.bounds;
    if (
      tileX >= b.x &&
      tileX < b.x + b.width &&
      tileY >= b.y &&
      tileY < b.y + b.height
    ) {
      return {
        allowed: false,
        dungeonId: dungeon.id,
        reason: '🔒 Zindan Mühürlü: Önce giriş koşulunu sağla!',
      };
    }
  }
  return { allowed: true };
}

export interface BiomeDungeonCorridorEdge {
  readonly fromRoomId: string;
  readonly toRoomId: string;
  readonly startX: number;
  readonly startY: number;
  readonly elbowX: number;
  readonly elbowY: number;
  readonly endX: number;
  readonly endY: number;
  readonly hasVerticalShaft: boolean;
}

export interface BiomeDungeonRoomGraph {
  readonly dungeonId: BiomeDungeonId;
  readonly direction: 1 | -1;
  readonly rooms: readonly BiomeDungeonRoomData[];
  readonly edges: readonly BiomeDungeonCorridorEdge[];
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly entranceTile: TileCoord;
  readonly exteriorOpeningSide: 'left' | 'right';
  readonly sealGateTiles: readonly TileCoord[];
  readonly altarTile: TileCoord;
  readonly treasureChestTiles: readonly TileCoord[];
  readonly arenaChestTile: TileCoord;
  readonly enemySpawns: ReadonlyArray<{
    readonly roomId: string;
    readonly enemyId: string;
    readonly tileX: number;
    readonly tileY: number;
  }>;
  readonly layoutSignature: string;
}

function hashStringSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

interface MutableRoomRect {
  id: string;
  role: BiomeDungeonRoomRole;
  x: number;
  y: number;
  width: number;
  height: number;
  parentId: string | null;
}

function rectsOverlap(a: MutableRoomRect, b: MutableRoomRect, pad: number): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    b.x + b.width + pad <= a.x ||
    a.y + a.height + pad <= b.y ||
    b.y + b.height + pad <= a.y
  );
}

/**
 * Pure deterministic procedural room-graph generator (6–9 rooms):
 * - Entrance Hall with vestibule & 3-tile vertical DUNGEON_SEAL_GATE
 * - 3–5 main-path rooms (corridor / vertical shaft / trap / combat) stepping across
 *   varying widths, heights, horizontal directions, and vertical elevations
 * - 1–2 branching side rooms including a guaranteed hidden 'treasure' vault
 * - 1 large final 'miniboss_arena' containing the Mini-Boss Altar & Reward Chest
 * Layout varies genuinely across both world seeds and biomes.
 */
export function generateBiomeDungeonRoomGraph(
  def: BiomeDungeonDefinition,
  anchorX: number,
  anchorY: number,
  seed: number
): BiomeDungeonRoomGraph {
  const biomeHash = hashStringSeed(def.id);
  const rng = new PRNG((seed ^ biomeHash ^ 0x51a7b3d1) >>> 0);

  // Direction varies by seed + biome (leftward or rightward branching)
  const direction: 1 | -1 = rng.nextFloat() < 0.5 ? 1 : -1;
  const totalRooms = rng.nextInt(6, 9); // Guaranteed 6..9 rooms

  const rooms: MutableRoomRect[] = [];
  const edges: BiomeDungeonCorridorEdge[] = [];

  // Room 0: Entrance Hall (wide enough for exterior vestibule + seal gate divider + interior landing)
  const entranceW = rng.nextInt(13, 15);
  const entranceH = rng.nextInt(6, 7);
  const entrance: MutableRoomRect = {
    id: `${def.id}_r0`,
    role: 'entrance',
    x: anchorX,
    y: anchorY,
    width: entranceW,
    height: entranceH,
    parentId: null,
  };
  rooms.push(entrance);

  // Reserve 1 room for entrance, 1 for hidden treasure branch, 1 for final miniboss arena.
  // Remaining rooms split between main spine (3..4) and optional extra side branch (0..2).
  const remaining = totalRooms - 3; // 3..6
  const mainSpineCount = Math.min(4, Math.max(3, Math.ceil(remaining * 0.72)));
  const extraBranchCount = Math.max(0, remaining - mainSpineCount);

  // Choose which main-spine index becomes the mandatory trap room
  const trapSpineIdx = rng.nextInt(0, mainSpineCount - 1);

  let prev = entrance;
  const spineRooms: MutableRoomRect[] = [];

  for (let i = 0; i < mainSpineCount; i += 1) {
    const isTrap = i === trapSpineIdx;
    const isShaftStep = !isTrap && (i % 2 === 1 || rng.nextFloat() < 0.45);
    const role: BiomeDungeonRoomRole = isTrap
      ? 'trap'
      : isShaftStep
        ? 'shaft'
        : i === mainSpineCount - 1
          ? 'combat'
          : rng.nextFloat() < 0.55
            ? 'combat'
            : 'corridor';

    const roomW = isTrap
      ? rng.nextInt(13, 16)
      : role === 'shaft'
        ? rng.nextInt(9, 12)
        : rng.nextInt(10, 15);
    const roomH = role === 'shaft' ? rng.nextInt(8, 10) : rng.nextInt(6, 8);

    const gapX = rng.nextInt(3, 5);
    // Vertical stepping: mix descent and subtle climbs so layouts are organic multi-tier graphs
    let deltaY = 0;
    if (role === 'shaft') {
      deltaY = rng.nextInt(5, 8); // Distinct vertical drop shaft
    } else if (i === 0) {
      deltaY = rng.nextInt(-2, 3);
    } else {
      deltaY = rng.nextFloat() < 0.65 ? rng.nextInt(2, 5) : rng.nextInt(-3, 1);
    }

    const nextX = direction === 1 ? prev.x + prev.width + gapX : prev.x - gapX - roomW;
    const nextY = prev.y + deltaY;

    const candidate: MutableRoomRect = {
      id: `${def.id}_r${rooms.length}`,
      role,
      x: nextX,
      y: nextY,
      width: roomW,
      height: roomH,
      parentId: prev.id,
    };

    // Guard against accidental overlap by nudging downward if needed
    let guard = 0;
    while (guard < 8 && rooms.some((r) => rectsOverlap(candidate, r, 2))) {
      candidate.y += 4;
      guard += 1;
    }

    rooms.push(candidate);
    spineRooms.push(candidate);
    edges.push(buildCorridorEdge(prev, candidate));
    prev = candidate;
  }

  // Final Mini-Boss Arena connected to the end of the main spine
  const arenaW = rng.nextInt(17, 21);
  const arenaH = rng.nextInt(9, 11);
  const arenaGapX = rng.nextInt(3, 5);
  const arenaDeltaY = rng.nextInt(-1, 3);
  const arena: MutableRoomRect = {
    id: `${def.id}_r${rooms.length}`,
    role: 'miniboss_arena',
    x: direction === 1 ? prev.x + prev.width + arenaGapX : prev.x - arenaGapX - arenaW,
    y: prev.y + arenaDeltaY,
    width: arenaW,
    height: arenaH,
    parentId: prev.id,
  };
  let arenaGuard = 0;
  while (arenaGuard < 8 && rooms.some((r) => rectsOverlap(arena, r, 2))) {
    arena.y += 4;
    arenaGuard += 1;
  }
  rooms.push(arena);
  edges.push(buildCorridorEdge(prev, arena));

  // Mandatory Hidden Side Treasure Room branching vertically off a mid-spine room
  const branchHostIdx = rng.nextInt(0, Math.max(0, spineRooms.length - 1));
  const treasureHost = spineRooms[branchHostIdx] ?? prev;
  const treasureW = rng.nextInt(9, 12);
  const treasureH = rng.nextInt(6, 7);
  const preferAbove = rng.nextFloat() < 0.5;
  const treasureRoom = placeBranchRoom(
    `${def.id}_r${rooms.length}`,
    'treasure',
    treasureHost,
    treasureW,
    treasureH,
    preferAbove ? -1 : 1,
    rooms,
    rng
  );
  rooms.push(treasureRoom);
  edges.push(buildCorridorEdge(treasureHost, treasureRoom));

  // Optional Extra Side Branch Rooms (when totalRooms >= 7)
  for (let b = 0; b < extraBranchCount; b += 1) {
    const host = spineRooms[(branchHostIdx + b + 1) % spineRooms.length] ?? treasureHost;
    const branchRole: BiomeDungeonRoomRole = b % 2 === 0 ? 'combat' : 'corridor';
    const bW = rng.nextInt(9, 12);
    const bH = rng.nextInt(6, 7);
    const verticalDir: -1 | 1 = b % 2 === 0 ? 1 : -1;
    const branchRoom = placeBranchRoom(
      `${def.id}_r${rooms.length}`,
      branchRole,
      host,
      bW,
      bH,
      verticalDir,
      rooms,
      rng
    );
    rooms.push(branchRoom);
    edges.push(buildCorridorEdge(host, branchRoom));
  }

  // Compute tight overall bounds with a 2-tile outer shell padding
  const SHELL_PAD = 2;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width - 1 > maxX) maxX = r.x + r.width - 1;
    if (r.y + r.height - 1 > maxY) maxY = r.y + r.height - 1;
  }
  for (const e of edges) {
    const xs = [e.startX, e.elbowX, e.endX];
    const ys = [e.startY, e.elbowY, e.endY];
    for (const px of xs) {
      if (px - 1 < minX) minX = px - 1;
      if (px + 1 > maxX) maxX = px + 1;
    }
    for (const py of ys) {
      if (py - 2 < minY) minY = py - 2;
      if (py + 1 > maxY) maxY = py + 1;
    }
  }

  const bounds = {
    x: minX - SHELL_PAD,
    y: minY - SHELL_PAD,
    width: maxX - minX + 1 + SHELL_PAD * 2,
    height: maxY - minY + 1 + SHELL_PAD * 2,
  };

  // Entrance vestibule & 3-tile vertical DUNGEON_SEAL_GATE separating exterior from interior
  const exteriorOpeningSide: 'left' | 'right' = direction === 1 ? 'left' : 'right';
  const entranceFloorY = entrance.y + entrance.height - 1;
  const gateX =
    direction === 1 ? entrance.x + 5 : entrance.x + entrance.width - 6;
  const entranceTile: TileCoord = {
    x: direction === 1 ? entrance.x + 2 : entrance.x + entrance.width - 3,
    y: entranceFloorY,
  };
  const sealGateTiles: TileCoord[] = [
    { x: gateX, y: entranceFloorY - 2 },
    { x: gateX, y: entranceFloorY - 1 },
    { x: gateX, y: entranceFloorY },
  ];

  // Mini-Boss Altar centered in Arena + Arena Reward Chest at far wall
  const arenaFloorY = arena.y + arena.height - 1;
  const altarTile: TileCoord = {
    x: arena.x + Math.floor(arena.width / 2),
    y: arenaFloorY,
  };
  const arenaChestTile: TileCoord = {
    x: direction === 1 ? arena.x + arena.width - 3 : arena.x + 2,
    y: arenaFloorY,
  };

  // Treasure Room Chest centered on treasure room floor
  const treasureChestTiles: TileCoord[] = [
    {
      x: treasureRoom.x + Math.floor(treasureRoom.width / 2),
      y: treasureRoom.y + treasureRoom.height - 1,
    },
  ];

  // Populate room enemies (1–2 per combat/corridor/shaft/trap room)
  const enemySpawns: Array<{
    readonly roomId: string;
    readonly enemyId: string;
    readonly tileX: number;
    readonly tileY: number;
  }> = [];
  for (let i = 0; i < rooms.length; i += 1) {
    const r = rooms[i];
    if (r.role === 'entrance' || r.role === 'miniboss_arena' || r.role === 'treasure') {
      continue;
    }
    const count = r.role === 'combat' ? 2 : 1;
    for (let s = 0; s < count; s += 1) {
      const enemyId = def.roomEnemyRoster[(i + s) % def.roomEnemyRoster.length];
      const frac = count === 1 ? 0.5 : s === 0 ? 0.35 : 0.68;
      const sx = Math.max(r.x + 1, Math.min(r.x + r.width - 2, r.x + Math.floor(r.width * frac)));
      const sy = r.y + r.height - 1;
      enemySpawns.push({
        roomId: r.id,
        enemyId,
        tileX: sx,
        tileY: sy,
      });
    }
  }

  const finalRooms: BiomeDungeonRoomData[] = rooms.map((r) => ({
    id: r.id,
    role: r.role,
    x: r.x,
    y: r.y,
    width: r.width,
    height: r.height,
    centerX: r.x + Math.floor(r.width / 2),
    centerY: r.y + r.height - 2,
    connectedTo: edges
      .filter((e) => e.fromRoomId === r.id || e.toRoomId === r.id)
      .map((e) => (e.fromRoomId === r.id ? e.toRoomId : e.fromRoomId)),
  }));

  const layoutSignature = finalRooms
    .map((r) => `${r.role}:${r.width}x${r.height}@${r.x - anchorX},${r.y - anchorY}`)
    .join('|');

  return {
    dungeonId: def.id,
    direction,
    rooms: finalRooms,
    edges,
    bounds,
    entranceTile,
    exteriorOpeningSide,
    sealGateTiles,
    altarTile,
    treasureChestTiles,
    arenaChestTile,
    enemySpawns,
    layoutSignature,
  };
}

function buildCorridorEdge(
  from: MutableRoomRect,
  to: MutableRoomRect
): BiomeDungeonCorridorEdge {
  const fromCenterX = from.x + Math.floor(from.width / 2);
  const fromFloorY = from.y + from.height - 1;
  const toCenterX = to.x + Math.floor(to.width / 2);
  const toFloorY = to.y + to.height - 1;

  // Pick horizontal exit side toward target
  let startX = fromCenterX;
  let endX = toCenterX;
  if (to.x >= from.x + from.width) {
    startX = from.x + from.width - 1;
    endX = to.x;
  } else if (from.x >= to.x + to.width) {
    startX = from.x;
    endX = to.x + to.width - 1;
  }

  const elbowX = Math.floor((startX + endX) / 2);
  const elbowY = fromFloorY;
  return {
    fromRoomId: from.id,
    toRoomId: to.id,
    startX,
    startY: fromFloorY,
    elbowX,
    elbowY,
    endX,
    endY: toFloorY,
    hasVerticalShaft: Math.abs(toFloorY - fromFloorY) >= 2,
  };
}

function placeBranchRoom(
  id: string,
  role: BiomeDungeonRoomRole,
  host: MutableRoomRect,
  width: number,
  height: number,
  verticalDir: -1 | 1,
  existing: readonly MutableRoomRect[],
  rng: PRNG
): MutableRoomRect {
  const xOffset = rng.nextInt(-2, 2);
  const baseX = host.x + Math.floor((host.width - width) / 2) + xOffset;
  const gapY = rng.nextInt(3, 5);
  const tryDirs: ReadonlyArray<-1 | 1> = verticalDir === -1 ? [-1, 1] : [1, -1];

  for (const dir of tryDirs) {
    for (let step = 0; step < 5; step += 1) {
      const y =
        dir === -1
          ? host.y - gapY - height - step * 4
          : host.y + host.height + gapY + step * 4;
      const cand: MutableRoomRect = {
        id,
        role,
        x: baseX + (step % 2 === 0 ? 0 : step * 3),
        y,
        width,
        height,
        parentId: host.id,
      };
      if (!existing.some((r) => rectsOverlap(cand, r, 2))) {
        return cand;
      }
    }
  }

  // Fallback safely below all existing rooms
  const lowestY = existing.reduce((max, r) => Math.max(max, r.y + r.height), host.y + host.height);
  return {
    id,
    role,
    x: baseX,
    y: lowestY + 4,
    width,
    height,
    parentId: host.id,
  };
}

export function createDefaultDungeonProgress(): BiomeDungeonProgressSaveData {
  return {
    unlockedDungeonIds: [],
    clearedMiniBossIds: [],
    discoveredDungeonIds: [],
    openedChestKeys: [],
  };
}

const VALID_BIOME_DUNGEON_ID_SET = new Set<string>(BIOME_DUNGEON_IDS);

export function normalizeDungeonProgress(
  raw: unknown
): BiomeDungeonProgressSaveData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultDungeonProgress();
  }
  const rec = raw as Record<string, unknown>;
  const filterDungeonIds = (val: unknown): BiomeDungeonId[] => {
    if (!Array.isArray(val)) return [];
    const seen = new Set<BiomeDungeonId>();
    for (const item of val) {
      if (typeof item === 'string' && VALID_BIOME_DUNGEON_ID_SET.has(item)) {
        seen.add(item as BiomeDungeonId);
      }
    }
    return Array.from(seen);
  };
  const filterStrings = (val: unknown): string[] => {
    if (!Array.isArray(val)) return [];
    const seen = new Set<string>();
    for (const item of val) {
      if (typeof item === 'string' && item.trim().length > 0) {
        seen.add(item);
      }
    }
    return Array.from(seen);
  };

  return {
    unlockedDungeonIds: filterDungeonIds(rec.unlockedDungeonIds),
    clearedMiniBossIds: filterStrings(rec.clearedMiniBossIds),
    discoveredDungeonIds: filterDungeonIds(rec.discoveredDungeonIds),
    openedChestKeys: filterStrings(rec.openedChestKeys),
  };
}
