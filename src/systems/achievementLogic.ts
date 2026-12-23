import {
  ACHIEVEMENT_DEFINITIONS,
  TOTAL_ACHIEVEMENTS,
} from '../data/AchievementRegistry';
import type {
  AchievementsSaveData,
  AchievementStatsCounters,
  AchievementToastPayload,
} from '../data/types';

export const DEFAULT_ACHIEVEMENT_STATS: AchievementStatsCounters = Object.freeze({
  totalKills: 0,
  veinMinerMaxBurst: 0,
  bloodMoonsSurvived: 0,
  invasionsRepelled: 0,
  turretsPlaced: 0,
  meteorOreCollected: 0,
  craftedLegendaryCount: 0,
  expertBossDefeatedCount: 0,
  expertBalanceLordDefeated: false,
  dimensionalLinkCreated: false,
  enteredDeepAbyss: false,
  unlockedBiomeDungeonCount: 0,
  clearedMiniBossIds: Object.freeze([]),
});

export const INITIAL_ACHIEVEMENTS_SAVE_DATA: AchievementsSaveData = Object.freeze({
  unlockedIds: Object.freeze([]),
  unlockedAt: Object.freeze({}),
  stats: DEFAULT_ACHIEVEMENT_STATS,
});

export interface AchievementEvaluationSnapshot {
  readonly isPlaying: boolean;
  readonly isUnderground: boolean;
  readonly discoveredBiomeCount: number;
  readonly solvedPuzzleCount: number;
  readonly hasDimensionalLink: boolean;
  readonly hasIronAnvil: boolean;
  readonly veinMinerMaxBurst: number;
  readonly hasFullArmorSetBonus: boolean;
  readonly hasLargeBackpackEquipped: boolean;
  readonly hasLegendaryEquipment: boolean;
  readonly totalKills: number;
  readonly hasCompanionOrMountEquipped: boolean;
  readonly defeatedBossIds: readonly string[];
  readonly defeatedEchoCount: number;
  readonly hasVeryHappyNpc: boolean;
  readonly turretsPlaced: number;
  readonly bloodMoonsSurvived: number;
  readonly invasionsRepelled: number;
  readonly meteorOreCollected: number;
  readonly codexDiscoveredItemCount: number;
  readonly expertBossDefeatedCount: number;
  readonly expertBalanceLordDefeated: boolean;
  readonly outerRealmsUnlocked?: boolean;
  readonly discoveredBiomeIds?: readonly string[];
  readonly enteredDeepAbyss?: boolean;
  readonly unlockedBiomeDungeonCount?: number;
  readonly clearedMiniBossIds?: readonly string[];
}

export interface AchievementEvaluationResult {
  readonly nextState: AchievementsSaveData;
  readonly newlyUnlockedIds: readonly string[];
  readonly toasts: readonly AchievementToastPayload[];
}

export function normalizeAchievementStats(
  raw: Partial<AchievementStatsCounters> | undefined
): AchievementStatsCounters {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ACHIEVEMENT_STATS };
  }
  const toNonNegInt = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  return {
    totalKills: toNonNegInt(raw.totalKills),
    veinMinerMaxBurst: toNonNegInt(raw.veinMinerMaxBurst),
    bloodMoonsSurvived: toNonNegInt(raw.bloodMoonsSurvived),
    invasionsRepelled: toNonNegInt(raw.invasionsRepelled),
    turretsPlaced: toNonNegInt(raw.turretsPlaced),
    meteorOreCollected: toNonNegInt(raw.meteorOreCollected),
    craftedLegendaryCount: toNonNegInt(raw.craftedLegendaryCount),
    expertBossDefeatedCount: toNonNegInt(raw.expertBossDefeatedCount),
    expertBalanceLordDefeated: Boolean(raw.expertBalanceLordDefeated),
    dimensionalLinkCreated: Boolean(raw.dimensionalLinkCreated),
    enteredDeepAbyss: Boolean(raw.enteredDeepAbyss),
    unlockedBiomeDungeonCount: toNonNegInt(raw.unlockedBiomeDungeonCount),
    clearedMiniBossIds: Array.isArray(raw.clearedMiniBossIds)
      ? Array.from(new Set(raw.clearedMiniBossIds.filter((id): id is string => typeof id === 'string'))).sort()
      : [],
  };
}

export function normalizeAchievementsSaveData(
  raw: Partial<AchievementsSaveData> | undefined
): AchievementsSaveData {
  if (!raw || typeof raw !== 'object') {
    return {
      unlockedIds: [],
      unlockedAt: {},
      stats: { ...DEFAULT_ACHIEVEMENT_STATS },
    };
  }
  const validIds = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.id));
  const unlockedSet = new Set<string>();
  if (Array.isArray(raw.unlockedIds)) {
    for (const id of raw.unlockedIds) {
      if (typeof id === 'string' && validIds.has(id)) {
        unlockedSet.add(id);
      }
    }
  }
  const unlockedAt: Record<string, number> = {};
  if (raw.unlockedAt && typeof raw.unlockedAt === 'object') {
    for (const [id, ts] of Object.entries(raw.unlockedAt)) {
      if (validIds.has(id) && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        unlockedAt[id] = Math.floor(ts);
        unlockedSet.add(id);
      }
    }
  }
  return {
    unlockedIds: Array.from(unlockedSet).sort(),
    unlockedAt,
    stats: normalizeAchievementStats(raw.stats),
  };
}

const FOUR_ELEMENTAL_GUARDIANS = [
  'fire_guardian',
  'water_guardian',
  'earth_guardian',
  'air_guardian',
] as const;

function isAchievementConditionMet(
  id: string,
  snap: AchievementEvaluationSnapshot,
  defeatedSet: ReadonlySet<string>
): boolean {
  switch (id) {
    // Exploration & Survival (5)
    case 'first_step':
      return snap.isPlaying;
    case 'underground_explorer':
      return snap.isUnderground;
    case 'biome_traveler':
      return snap.discoveredBiomeCount >= 4;
    case 'dungeon_conqueror':
      return snap.solvedPuzzleCount >= 1;
    case 'interdimensional':
      return snap.hasDimensionalLink;
    case 'outer_realms_breach':
      return Boolean(snap.outerRealmsUnlocked);
    case 'outer_realms_explorer': {
      const biomes = snap.discoveredBiomeIds;
      if (!biomes || biomes.length < 2) {
        return false;
      }
      return biomes.includes('void_rift') && biomes.includes('crimson_ruins');
    }
    case 'enter_deep_abyss':
      return Boolean(snap.enteredDeepAbyss);
    case 'unlock_biome_dungeon':
      return (snap.unlockedBiomeDungeonCount ?? 0) >= 1;

    // Mining & Crafting (5)
    case 'iron_age':
      return snap.hasIronAnvil;
    case 'vein_hunter':
      return snap.veinMinerMaxBurst >= 3;
    case 'full_gear':
      return snap.hasFullArmorSetBonus;
    case 'sturdy_back':
      return snap.hasLargeBackpackEquipped;
    case 'legendary_master':
      return snap.hasLegendaryEquipment;

    // Combat & Bosses (6)
    case 'first_blood':
      return snap.totalKills >= 25;
    case 'companion_and_rider':
      return snap.hasCompanionOrMountEquipped;
    case 'uproot_guardian':
      return defeatedSet.has('ancient_root_guardian');
    case 'master_of_four_elements':
      return FOUR_ELEMENTAL_GUARDIANS.every((bossId) => defeatedSet.has(bossId));
    case 'echo_breaker':
      return snap.defeatedEchoCount >= 1;
    case 'lord_of_balance_slayer':
      return defeatedSet.has('lord_of_ancient_balance');
    case 'slay_void_eye':
      return defeatedSet.has('void_eye_devourer');
    case 'slay_crimson_pharaoh':
      return defeatedSet.has('crimson_pharaoh');
    case 'slay_abyss_sovereign':
      return defeatedSet.has('abyss_sovereign');
    case 'clear_all_biome_dungeons': {
      const cleared = new Set(snap.clearedMiniBossIds ?? []);
      return (
        cleared.has('miniboss_root_golem') &&
        cleared.has('miniboss_frost_knight') &&
        cleared.has('miniboss_tide_warden') &&
        cleared.has('miniboss_ember_smith') &&
        cleared.has('miniboss_void_warden') &&
        cleared.has('miniboss_solar_commander')
      );
    }

    // Events & Settlement (4)
    case 'peaceful_town':
      return snap.hasVeryHappyNpc;
    case 'base_defender':
      return snap.turretsPlaced >= 1;
    case 'crimson_dawn':
      return snap.bloodMoonsSurvived >= 1;
    case 'invasion_breaker':
      return snap.invasionsRepelled >= 1;

    // Mastery & Expert (4)
    case 'star_miner':
      return snap.meteorOreCollected >= 1;
    case 'codex_scholar':
      return snap.codexDiscoveredItemCount >= 100;
    case 'expert_challenger':
      return snap.expertBossDefeatedCount >= 1;
    case 'flawless_summit':
      return snap.expertBalanceLordDefeated;

    default:
      return false;
  }
}

/**
 * Pure achievement evaluator.
 * Pass `silentBackfill: true` when loading legacy saves so already-earned achievements unlock
 * silently without emitting toast popups.
 */
export function evaluateAchievements(
  snapshot: AchievementEvaluationSnapshot,
  currentState: AchievementsSaveData,
  options?: { readonly nowMs?: number; readonly silentBackfill?: boolean }
): AchievementEvaluationResult {
  const nowMs = Math.floor(options?.nowMs ?? Date.now());
  const silent = Boolean(options?.silentBackfill);
  const unlockedSet = new Set(currentState.unlockedIds);
  const nextUnlockedAt: Record<string, number> = { ...currentState.unlockedAt };
  const defeatedSet = new Set(snapshot.defeatedBossIds);
  const newlyUnlockedIds: string[] = [];
  const toasts: AchievementToastPayload[] = [];

  for (let i = 0; i < ACHIEVEMENT_DEFINITIONS.length; i += 1) {
    const def = ACHIEVEMENT_DEFINITIONS[i];
    if (unlockedSet.has(def.id)) {
      continue;
    }
    if (isAchievementConditionMet(def.id, snapshot, defeatedSet)) {
      unlockedSet.add(def.id);
      nextUnlockedAt[def.id] = nowMs;
      newlyUnlockedIds.push(def.id);
      if (!silent) {
        toasts.push({
          id: def.id,
          title: def.title,
          icon: def.icon,
          timestamp: nowMs,
        });
      }
    }
  }

  if (newlyUnlockedIds.length === 0) {
    return {
      nextState: currentState,
      newlyUnlockedIds: [],
      toasts: [],
    };
  }

  return {
    nextState: {
      unlockedIds: Array.from(unlockedSet).sort(),
      unlockedAt: nextUnlockedAt,
      stats: currentState.stats ?? { ...DEFAULT_ACHIEVEMENT_STATS },
    },
    newlyUnlockedIds,
    toasts,
  };
}

export function computeAchievementProgress(unlockedIds: readonly string[]): {
  readonly unlockedCount: number;
  readonly totalCount: number;
  readonly percent: number;
} {
  const validSet = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.id));
  let unlockedCount = 0;
  for (const id of new Set(unlockedIds)) {
    if (validSet.has(id)) {
      unlockedCount += 1;
    }
  }
  const totalCount = TOTAL_ACHIEVEMENTS;
  const percent = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;
  return { unlockedCount, totalCount, percent };
}
