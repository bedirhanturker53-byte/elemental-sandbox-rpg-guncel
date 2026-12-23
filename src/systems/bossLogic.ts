import {
  ABYSS_SOVEREIGN_ID,
  CRIMSON_PHARAOH_ID,
  ECHO_AIR_GUARDIAN_ID,
  ECHO_BOSS_IDS,
  ECHO_EARTH_GUARDIAN_ID,
  ECHO_FIRE_GUARDIAN_ID,
  ECHO_WATER_GUARDIAN_ID,
  ELEMENTAL_GUARDIAN_IDS,
  FINAL_BOSS_ID,
  FROST_LORD_ID,
  OUTER_REALM_BOSS_IDS,
  STORM_TITAN_ID,
  VOID_EYE_DEVOURER_ID,
  getBossById,
} from '../data/BossRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  BiomeId,
  BossActiveElement,
  BossArenaEffectId,
  BossAttackPatternId,
  BossData,
  BossPhaseData,
  DifficultyId,
  ElementResistances,
  LootDropEntry,
  WorldLayer,
} from '../data/types';
import { applyDifficultyToRewards, scaleDropChance } from './difficultyLogic';

export {
  ABYSS_SOVEREIGN_ID,
  CRIMSON_PHARAOH_ID,
  ECHO_BOSS_IDS,
  ELEMENTAL_GUARDIAN_IDS,
  FINAL_BOSS_ID,
  FROST_LORD_ID,
  OUTER_REALM_BOSS_IDS,
  STORM_TITAN_ID,
  VOID_EYE_DEVOURER_ID,
};

export const BOSS_DESPAWN_DISTANCE_TILES = 45;
export const BOSS_STUN_DURATION_MULTIPLIER = 0.6;
export const ALL_ELEMENTAL_GUARDIANS_FLAG = 'all_elemental_guardians_defeated';
export const MAIN_STORY_COMPLETED_FLAG = 'main_story_completed';
export const ENDGAME_UNLOCKED_FLAG = 'endgame_unlocked';
export const ANCIENT_ECHOES_UNLOCKED_FLAG = 'ancient_echoes_unlocked';

export const ELEMENTAL_CORE_ITEM_IDS = Object.freeze([
  'fire_core',
  'water_core',
  'earth_core',
  'air_core',
] as const);

export const BOSS_ARENA_EFFECT_META: Readonly<
  Record<BossArenaEffectId, { readonly label: string; readonly accentHex: string }>
> = Object.freeze({
  lava_hazards: Object.freeze({ label: 'Lav Zemini', accentHex: '#f97316' }),
  water_currents: Object.freeze({ label: 'Su Akıntısı', accentHex: '#06b6d4' }),
  armor_shattered: Object.freeze({ label: 'Zırh Kırıldı', accentHex: '#f59e0b' }),
  shifting_winds: Object.freeze({ label: 'Fırtına Rüzgârı', accentHex: '#38bdf8' }),
  echo_inferno_floor: Object.freeze({ label: 'Kül Cehennemi', accentHex: '#f97316' }),
  echo_abyssal_surge: Object.freeze({ label: 'Derinlik Girdabı', accentHex: '#06b6d4' }),
  echo_quake_shatter: Object.freeze({ label: 'Tektonik Yarılma', accentHex: '#a3e635' }),
  echo_cyclone_gale: Object.freeze({ label: 'Kasırga Hortumu', accentHex: '#c084fc' }),
  blizzard_chill: Object.freeze({ label: '❄️ Sonsuz Tipi', accentHex: '#38bdf8' }),
  supercell_storm: Object.freeze({ label: '⚡ Süper Hücre', accentHex: '#facc15' }),
  astral_rift_enrage: Object.freeze({ label: '👁️ Astral Yarık Öfkesi', accentHex: '#c084fc' }),
  solar_wrath_halo: Object.freeze({ label: '☀️ Kızıl Güneş Halesi', accentHex: '#f59e0b' }),
  abyss_sovereign_domain: Object.freeze({ label: '🕳️ Kara Uçurum Alanı', accentHex: '#2dd4bf' }),
});

const BIOME_DISPLAY_NAMES: Readonly<Record<BiomeId, string>> = Object.freeze({
  starter_forest: 'Başlangıç Ormanı',
  fire_volcanic: 'Ateş Volkanik',
  water_coast: 'Su Kıyısı',
  earth_highlands: 'Toprak Dağlık',
  air_sky: 'Hava Gökyüzü',
  frost_glacier: 'Buzul Vadisi',
  storm_peaks: 'Fırtına Zirveleri',
  void_rift: 'Astral Hiçlik Yarığı',
  crimson_ruins: 'Kızıl Güneş Harabeleri',
});

const LAYER_DISPLAY_NAMES: Readonly<Record<WorldLayer, string>> = Object.freeze({
  sky: 'Gökyüzü',
  surface: 'Yüzey',
  underground: 'Yeraltı',
  deep_caverns: 'Derin Mağaralar',
  lava_world: 'Kara Uçurum / Lav',
});

export interface BossSummonCheckResult {
  readonly ok: boolean;
  readonly reason?:
    | 'boss_already_active'
    | 'wrong_biome'
    | 'not_repeatable'
    | 'missing_summon_item'
    | 'missing_prerequisites';
  readonly message?: string;
}

export interface BossDespawnCheckResult {
  readonly shouldDespawn: boolean;
  readonly reason: 'none' | 'player_dead' | 'out_of_range';
}

export interface RolledBossItemDrop {
  readonly itemId: string;
  readonly count: number;
  readonly rarity?: LootDropEntry['rarity'];
}

export interface RolledBossLoot {
  readonly xp: number;
  readonly copper: number;
  readonly ancientTokens: number;
  readonly items: readonly RolledBossItemDrop[];
}

function hasIdInCollection(
  collection: ReadonlySet<string> | readonly string[],
  id: string
): boolean {
  return 'has' in collection ? collection.has(id) : collection.includes(id);
}

/**
 * Counts how many of the 4 order-free Elemental Guardians have been defeated.
 */
export function getDefeatedElementalGuardianCount(
  defeatedBossIds: ReadonlySet<string> | readonly string[]
): number {
  let count = 0;
  for (const id of ELEMENTAL_GUARDIAN_IDS) {
    if (hasIdInCollection(defeatedBossIds, id)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Returns true once all 4 Elemental Guardians have been defeated in any order.
 */
export function hasAllElementalGuardiansDefeated(
  defeatedBossIds: ReadonlySet<string> | readonly string[]
): boolean {
  return getDefeatedElementalGuardianCount(defeatedBossIds) >= ELEMENTAL_GUARDIAN_IDS.length;
}

/**
 * Returns the localized names of any Elemental Guardians not yet defeated.
 */
export function getMissingElementalGuardianNames(
  defeatedBossIds: ReadonlySet<string> | readonly string[]
): readonly string[] {
  const missing: string[] = [];
  for (const id of ELEMENTAL_GUARDIAN_IDS) {
    if (!hasIdInCollection(defeatedBossIds, id)) {
      missing.push(getBossById(id)?.name ?? id);
    }
  }
  return missing;
}

/**
 * Counts how many of the 4 Ancient Echoes endgame bosses have been defeated.
 */
export function getDefeatedEchoCount(
  defeatedBossIds: ReadonlySet<string> | readonly string[]
): number {
  let count = 0;
  for (const id of ECHO_BOSS_IDS) {
    if (hasIdInCollection(defeatedBossIds, id)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Returns true if Ancient Echoes have been unlocked via Final Boss defeat or world flag.
 */
export function hasAncientEchoesUnlocked(
  worldFlags?: ReadonlySet<string> | readonly string[],
  defeatedBossIds?: ReadonlySet<string> | readonly string[]
): boolean {
  if (worldFlags) {
    if (
      hasIdInCollection(worldFlags, ANCIENT_ECHOES_UNLOCKED_FLAG) ||
      hasIdInCollection(worldFlags, 'final_boss_defeated')
    ) {
      return true;
    }
  }
  if (defeatedBossIds && hasIdInCollection(defeatedBossIds, FINAL_BOSS_ID)) {
    return true;
  }
  return false;
}

/**
 * Maps the player's current biome and depth layer to the corresponding Ancient Echo boss ID.
 * Returns null in starter_forest surface/underground so the player is guided to an elemental biome.
 */
export function resolveEchoBossForContext(
  biomeId: BiomeId,
  layer: WorldLayer = 'surface'
): string | null {
  if (layer === 'lava_world' || biomeId === 'fire_volcanic') {
    return ECHO_FIRE_GUARDIAN_ID;
  }
  if (biomeId === 'water_coast') {
    return ECHO_WATER_GUARDIAN_ID;
  }
  if (biomeId === 'earth_highlands' || layer === 'deep_caverns') {
    return ECHO_EARTH_GUARDIAN_ID;
  }
  if (biomeId === 'air_sky' || layer === 'sky') {
    return ECHO_AIR_GUARDIAN_ID;
  }
  return null;
}

/**
 * Returns the boss's effective defense in the active phase (e.g. Earth Guardian Phase 2 armor shatter: 36 -> 12).
 */
export function getEffectiveBossDefense(
  boss: BossData,
  activePhase: BossPhaseData
): number {
  if (typeof activePhase.defenseOverride === 'number' && Number.isFinite(activePhase.defenseOverride)) {
    return Math.max(0, activePhase.defenseOverride);
  }
  return boss.stats.defense;
}

/**
 * Returns the boss's active elemental resistances for the current phase (supports 5-stage dynamic swaps).
 */
export function getEffectiveBossResistances(
  boss: BossData,
  activePhase: BossPhaseData
): ElementResistances {
  return activePhase.resistancesOverride ?? boss.stats.resistances;
}

/**
 * Returns the boss's primary active element for the current phase ('earth' | 'fire' | 'water' | 'air' | 'balance').
 */
export function getEffectiveBossElement(
  boss: BossData,
  activePhase: BossPhaseData
): BossActiveElement {
  return activePhase.activeElement ?? boss.elements[0] ?? 'earth';
}

/**
 * Evaluates the active boss phase based on current HP and max HP.
 * Supports 2-phase (e.g. 55%) and 3-phase (e.g. 60% / 25%) bosses seamlessly.
 */
export function evaluateBossPhase(
  boss: BossData,
  currentHp: number,
  maxHp: number = boss.stats.maxHealth
): BossPhaseData {
  const safeMax = Math.max(1, maxHp);
  const ratio = Math.max(0, Math.min(1, currentHp / safeMax));

  const sorted = [...boss.phases].sort((a, b) => a.phaseNumber - b.phaseNumber);
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    const phase = sorted[i];
    if (phase.phaseNumber === 1) {
      return phase;
    }
    if (ratio <= phase.maxHpRatio) {
      return phase;
    }
  }
  return sorted[0];
}

/**
 * Extracts normalized phase threshold ratios (e.g. [0.6, 0.25] or [0.55]) for BossBar dividers.
 */
export function getBossPhaseThresholds(boss: BossData): readonly number[] {
  const thresholds: number[] = [];
  for (const phase of boss.phases) {
    if (phase.minHpRatio > 0 && phase.minHpRatio < 1) {
      thresholds.push(phase.minHpRatio);
    }
  }
  return thresholds.sort((a, b) => b - a);
}

/**
 * Validates whether a boss can currently be summoned given biome/layer, active-boss lock,
 * repeat rules, and optional summon item requirement.
 * Elemental Guardians have NO forced kill order.
 */
export function isOuterRealmBossId(bossId: string): boolean {
  return bossId === VOID_EYE_DEVOURER_ID || bossId === CRIMSON_PHARAOH_ID;
}

export function canSummonBoss(
  boss: BossData,
  params: {
    readonly isAnyBossActive: boolean;
    readonly currentBiome: BiomeId;
    readonly currentLayer?: WorldLayer;
    readonly defeatedBossIds: ReadonlySet<string> | readonly string[];
    readonly worldFlags?: ReadonlySet<string> | readonly string[];
    readonly hasSummonItem: boolean;
    readonly outerRealmsUnlocked?: boolean;
    readonly bypassBiomeCheck?: boolean;
    readonly bypassPrerequisiteCheck?: boolean;
  }
): BossSummonCheckResult {
  if (params.isAnyBossActive) {
    return {
      ok: false,
      reason: 'boss_already_active',
      message: 'Zaten aktif bir boss savaşı sürüyor!',
    };
  }

  const alreadyDefeated = hasIdInCollection(params.defeatedBossIds, boss.id);

  if (!boss.repeatable && alreadyDefeated) {
    return {
      ok: false,
      reason: 'not_repeatable',
      message: `${boss.name} tekrar çağrılamaz.`,
    };
  }

  const isOuterBoss = isOuterRealmBossId(boss.id);
  const requiresOuterUnlock = isOuterBoss || boss.id === ABYSS_SOVEREIGN_ID;
  if (
    requiresOuterUnlock &&
    !params.bypassPrerequisiteCheck &&
    params.outerRealmsUnlocked === false
  ) {
    return {
      ok: false,
      reason: 'missing_prerequisites',
      message:
        boss.id === ABYSS_SOVEREIGN_ID
          ? 'Kadim Sınır Kalkanları kırılmadan Kara Uçurum Hükümdarı çağrılamaz! Önce Toprak Muhafızını (5. Boss) yenerek Dış Diyarları aç.'
          : 'Kadim Sınır Kalkanları kırılmadan Dış Diyar bossları çağrılamaz! Önce Toprak Muhafızını (5. Boss) yenerek Dış Diyarları aç.',
    };
  }

  if (
    boss.tier === 'echo' &&
    !params.bypassPrerequisiteCheck &&
    !hasAncientEchoesUnlocked(params.worldFlags, params.defeatedBossIds)
  ) {
    return {
      ok: false,
      reason: 'missing_prerequisites',
      message: 'Kadim Yankılar yalnızca Final Boss yenildikten sonra uyanır!',
    };
  }

  if (
    boss.id === FINAL_BOSS_ID &&
    !params.bypassPrerequisiteCheck &&
    !hasAllElementalGuardiansDefeated(params.defeatedBossIds)
  ) {
    const missingNames = getMissingElementalGuardianNames(params.defeatedBossIds);
    return {
      ok: false,
      reason: 'missing_prerequisites',
      message: `${boss.name} için önce 4 Element Muhafızı yenilmeli! Eksik: ${missingNames.join(', ')}`,
    };
  }

  if (!params.hasSummonItem) {
    const summonItemName = getItemById(boss.summonItemId)?.name ?? 'Çağrı Mührü';
    return {
      ok: false,
      reason: 'missing_summon_item',
      message: `${summonItemName} gerekli!`,
    };
  }

  const isAbyssSovereign = boss.id === ABYSS_SOVEREIGN_ID;
  const biomeMatches =
    !isAbyssSovereign &&
    (boss.tier === 'final' || params.currentBiome === boss.biomeTag);
  const layerMatches =
    !isOuterBoss &&
    params.currentLayer !== undefined &&
    (boss.allowedLayers?.includes(params.currentLayer) ?? false);

  if (!params.bypassBiomeCheck && !biomeMatches && !layerMatches) {
    if (boss.id === ABYSS_SOVEREIGN_ID) {
      return {
        ok: false,
        reason: 'wrong_biome',
        message:
          'Kara Uçurum Hükümdarı yalnızca Kara Uçurum katmanında veya Kadim Sunak üzerinde çağrılabilir!',
      };
    }
    if (boss.id === FROST_LORD_ID) {
      return {
        ok: false,
        reason: 'wrong_biome',
        message: 'Ayaz Lordu yalnızca Buzul Vadisinde veya Kadim Sunak üzerinde çağrılabilir!',
      };
    }
    if (boss.id === STORM_TITAN_ID) {
      return {
        ok: false,
        reason: 'wrong_biome',
        message:
          'Fırtına Titanı yalnızca Fırtına Zirvelerinde, Gökyüzü katmanında veya Kadim Sunak üzerinde çağrılabilir!',
      };
    }
    if (boss.id === VOID_EYE_DEVOURER_ID) {
      return {
        ok: false,
        reason: 'wrong_biome',
        message:
          'Hiçlik Gözü yalnızca Astral Hiçlik Yarığında veya Kadim Sunak üzerinde çağrılabilir!',
      };
    }
    if (boss.id === CRIMSON_PHARAOH_ID) {
      return {
        ok: false,
        reason: 'wrong_biome',
        message:
          'Kızıl Firavun yalnızca Kızıl Güneş Harabelerinde veya Kadim Sunak üzerinde çağrılabilir!',
      };
    }
    const biomeLabel = BIOME_DISPLAY_NAMES[boss.biomeTag];
    const layerHints =
      boss.allowedLayers && boss.allowedLayers.length > 0
        ? ` veya ${boss.allowedLayers.map((l) => LAYER_DISPLAY_NAMES[l]).join(' / ')}`
        : '';
    return {
      ok: false,
      reason: 'wrong_biome',
      message: `${boss.name} yalnızca ${biomeLabel}${layerHints} bölgesinde çağrılabilir!`,
    };
  }

  return { ok: true };
}

/**
 * Checks whether an active boss should despawn because the player died or fled > 45 tiles away.
 */
export function shouldBossDespawn(
  bossTileX: number,
  bossTileY: number,
  playerTileX: number,
  playerTileY: number,
  playerAlive: boolean,
  maxDistanceTiles: number = BOSS_DESPAWN_DISTANCE_TILES
): BossDespawnCheckResult {
  if (!playerAlive) {
    return { shouldDespawn: true, reason: 'player_dead' };
  }

  const distTiles = Math.hypot(bossTileX - playerTileX, bossTileY - playerTileY);
  if (distTiles > maxDistanceTiles) {
    return { shouldDespawn: true, reason: 'out_of_range' };
  }

  return { shouldDespawn: false, reason: 'none' };
}

/**
 * Deterministic-friendly boss attack selector for the active phase.
 * Avoids repeating the same pattern twice in a row when multiple patterns are available,
 * and skips `forest_call` when the enemy pool is already full or on minion cooldown.
 */
export function selectNextBossAttack(
  phase: BossPhaseData,
  lastAttackId: BossAttackPatternId | null,
  options?: {
    readonly canSummonMinions?: boolean;
    readonly randomFn?: () => number;
  }
): BossAttackPatternId {
  const canSummon = options?.canSummonMinions ?? true;
  const rng = options?.randomFn ?? Math.random;

  let candidates = phase.attacks.filter((atk) =>
    atk === 'forest_call' || atk === 'void_wisp_summon' || atk === 'abyss_wisp_summon'
      ? canSummon
      : true
  );
  if (candidates.length === 0) {
    candidates = [...phase.attacks];
  }

  if (candidates.length > 1 && lastAttackId !== null) {
    const withoutLast = candidates.filter((atk) => atk !== lastAttackId);
    if (withoutLast.length > 0) {
      candidates = withoutLast;
    }
  }

  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(rng() * candidates.length))
  );
  return candidates[idx];
}

/**
 * Scales stun duration against bosses (40% reduction -> 0.6x) for boss balance.
 */
export function scaleBossStunDurationMs(durationMs: number): number {
  return Math.max(250, Math.round(durationMs * BOSS_STUN_DURATION_MULTIPLIER));
}

/**
 * Rolls boss rewards (XP, copper range, guaranteed Ancient Tokens, and loot table drops).
 */
export function rollBossLoot(
  boss: BossData,
  randomFn: () => number = Math.random,
  difficulty: DifficultyId = 'normal'
): RolledBossLoot {
  const [minCopper, maxCopper] = boss.copperDrop;
  const copperSpan = Math.max(0, maxCopper - minCopper);
  const rawCopper = minCopper + Math.floor(randomFn() * (copperSpan + 1));

  const scaled = applyDifficultyToRewards(
    {
      baseXp: boss.xpReward,
      baseCopper: rawCopper,
      baseAncientTokens: boss.ancientTokenDrop,
      isBoss: true,
    },
    difficulty
  );

  const items: RolledBossItemDrop[] = [];
  for (const entry of boss.lootTable) {
    const effectiveChance = entry.chance >= 1 ? 1 : scaleDropChance(entry.chance, difficulty);
    if (effectiveChance < 1 && randomFn() > effectiveChance) {
      continue;
    }
    const span = Math.max(0, entry.maxCount - entry.minCount);
    const count = entry.minCount + Math.floor(randomFn() * (span + 1));
    if (count > 0) {
      items.push({
        itemId: entry.itemId,
        count,
        rarity: entry.rarity,
      });
    }
  }

  // v3.8.0 Expert+ mode guaranteed boss relics & bonus rare crafting materials
  if (difficulty !== 'normal') {
    const expertAccessoryId = getExpertBossAccessoryId(boss.id);
    if (expertAccessoryId && !items.some((drop) => drop.itemId === expertAccessoryId)) {
      items.push({
        itemId: expertAccessoryId,
        count: 1,
        rarity:
          expertAccessoryId === 'acc_expert_balance_core' ||
          expertAccessoryId === 'acc_expert_void_iris' ||
          expertAccessoryId === 'acc_expert_solar_crown' ||
          expertAccessoryId === 'acc_expert_abyss_heart'
            ? 'legendary'
            : 'epic',
      });
    }
    const primaryElement = boss.elements[0];
    if (primaryElement) {
      const crystalId =
        primaryElement === 'fire'
          ? 'fire_crystal'
          : primaryElement === 'water'
            ? 'coral_crystal'
            : primaryElement === 'earth'
              ? 'earth_bar'
              : primaryElement === 'air'
                ? 'sky_crystal'
                : primaryElement === 'frost'
                  ? 'frost_crystal'
                  : 'lightning_crystal';
      items.push({
        itemId: crystalId,
        count: difficulty === 'master' ? 2 : 1,
        rarity: 'rare',
      });
    }
  }

  return {
    xp: scaled.xp,
    copper: scaled.copper,
    ancientTokens: scaled.ancientTokens,
    items,
  };
}

export function getExpertBossAccessoryId(bossId: string): string | null {
  if (bossId === 'ancient_root_guardian') {
    return 'acc_expert_root_heart';
  }
  if (bossId === 'air_guardian' || bossId === 'storm_titan') {
    return 'acc_expert_tempest_crest';
  }
  if (bossId === VOID_EYE_DEVOURER_ID) {
    return 'acc_expert_void_iris';
  }
  if (bossId === CRIMSON_PHARAOH_ID) {
    return 'acc_expert_solar_crown';
  }
  if (bossId === ABYSS_SOVEREIGN_ID) {
    return 'acc_expert_abyss_heart';
  }
  if (
    bossId === 'lord_of_ancient_balance' ||
    bossId.startsWith('echo_')
  ) {
    return 'acc_expert_balance_core';
  }
  return null;
}

// ============================================================================
// v3.7.2 / v3.7.3 Terraria-Level Boss AI, Anti-Runaway Intercept, Navigation & Armor
// ============================================================================

export const BOSS_STALL_PHASE_THRESHOLD_MS = 1100;
export const BOSS_KITE_PHASE_DISTANCE_PX = 260;
export const BOSS_PHASE_RELEASE_DISTANCE_PX = 130;
export const BOSS_ENRAGE_HP_RATIO = 0.55;
export const BOSS_ENRAGE_COOLDOWN_MULT = 0.72; // -28% cooldowns
export const BOSS_ENRAGE_SPEED_MULT = 1.25; // +25% movement speed

// v3.7.3 Anti-Runaway Catchup & Intercept Constants
export const PLAYER_BASE_RUN_SPEED_PX = 156;
export const BOSS_CATCHUP_DISTANCE_PX = 170;
export const BOSS_CATCHUP_MIN_MULT = 1.35;
export const BOSS_CATCHUP_MAX_MULT = 1.75;
export const BOSS_ONE_WAY_RUN_TRIGGER_MS = 1000;
export const BOSS_INTERCEPT_LEAD_MIN_PX = 110;
export const BOSS_INTERCEPT_LEAD_MAX_PX = 150;
export const BOSS_ARMOR_FLAT_SUBTRACT_RATIO = 0.65;

/**
 * Dynamic pursuit catchup multiplier once player retreats beyond 170 px.
 * Smoothly scales between 1.35x and 1.75x so holding one run direction cannot kite a boss.
 */
export function computeBossCatchupMultiplier(
  distancePx: number,
  isHighTierBoss: boolean = false
): number {
  if (distancePx <= BOSS_CATCHUP_DISTANCE_PX) {
    return 1.0;
  }
  const extraSpan = Math.min(1, (distancePx - BOSS_CATCHUP_DISTANCE_PX) / 260);
  const baseMin = isHighTierBoss ? 1.48 : BOSS_CATCHUP_MIN_MULT;
  return Number(
    Math.min(BOSS_CATCHUP_MAX_MULT, baseMin + extraSpan * (BOSS_CATCHUP_MAX_MULT - baseMin)).toFixed(3)
  );
}

export interface OneWayRunTrackerState {
  readonly runDir: -1 | 0 | 1;
  readonly runDurationMs: number;
  readonly shouldIntercept: boolean;
}

/**
 * Tracks whether the player has been running continuously in the same horizontal direction.
 * Triggers `shouldIntercept` once sustained >= 1000 ms.
 */
export function updateOneWayRunTracker(
  prevDir: -1 | 0 | 1,
  prevDurationMs: number,
  playerVx: number,
  dtMs: number
): OneWayRunTrackerState {
  const safeDt = Math.max(0, dtMs);
  if (Math.abs(playerVx) < 65) {
    const decayed = Math.max(0, prevDurationMs - safeDt * 1.8);
    return {
      runDir: decayed > 0 ? prevDir : 0,
      runDurationMs: decayed,
      shouldIntercept: false,
    };
  }
  const dir: -1 | 1 = playerVx > 0 ? 1 : -1;
  const nextDuration = dir === prevDir ? prevDurationMs + safeDt : safeDt;
  return {
    runDir: dir,
    runDurationMs: nextDuration,
    shouldIntercept: nextDuration >= BOSS_ONE_WAY_RUN_TRIGGER_MS,
  };
}

export interface BossInterceptDecision {
  readonly targetX: number;
  readonly targetY: number;
  readonly leadPx: number;
  readonly mode: 'teleport_intercept' | 'dash_intercept';
}

/**
 * Computes an intercept destination 110-150 px directly IN FRONT of the fleeing player's run direction.
 * Echo / Elemental / Final bosses can blink-intercept ahead; grounded starter bosses dash-intercept ahead.
 */
export function computeBossInterceptTarget(params: {
  readonly playerX: number;
  readonly playerY: number;
  readonly runDir: -1 | 1;
  readonly isHighTierTeleportBoss: boolean;
  readonly worldWidthPx?: number;
  readonly urgencyRatio?: number; // 0..1
}): BossInterceptDecision {
  const t = Math.max(0, Math.min(1, params.urgencyRatio ?? 0.5));
  const leadPx = Math.round(
    BOSS_INTERCEPT_LEAD_MIN_PX + t * (BOSS_INTERCEPT_LEAD_MAX_PX - BOSS_INTERCEPT_LEAD_MIN_PX)
  );
  const rawX = params.playerX + params.runDir * leadPx;
  const maxX = params.worldWidthPx ? Math.max(64, params.worldWidthPx - 48) : rawX;
  const targetX = params.worldWidthPx ? Math.max(48, Math.min(maxX, rawX)) : rawX;
  return {
    targetX,
    targetY: params.playerY,
    leadPx,
    mode: params.isHighTierTeleportBoss ? 'teleport_intercept' : 'dash_intercept',
  };
}

/**
 * Terraria-style flat armor subtraction for bosses so early weapons (e.g. Iron Crossbow)
 * deal only chip damage (1-6) against high-DEF Echo bosses while elemental/endgame weapons deal full threat.
 */
export function applyBossArmorMitigation(
  rawDamage: number,
  bossDefense: number,
  damageType: import('../data/types').DamageType
): number {
  const safeRaw = Math.max(0, Number.isFinite(rawDamage) ? rawDamage : 0);
  if (safeRaw <= 0) {
    return 0;
  }
  if (damageType !== 'physical') {
    return Math.max(1, Math.round(safeRaw));
  }
  const safeDef = Number.isFinite(bossDefense) ? Math.max(0, bossDefense) : 0;
  const reduction = Math.floor(safeDef * BOSS_ARMOR_FLAT_SUBTRACT_RATIO);
  return Math.max(1, Math.round(safeRaw - reduction));
}

export interface BossNavigationInput {
  readonly bossX: number;
  readonly bossY: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly hitWall: boolean;
  readonly grounded: boolean;
  readonly stunned: boolean;
  readonly isPendingAttack: boolean;
  readonly isAerial: boolean;
  readonly moveSpeedPx: number;
  readonly speedMultiplier: number;
  readonly stallTimeMs: number;
  readonly phaseThroughTerrain: boolean;
  readonly lastProgressDistPx: number;
  readonly dtMs: number;
  readonly isHighTierBoss?: boolean;
}

export interface BossNavigationDecision {
  readonly nextStallTimeMs: number;
  readonly nextPhaseThroughTerrain: boolean;
  readonly nextLastProgressDistPx: number;
  readonly shouldHighJump: boolean;
  readonly targetVx: number;
  readonly targetVy: number | null; // non-null when phasing through terrain
  readonly ignoreSolidCollision: boolean;
  readonly catchupMultiplier: number;
}

/**
 * Pure ground/terrain boss navigation solver:
 * - Applies dynamic catchup acceleration (1.35x-1.75x) when player retreats > 170px.
 * - Auto high-jumps when hitting 1-3 block terrain walls while grounded.
 * - Tracks horizontal/distance stall time toward the player.
 * - Activates `phaseThroughTerrain` ghost-burrow/glide ignoring solid tiles when stalled >= 1.1s
 *   OR when the player kites > 260px away; disengages cleanly once within ~130px of the player.
 */
export function resolveBossNavigation(input: BossNavigationInput): BossNavigationDecision {
  const dx = input.playerX - input.bossX;
  const dy = input.playerY - input.bossY;
  const dist = Math.hypot(dx, dy);
  const absDx = Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;
  const catchupMultiplier = computeBossCatchupMultiplier(dist, input.isHighTierBoss ?? false);
  const effectiveSpeed = input.moveSpeedPx * input.speedMultiplier * catchupMultiplier;

  if (input.isAerial) {
    return {
      nextStallTimeMs: 0,
      nextPhaseThroughTerrain: false,
      nextLastProgressDistPx: dist,
      shouldHighJump: false,
      targetVx: dir * effectiveSpeed,
      targetVy: null,
      ignoreSolidCollision: dist > BOSS_KITE_PHASE_DISTANCE_PX,
      catchupMultiplier,
    };
  }

  if (input.stunned) {
    return {
      nextStallTimeMs: Math.max(0, input.stallTimeMs - input.dtMs * 0.5),
      nextPhaseThroughTerrain: false,
      nextLastProgressDistPx: dist,
      shouldHighJump: false,
      targetVx: 0,
      targetVy: null,
      ignoreSolidCollision: false,
      catchupMultiplier: 1.0,
    };
  }

  // Track whether boss is meaningfully closing distance toward player
  const madeProgress = dist < input.lastProgressDistPx - 4;
  let nextStallTimeMs = madeProgress
    ? Math.max(0, input.stallTimeMs - input.dtMs * 1.4)
    : input.stallTimeMs + input.dtMs;
  if (input.hitWall && !madeProgress) {
    nextStallTimeMs += input.dtMs * 0.45;
  }
  const nextLastProgressDistPx = madeProgress ? dist : Math.min(dist, input.lastProgressDistPx + 1.5);

  let nextPhase = input.phaseThroughTerrain;
  if (!nextPhase) {
    if (
      dist > BOSS_KITE_PHASE_DISTANCE_PX ||
      (nextStallTimeMs >= BOSS_STALL_PHASE_THRESHOLD_MS && dist > 68)
    ) {
      nextPhase = true;
    }
  } else if (dist <= BOSS_PHASE_RELEASE_DISTANCE_PX) {
    nextPhase = false;
    nextStallTimeMs = 0;
  }

  if (nextPhase) {
    const phaseSpeed = Math.max(230, effectiveSpeed * 1.18);
    const inv = dist > 1 ? 1 / dist : 0;
    return {
      nextStallTimeMs,
      nextPhaseThroughTerrain: true,
      nextLastProgressDistPx: dist,
      shouldHighJump: false,
      targetVx: dx * inv * phaseSpeed,
      targetVy: (dy - 12) * inv * phaseSpeed,
      ignoreSolidCollision: true,
      catchupMultiplier,
    };
  }

  const shouldHighJump =
    !input.isPendingAttack &&
    input.grounded &&
    (input.hitWall || (dy < -36 && absDx < 150) || (nextStallTimeMs > 420 && absDx > 42));

  return {
    nextStallTimeMs,
    nextPhaseThroughTerrain: false,
    nextLastProgressDistPx,
    shouldHighJump,
    targetVx: input.isPendingAttack ? 0 : absDx > 20 ? dir * effectiveSpeed : 0,
    targetVy: null,
    ignoreSolidCollision: false,
    catchupMultiplier,
  };
}

/**
 * Computes a predictive lead-aim angle (in radians) toward a moving player,
 * tuned for fast boss projectiles (340-500 px/s) to cut off kiting.
 */
export function computePredictiveAimAngle(params: {
  readonly originX: number;
  readonly originY: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetVx?: number;
  readonly targetVy?: number;
  readonly projectileSpeedPx: number;
  readonly leadFactor?: number;
}): number {
  const speed = Math.max(120, params.projectileSpeedPx);
  const lead = params.leadFactor ?? 0.85;
  const dx0 = params.targetX - params.originX;
  const dy0 = params.targetY - params.originY;
  const dist0 = Math.hypot(dx0, dy0);
  const travelSec = Math.min(1.15, dist0 / speed);
  const predX = params.targetX + (params.targetVx ?? 0) * travelSec * lead;
  const predY = params.targetY + (params.targetVy ?? 0) * travelSec * lead * 0.55;
  return Math.atan2(predY - params.originY, predX - params.originX);
}

/**
 * Returns chained dash/lunge count: 1-2x in Phase 1, 2-3x in Phase 2+.
 */
export function getBossChainedLungeCount(
  phaseNumber: number,
  isEnraged: boolean,
  difficultyExtraProjectiles: number = 0
): number {
  if (phaseNumber >= 2 || isEnraged) {
    return difficultyExtraProjectiles >= 1 ? 3 : 2;
  }
  return difficultyExtraProjectiles >= 1 ? 2 : 1;
}

/**
 * Returns a 3-point tracking eruption wave offset array centered around player X.
 */
export function computeTrackingEruptionOffsets(
  spacingPx: number = 38,
  aimDir: -1 | 1 = 1
): readonly number[] {
  const s = Math.max(24, Math.round(spacingPx));
  return Object.freeze([-s * aimDir, 0, s * aimDir]);
}

/**
 * v3.7.3 Path-blocking eruption line:
 * When the player is moving, spawns 3-4 pillars IN FRONT of the player's run vector
 * ([40, 110, 180] * sign(vx), plus -20 * sign(vx) in Phase 2+) to block endless one-way kiting.
 */
export function computePathBlockingEruptionOffsets(
  playerVx: number,
  fallbackAimDir: -1 | 1,
  includeTrailingAnchor: boolean = false
): readonly number[] {
  if (Math.abs(playerVx) < 45) {
    return computeTrackingEruptionOffsets(44, fallbackAimDir);
  }
  const runDir: -1 | 1 = playerVx >= 0 ? 1 : -1;
  return includeTrailingAnchor
    ? Object.freeze([-20 * runDir, 40 * runDir, 110 * runDir, 180 * runDir])
    : Object.freeze([40 * runDir, 110 * runDir, 180 * runDir]);
}

/**
 * Evaluates Phase 2+ Enrage (<= 55% HP) multipliers: -28% cooldowns and +25% movement speed.
 */
export function getBossEnrageMultipliers(
  hp: number,
  maxHp: number,
  phaseCooldownMult: number,
  phaseSpeedMult: number
): {
  readonly enraged: boolean;
  readonly cooldownMultiplier: number;
  readonly speedMultiplier: number;
} {
  const ratio = maxHp > 0 ? hp / maxHp : 1;
  const enraged = ratio <= BOSS_ENRAGE_HP_RATIO;
  if (!enraged) {
    return {
      enraged: false,
      cooldownMultiplier: phaseCooldownMult,
      speedMultiplier: phaseSpeedMult,
    };
  }
  return {
    enraged: true,
    cooldownMultiplier: Math.min(phaseCooldownMult, BOSS_ENRAGE_COOLDOWN_MULT),
    speedMultiplier: Math.max(phaseSpeedMult, BOSS_ENRAGE_SPEED_MULT),
  };
}

// ============================================================================
// v4.2.1 Outer Realm Boss Predictive Pattern Helpers (Pure & Unit-Testable)
// ============================================================================

export const VOID_BLINK_LEAD_MIN_PX = 120;
export const VOID_BLINK_LEAD_MAX_PX = 160;
export const SOLAR_PILLAR_TELEGRAPH_MS = 480;

/**
 * Computes Void Eye Devourer's terrain-phasing blink destination 120-160 px ahead
 * of a fleeing player's movement vector so one-way running is intercepted cleanly.
 */
export function computeVoidBlinkInterceptPos(
  playerX: number,
  playerY: number,
  playerVx: number,
  fallbackAimDir: -1 | 1,
  worldWidthPx: number,
  worldHeightPx: number,
  verticalHoverOffsetPx: number = -44
): { readonly x: number; readonly y: number; readonly leadPx: number } {
  const speedRatio = Math.min(1, Math.abs(playerVx) / Math.max(1, PLAYER_BASE_RUN_SPEED_PX));
  const leadPx = Math.round(
    VOID_BLINK_LEAD_MIN_PX + speedRatio * (VOID_BLINK_LEAD_MAX_PX - VOID_BLINK_LEAD_MIN_PX)
  );
  const runDir: -1 | 1 = Math.abs(playerVx) >= 24 ? (playerVx >= 0 ? 1 : -1) : fallbackAimDir;
  const marginX = 72;
  const marginY = 64;
  const x = Math.max(marginX, Math.min(worldWidthPx - marginX, playerX + runDir * leadPx));
  const y = Math.max(
    marginY,
    Math.min(worldHeightPx - marginY, playerY + verticalHoverOffsetPx)
  );
  return { x, y, leadPx };
}

/**
 * Computes Crimson Pharaoh's 4-point red-gold solar pillar telegraph offsets ahead of the
 * player's run direction (blocking one-way kiting cleanly on both ground and aerial dodge).
 */
export function computeSolarPillarLineOffsets(
  playerVx: number,
  fallbackAimDir: -1 | 1
): readonly number[] {
  const runDir: -1 | 1 = Math.abs(playerVx) >= 30 ? (playerVx >= 0 ? 1 : -1) : fallbackAimDir;
  if (Math.abs(playerVx) < 30) {
    return Object.freeze([-78 * runDir, -24 * runDir, 30 * runDir, 84 * runDir]);
  }
  return Object.freeze([24 * runDir, 82 * runDir, 140 * runDir, 198 * runDir]);
}


