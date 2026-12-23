import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_DEFINITIONS,
  TOTAL_ACHIEVEMENTS,
} from '../data/AchievementRegistry';
import {
  computeAchievementProgress,
  DEFAULT_ACHIEVEMENT_STATS,
  evaluateAchievements,
  normalizeAchievementsSaveData,
  type AchievementEvaluationSnapshot,
} from './achievementLogic';

function makeBaseSnap(
  overrides: Partial<AchievementEvaluationSnapshot> = {}
): AchievementEvaluationSnapshot {
  return {
    isPlaying: true,
    isUnderground: false,
    discoveredBiomeCount: 1,
    solvedPuzzleCount: 0,
    hasDimensionalLink: false,
    hasIronAnvil: false,
    veinMinerMaxBurst: 0,
    hasFullArmorSetBonus: false,
    hasLargeBackpackEquipped: false,
    hasLegendaryEquipment: false,
    totalKills: 0,
    hasCompanionOrMountEquipped: false,
    defeatedBossIds: [],
    defeatedEchoCount: 0,
    hasVeryHappyNpc: false,
    turretsPlaced: 0,
    bloodMoonsSurvived: 0,
    invasionsRepelled: 0,
    meteorOreCollected: 0,
    codexDiscoveredItemCount: 0,
    expertBossDefeatedCount: 0,
    expertBalanceLordDefeated: false,
    ...overrides,
  };
}

test('AchievementRegistry defines 32 unique achievements across 5 categories (v4.4.0)', () => {
  assert.equal(ACHIEVEMENT_CATEGORIES.length, 5);
  assert.equal(TOTAL_ACHIEVEMENTS, 32);
  assert.equal(ACHIEVEMENT_DEFINITIONS.length, 32);
  const ids = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.id));
  assert.equal(ids.size, 32);

  for (const cat of ACHIEVEMENT_CATEGORIES) {
    const count = ACHIEVEMENT_DEFINITIONS.filter((d) => d.category === cat.id).length;
    assert.ok(count >= 4, `Expected >= 4 achievements in category ${cat.id}, got ${count}`);
  }
});

test('evaluateAchievements unlocks conditions accurately and supports silent legacy backfill', () => {
  const emptyState = normalizeAchievementsSaveData(undefined);
  const fullSnap = makeBaseSnap({
    isPlaying: true,
    isUnderground: true,
    enteredDeepAbyss: true,
    discoveredBiomeCount: 4,
    discoveredBiomeIds: ['starter_forest', 'void_rift', 'crimson_ruins'],
    outerRealmsUnlocked: true,
    solvedPuzzleCount: 1,
    hasDimensionalLink: true,
    hasIronAnvil: true,
    veinMinerMaxBurst: 4,
    hasFullArmorSetBonus: true,
    hasLargeBackpackEquipped: true,
    hasLegendaryEquipment: true,
    totalKills: 25,
    hasCompanionOrMountEquipped: true,
    defeatedBossIds: [
      'ancient_root_guardian',
      'fire_guardian',
      'water_guardian',
      'earth_guardian',
      'air_guardian',
      'lord_of_ancient_balance',
      'void_eye_devourer',
      'crimson_pharaoh',
      'abyss_sovereign',
    ],
    defeatedEchoCount: 1,
    hasVeryHappyNpc: true,
    turretsPlaced: 1,
    bloodMoonsSurvived: 1,
    invasionsRepelled: 1,
    meteorOreCollected: 3,
    codexDiscoveredItemCount: 100,
    expertBossDefeatedCount: 1,
    expertBalanceLordDefeated: true,
    unlockedBiomeDungeonCount: 1,
    clearedMiniBossIds: [
      'miniboss_root_golem',
      'miniboss_frost_knight',
      'miniboss_tide_warden',
      'miniboss_ember_smith',
      'miniboss_void_warden',
      'miniboss_solar_commander',
    ],
  });

  // Silent backfill unlocks all 32 with ZERO toast popups
  const backfill = evaluateAchievements(fullSnap, emptyState, {
    nowMs: 1700000000000,
    silentBackfill: true,
  });
  assert.equal(backfill.newlyUnlockedIds.length, 32);
  assert.equal(backfill.toasts.length, 0);
  const prog = computeAchievementProgress(backfill.nextState.unlockedIds);
  assert.deepEqual(prog, { unlockedCount: 32, totalCount: 32, percent: 100 });

  // Re-evaluating same snapshot produces zero duplicates and zero toasts
  const second = evaluateAchievements(fullSnap, backfill.nextState, { nowMs: 1700000005000 });
  assert.equal(second.newlyUnlockedIds.length, 0);
  assert.equal(second.toasts.length, 0);

  // Normal unlock emits toast payload
  const live = evaluateAchievements(
    makeBaseSnap({ veinMinerMaxBurst: 3 }),
    emptyState,
    { nowMs: 1700000001000 }
  );
  assert.ok(live.newlyUnlockedIds.includes('first_step'));
  assert.ok(live.newlyUnlockedIds.includes('vein_hunter'));
  assert.equal(live.toasts.length, 2);
});

test('v4.2.1 Outer Realm achievements unlock individually and respect silentBackfill on legacy saves', () => {
  const emptyState = normalizeAchievementsSaveData(undefined);

  // 1. Barrier breach alone unlocks outer_realms_breach
  const breach = evaluateAchievements(
    makeBaseSnap({ outerRealmsUnlocked: true }),
    emptyState,
    { nowMs: 1000 }
  );
  assert.ok(breach.newlyUnlockedIds.includes('outer_realms_breach'));
  assert.equal(breach.newlyUnlockedIds.includes('outer_realms_explorer'), false);
  assert.equal(breach.newlyUnlockedIds.includes('slay_void_eye'), false);
  assert.equal(breach.newlyUnlockedIds.includes('slay_crimson_pharaoh'), false);

  // 2. Discovering only void_rift does NOT unlock outer_realms_explorer yet; both unlocks it
  const oneBiome = evaluateAchievements(
    makeBaseSnap({ outerRealmsUnlocked: true, discoveredBiomeIds: ['void_rift'] }),
    breach.nextState,
    { nowMs: 2000 }
  );
  assert.equal(oneBiome.newlyUnlockedIds.includes('outer_realms_explorer'), false);

  const bothBiomes = evaluateAchievements(
    makeBaseSnap({
      outerRealmsUnlocked: true,
      discoveredBiomeIds: ['void_rift', 'crimson_ruins'],
    }),
    oneBiome.nextState,
    { nowMs: 3000 }
  );
  assert.deepEqual(bothBiomes.newlyUnlockedIds, ['outer_realms_explorer']);
  assert.equal(bothBiomes.toasts.length, 1);

  // 3. Defeating Void Eye Devourer & Crimson Pharaoh unlock their individual combat achievements
  const bossKills = evaluateAchievements(
    makeBaseSnap({
      outerRealmsUnlocked: true,
      discoveredBiomeIds: ['void_rift', 'crimson_ruins'],
      defeatedBossIds: ['void_eye_devourer', 'crimson_pharaoh'],
    }),
    bothBiomes.nextState,
    { nowMs: 4000 }
  );
  assert.ok(bossKills.newlyUnlockedIds.includes('slay_void_eye'));
  assert.ok(bossKills.newlyUnlockedIds.includes('slay_crimson_pharaoh'));
  assert.equal(bossKills.toasts.length, 2);

  // 4. Silent backfill on a legacy save that already breached & visited Outer Realms emits 0 toasts
  const legacyBackfill = evaluateAchievements(
    makeBaseSnap({
      outerRealmsUnlocked: true,
      discoveredBiomeIds: ['void_rift', 'crimson_ruins'],
      defeatedBossIds: ['void_eye_devourer'],
    }),
    emptyState,
    { nowMs: 5000, silentBackfill: true }
  );
  assert.ok(legacyBackfill.newlyUnlockedIds.includes('outer_realms_breach'));
  assert.ok(legacyBackfill.newlyUnlockedIds.includes('outer_realms_explorer'));
  assert.ok(legacyBackfill.newlyUnlockedIds.includes('slay_void_eye'));
  assert.equal(legacyBackfill.toasts.length, 0);
});

test('v4.3.0 Deep Abyss achievements (enter_deep_abyss & slay_abyss_sovereign) unlock cleanly', () => {
  const emptyState = normalizeAchievementsSaveData(undefined);

  const entered = evaluateAchievements(
    makeBaseSnap({ enteredDeepAbyss: true }),
    emptyState,
    { nowMs: 6000 }
  );
  assert.ok(entered.newlyUnlockedIds.includes('enter_deep_abyss'));
  assert.equal(entered.newlyUnlockedIds.includes('slay_abyss_sovereign'), false);
  assert.ok(entered.toasts.some((t) => t.id === 'enter_deep_abyss'));

  const slain = evaluateAchievements(
    makeBaseSnap({ enteredDeepAbyss: true, defeatedBossIds: ['abyss_sovereign'] }),
    entered.nextState,
    { nowMs: 7000 }
  );
  assert.deepEqual(slain.newlyUnlockedIds, ['slay_abyss_sovereign']);
  assert.equal(slain.toasts.length, 1);
});

test('v4.4.0 Biome Dungeon achievements (unlock_biome_dungeon & clear_all_biome_dungeons) unlock cleanly', () => {
  const emptyState = normalizeAchievementsSaveData(undefined);

  const unlockedOne = evaluateAchievements(
    makeBaseSnap({ unlockedBiomeDungeonCount: 1 }),
    emptyState,
    { nowMs: 8000 }
  );
  assert.ok(unlockedOne.newlyUnlockedIds.includes('unlock_biome_dungeon'));
  assert.equal(unlockedOne.newlyUnlockedIds.includes('clear_all_biome_dungeons'), false);

  const clearedFive = evaluateAchievements(
    makeBaseSnap({
      unlockedBiomeDungeonCount: 6,
      clearedMiniBossIds: [
        'miniboss_root_golem',
        'miniboss_frost_knight',
        'miniboss_tide_warden',
        'miniboss_ember_smith',
        'miniboss_void_warden',
      ],
    }),
    unlockedOne.nextState,
    { nowMs: 9000 }
  );
  assert.equal(clearedFive.newlyUnlockedIds.includes('clear_all_biome_dungeons'), false);

  const clearedAllSix = evaluateAchievements(
    makeBaseSnap({
      unlockedBiomeDungeonCount: 6,
      clearedMiniBossIds: [
        'miniboss_root_golem',
        'miniboss_frost_knight',
        'miniboss_tide_warden',
        'miniboss_ember_smith',
        'miniboss_void_warden',
        'miniboss_solar_commander',
      ],
    }),
    clearedFive.nextState,
    { nowMs: 10000 }
  );
  assert.deepEqual(clearedAllSix.newlyUnlockedIds, ['clear_all_biome_dungeons']);
  assert.equal(clearedAllSix.toasts.length, 1);
});

test('normalizeAchievementsSaveData filters invalid IDs and clamps corrupt stats', () => {
  const normalized = normalizeAchievementsSaveData({
    unlockedIds: ['first_step', 'fake_id', 'first_step'],
    unlockedAt: { first_step: 12345.8, fake_id: 999 },
    stats: {
      ...DEFAULT_ACHIEVEMENT_STATS,
      totalKills: -5,
      veinMinerMaxBurst: 4.9,
      expertBossDefeatedCount: Number.NaN,
    },
  });
  assert.deepEqual([...normalized.unlockedIds], ['first_step']);
  assert.equal(normalized.unlockedAt.first_step, 12345);
  assert.equal(normalized.unlockedAt.fake_id, undefined);
  assert.equal(normalized.stats?.totalKills, 0);
  assert.equal(normalized.stats?.veinMinerMaxBurst, 4);
  assert.equal(normalized.stats?.expertBossDefeatedCount, 0);
});
