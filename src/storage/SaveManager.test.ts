import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import type { SaveData } from '../data/types';
import { ChestSystem, makeChestKey } from '../systems/ChestSystem';
import { CraftingSystem } from '../systems/CraftingSystem';
import { HusbandrySystem } from '../systems/HusbandrySystem';
import { InventorySystem } from '../systems/InventorySystem';
import { carveDungeonsIntoWorld } from '../world/DungeonGenerator';
import { DEFAULT_WORLD_SEED, generateWorld } from '../world/WorldGenerator';
import {
  buildSaveExportFilename,
  parseAndValidateSaveJson,
  validateAndPrepareImportedSave,
} from './BackupManager';
import { InMemorySaveStorageAdapter } from './IndexedDBStore';
import { CURRENT_SAVE_SCHEMA_VERSION, MigrationManager } from './MigrationManager';
import { SaveManager } from './SaveManager';
import { WorldDeltaTracker } from './WorldDeltaTracker';

test('SaveManager performs full Save -> Reset -> Load round-trip preserving world delta, inventory, equipment, chests, and time', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);

  // Use small world for fast deterministic round-trip test
  const seed = 424242;
  const generated = generateWorld(seed, 'small');
  const world = generated.world;
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Mutate world: mine one block below spawn, place a wooden chest next to spawn
  const minedY = sy + 2;
  const chestX = sx + 2;
  const chestY = sy;
  world.setFg(sx, minedY, BLOCK_ID.AIR);
  deltaTracker.recordChange(sx, minedY, 'fg', BLOCK_ID.AIR);

  world.setFg(chestX, chestY, BLOCK_ID.WOODEN_CHEST);
  deltaTracker.recordChange(chestX, chestY, 'fg', BLOCK_ID.WOODEN_CHEST);

  // Create Tier 2 chest with an item inside
  const chestKey = makeChestKey(chestX, chestY);
  chests.createChest(chestX, chestY);
  chests.setSlot(chestKey, 0, {
    itemId: 'fire_crystal',
    count: 9,
    rarity: 'epic',
    upgradeLevel: 0,
  });
  chests.upgradeChest(chestKey);

  // Put equipment on player and an item in Main Inventory
  inventory.setMainSlot(4, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inventory.equipItem({ container: 'main', index: 4 });
  inventory.setMainSlot(7, { itemId: 'stone', count: 77, rarity: 'common', upgradeLevel: 0 });

  const writeResult = await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 1140, timePaused: true, isNight: false, ambientSkyFactor: 0.7 },
    player: { x: 1450.5, y: 812.25, facing: 'left' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: ['starter_forest', 'fire_volcanic'],
  });

  assert.ok(writeResult.sizeBytes > 100);
  assert.equal(writeResult.data.metadata.saveSchemaVersion, CURRENT_SAVE_SCHEMA_VERSION);
  assert.equal(writeResult.data.metadata.worldSeed, seed);

  // Reset in-memory runtime completely, then Load back
  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.equal(loaded.data.player.x, 1450.5);
  assert.equal(loaded.data.player.y, 812.25);
  assert.equal(loaded.data.player.facing, 'left');
  assert.equal(loaded.data.gameTime.day, 3);
  assert.equal(loaded.data.gameTime.minuteOfDay, 1140);

  const restoredBundle = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredBundle.world.getFg(sx, minedY), BLOCK_ID.AIR);
  assert.equal(restoredBundle.world.getFg(chestX, chestY), BLOCK_ID.WOODEN_CHEST);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getEquipmentSlot('helmet')?.itemId, 'iron_helmet');
  assert.equal(restoredInv.getMainSlot(7)?.itemId, 'stone');
  assert.equal(restoredInv.getMainSlot(7)?.count, 77);

  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  const restoredChest = restoredChests.getChestAt(chestX, chestY);
  assert.ok(restoredChest);
  assert.equal(restoredChest.tier, 2);
  assert.equal(restoredChest.capacity, 36);
  assert.deepEqual(restoredChest.slots[0], {
    itemId: 'fire_crystal',
    count: 9,
    rarity: 'epic',
    upgradeLevel: 0,
  });
});

test('MigrationManager upgrades legacy v0 save schema cleanly to v1', () => {
  const migrator = new MigrationManager();
  const legacyV0 = {
    saveSchemaVersion: 0,
    worldSeed: 991122,
    worldSize: 'small',
    player: { x: 400, y: 200, facing: 'right' },
    hotbar: [{ itemId: 'wooden_pickaxe', count: 1, rarity: 'common', upgradeLevel: 0 }],
  };

  const migrated = migrator.migrate(legacyV0);
  assert.equal(migrated.migratedFromVersion, 0);
  assert.equal(migrated.stepsApplied, 1);
  assert.equal(migrated.data.metadata.saveSchemaVersion, CURRENT_SAVE_SCHEMA_VERSION);
  assert.equal(migrated.data.metadata.worldSeed, 991122);
  assert.equal(migrated.data.metadata.worldSize, 'small');
  assert.equal(migrated.data.inventory.hotbar.length, 10);
  assert.equal(migrated.data.inventory.main.length, 30);
  assert.equal(migrated.data.inventory.hotbar[0]?.itemId, 'wooden_pickaxe');
  assert.equal(migrated.data.inventory.equipment.helmet, null);
});

test('BackupManager rejects malformed, empty, or schema-invalid JSON cleanly', () => {
  const emptyRes = parseAndValidateSaveJson('');
  assert.equal(emptyRes.ok, false);

  const syntaxRes = parseAndValidateSaveJson('{ invalid json !!!');
  assert.equal(syntaxRes.ok, false);

  const futureVersionRes = parseAndValidateSaveJson(
    JSON.stringify({ metadata: { saveSchemaVersion: 999 } })
  );
  assert.equal(futureVersionRes.ok, false);

  const missingFieldsRes = parseAndValidateSaveJson(
    JSON.stringify({ metadata: { saveSchemaVersion: 1, worldSeed: 123, worldSize: 'small' } })
  );
  assert.equal(missingFieldsRes.ok, false);
});

test('SaveManager persists Phase 3.4 crafting progression (unlocked, favorites, tracked, nearbyChests) and placed stations', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(515151, 'small');
  const world = generated.world;
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place Furnace Lv1 and Anvil in world
  world.setFg(sx + 2, sy, BLOCK_ID.FURNACE);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.FURNACE);
  world.setFg(sx + 3, sy, BLOCK_ID.ANVIL);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.ANVIL);

  // Unlock iron recipes + special recipes, mark favorite & tracked, toggle nearby chests off
  crafting.handleItemCollected('iron_ore');
  crafting.unlockRecipe('recipe_fire_iron_sword');
  crafting.toggleFavorite('recipe_iron_sword');
  crafting.toggleTrackRecipe('recipe_iron_sword');
  crafting.toggleTrackRecipe('recipe_iron_pickaxe');
  crafting.setUseNearbyChests(false);

  await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
  });

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy), BLOCK_ID.FURNACE);
  assert.equal(restoredWorld.world.getFg(sx + 3, sy), BLOCK_ID.ANVIL);

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_iron_sword'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_fire_iron_sword'), true);
  assert.equal(restoredCrafting.isFavorite('recipe_iron_sword'), true);
  assert.equal(restoredCrafting.isTracked('recipe_iron_sword'), true);
  assert.equal(restoredCrafting.isTracked('recipe_iron_pickaxe'), true);
  assert.equal(restoredCrafting.getUseNearbyChests(), false);
});

test('SaveManager persists Phase 4.1 character progression (level, xp, unspentStatPoints, baseStats, hp, mana) and preserves legacy save compatibility', async () => {
  const { CharacterStatsSystem } = await import('../systems/CharacterStatsSystem');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(616161, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  // Equip full Iron Set for set bonus + max HP check
  inventory.setMainSlot(0, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'iron_chestplate', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'iron_greaves', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inventory.equipItem({ container: 'main', index: 0 });
  inventory.equipItem({ container: 'main', index: 1 });
  inventory.equipItem({ container: 'main', index: 2 });

  const eq = inventory.getFullSnapshot(null).equipment;
  const stats = new CharacterStatsSystem(eq);
  stats.grantXp(190); // v4.0.1 Lv1->2 requires 140 XP -> Level 2, 50 XP, 3 unspent stat points
  assert.equal(stats.allocatePoint('vitality', eq), true);
  assert.equal(stats.allocatePoint('strength', eq), true);
  stats.applyDamage(20);
  stats.spendMana(15);

  const serializedStats = stats.serializeState();
  await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      ...serializedStats,
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.equal(loaded.data.player.level, 2);
  assert.equal(loaded.data.player.xp, 50);
  assert.equal(loaded.data.player.unspentStatPoints, 1);
  assert.equal(loaded.data.player.baseStats?.vitality, 6);
  assert.equal(loaded.data.player.baseStats?.strength, 6);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  const restoredEq = restoredInv.getFullSnapshot(null).equipment;
  const restoredStats = new CharacterStatsSystem(restoredEq);
  restoredStats.restoreState(loaded.data.player, restoredEq);

  assert.equal(restoredStats.getLevel(), 2);
  assert.equal(restoredStats.getXp(), 50);
  assert.equal(restoredStats.getUnspentStatPoints(), 1);
  assert.equal(restoredStats.getBaseStats().vitality, 6);
  assert.equal(restoredStats.getBaseStats().strength, 6);
  // v4.0.1: Base 100 + 6*6 (36) + Iron Set (+20) = 156 Max HP; took 20 dmg -> 136 HP; Mana 50 + 5*5 = 75 -> spent 15 -> 60
  assert.equal(restoredStats.getDerivedStats().maxHealth, 156);
  assert.equal(restoredStats.getHp(), 136);
  assert.equal(restoredStats.getMana(), 60);

  // Legacy pre-4.1 save without progression fields restores clean Level 1 defaults
  const legacyStats = new CharacterStatsSystem(restoredEq);
  legacyStats.restoreState(undefined, restoredEq);
  assert.equal(legacyStats.getLevel(), 1);
  assert.equal(legacyStats.getXp(), 0);
  assert.equal(legacyStats.getBaseStats().strength, 5);
  assert.equal(legacyStats.getHp(), legacyStats.getDerivedStats().maxHealth);
});

test('SaveManager persists Phase 4.2 activeSpells (4 slots) across Save -> Load and restores defaults for legacy saves', async () => {
  const { SpellSystem } = await import('../systems/SpellSystem');
  const { DEFAULT_ACTIVE_SPELL_IDS } = await import('../data/SpellRegistry');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(717171, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const customSpells: Array<string | null> = [
    'wind_blade',
    'stone_spikes',
    null,
    'fireball',
  ];

  await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      activeSpells: customSpells,
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.deepEqual(loaded.data.player.activeSpells, customSpells);

  const restoredSpellSystem = new SpellSystem();
  restoredSpellSystem.restoreActiveSpells(loaded.data.player.activeSpells);
  assert.deepEqual(restoredSpellSystem.getActiveSpellIds(), customSpells);

  // Legacy save missing activeSpells defaults to the 4 starter spells
  const legacySpellSystem = new SpellSystem();
  legacySpellSystem.restoreActiveSpells(undefined);
  assert.deepEqual(legacySpellSystem.getActiveSpellIds(), [...DEFAULT_ACTIVE_SPELL_IDS]);
});

test('SaveManager persists Phase 4.3 player wallet (copper + ancientTokens) across Save -> Load and defaults cleanly for legacy saves', async () => {
  const { normalizeWallet } = await import('../systems/LootSystem');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(818181, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 1320, timePaused: false, isNight: true, ambientSkyFactor: 0.25 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'left',
      wallet: { copper: 1234, ancientTokens: 3 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.deepEqual(loaded.data.player.wallet, { copper: 1234, ancientTokens: 3 });

  // Legacy save missing wallet normalizes to 0 copper / 0 ancientTokens
  assert.deepEqual(normalizeWallet(undefined), { copper: 0, ancientTokens: 0 });
});

test('SaveManager persists Phase 5.1 defeatedBossIds, worldFlags, and boss-unlocked recipes with legacy compatibility', async () => {
  const { BossSystem } = await import('../systems/BossSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(919191, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const bossSystem = new BossSystem(new TypedEventBus());

  assert.equal(
    bossSystem.tryBeginSummon('ancient_root_guardian', {
      currentBiome: 'starter_forest',
      hasSummonItem: true,
      tileX: 400,
      tileY: 100,
    }).ok,
    true
  );
  bossSystem.completeBossDefeat({
    xpAwarded: 250,
    copperAwarded: 450,
    ancientTokensAwarded: 3,
  });
  crafting.unlockBossRewardRecipes('ancient_root_guardian');

  await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 800, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      wallet: { copper: 450, ancientTokens: 3 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    bossProgression: bossSystem.serializeProgression(),
  });

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.deepEqual(loaded.data.progression.defeatedBossIds, ['ancient_root_guardian']);
  assert.ok(loaded.data.progression.worldFlags?.includes('root_guardian_defeated'));
  assert.ok(loaded.data.progression.worldFlags?.includes('advanced_anvil_unlocked'));
  assert.ok(loaded.data.progression.worldFlags?.includes('elemental_temples_revealed'));

  const restoredBoss = new BossSystem(new TypedEventBus());
  restoredBoss.restoreProgression(loaded.data.progression);
  assert.equal(restoredBoss.hasDefeatedBoss('ancient_root_guardian'), true);
  assert.equal(restoredBoss.hasWorldFlag('advanced_anvil_unlocked'), true);

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_advanced_anvil'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_root_guardian_blade'), true);

  // Legacy save without defeatedBossIds / worldFlags restores cleanly to empty
  const legacyBoss = new BossSystem(new TypedEventBus());
  legacyBoss.restoreProgression(undefined);
  assert.deepEqual(legacyBoss.getDefeatedBossIds(), []);
  assert.deepEqual(legacyBoss.getWorldFlags(), []);
});

test('SaveManager persists Phase 5.2 4 Elemental Guardians progress, all_elemental_guardians_defeated flag, and ancient_balance_seal item', async () => {
  const { BossSystem } = await import('../systems/BossSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const { ALL_ELEMENTAL_GUARDIANS_FLAG, getDefeatedElementalGuardianCount } = await import(
    '../systems/bossLogic'
  );
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(525252, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const bossSystem = new BossSystem(new TypedEventBus());

  const guardians: ReadonlyArray<{
    id: string;
    biome: 'fire_volcanic' | 'water_coast' | 'earth_highlands' | 'air_sky';
  }> = [
    { id: 'air_guardian', biome: 'air_sky' },
    { id: 'earth_guardian', biome: 'earth_highlands' },
    { id: 'water_guardian', biome: 'water_coast' },
    { id: 'fire_guardian', biome: 'fire_volcanic' },
  ];

  for (const g of guardians) {
    assert.equal(
      bossSystem.tryBeginSummon(g.id, {
        currentBiome: g.biome,
        hasSummonItem: true,
        tileX: 300,
        tileY: 90,
      }).ok,
      true
    );
    bossSystem.completeBossDefeat({
      xpAwarded: 400,
      copperAwarded: 650,
      ancientTokensAwarded: 4,
    });
    crafting.unlockBossRewardRecipes(g.id);
  }
  crafting.unlockAncientBalanceSealIfReady({
    inventory,
    defeatedBossIds: bossSystem.getDefeatedBossIds(),
  });
  inventory.setHotbarSlot(5, {
    itemId: 'ancient_balance_seal',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 0,
  });

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 5, minuteOfDay: 900, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      wallet: { copper: 2600, ancientTokens: 16 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    bossProgression: bossSystem.serializeProgression(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredBoss = new BossSystem(new TypedEventBus());
  restoredBoss.restoreProgression(loaded.data.progression);
  assert.equal(getDefeatedElementalGuardianCount(restoredBoss.getDefeatedBossIds()), 4);
  assert.equal(restoredBoss.hasWorldFlag(ALL_ELEMENTAL_GUARDIANS_FLAG), true);

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_ancient_balance_seal'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_storm_bow'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_mountain_chestplate'), true);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getSlot(5)?.itemId, 'ancient_balance_seal');
  assert.equal(restoredInv.getSlot(5)?.rarity, 'legendary');
});

test('SaveManager persists Phase 5.3 Final Boss defeat, endgame world flags, Mythic recipes, and Mythic items', async () => {
  const { BossSystem } = await import('../systems/BossSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const {
    ELEMENTAL_GUARDIAN_IDS,
    ENDGAME_UNLOCKED_FLAG,
    FINAL_BOSS_ID,
    MAIN_STORY_COMPLETED_FLAG,
  } = await import('../systems/bossLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(535353, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const bossSystem = new BossSystem(new TypedEventBus());

  bossSystem.restoreProgression({
    defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
    worldFlags: ['all_elemental_guardians_defeated'],
  });

  assert.equal(
    bossSystem.tryBeginSummon(FINAL_BOSS_ID, {
      currentBiome: 'starter_forest',
      hasSummonItem: true,
      tileX: 300,
      tileY: 90,
    }).ok,
    true
  );
  bossSystem.completeBossDefeat({
    xpAwarded: 1000,
    copperAwarded: 1800,
    ancientTokensAwarded: 10,
  });
  crafting.unlockBossRewardRecipes(FINAL_BOSS_ID);

  inventory.setHotbarSlot(5, {
    itemId: 'blade_of_balance',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });
  inventory.setHotbarSlot(6, {
    itemId: 'crown_of_balance',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });
  inventory.setHotbarSlot(7, {
    itemId: 'balance_core',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });
  inventory.setHotbarSlot(8, {
    itemId: 'balance_guardian_trophy',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 9, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      wallet: { copper: 4400, ancientTokens: 26 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    bossProgression: bossSystem.serializeProgression(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredBoss = new BossSystem(new TypedEventBus());
  restoredBoss.restoreProgression(loaded.data.progression);
  assert.equal(restoredBoss.hasDefeatedBoss(FINAL_BOSS_ID), true);
  assert.equal(restoredBoss.hasWorldFlag('final_boss_defeated'), true);
  assert.equal(restoredBoss.hasWorldFlag(MAIN_STORY_COMPLETED_FLAG), true);
  assert.equal(restoredBoss.hasWorldFlag(ENDGAME_UNLOCKED_FLAG), true);
  assert.equal(restoredBoss.hasWorldFlag('ancient_echoes_unlocked'), true);

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_blade_of_balance'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_crown_of_balance'), true);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getSlot(5)?.itemId, 'blade_of_balance');
  assert.equal(restoredInv.getSlot(5)?.rarity, 'mythic');
  assert.equal(restoredInv.getSlot(6)?.itemId, 'crown_of_balance');
  assert.equal(restoredInv.getSlot(7)?.itemId, 'balance_core');
  assert.equal(restoredInv.getSlot(8)?.itemId, 'balance_guardian_trophy');
});

test('SaveManager persists Phase 6.1 Fog of War, discovered biomes, personal pins, and active Ancient Waystones', async () => {
  const { ExplorationSystem } = await import('../systems/ExplorationSystem');
  const { TypedEventBus } = await import('../core/EventBus');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(616161, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  const exploration = new ExplorationSystem(new TypedEventBus());
  const spawn = generated.result.spawnTile;
  exploration.resetForNewWorld(generated.world, spawn.x, spawn.y);

  // Move to another biome target & activate an Ancient Waystone + add Personal Pins
  const fireTarget = generated.result.teleportTargets.fire_volcanic;
  const stepRes = exploration.stepPlayerPosition(generated.world, fireTarget.x, fireTarget.y);
  assert.ok(stepRes.revealedTiles > 0);
  assert.equal(stepRes.newlyDiscoveredBiome?.biomeId, 'fire_volcanic');

  const wsRes = exploration.activateWaystone(generated.world, spawn.x + 2, spawn.y, 'Orman Kapısı');
  assert.equal(wsRes.created, true);
  const pin = exploration.addPin({
    name: 'Volkanik Maden',
    note: 'Ateş demiri zengin',
    category: 'resource',
    tileX: fireTarget.x,
    tileY: fireTarget.y,
  });

  const expectedFogCopy = new Uint8Array(generated.world.fogMap);
  const expectedPct = exploration.getExploredPercent();

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 640, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: fireTarget.x * 16,
      y: fireTarget.y * 16,
      facing: 'right',
      wallet: { copper: 100, ancientTokens: 0 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: Array.from(exploration.getDiscoveredBiomeIds()),
    crafting: crafting.serializeState(),
    exploration: exploration.serializeSaveData(generated.world),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.ok(saved.data.exploration?.fogEncoded.startsWith('rle1:'));

  // Load into a clean fresh world and restore ExplorationSystem
  const loaded = await manager.loadGame();
  assert.ok(loaded);
  const restoredWorldPack = manager.restoreWorldFromSave(loaded.data);

  // Bit-exact Fog of War check
  assert.equal(restoredWorldPack.world.fogMap.length, expectedFogCopy.length);
  for (let i = 0; i < expectedFogCopy.length; i += 1) {
    assert.equal(restoredWorldPack.world.fogMap[i], expectedFogCopy[i]);
  }

  const restoredExploration = new ExplorationSystem(new TypedEventBus());
  restoredExploration.restoreFromSave(
    restoredWorldPack.world,
    loaded.data.exploration,
    loaded.data.progression.discoveredBiomes,
    fireTarget.x,
    fireTarget.y
  );

  assert.equal(restoredExploration.getExploredPercent(), expectedPct);
  assert.equal(restoredExploration.getDiscoveredBiomeIds().includes('starter_forest'), true);
  assert.equal(restoredExploration.getDiscoveredBiomeIds().includes('fire_volcanic'), true);

  const snap = restoredExploration.getSnapshot();
  assert.equal(snap.waystones.length, 1);
  assert.equal(snap.waystones[0].name, 'Orman Kapısı');
  assert.equal(snap.waystones[0].tileX, spawn.x + 2);
  assert.equal(snap.pins.length, 1);
  assert.equal(snap.pins[0].id, pin.id);
  assert.equal(snap.pins[0].name, 'Volkanik Maden');
  assert.equal(snap.pins[0].category, 'resource');
});

test('SaveManager persists Phase 6.2 dungeons, solved puzzles, opened chests, disabled traps, guardians, mined dungeon bricks, and recipe tomes', async () => {
  const { carveDungeonsIntoWorld } = await import('../world/DungeonGenerator');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(626262, 'small');
  const carved = carveDungeonsIntoWorld(
    generated.world,
    626262,
    generated.result.spawnTile,
    generated.result.teleportTargets,
    4
  );
  const crypt = carved.structures[0];
  assert.ok(crypt);

  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  // Mine a dungeon brick block on the outer roof and record in delta tracker
  const minedX = crypt.bounds.x + 1;
  const minedY = crypt.bounds.y;
  assert.equal(generated.world.getFg(minedX, minedY), BLOCK_ID.DUNGEON_BRICK);
  generated.world.setFg(minedX, minedY, BLOCK_ID.AIR);
  deltaTracker.recordChange(minedX, minedY, 'fg', BLOCK_ID.AIR);

  // Populate opened dungeon chest in ChestSystem & unlock exploration recipe from tome
  chests.createChest(crypt.chest.tileX, crypt.chest.tileY);
  chests.setSlot(crypt.chest.key, 0, {
    itemId: 'ancient_staff_tome',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 0,
  });
  crafting.unlockRecipe('recipe_ancient_crystal_staff');
  crafting.unlockRecipe('recipe_dart_trap');

  const disabledTrapKey = crypt.traps[0].key;
  const dungeonSave = {
    discoveredDungeonIds: [crypt.id],
    solvedPuzzleIds: [crypt.puzzle.id],
    openedChestKeys: [crypt.chest.key],
    disabledTrapKeys: [disabledTrapKey],
    defeatedGuardianIds: [crypt.guardian.id],
  };

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 520, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: crypt.entranceSpawnTile.x * 16,
      y: crypt.entranceSpawnTile.y * 16,
      facing: 'right',
      wallet: { copper: 450, ancientTokens: 3 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    dungeons: dungeonSave,
    dungeonVersion: 4,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.deepEqual(saved.data.dungeons, dungeonSave);

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.deepEqual(loaded.data.dungeons, dungeonSave);

  // Restore order must be generateWorld -> carveDungeonsIntoWorld -> applyDeltaToWorld -> computeWorldLighting
  const restored = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restored.dungeonStructures.length, 5);
  assert.equal(restored.world.getFg(minedX, minedY), BLOCK_ID.AIR);
  assert.equal(
    restored.world.getFg(crypt.chest.tileX, crypt.chest.tileY),
    BLOCK_ID.DUNGEON_CHEST
  );

  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  assert.equal(restoredChests.getChest(crypt.chest.key)?.slots[0]?.itemId, 'ancient_staff_tome');

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_dart_trap'), true);
});

test('SaveManager persists Phase 6.3 validated houses, housed NPCs, depleted shop stock, and learned Blacksmith recipe', async () => {
  const { NPCSystem } = await import('../systems/NPCSystem');
  const { TypedEventBus } = await import('../core/EventBus');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(636363, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const npcSystem = new NPCSystem(new TypedEventBus());

  // Stamp a valid 8x6 house right near spawn and record block deltas
  const originX = Math.max(12, generated.result.spawnTile.x - 4);
  const originY = Math.max(12, generated.result.spawnTile.y - 6);
  const setFgDelta = (x: number, y: number, id: number): void => {
    generated.world.setFg(x, y, id);
    deltaTracker.recordChange(x, y, 'fg', id);
  };
  const setBgDelta = (x: number, y: number, id: number): void => {
    generated.world.setBg(x, y, id);
    deltaTracker.recordChange(x, y, 'bg', id);
  };

  for (let x = originX - 1; x <= originX + 8; x += 1) {
    setFgDelta(x, originY - 1, BLOCK_ID.STONE);
    setFgDelta(x, originY + 6, BLOCK_ID.STONE);
  }
  for (let y = originY - 1; y <= originY + 6; y += 1) {
    setFgDelta(originX - 1, y, BLOCK_ID.STONE);
    setFgDelta(originX + 8, y, BLOCK_ID.STONE);
  }
  for (let y = originY; y < originY + 6; y += 1) {
    for (let x = originX; x < originX + 8; x += 1) {
      setFgDelta(x, y, BLOCK_ID.AIR);
      setBgDelta(x, y, 1);
    }
  }
  setFgDelta(originX - 1, originY + 5, BLOCK_ID.WOODEN_DOOR_CLOSED);
  setFgDelta(originX - 1, originY + 4, BLOCK_ID.WOODEN_DOOR_CLOSED);
  setFgDelta(originX + 1, originY + 5, BLOCK_ID.WOODEN_TABLE);
  setFgDelta(originX + 2, originY + 5, BLOCK_ID.WOODEN_CHAIR);
  setFgDelta(originX + 4, originY + 1, BLOCK_ID.TORCH);

  const check = npcSystem.checkAndRegisterHouse(generated.world, originX + 4, originY + 3);
  assert.equal(check.valid, true);

  const assign = npcSystem.assignNpcToHouse(
    'merchant',
    check.roomId,
    { wallet: { copper: 500, ancientTokens: 0 }, defeatedBossIds: [], hasAnvil: false }
  );
  assert.equal(assign.ok, true);

  const buyRes = npcSystem.buyFromNpc({
    npcId: 'merchant',
    itemId: 'torch',
    quantity: 4,
    wallet: { copper: 500, ancientTokens: 0 },
    inventory,
    defeatedBossIds: [],
  });
  assert.equal(buyRes.ok, true);

  const teachRes = npcSystem.teachRecipe('blacksmith', 'recipe_masterwork_ring', crafting);
  assert.equal(teachRes.ok, true);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: (originX + 4) * 16,
      y: (originY + 3) * 16,
      facing: 'right',
      wallet: buyRes.nextWallet,
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    npcs: npcSystem.serializeSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.ok(saved.data.npcs);
  assert.equal(saved.data.npcs.houses.length, 1);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  const restoredNpc = new NPCSystem(new TypedEventBus());
  restoredNpc.restoreSaveData(loaded.data.npcs, restoredCrafting);

  const snap = restoredNpc.getSnapshot({
    wallet: loaded.data.player.wallet ?? { copper: 0, ancientTokens: 0 },
    defeatedBossIds: [],
    hasAnvil: false,
    isNight: false,
  });
  assert.equal(snap.houses.length, 1);
  assert.equal(snap.housedCount, 1);
  const merchant = snap.npcs.find((n) => n.id === 'merchant');
  assert.equal(merchant?.housed, true);
  assert.equal(merchant?.houseRoomId, check.roomId);
  const torchOffer = merchant?.shopStock.find((s) => s.itemId === 'torch');
  assert.ok(torchOffer);
  assert.equal(torchOffer.remainingStock, torchOffer.maxStock - 4);
  assert.equal(restoredNpc.hasLearnedRecipe('recipe_masterwork_ring'), true);
  assert.equal(restoredCrafting.isRecipeUnlocked('recipe_masterwork_ring'), true);

  // Backward compatibility: loading an older save without `npcs` resets cleanly
  restoredNpc.restoreSaveData(undefined, restoredCrafting);
  assert.equal(restoredNpc.getHousedCount(), 0);
  assert.equal(restoredNpc.getValidatedHouses().length, 0);
});

test('SaveManager persists Phase 6.4 quests, worldEvents (major + overlapping traveling merchant), and meteor crater METEOR_ORE deltas', async () => {
  const { QuestSystem } = await import('../systems/QuestSystem');
  const { WorldEventSystem } = await import('../systems/WorldEventSystem');
  const { carveMeteorCrater, findSafeMeteorLandingTile } = await import(
    '../systems/worldEventLogic'
  );
  const { TypedEventBus } = await import('../core/EventBus');
  type BusType = import('../core/EventBus').AppEventMap;

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(646464, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const bus = new TypedEventBus<BusType>();
  const quests = new QuestSystem(bus, true);
  const worldEvents = new WorldEventSystem(bus);

  // Complete & claim Chapter 1, verify Chapter 2 activates, and accept a side quest
  quests.devCompleteAllActiveQuests();
  const claim = quests.claimQuest({
    questId: 'main_1_new_world',
    wallet: { copper: 100, ancientTokens: 0 },
    inventory,
  });
  assert.equal(claim.ok, true);
  assert.equal(quests.acceptQuest('hunt_slimes').ok, true);

  // Start Elemental Storm (major) + Traveling Merchant (minor) overlapping, deplete merchant stock
  assert.equal(
    worldEvents.tryStartEvent(
      'elemental_storm',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { stormElement: 'water', skipWarning: true }
    ).ok,
    true
  );
  assert.equal(
    worldEvents.tryStartEvent(
      'traveling_merchant',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      {
        skipWarning: true,
        merchantTile: {
          tileX: generated.result.spawnTile.x + 3,
          tileY: generated.result.spawnTile.y,
        },
      }
    ).ok,
    true
  );
  const firstOffer = worldEvents.getTravelingMerchantState().offers[0];
  assert.ok(firstOffer);
  assert.equal(worldEvents.consumeTravelingMerchantStock(firstOffer.itemId, 1), true);

  // Carve a safe meteor crater and record deltas
  const spot = findSafeMeteorLandingTile(
    generated.world,
    {
      spawnTile: { tileX: generated.result.spawnTile.x, tileY: generated.result.spawnTile.y },
      npcHomes: [],
      protectedBlocks: [],
      dungeonBounds: [],
      preferredNearX: generated.result.spawnTile.x,
    },
    () => 0.35
  );
  assert.ok(spot);
  const crater = carveMeteorCrater(generated.world, spot.tileX, spot.surfaceY);
  for (const mod of crater.modifiedTiles) {
    deltaTracker.recordChange(mod.x, mod.y, 'fg', mod.newId);
  }
  worldEvents.recordMeteorImpact();
  const sampleOreTile = crater.modifiedTiles.find((t) => t.newId === BLOCK_ID.METEOR_ORE);
  assert.ok(sampleOreTile);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 900, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      wallet: claim.nextWallet,
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    quests: quests.serializeSaveData(),
    worldEvents: worldEvents.serializeSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.ok(saved.data.quests);
  assert.ok(saved.data.worldEvents);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  // Restore world & verify meteor crater METEOR_ORE survived
  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(
    restoredWorld.world.getFg(sampleOreTile.x, sampleOreTile.y),
    BLOCK_ID.METEOR_ORE
  );

  // Restore quests & verify Chapter 1 completed + idempotency + Chapter 2 & hunt_slimes active
  const restoredQuests = new QuestSystem(new TypedEventBus<BusType>(), false);
  restoredQuests.restoreSaveData(loaded.data.quests);
  const qSnap = restoredQuests.getSnapshot();
  assert.equal(
    qSnap.quests.find((q) => q.definition.id === 'main_1_new_world')?.progress.status,
    'completed'
  );
  assert.equal(
    qSnap.quests.find((q) => q.definition.id === 'main_2_ancient_awakening')?.progress.status,
    'active'
  );
  assert.equal(
    qSnap.quests.find((q) => q.definition.id === 'hunt_slimes')?.progress.status,
    'active'
  );
  assert.equal(
    restoredQuests.claimQuest({
      questId: 'main_1_new_world',
      wallet: { copper: 0, ancientTokens: 0 },
    }).ok,
    false
  );

  // Restore worldEvents & verify active storm, traveling merchant stock, and meteor impact count
  const restoredEvents = new WorldEventSystem(new TypedEventBus<BusType>());
  restoredEvents.restoreSaveData(loaded.data.worldEvents);
  const evSnap = restoredEvents.getSnapshot();
  assert.equal(evSnap.activeMajor?.eventId, 'elemental_storm');
  assert.equal(evSnap.activeStormElement, 'water');
  assert.equal(evSnap.activeMinor?.eventId, 'traveling_merchant');
  assert.equal(evSnap.travelingMerchant.active, true);
  assert.equal(
    evSnap.travelingMerchant.remainingByItemId[firstOffer.itemId],
    firstOffer.maxStock - 1
  );
  assert.equal(evSnap.totalMeteorImpacts, 1);

  // Backward compatibility: undefined quests/worldEvents reset cleanly without throwing
  restoredQuests.restoreSaveData(undefined);
  assert.equal(
    restoredQuests.getSnapshot().quests.find((q) => q.definition.id === 'main_1_new_world')
      ?.progress.status,
    'active'
  );
  restoredEvents.restoreSaveData(undefined);
  assert.equal(restoredEvents.getSnapshot().activeMajor, null);
  assert.equal(restoredEvents.getSnapshot().travelingMerchant.active, false);

  quests.destroy();
});

test('SaveManager persists Phase 7.1 farming plots, tilled soil, campfire, bed respawn, active meal buff, and 4 profession masteries', async () => {
  const { FarmingSystem } = await import('../systems/FarmingSystem');
  const { ProfessionMasterySystem } = await import('../systems/ProfessionMasterySystem');
  const { applyMealBuff, normalizeLifeSystemsSaveData } = await import('../systems/lifeSystemsLogic');
  const { getItemById } = await import('../data/ItemRegistry');
  const { getTotalGameMinutes } = await import('../systems/farmingLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(717171, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place Tilled Soil (with Air directly above), Campfire, and Wooden Bed in world delta
  generated.world.setFg(sx + 2, sy, BLOCK_ID.AIR);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.AIR);
  generated.world.setFg(sx + 2, sy + 1, BLOCK_ID.TILLED_SOIL);
  deltaTracker.recordChange(sx + 2, sy + 1, 'fg', BLOCK_ID.TILLED_SOIL);
  generated.world.setFg(sx + 4, sy, BLOCK_ID.CAMPFIRE);
  deltaTracker.recordChange(sx + 4, sy, 'fg', BLOCK_ID.CAMPFIRE);
  generated.world.setFg(sx + 6, sy, BLOCK_ID.WOODEN_BED);
  deltaTracker.recordChange(sx + 6, sy, 'fg', BLOCK_ID.WOODEN_BED);

  // Plant & water Fire Pepper above Tilled Soil
  const farming = new FarmingSystem();
  const nowMinutes = getTotalGameMinutes(2, 600);
  farming.reset(nowMinutes);
  assert.ok(farming.plantSeed(generated.world, sx + 2, sy, 'fire_pepper_seed'));
  assert.ok(farming.waterPlotAt(sx + 2, sy, nowMinutes));
  farming.onTimeTick(generated.world, nowMinutes + 180);

  // Advance Farming & Cooking masteries independently
  const masteries = new ProfessionMasterySystem();
  masteries.grantXp('farming', 75);
  masteries.grantXp('cooking', 190);

  // Consume Spicy Fire Stew with Cooking mastery bonus
  const mealDef = getItemById('spicy_fire_stew');
  assert.ok(mealDef);
  const mealApplied = applyMealBuff(mealDef, masteries.getLevel('cooking'));
  assert.ok(mealApplied);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 780, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: sx * 16,
      y: sy * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    lifeSystems: {
      crops: farming.getSaveData(),
      respawnTile: { x: sx + 6, y: sy },
      activeMealBuff: mealApplied.buff,
      masteries: masteries.getAll(),
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.ok(saved.data.lifeSystems);
  assert.equal(saved.data.lifeSystems.crops.length, 1);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy + 1), BLOCK_ID.TILLED_SOIL);
  assert.equal(restoredWorld.world.getFg(sx + 4, sy), BLOCK_ID.CAMPFIRE);
  assert.equal(restoredWorld.world.getFg(sx + 6, sy), BLOCK_ID.WOODEN_BED);

  const normalizedLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  const restoredFarming = new FarmingSystem();
  restoredFarming.loadFromSave(normalizedLife.crops, nowMinutes + 180);
  const restoredPlot = restoredFarming.getPlotAt(sx + 2, sy);
  assert.ok(restoredPlot);
  assert.equal(restoredPlot.cropId, 'fire_pepper');
  assert.ok(restoredPlot.growthProgress > 0);
  assert.equal(restoredPlot.wateredUntilTotalMinutes, nowMinutes + 360);

  assert.deepEqual(normalizedLife.respawnTile, { x: sx + 6, y: sy });
  assert.equal(normalizedLife.activeMealBuff?.itemId, 'spicy_fire_stew');
  assert.equal(normalizedLife.activeMealBuff?.fireDamageBonus, 0.15);

  const restoredMasteries = new ProfessionMasterySystem();
  restoredMasteries.loadFromSave(normalizedLife.masteries);
  assert.equal(restoredMasteries.getLevel('farming'), masteries.getLevel('farming'));
  assert.equal(restoredMasteries.getLevel('cooking'), masteries.getLevel('cooking'));
  assert.equal(restoredMasteries.getLevel('fishing'), 1);
  assert.equal(restoredMasteries.getLevel('husbandry'), 1);

  // Backward compatibility: legacy save without lifeSystems resets cleanly
  const legacyLife = normalizeLifeSystemsSaveData(undefined);
  assert.equal(legacyLife.crops.length, 0);
  assert.equal(legacyLife.animals?.length ?? 0, 0);
  assert.equal(legacyLife.respawnTile, null);
  assert.equal(legacyLife.activeMealBuff, null);
  assert.equal(legacyLife.masteries.farming.level, 1);
});

test('Phase 7.2 Save/Load round-trip persists animals (chicken/cow), happiness, feeding, ready products, fishing/husbandry masteries, and handles legacy saves without animals', async () => {
  const { normalizeLifeSystemsSaveData } = await import('../systems/lifeSystemsLogic');
  const { ProfessionMasterySystem } = await import('../systems/ProfessionMasterySystem');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(727272, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const husbandry = new HusbandrySystem();
  const nowMinutes = 24 * 60 + 600;
  husbandry.reset(nowMinutes);

  const chickenRes = husbandry.spawnAnimal(generated.world, 'chicken', sx + 2, sy, nowMinutes);
  const cowRes = husbandry.spawnAnimal(generated.world, 'cow', sx + 5, sy, nowMinutes);
  assert.ok(chickenRes.ok && chickenRes.animal);
  assert.ok(cowRes.ok && cowRes.animal);

  husbandry.feedAnimal(chickenRes.animal.id, nowMinutes);
  husbandry.prepareAllProductsForTesting();

  const masteries = new ProfessionMasterySystem();
  masteries.grantXp('husbandry', 72);
  masteries.grantXp('fishing', 140);

  inventory.addItem('iron_fishing_rod', 1, 'uncommon');
  inventory.addItem('egg', 2, 'common');
  inventory.addItem('milk', 1, 'common');
  inventory.addItem('golden_koi', 1, 'rare');

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    lifeSystems: {
      crops: [],
      animals: husbandry.getSaveData(),
      respawnTile: null,
      activeMealBuff: null,
      masteries: masteries.getAll(),
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.lifeSystems?.animals?.length, 2);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  const restoredHusbandry = new HusbandrySystem();
  restoredHusbandry.loadFromSave(restoredLife.animals, nowMinutes);

  assert.equal(restoredHusbandry.getActiveCount(), 2);
  assert.equal(restoredHusbandry.getReadyProductCount(), 2);
  const restoredChicken = restoredHusbandry.getAllAnimals().find((a) => a.typeId === 'chicken');
  const restoredCow = restoredHusbandry.getAllAnimals().find((a) => a.typeId === 'cow');
  assert.ok(restoredChicken && restoredCow);
  assert.equal(restoredChicken.productReady, true);
  assert.equal(restoredCow.productReady, true);
  assert.ok(restoredChicken.happiness >= 85);

  const restoredMasteries = new ProfessionMasterySystem();
  restoredMasteries.loadFromSave(restoredLife.masteries);
  assert.equal(restoredMasteries.getLevel('husbandry'), masteries.getLevel('husbandry'));
  assert.equal(restoredMasteries.getLevel('fishing'), masteries.getLevel('fishing'));

  // Legacy Phase 7.1 save without animals field normalizes safely to empty animals array
  const legacy71 = normalizeLifeSystemsSaveData({
    crops: [],
    respawnTile: null,
    activeMealBuff: null,
    masteries: masteries.getAll(),
  });
  assert.deepEqual(legacy71.animals, []);
});

test('Phase 8.1 Multi-World SaveManager manages isolated slots, newest-first sorting, Hardcore isolated deletion, and legacy worldName/difficulty migration', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedA = generateWorld(810001, 'small');
  const generatedB = generateWorld(810002, 'small');
  const generatedC = generateWorld(810003, 'small');
  const deltaA = new WorldDeltaTracker();
  const deltaB = new WorldDeltaTracker();
  const deltaC = new WorldDeltaTracker();
  const invA = new InventorySystem(true);
  const invB = new InventorySystem(true);
  const invC = new InventorySystem(true);
  const chests = new ChestSystem();

  invA.addItem('fire_crystal', 5, 'epic');
  invB.addItem('water_crystal', 8, 'rare');
  invC.addItem('air_crystal', 3, 'legendary');

  const slotA = manager.createNewWorldSlotId();
  const slotB = manager.createNewWorldSlotId();
  const slotC = manager.createNewWorldSlotId();
  assert.notEqual(slotA, slotB);
  assert.notEqual(slotB, slotC);

  await manager.saveWorldToSlot(slotA, {
    world: generatedA.world,
    worldResult: generatedA.result,
    deltaTracker: deltaA,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: 400, y: 200, facing: 'right', level: 4 },
    inventory: invA.serializeState(),
    chests: chests.serializeAll(),
    worldName: 'Orman Diyarı',
    difficulty: 'normal',
  });

  // Backdate slotA so slotB is deterministically newer
  const recA = await storage.loadRecord(slotA);
  assert.ok(recA);
  await storage.saveRecord(slotA, {
    ...recA,
    metadata: { ...recA.metadata, savedAtIso: '2026-12-01T10:00:00.000Z' },
  });

  await manager.saveWorldToSlot(slotB, {
    world: generatedB.world,
    worldResult: generatedB.result,
    deltaTracker: deltaB,
    gameTime: { day: 6, minuteOfDay: 900, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: 500, y: 210, facing: 'left', level: 11 },
    inventory: invB.serializeState(),
    chests: chests.serializeAll(),
    worldName: 'Ateş Kalesi',
    difficulty: 'expert',
    bossProgression: {
      defeatedBossIds: ['ancient_root_guardian', 'fire_guardian'],
      worldFlags: ['main_story_completed'],
    },
  });
  const recB = await storage.loadRecord(slotB);
  assert.ok(recB);
  await storage.saveRecord(slotB, {
    ...recB,
    metadata: { ...recB.metadata, savedAtIso: '2026-12-05T15:30:00.000Z' },
  });

  await manager.saveWorldToSlot(slotC, {
    world: generatedC.world,
    worldResult: generatedC.result,
    deltaTracker: deltaC,
    gameTime: { day: 1, minuteOfDay: 480, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: 600, y: 220, facing: 'right', level: 2 },
    inventory: invC.serializeState(),
    chests: chests.serializeAll(),
    worldName: 'Demir İrade',
    difficulty: 'hardcore',
  });
  const recC = await storage.loadRecord(slotC);
  assert.ok(recC);
  await storage.saveRecord(slotC, {
    ...recC,
    metadata: { ...recC.metadata, savedAtIso: '2026-12-07T08:00:00.000Z' },
  });

  // List summaries sorted newest-first: C -> B -> A
  const summaries = await manager.listWorldSummaries();
  assert.equal(summaries.length, 3);
  assert.equal(summaries[0].slotId, slotC);
  assert.equal(summaries[0].worldName, 'Demir İrade');
  assert.equal(summaries[0].difficulty, 'hardcore');
  assert.equal(summaries[1].slotId, slotB);
  assert.equal(summaries[1].worldName, 'Ateş Kalesi');
  assert.equal(summaries[1].difficulty, 'expert');
  assert.equal(summaries[1].playerLevel, 11);
  assert.equal(summaries[1].defeatedBossCount, 2);
  assert.equal(summaries[1].storyCompleted, true);
  assert.equal(summaries[2].slotId, slotA);
  assert.equal(summaries[2].worldName, 'Orman Diyarı');
  assert.equal(summaries[2].difficulty, 'normal');

  const mostRecent = await manager.getMostRecentWorldSummary();
  assert.equal(mostRecent?.slotId, slotC);

  // Simulate Hardcore Permadeath: delete ONLY slotC and verify A & B remain 100% intact
  await manager.deleteWorldSlot(slotC);
  assert.equal(await manager.loadWorldFromSlot(slotC), null);
  const remaining = await manager.listWorldSummaries();
  assert.equal(remaining.length, 2);
  assert.equal(remaining[0].slotId, slotB);
  assert.equal(remaining[1].slotId, slotA);

  const loadedA = await manager.loadWorldFromSlot(slotA);
  const loadedB = await manager.loadWorldFromSlot(slotB);
  assert.ok(loadedA && loadedB);
  assert.equal(loadedA.data.metadata.worldSeed, 810001);
  assert.equal(loadedB.data.metadata.worldSeed, 810002);
  assert.equal(loadedA.data.metadata.worldName, 'Orman Diyarı');
  assert.equal(loadedB.data.metadata.worldName, 'Ateş Kalesi');

  // Legacy migration: missing worldName defaults to 'Kadim Dünya' and 'hard' maps to 'expert'
  const migrator = new MigrationManager();
  const legacyV1 = structuredClone(loadedA.data) as unknown as Record<string, unknown>;
  const legacyMeta = legacyV1.metadata as Record<string, unknown>;
  delete legacyMeta.worldName;
  legacyMeta.difficulty = 'hard';
  const migrated = migrator.migrate(legacyV1);
  assert.equal(migrated.data.metadata.worldName, 'Kadim Dünya');
  assert.equal(migrated.data.metadata.difficulty, 'expert');
});

test('SaveManager persists Phase 8.2 Ancient Echoes defeats, Collection discoveries, active cosmetic title, and Museum Display Pedestals with legacy compatibility', async () => {
  const { BossSystem } = await import('../systems/BossSystem');
  const { CollectionSystem } = await import('../systems/CollectionSystem');
  const { MuseumSystem } = await import('../systems/MuseumSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const { makeCollectionEntryId } = await import('../data/CollectionRegistry');
  const { ANCIENT_ECHOES_UNLOCKED_FLAG, ECHO_BOSS_IDS, FINAL_BOSS_ID } = await import(
    '../systems/bossLogic'
  );
  type AppEventMap = import('../core/EventBus').AppEventMap;

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(828282, 'small');
  const world = generated.world;
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  const bus = new TypedEventBus<AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const museum = new MuseumSystem();
  const collection = new CollectionSystem(bus);
  collection.bindProviders({
    getPedestalCounts: () => museum.getCounts(),
    getDefeatedBossIds: () => bossSystem.getDefeatedBossIds(),
  });

  bossSystem.restoreProgression({
    defeatedBossIds: [FINAL_BOSS_ID, ...ECHO_BOSS_IDS],
    worldFlags: ['final_boss_defeated', ANCIENT_ECHOES_UNLOCKED_FLAG],
  });

  // Record Echo bosses + sample discoveries and equip "Yankı Fatihi" cosmetic title
  for (const echoId of ECHO_BOSS_IDS) {
    collection.recordBySource('boss', echoId, true);
  }
  collection.recordBySource('biome', 'starter_forest', true);
  collection.recordBySource('ore', 'copper_ore', true);
  collection.recordBySource('rare_item', 'echo_resonator', true);
  assert.equal(collection.setActiveTitle('title_echo_conqueror').ok, true);

  // Place a Museum Display Pedestal in the world and display an Echo trophy on it
  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;
  const pedX = sx + 3;
  const pedY = sy;
  world.setFg(pedX, pedY, BLOCK_ID.DISPLAY_PEDESTAL);
  deltaTracker.recordChange(pedX, pedY, 'fg', BLOCK_ID.DISPLAY_PEDESTAL);
  museum.registerPlacedPedestal(pedX, pedY);
  const placedRes = museum.placeItem(pedX, pedY, 'echo_fire_trophy', 'mythic');
  assert.equal(placedRes.ok, true);

  // Keep Echo Resonator & Echo Prism Amulet in inventory
  inventory.setHotbarSlot(5, {
    itemId: 'echo_resonator',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });
  inventory.setHotbarSlot(6, {
    itemId: 'echo_prism_amulet',
    count: 1,
    rarity: 'mythic',
    upgradeLevel: 0,
  });

  const saved = await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 12, minuteOfDay: 780, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: sx * 16,
      y: sy * 16,
      facing: 'right',
      wallet: { copper: 9500, ancientTokens: 48 },
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    bossProgression: bossSystem.serializeProgression(),
    collection: collection.serialize(museum.serialize()),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.collection?.activeTitleId, 'title_echo_conqueror');
  assert.equal(saved.data.collection?.pedestals.length, 1);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredWorldPack = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorldPack.world.getFg(pedX, pedY), BLOCK_ID.DISPLAY_PEDESTAL);

  const restoredBus = new TypedEventBus<AppEventMap>();
  const restoredBoss = new BossSystem(restoredBus);
  restoredBoss.restoreProgression(loaded.data.progression);
  const restoredMuseum = new MuseumSystem();
  restoredMuseum.restore(loaded.data.collection?.pedestals ?? [], restoredWorldPack.world);
  const restoredCollection = new CollectionSystem(restoredBus);
  restoredCollection.bindProviders({
    getPedestalCounts: () => restoredMuseum.getCounts(),
    getDefeatedBossIds: () => restoredBoss.getDefeatedBossIds(),
  });
  restoredCollection.restore(loaded.data.collection);

  const snap = restoredCollection.getSnapshot();
  assert.equal(snap.activeTitleId, 'title_echo_conqueror');
  assert.equal(snap.activeTitleName, 'Yankı Fatihi');
  assert.equal(snap.pedestalCount, 1);
  assert.equal(snap.occupiedPedestalCount, 1);
  assert.equal(snap.defeatedEchoCount, 4);
  assert.ok(snap.discoveredIds.includes(makeCollectionEntryId('boss', 'echo_fire_guardian')));
  assert.ok(snap.discoveredIds.includes(makeCollectionEntryId('rare_item', 'echo_resonator')));

  const restoredDisplay = restoredMuseum.getDisplayedItemAt(pedX, pedY);
  assert.equal(restoredDisplay?.itemId, 'echo_fire_trophy');
  assert.equal(restoredDisplay?.rarity, 'mythic');

  // Legacy compatibility: loading a save with no `collection` field restores cleanly without error
  const legacyRaw = structuredClone(loaded.data) as unknown as Record<string, unknown>;
  delete legacyRaw.collection;
  const migrated = new MigrationManager().migrate(legacyRaw);
  const legacyMuseum = new MuseumSystem();
  legacyMuseum.restore(migrated.data.collection?.pedestals ?? [], restoredWorldPack.world);
  const legacyCollection = new CollectionSystem(new TypedEventBus<AppEventMap>());
  legacyCollection.bindProviders({
    getPedestalCounts: () => legacyMuseum.getCounts(),
    getDefeatedBossIds: () => [],
  });
  legacyCollection.restore(migrated.data.collection);
  assert.equal(legacyCollection.getSnapshot().activeTitleId, null);
  assert.equal(legacyCollection.getSnapshot().pedestalCount, 1);
  assert.equal(legacyCollection.getSnapshot().occupiedPedestalCount, 0);
});

test('SaveManager v1.0.1 preserves felled trees as Air, preserves planted saplings & tools, and safely upgrades legacy v1.0.0 saves', async () => {
  const { generateSurfaceFlora } = await import('../world/SurfaceFloraGenerator');
  const { collectTreeBlocksAbove } = await import('../systems/treeLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const { world } = generated;
  carveDungeonsIntoWorld(
    world,
    DEFAULT_WORLD_SEED,
    generated.result.spawnTile,
    generated.result.teleportTargets
  );
  generateSurfaceFlora(world, generated.result);

  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem();
  const chests = new ChestSystem();

  // Locate two distinct trees on surface
  const surface = world.getLayerBounds().surface;
  const foundTreeBases: Array<{ x: number; y: number }> = [];
  for (let x = 6; x < world.width - 6 && foundTreeBases.length < 2; x += 1) {
    for (let y = surface.endY - 1; y >= surface.startY; y -= 1) {
      if (
        world.getFg(x, y) === BLOCK_ID.TREE_TRUNK &&
        world.getFg(x, y + 1) === BLOCK_ID.GRASS
      ) {
        foundTreeBases.push({ x, y });
        break;
      }
    }
  }
  assert.equal(foundTreeBases.length, 2, 'Expected at least 2 natural surface trees');

  const cutTree = foundTreeBases[0];
  const untouchedTree = foundTreeBases[1];

  // Fell the first tree and record every cleared tile in WorldDeltaTracker
  const fell = collectTreeBlocksAbove(world, cutTree.x, cutTree.y);
  world.setFg(cutTree.x, cutTree.y, BLOCK_ID.AIR);
  deltaTracker.recordChange(cutTree.x, cutTree.y, 'fg', BLOCK_ID.AIR);
  for (const tile of fell.allExtraTiles) {
    world.setFg(tile.x, tile.y, BLOCK_ID.AIR);
    deltaTracker.recordChange(tile.x, tile.y, 'fg', BLOCK_ID.AIR);
  }

  // Plant a sapling on the cleared stump tile & add wood/sapling/wooden_axe to inventory
  world.setFg(cutTree.x, cutTree.y, BLOCK_ID.TREE_SAPLING);
  deltaTracker.recordChange(cutTree.x, cutTree.y, 'fg', BLOCK_ID.TREE_SAPLING);
  inventory.addItem('wood', 12);
  inventory.addItem('tree_sapling', 2);
  inventory.addItem('wooden_axe', 1);

  const saved = await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 700, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  const restored = manager.restoreWorldFromSave(loaded.data);

  // Planted sapling remains sapling; felled upper trunk & canopy remain AIR (no regrown tree!)
  assert.equal(restored.world.getFg(cutTree.x, cutTree.y), BLOCK_ID.TREE_SAPLING);
  for (const tile of fell.allExtraTiles) {
    assert.equal(
      restored.world.getFg(tile.x, tile.y),
      BLOCK_ID.AIR,
      `Felled tile (${tile.x},${tile.y}) must remain Air after reload`
    );
  }
  // Untouched neighboring tree remains intact
  assert.equal(restored.world.getFg(untouchedTree.x, untouchedTree.y), BLOCK_ID.TREE_TRUNK);

  // Inventory items survive save -> reload
  const restoredInv = new InventorySystem();
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.countItem('wood'), 12);
  assert.equal(restoredInv.countItem('tree_sapling'), 2);
  assert.equal(restoredInv.countItem('wooden_axe'), 2);

  // Legacy v1.0.0 save with a saved NPC house restores cleanly with 0 errors and never spawns trees inside the house
  const legacyV100 = structuredClone(loaded.data);
  const houseBounds = {
    minX: untouchedTree.x - 3,
    maxX: untouchedTree.x + 3,
    minY: untouchedTree.y - 8,
    maxY: untouchedTree.y + 1,
  };
  const legacyRecord: SaveData = {
    ...legacyV100,
    metadata: {
      ...legacyV100.metadata,
      gameVersion: '1.0.0',
    },
    worldDelta: [],
    npcs: {
      houses: [
        {
          roomId: 'legacy_house_1',
          area: 30,
          bounds: houseBounds,
          homeTileX: untouchedTree.x,
          homeTileY: untouchedTree.y,
          assignedNpcId: 'guide',
        },
      ],
      npcs: [],
      lastRestockDay: 1,
      learnedNpcRecipeIds: [],
    },
  };
  const migratedLegacy = new MigrationManager().migrate(legacyRecord);
  const restoredLegacy = manager.restoreWorldFromSave(migratedLegacy.data);
  assert.equal(
    restoredLegacy.world.getFg(untouchedTree.x, untouchedTree.y),
    BLOCK_ID.AIR,
    'Legacy v1.0.0 house interior must stay protected from surface tree generation'
  );
  // While outside the house, natural trees are still populated
  assert.equal(
    restoredLegacy.world.getFg(cutTree.x, cutTree.y),
    BLOCK_ID.TREE_TRUNK,
    'Untouched grass in legacy v1.0.0 save receives natural trees'
  );
});

test('SaveManager v1.0.2 safely loads and restores legacy generatorVersion 1 and 2 saves', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 640, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.generatorVersion, 4);
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  for (const legacyGenVer of [1, 2] as const) {
    const legacyRecord: SaveData = {
      ...structuredClone(saved.data),
      metadata: {
        ...saved.data.metadata,
        generatorVersion: legacyGenVer,
        worldGenVersion: undefined,
        dungeonVersion: undefined,
        gameVersion: legacyGenVer === 1 ? '1.0.0' : '1.0.1',
      },
    };
    const migrated = new MigrationManager().migrate(legacyRecord);
    const restored = manager.restoreWorldFromSave(migrated.data);
    assert.ok(restored.world.tileCount === 800 * 300);
    assert.equal(restored.dungeonStructures.length, 5);
    assert.ok(restored.result.checksum.length > 0);
  }
});

test('SaveManager v1.2.0 persists wooden_platform, climbing_rope, grappling_hook, and loads legacy v1.1.0 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(424242, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const platformTileX = generated.result.spawnTile.x + 2;
  const platformTileY = generated.result.spawnTile.y - 2;
  const ropeTileX = generated.result.spawnTile.x + 3;
  const ropeTileY = generated.result.spawnTile.y - 3;

  generated.world.setFg(platformTileX, platformTileY, BLOCK_ID.WOODEN_PLATFORM);
  deltaTracker.recordChange(platformTileX, platformTileY, 'fg', BLOCK_ID.WOODEN_PLATFORM);
  generated.world.setFg(ropeTileX, ropeTileY, BLOCK_ID.CLIMBING_ROPE);
  deltaTracker.recordChange(ropeTileX, ropeTileY, 'fg', BLOCK_ID.CLIMBING_ROPE);

  inventory.addItem('wooden_platform', 18);
  inventory.addItem('climbing_rope', 24);
  inventory.addItem('grappling_hook', 1);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  const restored = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restored.world.getFg(platformTileX, platformTileY), BLOCK_ID.WOODEN_PLATFORM);
  assert.equal(restored.world.getFg(ropeTileX, ropeTileY), BLOCK_ID.CLIMBING_ROPE);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.countItem('grappling_hook'), 1);
  assert.equal(restoredInv.countItem('wooden_platform'), 18);
  assert.equal(restoredInv.countItem('climbing_rope'), 24);

  // Legacy v1.1.0 record loads cleanly without data loss
  const legacyV110: SaveData = {
    ...structuredClone(saved.data),
    metadata: {
      ...saved.data.metadata,
      gameVersion: '1.1.0',
    },
  };
  const migratedV110 = new MigrationManager().migrate(legacyV110);
  const restoredV110 = manager.restoreWorldFromSave(migratedV110.data);
  assert.equal(restoredV110.world.getFg(platformTileX, platformTileY), BLOCK_ID.WOODEN_PLATFORM);
  assert.equal(restoredV110.world.getFg(ropeTileX, ropeTileY), BLOCK_ID.CLIMBING_ROPE);
});

test('SaveManager v1.3.0 persists unlockedSpellIds, swapped activeSpells, 6 new weapon archetypes, and loads legacy v1.2.0 saves cleanly', async () => {
  const { SpellSystem } = await import('../systems/SpellSystem');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(130130, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const spells = new SpellSystem();

  spells.unlockAllSpells();
  assert.equal(spells.equipSpellToSlot(0, 'lava_burst').ok, true);
  assert.equal(spells.equipSpellToSlot(1, 'water_bolt').ok, true);
  assert.equal(spells.equipSpellToSlot(2, 'rock_wall').ok, true);
  assert.equal(spells.equipSpellToSlot(3, 'tornado_spell').ok, true);

  inventory.addItem('iron_dagger', 1);
  inventory.addItem('ember_dagger', 1);
  inventory.addItem('iron_greatsword', 1);
  inventory.addItem('stone_warhammer', 1);
  inventory.addItem('iron_crossbow', 1);
  inventory.addItem('tidal_grimoire', 1);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 660, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      activeSpells: spells.getActiveSpellIds(),
      unlockedSpellIds: spells.getUnlockedSpellIds(),
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.player.unlockedSpellIds?.length, 24);

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredSpells = new SpellSystem();
  restoredSpells.restoreUnlockedSpells(loaded.data.player.unlockedSpellIds);
  restoredSpells.restoreActiveSpells(loaded.data.player.activeSpells);
  assert.equal(restoredSpells.getUnlockedSpellCount(), 24);
  assert.deepEqual(restoredSpells.getActiveSpellIds(), [
    'lava_burst',
    'water_bolt',
    'rock_wall',
    'tornado_spell',
  ]);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.countItem('iron_dagger'), 1);
  assert.equal(restoredInv.countItem('ember_dagger'), 1);
  assert.equal(restoredInv.countItem('iron_greatsword'), 1);
  assert.equal(restoredInv.countItem('stone_warhammer'), 1);
  assert.equal(restoredInv.countItem('iron_crossbow'), 1);
  assert.equal(restoredInv.countItem('tidal_grimoire'), 1);

  // Legacy v1.2.0 save missing unlockedSpellIds restores cleanly with 4 starter spells
  const legacyV120 = structuredClone(saved.data);
  const legacyPlayer = { ...legacyV120.player };
  delete (legacyPlayer as { unlockedSpellIds?: readonly string[] }).unlockedSpellIds;
  const legacyRecord: SaveData = {
    ...legacyV120,
    metadata: { ...legacyV120.metadata, gameVersion: '1.2.0' },
    player: legacyPlayer,
  };
  const migratedV120 = new MigrationManager().migrate(legacyRecord);
  const legacyRestoredSpells = new SpellSystem();
  legacyRestoredSpells.restoreUnlockedSpells(migratedV120.data.player.unlockedSpellIds);
  assert.equal(legacyRestoredSpells.getUnlockedSpellCount(), 4);
});

test('SaveManager v1.4.0 persists enchantId on hotbar/equipment/chests, Obsidian world delta, 7 housed NPCs (Şehir), and loads legacy v1.3.0 saves cleanly', async () => {
  const { TypedEventBus } = await import('../core/EventBus');
  const { NPCSystem } = await import('../systems/NPCSystem');
  const { applyEnchantToSlot } = await import('../systems/enchantLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(140140, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const bus = new TypedEventBus<import('../core/EventBus').AppEventMap>();
  const npcSystem = new NPCSystem(bus);

  // Place Obsidian & Enchanting Table in world delta
  const obsX = Math.max(8, generated.result.spawnTile.x - 4);
  const obsY = Math.max(8, generated.result.spawnTile.y - 2);
  generated.world.setFg(obsX, obsY, BLOCK_ID.OBSIDIAN);
  deltaTracker.recordChange(obsX, obsY, 'fg', BLOCK_ID.OBSIDIAN);
  generated.world.setFg(obsX + 1, obsY, BLOCK_ID.ENCHANTING_TABLE);
  deltaTracker.recordChange(obsX + 1, obsY, 'fg', BLOCK_ID.ENCHANTING_TABLE);

  // Enchant hotbar weapon + equipped armor + store an enchanted ring in a chest
  inventory.setHotbarSlot(5, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });
  inventory.setHotbarSlot(6, {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });
  inventory.equipItem({ container: 'hotbar', index: 6 });
  inventory.addItem('fire_crystal', 4);
  inventory.addItem('obsidian', 6);
  inventory.addItem('ancient_stone', 4);
  inventory.addItem('water_bucket', 1);

  let wallet = { copper: 1000, ancientTokens: 2 };
  const wRes = applyEnchantToSlot({
    targetRef: { container: 'hotbar', index: 5 },
    enchantId: 'blazing_edge',
    inventory,
    wallet,
  });
  assert.equal(wRes.ok, true);
  wallet = wRes.nextWallet;

  const aRes = applyEnchantToSlot({
    targetRef: { container: 'equipment', slotKey: 'chest' },
    enchantId: 'stone_ward',
    inventory,
    wallet,
  });
  assert.equal(aRes.ok, true);
  wallet = aRes.nextWallet;

  const chestRecord = chests.createChest(obsX + 2, obsY);
  chests.setSlot(chestRecord.key, 0, {
    itemId: 'fire_ring',
    count: 1,
    rarity: 'rare',
    upgradeLevel: 0,
    enchantId: 'wind_step',
  });

  // Restore 7 housed NPCs cleanly via serializeSaveData/restoreSaveData
  npcSystem.restoreSaveData({
    houses: [
      { roomId: 'r1', area: 48, bounds: { minX: 1, maxX: 8, minY: 1, maxY: 6 }, homeTileX: 4, homeTileY: 5, assignedNpcId: 'guide' },
      { roomId: 'r2', area: 48, bounds: { minX: 11, maxX: 18, minY: 1, maxY: 6 }, homeTileX: 14, homeTileY: 5, assignedNpcId: 'merchant' },
      { roomId: 'r3', area: 48, bounds: { minX: 21, maxX: 28, minY: 1, maxY: 6 }, homeTileX: 24, homeTileY: 5, assignedNpcId: 'blacksmith' },
      { roomId: 'r4', area: 48, bounds: { minX: 31, maxX: 38, minY: 1, maxY: 6 }, homeTileX: 34, homeTileY: 5, assignedNpcId: 'alchemist' },
      { roomId: 'r5', area: 48, bounds: { minX: 41, maxX: 48, minY: 1, maxY: 6 }, homeTileX: 44, homeTileY: 5, assignedNpcId: 'mage' },
      { roomId: 'r6', area: 48, bounds: { minX: 51, maxX: 58, minY: 1, maxY: 6 }, homeTileX: 54, homeTileY: 5, assignedNpcId: 'guard' },
      { roomId: 'r7', area: 48, bounds: { minX: 61, maxX: 68, minY: 1, maxY: 6 }, homeTileX: 64, homeTileY: 5, assignedNpcId: 'fisherman' },
    ],
    npcs: [
      { id: 'guide', houseRoomId: 'r1', homeTileX: 4, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'merchant', houseRoomId: 'r2', homeTileX: 14, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'blacksmith', houseRoomId: 'r3', homeTileX: 24, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'alchemist', houseRoomId: 'r4', homeTileX: 34, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'mage', houseRoomId: 'r5', homeTileX: 44, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'guard', houseRoomId: 'r6', homeTileX: 54, homeTileY: 5, shopRemainingByItemId: {} },
      { id: 'fisherman', houseRoomId: 'r7', homeTileX: 64, homeTileY: 5, shopRemainingByItemId: {} },
    ],
    lastRestockDay: 2,
    learnedNpcRecipeIds: ['recipe_water_breathing_potion'],
  });

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
      wallet,
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    npcs: npcSystem.serializeSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  // World Obsidian & Enchanting Table restored
  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(obsX, obsY), BLOCK_ID.OBSIDIAN);
  assert.equal(restoredWorld.world.getFg(obsX + 1, obsY), BLOCK_ID.ENCHANTING_TABLE);

  // Inventory & equipment enchantIds restored
  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getSlot(5)?.enchantId, 'blazing_edge');
  assert.equal(restoredInv.getEquipmentSlot('chest')?.enchantId, 'stone_ward');
  assert.equal(restoredInv.countItem('water_bucket'), 1);

  // Chest enchantId restored
  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  assert.equal(restoredChests.getChestAt(obsX + 2, obsY)?.slots[0]?.enchantId, 'wind_step');

  // 7 NPCs & Şehir tier restored
  const restoredNpcs = new NPCSystem(bus);
  restoredNpcs.restoreSaveData(loaded.data.npcs);
  const npcSnap = restoredNpcs.getSnapshot({
    wallet,
    defeatedBossIds: [],
    hasAnvil: true,
    isNight: false,
  });
  assert.equal(npcSnap.housedCount, 7);
  assert.equal(npcSnap.settlementTier, 'city');
  assert.equal(npcSnap.settlementTierLabel, 'Şehir');

  // Legacy v1.3.0 save without enchantId and with only 3 NPCs loads cleanly
  const legacyV130: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.3.0' },
    inventory: {
      ...structuredClone(saved.data.inventory),
      hotbar: saved.data.inventory.hotbar.map((s) =>
        s ? { itemId: s.itemId, count: s.count, rarity: s.rarity, upgradeLevel: s.upgradeLevel } : null
      ),
    },
    npcs: saved.data.npcs
      ? {
          ...saved.data.npcs,
          houses: saved.data.npcs.houses.slice(0, 3),
          npcs: saved.data.npcs.npcs.slice(0, 3),
        }
      : undefined,
  };
  const migratedV130 = new MigrationManager().migrate(legacyV130);
  const legacyInv = new InventorySystem(false);
  legacyInv.restoreState(migratedV130.data.inventory);
  assert.equal(legacyInv.getSlot(5)?.itemId, 'iron_sword');
  assert.equal(legacyInv.getSlot(5)?.enchantId, undefined);
  const legacyNpcs = new NPCSystem(bus);
  legacyNpcs.restoreSaveData(migratedV130.data.npcs);
  const legacyNpcSnap = legacyNpcs.getSnapshot({
    wallet,
    defeatedBossIds: [],
    hasAnvil: true,
    isNight: false,
  });
  assert.equal(legacyNpcSnap.totalNpcCount, 7);
  assert.equal(legacyNpcSnap.housedCount, 3);
  assert.equal(legacyNpcSnap.settlementTier, 'village');
});

test('SaveManager v1.5.0 persists PlayerShop (stall, listings, vault, sales log), 4 Fantasy Animals, metadata.devToolsUsed, and loads v1.4.0 saves cleanly', async () => {
  const { PlayerShopSystem } = await import('../systems/PlayerShopSystem');
  const { normalizeLifeSystemsSaveData, createDefaultMasteries } = await import(
    '../systems/lifeSystemsLogic'
  );

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(150150, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place Shop Stall in world delta
  generated.world.setFg(sx + 2, sy, BLOCK_ID.SHOP_STALL);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.SHOP_STALL);

  // Set up Player Shop with name, listing, and simulated customer sale
  const shop = new PlayerShopSystem();
  shop.registerStall(sx + 2, sy);
  shop.setShopName('Köz ve Bulut Pazarı');
  inventory.setMainSlot(0, { itemId: 'ember_wool', count: 5, rarity: 'rare', upgradeLevel: 0 });
  assert.equal(shop.listItemFromInventory(inventory, 'main', 0, 5, 40).ok, true);
  const visit = shop.triggerVisitNow(
    {
      settlementTier: 'town',
      isDay: true,
      day: 3,
      minuteOfDay: 720,
      housedNpcIds: ['guide', 'merchant', 'blacksmith', 'alchemist', 'mage'],
    },
    true
  );
  assert.equal(visit.purchased, true);
  assert.ok(visit.sale);
  assert.ok(shop.getState().vaultCopper > 0);
  assert.equal(shop.getState().recentSales.length, 1);

  // Spawn all 4 fantasy elemental animals
  const husbandry = new HusbandrySystem();
  husbandry.reset(1000);
  assert.equal(husbandry.spawnAnimal(generated.world, 'fire_ram', sx - 2, sy, 1000).ok, true);
  assert.equal(husbandry.spawnAnimal(generated.world, 'water_deer', sx - 4, sy, 1000).ok, true);
  assert.equal(husbandry.spawnAnimal(generated.world, 'cloud_goat', sx - 6, sy, 1000).ok, true);
  assert.equal(husbandry.spawnAnimal(generated.world, 'crystal_beetle', sx - 8, sy, 1000).ok, true);

  const saved = await manager.saveGame({
    slotId: 'world_v150_test',
    worldName: 'Ticaret Vadisi',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    lifeSystems: {
      crops: [],
      animals: husbandry.getSaveData(),
      respawnTile: null,
      activeMealBuff: null,
      masteries: createDefaultMasteries(),
    },
    playerShop: shop.serializeState(),
    devToolsUsed: true,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.devToolsUsed, true);
  assert.ok(saved.data.playerShop);

  // Summary exposes devToolsUsed badge flag
  const summaries = await manager.listWorldSummaries();
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].devToolsUsed, true);

  // Round-trip load
  const loaded = await manager.loadGame('world_v150_test');
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.devToolsUsed, true);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy), BLOCK_ID.SHOP_STALL);

  const restoredShop = new PlayerShopSystem();
  restoredShop.restoreState(loaded.data.playerShop);
  assert.equal(restoredShop.getState().shopName, 'Köz ve Bulut Pazarı');
  assert.equal(restoredShop.getState().vaultCopper, shop.getState().vaultCopper);
  assert.equal(restoredShop.getState().recentSales.length, 1);
  assert.equal(restoredShop.canBreakStallAt(sx + 2, sy), false);

  const restoredLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  const restoredAnimals = restoredLife.animals ?? [];
  assert.equal(restoredAnimals.length, 4);
  const restoredAnimalTypes = restoredAnimals.map((a) => a.typeId).sort();
  assert.deepEqual(restoredAnimalTypes, [
    'cloud_goat',
    'crystal_beetle',
    'fire_ram',
    'water_deer',
  ]);

  // Backward compatibility: legacy v1.4.0 save without playerShop or devToolsUsed loads cleanly
  const legacyV140: SaveData = {
    ...structuredClone(saved.data),
    metadata: {
      saveSchemaVersion: saved.data.metadata.saveSchemaVersion,
      generatorVersion: saved.data.metadata.generatorVersion,
      worldSeed: saved.data.metadata.worldSeed,
      worldSize: saved.data.metadata.worldSize,
      worldName: saved.data.metadata.worldName,
      difficulty: saved.data.metadata.difficulty,
      gameVersion: '1.4.0',
      savedAtIso: saved.data.metadata.savedAtIso,
    },
    playerShop: undefined,
  };
  const migratedV140 = new MigrationManager().migrate(legacyV140);
  assert.equal(migratedV140.data.metadata.devToolsUsed, undefined);
  assert.equal(migratedV140.data.playerShop, undefined);
  const emptyRestoredShop = new PlayerShopSystem();
  emptyRestoredShop.restoreState(migratedV140.data.playerShop);
  assert.equal(emptyRestoredShop.getState().listings.length, 0);
  assert.equal(emptyRestoredShop.getState().vaultCopper, 0);
});

test('SaveManager v1.6.0 persists Frost items, Frost spells, Frost Sorbet buff, and safely upgrades legacy v1.5.0 saves with Frost expansion', async () => {
  const { normalizeLifeSystemsSaveData, createDefaultMasteries, applyMealBuff } = await import(
    '../systems/lifeSystemsLogic'
  );
  const { getItemById } = await import('../data/ItemRegistry');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(160999, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Player edits a block near spawn and carries Frost items
  generated.world.setFg(sx + 3, sy, BLOCK_ID.ICE_BLOCK);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.ICE_BLOCK);
  inventory.setMainSlot(0, { itemId: 'frostbite_blade', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'frost_crystal', count: 12, rarity: 'rare', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'frost_berry_seed', count: 6, rarity: 'uncommon', upgradeLevel: 0 });

  const sorbetDef = getItemById('frost_sorbet');
  assert.ok(sorbetDef);
  const sorbetMeal = applyMealBuff(sorbetDef, 2);
  assert.ok(sorbetMeal && sorbetMeal.buff.frostResistBonus === 0.2);

  const saved = await manager.saveGame({
    slotId: 'world_v160_frost',
    worldName: 'Buzul Diyarı',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 660, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: sx * 16,
      y: sy * 16,
      facing: 'right',
      activeSpells: ['ice_shard', 'frost_nova', 'glacier_lance', 'blizzard_aura'],
      unlockedSpellIds: ['fireball', 'water_shield', 'stone_spikes', 'wind_blade', 'ice_shard', 'frost_nova', 'glacier_lance', 'blizzard_aura'],
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: ['starter_forest', 'frost_glacier'],
    lifeSystems: {
      crops: [],
      animals: [],
      respawnTile: null,
      activeMealBuff: sorbetMeal.buff,
      masteries: createDefaultMasteries(),
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v160_frost');
  assert.ok(loaded);
  assert.deepEqual(loaded.data.player.activeSpells, [
    'ice_shard',
    'frost_nova',
    'glacier_lance',
    'blizzard_aura',
  ]);
  assert.ok(loaded.data.progression.discoveredBiomes.includes('frost_glacier'));

  const restoredLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  assert.equal(restoredLife.activeMealBuff?.itemId, 'frost_sorbet');
  assert.equal(restoredLife.activeMealBuff?.frostResistBonus, 0.2);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.frostExpansion.applied, true);
  assert.ok(restoredWorld.frostExpansion.waterTileCount >= 10);
  assert.equal(restoredWorld.world.getFg(sx + 3, sy), BLOCK_ID.ICE_BLOCK);

  // Legacy v1.5.0 save without frost_glacier restores cleanly AND gains deterministic Buzul Vadisi
  const legacyV150: SaveData = {
    ...structuredClone(saved.data),
    metadata: {
      ...saved.data.metadata,
      gameVersion: '1.5.0',
    },
    progression: {
      ...saved.data.progression,
      discoveredBiomes: ['starter_forest'],
    },
  };
  const migratedLegacy = new MigrationManager().migrate(legacyV150);
  const restoredLegacy = manager.restoreWorldFromSave(migratedLegacy.data);
  assert.equal(restoredLegacy.frostExpansion.applied, true);
  assert.equal(restoredLegacy.world.getFg(sx + 3, sy), BLOCK_ID.ICE_BLOCK);
});

test('SaveManager v1.6.1 persists Frost Lord defeat, Frost trophy/gear, Blizzard world event, Frost side quests, Frost Conqueror title, and loads v1.6.0 saves cleanly', async () => {
  const { TypedEventBus } = await import('../core/EventBus');
  const { WorldEventSystem } = await import('../systems/WorldEventSystem');
  const { QuestSystem } = await import('../systems/QuestSystem');
  const { makeCollectionEntryId } = await import('../data/CollectionRegistry');
  const { normalizeCollectionSaveData } = await import('../systems/collectionLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(161777, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const bus = new TypedEventBus<import('../core/EventBus').AppEventMap>();
  const worldEvents = new WorldEventSystem(bus);
  const quests = new QuestSystem(bus, false);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place Frost Lord Trophy in world + carry Frost Lord boss gear
  generated.world.setFg(sx + 2, sy, BLOCK_ID.FROST_LORD_TROPHY);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.FROST_LORD_TROPHY);
  inventory.setMainSlot(0, { itemId: 'frost_lord_scepter', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'glacier_chestplate', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'permafrost_trinket', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(3, { itemId: 'frost_core', count: 1, rarity: 'legendary', upgradeLevel: 0 });
  inventory.setMainSlot(4, { itemId: 'frost_seal', count: 2, rarity: 'rare', upgradeLevel: 0 });

  // Active Blizzard event
  assert.equal(
    worldEvents.tryStartEvent(
      'blizzard_event',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { skipWarning: true }
    ).ok,
    true
  );

  // Accept Frost side quests and progress side_frost_lord via Frost Lord defeat
  assert.equal(quests.acceptQuest('side_frost_expedition').ok, true);
  assert.equal(quests.acceptQuest('side_frost_lord').ok, true);
  quests.handleProgressEvent({ type: 'BOSS_DEFEATED', bossId: 'frost_lord' });

  const collectionSave = normalizeCollectionSaveData({
    discoveredIds: [
      makeCollectionEntryId('boss', 'frost_lord'),
      makeCollectionEntryId('enemy', 'glacier_sentinel'),
      makeCollectionEntryId('rare_item', 'frost_lord_trophy'),
    ],
    activeTitleId: 'title_frost_conqueror',
    pedestals: [{ x: sx + 4, y: sy, itemId: 'frost_lord_trophy', rarity: 'epic' }],
  });

  const saved = await manager.saveGame({
    slotId: 'world_v161_frost_lord',
    worldName: 'Ayaz Tahtı',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 6, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: ['starter_forest', 'frost_glacier'],
    bossProgression: {
      defeatedBossIds: ['frost_lord'],
      worldFlags: ['frost_lord_defeated', 'frost_tier_mastered'],
    },
    quests: quests.serializeSaveData(),
    worldEvents: worldEvents.serializeSaveData(),
    collection: collectionSave,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v161_frost_lord');
  assert.ok(loaded);
  assert.ok(loaded.data.progression.defeatedBossIds?.includes('frost_lord'));
  assert.ok(loaded.data.progression.worldFlags?.includes('frost_lord_defeated'));
  assert.equal(loaded.data.worldEvents?.activeMajor?.eventId, 'blizzard_event');
  assert.equal(loaded.data.collection?.activeTitleId, 'title_frost_conqueror');

  const restoredQuests = new QuestSystem(bus, false);
  restoredQuests.restoreSaveData(loaded.data.quests);
  const frostLordQuest = restoredQuests
    .getSnapshot()
    .quests.find((q) => q.definition.id === 'side_frost_lord');
  assert.equal(frostLordQuest?.progress.status, 'ready_to_claim');

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy), BLOCK_ID.FROST_LORD_TROPHY);

  // Backward compatibility: legacy v1.6.0 save without v1.6.1 fields loads with zero errors
  const legacyV160: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.6.0' },
    worldEvents: undefined,
    collection: undefined,
  };
  const migratedV160 = new MigrationManager().migrate(legacyV160);
  const restoredV160 = manager.restoreWorldFromSave(migratedV160.data);
  assert.equal(restoredV160.frostExpansion.applied, true);
  assert.equal(restoredV160.world.getFg(sx + 2, sy), BLOCK_ID.FROST_LORD_TROPHY);
});

test('SaveManager v1.7.0 persists natural weather state and loads legacy v1.6.1 saves without weather cleanly', async () => {
  const { TypedEventBus } = await import('../core/EventBus');
  const { WeatherSystem } = await import('../systems/WeatherSystem');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(170777, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const bus = new TypedEventBus<import('../core/EventBus').AppEventMap>();
  const weatherSystem = new WeatherSystem(bus);
  weatherSystem.forceWeather('rain', 245);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v170_weather',
    worldName: 'Yağmurlu Vadi',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 0.9 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: ['starter_forest'],
    weather: weatherSystem.getSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.weather?.currentWeather, 'rain');
  assert.equal(saved.data.weather?.remainingGameMinutes, 245);

  const loaded = await manager.loadGame('world_v170_weather');
  assert.ok(loaded);
  assert.equal(loaded.data.weather?.currentWeather, 'rain');
  assert.equal(loaded.data.weather?.remainingGameMinutes, 245);

  const restoredWeather = new WeatherSystem(bus);
  restoredWeather.loadFromSave(loaded.data.weather, 3 * 1440 + 540);
  assert.equal(restoredWeather.getNaturalWeather(), 'rain');
  assert.equal(restoredWeather.getEffectiveWeather(null, 'surface'), 'rain');
  assert.equal(restoredWeather.getEffectiveWeather(null, 'underground'), 'clear');

  // Backward compatibility: legacy v1.6.1 save without weather field loads cleanly as 'clear'
  const legacyV161: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.6.1' },
    weather: undefined,
  };
  const migratedV161 = new MigrationManager().migrate(legacyV161);
  assert.equal(migratedV161.data.weather, undefined);

  const legacyWeather = new WeatherSystem(bus);
  legacyWeather.loadFromSave(migratedV161.data.weather, 0);
  assert.equal(legacyWeather.getNaturalWeather(), 'clear');
});

test('SaveManager v1.8.0 persists Lightning items/blocks/spells/storm_peaks discovery and safely upgrades legacy v1.7.0 saves with Storm Spire', async () => {
  const { SpellSystem } = await import('../systems/SpellSystem');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(180888, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const spells = new SpellSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Player places Copper Coil & Lightning Crystal near spawn and carries v1.8.0 gear
  generated.world.setFg(sx + 3, sy, BLOCK_ID.COPPER_COIL);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.COPPER_COIL);
  generated.world.setFg(sx + 4, sy, BLOCK_ID.LIGHTNING_CRYSTAL);
  deltaTracker.recordChange(sx + 4, sy, 'fg', BLOCK_ID.LIGHTNING_CRYSTAL);

  inventory.setMainSlot(0, { itemId: 'volt_spear', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'storm_greatsword', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'thunder_staff', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(3, { itemId: 'volt_ring', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inventory.setMainSlot(4, { itemId: 'volt_ingot', count: 8, rarity: 'rare', upgradeLevel: 0 });

  spells.unlockAllSpells();
  assert.equal(spells.equipSpellToSlot(0, 'spark_bolt').ok, true);
  assert.equal(spells.equipSpellToSlot(1, 'chain_lightning').ok, true);
  assert.equal(spells.equipSpellToSlot(2, 'thunder_strike').ok, true);
  assert.equal(spells.equipSpellToSlot(3, 'static_field').ok, true);

  const saved = await manager.saveGame({
    slotId: 'world_v180_lightning',
    worldName: 'Fırtına Zirvesi',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 5, minuteOfDay: 780, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: sx * 16,
      y: sy * 16,
      facing: 'right',
      activeSpells: spells.getActiveSpellIds(),
      unlockedSpellIds: spells.getUnlockedSpellIds(),
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    discoveredBiomes: ['starter_forest', 'storm_peaks'],
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v180_lightning');
  assert.ok(loaded);
  assert.deepEqual(loaded.data.player.activeSpells, [
    'spark_bolt',
    'chain_lightning',
    'thunder_strike',
    'static_field',
  ]);
  assert.ok(loaded.data.progression.discoveredBiomes.includes('storm_peaks'));

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.lightningExpansion.applied, true);
  assert.equal(restoredWorld.lightningExpansion.biomeId, 'storm_peaks');
  assert.ok(restoredWorld.lightningExpansion.copperCoilCount >= 4);
  assert.ok(restoredWorld.lightningExpansion.lightningCrystalCount >= 4);
  assert.equal(restoredWorld.world.getFg(sx + 3, sy), BLOCK_ID.COPPER_COIL);
  assert.equal(restoredWorld.world.getFg(sx + 4, sy), BLOCK_ID.LIGHTNING_CRYSTAL);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.countItem('volt_spear'), 1);
  assert.equal(restoredInv.countItem('storm_greatsword'), 1);
  assert.equal(restoredInv.countItem('thunder_staff'), 1);
  assert.equal(restoredInv.countItem('volt_ring'), 1);
  assert.equal(restoredInv.countItem('volt_ingot'), 8);

  // Legacy v1.7.0 save upgrades cleanly and deterministically receives Storm Peaks & Storm Spire without wiping player blocks
  const legacyV170: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.7.0' },
    progression: {
      ...saved.data.progression,
      discoveredBiomes: ['starter_forest', 'frost_glacier'],
    },
  };
  const migratedV170 = new MigrationManager().migrate(legacyV170);
  const restoredV170 = manager.restoreWorldFromSave(migratedV170.data);
  assert.equal(restoredV170.lightningExpansion.applied, true);
  assert.equal(restoredV170.world.getFg(sx + 3, sy), BLOCK_ID.COPPER_COIL);
});

test('SaveManager v1.8.1 persists Storm Titan defeat, Storm trophy/gear, Thunderstorm world event, Lightning side quests, Storm Conqueror title, and loads v1.8.0 saves cleanly', async () => {
  const { TypedEventBus } = await import('../core/EventBus');
  const { BossSystem } = await import('../systems/BossSystem');
  const { WorldEventSystem } = await import('../systems/WorldEventSystem');
  const { QuestSystem } = await import('../systems/QuestSystem');
  const { makeCollectionEntryId } = await import('../data/CollectionRegistry');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(181999, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const bus = new TypedEventBus<import('../core/EventBus').AppEventMap>();
  const bossSystem = new BossSystem(bus);
  const worldEvents = new WorldEventSystem(bus);
  const questSystem = new QuestSystem(bus, true);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Defeat Storm Titan and unlock its 3 boss-reward recipes
  assert.equal(
    bossSystem.tryBeginSummon('storm_titan', {
      currentBiome: 'storm_peaks',
      currentLayer: 'sky',
      hasSummonItem: true,
      tileX: sx,
      tileY: sy,
    }).ok,
    true
  );
  bossSystem.completeBossDefeat({
    xpAwarded: 550,
    copperAwarded: 920,
    ancientTokensAwarded: 5,
  });
  crafting.unlockBossRewardRecipes('storm_titan');

  // Place Storm Titan Trophy near spawn and equip Storm Titan gear
  generated.world.setFg(sx + 2, sy, BLOCK_ID.STORM_TITAN_TROPHY);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.STORM_TITAN_TROPHY);
  inventory.setMainSlot(0, { itemId: 'storm_seal', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'storm_core', count: 1, rarity: 'legendary', upgradeLevel: 0 });
  inventory.setMainSlot(2, {
    itemId: 'storm_titan_hammer',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 0,
  });
  inventory.setMainSlot(3, {
    itemId: 'tempest_plate',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 0,
  });
  inventory.setMainSlot(4, {
    itemId: 'lightning_conduit_trinket',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 0,
  });

  // Start Thunderstorm world event and progress side_storm_titan quest
  assert.equal(
    worldEvents.tryStartEvent(
      'thunderstorm_event',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { skipWarning: true }
    ).ok,
    true
  );
  assert.equal(questSystem.acceptQuest('side_storm_titan').ok, true);
  bus.emit('BOSS_DEFEATED', {
    bossId: 'storm_titan',
    bossName: 'Fırtına Titanı',
    firstKill: true,
    xpAwarded: 550,
    copperAwarded: 920,
    ancientTokensAwarded: 5,
    unlockFlags: ['storm_titan_defeated', 'lightning_tier_mastered'],
  });

  const saved = await manager.saveGame({
    slotId: 'world_v181_storm_titan',
    worldName: 'Fırtına Titanı Diyarı',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 6, minuteOfDay: 840, timePaused: false, isNight: false, ambientSkyFactor: 0.85 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    bossProgression: bossSystem.serializeProgression(),
    quests: questSystem.serializeSaveData(),
    worldEvents: worldEvents.serializeSaveData(),
    collection: {
      discoveredIds: [
        makeCollectionEntryId('boss', 'storm_titan'),
        makeCollectionEntryId('enemy', 'tempest_colossus'),
      ],
      activeTitleId: 'title_storm_conqueror',
      pedestals: [],
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v181_storm_titan');
  assert.ok(loaded);
  assert.ok(loaded.data.progression.defeatedBossIds?.includes('storm_titan'));
  assert.ok(loaded.data.progression.worldFlags?.includes('storm_titan_defeated'));
  assert.ok(loaded.data.progression.worldFlags?.includes('lightning_tier_mastered'));
  assert.equal(loaded.data.worldEvents?.activeMajor?.eventId, 'thunderstorm_event');
  assert.equal(loaded.data.collection?.activeTitleId, 'title_storm_conqueror');

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.countItem('storm_seal'), 1);
  assert.equal(restoredInv.countItem('storm_core'), 1);
  assert.equal(restoredInv.countItem('storm_titan_hammer'), 1);
  assert.equal(restoredInv.countItem('tempest_plate'), 1);
  assert.equal(restoredInv.countItem('lightning_conduit_trinket'), 1);

  const restoredQuests = new QuestSystem(bus, false);
  restoredQuests.restoreSaveData(loaded.data.quests);
  const stormTitanQuest = restoredQuests
    .getSnapshot()
    .quests.find((q) => q.definition.id === 'side_storm_titan');
  assert.equal(stormTitanQuest?.progress.status, 'ready_to_claim');

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy), BLOCK_ID.STORM_TITAN_TROPHY);

  // Backward compatibility: legacy v1.8.0 save without v1.8.1 fields loads cleanly
  const legacyV180: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.8.0' },
    worldEvents: undefined,
    collection: undefined,
  };
  const migratedV180 = new MigrationManager().migrate(legacyV180);
  const restoredV180 = manager.restoreWorldFromSave(migratedV180.data);
  assert.equal(restoredV180.lightningExpansion.applied, true);
  assert.equal(restoredV180.world.getFg(sx + 2, sy), BLOCK_ID.STORM_TITAN_TROPHY);

  questSystem.destroy();
  restoredQuests.destroy();
});

test('SaveManager v1.9.0 persists separate wire layer, timer switch modes, and mechanical block states, and loads legacy v1.8.1 saves cleanly', async () => {
  const { WiringSystem } = await import('../systems/WiringSystem');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(190190, 'small');
  const world = generated.world;
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const wiring = new WiringSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const setFgDelta = (x: number, y: number, id: number): void => {
    world.setFg(x, y, id);
    deltaTracker.recordChange(x, y, 'fg', id);
    wiring.registerBlockPlaced(x, y, id);
  };

  setFgDelta(sx + 2, sy, BLOCK_ID.MECHANICAL_WORKBENCH);
  setFgDelta(sx + 3, sy, BLOCK_ID.WALL_LEVER_ON);
  setFgDelta(sx + 4, sy, BLOCK_ID.PRESSURE_PLATE);
  setFgDelta(sx + 5, sy, BLOCK_ID.TIMER_SWITCH);
  setFgDelta(sx + 6, sy, BLOCK_ID.MECHANICAL_LAMP_ON);
  setFgDelta(sx + 7, sy, BLOCK_ID.MECHANICAL_BRIDGE_OPEN);

  wiring.setTimerModeAt(sx + 5, sy, '3s', world);
  for (let x = sx + 3; x <= sx + 7; x += 1) {
    wiring.placeWire(x, sy);
  }

  inventory.addItem('copper_wrench', 1);
  inventory.addItem('wire_cutter', 1);
  inventory.addItem('copper_wire', 50);

  const saved = await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    wiring: wiring.serializeSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.ok(saved.data.wiring);
  assert.equal(saved.data.wiring.wiredTiles.length, 5);
  assert.equal(saved.data.wiring.timers.length, 1);
  assert.equal(saved.data.wiring.timers[0].mode, '3s');

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  const restored = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restored.world.getFg(sx + 2, sy), BLOCK_ID.MECHANICAL_WORKBENCH);
  assert.equal(restored.world.getFg(sx + 3, sy), BLOCK_ID.WALL_LEVER_ON);
  assert.equal(restored.world.getFg(sx + 6, sy), BLOCK_ID.MECHANICAL_LAMP_ON);
  assert.equal(restored.world.getFg(sx + 7, sy), BLOCK_ID.MECHANICAL_BRIDGE_OPEN);

  const restoredWiring = new WiringSystem();
  restoredWiring.restoreSaveData(loaded.data.wiring, restored.world);
  assert.equal(restoredWiring.getWiredTileCount(), 5);
  assert.equal(restoredWiring.hasWire(sx + 4, sy), true);
  assert.equal(restoredWiring.getTimerAt(sx + 5, sy)?.mode, '3s');
  assert.equal(restoredWiring.getActiveTimerCount(), 1);
  assert.equal(restoredWiring.getPressurePlates().has(`${sx + 4},${sy}`), true);
  assert.ok(restoredWiring.getPressurePlates().size >= 1);

  // Backward compatibility: legacy v1.8.1 save without wiring loads cleanly with 0 wired tiles
  const legacyV181: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.8.1' },
    wiring: undefined,
  };
  const migratedV181 = new MigrationManager().migrate(legacyV181);
  const legacyWiring = new WiringSystem();
  legacyWiring.restoreSaveData(migratedV181.data.wiring, restored.world);
  assert.equal(legacyWiring.getWiredTileCount(), 0);
  assert.equal(legacyWiring.getTimerAt(sx + 5, sy)?.mode, 'off');
});

test('SaveManager v2.0.0 persists upgradeLevel, socketedGems across inventory/equipment/chests, placed Jewelcrafting Table & Ancient Forge, and migrates legacy v1.9.0 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(200200, 'small');
  const world = generated.world;
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place v2.0.0 stations in world
  world.setFg(sx + 2, sy, BLOCK_ID.JEWELCRAFTING_TABLE);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.JEWELCRAFTING_TABLE);
  world.setFg(sx + 3, sy, BLOCK_ID.ANCIENT_FORGE);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.ANCIENT_FORGE);

  // Hotbar: +3 epic weapon with 2 socketed gems + enchantId
  inventory.setHotbarSlot(5, {
    itemId: 'storm_greatsword',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 3,
    enchantId: 'blazing_edge',
    socketedGems: ['fire_ruby', 'lightning_citrine'],
  });

  // Equipped chestplate: +2 with 1 socketed gem
  inventory.setMainSlot(0, {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: 'rare',
    upgradeLevel: 2,
    socketedGems: ['earth_emerald'],
  });
  inventory.equipItem({ container: 'main', index: 0 });

  // Chest storing an upgraded + socketed ring
  const chestKey = makeChestKey(sx + 4, sy);
  world.setFg(sx + 4, sy, BLOCK_ID.WOODEN_CHEST);
  deltaTracker.recordChange(sx + 4, sy, 'fg', BLOCK_ID.WOODEN_CHEST);
  chests.createChest(sx + 4, sy);
  chests.setSlot(chestKey, 0, {
    itemId: 'fire_ring',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 4,
    socketedGems: ['water_sapphire', 'frost_diamond'],
  });

  const saved = await manager.saveGame({
    world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 2, sy), BLOCK_ID.JEWELCRAFTING_TABLE);
  assert.equal(restoredWorld.world.getFg(sx + 3, sy), BLOCK_ID.ANCIENT_FORGE);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  const restoredBlade = restoredInv.getSlot(5);
  assert.equal(restoredBlade?.itemId, 'storm_greatsword');
  assert.equal(restoredBlade?.upgradeLevel, 3);
  assert.equal(restoredBlade?.enchantId, 'blazing_edge');
  assert.deepEqual(restoredBlade?.socketedGems, ['fire_ruby', 'lightning_citrine']);

  const restoredChestplate = restoredInv.getEquipmentSlot('chest');
  assert.equal(restoredChestplate?.upgradeLevel, 2);
  assert.deepEqual(restoredChestplate?.socketedGems, ['earth_emerald']);

  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  const restoredRing = restoredChests.getChestAt(sx + 4, sy)?.slots[0];
  assert.equal(restoredRing?.upgradeLevel, 4);
  assert.deepEqual(restoredRing?.socketedGems, ['water_sapphire', 'frost_diamond']);

  // Backward compatibility: legacy v1.9.0 save without socketedGems & out-of-range upgradeLevel normalizes cleanly
  const legacyV190: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '1.9.0' },
    inventory: {
      ...structuredClone(saved.data.inventory),
      hotbar: saved.data.inventory.hotbar.map((slot, idx) =>
        idx === 5 && slot
          ? { itemId: slot.itemId, count: 1, rarity: slot.rarity, upgradeLevel: 99 }
          : slot
      ),
    },
  };
  const migratedV190 = new MigrationManager().migrate(legacyV190);
  assert.equal(migratedV190.data.inventory.hotbar[5]?.upgradeLevel, 5);
  assert.equal(migratedV190.data.inventory.hotbar[5]?.socketedGems, undefined);
});

test('SaveManager persists v2.1.0 dungeonVersion=2 progress and restores legacy saves without dungeonVersion as v1', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const seed = 210210;
  const generated = generateWorld(seed, 'small');
  const carvedV2 = carveDungeonsIntoWorld(
    generated.world,
    seed,
    generated.result.spawnTile,
    generated.result.teleportTargets,
    2
  );
  const firstDungeon = carvedV2.structures[0];
  assert.ok(firstDungeon && firstDungeon.elementSeal && firstDungeon.secretSwitches && firstDungeon.secretChest);

  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 660, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: firstDungeon.entranceSpawnTile.x * 16, y: firstDungeon.entranceSpawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    dungeonVersion: 2,
    dungeons: {
      solvedPuzzleIds: [firstDungeon.puzzle.id],
      disabledTrapKeys: [],
      openedChestKeys: [firstDungeon.chest.key],
      defeatedGuardianIds: [firstDungeon.guardian.id],
      discoveredDungeonIds: [firstDungeon.id],
      clearedDungeonIds: [firstDungeon.id],
      activatedSwitchKeys: [firstDungeon.secretSwitches[0].key, firstDungeon.secretSwitches[1].key],
      activatedRuneSealKeys: [firstDungeon.elementSeal.key],
      openedSecretChestKeys: [firstDungeon.secretChest.key],
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.dungeonVersion, 2);

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.dungeonVersion, 2);
  assert.deepEqual(loaded.data.dungeons?.clearedDungeonIds, [firstDungeon.id]);
  assert.equal(loaded.data.dungeons?.activatedSwitchKeys?.length, 2);
  assert.deepEqual(loaded.data.dungeons?.activatedRuneSealKeys, [firstDungeon.elementSeal.key]);
  assert.deepEqual(loaded.data.dungeons?.openedSecretChestKeys, [firstDungeon.secretChest.key]);

  const restoredV2 = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredV2.dungeonVersion, 2);
  assert.equal(restoredV2.dungeonStructures[0].bounds.width, 56);
  assert.ok(restoredV2.dungeonWiredTiles.length > 0);

  // Legacy v2.0.0 save without dungeonVersion MUST restore with v1 geometry (58x12 crypt / 47x12 temples)
  const legacySave: SaveData = {
    ...structuredClone(saved.data),
    metadata: {
      saveSchemaVersion: saved.data.metadata.saveSchemaVersion,
      generatorVersion: saved.data.metadata.generatorVersion,
      worldSeed: saved.data.metadata.worldSeed,
      worldSize: saved.data.metadata.worldSize,
      worldName: saved.data.metadata.worldName,
      difficulty: saved.data.metadata.difficulty,
      gameVersion: '2.0.0',
      savedAtIso: saved.data.metadata.savedAtIso,
    },
  };
  const migratedLegacy = new MigrationManager().migrate(legacySave);
  assert.equal(migratedLegacy.data.metadata.dungeonVersion, undefined);
  const restoredLegacy = manager.restoreWorldFromSave(migratedLegacy.data);
  assert.equal(restoredLegacy.dungeonVersion, 1);
  assert.equal(restoredLegacy.dungeonStructures[0].bounds.width, 58);
  assert.equal(restoredLegacy.dungeonStructures[0].bounds.height, 12);
  assert.equal(restoredLegacy.dungeonWiredTiles.length, 0);
});

test('SaveManager v2.2.0 persists partial volumetric liquid levels (1..7) and restores legacy liquid deltas at full level 8', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(220220, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Record partial water (level 3), partial lava (level 5), and full water (level 8)
  generated.world.setFg(sx + 2, sy, BLOCK_ID.WATER);
  generated.world.setLiquidLevel(sx + 2, sy, 3);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.WATER, 3);

  generated.world.setFg(sx + 3, sy, BLOCK_ID.LAVA);
  generated.world.setLiquidLevel(sx + 3, sy, 5);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.LAVA, 5);

  generated.world.setFg(sx + 4, sy, BLOCK_ID.WATER);
  deltaTracker.recordChange(sx + 4, sy, 'fg', BLOCK_ID.WATER, 8);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  const restored = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restored.world.getFg(sx + 2, sy), BLOCK_ID.WATER);
  assert.equal(restored.world.getLiquidLevel(sx + 2, sy), 3);
  assert.equal(restored.world.getFg(sx + 3, sy), BLOCK_ID.LAVA);
  assert.equal(restored.world.getLiquidLevel(sx + 3, sy), 5);
  assert.equal(restored.world.getFg(sx + 4, sy), BLOCK_ID.WATER);
  assert.equal(restored.world.getLiquidLevel(sx + 4, sy), 8);

  // Legacy v2.1.0 save without liquidLevel on delta ops must restore liquids at full level 8
  const legacyWorldDelta = loaded.data.worldDelta.map((chunk) => {
    if (chunk.mode === 'delta') {
      return {
        cx: chunk.cx,
        cy: chunk.cy,
        mode: 'delta' as const,
        changes: chunk.changes.map((op) => ({
          lx: op.lx,
          ly: op.ly,
          layer: op.layer,
          blockId: op.blockId,
        })),
      };
    }
    if (chunk.mode === 'override_raw') {
      return {
        cx: chunk.cx,
        cy: chunk.cy,
        mode: 'override_raw' as const,
        fg: chunk.fg,
        bg: chunk.bg,
      };
    }
    return {
      cx: chunk.cx,
      cy: chunk.cy,
      mode: 'override_rle' as const,
      fgRle: chunk.fgRle,
      bgRle: chunk.bgRle,
    };
  });
  const legacySave: SaveData = {
    ...structuredClone(loaded.data),
    metadata: {
      ...loaded.data.metadata,
      gameVersion: '2.1.0',
    },
    worldDelta: legacyWorldDelta,
  };
  const restoredLegacy = manager.restoreWorldFromSave(legacySave);
  assert.equal(restoredLegacy.world.getFg(sx + 2, sy), BLOCK_ID.WATER);
  assert.equal(restoredLegacy.world.getLiquidLevel(sx + 2, sy), 8);
  assert.equal(restoredLegacy.world.getFg(sx + 3, sy), BLOCK_ID.LAVA);
  assert.equal(restoredLegacy.world.getLiquidLevel(sx + 3, sy), 8);
});

test('v2.5.0 SaveManager persists worldGenVersion = 3 and restores legacy saves without worldGenVersion using v2 world generation', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedV3 = generateWorld(DEFAULT_WORLD_SEED, 'small', 3);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    world: generatedV3.world,
    worldResult: generatedV3.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 660, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generatedV3.result.spawnTile.x * 16, y: generatedV3.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 3);

  const restoredV3 = manager.restoreWorldFromSave(saved.data);
  assert.equal(restoredV3.result.metadata.worldGenVersion, 3);
  assert.ok((restoredV3.result.undergroundCabins?.length ?? 0) >= 4);

  // Strip worldGenVersion to simulate a pre-v2.5.0 (<= v2.4.0) save
  const legacyMeta = { ...saved.data.metadata };
  delete legacyMeta.worldGenVersion;
  const legacySave: SaveData = {
    ...structuredClone(saved.data),
    metadata: {
      ...legacyMeta,
      gameVersion: '2.4.0',
    },
  };
  const restoredLegacy = manager.restoreWorldFromSave(legacySave);
  assert.equal(restoredLegacy.result.metadata.worldGenVersion, 2);
  assert.equal((restoredLegacy.result.undergroundCabins ?? []).length, 0);
});

test('v2.6.0 SaveManager persists worldGenVersion = 4, dungeonVersion = 3, unlockedTempleDoorIds, openedBossChestKeys, and restores legacy v3/v2 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedV4 = generateWorld(DEFAULT_WORLD_SEED, 'small', 4);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  inventory.addItem('gold_pickaxe', 1, 'uncommon', 0, true);
  inventory.addItem('ash_wood', 12, 'common', 0, true);
  inventory.addItem('ancient_temple_key', 1, 'epic', 0, true);
  inventory.addItem('boss_vault_key', 1, 'legendary', 0, true);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    world: generatedV4.world,
    worldResult: generatedV4.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generatedV4.result.spawnTile.x * 16, y: generatedV4.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    dungeonVersion: 3,
    dungeons: {
      solvedPuzzleIds: ['puzzle_fire_temple'],
      disabledTrapKeys: [],
      openedChestKeys: [],
      defeatedGuardianIds: [],
      discoveredDungeonIds: ['fire_temple'],
      unlockedTempleDoorIds: ['fire_temple'],
      openedBossChestKeys: ['120,220'],
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 4);
  assert.equal(saved.data.metadata.dungeonVersion, 3);
  assert.deepEqual(saved.data.dungeons?.unlockedTempleDoorIds, ['fire_temple']);
  assert.deepEqual(saved.data.dungeons?.openedBossChestKeys, ['120,220']);

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.worldGenVersion, 4);
  assert.equal(loaded.data.metadata.dungeonVersion, 3);
  assert.deepEqual(loaded.data.dungeons?.unlockedTempleDoorIds, ['fire_temple']);
  assert.deepEqual(loaded.data.dungeons?.openedBossChestKeys, ['120,220']);

  const restoredV4 = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredV4.result.metadata.worldGenVersion, 4);
  assert.equal(restoredV4.dungeonVersion, 3);
  assert.equal(restoredV4.dungeonStructures.length, 5);
  assert.equal(restoredV4.dungeonStructures[0].dungeonVersion, 3);

  // Verify v2.5.1 save (worldGenVersion = 3, dungeonVersion = 2) restores strictly as v3 world + v2 dungeons
  const v251Save: SaveData = {
    ...structuredClone(loaded.data),
    metadata: {
      ...loaded.data.metadata,
      gameVersion: '2.5.1',
      worldGenVersion: 3,
      dungeonVersion: 2,
    },
  };
  const restoredV251 = manager.restoreWorldFromSave(v251Save);
  assert.equal(restoredV251.result.metadata.worldGenVersion, 3);
  assert.equal(restoredV251.dungeonVersion, 2);
  assert.equal(restoredV251.dungeonStructures[0].templeEntranceDoors, undefined);
});

test('v2.7.0 SaveManager persists equipped combined accessories in all 4 universal slots and placed TINKERER_WORKBENCH', async () => {
  const { resolveAccessoryAbilities } = await import('../systems/accessoryAbilityLogic');
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small', 4);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place Tinkerer's Workshop in world delta
  generated.world.setFg(sx + 3, sy, BLOCK_ID.TINKERER_WORKBENCH);
  deltaTracker.recordChange(sx + 3, sy, 'fg', BLOCK_ID.TINKERER_WORKBENCH);

  // Equip 4 distinct combined accessories across ring1/ring2/necklace/trinket
  inventory.setMainSlot(0, { itemId: 'skywalker_boots', count: 1, rarity: 'legendary', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'obsidian_emblem', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'harmony_band', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(3, { itemId: 'spelunker_charm', count: 1, rarity: 'epic', upgradeLevel: 0 });
  assert.equal(inventory.equipItem({ container: 'main', index: 0 }), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 1 }), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 2 }), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 3 }), true);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    dungeonVersion: 3,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredWorld.world.getFg(sx + 3, sy), BLOCK_ID.TINKERER_WORKBENCH);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getEquipmentSlot('ring1')?.itemId, 'skywalker_boots');
  assert.equal(restoredInv.getEquipmentSlot('ring2')?.itemId, 'obsidian_emblem');
  assert.equal(restoredInv.getEquipmentSlot('necklace')?.itemId, 'harmony_band');
  assert.equal(restoredInv.getEquipmentSlot('trinket')?.itemId, 'spelunker_charm');

  const restoredAbilities = resolveAccessoryAbilities(restoredInv.getEquipment());
  assert.equal(restoredAbilities.canDoubleJump, true);
  assert.equal(restoredAbilities.canSprint, true);
  assert.equal(restoredAbilities.fallDamageImmune, true);
  assert.equal(restoredAbilities.knockbackImmune, true);
  assert.equal(restoredAbilities.oreSenseRadiusTiles, 12);
  assert.equal(restoredAbilities.magnetRadiusMultiplier, 2.8);
  assert.equal(restoredAbilities.hpRegenPerSec, 2.5);
  assert.equal(restoredAbilities.manaRegenMultiplier, 1.45);
  assert.equal(restoredAbilities.lavaDamageMultiplier, 0.4);
});

test('v2.8.0 SaveManager persists worldGenVersion=5 and restores legacy v2.7.0 (worldGenVersion=4) bit-for-bit', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedV5 = generateWorld(DEFAULT_WORLD_SEED, 'small', 5);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    world: generatedV5.world,
    worldResult: generatedV5.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 640, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generatedV5.result.spawnTile.x * 16,
      y: generatedV5.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    dungeonVersion: 3,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 5);
  assert.equal(saved.data.metadata.dungeonVersion, 3);

  const loaded = await manager.loadGame();
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.worldGenVersion, 5);

  const restoredV5A = manager.restoreWorldFromSave(loaded.data);
  const restoredV5B = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredV5A.result.metadata.worldGenVersion, 5);
  assert.equal(restoredV5A.dungeonVersion, 3);
  assert.equal(restoredV5A.result.checksum, restoredV5B.result.checksum);

  // Legacy v2.7.0 save (worldGenVersion = 4) must restore strictly with worldGenVersion = 4
  const legacyV270Save: SaveData = {
    ...structuredClone(loaded.data),
    metadata: {
      ...loaded.data.metadata,
      gameVersion: '2.7.0',
      worldGenVersion: 4,
      dungeonVersion: 3,
    },
  };
  const migrated = new MigrationManager().migrate(legacyV270Save);
  assert.equal(migrated.data.metadata.worldGenVersion, 4);
  const restoredV4A = manager.restoreWorldFromSave(migrated.data);
  const restoredV4B = manager.restoreWorldFromSave(migrated.data);
  assert.equal(restoredV4A.result.metadata.worldGenVersion, 4);
  assert.equal(restoredV4A.result.checksum, restoredV4B.result.checksum);
  assert.notEqual(restoredV4A.result.checksum, restoredV5A.result.checksum);
});

test('v2.9.0 SaveManager persists rolledRarity, purity, 4 socketed gems, purityPreference, and blacksmithing mastery with v2.8.0 legacy compatibility', async () => {
  const { ProfessionMasterySystem } = await import('../systems/ProfessionMasterySystem');
  const { normalizeLifeSystemsSaveData } = await import('../systems/lifeSystemsLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(290290, 'small', 5);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();
  const masteries = new ProfessionMasterySystem();

  // Stock Legendary 4-socket sword + Pure/Flawless ingots + set purityPreference + Blacksmithing Lv3
  inventory.setHotbarSlot(0, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'legendary',
    rolledRarity: 'legendary',
    upgradeLevel: 4,
    enchantId: 'blazing_edge',
    socketedGems: ['fire_ruby', 'water_sapphire', 'earth_emerald', 'air_topaz'],
  });
  inventory.addItem('iron_ingot', 6, 'uncommon', 0, false, undefined, undefined, 'pure');
  inventory.addItem('gold_ingot', 4, 'uncommon', 0, false, undefined, undefined, 'flawless');
  inventory.addItem('iron_ingot', 9, 'uncommon', 0, false);

  chests.createChest(generated.result.spawnTile.x + 2, generated.result.spawnTile.y);
  const chestKey = makeChestKey(generated.result.spawnTile.x + 2, generated.result.spawnTile.y);
  chests.setSlot(chestKey, 0, {
    itemId: 'fire_iron_ore',
    count: 12,
    rarity: 'rare',
    upgradeLevel: 0,
    purity: 'flawless',
  });

  crafting.setPurityPreference('pure_first');
  masteries.grantXp('blacksmithing', 200);

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
    lifeSystems: {
      crops: [],
      respawnTile: null,
      activeMealBuff: null,
      masteries: masteries.getAll(),
    },
    dungeonVersion: 3,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.progression.purityPreference, 'pure_first');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  const sword = restoredInv.getSlot(0);
  assert.ok(sword);
  assert.equal(sword.rolledRarity, 'legendary');
  assert.equal(sword.rarity, 'legendary');
  assert.equal(sword.upgradeLevel, 4);
  assert.equal(sword.enchantId, 'blazing_edge');
  assert.deepEqual(sword.socketedGems, [
    'fire_ruby',
    'water_sapphire',
    'earth_emerald',
    'air_topaz',
  ]);
  assert.deepEqual(restoredInv.countItemByPurity('iron_ingot'), {
    standard: 9,
    pure: 6,
    flawless: 0,
  });
  assert.deepEqual(restoredInv.countItemByPurity('gold_ingot'), {
    standard: 0,
    pure: 0,
    flawless: 4,
  });

  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  assert.equal(restoredChests.getChest(chestKey)?.slots[0]?.purity, 'flawless');

  const restoredCrafting = new CraftingSystem();
  restoredCrafting.restoreState(loaded.data.progression);
  assert.equal(restoredCrafting.getPurityPreference(), 'pure_first');

  const restoredLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  assert.equal(restoredLife.masteries.blacksmithing.level, masteries.getLevel('blacksmithing'));

  // Legacy v2.8.0 save (without rolledRarity, purity, purityPreference, or blacksmithing) migrates cleanly
  const legacyV280: SaveData = {
    ...structuredClone(loaded.data),
    inventory: {
      ...structuredClone(loaded.data.inventory),
      hotbar: [
        {
          itemId: 'iron_sword',
          count: 1,
          rarity: 'common',
          upgradeLevel: 1,
          socketedGems: ['fire_ruby'],
        },
        ...structuredClone(loaded.data.inventory.hotbar).slice(1),
      ],
    },
  };
  delete (legacyV280.progression as { purityPreference?: unknown }).purityPreference;
  if (legacyV280.lifeSystems?.masteries) {
    delete (legacyV280.lifeSystems.masteries as Record<string, unknown>).blacksmithing;
  }
  const migrated = new MigrationManager().migrate(legacyV280);
  assert.equal(migrated.data.progression.purityPreference, 'standard_first');
  assert.equal(migrated.data.inventory.hotbar[0]?.rolledRarity, undefined);
  assert.deepEqual(migrated.data.inventory.hotbar[0]?.socketedGems, ['fire_ruby']);
  const legacyLife = normalizeLifeSystemsSaveData(migrated.data.lifeSystems);
  assert.equal(legacyLife.masteries.blacksmithing.level, 1);
  assert.equal(legacyLife.masteries.blacksmithing.xp, 0);
});

test('v3.0.0 SaveManager persists Catalyst Staves, Grimoires, sockets, and upgrades legacy v2.9.0 staves into active Catalysts', async () => {
  const { getItemById } = await import('../data/ItemRegistry');
  const { resolveActiveCatalystProfile } = await import('../systems/magicGearLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(300300, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  inventory.setHotbarSlot(0, {
    itemId: 'fire_catalyst_staff',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 3,
    socketedGems: ['fire_ruby', 'air_topaz'],
  });
  inventory.setHotbarSlot(1, {
    itemId: 'grimoire_lightning',
    count: 1,
    rarity: 'legendary',
    rolledRarity: 'legendary',
    upgradeLevel: 2,
    socketedGems: ['lightning_citrine'],
  });
  inventory.setHotbarSlot(2, {
    itemId: 'ancient_crystal_staff',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 1,
  });

  const saved = await manager.saveGame({
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    crafting: crafting.serializeState(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame();
  assert.ok(loaded);

  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);

  const restoredFireStaff = restoredInv.getSlot(0);
  const restoredLightningBook = restoredInv.getSlot(1);
  const restoredLegacyAncient = restoredInv.getSlot(2);
  assert.ok(restoredFireStaff && restoredLightningBook && restoredLegacyAncient);
  assert.equal(restoredFireStaff.itemId, 'fire_catalyst_staff');
  assert.equal(restoredFireStaff.rolledRarity, 'epic');
  assert.deepEqual(restoredFireStaff.socketedGems, ['fire_ruby', 'air_topaz']);
  assert.equal(restoredLightningBook.itemId, 'grimoire_lightning');
  assert.equal(restoredLightningBook.rolledRarity, 'legendary');
  assert.deepEqual(restoredLightningBook.socketedGems, ['lightning_citrine']);

  // Legacy pre-v3.0.0 ancient_crystal_staff seamlessly resolves as an active Catalyst
  const ancientDef = getItemById(restoredLegacyAncient.itemId);
  const catalyst = resolveActiveCatalystProfile(restoredLegacyAncient, ancientDef);
  assert.ok(catalyst);
  assert.equal(catalyst.element, 'all');
  assert.ok(catalyst.allSpellDamageBonus >= 0.18);
});

test('v3.2.0 SaveManager: persists Codex enemyKillCounts & discoveredItemIds and backfills legacy v3.1.0 saves cleanly', async () => {
  const { TypedEventBus } = await import('../core/EventBus');
  const { CollectionSystem } = await import('../systems/CollectionSystem');
  const { makeCollectionEntryId } = await import('../data/CollectionRegistry');
  const { resolveBestiaryTier } = await import('../systems/codexLogic');

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(3202026, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const bus = new TypedEventBus<import('../core/EventBus').AppEventMap>();
  const collection = new CollectionSystem(bus);

  // Record 5x forest_slime, 2x wolf, 1x ancient_root_guardian + discovered items
  collection.recordEnemyKill('forest_slime', 5, true);
  collection.recordEnemyKill('wolf', 2, true);
  collection.recordBossKill('ancient_root_guardian', 1, true);
  collection.recordItemId('wind_boots', true);
  collection.recordItemId('ash_wood', true);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v320_codex',
    worldName: 'Kadim Kodeks Test',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    collection: collection.serialize([]),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.collection?.enemyKillCounts?.forest_slime, 5);
  assert.equal(saved.data.collection?.enemyKillCounts?.wolf, 2);
  assert.equal(saved.data.collection?.enemyKillCounts?.ancient_root_guardian, 1);
  assert.ok(saved.data.collection?.discoveredItemIds?.includes('wind_boots'));
  assert.ok(saved.data.collection?.discoveredItemIds?.includes('ash_wood'));

  const loaded = await manager.loadGame('world_v320_codex');
  assert.ok(loaded);
  const restored = new CollectionSystem(bus);
  restored.restore(loaded.data.collection);
  const snap = restored.getSnapshot();
  assert.equal(snap.enemyKillCounts.forest_slime, 5);
  assert.equal(snap.enemyKillCounts.wolf, 2);
  assert.equal(snap.enemyKillCounts.ancient_root_guardian, 1);
  assert.equal(resolveBestiaryTier(snap.enemyKillCounts.forest_slime ?? 0, false), 2);
  assert.equal(resolveBestiaryTier(snap.enemyKillCounts.wolf ?? 0, false), 1);
  assert.equal(resolveBestiaryTier(snap.enemyKillCounts.ancient_root_guardian ?? 0, true), 2);
  assert.ok(snap.discoveredItemIds.includes('wind_boots'));
  assert.ok(snap.discoveredItemIds.includes('ash_wood'));

  // Legacy v3.1.0 save compatibility: no enemyKillCounts / discoveredItemIds present
  const legacySave: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.1.0' },
    collection: {
      discoveredIds: [
        makeCollectionEntryId('enemy', 'wolf'),
        makeCollectionEntryId('boss', 'ancient_root_guardian'),
        makeCollectionEntryId('ore', 'copper_ore'),
        makeCollectionEntryId('rare_item', 'wind_boots'),
      ],
      activeTitleId: null,
      pedestals: [],
    },
  };
  await storage.saveRecord('world_legacy_v310', legacySave);
  const legacyLoaded = await manager.loadGame('world_legacy_v310');
  assert.ok(legacyLoaded);

  const legacyRestored = new CollectionSystem(bus);
  legacyRestored.restore(legacyLoaded.data.collection);
  const legacySnap = legacyRestored.getSnapshot();
  assert.equal(legacySnap.enemyKillCounts.wolf, 1);
  assert.equal(legacySnap.enemyKillCounts.ancient_root_guardian, 1);
  assert.ok(legacySnap.discoveredItemIds.includes('copper_ore'));
  assert.ok(legacySnap.discoveredItemIds.includes('wind_boots'));
});

test('v3.3.0 SaveManager: persists equipped pet & mount across Save -> Load and migrates legacy v3.2.0 saves missing pet/mount keys', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(330330, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  inventory.setMainSlot(0, {
    itemId: 'pet_ancient_lantern',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 0,
  });
  inventory.setMainSlot(1, {
    itemId: 'mount_cloud_glider',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 0,
  });
  assert.equal(inventory.equipItem({ container: 'main', index: 0 }), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 1 }), true);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v330_companions',
    worldName: 'Yoldaş & Binek Test',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.inventory.equipment.pet?.itemId, 'pet_ancient_lantern');
  assert.equal(saved.data.inventory.equipment.mount?.itemId, 'mount_cloud_glider');

  const loaded = await manager.loadGame('world_v330_companions');
  assert.ok(loaded);
  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getEquipmentSlot('pet')?.itemId, 'pet_ancient_lantern');
  assert.equal(restoredInv.getEquipmentSlot('mount')?.itemId, 'mount_cloud_glider');

  // Legacy v3.2.0 save without pet/mount keys in equipment restores cleanly with null defaults
  const legacyEquipment = {
    helmet: saved.data.inventory.equipment.helmet,
    chest: saved.data.inventory.equipment.chest,
    legs: saved.data.inventory.equipment.legs,
    ring1: saved.data.inventory.equipment.ring1,
    ring2: saved.data.inventory.equipment.ring2,
    necklace: saved.data.inventory.equipment.necklace,
    trinket: saved.data.inventory.equipment.trinket,
  };
  const legacySave: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.2.0' },
    inventory: {
      ...saved.data.inventory,
      equipment: legacyEquipment,
    },
  };
  await storage.saveRecord('world_legacy_v320', legacySave);
  const legacyLoaded = await manager.loadGame('world_legacy_v320');
  assert.ok(legacyLoaded);

  const legacyInv = new InventorySystem(false);
  legacyInv.restoreState(legacyLoaded.data.inventory);
  assert.equal(legacyInv.getEquipmentSlot('pet'), null);
  assert.equal(legacyInv.getEquipmentSlot('mount'), null);
});

test('v3.4.0 SaveManager: persists boomerangs, yoyos, summoner staves (with dynamic quality), and special arrows across Save -> Load and stays compatible with v3.3.1 saves', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(340340, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  inventory.setHotbarSlot(3, {
    itemId: 'boomerang_ember',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 2,
    socketedGems: ['fire_ruby'],
  });
  inventory.setHotbarSlot(4, {
    itemId: 'yoyo_tempest',
    count: 1,
    rarity: 'legendary',
    upgradeLevel: 1,
  });
  inventory.setHotbarSlot(5, {
    itemId: 'summon_storm_raven',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 0,
  });
  inventory.setMainSlot(0, {
    itemId: 'arrow_fire',
    count: 64,
    rarity: 'uncommon',
    upgradeLevel: 0,
  });
  inventory.setMainSlot(1, {
    itemId: 'arrow_lightning',
    count: 35,
    rarity: 'rare',
    upgradeLevel: 0,
  });

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v340_combat',
    worldName: 'Savaş Çeşitliliği Test',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v340_combat');
  assert.ok(loaded);
  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);

  assert.equal(restoredInv.getSlot(3)?.itemId, 'boomerang_ember');
  assert.equal(restoredInv.getSlot(3)?.rarity, 'epic');
  assert.equal(restoredInv.getSlot(3)?.upgradeLevel, 2);
  assert.equal(restoredInv.getSlot(4)?.itemId, 'yoyo_tempest');
  assert.equal(restoredInv.getSlot(4)?.rarity, 'legendary');
  assert.equal(restoredInv.getSlot(5)?.itemId, 'summon_storm_raven');
  assert.equal(restoredInv.getMainSlot(0)?.itemId, 'arrow_fire');
  assert.equal(restoredInv.getMainSlot(0)?.count, 64);
  assert.equal(restoredInv.getMainSlot(1)?.itemId, 'arrow_lightning');
  assert.equal(restoredInv.getMainSlot(1)?.count, 35);

  // Backward compatibility: v3.3.1 save loads cleanly without any data loss
  const legacyV331: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.3.1' },
  };
  await storage.saveRecord('world_legacy_v331', legacyV331);
  const legacyLoaded = await manager.loadGame('world_legacy_v331');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.metadata.worldName, 'Savaş Çeşitliliği Test');
});

test('v3.4.1 SaveManager: persists 4-slot Ammo Quiver across Save -> Load and restores legacy v3.4.0 saves without ammoSlots cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(341341, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();

  // Fill Ammo Quiver via normal auto-pickup
  assert.equal(inventory.addItem('arrow_fire', 40).added, 40);
  assert.equal(inventory.addItem('arrow_frost', 25).added, 25);
  assert.equal(inventory.addItem('arrow_pierce', 12).added, 12);
  assert.equal(inventory.addItem('arrow_lightning', 9).added, 9);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v341_quiver',
    worldName: 'Sadak Test Dünyası',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.inventory.ammoSlots?.length, 4);

  const loaded = await manager.loadGame('world_v341_quiver');
  assert.ok(loaded);
  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);

  assert.equal(restoredInv.getAmmoSlot(0)?.itemId, 'arrow_fire');
  assert.equal(restoredInv.getAmmoSlot(0)?.count, 40);
  assert.equal(restoredInv.getAmmoSlot(1)?.itemId, 'arrow_frost');
  assert.equal(restoredInv.getAmmoSlot(1)?.count, 25);
  assert.equal(restoredInv.getAmmoSlot(2)?.itemId, 'arrow_pierce');
  assert.equal(restoredInv.getAmmoSlot(2)?.count, 12);
  assert.equal(restoredInv.getAmmoSlot(3)?.itemId, 'arrow_lightning');
  assert.equal(restoredInv.getAmmoSlot(3)?.count, 9);

  // Backward compatibility: legacy v3.4.0 save omitting ammoSlots defaults cleanly to 4 empty quiver slots
  const legacyV340Inventory = { ...saved.data.inventory };
  delete legacyV340Inventory.ammoSlots;
  const legacyV340: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.4.0' },
    inventory: legacyV340Inventory,
  };
  await storage.saveRecord('world_legacy_v340', legacyV340);
  const legacyLoaded = await manager.loadGame('world_legacy_v340');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.inventory.ammoSlots?.length, 4);
  assert.deepEqual(legacyLoaded.data.inventory.ammoSlots, [null, null, null, null]);

  const legacyInv = new InventorySystem(false);
  legacyInv.restoreState(legacyLoaded.data.inventory);
  assert.equal(legacyInv.getAmmoSlot(0), null);
  assert.equal(legacyInv.getAmmoSlot(3), null);
});

test('v3.4.2 SaveManager: persists TutorialState across Save -> Load and migrates legacy v3.4.1 saves to skipped tutorial while preserving quest progress', async () => {
  const { QuestSystem } = await import('../systems/QuestSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const {
    advanceTutorialByAction,
    createNewWorldTutorialState,
    normalizeTutorialState,
  } = await import('../systems/tutorialLogic');
  type BusType = import('../core/EventBus').AppEventMap;

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(342342, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const quests = new QuestSystem(new TypedEventBus<BusType>(), true);
  quests.devCompleteAllActiveQuests();

  // Advance tutorial to step 2 (move_dash completed & reward claimed)
  let tutorial = createNewWorldTutorialState();
  tutorial = advanceTutorialByAction(tutorial, { type: 'dash_or_move_jump', didDash: true }).nextState;
  tutorial = advanceTutorialByAction(tutorial, { type: 'gather_block', itemId: 'dirt', count: 2 }).nextState;

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v342_tutorial',
    worldName: 'Eğitim Kayıt Testi',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    quests: quests.serializeSaveData(),
    tutorial,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.tutorial?.status, 'active');
  assert.equal(saved.data.tutorial?.currentStepIndex, 1);
  assert.equal(saved.data.tutorial?.stepProgress, 2);
  assert.deepEqual(saved.data.tutorial?.rewardsClaimedStepIds, ['move_dash']);

  const loaded = await manager.loadGame('world_v342_tutorial');
  assert.ok(loaded);
  assert.equal(loaded.data.tutorial?.status, 'active');
  assert.equal(loaded.data.tutorial?.currentStepIndex, 1);
  assert.equal(loaded.data.tutorial?.stepProgress, 2);
  assert.deepEqual(loaded.data.tutorial?.rewardsClaimedStepIds, ['move_dash']);

  // Legacy v3.4.1 save omitting `tutorial` MUST default strictly to status: 'skipped' while preserving all quest progress
  const legacyV341: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.4.1' },
  };
  delete (legacyV341 as { tutorial?: unknown }).tutorial;
  await storage.saveRecord('world_legacy_v341', legacyV341);

  const legacyLoaded = await manager.loadGame('world_legacy_v341');
  assert.ok(legacyLoaded);
  const normalizedTutorial = normalizeTutorialState(legacyLoaded.data.tutorial, {
    isLegacySave: true,
  });
  assert.equal(normalizedTutorial.status, 'skipped');
  assert.deepEqual(normalizedTutorial.rewardsClaimedStepIds, []);

  // Existing quest progress survives untouched alongside the 6 new v3.4.2 quests
  const restoredQuests = new QuestSystem(new TypedEventBus<BusType>(), false);
  restoredQuests.restoreSaveData(legacyLoaded.data.quests);
  const qSnap = restoredQuests.getSnapshot();
  assert.equal(qSnap.quests.length, 27);
  assert.equal(
    qSnap.quests.find((q) => q.definition.id === 'main_1_new_world')?.progress.status,
    'ready_to_claim'
  );
  assert.equal(
    qSnap.quests.find((q) => q.definition.id === 'side_full_armor_set')?.progress.status,
    'available'
  );

  quests.destroy();
  restoredQuests.destroy();
});

test('v3.5.0 SaveManager: persists WorldEventState (activeEvent, invasionKills, meteorSites, counters) + METEOR_ORE_BLOCK crater deltas and migrates legacy v3.4.2 saves safely', async () => {
  const { WorldEventSystem } = await import('../systems/WorldEventSystem');
  const { TypedEventBus } = await import('../core/EventBus');
  const {
    applyMeteorImpactToWorld,
    findSurfaceSolidYForMeteor,
    normalizeWorldEventState,
    selectSafeMeteorImpactX,
  } = await import('../systems/worldEventLogic');
  type BusType = import('../core/EventBus').AppEventMap;

  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(350999, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(true);
  const chests = new ChestSystem();
  const worldEvents = new WorldEventSystem(new TypedEventBus<BusType>());

  // Trigger Elemental Invasion with 9 kills + carve a v3.5.0 meteor crater
  const startedState = worldEvents.startV350ElementalInvasion();
  assert.equal(startedState.activeEvent, 'elemental_invasion');
  for (let i = 0; i < 9; i += 1) {
    worldEvents.recordV350InvasionKill();
  }

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;
  const impactX = selectSafeMeteorImpactX({
    worldWidth: generated.world.width,
    spawnX: sx,
    npcPositions: [],
    protectedStationPositions: [],
    existingMeteorSites: [],
    world: generated.world,
    rng: () => 0.44,
  });
  assert.ok(impactX !== null);
  const surfaceY = findSurfaceSolidYForMeteor(generated.world, impactX);
  assert.ok(surfaceY !== null);
  const impact = applyMeteorImpactToWorld(generated.world, impactX, surfaceY, 7);
  for (const mod of impact.modifiedTiles) {
    deltaTracker.recordChange(mod.x, mod.y, 'fg', mod.newId);
  }
  worldEvents.registerV350MeteorSite({
    x: impact.centerX,
    y: impact.surfaceY,
    radius: impact.radius,
    day: 3,
  });
  const sampleMeteorOre = impact.modifiedTiles.find((t) => t.newId === BLOCK_ID.METEOR_ORE_BLOCK);
  assert.ok(sampleMeteorOre);

  const saved = await manager.saveGame({
    slotId: 'world_v350_events',
    worldName: 'Göktaşı Test Dünyası',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    worldEvents: worldEvents.serializeSaveData(),
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.worldEvents?.worldEventState?.activeEvent, 'elemental_invasion');
  assert.equal(saved.data.worldEvents?.worldEventState?.invasionKills, 9);
  assert.equal(saved.data.worldEvents?.worldEventState?.meteorSites.length, 1);

  const loaded = await manager.loadGame('world_v350_events');
  assert.ok(loaded);

  const restoredWorld = manager.restoreWorldFromSave(loaded.data);
  assert.equal(
    restoredWorld.world.getFg(sampleMeteorOre.x, sampleMeteorOre.y),
    BLOCK_ID.METEOR_ORE_BLOCK
  );

  const restoredEvents = new WorldEventSystem(new TypedEventBus<BusType>());
  restoredEvents.restoreSaveData(loaded.data.worldEvents);
  const restoredState = restoredEvents.getWorldEventState();
  assert.equal(restoredState.activeEvent, 'elemental_invasion');
  assert.equal(restoredState.invasionKills, 9);
  assert.equal(restoredState.meteorSites.length, 1);
  assert.equal(restoredState.meteorSites[0].x, impact.centerX);
  assert.equal(restoredState.meteorSites[0].y, impact.surfaceY);

  // Legacy v3.4.2 save omitting worldEventState migrates cleanly to neutral defaults
  const legacyV342: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.4.2' },
    worldEvents: {
      activeMajor: null,
      activeMinor: null,
      cooldownRemainingSec: {},
      travelingMerchant: {
        active: false,
        visitIndex: 0,
        tileX: null,
        tileY: null,
        offers: [],
        remainingByItemId: {},
      },
      visitCounter: 0,
      totalMeteorImpacts: 0,
    },
  };
  await storage.saveRecord('world_legacy_v342', legacyV342);
  const legacyLoaded = await manager.loadGame('world_legacy_v342');
  assert.ok(legacyLoaded);
  const normalized = normalizeWorldEventState(legacyLoaded.data.worldEvents?.worldEventState);
  assert.equal(normalized.activeEvent, 'none');
  assert.equal(normalized.invasionKills, 0);
  assert.equal(normalized.meteorSites.length, 0);
  assert.equal(normalized.bloodMoonsSurvived, 0);
  assert.equal(normalized.invasionsDefeated, 0);
});

test('v3.6.0 SaveManager: persists turretStates and lossless displayStands (quality/upgrade/enchant/gems/purity) and migrates legacy v3.5.0 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);

  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Place a turret and a mannequin in world delta
  generated.world.setFg(sx + 2, sy, BLOCK_ID.TURRET_STORM);
  deltaTracker.recordChange(sx + 2, sy, 'fg', BLOCK_ID.TURRET_STORM);
  generated.world.setFg(sx + 4, sy, BLOCK_ID.ARMOR_MANNEQUIN);
  deltaTracker.recordChange(sx + 4, sy, 'fg', BLOCK_ID.ARMOR_MANNEQUIN);

  const saved = await manager.saveGame({
    slotId: 'world_v360_base_defense',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 4, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    turretStates: {
      [`${sx + 2},${sy}`]: { enabled: false },
    },
    displayStands: {
      [`${sx + 4},${sy}`]: {
        type: 'mannequin',
        items: [
          {
            itemId: 'meteor_helmet',
            count: 1,
            rarity: 'legendary',
            rolledRarity: 'legendary',
            upgradeLevel: 4,
            enchantId: 'stone_ward',
            socketedGems: ['fire_ruby', 'water_sapphire'],
            purity: 'flawless',
          },
          null,
          null,
        ],
      },
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.turretStates?.[`${sx + 2},${sy}`]?.enabled, false);
  const loaded = await manager.loadGame('world_v360_base_defense');
  assert.ok(loaded);
  assert.equal(loaded.data.turretStates?.[`${sx + 2},${sy}`]?.enabled, false);
  const loadedHelm = loaded.data.displayStands?.[`${sx + 4},${sy}`]?.items[0];
  assert.ok(loadedHelm);
  assert.equal(loadedHelm.itemId, 'meteor_helmet');
  assert.equal(loadedHelm.rolledRarity, 'legendary');
  assert.equal(loadedHelm.upgradeLevel, 4);
  assert.equal(loadedHelm.enchantId, 'stone_ward');
  assert.deepEqual(loadedHelm.socketedGems, ['fire_ruby', 'water_sapphire']);
  assert.equal(loadedHelm.purity, 'flawless');

  // Legacy v3.5.0 save omitting turretStates & displayStands loads with zero crash
  const legacyV350: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.5.0' },
  };
  delete (legacyV350 as { turretStates?: unknown }).turretStates;
  delete (legacyV350 as { displayStands?: unknown }).displayStands;
  await storage.saveRecord('world_legacy_v350', legacyV350);
  const legacyLoaded = await manager.loadGame('world_legacy_v350');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.turretStates, undefined);
  assert.equal(legacyLoaded.data.displayStands, undefined);
});

test('v3.6.2 SaveManager: persists offhand light stack & lastDeathPos and migrates legacy v3.6.1 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);

  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  inventory.setMainSlot(0, { itemId: 'torch', count: 24, rarity: 'common', upgradeLevel: 0 });
  assert.equal(inventory.equipItem({ container: 'main', index: 0 }), true);

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v362_qol',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    lastDeathPos: { x: sx + 45, y: sy + 62, day: 2 },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.inventory.equipment.offhand?.itemId, 'torch');
  assert.equal(saved.data.inventory.equipment.offhand?.count, 24);
  assert.deepEqual(saved.data.lastDeathPos, { x: sx + 45, y: sy + 62, day: 2 });

  const loaded = await manager.loadGame('world_v362_qol');
  assert.ok(loaded);
  assert.equal(loaded.data.inventory.equipment.offhand?.itemId, 'torch');
  assert.equal(loaded.data.inventory.equipment.offhand?.count, 24);
  assert.deepEqual(loaded.data.lastDeathPos, { x: sx + 45, y: sy + 62, day: 2 });

  // Legacy v3.6.1 save without offhand or lastDeathPos migrates with null defaults
  const legacyV361: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.6.1' },
    inventory: {
      ...saved.data.inventory,
      equipment: {
        ...saved.data.inventory.equipment,
      },
    },
  };
  delete (legacyV361.inventory.equipment as { offhand?: unknown }).offhand;
  delete (legacyV361 as { lastDeathPos?: unknown }).lastDeathPos;

  await storage.saveRecord('world_legacy_v361', legacyV361);
  const legacyLoaded = await manager.loadGame('world_legacy_v361');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.inventory.equipment.offhand, null);
  assert.equal(legacyLoaded.data.lastDeathPos, null);
});

test('v3.6.3 SaveManager: persists dungeonVersion = 4 distributed dungeons and preserves legacy dungeonVersion = 3 saves', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);

  const generated = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();
  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  const saved = await manager.saveGame({
    slotId: 'world_v363_dungeon_v4',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 480, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    dungeonVersion: 4,
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.dungeonVersion, 4);

  const restoredV4 = manager.restoreWorldFromSave(saved.data);
  assert.equal(restoredV4.dungeonVersion, 4);
  assert.equal(restoredV4.dungeonStructures.length, 5);
  assert.ok(restoredV4.dungeonStructures.every((s) => s.dungeonVersion === 4 && (s.roomEnemies?.length ?? 0) >= 6));

  // Legacy v3.6.2 save with dungeonVersion = 3 restores as v3 cleanly without altering old layout
  const legacyV362: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.6.2', dungeonVersion: 3 },
  };
  await storage.saveRecord('world_legacy_v362', legacyV362);
  const legacyLoaded = await manager.loadGame('world_legacy_v362');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.metadata.dungeonVersion, 3);
  const restoredV3 = manager.restoreWorldFromSave(legacyLoaded.data);
  assert.equal(restoredV3.dungeonVersion, 3);
  assert.ok(restoredV3.dungeonStructures.every((s) => s.dungeonVersion === 3 && s.roomEnemies === undefined));
});

test('v3.7.0 SaveManager: preserves chest ore/ingot purity across Save/Load and cleans legacy leaked rarity on blocks/stations/potions', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(370370, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Create chest with Pure & Flawless ores
  const chestKey = makeChestKey(sx + 2, sy);
  chests.createChest(sx + 2, sy);
  chests.setSlot(chestKey, 0, {
    itemId: 'iron_ore',
    count: 14,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'pure',
  });
  chests.setSlot(chestKey, 1, {
    itemId: 'fire_ruby',
    count: 2,
    rarity: 'rare',
    upgradeLevel: 0,
    purity: 'flawless',
  });

  // Save normally and verify chest purity survives round-trip
  const saved = await manager.saveGame({
    slotId: 'world_v370_purity',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 500, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v370_purity');
  assert.ok(loaded);
  const restoredChests = new ChestSystem();
  restoredChests.restoreAll(loaded.data.chests);
  assert.equal(restoredChests.getSlot(chestKey, 0)?.purity, 'pure');
  assert.equal(restoredChests.getSlot(chestKey, 0)?.count, 14);
  assert.equal(restoredChests.getSlot(chestKey, 1)?.purity, 'flawless');
  assert.equal(restoredChests.getSlot(chestKey, 1)?.count, 2);

  // Legacy pre-v3.7.0 save containing leaked rolledRarity / arbitrary rarity on anvil, lava_rock, health_potion
  const legacyDirty: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.6.3' },
    inventory: {
      ...saved.data.inventory,
      hotbar: [
        { itemId: 'anvil', count: 1, rarity: 'rare', rolledRarity: 'rare', upgradeLevel: 0 },
        { itemId: 'health_potion', count: 5, rarity: 'rare', rolledRarity: 'rare', upgradeLevel: 0 },
        { itemId: 'lava_rock', count: 18, rarity: 'epic', rolledRarity: 'epic', upgradeLevel: 0 },
        { itemId: 'iron_sword', count: 1, rarity: 'epic', rolledRarity: 'epic', upgradeLevel: 0 },
        ...saved.data.inventory.hotbar.slice(4),
      ],
    },
  };
  await storage.saveRecord('world_legacy_v363_dirty_quality', legacyDirty);
  const migrated = await manager.loadGame('world_legacy_v363_dirty_quality');
  assert.ok(migrated);

  // Non-dynamic items are cleanly normalized without deleting items
  assert.equal(migrated.data.inventory.hotbar[0]?.itemId, 'anvil');
  assert.equal(migrated.data.inventory.hotbar[0]?.rolledRarity, undefined);
  assert.equal(migrated.data.inventory.hotbar[1]?.itemId, 'health_potion');
  assert.equal(migrated.data.inventory.hotbar[1]?.count, 5);
  assert.equal(migrated.data.inventory.hotbar[1]?.rarity, 'common');
  assert.equal(migrated.data.inventory.hotbar[1]?.rolledRarity, undefined);
  assert.equal(migrated.data.inventory.hotbar[2]?.itemId, 'lava_rock');
  assert.equal(migrated.data.inventory.hotbar[2]?.count, 18);
  assert.equal(migrated.data.inventory.hotbar[2]?.rolledRarity, undefined);

  // Dynamic equipment (iron_sword) KEEPS its rolledRarity & rarity intact!
  assert.equal(migrated.data.inventory.hotbar[3]?.itemId, 'iron_sword');
  assert.equal(migrated.data.inventory.hotbar[3]?.rarity, 'epic');
  assert.equal(migrated.data.inventory.hotbar[3]?.rolledRarity, 'epic');
});

test('v3.7.1 SaveManager: persists 60-slot backpack, Ore/Herb Pouches with purity, linkedChestPos, JSON backup, and legacy v3.7.0 migration', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generated = generateWorld(371371, 'small');
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const sx = generated.result.spawnTile.x;
  const sy = generated.result.spawnTile.y;

  // Equip Large Backpack (60 slots), Ore Pouch, Herb Pouch
  inventory.setMainSlot(0, { itemId: 'backpack_large', count: 1, rarity: 'epic', upgradeLevel: 0 });
  inventory.setMainSlot(1, { itemId: 'bag_ore_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inventory.setMainSlot(2, { itemId: 'bag_herb_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  assert.equal(inventory.equipItem({ container: 'main', index: 0 }, 'backpack'), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 1 }, 'oreBag'), true);
  assert.equal(inventory.equipItem({ container: 'main', index: 2 }, 'herbBag'), true);
  assert.equal(inventory.getMainCapacity(), 60);

  // Place item in expanded slot 58, Pure/Flawless ores in Ore Pouch, herbs in Herb Pouch, and bind Linked Chest
  inventory.setMainSlot(58, { itemId: 'sunfire_blade', count: 1, rarity: 'epic', rolledRarity: 'epic', upgradeLevel: 2 });
  inventory.addItem('iron_ore', 9, 'common', 0, true, undefined, undefined, 'pure');
  inventory.addItem('gold_ore', 4, 'uncommon', 0, true, undefined, undefined, 'flawless');
  inventory.addItem('healing_herb', 11, 'common');
  inventory.setOreBagAutoPickup(true);
  inventory.setHerbBagAutoPickup(false);
  inventory.setLinkedChestPos({ x: sx + 3, y: sy });

  const saved = await manager.saveGame({
    slotId: 'world_v371_bags',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.inventory.main.length, 60);
  assert.equal(saved.data.inventory.equipment.backpack?.itemId, 'backpack_large');
  assert.deepEqual(saved.data.inventory.linkedChestPos, { x: sx + 3, y: sy });

  // Verify JSON backup export/import accepts 60-slot backpack save cleanly
  const exported = manager.exportBackupJson({
    slotId: 'world_v371_bags',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: sx * 16, y: sy * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  const parsed = manager.parseBackupJson(exported.json);
  assert.equal(parsed.ok, true, parsed.ok ? '' : `Backup parse failed: ${parsed.error}`);

  // Round-trip restore into a fresh InventorySystem
  const loaded = await manager.loadGame('world_v371_bags');
  assert.ok(loaded);
  const restoredInv = new InventorySystem(false);
  restoredInv.restoreState(loaded.data.inventory);
  assert.equal(restoredInv.getMainCapacity(), 60);
  assert.equal(restoredInv.getMainSlot(58)?.itemId, 'sunfire_blade');
  assert.equal(restoredInv.getMainSlot(58)?.upgradeLevel, 2);
  assert.equal(restoredInv.getEquipmentSlot('backpack')?.itemId, 'backpack_large');
  assert.equal(restoredInv.getEquipmentSlot('oreBag')?.itemId, 'bag_ore_pouch');
  assert.equal(restoredInv.getEquipmentSlot('herbBag')?.itemId, 'bag_herb_pouch');
  assert.equal(restoredInv.getOreBagAutoPickup(), true);
  assert.equal(restoredInv.getHerbBagAutoPickup(), false);
  assert.deepEqual(restoredInv.getLinkedChestPos(), { x: sx + 3, y: sy });
  const restoredSnap = restoredInv.getFullSnapshot(null);
  assert.equal(restoredSnap.oreBagSlots?.[0]?.itemId, 'iron_ore');
  assert.equal(restoredSnap.oreBagSlots?.[0]?.purity, 'pure');
  assert.equal(restoredSnap.oreBagSlots?.[1]?.itemId, 'gold_ore');
  assert.equal(restoredSnap.oreBagSlots?.[1]?.purity, 'flawless');
  assert.equal(restoredSnap.herbBagSlots?.[0]?.itemId, 'healing_herb');

  // Legacy v3.7.0 save (30 main slots, no backpack/oreBag/herbBag/pouches/linkedChestPos) migrates cleanly
  const legacyV370: SaveData = {
    ...saved.data,
    metadata: { ...saved.data.metadata, gameVersion: '3.7.0' },
    inventory: {
      hotbar: saved.data.inventory.hotbar,
      main: saved.data.inventory.main.slice(0, 30),
      ammoSlots: saved.data.inventory.ammoSlots,
      selectedIndex: 0,
      equipment: {
        helmet: null,
        chest: null,
        legs: null,
        ring1: null,
        ring2: null,
        necklace: null,
        trinket: null,
        pet: null,
        mount: null,
        offhand: null,
      },
    },
  };
  await storage.saveRecord('world_legacy_v370', legacyV370);
  const legacyLoaded = await manager.loadGame('world_legacy_v370');
  assert.ok(legacyLoaded);
  assert.equal(legacyLoaded.data.inventory.main.length, 30);
  assert.equal(legacyLoaded.data.inventory.equipment.backpack, null);
  assert.equal(legacyLoaded.data.inventory.equipment.oreBag, null);
  assert.equal(legacyLoaded.data.inventory.equipment.herbBag, null);
  assert.equal(legacyLoaded.data.inventory.oreBagSlots?.length, 18);
  assert.equal(legacyLoaded.data.inventory.herbBagSlots?.length, 18);
  assert.equal(legacyLoaded.data.inventory.oreBagAutoPickup, true);
  assert.equal(legacyLoaded.data.inventory.herbBagAutoPickup, true);
  assert.equal(legacyLoaded.data.inventory.linkedChestPos, null);
});

test('v3.7.2 SaveManager: persists worldGenVersion 6 and preserves legacy v5 world restoration', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedV6 = generateWorld(372372, 'small', 6);
  const generatedV5 = generateWorld(372372, 'small', 5);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const savedV6 = await manager.saveGame({
    slotId: 'world_v372_geology',
    world: generatedV6.world,
    worldResult: generatedV6.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generatedV6.result.spawnTile.x * 16, y: generatedV6.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(savedV6.data.metadata.gameVersion, '4.6.2');
  assert.equal(savedV6.data.metadata.worldGenVersion, 6);

  const restoredV6 = manager.restoreWorldFromSave(savedV6.data);
  const restoredV6Again = manager.restoreWorldFromSave(savedV6.data);
  assert.equal(restoredV6.result.metadata.worldGenVersion, 6);
  assert.equal(restoredV6.result.checksum, restoredV6Again.result.checksum);

  const savedV5 = await manager.saveGame({
    slotId: 'world_legacy_v5_check',
    world: generatedV5.world,
    worldResult: generatedV5.result,
    deltaTracker,
    gameTime: { day: 1, minuteOfDay: 540, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generatedV5.result.spawnTile.x * 16, y: generatedV5.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
  });
  assert.equal(savedV5.data.metadata.worldGenVersion, 5);
  const restoredV5 = manager.restoreWorldFromSave(savedV5.data);
  const restoredV5Again = manager.restoreWorldFromSave(savedV5.data);
  assert.equal(restoredV5.result.metadata.worldGenVersion, 5);
  assert.equal(restoredV5.result.checksum, restoredV5Again.result.checksum);
  assert.notEqual(restoredV6.result.checksum, restoredV5.result.checksum);
});

test('v3.8.0 BackupManager & Migration: safe JSON export/import with collision-free ID renaming and achievements persistence', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const migrator = new MigrationManager();
  const generated = generateWorld(380380, 'small', 6);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const filename = buildSaveExportFilename('Kadim Orman Dünyası!', '3.8.0');
  assert.ok(filename.startsWith('elemental-sandbox-'));
  assert.ok(filename.endsWith('-v3.8.0.json'));
  assert.equal(filename.includes(' '), false);

  const saved = await manager.saveGame({
    slotId: 'world_v380_export',
    worldName: 'Uzman Test',
    difficulty: 'expert',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker,
    gameTime: { day: 2, minuteOfDay: 600, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generated.result.spawnTile.x * 16, y: generated.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    achievements: {
      unlockedIds: ['first_step'],
      unlockedAt: { first_step: 1766102400000 },
      stats: {
        totalKills: 3,
        veinMinerMaxBurst: 5,
        bloodMoonsSurvived: 0,
        invasionsRepelled: 0,
        turretsPlaced: 0,
        meteorOreCollected: 0,
        craftedLegendaryCount: 0,
        expertBossDefeatedCount: 0,
        expertBalanceLordDefeated: false,
        dimensionalLinkCreated: false,
      },
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.difficulty, 'expert');
  assert.deepEqual(saved.data.achievements?.unlockedIds, ['first_step']);
  assert.equal(saved.data.achievements?.unlockedAt.first_step, 1766102400000);
  assert.equal(saved.data.achievements?.stats?.totalKills, 3);

  const jsonText = JSON.stringify(saved.data);

  // Round-trip without collision preserves assignedId and achievements
  const cleanImport = validateAndPrepareImportedSave(jsonText, ['other_world'], migrator);
  assert.equal(cleanImport.ok, true);
  if (cleanImport.ok) {
    assert.equal(cleanImport.idRenamed, false);
    assert.equal(cleanImport.assignedId, 'world_v380_export');
    assert.equal(cleanImport.data.metadata.difficulty, 'expert');
    assert.equal(cleanImport.data.achievements?.unlockedAt.first_step, 1766102400000);
    assert.equal(cleanImport.data.achievements?.stats?.veinMinerMaxBurst, 5);
  }

  // Collision-safe import renames assignedId and never overwrites existing world
  const collidingImport = validateAndPrepareImportedSave(jsonText, ['world_v380_export'], migrator);
  assert.equal(collidingImport.ok, true);
  if (collidingImport.ok) {
    assert.equal(collidingImport.idRenamed, true);
    assert.notEqual(collidingImport.assignedId, 'world_v380_export');
    assert.ok(collidingImport.assignedId.startsWith('imported_'));
    assert.equal(collidingImport.data.id, collidingImport.assignedId);
    assert.equal(collidingImport.data.metadata.difficulty, 'expert');
  }

  // Corrupt JSON rejected with Turkish error message
  const badJson = validateAndPrepareImportedSave('{ bozuk json', [], migrator);
  assert.equal(badJson.ok, false);
  if (!badJson.ok) {
    assert.ok(badJson.error.length > 5);
  }

  const emptyJson = validateAndPrepareImportedSave('   ', [], migrator);
  assert.equal(emptyJson.ok, false);

  // Legacy save without achievements migrates safely
  const legacyObj: Record<string, unknown> = { ...(saved.data as unknown as Record<string, unknown>) };
  delete legacyObj.achievements;
  const legacyImport = validateAndPrepareImportedSave(JSON.stringify(legacyObj), [], migrator);
  assert.equal(legacyImport.ok, true);
  if (legacyImport.ok) {
    assert.equal(legacyImport.data.achievements, undefined);
  }
});

test('v3.9.0 SaveManager persists WorldGen v7, weatherState, and activeFoodBuffs while restoring legacy v6 saves cleanly', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const manager = new SaveManager(storage);
  const generatedV7 = generateWorld(390390, 'small', 7);
  const deltaTracker = new WorldDeltaTracker();
  const inventory = new InventorySystem(false);
  const chests = new ChestSystem();

  const saved = await manager.saveGame({
    slotId: 'world_v390_sky',
    worldName: 'Gökyüzü Adaları',
    world: generatedV7.world,
    worldResult: generatedV7.result,
    deltaTracker,
    gameTime: { day: 3, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: generatedV7.result.spawnTile.x * 16, y: generatedV7.result.spawnTile.y * 16, facing: 'right' },
    inventory: inventory.serializeState(),
    chests: chests.serializeAll(),
    weather: { currentWeather: 'storm', remainingGameMinutes: 210 },
    weatherState: { type: 'storm', remainingSec: 210, intensity: 1 },
    activeFoodBuffs: [
      {
        itemId: 'meal_sky_feast',
        name: 'Gökyüzü Ziyafeti',
        remainingMs: 250_000,
        durationMs: 300_000,
        allDamageBonus: 0.1,
        defenseBonus: 6,
        moveSpeedBonus: 0.1,
        hpRegenPerSec: 2,
      },
    ],
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 7);
  assert.equal(saved.data.weatherState?.type, 'storm');
  assert.equal(saved.data.activeFoodBuffs?.length, 1);
  assert.equal(saved.data.activeFoodBuffs?.[0].itemId, 'meal_sky_feast');

  const loaded = await manager.loadGame('world_v390_sky');
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.worldGenVersion, 7);
  assert.equal(loaded.data.weatherState?.type, 'storm');
  assert.equal(loaded.data.activeFoodBuffs?.[0].allDamageBonus, 0.1);

  const restoredV7 = manager.restoreWorldFromSave(loaded.data);
  const restoredV7Again = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredV7.result.metadata.worldGenVersion, 7);
  assert.equal(restoredV7.result.checksum, restoredV7Again.result.checksum);
  assert.ok((restoredV7.result.skyChests?.length ?? 0) >= 1);
});

test('v4.0.0 Final release preserves backward compatibility for legacy v0.3.3 and v3.9.0 saves and JSON exports with zero data loss', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const migrator = new MigrationManager();
  const manager = new SaveManager(storage, migrator);

  // 1. Legacy v0.3.3 schema v0 save migrates cleanly into v4.0.0 runtime
  const legacyV033Raw = {
    id: 'legacy_v033_world',
    saveSchemaVersion: 0,
    worldSeed: 1337,
    worldSize: 'small',
    worldName: 'Eski Dünya v0.3.3',
    metadata: {
      saveSchemaVersion: 0,
      worldSeed: 1337,
      worldSize: 'small',
      gameVersion: '0.3.3',
      savedAtIso: '2025-01-15T12:00:00.000Z',
    },
    player: { x: 1600, y: 800, facing: 'right', level: 5 },
    hotbar: [{ itemId: 'wooden_pickaxe', count: 1, rarity: 'common', upgradeLevel: 0 }],
    worldDelta: [],
    chests: [],
  };

  const importedLegacy = validateAndPrepareImportedSave(
    JSON.stringify(legacyV033Raw),
    [],
    migrator
  );
  assert.equal(importedLegacy.ok, true);
  if (!importedLegacy.ok) {
    return;
  }
  await storage.saveRecord(importedLegacy.assignedId, importedLegacy.data);
  const loadedLegacy = await manager.loadGame(importedLegacy.assignedId);
  assert.ok(loadedLegacy);
  assert.equal(loadedLegacy.data.metadata.worldName, 'Eski Dünya v0.3.3');
  assert.equal(loadedLegacy.data.inventory.hotbar[0]?.itemId, 'wooden_pickaxe');

  // 2. v3.9.0 save with WorldGen v7, weatherState & activeFoodBuffs exports/imports cleanly in v4.0.0
  const generatedV7 = generateWorld(400400, 'small', 7);
  const deltaV7 = new WorldDeltaTracker();
  const inv = new InventorySystem(false);
  inv.addItem('starfury_blade', 1, 'epic');
  inv.addItem('sky_fishing_rod', 1, 'rare');
  inv.addItem('meal_sky_feast', 3, 'common');

  const savedV4 = await manager.saveGame({
    slotId: 'world_v400_final',
    worldName: 'Final Dünya v4',
    world: generatedV7.world,
    worldResult: generatedV7.result,
    deltaTracker: deltaV7,
    gameTime: { day: 12, minuteOfDay: 780, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: { x: 1600, y: 800, facing: 'right', level: 18 },
    inventory: inv.serializeState(),
    chests: [],
    weatherState: { type: 'rain', remainingSec: 180, intensity: 0.7 },
    activeFoodBuffs: [
      {
        itemId: 'meal_sky_feast',
        name: 'Gökyüzü Ziyafeti',
        remainingMs: 240_000,
        durationMs: 300_000,
        allDamageBonus: 0.1,
        defenseBonus: 6,
        moveSpeedBonus: 0.1,
        hpRegenPerSec: 2,
      },
    ],
  });

  assert.equal(savedV4.data.metadata.gameVersion, '4.6.2');
  assert.equal(savedV4.data.metadata.worldGenVersion, 7);

  // Simulate a v3.9.0 JSON backup file imported into v4.0.0 (collision-free rename)
  const v390BackupPayload = {
    ...savedV4.data,
    metadata: {
      ...savedV4.data.metadata,
      gameVersion: '3.9.0',
    },
  };
  const importedV390 = validateAndPrepareImportedSave(
    JSON.stringify(v390BackupPayload),
    ['world_v400_final'],
    migrator
  );
  assert.equal(importedV390.ok, true);
  if (!importedV390.ok) {
    return;
  }
  assert.equal(importedV390.idRenamed, true);
  assert.notEqual(importedV390.assignedId, 'world_v400_final');
  await storage.saveRecord(importedV390.assignedId, importedV390.data);
  const loadedV390 = await manager.loadGame(importedV390.assignedId);
  assert.ok(loadedV390);
  assert.equal(loadedV390.data.metadata.worldGenVersion, 7);
  assert.equal(loadedV390.data.weatherState?.type, 'rain');
  assert.equal(loadedV390.data.activeFoodBuffs?.[0]?.itemId, 'meal_sky_feast');
});

test('v4.0.1 MigrationManager seamlessly remaps legacy basic_fishing_rod & advanced_fishing_rod across inventory, chests, and collection', () => {
  const migrator = new MigrationManager();
  const legacySave = {
    saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    metadata: {
      id: 'legacy_rods_v400',
      worldName: 'Eski Olta Dünyası',
      seed: 401001,
      worldSize: 'small',
      worldGenVersion: 7,
      savedAt: Date.now(),
      gameVersion: '4.0.0',
    },
    world: { width: 10, height: 10, deltas: [] },
    gameTime: { day: 1, minuteOfDay: 480, timePaused: false },
    player: { x: 160, y: 160, facing: 'right' },
    inventory: {
      selectedHotbarIndex: 0,
      hotbar: [{ itemId: 'basic_fishing_rod', count: 1, rarity: 'common', upgradeLevel: 0 }],
      main: [{ itemId: 'advanced_fishing_rod', count: 1, rarity: 'rare', upgradeLevel: 0 }],
      equipment: { helmet: null, chest: null, legs: null, weapon: null, offhand: null, accessory1: null, accessory2: null },
    },
    chests: [
      {
        tileX: 5,
        tileY: 5,
        slots: [
          { itemId: 'basic_fishing_rod', count: 1, rarity: 'common', upgradeLevel: 0 },
          { itemId: 'advanced_fishing_rod', count: 1, rarity: 'rare', upgradeLevel: 0 },
        ],
      },
    ],
    collection: {
      discoveredEntryIds: [],
      discoveredItemIds: ['basic_fishing_rod', 'advanced_fishing_rod'],
      enemyKillCounts: {},
      pedestals: [],
    },
  };

  const migrated = migrator.migrate(legacySave).data;
  assert.equal(migrated.inventory.hotbar[0]?.itemId, 'wooden_fishing_rod');
  assert.equal(migrated.inventory.main[0]?.itemId, 'iron_fishing_rod');
  assert.equal(migrated.chests[0]?.slots[0]?.itemId, 'wooden_fishing_rod');
  assert.equal(migrated.chests[0]?.slots[1]?.itemId, 'iron_fishing_rod');
  assert.ok(migrated.collection?.discoveredItemIds?.includes('wooden_fishing_rod'));
  assert.ok(migrated.collection?.discoveredItemIds?.includes('iron_fishing_rod'));
  assert.ok(!migrated.collection?.discoveredItemIds?.includes('basic_fishing_rod'));
  assert.ok(!migrated.collection?.discoveredItemIds?.includes('advanced_fishing_rod'));
});

test('v4.2.0 SaveManager persists WorldGen v8, outerRealmsUnlocked, worldPlayableBounds and migrates legacy v4.1.0 saves as unlocked', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const migrator = new MigrationManager();
  const manager = new SaveManager(storage, migrator);

  // 1. Fresh WorldGen v8 world saves locked inner bounds, then persists unlocked state after Boss #5
  const generatedV8 = generateWorld(420420, 'small', 8);
  const deltaV8 = new WorldDeltaTracker();
  const inv = new InventorySystem(false);
  inv.addItem('void_bar', 12, 'rare');
  inv.addItem('solarium_bar', 12, 'rare');
  inv.addItem('pickaxe_void', 1, 'epic');

  const savedLocked = await manager.saveGame({
    slotId: 'world_v420_outer',
    worldName: 'Dış Diyarlar v8',
    world: generatedV8.world,
    worldResult: generatedV8.result,
    deltaTracker: deltaV8,
    gameTime: { day: 5, minuteOfDay: 640, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generatedV8.result.spawnTile.x * 16,
      y: generatedV8.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inv.serializeState(),
    chests: [],
    outerRealmsUnlocked: false,
    worldPlayableBounds: generatedV8.result.worldPlayableBounds,
  });

  assert.equal(savedLocked.data.metadata.gameVersion, '4.6.2');
  assert.equal(savedLocked.data.metadata.worldGenVersion, 8);
  assert.equal(savedLocked.data.outerRealmsUnlocked, false);
  assert.deepEqual(savedLocked.data.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });

  const loadedLocked = await manager.loadGame('world_v420_outer');
  assert.ok(loadedLocked);
  assert.equal(loadedLocked.data.metadata.worldGenVersion, 8);
  assert.equal(loadedLocked.data.outerRealmsUnlocked, false);
  assert.deepEqual(loadedLocked.data.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });

  const restoredV8 = manager.restoreWorldFromSave(loadedLocked.data);
  assert.equal(restoredV8.world.width, 1600);
  assert.equal(restoredV8.result.metadata.worldGenVersion, 8);
  assert.deepEqual(restoredV8.result.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });

  // Persist unlocked state after defeating Toprak Muhafızı
  const savedUnlocked = await manager.saveGame({
    slotId: 'world_v420_outer',
    worldName: 'Dış Diyarlar v8',
    world: generatedV8.world,
    worldResult: generatedV8.result,
    deltaTracker: deltaV8,
    gameTime: { day: 6, minuteOfDay: 700, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: 200 * 16,
      y: generatedV8.result.spawnTile.y * 16,
      facing: 'left',
    },
    inventory: inv.serializeState(),
    chests: [],
    outerRealmsUnlocked: true,
    worldPlayableBounds: generatedV8.result.worldPlayableBounds,
  });
  assert.equal(savedUnlocked.data.outerRealmsUnlocked, true);
  const loadedUnlocked = await manager.loadGame('world_v420_outer');
  assert.equal(loadedUnlocked?.data.outerRealmsUnlocked, true);

  // 2. Legacy v4.1.0 (worldGenVersion = 7) save migrates with outerRealmsUnlocked = true & full-width bounds
  const legacyV410 = {
    saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    metadata: {
      id: 'legacy_v410_world',
      worldName: 'Eski v4.1.0 Dünya',
      seed: 410100,
      worldSize: 'small',
      worldGenVersion: 7,
      savedAt: Date.now(),
      gameVersion: '4.1.0',
    },
    world: { width: 800, height: 300, deltas: [] },
    gameTime: { day: 3, minuteOfDay: 500, timePaused: false },
    player: { x: 6400, y: 1200, facing: 'right' },
    inventory: inv.serializeState(),
    chests: [],
  };
  const migratedV410 = migrator.migrate(legacyV410).data;
  assert.equal(migratedV410.metadata.worldGenVersion, 7);
  assert.equal(migratedV410.outerRealmsUnlocked, true);
  assert.deepEqual(migratedV410.worldPlayableBounds, { innerMinX: 0, innerMaxX: 800 });
});

test('v4.3.0 SaveManager persists WorldGen v9, Deep Abyss gear/ores, and enter_deep_abyss / slay_abyss_sovereign achievements', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const migrator = new MigrationManager();
  const manager = new SaveManager(storage, migrator);

  const generatedV9 = generateWorld(430430, 'small', 9);
  const deltaV9 = new WorldDeltaTracker();
  const inv = new InventorySystem(false);
  inv.addItem('shadow_bar', 8, 'rare');
  inv.addItem('abyss_core_bar', 6, 'epic');
  inv.addItem('greatsword_abyss_rend', 1, 'legendary');
  inv.addItem('acc_expert_abyss_heart', 1, 'legendary');

  const saved = await manager.saveGame({
    slotId: 'world_v430_abyss',
    worldName: 'Kara Uçurum v9',
    world: generatedV9.world,
    worldResult: generatedV9.result,
    deltaTracker: deltaV9,
    gameTime: { day: 12, minuteOfDay: 840, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generatedV9.result.spawnTile.x * 16,
      y: generatedV9.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inv.serializeState(),
    chests: [],
    outerRealmsUnlocked: true,
    worldPlayableBounds: generatedV9.result.worldPlayableBounds,
    achievements: {
      unlockedIds: ['enter_deep_abyss', 'slay_abyss_sovereign'],
      unlockedAt: { enter_deep_abyss: 1767000000000, slay_abyss_sovereign: 1767000010000 },
      stats: {
        totalKills: 90,
        veinMinerMaxBurst: 10,
        turretsPlaced: 2,
        bloodMoonsSurvived: 1,
        invasionsRepelled: 1,
        meteorOreCollected: 12,
        expertBossDefeatedCount: 2,
        expertBalanceLordDefeated: true,
        craftedLegendaryCount: 1,
        dimensionalLinkCreated: true,
        enteredDeepAbyss: true,
      },
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 9);
  assert.deepEqual(saved.data.achievements?.unlockedIds, [
    'enter_deep_abyss',
    'slay_abyss_sovereign',
  ]);
  assert.equal(saved.data.achievements?.stats?.enteredDeepAbyss, true);

  const loaded = await manager.loadGame('world_v430_abyss');
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.worldGenVersion, 9);
  const restoredV9A = manager.restoreWorldFromSave(loaded.data);
  const restoredV9B = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredV9A.world.width, 1600);
  assert.equal(restoredV9A.result.metadata.worldGenVersion, 9);
  assert.deepEqual(restoredV9A.result.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });
  assert.equal(restoredV9A.result.checksum, restoredV9B.result.checksum);
});

test('v4.4.0 SaveManager persists WorldGen v10, DungeonGenerator v5 (6 Biome Dungeons), dungeonProgress, relics, and dungeon achievements', async () => {
  const storage = new InMemorySaveStorageAdapter();
  const migrator = new MigrationManager();
  const manager = new SaveManager(storage, migrator);

  const generatedV10 = generateWorld(440440, 'small', 10);
  const deltaV10 = new WorldDeltaTracker();
  const inv = new InventorySystem(false);
  inv.addItem('key_frost_dungeon', 1, 'rare');
  inv.addItem('whip_briar_vine', 1, 'rare');
  inv.addItem('acc_frost_mirror', 1, 'rare');
  inv.addItem('bow_astral_weaver', 1, 'legendary');

  const saved = await manager.saveGame({
    slotId: 'world_v440_dungeons',
    worldName: 'Biyom Zindanları v10',
    world: generatedV10.world,
    worldResult: generatedV10.result,
    deltaTracker: deltaV10,
    gameTime: { day: 15, minuteOfDay: 900, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generatedV10.result.spawnTile.x * 16,
      y: generatedV10.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inv.serializeState(),
    chests: [],
    dungeonVersion: 5,
    dungeonProgress: {
      unlockedDungeonIds: ['dungeon_forest_vault', 'dungeon_frost_citadel'],
      clearedMiniBossIds: ['miniboss_root_golem', 'miniboss_frost_knight'],
      discoveredDungeonIds: ['dungeon_forest_vault', 'dungeon_frost_citadel'],
      openedChestKeys: ['120,180'],
    },
    outerRealmsUnlocked: true,
    worldPlayableBounds: generatedV10.result.worldPlayableBounds,
    achievements: {
      unlockedIds: ['unlock_biome_dungeon'],
      unlockedAt: { unlock_biome_dungeon: 1768000000000 },
      stats: {
        totalKills: 120,
        veinMinerMaxBurst: 10,
        turretsPlaced: 2,
        bloodMoonsSurvived: 1,
        invasionsRepelled: 1,
        meteorOreCollected: 12,
        expertBossDefeatedCount: 2,
        expertBalanceLordDefeated: true,
        craftedLegendaryCount: 1,
        dimensionalLinkCreated: true,
        enteredDeepAbyss: true,
      },
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');
  assert.equal(saved.data.metadata.worldGenVersion, 10);
  assert.equal(saved.data.metadata.dungeonVersion, 5);
  assert.deepEqual(saved.data.dungeonProgress?.unlockedDungeonIds, [
    'dungeon_forest_vault',
    'dungeon_frost_citadel',
  ]);
  assert.deepEqual(saved.data.dungeonProgress?.clearedMiniBossIds, [
    'miniboss_root_golem',
    'miniboss_frost_knight',
  ]);
  assert.deepEqual(saved.data.dungeonProgress?.openedChestKeys, ['120,180']);

  const loaded = await manager.loadGame('world_v440_dungeons');
  assert.ok(loaded);
  assert.equal(loaded.data.metadata.worldGenVersion, 10);
  assert.equal(loaded.data.metadata.dungeonVersion, 5);
  const restoredA = manager.restoreWorldFromSave(loaded.data);
  const restoredB = manager.restoreWorldFromSave(loaded.data);
  assert.equal(restoredA.world.width, 1600);
  assert.equal(restoredA.result.metadata.worldGenVersion, 10);
  assert.equal(restoredA.dungeonStructures.length, 0);
  assert.equal(restoredA.biomeDungeons.length, 6);
  assert.deepEqual(restoredA.biomeDungeons, restoredB.biomeDungeons);
});

test('v4.5.0 SaveManager persists biome potion buff fields and new signature drops while remaining backward compatible with v4.4.0 saves', async () => {
  const { createBiomePotionActiveBuff } = await import('../systems/biomeMechanicsLogic');
  const { createDefaultMasteries, normalizeLifeSystemsSaveData } = await import(
    '../systems/lifeSystemsLogic'
  );

  const storage = new InMemorySaveStorageAdapter();
  const migrator = new MigrationManager();
  const manager = new SaveManager(storage, migrator);

  const generated = generateWorld(450450, 'small', 10);
  const delta = new WorldDeltaTracker();
  const inv = new InventorySystem(false);
  inv.addItem('bow_crystal_rail', 1, 'rare');
  inv.addItem('spear_phalanx_bastion', 1, 'epic');
  inv.addItem('potion_abyss_sight', 3, 'epic');
  inv.addItem('potion_astral_feather', 2, 'epic');

  const activeBuffsBatchA = [
    createBiomePotionActiveBuff('potion_frost_warmth'),
    createBiomePotionActiveBuff('potion_tide_swift'),
    createBiomePotionActiveBuff('potion_volcanic_ward'),
    createBiomePotionActiveBuff('potion_abyss_sight'),
  ];

  const saved = await manager.saveGame({
    slotId: 'world_v450_ai_biomes',
    worldName: 'Biyom Kimyası v4.5.0',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker: delta,
    gameTime: { day: 18, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inv.serializeState(),
    chests: [],
    lifeSystems: {
      crops: [],
      animals: [],
      respawnTile: null,
      activeMealBuff: activeBuffsBatchA[0],
      activeFoodBuffs: activeBuffsBatchA,
      masteries: createDefaultMasteries(),
    },
  });

  assert.equal(saved.data.metadata.gameVersion, '4.6.2');

  const loaded = await manager.loadGame('world_v450_ai_biomes');
  assert.ok(loaded);
  const restoredLife = normalizeLifeSystemsSaveData(loaded.data.lifeSystems);
  const buffs = restoredLife.activeFoodBuffs ?? [];
  assert.equal(buffs.length, 4);
  assert.equal(buffs.find((b) => b.itemId === 'potion_frost_warmth')?.frostImmune, true);
  assert.equal(buffs.find((b) => b.itemId === 'potion_tide_swift')?.waterFluidity, true);
  assert.equal(buffs.find((b) => b.itemId === 'potion_tide_swift')?.fishingLuckBonus, 0.15);
  assert.equal(buffs.find((b) => b.itemId === 'potion_volcanic_ward')?.fireLavaResistRatio, 0.4);
  assert.equal(buffs.find((b) => b.itemId === 'potion_abyss_sight')?.abyssSight, true);
  assert.equal(buffs.find((b) => b.itemId === 'potion_abyss_sight')?.caveLightBonusTiles, 6);

  // Batch B: Astral Feather + Solar Fury buff fields
  const activeBuffsBatchB = [
    createBiomePotionActiveBuff('potion_astral_feather'),
    createBiomePotionActiveBuff('potion_solar_fury'),
  ];
  const savedB = await manager.saveGame({
    slotId: 'world_v450_ai_biomes_b',
    worldName: 'Dış Diyar İksirleri v4.5.0',
    world: generated.world,
    worldResult: generated.result,
    deltaTracker: delta,
    gameTime: { day: 19, minuteOfDay: 720, timePaused: false, isNight: false, ambientSkyFactor: 1 },
    player: {
      x: generated.result.spawnTile.x * 16,
      y: generated.result.spawnTile.y * 16,
      facing: 'right',
    },
    inventory: inv.serializeState(),
    chests: [],
    lifeSystems: {
      crops: [],
      animals: [],
      respawnTile: null,
      activeMealBuff: activeBuffsBatchB[0],
      activeFoodBuffs: activeBuffsBatchB,
      masteries: createDefaultMasteries(),
    },
  });
  const loadedB = await manager.loadGame('world_v450_ai_biomes_b');
  assert.ok(loadedB);
  assert.equal(savedB.data.metadata.gameVersion, '4.6.2');
  const buffsB = normalizeLifeSystemsSaveData(loadedB.data.lifeSystems).activeFoodBuffs ?? [];
  assert.equal(buffsB.length, 2);
  assert.equal(buffsB.find((b) => b.itemId === 'potion_astral_feather')?.lowGravity, true);
  assert.equal(buffsB.find((b) => b.itemId === 'potion_solar_fury')?.critChanceBonus, 0.12);

  // Legacy v4.4.0 save loads cleanly without errors
  const legacyV440: SaveData = {
    ...structuredClone(saved.data),
    metadata: { ...saved.data.metadata, gameVersion: '4.4.0' },
  };
  const migrated = migrator.migrate(legacyV440);
  assert.equal(migrated.data.metadata.worldGenVersion, 10);
});







