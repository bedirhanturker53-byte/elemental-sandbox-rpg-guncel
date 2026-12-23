import type {
  BiomeDungeonMeta,
  DeterminismCheckResult,
  DungeonStructureData,
  GameTimeState,
  WorldGenerationResult,
  WorldSize,
} from '../data/types';
import { carveDungeonsIntoWorld } from '../world/DungeonGenerator';
import { applyFrostExpansion, type FrostExpansionResult } from '../world/FrostExpansionGenerator';
import {
  applyLightningExpansion,
  type LightningExpansionResult,
} from '../world/LightningExpansionGenerator';
import { computeWorldLighting } from '../world/LightingEngine';
import { generateSurfaceFlora } from '../world/SurfaceFloraGenerator';
import type { WorldData } from '../world/WorldData';
import { DEFAULT_WORLD_SEED, generateWorld, WORLD_GEN_VERSION } from '../world/WorldGenerator';
import {
  eventBus,
  type AppEventMap,
  type GameState,
  type TypedEventBus,
} from './EventBus';

export const UI_SNAPSHOT_MIN_INTERVAL_MS = 250; // Max 4 snapshots/sec
export const MINUTES_PER_DAY = 1440;
export const GAME_MINUTES_PER_REAL_SECOND = 2.0; // 12-minute real-time day/night cycle
export const MIN_NIGHT_SKY_FACTOR = 0.34;
export const DEFAULT_START_MINUTE = 660; // 11:00 AM bright daytime

export function computeAmbientSkyFactor(minuteOfDay: number): number {
  const m = ((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

  // Dawn: 05:00 (300) -> 07:30 (450)
  if (m >= 300 && m < 450) {
    const t = (m - 300) / 150;
    const smooth = t * t * (3 - 2 * t);
    return Math.round((MIN_NIGHT_SKY_FACTOR + (1 - MIN_NIGHT_SKY_FACTOR) * smooth) * 1000) / 1000;
  }

  // Full daylight: 07:30 (450) -> 17:30 (1050)
  if (m >= 450 && m < 1050) {
    return 1.0;
  }

  // Dusk: 17:30 (1050) -> 20:00 (1200)
  if (m >= 1050 && m < 1200) {
    const t = (m - 1050) / 150;
    const smooth = t * t * (3 - 2 * t);
    return Math.round((1 - (1 - MIN_NIGHT_SKY_FACTOR) * smooth) * 1000) / 1000;
  }

  // Night: 20:00 (1200) -> 05:00 (300)
  return MIN_NIGHT_SKY_FACTOR;
}

export function isMinuteNight(minuteOfDay: number): boolean {
  const m = ((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return m < 360 || m >= 1140; // Night label between 19:00 and 06:00
}

export function formatGameClock(minuteOfDay: number): string {
  const m = Math.floor(((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY);
  const hours = Math.floor(m / 60);
  const mins = m % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

export class SnapshotThrottler {
  private lastEmitMs: number | null = null;
  private readonly minIntervalMs: number;

  public constructor(minIntervalMs: number = UI_SNAPSHOT_MIN_INTERVAL_MS) {
    this.minIntervalMs = Math.max(1, minIntervalMs);
  }

  public shouldEmit(nowMs: number, force: boolean = false): boolean {
    if (force || this.lastEmitMs === null) {
      return true;
    }
    return nowMs - this.lastEmitMs >= this.minIntervalMs;
  }

  public markEmitted(nowMs: number): void {
    this.lastEmitMs = nowMs;
  }

  public reset(): void {
    this.lastEmitMs = null;
  }
}

export class GameManager {
  private currentState: GameState;
  private activeWorld: WorldData | null = null;
  private activeWorldResult: WorldGenerationResult | null = null;
  private activeDungeonStructures: readonly DungeonStructureData[] = [];
  private activeBiomeDungeons: readonly BiomeDungeonMeta[] = [];
  private activeDungeonVersion: 1 | 2 | 3 | 4 | 5 = 5;
  private activeDungeonWiredTiles: readonly string[] = [];
  private activeFrostExpansion: FrostExpansionResult | null = null;
  private activeLightningExpansion: LightningExpansionResult | null = null;
  private day = 1;
  private exactMinuteOfDay: number = DEFAULT_START_MINUTE;
  private lastEmittedMinute: number = DEFAULT_START_MINUTE;
  private timePaused = false;
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly unsubscribers: Array<() => void> = [];

  public constructor(
    bus: TypedEventBus<AppEventMap>,
    initialState: GameState = 'PLAYING'
  ) {
    this.bus = bus;
    this.currentState = initialState;

    this.unsubscribers.push(
      this.bus.on('game:requestState', ({ next }) => {
        this.setState(next);
      }),
      this.bus.on('game:togglePause', () => {
        this.togglePause();
      }),
      this.bus.on('world:requestGenerate', ({ seed, size }) => {
        this.generateActiveWorld(seed, size);
      }),
      this.bus.on('world:requestVerifyDeterminism', () => {
        this.verifyActiveWorldDeterminism();
      }),
      this.bus.on('time:setMinute', ({ minuteOfDay }) => {
        this.setTimeOfDay(minuteOfDay);
      }),
      this.bus.on('time:togglePause', () => {
        this.toggleTimePaused();
      })
    );
  }

  public getState(): GameState {
    return this.currentState;
  }

  public isPlaying(): boolean {
    return this.currentState === 'PLAYING';
  }

  public isPaused(): boolean {
    return this.currentState === 'PAUSED';
  }

  public isMenu(): boolean {
    return this.currentState === 'MENU';
  }

  public isHardcoreDeath(): boolean {
    return this.currentState === 'HARDCORE_DEATH';
  }

  public setState(next: GameState): boolean {
    if (next === this.currentState) {
      return false;
    }

    const previous = this.currentState;
    this.currentState = next;
    this.bus.emit('game:stateChanged', {
      previous,
      current: next,
    });
    return true;
  }

  public togglePause(): GameState {
    if (this.currentState === 'PLAYING') {
      this.setState('PAUSED');
    } else if (this.currentState === 'PAUSED') {
      this.setState('PLAYING');
    }
    return this.currentState;
  }

  public startPlaying(): boolean {
    return this.setState('PLAYING');
  }

  public openMenu(): boolean {
    return this.setState('MENU');
  }

  public getGameTime(): GameTimeState {
    const minuteOfDay = Math.floor(this.exactMinuteOfDay) % MINUTES_PER_DAY;
    return {
      day: this.day,
      minuteOfDay,
      isNight: isMinuteNight(minuteOfDay),
      ambientSkyFactor: computeAmbientSkyFactor(this.exactMinuteOfDay),
      timePaused: this.timePaused,
    };
  }

  public advanceGameTime(dtSec: number): void {
    if (!this.isPlaying() || this.timePaused || !Number.isFinite(dtSec) || dtSec <= 0) {
      return;
    }

    this.exactMinuteOfDay += dtSec * GAME_MINUTES_PER_REAL_SECOND;
    if (this.exactMinuteOfDay >= MINUTES_PER_DAY) {
      const previousDay = this.day;
      const daysPassed = Math.floor(this.exactMinuteOfDay / MINUTES_PER_DAY);
      this.day += daysPassed;
      this.exactMinuteOfDay -= daysPassed * MINUTES_PER_DAY;
      this.bus.emit('DAY_CHANGED', {
        previousDay,
        day: this.day,
      });
    }

    const wholeMinute = Math.floor(this.exactMinuteOfDay);
    if (wholeMinute !== this.lastEmittedMinute) {
      this.lastEmittedMinute = wholeMinute;
      this.bus.emit('time:tick', {
        time: this.getGameTime(),
        immediate: false,
      });
    }
  }

  public setTimeOfDay(minuteOfDay: number): GameTimeState {
    const normalized = ((Math.floor(minuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    this.exactMinuteOfDay = normalized;
    this.lastEmittedMinute = normalized;
    const nextTime = this.getGameTime();
    this.bus.emit('time:tick', {
      time: nextTime,
      immediate: true,
    });
    return nextTime;
  }

  public toggleTimePaused(): GameTimeState {
    this.timePaused = !this.timePaused;
    const nextTime = this.getGameTime();
    this.bus.emit('time:tick', {
      time: nextTime,
      immediate: false,
    });
    return nextTime;
  }

  public ensureWorldInitialized(
    seed: number = DEFAULT_WORLD_SEED,
    size: WorldSize = 'medium'
  ): WorldGenerationResult {
    if (this.activeWorldResult && this.activeWorld) {
      return this.activeWorldResult;
    }
    return this.generateActiveWorld(seed, size);
  }

  public getActiveWorld(): WorldData | null {
    return this.activeWorld;
  }

  public getActiveWorldResult(): WorldGenerationResult | null {
    return this.activeWorldResult;
  }

  public getActiveDungeonStructures(): readonly DungeonStructureData[] {
    return this.activeDungeonStructures;
  }

  public getActiveBiomeDungeons(): readonly BiomeDungeonMeta[] {
    return this.activeBiomeDungeons;
  }

  public getActiveDungeonVersion(): 1 | 2 | 3 | 4 | 5 {
    return this.activeDungeonVersion;
  }

  public getActiveDungeonWiredTiles(): readonly string[] {
    return this.activeDungeonWiredTiles;
  }

  public getActiveFrostExpansion(): FrostExpansionResult | null {
    return this.activeFrostExpansion;
  }

  public getActiveLightningExpansion(): LightningExpansionResult | null {
    return this.activeLightningExpansion;
  }

  public generateActiveWorld(
    seed: number,
    size: WorldSize = 'medium',
    worldGenVersion: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 = WORLD_GEN_VERSION
  ): WorldGenerationResult {
    const { world, result } = generateWorld(seed, size, worldGenVersion);
    let dungeonGen: ReturnType<typeof carveDungeonsIntoWorld>;
    let frostExpansion: FrostExpansionResult;
    let lightningExpansion: LightningExpansionResult;

    if (worldGenVersion >= 10) {
      generateSurfaceFlora(world, result);
      frostExpansion = applyFrostExpansion(world, result, {
        dungeonStructures: [],
      });
      lightningExpansion = applyLightningExpansion(world, result, {
        dungeonStructures: [],
        frostBounds: { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX },
      });
      dungeonGen = carveDungeonsIntoWorld(
        world,
        seed,
        result.spawnTile,
        result.teleportTargets,
        5,
        result.worldPlayableBounds,
        { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX }
      );
    } else {
      dungeonGen = carveDungeonsIntoWorld(
        world,
        seed,
        result.spawnTile,
        result.teleportTargets,
        4,
        result.worldPlayableBounds
      );
      generateSurfaceFlora(world, result);
      frostExpansion = applyFrostExpansion(world, result, {
        dungeonStructures: dungeonGen.structures,
      });
      lightningExpansion = applyLightningExpansion(world, result, {
        dungeonStructures: dungeonGen.structures,
        frostBounds: { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX },
      });
    }

    world.syncLiquidLevelsFromBlocks();
    const lightingTimeMs = computeWorldLighting(world);
    const finalResult: WorldGenerationResult = {
      ...result,
      metadata: {
        ...result.metadata,
        lightingTimeMs,
      },
    };
    this.activeWorld = world;
    this.activeWorldResult = finalResult;
    this.activeDungeonStructures = dungeonGen.structures;
    this.activeBiomeDungeons = dungeonGen.biomeDungeons ?? [];
    this.activeDungeonVersion = dungeonGen.dungeonVersion;
    this.activeDungeonWiredTiles = dungeonGen.wiredTiles;
    this.activeFrostExpansion = frostExpansion;
    this.activeLightningExpansion = lightningExpansion;
    this.bus.emit('world:generated', { result: finalResult });
    return finalResult;
  }

  public setGameTime(day: number, minuteOfDay: number, timePaused: boolean): GameTimeState {
    this.day = Math.max(1, Math.floor(day));
    const normalized =
      ((Math.floor(minuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    this.exactMinuteOfDay = normalized;
    this.lastEmittedMinute = normalized;
    this.timePaused = Boolean(timePaused);
    const nextTime = this.getGameTime();
    this.bus.emit('time:tick', {
      time: nextTime,
      immediate: true,
    });
    return nextTime;
  }

  public applyLoadedWorld(
    world: WorldData,
    result: WorldGenerationResult,
    gameTime: { readonly day: number; readonly minuteOfDay: number; readonly timePaused: boolean },
    dungeonStructures: readonly DungeonStructureData[] = [],
    frostExpansion: FrostExpansionResult | null = null,
    lightningExpansion: LightningExpansionResult | null = null,
    dungeonVersion: 1 | 2 | 3 | 4 | 5 = 1,
    dungeonWiredTiles: readonly string[] = [],
    biomeDungeons: readonly BiomeDungeonMeta[] = []
  ): WorldGenerationResult {
    this.activeWorld = world;
    this.activeWorldResult = result;
    this.activeDungeonStructures = dungeonStructures;
    this.activeBiomeDungeons = biomeDungeons;
    this.activeDungeonVersion = dungeonVersion;
    this.activeDungeonWiredTiles = dungeonWiredTiles;
    this.activeFrostExpansion = frostExpansion;
    this.activeLightningExpansion = lightningExpansion;
    this.setGameTime(gameTime.day, gameTime.minuteOfDay, gameTime.timePaused);
    this.bus.emit('world:loaded', { result });
    return result;
  }

  public verifyActiveWorldDeterminism(): DeterminismCheckResult {
    const current = this.ensureWorldInitialized();
    const { seed, size } = current.metadata;
    const { result: secondRun } = generateWorld(
      seed,
      size,
      current.metadata.worldGenVersion ?? WORLD_GEN_VERSION
    );

    const check: DeterminismCheckResult = {
      seed,
      size,
      expectedChecksum: current.checksum,
      actualChecksum: secondRun.checksum,
      passed: current.checksum === secondRun.checksum,
      verifyTimeMs: secondRun.metadata.generationTimeMs,
    };

    this.bus.emit('world:determinismChecked', check);
    return check;
  }

  public dispose(): void {
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers.length = 0;
  }
}

function resolveDefaultBootState(): GameState {
  if (typeof window !== 'undefined' && typeof window.location?.search === 'string') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'PLAYING';
    }
  }
  return 'MENU';
}

export const gameManager = new GameManager(eventBus, resolveDefaultBootState());
