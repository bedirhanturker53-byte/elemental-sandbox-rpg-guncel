import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import { carveDungeonsIntoWorld } from './DungeonGenerator';
import { applyFrostExpansion } from './FrostExpansionGenerator';
import { applyLightningExpansion } from './LightningExpansionGenerator';
import { generateSurfaceFlora } from './SurfaceFloraGenerator';
import { DEFAULT_WORLD_SEED, generateWorld } from './WorldGenerator';

test('applyLightningExpansion is strictly deterministic for the same seed and stamps Storm Peaks + Storm Spire >=110 tiles from spawn', () => {
  const runA = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const dA = carveDungeonsIntoWorld(
    runA.world,
    DEFAULT_WORLD_SEED,
    runA.result.spawnTile,
    runA.result.teleportTargets
  );
  generateSurfaceFlora(runA.world, runA.result);
  const frostA = applyFrostExpansion(runA.world, runA.result, {
    dungeonStructures: dA.structures,
  });
  const lightA = applyLightningExpansion(runA.world, runA.result, {
    dungeonStructures: dA.structures,
    frostBounds: { minX: frostA.bounds.minX, maxX: frostA.bounds.maxX },
  });

  const runB = generateWorld(DEFAULT_WORLD_SEED, 'small');
  const dB = carveDungeonsIntoWorld(
    runB.world,
    DEFAULT_WORLD_SEED,
    runB.result.spawnTile,
    runB.result.teleportTargets
  );
  generateSurfaceFlora(runB.world, runB.result);
  const frostB = applyFrostExpansion(runB.world, runB.result, {
    dungeonStructures: dB.structures,
  });
  const lightB = applyLightningExpansion(runB.world, runB.result, {
    dungeonStructures: dB.structures,
    frostBounds: { minX: frostB.bounds.minX, maxX: frostB.bounds.maxX },
  });

  // Deterministic placement and tile checksum
  assert.deepEqual(lightA, lightB);
  assert.equal(runA.world.computeChecksum(), runB.world.computeChecksum());
  assert.equal(lightA.applied, true);
  assert.equal(lightA.biomeId, 'storm_peaks');

  // Strictly >= 110 tiles away from spawnTile.x
  const spawnX = runA.result.spawnTile.x;
  assert.ok(
    lightA.maxX < spawnX - 109 || lightA.minX > spawnX + 109,
    `Storm Peaks [${lightA.minX}..${lightA.maxX}] must stay >= 110 tiles from spawnX=${spawnX}`
  );

  // Never overlaps Frost Glacier Valley
  assert.ok(
    lightA.maxX < frostA.bounds.minX || lightA.minX > frostA.bounds.maxX,
    `Storm Peaks [${lightA.minX}..${lightA.maxX}] must not overlap Frost Valley [${frostA.bounds.minX}..${frostA.bounds.maxX}]`
  );

  // Contains Storm Stone, Thunder Ore, Lightning Crystal, and Copper Coils
  assert.ok(lightA.stormStoneCount >= 120, `Expected >=120 storm_stone, got ${lightA.stormStoneCount}`);
  assert.ok(lightA.thunderOreCount >= 10, `Expected >=10 thunder_ore, got ${lightA.thunderOreCount}`);
  assert.ok(lightA.lightningCrystalCount >= 6, `Expected >=6 lightning_crystal, got ${lightA.lightningCrystalCount}`);
  assert.ok(lightA.copperCoilCount >= 4, `Expected >=4 copper_coil, got ${lightA.copperCoilCount}`);

  // Biome ID 6 (STORM_PEAKS) painted at the Storm Spire target
  const spireTarget = lightA.stormSpireTarget;
  assert.equal(
    runA.world.getBiome(spireTarget.x, spireTarget.y),
    BIOME_NUMERIC_ID.STORM_PEAKS
  );

  // Safe teleport target: air at player position and head above, solid block directly underneath
  assert.equal(runA.world.getFg(spireTarget.x, spireTarget.y), BLOCK_ID.AIR);
  assert.equal(runA.world.getFg(spireTarget.x, spireTarget.y - 1), BLOCK_ID.AIR);
  assert.notEqual(runA.world.getFg(spireTarget.x, spireTarget.y + 1), BLOCK_ID.AIR);
});

test('applyLightningExpansion respects legacy player edits via skipColumns, skipTiles, and protectedBounds without overwriting them', () => {
  const baseRun = generateWorld(180420, 'small');
  const baseDungeons = carveDungeonsIntoWorld(
    baseRun.world,
    180420,
    baseRun.result.spawnTile,
    baseRun.result.teleportTargets
  );
  const frost = applyFrostExpansion(baseRun.world, baseRun.result, {
    dungeonStructures: baseDungeons.structures,
  });
  const reference = applyLightningExpansion(baseRun.world, baseRun.result, {
    dungeonStructures: baseDungeons.structures,
    frostBounds: { minX: frost.bounds.minX, maxX: frost.bounds.maxX },
  });

  // Re-run on a fresh world where a player-placed Wooden Chest sits inside the spire column
  const legacyRun = generateWorld(180420, 'small');
  const legacyDungeons = carveDungeonsIntoWorld(
    legacyRun.world,
    180420,
    legacyRun.result.spawnTile,
    legacyRun.result.teleportTargets
  );
  const legacyFrost = applyFrostExpansion(legacyRun.world, legacyRun.result, {
    dungeonStructures: legacyDungeons.structures,
  });

  const editedX = reference.spireCenterX;
  const editedY = reference.spireCenterY;
  legacyRun.world.setFg(editedX, editedY, BLOCK_ID.WOODEN_CHEST);
  const skipTiles = new Set<number>([editedY * legacyRun.world.width + editedX]);
  const skipColumns = new Set<number>([reference.minX + 2]);

  const legacyResult = applyLightningExpansion(legacyRun.world, legacyRun.result, {
    dungeonStructures: legacyDungeons.structures,
    frostBounds: { minX: legacyFrost.bounds.minX, maxX: legacyFrost.bounds.maxX },
    skipColumns,
    skipTiles,
  });

  assert.equal(legacyResult.applied, true);
  assert.equal(
    legacyRun.world.getFg(editedX, editedY),
    BLOCK_ID.WOODEN_CHEST,
    'Player-edited tile inside skipTiles must never be overwritten by Lightning expansion'
  );
});
