import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampTileXToActiveBounds,
  getActiveWorldBounds,
  getBossProgressionRank,
  getV8WorldSpec,
  isTileWithinActiveBounds,
  normalizeWorldPlayableBounds,
  OUTER_REALM_BARRIER_NOTICE,
  OUTER_REALMS_UNLOCKED_NOTICE,
  resolveDefaultOuterRealmsState,
  shouldUnlockOuterRealms,
  WORLD_V8_SPECS,
} from './worldBarrierLogic';

test('v4.2.0 WORLD_V8_SPECS defines exact 2x outer-wing dimensions and centered inner bounds for small/medium/large worlds', () => {
  assert.deepEqual(getV8WorldSpec('small'), {
    width: 1600,
    height: 300,
    innerMinX: 400,
    innerMaxX: 1200,
  });
  assert.deepEqual(getV8WorldSpec('medium'), {
    width: 2400,
    height: 500,
    innerMinX: 600,
    innerMaxX: 1800,
  });
  assert.deepEqual(getV8WorldSpec('large'), {
    width: 3200,
    height: 650,
    innerMinX: 800,
    innerMaxX: 2400,
  });

  // Inner span is exactly half of total v8 world width (left wing = 25%, inner = 50%, right wing = 25%)
  for (const spec of Object.values(WORLD_V8_SPECS)) {
    assert.equal(spec.innerMaxX - spec.innerMinX, spec.width / 2);
    assert.equal(spec.innerMinX, spec.width / 4);
    assert.equal(spec.width - spec.innerMaxX, spec.width / 4);
  }
});

test('v4.2.0 shouldUnlockOuterRealms triggers on 5th Boss (earth_guardian) and higher bosses, but NOT earlier bosses', () => {
  assert.equal(getBossProgressionRank('ancient_root_guardian'), 1);
  assert.equal(getBossProgressionRank('air_guardian'), 2);
  assert.equal(getBossProgressionRank('water_guardian'), 3);
  assert.equal(getBossProgressionRank('fire_guardian'), 4);
  assert.equal(getBossProgressionRank('earth_guardian'), 5);
  assert.equal(getBossProgressionRank('lord_of_ancient_balance'), 12);
  assert.equal(getBossProgressionRank('unknown_boss'), 0);

  // Bosses #1..#4 must NOT unlock the Ancient Boundary Barriers
  assert.equal(shouldUnlockOuterRealms('ancient_root_guardian'), false);
  assert.equal(shouldUnlockOuterRealms('air_guardian'), false);
  assert.equal(shouldUnlockOuterRealms('water_guardian'), false);
  assert.equal(shouldUnlockOuterRealms('fire_guardian'), false);
  assert.equal(shouldUnlockOuterRealms('unknown_boss'), false);

  // Boss #5 (Toprak Muhafızı) and Bosses #6..#12 MUST unlock the barriers
  assert.equal(shouldUnlockOuterRealms('earth_guardian'), true);
  assert.equal(shouldUnlockOuterRealms('frost_lord'), true);
  assert.equal(shouldUnlockOuterRealms('storm_titan'), true);
  assert.equal(shouldUnlockOuterRealms('lord_of_ancient_balance'), true);
});

test('v4.2.0 getActiveWorldBounds restricts locked v8 worlds to inner bounds and expands to full 2x width when unlocked', () => {
  const locked = getActiveWorldBounds(2400, 600, 1800, false);
  assert.deepEqual(locked, {
    minTileX: 600,
    maxTileX: 1800,
    widthTiles: 1200,
    isLocked: true,
  });

  // Tile containment & clamping while locked
  assert.equal(isTileWithinActiveBounds(599, locked), false);
  assert.equal(isTileWithinActiveBounds(600, locked), true);
  assert.equal(isTileWithinActiveBounds(1799, locked), true);
  assert.equal(isTileWithinActiveBounds(1800, locked), false);
  assert.equal(clampTileXToActiveBounds(120, locked), 600);
  assert.equal(clampTileXToActiveBounds(2300, locked), 1799);
  assert.equal(clampTileXToActiveBounds(1200, locked), 1200);

  // Unlocked expands seamlessly to full [0, 2400)
  const unlocked = getActiveWorldBounds(2400, 600, 1800, true);
  assert.deepEqual(unlocked, {
    minTileX: 0,
    maxTileX: 2400,
    widthTiles: 2400,
    isLocked: false,
  });
  assert.equal(isTileWithinActiveBounds(0, unlocked), true);
  assert.equal(isTileWithinActiveBounds(2399, unlocked), true);
  assert.equal(clampTileXToActiveBounds(2500, unlocked), 2399);
});

test('v4.2.0 resolveDefaultOuterRealmsState locks v8 worlds by default and keeps legacy v2..v7 worlds unlocked full-width', () => {
  const v8Small = resolveDefaultOuterRealmsState(8, 1600, 'small');
  assert.equal(v8Small.outerRealmsUnlocked, false);
  assert.deepEqual(v8Small.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });

  const v8Medium = resolveDefaultOuterRealmsState(8, 2400, 'medium');
  assert.equal(v8Medium.outerRealmsUnlocked, false);
  assert.deepEqual(v8Medium.worldPlayableBounds, { innerMinX: 600, innerMaxX: 1800 });

  for (const legacyVer of [2, 3, 4, 5, 6, 7]) {
    const legacy = resolveDefaultOuterRealmsState(legacyVer, 1200, 'small');
    assert.equal(legacy.outerRealmsUnlocked, true, `v${legacyVer} must default to unlocked`);
    assert.deepEqual(legacy.worldPlayableBounds, { innerMinX: 0, innerMaxX: 1200 });
  }

  // Normalizer safely clamps corrupt bounds
  assert.deepEqual(normalizeWorldPlayableBounds(1600, null), { innerMinX: 0, innerMaxX: 1600 });
  assert.deepEqual(normalizeWorldPlayableBounds(1600, { innerMinX: -50, innerMaxX: 9999 }), {
    innerMinX: 0,
    innerMaxX: 1600,
  });
  assert.ok(OUTER_REALM_BARRIER_NOTICE.includes('Toprak Muhafızı'));
  assert.ok(OUTER_REALMS_UNLOCKED_NOTICE.includes('Astral Hiçlik'));
});
