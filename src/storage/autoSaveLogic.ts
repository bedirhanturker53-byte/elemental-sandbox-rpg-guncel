import type { AutoSaveStatusSnapshot } from '../data/types';

export const AUTO_SAVE_INTERVAL_MS = 30_000;

export interface AutoSaveRuntimeState {
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly lastAttemptMs: number;
  readonly lastSavedAtMs: number | null;
  readonly lastSavedIso: string | null;
  readonly lastReason: string | null;
  readonly lastError: string | null;
}

export interface AutoSaveTriggerContext {
  readonly isPlaying: boolean;
  readonly isHardcoreDead: boolean;
  readonly hasActiveSlot: boolean;
  readonly intervalMs?: number;
}

export function createInitialAutoSaveState(nowMs: number = 0): AutoSaveRuntimeState {
  return {
    dirty: false,
    saving: false,
    lastAttemptMs: nowMs,
    lastSavedAtMs: null,
    lastSavedIso: null,
    lastReason: null,
    lastError: null,
  };
}

export function markAutoSaveDirty(state: AutoSaveRuntimeState): AutoSaveRuntimeState {
  if (state.dirty) {
    return state;
  }
  return {
    ...state,
    dirty: true,
  };
}

export function shouldTriggerAutoSave(
  state: AutoSaveRuntimeState,
  nowMs: number,
  context: AutoSaveTriggerContext
): boolean {
  if (!context.isPlaying || context.isHardcoreDead || !context.hasActiveSlot) {
    return false;
  }
  if (!state.dirty || state.saving) {
    return false;
  }
  const interval = context.intervalMs ?? AUTO_SAVE_INTERVAL_MS;
  return nowMs - state.lastAttemptMs >= interval;
}

export function canRunImmediateAutoSave(
  state: AutoSaveRuntimeState,
  context: Pick<AutoSaveTriggerContext, 'isHardcoreDead' | 'hasActiveSlot'>
): boolean {
  if (context.isHardcoreDead || !context.hasActiveSlot) {
    return false;
  }
  return !state.saving;
}

export function markAutoSaveStarted(
  state: AutoSaveRuntimeState,
  nowMs: number,
  reason: string
): AutoSaveRuntimeState {
  return {
    ...state,
    saving: true,
    lastAttemptMs: nowMs,
    lastReason: reason,
    lastError: null,
  };
}

export function markAutoSaveSucceeded(
  state: AutoSaveRuntimeState,
  nowMs: number,
  savedIso: string,
  reason: string
): AutoSaveRuntimeState {
  return {
    ...state,
    dirty: false,
    saving: false,
    lastAttemptMs: nowMs,
    lastSavedAtMs: nowMs,
    lastSavedIso: savedIso,
    lastReason: reason,
    lastError: null,
  };
}

export function markAutoSaveFailed(
  state: AutoSaveRuntimeState,
  nowMs: number,
  errorMessage: string
): AutoSaveRuntimeState {
  return {
    ...state,
    // Keep dirty=true so next interval retries safely without losing pending edits.
    dirty: true,
    saving: false,
    lastAttemptMs: nowMs,
    lastError: errorMessage,
  };
}

export function toAutoSaveSnapshot(state: AutoSaveRuntimeState): AutoSaveStatusSnapshot {
  return {
    dirty: state.dirty,
    saving: state.saving,
    lastSavedIso: state.lastSavedIso,
    lastSavedAtMs: state.lastSavedAtMs,
    lastReason: state.lastReason,
    lastError: state.lastError,
  };
}
