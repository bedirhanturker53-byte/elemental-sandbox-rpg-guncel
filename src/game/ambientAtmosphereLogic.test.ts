import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_ID } from '../data/BlockRegistry';
import {
  AMBIENT_PARTICLE_SOFT_CAP,
  isEmberLightBlockId,
  isSurfaceOnlyAmbientEffect,
  resolveAmbientSpawnPlan,
  shouldEmitLightSourceEmbers,
} from './ambientAtmosphereLogic';

test('starter_forest spawns drifting leaves & pollen by day and fireflies by night', () => {
  const dayPlan = resolveAmbientSpawnPlan({
    biome: 'starter_forest',
    depthLayer: 'surface',
    isNight: false,
    graphicsQuality: 'high',
    activeParticles: 10,
    particlePoolCapacity: 96,
  });
  assert.equal(dayPlan.shouldSpawn, true);
  assert.equal(dayPlan.isUnderground, false);
  assert.equal(dayPlan.primaryEffect, 'forest_leaf');
  assert.equal(dayPlan.secondaryEffect, 'sun_pollen');

  const nightPlan = resolveAmbientSpawnPlan({
    biome: 'starter_forest',
    depthLayer: 'surface',
    isNight: true,
    graphicsQuality: 'high',
    activeParticles: 10,
    particlePoolCapacity: 96,
  });
  assert.equal(nightPlan.shouldSpawn, true);
  assert.equal(nightPlan.primaryEffect, 'firefly');
  assert.equal(nightPlan.maxPerTick, 2);
});

test('strict surface/underground isolation: caverns never emit leaves, snow, pollen, or fireflies', () => {
  const biomes = [
    'starter_forest',
    'water_coast',
    'fire_volcanic',
    'frost_glacier',
    'storm_peaks',
    'air_sky',
    'earth_highlands',
  ] as const;
  const undergroundLayers = ['underground', 'deep_caverns'] as const;

  for (const biome of biomes) {
    for (const depthLayer of undergroundLayers) {
      for (const isNight of [false, true]) {
        const plan = resolveAmbientSpawnPlan({
          biome,
          depthLayer,
          isNight,
          graphicsQuality: 'high',
          activeParticles: 5,
          particlePoolCapacity: 96,
        });
        assert.equal(plan.shouldSpawn, true);
        assert.equal(plan.isUnderground, true);
        assert.equal(plan.primaryEffect, 'cavern_spore');
        assert.equal(plan.secondaryEffect, 'ceiling_drip');
        assert.equal(isSurfaceOnlyAmbientEffect(plan.primaryEffect), false);
        assert.equal(isSurfaceOnlyAmbientEffect(plan.secondaryEffect), false);
      }
    }
  }

  const lavaPlan = resolveAmbientSpawnPlan({
    biome: 'starter_forest',
    depthLayer: 'lava_world',
    isNight: false,
    graphicsQuality: 'high',
    activeParticles: 5,
    particlePoolCapacity: 96,
  });
  assert.equal(lavaPlan.shouldSpawn, true);
  assert.equal(lavaPlan.primaryEffect, 'lava_ember');
  assert.equal(isSurfaceOnlyAmbientEffect(lavaPlan.primaryEffect), false);
});

test('performance quality and >=60 particle budget cap strictly disable ambient and torch sparks', () => {
  const perfPlan = resolveAmbientSpawnPlan({
    biome: 'starter_forest',
    depthLayer: 'surface',
    isNight: true,
    graphicsQuality: 'performance',
    activeParticles: 0,
    particlePoolCapacity: 96,
  });
  assert.equal(perfPlan.shouldSpawn, false);
  assert.equal(perfPlan.maxPerTick, 0);
  assert.equal(
    shouldEmitLightSourceEmbers({
      graphicsQuality: 'performance',
      activeParticles: 0,
      particlePoolCapacity: 96,
    }),
    false
  );

  const cappedPlan = resolveAmbientSpawnPlan({
    biome: 'fire_volcanic',
    depthLayer: 'surface',
    isNight: false,
    graphicsQuality: 'high',
    activeParticles: AMBIENT_PARTICLE_SOFT_CAP,
    particlePoolCapacity: 96,
  });
  assert.equal(cappedPlan.shouldSpawn, false);
  assert.equal(cappedPlan.maxPerTick, 0);
  assert.equal(
    shouldEmitLightSourceEmbers({
      graphicsQuality: 'high',
      activeParticles: 60,
      particlePoolCapacity: 96,
    }),
    false
  );
  assert.equal(
    shouldEmitLightSourceEmbers({
      graphicsQuality: 'balanced',
      activeParticles: 59,
      particlePoolCapacity: 96,
    }),
    true
  );
});

test('balanced quality runs at half frequency of high quality and ember light blocks are recognized', () => {
  const highPlan = resolveAmbientSpawnPlan({
    biome: 'frost_glacier',
    depthLayer: 'surface',
    isNight: false,
    graphicsQuality: 'high',
    activeParticles: 12,
    particlePoolCapacity: 96,
  });
  const balancedPlan = resolveAmbientSpawnPlan({
    biome: 'frost_glacier',
    depthLayer: 'surface',
    isNight: false,
    graphicsQuality: 'balanced',
    activeParticles: 12,
    particlePoolCapacity: 96,
  });
  assert.equal(highPlan.primaryEffect, 'frost_crystal');
  assert.equal(balancedPlan.intervalMs, highPlan.intervalMs * 2);

  assert.equal(isEmberLightBlockId(BLOCK_ID.TORCH), true);
  assert.equal(isEmberLightBlockId(BLOCK_ID.CAMPFIRE), true);
  assert.equal(isEmberLightBlockId(BLOCK_ID.FURNACE), true);
  assert.equal(isEmberLightBlockId(BLOCK_ID.ELEMENTAL_FORGE), true);
  assert.equal(isEmberLightBlockId(BLOCK_ID.ANCIENT_FORGE), true);
  assert.equal(isEmberLightBlockId(BLOCK_ID.DIRT), false);
});
