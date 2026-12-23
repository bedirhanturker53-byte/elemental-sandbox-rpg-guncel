import type {
  TutorialState,
  TutorialStatus,
  TutorialStepDefinition,
  TutorialStepId,
  TutorialStepReward,
} from '../data/types';

export const TUTORIAL_STEPS: readonly TutorialStepDefinition[] = Object.freeze([
  Object.freeze({
    id: 'move_dash',
    index: 0,
    title: 'Hareket & Atılma',
    instruction: 'A/D ile yürü, W/Space ile zıpla ve Shift ile hızlı atılma (Dash) yap.',
    shortHint: 'Yürü · Zıpla · Shift Atılma',
    targetCount: 1,
    reward: Object.freeze({
      xp: 20,
      copper: 0,
      items: Object.freeze([Object.freeze({ itemId: 'torch', count: 4, rarity: 'common' })]),
      label: '+20 XP · 4× Meşale',
    }),
  }),
  Object.freeze({
    id: 'gather_basic',
    index: 1,
    title: 'Kaynak Topla',
    instruction: 'Sol tıkla kazma kullanarak 3 adet Toprak, Taş veya Odun bloğu topla.',
    shortHint: '3 temel blok kaz veya topla',
    targetCount: 3,
    reward: Object.freeze({
      xp: 25,
      copper: 0,
      items: Object.freeze([
        Object.freeze({ itemId: 'health_potion', count: 2, rarity: 'common' }),
      ]),
      label: '+25 XP · 2× Küçük Can İksiri',
    }),
  }),
  Object.freeze({
    id: 'craft_station',
    index: 2,
    title: 'İlk İstasyon & Üretim',
    instruction: 'C ile Üretim panelini aç; Çalışma Tezgâhı üret veya katı zemine yerleştir.',
    shortHint: 'C Üretim · Tezgâh üret veya yerleştir',
    targetCount: 1,
    reward: Object.freeze({
      xp: 35,
      copper: 50,
      label: '+35 XP · 50 Bakır',
    }),
  }),
  Object.freeze({
    id: 'combat_magic',
    index: 3,
    title: 'Savaş & Büyü',
    instruction: 'Bir silahla saldır (Sol Tık) veya Q/E/R/F tuşlarından biriyle büyü yap.',
    shortHint: 'Silah saldırısı veya Q/E/R/F büyüsü',
    targetCount: 1,
    reward: Object.freeze({
      xp: 35,
      copper: 0,
      items: Object.freeze([
        Object.freeze({ itemId: 'arrow_fire', count: 15, rarity: 'uncommon' }),
      ]),
      label: '+35 XP · 15× Alev Oku',
    }),
  }),
  Object.freeze({
    id: 'inventory_tools',
    index: 4,
    title: 'Envanter, Zırh & Sadak',
    instruction: 'I ile Envanteri aç; zırh yuvalarını, 4\'lü Ok Sadağını ve hızlı çöp silmeyi incele.',
    shortHint: 'I tuşu ile Envanteri aç',
    targetCount: 1,
    reward: Object.freeze({
      xp: 25,
      copper: 0,
      items: Object.freeze([
        Object.freeze({ itemId: 'mana_potion', count: 2, rarity: 'common' }),
      ]),
      label: '+25 XP · 2× Mana İksiri',
    }),
  }),
  Object.freeze({
    id: 'codex_journal',
    index: 5,
    title: 'Kadim Kodeks & Görevler',
    instruction: 'K ile Kadim Kodeks tarif/bestiary rehberini veya J ile Görev Günlüğünü aç.',
    shortHint: 'K Kodeks veya J Görev Günlüğü',
    targetCount: 1,
    reward: Object.freeze({
      xp: 50,
      copper: 100,
      label: '+50 XP · 1 Gümüş',
    }),
  }),
]);

export const TUTORIAL_STEP_COUNT = TUTORIAL_STEPS.length;

const VALID_STEP_IDS = new Set<TutorialStepId>(TUTORIAL_STEPS.map((s) => s.id));

export type TutorialAction =
  | { readonly type: 'dash_or_move_jump'; readonly didDash?: boolean }
  | { readonly type: 'gather_block'; readonly itemId?: string; readonly count?: number }
  | { readonly type: 'craft_or_place_station'; readonly itemId?: string }
  | { readonly type: 'attack_or_cast_spell' }
  | { readonly type: 'open_inventory' }
  | { readonly type: 'open_codex_or_journal' };

export interface TutorialTransitionResult {
  readonly nextState: TutorialState;
  readonly changed: boolean;
  readonly completedStep: TutorialStepDefinition | null;
  readonly rewardToGrant: TutorialStepReward | null;
  readonly isReplayWithoutReward: boolean;
  readonly justFinishedAll: boolean;
}

export function getTutorialStepByIndex(index: number): TutorialStepDefinition | null {
  if (index < 0 || index >= TUTORIAL_STEPS.length) {
    return null;
  }
  return TUTORIAL_STEPS[index];
}

export function getCurrentTutorialStep(state: TutorialState): TutorialStepDefinition | null {
  if (state.status !== 'active') {
    return null;
  }
  return getTutorialStepByIndex(state.currentStepIndex);
}

/** Newly created worlds start with the interactive tutorial active at Step 1. */
export function createNewWorldTutorialState(): TutorialState {
  return {
    status: 'active',
    currentStepIndex: 0,
    stepProgress: 0,
    completedStepIds: [],
    rewardsClaimedStepIds: [],
    isReplay: false,
  };
}

/** Legacy saves (v0.3.3–v3.4.1 without tutorial data) default strictly to 'skipped'. */
export function createLegacySkippedTutorialState(): TutorialState {
  return {
    status: 'skipped',
    currentStepIndex: 0,
    stepProgress: 0,
    completedStepIds: [],
    rewardsClaimedStepIds: [],
    isReplay: false,
  };
}

function sanitizeStepIdList(raw: unknown): TutorialStepId[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const unique: TutorialStepId[] = [];
  for (const entry of raw) {
    if (
      typeof entry === 'string' &&
      VALID_STEP_IDS.has(entry as TutorialStepId) &&
      !unique.includes(entry as TutorialStepId)
    ) {
      unique.push(entry as TutorialStepId);
    }
  }
  return unique;
}

export function normalizeTutorialState(
  raw: Partial<TutorialState> | null | undefined,
  options: { readonly isLegacySave?: boolean } = {}
): TutorialState {
  if (!raw || typeof raw !== 'object') {
    return options.isLegacySave
      ? createLegacySkippedTutorialState()
      : createNewWorldTutorialState();
  }

  const validStatus: TutorialStatus =
    raw.status === 'active' || raw.status === 'completed' || raw.status === 'skipped'
      ? raw.status
      : options.isLegacySave
        ? 'skipped'
        : 'active';

  const completedStepIds = sanitizeStepIdList(raw.completedStepIds);
  const rewardsClaimedStepIds = sanitizeStepIdList(raw.rewardsClaimedStepIds);
  const clampedIndex =
    typeof raw.currentStepIndex === 'number' && Number.isFinite(raw.currentStepIndex)
      ? Math.max(0, Math.min(TUTORIAL_STEP_COUNT - 1, Math.floor(raw.currentStepIndex)))
      : 0;
  const activeStep = TUTORIAL_STEPS[clampedIndex];
  const clampedProgress =
    typeof raw.stepProgress === 'number' && Number.isFinite(raw.stepProgress)
      ? Math.max(0, Math.min(activeStep.targetCount, Math.floor(raw.stepProgress)))
      : 0;

  return {
    status: validStatus,
    currentStepIndex: clampedIndex,
    stepProgress: validStatus === 'active' ? clampedProgress : 0,
    completedStepIds,
    rewardsClaimedStepIds,
    isReplay: raw.isReplay === true,
  };
}

const BASIC_GATHER_IDS = new Set([
  'dirt',
  'stone',
  'wood',
  'ash_wood',
  'pine_wood',
  'palm_wood',
  'sand',
  'snow_block',
  'copper_ore',
  'iron_ore',
  'volcanic_rock',
  'deep_stone',
  'mud_block',
]);

function matchesStepAction(stepId: TutorialStepId, action: TutorialAction): number {
  switch (stepId) {
    case 'move_dash':
      return action.type === 'dash_or_move_jump' ? 1 : 0;
    case 'gather_basic':
      if (action.type !== 'gather_block') {
        return 0;
      }
      if (action.itemId && !BASIC_GATHER_IDS.has(action.itemId)) {
        return 1; // Any mined block still counts cleanly so players never get stuck
      }
      return Math.max(1, Math.floor(action.count ?? 1));
    case 'craft_station':
      return action.type === 'craft_or_place_station' ? 1 : 0;
    case 'combat_magic':
      return action.type === 'attack_or_cast_spell' ? 1 : 0;
    case 'inventory_tools':
      return action.type === 'open_inventory' ? 1 : 0;
    case 'codex_journal':
      return action.type === 'open_codex_or_journal' ? 1 : 0;
    default:
      return 0;
  }
}

export function advanceTutorialByAction(
  state: TutorialState,
  action: TutorialAction
): TutorialTransitionResult {
  if (state.status !== 'active') {
    return {
      nextState: state,
      changed: false,
      completedStep: null,
      rewardToGrant: null,
      isReplayWithoutReward: false,
      justFinishedAll: false,
    };
  }

  const currentStep = getTutorialStepByIndex(state.currentStepIndex);
  if (!currentStep) {
    return {
      nextState: { ...state, status: 'completed', stepProgress: 0 },
      changed: true,
      completedStep: null,
      rewardToGrant: null,
      isReplayWithoutReward: false,
      justFinishedAll: true,
    };
  }

  const delta = matchesStepAction(currentStep.id, action);
  if (delta <= 0) {
    return {
      nextState: state,
      changed: false,
      completedStep: null,
      rewardToGrant: null,
      isReplayWithoutReward: false,
      justFinishedAll: false,
    };
  }

  const nextProgress = Math.min(currentStep.targetCount, state.stepProgress + delta);
  if (nextProgress < currentStep.targetCount) {
    return {
      nextState: {
        ...state,
        stepProgress: nextProgress,
      },
      changed: nextProgress !== state.stepProgress,
      completedStep: null,
      rewardToGrant: null,
      isReplayWithoutReward: false,
      justFinishedAll: false,
    };
  }

  // Step completed! Check anti-exploit reward claim tracking.
  const alreadyClaimed = state.rewardsClaimedStepIds.includes(currentStep.id);
  const nextCompletedIds = state.completedStepIds.includes(currentStep.id)
    ? state.completedStepIds
    : [...state.completedStepIds, currentStep.id];
  const nextRewardsClaimedIds = alreadyClaimed
    ? state.rewardsClaimedStepIds
    : [...state.rewardsClaimedStepIds, currentStep.id];

  const nextIndex = state.currentStepIndex + 1;
  const justFinishedAll = nextIndex >= TUTORIAL_STEP_COUNT;

  const nextState: TutorialState = {
    status: justFinishedAll ? 'completed' : 'active',
    currentStepIndex: justFinishedAll ? TUTORIAL_STEP_COUNT - 1 : nextIndex,
    stepProgress: 0,
    completedStepIds: nextCompletedIds,
    rewardsClaimedStepIds: nextRewardsClaimedIds,
    isReplay: state.isReplay,
  };

  return {
    nextState,
    changed: true,
    completedStep: currentStep,
    rewardToGrant: alreadyClaimed ? null : currentStep.reward,
    isReplayWithoutReward: alreadyClaimed,
    justFinishedAll,
  };
}

/** Skips ONLY the current active step without granting its reward. */
export function skipCurrentTutorialStep(state: TutorialState): TutorialState {
  if (state.status !== 'active') {
    return state;
  }
  const nextIndex = state.currentStepIndex + 1;
  if (nextIndex >= TUTORIAL_STEP_COUNT) {
    return {
      ...state,
      status: 'completed',
      currentStepIndex: TUTORIAL_STEP_COUNT - 1,
      stepProgress: 0,
    };
  }
  return {
    ...state,
    currentStepIndex: nextIndex,
    stepProgress: 0,
  };
}

/** Immediately skips/closes the tutorial (preserving rewardsClaimedStepIds so replaying later cannot exploit rewards). */
export function skipTutorial(state: TutorialState): TutorialState {
  return {
    ...state,
    status: 'skipped',
    stepProgress: 0,
  };
}

/** Restarts the tutorial from Step 1 while strictly preserving rewardsClaimedStepIds (anti-exploit). */
export function restartTutorial(state: TutorialState): TutorialState {
  return {
    status: 'active',
    currentStepIndex: 0,
    stepProgress: 0,
    completedStepIds: state.completedStepIds,
    rewardsClaimedStepIds: state.rewardsClaimedStepIds,
    isReplay: state.rewardsClaimedStepIds.length > 0 || state.status === 'completed',
  };
}

export function getTutorialStatusSummaryLabel(state: TutorialState): string {
  if (state.status === 'completed') {
    return `Tamamlandı (${TUTORIAL_STEP_COUNT}/${TUTORIAL_STEP_COUNT})`;
  }
  if (state.status === 'active') {
    return `Aktif (Adım ${state.currentStepIndex + 1}/${TUTORIAL_STEP_COUNT})`;
  }
  const doneCount = state.completedStepIds.length;
  return doneCount > 0
    ? `Atlandı (${doneCount}/${TUTORIAL_STEP_COUNT} tamamlandı)`
    : 'Atlandı';
}
