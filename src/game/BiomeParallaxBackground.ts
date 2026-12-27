import Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry } from '../assets/AssetRegistry';
import type { ProceduralTextureKey } from '../assets/ProceduralAtlas';
import type { BiomeId, GraphicsQuality, WeatherType, WorldEventId, WorldLayer } from '../data/types';
import {
  ALL_PARALLAX_BIOME_IDS,
  computeBlendedSkirtColors,
  computeCelestialPosition,
  computeParallaxVerticalOffset,
  computeSkyPalette,
  computeUndergroundDarkenFactor,
  createInitialBiomeWeights,
  formatParallaxWeightsSummary,
  PARALLAX_FAR_HEIGHT,
  PARALLAX_MID_HEIGHT,
  stepBiomeBlendWeights,
  type BiomeBlendWeights,
} from './parallaxLogic';
import { PIXEL_BG_KEYS } from './art/PixelSpriteManifest';
import { pixelSpriteLoader } from './art/PixelSpriteLoader';

interface ForestFireflySpec {
  readonly normX: number;
  readonly normY: number;
  readonly driftSpeed: number;
  readonly bobAmp: number;
  readonly phase: number;
  readonly color: number;
  readonly radius: number;
}

function buildForestFireflies(count: number): readonly ForestFireflySpec[] {
  const out: ForestFireflySpec[] = [];
  let seed = 0x4f1e2d3c;
  const next = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < count; i += 1) {
    const warm = next() > 0.42;
    out.push({
      normX: next(),
      normY: 0.28 + next() * 0.56,
      driftSpeed: 0.008 + next() * 0.014,
      bobAmp: 4 + next() * 8,
      phase: next() * Math.PI * 2,
      color: warm ? 0xfef08a : 0x5eead4,
      radius: next() > 0.65 ? 2.2 : 1.5,
    });
  }
  return out;
}

export interface ParallaxUpdateContext {
  readonly dtSec: number;
  readonly scrollX: number;
  readonly centerWorldY: number;
  readonly horizonY: number;
  readonly localSurfaceWorldY?: number;
  readonly minuteOfDay: number;
  readonly targetBiomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly playerTileY: number;
  readonly worldHeight: number;
  readonly weatherType: WeatherType;
  readonly activeMajorEventId: WorldEventId | null;
  readonly surfaceEndWorldY: number;
}

interface StarSpec {
  readonly normX: number;
  readonly normY: number;
  readonly size: number;
  readonly phase: number;
  readonly speed: number;
  readonly color: number;
}

const BIOME_FAR_KEYS: Readonly<Record<BiomeId, ProceduralTextureKey>> = Object.freeze({
  starter_forest: ASSET_KEYS.BG_FOREST_FAR,
  fire_volcanic: ASSET_KEYS.BG_VOLCANIC_FAR,
  water_coast: ASSET_KEYS.BG_COAST_FAR,
  earth_highlands: ASSET_KEYS.BG_HIGHLANDS_FAR,
  air_sky: ASSET_KEYS.BG_SKY_FAR,
  frost_glacier: ASSET_KEYS.BG_FROST_FAR,
  storm_peaks: ASSET_KEYS.BG_STORM_FAR,
  void_rift: ASSET_KEYS.BG_VOID_FAR,
  crimson_ruins: ASSET_KEYS.BG_CRIMSON_FAR,
});

const BIOME_MID_KEYS: Readonly<Record<BiomeId, ProceduralTextureKey>> = Object.freeze({
  starter_forest: ASSET_KEYS.BG_FOREST_MID,
  fire_volcanic: ASSET_KEYS.BG_VOLCANIC_MID,
  water_coast: ASSET_KEYS.BG_COAST_MID,
  earth_highlands: ASSET_KEYS.BG_HIGHLANDS_MID,
  air_sky: ASSET_KEYS.BG_SKY_MID,
  frost_glacier: ASSET_KEYS.BG_FROST_MID,
  storm_peaks: ASSET_KEYS.BG_STORM_MID,
  void_rift: ASSET_KEYS.BG_VOID_MID,
  crimson_ruins: ASSET_KEYS.BG_CRIMSON_MID,
});

function buildDeterministicStars(count: number): readonly StarSpec[] {
  const list: StarSpec[] = [];
  let seed = 0x1a2b3c4d;
  const next = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < count; i += 1) {
    const colorRoll = next();
    const color =
      colorRoll > 0.78 ? 0xbae6fd : colorRoll > 0.56 ? 0xfef08a : 0xf8fafc;
    list.push({
      normX: 0.03 + next() * 0.94,
      normY: 0.04 + next() * 0.54,
      size: next() > 0.72 ? 2 : 1,
      phase: next() * Math.PI * 2,
      speed: 1.4 + next() * 2.4,
      color,
    });
  }
  return list;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (hexA >> 16) & 0xff;
  const ag = (hexA >> 8) & 0xff;
  const ab = hexA & 0xff;
  const br = (hexB >> 16) & 0xff;
  const bg = (hexB >> 8) & 0xff;
  const bb = hexB & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const b = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | b;
}

/**
 * v1.7.0 — 6-Biome Crossfading Pixel-Art Parallax + Smooth Dawn/Day/Sunset/Night Sky +
 * Sun/Moon Arcs + Stars + Frost Glacier Aurora Borealis + Underground Backdrop.
 * Preallocates all Phaser objects once with zero per-frame allocations.
 */
export class BiomeParallaxBackground {
  private readonly scene: Phaser.Scene;
  private readonly skyGfx: Phaser.GameObjects.Graphics;
  private readonly celestialGfx: Phaser.GameObjects.Graphics;
  private readonly cloudLayer: Phaser.GameObjects.TileSprite;
  private readonly farLayers: Record<BiomeId, Phaser.GameObjects.TileSprite>;
  private readonly farSkirtGfx: Phaser.GameObjects.Graphics;
  private readonly midLayers: Record<BiomeId, Phaser.GameObjects.TileSprite>;
  private readonly midSkirtGfx: Phaser.GameObjects.Graphics;
  private forestSkyLayer: Phaser.GameObjects.TileSprite | null = null;
  private forestTreesLayer: Phaser.GameObjects.TileSprite | null = null;
  private forestTreesDisplayH = 256;
  private readonly fireflyGfx: Phaser.GameObjects.Graphics;
  private readonly fireflies: readonly ForestFireflySpec[];
  private readonly undergroundGfx: Phaser.GameObjects.Graphics;
  private readonly stars: readonly StarSpec[];

  private weights: BiomeBlendWeights = createInitialBiomeWeights('starter_forest');
  private quality: GraphicsQuality = 'high';
  private camWidth = 1280;
  private camHeight = 720;
  private viewWidth = 640;
  private viewHeight = 360;
  private animTimeSec = 0;
  private cloudDriftX = 0;
  private lastSkySig = '';
  private eventFlashRemainingSec = 0;
  private eventFlashDurationSec = 0.24;
  private eventFlashNormX = 0.5;
  private destroyed = false;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.stars = buildDeterministicStars(38);
    this.fireflies = buildForestFireflies(18);

    this.skyGfx = scene.add.graphics().setScrollFactor(0, 0).setDepth(-32);
    this.celestialGfx = scene.add.graphics().setScrollFactor(0, 0).setDepth(-28);

    const cloudKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.BG_CLOUDS);
    this.cloudLayer = scene.add
      .tileSprite(0, 0, 512, 96, cloudKey)
      .setOrigin(0.5, 0)
      .setScrollFactor(0, 0)
      .setDepth(-24);

    const farMap = {} as Record<BiomeId, Phaser.GameObjects.TileSprite>;
    const midMap = {} as Record<BiomeId, Phaser.GameObjects.TileSprite>;

    for (const biomeId of ALL_PARALLAX_BIOME_IDS) {
      const farKey = assetRegistry.ensureTexture(scene, BIOME_FAR_KEYS[biomeId]);
      const midKey = assetRegistry.ensureTexture(scene, BIOME_MID_KEYS[biomeId]);

      const farSprite = scene.add
        .tileSprite(0, 0, 512, PARALLAX_FAR_HEIGHT, farKey)
        .setOrigin(0.5, 0)
        .setScrollFactor(0, 0)
        .setDepth(-20)
        .setVisible(biomeId === 'starter_forest');

      const midSprite = scene.add
        .tileSprite(0, 0, 512, PARALLAX_MID_HEIGHT, midKey)
        .setOrigin(0.5, 0)
        .setScrollFactor(0, 0)
        .setDepth(-14)
        .setVisible(biomeId === 'starter_forest');

      farMap[biomeId] = farSprite;
      midMap[biomeId] = midSprite;
    }

    this.farLayers = farMap;
    this.farSkirtGfx = scene.add.graphics().setScrollFactor(0, 0).setDepth(-19);
    this.midLayers = midMap;
    this.midSkirtGfx = scene.add.graphics().setScrollFactor(0, 0).setDepth(-13);
    this.fireflyGfx = scene.add
      .graphics()
      .setScrollFactor(0, 0)
      .setDepth(-10)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.undergroundGfx = scene.add.graphics().setScrollFactor(0, 0).setDepth(-8);
    this.refreshPixelBackgrounds();
  }

  /** v5.1.0: Attaches real CC0 16-bit pixel-art forest parallax layers (NEAREST) with graceful procedural fallback. */
  public refreshPixelBackgrounds(): void {
    if (this.destroyed) {
      return;
    }
    if (!this.forestSkyLayer && pixelSpriteLoader.hasLoadedTexture(this.scene, PIXEL_BG_KEYS.FOREST_SKY)) {
      this.forestSkyLayer = this.scene.add
        .tileSprite(this.camWidth * 0.5, 0, this.viewWidth + 32, this.viewHeight + 32, PIXEL_BG_KEYS.FOREST_SKY)
        .setOrigin(0.5, 0)
        .setScrollFactor(0, 0)
        .setDepth(-30)
        .setVisible(false);
    }
    if (!this.forestTreesLayer && pixelSpriteLoader.hasLoadedTexture(this.scene, PIXEL_BG_KEYS.FOREST_TREES)) {
      this.forestTreesLayer = this.scene.add
        .tileSprite(this.camWidth * 0.5, 0, this.viewWidth + 32, 256, PIXEL_BG_KEYS.FOREST_TREES)
        .setOrigin(0.5, 0)
        .setScrollFactor(0, 0)
        .setDepth(-14)
        .setVisible(false);
    }
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.lastSkySig = '';
  }

  public snapToBiome(biomeId: BiomeId): void {
    this.weights = createInitialBiomeWeights(biomeId);
  }

  public getWeights(): Readonly<BiomeBlendWeights> {
    return this.weights;
  }

  public getBiomeBlendSummary(): string {
    return formatParallaxWeightsSummary(this.weights);
  }

  public triggerLightningFlash(normX?: number): void {
    if (this.destroyed) {
      return;
    }
    this.eventFlashDurationSec = 0.24;
    this.eventFlashRemainingSec = 0.24;
    this.eventFlashNormX =
      typeof normX === 'number' && Number.isFinite(normX)
        ? Math.max(0.1, Math.min(0.9, normX))
        : 0.14 + Math.random() * 0.72;
  }

  public resize(width: number, height: number, activeZoom: number): void {
    if (this.destroyed) {
      return;
    }
    const safeZoom = Math.max(0.5, Number.isFinite(activeZoom) ? activeZoom : 2);
    this.camWidth = Math.max(1, width);
    this.camHeight = Math.max(1, height);
    this.viewWidth = Math.ceil(this.camWidth / safeZoom) + 32;
    this.viewHeight = Math.ceil(this.camHeight / safeZoom) + 32;
    this.lastSkySig = '';

    const cx = this.camWidth * 0.5;
    const top = this.camHeight * 0.5 - this.viewHeight * 0.5;

    this.cloudLayer.setPosition(cx, top + Math.round(this.viewHeight * 0.08));
    this.cloudLayer.setSize(this.viewWidth + 32, 96);

    for (const biomeId of ALL_PARALLAX_BIOME_IDS) {
      this.farLayers[biomeId].setPosition(cx, top + Math.round(this.viewHeight * 0.34));
      this.farLayers[biomeId].setSize(this.viewWidth + 32, PARALLAX_FAR_HEIGHT);

      this.midLayers[biomeId].setPosition(cx, top + Math.round(this.viewHeight * 0.48));
      this.midLayers[biomeId].setSize(this.viewWidth + 32, PARALLAX_MID_HEIGHT);
    }

    this.refreshPixelBackgrounds();

    if (this.forestSkyLayer) {
      const skyScale = Math.max(1, (this.viewHeight + 16) / 272);
      this.forestSkyLayer.setPosition(cx, top);
      this.forestSkyLayer.setSize(this.viewWidth + 32, this.viewHeight + 32);
      this.forestSkyLayer.setTileScale(skyScale, skyScale);
    }

    if (this.forestTreesLayer) {
      const treesScale = Math.max(0.85, (this.viewHeight * 0.78) / 256);
      this.forestTreesDisplayH = Math.ceil(256 * treesScale);
      this.forestTreesLayer.setPosition(cx, top + this.viewHeight - this.forestTreesDisplayH);
      this.forestTreesLayer.setSize(this.viewWidth + 32, this.forestTreesDisplayH);
      this.forestTreesLayer.setTileScale(treesScale, treesScale);
    }
  }

  public update(ctx: ParallaxUpdateContext): void {
    if (this.destroyed) {
      return;
    }

    const dtSec = Math.max(0, Math.min(0.1, Number.isFinite(ctx.dtSec) ? ctx.dtSec : 0));
    this.animTimeSec += dtSec;
    if (this.eventFlashRemainingSec > 0) {
      this.eventFlashRemainingSec = Math.max(0, this.eventFlashRemainingSec - dtSec);
    }

    // 1. Smoothly crossfade 6 biome parallax weights over ~1.25s
    this.weights = stepBiomeBlendWeights(this.weights, ctx.targetBiomeId, dtSec, 1.25);

    // 2. Surface visibility & underground darkening
    const depthBelowSurface = ctx.centerWorldY - (ctx.surfaceEndWorldY - 64);
    const camSurfaceVis =
      depthBelowSurface > 0 ? Math.max(0, 1 - depthBelowSurface / 220) : 1;
    const undergroundDarken = computeUndergroundDarkenFactor(
      ctx.layer,
      ctx.playerTileY,
      ctx.worldHeight
    );
    const surfaceVisibility = Math.max(0, Math.min(1, camSurfaceVis * (1 - undergroundDarken * 0.85)));

    // 3. Sky gradient + biome horizon haze + celestial math
    const palette = computeSkyPalette(
      ctx.minuteOfDay,
      ctx.weatherType,
      ctx.activeMajorEventId,
      this.weights
    );
    const celestial = computeCelestialPosition(ctx.minuteOfDay);

    const left = Math.floor(this.camWidth * 0.5 - this.viewWidth * 0.5);
    const top = Math.floor(this.camHeight * 0.5 - this.viewHeight * 0.5);
    const w = this.viewWidth;
    const h = this.viewHeight;
    const viewBottom = top + h + 32;

    // Redraw banded pixel sky gradient only when palette/size/quality changes
    const skySig = `${palette.zenithHex}:${palette.midHex}:${palette.horizonHex}:${w}x${h}:${this.quality}`;
    if (skySig !== this.lastSkySig) {
      this.lastSkySig = skySig;
      this.drawSkyGradient(left, top, w, h, palette.zenithHex, palette.midHex, palette.horizonHex);
    }

    // 4. Celestial layer (Sun, Moon, Stars, Frost Glacier Aurora)
    this.drawCelestialLayer(
      left,
      top,
      w,
      h,
      celestial,
      surfaceVisibility,
      ctx.weatherType,
      ctx.activeMajorEventId
    );

    // 5. Drifting pixel clouds (high quality only, wide 512px non-repeating tile)
    const showClouds = this.quality === 'high' && surfaceVisibility > 0.02;
    if (showClouds) {
      const windSpeed =
        ctx.weatherType === 'windy'
          ? 18
          : ctx.activeMajorEventId === 'thunderstorm_event'
            ? 16
            : ctx.weatherType === 'rain' || ctx.activeMajorEventId === 'blizzard_event'
              ? 12
              : 5;
      this.cloudDriftX = (this.cloudDriftX + dtSec * windSpeed) % 512;
      this.cloudLayer.setVisible(true);
      this.cloudLayer.tilePositionX = ctx.scrollX * 0.04 + this.cloudDriftX;
      this.cloudLayer.setAlpha(palette.cloudAlpha * surfaceVisibility * 0.88);
      this.cloudLayer.setTint(palette.mountainTintHex);
    } else {
      this.cloudLayer.setVisible(false);
    }

    // 6. 7-biome crossfading far & mid silhouette parallax layers aligned to local surfaceY
    const vLayout = computeParallaxVerticalOffset(
      this.camHeight,
      this.viewHeight,
      ctx.horizonY,
      ctx.centerWorldY,
      ctx.localSurfaceWorldY
    );
    const farY = vLayout.farY;
    const midY = vLayout.midY;

    const allowMidLayers = this.quality !== 'performance';
    const farTileX = ctx.scrollX * 0.14;
    const midTileX = ctx.scrollX * 0.3;

    // In performance mode, render only the dominant single far silhouette layer (<= 1 horizon layer)
    let dominantBiome: BiomeId = ctx.targetBiomeId;
    if (this.quality === 'performance') {
      let bestW = -1;
      for (const b of ALL_PARALLAX_BIOME_IDS) {
        if (this.weights[b] > bestW) {
          bestW = this.weights[b];
          dominantBiome = b;
        }
      }
    }

    const forestWeight = this.weights.starter_forest ?? 0;
    const hasPixelForestBg = this.forestSkyLayer !== null && this.forestTreesLayer !== null;

    for (const biomeId of ALL_PARALLAX_BIOME_IDS) {
      const farSprite = this.farLayers[biomeId];
      const midSprite = this.midLayers[biomeId];
      const weight = this.weights[biomeId];

      // When real 16-bit PNG forest parallax layers are loaded, they replace procedural starter_forest hills
      if (biomeId === 'starter_forest' && hasPixelForestBg) {
        farSprite.setVisible(false);
        midSprite.setVisible(false);
        continue;
      }

      const farAlpha =
        this.quality === 'performance'
          ? biomeId === dominantBiome
            ? surfaceVisibility
            : 0
          : weight * surfaceVisibility;

      if (farAlpha >= 0.015) {
        farSprite.setVisible(true);
        farSprite.y = farY;
        farSprite.tilePositionX = farTileX;
        farSprite.setAlpha(farAlpha);
        farSprite.setTint(palette.mountainTintHex);
      } else {
        farSprite.setVisible(false);
      }

      const midAlpha = allowMidLayers ? weight * surfaceVisibility : 0;
      if (midAlpha >= 0.015) {
        midSprite.setVisible(true);
        midSprite.y = midY;
        midSprite.tilePositionX = midTileX;
        midSprite.setAlpha(midAlpha);
        midSprite.setTint(palette.midLayerTintHex);
      } else {
        midSprite.setVisible(false);
      }
    }

    // 6b. Continuous bottom skirt fills extending all the way past viewport bottom
    this.farSkirtGfx.clear();
    this.midSkirtGfx.clear();
    const nonForestSkirtAlpha = hasPixelForestBg
      ? surfaceVisibility * Math.max(0, 1 - forestWeight)
      : surfaceVisibility;
    if (nonForestSkirtAlpha >= 0.015) {
      const skirtColors = computeBlendedSkirtColors(
        this.weights,
        palette.mountainTintHex,
        palette.midLayerTintHex
      );
      const farSkirtH = Math.max(0, viewBottom - vLayout.farSkirtTopY);
      if (farSkirtH > 0) {
        this.farSkirtGfx.fillStyle(skirtColors.farSkirtHex, nonForestSkirtAlpha);
        this.farSkirtGfx.fillRect(left - 16, vLayout.farSkirtTopY, w + 32, farSkirtH);
      }
      if (allowMidLayers) {
        const midSkirtH = Math.max(0, viewBottom - vLayout.midSkirtTopY);
        if (midSkirtH > 0) {
          this.midSkirtGfx.fillStyle(skirtColors.midSkirtHex, nonForestSkirtAlpha);
          this.midSkirtGfx.fillRect(left - 16, vLayout.midSkirtTopY, w + 32, midSkirtH);
        }
      }
    }

    // 6c. v5.1.0 Real 16-Bit Pixel-Art Forest Parallax (bg_forest_sky.png + bg_forest_trees.png)
    const pixelForestAlpha = forestWeight * surfaceVisibility;
    if (this.forestSkyLayer) {
      if (pixelForestAlpha >= 0.015) {
        const skyTint = lerpHex(0xffffff, palette.mountainTintHex, 0.72);
        this.forestSkyLayer.setVisible(true);
        this.forestSkyLayer.y = top;
        this.forestSkyLayer.tilePositionX = ctx.scrollX * 0.06;
        this.forestSkyLayer.setAlpha(pixelForestAlpha);
        this.forestSkyLayer.setTint(skyTint);
      } else {
        this.forestSkyLayer.setVisible(false);
      }
    }
    if (this.forestTreesLayer) {
      const treesAlpha = allowMidLayers ? pixelForestAlpha : pixelForestAlpha * 0.92;
      if (treesAlpha >= 0.015) {
        const treeTint = lerpHex(0xffffff, palette.midLayerTintHex, 0.76);
        const verticalDelta = Math.max(
          -18,
          Math.min(28, Math.round((midY - (top + h * 0.48)) * 0.45))
        );
        const treesY = top + h - this.forestTreesDisplayH + 14 + verticalDelta;
        this.forestTreesLayer.setVisible(true);
        this.forestTreesLayer.y = treesY;
        this.forestTreesLayer.tilePositionX = ctx.scrollX * 0.24;
        this.forestTreesLayer.setAlpha(treesAlpha);
        this.forestTreesLayer.setTint(treeTint);
        const underTreesY = treesY + this.forestTreesDisplayH - 2;
        if (underTreesY < viewBottom) {
          this.midSkirtGfx.fillStyle(lerpHex(0x163824, treeTint, 0.35), treesAlpha);
          this.midSkirtGfx.fillRect(left - 16, underTreesY, w + 32, viewBottom - underTreesY);
        }
      } else {
        this.forestTreesLayer.setVisible(false);
      }
    }

    this.fireflyGfx.clear();
    if (this.quality !== 'performance' && forestWeight * surfaceVisibility > 0.06) {
      const moteAlphaBase = forestWeight * surfaceVisibility * 0.62;
      const moteCount = this.quality === 'high' ? this.fireflies.length : 9;
      for (let i = 0; i < moteCount; i += 1) {
        const ff = this.fireflies[i];
        const pulse = 0.42 + 0.58 * Math.sin(this.animTimeSec * 2.4 + ff.phase);
        const a = moteAlphaBase * pulse;
        if (a <= 0.03) continue;
        const wrappedX = (((ff.normX - (ctx.scrollX * 0.00032) + this.animTimeSec * ff.driftSpeed) % 1) + 1) % 1;
        const fx = left + wrappedX * w;
        const fy = top + ff.normY * h + Math.sin(this.animTimeSec * 1.45 + ff.phase) * ff.bobAmp;
        this.fireflyGfx.fillStyle(ff.color, a * 0.35);
        this.fireflyGfx.fillCircle(fx, fy, ff.radius * 2.4);
        this.fireflyGfx.fillStyle(0xffffff, a * 0.88);
        this.fireflyGfx.fillCircle(fx, fy, ff.radius * 0.65);
      }
    }

    // 7. Underground rock & lava-world backdrop darkening
    this.drawUndergroundBackdrop(left, top, w, h, undergroundDarken, ctx.layer);
  }

  private drawSkyGradient(
    left: number,
    top: number,
    width: number,
    height: number,
    zenithHex: number,
    midHex: number,
    horizonHex: number
  ): void {
    this.skyGfx.clear();
    const bands = this.quality === 'performance' ? 4 : 10;
    const bandH = Math.ceil(height / bands) + 1;

    for (let i = 0; i < bands; i += 1) {
      const t = bands <= 1 ? 0 : i / (bands - 1);
      const color =
        t < 0.5
          ? lerpHex(zenithHex, midHex, t * 2)
          : lerpHex(midHex, horizonHex, (t - 0.5) * 2);
      this.skyGfx.fillStyle(color, 1);
      this.skyGfx.fillRect(left, top + Math.floor((height * i) / bands), width, bandH);
    }
  }

  private drawCelestialLayer(
    left: number,
    top: number,
    width: number,
    height: number,
    celestial: ReturnType<typeof computeCelestialPosition>,
    surfaceVisibility: number,
    weatherType: WeatherType,
    activeMajorEventId: WorldEventId | null
  ): void {
    this.celestialGfx.clear();
    if (surfaceVisibility <= 0.02) {
      return;
    }

    const skyHeight = height * 0.72;
    const weatherDim =
      activeMajorEventId === 'thunderstorm_event'
        ? 0.42
        : weatherType === 'rain' || activeMajorEventId === 'blizzard_event'
          ? 0.52
          : weatherType === 'ash_breeze'
            ? 0.65
            : 1;

    // 1. Twinkling pixel stars (high & balanced)
    if (this.quality !== 'performance' && celestial.starAlpha > 0.02) {
      const baseStarAlpha = celestial.starAlpha * surfaceVisibility * weatherDim;
      for (let i = 0; i < this.stars.length; i += 1) {
        const s = this.stars[i];
        const twinkle = 0.58 + 0.42 * Math.sin(this.animTimeSec * s.speed + s.phase);
        const alpha = baseStarAlpha * twinkle;
        if (alpha <= 0.04) {
          continue;
        }
        const sx = Math.round(left + s.normX * width);
        const sy = Math.round(top + s.normY * skyHeight);
        this.celestialGfx.fillStyle(s.color, alpha);
        this.celestialGfx.fillRect(sx, sy, s.size, s.size);
      }
    }

    // 2. Frost Glacier Night Aurora Borealis ribbons (high quality only)
    const frostWeight = this.weights.frost_glacier ?? 0;
    const auroraIntensity = frostWeight * celestial.auroraAlpha * surfaceVisibility;
    if (this.quality === 'high' && auroraIntensity > 0.05) {
      const ribbons = 24;
      const stepW = Math.max(6, Math.ceil(width / ribbons));
      for (let i = 0; i < ribbons; i += 1) {
        const u = i / ribbons;
        const wave1 = Math.sin(u * Math.PI * 3.2 + this.animTimeSec * 0.85);
        const wave2 = Math.cos(u * Math.PI * 5.0 - this.animTimeSec * 0.55);
        const rx = left + i * stepW;
        const ry = Math.round(top + height * (0.1 + 0.07 * wave1 + 0.03 * wave2));
        const rh = Math.round(height * (0.16 + 0.06 * Math.abs(wave2)));
        const edgeFade = Math.sin(u * Math.PI);
        const a = auroraIntensity * edgeFade * 0.34;
        if (a <= 0.015) {
          continue;
        }
        // Emerald-cyan upper band + soft violet-blue lower shimmer
        this.celestialGfx.fillStyle(0x2dd4bf, a);
        this.celestialGfx.fillRect(rx, ry, stepW + 1, Math.round(rh * 0.55));
        this.celestialGfx.fillStyle(0x38bdf8, a * 0.82);
        this.celestialGfx.fillRect(rx, ry + Math.round(rh * 0.42), stepW + 1, Math.round(rh * 0.45));
        this.celestialGfx.fillStyle(0xa855f7, a * 0.5);
        this.celestialGfx.fillRect(rx, ry + Math.round(rh * 0.72), stepW + 1, Math.round(rh * 0.35));
      }
    }

    // 2b. Storm Peaks distant horizon lightning silhouette flashes (v1.8.0)
    const stormWeight = this.weights.storm_peaks ?? 0;
    if (this.quality !== 'performance' && stormWeight * surfaceVisibility > 0.05) {
      // Deterministic periodic pulse every ~4.6s with a crisp double-flicker
      const cycle = this.animTimeSec % 4.6;
      const isFlashA = cycle >= 0.08 && cycle <= 0.2;
      const isFlashB = cycle >= 0.27 && cycle <= 0.36;
      if (isFlashA || isFlashB) {
        const flashIntensity = (isFlashA ? 1 : 0.72) * stormWeight * surfaceVisibility;
        const cycleIdx = Math.floor(this.animTimeSec / 4.6);
        const boltNormX = 0.16 + ((cycleIdx * 37) % 68) / 100;
        const bx = Math.round(left + boltNormX * width);
        const byTop = Math.round(top + height * 0.12);
        const byBot = Math.round(top + height * 0.56);

        // Soft violet-gold sky backlight behind distant clouds
        this.celestialGfx.fillStyle(0xfef08a, flashIntensity * 0.14);
        this.celestialGfx.fillRect(left, top, width, Math.round(height * 0.62));
        this.celestialGfx.fillStyle(0xa855f7, flashIntensity * 0.12);
        this.celestialGfx.fillRect(bx - 36, byTop, 72, byBot - byTop);

        // Distant horizon zigzag silhouette bolt
        const segs = 6;
        let prevX = bx;
        let prevY = byTop;
        this.celestialGfx.lineStyle(2, 0xfde047, flashIntensity * 0.65);
        for (let s = 1; s <= segs; s += 1) {
          const t = s / segs;
          const jitter = ((s % 2 === 0 ? 1 : -1) * (5 + ((cycleIdx + s * 3) % 7)));
          const nx = Math.round(bx + (s === segs ? 0 : jitter));
          const ny = Math.round(byTop + (byBot - byTop) * t);
          this.celestialGfx.lineBetween(prevX, prevY, nx, ny);
          prevX = nx;
          prevY = ny;
        }
      }
    }

    // 2c. v1.8.1 Synced Thunderstorm World Event distant horizon lightning bolt
    if (this.eventFlashRemainingSec > 0 && surfaceVisibility > 0.04) {
      const k = Math.max(0, Math.min(1, this.eventFlashRemainingSec / this.eventFlashDurationSec));
      const intensity = k * surfaceVisibility;
      if (this.quality === 'performance') {
        this.celestialGfx.fillStyle(0xfef9c3, intensity * 0.09);
        this.celestialGfx.fillRect(left, top, width, Math.round(height * 0.55));
      } else {
        const bx = Math.round(left + this.eventFlashNormX * width);
        const byTop = Math.round(top + height * 0.08);
        const byBot = Math.round(top + height * 0.58);
        this.celestialGfx.fillStyle(0xfef9c3, intensity * 0.16);
        this.celestialGfx.fillRect(left, top, width, Math.round(height * 0.64));
        this.celestialGfx.fillStyle(0x38bdf8, intensity * 0.14);
        this.celestialGfx.fillRect(bx - 42, byTop, 84, byBot - byTop);
        const segs = 7;
        let prevX = bx;
        let prevY = byTop;
        this.celestialGfx.lineStyle(2.5, 0xfef08a, intensity * 0.9);
        for (let s = 1; s <= segs; s += 1) {
          const t = s / segs;
          const jitter = (s % 2 === 0 ? 1 : -1) * (6 + ((s * 5) % 8));
          const nx = Math.round(bx + (s === segs ? 0 : jitter));
          const ny = Math.round(byTop + (byBot - byTop) * t);
          this.celestialGfx.lineBetween(prevX, prevY, nx, ny);
          prevX = nx;
          prevY = ny;
        }
      }
    }

    // 3. Clean circular Pixel Sun with soft golden corona & translucent light rays (zero dark square border)
    if (celestial.sunVisible && celestial.sunAlpha > 0.02) {
      const sunA = celestial.sunAlpha * surfaceVisibility * weatherDim;
      const sx = Math.round(left + celestial.sunNormX * width);
      const sy = Math.round(top + celestial.sunNormY * skyHeight);
      const sunHalo = activeMajorEventId === 'blood_night' ? 0xef4444 : 0xfde047;
      const sunMid = activeMajorEventId === 'blood_night' ? 0xf87171 : 0xfbbf24;
      const sunCore = activeMajorEventId === 'blood_night' ? 0xfecaca : 0xfefce8;

      // Soft concentric atmospheric glow
      this.celestialGfx.fillStyle(sunHalo, sunA * 0.14);
      this.celestialGfx.fillCircle(sx, sy, 20);
      this.celestialGfx.fillStyle(sunMid, sunA * 0.28);
      this.celestialGfx.fillCircle(sx, sy, 13);
      // Translucent cardinal & diagonal rays
      this.celestialGfx.fillStyle(sunHalo, sunA * 0.24);
      this.celestialGfx.fillRect(sx - 1, sy - 17, 2, 34);
      this.celestialGfx.fillRect(sx - 17, sy - 1, 34, 2);
      // Crisp bright solar disc
      this.celestialGfx.fillStyle(sunMid, sunA * 0.85);
      this.celestialGfx.fillCircle(sx, sy, 8);
      this.celestialGfx.fillStyle(sunCore, sunA);
      this.celestialGfx.fillCircle(sx, sy, 6);
    }

    // 4. Clean circular Pixel Moon (with blood-moon tint during blood_night)
    if (celestial.moonVisible && celestial.moonAlpha > 0.02) {
      const moonA = celestial.moonAlpha * surfaceVisibility * weatherDim;
      const mx = Math.round(left + celestial.moonNormX * width);
      const my = Math.round(top + celestial.moonNormY * skyHeight);
      const isBloodMoon = activeMajorEventId === 'blood_night';
      const glowColor = isBloodMoon ? 0xef4444 : 0xbae6fd;
      const bodyColor = isBloodMoon ? 0xfca5a5 : 0xe2e8f0;
      const shadowColor = isBloodMoon ? 0x7f1d1d : 0x1e293b;

      this.celestialGfx.fillStyle(glowColor, moonA * 0.16);
      this.celestialGfx.fillCircle(mx, my, 14);
      this.celestialGfx.fillStyle(bodyColor, moonA);
      this.celestialGfx.fillCircle(mx, my, 7);
      // Crescent shadow cutout + subtle craters
      this.celestialGfx.fillStyle(shadowColor, moonA * 0.65);
      this.celestialGfx.fillCircle(mx + 3, my - 1, 5);
      this.celestialGfx.fillStyle(0x94a3b8, moonA * 0.45);
      this.celestialGfx.fillRect(mx - 4, my - 2, 2, 2);
      this.celestialGfx.fillRect(mx - 2, my + 2, 2, 2);
    }
  }

  private drawUndergroundBackdrop(
    left: number,
    top: number,
    width: number,
    height: number,
    darkenFactor: number,
    layer: WorldLayer
  ): void {
    this.undergroundGfx.clear();
    if (darkenFactor <= 0.02) {
      return;
    }

    const isLavaWorld = layer === 'lava_world';
    const baseColor = isLavaWorld ? 0x1c0b09 : 0x0b101b;
    const baseAlpha = Math.min(0.94, darkenFactor * 0.94);

    this.undergroundGfx.fillStyle(baseColor, baseAlpha);
    this.undergroundGfx.fillRect(left, top, width, height);

    if (this.quality !== 'performance' && darkenFactor > 0.35) {
      // Subtle rocky strata horizontal stripes for subterranean atmosphere
      const strataColor = isLavaWorld ? 0x3b120e : 0x172033;
      const strataAlpha = Math.min(0.32, (darkenFactor - 0.35) * 0.45);
      this.undergroundGfx.fillStyle(strataColor, strataAlpha);
      for (let i = 0; i < 4; i += 1) {
        const y = Math.round(top + height * (0.18 + i * 0.22));
        this.undergroundGfx.fillRect(left, y, width, 6);
      }

      // Warm magma underglow rising from the bottom in lava_world
      if (isLavaWorld) {
        const pulse = 0.16 + 0.06 * Math.sin(this.animTimeSec * 2.2);
        this.undergroundGfx.fillStyle(0xea580c, pulse);
        this.undergroundGfx.fillRect(left, top + Math.round(height * 0.72), width, Math.round(height * 0.28));
        this.undergroundGfx.fillStyle(0xf97316, pulse * 0.8);
        this.undergroundGfx.fillRect(left, top + Math.round(height * 0.86), width, Math.round(height * 0.14));
      }
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.skyGfx.destroy();
    this.celestialGfx.destroy();
    this.cloudLayer.destroy();
    for (const biomeId of ALL_PARALLAX_BIOME_IDS) {
      this.farLayers[biomeId].destroy();
      this.midLayers[biomeId].destroy();
    }
    this.farSkirtGfx.destroy();
    this.midSkirtGfx.destroy();
    this.forestSkyLayer?.destroy();
    this.forestSkyLayer = null;
    this.forestTreesLayer?.destroy();
    this.forestTreesLayer = null;
    this.fireflyGfx.destroy();
    this.undergroundGfx.destroy();
  }
}
