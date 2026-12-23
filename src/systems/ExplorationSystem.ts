import type { AppEventMap, TypedEventBus } from '../core/EventBus';
import { getBiomeById, getBiomeByNumericId } from '../data/ElementRegistry';
import type {
  BiomeDiscoveryEntry,
  BiomeId,
  CompassTarget,
  ExplorationSaveData,
  ExplorationSnapshot,
  MapPinCategory,
  MapPinData,
  WaystoneData,
} from '../data/types';
import type { WorldData } from '../world/WorldData';
import {
  BIOME_DISCOVERY_XP,
  computeExploredPercent,
  decodeFogMap,
  DEFAULT_FOG_REVEAL_RADIUS,
  encodeFogMap,
  getMapPinCategoryMeta,
  resetAllFog,
  revealAllFog,
  revealFogCircle,
  WAYSTONE_COLOR_HEX,
} from './explorationLogic';

export interface PlayerStepExplorationResult {
  readonly revealedTiles: number;
  readonly newlyDiscoveredBiome: BiomeDiscoveryEntry | null;
  readonly xpAwarded: number;
  readonly mapChanged: boolean;
}

export interface WaystoneActivationResult {
  readonly created: boolean;
  readonly waystone: WaystoneData;
}

export class ExplorationSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly discoveredBiomes = new Map<BiomeId, BiomeDiscoveryEntry>();
  private pins: MapPinData[] = [];
  private waystones: WaystoneData[] = [];
  private compassTarget: CompassTarget | null = null;
  private exploredPercent = 0;
  private mapRevision = 1;
  private lastRevealTileX = Number.NaN;
  private lastRevealTileY = Number.NaN;
  private nextIdCounter = 1;

  public constructor(bus: TypedEventBus<AppEventMap>) {
    this.bus = bus;
  }

  public resetForNewWorld(world: WorldData, spawnTileX: number, spawnTileY: number): void {
    resetAllFog(world);
    this.discoveredBiomes.clear();
    this.pins = [];
    this.waystones = [];
    this.compassTarget = null;
    this.lastRevealTileX = Number.NaN;
    this.lastRevealTileY = Number.NaN;

    const sx = Math.max(0, Math.min(world.width - 1, Math.floor(spawnTileX)));
    const sy = Math.max(0, Math.min(world.height - 1, Math.floor(spawnTileY)));

    revealFogCircle(world, sx, sy, DEFAULT_FOG_REVEAL_RADIUS);
    this.lastRevealTileX = sx;
    this.lastRevealTileY = sy;

    const spawnBiome = getBiomeByNumericId(world.getBiomeId(sx, sy));
    this.discoveredBiomes.set(spawnBiome.id, {
      biomeId: spawnBiome.id,
      biomeName: spawnBiome.name,
      dominantElement: spawnBiome.dominantElement,
      discoveredAtIso: new Date().toISOString(),
      firstTileX: sx,
      firstTileY: sy,
    });

    this.exploredPercent = computeExploredPercent(world);
    this.mapRevision += 1;
  }

  /**
   * Advances fog reveal and idempotent biome discovery when the player enters a tile.
   */
  public stepPlayerPosition(
    world: WorldData,
    tileX: number,
    tileY: number,
    radius: number = DEFAULT_FOG_REVEAL_RADIUS
  ): PlayerStepExplorationResult {
    const tx = Math.max(0, Math.min(world.width - 1, Math.floor(tileX)));
    const ty = Math.max(0, Math.min(world.height - 1, Math.floor(tileY)));

    let revealedTiles = 0;
    let newlyDiscoveredBiome: BiomeDiscoveryEntry | null = null;
    let xpAwarded = 0;

    if (tx !== this.lastRevealTileX || ty !== this.lastRevealTileY) {
      this.lastRevealTileX = tx;
      this.lastRevealTileY = ty;
      revealedTiles = revealFogCircle(world, tx, ty, radius);
      if (revealedTiles > 0) {
        this.exploredPercent = computeExploredPercent(world);
        this.mapRevision += 1;
      }
    }

    const biome = getBiomeByNumericId(world.getBiomeId(tx, ty));
    if (!this.discoveredBiomes.has(biome.id)) {
      const entry: BiomeDiscoveryEntry = {
        biomeId: biome.id,
        biomeName: biome.name,
        dominantElement: biome.dominantElement,
        discoveredAtIso: new Date().toISOString(),
        firstTileX: tx,
        firstTileY: ty,
      };
      this.discoveredBiomes.set(biome.id, entry);
      newlyDiscoveredBiome = entry;
      xpAwarded = BIOME_DISCOVERY_XP;

      this.bus.emit('BIOME_ENTERED', {
        biomeId: entry.biomeId,
        biomeName: entry.biomeName,
        dominantElement: entry.dominantElement,
        tileX: tx,
        tileY: ty,
        xpAwarded,
      });
    }

    return {
      revealedTiles,
      newlyDiscoveredBiome,
      xpAwarded,
      mapChanged: revealedTiles > 0 || newlyDiscoveredBiome !== null,
    };
  }

  public markMapDirty(): void {
    this.mapRevision += 1;
  }

  public revealAll(world: WorldData): number {
    const newly = revealAllFog(world);
    this.exploredPercent = computeExploredPercent(world);
    this.mapRevision += 1;
    return newly;
  }

  public resetFog(world: WorldData, playerTileX: number, playerTileY: number): void {
    resetAllFog(world);
    const tx = Math.max(0, Math.min(world.width - 1, Math.floor(playerTileX)));
    const ty = Math.max(0, Math.min(world.height - 1, Math.floor(playerTileY)));
    revealFogCircle(world, tx, ty, DEFAULT_FOG_REVEAL_RADIUS);
    this.lastRevealTileX = tx;
    this.lastRevealTileY = ty;
    this.exploredPercent = computeExploredPercent(world);
    this.mapRevision += 1;
  }

  public addPin(input: {
    readonly name: string;
    readonly note: string;
    readonly category: MapPinCategory;
    readonly tileX: number;
    readonly tileY: number;
  }): MapPinData {
    const trimmedName = input.name.trim() || getMapPinCategoryMeta(input.category).label;
    const pin: MapPinData = {
      id: `pin_${Date.now()}_${this.nextIdCounter++}`,
      name: trimmedName.slice(0, 32),
      note: input.note.trim().slice(0, 140),
      category: input.category,
      tileX: Math.floor(input.tileX),
      tileY: Math.floor(input.tileY),
      createdAtIso: new Date().toISOString(),
    };
    this.pins = [...this.pins, pin];
    this.mapRevision += 1;
    return pin;
  }

  public updatePin(
    id: string,
    patch: {
      readonly name?: string;
      readonly note?: string;
      readonly category?: MapPinCategory;
    }
  ): MapPinData | null {
    let updated: MapPinData | null = null;
    this.pins = this.pins.map((pin) => {
      if (pin.id !== id) {
        return pin;
      }
      const nextCategory = patch.category ?? pin.category;
      const nextName =
        patch.name !== undefined
          ? (patch.name.trim() || getMapPinCategoryMeta(nextCategory).label).slice(0, 32)
          : pin.name;
      const nextNote = patch.note !== undefined ? patch.note.trim().slice(0, 140) : pin.note;
      updated = {
        ...pin,
        name: nextName,
        note: nextNote,
        category: nextCategory,
      };
      return updated;
    });

    if (updated) {
      const u: MapPinData = updated;
      if (this.compassTarget?.type === 'pin' && this.compassTarget.id === id) {
        this.compassTarget = {
          ...this.compassTarget,
          name: u.name,
          colorHex: getMapPinCategoryMeta(u.category).colorHex,
        };
      }
      this.mapRevision += 1;
    }
    return updated;
  }

  public removePin(id: string): boolean {
    const prevLen = this.pins.length;
    this.pins = this.pins.filter((pin) => pin.id !== id);
    if (this.pins.length === prevLen) {
      return false;
    }
    if (this.compassTarget?.type === 'pin' && this.compassTarget.id === id) {
      this.compassTarget = null;
    }
    this.mapRevision += 1;
    return true;
  }

  public activateWaystone(
    world: WorldData,
    tileX: number,
    tileY: number,
    customName?: string
  ): WaystoneActivationResult {
    const tx = Math.floor(tileX);
    const ty = Math.floor(tileY);
    const existing = this.getWaystoneAtTile(tx, ty);
    if (existing) {
      return { created: false, waystone: existing };
    }

    const biome = getBiomeByNumericId(world.getBiomeId(tx, ty));
    const countInBiome =
      this.waystones.filter((w) => w.biomeId === biome.id).length + 1;
    const defaultName = `${biome.name} Taşı #${countInBiome}`;
    const waystone: WaystoneData = {
      id: `ws_${tx}_${ty}_${Date.now()}_${this.nextIdCounter++}`,
      name: (customName?.trim() || defaultName).slice(0, 32),
      tileX: tx,
      tileY: ty,
      biomeId: biome.id,
      activatedAtIso: new Date().toISOString(),
    };

    this.waystones = [...this.waystones, waystone];
    // Activating a waystone also illuminates a local fog radius around it
    const newly = revealFogCircle(world, tx, ty, DEFAULT_FOG_REVEAL_RADIUS);
    if (newly > 0) {
      this.exploredPercent = computeExploredPercent(world);
    }
    this.mapRevision += 1;
    return { created: true, waystone };
  }

  public removeWaystoneAtTile(tileX: number, tileY: number): WaystoneData | null {
    const tx = Math.floor(tileX);
    const ty = Math.floor(tileY);
    const found = this.waystones.find((w) => w.tileX === tx && w.tileY === ty) ?? null;
    if (!found) {
      return null;
    }
    this.waystones = this.waystones.filter((w) => w.id !== found.id);
    if (this.compassTarget?.type === 'waystone' && this.compassTarget.id === found.id) {
      this.compassTarget = null;
    }
    this.mapRevision += 1;
    return found;
  }

  public renameWaystone(id: string, name: string): WaystoneData | null {
    const cleaned = name.trim().slice(0, 32);
    if (!cleaned) {
      return null;
    }
    let updated: WaystoneData | null = null;
    this.waystones = this.waystones.map((w) => {
      if (w.id !== id) {
        return w;
      }
      updated = { ...w, name: cleaned };
      return updated;
    });
    if (updated) {
      if (this.compassTarget?.type === 'waystone' && this.compassTarget.id === id) {
        this.compassTarget = {
          ...this.compassTarget,
          name: cleaned,
        };
      }
      this.mapRevision += 1;
    }
    return updated;
  }

  public getWaystoneById(id: string): WaystoneData | undefined {
    return this.waystones.find((w) => w.id === id);
  }

  public getWaystoneAtTile(tileX: number, tileY: number): WaystoneData | undefined {
    const tx = Math.floor(tileX);
    const ty = Math.floor(tileY);
    return this.waystones.find((w) => w.tileX === tx && w.tileY === ty);
  }

  public setCompassTarget(target: CompassTarget): void {
    this.compassTarget = { ...target };
  }

  public setCompassTargetByPinId(pinId: string): boolean {
    const pin = this.pins.find((p) => p.id === pinId);
    if (!pin) {
      return false;
    }
    this.compassTarget = {
      type: 'pin',
      id: pin.id,
      name: pin.name,
      tileX: pin.tileX,
      tileY: pin.tileY,
      colorHex: getMapPinCategoryMeta(pin.category).colorHex,
    };
    return true;
  }

  public setCompassTargetByWaystoneId(waystoneId: string): boolean {
    const ws = this.waystones.find((w) => w.id === waystoneId);
    if (!ws) {
      return false;
    }
    this.compassTarget = {
      type: 'waystone',
      id: ws.id,
      name: ws.name,
      tileX: ws.tileX,
      tileY: ws.tileY,
      colorHex: WAYSTONE_COLOR_HEX,
    };
    return true;
  }

  public clearCompassTarget(): void {
    this.compassTarget = null;
  }

  public getDiscoveredBiomeIds(): readonly BiomeId[] {
    return Array.from(this.discoveredBiomes.keys());
  }

  public getDiscoveredBiomes(): readonly BiomeDiscoveryEntry[] {
    return Array.from(this.discoveredBiomes.values());
  }

  public getExploredPercent(): number {
    return this.exploredPercent;
  }

  public getSnapshot(): ExplorationSnapshot {
    return {
      exploredPercent: this.exploredPercent,
      discoveredBiomes: Array.from(this.discoveredBiomes.values()),
      pins: this.pins.map((p) => ({ ...p })),
      waystones: this.waystones.map((w) => ({ ...w })),
      compassTarget: this.compassTarget ? { ...this.compassTarget } : null,
      mapRevision: this.mapRevision,
    };
  }

  public serializeSaveData(world: WorldData): ExplorationSaveData {
    return {
      fogEncoded: encodeFogMap(world.fogMap),
      discoveredBiomes: Array.from(this.discoveredBiomes.values()),
      pins: this.pins.map((p) => ({ ...p })),
      waystones: this.waystones.map((w) => ({ ...w })),
    };
  }

  public restoreFromSave(
    world: WorldData,
    exploration: ExplorationSaveData | undefined,
    legacyDiscoveredBiomes: readonly BiomeId[] | undefined,
    fallbackTileX: number,
    fallbackTileY: number
  ): void {
    this.discoveredBiomes.clear();
    this.pins = [];
    this.waystones = [];
    this.compassTarget = null;
    this.lastRevealTileX = Number.NaN;
    this.lastRevealTileY = Number.NaN;

    const fx = Math.max(0, Math.min(world.width - 1, Math.floor(fallbackTileX)));
    const fy = Math.max(0, Math.min(world.height - 1, Math.floor(fallbackTileY)));

    if (exploration && typeof exploration.fogEncoded === 'string' && exploration.fogEncoded.length > 0) {
      const decoded = decodeFogMap(exploration.fogEncoded, world.fogMap.length);
      world.fogMap.set(decoded);
    } else {
      resetAllFog(world);
      revealFogCircle(world, fx, fy, DEFAULT_FOG_REVEAL_RADIUS);
    }

    if (exploration && Array.isArray(exploration.discoveredBiomes)) {
      for (const entry of exploration.discoveredBiomes) {
        if (entry && typeof entry.biomeId === 'string') {
          const def = getBiomeById(entry.biomeId);
          this.discoveredBiomes.set(def.id, {
            biomeId: def.id,
            biomeName: entry.biomeName || def.name,
            dominantElement: def.dominantElement,
            discoveredAtIso: entry.discoveredAtIso || new Date().toISOString(),
            firstTileX: Number.isFinite(entry.firstTileX) ? Math.floor(entry.firstTileX) : fx,
            firstTileY: Number.isFinite(entry.firstTileY) ? Math.floor(entry.firstTileY) : fy,
          });
        }
      }
    }

    if (this.discoveredBiomes.size === 0 && Array.isArray(legacyDiscoveredBiomes)) {
      const nowIso = new Date().toISOString();
      for (const biomeId of legacyDiscoveredBiomes) {
        const def = getBiomeById(biomeId);
        this.discoveredBiomes.set(def.id, {
          biomeId: def.id,
          biomeName: def.name,
          dominantElement: def.dominantElement,
          discoveredAtIso: nowIso,
          firstTileX: fx,
          firstTileY: fy,
        });
      }
    }

    if (this.discoveredBiomes.size === 0) {
      const currentBiome = getBiomeByNumericId(world.getBiomeId(fx, fy));
      this.discoveredBiomes.set(currentBiome.id, {
        biomeId: currentBiome.id,
        biomeName: currentBiome.name,
        dominantElement: currentBiome.dominantElement,
        discoveredAtIso: new Date().toISOString(),
        firstTileX: fx,
        firstTileY: fy,
      });
    }

    if (exploration && Array.isArray(exploration.pins)) {
      this.pins = exploration.pins
        .filter((p) => p && typeof p.id === 'string' && Number.isFinite(p.tileX) && Number.isFinite(p.tileY))
        .map((p) => ({
          id: p.id,
          name: (p.name || 'İşaret').slice(0, 32),
          note: (p.note || '').slice(0, 140),
          category: p.category || 'personal',
          tileX: Math.floor(p.tileX),
          tileY: Math.floor(p.tileY),
          createdAtIso: p.createdAtIso || new Date().toISOString(),
        }));
    }

    if (exploration && Array.isArray(exploration.waystones)) {
      this.waystones = exploration.waystones
        .filter((w) => w && typeof w.id === 'string' && Number.isFinite(w.tileX) && Number.isFinite(w.tileY))
        .map((w) => ({
          id: w.id,
          name: (w.name || 'Kadim Yol Taşı').slice(0, 32),
          tileX: Math.floor(w.tileX),
          tileY: Math.floor(w.tileY),
          biomeId: getBiomeById(w.biomeId).id,
          activatedAtIso: w.activatedAtIso || new Date().toISOString(),
        }));
    }

    this.exploredPercent = computeExploredPercent(world);
    this.mapRevision += 1;
  }
}
