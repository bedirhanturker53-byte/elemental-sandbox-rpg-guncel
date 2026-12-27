import Phaser from 'phaser';
import {
  computeOpaqueBoundsFromRgba,
  isValidImageContentType,
  isValidPngHeader,
} from './TileOverrideManifest';
import {
  computeEnemySpriteLoadPlan,
  ENEMY_SPRITE_OVERRIDES,
  getEnemySpriteOverrideEntry,
  type EnemySpriteOverrideEntry,
} from './EnemySpriteOverrideManifest';

export interface EnemySpriteApplyReport {
  readonly appliedKeys: readonly string[];
  readonly fallbackSpriteKeys: readonly string[];
  readonly newlyAppliedCount: number;
}

export interface ResolvedPhaserEnemyTexture {
  readonly textureKey: string;
  readonly entry: EnemySpriteOverrideEntry;
  readonly width: number;
  readonly height: number;
}

/**
 * v5.1.5 — Part 5 Enemy & Miniboss PNG Runtime Loader
 *
 * - Fetches `/sprites/hazir_parca5/*.png` via `fetch()` with strict Content-Type + 8-byte PNG
 *   signature validation so missing/corrupt files NEVER trigger Phaser console errors.
 * - Trims transparent outer padding at native resolution and installs crisp `FilterMode.NEAREST`
 *   Phaser canvas textures (`enemy_png_<spriteKey>`) for aspect-preserving world rendering.
 * - Silently falls back to existing v5.1.0 CC0 sprite sheets or procedural sprites if any PNG
 *   fails to load.
 */
export class EnemySpriteOverrideLoader {
  private readonly decodedCanvasBySpriteKey = new Map<string, HTMLCanvasElement>();
  private readonly failedTextureKeys = new Set<string>();
  private readonly appliedToScene = new WeakMap<Phaser.Scene, Set<string>>();
  private preloadPromise: Promise<void> | null = null;
  private preloadCompleted = false;

  public startPreload(
    entries: readonly EnemySpriteOverrideEntry[] = ENEMY_SPRITE_OVERRIDES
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
    entries: readonly EnemySpriteOverrideEntry[] = ENEMY_SPRITE_OVERRIDES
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
    entries: readonly EnemySpriteOverrideEntry[] = ENEMY_SPRITE_OVERRIDES
  ): EnemySpriteApplyReport {
    const loadedTextureKeys = new Set<string>();
    for (const entry of entries) {
      if (this.decodedCanvasBySpriteKey.has(entry.spriteKey)) {
        loadedTextureKeys.add(entry.phaserTextureKey);
      }
    }

    const plan = computeEnemySpriteLoadPlan(entries, loadedTextureKeys, this.failedTextureKeys);
    let sceneAppliedSet = this.appliedToScene.get(scene);
    if (!sceneAppliedSet) {
      sceneAppliedSet = new Set<string>();
      this.appliedToScene.set(scene, sceneAppliedSet);
    }

    const appliedKeys: string[] = [];
    let newlyAppliedCount = 0;

    for (const entry of plan.loadedEntries) {
      const canvas = this.decodedCanvasBySpriteKey.get(entry.spriteKey);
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
      fallbackSpriteKeys: plan.fallbackSpriteKeys,
      newlyAppliedCount,
    };
  }

  /**
   * Resolves the Phaser texture key + trimmed native dimensions for a Part 5 enemy sprite.
   * Returns `null` if no Part 5 override is registered or if the PNG has not loaded / failed,
   * so `EnemyPool` falls through to existing v5.1.0 CC0 sprite sheets / procedural textures.
   */
  public resolvePhaserOverrideTexture(
    scene: Phaser.Scene,
    spriteKeyOrEnemyId: string
  ): ResolvedPhaserEnemyTexture | null {
    const entry = getEnemySpriteOverrideEntry(spriteKeyOrEnemyId);
    if (!entry || this.failedTextureKeys.has(entry.phaserTextureKey)) {
      return null;
    }

    if (!scene.textures.exists(entry.phaserTextureKey)) {
      const cachedCanvas = this.decodedCanvasBySpriteKey.get(entry.spriteKey);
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
      entry,
      width,
      height,
    };
  }

  private async fetchAndDecodeEntry(entry: EnemySpriteOverrideEntry): Promise<void> {
    if (this.decodedCanvasBySpriteKey.has(entry.spriteKey)) {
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
      this.decodedCanvasBySpriteKey.set(entry.spriteKey, trimmedCanvas);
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

export const enemySpriteOverrideLoader = new EnemySpriteOverrideLoader();
