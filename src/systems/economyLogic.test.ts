import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllNpcs } from '../data/NPCRegistry';
import { InventorySystem } from './InventorySystem';
import {
  buildNpcShopStock,
  canSellItemToNpc,
  executeBuyFromNpc,
  executeSellToNpc,
  getNpcBuybackPrice,
  getNpcSellPrice,
  NON_SELLABLE_ITEM_IDS,
} from './economyLogic';

test('buyback price is strictly lower than sell price for every item and every NPC (no infinite money loop)', () => {
  const allItems = getAllItems();
  const allNpcs = getAllNpcs();
  assert.ok(allItems.length > 30);
  assert.equal(allNpcs.length, 7);

  for (const npc of allNpcs) {
    for (const item of allItems) {
      const sellPrice = getNpcSellPrice(item, npc.id);
      const buybackPrice = getNpcBuybackPrice(item, npc.id);
      assert.ok(
        buybackPrice < sellPrice,
        `Exploit risk on ${item.id} for ${npc.id}: buyback=${buybackPrice} >= sell=${sellPrice}`
      );
      assert.ok(buybackPrice >= 1);
    }

    // Also verify explicit shop offers (with priceOverrideCopper) cannot be exploited
    for (const offer of npc.shopOffers) {
      const item = getItemById(offer.itemId);
      assert.ok(item, `Missing shop item ${offer.itemId}`);
      const offerSell = getNpcSellPrice(item, npc.id, offer.priceOverrideCopper);
      const buyback = getNpcBuybackPrice(item, npc.id);
      assert.ok(
        buyback < offerSell,
        `Exploit risk on shop offer ${offer.itemId} for ${npc.id}: buyback=${buyback} >= offerSell=${offerSell}`
      );
    }
  }
});

test('canSellItemToNpc rejects quest items and mandatory progression cores/seals while allowing standard items', () => {
  for (const blockedId of NON_SELLABLE_ITEM_IDS) {
    const item = getItemById(blockedId);
    assert.ok(item, `Expected non-sellable item ${blockedId} in registry`);
    const check = canSellItemToNpc(item);
    assert.equal(check.allowed, false, `${blockedId} must not be sellable`);
    assert.ok(check.reason && check.reason.length > 0);
  }

  const rootSeal = getItemById('root_seal');
  assert.ok(rootSeal);
  assert.ok(rootSeal.summonBossId);
  assert.equal(canSellItemToNpc(rootSeal).allowed, false);

  // Explicit category === 'quest' item must also be non-sellable
  assert.equal(
    canSellItemToNpc({
      id: 'test_quest_relic',
      name: 'Görev Kalıntısı',
      category: 'quest',
      baseRarity: 'rare',
      stackLimit: 1,
      iconKey: 'item_root_seal',
      description: 'Test görev eşyası',
    }).allowed,
    false
  );

  const torch = getItemById('torch');
  const ironSword = getItemById('iron_sword');
  assert.ok(torch && ironSword);
  assert.equal(canSellItemToNpc(torch).allowed, true);
  assert.equal(canSellItemToNpc(ironSword).allowed, true);
});

test('specialist NPCs pay higher buyback rates for their preferred item categories', () => {
  const ironSword = getItemById('iron_sword');
  const healthPotion = getItemById('health_potion');
  assert.ok(ironSword && healthPotion);

  // Blacksmith prefers weapons/armor/processed -> pays more for iron_sword than Merchant
  assert.ok(
    getNpcBuybackPrice(ironSword, 'blacksmith') > getNpcBuybackPrice(ironSword, 'merchant')
  );

  // Merchant prefers consumable/block/material -> pays more for health_potion than Blacksmith
  assert.ok(
    getNpcBuybackPrice(healthPotion, 'merchant') > getNpcBuybackPrice(healthPotion, 'blacksmith')
  );

  // Fisherman pays 55% specialist buyback on fish (higher than non-fish-specialist Blacksmith and strictly < sell price)
  const riverTrout = getItemById('river_trout');
  const goldenKoi = getItemById('golden_koi');
  assert.ok(riverTrout && goldenKoi);
  assert.ok(
    getNpcBuybackPrice(riverTrout, 'fisherman') > getNpcBuybackPrice(riverTrout, 'blacksmith')
  );
  assert.ok(
    getNpcBuybackPrice(goldenKoi, 'fisherman') > getNpcBuybackPrice(goldenKoi, 'blacksmith')
  );
  assert.ok(
    getNpcBuybackPrice(goldenKoi, 'fisherman') < getNpcSellPrice(goldenKoi, 'fisherman')
  );
});

test('executeBuyFromNpc is strictly atomic on success, insufficient copper, and full inventory', () => {
  const inventory = new InventorySystem(false);
  const stock = buildNpcShopStock('merchant', []);
  const torchOffer = stock.find((s) => s.itemId === 'torch');
  assert.ok(torchOffer);

  // 1. Successful buy of 5 torches
  const buyOk = executeBuyFromNpc({
    npcId: 'merchant',
    itemId: 'torch',
    quantity: 5,
    stock,
    wallet: { copper: 500, ancientTokens: 2 },
    inventory,
  });
  assert.equal(buyOk.ok, true);
  assert.equal(buyOk.boughtCount, 5);
  assert.equal(buyOk.totalCostCopper, torchOffer.priceCopper * 5);
  assert.equal(buyOk.nextWallet.copper, 500 - torchOffer.priceCopper * 5);
  assert.equal(buyOk.nextWallet.ancientTokens, 2);
  assert.equal(inventory.countItem('torch'), 5);
  const updatedTorch = buyOk.nextStock.find((s) => s.itemId === 'torch');
  assert.equal(updatedTorch?.remainingStock, torchOffer.maxStock - 5);

  // 2. Insufficient copper -> no mutation to wallet, stock, or inventory
  const buyPoor = executeBuyFromNpc({
    npcId: 'merchant',
    itemId: 'torch',
    quantity: 5,
    stock: buyOk.nextStock,
    wallet: { copper: 1, ancientTokens: 0 },
    inventory,
  });
  assert.equal(buyPoor.ok, false);
  assert.equal(buyPoor.nextWallet.copper, 1);
  assert.equal(inventory.countItem('torch'), 5);
  assert.equal(
    buyPoor.nextStock.find((s) => s.itemId === 'torch')?.remainingStock,
    torchOffer.maxStock - 5
  );

  // 3. Full inventory -> strictly atomic failure (copper & stock untouched)
  const fullInv = new InventorySystem(false);
  const snap = fullInv.getFullSnapshot();
  for (let i = 0; i < snap.hotbar.length; i += 1) {
    fullInv.setHotbarSlot(i, { itemId: 'iron_sword', count: 1, rarity: 'common', upgradeLevel: 0 });
  }
  for (let i = 0; i < snap.main.length; i += 1) {
    fullInv.setMainSlot(i, { itemId: 'iron_sword', count: 1, rarity: 'common', upgradeLevel: 0 });
  }

  const buyFull = executeBuyFromNpc({
    npcId: 'merchant',
    itemId: 'torch',
    quantity: 1,
    stock: buyOk.nextStock,
    wallet: { copper: 1000, ancientTokens: 0 },
    inventory: fullInv,
  });
  assert.equal(buyFull.ok, false);
  assert.equal(buyFull.nextWallet.copper, 1000);
  assert.equal(fullInv.countItem('torch'), 0);
  assert.equal(
    buyFull.nextStock.find((s) => s.itemId === 'torch')?.remainingStock,
    torchOffer.maxStock - 5
  );
});

test('executeSellToNpc handles single sell, bulk sell, and blocks non-sellable quest/core items', () => {
  const inventory = new InventorySystem(false);
  inventory.setHotbarSlot(0, { itemId: 'wood', count: 10, rarity: 'common', upgradeLevel: 0 });
  inventory.setHotbarSlot(1, { itemId: 'fire_core', count: 1, rarity: 'epic', upgradeLevel: 0 });

  const woodDef = getItemById('wood');
  assert.ok(woodDef);
  const unitPrice = getNpcBuybackPrice(woodDef, 'merchant');

  // Single sell (1 of 10)
  const sellOne = executeSellToNpc({
    npcId: 'merchant',
    container: 'hotbar',
    slotIndex: 0,
    quantity: 1,
    wallet: { copper: 50, ancientTokens: 0 },
    inventory,
  });
  assert.equal(sellOne.ok, true);
  assert.equal(sellOne.soldCount, 1);
  assert.equal(sellOne.earnedCopper, unitPrice);
  assert.equal(sellOne.nextWallet.copper, 50 + unitPrice);
  assert.equal(inventory.getSlot(0)?.count, 9);

  // Bulk sell (all remaining 9)
  const sellAll = executeSellToNpc({
    npcId: 'merchant',
    container: 'hotbar',
    slotIndex: 0,
    quantity: 999,
    wallet: sellOne.nextWallet,
    inventory,
  });
  assert.equal(sellAll.ok, true);
  assert.equal(sellAll.soldCount, 9);
  assert.equal(sellAll.earnedCopper, unitPrice * 9);
  assert.equal(sellAll.nextWallet.copper, 50 + unitPrice * 10);
  assert.equal(inventory.getSlot(0), null);

  // Non-sellable mandatory core rejected without mutating slot or wallet
  const sellCore = executeSellToNpc({
    npcId: 'merchant',
    container: 'hotbar',
    slotIndex: 1,
    quantity: 1,
    wallet: sellAll.nextWallet,
    inventory,
  });
  assert.equal(sellCore.ok, false);
  assert.equal(inventory.getSlot(1)?.itemId, 'fire_core');
  assert.equal(sellCore.nextWallet.copper, sellAll.nextWallet.copper);
});
