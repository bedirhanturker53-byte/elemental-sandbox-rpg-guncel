import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { getAllCrops, getCropById, getCropBySeedItemId } from '../data/CropRegistry';
import { FarmingSystem } from './FarmingSystem';
import {
  advanceCropGrowth,
  canPlantSeed,
  canTillTile,
  createCropPlot,
  getElementalGrowthMultiplier,
  getFarmingExtraYieldChance,
  getTotalGameMinutes,
  harvestCropPlot,
  isPlotMature,
  isPlotWatered,
  matureCropPlot,
  WATER_DURATION_GAME_MINUTES,
  waterCropPlot,
} from './farmingLogic';

test('CropRegistry exposes 5 frozen crops including frost_berry and maps medicinal_herb to healing_herb', () => {
  const crops = getAllCrops();
  assert.equal(crops.length, 5);

  const herb = getCropById('medicinal_herb');
  assert.ok(herb);
  assert.equal(herb.harvestItemId, 'healing_herb');
  assert.equal(herb.regrows, true);
  assert.equal(getCropBySeedItemId('herb_seed')?.id, 'medicinal_herb');

  const pepper = getCropById('fire_pepper');
  assert.ok(pepper);
  assert.equal(pepper.preferredElement, 'fire');
  assert.equal(getCropBySeedItemId('fire_pepper_seed')?.id, 'fire_pepper');

  const frostBerry = getCropById('frost_berry');
  assert.ok(frostBerry);
  assert.equal(frostBerry.preferredElement, 'frost');
  assert.equal(frostBerry.regrows, true);
  assert.equal(getCropBySeedItemId('frost_berry_seed')?.id, 'frost_berry');
});

test('canTillTile allows Dirt/Grass with Air above and rejects Stone or covered tiles', () => {
  assert.equal(canTillTile(BLOCK_ID.DIRT, BLOCK_ID.AIR), true);
  assert.equal(canTillTile(BLOCK_ID.GRASS, BLOCK_ID.AIR), true);
  assert.equal(canTillTile(BLOCK_ID.STONE, BLOCK_ID.AIR), false);
  assert.equal(canTillTile(BLOCK_ID.TILLED_SOIL, BLOCK_ID.AIR), false);
  assert.equal(canTillTile(BLOCK_ID.DIRT, BLOCK_ID.TORCH), false);
  assert.equal(canTillTile(BLOCK_ID.GRASS, BLOCK_ID.STONE), false);
});

test('canPlantSeed requires Air above TILLED_SOIL and no existing crop', () => {
  assert.equal(canPlantSeed(BLOCK_ID.AIR, BLOCK_ID.TILLED_SOIL, false), true);
  assert.equal(canPlantSeed(BLOCK_ID.AIR, BLOCK_ID.TILLED_SOIL, true), false);
  assert.equal(canPlantSeed(BLOCK_ID.AIR, BLOCK_ID.DIRT, false), false);
  assert.equal(canPlantSeed(BLOCK_ID.AIR, BLOCK_ID.GRASS, false), false);
  assert.equal(canPlantSeed(BLOCK_ID.TORCH, BLOCK_ID.TILLED_SOIL, false), false);
});

test('getElementalGrowthMultiplier applies 1.5x matching, 0.6x opposing, and 1.0x neutral elemental speed', () => {
  const firePepper = getCropById('fire_pepper');
  const wheat = getCropById('wheat');
  assert.ok(firePepper && wheat);

  assert.equal(getElementalGrowthMultiplier(firePepper, 'fire'), 1.5);
  assert.equal(getElementalGrowthMultiplier(firePepper, 'water'), 0.6);
  assert.equal(getElementalGrowthMultiplier(firePepper, 'earth'), 1.0);
  assert.equal(getElementalGrowthMultiplier(firePepper, 'air'), 1.0);

  assert.equal(getElementalGrowthMultiplier(wheat, 'fire'), 1.0);
  assert.equal(getElementalGrowthMultiplier(wheat, 'water'), 1.0);
  assert.equal(getElementalGrowthMultiplier(wheat, 'earth'), 1.0);
  assert.equal(getElementalGrowthMultiplier(wheat, 'air'), 1.0);

  const frostBerry = getCropById('frost_berry');
  assert.ok(frostBerry);
  assert.equal(getElementalGrowthMultiplier(frostBerry, 'frost'), 1.5);
  assert.equal(getElementalGrowthMultiplier(frostBerry, 'fire'), 0.6);
  assert.equal(getElementalGrowthMultiplier(frostBerry, 'water'), 1.0);
});

test('advanceCropGrowth requires watering, respects water expiry, and matures faster in preferred biome', () => {
  const firePepper = getCropById('fire_pepper');
  assert.ok(firePepper);

  const startMinutes = getTotalGameMinutes(1, 600);
  const dryPlot = createCropPlot(100, 50, 'fire_pepper', 0);
  assert.equal(isPlotWatered(dryPlot, startMinutes), false);

  // Dry plot should not advance at all
  const afterDryTick = advanceCropGrowth(dryPlot, firePepper, 120, startMinutes + 120, 'fire');
  assert.equal(afterDryTick.growthProgress, 0);
  assert.equal(afterDryTick.stage, 0);

  // Watering grants 360 game minutes of moisture
  const watered = waterCropPlot(dryPlot, startMinutes);
  assert.equal(watered.wateredUntilTotalMinutes, startMinutes + WATER_DURATION_GAME_MINUTES);
  assert.equal(isPlotWatered(watered, startMinutes + 100), true);

  // Same 120 watered minutes: Fire biome grows 2.5x faster than opposing Water biome (1.5 vs 0.6)
  const fireGrown = advanceCropGrowth(watered, firePepper, 120, startMinutes + 120, 'fire');
  const waterGrown = advanceCropGrowth(watered, firePepper, 120, startMinutes + 120, 'water');
  assert.ok(fireGrown.growthProgress > waterGrown.growthProgress);
  assert.ok(
    Math.abs(fireGrown.growthProgress / waterGrown.growthProgress - 2.5) < 0.001
  );

  // Advance past baseGrowMinutes while watered -> matures to final stage
  const wateredLong = waterCropPlot(fireGrown, startMinutes + 120, 600);
  const mature = advanceCropGrowth(
    wateredLong,
    firePepper,
    600,
    startMinutes + 720,
    'fire'
  );
  assert.equal(isPlotMature(mature, firePepper), true);
  assert.equal(mature.stage, firePepper.stages);
});

test('harvestCropPlot rejects immature crops, regrows medicinal_herb, and applies farming mastery extra yield', () => {
  const wheat = getCropById('wheat');
  const herb = getCropById('medicinal_herb');
  assert.ok(wheat && herb);

  const immatureWheat = createCropPlot(20, 30, 'wheat', 0);
  const failHarvest = harvestCropPlot(immatureWheat, wheat, 1, () => 0.1);
  assert.equal(failHarvest.harvested, false);
  assert.equal(failHarvest.drops.length, 0);
  assert.equal(failHarvest.nextPlot, immatureWheat);

  // Mature wheat with mastery Lv 5 (+32% extra yield chance) and low roll -> gets extra yield + 2 seeds, clears plot
  assert.equal(getFarmingExtraYieldChance(1), 0);
  assert.equal(getFarmingExtraYieldChance(5), 0.32);

  const matureWheat = matureCropPlot(immatureWheat, wheat);
  const wheatHarvest = harvestCropPlot(matureWheat, wheat, 5, () => 0.1);
  assert.equal(wheatHarvest.harvested, true);
  assert.equal(wheatHarvest.nextPlot, null);
  const wheatDrop = wheatHarvest.drops.find((d) => d.itemId === 'wheat');
  const seedDrop = wheatHarvest.drops.find((d) => d.itemId === 'wheat_seed');
  assert.ok(wheatDrop && wheatDrop.count === wheat.baseYield[0] + 1);
  assert.ok(seedDrop && seedDrop.count === 2);

  // Mature medicinal_herb harvests 'healing_herb' and regrows to stage 1 instead of clearing
  const matureHerb = matureCropPlot(createCropPlot(21, 30, 'medicinal_herb', 500), herb);
  const herbHarvest = harvestCropPlot(matureHerb, herb, 1, () => 0.9);
  assert.equal(herbHarvest.harvested, true);
  assert.ok(herbHarvest.drops.some((d) => d.itemId === 'healing_herb'));
  assert.ok(herbHarvest.nextPlot !== null);
  assert.equal(herbHarvest.nextPlot.stage, 1);
  assert.equal(herbHarvest.nextPlot.cropId, 'medicinal_herb');
});

test('FarmingSystem handles planting, watering, time-tick growth, harvest, and tilled soil removal', async () => {
  const { WorldData } = await import('../world/WorldData');
  const world = new WorldData('small');
  world.setFg(50, 41, BLOCK_ID.TILLED_SOIL);
  world.setFg(50, 40, BLOCK_ID.AIR);
  world.setFg(55, 41, BLOCK_ID.TILLED_SOIL);
  world.setFg(55, 40, BLOCK_ID.AIR);

  const system = new FarmingSystem();
  const t0 = getTotalGameMinutes(1, 480);
  system.reset(t0);

  assert.ok(system.plantSeed(world, 50, 40, 'carrot_seed'));
  assert.equal(system.plantSeed(world, 50, 40, 'wheat_seed'), null); // Already occupied
  assert.ok(system.waterPlotAt(50, 40, t0));

  const stats0 = system.getStats(t0);
  assert.equal(stats0.plantedCropCount, 1);
  assert.equal(stats0.wateredCropCount, 1);
  assert.equal(stats0.matureCropCount, 0);

  // Grow via time tick
  const changed = system.onTimeTick(world, t0 + 180);
  assert.equal(changed, true);

  // Force mature for testing and verify harvest
  assert.equal(system.matureAllCropsForTesting(), 1);
  assert.equal(system.hasMatureCropAt(50, 40), true);

  const harvest = system.harvestAt(50, 40, 2);
  assert.ok(harvest && harvest.harvested);
  assert.equal(system.hasCropAt(50, 40), false);

  // Removing tilled soil beneath a planted crop returns its seed item ID
  assert.ok(system.plantSeed(world, 55, 40, 'fire_pepper_seed'));
  const removedSeedId = system.removeCropAboveSoil(55, 41);
  assert.equal(removedSeedId, 'fire_pepper_seed');
  assert.equal(system.hasCropAt(55, 40), false);
});
