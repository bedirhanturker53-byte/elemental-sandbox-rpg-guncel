import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../../data/BlockRegistry';
import { WorldData } from '../../world/WorldData';
import {
  createIdleGrappleState,
  findOverlappingClimbableTile,
  GRAPPLE_JUMP_RELEASE_VY,
  GRAPPLE_MAX_RANGE_PX,
  launchGrapplingHook,
  ROPE_CLIMB_SPEED,
  ROPE_JUMP_RELEASE_VY,
  shouldCollideWithPlatform,
  stepGrapplingHook,
  stepRopeClimbing,
} from './mobilityLogic';
import { createInitialPlayerBody, TILE_SIZE } from './playerPhysics';
import { stepTileCollisionPhysics } from './tileCollision';

test('one-way platform lets player jump upward through it, lands from above, and drops through when droppingThrough=true', () => {
  // Pure predicate checks
  assert.equal(shouldCollideWithPlatform(78, 82, 80, 120, false), true);
  assert.equal(shouldCollideWithPlatform(82, 78, 80, -180, false), false);
  assert.equal(shouldCollideWithPlatform(78, 82, 80, 120, true), false);

  // Full tile-collision simulation
  const world = new WorldData('small');
  for (let x = 0; x < 20; x += 1) {
    world.setFg(x, 15, BLOCK_ID.STONE);
  }
  for (let x = 6; x <= 12; x += 1) {
    world.setFg(x, 12, BLOCK_ID.WOODEN_PLATFORM);
  }

  // 1. Jumping upward from stone floor below platform passes straight through
  let body = createInitialPlayerBody(8 * TILE_SIZE, 15 * TILE_SIZE);
  body = { ...body, y: 15 * TILE_SIZE - body.height, vy: -316, grounded: false };
  for (let i = 0; i < 16; i += 1) {
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: false, jumpHeld: true },
      world,
      1 / 60
    );
  }
  assert.ok(body.y + body.height < 12 * TILE_SIZE, 'Player should ascend cleanly above one-way platform');

  // 2. Falling back down lands cleanly on platform top (y + height === 12 * 16)
  for (let i = 0; i < 60; i += 1) {
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: false, jumpHeld: false },
      world,
      1 / 60
    );
    if (body.grounded) {
      break;
    }
  }
  assert.equal(body.grounded, true);
  assert.equal(body.y + body.height, 12 * TILE_SIZE);

  // 3. Holding drop-through (S) drops smoothly past the platform toward the floor below
  for (let i = 0; i < 15; i += 1) {
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: false, jumpHeld: false, droppingThrough: true },
      world,
      1 / 60
    );
  }
  assert.ok(body.y + body.height > 12 * TILE_SIZE + 4, 'Player should drop through platform when droppingThrough=true');
});

test('climbing rope detects overlap, cancels gravity when climbing up/down, and releases on jump', () => {
  const world = new WorldData('small');
  for (let y = 4; y <= 12; y += 1) {
    world.setFg(7, y, BLOCK_ID.CLIMBING_ROPE);
  }

  const bodyOnRope = createInitialPlayerBody(7 * TILE_SIZE + 2, 8 * TILE_SIZE);
  const overlap = findOverlappingClimbableTile(bodyOnRope, world);
  assert.ok(overlap);
  assert.equal(overlap.tileX, 7);

  const climbUp = stepRopeClimbing(bodyOnRope, 0, -1, false, overlap.centerX);
  assert.equal(climbUp.releasedByJump, false);
  assert.equal(climbUp.vy, -ROPE_CLIMB_SPEED);

  const climbIdle = stepRopeClimbing(bodyOnRope, 0, 0, false, overlap.centerX);
  assert.equal(climbIdle.vy, 0, 'Holding rope without vertical input cancels gravity');

  const jumpOff = stepRopeClimbing(bodyOnRope, 1, 0, true, overlap.centerX);
  assert.equal(jumpOff.releasedByJump, true);
  assert.equal(jumpOff.vy, ROPE_JUMP_RELEASE_VY);
});

test('grappling hook latches on solid tiles, pulls player, releases with jump momentum, and retracts after 15-tile miss', () => {
  const world = new WorldData('small');
  // Solid ceiling block at (12, 6)
  world.setFg(12, 6, BLOCK_ID.STONE);

  const playerX = 6 * TILE_SIZE;
  const playerY = 12 * TILE_SIZE;
  const targetX = 12 * TILE_SIZE + 8;
  const targetY = 6 * TILE_SIZE + 8;

  let grapple = launchGrapplingHook(createIdleGrappleState(), playerX, playerY, targetX, targetY);
  assert.equal(grapple.phase, 'flying');

  let latched = false;
  for (let i = 0; i < 40; i += 1) {
    const step = stepGrapplingHook(grapple, playerX, playerY, world, 1 / 60, false);
    grapple = step.state;
    if (step.latchedJustNow) {
      latched = true;
      break;
    }
  }
  assert.equal(latched, true);
  assert.equal(grapple.phase, 'latched');
  assert.equal(grapple.anchorTileX, 12);
  assert.equal(grapple.anchorTileY, 6);

  // Pull velocity points toward the latched anchor
  const pullStep = stepGrapplingHook(grapple, playerX, playerY, world, 1 / 60, false);
  assert.ok(pullStep.pullVx !== null && pullStep.pullVx > 0);
  assert.ok(pullStep.pullVy !== null && pullStep.pullVy < 0);

  // Pressing Jump releases hook with upward boost
  const releaseStep = stepGrapplingHook(pullStep.state, playerX, playerY, world, 1 / 60, true);
  assert.equal(releaseStep.state.phase, 'idle');
  assert.equal(releaseStep.releaseBoostVy, GRAPPLE_JUMP_RELEASE_VY);

  // Firing into open air retracts cleanly once max range (15 tiles = 240px) is exceeded
  let missHook = launchGrapplingHook(
    createIdleGrappleState(),
    2 * TILE_SIZE,
    18 * TILE_SIZE,
    30 * TILE_SIZE,
    18 * TILE_SIZE,
    GRAPPLE_MAX_RANGE_PX
  );
  let sawRetracting = false;
  for (let i = 0; i < 60; i += 1) {
    const step = stepGrapplingHook(missHook, 2 * TILE_SIZE, 18 * TILE_SIZE, world, 1 / 60, false);
    missHook = step.state;
    if (missHook.phase === 'retracting') {
      sawRetracting = true;
    }
    if (sawRetracting && missHook.phase === 'idle') {
      break;
    }
  }
  assert.equal(sawRetracting, true);
  assert.equal(missHook.phase, 'idle');
});
