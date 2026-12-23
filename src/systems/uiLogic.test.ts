import test from 'node:test';
import assert from 'node:assert/strict';
import { getItemById } from '../data/ItemRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import type { InventorySlot, RecipeData } from '../data/types';
import {
  clampTooltipPosition,
  filterCraftingRecipes,
  resolveQuickTransferAction,
  sortInventorySlots,
} from './uiLogic';

test('sortInventorySlots orders Weapon -> Tool -> Armor/Accessory -> Consumable -> Block -> Ore/Material -> Other and preserves all metadata', () => {
  const input: Array<InventorySlot | null> = [
    null,
    { itemId: 'dirt', count: 24, rarity: 'common', upgradeLevel: 0 },
    { itemId: 'copper_ore', count: 12, rarity: 'common', upgradeLevel: 0 },
    { itemId: 'health_potion', count: 5, rarity: 'common', upgradeLevel: 0 },
    {
      itemId: 'iron_helmet',
      count: 1,
      rarity: 'rare',
      upgradeLevel: 3,
      enchantId: 'stone_ward',
      socketedGems: ['earth_emerald', 'fire_ruby'],
    },
    null,
    { itemId: 'wooden_pickaxe', count: 1, rarity: 'common', upgradeLevel: 0 },
    {
      itemId: 'iron_sword',
      count: 1,
      rarity: 'epic',
      upgradeLevel: 4,
      enchantId: 'blazing_edge',
      socketedGems: ['lightning_citrine'],
    },
    { itemId: 'dirt', count: 16, rarity: 'common', upgradeLevel: 0 },
    { itemId: 'wooden_sword', count: 1, rarity: 'common', upgradeLevel: 0 },
  ];

  const sorted = sortInventorySlots(input, getItemById, 12);

  assert.equal(sorted.length, 12);
  // 1. Weapons (higher rarity first: epic iron_sword before common wooden_sword)
  assert.equal(sorted[0]?.itemId, 'iron_sword');
  assert.equal(sorted[0]?.upgradeLevel, 4);
  assert.equal(sorted[0]?.enchantId, 'blazing_edge');
  assert.deepEqual(sorted[0]?.socketedGems, ['lightning_citrine']);
  assert.equal(sorted[1]?.itemId, 'wooden_sword');
  // 2. Tools
  assert.equal(sorted[2]?.itemId, 'wooden_pickaxe');
  // 3. Armor (preserving enchant + gems + upgradeLevel)
  assert.equal(sorted[3]?.itemId, 'iron_helmet');
  assert.equal(sorted[3]?.upgradeLevel, 3);
  assert.equal(sorted[3]?.enchantId, 'stone_ward');
  assert.deepEqual(sorted[3]?.socketedGems, ['earth_emerald', 'fire_ruby']);
  // 4. Consumable
  assert.equal(sorted[4]?.itemId, 'health_potion');
  assert.equal(sorted[4]?.count, 5);
  // 5. Block (dirt stacks 24 + 16 merged cleanly to 40)
  assert.equal(sorted[5]?.itemId, 'dirt');
  assert.equal(sorted[5]?.count, 40);
  // 6. Ore/Material
  assert.equal(sorted[6]?.itemId, 'copper_ore');
  assert.equal(sorted[6]?.count, 12);
  // Empty slots pushed strictly to end
  for (let i = 7; i < 12; i += 1) {
    assert.equal(sorted[i], null);
  }
});

test('sortInventorySlots never merges stacks with different enchantId, upgradeLevel, or socketedGems', () => {
  const input: Array<InventorySlot | null> = [
    { itemId: 'iron_sword', count: 1, rarity: 'rare', upgradeLevel: 2, enchantId: 'vampiric' },
    { itemId: 'iron_sword', count: 1, rarity: 'rare', upgradeLevel: 2, enchantId: 'blazing_edge' },
    {
      itemId: 'iron_sword',
      count: 1,
      rarity: 'rare',
      upgradeLevel: 2,
      socketedGems: ['fire_ruby'],
    },
    { itemId: 'iron_sword', count: 1, rarity: 'rare', upgradeLevel: 0 },
  ];

  const sorted = sortInventorySlots(input, getItemById, 6);
  const nonEmpty = sorted.filter((s): s is InventorySlot => s !== null);
  assert.equal(nonEmpty.length, 4);
  assert.equal(
    nonEmpty.reduce((acc, s) => acc + s.count, 0),
    4
  );
  assert.ok(nonEmpty.some((s) => s.enchantId === 'vampiric'));
  assert.ok(nonEmpty.some((s) => s.enchantId === 'blazing_edge'));
  assert.ok(nonEmpty.some((s) => s.socketedGems?.[0] === 'fire_ruby'));
  assert.equal(sorted[4], null);
  assert.equal(sorted[5], null);
});

test('filterCraftingRecipes handles Turkish case-insensitive search ("kılıç", "IŞIK", "ayaz"), category, and craftableOnly', () => {
  const allRecipes = getAllRecipes();
  const canCraftMap = new Map<string, boolean>();
  for (const r of allRecipes) {
    canCraftMap.set(r.id, r.outputItemId === 'wooden_sword' || r.outputItemId === 'torch');
  }
  const getItemName = (id: string) => getItemById(id)?.name ?? id;

  // Turkish lowercase search "kılıç" matches "Kılıç" items (e.g., Tahta Kılıç, Demir Kılıç)
  const swords = filterCraftingRecipes(allRecipes, {
    query: 'kılıç',
    craftableOnly: false,
    category: 'all',
    canCraftMap,
    getItemName,
    getItemDef: getItemById,
  });
  assert.ok(swords.length >= 2, 'Expected multiple sword recipes matching "kılıç"');
  assert.ok(swords.some((r) => r.outputItemId === 'wooden_sword'));

  // Turkish uppercase dotted/dotless I: "IŞIK" / "ayaz"
  const customRecipes: RecipeData[] = [
    {
      id: 'rec_light_lantern',
      outputItemId: 'custom_light',
      outputCount: 1,
      category: 'block',
      requiredStation: null,
      ingredients: [{ itemId: 'wood', count: 2 }],
      unlockType: 'starter',
    },
    {
      id: 'rec_frost_blade',
      outputItemId: 'custom_frost',
      outputCount: 1,
      category: 'weapon',
      requiredStation: { type: 'anvil', minLevel: 1 },
      ingredients: [{ itemId: 'ice_shard', count: 4 }],
      unlockType: 'starter',
    },
  ];
  const customNames: Record<string, string> = {
    custom_light: 'Işık Feneri',
    custom_frost: 'Ayaz Kılıcı',
    wood: 'Odun',
    ice_shard: 'Buz Parçası',
  };
  const customCraftable = new Map<string, boolean>([
    ['rec_light_lantern', true],
    ['rec_frost_blade', false],
  ]);

  const lightMatches = filterCraftingRecipes(customRecipes, {
    query: 'IŞIK',
    craftableOnly: false,
    category: 'all',
    canCraftMap: customCraftable,
    getItemName: (id) => customNames[id] ?? id,
  });
  assert.equal(lightMatches.length, 1);
  assert.equal(lightMatches[0].id, 'rec_light_lantern');

  const frostMatches = filterCraftingRecipes(customRecipes, {
    query: 'ayaz',
    craftableOnly: false,
    category: 'weapon',
    canCraftMap: customCraftable,
    getItemName: (id) => customNames[id] ?? id,
  });
  assert.equal(frostMatches.length, 1);
  assert.equal(frostMatches[0].id, 'rec_frost_blade');

  // craftableOnly filters out uncraftable recipes
  const onlyCraftable = filterCraftingRecipes(allRecipes, {
    query: '',
    craftableOnly: true,
    category: 'all',
    canCraftMap,
    getItemName,
    getItemDef: getItemById,
  });
  assert.ok(onlyCraftable.length >= 1);
  assert.ok(onlyCraftable.every((r) => canCraftMap.get(r.id) === true));
});

test('clampTooltipPosition prevents clipping on 1440x900 desktop and 844x390 mobile viewports across all corners', () => {
  const tipW = 280;
  const tipH = 220;
  const margin = 12;

  // Desktop bottom-right corner flips cleanly inside bounds
  const brDesktop = clampTooltipPosition(1425, 885, tipW, tipH, 1440, 900, margin);
  assert.equal(brDesktop.flippedX, true);
  assert.equal(brDesktop.flippedY, true);
  assert.ok(brDesktop.left >= margin);
  assert.ok(brDesktop.top >= margin);
  assert.ok(brDesktop.left + tipW <= 1440 - margin);
  assert.ok(brDesktop.top + tipH <= 900 - margin);

  // Desktop top-left stays positive and inside bounds
  const tlDesktop = clampTooltipPosition(4, 4, tipW, tipH, 1440, 900, margin);
  assert.equal(tlDesktop.flippedX, false);
  assert.equal(tlDesktop.flippedY, false);
  assert.ok(tlDesktop.left >= margin);
  assert.ok(tlDesktop.top >= margin);

  // Mobile 844x390 right & bottom edge clamping
  const brMobile = clampTooltipPosition(830, 380, tipW, tipH, 844, 390, margin);
  assert.ok(brMobile.left >= margin);
  assert.ok(brMobile.top >= margin);
  assert.ok(brMobile.left + tipW <= 844 - margin);
  assert.ok(brMobile.top + tipH <= 390 - margin);

  // Mobile 844x390 near bottom-left still stays vertically inside [12, 390 - 220 - 12]
  const blMobile = clampTooltipPosition(20, 350, tipW, tipH, 844, 390, margin);
  assert.ok(blMobile.left >= margin);
  assert.ok(blMobile.top >= margin);
  assert.ok(blMobile.top + tipH <= 390 - margin);
});

test('resolveQuickTransferAction selects equip_gear, move_to_chest, move_to_hotbar, and move_to_inventory accurately', () => {
  const helmet = getItemById('iron_helmet');
  const sword = getItemById('wooden_sword');
  const dirt = getItemById('dirt');

  assert.equal(resolveQuickTransferAction('main', helmet, false), 'equip_gear');
  assert.equal(resolveQuickTransferAction('hotbar', helmet, false), 'equip_gear');
  assert.equal(resolveQuickTransferAction('main', helmet, true), 'move_to_chest');
  assert.equal(resolveQuickTransferAction('hotbar', dirt, true), 'move_to_chest');
  assert.equal(resolveQuickTransferAction('chest', dirt, true), 'move_to_inventory');
  assert.equal(resolveQuickTransferAction('equipment', helmet, false), 'move_to_inventory');
  assert.equal(resolveQuickTransferAction('main', sword, false), 'move_to_hotbar');
  assert.equal(resolveQuickTransferAction('hotbar', sword, false), 'move_to_inventory');
});
