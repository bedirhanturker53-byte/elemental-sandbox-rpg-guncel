import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getEnemyById } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import { isEquipmentQualityEligible } from '../systems/itemQualityLogic';
import { resolveCanonicalItemRarity } from '../systems/itemRarityLogic';
import {
  ALL_DUNGEON_KEY_IDS,
  ALL_DUNGEON_RELIC_IDS,
  BIOME_DUNGEON_DEFINITIONS,
  BIOME_DUNGEON_IDS,
  canMineDungeonTile,
  canUnlockBiomeDungeon,
  createDefaultDungeonProgress,
  generateBiomeDungeonRoomGraph,
  getBiomeDungeonByMiniBossId,
  getBiomeDungeonDefinition,
  getDungeonKeyTargetName,
  getDungeonRelicSourceName,
  isDungeonRelicItem,
  normalizeDungeonProgress,
} from './biomeDungeonLogic';
import {
  carveDungeonsIntoWorld,
  CURRENT_DUNGEON_VERSION,
  verifyBiomeDungeonConnectivity,
} from './DungeonGenerator';
import { applyFrostExpansion } from './FrostExpansionGenerator';
import { applyLightningExpansion } from './LightningExpansionGenerator';
import { generateSurfaceFlora } from './SurfaceFloraGenerator';
import { generateWorld, WORLD_GEN_VERSION } from './WorldGenerator';

describe('v4.4.0 Procedural Biome Dungeons (DungeonGenerator v5 & WorldGenerator v10)', () => {
  it('generates 6-9 branching rooms with unique layouts across seeds and biomes', () => {
    const signatures = new Set<string>();
    for (const def of BIOME_DUNGEON_DEFINITIONS) {
      const g1 = generateBiomeDungeonRoomGraph(def, 400, 140, 1001);
      const g2 = generateBiomeDungeonRoomGraph(def, 400, 140, 2002);
      assert.ok(
        g1.rooms.length >= 6 && g1.rooms.length <= 9,
        `${def.id} room count out of range: ${g1.rooms.length}`
      );
      assert.ok(
        g2.rooms.length >= 6 && g2.rooms.length <= 9,
        `${def.id} seed 2 room count out of range: ${g2.rooms.length}`
      );
      assert.notEqual(
        g1.layoutSignature,
        g2.layoutSignature,
        `${def.id} should vary layout across seeds`
      );
      assert.ok(
        g1.rooms.some((r) => r.role === 'entrance'),
        `${def.id} missing entrance room`
      );
      assert.ok(
        g1.rooms.some((r) => r.role === 'trap'),
        `${def.id} missing trap room`
      );
      assert.ok(
        g1.rooms.some((r) => r.role === 'treasure'),
        `${def.id} missing hidden treasure branch`
      );
      assert.ok(
        g1.rooms.some((r) => r.role === 'miniboss_arena'),
        `${def.id} missing mini-boss arena`
      );
      signatures.add(g1.layoutSignature);
    }
    assert.equal(signatures.size, 6, 'all 6 biome dungeons must have distinct layouts');
  });

  it('carves all 6 Biome Dungeons in WorldGenerator v10 + DungeonGenerator v5 with 0 legacy boxes and 100% BFS connectivity', () => {
    assert.equal(WORLD_GEN_VERSION, 10);
    assert.equal(CURRENT_DUNGEON_VERSION, 5);

    const { world, result } = generateWorld(44001, 'small', 10);
    generateSurfaceFlora(world, result);
    const frost = applyFrostExpansion(world, result, { dungeonStructures: [] });
    applyLightningExpansion(world, result, {
      dungeonStructures: [],
      frostBounds: { minX: frost.bounds.minX, maxX: frost.bounds.maxX },
    });

    const dungeonGen = carveDungeonsIntoWorld(
      world,
      44001,
      result.spawnTile,
      result.teleportTargets,
      5,
      result.worldPlayableBounds,
      { minX: frost.bounds.minX, maxX: frost.bounds.maxX }
    );

    assert.equal(dungeonGen.dungeonVersion, 5);
    assert.equal(dungeonGen.structures.length, 0, 'v5 should produce 0 legacy rectangular boxes');
    assert.ok(dungeonGen.biomeDungeons && dungeonGen.biomeDungeons.length === 6);

    for (const dungeon of dungeonGen.biomeDungeons) {
      assert.ok(
        dungeon.rooms.length >= 6 && dungeon.rooms.length <= 9,
        `${dungeon.id} room count ${dungeon.rooms.length} not in 6..9`
      );
      assert.ok(dungeon.sealGateTiles.length >= 2, `${dungeon.id} missing seal gate tiles`);
      const check = verifyBiomeDungeonConnectivity(world, dungeon);
      assert.equal(
        check.connected,
        true,
        `${dungeon.id} failed BFS connectivity: ${check.unreachableTargets.join(', ')}`
      );
    }
  });

  it('enforces all 6 unlock requirements cleanly via canUnlockBiomeDungeon', () => {
    // 1. Kadim Kök Mahzeni: 45+ Kazma Gücü
    const rootFail = canUnlockBiomeDungeon('dungeon_forest_vault', {
      pickaxePower: 44,
      defeatedBossIds: [],
      outerRealmsUnlocked: false,
      hasItem: () => false,
    });
    assert.equal(rootFail.allowed, false);
    const rootOk = canUnlockBiomeDungeon('dungeon_forest_vault', {
      pickaxePower: 45,
      defeatedBossIds: [],
      outerRealmsUnlocked: false,
      hasItem: () => false,
    });
    assert.equal(rootOk.allowed, true);
    assert.equal(rootOk.consumedKeyItemId, null);

    // 2. Donmuş Hisar: ancient_root_guardian + key_frost_dungeon
    assert.equal(
      canUnlockBiomeDungeon('dungeon_frost_citadel', {
        pickaxePower: 100,
        defeatedBossIds: [],
        outerRealmsUnlocked: false,
        hasItem: (id) => id === 'key_frost_dungeon',
      }).allowed,
      false
    );
    assert.equal(
      canUnlockBiomeDungeon('dungeon_frost_citadel', {
        pickaxePower: 100,
        defeatedBossIds: ['ancient_root_guardian'],
        outerRealmsUnlocked: false,
        hasItem: () => false,
      }).allowed,
      false
    );
    const frostOk = canUnlockBiomeDungeon('dungeon_frost_citadel', {
      pickaxePower: 100,
      defeatedBossIds: ['ancient_root_guardian'],
      outerRealmsUnlocked: false,
      hasItem: (id) => id === 'key_frost_dungeon',
    });
    assert.equal(frostOk.allowed, true);
    assert.equal(frostOk.consumedKeyItemId, 'key_frost_dungeon');

    // 3. Batık Tapınak: water_guardian + key_tide_dungeon
    const tideOk = canUnlockBiomeDungeon('dungeon_sunken_temple', {
      pickaxePower: 100,
      defeatedBossIds: ['water_guardian'],
      outerRealmsUnlocked: false,
      hasItem: (id) => id === 'key_tide_dungeon',
    });
    assert.equal(tideOk.allowed, true);
    assert.equal(tideOk.consumedKeyItemId, 'key_tide_dungeon');

    // 4. Kül Dökümhanesi: fire_guardian + key_ash_dungeon
    const ashOk = canUnlockBiomeDungeon('dungeon_ash_foundry', {
      pickaxePower: 100,
      defeatedBossIds: ['fire_guardian'],
      outerRealmsUnlocked: false,
      hasItem: (id) => id === 'key_ash_dungeon',
    });
    assert.equal(ashOk.allowed, true);
    assert.equal(ashOk.consumedKeyItemId, 'key_ash_dungeon');

    // 5. Astral Kule: outerRealmsUnlocked + key_void_vault
    assert.equal(
      canUnlockBiomeDungeon('dungeon_astral_spire', {
        pickaxePower: 100,
        defeatedBossIds: ['earth_guardian'],
        outerRealmsUnlocked: false,
        hasItem: (id) => id === 'key_void_vault',
      }).allowed,
      false
    );
    const voidOk = canUnlockBiomeDungeon('dungeon_astral_spire', {
      pickaxePower: 100,
      defeatedBossIds: ['earth_guardian'],
      outerRealmsUnlocked: true,
      hasItem: (id) => id === 'key_void_vault',
    });
    assert.equal(voidOk.allowed, true);
    assert.equal(voidOk.consumedKeyItemId, 'key_void_vault');

    // 6. Kızıl Firavun Mezarı: outerRealmsUnlocked + key_solar_tomb
    const solarOk = canUnlockBiomeDungeon('dungeon_solar_tomb', {
      pickaxePower: 100,
      defeatedBossIds: ['earth_guardian'],
      outerRealmsUnlocked: true,
      hasItem: (id) => id === 'key_solar_tomb',
    });
    assert.equal(solarOk.allowed, true);
    assert.equal(solarOk.consumedKeyItemId, 'key_solar_tomb');
  });

  it('protects dungeon walls from mining until the seal gate is unlocked', () => {
    const { world, result } = generateWorld(44002, 'small', 10);
    const dungeonGen = carveDungeonsIntoWorld(
      world,
      44002,
      result.spawnTile,
      result.teleportTargets,
      5,
      result.worldPlayableBounds
    );
    const meta = dungeonGen.biomeDungeons?.find((d) => d.id === 'dungeon_frost_citadel');
    assert.ok(meta, 'Expected dungeon_frost_citadel');

    const insideX = meta.bounds.x + Math.floor(meta.bounds.width / 2);
    const insideY = meta.bounds.y + Math.floor(meta.bounds.height / 2);

    assert.equal(canMineDungeonTile(insideX, insideY, [meta], new Set()).allowed, false);
    assert.equal(
      canMineDungeonTile(meta.bounds.x - 5, insideY, [meta], new Set()).allowed,
      true
    );
    assert.equal(
      canMineDungeonTile(insideX, insideY, [meta], new Set(['dungeon_frost_citadel'])).allowed,
      true
    );
  });

  it('validates all 12 dungeon relics (non-craftable, dynamic quality eligible, 5-tier rarity) and 6 mini-bosses', () => {
    assert.equal(BIOME_DUNGEON_IDS.length, 6);
    assert.equal(ALL_DUNGEON_KEY_IDS.length, 5);
    assert.equal(ALL_DUNGEON_RELIC_IDS.length, 12);

    const craftedOutputs = new Set(getAllRecipes().map((r) => r.outputItemId));
    for (const relicId of ALL_DUNGEON_RELIC_IDS) {
      const def = getItemById(relicId);
      assert.ok(def, `Missing item def for relic ${relicId}`);
      assert.equal(isDungeonRelicItem(relicId), true);
      assert.ok(getDungeonRelicSourceName(relicId), `Missing relic source name for ${relicId}`);
      assert.equal(
        craftedOutputs.has(relicId),
        false,
        `Dungeon relic ${relicId} must NOT have a crafting recipe`
      );
      assert.equal(
        isEquipmentQualityEligible(def),
        true,
        `Dungeon relic ${relicId} must be dynamic quality eligible`
      );
      const canonicalRarity = resolveCanonicalItemRarity(def);
      assert.notEqual(canonicalRarity, 'mythic', `Relic ${relicId} must not be mythic`);
      assert.equal(def.baseRarity, canonicalRarity);
    }

    for (const keyId of ALL_DUNGEON_KEY_IDS) {
      const keyDef = getItemById(keyId);
      assert.ok(keyDef, `Missing item def for key ${keyId}`);
      assert.ok(getDungeonKeyTargetName(keyId), `Missing key target name for ${keyId}`);
    }

    for (const def of BIOME_DUNGEON_DEFINITIONS) {
      const mb = getEnemyById(def.miniBossEnemyId);
      assert.ok(mb, `Missing Mini-Boss enemy ${def.miniBossEnemyId}`);
      assert.equal(mb.rank, 'mini_boss');
      assert.equal(mb.spawnWeight, 0);
      assert.equal(getBiomeDungeonByMiniBossId(mb.id)?.id, def.id);
      assert.equal(getBiomeDungeonDefinition(def.id).id, def.id);
    }
  });

  it('normalizes and deduplicates BiomeDungeonProgressSaveData cleanly', () => {
    const def = createDefaultDungeonProgress();
    assert.deepEqual(def, {
      unlockedDungeonIds: [],
      clearedMiniBossIds: [],
      discoveredDungeonIds: [],
      openedChestKeys: [],
    });

    const normalized = normalizeDungeonProgress({
      unlockedDungeonIds: [
        'dungeon_forest_vault',
        'dungeon_forest_vault',
        'invalid_id' as never,
      ],
      clearedMiniBossIds: ['miniboss_root_golem', 'miniboss_root_golem', ''],
      discoveredDungeonIds: ['dungeon_frost_citadel', 'dungeon_forest_vault'],
      openedChestKeys: ['k1', 'k1', 'k2'],
    });
    assert.deepEqual(normalized.unlockedDungeonIds, ['dungeon_forest_vault']);
    assert.deepEqual(normalized.clearedMiniBossIds, ['miniboss_root_golem']);
    assert.deepEqual(normalized.discoveredDungeonIds, [
      'dungeon_frost_citadel',
      'dungeon_forest_vault',
    ]);
    assert.deepEqual(normalized.openedChestKeys, ['k1', 'k2']);
  });
});
