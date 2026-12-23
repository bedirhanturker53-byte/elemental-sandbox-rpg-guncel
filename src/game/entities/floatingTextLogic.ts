/**
 * v2.0.0 — Pure Parabolic Floating Combat Text Logic (Phaser / DOM independent).
 * Fixed-capacity pool (24 slots) with horizontal scatter, upward arc + gravity bounce,
 * 1.35x crit pop-in scale curve, and smooth fade-out.
 */

export const FLOATING_TEXT_POOL_CAPACITY = 24;

export type FloatingTextKind = 'damage' | 'crit' | 'heal' | 'reaction' | 'label';

export interface FloatingTextSlot {
  active: boolean;
  x: number;
  y: number;
  originY: number;
  vx: number;
  vy: number;
  gravity: number;
  bounced: boolean;
  ageSec: number;
  ttlSec: number;
  scale: number;
  alpha: number;
  kind: FloatingTextKind;
  text: string;
  color: string;
}

export interface FloatingTextPoolState {
  readonly capacity: number;
  readonly slots: FloatingTextSlot[];
  spawnSeq: number;
}

export interface SpawnFloatingTextParams {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  readonly kind?: FloatingTextKind;
  readonly vxOverride?: number;
}

const SCATTER_PATTERN: readonly number[] = Object.freeze([
  -28, 30, -18, 22, -38, 36, -12, 16,
]);

export function createFloatingTextPoolState(
  capacity: number = FLOATING_TEXT_POOL_CAPACITY
): FloatingTextPoolState {
  const safeCap = Math.max(1, Math.floor(capacity));
  const slots: FloatingTextSlot[] = [];
  for (let i = 0; i < safeCap; i += 1) {
    slots.push({
      active: false,
      x: 0,
      y: 0,
      originY: 0,
      vx: 0,
      vy: 0,
      gravity: 190,
      bounced: false,
      ageSec: 0,
      ttlSec: 0.85,
      scale: 1,
      alpha: 1,
      kind: 'damage',
      text: '',
      color: '#f8fafc',
    });
  }
  return {
    capacity: safeCap,
    slots,
    spawnSeq: 0,
  };
}

/**
 * Computes crisp pop-in scale curve:
 * - Crit: peaks at 1.35x at ~85ms, settles to 1.06x by ~220ms
 * - Reaction: peaks at 1.24x at ~95ms, settles to 1.04x by ~230ms
 * - Damage/Heal/Label: peaks at 1.12x at ~70ms, settles to 1.0x by ~170ms
 */
export function computeFloatingTextScale(
  ageSec: number,
  kind: FloatingTextKind
): number {
  const t = Math.max(0, ageSec);
  if (kind === 'crit') {
    if (t < 0.085) {
      const p = t / 0.085;
      return 0.85 + (1.35 - 0.85) * p;
    }
    if (t < 0.22) {
      const p = (t - 0.085) / (0.22 - 0.085);
      return 1.35 - (1.35 - 1.06) * p;
    }
    return 1.06;
  }

  if (kind === 'reaction') {
    if (t < 0.095) {
      const p = t / 0.095;
      return 0.88 + (1.24 - 0.88) * p;
    }
    if (t < 0.23) {
      const p = (t - 0.095) / (0.23 - 0.095);
      return 1.24 - (1.24 - 1.04) * p;
    }
    return 1.04;
  }

  if (t < 0.07) {
    const p = t / 0.07;
    return 0.9 + (1.12 - 0.9) * p;
  }
  if (t < 0.17) {
    const p = (t - 0.07) / (0.17 - 0.07);
    return 1.12 - (1.12 - 1.0) * p;
  }
  return 1.0;
}

/**
 * Spawns a floating text into the first inactive slot, or evicts the oldest active slot
 * when the pool is at capacity (ensuring active count never exceeds pool.capacity).
 */
export function spawnFloatingTextSlot(
  pool: FloatingTextPoolState,
  params: SpawnFloatingTextParams
): FloatingTextSlot {
  let chosen = pool.slots[0];
  let maxAge = -1;

  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) {
      chosen = slot;
      break;
    }
    if (slot.ageSec > maxAge) {
      maxAge = slot.ageSec;
      chosen = slot;
    }
  }

  const kind: FloatingTextKind = params.kind ?? 'damage';
  const seq = pool.spawnSeq;
  pool.spawnSeq += 1;

  const defaultVx =
    kind === 'reaction' || kind === 'label'
      ? (SCATTER_PATTERN[seq % SCATTER_PATTERN.length] ?? 0) * 0.45
      : SCATTER_PATTERN[seq % SCATTER_PATTERN.length] ?? 0;

  chosen.active = true;
  chosen.x = params.x;
  chosen.y = params.y;
  chosen.originY = params.y;
  chosen.vx = params.vxOverride ?? defaultVx;
  chosen.vy =
    kind === 'crit'
      ? -92
      : kind === 'reaction'
        ? -68
        : kind === 'heal'
          ? -64
          : kind === 'label'
            ? -52
            : -76;
  chosen.gravity =
    kind === 'reaction' || kind === 'label'
      ? 95
      : kind === 'heal'
        ? 110
        : 205;
  chosen.bounced = false;
  chosen.ageSec = 0;
  chosen.ttlSec =
    kind === 'reaction'
      ? 1.35
      : kind === 'crit'
        ? 1.05
        : kind === 'heal'
          ? 0.95
          : 0.85;
  chosen.scale = computeFloatingTextScale(0, kind);
  chosen.alpha = 1;
  chosen.kind = kind;
  chosen.text = params.text;
  chosen.color = params.color;

  return chosen;
}

/**
 * Advances all active slots in the pool by `dtSec` seconds.
 * Returns the number of currently active slots.
 */
export function stepFloatingTextPool(
  pool: FloatingTextPoolState,
  dtSec: number
): number {
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  let activeCount = 0;

  for (let i = 0; i < pool.slots.length; i += 1) {
    const slot = pool.slots[i];
    if (!slot.active) {
      continue;
    }

    slot.ageSec += safeDt;
    if (slot.ageSec >= slot.ttlSec) {
      slot.active = false;
      slot.alpha = 0;
      continue;
    }

    slot.vy += slot.gravity * safeDt;
    slot.x += slot.vx * safeDt;
    slot.y += slot.vy * safeDt;
    // Gentle horizontal air drag
    slot.vx *= Math.max(0, 1 - 1.9 * safeDt);

    // Subtle ground-plane micro-bounce for damage/crit numbers falling past originY + 4
    if (!slot.bounced && slot.vy > 0 && slot.y > slot.originY + 4) {
      slot.y = slot.originY + 4;
      slot.vy = -slot.vy * 0.34;
      slot.bounced = true;
    }

    slot.scale = computeFloatingTextScale(slot.ageSec, slot.kind);

    const progress = slot.ageSec / slot.ttlSec;
    slot.alpha = progress < 0.62 ? 1 : Math.max(0, 1 - (progress - 0.62) / 0.38);
    activeCount += 1;
  }

  return activeCount;
}

export function countActiveFloatingTexts(pool: FloatingTextPoolState): number {
  let count = 0;
  for (let i = 0; i < pool.slots.length; i += 1) {
    if (pool.slots[i].active) {
      count += 1;
    }
  }
  return count;
}

export function clearFloatingTextPool(pool: FloatingTextPoolState): void {
  for (let i = 0; i < pool.slots.length; i += 1) {
    pool.slots[i].active = false;
    pool.slots[i].alpha = 0;
  }
}
