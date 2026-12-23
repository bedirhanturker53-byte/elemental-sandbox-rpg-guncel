import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIVE_SPELL_SLOT_COUNT,
  DEFAULT_ACTIVE_SPELL_IDS,
  getAllSpells,
  getSpellById,
  getSpellsByElement,
  normalizeActiveSpellSlots,
  SPELL_DEFINITIONS,
  STARTER_UNLOCKED_SPELL_IDS,
} from '../data/SpellRegistry';
import { getItemById } from '../data/ItemRegistry';
import { CharacterStatsSystem } from './CharacterStatsSystem';
import { resolveActiveCatalystProfile } from './magicGearLogic';
import {
  COMBAT_MANA_REGEN_MULTIPLIER,
  COMBAT_REGEN_DELAY_MS,
  computeEffectiveManaRegen,
  computeOutOfCombatManaRegen,
  FIRE_RESIST_POTION_BONUS,
  FIRE_RESIST_POTION_DURATION_MS,
  HEALTH_POTION_HEAL,
  MANA_POTION_RESTORE,
  resolveSpellSlotFromKeyEvent,
  SpellSystem,
} from './SpellSystem';

test('SpellRegistry is frozen, contains all 24 elemental spells (4 per 6 elements), and normalizes 4 active slots', () => {
  assert.equal(Object.isFrozen(SPELL_DEFINITIONS), true);
  assert.equal(getAllSpells().length, 24);
  assert.equal(getSpellsByElement('fire').length, 4);
  assert.equal(getSpellsByElement('water').length, 4);
  assert.equal(getSpellsByElement('earth').length, 4);
  assert.equal(getSpellsByElement('air').length, 4);
  assert.equal(getSpellsByElement('frost').length, 4);
  assert.equal(getSpellsByElement('lightning').length, 4);
  assert.equal(STARTER_UNLOCKED_SPELL_IDS.length, 4);
  assert.equal(ACTIVE_SPELL_SLOT_COUNT, 4);

  const fireball = getSpellById('fireball');
  const waterShield = getSpellById('water_shield');
  const stoneSpikes = getSpellById('stone_spikes');
  const windBlade = getSpellById('wind_blade');

  assert.ok(fireball && fireball.element === 'fire' && fireball.manaCost === 18);
  assert.ok(waterShield && waterShield.element === 'water' && waterShield.manaCost === 22);
  assert.ok(stoneSpikes && stoneSpikes.element === 'earth' && stoneSpikes.manaCost === 20);
  assert.ok(windBlade && windBlade.element === 'air' && windBlade.manaCost === 14);

  assert.deepEqual(normalizeActiveSpellSlots(undefined), [...DEFAULT_ACTIVE_SPELL_IDS]);
  assert.deepEqual(
    normalizeActiveSpellSlots(['wind_blade', 'unknown_spell', null]),
    ['wind_blade', 'water_shield', null, 'wind_blade']
  );
});

test('SpellSystem enforces mana cost, cooldown, stunned lock, and combat-slowed mana regeneration', () => {
  const spells = new SpellSystem();

  // Out-of-combat mana regen at INT 5: 6 + 5*0.4 = 8.0 / sec
  assert.equal(computeOutOfCombatManaRegen(5), 8);
  assert.equal(spells.isInCombat(), false);
  assert.equal(spells.getCurrentManaRegenPerSec(5), 8);

  // Stunned blocks casting
  const stunnedAttempt = spells.tryCastSlot(0, 100, true);
  assert.equal(stunnedAttempt.ok, false);
  assert.equal(stunnedAttempt.reason, 'stunned');

  // Insufficient mana blocks casting
  const lowManaAttempt = spells.tryCastSlot(0, 10, false);
  assert.equal(lowManaAttempt.ok, false);
  assert.equal(lowManaAttempt.reason, 'insufficient_mana');

  // Valid cast of slot 0 (Fireball) starts cooldown and triggers 4s combat state (35% mana regen)
  const castOk = spells.tryCastSlot(0, 80, false);
  assert.equal(castOk.ok, true);
  assert.equal(castOk.spell?.id, 'fireball');
  assert.equal(spells.isInCombat(), true);
  assert.equal(
    spells.getCurrentManaRegenPerSec(5),
    computeEffectiveManaRegen(5, true)
  );
  assert.equal(
    spells.getCurrentManaRegenPerSec(5),
    Number((8 * COMBAT_MANA_REGEN_MULTIPLIER).toFixed(2))
  );

  // Immediately re-casting slot 0 fails due to cooldown
  const cdAttempt = spells.tryCastSlot(0, 80, false);
  assert.equal(cdAttempt.ok, false);
  assert.equal(cdAttempt.reason, 'on_cooldown');

  // After 2500ms, fireball cooldown (2500ms) is ready, still in combat (< 4000ms)
  spells.update(2500);
  assert.equal(spells.getSlotViews()[0]?.cooldownRemainingMs, 0);
  assert.equal(spells.isInCombat(), true);

  // After remaining 1500ms (total 4000ms), exits combat and mana regen returns to 100%
  spells.update(COMBAT_REGEN_DELAY_MS - 2500);
  assert.equal(spells.isInCombat(), false);
  assert.equal(spells.getCurrentManaRegenPerSec(5), 8);
});

test('SpellSystem consumes Health, Mana, and Fire Resist potions cleanly with caps and 30s buff expiry', () => {
  const spells = new SpellSystem();
  const stats = new CharacterStatsSystem({
    helmet: null,
    chest: null,
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
  });

  // v4.0.1: Base Level 1 with VIT 5 / INT 5 -> maxHealth 130, maxMana 75
  stats.applyDamage(70); // HP -> 60
  stats.spendMana(60); // Mana -> 15

  const healRes = spells.applyPotionEffect('health_potion', stats);
  assert.equal(healRes.consumed, true);
  assert.equal(healRes.hpRestored, HEALTH_POTION_HEAL);
  assert.equal(stats.getHp(), 110);

  // Second health potion caps at maxHealth (130 -> +20)
  const healCapRes = spells.applyPotionEffect('health_potion', stats);
  assert.equal(healCapRes.hpRestored, 20);
  assert.equal(stats.getHp(), 130);

  const manaRes = spells.applyPotionEffect('mana_potion', stats);
  assert.equal(manaRes.consumed, true);
  assert.equal(manaRes.manaRestored, MANA_POTION_RESTORE);
  assert.equal(stats.getMana(), 60);

  // Fire resist potion grants +50% fire resistance for 30 seconds
  const resistRes = spells.applyPotionEffect('fire_resist_potion', stats);
  assert.equal(resistRes.consumed, true);
  assert.equal(resistRes.fireResistAppliedMs, FIRE_RESIST_POTION_DURATION_MS);
  assert.equal(spells.getPlayerResistances().fire, FIRE_RESIST_POTION_BONUS);

  spells.update(FIRE_RESIST_POTION_DURATION_MS - 1000);
  assert.equal(spells.getPlayerResistances().fire, FIRE_RESIST_POTION_BONUS);

  spells.update(1000);
  assert.equal(spells.getFireResistRemainingMs(), 0);
  assert.equal(spells.getPlayerResistances().fire, undefined);
});

test('SpellSystem v1.3.0 starts with 4 starter spells, blocks locked equips, auto-unlocks by level/item/boss, and swaps slots cleanly', () => {
  const spells = new SpellSystem();
  assert.equal(spells.getUnlockedSpellCount(), 4);
  assert.equal(spells.isSpellUnlocked('fireball'), true);
  assert.equal(spells.isSpellUnlocked('flame_wave'), false);

  // Locked spell cannot be equipped
  const lockedEquip = spells.equipSpellToSlot(0, 'flame_wave');
  assert.equal(lockedEquip.ok, false);
  assert.equal(lockedEquip.reason, 'locked');
  assert.equal(spells.getActiveSpellIds()[0], 'fireball');

  // Level 4 + fire_iron_ore + water_silver_ore + water_guardian defeat auto-unlocks matching spells
  const unlocked = spells.syncUnlocksFromContext({
    level: 4,
    ownedItemIds: ['fire_iron_ore', 'water_silver_ore'],
    defeatedBossIds: ['water_guardian'],
    worldFlags: {},
  });
  const unlockedIds = unlocked.map((s) => s.id);
  assert.ok(unlockedIds.includes('flame_wave'));
  assert.ok(unlockedIds.includes('water_bolt'));
  assert.ok(unlockedIds.includes('stone_bolt'));
  assert.ok(unlockedIds.includes('air_leap'));
  assert.ok(unlockedIds.includes('lava_burst'));
  assert.ok(unlockedIds.includes('water_wave'));
  assert.ok(unlockedIds.includes('whirlpool_spell'));

  // Equip unlocked spell into slot 0
  assert.equal(spells.equipSpellToSlot(0, 'lava_burst').ok, true);
  assert.equal(spells.getActiveSpellIds()[0], 'lava_burst');

  // Equipping a spell already in another slot swaps cleanly without duplicates
  // Currently slot 0 = lava_burst, slot 1 = water_shield
  const swapRes = spells.equipSpellToSlot(0, 'water_shield');
  assert.equal(swapRes.ok, true);
  assert.equal(swapRes.swappedWithSlot, 1);
  assert.equal(spells.getActiveSpellIds()[0], 'water_shield');
  assert.equal(spells.getActiveSpellIds()[1], 'lava_burst');

  // v1.6.0 Frost spells unlock via frost_glacier discovery, Frost materials, and Frost Sanctum / final flag
  const frostUnlocked = spells.syncUnlocksFromContext({
    level: 6,
    ownedItemIds: ['frost_iron_ore', 'frost_crystal'],
    defeatedBossIds: [],
    worldFlags: { root_guardian_defeated: true },
    discoveredBiomes: ['starter_forest', 'frost_glacier'],
  });
  const frostIds = frostUnlocked.map((s) => s.id);
  assert.ok(frostIds.includes('ice_shard'));
  assert.ok(frostIds.includes('frost_nova'));
  assert.ok(frostIds.includes('glacier_lance'));
  assert.ok(frostIds.includes('blizzard_aura'));

  // Equip Frost spell into slot 2 cleanly
  assert.equal(spells.equipSpellToSlot(2, 'ice_shard').ok, true);
  assert.equal(spells.getActiveSpellIds()[2], 'ice_shard');

  // v1.8.0 Lightning spells unlock via storm_peaks discovery, thunder_ore / lightning_crystal, and level 7
  const lightningUnlocked = spells.syncUnlocksFromContext({
    level: 7,
    ownedItemIds: ['thunder_ore', 'lightning_crystal'],
    defeatedBossIds: [],
    worldFlags: { root_guardian_defeated: true },
    discoveredBiomes: ['starter_forest', 'frost_glacier', 'storm_peaks'],
  });
  const lightningIds = lightningUnlocked.map((s) => s.id);
  assert.ok(lightningIds.includes('spark_bolt'));
  assert.ok(lightningIds.includes('chain_lightning'));
  assert.ok(lightningIds.includes('thunder_strike'));
  assert.ok(lightningIds.includes('static_field'));

  // Equip Lightning spell into slot 3 cleanly
  assert.equal(spells.equipSpellToSlot(3, 'chain_lightning').ok, true);
  assert.equal(spells.getActiveSpellIds()[3], 'chain_lightning');

  // Unlock all 24 spells
  spells.unlockAllSpells();
  assert.equal(spells.getUnlockedSpellCount(), 24);
});

test('v3.3.1 resolveSpellSlotFromKeyEvent matches physical codes, Turkish-F/logical q/e/r/f keys, custom keybinds, and ignores modifier combos', () => {
  const defaultCodes = ['KeyQ', 'KeyE', 'KeyR', 'KeyF'] as const;

  // Physical code match
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyQ', key: 'q' }, defaultCodes), 0);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyE', key: 'e' }, defaultCodes), 1);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyR', key: 'r' }, defaultCodes), 2);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyF', key: 'f' }, defaultCodes), 3);

  // Turkish-F / alternate layout where logical key is 'q'/'e'/'r'/'f' but physical code differs
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyA', key: 'q' }, defaultCodes), 0);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyS', key: 'E' }, defaultCodes), 1);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyD', key: 'r' }, defaultCodes), 2);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyG', key: 'F' }, defaultCodes), 3);

  // Custom keybinds match by physical code cleanly
  const customCodes = ['KeyZ', 'KeyX', 'KeyC', 'KeyV'] as const;
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyZ', key: 'z' }, customCodes), 0);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyX', key: 'x' }, customCodes), 1);

  // Modifier combos (Ctrl+R, Alt+F, Meta+Q) and unbound keys return -1
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyR', key: 'r', ctrlKey: true }, defaultCodes), -1);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyF', key: 'f', altKey: true }, defaultCodes), -1);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyQ', key: 'q', metaKey: true }, defaultCodes), -1);
  assert.equal(resolveSpellSlotFromKeyEvent({ code: 'KeyW', key: 'w' }, defaultCodes), -1);
});

test('v3.3.1 Catalyst Staff applies mana discount, cooldown reduction, and damage multiplier on Q/E/R/F casts and reports cooldownRemainingMs', () => {
  const spells = new SpellSystem();
  const fireStaffDef = getItemById('fire_catalyst_staff');
  assert.ok(fireStaffDef, 'fire_catalyst_staff must exist in ItemRegistry');
  const catalyst = resolveActiveCatalystProfile(
    { itemId: 'fire_catalyst_staff', count: 1, rarity: 'rare', rolledRarity: 'rare', upgradeLevel: 2 },
    fireStaffDef
  );
  assert.ok(catalyst, 'Catalyst profile must resolve for fire_catalyst_staff');

  const fireball = getSpellById('fireball')!;
  const castWithStaff = spells.tryCastSlot(0, 100, false, catalyst);
  assert.equal(castWithStaff.ok, true);
  assert.equal(castWithStaff.spell?.id, 'fireball');
  assert.ok(
    (castWithStaff.effectiveManaCost ?? fireball.manaCost) < fireball.manaCost,
    'Catalyst staff should reduce mana cost'
  );
  assert.ok(
    (castWithStaff.effectiveCooldownMs ?? fireball.cooldownMs) < fireball.cooldownMs,
    'Catalyst staff should reduce cooldown'
  );
  assert.ok(
    (castWithStaff.damageMultiplier ?? 1) > 1,
    'Catalyst staff should boost matching element spell damage'
  );
  assert.ok((castWithStaff.catalystBoostPct ?? 0) > 0);

  // Immediate re-cast reports on_cooldown with positive cooldownRemainingMs for UI feedback
  const cdRetry = spells.tryCastSlot(0, 100, false, catalyst);
  assert.equal(cdRetry.ok, false);
  assert.equal(cdRetry.reason, 'on_cooldown');
  assert.ok((cdRetry.cooldownRemainingMs ?? 0) > 0, 'Cooldown failure must expose cooldownRemainingMs > 0');
});

