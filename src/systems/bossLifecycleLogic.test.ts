import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { buildBossPixelSpriteBundle } from '../assets/BossPixelSpriteFactory';
import { getAllBosses } from '../data/BossRegistry';
import {
  createBossArchetypeAiState,
  createSegmentChain,
  getBossFantasticProfile,
  resolveBossContactCollision,
  stepBossArchetypeAi,
  stepSegmentChain,
} from './bossKinematicsLogic';
import { evaluateBossPhase } from './bossLogic';
import { BossLifecycleRegistry } from './bossLifecycleLogic';

describe('v4.7.6 BossLifecycleRegistry — All 15/15 Bosses 60-Frame Simulation, Freeze Prevention & Ghost-Boss Eradication', () => {
  it('simulates spawn -> 60 frames (Phase 1 -> Phase 2 enrage -> contact hit) -> despawn with ZERO exceptions and ZERO NaN for ALL 15/15 bosses (including Bosses 9-15)', () => {
    const allBosses = getAllBosses();
    assert.equal(allBosses.length, 15, 'Must simulate all 15 existing bosses');

    for (const boss of allBosses) {
      const profile = getBossFantasticProfile(boss.id);
      const bundle = buildBossPixelSpriteBundle(boss.id);
      assert.equal(bundle.kind, 'rig');

      const registry = new BossLifecycleRegistry();
      const startX = 1200;
      const startY = 480;
      const surfaceY = 520;
      const aiState = createBossArchetypeAiState(profile, startX, startY);
      const segments = createSegmentChain(
        startX,
        startY,
        profile.segmentCount,
        profile.followDistancePx,
        profile.baseRadiusPx
      );
      const partKeys = Object.keys(bundle.normalParts);
      const spawnGen = registry.registerBossSpawn(boss.id, ['rig_container', ...partKeys], segments.length);

      let bx = startX;
      let by = startY;
      let playerX = startX - 180;
      let playerY = startY;
      let playerIframeMs = 0;

      for (let frame = 0; frame < 60; frame += 1) {
        const dtMs = 16.67;
        const hpRatio = frame < 30 ? 0.92 : 0.25;
        const currentHp = Math.round(boss.stats.maxHealth * hpRatio);
        playerX += Math.sin(frame * 0.15) * 4;
        playerY = surfaceY - 22;

        const phaseEval = evaluateBossPhase(boss, currentHp, frame < 30 ? 1 : 2);
        assert.ok(phaseEval.phaseNumber >= 1, `${boss.id}: phaseNumber must be >= 1`);

        const step = stepBossArchetypeAi({
          state: aiState,
          profile,
          x: bx,
          y: by,
          playerX,
          playerY,
          hpRatio,
          isGrounded: !profile.flies && !profile.burrows,
          surfaceY,
          dtMs,
          segments,
        });

        assert.equal(Number.isFinite(step.nextX), true, `${boss.id} frame ${frame}: nextX is NaN/Infinity`);
        assert.equal(Number.isFinite(step.nextY), true, `${boss.id} frame ${frame}: nextY is NaN/Infinity`);
        assert.equal(Number.isFinite(step.vx), true, `${boss.id} frame ${frame}: vx is NaN/Infinity`);
        assert.equal(Number.isFinite(step.vy), true, `${boss.id} frame ${frame}: vy is NaN/Infinity`);
        assert.equal(Number.isFinite(step.headingRad), true, `${boss.id} frame ${frame}: headingRad is NaN`);
        assert.equal(Number.isFinite(aiState.squashX), true, `${boss.id} frame ${frame}: squashX is NaN`);
        assert.equal(Number.isFinite(aiState.squashY), true, `${boss.id} frame ${frame}: squashY is NaN`);
        assert.equal(Number.isFinite(aiState.headingRad), true, `${boss.id} frame ${frame}: aiState.headingRad is NaN`);

        bx = step.nextX;
        by = step.nextY;

        stepSegmentChain(segments, bx, by, step.headingRad, profile.followDistancePx, dtMs);
        for (const seg of segments) {
          assert.equal(Number.isFinite(seg.x), true, `${boss.id} seg ${seg.index} x NaN`);
          assert.equal(Number.isFinite(seg.y), true, `${boss.id} seg ${seg.index} y NaN`);
          assert.equal(Number.isFinite(seg.angleRad), true, `${boss.id} seg ${seg.index} angleRad NaN`);
          assert.ok(seg.radiusPx > 0, `${boss.id} seg ${seg.index} radiusPx must be positive`);
        }

        // Verify contact damage check stays finite (reset i-frames on frame 45 direct overlap probe)
        const contact = resolveBossContactCollision({
          segments,
          playerX: frame === 45 ? bx : playerX,
          playerY: frame === 45 ? by : playerY,
          playerRadiusPx: 14,
          baseContactDamage: profile.contactDamageBase,
          phaseEnraged: aiState.phase2Triggered,
          playerIframeMs: frame === 45 ? 0 : playerIframeMs,
        });
        assert.equal(Number.isFinite(contact.damage), true, `${boss.id} contact damage NaN`);
        assert.equal(Number.isFinite(contact.knockbackX), true, `${boss.id} knockbackX NaN`);
        assert.equal(Number.isFinite(contact.knockbackY), true, `${boss.id} knockbackY NaN`);
        if (frame === 45) {
          assert.equal(contact.hit, true, `${boss.id}: direct overlap at frame 45 must trigger contact damage`);
          assert.ok(contact.damage > 0, `${boss.id}: contact damage must be > 0`);
        }
        playerIframeMs = Math.max(0, contact.nextPlayerIframeMs - dtMs);
        assert.equal(registry.canRenderFrame(boss.id, spawnGen), true);
      }

      assert.equal(aiState.phase2Triggered, true, `${boss.id}: must enter Phase 2 when hpRatio drops to 0.25`);

      // Despawn and assert strictly 0 live visuals and blocked re-entrancy
      registry.despawnAllBosses('pt_clear');
      assert.equal(registry.canRenderFrame(boss.id, spawnGen), false);
      assert.equal(registry.getSnapshot().activeBossId, null);
      assert.equal(registry.getSnapshot().ownedVisualCount, 0);
      assert.equal(registry.getSnapshot().ownedSegmentCount, 0);
    }
  });

  it('destroys all registered visual handles, segments, hazards, and boss projectiles to strictly 0 for ALL 15/15 bosses across player_dead, player_respawn, and pt_clear', () => {
    const allBosses = getAllBosses();
    assert.equal(allBosses.length, 15, 'Must verify all 15 existing bosses');

    for (const boss of allBosses) {
      const registry = new BossLifecycleRegistry();
      const segCount =
        boss.id === 'earth_guardian' || boss.id === 'lord_of_ancient_balance' ? 12 : 1;
      const gen = registry.registerBossSpawn(
        boss.id,
        ['rig_container', 'part_a', 'part_b'],
        segCount
      );
      assert.equal(gen, 1);

      registry.registerVisualObject('part_c');
      registry.syncRuntimeCounts({ segments: segCount, hazards: 4, projectiles: 6 });

      const before = registry.getSnapshot();
      assert.equal(before.activeBossId, boss.id);
      assert.equal(before.ownedVisualCount, 4);
      assert.equal(before.ownedSegmentCount, segCount);
      assert.equal(before.ownedHazardCount, 4);
      assert.equal(before.ownedProjectileCount, 6);
      assert.equal(registry.canRenderFrame(boss.id, gen), true);

      let rigDestroyed = false;
      let hazardsCleared = false;

      // Trigger player death despawn
      const report = registry.despawnAllBosses('player_dead', {
        destroyRigAndVisuals: () => {
          rigDestroyed = true;
        },
        clearHazards: () => {
          hazardsCleared = true;
        },
        clearBossProjectiles: () => 6,
      });

      assert.equal(rigDestroyed, true, `${boss.id}: rig container must be destroyed`);
      assert.equal(hazardsCleared, true, `${boss.id}: hazards must be cleared`);
      assert.equal(report.trigger, 'player_dead');
      assert.equal(report.clearedBossId, boss.id);
      assert.equal(report.destroyedVisuals, 4);
      assert.equal(report.clearedSegments, segCount);
      assert.equal(report.clearedHazards, 4);
      assert.equal(report.clearedProjectiles, 6);

      // Every count MUST be strictly 0 after despawn
      const after = registry.getSnapshot();
      assert.equal(after.activeBossId, null, `${boss.id}: activeBossId must be null`);
      assert.equal(after.ownedVisualCount, 0, `${boss.id}: ownedVisualCount must be 0`);
      assert.equal(after.ownedSegmentCount, 0, `${boss.id}: ownedSegmentCount must be 0`);
      assert.equal(after.ownedHazardCount, 0, `${boss.id}: ownedHazardCount must be 0`);
      assert.equal(after.ownedProjectileCount, 0, `${boss.id}: ownedProjectileCount must be 0`);
      assert.equal(after.lastDespawnTrigger, 'player_dead');

      // Secondary respawn & pt_clear cleanup are idempotent and leave everything at 0
      const respawnReport = registry.despawnAllBosses('player_respawn');
      assert.equal(respawnReport.clearedBossId, null);
      const ptClearReport = registry.despawnAllBosses('pt_clear');
      assert.equal(ptClearReport.clearedBossId, null);
      assert.equal(registry.getSnapshot().activeBossId, null);
      assert.equal(registry.getSnapshot().ownedVisualCount, 0);
    }
  });

  it('blocks mid-tick ghost-boss rendering via generation re-entrancy guard when player dies synchronously during boss update', () => {
    const registry = new BossLifecycleRegistry();
    const spawnGen = registry.registerBossSpawn('ancient_root_guardian', ['rig_container'], 1);
    assert.equal(registry.canRenderFrame('ancient_root_guardian', spawnGen), true);

    // Simulate synchronous onBossHitPlayer -> GameScene.handlePlayerDeath -> despawnAllBosses('player_dead')
    registry.despawnAllBosses('player_dead');

    // Immediately afterward in the same update() tick, render MUST be blocked!
    assert.equal(
      registry.canRenderFrame('ancient_root_guardian', spawnGen),
      false,
      'Re-entrancy guard must prevent despawned boss from rendering a frozen ghost frame'
    );

    // Even if a new boss is spawned later, the stale generation from the dead tick is still rejected
    const nextGen = registry.registerBossSpawn('fire_guardian', ['rig_container'], 1);
    assert.ok(nextGen > spawnGen);
    assert.equal(registry.canRenderFrame('ancient_root_guardian', spawnGen), false);
    assert.equal(registry.canRenderFrame('fire_guardian', spawnGen), false);
    assert.equal(registry.canRenderFrame('fire_guardian', nextGen), true);
  });

  it('static wiring audit: BossEntity, BossRigRenderer, and GameScene enforce leak-free despawnAllBosses, loop-freeze try/catch guards, unified container destruction, and pure BossVfxFactory pixel attacks', () => {
    const bossEntitySrc = readFileSync(resolve(process.cwd(), 'src/game/entities/BossEntity.ts'), 'utf8');
    const gameSceneSrc = readFileSync(resolve(process.cwd(), 'src/game/GameScene.ts'), 'utf8');
    const rigRendererSrc = readFileSync(resolve(process.cwd(), 'src/game/entities/BossRigRenderer.ts'), 'utf8');

    assert.equal(bossEntitySrc.includes('canRenderFrame(currentBossId, spawnGen)'), true);
    assert.equal(bossEntitySrc.includes('cleanupBossVisuals()'), true);
    assert.equal(bossEntitySrc.includes('ensureCleanedWhenInactive()'), true);
    assert.equal(bossEntitySrc.includes('this.hurtFlashMs = 70;'), true);
    assert.equal(
      bossEntitySrc.includes('[BossEntity] Safe spawn render guard caught error'),
      true,
      'BossEntity.spawn must guard initial render against crashing the Phaser loop'
    );
    assert.equal(
      bossEntitySrc.includes('[BossEntity] Safe frame render guard'),
      true,
      'BossEntity.update must guard per-frame render against crashing the Phaser loop'
    );

    // Ensure all 15 boss signature attacks in executeFantasticArchetypeEvent use BossVfxFactory (zero vector shockwave rings)
    const archStart = bossEntitySrc.indexOf('private executeFantasticArchetypeEvent(');
    assert.ok(archStart > 0, 'executeFantasticArchetypeEvent must exist');
    const archBlock = bossEntitySrc.slice(archStart, archStart + 26000);
    assert.equal(
      archBlock.includes('spawnShockwaveRing'),
      false,
      'All 15/15 boss signature attacks must use crisp 1:1 BossVfxFactory pixel effects, never vector spawnShockwaveRing'
    );

    assert.equal(gameSceneSrc.includes("this.despawnAllBosses('player_dead', 'player_dead')"), true);
    assert.equal(gameSceneSrc.includes("this.despawnAllBosses('player_respawn', 'player_dead')"), true);
    assert.equal(gameSceneSrc.includes("this.despawnAllBosses('pt_clear', 'world_reset')"), true);
    assert.equal(gameSceneSrc.includes('clearEnemyProjectiles()'), true);
    assert.equal(
      gameSceneSrc.includes('[GameScene] Boss update error recovered safely without freezing loop:'),
      true,
      'GameScene.update must isolate bossEntity.update errors so Phaser loop can never freeze'
    );

    assert.equal(rigRendererSrc.includes('destroyActiveRig()'), true);
    assert.equal(rigRendererSrc.includes('activeRigContainer.destroy(true)'), true);
    assert.equal(rigRendererSrc.includes('killTweensOf'), true);
    assert.equal(rigRendererSrc.includes('0xfff1cc'), true, 'Consistent 70ms warm highlight hit-flash tint must be active for all 15/15 rigs');
  });
});
