import type { ProfessionId, ProfessionMasteryState } from '../data/types';
import {
  addMasteryXp,
  ALL_PROFESSION_IDS,
  createDefaultMasteries,
} from './lifeSystemsLogic';

export interface ProfessionXpGainOutcome {
  readonly id: ProfessionId;
  readonly state: ProfessionMasteryState;
  readonly levelsGained: number;
  readonly previousLevel: number;
}

export class ProfessionMasterySystem {
  private masteries: Record<ProfessionId, ProfessionMasteryState> = createDefaultMasteries();

  public reset(): void {
    this.masteries = createDefaultMasteries();
  }

  public loadFromSave(
    saved: Readonly<Record<ProfessionId, ProfessionMasteryState>>
  ): void {
    const next = createDefaultMasteries();
    for (const id of ALL_PROFESSION_IDS) {
      const entry = saved[id];
      if (entry) {
        next[id] = { ...entry };
      }
    }
    this.masteries = next;
  }

  public getAll(): Readonly<Record<ProfessionId, ProfessionMasteryState>> {
    return {
      farming: { ...this.masteries.farming },
      cooking: { ...this.masteries.cooking },
      fishing: { ...this.masteries.fishing },
      husbandry: { ...this.masteries.husbandry },
      blacksmithing: { ...this.masteries.blacksmithing },
    };
  }

  public getMastery(id: ProfessionId): ProfessionMasteryState {
    return this.masteries[id];
  }

  public getLevel(id: ProfessionId): number {
    return this.masteries[id].level;
  }

  public grantXp(id: ProfessionId, amount: number): ProfessionXpGainOutcome {
    const current = this.masteries[id];
    const previousLevel = current.level;
    const { nextState, levelsGained } = addMasteryXp(current, amount);
    this.masteries[id] = nextState;
    return {
      id,
      state: nextState,
      levelsGained,
      previousLevel,
    };
  }
}
