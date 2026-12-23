/**
 * v1.8.0 — Pure Combat VFX Pool Logic & Deterministic Zigzag Lightning Generator
 * (Phaser / DOM / Canvas free — unit-tested via node:test).
 *
 * Fixed 32-slot ring/oldest-slot recycling pool for:
 * - Weapon slash crescents (Sword / Greatsword / Dagger)
 * - Spear thrust energy streaks
 * - Warhammer / AoE slam rings
 * - Multi-segment flickering zigzag lightning bolts
 * - Expanding reaction / parry / spell shockwave rings
 */

export const COMBAT_VFX_POOL_CAPACITY = 32;

export type CombatVfxKind =
  | 'slash_arc'
  | 'spear_thrust'
  | 'slam_ring'
  | 'lightning_bolt'
  | 'shockwave_ring';

export interface LightningPoint {
  readonly x: number;
  readonly y: number;
}

export interface CombatVfxSlot {
  active: boolean;
  spawnSeq: number;
  kind: CombatVfxKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angleRad: number;
  sweepRad: number;
  radiusPx: number;
  maxRadiusPx: number;
  color: number;
  accentColor: number;
  durationMs: number;
  ageMs: number;
  segments: number;
  jitterPx: number;
  seed: number;
  doubleRing: boolean;
}

export interface CombatVfxPoolState {
  readonly capacity: number;
  readonly slots: CombatVfxSlot[];
  activeCount: number;
  nextSpawnSeq: number;
}

export interface SpawnCombatVfxInput {
  readonly kind: CombatVfxKind;
  readonly x1: number;
  readonly y1: number;
  readonly x2?: number;
  readonly y2?: number;
  readonly angleRad?: number;
  readonly sweepRad?: number;
  readonly radiusPx?: number;
  readonly maxRadiusPx?: number;
  readonly color: number;
  readonly accentColor?: number;
  readonly durationMs: number;
  readonly segments?: number;
  readonly jitterPx?: number;
  readonly seed?: number;
  readonly doubleRing?: boolean;
}

function createEmptyVfxSlot(): CombatVfxSlot {
  return {
    active: false,
    spawnSeq: 0,
    kind: 'shockwave_ring',
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    angleRad: 0,
    sweepRad: Math.PI * 0.7,
    radiusPx: 12,
    maxRadiusPx: 32,
    color: 0xfacc15,
    accentColor: 0xffffff,
    durationMs: 220,
    ageMs: 0,
    segments: 6,
    jitterPx: 8,
    seed: 1,
    doubleRing: false,
  };
}

export function createCombatVfxPoolState(
  capacity: number = COMBAT_VFX_POOL_CAPACITY
): CombatVfxPoolState {
  const safeCap = Math.max(1, Math.floor(capacity));
  const slots: CombatVfxSlot[] = [];
  for (let i = 0; i < safeCap; i += 1) {
    slots.push(createEmptyVfxSlot());
  }
  return {
    capacity: safeCap,
    slots,
    activeCount: 0,
    nextSpawnSeq: 1,
  };
}

/**
 * Generates deterministic multi-segment zigzag lightning bolt vertices between (x1, y1) and (x2, y2).
 * Always starts exactly at (x1, y1), ends exactly at (x2, y2), and displaces interior points
 * along the perpendicular normal within [-jitterPx, +jitterPx].
 */
export function generateLightningBoltPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number = 7,
  jitterPx: number = 9,
  seed: number = 1337
): LightningPoint[] {
  const safeSegments = Math.max(2, Math.min(20, Math.round(segments)));
  const safeJitter = Math.max(0, Number.isFinite(jitterPx) ? jitterPx : 0);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);

  const nx = dist > 0.001 ? -dy / dist : 0;
  const ny = dist > 0.001 ? dx / dist : -1;

  let state = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  if (state === 0) {
    state = 0x6d2b79f5;
  }
  const nextSigned = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };

  const points: LightningPoint[] = [{ x: x1, y: y1 }];
  for (let i = 1; i < safeSegments; i += 1) {
    const t = i / safeSegments;
    // Slight taper near endpoints so the bolt anchors cleanly onto origin & target
    const envelope = Math.sin(t * Math.PI);
    const offset = nextSigned() * safeJitter * (0.45 + 0.55 * envelope);
    points.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  points.push({ x: x2, y: y2 });
  return points;
}

/**
 * Spawns a combat VFX into the fixed-capacity pool.
 * If all slots (up to `maxActiveBudget`) are active, recycles the oldest active slot so
 * capacity is strictly bounded with zero dynamic array growth.
 */
export function spawnCombatVfxInPool(
  pool: CombatVfxPoolState,
  input: SpawnCombatVfxInput,
  maxActiveBudget?: number
): CombatVfxSlot {
  const budget = Math.max(
    1,
    Math.min(pool.capacity, Math.floor(maxActiveBudget ?? pool.capacity))
  );

  let targetSlot: CombatVfxSlot | null = null;
  let oldestSlot = pool.slots[0];
  let oldestSeq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < budget; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) {
      targetSlot = slot;
      break;
    }
    if (slot.spawnSeq < oldestSeq) {
      oldestSeq = slot.spawnSeq;
      oldestSlot = slot;
    }
  }

  const reused = targetSlot === null;
  const slot = targetSlot ?? oldestSlot;

  slot.active = true;
  slot.spawnSeq = pool.nextSpawnSeq;
  pool.nextSpawnSeq += 1;
  slot.kind = input.kind;
  slot.x1 = input.x1;
  slot.y1 = input.y1;
  slot.x2 = input.x2 ?? input.x1;
  slot.y2 = input.y2 ?? input.y1;
  slot.angleRad = input.angleRad ?? 0;
  slot.sweepRad = input.sweepRad ?? Math.PI * 0.75;
  slot.radiusPx = Math.max(2, input.radiusPx ?? 16);
  slot.maxRadiusPx = Math.max(slot.radiusPx, input.maxRadiusPx ?? 40);
  slot.color = input.color;
  slot.accentColor = input.accentColor ?? 0xffffff;
  slot.durationMs = Math.max(40, Math.round(input.durationMs));
  slot.ageMs = 0;
  slot.segments = Math.max(2, Math.min(20, Math.round(input.segments ?? 7)));
  slot.jitterPx = Math.max(0, input.jitterPx ?? 9);
  slot.seed = input.seed ?? (slot.spawnSeq * 7919 + 17);
  slot.doubleRing = Boolean(input.doubleRing);

  if (!reused) {
    pool.activeCount += 1;
  }

  return slot;
}

/**
 * Advances all active VFX lifetimes by `dtMs` and deactivates finished slots.
 */
export function stepCombatVfxPool(pool: CombatVfxPoolState, dtMs: number): number {
  const safeDt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  if (safeDt <= 0 || pool.activeCount === 0) {
    return pool.activeCount;
  }

  let active = 0;
  for (let i = 0; i < pool.capacity; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) {
      continue;
    }
    slot.ageMs += safeDt;
    if (slot.ageMs >= slot.durationMs) {
      slot.active = false;
      slot.ageMs = 0;
      continue;
    }
    active += 1;
  }

  pool.activeCount = active;
  return active;
}

export function clearCombatVfxPool(pool: CombatVfxPoolState): void {
  for (let i = 0; i < pool.capacity; i += 1) {
    pool.slots[i].active = false;
    pool.slots[i].ageMs = 0;
  }
  pool.activeCount = 0;
}
