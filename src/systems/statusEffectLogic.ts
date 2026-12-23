import type {
  ActiveStatusEffectView,
  StatusEffectId,
  StatusEffectInstance,
} from '../data/types';

export const STATUS_DOT_TICK_MS = 1000;
export const STATUS_WET_SPEED_MULTIPLIER = 0.85; // -15% speed
export const STATUS_CHILLED_SPEED_MULTIPLIER = 0.75; // -25% speed
export const STATUS_SLOW_SPEED_MULTIPLIER = 0.65; // -35% speed
export const STATUS_FROZEN_DEFAULT_MS = 1300;
export const STATUS_FROZEN_BOSS_FACTOR = 0.6; // 40% shorter on bosses

export function scaleBossFrozenDurationMs(durationMs: number): number {
  return Math.max(200, Math.round(Math.max(0, durationMs) * STATUS_FROZEN_BOSS_FACTOR));
}

export interface StatusEffectMeta {
  readonly id: StatusEffectId;
  readonly label: string;
  readonly shortLabel: string;
  readonly iconKey: string;
  readonly colorHex: string;
  readonly colorNumber: number;
  readonly isDebuff: boolean;
}

export const STATUS_EFFECT_META: Readonly<Record<StatusEffectId, StatusEffectMeta>> = Object.freeze({
  burning: Object.freeze({
    id: 'burning',
    label: 'Yanma',
    shortLabel: 'Yanma',
    iconKey: 'status_burning',
    colorHex: '#fb923c',
    colorNumber: 0xfb923c,
    isDebuff: true,
  }),
  wet: Object.freeze({
    id: 'wet',
    label: 'Islak',
    shortLabel: 'Islak',
    iconKey: 'status_wet',
    colorHex: '#38bdf8',
    colorNumber: 0x38bdf8,
    isDebuff: true,
  }),
  stunned: Object.freeze({
    id: 'stunned',
    label: 'Sersem',
    shortLabel: 'Sersem',
    iconKey: 'status_stunned',
    colorHex: '#facc15',
    colorNumber: 0xfacc15,
    isDebuff: true,
  }),
  knockback: Object.freeze({
    id: 'knockback',
    label: 'Geri İtme',
    shortLabel: 'İtme',
    iconKey: 'status_knockback',
    colorHex: '#67e8f9',
    colorNumber: 0x67e8f9,
    isDebuff: true,
  }),
  slow: Object.freeze({
    id: 'slow',
    label: 'Yavaşlama',
    shortLabel: 'Yavaş',
    iconKey: 'status_slow',
    colorHex: '#60a5fa',
    colorNumber: 0x60a5fa,
    isDebuff: true,
  }),
  poisoned: Object.freeze({
    id: 'poisoned',
    label: 'Zehirli',
    shortLabel: 'Zehir',
    iconKey: 'status_poisoned',
    colorHex: '#4ade80',
    colorNumber: 0x4ade80,
    isDebuff: true,
  }),
  shielded: Object.freeze({
    id: 'shielded',
    label: 'Kalkanlı',
    shortLabel: 'Kalkanlı',
    iconKey: 'status_shielded',
    colorHex: '#7dd3fc',
    colorNumber: 0x7dd3fc,
    isDebuff: false,
  }),
  chilled: Object.freeze({
    id: 'chilled',
    label: 'Üşüme',
    shortLabel: 'Üşüme',
    iconKey: 'status_chilled',
    colorHex: '#7dd3fc',
    colorNumber: 0x7dd3fc,
    isDebuff: true,
  }),
  frozen: Object.freeze({
    id: 'frozen',
    label: 'Donmuş',
    shortLabel: 'Donmuş',
    iconKey: 'status_frozen',
    colorHex: '#bae6fd',
    colorNumber: 0xbae6fd,
    isDebuff: true,
  }),
  shocked: Object.freeze({
    id: 'shocked',
    label: 'Şok',
    shortLabel: 'Şok',
    iconKey: 'status_shocked',
    colorHex: '#facc15',
    colorNumber: 0xfacc15,
    isDebuff: true,
  }),
});

export const STATUS_SHOCKED_CRIT_DAMAGE_MULTIPLIER = 1.2; // +20% incoming critical damage while Shocked

export interface ApplyStatusInput {
  readonly id: StatusEffectId;
  readonly durationMs: number;
  readonly power?: number;
  readonly sourceId?: string;
}

export interface StatusDotTickEvent {
  readonly id: 'burning' | 'poisoned';
  readonly power: number;
  readonly isFireElemental: boolean;
  readonly sourceId?: string;
}

export interface StepStatusEffectsResult {
  readonly next: StatusEffectInstance[];
  readonly ticks: StatusDotTickEvent[];
  readonly expired: StatusEffectId[];
}

/**
 * Applies or refreshes a status effect without creating duplicate entries of the same id.
 * If already active: refreshes duration to max(current, new) and keeps max(current, new) power.
 */
export function applyStatusEffectToList(
  current: readonly StatusEffectInstance[],
  input: ApplyStatusInput
): StatusEffectInstance[] {
  const durationMs = Math.max(0, Math.round(input.durationMs));
  if (durationMs <= 0) {
    return current.map((item) => ({ ...item }));
  }

  const power = Math.max(0, input.power ?? 0);
  const existingIndex = current.findIndex((item) => item.id === input.id);

  if (existingIndex === -1) {
    return [
      ...current.map((item) => ({ ...item })),
      {
        id: input.id,
        remainingMs: durationMs,
        durationMs,
        tickTimerMs: 0,
        power,
        sourceId: input.sourceId,
      },
    ];
  }

  return current.map((item, idx) => {
    if (idx !== existingIndex) {
      return { ...item };
    }
    return {
      ...item,
      remainingMs: Math.max(item.remainingMs, durationMs),
      durationMs: Math.max(item.durationMs, durationMs),
      power: Math.max(item.power, power),
      sourceId: input.sourceId ?? item.sourceId,
    };
  });
}

/**
 * Steps all active status timers by dtMs, emits 1000ms DoT ticks for burning & poisoned,
 * and prunes expired effects cleanly.
 */
export function stepStatusEffectsList(
  current: readonly StatusEffectInstance[],
  dtMs: number
): StepStatusEffectsResult {
  if (current.length === 0 || dtMs <= 0) {
    return {
      next: current.map((item) => ({ ...item })),
      ticks: [],
      expired: [],
    };
  }

  const next: StatusEffectInstance[] = [];
  const ticks: StatusDotTickEvent[] = [];
  const expired: StatusEffectId[] = [];

  for (const item of current) {
    const remainingMs = Math.max(0, item.remainingMs - dtMs);
    let tickTimerMs = item.tickTimerMs + dtMs;

    if (item.id === 'burning' || item.id === 'poisoned') {
      while (tickTimerMs >= STATUS_DOT_TICK_MS) {
        tickTimerMs -= STATUS_DOT_TICK_MS;
        ticks.push({
          id: item.id,
          power: Math.max(1, item.power),
          isFireElemental: item.id === 'burning',
          sourceId: item.sourceId,
        });
      }
    }

    if (remainingMs <= 0) {
      expired.push(item.id);
      continue;
    }

    next.push({
      ...item,
      remainingMs,
      tickTimerMs,
    });
  }

  return { next, ticks, expired };
}

export function computeStatusMoveSpeedMultiplier(
  active: readonly StatusEffectInstance[]
): number {
  let mult = 1.0;
  for (const item of active) {
    if (item.remainingMs <= 0) continue;
    if (item.id === 'frozen') {
      return 0;
    }
    if (item.id === 'wet') {
      mult *= STATUS_WET_SPEED_MULTIPLIER;
    } else if (item.id === 'chilled') {
      mult *= STATUS_CHILLED_SPEED_MULTIPLIER;
    } else if (item.id === 'slow') {
      mult *= STATUS_SLOW_SPEED_MULTIPLIER;
    }
  }
  return Number(mult.toFixed(4));
}

export function hasStatusEffect(
  active: readonly StatusEffectInstance[],
  id: StatusEffectId
): boolean {
  return active.some((item) => item.id === id && item.remainingMs > 0);
}

export function toStatusEffectViews(
  active: readonly StatusEffectInstance[]
): ActiveStatusEffectView[] {
  return active
    .filter((item) => item.remainingMs > 0)
    .map((item) => {
      const meta = STATUS_EFFECT_META[item.id];
      return {
        id: item.id,
        label: meta.label,
        remainingMs: Math.round(item.remainingMs),
        durationMs: Math.round(item.durationMs),
        power: Math.round(item.power),
        isDebuff: meta.isDebuff,
      };
    });
}
