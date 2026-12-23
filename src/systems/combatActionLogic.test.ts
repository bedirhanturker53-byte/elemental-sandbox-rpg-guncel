import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import type { EquipmentState } from '../data/types';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import {
  BOW_MAX_CHARGE_MS,
  computeBowChargeRatio,
  computeToolMeleeAttackDamage,
  computeWeaponAttackDamage,
  createInitialDashState,
  createInitialShieldState,
  DASH_DURATION_MS,
  DASH_IFRAME_MS,
  isTargetInMeleeHitbox,
  resolveIncomingHit,
  resolveToolMeleeProfile,
  SHIELD_PARRY_WINDOW_MS,
  stepDashState,
  stepShieldBlockState,
  triggerDashState,
} from './combatActionLogic';

const EMPTY_EQUIPMENT: EquipmentState = {
  helmet: null,
  chest: null,
  legs: null,
  ring1: null,
  ring2: null,
  necklace: null,
  trinket: null,
};

test('Dash state enforces 180ms burst, 220ms i-frame window, and Agility-scaled cooldown', () => {
  const initial = createInitialDashState(1125);
  const started = triggerDashState(initial, 1, 1125);
  assert.equal(started.triggered, true);
  assert.equal(started.next.isDashing, true);
  assert.equal(started.next.isInvulnerable, true);
  assert.equal(started.next.dashRemainingMs, DASH_DURATION_MS);
  assert.equal(started.next.iframeRemainingMs, DASH_IFRAME_MS);
  assert.equal(started.next.cooldownRemainingMs, 1125);

  // Cannot re-trigger while dashing / on cooldown
  const retryDuringDash = triggerDashState(started.next, -1, 1125);
  assert.equal(retryDuringDash.triggered, false);

  // At 190ms: dash burst ended (180ms), but i-frame is STILL active (220ms)
  const at190 = stepDashState(started.next, 190);
  assert.equal(at190.isDashing, false);
  assert.equal(at190.isInvulnerable, true);

  // At +40ms (total 230ms): i-frame ended, cooldown still ticking
  const at230 = stepDashState(at190, 40);
  assert.equal(at230.isInvulnerable, false);
  assert.ok(at230.cooldownRemainingMs > 0);

  // After remaining cooldown completes, Dash can trigger again
  const ready = stepDashState(at230, 1000);
  assert.equal(ready.cooldownRemainingMs, 0);
  assert.equal(triggerDashState(ready, -1, 600).triggered, true);
});

test('Shield block state grants 200ms Parry window then transitions to standard 60% block', () => {
  let shield = createInitialShieldState();
  shield = stepShieldBlockState(shield, true, 16);
  assert.equal(shield.isBlocking, true);
  assert.equal(shield.blockElapsedMs, 0);
  assert.equal(shield.isParryWindow, true);

  // Still inside 200ms Parry window
  shield = stepShieldBlockState(shield, true, 150);
  assert.equal(shield.isBlocking, true);
  assert.equal(shield.isParryWindow, true);

  // Past 200ms -> normal block
  shield = stepShieldBlockState(shield, true, SHIELD_PARRY_WINDOW_MS);
  assert.equal(shield.isBlocking, true);
  assert.equal(shield.isParryWindow, false);

  // Releasing right-click resets state cleanly
  shield = stepShieldBlockState(shield, false, 16);
  assert.equal(shield.isBlocking, false);
  assert.equal(shield.isParryWindow, false);
  assert.equal(shield.blockElapsedMs, 0);
});

test('resolveIncomingHit resolves Dash i-frame, Parry, Block (-60%), and Open hit deterministically', () => {
  const openShield = createInitialShieldState();
  const parryShield = stepShieldBlockState(openShield, true, 16);
  const normalBlockShield = stepShieldBlockState(parryShield, true, 300);

  const evaded = resolveIncomingHit(20, true, openShield);
  assert.equal(evaded.outcome, 'evaded');
  assert.equal(evaded.finalDamage, 0);
  assert.equal(evaded.label, 'KAÇINDI!');

  const parried = resolveIncomingHit(20, false, parryShield);
  assert.equal(parried.outcome, 'parried');
  assert.equal(parried.finalDamage, 0);
  assert.equal(parried.label, 'PARRY! (0)');

  const blocked = resolveIncomingHit(20, false, normalBlockShield);
  assert.equal(blocked.outcome, 'blocked');
  assert.equal(blocked.finalDamage, 8);
  assert.equal(blocked.label, '-8 (BLOK)');

  const direct = resolveIncomingHit(20, false, openShield);
  assert.equal(direct.outcome, 'hit');
  assert.equal(direct.finalDamage, 20);
  assert.equal(direct.label, '-20');
});

test('computeWeaponAttackDamage scales correctly across all 5 weapon types and bow charge', () => {
  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, EMPTY_EQUIPMENT);
  const sword = getItemById('iron_sword');
  const spear = getItemById('iron_spear');
  const bow = getItemById('wooden_bow');
  const staff = getItemById('apprentice_staff');
  const shield = getItemById('wooden_shield');

  assert.ok(sword && spear && bow && staff && shield);

  const swordNormal = computeWeaponAttackDamage({ weapon: sword, attackType: 'normal', derived, critRoll: 0.99 });
  const swordSpecial = computeWeaponAttackDamage({ weapon: sword, attackType: 'special', derived, critRoll: 0.99 });
  assert.ok(swordSpecial.damage > swordNormal.damage);
  assert.equal(swordNormal.isCrit, false);

  const swordCrit = computeWeaponAttackDamage({ weapon: sword, attackType: 'normal', derived, critRoll: 0.01 });
  assert.equal(swordCrit.isCrit, true);
  assert.ok(swordCrit.damage > swordNormal.damage);

  const spearSpecial = computeWeaponAttackDamage({ weapon: spear, attackType: 'special', derived, critRoll: 0.99 });
  assert.equal(spearSpecial.label, 'Delici!');

  assert.equal(computeBowChargeRatio(0), 0);
  assert.equal(computeBowChargeRatio(BOW_MAX_CHARGE_MS / 2), 0.5);
  assert.equal(computeBowChargeRatio(BOW_MAX_CHARGE_MS * 2), 1);

  const bowQuick = computeWeaponAttackDamage({ weapon: bow, attackType: 'normal', derived, bowChargeRatio: 0, critRoll: 0.99 });
  const bowFull = computeWeaponAttackDamage({ weapon: bow, attackType: 'normal', derived, bowChargeRatio: 1, critRoll: 0.99 });
  assert.ok(bowFull.damage > bowQuick.damage);
  assert.equal(bowFull.label, 'Tam Şarj Ok');

  const staffOrb = computeWeaponAttackDamage({ weapon: staff, attackType: 'special', derived, critRoll: 0.99 });
  assert.equal(staffOrb.label, 'Enerji Küresi');

  const shieldBash = computeWeaponAttackDamage({ weapon: shield, attackType: 'normal', derived, critRoll: 0.99 });
  assert.equal(shieldBash.label, 'Kalkan Darbesi');
  assert.ok(shieldBash.damage >= 1);
});

test('isTargetInMeleeHitbox distinguishes spear long reach (3.6t/5t) from sword reach and aim direction', () => {
  // Target 64px to the right (4 tiles away)
  const swordReachPx = 2.6 * 16; // 41.6px
  const spearThrustPx = 3.6 * 16; // 57.6px
  const spearSpecialPx = 5.0 * 16; // 80px

  // Sword misses at 64px (target radius 12px -> max 53.6px)
  assert.equal(isTargetInMeleeHitbox(0, 0, 0, swordReachPx, 0.95, 64, 0, 12), false);
  // Spear normal (57.6 + 12 = 69.6px) hits at 64px when aimed right
  assert.equal(isTargetInMeleeHitbox(0, 0, 0, spearThrustPx, 0.28, 64, 0, 12), true);
  // Spear normal misses when aimed left (PI)
  assert.equal(isTargetInMeleeHitbox(0, 0, Math.PI, spearThrustPx, 0.28, 64, 0, 12), false);
  // Spear special hits at 86px (80 + 12 = 92px)
  assert.equal(isTargetInMeleeHitbox(0, 0, 0, spearSpecialPx, 0.24, 86, 0, 12), true);
});

test('computeWeaponAttackDamage supports all 5 v1.3.0 weapon archetypes (dagger, greatsword, warhammer, crossbow, spellbook)', () => {
  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, EMPTY_EQUIPMENT);
  const dagger = getItemById('iron_dagger');
  const emberDagger = getItemById('ember_dagger');
  const greatsword = getItemById('iron_greatsword');
  const warhammer = getItemById('stone_warhammer');
  const crossbow = getItemById('iron_crossbow');
  const spellbook = getItemById('tidal_grimoire');

  assert.ok(dagger && emberDagger && greatsword && warhammer && crossbow && spellbook);

  // Dagger grants +15% crit chance bonus (roll 0.16 crits with dagger even if base crit < 0.16)
  const daggerCrit = computeWeaponAttackDamage({
    weapon: dagger,
    attackType: 'normal',
    derived,
    critRoll: 0.16,
  });
  assert.equal(daggerCrit.isCrit, true);

  const daggerSpecial = computeWeaponAttackDamage({
    weapon: emberDagger,
    attackType: 'special',
    derived,
    critRoll: 0.99,
  });
  assert.equal(daggerSpecial.label, 'Gölge Çift Kesisi');
  assert.equal(daggerSpecial.damageType, 'fire');

  const gsNormal = computeWeaponAttackDamage({
    weapon: greatsword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  });
  const gsSpecial = computeWeaponAttackDamage({
    weapon: greatsword,
    attackType: 'special',
    derived,
    critRoll: 0.99,
  });
  assert.ok(gsSpecial.damage > gsNormal.damage);
  assert.equal(gsSpecial.label, 'Ağır Şok Darbesi');

  const hammerSpecial = computeWeaponAttackDamage({
    weapon: warhammer,
    attackType: 'special',
    derived,
    critRoll: 0.99,
  });
  assert.equal(hammerSpecial.label, 'Sismik Eziş');
  assert.equal(hammerSpecial.damageType, 'earth');

  const xbowNormal = computeWeaponAttackDamage({
    weapon: crossbow,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  });
  const xbowSpecial = computeWeaponAttackDamage({
    weapon: crossbow,
    attackType: 'special',
    derived,
    critRoll: 0.99,
  });
  assert.equal(xbowNormal.label, 'Delici Cıvata');
  assert.equal(xbowSpecial.label, "3'lü Arbalet Yaylımı");
  assert.ok(xbowNormal.damage >= xbowSpecial.damage);

  const bookNormal = computeWeaponAttackDamage({
    weapon: spellbook,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  });
  const bookSpecial = computeWeaponAttackDamage({
    weapon: spellbook,
    attackType: 'special',
    derived,
    critRoll: 0.99,
  });
  assert.equal(bookNormal.damageType, 'water');
  assert.equal(bookSpecial.label, 'Gelgit Halkası');
  assert.ok(bookSpecial.damage > bookNormal.damage);
});

test('v2.1.0 resolveToolMeleeProfile grants Pickaxe and Axe light melee swing with NO special attack', () => {
  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, EMPTY_EQUIPMENT);
  const woodPick = getItemById('wooden_pickaxe');
  const ironPick = getItemById('iron_pickaxe');
  const woodAxe = getItemById('wooden_axe');
  const ironAxe = getItemById('iron_axe');
  const woodSword = getItemById('wooden_sword');
  const ironSword = getItemById('iron_sword');
  const dirt = getItemById('dirt');

  assert.ok(woodPick && ironPick && woodAxe && ironAxe && woodSword && ironSword && dirt);

  const woodPickProf = resolveToolMeleeProfile(woodPick);
  const ironPickProf = resolveToolMeleeProfile(ironPick);
  const woodAxeProf = resolveToolMeleeProfile(woodAxe);
  const ironAxeProf = resolveToolMeleeProfile(ironAxe);

  assert.ok(woodPickProf && ironPickProf && woodAxeProf && ironAxeProf);
  assert.equal(resolveToolMeleeProfile(woodSword), null);
  assert.equal(resolveToolMeleeProfile(dirt), null);
  assert.equal(resolveToolMeleeProfile(null), null);

  // Strictly NO special attack on pickaxe/axe
  assert.equal(woodPickProf.hasSpecialAttack, false);
  assert.equal(ironPickProf.hasSpecialAttack, false);
  assert.equal(woodAxeProf.hasSpecialAttack, false);
  assert.equal(ironAxeProf.hasSpecialAttack, false);

  // Short reach (~1.75–1.85t) and physical damage scaled strictly below equivalent swords
  assert.ok(woodPickProf.rangeTiles <= 1.9);
  assert.ok(woodAxeProf.rangeTiles <= 1.9);

  const woodSwordDmg = computeWeaponAttackDamage({
    weapon: woodSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  }).damage;
  const ironSwordDmg = computeWeaponAttackDamage({
    weapon: ironSword,
    attackType: 'normal',
    derived,
    critRoll: 0.99,
  }).damage;

  const woodPickDmg = computeToolMeleeAttackDamage(woodPickProf, derived, 0.99);
  const woodAxeDmg = computeToolMeleeAttackDamage(woodAxeProf, derived, 0.99);
  const ironPickDmg = computeToolMeleeAttackDamage(ironPickProf, derived, 0.99);
  const ironAxeDmg = computeToolMeleeAttackDamage(ironAxeProf, derived, 0.99);

  assert.equal(woodPickDmg.damageType, 'physical');
  assert.equal(woodAxeDmg.damageType, 'physical');
  assert.ok(woodPickDmg.damage >= 1 && woodPickDmg.damage < woodSwordDmg);
  assert.ok(woodAxeDmg.damage >= 1 && woodAxeDmg.damage < woodSwordDmg);
  assert.ok(ironPickDmg.damage > woodPickDmg.damage && ironPickDmg.damage < ironSwordDmg);
  assert.ok(ironAxeDmg.damage > woodAxeDmg.damage && ironAxeDmg.damage < ironSwordDmg);
});


