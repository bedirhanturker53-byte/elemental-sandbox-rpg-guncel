import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IOS_DELAYED_RESIZE_MS,
  isWebGLFramebufferError,
  PHASER_FALLBACK_VIEWPORT_HEIGHT,
  PHASER_FALLBACK_VIEWPORT_WIDTH,
  PHASER_MIN_VIEWPORT_HEIGHT,
  PHASER_MIN_VIEWPORT_WIDTH,
  resolveSafePhaserViewport,
  resolveVisualViewportSize,
} from './phaserViewportLogic';

test('resolveSafePhaserViewport never produces zero or negative dimensions when iframe/container starts collapsed', () => {
  const collapsed = resolveSafePhaserViewport(0, 0, 0, 0);
  assert.equal(collapsed.width, PHASER_FALLBACK_VIEWPORT_WIDTH);
  assert.equal(collapsed.height, PHASER_FALLBACK_VIEWPORT_HEIGHT);
  assert.equal(collapsed.minWidth, PHASER_MIN_VIEWPORT_WIDTH);
  assert.equal(collapsed.minHeight, PHASER_MIN_VIEWPORT_HEIGHT);

  const partialCollapsed = resolveSafePhaserViewport(0, 0, 1440, 900);
  assert.equal(partialCollapsed.width, 1440);
  assert.equal(partialCollapsed.height, 900);

  const tinyIframe = resolveSafePhaserViewport(12, 8, 12, 8);
  assert.equal(tinyIframe.width, PHASER_MIN_VIEWPORT_WIDTH);
  assert.equal(tinyIframe.height, PHASER_MIN_VIEWPORT_HEIGHT);

  const invalidNumbers = resolveSafePhaserViewport(Number.NaN, -100, Number.POSITIVE_INFINITY, 0);
  assert.equal(invalidNumbers.width, PHASER_FALLBACK_VIEWPORT_WIDTH);
  assert.equal(invalidNumbers.height, PHASER_FALLBACK_VIEWPORT_HEIGHT);
});

test('resolveSafePhaserViewport respects GPU MAX_TEXTURE_SIZE upper clamp', () => {
  const capped = resolveSafePhaserViewport(5120, 2880, 5120, 2880, 2048);
  assert.equal(capped.width, 2048);
  assert.equal(capped.height, 2048);
  assert.equal(capped.maxWidth, 2048);
  assert.equal(capped.maxHeight, 2048);
});

test('isWebGLFramebufferError detects Incomplete Attachment and Framebuffer status errors accurately', () => {
  assert.equal(
    isWebGLFramebufferError(new Error('Framebuffer status: Incomplete Attachment')),
    true
  );
  assert.equal(isWebGLFramebufferError('Error: Framebuffer status: 36054'), true);
  assert.equal(isWebGLFramebufferError('FRAMEBUFFER_INCOMPLETE_ATTACHMENT'), true);
  assert.equal(isWebGLFramebufferError(new Error('Network timeout')), false);
  assert.equal(isWebGLFramebufferError(null), false);
});

test('v4.6.2 resolveVisualViewportSize prefers live visualViewport dimensions and defines 150ms/350ms iOS delayed resize checkpoints', () => {
  assert.deepEqual(IOS_DELAYED_RESIZE_MS, [150, 350]);

  // iPhone Safari landscape where visualViewport accurately reflects dynamic bar height
  assert.deepEqual(resolveVisualViewportSize(844, 412, { width: 844.4, height: 390.2 }), {
    width: 844,
    height: 390,
  });

  // Fallback to innerWidth/innerHeight when visualViewport is unavailable or invalid
  assert.deepEqual(resolveVisualViewportSize(667, 375, null), {
    width: 667,
    height: 375,
  });
  assert.deepEqual(resolveVisualViewportSize(852, 393, { width: 0, height: 0 }), {
    width: 852,
    height: 393,
  });
});
