/**
 * Pure, DOM-free SVG texture recipe validation, encoding, scaling, and frame-budgeted
 * baking queue logic for SvgTextureBaker. Fully unit-tested via node:test.
 */

export type SvgRecipeCategory = 'hero' | 'boss_griffin' | 'boss_ash_knight' | 'vfx' | 'world';

export interface SvgTextureRecipe {
  readonly key: string;
  readonly width: number;
  readonly height: number;
  readonly scale?: number;
  readonly category: SvgRecipeCategory;
  readonly svgMarkup: string;
  /** Optional crisp synchronous Canvas2D / Path2D vector fallback so ZERO green missing boxes can ever appear. */
  readonly drawFallback?: (
    ctx: CanvasRenderingContext2D,
    pixelWidth: number,
    pixelHeight: number
  ) => void;
}

export interface SvgValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export type SvgBakeEntryStatus = 'queued' | 'decoding' | 'ready' | 'fallback';

export interface SvgBakeQueueState {
  readonly pendingKeys: string[];
  readonly statusByKey: Map<string, SvgBakeEntryStatus>;
  readonly totalEnqueued: number;
  readonly completedCount: number;
  readonly fallbackCount: number;
}

export const DEFAULT_SVG_BAKE_SCALE = 2;
export const MAX_SVG_BAKE_DIMENSION_PX = 1024;

/**
 * Validates that an SVG template is self-contained, local-only, well-formed,
 * and safe to rasterize into an offscreen canvas without external requests.
 */
export function validateSvgMarkup(svgMarkup: string): SvgValidationResult {
  const errors: string[] = [];
  const trimmed = svgMarkup.trim();

  if (!trimmed.startsWith('<svg')) {
    errors.push('SVG markup must start with <svg');
  }
  if (!trimmed.endsWith('</svg>')) {
    errors.push('SVG markup must close with </svg>');
  }
  if (!/viewBox\s*=\s*["'][^"']+["']/i.test(trimmed)) {
    errors.push('SVG markup must define an explicit viewBox');
  }
  if (/(https?:\/\/|ftp:\/\/)/i.test(trimmed.replace(/xmlns(?::xlink)?\s*=\s*["']http:\/\/www\.w3\.org\/[^"']+["']/gi, ''))) {
    errors.push('SVG markup must not reference external URLs');
  }
  if (/<script[\s>]/i.test(trimmed) || /\son[a-z]+\s*=/i.test(trimmed)) {
    errors.push('SVG markup must not contain script or inline event handlers');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Encodes an inline SVG document into a UTF-8 data URI suitable for HTMLImageElement.src.
 */
export function encodeSvgDataUri(svgMarkup: string): string {
  const normalized = svgMarkup.trim().replace(/\s+/g, ' ');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
}

/**
 * Computes safe 2x raster dimensions capped at WebGL-safe bounds.
 */
export function computeSvgBakeDimensions(
  logicalWidth: number,
  logicalHeight: number,
  scale: number = DEFAULT_SVG_BAKE_SCALE
): { readonly pixelWidth: number; readonly pixelHeight: number; readonly effectiveScale: number } {
  const safeW = Math.max(2, Math.round(logicalWidth));
  const safeH = Math.max(2, Math.round(logicalHeight));
  const safeScale = Math.max(1, Math.min(4, Number.isFinite(scale) ? scale : DEFAULT_SVG_BAKE_SCALE));
  const rawW = Math.round(safeW * safeScale);
  const rawH = Math.round(safeH * safeScale);
  const maxDim = Math.max(rawW, rawH);
  if (maxDim <= MAX_SVG_BAKE_DIMENSION_PX) {
    return { pixelWidth: rawW, pixelHeight: rawH, effectiveScale: safeScale };
  }
  const clampFactor = MAX_SVG_BAKE_DIMENSION_PX / maxDim;
  return {
    pixelWidth: Math.max(2, Math.round(rawW * clampFactor)),
    pixelHeight: Math.max(2, Math.round(rawH * clampFactor)),
    effectiveScale: safeScale * clampFactor,
  };
}

/**
 * Resolves Phaser sprite scale so a 2x (or Nx) baked SVG texture renders at crisp 1:1 logical world size.
 */
export function resolveTextureDisplayScale(
  logicalSizePx: number,
  bakedPixelSize: number
): number {
  if (logicalSizePx <= 0 || bakedPixelSize <= 0) {
    return 1;
  }
  return logicalSizePx / bakedPixelSize;
}

export function createBakeQueueState(): SvgBakeQueueState {
  return {
    pendingKeys: [],
    statusByKey: new Map(),
    totalEnqueued: 0,
    completedCount: 0,
    fallbackCount: 0,
  };
}

export function enqueueBakeKey(
  state: SvgBakeQueueState,
  key: string
): SvgBakeQueueState {
  if (!key || state.statusByKey.has(key)) {
    return state;
  }
  const nextStatus = new Map(state.statusByKey);
  nextStatus.set(key, 'queued');
  return {
    pendingKeys: [...state.pendingKeys, key],
    statusByKey: nextStatus,
    totalEnqueued: state.totalEnqueued + 1,
    completedCount: state.completedCount,
    fallbackCount: state.fallbackCount,
  };
}

export function popBakeBatch(
  state: SvgBakeQueueState,
  maxPerTick: number
): { readonly batch: readonly string[]; readonly nextState: SvgBakeQueueState } {
  const limit = Math.max(0, Math.floor(maxPerTick));
  if (limit === 0 || state.pendingKeys.length === 0) {
    return { batch: [], nextState: state };
  }
  const batch = state.pendingKeys.slice(0, limit);
  const remaining = state.pendingKeys.slice(limit);
  const nextStatus = new Map(state.statusByKey);
  for (const key of batch) {
    nextStatus.set(key, 'decoding');
  }
  return {
    batch,
    nextState: {
      pendingKeys: remaining,
      statusByKey: nextStatus,
      totalEnqueued: state.totalEnqueued,
      completedCount: state.completedCount,
      fallbackCount: state.fallbackCount,
    },
  };
}

export function markBakeSettled(
  state: SvgBakeQueueState,
  key: string,
  outcome: 'ready' | 'fallback'
): SvgBakeQueueState {
  const prev = state.statusByKey.get(key);
  if (prev === outcome) {
    return state;
  }
  const nextStatus = new Map(state.statusByKey);
  nextStatus.set(key, outcome);
  return {
    pendingKeys: state.pendingKeys.filter((k) => k !== key),
    statusByKey: nextStatus,
    totalEnqueued: state.totalEnqueued,
    completedCount: state.completedCount + (outcome === 'ready' ? 1 : 0),
    fallbackCount: state.fallbackCount + (outcome === 'fallback' ? 1 : 0),
  };
}
