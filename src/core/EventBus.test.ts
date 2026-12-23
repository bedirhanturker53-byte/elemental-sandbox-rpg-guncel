import test from 'node:test';
import assert from 'node:assert/strict';
import { TypedEventBus, type AppEventMap } from './EventBus';

test('TypedEventBus delivers typed payloads and supports unsubscribe', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const received: string[] = [];

  const off = bus.on('scene:ready', ({ sceneKey }) => {
    received.push(sceneKey);
  });

  bus.emit('scene:ready', { sceneKey: 'BootScene' });
  off();
  bus.emit('scene:ready', { sceneKey: 'GameScene' });

  assert.deepEqual(received, ['BootScene']);
  assert.equal(bus.listenerCount('scene:ready'), 0);
});

test('TypedEventBus once fires a single time and cleans up listener', () => {
  const bus = new TypedEventBus<AppEventMap>();
  let calls = 0;

  bus.once('game:resetPlayer', () => {
    calls += 1;
  });

  bus.emit('game:resetPlayer', undefined);
  bus.emit('game:resetPlayer', undefined);

  assert.equal(calls, 1);
  assert.equal(bus.listenerCount('game:resetPlayer'), 0);
});

test('TypedEventBus safely handles unsubscribing inside an emit loop', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const log: string[] = [];

  let offFirst: () => void = () => {};
  offFirst = bus.on('game:togglePause', () => {
    log.push('first');
    offFirst();
  });
  bus.on('game:togglePause', () => {
    log.push('second');
  });

  bus.emit('game:togglePause', undefined);
  bus.emit('game:togglePause', undefined);

  assert.deepEqual(log, ['first', 'second', 'second']);
});
