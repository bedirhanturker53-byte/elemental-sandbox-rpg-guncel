/**
 * Phase 8.3 — Pure Pooled Particle Logic (Phaser-independent, unit-testable).
 * Enforces a strict fixed 96-slot capacity with zero per-frame heap allocations.
 */

export const PARTICLE_POOL_CAPACITY = 96;

export type ParticleShape = 'square' | 'glow' | 'streak_h' | 'drip_v';

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: number;
  alpha: number;
  initialAlpha: number;
  ageSec: number;
  ttlSec: number;
  gravity: number;
  drag: number;
  shape: ParticleShape;
  twinkle: boolean;
}

export interface ParticleSpawnInput {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly size: number;
  readonly color: number;
  readonly ttlSec: number;
  readonly gravity?: number;
  readonly drag?: number;
  readonly alpha?: number;
  readonly shape?: ParticleShape;
  readonly twinkle?: boolean;
}

export interface ParticlePoolState {
  readonly capacity: number;
  readonly slots: ParticleSlot[];
  activeCount: number;
}

export function createParticlePoolState(
  capacity: number = PARTICLE_POOL_CAPACITY
): ParticlePoolState {
  const safeCap = Math.max(1, Math.floor(capacity));
  const slots: ParticleSlot[] = [];
  for (let i = 0; i < safeCap; i += 1) {
    slots.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      color: 0xffffff,
      alpha: 0,
      initialAlpha: 1,
      ageSec: 0,
      ttlSec: 0.3,
      gravity: 0,
      drag: 0,
      shape: 'square',
      twinkle: false,
    });
  }
  return {
    capacity: safeCap,
    slots,
    activeCount: 0,
  };
}

/**
 * Spawns a single particle into the fixed pool.
 * If the pool is full, recycles the oldest active slot so capacity is never exceeded.
 */
export function spawnParticleInPool(
  pool: ParticlePoolState,
  input: ParticleSpawnInput
): number {
  const slots = pool.slots;
  let targetIndex = -1;
  let oldestAge = -1;
  let oldestIndex = 0;

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (!slot.active) {
      targetIndex = i;
      break;
    }
    if (slot.ageSec > oldestAge) {
      oldestAge = slot.ageSec;
      oldestIndex = i;
    }
  }

  const reusedActive = targetIndex === -1;
  if (reusedActive) {
    targetIndex = oldestIndex;
  } else {
    pool.activeCount += 1;
  }

  const slot = slots[targetIndex];
  const initialAlpha = Math.min(1, Math.max(0.05, input.alpha ?? 1));
  slot.active = true;
  slot.x = input.x;
  slot.y = input.y;
  slot.vx = input.vx;
  slot.vy = input.vy;
  slot.size = Math.max(1, Math.min(8, input.size));
  slot.color = input.color & 0xffffff;
  slot.alpha = initialAlpha;
  slot.initialAlpha = initialAlpha;
  slot.ageSec = 0;
  slot.ttlSec = Math.max(0.05, input.ttlSec);
  slot.gravity = input.gravity ?? 260;
  slot.drag = Math.max(0, Math.min(12, input.drag ?? 1.5));
  slot.shape = input.shape ?? 'square';
  slot.twinkle = Boolean(input.twinkle);

  return targetIndex;
}

/**
 * Steps all active particles in-place with gravity, damping, alpha fade, and TTL expiry.
 */
export function stepParticlePool(pool: ParticlePoolState, dtSec: number): number {
  if (dtSec <= 0) {
    return pool.activeCount;
  }
  const dt = Math.min(0.1, dtSec);
  const slots = pool.slots;
  let active = 0;

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (!slot.active) {
      continue;
    }

    slot.ageSec += dt;
    if (slot.ageSec >= slot.ttlSec) {
      slot.active = false;
      slot.alpha = 0;
      continue;
    }

    if (slot.drag > 0) {
      const damping = Math.max(0, 1 - slot.drag * dt);
      slot.vx *= damping;
    }
    slot.vy += slot.gravity * dt;
    slot.x += slot.vx * dt;
    slot.y += slot.vy * dt;

    const lifeRatio = 1 - slot.ageSec / slot.ttlSec;
    const baseAlpha = slot.initialAlpha * Math.max(0, Math.min(1, lifeRatio));
    if (slot.twinkle) {
      const pulse = 0.55 + 0.45 * Math.sin(slot.ageSec * 11.5);
      slot.alpha = baseAlpha * pulse;
    } else {
      slot.alpha = baseAlpha;
    }
    active += 1;
  }

  pool.activeCount = active;
  return active;
}

export function clearParticlePool(pool: ParticlePoolState): void {
  for (let i = 0; i < pool.slots.length; i += 1) {
    pool.slots[i].active = false;
    pool.slots[i].alpha = 0;
  }
  pool.activeCount = 0;
}

export function countActiveParticles(pool: ParticlePoolState): number {
  let count = 0;
  for (let i = 0; i < pool.slots.length; i += 1) {
    if (pool.slots[i].active) {
      count += 1;
    }
  }
  return count;
}

/** Parses a `#rrggbb` string cleanly into a 24-bit Phaser RGB integer. */
export function parseHexColorToInt(hex: string, fallback = 0xf2b749): number {
  const cleaned = hex.startsWith('#') ? hex.slice(1) : hex;
  if (cleaned.length !== 6) {
    return fallback;
  }
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed & 0xffffff : fallback;
}
