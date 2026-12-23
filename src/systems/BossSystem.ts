import { eventBus, type AppEventMap, type TypedEventBus } from '../core/EventBus';
import { getBossById } from '../data/BossRegistry';
import type {
  BiomeId,
  BossData,
  BossPhaseData,
  BossPhaseNumber,
  WorldLayer,
  WorldProgressionFlags,
} from '../data/types';
import {
  ALL_ELEMENTAL_GUARDIANS_FLAG,
  ANCIENT_ECHOES_UNLOCKED_FLAG,
  FINAL_BOSS_ID,
  canSummonBoss,
  evaluateBossPhase,
  getDefeatedEchoCount,
  hasAllElementalGuardiansDefeated,
  hasAncientEchoesUnlocked,
  type BossSummonCheckResult,
} from './bossLogic';

export interface BossSummonAttemptResult extends BossSummonCheckResult {
  readonly boss?: BossData;
}

export interface BossDefeatRecord {
  readonly bossId: string;
  readonly bossName: string;
  readonly firstKill: boolean;
  readonly newlyAddedFlags: readonly string[];
}

/**
 * Pure, Node-testable Boss lifecycle & progression manager (Phase 5.1).
 * Enforces max 1 active boss, phase transition events, repeatable kills,
 * and persistent defeatedBossIds / worldFlags without touching Phaser or DOM.
 */
export class BossSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private activeBoss: BossData | null = null;
  private activePhaseNumber: BossPhaseNumber = 1;
  private readonly defeatedBossIds = new Set<string>();
  private readonly worldFlags = new Set<string>();

  public constructor(bus: TypedEventBus<AppEventMap> = eventBus) {
    this.bus = bus;
  }

  public isBossActive(): boolean {
    return this.activeBoss !== null;
  }

  public getActiveBoss(): BossData | null {
    return this.activeBoss;
  }

  public getActiveBossId(): string | null {
    return this.activeBoss?.id ?? null;
  }

  public getActivePhaseNumber(): BossPhaseNumber {
    return this.activePhaseNumber;
  }

  public hasDefeatedBoss(bossId: string): boolean {
    return this.defeatedBossIds.has(bossId);
  }

  public getDefeatedBossIds(): readonly string[] {
    return Array.from(this.defeatedBossIds).sort();
  }

  public hasWorldFlag(flag: string): boolean {
    return this.worldFlags.has(flag);
  }

  public getWorldFlags(): readonly string[] {
    return Array.from(this.worldFlags).sort();
  }

  public addWorldFlag(flag: string): boolean {
    if (!flag || this.worldFlags.has(flag)) {
      return false;
    }
    this.worldFlags.add(flag);
    return true;
  }

  public unlockAncientEchoes(): void {
    this.worldFlags.add('final_boss_defeated');
    this.worldFlags.add('main_story_completed');
    this.worldFlags.add('endgame_unlocked');
    this.worldFlags.add(ANCIENT_ECHOES_UNLOCKED_FLAG);
  }

  public hasAncientEchoesUnlocked(): boolean {
    return hasAncientEchoesUnlocked(this.worldFlags, this.defeatedBossIds);
  }

  public getDefeatedEchoCount(): number {
    return getDefeatedEchoCount(this.defeatedBossIds);
  }

  public tryBeginSummon(
    bossId: string,
    params: {
      readonly currentBiome: BiomeId;
      readonly currentLayer?: WorldLayer;
      readonly hasSummonItem: boolean;
      readonly tileX: number;
      readonly tileY: number;
      readonly outerRealmsUnlocked?: boolean;
      readonly bypassBiomeCheck?: boolean;
      readonly bypassPrerequisiteCheck?: boolean;
    }
  ): BossSummonAttemptResult {
    const boss = getBossById(bossId);
    if (!boss) {
      return {
        ok: false,
        message: 'Bilinmeyen boss kimliği.',
      };
    }

    const check = canSummonBoss(boss, {
      isAnyBossActive: this.activeBoss !== null,
      currentBiome: params.currentBiome,
      currentLayer: params.currentLayer,
      defeatedBossIds: this.defeatedBossIds,
      worldFlags: this.worldFlags,
      hasSummonItem: params.hasSummonItem,
      outerRealmsUnlocked: params.outerRealmsUnlocked,
      bypassBiomeCheck: params.bypassBiomeCheck,
      bypassPrerequisiteCheck: params.bypassPrerequisiteCheck,
    });

    if (!check.ok) {
      return check;
    }

    this.activeBoss = boss;
    this.activePhaseNumber = 1;

    this.bus.emit('BOSS_SUMMONED', {
      bossId: boss.id,
      bossName: boss.name,
      tileX: params.tileX,
      tileY: params.tileY,
    });

    return {
      ok: true,
      boss,
    };
  }

  /**
   * Evaluates phase transitions whenever boss HP drops.
   * Only advances forward (1 -> 2 -> 3) within an encounter; emits BOSS_PHASE_CHANGED on transition.
   */
  public notifyBossHpChanged(
    currentHp: number,
    maxHp: number
  ): BossPhaseData | null {
    if (!this.activeBoss) {
      return null;
    }

    const evaluated = evaluateBossPhase(this.activeBoss, currentHp, maxHp);
    if (evaluated.phaseNumber > this.activePhaseNumber) {
      const previousPhase = this.activePhaseNumber;
      this.activePhaseNumber = evaluated.phaseNumber;
      this.bus.emit('BOSS_PHASE_CHANGED', {
        bossId: this.activeBoss.id,
        bossName: this.activeBoss.name,
        previousPhase,
        newPhase: evaluated.phaseNumber,
        phaseName: evaluated.name,
      });
      return evaluated;
    }

    return null;
  }

  /**
   * Completes the active boss encounter on defeat.
   * Records defeatedBossIds + worldFlags on first kill, and emits BOSS_DEFEATED on every kill
   * (supporting repeatable boss farming with firstKill: false).
   */
  public completeBossDefeat(rewards: {
    readonly xpAwarded: number;
    readonly copperAwarded: number;
    readonly ancientTokensAwarded: number;
  }): BossDefeatRecord | null {
    if (!this.activeBoss) {
      return null;
    }

    const boss = this.activeBoss;
    const firstKill = !this.defeatedBossIds.has(boss.id);
    this.defeatedBossIds.add(boss.id);

    const newlyAddedFlags: string[] = [];
    for (const flag of boss.unlockFlags) {
      if (!this.worldFlags.has(flag)) {
        this.worldFlags.add(flag);
        newlyAddedFlags.push(flag);
      }
    }

    const emittedUnlockFlags: string[] = [...boss.unlockFlags];
    if (hasAllElementalGuardiansDefeated(this.defeatedBossIds)) {
      if (!this.worldFlags.has(ALL_ELEMENTAL_GUARDIANS_FLAG)) {
        this.worldFlags.add(ALL_ELEMENTAL_GUARDIANS_FLAG);
        newlyAddedFlags.push(ALL_ELEMENTAL_GUARDIANS_FLAG);
      }
      if (!emittedUnlockFlags.includes(ALL_ELEMENTAL_GUARDIANS_FLAG)) {
        emittedUnlockFlags.push(ALL_ELEMENTAL_GUARDIANS_FLAG);
      }
    }

    this.activeBoss = null;
    this.activePhaseNumber = 1;

    this.bus.emit('BOSS_DEFEATED', {
      bossId: boss.id,
      bossName: boss.name,
      firstKill,
      unlockFlags: emittedUnlockFlags,
      xpAwarded: rewards.xpAwarded,
      copperAwarded: rewards.copperAwarded,
      ancientTokensAwarded: rewards.ancientTokensAwarded,
    });

    if (boss.id === FINAL_BOSS_ID && firstKill) {
      this.bus.emit('STORY_COMPLETED', {
        bossId: boss.id,
        bossName: boss.name,
        unlockFlags: emittedUnlockFlags,
        defeatedBossIds: this.getDefeatedBossIds(),
      });
    }

    return {
      bossId: boss.id,
      bossName: boss.name,
      firstKill,
      newlyAddedFlags,
    };
  }

  public despawnActiveBoss(
    reason: 'player_dead' | 'out_of_range' | 'world_reset'
  ): boolean {
    if (!this.activeBoss) {
      return false;
    }
    const boss = this.activeBoss;
    this.activeBoss = null;
    this.activePhaseNumber = 1;

    this.bus.emit('BOSS_DESPAWNED', {
      bossId: boss.id,
      bossName: boss.name,
      reason,
    });
    return true;
  }

  public clearActiveBossSilent(): void {
    this.activeBoss = null;
    this.activePhaseNumber = 1;
  }

  public resetProgression(): void {
    this.defeatedBossIds.clear();
    this.worldFlags.clear();
  }

  public serializeProgression(): WorldProgressionFlags {
    return {
      defeatedBossIds: this.getDefeatedBossIds(),
      worldFlags: this.getWorldFlags(),
    };
  }

  public restoreProgression(data?: Partial<WorldProgressionFlags> | null): void {
    this.defeatedBossIds.clear();
    this.worldFlags.clear();
    if (!data) {
      return;
    }

    if (Array.isArray(data.defeatedBossIds)) {
      for (const id of data.defeatedBossIds) {
        if (typeof id === 'string' && id.trim().length > 0) {
          this.defeatedBossIds.add(id);
        }
      }
    }

    if (Array.isArray(data.worldFlags)) {
      for (const flag of data.worldFlags) {
        if (typeof flag === 'string' && flag.trim().length > 0) {
          this.worldFlags.add(flag);
        }
      }
    }
  }
}
