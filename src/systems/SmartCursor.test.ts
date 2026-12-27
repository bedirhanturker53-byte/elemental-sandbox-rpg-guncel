import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import { WorldData } from '../world/WorldData';
import {
  AIM_STICK_ACTIVATION_DRAG_PX,
  AIM_STICK_ACTIVATION_HOLD_MS,
  AIM_STICK_DEADZONE_RATIO,
  AIM_STICK_MAX_RADIUS_PX,
  computeAimStickVector,
  hasBlockPlacementSupport,
  resolveAimRayTile,
  resolveAimStickDirection,
  selectSmartMineTile,
  selectSmartPlaceTile,
  shouldActivateAimStickRing,
} from './SmartCursor';
import type { PlayerAabb } from './worldInteractionLogic';

function createPlayerAtTile(tx: number, footTy: number): PlayerAabb {
  return {
    x: tx * TILE_SIZE + 1,
    y: (footTy - 2) * TILE_SIZE + 8,
    width: 14,
    height: 40,
  };
}

function createSolidWorldWithClearing(
  width: number,
  height: number,
  clearMinX: number,
  clearMaxX: number,
  clearMinY: number,
  clearMaxY: number
): WorldData {
  const world = new WorldData('small', { width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inClear = x >= clearMinX && x <= clearMaxX && y >= clearMinY && y <= clearMaxY;
      world.setFg(x, y, inClear ? BLOCK_ID.AIR : BLOCK_ID.DIRT);
    }
  }
  return world;
}

describe('v4.7.2 Terraria Aim Stick & SmartCursor', () => {
  it('computes 360-degree aim vectors, deadzone filtering, clamping, and Tap vs Hold-Drag activation thresholds', () => {
    // Zero movement -> inside deadzone
    const zero = computeAimStickVector(100, 100, 100, 100);
    assert.equal(zero.inDeadzone, true);
    assert.equal(zero.magnitude, 0);
    assert.equal(zero.aimX, 0);
    assert.equal(zero.aimY, 0);

    // Small movement inside deadzone -> ignored direction, clamped thumb still tracked
    const tiny = computeAimStickVector(
      100,
      100,
      100 + AIM_STICK_MAX_RADIUS_PX * AIM_STICK_DEADZONE_RATIO * 0.5,
      100
    );
    assert.equal(tiny.inDeadzone, true);
    assert.equal(tiny.magnitude, 0);
    assert.ok(tiny.clampedX > 0);

    // Beyond max radius -> clamped to radius, normalized unit direction, magnitude 1
    const diag = computeAimStickVector(100, 100, 220, 220);
    assert.equal(diag.inDeadzone, false);
    assert.equal(diag.magnitude, 1);
    assert.ok(Math.abs(Math.hypot(diag.clampedX, diag.clampedY) - AIM_STICK_MAX_RADIUS_PX) < 0.01);
    assert.ok(Math.abs(diag.aimX - Math.SQRT1_2) < 0.01);
    assert.ok(Math.abs(diag.aimY - Math.SQRT1_2) < 0.01);
    assert.ok(Math.abs(diag.angleRad - Math.PI / 4) < 0.01);

    // Dual-mode activation thresholds (> 8px drag OR >= 110ms hold)
    assert.equal(shouldActivateAimStickRing(4, 50), false);
    assert.equal(shouldActivateAimStickRing(AIM_STICK_ACTIVATION_DRAG_PX, 100), false);
    assert.equal(shouldActivateAimStickRing(AIM_STICK_ACTIVATION_DRAG_PX + 1, 20), true);
    assert.equal(shouldActivateAimStickRing(0, AIM_STICK_ACTIVATION_HOLD_MS), true);

    // Deadzone fallback uses player facing cleanly
    const fallbackLeft = resolveAimStickDirection(zero, 'left');
    assert.equal(fallbackLeft.dirX, -1);
    assert.equal(fallbackLeft.dirY, 0);
    assert.equal(fallbackLeft.isDirectional, false);

    const activeDiag = resolveAimStickDirection(diag, 'left');
    assert.equal(activeDiag.isDirectional, true);
    assert.ok(activeDiag.dirX > 0.7 && activeDiag.dirY > 0.7);
  });

  it('targets the nearest breakable block across all 8 cardinal + diagonal directions', () => {
    // Player standing in a 3x3 air pocket surrounded by dirt on all sides
    const world = createSolidWorldWithClearing(32, 32, 14, 16, 12, 16);
    const player = createPlayerAtTile(15, 16);
    const pickaxe = getItemById('iron_pickaxe');
    assert.ok(pickaxe);

    const dirs: ReadonlyArray<{
      readonly name: string;
      readonly dx: number;
      readonly dy: number;
      readonly expectSignX: -1 | 0 | 1;
      readonly expectSignY: -1 | 0 | 1;
    }> = [
      { name: 'Right (E)', dx: 1, dy: 0, expectSignX: 1, expectSignY: 0 },
      { name: 'Left (W)', dx: -1, dy: 0, expectSignX: -1, expectSignY: 0 },
      { name: 'Down (S)', dx: 0, dy: 1, expectSignX: 0, expectSignY: 1 },
      { name: 'Up (N)', dx: 0, dy: -1, expectSignX: 0, expectSignY: -1 },
      { name: 'Down-Right (SE)', dx: 1, dy: 1, expectSignX: 1, expectSignY: 1 },
      { name: 'Down-Left (SW)', dx: -1, dy: 1, expectSignX: -1, expectSignY: 1 },
      { name: 'Up-Right (NE)', dx: 1, dy: -1, expectSignX: 1, expectSignY: -1 },
      { name: 'Up-Left (NW)', dx: -1, dy: -1, expectSignX: -1, expectSignY: -1 },
    ];

    for (const dir of dirs) {
      const target = selectSmartMineTile({
        world,
        playerBody: player,
        aimDirX: dir.dx,
        aimDirY: dir.dy,
        toolItem: pickaxe,
        reachTiles: 5,
      });
      assert.ok(target, `Expected valid smart mine target for ${dir.name}`);
      assert.equal(target.kind, 'mine');
      assert.equal(target.valid, true);
      if (dir.expectSignX !== 0) {
        assert.equal(
          Math.sign(target.tx - 15),
          dir.expectSignX,
          `${dir.name}: expected tx on side ${dir.expectSignX}, got tx=${target.tx}`
        );
      }
      if (dir.expectSignY !== 0) {
        const playerMidTy = 15;
        assert.equal(
          Math.sign(target.ty - playerMidTy),
          dir.expectSignY,
          `${dir.name}: expected ty on side ${dir.expectSignY}, got ty=${target.ty}`
        );
      }
    }
  });

  it('strictly respects reachTiles limit and returns null when all breakable blocks are out of reach', () => {
    const world = new WorldData('small', { width: 32, height: 32 });
    const player = createPlayerAtTile(10, 16);
    const pickaxe = getItemById('iron_pickaxe');
    assert.ok(pickaxe);

    // Block 8 tiles to the right -> out of 4-tile reach
    world.setFg(18, 15, BLOCK_ID.STONE);
    const tooFar = selectSmartMineTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      toolItem: pickaxe,
      reachTiles: 4,
    });
    assert.equal(tooFar, null);

    // Block 3 tiles to the right -> inside 4-tile reach
    world.setFg(13, 15, BLOCK_ID.STONE);
    const inRange = selectSmartMineTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      toolItem: pickaxe,
      reachTiles: 4,
    });
    assert.ok(inRange);
    assert.equal(inRange.tx, 13);
    assert.equal(inRange.ty, 15);
  });

  it('automatically advances to the next block in the same direction once the selected block breaks', () => {
    const world = new WorldData('small', { width: 32, height: 32 });
    const player = createPlayerAtTile(10, 16);
    const pickaxe = getItemById('iron_pickaxe');
    assert.ok(pickaxe);

    // Create a horizontal row of 3 blocks ahead of the player
    world.setFg(11, 15, BLOCK_ID.DIRT);
    world.setFg(12, 15, BLOCK_ID.DIRT);
    world.setFg(13, 15, BLOCK_ID.DIRT);

    const first = selectSmartMineTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      toolItem: pickaxe,
      reachTiles: 5,
    });
    assert.ok(first);
    assert.equal(first.tx, 11);
    assert.equal(first.ty, 15);

    // Break first block -> next frame must lock onto (12, 15)
    world.setFg(11, 15, BLOCK_ID.AIR);
    const second = selectSmartMineTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      toolItem: pickaxe,
      reachTiles: 5,
    });
    assert.ok(second);
    assert.equal(second.tx, 12);
    assert.equal(second.ty, 15);

    // Break second block -> next frame must lock onto (13, 15)
    world.setFg(12, 15, BLOCK_ID.AIR);
    const third = selectSmartMineTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      toolItem: pickaxe,
      reachTiles: 5,
    });
    assert.ok(third);
    assert.equal(third.tx, 13);
    assert.equal(third.ty, 15);
  });

  it('validates smart block placement (empty, supported by neighbor or bg wall, never overlapping player AABB)', () => {
    const world = new WorldData('small', { width: 32, height: 32 });
    const player = createPlayerAtTile(10, 16);

    // Empty sky with no neighbors and no bg wall -> no valid foreground placement support
    assert.equal(hasBlockPlacementSupport(world, 12, 15), false);
    const floatingAttempt = selectSmartPlaceTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      placeBlockId: BLOCK_ID.DIRT,
      placeLayer: 'fg',
      reachTiles: 5,
    });
    assert.equal(floatingAttempt, null);

    // Place a solid ground floor directly beneath the player (y = 17)
    for (let x = 8; x <= 11; x += 1) {
      world.setFg(x, 17, BLOCK_ID.STONE);
    }

    // Aiming right-down toward the cliff edge should select supported empty cell (11, 16) or (12, 17)
    const bridgeTarget = selectSmartPlaceTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0.45,
      placeBlockId: BLOCK_ID.DIRT,
      placeLayer: 'fg',
      reachTiles: 5,
    });
    assert.ok(bridgeTarget);
    assert.equal(bridgeTarget.kind, 'place');
    assert.equal(bridgeTarget.valid, true);
    assert.equal(world.getFg(bridgeTarget.tx, bridgeTarget.ty), BLOCK_ID.AIR);
    assert.equal(hasBlockPlacementSupport(world, bridgeTarget.tx, bridgeTarget.ty), true);
    // Must never overlap player's own column (10, 14..16)
    assert.equal(
      bridgeTarget.tx === 10 && bridgeTarget.ty >= 14 && bridgeTarget.ty <= 16,
      false
    );

    // Background wall alone also provides foreground placement support
    world.setBg(12, 15, WALL_ID.DIRT_WALL);
    assert.equal(hasBlockPlacementSupport(world, 12, 15), true);
    const wallSupported = selectSmartPlaceTile({
      world,
      playerBody: player,
      aimDirX: 1,
      aimDirY: 0,
      placeBlockId: BLOCK_ID.DIRT,
      placeLayer: 'fg',
      reachTiles: 5,
    });
    assert.ok(wallSupported);
    assert.equal(wallSupported.tx >= 11, true);
  });

  it('projects a valid in-bounds fallback ray tile for invalid-target visual feedback', () => {
    const world = new WorldData('small', { width: 20, height: 20 });
    const player = createPlayerAtTile(10, 10);
    const rightTile = resolveAimRayTile(world, player, 1, 0, 5);
    assert.ok(rightTile.tx > 10 && rightTile.tx < 20);
    const clampedEdge = resolveAimRayTile(world, createPlayerAtTile(19, 10), 1, 0, 5);
    assert.equal(clampedEdge.tx, 19);
  });
});
