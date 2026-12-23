import type {
  QuestDefinition,
  QuestObjectiveData,
  QuestProgressState,
  QuestRewardData,
} from '../data/types';

export const MAX_TRACKED_QUESTS = 3;

export type QuestProgressEvent =
  | { readonly type: 'ENEMY_KILLED'; readonly enemyId: string; readonly isNight?: boolean }
  | { readonly type: 'ITEM_COLLECTED'; readonly itemId: string; readonly count: number }
  | { readonly type: 'ITEM_CRAFTED'; readonly itemId: string; readonly count: number }
  | { readonly type: 'BIOME_ENTERED'; readonly biomeId: string; readonly totalDiscoveredBiomes?: number }
  | { readonly type: 'BOSS_DEFEATED'; readonly bossId: string }
  | { readonly type: 'NPC_MOVED_IN'; readonly npcId: string; readonly totalHousedNpcs?: number }
  | { readonly type: 'BLOCK_PLACED'; readonly blockId: number }
  | { readonly type: 'DUNGEON_DISCOVERED'; readonly dungeonId: string; readonly totalDiscoveredDungeons?: number }
  | { readonly type: 'NPC_INTERACTED'; readonly npcId: string }
  | { readonly type: 'QUEST_MILESTONE'; readonly milestoneId: string; readonly count?: number };

export function createInitialQuestProgress(
  questDef: QuestDefinition,
  status: QuestProgressState['status'] = 'available'
): QuestProgressState {
  const counts: Record<string, number> = {};
  for (const obj of questDef.objectives) {
    counts[obj.id] = 0;
  }
  return {
    questId: questDef.id,
    status,
    objectiveCounts: counts,
    completedCount: 0,
  };
}

function matchesTarget(
  objective: QuestObjectiveData,
  candidateId: string
): boolean {
  if (objective.targetIds && objective.targetIds.length > 0) {
    return objective.targetIds.includes(candidateId);
  }
  if (objective.targetId) {
    return objective.targetId === candidateId;
  }
  return true;
}

function computeNextObjectiveCount(
  objective: QuestObjectiveData,
  currentCount: number,
  event: QuestProgressEvent
): number {
  const max = Math.max(1, objective.requiredCount);
  if (currentCount >= max) {
    return max;
  }

  switch (objective.type) {
    case 'kill': {
      if (event.type !== 'ENEMY_KILLED') {
        return currentCount;
      }
      if (objective.nightOnly && !event.isNight) {
        return currentCount;
      }
      if (!matchesTarget(objective, event.enemyId)) {
        return currentCount;
      }
      return Math.min(max, currentCount + 1);
    }
    case 'collect': {
      if (event.type !== 'ITEM_COLLECTED') {
        return currentCount;
      }
      if (!matchesTarget(objective, event.itemId)) {
        return currentCount;
      }
      const delta = Math.max(0, Math.floor(event.count));
      return Math.min(max, currentCount + delta);
    }
    case 'craft': {
      if (event.type !== 'ITEM_CRAFTED') {
        return currentCount;
      }
      if (!matchesTarget(objective, event.itemId)) {
        return currentCount;
      }
      const delta = Math.max(1, Math.floor(event.count));
      return Math.min(max, currentCount + delta);
    }
    case 'defeat_boss': {
      if (event.type !== 'BOSS_DEFEATED') {
        return currentCount;
      }
      if (!matchesTarget(objective, event.bossId)) {
        return currentCount;
      }
      return Math.min(max, currentCount + 1);
    }
    case 'build': {
      if (event.type === 'NPC_MOVED_IN') {
        if (typeof event.totalHousedNpcs === 'number') {
          return Math.min(max, Math.max(currentCount, Math.floor(event.totalHousedNpcs)));
        }
        return Math.min(max, currentCount + 1);
      }
      if (event.type === 'BLOCK_PLACED' && objective.targetId) {
        if (String(event.blockId) === objective.targetId) {
          return Math.min(max, currentCount + 1);
        }
      }
      return currentCount;
    }
    case 'explore': {
      if (event.type !== 'BIOME_ENTERED') {
        return currentCount;
      }
      if (objective.targetId === 'biome') {
        if (typeof event.totalDiscoveredBiomes === 'number') {
          return Math.min(max, Math.max(currentCount, Math.floor(event.totalDiscoveredBiomes)));
        }
        return Math.min(max, currentCount + 1);
      }
      if (matchesTarget(objective, event.biomeId)) {
        return Math.min(max, currentCount + 1);
      }
      return currentCount;
    }
    case 'discover': {
      if (event.type !== 'DUNGEON_DISCOVERED') {
        return currentCount;
      }
      if (objective.targetId === 'dungeon') {
        if (typeof event.totalDiscoveredDungeons === 'number') {
          return Math.min(max, Math.max(currentCount, Math.floor(event.totalDiscoveredDungeons)));
        }
        return Math.min(max, currentCount + 1);
      }
      if (matchesTarget(objective, event.dungeonId)) {
        return Math.min(max, currentCount + 1);
      }
      return currentCount;
    }
    case 'interact': {
      if (event.type !== 'NPC_INTERACTED') {
        return currentCount;
      }
      if (!matchesTarget(objective, event.npcId)) {
        return currentCount;
      }
      return Math.min(max, currentCount + 1);
    }
    case 'milestone': {
      if (event.type !== 'QUEST_MILESTONE') {
        return currentCount;
      }
      if (!matchesTarget(objective, event.milestoneId)) {
        return currentCount;
      }
      if (typeof event.count === 'number' && Number.isFinite(event.count)) {
        return Math.min(max, Math.max(currentCount, Math.floor(event.count)));
      }
      return Math.min(max, currentCount + 1);
    }
    default:
      return currentCount;
  }
}

export function areAllObjectivesComplete(
  questDef: QuestDefinition,
  objectiveCounts: Readonly<Record<string, number>>
): boolean {
  for (const obj of questDef.objectives) {
    if ((objectiveCounts[obj.id] ?? 0) < obj.requiredCount) {
      return false;
    }
  }
  return true;
}

export interface AdvanceObjectivesResult {
  readonly nextQuests: Readonly<Record<string, QuestProgressState>>;
  readonly updatedQuestIds: readonly string[];
  readonly newlyReadyQuestIds: readonly string[];
}

/**
 * Pure objective progression function: advances all matching active quests for an incoming event.
 * Never exceeds objective requiredCount; flips quests whose objectives all reach target to 'ready_to_claim'.
 */
export function advanceQuestObjectives(
  questsById: Readonly<Record<string, QuestProgressState>>,
  definitionsById: ReadonlyMap<string, QuestDefinition>,
  event: QuestProgressEvent
): AdvanceObjectivesResult {
  let anyChanged = false;
  const nextQuests: Record<string, QuestProgressState> = { ...questsById };
  const updatedQuestIds: string[] = [];
  const newlyReadyQuestIds: string[] = [];

  for (const [questId, state] of Object.entries(questsById)) {
    if (state.status !== 'active') {
      continue;
    }
    const def = definitionsById.get(questId);
    if (!def) {
      continue;
    }

    let questChanged = false;
    const nextCounts: Record<string, number> = { ...state.objectiveCounts };

    for (const obj of def.objectives) {
      const prev = nextCounts[obj.id] ?? 0;
      const next = computeNextObjectiveCount(obj, prev, event);
      if (next !== prev) {
        nextCounts[obj.id] = next;
        questChanged = true;
      }
    }

    if (!questChanged) {
      continue;
    }

    anyChanged = true;
    const ready = areAllObjectivesComplete(def, nextCounts);
    const nextStatus = ready ? 'ready_to_claim' : 'active';
    nextQuests[questId] = {
      ...state,
      status: nextStatus,
      objectiveCounts: nextCounts,
    };
    updatedQuestIds.push(questId);
    if (ready) {
      newlyReadyQuestIds.push(questId);
    }
  }

  return {
    nextQuests: anyChanged ? nextQuests : questsById,
    updatedQuestIds,
    newlyReadyQuestIds,
  };
}

export interface ClaimQuestRewardResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextState: QuestProgressState;
  readonly nextClaimedNonRepeatableIds: readonly string[];
  readonly reward: QuestRewardData | null;
}

/**
 * Pure idempotent quest reward claimer.
 * Guarantees a non-repeatable quest's reward can NEVER be granted twice,
 * while repeatable quests reset their counters back to 'available' with completedCount incremented.
 */
export function claimQuestReward(
  questState: QuestProgressState,
  questDef: QuestDefinition,
  claimedNonRepeatableIds: readonly string[]
): ClaimQuestRewardResult {
  const claimedSet = new Set(claimedNonRepeatableIds);

  if (!questDef.repeatable && claimedSet.has(questDef.id)) {
    return {
      ok: false,
      reason: 'Bu görevin ödülü zaten alındı.',
      nextState: questState,
      nextClaimedNonRepeatableIds: claimedNonRepeatableIds,
      reward: null,
    };
  }

  if (questState.status !== 'ready_to_claim') {
    return {
      ok: false,
      reason: 'Görev hedefleri henüz tamamlanmadı.',
      nextState: questState,
      nextClaimedNonRepeatableIds: claimedNonRepeatableIds,
      reward: null,
    };
  }

  if (!areAllObjectivesComplete(questDef, questState.objectiveCounts)) {
    return {
      ok: false,
      reason: 'Tüm görev hedefleri tamamlanmadan ödül alınamaz.',
      nextState: questState,
      nextClaimedNonRepeatableIds: claimedNonRepeatableIds,
      reward: null,
    };
  }

  if (questDef.repeatable) {
    const resetCounts: Record<string, number> = {};
    for (const obj of questDef.objectives) {
      resetCounts[obj.id] = 0;
    }
    return {
      ok: true,
      nextState: {
        questId: questDef.id,
        status: 'available',
        objectiveCounts: resetCounts,
        completedCount: questState.completedCount + 1,
      },
      nextClaimedNonRepeatableIds: claimedNonRepeatableIds,
      reward: questDef.rewards,
    };
  }

  return {
    ok: true,
    nextState: {
      ...questState,
      status: 'completed',
      completedCount: questState.completedCount + 1,
    },
    nextClaimedNonRepeatableIds: [...claimedNonRepeatableIds, questDef.id],
    reward: questDef.rewards,
  };
}

/**
 * Pure HUD tracker cap helper: deduplicates and caps tracked quest IDs strictly at maxTracked (default 3).
 */
export function enforceTrackedLimit(
  trackedIds: readonly string[],
  maxTracked: number = MAX_TRACKED_QUESTS
): readonly string[] {
  const safeMax = Math.max(0, Math.floor(maxTracked));
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < trackedIds.length; i += 1) {
    const id = trackedIds[i];
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    out.push(id);
    if (out.length >= safeMax) {
      break;
    }
  }
  return out;
}
