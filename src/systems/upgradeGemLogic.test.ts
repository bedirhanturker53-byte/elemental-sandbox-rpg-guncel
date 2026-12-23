import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, getBlockById } from '../data/BlockRegistry';
import { GEM_DEFINITIONS, GEM_IDS, getGemById } from '../data/GemRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getAllRecipes, getRecipeById } from '../data/RecipeRegistry';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import { InventorySystem } from './InventorySystem';
import {
  aggregateUpgradeAndGemBonuses,
  applySocketGemToInventory,
  applyUnsocketGemFromInventory,
  applyUpgradeToInventory,
  getMaxGemSockets,
  getUpgradeCost,
  getUpgradeStatBonus,
  MAX_UPGRADE_LEVEL,
} from './upgradeGemLogic';

test('v2.0.0 registries register Jewelcrafting Table (90), Ancient Forge (91), 6 elemental gems, and all crafting recipes', () => {
  const jewelTable = getBlockById(BLOCK_ID.JEWELCRAFTING_TABLE);
  const ancientForge = getBlockById(BLOCK_ID.ANCIENT_FORGE);
  assert.ok(jewelTable);
  assert.ok(ancientForge);
  assert.equal(jewelTable.id, 90);
  assert.equal(ancientForge.id, 91);
  assert.equal(ancientForge.lightEmission, 12);

  assert.equal(GEM_IDS.length, 6);
  assert.equal(GEM_DEFINITIONS.length, 6);
  const expectedGems = [
    'fire_ruby',
    'water_sapphire',
    'earth_emerald',
    'air_topaz',
    'frost_diamond',
    'lightning_citrine',
  ] as const;
  for (const gemId of expectedGems) {
    const gem = getGemById(gemId);
    assert.ok(gem, `Missing gem ${gemId}`);
    assert.ok(getItemById(gemId), `Missing item for gem ${gemId}`);
    assert.ok(getRecipeById(`recipe_${gemId}`), `Missing recipe for gem ${gemId}`);
  }

  assert.ok(getItemById('jewelcrafting_table'));
  assert.ok(getItemById('ancient_forge'));
  assert.ok(getRecipeById('recipe_jewelcrafting_table'));
  assert.ok(getRecipeById('recipe_ancient_forge'));

  const jewelRecipes = getAllRecipes().filter(
    (r) => r.requiredStation?.type === 'jewelcrafting_table'
  );
  assert.ok(jewelRecipes.length >= 6);
});

test('getMaxGemSockets returns 0..4 sockets by quality tier (common=0, uncommon=1, rare=2, epic=3, legendary=4, mythic=4) and preserves legacy socketed gems', () => {
  const ironSword = getItemById('iron_sword');
  const lightningBlade = getItemById('storm_greatsword');
  const bladeOfBalance = getItemById('blade_of_balance');
  const stoneBlock = getItemById('stone');

  assert.ok(ironSword && lightningBlade && bladeOfBalance && stoneBlock);
  assert.equal(getMaxGemSockets(ironSword, 'common'), 0);
  assert.equal(getMaxGemSockets(ironSword, 'uncommon'), 1);
  assert.equal(getMaxGemSockets(ironSword, 'rare'), 2);
  assert.equal(getMaxGemSockets(lightningBlade, 'epic'), 3);
  assert.equal(getMaxGemSockets(lightningBlade, 'legendary'), 4);
  assert.equal(getMaxGemSockets(bladeOfBalance, 'mythic'), 4);
  assert.equal(getMaxGemSockets(stoneBlock, 'epic'), 0);

  // Legacy pre-v2.9.0 Common item that already had 1 socketed gem keeps its occupied socket cleanly
  assert.equal(
    getMaxGemSockets(ironSword, {
      rarity: 'common',
      socketedGems: ['fire_ruby'],
    }),
    1
  );
});

test('applySocketGemToInventory and applyUnsocketGemFromInventory consume, enforce dynamic 0..4 socket cap, and refund gems cleanly', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, {
    itemId: 'storm_greatsword',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 0,
  });
  inv.addItem('fire_ruby', 1, 'rare');
  inv.addItem('lightning_citrine', 1, 'rare');
  inv.addItem('earth_emerald', 1, 'rare');
  inv.addItem('frost_diamond', 1, 'rare');

  const ref = { container: 'hotbar' as const, index: 0 };

  const s1 = applySocketGemToInventory(inv, ref, 'fire_ruby');
  assert.equal(s1.ok, true);
  assert.equal(inv.countItem('fire_ruby'), 0);
  assert.deepEqual(inv.getSlotByRef(ref)?.socketedGems, ['fire_ruby']);

  const s2 = applySocketGemToInventory(inv, ref, 'lightning_citrine');
  assert.equal(s2.ok, true);
  assert.equal(inv.countItem('lightning_citrine'), 0);
  assert.deepEqual(inv.getSlotByRef(ref)?.socketedGems, ['fire_ruby', 'lightning_citrine']);

  // Epic has 3 sockets in v2.9.0 -> 3rd gem succeeds
  const s3 = applySocketGemToInventory(inv, ref, 'earth_emerald');
  assert.equal(s3.ok, true);
  assert.equal(inv.countItem('earth_emerald'), 0);
  assert.deepEqual(inv.getSlotByRef(ref)?.socketedGems, [
    'fire_ruby',
    'lightning_citrine',
    'earth_emerald',
  ]);

  // 4th gem on Epic MUST fail cleanly without consuming frost_diamond
  const s4 = applySocketGemToInventory(inv, ref, 'frost_diamond');
  assert.equal(s4.ok, false);
  assert.equal(inv.countItem('frost_diamond'), 1);

  // Legendary accepts 4th gem cleanly
  inv.setHotbarSlot(1, {
    itemId: 'storm_greatsword',
    count: 1,
    rarity: 'legendary',
    rolledRarity: 'legendary',
    upgradeLevel: 0,
    socketedGems: ['fire_ruby', 'lightning_citrine', 'earth_emerald'],
  });
  const s4Leg = applySocketGemToInventory(inv, { container: 'hotbar', index: 1 }, 'frost_diamond');
  assert.equal(s4Leg.ok, true);
  assert.equal(inv.getSlot(1)?.socketedGems?.length, 4);

  // Unsocket index 1 returns lightning_citrine to inventory
  const u1 = applyUnsocketGemFromInventory(inv, ref, 1);
  assert.equal(u1.ok, true);
  assert.equal(u1.gemId, 'lightning_citrine');
  assert.equal(inv.countItem('lightning_citrine'), 1);
  assert.deepEqual(inv.getSlotByRef(ref)?.socketedGems, ['fire_ruby', 'earth_emerald']);

  // Unsocket remaining gems clears socketedGems property cleanly
  const u2 = applyUnsocketGemFromInventory(inv, ref, 1);
  assert.equal(u2.ok, true);
  const u3 = applyUnsocketGemFromInventory(inv, ref, 0);
  assert.equal(u3.ok, true);
  assert.equal(inv.countItem('fire_ruby'), 1);
  assert.equal(inv.getSlotByRef(ref)?.socketedGems, undefined);
});

test('applyUpgradeToInventory advances +0 -> +5 safely with escalating costs, caps at +5, and scales weapon/armor/accessory bonuses', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, {
    itemId: 'storm_greatsword',
    count: 1,
    rarity: 'epic',
    upgradeLevel: 0,
  });
  inv.addItem('iron_ingot', 20);
  inv.addItem('obsidian', 20);
  inv.addItem('fire_iron_ingot', 25);
  inv.addItem('ancient_stone', 30);
  inv.addItem('lightning_crystal', 10);

  let wallet = { copper: 5000, ancientTokens: 2 };
  const ref = { container: 'hotbar' as const, index: 0 };
  const blade = getItemById('storm_greatsword')!;

  // Verify cost progression + Lv5 ancientToken requirement
  assert.equal(getUpgradeCost(blade, 0)?.copperCost, 120);
  assert.equal(getUpgradeCost(blade, 4)?.ancientTokensCost, 1);
  assert.equal(getUpgradeCost(blade, MAX_UPGRADE_LEVEL), null);

  for (let expectedLevel = 1; expectedLevel <= MAX_UPGRADE_LEVEL; expectedLevel += 1) {
    const res = applyUpgradeToInventory(inv, wallet, ref);
    assert.equal(res.ok, true, `Failed upgrade to +${expectedLevel}: ${res.reason}`);
    assert.equal(res.newLevel, expectedLevel);
    assert.equal(inv.getSlotByRef(ref)?.upgradeLevel, expectedLevel);
    wallet = res.nextWallet!;
  }

  // Ancient token deducted on +5
  assert.equal(wallet.ancientTokens, 1);

  // Attempting +6 fails cleanly and never destroys the item
  const overCap = applyUpgradeToInventory(inv, wallet, ref);
  assert.equal(overCap.ok, false);
  assert.equal(inv.getSlotByRef(ref)?.itemId, 'storm_greatsword');
  assert.equal(inv.getSlotByRef(ref)?.upgradeLevel, 5);

  // Stat bonus checks for weapon, armor, and accessory
  const weaponBonus = getUpgradeStatBonus(blade, 5);
  assert.ok(weaponBonus.damageBonus > 0);

  const chest = getItemById('iron_chestplate')!;
  const armorBonus = getUpgradeStatBonus(chest, 3);
  assert.equal(armorBonus.defenseBonus, 6);
  assert.equal(armorBonus.maxHealthBonus, 24);

  const ring = getItemById('fire_ring')!;
  const accBonus = getUpgradeStatBonus(ring, 4);
  assert.equal(accBonus.defenseBonus, 4);
  assert.equal(accBonus.maxHealthBonus, 24);
  assert.equal(accBonus.maxManaBonus, 20);
});

test('InventorySystem never merges slots with differing upgradeLevel or socketedGems', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'rare',
    upgradeLevel: 2,
    socketedGems: ['fire_ruby'],
  });
  inv.setHotbarSlot(1, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'rare',
    upgradeLevel: 0,
  });

  // Attempting to drag/merge hotbar 1 onto hotbar 0 should swap, not merge counts
  inv.moveOrSwapSlot(
    { container: 'hotbar', index: 1 },
    { container: 'hotbar', index: 0 }
  );
  assert.equal(inv.getSlot(0)?.count, 1);
  assert.equal(inv.getSlot(0)?.upgradeLevel, 0);
  assert.equal(inv.getSlot(1)?.count, 1);
  assert.equal(inv.getSlot(1)?.upgradeLevel, 2);
  assert.deepEqual(inv.getSlot(1)?.socketedGems, ['fire_ruby']);
});

test('computeDerivedCharacterStats applies equipped armor upgrades and socketed gems cleanly without double counting', () => {
  const base = { ...DEFAULT_BASE_STATS };
  const plainEquip = {
    helmet: null,
    chest: {
      itemId: 'iron_chestplate',
      count: 1,
      rarity: 'epic' as const,
      upgradeLevel: 0,
    },
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
  };
  const enhancedEquip = {
    ...plainEquip,
    chest: {
      itemId: 'iron_chestplate',
      count: 1,
      rarity: 'epic' as const,
      upgradeLevel: 3,
      socketedGems: ['earth_emerald', 'water_sapphire'] as const,
    },
  };

  const plainDerived = computeDerivedCharacterStats(base, plainEquip);
  const enhancedDerived = computeDerivedCharacterStats(base, enhancedEquip);
  const agg = aggregateUpgradeAndGemBonuses(enhancedEquip, null);

  assert.equal(enhancedDerived.defense - plainDerived.defense, agg.armorDefense);
  assert.equal(enhancedDerived.maxHealth - plainDerived.maxHealth, agg.armorMaxHealth);
  assert.equal(enhancedDerived.maxMana - plainDerived.maxMana, agg.armorMaxMana);
  assert.ok(agg.armorDefense >= 6);
  assert.ok(agg.armorMaxHealth >= 24);
  assert.ok(agg.armorMaxMana > 0);
});
