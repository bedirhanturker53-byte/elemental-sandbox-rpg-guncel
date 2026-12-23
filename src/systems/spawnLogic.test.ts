import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { getBiomeById } from '../data/ElementRegistry';
import {
  ELITE_DAY_CHANCE,
  ELITE_NIGHT_CHANCE,
  getAllEnemies,
} from '../data/EnemyRegistry';
import type { WorldLayer } from '../data/types';
import {
  canSpawnEliteEnemy,
  computeSafeZoneSuppression,
  DAY_MAX_ACTIVE_ENEMIES,
  DAY_SPAWN_INTERVAL_MS,
  ELITE_MIN_PLAYER_LEVEL,
  FAIR_ELITE_DAY_CHANCE,
  FAIR_ELITE_NIGHT_CHANCE,
  CAVE_SPAWN_MAX_RADIUS_TILES,
  CAVE_SPAWN_MIN_RADIUS_TILES,
  filterWeakStarterSlimes,
  findValidCaveSpawnTile,
  findValidSpawnTileInRing,
  getContextMaxActiveEnemies,
  getContextSpawnIntervalMs,
  getEligibleEnemies,
  getEliteSpawnChance,
  getMaxActiveEnemiesForTime,
  getSpawnIntervalMs,
  isFarEnoughFromPlayer,
  isSafeBaseTile,
  isTileOutsideViewportRing,
  isValidSpawnPosition,
  MAX_ACTIVE_ELITES,
  MIN_PLAYER_SPAWN_DISTANCE_TILES,
  NIGHT_MAX_ACTIVE_ENEMIES,
  NIGHT_SPAWN_INTERVAL_MS,
  NPC_SAFE_SETTLEMENT_RADIUS_TILES,
  pickWeightedEnemy,
  POST_KILL_SPAWN_GRACE_MS,
  rollIsElite,
  SAFE_BASE_BLOCK_LIGHT_THRESHOLD,
  STARTER_FOREST_DAY_MAX_ACTIVE,
  STARTER_FOREST_NIGHT_MAX_ACTIVE,
  UNDERGROUND_MAX_ACTIVE_ENEMIES,
  UNDERGROUND_SPAWN_INTERVAL_MS,
  type SpawnWorldReader,
  type TileRect,
} from './spawnLogic';

function makeMockWorld(options: {
  bgAt?: (x: number, y: number) => number;
  blockLightAt?: (x: number, y: number) => number;
  fgAt?: (x: number, y: number) => number;
} = {}): SpawnWorldReader {
  return {
    width: 200,
    height: 120,
    inBounds: (x: number, y: number) => x >= 0 && y >= 0 && x < 200 && y < 120,
    getFg: (x: number, y: number) => {
      if (options.fgAt) {
        return options.fgAt(x, y);
      }
      return y >= 60 ? BLOCK_ID.STONE : BLOCK_ID.AIR;
    },
    getBg: (x: number, y: number) => (options.bgAt ? options.bgAt(x, y) : 0),
    getBlockLight: (x: number, y: number) =>
      options.blockLightAt ? options.blockLightAt(x, y) : 0,
    getBiomeId: () => getBiomeById('starter_forest').numericId,
    getLayerAtY: (y: number): WorldLayer => (y < 20 ? 'sky' : y < 65 ? 'surface' : 'underground'),
  };
}

test('EnemyRegistry contains all 65 enemies (including v3.9.0 sky, v4.2.0 outer realm, v4.3.0 deep abyss, v4.4.0 dungeon mini-bosses, and v4.5.0 AI enemies) and getEligibleEnemies filters by biome, layer, and Day/Night', () => {
  assert.equal(getAllEnemies().length, 65);

  const innerAbyss = getEligibleEnemies('starter_forest', 'lava_world', false).map((e) => e.id);
  assert.ok(innerAbyss.includes('abyss_crawler'));
  assert.ok(innerAbyss.includes('ether_wisp'));
  assert.equal(innerAbyss.includes('void_reaper'), false);
  assert.equal(innerAbyss.includes('abyssal_colossus'), false);

  const outerAbyss = getEligibleEnemies('void_rift', 'lava_world', false).map((e) => e.id);
  assert.ok(outerAbyss.includes('abyss_crawler'));
  assert.ok(outerAbyss.includes('ether_wisp'));
  assert.ok(outerAbyss.includes('void_reaper'));
  assert.ok(outerAbyss.includes('abyssal_colossus'));

  const voidSurface = getEligibleEnemies('void_rift', 'surface', false).map((e) => e.id);
  assert.ok(voidSurface.includes('void_stalker'));
  assert.ok(voidSurface.includes('astral_wisp'));
  const crimsonSurface = getEligibleEnemies('crimson_ruins', 'surface', false).map((e) => e.id);
  assert.ok(crimsonSurface.includes('sun_sentinel'));
  assert.ok(crimsonSurface.includes('dune_scorpion'));

  const forestDay = getEligibleEnemies('starter_forest', 'surface', false).map((e) => e.id);
  assert.ok(forestDay.includes('forest_slime'));
  assert.ok(forestDay.includes('wolf'), 'wolf should spawn in starter_forest during day');
  assert.ok(!forestDay.includes('blood_slime'), 'event-only blood_slime must not spawn normally');
  assert.ok(!forestDay.includes('meteor_head'), 'event-only meteor_head must not spawn normally');
  assert.ok(!forestDay.includes('shadow_wolf'), 'night-only shadow_wolf must not spawn during day');
  assert.ok(!forestDay.includes('night_bat'), 'night-only night_bat must not spawn during day');
  assert.ok(!forestDay.includes('dark_skeleton'), 'night-only dark_skeleton must not spawn during day');

  const forestNight = getEligibleEnemies('starter_forest', 'surface', true).map((e) => e.id);
  assert.ok(!forestNight.includes('wolf'), 'day-only wolf must not spawn during night');
  assert.ok(forestNight.includes('shadow_wolf'));
  assert.ok(forestNight.includes('night_bat'));
  assert.ok(forestNight.includes('dark_skeleton'));

  const volcanicSurface = getEligibleEnemies('fire_volcanic', 'surface', false).map((e) => e.id);
  assert.ok(volcanicSurface.includes('fire_slime'));

  const coastSurface = getEligibleEnemies('water_coast', 'surface', false).map((e) => e.id);
  assert.ok(coastSurface.includes('water_elemental'));

  const highlandsSurface = getEligibleEnemies('earth_highlands', 'surface', false).map((e) => e.id);
  assert.ok(highlandsSurface.includes('rock_golem'));

  const skyAir = getEligibleEnemies('air_sky', 'sky', false).map((e) => e.id);
  assert.ok(skyAir.includes('wind_fairy'));
  assert.ok(skyAir.includes('storm_creature'));
  assert.ok(skyAir.includes('sky_harpy'));
  assert.ok(skyAir.includes('cloud_wyvern_mini'));

  const lavaDeep = getEligibleEnemies('fire_volcanic', 'lava_world', false).map((e) => e.id);
  assert.ok(lavaDeep.includes('magma_golem'));

  // v1.6.1 Frost Glacier surface (day/night) & underground enemies + Glacier Sentinel mini-boss
  const frostSurfaceDay = getEligibleEnemies('frost_glacier', 'surface', false).map((e) => e.id);
  assert.ok(frostSurfaceDay.includes('frost_slime'));
  assert.ok(frostSurfaceDay.includes('frost_wolf'));
  assert.ok(!frostSurfaceDay.includes('ice_wraith'), 'ice_wraith is night-only on surface');

  const frostSurfaceNight = getEligibleEnemies('frost_glacier', 'surface', true).map((e) => e.id);
  assert.ok(frostSurfaceNight.includes('ice_wraith'));

  const frostUnderground = getEligibleEnemies('frost_glacier', 'underground', false);
  const sentinel = frostUnderground.find((e) => e.id === 'glacier_sentinel');
  assert.ok(sentinel, 'glacier_sentinel must spawn in frost_glacier underground');
  assert.equal(sentinel.rank, 'mini_boss');
  assert.equal(sentinel.maxHp, 375);
  assert.equal(sentinel.resistances.frost, 0.7);
  assert.equal(sentinel.resistances.fire, -0.25);

  // During Blizzard world event (boostedElement: 'frost'), surface Frost enemies become eligible on surface biomes
  const blizzardModifiers = {
    extraMaxEnemies: 2,
    intervalMultiplier: 0.85,
    eliteChanceBonus: 0.06,
    boostedElement: 'frost' as const,
    boostedElementWeightMultiplier: 3.0,
  };
  const forestDuringBlizzard = getEligibleEnemies(
    'starter_forest',
    'surface',
    false,
    undefined,
    undefined,
    blizzardModifiers
  ).map((e) => e.id);
  assert.ok(forestDuringBlizzard.includes('frost_slime'));
  assert.ok(forestDuringBlizzard.includes('frost_wolf'));
  assert.ok(forestDuringBlizzard.includes('ice_wraith'));
  assert.ok(
    !forestDuringBlizzard.includes('glacier_sentinel'),
    'glacier_sentinel mini-boss stays exclusive to frost_glacier underground'
  );

  // v1.8.1 Storm Peaks Lightning enemies & Tempest Colossus mini-boss
  const stormPeaksSky = getEligibleEnemies('storm_peaks', 'sky', false);
  const stormPeaksIds = stormPeaksSky.map((e) => e.id);
  assert.ok(stormPeaksIds.includes('spark_slime'));
  assert.ok(stormPeaksIds.includes('storm_hawk'));
  assert.ok(stormPeaksIds.includes('volt_sentinel'));
  const colossus = stormPeaksSky.find((e) => e.id === 'tempest_colossus');
  assert.ok(colossus, 'tempest_colossus must spawn in storm_peaks');
  assert.equal(colossus.rank, 'mini_boss');
  assert.equal(colossus.resistances.lightning, 0.72);
  assert.equal(colossus.resistances.earth, -0.25);

  // During Thunderstorm world event (boostedElement: 'lightning'), non-mini-boss Lightning enemies spawn on surface/sky
  const thunderstormModifiers = {
    extraMaxEnemies: 2,
    intervalMultiplier: 0.84,
    eliteChanceBonus: 0.06,
    boostedElement: 'lightning' as const,
    boostedElementWeightMultiplier: 3.0,
  };
  const forestDuringThunderstorm = getEligibleEnemies(
    'starter_forest',
    'surface',
    false,
    undefined,
    undefined,
    thunderstormModifiers
  ).map((e) => e.id);
  assert.ok(forestDuringThunderstorm.includes('spark_slime'));
  assert.ok(forestDuringThunderstorm.includes('storm_hawk'));
  assert.ok(forestDuringThunderstorm.includes('volt_sentinel'));
  assert.ok(
    !forestDuringThunderstorm.includes('tempest_colossus'),
    'tempest_colossus mini-boss must remain exclusive to storm_peaks'
  );

  // v2.5.0 Underground Cave Monsters: cave_bat, cavern_spider, crystal_golem
  assert.ok(!forestDay.includes('cave_bat'), 'cave_bat must never spawn on Starter Forest day surface');
  assert.ok(!forestDay.includes('cavern_spider'), 'cavern_spider must never spawn on Starter Forest day surface');
  assert.ok(!forestDay.includes('crystal_golem'), 'crystal_golem must never spawn on Starter Forest day surface');
  assert.ok(!forestNight.includes('cave_bat'), 'cave_bat must never spawn on Starter Forest night surface');
  assert.ok(!forestNight.includes('cavern_spider'), 'cavern_spider must never spawn on Starter Forest night surface');
  assert.ok(!forestNight.includes('crystal_golem'), 'crystal_golem must never spawn on Starter Forest night surface');

  const undergroundForest = getEligibleEnemies('starter_forest', 'underground', false).map((e) => e.id);
  assert.ok(undergroundForest.includes('cave_bat'), 'cave_bat must spawn in underground');
  assert.ok(undergroundForest.includes('cavern_spider'), 'cavern_spider must spawn in underground');
  assert.ok(!undergroundForest.includes('crystal_golem'), 'crystal_golem stays exclusive to deep_caverns');

  const deepCavernsForest = getEligibleEnemies('starter_forest', 'deep_caverns', false).map((e) => e.id);
  assert.ok(deepCavernsForest.includes('cave_bat'), 'cave_bat must spawn in deep_caverns');
  assert.ok(deepCavernsForest.includes('cavern_spider'), 'cavern_spider must spawn in deep_caverns');
  assert.ok(deepCavernsForest.includes('crystal_golem'), 'crystal_golem must spawn in deep_caverns');
});

test('v2.4.0 relaxed spawn limits, tiered biome/layer caps, intervals, and post-kill grace cooldown', () => {
  assert.equal(STARTER_FOREST_DAY_MAX_ACTIVE, 3);
  assert.equal(STARTER_FOREST_NIGHT_MAX_ACTIVE, 5);
  assert.equal(DAY_MAX_ACTIVE_ENEMIES, 4);
  assert.equal(NIGHT_MAX_ACTIVE_ENEMIES, 6);
  assert.equal(UNDERGROUND_MAX_ACTIVE_ENEMIES, 8);
  assert.equal(POST_KILL_SPAWN_GRACE_MS, 4500);

  assert.equal(getMaxActiveEnemiesForTime(false), DAY_MAX_ACTIVE_ENEMIES);
  assert.equal(getMaxActiveEnemiesForTime(true), NIGHT_MAX_ACTIVE_ENEMIES);

  assert.equal(
    getContextMaxActiveEnemies({ biomeId: 'starter_forest', layer: 'surface', isNight: false }),
    3
  );
  assert.equal(
    getContextMaxActiveEnemies({ biomeId: 'starter_forest', layer: 'surface', isNight: true }),
    5
  );
  assert.equal(
    getContextMaxActiveEnemies({ biomeId: 'fire_volcanic', layer: 'surface', isNight: false }),
    4
  );
  assert.equal(
    getContextMaxActiveEnemies({ biomeId: 'fire_volcanic', layer: 'surface', isNight: true }),
    6
  );
  assert.equal(
    getContextMaxActiveEnemies({ biomeId: 'starter_forest', layer: 'underground', isNight: false }),
    8
  );

  assert.equal(getSpawnIntervalMs(false), DAY_SPAWN_INTERVAL_MS);
  assert.equal(getSpawnIntervalMs(true), NIGHT_SPAWN_INTERVAL_MS);
  assert.ok(DAY_SPAWN_INTERVAL_MS >= 8000 && DAY_SPAWN_INTERVAL_MS <= 12000);
  assert.ok(NIGHT_SPAWN_INTERVAL_MS >= 5500 && NIGHT_SPAWN_INTERVAL_MS <= 7500);
  assert.ok(UNDERGROUND_SPAWN_INTERVAL_MS >= 4000 && UNDERGROUND_SPAWN_INTERVAL_MS <= 6500);
  assert.equal(
    getContextSpawnIntervalMs({ biomeId: 'starter_forest', layer: 'underground', isNight: false }),
    UNDERGROUND_SPAWN_INTERVAL_MS
  );
});

test('v2.4.0 Safe Zone protects Starter Spawn (±38 day / 22 night) and NPC towns (35 tiles)', () => {
  const spawnTile = { x: 100, y: 60 };

  // Day near spawn (±38 tiles): -85% rate, max 2 weak slimes only
  const daySafe = computeSafeZoneSuppression({
    tileX: 120,
    tileY: 60,
    spawnTile,
    npcHomes: [],
    isNight: false,
  });
  assert.equal(daySafe.isSafeZone, true);
  assert.equal(daySafe.reason, 'spawn_day');
  assert.equal(daySafe.blocked, false);
  assert.equal(daySafe.spawnRateMultiplier, 0.15);
  assert.equal(daySafe.maxActiveCap, 2);
  assert.equal(daySafe.forceWeakSlimeOnly, true);

  // Night within 22 tiles of spawn: hard blocked
  const nightSafe = computeSafeZoneSuppression({
    tileX: 112,
    tileY: 60,
    spawnTile,
    npcHomes: [],
    isNight: true,
  });
  assert.equal(nightSafe.isSafeZone, true);
  assert.equal(nightSafe.reason, 'spawn_night');
  assert.equal(nightSafe.blocked, true);
  assert.equal(nightSafe.maxActiveCap, 0);

  // Housed NPC town (35 tile radius): hard blocked inside 22, strongly suppressed up to 35
  assert.equal(NPC_SAFE_SETTLEMENT_RADIUS_TILES, 35);
  const npcTownInner = computeSafeZoneSuppression({
    tileX: 310,
    tileY: 60,
    spawnTile,
    npcHomes: [{ tileX: 300, tileY: 60 }],
    isNight: false,
  });
  assert.equal(npcTownInner.isSafeZone, true);
  assert.equal(npcTownInner.reason, 'npc_town');
  assert.equal(npcTownInner.blocked, true);

  const npcTownOuter = computeSafeZoneSuppression({
    tileX: 330,
    tileY: 60,
    spawnTile,
    npcHomes: [{ tileX: 300, tileY: 60 }],
    isNight: true,
  });
  assert.equal(npcTownOuter.isSafeZone, true);
  assert.equal(npcTownOuter.reason, 'npc_town');
  assert.equal(npcTownOuter.blocked, false);
  assert.ok(npcTownOuter.spawnRateMultiplier <= 0.15);
  assert.equal(npcTownOuter.maxActiveCap, 1);

  // World event relaxes town/spawn suppression
  const duringEvent = computeSafeZoneSuppression({
    tileX: 105,
    tileY: 60,
    spawnTile,
    npcHomes: [{ tileX: 105, tileY: 60 }],
    isNight: true,
    isWorldEventActive: true,
  });
  assert.equal(duringEvent.blocked, false);
  assert.equal(duringEvent.spawnRateMultiplier, 1);

  // Weak slime filter narrows starter forest day list to slimes only
  const forestDay = getEligibleEnemies('starter_forest', 'surface', false);
  const weakOnly = filterWeakStarterSlimes(forestDay);
  assert.ok(weakOnly.length > 0);
  assert.ok(weakOnly.every((e) => e.id.endsWith('_slime') || e.maxHp <= 35));
});

test('v2.4.0 Fair Elite rules block Elites in Starter Forest day, level < 6, near spawn, and cap active Elites at 1', () => {
  assert.equal(ELITE_MIN_PLAYER_LEVEL, 6);
  assert.equal(MAX_ACTIVE_ELITES, 1);
  assert.equal(getEliteSpawnChance(false), Math.min(ELITE_DAY_CHANCE, FAIR_ELITE_DAY_CHANCE));
  assert.equal(getEliteSpawnChance(true), Math.min(ELITE_NIGHT_CHANCE, FAIR_ELITE_NIGHT_CHANCE));

  // Blocked in Starter Forest during daytime even at high level
  assert.equal(
    canSpawnEliteEnemy({
      biomeId: 'starter_forest',
      isNight: false,
      playerLevel: 12,
      nearSpawnTile: false,
      activeEliteCount: 0,
    }),
    false
  );
  // Blocked when player level < 6
  assert.equal(
    canSpawnEliteEnemy({
      biomeId: 'fire_volcanic',
      isNight: true,
      playerLevel: 5,
      nearSpawnTile: false,
      activeEliteCount: 0,
    }),
    false
  );
  // Blocked near world spawn tile
  assert.equal(
    canSpawnEliteEnemy({
      biomeId: 'starter_forest',
      isNight: true,
      playerLevel: 10,
      nearSpawnTile: true,
      activeEliteCount: 0,
    }),
    false
  );
  // Blocked when 1 Elite is already active
  assert.equal(
    canSpawnEliteEnemy({
      biomeId: 'fire_volcanic',
      isNight: true,
      playerLevel: 10,
      nearSpawnTile: false,
      activeEliteCount: 1,
    }),
    false
  );
  // Allowed in wilderness at level >= 6 with 0 active Elites
  const validCtx = {
    biomeId: 'fire_volcanic' as const,
    isNight: true,
    playerLevel: 8,
    nearSpawnTile: false,
    activeEliteCount: 0,
  };
  assert.equal(canSpawnEliteEnemy(validCtx), true);
  assert.equal(rollIsElite(true, () => 0.04, undefined, 0, validCtx), true);
  assert.equal(rollIsElite(true, () => 0.2, undefined, 0, validCtx), false);
});

test('isTileOutsideViewportRing and findValidSpawnTileInRing enforce off-screen ring and >= 20-24 tile player distance', () => {
  const camera: TileRect = { left: 50, right: 90, top: 30, bottom: 55 };

  assert.equal(isTileOutsideViewportRing(70, 42, camera), false, 'center of camera must be rejected');
  assert.equal(isTileOutsideViewportRing(93, 42, camera), false, 'within 4-tile min margin must be rejected');
  assert.equal(isTileOutsideViewportRing(96, 42, camera), true, '6 tiles right of camera is valid ring');
  assert.equal(isTileOutsideViewportRing(44, 42, camera), true, '6 tiles left of camera is valid ring');
  assert.equal(isTileOutsideViewportRing(109, 42, camera), false, 'beyond 16-tile max margin must be rejected');

  assert.equal(isFarEnoughFromPlayer(80, 59, 70, 59, MIN_PLAYER_SPAWN_DISTANCE_TILES), false);
  assert.equal(isFarEnoughFromPlayer(94, 59, 70, 59, MIN_PLAYER_SPAWN_DISTANCE_TILES), true);

  const world = makeMockWorld();
  const candidate = findValidSpawnTileInRing(
    world,
    { left: 50, right: 90, top: 45, bottom: 65 },
    false,
    () => 0.75,
    24,
    [],
    { tileX: 70, tileY: 59 },
    MIN_PLAYER_SPAWN_DISTANCE_TILES
  );
  assert.ok(candidate, 'should locate a valid off-screen ground spawn candidate');
  assert.ok(
    Math.hypot(candidate.tileX - 70, candidate.tileY - 59) >= MIN_PLAYER_SPAWN_DISTANCE_TILES,
    'spawn candidate must be at least 22 tiles from player'
  );
});

test('isSafeBaseTile blocks spawning near player background walls (bgWalls > 0) or torches (blockLight >= 8)', () => {
  const wildernessWorld = makeMockWorld();
  assert.equal(isSafeBaseTile(wildernessWorld, 40, 59), false);
  assert.equal(isValidSpawnPosition(wildernessWorld, 40, 59, false), true);

  // Background wall placed in 3x3 neighborhood
  const walledBase = makeMockWorld({
    bgAt: (x, y) => (x === 41 && y === 59 ? WALL_ID.STONE_WALL : 0),
  });
  assert.equal(isSafeBaseTile(walledBase, 40, 59), true);
  assert.equal(isValidSpawnPosition(walledBase, 40, 59, false), false);

  // Torch / bright light >= 8 in 3x3 neighborhood
  const litBase = makeMockWorld({
    blockLightAt: (x, y) => (x === 40 && y === 58 ? SAFE_BASE_BLOCK_LIGHT_THRESHOLD : 0),
  });
  assert.equal(isSafeBaseTile(litBase, 40, 59), true);
  assert.equal(isValidSpawnPosition(litBase, 40, 59, false), false);

  // Dim light (7 < 8) without walls still allows spawn
  const dimWilderness = makeMockWorld({
    blockLightAt: () => SAFE_BASE_BLOCK_LIGHT_THRESHOLD - 1,
  });
  assert.equal(isSafeBaseTile(dimWilderness, 40, 59), false);
  assert.equal(isValidSpawnPosition(dimWilderness, 40, 59, false), true);
});

test('pickWeightedEnemy selects deterministically according to spawn weights', () => {
  const candidates = getEligibleEnemies('starter_forest', 'surface', false);
  assert.ok(candidates.length >= 2);
  const first = pickWeightedEnemy(candidates, () => 0.001);
  const last = pickWeightedEnemy(candidates, () => 0.999);
  assert.equal(first?.id, candidates[0].id);
  assert.equal(last?.id, candidates[candidates.length - 1].id);
  assert.equal(pickWeightedEnemy([]), null);
});

test('v3.7.2 cave spawning ignores natural underground background walls, protects lit bases, and locates 14-34 tile cave pockets', () => {
  const caveWorld = makeMockWorld({
    bgAt: () => WALL_ID.STONE_WALL,
    blockLightAt: (x, y) => (x === 80 && y === 85 ? SAFE_BASE_BLOCK_LIGHT_THRESHOLD : 0),
    fgAt: (x, y) => {
      if (y === 86) return BLOCK_ID.STONE; // solid cave floor
      if (y === 85 || y === 84) return BLOCK_ID.AIR; // open 2-high cave gallery
      return BLOCK_ID.STONE;
    },
  });

  // Natural STONE_WALL must NOT block spawning in underground caves when dark
  assert.equal(isSafeBaseTile(caveWorld, 60, 85, 'underground'), false);
  assert.equal(isValidSpawnPosition(caveWorld, 60, 85, false), true);
  // Torch-lit player base (blockLight >= 8) MUST still stay protected underground
  assert.equal(isSafeBaseTile(caveWorld, 80, 85, 'underground'), true);
  assert.equal(isValidSpawnPosition(caveWorld, 80, 85, false), false);

  // Surface still protects player houses with background walls
  assert.equal(isSafeBaseTile(caveWorld, 60, 85, 'surface'), true);

  // Smart cave pocket ring search returns valid pocket 14..34 tiles away
  const pocket = findValidCaveSpawnTile(
    caveWorld,
    { tileX: 60, tileY: 85 },
    false,
    () => 0.01,
    40
  );
  assert.ok(pocket, 'Expected valid underground cave pocket in 14..34 ring');
  const dist = Math.hypot(pocket.tileX - 60, pocket.tileY - 85);
  assert.ok(
    dist >= CAVE_SPAWN_MIN_RADIUS_TILES && dist <= CAVE_SPAWN_MAX_RADIUS_TILES + 6,
    `Expected pocket distance in ring, got ${dist}`
  );
});
