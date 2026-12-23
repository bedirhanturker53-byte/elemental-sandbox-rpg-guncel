import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ELEMENT_REACTION_COOLDOWN_MS,
  ELEMENT_REACTION_GUIDE,
  evaluateElementReaction,
} from './elementReactionLogic';

test('evaluateElementReaction triggers Steam Burst for wet+fire and burning+water with +45%+12 AoE bonus and consumes status', () => {
  const wetFire = evaluateElementReaction(['wet'], 'fire', 40, 5000, 0);
  assert.ok(wetFire);
  assert.equal(wetFire.reactionId, 'steam_burst');
  assert.equal(wetFire.label, '💥 BUHAR PATLAMASI!');
  assert.equal(wetFire.bonusDamage, Math.round(40 * 0.45) + 12); // 30
  assert.equal(wetFire.aoeRadiusTiles, 3.5);
  assert.equal(wetFire.consumeStatus, 'wet');

  const burnWater = evaluateElementReaction(['burning'], 'water', 40, 5000, 0);
  assert.ok(burnWater);
  assert.equal(burnWater.reactionId, 'steam_burst');
  assert.equal(burnWater.consumeStatus, 'burning');
});

test('evaluateElementReaction triggers Flame Vortex for burning+air with +35% bonus, knockback 18, and 5-tile burn spread', () => {
  const res = evaluateElementReaction(['burning'], 'air', 30, 5000, 0);
  assert.ok(res);
  assert.equal(res.reactionId, 'flame_vortex');
  assert.equal(res.label, '🌪 ALEV GİRDABI!');
  assert.equal(res.bonusDamage, Math.round(30 * 0.35));
  assert.equal(res.knockbackStrength, 18);
  assert.equal(res.spreadBurningRadiusTiles, 5);
  assert.equal(res.spreadBurningDurationMs, 3000);
  assert.equal(res.consumeStatus, null);
});

test('evaluateElementReaction triggers Mud Lock for wet+earth with +25% bonus, 1400ms stun, 3000ms slow, and consumes wet', () => {
  const res = evaluateElementReaction(['wet'], 'earth', 40, 5000, 0);
  assert.ok(res);
  assert.equal(res.reactionId, 'mud_lock');
  assert.equal(res.label, '🪨 ÇAMUR KİLİDİ!');
  assert.equal(res.bonusDamage, 10);
  assert.equal(res.applyStunDurationMs, 1400);
  assert.equal(res.applySlowDurationMs, 3000);
  assert.equal(res.consumeStatus, 'wet');
});

test('evaluateElementReaction triggers Magma Rupture for burning+earth and stunned+fire with defense-piercing +50%+16 bonus', () => {
  const burnEarth = evaluateElementReaction(['burning'], 'earth', 40, 5000, 0);
  assert.ok(burnEarth);
  assert.equal(burnEarth.reactionId, 'magma_rupture');
  assert.equal(burnEarth.label, '🌋 MAGMA ÇATLAĞI!');
  assert.equal(burnEarth.bonusDamage, Math.round(40 * 0.5) + 16); // 36
  assert.equal(burnEarth.ignoreDefense, true);
  assert.equal(burnEarth.knockbackStrength, 11);
  assert.equal(burnEarth.consumeStatus, 'burning');

  const stunFire = evaluateElementReaction(['stunned'], 'fire', 20, 5000, 0);
  assert.ok(stunFire);
  assert.equal(stunFire.reactionId, 'magma_rupture');
  assert.equal(stunFire.ignoreDefense, true);
  assert.equal(stunFire.consumeStatus, null);
});

test('evaluateElementReaction enforces 1500ms per-target cooldown and ignores physical hits or non-matching statuses', () => {
  assert.equal(ELEMENT_REACTION_COOLDOWN_MS, 1500);
  assert.equal(ELEMENT_REACTION_GUIDE.length, 8);

  // Physical damage never triggers reactions
  assert.equal(evaluateElementReaction(['wet', 'burning', 'stunned', 'chilled', 'frozen'], 'physical', 50, 5000, 0), null);

  // Inside 1500ms cooldown -> blocked
  assert.equal(evaluateElementReaction(['wet'], 'fire', 40, 2400, 1000), null);

  // Exactly at 1500ms cooldown -> triggers cleanly
  const ready = evaluateElementReaction(['wet'], 'fire', 40, 2500, 1000);
  assert.ok(ready && ready.reactionId === 'steam_burst');

  // Non-matching status (poisoned + air) -> null
  assert.equal(evaluateElementReaction(['poisoned'], 'air', 40, 5000, 0), null);
});

test('evaluateElementReaction v1.6.0 triggers Shatter Freeze (wet+frost / chilled+water) with 1300ms freeze and Thermal Shock (chilled/frozen+fire / burning+frost)', () => {
  const wetFrost = evaluateElementReaction(['wet'], 'frost', 40, 5000, 0);
  assert.ok(wetFrost);
  assert.equal(wetFrost.reactionId, 'shatter_freeze');
  assert.equal(wetFrost.label, '❄️ DONMA KIRILMASI!');
  assert.equal(wetFrost.bonusDamage, Math.round(40 * 0.4) + 14);
  assert.equal(wetFrost.applyFrozenDurationMs, 1300);
  assert.equal(wetFrost.consumeStatus, 'wet');

  const chilledWater = evaluateElementReaction(['chilled'], 'water', 40, 5000, 0);
  assert.ok(chilledWater);
  assert.equal(chilledWater.reactionId, 'shatter_freeze');
  assert.equal(chilledWater.applyFrozenDurationMs, 1300);
  assert.equal(chilledWater.consumeStatus, 'chilled');

  const chilledFire = evaluateElementReaction(['chilled'], 'fire', 40, 5000, 0);
  assert.ok(chilledFire);
  assert.equal(chilledFire.reactionId, 'thermal_melt');
  assert.equal(chilledFire.label, '🔥❄️ TERMAL ŞOK!');
  assert.equal(chilledFire.bonusDamage, Math.round(40 * 0.55) + 18);
  assert.equal(chilledFire.consumeStatus, 'chilled');

  const frozenFire = evaluateElementReaction(['frozen'], 'fire', 40, 5000, 0);
  assert.ok(frozenFire);
  assert.equal(frozenFire.reactionId, 'thermal_melt');
  assert.equal(frozenFire.consumeStatus, 'frozen');

  const burningFrost = evaluateElementReaction(['burning'], 'frost', 40, 5000, 0);
  assert.ok(burningFrost);
  assert.equal(burningFrost.reactionId, 'thermal_melt');
  assert.equal(burningFrost.consumeStatus, 'burning');
});

test('evaluateElementReaction v1.8.0 triggers Electro Chain (wet+lightning / shocked+water) and Overload Blast (burning+lightning / shocked+fire)', () => {
  const wetLightning = evaluateElementReaction(['wet'], 'lightning', 40, 5000, 0);
  assert.ok(wetLightning);
  assert.equal(wetLightning.reactionId, 'electro_chain');
  assert.equal(wetLightning.bonusDamage, Math.round(40 * 0.35) + 12);
  assert.equal(wetLightning.chainLightningRadiusTiles, 5.5);
  assert.equal(wetLightning.chainLightningMaxTargets, 3);
  assert.equal(wetLightning.consumeStatus, 'wet');

  const shockedWater = evaluateElementReaction(['shocked'], 'water', 40, 5000, 0);
  assert.ok(shockedWater);
  assert.equal(shockedWater.reactionId, 'electro_chain');
  assert.equal(shockedWater.consumeStatus, 'shocked');

  const burningLightning = evaluateElementReaction(['burning'], 'lightning', 40, 5000, 0);
  assert.ok(burningLightning);
  assert.equal(burningLightning.reactionId, 'overload_blast');
  assert.equal(burningLightning.bonusDamage, Math.round(40 * 0.55) + 18);
  assert.equal(burningLightning.aoeRadiusTiles, 4);
  assert.equal(burningLightning.knockbackStrength, 20);
  assert.equal(burningLightning.consumeStatus, 'burning');

  const shockedFire = evaluateElementReaction(['shocked'], 'fire', 40, 5000, 0);
  assert.ok(shockedFire);
  assert.equal(shockedFire.reactionId, 'overload_blast');
  assert.equal(shockedFire.consumeStatus, 'shocked');
});
