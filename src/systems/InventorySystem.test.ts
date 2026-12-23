import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import {
  AMMO_SLOTS_SIZE,
  canEquipItemInSlot,
  compareItemWithEquipped,
  computeEquipmentStats,
  HOTBAR_SIZE,
  InventorySystem,
  isAmmoItem,
  isOffhandLightItem,
  MAIN_INVENTORY_SIZE,
  TOTAL_INVENTORY_SLOTS,
  type ItemCollectedEventPayload,
} from './InventorySystem';

test('InventorySystem initializes with starter kit in hotbar and empty 30-slot main + 7-slot equipment', () => {
  const inv = new InventorySystem(true);
  const snap = inv.getHotbarSnapshot();
  const full = inv.getFullSnapshot();

  assert.equal(snap.slots.length, HOTBAR_SIZE);
  assert.equal(full.main.length, MAIN_INVENTORY_SIZE);
  assert.equal(snap.selectedIndex, 0);

  assert.deepEqual(snap.slots[0], {
    itemId: 'wooden_sword',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });
  assert.deepEqual(snap.slots[1], {
    itemId: 'wooden_axe',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });
  assert.deepEqual(snap.slots[2], {
    itemId: 'wooden_pickaxe',
    count: 1,
    rarity: 'common',
    upgradeLevel: 0,
  });

  for (let i = 3; i < HOTBAR_SIZE; i += 1) {
    assert.equal(snap.slots[i], null);
  }
  for (let i = 0; i < MAIN_INVENTORY_SIZE; i += 1) {
    assert.equal(full.main[i], null);
  }
  assert.deepEqual(computeEquipmentStats(full.equipment), {
    defense: 0,
    elementalDamage: 0,
    maxHealth: 0,
    moveSpeed: 0,
  });
});

test('InventorySystem merges matching stacks and overflows past stackLimit', () => {
  const inv = new InventorySystem(false);
  const dirtDef = getItemById('dirt');
  assert.ok(dirtDef);
  assert.equal(dirtDef.stackLimit, 999);

  const first = inv.addItem('dirt', 950);
  assert.equal(first.added, 950);
  assert.equal(first.leftover, 0);

  const second = inv.addItem('dirt', 100);
  assert.equal(second.added, 100);
  assert.equal(second.leftover, 0);

  assert.equal(inv.getSlot(0)?.count, 999);
  assert.equal(inv.getSlot(1)?.itemId, 'dirt');
  assert.equal(inv.getSlot(1)?.count, 51);

  const crystalDef = getItemById('fire_crystal');
  assert.ok(crystalDef);
  assert.equal(crystalDef.stackLimit, 500);

  inv.addItem('fire_crystal', 480, 'rare');
  inv.addItem('fire_crystal', 50, 'rare');
  assert.equal(inv.getSlot(2)?.count, 500);
  assert.equal(inv.getSlot(3)?.count, 30);
});

test('InventorySystem never merges different rarities or upgrade levels', () => {
  const inv = new InventorySystem(false);

  inv.addItem('fire_crystal', 5, 'rare', 0);
  inv.addItem('fire_crystal', 5, 'epic', 0);
  inv.addItem('fire_crystal', 3, 'rare', 1);
  inv.addItem('fire_crystal', 2, 'rare', 0);

  assert.deepEqual(inv.getSlot(0), {
    itemId: 'fire_crystal',
    count: 7,
    rarity: 'rare',
    upgradeLevel: 0,
  });
  assert.deepEqual(inv.getSlot(1), {
    itemId: 'fire_crystal',
    count: 5,
    rarity: 'epic',
    upgradeLevel: 0,
  });
  assert.deepEqual(inv.getSlot(2), {
    itemId: 'fire_crystal',
    count: 3,
    rarity: 'rare',
    upgradeLevel: 1,
  });
  assert.equal(inv.getSlot(3), null);
});

test('InventorySystem overflows from 10-slot hotbar into 30-slot main inventory and reports leftover when all 40 slots are full', () => {
  const inv = new InventorySystem(false);

  // Fill hotbar (10) + main (30) = 40 non-stackable pickaxes
  for (let i = 0; i < TOTAL_INVENTORY_SLOTS; i += 1) {
    const res = inv.addItem('wooden_pickaxe', 1);
    assert.equal(res.added, 1);
    assert.equal(res.leftover, 0);
  }

  assert.equal(inv.getSlot(9)?.itemId, 'wooden_pickaxe');
  assert.equal(inv.getMainSlot(0)?.itemId, 'wooden_pickaxe');
  assert.equal(inv.getMainSlot(MAIN_INVENTORY_SIZE - 1)?.itemId, 'wooden_pickaxe');

  // Adding dirt when all 40 slots are full returns full leftover
  const overflow = inv.addItem('dirt', 12);
  assert.equal(overflow.added, 0);
  assert.equal(overflow.leftover, 12);

  // Free slot 9 in hotbar, put 990 dirt, verify partial leftover
  inv.selectSlot(9);
  assert.equal(inv.consumeSelectedItem(1), true);
  assert.equal(inv.getSlot(9), null);

  inv.addItem('dirt', 990);
  const partial = inv.addItem('dirt', 25);
  assert.equal(partial.added, 9);
  assert.equal(partial.leftover, 16);
  assert.equal(inv.getSlot(9)?.count, 999);
});

test('InventorySystem consumes selected item, clears at zero, and supports selection wraparound', () => {
  const collected: ItemCollectedEventPayload[] = [];
  const inv = new InventorySystem(false, (payload) => collected.push(payload));

  const res = inv.addItem('torch', 2, 'common', 0, true);
  assert.equal(res.added, 2);
  assert.equal(collected.length, 1);
  assert.deepEqual(collected[0], { itemId: 'torch', count: 2, rarity: 'common' });

  inv.selectSlot(0);
  assert.equal(inv.consumeSelectedItem(1), true);
  assert.equal(inv.getSelectedSlot()?.count, 1);

  assert.equal(inv.consumeSelectedItem(1), true);
  assert.equal(inv.getSelectedSlot(), null);

  assert.equal(inv.consumeSelectedItem(1), false);

  assert.equal(inv.cycleSlot(-1), HOTBAR_SIZE - 1);
  assert.equal(inv.cycleSlot(1), 0);
});

test('InventorySystem enforces equipment slot types (helmet != accessory), flexible 4 accessory slots, and duplicate prevention', () => {
  const inv = new InventorySystem(false);
  inv.setMainSlot(0, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'fire_ring', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(2, { itemId: 'fire_ring', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(3, { itemId: 'dirt', count: 10, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(4, { itemId: 'wind_boots', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inv.setMainSlot(5, { itemId: 'cloud_bottle', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inv.setMainSlot(6, { itemId: 'obsidian_skull', count: 1, rarity: 'rare', upgradeLevel: 0 });

  // Strict armor vs universal accessory validation
  assert.equal(canEquipItemInSlot('iron_helmet', 'helmet'), true);
  assert.equal(canEquipItemInSlot('iron_helmet', 'ring1'), false);
  assert.equal(canEquipItemInSlot('fire_ring', 'ring1'), true);
  assert.equal(canEquipItemInSlot('fire_ring', 'ring2'), true);
  assert.equal(canEquipItemInSlot('fire_ring', 'necklace'), true);
  assert.equal(canEquipItemInSlot('fire_ring', 'trinket'), true);
  assert.equal(canEquipItemInSlot('wind_boots', 'ring1'), true);
  assert.equal(canEquipItemInSlot('cloud_bottle', 'necklace'), true);
  assert.equal(canEquipItemInSlot('dirt', 'helmet'), false);

  // Attempting to move helmet into ring1 must fail and preserve both slots
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 0 }, { container: 'equipment', slotKey: 'ring1' }),
    false
  );
  assert.equal(inv.getEquipmentSlot('ring1'), null);
  assert.equal(inv.getMainSlot(0)?.itemId, 'iron_helmet');

  // Compare helmet before equipping
  const diffBefore = compareItemWithEquipped('iron_helmet', inv.getEquipment());
  assert.ok(diffBefore);
  assert.equal(diffBefore.targetSlot, 'helmet');
  assert.equal(diffBefore.diffs.defense, 4);

  // Equip helmet + 1st fire_ring
  assert.equal(inv.equipItem({ container: 'main', index: 0 }), true);
  assert.equal(inv.equipItem({ container: 'main', index: 1 }), true);

  // Equipping a 2nd identical fire_ring MUST be rejected (duplicate accessory prevention)
  assert.equal(inv.equipItem({ container: 'main', index: 2 }), false);
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 2 }, { container: 'equipment', slotKey: 'ring2' }),
    false
  );
  assert.equal(inv.getMainSlot(2)?.itemId, 'fire_ring');

  // Equip 3 more distinct accessories (trinket/ring/necklace types) across remaining universal slots
  assert.equal(inv.equipItem({ container: 'main', index: 4 }), true);
  assert.equal(inv.equipItem({ container: 'main', index: 5 }), true);
  assert.equal(inv.equipItem({ container: 'main', index: 6 }), true);

  assert.equal(inv.getEquipmentSlot('helmet')?.itemId, 'iron_helmet');
  assert.equal(inv.getEquipmentSlot('ring1')?.itemId, 'fire_ring');
  assert.equal(inv.getEquipmentSlot('ring2')?.itemId, 'wind_boots');
  assert.equal(inv.getEquipmentSlot('necklace')?.itemId, 'cloud_bottle');
  assert.equal(inv.getEquipmentSlot('trinket')?.itemId, 'obsidian_skull');

  // Rearranging an already-equipped accessory between two accessory slots MUST still work
  assert.equal(
    inv.moveOrSwapSlot(
      { container: 'equipment', slotKey: 'ring1' },
      { container: 'equipment', slotKey: 'trinket' }
    ),
    true
  );
  assert.equal(inv.getEquipmentSlot('trinket')?.itemId, 'fire_ring');
  assert.equal(inv.getEquipmentSlot('ring1')?.itemId, 'obsidian_skull');

  const stats = computeEquipmentStats(inv.getEquipment());
  assert.equal(stats.defense, 6); // 4 (iron_helmet) + 2 (obsidian_skull)
  assert.equal(stats.elementalDamage, 6); // 6 (fire_ring)

  // Unequip helmet back into main inventory
  assert.equal(inv.unequipItem('helmet'), true);
  assert.equal(inv.getEquipmentSlot('helmet'), null);
  assert.equal(inv.getMainSlot(0)?.itemId, 'iron_helmet');
});

test('InventorySystem supports splitStack and auto-sort merging compatible stacks', () => {
  const inv = new InventorySystem(false);
  inv.setMainSlot(0, { itemId: 'dirt', count: 51, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(5, { itemId: 'dirt', count: 20, rarity: 'common', upgradeLevel: 0 });
  inv.setMainSlot(8, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });

  assert.equal(inv.splitStack({ container: 'main', index: 0 }), true);
  assert.equal(inv.getMainSlot(0)?.count, 26);
  assert.equal(inv.getMainSlot(1)?.itemId, 'dirt');
  assert.equal(inv.getMainSlot(1)?.count, 25);

  inv.sortInventory('main');
  // Armor ranks before block/material; all three dirt stacks merge into one (26 + 25 + 20 = 71)
  assert.equal(inv.getMainSlot(0)?.itemId, 'iron_helmet');
  assert.equal(inv.getMainSlot(1)?.itemId, 'dirt');
  assert.equal(inv.getMainSlot(1)?.count, 71);
  assert.equal(inv.getMainSlot(2), null);
});

test('InventorySystem v2.4.0 Trash Slot moves unwanted items, preserves last trashed item for undo restore, and overwrites on subsequent trash', () => {
  const inv = new InventorySystem(false);
  inv.setMainSlot(0, {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'rare',
    upgradeLevel: 3,
    enchantId: 'blazing_edge',
    socketedGems: ['fire_ruby'],
  });
  inv.setMainSlot(1, { itemId: 'dirt', count: 15, rarity: 'common', upgradeLevel: 0 });

  // Trash enchanted/upgraded sword -> moves into trashSlot & clears main slot 0
  assert.equal(inv.trashFromSlot({ container: 'main', index: 0 }), true);
  assert.equal(inv.getMainSlot(0), null);
  assert.equal(inv.getTrashSlot()?.itemId, 'iron_sword');
  assert.equal(inv.getTrashSlot()?.upgradeLevel, 3);
  assert.equal(inv.getFullSnapshot().trashSlot?.enchantId, 'blazing_edge');

  // Undo / Restore recovers exact sword with upgradeLevel, enchantId, and socketedGems intact
  assert.equal(inv.restoreTrashSlot(), true);
  assert.equal(inv.getTrashSlot(), null);
  assert.equal(inv.getMainSlot(0)?.itemId, 'iron_sword');
  assert.equal(inv.getMainSlot(0)?.upgradeLevel, 3);
  assert.equal(inv.getMainSlot(0)?.enchantId, 'blazing_edge');
  assert.deepEqual(inv.getMainSlot(0)?.socketedGems, ['fire_ruby']);

  // Trashing a second item overwrites the first item in the Trash Slot
  assert.equal(inv.trashFromSlot({ container: 'main', index: 0 }), true);
  assert.equal(inv.getTrashSlot()?.itemId, 'iron_sword');
  assert.equal(inv.trashFromSlot({ container: 'main', index: 1 }), true);
  assert.equal(inv.getTrashSlot()?.itemId, 'dirt');
  assert.equal(inv.getTrashSlot()?.count, 15);
  assert.equal(inv.getMainSlot(1), null);
});

test('InventorySystem v2.9.0 keeps Standard, Pure, and Flawless stacks separate, normalizes standard to undefined, and supports purity-aware removal', () => {
  const inv = new InventorySystem(false);

  // Standard merges with legacy undefined-purity stacks; Pure and Flawless stay separate
  inv.addItem('iron_ingot', 4, 'uncommon', 0, false);
  inv.addItem('iron_ingot', 3, 'uncommon', 0, false, undefined, undefined, 'standard');
  inv.addItem('iron_ingot', 5, 'uncommon', 0, false, undefined, undefined, 'pure');
  inv.addItem('iron_ingot', 2, 'uncommon', 0, false, undefined, undefined, 'flawless');

  assert.equal(inv.getSlot(0)?.count, 7);
  assert.equal(inv.getSlot(0)?.purity, undefined);
  assert.equal(inv.getSlot(1)?.count, 5);
  assert.equal(inv.getSlot(1)?.purity, 'pure');
  assert.equal(inv.getSlot(2)?.count, 2);
  assert.equal(inv.getSlot(2)?.purity, 'flawless');

  const counts = inv.countItemByPurity('iron_ingot');
  assert.deepEqual(counts, { standard: 7, pure: 5, flawless: 2 });

  // Exact purity removal only touches 'pure' stack
  assert.equal(inv.removeItemWithPurity('iron_ingot', 2, 'pure'), true);
  assert.deepEqual(inv.countItemByPurity('iron_ingot'), { standard: 7, pure: 3, flawless: 2 });

  // Preference 'pure_first' removes flawless first, then pure
  assert.equal(inv.removeItemWithPurity('iron_ingot', 3, undefined, 'pure_first'), true);
  assert.deepEqual(inv.countItemByPurity('iron_ingot'), { standard: 7, pure: 2, flawless: 0 });
});

test('InventorySystem v3.3.0 supports dedicated pet & mount slots, rejects cross-slot equips, and swaps cleanly', () => {
  const inv = new InventorySystem(false);
  inv.setMainSlot(0, { itemId: 'pet_ancient_lantern', count: 1, rarity: 'legendary', upgradeLevel: 0 });
  inv.setMainSlot(1, { itemId: 'pet_ember_wisp', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(2, { itemId: 'mount_cloud_glider', count: 1, rarity: 'legendary', upgradeLevel: 0 });
  inv.setMainSlot(3, { itemId: 'mount_forest_stag', count: 1, rarity: 'rare', upgradeLevel: 0 });
  inv.setMainSlot(4, { itemId: 'iron_helmet', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  inv.setMainSlot(5, { itemId: 'fire_ring', count: 1, rarity: 'rare', upgradeLevel: 0 });

  // Strict slot validation for pet & mount
  assert.equal(canEquipItemInSlot('pet_ancient_lantern', 'pet'), true);
  assert.equal(canEquipItemInSlot('pet_ancient_lantern', 'mount'), false);
  assert.equal(canEquipItemInSlot('pet_ancient_lantern', 'ring1'), false);
  assert.equal(canEquipItemInSlot('mount_cloud_glider', 'mount'), true);
  assert.equal(canEquipItemInSlot('mount_cloud_glider', 'pet'), false);
  assert.equal(canEquipItemInSlot('mount_cloud_glider', 'trinket'), false);
  assert.equal(canEquipItemInSlot('iron_helmet', 'pet'), false);
  assert.equal(canEquipItemInSlot('fire_ring', 'mount'), false);

  // Quick-equip pet & mount via equipItem()
  assert.equal(inv.equipItem({ container: 'main', index: 0 }), true);
  assert.equal(inv.equipItem({ container: 'main', index: 2 }), true);
  assert.equal(inv.getEquipmentSlot('pet')?.itemId, 'pet_ancient_lantern');
  assert.equal(inv.getEquipmentSlot('mount')?.itemId, 'mount_cloud_glider');

  // Swapping another pet or mount replaces cleanly and returns previous one to main bag
  assert.equal(inv.equipItem({ container: 'main', index: 1 }), true);
  assert.equal(inv.getEquipmentSlot('pet')?.itemId, 'pet_ember_wisp');
  assert.equal(inv.getMainSlot(1)?.itemId, 'pet_ancient_lantern');

  assert.equal(inv.equipItem({ container: 'main', index: 3 }), true);
  assert.equal(inv.getEquipmentSlot('mount')?.itemId, 'mount_forest_stag');
  assert.equal(inv.getMainSlot(3)?.itemId, 'mount_cloud_glider');

  // Cross-slot drag/swap must be rejected
  assert.equal(
    inv.moveOrSwapSlot({ container: 'equipment', slotKey: 'pet' }, { container: 'equipment', slotKey: 'mount' }),
    false
  );
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 4 }, { container: 'equipment', slotKey: 'pet' }),
    false
  );

  // Unequip back to main inventory
  assert.equal(inv.unequipItem('pet'), true);
  assert.equal(inv.unequipItem('mount'), true);
  assert.equal(inv.getEquipmentSlot('pet'), null);
  assert.equal(inv.getEquipmentSlot('mount'), null);
});

test('InventorySystem v3.4.1 4-slot Ammo Quiver routes arrows first, blocks non-arrows, transfers cleanly, and consumes top-to-bottom', () => {
  const inv = new InventorySystem(false);
  assert.equal(inv.getFullSnapshot().ammoSlots.length, AMMO_SLOTS_SIZE);
  assert.equal(isAmmoItem('arrow_fire'), true);
  assert.equal(isAmmoItem('arrow_frost'), true);
  assert.equal(isAmmoItem('arrow_pierce'), true);
  assert.equal(isAmmoItem('arrow_lightning'), true);
  assert.equal(isAmmoItem('wooden_bow'), false);
  assert.equal(isAmmoItem('dirt'), false);

  // Auto-pickup routes all 4 special arrow types directly into Ammo Quiver slots 0..3
  assert.equal(inv.addItem('arrow_fire', 40).added, 40);
  assert.equal(inv.addItem('arrow_frost', 40).added, 40);
  assert.equal(inv.addItem('arrow_pierce', 40).added, 40);
  assert.equal(inv.addItem('arrow_lightning', 40).added, 40);

  assert.equal(inv.getAmmoSlot(0)?.itemId, 'arrow_fire');
  assert.equal(inv.getAmmoSlot(0)?.count, 40);
  assert.equal(inv.getAmmoSlot(1)?.itemId, 'arrow_frost');
  assert.equal(inv.getAmmoSlot(2)?.itemId, 'arrow_pierce');
  assert.equal(inv.getAmmoSlot(3)?.itemId, 'arrow_lightning');
  assert.equal(inv.getSlot(0), null); // Hotbar stayed clean!

  // Adding more arrows merges into existing Quiver stack first
  assert.equal(inv.addItem('arrow_fire', 15).added, 15);
  assert.equal(inv.getAmmoSlot(0)?.count, 55);
  assert.equal(inv.countItem('arrow_fire'), 55);

  // Non-arrow items cannot be placed or moved into Ammo Quiver
  inv.setMainSlot(0, { itemId: 'iron_sword', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  assert.equal(inv.setAmmoSlot(0, { itemId: 'iron_sword', count: 1, rarity: 'uncommon', upgradeLevel: 0 }), false);
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 0 }, { container: 'ammo', index: 0 }),
    false
  );
  assert.equal(inv.getAmmoSlot(0)?.itemId, 'arrow_fire');

  // Shift+Click / quick-transfer moves arrows out of Quiver to Main, and back into Quiver
  assert.equal(inv.quickTransferBetweenHotbarAndMain('ammo', 0), true);
  assert.equal(inv.getAmmoSlot(0), null);
  assert.equal(inv.getMainSlot(1)?.itemId, 'arrow_fire');
  assert.equal(inv.getMainSlot(1)?.count, 55);

  assert.equal(inv.quickTransferBetweenHotbarAndMain('main', 1), true);
  assert.equal(inv.getMainSlot(1), null);
  assert.equal(inv.getAmmoSlot(0)?.itemId, 'arrow_fire');
  assert.equal(inv.getAmmoSlot(0)?.count, 55);

  // Also add fire arrows to main bag to verify removeItem drains Quiver before main bag
  inv.setMainSlot(2, { itemId: 'arrow_fire', count: 20, rarity: 'uncommon', upgradeLevel: 0 });
  assert.equal(inv.countItem('arrow_fire'), 75);
  assert.equal(inv.removeItem('arrow_fire', 60), true);
  assert.equal(inv.getAmmoSlot(0), null);
  assert.equal(inv.getMainSlot(2)?.count, 15);

  // Quick Trash works on ammo slots and restores arrows back into Quiver first
  assert.equal(inv.trashFromSlot({ container: 'ammo', index: 1 }), true);
  assert.equal(inv.getAmmoSlot(1), null);
  assert.equal(inv.getTrashSlot()?.itemId, 'arrow_frost');
  assert.equal(inv.restoreTrashSlot(), true);
  assert.equal(inv.getTrashSlot(), null);
  assert.equal(inv.getAmmoSlot(0)?.itemId, 'arrow_frost');
  assert.equal(inv.getAmmoSlot(0)?.count, 40);
});

test('InventorySystem v3.6.2 dedicated Offhand Light Slot accepts torches/lights with stack preservation, rejects gear/blocks, and swaps cleanly', () => {
  const inv = new InventorySystem(false);

  // Classification checks
  assert.equal(isOffhandLightItem('torch'), true);
  assert.equal(isOffhandLightItem('glowing_mushroom'), true);
  assert.equal(isOffhandLightItem('campfire'), true);
  assert.equal(isOffhandLightItem('iron_sword'), false);
  assert.equal(isOffhandLightItem('iron_helmet'), false);
  assert.equal(isOffhandLightItem('dirt'), false);
  assert.equal(isOffhandLightItem('pet_ember_wisp'), false);
  assert.equal(isOffhandLightItem('mount_forest_stag'), false);

  assert.equal(canEquipItemInSlot('torch', 'offhand'), true);
  assert.equal(canEquipItemInSlot('iron_sword', 'offhand'), false);
  assert.equal(canEquipItemInSlot('iron_helmet', 'offhand'), false);
  assert.equal(canEquipItemInSlot('dirt', 'offhand'), false);

  // Equip a stack of 25 torches into offhand -> preserves full count
  inv.setMainSlot(0, { itemId: 'torch', count: 25, rarity: 'common', upgradeLevel: 0 });
  assert.equal(inv.equipItem({ container: 'main', index: 0 }), true);
  assert.equal(inv.getMainSlot(0), null);
  assert.equal(inv.getEquipmentSlot('offhand')?.itemId, 'torch');
  assert.equal(inv.getEquipmentSlot('offhand')?.count, 25);

  // Moving another stack of 10 torches onto offhand merges to 35
  inv.setMainSlot(1, { itemId: 'torch', count: 10, rarity: 'common', upgradeLevel: 0 });
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 1 }, { container: 'equipment', slotKey: 'offhand' }),
    true
  );
  assert.equal(inv.getMainSlot(1), null);
  assert.equal(inv.getEquipmentSlot('offhand')?.count, 35);

  // Attempting to drag a sword or dirt into offhand fails and preserves torches
  inv.setMainSlot(2, { itemId: 'iron_sword', count: 1, rarity: 'uncommon', upgradeLevel: 0 });
  assert.equal(
    inv.moveOrSwapSlot({ container: 'main', index: 2 }, { container: 'equipment', slotKey: 'offhand' }),
    false
  );
  assert.equal(inv.getEquipmentSlot('offhand')?.itemId, 'torch');
  assert.equal(inv.getEquipmentSlot('offhand')?.count, 35);

  // Unequip offhand returns full stack of 35 torches to main inventory
  assert.equal(inv.unequipItem('offhand'), true);
  assert.equal(inv.getEquipmentSlot('offhand'), null);
  assert.equal(inv.getMainSlot(0)?.itemId, 'torch');
  assert.equal(inv.getMainSlot(0)?.count, 35);
});




