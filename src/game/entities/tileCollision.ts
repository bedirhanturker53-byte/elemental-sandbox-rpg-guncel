import type { FacingDirection } from '../../core/EventBus';
import { isBlockPlatform, isBlockSolid } from '../../data/BlockRegistry';
import type { TileCoord } from '../../data/types';
import { shouldCollideWithPlatform } from './mobilityLogic';
import {
  DEFAULT_PLAYER_PHYSICS,
  MAX_DELTA_MS,
  PLAYER_BODY_HEIGHT,
  PLAYER_BODY_WIDTH,
  TILE_SIZE,
  type PlayerBodyState,
  type PlayerInputState,
  type PlayerPhysicsConfig,
} from './playerPhysics';

const COLLISION_EPSILON = 1e-4;

export interface SolidTileGrid {
  readonly width: number;
  readonly height: number;
  getFg(x: number, y: number): number;
}

/**
 * Tuned for Terraria-proportioned hero (14x40 px) traversing hills (~4.6–5.0 tile peak jump height).
 */
export const TILE_PLAYER_PHYSICS: PlayerPhysicsConfig = Object.freeze({
  ...DEFAULT_PLAYER_PHYSICS,
  moveSpeed: 156,
  groundAccel: 1480,
  airAccel: 1000,
  groundFriction: 1560,
  airFriction: 280,
  gravity: 680,
  maxFallSpeed: 410,
  jumpVelocity: -336, // v^2 / (2g) ≈ 83.0 px (~5.19 tiles theoretical, ~4.7 tiles discrete 60Hz)
  jumpCutMultiplier: 0.5,
  coyoteDuration: 0.1,
  jumpBufferDuration: 0.12,
});

export function getSpawnPixelPosition(
  spawnTile: TileCoord,
  bodyWidth: number = PLAYER_BODY_WIDTH,
  bodyHeight: number = PLAYER_BODY_HEIGHT
): { readonly x: number; readonly y: number } {
  // spawnTile is the empty air tile directly above solid surface ground (spawnTile.y + 1).
  const x = spawnTile.x * TILE_SIZE + (TILE_SIZE - bodyWidth) / 2;
  const y = (spawnTile.y + 1) * TILE_SIZE - bodyHeight;
  return { x, y };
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

function isTileSolidInGrid(grid: SolidTileGrid, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= grid.width || ty < 0 || ty >= grid.height) {
    return false;
  }
  return isBlockSolid(grid.getFg(tx, ty));
}

function hasSolidInColumn(
  grid: SolidTileGrid,
  tx: number,
  topTile: number,
  bottomTile: number
): boolean {
  for (let ty = topTile; ty <= bottomTile; ty += 1) {
    if (isTileSolidInGrid(grid, tx, ty)) {
      return true;
    }
  }
  return false;
}

function hasSolidInRow(
  grid: SolidTileGrid,
  ty: number,
  leftTile: number,
  rightTile: number
): boolean {
  for (let tx = leftTile; tx <= rightTile; tx += 1) {
    if (isTileSolidInGrid(grid, tx, ty)) {
      return true;
    }
  }
  return false;
}

function hasPlatformInRow(
  grid: SolidTileGrid,
  ty: number,
  leftTile: number,
  rightTile: number
): boolean {
  if (ty < 0 || ty >= grid.height) {
    return false;
  }
  const minX = Math.max(0, leftTile);
  const maxX = Math.min(grid.width - 1, rightTile);
  for (let tx = minX; tx <= maxX; tx += 1) {
    if (isBlockPlatform(grid.getFg(tx, ty))) {
      return true;
    }
  }
  return false;
}

/**
 * Pure axis-separated (X first, then Y) tile-grid AABB player physics & collision.
 */
export function stepTileCollisionPhysics(
  state: PlayerBodyState,
  input: PlayerInputState,
  grid: SolidTileGrid,
  dtSec: number,
  config: PlayerPhysicsConfig = TILE_PLAYER_PHYSICS
): PlayerBodyState {
  const safeDt = Math.max(0, Math.min(dtSec, MAX_DELTA_MS / 1000));
  if (safeDt === 0) {
    return {
      ...state,
      justJumped: false,
      justLanded: false,
    };
  }

  const worldPixelWidth = grid.width * TILE_SIZE;
  const worldPixelHeight = grid.height * TILE_SIZE;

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

  // =========================================================================
  // 1. Horizontal axis (X) resolution + 1-Block Auto-Step (v2.2.0)
  // =========================================================================
  let nextX = state.x + vx * safeDt;
  const maxAllowedX = Math.max(0, worldPixelWidth - state.width);
  if (nextX < 0) {
    nextX = 0;
    vx = 0;
  } else if (nextX > maxAllowedX) {
    nextX = maxAllowedX;
    vx = 0;
  }

  let effectiveY = state.y;
  const topTileForX = Math.floor((effectiveY + COLLISION_EPSILON) / TILE_SIZE);
  const bottomTileForX = Math.floor((effectiveY + state.height - COLLISION_EPSILON) / TILE_SIZE);

  const tryAutoStep = (blockedTx: number, candidateX: number): boolean => {
    if (!state.grounded || justJumped || vy < 0) {
      return false;
    }
    if (!isTileSolidInGrid(grid, blockedTx, bottomTileForX)) {
      return false;
    }
    const steppedY = bottomTileForX * TILE_SIZE - state.height;
    if (steppedY < 0 || effectiveY - steppedY > TILE_SIZE + COLLISION_EPSILON) {
      return false;
    }
    const stepTopTile = Math.floor((steppedY + COLLISION_EPSILON) / TILE_SIZE);
    const stepBottomTile = Math.floor((steppedY + state.height - COLLISION_EPSILON) / TILE_SIZE);

    // Ensure full body clearance above the 1-block step at target horizontal footprint
    const targetLeftTile = Math.floor((candidateX + COLLISION_EPSILON) / TILE_SIZE);
    const targetRightTile = Math.floor((candidateX + state.width - COLLISION_EPSILON) / TILE_SIZE);
    for (let cx = targetLeftTile; cx <= targetRightTile; cx += 1) {
      if (hasSolidInColumn(grid, cx, stepTopTile, stepBottomTile)) {
        return false;
      }
    }

    // Ensure headroom above current position so we never clip into low ceilings
    const currLeftTile = Math.floor((state.x + COLLISION_EPSILON) / TILE_SIZE);
    const currRightTile = Math.floor((state.x + state.width - COLLISION_EPSILON) / TILE_SIZE);
    for (let cx = currLeftTile; cx <= currRightTile; cx += 1) {
      if (hasSolidInColumn(grid, cx, stepTopTile, topTileForX)) {
        return false;
      }
    }

    effectiveY = steppedY;
    return true;
  };

  if (vx > 0) {
    const startCol = Math.floor((state.x + state.width - COLLISION_EPSILON) / TILE_SIZE);
    const endCol = Math.floor((nextX + state.width - COLLISION_EPSILON) / TILE_SIZE);
    for (let tx = startCol; tx <= endCol; tx += 1) {
      if (hasSolidInColumn(grid, tx, topTileForX, bottomTileForX)) {
        if (tryAutoStep(tx, nextX)) {
          break;
        }
        nextX = tx * TILE_SIZE - state.width;
        vx = 0;
        break;
      }
    }
  } else if (vx < 0) {
    const startCol = Math.floor((state.x + COLLISION_EPSILON) / TILE_SIZE);
    const endCol = Math.floor(nextX / TILE_SIZE);
    for (let tx = startCol; tx >= endCol; tx -= 1) {
      if (hasSolidInColumn(grid, tx, topTileForX, bottomTileForX)) {
        if (tryAutoStep(tx, nextX)) {
          break;
        }
        nextX = (tx + 1) * TILE_SIZE;
        vx = 0;
        break;
      }
    }
  }

  // Re-clamp horizontal bounds after tile snap
  if (nextX < 0) {
    nextX = 0;
    vx = 0;
  } else if (nextX > maxAllowedX) {
    nextX = maxAllowedX;
    vx = 0;
  }

  // =========================================================================
  // 2. Vertical axis (Y) resolution
  // =========================================================================
  let nextY = effectiveY + vy * safeDt;
  let grounded = false;
  const maxAllowedY = Math.max(0, worldPixelHeight - state.height);

  if (nextY < 0) {
    nextY = 0;
    if (vy < 0) {
      vy = 0;
    }
  } else if (nextY > maxAllowedY) {
    nextY = maxAllowedY;
    vy = 0;
    grounded = true;
  }

  const leftTileForY = Math.floor((nextX + COLLISION_EPSILON) / TILE_SIZE);
  const rightTileForY = Math.floor((nextX + state.width - COLLISION_EPSILON) / TILE_SIZE);

  if (vy >= 0) {
    const prevBottomY = effectiveY + state.height;
    const nextBottomY = nextY + state.height;
    const droppingThrough = Boolean(input.droppingThrough);
    const startRow = Math.floor((prevBottomY - COLLISION_EPSILON) / TILE_SIZE);
    const endRow = Math.floor(nextBottomY / TILE_SIZE);
    for (let ty = Math.max(0, startRow); ty <= endRow; ty += 1) {
      const tileTopPx = ty * TILE_SIZE;
      // Only resolve against tiles at or below the previous feet position (prevents snagging inside walls)
      if (tileTopPx < prevBottomY - COLLISION_EPSILON) {
        continue;
      }
      if (hasSolidInRow(grid, ty, leftTileForY, rightTileForY)) {
        nextY = tileTopPx - state.height;
        vy = 0;
        grounded = true;
        break;
      }
      if (
        hasPlatformInRow(grid, ty, leftTileForY, rightTileForY) &&
        shouldCollideWithPlatform(prevBottomY, nextBottomY, tileTopPx, vy, droppingThrough)
      ) {
        nextY = tileTopPx - state.height;
        vy = 0;
        grounded = true;
        break;
      }
    }
  } else {
    const startRow = Math.floor((effectiveY + COLLISION_EPSILON) / TILE_SIZE);
    const endRow = Math.floor(nextY / TILE_SIZE);
    for (let ty = startRow; ty >= endRow; ty -= 1) {
      if (hasSolidInRow(grid, ty, leftTileForY, rightTileForY)) {
        nextY = (ty + 1) * TILE_SIZE;
        vy = 0;
        break;
      }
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
