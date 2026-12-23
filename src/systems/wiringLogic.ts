import { BLOCK_ID } from '../data/BlockRegistry';
import type { TimerMode, WirePulseNode, WiringSaveData } from '../data/types';

export const WIRE_MAX_PROPAGATION_NODES = 128;
export const MECHANISM_COOLDOWN_MS = 250;
export const PRESSURE_PLATE_COOLDOWN_MS = 600;
export const MAX_ACTIVE_PULSE_WAVES = 16;
export const PULSE_MS_PER_HOP = 34;
export const PULSE_MIN_DURATION_MS = 320;
export const PULSE_MAX_DURATION_MS = 1200;
export const PRESSURE_PLATE_PRESSED_VISUAL_MS = 280;

export const WIRE_MASK_TOP = 1;
export const WIRE_MASK_RIGHT = 2;
export const WIRE_MASK_BOTTOM = 4;
export const WIRE_MASK_LEFT = 8;

const CARDINAL_OFFSETS: ReadonlyArray<readonly [number, number]> = Object.freeze([
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]);

export interface WirePropagationResult {
  readonly nodes: readonly WirePulseNode[];
  readonly maxHop: number;
  readonly truncated: boolean;
}

export type MechanismToggleAction =
  | { readonly kind: 'swap'; readonly nextBlockId: number }
  | { readonly kind: 'fire_trap'; readonly trapType: 'dart' | 'flame' }
  | { readonly kind: 'trigger_turret'; readonly turretBlockId: number };

export function makeWireKey(x: number, y: number): string {
  return `${Math.floor(x)},${Math.floor(y)}`;
}

export function parseWireKey(key: string): { readonly x: number; readonly y: number } | null {
  const parts = key.split(',');
  if (parts.length !== 2) {
    return null;
  }
  const x = Number.parseInt(parts[0], 10);
  const y = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}

/**
 * Computes 4-way bitmask (top=1, right=2, bottom=4, left=8) for wire trace rendering.
 */
export function computeWireNeighborMask(
  wiredTiles: ReadonlySet<string>,
  x: number,
  y: number
): number {
  let mask = 0;
  if (wiredTiles.has(makeWireKey(x, y - 1))) {
    mask |= WIRE_MASK_TOP;
  }
  if (wiredTiles.has(makeWireKey(x + 1, y))) {
    mask |= WIRE_MASK_RIGHT;
  }
  if (wiredTiles.has(makeWireKey(x, y + 1))) {
    mask |= WIRE_MASK_BOTTOM;
  }
  if (wiredTiles.has(makeWireKey(x - 1, y))) {
    mask |= WIRE_MASK_LEFT;
  }
  return mask;
}

/**
 * Loop-safe BFS signal propagation from (startX, startY).
 * - Starts on (startX, startY) if wired, or from any cardinally adjacent wired tile if the
 *   trigger itself sits directly next to a wire trace.
 * - Visits every tile at most once (safe against ring/square loops).
 * - Strictly bounded to `maxNodes` (default 128) to guarantee O(1) frame budget.
 */
export function propagateWireSignal(
  wiredTiles: ReadonlySet<string>,
  startX: number,
  startY: number,
  maxNodes: number = WIRE_MAX_PROPAGATION_NODES
): WirePropagationResult {
  const cap = Math.max(1, Math.floor(maxNodes));
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  const startKey = makeWireKey(sx, sy);

  const visited = new Set<string>();
  const queue: WirePulseNode[] = [];

  if (wiredTiles.has(startKey)) {
    visited.add(startKey);
    queue.push({ x: sx, y: sy, hop: 0 });
  } else {
    for (const [dx, dy] of CARDINAL_OFFSETS) {
      const nx = sx + dx;
      const ny = sy + dy;
      const nKey = makeWireKey(nx, ny);
      if (wiredTiles.has(nKey) && !visited.has(nKey)) {
        visited.add(nKey);
        queue.push({ x: nx, y: ny, hop: 1 });
        if (queue.length >= cap) {
          break;
        }
      }
    }
  }

  if (queue.length === 0) {
    return { nodes: [], maxHop: 0, truncated: false };
  }

  const nodes: WirePulseNode[] = [];
  let head = 0;
  let maxHop = 0;
  let truncated = false;

  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    nodes.push(cur);
    if (cur.hop > maxHop) {
      maxHop = cur.hop;
    }

    for (const [dx, dy] of CARDINAL_OFFSETS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const nKey = makeWireKey(nx, ny);
      if (!wiredTiles.has(nKey) || visited.has(nKey)) {
        continue;
      }
      if (visited.size >= cap) {
        truncated = true;
        continue;
      }
      visited.add(nKey);
      queue.push({ x: nx, y: ny, hop: cur.hop + 1 });
    }
  }

  return { nodes, maxHop, truncated };
}

export function cycleTimerMode(current: TimerMode): TimerMode {
  if (current === 'off') {
    return '1s';
  }
  if (current === '1s') {
    return '3s';
  }
  return 'off';
}

export function getTimerIntervalMs(mode: TimerMode): number {
  if (mode === '1s') {
    return 1000;
  }
  if (mode === '3s') {
    return 3000;
  }
  return 0;
}

export function getTimerModeLabel(mode: TimerMode): string {
  if (mode === '1s') {
    return '1 sn';
  }
  if (mode === '3s') {
    return '3 sn';
  }
  return 'KAPALI';
}

export function isValidTimerMode(value: unknown): value is TimerMode {
  return value === 'off' || value === '1s' || value === '3s';
}

export function toggleMechanismBlockId(blockId: number): MechanismToggleAction | null {
  switch (blockId) {
    case BLOCK_ID.WOODEN_DOOR_CLOSED:
      return { kind: 'swap', nextBlockId: BLOCK_ID.WOODEN_DOOR_OPEN };
    case BLOCK_ID.WOODEN_DOOR_OPEN:
      return { kind: 'swap', nextBlockId: BLOCK_ID.WOODEN_DOOR_CLOSED };
    case BLOCK_ID.MECHANICAL_LAMP_OFF:
      return { kind: 'swap', nextBlockId: BLOCK_ID.MECHANICAL_LAMP_ON };
    case BLOCK_ID.MECHANICAL_LAMP_ON:
      return { kind: 'swap', nextBlockId: BLOCK_ID.MECHANICAL_LAMP_OFF };
    case BLOCK_ID.MECHANICAL_BRIDGE_SOLID:
      return { kind: 'swap', nextBlockId: BLOCK_ID.MECHANICAL_BRIDGE_OPEN };
    case BLOCK_ID.MECHANICAL_BRIDGE_OPEN:
      return { kind: 'swap', nextBlockId: BLOCK_ID.MECHANICAL_BRIDGE_SOLID };
    case BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED:
      return { kind: 'swap', nextBlockId: BLOCK_ID.DUNGEON_VAULT_GATE_OPEN };
    case BLOCK_ID.DUNGEON_VAULT_GATE_OPEN:
      return { kind: 'swap', nextBlockId: BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED };
    case BLOCK_ID.DART_TRAP:
      return { kind: 'fire_trap', trapType: 'dart' };
    case BLOCK_ID.FLAME_TRAP:
      return { kind: 'fire_trap', trapType: 'flame' };
    case BLOCK_ID.TURRET_ARROW:
    case BLOCK_ID.TURRET_FLAME:
    case BLOCK_ID.TURRET_STORM:
      return { kind: 'trigger_turret', turretBlockId: blockId };
    default:
      return null;
  }
}

export function isWireTriggerBlock(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.WALL_LEVER_OFF ||
    blockId === BLOCK_ID.WALL_LEVER_ON ||
    blockId === BLOCK_ID.PRESSURE_PLATE ||
    blockId === BLOCK_ID.TIMER_SWITCH ||
    blockId === BLOCK_ID.ELEMENT_RUNE_SEAL
  );
}

export function computePulseWaveDurationMs(maxHop: number): number {
  const raw = PULSE_MIN_DURATION_MS + Math.max(0, maxHop) * PULSE_MS_PER_HOP;
  return Math.max(PULSE_MIN_DURATION_MS, Math.min(PULSE_MAX_DURATION_MS, raw));
}

export function normalizeWiringSaveData(raw?: Partial<WiringSaveData> | null): WiringSaveData {
  if (!raw || typeof raw !== 'object') {
    return { wiredTiles: [], timers: [] };
  }

  const wiredSet = new Set<string>();
  if (Array.isArray(raw.wiredTiles)) {
    for (const entry of raw.wiredTiles) {
      if (typeof entry !== 'string') {
        continue;
      }
      const parsed = parseWireKey(entry);
      if (parsed && parsed.x >= 0 && parsed.y >= 0) {
        wiredSet.add(makeWireKey(parsed.x, parsed.y));
      }
    }
  }

  const timerMap = new Map<string, { readonly tileX: number; readonly tileY: number; readonly mode: TimerMode }>();
  if (Array.isArray(raw.timers)) {
    for (const entry of raw.timers) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const tileX = Math.floor(Number(entry.tileX));
      const tileY = Math.floor(Number(entry.tileY));
      if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 0 || tileY < 0) {
        continue;
      }
      const mode: TimerMode = isValidTimerMode(entry.mode) ? entry.mode : 'off';
      timerMap.set(makeWireKey(tileX, tileY), { tileX, tileY, mode });
    }
  }

  return {
    wiredTiles: Array.from(wiredSet).sort(),
    timers: Array.from(timerMap.values()),
  };
}
