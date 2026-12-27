import Phaser from 'phaser';
import {
  computeOpaqueBoundsFromRgba,
  isValidImageContentType,
  isValidPngHeader,
} from './TileOverrideManifest';
import {
  computeItemIconLoadPlan,
  getItemIconOverrideEntry,
  ITEM_ICON_OVERRIDES,
  type ItemIconOverrideEntry,
} from './ItemIconOverrideManifest';

export interface ItemIconApplyReport {
  readonly appliedKeys: readonly string[];
  readonly fallbackIconKeys: readonly string[];
  readonly newlyAppliedCount: number;
}

export interface ResolvedPhaserItemTexture {
  readonly textureKey: string;
  readonly isOverride: boolean;
  readonly width: number;
  readonly height: number;
}

/**
 * v5.1.4 — Part 4 Item Icon PNG Runtime Loader (Phaser World + React UI Failure Registry)
 *
 * - Fetches `/sprites/hazir_parca4/*.png` via `fetch()` with strict Content-Type + 8-byte PNG
 *   signature validation so missing files (including Vite SPA HTML fallbacks) NEVER produce
 *   Phaser console errors or broken sprites.
 * - Trims transparent padding at native resolution and installs crisp `FilterMode.NEAREST`
 *   Phaser textures (`item_png_<iconKey>`) for aspect-preserving world drops, held items, and
 *   museum pedestals.
 * - Tracks failed UI `<img>` overrides (`markUiOverrideFailed`) so React components fall back
 *   silently to `ProceduralAtlas` data URLs on error with zero retry loops.
 */
export class ItemIconOverrideLoader {
  private readonly decodedCanvasByIconKey = new Map<string, HTMLCanvasElement>();
  private readonly failedTextureKeys = new Set<string>();
  private readonly failedUiIconKeys = new Set<string>();
  private readonly appliedToScene = new WeakMap<Phaser.Scene, Set<string>>();
  private preloadPromise: Promise<void> | null = null;
  private preloadCompleted = false;

  public startPreload(
    entries: readonly ItemIconOverrideEntry[] = ITEM_ICON_OVERRIDES
  ): Promise<void> {
    if (this.preloadPromise) {
      return this.preloadPromise;
    }

    if (typeof fetch !== 'function' || typeof document === 'undefined') {
      this.preloadCompleted = true;
      this.preloadPromise = Promise.resolve();
      return this.preloadPromise;
    }

    this.failedTextureKeys.clear();
    this.preloadCompleted = false;

    const tasks = entries.map((entry) => this.fetchAndDecodeEntry(entry));
    this.preloadPromise = Promise.all(tasks).then(() => {
      this.preloadCompleted = true;
    });

    return this.preloadPromise;
  }

  public preloadOverrides(
    _scene: Phaser.Scene,
    entries: readonly ItemIconOverrideEntry[] = ITEM_ICON_OVERRIDES
  ): void {
    void this.startPreload(entries);
  }

  public whenPreloadSettled(callback: () => void): void {
    if (this.preloadCompleted || !this.preloadPromise) {
      return;
    }
    void this.preloadPromise.then(() => {
      callback();
    });
  }

  public applyLoadedOverrides(
    scene: Phaser.Scene,
    entries: readonly ItemIconOverrideEntry[] = ITEM_ICON_OVERRIDES
  ): ItemIconApplyReport {
    const loadedTextureKeys = new Set<string>();
    for (const entry of entries) {
      if (this.decodedCanvasByIconKey.has(entry.iconKey)) {
        loadedTextureKeys.add(entry.phaserTextureKey);
      }
    }

    const plan = computeItemIconLoadPlan(entries, loadedTextureKeys, this.failedTextureKeys);
    let sceneAppliedSet = this.appliedToScene.get(scene);
    if (!sceneAppliedSet) {
      sceneAppliedSet = new Set<string>();
      this.appliedToScene.set(scene, sceneAppliedSet);
    }

    const appliedKeys: string[] = [];
    let newlyAppliedCount = 0;

    for (const entry of plan.loadedEntries) {
      const canvas = this.decodedCanvasByIconKey.get(entry.iconKey);
      if (!canvas) {
        continue;
      }

      if (!sceneAppliedSet.has(entry.phaserTextureKey)) {
        this.installPhaserTexture(scene, entry.phaserTextureKey, canvas);
        sceneAppliedSet.add(entry.phaserTextureKey);
        newlyAppliedCount += 1;
      }
      appliedKeys.push(entry.phaserTextureKey);
    }

    return {
      appliedKeys,
      fallbackIconKeys: plan.fallbackIconKeys,
      newlyAppliedCount,
    };
  }

  /**
   * Resolves the Phaser texture key + native dimensions for an item icon.
   * Returns the crisp NEAREST Part 4 PNG override if loaded into `scene.textures`;
   * otherwise returns `null` so the caller uses its existing procedural fallback cleanly.
   */
  public resolvePhaserOverrideTexture(
    scene: Phaser.Scene,
    iconKey: string
  ): ResolvedPhaserItemTexture | null {
    const entry = getItemIconOverrideEntry(iconKey);
    if (!entry || this.failedTextureKeys.has(entry.phaserTextureKey)) {
      return null;
    }

    if (!scene.textures.exists(entry.phaserTextureKey)) {
      const cachedCanvas = this.decodedCanvasByIconKey.get(entry.iconKey);
      if (!cachedCanvas) {
        return null;
      }
      this.installPhaserTexture(scene, entry.phaserTextureKey, cachedCanvas);
    }

    const texture = scene.textures.get(entry.phaserTextureKey);
    const frame = texture.get();
    const width = Math.max(1, frame?.width || 16);
    const height = Math.max(1, frame?.height || 16);
    return {
      textureKey: entry.phaserTextureKey,
      isOverride: true,
      width,
      height,
    };
  }

  public markUiOverrideFailed(iconKey: string): void {
    const entry = getItemIconOverrideEntry(iconKey);
    if (entry) {
      this.failedUiIconKeys.add(entry.iconKey);
      this.failedUiIconKeys.add(entry.itemId);
    } else {
      this.failedUiIconKeys.add(iconKey);
    }
  }

  public getFailedUiIconKeys(): ReadonlySet<string> {
    return this.failedUiIconKeys;
  }

  private async fetchAndDecodeEntry(entry: ItemIconOverrideEntry): Promise<void> {
    if (this.decodedCanvasByIconKey.has(entry.iconKey)) {
      return;
    }

    try {
      const response = await fetch(entry.url, { cache: 'default' });
      if (!response.ok) {
        this.failedTextureKeys.add(entry.phaserTextureKey);
        return;
      }
      if (!isValidImageContentType(response.headers.get('content-type'))) {
        this.failedTextureKeys.add(entry.phaserTextureKey);
        return;
      }

      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!isValidPngHeader(bytes)) {
        this.failedTextureKeys.add(entry.phaserTextureKey);
        return;
      }

      const blob = new Blob([buffer], { type: 'image/png' });
      const rawCanvas = await this.decodeBlobToNativeCanvas(blob);
      if (!rawCanvas) {
        this.failedTextureKeys.add(entry.phaserTextureKey);
        return;
      }

      const trimmedCanvas = this.trimTransparentMargins(rawCanvas);
      this.decodedCanvasByIconKey.set(entry.iconKey, trimmedCanvas);
    } catch {
      this.failedTextureKeys.add(entry.phaserTextureKey);
    }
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

  private installPhaserTexture(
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

export const itemIconOverrideLoader = new ItemIconOverrideLoader();
