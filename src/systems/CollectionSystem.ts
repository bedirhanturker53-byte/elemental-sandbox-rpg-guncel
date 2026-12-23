import { eventBus, type AppEventMap, type TypedEventBus } from '../core/EventBus';
import { getAllBosses, getBossById } from '../data/BossRegistry';
import {
  getAllCollectionEntries,
  getCollectionEntriesForItemId,
  getCollectionEntryById,
  makeCollectionEntryId,
} from '../data/CollectionRegistry';
import { getAllEnemies, getEnemyById } from '../data/EnemyRegistry';
import { getAllItems, getItemById } from '../data/ItemRegistry';
import type {
  BiomeId,
  CollectionCategoryId,
  CollectionSaveData,
  CollectionSnapshot,
} from '../data/types';
import { getDefeatedEchoCount } from './bossLogic';
import { BESTIARY_BOSS_FULL_KILLS, BESTIARY_ENEMY_FULL_KILLS } from './codexLogic';
import {
  computeCollectionStats,
  getSampleCollectionEntryIdsForDev,
  getUnlockedTitles,
  normalizeCollectionSaveData,
  recordCollectionEntry,
  resolveActiveTitle,
} from './collectionLogic';

export class CollectionSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private discoveredIds = new Set<string>();
  private discoveredItemIds = new Set<string>();
  private enemyKillCounts = new Map<string, number>();
  private activeTitleId: string | null = null;
  private unsubscribers: Array<() => void> = [];
  private pedestalCountsProvider: (() => { total: number; occupied: number }) | null = null;
  private defeatedBossIdsProvider: (() => readonly string[]) | null = null;

  public constructor(bus: TypedEventBus<AppEventMap> = eventBus) {
    this.bus = bus;
  }

  public bindProviders(providers: {
    readonly getPedestalCounts: () => { total: number; occupied: number };
    readonly getDefeatedBossIds: () => readonly string[];
  }): void {
    this.pedestalCountsProvider = providers.getPedestalCounts;
    this.defeatedBossIdsProvider = providers.getDefeatedBossIds;
  }

  /**
   * Subscribes to EventBus gameplay events to automatically record all 9 collection categories,
   * every discovered item ID, and per-creature/boss Bestiary kill counts.
   */
  public bindEvents(): void {
    this.unbindEvents();
    this.unsubscribers = [
      this.bus.on('BIOME_ENTERED', (payload) => {
        this.recordBySource('biome', payload.biomeId);
      }),
      this.bus.on('ITEM_COLLECTED', (payload) => {
        this.recordItemId(payload.itemId);
      }),
      this.bus.on('CROP_HARVESTED', (payload) => {
        this.recordBySource('plant', payload.cropId);
        this.recordItemId(payload.harvestItemId);
      }),
      this.bus.on('FISH_CAUGHT', (payload) => {
        if (payload.fishId) {
          this.recordBySource('fish', payload.fishId);
        }
        if (payload.itemId) {
          this.recordItemId(payload.itemId);
        }
      }),
      this.bus.on('ENEMY_KILLED', (payload) => {
        this.recordEnemyKill(payload.enemyId, 1, false);
      }),
      this.bus.on('BOSS_DEFEATED', (payload) => {
        this.recordBossKill(payload.bossId, 1, false);
      }),
      this.bus.on('RECIPE_UNLOCKED', (payload) => {
        this.recordBySource('recipe', payload.recipeId);
      }),
      this.bus.on('ITEM_CRAFTED', (payload) => {
        this.recordBySource('recipe', payload.recipeId);
        this.recordItemId(payload.outputItemId);
      }),
      this.bus.on('DUNGEON_DISCOVERED', (payload) => {
        this.recordBySource('structure', payload.dungeonId);
      }),
    ];
  }

  public unbindEvents(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
  }

  public recordBySource(
    category: CollectionCategoryId,
    sourceId: string,
    silent = false
  ): boolean {
    const entryId = makeCollectionEntryId(category, sourceId);
    return this.recordEntryId(entryId, silent);
  }

  public recordItemId(itemId: string, silent = false): number {
    let changed = false;
    if (getItemById(itemId) && !this.discoveredItemIds.has(itemId)) {
      this.discoveredItemIds.add(itemId);
      changed = true;
    }

    const entries = getCollectionEntriesForItemId(itemId);
    let addedCount = 0;
    for (const entry of entries) {
      if (this.recordEntryId(entry.id, silent)) {
        addedCount += 1;
      }
    }

    if (changed && addedCount === 0 && !silent) {
      this.emitSnapshot();
    }
    return addedCount;
  }

  public recordEnemyKill(enemyId: string, delta = 1, silent = false): number {
    const enemy = getEnemyById(enemyId);
    const inc = Math.max(1, Math.floor(delta));
    const prev = this.enemyKillCounts.get(enemyId) ?? 0;
    const next = prev + inc;
    if (enemy) {
      this.enemyKillCounts.set(enemyId, next);
    }
    const addedEntry = this.recordBySource('enemy', enemyId, silent);

    if (!silent && enemy) {
      if (prev < 1 && next >= 1) {
        this.bus.emit('hud:notice', {
          message: `📖 Bestiary Açıldı: ${enemy.name}`,
          tone: 'info',
        });
      }
      if (prev < BESTIARY_ENEMY_FULL_KILLS && next >= BESTIARY_ENEMY_FULL_KILLS) {
        this.bus.emit('hud:notice', {
          message: `✦ Bestiary Tamamlandı: ${enemy.name} (Ganimet Tablosu Açıldı!)`,
          tone: 'success',
        });
      }
      if (!addedEntry) {
        this.emitSnapshot();
      }
    }
    return next;
  }

  public recordBossKill(bossId: string, delta = 1, silent = false): number {
    const boss = getBossById(bossId);
    const inc = Math.max(1, Math.floor(delta));
    const prev = this.enemyKillCounts.get(bossId) ?? 0;
    const next = prev + inc;
    if (boss) {
      this.enemyKillCounts.set(bossId, next);
    }
    const addedEntry = this.recordBySource('boss', bossId, silent);

    if (!silent && boss) {
      if (prev < BESTIARY_BOSS_FULL_KILLS && next >= BESTIARY_BOSS_FULL_KILLS) {
        this.bus.emit('hud:notice', {
          message: `✦ Bestiary Tamamlandı: ${boss.name} (Ganimet Tablosu Açıldı!)`,
          tone: 'success',
        });
      }
      if (!addedEntry) {
        this.emitSnapshot();
      }
    }
    return next;
  }

  public recordEntryId(entryId: string, silent = false): boolean {
    const result = recordCollectionEntry(this.discoveredIds, entryId);
    if (!result.added) {
      return false;
    }
    this.discoveredIds = result.discoveredIds;
    const def = getCollectionEntryById(entryId);
    if (!silent && def) {
      const stats = computeCollectionStats(this.discoveredIds);
      this.bus.emit('COLLECTION_DISCOVERED', {
        entryId: def.id,
        category: def.category,
        name: def.name,
        totalDiscovered: stats.totalDiscovered,
        totalEntries: stats.totalEntries,
        overallPercent: stats.overallPercent,
      });
      this.emitSnapshot();
    }
    return true;
  }

  /**
   * Backfills collection discoveries cleanly for legacy saves (v0.3.3 - v3.1.0) or freshly loaded worlds.
   */
  public backfillFromWorldState(state: {
    readonly discoveredBiomes?: readonly BiomeId[];
    readonly defeatedBossIds?: readonly string[];
    readonly unlockedRecipeIds?: readonly string[];
    readonly discoveredDungeonIds?: readonly string[];
    readonly ownedItemIds?: readonly string[];
  }): number {
    let added = 0;
    if (state.discoveredBiomes) {
      for (const biomeId of state.discoveredBiomes) {
        if (this.recordBySource('biome', biomeId, true)) {
          added += 1;
        }
      }
    }
    if (state.defeatedBossIds) {
      for (const bossId of state.defeatedBossIds) {
        if (this.recordBySource('boss', bossId, true)) {
          added += 1;
        }
        if (getBossById(bossId) && (this.enemyKillCounts.get(bossId) ?? 0) < 1) {
          this.enemyKillCounts.set(bossId, 1);
        }
      }
    }
    if (state.unlockedRecipeIds) {
      for (const recipeId of state.unlockedRecipeIds) {
        if (this.recordBySource('recipe', recipeId, true)) {
          added += 1;
        }
      }
    }
    if (state.discoveredDungeonIds) {
      for (const dungeonId of state.discoveredDungeonIds) {
        if (this.recordBySource('structure', dungeonId, true)) {
          added += 1;
        }
      }
    }
    if (state.ownedItemIds) {
      for (const itemId of state.ownedItemIds) {
        added += this.recordItemId(itemId, true);
      }
    }
    return added;
  }

  public setActiveTitle(titleId: string | null): { readonly ok: boolean; readonly message?: string } {
    if (titleId === null) {
      this.activeTitleId = null;
      this.emitSnapshot();
      return { ok: true };
    }
    const resolved = resolveActiveTitle(titleId, this.discoveredIds);
    if (!resolved) {
      return { ok: false, message: 'Bu unvan henüz açılmadı.' };
    }
    this.activeTitleId = resolved.id;
    this.emitSnapshot();
    return { ok: true };
  }

  public addSampleEntriesForDev(): number {
    let added = 0;
    for (const id of getSampleCollectionEntryIdsForDev()) {
      if (this.recordEntryId(id, true)) {
        added += 1;
      }
    }
    this.emitSnapshot();
    return added;
  }

  /**
   * v3.2.0 DevTools helper: applies representative Codex progression for instant QA:
   * - Discovers starter biomes + sample materials/items (wind_boots WITHOUT cloud_bottle for anti-spoiler masking!)
   * - Sets forest_slime = 5 kills (Tier 2), wolf = 2 kills (Tier 1), ancient_root_guardian = 1 kill (Tier 2 Boss)
   * - Leaves night_bat / cave_spider untouched (Tier 0 silhouette)
   */
  public applyCodexTestProgressForDev(): void {
    const sampleBiomes: readonly BiomeId[] = ['starter_forest', 'fire_volcanic', 'water_coast'];
    for (const biome of sampleBiomes) {
      this.recordBySource('biome', biome, true);
    }

    const sampleItemIds = [
      'wind_boots',
      'ash_wood',
      'iron_ore',
      'copper_ore',
      'slime_gel',
      'wolf_pelt',
      'ancient_root_fragment',
      'wood',
      'stone',
      'torch',
    ];
    for (const itemId of sampleItemIds) {
      this.recordItemId(itemId, true);
    }

    // Set exact showcase Bestiary tiers: 5x forest_slime (Tier 2), 2x wolf (Tier 1), 1x ancient_root_guardian (Tier 2 Boss)
    this.enemyKillCounts.set(
      'forest_slime',
      Math.max(5, this.enemyKillCounts.get('forest_slime') ?? 0)
    );
    this.recordBySource('enemy', 'forest_slime', true);

    this.enemyKillCounts.set('wolf', Math.max(2, this.enemyKillCounts.get('wolf') ?? 0));
    this.recordBySource('enemy', 'wolf', true);

    this.enemyKillCounts.set(
      'ancient_root_guardian',
      Math.max(1, this.enemyKillCounts.get('ancient_root_guardian') ?? 0)
    );
    this.recordBySource('boss', 'ancient_root_guardian', true);

    this.emitSnapshot();
  }

  /**
   * v3.7.0 DevTools Full Codex Unlock:
   * Marks ALL items discovered, ALL collection entries discovered, ALL enemies Bestiary Tier 2 (>= 5 kills),
   * and ALL bosses Bestiary Tier 2 (>= 1 kill).
   */
  public unlockAllCodexForDev(): {
    readonly itemsCount: number;
    readonly entriesCount: number;
    readonly enemiesCount: number;
    readonly bossesCount: number;
  } {
    const allItems = getAllItems();
    for (const item of allItems) {
      this.discoveredItemIds.add(item.id);
    }

    const allEntries = getAllCollectionEntries();
    for (const entry of allEntries) {
      this.discoveredIds.add(entry.id);
    }

    const allEnemies = getAllEnemies();
    for (const enemy of allEnemies) {
      const prev = this.enemyKillCounts.get(enemy.id) ?? 0;
      this.enemyKillCounts.set(enemy.id, Math.max(BESTIARY_ENEMY_FULL_KILLS, prev));
    }

    const allBosses = getAllBosses();
    for (const boss of allBosses) {
      const prev = this.enemyKillCounts.get(boss.id) ?? 0;
      this.enemyKillCounts.set(boss.id, Math.max(BESTIARY_BOSS_FULL_KILLS, prev));
    }

    this.emitSnapshot();
    return {
      itemsCount: allItems.length,
      entriesCount: allEntries.length,
      enemiesCount: allEnemies.length,
      bossesCount: allBosses.length,
    };
  }

  public reset(): void {
    this.discoveredIds.clear();
    this.discoveredItemIds.clear();
    this.enemyKillCounts.clear();
    this.activeTitleId = null;
  }

  private buildKillCountsRecord(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [id, count] of this.enemyKillCounts) {
      if (count > 0) {
        out[id] = count;
      }
    }
    return out;
  }

  public serialize(pedestals: CollectionSaveData['pedestals']): CollectionSaveData {
    return {
      discoveredIds: Array.from(this.discoveredIds).sort(),
      activeTitleId: resolveActiveTitle(this.activeTitleId, this.discoveredIds)?.id ?? null,
      pedestals,
      enemyKillCounts: this.buildKillCountsRecord(),
      discoveredItemIds: Array.from(this.discoveredItemIds).sort(),
    };
  }

  public restore(raw?: Partial<CollectionSaveData> | null): void {
    const normalized = normalizeCollectionSaveData(raw);
    this.discoveredIds = new Set(normalized.discoveredIds);
    this.discoveredItemIds = new Set(normalized.discoveredItemIds ?? []);
    this.enemyKillCounts = new Map(Object.entries(normalized.enemyKillCounts ?? {}));
    this.activeTitleId = normalized.activeTitleId;
  }

  public getSnapshot(): CollectionSnapshot {
    const stats = computeCollectionStats(this.discoveredIds);
    const unlockedTitles = getUnlockedTitles(this.discoveredIds);
    const activeTitle = resolveActiveTitle(this.activeTitleId, this.discoveredIds);
    const pedestalCounts = this.pedestalCountsProvider?.() ?? { total: 0, occupied: 0 };
    const defeatedBossIds = this.defeatedBossIdsProvider?.() ?? [];

    return {
      discoveredIds: Array.from(this.discoveredIds).sort(),
      discoveredItemIds: Array.from(this.discoveredItemIds).sort(),
      enemyKillCounts: this.buildKillCountsRecord(),
      totalDiscovered: stats.totalDiscovered,
      totalEntries: stats.totalEntries,
      overallPercent: stats.overallPercent,
      byCategory: stats.byCategory,
      unlockedTitleIds: unlockedTitles.map((t) => t.id),
      activeTitleId: activeTitle?.id ?? null,
      activeTitleName: activeTitle?.name ?? null,
      activeTitleColor: activeTitle?.accentHex ?? null,
      pedestalCount: pedestalCounts.total,
      occupiedPedestalCount: pedestalCounts.occupied,
      defeatedEchoCount: getDefeatedEchoCount(defeatedBossIds),
    };
  }

  public emitSnapshot(): void {
    this.bus.emit('collection:changed', this.getSnapshot());
  }
}
