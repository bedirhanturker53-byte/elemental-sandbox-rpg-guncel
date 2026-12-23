import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHEST_TIER_SPECS,
  ChestSystem,
  getChestUpgradeCost,
  makeChestKey,
  MAX_CHEST_TIER,
} from './ChestSystem';
import { InventorySystem } from './InventorySystem';

test('v3.7.0 ChestSystem upgrades through 3 tiers (24 -> 36 -> 48) without losing or shifting items and locks at Tier 3', () => {
  const chests = new ChestSystem();
  const created = chests.createChest(120, 44);
  const key = makeChestKey(120, 44);

  assert.equal(MAX_CHEST_TIER, 3);
  assert.equal(created.key, key);
  assert.equal(created.tier, 1);
  assert.equal(created.capacity, 24);
  assert.equal(created.slots.length, 24);

  // Place items at start, middle, and last slot of Tier 1 (including Pure ore & rolled weapon)
  chests.setSlot(key, 0, { itemId: 'dirt', count: 40, rarity: 'common', upgradeLevel: 0 });
  chests.setSlot(key, 11, {
    itemId: 'iron_ore',
    count: 7,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'pure',
  });
  chests.setSlot(key, 23, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 2,
    enchantId: 'blazing_edge',
  });

  const expectedCapacities = [36, 48] as const;
  for (let i = 0; i < expectedCapacities.length; i += 1) {
    const res = chests.upgradeChest(key);
    assert.equal(res.upgraded, true);
    assert.ok(res.chest);
    assert.equal(res.chest.tier, i + 2);
    assert.equal(res.chest.capacity, expectedCapacities[i]);
    assert.equal(res.chest.slots.length, expectedCapacities[i]);
    assert.equal(res.chest.name, CHEST_TIER_SPECS[(i + 2) as 2 | 3].name);

    // Every previously placed item stays at its exact original index with metadata intact
    assert.deepEqual(res.chest.slots[0], {
      itemId: 'dirt',
      count: 40,
      rarity: 'common',
      upgradeLevel: 0,
    });
    assert.deepEqual(res.chest.slots[11], {
      itemId: 'iron_ore',
      count: 7,
      rarity: 'common',
      upgradeLevel: 0,
      purity: 'pure',
    });
    assert.deepEqual(res.chest.slots[23], {
      itemId: 'iron_sword',
      count: 1,
      rarity: 'epic',
      rolledRarity: 'epic',
      upgradeLevel: 2,
      enchantId: 'blazing_edge',
    });
  }

  // Tier 3 cannot upgrade further
  const maxAttempt = chests.upgradeChest(key);
  assert.equal(maxAttempt.upgraded, false);
  assert.equal(maxAttempt.chest?.tier, 3);
  assert.equal(maxAttempt.chest?.capacity, 48);
});

test('v3.7.0 upgradeChestWithCost enforces real material + copper costs and never consumes resources on failure', () => {
  const inv = new InventorySystem(false);
  const chests = new ChestSystem();
  const chest = chests.createChest(40, 20);

  // Verify cost definitions
  const tier2Cost = getChestUpgradeCost(1);
  const tier3Cost = getChestUpgradeCost(2);
  assert.ok(tier2Cost && tier3Cost);
  assert.equal(getChestUpgradeCost(3), null);
  assert.equal(tier2Cost.copperCost, 200);
  assert.equal(tier3Cost.copperCost, 500);

  // Missing everything -> fails without modifying chest or inventory
  const failEmpty = chests.upgradeChestWithCost(chest.key, inv, 100);
  assert.equal(failEmpty.upgraded, false);
  assert.equal(failEmpty.reason, 'insufficient_resources');
  assert.equal(failEmpty.copperSpent, 0);
  assert.equal(chests.getChest(chest.key)?.tier, 1);

  // Provide ingots + wood, but insufficient copper (199 < 200) -> fails without consuming items
  inv.setMainSlot(0, { itemId: 'iron_ingot', count: 10, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'wood', count: 25, rarity: 'common', upgradeLevel: 0 });
  const failCopper = chests.upgradeChestWithCost(chest.key, inv, 199);
  assert.equal(failCopper.upgraded, false);
  assert.equal(failCopper.reason, 'insufficient_resources');
  assert.equal(inv.countItem('iron_ingot'), 10);
  assert.equal(inv.countItem('wood'), 25);

  // Fund exact copper (200) -> Tier 1 -> Tier 2 succeeds and deducts 8 iron_ingot + 20 wood + 200 copper
  const okT2 = chests.upgradeChestWithCost(chest.key, inv, 250);
  assert.equal(okT2.upgraded, true);
  assert.equal(okT2.copperSpent, 200);
  assert.equal(okT2.chest?.tier, 2);
  assert.equal(okT2.chest?.capacity, 36);
  assert.equal(okT2.chest?.name, 'Demir Sandık');
  assert.equal(inv.countItem('iron_ingot'), 2);
  assert.equal(inv.countItem('wood'), 5);

  // Fund Tier 2 -> Tier 3 (8 gold_ingot + 12 iron_ingot + 500 copper)
  inv.setMainSlot(2, { itemId: 'gold_ingot', count: 8, rarity: 'uncommon', upgradeLevel: 0 });
  inv.setMainSlot(3, { itemId: 'iron_ingot', count: 10, rarity: 'common', upgradeLevel: 0 }); // total 12 with remaining 2
  const okT3 = chests.upgradeChestWithCost(chest.key, inv, 600);
  assert.equal(okT3.upgraded, true);
  assert.equal(okT3.copperSpent, 500);
  assert.equal(okT3.chest?.tier, 3);
  assert.equal(okT3.chest?.capacity, 48);
  assert.equal(okT3.chest?.name, 'Altın Sandık');
  assert.equal(inv.countItem('gold_ingot'), 0);
  assert.equal(inv.countItem('iron_ingot'), 0);

  // Tier 3 -> further upgrade rejected with max_tier
  const failMax = chests.upgradeChestWithCost(chest.key, inv, 9999);
  assert.equal(failMax.upgraded, false);
  assert.equal(failMax.reason, 'max_tier');
  assert.equal(failMax.copperSpent, 0);
});

test('v3.7.0 ChestSystem preserves Pure and Flawless purity across single transfer, Quick Stack, sort, and serialize/restore without cross-stacking', () => {
  const inv = new InventorySystem(false);
  const chests = new ChestSystem();
  const chest = chests.createChest(18, 22);

  inv.setHotbarSlot(0, { itemId: 'iron_ore', count: 10, rarity: 'common', upgradeLevel: 0 });
  inv.setHotbarSlot(1, {
    itemId: 'iron_ore',
    count: 6,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'pure',
  });
  inv.setHotbarSlot(2, {
    itemId: 'iron_ore',
    count: 3,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'flawless',
  });
  inv.setMainSlot(0, {
    itemId: 'iron_ore',
    count: 4,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'pure',
  });
  inv.setMainSlot(1, {
    itemId: 'iron_ore',
    count: 8,
    rarity: 'common',
    upgradeLevel: 0,
  });

  // Shift+Click Pure iron_ore -> chest slot 0 must preserve purity: 'pure'
  assert.equal(chests.quickTransferSlot('hotbar', 1, chest.key, inv), true);
  assert.equal(inv.getSlot(1), null);
  assert.equal(chests.getSlot(chest.key, 0)?.purity, 'pure');
  assert.equal(chests.getSlot(chest.key, 0)?.count, 6);

  // Quick Stack MUST pull ONLY matching Pure iron_ore (4) from main[0], NOT Standard (10/8) or Flawless (3)!
  const moved = chests.quickStackToChest(chest.key, inv);
  assert.equal(moved, 4);
  assert.equal(chests.getSlot(chest.key, 0)?.purity, 'pure');
  assert.equal(chests.getSlot(chest.key, 0)?.count, 10);
  assert.equal(inv.getSlot(0)?.count, 10);
  assert.equal(inv.getSlot(0)?.purity, undefined);
  assert.equal(inv.getSlot(2)?.purity, 'flawless');
  assert.equal(inv.getSlot(2)?.count, 3);
  assert.equal(inv.getMainSlot(1)?.count, 8);

  // Move Standard and Flawless into chest -> MUST stay in 3 separate slots (never cross-merged)
  assert.equal(chests.quickTransferSlot('hotbar', 0, chest.key, inv), true);
  assert.equal(chests.quickTransferSlot('hotbar', 2, chest.key, inv), true);
  assert.equal(chests.getSlot(chest.key, 0)?.purity, 'pure');
  assert.equal(chests.getSlot(chest.key, 1)?.purity, undefined);
  assert.equal(chests.getSlot(chest.key, 2)?.purity, 'flawless');

  // Add another scattered Flawless iron_ore stack & sortChest -> merges only Flawless+Flawless
  chests.setSlot(chest.key, 14, {
    itemId: 'iron_ore',
    count: 2,
    rarity: 'common',
    upgradeLevel: 0,
    purity: 'flawless',
  });
  assert.equal(chests.sortChest(chest.key), true);

  const nonNull = chests
    .getChest(chest.key)!
    .slots.filter((s): s is NonNullable<typeof s> => s !== null);
  assert.equal(nonNull.length, 3);
  assert.equal(nonNull.find((s) => s.purity === 'flawless')?.count, 5);
  assert.equal(nonNull.find((s) => s.purity === 'pure')?.count, 10);
  assert.equal(nonNull.find((s) => s.purity === undefined)?.count, 10);

  // Serialize -> Restore preserves all purity tiers
  const restored = new ChestSystem();
  restored.restoreAll(chests.serializeAll());
  const restoredSlots = restored
    .getChest(chest.key)!
    .slots.filter((s): s is NonNullable<typeof s> => s !== null);
  assert.equal(restoredSlots.find((s) => s.purity === 'flawless')?.count, 5);
  assert.equal(restoredSlots.find((s) => s.purity === 'pure')?.count, 10);

  // Shift+Click Flawless back from chest -> player inventory preserves purity: 'flawless'
  const flawlessIdx = restored
    .getChest(chest.key)!
    .slots.findIndex((s) => s?.purity === 'flawless');
  assert.ok(flawlessIdx >= 0);
  assert.equal(restored.quickTransferSlot('chest', flawlessIdx, chest.key, inv), true);
  assert.equal(inv.getSlot(0)?.itemId, 'iron_ore');
  assert.equal(inv.getSlot(0)?.purity, 'flawless');
  assert.equal(inv.getSlot(0)?.count, 5);
});

test('v3.7.0 ChestSystem preserves legacy pre-v3.7.0 Tier 5 (56-slot) chests on restore without losing items past slot 48', () => {
  const chests = new ChestSystem();
  const legacySlots = Array.from({ length: 56 }, () => null as ReturnType<ChestSystem['getSlot']>);
  legacySlots[55] = {
    itemId: 'fire_ruby',
    count: 4,
    rarity: 'rare',
    upgradeLevel: 0,
    purity: 'flawless',
  };

  chests.restoreAll([
    {
      key: makeChestKey(99, 30),
      x: 99,
      y: 30,
      tier: 5,
      name: 'Kadim Sandık',
      capacity: 56,
      slots: legacySlots,
    },
  ]);

  const restored = chests.getChestAt(99, 30);
  assert.ok(restored);
  assert.equal(restored.capacity, 56);
  assert.equal(restored.slots[55]?.itemId, 'fire_ruby');
  assert.equal(restored.slots[55]?.purity, 'flawless');
  assert.equal(chests.upgradeChest(restored.key).upgraded, false);
});

test('ChestSystem blocks breaking a non-empty chest and allows breaking once emptied', () => {
  const chests = new ChestSystem();
  chests.createChest(15, 25);
  const key = makeChestKey(15, 25);

  assert.equal(chests.canBreakChestAt(15, 25), true);

  chests.setSlot(key, 3, { itemId: 'torch', count: 10, rarity: 'common', upgradeLevel: 0 });
  assert.equal(chests.isChestEmpty(key), false);
  assert.equal(chests.canBreakChestAt(15, 25), false);
  assert.equal(chests.removeChestAt(15, 25), false);
  assert.equal(chests.hasChestAt(15, 25), true);

  chests.setSlot(key, 3, null);
  assert.equal(chests.canBreakChestAt(15, 25), true);
  assert.equal(chests.removeChestAt(15, 25), true);
  assert.equal(chests.hasChestAt(15, 25), false);
});

test('ChestSystem supports Shift+Click quickTransfer, quickStackToChest, and sortChest', () => {
  const inv = new InventorySystem(false);
  const chests = new ChestSystem();
  const chest = chests.createChest(8, 12);

  inv.setHotbarSlot(0, { itemId: 'dirt', count: 30, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(0, { itemId: 'dirt', count: 25, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'stone', count: 15, rarity: 'common', upgradeLevel: 0 });

  // Shift+Click from hotbar[0] -> chest
  assert.equal(chests.quickTransferSlot('hotbar', 0, chest.key, inv), true);
  assert.equal(inv.getSlot(0), null);
  assert.equal(chests.getSlot(chest.key, 0)?.itemId, 'dirt');
  assert.equal(chests.getSlot(chest.key, 0)?.count, 30);

  // Quick-stack should pull matching dirt (25) from main[0] but leave unmatched stone (15) in main[1]
  const moved = chests.quickStackToChest(chest.key, inv);
  assert.equal(moved, 25);
  assert.equal(inv.getMainSlot(0), null);
  assert.equal(inv.getMainSlot(1)?.itemId, 'stone');
  assert.equal(chests.getSlot(chest.key, 0)?.count, 55);

  // Add scattered items and verify sortChest compacts and merges
  chests.setSlot(chest.key, 10, { itemId: 'dirt', count: 10, rarity: 'common', upgradeLevel: 0 });
  chests.setSlot(chest.key, 15, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  assert.equal(chests.sortChest(chest.key), true);

  assert.equal(chests.getSlot(chest.key, 0)?.itemId, 'iron_helmet');
  assert.equal(chests.getSlot(chest.key, 1)?.itemId, 'dirt');
  assert.equal(chests.getSlot(chest.key, 1)?.count, 65);
  assert.equal(chests.getSlot(chest.key, 10), null);

  // Shift+Click back from chest[1] -> player inventory
  assert.equal(chests.quickTransferSlot('chest', 1, chest.key, inv), true);
  assert.equal(chests.getSlot(chest.key, 1), null);
  assert.equal(inv.getSlot(0)?.itemId, 'dirt');
  assert.equal(inv.getSlot(0)?.count, 65);
});
