import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllNpcs, getNpcById, TRAVELING_MERCHANT_DEFINITION } from '../data/NPCRegistry';
import { buildNpcShopStock, getNpcBuybackPrice, getNpcSellPrice } from './economyLogic';
import { getReforgeCost } from './itemQualityLogic';
import {
  countNearbyNpcNeighbors,
  evaluateNpcHappiness,
  formatHappinessPriceBadge,
  NPC_HAPPINESS_PROFILES,
  resolveHappinessTier,
} from './npcHappinessLogic';

test('v3.6.0 All 8 NPCs define favorite and disliked biomes in both NPCRegistry and NPC_HAPPINESS_PROFILES', () => {
  const allNpcs = [...getAllNpcs(), TRAVELING_MERCHANT_DEFINITION];
  assert.equal(allNpcs.length, 8);
  for (const npc of allNpcs) {
    const profile = NPC_HAPPINESS_PROFILES[npc.id];
    assert.ok(profile, `Missing happiness profile for ${npc.id}`);
    assert.ok(profile.favoriteBiomes.length >= 1, `${npc.id} needs >= 1 favorite biome`);
    if (!profile.isWanderer) {
      assert.ok(profile.dislikedBiomes.length >= 1, `${npc.id} needs >= 1 disliked biome`);
    }
    assert.ok(npc.favoriteBiomes && npc.favoriteBiomes.length >= 1);
  }
});

test('v3.6.0 evaluateNpcHappiness computes exact biome/neighbor/housing scores, tiers, and buy/sell multipliers', () => {
  // Very happy: Borin in earth_highlands (favorite +18) + housed (+5) + 1 neighbor (+10) = 133 -> very_happy (0.80x buy, 1.15x sell)
  const veryHappy = evaluateNpcHappiness('blacksmith', 'earth_highlands', 1, true);
  assert.equal(veryHappy.tier, 'very_happy');
  assert.ok(veryHappy.score >= 120);
  assert.equal(veryHappy.priceMultiplier, 0.8);
  assert.equal(veryHappy.sellMultiplier, 1.15);
  assert.equal(veryHappy.unlocksBonusOffer, true);
  assert.ok(formatHappinessPriceBadge(veryHappy).includes('-%20'));

  // Happy: Mira in starter_forest (favorite +18) + unhoused (+0) + 3 neighbors (+0) = 118 -> happy (0.90x buy, 1.08x sell)
  const happy = evaluateNpcHappiness('merchant', 'starter_forest', 3, false);
  assert.equal(happy.tier, 'happy');
  assert.equal(happy.priceMultiplier, 0.9);
  assert.equal(happy.sellMultiplier, 1.08);
  assert.equal(happy.unlocksBonusOffer, false);

  // Neutral: Guide in earth_highlands (neutral 0) + unhoused (0) + 0 neighbors (0) = 100 -> neutral
  const neutral = evaluateNpcHappiness('guide', 'earth_highlands', 0, false);
  assert.equal(neutral.tier, 'neutral');
  assert.equal(neutral.priceMultiplier, 1.0);
  assert.equal(neutral.sellMultiplier, 1.0);

  // Unhappy: Mira in fire_volcanic (disliked -12) + crowded 5 neighbors (-16) + housed (+5) = 77 -> unhappy (1.15x buy, 0.92x sell)
  const unhappy = evaluateNpcHappiness('merchant', 'fire_volcanic', 5, true);
  assert.equal(unhappy.tier, 'unhappy');
  assert.ok(unhappy.score < 90);
  assert.equal(unhappy.priceMultiplier, 1.15);
  assert.equal(unhappy.sellMultiplier, 0.92);
  assert.equal(unhappy.unlocksBonusOffer, false);

  assert.equal(resolveHappinessTier(120).tier, 'very_happy');
  assert.equal(resolveHappinessTier(105).tier, 'happy');
  assert.equal(resolveHappinessTier(90).tier, 'neutral');
  assert.equal(resolveHappinessTier(89).tier, 'unhappy');

  // Neighbor distance radius <= 28 tiles
  const neighbors = countNearbyNpcNeighbors('merchant', 100, 50, [
    { id: 'merchant', tileX: 100, tileY: 50 },
    { id: 'blacksmith', tileX: 120, tileY: 50 }, // 20 tiles -> counted
    { id: 'alchemist', tileX: 128, tileY: 50 }, // 28 tiles -> counted
    { id: 'mage', tileX: 140, tileY: 50 }, // 40 tiles -> NOT counted
  ]);
  assert.equal(neighbors, 2);
});

test('v3.6.0 Economy anti-exploit invariant: sell price is ALWAYS strictly below buy price even at Very Happy (0.80x buy / 1.15x sell)', () => {
  const tiers = [
    { buy: 0.8, sell: 1.15 },
    { buy: 0.9, sell: 1.08 },
    { buy: 1.0, sell: 1.0 },
    { buy: 1.15, sell: 0.92 },
  ];
  const allItems = getAllItems();
  const npcs = getAllNpcs();

  for (const npc of npcs) {
    for (const tier of tiers) {
      for (const item of allItems) {
        if ((item.baseValueCopper ?? 0) <= 0) {
          continue;
        }
        const buyPrice = getNpcSellPrice(item, npc.id, undefined, tier.buy);
        const sellPrice = getNpcBuybackPrice(item, npc.id, tier.sell, tier.buy);
        assert.ok(
          sellPrice < buyPrice,
          `Anti-exploit failed for ${item.id} at ${npc.id} (buy=${buyPrice}, sell=${sellPrice})`
        );
      }
    }
  }
});

test('v3.6.0 Very Happy unlocks bonus shop items and applies Borin happiness discount to Reforge copper cost', () => {
  const mira = getNpcById('merchant');
  assert.ok(mira);

  const neutralEval = evaluateNpcHappiness(mira.id, 'fire_volcanic', 2, true);
  const veryHappyEval = evaluateNpcHappiness(
    mira.id,
    NPC_HAPPINESS_PROFILES[mira.id].favoriteBiomes[0],
    1,
    true
  );
  assert.equal(veryHappyEval.tier, 'very_happy');

  const neutralStock = buildNpcShopStock(mira.id, [], {}, undefined, neutralEval);
  const veryHappyStock = buildNpcShopStock(mira.id, [], {}, undefined, veryHappyEval);

  const mannequinNeutral = neutralStock.find((s) => s.itemId === 'armor_mannequin');
  const mannequinHappy = veryHappyStock.find((s) => s.itemId === 'armor_mannequin');
  assert.ok(mannequinNeutral && mannequinHappy);
  assert.equal(mannequinNeutral.unlocked, false);
  assert.equal(mannequinHappy.unlocked, true);
  assert.equal(mannequinHappy.isHappinessBonus, true);
  assert.ok(mannequinHappy.priceCopper < (mannequinHappy.basePriceCopper ?? Infinity));

  // Borin reforge discount check
  const sword = getItemById('iron_sword');
  assert.ok(sword);
  const neutralReforge = getReforgeCost(sword, 'rare', 1, 'none', 1.0);
  const veryHappyReforge = getReforgeCost(sword, 'rare', 1, 'none', 0.8);
  const unhappyReforge = getReforgeCost(sword, 'rare', 1, 'none', 1.15);

  assert.equal(veryHappyReforge.preHappinessCopperCost, neutralReforge.copperCost);
  assert.ok(veryHappyReforge.copperCost < neutralReforge.copperCost);
  assert.ok(unhappyReforge.copperCost > neutralReforge.copperCost);
});
