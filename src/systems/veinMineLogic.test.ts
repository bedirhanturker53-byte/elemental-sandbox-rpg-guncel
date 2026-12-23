import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { WorldData } from '../world/WorldData';
import {
  collectConnectedOreVein,
  getPickaxeMaxVeinBlocks,
  isOreBlock,
  ORE_BLOCK_IDS,
} from './veinMineLogic';

test('v3.6.2 getPickaxeMaxVeinBlocks enforces exact graduated cap ladder across all 9 pickaxes', () => {
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('wooden_pickaxe')), 1);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('stone_pickaxe')), 1);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('copper_pickaxe')), 3);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('iron_pickaxe')), 3);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('gold_pickaxe')), 6);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('fire_pickaxe')), 10);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('frost_pickaxe')), 10);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('volt_pickaxe')), 10);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('ancient_pickaxe')), 16);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('pickaxe_abyss')), 16);

  // Non-pickaxe tools and weapons never vein-mine (>1)
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('wooden_axe')), 1);
  assert.equal(getPickaxeMaxVeinBlocks(getItemById('iron_sword')), 1);
  assert.equal(getPickaxeMaxVeinBlocks(undefined), 1);
});

test('v3.6.2 isOreBlock covers all ores & crystals and strictly excludes stone, dirt, wood, and air', () => {
  assert.ok(ORE_BLOCK_IDS.size >= 11);
  assert.equal(isOreBlock(BLOCK_ID.COPPER_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.IRON_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.GOLD_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.CORAL_CRYSTAL), true);
  assert.equal(isOreBlock(BLOCK_ID.SKY_CRYSTAL), true);
  assert.equal(isOreBlock(BLOCK_ID.FIRE_IRON_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.FIRE_CRYSTAL), true);
  assert.equal(isOreBlock(BLOCK_ID.FROST_CRYSTAL), true);
  assert.equal(isOreBlock(BLOCK_ID.LIGHTNING_CRYSTAL), true);
  assert.equal(isOreBlock(BLOCK_ID.METEOR_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.SHADOW_ORE), true);
  assert.equal(isOreBlock(BLOCK_ID.ABYSS_CORE_ORE), true);

  assert.equal(isOreBlock(BLOCK_ID.AIR), false);
  assert.equal(isOreBlock(BLOCK_ID.DIRT), false);
  assert.equal(isOreBlock(BLOCK_ID.STONE), false);
  assert.equal(isOreBlock(BLOCK_ID.TREE_TRUNK), false);
});

test('v3.6.2 collectConnectedOreVein traverses 8-dir matching ore cluster, respects pickaxe cap, and never touches stone or other ore types', () => {
  const world = new WorldData('small');
  const cx = 60;
  const cy = 90;

  // Surround area with stone
  for (let y = cy - 4; y <= cy + 4; y += 1) {
    for (let x = cx - 4; x <= cx + 6; x += 1) {
      world.setFg(x, y, BLOCK_ID.STONE);
    }
  }

  // Create a 7-tile connected Copper vein including diagonal links
  const veinCoords = [
    { x: cx, y: cy },
    { x: cx + 1, y: cy },
    { x: cx + 2, y: cy + 1 }, // diagonal link from (cx+1, cy)
    { x: cx + 3, y: cy + 1 },
    { x: cx + 3, y: cy + 2 },
    { x: cx + 2, y: cy + 2 },
    { x: cx + 1, y: cy + 2 },
  ];
  for (const pt of veinCoords) {
    world.setFg(pt.x, pt.y, BLOCK_ID.COPPER_ORE);
  }
  // Place a different ore right next to origin — must NEVER be included
  world.setFg(cx - 1, cy, BLOCK_ID.IRON_ORE);

  // Wooden/Stone pickaxe cap = 1 -> only origin
  const cap1 = collectConnectedOreVein(world, cx, cy, BLOCK_ID.COPPER_ORE, 1);
  assert.equal(cap1.length, 1);
  assert.deepEqual(cap1[0], { x: cx, y: cy });

  // Copper/Iron pickaxe cap = 3 -> exactly 3 matching copper tiles
  const cap3 = collectConnectedOreVein(world, cx, cy, BLOCK_ID.COPPER_ORE, 3);
  assert.equal(cap3.length, 3);
  assert.deepEqual(cap3[0], { x: cx, y: cy });
  for (const pt of cap3) {
    assert.equal(world.getFg(pt.x, pt.y), BLOCK_ID.COPPER_ORE);
  }

  // Gold pickaxe cap = 6 -> 6 of 7 tiles
  const cap6 = collectConnectedOreVein(world, cx, cy, BLOCK_ID.COPPER_ORE, 6);
  assert.equal(cap6.length, 6);

  // Ancient pickaxe cap = 16 -> all 7 connected copper tiles, NEVER the adjacent Iron Ore or Stone
  const cap16 = collectConnectedOreVein(world, cx, cy, BLOCK_ID.COPPER_ORE, 16);
  assert.equal(cap16.length, 7);
  for (const pt of cap16) {
    assert.equal(world.getFg(pt.x, pt.y), BLOCK_ID.COPPER_ORE);
    assert.notEqual(pt.x, cx - 1);
  }

  // Non-ore origin returns empty array
  assert.deepEqual(collectConnectedOreVein(world, cx - 2, cy, BLOCK_ID.STONE, 16), []);
});
