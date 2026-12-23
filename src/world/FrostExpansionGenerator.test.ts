import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, isBlockSolid } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import { carveDungeonsIntoWorld } from './DungeonGenerator';
import { applyFrostExpansion } from './FrostExpansionGenerator';
import { generateSurfaceFlora } from './SurfaceFloraGenerator';
import { generateWorld } from './WorldGenerator';

test('FrostExpansionGenerator is deterministic for identical seed and preserves base WorldGenerator checksum', () => {
  const baseA = generateWorld(160160, 'small');
  const baseB = generateWorld(160160, 'small');
  assert.equal(baseA.result.checksum, baseB.result.checksum);

  const dungeonsA = carveDungeonsIntoWorld(
    baseA.world,
    160160,
    baseA.result.spawnTile,
    baseA.result.teleportTargets
  );
  const dungeonsB = carveDungeonsIntoWorld(
    baseB.world,
    160160,
    baseB.result.spawnTile,
    baseB.result.teleportTargets
  );
  generateSurfaceFlora(baseA.world, baseA.result);
  generateSurfaceFlora(baseB.world, baseB.result);

  const preFrostChecksumA = baseA.world.computeChecksum();
  const preFrostChecksumB = baseB.world.computeChecksum();
  assert.equal(preFrostChecksumA, preFrostChecksumB);

  const frostA = applyFrostExpansion(baseA.world, baseA.result, {
    dungeonStructures: dungeonsA.structures,
  });
  const frostB = applyFrostExpansion(baseB.world, baseB.result, {
    dungeonStructures: dungeonsB.structures,
  });

  assert.equal(frostA.applied, true);
  assert.deepEqual(frostA, frostB);
  assert.equal(baseA.world.computeChecksum(), baseB.world.computeChecksum());
  assert.notEqual(baseA.world.computeChecksum(), preFrostChecksumA);
});

test('FrostExpansionGenerator guarantees >=120-tile spawn separation, frozen lake, Frost ores/crystals, and safe teleport targets', () => {
  const seeds = [424242, 777111, 90210];
  for (const seed of seeds) {
    const gen = generateWorld(seed, 'small');
    const dungeons = carveDungeonsIntoWorld(
      gen.world,
      seed,
      gen.result.spawnTile,
      gen.result.teleportTargets
    );
    generateSurfaceFlora(gen.world, gen.result);

    const frost = applyFrostExpansion(gen.world, gen.result, {
      dungeonStructures: dungeons.structures,
    });

    assert.equal(frost.applied, true);
    const centerX = Math.floor((frost.bounds.minX + frost.bounds.maxX) / 2);
    assert.ok(
      Math.abs(centerX - gen.result.spawnTile.x) >= 120,
      `Expected Frost center ${centerX} to be >=120 tiles from spawn ${gen.result.spawnTile.x}`
    );

    // Frozen lake + Frost ores & crystals guaranteed
    assert.ok(frost.waterTileCount >= 10, `Expected frozen lake >= 10 water tiles, got ${frost.waterTileCount}`);
    assert.ok(frost.frostIronCount > 0, 'Expected Frost Iron ore veins');
    assert.ok(frost.frostCrystalCount > 0, 'Expected glowing Frost Crystal veins');

    // Surface Frost teleport target has solid footing, air headroom, and frost_glacier biome
    const tp = frost.frostTeleportTarget;
    assert.equal(gen.world.getBiomeId(tp.x, tp.y), BIOME_NUMERIC_ID.FROST_GLACIER);
    assert.equal(gen.world.getFg(tp.x, tp.y), BLOCK_ID.AIR);
    assert.equal(gen.world.getFg(tp.x, tp.y - 1), BLOCK_ID.AIR);
    assert.equal(isBlockSolid(gen.world.getFg(tp.x, tp.y + 1)), true);

    // Underground Frost Sanctum teleport target has solid floor and air headroom
    const stp = frost.frostSanctumTarget;
    assert.equal(gen.world.getBiomeId(stp.x, stp.y), BIOME_NUMERIC_ID.FROST_GLACIER);
    assert.equal(gen.world.getFg(stp.x, stp.y), BLOCK_ID.AIR);
    assert.equal(gen.world.getFg(stp.x, stp.y - 1), BLOCK_ID.AIR);
    assert.equal(isBlockSolid(gen.world.getFg(stp.x, stp.y + 1)), true);
  }
});

test('FrostExpansionGenerator never overwrites legacy skipColumns, skipTiles, or protected player housing bounds', () => {
  const gen = generateWorld(555016, 'small');
  const dungeons = carveDungeonsIntoWorld(
    gen.world,
    555016,
    gen.result.spawnTile,
    gen.result.teleportTargets
  );
  generateSurfaceFlora(gen.world, gen.result);

  // First probe where Frost band naturally lands for this seed
  const probe = generateWorld(555016, 'small');
  const probeDungeons = carveDungeonsIntoWorld(
    probe.world,
    555016,
    probe.result.spawnTile,
    probe.result.teleportTargets
  );
  generateSurfaceFlora(probe.world, probe.result);
  const naturalFrost = applyFrostExpansion(probe.world, probe.result, {
    dungeonStructures: probeDungeons.structures,
  });

  const guardX = naturalFrost.frostTeleportTarget.x;
  const guardY = naturalFrost.frostTeleportTarget.y + 1;
  const protectedColX = naturalFrost.bounds.minX + 12;
  const houseBox = {
    minX: guardX - 3,
    maxX: guardX + 3,
    minY: guardY - 4,
    maxY: guardY + 2,
  };

  // Stamp distinctive player-built marker blocks inside protected zones
  gen.world.setFg(guardX, guardY, BLOCK_ID.WORKBENCH);
  gen.world.setFg(protectedColX, guardY, BLOCK_ID.FURNACE);

  const skipTiles = new Set<number>([guardY * gen.world.width + guardX]);
  const skipColumns = new Set<number>([protectedColX]);

  const frostSafe = applyFrostExpansion(gen.world, gen.result, {
    skipColumns,
    skipTiles,
    protectedBounds: [houseBox],
    dungeonStructures: dungeons.structures,
  });

  assert.equal(frostSafe.applied, true);
  assert.equal(gen.world.getFg(guardX, guardY), BLOCK_ID.WORKBENCH);
  assert.equal(gen.world.getFg(protectedColX, guardY), BLOCK_ID.FURNACE);
});
