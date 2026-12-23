import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearFloatingTextPool,
  computeFloatingTextScale,
  countActiveFloatingTexts,
  createFloatingTextPoolState,
  FLOATING_TEXT_POOL_CAPACITY,
  spawnFloatingTextSlot,
  stepFloatingTextPool,
} from './floatingTextLogic';

test('FloatingTextPool enforces fixed 24-slot capacity and evicts oldest slots cleanly on overflow', () => {
  const pool = createFloatingTextPoolState();
  assert.equal(pool.capacity, 24);
  assert.equal(FLOATING_TEXT_POOL_CAPACITY, 24);

  for (let i = 0; i < 40; i += 1) {
    spawnFloatingTextSlot(pool, {
      x: 100 + i,
      y: 200,
      text: `-${i + 1}`,
      color: '#ffffff',
      kind: 'damage',
    });
    stepFloatingTextPool(pool, 0.01);
  }

  assert.equal(countActiveFloatingTexts(pool), 24);
  assert.ok(pool.slots.length === 24);
});

test('FloatingTextPool simulates parabolic trajectory with horizontal scatter, upward peak, gravity, and micro-bounce', () => {
  const pool = createFloatingTextPoolState();
  const slot = spawnFloatingTextSlot(pool, {
    x: 320,
    y: 180,
    text: '-42',
    color: '#fbbf24',
    kind: 'damage',
    vxOverride: 28,
  });

  assert.ok(slot.vy < 0);
  assert.equal(slot.vx, 28);

  // After 0.1s it should rise above originY and drift horizontally
  stepFloatingTextPool(pool, 0.1);
  assert.ok(slot.y < 180);
  assert.ok(slot.x > 320);

  // Advance until gravity pulls it down and triggers the soft micro-bounce
  for (let i = 0; i < 12; i += 1) {
    stepFloatingTextPool(pool, 0.06);
  }
  assert.equal(slot.bounced, true);
});

test('computeFloatingTextScale delivers 1.35x crit pop-in vs 1.12x normal pop-in and expires cleanly after ttlSec', () => {
  const critPeak = computeFloatingTextScale(0.085, 'crit');
  const critSettled = computeFloatingTextScale(0.3, 'crit');
  const dmgPeak = computeFloatingTextScale(0.07, 'damage');
  const dmgSettled = computeFloatingTextScale(0.3, 'damage');

  assert.ok(Math.abs(critPeak - 1.35) < 0.001);
  assert.ok(Math.abs(critSettled - 1.06) < 0.001);
  assert.ok(Math.abs(dmgPeak - 1.12) < 0.001);
  assert.ok(Math.abs(dmgSettled - 1.0) < 0.001);
  assert.ok(critPeak > dmgPeak);

  const pool = createFloatingTextPoolState();
  spawnFloatingTextSlot(pool, {
    x: 10,
    y: 10,
    text: 'KRİTİK! -88',
    color: '#fbbf24',
    kind: 'crit',
  });
  assert.equal(countActiveFloatingTexts(pool), 1);

  for (let i = 0; i < 15; i += 1) {
    stepFloatingTextPool(pool, 0.1);
  }
  assert.equal(countActiveFloatingTexts(pool), 0);

  spawnFloatingTextSlot(pool, { x: 0, y: 0, text: '+20', color: '#4ade80', kind: 'heal' });
  clearFloatingTextPool(pool);
  assert.equal(countActiveFloatingTexts(pool), 0);
});
