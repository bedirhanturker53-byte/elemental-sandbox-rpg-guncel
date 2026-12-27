import assert from 'node:assert/strict';
import test from 'node:test';
import { ART_TEXTURE_KEYS } from './ArtPalette';
import { getModernVfxSvgRecipes } from './ModernVfxRecipes';
import {
  computeSvgBakeDimensions,
  createBakeQueueState,
  DEFAULT_SVG_BAKE_SCALE,
  encodeSvgDataUri,
  enqueueBakeKey,
  markBakeSettled,
  MAX_SVG_BAKE_DIMENSION_PX,
  popBakeBatch,
  resolveTextureDisplayScale,
  validateSvgMarkup,
  type SvgTextureRecipe,
} from './svgTextureLogic';

test('v5.0.0 validateSvgMarkup accepts self-contained SVG and rejects malformed, external URLs, and scripts', () => {
  const ok = validateSvgMarkup(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#0e1118"/></svg>'
  );
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);

  const missingViewBox = validateSvgMarkup('<svg><circle cx="5" cy="5" r="4"/></svg>');
  assert.equal(missingViewBox.valid, false);
  assert.ok(missingViewBox.errors.some((e) => e.includes('viewBox')));

  const externalUrl = validateSvgMarkup(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><image href="https://example.com/a.png"/></svg>'
  );
  assert.equal(externalUrl.valid, false);
  assert.ok(externalUrl.errors.some((e) => e.includes('external URL')));

  const scriptSvg = validateSvgMarkup(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><script>alert(1)</script></svg>'
  );
  assert.equal(scriptSvg.valid, false);
  assert.ok(scriptSvg.errors.some((e) => e.includes('script')));
});

test('v5.0.0 encodeSvgDataUri encodes inline SVG into UTF-8 data URI without external references', () => {
  const uri = encodeSvgDataUri(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0 L10 10"/></svg>'
  );
  assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.ok(decodeURIComponent(uri).includes('viewBox="0 0 10 10"'));
});

test('v5.0.0 computeSvgBakeDimensions scales at 2x by default and clamps safely to WebGL max bounds', () => {
  const std = computeSvgBakeDimensions(64, 48);
  assert.equal(std.pixelWidth, 64 * DEFAULT_SVG_BAKE_SCALE);
  assert.equal(std.pixelHeight, 48 * DEFAULT_SVG_BAKE_SCALE);
  assert.equal(std.effectiveScale, DEFAULT_SVG_BAKE_SCALE);

  const huge = computeSvgBakeDimensions(800, 400, 3);
  assert.equal(huge.pixelWidth, MAX_SVG_BAKE_DIMENSION_PX);
  assert.ok(huge.pixelHeight <= MAX_SVG_BAKE_DIMENSION_PX);
  assert.ok(huge.effectiveScale < 3);

  assert.equal(resolveTextureDisplayScale(64, 128), 0.5);
  assert.equal(resolveTextureDisplayScale(0, 128), 1);
});

test('v5.0.0 frame-budgeted SVG bake queue deduplicates keys, pops batches, and tracks ready/fallback settlement', () => {
  let q = createBakeQueueState();
  q = enqueueBakeKey(q, 'tex_a');
  q = enqueueBakeKey(q, 'tex_b');
  q = enqueueBakeKey(q, 'tex_c');
  q = enqueueBakeKey(q, 'tex_b'); // duplicate ignored
  assert.equal(q.totalEnqueued, 3);
  assert.deepEqual(q.pendingKeys, ['tex_a', 'tex_b', 'tex_c']);

  const first = popBakeBatch(q, 2);
  assert.deepEqual(first.batch, ['tex_a', 'tex_b']);
  assert.equal(first.nextState.statusByKey.get('tex_a'), 'decoding');
  assert.equal(first.nextState.statusByKey.get('tex_b'), 'decoding');
  assert.deepEqual(first.nextState.pendingKeys, ['tex_c']);

  let settled = markBakeSettled(first.nextState, 'tex_a', 'ready');
  settled = markBakeSettled(settled, 'tex_b', 'fallback');
  assert.equal(settled.completedCount, 1);
  assert.equal(settled.fallbackCount, 1);
  assert.equal(settled.statusByKey.get('tex_a'), 'ready');
  assert.equal(settled.statusByKey.get('tex_b'), 'fallback');

  // Re-enqueuing an already-tracked key is a no-op
  const afterDup = enqueueBakeKey(settled, 'tex_a');
  assert.equal(afterDup.totalEnqueued, 3);
});

test('v5.1.0 ALL registered Modern VFX SVG recipes are valid, unique, and 100% local', () => {
  const allRecipes: SvgTextureRecipe[] = [...getModernVfxSvgRecipes()];

  assert.ok(allRecipes.length >= 7, `Expected at least 7 Modern VFX SVG recipes, got ${allRecipes.length}`);

  const seenKeys = new Set<string>();
  for (const recipe of allRecipes) {
    assert.ok(recipe.key.length > 0, 'Recipe key must be non-empty');
    assert.ok(!seenKeys.has(recipe.key), `Duplicate SVG recipe key: ${recipe.key}`);
    seenKeys.add(recipe.key);

    assert.ok(recipe.width >= 4 && recipe.height >= 4, `Invalid logical size for ${recipe.key}`);
    const dims = computeSvgBakeDimensions(recipe.width, recipe.height, recipe.scale);
    assert.ok(
      dims.pixelWidth <= MAX_SVG_BAKE_DIMENSION_PX && dims.pixelHeight <= MAX_SVG_BAKE_DIMENSION_PX,
      `Baked dimensions out of bounds for ${recipe.key}`
    );

    const validation = validateSvgMarkup(recipe.svgMarkup);
    assert.equal(
      validation.valid,
      true,
      `SVG validation failed for ${recipe.key}: ${validation.errors.join('; ')}`
    );
  }

  // Every ART_TEXTURE_KEYS constant has a backing recipe
  for (const expectedKey of Object.values(ART_TEXTURE_KEYS)) {
    assert.ok(
      seenKeys.has(expectedKey),
      `ART_TEXTURE_KEYS entry '${expectedKey}' has no registered SVG recipe`
    );
  }
});
