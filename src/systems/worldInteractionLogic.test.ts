import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID, getBlockLightEmission, WALL_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { computeWorldLighting, MAX_LIGHT_LEVEL, recomputeRegion } from '../world/LightingEngine';
import { WorldData } from '../world/WorldData';
import {
  advanceMiningProgress,
  AXE_REQUIRED_NOTICE,
  canMineTile,
  canPlaceBlock,
  canPlaceTorchAt,
  createIdleMiningState,
  doesTileIntersectPlayer,
  findUnsupportedTorchesNear,
  getAffectedChunkCoords,
  getMiningDurationSec,
  hasClearMineLineOfSight,
  hasPlayerClearLineOfSight,
  hasTorchSupportAt,
  INTERACTION_REACH_TILES,
  isTileInReach,
  isTorchLikeBlock,
  LOCAL_LIGHTING_RADIUS,
  PICKAXE_REQUIRED_NOTICE,
  type PlayerAabb,
  validateToolForBlock,
} from './worldInteractionLogic';

function makePlayerAtTile(tileX: number, tileY: number): PlayerAabb {
  // Matches 12x15 player body standing inside (tileX, tileY)
  return {
    x: tileX * 16 + 2,
    y: tileY * 16 + 1,
    width: 12,
    height: 15,
  };
}

describe('worldInteractionLogic reach and mining rules', () => {
  it('validates tile reach strictly at <= 5.5 tiles from player center', () => {
    const player = makePlayerAtTile(50, 50);

    assert.equal(isTileInReach(player, 50, 50, INTERACTION_REACH_TILES), true);
    assert.equal(isTileInReach(player, 55, 50, INTERACTION_REACH_TILES), true); // 5.0 tiles
    assert.equal(isTileInReach(player, 53, 54, INTERACTION_REACH_TILES), true); // hypot(3, 4) = 5.0
    assert.equal(isTileInReach(player, 56, 50, INTERACTION_REACH_TILES), false); // 6.0 tiles
    assert.equal(isTileInReach(player, 54, 54, INTERACTION_REACH_TILES), false); // hypot(4, 4) ≈ 5.66
  });

  it('allows mining Dirt/Stone/Torch/Walls and rejects Air, Liquids, and unbreakable Bedrock', () => {
    const world = new WorldData('small');
    world.setFg(10, 10, BLOCK_ID.DIRT);
    world.setFg(11, 10, BLOCK_ID.STONE);
    world.setFg(12, 10, BLOCK_ID.TORCH);
    world.setFg(13, 10, BLOCK_ID.BEDROCK);
    world.setFg(14, 10, BLOCK_ID.WATER);
    world.setFg(15, 10, BLOCK_ID.LAVA);
    world.setBg(16, 10, WALL_ID.DIRT_WALL);

    assert.equal(canMineTile(world, 10, 10, 'fg'), true);
    assert.equal(canMineTile(world, 11, 10, 'fg'), true);
    assert.equal(canMineTile(world, 12, 10, 'fg'), true);
    assert.equal(canMineTile(world, 13, 10, 'fg'), false);
    assert.equal(canMineTile(world, 14, 10, 'fg'), false);
    assert.equal(canMineTile(world, 15, 10, 'fg'), false);
    assert.equal(canMineTile(world, 16, 10, 'fg'), false); // AIR
    assert.equal(canMineTile(world, 16, 10, 'bg'), true);
    assert.equal(canMineTile(world, 10, 10, 'bg'), false); // WALL_ID.NONE
    assert.equal(canMineTile(world, -1, 10, 'fg'), false); // out of bounds

    // Verify hardness-scaled durations
    assert.equal(getMiningDurationSec(BLOCK_ID.DIRT, 'fg'), 0.25);
    assert.equal(getMiningDurationSec(BLOCK_ID.STONE, 'fg'), 0.55);
    assert.ok(getMiningDurationSec(BLOCK_ID.ANCIENT_STONE, 'fg') >= 0.8);
    assert.equal(getMiningDurationSec(BLOCK_ID.BEDROCK, 'fg'), 0);
  });

  it('advances crack stages to completion and resets on target change or button release', () => {
    let state = createIdleMiningState();

    // Dirt takes 0.25s: step by 0.1s -> stage 2 (0.4 progress)
    let res = advanceMiningProgress(state, {
      active: true,
      tileX: 20,
      tileY: 20,
      layer: 'fg',
      blockId: BLOCK_ID.DIRT,
      dtSec: 0.1,
    });
    assert.equal(res.completed, false);
    assert.equal(res.state.active, true);
    assert.equal(res.state.crackStage, 2);
    state = res.state;

    // Switching target tile resets progress to fresh elapsed dt
    res = advanceMiningProgress(state, {
      active: true,
      tileX: 21,
      tileY: 20,
      layer: 'fg',
      blockId: BLOCK_ID.DIRT,
      dtSec: 0.05,
    });
    assert.equal(res.completed, false);
    assert.equal(res.state.targetX, 21);
    assert.ok(Math.abs(res.state.elapsedSec - 0.05) < 1e-6);
    assert.equal(res.state.crackStage, 1);
    state = res.state;

    // Releasing left mouse button resets mining completely
    res = advanceMiningProgress(state, {
      active: false,
      tileX: 21,
      tileY: 20,
      layer: 'fg',
      blockId: BLOCK_ID.DIRT,
      dtSec: 0.05,
    });
    assert.equal(res.completed, false);
    assert.equal(res.state.active, false);
    assert.equal(res.state.crackStage, 0);

    // Holding long enough breaks Stone (0.55s)
    state = createIdleMiningState();
    for (let i = 0; i < 5; i += 1) {
      res = advanceMiningProgress(state, {
        active: true,
        tileX: 22,
        tileY: 20,
        layer: 'fg',
        blockId: BLOCK_ID.STONE,
        dtSec: 0.1,
      });
      assert.equal(res.completed, false);
      state = res.state;
    }
    assert.equal(state.crackStage, 4);
    res = advanceMiningProgress(state, {
      active: true,
      tileX: 22,
      tileY: 20,
      layer: 'fg',
      blockId: BLOCK_ID.STONE,
      dtSec: 0.1,
    });
    assert.equal(res.completed, true);
    assert.equal(res.state.active, false);
  });
});

describe('worldInteractionLogic placement rules and AABB collision guard', () => {
  it('blocks placing solid blocks inside the player AABB while allowing non-solid Torch', () => {
    const world = new WorldData('small');
    // Ground row beneath player at y = 51 so tile (50, 50) has valid neighbor support
    world.setFg(50, 51, BLOCK_ID.GRASS);
    const player = makePlayerAtTile(50, 50);

    assert.equal(doesTileIntersectPlayer(player, 50, 50), true);
    assert.equal(doesTileIntersectPlayer(player, 50, 51), false); // flush beneath feet
    assert.equal(doesTileIntersectPlayer(player, 51, 50), false); // adjacent tile

    // Cannot suffocate player with solid Dirt or Stone
    assert.equal(canPlaceBlock(world, player, 50, 50, BLOCK_ID.DIRT, 'fg'), false);
    assert.equal(canPlaceBlock(world, player, 50, 50, BLOCK_ID.STONE, 'fg'), false);

    // Non-solid Torch CAN be placed on player's tile
    assert.equal(canPlaceBlock(world, player, 50, 50, BLOCK_ID.TORCH, 'fg'), true);

    // Adjacent empty tile with support CAN take solid Dirt
    world.setFg(51, 51, BLOCK_ID.GRASS);
    assert.equal(canPlaceBlock(world, player, 51, 50, BLOCK_ID.DIRT, 'fg'), true);
  });

  it('blocks mid-air placement with no support and allows placement with neighbor block or bg wall', () => {
    const world = new WorldData('small');
    const player = makePlayerAtTile(30, 30);

    // Open sky (32, 28) has zero neighbors and zero bg wall -> blocked
    assert.equal(canPlaceBlock(world, player, 32, 28, BLOCK_ID.DIRT, 'fg'), false);
    assert.equal(canPlaceBlock(world, player, 32, 28, WALL_ID.DIRT_WALL, 'bg'), false);

    // Add background wall at (32, 28) -> fg block now supported!
    world.setBg(32, 28, WALL_ID.STONE_WALL);
    assert.equal(canPlaceBlock(world, player, 32, 28, BLOCK_ID.DIRT, 'fg'), true);

    // Adjacent bg tile (33, 28) is now supported by neighbor wall at (32, 28)
    assert.equal(canPlaceBlock(world, player, 33, 28, WALL_ID.DIRT_WALL, 'bg'), true);
    // Cannot place identical wall on (32, 28), but CAN replace with a different wall
    assert.equal(canPlaceBlock(world, player, 32, 28, WALL_ID.STONE_WALL, 'bg'), false);
    assert.equal(canPlaceBlock(world, player, 32, 28, WALL_ID.DIRT_WALL, 'bg'), true);

    // Add a neighboring solid block at (40, 29) -> (40, 28) gets fg support
    world.setFg(40, 29, BLOCK_ID.STONE);
    assert.equal(canPlaceBlock(world, player, 40, 28, BLOCK_ID.STONE, 'fg'), true);
    // Cannot overwrite an already-occupied solid foreground block
    assert.equal(canPlaceBlock(world, player, 40, 29, BLOCK_ID.DIRT, 'fg'), false);
  });
});

describe('Phase 3.1 localized lighting and affected chunk updates on block edit', () => {
  it('propagates sunlight when breaking stone ceiling and toggles Torch blockLight=13 locally', () => {
    const world = new WorldData('small');
    // Build a thick stone roof at y = 20..30 enclosing a dark cave at y = 40
    for (let y = 20; y <= 30; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    computeWorldLighting(world);
    assert.equal(world.getSkyLight(100, 40), 0);
    assert.equal(world.getBlockLight(100, 40), 0);

    // Place a Torch in the dark cavern at (100, 40) and run localized recomputeRegion
    world.setFg(100, 40, BLOCK_ID.TORCH);
    recomputeRegion(
      world,
      100 - LOCAL_LIGHTING_RADIUS,
      40 - LOCAL_LIGHTING_RADIUS,
      100 + LOCAL_LIGHTING_RADIUS,
      40 + LOCAL_LIGHTING_RADIUS
    );

    const torchEmission = getBlockLightEmission(BLOCK_ID.TORCH);
    assert.equal(torchEmission, 13);
    assert.equal(world.getBlockLight(100, 40), 13);
    assert.equal(world.getBlockLight(103, 40), 10);

    // Mine/remove the Torch -> cavern returns to pitch black
    world.setFg(100, 40, BLOCK_ID.AIR);
    recomputeRegion(
      world,
      100 - LOCAL_LIGHTING_RADIUS,
      40 - LOCAL_LIGHTING_RADIUS,
      100 + LOCAL_LIGHTING_RADIUS,
      40 + LOCAL_LIGHTING_RADIUS
    );
    assert.equal(world.getBlockLight(100, 40), 0);
    assert.equal(world.getBlockLight(103, 40), 0);

    // Break a 1-tile skylight shaft at x = 140 through the stone ceiling
    for (let y = 20; y <= 30; y += 1) {
      world.setFg(140, y, BLOCK_ID.AIR);
    }
    recomputeRegion(
      world,
      140 - LOCAL_LIGHTING_RADIUS,
      20 - LOCAL_LIGHTING_RADIUS,
      140 + LOCAL_LIGHTING_RADIUS,
      40 + LOCAL_LIGHTING_RADIUS
    );
    assert.equal(world.getSkyLight(140, 40), MAX_LIGHT_LEVEL);
    assert.ok(world.getSkyLight(142, 40) > 10);
  });

  it('computes affected chunk coordinates across chunk boundaries clamped to world bounds', () => {
    // Tile (31, 31) sits right on the 32x32 chunk boundary -> radius 16 touches 4 chunks: (0,0), (1,0), (0,1), (1,1)
    const chunks = getAffectedChunkCoords(31, 31, LOCAL_LIGHTING_RADIUS, 800, 300, 32);
    assert.deepEqual(chunks, [
      { cx: 0, cy: 0 },
      { cx: 1, cy: 0 },
      { cx: 0, cy: 1 },
      { cx: 1, cy: 1 },
    ]);

    // Corner tile (0, 0) clamps cleanly without negative chunk coords
    const corner = getAffectedChunkCoords(0, 0, LOCAL_LIGHTING_RADIUS, 800, 300, 32);
    assert.deepEqual(corner, [{ cx: 0, cy: 0 }]);
  });
});

describe('v2.1.0 strict Axe/Pickaxe tool separation and unbreakable v2 dungeon blocks', () => {
  it('enforces Axe-only for tree trunks and Pickaxe-only for blocks/ores/spikes/walls', () => {
    const axe = getItemById('wooden_axe');
    const pickaxe = getItemById('wooden_pickaxe');
    const sword = getItemById('wooden_sword');
    assert.ok(axe && pickaxe && sword);

    // Tree trunk requires Axe
    assert.equal(validateToolForBlock(BLOCK_ID.TREE_TRUNK, 'fg', axe).allowed, true);
    const trunkWithPick = validateToolForBlock(BLOCK_ID.TREE_TRUNK, 'fg', pickaxe);
    assert.equal(trunkWithPick.allowed, false);
    assert.equal(trunkWithPick.reason, 'requires_axe');
    assert.equal(trunkWithPick.noticeMessage, AXE_REQUIRED_NOTICE);
    const trunkWithHand = validateToolForBlock(BLOCK_ID.TREE_TRUNK, 'fg', undefined);
    assert.equal(trunkWithHand.allowed, false);
    assert.equal(trunkWithHand.reason, 'requires_axe');

    // Solid terrain, ores, cracked bricks, and walls require Pickaxe
    const pickaxeTargets: readonly { id: number; layer: 'fg' | 'bg' }[] = [
      { id: BLOCK_ID.DIRT, layer: 'fg' },
      { id: BLOCK_ID.STONE, layer: 'fg' },
      { id: BLOCK_ID.COPPER_ORE, layer: 'fg' },
      { id: BLOCK_ID.CRACKED_DUNGEON_BRICK, layer: 'fg' },
      { id: WALL_ID.STONE_WALL, layer: 'bg' },
    ];
    for (const target of pickaxeTargets) {
      assert.equal(validateToolForBlock(target.id, target.layer, pickaxe).allowed, true);
      const withAxe = validateToolForBlock(target.id, target.layer, axe);
      assert.equal(withAxe.allowed, false);
      assert.equal(withAxe.reason, 'requires_pickaxe');
      assert.equal(withAxe.noticeMessage, PICKAXE_REQUIRED_NOTICE);
      const withSword = validateToolForBlock(target.id, target.layer, sword);
      assert.equal(withSword.allowed, false);
    }

    // Soft foliage / torches / chests remain breakable with any tool or hand
    assert.equal(validateToolForBlock(BLOCK_ID.TREE_LEAVES, 'fg', undefined).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.TORCH, 'fg', sword).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.WILD_BUSH, 'fg', axe).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.TREE_SAPLING, 'fg', pickaxe).allowed, true);
  });

  it('treats Element Rune Seal and Vault Gate blocks as unbreakable while Cracked Dungeon Brick and Spikes are mineable', () => {
    const world = new WorldData('small');
    world.setFg(20, 20, BLOCK_ID.CRACKED_DUNGEON_BRICK);
    world.setFg(21, 20, BLOCK_ID.DUNGEON_SPIKES);
    world.setFg(22, 20, BLOCK_ID.ELEMENT_RUNE_SEAL);
    world.setFg(23, 20, BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED);
    world.setFg(24, 20, BLOCK_ID.DUNGEON_VAULT_GATE_OPEN);

    assert.equal(canMineTile(world, 20, 20, 'fg'), true);
    assert.equal(canMineTile(world, 21, 20, 'fg'), true);
    assert.equal(canMineTile(world, 22, 20, 'fg'), false);
    assert.equal(canMineTile(world, 23, 20, 'fg'), false);
    assert.equal(canMineTile(world, 24, 20, 'fg'), false);
    assert.equal(getMiningDurationSec(BLOCK_ID.ELEMENT_RUNE_SEAL, 'fg'), 0);
    assert.equal(getMiningDurationSec(BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED, 'fg'), 0);
  });
});

describe('v3.6.1 Terraria numeric pickaxe power progression (%25..%100)', () => {
  it('enforces exact requiredPickaxePower thresholds across all 9 pickaxe tiers and locked temple structures', async () => {
    const { getItemPickaxePower } = await import('../data/ItemRegistry');
    const { getBlockRequiredPickaxePower } = await import('../data/BlockRegistry');

    const woodPick = getItemById('wooden_pickaxe');
    const stonePick = getItemById('stone_pickaxe');
    const copperPick = getItemById('copper_pickaxe');
    const ironPick = getItemById('iron_pickaxe');
    const goldPick = getItemById('gold_pickaxe');
    const firePick = getItemById('fire_pickaxe');
    const frostPick = getItemById('frost_pickaxe');
    const voltPick = getItemById('volt_pickaxe');
    const ancientPick = getItemById('ancient_pickaxe');
    assert.ok(
      woodPick &&
        stonePick &&
        copperPick &&
        ironPick &&
        goldPick &&
        firePick &&
        frostPick &&
        voltPick &&
        ancientPick
    );

    assert.equal(getItemPickaxePower(woodPick), 25);
    assert.equal(getItemPickaxePower(stonePick), 35);
    assert.equal(getItemPickaxePower(copperPick), 40);
    assert.equal(getItemPickaxePower(ironPick), 50);
    assert.equal(getItemPickaxePower(goldPick), 55);
    assert.equal(getItemPickaxePower(firePick), 65);
    assert.equal(getItemPickaxePower(frostPick), 75);
    assert.equal(getItemPickaxePower(voltPick), 85);
    assert.equal(getItemPickaxePower(ancientPick), 100);

    // 25% Wooden Pickaxe mines Stone (20%) and Copper (25%), bounces off Iron (35%) with clear guidance
    assert.equal(validateToolForBlock(BLOCK_ID.STONE, 'fg', woodPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.COPPER_ORE, 'fg', woodPick).allowed, true);
    const woodVsIron = validateToolForBlock(BLOCK_ID.IRON_ORE, 'fg', woodPick);
    assert.equal(woodVsIron.allowed, false);
    assert.equal(woodVsIron.reason, 'insufficient_pickaxe_power');
    assert.equal(woodVsIron.requiredPower, 35);
    assert.equal(woodVsIron.currentPower, 25);
    assert.ok(woodVsIron.noticeMessage?.includes('%25 / %35 Gerekli'));
    assert.ok(woodVsIron.noticeMessage?.includes('Taş'));

    // 35% Stone Pickaxe & 40% Copper Pickaxe both mine Iron (35%) & Ice (35%), bounce off Gold (45%)
    assert.equal(validateToolForBlock(BLOCK_ID.IRON_ORE, 'fg', stonePick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.ICE_BLOCK, 'fg', stonePick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.GOLD_ORE, 'fg', stonePick).allowed, false);
    assert.equal(validateToolForBlock(BLOCK_ID.IRON_ORE, 'fg', copperPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.GOLD_ORE, 'fg', copperPick).allowed, false);

    // 50% Iron Pickaxe mines Gold (45%), Meteor Block (45%), Deep Stone (45%), bounces off Obsidian (55%) & Fire Iron (55%)
    assert.equal(validateToolForBlock(BLOCK_ID.GOLD_ORE, 'fg', ironPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.METEOR_ORE_BLOCK, 'fg', ironPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.DEEP_STONE, 'fg', ironPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.FIRE_IRON_ORE, 'fg', ironPick).allowed, false);
    assert.equal(validateToolForBlock(BLOCK_ID.OBSIDIAN, 'fg', ironPick).allowed, false);

    // 55% Gold Pickaxe mines Obsidian (55%) and ALL base elemental ores & crystals (55%), bounces off Ancient Stone (65%)
    assert.equal(validateToolForBlock(BLOCK_ID.OBSIDIAN, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.FIRE_IRON_ORE, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.FIRE_CRYSTAL, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.CORAL_CRYSTAL, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.FROST_IRON_ORE, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.FROST_CRYSTAL, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.THUNDER_ORE, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.LIGHTNING_CRYSTAL, 'fg', goldPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.ANCIENT_STONE, 'fg', goldPick).allowed, false);

    // 65% Fire Pickaxe & 75% Frost Pickaxe mine Ancient Stone (65%) & Deep Meteor Ore (65%), bounce off Dungeon Brick (95%)
    assert.equal(validateToolForBlock(BLOCK_ID.ANCIENT_STONE, 'fg', firePick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.METEOR_ORE, 'fg', firePick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.DUNGEON_BRICK, 'fg', firePick).allowed, false);
    assert.equal(validateToolForBlock(BLOCK_ID.METEOR_ORE, 'fg', frostPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.ANCIENT_STONE, 'fg', frostPick).allowed, true);
    assert.equal(validateToolForBlock(BLOCK_ID.DUNGEON_BRICK, 'fg', frostPick).allowed, false);

    // 85% Volt Pickaxe still bounces off Dungeon Brick (95%) to prevent mid-game dungeon tunneling
    assert.equal(validateToolForBlock(BLOCK_ID.DUNGEON_BRICK, 'fg', voltPick).allowed, false);

    // 100% Ancient Pickaxe mines Dungeon Brick (95%), but NEVER breaks sealed temple doors (999%)
    assert.equal(validateToolForBlock(BLOCK_ID.DUNGEON_BRICK, 'fg', ancientPick).allowed, true);
    assert.equal(getBlockRequiredPickaxePower(BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED), 999);
    const ancientVsDoor = validateToolForBlock(BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED, 'fg', ancientPick);
    assert.equal(ancientVsDoor.allowed, false);
    assert.equal(ancientVsDoor.reason, 'unbreakable');
  });
});

describe('v3.4.1 Terraria Torch support & orphan gravity drop rules', () => {
  it('allows torches on solid ground, wooden platform, solid side walls, or background wall, and rejects mid-air / ceiling / water / stacked torches', () => {
    const world = new WorldData('small');
    const player = makePlayerAtTile(5, 5);

    assert.equal(isTorchLikeBlock(BLOCK_ID.TORCH), true);
    assert.equal(isTorchLikeBlock(BLOCK_ID.STONE), false);

    // Clear an open 12x12 pocket around (20, 20)
    for (let y = 14; y <= 26; y += 1) {
      for (let x = 14; x <= 26; x += 1) {
        world.setFg(x, y, BLOCK_ID.AIR);
        world.setBg(x, y, WALL_ID.NONE);
      }
    }

    // Mid-air torch rejected
    assert.equal(hasTorchSupportAt(world, 20, 20), false);
    assert.equal(canPlaceTorchAt(world, 20, 20), false);
    assert.equal(canPlaceBlock(world, player, 20, 20, BLOCK_ID.TORCH, 'fg'), false);

    // Ceiling-only block above does NOT support a torch
    world.setFg(20, 19, BLOCK_ID.STONE);
    assert.equal(hasTorchSupportAt(world, 20, 20), false);
    world.setFg(20, 19, BLOCK_ID.AIR);

    // Solid block below supports torch
    world.setFg(20, 21, BLOCK_ID.STONE);
    assert.equal(canPlaceBlock(world, player, 20, 20, BLOCK_ID.TORCH, 'fg'), true);

    // Stacking a second torch directly on top of a torch is rejected
    world.setFg(20, 20, BLOCK_ID.TORCH);
    assert.equal(hasTorchSupportAt(world, 20, 19), false);
    assert.equal(canPlaceBlock(world, player, 20, 19, BLOCK_ID.TORCH, 'fg'), false);
    world.setFg(20, 20, BLOCK_ID.AIR);
    world.setFg(20, 21, BLOCK_ID.AIR);

    // Wooden platform below supports torch
    world.setFg(21, 21, BLOCK_ID.WOODEN_PLATFORM);
    assert.equal(canPlaceTorchAt(world, 21, 20), true);
    world.setFg(21, 21, BLOCK_ID.AIR);

    // Solid left or right wall supports torch
    world.setFg(19, 20, BLOCK_ID.STONE);
    assert.equal(canPlaceTorchAt(world, 20, 20), true);
    world.setFg(19, 20, BLOCK_ID.AIR);

    world.setFg(21, 20, BLOCK_ID.DIRT);
    assert.equal(canPlaceTorchAt(world, 20, 20), true);
    world.setFg(21, 20, BLOCK_ID.AIR);

    // Background wall behind tile supports torch
    world.setBg(20, 20, WALL_ID.STONE_WALL);
    assert.equal(canPlaceTorchAt(world, 20, 20), true);

    // Submerged water tile blocks torch placement even with a background wall
    world.setFg(20, 20, BLOCK_ID.WATER);
    assert.equal(canPlaceTorchAt(world, 20, 20), false);
  });

  it('detects orphaned torches when their last supporting floor, side wall, or background wall is mined', () => {
    const world = new WorldData('small');
    for (let y = 14; y <= 26; y += 1) {
      for (let x = 14; x <= 26; x += 1) {
        world.setFg(x, y, BLOCK_ID.AIR);
        world.setBg(x, y, WALL_ID.NONE);
      }
    }

    // Place a pillar at (20, 20) supporting 3 torches: top (20,19), left (19,20), right (21,20)
    world.setFg(20, 20, BLOCK_ID.STONE);
    world.setFg(20, 19, BLOCK_ID.TORCH);
    world.setFg(19, 20, BLOCK_ID.TORCH);
    world.setFg(21, 20, BLOCK_ID.TORCH);
    // Give the right torch a backup background wall so it survives!
    world.setBg(21, 20, WALL_ID.DIRT_WALL);

    // Mine the pillar
    world.setFg(20, 20, BLOCK_ID.AIR);
    const orphaned = findUnsupportedTorchesNear(world, 20, 20);
    assert.equal(orphaned.length, 2);
    assert.ok(orphaned.some((t) => t.x === 20 && t.y === 19 && t.blockId === BLOCK_ID.TORCH));
    assert.ok(orphaned.some((t) => t.x === 19 && t.y === 20 && t.blockId === BLOCK_ID.TORCH));
    assert.equal(orphaned.some((t) => t.x === 21 && t.y === 20), false);

    // Now mine the backup background wall behind (21, 20) -> that torch becomes orphaned too
    world.setBg(21, 20, WALL_ID.NONE);
    const orphanedBg = findUnsupportedTorchesNear(world, 21, 20);
    assert.equal(orphanedBg.length, 1);
    assert.deepEqual(orphanedBg[0], { x: 21, y: 20, blockId: BLOCK_ID.TORCH });
  });
});

describe('v3.6.3 wall line-of-sight anti-exploit & 95% dungeon trap protection', () => {
  it('blocks X-ray mining/interaction behind solid walls & diagonal corner pinches while permitting exposed faces', () => {
    const world = new WorldData('small');
    for (let y = 15; y <= 25; y += 1) {
      for (let x = 15; x <= 30; x += 1) {
        world.setFg(x, y, BLOCK_ID.AIR);
      }
    }

    // Build a vertical dungeon brick wall at x = 22
    for (let y = 16; y <= 24; y += 1) {
      world.setFg(22, y, BLOCK_ID.DUNGEON_BRICK);
    }
    // Put a chest & cracked brick behind the wall at x = 24
    world.setFg(24, 20, BLOCK_ID.DUNGEON_CHEST);
    world.setFg(23, 20, BLOCK_ID.CRACKED_DUNGEON_BRICK);

    // Player stands on left side at (20, 20)
    const player = makePlayerAtTile(20, 20);

    // Exposed front face of wall at (22, 20) IS reachable with clear LOS
    assert.equal(hasClearMineLineOfSight(world, 20, 20, 22, 20), true);
    assert.equal(hasPlayerClearLineOfSight(world, player, 22, 20), true);

    // Chest & block BEHIND the solid wall at (23, 20) and (24, 20) are BLOCKED!
    assert.equal(hasClearMineLineOfSight(world, 20, 20, 23, 20), false);
    assert.equal(hasClearMineLineOfSight(world, 20, 20, 24, 20), false);
    assert.equal(hasPlayerClearLineOfSight(world, player, 24, 20), false);

    // Diagonal corner-pinch wall (two orthogonal solid blocks between (20,20) and (21,21)) is also BLOCKED
    world.setFg(21, 20, BLOCK_ID.DUNGEON_BRICK);
    world.setFg(20, 21, BLOCK_ID.DUNGEON_BRICK);
    world.setFg(21, 21, BLOCK_ID.DUNGEON_CHEST);
    assert.equal(hasClearMineLineOfSight(world, 20, 20, 21, 21), false);
  });

  it('requires 95% pickaxe power for all dungeon traps (spike, dart, flame, dungeon spikes)', () => {
    const ironPick = getItemById('iron_pickaxe');
    const voltPick = getItemById('volt_pickaxe');
    const ancientPick = getItemById('ancient_pickaxe');
    assert.ok(ironPick && voltPick && ancientPick);

    const trapIds = [
      BLOCK_ID.SPIKE_TRAP,
      BLOCK_ID.DART_TRAP,
      BLOCK_ID.FLAME_TRAP,
      BLOCK_ID.DUNGEON_SPIKES,
    ];
    for (const trapId of trapIds) {
      const withIron = validateToolForBlock(trapId, 'fg', ironPick);
      assert.equal(withIron.allowed, false);
      assert.equal(withIron.reason, 'insufficient_pickaxe_power');
      assert.equal(withIron.requiredPower, 95);

      const withVolt = validateToolForBlock(trapId, 'fg', voltPick);
      assert.equal(withVolt.allowed, false);
      assert.equal(withVolt.requiredPower, 95);

      const withAncient = validateToolForBlock(trapId, 'fg', ancientPick);
      assert.equal(withAncient.allowed, true);
    }
  });
});

