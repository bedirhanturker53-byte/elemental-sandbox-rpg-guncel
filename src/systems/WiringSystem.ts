import { BLOCK_ID } from '../data/BlockRegistry';
import type { TimerMode, WirePulseWave, WiringSaveData, WiringTimerState } from '../data/types';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';
import {
  computePulseWaveDurationMs,
  cycleTimerMode,
  getTimerIntervalMs,
  makeWireKey,
  MAX_ACTIVE_PULSE_WAVES,
  MECHANISM_COOLDOWN_MS,
  normalizeWiringSaveData,
  PRESSURE_PLATE_COOLDOWN_MS,
  PRESSURE_PLATE_PRESSED_VISUAL_MS,
  propagateWireSignal,
  toggleMechanismBlockId,
  WIRE_MAX_PROPAGATION_NODES,
} from './wiringLogic';

export interface WiringActorRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PressurePlateRuntimeState {
  readonly key: string;
  readonly tileX: number;
  readonly tileY: number;
  occupied: boolean;
  lastTriggeredAtMs: number;
  pressedVisualMs: number;
}

export interface WiringTriggerCallbacks {
  readonly onSwapMechanismBlock: (
    tileX: number,
    tileY: number,
    oldBlockId: number,
    newBlockId: number
  ) => void;
  readonly onFireTrap: (tileX: number, tileY: number, trapType: 'dart' | 'flame') => void;
  readonly onTriggerTurret?: (tileX: number, tileY: number, turretBlockId: number) => void;
  readonly onWaveStarted?: (wave: WirePulseWave, triggeredCount: number) => void;
  readonly onPressurePlateStep?: (tileX: number, tileY: number) => void;
}

export interface SignalTriggerSummary {
  readonly triggeredCount: number;
  readonly visitedWireCount: number;
  readonly wave: WirePulseWave | null;
  readonly triggeredTiles: readonly {
    readonly x: number;
    readonly y: number;
    readonly kind: 'swap' | 'fire_trap' | 'trigger_turret';
  }[];
}

/**
 * v1.9.0 Runtime Wiring & Mechanical Automation System.
 * Manages the separate wire tile layer (behind foreground blocks), timer switches,
 * pressure plate occupancy detection, per-device anti-loop cooldowns, and animated signal pulse waves.
 */
export class WiringSystem {
  private readonly wiredTiles = new Set<string>();
  private readonly timers = new Map<string, WiringTimerState>();
  private readonly pressurePlates = new Map<string, PressurePlateRuntimeState>();
  private readonly deviceCooldowns = new Map<string, number>();
  private readonly activePulseWaves: WirePulseWave[] = [];
  private nextWaveId = 1;

  public placeWire(x: number, y: number): boolean {
    const key = makeWireKey(x, y);
    if (this.wiredTiles.has(key)) {
      return false;
    }
    this.wiredTiles.add(key);
    return true;
  }

  public removeWire(x: number, y: number): boolean {
    const key = makeWireKey(x, y);
    return this.wiredTiles.delete(key);
  }

  public hasWire(x: number, y: number): boolean {
    return this.wiredTiles.has(makeWireKey(x, y));
  }

  public getWiredTiles(): ReadonlySet<string> {
    return this.wiredTiles;
  }

  public getWiredTileCount(): number {
    return this.wiredTiles.size;
  }

  public getTimers(): ReadonlyMap<string, WiringTimerState> {
    return this.timers;
  }

  public getTimerAt(x: number, y: number): WiringTimerState | undefined {
    return this.timers.get(makeWireKey(x, y));
  }

  public getActiveTimerCount(): number {
    let count = 0;
    for (const timer of this.timers.values()) {
      if (timer.mode !== 'off') {
        count += 1;
      }
    }
    return count;
  }

  public getPressurePlates(): ReadonlyMap<string, PressurePlateRuntimeState> {
    return this.pressurePlates;
  }

  public getActivePulseWaves(): readonly WirePulseWave[] {
    return this.activePulseWaves;
  }

  public registerBlockPlaced(x: number, y: number, blockId: number): void {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const key = makeWireKey(tx, ty);
    if (blockId === BLOCK_ID.TIMER_SWITCH) {
      if (!this.timers.has(key)) {
        this.timers.set(key, {
          key,
          tileX: tx,
          tileY: ty,
          mode: 'off',
          elapsedMs: 0,
        });
      }
    } else if (blockId === BLOCK_ID.PRESSURE_PLATE) {
      this.pressurePlates.set(key, {
        key,
        tileX: tx,
        tileY: ty,
        occupied: false,
        lastTriggeredAtMs: -PRESSURE_PLATE_COOLDOWN_MS,
        pressedVisualMs: 0,
      });
    }
  }

  /**
   * Mining a block preserves any copper wire laid behind it — only `wire_cutter` removes wire.
   * Timer / pressure-plate runtime state is cleaned up when its block is broken.
   */
  public handleBlockMined(x: number, y: number, blockId: number): void {
    const key = makeWireKey(x, y);
    if (blockId === BLOCK_ID.TIMER_SWITCH) {
      this.timers.delete(key);
    } else if (blockId === BLOCK_ID.PRESSURE_PLATE) {
      this.pressurePlates.delete(key);
    }
    this.deviceCooldowns.delete(key);
  }

  public cycleTimerAt(x: number, y: number, world: WorldData): TimerMode | null {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!world.inBounds(tx, ty) || world.getFg(tx, ty) !== BLOCK_ID.TIMER_SWITCH) {
      return null;
    }
    const key = makeWireKey(tx, ty);
    const existing = this.timers.get(key);
    const nextMode = cycleTimerMode(existing?.mode ?? 'off');
    this.timers.set(key, {
      key,
      tileX: tx,
      tileY: ty,
      mode: nextMode,
      elapsedMs: 0,
    });
    return nextMode;
  }

  public setTimerModeAt(x: number, y: number, mode: TimerMode, world: WorldData): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!world.inBounds(tx, ty) || world.getFg(tx, ty) !== BLOCK_ID.TIMER_SWITCH) {
      return false;
    }
    const key = makeWireKey(tx, ty);
    this.timers.set(key, {
      key,
      tileX: tx,
      tileY: ty,
      mode,
      elapsedMs: 0,
    });
    return true;
  }

  public triggerSignalFrom(
    sourceX: number,
    sourceY: number,
    nowMs: number,
    world: WorldData,
    callbacks: WiringTriggerCallbacks,
    colorHex: number = 0x38bdf8
  ): SignalTriggerSummary {
    const sx = Math.floor(sourceX);
    const sy = Math.floor(sourceY);
    const propagation = propagateWireSignal(
      this.wiredTiles,
      sx,
      sy,
      WIRE_MAX_PROPAGATION_NODES
    );

    if (propagation.nodes.length === 0) {
      return {
        triggeredCount: 0,
        visitedWireCount: 0,
        wave: null,
        triggeredTiles: [],
      };
    }

    const triggeredTiles: Array<{
      readonly x: number;
      readonly y: number;
      readonly kind: 'swap' | 'fire_trap' | 'trigger_turret';
    }> = [];

    for (let i = 0; i < propagation.nodes.length; i += 1) {
      const node = propagation.nodes[i];
      if (node.x === sx && node.y === sy) {
        continue;
      }
      if (!world.inBounds(node.x, node.y)) {
        continue;
      }
      const currentBlockId = world.getFg(node.x, node.y);
      const action = toggleMechanismBlockId(currentBlockId);
      if (!action) {
        continue;
      }
      const key = makeWireKey(node.x, node.y);
      const lastMs = this.deviceCooldowns.get(key) ?? -MECHANISM_COOLDOWN_MS * 2;
      if (nowMs - lastMs < MECHANISM_COOLDOWN_MS) {
        continue;
      }
      this.deviceCooldowns.set(key, nowMs);
      if (action.kind === 'swap') {
        callbacks.onSwapMechanismBlock(node.x, node.y, currentBlockId, action.nextBlockId);
        triggeredTiles.push({ x: node.x, y: node.y, kind: 'swap' });
      } else if (action.kind === 'fire_trap') {
        callbacks.onFireTrap(node.x, node.y, action.trapType);
        triggeredTiles.push({ x: node.x, y: node.y, kind: 'fire_trap' });
      } else {
        callbacks.onTriggerTurret?.(node.x, node.y, action.turretBlockId);
        triggeredTiles.push({ x: node.x, y: node.y, kind: 'trigger_turret' });
      }
    }

    const wave: WirePulseWave = {
      id: this.nextWaveId,
      nodes: propagation.nodes,
      maxHop: propagation.maxHop,
      elapsedMs: 0,
      durationMs: computePulseWaveDurationMs(propagation.maxHop),
      colorHex,
    };
    this.nextWaveId += 1;

    if (this.activePulseWaves.length >= MAX_ACTIVE_PULSE_WAVES) {
      this.activePulseWaves.shift();
    }
    this.activePulseWaves.push(wave);
    callbacks.onWaveStarted?.(wave, triggeredTiles.length);

    return {
      triggeredCount: triggeredTiles.length,
      visitedWireCount: propagation.nodes.length,
      wave,
      triggeredTiles,
    };
  }

  public update(
    dtMs: number,
    nowMs: number,
    world: WorldData,
    actorRects: readonly WiringActorRect[],
    callbacks: WiringTriggerCallbacks
  ): void {
    const safeDt = Math.max(0, Math.min(100, dtMs));

    // 1. Advance and prune animated signal pulse waves
    for (let i = this.activePulseWaves.length - 1; i >= 0; i -= 1) {
      const wave = this.activePulseWaves[i];
      wave.elapsedMs += safeDt;
      if (wave.elapsedMs >= wave.durationMs) {
        this.activePulseWaves.splice(i, 1);
      }
    }

    // 2. Step active timer switches
    for (const [key, timer] of this.timers) {
      if (!world.inBounds(timer.tileX, timer.tileY) || world.getFg(timer.tileX, timer.tileY) !== BLOCK_ID.TIMER_SWITCH) {
        this.timers.delete(key);
        continue;
      }
      const intervalMs = getTimerIntervalMs(timer.mode);
      if (intervalMs <= 0) {
        timer.elapsedMs = 0;
        continue;
      }
      timer.elapsedMs += safeDt;
      if (timer.elapsedMs >= intervalMs) {
        timer.elapsedMs %= intervalMs;
        this.triggerSignalFrom(timer.tileX, timer.tileY, nowMs, world, callbacks, 0xfacc15);
      }
    }

    // 3. Evaluate pressure plate occupancy & rising-edge triggers (600 ms cooldown)
    for (const [key, plate] of this.pressurePlates) {
      if (
        !world.inBounds(plate.tileX, plate.tileY) ||
        world.getFg(plate.tileX, plate.tileY) !== BLOCK_ID.PRESSURE_PLATE
      ) {
        this.pressurePlates.delete(key);
        continue;
      }
      if (plate.pressedVisualMs > 0) {
        plate.pressedVisualMs = Math.max(0, plate.pressedVisualMs - safeDt);
      }
      const tileLeft = plate.tileX * TILE_SIZE + 2;
      const tileRight = (plate.tileX + 1) * TILE_SIZE - 2;
      const tileTop = plate.tileY * TILE_SIZE + 8;
      const tileBottom = (plate.tileY + 1) * TILE_SIZE + 1;

      let nowOccupied = false;
      for (let i = 0; i < actorRects.length; i += 1) {
        const actor = actorRects[i];
        const overlaps =
          actor.x + actor.width > tileLeft &&
          actor.x < tileRight &&
          actor.y + actor.height > tileTop &&
          actor.y < tileBottom;
        if (overlaps) {
          nowOccupied = true;
          break;
        }
      }

      if (nowOccupied && !plate.occupied) {
        if (nowMs - plate.lastTriggeredAtMs >= PRESSURE_PLATE_COOLDOWN_MS) {
          plate.lastTriggeredAtMs = nowMs;
          plate.pressedVisualMs = PRESSURE_PLATE_PRESSED_VISUAL_MS;
          callbacks.onPressurePlateStep?.(plate.tileX, plate.tileY);
          this.triggerSignalFrom(plate.tileX, plate.tileY, nowMs, world, callbacks, 0xfbbf24);
        }
      }
      plate.occupied = nowOccupied;
    }
  }

  public rescanWorldMechanisms(world: WorldData): void {
    this.pressurePlates.clear();
    const validTimerKeys = new Set<string>();
    for (let ty = 0; ty < world.height; ty += 1) {
      for (let tx = 0; tx < world.width; tx += 1) {
        const fg = world.getFg(tx, ty);
        if (fg !== BLOCK_ID.PRESSURE_PLATE && fg !== BLOCK_ID.TIMER_SWITCH) {
          continue;
        }
        const key = makeWireKey(tx, ty);
        if (fg === BLOCK_ID.PRESSURE_PLATE) {
          this.pressurePlates.set(key, {
            key,
            tileX: tx,
            tileY: ty,
            occupied: false,
            lastTriggeredAtMs: -PRESSURE_PLATE_COOLDOWN_MS,
            pressedVisualMs: 0,
          });
        } else {
          validTimerKeys.add(key);
          if (!this.timers.has(key)) {
            this.timers.set(key, {
              key,
              tileX: tx,
              tileY: ty,
              mode: 'off',
              elapsedMs: 0,
            });
          }
        }
      }
    }
    for (const key of Array.from(this.timers.keys())) {
      if (!validTimerKeys.has(key)) {
        this.timers.delete(key);
      }
    }
  }

  public serializeSaveData(): WiringSaveData {
    const timers: Array<{ readonly tileX: number; readonly tileY: number; readonly mode: TimerMode }> = [];
    for (const timer of this.timers.values()) {
      timers.push({
        tileX: timer.tileX,
        tileY: timer.tileY,
        mode: timer.mode,
      });
    }
    return {
      wiredTiles: Array.from(this.wiredTiles),
      timers,
    };
  }

  public restoreSaveData(raw: Partial<WiringSaveData> | null | undefined, world: WorldData): void {
    this.clear();
    const normalized = normalizeWiringSaveData(raw);
    for (const key of normalized.wiredTiles) {
      this.wiredTiles.add(key);
    }
    for (const timer of normalized.timers) {
      if (!world.inBounds(timer.tileX, timer.tileY)) {
        continue;
      }
      const key = makeWireKey(timer.tileX, timer.tileY);
      this.timers.set(key, {
        key,
        tileX: timer.tileX,
        tileY: timer.tileY,
        mode: timer.mode,
        elapsedMs: 0,
      });
    }
    this.rescanWorldMechanisms(world);
  }

  public clear(): void {
    this.wiredTiles.clear();
    this.timers.clear();
    this.pressurePlates.clear();
    this.deviceCooldowns.clear();
    this.activePulseWaves.length = 0;
  }
}
