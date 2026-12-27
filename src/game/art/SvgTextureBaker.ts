import Phaser from 'phaser';
import { ART_PALETTE } from './ArtPalette';
import {
  computeSvgBakeDimensions,
  createBakeQueueState,
  DEFAULT_SVG_BAKE_SCALE,
  encodeSvgDataUri,
  enqueueBakeKey,
  markBakeSettled,
  popBakeBatch,
  validateSvgMarkup,
  type SvgBakeQueueState,
  type SvgTextureRecipe,
} from './svgTextureLogic';

type TextureReadyListener = (key: string) => void;

/**
 * v5.0.0 Safe SVG -> Phaser 3 Texture Baker (`SvgTextureBaker`).
 *
 * Guarantees ZERO green `__MISSING` boxes:
 * 1) Immediately and synchronously creates a 2x Phaser CanvasTexture and draws the recipe's
 *    crisp Canvas2D / Path2D silhouette fallback so sprites are valid on frame 0.
 * 2) Rasterizes the high-precision inline `<svg>` markup asynchronously inside a light
 *    frame-budgeted queue driven by `GameScene.update()` (single Phaser loop, zero extra RAF).
 * 3) Overwrites the SAME `CanvasTexture` in-place and calls `refresh()`, so every Sprite/Image
 *    already referencing that key automatically upgrades to crisp 2x SVG art with zero flicker.
 */
export class SvgTextureBaker {
  private readonly scene: Phaser.Scene;
  private readonly recipes = new Map<string, SvgTextureRecipe>();
  private readonly dimensionsByKey = new Map<
    string,
    { readonly logicalW: number; readonly logicalH: number; readonly pixelW: number; readonly pixelH: number }
  >();
  private readonly listeners = new Map<string, Set<TextureReadyListener>>();
  private queueState: SvgBakeQueueState = createBakeQueueState();
  private destroyed = false;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /**
   * Registers an SVG texture recipe, synchronously primes its Canvas2D fallback texture
   * (zero `__MISSING` boxes), and queues high-res 2x SVG baking.
   */
  public registerRecipe(recipe: SvgTextureRecipe): string {
    if (this.destroyed) {
      return recipe.key;
    }
    this.recipes.set(recipe.key, recipe);

    const dims = computeSvgBakeDimensions(
      recipe.width,
      recipe.height,
      recipe.scale ?? DEFAULT_SVG_BAKE_SCALE
    );
    this.dimensionsByKey.set(recipe.key, {
      logicalW: recipe.width,
      logicalH: recipe.height,
      pixelW: dims.pixelWidth,
      pixelH: dims.pixelHeight,
    });

    // Synchronous Canvas2D fallback texture creation (instant availability on frame 0)
    try {
      if (!this.scene.textures.exists(recipe.key)) {
        const canvasTex = this.scene.textures.createCanvas(
          recipe.key,
          dims.pixelWidth,
          dims.pixelHeight
        );
        if (canvasTex) {
          const ctx = canvasTex.getContext();
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.clearRect(0, 0, dims.pixelWidth, dims.pixelHeight);
          if (recipe.drawFallback) {
            recipe.drawFallback(ctx, dims.pixelWidth, dims.pixelHeight);
          } else {
            this.drawDefaultStylizedFallback(ctx, dims.pixelWidth, dims.pixelHeight);
          }
          ctx.restore();
          canvasTex.refresh();
          canvasTex.setFilter(Phaser.Textures.FilterMode.LINEAR);
        }
      }
    } catch (err: unknown) {
      console.warn(`[SvgTextureBaker] Synchronous fallback failed for "${recipe.key}":`, err);
    }

    // Queue asynchronous SVG rasterization
    const validation = validateSvgMarkup(recipe.svgMarkup);
    if (!validation.valid) {
      console.warn(
        `[SvgTextureBaker] Invalid SVG markup for "${recipe.key}": ${validation.errors.join('; ')}`
      );
      this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
      return recipe.key;
    }

    this.queueState = enqueueBakeKey(this.queueState, recipe.key);
    return recipe.key;
  }

  public registerMany(recipes: readonly SvgTextureRecipe[]): void {
    for (const recipe of recipes) {
      this.registerRecipe(recipe);
    }
  }

  public registerRecipes(recipes: readonly SvgTextureRecipe[]): void {
    this.registerMany(recipes);
  }

  public ensureTexture(key: string): string {
    if (this.destroyed) {
      return key;
    }
    if (!this.scene.textures.exists(key)) {
      const recipe = this.recipes.get(key);
      if (recipe) {
        this.registerRecipe(recipe);
      }
    }
    return key;
  }

  public onTextureReady(key: string, listener: TextureReadyListener): () => void {
    if (this.queueState.statusByKey.get(key) === 'ready') {
      listener(key);
      return () => undefined;
    }
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  /**
   * Advances the asynchronous SVG rasterization queue by up to `maxPerFrame` textures.
   * Called strictly from `GameScene.update()` (never creates a second RAF loop).
   */
  public stepQueue(maxPerFrame: number = 4): void {
    if (this.destroyed || this.queueState.pendingKeys.length === 0) {
      return;
    }
    const { batch, nextState } = popBakeBatch(this.queueState, maxPerFrame);
    this.queueState = nextState;

    for (const key of batch) {
      const recipe = this.recipes.get(key);
      if (!recipe) {
        this.queueState = markBakeSettled(this.queueState, key, 'fallback');
        continue;
      }
      this.decodeAndBlitSvg(recipe);
    }
  }

  public getDisplayScale(key: string): number {
    const dims = this.dimensionsByKey.get(key);
    if (!dims || dims.pixelW <= 0) {
      return 0.5;
    }
    return dims.logicalW / dims.pixelW;
  }

  public getQueueMetrics(): {
    readonly totalEnqueued: number;
    readonly completedCount: number;
    readonly fallbackCount: number;
    readonly pendingCount: number;
  } {
    return {
      totalEnqueued: this.queueState.totalEnqueued,
      completedCount: this.queueState.completedCount,
      fallbackCount: this.queueState.fallbackCount,
      pendingCount: this.queueState.pendingKeys.length,
    };
  }

  private decodeAndBlitSvg(recipe: SvgTextureRecipe): void {
    if (typeof Image === 'undefined') {
      this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
      return;
    }
    const dims = this.dimensionsByKey.get(recipe.key);
    if (!dims) {
      this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
      return;
    }

    try {
      const img = new Image();
      img.decoding = 'async';

      img.onload = () => {
        if (this.destroyed) return;
        try {
          if (!this.scene.textures || !this.scene.textures.exists(recipe.key)) {
            this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
            return;
          }
          const tex = this.scene.textures.get(recipe.key);
          if (!(tex instanceof Phaser.Textures.CanvasTexture)) {
            this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
            return;
          }
          const ctx = tex.getContext();
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.clearRect(0, 0, dims.pixelW, dims.pixelH);
          ctx.drawImage(img, 0, 0, dims.pixelW, dims.pixelH);
          ctx.restore();
          tex.refresh();
          tex.setFilter(Phaser.Textures.FilterMode.LINEAR);

          this.queueState = markBakeSettled(this.queueState, recipe.key, 'ready');
          const cbs = this.listeners.get(recipe.key);
          if (cbs) {
            for (const cb of cbs) {
              try {
                cb(recipe.key);
              } catch (cbErr: unknown) {
                console.warn(`[SvgTextureBaker] Listener error for "${recipe.key}":`, cbErr);
              }
            }
            this.listeners.delete(recipe.key);
          }
        } catch (blitErr: unknown) {
          console.warn(`[SvgTextureBaker] Blit failed for "${recipe.key}", keeping fallback:`, blitErr);
          this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
        }
      };

      img.onerror = () => {
        if (this.destroyed) return;
        console.warn(`[SvgTextureBaker] SVG decode failed for "${recipe.key}", keeping Canvas2D fallback.`);
        this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
      };

      img.src = encodeSvgDataUri(recipe.svgMarkup);
    } catch (err: unknown) {
      console.warn(`[SvgTextureBaker] Image init failed for "${recipe.key}", keeping fallback:`, err);
      this.queueState = markBakeSettled(this.queueState, recipe.key, 'fallback');
    }
  }

  private drawDefaultStylizedFallback(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ): void {
    const pad = Math.max(2, Math.round(Math.min(w, h) * 0.14));
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, ART_PALETTE.hero.armorLight);
    grad.addColorStop(1, ART_PALETTE.hero.armorShadow);
    ctx.fillStyle = grad;
    ctx.strokeStyle = ART_PALETTE.ink.outline;
    ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.06));
    ctx.beginPath();
    ctx.roundRect(pad, pad, Math.max(2, w - pad * 2), Math.max(2, h - pad * 2), pad);
    ctx.fill();
    ctx.stroke();
  }

  public destroy(): void {
    this.destroyed = true;
    this.listeners.clear();
    this.recipes.clear();
    this.dimensionsByKey.clear();
  }
}
