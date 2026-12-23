import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import type { PlayerShopState } from '../data/types';
import { getNpcBuybackPrice } from './economyLogic';
import { InventorySystem } from './InventorySystem';
import {
  canListItemInPlayerShop,
  computeRecommendedPriceCopper,
  createEmptyPlayerShopState,
  DEFAULT_PLAYER_SHOP_NAME,
  evaluateCustomerPurchaseChance,
  normalizePlayerShopName,
  normalizePlayerShopSaveData,
  PLAYER_SHOP_MAX_RECENT_SALES,
  PLAYER_SHOP_SLOT_COUNT,
  PLAYER_SHOP_VISIT_INTERVAL_MINUTES,
  simulateShopCustomerVisit,
} from './playerShopLogic';
import { getSettlementTierFromHousedCount, PlayerShopSystem } from './PlayerShopSystem';

test('canListItemInPlayerShop allows standard items and blocks quest/boss core items', () => {
  const wood = getItemById('wood');
  const emberWool = getItemById('ember_wool');
  const fireCore = getItemById('fire_core');
  const balanceSeal = getItemById('ancient_balance_seal');

  assert.ok(wood, 'wood must exist');
  assert.ok(emberWool, 'ember_wool must exist');
  assert.ok(fireCore, 'fire_core must exist');
  assert.ok(balanceSeal, 'ancient_balance_seal must exist');

  assert.equal(canListItemInPlayerShop(wood).allowed, true);
  assert.equal(canListItemInPlayerShop(emberWool).allowed, true);
  assert.equal(canListItemInPlayerShop(fireCore).allowed, false);
  assert.equal(canListItemInPlayerShop(balanceSeal).allowed, false);
});

test('computeRecommendedPriceCopper scales with rarity, upgrade, and enchant and beats NPC buyback', () => {
  const sword = getItemById('iron_sword');
  assert.ok(sword, 'iron_sword must exist');

  const commonBase = computeRecommendedPriceCopper(sword, 'common', undefined, 0);
  const npcBuyback = getNpcBuybackPrice(sword, 'merchant');
  const rarePrice = computeRecommendedPriceCopper(sword, 'rare', undefined, 0);
  const upgradedPrice = computeRecommendedPriceCopper(sword, 'common', undefined, 5);
  const enchantedPrice = computeRecommendedPriceCopper(sword, 'common', 'blazing_edge', 0);

  assert.ok(commonBase > npcBuyback, 'Recommended shop price must beat NPC buyback');
  assert.ok(rarePrice > commonBase, 'Higher rarity must increase recommended price');
  assert.ok(upgradedPrice > commonBase, 'Higher upgrade level must increase recommended price');
  assert.ok(enchantedPrice > commonBase, 'Enchantment must increase recommended price');
});

test('evaluateCustomerPurchaseChance follows price curve, settlement tier bonus, and night penalty', () => {
  const cheap = evaluateCustomerPurchaseChance(85, 100, 'camp', true);
  const fair = evaluateCustomerPurchaseChance(105, 100, 'camp', true);
  const medium = evaluateCustomerPurchaseChance(120, 100, 'camp', true);
  const low = evaluateCustomerPurchaseChance(140, 100, 'camp', true);
  const overpriced = evaluateCustomerPurchaseChance(150, 100, 'camp', true);

  assert.equal(cheap.demandTier, 'high');
  assert.equal(fair.demandTier, 'high');
  assert.equal(medium.demandTier, 'medium');
  assert.equal(low.demandTier, 'low');
  assert.equal(overpriced.demandTier, 'overpriced');
  assert.equal(overpriced.chance, 0);
  assert.ok(cheap.chance > fair.chance);
  assert.ok(fair.chance > medium.chance);
  assert.ok(medium.chance > low.chance);

  const cityDay = evaluateCustomerPurchaseChance(100, 100, 'city', true);
  const campDay = evaluateCustomerPurchaseChance(100, 100, 'camp', true);
  const cityNight = evaluateCustomerPurchaseChance(100, 100, 'city', false);

  assert.ok(cityDay.chance > campDay.chance, 'City settlement tier must boost purchase chance');
  assert.ok(cityNight.chance < cityDay.chance, 'Night visits must reduce purchase chance');
  assert.ok(cityDay.chance <= 0.95);
});

test('simulateShopCustomerVisit handles open/closed, overpriced refusal, deterministic sales, and 12-log cap', () => {
  const emberWool = getItemById('ember_wool');
  assert.ok(emberWool);
  const rec = computeRecommendedPriceCopper(emberWool, 'rare', undefined, 0);

  let shop: PlayerShopState = {
    ...createEmptyPlayerShopState(),
    stallTile: { x: 40, y: 120 },
    isOpen: false,
    listings: [
      {
        slotIndex: 0,
        itemId: 'ember_wool',
        count: 5,
        rarity: 'rare' as const,
        upgradeLevel: 0,
        unitPriceCopper: rec,
      },
    ],
  };

  // Closed shop never sells
  const closedRes = simulateShopCustomerVisit(
    shop,
    { settlementTier: 'village', isDay: true, day: 1, minuteOfDay: 600 },
    () => 0.1
  );
  assert.equal(closedRes.purchased, false);
  assert.equal(closedRes.reason, 'closed');

  // Overpriced listing refuses sale
  const overpricedShop = {
    ...shop,
    isOpen: true,
    listings: [{ ...shop.listings[0], unitPriceCopper: rec * 3 }],
  };
  const overpricedRes = simulateShopCustomerVisit(
    overpricedShop,
    { settlementTier: 'city', isDay: true, day: 1, minuteOfDay: 600, forcePurchase: true },
    () => 0.05
  );
  assert.equal(overpricedRes.purchased, false);
  assert.equal(overpricedRes.reason, 'overpriced_all');

  // Open fair-priced shop sells and caps recentSales at PLAYER_SHOP_MAX_RECENT_SALES
  shop = {
    ...shop,
    isOpen: true,
    listings: [{ ...shop.listings[0], count: 40 }],
  };
  for (let i = 0; i < PLAYER_SHOP_MAX_RECENT_SALES + 4; i += 1) {
    const res = simulateShopCustomerVisit(
      shop,
      {
        settlementTier: 'town',
        isDay: true,
        day: 1,
        minuteOfDay: 480 + i * 15,
        housedNpcIds: ['merchant', 'blacksmith'],
        forcePurchase: true,
      },
      () => 0.01 // buys qty 1
    );
    assert.equal(res.purchased, true);
    assert.ok(res.sale);
    shop = res.nextShop;
  }

  assert.equal(shop.recentSales.length, PLAYER_SHOP_MAX_RECENT_SALES);
  assert.equal(shop.totalItemsSold, PLAYER_SHOP_MAX_RECENT_SALES + 4);
  assert.equal(shop.vaultCopper, shop.totalRevenueCopper);
  assert.ok(shop.vaultCopper > 0);
});

test('PlayerShopSystem enforces 6-shelf limit, inventory round-trip, break protection, 45m tick, and vault collection', () => {
  const inv = new InventorySystem();
  inv.clearAll();
  const shopSys = new PlayerShopSystem();
  shopSys.registerStall(12, 88);
  shopSys.setShopName('  Element Çarşısı  ');
  assert.equal(shopSys.getState().shopName, 'Element Çarşısı');
  assert.equal(shopSys.canBreakStallAt(12, 88), true);

  // Add 7 distinct items to inventory
  const distinctItems = [
    'wood',
    'stone',
    'coal',
    'iron_ore',
    'ember_wool',
    'aqua_dew',
    'cloud_fleece',
  ];
  for (const id of distinctItems) {
    inv.addItem(id, 4);
  }

  // Fill all 6 shelves
  for (let i = 0; i < PLAYER_SHOP_SLOT_COUNT; i += 1) {
    const res = shopSys.listItemFromInventory(inv, 'hotbar', i, 2);
    assert.equal(res.ok, true, `Shelf ${i} should accept item ${distinctItems[i]}`);
  }
  assert.equal(shopSys.getState().listings.length, PLAYER_SHOP_SLOT_COUNT);
  assert.equal(shopSys.canBreakStallAt(12, 88), false, 'Non-empty stall must block breaking');

  // 7th distinct item must be rejected
  const overflowRes = shopSys.listItemFromInventory(inv, 'hotbar', 6, 1);
  assert.equal(overflowRes.ok, false);

  // Update price on shelf 0
  const priceRes = shopSys.updateListingPrice(0, 25);
  assert.equal(priceRes.ok, true);
  assert.equal(shopSys.getState().listings[0].unitPriceCopper, 25);

  // 44 minutes does not trigger visit yet; +1 minute (45 total) triggers visit check
  const earlyTick = shopSys.onTimeTick(PLAYER_SHOP_VISIT_INTERVAL_MINUTES - 1, {
    settlementTier: 'city',
    isDay: true,
    day: 2,
    minuteOfDay: 600,
    housedNpcIds: ['merchant'],
  });
  assert.equal(earlyTick, null);

  // Trigger guaranteed visit to populate vault
  const visit = shopSys.triggerVisitNow(
    {
      settlementTier: 'city',
      isDay: true,
      day: 2,
      minuteOfDay: 645,
      housedNpcIds: ['merchant'],
    },
    true
  );
  assert.equal(visit.purchased, true);
  assert.ok(shopSys.getState().vaultCopper > 0);

  // Remove all remaining shelves back to inventory
  const remainingSlotIndices = shopSys.getState().listings.map((l) => l.slotIndex);
  for (const slotIdx of remainingSlotIndices) {
    const rm = shopSys.removeListingToInventory(inv, slotIdx);
    assert.equal(rm.ok, true);
  }
  assert.equal(shopSys.getState().listings.length, 0);

  // Still cannot break stall while vault has copper
  assert.equal(shopSys.canBreakStallAt(12, 88), false);

  // Collect vault -> now breakable
  const collected = shopSys.collectVault();
  assert.ok(collected.collectedCopper > 0);
  assert.equal(shopSys.getState().vaultCopper, 0);
  assert.equal(shopSys.canBreakStallAt(12, 88), true);

  shopSys.removeStallAt(12, 88);
  assert.equal(shopSys.getState().stallTile, null);
});

test('normalizePlayerShopSaveData sanitizes corrupt payloads and getSettlementTierFromHousedCount maps 7 NPCs to city', () => {
  assert.equal(normalizePlayerShopName('   '), DEFAULT_PLAYER_SHOP_NAME);
  assert.equal(normalizePlayerShopSaveData(null), null);

  const sanitized = normalizePlayerShopSaveData({
    stallTile: { x: 15.9, y: 80.2 },
    shopName: '  ',
    isOpen: 'invalid',
    vaultCopper: -50,
    listings: [
      {
        slotIndex: 0,
        itemId: 'ember_wool',
        count: 3,
        rarity: 'rare',
        upgradeLevel: 0,
        unitPriceCopper: 90,
      },
      {
        slotIndex: 0, // duplicate slot -> skipped
        itemId: 'wood',
        count: 5,
        rarity: 'common',
        upgradeLevel: 0,
        unitPriceCopper: 10,
      },
      {
        slotIndex: 99, // out of bounds -> skipped
        itemId: 'wood',
        count: 5,
        rarity: 'common',
        upgradeLevel: 0,
        unitPriceCopper: 10,
      },
      {
        slotIndex: 1,
        itemId: 'nonexistent_item_id', // invalid item -> skipped
        count: 2,
        rarity: 'common',
        upgradeLevel: 0,
        unitPriceCopper: 10,
      },
    ],
    recentSales: [],
    totalRevenueCopper: 120,
    totalItemsSold: 4,
  });

  assert.ok(sanitized);
  assert.deepEqual(sanitized.stallTile, { x: 15, y: 80 });
  assert.equal(sanitized.shopName, DEFAULT_PLAYER_SHOP_NAME);
  assert.equal(sanitized.isOpen, true);
  assert.equal(sanitized.vaultCopper, 0);
  assert.equal(sanitized.listings.length, 1);
  assert.equal(sanitized.listings[0].itemId, 'ember_wool');

  assert.equal(getSettlementTierFromHousedCount(0), 'camp');
  assert.equal(getSettlementTierFromHousedCount(2), 'outpost');
  assert.equal(getSettlementTierFromHousedCount(3), 'village');
  assert.equal(getSettlementTierFromHousedCount(5), 'town');
  assert.equal(getSettlementTierFromHousedCount(7), 'city');
});
