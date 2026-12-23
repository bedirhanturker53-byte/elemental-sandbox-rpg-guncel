import type { AppEventMap, TypedEventBus } from '../core/EventBus';
import { getAllQuests, getQuestById } from '../data/QuestRegistry';
import type {
  QuestDefinition,
  QuestProgressState,
  QuestRewardData,
  QuestRuntimeView,
  QuestSaveData,
  QuestSnapshot,
  WalletData,
} from '../data/types';
import type { CharacterStatsSystem } from './CharacterStatsSystem';
import type { InventorySystem } from './InventorySystem';
import { addWalletCopper, normalizeWallet } from './LootSystem';
import {
  advanceQuestObjectives,
  areAllObjectivesComplete,
  claimQuestReward,
  createInitialQuestProgress,
  enforceTrackedLimit,
  MAX_TRACKED_QUESTS,
  type QuestProgressEvent,
} from './questLogic';

export interface QuestRetroSyncContext {
  readonly defeatedBossIds: readonly string[];
  readonly discoveredBiomesCount: number;
  readonly discoveredBiomeIds?: readonly string[];
  readonly discoveredDungeonsCount: number;
  readonly housedNpcCount: number;
  readonly hasAncientBalanceSeal?: boolean;
  readonly hasActiveArmorSetBonus?: boolean;
  readonly codexDiscoveredItemCount?: number;
  readonly hasBestiaryTier2Unlock?: boolean;
}

export interface QuestClaimExecutionResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly reward: QuestRewardData | null;
  readonly nextWallet: WalletData;
  readonly leveledUp: boolean;
}

/**
 * EventBus-driven Quest Manager (Phase 6.4).
 * Purely decoupled from Phaser/DOM for fast Node unit testing.
 * Main Story Chapter 1 begins active automatically without restricting sandbox play.
 */
export class QuestSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly definitionsById = new Map<string, QuestDefinition>();
  private quests: Record<string, QuestProgressState> = {};
  private claimedNonRepeatableIds: string[] = [];
  private trackedQuestIds: string[] = [];
  private readonly unsubscribers: Array<() => void> = [];
  private isNightProvider: () => boolean = () => false;
  private retroContextProvider: () => QuestRetroSyncContext = () => ({
    defeatedBossIds: [],
    discoveredBiomesCount: 1,
    discoveredDungeonsCount: 0,
    housedNpcCount: 0,
  });

  public constructor(bus: TypedEventBus<AppEventMap>, attachBusListeners: boolean = true) {
    this.bus = bus;
    for (const def of getAllQuests()) {
      this.definitionsById.set(def.id, def);
    }
    this.reset();
    if (attachBusListeners) {
      this.attachEventListeners();
    }
  }

  public setContextProviders(providers: {
    readonly getIsNight?: () => boolean;
    readonly getRetroContext?: () => QuestRetroSyncContext;
  }): void {
    if (providers.getIsNight) {
      this.isNightProvider = providers.getIsNight;
    }
    if (providers.getRetroContext) {
      this.retroContextProvider = providers.getRetroContext;
    }
  }

  private attachEventListeners(): void {
    this.unsubscribers.push(
      this.bus.on('ENEMY_KILLED', (ev) => {
        this.handleProgressEvent({
          type: 'ENEMY_KILLED',
          enemyId: ev.enemyId,
          isNight: this.isNightProvider(),
        });
      }),
      this.bus.on('ITEM_COLLECTED', (ev) => {
        this.handleProgressEvent({
          type: 'ITEM_COLLECTED',
          itemId: ev.itemId,
          count: ev.count,
        });
      }),
      this.bus.on('ITEM_CRAFTED', (ev) => {
        this.handleProgressEvent({
          type: 'ITEM_CRAFTED',
          itemId: ev.outputItemId,
          count: ev.count,
        });
      }),
      this.bus.on('BIOME_ENTERED', (ev) => {
        const ctx = this.retroContextProvider();
        this.handleProgressEvent({
          type: 'BIOME_ENTERED',
          biomeId: ev.biomeId,
          totalDiscoveredBiomes: ctx.discoveredBiomesCount,
        });
      }),
      this.bus.on('BOSS_DEFEATED', (ev) => {
        this.handleProgressEvent({
          type: 'BOSS_DEFEATED',
          bossId: ev.bossId,
        });
      }),
      this.bus.on('NPC_MOVED_IN', (ev) => {
        const ctx = this.retroContextProvider();
        this.handleProgressEvent({
          type: 'NPC_MOVED_IN',
          npcId: ev.npcId,
          totalHousedNpcs: ctx.housedNpcCount,
        });
      }),
      this.bus.on('BLOCK_PLACED', (ev) => {
        this.handleProgressEvent({
          type: 'BLOCK_PLACED',
          blockId: ev.blockId,
        });
      }),
      this.bus.on('DUNGEON_DISCOVERED', (ev) => {
        this.handleProgressEvent({
          type: 'DUNGEON_DISCOVERED',
          dungeonId: ev.dungeonId,
          totalDiscoveredDungeons: ev.discoveredCount,
        });
      }),
      this.bus.on('NPC_INTERACTED', (ev) => {
        this.handleProgressEvent({
          type: 'NPC_INTERACTED',
          npcId: ev.npcId,
        });
      }),
      this.bus.on('QUEST_MILESTONE', (ev) => {
        this.handleProgressEvent({
          type: 'QUEST_MILESTONE',
          milestoneId: ev.milestoneId,
          count: ev.count,
        });
      })
    );
  }

  public destroy(): void {
    for (const off of this.unsubscribers) {
      off();
    }
    this.unsubscribers.length = 0;
  }

  public reset(): void {
    this.quests = {};
    this.claimedNonRepeatableIds = [];
    this.trackedQuestIds = [];

    for (const def of getAllQuests()) {
      const startActive = def.id === 'main_1_new_world';
      this.quests[def.id] = createInitialQuestProgress(
        def,
        startActive ? 'active' : 'available'
      );
    }
    this.trackedQuestIds = ['main_1_new_world'];
  }

  public isQuestUnlocked(questId: string): boolean {
    const def = this.definitionsById.get(questId);
    if (!def) {
      return false;
    }
    if (!def.prerequisiteQuestIds || def.prerequisiteQuestIds.length === 0) {
      return true;
    }
    for (const prereqId of def.prerequisiteQuestIds) {
      const prereqState = this.quests[prereqId];
      if (!prereqState || prereqState.status !== 'completed') {
        return false;
      }
    }
    return true;
  }

  private emitChanged(): void {
    this.bus.emit('quests:changed', this.getSnapshot());
  }

  public handleProgressEvent(event: QuestProgressEvent): boolean {
    const res = advanceQuestObjectives(this.quests, this.definitionsById, event);
    if (res.updatedQuestIds.length === 0) {
      return false;
    }

    this.quests = { ...res.nextQuests };

    for (const questId of res.updatedQuestIds) {
      const state = this.quests[questId];
      if (state) {
        this.bus.emit('QUEST_UPDATED', { questId, status: state.status });
      }
    }
    for (const questId of res.newlyReadyQuestIds) {
      const def = this.definitionsById.get(questId);
      if (def) {
        this.bus.emit('QUEST_COMPLETED', { questId, title: def.title });
      }
    }

    this.emitChanged();
    return true;
  }

  /**
   * Synchronizes already-completed world achievements (e.g. defeated bosses, discovered biomes/dungeons, housed NPCs)
   * into currently active quests so nonlinear sandbox exploration is always respected.
   */
  public syncRetroactiveProgress(ctx: QuestRetroSyncContext): boolean {
    let changed = false;
    const defeated = new Set(ctx.defeatedBossIds);
    const discoveredBiomes = new Set(ctx.discoveredBiomeIds ?? []);

    for (const def of getAllQuests()) {
      const state = this.quests[def.id];
      if (!state || state.status !== 'active') {
        continue;
      }

      let questChanged = false;
      const nextCounts: Record<string, number> = { ...state.objectiveCounts };

      for (const obj of def.objectives) {
        const prev = nextCounts[obj.id] ?? 0;
        let synced = prev;

        if (obj.type === 'defeat_boss' && obj.targetId && defeated.has(obj.targetId)) {
          synced = Math.max(synced, obj.requiredCount);
        } else if (obj.type === 'explore' && obj.targetId === 'biome') {
          synced = Math.min(obj.requiredCount, Math.max(synced, ctx.discoveredBiomesCount));
        } else if (
          obj.type === 'explore' &&
          obj.targetId &&
          obj.targetId !== 'biome' &&
          discoveredBiomes.has(obj.targetId)
        ) {
          synced = Math.max(synced, obj.requiredCount);
        } else if (obj.type === 'discover' && obj.targetId === 'dungeon') {
          synced = Math.min(obj.requiredCount, Math.max(synced, ctx.discoveredDungeonsCount));
        } else if (obj.type === 'build' && !obj.targetId) {
          synced = Math.min(obj.requiredCount, Math.max(synced, ctx.housedNpcCount));
        } else if (
          obj.type === 'craft' &&
          obj.targetId === 'ancient_balance_seal' &&
          ctx.hasAncientBalanceSeal
        ) {
          synced = Math.max(synced, obj.requiredCount);
        } else if (obj.type === 'milestone' && obj.targetId === 'full_armor_set' && ctx.hasActiveArmorSetBonus) {
          synced = Math.max(synced, obj.requiredCount);
        } else if (
          obj.type === 'milestone' &&
          obj.targetId === 'codex_15_items' &&
          typeof ctx.codexDiscoveredItemCount === 'number'
        ) {
          synced = Math.min(obj.requiredCount, Math.max(synced, ctx.codexDiscoveredItemCount));
        } else if (
          obj.type === 'milestone' &&
          obj.targetId === 'bestiary_tier2' &&
          ctx.hasBestiaryTier2Unlock
        ) {
          synced = Math.max(synced, obj.requiredCount);
        }

        if (synced !== prev) {
          nextCounts[obj.id] = synced;
          questChanged = true;
        }
      }

      if (questChanged) {
        const ready = areAllObjectivesComplete(def, nextCounts);
        this.quests[def.id] = {
          ...state,
          status: ready ? 'ready_to_claim' : 'active',
          objectiveCounts: nextCounts,
        };
        this.bus.emit('QUEST_UPDATED', {
          questId: def.id,
          status: this.quests[def.id].status,
        });
        if (ready) {
          this.bus.emit('QUEST_COMPLETED', { questId: def.id, title: def.title });
        }
        changed = true;
      }
    }

    if (changed) {
      this.emitChanged();
    }
    return changed;
  }

  public acceptQuest(
    questId: string,
    retroCtx?: QuestRetroSyncContext
  ): { readonly ok: boolean; readonly reason?: string } {
    const def = this.definitionsById.get(questId);
    const state = this.quests[questId];
    if (!def || !state) {
      return { ok: false, reason: 'Görev bulunamadı.' };
    }
    if (!this.isQuestUnlocked(questId)) {
      return { ok: false, reason: 'Önceki ana görev bölümü tamamlanmadan bu görev açılmaz.' };
    }
    if (state.status !== 'available') {
      return { ok: false, reason: 'Bu görev zaten aktif veya tamamlandı.' };
    }

    const freshCounts: Record<string, number> = {};
    for (const obj of def.objectives) {
      freshCounts[obj.id] = 0;
    }

    this.quests[questId] = {
      ...state,
      status: 'active',
      objectiveCounts: freshCounts,
    };

    if (this.trackedQuestIds.length < MAX_TRACKED_QUESTS && !this.trackedQuestIds.includes(questId)) {
      this.trackedQuestIds = [...enforceTrackedLimit([...this.trackedQuestIds, questId])];
    }

    this.bus.emit('QUEST_UPDATED', { questId, status: 'active' });
    this.syncRetroactiveProgress(retroCtx ?? this.retroContextProvider());
    this.emitChanged();
    return { ok: true };
  }

  public toggleTrackQuest(questId: string): {
    readonly ok: boolean;
    readonly tracked: boolean;
    readonly reason?: string;
  } {
    const state = this.quests[questId];
    if (!state) {
      return { ok: false, tracked: false, reason: 'Görev bulunamadı.' };
    }

    if (this.trackedQuestIds.includes(questId)) {
      this.trackedQuestIds = this.trackedQuestIds.filter((id) => id !== questId);
      this.emitChanged();
      return { ok: true, tracked: false };
    }

    if (state.status !== 'active' && state.status !== 'ready_to_claim') {
      return {
        ok: false,
        tracked: false,
        reason: 'Yalnızca aktif veya ödülü hazır görevler HUD’da takip edilebilir.',
      };
    }

    if (this.trackedQuestIds.length >= MAX_TRACKED_QUESTS) {
      return {
        ok: false,
        tracked: false,
        reason: `HUD’da en fazla ${MAX_TRACKED_QUESTS} görev takip edilebilir.`,
      };
    }

    this.trackedQuestIds = [...enforceTrackedLimit([...this.trackedQuestIds, questId])];
    this.emitChanged();
    return { ok: true, tracked: true };
  }

  public claimQuest(params: {
    readonly questId: string;
    readonly wallet: WalletData;
    readonly stats?: CharacterStatsSystem;
    readonly inventory?: InventorySystem;
    readonly retroCtx?: QuestRetroSyncContext;
  }): QuestClaimExecutionResult {
    const def = this.definitionsById.get(params.questId);
    const state = this.quests[params.questId];
    const normalizedWallet = normalizeWallet(params.wallet);

    if (!def || !state) {
      return {
        ok: false,
        reason: 'Görev bulunamadı.',
        reward: null,
        nextWallet: normalizedWallet,
        leveledUp: false,
      };
    }

    const claimRes = claimQuestReward(state, def, this.claimedNonRepeatableIds);
    if (!claimRes.ok || !claimRes.reward) {
      return {
        ok: false,
        reason: claimRes.reason,
        reward: null,
        nextWallet: normalizedWallet,
        leveledUp: false,
      };
    }

    this.quests[params.questId] = claimRes.nextState;
    this.claimedNonRepeatableIds = [...claimRes.nextClaimedNonRepeatableIds];
    this.trackedQuestIds = this.trackedQuestIds.filter((id) => id !== params.questId);

    // Grant XP, copper, ancientTokens, and reward items atomically
    let leveledUp = false;
    if (params.stats && claimRes.reward.xp > 0) {
      const xpRes = params.stats.grantXp(claimRes.reward.xp);
      leveledUp = xpRes !== null;
    }

    let nextWallet = addWalletCopper(normalizedWallet, claimRes.reward.copper);
    if (claimRes.reward.ancientTokens && claimRes.reward.ancientTokens > 0) {
      nextWallet = {
        copper: nextWallet.copper,
        ancientTokens: nextWallet.ancientTokens + Math.floor(claimRes.reward.ancientTokens),
      };
    }

    if (params.inventory && claimRes.reward.items) {
      for (const rewardItem of claimRes.reward.items) {
        params.inventory.addItem(rewardItem.itemId, rewardItem.count, rewardItem.rarity);
      }
    }

    // Auto-activate next main story chapter if its prerequisites are now satisfied
    for (const candidate of getAllQuests()) {
      if (
        candidate.autoAccept &&
        this.quests[candidate.id]?.status === 'available' &&
        this.isQuestUnlocked(candidate.id)
      ) {
        this.quests[candidate.id] = createInitialQuestProgress(candidate, 'active');
        if (this.trackedQuestIds.length < MAX_TRACKED_QUESTS) {
          this.trackedQuestIds = [
            ...enforceTrackedLimit([...this.trackedQuestIds, candidate.id]),
          ];
        }
        this.bus.emit('QUEST_UPDATED', { questId: candidate.id, status: 'active' });
      }
    }

    this.syncRetroactiveProgress(params.retroCtx ?? this.retroContextProvider());

    this.bus.emit('QUEST_REWARD_CLAIMED', {
      questId: def.id,
      title: def.title,
      xp: claimRes.reward.xp,
      copper: claimRes.reward.copper,
      ancientTokens: claimRes.reward.ancientTokens ?? 0,
    });
    this.emitChanged();

    return {
      ok: true,
      reward: claimRes.reward,
      nextWallet,
      leveledUp,
    };
  }

  /**
   * DevTools helper: completes all currently active quests (marks ready_to_claim) for fast verification.
   */
  public devCompleteAllActiveQuests(): number {
    let completed = 0;
    for (const def of getAllQuests()) {
      const state = this.quests[def.id];
      if (!state || state.status !== 'active') {
        continue;
      }
      const fullCounts: Record<string, number> = {};
      for (const obj of def.objectives) {
        fullCounts[obj.id] = obj.requiredCount;
      }
      this.quests[def.id] = {
        ...state,
        status: 'ready_to_claim',
        objectiveCounts: fullCounts,
      };
      this.bus.emit('QUEST_UPDATED', { questId: def.id, status: 'ready_to_claim' });
      this.bus.emit('QUEST_COMPLETED', { questId: def.id, title: def.title });
      completed += 1;
    }
    if (completed > 0) {
      this.emitChanged();
    }
    return completed;
  }

  public getActiveMainQuestSummary(): {
    readonly title: string | null;
    readonly hint: string | null;
  } {
    const mainQuests = getAllQuests()
      .filter((q) => q.category === 'main')
      .sort((a, b) => (a.chapterOrder ?? 99) - (b.chapterOrder ?? 99));

    for (const q of mainQuests) {
      const st = this.quests[q.id];
      if (st && (st.status === 'active' || st.status === 'ready_to_claim')) {
        return {
          title: q.title,
          hint:
            st.status === 'ready_to_claim'
              ? 'Görev Günlüğünden (J) ödülünü alabilirsin!'
              : (q.guideHint ?? q.description),
        };
      }
    }
    return { title: null, hint: null };
  }

  public getSnapshot(): QuestSnapshot {
    const trackedSet = new Set(this.trackedQuestIds);
    const views: QuestRuntimeView[] = [];
    let activeCount = 0;
    let readyToClaimCount = 0;
    let completedCount = 0;

    for (const def of getAllQuests()) {
      const state = this.quests[def.id] ?? createInitialQuestProgress(def, 'available');
      if (state.status === 'active') {
        activeCount += 1;
      } else if (state.status === 'ready_to_claim') {
        readyToClaimCount += 1;
      } else if (state.status === 'completed') {
        completedCount += 1;
      }

      views.push({
        definition: def,
        progress: {
          ...state,
          objectiveCounts: { ...state.objectiveCounts },
        },
        unlocked: this.isQuestUnlocked(def.id),
        tracked: trackedSet.has(def.id),
      });
    }

    const mainSummary = this.getActiveMainQuestSummary();

    return {
      quests: views,
      trackedQuestIds: [...this.trackedQuestIds],
      activeCount: activeCount + readyToClaimCount,
      readyToClaimCount,
      completedCount,
      activeMainQuestTitle: mainSummary.title,
      activeMainQuestHint: mainSummary.hint,
    };
  }

  public serializeSaveData(): QuestSaveData {
    const clonedQuests: Record<string, QuestProgressState> = {};
    for (const [id, state] of Object.entries(this.quests)) {
      clonedQuests[id] = {
        ...state,
        objectiveCounts: { ...state.objectiveCounts },
      };
    }

    return {
      quests: clonedQuests,
      claimedNonRepeatableIds: [...this.claimedNonRepeatableIds],
      trackedQuestIds: [...enforceTrackedLimit(this.trackedQuestIds)],
    };
  }

  public restoreSaveData(saveData: QuestSaveData | undefined): void {
    this.reset();
    if (!saveData) {
      return;
    }

    if (saveData.quests && typeof saveData.quests === 'object') {
      for (const def of getAllQuests()) {
        const saved = saveData.quests[def.id];
        if (!saved) {
          continue;
        }
        const counts: Record<string, number> = {};
        for (const obj of def.objectives) {
          const val = saved.objectiveCounts?.[obj.id];
          counts[obj.id] =
            typeof val === 'number' && Number.isFinite(val)
              ? Math.max(0, Math.min(obj.requiredCount, Math.floor(val)))
              : 0;
        }
        const status =
          saved.status === 'available' ||
          saved.status === 'active' ||
          saved.status === 'ready_to_claim' ||
          saved.status === 'completed'
            ? saved.status
            : 'available';

        this.quests[def.id] = {
          questId: def.id,
          status,
          objectiveCounts: counts,
          completedCount:
            typeof saved.completedCount === 'number' && Number.isFinite(saved.completedCount)
              ? Math.max(0, Math.floor(saved.completedCount))
              : 0,
        };
      }
    }

    if (Array.isArray(saveData.claimedNonRepeatableIds)) {
      this.claimedNonRepeatableIds = Array.from(
        new Set(
          saveData.claimedNonRepeatableIds.filter(
            (id): id is string => typeof id === 'string' && Boolean(getQuestById(id))
          )
        )
      );
    }

    if (Array.isArray(saveData.trackedQuestIds)) {
      const validTracked = saveData.trackedQuestIds.filter((id) => {
        const st = this.quests[id];
        return Boolean(st && (st.status === 'active' || st.status === 'ready_to_claim'));
      });
      this.trackedQuestIds = [...enforceTrackedLimit(validTracked)];
    }
  }
}
