import { BLOCK_ID, getBlockById } from '../data/BlockRegistry';
import { getBiomeByNumericId } from '../data/ElementRegistry';
import {
  ELITE_DAY_CHANCE,
  ELITE_NIGHT_CHANCE,
  getAllEnemies,
} from '../data/EnemyRegistry';
import type { BiomeId, EnemyData, WorldLayer } from '../data/types';
import {
  NEUTRAL_EVENT_SPAWN_MODIFIERS,
  type WorldEventSpawnModifiers,
} from './worldEventLogic';

export const ENEMY_POOL_CAPACITY = 24;
export const STARTER_FOREST_DAY_MAX_ACTIVE = 3;
export const STARTER_FOREST_NIGHT_MAX_ACTIVE = 5;
export const DAY_MAX_ACTIVE_ENEMIES = 4;
export const NIGHT_MAX_ACTIVE_ENEMIES = 6;
export const UNDERGROUND_MAX_ACTIVE_ENEMIES = 8;
export const DAY_SPAWN_INTERVAL_MS = 10000;
export const NIGHT_SPAWN_INTERVAL_MS = 6500;
export const UNDERGROUND_SPAWN_INTERVAL_MS = 4200;
export const POST_KILL_SPAWN_GRACE_MS = 4500;
export const SAFE_BASE_BLOCK_LIGHT_THRESHOLD = 8;
export const SPAWN_SAFE_ZONE_DAY_RADIUS_TILES = 38;
export const SPAWN_SAFE_ZONE_NIGHT_RADIUS_TILES = 22;
export const NPC_SAFE_SETTLEMENT_RADIUS_TILES = 35;
export const NPC_HARD_BLOCK_RADIUS_TILES = 22;
export const MIN_PLAYER_SPAWN_DISTANCE_TILES = 22;
export const SPAWN_RING_MIN_MARGIN_TILES = 4;
export const SPAWN_RING_MAX_MARGIN_TILES = 16;
export const ELITE_MIN_PLAYER_LEVEL = 6;
export const MAX_ACTIVE_ELITES = 1;
export const FAIR_ELITE_DAY_CHANCE = 0.06;
export const FAIR_ELITE_NIGHT_CHANCE = 0.08;

export interface NpcHomePoint {
  readonly tileX: number;
  readonly tileY: number;
}

export interface TileRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface SpawnWorldReader {
  readonly width: number;
  readonly height: number;
  inBounds(x: number, y: number): boolean;
  getFg(x: number, y: number): number;
  getBg(x: number, y: number): number;
  getBlockLight(x: number, y: number): number;
  getBiomeId(x: number, y: number): number;
  getLayerAtY(y: number): WorldLayer;
}

export interface SpawnTileCandidate {
  readonly tileX: number;
  readonly tileY: number;
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
}

export type SafeZoneReason = 'none' | 'spawn_day' | 'spawn_night' | 'npc_town';

export interface SafeZoneSuppressionInput {
  readonly tileX: number;
  readonly tileY: number;
  readonly spawnTile: { readonly x: number; readonly y: number } | null;
  readonly npcHomes: readonly NpcHomePoint[];
  readonly isNight: boolean;
  readonly isWorldEventActive?: boolean;
}

export interface SafeZoneSuppressionResult {
  readonly isSafeZone: boolean;
  readonly reason: SafeZoneReason;
  readonly blocked: boolean;
  readonly spawnRateMultiplier: number;
  readonly maxActiveCap: number | null;
  readonly forceWeakSlimeOnly: boolean;
  readonly nearSpawnTile: boolean;
}

export interface SpawnContext {
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly isNight: boolean;
  readonly isDungeon?: boolean;
  readonly eventModifiers?: WorldEventSpawnModifiers;
}

export interface EliteEligibilityContext {
  readonly biomeId: BiomeId;
  readonly isNight: boolean;
  readonly playerLevel: number;
  readonly nearSpawnTile: boolean;
  readonly activeEliteCount: number;
}

/**
 * v2.4.0 Safe-Zone Suppression (Starter Spawn + NPC Settlement Towns):
 * - World spawnTile (±38 tiles) during day: -85% spawn rate, max 2 weak slimes only.
 * - World spawnTile (22 tile radius) during night: zero normal spawns.
 * - Housed NPC homes (35 tile radius): hard-block within 22 tiles, strong suppression (-88%, cap 1) up to 35 tiles.
 * - Active major world events (Blood Moon / Storms) relax town & spawn suppression.
 */
export function computeSafeZoneSuppression(
  input: SafeZoneSuppressionInput
): SafeZoneSuppressionResult {
  const nearSpawnDay =
    input.spawnTile !== null &&
    Math.abs(input.tileX - input.spawnTile.x) <= SPAWN_SAFE_ZONE_DAY_RADIUS_TILES &&
    Math.abs(input.tileY - input.spawnTile.y) <= 28;
  const distToSpawn =
    input.spawnTile !== null
      ? Math.hypot(input.tileX - input.spawnTile.x, input.tileY - input.spawnTile.y)
      : Infinity;
  const nearSpawnNight = distToSpawn <= SPAWN_SAFE_ZONE_NIGHT_RADIUS_TILES;
  const nearSpawnTile = nearSpawnDay || nearSpawnNight;

  if (input.isWorldEventActive) {
    return {
      isSafeZone: false,
      reason: 'none',
      blocked: false,
      spawnRateMultiplier: 1,
      maxActiveCap: null,
      forceWeakSlimeOnly: false,
      nearSpawnTile,
    };
  }

  // Terraria-style NPC town safety (35 tile radius around any active housed NPC home)
  let minNpcDist = Infinity;
  for (let i = 0; i < input.npcHomes.length; i += 1) {
    const home = input.npcHomes[i];
    const d = Math.hypot(input.tileX - home.tileX, input.tileY - home.tileY);
    if (d < minNpcDist) {
      minNpcDist = d;
    }
  }
  if (minNpcDist <= NPC_HARD_BLOCK_RADIUS_TILES) {
    return {
      isSafeZone: true,
      reason: 'npc_town',
      blocked: true,
      spawnRateMultiplier: 0,
      maxActiveCap: 0,
      forceWeakSlimeOnly: true,
      nearSpawnTile,
    };
  }
  if (minNpcDist <= NPC_SAFE_SETTLEMENT_RADIUS_TILES) {
    return {
      isSafeZone: true,
      reason: 'npc_town',
      blocked: false,
      spawnRateMultiplier: 0.12,
      maxActiveCap: 1,
      forceWeakSlimeOnly: true,
      nearSpawnTile,
    };
  }

  // World spawn point night protection (zero normal spawns within 22 tiles)
  if (input.isNight && nearSpawnNight) {
    return {
      isSafeZone: true,
      reason: 'spawn_night',
      blocked: true,
      spawnRateMultiplier: 0,
      maxActiveCap: 0,
      forceWeakSlimeOnly: false,
      nearSpawnTile: true,
    };
  }

  // World spawn point day sanctuary (±38 tiles: -85% rate, max 2 weak slimes only)
  if (!input.isNight && nearSpawnDay) {
    return {
      isSafeZone: true,
      reason: 'spawn_day',
      blocked: false,
      spawnRateMultiplier: 0.15,
      maxActiveCap: 2,
      forceWeakSlimeOnly: true,
      nearSpawnTile: true,
    };
  }

  return {
    isSafeZone: false,
    reason: 'none',
    blocked: false,
    spawnRateMultiplier: 1,
    maxActiveCap: null,
    forceWeakSlimeOnly: false,
    nearSpawnTile,
  };
}

export function getMaxActiveEnemiesForTime(
  isNight: boolean,
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS
): number {
  const base = isNight ? NIGHT_MAX_ACTIVE_ENEMIES : DAY_MAX_ACTIVE_ENEMIES;
  return Math.min(ENEMY_POOL_CAPACITY, Math.max(1, base + eventModifiers.extraMaxEnemies));
}

/**
 * v2.4.0 Biome/Layer-aware active enemy cap:
 * - Starter Forest Day: max 3 | Starter Forest Night: max 5
 * - Other Surface Biomes Day: max 4 | Night: max 6
 * - Underground / Deep Caverns / Lava World / Dungeons: max 8 (scales modestly with events, <= 24)
 */
export function getContextMaxActiveEnemies(context: SpawnContext): number {
  const mods = context.eventModifiers ?? NEUTRAL_EVENT_SPAWN_MODIFIERS;
  const isUnderground =
    context.isDungeon === true ||
    context.layer === 'underground' ||
    context.layer === 'deep_caverns' ||
    context.layer === 'lava_world';

  let base: number;
  if (isUnderground) {
    base = UNDERGROUND_MAX_ACTIVE_ENEMIES;
  } else if (context.biomeId === 'starter_forest') {
    base = context.isNight ? STARTER_FOREST_NIGHT_MAX_ACTIVE : STARTER_FOREST_DAY_MAX_ACTIVE;
  } else {
    base = context.isNight ? NIGHT_MAX_ACTIVE_ENEMIES : DAY_MAX_ACTIVE_ENEMIES;
  }

  return Math.min(ENEMY_POOL_CAPACITY, Math.max(1, base + mods.extraMaxEnemies));
}

export function getSpawnIntervalMs(
  isNight: boolean,
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS
): number {
  const base = isNight ? NIGHT_SPAWN_INTERVAL_MS : DAY_SPAWN_INTERVAL_MS;
  return Math.max(1200, Math.round(base * eventModifiers.intervalMultiplier));
}

export function getContextSpawnIntervalMs(context: SpawnContext): number {
  const mods = context.eventModifiers ?? NEUTRAL_EVENT_SPAWN_MODIFIERS;
  const isUnderground =
    context.isDungeon === true ||
    context.layer === 'underground' ||
    context.layer === 'deep_caverns' ||
    context.layer === 'lava_world';
  const base = isUnderground
    ? UNDERGROUND_SPAWN_INTERVAL_MS
    : context.isNight
      ? NIGHT_SPAWN_INTERVAL_MS
      : DAY_SPAWN_INTERVAL_MS;
  return Math.max(1200, Math.round(base * mods.intervalMultiplier));
}

/**
 * v2.4.0 Fair Elite Rules:
 * - NEVER spawn Elites in Starter Forest during daytime.
 * - NEVER spawn Elites when player level < 6 or near the world spawn tile.
 * - Cap simultaneous active Elites to max 1.
 */
export function canSpawnEliteEnemy(context: EliteEligibilityContext): boolean {
  if (context.activeEliteCount >= MAX_ACTIVE_ELITES) {
    return false;
  }
  if (context.playerLevel < ELITE_MIN_PLAYER_LEVEL) {
    return false;
  }
  if (context.nearSpawnTile) {
    return false;
  }
  if (context.biomeId === 'starter_forest' && !context.isNight) {
    return false;
  }
  return true;
}

export function getEliteSpawnChance(
  isNight: boolean,
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS,
  difficultyEliteBonus: number = 0,
  context?: EliteEligibilityContext
): number {
  if (context && !canSpawnEliteEnemy(context)) {
    return 0;
  }
  const base = isNight
    ? Math.min(ELITE_NIGHT_CHANCE, FAIR_ELITE_NIGHT_CHANCE)
    : Math.min(ELITE_DAY_CHANCE, FAIR_ELITE_DAY_CHANCE);
  return Math.min(0.45, Math.max(0, base + eventModifiers.eliteChanceBonus + difficultyEliteBonus));
}

export function rollIsElite(
  isNight: boolean,
  randomFn: () => number = Math.random,
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS,
  difficultyEliteBonus: number = 0,
  context?: EliteEligibilityContext
): boolean {
  const chance = getEliteSpawnChance(isNight, eventModifiers, difficultyEliteBonus, context);
  if (chance <= 0) {
    return false;
  }
  return randomFn() < chance;
}

/**
 * Filters a candidate enemy list down to gentle starter slimes for Safe-Zone day ambiance.
 */
export function filterWeakStarterSlimes(candidates: readonly EnemyData[]): readonly EnemyData[] {
  const slimes = candidates.filter(
    (e) => e.id === 'forest_slime' || e.id.endsWith('_slime') || e.maxHp <= 35
  );
  if (slimes.length > 0) {
    return slimes;
  }
  if (candidates.length === 0) {
    return [];
  }
  let weakest = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (candidates[i].maxHp < weakest.maxHp) {
      weakest = candidates[i];
    }
  }
  return [weakest];
}

const BLIZZARD_SURFACE_ENEMY_IDS = new Set<string>([
  'frost_slime',
  'frost_wolf',
  'ice_wraith',
]);

const THUNDERSTORM_SURFACE_ENEMY_IDS = new Set<string>([
  'spark_slime',
  'storm_hawk',
  'volt_sentinel',
]);

/**
 * Filters registered enemies by biome, world layer, day/night condition, optional progress flags,
 * and active world event modifiers (e.g. Blizzard bringing Frost enemies or Thunderstorm bringing Lightning enemies).
 */
export function getEligibleEnemies(
  biomeId: BiomeId,
  layer: WorldLayer,
  isNight: boolean,
  completedProgress: ReadonlySet<string> = new Set<string>(),
  allEnemies: readonly EnemyData[] = getAllEnemies(),
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS
): readonly EnemyData[] {
  const result: EnemyData[] = [];
  const isBlizzardSurface = eventModifiers.boostedElement === 'frost' && layer === 'surface';
  const isThunderstormOpenAir =
    eventModifiers.boostedElement === 'lightning' && (layer === 'surface' || layer === 'sky');

  for (const enemy of allEnemies) {
    const blizzardOverride = isBlizzardSurface && BLIZZARD_SURFACE_ENEMY_IDS.has(enemy.id);
    const thunderstormOverride =
      isThunderstormOpenAir && THUNDERSTORM_SURFACE_ENEMY_IDS.has(enemy.id);

    if (!blizzardOverride && !thunderstormOverride) {
      if (!enemy.spawnBiomes.includes(biomeId)) {
        continue;
      }
      if (!enemy.spawnLayers.includes(layer)) {
        continue;
      }
      if (enemy.timeCondition === 'day' && isNight) {
        continue;
      }
      if (enemy.timeCondition === 'night' && !isNight) {
        continue;
      }
    }
    if (
      typeof enemy.progressRequirement === 'string' &&
      !completedProgress.has(enemy.progressRequirement)
    ) {
      continue;
    }
    result.push(enemy);
  }

  return result;
}

/**
 * Weighted random pick among eligible enemies.
 * During Elemental Storm, enemies matching the storm element receive boosted spawn weight.
 */
export function pickWeightedEnemy(
  candidates: readonly EnemyData[],
  randomFn: () => number = Math.random,
  eventModifiers: WorldEventSpawnModifiers = NEUTRAL_EVENT_SPAWN_MODIFIERS
): EnemyData | null {
  if (candidates.length === 0) {
    return null;
  }

  const getEffectiveWeight = (enemy: EnemyData): number => {
    const base = Math.max(0, enemy.spawnWeight);
    if (
      eventModifiers.boostedElement &&
      enemy.elements.includes(eventModifiers.boostedElement)
    ) {
      return base * eventModifiers.boostedElementWeightMultiplier;
    }
    return base;
  };

  let totalWeight = 0;
  for (const enemy of candidates) {
    totalWeight += getEffectiveWeight(enemy);
  }
  if (totalWeight <= 0) {
    return candidates[0];
  }

  let roll = randomFn() * totalWeight;
  for (const enemy of candidates) {
    roll -= getEffectiveWeight(enemy);
    if (roll <= 0) {
      return enemy;
    }
  }

  return candidates[candidates.length - 1];
}

/**
 * Safe-Base Protection:
 * Returns true if the candidate tile or its immediate 3x3 neighborhood contains a placed background wall
 * (bgWalls > 0 on surface/sky) OR a bright light source (blockLight >= 8, such as a torch).
 * In underground/deep_caverns/lava_world layers, natural rock walls cover every tile, so only
 * torch/lamp illumination (blockLight >= 8) protects a player's subterranean base.
 */
export function isSafeBaseTile(
  world: Pick<SpawnWorldReader, 'inBounds' | 'getBg' | 'getBlockLight'>,
  tileX: number,
  tileY: number,
  layer?: WorldLayer
): boolean {
  const ignoreNaturalBgWalls =
    layer === 'underground' || layer === 'deep_caverns' || layer === 'lava_world';
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cx = tileX + dx;
      const cy = tileY + dy;
      if (!world.inBounds(cx, cy)) {
        continue;
      }
      if (!ignoreNaturalBgWalls && world.getBg(cx, cy) > 0) {
        return true;
      }
      if (world.getBlockLight(cx, cy) >= SAFE_BASE_BLOCK_LIGHT_THRESHOLD) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Settlement Safe-Zone Protection (upgraded to 35-tile Terraria town radius in v2.4.0):
 * Suppresses normal enemy spawns within radiusTiles of any housed NPC home tile.
 */
export function isWithinSettlementSafeZone(
  tileX: number,
  tileY: number,
  npcHomes: readonly NpcHomePoint[],
  radiusTiles: number = NPC_SAFE_SETTLEMENT_RADIUS_TILES
): boolean {
  if (npcHomes.length === 0 || radiusTiles <= 0) {
    return false;
  }
  const radiusSq = radiusTiles * radiusTiles;
  for (let i = 0; i < npcHomes.length; i += 1) {
    const home = npcHomes[i];
    const dx = tileX - home.tileX;
    const dy = tileY - home.tileY;
    if (dx * dx + dy * dy <= radiusSq) {
      return true;
    }
  }
  return false;
}

/**
 * Ensures ambient enemy spawns stay at least minDistanceTiles (20-24 tiles) away from the player.
 */
export function isFarEnoughFromPlayer(
  tileX: number,
  tileY: number,
  playerTileX: number,
  playerTileY: number,
  minDistanceTiles: number = MIN_PLAYER_SPAWN_DISTANCE_TILES
): boolean {
  const dx = tileX - playerTileX;
  const dy = tileY - playerTileY;
  return dx * dx + dy * dy >= minDistanceTiles * minDistanceTiles;
}

/**
 * Ensures spawns occur strictly outside the visible camera viewport (at least minMargin tiles outside)
 * and within maxMargin tiles so enemies approach naturally instead of popping in mid-screen.
 */
export function isTileOutsideViewportRing(
  tileX: number,
  tileY: number,
  cameraRect: TileRect,
  minMargin: number = SPAWN_RING_MIN_MARGIN_TILES,
  maxMargin: number = SPAWN_RING_MAX_MARGIN_TILES
): boolean {
  const insideInnerBox =
    tileX >= cameraRect.left - minMargin &&
    tileX <= cameraRect.right + minMargin &&
    tileY >= cameraRect.top - minMargin &&
    tileY <= cameraRect.bottom + minMargin;

  if (insideInnerBox) {
    return false;
  }

  const insideOuterBox =
    tileX >= cameraRect.left - maxMargin &&
    tileX <= cameraRect.right + maxMargin &&
    tileY >= cameraRect.top - maxMargin &&
    tileY <= cameraRect.bottom + maxMargin;

  return insideOuterBox;
}

function isSolidTileAt(world: SpawnWorldReader, tx: number, ty: number): boolean {
  if (!world.inBounds(tx, ty)) {
    return true;
  }
  return getBlockById(world.getFg(tx, ty))?.solid ?? false;
}

function isEmptyNonLiquidAt(world: SpawnWorldReader, tx: number, ty: number): boolean {
  if (!world.inBounds(tx, ty)) {
    return false;
  }
  const blockId = world.getFg(tx, ty);
  if (
    blockId === BLOCK_ID.WATER ||
    blockId === BLOCK_ID.LAVA ||
    blockId === BLOCK_ID.ETHER_POOL_BLOCK
  ) {
    return false;
  }
  const block = getBlockById(blockId);
  return !(block?.solid ?? false);
}

/**
 * Checks whether (tileX, tileY) is a physically valid ground or flying spawn position
 * (ignoring viewport ring, useful for both ring spawning and unit testing).
 */
export function isValidSpawnPosition(
  world: SpawnWorldReader,
  tileX: number,
  tileY: number,
  isFlying: boolean,
  npcHomes: readonly NpcHomePoint[] = []
): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }
  const layer = world.getLayerAtY(tileY);
  if (isSafeBaseTile(world, tileX, tileY, layer)) {
    return false;
  }
  if (isWithinSettlementSafeZone(tileX, tileY, npcHomes)) {
    return false;
  }

  if (isFlying) {
    // Open 2x2 air pocket
    return (
      isEmptyNonLiquidAt(world, tileX, tileY) &&
      isEmptyNonLiquidAt(world, tileX, tileY - 1) &&
      isEmptyNonLiquidAt(world, tileX + 1, tileY) &&
      isEmptyNonLiquidAt(world, tileX - 1, tileY)
    );
  }

  // Ground enemy: solid block underfoot at (tileX, tileY + 1) and 2 clear tiles above
  return (
    isSolidTileAt(world, tileX, tileY + 1) &&
    isEmptyNonLiquidAt(world, tileX, tileY) &&
    isEmptyNonLiquidAt(world, tileX, tileY - 1)
  );
}

/**
 * Attempts to find a valid spawn tile in the out-of-viewport ring (left or right side of camera),
 * strictly enforcing >= 20-24 tiles minimum distance from the player when playerTile is provided.
 */
export function findValidSpawnTileInRing(
  world: SpawnWorldReader,
  cameraRect: TileRect,
  isFlying: boolean,
  randomFn: () => number = Math.random,
  maxAttempts: number = 24,
  npcHomes: readonly NpcHomePoint[] = [],
  playerTile?: { readonly tileX: number; readonly tileY: number },
  minPlayerDistanceTiles: number = MIN_PLAYER_SPAWN_DISTANCE_TILES,
  playableTileBounds?: { readonly minTileX: number; readonly maxTileX: number }
): SpawnTileCandidate | null {
  const minX = Math.max(2, playableTileBounds ? playableTileBounds.minTileX + 2 : 2);
  const maxX = Math.min(
    world.width - 3,
    playableTileBounds ? playableTileBounds.maxTileX - 3 : world.width - 3
  );
  if (maxX <= minX) {
    return null;
  }
  const minY = 2;
  const maxY = world.height - 3;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const spawnRight = randomFn() >= 0.5;
    const span = SPAWN_RING_MAX_MARGIN_TILES - SPAWN_RING_MIN_MARGIN_TILES;
    const offset = SPAWN_RING_MIN_MARGIN_TILES + 1 + Math.floor(randomFn() * span);
    const candidateX = Math.max(
      minX,
      Math.min(maxX, spawnRight ? cameraRect.right + offset : cameraRect.left - offset)
    );

    const searchTop = Math.max(minY, cameraRect.top - 6);
    const searchBottom = Math.min(maxY, cameraRect.bottom + 8);
    if (searchBottom <= searchTop) {
      continue;
    }

    if (isFlying) {
      const candidateY =
        searchTop + Math.floor(randomFn() * Math.max(1, searchBottom - searchTop));
      if (
        isTileOutsideViewportRing(candidateX, candidateY, cameraRect) &&
        (!playerTile ||
          isFarEnoughFromPlayer(
            candidateX,
            candidateY,
            playerTile.tileX,
            playerTile.tileY,
            minPlayerDistanceTiles
          )) &&
        isValidSpawnPosition(world, candidateX, candidateY, true, npcHomes)
      ) {
        const biomeId = getBiomeByNumericId(world.getBiomeId(candidateX, candidateY)).id;
        return {
          tileX: candidateX,
          tileY: candidateY,
          biomeId,
          layer: world.getLayerAtY(candidateY),
        };
      }
      continue;
    }

    // Scan column downward from searchTop to find first valid ground tile
    for (let y = searchTop; y <= searchBottom; y += 1) {
      if (!isTileOutsideViewportRing(candidateX, y, cameraRect)) {
        continue;
      }
      if (
        playerTile &&
        !isFarEnoughFromPlayer(
          candidateX,
          y,
          playerTile.tileX,
          playerTile.tileY,
          minPlayerDistanceTiles
        )
      ) {
        continue;
      }
      if (isValidSpawnPosition(world, candidateX, y, false, npcHomes)) {
        const biomeId = getBiomeByNumericId(world.getBiomeId(candidateX, y)).id;
        return {
          tileX: candidateX,
          tileY: y,
          biomeId,
          layer: world.getLayerAtY(y),
        };
      }
    }
  }

  return null;
}

export const CAVE_SPAWN_MIN_RADIUS_TILES = 14;
export const CAVE_SPAWN_MAX_RADIUS_TILES = 34;

/**
 * v3.7.2 Smart Cave Pocket Spawner:
 * Searches a 14–34 tile ring around the underground player across multiple Y cave pockets
 * so caves reliably feel alive with bats, skeleton miners, rock beetles, and glow shroom fiends
 * while still protecting torch-lit player bases (blockLight >= 8) and NPC settlements.
 */
export function findValidCaveSpawnTile(
  world: SpawnWorldReader,
  playerTile: { readonly tileX: number; readonly tileY: number },
  isFlying: boolean,
  randomFn: () => number = Math.random,
  maxAttempts: number = 42,
  npcHomes: readonly NpcHomePoint[] = [],
  playableTileBounds?: { readonly minTileX: number; readonly maxTileX: number }
): SpawnTileCandidate | null {
  const minX = Math.max(3, playableTileBounds ? playableTileBounds.minTileX + 3 : 3);
  const maxX = Math.min(
    world.width - 4,
    playableTileBounds ? playableTileBounds.maxTileX - 4 : world.width - 4
  );
  if (maxX <= minX) {
    return null;
  }
  const minY = 3;
  const maxY = world.height - 4;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const angle = randomFn() * Math.PI * 2;
    const dist =
      CAVE_SPAWN_MIN_RADIUS_TILES +
      randomFn() * (CAVE_SPAWN_MAX_RADIUS_TILES - CAVE_SPAWN_MIN_RADIUS_TILES);
    const tx = Math.max(minX, Math.min(maxX, Math.round(playerTile.tileX + Math.cos(angle) * dist)));
    const centerTy = Math.max(
      minY,
      Math.min(maxY, Math.round(playerTile.tileY + Math.sin(angle) * dist * 0.72))
    );
    const layer = world.getLayerAtY(centerTy);
    if (layer === 'sky' || layer === 'surface') {
      continue;
    }

    if (isFlying) {
      if (isValidSpawnPosition(world, tx, centerTy, true, npcHomes)) {
        const biomeId = getBiomeByNumericId(world.getBiomeId(tx, centerTy)).id;
        return { tileX: tx, tileY: centerTy, biomeId, layer };
      }
      continue;
    }

    // Scan a vertical window around centerTy to snap to the nearest valid cave floor
    for (let dy = -5; dy <= 5; dy += 1) {
      const ty = centerTy + dy;
      if (ty < minY || ty > maxY) {
        continue;
      }
      const pocketLayer = world.getLayerAtY(ty);
      if (pocketLayer === 'sky' || pocketLayer === 'surface') {
        continue;
      }
      if (!isFarEnoughFromPlayer(tx, ty, playerTile.tileX, playerTile.tileY, CAVE_SPAWN_MIN_RADIUS_TILES)) {
        continue;
      }
      if (isValidSpawnPosition(world, tx, ty, false, npcHomes)) {
        const biomeId = getBiomeByNumericId(world.getBiomeId(tx, ty)).id;
        return { tileX: tx, tileY: ty, biomeId, layer: pocketLayer };
      }
    }
  }

  return null;
}

/**
 * Finds a nearby safe tile (~7 tiles in front of player) for DevTools summoning.
 */
export function findSafeDevSummonTile(
  world: SpawnWorldReader,
  playerTileX: number,
  playerTileY: number,
  facing: 1 | -1,
  isFlying: boolean,
  preferredDistanceTiles: number = 7
): { readonly tileX: number; readonly tileY: number } {
  const directions: readonly (1 | -1)[] = [facing, facing === 1 ? -1 : 1];

  for (const dir of directions) {
    for (let delta = 0; delta <= 4; delta += 1) {
      const dist = preferredDistanceTiles + (delta % 2 === 0 ? delta / 2 : -Math.ceil(delta / 2));
      const tx = Math.max(2, Math.min(world.width - 3, Math.round(playerTileX + dir * dist)));

      if (isFlying) {
        const ty = Math.max(3, Math.min(world.height - 4, playerTileY - 3));
        if (isEmptyNonLiquidAt(world, tx, ty) && isEmptyNonLiquidAt(world, tx, ty - 1)) {
          return { tileX: tx, tileY: ty };
        }
        continue;
      }

      // Search vertically around playerTileY for ground
      for (let dy = -6; dy <= 8; dy += 1) {
        const ty = playerTileY + dy;
        if (
          ty >= 2 &&
          ty <= world.height - 3 &&
          isSolidTileAt(world, tx, ty + 1) &&
          isEmptyNonLiquidAt(world, tx, ty) &&
          isEmptyNonLiquidAt(world, tx, ty - 1)
        ) {
          return { tileX: tx, tileY: ty };
        }
      }
    }
  }

  return {
    tileX: Math.max(2, Math.min(world.width - 3, playerTileX + facing * preferredDistanceTiles)),
    tileY: Math.max(2, Math.min(world.height - 3, playerTileY - (isFlying ? 3 : 1))),
  };
}
