import assert from 'node:assert/strict';
import test from 'node:test';
import { clampFlyingBossToArena } from '../../systems/bossKinematicsLogic';
import {
  createFollowThroughChain,
  createFourPhaseAttackState,
  easeBackOut,
  easeCubicOut,
  easeExpoOut,
  easeSineInOut,
  getFourPhaseTotalDurationMs,
  solveRigHierarchy,
  stepFollowThroughChain,
  stepFourPhaseAttack,
  triggerFourPhaseAttack,
  type FourPhaseAttackConfig,
} from './articulatedRigLogic';
import { getMappedPixelBossIds, resolveBossPixelSpriteConfig } from './PixelSpriteManifest';

test('v5.0.0 easing curves satisfy Back.Out overshoot, Expo.Out snap, Cubic.Out settle, and Sine.InOut bounds', () => {
  assert.equal(easeBackOut(0), 0);
  assert.ok(Math.abs(easeBackOut(1) - 1) < 1e-6);
  // Back.Out overshoots above 1 before settling
  assert.ok(easeBackOut(0.55) > 1.0, `Expected Back.Out overshoot > 1, got ${easeBackOut(0.55)}`);

  assert.equal(easeExpoOut(0), 0);
  assert.equal(easeExpoOut(1), 1);
  // Expo.Out moves aggressively in first quarter
  assert.ok(easeExpoOut(0.25) > 0.8, `Expected Expo.Out(0.25) > 0.8, got ${easeExpoOut(0.25)}`);

  assert.equal(easeCubicOut(0), 0);
  assert.equal(easeCubicOut(1), 1);
  assert.ok(easeCubicOut(0.5) > 0.8);

  assert.equal(easeSineInOut(0), 0);
  assert.ok(Math.abs(easeSineInOut(0.5) - 0.5) < 1e-6);
  assert.ok(Math.abs(easeSineInOut(1) - 1) < 1e-6);
});

test('v5.0.0 4-phase articulated attack progresses through anticipation -> strike -> hitstop (40-55ms) -> recovery -> idle', () => {
  const config: FourPhaseAttackConfig = {
    anticipationMs: 90,
    strikeMs: 80,
    hitstopMs: 48,
    recoveryMs: 140,
    windupAngleRad: -1.35,
    strikeAngleRad: 1.5,
    recoilPx: 6,
    smearPeakAlpha: 0.95,
  };

  assert.equal(getFourPhaseTotalDurationMs(config), 358);

  const state = createFourPhaseAttackState();
  const idleBefore = stepFourPhaseAttack(state, config, 16);
  assert.equal(idleBefore.stage, 'idle');
  assert.equal(idleBefore.smearArcAlpha, 0);

  triggerFourPhaseAttack(state);

  // Stage 1: Anticipation (pulled back, glowing telegraph, no smear yet)
  const s1 = stepFourPhaseAttack(state, config, 50);
  assert.equal(s1.stage, 'anticipation');
  assert.ok(s1.limbAngleRad < 0, `Expected windup angle < 0, got ${s1.limbAngleRad}`);
  assert.ok(s1.telegraphGlowAlpha > 0);
  assert.equal(s1.smearArcAlpha, 0);

  // Stage 2: Strike (explosive swing through, crescent smear visible, justEnteredStrike once)
  const s2a = stepFourPhaseAttack(state, config, 70); // elapsed = 120ms (30ms into strike)
  assert.equal(s2a.stage, 'strike');
  assert.equal(s2a.justEnteredStrike, true);
  assert.ok(s2a.smearArcAlpha > 0.2, `Expected luminous smear arc during strike, got ${s2a.smearArcAlpha}`);

  const s2b = stepFourPhaseAttack(state, config, 25); // elapsed = 145ms
  assert.equal(s2b.stage, 'strike');
  assert.equal(s2b.justEnteredStrike, false);
  assert.ok(s2b.limbAngleRad > s2a.limbAngleRad);

  // Stage 3: Hit-Stop (48ms impact accent, recoil kicks back)
  const s3 = stepFourPhaseAttack(state, config, 40); // elapsed = 185ms (15ms into hitstop)
  assert.equal(s3.stage, 'hitstop');
  assert.equal(s3.hitstopActive, true);
  assert.equal(s3.justEnteredHitstop, true);
  assert.ok(s3.recoilOffsetX < 0);

  // Stage 4: Recovery (smooth settle back toward 0)
  const s4a = stepFourPhaseAttack(state, config, 70); // elapsed = 255ms
  assert.equal(s4a.stage, 'recovery');
  assert.equal(s4a.hitstopActive, false);
  const s4b = stepFourPhaseAttack(state, config, 60); // elapsed = 315ms
  assert.equal(s4b.stage, 'recovery');
  assert.ok(Math.abs(s4b.limbAngleRad) < Math.abs(s4a.limbAngleRad));

  // Complete -> Idle
  const done = stepFourPhaseAttack(state, config, 80); // elapsed = 395ms >= 358ms
  assert.equal(done.stage, 'idle');
  assert.equal(state.active, false);
});

test('v5.0.0 secondary follow-through cape chain billows backward during sprint and settles gently when standing still', () => {
  const segments = createFollowThroughChain(3, 0.08);
  assert.equal(segments.length, 3);

  // Simulate 0.6s of fast rightward running
  for (let step = 0; step < 36; step += 1) {
    stepFollowThroughChain({
      segments,
      vx: 210,
      vy: 0,
      facingDir: 1,
      dtSec: 1 / 60,
      timeSec: step / 60,
    });
  }
  const runningAngle0 = segments[0].angleRad;
  assert.ok(runningAngle0 > 0.45, `Expected cape to billow backward when running, got ${runningAngle0}`);
  for (const seg of segments) {
    assert.ok(Number.isFinite(seg.angleRad) && Number.isFinite(seg.angularVel));
  }

  // Stop running and let settle for 1.2s with zero wind
  for (let step = 0; step < 72; step += 1) {
    stepFollowThroughChain({
      segments,
      vx: 0,
      vy: 0,
      facingDir: 1,
      dtSec: 1 / 60,
      timeSec: 0.6 + step / 60,
      windStrength: 0,
    });
  }
  assert.ok(
    segments[0].angleRad < runningAngle0 * 0.5,
    `Expected cape to settle when idle, got ${segments[0].angleRad} vs running ${runningAngle0}`
  );
});

test('v5.0.0 solveRigHierarchy transforms nested parent-child joint coordinates and rotations accurately', () => {
  const solved = solveRigHierarchy([
    { id: 'root', parentId: null, localX: 100, localY: 200, localRotationRad: Math.PI / 2 },
    { id: 'shoulder', parentId: 'root', localX: 10, localY: 0, localRotationRad: 0 },
    { id: 'hand', parentId: 'shoulder', localX: 20, localY: 0, localRotationRad: -Math.PI / 2 },
  ]);

  const shoulder = solved.get('shoulder')!;
  assert.ok(Math.abs(shoulder.worldX - 100) < 1e-6);
  assert.ok(Math.abs(shoulder.worldY - 210) < 1e-6);
  assert.ok(Math.abs(shoulder.worldRotationRad - Math.PI / 2) < 1e-6);

  const hand = solved.get('hand')!;
  assert.ok(Math.abs(hand.worldX - 100) < 1e-6);
  assert.ok(Math.abs(hand.worldY - 230) < 1e-6);
  assert.ok(Math.abs(hand.worldRotationRad - 0) < 1e-6);
});

test('v5.1.0 Pixel-art showcase boss mapping covers 7 bosses and preserves flying arena & ground clearance invariants', () => {
  assert.equal(getMappedPixelBossIds().length, 7);
  assert.equal(resolveBossPixelSpriteConfig('echo_fire_guardian')?.family, 'king');
  assert.equal(resolveBossPixelSpriteConfig('water_guardian')?.showGoldCrown, true);
  assert.equal(resolveBossPixelSpriteConfig('air_guardian'), null);
  assert.equal(resolveBossPixelSpriteConfig(null), null);

  // Storm Griffin flying arena clamp still prevents underground clipping & off-screen drift
  const clamped = clampFlyingBossToArena({
    x: 1950,
    y: 920,
    vx: 140,
    vy: 85,
    playerX: 1000,
    playerY: 600,
    surfaceY: 640,
  });
  assert.ok(clamped.y <= 640 - 56, `Storm Griffin must remain >= 56px above ground surface, got y=${clamped.y}`);
  assert.ok(Math.abs(clamped.x - 1000) <= 300, `Storm Griffin must remain within ±300px X arena, got dx=${clamped.x - 1000}`);
});
