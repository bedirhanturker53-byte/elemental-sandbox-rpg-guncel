import type {
  ActiveMealBuff,
  CharacterBaseStats,
  CharacterProgressionSaveData,
  CharacterStatKey,
  DerivedCharacterStats,
  EquipmentState,
} from '../data/types';
import {
  allocateStatPoint,
  applyXpGain,
  computeDerivedCharacterStats,
  DEFAULT_BASE_STATS,
  normalizeCharacterProgression,
  PASSIVE_MANA_REGEN_PER_SEC,
  xpForNextLevel,
} from './characterStatsLogic';

export interface LevelUpSummary {
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly levelsGained: number;
  readonly unspentStatPoints: number;
}

export class CharacterStatsSystem {
  private level = 1;
  private xp = 0;
  private unspentStatPoints = 0;
  private baseStats: CharacterBaseStats = { ...DEFAULT_BASE_STATS };
  private derived: DerivedCharacterStats;
  private hp: number;
  private mana: number;
  private manaAccumulator = 0;
  private hpRegenAccumulator = 0;
  private activeMealBuff: ActiveMealBuff | null = null;

  constructor(initialEquipment: EquipmentState) {
    this.derived = computeDerivedCharacterStats(this.baseStats, initialEquipment, this.activeMealBuff);
    this.hp = this.derived.maxHealth;
    this.mana = this.derived.maxMana;
  }

  public getLevel(): number {
    return this.level;
  }

  public getXp(): number {
    return this.xp;
  }

  public getXpToNextLevel(): number {
    return xpForNextLevel(this.level);
  }

  public getUnspentStatPoints(): number {
    return this.unspentStatPoints;
  }

  public getBaseStats(): CharacterBaseStats {
    return { ...this.baseStats };
  }

  public getDerivedStats(): DerivedCharacterStats {
    return this.derived;
  }

  public getHp(): number {
    return this.hp;
  }

  public getMana(): number {
    return this.mana;
  }

  public recalculate(equipment: EquipmentState): DerivedCharacterStats {
    this.derived = computeDerivedCharacterStats(this.baseStats, equipment, this.activeMealBuff);
    this.hp = Math.max(1, Math.min(this.derived.maxHealth, Math.round(this.hp)));
    this.mana = Math.max(0, Math.min(this.derived.maxMana, Math.round(this.mana)));
    return this.derived;
  }

  public setActiveMealBuff(
    buff: ActiveMealBuff | null,
    equipment: EquipmentState
  ): DerivedCharacterStats {
    this.activeMealBuff = buff;
    if (!buff || !buff.hpRegenPerSec) {
      this.hpRegenAccumulator = 0;
    }
    return this.recalculate(equipment);
  }

  public grantXp(amount: number): LevelUpSummary | null {
    const previousLevel = this.level;
    const result = applyXpGain(this.level, this.xp, this.unspentStatPoints, amount);
    this.level = result.nextLevel;
    this.xp = result.nextXp;
    this.unspentStatPoints = result.nextUnspentStatPoints;

    if (result.levelsGained > 0) {
      this.hp = this.derived.maxHealth;
      this.mana = this.derived.maxMana;
      return {
        previousLevel,
        newLevel: this.level,
        levelsGained: result.levelsGained,
        unspentStatPoints: this.unspentStatPoints,
      };
    }

    return null;
  }

  public allocatePoint(stat: CharacterStatKey, equipment: EquipmentState): boolean {
    const result = allocateStatPoint(this.baseStats, this.unspentStatPoints, stat);
    if (!result.allocated) {
      return false;
    }

    const prevMaxHp = this.derived.maxHealth;
    const prevMaxMana = this.derived.maxMana;

    this.baseStats = result.nextBaseStats;
    this.unspentStatPoints = result.nextUnspentStatPoints;
    this.derived = computeDerivedCharacterStats(this.baseStats, equipment, this.activeMealBuff);

    const hpDelta = Math.max(0, this.derived.maxHealth - prevMaxHp);
    const manaDelta = Math.max(0, this.derived.maxMana - prevMaxMana);
    this.hp = Math.min(this.derived.maxHealth, this.hp + hpDelta);
    this.mana = Math.min(this.derived.maxMana, this.mana + manaDelta);
    return true;
  }

  public canSpendMana(cost: number): boolean {
    return this.mana >= Math.max(0, cost);
  }

  public spendMana(cost: number): boolean {
    const safeCost = Math.max(0, Math.round(cost));
    if (this.mana < safeCost) {
      return false;
    }
    this.mana = Math.max(0, this.mana - safeCost);
    return true;
  }

  public applyDamage(amount: number): number {
    const dmg = Math.max(0, Math.round(amount));
    if (dmg <= 0) {
      return 0;
    }
    const nextHp = Math.max(0, this.hp - dmg);
    const applied = this.hp - nextHp;
    this.hp = nextHp;
    return applied;
  }

  public heal(amount: number): number {
    const healAmount = Math.max(0, Math.round(amount));
    if (healAmount <= 0) {
      return 0;
    }
    const nextHp = Math.min(this.derived.maxHealth, this.hp + healAmount);
    const applied = nextHp - this.hp;
    this.hp = nextHp;
    return applied;
  }

  public restoreMana(amount: number): number {
    const restoreAmount = Math.max(0, Math.round(amount));
    if (restoreAmount <= 0) {
      return 0;
    }
    const nextMana = Math.min(this.derived.maxMana, this.mana + restoreAmount);
    const applied = nextMana - this.mana;
    this.mana = nextMana;
    return applied;
  }

  public restoreFull(): void {
    this.hp = this.derived.maxHealth;
    this.mana = this.derived.maxMana;
    this.manaAccumulator = 0;
    this.hpRegenAccumulator = 0;
  }

  /**
   * Regenerates HP from an active cooked meal buff; returns true when integer HP changed.
   */
  public tickMealHpRegen(dtSec: number, ratePerSec: number): boolean {
    if (this.hp <= 0 || this.hp >= this.derived.maxHealth || dtSec <= 0 || ratePerSec <= 0) {
      this.hpRegenAccumulator = 0;
      return false;
    }

    this.hpRegenAccumulator += ratePerSec * dtSec;
    if (this.hpRegenAccumulator < 1) {
      return false;
    }

    const gain = Math.floor(this.hpRegenAccumulator);
    this.hpRegenAccumulator -= gain;
    const nextHp = Math.min(this.derived.maxHealth, this.hp + gain);
    if (nextHp === this.hp) {
      return false;
    }
    this.hp = nextHp;
    return true;
  }

  /**
   * Regenerates passive mana inside Phaser Scene.update; returns true when integer mana changed.
   */
  public tickPassiveRegen(
    dtSec: number,
    ratePerSec: number = PASSIVE_MANA_REGEN_PER_SEC
  ): boolean {
    if (this.mana >= this.derived.maxMana || dtSec <= 0 || ratePerSec <= 0) {
      this.manaAccumulator = 0;
      return false;
    }

    this.manaAccumulator += ratePerSec * dtSec;
    if (this.manaAccumulator < 1) {
      return false;
    }

    const gain = Math.floor(this.manaAccumulator);
    this.manaAccumulator -= gain;
    const nextMana = Math.min(this.derived.maxMana, this.mana + gain);
    if (nextMana === this.mana) {
      return false;
    }
    this.mana = nextMana;
    return true;
  }

  public serializeState(): CharacterProgressionSaveData {
    return {
      level: this.level,
      xp: this.xp,
      unspentStatPoints: this.unspentStatPoints,
      baseStats: { ...this.baseStats },
      hp: this.hp,
      mana: this.mana,
    };
  }

  public restoreState(
    raw: Partial<CharacterProgressionSaveData> | undefined,
    equipment: EquipmentState
  ): void {
    const normalized = normalizeCharacterProgression(raw, equipment);
    this.level = normalized.level;
    this.xp = normalized.xp;
    this.unspentStatPoints = normalized.unspentStatPoints;
    this.baseStats = { ...normalized.baseStats };
    this.derived = computeDerivedCharacterStats(this.baseStats, equipment, this.activeMealBuff);
    this.hp = Math.max(1, Math.min(this.derived.maxHealth, normalized.hp));
    this.mana = Math.max(0, Math.min(this.derived.maxMana, normalized.mana));
    this.manaAccumulator = 0;
    this.hpRegenAccumulator = 0;
  }

  public reset(equipment: EquipmentState): void {
    this.activeMealBuff = null;
    this.restoreState(undefined, equipment);
  }
}
