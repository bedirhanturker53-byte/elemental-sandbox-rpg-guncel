import type {
  ActiveStatusEffectView,
  StatusEffectId,
  StatusEffectInstance,
} from '../data/types';
import {
  applyStatusEffectToList,
  computeStatusMoveSpeedMultiplier,
  hasStatusEffect,
  STATUS_EFFECT_META,
  stepStatusEffectsList,
  toStatusEffectViews,
  type ApplyStatusInput,
  type StatusDotTickEvent,
} from './statusEffectLogic';

/**
 * Reusable StatusEffectManager for Player, Training Dummy, and future Phase 4.3 enemies.
 */
export class StatusEffectManager {
  private effects: StatusEffectInstance[] = [];

  public apply(input: ApplyStatusInput): void {
    this.effects = applyStatusEffectToList(this.effects, input);
  }

  public remove(id: StatusEffectId): boolean {
    const before = this.effects.length;
    this.effects = this.effects.filter((item) => item.id !== id);
    return this.effects.length !== before;
  }

  public clear(): void {
    this.effects = [];
  }

  public update(dtMs: number): {
    readonly ticks: StatusDotTickEvent[];
    readonly expired: StatusEffectId[];
  } {
    const stepped = stepStatusEffectsList(this.effects, dtMs);
    this.effects = stepped.next;
    return {
      ticks: stepped.ticks,
      expired: stepped.expired,
    };
  }

  public has(id: StatusEffectId): boolean {
    return hasStatusEffect(this.effects, id);
  }

  public isStunned(): boolean {
    return this.has('stunned');
  }

  public isFrozen(): boolean {
    return this.has('frozen');
  }

  public isImmobilized(): boolean {
    return this.has('stunned') || this.has('frozen');
  }

  public isShielded(): boolean {
    return this.has('shielded');
  }

  public getMoveSpeedMultiplier(): number {
    return computeStatusMoveSpeedMultiplier(this.effects);
  }

  public getActive(): readonly StatusEffectInstance[] {
    return this.effects;
  }

  public getViews(): ActiveStatusEffectView[] {
    return toStatusEffectViews(this.effects);
  }

  public getCount(): number {
    return this.effects.length;
  }

  /**
   * Compact overhead tag string for in-world targets (e.g. "[Yanma 3.2s] [Islak 2.1s]").
   */
  public formatWorldTags(): string {
    if (this.effects.length === 0) {
      return '';
    }
    return this.effects
      .filter((item) => item.remainingMs > 0)
      .map((item) => {
        const meta = STATUS_EFFECT_META[item.id];
        const sec = (item.remainingMs / 1000).toFixed(1);
        return `[${meta.shortLabel} ${sec}s]`;
      })
      .join(' ');
  }

  /**
   * Coarse 0.25s bucketed signature for throttled HUD change detection without per-frame churn.
   */
  public getSnapshotSignature(): string {
    if (this.effects.length === 0) {
      return '';
    }
    return this.effects
      .map((item) => `${item.id}:${Math.ceil(item.remainingMs / 250)}`)
      .join('|');
  }
}
