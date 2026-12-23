import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type { EquipmentState, InventorySlot } from '../data/types';
import {
  computeFallDamage,
  DEFAULT_ACCESSORY_ABILITIES,
  FALL_DAMAGE_SAFE_TILES,
  formatActiveAccessorySummary,
  getAccessoryAbilityLines,
  INITIAL_SPRINT_STATE,
  isCombinableAccessory,
  isOreOrChestSenseBlock,
  resolveAccessoryAbilities,
  SPRINT_ACTIVATION_SEC,
  stepSprintState,
} from './accessoryAbilityLogic';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import { computeWeaponAttackDamage } from './combatActionLogic';

function makeSlot(itemId: string): InventorySlot {
  return {
    itemId,
    count: 1,
    rarity: getItemById(itemId)?.baseRarity ?? 'uncommon',
    upgradeLevel: 0,
  };
}

function emptyEquipment(): EquipmentState {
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

describe('v2.7.0 accessoryAbilityLogic', () => {
  it('returns DEFAULT_ACCESSORY_ABILITIES when no accessories are equipped', () => {
    const resolved = resolveAccessoryAbilities(emptyEquipment());
    assert.deepEqual(resolved, DEFAULT_ACCESSORY_ABILITIES);
    assert.equal(formatActiveAccessorySummary(resolved), 'Aktif özel aksesuar yeteneği yok');
  });

  it('resolves base accessories and combined legendary accessories cleanly from any of the 4 universal slots', () => {
    const eq: EquipmentState = {
      ...emptyEquipment(),
      ring1: makeSlot('skywalker_boots'),
      ring2: makeSlot('mountaineer_gear'),
      necklace: makeSlot('harmony_band'),
      trinket: makeSlot('spelunker_charm'),
    };
    const resolved = resolveAccessoryAbilities(eq);
    assert.equal(resolved.canDoubleJump, true);
    assert.equal(resolved.canSprint, true);
    assert.equal(resolved.sprintSpeedMultiplier, 1.45);
    assert.equal(resolved.fallDamageImmune, true);
    assert.equal(resolved.canWallClimb, true);
    assert.equal(resolved.hpRegenPerSec, 2.5);
    assert.equal(resolved.manaRegenMultiplier, 1.45);
    assert.equal(resolved.oreSenseRadiusTiles, 12);
    assert.equal(resolved.magnetRadiusMultiplier, 2.8);
    assert.equal(resolved.knockbackImmune, false);
    assert.equal(resolved.lavaDamageMultiplier, 1);

    const summary = formatActiveAccessorySummary(resolved);
    assert.ok(summary.includes('Çift Zıplama'));
    assert.ok(summary.includes('Sprint'));
    assert.ok(summary.includes('Duvar Tırmanışı'));
    assert.ok(summary.includes('Düşme Koruması'));
    assert.ok(summary.includes('Cevher 12b'));
    assert.ok(summary.includes('Mıknatıs ×2.8'));
  });

  it('prevents double-counting when overlapping base + combined accessories are equipped simultaneously', () => {
    // Wearing Wind Boots (1.38x) + Skywalker Boots (1.45x) + Obsidian Skull (0.5x lava) + Obsidian Emblem (0.4x lava, KB immune)
    const eq: EquipmentState = {
      ...emptyEquipment(),
      ring1: makeSlot('wind_boots'),
      ring2: makeSlot('skywalker_boots'),
      necklace: makeSlot('obsidian_skull'),
      trinket: makeSlot('obsidian_emblem'),
    };
    const resolved = resolveAccessoryAbilities(eq);
    assert.equal(resolved.sprintSpeedMultiplier, 1.45, 'Strongest sprint multiplier wins cleanly without multiplying');
    assert.equal(resolved.lavaDamageMultiplier, 0.4, 'Lowest lava damage multiplier wins cleanly');
    assert.equal(resolved.knockbackImmune, true);
  });

  it('stepSprintState activates sprint after 0.65s continuous ground running and resets on stop or turn', () => {
    let state = INITIAL_SPRINT_STATE;
    let dustCount = 0;

    // Run right for 0.60s -> not yet sprinting
    for (let i = 0; i < 12; i += 1) {
      const step = stepSprintState(state, {
        grounded: true,
        moveAxis: 1,
        canSprint: true,
        sprintSpeedMultiplier: 1.38,
        dtSec: 0.05,
      });
      state = step.state;
      assert.equal(step.speedMultiplier, 1);
      assert.equal(state.isSprinting, false);
    }

    // One more 0.05s step reaches 0.65s -> sprint activates & emits first dust burst
    const activateStep = stepSprintState(state, {
      grounded: true,
      moveAxis: 1,
      canSprint: true,
      sprintSpeedMultiplier: 1.38,
      dtSec: 0.05,
    });
    state = activateStep.state;
    assert.ok(state.runDurationSec >= SPRINT_ACTIVATION_SEC);
    assert.equal(state.isSprinting, true);
    assert.equal(activateStep.speedMultiplier, 1.38);
    if (activateStep.sprintDustTriggered) dustCount += 1;
    assert.equal(dustCount, 1);

    // Jumping while holding same direction preserves sprint momentum in mid-air
    const airStep = stepSprintState(state, {
      grounded: false,
      moveAxis: 1,
      canSprint: true,
      sprintSpeedMultiplier: 1.38,
      dtSec: 0.05,
    });
    assert.equal(airStep.speedMultiplier, 1.38);
    assert.equal(airStep.sprintDustTriggered, false);

    // Turning to opposite direction resets sprint immediately
    const turnStep = stepSprintState(airStep.state, {
      grounded: true,
      moveAxis: -1,
      canSprint: true,
      sprintSpeedMultiplier: 1.38,
      dtSec: 0.05,
    });
    assert.equal(turnStep.speedMultiplier, 1);
    assert.equal(turnStep.state.isSprinting, false);

    // Stopping resets completely
    const stopStep = stepSprintState(turnStep.state, {
      grounded: true,
      moveAxis: 0,
      canSprint: true,
      sprintSpeedMultiplier: 1.38,
      dtSec: 0.05,
    });
    assert.deepEqual(stopStep.state, INITIAL_SPRINT_STATE);
  });

  it('computeFallDamage deals 0 for safe falls (<= 16 tiles), scales above threshold, and always returns 0 when fallDamageImmune', () => {
    assert.equal(computeFallDamage(0, false), 0);
    assert.equal(computeFallDamage(FALL_DAMAGE_SAFE_TILES, false), 0);
    assert.ok(computeFallDamage(FALL_DAMAGE_SAFE_TILES + 1, false) > 0);
    assert.equal(computeFallDamage(FALL_DAMAGE_SAFE_TILES + 10, false), 40);
    assert.equal(computeFallDamage(FALL_DAMAGE_SAFE_TILES + 40, true), 0);
    assert.equal(computeFallDamage(Number.NaN, false), 0);
  });

  it('formats localized tooltip lines, combinable badges, and ore/chest sense block filters accurately', () => {
    const cloudBottle = getItemById('cloud_bottle');
    const skywalker = getItemById('skywalker_boots');
    assert.ok(cloudBottle);
    assert.ok(skywalker);

    assert.equal(isCombinableAccessory(cloudBottle), true);
    assert.equal(isCombinableAccessory(skywalker), false);

    const cloudLines = getAccessoryAbilityLines(cloudBottle);
    assert.equal(cloudLines.length, 1);
    assert.ok(cloudLines[0].includes('Çift Zıplama'));

    const skywalkerLines = getAccessoryAbilityLines(skywalker);
    assert.equal(skywalkerLines.length, 3);

    assert.equal(isOreOrChestSenseBlock(BLOCK_ID.GOLD_ORE), true);
    assert.equal(isOreOrChestSenseBlock(BLOCK_ID.DUNGEON_CHEST), true);
    assert.equal(isOreOrChestSenseBlock(BLOCK_ID.LOCKED_BOSS_CHEST), true);
    assert.equal(isOreOrChestSenseBlock(BLOCK_ID.STONE), false);
    assert.equal(isOreOrChestSenseBlock(BLOCK_ID.DIRT), false);
  });

  it('v4.2.1/v4.6.0 resolves acc_expert_void_iris and acc_expert_solar_crown bonuses and applies +18% magic & physical damage cleanly', () => {
    const voidIris = getItemById('acc_expert_void_iris');
    const solarCrown = getItemById('acc_expert_solar_crown');
    const voidStaff = getItemById('staff_void_singularity');
    const eclipseBlade = getItemById('blade_solar_eclipse');
    assert.ok(voidIris && solarCrown && voidStaff && eclipseBlade);

    // 1. Void Iris: +18% magic damage, +12 armor penetration, +16% critChance stat
    const eqVoid: EquipmentState = { ...emptyEquipment(), ring1: makeSlot('acc_expert_void_iris') };
    const voidAbilities = resolveAccessoryAbilities(eqVoid);
    assert.equal(voidAbilities.magicDamageBonusRatio, 0.18);
    assert.equal(voidAbilities.armorPenetration, 12);
    assert.equal(voidAbilities.physicalDamageBonusRatio, 0);

    const baseDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEquipment());
    const voidDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, eqVoid);
    assert.equal(voidDerived.accessoryMagicDamageBonusRatio, 0.18);
    assert.equal(voidDerived.accessoryArmorPenetration, 12);
    assert.ok(voidDerived.critChance > baseDerived.critChance + 0.15);

    const baseMagicHit = computeWeaponAttackDamage({
      weapon: voidStaff,
      attackType: 'normal',
      derived: baseDerived,
      critRoll: 0.99,
    });
    const irisMagicHit = computeWeaponAttackDamage({
      weapon: voidStaff,
      attackType: 'normal',
      derived: voidDerived,
      critRoll: 0.99,
    });
    assert.ok(
      irisMagicHit.damage > baseMagicHit.damage,
      `Expected Void Iris +18% magic dmg (${irisMagicHit.damage}) > base (${baseMagicHit.damage})`
    );

    // 2. Solar Crown: +18% physical damage, +14 DEF, 30% fire & 35% lava reduction
    const eqSolar: EquipmentState = {
      ...emptyEquipment(),
      necklace: makeSlot('acc_expert_solar_crown'),
    };
    const solarAbilities = resolveAccessoryAbilities(eqSolar);
    assert.equal(solarAbilities.physicalDamageBonusRatio, 0.18);
    assert.equal(solarAbilities.fireDamageReductionRatio, 0.3);
    assert.equal(solarAbilities.lavaDamageMultiplier, 0.65);

    const solarDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, eqSolar);
    assert.equal(solarDerived.accessoryPhysicalDamageBonusRatio, 0.18);
    assert.ok(solarDerived.defense >= baseDerived.defense + 14);

    const basePhysHit = computeWeaponAttackDamage({
      weapon: eclipseBlade,
      attackType: 'normal',
      derived: baseDerived,
      critRoll: 0.99,
    });
    const crownPhysHit = computeWeaponAttackDamage({
      weapon: eclipseBlade,
      attackType: 'normal',
      derived: solarDerived,
      critRoll: 0.99,
    });
    assert.ok(
      crownPhysHit.damage > basePhysHit.damage,
      `Expected Solar Crown +18% physical dmg (${crownPhysHit.damage}) > base (${basePhysHit.damage})`
    );

    // Tooltip & DevTools summary coverage
    assert.ok(getAccessoryAbilityLines(voidIris).length >= 2);
    assert.ok(getAccessoryAbilityLines(solarCrown).length >= 2);
    const combinedSummary = formatActiveAccessorySummary(
      resolveAccessoryAbilities({
        ...emptyEquipment(),
        ring1: makeSlot('acc_expert_void_iris'),
        necklace: makeSlot('acc_expert_solar_crown'),
      })
    );
    assert.ok(combinedSummary.includes('Büyü +%18'));
    assert.ok(combinedSummary.includes('Fiziksel +%18'));
  });
});
