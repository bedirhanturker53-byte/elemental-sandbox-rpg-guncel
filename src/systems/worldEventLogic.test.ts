import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getAllWorldEvents, getWorldEventById } from '../data/WorldEventRegistry';
import { generateWorld } from '../world/WorldGenerator';
import {
  ENEMY_POOL_CAPACITY,
  getEligibleEnemies,
  getEliteSpawnChance,
  getMaxActiveEnemiesForTime,
  getSpawnIntervalMs,
  pickWeightedEnemy,
} from './spawnLogic';
import {
  carveMeteorCrater,
  findSafeMeteorLandingTile,
  isSafeMeteorLandingSpot,
  METEOR_NPC_HOME_MIN_DISTANCE,
  METEOR_PROTECTED_BLOCK_MIN_DISTANCE,
  METEOR_SPAWN_MIN_DISTANCE,
  NEUTRAL_EVENT_SPAWN_MODIFIERS,
  type MeteorWorldReader,
} from './worldEventLogic';
import { WorldEventSystem } from './WorldEventSystem';

test('WorldEventRegistry exposes 6 events (including v1.6.1 Blizzard and v1.8.1 Thunderstorm) and enforces major/minor conflict, boss safety, and preconditions', () => {
  const all = getAllWorldEvents();
  assert.equal(all.length, 6);
  assert.deepEqual(
    all.map((e) => e.id).sort(),
    [
      'blizzard_event',
      'blood_night',
      'elemental_storm',
      'meteor_shower',
      'thunderstorm_event',
      'traveling_merchant',
    ]
  );

  const bus = new TypedEventBus<AppEventMap>();
  const wes = new WorldEventSystem(bus);

  // Blood Night requires root_guardian_defeated AND nightOnly
  const dayNoFlag = wes.tryStartEvent('blood_night', {
    isNight: false,
    isBossActive: false,
    worldFlags: new Set(),
  });
  assert.equal(dayNoFlag.ok, false);

  const dayWithFlag = wes.tryStartEvent('blood_night', {
    isNight: false,
    isBossActive: false,
    worldFlags: new Set(['root_guardian_defeated']),
  });
  assert.equal(dayWithFlag.ok, false);

  // No new major event during active boss
  const duringBoss = wes.tryStartEvent('elemental_storm', {
    isNight: false,
    isBossActive: true,
    worldFlags: new Set(['root_guardian_defeated']),
  });
  assert.equal(duringBoss.ok, false);

  // Start Elemental Storm (major) -> warning -> active
  const stormStart = wes.tryStartEvent(
    'elemental_storm',
    {
      isNight: false,
      isBossActive: false,
      worldFlags: new Set(),
    },
    { stormElement: 'fire' }
  );
  assert.equal(stormStart.ok, true);
  assert.equal(wes.getSnapshot().activeMajor?.phase, 'warning');

  // Second major event MUST be rejected while major is warning/active
  const secondMajor = wes.tryStartEvent(
    'meteor_shower',
    {
      isNight: true,
      isBossActive: false,
      worldFlags: new Set(),
    },
    { bypassPreconditions: true }
  );
  assert.equal(secondMajor.ok, false);

  // Minor event (traveling_merchant) CAN overlap active major event
  const minorOverlap = wes.tryStartEvent(
    'traveling_merchant',
    {
      isNight: false,
      isBossActive: false,
      worldFlags: new Set(),
    },
    { skipWarning: true, merchantTile: { tileX: 120, tileY: 80 } }
  );
  assert.equal(minorOverlap.ok, true);
  assert.equal(wes.getSnapshot().activeMinor?.eventId, 'traveling_merchant');
  assert.equal(wes.getSnapshot().travelingMerchant.active, true);
  assert.ok(wes.getSnapshot().travelingMerchant.offers.length >= 4);

  // Advance storm warning into active phase
  const stormDef = getWorldEventById('elemental_storm');
  assert.ok(stormDef);
  for (let i = 0; i < Math.ceil(stormDef.warningDurationSec) + 1; i += 1) {
    wes.tick(1, { isNight: false, isBossActive: false, worldFlags: new Set() });
  }
  assert.equal(wes.getSnapshot().activeMajor?.phase, 'active');
  assert.equal(wes.getSnapshot().activeStormElement, 'fire');
  assert.equal(wes.getSpawnModifiers().boostedElement, 'fire');

  // If boss becomes active during storm, major event is suppressed and spawn modifiers neutralize
  wes.tick(0.5, { isNight: false, isBossActive: true, worldFlags: new Set() });
  assert.equal(wes.getSnapshot().activeMajor?.suppressedByBoss, true);
  assert.deepEqual(wes.getSpawnModifiers(), NEUTRAL_EVENT_SPAWN_MODIFIERS);

  // Ending all events cleanly restores neutral modifiers & deactivates Traveling Merchant
  assert.equal(wes.endAllActiveEvents('cancelled'), true);
  assert.equal(wes.getSnapshot().activeMajor, null);
  assert.equal(wes.getSnapshot().activeMinor, null);
  assert.equal(wes.getSnapshot().travelingMerchant.active, false);
  assert.deepEqual(wes.getSpawnModifiers(), NEUTRAL_EVENT_SPAWN_MODIFIERS);
});

test('Blood Night and Elemental Storm spawn modifiers respect ENEMY_POOL_CAPACITY (24) and restore cleanly after ending', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const wes = new WorldEventSystem(bus);

  const normalMaxNight = getMaxActiveEnemiesForTime(true);
  const normalInterval = getSpawnIntervalMs(true);
  const normalElite = getEliteSpawnChance(true);

  assert.equal(
    wes.tryStartEvent(
      'blood_night',
      {
        isNight: true,
        isBossActive: false,
        worldFlags: new Set(['root_guardian_defeated']),
      },
      { skipWarning: true }
    ).ok,
    true
  );

  const bloodMods = wes.getSpawnModifiers();
  const bloodMax = getMaxActiveEnemiesForTime(true, bloodMods);
  const bloodInterval = getSpawnIntervalMs(true, bloodMods);
  const bloodElite = getEliteSpawnChance(true, bloodMods);

  assert.ok(bloodMax > normalMaxNight);
  assert.ok(bloodMax <= ENEMY_POOL_CAPACITY);
  assert.ok(bloodInterval < normalInterval);
  assert.ok(bloodElite > normalElite);

  // Even extreme extraMaxEnemies must clamp strictly to ENEMY_POOL_CAPACITY (24)
  assert.equal(
    getMaxActiveEnemiesForTime(true, { ...bloodMods, extraMaxEnemies: 999 }),
    ENEMY_POOL_CAPACITY
  );

  // Switch to Elemental Storm (fire) and verify fire enemy pick frequency rises vs neutral
  wes.endAllActiveEvents();
  assert.equal(
    wes.tryStartEvent(
      'elemental_storm',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { stormElement: 'fire', skipWarning: true }
    ).ok,
    true
  );
  const fireMods = wes.getSpawnModifiers();
  const candidates = getEligibleEnemies('fire_volcanic', 'surface', false);
  let neutralFireCount = 0;
  let stormFireCount = 0;
  for (let i = 0; i < 100; i += 1) {
    const r = (i + 0.5) / 100;
    const basePick = pickWeightedEnemy(candidates, () => r);
    const stormPick = pickWeightedEnemy(candidates, () => r, fireMods);
    if (basePick?.elements.includes('fire')) neutralFireCount += 1;
    if (stormPick?.elements.includes('fire')) stormFireCount += 1;
  }
  assert.ok(stormFireCount >= neutralFireCount);

  // Cleanly end event -> neutral spawn behavior restored
  wes.endAllActiveEvents();
  assert.equal(getMaxActiveEnemiesForTime(true, wes.getSpawnModifiers()), normalMaxNight);
  assert.equal(getSpawnIntervalMs(true, wes.getSpawnModifiers()), normalInterval);
});

test('Meteor landing safety protects spawn, NPC homes, protected blocks, dungeons, and bgWalls; cancels when no safe column exists; carves glowing METEOR_ORE craters', () => {
  // 1. Synthetic small world completely covered by spawn + bgWalls -> MUST return null (safe cancel)
  const tinyWorld: MeteorWorldReader = {
    width: 64,
    height: 48,
    inBounds: (x, y) => x >= 0 && x < 64 && y >= 0 && y < 48,
    getFg: (_x, y) => (y >= 20 ? BLOCK_ID.DIRT : BLOCK_ID.AIR),
    getBg: (_x, y) => (y >= 20 ? 1 : 0),
  };
  const cancelledSpot = findSafeMeteorLandingTile(tinyWorld, {
    spawnTile: { tileX: 32, tileY: 20 },
    npcHomes: [],
    protectedBlocks: [],
    dungeonBounds: [],
  });
  assert.equal(cancelledSpot, null);

  // 2. Deterministic generated world with realistic forbidden zones
  const generated = generateWorld(646464, 'small');
  const spawn = generated.result.spawnTile;
  const npcHome = { tileX: spawn.x + 48, tileY: spawn.y };
  const protectedChest = { tileX: spawn.x - 45, tileY: spawn.y };
  const dungeonBox = { x: spawn.x + 80, y: spawn.y - 5, width: 24, height: 18 };

  // Directly verify forbidden zones are rejected
  assert.equal(
    isSafeMeteorLandingSpot(generated.world, spawn.x + 10, spawn.y, {
      spawnTile: { tileX: spawn.x, tileY: spawn.y },
      npcHomes: [npcHome],
      protectedBlocks: [protectedChest],
      dungeonBounds: [dungeonBox],
    }),
    false
  );
  assert.equal(
    isSafeMeteorLandingSpot(generated.world, npcHome.tileX + 5, npcHome.tileY, {
      spawnTile: { tileX: spawn.x, tileY: spawn.y },
      npcHomes: [npcHome],
      protectedBlocks: [protectedChest],
      dungeonBounds: [dungeonBox],
    }),
    false
  );

  // Find a valid landing spot and confirm all safety distances hold
  const spot = findSafeMeteorLandingTile(
    generated.world,
    {
      spawnTile: { tileX: spawn.x, tileY: spawn.y },
      npcHomes: [npcHome],
      protectedBlocks: [protectedChest],
      dungeonBounds: [dungeonBox],
      preferredNearX: spawn.x,
    },
    () => 0.42
  );
  assert.ok(spot, 'Expected a safe meteor landing spot on a generated world');
  assert.ok(Math.abs(spot.tileX - spawn.x) >= METEOR_SPAWN_MIN_DISTANCE);
  assert.ok(
    Math.hypot(spot.tileX - npcHome.tileX, spot.surfaceY - npcHome.tileY) >=
      METEOR_NPC_HOME_MIN_DISTANCE
  );
  assert.ok(
    Math.hypot(spot.tileX - protectedChest.tileX, spot.surfaceY - protectedChest.tileY) >=
      METEOR_PROTECTED_BLOCK_MIN_DISTANCE
  );

  // Placing an above-ground player background wall at the spot MUST reject meteor landing
  const prevBg = generated.world.getBg(spot.tileX, spot.surfaceY - 2);
  generated.world.setBg(spot.tileX, spot.surfaceY - 2, 1);
  assert.equal(
    isSafeMeteorLandingSpot(generated.world, spot.tileX, spot.surfaceY, {
      spawnTile: { tileX: spawn.x, tileY: spawn.y },
      npcHomes: [npcHome],
      protectedBlocks: [protectedChest],
      dungeonBounds: [dungeonBox],
    }),
    false
  );
  generated.world.setBg(spot.tileX, spot.surfaceY - 2, prevBg);

  // Carve crater and verify glowing BLOCK_ID.METEOR_ORE (53) blocks are placed
  const crater = carveMeteorCrater(generated.world, spot.tileX, spot.surfaceY);
  assert.ok(crater.modifiedTiles.length > 0);
  assert.ok(crater.oreCount >= 4, `Expected >= 4 METEOR_ORE tiles, got ${crater.oreCount}`);
  const oreTiles = crater.modifiedTiles.filter((t) => t.newId === BLOCK_ID.METEOR_ORE);
  assert.equal(oreTiles.length, crater.oreCount);
  for (const t of oreTiles) {
    assert.equal(generated.world.getFg(t.x, t.y), BLOCK_ID.METEOR_ORE);
  }
});

test('v1.6.1 Blizzard world event exposes Frost spawn boost, respects boss safety, overlaps Traveling Merchant, and maps to storm ambient', async () => {
  const { resolveAmbientTrack } = await import('../audio/soundLogic');
  const bus = new TypedEventBus<AppEventMap>();
  const wes = new WorldEventSystem(bus);

  const blizzardDef = getWorldEventById('blizzard_event');
  assert.ok(blizzardDef);
  assert.equal(blizzardDef.category, 'major');
  assert.equal(blizzardDef.nightOnly, false);

  // Blocked while boss is active
  assert.equal(
    wes.tryStartEvent('blizzard_event', {
      isNight: false,
      isBossActive: true,
      worldFlags: new Set(),
    }).ok,
    false
  );

  // Start Blizzard during day -> warning -> active
  assert.equal(
    wes.tryStartEvent('blizzard_event', {
      isNight: false,
      isBossActive: false,
      worldFlags: new Set(),
    }).ok,
    true
  );
  assert.equal(wes.getSnapshot().activeMajor?.phase, 'warning');
  assert.equal(wes.getSnapshot().isBlizzardActive, false);

  // Advance past 6s warning
  for (let i = 0; i < 7; i += 1) {
    wes.tick(1, { isNight: false, isBossActive: false, worldFlags: new Set() });
  }
  const activeSnap = wes.getSnapshot();
  assert.equal(activeSnap.activeMajor?.phase, 'active');
  assert.equal(activeSnap.isBlizzardActive, true);

  const mods = wes.getSpawnModifiers();
  assert.equal(mods.boostedElement, 'frost');
  assert.equal(mods.extraMaxEnemies, 2);
  assert.equal(mods.boostedElementWeightMultiplier, 3.0);

  // Traveling Merchant minor event can overlap Blizzard
  assert.equal(
    wes.tryStartEvent(
      'traveling_merchant',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { skipWarning: true }
    ).ok,
    true
  );

  // Audio ambient maps Blizzard to 'storm'
  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: 'blizzard_event',
    }),
    'storm'
  );

  // Cleanly ends and enters cooldown
  for (let i = 0; i < 80; i += 1) {
    wes.tick(1, { isNight: false, isBossActive: false, worldFlags: new Set() });
  }
  assert.equal(wes.getSnapshot().activeMajor, null);
  assert.equal(wes.getSnapshot().isBlizzardActive, false);
  assert.ok((wes.getSnapshot().cooldownRemainingSec.blizzard_event ?? 0) > 100);
});

test('v1.8.1 Thunderstorm world event exposes Lightning spawn boost, boss safety, Traveling Merchant overlap, and storm ambient', async () => {
  const { resolveAmbientTrack } = await import('../audio/soundLogic');
  const bus = new TypedEventBus<AppEventMap>();
  const wes = new WorldEventSystem(bus);

  const thunderDef = getWorldEventById('thunderstorm_event');
  assert.ok(thunderDef);
  assert.equal(thunderDef.category, 'major');
  assert.equal(thunderDef.nightOnly, false);

  // Blocked while boss is active
  assert.equal(
    wes.tryStartEvent('thunderstorm_event', {
      isNight: false,
      isBossActive: true,
      worldFlags: new Set(),
    }).ok,
    false
  );

  // Start Thunderstorm during day -> warning -> active
  assert.equal(
    wes.tryStartEvent('thunderstorm_event', {
      isNight: false,
      isBossActive: false,
      worldFlags: new Set(),
    }).ok,
    true
  );
  assert.equal(wes.getSnapshot().activeMajor?.phase, 'warning');
  assert.equal(wes.getSnapshot().isThunderstormActive, false);

  // Advance past warning duration
  for (let i = 0; i < Math.ceil(thunderDef.warningDurationSec) + 1; i += 1) {
    wes.tick(1, { isNight: false, isBossActive: false, worldFlags: new Set() });
  }
  const activeSnap = wes.getSnapshot();
  assert.equal(activeSnap.activeMajor?.phase, 'active');
  assert.equal(activeSnap.isThunderstormActive, true);

  const mods = wes.getSpawnModifiers();
  assert.equal(mods.boostedElement, 'lightning');
  assert.equal(mods.extraMaxEnemies, 2);
  assert.equal(mods.boostedElementWeightMultiplier, 3.0);

  // Traveling Merchant minor event can overlap Thunderstorm
  assert.equal(
    wes.tryStartEvent(
      'traveling_merchant',
      { isNight: false, isBossActive: false, worldFlags: new Set() },
      { skipWarning: true }
    ).ok,
    true
  );

  // Audio ambient maps Thunderstorm to 'storm'
  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: 'thunderstorm_event',
    }),
    'storm'
  );

  // Cleanly ends and enters cooldown
  for (let i = 0; i < Math.ceil(thunderDef.activeDurationSec) + 5; i += 1) {
    wes.tick(1, { isNight: false, isBossActive: false, worldFlags: new Set() });
  }
  assert.equal(wes.getSnapshot().activeMajor, null);
  assert.equal(wes.getSnapshot().isThunderstormActive, false);
  assert.ok((wes.getSnapshot().cooldownRemainingSec.thunderstorm_event ?? 0) > 100);
});

test('v3.5.0 Blood Moon & Elemental Invasion state transitions: night-only gate, dawn survival, 0%->100% kill progress, and cancellation', async () => {
  const {
    cancelActiveWorldEvent,
    canTriggerBloodMoon,
    completeBloodMoonAtDawn,
    createDefaultWorldEventState,
    DEFAULT_INVASION_TARGET_KILLS,
    getInvasionProgressPct,
    recordInvasionKill,
    shouldEndBloodMoonAtDawn,
    startBloodMoon,
    startElementalInvasion,
  } = await import('./worldEventLogic');

  let state = createDefaultWorldEventState();
  assert.equal(state.activeEvent, 'none');
  assert.equal(state.invasionTargetKills, DEFAULT_INVASION_TARGET_KILLS);
  assert.equal(state.meteorSites.length, 0);

  // Natural Blood Moon roll never happens on Day 1 or daytime; succeeds on Day 2 night with low roll
  assert.equal(
    canTriggerBloodMoon(state, { day: 1, isNight: true, rng: () => 0.01 }).allowed,
    false
  );
  assert.equal(
    canTriggerBloodMoon(state, { day: 2, isNight: false, isManualSummon: true }).allowed,
    false
  );
  assert.equal(
    canTriggerBloodMoon(state, { day: 2, isNight: true, rng: () => 0.05 }).allowed,
    true
  );
  assert.equal(
    canTriggerBloodMoon(state, { day: 2, isNight: true, rng: () => 0.5 }).allowed,
    false
  );

  // Start Blood Moon at night and complete at dawn with survived counter increment
  state = startBloodMoon(state, 2);
  assert.equal(state.activeEvent, 'blood_moon');
  assert.equal(state.lastBloodMoonDay, 2);
  assert.equal(
    canTriggerBloodMoon(state, { day: 2, isNight: true, isManualSummon: true }).allowed,
    false
  );

  // Should end at dawn (06:00 = 360) and increment bloodMoonsSurvived
  assert.equal(shouldEndBloodMoonAtDawn(state, 1300, true), false);
  assert.equal(shouldEndBloodMoonAtDawn(state, 360, false), true);
  state = completeBloodMoonAtDawn(state);
  assert.equal(state.activeEvent, 'none');
  assert.equal(state.bloodMoonsSurvived, 1);

  // Start Elemental Invasion -> kill 1..24 -> 0% to 100% and victory
  state = startElementalInvasion(state, DEFAULT_INVASION_TARGET_KILLS);
  assert.equal(state.activeEvent, 'elemental_invasion');
  assert.equal(getInvasionProgressPct(state), 0);

  for (let i = 1; i < DEFAULT_INVASION_TARGET_KILLS; i += 1) {
    const step = recordInvasionKill(state);
    assert.equal(step.completed, false);
    state = step.nextState;
    assert.equal(state.invasionKills, i);
  }
  assert.ok(getInvasionProgressPct(state) >= 90 && getInvasionProgressPct(state) < 100);

  const finalKill = recordInvasionKill(state);
  assert.equal(finalKill.completed, true);
  assert.equal(finalKill.progressPct, 100);
  state = finalKill.nextState;
  assert.equal(state.activeEvent, 'none');
  assert.equal(state.invasionsDefeated, 1);

  // Cancel active event resets cleanly
  const inv2 = startElementalInvasion(state, DEFAULT_INVASION_TARGET_KILLS);
  const cancelled = cancelActiveWorldEvent(inv2);
  assert.equal(cancelled.activeEvent, 'none');
  assert.equal(cancelled.invasionKills, 0);
});

test('v3.5.0 Safe Meteor Impact protects spawn (±50), NPC (±25), stations (±18), craters (±35), enforces max 3 craters, and places glowing METEOR_ORE_BLOCK (128)', async () => {
  const {
    applyMeteorImpactToWorld,
    createDefaultWorldEventState,
    findSurfaceSolidYForMeteor,
    MAX_METEOR_SITES,
    METEOR_V350_CRATER_MIN_DISTANCE,
    METEOR_V350_NPC_MIN_DISTANCE,
    METEOR_V350_SPAWN_MIN_DISTANCE,
    METEOR_V350_STATION_MIN_DISTANCE,
    selectSafeMeteorImpactX,
  } = await import('./worldEventLogic');
  const { getBlockById } = await import('../data/BlockRegistry');

  // Verify BLOCK_ID.METEOR_ORE_BLOCK = 128 metadata
  const meteorBlock = getBlockById(BLOCK_ID.METEOR_ORE_BLOCK);
  assert.ok(meteorBlock, 'Expected BLOCK_ID.METEOR_ORE_BLOCK in BlockRegistry');
  assert.equal(BLOCK_ID.METEOR_ORE_BLOCK, 128);
  assert.equal(meteorBlock.requiredPickaxePower, 45);
  assert.equal(meteorBlock.dropItemId, 'meteor_ore');
  assert.ok(meteorBlock.lightEmission >= 9);

  const generated = generateWorld(350350, 'small');
  const spawn = generated.result.spawnTile;
  const npcPositions = [{ tileX: spawn.x + 80, tileY: spawn.y }];
  const stationPositions = [{ tileX: spawn.x - 75, tileY: spawn.y }];

  let evState = createDefaultWorldEventState();

  for (let siteIdx = 0; siteIdx < MAX_METEOR_SITES; siteIdx += 1) {
    const impactX = selectSafeMeteorImpactX({
      worldWidth: generated.world.width,
      spawnX: spawn.x,
      npcPositions,
      protectedStationPositions: stationPositions,
      existingMeteorSites: evState.meteorSites,
      world: generated.world,
      rng: () => (siteIdx + 0.31) / (MAX_METEOR_SITES + 1),
    });
    assert.ok(impactX !== null, `Expected safe meteor impact column #${siteIdx + 1}`);
    assert.ok(
      Math.abs(impactX - spawn.x) >= METEOR_V350_SPAWN_MIN_DISTANCE,
      'Must respect ±50 spawn protection'
    );
    assert.ok(
      Math.abs(impactX - npcPositions[0].tileX) >= METEOR_V350_NPC_MIN_DISTANCE,
      'Must respect ±25 NPC protection'
    );
    assert.ok(
      Math.abs(impactX - stationPositions[0].tileX) >= METEOR_V350_STATION_MIN_DISTANCE,
      'Must respect ±18 station protection'
    );
    for (const prev of evState.meteorSites) {
      assert.ok(
        Math.abs(impactX - prev.x) >= METEOR_V350_CRATER_MIN_DISTANCE,
        'Must respect ±35 existing crater protection'
      );
    }

    const surfaceY = findSurfaceSolidYForMeteor(generated.world, impactX);
    assert.ok(surfaceY !== null, `Expected surface Y at x=${impactX}`);
    const impact = applyMeteorImpactToWorld(generated.world, impactX, surfaceY, 7);
    assert.ok(impact.oreCount >= 6, `Expected >= 6 METEOR_ORE_BLOCK tiles, got ${impact.oreCount}`);
    const placedOres = impact.modifiedTiles.filter(
      (t) => t.newId === BLOCK_ID.METEOR_ORE_BLOCK
    );
    assert.equal(placedOres.length, impact.oreCount);
    for (const ore of placedOres) {
      assert.equal(generated.world.getFg(ore.x, ore.y), BLOCK_ID.METEOR_ORE_BLOCK);
    }

    evState = {
      ...evState,
      meteorSites: [
        ...evState.meteorSites,
        {
          x: impact.centerX,
          y: impact.surfaceY,
          radius: impact.radius,
          day: 2 + siteIdx,
        },
      ],
    };
  }

  assert.equal(evState.meteorSites.length, MAX_METEOR_SITES);

  // 4th meteor strike MUST be rejected cleanly (max 3 craters/world)
  const fourthAttempt = selectSafeMeteorImpactX({
    worldWidth: generated.world.width,
    spawnX: spawn.x,
    npcPositions,
    protectedStationPositions: stationPositions,
    existingMeteorSites: evState.meteorSites,
    world: generated.world,
    rng: () => 0.5,
  });
  assert.equal(fourthAttempt, null, '4th meteor crater must be blocked by MAX_METEOR_SITES=3');
});


