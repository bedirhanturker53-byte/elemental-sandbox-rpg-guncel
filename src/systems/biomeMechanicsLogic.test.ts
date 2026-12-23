import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import type { EquipmentState } from '../data/types';
import {
  aggregateBiomePotionBuffs,
  BIOME_POTION_IDS,
  createBiomePotionActiveBuff,
  getBiomeEnvironmentModifiers,
  getBiomePotionDefinition,
  hasAbyssLightOrRelicProtection,
  isBiomePotionId,
  type BiomeEnvironmentContext,
} from './biomeMechanicsLogic';

function makeBaseContext(
  overrides: Partial<BiomeEnvironmentContext> = {}
): BiomeEnvironmentContext {
  return {
    layer: 'surface',
    weather: 'clear',
    hasFrostProtection: false,
    hasFireProtection: false,
    hasAbyssProtection: false,
    hasLowGravityPotion: false,
    hasWaterFluidityPotion: false,
    ...overrides,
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

describe('v4.5.0 Biome Environmental Mechanics & 7 Biome Potions', () => {
  it('resolves distinct environmental modifiers for all 7 surface biomes + Deep Abyss Depth Pressure', () => {
    // 1. Starter Forest (surface regen bonus)
    const forest = getBiomeEnvironmentModifiers('starter_forest', makeBaseContext());
    assert.equal(forest.regenMultiplierBonus, 0.15);
    assert.ok(forest.naturalHpRegenPerSec > 0);
    assert.equal(forest.badge?.label, 'Bereketli Esinti');

    const forestCave = getBiomeEnvironmentModifiers(
      'starter_forest',
      makeBaseContext({ layer: 'underground' })
    );
    assert.equal(forestCave.regenMultiplierBonus, 0);

    // 2. Earth Highlands (+10% mining speed)
    const earth = getBiomeEnvironmentModifiers('earth_highlands', makeBaseContext());
    assert.equal(earth.miningSpeedBonusRatio, 0.1);
    assert.equal(earth.badge?.label, 'Sert Maden Damarı');

    // 3. Water Coast (+20% fishing speed, 1.18x swim)
    const coast = getBiomeEnvironmentModifiers('water_coast', makeBaseContext());
    assert.equal(coast.fishingSpeedBonusRatio, 0.2);
    assert.equal(coast.underwaterSpeedMultiplier, 1.18);
    assert.equal(coast.badge?.label, 'Gelgit Akıntısı');

    // 4. Frost Glacier (snowstorm -8% move speed unless protected)
    const frostStorm = getBiomeEnvironmentModifiers(
      'frost_glacier',
      makeBaseContext({ weather: 'snowstorm', hasFrostProtection: false })
    );
    assert.equal(frostStorm.frostSlipperyHint, true);
    assert.equal(frostStorm.moveSpeedMultiplier, 0.92);
    assert.equal(frostStorm.badge?.tone, 'warning');

    const frostProtected = getBiomeEnvironmentModifiers(
      'frost_glacier',
      makeBaseContext({ weather: 'snowstorm', hasFrostProtection: true })
    );
    assert.equal(frostProtected.moveSpeedMultiplier, 1);
    assert.equal(frostProtected.badge?.tone, 'neutral');

    // 5. Fire Volcanic (+10% fire damage)
    const fire = getBiomeEnvironmentModifiers('fire_volcanic', makeBaseContext());
    assert.equal(fire.fireDamageBonusRatio, 0.1);
    assert.equal(fire.volcanicHeatWarning, true);

    const fireProtected = getBiomeEnvironmentModifiers(
      'fire_volcanic',
      makeBaseContext({ hasFireProtection: true })
    );
    assert.equal(fireProtected.fireDamageBonusRatio, 0.1);
    assert.equal(fireProtected.volcanicHeatWarning, false);

    // 6. Void Rift (Low Gravity: +28% jump, 0.70 gravity & max fall, +20% mana regen)
    const voidRift = getBiomeEnvironmentModifiers('void_rift', makeBaseContext());
    assert.equal(voidRift.jumpVelocityMultiplier, 1.28);
    assert.equal(voidRift.gravityMultiplier, 0.7);
    assert.equal(voidRift.maxFallSpeedMultiplier, 0.7);
    assert.equal(voidRift.manaRegenMultiplierBonus, 0.2);
    assert.equal(voidRift.badge?.label, 'Düşük Yerçekimi');

    // 7. Crimson Ruins (+8% crit + golden solar wind particles on surface)
    const crimson = getBiomeEnvironmentModifiers('crimson_ruins', makeBaseContext());
    assert.equal(crimson.critChanceBonus, 0.08);
    assert.equal(crimson.emitSolarWindParticles, true);
    assert.equal(crimson.badge?.label, 'Güneşin Hızı');

    // 8. Deep Abyss (`lava_world`): Depth Pressure -4 light tiles when unprotected, 0 when protected
    const abyssUnlit = getBiomeEnvironmentModifiers(
      'starter_forest',
      makeBaseContext({ layer: 'lava_world', hasAbyssProtection: false })
    );
    assert.equal(abyssUnlit.depthPressureActive, true);
    assert.equal(abyssUnlit.lightRadiusDeltaTiles, -4);
    assert.equal(abyssUnlit.badge?.label, 'Derinlik Baskısı');

    const abyssLit = getBiomeEnvironmentModifiers(
      'starter_forest',
      makeBaseContext({ layer: 'lava_world', hasAbyssProtection: true })
    );
    assert.equal(abyssLit.depthPressureActive, false);
    assert.equal(abyssLit.lightRadiusDeltaTiles, 0);
    assert.equal(abyssLit.badge?.label, 'Baskı Dengelendi');
  });

  it('detects Deep Abyss protection via offhand light, Miner Lamp Helmet, Abyss accessories, or Abyss Sight potion', () => {
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment(),
        hasOffhandLight: false,
        hasAbyssSightPotion: false,
      }),
      false
    );
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment(),
        hasOffhandLight: true,
        hasAbyssSightPotion: false,
      }),
      true
    );
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment({
          helmet: { itemId: 'helmet_miner_lamp', count: 1, rarity: 'rare', upgradeLevel: 0 },
        }),
        hasOffhandLight: false,
        hasAbyssSightPotion: false,
      }),
      true
    );
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment({
          trinket: { itemId: 'acc_abyss_veil', count: 1, rarity: 'epic', upgradeLevel: 0 },
        }),
        hasOffhandLight: false,
        hasAbyssSightPotion: false,
      }),
      true
    );
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment({
          ring1: { itemId: 'acc_obsidian_core', count: 1, rarity: 'epic', upgradeLevel: 0 },
        }),
        hasOffhandLight: false,
        hasAbyssSightPotion: false,
      }),
      true
    );
    assert.equal(
      hasAbyssLightOrRelicProtection({
        equipment: emptyEquipment(),
        hasOffhandLight: false,
        hasAbyssSightPotion: true,
      }),
      true
    );
  });

  it('defines all 7 craftable biome potions, registers them in ItemRegistry & RecipeRegistry, and aggregates buff overrides', () => {
    assert.equal(BIOME_POTION_IDS.length, 7);
    const recipes = getAllRecipes();

    for (const potionId of BIOME_POTION_IDS) {
      assert.equal(isBiomePotionId(potionId), true);
      const def = getBiomePotionDefinition(potionId);
      assert.ok(def, `Missing biome potion definition: ${potionId}`);
      assert.ok(def.durationSec >= 180);

      const item = getItemById(potionId);
      assert.ok(item, `Missing ItemRegistry entry for biome potion: ${potionId}`);
      assert.equal(item.category, 'consumable');

      const recipe = recipes.find((r) => r.outputItemId === potionId);
      assert.ok(recipe, `Missing Alchemy Table recipe for biome potion: ${potionId}`);
      assert.equal(recipe.requiredStation?.type, 'alchemy_table');
    }

    const activeBuffs = [
      createBiomePotionActiveBuff('potion_frost_warmth'),
      createBiomePotionActiveBuff('potion_tide_swift'),
      createBiomePotionActiveBuff('potion_volcanic_ward'),
      createBiomePotionActiveBuff('potion_astral_feather'),
      createBiomePotionActiveBuff('potion_solar_fury'),
      createBiomePotionActiveBuff('potion_abyss_sight'),
    ];

    const agg = aggregateBiomePotionBuffs(activeBuffs);
    assert.equal(agg.frostImmune, true);
    assert.equal(agg.waterFluidity, true);
    assert.equal(agg.fishingLuckBonus, 0.15);
    assert.equal(agg.fireLavaResistRatio, 0.4);
    assert.equal(agg.lowGravity, true);
    assert.equal(agg.manaRegenMultiplierBonus, 0.2);
    assert.equal(agg.critChanceBonus, 0.12);
    assert.equal(agg.abyssSight, true);
    assert.equal(agg.caveLightBonusTiles, 6);

    // Astral Feather + Tide Swift potions grant low gravity and 1.4x swim speed anywhere (even starter_forest)
    const forestWithPotions = getBiomeEnvironmentModifiers(
      'starter_forest',
      makeBaseContext({
        hasLowGravityPotion: agg.lowGravity,
        hasWaterFluidityPotion: agg.waterFluidity,
      })
    );
    assert.equal(forestWithPotions.jumpVelocityMultiplier, 1.28);
    assert.equal(forestWithPotions.gravityMultiplier, 0.7);
    assert.equal(forestWithPotions.maxFallSpeedMultiplier, 0.7);
    assert.equal(forestWithPotions.underwaterSpeedMultiplier, 1.4);
  });
});
