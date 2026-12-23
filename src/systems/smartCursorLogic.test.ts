import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import { WorldData } from '../world/WorldData';
import { selectSmartCursorTile } from './smartCursorLogic';
import { INTERACTION_REACH_TILES, isTileInReach, type PlayerAabb } from './worldInteractionLogic';

function makePlayerAtTile(tx: number, footTy: number): PlayerAabb {
  // Terraria-scale 20x42 player standing with feet at bottom of footTy
  const width = 20;
  const height = 42;
  const x = (tx + 0.5) * TILE_SIZE - width * 0.5;
  const y = (footTy + 1) * TILE_SIZE - height;
  return { x, y, width, height };
}

describe('v2.5.1 Terraria Smart Cursor (selectSmartCursorTile)', () => {
  it('pickaxe carves a 3-tile-tall horizontal tunnel (head -> torso -> foot) when aiming right', () => {
    const world = new WorldData('small');
    const playerTx = 40;
    const footTy = 50;
    const player = makePlayerAtTile(playerTx, footTy);

    // Solid stone wall directly to the right of the player
    for (let x = playerTx + 1; x <= playerTx + 5; x += 1) {
      for (let y = footTy - 4; y <= footTy + 2; y += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    const pickaxe = getItemById('iron_pickaxe');
    assert.ok(pickaxe);

    const aimRightX = (playerTx + 8) * TILE_SIZE;
    const aimRightY = (footTy - 1) * TILE_SIZE;

    // 1st target: head tile of immediate forward column
    const t1 = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: aimRightX,
      aimWorldY: aimRightY,
      toolItem: pickaxe,
    });
    assert.ok(t1);
    assert.equal(t1.mode, 'pickaxe_tunnel');
    assert.equal(t1.tx, playerTx + 1);
    assert.equal(t1.ty, footTy - 2);
    world.setFg(t1.tx, t1.ty, BLOCK_ID.AIR);

    // 2nd target: torso tile of same column
    const t2 = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: aimRightX,
      aimWorldY: aimRightY,
      toolItem: pickaxe,
    });
    assert.ok(t2);
    assert.equal(t2.tx, playerTx + 1);
    assert.equal(t2.ty, footTy - 1);
    world.setFg(t2.tx, t2.ty, BLOCK_ID.AIR);

    // 3rd target: foot tile of same column
    const t3 = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: aimRightX,
      aimWorldY: aimRightY,
      toolItem: pickaxe,
    });
    assert.ok(t3);
    assert.equal(t3.tx, playerTx + 1);
    assert.equal(t3.ty, footTy);
    world.setFg(t3.tx, t3.ty, BLOCK_ID.AIR);

    // 4th target: advances automatically to next column head tile!
    const t4 = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: aimRightX,
      aimWorldY: aimRightY,
      toolItem: pickaxe,
    });
    assert.ok(t4);
    assert.equal(t4.tx, playerTx + 2);
    assert.equal(t4.ty, footTy - 2);
  });

  it('pickaxe targets diagonal downward staircase and straight downward shaft', () => {
    const world = new WorldData('small');
    const playerTx = 60;
    const footTy = 50;
    const player = makePlayerAtTile(playerTx, footTy);

    // Solid floor & ground below player
    for (let x = playerTx - 4; x <= playerTx + 6; x += 1) {
      for (let y = footTy + 1; y <= footTy + 6; y += 1) {
        world.setFg(x, y, BLOCK_ID.DIRT);
      }
    }

    const pickaxe = getItemById('wooden_pickaxe');
    assert.ok(pickaxe);

    // Straight down
    const downTarget = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: (playerTx + 0.5) * TILE_SIZE,
      aimWorldY: (footTy + 6) * TILE_SIZE,
      toolItem: pickaxe,
    });
    assert.ok(downTarget);
    assert.equal(downTarget.mode, 'pickaxe_down');
    assert.equal(downTarget.tx, playerTx);
    assert.equal(downTarget.ty, footTy + 1);

    // Diagonal down-right (v3.6.2: clears 4 vertical tiles [baseTy-3..baseTy] top-to-bottom per column)
    const diagTarget = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: (playerTx + 5) * TILE_SIZE,
      aimWorldY: (footTy + 5) * TILE_SIZE,
      toolItem: pickaxe,
    });
    assert.ok(diagTarget);
    assert.equal(diagTarget.mode, 'pickaxe_diagonal');
    assert.equal(diagTarget.tx, playerTx + 1);
    assert.equal(diagTarget.ty, footTy + 1);
  });

  it('v3.6.2 diagonal downward & upward smart cursor clears full 4-tile vertical headroom so 2.75-tile player never hits head', () => {
    const world = new WorldData('small');
    const playerTx = 60;
    const footTy = 50;
    const player = makePlayerAtTile(playerTx, footTy);
    const pickaxe = getItemById('iron_pickaxe');
    assert.ok(pickaxe);

    // Fill solid stone wall ahead and below for 45-degree diagonal downward tunnel
    for (let x = playerTx + 1; x <= playerTx + 4; x += 1) {
      for (let y = footTy - 4; y <= footTy + 4; y += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    const aimDownRightX = (playerTx + 5) * TILE_SIZE;
    const aimDownRightY = (footTy + 5) * TILE_SIZE;

    // Column playerTx + 1 must clear all 4 vertical tiles (footTy-2, footTy-1, footTy, footTy+1) before advancing to playerTx + 2
    const clearedColumn1: number[] = [];
    for (let step = 0; step < 4; step += 1) {
      const target = selectSmartCursorTile({
        world,
        playerBody: player,
        aimWorldX: aimDownRightX,
        aimWorldY: aimDownRightY,
        toolItem: pickaxe,
      });
      assert.ok(target);
      assert.equal(target.mode, 'pickaxe_diagonal');
      assert.equal(target.tx, playerTx + 1);
      clearedColumn1.push(target.ty);
      world.setFg(target.tx, target.ty, BLOCK_ID.AIR);
    }
    assert.deepEqual(clearedColumn1, [footTy - 2, footTy - 1, footTy, footTy + 1]);

    // 5th pick advances to column playerTx + 2 starting at its top headroom tile (footTy - 1)
    const nextColTarget = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: aimDownRightX,
      aimWorldY: aimDownRightY,
      toolItem: pickaxe,
    });
    assert.ok(nextColTarget);
    assert.equal(nextColTarget.tx, playerTx + 2);
    assert.equal(nextColTarget.ty, footTy - 1);

    // Now test 45-degree diagonal upward staircase clearance
    const upWorld = new WorldData('small');
    for (let x = playerTx - 1; x <= playerTx + 4; x += 1) {
      for (let y = footTy - 6; y <= footTy; y += 1) {
        upWorld.setFg(x, y, BLOCK_ID.STONE);
      }
    }
    // Keep player's standing 3-tile body cavity air
    upWorld.setFg(playerTx, footTy, BLOCK_ID.AIR);
    upWorld.setFg(playerTx, footTy - 1, BLOCK_ID.AIR);
    upWorld.setFg(playerTx, footTy - 2, BLOCK_ID.AIR);

    const aimUpRightX = (playerTx + 5) * TILE_SIZE;
    const aimUpRightY = (footTy - 6) * TILE_SIZE;

    // First tile cleared is overhead clearance right above player's head (playerTx, footTy - 3)
    const up1 = selectSmartCursorTile({
      world: upWorld,
      playerBody: player,
      aimWorldX: aimUpRightX,
      aimWorldY: aimUpRightY,
      toolItem: pickaxe,
    });
    assert.ok(up1);
    assert.equal(up1.mode, 'pickaxe_up');
    assert.equal(up1.tx, playerTx);
    assert.equal(up1.ty, footTy - 3);
    upWorld.setFg(up1.tx, up1.ty, BLOCK_ID.AIR);

    // Next 4 tiles clear forward column playerTx + 1 from footTy-4 down to footTy-1
    const upCol1: number[] = [];
    for (let step = 0; step < 3; step += 1) {
      const target = selectSmartCursorTile({
        world: upWorld,
        playerBody: player,
        aimWorldX: aimUpRightX,
        aimWorldY: aimUpRightY,
        toolItem: pickaxe,
      });
      assert.ok(target);
      assert.equal(target.tx, playerTx + 1);
      upCol1.push(target.ty);
      upWorld.setFg(target.tx, target.ty, BLOCK_ID.AIR);
    }
    assert.ok(upCol1.includes(footTy - 3));
    assert.ok(upCol1.includes(footTy - 2));
  });

  it('axe targets the lowest reachable trunk base across all 4 biome tree species and ignores stone', () => {
    const axe = getItemById('wooden_axe');
    assert.ok(axe);

    const trunkIds: readonly number[] = [
      BLOCK_ID.TREE_TRUNK,
      BLOCK_ID.ASH_TREE_TRUNK,
      BLOCK_ID.PINE_TREE_TRUNK,
      BLOCK_ID.PALM_TREE_TRUNK,
    ];

    for (const trunkId of trunkIds) {
      const world = new WorldData('small');
      const playerTx = 50;
      const footTy = 50;
      const player = makePlayerAtTile(playerTx, footTy);

      // Surround player with stone and place a 5-tile-tall tree 2 tiles to the right
      world.setFg(playerTx + 1, footTy, BLOCK_ID.STONE);
      for (let y = footTy - 4; y <= footTy; y += 1) {
        world.setFg(playerTx + 2, y, trunkId);
      }

      const target = selectSmartCursorTile({
        world,
        playerBody: player,
        aimWorldX: (playerTx + 6) * TILE_SIZE,
        aimWorldY: (footTy - 2) * TILE_SIZE,
        toolItem: axe,
      });

      assert.ok(target, `Expected axe Smart Cursor target for trunk ${trunkId}`);
      assert.equal(target.mode, 'axe_tree');
      assert.equal(target.tx, playerTx + 2);
      assert.equal(target.ty, footTy, 'Axe Smart Cursor must choose lowest reachable trunk base');
    }
  });

  it('strictly enforces tool separation, reach limits, and ignores weapons/empty hands', () => {
    const world = new WorldData('small');
    const playerTx = 45;
    const footTy = 50;
    const player = makePlayerAtTile(playerTx, footTy);

    // Place a tree trunk adjacent and stone far out of reach (10 tiles away)
    world.setFg(playerTx + 1, footTy, BLOCK_ID.TREE_TRUNK);
    world.setFg(playerTx + 10, footTy, BLOCK_ID.STONE);

    const pickaxe = getItemById('wooden_pickaxe');
    const sword = getItemById('wooden_sword');
    assert.ok(pickaxe);
    assert.ok(sword);

    // Pickaxe must NOT target tree trunk OR out-of-reach stone
    const pickTarget = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: (playerTx + 10) * TILE_SIZE,
      aimWorldY: footTy * TILE_SIZE,
      toolItem: pickaxe,
    });
    assert.equal(pickTarget, null);

    // Sword & undefined tool return null
    assert.equal(
      selectSmartCursorTile({
        world,
        playerBody: player,
        aimWorldX: (playerTx + 2) * TILE_SIZE,
        aimWorldY: footTy * TILE_SIZE,
        toolItem: sword,
      }),
      null
    );
    assert.equal(
      selectSmartCursorTile({
        world,
        playerBody: player,
        aimWorldX: (playerTx + 2) * TILE_SIZE,
        aimWorldY: footTy * TILE_SIZE,
        toolItem: undefined,
      }),
      null
    );

    // Verify any returned target is strictly within Euclidean INTERACTION_REACH_TILES
    world.setFg(playerTx + 3, footTy - 1, BLOCK_ID.COPPER_ORE);
    const oreTarget = selectSmartCursorTile({
      world,
      playerBody: player,
      aimWorldX: (playerTx + 6) * TILE_SIZE,
      aimWorldY: (footTy - 1) * TILE_SIZE,
      toolItem: pickaxe,
    });
    assert.ok(oreTarget);
    assert.ok(isTileInReach(player, oreTarget.tx, oreTarget.ty, INTERACTION_REACH_TILES, TILE_SIZE));
  });
});
