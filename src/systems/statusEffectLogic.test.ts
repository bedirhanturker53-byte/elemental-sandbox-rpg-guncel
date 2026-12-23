import assert from 'node:assert/strict';
import test from 'node:test';
import type { StatusEffectId } from '../data/types';
import {
  applyStatusEffectToList,
  computeStatusMoveSpeedMultiplier,
  scaleBossFrozenDurationMs,
  STATUS_CHILLED_SPEED_MULTIPLIER,
  STATUS_DOT_TICK_MS,
  STATUS_EFFECT_META,
  STATUS_FROZEN_DEFAULT_MS,
  STATUS_SLOW_SPEED_MULTIPLIER,
  STATUS_WET_SPEED_MULTIPLIER,
  stepStatusEffectsList,
} from './statusEffectLogic';
import { StatusEffectManager } from './StatusEffectManager';

const ALL_TEN_STATUS_IDS: readonly StatusEffectId[] = [
  'burning',
  'wet',
  'stunned',
  'knockback',
  'slow',
  'poisoned',
  'shielded',
  'chilled',
  'frozen',
  'shocked',
];

test('All 10 status effects have frozen metadata and apply cleanly without duplicating entries', () => {
  assert.equal(Object.keys(STATUS_EFFECT_META).length, 10);

  const manager = new StatusEffectManager();
  for (const id of ALL_TEN_STATUS_IDS) {
    assert.ok(STATUS_EFFECT_META[id]);
    manager.apply({ id, durationMs: 3000, power: 4 });
  }
  assert.equal(manager.getCount(), 10);
  assert.equal(manager.isStunned(), true);
  assert.equal(manager.isFrozen(), true);
  assert.equal(manager.isImmobilized(), true);
  assert.equal(manager.isShielded(), true);
  assert.equal(manager.has('shocked'), true);

  // Re-applying burning refreshes duration & keeps higher power without adding a duplicate
  manager.apply({ id: 'burning', durationMs: 5000, power: 9 });
  manager.apply({ id: 'burning', durationMs: 2000, power: 3 });
  assert.equal(manager.getCount(), 10);
  const burning = manager.getActive().find((item) => item.id === 'burning');
  assert.ok(burning);
  assert.equal(burning.remainingMs, 5000);
  assert.equal(burning.power, 9);
});

test('Burning and Poisoned emit 1000ms DoT ticks and expire cleanly when remainingMs hits 0', () => {
  let list = applyStatusEffectToList([], {
    id: 'burning',
    durationMs: 3000,
    power: 6,
    sourceId: 'fireball',
  });
  list = applyStatusEffectToList(list, {
    id: 'poisoned',
    durationMs: 2000,
    power: 5,
    sourceId: 'test',
  });

  // Step 500ms -> 0 ticks
  const step1 = stepStatusEffectsList(list, 500);
  assert.equal(step1.ticks.length, 0);
  assert.equal(step1.expired.length, 0);

  // Step another 500ms (total 1000ms) -> 1 burning tick (fire) + 1 poisoned tick (non-fire)
  const step2 = stepStatusEffectsList(step1.next, 500);
  assert.equal(step2.ticks.length, 2);
  const burnTick = step2.ticks.find((t) => t.id === 'burning');
  const poisonTick = step2.ticks.find((t) => t.id === 'poisoned');
  assert.ok(burnTick);
  assert.equal(burnTick.power, 6);
  assert.equal(burnTick.isFireElemental, true);
  assert.ok(poisonTick);
  assert.equal(poisonTick.power, 5);
  assert.equal(poisonTick.isFireElemental, false);

  // Step another 1000ms (total 2000ms) -> poisoned ticks & expires, burning remains at 1000ms
  const step3 = stepStatusEffectsList(step2.next, STATUS_DOT_TICK_MS);
  assert.equal(step3.ticks.length, 2);
  assert.deepEqual(step3.expired, ['poisoned']);
  assert.equal(step3.next.length, 1);
  assert.equal(step3.next[0]?.id, 'burning');
  assert.equal(step3.next[0]?.remainingMs, 1000);

  // Step final 1000ms (total 3000ms) -> burning ticks & expires cleanly
  const step4 = stepStatusEffectsList(step3.next, STATUS_DOT_TICK_MS);
  assert.equal(step4.ticks.length, 1);
  assert.deepEqual(step4.expired, ['burning']);
  assert.equal(step4.next.length, 0);
});

test('Movement speed multipliers stack wet (0.85) and slow (0.65) and clear cleanly on expiry', () => {
  const manager = new StatusEffectManager();
  assert.equal(manager.getMoveSpeedMultiplier(), 1);

  manager.apply({ id: 'wet', durationMs: 2000 });
  assert.equal(manager.getMoveSpeedMultiplier(), STATUS_WET_SPEED_MULTIPLIER);

  manager.apply({ id: 'slow', durationMs: 4000 });
  assert.equal(
    manager.getMoveSpeedMultiplier(),
    Number((STATUS_WET_SPEED_MULTIPLIER * STATUS_SLOW_SPEED_MULTIPLIER).toFixed(4))
  );

  // World tags include both active effects
  const tags = manager.formatWorldTags();
  assert.ok(tags.includes('[Islak'));
  assert.ok(tags.includes('[Yavaş'));

  // After 2100ms, wet expires and only slow remains
  manager.update(2100);
  assert.equal(manager.has('wet'), false);
  assert.equal(manager.has('slow'), true);
  assert.equal(manager.getMoveSpeedMultiplier(), STATUS_SLOW_SPEED_MULTIPLIER);

  // Clear resets everything
  manager.clear();
  assert.equal(manager.getCount(), 0);
  assert.equal(computeStatusMoveSpeedMultiplier(manager.getActive()), 1);
  assert.equal(manager.formatWorldTags(), '');
});

test('v1.6.0 chilled reduces speed by 25%, frozen immobilizes (0x speed), and boss freeze scales 40% shorter', () => {
  const manager = new StatusEffectManager();
  manager.apply({ id: 'chilled', durationMs: 3000 });
  assert.equal(manager.getMoveSpeedMultiplier(), STATUS_CHILLED_SPEED_MULTIPLIER);
  assert.equal(manager.isFrozen(), false);
  assert.equal(manager.isImmobilized(), false);

  manager.apply({ id: 'frozen', durationMs: STATUS_FROZEN_DEFAULT_MS });
  assert.equal(manager.isFrozen(), true);
  assert.equal(manager.isImmobilized(), true);
  assert.equal(manager.getMoveSpeedMultiplier(), 0);

  assert.equal(scaleBossFrozenDurationMs(STATUS_FROZEN_DEFAULT_MS), 780);
});
