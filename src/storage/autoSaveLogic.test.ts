import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTO_SAVE_INTERVAL_MS,
  canRunImmediateAutoSave,
  createInitialAutoSaveState,
  markAutoSaveDirty,
  markAutoSaveFailed,
  markAutoSaveStarted,
  markAutoSaveSucceeded,
  shouldTriggerAutoSave,
  toAutoSaveSnapshot,
} from './autoSaveLogic';

test('30s dirty auto-save triggers only when playing, dirty, not saving, not hardcore-dead, and interval elapsed', () => {
  let state = createInitialAutoSaveState(1000);
  assert.equal(state.dirty, false);

  // Clean world should not auto-save even after 30s
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS, {
      isPlaying: true,
      isHardcoreDead: false,
      hasActiveSlot: true,
    }),
    false
  );

  // Mark dirty; before 30s interval it should not trigger
  state = markAutoSaveDirty(state);
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS - 1, {
      isPlaying: true,
      isHardcoreDead: false,
      hasActiveSlot: true,
    }),
    false
  );

  // At 30s elapsed, while not playing (e.g., PAUSED or MENU), should not trigger
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS, {
      isPlaying: false,
      isHardcoreDead: false,
      hasActiveSlot: true,
    }),
    false
  );

  // While hardcore dead, should never trigger
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS, {
      isPlaying: true,
      isHardcoreDead: true,
      hasActiveSlot: true,
    }),
    false
  );

  // While playing, dirty, alive, has active slot, and >= 30s elapsed -> triggers!
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS, {
      isPlaying: true,
      isHardcoreDead: false,
      hasActiveSlot: true,
    }),
    true
  );

  // Once saving starts, concurrent auto-save is blocked
  state = markAutoSaveStarted(state, 31_000, 'interval');
  assert.equal(
    shouldTriggerAutoSave(state, 1000 + AUTO_SAVE_INTERVAL_MS + 5000, {
      isPlaying: true,
      isHardcoreDead: false,
      hasActiveSlot: true,
    }),
    false
  );
  assert.equal(
    canRunImmediateAutoSave(state, { isHardcoreDead: false, hasActiveSlot: true }),
    false
  );

  // On success, dirty resets to false and timer resets
  state = markAutoSaveSucceeded(state, 32_000, '2026-12-07T08:00:00.000Z', 'interval');
  assert.equal(state.dirty, false);
  assert.equal(state.saving, false);
  assert.equal(state.lastSavedAtMs, 32_000);
  assert.equal(state.lastSavedIso, '2026-12-07T08:00:00.000Z');
  assert.equal(state.lastReason, 'interval');
  assert.equal(state.lastError, null);
});

test('Auto-save failure keeps dirty flag true so retry occurs cleanly, and immediate save guards work', () => {
  let state = createInitialAutoSaveState(0);
  state = markAutoSaveDirty(state);
  state = markAutoSaveStarted(state, 30_000, 'interval');
  state = markAutoSaveFailed(state, 30_100, 'IndexedDB quota exceeded');

  assert.equal(state.saving, false);
  assert.equal(state.dirty, true);
  assert.equal(state.lastError, 'IndexedDB quota exceeded');

  assert.equal(
    canRunImmediateAutoSave(state, { isHardcoreDead: false, hasActiveSlot: true }),
    true
  );
  assert.equal(
    canRunImmediateAutoSave(state, { isHardcoreDead: true, hasActiveSlot: true }),
    false
  );
  assert.equal(
    canRunImmediateAutoSave(state, { isHardcoreDead: false, hasActiveSlot: false }),
    false
  );

  const snap = toAutoSaveSnapshot(state);
  assert.deepEqual(snap, {
    dirty: true,
    saving: false,
    lastSavedIso: null,
    lastSavedAtMs: null,
    lastReason: 'interval',
    lastError: 'IndexedDB quota exceeded',
  });
});
