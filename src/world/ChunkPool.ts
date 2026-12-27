import type Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry, type AssetKey } from '../assets/AssetRegistry';
import {
  BLOCK_ASSET_KEY_LUT,
  BLOCK_FOOTPRINT_H_LUT,
  BLOCK_FOOTPRINT_W_LUT,
  BLOCK_ID,
  BLOCK_SOLID_LUT,
  BLOCK_STATION_WORLD_FRAME_LUT,
  BLOCK_TRANSPARENT_LUT,
  WALL_ASSET_KEY_LUT,
} from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type { DisplayStandData } from '../data/types';
import { resolveArmorPaletteKey } from '../game/entities/armorVisualLogic';
import { isTurretBlockId } from '../systems/baseDefenseLogic';
import {
  computeLeafNeighborMaskFast,
  computeLeafVariationIndex,
  getLeafFrameKey,
  getLeafVariantForBlockId,
  getTreeBaseVariantAt,
  getTrunkBranchFrameKey,
  getTrunkVariantForBlockId,
  isLeafBlockId,
  isTreeTrunkBlockId,
  LEAF_TRUNK_JUNCTION_SHADOW_FRAME_KEY,
  measureTreeHeightTiles,
  TRUNK_CANOPY_SHADOW_FRAME_KEY,
  type LeafBiomeVariant,
} from '../assets/treeVisualLogic';
import {
  computeTallDoorWorldScale,
  computeTreeWorldScale,
  getTreeOverrideKeyForVariant,
  inspectStackedDoorAt,
  TALL_DOOR_CLOSED_KEY,
  TALL_DOOR_OPEN_KEY,
} from '../game/art/TileOverrideManifest';
import {
  BIT_BOTTOM,
  BIT_LEFT,
  BIT_RIGHT,
  BIT_TOP,
  computeSolidNeighborMaskFast,
} from './autoTileLogic';
import {
  CHUNK_PIXEL_SIZE,
  CHUNK_SIZE,
  ChunkPoolTracker,
  computeVisibleChunkRange,
  DEFAULT_CHUNK_MARGIN,
  FIXED_CHUNK_POOL_CAPACITY,
  MAX_DIRTY_CHUNKS_PER_FRAME,
  TILE_SIZE,
  type ChunkPoolMetrics,
  type ChunkSlot,
} from './ChunkPoolLogic';
import { MAX_LIQUID_LEVEL, type WorldData } from './WorldData';

const REDRAW_SAMPLE_WINDOW = 32;
const SKY_FACTOR_REDRAW_THRESHOLD = 0.05;
const LIGHT_LUT_STEPS = 60; // Maps effective light [0..15] in 0.25-step resolution

function buildLightTintLut(wallMultiplier: number): Uint32Array {
  const lut = new Uint32Array(LIGHT_LUT_STEPS + 1);
  for (let i = 0; i <= LIGHT_LUT_STEPS; i += 1) {
    const norm = i / LIGHT_LUT_STEPS;
    // v5.1.0: Readable cave ambient floor (~24% base visibility) so underground walls, ores,
    // and cave creatures stay legible instead of pitch-black, while torches/crystals still pop brightly.
    const brightness = (0.24 + 0.76 * Math.pow(norm, 1.15)) * wallMultiplier;
    const r = Math.max(36, Math.min(255, Math.round(255 * brightness)));
    const g = Math.max(40, Math.min(255, Math.round(255 * brightness)));
    const b = Math.max(48, Math.min(255, Math.round(255 * Math.min(1, brightness + (1 - norm) * 0.03))));
    lut[i] = (r << 16) | (g << 8) | b;
  }
  return lut;
}

const FG_LIGHT_TINT_LUT = buildLightTintLut(1.0);
const FG_INNER_AO_TINT_LUT = buildLightTintLut(0.84);
const BG_LIGHT_TINT_LUT = buildLightTintLut(0.84);

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function getCameraWorldViewport(camera: Phaser.Cameras.Scene2D.Camera): {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
} {
  const safeZoom = Math.max(0.25, camera.zoom || 1);
  const centerX = camera.scrollX + camera.width * 0.5;
  const centerY = camera.scrollY + camera.height * 0.5;
  const width = camera.width / safeZoom;
  const height = camera.height / safeZoom;
  return {
    left: centerX - width * 0.5,
    top: centerY - height * 0.5,
    width,
    height,
    centerX,
    centerY,
  };
}

/**
 * Fixed-pool 32x32 tile RenderTexture renderer for WorldData.
 * - Zero RenderTexture allocations during normal camera movement.
 * - Batch-draws bgWalls then fgBlocks via Phaser 3 RenderTexture beginDraw/batchDrawFrame/endDraw.
 * - Applies 0..15 skyLight/blockLight tinting using ambientSkyFactor.
 * - Enforces <= MAX_DIRTY_CHUNKS_PER_FRAME (2) during gameplay updates.
 */
export class ChunkPool {
  private readonly scene: Phaser.Scene;
  private readonly tracker: ChunkPoolTracker;
  private readonly surfaces: Phaser.GameObjects.RenderTexture[] = [];
  private readonly atlasKey: string;
  private world: WorldData | null = null;
  private ambientSkyFactor = 1.0;
  private lastQueuedSkyFactor = 1.0;
  private dynLightTileX = -9999;
  private dynLightTileY = -9999;
  private dynLightRadius = 0;
  private dynLightIntensity = 0;
  private lastRedrawMs = 0;
  private readonly redrawSamples: number[] = [];
  private redrawSampleIndex = 0;
  private destroyed = false;
  private displayStandReader: ((tx: number, ty: number) => DisplayStandData | undefined) | null = null;
  private turretEnabledReader: ((tx: number, ty: number) => boolean) | null = null;
  /** Single off-display-list stamp reused for drawing biome tree PNGs straight into ChunkPool RenderTextures. */
  private treeStamp: Phaser.GameObjects.Image | null = null;

  public constructor(scene: Phaser.Scene, _viewportWidth: number, _viewportHeight: number) {
    this.scene = scene;
    this.atlasKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.WORLD_TILE_ATLAS);
    this.treeStamp = scene.make.image({ key: ASSET_KEYS.TILE_DIRT, add: false });
    this.treeStamp.setOrigin(0.5, 1.0);

    // Strictly fixed 30-RT pool invariant across all desktop & mobile viewports;
    // ultrawide/4K safety is guaranteed via computeMinSafeZoomForPool(w, h, 30).
    this.tracker = new ChunkPoolTracker(FIXED_CHUNK_POOL_CAPACITY);
    this.allocateSurfacesUpTo(FIXED_CHUNK_POOL_CAPACITY);
  }

  public setDisplayStandReader(
    reader: ((tx: number, ty: number) => DisplayStandData | undefined) | null
  ): void {
    this.displayStandReader = reader;
  }

  public setTurretEnabledReader(
    reader: ((tx: number, ty: number) => boolean) | null
  ): void {
    this.turretEnabledReader = reader;
  }

  public bindWorld(
    world: WorldData,
    camera: Phaser.Cameras.Scene2D.Camera,
    ambientSkyFactor: number = this.ambientSkyFactor
  ): void {
    if (this.destroyed) {
      return;
    }

    this.world = world;
    this.ambientSkyFactor = Math.max(0, Math.min(1, ambientSkyFactor));
    this.lastQueuedSkyFactor = this.ambientSkyFactor;
    this.tracker.reset();
    for (const surface of this.surfaces) {
      surface.setVisible(false);
    }

    this.primeVisible(camera);
  }

  /**
   * Immediately prepares chunks covering the current viewport (used on boot, seed switch, and teleport).
   * Padded margin chunks stream in smoothly at <= 2/frame during update().
   */
  public primeVisible(camera: Phaser.Cameras.Scene2D.Camera): void {
    if (this.destroyed || !this.world) {
      return;
    }

    const view = getCameraWorldViewport(camera);
    const focusCx = view.centerX / CHUNK_PIXEL_SIZE;
    const focusCy = view.centerY / CHUNK_PIXEL_SIZE;

    const immediateRange = computeVisibleChunkRange(
      view.left,
      view.top,
      view.width,
      view.height,
      this.world.width,
      this.world.height,
      0,
      CHUNK_SIZE,
      TILE_SIZE
    );
    const immediateSync = this.tracker.syncVisibleRange(immediateRange, focusCx, focusCy);
    this.positionAssignedSlots(immediateSync.newlyAssignedSlots);

    const immediateCount =
      (immediateRange.maxCx - immediateRange.minCx + 1) *
      (immediateRange.maxCy - immediateRange.minCy + 1);
    const immediateBatch = this.tracker.popDirtyBatch(immediateCount, focusCx, focusCy);
    for (const slot of immediateBatch) {
      this.redrawSlot(slot);
    }

    const paddedRange = computeVisibleChunkRange(
      view.left,
      view.top,
      view.width,
      view.height,
      this.world.width,
      this.world.height,
      DEFAULT_CHUNK_MARGIN,
      CHUNK_SIZE,
      TILE_SIZE
    );
    const marginSync = this.tracker.syncVisibleRange(paddedRange, focusCx, focusCy);
    this.positionAssignedSlots(marginSync.newlyAssignedSlots);
  }

  public setAmbientSkyFactor(
    nextSkyFactor: number,
    immediate: boolean,
    camera: Phaser.Cameras.Scene2D.Camera
  ): void {
    if (this.destroyed || !this.world) {
      return;
    }

    const clamped = Math.max(0, Math.min(1, nextSkyFactor));
    const delta = Math.abs(clamped - this.lastQueuedSkyFactor);
    this.ambientSkyFactor = clamped;

    if (!immediate && delta < SKY_FACTOR_REDRAW_THRESHOLD) {
      return;
    }

    this.lastQueuedSkyFactor = clamped;

    for (const slot of this.tracker.getSlots()) {
      if (slot.assigned) {
        this.tracker.markChunkDirty(slot.cx, slot.cy);
      }
    }

    if (immediate) {
      const view = getCameraWorldViewport(camera);
      const focusCx = view.centerX / CHUNK_PIXEL_SIZE;
      const focusCy = view.centerY / CHUNK_PIXEL_SIZE;
      const visibleRange = computeVisibleChunkRange(
        view.left,
        view.top,
        view.width,
        view.height,
        this.world.width,
        this.world.height,
        0,
        CHUNK_SIZE,
        TILE_SIZE
      );
      const visibleCount =
        (visibleRange.maxCx - visibleRange.minCx + 1) *
        (visibleRange.maxCy - visibleRange.minCy + 1);
      const batch = this.tracker.popDirtyBatch(visibleCount, focusCx, focusCy);
      for (const slot of batch) {
        this.redrawSlot(slot);
      }
    }
  }

  public setDynamicPlayerLight(
    tileX: number,
    tileY: number,
    radiusTiles: number,
    intensity: number,
    camera?: Phaser.Cameras.Scene2D.Camera
  ): void {
    if (this.destroyed || !this.world) {
      return;
    }

    const qx = Math.floor(tileX);
    const qy = Math.floor(tileY);
    const qr = Math.max(0, Math.round(radiusTiles * 2) / 2);
    const qi = Math.max(0, Math.min(15, Math.round(intensity * 2) / 2));

    if (
      qx === this.dynLightTileX &&
      qy === this.dynLightTileY &&
      qr === this.dynLightRadius &&
      qi === this.dynLightIntensity
    ) {
      return;
    }

    const intensityJump = Math.abs(qi - this.dynLightIntensity) >= 2.5 || Math.abs(qr - this.dynLightRadius) >= 2;
    const prevX = this.dynLightTileX;
    const prevY = this.dynLightTileY;
    const prevR = this.dynLightRadius;

    this.dynLightTileX = qx;
    this.dynLightTileY = qy;
    this.dynLightRadius = qr;
    this.dynLightIntensity = qi;

    const markArea = (cxTile: number, cyTile: number, r: number): void => {
      if (r <= 0 || cxTile < -1000) {
        return;
      }
      const pad = Math.ceil(r);
      const minCx = Math.floor((cxTile - pad) / CHUNK_SIZE);
      const maxCx = Math.floor((cxTile + pad) / CHUNK_SIZE);
      const minCy = Math.floor((cyTile - pad) / CHUNK_SIZE);
      const maxCy = Math.floor((cyTile + pad) / CHUNK_SIZE);
      for (let cy = minCy; cy <= maxCy; cy += 1) {
        for (let cx = minCx; cx <= maxCx; cx += 1) {
          this.tracker.markChunkDirty(cx, cy);
        }
      }
    };

    markArea(prevX, prevY, prevR);
    markArea(qx, qy, qr);

    // When equipping/unequipping a Torch, refresh the overlapping chunks immediately so cave light responds on the same frame.
    if (intensityJump && camera) {
      const view = getCameraWorldViewport(camera);
      const focusCx = view.centerX / CHUNK_PIXEL_SIZE;
      const focusCy = view.centerY / CHUNK_PIXEL_SIZE;
      const batch = this.tracker.popDirtyBatch(MAX_DIRTY_CHUNKS_PER_FRAME, focusCx, focusCy);
      for (const slot of batch) {
        this.redrawSlot(slot);
      }
    }
  }

  public sampleDynamicLight(tileX: number, tileY: number): number {
    if (this.dynLightRadius <= 0 || this.dynLightIntensity <= 0) {
      return 0;
    }
    const dx = tileX - this.dynLightTileX;
    const dy = tileY - this.dynLightTileY;
    const distSq = dx * dx + dy * dy;
    const rSq = this.dynLightRadius * this.dynLightRadius;
    if (distSq >= rSq) {
      return 0;
    }
    const ratio = 1 - Math.sqrt(distSq) / this.dynLightRadius;
    return this.dynLightIntensity * ratio;
  }

  public handleResize(_viewportWidth: number, _viewportHeight: number): void {
    if (this.destroyed) {
      return;
    }
    // Pool remains strictly fixed at FIXED_CHUNK_POOL_CAPACITY (30 RTs); zero runtime RT allocations.
  }

  public markChunkDirty(cx: number, cy: number): void {
    if (this.destroyed || !this.world) {
      return;
    }
    this.tracker.markChunkDirty(cx, cy);
  }

  public invalidateAllAssignedChunks(camera?: Phaser.Cameras.Scene2D.Camera): void {
    if (this.destroyed || !this.world) {
      return;
    }
    for (const slot of this.tracker.getSlots()) {
      if (slot.assigned) {
        this.tracker.markChunkDirty(slot.cx, slot.cy);
      }
    }
    if (camera) {
      const view = getCameraWorldViewport(camera);
      const focusCx = view.centerX / CHUNK_PIXEL_SIZE;
      const focusCy = view.centerY / CHUNK_PIXEL_SIZE;
      const visibleRange = computeVisibleChunkRange(
        view.left,
        view.top,
        view.width,
        view.height,
        this.world.width,
        this.world.height,
        0,
        CHUNK_SIZE,
        TILE_SIZE
      );
      const visibleCount =
        (visibleRange.maxCx - visibleRange.minCx + 1) *
        (visibleRange.maxCy - visibleRange.minCy + 1);
      const batch = this.tracker.popDirtyBatch(visibleCount, focusCx, focusCy);
      for (const slot of batch) {
        this.redrawSlot(slot);
      }
    }
  }

  public markTileDirty(tileX: number, tileY: number): void {
    if (this.destroyed || !this.world) {
      return;
    }
    const cx = Math.floor(tileX / CHUNK_SIZE);
    const cy = Math.floor(tileY / CHUNK_SIZE);
    this.tracker.markChunkDirty(cx, cy);

    // v1.2.0 + v3.0.2: Ensure 4-bit auto-tile edges AND cross-chunk 3x2 multi-tile stations refresh cleanly on borders.
    const lx = tileX - cx * CHUNK_SIZE;
    const ly = tileY - cy * CHUNK_SIZE;
    const nearLeft = lx <= 2;
    const nearRight = lx >= CHUNK_SIZE - 3;
    const nearTop = ly <= 1;
    const nearBottom = ly >= CHUNK_SIZE - 2;
    if (nearLeft) {
      this.tracker.markChunkDirty(cx - 1, cy);
    }
    if (nearRight) {
      this.tracker.markChunkDirty(cx + 1, cy);
    }
    if (nearTop) {
      this.tracker.markChunkDirty(cx, cy - 1);
    }
    if (nearBottom) {
      this.tracker.markChunkDirty(cx, cy + 1);
    }
    if (nearRight && nearTop) {
      this.tracker.markChunkDirty(cx + 1, cy - 1);
    }
    if (nearLeft && nearBottom) {
      this.tracker.markChunkDirty(cx - 1, cy + 1);
    }
    if (nearRight && nearBottom) {
      this.tracker.markChunkDirty(cx + 1, cy + 1);
    }
    if (nearLeft && nearTop) {
      this.tracker.markChunkDirty(cx - 1, cy - 1);
    }
  }

  public update(camera: Phaser.Cameras.Scene2D.Camera): void {
    if (this.destroyed || !this.world) {
      return;
    }

    const view = getCameraWorldViewport(camera);
    const focusCx = view.centerX / CHUNK_PIXEL_SIZE;
    const focusCy = view.centerY / CHUNK_PIXEL_SIZE;

    const range = computeVisibleChunkRange(
      view.left,
      view.top,
      view.width,
      view.height,
      this.world.width,
      this.world.height,
      DEFAULT_CHUNK_MARGIN,
      CHUNK_SIZE,
      TILE_SIZE
    );

    const syncResult = this.tracker.syncVisibleRange(range, focusCx, focusCy);
    this.positionAssignedSlots(syncResult.newlyAssignedSlots);

    // Strictly enforce at most MAX_DIRTY_CHUNKS_PER_FRAME (2) redraws per frame.
    const batch = this.tracker.popDirtyBatch(MAX_DIRTY_CHUNKS_PER_FRAME, focusCx, focusCy);
    for (const slot of batch) {
      this.redrawSlot(slot);
    }
  }

  public getMetrics(): ChunkPoolMetrics {
    let avgMs = 0;
    if (this.redrawSamples.length > 0) {
      let sum = 0;
      for (let i = 0; i < this.redrawSamples.length; i += 1) {
        sum += this.redrawSamples[i];
      }
      avgMs = sum / this.redrawSamples.length;
    }

    return {
      poolSize: this.surfaces.length,
      activeChunks: this.tracker.getActiveCount(),
      dirtyQueueLength: this.tracker.getDirtyQueueLength(),
      lastRedrawMs: Math.round(this.lastRedrawMs * 100) / 100,
      avgRedrawMs: Math.round(avgMs * 100) / 100,
    };
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.world = null;
    this.tracker.reset();

    for (const surface of this.surfaces) {
      surface.destroy();
    }
    this.surfaces.length = 0;
    this.redrawSamples.length = 0;
    if (this.treeStamp) {
      this.treeStamp.destroy();
      this.treeStamp = null;
    }
  }

  private allocateSurfacesUpTo(targetCount: number): void {
    while (this.surfaces.length < targetCount) {
      const rt = this.scene.add.renderTexture(0, 0, CHUNK_PIXEL_SIZE, CHUNK_PIXEL_SIZE);
      rt.setOrigin(0, 0);
      rt.setDepth(5);
      rt.setVisible(false);
      // Phaser.Textures.FilterMode.NEAREST === 1 (crisp integer tiles with zero subpixel bleeding)
      rt.texture?.setFilter(1 as Phaser.Textures.FilterMode);
      this.surfaces.push(rt);
    }
  }

  private positionAssignedSlots(slots: readonly ChunkSlot[]): void {
    for (const slot of slots) {
      const surface = this.surfaces[slot.slotIndex];
      if (!surface) {
        continue;
      }
      surface.setPosition(slot.cx * CHUNK_PIXEL_SIZE, slot.cy * CHUNK_PIXEL_SIZE);
      surface.setVisible(true);
    }
  }

  private redrawSlot(slot: ChunkSlot): void {
    const world = this.world;
    const rt = this.surfaces[slot.slotIndex];
    if (!world || !rt) {
      return;
    }

    const startTime = nowMs();

    const startTileX = slot.cx * CHUNK_SIZE;
    const startTileY = slot.cy * CHUNK_SIZE;
    const endTileX = Math.min(world.width, startTileX + CHUNK_SIZE);
    const endTileY = Math.min(world.height, startTileY + CHUNK_SIZE);

    const worldWidth = world.width;
    const fgBlocks = world.fgBlocks;
    const bgWalls = world.bgWalls;
    const lightMap = world.lightMap;
    const atlasKey = this.atlasKey;
    const skyFactor = this.ambientSkyFactor;

    const dynX = this.dynLightTileX;
    const dynY = this.dynLightTileY;
    const dynR = this.dynLightRadius;
    const dynInt = this.dynLightIntensity;
    const dynR2 = dynR * dynR;
    const hasDynOverlap =
      dynR > 0 &&
      dynInt > 0 &&
      dynX + dynR >= startTileX &&
      dynX - dynR <= endTileX &&
      dynY + dynR >= startTileY &&
      dynY - dynR <= endTileY;

    rt.clear();
    rt.beginDraw();

    // Pass 1: Background walls with 0..15 effective light tinting
    for (let ty = startTileY; ty < endTileY; ty += 1) {
      const rowOffset = ty * worldWidth;
      const localY = (ty - startTileY) * TILE_SIZE;
      const dy = hasDynOverlap ? ty - dynY : 0;
      const dy2 = dy * dy;
      for (let tx = startTileX; tx < endTileX; tx += 1) {
        const idx = rowOffset + tx;
        const wallId = bgWalls[idx];
        if (wallId === 0) {
          continue;
        }
        const fgId = fgBlocks[idx];
        if (fgId !== 0 && fgId < BLOCK_TRANSPARENT_LUT.length && BLOCK_TRANSPARENT_LUT[fgId] === 0) {
          continue;
        }
        const wallFrame = WALL_ASSET_KEY_LUT[wallId];
        if (wallFrame) {
          const packed = lightMap[idx];
          const skyL = ((packed >>> 4) & 0x0f) * skyFactor;
          const blkL = packed & 0x0f;
          let eff = skyL > blkL ? skyL : blkL;
          if (hasDynOverlap) {
            const dx = tx - dynX;
            const d2 = dx * dx + dy2;
            if (d2 < dynR2) {
              const dynL = dynInt * (1 - Math.sqrt(d2) / dynR);
              if (dynL > eff) {
                eff = dynL;
              }
            }
          }
          const lutIdx = Math.min(LIGHT_LUT_STEPS, (eff * 4 + 0.5) | 0);
          rt.batchDrawFrame(
            atlasKey,
            wallFrame,
            (tx - startTileX) * TILE_SIZE,
            localY,
            1,
            BG_LIGHT_TINT_LUT[lutIdx]
          );
        }
      }
    }

    // Pass 2: Foreground blocks + v1.2.0 4-bit auto-tiling edge/corner/inner-AO overlays + v2.2.0 partial liquid heights
    // v5.1.2: Check which biome tree PNGs are loaded so Pass 2 skips blocky trunk/leaves for those biomes (automatic fallback if missing)
    const hasForestTreePng = this.scene.textures.exists('tree_forest');
    const hasAshTreePng = this.scene.textures.exists('tree_ash');
    const hasPineTreePng = this.scene.textures.exists('tree_pine');
    const hasPalmTreePng = this.scene.textures.exists('tree_palm');
    const hasAnyTreePng = hasForestTreePng || hasAshTreePng || hasPineTreePng || hasPalmTreePng;
    const hasTallClosedDoorPng = this.scene.textures.exists(TALL_DOOR_CLOSED_KEY);
    const hasTallOpenDoorPng = this.scene.textures.exists(TALL_DOOR_OPEN_KEY);
    const hasAnyTallDoorPng = hasTallClosedDoorPng || hasTallOpenDoorPng;
    const isVariantTreePngReady = (variant: LeafBiomeVariant | null): boolean => {
      switch (variant) {
        case 'forest':
          return hasForestTreePng;
        case 'ash':
          return hasAshTreePng;
        case 'pine':
          return hasPineTreePng;
        case 'palm':
          return hasPalmTreePng;
        default:
          return false;
      }
    };

    const worldHeight = world.height;
    const liquidLevels = world.liquidLevels;
    for (let ty = startTileY; ty < endTileY; ty += 1) {
      const rowOffset = ty * worldWidth;
      const localY = (ty - startTileY) * TILE_SIZE;
      const dy = hasDynOverlap ? ty - dynY : 0;
      const dy2 = dy * dy;
      for (let tx = startTileX; tx < endTileX; tx += 1) {
        const idx = rowOffset + tx;
        const fgId = fgBlocks[idx];
        if (fgId === 0) {
          continue;
        }
        // v3.0.2: Multi-tile stations are drawn at full 32x16 / 32x32 / 48x32 size in Pass 3.
        if (
          fgId < BLOCK_STATION_WORLD_FRAME_LUT.length &&
          BLOCK_STATION_WORLD_FRAME_LUT[fgId] !== null
        ) {
          continue;
        }
        // v5.1.3: Vertically stacked 1x2 / 1x3 doors use crisp non-stretched tall PNGs in Pass 4
        if (
          hasAnyTallDoorPng &&
          ((fgId === BLOCK_ID.WOODEN_DOOR_CLOSED && hasTallClosedDoorPng) ||
            (fgId === BLOCK_ID.WOODEN_DOOR_OPEN && hasTallOpenDoorPng))
        ) {
          const doorInfo = inspectStackedDoorAt(
            fgBlocks,
            worldWidth,
            worldHeight,
            tx,
            ty,
            BLOCK_ID.WOODEN_DOOR_CLOSED,
            BLOCK_ID.WOODEN_DOOR_OPEN
          );
          if (doorInfo.stackHeight >= 2) {
            continue;
          }
        }
        const leafVariant = getLeafVariantForBlockId(fgId);
        const trunkVariantForSkip = leafVariant === null ? getTrunkVariantForBlockId(fgId) : null;
        if (
          hasAnyTreePng &&
          (isVariantTreePngReady(leafVariant) || isVariantTreePngReady(trunkVariantForSkip))
        ) {
          // Drawn as a full biome PNG tree in Pass 4 with originX=0.5, originY=1.0
          continue;
        }
        let blockFrame = BLOCK_ASSET_KEY_LUT[fgId];
        if (leafVariant !== null) {
          const leafMask = computeLeafNeighborMaskFast(fgBlocks, worldWidth, worldHeight, tx, ty);
          const leafVar = computeLeafVariationIndex(tx, ty);
          blockFrame = getLeafFrameKey(leafVariant, leafMask, leafVar);
        } else if (fgId === BLOCK_ID.WATER || fgId === BLOCK_ID.LAVA) {
          const lvl = liquidLevels[idx];
          const aboveIdx = ty > 0 ? idx - worldWidth : -1;
          const hasLiquidAbove =
            aboveIdx >= 0 &&
            (fgBlocks[aboveIdx] === BLOCK_ID.WATER || fgBlocks[aboveIdx] === BLOCK_ID.LAVA) &&
            liquidLevels[aboveIdx] > 0;
          if (!hasLiquidAbove) {
            const clampedLvl = Math.max(1, Math.min(MAX_LIQUID_LEVEL, lvl || MAX_LIQUID_LEVEL));
            blockFrame =
              fgId === BLOCK_ID.WATER
                ? `tile_water_top_${clampedLvl}`
                : `tile_lava_top_${clampedLvl}`;
          }
        }
        if (blockFrame) {
          const packed = lightMap[idx];
          const skyL = ((packed >>> 4) & 0x0f) * skyFactor;
          const blkL = packed & 0x0f;
          let eff = skyL > blkL ? skyL : blkL;
          if (hasDynOverlap) {
            const dx = tx - dynX;
            const d2 = dx * dx + dy2;
            if (d2 < dynR2) {
              const dynL = dynInt * (1 - Math.sqrt(d2) / dynR);
              if (dynL > eff) {
                eff = dynL;
              }
            }
          }
          const lutIdx = Math.min(LIGHT_LUT_STEPS, (eff * 4 + 0.5) | 0);
          const localX = (tx - startTileX) * TILE_SIZE;
          const isSolid = fgId < BLOCK_SOLID_LUT.length && BLOCK_SOLID_LUT[fgId] === 1;
          const mask = isSolid
            ? computeSolidNeighborMaskFast(fgBlocks, worldWidth, worldHeight, tx, ty)
            : 0;
          const fgTint =
            isSolid && mask === 15 ? FG_INNER_AO_TINT_LUT[lutIdx] : FG_LIGHT_TINT_LUT[lutIdx];
          let drawTint = fgTint;
          if (
            isTurretBlockId(fgId) &&
            this.turretEnabledReader !== null &&
            !this.turretEnabledReader(tx, ty)
          ) {
            const r = (((fgTint >>> 16) & 0xff) * 0.48) | 0;
            const g = (((fgTint >>> 8) & 0xff) * 0.52) | 0;
            const b = ((fgTint & 0xff) * 0.62) | 0;
            drawTint = (r << 16) | (g << 8) | b;
          }
          rt.batchDrawFrame(atlasKey, blockFrame, localX, localY, 1, drawTint);

          // v4.0.1: Deeper underside shade on leaf tiles resting directly over a tree trunk
          if (
            leafVariant !== null &&
            ty + 1 < worldHeight &&
            isTreeTrunkBlockId(fgBlocks[idx + worldWidth])
          ) {
            rt.batchDrawFrame(atlasKey, LEAF_TRUNK_JUNCTION_SHADOW_FRAME_KEY, localX, localY, 1, fgTint);
          }

          // v3.4.1 + v4.0.1: Organic trunk-to-canopy forked branch + leaf overhang + shadow on trunk beneath foliage
          if (
            isTreeTrunkBlockId(fgId) &&
            ty > 0 &&
            isLeafBlockId(fgBlocks[idx - worldWidth])
          ) {
            const trunkVariant = getTrunkVariantForBlockId(fgId);
            const branchFrame = trunkVariant
              ? getTrunkBranchFrameKey(trunkVariant)
              : TRUNK_CANOPY_SHADOW_FRAME_KEY;
            rt.batchDrawFrame(atlasKey, branchFrame, localX, localY, 1, fgTint);
          }

          if (isSolid && mask !== 15) {
            {
              const openTop = (mask & BIT_TOP) === 0;
              const openRight = (mask & BIT_RIGHT) === 0;
              const openBottom = (mask & BIT_BOTTOM) === 0;
              const openLeft = (mask & BIT_LEFT) === 0;
              if (openTop) {
                rt.batchDrawFrame(atlasKey, ASSET_KEYS.AUTOTILE_EDGE_TOP, localX, localY, 1, fgTint);
              }
              if (openRight) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_EDGE_RIGHT,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openBottom) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_EDGE_BOTTOM,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openLeft) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_EDGE_LEFT,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openTop && openLeft) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_CORNER_TL,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openTop && openRight) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_CORNER_TR,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openBottom && openLeft) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_CORNER_BL,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
              if (openBottom && openRight) {
                rt.batchDrawFrame(
                  atlasKey,
                  ASSET_KEYS.AUTOTILE_CORNER_BR,
                  localX,
                  localY,
                  1,
                  fgTint
                );
              }
            }
          }
        }
      }
    }

    // Pass 3 (v3.0.2): Multi-tile crafting/forging stations (2x1, 2x2, 3x2) anchored at bottom-left tile.
    // Extended border margin (tx: startTileX - 2 .. endTileX - 1, ty: startTileY .. endTileY) avoids clipping at chunk edges.
    const stationAtlasKey = ASSET_KEYS.STATION_WORLD_ATLAS;
    if (this.scene.textures.exists(stationAtlasKey)) {
      const stationMinTx = Math.max(0, startTileX - 2);
      const stationMaxTy = Math.min(worldHeight - 1, endTileY);
      for (let ty = startTileY; ty <= stationMaxTy; ty += 1) {
        const rowOffset = ty * worldWidth;
        const dy = hasDynOverlap ? ty - dynY : 0;
        const dy2 = dy * dy;
        for (let tx = stationMinTx; tx < endTileX; tx += 1) {
          const idx = rowOffset + tx;
          const fgId = fgBlocks[idx];
          if (fgId === 0 || fgId >= BLOCK_STATION_WORLD_FRAME_LUT.length) {
            continue;
          }
          const stationFrame = BLOCK_STATION_WORLD_FRAME_LUT[fgId];
          if (!stationFrame) {
            continue;
          }
          const fw = BLOCK_FOOTPRINT_W_LUT[fgId] || 1;
          const fh = BLOCK_FOOTPRINT_H_LUT[fgId] || 1;
          // Skip if this anchor's footprint does not intersect this chunk
          if (tx + fw <= startTileX || ty - fh + 1 >= endTileY) {
            continue;
          }
          const packed = lightMap[idx];
          const skyL = ((packed >>> 4) & 0x0f) * skyFactor;
          const blkL = packed & 0x0f;
          let eff = skyL > blkL ? skyL : blkL;
          if (hasDynOverlap) {
            const dx = tx + (fw - 1) * 0.5 - dynX;
            const d2 = dx * dx + dy2;
            if (d2 < dynR2) {
              const dynL = dynInt * (1 - Math.sqrt(d2) / dynR);
              if (dynL > eff) {
                eff = dynL;
              }
            }
          }
          const lutIdx = Math.min(LIGHT_LUT_STEPS, (eff * 4 + 0.5) | 0);
          const fgTint = FG_LIGHT_TINT_LUT[lutIdx];
          const localX = (tx - startTileX) * TILE_SIZE;
          const localY = (ty - fh + 1 - startTileY) * TILE_SIZE;
          rt.batchDrawFrame(stationAtlasKey, stationFrame, localX, localY, 1, fgTint);

          // v3.6.0: Zero-per-frame Armor Mannequin & Weapon Rack item rendering straight into RT
          if (this.displayStandReader !== null) {
            if (fgId === BLOCK_ID.ARMOR_MANNEQUIN) {
              const stand = this.displayStandReader(tx, ty);
              if (stand && stand.type === 'mannequin') {
                const legsSlot = stand.items[2] ?? null;
                const chestSlot = stand.items[1] ?? null;
                const helmetSlot = stand.items[0] ?? null;
                if (legsSlot) {
                  const pKey = resolveArmorPaletteKey(getItemById(legsSlot.itemId));
                  if (pKey) {
                    rt.batchDrawFrame(
                      stationAtlasKey,
                      `mannequin_legs_${pKey}`,
                      localX,
                      localY,
                      1,
                      fgTint
                    );
                  }
                }
                if (chestSlot) {
                  const pKey = resolveArmorPaletteKey(getItemById(chestSlot.itemId));
                  if (pKey) {
                    rt.batchDrawFrame(
                      stationAtlasKey,
                      `mannequin_chest_${pKey}`,
                      localX,
                      localY,
                      1,
                      fgTint
                    );
                  }
                }
                if (helmetSlot) {
                  const pKey = resolveArmorPaletteKey(getItemById(helmetSlot.itemId));
                  if (pKey) {
                    rt.batchDrawFrame(
                      stationAtlasKey,
                      `mannequin_helmet_${pKey}`,
                      localX,
                      localY,
                      1,
                      fgTint
                    );
                  }
                }
              }
            } else if (fgId === BLOCK_ID.WEAPON_RACK) {
              const stand = this.displayStandReader(tx, ty);
              const weaponSlot = stand?.type === 'weapon_rack' ? stand.items[0] : null;
              if (weaponSlot) {
                const itemDef = getItemById(weaponSlot.itemId);
                if (itemDef?.iconKey) {
                  const texKey = assetRegistry.ensureTexture(this.scene, itemDef.iconKey as AssetKey);
                  if (this.scene.textures.exists(texKey)) {
                    rt.batchDrawFrame(texKey, undefined, localX + 8, localY, 1, fgTint);
                  }
                }
              }
            }
          }
        }
      }
    }

    // Pass 4 (v5.1.2): Full-tree biome PNGs (`tree_forest`, `tree_ash`, `tree_pine`, `tree_palm`)
    // Anchored at `originX = 0.5, originY = 1.0` directly on top edge of ground block with NEAREST crisp pixels.
    if (hasAnyTreePng && this.treeStamp) {
      const stamp = this.treeStamp;
      const treeMinTx = Math.max(0, startTileX - 6);
      const treeMaxTx = Math.min(worldWidth - 1, endTileX + 5);
      const treeMinTy = startTileY;
      const treeMaxTy = Math.min(worldHeight - 1, endTileY + 13);

      for (let ty = treeMinTy; ty <= treeMaxTy; ty += 1) {
        const dy = hasDynOverlap ? ty - dynY : 0;
        const dy2 = dy * dy;
        for (let tx = treeMinTx; tx <= treeMaxTx; tx += 1) {
          const variant = getTreeBaseVariantAt(fgBlocks, worldWidth, worldHeight, tx, ty);
          if (variant === null || !isVariantTreePngReady(variant)) {
            continue;
          }

          const treeTexKey = getTreeOverrideKeyForVariant(variant);
          const tex = this.scene.textures.get(treeTexKey);
          const baseFrame = tex?.get();
          if (!baseFrame || baseFrame.width <= 0 || baseFrame.height <= 0) {
            continue;
          }

          const treeHeightTiles = measureTreeHeightTiles(
            fgBlocks,
            worldWidth,
            worldHeight,
            tx,
            ty,
            variant
          );
          const scale = computeTreeWorldScale(baseFrame.height, treeHeightTiles, TILE_SIZE);
          const drawW = baseFrame.width * scale;
          const drawH = baseFrame.height * scale;

          const localAnchorX = (tx - startTileX) * TILE_SIZE + TILE_SIZE * 0.5;
          const localAnchorY = (ty - startTileY + 1) * TILE_SIZE;

          // Skip trees whose rendered bounding box does not intersect this 512x512 chunk
          if (
            localAnchorX + drawW * 0.5 < 0 ||
            localAnchorX - drawW * 0.5 > CHUNK_PIXEL_SIZE ||
            localAnchorY < 0 ||
            localAnchorY - drawH > CHUNK_PIXEL_SIZE
          ) {
            continue;
          }

          // Sample max effective light between base trunk and lower crown so sunlit trees glow naturally
          const baseIdx = ty * worldWidth + tx;
          const sampleUpTy = Math.max(0, ty - 2);
          const upIdx = sampleUpTy * worldWidth + tx;
          const packedBase = lightMap[baseIdx];
          const packedUp = lightMap[upIdx];
          const skyBase = ((packedBase >>> 4) & 0x0f) * skyFactor;
          const blkBase = packedBase & 0x0f;
          const skyUp = ((packedUp >>> 4) & 0x0f) * skyFactor;
          const blkUp = packedUp & 0x0f;
          let eff = Math.max(skyBase, blkBase, skyUp, blkUp);
          if (hasDynOverlap) {
            const dx = tx - dynX;
            const d2 = dx * dx + dy2;
            if (d2 < dynR2) {
              const dynL = dynInt * (1 - Math.sqrt(d2) / dynR);
              if (dynL > eff) {
                eff = dynL;
              }
            }
          }
          const lutIdx = Math.min(LIGHT_LUT_STEPS, (eff * 4 + 0.5) | 0);
          const treeTint = FG_LIGHT_TINT_LUT[lutIdx];

          stamp.setTexture(treeTexKey);
          stamp.setOrigin(0.5, 1.0);
          stamp.setScale(scale);
          stamp.setTint(treeTint);
          rt.batchDraw(stamp, Math.round(localAnchorX), Math.round(localAnchorY));
        }
      }
    }

    // Pass 4b (v5.1.3): Vertically stacked 1x2 / 1x3 wooden doors (`wooden_door_closed_tall` / `wooden_door_open_tall`)
    // Anchored at `originX = 0.5, originY = 1.0` on bottom door tile with NEAREST aspect-preserving scale (zero stretching).
    if (hasAnyTallDoorPng && this.treeStamp) {
      const stamp = this.treeStamp;
      const doorMinTx = Math.max(0, startTileX - 1);
      const doorMaxTx = Math.min(worldWidth - 1, endTileX);
      const doorMinTy = startTileY;
      const doorMaxTy = Math.min(worldHeight - 1, endTileY + 3);

      for (let ty = doorMinTy; ty <= doorMaxTy; ty += 1) {
        const dy = hasDynOverlap ? ty - dynY : 0;
        const dy2 = dy * dy;
        for (let tx = doorMinTx; tx <= doorMaxTx; tx += 1) {
          const fgId = fgBlocks[ty * worldWidth + tx];
          if (fgId !== BLOCK_ID.WOODEN_DOOR_CLOSED && fgId !== BLOCK_ID.WOODEN_DOOR_OPEN) {
            continue;
          }
          const doorInfo = inspectStackedDoorAt(
            fgBlocks,
            worldWidth,
            worldHeight,
            tx,
            ty,
            BLOCK_ID.WOODEN_DOOR_CLOSED,
            BLOCK_ID.WOODEN_DOOR_OPEN
          );
          if (!doorInfo.isBaseTile || doorInfo.stackHeight < 2) {
            continue;
          }
          const doorTexKey = doorInfo.isOpen ? TALL_DOOR_OPEN_KEY : TALL_DOOR_CLOSED_KEY;
          if (!this.scene.textures.exists(doorTexKey)) {
            continue;
          }
          const tex = this.scene.textures.get(doorTexKey);
          const baseFrame = tex?.get();
          if (!baseFrame || baseFrame.width <= 0 || baseFrame.height <= 0) {
            continue;
          }

          const scale = computeTallDoorWorldScale(baseFrame.height, doorInfo.stackHeight, TILE_SIZE);
          const drawH = baseFrame.height * scale;
          const localAnchorX = (tx - startTileX) * TILE_SIZE + TILE_SIZE * 0.5;
          const localAnchorY = (ty - startTileY + 1) * TILE_SIZE;
          if (localAnchorY < 0 || localAnchorY - drawH > CHUNK_PIXEL_SIZE) {
            continue;
          }

          const baseIdx = ty * worldWidth + tx;
          const packed = lightMap[baseIdx];
          const skyL = ((packed >>> 4) & 0x0f) * skyFactor;
          const blkL = packed & 0x0f;
          let eff = skyL > blkL ? skyL : blkL;
          if (hasDynOverlap) {
            const dx = tx - dynX;
            const d2 = dx * dx + dy2;
            if (d2 < dynR2) {
              const dynL = dynInt * (1 - Math.sqrt(d2) / dynR);
              if (dynL > eff) {
                eff = dynL;
              }
            }
          }
          const lutIdx = Math.min(LIGHT_LUT_STEPS, (eff * 4 + 0.5) | 0);
          const doorTint = FG_LIGHT_TINT_LUT[lutIdx];

          stamp.setTexture(doorTexKey);
          stamp.setOrigin(0.5, 1.0);
          stamp.setScale(scale);
          stamp.setTint(doorTint);
          rt.batchDraw(stamp, Math.round(localAnchorX), Math.round(localAnchorY));
        }
      }
    }

    rt.endDraw();

    const elapsedMs = Math.max(0, nowMs() - startTime);
    this.lastRedrawMs = elapsedMs;
    if (this.redrawSamples.length < REDRAW_SAMPLE_WINDOW) {
      this.redrawSamples.push(elapsedMs);
    } else {
      this.redrawSamples[this.redrawSampleIndex] = elapsedMs;
      this.redrawSampleIndex = (this.redrawSampleIndex + 1) % REDRAW_SAMPLE_WINDOW;
    }
  }
}
