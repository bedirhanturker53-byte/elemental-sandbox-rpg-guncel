import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDeltaMs,
  createInitialPlayerBody,
  MAX_DELTA_MS,
  stepPlayerPhysics,
  type PhysicsWorldBounds,
  type PlatformRect,
  type PlayerInputState,
} from './playerPhysics';

const NO_INPUT: PlayerInputState = {
  left: false,
  right: false,
  jumpPressed: false,
  jumpHeld: false,
};

const WORLD_BOUNDS: PhysicsWorldBounds = {
  minX: 0,
  maxX: 1000,
  minY: 0,
  maxY: 600,
};

const FLAT_GROUND: readonly PlatformRect[] = [
  { x: 0, y: 200, width: 1000, height: 100 },
];

test('clampDeltaMs caps delta to at most 50ms and handles invalid values', () => {
  assert.equal(clampDeltaMs(16.6), 16.6);
  assert.equal(clampDeltaMs(50), MAX_DELTA_MS);
  assert.equal(clampDeltaMs(240), MAX_DELTA_MS);
  assert.equal(clampDeltaMs(-10), 0);
  assert.equal(clampDeltaMs(Number.NaN), 0);
});

test('gravity drops player onto flat ground and marks grounded without tunneling', () => {
  let body = createInitialPlayerBody(100, 140);

  for (let i = 0; i < 60; i += 1) {
    body = stepPlayerPhysics(body, NO_INPUT, FLAT_GROUND, WORLD_BOUNDS, 1 / 60);
  }

  assert.equal(body.grounded, true);
  assert.equal(body.y + body.height, 200);
  assert.equal(body.vy, 0);
});

test('player walks right and left, updates facing, and clamps to world bounds', () => {
  let body = createInitialPlayerBody(20, 185);
  // Settle on ground first
  body = stepPlayerPhysics(body, NO_INPUT, FLAT_GROUND, WORLD_BOUNDS, 1 / 60);
  const startX = body.x;

  for (let i = 0; i < 20; i += 1) {
    body = stepPlayerPhysics(
      body,
      { left: false, right: true, jumpPressed: false, jumpHeld: false },
      FLAT_GROUND,
      WORLD_BOUNDS,
      1 / 60
    );
  }
  assert.equal(body.facing, 'right');
  assert.ok(body.x > startX + 20);

  for (let i = 0; i < 60; i += 1) {
    body = stepPlayerPhysics(
      body,
      { left: true, right: false, jumpPressed: false, jumpHeld: false },
      FLAT_GROUND,
      WORLD_BOUNDS,
      1 / 60
    );
  }
  assert.equal(body.facing, 'left');
  assert.equal(body.x, 0);
});

test('Space jump clears a 3-tile (48px) elevated test platform and lands on top', () => {
  const platforms: readonly PlatformRect[] = [
    ...FLAT_GROUND,
    { x: 140, y: 152, width: 96, height: 16 },
  ];

  let body = createInitialPlayerBody(100, 185);
  body = stepPlayerPhysics(body, NO_INPUT, platforms, WORLD_BOUNDS, 1 / 60);
  assert.equal(body.grounded, true);

  // Jump while moving right
  body = stepPlayerPhysics(
    body,
    { left: false, right: true, jumpPressed: true, jumpHeld: true },
    platforms,
    WORLD_BOUNDS,
    1 / 60
  );
  assert.equal(body.justJumped, true);
  assert.equal(body.grounded, false);

  let reachedPlatformHeight = false;
  for (let i = 0; i < 45; i += 1) {
    body = stepPlayerPhysics(
      body,
      { left: false, right: true, jumpPressed: false, jumpHeld: true },
      platforms,
      WORLD_BOUNDS,
      1 / 60
    );
    if (body.grounded && body.y + body.height === 152) {
      reachedPlatformHeight = true;
      break;
    }
  }

  assert.equal(reachedPlatformHeight, true);
});
