import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAllBosses,
  getBossByAltarBlockId,
  getBossById,
  getBossBySummonItemId,
  getEchoBosses,
  getElementalGuardians,
} from '../data/BossRegistry';
import { BLOCK_ID } from '../data/BlockRegistry';
import {
  ANCIENT_ECHOES_UNLOCKED_FLAG,
  applyBossArmorMitigation,
  BOSS_ARENA_EFFECT_META,
  BOSS_DESPAWN_DISTANCE_TILES,
  canSummonBoss,
  computeBossCatchupMultiplier,
  computeBossInterceptTarget,
  computePathBlockingEruptionOffsets,
  computePredictiveAimAngle,
  computeSolarPillarLineOffsets,
  computeTrackingEruptionOffsets,
  computeVoidBlinkInterceptPos,
  ECHO_BOSS_IDS,
  ELEMENTAL_GUARDIAN_IDS,
  evaluateBossPhase,
  FINAL_BOSS_ID,
  getBossChainedLungeCount,
  getBossEnrageMultipliers,
  getBossPhaseThresholds,
  getExpertBossAccessoryId,
  PLAYER_BASE_RUN_SPEED_PX,
  resolveBossNavigation,
  getDefeatedEchoCount,
  getDefeatedElementalGuardianCount,
  getEffectiveBossDefense,
  getEffectiveBossElement,
  getEffectiveBossResistances,
  getMissingElementalGuardianNames,
  hasAllElementalGuardiansDefeated,
  hasAncientEchoesUnlocked,
  isOuterRealmBossId,
  resolveEchoBossForContext,
  rollBossLoot,
  scaleBossStunDurationMs,
  selectNextBossAttack,
  shouldBossDespawn,
  updateOneWayRunTracker,
} from './bossLogic';
import {
  OFFHAND_TORCH_FRONT_DEPTH,
  resolveOffhandTorchPosition,
} from '../game/entities/offhandVisualLogic';

function requireRootGuardian() {
  const boss = getBossById('ancient_root_guardian');
  assert.ok(boss, 'ancient_root_guardian must exist in BossRegistry');
  return boss;
}

test('BossRegistry exposes ancient_root_guardian with expected Phase 5.1 stats, resistances, and lookups', () => {
  const boss = requireRootGuardian();
  assert.equal(boss.name, 'Kadim Kök Muhafızı');
  assert.equal(boss.stats.maxHealth, 1300);
  assert.equal(boss.stats.resistances.earth, 0.45);
  assert.equal(boss.stats.resistances.fire, -0.25);
  assert.equal(boss.repeatable, true);
  assert.equal(boss.xpReward, 250);
  assert.equal(boss.ancientTokenDrop, 3);
  assert.deepEqual(boss.copperDrop, [350, 500]);
  assert.equal(getBossBySummonItemId('root_seal')?.id, boss.id);
  assert.equal(getBossByAltarBlockId(BLOCK_ID.ANCIENT_ALTAR)?.id, boss.id);
});

test('evaluateBossPhase transitions accurately at 60% and 25% thresholds and exposes divider ratios', () => {
  const boss = requireRootGuardian();
  assert.deepEqual(getBossPhaseThresholds(boss), [0.6, 0.25]);

  // 100% -> Phase 1
  assert.equal(evaluateBossPhase(boss, 1300, 1300).phaseNumber, 1);
  // 61% -> Phase 1
  assert.equal(evaluateBossPhase(boss, 793, 1300).phaseNumber, 1);
  // 60% -> Phase 2 (780 / 1300 = 0.6)
  const p2 = evaluateBossPhase(boss, 780, 1300);
  assert.equal(p2.phaseNumber, 2);
  assert.equal(p2.name, 'Uyanış');
  // 26% -> Phase 2
  assert.equal(evaluateBossPhase(boss, 338, 1300).phaseNumber, 2);
  // 25% -> Phase 3 (325 / 1300 = 0.25)
  const p3 = evaluateBossPhase(boss, 325, 1300);
  assert.equal(p3.phaseNumber, 3);
  assert.equal(p3.name, 'Son Savunma');
  // 1 HP -> Phase 3
  assert.equal(evaluateBossPhase(boss, 1, 1300).phaseNumber, 3);
});

test('canSummonBoss enforces active-boss lock, summon item, biome restriction, and repeatable rule', () => {
  const boss = requireRootGuardian();

  // Valid in starter_forest with root_seal
  const okRes = canSummonBoss(boss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(okRes.ok, true);

  // Repeatable even if already defeated
  const repeatRes = canSummonBoss(boss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: ['ancient_root_guardian'],
    hasSummonItem: true,
  });
  assert.equal(repeatRes.ok, true);

  // Blocked when a boss is already active
  const activeRes = canSummonBoss(boss, {
    isAnyBossActive: true,
    currentBiome: 'starter_forest',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(activeRes.ok, false);
  assert.equal(activeRes.reason, 'boss_already_active');

  // Blocked without summon item
  const noItemRes = canSummonBoss(boss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: [],
    hasSummonItem: false,
  });
  assert.equal(noItemRes.ok, false);
  assert.equal(noItemRes.reason, 'missing_summon_item');

  // Blocked in wrong biome unless bypassed
  const wrongBiomeRes = canSummonBoss(boss, {
    isAnyBossActive: false,
    currentBiome: 'fire_volcanic',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(wrongBiomeRes.ok, false);
  assert.equal(wrongBiomeRes.reason, 'wrong_biome');

  const bypassedRes = canSummonBoss(boss, {
    isAnyBossActive: false,
    currentBiome: 'fire_volcanic',
    defeatedBossIds: [],
    hasSummonItem: true,
    bypassBiomeCheck: true,
  });
  assert.equal(bypassedRes.ok, true);
});

test('shouldBossDespawn triggers on player death or distance > 45 tiles', () => {
  assert.equal(BOSS_DESPAWN_DISTANCE_TILES, 45);

  const nearby = shouldBossDespawn(100, 100, 120, 105, true);
  assert.equal(nearby.shouldDespawn, false);
  assert.equal(nearby.reason, 'none');

  const atEdge = shouldBossDespawn(100, 100, 145, 100, true);
  assert.equal(atEdge.shouldDespawn, false);

  const tooFar = shouldBossDespawn(100, 100, 146, 100, true);
  assert.equal(tooFar.shouldDespawn, true);
  assert.equal(tooFar.reason, 'out_of_range');

  const dead = shouldBossDespawn(100, 100, 101, 100, false);
  assert.equal(dead.shouldDespawn, true);
  assert.equal(dead.reason, 'player_dead');
});

test('selectNextBossAttack respects phase pools, avoids repeating last attack, and gates forest_call', () => {
  const boss = requireRootGuardian();
  const phase1 = boss.phases[0];
  const phase2 = boss.phases[1];

  // Phase 1 never selects forest_call
  for (let i = 0; i < 10; i += 1) {
    const atk = selectNextBossAttack(phase1, null, { randomFn: () => i / 10 });
    assert.notEqual(atk, 'forest_call');
  }

  // Avoids repeating last attack when multiple patterns exist
  const nextAfterSlam = selectNextBossAttack(phase1, 'earth_slam', {
    randomFn: () => 0.0,
  });
  assert.notEqual(nextAfterSlam, 'earth_slam');

  // Phase 2 skips forest_call when canSummonMinions is false
  for (let i = 0; i < 10; i += 1) {
    const atk = selectNextBossAttack(phase2, null, {
      canSummonMinions: false,
      randomFn: () => i / 10,
    });
    assert.notEqual(atk, 'forest_call');
  }
});

test('scaleBossStunDurationMs applies 40% stun reduction (0.6x) and rollBossLoot yields bounded rewards', () => {
  assert.equal(scaleBossStunDurationMs(2000), 1200);
  assert.equal(scaleBossStunDurationMs(1000), 600);
  assert.equal(scaleBossStunDurationMs(200), 250); // minimum floor

  const boss = requireRootGuardian();
  const minRoll = rollBossLoot(boss, () => 0);
  assert.equal(minRoll.xp, 250);
  assert.equal(minRoll.copper, 350);
  assert.equal(minRoll.ancientTokens, 3);
  assert.ok(minRoll.items.some((i) => i.itemId === 'root_guardian_trophy' && i.count === 1));
  assert.ok(minRoll.items.some((i) => i.itemId === 'ancient_root_fragment' && i.count === 4));

  const maxRoll = rollBossLoot(boss, () => 0.999);
  assert.equal(maxRoll.copper, 500);
  assert.equal(maxRoll.ancientTokens, 3);
  assert.ok(maxRoll.items.some((i) => i.itemId === 'root_guardian_trophy' && i.count === 1));
  assert.ok(maxRoll.items.some((i) => i.itemId === 'ancient_root_fragment' && i.count === 6));
});

test('BossRegistry exposes all 4 Elemental Guardians with distinct stats, resistances, Phase 2 arena effects, and loot', () => {
  assert.equal(getAllBosses().length, 15);
  const guardians = getElementalGuardians();
  assert.equal(guardians.length, 4);
  assert.deepEqual(
    guardians.map((g) => g.id),
    [...ELEMENTAL_GUARDIAN_IDS]
  );

  const fire = getBossById('fire_guardian');
  const water = getBossById('water_guardian');
  const earth = getBossById('earth_guardian');
  const air = getBossById('air_guardian');
  assert.ok(fire && water && earth && air);

  // Fire Guardian
  assert.equal(fire.stats.maxHealth, 1900);
  assert.equal(fire.stats.resistances.fire, 0.75);
  assert.equal(fire.stats.resistances.water, -0.25);
  assert.equal(fire.phases[1]?.arenaEffectId, 'lava_hazards');
  assert.equal(getBossBySummonItemId('fire_seal')?.id, 'fire_guardian');

  // Water Guardian
  assert.equal(water.stats.maxHealth, 1840);
  assert.equal(water.stats.resistances.water, 0.75);
  assert.equal(water.stats.resistances.earth, -0.2);
  assert.equal(water.phases[1]?.arenaEffectId, 'water_currents');
  assert.equal(getBossBySummonItemId('water_seal')?.id, 'water_guardian');

  // Earth Guardian (high armor Phase 1 DEF 42 -> shattered DEF 16 Phase 2)
  assert.equal(earth.stats.maxHealth, 2200);
  assert.equal(earth.stats.defense, 42);
  assert.equal(earth.stats.resistances.earth, 0.7);
  assert.equal(earth.stats.resistances.air, -0.2);
  assert.equal(earth.phases[1]?.arenaEffectId, 'armor_shattered');
  assert.equal(earth.phases[1]?.defenseOverride, 16);
  assert.equal(getBossBySummonItemId('earth_seal')?.id, 'earth_guardian');

  // Air Guardian
  assert.equal(air.stats.maxHealth, 1760);
  assert.equal(air.stats.resistances.air, 0.75);
  assert.equal(air.stats.resistances.fire, -0.2);
  assert.equal(air.phases[1]?.arenaEffectId, 'shifting_winds');
  assert.equal(getBossBySummonItemId('air_seal')?.id, 'air_guardian');

  // Guaranteed core + trophy drops and XP/token rewards
  for (const g of guardians) {
    assert.equal(g.xpReward, 400);
    assert.equal(g.ancientTokenDrop, 4);
    assert.deepEqual(g.copperDrop, [550, 750]);
    const rolled = rollBossLoot(g, () => 0.5);
    assert.ok(rolled.items.some((i) => i.itemId.endsWith('_core') && i.count === 1));
    assert.ok(rolled.items.some((i) => i.itemId.endsWith('_guardian_trophy') && i.count === 1));
  }
});

test('canSummonBoss allows order-free biome or layer summoning for all 4 Elemental Guardians and rejects wrong regions', () => {
  const fire = getBossById('fire_guardian')!;
  const water = getBossById('water_guardian')!;
  const earth = getBossById('earth_guardian')!;
  const air = getBossById('air_guardian')!;

  // Fire: fire_volcanic OR lava_world layer
  assert.equal(
    canSummonBoss(fire, {
      isAnyBossActive: false,
      currentBiome: 'fire_volcanic',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );
  assert.equal(
    canSummonBoss(fire, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'lava_world',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );
  assert.equal(
    canSummonBoss(fire, {
      isAnyBossActive: false,
      currentBiome: 'water_coast',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).reason,
    'wrong_biome'
  );

  // Earth: earth_highlands OR deep_caverns layer
  assert.equal(
    canSummonBoss(earth, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'deep_caverns',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );

  // Air: air_sky OR sky layer
  assert.equal(
    canSummonBoss(air, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'sky',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );

  // Water: water_coast only
  assert.equal(
    canSummonBoss(water, {
      isAnyBossActive: false,
      currentBiome: 'water_coast',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );
  assert.equal(
    canSummonBoss(water, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).reason,
    'wrong_biome'
  );
});

test('getEffectiveBossDefense and Elemental Guardian progress helpers work accurately', () => {
  const earth = getBossById('earth_guardian')!;
  const p1 = evaluateBossPhase(earth, 2200, 2200);
  const p2 = evaluateBossPhase(earth, 1100, 2200);
  assert.equal(p1.phaseNumber, 1);
  assert.equal(p2.phaseNumber, 2);
  assert.equal(getEffectiveBossDefense(earth, p1), 42);
  assert.equal(getEffectiveBossDefense(earth, p2), 16);

  assert.equal(getDefeatedElementalGuardianCount([]), 0);
  assert.equal(getDefeatedElementalGuardianCount(['ancient_root_guardian']), 0);
  assert.equal(
    getDefeatedElementalGuardianCount(['ancient_root_guardian', 'air_guardian', 'earth_guardian']),
    2
  );
  assert.equal(
    hasAllElementalGuardiansDefeated(['air_guardian', 'earth_guardian', 'water_guardian']),
    false
  );
  assert.equal(
    hasAllElementalGuardiansDefeated([
      'air_guardian',
      'earth_guardian',
      'water_guardian',
      'fire_guardian',
    ]),
    true
  );
});

test('BossRegistry exposes Final Boss lord_of_ancient_balance with 5 phases, dynamic resistances, and Mythic drops', () => {
  const finalBoss = getBossById(FINAL_BOSS_ID);
  assert.ok(finalBoss, 'lord_of_ancient_balance must exist in BossRegistry');
  assert.equal(finalBoss.name, 'Kadim Dengenin Efendisi');
  assert.equal(finalBoss.tier, 'final');
  assert.equal(finalBoss.stats.maxHealth, 3600);
  assert.equal(finalBoss.stats.physicalDamage, 155);
  assert.equal(finalBoss.stats.elementalDamage, 168);
  assert.equal(finalBoss.stats.defense, 46);
  assert.equal(finalBoss.xpReward, 1000);
  assert.deepEqual(finalBoss.copperDrop, [1500, 2000]);
  assert.equal(finalBoss.ancientTokenDrop, 10);
  assert.equal(getBossBySummonItemId('ancient_balance_seal')?.id, FINAL_BOSS_ID);

  // 4 dividers for 5 phases: 80%, 60%, 40%, 20%
  assert.deepEqual(getBossPhaseThresholds(finalBoss), [0.8, 0.6, 0.4, 0.2]);

  // Phase 1 (100%-80%): Earth
  const p1 = evaluateBossPhase(finalBoss, 3600, 3600);
  assert.equal(p1.phaseNumber, 1);
  assert.equal(getEffectiveBossElement(finalBoss, p1), 'earth');
  assert.equal(getEffectiveBossResistances(finalBoss, p1).earth, 0.65);
  assert.equal(getEffectiveBossResistances(finalBoss, p1).air, -0.25);

  // Phase 2 (80%-60%): Fire + lava_hazards
  const p2 = evaluateBossPhase(finalBoss, 2880, 3600);
  assert.equal(p2.phaseNumber, 2);
  assert.equal(getEffectiveBossElement(finalBoss, p2), 'fire');
  assert.equal(p2.arenaEffectId, 'lava_hazards');
  assert.equal(getEffectiveBossResistances(finalBoss, p2).fire, 0.65);
  assert.equal(getEffectiveBossResistances(finalBoss, p2).water, -0.25);

  // Phase 3 (60%-40%): Water + water_currents
  const p3 = evaluateBossPhase(finalBoss, 2160, 3600);
  assert.equal(p3.phaseNumber, 3);
  assert.equal(getEffectiveBossElement(finalBoss, p3), 'water');
  assert.equal(p3.arenaEffectId, 'water_currents');
  assert.equal(getEffectiveBossResistances(finalBoss, p3).water, 0.65);
  assert.equal(getEffectiveBossResistances(finalBoss, p3).earth, -0.25);

  // Phase 4 (40%-20%): Air + shifting_winds
  const p4 = evaluateBossPhase(finalBoss, 1440, 3600);
  assert.equal(p4.phaseNumber, 4);
  assert.equal(getEffectiveBossElement(finalBoss, p4), 'air');
  assert.equal(p4.arenaEffectId, 'shifting_winds');
  assert.equal(getEffectiveBossResistances(finalBoss, p4).air, 0.65);
  assert.equal(getEffectiveBossResistances(finalBoss, p4).fire, -0.25);

  // Phase 5 (20%-0%): Ancient Balance (+25% all elements, prismatic_barrage + balance_nova)
  const p5 = evaluateBossPhase(finalBoss, 720, 3600);
  assert.equal(p5.phaseNumber, 5);
  assert.equal(getEffectiveBossElement(finalBoss, p5), 'balance');
  const p5Res = getEffectiveBossResistances(finalBoss, p5);
  assert.deepEqual(p5Res, { fire: 0.25, water: 0.25, earth: 0.25, air: 0.25 });
  assert.ok(p5.attacks.includes('prismatic_barrage'));
  assert.ok(p5.attacks.includes('balance_nova'));

  // Guaranteed Mythic drops
  const loot = rollBossLoot(finalBoss, () => 0.5);
  assert.equal(loot.xp, 1000);
  assert.equal(loot.ancientTokens, 10);
  assert.ok(loot.copper >= 1500 && loot.copper <= 2000);
  assert.ok(loot.items.some((i) => i.itemId === 'balance_core' && i.count === 1));
  assert.ok(loot.items.some((i) => i.itemId === 'balance_guardian_trophy' && i.count === 1));
});

test('canSummonBoss enforces 4 Elemental Guardians prerequisite for Final Boss unless bypassed and allows any biome', () => {
  const finalBoss = getBossById(FINAL_BOSS_ID)!;

  // Missing prerequisites -> rejected
  const blocked = canSummonBoss(finalBoss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: ['fire_guardian', 'water_guardian'],
    hasSummonItem: true,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'missing_prerequisites');
  assert.deepEqual(getMissingElementalGuardianNames(['fire_guardian', 'water_guardian']), [
    'Toprak Muhafızı',
    'Hava Muhafızı',
  ]);

  // All 4 Elemental Guardians defeated -> allowed in any biome
  const allowed = canSummonBoss(finalBoss, {
    isAnyBossActive: false,
    currentBiome: 'fire_volcanic',
    defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
    hasSummonItem: true,
  });
  assert.equal(allowed.ok, true);

  // DevTools bypass skips prerequisite check
  const bypassed = canSummonBoss(finalBoss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: [],
    hasSummonItem: true,
    bypassPrerequisiteCheck: true,
  });
  assert.equal(bypassed.ok, true);
});

test('Phase 8.2 BossRegistry exposes 4 Ancient Echoes endgame bosses with unique Echo attack patterns, enhanced arena effects, and guaranteed rewards', () => {
  const echoes = getEchoBosses();
  assert.equal(echoes.length, 4);
  assert.deepEqual(
    echoes.map((e) => e.id),
    [...ECHO_BOSS_IDS]
  );

  const echoFire = getBossById('echo_fire_guardian')!;
  const echoWater = getBossById('echo_water_guardian')!;
  const echoEarth = getBossById('echo_earth_guardian')!;
  const echoAir = getBossById('echo_air_guardian')!;
  assert.ok(echoFire && echoWater && echoEarth && echoAir);

  // Verify Echo tier, repeatablity, new attack patterns & arena effects
  assert.equal(echoFire.tier, 'echo');
  assert.equal(echoFire.repeatable, true);
  assert.ok(echoFire.phases[0]?.attacks.includes('echo_meteor_cross'));
  assert.equal(echoFire.phases[1]?.arenaEffectId, 'echo_inferno_floor');
  assert.ok(BOSS_ARENA_EFFECT_META.echo_inferno_floor);

  assert.equal(echoWater.tier, 'echo');
  assert.ok(echoWater.phases[0]?.attacks.includes('echo_maelstrom_ring'));
  assert.equal(echoWater.phases[1]?.arenaEffectId, 'echo_abyssal_surge');
  assert.ok(BOSS_ARENA_EFFECT_META.echo_abyssal_surge);

  assert.equal(echoEarth.tier, 'echo');
  assert.equal(echoEarth.stats.defense, 52);
  assert.equal(echoEarth.phases[1]?.defenseOverride, 20);
  assert.equal(getEffectiveBossDefense(echoEarth, echoEarth.phases[0]!), 52);
  assert.equal(getEffectiveBossDefense(echoEarth, echoEarth.phases[1]!), 20);
  assert.ok(echoEarth.phases[0]?.attacks.includes('echo_tectonic_barrage'));
  assert.equal(echoEarth.phases[1]?.arenaEffectId, 'echo_quake_shatter');
  assert.ok(BOSS_ARENA_EFFECT_META.echo_quake_shatter);

  assert.equal(echoAir.tier, 'echo');
  assert.ok(echoAir.phases[0]?.attacks.includes('echo_tempest_spiral'));
  assert.equal(echoAir.phases[1]?.arenaEffectId, 'echo_cyclone_gale');
  assert.ok(BOSS_ARENA_EFFECT_META.echo_cyclone_gale);

  // Guaranteed Echo Shard (2-3) + Echo Trophy x1 + 750 XP + 6 Ancient Tokens
  for (const echo of echoes) {
    assert.equal(echo.summonItemId, 'echo_resonator');
    assert.equal(echo.xpReward, 750);
    assert.equal(echo.ancientTokenDrop, 6);
    const minLoot = rollBossLoot(echo, () => 0);
    const maxLoot = rollBossLoot(echo, () => 0.999);
    const minShards = minLoot.items.find((i) => i.itemId === 'echo_shard');
    const maxShards = maxLoot.items.find((i) => i.itemId === 'echo_shard');
    assert.equal(minShards?.count, 2);
    assert.equal(maxShards?.count, 3);
    assert.ok(minLoot.items.some((i) => i.itemId.startsWith('echo_') && i.itemId.endsWith('_trophy') && i.count === 1));
  }
});

test('Phase 8.2 canSummonBoss gates Ancient Echoes behind Final Boss / ancient_echoes_unlocked with exact Turkish warning and resolves biome context', () => {
  const echoFire = getBossById('echo_fire_guardian')!;

  // Blocked before Final Boss / flag
  assert.equal(hasAncientEchoesUnlocked([], []), false);
  const blocked = canSummonBoss(echoFire, {
    isAnyBossActive: false,
    currentBiome: 'fire_volcanic',
    currentLayer: 'surface',
    defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
    worldFlags: [],
    hasSummonItem: true,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'missing_prerequisites');
  assert.equal(blocked.message, 'Kadim Yankılar yalnızca Final Boss yenildikten sonra uyanır!');

  // Allowed once ancient_echoes_unlocked flag is present
  assert.equal(hasAncientEchoesUnlocked([ANCIENT_ECHOES_UNLOCKED_FLAG], []), true);
  const allowedByFlag = canSummonBoss(echoFire, {
    isAnyBossActive: false,
    currentBiome: 'fire_volcanic',
    currentLayer: 'surface',
    defeatedBossIds: [],
    worldFlags: [ANCIENT_ECHOES_UNLOCKED_FLAG],
    hasSummonItem: true,
  });
  assert.equal(allowedByFlag.ok, true);

  // Allowed once Final Boss is defeated
  assert.equal(hasAncientEchoesUnlocked([], [FINAL_BOSS_ID]), true);
  const allowedByFinal = canSummonBoss(echoFire, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'lava_world',
    defeatedBossIds: [FINAL_BOSS_ID],
    worldFlags: [],
    hasSummonItem: true,
  });
  assert.equal(allowedByFinal.ok, true);

  // Biome & layer resolution for echo_resonator
  assert.equal(resolveEchoBossForContext('fire_volcanic', 'surface'), 'echo_fire_guardian');
  assert.equal(resolveEchoBossForContext('starter_forest', 'lava_world'), 'echo_fire_guardian');
  assert.equal(resolveEchoBossForContext('water_coast', 'surface'), 'echo_water_guardian');
  assert.equal(resolveEchoBossForContext('earth_highlands', 'surface'), 'echo_earth_guardian');
  assert.equal(resolveEchoBossForContext('starter_forest', 'deep_caverns'), 'echo_earth_guardian');
  assert.equal(resolveEchoBossForContext('air_sky', 'surface'), 'echo_air_guardian');
  assert.equal(resolveEchoBossForContext('starter_forest', 'sky'), 'echo_air_guardian');
  assert.equal(resolveEchoBossForContext('starter_forest', 'surface'), null);

  assert.equal(getDefeatedEchoCount(['ancient_root_guardian', 'echo_fire_guardian', 'echo_air_guardian']), 2);
  assert.equal(getDefeatedEchoCount([...ECHO_BOSS_IDS]), 4);
});

test('v1.6.1 Frost Lord is an optional 2-phase Frost boss that does NOT affect Final Boss or Elemental Guardian progression', () => {
  const frostLord = getBossById('frost_lord');
  assert.ok(frostLord, 'frost_lord must exist in BossRegistry');
  assert.equal(frostLord.tier, 'optional');
  assert.equal(frostLord.name, 'Ayaz Lordu');
  assert.equal(frostLord.biomeTag, 'frost_glacier');
  assert.equal(frostLord.summonItemId, 'frost_seal');
  assert.equal(getBossBySummonItemId('frost_seal')?.id, 'frost_lord');
  assert.equal(frostLord.stats.maxHealth, 2300);
  assert.equal(frostLord.stats.resistances.frost, 0.75);
  assert.equal(frostLord.stats.resistances.fire, -0.25);

  // Phase 1 (>55%) -> Phase 2 (<=55%) with blizzard_chill arena effect and glacial_nova
  assert.deepEqual(getBossPhaseThresholds(frostLord), [0.55]);
  const p1 = evaluateBossPhase(frostLord, 1600, 2300);
  assert.equal(p1.phaseNumber, 1);
  assert.equal(p1.arenaEffectId, undefined);
  const p2 = evaluateBossPhase(frostLord, 1200, 2300);
  assert.equal(p2.phaseNumber, 2);
  assert.equal(p2.arenaEffectId, 'blizzard_chill');
  assert.ok(p2.attacks.includes('glacial_nova'));

  // Summon allowed in frost_glacier, rejected in starter_forest with exact Turkish guidance, allowed via Kadim Sunak bypass
  const okGlacier = canSummonBoss(frostLord, {
    isAnyBossActive: false,
    currentBiome: 'frost_glacier',
    currentLayer: 'surface',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(okGlacier.ok, true);

  const wrongBiome = canSummonBoss(frostLord, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'surface',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(wrongBiome.ok, false);
  assert.equal(wrongBiome.reason, 'wrong_biome');
  assert.equal(
    wrongBiome.message,
    'Ayaz Lordu yalnızca Buzul Vadisinde veya Kadim Sunak üzerinde çağrılabilir!'
  );

  const okAltar = canSummonBoss(frostLord, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'surface',
    defeatedBossIds: [],
    hasSummonItem: true,
    bypassBiomeCheck: true,
  });
  assert.equal(okAltar.ok, true);

  // Frost Lord MUST NOT alter ELEMENTAL_GUARDIAN_IDS or Final Boss prerequisites
  assert.equal(ELEMENTAL_GUARDIAN_IDS.length, 4);
  assert.equal(hasAllElementalGuardiansDefeated(['frost_lord']), false);
  assert.equal(hasAllElementalGuardiansDefeated([...ELEMENTAL_GUARDIAN_IDS]), true);
  const finalBoss = getBossById(FINAL_BOSS_ID);
  assert.ok(finalBoss);
  const finalWithoutFrost = canSummonBoss(finalBoss, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
    hasSummonItem: true,
  });
  assert.equal(finalWithoutFrost.ok, true);

  // Guaranteed Frost Core + Frost Lord Trophy drops
  const loot = rollBossLoot(frostLord, () => 0.5);
  assert.equal(loot.xp, 500);
  assert.equal(loot.ancientTokens, 5);
  assert.ok(loot.items.some((i) => i.itemId === 'frost_core' && i.count === 1));
  assert.ok(loot.items.some((i) => i.itemId === 'frost_lord_trophy' && i.count === 1));
});

test('v1.8.1 Storm Titan is an optional 2-phase Lightning boss that does NOT affect Final Boss or Elemental Guardian progression', () => {
  const stormTitan = getBossById('storm_titan');
  assert.ok(stormTitan, 'storm_titan must exist in BossRegistry');
  assert.equal(stormTitan.tier, 'optional');
  assert.equal(stormTitan.name, 'Fırtına Titanı');
  assert.equal(stormTitan.title, 'Göklerin Hâkimi');
  assert.equal(stormTitan.biomeTag, 'storm_peaks');
  assert.equal(stormTitan.summonItemId, 'storm_seal');
  assert.equal(getBossBySummonItemId('storm_seal')?.id, 'storm_titan');
  assert.equal(stormTitan.stats.maxHealth, 2500);
  assert.equal(stormTitan.stats.resistances.lightning, 0.75);
  assert.equal(stormTitan.stats.resistances.earth, -0.25);

  // Phase 1 (>55%) -> Phase 2 (<=55%) with supercell_storm arena effect and titan_overload_nova
  assert.deepEqual(getBossPhaseThresholds(stormTitan), [0.55]);
  const p1 = evaluateBossPhase(stormTitan, 1800, 2500);
  assert.equal(p1.phaseNumber, 1);
  assert.equal(p1.arenaEffectId, undefined);
  const p2 = evaluateBossPhase(stormTitan, 1300, 2500);
  assert.equal(p2.phaseNumber, 2);
  assert.equal(p2.arenaEffectId, 'supercell_storm');
  assert.ok(BOSS_ARENA_EFFECT_META.supercell_storm);
  assert.ok(p2.attacks.includes('titan_overload_nova'));

  // Summon allowed in storm_peaks or sky layer, rejected in starter_forest surface, allowed via Kadim Sunak bypass
  assert.equal(
    canSummonBoss(stormTitan, {
      isAnyBossActive: false,
      currentBiome: 'storm_peaks',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );
  assert.equal(
    canSummonBoss(stormTitan, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'sky',
      defeatedBossIds: [],
      hasSummonItem: true,
    }).ok,
    true
  );

  const wrongBiome = canSummonBoss(stormTitan, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'surface',
    defeatedBossIds: [],
    hasSummonItem: true,
  });
  assert.equal(wrongBiome.ok, false);
  assert.equal(wrongBiome.reason, 'wrong_biome');
  assert.ok(wrongBiome.message?.includes('Fırtına Titanı'));

  assert.equal(
    canSummonBoss(stormTitan, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      currentLayer: 'surface',
      defeatedBossIds: [],
      hasSummonItem: true,
      bypassBiomeCheck: true,
    }).ok,
    true
  );

  // Storm Titan MUST NOT gate ELEMENTAL_GUARDIAN_IDS or Final Boss prerequisites
  assert.equal(ELEMENTAL_GUARDIAN_IDS.length, 4);
  assert.equal(hasAllElementalGuardiansDefeated(['storm_titan']), false);
  assert.equal(hasAllElementalGuardiansDefeated([...ELEMENTAL_GUARDIAN_IDS]), true);
  const finalBoss = getBossById(FINAL_BOSS_ID);
  assert.ok(finalBoss);
  assert.equal(
    canSummonBoss(finalBoss, {
      isAnyBossActive: false,
      currentBiome: 'starter_forest',
      defeatedBossIds: [...ELEMENTAL_GUARDIAN_IDS],
      hasSummonItem: true,
    }).ok,
    true
  );

  // Guaranteed Storm Core + Storm Titan Trophy drops
  const loot = rollBossLoot(stormTitan, () => 0.5);
  assert.equal(loot.xp, 550);
  assert.equal(loot.ancientTokens, 5);
  assert.ok(loot.items.some((i) => i.itemId === 'storm_core' && i.count === 1));
  assert.ok(loot.items.some((i) => i.itemId === 'storm_titan_trophy' && i.count === 1));
});

test('v3.6.3 All 15 bosses feature ~2.0x HP curve, upgraded defenses, anti-kiting patterns, and accelerated Phase 2+ cooldowns', () => {
  const expectedHp: Record<string, number> = {
    ancient_root_guardian: 1300,
    air_guardian: 1760,
    water_guardian: 1840,
    fire_guardian: 1900,
    earth_guardian: 2200,
    frost_lord: 2300,
    storm_titan: 2500,
    echo_air_guardian: 2900,
    echo_water_guardian: 3000,
    echo_fire_guardian: 3100,
    void_eye_devourer: 4600,
    crimson_pharaoh: 5000,
    echo_earth_guardian: 3500,
    lord_of_ancient_balance: 3600,
    abyss_sovereign: 5800,
  };
  const all = getAllBosses();
  assert.equal(all.length, 15);
  for (const boss of all) {
    assert.equal(boss.stats.maxHealth, expectedHp[boss.id], `Unexpected HP for ${boss.id}`);
    assert.ok(boss.stats.defense >= 18, `Boss ${boss.id} defense must be >= 18`);
    const lastPhase = boss.phases[boss.phases.length - 1];
    assert.ok(
      lastPhase && lastPhase.cooldownMultiplier <= 0.78,
      `Boss ${boss.id} final phase cooldownMultiplier must be <= 0.78`
    );
  }
  const root = getBossById('ancient_root_guardian')!;
  assert.ok(root.phases[0]?.attacks.includes('thorn_volley'));
  assert.ok(root.phases[1]?.attacks.includes('boss_lunge'));
  assert.ok((root.phases[1]?.cooldownMultiplier ?? 1) <= 0.78);
});

test('v3.7.2 Terraria-level boss navigation phases through terrain when stalled >= 1.1s or player kites > 260px, plus lead aim, chained lunges & enrage', () => {
  // 1. Hitting a wall while grounded triggers auto high-jump
  const jumpNav = resolveBossNavigation({
    bossX: 100,
    bossY: 200,
    playerX: 200,
    playerY: 200,
    hitWall: true,
    grounded: true,
    stunned: false,
    isPendingAttack: false,
    isAerial: false,
    moveSpeedPx: 70,
    speedMultiplier: 1,
    stallTimeMs: 200,
    phaseThroughTerrain: false,
    lastProgressDistPx: 100,
    dtMs: 16,
  });
  assert.equal(jumpNav.shouldHighJump, true);
  assert.equal(jumpNav.ignoreSolidCollision, false);

  // 2. Stalled >= 1100ms engages phaseThroughTerrain ghost chase
  const stallPhase = resolveBossNavigation({
    bossX: 100,
    bossY: 200,
    playerX: 240,
    playerY: 160,
    hitWall: true,
    grounded: true,
    stunned: false,
    isPendingAttack: false,
    isAerial: false,
    moveSpeedPx: 70,
    speedMultiplier: 1,
    stallTimeMs: 1120,
    phaseThroughTerrain: false,
    lastProgressDistPx: 145,
    dtMs: 16,
  });
  assert.equal(stallPhase.nextPhaseThroughTerrain, true);
  assert.equal(stallPhase.ignoreSolidCollision, true);
  assert.ok(stallPhase.targetVx > 0);
  assert.ok((stallPhase.targetVy ?? 0) < 0);

  // 3. Player kiting > 260px engages phaseThroughTerrain; closing within <= 130px releases it
  const kitePhase = resolveBossNavigation({
    bossX: 0,
    bossY: 200,
    playerX: 300,
    playerY: 200,
    hitWall: false,
    grounded: true,
    stunned: false,
    isPendingAttack: false,
    isAerial: false,
    moveSpeedPx: 70,
    speedMultiplier: 1,
    stallTimeMs: 0,
    phaseThroughTerrain: false,
    lastProgressDistPx: 300,
    dtMs: 16,
  });
  assert.equal(kitePhase.nextPhaseThroughTerrain, true);
  const releasePhase = resolveBossNavigation({
    bossX: 0,
    bossY: 200,
    playerX: 120,
    playerY: 200,
    hitWall: false,
    grounded: false,
    stunned: false,
    isPendingAttack: false,
    isAerial: false,
    moveSpeedPx: 70,
    speedMultiplier: 1,
    stallTimeMs: 400,
    phaseThroughTerrain: true,
    lastProgressDistPx: 140,
    dtMs: 16,
  });
  assert.equal(releasePhase.nextPhaseThroughTerrain, false);

  // 4. Predictive lead aim aims ahead of moving target
  const stationaryAngle = computePredictiveAimAngle({
    originX: 0,
    originY: 0,
    targetX: 200,
    targetY: 0,
    targetVx: 0,
    targetVy: 0,
    projectileSpeedPx: 240,
  });
  const movingUpAngle = computePredictiveAimAngle({
    originX: 0,
    originY: 0,
    targetX: 200,
    targetY: 0,
    targetVx: 0,
    targetVy: -200,
    projectileSpeedPx: 240,
  });
  assert.ok(movingUpAngle < stationaryAngle, 'Lead aim must angle ahead of vertical movement');

  // 5. Chained lunges (1-2 P1 / 2-3 P2+), 3-point eruption offsets, and Phase 2+ Enrage (<= 55% HP)
  assert.equal(getBossChainedLungeCount(1, false, 0), 1);
  assert.equal(getBossChainedLungeCount(1, false, 1), 2);
  assert.equal(getBossChainedLungeCount(2, true, 0), 2);
  assert.equal(getBossChainedLungeCount(2, true, 1), 3);
  assert.deepEqual(computeTrackingEruptionOffsets(38, 1), [-38, 0, 38]);
  assert.deepEqual(computeTrackingEruptionOffsets(38, -1), [38, 0, -38]);

  const calm = getBossEnrageMultipliers(900, 1300, 1.0, 1.0);
  assert.equal(calm.enraged, false);
  const enraged = getBossEnrageMultipliers(650, 1300, 0.9, 1.1);
  assert.equal(enraged.enraged, true);
  assert.ok(enraged.cooldownMultiplier <= 0.72);
  assert.ok(enraged.speedMultiplier >= 1.25);

  // 6. Ancient Root Guardian damage tuned to Terraria threat level while HP stays 1300
  const root = getBossById('ancient_root_guardian')!;
  assert.equal(root.stats.maxHealth, 1300);
  assert.equal(Math.round(root.stats.physicalDamage * 1.0), 65);
  assert.equal(root.stats.elementalDamage, 58);
});

test('v3.7.3: Anti-runaway boss speed/catchup, 1s one-way run intercept, path-blocking eruptions, Terraria damage/DEF scale, and off-hand torch symmetry', () => {
  // 1. All 15 bosses move faster than player base run speed (156 px/s)
  const bosses = getAllBosses();
  assert.equal(bosses.length, 15);
  for (const boss of bosses) {
    assert.ok(
      boss.stats.moveSpeed > PLAYER_BASE_RUN_SPEED_PX,
      `${boss.id} moveSpeed (${boss.stats.moveSpeed}) must exceed player run speed (${PLAYER_BASE_RUN_SPEED_PX})`
    );
  }

  // 2. Dynamic catchup multiplier (1.0 <= 170px, 1.35x-1.75x > 170px)
  assert.equal(computeBossCatchupMultiplier(120, false), 1.0);
  assert.equal(computeBossCatchupMultiplier(170, true), 1.0);
  const starterFar = computeBossCatchupMultiplier(260, false);
  assert.ok(starterFar >= 1.35 && starterFar <= 1.75, `Expected 1.35..1.75, got ${starterFar}`);
  const highMax = computeBossCatchupMultiplier(900, true);
  assert.equal(highMax, 1.75);

  // 3. One-way run tracker triggers at >= 1000ms and intercepts 110-150px in front of player
  let dir: -1 | 0 | 1 = 0;
  let dur = 0;
  let triggered = false;
  for (let i = 0; i < 11; i += 1) {
    const step = updateOneWayRunTracker(dir, dur, 156, 100);
    dir = step.runDir;
    dur = step.runDurationMs;
    if (i < 9) {
      assert.equal(step.shouldIntercept, false);
    } else {
      triggered = step.shouldIntercept;
    }
  }
  assert.equal(triggered, true);

  const dashIntercept = computeBossInterceptTarget({
    playerX: 400,
    playerY: 200,
    runDir: 1,
    isHighTierTeleportBoss: false,
    worldWidthPx: 4000,
    urgencyRatio: 0.5,
  });
  assert.equal(dashIntercept.mode, 'dash_intercept');
  assert.ok(dashIntercept.leadPx >= 110 && dashIntercept.leadPx <= 150);
  assert.equal(dashIntercept.targetX, 400 + dashIntercept.leadPx);

  const teleportIntercept = computeBossInterceptTarget({
    playerX: 400,
    playerY: 200,
    runDir: -1,
    isHighTierTeleportBoss: true,
    worldWidthPx: 4000,
    urgencyRatio: 1,
  });
  assert.equal(teleportIntercept.mode, 'teleport_intercept');
  assert.equal(teleportIntercept.leadPx, 150);
  assert.equal(teleportIntercept.targetX, 250);

  // 4. Path-blocking eruption offsets ahead of moving player
  assert.deepEqual(computePathBlockingEruptionOffsets(150, 1, false), [40, 110, 180]);
  assert.deepEqual(computePathBlockingEruptionOffsets(-150, -1, false), [-40, -110, -180]);
  assert.deepEqual(computePathBlockingEruptionOffsets(150, 1, true), [-20, 40, 110, 180]);
  assert.deepEqual(computePathBlockingEruptionOffsets(0, 1, false), [-44, 0, 44]);

  // 5. Terraria damage lethality on unarmored Sv.1 player (150 HP, 0 DEF)
  const root = getBossById('ancient_root_guardian')!;
  const rootHeavy = Math.round(root.stats.physicalDamage * 1.2);
  assert.equal(root.stats.physicalDamage, 65);
  assert.equal(root.stats.elementalDamage, 58);
  assert.equal(rootHeavy, 78);
  assert.ok(rootHeavy * 2 >= 150, 'Root Guardian kills unarmored player in 2 heavy hits');
  assert.ok(root.stats.elementalDamage * 3 >= 150, 'Root Guardian kills unarmored player in 3 projectile hits');

  const echoFire = getBossById('echo_fire_guardian')!;
  assert.equal(echoFire.stats.defense, 50);
  assert.ok(echoFire.stats.physicalDamage >= 150, 'Echo Fire kills unarmored player in 1 hit');
  assert.ok(echoFire.stats.elementalDamage >= 150, 'Echo Fire elemental hit one-shots unarmored player');

  // 6. Terraria flat DEF mitigation on physical boss hits (early iron crossbow vs Echo Fire DEF 50)
  const earlyCrossbowChip = applyBossArmorMitigation(35, echoFire.stats.defense, 'physical');
  assert.ok(
    earlyCrossbowChip >= 1 && earlyCrossbowChip <= 6,
    `Expected chip dmg 1..6 against DEF 50, got ${earlyCrossbowChip}`
  );
  const endgameElemental = applyBossArmorMitigation(120, echoFire.stats.defense, 'water');
  assert.equal(endgameElemental, 120);

  // 7. Off-hand torch sits in the FRONT-side empty hand above player body/cape depth (20) symmetrically
  const rightTorch = resolveOffhandTorchPosition(1, false, 0);
  const leftTorch = resolveOffhandTorchPosition(-1, false, 0);
  assert.ok(OFFHAND_TORCH_FRONT_DEPTH > 20 && OFFHAND_TORCH_FRONT_DEPTH < 21);
  assert.equal(rightTorch.depth, OFFHAND_TORCH_FRONT_DEPTH);
  assert.ok(rightTorch.offsetX > 0, 'Facing right torch must be in front (+X)');
  assert.ok(rightTorch.rotationRad > 0, 'Facing right torch must tilt forward (+rad)');
  assert.equal(leftTorch.offsetX, -rightTorch.offsetX);
  assert.equal(leftTorch.rotationRad, -rightTorch.rotationRad);
  assert.equal(leftTorch.flameTipOffsetX, -rightTorch.flameTipOffsetX);
  assert.equal(leftTorch.offsetY, rightTorch.offsetY);
  // v3.8.0 tighter in-hand grip alignment (lowered ~6px, pulled closer ~3px)
  assert.equal(rightTorch.offsetX, 9);
  assert.equal(rightTorch.offsetY, -17);
  const mountedTorch = resolveOffhandTorchPosition(1, true, 0);
  assert.equal(mountedTorch.offsetX, 8);
  assert.equal(mountedTorch.offsetY, -18);
});

test('v4.2.1 Outer Realm bosses (void_eye_devourer & crimson_pharaoh): stats, barrier gating, AI intercept helpers, and Expert relics', () => {
  const voidEye = getBossById('void_eye_devourer');
  const pharaoh = getBossById('crimson_pharaoh');
  assert.ok(voidEye, 'void_eye_devourer must exist in BossRegistry');
  assert.ok(pharaoh, 'crimson_pharaoh must exist in BossRegistry');

  assert.equal(isOuterRealmBossId(voidEye.id), true);
  assert.equal(isOuterRealmBossId(pharaoh.id), true);
  assert.equal(isOuterRealmBossId('fire_guardian'), false);

  // Stats & Phase 2 tuning (v4.6.0 endgame power scale)
  assert.equal(voidEye.stats.maxHealth, 4600);
  assert.equal(voidEye.stats.defense, 50);
  assert.equal(voidEye.phases[1]?.maxHpRatio, 0.55);
  assert.equal(voidEye.phases[1]?.cooldownMultiplier, 0.72);
  assert.equal(voidEye.phases[1]?.arenaEffectId, 'astral_rift_enrage');
  assert.equal(getBossBySummonItemId('seal_void_eye')?.id, 'void_eye_devourer');

  assert.equal(pharaoh.stats.maxHealth, 5000);
  assert.equal(pharaoh.stats.defense, 54);
  assert.equal(pharaoh.phases[1]?.maxHpRatio, 0.55);
  assert.equal(pharaoh.phases[1]?.cooldownMultiplier, 0.72);
  assert.equal(pharaoh.phases[1]?.arenaEffectId, 'solar_wrath_halo');
  assert.equal(getBossBySummonItemId('seal_crimson_pharaoh')?.id, 'crimson_pharaoh');

  // Barrier gating: rejected when outerRealmsUnlocked is false, allowed when true in matching biome
  const blockedVoid = canSummonBoss(voidEye, {
    isAnyBossActive: false,
    currentBiome: 'void_rift',
    defeatedBossIds: [],
    hasSummonItem: true,
    outerRealmsUnlocked: false,
  });
  assert.equal(blockedVoid.ok, false);
  assert.equal(blockedVoid.reason, 'missing_prerequisites');

  const allowedVoid = canSummonBoss(voidEye, {
    isAnyBossActive: false,
    currentBiome: 'void_rift',
    defeatedBossIds: [],
    hasSummonItem: true,
    outerRealmsUnlocked: true,
  });
  assert.equal(allowedVoid.ok, true);

  const wrongBiomePharaoh = canSummonBoss(pharaoh, {
    isAnyBossActive: false,
    currentBiome: 'void_rift',
    defeatedBossIds: [],
    hasSummonItem: true,
    outerRealmsUnlocked: true,
  });
  assert.equal(wrongBiomePharaoh.ok, false);
  assert.equal(wrongBiomePharaoh.reason, 'wrong_biome');

  const allowedPharaoh = canSummonBoss(pharaoh, {
    isAnyBossActive: false,
    currentBiome: 'crimson_ruins',
    defeatedBossIds: [],
    hasSummonItem: true,
    outerRealmsUnlocked: true,
  });
  assert.equal(allowedPharaoh.ok, true);

  // Expert relics drop ONLY in expert/master, never in normal
  assert.equal(getExpertBossAccessoryId('void_eye_devourer'), 'acc_expert_void_iris');
  assert.equal(getExpertBossAccessoryId('crimson_pharaoh'), 'acc_expert_solar_crown');

  const normalVoidLoot = rollBossLoot(voidEye, () => 0.1, 'normal');
  assert.equal(
    normalVoidLoot.items.some((i) => i.itemId === 'acc_expert_void_iris'),
    false
  );
  assert.ok(normalVoidLoot.items.some((i) => i.itemId === 'trophy_void_eye'));
  assert.ok(normalVoidLoot.items.some((i) => i.itemId === 'staff_void_singularity'));

  const expertVoidLoot = rollBossLoot(voidEye, () => 0.1, 'expert');
  assert.ok(
    expertVoidLoot.items.some(
      (i) => i.itemId === 'acc_expert_void_iris' && i.rarity === 'legendary'
    )
  );

  const normalPharaohLoot = rollBossLoot(pharaoh, () => 0.1, 'normal');
  assert.equal(
    normalPharaohLoot.items.some((i) => i.itemId === 'acc_expert_solar_crown'),
    false
  );
  assert.ok(normalPharaohLoot.items.some((i) => i.itemId === 'trophy_crimson_pharaoh'));
  assert.ok(normalPharaohLoot.items.some((i) => i.itemId === 'blade_solar_eclipse'));

  const expertPharaohLoot = rollBossLoot(pharaoh, () => 0.1, 'expert');
  assert.ok(
    expertPharaohLoot.items.some(
      (i) => i.itemId === 'acc_expert_solar_crown' && i.rarity === 'legendary'
    )
  );

  // AI intercept helpers
  const blinkRight = computeVoidBlinkInterceptPos(1000, 300, 156, 1, 8000, 2000);
  assert.ok(blinkRight.leadPx >= 120 && blinkRight.leadPx <= 160);
  assert.equal(blinkRight.x, 1000 + blinkRight.leadPx);

  const blinkLeft = computeVoidBlinkInterceptPos(1000, 300, -156, 1, 8000, 2000);
  assert.ok(blinkLeft.leadPx >= 120 && blinkLeft.leadPx <= 160);
  assert.equal(blinkLeft.x, 1000 - blinkLeft.leadPx);

  const solarMoving = computeSolarPillarLineOffsets(150, 1);
  assert.equal(solarMoving.length, 4);
  assert.ok(solarMoving.every((off) => off > 0));
  const solarStationary = computeSolarPillarLineOffsets(0, 1);
  assert.equal(solarStationary.length, 4);

  // selectNextBossAttack respects canSummonMinions: false for void_wisp_summon
  const voidPhase2 = voidEye.phases[1];
  assert.ok(voidPhase2);
  for (let i = 0; i < 20; i += 1) {
    const picked = selectNextBossAttack(voidPhase2, null, {
      canSummonMinions: false,
      randomFn: () => i / 20,
    });
    assert.notEqual(picked, 'void_wisp_summon');
  }
});

test('v4.3.0 Kara Uçurum Hükümdarı (15th Boss): lava_world summon rules, guaranteed legendary greatsword & Expert relic, and Phase 2 wisp minion cap', () => {
  const sovereign = getBossById('abyss_sovereign');
  assert.ok(sovereign, 'Expected abyss_sovereign in BossRegistry');
  assert.equal(sovereign.name, 'Kara Uçurum Hükümdarı');
  assert.equal(getBossBySummonItemId('seal_abyss_sovereign')?.id, 'abyss_sovereign');
  assert.equal(sovereign.stats.maxHealth, 5800);
  assert.equal(sovereign.stats.defense, 60);
  assert.equal(sovereign.phases[1]?.arenaEffectId, 'abyss_sovereign_domain');

  const blockedSurface = canSummonBoss(sovereign, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'surface',
    outerRealmsUnlocked: true,
    hasSummonItem: true,
    defeatedBossIds: [],
  });
  assert.equal(blockedSurface.ok, false);
  assert.equal(blockedSurface.reason, 'wrong_biome');

  const blockedLocked = canSummonBoss(sovereign, {
    isAnyBossActive: false,
    currentBiome: 'starter_forest',
    currentLayer: 'lava_world',
    outerRealmsUnlocked: false,
    hasSummonItem: true,
    defeatedBossIds: [],
  });
  assert.equal(blockedLocked.ok, false);
  assert.equal(blockedLocked.reason, 'missing_prerequisites');

  const allowedAbyss = canSummonBoss(sovereign, {
    isAnyBossActive: false,
    currentBiome: 'void_rift',
    currentLayer: 'lava_world',
    outerRealmsUnlocked: true,
    hasSummonItem: true,
    defeatedBossIds: [],
  });
  assert.equal(allowedAbyss.ok, true);

  // Normal vs Expert loot (Expert awards legendary acc_expert_abyss_heart)
  const normalLoot = rollBossLoot(sovereign, () => 0.1, 'normal');
  assert.ok(normalLoot.items.some((i) => i.itemId === 'trophy_abyss_sovereign'));
  assert.ok(normalLoot.items.some((i) => i.itemId === 'greatsword_abyss_rend'));
  assert.equal(
    normalLoot.items.some((i) => i.itemId === 'acc_expert_abyss_heart'),
    false
  );

  const expertLoot = rollBossLoot(sovereign, () => 0.1, 'expert');
  assert.ok(
    expertLoot.items.some(
      (i) => i.itemId === 'acc_expert_abyss_heart' && i.rarity === 'legendary'
    )
  );

  // Phase 2 skips abyss_wisp_summon when canSummonMinions is false
  const p2 = sovereign.phases[1];
  assert.ok(p2);
  for (let i = 0; i < 20; i += 1) {
    const picked = selectNextBossAttack(p2, null, {
      canSummonMinions: false,
      randomFn: () => i / 20,
    });
    assert.notEqual(picked, 'abyss_wisp_summon');
  }
});





