import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAnimFrame,
  DEFAULT_BOSS_IDLE_FRAME_MS,
  formatPlayerAnimTelemetry,
  getBossFrameKey,
  getEntityAnimFrame,
  PLAYER_ANIM_FRAME_COUNTS,
  PLAYER_ANIM_FRAME_DURATION_MS,
  resolveBossAnimFrame,
  resolvePlayerAnimState,
} from './animationLogic';

test('resolvePlayerAnimState follows strict priority order (hurt > attack > climb > swim > jump/fall > walk > idle)', () => {
  // Hurt overrides everything
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 120,
      isAttacking: true,
      isClimbing: true,
      isSwimming: true,
      onGround: false,
      vx: 100,
      vy: -120,
    }),
    'hurt'
  );

  // Attack overrides climb/swim/air/walk
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: true,
      isClimbing: true,
      isSwimming: true,
      onGround: false,
      vx: 80,
      vy: 60,
    }),
    'attack'
  );

  // Climb overrides swim/air/walk
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: true,
      isSwimming: true,
      onGround: false,
      vx: 0,
      vy: -40,
    }),
    'climb'
  );

  // Swim overrides jump/fall/walk
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: false,
      isSwimming: true,
      onGround: false,
      vx: 45,
      vy: 20,
    }),
    'swim'
  );

  // Airborne up -> jump, Airborne down -> fall
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: false,
      isSwimming: false,
      onGround: false,
      vx: 20,
      vy: -60,
    }),
    'jump'
  );
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: false,
      isSwimming: false,
      onGround: false,
      vx: 20,
      vy: 85,
    }),
    'fall'
  );

  // Grounded moving -> walk, Grounded still -> idle
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: false,
      isSwimming: false,
      onGround: true,
      vx: 50,
      vy: 0,
    }),
    'walk'
  );
  assert.equal(
    resolvePlayerAnimState({
      hurtTimerMs: 0,
      isAttacking: false,
      isClimbing: false,
      isSwimming: false,
      onGround: true,
      vx: 2,
      vy: 0,
    }),
    'idle'
  );
});

test('advanceAnimFrame loops deterministically across 4 walk frames and 2 idle frames without NaN', () => {
  const walkDur = PLAYER_ANIM_FRAME_DURATION_MS.walk;
  assert.equal(PLAYER_ANIM_FRAME_COUNTS.walk, 4);
  assert.equal(PLAYER_ANIM_FRAME_COUNTS.idle, 2);

  let state = { frame: 0, timerMs: 0 };
  const visited: number[] = [state.frame];
  for (let i = 0; i < 4; i += 1) {
    state = advanceAnimFrame(
      state.frame,
      state.timerMs,
      walkDur + 1,
      PLAYER_ANIM_FRAME_COUNTS.walk,
      walkDur
    );
    visited.push(state.frame);
  }
  assert.deepEqual(visited, [0, 1, 2, 3, 0]);

  // Single-frame state stays pinned at 0
  const single = advanceAnimFrame(0, 0, 500, 1, 100);
  assert.equal(single.frame, 0);
  assert.equal(single.timerMs, 0);

  // Handles invalid / negative delta safely
  const safe = advanceAnimFrame(1, 20, Number.NaN, 4, 120);
  assert.equal(safe.frame, 1);
});

test('getEntityAnimFrame alternates frames 0 and 1 cleanly across enemy, npc, and animal archetypes', () => {
  assert.equal(getEntityAnimFrame(0, true, 'hopper'), 0);
  assert.equal(getEntityAnimFrame(200, true, 'hopper'), 1);
  assert.equal(getEntityAnimFrame(400, true, 'hopper'), 0);

  assert.equal(getEntityAnimFrame(0, false, 'flying'), 0);
  assert.equal(getEntityAnimFrame(220, false, 'flying'), 1);

  assert.equal(getEntityAnimFrame(0, false, 'npc'), 0);
  assert.equal(getEntityAnimFrame(640, false, 'npc'), 1);

  assert.equal(getEntityAnimFrame(0, true, 'animal'), 0);
  assert.equal(getEntityAnimFrame(230, true, 'animal'), 1);
});

test('formatPlayerAnimTelemetry formats state and 1-indexed frame label', () => {
  assert.equal(formatPlayerAnimTelemetry('walk', 2), 'walk #3');
  assert.equal(formatPlayerAnimTelemetry('idle', 0), 'idle #1');
  assert.equal(formatPlayerAnimTelemetry('hurt', 0), 'hurt #1');
});

test('v1.8.1 resolveBossAnimFrame and getBossFrameKey drive 3-frame animation across idle, telegraph, and attack poses', () => {
  assert.equal(DEFAULT_BOSS_IDLE_FRAME_MS, 320);

  // Idle/movement toggles cleanly 0 <-> 1 every frameDurationMs
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: false, isAttacking: false, elapsedMs: 0 }),
    0
  );
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: false, isAttacking: false, elapsedMs: 320 }),
    1
  );
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: false, isAttacking: false, elapsedMs: 640 }),
    0
  );

  // Telegraph or attack overrides idle and selects frame 2
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: true, isAttacking: false, elapsedMs: 0 }),
    2
  );
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: false, isAttacking: true, elapsedMs: 320 }),
    2
  );
  assert.equal(
    resolveBossAnimFrame({ isTelegraphing: true, isAttacking: true, elapsedMs: 999 }),
    2
  );

  // Frame keys map cleanly to base / _f1 / _f2
  assert.equal(getBossFrameKey('boss_storm_titan', 0), 'boss_storm_titan');
  assert.equal(getBossFrameKey('boss_storm_titan', 1), 'boss_storm_titan_f1');
  assert.equal(getBossFrameKey('boss_storm_titan', 2), 'boss_storm_titan_f2');
});

