import type { EnemyBehaviorType } from '../data/types';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'fall'
  | 'attack'
  | 'climb'
  | 'swim'
  | 'hurt';

export type EntityAnimBehavior = EnemyBehaviorType | 'npc' | 'animal';

export interface PlayerAnimInput {
  readonly vx: number;
  readonly vy: number;
  readonly onGround: boolean;
  readonly isClimbing: boolean;
  readonly isSwimming: boolean;
  readonly isAttacking: boolean;
  readonly hurtTimerMs: number;
}

export interface AnimFrameStepResult {
  readonly frame: number;
  readonly timerMs: number;
}

export const PLAYER_ANIM_FRAME_COUNTS: Readonly<Record<PlayerAnimState, number>> = Object.freeze({
  idle: 2,
  walk: 4,
  jump: 1,
  fall: 1,
  attack: 2,
  climb: 2,
  swim: 2,
  hurt: 1,
});

export const PLAYER_ANIM_FRAME_DURATION_MS: Readonly<Record<PlayerAnimState, number>> =
  Object.freeze({
    idle: 520,
    walk: 110,
    jump: 200,
    fall: 200,
    attack: 95,
    climb: 150,
    swim: 210,
    hurt: 200,
  });

const WALK_SPEED_THRESHOLD = 8;

/**
 * Resolves the active player animation state using strict visual priority:
 * hurt > attack > climb > swim > jump/fall > walk > idle.
 */
export function resolvePlayerAnimState(input: PlayerAnimInput): PlayerAnimState {
  if (input.hurtTimerMs > 0) {
    return 'hurt';
  }
  if (input.isAttacking) {
    return 'attack';
  }
  if (input.isClimbing) {
    return 'climb';
  }
  if (input.isSwimming) {
    return 'swim';
  }
  if (!input.onGround) {
    return input.vy < 0 ? 'jump' : 'fall';
  }
  if (Math.abs(input.vx) > WALK_SPEED_THRESHOLD) {
    return 'walk';
  }
  return 'idle';
}

/**
 * Deterministically advances a frame index and leftover accumulator timer.
 */
export function advanceAnimFrame(
  currentFrame: number,
  timerMs: number,
  deltaMs: number,
  frameCount: number,
  frameDurationMs: number
): AnimFrameStepResult {
  const safeCount = Math.max(1, Math.floor(frameCount));
  const safeFrame = ((Math.floor(currentFrame) % safeCount) + safeCount) % safeCount;

  if (safeCount <= 1 || frameDurationMs <= 0 || !Number.isFinite(deltaMs) || deltaMs <= 0) {
    return { frame: safeFrame, timerMs: Math.max(0, Number.isFinite(timerMs) ? timerMs : 0) };
  }

  let nextTimer = Math.max(0, Number.isFinite(timerMs) ? timerMs : 0) + deltaMs;
  let nextFrame = safeFrame;

  const steps = Math.floor(nextTimer / frameDurationMs);
  if (steps > 0) {
    nextFrame = (safeFrame + steps) % safeCount;
    nextTimer = nextTimer - steps * frameDurationMs;
  }

  return {
    frame: nextFrame,
    timerMs: nextTimer,
  };
}

/**
 * Returns deterministic 2-frame cycle index (0 or 1) for enemies, NPCs, and animals.
 */
export function getEntityAnimFrame(
  elapsedMs: number,
  isMoving: boolean,
  behaviorType: EntityAnimBehavior
): 0 | 1 {
  const safeElapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;

  let periodMs: number;
  switch (behaviorType) {
    case 'flying':
      // Crisp continuous wing-flap cadence even when hovering
      periodMs = isMoving ? 150 : 210;
      break;
    case 'hopper':
      // Fast squash-and-stretch while hopping, gentle breathing when idle
      periodMs = isMoving ? 190 : 480;
      break;
    case 'ranged':
      periodMs = isMoving ? 220 : 440;
      break;
    case 'melee':
      periodMs = isMoving ? 180 : 460;
      break;
    case 'npc':
      periodMs = isMoving ? 230 : 620;
      break;
    case 'animal':
      periodMs = isMoving ? 210 : 560;
      break;
    default:
      periodMs = isMoving ? 220 : 500;
      break;
  }

  return Math.floor(safeElapsed / periodMs) % 2 === 0 ? 0 : 1;
}

/**
 * Formats compact DevTools telemetry label for the active player animation frame, e.g. "walk #2".
 */
export function formatPlayerAnimTelemetry(state: PlayerAnimState, frameIndex: number): string {
  const maxFrames = PLAYER_ANIM_FRAME_COUNTS[state] ?? 1;
  const clampedOneBased = (Math.max(0, Math.floor(frameIndex)) % maxFrames) + 1;
  return `${state} #${clampedOneBased}`;
}

export type BossAnimFrame = 0 | 1 | 2;

export interface BossAnimInput {
  readonly isTelegraphing: boolean;
  readonly isAttacking: boolean;
  readonly elapsedMs: number;
  readonly frameDurationMs?: number;
}

export const DEFAULT_BOSS_IDLE_FRAME_MS = 320;

/**
 * Deterministic 3-frame boss animation resolver for all 12 bosses (v1.8.1):
 * - Frame 2: active telegraph or attack pose (glowing eyes & elemental charge)
 * - Frame 0 / 1: idle/movement breathing & wing/limb cadence alternating every `frameDurationMs`
 */
export function resolveBossAnimFrame(input: BossAnimInput): BossAnimFrame {
  if (input.isTelegraphing || input.isAttacking) {
    return 2;
  }
  const safeElapsed = Number.isFinite(input.elapsedMs) && input.elapsedMs > 0 ? input.elapsedMs : 0;
  const safeDuration =
    typeof input.frameDurationMs === 'number' &&
    Number.isFinite(input.frameDurationMs) &&
    input.frameDurationMs > 0
      ? input.frameDurationMs
      : DEFAULT_BOSS_IDLE_FRAME_MS;

  return Math.floor(safeElapsed / safeDuration) % 2 === 0 ? 0 : 1;
}

/**
 * Resolves the texture key for a boss animation frame (0 -> baseKey, 1 -> `${baseKey}_f1`, 2 -> `${baseKey}_f2`).
 */
export function getBossFrameKey(baseKey: string, frame: BossAnimFrame): string {
  if (frame === 0) {
    return baseKey;
  }
  return `${baseKey}_f${frame}`;
}

