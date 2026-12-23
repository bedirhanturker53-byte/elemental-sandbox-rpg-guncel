import assert from 'node:assert/strict';
import test from 'node:test';
import type { EquipmentState, InventorySlot } from '../data/types';
import {
  allocateStatPoint,
  computeDerivedCharacterStats,
  DEFAULT_BASE_STATS,
  evaluateArmorSetBonuses,
  normalizeCharacterProgression,
  xpForNextLevel,
} from './characterStatsLogic';
import { CharacterStatsSystem } from './CharacterStatsSystem';

function createEmptyEquipment(): EquipmentState {
  return {
    helmet: null,
    chest: null,
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
  };
}

function makeEquipSlot(itemId: string): InventorySlot {
  return {
    itemId,
    count: 1,
    rarity: 'uncommon',
    upgradeLevel: 0,
  };
}

test('v4.0.1 computeDerivedCharacterStats produces equipment-first starter formulas for 5/5/5/5/5 base stats', () => {
  const derived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, createEmptyEquipment());

  assert.equal(derived.maxHealth, 130);
  assert.equal(derived.maxMana, 75);
  assert.equal(derived.physicalDamageBonus, 6);
  assert.equal(derived.rangedDamageBonus, 5.5);
  assert.equal(derived.magicDamageBonus, 6.5);
  assert.equal(derived.defense, 4.5);
  assert.equal(derived.critChance, 0.0675);
  assert.equal(derived.moveSpeedMultiplier, 1.03);
  assert.equal(derived.dashCooldownMs, 1150);
  assert.equal(derived.activeSetBonuses.length, 0);
});

test('v4.0.1 Equipment-First balance: 3/3 Iron Armor at Lv.1 outclasses a naked high-level stat dump in Defense', () => {
  const ironEquip: EquipmentState = {
    ...createEmptyEquipment(),
    helmet: makeEquipSlot('iron_helmet'),
    chest: makeEquipSlot('iron_chestplate'),
    legs: makeEquipSlot('iron_greaves'),
  };
  const gearedLv1 = computeDerivedCharacterStats(DEFAULT_BASE_STATS, ironEquip);

  // Naked Lv.12 character who put +11 points each into STR, VIT, END (33 stat points)
  const nakedHighLv = computeDerivedCharacterStats(
    { strength: 16, agility: 5, intelligence: 5, vitality: 16, endurance: 16 },
    createEmptyEquipment()
  );

  // Iron 3/3 gives 16 + 6 = 22 armor DEF + 4.5 base = 26.5 DEF vs naked Lv.12 END=16 -> 14.4 DEF
  assert.ok(
    gearedLv1.defense > nakedHighLv.defense * 1.5,
    `Expected geared Lv.1 DEF (${gearedLv1.defense}) >> naked Lv.12 DEF (${nakedHighLv.defense})`
  );
});

test('v4.0.1 xpForNextLevel follows steeper floor(140 * level^1.62) curve and grants +3 stat points and full refill on level-up', () => {
  assert.equal(xpForNextLevel(1), 140);
  assert.equal(xpForNextLevel(2), Math.floor(140 * Math.pow(2, 1.62)));
  assert.equal(xpForNextLevel(3), Math.floor(140 * Math.pow(3, 1.62)));
  assert.equal(xpForNextLevel(5), Math.floor(140 * Math.pow(5, 1.62)));
  assert.equal(xpForNextLevel(10), Math.floor(140 * Math.pow(10, 1.62)));

  // Strictly steeper than legacy 100 * level^1.35 curve
  for (const lv of [1, 2, 3, 5, 10, 15, 20]) {
    const legacyXp = Math.floor(100 * Math.pow(lv, 1.35));
    assert.ok(xpForNextLevel(lv) > legacyXp, `Lv.${lv} XP must be steeper than legacy`);
  }

  const equipment = createEmptyEquipment();
  const stats = new CharacterStatsSystem(equipment);

  // Deplete HP & Mana first to verify refill on level-up
  stats.applyDamage(40);
  assert.equal(stats.spendMana(25), true);
  assert.equal(stats.getHp(), 90);
  assert.equal(stats.getMana(), 50);

  // 190 XP -> Level 2 with 50 leftover XP and 3 unspent stat points
  const levelUp = stats.grantXp(190);
  assert.ok(levelUp);
  assert.equal(levelUp.previousLevel, 1);
  assert.equal(levelUp.newLevel, 2);
  assert.equal(levelUp.levelsGained, 1);
  assert.equal(levelUp.unspentStatPoints, 3);
  assert.equal(stats.getXp(), 50);
  assert.equal(stats.getHp(), stats.getDerivedStats().maxHealth);
  assert.equal(stats.getMana(), stats.getDerivedStats().maxMana);

  // Multi-level jump: lv2->3 (430) + lv3->4 (829) = 1259 XP needed from 0, with 50 carried -> 1300 XP gains 2 levels
  const multiLevel = stats.grantXp(1300);
  assert.ok(multiLevel);
  assert.equal(multiLevel.levelsGained, 2);
  assert.equal(stats.getUnspentStatPoints(), 3 + multiLevel.levelsGained * 3);
});

test('allocateStatPoint updates stats cleanly and rejects when unspentStatPoints is 0', () => {
  const denied = allocateStatPoint(DEFAULT_BASE_STATS, 0, 'strength');
  assert.equal(denied.allocated, false);
  assert.equal(denied.nextBaseStats.strength, 5);

  const equipment = createEmptyEquipment();
  const stats = new CharacterStatsSystem(equipment);
  stats.grantXp(140); // Level 2, 3 unspent points

  const beforeMaxHp = stats.getDerivedStats().maxHealth;
  assert.equal(stats.allocatePoint('vitality', equipment), true);
  assert.equal(stats.getBaseStats().vitality, 6);
  assert.equal(stats.getUnspentStatPoints(), 2);
  assert.equal(stats.getDerivedStats().maxHealth, beforeMaxHp + 6);
  assert.equal(stats.getHp(), beforeMaxHp + 6);

  assert.equal(stats.allocatePoint('agility', equipment), true);
  assert.equal(stats.getDerivedStats().dashCooldownMs, 1140);
});

test('evaluateArmorSetBonuses activates iron_set only when 3/3 pieces are equipped (+6 DEF, +20 Max HP)', () => {
  const partialEquipment: EquipmentState = {
    ...createEmptyEquipment(),
    helmet: makeEquipSlot('iron_helmet'),
    chest: makeEquipSlot('iron_chestplate'),
  };

  const partialBonuses = evaluateArmorSetBonuses(partialEquipment);
  assert.equal(partialBonuses.length, 1);
  assert.equal(partialBonuses[0].setId, 'iron_set');
  assert.equal(partialBonuses[0].equippedCount, 2);
  assert.equal(partialBonuses[0].active, false);

  const partialDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, partialEquipment);
  assert.equal(partialDerived.maxHealth, 130);
  assert.equal(partialDerived.defense, 4.5 + 4 + 7);

  const fullEquipment: EquipmentState = {
    ...partialEquipment,
    legs: makeEquipSlot('iron_greaves'),
  };

  const fullBonuses = evaluateArmorSetBonuses(fullEquipment);
  assert.equal(fullBonuses.length, 1);
  assert.equal(fullBonuses[0].setId, 'iron_set');
  assert.equal(fullBonuses[0].equippedCount, 3);
  assert.equal(fullBonuses[0].active, true);

  const fullDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullEquipment);
  // Item stats: helmet(4) + chestplate(7) + greaves(5) = 16 DEF; Set bonus: +6 DEF, +20 Max HP
  assert.equal(fullDerived.defense, 4.5 + 16 + 6);
  assert.equal(fullDerived.maxHealth, 130 + 20);
});

test('derived stat caps enforce max 75% crit chance, +40% move speed multiplier, and >=600ms dash cooldown', () => {
  const highAgi = computeDerivedCharacterStats(
    { strength: 5, agility: 300, intelligence: 5, vitality: 5, endurance: 5 },
    createEmptyEquipment()
  );

  assert.equal(highAgi.critChance, 0.75);
  assert.equal(highAgi.moveSpeedMultiplier, 1.4);
  assert.equal(highAgi.dashCooldownMs, 600);
});

test('normalizeCharacterProgression safely defaults missing/legacy fields and clamps out-of-range values', () => {
  const equipment = createEmptyEquipment();
  const fromUndefined = normalizeCharacterProgression(undefined, equipment);
  assert.equal(fromUndefined.level, 1);
  assert.equal(fromUndefined.xp, 0);
  assert.equal(fromUndefined.unspentStatPoints, 0);
  assert.deepEqual(fromUndefined.baseStats, DEFAULT_BASE_STATS);
  assert.equal(fromUndefined.hp, 130);
  assert.equal(fromUndefined.mana, 75);

  const clamped = normalizeCharacterProgression(
    {
      level: 5,
      xp: -20,
      unspentStatPoints: 4,
      baseStats: { strength: 12, agility: 8, intelligence: 7, vitality: 9, endurance: 6 },
      hp: 99999,
      mana: 99999,
    },
    equipment
  );
  assert.equal(clamped.level, 5);
  assert.equal(clamped.xp, 0);
  assert.equal(clamped.hp, 154); // 100 + 9*6
  assert.equal(clamped.mana, 85); // 50 + 7*5
});

test('CharacterStatsSystem passive mana regeneration ticks cleanly up to maxMana', () => {
  const equipment = createEmptyEquipment();
  const stats = new CharacterStatsSystem(equipment);
  assert.equal(stats.spendMana(15), true);
  assert.equal(stats.getMana(), 60);

  // 0.1s * 4.5/s = 0.45 -> not yet 1 whole mana
  assert.equal(stats.tickPassiveRegen(0.1), false);
  assert.equal(stats.getMana(), 60);

  // +0.2s -> 0.45 + 0.90 = 1.35 -> +1 mana
  assert.equal(stats.tickPassiveRegen(0.2), true);
  assert.equal(stats.getMana(), 61);

  // 5 seconds refills back to cap 75
  assert.equal(stats.tickPassiveRegen(5), true);
  assert.equal(stats.getMana(), 75);
});
