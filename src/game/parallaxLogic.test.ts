import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PARALLAX_BIOME_IDS,
  computeBlendedSkirtColors,
  computeCelestialPosition,
  computeParallaxVerticalOffset,
  computeSkyPalette,
  computeUndergroundDarkenFactor,
  createInitialBiomeWeights,
  formatParallaxWeightsSummary,
  PARALLAX_FAR_HEIGHT,
  PARALLAX_MID_HEIGHT,
  stepBiomeBlendWeights,
} from './parallaxLogic';

test('computeSkyPalette distinguishes night, dawn, day, and sunset phases smoothly', () => {
  const night = computeSkyPalette(120, 'clear', null); // 02:00
  const dawn = computeSkyPalette(375, 'clear', null); // 06:15
  const day = computeSkyPalette(720, 'clear', null); // 12:00
  const sunset = computeSkyPalette(1125, 'clear', null); // 18:45

  assert.equal(night.phase, 'night');
  assert.equal(dawn.phase, 'dawn');
  assert.equal(day.phase, 'day');
  assert.equal(sunset.phase, 'sunset');

  // Night sky is darker than day sky
  const nightZenithB = night.zenithHex & 0xff;
  const dayZenithB = day.zenithHex & 0xff;
  assert.ok(dayZenithB > nightZenithB, 'Day sky zenith should be brighter blue than night');

  // Dawn/sunset horizons have strong warm red channel
  const dawnHorizonR = (dawn.horizonHex >> 16) & 0xff;
  const sunsetHorizonR = (sunset.horizonHex >> 16) & 0xff;
  assert.ok(dawnHorizonR > 200, 'Dawn horizon should have warm orange-gold red channel');
  assert.ok(sunsetHorizonR > 200, 'Sunset horizon should have warm crimson-orange red channel');

  // Rain, blood_night, and v1.8.1 thunderstorm_event visibly modulate palette
  const rainyDay = computeSkyPalette(720, 'rain', null);
  assert.notEqual(rainyDay.zenithHex, day.zenithHex);
  const thunderDay = computeSkyPalette(720, 'rain', 'thunderstorm_event');
  assert.notEqual(thunderDay.zenithHex, day.zenithHex);
  assert.ok((thunderDay.zenithHex & 0xff) < (day.zenithHex & 0xff), 'Thunderstorm sky zenith should be darker indigo than clear day');
  const bloodNight = computeSkyPalette(120, 'clear', 'blood_night');
  const bloodR = (bloodNight.horizonHex >> 16) & 0xff;
  const normalNightR = (night.horizonHex >> 16) & 0xff;
  assert.ok(bloodR > normalNightR + 50, 'Blood night should redden the night horizon');
});

test('computeCelestialPosition places Sun high at noon and Moon + stars + aurora at midnight', () => {
  const noon = computeCelestialPosition(750); // 12:30
  assert.equal(noon.sunVisible, true);
  assert.ok(noon.sunNormY < 0.25, 'Sun should be near zenith around noon');
  assert.equal(noon.moonVisible, false);
  assert.equal(noon.starAlpha, 0);
  assert.equal(noon.auroraAlpha, 0);

  const midnight = computeCelestialPosition(30); // 00:30
  assert.equal(midnight.sunVisible, false);
  assert.equal(midnight.moonVisible, true);
  assert.ok(midnight.moonNormY < 0.3, 'Moon should be high in the sky around midnight');
  assert.equal(midnight.starAlpha, 1);
  assert.ok(midnight.auroraAlpha > 0.9, 'Aurora should shine brightly at deep night');
});

test('stepBiomeBlendWeights smoothly crossfades across 9 biomes (including storm_peaks, void_rift, crimson_ruins) and always sums to 1.0', () => {
  assert.equal(ALL_PARALLAX_BIOME_IDS.length, 9);
  assert.ok(ALL_PARALLAX_BIOME_IDS.includes('storm_peaks'));
  assert.ok(ALL_PARALLAX_BIOME_IDS.includes('void_rift'));
  assert.ok(ALL_PARALLAX_BIOME_IDS.includes('crimson_ruins'));

  let weights = createInitialBiomeWeights('starter_forest');
  assert.equal(weights.starter_forest, 1);

  // Halfway through 1.2s fade toward frost_glacier
  weights = stepBiomeBlendWeights(weights, 'frost_glacier', 0.6, 1.2);
  assert.ok(weights.starter_forest > 0.2 && weights.starter_forest < 0.8);
  assert.ok(weights.frost_glacier > 0.2 && weights.frost_glacier < 0.8);
  const midSum = ALL_PARALLAX_BIOME_IDS.reduce((acc, id) => acc + weights[id], 0);
  assert.ok(Math.abs(midSum - 1) < 1e-5, `Weights must sum to 1.0, got ${midSum}`);

  // Summary shows both transitioning biomes
  const midSummary = formatParallaxWeightsSummary(weights);
  assert.ok(midSummary.includes('frost_glacier') && midSummary.includes('starter_forest'));

  // Completing fade reaches frost_glacier = 1
  weights = stepBiomeBlendWeights(weights, 'frost_glacier', 1.2, 1.2);
  assert.equal(weights.frost_glacier, 1);
  assert.equal(weights.starter_forest, 0);
  assert.equal(formatParallaxWeightsSummary(weights), 'frost_glacier %100');

  // Crossfade to v1.8.0 storm_peaks and v4.2.0 outer biomes
  weights = stepBiomeBlendWeights(weights, 'storm_peaks', 1.2, 1.2);
  assert.equal(weights.storm_peaks, 1);
  assert.equal(formatParallaxWeightsSummary(weights), 'storm_peaks %100');

  weights = stepBiomeBlendWeights(weights, 'void_rift', 1.2, 1.2);
  assert.equal(weights.void_rift, 1);
  assert.equal(formatParallaxWeightsSummary(weights), 'void_rift %100');

  weights = stepBiomeBlendWeights(weights, 'crimson_ruins', 1.2, 1.2);
  assert.equal(weights.crimson_ruins, 1);
  assert.equal(formatParallaxWeightsSummary(weights), 'crimson_ruins %100');
});

test('computeUndergroundDarkenFactor returns 0 in sky, gradual in surface/underground, and 1 in deep/lava', () => {
  assert.equal(computeUndergroundDarkenFactor('sky', 20, 500), 0);
  assert.equal(computeUndergroundDarkenFactor('surface', 100, 500), 0);
  const upperUnderground = computeUndergroundDarkenFactor('underground', 180, 500);
  assert.ok(upperUnderground >= 0.45 && upperUnderground < 1);
  assert.equal(computeUndergroundDarkenFactor('deep_caverns', 340, 500), 1);
  assert.equal(computeUndergroundDarkenFactor('lava_world', 460, 500), 1);
});

test('v2.5.0 seamless parallax: bottom skirts extend past viewport, local surface aligns hills, and biome haze tints horizon', () => {
  assert.equal(PARALLAX_FAR_HEIGHT, 200);
  assert.equal(PARALLAX_MID_HEIGHT, 180);

  const layout = computeParallaxVerticalOffset(900, 450, 1968, 1968, 1984);
  // Skirts overlap bottom 4 px of each TileSprite so there is zero gap seam
  assert.equal(layout.farSkirtTopY, layout.farY + PARALLAX_FAR_HEIGHT - 4);
  assert.equal(layout.midSkirtTopY, layout.midY + PARALLAX_MID_HEIGHT - 4);
  assert.ok(layout.midY > layout.farY, 'Mid hills sit below distant mountain peaks');

  // Blended skirt colors shift cleanly between Starter Forest and Fire Volcanic / Frost Glacier
  const forestWeights = createInitialBiomeWeights('starter_forest');
  const fireWeights = createInitialBiomeWeights('fire_volcanic');
  const frostWeights = createInitialBiomeWeights('frost_glacier');

  const forestSkirt = computeBlendedSkirtColors(forestWeights, 0xffffff, 0xffffff);
  const fireSkirt = computeBlendedSkirtColors(fireWeights, 0xffffff, 0xffffff);
  const frostSkirt = computeBlendedSkirtColors(frostWeights, 0xffffff, 0xffffff);
  assert.notEqual(forestSkirt.midSkirtHex, fireSkirt.midSkirtHex);
  assert.notEqual(forestSkirt.farSkirtHex, frostSkirt.farSkirtHex);

  // Biome-aware horizon haze tints Fire Volcanic warmer (higher R) and Frost Glacier cooler (higher B)
  const fireDay = computeSkyPalette(720, 'clear', null, fireWeights);
  const frostDay = computeSkyPalette(720, 'clear', null, frostWeights);
  const fireR = (fireDay.horizonHex >> 16) & 0xff;
  const fireB = fireDay.horizonHex & 0xff;
  const frostB = frostDay.horizonHex & 0xff;
  assert.ok(fireR > fireB, 'Fire Volcanic daytime horizon should carry warm smoky amber haze');
  assert.ok(frostB > fireB, 'Frost Glacier daytime horizon should carry cooler icy blue mist');
});
