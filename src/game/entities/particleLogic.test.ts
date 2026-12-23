import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearParticlePool,
  countActiveParticles,
  createParticlePoolState,
  parseHexColorToInt,
  PARTICLE_POOL_CAPACITY,
  spawnParticleInPool,
  stepParticlePool,
} from './particleLogic';

test('ParticlePool enforces strict 96-slot fixed capacity and recycles oldest slot on overflow', () => {
  const pool = createParticlePoolState();
  assert.equal(pool.capacity, PARTICLE_POOL_CAPACITY);
  assert.equal(PARTICLE_POOL_CAPACITY, 96);
  assert.equal(pool.slots.length, 96);

  // Spawn 96 particles and age them slightly so slot 0 is the oldest
  for (let i = 0; i < 96; i += 1) {
    spawnParticleInPool(pool, {
      x: i,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      color: 0xffffff,
      ttlSec: 2.0,
    });
    if (i === 0) {
      stepParticlePool(pool, 0.05);
    }
  }
  assert.equal(pool.activeCount, 96);
  assert.equal(countActiveParticles(pool), 96);

  // Spawning 104 more particles must NEVER exceed 96 slots or allocate new entries
  const recycledIndex = spawnParticleInPool(pool, {
    x: 999,
    y: 888,
    vx: 10,
    vy: -20,
    size: 3,
    color: 0xf2b749,
    ttlSec: 1.0,
  });
  assert.equal(recycledIndex, 0);
  assert.equal(pool.slots[0].x, 999);
  assert.equal(pool.slots.length, 96);
  assert.equal(pool.activeCount, 96);

  for (let i = 0; i < 103; i += 1) {
    spawnParticleInPool(pool, {
      x: 500 + i,
      y: 200,
      vx: 5,
      vy: -5,
      size: 2,
      color: 0x38bdf8,
      ttlSec: 0.5,
    });
  }
  assert.equal(pool.slots.length, 96);
  assert.equal(pool.activeCount, 96);
  assert.equal(countActiveParticles(pool), 96);
});

test('stepParticlePool applies gravity, drag, alpha decay, and recycles expired particles', () => {
  const pool = createParticlePoolState(8);
  spawnParticleInPool(pool, {
    x: 100,
    y: 100,
    vx: 60,
    vy: -40,
    size: 3,
    color: 0xff7b29,
    ttlSec: 0.25,
    gravity: 200,
    drag: 2,
    alpha: 1,
  });

  // Step 0.1s: still alive, moved, gravity pulled vy down, alpha decayed
  const activeMid = stepParticlePool(pool, 0.1);
  assert.equal(activeMid, 1);
  assert.ok(pool.slots[0].x > 100);
  assert.ok(pool.slots[0].vy > -40);
  assert.ok(pool.slots[0].alpha < 1 && pool.slots[0].alpha > 0);

  // Step another 0.2s (total 0.3s > 0.25s TTL): particle expires cleanly
  const activeEnd = stepParticlePool(pool, 0.1);
  const activeFinal = stepParticlePool(pool, 0.1);
  assert.equal(activeEnd, 1);
  assert.equal(activeFinal, 0);
  assert.equal(pool.slots[0].active, false);
  assert.equal(pool.activeCount, 0);

  clearParticlePool(pool);
  assert.equal(countActiveParticles(pool), 0);
});

test('parseHexColorToInt parses valid #rrggbb hex strings and falls back safely', () => {
  assert.equal(parseHexColorToInt('#f2b749'), 0xf2b749);
  assert.equal(parseHexColorToInt('38bdf8'), 0x38bdf8);
  assert.equal(parseHexColorToInt('invalid', 0x123456), 0x123456);
});
