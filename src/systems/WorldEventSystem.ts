import type { AppEventMap, TypedEventBus } from '../core/EventBus';
import { buildTravelingMerchantOffers } from '../data/NPCRegistry';
import {
  getWorldEventById,
  STORM_ELEMENT_LABELS,
} from '../data/WorldEventRegistry';
import type {
  ActiveWorldEventState,
  BaseElementId,
  MeteorSite,
  TravelingMerchantState,
  WorldEventId,
  WorldEventSaveData,
  WorldEventSnapshot,
  WorldEventState,
} from '../data/types';
import {
  cancelActiveWorldEvent,
  canStartWorldEvent,
  completeBloodMoonAtDawn,
  createDefaultWorldEventState,
  DEFAULT_INVASION_TARGET_KILLS,
  getWorldEventSpawnModifiers,
  MAX_METEOR_SITES,
  normalizeWorldEventState,
  recordInvasionKill,
  startBloodMoon,
  startElementalInvasion,
  type InvasionKillResult,
  type WorldEventEligibilityContext,
  type WorldEventSpawnModifiers,
} from './worldEventLogic';

const STORM_ELEMENTS: readonly BaseElementId[] = Object.freeze(['fire', 'water', 'earth', 'air']);

export interface WorldEventTickResult {
  readonly shouldDropMeteor: boolean;
  readonly changed: boolean;
  readonly merchantArrived: boolean;
  readonly merchantDeparted: boolean;
}

export interface StartWorldEventOptions {
  readonly bypassPreconditions?: boolean;
  readonly stormElement?: BaseElementId;
  readonly merchantTile?: { readonly tileX: number; readonly tileY: number } | null;
  readonly skipWarning?: boolean;
}

export interface StartWorldEventResult {
  readonly ok: boolean;
  readonly reason?: string;
}

function createEmptyTravelingMerchant(): TravelingMerchantState {
  return {
    active: false,
    visitIndex: 0,
    tileX: null,
    tileY: null,
    offers: [],
    remainingByItemId: {},
  };
}

/**
 * Manages the 4 Phase 6.4 World Events:
 * - Major (max 1 active/warning, boss-safe): meteor_shower, blood_night, elemental_storm
 * - Minor (can overlap major): traveling_merchant
 */
export class WorldEventSystem {
  private readonly eventBus: TypedEventBus<AppEventMap>;
  private activeMajor: ActiveWorldEventState | null = null;
  private activeMinor: ActiveWorldEventState | null = null;
  private cooldownRemainingSec: Partial<Record<WorldEventId, number>> = {};
  private travelingMerchant: TravelingMerchantState = createEmptyTravelingMerchant();
  private visitCounter = 0;
  private totalMeteorImpacts = 0;
  private pendingMerchantTile: { readonly tileX: number; readonly tileY: number } | null = null;
  private v350State: WorldEventState = createDefaultWorldEventState();

  public constructor(eventBus: TypedEventBus<AppEventMap>) {
    this.eventBus = eventBus;
  }

  public getWorldEventState(): WorldEventState {
    return {
      ...this.v350State,
      meteorSites: this.v350State.meteorSites.map((s) => ({ ...s })),
    };
  }

  public startV350BloodMoon(day: number): WorldEventState {
    this.v350State = startBloodMoon(this.v350State, day);
    this.emitChanged();
    return this.getWorldEventState();
  }

  public completeV350BloodMoonAtDawn(): WorldEventState {
    if (this.v350State.activeEvent !== 'blood_moon') {
      return this.getWorldEventState();
    }
    this.v350State = completeBloodMoonAtDawn(this.v350State);
    this.emitChanged();
    return this.getWorldEventState();
  }

  public markBloodMoonCheckedDay(day: number): void {
    if (this.v350State.lastBloodMoonDay === day) {
      return;
    }
    this.v350State = {
      ...this.v350State,
      lastBloodMoonDay: Math.max(1, Math.floor(day)),
    };
  }

  public startV350ElementalInvasion(
    targetKills: number = DEFAULT_INVASION_TARGET_KILLS
  ): WorldEventState {
    this.v350State = startElementalInvasion(this.v350State, targetKills);
    this.emitChanged();
    return this.getWorldEventState();
  }

  public recordV350InvasionKill(killsDelta: number = 1): InvasionKillResult {
    const result = recordInvasionKill(this.v350State, killsDelta);
    if (result.nextState !== this.v350State) {
      this.v350State = result.nextState;
      this.emitChanged();
    }
    return result;
  }

  public cancelV350ActiveEvent(): boolean {
    if (this.v350State.activeEvent === 'none') {
      return false;
    }
    this.v350State = cancelActiveWorldEvent(this.v350State);
    this.emitChanged();
    return true;
  }

  public registerV350MeteorSite(site: MeteorSite): boolean {
    if (this.v350State.meteorSites.length >= MAX_METEOR_SITES) {
      return false;
    }
    this.v350State = {
      ...this.v350State,
      meteorSites: [...this.v350State.meteorSites, { ...site }],
    };
    this.totalMeteorImpacts += 1;
    this.emitChanged();
    return true;
  }

  public getActiveDisplayName(state: ActiveWorldEventState | null): string | null {
    if (!state || (state.phase !== 'warning' && state.phase !== 'active')) {
      return null;
    }
    if (state.eventId === 'elemental_storm' && state.stormElement) {
      return STORM_ELEMENT_LABELS[state.stormElement];
    }
    return getWorldEventById(state.eventId)?.name ?? state.eventId;
  }

  public getSpawnModifiers(): WorldEventSpawnModifiers {
    return getWorldEventSpawnModifiers({ activeMajor: this.activeMajor });
  }

  public tryStartEvent(
    eventId: WorldEventId,
    context: WorldEventEligibilityContext,
    options?: StartWorldEventOptions,
    randomFn: () => number = Math.random
  ): StartWorldEventResult {
    const def = getWorldEventById(eventId);
    if (!def) {
      return { ok: false, reason: 'Bilinmeyen dünya olayı.' };
    }

    const check = canStartWorldEvent(
      def,
      {
        activeMajor: this.activeMajor,
        activeMinor: this.activeMinor,
        cooldownRemainingSec: this.cooldownRemainingSec,
      },
      context,
      { bypassPreconditions: options?.bypassPreconditions }
    );
    if (!check.allowed) {
      return { ok: false, reason: check.reason };
    }

    const stormElement: BaseElementId | undefined =
      eventId === 'elemental_storm'
        ? options?.stormElement ??
          STORM_ELEMENTS[Math.floor(Math.max(0, Math.min(0.999, randomFn())) * STORM_ELEMENTS.length)]
        : undefined;

    const initialPhase = options?.skipWarning ? 'active' : 'warning';
    const initialDuration = options?.skipWarning ? def.activeDurationSec : def.warningDurationSec;
    const meteorsTotal =
      eventId === 'meteor_shower' ? (randomFn() < 0.5 ? 2 : 3) : undefined;

    const nextState: ActiveWorldEventState = {
      eventId,
      category: def.category,
      phase: initialPhase,
      remainingSec: initialDuration,
      totalPhaseSec: initialDuration,
      stormElement,
      meteorsRemaining: meteorsTotal,
      nextMeteorInSec: eventId === 'meteor_shower' ? 2.5 : undefined,
      impactsLanded: eventId === 'meteor_shower' ? 0 : undefined,
      suppressedByBoss: false,
    };

    if (def.category === 'major') {
      this.activeMajor = nextState;
    } else {
      this.activeMinor = nextState;
      this.pendingMerchantTile = options?.merchantTile ?? null;
      if (eventId === 'traveling_merchant' && initialPhase === 'active') {
        this.activateTravelingMerchant();
      }
    }

    this.eventBus.emit('EVENT_STARTED', {
      eventId,
      name: this.getActiveDisplayName(nextState) ?? def.name,
      category: def.category,
      phase: initialPhase,
      stormElement,
    });
    this.emitChanged();
    return { ok: true };
  }

  public setPendingMerchantTile(tile: { readonly tileX: number; readonly tileY: number } | null): void {
    this.pendingMerchantTile = tile;
    if (this.travelingMerchant.active && tile && this.travelingMerchant.tileX === null) {
      this.travelingMerchant = {
        ...this.travelingMerchant,
        tileX: tile.tileX,
        tileY: tile.tileY,
      };
      this.emitChanged();
    }
  }

  public endAllActiveEvents(reason: 'completed' | 'cancelled' = 'cancelled'): boolean {
    let changed = false;

    if (this.activeMajor) {
      const ended = this.activeMajor;
      const endedName = this.getActiveDisplayName(ended) ?? ended.eventId;
      this.activeMajor = null;
      this.eventBus.emit('EVENT_ENDED', {
        eventId: ended.eventId,
        name: endedName,
        category: ended.category,
        reason,
      });
      changed = true;
    }

    if (this.activeMinor) {
      const ended = this.activeMinor;
      const endedName = this.getActiveDisplayName(ended) ?? ended.eventId;
      this.activeMinor = null;
      if (ended.eventId === 'traveling_merchant') {
        this.deactivateTravelingMerchant();
      }
      this.eventBus.emit('EVENT_ENDED', {
        eventId: ended.eventId,
        name: endedName,
        category: ended.category,
        reason,
      });
      changed = true;
    }

    if (changed) {
      this.emitChanged();
    }
    return changed;
  }

  public tick(
    dtSec: number,
    context: WorldEventEligibilityContext
  ): WorldEventTickResult {
    const safeDt = Math.max(0, Math.min(2, dtSec));
    let changed = false;
    let shouldDropMeteor = false;
    let merchantArrived = false;
    let merchantDeparted = false;

    // Tick cooldowns
    const cooldownKeys = Object.keys(this.cooldownRemainingSec) as WorldEventId[];
    for (const id of cooldownKeys) {
      const val = this.cooldownRemainingSec[id];
      if (typeof val === 'number' && val > 0) {
        const next = Math.max(0, val - safeDt);
        if (next === 0) {
          delete this.cooldownRemainingSec[id];
        } else {
          this.cooldownRemainingSec[id] = next;
        }
      }
    }

    // Tick major event
    if (this.activeMajor) {
      const current = this.activeMajor;
      const def = getWorldEventById(current.eventId);
      const suppressed = context.isBossActive;

      if (current.suppressedByBoss !== suppressed) {
        this.activeMajor = { ...current, suppressedByBoss: suppressed };
        changed = true;
      }

      const activeRef = this.activeMajor;
      const nextRemaining = activeRef.remainingSec - safeDt;

      if (activeRef.phase === 'warning') {
        if (nextRemaining <= 0 && def) {
          this.activeMajor = {
            ...activeRef,
            phase: 'active',
            remainingSec: def.activeDurationSec,
            totalPhaseSec: def.activeDurationSec,
            nextMeteorInSec: activeRef.eventId === 'meteor_shower' ? 2 : undefined,
          };
          this.eventBus.emit('EVENT_STARTED', {
            eventId: activeRef.eventId,
            name: this.getActiveDisplayName(this.activeMajor) ?? def.name,
            category: 'major',
            phase: 'active',
            stormElement: activeRef.stormElement,
          });
          changed = true;
        } else {
          this.activeMajor = { ...activeRef, remainingSec: nextRemaining };
        }
      } else if (activeRef.phase === 'active') {
        // Handle meteor impact cadence (paused while boss active)
        if (
          activeRef.eventId === 'meteor_shower' &&
          !suppressed &&
          (activeRef.meteorsRemaining ?? 0) > 0
        ) {
          const nextMeteor = (activeRef.nextMeteorInSec ?? 5) - safeDt;
          if (nextMeteor <= 0) {
            shouldDropMeteor = true;
            const remainingMeteors = Math.max(0, (activeRef.meteorsRemaining ?? 1) - 1);
            this.activeMajor = {
              ...activeRef,
              remainingSec: Math.max(0, nextRemaining),
              meteorsRemaining: remainingMeteors,
              nextMeteorInSec: remainingMeteors > 0 ? 11 : undefined,
            };
          } else {
            this.activeMajor = {
              ...activeRef,
              remainingSec: Math.max(0, nextRemaining),
              nextMeteorInSec: nextMeteor,
            };
          }
        } else {
          this.activeMajor = {
            ...activeRef,
            remainingSec: Math.max(0, nextRemaining),
          };
        }

        if (nextRemaining <= 0) {
          const endedId = activeRef.eventId;
          const endedName = this.getActiveDisplayName(activeRef) ?? def?.name ?? endedId;
          this.activeMajor = null;
          if (def) {
            this.cooldownRemainingSec[endedId] = def.cooldownSec;
          }
          this.eventBus.emit('EVENT_ENDED', {
            eventId: endedId,
            name: endedName,
            category: 'major',
            reason: 'completed',
          });
          changed = true;
        }
      }
    }

    // Tick minor event
    if (this.activeMinor) {
      const current = this.activeMinor;
      const def = getWorldEventById(current.eventId);
      const nextRemaining = current.remainingSec - safeDt;

      if (current.phase === 'warning') {
        if (nextRemaining <= 0 && def) {
          this.activeMinor = {
            ...current,
            phase: 'active',
            remainingSec: def.activeDurationSec,
            totalPhaseSec: def.activeDurationSec,
          };
          if (current.eventId === 'traveling_merchant') {
            this.activateTravelingMerchant();
            merchantArrived = true;
          }
          this.eventBus.emit('EVENT_STARTED', {
            eventId: current.eventId,
            name: this.getActiveDisplayName(this.activeMinor) ?? def.name,
            category: 'minor',
            phase: 'active',
          });
          changed = true;
        } else {
          this.activeMinor = { ...current, remainingSec: nextRemaining };
        }
      } else if (current.phase === 'active') {
        if (nextRemaining <= 0) {
          const endedId = current.eventId;
          const endedName = this.getActiveDisplayName(current) ?? def?.name ?? endedId;
          this.activeMinor = null;
          if (def) {
            this.cooldownRemainingSec[endedId] = def.cooldownSec;
          }
          if (endedId === 'traveling_merchant') {
            this.deactivateTravelingMerchant();
            merchantDeparted = true;
          }
          this.eventBus.emit('EVENT_ENDED', {
            eventId: endedId,
            name: endedName,
            category: 'minor',
            reason: 'completed',
          });
          changed = true;
        } else {
          this.activeMinor = { ...current, remainingSec: nextRemaining };
        }
      }
    }

    if (changed) {
      this.emitChanged();
    }

    return {
      shouldDropMeteor,
      changed,
      merchantArrived,
      merchantDeparted,
    };
  }

  public recordMeteorImpact(): void {
    this.totalMeteorImpacts += 1;
    if (this.activeMajor && this.activeMajor.eventId === 'meteor_shower') {
      this.activeMajor = {
        ...this.activeMajor,
        impactsLanded: (this.activeMajor.impactsLanded ?? 0) + 1,
      };
    }
    this.emitChanged();
  }

  public consumeTravelingMerchantStock(itemId: string, quantity: number): boolean {
    if (!this.travelingMerchant.active || quantity <= 0) {
      return false;
    }
    const current = this.travelingMerchant.remainingByItemId[itemId] ?? 0;
    if (current < quantity) {
      return false;
    }
    this.travelingMerchant = {
      ...this.travelingMerchant,
      remainingByItemId: {
        ...this.travelingMerchant.remainingByItemId,
        [itemId]: current - quantity,
      },
    };
    this.emitChanged();
    return true;
  }

  public getTravelingMerchantState(): TravelingMerchantState {
    return this.travelingMerchant;
  }

  public getSnapshot(): WorldEventSnapshot {
    const activeStormElement =
      this.activeMajor &&
      this.activeMajor.eventId === 'elemental_storm' &&
      this.activeMajor.phase === 'active' &&
      !this.activeMajor.suppressedByBoss
        ? this.activeMajor.stormElement ?? null
        : null;

    const isBloodNightActive =
      this.activeMajor !== null &&
      this.activeMajor.eventId === 'blood_night' &&
      this.activeMajor.phase === 'active' &&
      !this.activeMajor.suppressedByBoss;

    const isBlizzardActive =
      this.activeMajor !== null &&
      this.activeMajor.eventId === 'blizzard_event' &&
      this.activeMajor.phase === 'active' &&
      !this.activeMajor.suppressedByBoss;

    const isThunderstormActive =
      this.activeMajor !== null &&
      this.activeMajor.eventId === 'thunderstorm_event' &&
      this.activeMajor.phase === 'active' &&
      !this.activeMajor.suppressedByBoss;

    return {
      activeMajor: this.activeMajor ? { ...this.activeMajor } : null,
      activeMinor: this.activeMinor ? { ...this.activeMinor } : null,
      cooldownRemainingSec: { ...this.cooldownRemainingSec },
      travelingMerchant: {
        ...this.travelingMerchant,
        offers: [...this.travelingMerchant.offers],
        remainingByItemId: { ...this.travelingMerchant.remainingByItemId },
      },
      totalMeteorImpacts: this.totalMeteorImpacts,
      activeStormElement,
      isBloodNightActive: isBloodNightActive || this.v350State.activeEvent === 'blood_moon',
      isBlizzardActive,
      isThunderstormActive,
      worldEventState: this.getWorldEventState(),
    };
  }

  public serializeSaveData(): WorldEventSaveData {
    return {
      activeMajor: this.activeMajor ? { ...this.activeMajor } : null,
      activeMinor: this.activeMinor ? { ...this.activeMinor } : null,
      cooldownRemainingSec: { ...this.cooldownRemainingSec },
      travelingMerchant: {
        ...this.travelingMerchant,
        offers: this.travelingMerchant.offers.map((o) => ({ ...o })),
        remainingByItemId: { ...this.travelingMerchant.remainingByItemId },
      },
      visitCounter: this.visitCounter,
      totalMeteorImpacts: this.totalMeteorImpacts,
      worldEventState: this.getWorldEventState(),
    };
  }

  public restoreSaveData(saved?: WorldEventSaveData): void {
    if (!saved) {
      this.reset();
      return;
    }

    this.activeMajor = saved.activeMajor ? { ...saved.activeMajor } : null;
    this.activeMinor = saved.activeMinor ? { ...saved.activeMinor } : null;
    this.cooldownRemainingSec = { ...(saved.cooldownRemainingSec ?? {}) };
    this.visitCounter = Math.max(0, Math.floor(saved.visitCounter ?? 0));
    this.totalMeteorImpacts = Math.max(0, Math.floor(saved.totalMeteorImpacts ?? 0));
    this.v350State = normalizeWorldEventState(saved.worldEventState);

    if (saved.travelingMerchant && saved.travelingMerchant.active) {
      const offers =
        saved.travelingMerchant.offers && saved.travelingMerchant.offers.length > 0
          ? saved.travelingMerchant.offers.map((o) => ({ ...o }))
          : [...buildTravelingMerchantOffers(saved.travelingMerchant.visitIndex ?? 0)];
      this.travelingMerchant = {
        active: true,
        visitIndex: saved.travelingMerchant.visitIndex ?? 0,
        tileX: saved.travelingMerchant.tileX ?? null,
        tileY: saved.travelingMerchant.tileY ?? null,
        offers,
        remainingByItemId: { ...(saved.travelingMerchant.remainingByItemId ?? {}) },
      };
    } else {
      this.travelingMerchant = createEmptyTravelingMerchant();
    }

    this.emitChanged();
  }

  public reset(): void {
    this.activeMajor = null;
    this.activeMinor = null;
    this.cooldownRemainingSec = {};
    this.travelingMerchant = createEmptyTravelingMerchant();
    this.visitCounter = 0;
    this.totalMeteorImpacts = 0;
    this.pendingMerchantTile = null;
    this.v350State = createDefaultWorldEventState();
    this.emitChanged();
  }

  private activateTravelingMerchant(): void {
    const visitIndex = this.visitCounter;
    this.visitCounter += 1;
    const offers = [...buildTravelingMerchantOffers(visitIndex)];
    const remaining: Record<string, number> = {};
    for (const offer of offers) {
      remaining[offer.itemId] = offer.maxStock;
    }
    this.travelingMerchant = {
      active: true,
      visitIndex,
      tileX: this.pendingMerchantTile?.tileX ?? null,
      tileY: this.pendingMerchantTile?.tileY ?? null,
      offers,
      remainingByItemId: remaining,
    };
  }

  private deactivateTravelingMerchant(): void {
    this.travelingMerchant = createEmptyTravelingMerchant();
    this.pendingMerchantTile = null;
  }

  private emitChanged(): void {
    this.eventBus.emit('worldEvents:changed', this.getSnapshot());
  }
}
