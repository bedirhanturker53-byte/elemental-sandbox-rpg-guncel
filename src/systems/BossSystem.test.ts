import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { BossSystem } from './BossSystem';
import { CraftingSystem } from './CraftingSystem';

test('BossSystem enforces max 1 active boss, emits lifecycle events, and advances phases cleanly', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const system = new BossSystem(bus);

  const events: string[] = [];
  bus.on('BOSS_SUMMONED', (e) => events.push(`SUMMON:${e.bossId}`));
  bus.on('BOSS_PHASE_CHANGED', (e) => events.push(`PHASE:${e.previousPhase}->${e.newPhase}`));
  bus.on('BOSS_DEFEATED', (e) => events.push(`DEFEAT:${e.bossId}:first=${e.firstKill}`));
  bus.on('BOSS_DESPAWNED', (e) => events.push(`DESPAWN:${e.bossId}:${e.reason}`));

  const firstSummon = system.tryBeginSummon('ancient_root_guardian', {
    currentBiome: 'starter_forest',
    hasSummonItem: true,
    tileX: 800,
    tileY: 120,
  });
  assert.equal(firstSummon.ok, true);
  assert.equal(system.isBossActive(), true);
  assert.equal(system.getActivePhaseNumber(), 1);

  // Second concurrent summon must be rejected
  const duplicateSummon = system.tryBeginSummon('ancient_root_guardian', {
    currentBiome: 'starter_forest',
    hasSummonItem: true,
    tileX: 802,
    tileY: 120,
  });
  assert.equal(duplicateSummon.ok, false);
  assert.equal(duplicateSummon.reason, 'boss_already_active');

  // Drop HP to 55% -> Phase 2
  const p2 = system.notifyBossHpChanged(357, 650);
  assert.equal(p2?.phaseNumber, 2);
  assert.equal(system.getActivePhaseNumber(), 2);

  // Staying in Phase 2 does not re-emit
  assert.equal(system.notifyBossHpChanged(300, 650), null);

  // Drop HP to 20% -> Phase 3
  const p3 = system.notifyBossHpChanged(130, 650);
  assert.equal(p3?.phaseNumber, 3);
  assert.equal(system.getActivePhaseNumber(), 3);

  // Defeat boss
  const record = system.completeBossDefeat({
    xpAwarded: 250,
    copperAwarded: 420,
    ancientTokensAwarded: 3,
  });
  assert.ok(record);
  assert.equal(record.firstKill, true);
  assert.equal(system.isBossActive(), false);
  assert.equal(system.hasDefeatedBoss('ancient_root_guardian'), true);
  assert.equal(system.hasWorldFlag('root_guardian_defeated'), true);
  assert.equal(system.hasWorldFlag('advanced_anvil_unlocked'), true);
  assert.equal(system.hasWorldFlag('elemental_temples_revealed'), true);

  assert.deepEqual(events, [
    'SUMMON:ancient_root_guardian',
    'PHASE:1->2',
    'PHASE:2->3',
    'DEFEAT:ancient_root_guardian:first=true',
  ]);
});

test('BossSystem supports repeatable boss kills, despawn handling, and unlockBossRewardRecipes integration', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const crafting = new CraftingSystem();

  // Boss reward recipes start locked
  assert.equal(crafting.isRecipeUnlocked('recipe_advanced_anvil'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_root_guardian_blade'), false);

  bus.on('BOSS_DEFEATED', ({ bossId }) => {
    crafting.unlockBossRewardRecipes(bossId);
  });

  // First kill unlocks boss recipes
  assert.equal(
    bossSystem.tryBeginSummon('ancient_root_guardian', {
      currentBiome: 'starter_forest',
      hasSummonItem: true,
      tileX: 800,
      tileY: 120,
    }).ok,
    true
  );
  const firstDefeat = bossSystem.completeBossDefeat({
    xpAwarded: 250,
    copperAwarded: 400,
    ancientTokensAwarded: 3,
  });
  assert.equal(firstDefeat?.firstKill, true);
  assert.equal(crafting.isRecipeUnlocked('recipe_advanced_anvil'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_root_guardian_blade'), true);

  // Repeatable re-summon and despawn on out_of_range
  assert.equal(
    bossSystem.tryBeginSummon('ancient_root_guardian', {
      currentBiome: 'starter_forest',
      hasSummonItem: true,
      tileX: 800,
      tileY: 120,
    }).ok,
    true
  );
  assert.equal(bossSystem.despawnActiveBoss('out_of_range'), true);
  assert.equal(bossSystem.isBossActive(), false);

  // Second kill marks firstKill: false and keeps unique defeatedBossIds
  assert.equal(
    bossSystem.tryBeginSummon('ancient_root_guardian', {
      currentBiome: 'starter_forest',
      hasSummonItem: true,
      tileX: 800,
      tileY: 120,
    }).ok,
    true
  );
  const secondDefeat = bossSystem.completeBossDefeat({
    xpAwarded: 250,
    copperAwarded: 480,
    ancientTokensAwarded: 3,
  });
  assert.equal(secondDefeat?.firstKill, false);
  assert.deepEqual(bossSystem.getDefeatedBossIds(), ['ancient_root_guardian']);

  // Reset progression clears flags and re-locks boss recipes when paired
  bossSystem.resetProgression();
  crafting.lockBossRewardRecipes();
  assert.deepEqual(bossSystem.getDefeatedBossIds(), []);
  assert.deepEqual(bossSystem.getWorldFlags(), []);
  assert.equal(crafting.isRecipeUnlocked('recipe_advanced_anvil'), false);
});

test('BossSystem supports defeating all 4 Elemental Guardians in arbitrary order and unlocks Ancient Balance Seal crafting', async () => {
  const { InventorySystem } = await import('./InventorySystem');
  const { ALL_ELEMENTAL_GUARDIANS_FLAG, hasAllElementalGuardiansDefeated } = await import('./bossLogic');

  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const crafting = new CraftingSystem();
  const inventory = new InventorySystem(false);

  // Ancient Balance Seal recipe starts locked
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_balance_seal'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_storm_bow'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_water_spear'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_mountain_chestplate'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_guardian_helm'), false);

  const emittedFlags: string[][] = [];
  bus.on('BOSS_DEFEATED', ({ bossId, unlockFlags }) => {
    emittedFlags.push([...unlockFlags]);
    crafting.unlockBossRewardRecipes(bossId);
    crafting.unlockAncientBalanceSealIfReady({
      inventory,
      defeatedBossIds: bossSystem.getDefeatedBossIds(),
    });
  });

  // Arbitrary order: Air -> Earth -> Water -> Fire (without defeating Ancient Root Guardian first!)
  const sequence = [
    {
      bossId: 'air_guardian',
      biome: 'air_sky' as const,
      layer: 'sky' as const,
      coreId: 'air_core',
      expectedRecipe: 'recipe_storm_bow',
      expectedFlag: 'air_guardian_defeated',
    },
    {
      bossId: 'earth_guardian',
      biome: 'earth_highlands' as const,
      layer: 'deep_caverns' as const,
      coreId: 'earth_core',
      expectedRecipe: 'recipe_mountain_chestplate',
      expectedFlag: 'earth_guardian_defeated',
    },
    {
      bossId: 'water_guardian',
      biome: 'water_coast' as const,
      layer: 'surface' as const,
      coreId: 'water_core',
      expectedRecipe: 'recipe_water_spear',
      expectedFlag: 'water_guardian_defeated',
    },
    {
      bossId: 'fire_guardian',
      biome: 'fire_volcanic' as const,
      layer: 'lava_world' as const,
      coreId: 'fire_core',
      expectedRecipe: 'recipe_fire_guardian_helm',
      expectedFlag: 'fire_guardian_defeated',
    },
  ];

  for (let i = 0; i < sequence.length; i += 1) {
    const step = sequence[i];
    const summonRes = bossSystem.tryBeginSummon(step.bossId, {
      currentBiome: step.biome,
      currentLayer: step.layer,
      hasSummonItem: true,
      tileX: 500 + i * 10,
      tileY: 100,
    });
    assert.equal(summonRes.ok, true, `${step.bossId} should summon in arbitrary order`);

    const defeatRecord = bossSystem.completeBossDefeat({
      xpAwarded: 400,
      copperAwarded: 650,
      ancientTokensAwarded: 4,
    });
    assert.ok(defeatRecord);
    assert.equal(defeatRecord.firstKill, true);
    assert.equal(bossSystem.hasWorldFlag(step.expectedFlag), true);
    assert.equal(crafting.isRecipeUnlocked(step.expectedRecipe), true);

    inventory.addItem(step.coreId, 1, 'legendary');

    if (i < 3) {
      assert.equal(bossSystem.hasWorldFlag(ALL_ELEMENTAL_GUARDIANS_FLAG), false);
      assert.equal(crafting.isRecipeUnlocked('recipe_ancient_balance_seal'), false);
    }
  }

  assert.equal(hasAllElementalGuardiansDefeated(bossSystem.getDefeatedBossIds()), true);
  assert.equal(bossSystem.hasWorldFlag(ALL_ELEMENTAL_GUARDIANS_FLAG), true);
  assert.ok(emittedFlags[3]?.includes(ALL_ELEMENTAL_GUARDIANS_FLAG));
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_balance_seal'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_iron_sword'), true);

  // Craft Ancient Balance Seal at Elemental Forge Lv1 using the 4 cores
  const craftResult = crafting.craft('recipe_ancient_balance_seal', 1, inventory, {
    elemental_forge: 1,
  });
  assert.equal(craftResult.ok, true);

  const countInInventory = (itemId: string): number => {
    let total = 0;
    for (let i = 0; i < 10; i += 1) {
      const s = inventory.getSlot(i);
      if (s && s.itemId === itemId) total += s.count;
    }
    for (let i = 0; i < 30; i += 1) {
      const s = inventory.getMainSlot(i);
      if (s && s.itemId === itemId) total += s.count;
    }
    return total;
  };

  assert.equal(countInInventory('ancient_balance_seal'), 1);
  assert.equal(countInInventory('fire_core'), 0);
  assert.equal(countInInventory('water_core'), 0);
  assert.equal(countInInventory('earth_core'), 0);
  assert.equal(countInInventory('air_core'), 0);
});

test('BossSystem runs Final Boss 5-phase lifecycle, emits STORY_COMPLETED once, unlocks Mythic recipes, and supports endgame rematch', async () => {
  const { InventorySystem } = await import('./InventorySystem');
  const {
    ELEMENTAL_GUARDIAN_IDS,
    ENDGAME_UNLOCKED_FLAG,
    FINAL_BOSS_ID,
    MAIN_STORY_COMPLETED_FLAG,
  } = await import('./bossLogic');

  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const crafting = new CraftingSystem();
  const inventory = new InventorySystem(false);

  const storyEvents: Array<{ bossId: string; bossName: string }> = [];
  const phaseTransitions: string[] = [];

  bus.on('STORY_COMPLETED', (ev) => {
    storyEvents.push({ bossId: ev.bossId, bossName: ev.bossName });
  });
  bus.on('BOSS_PHASE_CHANGED', (ev) => {
    phaseTransitions.push(`${ev.previousPhase}->${ev.newPhase}`);
  });
  bus.on('BOSS_DEFEATED', ({ bossId }) => {
    crafting.unlockBossRewardRecipes(bossId);
  });

  // Blocked before defeating all 4 Elemental Guardians
  const blockedSummon = bossSystem.tryBeginSummon(FINAL_BOSS_ID, {
    currentBiome: 'starter_forest',
    hasSummonItem: true,
    tileX: 500,
    tileY: 90,
  });
  assert.equal(blockedSummon.ok, false);
  assert.equal(blockedSummon.reason, 'missing_prerequisites');

  // Restore 4 defeated Elemental Guardians
  bossSystem.restoreProgression({
    defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
    worldFlags: ['all_elemental_guardians_defeated'],
  });

  // Summon Final Boss in starter_forest (any biome allowed)
  const firstSummon = bossSystem.tryBeginSummon(FINAL_BOSS_ID, {
    currentBiome: 'starter_forest',
    hasSummonItem: true,
    tileX: 520,
    tileY: 90,
  });
  assert.equal(firstSummon.ok, true);
  assert.equal(bossSystem.getActivePhaseNumber(), 1);

  // Transition through Phases 2, 3, 4, 5
  assert.equal(bossSystem.notifyBossHpChanged(1400, 1800)?.phaseNumber, 2);
  assert.equal(bossSystem.notifyBossHpChanged(1050, 1800)?.phaseNumber, 3);
  assert.equal(bossSystem.notifyBossHpChanged(700, 1800)?.phaseNumber, 4);
  assert.equal(bossSystem.notifyBossHpChanged(350, 1800)?.phaseNumber, 5);
  assert.deepEqual(phaseTransitions, ['1->2', '2->3', '3->4', '4->5']);

  // First kill: sets all 4 endgame flags, emits STORY_COMPLETED once, unlocks Mythic recipes
  const firstDefeat = bossSystem.completeBossDefeat({
    xpAwarded: 1000,
    copperAwarded: 1750,
    ancientTokensAwarded: 10,
  });
  assert.ok(firstDefeat);
  assert.equal(firstDefeat.firstKill, true);
  assert.equal(bossSystem.hasDefeatedBoss(FINAL_BOSS_ID), true);
  assert.equal(bossSystem.hasWorldFlag('final_boss_defeated'), true);
  assert.equal(bossSystem.hasWorldFlag(MAIN_STORY_COMPLETED_FLAG), true);
  assert.equal(bossSystem.hasWorldFlag(ENDGAME_UNLOCKED_FLAG), true);
  assert.equal(bossSystem.hasWorldFlag('ancient_echoes_unlocked'), true);
  assert.equal(storyEvents.length, 1);
  assert.equal(storyEvents[0]?.bossId, FINAL_BOSS_ID);

  assert.equal(crafting.isRecipeUnlocked('recipe_blade_of_balance'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_crown_of_balance'), true);

  // Craft Mythic Blade of Balance & Crown of Balance at Elemental Forge Lv1
  inventory.addItem('balance_core', 2, 'mythic');
  inventory.addItem('fire_iron_ingot', 4, 'rare');
  inventory.addItem('water_silver_ingot', 4, 'rare');
  inventory.addItem('sky_crystal', 4, 'rare');
  inventory.addItem('ancient_stone', 8, 'uncommon');

  const craftBlade = crafting.craft('recipe_blade_of_balance', 1, inventory, {
    elemental_forge: 1,
  });
  assert.equal(craftBlade.ok, true);
  const craftCrown = crafting.craft('recipe_crown_of_balance', 1, inventory, {
    elemental_forge: 1,
  });
  assert.equal(craftCrown.ok, true);

  // Second kill (repeatable endgame rematch): must NOT re-emit STORY_COMPLETED
  const secondSummon = bossSystem.tryBeginSummon(FINAL_BOSS_ID, {
    currentBiome: 'air_sky',
    hasSummonItem: true,
    tileX: 540,
    tileY: 85,
  });
  assert.equal(secondSummon.ok, true);
  const secondDefeat = bossSystem.completeBossDefeat({
    xpAwarded: 1000,
    copperAwarded: 1850,
    ancientTokensAwarded: 10,
  });
  assert.ok(secondDefeat);
  assert.equal(secondDefeat.firstKill, false);
  assert.equal(storyEvents.length, 1);
});

test('v1.6.1 BossSystem Frost Lord defeat unlocks 3 Frost Lord boss-reward recipes without affecting Ancient Balance Seal', async () => {
  const { InventorySystem } = await import('./InventorySystem');
  const { FROST_LORD_ID, hasAllElementalGuardiansDefeated } = await import('./bossLogic');

  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const crafting = new CraftingSystem();
  const inventory = new InventorySystem(false);

  assert.equal(crafting.isRecipeUnlocked('recipe_frost_lord_scepter'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_glacier_chestplate'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_permafrost_trinket'), false);

  bus.on('BOSS_DEFEATED', ({ bossId }) => {
    crafting.unlockBossRewardRecipes(bossId);
    crafting.unlockAncientBalanceSealIfReady({
      inventory,
      defeatedBossIds: bossSystem.getDefeatedBossIds(),
    });
  });

  const summon = bossSystem.tryBeginSummon(FROST_LORD_ID, {
    currentBiome: 'frost_glacier',
    currentLayer: 'surface',
    hasSummonItem: true,
    tileX: 900,
    tileY: 110,
  });
  assert.equal(summon.ok, true);

  const defeat = bossSystem.completeBossDefeat({
    xpAwarded: 500,
    copperAwarded: 820,
    ancientTokensAwarded: 5,
  });
  assert.ok(defeat);
  assert.equal(defeat.firstKill, true);
  assert.equal(bossSystem.hasWorldFlag('frost_lord_defeated'), true);
  assert.equal(bossSystem.hasWorldFlag('frost_tier_mastered'), true);
  assert.equal(hasAllElementalGuardiansDefeated(bossSystem.getDefeatedBossIds()), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_balance_seal'), false);

  // All 3 Frost Lord recipes unlocked and craftable at Elemental Forge Lv1
  assert.equal(crafting.isRecipeUnlocked('recipe_frost_lord_scepter'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_glacier_chestplate'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_permafrost_trinket'), true);

  inventory.addItem('frost_core', 3, 'legendary');
  inventory.addItem('frost_iron_ingot', 16, 'rare');
  inventory.addItem('frost_crystal', 16, 'rare');
  inventory.addItem('frost_essence', 10, 'rare');

  assert.equal(
    crafting.craft('recipe_frost_lord_scepter', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(
    crafting.craft('recipe_glacier_chestplate', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(
    crafting.craft('recipe_permafrost_trinket', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(inventory.countItem('frost_lord_scepter'), 1);
  assert.equal(inventory.countItem('glacier_chestplate'), 1);
  assert.equal(inventory.countItem('permafrost_trinket'), 1);
});

test('v1.8.1 BossSystem Storm Titan defeat unlocks 3 Lightning boss-reward recipes without affecting Ancient Balance Seal', async () => {
  const { InventorySystem } = await import('./InventorySystem');
  const { STORM_TITAN_ID, hasAllElementalGuardiansDefeated } = await import('./bossLogic');

  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const crafting = new CraftingSystem();
  const inventory = new InventorySystem(false);

  assert.equal(crafting.isRecipeUnlocked('recipe_storm_titan_hammer'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_tempest_plate'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_lightning_conduit_trinket'), false);

  bus.on('BOSS_DEFEATED', ({ bossId }) => {
    crafting.unlockBossRewardRecipes(bossId);
    crafting.unlockAncientBalanceSealIfReady({
      inventory,
      defeatedBossIds: bossSystem.getDefeatedBossIds(),
    });
  });

  const summon = bossSystem.tryBeginSummon(STORM_TITAN_ID, {
    currentBiome: 'storm_peaks',
    currentLayer: 'sky',
    hasSummonItem: true,
    tileX: 980,
    tileY: 32,
  });
  assert.equal(summon.ok, true);

  // Drop HP to 50% -> Phase 2 (supercell_storm)
  const p2 = bossSystem.notifyBossHpChanged(625, 1250);
  assert.equal(p2?.phaseNumber, 2);
  assert.equal(p2?.arenaEffectId, 'supercell_storm');

  const defeat = bossSystem.completeBossDefeat({
    xpAwarded: 550,
    copperAwarded: 920,
    ancientTokensAwarded: 5,
  });
  assert.ok(defeat);
  assert.equal(defeat.firstKill, true);
  assert.equal(bossSystem.hasWorldFlag('storm_titan_defeated'), true);
  assert.equal(bossSystem.hasWorldFlag('lightning_tier_mastered'), true);
  assert.equal(hasAllElementalGuardiansDefeated(bossSystem.getDefeatedBossIds()), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_balance_seal'), false);

  // All 3 Storm Titan recipes unlocked and craftable at Elemental Forge Lv1
  assert.equal(crafting.isRecipeUnlocked('recipe_storm_titan_hammer'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_tempest_plate'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_lightning_conduit_trinket'), true);

  inventory.addItem('storm_core', 3, 'legendary');
  inventory.addItem('volt_ingot', 20, 'rare');
  inventory.addItem('lightning_crystal', 16, 'rare');
  inventory.addItem('volt_essence', 12, 'rare');

  assert.equal(
    crafting.craft('recipe_storm_titan_hammer', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(
    crafting.craft('recipe_tempest_plate', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(
    crafting.craft('recipe_lightning_conduit_trinket', 1, inventory, { elemental_forge: 1 }).ok,
    true
  );
  assert.equal(inventory.countItem('storm_titan_hammer'), 1);
  assert.equal(inventory.countItem('tempest_plate'), 1);
  assert.equal(inventory.countItem('lightning_conduit_trinket'), 1);
});
