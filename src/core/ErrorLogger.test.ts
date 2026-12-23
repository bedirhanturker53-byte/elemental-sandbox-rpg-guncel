import test from 'node:test';
import assert from 'node:assert/strict';
import { ErrorLogger, MAX_ERROR_LOG_ENTRIES } from './ErrorLogger';

test('ErrorLogger captures Error objects and strings with timestamp, scope, and stack', () => {
  const logger = new ErrorLogger(MAX_ERROR_LOG_ENTRIES);
  const err = new Error('Test patlaması');

  const first = logger.capture('GameScene', err);
  const second = logger.capture('BootScene', 'Doku bulunamadı');

  const entries = logger.getEntries();
  assert.equal(entries.length, 2);
  assert.equal(first.scope, 'GameScene');
  assert.equal(first.message, 'Test patlaması');
  assert.ok(first.stack && first.stack.includes('Test patlaması'));
  assert.ok(!Number.isNaN(Date.parse(first.timestamp)));

  assert.equal(second.scope, 'BootScene');
  assert.equal(second.message, 'Doku bulunamadı');
  assert.equal(second.stack, null);
});

test('ErrorLogger enforces fixed 50-entry ring buffer capacity', () => {
  const logger = new ErrorLogger();

  for (let i = 1; i <= 65; i += 1) {
    logger.capture('Loop', `Hata #${i}`);
  }

  const entries = logger.getEntries();
  assert.equal(entries.length, MAX_ERROR_LOG_ENTRIES);
  assert.equal(entries[0].message, 'Hata #16');
  assert.equal(entries[entries.length - 1].message, 'Hata #65');
});

test('ErrorLogger notifies subscribers, formats for clipboard, and clears cleanly', () => {
  const logger = new ErrorLogger();
  const observedCounts: number[] = [];

  const unsubscribe = logger.subscribe((entries) => {
    observedCounts.push(entries.length);
  });

  logger.capture('DevTools', new Error('Kontrollü hata'));
  const formatted = logger.formatForClipboard();
  assert.ok(formatted.includes('[DevTools] Kontrollü hata'));

  logger.clear();
  assert.equal(logger.getEntries().length, 0);
  assert.equal(logger.formatForClipboard(), 'Kayıtlı hata bulunmuyor.');

  unsubscribe();
  logger.capture('AfterUnsub', 'Görünmemeli');

  assert.deepEqual(observedCounts, [1, 0]);
});
