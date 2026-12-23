import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import { computeWeaponAttackDamage, createInitialShieldState, resolveIncomingHit } from './combatActionLogic';
import {
  calculateDamage,
  calculateElementMultiplier,
  calculatePhysicalDefenseMultiplier,
  clampCritChance,
  clampElementResistance,
  CRIT_DEFAULT_MULTIPLIER,
  CRIT_MAX_CHANCE,
  MAX_ELEMENT_RESISTANCE,
  MIN_ELEMENT_RESISTANCE,
  SHIELDED_DAMAGE_MULTIPLIER,
} from './damageCalculator';

test('Physical defense formula 100/(100+DEF) reduces physical damage only and ignores elemental damage', () => {
  assert.equal(calculatePhysicalDefenseMultiplier('physical', 0), 1);
  assert.equal(calculatePhysicalDefenseMultiplier('physical', 60), 100 / 160);
  assert.equal(calculatePhysicalDefenseMultiplier('physical', 100), 0.5);

  // Elemental damage completely ignores physical DEF
  assert.equal(calculatePhysicalDefenseMultiplier('fire', 100), 1);
  assert.equal(calculatePhysicalDefenseMultiplier('water', 250), 1);
  assert.equal(calculatePhysicalDefenseMultiplier('earth', 80), 1);
  assert.equal(calculatePhysicalDefenseMultiplier('air', 500), 1);

  const physHit = calculateDamage({
    baseDamage: 100,
    damageType: 'physical',
    targetDefense: 100,
    targetResistances: { fire: 0.75 },
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(physHit.defenseMultiplier, 0.5);
  assert.equal(physHit.elementMultiplier, 1);
  assert.equal(physHit.finalDamage, 50);

  const fireVsArmored = calculateDamage({
    baseDamage: 100,
    damageType: 'fire',
    targetDefense: 100,
    targetResistances: {},
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(fireVsArmored.defenseMultiplier, 1);
  assert.equal(fireVsArmored.elementMultiplier, 1);
  assert.equal(fireVsArmored.finalDamage, 100);
});

test('Elemental resistance applies only to matching element and clamps strictly to [-0.50, 0.85]', () => {
  assert.equal(clampElementResistance(-1.5), MIN_ELEMENT_RESISTANCE);
  assert.equal(clampElementResistance(0.99), MAX_ELEMENT_RESISTANCE);
  assert.equal(clampElementResistance(0.75), 0.75);

  // 75% fire resist -> 25% damage
  assert.equal(calculateElementMultiplier('fire', { fire: 0.75 }), 0.25);
  // -30% fire weakness -> 130% damage
  assert.equal(calculateElementMultiplier('fire', { fire: -0.3 }), 1.3);
  // Over-capped resistance -> 15% damage
  assert.equal(calculateElementMultiplier('water', { water: 0.99 }), 0.15);
  // Under-capped weakness -> 150% damage
  assert.equal(calculateElementMultiplier('air', { air: -0.9 }), 1.5);
  // Physical ignores elemental resistance
  assert.equal(calculateElementMultiplier('physical', { fire: 0.85, water: 0.85 }), 1);

  const resistedFire = calculateDamage({
    baseDamage: 80,
    damageType: 'fire',
    targetDefense: 60,
    targetResistances: { fire: 0.75 },
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(resistedFire.finalDamage, 20);
  assert.equal(resistedFire.resisted, true);
  assert.equal(resistedFire.weak, false);

  const weakFire = calculateDamage({
    baseDamage: 80,
    damageType: 'fire',
    targetDefense: 60,
    targetResistances: { fire: -0.3 },
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(weakFire.finalDamage, 104);
  assert.equal(weakFire.weak, true);
  assert.equal(weakFire.resisted, false);
});

test('Critical hits apply 1.5x multiplier and cap crit chance at 75%', () => {
  assert.equal(clampCritChance(1.2), CRIT_MAX_CHANCE);
  assert.equal(clampCritChance(-0.2), 0);

  // At 95% requested crit, clamped to 0.75 -> roll 0.76 MUST NOT crit
  const nonCrit = calculateDamage({
    baseDamage: 40,
    damageType: 'earth',
    critChance: 0.95,
    randomFn: () => 0.76,
  });
  assert.equal(nonCrit.isCrit, false);
  assert.equal(nonCrit.finalDamage, 40);

  // Roll 0.74 MUST crit at 1.5x
  const critHit = calculateDamage({
    baseDamage: 40,
    damageType: 'earth',
    critChance: 0.95,
    randomFn: () => 0.74,
  });
  assert.equal(critHit.isCrit, true);
  assert.equal(critHit.finalDamage, Math.round(40 * CRIT_DEFAULT_MULTIPLIER));
});

test('Shielded (-35%), i-frame evade (0), Parry (0), and minimum normal damage (>= 1) work cleanly', () => {
  const shielded = calculateDamage({
    baseDamage: 100,
    damageType: 'physical',
    isTargetShielded: true,
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(shielded.shieldedMultiplier, SHIELDED_DAMAGE_MULTIPLIER);
  assert.equal(shielded.finalDamage, 65);

  const evaded = calculateDamage({
    baseDamage: 200,
    damageType: 'fire',
    isTargetInvulnerable: true,
  });
  assert.equal(evaded.finalDamage, 0);
  assert.equal(evaded.evaded, true);

  const parried = calculateDamage({
    baseDamage: 200,
    damageType: 'physical',
    isTargetParrying: true,
  });
  assert.equal(parried.finalDamage, 0);
  assert.equal(parried.parried, true);

  const minimumHit = calculateDamage({
    baseDamage: 1,
    damageType: 'fire',
    targetResistances: { fire: 0.85 },
    isTargetShielded: true,
    isTargetBlocking: true,
    critChance: 0,
    randomFn: () => 0.99,
  });
  assert.equal(minimumHit.finalDamage, 1);

  // resolveIncomingHit integrates Shielded status cleanly
  const shieldedIncoming = resolveIncomingHit(100, false, createInitialShieldState(), {
    damageType: 'fire',
    targetResistances: { fire: 0.5 },
    isTargetShielded: true,
  });
  // 100 * 0.5 (fire resist) * 0.65 (shielded) = 32.5 -> 33
  assert.equal(shieldedIncoming.finalDamage, 33);
  assert.equal(shieldedIncoming.outcome, 'hit');
});

test('computeWeaponAttackDamage routes fire_iron_sword as fire damage and iron_sword as physical damage', () => {
  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, {
    helmet: null,
    chest: null,
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
  });

  const fireSword = getItemById('fire_iron_sword');
  const ironSword = getItemById('iron_sword');
  assert.ok(fireSword);
  assert.ok(ironSword);

  // Against fire-resistant dummy (75% fire resist, 0 DEF): fire sword drops to 25%, iron sword unaffected
  const fireVsNormal = computeWeaponAttackDamage({
    weapon: fireSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  });
  const fireVsResistant = computeWeaponAttackDamage({
    weapon: fireSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
    targetDefense: 60,
    targetResistances: { fire: 0.75 },
  });
  assert.equal(fireVsNormal.damageType, 'fire');
  assert.equal(fireVsResistant.damageType, 'fire');
  assert.ok(fireVsResistant.damage < fireVsNormal.damage * 0.35);

  // Against armored dummy (60 DEF, 0 fire resist): iron sword drops to 62.5%, fire sword unaffected by DEF
  const ironVsNormal = computeWeaponAttackDamage({
    weapon: ironSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  });
  const ironVsArmored = computeWeaponAttackDamage({
    weapon: ironSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
    targetDefense: 60,
    targetResistances: { fire: 0.75 },
  });
  assert.equal(ironVsNormal.damageType, 'physical');
  assert.ok(ironVsArmored.damage < ironVsNormal.damage);
  assert.equal(ironVsArmored.damage, Math.round(ironVsNormal.rawScaledDamage * (100 / 160)));
});

test('v1.8.0 Shocked status amplifies incoming critical damage by +20% (1.5x -> 1.8x) without altering non-crit hits', () => {
  const nonCritShocked = calculateDamage({
    baseDamage: 100,
    damageType: 'lightning',
    critChance: 0,
    isTargetShocked: true,
    randomFn: () => 0.99,
  });
  assert.equal(nonCritShocked.isCrit, false);
  assert.equal(nonCritShocked.finalDamage, 100);

  const critNormal = calculateDamage({
    baseDamage: 100,
    damageType: 'lightning',
    critChance: 0.5,
    isTargetShocked: false,
    randomFn: () => 0.1,
  });
  assert.equal(critNormal.isCrit, true);
  assert.equal(critNormal.finalDamage, 150);

  const critShocked = calculateDamage({
    baseDamage: 100,
    damageType: 'lightning',
    critChance: 0.5,
    isTargetShocked: true,
    randomFn: () => 0.1,
  });
  assert.equal(critShocked.isCrit, true);
  assert.equal(critShocked.finalDamage, 180);
});
