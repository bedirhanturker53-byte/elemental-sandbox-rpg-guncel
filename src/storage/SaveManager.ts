import { normalizeActiveSpellSlots, normalizeUnlockedSpellIds } from '../data/SpellRegistry';
import type {
  AchievementsSaveData,
  ActiveMealBuff,
  BiomeDungeonMeta,
  BiomeDungeonProgressSaveData,
  BiomeId,
  CharacterBaseStats,
  ChestData,
  CollectionSaveData,
  CraftingStateData,
  DisplayStandData,
  DungeonSaveData,
  DungeonStructureData,
  ExplorationSaveData,
  GameDifficulty,
  GameTimeState,
  LastDeathPos,
  LifeSystemsSaveData,
  NpcSaveData,
  PlayerShopState,
  QuestSaveData,
  SaveData,
  TurretStateEntry,
  TutorialState,
  WalletData,
  WeatherSaveData,
  WeatherState,
  WiringSaveData,
  WorldEventSaveData,
  WorldGenerationResult,
  WorldPlayableBounds,
  WorldProgressionFlags,
  WorldSlotSummary,
} from '../data/types';
import { normalizeAchievementsSaveData } from '../systems/achievementLogic';
import { normalizeDisplayStands, normalizeTurretStates } from '../systems/baseDefenseLogic';
import { errorLogger } from '../core/ErrorLogger';
import { normalizeDifficultyId } from '../systems/difficultyLogic';
import { normalizeActiveFoodBuffs } from '../systems/lifeSystemsLogic';
import { normalizePlayerShopSaveData } from '../systems/playerShopLogic';
import { normalizeTutorialState } from '../systems/tutorialLogic';
import { normalizeWeatherSaveData, normalizeWeatherState } from '../systems/weatherLogic';
import { normalizeWiringSaveData } from '../systems/wiringLogic';
import { decodeFogMap } from '../systems/explorationLogic';
import { normalizeWallet } from '../systems/LootSystem';
import type { SerializedInventoryState } from '../systems/InventorySystem';
import { extractEditedFgTilesFromWorldDelta } from '../systems/treeLogic';
import { normalizeDungeonProgress } from '../world/biomeDungeonLogic';
import { carveDungeonsIntoWorld, CURRENT_DUNGEON_VERSION } from '../world/DungeonGenerator';
import {
  applyFrostExpansion,
  type FrostExpansionResult,
  type FrostProtectedBounds,
} from '../world/FrostExpansionGenerator';
import {
  applyLightningExpansion,
  type LightningExpansionResult,
} from '../world/LightningExpansionGenerator';
import { computeWorldLighting } from '../world/LightingEngine';
import { generateSurfaceFlora } from '../world/SurfaceFloraGenerator';
import type { WorldData } from '../world/WorldData';
import { generateWorld, GENERATOR_VERSION, WORLD_GEN_VERSION } from '../world/WorldGenerator';
import {
  measureSaveDataBytes,
  parseAndValidateSaveJson,
  serializeSaveData,
  type ParseSaveJsonResult,
} from './BackupManager';
import {
  IndexedDBSaveStorageAdapter,
  type SaveStorageAdapter,
} from './IndexedDBStore';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  DEFAULT_WORLD_NAME,
  migrationManager,
  normalizeWorldName,
  type MigrationManager,
} from './MigrationManager';
import { applyDeltaToWorld, type WorldDeltaTracker } from './WorldDeltaTracker';

export const DEFAULT_SAVE_SLOT_ID = 'autosave_main';
export const GAME_VERSION = '4.6.3';

export interface SaveCaptureInput {
  readonly slotId?: string;
  readonly worldName?: string;
  readonly world: WorldData;
  readonly worldResult: WorldGenerationResult;
  readonly deltaTracker: WorldDeltaTracker;
  readonly gameTime: GameTimeState;
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly facing: 'left' | 'right';
    readonly level?: number;
    readonly xp?: number;
    readonly unspentStatPoints?: number;
    readonly baseStats?: CharacterBaseStats;
    readonly hp?: number;
    readonly mana?: number;
    readonly activeSpells?: ReadonlyArray<string | null>;
    readonly unlockedSpellIds?: readonly string[];
    readonly wallet?: WalletData;
  };
  readonly inventory: SerializedInventoryState;
  readonly chests: readonly ChestData[];
  readonly discoveredBiomes?: readonly BiomeId[];
  readonly crafting?: CraftingStateData;
  readonly bossProgression?: WorldProgressionFlags;
  readonly exploration?: ExplorationSaveData;
  readonly dungeons?: DungeonSaveData;
  readonly npcs?: NpcSaveData;
  readonly quests?: QuestSaveData;
  readonly worldEvents?: WorldEventSaveData;
  readonly lifeSystems?: LifeSystemsSaveData;
  readonly collection?: CollectionSaveData;
  readonly playerShop?: PlayerShopState | null;
  readonly weather?: WeatherSaveData;
  readonly weatherState?: WeatherState;
  readonly activeFoodBuffs?: readonly ActiveMealBuff[];
  readonly wiring?: WiringSaveData;
  readonly turretStates?: Record<string, TurretStateEntry>;
  readonly displayStands?: Record<string, DisplayStandData>;
  readonly tutorial?: TutorialState;
  readonly lastDeathPos?: LastDeathPos | null;
  readonly dungeonVersion?: 1 | 2 | 3 | 4 | 5;
  readonly dungeonProgress?: BiomeDungeonProgressSaveData;
  readonly outerRealmsUnlocked?: boolean;
  readonly worldPlayableBounds?: WorldPlayableBounds;
  readonly devToolsUsed?: boolean;
  readonly difficulty?: GameDifficulty;
  readonly achievements?: AchievementsSaveData;
}

export interface SaveWriteResult {
  readonly data: SaveData;
  readonly sizeBytes: number;
}

export interface SaveLoadResult {
  readonly data: SaveData;
  readonly sizeBytes: number;
  readonly migratedFromVersion: number;
}

export interface RestoredWorldBundle {
  readonly world: WorldData;
  readonly result: WorldGenerationResult;
  readonly dungeonStructures: readonly DungeonStructureData[];
  readonly biomeDungeons: readonly BiomeDungeonMeta[];
  readonly dungeonVersion: 1 | 2 | 3 | 4 | 5;
  readonly dungeonWiredTiles: readonly string[];
  readonly frostExpansion: FrostExpansionResult;
  readonly lightningExpansion: LightningExpansionResult;
  readonly appliedChunks: number;
  readonly lightingTimeMs: number;
}

export class SaveManager {
  private readonly storage: SaveStorageAdapter;
  private readonly migrator: MigrationManager;

  public constructor(
    storage: SaveStorageAdapter = new IndexedDBSaveStorageAdapter(),
    migrator: MigrationManager = migrationManager
  ) {
    this.storage = storage;
    this.migrator = migrator;
  }

  public buildSaveData(input: SaveCaptureInput): SaveData {
    const slotId = input.slotId ?? DEFAULT_SAVE_SLOT_ID;
    const worldDelta = input.deltaTracker.exportEntries(input.world);
    const discoveredBiomes =
      input.discoveredBiomes && input.discoveredBiomes.length > 0
        ? Array.from(new Set(input.discoveredBiomes))
        : input.exploration && input.exploration.discoveredBiomes.length > 0
          ? Array.from(new Set(input.exploration.discoveredBiomes.map((b) => b.biomeId)))
          : (['starter_forest'] as const);

    return {
      id: slotId,
      metadata: {
        saveSchemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
        generatorVersion: input.worldResult.metadata.generatorVersion || GENERATOR_VERSION,
        worldSeed: input.worldResult.metadata.seed,
        worldSize: input.worldResult.metadata.size,
        worldName: normalizeWorldName(input.worldName ?? DEFAULT_WORLD_NAME),
        difficulty: normalizeDifficultyId(input.difficulty),
        gameVersion: GAME_VERSION,
        dungeonVersion: input.dungeonVersion ?? CURRENT_DUNGEON_VERSION,
        worldGenVersion: input.worldResult.metadata.worldGenVersion ?? WORLD_GEN_VERSION,
        savedAtIso: new Date().toISOString(),
        ...(input.devToolsUsed ? { devToolsUsed: true } : {}),
      },
      gameTime: {
        day: input.gameTime.day,
        minuteOfDay: input.gameTime.minuteOfDay,
        timePaused: input.gameTime.timePaused,
      },
      player: {
        x: Math.round(input.player.x * 100) / 100,
        y: Math.round(input.player.y * 100) / 100,
        facing: input.player.facing,
        ...(input.player.level !== undefined ? { level: input.player.level } : {}),
        ...(input.player.xp !== undefined ? { xp: input.player.xp } : {}),
        ...(input.player.unspentStatPoints !== undefined
          ? { unspentStatPoints: input.player.unspentStatPoints }
          : {}),
        ...(input.player.baseStats ? { baseStats: { ...input.player.baseStats } } : {}),
        ...(input.player.hp !== undefined ? { hp: input.player.hp } : {}),
        ...(input.player.mana !== undefined ? { mana: input.player.mana } : {}),
        ...(input.player.activeSpells !== undefined
          ? { activeSpells: normalizeActiveSpellSlots(input.player.activeSpells) }
          : {}),
        ...(input.player.unlockedSpellIds !== undefined
          ? { unlockedSpellIds: normalizeUnlockedSpellIds(input.player.unlockedSpellIds) }
          : {}),
        ...(input.player.wallet !== undefined
          ? { wallet: normalizeWallet(input.player.wallet) }
          : {}),
      },
      inventory: {
        hotbar: input.inventory.hotbar.map((s) => (s ? { ...s } : null)),
        main: input.inventory.main.map((s) => (s ? { ...s } : null)),
        ammoSlots: (input.inventory.ammoSlots ?? [null, null, null, null]).map((s) =>
          s ? { ...s } : null
        ),
        selectedIndex: input.inventory.selectedIndex,
        equipment: {
          helmet: input.inventory.equipment.helmet ? { ...input.inventory.equipment.helmet } : null,
          chest: input.inventory.equipment.chest ? { ...input.inventory.equipment.chest } : null,
          legs: input.inventory.equipment.legs ? { ...input.inventory.equipment.legs } : null,
          ring1: input.inventory.equipment.ring1 ? { ...input.inventory.equipment.ring1 } : null,
          ring2: input.inventory.equipment.ring2 ? { ...input.inventory.equipment.ring2 } : null,
          necklace: input.inventory.equipment.necklace
            ? { ...input.inventory.equipment.necklace }
            : null,
          trinket: input.inventory.equipment.trinket
            ? { ...input.inventory.equipment.trinket }
            : null,
          pet: input.inventory.equipment.pet ? { ...input.inventory.equipment.pet } : null,
          mount: input.inventory.equipment.mount ? { ...input.inventory.equipment.mount } : null,
          offhand: input.inventory.equipment.offhand
            ? { ...input.inventory.equipment.offhand }
            : null,
          backpack: input.inventory.equipment.backpack
            ? { ...input.inventory.equipment.backpack }
            : null,
          oreBag: input.inventory.equipment.oreBag
            ? { ...input.inventory.equipment.oreBag }
            : null,
          herbBag: input.inventory.equipment.herbBag
            ? { ...input.inventory.equipment.herbBag }
            : null,
        },
        ...(input.inventory.oreBagSlots
          ? {
              oreBagSlots: input.inventory.oreBagSlots.map((s) => (s ? { ...s } : null)),
            }
          : {}),
        ...(input.inventory.herbBagSlots
          ? {
              herbBagSlots: input.inventory.herbBagSlots.map((s) => (s ? { ...s } : null)),
            }
          : {}),
        ...(typeof input.inventory.oreBagAutoPickup === 'boolean'
          ? { oreBagAutoPickup: input.inventory.oreBagAutoPickup }
          : {}),
        ...(typeof input.inventory.herbBagAutoPickup === 'boolean'
          ? { herbBagAutoPickup: input.inventory.herbBagAutoPickup }
          : {}),
        linkedChestPos: input.inventory.linkedChestPos
          ? {
              x: Math.floor(input.inventory.linkedChestPos.x),
              y: Math.floor(input.inventory.linkedChestPos.y),
            }
          : null,
      },
      chests: input.chests.map((c) => ({
        ...c,
        slots: c.slots.map((s) => (s ? { ...s } : null)),
      })),
      worldDelta,
      progression: {
        discoveredBiomes,
        discoveredRegions: discoveredBiomes.length,
        ...(input.crafting
          ? {
              unlockedRecipeIds: [...input.crafting.unlockedRecipeIds],
              favoriteRecipeIds: [...input.crafting.favoriteRecipeIds],
              trackedRecipeIds: [...input.crafting.trackedRecipeIds],
              useNearbyChests: input.crafting.useNearbyChests,
              ...(input.crafting.purityPreference
                ? { purityPreference: input.crafting.purityPreference }
                : {}),
            }
          : {}),
        defeatedBossIds: input.bossProgression
          ? Array.from(new Set(input.bossProgression.defeatedBossIds)).sort()
          : [],
        worldFlags: input.bossProgression
          ? Array.from(new Set(input.bossProgression.worldFlags)).sort()
          : [],
      },
      ...(input.exploration
        ? {
            exploration: {
              fogEncoded: input.exploration.fogEncoded,
              discoveredBiomes: input.exploration.discoveredBiomes.map((b) => ({ ...b })),
              pins: input.exploration.pins.map((p) => ({ ...p })),
              waystones: input.exploration.waystones.map((w) => ({ ...w })),
            },
          }
        : {}),
      ...(input.dungeons
        ? {
            dungeons: {
              solvedPuzzleIds: Array.from(new Set(input.dungeons.solvedPuzzleIds)).sort(),
              disabledTrapKeys: Array.from(new Set(input.dungeons.disabledTrapKeys)).sort(),
              openedChestKeys: Array.from(new Set(input.dungeons.openedChestKeys)).sort(),
              defeatedGuardianIds: Array.from(new Set(input.dungeons.defeatedGuardianIds)).sort(),
              discoveredDungeonIds: Array.from(new Set(input.dungeons.discoveredDungeonIds)).sort(),
              ...(input.dungeons.clearedDungeonIds && input.dungeons.clearedDungeonIds.length > 0
                ? { clearedDungeonIds: Array.from(new Set(input.dungeons.clearedDungeonIds)).sort() }
                : {}),
              ...(input.dungeons.activatedSwitchKeys && input.dungeons.activatedSwitchKeys.length > 0
                ? {
                    activatedSwitchKeys: Array.from(
                      new Set(input.dungeons.activatedSwitchKeys)
                    ).sort(),
                  }
                : {}),
              ...(input.dungeons.activatedRuneSealKeys &&
              input.dungeons.activatedRuneSealKeys.length > 0
                ? {
                    activatedRuneSealKeys: Array.from(
                      new Set(input.dungeons.activatedRuneSealKeys)
                    ).sort(),
                  }
                : {}),
              ...(input.dungeons.openedSecretChestKeys &&
              input.dungeons.openedSecretChestKeys.length > 0
                ? {
                    openedSecretChestKeys: Array.from(
                      new Set(input.dungeons.openedSecretChestKeys)
                    ).sort(),
                  }
                : {}),
              ...(input.dungeons.unlockedTempleDoorIds &&
              input.dungeons.unlockedTempleDoorIds.length > 0
                ? {
                    unlockedTempleDoorIds: Array.from(
                      new Set(input.dungeons.unlockedTempleDoorIds)
                    ).sort(),
                  }
                : {}),
              ...(input.dungeons.openedBossChestKeys &&
              input.dungeons.openedBossChestKeys.length > 0
                ? {
                    openedBossChestKeys: Array.from(
                      new Set(input.dungeons.openedBossChestKeys)
                    ).sort(),
                  }
                : {}),
            },
          }
        : {}),
      ...(input.npcs
        ? {
            npcs: {
              houses: input.npcs.houses.map((h) => ({
                ...h,
                bounds: { ...h.bounds },
              })),
              npcs: input.npcs.npcs.map((n) => ({
                ...n,
                shopRemainingByItemId: { ...n.shopRemainingByItemId },
              })),
              lastRestockDay: Math.max(1, Math.floor(input.npcs.lastRestockDay)),
              learnedNpcRecipeIds: Array.from(new Set(input.npcs.learnedNpcRecipeIds)).sort(),
            },
          }
        : {}),
      ...(input.quests
        ? {
            quests: {
              quests: { ...input.quests.quests },
              claimedNonRepeatableIds: Array.from(
                new Set(input.quests.claimedNonRepeatableIds)
              ).sort(),
              trackedQuestIds: [...input.quests.trackedQuestIds].slice(0, 3),
            },
          }
        : {}),
      ...(input.worldEvents
        ? {
            worldEvents: {
              activeMajor: input.worldEvents.activeMajor
                ? { ...input.worldEvents.activeMajor }
                : null,
              activeMinor: input.worldEvents.activeMinor
                ? { ...input.worldEvents.activeMinor }
                : null,
              cooldownRemainingSec: { ...input.worldEvents.cooldownRemainingSec },
              travelingMerchant: {
                ...input.worldEvents.travelingMerchant,
                offers: input.worldEvents.travelingMerchant.offers.map((o) => ({ ...o })),
                remainingByItemId: { ...input.worldEvents.travelingMerchant.remainingByItemId },
              },
              visitCounter: Math.max(0, Math.floor(input.worldEvents.visitCounter)),
              totalMeteorImpacts: Math.max(0, Math.floor(input.worldEvents.totalMeteorImpacts)),
              ...(input.worldEvents.worldEventState
                ? {
                    worldEventState: {
                      ...input.worldEvents.worldEventState,
                      meteorSites: input.worldEvents.worldEventState.meteorSites.map((site) => ({
                        ...site,
                      })),
                    },
                  }
                : {}),
            },
          }
        : {}),
      ...(input.lifeSystems
        ? {
            lifeSystems: {
              crops: input.lifeSystems.crops.map((c) => ({ ...c })),
              animals: (input.lifeSystems.animals ?? []).map((a) => ({ ...a })),
              respawnTile: input.lifeSystems.respawnTile
                ? { ...input.lifeSystems.respawnTile }
                : null,
              activeMealBuff: input.lifeSystems.activeMealBuff
                ? { ...input.lifeSystems.activeMealBuff }
                : null,
              ...(input.lifeSystems.activeFoodBuffs && input.lifeSystems.activeFoodBuffs.length > 0
                ? {
                    activeFoodBuffs: normalizeActiveFoodBuffs(input.lifeSystems.activeFoodBuffs),
                  }
                : {}),
              masteries: {
                farming: { ...input.lifeSystems.masteries.farming },
                cooking: { ...input.lifeSystems.masteries.cooking },
                fishing: { ...input.lifeSystems.masteries.fishing },
                husbandry: { ...input.lifeSystems.masteries.husbandry },
                blacksmithing: { ...input.lifeSystems.masteries.blacksmithing },
              },
            },
          }
        : {}),
      ...(input.collection
        ? {
            collection: {
              discoveredIds: Array.from(new Set(input.collection.discoveredIds)).sort(),
              activeTitleId: input.collection.activeTitleId,
              pedestals: input.collection.pedestals.map((p) => ({ ...p })),
              ...(input.collection.enemyKillCounts
                ? { enemyKillCounts: { ...input.collection.enemyKillCounts } }
                : {}),
              ...(input.collection.discoveredItemIds
                ? {
                    discoveredItemIds: Array.from(
                      new Set(input.collection.discoveredItemIds)
                    ).sort(),
                  }
                : {}),
            },
          }
        : {}),
      ...(input.playerShop
        ? (() => {
            const normalizedShop = normalizePlayerShopSaveData(input.playerShop);
            return normalizedShop ? { playerShop: normalizedShop } : {};
          })()
        : {}),
      ...(input.weather
        ? { weather: normalizeWeatherSaveData(input.weather) }
        : {}),
      ...(input.weatherState
        ? { weatherState: normalizeWeatherState(input.weatherState) }
        : {}),
      ...(input.activeFoodBuffs && input.activeFoodBuffs.length > 0
        ? { activeFoodBuffs: normalizeActiveFoodBuffs(input.activeFoodBuffs) }
        : {}),
      ...(input.wiring && (input.wiring.wiredTiles.length > 0 || input.wiring.timers.length > 0)
        ? { wiring: normalizeWiringSaveData(input.wiring) }
        : {}),
      ...(input.turretStates && Object.keys(input.turretStates).length > 0
        ? { turretStates: normalizeTurretStates(input.turretStates) }
        : {}),
      ...(input.displayStands && Object.keys(input.displayStands).length > 0
        ? { displayStands: normalizeDisplayStands(input.displayStands) }
        : {}),
      ...(input.tutorial
        ? { tutorial: normalizeTutorialState(input.tutorial, { isLegacySave: false }) }
        : {}),
      ...(typeof input.outerRealmsUnlocked === 'boolean'
        ? { outerRealmsUnlocked: input.outerRealmsUnlocked }
        : {}),
      ...(input.worldPlayableBounds
        ? {
            worldPlayableBounds: {
              innerMinX: Math.max(0, Math.floor(input.worldPlayableBounds.innerMinX)),
              innerMaxX: Math.max(1, Math.floor(input.worldPlayableBounds.innerMaxX)),
            },
          }
        : {}),
      ...(input.lastDeathPos
        ? {
            lastDeathPos: {
              x: Math.floor(input.lastDeathPos.x),
              y: Math.floor(input.lastDeathPos.y),
              day: Math.max(1, Math.floor(input.lastDeathPos.day)),
            },
          }
        : {}),
      ...(input.achievements
        ? {
            achievements: normalizeAchievementsSaveData(input.achievements),
          }
        : {}),
      ...(input.dungeonProgress
        ? {
            dungeonProgress: normalizeDungeonProgress(input.dungeonProgress),
          }
        : {}),
    };
  }

  public async saveGame(input: SaveCaptureInput): Promise<SaveWriteResult> {
    const data = this.buildSaveData(input);
    const sizeBytes = measureSaveDataBytes(data);
    await this.storage.saveRecord(data.id, data);
    return { data, sizeBytes };
  }

  public async loadGame(slotId: string = DEFAULT_SAVE_SLOT_ID): Promise<SaveLoadResult | null> {
    const raw = await this.storage.loadRecord(slotId);
    if (!raw) {
      return null;
    }

    const migrated = this.migrator.migrate(raw);
    const sizeBytes = measureSaveDataBytes(migrated.data);
    return {
      data: migrated.data,
      sizeBytes,
      migratedFromVersion: migrated.migratedFromVersion,
    };
  }

  public exportBackupJson(input: SaveCaptureInput): {
    readonly json: string;
    readonly data: SaveData;
    readonly sizeBytes: number;
  } {
    const data = this.buildSaveData(input);
    const json = serializeSaveData(data);
    const sizeBytes = measureSaveDataBytes(data);
    return { json, data, sizeBytes };
  }

  public parseBackupJson(jsonText: string): ParseSaveJsonResult {
    return parseAndValidateSaveJson(jsonText, this.migrator);
  }

  public createNewWorldSlotId(nowMs: number = Date.now()): string {
    const rand = Math.floor(Math.random() * 0xffff)
      .toString(16)
      .padStart(4, '0');
    return `world_${Math.max(0, Math.floor(nowMs)).toString(36)}_${rand}`;
  }

  public summarizeSaveData(data: SaveData): WorldSlotSummary {
    const sizeBytes = measureSaveDataBytes(data);
    const defeatedBossIds = data.progression?.defeatedBossIds ?? [];
    const worldFlags = data.progression?.worldFlags ?? [];
    return {
      slotId: data.id,
      worldName: normalizeWorldName(data.metadata.worldName),
      seed: data.metadata.worldSeed,
      size: data.metadata.worldSize,
      difficulty: normalizeDifficultyId(data.metadata.difficulty),
      playerLevel: Math.max(1, Math.floor(data.player?.level ?? 1)),
      day: Math.max(1, Math.floor(data.gameTime?.day ?? 1)),
      defeatedBossCount: defeatedBossIds.length,
      storyCompleted: worldFlags.includes('main_story_completed'),
      ...(data.metadata.devToolsUsed ? { devToolsUsed: true } : {}),
      savedAtIso: data.metadata.savedAtIso,
      sizeBytes,
    };
  }

  public async listWorldSummaries(): Promise<readonly WorldSlotSummary[]> {
    const rawRecords = await this.storage.listRecords();
    const summaries: WorldSlotSummary[] = [];

    for (const raw of rawRecords) {
      try {
        const migrated = this.migrator.migrate(raw);
        summaries.push(this.summarizeSaveData(migrated.data));
      } catch (err: unknown) {
        errorLogger.capture('SaveManager.listWorldSummaries', err);
      }
    }

    summaries.sort((a, b) => {
      const timeA = Date.parse(a.savedAtIso);
      const timeB = Date.parse(b.savedAtIso);
      const safeA = Number.isFinite(timeA) ? timeA : 0;
      const safeB = Number.isFinite(timeB) ? timeB : 0;
      if (safeB !== safeA) {
        return safeB - safeA;
      }
      return a.slotId.localeCompare(b.slotId);
    });

    return summaries;
  }

  public async getMostRecentWorldSummary(): Promise<WorldSlotSummary | null> {
    const list = await this.listWorldSummaries();
    return list.length > 0 ? list[0] : null;
  }

  public async saveWorldToSlot(
    slotId: string,
    input: SaveCaptureInput
  ): Promise<SaveWriteResult> {
    return this.saveGame({
      ...input,
      slotId,
    });
  }

  public async loadWorldFromSlot(slotId: string): Promise<SaveLoadResult | null> {
    return this.loadGame(slotId);
  }

  public async deleteWorldSlot(slotId: string): Promise<void> {
    await this.storage.deleteRecord(slotId);
  }

  public async exportWorldSlotJson(slotId: string): Promise<{
    readonly json: string;
    readonly data: SaveData;
    readonly sizeBytes: number;
  } | null> {
    const loaded = await this.loadGame(slotId);
    if (!loaded) {
      return null;
    }
    const json = serializeSaveData(loaded.data);
    return {
      json,
      data: loaded.data,
      sizeBytes: loaded.sizeBytes,
    };
  }

  public async persistImportedSave(
    data: SaveData,
    slotId: string = DEFAULT_SAVE_SLOT_ID
  ): Promise<SaveWriteResult> {
    const normalized: SaveData = {
      ...data,
      id: slotId,
      metadata: {
        ...data.metadata,
        worldName: normalizeWorldName(data.metadata.worldName),
        difficulty: normalizeDifficultyId(data.metadata.difficulty),
        savedAtIso: new Date().toISOString(),
      },
    };
    const sizeBytes = measureSaveDataBytes(normalized);
    await this.storage.saveRecord(slotId, normalized);
    return { data: normalized, sizeBytes };
  }

  /**
   * Restores a complete WorldData from SaveData:
   * 1. Regenerate deterministic base world from worldSeed + worldSize
   * 2. Deterministically carve Phase 6.2 Dungeons & 4 Elemental Temples
   * 3. Apply sparse block deltas and full chunk overrides (raw / RLE)
   * 4. Run full 0..15 BFS lighting recalculation
   */
  public restoreWorldFromSave(data: SaveData): RestoredWorldBundle {
    const worldGenVersion: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 =
      data.metadata.worldGenVersion === 10
        ? 10
        : data.metadata.worldGenVersion === 9
          ? 9
          : data.metadata.worldGenVersion === 8
            ? 8
            : data.metadata.worldGenVersion === 7
              ? 7
              : data.metadata.worldGenVersion === 6
                ? 6
                : data.metadata.worldGenVersion === 5
                  ? 5
                  : data.metadata.worldGenVersion === 4
                    ? 4
                    : data.metadata.worldGenVersion === 3
                      ? 3
                      : 2;
    const { world, result } = generateWorld(
      data.metadata.worldSeed,
      data.metadata.worldSize,
      worldGenVersion
    );
    const dungeonVersion: 1 | 2 | 3 | 4 | 5 =
      data.metadata.dungeonVersion === 5
        ? 5
        : data.metadata.dungeonVersion === 4
          ? 4
          : data.metadata.dungeonVersion === 3
            ? 3
            : data.metadata.dungeonVersion === 2
              ? 2
              : 1;
    const skipTiles = extractEditedFgTilesFromWorldDelta(
      data.worldDelta,
      world.width,
      world.height
    );
    const skipColumns = new Set<number>();
    for (const tileIndex of skipTiles) {
      skipColumns.add(tileIndex % world.width);
    }
    const protectedBounds = (data.npcs?.houses ?? []).map((h) => h.bounds);
    const frostProtectedBounds: FrostProtectedBounds[] = protectedBounds.map((b) => ({
      minX: Math.max(0, b.minX - 2),
      maxX: Math.min(world.width - 1, b.maxX + 2),
      minY: Math.max(0, b.minY - 2),
      maxY: Math.min(world.height - 1, b.maxY + 2),
    }));

    let dungeonGen: ReturnType<typeof carveDungeonsIntoWorld>;
    let frostExpansion: FrostExpansionResult;
    let lightningExpansion: LightningExpansionResult;

    if (dungeonVersion === 5) {
      generateSurfaceFlora(world, result, {
        skipTiles,
        protectedBounds,
      });
      frostExpansion = applyFrostExpansion(world, result, {
        skipColumns,
        skipTiles,
        protectedBounds: frostProtectedBounds,
        dungeonStructures: [],
      });
      lightningExpansion = applyLightningExpansion(world, result, {
        skipColumns,
        skipTiles,
        protectedBounds: frostProtectedBounds,
        dungeonStructures: [],
        frostBounds: { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX },
      });
      dungeonGen = carveDungeonsIntoWorld(
        world,
        data.metadata.worldSeed,
        result.spawnTile,
        result.teleportTargets,
        5,
        result.worldPlayableBounds,
        { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX }
      );
    } else {
      dungeonGen = carveDungeonsIntoWorld(
        world,
        data.metadata.worldSeed,
        result.spawnTile,
        result.teleportTargets,
        dungeonVersion,
        result.worldPlayableBounds
      );
      generateSurfaceFlora(world, result, {
        skipTiles,
        protectedBounds,
      });
      frostExpansion = applyFrostExpansion(world, result, {
        skipColumns,
        skipTiles,
        protectedBounds: frostProtectedBounds,
        dungeonStructures: dungeonGen.structures,
      });
      lightningExpansion = applyLightningExpansion(world, result, {
        skipColumns,
        skipTiles,
        protectedBounds: frostProtectedBounds,
        dungeonStructures: dungeonGen.structures,
        frostBounds: { minX: frostExpansion.bounds.minX, maxX: frostExpansion.bounds.maxX },
      });
    }

    const appliedChunks = applyDeltaToWorld(world, data.worldDelta);
    world.syncLiquidLevelsFromBlocks();
    if (data.exploration?.fogEncoded) {
      const decodedFog = decodeFogMap(data.exploration.fogEncoded, world.fogMap.length);
      world.fogMap.set(decodedFog);
    }
    const lightingTimeMs = computeWorldLighting(world);

    const updatedResult: WorldGenerationResult = {
      ...result,
      metadata: {
        ...result.metadata,
        lightingTimeMs,
      },
      checksum: world.computeChecksum(),
    };

    return {
      world,
      result: updatedResult,
      dungeonStructures: dungeonGen.structures,
      biomeDungeons: dungeonGen.biomeDungeons ?? [],
      dungeonVersion,
      dungeonWiredTiles: dungeonGen.wiredTiles,
      frostExpansion,
      lightningExpansion,
      appliedChunks,
      lightingTimeMs,
    };
  }
}

export const saveManager = new SaveManager();
