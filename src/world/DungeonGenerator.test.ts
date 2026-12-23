import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { generateWorld } from './WorldGenerator';
import {
  carveDungeonsIntoWorld,
  verifyDungeonConnectivity,
} from './DungeonGenerator';

test('carveDungeonsIntoWorld is deterministic and carves 5 unique dungeons without modifying WorldGenerator checksum', () => {
  const seed = 620042;
  const baseA = generateWorld(seed, 'small');
  const baseB = generateWorld(seed, 'small');

  assert.equal(baseA.result.checksum, baseB.result.checksum);

  const dA = carveDungeonsIntoWorld(
    baseA.world,
    seed,
    baseA.result.spawnTile,
    baseA.result.teleportTargets,
    4
  );
  const dB = carveDungeonsIntoWorld(
    baseB.world,
    seed,
    baseB.result.spawnTile,
    baseB.result.teleportTargets,
    4
  );

  assert.equal(dA.structures.length, 5);
  assert.equal(dB.structures.length, 5);
  assert.equal(dA.carvedBlocksCount, dB.carvedBlocksCount);
  assert.ok(dA.carvedBlocksCount > 400);

  const kinds = new Set(dA.structures.map((s) => s.kind));
  assert.deepEqual(
    Array.from(kinds).sort(),
    ['air_temple', 'ancient_crypt', 'earth_temple', 'fire_temple', 'water_temple']
  );

  for (let i = 0; i < dA.structures.length; i += 1) {
    assert.deepEqual(dA.structures[i], dB.structures[i]);
  }
});

test('carveDungeonsIntoWorld places non-overlapping, spawn-safe, fully BFS-reachable dungeons on small and medium worlds', () => {
  const configs: ReadonlyArray<{ seed: number; size: 'small' | 'medium' }> = [
    { seed: 621001, size: 'small' },
    { seed: 622002, size: 'medium' },
  ];

  for (const cfg of configs) {
    const generated = generateWorld(cfg.seed, cfg.size);
    const { structures } = carveDungeonsIntoWorld(
      generated.world,
      cfg.seed,
      generated.result.spawnTile,
      generated.result.teleportTargets,
      4
    );

    assert.equal(structures.length, 5);

    for (let i = 0; i < structures.length; i += 1) {
      const s = structures[i];

      // Stay well clear of world spawn
      const spawnDistX = Math.abs(s.entranceSpawnTile.x - generated.result.spawnTile.x);
      const spawnDistY = Math.abs(s.entranceSpawnTile.y - generated.result.spawnTile.y);
      const spawnDist = Math.hypot(spawnDistX, spawnDistY);
      assert.ok(
        spawnDist >= 40,
        `Dungeon ${s.id} too close to spawn (${spawnDist.toFixed(1)} tiles)`
      );

      // No overlap with any other dungeon
      for (let j = i + 1; j < structures.length; j += 1) {
        const other = structures[j];
        const overlapsX =
          s.bounds.x < other.bounds.x + other.bounds.width &&
          s.bounds.x + s.bounds.width > other.bounds.x;
        const overlapsY =
          s.bounds.y < other.bounds.y + other.bounds.height &&
          s.bounds.y + s.bounds.height > other.bounds.y;
        assert.equal(
          overlapsX && overlapsY,
          false,
          `Dungeons ${s.id} and ${other.id} overlap`
        );
      }

      // BFS reachability check from entrance to every room, rune, chest, and guardian
      const conn = verifyDungeonConnectivity(generated.world, s);
      assert.equal(
        conn.connected,
        true,
        `Dungeon ${s.id} has unreachable targets: ${conn.unreachableTargets.join(', ')}`
      );
      assert.ok(conn.reachableTilesCount >= 80);

      // Verify carved dungeon blocks exist at key coordinates
      assert.equal(
        generated.world.getFg(s.chest.tileX, s.chest.tileY),
        BLOCK_ID.DUNGEON_CHEST
      );
      assert.equal(
        generated.world.getBg(s.chest.tileX, s.chest.tileY),
        WALL_ID.DUNGEON_WALL
      );
      assert.equal(s.puzzle.runes.length, 3);
      for (const rune of s.puzzle.runes) {
        assert.equal(generated.world.getFg(rune.tileX, rune.tileY), BLOCK_ID.PUZZLE_RUNE);
      }
      assert.ok(s.traps.length >= 3, `Dungeon ${s.id} should contain spike, dart, and flame traps`);

      // v3.6.3 distributed multi-floor dungeon verification (dungeonVersion = 4)
      assert.equal(s.dungeonVersion, 4);
      assert.equal(s.bounds.width, 56);
      assert.equal(s.bounds.height, 24);
      assert.equal(s.rooms.length, 5);
      assert.equal(s.secretSwitches?.length, 3);
      assert.ok(
        s.puzzle.sequenceOrder && s.puzzle.sequenceOrder.length === 3,
        `Dungeon ${s.id} v4 must have a 3-element shuffled sequenceOrder`
      );
      assert.notDeepEqual(
        s.puzzle.sequenceOrder,
        [0, 1, 2],
        `Dungeon ${s.id} v4 sequenceOrder must never be trivial [0, 1, 2]`
      );
      const uniqueRuneYs = new Set(s.puzzle.runes.map((r) => r.tileY));
      assert.equal(
        uniqueRuneYs.size,
        3,
        `Dungeon ${s.id} v4 runes must be distributed across 3 distinct floors/rooms`
      );
      assert.ok(
        s.roomEnemies && s.roomEnemies.length >= 6,
        `Dungeon ${s.id} v4 must populate multi-room enemies`
      );
      const uniqueEnemyRooms = new Set((s.roomEnemies ?? []).map((m) => m.roomId));
      assert.ok(
        uniqueEnemyRooms.size >= 4,
        `Dungeon ${s.id} v4 roomEnemies must span at least 4 distinct rooms`
      );
      assert.ok(s.bossChest, `Dungeon ${s.id} should have a LOCKED_BOSS_CHEST`);
      assert.equal(
        generated.world.getFg(s.bossChest.tileX, s.bossChest.tileY),
        BLOCK_ID.LOCKED_BOSS_CHEST
      );
      if (s.kind === 'ancient_crypt') {
        assert.equal(
          s.templeEntranceDoors?.length ?? 0,
          0,
          'Starter Ancient Crypt must remain open without a boss-key temple door'
        );
      } else {
        assert.equal(
          s.templeEntranceDoors?.length,
          3,
          `Elemental temple ${s.id} must have a 3-tile LOCKED_TEMPLE_DOOR_CLOSED gate`
        );
        for (const dt of s.templeEntranceDoors ?? []) {
          assert.equal(
            generated.world.getFg(dt.x, dt.y),
            BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED
          );
        }
      }
      assert.ok(s.elementSeal, `Dungeon ${s.id} should have an Element Rune Seal`);
      assert.equal(
        generated.world.getFg(s.elementSeal.tileX, s.elementSeal.tileY),
        BLOCK_ID.ELEMENT_RUNE_SEAL
      );
      assert.ok(s.secretChest, `Dungeon ${s.id} should have a secret alcove chest`);
      assert.equal(
        generated.world.getFg(s.secretChest.tileX, s.secretChest.tileY),
        BLOCK_ID.DUNGEON_CHEST
      );
      assert.ok(s.vaultGates && s.vaultGates.length >= 2);
      assert.ok(s.bridgeTiles && s.bridgeTiles.length >= 4);
      assert.ok(s.ambushZone && s.ambushZone.wave1EnemyIds.length >= 3 && s.ambushZone.wave2EnemyIds.length >= 3);
      assert.ok(s.wiredTiles && s.wiredTiles.length >= 6);

      // Verify Cracked Dungeon Brick & Dungeon Spikes exist inside bounds
      let crackedCount = 0;
      let spikesCount = 0;
      for (let y = s.bounds.y; y < s.bounds.y + s.bounds.height; y += 1) {
        for (let x = s.bounds.x; x < s.bounds.x + s.bounds.width; x += 1) {
          const fg = generated.world.getFg(x, y);
          if (fg === BLOCK_ID.CRACKED_DUNGEON_BRICK) crackedCount += 1;
          if (fg === BLOCK_ID.DUNGEON_SPIKES) spikesCount += 1;
        }
      }
      assert.ok(crackedCount >= 2, `Dungeon ${s.id} should contain cracked dungeon bricks`);
      assert.ok(spikesCount >= 6, `Dungeon ${s.id} should contain dungeon spikes`);
    }
  }
});

test('carveDungeonsIntoWorld preserves legacy dungeonVersion = 1 layout identically for old saves', () => {
  const seed = 623003;
  const generated = generateWorld(seed, 'small');
  const v1 = carveDungeonsIntoWorld(
    generated.world,
    seed,
    generated.result.spawnTile,
    generated.result.teleportTargets,
    1
  );

  assert.equal(v1.dungeonVersion, 1);
  assert.equal(v1.wiredTiles.length, 0);
  assert.equal(v1.structures.length, 5);
  for (const s of v1.structures) {
    assert.equal(s.dungeonVersion, 1);
    const expectedWidth = s.kind === 'ancient_crypt' ? 58 : 47;
    assert.equal(s.bounds.width, expectedWidth);
    assert.equal(s.bounds.height, 12);
    assert.equal(s.secretSwitches, undefined);
    assert.equal(s.elementSeal, undefined);
    assert.equal(s.ambushZone, undefined);
    const conn = verifyDungeonConnectivity(generated.world, s);
    assert.equal(conn.connected, true);
  }
});

test('carveDungeonsIntoWorld preserves legacy dungeonVersion = 2 layout identically for v2.1..v2.5 saves', () => {
  const seed = 623009;
  const generated = generateWorld(seed, 'small', 3);
  const v2 = carveDungeonsIntoWorld(
    generated.world,
    seed,
    generated.result.spawnTile,
    generated.result.teleportTargets,
    2
  );

  assert.equal(v2.dungeonVersion, 2);
  assert.equal(v2.structures.length, 5);
  for (const s of v2.structures) {
    assert.equal(s.dungeonVersion, 2);
    assert.equal(s.secretSwitches?.length, 2);
    assert.equal(s.templeEntranceDoors, undefined);
    assert.equal(s.bossChest, undefined);
    const conn = verifyDungeonConnectivity(generated.world, s);
    assert.equal(conn.connected, true);
  }
});

test('carveDungeonsIntoWorld preserves legacy dungeonVersion = 3 layout identically for v2.6..v3.6.2 saves', () => {
  const seed = 623015;
  const generated = generateWorld(seed, 'small');
  const v3 = carveDungeonsIntoWorld(
    generated.world,
    seed,
    generated.result.spawnTile,
    generated.result.teleportTargets,
    3
  );

  assert.equal(v3.dungeonVersion, 3);
  assert.equal(v3.structures.length, 5);
  for (const s of v3.structures) {
    assert.equal(s.dungeonVersion, 3);
    assert.equal(s.secretSwitches?.length, 3);
    assert.ok(s.bossChest, 'v3 dungeon must preserve bossChest');
    assert.equal(s.roomEnemies, undefined);
    assert.equal(s.puzzle.sequenceOrder, undefined);
    const conn = verifyDungeonConnectivity(generated.world, s);
    assert.equal(conn.connected, true);
  }
});

test('v4.4.0 carveDungeonsIntoWorld default dungeonVersion = 5 generates 6 deterministic biome dungeons with 0 legacy rectangles', () => {
  const seed = 624400;
  const runA = generateWorld(seed, 'small', 10);
  const runB = generateWorld(seed, 'small', 10);

  const dA = carveDungeonsIntoWorld(
    runA.world,
    seed,
    runA.result.spawnTile,
    runA.result.teleportTargets,
    5,
    runA.result.worldPlayableBounds
  );
  const dB = carveDungeonsIntoWorld(
    runB.world,
    seed,
    runB.result.spawnTile,
    runB.result.teleportTargets,
    5,
    runB.result.worldPlayableBounds
  );

  assert.equal(dA.dungeonVersion, 5);
  assert.equal(dA.structures.length, 0);
  assert.ok(dA.biomeDungeons);
  assert.equal(dA.biomeDungeons.length, 6);
  assert.equal(dA.carvedBlocksCount, dB.carvedBlocksCount);
  assert.deepEqual(dA.biomeDungeons, dB.biomeDungeons);
});



