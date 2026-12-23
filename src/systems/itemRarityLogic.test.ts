import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllFish } from '../data/FishRegistry';
import { FISHING_TREASURE_TABLE } from './fishingLogic';
import {
  auditItemRarityCatalog,
  LEGENDARY_PINNACLE_ITEM_IDS,
  resolveCanonicalItemRarity,
  STANDARD_RARITY_TIERS,
} from './itemRarityLogic';

test('v4.0.1 ItemRegistry strictly adheres to 5-tier standard rarity with zero mythic baseRarity and zero unclassified items', () => {
  const items = getAllItems();
  const audit = auditItemRarityCatalog(items);

  assert.equal(audit.unclassifiedIds.length, 0, `Unclassified items: ${audit.unclassifiedIds.join(', ')}`);
  assert.equal(audit.mythicCount, 0, 'No ItemRegistry item may carry mythic baseRarity');
  assert.deepEqual(
    audit.issues,
    [],
    `Found rarity mismatches: ${audit.issues
      .slice(0, 10)
      .map((i) => `${i.itemId} (${i.actual} != ${i.expected})`)
      .join(', ')}`
  );

  // Exact sum of 5 tiers equals total catalog size
  const tierSum = STANDARD_RARITY_TIERS.reduce((sum, tier) => sum + audit.counts[tier], 0);
  assert.equal(tierSum, audit.totalItems);
  assert.equal(audit.counts.legendary, LEGENDARY_PINNACLE_ITEM_IDS.size);
  assert.ok(audit.counts.legendary <= 18, 'Legendary tier must remain exclusive to pinnacle endgame items');
});

test('v4.0.1 all natural terrain, building blocks, bricks, walls, and basic furniture are strictly common', () => {
  const mustBeCommon = [
    'dirt',
    'stone',
    'deep_stone',
    'lava_rock',
    'cloud_block',
    'sky_stone',
    'volcanic_rock',
    'sand',
    'ocean_stone',
    'ancient_stone',
    'mossy_stone',
    'snow_block',
    'ice_block',
    'storm_stone',
    'dungeon_brick',
    'sunplate_brick',
    'planks',
    'stone_wall',
    'frost_wall',
    'storm_wall',
    'torch',
    'wooden_chest',
    'display_pedestal',
    'abyss_basalt',
    'obsidian_slate',
  ];

  for (const id of mustBeCommon) {
    const item = getItemById(id);
    assert.ok(item, `Missing block item: ${id}`);
    assert.equal(item.baseRarity, 'common', `Block ${id} must be common`);
  }
});

test('v4.0.1 ore/tool progression escalates cleanly across common -> uncommon -> rare -> epic -> legendary', () => {
  assert.equal(getItemById('copper_ore')?.baseRarity, 'common');
  assert.equal(getItemById('copper_pickaxe')?.baseRarity, 'common');
  assert.equal(getItemById('iron_ore')?.baseRarity, 'uncommon');
  assert.equal(getItemById('iron_pickaxe')?.baseRarity, 'uncommon');
  assert.equal(getItemById('iron_dagger')?.baseRarity, 'uncommon');
  assert.equal(getItemById('fire_iron_ore')?.baseRarity, 'rare');
  assert.equal(getItemById('fire_pickaxe')?.baseRarity, 'rare');
  assert.equal(getItemById('meteor_ore')?.baseRarity, 'epic');
  assert.equal(getItemById('ancient_pickaxe')?.baseRarity, 'epic');
  assert.equal(getItemById('echo_shard')?.baseRarity, 'epic');
  assert.equal(getItemById('blade_of_balance')?.baseRarity, 'legendary');
  assert.equal(getItemById('crown_of_balance')?.baseRarity, 'legendary');
  assert.equal(getItemById('acc_expert_balance_core')?.baseRarity, 'legendary');
  assert.equal(getItemById('greatsword_abyss_rend')?.baseRarity, 'legendary');
  assert.equal(getItemById('acc_expert_abyss_heart')?.baseRarity, 'legendary');
});

test('v4.0.1 FishRegistry and fishing treasure table rarities match ItemRegistry baseRarity', () => {
  for (const fish of getAllFish()) {
    const item = getItemById(fish.itemId);
    assert.ok(item, `Missing fish item: ${fish.itemId}`);
    assert.equal(
      fish.rarity,
      item.baseRarity,
      `FishRegistry rarity mismatch for ${fish.id}: ${fish.rarity} vs ${item.baseRarity}`
    );
  }

  for (const entry of FISHING_TREASURE_TABLE) {
    if (!entry.itemId) continue;
    const item = getItemById(entry.itemId);
    assert.ok(item, `Missing fishing treasure item: ${entry.itemId}`);
    assert.equal(
      entry.rarity,
      resolveCanonicalItemRarity(item),
      `Fishing treasure rarity mismatch for ${entry.itemId}: ${entry.rarity} vs ${item.baseRarity}`
    );
  }
});
