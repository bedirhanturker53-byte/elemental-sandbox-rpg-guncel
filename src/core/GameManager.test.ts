import test from 'node:test';
import assert from 'node:assert/strict';
import { TypedEventBus, type AppEventMap, type GameState } from './EventBus';
import {
  GameManager,
  SnapshotThrottler,
  UI_SNAPSHOT_MIN_INTERVAL_MS,
} from './GameManager';

test('GameManager manages MENU / PLAYING / PAUSED transitions and emits changes', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const manager = new GameManager(bus, 'PLAYING');
  const transitions: Array<{ previous: GameState; current: GameState }> = [];

  bus.on('game:stateChanged', (payload) => {
    transitions.push(payload);
  });

  assert.equal(manager.getState(), 'PLAYING');
  assert.equal(manager.setState('PLAYING'), false);

  assert.equal(manager.togglePause(), 'PAUSED');
  assert.equal(manager.isPaused(), true);

  assert.equal(manager.togglePause(), 'PLAYING');
  assert.equal(manager.isPlaying(), true);

  assert.equal(manager.openMenu(), true);
  assert.equal(manager.isMenu(), true);
  assert.equal(manager.togglePause(), 'MENU');

  bus.emit('game:requestState', { next: 'PLAYING' });
  assert.equal(manager.getState(), 'PLAYING');

  assert.deepEqual(transitions, [
    { previous: 'PLAYING', current: 'PAUSED' },
    { previous: 'PAUSED', current: 'PLAYING' },
    { previous: 'PLAYING', current: 'MENU' },
    { previous: 'MENU', current: 'PLAYING' },
  ]);

  manager.dispose();
});

test('SnapshotThrottler enforces max 4 snapshots per second (250ms interval)', () => {
  const throttler = new SnapshotThrottler(UI_SNAPSHOT_MIN_INTERVAL_MS);

  assert.equal(throttler.shouldEmit(0), true);
  throttler.markEmitted(0);

  assert.equal(throttler.shouldEmit(16), false);
  assert.equal(throttler.shouldEmit(120), false);
  assert.equal(throttler.shouldEmit(249), false);
  assert.equal(throttler.shouldEmit(250), true);
  throttler.markEmitted(250);

  assert.equal(throttler.shouldEmit(300, true), true);
  assert.equal(throttler.shouldEmit(499), false);
  assert.equal(throttler.shouldEmit(500), true);
});
