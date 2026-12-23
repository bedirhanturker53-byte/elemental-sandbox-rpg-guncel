import assert from 'node:assert/strict';
import test from 'node:test';
import { getAllBosses } from '../data/BossRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import { ALL_DUNGEON_KEY_IDS, BIOME_DUNGEON_DEFINITIONS } from '../world/biomeDungeonLogic';
import { WORLD_GEN_VERSION } from '../world/WorldGenerator';
import {
  formatPlaytestReport,
  runBalanceAudit,
  runSeedIntegrityScan,
} from './playtestAuditLogic';
import {
  computePlaytestDps,
  createEmptyPlaytestTelemetry,
  PLAYTEST_AI_ARCHETYPE_BUTTONS,
  PLAYTEST_STAGE_PRESETS,
} from './playtestPresetsLogic';
import { SIGNATURE_DROP_TABLE } from './signatureDropLogic';

test('v4.6.1 Playtest Stage Presets reference only valid registered items and valid AI archetype enemies', () => {
  assert.equal(PLAYTEST_STAGE_PRESETS.length, 4);

  for (const preset of PLAYTEST_STAGE_PRESETS) {
    assert.ok(preset.level >= 1, `Preset ${preset.id} level must be >= 1`);
    assert.ok(getItemById(preset.equipment.head), `Missing head item ${preset.equipment.head}`);
    assert.ok(getItemById(preset.equipment.chest), `Missing chest item ${preset.equipment.chest}`);
    assert.ok(getItemById(preset.equipment.legs), `Missing legs item ${preset.equipment.legs}`);
    if (preset.equipment.accessory1) {
      assert.ok(
        getItemById(preset.equipment.accessory1),
        `Missing accessory1 ${preset.equipment.accessory1}`
      );
    }
    if (preset.equipment.accessory2) {
      assert.ok(
        getItemById(preset.equipment.accessory2),
        `Missing accessory2 ${preset.equipment.accessory2}`
      );
    }
    for (const entry of [...preset.hotbarItems, ...preset.supplyItems]) {
      assert.ok(
        getItemById(entry.itemId),
        `Preset ${preset.id} references unknown itemId ${entry.itemId}`
      );
      assert.ok(entry.count >= 1);
    }
  }

  assert.equal(PLAYTEST_AI_ARCHETYPE_BUTTONS.length, 5);
  for (const btn of PLAYTEST_AI_ARCHETYPE_BUTTONS) {
    const enemy = getEnemyById(btn.enemyId);
    assert.ok(enemy, `AI archetype button references unknown enemy ${btn.enemyId}`);
    assert.equal(enemy.behaviorArchetype, btn.archetype);
  }
});

test('v4.6.1 runBalanceAudit covers all 15 Bosses, 6 Mini-Bosses, 28 Signature Drops, and 5 Dungeon Keys with finite metrics', () => {
  const report = runBalanceAudit();

  assert.equal(report.bosses.length, getAllBosses().length);
  assert.equal(report.bosses.length, 15);
  assert.equal(report.miniBosses.length, BIOME_DUNGEON_DEFINITIONS.length);
  assert.equal(report.miniBosses.length, 6);
  assert.equal(report.dropSummary.totalSignatureDrops, SIGNATURE_DROP_TABLE.length);
  assert.equal(report.dropSummary.totalSignatureDrops, 28);
  assert.equal(report.dropSummary.totalDungeonKeys, ALL_DUNGEON_KEY_IDS.length);
  assert.equal(report.dropSummary.totalDungeonKeys, 5);

  for (const row of [...report.bosses, ...report.miniBosses]) {
    assert.ok(Number.isFinite(row.estimatedPlayerDps) && row.estimatedPlayerDps > 0);
    assert.ok(Number.isFinite(row.estimatedTtkSec) && row.estimatedTtkSec > 0);
    assert.ok(Number.isFinite(row.estimatedHitsToDie) && row.estimatedHitsToDie > 0);
    assert.ok(row.statusBadge.length > 0);
  }

  assert.ok(report.outerVsInner.hpRatio > 1.3, 'Outer Realms avg HP must exceed Inner Realms');
  assert.ok(report.outerVsInner.abyssRatio > 1.3, 'Tier-2 Abyss avg HP must exceed Tier-1 Abyss');
  assert.equal(
    report.summaryCounts.balanced + report.summaryCounts.tooFast + report.summaryCounts.tooHarsh,
    21
  );
});

test('v4.6.1 runSeedIntegrityScan verifies 6/6 reachable Biome Dungeons, Outer Realms, and 2-tier Abyss ores across seeds', () => {
  const scan = runSeedIntegrityScan([101, 202]);

  assert.equal(scan.seeds.length, 2);
  assert.equal(scan.allPassed, true);

  for (const result of scan.seeds) {
    assert.equal(result.worldGenVersion, WORLD_GEN_VERSION);
    assert.equal(result.passed, true, `Seed ${result.seed} failed: ${result.issues.join(', ')}`);
    assert.equal(result.dungeonCount, 6);
    assert.equal(result.reachableDungeons, 6);
    assert.ok(result.leftVoidRiftTiles > 0, `Seed ${result.seed} missing Left Void Rift`);
    assert.ok(result.rightCrimsonRuinsTiles > 0, `Seed ${result.seed} missing Right Crimson Ruins`);
    assert.ok(result.shadowOreTiles > 0, `Seed ${result.seed} missing Tier-1 Shadow Ore`);
    assert.ok(result.abyssCoreOreTiles > 0, `Seed ${result.seed} missing Tier-2 Abyss Core Ore`);
  }
});

test('v4.6.1 formatPlaytestReport and computePlaytestDps produce structured Turkish summary text', () => {
  assert.equal(computePlaytestDps(500, 5), 100);
  assert.equal(computePlaytestDps(80, 0.1), 80);

  const balanceAudit = runBalanceAudit();
  const seedScan = runSeedIntegrityScan([101]);
  const telemetry = {
    ...createEmptyPlaytestTelemetry(true),
    autoBotEnabled: true,
    botStatusLabel: 'Saldırı: Kara Uçurum Hükümdarı',
    damageDealt: 1240,
    damageTaken: 180,
    combatDurationSec: 8.0,
    botDps: 155,
  };

  const text = formatPlaytestReport({
    version: 'v4.6.1',
    worldSeed: 101,
    telemetry,
    balanceAudit,
    seedScan,
  });

  assert.ok(text.includes('v4.6.1'));
  assert.ok(text.includes('[Canlı Oturum Telemetrisi]'));
  assert.ok(text.includes('[Otomatik Denge Karnesi]'));
  assert.ok(text.includes('--- 15 Boss ---'));
  assert.ok(text.includes('--- 6 Zindan Mini-Bossu ---'));
  assert.ok(text.includes('[Çoklu Seed Dünya/Zindan Taraması]'));
  assert.ok(text.includes('Seed #101'));
});
