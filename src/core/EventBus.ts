import type {
  AccessoryAbilities,
  AchievementsSaveData,
  AchievementToastPayload,
  AnimalTypeId,
  AutoSaveStatusSnapshot,
  BaseElementId,
  BiomeDungeonId,
  BiomeEnvironmentHudBadge,
  BiomeId,
  BlockLayer,
  BossStateSnapshot,
  CharacterStatKey,
  CollectionCategoryId,
  CollectionSnapshot,
  CombatStateSnapshot,
  CompanionHudSummary,
  CompassTarget,
  CraftingSnapshot,
  CropId,
  DeterminismCheckResult,
  DifficultyId,
  DummyResistanceProfileId,
  DungeonAmbushHudSnapshot,
  DungeonKind,
  DungeonSnapshot,
  ElementReactionId,
  EnchantId,
  EnemyBehaviorArchetype,
  EquipmentSlotKey,
  ExplorationSnapshot,
  ExtendedTeleportTargetKey,
  FishId,
  ForgeTab,
  GameTimeState,
  GemId,
  GraphicsQuality,
  HotbarSnapshot,
  InventorySnapshot,
  LastDeathPos,
  LifeSystemsSnapshot,
  MapPinCategory,
  NpcId,
  NpcSnapshot,
  PlayableElementId,
  PlayerShopSnapshot,
  ProfessionId,
  PurityPreference,
  QuestSnapshot,
  QuestStatus,
  Rarity,
  RecipeUnlockType,
  SaveOperationFeedback,
  SaveStorageStatus,
  SlotRef,
  StationType,
  StatusEffectId,
  TutorialState,
  WeatherType,
  WorldEventCategory,
  WorldEventId,
  WorldEventPhase,
  WorldEventSnapshot,
  WorldEventState,
  WorldGenerationResult,
  WorldLayer,
  WorldPlayableBounds,
  WorldSize,
  WorldSlotSummary,
} from '../data/types';
import type {
  AmbientId,
  AudioEngineStatus,
  MusicTrackId,
  SoundEffectId,
} from '../audio/soundLogic';
import type { ControlMode, TouchActionMode } from '../systems/touchInputLogic';
import type {
  PlaytestStagePresetId,
  PlaytestTelemetrySnapshot,
  PlaytestTeleportTarget,
  PlaytestTimeScale,
} from '../systems/playtestPresetsLogic';
import type { ChunkPoolMetrics } from '../world/ChunkPoolLogic';

export type { ControlMode, TouchActionMode };

export type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'HARDCORE_DEATH';

export type FacingDirection = 'left' | 'right';

export interface KeyBindings {
  readonly moveLeft: string;
  readonly moveRight: string;
  readonly jump: string;
  readonly pause: string;
  readonly toggleDevTools: string;
  readonly spell1: string;
  readonly spell2: string;
  readonly spell3: string;
  readonly spell4: string;
}

export interface AudioSettings {
  readonly master: number;
  readonly sfx: number;
  readonly music: number;
}

export type MinimapSize = 'small' | 'medium' | 'large';

export interface GameSettings {
  readonly keyBindings: KeyBindings;
  readonly audio: AudioSettings;
  readonly cameraZoom: number;
  readonly hudScale: number;
  readonly muted: boolean;
  readonly controlMode: ControlMode;
  readonly touchControlScale: number;
  readonly touchActionMode: TouchActionMode;
  readonly terrariaAimJoystick: boolean;
  readonly smartCursorEnabled: boolean;
  readonly graphicsQuality: GraphicsQuality;
  readonly devToolsEnabled: boolean;
  readonly enablePlaytestPlugin: boolean;
  readonly hideHelmet: boolean;
  readonly screenShake: boolean;
  readonly minimapSize: MinimapSize;
  readonly showBottomShortcutBar: boolean;
}

export type SettingsChangeScope =
  | 'keyBindings'
  | 'audio'
  | 'cameraZoom'
  | 'hudScale'
  | 'controls'
  | 'graphics'
  | 'devTools'
  | 'appearance'
  | 'reset';

export interface UISnapshot {
  readonly state: GameState;
  readonly playerX: number;
  readonly playerY: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly worldLayer: WorldLayer;
  readonly biomeId: BiomeId;
  readonly dominantElement: PlayableElementId;
  readonly velocityX: number;
  readonly velocityY: number;
  readonly grounded: boolean;
  readonly facing: FacingDirection;
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly snapshotRateHz: number;
  readonly cameraZoom: number;
  readonly lightingTimeMs: number;
  readonly lastLocalLightingMs: number;
  readonly modifiedBlocksCount: number;
  readonly modifiedChunksCount: number;
  readonly lastSaveSizeKB: number;
  readonly storagePersistStatus: SaveStorageStatus;
  readonly activeDroppedItems: number;
  readonly droppedItemPoolCapacity: number;
  readonly activeProjectiles: number;
  readonly projectilePoolCapacity: number;
  readonly activeEnemies: number;
  readonly enemyPoolCapacity: number;
  readonly activeNpcs: number;
  readonly npcPoolCapacity: number;
  readonly activeAnimals: number;
  readonly animalPoolCapacity: number;
  readonly spawnMode: 'day' | 'night';
  readonly activeBossName: string | null;
  readonly activeBossPhase: number;
  readonly defeatedBossCount: number;
  readonly activeQuestsCount: number;
  readonly completedQuestsCount: number;
  readonly activeMajorEventName: string | null;
  readonly activeMinorEventName: string | null;
  readonly gameTime: GameTimeState;
  readonly chunkMetrics: ChunkPoolMetrics;
  readonly worldName: string;
  readonly slotId: string;
  readonly difficulty: DifficultyId;
  readonly autoSave: AutoSaveStatusSnapshot;
  // Phase 8.2 Ancient Echoes & Collection Metrics
  readonly defeatedEchoCount: number;
  readonly collectionPercent: number;
  readonly pedestalCount: number;
  readonly activeTitleName: string | null;
  readonly activeTitleColor: string | null;
  // Phase 8.3 Final Polish — Audio Engine & Pooled Particles
  readonly activeParticles: number;
  readonly particlePoolCapacity: number;
  readonly ambientAtmosphereActive: boolean;
  readonly audioStatus: AudioEngineStatus;
  readonly activeMusicTrack: MusicTrackId;
  readonly activeAmbientTrack: AmbientId;
  // v1.3.0 Element Reactions & Full 16-Spell Spellbook
  readonly unlockedSpellCount: number;
  readonly totalElementReactions: number;
  // v1.4.0 Local Liquid Flow, Swimming/Breath, 7 Permanent NPCs & Enchanting
  readonly activeLiquidQueueSize: number;
  readonly breathPercent: number;
  readonly isSubmerged: boolean;
  readonly waterBreathingRemainingMs: number;
  readonly housedNpcCount: number;
  readonly totalNpcCount: number;
  readonly settlementTierLabel: string;
  // v1.5.0 Player Shop & Release Performance Mode
  readonly graphicsQuality: GraphicsQuality;
  readonly playerShopVaultCopper: number;
  readonly playerShopListingCount: number;
  // v1.7.0 Multi-Frame Animations, 6-Biome Parallax & Dynamic Natural Weather
  readonly naturalWeather: WeatherType;
  readonly effectiveWeather: WeatherType;
  readonly playerAnimFrame: string;
  readonly parallaxBiomeSummary: string;
  // v1.8.0 CombatVfxPool Telemetry
  readonly activeCombatVfx: number;
  readonly combatVfxPoolCapacity: number;
  // v1.9.0 Mechanical Wiring Telemetry
  readonly wiredTileCount: number;
  readonly activeTimerCount: number;
  readonly wireViewEnabled: boolean;
  // v2.1.0 / v2.6.0 / v4.4.0 Multi-Floor, Mystery & Biome Dungeon Telemetry
  readonly dungeonVersion: 1 | 2 | 3 | 4 | 5;
  readonly solvedDungeonPuzzleCount: number;
  readonly clearedDungeonCount: number;
  readonly activeDungeonAmbush: DungeonAmbushHudSnapshot | null;
  // v2.4.0 Spawn Pacing & Safe-Zone Telemetry
  readonly maxActiveEnemies: number;
  readonly activeEliteEnemies: number;
  readonly spawnCooldownSec: number;
  readonly inSafeZone: boolean;
  readonly safeZoneReason: 'none' | 'spawn_day' | 'spawn_night' | 'npc_town';
  // v2.5.0 / v2.6.0 / v3.9.0 / v4.2.0 / v4.3.0 / v4.4.0 World Gen Telemetry
  readonly worldGenVersion: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  readonly undergroundCabinCount: number;
  // v4.2.0 Hardmode Outer Realms Boundary State
  readonly outerRealmsUnlocked: boolean;
  readonly worldPlayableBounds: WorldPlayableBounds;
  // v2.5.1 Terraria Smart Cursor State
  readonly smartCursorEnabled: boolean;
  // v2.7.0 Active Accessory Abilities Snapshot
  readonly accessoryAbilities: AccessoryAbilities;
  // v3.3.0 Companions (Pets) & Mounts Snapshot
  readonly companion: CompanionHudSummary;
  // v3.4.0 Summoner Minion Pool Telemetry
  readonly activeMinions: number;
  readonly minionPoolCapacity: number;
  // v3.4.2 Interactive Skippable & Replayable Tutorial State
  readonly tutorial: TutorialState;
  // v3.5.0 Dynamic World Events, Invasions & Safe Meteor Craters
  readonly worldEventState: WorldEventState;
  // v3.6.0 Base Defense Turrets & Display Stands Telemetry
  readonly activeTurretCount: number;
  readonly displayStandCount: number;
  // v3.6.2 Last Death Map Marker
  readonly lastDeathPos: LastDeathPos | null;
  // v3.8.0 World Seed & 24 Achievements System
  readonly worldSeed: number;
  readonly achievements: AchievementsSaveData;
  readonly achievementToast: AchievementToastPayload | null;
  // v4.5.0 Biome Environmental Mechanics HUD Badge
  readonly biomeEnvironmentBadge?: BiomeEnvironmentHudBadge | null;
  // v4.6.1 Optional Playtest & Auto-Test Plugin Telemetry (null/omitted when plugin is OFF)
  readonly playtest?: PlaytestTelemetrySnapshot | null;
}

export type UICommandPayload =
  | { readonly type: 'HOTBAR_SELECT'; readonly index: number }
  | { readonly type: 'SMART_CURSOR_TOGGLE'; readonly enabled?: boolean }
  | {
      readonly type: 'DEV_GIVE_ITEM';
      readonly itemId: string;
      readonly count: number;
      readonly rarity?: Rarity;
    }
  | { readonly type: 'DEV_CLEAR_HOTBAR' }
  | { readonly type: 'DEV_GIVE_EQUIPMENT_SET' }
  | { readonly type: 'DEV_GIVE_PICKAXE_KEY_KIT' }
  | { readonly type: 'DEV_GIVE_BIOME_WOOD_KIT' }
  | { readonly type: 'DEV_GIVE_ACCESSORY_KIT' }
  | { readonly type: 'DEV_GIVE_QUALITY_PURITY_KIT' }
  | { readonly type: 'DEV_GIVE_ARMOR_SHOWCASE_KIT' }
  | { readonly type: 'DEV_GIVE_STATION_SHOWCASE_KIT' }
  | { readonly type: 'DEV_SPAWN_SHOWCASE_CREATURES' }
  | { readonly type: 'DEV_TOGGLE_OUTER_REALMS_BARRIER' }
  | { readonly type: 'DEV_TELEPORT_OUTER_BOUNDARY'; readonly side: 'left' | 'right' }
  | { readonly type: 'PLAYTEST_APPLY_STAGE_PRESET'; readonly presetId: PlaytestStagePresetId }
  | { readonly type: 'PLAYTEST_SET_NOCLIP'; readonly enabled: boolean }
  | { readonly type: 'PLAYTEST_SET_GOD_MODE'; readonly enabled: boolean }
  | { readonly type: 'PLAYTEST_SET_TIME_SCALE'; readonly scale: PlaytestTimeScale }
  | { readonly type: 'PLAYTEST_SET_AUTO_BOT'; readonly enabled: boolean }
  | { readonly type: 'PLAYTEST_TELEPORT'; readonly target: PlaytestTeleportTarget }
  | {
      readonly type: 'PLAYTEST_SUMMON_AND_FIGHT';
      readonly kind: 'boss' | 'miniboss' | 'archetype';
      readonly targetId: string;
      readonly enableBot: boolean;
    }
  | { readonly type: 'PLAYTEST_CLEAR_ACTIVE_BOSS' }
  | { readonly type: 'PLAYTEST_RESET_TELEMETRY' }
  | { readonly type: 'INVENTORY_TOGGLE' }
  | { readonly type: 'INVENTORY_CLOSE' }
  | { readonly type: 'INVENTORY_MOVE_OR_SWAP'; readonly from: SlotRef; readonly to: SlotRef }
  | { readonly type: 'INVENTORY_SPLIT_STACK'; readonly ref: SlotRef }
  | { readonly type: 'INVENTORY_SORT' }
  | {
      readonly type: 'INVENTORY_QUICK_TRANSFER';
      readonly container: 'hotbar' | 'main' | 'ammo' | 'oreBag' | 'herbBag';
      readonly index: number;
    }
  | {
      readonly type: 'INVENTORY_USE_SLOT';
      readonly container: 'hotbar' | 'main';
      readonly index: number;
    }
  | {
      readonly type: 'INVENTORY_EQUIP';
      readonly container: 'hotbar' | 'main';
      readonly index: number;
      readonly slotKey?: EquipmentSlotKey;
    }
  | { readonly type: 'INVENTORY_UNEQUIP'; readonly slotKey: EquipmentSlotKey }
  | { readonly type: 'INVENTORY_TRASH_SLOT'; readonly ref: SlotRef }
  | { readonly type: 'INVENTORY_RESTORE_TRASH'; readonly targetRef?: SlotRef }
  | {
      readonly type: 'CHEST_QUICK_TRANSFER';
      readonly sourceContainer: 'hotbar' | 'main' | 'oreBag' | 'herbBag' | 'chest';
      readonly index: number;
      readonly chestKey: string;
    }
  | { readonly type: 'CHEST_QUICK_STACK'; readonly chestKey: string }
  | { readonly type: 'CHEST_SORT'; readonly chestKey: string }
  | { readonly type: 'CHEST_UPGRADE'; readonly chestKey: string }
  | { readonly type: 'SAVE_GAME' }
  | { readonly type: 'LOAD_GAME' }
  | { readonly type: 'EXPORT_SAVE_JSON' }
  | { readonly type: 'IMPORT_SAVE_JSON'; readonly jsonText: string }
  | {
      readonly type: 'CRAFTING_TOGGLE';
      readonly stationFilter?: StationType | 'all' | 'hand';
    }
  | { readonly type: 'CRAFTING_CLOSE' }
  | { readonly type: 'CRAFT_RECIPE'; readonly recipeId: string; readonly quantity: number }
  | { readonly type: 'CRAFTING_TOGGLE_FAVORITE'; readonly recipeId: string }
  | { readonly type: 'CRAFTING_TOGGLE_TRACK'; readonly recipeId: string }
  | { readonly type: 'CRAFTING_SET_NEARBY_CHESTS'; readonly enabled: boolean }
  | { readonly type: 'CRAFTING_SET_PURITY_PREFERENCE'; readonly preference: PurityPreference }
  | {
      readonly type: 'NPC_REFORGE_ITEM';
      readonly targetRef: SlotRef;
      readonly catalystPurity: 'none' | 'pure' | 'flawless';
    }
  | {
      readonly type: 'DEV_GIVE_CRAFTING_PACK';
      readonly pack: 'wood_herbs' | 'ores' | 'fire_crystals' | 'all_stations';
    }
  | { readonly type: 'DEV_UNLOCK_SPECIAL_RECIPES' }
  | { readonly type: 'STAT_ALLOCATE'; readonly stat: CharacterStatKey }
  | { readonly type: 'DEV_GIVE_COMBAT_KIT' }
  | { readonly type: 'DEV_GRANT_XP'; readonly amount: number }
  | { readonly type: 'DEV_SUMMON_DUMMY' }
  | { readonly type: 'DEV_DUMMY_TEST_HIT'; readonly damage: number }
  | { readonly type: 'DEV_REFILL_VITALS' }
  | { readonly type: 'CAST_SPELL_SLOT'; readonly slotIndex: number }
  | { readonly type: 'DEV_SET_DUMMY_PROFILE'; readonly profileId: DummyResistanceProfileId }
  | { readonly type: 'DEV_APPLY_PLAYER_STATUS'; readonly statusId: StatusEffectId }
  | { readonly type: 'DEV_GIVE_POTIONS' }
  | { readonly type: 'DEV_RESET_SPELL_COOLDOWNS' }
  | { readonly type: 'PLAYER_RESPAWN' }
  | {
      readonly type: 'DEV_SPAWN_ENEMY';
      readonly enemyId: string;
      readonly isElite: boolean;
    }
  | { readonly type: 'DEV_CLEAR_ENEMIES' }
  | { readonly type: 'DEV_TOGGLE_AUTO_SPAWN' }
  | { readonly type: 'DEV_TOGGLE_GOD_MODE' }
  | { readonly type: 'DEV_GIVE_COPPER'; readonly amount: number }
  | { readonly type: 'DEV_SUMMON_BOSS'; readonly bossId: string }
  | { readonly type: 'DEV_GIVE_BOSS_SUMMON_KIT' }
  | { readonly type: 'DEV_GIVE_ELEMENTAL_SEALS' }
  | { readonly type: 'DEV_GIVE_ELEMENTAL_CORES' }
  | { readonly type: 'DEV_GIVE_BALANCE_SEAL' }
  | { readonly type: 'DEV_SET_BOSS_HP_RATIO'; readonly ratio: number }
  | { readonly type: 'DEV_BOSS_NEXT_PHASE' }
  | { readonly type: 'DEV_DEFEAT_ACTIVE_BOSS' }
  | { readonly type: 'DEV_RESET_BOSS_PROGRESSION' }
  | { readonly type: 'MAP_TOGGLE' }
  | { readonly type: 'MAP_CLOSE' }
  | {
      readonly type: 'MAP_ADD_PIN';
      readonly name: string;
      readonly note: string;
      readonly category: MapPinCategory;
      readonly tileX: number;
      readonly tileY: number;
    }
  | {
      readonly type: 'MAP_UPDATE_PIN';
      readonly id: string;
      readonly name?: string;
      readonly note?: string;
      readonly category?: MapPinCategory;
    }
  | { readonly type: 'MAP_REMOVE_PIN'; readonly id: string }
  | { readonly type: 'MAP_RENAME_WAYSTONE'; readonly id: string; readonly name: string }
  | { readonly type: 'MAP_SET_COMPASS'; readonly target: CompassTarget | null }
  | { readonly type: 'MAP_FAST_TRAVEL'; readonly waystoneId: string }
  | { readonly type: 'MAP_CLEAR_DEATH_MARKER' }
  | { readonly type: 'DEV_REVEAL_ALL_MAP' }
  | { readonly type: 'DEV_RESET_FOG' }
  | { readonly type: 'DEV_GIVE_WAYSTONES'; readonly count: number }
  | { readonly type: 'DEV_ADD_SAMPLE_PIN' }
  | { readonly type: 'DEV_TELEPORT_DUNGEON'; readonly kind: DungeonKind }
  | { readonly type: 'DEV_TELEPORT_NEAREST_DUNGEON' }
  | { readonly type: 'DEV_TELEPORT_NEAREST_CABIN' }
  | { readonly type: 'DEV_GIVE_DUNGEON_KIT' }
  | { readonly type: 'DEV_SOLVE_NEARBY_PUZZLE' }
  | { readonly type: 'DEV_GIVE_TRAP_PACK' }
  | { readonly type: 'NPC_MODAL_TOGGLE' }
  | { readonly type: 'NPC_MODAL_OPEN'; readonly npcId?: NpcId }
  | { readonly type: 'NPC_MODAL_CLOSE' }
  | { readonly type: 'NPC_SELECT'; readonly npcId: NpcId }
  | { readonly type: 'HOUSING_CHECK_CURRENT' }
  | { readonly type: 'NPC_ASSIGN_HOUSE'; readonly npcId: NpcId; readonly roomId: string }
  | { readonly type: 'NPC_UNASSIGN_HOUSE'; readonly npcId: NpcId }
  | {
      readonly type: 'SHOP_BUY_ITEM';
      readonly npcId: NpcId;
      readonly itemId: string;
      readonly quantity: number;
    }
  | {
      readonly type: 'SHOP_SELL_SLOT';
      readonly npcId: NpcId;
      readonly container: 'hotbar' | 'main';
      readonly slotIndex: number;
      readonly quantity: number;
    }
  | { readonly type: 'NPC_LEARN_RECIPE'; readonly npcId: NpcId; readonly recipeId: string }
  | { readonly type: 'DEV_BUILD_SAMPLE_HOUSE' }
  | { readonly type: 'DEV_HOUSE_ALL_NPCS' }
  | { readonly type: 'DEV_RESTOCK_SHOPS' }
  | { readonly type: 'QUEST_TOGGLE' }
  | { readonly type: 'QUEST_CLOSE' }
  | { readonly type: 'QUEST_ACCEPT'; readonly questId: string }
  | { readonly type: 'QUEST_CLAIM_REWARD'; readonly questId: string }
  | { readonly type: 'QUEST_TOGGLE_TRACK'; readonly questId: string }
  | {
      readonly type: 'DEV_TRIGGER_WORLD_EVENT';
      readonly eventId: WorldEventId;
      readonly stormElement?: BaseElementId;
    }
  | { readonly type: 'DEV_END_WORLD_EVENTS' }
  | { readonly type: 'DEV_COMPLETE_ACTIVE_QUESTS' }
  | { readonly type: 'DEV_GIVE_METEOR_ORE'; readonly count: number }
  | { readonly type: 'DEV_GIVE_FARMING_KIT' }
  | { readonly type: 'DEV_MATURE_ALL_CROPS' }
  | { readonly type: 'DEV_GRANT_PROFESSION_XP'; readonly amount: number }
  | { readonly type: 'DEV_GIVE_HUSBANDRY_FISHING_KIT' }
  | { readonly type: 'DEV_CREATE_TEST_POND' }
  | { readonly type: 'DEV_PREPARE_ANIMAL_PRODUCTS' }
  | { readonly type: 'DEV_FORCE_FISHING_BITE' }
  | {
      readonly type: 'WORLD_CREATE';
      readonly worldName: string;
      readonly seed: number;
      readonly size: WorldSize;
      readonly difficulty: DifficultyId;
    }
  | { readonly type: 'WORLD_LOAD_SLOT'; readonly slotId: string }
  | { readonly type: 'WORLD_CONTINUE_OR_QUICKSTART' }
  | { readonly type: 'WORLD_DELETE_SLOT'; readonly slotId: string }
  | { readonly type: 'WORLD_EXPORT_SLOT_JSON'; readonly slotId: string }
  | { readonly type: 'WORLD_IMPORT_NEW_SLOT'; readonly jsonText: string }
  | { readonly type: 'WORLD_RETURN_TO_MENU'; readonly skipSave?: boolean }
  | { readonly type: 'WORLD_REFRESH_LIST' }
  | { readonly type: 'AUTO_SAVE_NOW' }
  // Phase 8.2 Ancient Echoes & Collection Commands (v3.2.0 Kadim Kodeks Merkezi)
  | { readonly type: 'COLLECTION_TOGGLE' }
  | { readonly type: 'COLLECTION_CLOSE' }
  | {
      readonly type: 'CODEX_OPEN';
      readonly tab?: 'inspect' | 'encyclopedia' | 'bestiary' | 'museum';
      readonly itemId?: string | null;
    }
  | { readonly type: 'COLLECTION_SET_TITLE'; readonly titleId: string | null }
  | { readonly type: 'DEV_GIVE_ECHO_KIT' }
  | { readonly type: 'DEV_UNLOCK_ANCIENT_ECHOES' }
  | { readonly type: 'DEV_GIVE_ECHO_SHARDS'; readonly count: number }
  | { readonly type: 'DEV_ADD_SAMPLE_COLLECTION' }
  | { readonly type: 'DEV_APPLY_CODEX_TEST_PROGRESS' }
  | { readonly type: 'DEV_UNLOCK_ALL_CODEX' }
  // Phase 8.3 Final Polish — Audio & Particle Test Commands
  | { readonly type: 'DEV_TEST_SFX'; readonly sfxId?: SoundEffectId }
  | { readonly type: 'DEV_TEST_PARTICLES' }
  // v1.0.1 Natural Trees & Surface Flora DevTools Commands
  | { readonly type: 'DEV_GIVE_SAPLINGS_AND_AXE' }
  | { readonly type: 'DEV_GROW_ALL_SAPLINGS' }
  // v1.2.0 Vertical Mobility DevTools Command
  | { readonly type: 'DEV_GIVE_MOBILITY_KIT' }
  // v1.3.0 Spellbook, Element Reactions & 5 New Weapon Archetypes
  | { readonly type: 'SPELLBOOK_TOGGLE' }
  | { readonly type: 'SPELLBOOK_CLOSE' }
  | {
      readonly type: 'SPELL_EQUIP_SLOT';
      readonly slotIndex: 0 | 1 | 2 | 3;
      readonly spellId: string;
    }
  | { readonly type: 'DEV_GIVE_V130_WEAPONS' }
  | { readonly type: 'DEV_UNLOCK_ALL_SPELLS' }
  | { readonly type: 'DEV_APPLY_DUMMY_WET' }
  // v1.4.0 Liquid, Swimming, 4 New NPCs & Enchanting Table Commands
  | { readonly type: 'ENCHANT_CLOSE' }
  | {
      readonly type: 'ENCHANT_APPLY';
      readonly targetRef: SlotRef;
      readonly enchantId: EnchantId;
    }
  | { readonly type: 'DEV_GIVE_V140_KIT' }
  | { readonly type: 'DEV_HOUSE_ALL_7_NPCS' }
  // v1.5.0 Player Shop & Fantasy Animals Commands
  | { readonly type: 'PLAYER_SHOP_CLOSE' }
  | { readonly type: 'PLAYER_SHOP_SET_NAME'; readonly shopName: string }
  | { readonly type: 'PLAYER_SHOP_TOGGLE_OPEN'; readonly isOpen: boolean }
  | {
      readonly type: 'PLAYER_SHOP_LIST_FROM_SLOT';
      readonly container: 'hotbar' | 'main';
      readonly slotIndex: number;
      readonly quantity?: number;
      readonly unitPriceCopper?: number;
    }
  | {
      readonly type: 'PLAYER_SHOP_UPDATE_PRICE';
      readonly listingSlotIndex: number;
      readonly unitPriceCopper: number;
    }
  | {
      readonly type: 'PLAYER_SHOP_REMOVE_LISTING';
      readonly listingSlotIndex: number;
    }
  | { readonly type: 'PLAYER_SHOP_COLLECT_VAULT' }
  | { readonly type: 'DEV_GIVE_V150_KIT' }
  | { readonly type: 'DEV_TRIGGER_SHOP_VISIT' }
  // v1.6.0 & v1.6.1 5th Element: Frost Commands
  | { readonly type: 'DEV_GIVE_V160_FROST_KIT' }
  | { readonly type: 'DEV_GIVE_FROST_SEAL' }
  // v1.7.0 Natural Weather DevTools Command
  | { readonly type: 'DEV_SET_WEATHER'; readonly weather: WeatherType }
  // v1.8.0 & v1.8.1 6th Element: Lightning, Storm Titan & VFX DevTools Commands
  | { readonly type: 'DEV_GIVE_V180_LIGHTNING_KIT' }
  | { readonly type: 'DEV_GIVE_STORM_SEAL' }
  // v1.9.0 Mechanical Workbench, Wiring & Circuit Commands
  | { readonly type: 'WIRE_VIEW_TOGGLE'; readonly enabled?: boolean }
  | { readonly type: 'DEV_GIVE_V190_MECH_KIT' }
  | { readonly type: 'DEV_BUILD_SAMPLE_CIRCUIT' }
  // v2.0.0 Jewelcrafting, Gem Socketing & Ancient Forge (+1..+5) Commands
  | { readonly type: 'FORGE_CLOSE' }
  | {
      readonly type: 'FORGE_SOCKET_GEM';
      readonly targetRef: SlotRef;
      readonly gemId: GemId;
    }
  | {
      readonly type: 'FORGE_UNSOCKET_GEM';
      readonly targetRef: SlotRef;
      readonly gemIndex: number;
    }
  | {
      readonly type: 'FORGE_UPGRADE_ITEM';
      readonly targetRef: SlotRef;
    }
  | { readonly type: 'FORGE_OPEN_GEM_RECIPES' }
  | { readonly type: 'DEV_GIVE_V200_KIT' }
  // v2.2.0 Volumetric Liquid Physics & Terraria Scale Commands
  | { readonly type: 'DEV_CREATE_STEPPED_LIQUID_POOL' }
  // v3.0.0 Staff Catalyst & Grimoire DevTools Command
  | { readonly type: 'DEV_GIVE_MAGIC_GEAR_KIT' }
  // v3.3.0 Companions (Pets) & Mounts Commands
  | { readonly type: 'MOUNT_TOGGLE' }
  | { readonly type: 'DEV_GIVE_COMPANION_MOUNT_KIT' }
  // v3.4.0 Combat Variety (Combo, Boomerangs, Yoyos, Summoner Minions, Special Arrows)
  | { readonly type: 'RECALL_ALL_MINIONS' }
  | { readonly type: 'DEV_GIVE_COMBAT_VARIETY_KIT' }
  // v3.4.2 Complete 3/3 Armor Sets & Interactive Tutorial Commands
  | { readonly type: 'TUTORIAL_SKIP_STEP' }
  | { readonly type: 'TUTORIAL_SKIP_ALL' }
  | { readonly type: 'TUTORIAL_RESTART' }
  | { readonly type: 'DEV_GIVE_V342_ARMOR_SETS_KIT' }
  | { readonly type: 'DEV_RESET_TUTORIAL' }
  // v3.5.0 Dynamic World Events, Invasions & Safe Meteor Impacts
  | { readonly type: 'DEV_START_BLOOD_MOON' }
  | { readonly type: 'DEV_START_ELEMENTAL_INVASION' }
  | { readonly type: 'DEV_DROP_SAFE_METEOR' }
  | { readonly type: 'DEV_END_V350_EVENT' }
  | { readonly type: 'DEV_GIVE_V350_EVENT_KIT' }
  // v3.6.0 Base Defense Turrets, NPC Happiness & Display Stands
  | { readonly type: 'DEV_GIVE_V360_BASE_DEFENSE_KIT' }
  // v3.7.1 Backpacks, Auto-Pickup Ore/Herb Pouches & Dimensional Linked Chest Bag
  | { readonly type: 'BAG_TOGGLE_AUTO_PICKUP'; readonly pouch: 'oreBag' | 'herbBag' }
  | { readonly type: 'BAG_QUICK_TRANSFER_TO_POUCH'; readonly pouch: 'oreBag' | 'herbBag' }
  | { readonly type: 'BAG_SORT_POUCH'; readonly pouch: 'oreBag' | 'herbBag' }
  | { readonly type: 'LINKED_CHEST_OPEN' }
  | { readonly type: 'DEV_GIVE_V371_BAG_KIT' }
  // v3.7.2 Lively Caves & Natural Geology Blocks
  | { readonly type: 'DEV_TEST_CAVE_ENEMIES' }
  | { readonly type: 'DEV_GIVE_NATURAL_BLOCKS_KIT' }
  // v3.8.0 Expert Mode Boss Accessories Test Kit
  | { readonly type: 'DEV_GIVE_EXPERT_ACCESSORY_KIT' }
  // v3.9.0 Sky Islands, Dynamic Weather & Active Fishing Test Kit
  | { readonly type: 'DEV_GIVE_V390_SKY_FISHING_KIT' }
  // v4.1.0 16 Monster Signature Drops Test Kit
  | { readonly type: 'DEV_GIVE_SIGNATURE_DROPS_KIT' }
  // v4.2.1 Outer Realm Bosses (Void Eye & Crimson Pharaoh) Rewards Test Kit
  | { readonly type: 'DEV_GIVE_OUTER_BOSS_REWARDS_KIT' }
  // v4.3.0 Deep Abyss Teleport & Equipment Kit Commands
  | { readonly type: 'DEV_TELEPORT_DEEP_ABYSS'; readonly tier: 'inner' | 'outer' }
  | { readonly type: 'DEV_GIVE_ABYSS_KIT' }
  // v4.4.0 Procedural Biome Dungeons DevTools Commands
  | { readonly type: 'DEV_TELEPORT_BIOME_DUNGEON'; readonly dungeonId: BiomeDungeonId }
  | { readonly type: 'DEV_GIVE_BIOME_DUNGEON_KIT' }
  | { readonly type: 'DEV_UNLOCK_ALL_BIOME_DUNGEONS' }
  // v4.5.0 Monster AI Archetypes & Biome Potions DevTools Commands
  | { readonly type: 'DEV_SPAWN_AI_TEST_ENEMY'; readonly archetype: EnemyBehaviorArchetype }
  | { readonly type: 'DEV_GIVE_V450_KIT' };

export interface AppEventMap {
  'game:stateChanged': {
    readonly previous: GameState;
    readonly current: GameState;
  };
  'game:requestState': {
    readonly next: GameState;
  };
  'game:togglePause': undefined;
  'game:resetPlayer': undefined;
  'ui:snapshot': UISnapshot;
  'ui:modalChanged': {
    readonly inventoryOpen: boolean;
    readonly activeChestKey: string | null;
    readonly craftingOpen: boolean;
    readonly craftingStationFilter: StationType | 'all' | 'hand';
    readonly mapOpen: boolean;
    readonly npcOpen: boolean;
    readonly activeNpcId: NpcId;
    readonly questOpen: boolean;
    readonly collectionOpen: boolean;
    readonly collectionInitialTab?: 'inspect' | 'encyclopedia' | 'bestiary' | 'museum';
    readonly collectionInitialItemId?: string | null;
    readonly spellbookOpen: boolean;
    readonly enchantOpen: boolean;
    readonly playerShopOpen: boolean;
    readonly forgeOpen: boolean;
    readonly forgeInitialTab: ForgeTab;
  };
  'hud:notice': {
    readonly message: string;
    readonly tone: 'info' | 'warning' | 'success' | 'error';
  };
  'save:feedback': SaveOperationFeedback & {
    readonly sizeBytes?: number;
  };
  'settings:changed': {
    readonly settings: GameSettings;
    readonly scope: SettingsChangeScope;
  };
  'devtools:toggle': undefined;
  'world:generated': {
    readonly result: WorldGenerationResult;
  };
  'world:loaded': {
    readonly result: WorldGenerationResult;
  };
  'world:requestGenerate': {
    readonly seed: number;
    readonly size: WorldSize;
  };
  'world:determinismChecked': DeterminismCheckResult;
  'world:requestVerifyDeterminism': undefined;
  'world:teleport': {
    readonly target: ExtendedTeleportTargetKey;
  };
  'time:tick': {
    readonly time: GameTimeState;
    readonly immediate: boolean;
  };
  DAY_CHANGED: {
    readonly previousDay: number;
    readonly day: number;
  };
  'time:setMinute': {
    readonly minuteOfDay: number;
  };
  'time:togglePause': undefined;
  BLOCK_CHANGED: {
    readonly x: number;
    readonly y: number;
    readonly oldId: number;
    readonly newId: number;
    readonly layer: BlockLayer;
  };
  BLOCK_MINED: {
    readonly x: number;
    readonly y: number;
    readonly blockId: number;
    readonly layer: BlockLayer;
  };
  ITEM_COLLECTED: {
    readonly itemId: string;
    readonly count: number;
    readonly rarity: Rarity;
  };
  QUEST_MILESTONE: {
    readonly milestoneId:
      | 'full_armor_set'
      | 'reforge_or_socket'
      | 'tinker_accessory'
      | 'grimoire_spell_kill'
      | 'mount_summoned'
      | 'codex_15_items'
      | 'bestiary_tier2'
      | 'blood_moon_survived'
      | 'invasion_defeated'
      | 'turret_placed'
      | 'turret_hit_enemy'
      | 'npc_happy_reached';
    readonly count?: number;
  };
  'chest:openRequested': {
    readonly x: number;
    readonly y: number;
  };
  'linkedChest:bindRequested': {
    readonly x: number;
    readonly y: number;
  };
  'linkedChest:openRequested': Record<string, never>;
  'station:openRequested': {
    readonly x: number;
    readonly y: number;
    readonly stationType: StationType;
  };
  'consumable:useRequested': {
    readonly itemId: string;
  };
  'altar:interactRequested': {
    readonly x: number;
    readonly y: number;
    readonly blockId: number;
  };
  'waystone:interactRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:runeInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:chestInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:templeDoorInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:bossChestInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:sealGateInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'dungeon:miniBossAltarInteractRequested': {
    readonly x: number;
    readonly y: number;
  };
  'door:toggleRequested': {
    readonly x: number;
    readonly y: number;
  };
  'turret:toggleRequested': {
    readonly x: number;
    readonly y: number;
  };
  'displayStand:interactRequested': {
    readonly x: number;
    readonly y: number;
    readonly blockId: number;
  };
  'wire:placeRequested': {
    readonly x: number;
    readonly y: number;
  };
  'wire:cutRequested': {
    readonly x: number;
    readonly y: number;
  };
  'lever:toggleRequested': {
    readonly x: number;
    readonly y: number;
  };
  'timer:cycleRequested': {
    readonly x: number;
    readonly y: number;
  };
  'bed:interactRequested': {
    readonly x: number;
    readonly y: number;
  };
  'farming:toolInteractRequested': {
    readonly x: number;
    readonly y: number;
    readonly itemId: string;
  };
  'farming:harvestRequested': {
    readonly x: number;
    readonly y: number;
  };
  'npc:interactRequested': {
    readonly npcId: NpcId;
  };
  ACHIEVEMENT_UNLOCKED: AchievementToastPayload;
  RECIPE_UNLOCKED: {
    readonly recipeId: string;
    readonly outputItemId: string;
    readonly unlockType: RecipeUnlockType;
  };
  ITEM_CRAFTED: {
    readonly recipeId: string;
    readonly outputItemId: string;
    readonly count: number;
    readonly rarity: Rarity;
  };
  UI_COMMAND: UICommandPayload;
  'inventory:changed': {
    readonly hotbar: HotbarSnapshot;
    readonly inventory: InventorySnapshot;
  };
  'crafting:changed': CraftingSnapshot;
  'combat:changed': CombatStateSnapshot;
  PLAYER_LEVEL_UP: {
    readonly previousLevel: number;
    readonly newLevel: number;
    readonly unspentStatPoints: number;
  };
  ENEMY_KILLED: {
    readonly enemyId: string;
    readonly enemyName: string;
    readonly isElite: boolean;
    readonly xpAwarded: number;
    readonly copperAwarded: number;
    readonly ancientTokensAwarded: number;
    readonly droppedItemCount: number;
  };
  PLAYER_DIED: {
    readonly killedBy: string;
    readonly lostCopper: number;
    readonly remainingCopper: number;
  };
  'boss:changed': BossStateSnapshot;
  BOSS_SUMMONED: {
    readonly bossId: string;
    readonly bossName: string;
    readonly tileX: number;
    readonly tileY: number;
  };
  BOSS_PHASE_CHANGED: {
    readonly bossId: string;
    readonly bossName: string;
    readonly previousPhase: number;
    readonly newPhase: number;
    readonly phaseName: string;
  };
  BOSS_DEFEATED: {
    readonly bossId: string;
    readonly bossName: string;
    readonly firstKill: boolean;
    readonly unlockFlags: readonly string[];
    readonly xpAwarded: number;
    readonly copperAwarded: number;
    readonly ancientTokensAwarded: number;
  };
  BOSS_DESPAWNED: {
    readonly bossId: string;
    readonly bossName: string;
    readonly reason: 'player_dead' | 'out_of_range' | 'world_reset';
  };
  STORY_COMPLETED: {
    readonly bossId: string;
    readonly bossName: string;
    readonly unlockFlags: readonly string[];
    readonly defeatedBossIds: readonly string[];
  };
  BIOME_ENTERED: {
    readonly biomeId: BiomeId;
    readonly biomeName: string;
    readonly dominantElement: PlayableElementId;
    readonly tileX: number;
    readonly tileY: number;
    readonly xpAwarded: number;
  };
  'exploration:changed': ExplorationSnapshot;
  'dungeon:changed': DungeonSnapshot;
  'npc:changed': NpcSnapshot;
  NPC_MOVED_IN: {
    readonly npcId: NpcId;
    readonly npcName: string;
    readonly roomId: string;
    readonly homeTileX: number;
    readonly homeTileY: number;
  };
  BLOCK_PLACED: {
    readonly x: number;
    readonly y: number;
    readonly blockId: number;
    readonly layer: BlockLayer;
  };
  DUNGEON_DISCOVERED: {
    readonly dungeonId: string;
    readonly dungeonName: string;
    readonly discoveredCount: number;
  };
  NPC_INTERACTED: {
    readonly npcId: NpcId;
  };
  QUEST_UPDATED: {
    readonly questId: string;
    readonly status: QuestStatus;
  };
  QUEST_COMPLETED: {
    readonly questId: string;
    readonly title: string;
  };
  QUEST_REWARD_CLAIMED: {
    readonly questId: string;
    readonly title: string;
    readonly xp: number;
    readonly copper: number;
    readonly ancientTokens: number;
  };
  'quests:changed': QuestSnapshot;
  EVENT_STARTED: {
    readonly eventId: WorldEventId;
    readonly name: string;
    readonly category: WorldEventCategory;
    readonly phase: WorldEventPhase;
    readonly stormElement?: BaseElementId;
  };
  EVENT_ENDED: {
    readonly eventId: WorldEventId;
    readonly name: string;
    readonly category: WorldEventCategory;
    readonly reason?: 'completed' | 'cancelled';
  };
  'worldEvents:changed': WorldEventSnapshot;
  CROP_HARVESTED: {
    readonly cropId: CropId;
    readonly cropName: string;
    readonly tileX: number;
    readonly tileY: number;
    readonly harvestItemId: string;
    readonly harvestCount: number;
  };
  'animal:summonRequested': {
    readonly x: number;
    readonly y: number;
    readonly itemId: string;
    readonly typeId: AnimalTypeId;
  };
  'animal:interactRequested': {
    readonly animalId: string;
  };
  'fishing:castRequested': {
    readonly x: number;
    readonly y: number;
    readonly itemId: string;
    readonly fishingPower: number;
  };
  'fishing:reelRequested': Record<string, never>;
  ANIMAL_PRODUCT_COLLECTED: {
    readonly animalId: string;
    readonly typeId: AnimalTypeId;
    readonly productItemId: string;
    readonly count: number;
  };
  FISH_CAUGHT: {
    readonly kind: 'fish' | 'treasure';
    readonly fishId: FishId | null;
    readonly itemId: string | null;
    readonly count: number;
    readonly copperAmount: number;
    readonly name: string;
  };
  PROFESSION_LEVEL_UP: {
    readonly professionId: ProfessionId;
    readonly previousLevel: number;
    readonly newLevel: number;
  };
  'lifeSystems:changed': LifeSystemsSnapshot;
  'worlds:changed': {
    readonly worlds: readonly WorldSlotSummary[];
    readonly activeSlotId: string;
  };
  'autosave:completed': {
    readonly slotId: string;
    readonly worldName: string;
    readonly savedAtIso: string;
    readonly sizeBytes: number;
    readonly reason: string;
  };
  'pedestal:interactRequested': {
    readonly x: number;
    readonly y: number;
  };
  'grapple:launchRequested': {
    readonly targetX: number;
    readonly targetY: number;
  };
  'enchant:openRequested': {
    readonly x: number;
    readonly y: number;
  };
  'bucket:useRequested': {
    readonly x: number;
    readonly y: number;
    readonly itemId: string;
  };
  ENCHANT_APPLIED: {
    readonly itemId: string;
    readonly enchantId: EnchantId;
    readonly enchantName: string;
  };
  OBSIDIAN_FORMED: {
    readonly x: number;
    readonly y: number;
  };
  'playerShop:openRequested': {
    readonly x: number;
    readonly y: number;
  };
  'forge:openRequested': {
    readonly x: number;
    readonly y: number;
    readonly tab: ForgeTab;
  };
  ITEM_UPGRADED: {
    readonly itemId: string;
    readonly previousLevel: number;
    readonly newLevel: number;
  };
  GEM_SOCKETED: {
    readonly itemId: string;
    readonly gemId: GemId;
    readonly action: 'socket' | 'unsocket';
  };
  'playerShop:changed': PlayerShopSnapshot;
  PLAYER_SHOP_SALE: {
    readonly buyerNpcId: NpcId;
    readonly buyerName: string;
    readonly itemId: string;
    readonly itemName: string;
    readonly count: number;
    readonly totalCopper: number;
  };
  COLLECTION_DISCOVERED: {
    readonly entryId: string;
    readonly category: CollectionCategoryId;
    readonly name: string;
    readonly totalDiscovered: number;
    readonly totalEntries: number;
    readonly overallPercent: number;
  };
  'collection:changed': CollectionSnapshot;
  ELEMENT_REACTION_TRIGGERED: {
    readonly reactionId: ElementReactionId;
    readonly label: string;
    readonly bonusDamage: number;
    readonly targetType: 'dummy' | 'enemy' | 'boss';
    readonly targetId: string;
    readonly x: number;
    readonly y: number;
  };
  SPELL_UNLOCKED: {
    readonly spellId: string;
    readonly spellName: string;
    readonly element: PlayableElementId;
  };
  WEATHER_CHANGED: {
    readonly previousWeather: WeatherType;
    readonly currentWeather: WeatherType;
    readonly remainingGameMinutes: number;
  };
  'assets:ready': {
    readonly keys: readonly string[];
    readonly fallbackCount: number;
  };
  'scene:ready': {
    readonly sceneKey: string;
  };
}

export type EventListener<T> = (payload: T) => void;

export class TypedEventBus<TEventMap extends object> {
  private readonly listeners = new Map<keyof TEventMap, Set<EventListener<unknown>>>();

  public on<K extends keyof TEventMap>(
    event: K,
    listener: EventListener<TEventMap[K]>
  ): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set<EventListener<unknown>>();
      this.listeners.set(event, bucket);
    }

    const wrapped = listener as EventListener<unknown>;
    bucket.add(wrapped);

    return () => {
      this.off(event, listener);
    };
  }

  public once<K extends keyof TEventMap>(
    event: K,
    listener: EventListener<TEventMap[K]>
  ): () => void {
    const onceWrapper: EventListener<TEventMap[K]> = (payload) => {
      this.off(event, onceWrapper);
      listener(payload);
    };
    return this.on(event, onceWrapper);
  }

  public off<K extends keyof TEventMap>(
    event: K,
    listener: EventListener<TEventMap[K]>
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) {
      return;
    }

    bucket.delete(listener as EventListener<unknown>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof TEventMap>(event: K, payload: TEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket || bucket.size === 0) {
      return;
    }

    const snapshot = Array.from(bucket);
    for (const listener of snapshot) {
      listener(payload);
    }
  }

  public listenerCount<K extends keyof TEventMap>(event: K): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  public clear<K extends keyof TEventMap>(event?: K): void {
    if (event !== undefined) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.clear();
  }
}

export const eventBus = new TypedEventBus<AppEventMap>();
