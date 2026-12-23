import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ASSET_KEYS } from '../assets/AssetRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { getAllItems, getItemById, getItemPickaxePower } from '../data/ItemRegistry';
import type { EquipmentState, InventorySlot } from '../data/types';
import {
  BASE_MAGNET_RADIUS_TILES,
  computeBonusEnemyCopper,
  computeEffectiveMagnetMultiplier,
  computeFallDamage,
  HARPY_GLIDE_MAX_FALL_SPEED,
  isNightOrUnderground,
  resolveAccessoryAbilities,
  resolveNightOrUndergroundBonuses,
} from './accessoryAbilityLogic';
import { computeDerivedCharacterStats, DEFAULT_BASE_STATS } from './characterStatsLogic';
import {
  getCodexIndex,
  resolveBestiaryEntryView,
  resolveCodexItemSources,
} from './codexLogic';
import { calculateDamage } from './damageCalculator';
import { isDynamicQualityEligible } from './itemQualityLogic';
import { auditItemRarityCatalog } from './itemRarityLogic';
import {
  formatSignatureDropPercent,
  getAllSignatureDrops,
  getScaledSignatureDropChance,
  getSignatureDropForEnemy,
  getSignatureDropForItem,
  rollSignatureDrop,
  SIGNATURE_DROP_TABLE,
} from './signatureDropLogic';
import { getPickaxeMaxVeinBlocks } from './veinMineLogic';

function makeSlot(itemId: string): InventorySlot {
  const def = getItemById(itemId);
  assert.ok(def, `Item should exist: ${itemId}`);
  return {
    itemId,
    count: 1,
    rarity: def.baseRarity,
    upgradeLevel: 0,
  };
}

function emptyEquipment(overrides: Partial<EquipmentState> = {}): EquipmentState {
  return {
    helmet: null,
    chest: null,
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
    offhand: null,
    ...overrides,
  };
}

describe('v4.1.0–v4.5.0 Monster Signature Drops (28 Unique Enemy Drops)', () => {
  it('defines exactly 28 unique enemy -> unique item mappings with valid registries, icons and rarities', () => {
    const all = getAllSignatureDrops();
    assert.equal(all.length, 28);
    assert.equal(SIGNATURE_DROP_TABLE.length, 28);

    const enemyIds = new Set<string>();
    const itemIds = new Set<string>();
    const assetKeyValues = new Set<string>(Object.values(ASSET_KEYS));

    for (const entry of all) {
      assert.equal(enemyIds.has(entry.enemyId), false, `Duplicate enemy mapping: ${entry.enemyId}`);
      assert.equal(itemIds.has(entry.itemId), false, `Duplicate item mapping: ${entry.itemId}`);
      enemyIds.add(entry.enemyId);
      itemIds.add(entry.itemId);

      const enemy = getEnemyById(entry.enemyId);
      assert.ok(enemy, `Real enemy must exist in EnemyRegistry: ${entry.enemyId}`);

      const item = getItemById(entry.itemId);
      assert.ok(item, `Real item must exist in ItemRegistry: ${entry.itemId}`);
      assert.equal(item.baseRarity, entry.rarity, `Item rarity should match entry for ${entry.itemId}`);
      assert.ok(
        entry.rarity === 'uncommon' || entry.rarity === 'rare' || entry.rarity === 'epic',
        `Signature drop rarity must be uncommon, rare, or epic: ${entry.itemId}`
      );
      assert.equal(
        isDynamicQualityEligible(item),
        true,
        `Signature equipment/weapon/tool must be dynamic-quality eligible: ${entry.itemId}`
      );
      assert.ok(
        assetKeyValues.has(item.iconKey),
        `Icon key ${item.iconKey} must exist in ASSET_KEYS`
      );
      assert.ok(
        entry.baseChance >= 0.02 && entry.baseChance <= 0.035,
        `Base chance must stay in 2.0%-3.5% range for ${entry.itemId}: ${entry.baseChance}`
      );
      assert.equal(getSignatureDropForEnemy(entry.enemyId)?.itemId, entry.itemId);
      assert.equal(getSignatureDropForItem(entry.itemId)?.enemyId, entry.enemyId);
    }

    // Rarity audit remains 100% clean across the entire item catalog
    const rarityAudit = auditItemRarityCatalog(getAllItems());
    assert.equal(rarityAudit.mythicCount, 0);
    assert.equal(rarityAudit.unclassifiedIds.length, 0);
    assert.equal(rarityAudit.issues.length, 0);
  });

  it('rolls deterministically and scales fairly by difficulty without overflowing', () => {
    const base = getScaledSignatureDropChance(0.035, 'normal');
    const expert = getScaledSignatureDropChance(0.035, 'expert');
    const master = getScaledSignatureDropChance(0.035, 'master');
    assert.equal(base, 0.035);
    assert.ok(expert > base, 'Expert mode should slightly boost signature drop chance');
    assert.ok(master >= expert, 'Master mode should be >= Expert chance');
    assert.ok(master <= 0.12, 'Scaled signature chance should stay rare and fair');

    const hit = rollSignatureDrop('skeleton_miner', 'normal', () => 0.01);
    assert.equal(hit.dropped, true);
    assert.equal(hit.entry?.itemId, 'helmet_miner_lamp');

    const miss = rollSignatureDrop('skeleton_miner', 'normal', () => 0.5);
    assert.equal(miss.dropped, false);
    assert.equal(miss.entry, null);

    const unknown = rollSignatureDrop('nonexistent_enemy', 'normal', () => 0);
    assert.equal(unknown.dropped, false);
    assert.equal(unknown.entry, null);

    assert.equal(formatSignatureDropPercent(0.035), '3.5');
    assert.equal(formatSignatureDropPercent(0.03), '3');
    assert.equal(formatSignatureDropPercent(0.025), '2.5');
  });

  it('wires real passive stats and abilities for helmet, accessories, weapons and Bone Claw Pickaxe', () => {
    const baseDerived = computeDerivedCharacterStats(DEFAULT_BASE_STATS, emptyEquipment());

    // 1. Miner Lamp Helmet (+4 DEF, 9-tile cave light, +10% mining speed)
    const minerEq = emptyEquipment({ helmet: makeSlot('helmet_miner_lamp') });
    const minerAb = resolveAccessoryAbilities(minerEq);
    const minerStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, minerEq);
    assert.equal(minerAb.helmetLightRadiusTiles, 9);
    assert.equal(minerAb.miningSpeedBonusRatio, 0.1);
    assert.equal(minerStats.defense - baseDerived.defense, 4);

    // 2. Carapace Shield (+5 DEF, knockback immune)
    const shieldEq = emptyEquipment({ ring1: makeSlot('acc_carapace_shield') });
    const shieldAb = resolveAccessoryAbilities(shieldEq);
    const shieldStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, shieldEq);
    assert.equal(shieldAb.knockbackImmune, true);
    assert.equal(shieldStats.defense - baseDerived.defense, 5);

    // 3. Echo Bell Charm (+10% speed, +3 cave light tiles)
    const echoEq = emptyEquipment({ trinket: makeSlot('acc_echo_bell') });
    const echoAb = resolveAccessoryAbilities(echoEq);
    const echoStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, echoEq);
    assert.equal(echoAb.caveLightBonusTiles, 3);
    assert.ok(echoStats.moveSpeedMultiplier > 1.09);

    // 4. Gel Bounce Boots (+18% jump boost, 50% fall damage reduction)
    const gelEq = emptyEquipment({ trinket: makeSlot('acc_gel_boots') });
    const gelAb = resolveAccessoryAbilities(gelEq);
    assert.equal(gelAb.jumpBoostRatio, 0.18);
    assert.equal(gelAb.fallDamageReductionRatio, 0.5);
    const fullFall = computeFallDamage(28, false, 0);
    const reducedFall = computeFallDamage(28, false, gelAb.fallDamageReductionRatio);
    assert.ok(fullFall > 0);
    assert.equal(reducedFall, Math.round(fullFall * 0.5));

    // 5. Wolf Fang Necklace (+6 armor penetration, +5% crit)
    const wolfEq = emptyEquipment({ necklace: makeSlot('acc_wolf_fang') });
    const wolfStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, wolfEq);
    assert.equal(wolfStats.accessoryArmorPenetration, 6);
    assert.ok(Math.abs(wolfStats.critChance - baseDerived.critChance - 0.05) < 0.001);
    const dmgNoPen = calculateDamage({
      baseDamage: 20,
      damageType: 'physical',
      critChance: 0,
      targetDefense: 10,
      armorPenetration: 0,
      randomFn: () => 0.99,
    });
    const dmgWithPen = calculateDamage({
      baseDamage: 20,
      damageType: 'physical',
      critChance: 0,
      targetDefense: 10,
      armorPenetration: wolfStats.accessoryArmorPenetration,
      randomFn: () => 0.99,
    });
    assert.ok(dmgWithPen.finalDamage > dmgNoPen.finalDamage, 'Armor penetration must bypass enemy DEF');

    // 6. Thief Pouch (+30% enemy copper, +2.5 tiles magnet radius)
    const thiefEq = emptyEquipment({ trinket: makeSlot('acc_thief_pouch') });
    const thiefAb = resolveAccessoryAbilities(thiefEq);
    assert.equal(computeBonusEnemyCopper(100, thiefAb), 130);
    assert.ok(
      computeEffectiveMagnetMultiplier(thiefAb, 0) >
        (BASE_MAGNET_RADIUS_TILES + 2.4) / BASE_MAGNET_RADIUS_TILES
    );

    // 7. Night Locket (+10% damage & +5% crit at night or underground)
    const nightEq = emptyEquipment({ necklace: makeSlot('acc_night_locket') });
    const nightAb = resolveAccessoryAbilities(nightEq);
    assert.equal(isNightOrUnderground(false, 'surface'), false);
    assert.equal(isNightOrUnderground(true, 'surface'), true);
    assert.equal(isNightOrUnderground(false, 'underground'), true);
    const daySurface = resolveNightOrUndergroundBonuses(nightAb, false, 'surface');
    const nightSurface = resolveNightOrUndergroundBonuses(nightAb, true, 'surface');
    const dayCave = resolveNightOrUndergroundBonuses(nightAb, false, 'deep_caverns');
    assert.equal(daySurface.damageBonusRatio, 0);
    assert.equal(nightSurface.damageBonusRatio, 0.1);
    assert.equal(nightSurface.critBonus, 0.05);
    assert.equal(dayCave.damageBonusRatio, 0.1);

    // 8. Harpy Cloak (canGlide + slow-fall cap + 8% speed)
    const harpyEq = emptyEquipment({ trinket: makeSlot('acc_harpy_cloak') });
    const harpyAb = resolveAccessoryAbilities(harpyEq);
    assert.equal(harpyAb.canGlide, true);
    assert.ok(HARPY_GLIDE_MAX_FALL_SPEED > 0 && HARPY_GLIDE_MAX_FALL_SPEED < 120);

    // 9. Magma Signet (melee burn + 25% fire & lava resistance)
    const magmaEq = emptyEquipment({ ring1: makeSlot('acc_magma_signet') });
    const magmaAb = resolveAccessoryAbilities(magmaEq);
    const magmaStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, magmaEq);
    assert.equal(magmaAb.meleeInflictsBurn, true);
    assert.equal(magmaAb.lavaDamageMultiplier, 0.75);
    assert.equal(magmaStats.equipmentResistances.fire, 0.25);

    // 10. Meteor Heart (+12% magic damage, -12% mana cost, crimson aura)
    const meteorEq = emptyEquipment({ ring2: makeSlot('acc_meteor_heart') });
    const meteorAb = resolveAccessoryAbilities(meteorEq);
    const meteorStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, meteorEq);
    assert.equal(meteorAb.crimsonAura, true);
    assert.equal(meteorStats.accessoryMagicDamageBonusRatio, 0.12);
    assert.equal(meteorStats.accessoryManaCostReductionRatio, 0.12);

    // 11. Bone Claw Pickaxe (55% pickaxe power, exact 5-block Vein Miner)
    const bonePick = getItemById('pickaxe_bone_claw');
    assert.ok(bonePick);
    assert.equal(getItemPickaxePower(bonePick), 55);
    assert.equal(getPickaxeMaxVeinBlocks(bonePick), 5);

    // 12. v4.5.0 Briar Buckler (+4 DEF, 15% melee thorns reflection)
    const briarEq = emptyEquipment({ ring1: makeSlot('acc_briar_buckler') });
    const briarAb = resolveAccessoryAbilities(briarEq);
    const briarStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, briarEq);
    assert.equal(briarAb.meleeReflectThornsRatio, 0.15);
    assert.equal(briarStats.defense - baseDerived.defense, 4);

    // 13. v4.5.0 Coral Shell (+5 DEF, +2 HP/s underwater regen)
    const coralEq = emptyEquipment({ trinket: makeSlot('acc_coral_shell') });
    const coralAb = resolveAccessoryAbilities(coralEq);
    const coralStats = computeDerivedCharacterStats(DEFAULT_BASE_STATS, coralEq);
    assert.equal(coralAb.inWaterHpRegenPerSec, 2);
    assert.equal(coralStats.defense - baseDerived.defense, 5);

    // 14. v4.5.0 Magma Split Core (+10% fire damage, on-kill radial magma sparks)
    const splitCoreEq = emptyEquipment({ ring2: makeSlot('acc_magma_split_core') });
    const splitCoreAb = resolveAccessoryAbilities(splitCoreEq);
    assert.equal(splitCoreAb.onKillMagmaSpark, true);

    // 15. v4.5.0/v4.6.0 Phalanx Bastion Spear (+8 DEF while held)
    const phalanxSpear = getItemById('spear_phalanx_bastion');
    assert.ok(phalanxSpear);
    assert.equal(phalanxSpear.heldDefenseBonus, 8);
  });

  it('exposes all 28 signature drops in Bestiary loot tables and Codex item sources', () => {
    const index = getCodexIndex();
    for (const entry of SIGNATURE_DROP_TABLE) {
      const enemy = getEnemyById(entry.enemyId);
      assert.ok(enemy);

      // Unlocked Bestiary entry (5 kills) must list the signature drop with exact %
      const bestiaryUnlocked = resolveBestiaryEntryView(enemy, false, 5, new Set());
      const sigLoot = bestiaryUnlocked.lootEntries.find((l) => l.itemId === entry.itemId);
      assert.ok(sigLoot, `Bestiary for ${entry.enemyId} must include ${entry.itemId}`);
      assert.equal(sigLoot.isSignatureDrop, true);
      assert.equal(sigLoot.masked, false);
      assert.equal(sigLoot.chanceText, `%${formatSignatureDropPercent(entry.baseChance)}`);

      // Codex "How to Obtain" must include the signature enemy drop source
      const sources = resolveCodexItemSources(
        entry.itemId,
        {
          discoveredItemIds: new Set([entry.itemId]),
          discoveredCollectionIds: new Set(),
          enemyKillCounts: { [entry.enemyId]: 5 },
        },
        index
      );
      const sigSource = sources.find(
        (s) => s.kind === 'enemy_drop' && s.jumpToBestiary?.id === entry.enemyId
      );
      assert.ok(sigSource, `Codex item sources for ${entry.itemId} must point to ${entry.enemyId}`);
      assert.equal(sigSource.badge, '✦ Nadir Ganimet');
    }
  });
});
