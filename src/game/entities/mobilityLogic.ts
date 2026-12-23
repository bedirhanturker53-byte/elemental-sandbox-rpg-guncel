import { isBlockClimbable, isBlockSolid } from '../../data/BlockRegistry';
import { TILE_SIZE, type PlayerBodyState } from './playerPhysics';
import type { SolidTileGrid } from './tileCollision';

export const GRAPPLE_MAX_RANGE_TILES = 15;
export const GRAPPLE_MAX_RANGE_PX = GRAPPLE_MAX_RANGE_TILES * TILE_SIZE; // 240 px
export const GRAPPLE_LAUNCH_SPEED = 760;
export const GRAPPLE_PULL_SPEED = 360;
export const GRAPPLE_RETRACT_SPEED = 940;
export const GRAPPLE_COOLDOWN_MS = 320;
export const GRAPPLE_ARRIVE_RADIUS_PX = 12;
export const GRAPPLE_JUMP_RELEASE_VY = -265;

export const ROPE_CLIMB_SPEED = 116;
export const ROPE_HORIZONTAL_SPEED = 74;
export const ROPE_JUMP_RELEASE_VY = -285;
export const PLATFORM_DROP_THROUGH_SEC = 0.22;

export type GrapplePhase = 'idle' | 'flying' | 'latched' | 'retracting';

export interface GrappleState {
  readonly phase: GrapplePhase;
  readonly hookX: number;
  readonly hookY: number;
  readonly vx: number;
  readonly vy: number;
  readonly anchorTileX: number;
  readonly anchorTileY: number;
  readonly traveledPx: number;
  readonly maxRangePx: number;
  readonly cooldownMs: number;
}

export interface GrappleStepResult {
  readonly state: GrappleState;
  readonly latchedJustNow: boolean;
  readonly pullVx: number | null;
  readonly pullVy: number | null;
  readonly releaseBoostVy: number | null;
}

export interface ClimbableOverlap {
  readonly tileX: number;
  readonly tileY: number;
  readonly centerX: number;
}

export interface RopeClimbStepResult {
  readonly vx: number;
  readonly vy: number;
  readonly releasedByJump: boolean;
}

/**
 * Pure one-way platform collision predicate.
 * Collides only when descending (vy >= 0), not holding drop-through,
 * and previous feet were at or above the platform top edge while next feet cross it.
 */
export function shouldCollideWithPlatform(
  prevBottomY: number,
  nextBottomY: number,
  platformTopY: number,
  vy: number,
  droppingThrough: boolean
): boolean {
  if (droppingThrough || vy < 0) {
    return false;
  }
  return prevBottomY <= platformTopY + 0.5 && nextBottomY >= platformTopY - 0.5;
}

/**
 * Checks whether the player's center column overlaps a climbable tile (e.g., climbing rope).
 */
export function findOverlappingClimbableTile(
  body: Pick<PlayerBodyState, 'x' | 'y' | 'width' | 'height'>,
  grid: SolidTileGrid,
  tileSize: number = TILE_SIZE
): ClimbableOverlap | null {
  const centerX = body.x + body.width / 2;
  const tx = Math.floor(centerX / tileSize);
  if (tx < 0 || tx >= grid.width) {
    return null;
  }

  const topTile = Math.max(0, Math.floor((body.y + 1) / tileSize));
  const bottomTile = Math.min(grid.height - 1, Math.floor((body.y + body.height - 1) / tileSize));

  for (let ty = topTile; ty <= bottomTile; ty += 1) {
    if (isBlockClimbable(grid.getFg(tx, ty))) {
      return {
        tileX: tx,
        tileY: ty,
        centerX: (tx + 0.5) * tileSize,
      };
    }
  }
  return null;
}

export function isPlayerOverlappingClimbable(
  body: Pick<PlayerBodyState, 'x' | 'y' | 'width' | 'height'>,
  grid: SolidTileGrid,
  tileSize: number = TILE_SIZE
): boolean {
  return findOverlappingClimbableTile(body, grid, tileSize) !== null;
}

/**
 * Computes velocity for a player attached to a climbing rope.
 * Cancels gravity completely, aligns gently toward the rope axis when idle horizontally,
 * and detaches cleanly with an upward jump impulse when jumpPressed is true.
 */
export function stepRopeClimbing(
  body: Pick<PlayerBodyState, 'x' | 'width'>,
  inputX: number,
  inputY: number,
  jumpPressed: boolean,
  ropeCenterX: number
): RopeClimbStepResult {
  if (jumpPressed) {
    return {
      vx: inputX * ROPE_HORIZONTAL_SPEED * 1.45,
      vy: ROPE_JUMP_RELEASE_VY,
      releasedByJump: true,
    };
  }

  let vx = 0;
  if (Math.abs(inputX) > 0.05) {
    vx = inputX * ROPE_HORIZONTAL_SPEED;
  } else {
    const playerCenterX = body.x + body.width / 2;
    const dx = ropeCenterX - playerCenterX;
    if (Math.abs(dx) > 0.75) {
      vx = Math.max(-60, Math.min(60, dx * 8));
    }
  }

  const vy = Math.abs(inputY) > 0.05 ? inputY * ROPE_CLIMB_SPEED : 0;
  return {
    vx,
    vy,
    releasedByJump: false,
  };
}

export function createIdleGrappleState(cooldownMs = 0): GrappleState {
  return {
    phase: 'idle',
    hookX: 0,
    hookY: 0,
    vx: 0,
    vy: 0,
    anchorTileX: -1,
    anchorTileY: -1,
    traveledPx: 0,
    maxRangePx: GRAPPLE_MAX_RANGE_PX,
    cooldownMs: Math.max(0, cooldownMs),
  };
}

export function cancelGrapplingHook(state: GrappleState): GrappleState {
  if (state.phase === 'idle') {
    return state;
  }
  return createIdleGrappleState(Math.max(state.cooldownMs, 140));
}

export function launchGrapplingHook(
  state: GrappleState,
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  maxRangePx: number = GRAPPLE_MAX_RANGE_PX
): GrappleState {
  if (state.cooldownMs > 0) {
    return state;
  }

  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 1 ? dx / dist : 0.7071;
  const ny = dist > 1 ? dy / dist : -0.7071;

  return {
    phase: 'flying',
    hookX: originX,
    hookY: originY,
    vx: nx * GRAPPLE_LAUNCH_SPEED,
    vy: ny * GRAPPLE_LAUNCH_SPEED,
    anchorTileX: -1,
    anchorTileY: -1,
    traveledPx: 0,
    maxRangePx,
    cooldownMs: GRAPPLE_COOLDOWN_MS,
  };
}

/**
 * Pure simulation step for the grappling hook projectile, latching, pulling, and retraction.
 */
export function stepGrapplingHook(
  state: GrappleState,
  playerCenterX: number,
  playerCenterY: number,
  grid: SolidTileGrid,
  dtSec: number,
  jumpPressed: boolean,
  tileSize: number = TILE_SIZE
): GrappleStepResult {
  const safeDt = Math.max(0, Math.min(dtSec, 0.05));
  const nextCooldownMs = Math.max(0, state.cooldownMs - safeDt * 1000);

  if (state.phase === 'idle') {
    return {
      state: nextCooldownMs === state.cooldownMs ? state : { ...state, cooldownMs: nextCooldownMs },
      latchedJustNow: false,
      pullVx: null,
      pullVy: null,
      releaseBoostVy: null,
    };
  }

  if (state.phase === 'flying') {
    const stepDistance = Math.hypot(state.vx * safeDt, state.vy * safeDt);
    const subSteps = Math.max(1, Math.ceil(stepDistance / 4));
    const subDt = safeDt / subSteps;

    let hx = state.hookX;
    let hy = state.hookY;
    let traveled = state.traveledPx;

    for (let i = 0; i < subSteps; i += 1) {
      hx += state.vx * subDt;
      hy += state.vy * subDt;
      traveled += stepDistance / subSteps;

      const tx = Math.floor(hx / tileSize);
      const ty = Math.floor(hy / tileSize);

      if (tx < 0 || tx >= grid.width || ty < 0 || ty >= grid.height) {
        return {
          state: {
            ...state,
            phase: 'retracting',
            hookX: hx,
            hookY: hy,
            traveledPx: traveled,
            cooldownMs: nextCooldownMs,
          },
          latchedJustNow: false,
          pullVx: null,
          pullVy: null,
          releaseBoostVy: null,
        };
      }

      if (isBlockSolid(grid.getFg(tx, ty))) {
        return {
          state: {
            ...state,
            phase: 'latched',
            hookX: hx,
            hookY: hy,
            vx: 0,
            vy: 0,
            anchorTileX: tx,
            anchorTileY: ty,
            traveledPx: traveled,
            cooldownMs: nextCooldownMs,
          },
          latchedJustNow: true,
          pullVx: null,
          pullVy: null,
          releaseBoostVy: null,
        };
      }

      if (traveled >= state.maxRangePx) {
        return {
          state: {
            ...state,
            phase: 'retracting',
            hookX: hx,
            hookY: hy,
            traveledPx: state.maxRangePx,
            cooldownMs: nextCooldownMs,
          },
          latchedJustNow: false,
          pullVx: null,
          pullVy: null,
          releaseBoostVy: null,
        };
      }
    }

    return {
      state: {
        ...state,
        hookX: hx,
        hookY: hy,
        traveledPx: traveled,
        cooldownMs: nextCooldownMs,
      },
      latchedJustNow: false,
      pullVx: null,
      pullVy: null,
      releaseBoostVy: null,
    };
  }

  if (state.phase === 'latched') {
    // Release automatically if anchored block was mined/broken
    const stillSolid =
      state.anchorTileX >= 0 &&
      state.anchorTileX < grid.width &&
      state.anchorTileY >= 0 &&
      state.anchorTileY < grid.height &&
      isBlockSolid(grid.getFg(state.anchorTileX, state.anchorTileY));

    if (!stillSolid) {
      return {
        state: createIdleGrappleState(nextCooldownMs),
        latchedJustNow: false,
        pullVx: null,
        pullVy: null,
        releaseBoostVy: null,
      };
    }

    if (jumpPressed) {
      return {
        state: createIdleGrappleState(Math.max(nextCooldownMs, 160)),
        latchedJustNow: false,
        pullVx: null,
        pullVy: null,
        releaseBoostVy: GRAPPLE_JUMP_RELEASE_VY,
      };
    }

    const dx = state.hookX - playerCenterX;
    const dy = state.hookY - playerCenterY;
    const dist = Math.hypot(dx, dy);

    if (dist <= GRAPPLE_ARRIVE_RADIUS_PX) {
      return {
        state: { ...state, cooldownMs: nextCooldownMs },
        latchedJustNow: false,
        pullVx: 0,
        pullVy: 0,
        releaseBoostVy: null,
      };
    }

    const pullVx = (dx / dist) * GRAPPLE_PULL_SPEED;
    const pullVy = (dy / dist) * GRAPPLE_PULL_SPEED;
    return {
      state: { ...state, cooldownMs: nextCooldownMs },
      latchedJustNow: false,
      pullVx,
      pullVy,
      releaseBoostVy: null,
    };
  }

  // Retracting phase
  const dx = playerCenterX - state.hookX;
  const dy = playerCenterY - state.hookY;
  const dist = Math.hypot(dx, dy);
  const retractStep = GRAPPLE_RETRACT_SPEED * safeDt;
  if (dist <= retractStep + 6) {
    return {
      state: createIdleGrappleState(nextCooldownMs),
      latchedJustNow: false,
      pullVx: null,
      pullVy: null,
      releaseBoostVy: null,
    };
  }

  return {
    state: {
      ...state,
      hookX: state.hookX + (dx / dist) * retractStep,
      hookY: state.hookY + (dy / dist) * retractStep,
      cooldownMs: nextCooldownMs,
    },
    latchedJustNow: false,
    pullVx: null,
    pullVy: null,
    releaseBoostVy: null,
  };
}
