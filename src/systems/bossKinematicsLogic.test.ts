import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAllBosses } from '../data/BossRegistry';
import {
  BOSS_PLAYER_CONTACT_IFRAME_MS,
  BOSS_SEGMENT_CONTACT_MULT,
  FANTASTIC_BOSS_ARCHETYPES,
  FEATURED_FANTASTIC_BOSSES,
  FLYING_BOSS_MAX_HORIZONTAL_DIST_PX,
  FLYING_BOSS_MAX_VERTICAL_DIST_PX,
  FLYING_BOSS_MIN_GROUND_CLEARANCE_PX,
  clampFlyingBossToArena,
  computeBossContactDamage,
  computeSegmentTaperScale,
  createBossArchetypeAiState,
  createSegmentChain,
  findHitSegmentInCircle,
  findHitSegmentInMeleeArc,
  findHitSegmentsInCircle,
  flashSegment,
  formatBossPhaseRoman,
  getBossFantasticProfile,
  resolveBossContactCollision,
  stepBossArchetypeAi,
  stepSegmentChain,
  type BossArchetypeActionEvent,
} from './bossKinematicsLogic';

describe('v4.7.4 Fantastic Bosses — All 15 Unique Profiles, Contact Damage, Segment Kinematics & 15 AI State Machines', () => {
  it('maps all 15 existing bosses to 15 unique archetypes without breaking boss IDs', () => {
    const allBosses = getAllBosses();
    assert.equal(allBosses.length, 15);
    assert.equal(FANTASTIC_BOSS_ARCHETYPES.length, 15);

    const seenArchetypes = new Set<string>();
    const seenTemplates = new Set<string>();
    const seenSignatures = new Set<string>();

    for (const boss of allBosses) {
      const profile = getBossFantasticProfile(boss.id);
      assert.equal(profile.bossId, boss.id);
      assert.ok(FANTASTIC_BOSS_ARCHETYPES.includes(profile.archetype));
      assert.ok(profile.fantasticName.length > 0);
      assert.ok(profile.fantasticTitle.length > 0);
      seenArchetypes.add(profile.archetype);
      seenTemplates.add(profile.visualTemplateId);
      seenSignatures.add(profile.signatureAttackId);
    }

    assert.equal(seenArchetypes.size, 15);
    assert.equal(seenTemplates.size, 15);
    assert.equal(seenSignatures.size, 15);
    assert.equal(FEATURED_FANTASTIC_BOSSES.length, 15);
    const featuredArchetypes = new Set(FEATURED_FANTASTIC_BOSSES.map((e) => e.archetype));
    assert.equal(featuredArchetypes.size, 15);
    for (const entry of FEATURED_FANTASTIC_BOSSES) {
      assert.ok(
        allBosses.some((b) => b.id === entry.bossId),
        `Featured boss ${entry.bossId} must exist in BossRegistry`
      );
    }
  });

  it('formats Roman phase badges cleanly (FAZ I, FAZ II, FAZ III)', () => {
    assert.equal(formatBossPhaseRoman(1), 'FAZ I');
    assert.equal(formatBossPhaseRoman(2), 'FAZ II');
    assert.equal(formatBossPhaseRoman(3), 'FAZ III');
    assert.equal(formatBossPhaseRoman(4), 'FAZ IV');
  });

  it('enforces Terraria contact damage multipliers (head 1.35x, body 1.0x, tail 0.8x), directional knockback, and 650ms i-frame protection', () => {
    assert.ok(BOSS_PLAYER_CONTACT_IFRAME_MS >= 550 && BOSS_PLAYER_CONTACT_IFRAME_MS <= 750);
    assert.equal(BOSS_SEGMENT_CONTACT_MULT.head, 1.35);
    assert.equal(BOSS_SEGMENT_CONTACT_MULT.body, 1.0);
    assert.equal(BOSS_SEGMENT_CONTACT_MULT.tail, 0.8);

    const base = 100;
    assert.equal(computeBossContactDamage(base, 'head', false), 135);
    assert.equal(computeBossContactDamage(base, 'body', false), 100);
    assert.equal(computeBossContactDamage(base, 'tail', false), 80);

    const segments = createSegmentChain(300, 200, 14, 16, 18);
    assert.equal(segments[0].role, 'head');
    assert.equal(segments[5].role, 'body');
    assert.equal(segments[13].role, 'tail');

    const headHit = resolveBossContactCollision({
      segments,
      playerX: segments[0].x + 10,
      playerY: segments[0].y,
      playerRadiusPx: 11,
      baseContactDamage: 40,
      phaseEnraged: false,
      playerIframeMs: 0,
    });
    assert.equal(headHit.hit, true);
    assert.equal(headHit.segmentRole, 'head');
    assert.equal(headHit.damage, Math.round(40 * 1.35));
    assert.ok(headHit.knockbackX > 0);
    assert.ok(headHit.knockbackY < 0);
    assert.equal(headHit.nextPlayerIframeMs, BOSS_PLAYER_CONTACT_IFRAME_MS);

    const tail = segments[13];
    const tailHit = resolveBossContactCollision({
      segments,
      playerX: tail.x - 16,
      playerY: tail.y,
      playerRadiusPx: 11,
      baseContactDamage: 40,
      phaseEnraged: false,
      playerIframeMs: 0,
    });
    assert.equal(tailHit.hit, true);
    assert.equal(tailHit.segmentRole, 'tail');
    assert.equal(tailHit.damage, Math.round(40 * 0.8));
    assert.ok(tailHit.knockbackX < 0);

    const blockedByIframes = resolveBossContactCollision({
      segments,
      playerX: segments[0].x,
      playerY: segments[0].y,
      playerRadiusPx: 11,
      baseContactDamage: 40,
      phaseEnraged: true,
      playerIframeMs: 400,
    });
    assert.equal(blockedByIframes.hit, false);
    assert.equal(blockedByIframes.damage, 0);
  });

  it('maintains exact followDistance and segment rotation along curved movement and supports hitting any segment', () => {
    const wormProfile = getBossFantasticProfile('earth_guardian');
    const dragonProfile = getBossFantasticProfile('lord_of_ancient_balance');
    assert.equal(wormProfile.isSegmented, true);
    assert.ok(wormProfile.segmentCount >= 12 && wormProfile.segmentCount <= 16);
    assert.equal(dragonProfile.isSegmented, true);
    assert.ok(dragonProfile.segmentCount >= 10 && dragonProfile.segmentCount <= 14);

    const spacing = wormProfile.followDistancePx;
    const chain = createSegmentChain(400, 300, wormProfile.segmentCount, spacing, wormProfile.baseRadiusPx);

    for (let step = 1; step <= 60; step += 1) {
      const t = step * 0.08;
      const hx = 400 + step * 5;
      const hy = 300 + Math.sin(t) * 60;
      const angle = Math.atan2(Math.cos(t) * 4.8, 5);
      stepSegmentChain(chain, hx, hy, angle, spacing, 16);
    }

    for (let i = 1; i < chain.length; i += 1) {
      const prev = chain[i - 1];
      const curr = chain[i];
      const dist = Math.hypot(prev.x - curr.x, prev.y - curr.y);
      assert.ok(Math.abs(dist - spacing) < 0.01, `Segment ${i} distance ${dist} != ${spacing}`);
      const expectedAngle = Math.atan2(prev.y - curr.y, prev.x - curr.x);
      assert.ok(Math.abs(curr.angleRad - expectedAngle) < 0.01);
    }

    const mid = chain[7];
    assert.equal(findHitSegmentInCircle(chain, mid.x + 2, mid.y - 2, 12), 7);
    assert.ok(findHitSegmentInMeleeArc(chain, mid.x - 36, mid.y, 0, 56, 0.7) >= 0);
    assert.ok(findHitSegmentsInCircle(chain, mid.x, mid.y, 40).length >= 2);

    flashSegment(chain, 7, 160);
    assert.equal(chain[7].flashMs, 160);
    stepSegmentChain(chain, chain[0].x, chain[0].y, chain[0].angleRad, spacing, 100);
    assert.equal(chain[7].flashMs, 60);
  });

  it('runs Giant Slime AI state machine (water_guardian: hops, slam shockwave, slime spawns, Phase 2)', () => {
    const profile = getBossFantasticProfile('water_guardian');
    const state = createBossArchetypeAiState(profile, 300, 260);
    const segments = createSegmentChain(300, 260, 1, 0, profile.baseRadiusPx);
    let x = 300;
    let y = 260;
    const events: BossArchetypeActionEvent[] = [];
    let sawTelegraph = false;

    for (let i = 0; i < 320; i += 1) {
      const isGrounded = y >= 260;
      if (isGrounded) y = 260;
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 520,
        playerY: 260,
        hpRatio: 0.4,
        isGrounded,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = Math.min(260, res.nextY);
      if (state.telegraph) sawTelegraph = true;
      events.push(...res.events);
    }

    assert.equal(sawTelegraph, true);
    assert.ok(events.some((e) => e.type === 'slam_shockwave'));
    assert.ok(events.some((e) => e.type === 'spawn_slimes'));
    assert.equal(state.phase2Triggered, true);
  });

  it('runs Ancient Treant AI state machine (ancient_root_guardian: root spikes, acorn bombs, toxic spore zones)', () => {
    const profile = getBossFantasticProfile('ancient_root_guardian');
    const state = createBossArchetypeAiState(profile, 300, 260);
    const segments = createSegmentChain(300, 260, 1, 0, profile.baseRadiusPx);
    let x = 300;
    let y = 260;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 360; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 460,
        playerY: 260,
        hpRatio: 0.42,
        isGrounded: true,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = 260;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'root_spikes'));
    assert.ok(events.some((e) => e.type === 'acorn_bombs'));
    assert.ok(events.some((e) => e.type === 'toxic_spore_zone'));
  });

  it('runs Underground Worm AI (earth_guardian: noclip burrowing, breach debris, body-segment projectiles)', () => {
    const profile = getBossFantasticProfile('earth_guardian');
    assert.equal(profile.ignoreSolidCollision, true);
    assert.equal(profile.burrows, true);

    const state = createBossArchetypeAiState(profile, 320, 380);
    const segments = createSegmentChain(320, 380, profile.segmentCount, profile.followDistancePx, profile.baseRadiusPx);
    let x = 320;
    let y = 380;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 320; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 450,
        playerY: 240,
        hpRatio: 0.45,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      stepSegmentChain(segments, x, y, res.headingRad, profile.followDistancePx, 32);
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'breach_debris'));
    assert.ok(events.some((e) => e.type === 'segment_projectiles'));
  });

  it('runs Phoenix AI (fire_guardian: flame feather fan, swoop dive, <= 35% HP rebirth burst)', () => {
    const profile = getBossFantasticProfile('fire_guardian');
    assert.equal(profile.flies, true);
    assert.equal(profile.rebirthThresholdRatio, 0.35);

    const state = createBossArchetypeAiState(profile, 300, 140);
    const segments = createSegmentChain(300, 140, 1, 0, profile.baseRadiusPx);
    let x = 300;
    let y = 140;
    const events: BossArchetypeActionEvent[] = [];
    let sawSwoop = false;

    for (let i = 0; i < 300; i += 1) {
      const hpRatio = i > 180 ? 0.3 : 0.8;
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 460,
        playerY: 260,
        hpRatio,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      if (state.swoopActive) sawSwoop = true;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'feather_fan'));
    assert.equal(sawSwoop, true);
    assert.equal(events.filter((e) => e.type === 'phoenix_rebirth_burst').length, 1);
  });

  it('runs Celestial Dragon AI (lord_of_ancient_balance: aerial serpentine segments, 4-element breath, lightning pillars)', () => {
    const profile = getBossFantasticProfile('lord_of_ancient_balance');
    assert.equal(profile.flies, true);
    assert.equal(profile.isSegmented, true);

    const state = createBossArchetypeAiState(profile, 320, 120);
    const segments = createSegmentChain(320, 120, profile.segmentCount, profile.followDistancePx, profile.baseRadiusPx);
    let x = 320;
    let y = 120;
    const events: BossArchetypeActionEvent[] = [];
    let sawSkyPillarsTelegraph = false;
    let sawSwoop = false;

    for (let i = 0; i < 420; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 480,
        playerY: 260,
        hpRatio: 0.4,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      stepSegmentChain(segments, x, y, res.headingRad, profile.followDistancePx, 32);
      if (state.telegraph?.kind === 'sky_pillars') sawSkyPillarsTelegraph = true;
      if (state.swoopActive) sawSwoop = true;
      events.push(...res.events);
    }

    assert.equal(sawSkyPillarsTelegraph, true);
    const breathEvents = events.filter((e) => e.type === 'dragon_breath');
    assert.ok(breathEvents.length >= 4);
    assert.ok(new Set(breathEvents.map((e) => e.element)).size >= 2);
    assert.ok(events.some((e) => e.type === 'lightning_pillars'));
    assert.equal(sawSwoop, true);
  });

  it('enforces tight >=45% segment overlap and progressive head-to-tail taper on segmented bosses', () => {
    for (const bossId of ['earth_guardian', 'lord_of_ancient_balance']) {
      const profile = getBossFantasticProfile(bossId);
      assert.equal(profile.isSegmented, true);
      assert.ok(profile.segmentVisualSizePx >= 40);
      assert.ok(profile.followDistancePx <= profile.segmentVisualSizePx * 0.55);
    }

    assert.equal(computeSegmentTaperScale(0, 14), 1.0);
    assert.equal(computeSegmentTaperScale(13, 14), 0.55);
    assert.ok(computeSegmentTaperScale(1, 14) > computeSegmentTaperScale(7, 14));
    assert.ok(computeSegmentTaperScale(7, 14) > computeSegmentTaperScale(12, 14));
    assert.ok(computeSegmentTaperScale(12, 14) > computeSegmentTaperScale(13, 14));
  });

  it('runs Pack-1 Storm Griffin, Ash Knight & Deep Sea Kraken AIs cleanly', () => {
    // Storm Griffin
    const griffin = getBossFantasticProfile('air_guardian');
    const gState = createBossArchetypeAiState(griffin, 320, 140);
    const gSeg = createSegmentChain(320, 140, 1, 0, griffin.baseRadiusPx);
    let gx = 320;
    let gy = 140;
    const gEvents: BossArchetypeActionEvent[] = [];
    for (let i = 0; i < 360; i += 1) {
      const r = stepBossArchetypeAi({ state: gState, profile: griffin, x: gx, y: gy, playerX: 480, playerY: 260, hpRatio: 0.45, isGrounded: false, surfaceY: 260, dtMs: 32, segments: gSeg });
      gx = r.nextX;
      gy = r.nextY;
      gEvents.push(...r.events);
    }
    assert.ok(gEvents.some((e) => e.type === 'roaming_tornado'));
    assert.ok(gEvents.some((e) => e.type === 'wind_blades'));

    // Ash Knight
    const ash = getBossFantasticProfile('echo_fire_guardian');
    const aState = createBossArchetypeAiState(ash, 320, 260);
    const aSeg = createSegmentChain(320, 260, 1, 0, ash.baseRadiusPx);
    let ax = 320;
    const aEvents: BossArchetypeActionEvent[] = [];
    for (let i = 0; i < 340; i += 1) {
      const r = stepBossArchetypeAi({ state: aState, profile: ash, x: ax, y: 260, playerX: 490, playerY: 260, hpRatio: 0.42, isGrounded: true, surfaceY: 260, dtMs: 32, segments: aSeg });
      ax = r.nextX;
      aEvents.push(...r.events);
    }
    assert.ok(aEvents.some((e) => e.type === 'lava_fissure_wave'));
    assert.ok(aEvents.some((e) => e.type === 'ash_sword_dash'));

    // Deep Sea Kraken
    const kraken = getBossFantasticProfile('echo_water_guardian');
    const kState = createBossArchetypeAiState(kraken, 320, 160);
    const kSeg = createSegmentChain(320, 160, 1, 0, kraken.baseRadiusPx);
    let kx = 320;
    let ky = 160;
    const kEvents: BossArchetypeActionEvent[] = [];
    for (let i = 0; i < 360; i += 1) {
      const r = stepBossArchetypeAi({ state: kState, profile: kraken, x: kx, y: ky, playerX: 470, playerY: 240, hpRatio: 0.42, isGrounded: false, surfaceY: 260, dtMs: 32, segments: kSeg });
      kx = r.nextX;
      ky = r.nextY;
      kEvents.push(...r.events);
    }
    assert.ok(kEvents.some((e) => e.type === 'tentacle_whip'));
    assert.ok(kEvents.some((e) => e.type === 'ink_pressure_wave'));
  });

  // === v4.7.4 PACK-2 (BOSSES 9–15) UNIQUE AI STATE MACHINE TESTS ===
  it('v4.7.4 Boss 9 — Magma Kristal Golemi (echo_earth_guardian): twin fist slam + orbiting crystal barrage', () => {
    const profile = getBossFantasticProfile('echo_earth_guardian');
    assert.equal(profile.archetype, 'magma_crystal_golem');
    assert.equal(profile.visualTemplateId, 'rig_magma_crystal_golem');

    const state = createBossArchetypeAiState(profile, 320, 260);
    const segments = createSegmentChain(320, 260, 1, 0, profile.baseRadiusPx);
    let x = 320;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 320; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y: 260,
        playerX: 460,
        playerY: 260,
        hpRatio: 0.45,
        isGrounded: true,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'golem_fist_slam'));
    assert.ok(events.some((e) => e.type === 'golem_crystal_barrage'));
  });

  it('v4.7.4 Boss 10 — Ruh Yıldırım Kaplanı (echo_air_guardian): crouch aim telegraph, phantom 3-dash chain & claw wave', () => {
    const profile = getBossFantasticProfile('echo_air_guardian');
    assert.equal(profile.archetype, 'spirit_lightning_tiger');
    assert.equal(profile.visualTemplateId, 'rig_spirit_lightning_tiger');

    const state = createBossArchetypeAiState(profile, 280, 260);
    const segments = createSegmentChain(280, 260, 1, 0, profile.baseRadiusPx);
    let x = 280;
    let y = 260;
    let sawAimLine = false;
    let sawAfterimages = false;
    let clawCount = 0;

    for (let i = 0; i < 260; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 460,
        playerY: 240,
        hpRatio: 0.4,
        isGrounded: y >= 260,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = Math.min(260, res.nextY);
      if (state.telegraph?.kind === 'aim_line') sawAimLine = true;
      if (state.afterimages.length > 0) sawAfterimages = true;
      for (const ev of res.events) {
        if (ev.type === 'claw_shockwave') clawCount += 1;
      }
    }

    assert.equal(sawAimLine, true);
    assert.equal(sawAfterimages, true);
    assert.ok(clawCount >= 3);
  });

  it('v4.7.4 Boss 11 — Buzul Lich (frost_lord): warning rune ice crystal cage + frost lance volley', () => {
    const profile = getBossFantasticProfile('frost_lord');
    assert.equal(profile.archetype, 'frost_lich');
    assert.equal(profile.visualTemplateId, 'rig_frost_lich');

    const state = createBossArchetypeAiState(profile, 320, 170);
    const segments = createSegmentChain(320, 170, 1, 0, profile.baseRadiusPx);
    let x = 320;
    let y = 170;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 320; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 480,
        playerY: 260,
        hpRatio: 0.44,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      events.push(...res.events);
    }

    const cage = events.find((e) => e.type === 'ice_crystal_cage');
    assert.ok(cage, 'Frost Lich must summon ice_crystal_cage');
    assert.ok(cage.markers.length >= 2, 'Ice crystal cage must erupt on both sides of player');
    assert.ok(events.some((e) => e.type === 'frost_lance_volley'));
  });

  it('v4.7.4 Boss 12 — Zırhlı Yıldırım Titanı (storm_titan): overhead hammer chain lightning + sky lightning pillars', () => {
    const profile = getBossFantasticProfile('storm_titan');
    assert.equal(profile.archetype, 'armored_lightning_titan');
    assert.equal(profile.visualTemplateId, 'rig_armored_lightning_titan');

    const state = createBossArchetypeAiState(profile, 320, 260);
    const segments = createSegmentChain(320, 260, 1, 0, profile.baseRadiusPx);
    let x = 320;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 340; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y: 260,
        playerX: 490,
        playerY: 260,
        hpRatio: 0.4,
        isGrounded: true,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'titan_chain_lightning'));
    assert.ok(events.some((e) => e.type === 'lightning_pillars'));
  });

  it('v4.7.4 Boss 13 — Kozmik Hiçlik Gözü (void_eye_devourer): tracks player gaze, transforms to Phase 2 fanged maw, 3-dash lunges & spawns eye minions', () => {
    const profile = getBossFantasticProfile('void_eye_devourer');
    assert.equal(profile.archetype, 'cosmic_void_eye');
    assert.equal(profile.visualTemplateId, 'rig_cosmic_void_eye');

    const state = createBossArchetypeAiState(profile, 320, 160);
    const segments = createSegmentChain(320, 160, 1, 0, profile.baseRadiusPx);
    let x = 320;
    let y = 160;
    const events: BossArchetypeActionEvent[] = [];
    let sawDashInPhase2 = false;

    for (let i = 0; i < 360; i += 1) {
      const hpRatio = i > 140 ? 0.42 : 0.85;
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 520,
        playerY: 250,
        hpRatio,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      if (state.phase2Transformed && state.dashActive) sawDashInPhase2 = true;
      events.push(...res.events);
    }

    assert.equal(state.playerLookX, 520);
    assert.equal(state.playerLookY, 250);
    assert.equal(state.phase2Transformed, true);
    assert.equal(events.filter((e) => e.type === 'void_eye_maw_transform').length, 1);
    assert.ok(events.some((e) => e.type === 'void_orb_volley'));
    assert.ok(events.some((e) => e.type === 'spawn_void_eyes'));
    assert.equal(sawDashInPhase2, true);
  });

  it('v4.7.4 Boss 14 — Antik Kızıl Firavun (crimson_pharaoh): twin obelisk scorching laser + sandstorm vortex', () => {
    const profile = getBossFantasticProfile('crimson_pharaoh');
    assert.equal(profile.archetype, 'ancient_crimson_pharaoh');
    assert.equal(profile.visualTemplateId, 'rig_ancient_crimson_pharaoh');

    const state = createBossArchetypeAiState(profile, 320, 180);
    const segments = createSegmentChain(320, 180, 1, 0, profile.baseRadiusPx);
    let x = 320;
    let y = 180;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 340; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 480,
        playerY: 260,
        hpRatio: 0.45,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'pharaoh_obelisk_laser'));
    assert.ok(events.some((e) => e.type === 'sandstorm_vortex'));
  });

  it('v4.7.4 Boss 15 — Uçurum İblis Lordu (abyss_sovereign): pulling void black hole + 4-way spinning lasers', () => {
    const profile = getBossFantasticProfile('abyss_sovereign');
    assert.equal(profile.archetype, 'abyss_demon_lord');
    assert.equal(profile.visualTemplateId, 'rig_abyss_demon_lord');
    assert.equal(profile.isSegmented, false);

    const state = createBossArchetypeAiState(profile, 320, 150);
    const segments = createSegmentChain(320, 150, 1, 0, profile.baseRadiusPx);
    let x = 320;
    let y = 150;
    const events: BossArchetypeActionEvent[] = [];

    for (let i = 0; i < 340; i += 1) {
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 490,
        playerY: 260,
        hpRatio: 0.4,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      events.push(...res.events);
    }

    assert.ok(events.some((e) => e.type === 'abyss_black_hole'));
    const lasers = events.find((e) => e.type === 'abyss_spinning_lasers');
    assert.ok(lasers, 'Abyss Demon Lord must unleash abyss_spinning_lasers');
    assert.ok(lasers.beamLengthPx >= 180);
  });

  // === v4.8.2 BOSS ANIMATION SYNC, SLIME 4-STAGE JUMP, WORM BIDIRECTIONAL BREACH & FLYING ARENA CLAMP ===
  it('v4.8.2 clampFlyingBossToArena strictly prevents ground clipping (surfaceY - 56) and off-screen flight (|dx|<=300, |dy|<=210)', () => {
    assert.equal(FLYING_BOSS_MIN_GROUND_CLEARANCE_PX, 56);
    assert.equal(FLYING_BOSS_MAX_HORIZONTAL_DIST_PX, 300);
    assert.equal(FLYING_BOSS_MAX_VERTICAL_DIST_PX, 210);

    const clampedLowAndFar = clampFlyingBossToArena({
      x: 1100,
      y: 340,
      vx: 180,
      vy: 220,
      playerX: 500,
      playerY: 260,
      surfaceY: 260,
    });
    assert.equal(clampedLowAndFar.x, 800);
    assert.equal(clampedLowAndFar.y, 204); // 260 - 56
    assert.equal(clampedLowAndFar.vx, 0);
    assert.equal(clampedLowAndFar.vy, 0);
    assert.equal(clampedLowAndFar.clampedGround, true);
    assert.equal(clampedLowAndFar.clampedHorizontal, true);

    const clampedHigh = clampFlyingBossToArena({
      x: 100,
      y: -120,
      vx: -90,
      vy: -140,
      playerX: 500,
      playerY: 260,
      surfaceY: 260,
    });
    assert.equal(clampedHigh.x, 200); // 500 - 300
    assert.equal(clampedHigh.y, 50); // 260 - 210
    assert.equal(clampedHigh.vx, 0);
    assert.equal(clampedHigh.vy, 0);
    assert.equal(clampedHigh.clampedVertical, true);
    assert.equal(clampedHigh.clampedHorizontal, true);

    // Live simulation check: Phoenix & Storm Griffin never clip below surfaceY - 56 or drift outside arena bounds
    for (const bossId of ['fire_guardian', 'air_guardian'] as const) {
      const profile = getBossFantasticProfile(bossId);
      const state = createBossArchetypeAiState(profile, 420, 140);
      const segments = createSegmentChain(420, 140, 1, 0, profile.baseRadiusPx);
      let bx = 420;
      let by = 140;
      const surfaceY = 260;
      const playerX = 500;
      const playerY = 260;
      const events: BossArchetypeActionEvent[] = [];

      for (let i = 0; i < 360; i += 1) {
        const res = stepBossArchetypeAi({
          state,
          profile,
          x: bx,
          y: by,
          playerX,
          playerY,
          hpRatio: 0.45,
          isGrounded: false,
          surfaceY,
          dtMs: 32,
          segments,
        });
        bx = res.nextX;
        by = res.nextY;
        events.push(...res.events);
        assert.ok(by <= surfaceY - FLYING_BOSS_MIN_GROUND_CLEARANCE_PX + 0.01, `${bossId} clipped below ground clearance: y=${by}`);
        assert.ok(Math.abs(bx - playerX) <= FLYING_BOSS_MAX_HORIZONTAL_DIST_PX + 0.01, `${bossId} flew too far horizontally: dx=${bx - playerX}`);
        assert.ok(Math.abs(by - playerY) <= FLYING_BOSS_MAX_VERTICAL_DIST_PX + 0.01, `${bossId} flew too far vertically: dy=${by - playerY}`);
      }

      if (bossId === 'fire_guardian') {
        assert.ok(events.some((e) => e.type === 'phoenix_flame_sweep'));
        assert.ok(events.some((e) => e.type === 'phoenix_dive_trail'));
      } else {
        assert.ok(events.some((e) => e.type === 'griffin_lightning_spear'));
        assert.ok(events.some((e) => e.type === 'griffin_claw_slash'));
      }
    }
  });

  it('v4.8.2 Giant Slime King executes 4-stage jump (telegraph -> jump_up -> fall_down -> land_slam) with zero grounded sliding', () => {
    const profile = getBossFantasticProfile('water_guardian');
    const state = createBossArchetypeAiState(profile, 300, 260);
    const segments = createSegmentChain(300, 260, 1, 0, profile.baseRadiusPx);
    let x = 300;
    let y = 260;
    const seenSubPhases = new Set<string>();

    for (let i = 0; i < 240; i += 1) {
      const isGrounded = y >= 260;
      if (isGrounded) y = 260;
      const prevX = x;
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 520,
        playerY: 260,
        hpRatio: 0.75,
        isGrounded,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      if (isGrounded && res.nextY >= 260) {
        assert.equal(res.nextX, prevX, `Slime King slid horizontally while grounded (subPhase=${state.attackSubPhase})`);
      }
      x = res.nextX;
      y = Math.min(260, res.nextY);
      if (state.activeAttackKind === 'slime_jump') {
        seenSubPhases.add(state.attackSubPhase);
      }
    }

    assert.equal(seenSubPhases.has('telegraph'), true);
    assert.equal(seenSubPhases.has('jump_up'), true);
    assert.equal(seenSubPhases.has('fall_down'), true);
    assert.equal(seenSubPhases.has('land_slam'), true);
  });

  it('v4.8.2 Underground Worm emits breach_debris on both upward emergence and downward re-entry with tight segment overlap', () => {
    const profile = getBossFantasticProfile('earth_guardian');
    assert.equal(profile.segmentVisualSizePx, 58);
    assert.equal(profile.followDistancePx, 31);
    assert.ok(profile.followDistancePx <= profile.segmentVisualSizePx * 0.55);

    const state = createBossArchetypeAiState(profile, 320, 380);
    const segments = createSegmentChain(320, 380, profile.segmentCount, profile.followDistancePx, profile.baseRadiusPx);
    let x = 320;
    let y = 380;
    let upwardBreaches = 0;
    let downwardBreaches = 0;

    for (let i = 0; i < 420; i += 1) {
      const prevY = y;
      const res = stepBossArchetypeAi({
        state,
        profile,
        x,
        y,
        playerX: 460,
        playerY: 240,
        hpRatio: 0.65,
        isGrounded: false,
        surfaceY: 260,
        dtMs: 32,
        segments,
      });
      x = res.nextX;
      y = res.nextY;
      stepSegmentChain(segments, x, y, res.headingRad, profile.followDistancePx, 32);
      for (const ev of res.events) {
        if (ev.type === 'breach_debris') {
          if (y < prevY) {
            upwardBreaches += 1;
          } else if (y > prevY) {
            downwardBreaches += 1;
          }
        }
      }
    }

    assert.ok(upwardBreaches >= 1, `Expected at least 1 upward breach_debris event, got ${upwardBreaches}`);
    assert.ok(downwardBreaches >= 1, `Expected at least 1 downward dive breach_debris event, got ${downwardBreaches}`);
  });
});

