import type { BaseElementId, DamageType } from '../data/types';

export const DUNGEON_SPIKE_DAMAGE = 22;
export const DUNGEON_SPIKE_COOLDOWN_MS = 600;
export const DUNGEON_SPIKE_KNOCKBACK_VY = -230;

export interface DualSwitchEvaluation {
  readonly solved: boolean;
  readonly activeCount: number;
  readonly totalCount: number;
}

export interface ElementRuneHitResult {
  readonly activated: boolean;
  readonly mismatch: boolean;
  readonly requiredElement: BaseElementId;
  readonly noticeMessage: string;
}

export type AmbushEncounterPhase = 'idle' | 'wave_1' | 'wave_2' | 'cleared';

export interface AmbushEncounterState {
  readonly phase: AmbushEncounterPhase;
  readonly gateLocked: boolean;
  readonly chestUnlocked: boolean;
  readonly wave: 0 | 1 | 2;
  readonly remainingEnemies: number;
}

export interface AmbushEntryResult {
  readonly next: AmbushEncounterState;
  readonly shouldSpawnWave: 0 | 1;
  readonly gateAction: 'none' | 'close';
}

export interface AmbushStepResult {
  readonly next: AmbushEncounterState;
  readonly shouldSpawnWave: 0 | 2;
  readonly gateAction: 'none' | 'open';
  readonly justCleared: boolean;
}

export interface AmbushResetResult {
  readonly next: AmbushEncounterState;
  readonly gateAction: 'none' | 'open';
  readonly shouldDespawnAmbushEnemies: boolean;
}

export interface SpikeContactEvaluation {
  readonly triggered: boolean;
  readonly damage: number;
  readonly knockbackVy: number;
  readonly nextLastHitAtMs: number;
}

const ELEMENT_TR_LABELS: Readonly<Record<BaseElementId, string>> = Object.freeze({
  fire: 'Ateş',
  water: 'Su',
  earth: 'Toprak',
  air: 'Hava',
});

export function getElementTurkishName(element: BaseElementId): string {
  return ELEMENT_TR_LABELS[element] ?? 'Element';
}

/**
 * Evaluates a multi-switch dungeon vault lock (typically 2 hidden levers across Floors 1 & 2).
 * Only unlocks when every switch in the puzzle is active.
 */
export function evaluateDualSwitchPuzzle(
  switchStates: readonly boolean[]
): DualSwitchEvaluation {
  const totalCount = switchStates.length;
  if (totalCount === 0) {
    return { solved: false, activeCount: 0, totalCount: 0 };
  }
  let activeCount = 0;
  for (let i = 0; i < totalCount; i += 1) {
    if (switchStates[i]) {
      activeCount += 1;
    }
  }
  return {
    solved: activeCount === totalCount,
    activeCount,
    totalCount,
  };
}

/**
 * Evaluates an elemental weapon/spell/projectile strike against an Element Rune Seal.
 * Activates ONLY when incoming damage type matches the seal's required element.
 * In v3 mysterious dungeons (`mysteriousMode = true`), mismatch hints never spoil the element name in text.
 */
export function evaluateElementRuneHit(
  sealElement: BaseElementId,
  incomingDamageType: DamageType,
  mysteriousMode: boolean = false
): ElementRuneHitResult {
  const elementName = getElementTurkishName(sealElement);
  if (incomingDamageType === sealElement) {
    return {
      activated: true,
      mismatch: false,
      requiredElement: sealElement,
      noticeMessage: mysteriousMode
        ? '✨ Kadim rün mührü rezonansa girdi! Zindan geçidi açıldı!'
        : `✨ ${elementName} Mührü aktifleşti! Zindan geçidi açıldı!`,
    };
  }
  return {
    activated: false,
    mismatch: true,
    requiredElement: sealElement,
    noticeMessage: mysteriousMode
      ? '✨ Mühür enerjiyi geri püskürttü... Rün rengiyle uyumlu bir element büyüsü veya silahı dene!'
      : `✨ Bu mühür ${elementName} enerjisi gerektiriyor!`,
  };
}

export interface TempleDoorUnlockEvaluation {
  readonly unlocked: boolean;
  readonly alreadyOpen: boolean;
  readonly consumeKey: boolean;
  readonly noticeMessage: string;
}

export function evaluateTempleDoorUnlock(input: {
  readonly alreadyUnlocked: boolean;
  readonly hasTempleKey: boolean;
  readonly dungeonName?: string;
}): TempleDoorUnlockEvaluation {
  if (input.alreadyUnlocked) {
    return {
      unlocked: false,
      alreadyOpen: true,
      consumeKey: false,
      noticeMessage: '🗝 Tapınak kapısı zaten açık.',
    };
  }
  if (input.hasTempleKey) {
    const label = input.dungeonName ? `${input.dungeonName} kapısı` : 'Tapınak kapısı';
    return {
      unlocked: true,
      alreadyOpen: false,
      consumeKey: false,
      noticeMessage: `🗝 Kadim Tapınak Anahtarı mührü kırdı! ${label} kalıcı olarak açıldı!`,
    };
  }
  return {
    unlocked: false,
    alreadyOpen: false,
    consumeKey: false,
    noticeMessage:
      '🗝 Bu tapınak mühürlü! Kadim Kök Muhafızı\'nı yenerek Kadim Tapınak Anahtarı elde et.',
  };
}

export interface BossChestUnlockEvaluation {
  readonly opened: boolean;
  readonly alreadyOpened: boolean;
  readonly consumeKey: boolean;
  readonly noticeMessage: string;
}

export function evaluateBossChestUnlock(input: {
  readonly alreadyOpened: boolean;
  readonly hasBossVaultKey: boolean;
}): BossChestUnlockEvaluation {
  if (input.alreadyOpened) {
    return {
      opened: false,
      alreadyOpened: true,
      consumeKey: false,
      noticeMessage: '🗝 Bu kadim Boss Hazinesi zaten yağmalanmış.',
    };
  }
  if (input.hasBossVaultKey) {
    return {
      opened: true,
      alreadyOpened: false,
      consumeKey: true,
      noticeMessage: '🗝 Boss Hazine Anahtarı kilidi açtı! Kadim sandıktan destansı ganimetler çıktı!',
    };
  }
  return {
    opened: false,
    alreadyOpened: false,
    consumeKey: false,
    noticeMessage:
      '🗝 Bu sandık Boss Hazine Anahtarı ile mühürlü! Bir Element Muhafızı veya büyük Boss yenerek anahtar bul.',
  };
}

export function createInitialAmbushState(alreadyCleared: boolean = false): AmbushEncounterState {
  if (alreadyCleared) {
    return {
      phase: 'cleared',
      gateLocked: false,
      chestUnlocked: true,
      wave: 0,
      remainingEnemies: 0,
    };
  }
  return {
    phase: 'idle',
    gateLocked: false,
    chestUnlocked: false,
    wave: 0,
    remainingEnemies: 0,
  };
}

/**
 * Starts the 2-wave ambush when the player steps inside an uncleared Ambush Chamber.
 * Locks the entrance vault gate behind the player and requests Wave 1 spawn.
 */
export function triggerAmbushEntry(
  state: AmbushEncounterState,
  wave1EnemyCount: number
): AmbushEntryResult {
  if (state.phase !== 'idle') {
    return {
      next: state,
      shouldSpawnWave: 0,
      gateAction: 'none',
    };
  }
  const safeCount = Math.max(1, Math.floor(wave1EnemyCount));
  return {
    next: {
      phase: 'wave_1',
      gateLocked: true,
      chestUnlocked: false,
      wave: 1,
      remainingEnemies: safeCount,
    },
    shouldSpawnWave: 1,
    gateAction: 'close',
  };
}

/**
 * Advances an active ambush encounter given how many tracked ambush enemies remain alive.
 * idle -> wave_1 -> wave_2 -> cleared (unlocks gate + treasure chest).
 */
export function stepAmbushEncounter(
  state: AmbushEncounterState,
  remainingWaveEnemies: number,
  wave2EnemyCount: number
): AmbushStepResult {
  const safeRemaining = Math.max(0, Math.floor(remainingWaveEnemies));

  if (state.phase === 'idle' || state.phase === 'cleared') {
    return {
      next: state,
      shouldSpawnWave: 0,
      gateAction: 'none',
      justCleared: false,
    };
  }

  if (state.phase === 'wave_1') {
    if (safeRemaining > 0) {
      return {
        next: {
          ...state,
          remainingEnemies: safeRemaining,
        },
        shouldSpawnWave: 0,
        gateAction: 'none',
        justCleared: false,
      };
    }
    const nextWaveCount = Math.max(1, Math.floor(wave2EnemyCount));
    return {
      next: {
        phase: 'wave_2',
        gateLocked: true,
        chestUnlocked: false,
        wave: 2,
        remainingEnemies: nextWaveCount,
      },
      shouldSpawnWave: 2,
      gateAction: 'none',
      justCleared: false,
    };
  }

  // phase === 'wave_2'
  if (safeRemaining > 0) {
    return {
      next: {
        ...state,
        remainingEnemies: safeRemaining,
      },
      shouldSpawnWave: 0,
      gateAction: 'none',
      justCleared: false,
    };
  }

  return {
    next: {
      phase: 'cleared',
      gateLocked: false,
      chestUnlocked: true,
      wave: 0,
      remainingEnemies: 0,
    },
    shouldSpawnWave: 0,
    gateAction: 'open',
    justCleared: true,
  };
}

/**
 * Resets an active ambush encounter cleanly if the player dies mid-fight.
 * Re-opens the entrance vault gate and clears remaining wave enemies to guarantee zero soft-lock.
 */
export function resetAmbushOnPlayerDeath(state: AmbushEncounterState): AmbushResetResult {
  if (state.phase === 'wave_1' || state.phase === 'wave_2') {
    return {
      next: createInitialAmbushState(false),
      gateAction: 'open',
      shouldDespawnAmbushEnemies: true,
    };
  }
  return {
    next: state,
    gateAction: 'none',
    shouldDespawnAmbushEnemies: false,
  };
}

/**
 * Evaluates Dungeon Spikes contact damage with 600ms invulnerability cooldown and upward knockback.
 */
export function computeSpikeHazardContact(
  lastHitAtMs: number,
  nowMs: number,
  baseDamage: number = DUNGEON_SPIKE_DAMAGE,
  cooldownMs: number = DUNGEON_SPIKE_COOLDOWN_MS
): SpikeContactEvaluation {
  if (nowMs - lastHitAtMs < cooldownMs) {
    return {
      triggered: false,
      damage: 0,
      knockbackVy: 0,
      nextLastHitAtMs: lastHitAtMs,
    };
  }
  return {
    triggered: true,
    damage: Math.max(1, Math.floor(baseDamage)),
    knockbackVy: DUNGEON_SPIKE_KNOCKBACK_VY,
    nextLastHitAtMs: nowMs,
  };
}
