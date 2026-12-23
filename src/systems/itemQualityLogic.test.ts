import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import type { InventorySlot, QualityTier } from '../data/types';
import {
  ALL_QUALITY_TIERS,
  applyQualityToEquipmentStats,
  calculateReforgeOutcome,
  comparePurityForConsumption,
  formatQualityProbabilityPct,
  getBlacksmithDiscountRatio,
  getConsumableEffectLines,
  getCraftQualityProbabilities,
  getEquipmentSocketCount,
  getNonDynamicItemSubtitle,
  getQualityMultiplier,
  getQualitySpecForRarity,
  getReforgeCost,
  getReforgeProbabilities,
  getSlotScaledEquipmentStats,
  isDynamicQualityEligible,
  isEquipmentQualityEligible,
  isPurityEligibleItem,
  normalizePurity,
  QUALITY_TIER_SPECS,
  resolveSmeltedBarPurity,
  rollCraftedEquipmentQuality,
  rollMinedOrePurity,
  sanitizeSlotForQualityPolicy,
  shouldApplyQualityScalingToSlot,
  shouldShowItemRarityPresentation,
} from './itemQualityLogic';

test('v2.9.0 QUALITY_TIER_SPECS defines exact multipliers (1.00..1.45) and 0..4 gem sockets, with mythic safely preserved at 1.45x / 4 sockets', () => {
  assert.deepEqual(ALL_QUALITY_TIERS, ['common', 'uncommon', 'rare', 'epic', 'legendary']);

  assert.equal(QUALITY_TIER_SPECS.common.multiplier, 1.0);
  assert.equal(QUALITY_TIER_SPECS.common.sockets, 0);

  assert.equal(QUALITY_TIER_SPECS.uncommon.multiplier, 1.08);
  assert.equal(QUALITY_TIER_SPECS.uncommon.sockets, 1);

  assert.equal(QUALITY_TIER_SPECS.rare.multiplier, 1.18);
  assert.equal(QUALITY_TIER_SPECS.rare.sockets, 2);

  assert.equal(QUALITY_TIER_SPECS.epic.multiplier, 1.3);
  assert.equal(QUALITY_TIER_SPECS.epic.sockets, 3);

  assert.equal(QUALITY_TIER_SPECS.legendary.multiplier, 1.45);
  assert.equal(QUALITY_TIER_SPECS.legendary.sockets, 4);

  const mythic = getQualitySpecForRarity('mythic');
  assert.equal(mythic.multiplier, 1.45);
  assert.equal(mythic.sockets, 4);
  assert.equal(getQualityMultiplier('mythic'), 1.45);
});

test('v2.9.0 isPurityEligibleItem applies strictly to ores, ingots/bars, and gems — never blocks, wood, food, potions, or gear', () => {
  assert.equal(isPurityEligibleItem(getItemById('iron_ore')), true);
  assert.equal(isPurityEligibleItem(getItemById('copper_ore')), true);
  assert.equal(isPurityEligibleItem(getItemById('gold_ore')), true);
  assert.equal(isPurityEligibleItem(getItemById('fire_iron_ore')), true);
  assert.equal(isPurityEligibleItem(getItemById('iron_ingot')), true);
  assert.equal(isPurityEligibleItem(getItemById('gold_ingot')), true);
  assert.equal(isPurityEligibleItem(getItemById('volt_ingot')), true);
  assert.equal(isPurityEligibleItem(getItemById('fire_ruby')), true);
  assert.equal(isPurityEligibleItem(getItemById('frost_diamond')), true);

  assert.equal(isPurityEligibleItem(getItemById('dirt')), false);
  assert.equal(isPurityEligibleItem(getItemById('stone')), false);
  assert.equal(isPurityEligibleItem(getItemById('wood')), false);
  assert.equal(isPurityEligibleItem(getItemById('ash_wood')), false);
  assert.equal(isPurityEligibleItem(getItemById('baked_bread')), false);
  assert.equal(isPurityEligibleItem(getItemById('healing_potion')), false);
  assert.equal(isPurityEligibleItem(getItemById('iron_sword')), false);
  assert.equal(isPurityEligibleItem(getItemById('iron_pickaxe')), false);

  assert.equal(normalizePurity('standard'), undefined);
  assert.equal(normalizePurity('pure'), 'pure');
  assert.equal(normalizePurity('flawless'), 'flawless');
  assert.equal(normalizePurity('invalid'), undefined);
});

test('v2.9.0 mined ore purity rolls (~77/18/5 baseline) and smelted bar purity inheritance work deterministically', () => {
  // Flawless cutoff is 5% at Lv1 without spelunker
  assert.equal(rollMinedOrePurity(() => 0.01, 1, false), 'flawless');
  // Pure sits between 5% and 23%
  assert.equal(rollMinedOrePurity(() => 0.12, 1, false), 'pure');
  // Standard sits above 23%
  assert.equal(rollMinedOrePurity(() => 0.5, 1, false), 'standard');

  // High Blacksmithing + Spelunker increases flawless/pure threshold
  assert.equal(rollMinedOrePurity(() => 0.09, 10, true), 'flawless');

  // Smelted bar inheritance
  assert.equal(resolveSmeltedBarPurity(['flawless', 'flawless', 'flawless']), 'flawless');
  assert.equal(resolveSmeltedBarPurity(['pure', 'flawless', 'pure']), 'pure');
  assert.equal(resolveSmeltedBarPurity(['standard', 'standard', 'pure']), 'standard');
  assert.equal(resolveSmeltedBarPurity(['standard', 'pure', 'flawless']), 'pure');

  // Purity consumption ordering
  assert.ok(comparePurityForConsumption('standard', 'pure', 'standard_first') < 0);
  assert.ok(comparePurityForConsumption('pure', 'flawless', 'standard_first') < 0);
  assert.ok(comparePurityForConsumption('flawless', 'pure', 'pure_first') < 0);
  assert.ok(comparePurityForConsumption('pure', 'standard', 'pure_first') < 0);
});

test('v2.9.0 craft quality probabilities shift meaningfully with Pure/Flawless ingredients and Blacksmithing level', () => {
  const stdLv1 = getCraftQualityProbabilities(['standard', 'standard', 'standard'], 1);
  const pureLv1 = getCraftQualityProbabilities(['pure', 'pure', 'pure'], 1);
  const flawLv1 = getCraftQualityProbabilities(['flawless', 'flawless', 'flawless'], 1);
  const stdLv10 = getCraftQualityProbabilities(['standard', 'standard'], 10);

  // Probabilities sum to ~100
  const sum = (t: Record<QualityTier, number>) =>
    t.common + t.uncommon + t.rare + t.epic + t.legendary;
  assert.ok(Math.abs(sum(stdLv1) - 100) < 0.25);
  assert.ok(Math.abs(sum(pureLv1) - 100) < 0.25);
  assert.ok(Math.abs(sum(flawLv1) - 100) < 0.25);

  // Pure improves rare+epic+legendary over Standard
  assert.ok(
    pureLv1.rare + pureLv1.epic + pureLv1.legendary >
      stdLv1.rare + stdLv1.epic + stdLv1.legendary
  );
  // All-Flawless removes Common chance completely and dramatically boosts Epic/Legendary
  assert.equal(flawLv1.common, 0);
  assert.ok(flawLv1.epic + flawLv1.legendary > pureLv1.epic + pureLv1.legendary);
  // Blacksmithing Lv10 raises Epic+Legendary chance over Lv1
  assert.ok(stdLv10.epic + stdLv10.legendary > stdLv1.epic + stdLv1.legendary);

  // Deterministic roll checks
  assert.equal(rollCraftedEquipmentQuality(() => 0.001, ['standard'], 1), 'common');
  assert.equal(rollCraftedEquipmentQuality(() => 0.9999, ['flawless', 'flawless'], 5), 'legendary');
});

test('v2.9.0 quality stat scaling applies to weapons, pickaxes, armor, and accessories while keeping legacy pre-v2.9.0 slots at 1.00x', () => {
  const sword = getItemById('iron_sword')!;
  const pickaxe = getItemById('iron_pickaxe')!;
  const chest = getItemById('iron_chestplate')!;
  const ring = getItemById('fire_ring')!;

  assert.equal(isEquipmentQualityEligible(sword), true);
  assert.equal(isEquipmentQualityEligible(pickaxe), true);
  assert.equal(isEquipmentQualityEligible(chest), true);
  assert.equal(isEquipmentQualityEligible(ring), true);

  // Direct scaling check
  const legSword = applyQualityToEquipmentStats(sword, 'legendary');
  assert.equal(legSword.baseDamage, Math.round((sword.baseDamage ?? 0) * 1.45));

  const epicPick = applyQualityToEquipmentStats(pickaxe, 'epic');
  assert.ok(epicPick.pickaxePower > (pickaxe.pickaxePower ?? 0));
  assert.ok(epicPick.miningSpeedMultiplier > (pickaxe.miningSpeedMultiplier ?? 1));

  const epicChest = applyQualityToEquipmentStats(chest, 'epic');
  assert.equal(epicChest.defense, Math.round((chest.stats?.defense ?? 0) * 1.3));

  const rareRing = applyQualityToEquipmentStats(ring, 'rare');
  assert.equal(rareRing.elementalDamage, Math.round((ring.stats?.elementalDamage ?? 0) * 1.18));

  // Legacy slot (no rolledRarity, rarity === baseRarity) MUST NOT inflate existing pre-v2.9.0 gear
  const legacyChest: InventorySlot = {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: chest.baseRarity,
    upgradeLevel: 0,
  };
  assert.equal(shouldApplyQualityScalingToSlot(legacyChest, chest), false);
  assert.equal(
    getSlotScaledEquipmentStats(legacyChest, chest).defense,
    chest.stats?.defense ?? 0
  );

  // Newly rolled v2.9.0 slot (explicit rolledRarity) DOES scale
  const rolledEpicChest: InventorySlot = {
    itemId: 'iron_chestplate',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 0,
  };
  assert.equal(shouldApplyQualityScalingToSlot(rolledEpicChest, chest), true);
  assert.equal(getSlotScaledEquipmentStats(rolledEpicChest, chest).defense, epicChest.defense);
});

test('v2.9.0 Blacksmith Reforge preserves +upgradeLevel, enchantId, and ALL existing socketed gems while applying Blacksmithing discount', () => {
  const sword = getItemById('iron_sword')!;

  // Blacksmith discount scales up to 36% at Lv10
  assert.equal(getBlacksmithDiscountRatio(1), 0);
  assert.equal(getBlacksmithDiscountRatio(10), 0.36);

  const costLv1 = getReforgeCost(sword, 'rare', 1, 'none');
  const costLv10 = getReforgeCost(sword, 'rare', 10, 'none');
  assert.equal(costLv1.ingotItemId, 'iron_ingot');
  assert.equal(costLv1.ingotCount, 1);
  assert.ok(costLv10.copperCost < costLv1.copperCost);
  assert.equal(costLv10.discountPct, 36);

  // Socket floor protection: an item with 3 socketed gems can NEVER roll below Epic (3 sockets)
  const probsWith3Gems = getReforgeProbabilities(1, 'none', 3);
  assert.equal(probsWith3Gems.common, 0);
  assert.equal(probsWith3Gems.uncommon, 0);
  assert.equal(probsWith3Gems.rare, 0);
  assert.ok(probsWith3Gems.epic + probsWith3Gems.legendary > 99.5);

  const upgradedEnchantedSlot: InventorySlot = {
    itemId: 'iron_sword',
    count: 1,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 4,
    enchantId: 'blazing_edge',
    socketedGems: ['fire_ruby', 'air_topaz', 'earth_emerald'],
  };

  // Even with worst rng (0.0001), Reforge MUST preserve upgradeLevel=4, enchantId, and all 3 gems!
  const outcome = calculateReforgeOutcome(() => 0.0001, sword, upgradedEnchantedSlot, 3, 'none');
  assert.equal(outcome.nextSlot.upgradeLevel, 4);
  assert.equal(outcome.nextSlot.enchantId, 'blazing_edge');
  assert.deepEqual(outcome.nextSlot.socketedGems, ['fire_ruby', 'air_topaz', 'earth_emerald']);
  assert.ok(
    outcome.nextRarity === 'epic' || outcome.nextRarity === 'legendary',
    `Expected quality >= epic for 3 gems, got ${outcome.nextRarity}`
  );
  assert.ok(getEquipmentSocketCount(sword, outcome.nextRarity) >= 3);
  assert.ok(outcome.blacksmithXpAward >= 18);
});

test('v3.3.1 isDynamicQualityEligible distinguishes dynamic gear (tools/weapons/armor/accessories/staves/grimoires) from static-rarity items', () => {
  // Dynamic quality eligible gear
  assert.equal(isDynamicQualityEligible(getItemById('gold_pickaxe')), true);
  assert.equal(isDynamicQualityEligible(getItemById('iron_sword')), true);
  assert.equal(isDynamicQualityEligible(getItemById('iron_chestplate')), true);
  assert.equal(isDynamicQualityEligible(getItemById('fire_ring')), true);
  assert.equal(isDynamicQualityEligible(getItemById('fire_catalyst_staff')), true);
  assert.equal(isDynamicQualityEligible(getItemById('grimoire_lightning')), true);
  assert.equal(isDynamicQualityEligible(getItemById('tidal_grimoire')), true);

  // Static rarity items (blocks, materials, ingots, potions, stations, pets, mounts)
  assert.equal(isDynamicQualityEligible(getItemById('dirt')), false);
  assert.equal(isDynamicQualityEligible(getItemById('iron_ingot')), false);
  assert.equal(isDynamicQualityEligible(getItemById('health_potion')), false);
  assert.equal(isDynamicQualityEligible(getItemById('workbench')), false);
  assert.equal(isDynamicQualityEligible(getItemById('pet_ember_wisp')), false);
  assert.equal(isDynamicQualityEligible(getItemById('mount_forest_stag')), false);
  assert.equal(isDynamicQualityEligible(null), false);
});

test('v3.6.2 Rebalanced quality curve keeps Epic & Legendary genuinely rare and formats sub-1% values cleanly', () => {
  const stdLv1 = getCraftQualityProbabilities(['standard', 'standard', 'standard'], 1);
  const stdLv3 = getCraftQualityProbabilities(['standard', 'standard', 'standard'], 3);
  const peakLv10 = getCraftQualityProbabilities(['flawless', 'flawless', 'flawless'], 10);

  // Lv.1 Standard: Common dominant (~78%), Legendary very rare (~0.15%)
  assert.ok(stdLv1.common >= 75, `Expected Lv.1 Std common >= 75%, got ${stdLv1.common}`);
  assert.ok(stdLv1.epic <= 1.2, `Expected Lv.1 Std epic <= 1.2%, got ${stdLv1.epic}`);
  assert.ok(stdLv1.legendary <= 0.25, `Expected Lv.1 Std legendary <= 0.25%, got ${stdLv1.legendary}`);

  // Lv.3 Standard: Legendary <= 0.4%, Epic <= 2.0%
  assert.ok(stdLv3.legendary <= 0.4, `Expected Lv.3 Std legendary <= 0.4%, got ${stdLv3.legendary}`);
  assert.ok(stdLv3.epic <= 2.0, `Expected Lv.3 Std epic <= 2.0%, got ${stdLv3.epic}`);

  // Peak Lv.10 Flawless: Common = 0%, Legendary capped inside [3%, 5%]
  assert.equal(peakLv10.common, 0);
  assert.ok(
    peakLv10.legendary >= 3.0 && peakLv10.legendary <= 5.0,
    `Expected Lv.10 Flawless legendary in [3%, 5%], got ${peakLv10.legendary}`
  );

  // Sub-1% formatter never truncates 0.15% to %0
  assert.equal(formatQualityProbabilityPct(0), '%0');
  assert.equal(formatQualityProbabilityPct(0.15), '%0.15');
  assert.equal(formatQualityProbabilityPct(0.7), '%0.7');
  assert.equal(formatQualityProbabilityPct(4.48), '%4.5');
  assert.equal(formatQualityProbabilityPct(78), '%78');
});

test('v3.7.0 restricts rarity badges/borders strictly to quality-impacting gear, sanitizes non-dynamic slots, and formats numeric potion/meal effects', () => {
  // Non-dynamic items MUST NOT show quality/rarity presentation
  assert.equal(shouldShowItemRarityPresentation(getItemById('lava_rock')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('anvil')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('health_potion')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('mana_potion')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('baked_bread')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('iron_ore')), false);
  assert.equal(shouldShowItemRarityPresentation(getItemById('pet_ember_wisp')), false);

  // Quality-impacting equipment DOES show rarity presentation
  assert.equal(shouldShowItemRarityPresentation(getItemById('iron_sword')), true);
  assert.equal(shouldShowItemRarityPresentation(getItemById('gold_pickaxe')), true);
  assert.equal(shouldShowItemRarityPresentation(getItemById('iron_chestplate')), true);
  assert.equal(shouldShowItemRarityPresentation(getItemById('fire_ring')), true);
  assert.equal(shouldShowItemRarityPresentation(getItemById('fire_catalyst_staff')), true);
  assert.equal(shouldShowItemRarityPresentation(getItemById('grimoire_lightning')), true);

  // Clean category/element subtitles for non-dynamic items
  assert.equal(getNonDynamicItemSubtitle(getItemById('lava_rock')!, 'Ateş'), 'Blok · Ateş');
  assert.equal(getNonDynamicItemSubtitle(getItemById('anvil')!, undefined), 'İstasyon · Demir Örs');
  assert.equal(getNonDynamicItemSubtitle(getItemById('health_potion')!, undefined), 'İksir');
  assert.equal(getNonDynamicItemSubtitle(getItemById('baked_bread')!, undefined), 'Yemek');

  // Sanitization strips leaked rolledRarity / arbitrary loot rarity on non-dynamic items without losing count/purity
  const dirtyPotion: InventorySlot = {
    itemId: 'health_potion',
    count: 4,
    rarity: 'rare',
    rolledRarity: 'rare',
    upgradeLevel: 0,
  };
  const cleanPotion = sanitizeSlotForQualityPolicy(dirtyPotion);
  assert.equal(cleanPotion.count, 4);
  assert.equal(cleanPotion.rarity, 'common');
  assert.equal(cleanPotion.rolledRarity, undefined);

  const pureOre: InventorySlot = {
    itemId: 'iron_ore',
    count: 12,
    rarity: 'epic',
    rolledRarity: 'epic',
    upgradeLevel: 0,
    purity: 'pure',
  };
  const cleanOre = sanitizeSlotForQualityPolicy(pureOre);
  assert.equal(cleanOre.count, 12);
  assert.equal(cleanOre.purity, 'pure');
  assert.equal(cleanOre.rolledRarity, undefined);

  // Numeric potion & meal effect lines
  const hpLines = getConsumableEffectLines(getItemById('health_potion'));
  assert.ok(hpLines.some((l) => l.text.includes('+50 Can')));

  const mpLines = getConsumableEffectLines(getItemById('mana_potion'));
  assert.ok(mpLines.some((l) => l.text.includes('+45 Mana')));

  const fireResLines = getConsumableEffectLines(getItemById('fire_resist_potion'));
  assert.ok(fireResLines.some((l) => l.text.includes('%50')));
  assert.ok(fireResLines.some((l) => l.text.includes('30 sn')));

  const elixirLines = getConsumableEffectLines(getItemById('elixir_of_renewal'));
  assert.ok(elixirLines.some((l) => l.text.includes('+85 Can')));
  assert.ok(elixirLines.some((l) => l.text.includes('+70 Mana')));

  const waterBreathLines = getConsumableEffectLines(getItemById('water_breathing_potion'));
  assert.ok(waterBreathLines.some((l) => l.text.includes('60 sn')));

  const mealLines = getConsumableEffectLines(getItemById('spicy_fire_stew'));
  assert.ok(mealLines.some((l) => l.text.includes('Can Yeniler')));
  assert.ok(mealLines.some((l) => l.text.includes('Ateş Hasarı')));
});

test('v3.9.0 quality policy: sky blocks, fish, crates, meals, and fishing rods are NEVER dynamic-quality eligible, while Starfury Blade and Sky Wing Charm ARE', () => {
  const nonDynamicIds = [
    'cloud_block',
    'sunplate_brick',
    'sky_ore',
    'sky_bar',
    'wooden_fishing_rod',
    'iron_fishing_rod',
    'sky_fishing_rod',
    'fish_forest_carp',
    'fish_frost_trout',
    'fish_cave_blindfish',
    'fish_sky_koi',
    'crate_wood',
    'crate_golden',
    'meal_grilled_carp',
    'meal_frost_stew',
    'meal_cave_skewer',
    'meal_sky_feast',
  ];
  for (const id of nonDynamicIds) {
    const def = getItemById(id);
    assert.ok(def, `Missing v3.9.0 item ${id}`);
    assert.equal(
      isDynamicQualityEligible(def),
      false,
      `v3.9.0 non-combat item ${id} must NOT be dynamic quality eligible`
    );
  }

  assert.equal(isDynamicQualityEligible(getItemById('starfury_blade')), true);
  assert.equal(isDynamicQualityEligible(getItemById('acc_sky_wing_charm')), true);

  const skyFeastLines = getConsumableEffectLines(getItemById('meal_sky_feast'));
  assert.ok(skyFeastLines.some((l) => l.text.includes('%10 Tüm Hasar')));
  assert.ok(skyFeastLines.some((l) => l.text.includes('+6 Savunma')));

  const goldenCrateLines = getConsumableEffectLines(getItemById('crate_golden'));
  assert.ok(goldenCrateLines.some((l) => l.text.includes('Saf/Kusursuz')));
});
