import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllBlocks } from '../data/BlockRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllNpcs } from '../data/NPCRegistry';
import { getAllRecipes, getRecipeById } from '../data/RecipeRegistry';
import {
  BACKPACK_BONUS_SLOTS,
  BASE_MAIN_INVENTORY_SIZE,
  canUnequipOrShrinkBackpack,
  getStorageItemTooltipLines,
  isHerbBagEligible,
  isOreBagEligible,
  MAX_MAIN_INVENTORY_SIZE,
  resolveLinkedChest,
  resolveMainInventoryCapacity,
  SPECIALTY_POUCH_SIZE,
} from './bagStorageLogic';
import { ChestSystem } from './ChestSystem';
import { CraftingSystem } from './CraftingSystem';
import { InventorySystem } from './InventorySystem';
import {
  isDynamicQualityEligible,
  isSocketableEquipment,
  shouldShowItemRarityPresentation,
} from './itemQualityLogic';
import { analyzeProgressionReachability } from './progressionIntegrityLogic';

test('v3.7.1 Backpack capacity ladder (30 -> 40 -> 50 -> 60) and lossless shrink/unequip guard', () => {
  assert.equal(resolveMainInventoryCapacity(null), BASE_MAIN_INVENTORY_SIZE);
  assert.equal(resolveMainInventoryCapacity('backpack_small'), 40);
  assert.equal(resolveMainInventoryCapacity('backpack_medium'), 50);
  assert.equal(resolveMainInventoryCapacity('backpack_large'), MAX_MAIN_INVENTORY_SIZE);
  assert.equal(BACKPACK_BONUS_SLOTS.backpack_large, 30);

  const inv = new InventorySystem(false);
  assert.equal(inv.getMainCapacity(), 30);

  // Equip Large Backpack -> expands to 60 slots
  inv.setMainSlot(0, { itemId: 'backpack_large', count: 1, rarity: 'epic', upgradeLevel: 0 });
  assert.equal(inv.equipItem({ container: 'main', index: 0 }, 'backpack'), true);
  assert.equal(inv.getMainCapacity(), 60);
  assert.equal(inv.getFullSnapshot(null).main.length, 60);

  // Fill all 30 base slots AND put an item in slot 45 -> unequipping MUST be blocked with Turkish warning
  for (let i = 0; i < 30; i += 1) {
    inv.setMainSlot(i, { itemId: 'dirt_block', count: 1, rarity: 'common', upgradeLevel: 0 });
  }
  inv.setMainSlot(45, { itemId: 'iron_ingot', count: 5, rarity: 'common', upgradeLevel: 0 });

  assert.equal(inv.unequipItem('backpack'), false);
  const warning = inv.getLastEquipWarning();
  assert.ok(warning && warning.includes('boşalt'), `Expected Turkish empty-slots warning, got: ${warning}`);
  assert.equal(inv.getMainCapacity(), 60);
  assert.equal(inv.getMainSlot(45)?.itemId, 'iron_ingot');

  // Swap to Small Backpack (40 slots) while slot 45 is occupied and slots 30..39 are free -> lossless relocation!
  inv.setHotbarSlot(0, { itemId: 'backpack_small', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  assert.equal(inv.equipItem({ container: 'hotbar', index: 0 }, 'backpack'), true);
  assert.equal(inv.getMainCapacity(), 40);
  assert.equal(inv.countItem('iron_ingot'), 5);
  assert.equal(inv.getSlot(0)?.itemId, 'backpack_large');

  // Clear two base slots -> unequipping Small Backpack to 30 slots relocates losslessly!
  inv.setMainSlot(0, null);
  inv.setMainSlot(1, null);
  assert.equal(inv.unequipItem('backpack'), true);
  assert.equal(inv.getMainCapacity(), 30);
  assert.equal(inv.countItem('iron_ingot'), 5);
  assert.equal(inv.countItem('backpack_small'), 1);

  // Direct pure-function check on canUnequipOrShrinkBackpack when lower slots are full
  const fullSlots = Array.from({ length: 40 }, (_, i) =>
    i < 31 ? { itemId: 'stone_block', count: 1, rarity: 'common' as const, upgradeLevel: 0 } : null
  );
  const blocked = canUnequipOrShrinkBackpack(fullSlots, 30);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.overflowCount, 1);
  assert.ok(blocked.warningMessage?.includes('Önce son 1 yuvadaki eşyaları boşalt!'));
});

test('v3.7.1 Ore & Herb Pouches: eligibility, auto-pickup with purity separation, toggle & quick transfer', () => {
  assert.equal(isOreBagEligible(getItemById('iron_ore')), true);
  assert.equal(isOreBagEligible(getItemById('gold_ingot')), true);
  assert.equal(isOreBagEligible(getItemById('fire_crystal')), true);
  assert.equal(isOreBagEligible(getItemById('healing_herb')), false);
  assert.equal(isOreBagEligible(getItemById('iron_sword')), false);

  assert.equal(isHerbBagEligible(getItemById('healing_herb')), true);
  assert.equal(isHerbBagEligible(getItemById('wheat_seed')), true);
  assert.equal(isHerbBagEligible(getItemById('glowing_mushroom')), true);
  assert.equal(isHerbBagEligible(getItemById('iron_ore')), false);

  const inv = new InventorySystem(false);
  inv.setMainSlot(0, { itemId: 'bag_ore_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'bag_herb_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  assert.equal(inv.equipItem({ container: 'main', index: 0 }, 'oreBag'), true);
  assert.equal(inv.equipItem({ container: 'main', index: 1 }, 'herbBag'), true);

  // Pick up Standard, Pure, and Flawless iron_ore -> auto-routed to Ore Pouch in separate stacks (v3.7.0 purity preservation!)
  assert.equal(inv.addItem('iron_ore', 4, 'common').added, 4);
  assert.equal(inv.addItem('iron_ore', 3, 'common', 0, true, undefined, undefined, 'pure').added, 3);
  assert.equal(inv.addItem('iron_ore', 2, 'common', 0, true, undefined, undefined, 'flawless').added, 2);

  // Pick up herbs -> auto-routed to Herb Pouch
  assert.equal(inv.addItem('healing_herb', 7, 'common').added, 7);
  assert.equal(inv.addItem('wheat_seed', 5, 'common').added, 5);

  const snap = inv.getFullSnapshot(null);
  const oreSlots = snap.oreBagSlots ?? [];
  const herbSlots = snap.herbBagSlots ?? [];
  assert.equal(oreSlots.length, SPECIALTY_POUCH_SIZE);
  assert.equal(herbSlots.length, SPECIALTY_POUCH_SIZE);
  assert.equal(oreSlots[0]?.itemId, 'iron_ore');
  assert.equal(oreSlots[0]?.purity, undefined);
  assert.equal(oreSlots[0]?.count, 4);
  assert.equal(oreSlots[1]?.itemId, 'iron_ore');
  assert.equal(oreSlots[1]?.purity, 'pure');
  assert.equal(oreSlots[1]?.count, 3);
  assert.equal(oreSlots[2]?.itemId, 'iron_ore');
  assert.equal(oreSlots[2]?.purity, 'flawless');
  assert.equal(oreSlots[2]?.count, 2);

  // Main/hotbar did NOT get cluttered by auto-routed ores & herbs
  assert.equal(snap.hotbar.every((s) => s === null), true);
  assert.equal(snap.main.every((s) => s === null), true);
  assert.equal(herbSlots[0]?.itemId, 'healing_herb');
  assert.equal(herbSlots[1]?.itemId, 'wheat_seed');

  // Toggle Ore Pouch auto-pickup OFF -> next ore pickup lands in hotbar/main
  inv.setOreBagAutoPickup(false);
  assert.equal(inv.addItem('copper_ore', 6, 'common').added, 6);
  assert.equal(inv.getSlot(0)?.itemId, 'copper_ore');
  assert.equal(inv.getSlot(0)?.count, 6);

  // Quick-transfer from main to pouch moves eligible items losslessly
  inv.setMainSlot(2, { itemId: 'gold_ore', count: 8, rarity: 'uncommon', upgradeLevel: 0 });
  const transferred = inv.transferEligibleFromMainToPouch('oreBag');
  assert.equal(transferred, 8);
  assert.equal(inv.getMainSlot(2), null);
  assert.equal(inv.countItem('gold_ore'), 8);
});

test('v3.7.1 CraftingSystem directly consumes materials from Ore & Herb Pouches preserving purity', () => {
  const inv = new InventorySystem(false);
  const crafting = new CraftingSystem();

  inv.setMainSlot(0, { itemId: 'bag_ore_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'bag_herb_pouch', count: 1, rarity: 'rare', upgradeLevel: 0 });
  assert.equal(inv.equipItem({ container: 'main', index: 0 }, 'oreBag'), true);
  assert.equal(inv.equipItem({ container: 'main', index: 1 }, 'herbBag'), true);

  // Add Pure Iron Ore + Coal exclusively inside Ore Pouch
  inv.addItem('iron_ore', 6, 'common', 0, true, undefined, undefined, 'pure');
  inv.addItem('coal', 4, 'common');
  inv.addItem('healing_herb', 6, 'common');

  crafting.syncDiscoveryFromInventory(inv);
  crafting.setPurityPreference('pure_first');

  const ironIngotRecipe = getRecipeById('recipe_iron_ingot');
  assert.ok(ironIngotRecipe, 'recipe_iron_ingot must exist');

  const nearbyStations = { furnace: 1 };
  const result = crafting.craft('recipe_iron_ingot', 1, inv, nearbyStations);
  assert.equal(result.ok, true, `Expected craft from Ore Pouch to succeed, got: ${result.reason}`);
  assert.equal(result.outputPurity, 'pure');
  assert.equal(inv.countItem('iron_ingot'), 1);

  // Crafted iron_ingot is ore-pouch eligible and auto-routes into Ore Pouch with Pure purity!
  const snap = inv.getFullSnapshot(null);
  const ingotSlot = (snap.oreBagSlots ?? []).find((s) => s?.itemId === 'iron_ingot');
  assert.ok(ingotSlot, 'Smelted iron_ingot should be stored cleanly in Ore Pouch');
  assert.equal(ingotSlot.purity, 'pure');
});

test('v3.7.1 Dimensional Linked Chest Bag binding, remote resolve, and broken-chest safe reset', () => {
  const chests = new ChestSystem();
  const chest = chests.createChest(120, 45);
  chests.setSlot(chest.key, 0, {
    itemId: 'iron_ore',
    count: 12,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'pure',
  });

  let tileExists = true;
  const resolvedOk = resolveLinkedChest(
    { x: 120, y: 45 },
    (x, y) => chests.getChestAt(x, y) ?? null,
    (x, y) => tileExists && x === 120 && y === 45
  );
  assert.equal(resolvedOk.ok, true);
  assert.equal(resolvedOk.chest?.key, chest.key);
  assert.equal(resolvedOk.chest?.slots[0]?.purity, 'pure');

  // Unbound bag returns helpful message without clearing
  const unbound = resolveLinkedChest(null, () => null, () => false);
  assert.equal(unbound.ok, false);
  assert.equal(unbound.shouldClearLink, false);
  assert.ok(unbound.message?.includes('Bağlı sandık yok'));

  // Broken chest tile triggers safe reset with clear Turkish warning
  tileExists = false;
  const broken = resolveLinkedChest(
    { x: 120, y: 45 },
    (x, y) => chests.getChestAt(x, y) ?? null,
    (x, y) => tileExists && x === 120 && y === 45
  );
  assert.equal(broken.ok, false);
  assert.equal(broken.shouldClearLink, true);
  assert.ok(broken.message?.includes('bulunamadı'));

  // Tooltip lines reflect bound vs unbound coordinates
  const linkedDef = getItemById('bag_linked_chest');
  assert.ok(linkedDef);
  const unboundLines = getStorageItemTooltipLines(linkedDef, null);
  assert.ok(unboundLines.some((l) => l.text.includes('Henüz Bağlı Değil')));
  const boundLines = getStorageItemTooltipLines(linkedDef, { x: 120, y: 45 });
  assert.ok(boundLines.some((l) => l.text.includes('(120, 45)')));
});

test('v3.7.1 Quality policy compliance (no dynamic rarity/sockets on bags) & 0 soft-lock progression integrity', () => {
  const bagItemIds = [
    'backpack_small',
    'backpack_medium',
    'backpack_large',
    'bag_ore_pouch',
    'bag_herb_pouch',
    'bag_linked_chest',
  ] as const;

  for (const id of bagItemIds) {
    const def = getItemById(id);
    assert.ok(def, `Missing bag item ${id}`);
    assert.equal(isDynamicQualityEligible(def), false, `${id} must NOT roll dynamic quality`);
    assert.equal(isSocketableEquipment(def), false, `${id} must NOT accept gem sockets`);
    assert.equal(shouldShowItemRarityPresentation(def), false, `${id} must hide quality rarity badge`);
    assert.ok(
      getAllRecipes().some((r) => r.outputItemId === id),
      `Missing recipe for ${id}`
    );
  }

  const report = analyzeProgressionReachability({
    blocks: getAllBlocks(),
    items: getAllItems(),
    recipes: getAllRecipes(),
    enemies: getAllEnemies(),
    bosses: getAllBosses(),
    npcs: getAllNpcs(),
  });
  assert.deepEqual(report.unreachableOres, []);
  assert.deepEqual(report.unreachableStations, []);
  assert.deepEqual(report.unreachablePickaxes, []);
  assert.deepEqual(report.circularRecipes, []);
  assert.deepEqual(report.brokenBossSeals, []);
  for (const id of bagItemIds) {
    assert.equal(report.reachableItemIds.includes(id), true, `Bag item ${id} must be reachable in progression BFS`);
  }
});
