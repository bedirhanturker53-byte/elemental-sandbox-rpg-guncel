import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceTutorialByAction,
  createLegacySkippedTutorialState,
  createNewWorldTutorialState,
  getCurrentTutorialStep,
  getTutorialStatusSummaryLabel,
  normalizeTutorialState,
  restartTutorial,
  skipCurrentTutorialStep,
  skipTutorial,
  TUTORIAL_STEP_COUNT,
  TUTORIAL_STEPS,
} from './tutorialLogic';

test('v3.4.2 Tutorial: fresh world starts active at Step 1/6 and progresses cleanly through all 6 steps with single-claim rewards', () => {
  let state = createNewWorldTutorialState();
  assert.equal(state.status, 'active');
  assert.equal(state.currentStepIndex, 0);
  assert.equal(TUTORIAL_STEP_COUNT, 6);
  assert.equal(getCurrentTutorialStep(state)?.id, 'move_dash');

  // Step 1: move_dash
  let res = advanceTutorialByAction(state, { type: 'dash_or_move_jump', didDash: true });
  assert.equal(res.changed, true);
  assert.equal(res.completedStep?.id, 'move_dash');
  assert.ok(res.rewardToGrant && res.rewardToGrant.xp === 20);
  assert.equal(res.isReplayWithoutReward, false);
  state = res.nextState;
  assert.equal(state.currentStepIndex, 1);

  // Step 2: gather_basic (requires 3 blocks)
  res = advanceTutorialByAction(state, { type: 'gather_block', itemId: 'dirt', count: 1 });
  assert.equal(res.changed, true);
  assert.equal(res.completedStep, null);
  assert.equal(res.nextState.stepProgress, 1);
  state = res.nextState;

  res = advanceTutorialByAction(state, { type: 'gather_block', itemId: 'stone', count: 2 });
  assert.equal(res.completedStep?.id, 'gather_basic');
  assert.ok(res.rewardToGrant && res.rewardToGrant.xp === 25);
  state = res.nextState;
  assert.equal(state.currentStepIndex, 2);

  // Step 3: craft_station
  res = advanceTutorialByAction(state, { type: 'craft_or_place_station', itemId: 'workbench' });
  assert.equal(res.completedStep?.id, 'craft_station');
  assert.equal(res.rewardToGrant?.copper, 50);
  state = res.nextState;
  assert.equal(state.currentStepIndex, 3);

  // Step 4: combat_magic
  res = advanceTutorialByAction(state, { type: 'attack_or_cast_spell' });
  assert.equal(res.completedStep?.id, 'combat_magic');
  assert.equal(res.rewardToGrant?.items?.[0]?.itemId, 'arrow_fire');
  state = res.nextState;
  assert.equal(state.currentStepIndex, 4);

  // Step 5: inventory_tools
  res = advanceTutorialByAction(state, { type: 'open_inventory' });
  assert.equal(res.completedStep?.id, 'inventory_tools');
  state = res.nextState;
  assert.equal(state.currentStepIndex, 5);

  // Step 6: codex_journal -> completes entire tutorial
  res = advanceTutorialByAction(state, { type: 'open_codex_or_journal' });
  assert.equal(res.completedStep?.id, 'codex_journal');
  assert.equal(res.justFinishedAll, true);
  assert.equal(res.rewardToGrant?.copper, 100);
  state = res.nextState;
  assert.equal(state.status, 'completed');
  assert.equal(state.rewardsClaimedStepIds.length, 6);
  assert.equal(getTutorialStatusSummaryLabel(state), 'Tamamlandı (6/6)');

  // Anti-exploit replay: restarting from Quest Journal replays steps 1..6 with ZERO duplicate rewards!
  let replayed = restartTutorial(state);
  assert.equal(replayed.status, 'active');
  assert.equal(replayed.currentStepIndex, 0);
  assert.equal(replayed.isReplay, true);
  assert.equal(replayed.rewardsClaimedStepIds.length, 6);

  const replayStep1 = advanceTutorialByAction(replayed, { type: 'dash_or_move_jump', didDash: true });
  assert.equal(replayStep1.completedStep?.id, 'move_dash');
  assert.equal(replayStep1.rewardToGrant, null, 'Replayed step MUST NOT grant duplicate rewards');
  assert.equal(replayStep1.isReplayWithoutReward, true);
});

test('v3.4.2 Tutorial: skipCurrentTutorialStep, skipTutorial, and legacy save normalization protect existing players', () => {
  let state = createNewWorldTutorialState();

  // Skipping Step 1 advances to Step 2 without claiming Step 1 reward
  state = skipCurrentTutorialStep(state);
  assert.equal(state.status, 'active');
  assert.equal(state.currentStepIndex, 1);
  assert.equal(state.rewardsClaimedStepIds.length, 0);

  // Skipping entire tutorial closes it cleanly
  state = skipTutorial(state);
  assert.equal(state.status, 'skipped');
  assert.equal(getCurrentTutorialStep(state), null);
  assert.equal(getTutorialStatusSummaryLabel(state), 'Atlandı');

  // Restarting after skipping lets the player earn unclaimed rewards once
  state = restartTutorial(state);
  assert.equal(state.status, 'active');
  assert.equal(state.currentStepIndex, 0);
  const firstRunAfterSkip = advanceTutorialByAction(state, {
    type: 'dash_or_move_jump',
    didDash: true,
  });
  assert.ok(firstRunAfterSkip.rewardToGrant, 'Unclaimed step reward should still be granted once');
  assert.deepEqual(firstRunAfterSkip.nextState.rewardsClaimedStepIds, [TUTORIAL_STEPS[0].id]);

  // Legacy saves (without tutorial field) MUST normalize strictly to 'skipped'
  const legacyNormalized = normalizeTutorialState(undefined, { isLegacySave: true });
  assert.deepEqual(legacyNormalized, createLegacySkippedTutorialState());
  assert.equal(legacyNormalized.status, 'skipped');
});
