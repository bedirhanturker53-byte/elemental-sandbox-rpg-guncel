import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { WorldData } from '../world/WorldData';
import {
  canPlantSapling,
  collectTreeBlocksAbove,
  computeTreeFellLoot,
  computeWildBushBonusDrop,
  getEffectiveMiningSpeedMultiplier,
  growSaplingIntoTree,
  planTreeBlocks,
} from './treeLogic';
import { getMiningDurationSec } from './worldInteractionLogic';

function createFlatGrassWorld(): { world: WorldData; groundY: number } {
  const world = new WorldData('small');
  const groundY = 90;
  for (let x = 0; x < world.width; x += 1) {
    world.setFg(x, groundY, BLOCK_ID.GRASS);
    world.setFg(x, groundY + 1, BLOCK_ID.DIRT);
    world.setFg(x, groundY + 2, BLOCK_ID.STONE);
  }
  return { world, groundY };
}

test('collectTreeBlocksAbove harvests full upper trunk and canopy without touching adjacent tree', () => {
  const { world, groundY } = createFlatGrassWorld();
  const baseY = groundY - 1;

  // Stamp two separate trees spaced 6 tiles apart
  for (const tile of planTreeBlocks(40, baseY, 5)) {
    world.setFg(tile.x, tile.y, tile.blockId);
  }
  for (const tile of planTreeBlocks(46, baseY, 5)) {
    world.setFg(tile.x, tile.y, tile.blockId);
  }

  // Cut bottom trunk of left tree (40, baseY)
  const fell = collectTreeBlocksAbove(world, 40, baseY);

  assert.equal(fell.trunkTiles.length, 4, 'Should collect 4 upper trunk tiles above base');
  assert.equal(fell.leafTiles.length, 12, 'Should collect all 12 canopy leaves of left tree');
  assert.equal(fell.allExtraTiles.length, 16);

  for (const t of fell.allExtraTiles) {
    assert.ok(
      Math.abs(t.x - 40) <= 2,
      `Collected tile (${t.x},${t.y}) must stay within left tree bounds`
    );
  }

  // Right tree at x=46 remains completely untouched
  assert.equal(world.getFg(46, baseY), BLOCK_ID.TREE_TRUNK);
  assert.equal(world.getFg(46, baseY - 4), BLOCK_ID.TREE_TRUNK);
  assert.equal(world.getFg(46, baseY - 5), BLOCK_ID.TREE_LEAVES);

  // Loot check: 5 total trunks + 12 leaves => 10 wood, 1-2 saplings, 3 plant_fiber
  const loot = computeTreeFellLoot(1 + fell.trunkTiles.length, fell.leafTiles.length, 0);
  assert.equal(loot.woodCount, 10);
  assert.ok(loot.saplingCount >= 1 && loot.saplingCount <= 2);
  assert.ok(loot.fiberCount >= 1 && loot.fiberCount <= 3);
});

test('canPlantSapling validates ground material and 6-tile overhead clearance, and growSaplingIntoTree grows a full tree', () => {
  const { world, groundY } = createFlatGrassWorld();
  const baseY = groundY - 1;

  // Valid on Grass
  assert.equal(canPlantSapling(world, 60, baseY), true);

  // Valid on Dirt
  world.setFg(62, groundY, BLOCK_ID.DIRT);
  assert.equal(canPlantSapling(world, 62, baseY), true);

  // Rejected on Stone
  world.setFg(64, groundY, BLOCK_ID.STONE);
  assert.equal(canPlantSapling(world, 64, baseY), false);

  // Rejected on Air (floating)
  world.setFg(66, groundY, BLOCK_ID.AIR);
  assert.equal(canPlantSapling(world, 66, baseY), false);

  // Rejected when ceiling blocks overhead clearance within 6 tiles
  world.setFg(68, baseY - 4, BLOCK_ID.STONE);
  assert.equal(canPlantSapling(world, 68, baseY), false);

  // Plant sapling at (60, baseY) and grow it into a 5-tile tree
  world.setFg(60, baseY, BLOCK_ID.TREE_SAPLING);
  const grown = growSaplingIntoTree(world, 60, baseY, 5);
  assert.equal(grown.grown, true);
  assert.equal(world.getFg(60, baseY), BLOCK_ID.TREE_TRUNK);
  assert.equal(world.getFg(60, baseY - 4), BLOCK_ID.TREE_TRUNK);
  assert.equal(world.getFg(60, baseY - 5), BLOCK_ID.TREE_LEAVES);
  assert.equal(world.getFg(58, baseY - 5), BLOCK_ID.TREE_LEAVES);
  assert.equal(world.getFg(62, baseY - 5), BLOCK_ID.TREE_LEAVES);
  assert.ok(grown.changes.length >= 15);
});

test('v3.6.2 Axes cut TREE_TRUNK with weighty progression (~1.3s Wooden Axe, ~0.65s Iron Axe) and stay >2x faster than non-axes', () => {
  const pickaxe = getItemById('wooden_pickaxe');
  const woodenAxe = getItemById('wooden_axe');
  const ironAxe = getItemById('iron_axe');
  assert.ok(pickaxe && woodenAxe && ironAxe);

  const bareMult = getEffectiveMiningSpeedMultiplier(BLOCK_ID.TREE_TRUNK, undefined);
  const pickMult = getEffectiveMiningSpeedMultiplier(BLOCK_ID.TREE_TRUNK, pickaxe);
  const woodAxeMult = getEffectiveMiningSpeedMultiplier(BLOCK_ID.TREE_TRUNK, woodenAxe);
  const ironAxeMult = getEffectiveMiningSpeedMultiplier(BLOCK_ID.TREE_TRUNK, ironAxe);

  const bareSec = getMiningDurationSec(BLOCK_ID.TREE_TRUNK, 'fg', bareMult);
  const pickSec = getMiningDurationSec(BLOCK_ID.TREE_TRUNK, 'fg', pickMult);
  const woodAxeSec = getMiningDurationSec(BLOCK_ID.TREE_TRUNK, 'fg', woodAxeMult);
  const ironAxeSec = getMiningDurationSec(BLOCK_ID.TREE_TRUNK, 'fg', ironAxeMult);

  assert.ok(woodAxeSec >= 1.1 && woodAxeSec <= 1.6, `Expected wooden axe chop ~1.3s, got ${woodAxeSec}s`);
  assert.ok(ironAxeSec >= 0.5 && ironAxeSec <= 0.85, `Expected iron axe chop ~0.64s, got ${ironAxeSec}s`);
  assert.ok(woodAxeSec < pickSec * 0.5, `Wooden axe (${woodAxeSec}s) must be >2x faster than pickaxe (${pickSec}s)`);
  assert.ok(bareSec > pickSec, `Bare hand (${bareSec}s) should be slower than pickaxe (${pickSec}s)`);
  assert.ok(ironAxeSec < woodAxeSec * 0.55, `Iron axe (${ironAxeSec}s) must be nearly 2x faster than wooden axe (${woodAxeSec}s)`);
});

test('Wild bush deterministic bonus drop yields healing_herb and wheat_seed across coordinates', () => {
  let herbs = 0;
  let seeds = 0;
  for (let x = 0; x < 200; x += 1) {
    const drop = computeWildBushBonusDrop(x, 89, 133742);
    if (drop?.itemId === 'healing_herb') {
      herbs += 1;
    } else if (drop?.itemId === 'wheat_seed') {
      seeds += 1;
    }
  }
  assert.ok(herbs > 10, `Expected deterministic healing_herb drops, got ${herbs}`);
  assert.ok(seeds > 10, `Expected deterministic wheat_seed drops, got ${seeds}`);
});

test('v2.5.0 all 4 biome tree species strictly require Axe and fell cleanly with planBiomeTreeBlocks + collectTreeBlocksAbove', async () => {
  const { validateToolForBlock } = await import('./worldInteractionLogic');
  const { isTreeTrunkBlock, planBiomeTreeBlocks } = await import('./treeLogic');
  const woodenAxe = getItemById('wooden_axe');
  const woodenPickaxe = getItemById('wooden_pickaxe');

  const speciesConfigs = [
    { species: 'forest' as const, trunkId: BLOCK_ID.TREE_TRUNK },
    { species: 'ash' as const, trunkId: BLOCK_ID.ASH_TREE_TRUNK },
    { species: 'pine' as const, trunkId: BLOCK_ID.PINE_TREE_TRUNK },
    { species: 'palm' as const, trunkId: BLOCK_ID.PALM_TREE_TRUNK },
  ];

  for (const cfg of speciesConfigs) {
    assert.equal(isTreeTrunkBlock(cfg.trunkId), true, `Expected ${cfg.species} trunk to be recognized`);
    const withPick = validateToolForBlock(cfg.trunkId, 'fg', woodenPickaxe);
    assert.equal(withPick.allowed, false, `Pickaxe must be blocked on ${cfg.species} trunk`);
    assert.equal(withPick.reason, 'requires_axe');

    const withAxe = validateToolForBlock(cfg.trunkId, 'fg', woodenAxe);
    assert.equal(withAxe.allowed, true, `Axe must be allowed on ${cfg.species} trunk`);

    const world = new WorldData('small');
    const planned = planBiomeTreeBlocks(30, 60, 7, cfg.species, 1);
    for (const tile of planned) {
      world.setFg(tile.x, tile.y, tile.blockId);
    }
    const fell = collectTreeBlocksAbove(world, 30, 60);
    assert.equal(fell.trunkTiles.length, 6, `${cfg.species} tree height 7 should fell 6 upper trunk tiles`);
    assert.ok(fell.leafTiles.length >= 6, `${cfg.species} tree should fell its full leaf crown`);
  }
});

test('v2.6.0 biome tree fell drops matching biome wood & saplings and saplings grow into matching biome species', () => {
  const cases = [
    {
      trunkId: BLOCK_ID.TREE_TRUNK,
      saplingId: BLOCK_ID.TREE_SAPLING,
      groundId: BLOCK_ID.GRASS,
      expectedWood: 'wood',
      expectedSapling: 'tree_sapling',
    },
    {
      trunkId: BLOCK_ID.ASH_TREE_TRUNK,
      saplingId: BLOCK_ID.ASH_SAPLING,
      groundId: BLOCK_ID.VOLCANIC_ROCK,
      expectedWood: 'ash_wood',
      expectedSapling: 'ash_sapling',
    },
    {
      trunkId: BLOCK_ID.PINE_TREE_TRUNK,
      saplingId: BLOCK_ID.PINE_SAPLING,
      groundId: BLOCK_ID.SNOW_BLOCK,
      expectedWood: 'pine_wood',
      expectedSapling: 'pine_sapling',
    },
    {
      trunkId: BLOCK_ID.PALM_TREE_TRUNK,
      saplingId: BLOCK_ID.PALM_SAPLING,
      groundId: BLOCK_ID.SAND,
      expectedWood: 'palm_wood',
      expectedSapling: 'palm_sapling',
    },
  ] as const;

  const world = new WorldData('small');
  const groundY = 90;
  const baseY = groundY - 1;

  cases.forEach((c, idx) => {
    const loot = computeTreeFellLoot(5, 10, 42 + idx, c.trunkId);
    assert.equal(loot.woodItemId, c.expectedWood);
    assert.equal(loot.saplingItemId, c.expectedSapling);
    assert.equal(loot.woodCount, 10);
    assert.ok(loot.saplingCount >= 1);

    const x = 30 + idx * 12;
    world.setFg(x, groundY, c.groundId);
    assert.equal(canPlantSapling(world, x, baseY, c.saplingId), true);
    world.setFg(x, baseY, c.saplingId);
    const res = growSaplingIntoTree(world, x, baseY, 6);
    assert.equal(res.grown, true, `Expected sapling ${c.expectedSapling} to grow`);
    assert.equal(world.getFg(x, baseY), c.trunkId, `Expected base trunk to be ${c.expectedWood}`);
  });
});

