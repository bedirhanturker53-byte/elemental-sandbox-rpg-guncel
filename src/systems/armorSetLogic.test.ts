import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAllArmorSets,
  getAllItems,
  getArmorSetById,
  getItemById,
} from '../data/ItemRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import type { EquipmentState } from '../data/types';
import {
  getArmorSetTooltipProgress,
  resolveActiveArmorSetBonus,
} from './armorSetLogic';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import { getSlotScaledEquipmentStats } from './itemQualityLogic';
import { createEmptyEquipmentState } from './InventorySystem';

test('v4.3.0 Armor Set Registry Audit: EVERY wearable armor item belongs to a complete 3/3 set (16 sets × 3 pieces = 48 pieces, 0 orphan armor)', () => {
  const allSets = getAllArmorSets();
  assert.equal(allSets.length, 16, 'Expected exactly 16 complete 3/3 armor sets');

  const STANDALONE_SIGNATURE_ARMOR_IDS = new Set<string>(['helmet_miner_lamp']);
  const allArmorItems = getAllItems().filter((item) => item.category === 'armor');
  const setArmorItems = allArmorItems.filter((item) => !STANDALONE_SIGNATURE_ARMOR_IDS.has(item.id));
  assert.equal(setArmorItems.length, 48, 'Expected exactly 48 wearable armor set items across 16 sets');
  assert.equal(
    allArmorItems.length - setArmorItems.length,
    STANDALONE_SIGNATURE_ARMOR_IDS.size,
    'Only declared standalone signature helmets may exist outside the 16 sets'
  );

  const seenPieceIds = new Set<string>();

  for (const setDef of allSets) {
    assert.equal(
      setDef.itemIds.length,
      3,
      `Armor set ${setDef.id} must define exactly 3 piece itemIds`
    );
    assert.equal(
      setDef.requiredPieces,
      3,
      `Armor set ${setDef.id} must require exactly 3 pieces`
    );
    assert.ok(setDef.description.trim().length > 0, `Armor set ${setDef.id} must have a bonus description`);

    const slotSet = new Set<string>();
    for (const pieceId of setDef.itemIds) {
      const piece = getItemById(pieceId);
      assert.ok(piece, `Armor set ${setDef.id} references missing item ${pieceId}`);
      assert.equal(piece.category, 'armor', `${pieceId} must have category === 'armor'`);
      assert.equal(
        piece.armorSetId,
        setDef.id,
        `${pieceId} must declare armorSetId === '${setDef.id}'`
      );
      assert.ok(
        piece.armorSlot === 'helmet' || piece.armorSlot === 'chest' || piece.armorSlot === 'legs',
        `${pieceId} must equip to helmet, chest, or legs`
      );
      slotSet.add(piece.armorSlot);
      seenPieceIds.add(pieceId);
    }

    assert.equal(
      slotSet.size,
      3,
      `Armor set ${setDef.id} must cover all 3 slots (helmet + chest + legs)`
    );
  }

  for (const armor of setArmorItems) {
    assert.ok(armor.armorSetId, `Orphan armor item without armorSetId: ${armor.id}`);
    assert.ok(
      getArmorSetById(armor.armorSetId),
      `Armor item ${armor.id} references unknown armorSetId: ${armor.armorSetId}`
    );
    assert.ok(
      seenPieceIds.has(armor.id),
      `Armor item ${armor.id} is missing from itemIds of ${armor.armorSetId}`
    );
  }

  // Every set armor piece should have a crafting recipe
  const recipeOutputIds = new Set(getAllRecipes().map((r) => r.outputItemId));
  for (const armor of setArmorItems) {
    assert.ok(
      recipeOutputIds.has(armor.id),
      `Armor piece ${armor.id} should be craftable via RecipeRegistry`
    );
  }
});

test('resolveActiveArmorSetBonus activates ONLY at 3/3 (inactive at 2/3) and never double-counts bonuses in computeDerivedCharacterStats', () => {
  // 2/3 Buzul Seti -> set bonus MUST NOT activate
  const partialGlacier: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'frost_helm', count: 1, rarity: 'epic', upgradeLevel: 0 },
    chest: { itemId: 'glacier_chestplate', count: 1, rarity: 'epic', upgradeLevel: 0 },
    legs: null,
  };
  const partialResolved = resolveActiveArmorSetBonus(partialGlacier, getItemById);
  assert.equal(partialResolved.activeSet, null);
  assert.equal(partialResolved.totalAllDamageBonusRatio, 0);
  assert.equal(partialResolved.elementDamageBonus.frost ?? 0, 0);
  const partialProgress = partialResolved.setBonuses.find((p) => p.setId === 'frost_set');
  assert.equal(partialProgress?.equippedCount, 2);
  assert.equal(partialProgress?.active, false);

  // Tooltip progress check at 2/3
  const frostHelmDef = getItemById('frost_helm');
  assert.ok(frostHelmDef);
  const partialTooltip = getArmorSetTooltipProgress(frostHelmDef, partialGlacier, getItemById);
  assert.ok(partialTooltip);
  assert.equal(partialTooltip.equippedCount, 2);
  assert.equal(partialTooltip.requiredPieces, 3);
  assert.equal(partialTooltip.active, false);

  // 3/3 Buzul Seti -> activates (+10 Def, +40 HP, +25 Mana, +18% Buz Hasarı, -10% Mana Maliyeti)
  const fullGlacier: EquipmentState = {
    ...partialGlacier,
    legs: { itemId: 'glacier_greaves', count: 1, rarity: 'epic', upgradeLevel: 0 },
  };
  const fullResolved = resolveActiveArmorSetBonus(fullGlacier, getItemById);
  assert.equal(fullResolved.activeSet?.setId, 'frost_set');
  assert.equal(fullResolved.activeSet?.active, true);
  assert.equal(fullResolved.totalBonusDefense, 10);
  assert.equal(fullResolved.totalBonusMaxHealth, 40);
  assert.equal(fullResolved.totalBonusMaxMana, 25);
  assert.equal(fullResolved.elementDamageBonus.frost, 0.18);
  assert.equal(fullResolved.manaCostReductionRatio, 0.1);

  // Verify zero double-counting in computeDerivedCharacterStats
  const statsPartial = computeDerivedCharacterStats(DEFAULT_BASE_STATS, partialGlacier);
  const statsFull = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullGlacier);
  const greavesSlot = fullGlacier.legs;
  const greavesDef = getItemById('glacier_greaves');
  assert.ok(greavesSlot && greavesDef);
  const scaledGreaves = getSlotScaledEquipmentStats(greavesSlot, greavesDef);
  const expectedManaIncrease = scaledGreaves.maxMana + 25;
  assert.equal(
    statsFull.maxMana - statsPartial.maxMana,
    expectedManaIncrease,
    'Max mana must add rarity-scaled greaves mana + set bonus (+25) exactly once'
  );
  assert.equal(statsFull.setElementDamageBonus.frost, 0.18);
  assert.equal(statsFull.setManaCostReductionRatio, 0.1);

  // 3/3 Kül Tahtı Seti -> burn immunity + fire bonus
  const fullAshThrone: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'fire_guardian_helm', count: 1, rarity: 'rare', upgradeLevel: 0 },
    chest: { itemId: 'fire_guardian_chestplate', count: 1, rarity: 'rare', upgradeLevel: 0 },
    legs: { itemId: 'fire_guardian_greaves', count: 1, rarity: 'rare', upgradeLevel: 0 },
  };
  const ashStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullAshThrone);
  assert.equal(ashStats.setBurnImmune, true);
  assert.equal(ashStats.setElementDamageBonus.fire, 0.18);

  // 3/3 Kadim Denge Seti -> +15% all damage + 1 minion slot
  const fullBalance: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'crown_of_balance', count: 1, rarity: 'mythic', upgradeLevel: 0 },
    chest: { itemId: 'balance_chestplate', count: 1, rarity: 'mythic', upgradeLevel: 0 },
    legs: { itemId: 'balance_greaves', count: 1, rarity: 'mythic', upgradeLevel: 0 },
  };
  const balanceStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullBalance);
  assert.equal(balanceStats.setAllDamageBonusRatio, 0.15);
  assert.equal(balanceStats.setBonusMaxMinionSlots, 1);
  assert.equal(balanceStats.activeSetBonuses.some((b) => b.setId === 'balance_set' && b.active), true);

  // v3.5.0 3/3 Göktaşı Seti -> -25% Mana cost & +14% magic damage (inactive at 2/3)
  const partialMeteor: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'meteor_helmet', count: 1, rarity: 'rare', upgradeLevel: 0 },
    chest: { itemId: 'meteor_chestplate', count: 1, rarity: 'rare', upgradeLevel: 0 },
    legs: null,
  };
  assert.equal(resolveActiveArmorSetBonus(partialMeteor, getItemById).activeSet, null);

  const fullMeteor: EquipmentState = {
    ...partialMeteor,
    legs: { itemId: 'meteor_leggings', count: 1, rarity: 'rare', upgradeLevel: 0 },
    trinket: { itemId: 'invasion_emblem', count: 1, rarity: 'epic', upgradeLevel: 0 },
  };
  const meteorResolved = resolveActiveArmorSetBonus(fullMeteor, getItemById);
  assert.equal(meteorResolved.activeSet?.setId, 'meteor_set');
  assert.equal(meteorResolved.activeSet?.active, true);
  assert.equal(meteorResolved.manaCostReductionRatio, 0.25);
  assert.equal(meteorResolved.totalMagicDamageBonusRatio, 0.14);

  const meteorStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullMeteor);
  assert.equal(meteorStats.setManaCostReductionRatio, 0.25);
  assert.equal(meteorStats.setMagicDamageBonusRatio, 0.14);
  assert.ok(
    (meteorStats.equipmentAllDamageBonusRatio ?? 0) >= 0.1,
    'Invasion Emblem must grant >= +10% all damage'
  );
  assert.ok(meteorStats.critChance > 0.08, 'Invasion Emblem must add crit chance');

  // v4.6.0 3/3 Hiçlik Seti -> +10 DEF, +22% magic damage, +22% crit damage, -18% mana cost, +65 max mana
  const fullVoid: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'void_helmet', count: 1, rarity: 'epic', upgradeLevel: 0 },
    chest: { itemId: 'void_chestplate', count: 1, rarity: 'epic', upgradeLevel: 0 },
    legs: { itemId: 'void_leggings', count: 1, rarity: 'epic', upgradeLevel: 0 },
  };
  const voidResolved = resolveActiveArmorSetBonus(fullVoid, getItemById);
  assert.equal(voidResolved.activeSet?.setId, 'void_set');
  assert.equal(voidResolved.activeSet?.active, true);
  assert.equal(voidResolved.totalBonusDefense, 10);
  assert.equal(voidResolved.totalMagicDamageBonusRatio, 0.22);
  assert.equal(voidResolved.totalCritDamageBonusRatio, 0.22);
  assert.equal(voidResolved.manaCostReductionRatio, 0.18);
  const voidStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullVoid);
  assert.equal(voidStats.setMagicDamageBonusRatio, 0.22);
  assert.equal(voidStats.setCritDamageBonusRatio, 0.22);

  // v4.6.0 3/3 Güneş Altını Seti -> +12 DEF, +22% physical damage, +3 HP/sn regen, +80 max HP
  const fullSolarium: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'solarium_helmet', count: 1, rarity: 'epic', upgradeLevel: 0 },
    chest: { itemId: 'solarium_chestplate', count: 1, rarity: 'epic', upgradeLevel: 0 },
    legs: { itemId: 'solarium_leggings', count: 1, rarity: 'epic', upgradeLevel: 0 },
  };
  const solariumResolved = resolveActiveArmorSetBonus(fullSolarium, getItemById);
  assert.equal(solariumResolved.activeSet?.setId, 'solarium_set');
  assert.equal(solariumResolved.activeSet?.active, true);
  assert.equal(solariumResolved.totalBonusDefense, 12);
  assert.equal(solariumResolved.totalPhysicalDamageBonusRatio, 0.22);
  assert.equal(solariumResolved.totalHpRegenPerSec, 3);
  const solariumStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullSolarium);
  assert.equal(solariumStats.setPhysicalDamageBonusRatio, 0.22);
  assert.equal(solariumStats.setHpRegenPerSec, 3);

  // v4.6.0 3/3 Uçurum Zırh Seti -> +16 DEF, +60 HP, +40 Mana, +22% all damage, 50% Ether/Lava resist
  const fullAbyss: EquipmentState = {
    ...createEmptyEquipmentState(),
    helmet: { itemId: 'abyss_helmet', count: 1, rarity: 'epic', upgradeLevel: 0 },
    chest: { itemId: 'abyss_chestplate', count: 1, rarity: 'epic', upgradeLevel: 0 },
    legs: { itemId: 'abyss_leggings', count: 1, rarity: 'epic', upgradeLevel: 0 },
  };
  const abyssResolved = resolveActiveArmorSetBonus(fullAbyss, getItemById);
  assert.equal(abyssResolved.activeSet?.setId, 'abyss_set');
  assert.equal(abyssResolved.activeSet?.active, true);
  assert.equal(abyssResolved.totalBonusDefense, 16);
  assert.equal(abyssResolved.totalAllDamageBonusRatio, 0.22);
  assert.equal(abyssResolved.etherLavaResistRatio, 0.5);
  const abyssStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, fullAbyss);
  assert.equal(abyssStats.setAllDamageBonusRatio, 0.22);
  assert.equal(abyssStats.setEtherLavaResistRatio, 0.5);
});

