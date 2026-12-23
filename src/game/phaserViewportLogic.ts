/**
 * Pure viewport clamping & WebGL framebuffer error detection helpers for PhaserHost.
 *
 * Prevents Phaser's Scale.RESIZE + WebGLRenderer.boot() from ever constructing a 0x0
 * (or > MAX_TEXTURE_SIZE) RenderTarget, which throws:
 *   "Error: Framebuffer status: Incomplete Attachment"
 */

export const PHASER_MIN_VIEWPORT_WIDTH = 320;
export const PHASER_MIN_VIEWPORT_HEIGHT = 240;
export const PHASER_MAX_VIEWPORT_WIDTH = 4096;
export const PHASER_MAX_VIEWPORT_HEIGHT = 4096;
export const PHASER_FALLBACK_VIEWPORT_WIDTH = 1280;
export const PHASER_FALLBACK_VIEWPORT_HEIGHT = 720;
/** Delayed resize checkpoints (ms) after iOS Safari orientation / address-bar transitions. */
export const IOS_DELAYED_RESIZE_MS: readonly number[] = [150, 350];

export interface VisualViewportLike {
  readonly width: number;
  readonly height: number;
}

export interface SafePhaserViewport {
  readonly width: number;
  readonly height: number;
  readonly minWidth: number;
  readonly minHeight: number;
  readonly maxWidth: number;
  readonly maxHeight: number;
}

/**
 * Resolves live viewport width/height preferring window.visualViewport on iOS Safari
 * (where innerHeight lags behind dynamic address bar & orientation bar animations).
 */
export function resolveVisualViewportSize(
  innerWidth: number,
  innerHeight: number,
  visualViewport?: VisualViewportLike | null
): { readonly width: number; readonly height: number } {
  const vvW = visualViewport && Number.isFinite(visualViewport.width) && visualViewport.width > 0
    ? Math.round(visualViewport.width)
    : null;
  const vvH = visualViewport && Number.isFinite(visualViewport.height) && visualViewport.height > 0
    ? Math.round(visualViewport.height)
    : null;
  const fallbackW = Number.isFinite(innerWidth) && innerWidth > 0 ? Math.round(innerWidth) : PHASER_FALLBACK_VIEWPORT_WIDTH;
  const fallbackH = Number.isFinite(innerHeight) && innerHeight > 0 ? Math.round(innerHeight) : PHASER_FALLBACK_VIEWPORT_HEIGHT;
  return {
    width: vvW ?? fallbackW,
    height: vvH ?? fallbackH,
  };
}

function toPositiveFiniteInt(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.floor(value);
}

/**
 * Resolves guaranteed non-zero, GPU-safe viewport dimensions for Phaser.Game boot and resize.
 */
export function resolveSafePhaserViewport(
  containerWidth: number,
  containerHeight: number,
  windowWidth: number,
  windowHeight: number,
  maxTextureSize?: number
): SafePhaserViewport {
  const gpuLimit =
    typeof maxTextureSize === 'number' && Number.isFinite(maxTextureSize) && maxTextureSize >= 512
      ? Math.floor(maxTextureSize)
      : PHASER_MAX_VIEWPORT_WIDTH;

  const maxWidth = Math.max(PHASER_MIN_VIEWPORT_WIDTH, Math.min(PHASER_MAX_VIEWPORT_WIDTH, gpuLimit));
  const maxHeight = Math.max(
    PHASER_MIN_VIEWPORT_HEIGHT,
    Math.min(PHASER_MAX_VIEWPORT_HEIGHT, gpuLimit)
  );

  const rawWidth =
    toPositiveFiniteInt(containerWidth) ??
    toPositiveFiniteInt(windowWidth) ??
    PHASER_FALLBACK_VIEWPORT_WIDTH;
  const rawHeight =
    toPositiveFiniteInt(containerHeight) ??
    toPositiveFiniteInt(windowHeight) ??
    PHASER_FALLBACK_VIEWPORT_HEIGHT;

  const width = Math.max(PHASER_MIN_VIEWPORT_WIDTH, Math.min(maxWidth, rawWidth));
  const height = Math.max(PHASER_MIN_VIEWPORT_HEIGHT, Math.min(maxHeight, rawHeight));

  return {
    width,
    height,
    minWidth: PHASER_MIN_VIEWPORT_WIDTH,
    minHeight: PHASER_MIN_VIEWPORT_HEIGHT,
    maxWidth,
    maxHeight,
  };
}

/**
 * Identifies Phaser WebGL framebuffer boot failures so PhaserHost can safely fall back to Canvas2D.
 */
export function isWebGLFramebufferError(errorOrMessage: unknown): boolean {
  const text =
    typeof errorOrMessage === 'string'
      ? errorOrMessage
      : errorOrMessage instanceof Error
        ? errorOrMessage.message
        : String(errorOrMessage ?? '');
  return (
    text.includes('Framebuffer status') ||
    text.includes('Incomplete Attachment') ||
    text.includes('FRAMEBUFFER_INCOMPLETE')
  );
}
