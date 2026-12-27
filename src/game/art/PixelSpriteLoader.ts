import Phaser from 'phaser';
import {
  ALL_PIXEL_SPRITE_FAMILY_IDS,
  computeSpritePlacement,
  computeSpriteVisualBounds,
  getAllPixelSpriteSheetEntries,
  PIXEL_BG_IMAGES,
  PIXEL_SPRITE_FAMILIES,
  resolvePixelSheetEntry,
  type ComputedSpritePlacement,
  type PixelSpriteAction,
  type PixelSpriteFamilyId,
  type SpriteVisualBounds,
} from './PixelSpriteManifest';

/**
 * v5.1.0 Real 16-Bit Pixel-Art Sprite Sheet Loader, NEAREST Filter Enforcer,
 * Offscreen Visual-Bounds Scanner (Automatic Foot-Pivot & Uniform Scaling),
 * and Phaser Animation Builder.
 *
 * - Loads all 66 PNGs inside BootScene.preload() from `/sprites/hazir_sprites/*.png`.
 * - Missing or failed files are logged gracefully and skipped so gameplay NEVER crashes
 *   and seamlessly falls back to procedural pixel textures.
 * - Sets `Phaser.Textures.FilterMode.NEAREST` on every loaded texture (crisp pixels, zero blur).
 * - Scans frame 0 of each family's reference sheet ONCE on a tiny offscreen canvas to compute
 *   exact visible `topY`, `bottomY`, `visibleHeight`, `originY`, and `scale`.
 */
export class PixelSpriteLoader {
  private readonly failedKeys = new Set<string>();
  private readonly boundsByFamily = new Map<PixelSpriteFamilyId, SpriteVisualBounds>();
  private initializedAnims = false;

  /**
   * Queues all 66 local CC0 PNG images & spritesheets inside a Phaser Scene's `preload()`.
   */
  public preloadAll(scene: Phaser.Scene): void {
    this.failedKeys.clear();
    this.boundsByFamily.clear();
    this.initializedAnims = false;

    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      if (file?.key) {
        this.failedKeys.add(file.key);
        console.warn(`[PixelSpriteLoader] Failed to load "${file.key}" (${file.url}); procedural fallback will be used.`);
      }
    });

    for (const bg of PIXEL_BG_IMAGES) {
      if (!scene.textures.exists(bg.key)) {
        scene.load.image(bg.key, bg.url);
      }
    }

    for (const sheet of getAllPixelSpriteSheetEntries()) {
      if (!scene.textures.exists(sheet.textureKey)) {
        scene.load.spritesheet(sheet.textureKey, sheet.url, {
          frameWidth: sheet.frameWidth,
          frameHeight: sheet.frameHeight,
        });
      }
    }
  }

  /**
   * Called once in `BootScene.create()` (and safe to re-call idempotently in `GameScene.create()`):
   * - Applies `Phaser.Textures.FilterMode.NEAREST` to every loaded PNG texture.
   * - Registers Phaser animations for every loaded spritesheet.
   * - Scans frame 0 of each character family once to cache exact foot-pivot visual bounds.
   */
  public finalizeAfterPreload(scene: Phaser.Scene): void {
    // 1. Enforce NEAREST filtering on parallax backgrounds
    for (const bg of PIXEL_BG_IMAGES) {
      this.applyNearestFilter(scene, bg.key);
    }

    // 2. Enforce NEAREST filtering & create Phaser animations for all loaded spritesheets
    for (const sheet of getAllPixelSpriteSheetEntries()) {
      if (!this.hasLoadedTexture(scene, sheet.textureKey)) {
        continue;
      }
      this.applyNearestFilter(scene, sheet.textureKey);

      if (!scene.anims.exists(sheet.animKey)) {
        const tex = scene.textures.get(sheet.textureKey);
        const totalFrames = Math.max(1, tex.frameTotal - 1); // exclude __BASE
        const endFrame = Math.max(0, Math.min(sheet.frameCount - 1, totalFrames - 1));
        scene.anims.create({
          key: sheet.animKey,
          frames: scene.anims.generateFrameNumbers(sheet.textureKey, {
            start: 0,
            end: endFrame,
          }),
          frameRate: sheet.frameRate,
          repeat: sheet.repeat,
        });
      }
    }

    // 3. Scan frame 0 of each family once to cache true visible bounds & foot originY
    for (const familyId of ALL_PIXEL_SPRITE_FAMILY_IDS) {
      if (this.boundsByFamily.has(familyId)) {
        continue;
      }
      const fam = PIXEL_SPRITE_FAMILIES[familyId];
      const refSheet = resolvePixelSheetEntry(familyId, fam.referenceAction);
      if (!this.hasLoadedTexture(scene, refSheet.textureKey)) {
        continue;
      }
      const scanned = this.scanFrameZeroBounds(
        scene,
        refSheet.textureKey,
        fam.frameWidth,
        fam.frameHeight,
        fam.isFlying
      );
      if (scanned) {
        this.boundsByFamily.set(familyId, scanned);
      }
    }

    this.initializedAnims = true;
  }

  public isInitialized(): boolean {
    return this.initializedAnims;
  }

  public hasLoadedTexture(scene: Phaser.Scene, textureKey: string): boolean {
    if (this.failedKeys.has(textureKey)) {
      return false;
    }
    if (!scene.textures.exists(textureKey)) {
      return false;
    }
    const tex = scene.textures.get(textureKey);
    return tex.key !== '__MISSING';
  }

  public isFamilyReady(scene: Phaser.Scene, familyId: PixelSpriteFamilyId): boolean {
    const fam = PIXEL_SPRITE_FAMILIES[familyId];
    const refSheet = resolvePixelSheetEntry(familyId, fam.referenceAction);
    return this.hasLoadedTexture(scene, refSheet.textureKey);
  }

  public getActionAnimKey(
    scene: Phaser.Scene,
    familyId: PixelSpriteFamilyId,
    action: PixelSpriteAction
  ): string | null {
    const sheet = resolvePixelSheetEntry(familyId, action);
    if (scene.anims.exists(sheet.animKey)) {
      return sheet.animKey;
    }
    const idleSheet = resolvePixelSheetEntry(familyId, 'idle');
    if (scene.anims.exists(idleSheet.animKey)) {
      return idleSheet.animKey;
    }
    return null;
  }

  public getActionTextureKey(
    scene: Phaser.Scene,
    familyId: PixelSpriteFamilyId,
    action: PixelSpriteAction
  ): string | null {
    const sheet = resolvePixelSheetEntry(familyId, action);
    if (this.hasLoadedTexture(scene, sheet.textureKey)) {
      return sheet.textureKey;
    }
    const idleSheet = resolvePixelSheetEntry(familyId, 'idle');
    if (this.hasLoadedTexture(scene, idleSheet.textureKey)) {
      return idleSheet.textureKey;
    }
    return null;
  }

  public getVisualBounds(
    scene: Phaser.Scene,
    familyId: PixelSpriteFamilyId
  ): SpriteVisualBounds {
    const cached = this.boundsByFamily.get(familyId);
    if (cached) {
      return cached;
    }
    const fam = PIXEL_SPRITE_FAMILIES[familyId];
    const refSheet = resolvePixelSheetEntry(familyId, fam.referenceAction);
    if (this.hasLoadedTexture(scene, refSheet.textureKey)) {
      const scanned = this.scanFrameZeroBounds(
        scene,
        refSheet.textureKey,
        fam.frameWidth,
        fam.frameHeight,
        fam.isFlying
      );
      if (scanned) {
        this.boundsByFamily.set(familyId, scanned);
        return scanned;
      }
    }
    // Safe fallback bounds if scanned offscreen canvas was unavailable
    return {
      leftX: 0,
      rightX: fam.frameWidth - 1,
      topY: 0,
      bottomY: fam.frameHeight - 1,
      visibleWidth: fam.frameWidth,
      visibleHeight: Math.max(16, Math.round(fam.frameHeight * 0.45)),
      originX: 0.5,
      originY: fam.isFlying ? 0.5 : 0.72,
      hasOpaquePixels: false,
    };
  }

  public getPlacement(
    scene: Phaser.Scene,
    familyId: PixelSpriteFamilyId,
    targetVisualHeight: number
  ): ComputedSpritePlacement {
    const bounds = this.getVisualBounds(scene, familyId);
    return computeSpritePlacement(bounds, targetVisualHeight);
  }

  private applyNearestFilter(scene: Phaser.Scene, key: string): void {
    if (!this.hasLoadedTexture(scene, key)) {
      return;
    }
    try {
      const tex = scene.textures.get(key);
      tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    } catch (err: unknown) {
      console.warn(`[PixelSpriteLoader] Could not set NEAREST filter on "${key}":`, err);
    }
  }

  private scanFrameZeroBounds(
    scene: Phaser.Scene,
    textureKey: string,
    frameWidth: number,
    frameHeight: number,
    isFlying: boolean
  ): SpriteVisualBounds | null {
    if (typeof document === 'undefined') {
      return null;
    }
    try {
      const tex = scene.textures.get(textureKey);
      const sourceImage = tex.getSourceImage() as CanvasImageSource | null;
      if (!sourceImage) {
        return null;
      }
      const canvas = document.createElement('canvas');
      canvas.width = frameWidth;
      canvas.height = frameHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        return null;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, frameWidth, frameHeight);
      ctx.drawImage(sourceImage, 0, 0, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
      const imageData = ctx.getImageData(0, 0, frameWidth, frameHeight);
      return computeSpriteVisualBounds(imageData.data, frameWidth, frameHeight, isFlying, 12);
    } catch (err: unknown) {
      console.warn(`[PixelSpriteLoader] Offscreen bounds scan failed for "${textureKey}":`, err);
      return null;
    }
  }
}

export const pixelSpriteLoader = new PixelSpriteLoader();
