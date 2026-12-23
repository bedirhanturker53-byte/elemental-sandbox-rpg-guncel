import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAllEnemies, getEnemyById } from '../data/EnemyRegistry';
import {
  ALL_ENEMY_BEHAVIOR_ARCHETYPES,
  BLINK_FLANKER_COOLDOWN_SEC,
  BLINK_FLANKER_MAX_OFFSET_PX,
  BLINK_FLANKER_MIN_OFFSET_PX,
  BLINK_FLANKER_TELEGRAPH_SEC,
  CEILING_AMBUSH_FLASH_DURATION_SEC,
  CEILING_AMBUSH_TRIGGER_RANGE_PX,
  createInitialBlinkFlankerState,
  createInitialCeilingAmbushState,
  createInitialSniperState,
  FRONT_SHIELD_BACKSTAB_MULTIPLIER,
  FRONT_SHIELD_DAMAGE_MULTIPLIER,
  getBehaviorArchetypeLabel,
  resolveBlinkBehindTarget,
  resolveFrontShieldMitigation,
  resolveSplitterBurstDeath,
  SNIPER_AIM_DURATION_SEC,
  SNIPER_COOLDOWN_SEC,
  SPLITTER_EXPLODE_FUSE_SEC,
  SPLITTER_EXPLODE_RADIUS_PX,
  stepBlinkFlanker,
  stepCeilingAmbush,
  stepSniperTelegraph,
} from './enemyBehaviorLogic';

const V450_NEW_ENEMY_IDS = [
  'briar_shieldbearer',
  'canopy_stalker',
  'granite_bulwark',
  'crystal_lancer',
  'coral_crab_guard',
  'abyssal_jelly',
  'frost_sniper',
  'icicle_ambusher',
  'magma_splitter',
  'ash_assassin',
  'void_prism_sniper',
  'rift_flanker',
  'phalanx_shield_guard',
  'abyss_ether_bomber',
] as const;

describe('v4.5.0 Enemy Behavior Archetypes (5 Combat AI Patterns)', () => {
  it('1. front_shielded blocks frontal physical hits (-68%), rewards backstabs (+15%), and yields to piercing/AoE/magic', () => {
    const blocked = resolveFrontShieldMitigation({
      enemyX: 200,
      enemyFacing: 1,
      attackerX: 260,
      damageType: 'physical',
      isPiercing: false,
      isAoe: false,
    });
    assert.equal(blocked.multiplier, FRONT_SHIELD_DAMAGE_MULTIPLIER);
    assert.equal(blocked.blockedByShield, true);
    assert.equal(blocked.backstab, false);
    assert.equal(blocked.floatingLabel, '🛡 KALKAN');

    const backstab = resolveFrontShieldMitigation({
      enemyX: 200,
      enemyFacing: 1,
      attackerX: 140,
      damageType: 'physical',
      isPiercing: false,
      isAoe: false,
    });
    assert.equal(backstab.multiplier, FRONT_SHIELD_BACKSTAB_MULTIPLIER);
    assert.equal(backstab.blockedByShield, false);
    assert.equal(backstab.backstab, true);
    assert.equal(backstab.floatingLabel, null);

    const pierced = resolveFrontShieldMitigation({
      enemyX: 200,
      enemyFacing: 1,
      attackerX: 260,
      damageType: 'physical',
      isPiercing: true,
      isAoe: false,
    });
    assert.equal(pierced.multiplier, 1);
    assert.equal(pierced.blockedByShield, false);

    const aoe = resolveFrontShieldMitigation({
      enemyX: 200,
      enemyFacing: 1,
      attackerX: 260,
      damageType: 'physical',
      isPiercing: false,
      isAoe: true,
    });
    assert.equal(aoe.multiplier, 1);
    assert.equal(aoe.blockedByShield, false);

    const elemental = resolveFrontShieldMitigation({
      enemyX: 200,
      enemyFacing: 1,
      attackerX: 260,
      damageType: 'fire',
      isPiercing: false,
      isAoe: false,
    });
    assert.equal(elemental.multiplier, 1);
    assert.equal(elemental.blockedByShield, false);
  });

  it('2. sniper_telegraph maintains range band, telegraphs for 0.65s, locks line after 72%, and fires fast bolt', () => {
    let state = createInitialSniperState();

    // Too close (< 180px): backs away while cooling down
    const retreat = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 300,
      playerY: 100,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: 0.2,
    });
    assert.ok(retreat.vx < 0, 'Sniper should retreat when player is closer than 180px');
    assert.equal(retreat.isAiming, false);
    state = retreat.nextState;

    // Too far (> 340px): advances toward player
    const advance = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 700,
      playerY: 100,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: 0.2,
    });
    assert.ok(advance.vx > 0, 'Sniper should advance when player is beyond 340px');
    state = advance.nextState;

    // Cooldown expires inside range band -> starts laser telegraph
    const startAim = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 460,
      playerY: 120,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: 0.3,
    });
    assert.equal(startAim.isAiming, true);
    assert.equal(startAim.nextState.phase, 'aiming');
    assert.equal(startAim.wantsFire, false);
    state = startAim.nextState;

    // Mid-aim (< 72%): tracks player movement
    const trackStep = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 460,
      playerY: 150,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: 0.3,
    });
    assert.equal(trackStep.isAiming, true);
    assert.equal(trackStep.nextState.lockedTargetY, 150);
    state = trackStep.nextState;

    // Past 72% lock threshold: freezes lockedTarget even if player dodges
    const lockStep = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 460,
      playerY: 220,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: 0.25,
    });
    assert.equal(lockStep.isAiming, true);
    assert.equal(lockStep.nextState.lockedTargetY, 150, 'Sniper must lock aim line after 72% for fair dodging');
    state = lockStep.nextState;

    // Final aim tick -> fires fast projectile and resets cooldown to 2.6s
    const fireStep = stepSniperTelegraph({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 460,
      playerY: 260,
      playerAlive: true,
      moveSpeed: 80,
      dtSec: SNIPER_AIM_DURATION_SEC,
    });
    assert.equal(fireStep.wantsFire, true);
    assert.ok(fireStep.projectileSpeedPx >= 440);
    assert.equal(fireStep.nextState.phase, 'positioning');
    assert.equal(fireStep.nextState.cooldownSec, SNIPER_COOLDOWN_SEC);
  });

  it('3. ceiling_ambush perches motionless beyond 190px, flashes 0.22s warning inside range, lunges, then engages', () => {
    let state = createInitialCeilingAmbushState();

    const far = stepCeilingAmbush({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 200,
      playerY: 100 + CEILING_AMBUSH_TRIGGER_RANGE_PX + 40,
      playerAlive: true,
      dtSec: 0.1,
    });
    assert.equal(far.nextState.phase, 'perched');
    assert.equal(far.stayMotionless, true);
    assert.equal(far.showWarningFlash, false);
    state = far.nextState;

    const triggered = stepCeilingAmbush({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 240,
      playerY: 220,
      playerAlive: true,
      dtSec: 0.05,
    });
    assert.equal(triggered.nextState.phase, 'warning');
    assert.equal(triggered.stayMotionless, true);
    assert.equal(triggered.showWarningFlash, true);
    state = triggered.nextState;

    const lunge = stepCeilingAmbush({
      state,
      enemyX: 200,
      enemyY: 100,
      playerX: 240,
      playerY: 220,
      playerAlive: true,
      dtSec: CEILING_AMBUSH_FLASH_DURATION_SEC + 0.01,
    });
    assert.equal(lunge.nextState.phase, 'lunging');
    assert.equal(lunge.triggerLungeImpulse, true);
    assert.ok(Math.hypot(lunge.lungeVx, lunge.lungeVy) > 150);
    state = lunge.nextState;

    const engaged = stepCeilingAmbush({
      state,
      enemyX: 230,
      enemyY: 190,
      playerX: 240,
      playerY: 220,
      playerAlive: true,
      dtSec: 0.5,
    });
    assert.equal(engaged.nextState.phase, 'engaged');
    assert.equal(engaged.useNormalChase, true);
  });

  it('4. splitter_burst enforces 0.55s/64px explode fuse, strict <= 24 pool safety guard, and zero infinite splitling chains', () => {
    const explodeRes = resolveSplitterBurstDeath({
      mode: 'explode',
      activeEnemyCount: 5,
    });
    assert.equal(explodeRes.shouldDelayExplosion, true);
    assert.equal(explodeRes.fuseDurationSec, SPLITTER_EXPLODE_FUSE_SEC);
    assert.equal(explodeRes.explodeRadiusPx, SPLITTER_EXPLODE_RADIUS_PX);
    assert.equal(explodeRes.spawnSplitlingsCount, 0);

    const safeSplit = resolveSplitterBurstDeath({
      mode: 'split',
      activeEnemyCount: 10,
      isSplitling: false,
    });
    assert.equal(safeSplit.shouldDelayExplosion, false);
    assert.equal(safeSplit.spawnSplitlingsCount, 2);

    const nearCapBlocked = resolveSplitterBurstDeath({
      mode: 'split',
      activeEnemyCount: 22,
      isSplitling: false,
    });
    assert.equal(nearCapBlocked.spawnSplitlingsCount, 0, 'Must never split when activeEnemyCount >= 22 (pool cap 24)');

    const splitlingCannotResplit = resolveSplitterBurstDeath({
      mode: 'split',
      activeEnemyCount: 4,
      isSplitling: true,
    });
    assert.equal(splitlingCannotResplit.spawnSplitlingsCount, 0, 'Splitlings must never re-split');
  });

  it('5. blink_flanker telegraphs 0.35s, teleports 70-95px behind playerFacing, and triggers fast strike + 3.2s cooldown', () => {
    const behindRight = resolveBlinkBehindTarget({
      playerX: 400,
      playerY: 200,
      playerFacing: 1,
      offsetPx: 84,
    });
    assert.equal(behindRight.x, 316);
    assert.equal(behindRight.newFacing, 1);

    const behindLeft = resolveBlinkBehindTarget({
      playerX: 400,
      playerY: 200,
      playerFacing: -1,
      offsetPx: 140, // clamped to max 95
    });
    assert.equal(behindLeft.x, 400 + BLINK_FLANKER_MAX_OFFSET_PX);
    assert.equal(behindLeft.newFacing, -1);

    const clampedMin = resolveBlinkBehindTarget({
      playerX: 400,
      playerY: 200,
      playerFacing: 1,
      offsetPx: 20, // clamped to min 70
    });
    assert.equal(clampedMin.x, 400 - BLINK_FLANKER_MIN_OFFSET_PX);

    let state = createInitialBlinkFlankerState();
    const enterTelegraph = stepBlinkFlanker({
      state,
      enemyX: 520,
      enemyY: 200,
      playerX: 400,
      playerY: 200,
      playerFacing: 1,
      playerAlive: true,
      dtSec: 1.5,
    });
    assert.equal(enterTelegraph.nextState.phase, 'telegraph');
    assert.equal(enterTelegraph.showTelegraphFlash, true);
    assert.equal(enterTelegraph.freezeMovement, true);
    state = enterTelegraph.nextState;

    const execute = stepBlinkFlanker({
      state,
      enemyX: 520,
      enemyY: 200,
      playerX: 400,
      playerY: 200,
      playerFacing: 1,
      playerAlive: true,
      dtSec: BLINK_FLANKER_TELEGRAPH_SEC + 0.01,
    });
    assert.equal(execute.executeBlink, true);
    assert.equal(execute.wantsFastStrike, true);
    assert.ok(
      execute.blinkToX <= 400 - BLINK_FLANKER_MIN_OFFSET_PX &&
        execute.blinkToX >= 400 - BLINK_FLANKER_MAX_OFFSET_PX
    );
    assert.equal(execute.nextState.cooldownSec, BLINK_FLANKER_COOLDOWN_SEC);
  });

  it('registers all 14 new v4.5.0 enemies in EnemyRegistry covering all 5 AI behavior archetypes', () => {
    const all = getAllEnemies();
    assert.equal(all.length, 65, 'EnemyRegistry must contain exactly 65 enemies in v4.5.0');

    const covered = new Set<string>();
    for (const enemyId of V450_NEW_ENEMY_IDS) {
      const def = getEnemyById(enemyId);
      assert.ok(def, `Missing v4.5.0 enemy: ${enemyId}`);
      assert.ok(def.behaviorArchetype, `v4.5.0 enemy ${enemyId} must declare behaviorArchetype`);
      covered.add(def.behaviorArchetype);
      assert.ok(getBehaviorArchetypeLabel(def.behaviorArchetype).length > 0);
    }

    for (const archetype of ALL_ENEMY_BEHAVIOR_ARCHETYPES) {
      assert.equal(covered.has(archetype), true, `Archetype ${archetype} must be used by v4.5.0 enemies`);
    }
  });
});
