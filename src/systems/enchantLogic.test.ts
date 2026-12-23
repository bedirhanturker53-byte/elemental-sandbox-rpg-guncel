import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllEnchants, getEnchantById } from '../data/EnchantRegistry';
import { getItemById } from '../data/ItemRegistry';
import { InventorySystem } from './InventorySystem';
import {
  aggregateEquipmentEnchantBonuses,
  applyEnchantToSlot,
  canApplyEnchantToItem,
} from './enchantLogic';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';

test('EnchantRegistry defines all 6 v1.4.0 enchants and canApplyEnchantToItem enforces weapon vs armor/accessory targets', () => {
  assert.equal(getAllEnchants().length, 6);

  const sword = getItemById('iron_sword');
  const armor = getItemById('iron_chestplate');
  const ring = getItemById('fire_ring');
  const wood = getItemById('wood');
  assert.ok(sword && armor && ring && wood);

  assert.equal(canApplyEnchantToItem(sword, 'vampiric').ok, true);
  assert.equal(canApplyEnchantToItem(sword, 'blazing_edge').ok, true);
  assert.equal(canApplyEnchantToItem(sword, 'tidal_grip').ok, true);
  assert.equal(canApplyEnchantToItem(sword, 'gale_strike').ok, true);
  assert.equal(canApplyEnchantToItem(sword, 'stone_ward').ok, false);
  assert.equal(canApplyEnchantToItem(sword, 'wind_step').ok, false);

  assert.equal(canApplyEnchantToItem(armor, 'stone_ward').ok, true);
  assert.equal(canApplyEnchantToItem(armor, 'wind_step').ok, true);
  assert.equal(canApplyEnchantToItem(ring, 'wind_step').ok, true);
  assert.equal(canApplyEnchantToItem(armor, 'vampiric').ok, false);
  assert.equal(canApplyEnchantToItem(wood, 'vampiric').ok, false);
});

test('applyEnchantToSlot is strictly atomic on insufficient copper/materials and writes enchantId on success', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, { itemId: 'iron_sword', count: 1, rarity: 'common', upgradeLevel: 0 });
  inv.addItem('fire_crystal', 2);
  inv.addItem('obsidian', 2);

  const failCopper = applyEnchantToSlot({
    targetRef: { container: 'hotbar', index: 0 },
    enchantId: 'blazing_edge',
    inventory: inv,
    wallet: { copper: 50, ancientTokens: 0 },
  });
  assert.equal(failCopper.ok, false);
  assert.equal(failCopper.nextWallet.copper, 50);
  assert.equal(inv.countItem('fire_crystal'), 2);
  assert.equal(inv.countItem('obsidian'), 2);
  assert.equal(inv.getSlot(0)?.enchantId, undefined);

  inv.removeItem('obsidian', 1);
  const failMat = applyEnchantToSlot({
    targetRef: { container: 'hotbar', index: 0 },
    enchantId: 'blazing_edge',
    inventory: inv,
    wallet: { copper: 500, ancientTokens: 1 },
  });
  assert.equal(failMat.ok, false);
  assert.equal(failMat.nextWallet.copper, 500);
  assert.equal(inv.countItem('fire_crystal'), 2);
  assert.equal(inv.countItem('obsidian'), 1);
  assert.equal(inv.getSlot(0)?.enchantId, undefined);

  inv.addItem('obsidian', 1);
  const enchant = getEnchantById('blazing_edge');
  assert.ok(enchant);
  const okRes = applyEnchantToSlot({
    targetRef: { container: 'hotbar', index: 0 },
    enchantId: 'blazing_edge',
    inventory: inv,
    wallet: { copper: 500, ancientTokens: 1 },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.nextWallet.copper, 500 - enchant.copperCost);
  assert.equal(okRes.nextWallet.ancientTokens, 1);
  assert.equal(inv.countItem('fire_crystal'), 0);
  assert.equal(inv.countItem('obsidian'), 0);
  assert.equal(inv.getSlot(0)?.enchantId, 'blazing_edge');

  inv.addItem('fire_crystal', 2);
  inv.addItem('obsidian', 2);
  const dupRes = applyEnchantToSlot({
    targetRef: { container: 'hotbar', index: 0 },
    enchantId: 'blazing_edge',
    inventory: inv,
    wallet: okRes.nextWallet,
  });
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.nextWallet.copper, okRes.nextWallet.copper);
  assert.equal(inv.countItem('fire_crystal'), 2);
});

test('InventorySystem separates enchanted slots from unenchanted stacks and preserves enchantId across moves, equip, and sort', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
    enchantId: 'stone_ward',
  });
  inv.setHotbarSlot(1, {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });

  const eqRes = inv.equipItem({ container: 'hotbar', index: 0 });
  assert.equal(eqRes, true);
  assert.equal(inv.getEquipmentSlot('chest')?.enchantId, 'stone_ward');

  inv.moveOrSwapSlot({ container: 'equipment', slotKey: 'chest' }, { container: 'main', index: 4 });
  inv.moveOrSwapSlot({ container: 'hotbar', index: 1 }, { container: 'main', index: 5 });
  assert.equal(inv.getMainSlot(4)?.enchantId, 'stone_ward');
  assert.equal(inv.getMainSlot(5)?.enchantId, undefined);

  inv.sortInventory('main');
  const mainSlots = inv.getFullSnapshot().main.filter((s) => s !== null);
  assert.equal(mainSlots.length, 2);
  assert.equal(mainSlots.filter((s) => s?.enchantId === 'stone_ward').length, 1);
  assert.equal(mainSlots.filter((s) => s?.enchantId === undefined).length, 1);
});

test('aggregateEquipmentEnchantBonuses and computeDerivedCharacterStats apply stone_ward and wind_step once without double-counting', () => {
  const inv = new InventorySystem(false);
  inv.setHotbarSlot(0, { itemId: 'iron_chestplate', count: 1, rarity: 'common', upgradeLevel: 0 });
  inv.setHotbarSlot(1, { itemId: 'fire_ring', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.equipItem({ container: 'hotbar', index: 0 });
  inv.equipItem({ container: 'hotbar', index: 1 });

  const plainDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, inv.getEquipment());

  inv.applyEnchantAtRef({ container: 'equipment', slotKey: 'chest' }, 'stone_ward');
  inv.applyEnchantAtRef({ container: 'equipment', slotKey: 'ring1' }, 'wind_step');

  const bonuses = aggregateEquipmentEnchantBonuses(inv.getEquipment());
  assert.equal(bonuses.defenseBonus, 6);
  assert.ok(Math.abs(bonuses.allElementResistanceBonus - 0.06) < 1e-6);
  assert.ok(Math.abs(bonuses.moveSpeedBonusRatio - 0.1) < 1e-6);
  assert.ok(Math.abs(bonuses.dashCooldownReductionRatio - 0.1) < 1e-6);

  const enchantedDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, inv.getEquipment());
  assert.equal(enchantedDerived.defense - plainDerived.defense, 6);
  assert.ok(
    Math.abs(
      (enchantedDerived.equipmentResistances.fire ?? 0) -
        (plainDerived.equipmentResistances.fire ?? 0) -
        0.06
    ) < 1e-6
  );
  assert.ok(
    Math.abs(
      (enchantedDerived.equipmentResistances.water ?? 0) -
        (plainDerived.equipmentResistances.water ?? 0) -
        0.06
    ) < 1e-6
  );
  assert.ok(
    Math.abs(enchantedDerived.moveSpeedMultiplier - plainDerived.moveSpeedMultiplier - 0.1) < 1e-6
  );
  assert.ok(enchantedDerived.dashCooldownMs < plainDerived.dashCooldownMs);
});
