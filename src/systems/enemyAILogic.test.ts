import assert from 'node:assert/strict';
import test from 'node:test';
import { getEnemyById } from '../data/EnemyRegistry';
import {
  hasJumpableObstacleAhead,
  stepEnemyAI,
  type EnemyAIInput,
  type SolidTileReader,
} from './enemyAILogic';

const TILE_SIZE = 16;

function makeBaseInput(enemyId: string, overrides: Partial<EnemyAIInput> = {}): EnemyAIInput {
  const enemy = getEnemyById(enemyId);
  assert.ok(enemy, `Enemy '${enemyId}' should exist in EnemyRegistry`);
  return {
    enemy,
    x: 100 * TILE_SIZE,
    y: 100 * TILE_SIZE,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
    aiState: 'patrol',
    attackCooldownMs: 0,
    hopTimerMs: 0,
    patrolTimerMs: 1200,
    patrolDir: 1,
    flyPhase: 0,
    playerX: 105 * TILE_SIZE,
    playerY: 100 * TILE_SIZE,
    playerAlive: true,
    dtSec: 0.016,
    tileSize: TILE_SIZE,
    isStunned: false,
    moveSpeedMultiplier: 1,
    knockbackMs: 0,
    obstacleAhead: false,
    cliffAhead: false,
    ...overrides,
  };
}

test('hopper enemy (forest_slime) leaps toward detected player and attacks when within melee range', () => {
  const chaseStep = stepEnemyAI(
    makeBaseInput('forest_slime', {
      playerX: 105 * TILE_SIZE,
      hopTimerMs: 0,
      grounded: true,
    })
  );

  assert.equal(chaseStep.aiState, 'chase');
  assert.equal(chaseStep.facing, 1);
  assert.ok(chaseStep.vx > 0, 'hopper should launch horizontally toward player');
  assert.ok(chaseStep.vy < 0, 'hopper should leap upward when hopTimer reaches 0');
  assert.ok(chaseStep.hopTimerMs > 0, 'hop timer should reset after leap');

  const attackStep = stepEnemyAI(
    makeBaseInput('forest_slime', {
      aiState: 'chase',
      playerX: 100 * TILE_SIZE + 14,
      attackCooldownMs: 0,
    })
  );

  assert.equal(attackStep.aiState, 'attack');
  assert.equal(attackStep.wantsMeleeAttack, true);
  assert.ok(attackStep.attackCooldownMs > 0);
});

test('melee enemy (wolf) chases, auto-jumps over 1-2 tile obstacles, and leashes back to patrol beyond leashRangeTiles', () => {
  const grid: SolidTileReader = {
    isSolidTile: (tx: number, ty: number) => {
      // Solid floor at ty === 101 and a 1-tile wall at (101, 100)
      if (ty === 101) {
        return true;
      }
      if (tx === 101 && ty === 100) {
        return true;
      }
      return false;
    },
  };

  const canJump = hasJumpableObstacleAhead(
    grid,
    100 * TILE_SIZE + 8,
    101 * TILE_SIZE,
    7,
    1,
    TILE_SIZE
  );
  assert.equal(canJump, true, 'should detect 1-tile obstacle ahead with headroom');

  const jumpChase = stepEnemyAI(
    makeBaseInput('wolf', {
      playerX: 106 * TILE_SIZE,
      obstacleAhead: true,
      grounded: true,
    })
  );
  assert.equal(jumpChase.aiState, 'chase');
  assert.ok(jumpChase.vx > 0);
  assert.ok(jumpChase.vy < 0, 'melee chaser should auto-jump when blocked by jumpable obstacle');

  // Beyond wolf leashRangeTiles (22 tiles) -> returns to patrol
  const leashed = stepEnemyAI(
    makeBaseInput('wolf', {
      aiState: 'chase',
      playerX: 130 * TILE_SIZE,
    })
  );
  assert.equal(leashed.aiState, 'patrol');
});

test('ranged enemy (water_elemental) retreats below preferredMinRangeTiles, holds steady inside 5-9 band, and fires projectile', () => {
  // Too close (2.5 tiles < 5) -> backs away
  const tooClose = stepEnemyAI(
    makeBaseInput('water_elemental', {
      playerX: 102.5 * TILE_SIZE,
      attackCooldownMs: 500,
    })
  );
  assert.equal(tooClose.facing, 1);
  assert.ok(tooClose.vx < 0, 'ranged enemy should back away when player is closer than min band');

  // Inside 5-9 tile band (7 tiles) with ready cooldown -> holds position and fires
  const idealBand = stepEnemyAI(
    makeBaseInput('water_elemental', {
      aiState: 'chase',
      playerX: 107 * TILE_SIZE,
      attackCooldownMs: 0,
    })
  );
  assert.equal(idealBand.aiState, 'attack');
  assert.equal(idealBand.vx, 0, 'ranged enemy should hold steady inside preferred range band');
  assert.equal(idealBand.wantsRangedAttack, true);
  assert.ok(idealBand.aimDx > 0.9);

  // Farther than max band (10.5 tiles) -> closes in
  const tooFar = stepEnemyAI(
    makeBaseInput('water_elemental', {
      aiState: 'chase',
      playerX: 110.5 * TILE_SIZE,
      attackCooldownMs: 500,
    })
  );
  assert.ok(tooFar.vx > 0, 'ranged enemy should move closer when player is beyond max band');
});

test('flying enemy (wind_fairy) moves in 2D without gravity and swoops toward player', () => {
  const swoop = stepEnemyAI(
    makeBaseInput('wind_fairy', {
      grounded: false,
      playerX: 104 * TILE_SIZE,
      playerY: 96 * TILE_SIZE,
      attackCooldownMs: 400,
    })
  );

  assert.equal(swoop.aiState, 'chase');
  assert.ok(swoop.vx > 0, 'flying enemy should move right toward player');
  assert.ok(swoop.vy < 0, 'flying enemy should climb upward toward player above');
});

test('stunned halts enemy movement and attacks; slow/wet multiplier scales movement speed', () => {
  const stunned = stepEnemyAI(
    makeBaseInput('goblin', {
      aiState: 'attack',
      playerX: 100 * TILE_SIZE + 12,
      attackCooldownMs: 0,
      isStunned: true,
      vx: 80,
    })
  );
  assert.equal(stunned.aiState, 'idle');
  assert.equal(stunned.wantsMeleeAttack, false);
  assert.equal(stunned.wantsRangedAttack, false);
  assert.ok(stunned.vx < 80, 'stunned enemy should decelerate');

  const normalSpeed = stepEnemyAI(
    makeBaseInput('goblin', {
      playerX: 106 * TILE_SIZE,
      moveSpeedMultiplier: 1,
    })
  );
  const slowedSpeed = stepEnemyAI(
    makeBaseInput('goblin', {
      playerX: 106 * TILE_SIZE,
      moveSpeedMultiplier: 0.6,
    })
  );
  assert.ok(slowedSpeed.vx > 0);
  assert.ok(
    Math.abs(slowedSpeed.vx - normalSpeed.vx * 0.6) < 0.01,
    'slow/wet multiplier should scale chase velocity linearly'
  );
});
