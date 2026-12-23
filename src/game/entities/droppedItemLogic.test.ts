import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID } from '../../data/BlockRegistry';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import { WorldData } from '../../world/WorldData';
import {
  createEmptyDroppedItemState,
  MAGNET_COLLECT_MIN_RADIUS_PX,
  PICKUP_DELAY_SEC,
  stepDroppedItem,
} from './droppedItemLogic';
import type { PlayerAabb } from '../../systems/worldInteractionLogic';

function makeFlatWorld(): WorldData {
  const world = new WorldData('small');
  for (let x = 0; x < world.width; x += 1) {
    world.setFg(x, 40, BLOCK_ID.STONE);
  }
  return world;
}

describe('v2.5.1 Dropped Item Magnet Anti-Orbit Physics', () => {
  it('damps strong tangential velocity and collects item cleanly into a stationary player without orbiting', () => {
    const world = makeFlatWorld();
    const player: PlayerAabb = {
      x: 50 * TILE_SIZE - 10,
      y: 40 * TILE_SIZE - 42,
      width: 20,
      height: 42,
    };
    const playerCenterX = player.x + player.width * 0.5;
    const playerCenterY = player.y + player.height * 0.5;

    const item = createEmptyDroppedItemState();
    item.active = true;
    item.itemId = 'iron_ore';
    item.count = 1;
    item.ageSec = PICKUP_DELAY_SEC + 0.1;
    // Start 2.6 tiles right of player with strong sideways/upward tangential velocity that used to cause orbiting
    item.x = playerCenterX + 2.6 * TILE_SIZE;
    item.y = playerCenterY - 8;
    item.vx = 0;
    item.vy = -210;

    let collected = false;
    let frames = 0;
    for (let i = 0; i < 60; i += 1) {
      frames = i + 1;
      const res = stepDroppedItem(item, player, world, 1 / 60, TILE_SIZE, true);
      if (res.shouldCollect) {
        collected = true;
        break;
      }
    }

    assert.equal(collected, true, 'Item must converge and collect into stationary player instead of orbiting');
    assert.ok(frames <= 40, `Expected collection within <= 40 frames (< 0.7s), took ${frames} frames`);
  });

  it('collects immediately when a single frame step reaches or crosses the player pickup radius', () => {
    const world = makeFlatWorld();
    const player: PlayerAabb = {
      x: 50 * TILE_SIZE - 10,
      y: 40 * TILE_SIZE - 42,
      width: 20,
      height: 42,
    };
    const playerCenterX = player.x + player.width * 0.5;
    const playerCenterY = player.y + player.height * 0.5;

    const item = createEmptyDroppedItemState();
    item.active = true;
    item.itemId = 'copper_ore';
    item.count = 1;
    item.ageSec = PICKUP_DELAY_SEC + 0.1;
    item.x = playerCenterX + MAGNET_COLLECT_MIN_RADIUS_PX + 4;
    item.y = playerCenterY;
    item.vx = -260;
    item.vy = 0;

    const res = stepDroppedItem(item, player, world, 1 / 30, TILE_SIZE, true);
    assert.equal(res.shouldCollect, true, 'Anti-overshoot check must collect item on crossing frame');
  });

  it('does NOT magnetize or orbit when inventory cannot accept the item (canAcceptItem = false)', () => {
    const world = makeFlatWorld();
    const player: PlayerAabb = {
      x: 50 * TILE_SIZE - 10,
      y: 40 * TILE_SIZE - 42,
      width: 20,
      height: 42,
    };
    const playerCenterX = player.x + player.width * 0.5;

    const item = createEmptyDroppedItemState();
    item.active = true;
    item.itemId = 'dirt_block';
    item.count = 1;
    item.ageSec = PICKUP_DELAY_SEC + 1.0;
    item.x = playerCenterX + 20; // Right next to player!
    item.y = 39 * TILE_SIZE;
    item.vx = 0;
    item.vy = 0;

    for (let i = 0; i < 60; i += 1) {
      const res = stepDroppedItem(item, player, world, 1 / 60, TILE_SIZE, false);
      assert.equal(res.isMagnetized, false);
      assert.equal(res.shouldCollect, false);
    }

    assert.equal(item.grounded, true, 'Uncollectable item must rest peacefully on the floor');
    assert.ok(Math.abs(item.x - (playerCenterX + 20)) < 0.5, 'Item must not drift toward full-inventory player');
  });

  it('v2.7.0 magnetRadiusMultiplier pulls farther items cleanly while preserving anti-orbit convergence', () => {
    const world = makeFlatWorld();
    const player: PlayerAabb = {
      x: 50 * TILE_SIZE - 10,
      y: 40 * TILE_SIZE - 42,
      width: 20,
      height: 42,
    };
    const playerCenterX = player.x + player.width * 0.5;
    const playerCenterY = player.y + player.height * 0.5;

    // Place item 6.2 tiles away: outside default 4.5-tile pull radius, inside 1.9x (~8.55-tile) Magnet Charm radius
    const farItemNoMagnet = createEmptyDroppedItemState();
    farItemNoMagnet.active = true;
    farItemNoMagnet.itemId = 'gold_ore';
    farItemNoMagnet.count = 1;
    farItemNoMagnet.ageSec = PICKUP_DELAY_SEC + 0.2;
    farItemNoMagnet.x = playerCenterX + 6.2 * TILE_SIZE;
    farItemNoMagnet.y = playerCenterY;

    const noMagnetRes = stepDroppedItem(farItemNoMagnet, player, world, 1 / 60, TILE_SIZE, true, 1);
    assert.equal(noMagnetRes.isMagnetized, false, 'Default 1x magnet should not pull item at 6.2 tiles');

    const farItemWithMagnet = createEmptyDroppedItemState();
    farItemWithMagnet.active = true;
    farItemWithMagnet.itemId = 'gold_ore';
    farItemWithMagnet.count = 1;
    farItemWithMagnet.ageSec = PICKUP_DELAY_SEC + 0.2;
    farItemWithMagnet.x = playerCenterX + 6.2 * TILE_SIZE;
    farItemWithMagnet.y = playerCenterY;
    farItemWithMagnet.vy = -180;

    let collected = false;
    let firstMagnetized = false;
    for (let i = 0; i < 80; i += 1) {
      const res = stepDroppedItem(farItemWithMagnet, player, world, 1 / 60, TILE_SIZE, true, 1.9);
      if (res.isMagnetized) firstMagnetized = true;
      if (res.shouldCollect) {
        collected = true;
        break;
      }
    }
    assert.equal(firstMagnetized, true, '1.9x Magnet Charm must magnetize item at 6.2 tiles');
    assert.equal(collected, true, '1.9x Magnet Charm must converge and collect without orbiting');
  });
});
