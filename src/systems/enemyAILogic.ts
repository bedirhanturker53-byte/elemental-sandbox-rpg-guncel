import type { EnemyBehaviorType, EnemyData } from '../data/types';

export type EnemyAIState = 'idle' | 'patrol' | 'chase' | 'attack';

export interface EnemyAIInput {
  readonly enemy: EnemyData;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly grounded: boolean;
  readonly facing: 1 | -1;
  readonly aiState: EnemyAIState;
  readonly attackCooldownMs: number;
  readonly hopTimerMs: number;
  readonly patrolTimerMs: number;
  readonly patrolDir: 1 | -1;
  readonly flyPhase: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerAlive: boolean;
  readonly dtSec: number;
  readonly tileSize: number;
  readonly isStunned: boolean;
  readonly moveSpeedMultiplier: number;
  readonly knockbackMs: number;
  readonly obstacleAhead: boolean;
  readonly cliffAhead: boolean;
  readonly attackCooldownMultiplier?: number;
}

export interface EnemyAIStepResult {
  readonly aiState: EnemyAIState;
  readonly facing: 1 | -1;
  readonly vx: number;
  readonly vy: number;
  readonly attackCooldownMs: number;
  readonly hopTimerMs: number;
  readonly patrolTimerMs: number;
  readonly patrolDir: 1 | -1;
  readonly flyPhase: number;
  readonly wantsMeleeAttack: boolean;
  readonly wantsRangedAttack: boolean;
  readonly aimDx: number;
  readonly aimDy: number;
}

export interface SolidTileReader {
  isSolidTile(tileX: number, tileY: number): boolean;
}

export const HOPPER_CHASE_INTERVAL_MS = 760;
export const HOPPER_PATROL_INTERVAL_MS = 1450;
export const PATROL_SPEED_FACTOR = 0.42;
export const PATROL_TURN_INTERVAL_MS = 2400;
export const FLY_BOB_SPEED = 4.2;
export const FLY_BOB_AMPLITUDE_PX = 24;

/**
 * Checks whether a ground enemy has a 1-to-2 tile solid wall directly in front of it
 * (with headroom above so jumping can clear it).
 */
export function hasJumpableObstacleAhead(
  grid: SolidTileReader,
  centerX: number,
  bottomY: number,
  halfWidth: number,
  facing: 1 | -1,
  tileSize: number
): boolean {
  const probeX = Math.floor((centerX + facing * (halfWidth + 4)) / tileSize);
  const footTileY = Math.floor((bottomY - 2) / tileSize);
  const headTileY = footTileY - 1;
  const clearanceTileY = footTileY - 2;

  const blockedLow = grid.isSolidTile(probeX, footTileY);
  const blockedMid = grid.isSolidTile(probeX, headTileY);
  if (!blockedLow && !blockedMid) {
    return false;
  }

  // Only jump if there is clearance above the 1-2 tile obstacle
  const clearanceAbove = !grid.isSolidTile(probeX, clearanceTileY);
  const ownHeadClear = !grid.isSolidTile(Math.floor(centerX / tileSize), clearanceTileY);
  return clearanceAbove && ownHeadClear;
}

/**
 * Checks if patrolling forward would step off a drop of 2+ tiles.
 */
export function hasCliffAhead(
  grid: SolidTileReader,
  centerX: number,
  bottomY: number,
  halfWidth: number,
  facing: 1 | -1,
  tileSize: number
): boolean {
  const probeX = Math.floor((centerX + facing * (halfWidth + 5)) / tileSize);
  const below1 = Math.floor((bottomY + 2) / tileSize);
  const below2 = below1 + 1;
  return !grid.isSolidTile(probeX, below1) && !grid.isSolidTile(probeX, below2);
}

/**
 * Pure, Phaser-independent enemy AI state machine step supporting all 4 Phase 4.3 behaviors:
 * - hopper (slimes: periodic leaps toward player or while patrolling)
 * - melee (ground chasers with obstacle auto-jump)
 * - ranged (keeps 5-9 tile firing band & requests projectile shots)
 * - flying (gravity-free 2D chase with sine bobbing; ranged flyers fire projectiles, melee flyers swoop)
 */
export function stepEnemyAI(input: EnemyAIInput): EnemyAIStepResult {
  const dtMs = Math.max(0, input.dtSec * 1000);
  const nextCooldown = Math.max(0, input.attackCooldownMs - dtMs);
  const nextHopTimer = Math.max(0, input.hopTimerMs - dtMs);
  let nextPatrolTimer = input.patrolTimerMs - dtMs;
  let patrolDir: 1 | -1 = input.patrolDir;
  const nextFlyPhase = input.flyPhase + input.dtSec * FLY_BOB_SPEED;

  const isFlying = input.enemy.behavior === 'flying';

  // Stunned: complete halt of movement & attacks
  if (input.isStunned) {
    return {
      aiState: 'idle',
      facing: input.facing,
      vx: isFlying ? 0 : input.vx * Math.max(0, 1 - input.dtSec * 10),
      vy: isFlying ? 0 : input.vy,
      attackCooldownMs: nextCooldown,
      hopTimerMs: nextHopTimer,
      patrolTimerMs: Math.max(0, nextPatrolTimer),
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack: false,
      wantsRangedAttack: false,
      aimDx: input.facing,
      aimDy: 0,
    };
  }

  // Active knockback impulse preserves ballistic momentum briefly
  if (input.knockbackMs > 0) {
    return {
      aiState: input.aiState,
      facing: input.facing,
      vx: input.vx,
      vy: input.vy,
      attackCooldownMs: nextCooldown,
      hopTimerMs: nextHopTimer,
      patrolTimerMs: Math.max(0, nextPatrolTimer),
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack: false,
      wantsRangedAttack: false,
      aimDx: input.facing,
      aimDy: 0,
    };
  }

  const dx = input.playerX - input.x;
  const dy = input.playerY - input.y;
  const distPx = Math.hypot(dx, dy);
  const distTiles = distPx / Math.max(1, input.tileSize);
  const dirToPlayer: 1 | -1 = dx >= 0 ? 1 : -1;

  // Determine agro vs leash-to-patrol transition
  const wasEngaged = input.aiState === 'chase' || input.aiState === 'attack';
  let engaged = false;
  if (input.playerAlive) {
    if (wasEngaged) {
      engaged = distTiles <= input.enemy.leashRangeTiles;
    } else {
      engaged = distTiles <= input.enemy.detectionRangeTiles;
    }
  }

  const speedScale = Math.max(0.15, input.moveSpeedMultiplier);
  const moveSpeed = input.enemy.moveSpeed * speedScale;
  const cooldownMult = Math.max(0.4, input.attackCooldownMultiplier ?? 1);
  const effectiveAttackCooldownMs = Math.max(
    250,
    Math.round(input.enemy.attackCooldownMs * cooldownMult)
  );
  const behavior: EnemyBehaviorType = input.enemy.behavior;
  const hasProjectile = Boolean(input.enemy.projectileKind);

  if (!engaged) {
    // Patrol mode
    if (nextPatrolTimer <= 0 || input.obstacleAhead || (!isFlying && input.cliffAhead)) {
      patrolDir = patrolDir === 1 ? -1 : 1;
      nextPatrolTimer = PATROL_TURN_INTERVAL_MS;
    }

    if (behavior === 'hopper') {
      let vx = input.grounded ? input.vx * Math.max(0, 1 - input.dtSec * 8) : input.vx;
      let vy = input.vy;
      let hopTimer = nextHopTimer;
      if (input.grounded && hopTimer <= 0) {
        vx = patrolDir * moveSpeed * 0.65;
        vy = input.enemy.jumpVelocity * 0.85;
        hopTimer = HOPPER_PATROL_INTERVAL_MS;
      }
      return {
        aiState: 'patrol',
        facing: patrolDir,
        vx,
        vy,
        attackCooldownMs: nextCooldown,
        hopTimerMs: hopTimer,
        patrolTimerMs: nextPatrolTimer,
        patrolDir,
        flyPhase: nextFlyPhase,
        wantsMeleeAttack: false,
        wantsRangedAttack: false,
        aimDx: patrolDir,
        aimDy: 0,
      };
    }

    if (behavior === 'flying') {
      return {
        aiState: 'patrol',
        facing: patrolDir,
        vx: patrolDir * moveSpeed * PATROL_SPEED_FACTOR,
        vy: Math.sin(nextFlyPhase) * FLY_BOB_AMPLITUDE_PX,
        attackCooldownMs: nextCooldown,
        hopTimerMs: nextHopTimer,
        patrolTimerMs: nextPatrolTimer,
        patrolDir,
        flyPhase: nextFlyPhase,
        wantsMeleeAttack: false,
        wantsRangedAttack: false,
        aimDx: patrolDir,
        aimDy: 0,
      };
    }

    // Ground patrol (melee & ranged)
    return {
      aiState: 'patrol',
      facing: patrolDir,
      vx: patrolDir * moveSpeed * PATROL_SPEED_FACTOR,
      vy: input.vy,
      attackCooldownMs: nextCooldown,
      hopTimerMs: nextHopTimer,
      patrolTimerMs: nextPatrolTimer,
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack: false,
      wantsRangedAttack: false,
      aimDx: patrolDir,
      aimDy: 0,
    };
  }

  // Engaged: Chase / Attack
  const facing: 1 | -1 = Math.abs(dx) > 2 ? dirToPlayer : input.facing;
  const normLen = distPx > 0.001 ? distPx : 1;
  const aimDx = dx / normLen;
  const aimDy = dy / normLen;

  if (behavior === 'hopper') {
    let vx = input.grounded ? input.vx * Math.max(0, 1 - input.dtSec * 7) : input.vx;
    let vy = input.vy;
    let hopTimer = nextHopTimer;
    if (input.grounded && hopTimer <= 0) {
      vx = facing * moveSpeed * 1.15;
      vy = input.enemy.jumpVelocity;
      hopTimer = HOPPER_CHASE_INTERVAL_MS;
    }
    const inAttackRange = distTiles <= input.enemy.attackRangeTiles;
    const wantsMeleeAttack = inAttackRange && nextCooldown <= 0;
    return {
      aiState: inAttackRange ? 'attack' : 'chase',
      facing,
      vx,
      vy,
      attackCooldownMs: wantsMeleeAttack ? effectiveAttackCooldownMs : nextCooldown,
      hopTimerMs: hopTimer,
      patrolTimerMs: Math.max(0, nextPatrolTimer),
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack,
      wantsRangedAttack: false,
      aimDx,
      aimDy,
    };
  }

  if (behavior === 'ranged') {
    const minBand = input.enemy.preferredMinRangeTiles ?? 5;
    const maxBand = input.enemy.preferredMaxRangeTiles ?? 9;
    let vx = 0;
    let vy = input.vy;

    if (distTiles < minBand) {
      // Back away to preserve ranged band
      vx = -facing * moveSpeed * 0.8;
    } else if (distTiles > maxBand) {
      // Close distance to firing band
      vx = facing * moveSpeed;
    } else {
      // Hold steady inside firing band
      vx = 0;
    }

    if (input.grounded && input.obstacleAhead && Math.abs(vx) > 5) {
      vy = input.enemy.jumpVelocity;
    }

    const inRange = distTiles <= input.enemy.attackRangeTiles;
    const wantsRangedAttack = hasProjectile && inRange && nextCooldown <= 0;
    const wantsMeleeAttack = !hasProjectile && distTiles <= 1.3 && nextCooldown <= 0;

    return {
      aiState: inRange ? 'attack' : 'chase',
      facing,
      vx,
      vy,
      attackCooldownMs:
        wantsRangedAttack || wantsMeleeAttack ? effectiveAttackCooldownMs : nextCooldown,
      hopTimerMs: nextHopTimer,
      patrolTimerMs: Math.max(0, nextPatrolTimer),
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack,
      wantsRangedAttack,
      aimDx,
      aimDy,
    };
  }

  if (behavior === 'flying') {
    const bobVy = Math.sin(nextFlyPhase) * FLY_BOB_AMPLITUDE_PX;
    let vx: number;
    let vy: number;
    let wantsRangedAttack = false;
    let wantsMeleeAttack = false;
    let inAttackState = false;

    if (hasProjectile) {
      const minBand = input.enemy.preferredMinRangeTiles ?? 5;
      const maxBand = input.enemy.preferredMaxRangeTiles ?? 9;
      // Hover slightly above player within preferred range band
      const desiredOffsetY = -input.tileSize * 2.2;
      const vertError = input.playerY + desiredOffsetY - input.y;

      if (distTiles < minBand) {
        vx = -aimDx * moveSpeed * 0.75;
      } else if (distTiles > maxBand) {
        vx = aimDx * moveSpeed;
      } else {
        vx = 0;
      }
      vy = Math.max(-moveSpeed, Math.min(moveSpeed, vertError * 2.4)) + bobVy * 0.5;

      inAttackState = distTiles <= input.enemy.attackRangeTiles;
      wantsRangedAttack = inAttackState && nextCooldown <= 0;
    } else {
      // Direct swooping melee flyer (Wind Fairy, Night Bat)
      vx = aimDx * moveSpeed;
      vy = aimDy * moveSpeed + bobVy * 0.4;
      inAttackState = distTiles <= input.enemy.attackRangeTiles;
      wantsMeleeAttack = inAttackState && nextCooldown <= 0;
    }

    return {
      aiState: inAttackState ? 'attack' : 'chase',
      facing,
      vx,
      vy,
      attackCooldownMs:
        wantsRangedAttack || wantsMeleeAttack ? effectiveAttackCooldownMs : nextCooldown,
      hopTimerMs: nextHopTimer,
      patrolTimerMs: Math.max(0, nextPatrolTimer),
      patrolDir,
      flyPhase: nextFlyPhase,
      wantsMeleeAttack,
      wantsRangedAttack,
      aimDx,
      aimDy,
    };
  }

  // Default: melee ground chaser
  let vx = Math.abs(dx) > 6 ? facing * moveSpeed : 0;
  let vy = input.vy;
  if (input.grounded && input.obstacleAhead && Math.abs(vx) > 4) {
    vy = input.enemy.jumpVelocity;
  }
  const inMeleeRange = distTiles <= input.enemy.attackRangeTiles;
  const wantsMeleeAttack = inMeleeRange && nextCooldown <= 0;
  if (inMeleeRange && Math.abs(dx) < input.tileSize * 0.85) {
    vx = 0;
  }

  return {
    aiState: inMeleeRange ? 'attack' : 'chase',
    facing,
    vx,
    vy,
    attackCooldownMs: wantsMeleeAttack ? effectiveAttackCooldownMs : nextCooldown,
    hopTimerMs: nextHopTimer,
    patrolTimerMs: Math.max(0, nextPatrolTimer),
    patrolDir,
    flyPhase: nextFlyPhase,
    wantsMeleeAttack,
    wantsRangedAttack: false,
    aimDx,
    aimDy,
  };
}
