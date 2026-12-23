import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllBlocks } from '../data/BlockRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllNpcs } from '../data/NPCRegistry';
import { getAllRecipes, getRecipeById } from '../data/RecipeRegistry';
import {
  analyzeProgressionReachability,
  formatInsufficientPickaxeFeedback,
  getMinRequiredPickaxePowerForItem,
  getPickaxeUnlockTierSummary,
  getPickaxeUpgradeGuidance,
} from './progressionIntegrityLogic';
import { TOOL_WARNING_COOLDOWN_SEC } from './worldInteractionLogic';

test('v3.6.1 Full progression reachability BFS proves ZERO unreachable ores, stations, pickaxes, circular recipes, or broken boss seals', () => {
  const report = analyzeProgressionReachability({
    blocks: getAllBlocks(),
    items: getAllItems(),
    recipes: getAllRecipes(),
    enemies: getAllEnemies(),
    bosses: getAllBosses(),
    npcs: getAllNpcs(),
  });

  assert.equal(report.maxReachablePickaxePower, 100);
  assert.deepEqual(report.unreachableOres, []);
  assert.deepEqual(report.unreachableStations, []);
  assert.deepEqual(report.unreachablePickaxes, []);
  assert.deepEqual(report.circularRecipes, []);
  assert.deepEqual(report.brokenBossSeals, []);

  // Verify the complete unbroken ladder from starter wooden_pickaxe -> ancient_pickaxe
  for (const pickId of [
    'wooden_pickaxe',
    'stone_pickaxe',
    'copper_pickaxe',
    'iron_pickaxe',
    'gold_pickaxe',
    'fire_pickaxe',
    'frost_pickaxe',
    'volt_pickaxe',
    'ancient_pickaxe',
  ]) {
    assert.ok(
      report.reachablePickaxeIds.includes(pickId),
      `Expected pickaxe ${pickId} to be reachable from a fresh world`
    );
  }

  // Verify core milestones & stations are all reachable in sequence
  for (const requiredItem of [
    'workbench',
    'furnace',
    'stone_pickaxe',
    'copper_pickaxe',
    'iron_ore',
    'iron_ingot',
    'anvil',
    'iron_pickaxe',
    'gold_ore',
    'meteor_ore',
    'gold_pickaxe',
    'obsidian',
    'fire_crystal',
    'coral_crystal',
    'frost_iron_ore',
    'frost_crystal',
    'thunder_ore',
    'lightning_crystal',
    'elemental_forge',
    'enchanting_table',
    'jewelcrafting_table',
    'mechanical_workbench',
    'tinkerer_workbench',
    'ancient_forge',
  ]) {
    assert.ok(
      report.reachableItemIds.includes(requiredItem),
      `Expected milestone item ${requiredItem} to be reachable`
    );
  }
});

test('v3.6.1 Early-game bridge recipes never require Anvil before Iron is minable (Stone & Copper pickaxes craft at Workbench)', () => {
  const woodPickRecipe = getRecipeById('recipe_wooden_pickaxe');
  const stonePickRecipe = getRecipeById('recipe_stone_pickaxe');
  const copperPickRecipe = getRecipeById('recipe_copper_pickaxe');
  const furnaceRecipe = getRecipeById('recipe_furnace');
  const anvilRecipe = getRecipeById('recipe_anvil');

  assert.ok(woodPickRecipe && stonePickRecipe && copperPickRecipe && furnaceRecipe && anvilRecipe);

  // Wooden pickaxe can be recrafted by hand if ever lost
  assert.equal(woodPickRecipe.requiredStation, null);
  assert.equal(woodPickRecipe.unlockType, 'starter');

  // Furnace requires Workbench only (stone + torches, no metal or anvil)
  assert.equal(furnaceRecipe.requiredStation?.type, 'workbench');

  // Stone Pickaxe (%35) and Copper Pickaxe (%40) require Workbench ONLY (never Anvil!)
  assert.equal(stonePickRecipe.requiredStation?.type, 'workbench');
  assert.equal(stonePickRecipe.unlockType, 'starter');
  assert.equal(copperPickRecipe.requiredStation?.type, 'workbench');
  assert.equal(copperPickRecipe.unlockType, 'starter');

  // Iron Anvil crafts at Workbench (never self-referential!)
  assert.equal(anvilRecipe.requiredStation?.type, 'workbench');

  // Verify stone_pickaxe & wooden_pickaxe definitions match exact ladder powers
  assert.equal(getItemById('wooden_pickaxe')?.pickaxePower, 25);
  assert.equal(getItemById('stone_pickaxe')?.pickaxePower, 35);
  assert.equal(getItemById('copper_pickaxe')?.pickaxePower, 40);
});

test('v3.6.1 Solver accurately catches synthetic circular station recipes and impossible ore gates', () => {
  const blocks = getAllBlocks();
  const items = getAllItems();
  const recipes = getAllRecipes();
  const enemies = getAllEnemies();
  const bosses = getAllBosses();
  const npcs = getAllNpcs();

  // Inject a broken anvil recipe that requires an anvil (classic circular deadlock!)
  const brokenRecipes = recipes.map((r) =>
    r.id === 'recipe_anvil'
      ? { ...r, requiredStation: { type: 'anvil' as const, minLevel: 1 }, alternativeStations: [] }
      : r
  );

  const report = analyzeProgressionReachability({
    blocks,
    items,
    recipes: brokenRecipes,
    enemies,
    bosses,
    npcs,
  });

  assert.ok(report.circularRecipes.includes('recipe_anvil'));
  assert.ok(report.unreachableStations.includes('anvil'));
  assert.ok(report.unreachablePickaxes.includes('iron_pickaxe'));
  assert.ok(report.unreachableOres.length > 0);
});

test('v3.6.1 Insufficient pickaxe feedback format, upgrade guidance, tooltip ore lookup, and 1.2s cooldown', () => {
  assert.equal(TOOL_WARNING_COOLDOWN_SEC, 1.2);

  const msg = formatInsufficientPickaxeFeedback(35, 25);
  assert.ok(msg.startsWith('⛏ Kazma Gücü Yetersiz (%25 / %35 Gerekli)'));
  assert.ok(msg.includes('Taş'));
  assert.ok(msg.includes('Bakır'));

  assert.ok(getPickaxeUpgradeGuidance(45).includes('Demir Kazma'));
  assert.ok(getPickaxeUpgradeGuidance(55).includes('Altın Kazma'));
  assert.ok(getPickaxeUpgradeGuidance(95).includes('Kadim Kazma'));

  assert.ok(getPickaxeUnlockTierSummary(25).includes('Bakır'));
  assert.ok(getPickaxeUnlockTierSummary(35).includes('Demir'));
  assert.ok(getPickaxeUnlockTierSummary(55).includes('Obsidyen'));

  // Single-source ore requiredPickaxePower lookup from BlockRegistry
  const blocks = getAllBlocks();
  assert.equal(getMinRequiredPickaxePowerForItem('stone', blocks), 20);
  assert.equal(getMinRequiredPickaxePowerForItem('copper_ore', blocks), 25);
  assert.equal(getMinRequiredPickaxePowerForItem('iron_ore', blocks), 35);
  assert.equal(getMinRequiredPickaxePowerForItem('gold_ore', blocks), 45);
  assert.equal(getMinRequiredPickaxePowerForItem('meteor_ore', blocks), 45);
  assert.equal(getMinRequiredPickaxePowerForItem('obsidian', blocks), 55);
  assert.equal(getMinRequiredPickaxePowerForItem('fire_crystal', blocks), 55);
  assert.equal(getMinRequiredPickaxePowerForItem('dirt', blocks), 0);
});
