import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { PRNG } from './PRNG';
import {
  computeOrganicBiomeBoundaryOffset,
  generateClusteredTreePositions,
  resolveFrostStratifiedBlock,
} from './worldNaturalnessLogic';

describe('worldNaturalnessLogic (v2.8.0)', () => {
  it('computeOrganicBiomeBoundaryOffset returns 0 at surface, curves smoothly underground within [-28, 28], and is deterministic', () => {
    assert.equal(computeOrganicBiomeBoundaryOffset(0, 12345), 0);
    assert.equal(computeOrganicBiomeBoundaryOffset(-12, 12345), 0);
    assert.equal(computeOrganicBiomeBoundaryOffset(Number.NaN, 12345), 0);

    const offsetsA: number[] = [];
    const offsetsB: number[] = [];
    let minVal = Infinity;
    let maxVal = -Infinity;
    let maxStepDelta = 0;

    for (let depth = 1; depth <= 220; depth += 1) {
      const a = computeOrganicBiomeBoundaryOffset(depth, 7711);
      const b = computeOrganicBiomeBoundaryOffset(depth, 7711);
      assert.equal(a, b, `Expected determinism at depth=${depth}`);
      assert.ok(a >= -28 && a <= 28, `Offset ${a} out of [-28, 28] at depth=${depth}`);

      if (offsetsA.length > 0) {
        const delta = Math.abs(a - offsetsA[offsetsA.length - 1]);
        if (delta > maxStepDelta) maxStepDelta = delta;
      }
      offsetsA.push(a);
      offsetsB.push(computeOrganicBiomeBoundaryOffset(depth, 99881));
      if (a < minVal) minVal = a;
      if (a > maxVal) maxVal = a;
    }

    assert.ok(
      maxVal - minVal >= 16,
      `Expected meaningful underground horizontal curvature (>=16 tiles span), got ${maxVal - minVal} (${minVal}..${maxVal})`
    );
    assert.ok(
      maxStepDelta <= 4,
      `Expected smooth geological slope (step delta <= 4 tiles/row), got ${maxStepDelta}`
    );
    assert.notDeepEqual(offsetsA, offsetsB, 'Distinct boundary seeds must produce distinct curves');
  });

  it('resolveFrostStratifiedBlock enforces 3 clean Frost Glacier geological strata without salt-and-pepper stone noise', () => {
    // Stratum 1 (0..24): purely Snow & packed Ice (zero DEEP_STONE / STONE)
    let stratum1Snow = 0;
    let stratum1Ice = 0;
    for (let d = 0; d <= 24; d += 1) {
      for (let step = -10; step <= 10; step += 1) {
        const block = resolveFrostStratifiedBlock(d, step / 10);
        assert.ok(
          block === BLOCK_ID.SNOW_BLOCK || block === BLOCK_ID.ICE_BLOCK,
          `Stratum 1 (depth=${d}) must only yield SNOW_BLOCK or ICE_BLOCK, got ${block}`
        );
        if (block === BLOCK_ID.SNOW_BLOCK) stratum1Snow += 1;
        if (block === BLOCK_ID.ICE_BLOCK) stratum1Ice += 1;
      }
    }
    assert.ok(stratum1Snow > 0 && stratum1Ice > 0, 'Stratum 1 should blend snow into packed ice');

    // Stratum 2 (25..95): dominant pure ICE_BLOCK (>= 75% across uniform noise samples)
    let stratum2Total = 0;
    let stratum2Ice = 0;
    let stratum2Stone = 0;
    for (let d = 25; d <= 95; d += 1) {
      for (let step = -10; step <= 10; step += 1) {
        const block = resolveFrostStratifiedBlock(d, step / 10);
        stratum2Total += 1;
        if (block === BLOCK_ID.ICE_BLOCK) stratum2Ice += 1;
        if (block === BLOCK_ID.DEEP_STONE) stratum2Stone += 1;
      }
    }
    const iceRatio = stratum2Ice / stratum2Total;
    assert.ok(
      iceRatio >= 0.75,
      `Stratum 2 must be overwhelmingly pure ICE_BLOCK (>=75%), got ${(iceRatio * 100).toFixed(1)}%`
    );
    assert.ok(stratum2Stone > 0, 'Stratum 2 should retain subtle frozen stone veins');

    // Stratum 3 (96..160): dominant DEEP_STONE interwoven with ICE_BLOCK bands
    let stratum3Total = 0;
    let stratum3Stone = 0;
    let stratum3Ice = 0;
    for (let d = 96; d <= 160; d += 1) {
      for (let step = -10; step <= 10; step += 1) {
        const block = resolveFrostStratifiedBlock(d, step / 10);
        stratum3Total += 1;
        assert.ok(
          block === BLOCK_ID.DEEP_STONE || block === BLOCK_ID.ICE_BLOCK,
          `Stratum 3 (depth=${d}) must only yield DEEP_STONE or ICE_BLOCK, got ${block}`
        );
        if (block === BLOCK_ID.DEEP_STONE) stratum3Stone += 1;
        if (block === BLOCK_ID.ICE_BLOCK) stratum3Ice += 1;
      }
    }
    const stoneRatio = stratum3Stone / stratum3Total;
    assert.ok(
      stoneRatio >= 0.55,
      `Stratum 3 must be dominant DEEP_STONE (>=55%), got ${(stoneRatio * 100).toFixed(1)}%`
    );
    assert.ok(stratum3Ice > 0, 'Stratum 3 should contain glacial ice veins');
  });

  it('generateClusteredTreePositions creates deterministic 2-4 tree groves separated by open clearings and varied canopies', () => {
    const runA = generateClusteredTreePositions(20, 320, new PRNG(202801));
    const runB = generateClusteredTreePositions(20, 320, new PRNG(202801));
    assert.deepEqual(runA, runB, 'Tree grove generation must be deterministic');
    assert.ok(runA.length >= 12, `Expected at least 12 trees across 300-tile span, got ${runA.length}`);

    let intraGroveGaps = 0;
    let clearingGaps = 0;
    const heights = new Set<number>();
    const variants = new Set<number>();

    for (let i = 0; i < runA.length; i += 1) {
      const p = runA[i];
      assert.ok(p.x >= 20 && p.x <= 320, `Placement x=${p.x} out of range`);
      assert.ok(p.height >= 5 && p.height <= 9, `Height ${p.height} out of default 5..9 range`);
      assert.ok(p.canopyVariant === 0 || p.canopyVariant === 1 || p.canopyVariant === 2);
      heights.add(p.height);
      variants.add(p.canopyVariant);

      if (i > 0) {
        const gap = p.x - runA[i - 1].x;
        assert.ok(gap >= 4, `Trees must not overlap (gap=${gap})`);
        if (p.clusterIndex === runA[i - 1].clusterIndex) {
          assert.ok(gap >= 4 && gap <= 7, `Intra-grove gap should be 4..7, got ${gap}`);
          intraGroveGaps += 1;
        } else {
          assert.ok(gap >= 13 && gap <= 25, `Inter-grove clearing should be 13..25, got ${gap}`);
          clearingGaps += 1;
        }
      }
    }

    assert.ok(intraGroveGaps >= 5, `Expected multiple tight intra-grove spacings, got ${intraGroveGaps}`);
    assert.ok(clearingGaps >= 3, `Expected multiple open meadow clearings, got ${clearingGaps}`);
    assert.ok(heights.size >= 3, `Expected varied tree heights, got ${heights.size}`);
    assert.ok(variants.size >= 2, `Expected varied canopy variants, got ${variants.size}`);
    assert.deepEqual(generateClusteredTreePositions(50, 20, new PRNG(1)), []);
  });
});
