import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID, getBlockLightEmission } from '../data/BlockRegistry';
import {
  computeEffectiveTileLight,
  computeWorldLighting,
  isTileSkyExposed,
  MAX_LIGHT_LEVEL,
  recomputeRegion,
} from './LightingEngine';
import { WorldData } from './WorldData';

describe('WorldData bit-packed lighting and biome helpers', () => {
  it('packs and unpacks skyLight and blockLight independently without corrupting each other', () => {
    const world = new WorldData('small');
    world.setSkyLight(10, 10, 15);
    world.setBlockLight(10, 10, 9);

    assert.equal(world.getSkyLight(10, 10), 15);
    assert.equal(world.getBlockLight(10, 10), 9);

    world.setSkyLight(10, 10, 4);
    assert.equal(world.getSkyLight(10, 10), 4);
    assert.equal(world.getBlockLight(10, 10), 9);

    world.setBlockLight(10, 10, 13);
    assert.equal(world.getSkyLight(10, 10), 4);
    assert.equal(world.getBlockLight(10, 10), 13);

    // Clamping bounds
    world.setSkyLight(11, 10, 99);
    world.setBlockLight(11, 10, -5);
    assert.equal(world.getSkyLight(11, 10), 15);
    assert.equal(world.getBlockLight(11, 10), 0);
  });

  it('packs and unpacks biomeId and elementIntensity independently', () => {
    const world = new WorldData('small');
    world.setBiomeCell(20, 20, 3, 12);
    assert.equal(world.getBiomeId(20, 20), 3);
    assert.equal(world.getElementIntensity(20, 20), 12);
  });
});

describe('LightingEngine 0-15 skyLight and blockLight propagation', () => {
  it('assigns skyLight=15 to open sky tiles and skyLight=0 deep beneath solid stone', () => {
    const world = new WorldData('small');
    // Build a flat solid stone slab starting at y = 40 down to y = 90
    for (let y = 40; y < 90; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    const elapsedMs = computeWorldLighting(world);
    assert.ok(elapsedMs >= 0);

    // Open sky above the slab
    assert.equal(world.getSkyLight(100, 10), MAX_LIGHT_LEVEL);
    assert.equal(world.getSkyLight(100, 39), MAX_LIGHT_LEVEL);

    // Surface crust gets attenuated sunlight bleed, deep stone (>= 6 tiles below) is pitch dark
    assert.ok(world.getSkyLight(100, 40) < MAX_LIGHT_LEVEL);
    assert.equal(world.getSkyLight(100, 50), 0);
    assert.equal(world.getSkyLight(100, 80), 0);
  });

  it('propagates blockLight from emitters (Lava, FireCrystal, CoralCrystal, SkyCrystal, Torch) with monotonic attenuation', () => {
    const world = new WorldData('small');
    // Solid ceiling at y = 20 so the chamber at y = 40..60 has zero skyLight
    for (let y = 20; y < 35; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    const emitters: ReadonlyArray<{ x: number; id: number; expected: number }> = [
      { x: 60, id: BLOCK_ID.LAVA, expected: getBlockLightEmission(BLOCK_ID.LAVA) },
      { x: 120, id: BLOCK_ID.FIRE_CRYSTAL, expected: getBlockLightEmission(BLOCK_ID.FIRE_CRYSTAL) },
      { x: 180, id: BLOCK_ID.CORAL_CRYSTAL, expected: getBlockLightEmission(BLOCK_ID.CORAL_CRYSTAL) },
      { x: 240, id: BLOCK_ID.SKY_CRYSTAL, expected: getBlockLightEmission(BLOCK_ID.SKY_CRYSTAL) },
      { x: 300, id: BLOCK_ID.TORCH, expected: getBlockLightEmission(BLOCK_ID.TORCH) },
    ];

    const chamberY = 50;
    for (const emitter of emitters) {
      assert.ok(emitter.expected > 0, `Block ${emitter.id} must emit light`);
      world.setFg(emitter.x, chamberY, emitter.id);
    }

    computeWorldLighting(world);

    for (const emitter of emitters) {
      assert.equal(world.getSkyLight(emitter.x, chamberY), 0);
      assert.equal(world.getBlockLight(emitter.x, chamberY), emitter.expected);
      assert.equal(world.getBlockLight(emitter.x + 1, chamberY), emitter.expected - 1);
      assert.equal(world.getBlockLight(emitter.x + 2, chamberY), emitter.expected - 2);
      assert.ok(
        world.getBlockLight(emitter.x + 4, chamberY) <
          world.getBlockLight(emitter.x + 1, chamberY)
      );
      assert.equal(world.getBlockLight(emitter.x + emitter.expected + 2, chamberY), 0);
    }
  });

  it('scales outdoor effective light by skyFactor at night while keeping block light sources bright', () => {
    const world = new WorldData('small');
    // Solid floor at y = 50
    for (let x = 0; x < world.width; x += 1) {
      world.setFg(x, 50, BLOCK_ID.GRASS);
    }
    // Place a torch on the surface at (200, 49)
    world.setFg(200, 49, BLOCK_ID.TORCH);

    computeWorldLighting(world);

    // Open sky tile far from the torch
    const dayOutdoor = world.getEffectiveLight(100, 49, 1.0);
    const nightOutdoor = world.getEffectiveLight(100, 49, 0.22);
    assert.equal(dayOutdoor, 15);
    assert.ok(nightOutdoor < 4, `Expected night outdoor light < 4, got ${nightOutdoor}`);
    assert.ok(nightOutdoor > 3, `Expected night outdoor light > 3 (15*0.22=3.3), got ${nightOutdoor}`);

    // Tile right beside the torch remains brightly lit at night
    const nightNearTorch = world.getEffectiveLight(201, 49, 0.22);
    assert.equal(nightNearTorch, getBlockLightEmission(BLOCK_ID.TORCH) - 1);
    assert.ok(nightNearTorch > nightOutdoor * 3);
  });

  it('recomputeRegion updates lighting locally when placing a Torch or carving a skylight', () => {
    const world = new WorldData('small');
    // Solid thick stone ceiling at y = 20..34
    for (let y = 20; y < 35; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }

    computeWorldLighting(world);
    assert.equal(world.getBlockLight(150, 45), 0);
    assert.equal(world.getSkyLight(150, 45), 0);

    // Place a torch underground and recompute only its local neighborhood
    world.setFg(150, 45, BLOCK_ID.TORCH);
    const regionMs = recomputeRegion(world, 150, 45, 150, 45);
    assert.ok(regionMs >= 0);

    const torchEmission = getBlockLightEmission(BLOCK_ID.TORCH);
    assert.equal(world.getBlockLight(150, 45), torchEmission);
    assert.equal(world.getBlockLight(153, 45), torchEmission - 3);
    assert.equal(world.getBlockLight(150, 45 + torchEmission + 2), 0);

    // Carve a vertical skylight shaft at x = 250 from y = 20..34 and recompute locally
    for (let y = 20; y < 35; y += 1) {
      world.setFg(250, y, BLOCK_ID.AIR);
    }
    recomputeRegion(world, 250, 20, 250, 45);
    assert.equal(world.getSkyLight(250, 45), MAX_LIGHT_LEVEL);
    assert.ok(world.getSkyLight(253, 45) > 0);
  });

  it('v2.5.1 keeps sky-occluded underground caves strictly at light level 0 regardless of day/night skyFactor and responds to dynamic held-torch light', () => {
    const world = new WorldData('small');
    // Thick solid stone roof at y = 20..36 creating a sealed underground cavern at y = 45
    for (let y = 20; y < 36; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        world.setFg(x, y, BLOCK_ID.STONE);
      }
    }
    computeWorldLighting(world);

    // Surface above roof is sky-exposed; cavern below roof is sheltered
    assert.equal(isTileSkyExposed(world, 100, 15), true);
    assert.equal(isTileSkyExposed(world, 100, 45), false);

    // Unlit underground cave tile stays strictly 0 in both bright day (1.0) and night (0.22)
    const skyL = world.getSkyLight(100, 45);
    const blkL = world.getBlockLight(100, 45);
    assert.equal(skyL, 0);
    assert.equal(blkL, 0);
    assert.equal(computeEffectiveTileLight(skyL, blkL, 1.0, 0), 0);
    assert.equal(computeEffectiveTileLight(skyL, blkL, 0.22, 0), 0);

    // Dynamic held-torch light illuminates the dark cave tile cleanly
    assert.equal(computeEffectiveTileLight(skyL, blkL, 0.22, 11.5), 11.5);
  });
});
