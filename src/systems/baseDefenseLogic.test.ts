import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, getBlockById, WALL_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type { DisplayStandData, InventorySlot } from '../data/types';
import { ALL_ARMOR_PALETTE_KEYS, ARMOR_PALETTE_BY_KEY, resolveArmorPaletteKey } from '../game/entities/armorVisualLogic';
import { WorldData } from '../world/WorldData';
import {
  canPlaceOnWeaponRack,
  computeTurretCooldown,
  getTurretProfileByBlockId,
  interactWithDisplayStand,
  isDisplayStandBlockId,
  isTurretBlockId,
  normalizeDisplayStands,
  normalizeTurretStates,
  selectTurretTarget,
  TURRET_MAX_ACTIVE_EVAL,
  TURRET_PROFILES,
  TURRET_WIRED_COOLDOWN_MULTIPLIER,
} from './baseDefenseLogic';
import { validateHousingRoom } from './housingLogic';

test('v3.6.0 Turret profiles define all 3 turrets, 20% wired fire-rate boost, max 16 eval cap, and nearest-target selection', () => {
  assert.equal(TURRET_MAX_ACTIVE_EVAL, 16);
  assert.equal(TURRET_WIRED_COOLDOWN_MULTIPLIER, 0.8);

  const arrow = getTurretProfileByBlockId(BLOCK_ID.TURRET_ARROW);
  const flame = getTurretProfileByBlockId(BLOCK_ID.TURRET_FLAME);
  const storm = getTurretProfileByBlockId(BLOCK_ID.TURRET_STORM);

  assert.ok(arrow && flame && storm);
  assert.equal(arrow.rangePx, 220);
  assert.equal(arrow.damage, 18);
  assert.equal(arrow.baseCooldownSec, 1.15);

  assert.equal(flame.rangePx, 190);
  assert.equal(flame.damage, 24);
  assert.equal(flame.statusEffectId, 'burning');

  assert.equal(storm.rangePx, 250);
  assert.equal(storm.damage, 30);
  assert.equal(storm.statusEffectId, 'shocked');
  assert.equal(storm.chainLightningCount, 1);

  assert.equal(isTurretBlockId(BLOCK_ID.TURRET_ARROW), true);
  assert.equal(isTurretBlockId(BLOCK_ID.TURRET_FLAME), true);
  assert.equal(isTurretBlockId(BLOCK_ID.TURRET_STORM), true);
  assert.equal(isTurretBlockId(BLOCK_ID.STONE), false);

  // Wired turret fires 20% faster (cooldown * 0.80)
  assert.equal(computeTurretCooldown(1.0, false), 1.0);
  assert.equal(computeTurretCooldown(1.0, true), 0.8);
  assert.ok(
    computeTurretCooldown(TURRET_PROFILES.turret_storm.baseCooldownSec, true) <
      computeTurretCooldown(TURRET_PROFILES.turret_storm.baseCooldownSec, false)
  );

  // Target selection picks nearest alive hostile target inside range and ignores dead or out-of-range
  const target = selectTurretTarget(100, 100, 220, [
    { id: 'dead_close', x: 110, y: 100, isHostile: true, alive: false },
    { id: 'far', x: 500, y: 100, isHostile: true, alive: true },
    { id: 'mid', x: 250, y: 100, isHostile: true, alive: true },
    { id: 'near', x: 160, y: 110, isHostile: true, alive: true },
  ]);
  assert.equal(target?.id, 'near');
  assert.equal(
    selectTurretTarget(100, 100, 50, [{ id: 'far', x: 200, y: 100, isHostile: true, alive: true }]),
    null
  );
});

test('v3.6.0 Armor Mannequin equips, swaps, and retrieves helmet/chest/legs with 100% lossless metadata preservation', () => {
  assert.equal(isDisplayStandBlockId(BLOCK_ID.ARMOR_MANNEQUIN), true);
  assert.equal(isDisplayStandBlockId(BLOCK_ID.WEAPON_RACK), true);

  let stand: DisplayStandData = {
    type: 'mannequin',
    items: [null, null, null],
  };

  const legendaryHelm: InventorySlot = {
    itemId: 'meteor_helmet',
    count: 1,
    rarity: 'legendary',
    rolledRarity: 'legendary',
    upgradeLevel: 5,
    enchantId: 'stone_ward',
    socketedGems: ['fire_ruby', 'water_sapphire'],
    purity: 'flawless',
  };
  const helmDef = getItemById('meteor_helmet');
  assert.ok(helmDef);

  // Equip helmet onto empty mannequin
  const step1 = interactWithDisplayStand(stand, legendaryHelm, helmDef);
  assert.equal(step1.changed, true);
  assert.equal(step1.action, 'equipped');
  assert.equal(step1.consumedFromHeld, true);
  assert.equal(step1.returnedItem, null);
  assert.deepEqual(step1.nextStand.items[0], legendaryHelm);
  stand = step1.nextStand;

  // Swap helmet with another helmet preserving full metadata both ways
  const ironHelm: InventorySlot = {
    itemId: 'iron_helmet',
    count: 1,
    rarity: 'rare',
    rolledRarity: 'rare',
    upgradeLevel: 2,
  };
  const step2 = interactWithDisplayStand(stand, ironHelm, getItemById('iron_helmet'));
  assert.equal(step2.changed, true);
  assert.equal(step2.action, 'swapped');
  assert.equal(step2.consumedFromHeld, true);
  assert.deepEqual(step2.returnedItem, legendaryHelm);
  assert.deepEqual(step2.nextStand.items[0], ironHelm);
  stand = step2.nextStand;

  // Empty-handed right-click retrieves stored piece losslessly
  const step3 = interactWithDisplayStand(stand, null, undefined);
  assert.equal(step3.changed, true);
  assert.equal(step3.action, 'retrieved');
  assert.equal(step3.consumedFromHeld, false);
  assert.deepEqual(step3.returnedItem, ironHelm);
  assert.equal(step3.nextStand.items[0], null);

  // Non-armor item on empty mannequin rejected cleanly
  const dirtSlot: InventorySlot = { itemId: 'dirt', count: 10, rarity: 'common', upgradeLevel: 0 };
  const reject = interactWithDisplayStand(step3.nextStand, dirtSlot, getItemById('dirt'));
  assert.equal(reject.changed, false);
  assert.equal(reject.action, 'incompatible');
});

test('v3.6.0 Weapon Rack hangs, swaps, and retrieves weapons/tools losslessly and rejects blocks', () => {
  let rack: DisplayStandData = {
    type: 'weapon_rack',
    items: [null],
  };

  const bladeSlot: InventorySlot = {
    itemId: 'fire_iron_sword',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 4,
    enchantId: 'blazing_edge',
    socketedGems: ['air_topaz'],
  };
  const bladeDef = getItemById('fire_iron_sword');
  assert.ok(bladeDef);
  assert.equal(canPlaceOnWeaponRack(bladeDef), true);
  assert.equal(canPlaceOnWeaponRack(getItemById('dirt')), false);

  const hang = interactWithDisplayStand(rack, bladeSlot, bladeDef);
  assert.equal(hang.changed, true);
  assert.equal(hang.action, 'equipped');
  assert.equal(hang.consumedFromHeld, true);
  assert.deepEqual(hang.nextStand.items[0], bladeSlot);
  rack = hang.nextStand;

  const retrieve = interactWithDisplayStand(rack, null, undefined);
  assert.equal(retrieve.changed, true);
  assert.equal(retrieve.action, 'retrieved');
  assert.deepEqual(retrieve.returnedItem, bladeSlot);
  assert.equal(retrieve.nextStand.items[0], null);
});

test('v3.6.0 Chandelier satisfies NPC room light requirement and Bookshelf satisfies NPC room table requirement', () => {
  const world = new WorldData('small');
  // Build a closed 9x6 room (interior 7x4 = 28 tiles) at x: 20..28, y: 20..25
  for (let x = 20; x <= 28; x += 1) {
    world.setFg(x, 20, BLOCK_ID.STONE);
    world.setFg(x, 25, BLOCK_ID.STONE);
  }
  for (let y = 20; y <= 25; y += 1) {
    world.setFg(20, y, BLOCK_ID.STONE);
    world.setFg(28, y, BLOCK_ID.STONE);
  }
  for (let y = 21; y <= 24; y += 1) {
    for (let x = 21; x <= 27; x += 1) {
      world.setBg(x, y, WALL_ID.STONE_WALL);
    }
  }
  // Door on left wall
  world.setFg(20, 24, BLOCK_ID.WOODEN_DOOR_CLOSED);
  // Chair + Chandelier (light=14) + Bookshelf (housingRole='table') — NO torch or wooden table!
  world.setFg(22, 24, BLOCK_ID.WOODEN_CHAIR);
  world.setFg(24, 21, BLOCK_ID.CHANDELIER_IRON);
  world.setFg(25, 24, BLOCK_ID.BOOKSHELF_ORNATE);

  assert.equal(getBlockById(BLOCK_ID.CHANDELIER_IRON)?.lightEmission, 14);
  assert.equal(getBlockById(BLOCK_ID.BOOKSHELF_ORNATE)?.housingRole, 'table');

  const check = validateHousingRoom(world, 24, 23);
  assert.equal(check.valid, true, `Expected room valid, got missing: ${check.missingReasons.join(', ')}`);
  assert.equal(check.hasLight, true);
  assert.equal(check.hasTable, true);
  assert.equal(check.hasChair, true);
});

test('v4.3.0 All 18 armor palettes resolve cleanly for mannequin overlays and save normalizers sanitize invalid input', () => {
  assert.equal(ALL_ARMOR_PALETTE_KEYS.length, 18);
  for (const key of ALL_ARMOR_PALETTE_KEYS) {
    assert.ok(ARMOR_PALETTE_BY_KEY[key]);
  }
  assert.equal(resolveArmorPaletteKey(getItemById('meteor_helmet')), 'meteor');
  assert.equal(resolveArmorPaletteKey(getItemById('iron_chestplate')), 'iron');
  assert.equal(resolveArmorPaletteKey(getItemById('void_helmet')), 'void');
  assert.equal(resolveArmorPaletteKey(getItemById('solarium_chestplate')), 'solarium');
  assert.equal(resolveArmorPaletteKey(getItemById('abyss_chestplate')), 'abyss');

  assert.deepEqual(normalizeTurretStates(undefined), {});
  assert.deepEqual(normalizeDisplayStands(undefined), {});
  const t = normalizeTurretStates({ '10,20': { enabled: false }, bad: 'nope' });
  assert.deepEqual(t, { '10,20': { enabled: false } });
});
