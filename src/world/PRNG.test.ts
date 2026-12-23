import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createNoise2D, fbm2D, noise2D, normalizeSeed, PRNG } from './PRNG';

describe('PRNG and deterministic 2D noise', () => {
  it('produces identical float, int, and fork sequences for the same seed', () => {
    const a = new PRNG(133742);
    const b = new PRNG(133742);

    for (let i = 0; i < 64; i += 1) {
      assert.equal(a.nextFloat(), b.nextFloat());
    }

    for (let i = 0; i < 64; i += 1) {
      assert.equal(a.nextInt(-25, 25), b.nextInt(-25, 25));
    }

    const forkA = a.fork('underground_caves');
    const forkB = b.fork('underground_caves');
    assert.equal(forkA.seed, forkB.seed);
    for (let i = 0; i < 32; i += 1) {
      assert.equal(forkA.nextUint32(), forkB.nextUint32());
    }
  });

  it('produces distinct sequences for different seeds and salts', () => {
    const a = new PRNG(1001);
    const b = new PRNG(1002);

    const seqA = Array.from({ length: 16 }, () => a.nextUint32());
    const seqB = Array.from({ length: 16 }, () => b.nextUint32());
    assert.notDeepEqual(seqA, seqB);

    const forkSky = a.fork('sky');
    const forkLava = a.fork('lava');
    assert.notEqual(forkSky.seed, forkLava.seed);
  });

  it('keeps nextFloat in [0, 1) and nextInt strictly within [min, max]', () => {
    const rng = new PRNG(normalizeSeed(-99999));
    for (let i = 0; i < 500; i += 1) {
      const f = rng.nextFloat();
      assert.ok(f >= 0 && f < 1, `Expected float in [0, 1), got ${f}`);

      const n = rng.nextInt(5, 12);
      assert.ok(Number.isInteger(n) && n >= 5 && n <= 12, `Expected int in [5, 12], got ${n}`);
    }

    assert.equal(rng.nextInt(7, 7), 7);
  });

  it('produces deterministic noise2D, fbm2D, and Noise2D outputs in [-1, 1]', () => {
    const sampleA = noise2D(12.34, 56.78, 4242);
    const sampleB = noise2D(12.34, 56.78, 4242);
    const sampleOther = noise2D(12.34, 56.78, 9999);
    assert.equal(sampleA, sampleB);
    assert.notEqual(sampleA, sampleOther);
    assert.ok(sampleA >= -1 && sampleA <= 1);

    const fbmA = fbm2D(4.5, 9.25, 4242, 4);
    const fbmB = fbm2D(4.5, 9.25, 4242, 4);
    assert.equal(fbmA, fbmB);
    assert.ok(fbmA >= -1 && fbmA <= 1);

    const n1 = createNoise2D(777);
    const n2 = createNoise2D(777);
    const n3 = createNoise2D(778);

    for (let i = 0; i < 20; i += 1) {
      const x = i * 0.37;
      const y = i * 0.61;
      const v1 = n1.fbm(x, y, 3);
      const v2 = n2.fbm(x, y, 3);
      assert.equal(v1, v2);
      assert.ok(v1 >= -1 && v1 <= 1);
    }

    assert.notEqual(n1.sample(3.2, 7.4), n3.sample(3.2, 7.4));
  });
});
