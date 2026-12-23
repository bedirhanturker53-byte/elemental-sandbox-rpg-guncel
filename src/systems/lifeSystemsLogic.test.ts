import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import { CharacterStatsSystem } from './CharacterStatsSystem';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import { createEmptyEquipmentState } from './InventorySystem';
import {
  addMasteryXp,
  aggregateActiveFoodBuffs,
  ALL_PROFESSION_IDS,
  applyMealBuff,
  calculateSleepTimeAdvance,
  canSleepInBed,
  createDefaultMasteries,
  createDefaultMasteryState,
  formatMealBuffSummaryLines,
  getCookingDurationMultiplier,
  getProfessionTooltipInfo,
  normalizeLifeSystemsSaveData,
  tickActiveFoodBuffs,
  tickActiveMealBuff,
  upsertActiveFoodBuff,
  xpForNextMasteryLevel,
} from './lifeSystemsLogic';
import { ProfessionMasterySystem } from './ProfessionMasterySystem';

test('Profession mastery XP curve matches floor(50 * level^1.3) and levels up independently of Character XP', () => {
  assert.equal(xpForNextMasteryLevel(1), 50);
  assert.equal(xpForNextMasteryLevel(2), Math.floor(50 * Math.pow(2, 1.3)));
  assert.equal(xpForNextMasteryLevel(5), Math.floor(50 * Math.pow(5, 1.3)));

  const start = createDefaultMasteryState('farming');
  const res = addMasteryXp(start, 200);
  // Lv1 requires 50 (rem 150) -> Lv2 requires 123 (rem 27) -> Lv3 with 27 XP
  assert.equal(res.levelsGained, 2);
  assert.equal(res.nextState.level, 3);
  assert.equal(res.nextState.xp, 200 - xpForNextMasteryLevel(1) - xpForNextMasteryLevel(2));

  // Verify independence from CharacterStatsSystem
  const charStats = new CharacterStatsSystem(createEmptyEquipmentState());
  const masteries = new ProfessionMasterySystem();

  const farmOutcome = masteries.grantXp('farming', 60);
  const cookOutcome = masteries.grantXp('cooking', 180);

  assert.equal(farmOutcome.levelsGained, 1);
  assert.equal(cookOutcome.levelsGained, 2);
  assert.equal(masteries.getLevel('farming'), 2);
  assert.equal(masteries.getLevel('cooking'), 3);
  assert.equal(masteries.getLevel('fishing'), 1);
  assert.equal(masteries.getLevel('husbandry'), 1);

  // Character XP & Level remain untouched
  assert.equal(charStats.getLevel(), 1);
  assert.equal(charStats.getXp(), 0);
});

test('applyMealBuff replaces previous active meal, extends duration with Cooking mastery, and applies/reverts CharacterStats bonuses cleanly', () => {
  const bread = getItemById('baked_bread');
  const stew = getItemById('vegetable_stew');
  const spicy = getItemById('spicy_fire_stew');
  const ration = getItemById('explorer_ration');
  assert.ok(bread && stew && spicy && ration);

  // Cooking Lv 1 -> 1.0x duration; Cooking Lv 4 -> 1.3x duration
  assert.equal(getCookingDurationMultiplier(1), 1);
  assert.equal(getCookingDurationMultiplier(4), 1.3);

  const breadRes = applyMealBuff(bread, 1);
  assert.ok(breadRes);
  assert.equal(breadRes.healHp, bread.mealHealHp);
  assert.equal(breadRes.buff.durationMs, bread.mealDurationMs);

  const stewRes = applyMealBuff(stew, 4);
  assert.ok(stewRes);
  assert.equal(stewRes.buff.itemId, 'vegetable_stew');
  assert.equal(stewRes.buff.durationMs, Math.round((stew.mealDurationMs ?? 0) * 1.3));
  assert.equal(stewRes.buff.defenseBonus, 6);

  // Apply meal buff to derived character stats -> defense & move speed increase
  const emptyEq = createEmptyEquipmentState();
  const baseDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEq, null);
  const stewDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEq, stewRes.buff);
  assert.equal(stewDerived.defense, baseDerived.defense + 6);

  const spicyRes = applyMealBuff(spicy, 1);
  assert.ok(spicyRes);
  assert.equal(spicyRes.buff.fireDamageBonus, 0.15);
  const spicyDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEq, spicyRes.buff);
  assert.ok(spicyDerived.moveSpeedMultiplier > baseDerived.moveSpeedMultiplier);

  const rationRes = applyMealBuff(ration, 1);
  assert.ok(rationRes);
  assert.equal(rationRes.buff.miningSpeedBonus, 0.25);

  // Tick down to expiry -> returns null and derived stats revert cleanly
  const tickedMid = tickActiveMealBuff(stewRes.buff, 5000);
  assert.ok(tickedMid && tickedMid.remainingMs === stewRes.buff.remainingMs - 5000);

  const expired = tickActiveMealBuff(tickedMid, stewRes.buff.durationMs + 1000);
  assert.equal(expired, null);

  const revertedDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEq, expired);
  assert.equal(revertedDerived.defense, baseDerived.defense);
  assert.equal(revertedDerived.moveSpeedMultiplier, baseDerived.moveSpeedMultiplier);
});

test('canSleepInBed blocks sleeping during active boss fight, Blood Night, or when dead', () => {
  const normal = canSleepInBed(false, null, true);
  assert.equal(normal.allowed, true);
  assert.equal(normal.reason, null);

  const storm = canSleepInBed(false, 'elemental_storm', true);
  assert.equal(storm.allowed, true);

  const boss = canSleepInBed(true, null, true);
  assert.equal(boss.allowed, false);
  assert.ok(boss.reason && boss.reason.includes('boss'));

  const bloodNight = canSleepInBed(false, 'blood_night', true);
  assert.equal(bloodNight.allowed, false);
  assert.ok(bloodNight.reason && bloodNight.reason.includes('Kanlı Gece'));

  const dead = canSleepInBed(false, null, false);
  assert.equal(dead.allowed, false);
});

test('calculateSleepTimeAdvance skips night to 06:00 morning and advances daytime by +240 minutes', () => {
  // Night 22:00 (1320) -> Day + 1, 06:00 (360), +480 minutes
  const nightSleep = calculateSleepTimeAdvance(2, 22 * 60);
  assert.equal(nightSleep.nextDay, 3);
  assert.equal(nightSleep.nextMinuteOfDay, 6 * 60);
  assert.equal(nightSleep.minutesAdvanced, 480);
  assert.equal(nightSleep.sleptUntilMorning, true);

  // Early morning 02:00 (120) -> Same day, 06:00 (360), +240 minutes
  const lateNightSleep = calculateSleepTimeAdvance(3, 2 * 60);
  assert.equal(lateNightSleep.nextDay, 3);
  assert.equal(lateNightSleep.nextMinuteOfDay, 6 * 60);
  assert.equal(lateNightSleep.minutesAdvanced, 240);
  assert.equal(lateNightSleep.sleptUntilMorning, true);

  // Daytime 10:00 (600) -> Same day, 14:00 (840), +240 minutes
  const dayNap = calculateSleepTimeAdvance(3, 10 * 60);
  assert.equal(dayNap.nextDay, 3);
  assert.equal(dayNap.nextMinuteOfDay, 14 * 60);
  assert.equal(dayNap.minutesAdvanced, 240);
  assert.equal(dayNap.sleptUntilMorning, false);
});

test('normalizeLifeSystemsSaveData produces clean defaults for legacy saves and sanitizes partial data', () => {
  const legacy = normalizeLifeSystemsSaveData(undefined);
  assert.deepEqual(legacy.crops, []);
  assert.equal(legacy.respawnTile, null);
  assert.equal(legacy.activeMealBuff, null);
  for (const id of ALL_PROFESSION_IDS) {
    assert.equal(legacy.masteries[id].level, 1);
    assert.equal(legacy.masteries[id].xp, 0);
  }

  const defaults = createDefaultMasteries();
  const normalized = normalizeLifeSystemsSaveData({
    respawnTile: { x: 805.7, y: 120.2 },
    activeMealBuff: {
      itemId: 'baked_bread',
      name: 'Fırın Ekmeği',
      remainingMs: 999999,
      durationMs: 180000,
      hpRegenPerSec: 1.5,
    },
    masteries: {
      ...defaults,
      farming: { id: 'farming', level: 4, xp: 25, xpToNextLevel: 10 },
    },
  });

  assert.deepEqual(normalized.respawnTile, { x: 805, y: 120 });
  assert.equal(normalized.activeMealBuff?.remainingMs, 180000);
  assert.equal(normalized.masteries.farming.level, 4);
  assert.equal(normalized.masteries.farming.xpToNextLevel, xpForNextMasteryLevel(4));
  assert.equal(normalized.masteries.cooking.level, 1);
  assert.equal(normalized.masteries.blacksmithing.level, 1);
  assert.equal(ALL_PROFESSION_IDS.length, 5);
  assert.ok(ALL_PROFESSION_IDS.includes('blacksmithing'));

  const bsMasteries = new ProfessionMasterySystem();
  const bsRes = bsMasteries.grantXp('blacksmithing', 75);
  assert.equal(bsRes.levelsGained, 1);
  assert.equal(bsMasteries.getLevel('blacksmithing'), 2);
});

test('v3.7.0 getProfessionTooltipInfo returns live Current Effect, XP Source, and Next Level Bonus for all 5 professions', () => {
  for (const id of ALL_PROFESSION_IDS) {
    const lv1 = getProfessionTooltipInfo(id, 1);
    const lv5 = getProfessionTooltipInfo(id, 5);
    assert.ok(lv1.name.length > 0);
    assert.ok(lv1.currentEffect.length > 0);
    assert.ok(lv1.xpSource.length > 0);
    assert.ok(lv1.nextLevelBonus.length > 0);
    assert.notEqual(lv1.currentEffect, lv5.currentEffect, `Expected Lv5 ${id} effect to advance beyond Lv1`);
  }

  const cookingLv4 = getProfessionTooltipInfo('cooking', 4);
  assert.ok(cookingLv4.currentEffect.includes('%30'), `Expected +30% meal duration at Lv4, got ${cookingLv4.currentEffect}`);

  const smithLv5 = getProfessionTooltipInfo('blacksmithing', 5);
  assert.ok(smithLv5.currentEffect.includes('%16'), `Expected 16% reforge discount at Lv5, got ${smithLv5.currentEffect}`);
});

test('v3.9.0 Boss-Prep Meals grant exact timed bonuses and aggregate cleanly into multi-buff HUD bar + DerivedCharacterStats', () => {
  const carp = getItemById('meal_grilled_carp');
  const frostStew = getItemById('meal_frost_stew');
  const caveSkewer = getItemById('meal_cave_skewer');
  const skyFeast = getItemById('meal_sky_feast');
  assert.ok(carp && frostStew && caveSkewer && skyFeast);

  const b1 = applyMealBuff(carp, 1)!;
  const b2 = applyMealBuff(frostStew, 1)!;
  const b3 = applyMealBuff(caveSkewer, 1)!;
  const b4 = applyMealBuff(skyFeast, 1)!;

  assert.equal(b1.buff.durationMs, 180_000);
  assert.equal(b1.buff.defenseBonus, 4);
  assert.equal(b1.buff.hpRegenPerSec, 1.5);

  assert.equal(b2.buff.durationMs, 240_000);
  assert.equal(b2.buff.magicDamageBonus, 0.14);
  assert.equal(b2.buff.manaRegenPerSec, 3);

  assert.equal(b3.buff.durationMs, 240_000);
  assert.equal(b3.buff.meleeRangedDamageBonus, 0.12);
  assert.equal(b3.buff.miningSpeedBonus, 0.15);

  assert.equal(b4.buff.durationMs, 300_000);
  assert.equal(b4.buff.allDamageBonus, 0.1);
  assert.equal(b4.buff.defenseBonus, 6);
  assert.equal(b4.buff.moveSpeedBonus, 0.1);
  assert.equal(b4.buff.hpRegenPerSec, 2);

  let stack = upsertActiveFoodBuff([], b1.buff);
  stack = upsertActiveFoodBuff(stack, b2.buff);
  stack = upsertActiveFoodBuff(stack, b4.buff);
  assert.equal(stack.length, 3);

  const agg = aggregateActiveFoodBuffs(stack)!;
  assert.equal(agg.defenseBonus, 10);
  assert.equal(agg.hpRegenPerSec, 3.5);
  assert.equal(agg.magicDamageBonus, 0.14);
  assert.equal(agg.manaRegenPerSec, 3);
  assert.equal(agg.allDamageBonus, 0.1);

  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, createEmptyEquipmentState(), agg);
  assert.equal(derived.mealAllDamageBonusRatio, 0.1);
  assert.equal(derived.mealMagicDamageBonusRatio, 0.14);
  assert.equal(derived.mealManaRegenPerSec, 3);
  assert.ok(formatMealBuffSummaryLines(b4.buff).some((l) => l.includes('%10 Tüm Hasar')));

  // Ticking past 180s expires carp while keeping frostStew & skyFeast alive
  const after190s = tickActiveFoodBuffs(stack, 190_000);
  assert.equal(after190s.length, 2);
  assert.ok(!after190s.some((b) => b.itemId === 'meal_grilled_carp'));
});
