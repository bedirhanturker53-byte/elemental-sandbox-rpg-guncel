import Phaser from 'phaser';
import {
  getProceduralTileOverrideCanvas,
  patchWorldTileAtlasFrames,
  PROCEDURAL_TEXTURE_KEYS,
  registerProceduralTileOverride,
} from '../../assets/ProceduralAtlas';
import {
  computeAnchoredDecorRect,
  computeOpaqueBoundsFromRgba,
  computeTileOverrideInjectionPlan,
  isValidImageContentType,
  isValidPngHeader,
  TILE_OVERRIDE_MANIFEST,
  type TileOverrideEntry,
} from './TileOverrideManifest';

export interface TileOverrideApplyReport {
  readonly appliedKeys: readonly string[];
  readonly fallbackKeys: readonly string[];
  readonly patchedAtlasFrames: number;
  readonly appliedTreeKeys: readonly string[];
}

/**
 * v5.1.1 + v5.1.2 — Modular PNG Tile, Wall, Liquid, Tree & Decor Override Runtime Loader
 *
 * - Fetches local `/sprites/hazir_tiles/*.png` and `/sprites/hazir_parca2/*.png` assets via
 *   `fetch()` with strict Content-Type + 8-byte PNG signature validation so missing files
 *   (including Vite dev SPA `200 text/html` fallbacks) NEVER trigger Phaser console errors.
 * - For `block`, `wall`, and `liquid` entries: scales cleanly onto `16x16` (`imageSmoothingEnabled = false`,
 *   with translucent alpha preservation for liquids) and patches both Phaser `<key>`, `WORLD_TILE_ATLAS`,
 *   and React UI icon data URLs.
 * - For `decor` entries (saplings, flowers, mushrooms, spires, cobweb): trims transparent margins and
 *   aligns aspect-preserving pixels to `originY = 1.0` (ground), `originY = 0.0` (ceiling stalactite),
 *   or `fill` (cobweb).
 * - For `tree` entries (`tree_forest`, `tree_ash`, `tree_pine`, `tree_palm`): trims transparent padding
 *   at full native pixel resolution so `originX = 0.5, originY = 1.0` places roots flush on the ground
 *   block with `FilterMode.NEAREST` and zero floating gap.
 */
export class TileOverrideLoader {
  private readonly failedTempKeys = new Set<string>();
  private readonly appliedToScene = new WeakMap<Phaser.Scene, Set<string>>();
  private preloadPromise: Promise<void> | null = null;
  private preloadCompleted = false;

  /**
   * Starts (or reuses) a zero-error background fetch & PNG decode of all manifest entries.
   * Safe to invoke in both `BootScene.preload()` and `GameScene.preload()`.
   */
  public startPreload(
    entries: readonly TileOverrideEntry[] = TILE_OVERRIDE_MANIFEST
  ): Promise<void> {
    if (this.preloadPromise) {
      return this.preloadPromise;
    }

    if (typeof fetch !== 'function' || typeof document === 'undefined') {
      this.preloadCompleted = true;
      this.preloadPromise = Promise.resolve();
      return this.preloadPromise;
    }

    this.failedTempKeys.clear();
    this.preloadCompleted = false;

    const tasks = entries.map((entry) => this.fetchAndRasterizeEntry(entry));
    this.preloadPromise = Promise.all(tasks).then(() => {
      this.preloadCompleted = true;
    });

    return this.preloadPromise;
  }

  /**
   * Compatibility wrapper invoked from `GameScene.preload()`.
   */
  public preloadOverrides(
    _scene: Phaser.Scene,
    entries: readonly TileOverrideEntry[] = TILE_OVERRIDE_MANIFEST
  ): void {
    void this.startPreload(entries);
  }

  /**
   * Invokes `callback` once the async PNG preload finishes (no-op if already finished).
   */
  public whenPreloadSettled(callback: () => void): void {
    if (this.preloadCompleted || !this.preloadPromise) {
      return;
    }
    void this.preloadPromise.then(() => {
      callback();
    });
  }

  /**
   * Injects every rasterized PNG override into Phaser's TextureManager, `WORLD_TILE_ATLAS`,
   * and `ProceduralAtlas`'s icon data-URL cache before `ChunkPool` renders chunks.
   */
  public applyLoadedOverrides(
    scene: Phaser.Scene,
    entries: readonly TileOverrideEntry[] = TILE_OVERRIDE_MANIFEST
  ): TileOverrideApplyReport {
    const loadedTempKeys = new Set<string>();
    const availableCanvases = new Map<string, HTMLCanvasElement>();

    for (const entry of entries) {
      const canvas = getProceduralTileOverrideCanvas(entry.key);
      if (canvas) {
        availableCanvases.set(entry.key, canvas);
        loadedTempKeys.add(entry.tempTextureKey);
      }
    }

    const plan = computeTileOverrideInjectionPlan(entries, loadedTempKeys, this.failedTempKeys);
    let sceneAppliedSet = this.appliedToScene.get(scene);
    if (!sceneAppliedSet) {
      sceneAppliedSet = new Set<string>();
      this.appliedToScene.set(scene, sceneAppliedSet);
    }

    const appliedKeys: string[] = [];
    const appliedTreeKeys: string[] = [];
    const newlyAppliedAtlasCanvases = new Map<string, HTMLCanvasElement>();

    for (const entry of plan.toInject) {
      const canvas = availableCanvases.get(entry.key);
      if (!canvas) {
        continue;
      }

      if (!sceneAppliedSet.has(entry.key)) {
        this.overwritePhaserTexture(scene, entry.key, canvas);
        sceneAppliedSet.add(entry.key);
        if (entry.preserveNativeResolution) {
          appliedTreeKeys.push(entry.key);
        } else {
          newlyAppliedAtlasCanvases.set(entry.key, canvas);
        }
      }
      appliedKeys.push(entry.key);
    }

    const patchedAtlasFrames =
      newlyAppliedAtlasCanvases.size > 0
        ? patchWorldTileAtlasFrames(scene, newlyAppliedAtlasCanvases)
        : 0;

    if (scene.textures.exists(PROCEDURAL_TEXTURE_KEYS.WORLD_TILE_ATLAS)) {
      const atlasTex = scene.textures.get(PROCEDURAL_TEXTURE_KEYS.WORLD_TILE_ATLAS);
      atlasTex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    return {
      appliedKeys,
      fallbackKeys: plan.fallbackKeys,
      patchedAtlasFrames,
      appliedTreeKeys,
    };
  }

  private async fetchAndRasterizeEntry(entry: TileOverrideEntry): Promise<void> {
    if (getProceduralTileOverrideCanvas(entry.key)) {
      return;
    }

    try {
      const response = await fetch(entry.url, { cache: 'default' });
      if (!response.ok) {
        this.failedTempKeys.add(entry.tempTextureKey);
        return;
      }
      if (!isValidImageContentType(response.headers.get('content-type'))) {
        this.failedTempKeys.add(entry.tempTextureKey);
        return;
      }

      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!isValidPngHeader(bytes)) {
        this.failedTempKeys.add(entry.tempTextureKey);
        return;
      }

      const blob = new Blob([buffer], { type: 'image/png' });
      const rawCanvas = await this.decodeBlobToNativeCanvas(blob);
      if (!rawCanvas) {
        this.failedTempKeys.add(entry.tempTextureKey);
        return;
      }

      const processedCanvas = this.processEntryCanvas(rawCanvas, entry);
      if (!processedCanvas) {
        this.failedTempKeys.add(entry.tempTextureKey);
        return;
      }

      let dataUrl: string | null = null;
      if (!entry.preserveNativeResolution) {
        try {
          dataUrl = processedCanvas.toDataURL('image/png');
        } catch {
          dataUrl = null;
        }
      }
      registerProceduralTileOverride(entry.key, processedCanvas, dataUrl);
    } catch {
      this.failedTempKeys.add(entry.tempTextureKey);
    }
  }

  private processEntryCanvas(
    rawCanvas: HTMLCanvasElement,
    entry: TileOverrideEntry
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') {
      return null;
    }

    // 1. Full-resolution trimmed tree PNGs (`originX = 0.5, originY = 1.0`)
    if (entry.preserveNativeResolution) {
      return this.trimTransparentMargins(rawCanvas);
    }

    const tileSize = entry.targetSize;
    const out = document.createElement('canvas');
    out.width = tileSize;
    out.height = tileSize;
    const ctx = out.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, tileSize, tileSize);

    // 2. Ground/Ceiling anchored decor & saplings: trim transparent margins first so
    //    originY=1.0 rests flush on ground and originY=0.0 hangs flush from ceiling.
    if (entry.category === 'decor' && entry.anchor !== 'fill') {
      const trimmed = this.trimTransparentMargins(rawCanvas);
      const rect = computeAnchoredDecorRect(trimmed.width, trimmed.height, tileSize, entry.anchor);
      ctx.drawImage(
        trimmed,
        0,
        0,
        trimmed.width,
        trimmed.height,
        rect.dx,
        rect.dy,
        rect.drawW,
        rect.drawH
      );
      return out;
    }

    // 3. Liquids (`water`, `lava`): preserve subtle translucency/shimmer on 16x16 tiles
    if (entry.category === 'liquid') {
      ctx.save();
      ctx.globalAlpha = entry.liquidAlpha ?? 0.9;
      ctx.drawImage(rawCanvas, 0, 0, rawCanvas.width, rawCanvas.height, 0, 0, tileSize, tileSize);
      ctx.restore();
      return out;
    }

    // 4. Solid blocks, walls, and full-tile decor (e.g., cobweb): edge-to-edge crisp 16x16 fit
    ctx.drawImage(rawCanvas, 0, 0, rawCanvas.width, rawCanvas.height, 0, 0, tileSize, tileSize);
    return out;
  }

  private trimTransparentMargins(source: HTMLCanvasElement): HTMLCanvasElement {
    const rawCtx = source.getContext('2d', { willReadFrequently: true });
    if (!rawCtx || source.width <= 1 || source.height <= 1) {
      return source;
    }
    let imageData: ImageData;
    try {
      imageData = rawCtx.getImageData(0, 0, source.width, source.height);
    } catch {
      return source;
    }
    const bounds = computeOpaqueBoundsFromRgba(imageData.data, source.width, source.height, 12);
    if (
      !bounds.hasOpaquePixels ||
      (bounds.minX === 0 &&
        bounds.minY === 0 &&
        bounds.width === source.width &&
        bounds.height === source.height)
    ) {
      return source;
    }

    const cropped = document.createElement('canvas');
    cropped.width = bounds.width;
    cropped.height = bounds.height;
    const croppedCtx = cropped.getContext('2d');
    if (!croppedCtx) {
      return source;
    }
    croppedCtx.imageSmoothingEnabled = false;
    croppedCtx.clearRect(0, 0, bounds.width, bounds.height);
    croppedCtx.drawImage(
      source,
      bounds.minX,
      bounds.minY,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height
    );
    return cropped;
  }

  private async decodeBlobToNativeCanvas(blob: Blob): Promise<HTMLCanvasElement | null> {
    if (typeof document === 'undefined') {
      return null;
    }

    if (typeof createImageBitmap === 'function') {
      let bitmapFailed = false;
      try {
        const bitmap = await createImageBitmap(blob);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, bitmap.width);
          canvas.height = Math.max(1, bitmap.height);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            return null;
          }
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(bitmap, 0, 0);
          return canvas;
        } finally {
          bitmap.close();
        }
      } catch {
        bitmapFailed = true;
      }
      if (!bitmapFailed) {
        return null;
      }
    }

    return new Promise<HTMLCanvasElement | null>((resolve) => {
      const objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, img.naturalWidth || img.width);
          canvas.height = Math.max(1, img.naturalHeight || img.height);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          resolve(canvas);
        } catch {
          resolve(null);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.src = objectUrl;
    });
  }

  private overwritePhaserTexture(
    scene: Phaser.Scene,
    targetKey: string,
    sourceCanvas: HTMLCanvasElement
  ): void {
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;

    if (scene.textures.exists(targetKey)) {
      scene.textures.remove(targetKey);
    }

    const canvasTexture = scene.textures.createCanvas(targetKey, width, height);
    if (!canvasTexture) {
      return;
    }
    const ctx = canvasTexture.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(sourceCanvas, 0, 0, width, height);
    canvasTexture.refresh();
    canvasTexture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

export const tileOverrideLoader = new TileOverrideLoader();
