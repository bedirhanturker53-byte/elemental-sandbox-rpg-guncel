/**
 * Pure 4-Phase Articulated Animation Curves, Secondary Follow-Through Physics,
 * and Hierarchical Pivot Solver for v5.0.0 Stylized 2D Rigs.
 * Zero Phaser/DOM imports — 100% unit-testable via node:test.
 */

export type FourPhaseAttackStage = 'idle' | 'anticipation' | 'strike' | 'hitstop' | 'recovery';

export interface FourPhaseAttackConfig {
  readonly anticipationMs: number;
  readonly strikeMs: number;
  /** Impact freeze accent duration (40..55ms recommended for crisp hit feel). */
  readonly hitstopMs: number;
  readonly recoveryMs: number;
  /** Windup angle offset (radians, negative = pull back). */
  readonly windupAngleRad: number;
  /** Strike end angle offset (radians, positive = swing through). */
  readonly strikeAngleRad: number;
  /** Horizontal recoil impulse (px) applied at impact. */
  readonly recoilPx: number;
  /** Peak alpha [0..1] of the crescent SVG smear arc during strike. */
  readonly smearPeakAlpha: number;
}

export interface FourPhaseAttackState {
  active: boolean;
  elapsedMs: number;
  hitstopTriggered: boolean;
  strikeTriggered: boolean;
}

export interface FourPhaseAttackSample {
  readonly stage: FourPhaseAttackStage;
  readonly stageProgress: number;
  readonly totalProgress: number;
  readonly limbAngleRad: number;
  readonly bodyLeanRad: number;
  readonly recoilOffsetX: number;
  readonly recoilOffsetY: number;
  readonly telegraphGlowAlpha: number;
  readonly smearArcAlpha: number;
  readonly smearArcProgress: number;
  readonly hitstopActive: boolean;
  readonly justEnteredStrike: boolean;
  readonly justEnteredHitstop: boolean;
}

export interface FollowThroughSegmentState {
  angleRad: number;
  angularVel: number;
}

export interface FollowThroughStepInput {
  readonly segments: FollowThroughSegmentState[];
  readonly vx: number;
  readonly vy: number;
  readonly facingDir: -1 | 1;
  readonly dtSec: number;
  readonly timeSec: number;
  readonly restAngleRad?: number;
  readonly stiffness?: number;
  readonly damping?: number;
  readonly windStrength?: number;
}

export interface RigJointNodeSpec {
  readonly id: string;
  readonly parentId: string | null;
  readonly localX: number;
  readonly localY: number;
  readonly localRotationRad: number;
}

export interface SolvedJointTransform {
  readonly id: string;
  readonly worldX: number;
  readonly worldY: number;
  readonly worldRotationRad: number;
}

export function clamp01(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}

/**
 * Classic Back.Out easing curve for snappy anticipation windup overshoot.
 */
export function easeBackOut(t: number, overshoot: number = 1.70158): number {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c3 = overshoot + 1;
  const inv = x - 1;
  return 1 + c3 * inv * inv * inv + overshoot * inv * inv;
}

/**
 * Explosive Expo.Out easing for fast strike follow-through.
 */
export function easeExpoOut(t: number): number {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

/**
 * Smooth Cubic.Out easing for recovery settle and recoil damping.
 */
export function easeCubicOut(t: number): number {
  const x = clamp01(t);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

/**
 * Gentle Sine.InOut for calm breathing cycles.
 */
export function easeSineInOut(t: number): number {
  const x = clamp01(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return -(Math.cos(Math.PI * x) - 1) * 0.5;
}

export function createFourPhaseAttackState(): FourPhaseAttackState {
  return {
    active: false,
    elapsedMs: 0,
    hitstopTriggered: false,
    strikeTriggered: false,
  };
}

export function triggerFourPhaseAttack(state: FourPhaseAttackState): void {
  state.active = true;
  state.elapsedMs = 0;
  state.hitstopTriggered = false;
  state.strikeTriggered = false;
}

export function getFourPhaseTotalDurationMs(config: FourPhaseAttackConfig): number {
  return (
    Math.max(1, config.anticipationMs) +
    Math.max(1, config.strikeMs) +
    Math.max(0, config.hitstopMs) +
    Math.max(1, config.recoveryMs)
  );
}

/**
 * Steps a 4-phase articulated attack animation:
 * 1) Anticipation (Back.Out windup + telegraph glow)
 * 2) Strike (Expo.Out fast swing + luminous smear arc)
 * 3) Hit-Stop (40-55ms impact freeze & recoil impulse)
 * 4) Recovery (Cubic.Out settle back to idle stance)
 */
export function stepFourPhaseAttack(
  state: FourPhaseAttackState,
  config: FourPhaseAttackConfig,
  dtMs: number
): FourPhaseAttackSample {
  if (!state.active) {
    return {
      stage: 'idle',
      stageProgress: 0,
      totalProgress: 0,
      limbAngleRad: 0,
      bodyLeanRad: 0,
      recoilOffsetX: 0,
      recoilOffsetY: 0,
      telegraphGlowAlpha: 0,
      smearArcAlpha: 0,
      smearArcProgress: 0,
      hitstopActive: false,
      justEnteredStrike: false,
      justEnteredHitstop: false,
    };
  }

  const safeDt = Math.max(0, Number.isFinite(dtMs) ? dtMs : 0);
  state.elapsedMs += safeDt;

  const t1 = Math.max(1, config.anticipationMs);
  const t2 = t1 + Math.max(1, config.strikeMs);
  const t3 = t2 + Math.max(0, config.hitstopMs);
  const t4 = t3 + Math.max(1, config.recoveryMs);

  if (state.elapsedMs >= t4) {
    state.active = false;
    state.elapsedMs = 0;
    return {
      stage: 'idle',
      stageProgress: 1,
      totalProgress: 1,
      limbAngleRad: 0,
      bodyLeanRad: 0,
      recoilOffsetX: 0,
      recoilOffsetY: 0,
      telegraphGlowAlpha: 0,
      smearArcAlpha: 0,
      smearArcProgress: 1,
      hitstopActive: false,
      justEnteredStrike: false,
      justEnteredHitstop: false,
    };
  }

  const totalProgress = clamp01(state.elapsedMs / t4);

  // Stage 1: Anticipation (Back.Out pullback + glowing telegraph buildup)
  if (state.elapsedMs < t1) {
    const p = clamp01(state.elapsedMs / t1);
    const eased = easeBackOut(p, 1.5);
    return {
      stage: 'anticipation',
      stageProgress: p,
      totalProgress,
      limbAngleRad: config.windupAngleRad * eased,
      bodyLeanRad: -0.14 * eased,
      recoilOffsetX: -config.recoilPx * 0.45 * eased,
      recoilOffsetY: 1.5 * eased,
      telegraphGlowAlpha: clamp01(p * 1.15),
      smearArcAlpha: 0,
      smearArcProgress: 0,
      hitstopActive: false,
      justEnteredStrike: false,
      justEnteredHitstop: false,
    };
  }

  // Stage 2: Fast Strike + Smear Arc (Expo.Out explosive swing)
  if (state.elapsedMs < t2) {
    const p = clamp01((state.elapsedMs - t1) / Math.max(1, config.strikeMs));
    const eased = easeExpoOut(p);
    const justEnteredStrike = !state.strikeTriggered;
    state.strikeTriggered = true;
    const limbAngle =
      config.windupAngleRad + (config.strikeAngleRad - config.windupAngleRad) * eased;
    // Smear arc flares brightest through middle-to-late strike
    const smearWave = Math.sin(p * Math.PI);
    return {
      stage: 'strike',
      stageProgress: p,
      totalProgress,
      limbAngleRad: limbAngle,
      bodyLeanRad: -0.14 + 0.34 * eased,
      recoilOffsetX: config.recoilPx * 0.65 * eased,
      recoilOffsetY: -1.2 * smearWave,
      telegraphGlowAlpha: Math.max(0, 1 - p * 1.8),
      smearArcAlpha: clamp01(smearWave * config.smearPeakAlpha),
      smearArcProgress: p,
      hitstopActive: false,
      justEnteredStrike,
      justEnteredHitstop: false,
    };
  }

  // Stage 3: Hit-Stop & Recoil Accent (40..55ms crisp impact pause)
  if (state.elapsedMs < t3) {
    const p = clamp01((state.elapsedMs - t2) / Math.max(1, config.hitstopMs));
    const justEnteredHitstop = !state.hitstopTriggered;
    state.hitstopTriggered = true;
    return {
      stage: 'hitstop',
      stageProgress: p,
      totalProgress,
      limbAngleRad: config.strikeAngleRad,
      bodyLeanRad: 0.2,
      recoilOffsetX: -config.recoilPx * (1 - p * 0.25),
      recoilOffsetY: 1.8 * (1 - p),
      telegraphGlowAlpha: 0,
      smearArcAlpha: clamp01((1 - p) * config.smearPeakAlpha * 0.72),
      smearArcProgress: 1,
      hitstopActive: true,
      justEnteredStrike: false,
      justEnteredHitstop,
    };
  }

  // Stage 4: Smooth Recovery (Cubic.Out back to rest)
  const p = clamp01((state.elapsedMs - t3) / Math.max(1, config.recoveryMs));
  const eased = easeCubicOut(p);
  const inv = 1 - eased;
  return {
    stage: 'recovery',
    stageProgress: p,
    totalProgress,
    limbAngleRad: config.strikeAngleRad * inv,
    bodyLeanRad: 0.2 * inv,
    recoilOffsetX: -config.recoilPx * 0.75 * inv,
    recoilOffsetY: 0,
    telegraphGlowAlpha: 0,
    smearArcAlpha: clamp01(Math.max(0, 0.35 - p) * config.smearPeakAlpha),
    smearArcProgress: 1,
    hitstopActive: false,
    justEnteredStrike: false,
    justEnteredHitstop: false,
  };
}

/**
 * Creates a multi-segment follow-through chain for flowing capes or tails.
 */
export function createFollowThroughChain(
  segmentCount: number,
  initialAngleRad: number = 0
): FollowThroughSegmentState[] {
  const count = Math.max(1, Math.floor(segmentCount));
  const chain: FollowThroughSegmentState[] = [];
  for (let i = 0; i < count; i += 1) {
    chain.push({ angleRad: initialAngleRad, angularVel: 0 });
  }
  return chain;
}

/**
 * Steps delayed secondary follow-through spring physics along a cape or tail chain.
 * Reacts naturally to run velocity, jump/fall vertical motion, and soft ambient breeze.
 */
export function stepFollowThroughChain(input: FollowThroughStepInput): void {
  const { segments, vx, vy, facingDir } = input;
  if (segments.length === 0) return;

  const dt = Math.max(0.001, Math.min(0.05, Number.isFinite(input.dtSec) ? input.dtSec : 0.016));
  const restAngle = input.restAngleRad ?? 0.08;
  const baseStiffness = input.stiffness ?? 34;
  const baseDamping = input.damping ?? 7.8;
  const windStrength = input.windStrength ?? 0.14;

  // Forward velocity in the character's local facing space pushes the cape backward (+)
  const localForwardSpeed = vx * facingDir;
  const runBillow = Math.max(-0.55, Math.min(0.95, localForwardSpeed / 195));
  const airLift = Math.max(-0.45, Math.min(0.6, -vy / 340));

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const lagFactor = 1 + i * 0.28;
    const wave =
      Math.sin(input.timeSec * (3.6 + Math.abs(runBillow) * 5.2) - i * 0.92) *
      (windStrength + Math.abs(runBillow) * 0.12) *
      (0.7 + i * 0.25);

    const parentAngle = i === 0 ? restAngle : segments[i - 1].angleRad;
    const targetAngle =
      i === 0
        ? restAngle + runBillow * 0.72 + airLift * 0.35 + wave
        : parentAngle * 0.68 + runBillow * 0.28 * lagFactor + airLift * 0.2 + wave;

    const stiffness = baseStiffness / (1 + i * 0.22);
    const damping = baseDamping / (1 + i * 0.12);
    const accel = (targetAngle - seg.angleRad) * stiffness - seg.angularVel * damping;
    seg.angularVel += accel * dt;
    seg.angleRad += seg.angularVel * dt;

    // Clamp against extreme spin on large teleports
    if (seg.angleRad > 1.55) {
      seg.angleRad = 1.55;
      seg.angularVel *= 0.2;
    } else if (seg.angleRad < -1.25) {
      seg.angleRad = -1.25;
      seg.angularVel *= 0.2;
    }
  }
}

/**
 * Pure hierarchical joint transform solver (parent -> child local offset & rotation).
 */
export function solveRigHierarchy(
  specs: readonly RigJointNodeSpec[]
): Map<string, SolvedJointTransform> {
  const solved = new Map<string, SolvedJointTransform>();
  const byId = new Map<string, RigJointNodeSpec>();
  for (const s of specs) {
    byId.set(s.id, s);
  }

  const visit = (spec: RigJointNodeSpec): SolvedJointTransform => {
    const cached = solved.get(spec.id);
    if (cached) return cached;

    if (!spec.parentId || !byId.has(spec.parentId)) {
      const rootTransform: SolvedJointTransform = {
        id: spec.id,
        worldX: spec.localX,
        worldY: spec.localY,
        worldRotationRad: spec.localRotationRad,
      };
      solved.set(spec.id, rootTransform);
      return rootTransform;
    }

    const parent = visit(byId.get(spec.parentId)!);
    const cos = Math.cos(parent.worldRotationRad);
    const sin = Math.sin(parent.worldRotationRad);
    const worldX = parent.worldX + spec.localX * cos - spec.localY * sin;
    const worldY = parent.worldY + spec.localX * sin + spec.localY * cos;
    const result: SolvedJointTransform = {
      id: spec.id,
      worldX,
      worldY,
      worldRotationRad: parent.worldRotationRad + spec.localRotationRad,
    };
    solved.set(spec.id, result);
    return result;
  };

  for (const spec of specs) {
    visit(spec);
  }
  return solved;
}
