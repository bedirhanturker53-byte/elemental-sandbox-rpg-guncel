import type { FacingDirection } from '../../core/EventBus';

export const MAX_DELTA_MS = 50;
export const TILE_SIZE = 16;

export interface PlatformRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PhysicsWorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface PlayerInputState {
  readonly left: boolean;
  readonly right: boolean;
  readonly jumpPressed: boolean;
  readonly jumpHeld: boolean;
  readonly droppingThrough?: boolean;
}

export interface PlayerPhysicsConfig {
  readonly moveSpeed: number;
  readonly groundAccel: number;
  readonly airAccel: number;
  readonly groundFriction: number;
  readonly airFriction: number;
  readonly gravity: number;
  readonly maxFallSpeed: number;
  readonly jumpVelocity: number;
  readonly jumpCutMultiplier: number;
  readonly coyoteDuration: number;
  readonly jumpBufferDuration: number;
}

export const DEFAULT_PLAYER_PHYSICS: PlayerPhysicsConfig = {
  moveSpeed: 136,
  groundAccel: 1350,
  airAccel: 920,
  groundFriction: 1500,
  airFriction: 280,
  gravity: 680,
  maxFallSpeed: 380,
  jumpVelocity: -290,
  jumpCutMultiplier: 0.5,
  coyoteDuration: 0.1,
  jumpBufferDuration: 0.12,
};

export interface PlayerBodyState {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly vx: number;
  readonly vy: number;
  readonly grounded: boolean;
  readonly facing: FacingDirection;
  readonly coyoteTimer: number;
  readonly jumpBufferTimer: number;
  readonly walkDistance: number;
  readonly justJumped: boolean;
  readonly justLanded: boolean;
}

export function clampDeltaMs(rawDeltaMs: number): number {
  if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) {
    return 0;
  }
  return Math.min(rawDeltaMs, MAX_DELTA_MS);
}

export const PLAYER_BODY_WIDTH = 14;
export const PLAYER_BODY_HEIGHT = 40;

export function createInitialPlayerBody(x: number, y: number): PlayerBodyState {
  return {
    x,
    y,
    width: PLAYER_BODY_WIDTH,
    height: PLAYER_BODY_HEIGHT,
    vx: 0,
    vy: 0,
    grounded: false,
    facing: 'right',
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    justJumped: false,
    justLanded: false,
  };
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  b: PlatformRect
): boolean {
  return ax < b.x + b.width && ax + aw > b.x && ay < b.y + b.height && ay + ah > b.y;
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) {
    return Math.min(current + maxDelta, target);
  }
  if (current > target) {
    return Math.max(current - maxDelta, target);
  }
  return target;
}

export function stepPlayerPhysics(
  state: PlayerBodyState,
  input: PlayerInputState,
  platforms: readonly PlatformRect[],
  bounds: PhysicsWorldBounds,
  dtSec: number,
  config: PlayerPhysicsConfig = DEFAULT_PLAYER_PHYSICS
): PlayerBodyState {
  const safeDt = Math.max(0, Math.min(dtSec, MAX_DELTA_MS / 1000));
  if (safeDt === 0) {
    return {
      ...state,
      justJumped: false,
      justLanded: false,
    };
  }

  const moveAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let facing: FacingDirection = state.facing;
  if (moveAxis < 0) {
    facing = 'left';
  } else if (moveAxis > 0) {
    facing = 'right';
  }

  let vx = state.vx;
  if (moveAxis !== 0) {
    const accel = state.grounded ? config.groundAccel : config.airAccel;
    vx = approach(vx, moveAxis * config.moveSpeed, accel * safeDt);
  } else {
    const friction = state.grounded ? config.groundFriction : config.airFriction;
    vx = approach(vx, 0, friction * safeDt);
  }

  let coyoteTimer = state.grounded
    ? config.coyoteDuration
    : Math.max(0, state.coyoteTimer - safeDt);

  let jumpBufferTimer = input.jumpPressed
    ? config.jumpBufferDuration
    : Math.max(0, state.jumpBufferTimer - safeDt);

  let vy = state.vy;
  let justJumped = false;

  if (jumpBufferTimer > 0 && coyoteTimer > 0) {
    vy = config.jumpVelocity;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    justJumped = true;
  } else if (!input.jumpHeld && vy < -40) {
    vy *= config.jumpCutMultiplier;
  }

  vy = Math.min(vy + config.gravity * safeDt, config.maxFallSpeed);

  // Horizontal move & AABB resolution
  let nextX = state.x + vx * safeDt;
  if (nextX < bounds.minX) {
    nextX = bounds.minX;
    vx = 0;
  } else if (nextX + state.width > bounds.maxX) {
    nextX = bounds.maxX - state.width;
    vx = 0;
  }

  for (const platform of platforms) {
    if (!rectsOverlap(nextX, state.y, state.width, state.height, platform)) {
      continue;
    }
    if (vx > 0) {
      nextX = platform.x - state.width;
      vx = 0;
    } else if (vx < 0) {
      nextX = platform.x + platform.width;
      vx = 0;
    }
  }

  // Vertical move & AABB resolution
  let nextY = state.y + vy * safeDt;
  let grounded = false;

  if (nextY < bounds.minY) {
    nextY = bounds.minY;
    if (vy < 0) {
      vy = 0;
    }
  }

  for (const platform of platforms) {
    if (!rectsOverlap(nextX, nextY, state.width, state.height, platform)) {
      continue;
    }
    if (vy >= 0) {
      nextY = platform.y - state.height;
      vy = 0;
      grounded = true;
    } else {
      nextY = platform.y + platform.height;
      vy = 0;
    }
  }

  if (grounded) {
    coyoteTimer = config.coyoteDuration;
  }

  const justLanded = !state.grounded && grounded;
  const horizontalDelta = Math.abs(nextX - state.x);
  const walkDistance = grounded
    ? state.walkDistance + horizontalDelta
    : state.walkDistance;

  return {
    x: nextX,
    y: nextY,
    width: state.width,
    height: state.height,
    vx,
    vy,
    grounded,
    facing,
    coyoteTimer,
    jumpBufferTimer,
    walkDistance,
    justJumped,
    justLanded,
  };
}
