import assert from 'node:assert/strict';
import test from 'node:test';
import { ChestSystem, makeChestKey } from './ChestSystem';
import { CraftingSystem } from './CraftingSystem';
import { HOTBAR_SIZE, InventorySystem, MAIN_INVENTORY_SIZE } from './InventorySystem';

test('Hybrid unlock: material discovery unlocks matching recipes ONLY and never unlocks boss/exploration/npc recipes', () => {
  const unlockedEvents: string[] = [];
  const crafting = new CraftingSystem({
    onRecipeUnlocked: ({ recipeId }) => unlockedEvents.push(recipeId),
  });

  // Starter recipes are open; material discovery and special recipes start locked
  assert.equal(crafting.isRecipeUnlocked('recipe_planks'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_workbench'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_iron_ingot'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_iron_sword'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_mana_potion'), false);

  // Collecting iron_ore unlocks iron_ingot, anvil, iron_sword, iron_pickaxe, iron armor
  const unlocked = crafting.handleItemCollected('iron_ore');
  assert.ok(unlocked.some((r) => r.id === 'recipe_iron_ingot'));
  assert.ok(unlocked.some((r) => r.id === 'recipe_iron_sword'));
  assert.ok(unlockedEvents.includes('recipe_iron_ingot'));

  // Collecting fire_iron_ore and fire_crystal MUST NOT unlock boss/exploration/npc recipes
  crafting.handleItemCollected('fire_iron_ore');
  crafting.handleItemCollected('fire_crystal');
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_iron_ingot'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_iron_sword'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_mana_potion'), false);

  // Explicit unlockSpecialRecipes unlocks all 3 special recipes
  const specials = crafting.unlockSpecialRecipes();
  assert.equal(specials.length, 3);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_iron_sword'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_mana_potion'), true);
});

test('Multi-stack bulk craft consumes across Main Inventory and Hotbar cleanly', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();
  crafting.handleItemCollected('iron_ore');

  // Split 15 iron_ore across 3 separate stacks (Main + Hotbar)
  inv.setMainSlot(0, { itemId: 'iron_ore', count: 5, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(4, { itemId: 'iron_ore', count: 4, rarity: 'common', upgradeLevel: 0 });
  inv.setHotbarSlot(2, { itemId: 'iron_ore', count: 8, rarity: 'common', upgradeLevel: 0 });

  // Craft 5x iron_ingot (costs 15 iron_ore -> should leave 2 in Hotbar slot 2)
  const result = crafting.craft('recipe_iron_ingot', 5, inv, { furnace: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.outputCount, 5);
  assert.equal(inv.getMainSlot(0), null);
  assert.equal(inv.getMainSlot(4), null);
  assert.equal(inv.getSlot(2)?.count, 2);

  // Verify 5 iron_ingot added to inventory
  const ingotSlot = inv.getSlot(0);
  assert.equal(ingotSlot?.itemId, 'iron_ingot');
  assert.equal(ingotSlot?.count, 5);
});

test('Nearby chest (<= 8 blocks) supplies crafting materials when enabled, ignores > 8 blocks or disabled toggle', () => {
  const inv = new InventorySystem(false);
  const chests = new ChestSystem();
  const crafting = new CraftingSystem();

  // Chest A at distance 6 (inside 8 blocks)
  chests.createChest(22, 16);
  chests.setSlot(makeChestKey(22, 16), 0, {
    itemId: 'wood',
    count: 10,
    rarity: 'common',
    upgradeLevel: 0,
  });

  // Chest B at distance 10 (outside 8 blocks)
  chests.createChest(26, 16);
  chests.setSlot(makeChestKey(26, 16), 0, {
    itemId: 'wood',
    count: 20,
    rarity: 'common',
    upgradeLevel: 0,
  });

  // With useNearbyChests = true, only Chest A's 10 wood is counted (max 5 crafts of planks @ 2 wood each)
  const snapOn = crafting.getSnapshot(inv, {}, chests, 16, 16);
  const planksOn = snapOn.recipes.find((r) => r.recipe.id === 'recipe_planks');
  assert.equal(snapOn.nearbyChestCount, 1);
  assert.equal(planksOn?.status, 'craftable');
  assert.equal(planksOn?.maxCraftable, 5);

  // Toggle OFF -> nearby chest materials are no longer available
  crafting.setUseNearbyChests(false);
  const snapOff = crafting.getSnapshot(inv, {}, chests, 16, 16);
  const planksOff = snapOff.recipes.find((r) => r.recipe.id === 'recipe_planks');
  assert.equal(planksOff?.status, 'learned');
  assert.equal(planksOff?.maxCraftable, 0);

  // Toggle ON and craft 3 batches (6 wood consumed from Chest A, 4 left; Chest B untouched)
  crafting.setUseNearbyChests(true);
  const crafted = crafting.craft('recipe_planks', 3, inv, {}, chests, 16, 16);
  assert.equal(crafted.ok, true);
  assert.equal(crafted.outputCount, 12);
  assert.equal(chests.getSlot(makeChestKey(22, 16), 0)?.count, 4);
  assert.equal(chests.getSlot(makeChestKey(26, 16), 0)?.count, 20);
});

test('Full inventory prevents crafting and NEVER burns materials', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();

  // Fill every single slot in Hotbar (10) and Main Inventory (30)
  for (let i = 0; i < HOTBAR_SIZE; i += 1) {
    inv.setHotbarSlot(i, { itemId: 'dirt', count: 50, rarity: 'common', upgradeLevel: 0 });
  }
  for (let i = 0; i < MAIN_INVENTORY_SIZE; i += 1) {
    inv.setMainSlot(i, { itemId: 'stone', count: 50, rarity: 'common', upgradeLevel: 0 });
  }
  // Put 10 wood in Main slot 0 (consuming 2 wood leaves 8 wood -> slot stays occupied -> no room for planks!)
  inv.setMainSlot(0, { itemId: 'wood', count: 10, rarity: 'common', upgradeLevel: 0 });

  const attempt = crafting.craft('recipe_planks', 1, inv, {});
  assert.equal(attempt.ok, false);
  assert.equal(attempt.reason, 'inventory_full');
  // Materials MUST remain completely intact
  assert.equal(inv.getMainSlot(0)?.itemId, 'wood');
  assert.equal(inv.getMainSlot(0)?.count, 10);
});

test('Favorites and max-3 recipe tracking cap work cleanly', () => {
  const crafting = new CraftingSystem();
  crafting.toggleFavorite('recipe_planks');
  assert.equal(crafting.isFavorite('recipe_planks'), true);

  crafting.toggleTrackRecipe('recipe_planks');
  crafting.toggleTrackRecipe('recipe_torch');
  crafting.toggleTrackRecipe('recipe_wooden_sword');
  crafting.toggleTrackRecipe('recipe_workbench'); // evicts oldest ('recipe_planks')

  const state = crafting.serializeState();
  assert.deepEqual(state.trackedRecipeIds, [
    'recipe_torch',
    'recipe_wooden_sword',
    'recipe_workbench',
  ]);
});

test('v2.6.0 generic wood recipes accept any biome wood with Odun (Herhangi) label and biome wood gear/pickaxe recipes craft cleanly', async () => {
  const { getRecipeById } = await import('../data/RecipeRegistry');
  const { ANY_WOOD_DISPLAY_LABEL } = await import('../data/ItemRegistry');

  // 1. Generic planks recipe uses WOOD_GROUP with Odun (Herhangi) label
  const planksRecipe = getRecipeById('recipe_planks');
  assert.ok(planksRecipe);
  assert.equal(planksRecipe.ingredients[0].labelOverride, ANY_WOOD_DISPLAY_LABEL);
  assert.ok(planksRecipe.ingredients[0].acceptedItemIds?.includes('ash_wood'));
  assert.ok(planksRecipe.ingredients[0].acceptedItemIds?.includes('pine_wood'));
  assert.ok(planksRecipe.ingredients[0].acceptedItemIds?.includes('palm_wood'));

  // Craft 5 batches of planks (10 wood) using a mix of ash_wood + pine_wood + palm_wood (0 regular wood)
  const inv = new InventorySystem(false);
  inv.addItem('ash_wood', 4, 'common', 0, true);
  inv.addItem('pine_wood', 4, 'common', 0, true);
  inv.addItem('palm_wood', 4, 'common', 0, true);

  const crafting = new CraftingSystem();
  const planksCraft = crafting.craft('recipe_planks', 5, inv, {});
  assert.equal(planksCraft.ok, true);
  assert.equal(inv.countItem('planks'), 20);
  assert.equal(
    inv.countItem('ash_wood') + inv.countItem('pine_wood') + inv.countItem('palm_wood'),
    2,
    'Crafting 5x planks (10 any wood) from 12 mixed biome wood should leave 2 wood'
  );

  // 2. Biome-specific Ash Wood Sword & Gold Pickaxe craft at their proper stations
  inv.addItem('ash_wood', 15, 'common', 0, true);
  inv.addItem('ember_bloom', 4, 'uncommon', 0, true);
  inv.addItem('gold_ingot', 10, 'uncommon', 0, true);
  inv.addItem('pine_wood', 6, 'common', 0, true);
  crafting.handleItemCollected('ash_wood');
  crafting.handleItemCollected('gold_ingot');

  const ashSword = crafting.craft('recipe_ash_wood_sword', 1, inv, { workbench: 1, anvil: 1 });
  assert.equal(ashSword.ok, true);
  assert.equal(inv.countItem('ash_wood_sword'), 1);

  const goldPick = crafting.craft('recipe_gold_pickaxe', 1, inv, { workbench: 1, anvil: 1 });
  assert.equal(goldPick.ok, true);
  assert.equal(inv.countItem('gold_pickaxe'), 1);

  // 3. Global recipe integrity guard: every recipe input/output/acceptedItemId exists in ItemRegistry
  const { getAllRecipes } = await import('../data/RecipeRegistry');
  const { getItemById } = await import('../data/ItemRegistry');
  for (const r of getAllRecipes()) {
    assert.ok(getItemById(r.outputItemId), `Missing output itemId ${r.outputItemId} on ${r.id}`);
    for (const ing of r.ingredients) {
      assert.ok(getItemById(ing.itemId), `Missing ingredient itemId ${ing.itemId} on ${r.id}`);
      for (const acc of ing.acceptedItemIds ?? []) {
        assert.ok(getItemById(acc), `Missing acceptedItemId ${acc} on ${r.id}`);
      }
    }
  }
});

test('v2.7.0 Tinkerer Workshop crafts and combines all 6 tiered Epic/Legendary accessories with strict station gating', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();

  // 1. Craft Tinkerer's Workshop at Anvil + Obsidian Skull at Furnace
  inv.addItem('wood', 10, 'common', 0, true);
  inv.addItem('glass', 4, 'common', 0, true);
  inv.addItem('iron_ingot', 12, 'uncommon', 0, true);
  inv.addItem('copper_ingot', 8, 'common', 0, true);
  inv.addItem('obsidian', 24, 'rare', 0, true);
  crafting.handleItemCollected('iron_ingot');
  crafting.handleItemCollected('obsidian');

  const workshopCraft = crafting.craft('recipe_tinkerer_workbench', 1, inv, { anvil: 1 });
  assert.equal(workshopCraft.ok, true);
  assert.equal(inv.countItem('tinkerer_workbench'), 1);

  const skullCraft = crafting.craft('recipe_obsidian_skull', 1, inv, { furnace: 1 });
  assert.equal(skullCraft.ok, true);
  assert.equal(inv.countItem('obsidian_skull'), 1);

  // 2. Chained combining: Wind Boots + Cloud Bottle -> Storm Boots -> + Feather Horseshoe -> Skywalker Boots
  inv.addItem('wind_boots', 1, 'uncommon', 0, true);
  inv.addItem('cloud_bottle', 1, 'uncommon', 0, true);
  inv.addItem('feather_horseshoe', 1, 'rare', 0, true);
  crafting.handleItemCollected('wind_boots');
  crafting.handleItemCollected('cloud_bottle');
  crafting.handleItemCollected('feather_horseshoe');

  // Without Tinkerer's Workshop nearby, combine MUST fail
  const blocked = crafting.craft('recipe_storm_boots', 1, inv, { workbench: 1, anvil: 1 });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'station_missing');

  // At Tinkerer's Workshop, Storm Boots succeeds and unlocks Skywalker Boots
  const storm = crafting.craft('recipe_storm_boots', 1, inv, { tinkerer_workbench: 1 });
  assert.equal(storm.ok, true);
  assert.equal(inv.countItem('storm_boots'), 1);
  assert.equal(inv.countItem('wind_boots'), 0);
  assert.equal(inv.countItem('cloud_bottle'), 0);

  crafting.handleItemCollected('storm_boots');
  const skywalker = crafting.craft('recipe_skywalker_boots', 1, inv, { tinkerer_workbench: 1 });
  assert.equal(skywalker.ok, true);
  assert.equal(inv.countItem('skywalker_boots'), 1);
  assert.equal(inv.countItem('storm_boots'), 0);
  assert.equal(inv.countItem('feather_horseshoe'), 0);

  // 3. Remaining 4 combined accessories craft cleanly at Tinkerer's Workshop
  inv.addItem('climbing_claws', 1, 'uncommon', 0, true);
  inv.addItem('feather_horseshoe', 1, 'rare', 0, true);
  inv.addItem('regen_band', 1, 'rare', 0, true);
  inv.addItem('mana_band', 1, 'rare', 0, true);
  inv.addItem('cobalt_emblem', 1, 'rare', 0, true);
  inv.addItem('miner_goggles', 1, 'rare', 0, true);
  inv.addItem('magnet_charm', 1, 'rare', 0, true);

  for (const id of [
    'climbing_claws',
    'regen_band',
    'mana_band',
    'cobalt_emblem',
    'miner_goggles',
    'magnet_charm',
  ]) {
    crafting.handleItemCollected(id);
  }

  assert.equal(crafting.craft('recipe_mountaineer_gear', 1, inv, { tinkerer_workbench: 1 }).ok, true);
  assert.equal(crafting.craft('recipe_harmony_band', 1, inv, { tinkerer_workbench: 1 }).ok, true);
  assert.equal(crafting.craft('recipe_obsidian_emblem', 1, inv, { tinkerer_workbench: 1 }).ok, true);
  assert.equal(crafting.craft('recipe_spelunker_charm', 1, inv, { tinkerer_workbench: 1 }).ok, true);

  assert.equal(inv.countItem('mountaineer_gear'), 1);
  assert.equal(inv.countItem('harmony_band'), 1);
  assert.equal(inv.countItem('obsidian_emblem'), 1);
  assert.equal(inv.countItem('spelunker_charm'), 1);
});

test('v2.9.0 CraftingSystem enforces purityPreference (standard_first vs pure_first), inherits smelted ingot purity, and rolls equipment quality', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();
  crafting.handleItemCollected('iron_ore');
  crafting.handleItemCollected('iron_ingot');

  // Stock 3 standard + 3 flawless iron_ore
  inv.addItem('iron_ore', 3, 'common', 0, false);
  inv.addItem('iron_ore', 3, 'common', 0, false, undefined, undefined, 'flawless');

  // Default preference is 'standard_first' -> smelting 1 iron_ingot consumes standard ore first
  assert.equal(crafting.getPurityPreference(), 'standard_first');
  const smeltStd = crafting.craft('recipe_iron_ingot', 1, inv, { furnace: 1 });
  assert.equal(smeltStd.ok, true);
  assert.equal(smeltStd.outputPurity, undefined);
  assert.equal(inv.countItemByPurity('iron_ore').standard, 0);
  assert.equal(inv.countItemByPurity('iron_ore').flawless, 3);

  // Switch preference to 'pure_first' -> smelting consumes flawless ore -> produces flawless ingot!
  crafting.setPurityPreference('pure_first');
  const smeltFlawless = crafting.craft('recipe_iron_ingot', 1, inv, { furnace: 1 });
  assert.equal(smeltFlawless.ok, true);
  assert.equal(smeltFlawless.outputPurity, 'flawless');
  assert.equal(inv.countItemByPurity('iron_ingot').flawless, 1);

  // Craft iron_sword using flawless ingots -> rolls high quality (never common) and stamps rolledRarity
  inv.addItem('iron_ingot', 8, 'uncommon', 0, false, undefined, undefined, 'flawless');
  inv.addItem('planks', 4, 'common', 0, false);
  const craftSword = crafting.craft(
    'recipe_iron_sword',
    1,
    inv,
    { anvil: 1 },
    null,
    0,
    0,
    5,
    () => 0.99
  );
  assert.equal(craftSword.ok, true);
  assert.equal(craftSword.outputRarity, 'legendary');

  // Find crafted sword in inventory and verify rolledRarity is stamped
  const allSlots = [...inv.getHotbarSnapshot().slots, ...inv.getFullSnapshot().main];
  const craftedSlot = allSlots.find((s) => s?.itemId === 'iron_sword');
  assert.ok(craftedSlot);
  assert.equal(craftedSlot.rolledRarity, 'legendary');
  assert.equal(craftedSlot.rarity, 'legendary');
});

test('v3.0.0 CraftingSystem unlocks and crafts Elemental Grimoires with dynamic quality rolls', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();

  inv.addItem('fabric', 6);
  inv.addItem('fire_crystal', 4);
  inv.addItem('fire_iron_ingot', 4, 'common', 0, false, undefined, undefined, 'flawless');
  crafting.syncDiscoveryFromInventory(inv);

  assert.equal(crafting.isRecipeUnlocked('recipe_grimoire_fire'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_fire_catalyst_staff'), true);

  const craftGrimoire = crafting.craft(
    'recipe_grimoire_fire',
    1,
    inv,
    { workbench: 1 },
    null,
    0,
    0,
    4,
    () => 0.99
  );
  assert.equal(craftGrimoire.ok, true);
  assert.equal(craftGrimoire.outputItemId, 'grimoire_fire');
  assert.ok(craftGrimoire.outputRarity);

  const allSlots = [...inv.getHotbarSnapshot().slots, ...inv.getFullSnapshot().main];
  const bookSlot = allSlots.find((s) => s?.itemId === 'grimoire_fire');
  assert.ok(bookSlot);
  assert.equal(bookSlot.rolledRarity, craftGrimoire.outputRarity);
});



