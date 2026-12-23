import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { getAllQuests, getQuestById } from '../data/QuestRegistry';
import { CharacterStatsSystem } from './CharacterStatsSystem';
import { InventorySystem } from './InventorySystem';
import { enforceTrackedLimit, MAX_TRACKED_QUESTS } from './questLogic';
import { QuestSystem } from './QuestSystem';

const MANDATORY_PROGRESSION_ITEMS = new Set([
  'fire_core',
  'water_core',
  'earth_core',
  'air_core',
  'balance_core',
  'ancient_balance_seal',
  'root_seal',
]);

test('QuestRegistry provides 27 quests across 5 main chapters + 22 side/misc quests (including v3.5.0 & v3.6.0 quests) and never gives mandatory boss cores/seals as side rewards', () => {
  const all = getAllQuests();
  assert.equal(all.length, 27);
  assert.ok(getQuestById('side_base_defender'));
  assert.ok(getQuestById('side_peaceful_settlement'));

  const mainQuests = all.filter((q) => q.category === 'main');
  assert.equal(mainQuests.length, 5);
  assert.deepEqual(
    mainQuests.map((q) => q.chapterOrder),
    [1, 2, 3, 4, 5]
  );

  const nonMain = all.filter((q) => q.category !== 'main');
  assert.equal(nonMain.length, 22);
  assert.ok(nonMain.some((q) => q.category === 'side'));
  assert.ok(nonMain.some((q) => q.category === 'exploration'));
  assert.ok(nonMain.some((q) => q.category === 'hunt'));
  assert.ok(nonMain.some((q) => q.category === 'gather_craft'));
  assert.ok(nonMain.some((q) => q.category === 'repeatable' && q.repeatable === true));

  for (const q of nonMain) {
    for (const rewardItem of q.rewards.items ?? []) {
      assert.equal(
        MANDATORY_PROGRESSION_ITEMS.has(rewardItem.itemId),
        false,
        `Side quest ${q.id} must never reward mandatory progression item ${rewardItem.itemId}`
      );
    }
  }
});

test('QuestSystem auto-starts Chapter 1, advances objectives via EventBus, and claims rewards idempotently', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);
  const inv = new InventorySystem(false);
  const eq = inv.getFullSnapshot(null).equipment;
  const stats = new CharacterStatsSystem(eq);

  let updatedEvents = 0;
  let completedEvents = 0;
  let claimedEvents = 0;
  bus.on('QUEST_UPDATED', () => {
    updatedEvents += 1;
  });
  bus.on('QUEST_COMPLETED', () => {
    completedEvents += 1;
  });
  bus.on('QUEST_REWARD_CLAIMED', () => {
    claimedEvents += 1;
  });

  // Initial state: Chapter 1 active & tracked
  const initialSnap = qs.getSnapshot();
  assert.deepEqual(initialSnap.trackedQuestIds, ['main_1_new_world']);
  const ch1Initial = initialSnap.quests.find((q) => q.definition.id === 'main_1_new_world');
  assert.equal(ch1Initial?.progress.status, 'active');

  // Drive Chapter 1 objectives strictly through EventBus
  qs.setContextProviders({
    getRetroContext: () => ({
      defeatedBossIds: [],
      discoveredBiomesCount: 1,
      discoveredDungeonsCount: 0,
      housedNpcCount: 1,
    }),
  });

  bus.emit('ITEM_COLLECTED', { itemId: 'wood', count: 6, rarity: 'common' });
  bus.emit('ITEM_COLLECTED', { itemId: 'stone', count: 8, rarity: 'common' });
  bus.emit('ITEM_CRAFTED', {
    recipeId: 'recipe_workbench',
    outputItemId: 'workbench',
    count: 1,
    rarity: 'common',
  });
  bus.emit('NPC_MOVED_IN', {
    npcId: 'guide',
    npcName: 'Rehber Kael',
    roomId: 'room_1',
    homeTileX: 10,
    homeTileY: 10,
  });

  assert.ok(updatedEvents >= 3);
  assert.equal(completedEvents, 1);

  const readySnap = qs.getSnapshot();
  const ch1Ready = readySnap.quests.find((q) => q.definition.id === 'main_1_new_world');
  assert.equal(ch1Ready?.progress.status, 'ready_to_claim');
  assert.equal(ch1Ready?.progress.objectiveCounts.gather_basics, 10); // capped at requiredCount
  assert.equal(ch1Ready?.progress.objectiveCounts.craft_first_item, 1);
  assert.equal(ch1Ready?.progress.objectiveCounts.house_first_npc, 1);

  // Claim Chapter 1 reward atomically
  const firstClaim = qs.claimQuest({
    questId: 'main_1_new_world',
    wallet: { copper: 50, ancientTokens: 1 },
    stats,
    inventory: inv,
  });
  assert.equal(firstClaim.ok, true);
  assert.equal(claimedEvents, 1);
  assert.equal(firstClaim.nextWallet.copper, 200); // 50 + 150
  assert.equal(firstClaim.nextWallet.ancientTokens, 1);
  assert.equal(stats.getLevel(), 1); // v4.0.1: 120 XP < 140 XP Lv2 threshold
  assert.equal(stats.getXp(), 120);
  assert.equal(inv.countItem('torch'), 12);
  assert.equal(inv.countItem('health_potion'), 3);

  // Chapter 2 must auto-activate and auto-track
  const afterClaimSnap = qs.getSnapshot();
  const ch2 = afterClaimSnap.quests.find((q) => q.definition.id === 'main_2_ancient_awakening');
  assert.equal(ch2?.progress.status, 'active');
  assert.ok(afterClaimSnap.trackedQuestIds.includes('main_2_ancient_awakening'));

  // Idempotency: claiming Chapter 1 a second time MUST fail with zero extra rewards
  const copperBefore = firstClaim.nextWallet.copper;
  const torchBefore = inv.countItem('torch');
  const secondClaim = qs.claimQuest({
    questId: 'main_1_new_world',
    wallet: firstClaim.nextWallet,
    stats,
    inventory: inv,
  });
  assert.equal(secondClaim.ok, false);
  assert.equal(secondClaim.nextWallet.copper, copperBefore);
  assert.equal(inv.countItem('torch'), torchBefore);
  assert.equal(claimedEvents, 1);

  qs.destroy();
});

test('QuestSystem supports repeatable quest reset, HUD max-3 tracker limit, and retroactive sandbox progress', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);

  // Pure tracker cap check
  assert.deepEqual(
    enforceTrackedLimit(['a', 'b', 'a', 'c', 'd', 'e']),
    ['a', 'b', 'c']
  );

  // Accept 3 more quests; tracker must never exceed MAX_TRACKED_QUESTS (3)
  assert.equal(qs.acceptQuest('hunt_slimes').ok, true);
  assert.equal(qs.acceptQuest('explore_biomes').ok, true);
  assert.equal(qs.acceptQuest('repeatable_bounty').ok, true);
  assert.equal(qs.getSnapshot().trackedQuestIds.length, MAX_TRACKED_QUESTS);

  // Attempting to track a 4th quest fails cleanly until one is untracked
  const track4 = qs.toggleTrackQuest('repeatable_bounty');
  assert.equal(track4.ok, false);
  const untrack1 = qs.toggleTrackQuest('hunt_slimes');
  assert.equal(untrack1.ok, true);
  assert.equal(untrack1.tracked, false);
  const trackRetry = qs.toggleTrackQuest('repeatable_bounty');
  assert.equal(trackRetry.ok, true);
  assert.equal(trackRetry.tracked, true);
  assert.equal(qs.getSnapshot().trackedQuestIds.length, 3);

  // Complete repeatable_bounty via 6 enemy kills
  for (let i = 0; i < 6; i += 1) {
    bus.emit('ENEMY_KILLED', {
      enemyId: 'forest_slime',
      enemyName: 'Orman Slime',
      isElite: false,
      xpAwarded: 10,
      copperAwarded: 5,
      ancientTokensAwarded: 0,
      droppedItemCount: 1,
    });
  }
  const repReady = qs.getSnapshot().quests.find((q) => q.definition.id === 'repeatable_bounty');
  assert.equal(repReady?.progress.status, 'ready_to_claim');

  // Claim repeatable quest: resets back to 'available' with completedCount === 1 so it can be repeated
  const claim1 = qs.claimQuest({
    questId: 'repeatable_bounty',
    wallet: { copper: 0, ancientTokens: 0 },
  });
  assert.equal(claim1.ok, true);
  assert.equal(claim1.nextWallet.copper, 200);
  const repAfter = qs.getSnapshot().quests.find((q) => q.definition.id === 'repeatable_bounty');
  assert.equal(repAfter?.progress.status, 'available');
  assert.equal(repAfter?.progress.completedCount, 1);
  assert.equal(repAfter?.progress.objectiveCounts.kill_any_6, 0);

  // Can accept repeatable quest a second time cleanly
  assert.equal(qs.acceptQuest('repeatable_bounty').ok, true);

  // Retroactive sandbox sync: player already discovered 4 biomes before checking quest
  qs.syncRetroactiveProgress({
    defeatedBossIds: ['ancient_root_guardian'],
    discoveredBiomesCount: 4,
    discoveredDungeonsCount: 2,
    housedNpcCount: 2,
  });
  const exploreSnap = qs.getSnapshot().quests.find((q) => q.definition.id === 'explore_biomes');
  assert.equal(exploreSnap?.progress.status, 'ready_to_claim');
  assert.equal(exploreSnap?.progress.objectiveCounts.discover_4_biomes, 4);

  // Guide hint points to active main quest
  const mainDef = getQuestById('main_1_new_world');
  assert.equal(qs.getActiveMainQuestSummary().title, mainDef?.title);

  qs.destroy();
});

test('v1.6.1 Frost side quests track Buzul Vadisi discovery retroactively, Frost enemy kills, and Frost Lord defeat', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);
  const inv = new InventorySystem(false);
  const stats = new CharacterStatsSystem(inv.getFullSnapshot(null).equipment);

  // Accept Buzul Keşfi with retroactive frost_glacier discovery already completed
  const acceptExp = qs.acceptQuest('side_frost_expedition', {
    defeatedBossIds: [],
    discoveredBiomesCount: 2,
    discoveredBiomeIds: ['starter_forest', 'frost_glacier'],
    discoveredDungeonsCount: 0,
    housedNpcCount: 0,
  });
  assert.equal(acceptExp.ok, true);

  // Kill 3 Frost enemies via EventBus
  for (const enemyId of ['frost_slime', 'frost_wolf', 'glacier_sentinel']) {
    bus.emit('ENEMY_KILLED', {
      enemyId,
      enemyName: enemyId,
      isElite: false,
      xpAwarded: 20,
      copperAwarded: 15,
      ancientTokensAwarded: 0,
      droppedItemCount: 1,
    });
  }

  const expSnap = qs.getSnapshot().quests.find((q) => q.definition.id === 'side_frost_expedition');
  assert.equal(expSnap?.progress.status, 'ready_to_claim');

  const claimExp = qs.claimQuest({
    questId: 'side_frost_expedition',
    wallet: { copper: 0, ancientTokens: 0 },
    inventory: inv,
    stats,
  });
  assert.equal(claimExp.ok, true);
  assert.equal(claimExp.nextWallet.copper, 300);
  assert.equal(inv.countItem('frost_seal'), 1);

  // Accept Sonsuz Kışın Sonu and defeat Frost Lord
  assert.equal(qs.acceptQuest('side_frost_lord').ok, true);
  bus.emit('BOSS_DEFEATED', {
    bossId: 'frost_lord',
    bossName: 'Ayaz Lordu',
    firstKill: true,
    xpAwarded: 500,
    copperAwarded: 800,
    ancientTokensAwarded: 5,
    unlockFlags: ['frost_lord_defeated'],
  });
  const lordSnap = qs.getSnapshot().quests.find((q) => q.definition.id === 'side_frost_lord');
  assert.equal(lordSnap?.progress.status, 'ready_to_claim');

  const claimLord = qs.claimQuest({
    questId: 'side_frost_lord',
    wallet: claimExp.nextWallet,
    inventory: inv,
    stats,
  });
  assert.equal(claimLord.ok, true);
  assert.equal(claimLord.nextWallet.copper, 900);
  assert.equal(claimLord.nextWallet.ancientTokens, 4);

  qs.destroy();
});

test('v1.8.1 Lightning side quests track Fırtına Zirveleri discovery retroactively, Lightning enemy kills, and Storm Titan defeat', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);
  const inv = new InventorySystem(false);
  const stats = new CharacterStatsSystem(inv.getFullSnapshot(null).equipment);

  // Accept Fırtına Zirveleri Keşfi with retroactive storm_peaks discovery already completed
  const acceptExp = qs.acceptQuest('side_storm_expedition', {
    defeatedBossIds: [],
    discoveredBiomesCount: 2,
    discoveredBiomeIds: ['starter_forest', 'storm_peaks'],
    discoveredDungeonsCount: 0,
    housedNpcCount: 0,
  });
  assert.equal(acceptExp.ok, true);

  // Kill 3 Lightning enemies via EventBus
  for (const enemyId of ['spark_slime', 'storm_hawk', 'volt_sentinel']) {
    bus.emit('ENEMY_KILLED', {
      enemyId,
      enemyName: enemyId,
      isElite: false,
      xpAwarded: 26,
      copperAwarded: 20,
      ancientTokensAwarded: 0,
      droppedItemCount: 1,
    });
  }

  const expSnap = qs.getSnapshot().quests.find((q) => q.definition.id === 'side_storm_expedition');
  assert.equal(expSnap?.progress.status, 'ready_to_claim');

  const claimExp = qs.claimQuest({
    questId: 'side_storm_expedition',
    wallet: { copper: 0, ancientTokens: 0 },
    inventory: inv,
    stats,
  });
  assert.equal(claimExp.ok, true);
  assert.equal(claimExp.nextWallet.copper, 350);
  assert.equal(inv.countItem('storm_seal'), 1);

  // Accept Göklerin Hâkimi and defeat Storm Titan
  assert.equal(qs.acceptQuest('side_storm_titan').ok, true);
  bus.emit('BOSS_DEFEATED', {
    bossId: 'storm_titan',
    bossName: 'Fırtına Titanı',
    firstKill: true,
    xpAwarded: 550,
    copperAwarded: 920,
    ancientTokensAwarded: 5,
    unlockFlags: ['storm_titan_defeated'],
  });
  const titanSnap = qs.getSnapshot().quests.find((q) => q.definition.id === 'side_storm_titan');
  assert.equal(titanSnap?.progress.status, 'ready_to_claim');

  const claimTitan = qs.claimQuest({
    questId: 'side_storm_titan',
    wallet: claimExp.nextWallet,
    inventory: inv,
    stats,
  });
  assert.equal(claimTitan.ok, true);
  assert.equal(claimTitan.nextWallet.copper, 1000);
  assert.equal(claimTitan.nextWallet.ancientTokens, 4);

  qs.destroy();
});

test('v3.4.2 progression & side quests progress via QUEST_MILESTONE, ITEM_CRAFTED, and retroactive sync', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);

  const v342Ids = [
    'side_full_armor_set',
    'side_master_blacksmith',
    'side_accessory_tinker',
    'side_grimoire_mastery',
    'side_companion_mount',
    'side_codex_explorer',
  ] as const;

  for (const id of v342Ids) {
    assert.ok(getQuestById(id), `Expected v3.4.2 quest ${id} in QuestRegistry`);
    assert.equal(qs.acceptQuest(id).ok, true, `Should accept ${id}`);
  }

  // Trigger milestones via EventBus
  bus.emit('QUEST_MILESTONE', { milestoneId: 'full_armor_set', count: 1 });
  bus.emit('QUEST_MILESTONE', { milestoneId: 'reforge_or_socket', count: 1 });
  bus.emit('ITEM_CRAFTED', {
    recipeId: 'recipe_tinkerer_workbench',
    outputItemId: 'tinkerer_workbench',
    count: 1,
    rarity: 'rare',
  });
  bus.emit('ITEM_CRAFTED', {
    recipeId: 'recipe_storm_boots',
    outputItemId: 'storm_boots',
    count: 1,
    rarity: 'epic',
  });
  for (let i = 0; i < 3; i += 1) {
    bus.emit('QUEST_MILESTONE', { milestoneId: 'grimoire_spell_kill', count: 1 });
  }
  bus.emit('QUEST_MILESTONE', { milestoneId: 'mount_summoned', count: 1 });

  // Retroactive sync completes Codex explorer quest
  qs.syncRetroactiveProgress({
    defeatedBossIds: [],
    discoveredBiomesCount: 2,
    discoveredDungeonsCount: 0,
    housedNpcCount: 0,
    hasActiveArmorSetBonus: true,
    codexDiscoveredItemCount: 18,
    hasBestiaryTier2Unlock: true,
  });

  const snap = qs.getSnapshot();
  for (const id of v342Ids) {
    const view = snap.quests.find((q) => q.definition.id === id);
    assert.equal(
      view?.progress.status,
      'ready_to_claim',
      `v3.4.2 quest ${id} should reach ready_to_claim`
    );
  }

  qs.destroy();
});

test('v3.5.0 world event quests (Blood Moon, Elemental Invasion, Star Miner) progress cleanly via EventBus milestones, ore collection, and crafting', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const qs = new QuestSystem(bus, true);

  const v350Ids = [
    'side_blood_moon_trial',
    'side_repel_invasion',
    'side_star_miner',
  ] as const;

  for (const id of v350Ids) {
    assert.ok(getQuestById(id), `Expected v3.5.0 quest ${id} in QuestRegistry`);
    assert.equal(qs.acceptQuest(id).ok, true, `Should accept ${id}`);
  }

  bus.emit('QUEST_MILESTONE', { milestoneId: 'blood_moon_survived', count: 1 });
  bus.emit('QUEST_MILESTONE', { milestoneId: 'invasion_defeated', count: 1 });
  bus.emit('ITEM_COLLECTED', { itemId: 'meteor_ore', count: 12, rarity: 'rare' });
  bus.emit('ITEM_CRAFTED', {
    recipeId: 'recipe_meteor_bar',
    outputItemId: 'meteor_bar',
    count: 3,
    rarity: 'rare',
  });

  const snap = qs.getSnapshot();
  for (const id of v350Ids) {
    const view = snap.quests.find((q) => q.definition.id === id);
    assert.equal(
      view?.progress.status,
      'ready_to_claim',
      `v3.5.0 quest ${id} should reach ready_to_claim`
    );
  }

  qs.destroy();
});


