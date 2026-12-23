import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearCombatVfxPool,
  COMBAT_VFX_POOL_CAPACITY,
  createCombatVfxPoolState,
  generateLightningBoltPoints,
  spawnCombatVfxInPool,
  stepCombatVfxPool,
} from './combatVfxLogic';

test('generateLightningBoltPoints produces deterministic zigzag vertices anchored strictly at endpoints', () => {
  const ptsA = generateLightningBoltPoints(10, 20, 170, 84, 8, 10, 4242);
  const ptsB = generateLightningBoltPoints(10, 20, 170, 84, 8, 10, 4242);
  const ptsC = generateLightningBoltPoints(10, 20, 170, 84, 8, 10, 9999);

  assert.deepEqual(ptsA, ptsB);
  assert.notDeepEqual(ptsA, ptsC);
  assert.equal(ptsA.length, 9); // 8 segments => 9 points
  assert.deepEqual(ptsA[0], { x: 10, y: 20 });
  assert.deepEqual(ptsA[ptsA.length - 1], { x: 170, y: 84 });

  // Zero jitter produces a clean straight line
  const straight = generateLightningBoltPoints(0, 0, 100, 0, 4, 0, 123);
  for (const pt of straight) {
    assert.equal(pt.y, 0);
  }
});

test('CombatVfxPool enforces fixed 32 capacity, recycles oldest slot on overflow, and expires slots cleanly', () => {
  const pool = createCombatVfxPoolState();
  assert.equal(pool.capacity, COMBAT_VFX_POOL_CAPACITY);
  assert.equal(pool.capacity, 32);
  assert.equal(pool.slots.length, 32);
  assert.equal(pool.activeCount, 0);

  // Fill all 32 slots
  for (let i = 0; i < 32; i += 1) {
    spawnCombatVfxInPool(pool, {
      kind: 'lightning_bolt',
      x1: i * 10,
      y1: 0,
      x2: i * 10 + 40,
      y2: 20,
      color: 0xfacc15,
      durationMs: 200 + i * 10,
    });
  }
  assert.equal(pool.activeCount, 32);
  assert.equal(pool.slots[0].spawnSeq, 1);

  // Spawning 33rd VFX recycles the oldest slot (index 0, spawnSeq 1) without growing array
  const recycled = spawnCombatVfxInPool(pool, {
    kind: 'shockwave_ring',
    x1: 500,
    y1: 300,
    maxRadiusPx: 64,
    color: 0x38bdf8,
    durationMs: 120,
  });
  assert.equal(pool.slots.length, 32);
  assert.equal(pool.activeCount, 32);
  assert.equal(recycled, pool.slots[0]);
  assert.equal(pool.slots[0].kind, 'shockwave_ring');
  assert.equal(pool.slots[0].spawnSeq, 33);

  // Step 120ms -> recycled slot (durationMs=120) expires; 31 remain active
  const remainingAfter120 = stepCombatVfxPool(pool, 120);
  assert.equal(remainingAfter120, 31);
  assert.equal(pool.slots[0].active, false);

  // Step 500ms -> all remaining slots expire cleanly
  const remainingAfterAll = stepCombatVfxPool(pool, 500);
  assert.equal(remainingAfterAll, 0);
  assert.equal(pool.activeCount, 0);

  // Respects lower performance quality budget (e.g. 14)
  for (let i = 0; i < 20; i += 1) {
    spawnCombatVfxInPool(
      pool,
      { kind: 'slash_arc', x1: 0, y1: 0, color: 0xfacc15, durationMs: 250 },
      14
    );
  }
  assert.equal(pool.activeCount, 14);

  clearCombatVfxPool(pool);
  assert.equal(pool.activeCount, 0);
});
