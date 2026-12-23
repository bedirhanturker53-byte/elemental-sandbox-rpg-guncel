import type { DamageType, EnemyBehaviorArchetype } from '../data/types';

export const FRONT_SHIELD_BLOCK_RATIO = 0.68;
export const FRONT_SHIELD_DAMAGE_MULTIPLIER = 0.32;
export const FRONT_SHIELD_BACKSTAB_MULTIPLIER = 1.15;

export const SNIPER_PREFERRED_MIN_PX = 180;
export const SNIPER_PREFERRED_MAX_PX = 340;
export const SNIPER_AIM_DURATION_SEC = 0.65;
export const SNIPER_PROJECTILE_SPEED_PX = 470;
export const SNIPER_COOLDOWN_SEC = 2.6;

export const CEILING_AMBUSH_TRIGGER_RANGE_PX = 190;
export const CEILING_AMBUSH_FLASH_DURATION_SEC = 0.22;
export const CEILING_AMBUSH_LUNGE_SPEED_PX = 310;

export const SPLITTER_EXPLODE_FUSE_SEC = 0.55;
export const SPLITTER_EXPLODE_RADIUS_PX = 64;
export const SPLITTER_MAX_POOL_CAPACITY = 24;
export const SPLITTER_SAFE_SPLIT_THRESHOLD = 22;
export const SPLITTER_DEFAULT_SPLIT_COUNT = 2;

export const BLINK_FLANKER_COOLDOWN_SEC = 3.2;
export const BLINK_FLANKER_TELEGRAPH_SEC = 0.35;
export const BLINK_FLANKER_MIN_OFFSET_PX = 70;
export const BLINK_FLANKER_MAX_OFFSET_PX = 95;
export const BLINK_FLANKER_TRIGGER_RANGE_PX = 260;

export interface FrontShieldInput {
  readonly enemyX: number;
  readonly enemyFacing: 1 | -1;
  readonly attackerX?: number;
  readonly damageType: DamageType;
  readonly isPiercing?: boolean;
  readonly isAoe?: boolean;
}

export interface FrontShieldResult {
  readonly multiplier: number;
  readonly blockedByShield: boolean;
  readonly backstab: boolean;
  readonly floatingLabel: string | null;
}

/**
 * Evaluates directional front-shield mitigation for `front_shielded` enemies:
 * - Physical, non-piercing, non-AoE strikes from the enemy's facing side are reduced by 68% (0.32x).
 * - Strikes from behind deal 115% bonus damage (1.15x).
 * - Piercing, AoE, or elemental/magic hits bypass the front shield cleanly (1.0x).
 */
export function resolveFrontShieldMitigation(input: FrontShieldInput): FrontShieldResult {
  if (input.attackerX === undefined || !Number.isFinite(input.attackerX)) {
    return {
      multiplier: 1,
      blockedByShield: false,
      backstab: false,
      floatingLabel: null,
    };
  }

  const dxToAttacker = input.attackerX - input.enemyX;
  const fromFront =
    Math.abs(dxToAttacker) <= 4 ? true : (dxToAttacker > 0 ? 1 : -1) === input.enemyFacing;

  if (!fromFront) {
    return {
      multiplier: FRONT_SHIELD_BACKSTAB_MULTIPLIER,
      blockedByShield: false,
      backstab: true,
      floatingLabel: null,
    };
  }

  if (input.isPiercing || input.isAoe || input.damageType !== 'physical') {
    return {
      multiplier: 1,
      blockedByShield: false,
      backstab: false,
      floatingLabel: null,
    };
  }

  return {
    multiplier: FRONT_SHIELD_DAMAGE_MULTIPLIER,
    blockedByShield: true,
    backstab: false,
    floatingLabel: '🛡 KALKAN',
  };
}

export interface SniperTelegraphState {
  readonly phase: 'positioning' | 'aiming';
  readonly aimElapsedSec: number;
  readonly cooldownSec: number;
  readonly lockedTargetX: number;
  readonly lockedTargetY: number;
}

export interface SniperTelegraphInput {
  readonly state: SniperTelegraphState;
  readonly enemyX: number;
  readonly enemyY: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerAlive: boolean;
  readonly moveSpeed: number;
  readonly dtSec: number;
  readonly aimDurationSec?: number;
  readonly cooldownSec?: number;
  readonly projectileSpeedPx?: number;
  readonly minRangePx?: number;
  readonly maxRangePx?: number;
}

export interface SniperTelegraphStepResult {
  readonly nextState: SniperTelegraphState;
  readonly facing: 1 | -1;
  readonly vx: number;
  readonly isAiming: boolean;
  readonly aimProgress: number;
  readonly wantsFire: boolean;
  readonly fireDirX: number;
  readonly fireDirY: number;
  readonly projectileSpeedPx: number;
}

export function createInitialSniperState(): SniperTelegraphState {
  return {
    phase: 'positioning',
    aimElapsedSec: 0,
    cooldownSec: 0.6,
    lockedTargetX: 0,
    lockedTargetY: 0,
  };
}

export function stepSniperTelegraph(input: SniperTelegraphInput): SniperTelegraphStepResult {
  const dt = Math.max(0, input.dtSec);
  const aimDur = Math.max(0.2, input.aimDurationSec ?? SNIPER_AIM_DURATION_SEC);
  const shotCd = Math.max(0.8, input.cooldownSec ?? SNIPER_COOLDOWN_SEC);
  const speedPx = Math.max(440, input.projectileSpeedPx ?? SNIPER_PROJECTILE_SPEED_PX);
  const minBand = input.minRangePx ?? SNIPER_PREFERRED_MIN_PX;
  const maxBand = input.maxRangePx ?? SNIPER_PREFERRED_MAX_PX;

  const dx = input.playerX - input.enemyX;
  const dy = input.playerY - input.enemyY;
  const distPx = Math.hypot(dx, dy);
  const facing: 1 | -1 = dx >= 0 ? 1 : -1;

  if (!input.playerAlive) {
    return {
      nextState: {
        phase: 'positioning',
        aimElapsedSec: 0,
        cooldownSec: Math.max(0, input.state.cooldownSec - dt),
        lockedTargetX: input.playerX,
        lockedTargetY: input.playerY,
      },
      facing,
      vx: 0,
      isAiming: false,
      aimProgress: 0,
      wantsFire: false,
      fireDirX: facing,
      fireDirY: 0,
      projectileSpeedPx: speedPx,
    };
  }

  if (input.state.phase === 'aiming') {
    const nextElapsed = input.state.aimElapsedSec + dt;
    // Track player softly during first 70% of aim, then lock line for fair dodging
    const lockRatio = nextElapsed / aimDur;
    const targetX = lockRatio < 0.72 ? input.playerX : input.state.lockedTargetX;
    const targetY = lockRatio < 0.72 ? input.playerY : input.state.lockedTargetY;
    const aimDx = targetX - input.enemyX;
    const aimDy = targetY - input.enemyY;
    const aimLen = Math.hypot(aimDx, aimDy) || 1;

    if (nextElapsed >= aimDur) {
      return {
        nextState: {
          phase: 'positioning',
          aimElapsedSec: 0,
          cooldownSec: shotCd,
          lockedTargetX: targetX,
          lockedTargetY: targetY,
        },
        facing: aimDx >= 0 ? 1 : -1,
        vx: 0,
        isAiming: false,
        aimProgress: 1,
        wantsFire: true,
        fireDirX: aimDx / aimLen,
        fireDirY: aimDy / aimLen,
        projectileSpeedPx: speedPx,
      };
    }

    return {
      nextState: {
        phase: 'aiming',
        aimElapsedSec: nextElapsed,
        cooldownSec: 0,
        lockedTargetX: targetX,
        lockedTargetY: targetY,
      },
      facing: aimDx >= 0 ? 1 : -1,
      vx: 0,
      isAiming: true,
      aimProgress: Math.max(0, Math.min(1, nextElapsed / aimDur)),
      wantsFire: false,
      fireDirX: aimDx / aimLen,
      fireDirY: aimDy / aimLen,
      projectileSpeedPx: speedPx,
    };
  }

  const nextCooldown = Math.max(0, input.state.cooldownSec - dt);
  let vx = 0;
  if (distPx < minBand) {
    vx = -facing * input.moveSpeed * 0.9;
  } else if (distPx > maxBand) {
    vx = facing * input.moveSpeed;
  }

  const inFireEnvelope = distPx <= maxBand + 80 && distPx >= 48;
  if (nextCooldown <= 0 && inFireEnvelope) {
    return {
      nextState: {
        phase: 'aiming',
        aimElapsedSec: 0,
        cooldownSec: 0,
        lockedTargetX: input.playerX,
        lockedTargetY: input.playerY,
      },
      facing,
      vx: 0,
      isAiming: true,
      aimProgress: 0,
      wantsFire: false,
      fireDirX: distPx > 0.001 ? dx / distPx : facing,
      fireDirY: distPx > 0.001 ? dy / distPx : 0,
      projectileSpeedPx: speedPx,
    };
  }

  return {
    nextState: {
      phase: 'positioning',
      aimElapsedSec: 0,
      cooldownSec: nextCooldown,
      lockedTargetX: input.playerX,
      lockedTargetY: input.playerY,
    },
    facing,
    vx,
    isAiming: false,
    aimProgress: 0,
    wantsFire: false,
    fireDirX: distPx > 0.001 ? dx / distPx : facing,
    fireDirY: distPx > 0.001 ? dy / distPx : 0,
    projectileSpeedPx: speedPx,
  };
}

export type CeilingAmbushPhase = 'perched' | 'warning' | 'lunging' | 'engaged';

export interface CeilingAmbushState {
  readonly phase: CeilingAmbushPhase;
  readonly timerSec: number;
  readonly lungeDirX: number;
  readonly lungeDirY: number;
}

export interface CeilingAmbushInput {
  readonly state: CeilingAmbushState;
  readonly enemyX: number;
  readonly enemyY: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerAlive: boolean;
  readonly dtSec: number;
  readonly triggerRangePx?: number;
  readonly flashDurationSec?: number;
  readonly lungeSpeedPx?: number;
}

export interface CeilingAmbushStepResult {
  readonly nextState: CeilingAmbushState;
  readonly stayMotionless: boolean;
  readonly showWarningFlash: boolean;
  readonly triggerLungeImpulse: boolean;
  readonly lungeVx: number;
  readonly lungeVy: number;
  readonly useNormalChase: boolean;
}

export function createInitialCeilingAmbushState(): CeilingAmbushState {
  return {
    phase: 'perched',
    timerSec: 0,
    lungeDirX: 0,
    lungeDirY: 1,
  };
}

export function stepCeilingAmbush(input: CeilingAmbushInput): CeilingAmbushStepResult {
  const dt = Math.max(0, input.dtSec);
  const triggerRange = input.triggerRangePx ?? CEILING_AMBUSH_TRIGGER_RANGE_PX;
  const flashDur = Math.max(0.1, input.flashDurationSec ?? CEILING_AMBUSH_FLASH_DURATION_SEC);
  const lungeSpeed = Math.max(180, input.lungeSpeedPx ?? CEILING_AMBUSH_LUNGE_SPEED_PX);

  const dx = input.playerX - input.enemyX;
  const dy = input.playerY - input.enemyY;
  const distPx = Math.hypot(dx, dy);
  const normLen = distPx > 0.001 ? distPx : 1;

  if (input.state.phase === 'perched') {
    if (input.playerAlive && distPx <= triggerRange) {
      return {
        nextState: {
          phase: 'warning',
          timerSec: 0,
          lungeDirX: dx / normLen,
          lungeDirY: dy / normLen,
        },
        stayMotionless: true,
        showWarningFlash: true,
        triggerLungeImpulse: false,
        lungeVx: 0,
        lungeVy: 0,
        useNormalChase: false,
      };
    }

    return {
      nextState: input.state,
      stayMotionless: true,
      showWarningFlash: false,
      triggerLungeImpulse: false,
      lungeVx: 0,
      lungeVy: 0,
      useNormalChase: false,
    };
  }

  if (input.state.phase === 'warning') {
    const nextTimer = input.state.timerSec + dt;
    const aimX = dx / normLen;
    const aimY = dy / normLen;
    if (nextTimer >= flashDur) {
      return {
        nextState: {
          phase: 'lunging',
          timerSec: 0.35,
          lungeDirX: aimX,
          lungeDirY: aimY,
        },
        stayMotionless: false,
        showWarningFlash: false,
        triggerLungeImpulse: true,
        lungeVx: aimX * lungeSpeed,
        lungeVy: Math.min(lungeSpeed * 0.9, Math.max(-210, aimY * lungeSpeed - 70)),
        useNormalChase: false,
      };
    }

    return {
      nextState: {
        phase: 'warning',
        timerSec: nextTimer,
        lungeDirX: aimX,
        lungeDirY: aimY,
      },
      stayMotionless: true,
      showWarningFlash: true,
      triggerLungeImpulse: false,
      lungeVx: 0,
      lungeVy: 0,
      useNormalChase: false,
    };
  }

  if (input.state.phase === 'lunging') {
    const remaining = input.state.timerSec - dt;
    if (remaining <= 0) {
      return {
        nextState: {
          phase: 'engaged',
          timerSec: 0,
          lungeDirX: input.state.lungeDirX,
          lungeDirY: input.state.lungeDirY,
        },
        stayMotionless: false,
        showWarningFlash: false,
        triggerLungeImpulse: false,
        lungeVx: 0,
        lungeVy: 0,
        useNormalChase: true,
      };
    }
    return {
      nextState: {
        ...input.state,
        timerSec: remaining,
      },
      stayMotionless: false,
      showWarningFlash: false,
      triggerLungeImpulse: false,
      lungeVx: input.state.lungeDirX * lungeSpeed * 0.88,
      lungeVy: input.state.lungeDirY * lungeSpeed * 0.65,
      useNormalChase: false,
    };
  }

  return {
    nextState: input.state,
    stayMotionless: false,
    showWarningFlash: false,
    triggerLungeImpulse: false,
    lungeVx: 0,
    lungeVy: 0,
    useNormalChase: true,
  };
}

export interface SplitterBurstDeathInput {
  readonly mode: 'explode' | 'split';
  readonly activeEnemyCount: number;
  readonly isSplitling?: boolean;
  readonly maxPoolCapacity?: number;
  readonly splitCount?: number;
  readonly explodeRadiusPx?: number;
  readonly fuseDurationSec?: number;
}

export interface SplitterBurstDeathResult {
  readonly shouldDelayExplosion: boolean;
  readonly fuseDurationSec: number;
  readonly explodeRadiusPx: number;
  readonly spawnSplitlingsCount: number;
}

/**
 * Evaluates death behavior for `splitter_burst` enemies:
 * - `explode`: triggers a 0.55s glowing telegraph fuse, then deals 64px AoE burst damage.
 * - `split`: spawns up to 2 fast splitlings ONLY when `activeEnemyCount < 22` and enemy is not itself a splitling
 *   (strictly respecting EnemyPool capacity <= 24).
 */
export function resolveSplitterBurstDeath(
  input: SplitterBurstDeathInput
): SplitterBurstDeathResult {
  const maxPool = Math.min(SPLITTER_MAX_POOL_CAPACITY, input.maxPoolCapacity ?? SPLITTER_MAX_POOL_CAPACITY);
  const requestedSplits = Math.max(1, Math.min(2, Math.floor(input.splitCount ?? SPLITTER_DEFAULT_SPLIT_COUNT)));

  if (input.isSplitling) {
    return {
      shouldDelayExplosion: false,
      fuseDurationSec: 0,
      explodeRadiusPx: 0,
      spawnSplitlingsCount: 0,
    };
  }

  if (input.mode === 'explode') {
    return {
      shouldDelayExplosion: true,
      fuseDurationSec: Math.max(0.2, input.fuseDurationSec ?? SPLITTER_EXPLODE_FUSE_SEC),
      explodeRadiusPx: Math.max(32, input.explodeRadiusPx ?? SPLITTER_EXPLODE_RADIUS_PX),
      spawnSplitlingsCount: 0,
    };
  }

  // `split` mode: hard pool safety guard (< 22 active => max 24 after +2 splitlings)
  const safeThreshold = Math.min(SPLITTER_SAFE_SPLIT_THRESHOLD, maxPool - requestedSplits);
  if (input.activeEnemyCount >= safeThreshold) {
    return {
      shouldDelayExplosion: false,
      fuseDurationSec: 0,
      explodeRadiusPx: 0,
      spawnSplitlingsCount: 0,
    };
  }

  const remainingCapacity = Math.max(0, maxPool - input.activeEnemyCount);
  const actualCount = Math.min(requestedSplits, remainingCapacity);
  return {
    shouldDelayExplosion: false,
    fuseDurationSec: 0,
    explodeRadiusPx: 0,
    spawnSplitlingsCount: actualCount,
  };
}

export interface BlinkFlankerState {
  readonly phase: 'chase' | 'telegraph' | 'post_strike';
  readonly cooldownSec: number;
  readonly telegraphElapsedSec: number;
  readonly postStrikeSec: number;
  readonly targetX: number;
  readonly targetY: number;
}

export interface BlinkBehindTargetInput {
  readonly playerX: number;
  readonly playerY: number;
  readonly playerFacing: 1 | -1;
  readonly offsetPx?: number;
  readonly minWorldX?: number;
  readonly maxWorldX?: number;
}

export function resolveBlinkBehindTarget(
  input: BlinkBehindTargetInput
): { readonly x: number; readonly y: number; readonly newFacing: 1 | -1 } {
  const rawOffset = input.offsetPx ?? 82;
  const clampedOffset = Math.max(
    BLINK_FLANKER_MIN_OFFSET_PX,
    Math.min(BLINK_FLANKER_MAX_OFFSET_PX, rawOffset)
  );
  // Behind player = opposite of player's facing direction
  const behindDir: 1 | -1 = input.playerFacing === 1 ? -1 : 1;
  let targetX = input.playerX + behindDir * clampedOffset;
  if (input.minWorldX !== undefined) {
    targetX = Math.max(input.minWorldX, targetX);
  }
  if (input.maxWorldX !== undefined) {
    targetX = Math.min(input.maxWorldX, targetX);
  }
  const newFacing: 1 | -1 = input.playerX >= targetX ? 1 : -1;
  return {
    x: targetX,
    y: input.playerY,
    newFacing,
  };
}

export interface BlinkFlankerInput {
  readonly state: BlinkFlankerState;
  readonly enemyX: number;
  readonly enemyY: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerFacing: 1 | -1;
  readonly playerAlive: boolean;
  readonly dtSec: number;
  readonly cooldownSec?: number;
  readonly telegraphSec?: number;
  readonly offsetPx?: number;
  readonly minWorldX?: number;
  readonly maxWorldX?: number;
}

export interface BlinkFlankerStepResult {
  readonly nextState: BlinkFlankerState;
  readonly showTelegraphFlash: boolean;
  readonly executeBlink: boolean;
  readonly blinkToX: number;
  readonly blinkToY: number;
  readonly blinkFacing: 1 | -1;
  readonly wantsFastStrike: boolean;
  readonly freezeMovement: boolean;
}

export function createInitialBlinkFlankerState(): BlinkFlankerState {
  return {
    phase: 'chase',
    cooldownSec: 1.4,
    telegraphElapsedSec: 0,
    postStrikeSec: 0,
    targetX: 0,
    targetY: 0,
  };
}

export function stepBlinkFlanker(input: BlinkFlankerInput): BlinkFlankerStepResult {
  const dt = Math.max(0, input.dtSec);
  const cdSec = Math.max(1.5, input.cooldownSec ?? BLINK_FLANKER_COOLDOWN_SEC);
  const teleSec = Math.max(0.15, input.telegraphSec ?? BLINK_FLANKER_TELEGRAPH_SEC);
  const distPx = Math.hypot(input.playerX - input.enemyX, input.playerY - input.enemyY);

  if (!input.playerAlive) {
    return {
      nextState: {
        phase: 'chase',
        cooldownSec: Math.max(0, input.state.cooldownSec - dt),
        telegraphElapsedSec: 0,
        postStrikeSec: 0,
        targetX: input.enemyX,
        targetY: input.enemyY,
      },
      showTelegraphFlash: false,
      executeBlink: false,
      blinkToX: input.enemyX,
      blinkToY: input.enemyY,
      blinkFacing: input.playerFacing,
      wantsFastStrike: false,
      freezeMovement: false,
    };
  }

  if (input.state.phase === 'telegraph') {
    const nextElapsed = input.state.telegraphElapsedSec + dt;
    if (nextElapsed >= teleSec) {
      const dest = resolveBlinkBehindTarget({
        playerX: input.playerX,
        playerY: input.playerY,
        playerFacing: input.playerFacing,
        offsetPx: input.offsetPx,
        minWorldX: input.minWorldX,
        maxWorldX: input.maxWorldX,
      });
      return {
        nextState: {
          phase: 'post_strike',
          cooldownSec: cdSec,
          telegraphElapsedSec: 0,
          postStrikeSec: 0.25,
          targetX: dest.x,
          targetY: dest.y,
        },
        showTelegraphFlash: false,
        executeBlink: true,
        blinkToX: dest.x,
        blinkToY: dest.y,
        blinkFacing: dest.newFacing,
        wantsFastStrike: true,
        freezeMovement: false,
      };
    }

    return {
      nextState: {
        ...input.state,
        telegraphElapsedSec: nextElapsed,
      },
      showTelegraphFlash: true,
      executeBlink: false,
      blinkToX: input.enemyX,
      blinkToY: input.enemyY,
      blinkFacing: input.playerX >= input.enemyX ? 1 : -1,
      wantsFastStrike: false,
      freezeMovement: true,
    };
  }

  if (input.state.phase === 'post_strike') {
    const nextPost = Math.max(0, input.state.postStrikeSec - dt);
    const nextCd = Math.max(0, input.state.cooldownSec - dt);
    return {
      nextState: {
        phase: nextPost <= 0 ? 'chase' : 'post_strike',
        cooldownSec: nextCd,
        telegraphElapsedSec: 0,
        postStrikeSec: nextPost,
        targetX: input.state.targetX,
        targetY: input.state.targetY,
      },
      showTelegraphFlash: false,
      executeBlink: false,
      blinkToX: input.enemyX,
      blinkToY: input.enemyY,
      blinkFacing: input.playerX >= input.enemyX ? 1 : -1,
      wantsFastStrike: false,
      freezeMovement: false,
    };
  }

  const nextCooldown = Math.max(0, input.state.cooldownSec - dt);
  if (nextCooldown <= 0 && distPx <= BLINK_FLANKER_TRIGGER_RANGE_PX && distPx >= 42) {
    return {
      nextState: {
        phase: 'telegraph',
        cooldownSec: 0,
        telegraphElapsedSec: 0,
        postStrikeSec: 0,
        targetX: input.playerX,
        targetY: input.playerY,
      },
      showTelegraphFlash: true,
      executeBlink: false,
      blinkToX: input.enemyX,
      blinkToY: input.enemyY,
      blinkFacing: input.playerX >= input.enemyX ? 1 : -1,
      wantsFastStrike: false,
      freezeMovement: true,
    };
  }

  return {
    nextState: {
      phase: 'chase',
      cooldownSec: nextCooldown,
      telegraphElapsedSec: 0,
      postStrikeSec: 0,
      targetX: input.playerX,
      targetY: input.playerY,
    },
    showTelegraphFlash: false,
    executeBlink: false,
    blinkToX: input.enemyX,
    blinkToY: input.enemyY,
    blinkFacing: input.playerX >= input.enemyX ? 1 : -1,
    wantsFastStrike: false,
    freezeMovement: false,
  };
}

export const ALL_ENEMY_BEHAVIOR_ARCHETYPES: readonly EnemyBehaviorArchetype[] = Object.freeze([
  'front_shielded',
  'sniper_telegraph',
  'ceiling_ambush',
  'splitter_burst',
  'blink_flanker',
]);

export function getBehaviorArchetypeLabel(archetype: EnemyBehaviorArchetype): string {
  switch (archetype) {
    case 'front_shielded':
      return 'Ön Kalkanlı';
    case 'sniper_telegraph':
      return 'Nişancı (Lazer)';
    case 'ceiling_ambush':
      return 'Tavan Pusucusu';
    case 'splitter_burst':
      return 'Bölünen / Patlayan';
    case 'blink_flanker':
      return 'Işınlanan Suikastçı';
  }
}
