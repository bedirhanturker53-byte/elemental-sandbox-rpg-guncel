import { BLOCK_ID } from '../data/BlockRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import { getAllEnemies, getEnemyById } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  BiomeDungeonId,
  BossData,
  CharacterBaseStats,
  EnemyData,
  EquipmentState,
  InventorySlot,
} from '../data/types';
import { ALL_DUNGEON_KEY_IDS, BIOME_DUNGEON_DEFINITIONS } from '../world/biomeDungeonLogic';
import {
  carveDungeonsIntoWorld,
  CURRENT_DUNGEON_VERSION,
  verifyBiomeDungeonConnectivity,
} from '../world/DungeonGenerator';
import { applyFrostExpansion } from '../world/FrostExpansionGenerator';
import { applyLightningExpansion } from '../world/LightningExpansionGenerator';
import { generateWorld, WORLD_GEN_VERSION } from '../world/WorldGenerator';
import { computeDerivedCharacterStats } from './characterStatsLogic';
import { calculateDamage } from './damageCalculator';
import { scaleDropChance } from './difficultyLogic';
import type { PlaytestTelemetrySnapshot } from './playtestPresetsLogic';
import { formatSignatureDropPercent, SIGNATURE_DROP_TABLE } from './signatureDropLogic';

export type BalanceStatusId = 'balanced' | 'too_fast' | 'too_harsh';

export interface BalanceAuditRow {
  readonly id: string;
  readonly name: string;
  readonly kind: 'boss' | 'miniboss';
  readonly tierLabel: string;
  readonly maxHp: number;
  readonly defense: number;
  readonly attackDamage: number;
  readonly recommendedTierLabel: string;
  readonly estimatedPlayerDps: number;
  readonly estimatedTtkSec: number;
  readonly playerMaxHp: number;
  readonly estimatedHitsToDie: number;
  readonly status: BalanceStatusId;
  readonly statusBadge: string;
}

export interface SignatureDropAuditItem {
  readonly enemyId: string;
  readonly itemId: string;
  readonly normalPct: string;
  readonly expertPct: string;
}

export interface SignatureDropAuditSummary {
  readonly totalSignatureDrops: number;
  readonly normalMinPct: string;
  readonly normalMaxPct: string;
  readonly expertMinPct: string;
  readonly expertMaxPct: string;
  readonly totalDungeonKeys: number;
  readonly entries: readonly SignatureDropAuditItem[];
}

export interface OuterVsInnerAuditSummary {
  readonly innerAvgHp: number;
  readonly outerAvgHp: number;
  readonly hpRatio: number;
  readonly innerAvgAtk: number;
  readonly outerAvgAtk: number;
  readonly atkRatio: number;
  readonly tier1AbyssAvgHp: number;
  readonly tier2AbyssAvgHp: number;
  readonly abyssRatio: number;
}

export interface BalanceAuditReport {
  readonly bosses: readonly BalanceAuditRow[];
  readonly miniBosses: readonly BalanceAuditRow[];
  readonly outerVsInner: OuterVsInnerAuditSummary;
  readonly dropSummary: SignatureDropAuditSummary;
  readonly summaryCounts: {
    readonly balanced: number;
    readonly tooFast: number;
    readonly tooHarsh: number;
  };
}

export interface SeedDungeonCheckResult {
  readonly dungeonId: BiomeDungeonId;
  readonly name: string;
  readonly roomCount: number;
  readonly reachable: boolean;
}

export interface SeedScanResult {
  readonly seed: number;
  readonly worldGenVersion: number;
  readonly passed: boolean;
  readonly elapsedMs: number;
  readonly dungeonCount: number;
  readonly reachableDungeons: number;
  readonly dungeons: readonly SeedDungeonCheckResult[];
  readonly leftVoidRiftTiles: number;
  readonly rightCrimsonRuinsTiles: number;
  readonly shadowOreTiles: number;
  readonly abyssCoreOreTiles: number;
  readonly issues: readonly string[];
}

export interface MultiSeedScanReport {
  readonly seeds: readonly SeedScanResult[];
  readonly allPassed: boolean;
  readonly totalElapsedMs: number;
}

interface TierLoadoutSpec {
  readonly label: string;
  readonly baseStats: CharacterBaseStats;
  readonly headId: string;
  readonly chestId: string;
  readonly legsId: string;
  readonly weaponId: string;
  readonly attacksPerSec: number;
}

const TIER_LOADOUTS: Readonly<Record<'early' | 'element' | 'final' | 'outer' | 'abyss', TierLoadoutSpec>> =
  Object.freeze({
    early: {
      label: 'Erken Demir',
      baseStats: { strength: 13, agility: 12, intelligence: 11, vitality: 13, endurance: 12 },
      headId: 'iron_helmet',
      chestId: 'iron_chestplate',
      legsId: 'iron_greaves',
      weaponId: 'iron_sword',
      attacksPerSec: 2.1,
    },
    element: {
      label: 'Element Muhafızı',
      baseStats: { strength: 20, agility: 18, intelligence: 18, vitality: 21, endurance: 19 },
      headId: 'fire_guardian_helm',
      chestId: 'fire_guardian_chestplate',
      legsId: 'fire_guardian_greaves',
      weaponId: 'fire_iron_sword',
      attacksPerSec: 2.2,
    },
    final: {
      label: 'Kadim Denge',
      baseStats: { strength: 25, agility: 22, intelligence: 23, vitality: 27, endurance: 24 },
      headId: 'void_helmet',
      chestId: 'void_chestplate',
      legsId: 'void_leggings',
      weaponId: 'blade_of_balance',
      attacksPerSec: 2.35,
    },
    outer: {
      label: 'Dış Diyar (Hiçlik/Solarium)',
      baseStats: { strength: 30, agility: 26, intelligence: 28, vitality: 33, endurance: 29 },
      headId: 'solarium_helmet',
      chestId: 'solarium_chestplate',
      legsId: 'solarium_leggings',
      weaponId: 'sword_solarium_blade',
      attacksPerSec: 2.35,
    },
    abyss: {
      label: 'Kara Uçurum Zirve',
      baseStats: { strength: 36, agility: 32, intelligence: 34, vitality: 40, endurance: 36 },
      headId: 'abyss_helmet',
      chestId: 'abyss_chestplate',
      legsId: 'abyss_leggings',
      weaponId: 'greatsword_abyss_rend',
      attacksPerSec: 2.25,
    },
  });

function makeSlot(itemId: string): InventorySlot | null {
  const def = getItemById(itemId);
  if (!def) {
    return null;
  }
  return {
    itemId,
    count: 1,
    rarity: def.baseRarity ?? 'common',
    upgradeLevel: 0,
  };
}

function buildEquipmentForTier(spec: TierLoadoutSpec): EquipmentState {
  return {
    helmet: makeSlot(spec.headId),
    chest: makeSlot(spec.chestId),
    legs: makeSlot(spec.legsId),
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
    pet: null,
    mount: null,
  };
}

function resolveTierForBoss(boss: BossData): TierLoadoutSpec {
  if (boss.id === 'abyss_sovereign') {
    return TIER_LOADOUTS.abyss;
  }
  if (boss.id === 'void_eye_devourer' || boss.id === 'crimson_pharaoh') {
    return TIER_LOADOUTS.outer;
  }
  if (boss.tier === 'final' || boss.tier === 'echo') {
    return TIER_LOADOUTS.final;
  }
  if (boss.tier === 'starter') {
    return TIER_LOADOUTS.early;
  }
  return TIER_LOADOUTS.element;
}

function resolveTierForMiniBoss(enemy: EnemyData): TierLoadoutSpec {
  if (enemy.id === 'miniboss_root_golem') {
    return TIER_LOADOUTS.early;
  }
  if (enemy.id === 'miniboss_void_warden' || enemy.id === 'miniboss_solar_commander') {
    return TIER_LOADOUTS.outer;
  }
  return TIER_LOADOUTS.element;
}

function classifyBalanceStatus(
  kind: 'boss' | 'miniboss',
  ttkSec: number,
  hitsToDie: number
): { readonly status: BalanceStatusId; readonly badge: string } {
  if (hitsToDie < 2.2) {
    return { status: 'too_harsh', badge: '🔴 Çok Sert / Tek Atma Riski' };
  }
  const minTtk = kind === 'boss' ? 12 : 6;
  const maxTtk = kind === 'boss' ? 220 : 95;
  if (ttkSec < minTtk) {
    return { status: 'too_fast', badge: '⚠ Hızlı Eriyor' };
  }
  if (ttkSec > maxTtk) {
    return { status: 'too_harsh', badge: '🔴 Çok Uzun / Sert' };
  }
  return { status: 'balanced', badge: '✅ Dengeli' };
}

function evaluateCombatRow(params: {
  readonly id: string;
  readonly name: string;
  readonly kind: 'boss' | 'miniboss';
  readonly tierLabel: string;
  readonly maxHp: number;
  readonly defense: number;
  readonly attackDamage: number;
  readonly loadout: TierLoadoutSpec;
}): BalanceAuditRow {
  const equipment = buildEquipmentForTier(params.loadout);
  const derived = computeDerivedCharacterStats(params.loadout.baseStats, equipment, null);
  const weapon = getItemById(params.loadout.weaponId);
  const weaponBaseDmg = weapon?.baseDamage ?? 24;
  const rawAttack = weaponBaseDmg + derived.physicalDamageBonus;

  const hitCalc = calculateDamage({
    baseDamage: rawAttack,
    damageType: 'physical',
    critChance: 0,
    targetDefense: params.defense,
    randomFn: () => 0.99,
  });
  const critMultiplier = 1 + Math.max(0, Math.min(0.65, derived.critChance)) * 0.55;
  const estimatedPlayerDps = Math.max(
    1,
    Math.round(hitCalc.finalDamage * params.loadout.attacksPerSec * critMultiplier * 10) / 10
  );
  const estimatedTtkSec = Math.round((Math.max(1, params.maxHp) / estimatedPlayerDps) * 10) / 10;

  const incomingCalc = calculateDamage({
    baseDamage: Math.max(1, params.attackDamage),
    damageType: 'physical',
    critChance: 0,
    targetDefense: derived.defense,
    randomFn: () => 0.99,
  });
  const effectiveBossHit = Math.max(1, incomingCalc.finalDamage);
  const estimatedHitsToDie =
    Math.round((Math.max(1, derived.maxHealth) / effectiveBossHit) * 10) / 10;

  const verdict = classifyBalanceStatus(params.kind, estimatedTtkSec, estimatedHitsToDie);

  return {
    id: params.id,
    name: params.name,
    kind: params.kind,
    tierLabel: params.tierLabel,
    maxHp: params.maxHp,
    defense: params.defense,
    attackDamage: params.attackDamage,
    recommendedTierLabel: params.loadout.label,
    estimatedPlayerDps,
    estimatedTtkSec,
    playerMaxHp: derived.maxHealth,
    estimatedHitsToDie,
    status: verdict.status,
    statusBadge: verdict.badge,
  };
}

function safeAverage(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
  }
  return Math.round((sum / values.length) * 10) / 10;
}

/**
 * Pure 1-second Automated Balance Audit across all 15 Bosses, 6 Biome Dungeon Mini-Bosses,
 * Outer Realms / Tier-2 Abyss scaling, and all 28 Signature Drops + 5 Dungeon Keys.
 */
export function runBalanceAudit(): BalanceAuditReport {
  const allBosses = getAllBosses();
  const bossRows: BalanceAuditRow[] = allBosses.map((boss) =>
    evaluateCombatRow({
      id: boss.id,
      name: boss.name,
      kind: 'boss',
      tierLabel: boss.tier,
      maxHp: boss.stats.maxHealth,
      defense: boss.stats.defense,
      attackDamage: Math.max(boss.stats.physicalDamage, boss.stats.elementalDamage),
      loadout: resolveTierForBoss(boss),
    })
  );

  const miniBossRows: BalanceAuditRow[] = [];
  for (const def of BIOME_DUNGEON_DEFINITIONS) {
    const enemy = getEnemyById(def.miniBossEnemyId);
    if (!enemy) {
      continue;
    }
    miniBossRows.push(
      evaluateCombatRow({
        id: enemy.id,
        name: enemy.name,
        kind: 'miniboss',
        tierLabel: def.outerRealm ? 'Dış Zindan' : 'İç Zindan',
        maxHp: enemy.maxHp,
        defense: enemy.defense,
        attackDamage: enemy.damage,
        loadout: resolveTierForMiniBoss(enemy),
      })
    );
  }

  const allEnemies = getAllEnemies();
  const outerIds = new Set<string>([
    'void_stalker',
    'astral_wisp',
    'rift_golem',
    'void_prism_sniper',
    'rift_flanker',
    'sun_sentinel',
    'dune_scorpion',
    'scarlet_wraith',
    'phalanx_shield_guard',
  ]);
  const tier1AbyssIds = new Set<string>(['abyss_crawler', 'ether_wisp']);
  const tier2AbyssIds = new Set<string>(['void_reaper', 'abyssal_colossus', 'abyss_ether_bomber']);

  const innerNormals = allEnemies.filter(
    (e) =>
      e.rank !== 'mini_boss' &&
      !outerIds.has(e.id) &&
      !tier1AbyssIds.has(e.id) &&
      !tier2AbyssIds.has(e.id) &&
      e.spawnWeight > 0
  );
  const outerNormals = allEnemies.filter((e) => outerIds.has(e.id));
  const tier1Abyss = allEnemies.filter((e) => tier1AbyssIds.has(e.id));
  const tier2Abyss = allEnemies.filter((e) => tier2AbyssIds.has(e.id));

  const innerAvgHp = safeAverage(innerNormals.map((e) => e.maxHp));
  const outerAvgHp = safeAverage(outerNormals.map((e) => e.maxHp));
  const innerAvgAtk = safeAverage(innerNormals.map((e) => e.damage));
  const outerAvgAtk = safeAverage(outerNormals.map((e) => e.damage));
  const tier1AbyssAvgHp = safeAverage(tier1Abyss.map((e) => e.maxHp));
  const tier2AbyssAvgHp = safeAverage(tier2Abyss.map((e) => e.maxHp));

  const dropEntries: SignatureDropAuditItem[] = SIGNATURE_DROP_TABLE.map((entry) => ({
    enemyId: entry.enemyId,
    itemId: entry.itemId,
    normalPct: formatSignatureDropPercent(scaleDropChance(entry.baseChance, 'normal')),
    expertPct: formatSignatureDropPercent(scaleDropChance(entry.baseChance, 'expert')),
  }));
  const normalChances = SIGNATURE_DROP_TABLE.map((e) => scaleDropChance(e.baseChance, 'normal'));
  const expertChances = SIGNATURE_DROP_TABLE.map((e) => scaleDropChance(e.baseChance, 'expert'));

  let balanced = 0;
  let tooFast = 0;
  let tooHarsh = 0;
  for (const row of [...bossRows, ...miniBossRows]) {
    if (row.status === 'balanced') balanced += 1;
    else if (row.status === 'too_fast') tooFast += 1;
    else tooHarsh += 1;
  }

  return {
    bosses: bossRows,
    miniBosses: miniBossRows,
    outerVsInner: {
      innerAvgHp,
      outerAvgHp,
      hpRatio: innerAvgHp > 0 ? Math.round((outerAvgHp / innerAvgHp) * 100) / 100 : 0,
      innerAvgAtk,
      outerAvgAtk,
      atkRatio: innerAvgAtk > 0 ? Math.round((outerAvgAtk / innerAvgAtk) * 100) / 100 : 0,
      tier1AbyssAvgHp,
      tier2AbyssAvgHp,
      abyssRatio:
        tier1AbyssAvgHp > 0 ? Math.round((tier2AbyssAvgHp / tier1AbyssAvgHp) * 100) / 100 : 0,
    },
    dropSummary: {
      totalSignatureDrops: SIGNATURE_DROP_TABLE.length,
      normalMinPct: formatSignatureDropPercent(Math.min(...normalChances)),
      normalMaxPct: formatSignatureDropPercent(Math.max(...normalChances)),
      expertMinPct: formatSignatureDropPercent(Math.min(...expertChances)),
      expertMaxPct: formatSignatureDropPercent(Math.max(...expertChances)),
      totalDungeonKeys: ALL_DUNGEON_KEY_IDS.length,
      entries: dropEntries,
    },
    summaryCounts: {
      balanced,
      tooFast,
      tooHarsh,
    },
  };
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

/**
 * Generates a real WorldGenerator v10 + DungeonGenerator v5 'small' world for a single seed
 * and verifies all 6 Biome Dungeons (open entrance->altar BFS), Left Void Rift, Right Crimson Ruins,
 * and 2-Tier Deep Abyss ore generation (shadow_ore + abyss_core_ore).
 */
export function scanSingleSeedIntegrity(seed: number): SeedScanResult {
  const t0 = nowMs();
  const issues: string[] = [];

  const bundle = generateWorld(seed, 'small', WORLD_GEN_VERSION);
  const { world, result } = bundle;
  const bounds = result.worldPlayableBounds ?? {
    innerMinX: Math.floor(world.width * 0.25),
    innerMaxX: Math.floor(world.width * 0.75),
  };

  const worldGenVersion = result.metadata.worldGenVersion ?? WORLD_GEN_VERSION;
  if (worldGenVersion !== WORLD_GEN_VERSION) {
    issues.push(`Beklenen WorldGen v${WORLD_GEN_VERSION}, bulunan v${worldGenVersion}`);
  }

  const frost = applyFrostExpansion(world, result, { dungeonStructures: [] });
  applyLightningExpansion(world, result, {
    dungeonStructures: [],
    frostBounds: { minX: frost.bounds.minX, maxX: frost.bounds.maxX },
  });

  const dungeonGen = carveDungeonsIntoWorld(
    world,
    seed,
    result.spawnTile,
    result.teleportTargets,
    CURRENT_DUNGEON_VERSION,
    bounds,
    { minX: frost.bounds.minX, maxX: frost.bounds.maxX }
  );
  const carvedDungeons = dungeonGen.biomeDungeons ?? [];

  const dungeons: SeedDungeonCheckResult[] = carvedDungeons.map((d) => {
    const check = verifyBiomeDungeonConnectivity(world, d);
    const criticalUnreachable = check.unreachableTargets.filter(
      (t) =>
        t.startsWith('altar:') ||
        t.startsWith('arena_chest:') ||
        t.startsWith('treasure_chest:')
    );
    const reachable = check.reachableTilesCount > 0 && criticalUnreachable.length === 0;
    if (!reachable) {
      issues.push(
        `${d.name} giriş→Mini-Boss sunağı BFS kopuk (${criticalUnreachable.join(', ') || 'giriş tıkalı'})`
      );
    }
    return {
      dungeonId: d.id,
      name: d.name,
      roomCount: d.rooms.length,
      reachable,
    };
  });

  if (dungeons.length !== 6) {
    issues.push(`6 yerine ${dungeons.length} Biyom Zindanı üretildi`);
  }

  // Scan Left Outer Realm (void_rift), Right Outer Realm (crimson_ruins), and 2-tier Deep Abyss ores
  let leftVoidRiftTiles = 0;
  let rightCrimsonRuinsTiles = 0;
  let shadowOreTiles = 0;
  let abyssCoreOreTiles = 0;

  const surfaceSampleY = Math.min(world.height - 2, Math.max(4, result.spawnTile.y + 4));
  for (let x = 0; x < bounds.innerMinX; x += 2) {
    if (world.getBiomeId(x, surfaceSampleY) === BIOME_NUMERIC_ID.VOID_RIFT) {
      leftVoidRiftTiles += 1;
    }
  }
  for (let x = bounds.innerMaxX; x < world.width; x += 2) {
    if (world.getBiomeId(x, surfaceSampleY) === BIOME_NUMERIC_ID.CRIMSON_RUINS) {
      rightCrimsonRuinsTiles += 1;
    }
  }

  const fg = world.fgBlocks;
  const abyssStartY = Math.floor(world.height * 0.72);
  const startIdx = abyssStartY * world.width;
  for (let idx = startIdx; idx < fg.length; idx += 1) {
    const blk = fg[idx];
    if (blk === BLOCK_ID.SHADOW_ORE) {
      shadowOreTiles += 1;
    } else if (blk === BLOCK_ID.ABYSS_CORE_ORE) {
      abyssCoreOreTiles += 1;
    }
  }

  if (leftVoidRiftTiles === 0) {
    issues.push('Sol Dış Diyar (Astral Hiçlik Yarığı) tespit edilemedi');
  }
  if (rightCrimsonRuinsTiles === 0) {
    issues.push('Sağ Dış Diyar (Kızıl Güneş Harabeleri) tespit edilemedi');
  }
  if (shadowOreTiles === 0) {
    issues.push('1. Kademe Kara Uçurum Gölge Cevheri bulunamadı');
  }
  if (abyssCoreOreTiles === 0) {
    issues.push('2. Kademe Kara Uçurum Çekirdeği Cevheri bulunamadı');
  }

  const reachableDungeons = dungeons.filter((d) => d.reachable).length;
  const elapsedMs = Math.round(nowMs() - t0);

  return {
    seed,
    worldGenVersion,
    passed: issues.length === 0,
    elapsedMs,
    dungeonCount: dungeons.length,
    reachableDungeons,
    dungeons,
    leftVoidRiftTiles,
    rightCrimsonRuinsTiles,
    shadowOreTiles,
    abyssCoreOreTiles,
    issues,
  };
}

export function runSeedIntegrityScan(
  seeds: readonly number[] = [101, 202, 303]
): MultiSeedScanReport {
  const t0 = nowMs();
  const results = seeds.map((s) => scanSingleSeedIntegrity(s));
  return {
    seeds: results,
    allPassed: results.every((r) => r.passed),
    totalElapsedMs: Math.round(nowMs() - t0),
  };
}

export interface PlaytestReportFormatInput {
  readonly version: string;
  readonly worldSeed: number;
  readonly telemetry: PlaytestTelemetrySnapshot | null;
  readonly balanceAudit: BalanceAuditReport | null;
  readonly seedScan: MultiSeedScanReport | null;
}

/**
 * Formats a concise Turkish plain-text report for clipboard export or fallback textarea.
 */
export function formatPlaytestReport(input: PlaytestReportFormatInput): string {
  const lines: string[] = [];
  lines.push(`=== Kadim Diyarlardan Kaçış — Playtest & Oto-Test Raporu (${input.version}) ===`);
  lines.push(`Aktif Dünya Tohumu: ${input.worldSeed}`);

  if (input.telemetry) {
    lines.push('');
    lines.push('[Canlı Oturum Telemetrisi]');
    lines.push(
      `FPS: ${input.telemetry.fps} | Bot: ${input.telemetry.autoBotEnabled ? 'AÇIK' : 'KAPALI'} (${input.telemetry.botStatusLabel}) | Hız: ${input.telemetry.timeScale}x`
    );
    lines.push(
      `Verilen Hasar: ${input.telemetry.damageDealt} | Alınan Hasar: ${input.telemetry.damageTaken} | Bot DPS: ${input.telemetry.botDps} | Süre: ${input.telemetry.combatDurationSec.toFixed(1)}s | Ölüm: ${input.telemetry.deathCount}`
    );
  }

  if (input.balanceAudit) {
    const ba = input.balanceAudit;
    lines.push('');
    lines.push(
      `[Otomatik Denge Karnesi] Dengeli: ${ba.summaryCounts.balanced} | Hızlı: ${ba.summaryCounts.tooFast} | Sert: ${ba.summaryCounts.tooHarsh}`
    );
    lines.push(
      `Dış/İç Oran: Can ${ba.outerVsInner.hpRatio}x (${ba.outerVsInner.innerAvgHp} -> ${ba.outerVsInner.outerAvgHp}) | Saldırı ${ba.outerVsInner.atkRatio}x | Uçurum K2/K1: ${ba.outerVsInner.abyssRatio}x`
    );
    lines.push(
      `Nadir Ganimet: ${ba.dropSummary.totalSignatureDrops} imza ganimet (Normal %${ba.dropSummary.normalMinPct}-%${ba.dropSummary.normalMaxPct}, Uzman %${ba.dropSummary.expertMinPct}-%${ba.dropSummary.expertMaxPct}) | ${ba.dropSummary.totalDungeonKeys} Zindan Anahtarı`
    );
    lines.push('--- 15 Boss ---');
    for (const row of ba.bosses) {
      lines.push(
        `• ${row.name}: HP ${row.maxHp} | DEF ${row.defense} | TTK ~${row.estimatedTtkSec}s | Dayanım ~${row.estimatedHitsToDie} vuruş | ${row.statusBadge}`
      );
    }
    lines.push('--- 6 Zindan Mini-Bossu ---');
    for (const row of ba.miniBosses) {
      lines.push(
        `• ${row.name}: HP ${row.maxHp} | DEF ${row.defense} | TTK ~${row.estimatedTtkSec}s | Dayanım ~${row.estimatedHitsToDie} vuruş | ${row.statusBadge}`
      );
    }
  }

  if (input.seedScan) {
    lines.push('');
    lines.push(
      `[Çoklu Seed Dünya/Zindan Taraması] Durum: ${input.seedScan.allPassed ? 'TÜMÜ GEÇTİ ✅' : 'SORUN VAR ⚠'} (${input.seedScan.totalElapsedMs} ms)`
    );
    for (const s of input.seedScan.seeds) {
      lines.push(
        `• Seed #${s.seed}: ${s.passed ? 'GEÇTİ ✅' : 'HATA 🔴'} | v${s.worldGenVersion} | Zindan BFS ${s.reachableDungeons}/${s.dungeonCount} | Sol Hiçlik ${s.leftVoidRiftTiles} | Sağ Kızıl ${s.rightCrimsonRuinsTiles} | Gölge ${s.shadowOreTiles} / Çekirdek ${s.abyssCoreOreTiles} (${s.elapsedMs}ms)`
      );
      if (s.issues.length > 0) {
        lines.push(`  Uyarılar: ${s.issues.join('; ')}`);
      }
    }
  }

  return lines.join('\n');
}
