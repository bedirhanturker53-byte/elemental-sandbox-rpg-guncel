import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { ASSET_KEYS, assetRegistry } from '../assets/AssetRegistry';
import { disposeCreatureTextures } from '../assets/creatureSpriteRenderer';
import { ErrorLogger } from '../core/ErrorLogger';
import {
  isEmberLightBlockId,
  resolveAmbientSpawnPlan,
  shouldEmitLightSourceEmbers,
} from './ambientAtmosphereLogic';
import { itemIconOverrideLoader } from './art/ItemIconOverrideLoader';
import { enemySpriteOverrideLoader } from './art/EnemySpriteOverrideLoader';
import {
  computeAspectFitWorldScale,
  PEDESTAL_ITEM_OVERRIDE_MAX_WORLD_PX,
} from './art/ItemIconOverrideManifest';
import { tileOverrideLoader } from './art/TileOverrideLoader';
import { eventBus, type UISnapshot } from '../core/EventBus';
import {
  DEFAULT_START_MINUTE,
  gameManager,
  SnapshotThrottler,
  UI_SNAPSHOT_MIN_INTERVAL_MS,
} from '../core/GameManager';
import {
  getGraphicsQualityProfile,
  MIN_CAMERA_ZOOM,
  settingsManager,
} from '../core/SettingsManager';
import { getAnimalById } from '../data/AnimalRegistry';
import {
  BLOCK_ID,
  getBlockById,
  getBlockDrop,
  getBlockLightEmission,
  getWallById,
  getWallDrop,
  isBlockSlippery,
  isBlockSolid,
  WALL_ID,
} from '../data/BlockRegistry';
import {
  getAllBosses,
  getBossByAltarBlockId,
  getBossById,
  getBossBySummonItemId,
} from '../data/BossRegistry';
import { ART_TEXTURE_KEYS } from './art/ArtPalette';
import { ModernVfxLayer } from './art/ModernVfxLayer';
import { getModernVfxSvgRecipes } from './art/ModernVfxRecipes';
import { SvgTextureBaker } from './art/SvgTextureBaker';
import { pixelSpriteLoader } from './art/PixelSpriteLoader';
import { getCropById, getCropBySeedItemId } from '../data/CropRegistry';
import { getBiomeByNumericId } from '../data/ElementRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { getItemById, getRarityColor } from '../data/ItemRegistry';
import { getAllGems, getGemById } from '../data/GemRegistry';
import { getNpcById } from '../data/NPCRegistry';
import { getRecipeById } from '../data/RecipeRegistry';
import { getSpellById } from '../data/SpellRegistry';
import { getEnchantById } from '../data/EnchantRegistry';
import type {
  AccessoryAbilities,
  ActiveMealBuff,
  AnimalTypeId,
  BaseElementId,
  BiomeDungeonId,
  BiomeDungeonMeta,
  BiomeDungeonStatusSnapshot,
  BiomeId,
  CombatStateSnapshot,
  DifficultyId,
  DisplayStandData,
  DungeonKind,
  DungeonStructureData,
  EnchantId,
  ExtendedTeleportTargetKey,
  ForgeTab,
  GemId,
  GraphicsQuality,
  LastDeathPos,
  LifeSystemsSaveData,
  LifeSystemsSnapshot,
  MountId,
  NearbyStationsMap,
  NpcId,
  PetId,
  PlayableElementId,
  PlayerDeathSummary,
  RespawnTilePoint,
  SaveData,
  SaveStorageStatus,
  SlotRef,
  StationType,
  StatusEffectId,
  TurretStateEntry,
  TutorialState,
  WalletData,
  WeaponType,
  WeatherType,
  WorldEventId,
  WorldGenerationResult,
  WorldLayer,
  WorldPlayableBounds,
  WorldSize,
} from '../data/types';
import {
  getActiveWorldBounds,
  normalizeWorldPlayableBounds,
  OUTER_REALM_BARRIER_NOTICE,
  OUTER_REALMS_UNLOCKED_NOTICE,
  resolveDefaultOuterRealmsState,
  shouldUnlockOuterRealms,
  type ActiveWorldBounds,
} from '../systems/worldBarrierLogic';
import {
  ALL_DUNGEON_KEY_IDS,
  ALL_DUNGEON_RELIC_IDS,
  BIOME_DUNGEON_DEFINITIONS,
  canMineDungeonTile,
  canUnlockBiomeDungeon,
  getBiomeDungeonByMiniBossId,
  getBiomeDungeonDefinition,
  normalizeDungeonProgress,
} from '../world/biomeDungeonLogic';
import {
  aggregateBiomePotionBuffs,
  BIOME_POTION_DEFINITIONS,
  BIOME_POTION_IDS,
  createBiomePotionActiveBuff,
  getBiomeEnvironmentModifiers,
  hasAbyssLightOrRelicProtection,
  isBiomePotionId,
  type AggregatedBiomePotionEffects,
  type BiomeEnvironmentModifiers,
} from '../systems/biomeMechanicsLogic';
import {
  computeAutoPlayDecision,
  type AutoPlayBotDecision,
  type AutoPlayBotPotionSlot,
  type AutoPlayBotTarget,
  type AutoPlayBotWeaponCategory,
} from '../systems/autoPlayBotLogic';
import {
  computePlaytestDps,
  getPlaytestStagePreset,
  type PlaytestStagePresetId,
  type PlaytestTeleportTarget,
  type PlaytestTimeScale,
} from '../systems/playtestPresetsLogic';
import {
  computeTurretCooldown,
  getDisplayStandTypeByBlockId,
  getTurretProfileByBlockId,
  interactWithDisplayStand,
  isDisplayStandBlockId,
  isTurretBlockId,
  makeBaseTileKey,
  normalizeDisplayStands,
  normalizeTurretStates,
  selectTurretTarget,
  TURRET_MAX_ACTIVE_EVAL,
  type TurretTargetCandidate,
} from '../systems/baseDefenseLogic';
import {
  advanceTutorialByAction,
  createNewWorldTutorialState,
  normalizeTutorialState,
  restartTutorial,
  skipCurrentTutorialStep,
  skipTutorial,
  type TutorialAction,
} from '../systems/tutorialLogic';
import type { CodexTabId } from '../systems/codexLogic';
import {
  MINION_POOL_CAPACITY,
  selectBestAmmoArrow,
} from '../systems/combatVarietyLogic';
import { UNDERGROUND_CABIN_SPECIAL_LOOT_IDS } from '../systems/dungeonLogic';
import { MinionPool } from './entities/MinionPool';
import {
  applySocketGemToInventory,
  applyUnsocketGemFromInventory,
  applyUpgradeToInventory,
  canAffordUpgrade,
  clampUpgradeLevel,
  getUpgradeCost,
  normalizeSocketedGems,
} from '../systems/upgradeGemLogic';
import {
  calculateReforgeOutcome,
  formatPurityDisplayPrefix,
  getEffectiveEquipmentRarity,
  getEquipmentSocketCount,
  getQualitySpecForRarity,
  getReforgeCost,
  isEquipmentQualityEligible,
  isPurityEligibleItem,
  isPurityEligibleItemId,
  rollMinedOrePurity,
  type ReforgeCatalystOption,
} from '../systems/itemQualityLogic';
import { resolveLinkedChest } from '../systems/bagStorageLogic';
import {
  buildActiveCatalystHudSummary,
  buildActiveGrimoireHudSummary,
  resolveActiveCatalystProfile,
  resolveGrimoireCastSpec,
} from '../systems/magicGearLogic';
import {
  computeBonusEnemyCopper,
  computeEffectiveMagnetMultiplier,
  computeFallDamage,
  DEFAULT_ACCESSORY_ABILITIES,
  FALL_DAMAGE_SAFE_TILES,
  isOreOrChestSenseBlock,
  resolveAccessoryAbilities,
  resolveNightOrUndergroundBonuses,
} from '../systems/accessoryAbilityLogic';
import { getAllSignatureDrops, rollSignatureDrop } from '../systems/signatureDropLogic';
import {
  ALL_MOUNT_IDS,
  ALL_PET_IDS,
  buildCompanionHudSummary,
  canActivateMount,
  createEmptyCompanionHudSummary,
  resolveCombinedOreSenseRadius,
  resolveEffectiveCompanionBonuses,
  resolveMountFrameBobPx,
  stepPetFollowPosition,
  type EffectiveCompanionBonuses,
} from '../systems/companionMountLogic';
import { FloatingTextPool } from './entities/FloatingTextPool';
import { FLOATING_TEXT_POOL_CAPACITY } from './entities/floatingTextLogic';
import {
  getWeatherElementSpellBonus,
  getWeatherFarmingGrowthMultiplier,
  isPrecipitationOrStormWeather,
  WEATHER_METADATA,
} from '../systems/weatherLogic';
import { WeatherSystem } from '../systems/WeatherSystem';
import { BiomeParallaxBackground } from './BiomeParallaxBackground';
import {
  getWorldEventById,
  STORM_ELEMENT_COLORS,
  STORM_ELEMENT_LABELS,
} from '../data/WorldEventRegistry';
import {
  canRunImmediateAutoSave,
  createInitialAutoSaveState,
  markAutoSaveDirty,
  markAutoSaveFailed,
  markAutoSaveStarted,
  markAutoSaveSucceeded,
  shouldTriggerAutoSave,
  toAutoSaveSnapshot,
  type AutoSaveRuntimeState,
} from '../storage/autoSaveLogic';
import {
  buildSaveExportFilename,
  downloadSaveJsonFile,
  validateAndPrepareImportedSave,
} from '../storage/BackupManager';
import { requestPersistentStorage } from '../storage/IndexedDBStore';
import { DEFAULT_WORLD_NAME, normalizeWorldName } from '../storage/MigrationManager';
import { DEFAULT_SAVE_SLOT_ID, GAME_VERSION, saveManager } from '../storage/SaveManager';
import { WorldDeltaTracker } from '../storage/WorldDeltaTracker';
import {
  DEFAULT_ACHIEVEMENT_STATS,
  evaluateAchievements,
  normalizeAchievementsSaveData,
} from '../systems/achievementLogic';
import {
  getDifficultyProfile,
  isPermadeathDifficulty,
  normalizeDifficultyId,
} from '../systems/difficultyLogic';
import { DEFAULT_WORLD_SEED, WORLD_GEN_VERSION } from '../world/WorldGenerator';
import type { FrostExpansionResult } from '../world/FrostExpansionGenerator';
import type { LightningExpansionResult } from '../world/LightningExpansionGenerator';
import {
  ALL_ELEMENTAL_GUARDIANS_FLAG,
  resolveEchoBossForContext,
  rollBossLoot,
  shouldBossDespawn,
} from '../systems/bossLogic';
import { BossSystem } from '../systems/BossSystem';
import { CharacterStatsSystem } from '../systems/CharacterStatsSystem';
import { ChestSystem, makeChestKey } from '../systems/ChestSystem';
import { makePedestalKey } from '../systems/collectionLogic';
import { CollectionSystem } from '../systems/CollectionSystem';
import { MuseumSystem } from '../systems/MuseumSystem';
import {
  getNearbyChestKeys,
  NEARBY_CHEST_RADIUS,
  scanNearbyStations,
  serializeNearbyStationsKey,
  STATION_SCAN_RADIUS,
} from '../systems/craftingLogic';
import { CraftingSystem } from '../systems/CraftingSystem';
import { calculateDamage } from '../systems/damageCalculator';
import {
  evaluateDungeonChestUnlock,
  inspectRecipeTome,
  rollUniqueDungeonChestLoot,
} from '../systems/dungeonLogic';
import {
  evaluateBossChestUnlock,
  evaluateTempleDoorUnlock,
} from '../systems/dungeonPuzzleLogic';
import { DungeonSystem, type TrapHitPlayerPayload } from '../systems/DungeonSystem';
import {
  canFastTravel,
  findWaystoneLandingTile,
} from '../systems/explorationLogic';
import { ExplorationSystem } from '../systems/ExplorationSystem';
import {
  canTillTile,
  getTotalGameMinutes,
  isPlotMature,
  isPlotWatered,
} from '../systems/farmingLogic';
import { FarmingSystem } from '../systems/FarmingSystem';
import {
  FISHING_CATCH_XP,
  isFishingCrateItemId,
  openFishingCrate,
} from '../systems/fishingLogic';
import { FishingSystem } from '../systems/FishingSystem';
import { ANIMAL_POOL_CAPACITY, HUSBANDRY_COLLECT_XP } from '../systems/husbandryLogic';
import { HusbandrySystem } from '../systems/HusbandrySystem';
import { InventorySystem, isOffhandLightItem } from '../systems/InventorySystem';
import {
  collectConnectedOreVein,
  getPickaxeMaxVeinBlocks,
  isOreBlock,
} from '../systems/veinMineLogic';
import {
  aggregateActiveFoodBuffs,
  applyMealBuff,
  calculateSleepTimeAdvance,
  canSleepInBed,
  COOKING_MEAL_XP,
  createIdleFishingSnapshot,
  FARMING_HARVEST_XP,
  normalizeLifeSystemsSaveData,
  PROFESSION_META,
  tickActiveFoodBuffs,
  upsertActiveFoodBuff,
} from '../systems/lifeSystemsLogic';
import {
  addAncientTokens,
  addWalletCopper,
  applyNormalDeathPenalty,
  createEmptyWallet,
  formatCopperCoins,
  normalizeWallet,
  rollEnemyLoot,
} from '../systems/LootSystem';
import { applyEnchantToSlot } from '../systems/enchantLogic';
import { LiquidSystem } from '../systems/LiquidSystem';
import { NPCSystem } from '../systems/NPCSystem';
import {
  getSettlementTierFromHousedCount,
  PlayerShopSystem,
} from '../systems/PlayerShopSystem';
import { ProfessionMasterySystem } from '../systems/ProfessionMasterySystem';
import { QuestSystem, type QuestRetroSyncContext } from '../systems/QuestSystem';
import {
  computeSafeZoneSuppression,
  ENEMY_POOL_CAPACITY,
  filterWeakStarterSlimes,
  findSafeDevSummonTile,
  findValidCaveSpawnTile,
  findValidSpawnTileInRing,
  getContextMaxActiveEnemies,
  getContextSpawnIntervalMs,
  getEligibleEnemies,
  MIN_PLAYER_SPAWN_DISTANCE_TILES,
  pickWeightedEnemy,
  POST_KILL_SPAWN_GRACE_MS,
  rollIsElite,
} from '../systems/spawnLogic';
import {
  isSupportedPotionItemId,
  resolveSpellSlotFromKeyEvent,
  SpellSystem,
} from '../systems/SpellSystem';
import { STATUS_EFFECT_META } from '../systems/statusEffectLogic';
import { StatusEffectManager } from '../systems/StatusEffectManager';
import {
  collectTreeBlocksAbove,
  computeTreeFellLoot,
  computeWildBushBonusDrop,
  DEFAULT_SAPLING_GROW_HEIGHT,
  growSaplingIntoTree,
  isSaplingBlock,
  isSurfaceFloraBlock,
  isTreeLeafBlock,
  isTreeTrunkBlock,
  SAPLING_GROW_MINUTES,
  scanWorldSaplings,
} from '../systems/treeLogic';
import {
  applyMeteorImpactToWorld,
  BLOOD_MOON_COPPER_MULTIPLIER,
  BLOOD_MOON_ENEMY_IDS,
  BLOOD_MOON_NATURAL_CHANCE,
  BLOOD_MOON_SPAWN_RATE_MULTIPLIER,
  canTriggerBloodMoon,
  carveMeteorCrater,
  createDefaultWorldEventState,
  DEFAULT_INVASION_TARGET_KILLS,
  DEFAULT_METEOR_CRATER_RADIUS,
  findSafeMeteorLandingTile,
  findSurfaceSolidYForMeteor,
  INVASION_ENEMY_IDS,
  isNearMeteorSite,
  MAX_METEOR_SITES,
  METEOR_HEAD_PROXIMITY_TILES,
  selectSafeMeteorImpactX,
  shouldEndBloodMoonAtDawn,
  type TileBoxBounds,
  type TilePoint,
} from '../systems/worldEventLogic';
import { WorldEventSystem } from '../systems/WorldEventSystem';
import {
  getAffectedChunkCoords,
  INTERACTION_REACH_TILES,
  isTileInReach,
  LOCAL_LIGHTING_RADIUS,
} from '../systems/worldInteractionLogic';
import { WorldInteractionSystem } from '../systems/WorldInteractionSystem';
import {
  computeWireNeighborMask,
  getTimerModeLabel,
  parseWireKey,
  WIRE_MASK_BOTTOM,
  WIRE_MASK_LEFT,
  WIRE_MASK_RIGHT,
  WIRE_MASK_TOP,
} from '../systems/wiringLogic';
import {
  WiringSystem,
  type WiringActorRect,
  type WiringTriggerCallbacks,
} from '../systems/WiringSystem';
import { virtualInputBridge } from '../systems/VirtualInputBridge';
import { ChunkPool } from '../world/ChunkPool';
import {
  CHUNK_PIXEL_SIZE,
  computeMinSafeZoomForPool,
  DEFAULT_CHUNK_MARGIN,
  type ChunkPoolMetrics,
} from '../world/ChunkPoolLogic';
import {
  computeEffectiveTileLight,
  isTileSkyExposed,
  MAX_LIGHT_LEVEL,
  recomputeRegion,
} from '../world/LightingEngine';
import { MAX_LIQUID_LEVEL, type WorldData } from '../world/WorldData';
import { DROPPED_ITEM_POOL_CAPACITY } from './entities/droppedItemLogic';
import { DroppedItemPool } from './entities/DroppedItemPool';
import {
  BossEntity,
  type BossDefeatCallbackPayload,
  type BossHitPlayerEvent,
} from './entities/BossEntity';
import {
  EnemyPool,
  type EnemyHitPlayerEvent,
  type EnemyKilledEvent,
} from './entities/EnemyPool';
import { AnimalPool } from './entities/AnimalPool';
import { NPC_POOL_CAPACITY, NPCPool } from './entities/NPCPool';
import { COMBAT_VFX_POOL_CAPACITY } from './entities/combatVfxLogic';
import { CombatVfxPool } from './entities/CombatVfxPool';
import { PARTICLE_POOL_CAPACITY } from './entities/particleLogic';
import { ParticlePool } from './entities/ParticlePool';
import { PlayerCombat } from './entities/PlayerCombat';
import { PlayerController } from './entities/PlayerController';
import { clampDeltaMs, TILE_SIZE } from './entities/playerPhysics';
import { PROJECTILE_POOL_CAPACITY } from './entities/projectileLogic';
import {
  ProjectilePool,
  type ProjectileHitTarget,
  type ProjectileTargetHit,
} from './entities/ProjectilePool';
import { getSpawnPixelPosition } from './entities/tileCollision';
import {
  TrainingDummy,
  type DummyStatusApplication,
  type ElementReactionTriggerEvent,
} from './entities/TrainingDummy';

function isEditableInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  if (tag === 'INPUT') {
    const inputType = (target as HTMLInputElement).type;
    return inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox';
  }
  return false;
}

const HOTBAR_DIGIT_CODES: Readonly<Record<string, number>> = Object.freeze({
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
  Digit5: 4,
  Digit6: 5,
  Digit7: 6,
  Digit8: 7,
  Digit9: 8,
  Digit0: 9,
});

const SAMPLE_EQUIPMENT_IDS: readonly string[] = Object.freeze([
  'iron_helmet',
  'iron_chestplate',
  'iron_greaves',
  'fire_ring',
  'vitality_necklace',
  'wind_trinket',
]);

const COMBAT_KIT_WEAPONS: readonly string[] = Object.freeze([
  'iron_sword',
  'iron_spear',
  'wooden_bow',
  'apprentice_staff',
  'wooden_shield',
  'fire_iron_sword',
]);

const V130_WEAPON_IDS: readonly string[] = Object.freeze([
  'iron_dagger',
  'ember_dagger',
  'iron_greatsword',
  'stone_warhammer',
  'iron_crossbow',
  'tidal_grimoire',
]);

const IRON_ARMOR_SET_IDS: readonly string[] = Object.freeze([
  'iron_helmet',
  'iron_chestplate',
  'iron_greaves',
]);

export const GAME_SCENE_KEY = 'GameScene';

const EMPTY_CHUNK_METRICS: ChunkPoolMetrics = Object.freeze({
  poolSize: 0,
  activeChunks: 0,
  dirtyQueueLength: 0,
  lastRedrawMs: 0,
  avgRedrawMs: 0,
});

export class GameScene extends Phaser.Scene {
  private player: PlayerController | null = null;
  private chunkPool: ChunkPool | null = null;
  private worldInteraction: WorldInteractionSystem | null = null;
  private inventorySystem: InventorySystem | null = null;
  private chestSystem: ChestSystem | null = null;
  private craftingSystem: CraftingSystem | null = null;
  private characterStats: CharacterStatsSystem | null = null;
  private spellSystem: SpellSystem | null = null;
  private playerStatuses: StatusEffectManager | null = null;
  private deltaTracker: WorldDeltaTracker | null = null;
  private liquidSystem: LiquidSystem | null = null;
  private droppedItemPool: DroppedItemPool | null = null;
  private projectilePool: ProjectilePool | null = null;
  private particlePool: ParticlePool | null = null;
  private enemyPool: EnemyPool | null = null;
  private bossSystem: BossSystem | null = null;
  private bossEntity: BossEntity | null = null;
  private explorationSystem: ExplorationSystem | null = null;
  private dungeonSystem: DungeonSystem | null = null;
  private activeBiomeDungeons: readonly BiomeDungeonMeta[] = [];
  private unlockedBiomeDungeonIds = new Set<BiomeDungeonId>();
  private clearedMiniBossIds = new Set<string>();
  private discoveredBiomeDungeonIds = new Set<BiomeDungeonId>();
  private openedBiomeDungeonChestKeys = new Set<string>();
  private spawnedBiomeDungeonIds = new Set<BiomeDungeonId>();
  private readonly usedDungeonFeaturedItems = new Map<string, Set<string>>();
  private npcSystem: NPCSystem | null = null;
  private npcPool: NPCPool | null = null;
  private questSystem: QuestSystem | null = null;
  private worldEventSystem: WorldEventSystem | null = null;
  private farmingSystem: FarmingSystem | null = null;
  private husbandrySystem: HusbandrySystem | null = null;
  private animalPool: AnimalPool | null = null;
  private fishingSystem: FishingSystem | null = null;
  private professionMastery: ProfessionMasterySystem | null = null;
  private collectionSystem: CollectionSystem | null = null;
  private museumSystem: MuseumSystem | null = null;
  private activeFrostExpansion: FrostExpansionResult | null = null;
  private frostSanctumDiscovered = false;
  private activeLightningExpansion: LightningExpansionResult | null = null;
  private stormSpireDiscovered = false;
  private pedestalDisplayGfx: Phaser.GameObjects.Graphics | null = null;
  private pedestalSprites = new Map<string, Phaser.GameObjects.Image>();
  private pedestalAnimTimeSec = 0;
  private activeMealBuff: ActiveMealBuff | null = null;
  private activeFoodBuffs: ActiveMealBuff[] = [];
  private respawnTile: RespawnTilePoint | null = null;
  private lifeSystemsEmitAccumulatorMs = 0;
  private animalSyncAccumulatorMs = 0;
  private cropOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private fishingGfx: Phaser.GameObjects.Graphics | null = null;
  private fishingAlertText: Phaser.GameObjects.Text | null = null;
  private cropAnimTimeSec = 0;
  private fishingAnimTimeSec = 0;
  private waterDropletFx: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    lifeSec: number;
    maxLifeSec: number;
  }> = [];
  private worldEventEmitAccumulatorMs = 0;
  private worldEventAmbientRollCooldownSec = 90;
  private thunderstormFlashCooldownSec = 2.8;
  private thunderstormFlashAlpha = 0;
  private eventOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private meteorVisualGfx: Phaser.GameObjects.Graphics | null = null;
  private activeMeteorVisuals: Array<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    elapsedSec: number;
    durationSec: number;
  }> = [];
  // v3.5.0 Dynamic World Event runtime timers & visual state
  private meteorSkyFlashAlpha = 0;
  private bloodMoonEmberAccumMs = 0;
  private bloodMoonKillCount = 0;
  private meteorHeadSpawnTimerMs = 4500;
  private lastInvasionRollDay = 0;
  private npcRoutineAccumulatorMs = 0;
  private hasOwnedOrPlacedAnvil = false;
  private hitstopRemainingMs = 0;
  private lightGlowGfx: Phaser.GameObjects.Graphics | null = null;
  private lightGlowAnimSec = 0;
  private lightGlowScanAccumMs = 999;
  private petSprite: Phaser.GameObjects.Sprite | null = null;
  private mountSprite: Phaser.GameObjects.Sprite | null = null;
  private activePetId: PetId | null = null;
  private petFrames: readonly [string, string, string, string] | null = null;
  private petPos = { x: 0, y: 0 };
  private petPosInitialized = false;
  private petAnimTimerMs = 0;
  private petAnimFrame = 0;
  private petSparkleAccumMs = 0;
  private activeMountId: MountId | null = null;
  private mountFrames: readonly [string, string, string, string] | null = null;
  private isMounted = false;
  private mountAnimTimerMs = 0;
  private mountAnimFrame = 0;
  private mountTrailAccumMs = 0;
  private mountChargeCooldownMs = 0;
  private activeCompanionBonuses: EffectiveCompanionBonuses = resolveEffectiveCompanionBonuses(
    null,
    null,
    false
  );
  private cachedLightSources: Array<{
    readonly x: number;
    readonly y: number;
    readonly color: number;
    readonly radius: number;
    readonly phase: number;
  }> = [];
  private biomeAmbientAccumMs = 0;
  private lightSourceEmberAccumMs = 0;
  private combatVfxPool: CombatVfxPool | null = null;
  private floatingTextPool: FloatingTextPool | null = null;
  private minionPool: MinionPool | null = null;
  private weaponSparkAccumMs = 0;
  private worldPropOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private worldPropAnimSec = 0;
  private worldPropScanAccumMs = 999;
  private cachedLiveWorldProps: Array<{
    readonly kind: 'campfire' | 'copper_coil' | 'bush' | 'glint';
    readonly tx: number;
    readonly ty: number;
    readonly color: number;
    readonly phase: number;
  }> = [];
  private wiringSystem: WiringSystem | null = null;
  // v3.6.0 Base Defense Turrets & Display Stands runtime caches
  private turretRuntimeMap = new Map<
    string,
    { x: number; y: number; blockId: number; enabled: boolean; cooldownRemainingSec: number }
  >();
  private displayStandMap = new Map<string, DisplayStandData>();
  private hasEmittedNpcHappyMilestone = false;
  private wiringOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private wireViewEnabled = false;
  private smartCursorEnabled = settingsManager.isSmartCursorEnabled();
  private wireNoticeCooldownMs = 0;
  private trainingDummy: TrainingDummy | null = null;
  private playerCombat: PlayerCombat | null = null;
  private bossEmitAccumulatorMs = 0;
  private lastBossHp = -1;
  private lastBossPhase = 0;
  private lastBossTelegraphKey = '';
  private wallet: WalletData = createEmptyWallet();
  private deathState: PlayerDeathSummary = {
    isDead: false,
    lostCopper: 0,
    remainingCopper: 0,
    killedBy: '',
  };
  private lastDeathPos: LastDeathPos | null = null;
  private achievementsState: import('../data/types').AchievementsSaveData = {
    unlockedIds: [],
    unlockedAt: {},
    stats: { ...DEFAULT_ACHIEVEMENT_STATS },
  };
  private achievementStats: import('../data/types').AchievementStatsCounters = {
    ...DEFAULT_ACHIEVEMENT_STATS,
  };
  private achievementToastQueue: import('../data/types').AchievementToastPayload[] = [];
  private activeAchievementToast: import('../data/types').AchievementToastPayload | null = null;
  private activeAchievementToastExpiresMs = 0;
  private lastAchievementEvalMs = 0;
  private isVeinMining = false;
  private offhandSparkTimerSec = 0;
  private autoSpawnEnabled = true;
  private godModeEnabled = false;
  // v4.6.1 Optional Playtest & Auto-Test Plugin state (ZERO runtime work when playtestPluginEnabled === false)
  private playtestPluginEnabled = false;
  private playtestNoclipEnabled = false;
  private playtestTimeScale: PlaytestTimeScale = 1;
  private playtestAutoBotEnabled = false;
  private playtestBotStatusLabel = 'Kapalı';
  private playtestActiveTargetName: string | null = null;
  private playtestDamageDealt = 0;
  private playtestDamageTaken = 0;
  private playtestCombatDurationSec = 0;
  private playtestDeathCount = 0;
  private playtestPotionCooldownSec = 0;
  private readonly playtestTargetHpTrack = new Map<string, number>();
  private playtestLastPlayerHp = -1;
  private lastBotCombatDecision: AutoPlayBotDecision | null = null;
  private playerHurtIframeMs = 0;
  private spawnTimerMs = 6500;
  private postKillGraceTimerMs = 0;
  private combatEmitAccumulatorMs = 0;
  private lastWasDashing = false;
  private lastWasInvulnerable = false;
  private lastDashCooldownActive = false;
  private lastSpecialCooldownActive = false;
  private lastInCombat = false;
  private lastPlayerStatusSig = '';
  private activeWorld: WorldData | null = null;
  private activeWorldResult: WorldGenerationResult | null = null;
  private isInventoryOpen = false;
  private activeChestKey: string | null = null;
  private isCraftingOpen = false;
  private isMapOpen = false;
  private isNpcModalOpen = false;
  private isQuestModalOpen = false;
  private isCollectionModalOpen = false;
  private collectionInitialTab: CodexTabId = 'inspect';
  private collectionInitialItemId: string | null = null;
  private isSpellbookOpen = false;
  private isEnchantOpen = false;
  private isPlayerShopOpen = false;
  private isForgeOpen = false;
  private forgeInitialTab: ForgeTab = 'gems';
  private playerShopSystem: PlayerShopSystem | null = null;
  private lastShopTickTotalMin = -1;
  private devToolsUsed = false;
  private currentGraphicsQuality: GraphicsQuality = settingsManager.getGraphicsQuality();
  private totalElementReactions = 0;
  private breathMs = 10_000;
  private isPlayerSubmerged = false;
  private waterBreathingRemainingMs = 0;
  private drowningTickAccumMs = 0;
  private lavaHazardTickAccumMs = 0;
  private etherHazardTickAccumMs = 0;
  private periodicHealPulseAccumMs = 0;
  private lastEmittedBreathPct = 100;
  private lastEmittedWaterBreathingSec = 0;
  private totalEnemiesKilled = 0;
  private hasOwnedOrPlacedAlchemyTable = false;
  private hasCaughtFish = false;
  private activeNpcId: NpcId = 'guide';
  private craftingStationFilter: StationType | 'all' | 'hand' = 'all';
  private nearbyStations: NearbyStationsMap = {};
  private lastStationScanTileX = Number.NaN;
  private lastStationScanTileY = Number.NaN;
  private lastNearbyStationsSig = '';
  private lastNearbyChestCount = 0;
  private readonly discoveredBiomes = new Set<BiomeId>(['starter_forest']);
  private readonly plantedSaplings = new Map<
    string,
    { readonly x: number; readonly y: number; readonly plantedAtMin: number }
  >();
  private lastSaveSizeBytes = 0;
  private storagePersistStatus: SaveStorageStatus = 'unknown';
  private activeSlotId: string = DEFAULT_SAVE_SLOT_ID;
  private activeWorldName: string = DEFAULT_WORLD_NAME;
  private activeDifficulty: DifficultyId = 'normal';
  private autoSaveState: AutoSaveRuntimeState = createInitialAutoSaveState(0);
  private tutorialState: TutorialState = createNewWorldTutorialState();
  private lastMagicGearCastMs = -10_000;
  private isSceneAlive = false;
  private spawnPixelX = 0;
  private spawnPixelY = 0;
  private horizonY = 0;
  private parallaxBg: BiomeParallaxBackground | null = null;
  private svgTextureBaker: SvgTextureBaker | null = null;
  private modernVfxLayer: ModernVfxLayer | null = null;
  private weatherSystem: WeatherSystem | null = null;
  private weatherParticleAccumMs = 0;
  private weatherStormFlashAlpha = 0;
  private weatherStormThunderCooldownMs = 6500;
  private liquidShimmerGfx: Phaser.GameObjects.Graphics | null = null;
  private liquidShimmerAnimSec = 0;
  private liquidShimmerScanAccumMs = 999;
  private cachedLiquidSurfaceTiles: Array<{
    readonly tx: number;
    readonly ty: number;
    readonly isLava: boolean;
    readonly phase: number;
  }> = [];
  private activeAccessoryAbilities: AccessoryAbilities = DEFAULT_ACCESSORY_ABILITIES;
  private outerRealmsUnlocked = false;
  private worldPlayableBounds: WorldPlayableBounds = { innerMinX: 0, innerMaxX: 1600 };
  private outerBarrierGfx: Phaser.GameObjects.Graphics | null = null;
  private outerBarrierAnimSec = 0;
  private lastBarrierNoticeMs = -10_000;
  private oreSenseGfx: Phaser.GameObjects.Graphics | null = null;
  private oreSenseAnimSec = 0;
  private oreSenseScanAccumMs = 999;
  private cachedOreSenseTiles: Array<{
    readonly tx: number;
    readonly ty: number;
    readonly isChest: boolean;
    readonly phase: number;
  }> = [];
  private currentZoom = settingsManager.getCameraZoom();
  private hideHelmet = settingsManager.isHelmetHidden();
  private pauseKeyCode = settingsManager.getKeyBindings().pause;
  private spellKeyCodes: readonly [string, string, string, string] = [
    settingsManager.getKeyBindings().spell1,
    settingsManager.getKeyBindings().spell2,
    settingsManager.getKeyBindings().spell3,
    settingsManager.getKeyBindings().spell4,
  ];
  private lastSpellFailFeedbackMs = 0;
  private emaFrameTimeMs = 16.67;
  private lastSnapshotEmitTimeMs: number | null = null;
  private measuredSnapshotRateHz = 4.0;
  private readonly snapshotThrottler = new SnapshotThrottler(UI_SNAPSHOT_MIN_INTERVAL_MS);
  private readonly eventUnsubscribers: Array<() => void> = [];
  private handleWindowKeyDown: ((event: KeyboardEvent) => void) | null = null;
  private handleCanvasWheel: ((event: WheelEvent) => void) | null = null;
  private handleVisibilityChange: (() => void) | null = null;
  private handleResize: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  public constructor() {
    super({ key: GAME_SCENE_KEY });
  }

  public preload(): void {
    tileOverrideLoader.preloadOverrides(this);
    itemIconOverrideLoader.preloadOverrides(this);
    enemySpriteOverrideLoader.preloadOverrides(this);
  }

  public create(): void {
    this.isSceneAlive = true;
    const initialSettings = settingsManager.getSettings();
    this.currentZoom = initialSettings.cameraZoom;
    this.hideHelmet = initialSettings.hideHelmet;
    this.currentGraphicsQuality = initialSettings.graphicsQuality;
    this.pauseKeyCode = initialSettings.keyBindings.pause;
    this.spellKeyCodes = [
      initialSettings.keyBindings.spell1,
      initialSettings.keyBindings.spell2,
      initialSettings.keyBindings.spell3,
      initialSettings.keyBindings.spell4,
    ];
    this.emaFrameTimeMs = 16.67;
    this.lastSnapshotEmitTimeMs = null;
    this.measuredSnapshotRateHz = 1000 / UI_SNAPSHOT_MIN_INTERVAL_MS;
    this.isInventoryOpen = false;
    this.activeChestKey = null;
    this.isCraftingOpen = false;
    this.isMapOpen = false;
    this.isNpcModalOpen = false;
    this.isQuestModalOpen = false;
    this.isCollectionModalOpen = false;
    this.isSpellbookOpen = false;
    this.isEnchantOpen = false;
    this.isPlayerShopOpen = false;
    this.isForgeOpen = false;
    this.lastSpellFailFeedbackMs = 0;
    this.forgeInitialTab = 'gems';
    this.lastShopTickTotalMin = -1;
    this.devToolsUsed = false;
    this.craftingStationFilter = 'all';
    this.nearbyStations = {};
    this.lastStationScanTileX = Number.NaN;
    this.lastStationScanTileY = Number.NaN;
    this.lastNearbyStationsSig = '';
    this.lastNearbyChestCount = 0;
    this.lastSaveSizeBytes = 0;
    this.discoveredBiomes.clear();
    this.discoveredBiomes.add('starter_forest');
    this.snapshotThrottler.reset();

    const initialResult = gameManager.ensureWorldInitialized();
    const initialWorld = gameManager.getActiveWorld();
    if (!initialWorld) {
      throw new Error('Active WorldData could not be initialized in GameScene.create');
    }

    this.activeWorld = initialWorld;
    this.activeWorldResult = initialResult;
    this.computeSpawnAndHorizon(initialResult);

    pixelSpriteLoader.finalizeAfterPreload(this);
    tileOverrideLoader.applyLoadedOverrides(this);
    itemIconOverrideLoader.applyLoadedOverrides(this);
    enemySpriteOverrideLoader.applyLoadedOverrides(this);
    this.svgTextureBaker = new SvgTextureBaker(this);
    this.svgTextureBaker.registerRecipes(getModernVfxSvgRecipes());

    this.buildBackdrop();
    this.applySkyAmbience(gameManager.getGameTime().ambientSkyFactor);
    this.chunkPool = new ChunkPool(this, this.cameras.main.width, this.cameras.main.height);
    this.turretRuntimeMap.clear();
    this.displayStandMap.clear();
    this.hasEmittedNpcHappyMilestone = false;
    this.chunkPool.setDisplayStandReader((tx, ty) =>
      this.displayStandMap.get(makeBaseTileKey(tx, ty))
    );
    this.chunkPool.setTurretEnabledReader((tx, ty) => {
      const entry = this.turretRuntimeMap.get(makeBaseTileKey(tx, ty));
      return entry ? entry.enabled : true;
    });
    this.buildPlayerAndCamera(initialWorld);
    this.chunkPool.bindWorld(
      initialWorld,
      this.cameras.main,
      gameManager.getGameTime().ambientSkyFactor
    );
    tileOverrideLoader.whenPreloadSettled(() => {
      if (!this.isSceneAlive) {
        return;
      }
      const report = tileOverrideLoader.applyLoadedOverrides(this);
      if (report.patchedAtlasFrames > 0 || report.appliedTreeKeys.length > 0) {
        this.chunkPool?.invalidateAllAssignedChunks(this.cameras.main);
      }
    });
    itemIconOverrideLoader.whenPreloadSettled(() => {
      if (!this.isSceneAlive) {
        return;
      }
      const itemReport = itemIconOverrideLoader.applyLoadedOverrides(this);
      if (itemReport.newlyAppliedCount > 0) {
        this.droppedItemPool?.refreshActiveTextures();
        this.rebuildPedestalVisuals();
      }
    });
    enemySpriteOverrideLoader.whenPreloadSettled(() => {
      if (!this.isSceneAlive) {
        return;
      }
      const enemyReport = enemySpriteOverrideLoader.applyLoadedOverrides(this);
      if (enemyReport.newlyAppliedCount > 0) {
        this.enemyPool?.refreshActiveTextures();
      }
    });
    this.inventorySystem = new InventorySystem(true, (payload) => {
      eventBus.emit('ITEM_COLLECTED', payload);
    });
    this.chestSystem = new ChestSystem();
    this.seedUndergroundCabinChests(initialResult);
    this.seedSkyIslandChests(initialResult);
    this.craftingSystem = new CraftingSystem({
      onRecipeUnlocked: (payload) => {
        eventBus.emit('RECIPE_UNLOCKED', payload);
      },
      onItemCrafted: (payload) => {
        eventBus.emit('ITEM_CRAFTED', payload);
        this.handleItemCraftedLifeBonus(payload.outputItemId, payload.count);
      },
    });
    this.craftingSystem.syncDiscoveryFromInventory(this.inventorySystem);
    this.characterStats = new CharacterStatsSystem(
      this.inventorySystem.getFullSnapshot(null).equipment
    );
    this.spellSystem = new SpellSystem();
    this.playerStatuses = new StatusEffectManager();
    this.deltaTracker = new WorldDeltaTracker();
    this.liquidSystem = new LiquidSystem(initialWorld, this.chunkPool, this.deltaTracker, {
      onObsidianFormed: (ox, oy) => {
        const wx = (ox + 0.5) * TILE_SIZE;
        const wy = (oy + 0.5) * TILE_SIZE;
        this.particlePool?.emitCombatSparks(wx, wy, 'water', 8);
        this.particlePool?.emitBlockBreak(wx, wy, '#312e81');
        soundEngine.playSfx('block_break');
      },
    });
    this.breathMs = 10_000;
    this.isPlayerSubmerged = false;
    this.waterBreathingRemainingMs = 0;
    this.drowningTickAccumMs = 0;
    this.lavaHazardTickAccumMs = 0;
    this.lastEmittedBreathPct = 100;
    this.lastEmittedWaterBreathingSec = 0;
    this.totalEnemiesKilled = 0;
    this.hasOwnedOrPlacedAlchemyTable = false;
    this.hasCaughtFish = false;
    this.droppedItemPool = new DroppedItemPool(this, DROPPED_ITEM_POOL_CAPACITY);
    this.projectilePool = new ProjectilePool(this);
    this.minionPool = new MinionPool(this);
    this.enemyPool = new EnemyPool(this);
    this.enemyPool.setElementReactionCallback((ev) => this.handleElementReaction(ev));
    this.bossSystem = new BossSystem(eventBus);
    this.explorationSystem = new ExplorationSystem(eventBus);
    this.explorationSystem.resetForNewWorld(
      initialWorld,
      initialResult.spawnTile.x,
      initialResult.spawnTile.y
    );
    this.wiringSystem = new WiringSystem();
    this.wiringSystem.rescanWorldMechanisms(initialWorld);
    this.seedDungeonWiredTiles(gameManager.getActiveDungeonWiredTiles());
    this.wiringOverlayGfx = this.add.graphics();
    this.wiringOverlayGfx.setDepth(29);
    this.wireViewEnabled = false;
    this.wireNoticeCooldownMs = 0;
    this.dungeonSystem = new DungeonSystem(this, {
      onTrapHitPlayer: (payload) => {
        this.handleTrapHitPlayer(payload);
      },
      onSpawnTrapProjectile: (input) => {
        this.projectilePool?.spawn(input);
      },
      onSpawnGuardian: (input) => {
        if (!this.enemyPool) {
          return false;
        }
        const ok = this.enemyPool.spawnEnemy(input.enemyId, input.tileX, input.tileY, true, {
          dungeonId: input.dungeonId,
          displayName: input.displayName,
        });
        if (ok) {
          eventBus.emit('hud:notice', {
            message: `★ ${input.displayName} uyandı! Yenerek Zindan Anahtarı kazan.`,
            tone: 'warning',
          });
          this.emitSnapshot(this.time.now, true);
        }
        return ok;
      },
      onDungeonDiscovered: (structure) => {
        eventBus.emit('DUNGEON_DISCOVERED', {
          dungeonId: structure.id,
          dungeonName: structure.name,
          discoveredCount: this.dungeonSystem?.getSnapshot().discoveredCount ?? 1,
        });
        eventBus.emit('hud:notice', {
          message: `Yeni Zindan Keşfedildi: ${structure.name} — Haritada (M) işaretlendi!`,
          tone: 'success',
        });
      },
      onSwapDungeonBlock: (tx, ty, oldId, newId) => {
        this.applyMechanismBlockSwap(tx, ty, oldId, newId);
      },
      onTriggerDungeonWire: (tx, ty, colorHex) => {
        if (this.activeWorld && this.wiringSystem) {
          this.wiringSystem.triggerSignalFrom(
            tx,
            ty,
            this.time.now,
            this.activeWorld,
            this.getWiringCallbacks(),
            colorHex
          );
        }
      },
      onSpawnAmbushEnemy: (input) => {
        if (!this.enemyPool) {
          return false;
        }
        return this.enemyPool.spawnEnemy(input.enemyId, input.tileX, input.tileY, input.isElite, {
          dungeonId: input.dungeonId,
          isAmbush: true,
        });
      },
      onCountAmbushEnemies: (dungeonId) => {
        return this.enemyPool?.countAmbushEnemies(dungeonId) ?? 0;
      },
      onDespawnAmbushEnemies: (dungeonId) => {
        return this.enemyPool?.despawnAmbushEnemies(dungeonId) ?? 0;
      },
      onAmbushCleared: () => {
        soundEngine.playSfx('boss_defeated');
        this.emitDungeonChanged();
        this.emitSnapshot(this.time.now, true);
      },
      onDungeonNotice: (message, tone) => {
        eventBus.emit('hud:notice', { message, tone });
      },
      onSpawnRoomEnemy: (input) => {
        if (!this.enemyPool) {
          return false;
        }
        return this.enemyPool.spawnEnemy(input.enemyId, input.tileX, input.tileY, input.isElite, {
          dungeonId: input.dungeonId,
        });
      },
      onElementSealVfx: (tx, ty, element, activated) => {
        const wx = (tx + 0.5) * TILE_SIZE;
        const wy = (ty + 0.5) * TILE_SIZE;
        this.particlePool?.emitCombatSparks(wx, wy, element, activated ? 14 : 6);
        if (activated) {
          soundEngine.playSfx('wire_pulse');
          this.combatVfxPool?.spawnShockwaveRing(wx, wy, 36, 0x38bdf8, 0xfef08a, true, 240);
        } else {
          soundEngine.playSfx('ui_click');
        }
      },
    });
    this.usedDungeonFeaturedItems.clear();
    this.dungeonSystem.bindStructures(gameManager.getActiveDungeonStructures(), initialWorld);
    this.activeBiomeDungeons = gameManager.getActiveBiomeDungeons();
    this.unlockedBiomeDungeonIds.clear();
    this.clearedMiniBossIds.clear();
    this.discoveredBiomeDungeonIds.clear();
    this.openedBiomeDungeonChestKeys.clear();
    this.spawnedBiomeDungeonIds.clear();
    this.activeFrostExpansion = gameManager.getActiveFrostExpansion();
    this.frostSanctumDiscovered = false;
    this.activeLightningExpansion = gameManager.getActiveLightningExpansion();
    this.stormSpireDiscovered = false;
    this.npcSystem = new NPCSystem(eventBus);
    this.npcSystem.setBiomeResolver((tx, ty) => {
      if (!this.activeWorld) {
        return 'starter_forest';
      }
      const cx = Math.max(0, Math.min(this.activeWorld.width - 1, Math.floor(tx)));
      const cy = Math.max(0, Math.min(this.activeWorld.height - 1, Math.floor(ty)));
      return getBiomeByNumericId(this.activeWorld.getBiomeId(cx, cy)).id;
    });
    this.npcPool = new NPCPool(this, NPC_POOL_CAPACITY);
    this.questSystem = new QuestSystem(eventBus, true);
    this.questSystem.setContextProviders({
      getIsNight: () => gameManager.getGameTime().isNight,
      getRetroContext: () => this.buildQuestRetroContext(),
    });
    this.worldEventSystem = new WorldEventSystem(eventBus);
    this.farmingSystem = new FarmingSystem();
    const initTime = gameManager.getGameTime();
    const initTotalMinutes = getTotalGameMinutes(initTime.day, initTime.minuteOfDay);
    this.farmingSystem.reset(initTotalMinutes);
    this.husbandrySystem = new HusbandrySystem();
    this.husbandrySystem.reset(initTotalMinutes);
    this.playerShopSystem = new PlayerShopSystem();
    this.lastShopTickTotalMin = initTotalMinutes;
    this.animalPool = new AnimalPool(this, ANIMAL_POOL_CAPACITY);
    this.fishingSystem = new FishingSystem();
    this.professionMastery = new ProfessionMasterySystem();
    this.museumSystem = new MuseumSystem();
    this.museumSystem.syncFromWorld(initialWorld);
    this.collectionSystem = new CollectionSystem(eventBus);
    this.collectionSystem.bindProviders({
      getPedestalCounts: () => this.museumSystem?.getCounts() ?? { total: 0, occupied: 0 },
      getDefeatedBossIds: () => this.bossSystem?.getDefeatedBossIds() ?? [],
    });
    this.collectionSystem.bindEvents();
    this.backfillCollectionFromCurrentState();
    this.pedestalDisplayGfx = this.add.graphics().setDepth(19);
    this.pedestalAnimTimeSec = 0;
    this.activeMealBuff = null;
    this.activeFoodBuffs = [];
    this.weatherStormFlashAlpha = 0;
    this.weatherStormThunderCooldownMs = 6500;
    this.respawnTile = null;
    this.lifeSystemsEmitAccumulatorMs = 0;
    this.animalSyncAccumulatorMs = 0;
    this.cropAnimTimeSec = 0;
    this.fishingAnimTimeSec = 0;
    this.waterDropletFx = [];
    this.cropOverlayGfx = this.add.graphics().setDepth(18);
    this.fishingGfx = this.add.graphics().setDepth(26);
    this.fishingAlertText = this.add
      .text(-9999, -9999, '!', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: 'rgba(180, 83, 9, 0.92)',
        padding: { left: 2, right: 2, top: 0, bottom: 0 },
      })
      .setResolution(2)
      .setScale(0.65)
      .setOrigin(0.5, 1)
      .setDepth(27)
      .setVisible(false);
    this.worldEventEmitAccumulatorMs = 0;
    this.worldEventAmbientRollCooldownSec = 90;
    this.activeMeteorVisuals = [];
    this.eventOverlayGfx = this.add.graphics().setScrollFactor(0).setDepth(45);
    this.meteorVisualGfx = this.add.graphics().setDepth(46);
    this.npcRoutineAccumulatorMs = 0;
    this.hasOwnedOrPlacedAnvil = false;
    // Boss PNG sprite sheets are loaded lazily on demand when a boss spawns (never blocking startup/MainMenu).
    this.bossEntity = new BossEntity(this, {
      onPhaseChanged: (currentHp, maxHp) => {
        const transitioned = this.bossSystem?.notifyBossHpChanged(currentHp, maxHp);
        if (transitioned) {
          soundEngine.playSfx('boss_warning', { bypassThrottle: true });
          this.triggerHitstop(45, 0.0038);
          const bossPos = this.bossEntity?.getHitTarget();
          const accentNum = Number.parseInt(
            (transitioned.accentHex ?? '#f97316').replace('#', ''),
            16
          );
          const safeAccent = Number.isFinite(accentNum) ? accentNum : 0xf97316;
          if (bossPos) {
            this.combatVfxPool?.spawnShockwaveRing(
              bossPos.x,
              bossPos.y,
              120,
              safeAccent,
              0xffffff,
              true,
              380
            );
            this.particlePool?.emitCelebration(bossPos.x, bossPos.y, safeAccent, 18);
          }
          const arenaHint =
            transitioned.arenaEffectId === 'armor_shattered'
              ? ' — ZIRH KIRILDI! (Zayıf Nokta)'
              : transitioned.arenaEffectId === 'supercell_storm'
                ? ' — ⚡ SÜPER HÜCRE!'
                : '';
          eventBus.emit('hud:notice', {
            message: `${this.bossSystem?.getActiveBoss()?.name ?? 'Boss'} — Aşama ${transitioned.phaseNumber}: ${transitioned.name}!${arenaHint}`,
            tone: 'warning',
          });
        }
        this.emitBossChanged();
        this.emitSnapshot(this.time.now, true);
      },
      onBossDefeated: (payload) => {
        this.handleBossDefeated(payload);
      },
      onBossHitPlayer: (ev) => this.handleBossHitPlayer(ev),
      onSpawnProjectile: (input) => {
        if (
          !input.customTextureKey &&
          input.kind === 'storm_bolt' &&
          this.svgTextureBaker &&
          this.bossEntity?.getBossData()?.id === 'air_guardian'
        ) {
          this.svgTextureBaker.ensureTexture(ART_TEXTURE_KEYS.VFX_LIGHTNING_SPEAR);
          this.projectilePool?.spawn({
            ...input,
            customTextureKey: ART_TEXTURE_KEYS.VFX_LIGHTNING_SPEAR,
            customFrameIndex: 0,
            customScale: this.svgTextureBaker.getDisplayScale(ART_TEXTURE_KEYS.VFX_LIGHTNING_SPEAR),
          });
          return;
        }
        this.projectilePool?.spawn(input);
      },
      onClearBossProjectiles: () => this.projectilePool?.clearEnemyProjectiles() ?? 0,
      onSummonMinions: (tilePositions, maxCount) => {
        this.handleBossSummonMinions(tilePositions, maxCount);
      },
      canSummonMinions: () =>
        this.enemyPool !== null && this.enemyPool.getActiveCount() < ENEMY_POOL_CAPACITY,
    });
    this.bossEntity.setElementReactionCallback((ev) => this.handleElementReaction(ev));
    this.projectilePool?.setCustomImpactCallback((x, y, frame, displayPx) => {
      this.bossEntity?.spawnCustomImpactVfx(x, y, frame, displayPx);
    });
    this.trainingDummy = new TrainingDummy(this);
    this.trainingDummy.setElementReactionCallback((ev) => this.handleElementReaction(ev));
    this.trainingDummy.spawnNear(
      initialWorld,
      initialResult.spawnTile.x,
      initialResult.spawnTile.y,
      'right'
    );
    this.particlePool = new ParticlePool(this, PARTICLE_POOL_CAPACITY);
    this.combatVfxPool = new CombatVfxPool(this, COMBAT_VFX_POOL_CAPACITY);
    this.modernVfxLayer = this.svgTextureBaker
      ? new ModernVfxLayer(this, this.svgTextureBaker, 37)
      : null;
    this.combatVfxPool.setModernVfxLayer(this.modernVfxLayer);
    this.bossEntity.setArtEngine(this.svgTextureBaker, this.modernVfxLayer);
    this.floatingTextPool = new FloatingTextPool(this, FLOATING_TEXT_POOL_CAPACITY);
    this.weaponSparkAccumMs = 0;
    this.bossEntity.setCombatVfxPool(this.combatVfxPool);
    this.bossEntity.setFloatingTextPool(this.floatingTextPool);
    this.trainingDummy.setFloatingTextPool(this.floatingTextPool);
    this.enemyPool.setFloatingTextPool(this.floatingTextPool);
    this.weatherSystem = new WeatherSystem(eventBus);
    this.weatherParticleAccumMs = 0;
    this.liquidShimmerGfx = this.add.graphics().setDepth(17).setBlendMode(Phaser.BlendModes.ADD);
    this.liquidShimmerAnimSec = 0;
    this.liquidShimmerScanAccumMs = 999;
    this.cachedLiquidSurfaceTiles = [];
    this.oreSenseGfx = this.add.graphics().setDepth(26);
    this.outerBarrierGfx = this.add.graphics().setDepth(27);
    this.outerBarrierAnimSec = 0;
    this.lastBarrierNoticeMs = -10_000;
    this.oreSenseAnimSec = 0;
    this.oreSenseScanAccumMs = 999;
    this.cachedOreSenseTiles = [];
    this.refreshAccessoryAbilities();
    this.lightGlowGfx = this.add.graphics().setDepth(18).setBlendMode(Phaser.BlendModes.ADD);
    this.mountSprite = this.add.sprite(0, 0, ASSET_KEYS.PLAYER_IDLE).setOrigin(0.5, 1).setDepth(19.5).setVisible(false);
    this.petSprite = this.add.sprite(0, 0, ASSET_KEYS.PLAYER_IDLE).setOrigin(0.5, 0.5).setDepth(21.5).setVisible(false);
    this.activePetId = null;
    this.petFrames = null;
    this.petPosInitialized = false;
    this.activeMountId = null;
    this.mountFrames = null;
    this.isMounted = false;
    this.mountChargeCooldownMs = 0;
    this.refreshCompanionBonuses(false);
    this.worldPropOverlayGfx = this.add.graphics().setDepth(18);
    this.worldPropAnimSec = 0;
    this.worldPropScanAccumMs = 999;
    this.cachedLiveWorldProps = [];
    this.applyGraphicsQuality(this.currentGraphicsQuality);
    this.hitstopRemainingMs = 0;
    this.lightGlowAnimSec = 0;
    this.lightGlowScanAccumMs = 999;
    this.cachedLightSources = [];
    this.biomeAmbientAccumMs = 0;
    this.playerCombat = new PlayerCombat(this);
    this.playerCombat.setParticlePool(this.particlePool);
    this.playerCombat.setCombatVfxPool(this.combatVfxPool);
    this.playerCombat.setFloatingTextPool(this.floatingTextPool);
    this.playerCombat.setElementalStrikeCallback((worldX, worldY, radiusPx, damageType) => {
      if (this.activeWorld && this.dungeonSystem) {
        const hit = this.dungeonSystem.handleElementalStrikeAt(
          worldX,
          worldY,
          radiusPx,
          damageType,
          this.activeWorld
        );
        if (hit) {
          this.emitDungeonChanged();
        }
      }
    });
    this.playerCombat.setHitstopCallback((durationMs, shakeIntensity) => {
      this.triggerHitstop(durationMs, shakeIntensity);
    });
    this.playerCombat.setGrimoireCastCallback(() => this.tryCastActiveGrimoire());
    this.playerCombat.setMinionCallbacks(
      (req) => {
        if (!this.minionPool) {
          return null;
        }
        const res = this.minionPool.summon(req, this.particlePool);
        this.emitCombatChanged();
        this.emitSnapshot(this.time.now, true);
        return res;
      },
      () => {
        const recalled = this.minionPool?.recallAll(this.particlePool) ?? 0;
        if (recalled > 0) {
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
        }
        return recalled;
      }
    );
    this.playerCombat.setInventoryConsumedCallback(() => {
      this.emitInventoryChanged();
      this.emitCombatChanged();
    });
    this.worldInteraction = new WorldInteractionSystem(this);
    this.wallet = createEmptyWallet();
    this.deathState = {
      isDead: false,
      lostCopper: 0,
      remainingCopper: 0,
      killedBy: '',
    };
    this.autoSpawnEnabled = true;
    this.godModeEnabled = false;
    this.playtestPluginEnabled = settingsManager.isPlaytestPluginEnabled();
    this.playtestNoclipEnabled = false;
    this.playtestTimeScale = 1;
    this.playtestAutoBotEnabled = false;
    this.playtestBotStatusLabel = 'Kapalı';
    this.playtestActiveTargetName = null;
    this.resetPlaytestTelemetry();
    this.playerHurtIframeMs = 0;
    this.spawnTimerMs = 6500;
    this.postKillGraceTimerMs = 0;
    this.combatEmitAccumulatorMs = 0;
    this.bossEmitAccumulatorMs = 0;
    this.lastBossHp = -1;
    this.lastBossPhase = 0;
    this.lastBossTelegraphKey = '';
    this.lastWasDashing = false;
    this.lastWasInvulnerable = false;
    this.lastDashCooldownActive = false;
    this.lastSpecialCooldownActive = false;
    this.lastInCombat = false;
    this.lastPlayerStatusSig = '';
    this.bindControlsAndEvents();

    void requestPersistentStorage().then((status) => {
      if (!this.isSceneAlive) {
        return;
      }
      this.storagePersistStatus = status;
      this.emitSnapshot(this.time.now, true);
    });

    this.applyActiveDifficulty(this.activeDifficulty);
    this.autoSaveState = createInitialAutoSaveState(this.time.now);
    void this.publishWorldList();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.handleShutdown, this);

    this.rescanNearbyStations(true);
    this.emitModalChanged();
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitBossChanged();
    this.emitExplorationChanged();
    this.emitDungeonChanged();
    this.emitNpcChanged();
    this.emitQuestsChanged();
    this.emitWorldEventsChanged();
    this.emitLifeSystemsChanged();
    this.emitCollectionChanged();
    this.emitPlayerShopChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('scene:ready', { sceneKey: GAME_SCENE_KEY });
  }

  public override update(time: number, delta: number): void {
    const rawDeltaMs = clampDeltaMs(delta);
    const clampedDeltaMs =
      this.playtestPluginEnabled && this.playtestTimeScale !== 1
        ? Math.min(100, rawDeltaMs * this.playtestTimeScale)
        : rawDeltaMs;
    const dtSec = clampedDeltaMs / 1000;

    if (rawDeltaMs > 0) {
      this.emaFrameTimeMs = this.emaFrameTimeMs * 0.88 + rawDeltaMs * 0.12;
    }
    this.svgTextureBaker?.stepQueue(4);
    this.modernVfxLayer?.update(clampedDeltaMs);

    const playing = gameManager.isPlaying();
    const isDead = this.deathState.isDead;
    this.player?.setDeadVisual(isDead);
    const canControlWorld =
      playing &&
      !isDead &&
      !this.isInventoryOpen &&
      !this.isCraftingOpen &&
      !this.isMapOpen &&
      !this.isNpcModalOpen &&
      !this.isQuestModalOpen &&
      !this.isCollectionModalOpen &&
      !this.isSpellbookOpen &&
      !this.isEnchantOpen &&
      !this.isPlayerShopOpen &&
      !this.isForgeOpen;
    if (!canControlWorld) {
      if (
        virtualInputBridge.moveLeft ||
        virtualInputBridge.moveRight ||
        virtualInputBridge.jumpHeld ||
        virtualInputBridge.primaryHeld ||
        virtualInputBridge.secondaryHeld ||
        virtualInputBridge.isTouchUiActive()
      ) {
        virtualInputBridge.resetAll();
      }
    }
    let inventoryDirty = false;
    let combatChanged = false;

    if (playing && this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - clampedDeltaMs);
      if (this.particlePool) {
        this.particlePool.update(dtSec);
      }
      this.updateBreathingLightGlow(dtSec, clampedDeltaMs);
      if (this.chunkPool) {
        this.chunkPool.update(this.cameras.main);
      }
      this.updateParallax(dtSec);
      if (this.snapshotThrottler.shouldEmit(time)) {
        this.emitSnapshot(time, false);
      }
      return;
    }

    if (playing) {
      gameManager.advanceGameTime(dtSec);
      this.spellSystem?.update(clampedDeltaMs);
      this.liquidSystem?.update(clampedDeltaMs);
      this.playerHurtIframeMs = Math.max(0, this.playerHurtIframeMs - clampedDeltaMs);
      this.player?.setIframeBlinkRemainingMs(this.playerHurtIframeMs);

      // Step Player Status Effects (1000ms Burn / Poison DoT ticks)
      if (!isDead && this.playerStatuses && this.characterStats) {
        const stepped = this.playerStatuses.update(clampedDeltaMs);
        if (stepped.ticks.length > 0) {
          const resistances = this.spellSystem?.getPlayerResistances(
            this.characterStats.getDerivedStats().equipmentResistances
          );
          const isShielded = this.playerStatuses.isShielded();
          for (const tick of stepped.ticks) {
            const dotCalc = calculateDamage({
              baseDamage: tick.power,
              damageType: tick.isFireElemental ? 'fire' : 'physical',
              critChance: 0,
              targetDefense: 0,
              targetResistances: tick.isFireElemental ? resistances : undefined,
              isTargetShielded: isShielded,
              randomFn: () => 0.99,
            });
            const effectiveBurnDmg = tick.isFireElemental
              ? Math.max(1, Math.round(dotCalc.finalDamage * this.activeCompanionBonuses.lavaDamageMultiplier))
              : dotCalc.finalDamage;
            if (!this.godModeEnabled) {
              this.characterStats.applyDamage(effectiveBurnDmg);
            }
            this.spellSystem?.notifyCombatActivity();
            if (this.player && this.playerCombat) {
              const colorHex = tick.isFireElemental ? '#fb923c' : '#4ade80';
              const tag = tick.isFireElemental ? 'Yanma' : 'Zehir';
              this.playerCombat.showPlayerFloatingText(
                this.player,
                this.godModeEnabled ? 'ÖLÜMSÜZ' : `-${effectiveBurnDmg} ${tag}`,
                colorHex
              );
              this.player.triggerFlash(tick.isFireElemental ? 0xfb923c : 0x4ade80, 110);
            }
            combatChanged = true;
            if (this.checkPlayerDeath(tick.isFireElemental ? 'Yanma' : 'Zehir')) {
              break;
            }
          }
        }
        if (stepped.expired.length > 0) {
          combatChanged = true;
        }
      }

      const { biomeEnv: activeBiomeEnv, biomePotions: activeBiomePotions } =
        this.resolveActiveBiomeEnvironment();

      // Combat-aware Mana Regeneration (out of combat: 6 + INT*0.4/s; in combat: 35%) + Accessory, Frost Sprite Pet & v4.5.0 Biome/Potion Mana Regen Multiplier
      if (!isDead && this.characterStats) {
        const intelligence = this.characterStats.getBaseStats().intelligence;
        const baseRegenPerSec = this.spellSystem
          ? this.spellSystem.getCurrentManaRegenPerSec(intelligence)
          : undefined;
        const manaMult =
          this.activeAccessoryAbilities.manaRegenMultiplier *
          (1 + this.activeCompanionBonuses.manaRegenBonusPct) *
          (1 +
            activeBiomeEnv.manaRegenMultiplierBonus +
            activeBiomePotions.manaRegenMultiplierBonus);
        const mealManaRegen = this.activeMealBuff?.manaRegenPerSec ?? 0;
        const regenPerSec =
          baseRegenPerSec !== undefined
            ? baseRegenPerSec * manaMult + mealManaRegen
            : mealManaRegen > 0
              ? mealManaRegen
              : undefined;
        if (this.characterStats.tickPassiveRegen(dtSec, regenPerSec)) {
          combatChanged = true;
        }
      }

      if (canControlWorld && this.player && this.activeWorld) {
        const derived = this.characterStats?.getDerivedStats();
        const statusSpeedMult = this.playerStatuses?.getMoveSpeedMultiplier() ?? 1;
        const statusTint = this.resolvePlayerStatusTint();
        const hasGrapplingHook = this.hasGrapplingHookInInventory();
        const aimWorldPoint = this.playerCombat?.getAimWorldPoint(this.player) ?? null;
        const playerInWater = this.isPlayerInBlock(BLOCK_ID.WATER);
        const playerInCobweb = this.isPlayerInBlock(BLOCK_ID.COBWEB);
        if (this.isMounted && (playerInWater || this.player.isClimbingOrGrappling())) {
          this.dismountPlayer(false);
        }
        const activeMount = this.isMounted ? this.activeCompanionBonuses.activeMount : null;
        const preBody = this.player.getBody();
        const footTileX = Math.max(
          0,
          Math.min(this.activeWorld.width - 1, Math.floor((preBody.x + preBody.width / 2) / TILE_SIZE))
        );
        const footTileY = Math.max(
          0,
          Math.min(this.activeWorld.height - 1, Math.floor((preBody.y + preBody.height + 1) / TILE_SIZE))
        );
        const footFgBlock = this.activeWorld.getFg(footTileX, footTileY);
        const playerOnIce =
          isBlockSlippery(footFgBlock) ||
          (activeBiomeEnv.frostSlipperyHint && footFgBlock === BLOCK_ID.SNOW_BLOCK);
        const heldVisual = this.resolvePlayerHeldItemVisual();
        const selectedHotbarItemId =
          this.inventorySystem?.getSelectedSlot()?.itemId ?? null;
        const offhandVisual = this.resolvePlayerOffhandLightVisual();
        const playerAmbientLightRatio = this.computePlayerAmbientLightRatio();
        const activeBounds = this.getActivePlayableBounds();
        const playtestBotDecision: AutoPlayBotDecision | null =
          this.playtestPluginEnabled &&
          this.playtestAutoBotEnabled &&
          !this.playtestNoclipEnabled
            ? this.computeLiveAutoPlayBotDecision(dtSec)
            : null;
        if (this.playtestPluginEnabled && !this.playtestAutoBotEnabled) {
          this.playtestBotStatusLabel = 'Kapalı';
          this.playtestActiveTargetName = null;
        }
        this.player.updateWithWorld(dtSec, this.activeWorld, {
          moveSpeedMultiplier:
            (derived?.moveSpeedMultiplier ?? 1) *
            this.activeCompanionBonuses.moveSpeedMultiplier *
            statusSpeedMult *
            activeBiomeEnv.moveSpeedMultiplier *
            (playerInCobweb ? 0.58 : 1),
          jumpVelocityMultiplier:
            this.activeCompanionBonuses.jumpVelocityMultiplier *
            activeBiomeEnv.jumpVelocityMultiplier,
          gravityMultiplier: activeBiomeEnv.gravityMultiplier,
          maxFallSpeedMultiplier: activeBiomeEnv.maxFallSpeedMultiplier,
          dashCooldownMs: derived?.dashCooldownMs ?? 1125,
          isBlocking: this.playerCombat?.isBlocking() ?? false,
          isStunned: this.playerStatuses?.isImmobilized() ?? false,
          isShielded: this.playerStatuses?.isShielded() ?? false,
          isInWater: playerInWater,
          underwaterSpeedBonusMultiplier: Math.max(
            selectedHotbarItemId === 'spear_tide_trident' ? 1.35 : 1,
            activeBiomeEnv.underwaterSpeedMultiplier
          ),
          isOnIce: playerOnIce,
          mountIceTraction: this.activeCompanionBonuses.iceTraction,
          isMounted: Boolean(activeMount),
          mountSaddleOffsetX: this.activeCompanionBonuses.saddleOffsetX,
          mountSaddleOffsetY: this.activeCompanionBonuses.saddleOffsetY,
          mountBobOffsetY: activeMount
            ? resolveMountFrameBobPx(activeMount.id, this.mountAnimFrame)
            : 0,
          mountFlight:
            activeMount && activeMount.flightFuelMaxSec > 0
              ? {
                  maxFuelSec: activeMount.flightFuelMaxSec,
                  regenPerSec: activeMount.flightFuelRegenPerSec,
                  liftAccel: activeMount.flightLiftAccel,
                  maxAscentSpeed: activeMount.flightMaxAscentSpeed,
                  glideMaxFallSpeed: activeMount.glideMaxFallSpeed,
                }
              : null,
          activeStatusTint: statusTint,
          externalPushVx: this.bossEntity?.getActiveArenaPushVx() ?? 0,
          hasGrapplingHook,
          aimWorldPoint: playtestBotDecision
            ? { x: playtestBotDecision.aimWorldX, y: playtestBotDecision.aimWorldY }
            : aimWorldPoint,
          armorVisuals: this.resolvePlayerArmorVisuals(),
          heldItemVisual: heldVisual,
          offhandLightVisual: offhandVisual,
          ambientLightRatio: playerAmbientLightRatio,
          graphicsQuality: this.currentGraphicsQuality,
          accessoryAbilities: this.activeAccessoryAbilities,
          activeTileBounds: {
            minTileX: activeBounds.minTileX,
            maxTileX: activeBounds.maxTileX,
            isLocked: activeBounds.isLocked,
          },
          onBarrierHit: (_side, worldX, worldY) => {
            this.handleOuterBarrierBlocked(worldX, worldY);
          },
          noclipFlight: this.playtestPluginEnabled && this.playtestNoclipEnabled,
          botInputOverride: playtestBotDecision
            ? {
                moveX: playtestBotDecision.moveX,
                jumpPressed: playtestBotDecision.jumpPressed,
                jumpHeld: playtestBotDecision.jumpHeld,
                dashPressed: playtestBotDecision.dashPressed,
                dashDirection: playtestBotDecision.dashDirection,
              }
            : null,
        });
        this.lastBotCombatDecision = playtestBotDecision;
        // v3.6.2: Periodic warm flame spark from equipped offhand light source
        if (offhandVisual) {
          this.offhandSparkTimerSec += dtSec;
          if (
            this.offhandSparkTimerSec >= 0.34 &&
            this.currentGraphicsQuality !== 'performance' &&
            (this.particlePool?.getActiveCount() ?? 0) < 60
          ) {
            this.offhandSparkTimerSec = 0;
            const b = this.player.getBody();
            const dir = b.facing === 'right' ? -1 : 1;
            const sparkX = b.x + b.width * 0.5 + dir * 7;
            const sparkY = b.y + b.height * 0.36;
            this.particlePool?.emitLightSourceEmber(sparkX, sparkY, false);
          }
        } else {
          this.offhandSparkTimerSec = 0;
        }
        // v3.6.2: Auto-clear lastDeathPos once the player returns within <= 6 tiles of death site
        if (this.lastDeathPos && !this.deathState.isDead) {
          const pTile = this.getPlayerCenterTile();
          const distTiles = Math.hypot(
            pTile.x - this.lastDeathPos.x,
            pTile.y - this.lastDeathPos.y
          );
          if (distTiles <= 6) {
            this.lastDeathPos = null;
            this.markWorldDirty();
            eventBus.emit('hud:notice', {
              message: 'Son ölüm noktasına ulaştın — harita işareti temizlendi.',
              tone: 'info',
            });
            this.emitSnapshot(this.time.now, true);
          }
        }
        const movedBody = this.player.getBody();
        const movedCenterX = movedBody.x + movedBody.width / 2;
        const movedFeetY = movedBody.y + movedBody.height;
        const polishEv = this.player.consumePolishEvents();
        if (polishEv.waterSplash) {
          this.particlePool?.emitWaterSplash(movedCenterX, movedFeetY);
          soundEngine.playSfx('mine_hit');
        }
        if (this.player.consumeSwimSplash()) {
          this.particlePool?.emitCombatSparks(
            movedCenterX,
            movedBody.y + movedBody.height * 0.65,
            'water',
            6
          );
        }
        if (this.player.consumeDashJustTriggered()) {
          soundEngine.playSfx('dash');
          this.particlePool?.emitDashTrail(
            movedCenterX,
            movedBody.y + movedBody.height / 2,
            movedBody.facing === 'left' ? -1 : 1
          );
          this.handleTutorialAction({ type: 'dash_or_move_jump', didDash: true });
        }
        if (polishEv.doubleJumped) {
          this.particlePool?.emitCloudPuff(movedCenterX, movedFeetY);
          soundEngine.playSfx('double_jump');
        }
        if (polishEv.wallJumped) {
          this.particlePool?.emitJumpLandDust(movedCenterX, movedFeetY, false);
          soundEngine.playSfx('dash');
        }
        if (polishEv.wallSlideDustDir !== 0 && this.currentGraphicsQuality !== 'performance') {
          this.particlePool?.emitWallSlideDust(
            movedCenterX,
            movedBody.y + movedBody.height * 0.55,
            polishEv.wallSlideDustDir
          );
        }
        if (polishEv.sprintDust && this.currentGraphicsQuality !== 'performance') {
          this.particlePool?.emitSprintStreak(
            movedCenterX,
            movedFeetY,
            movedBody.facing === 'left' ? -1 : 1
          );
        }
        if (movedBody.justJumped) {
          this.particlePool?.emitJumpLandDust(movedCenterX, movedFeetY, false);
          if (Math.abs(movedBody.vx) > 25) {
            this.handleTutorialAction({ type: 'dash_or_move_jump', didDash: false });
          }
        } else if (movedBody.justLanded) {
          this.particlePool?.emitJumpLandDust(movedCenterX, movedFeetY, true);
          if (polishEv.landedHard && this.currentGraphicsQuality !== 'performance') {
            this.particlePool?.emitJumpLandDust(movedCenterX, movedFeetY, true);
          }
          if (polishEv.landedFallTiles > FALL_DAMAGE_SAFE_TILES && !isDead && this.characterStats) {
            const fallMult = this.activeCompanionBonuses.fallDamageMultiplier;
            const leftFootX = Math.max(
              0,
              Math.min(this.activeWorld.width - 1, Math.floor((movedBody.x + 2) / TILE_SIZE))
            );
            const rightFootX = Math.max(
              0,
              Math.min(
                this.activeWorld.width - 1,
                Math.floor((movedBody.x + movedBody.width - 2) / TILE_SIZE)
              )
            );
            const landingFootY = Math.max(
              0,
              Math.min(this.activeWorld.height - 1, Math.floor((movedFeetY + 1) / TILE_SIZE))
            );
            const landedOnCloud =
              this.activeWorld.getFg(leftFootX, landingFootY) === BLOCK_ID.CLOUD_BLOCK ||
              this.activeWorld.getFg(rightFootX, landingFootY) === BLOCK_ID.CLOUD_BLOCK;
            if (landedOnCloud) {
              this.particlePool?.emitCloudPuff(movedCenterX, movedFeetY);
              this.particlePool?.emitFeatherGlint(movedCenterX, movedFeetY);
              this.playerCombat?.showPlayerFloatingText(
                this.player,
                '☁ Bulut Yumuşatması',
                '#e0f2fe'
              );
            } else if (this.activeAccessoryAbilities.fallDamageImmune || fallMult === 0) {
              this.particlePool?.emitFeatherGlint(movedCenterX, movedFeetY);
            } else if (!this.godModeEnabled) {
              const rawFallDmg = computeFallDamage(
                polishEv.landedFallTiles,
                false,
                this.activeAccessoryAbilities.fallDamageReductionRatio
              );
              const fallDmg = Math.max(0, Math.round(rawFallDmg * fallMult));
              if (fallDmg > 0) {
                this.characterStats.applyDamage(fallDmg);
                this.playerCombat?.showPlayerFloatingText(
                  this.player,
                  `-${fallDmg} Düşme`,
                  '#f87171'
                );
                this.player.triggerFlash(0xf87171, 140);
                this.player.triggerHurtAnim(220);
                soundEngine.playSfx('player_hurt');
                this.checkPlayerDeath('Yüksekten Düşme');
                combatChanged = true;
              }
            }
          }
        }
        if (polishEv.runningDust && this.currentGraphicsQuality !== 'performance') {
          this.particlePool?.emitRunningDust(
            movedCenterX,
            movedFeetY,
            movedBody.facing === 'left' ? -1 : 1
          );
        }
        // v2.0.0: Sparse floating weapon tip sparks for +3..+5 or gem-socketed weapons
        if (this.currentGraphicsQuality !== 'performance' && heldVisual && heldVisual.kind === 'weapon') {
          const tipPos = this.player.getWeaponTipWorldPosition();
          if (tipPos) {
            this.weaponSparkAccumMs += clampedDeltaMs;
            const sparkInterval = this.currentGraphicsQuality === 'high' ? 190 : 320;
            if (this.weaponSparkAccumMs >= sparkInterval) {
              this.weaponSparkAccumMs = 0;
              const sparkColor =
                heldVisual.gemColors && heldVisual.gemColors.length > 0
                  ? heldVisual.gemColors[0]
                  : 0xfacc15;
              this.particlePool?.emitWeaponSpark(tipPos.x, tipPos.y, sparkColor);
            }
          }
        }
      }

      if (playing && !isDead && this.player && this.activeWorld && this.characterStats) {
        if (this.stepLiquidPlayerHazards(clampedDeltaMs)) {
          combatChanged = true;
        }
      }

      if (this.player && this.activeWorld && this.explorationSystem) {
        const currentTile = this.getPlayerCenterTile();
        if (this.stepExplorationAtTile(currentTile.x, currentTile.y)) {
          combatChanged = true;
        }
      }
    }

    const playerBody = this.player ? this.player.getBody() : null;
    const onEnemyKilled = (ev: EnemyKilledEvent) => this.handleEnemyKilled(ev);

    const { biomeEnv: combatBiomeEnv } = this.resolveActiveBiomeEnvironment();
    if (this.playerCombat) {
      const nightOrUnderground = resolveNightOrUndergroundBonuses(
        this.activeAccessoryAbilities,
        gameManager.getGameTime().isNight,
        this.getCurrentPlayerLayer()
      );
      this.playerCombat.setSignatureCombatContext({
        meleeInflictsBurn: this.activeAccessoryAbilities.meleeInflictsBurn,
        nightOrUndergroundDamageRatio: nightOrUnderground.damageBonusRatio,
        nightOrUndergroundCritBonus: nightOrUnderground.critBonus,
        biomeFireDamageBonusRatio:
          combatBiomeEnv.fireDamageBonusRatio + (this.activeMealBuff?.fireDamageBonus ?? 0),
        biomeCritBonus: combatBiomeEnv.critChanceBonus,
      });
      const armorPen = this.activeAccessoryAbilities.armorPenetration;
      this.enemyPool?.setPlayerArmorPenetration(armorPen);
      this.bossEntity?.setPlayerArmorPenetration(armorPen);
      this.trainingDummy?.setPlayerArmorPenetration(armorPen);

      const activeBotCombat =
        this.playtestPluginEnabled &&
        this.playtestAutoBotEnabled &&
        !this.playtestNoclipEnabled &&
        this.lastBotCombatDecision
          ? {
              aimWorldX: this.lastBotCombatDecision.aimWorldX,
              aimWorldY: this.lastBotCombatDecision.aimWorldY,
              firePrimary: this.lastBotCombatDecision.attackPrimary,
            }
          : null;
      const combatUpdate = this.playerCombat.update(
        dtSec,
        canControlWorld,
        this.player,
        this.inventorySystem,
        this.characterStats,
        this.projectilePool,
        this.trainingDummy,
        this.playerStatuses?.isImmobilized() ?? false,
        this.enemyPool,
        onEnemyKilled,
        this.bossEntity,
        activeBotCombat
      );
      this.lastBotCombatDecision = null;
      if (combatUpdate.combatTriggered) {
        this.spellSystem?.notifyCombatActivity();
        this.handleTutorialAction({ type: 'attack_or_cast_spell' });
      }
      if (combatUpdate.meaningfulChange || combatUpdate.combatTriggered) {
        combatChanged = true;
      }
    }

    if (playing && this.playtestPluginEnabled) {
      this.stepPlaytestTelemetry(dtSec);
    }

    if (playing && this.projectilePool && this.activeWorld) {
      const wrapVampiricTarget = (target: ProjectileHitTarget): ProjectileHitTarget => ({
        ...target,
        onProjectileHit: (hit) => {
          target.onProjectileHit(hit);
          if (hit.sourceName.startsWith('Taret:')) {
            eventBus.emit('QUEST_MILESTONE', { milestoneId: 'turret_hit_enemy' });
          }
          if (hit.vampiricHealHp && hit.vampiricHealHp > 0 && this.playerCombat) {
            this.playerCombat.tryTriggerVampiricHeal(target.id ?? 'target', hit.vampiricHealHp);
            combatChanged = true;
          }
        },
      });
      const playerTargets: ProjectileHitTarget[] = [];
      const dummyTarget = this.trainingDummy?.getHitTarget();
      if (dummyTarget) {
        playerTargets.push(wrapVampiricTarget(dummyTarget));
      }
      if (this.bossEntity) {
        const bossTargets = this.bossEntity.getHitTargets();
        for (let i = 0; i < bossTargets.length; i += 1) {
          playerTargets.push(wrapVampiricTarget(bossTargets[i]));
        }
      }
      if (this.enemyPool) {
        const enemyTargets = this.enemyPool.getHitTargets(onEnemyKilled);
        for (let i = 0; i < enemyTargets.length; i += 1) {
          playerTargets.push(wrapVampiricTarget(enemyTargets[i]));
        }
      }
      if (this.dungeonSystem) {
        const sealTargets = this.dungeonSystem.getElementSealProjectileTargets(this.activeWorld);
        for (let i = 0; i < sealTargets.length; i += 1) {
          playerTargets.push(sealTargets[i]);
        }
      }

      const enemyTargetPlayer: ProjectileHitTarget | null =
        !this.deathState.isDead && playerBody
          ? {
              id: 'player',
              x: playerBody.x + playerBody.width / 2,
              y: playerBody.y + playerBody.height / 2,
              radiusPx: 9,
              onProjectileHit: (hit) => {
                if (this.handleEnemyProjectileHitPlayer(hit)) {
                  combatChanged = true;
                }
              },
            }
          : null;

      const playerAnchor =
        playerBody && this.player && this.playerCombat
          ? (() => {
              const handX = playerBody.x + playerBody.width / 2;
              const handY = playerBody.y + playerBody.height * 0.45;
              const aimPt = this.playerCombat.getAimWorldPoint(this.player) ?? {
                x: handX + (playerBody.facing === 'left' ? -120 : 120),
                y: handY,
              };
              return {
                handX,
                handY,
                cursorX: aimPt.x,
                cursorY: aimPt.y,
                holdingYoyo: this.playerCombat.isHoldingYoyo(),
              };
            })()
          : null;

      this.projectilePool.update(
        dtSec,
        this.activeWorld,
        playerTargets,
        enemyTargetPlayer,
        playerAnchor
      );

      if (this.minionPool && playerBody) {
        this.minionPool.update(
          dtSec,
          playerBody.x + playerBody.width / 2,
          playerBody.y + playerBody.height / 2,
          playerBody.facing === 'left' ? -1 : 1,
          playerTargets,
          this.projectilePool,
          this.particlePool
        );
      }
    }

    if (playing && this.enemyPool && this.activeWorld && playerBody && this.projectilePool) {
      const playerCenterX = playerBody.x + playerBody.width / 2;
      const playerCenterY = playerBody.y + playerBody.height / 2;
      this.enemyPool.update(
        dtSec,
        this.activeWorld,
        playerCenterX,
        playerCenterY,
        !this.deathState.isDead,
        this.projectilePool,
        (ev) => {
          if (this.handleEnemyMeleeHitPlayer(ev)) {
            combatChanged = true;
          }
        },
        onEnemyKilled,
        playerBody.facing === 'left' ? -1 : 1
      );
      if (this.autoSpawnEnabled && !this.deathState.isDead) {
        this.stepAmbientSpawning(clampedDeltaMs);
      }
    }

    if (playing && this.bossEntity && this.bossEntity.isActive() && this.activeWorld && playerBody) {
      const playerCenterX = playerBody.x + playerBody.width / 2;
      const playerCenterY = playerBody.y + playerBody.height / 2;
      let bossDirty = false;
      try {
        bossDirty = this.bossEntity.update(
          clampedDeltaMs,
          this.activeWorld,
          playerCenterX,
          playerCenterY,
          !this.deathState.isDead,
          this.playerHurtIframeMs
        );
      } catch (err: unknown) {
        console.error('[GameScene] Boss update error recovered safely without freezing loop:', err);
      }

      if (this.bossEntity.isActive()) {
        const bossTile = this.bossEntity.getCenterTile();
        const playerTile = this.getPlayerCenterTile();
        const despawnCheck = shouldBossDespawn(
          bossTile.x,
          bossTile.y,
          playerTile.x,
          playerTile.y,
          !this.deathState.isDead
        );

        if (despawnCheck.shouldDespawn) {
          const bossName = this.bossEntity.getBossData()?.name ?? 'Boss';
          this.despawnAllBosses(
            despawnCheck.reason === 'player_dead' ? 'player_dead' : 'out_of_range',
            despawnCheck.reason === 'player_dead' ? 'player_dead' : 'out_of_range'
          );
          eventBus.emit('hud:notice', {
            message:
              despawnCheck.reason === 'out_of_range'
                ? `${bossName} uzaklaştığın için geri çekildi.`
                : `${bossName} savaş alanından çekildi.`,
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        } else {
          const snap = this.bossEntity.getActiveSnapshot();
          if (snap) {
            const telegraphKey = snap.activeTelegraph?.attackId ?? '';
            const immediateBossChange =
              bossDirty ||
              snap.phaseNumber !== this.lastBossPhase ||
              telegraphKey !== this.lastBossTelegraphKey;

            if (immediateBossChange) {
              this.bossEmitAccumulatorMs = 0;
              this.emitBossChanged();
            } else if (
              snap.hp !== this.lastBossHp ||
              snap.activeTelegraph !== null ||
              snap.activeStatusEffects.length > 0
            ) {
              this.bossEmitAccumulatorMs += clampedDeltaMs;
              if (this.bossEmitAccumulatorMs >= UI_SNAPSHOT_MIN_INTERVAL_MS) {
                this.bossEmitAccumulatorMs = 0;
                this.emitBossChanged();
              }
            }
          }
        }
      }
    } else if (this.bossEntity && !this.bossEntity.isActive()) {
      this.bossEntity.ensureCleanedWhenInactive();
    }

    if (playing && this.dungeonSystem && this.activeWorld && playerBody) {
      const pTileX = (playerBody.x + playerBody.width / 2) / TILE_SIZE;
      const pTileY = (playerBody.y + playerBody.height / 2) / TILE_SIZE;
      const dungeonDirty = this.dungeonSystem.update(
        clampedDeltaMs,
        this.activeWorld,
        pTileX,
        pTileY,
        !this.deathState.isDead
      );
      if (dungeonDirty) {
        this.emitDungeonChanged();
        this.emitSnapshot(this.time.now, true);
      }
    }

    if (playing && this.wiringSystem && this.activeWorld) {
      const actorRects: WiringActorRect[] = [];
      if (playerBody && !this.deathState.isDead) {
        actorRects.push({
          x: playerBody.x,
          y: playerBody.y,
          width: playerBody.width,
          height: playerBody.height,
        });
      }
      const enemyRects = this.enemyPool?.getActiveEnemyRects();
      if (enemyRects) {
        for (let i = 0; i < enemyRects.length; i += 1) {
          actorRects.push(enemyRects[i]);
        }
      }
      this.wiringSystem.update(
        clampedDeltaMs,
        this.time.now,
        this.activeWorld,
        actorRects,
        this.getWiringCallbacks()
      );
      this.renderWiringOverlay(this.time.now);
    } else if (this.wiringOverlayGfx) {
      this.wiringOverlayGfx.clear();
    }

    if (playing && this.activeWorld && this.projectilePool && this.turretRuntimeMap.size > 0) {
      this.stepBaseDefenseTurrets(dtSec);
    }

    if (playing && this.trainingDummy) {
      this.trainingDummy.update(dtSec);
    }

    if (playing && this.npcPool && this.activeWorld) {
      this.npcPool.update(dtSec, this.activeWorld, {
        enemies: this.enemyPool?.getActiveEnemyPositions() ?? [],
        onGuardFireProjectile: (originX, originY, targetX, targetY) => {
          if (!this.projectilePool) {
            return;
          }
          const dx = targetX - originX;
          const dy = targetY - originY;
          const dist = Math.hypot(dx, dy) || 1;
          const speed = 285;
          this.projectilePool.spawn({
            owner: 'player',
            kind: 'bow_arrow',
            x: originX,
            y: originY,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed - 18,
            damage: 22,
            damageType: 'physical',
            isCrit: false,
            label: 'Muhafız Oku',
            knockbackStrength: 6,
            sourceName: 'Varek · Muhafız',
          });
          soundEngine.playSfx('bow_shot');
        },
      });
      this.npcRoutineAccumulatorMs += clampedDeltaMs;
      if (this.npcRoutineAccumulatorMs >= 500 && this.npcSystem) {
        this.npcRoutineAccumulatorMs = 0;
        this.npcSystem.syncLivePositions(this.npcPool.getLiveTilePositions());
        const routineChanged = this.npcSystem.updateRoutineStates({
          isNight: gameManager.getGameTime().isNight,
          activeBossPresent: this.bossEntity?.isActive() ?? false,
          guardDefending: this.npcPool.getGuardNearbyThreatCount() > 0,
        });
        if (routineChanged) {
          this.emitNpcChanged();
        }
      }
    }

    if (playing && this.worldEventSystem) {
      this.stepWorldEvents(dtSec, clampedDeltaMs);
    }
    this.renderWorldEventVisuals(dtSec);

    let mealHpRegen = 0;
    if (playing && this.activeFoodBuffs.length > 0) {
      const prevBuffs = this.activeFoodBuffs;
      const nextBuffs = tickActiveFoodBuffs(prevBuffs, clampedDeltaMs);
      this.activeFoodBuffs = nextBuffs;
      const nextAggregated = aggregateActiveFoodBuffs(nextBuffs);
      this.activeMealBuff = nextAggregated;

      if (nextAggregated && nextAggregated.hpRegenPerSec) {
        mealHpRegen = nextAggregated.hpRegenPerSec;
      }

      if (nextBuffs.length !== prevBuffs.length) {
        const nextIds = new Set(nextBuffs.map((b) => b.itemId));
        const expiredNames = prevBuffs
          .filter((b) => !nextIds.has(b.itemId))
          .map((b) => b.name);
        if (this.characterStats && this.inventorySystem) {
          this.characterStats.setActiveMealBuff(
            this.activeMealBuff,
            this.inventorySystem.getFullSnapshot(null).equipment
          );
        }
        combatChanged = true;
        this.lifeSystemsEmitAccumulatorMs = 0;
        this.emitLifeSystemsChanged();
        if (expiredNames.length > 0) {
          eventBus.emit('hud:notice', {
            message: `Yemek etkisi sona erdi: ${expiredNames.join(', ')}`,
            tone: 'info',
          });
        }
      } else {
        this.lifeSystemsEmitAccumulatorMs += clampedDeltaMs;
        if (this.lifeSystemsEmitAccumulatorMs >= 1000) {
          this.lifeSystemsEmitAccumulatorMs = 0;
          this.emitLifeSystemsChanged();
        }
      }
    } else {
      this.lifeSystemsEmitAccumulatorMs = 0;
    }

    const armorSetHpRegen = this.characterStats?.getDerivedStats().setHpRegenPerSec ?? 0;
    const playerInWaterForRegen = this.isPlayerInBlock(BLOCK_ID.WATER);
    const waterShellRegen = playerInWaterForRegen
      ? this.activeAccessoryAbilities.inWaterHpRegenPerSec
      : 0;
    const totalPassiveHpRegen =
      (mealHpRegen +
        armorSetHpRegen +
        this.activeAccessoryAbilities.hpRegenPerSec +
        this.activeCompanionBonuses.hpRegenPerSec +
        waterShellRegen +
        combatBiomeEnv.naturalHpRegenPerSec) *
      (1 + combatBiomeEnv.regenMultiplierBonus);
    if (playing && !isDead && totalPassiveHpRegen > 0 && this.characterStats) {
      if (this.characterStats.tickMealHpRegen(dtSec, totalPassiveHpRegen)) {
        combatChanged = true;
      }
    }
    if (
      playing &&
      combatBiomeEnv.emitSolarWindParticles &&
      playerBody &&
      this.currentGraphicsQuality !== 'performance' &&
      (this.particlePool?.getActiveCount() ?? 0) < 60 &&
      Math.random() < dtSec * 3.5
    ) {
      const px = playerBody.x + (Math.random() - 0.5) * 180;
      const py = playerBody.y - 20 + (Math.random() - 0.5) * 90;
      this.particlePool?.emitWeaponSpark(px, py, 0xfacc15);
    }
    if (
      playing &&
      !isDead &&
      this.activeAccessoryAbilities.periodicHealPulseHp > 0 &&
      this.activeAccessoryAbilities.periodicHealPulseSec > 0 &&
      this.characterStats
    ) {
      this.periodicHealPulseAccumMs += clampedDeltaMs;
      const pulseIntervalMs = this.activeAccessoryAbilities.periodicHealPulseSec * 1000;
      if (this.periodicHealPulseAccumMs >= pulseIntervalMs) {
        this.periodicHealPulseAccumMs -= pulseIntervalMs;
        const healAmount = this.activeAccessoryAbilities.periodicHealPulseHp;
        const healed = this.characterStats.heal(healAmount);
        if (healed > 0) {
          if (this.player) {
            this.playerCombat?.showPlayerFloatingText(
              this.player,
              `+${healed} Uçurum Nabzı`,
              '#2dd4bf'
            );
          }
          combatChanged = true;
        }
      }
    } else {
      this.periodicHealPulseAccumMs = 0;
    }
    if (playing && playerBody) {
      this.updateCompanionAndMountVisuals(dtSec, clampedDeltaMs, playerBody, isDead);
    }

    if (playing && this.animalPool && this.activeWorld) {
      this.animalPool.update(dtSec, this.activeWorld);
      this.animalSyncAccumulatorMs += clampedDeltaMs;
      if (this.animalSyncAccumulatorMs >= 500 && this.husbandrySystem) {
        this.animalSyncAccumulatorMs = 0;
        this.husbandrySystem.syncPositionsFromPool(this.animalPool.getLivePositions());
      }
    }

    if (playing && this.fishingSystem && this.fishingSystem.isActive() && playerBody) {
      const pTileX = Math.floor((playerBody.x + playerBody.width / 2) / TILE_SIZE);
      const pTileY = Math.floor((playerBody.y + playerBody.height / 2) / TILE_SIZE);
      const activeSlot = this.inventorySystem?.getSelectedSlot() ?? null;
      const activeDef = activeSlot ? getItemById(activeSlot.itemId) : undefined;
      const holdingRod = activeDef?.toolRole === 'fishing_rod' && !isDead && canControlWorld;
      const fishingTick = this.fishingSystem.update(clampedDeltaMs, pTileX, pTileY, holdingRod);
      if (fishingTick.changed) {
        if (fishingTick.event === 'bite_started') {
          soundEngine.playSfx('water_splash', { bypassThrottle: true });
          soundEngine.playSfx('fish_bite', { bypassThrottle: true });
          if (this.player) {
            this.playerCombat?.showPlayerFloatingText(this.player, 'BALIK VURDU!', '#fde047');
          }
          eventBus.emit('hud:notice', {
            message: '❗ Balık vurdu! Çekmek için tıkla!',
            tone: 'warning',
          });
        } else if (fishingTick.event === 'bite_missed') {
          eventBus.emit('hud:notice', {
            message: 'Balık kaçtı! Tekrar dene.',
            tone: 'info',
          });
        } else if (fishingTick.event === 'cancelled_far') {
          eventBus.emit('hud:notice', {
            message: 'Sudan çok uzaklaştın — olta çekildi.',
            tone: 'info',
          });
        }
        this.emitLifeSystemsChanged();
      }
    }

    this.renderCropVisuals(dtSec);
    this.renderFishingVisuals(dtSec, playerBody);
    this.renderPedestalVisuals(dtSec);
    this.renderOuterRealmBarriers(dtSec);

    if (this.worldInteraction) {
      const interactBounds = this.getActivePlayableBounds();
      const placedItem = this.worldInteraction.update(
        dtSec,
        canControlWorld,
        this.activeWorld,
        this.chunkPool,
        playerBody,
        this.inventorySystem,
        this.chestSystem,
        this.npcPool
          ? (worldX, worldY) => this.npcPool?.findNpcAtWorldPoint(worldX, worldY) ?? null
          : null,
        {
          extraMiningSpeedMultiplier:
            1 +
            (this.activeMealBuff?.miningSpeedBonus ?? 0) +
            this.activeAccessoryAbilities.miningSpeedBonusRatio +
            combatBiomeEnv.miningSpeedBonusRatio,
          hasMatureCropAt: (tx, ty) => this.farmingSystem?.hasMatureCropAt(tx, ty) ?? false,
          animalHitTest: this.animalPool
            ? (worldX, worldY) => this.animalPool?.findAnimalAtWorldPoint(worldX, worldY) ?? null
            : undefined,
          isFishingActive: this.fishingSystem?.isActive() ?? false,
          canBreakShopStallAt: (tx, ty) => this.playerShopSystem?.canBreakStallAt(tx, ty) ?? true,
          canMineDungeonTileAt: (tx, ty) =>
            canMineDungeonTile(
              tx,
              ty,
              this.activeBiomeDungeons,
              this.unlockedBiomeDungeonIds
            ),
          smartCursorEnabled: this.smartCursorEnabled,
          activePlayableBounds: {
            minTileX: interactBounds.minTileX,
            maxTileX: interactBounds.maxTileX,
            isLocked: interactBounds.isLocked,
          },
          onBarrierBlocked: (tx, ty) => {
            this.handleOuterBarrierBlocked((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE);
          },
          onPickaxeDeflect: (tx, ty, requiredPower, currentPower, showFloatingText) => {
            this.particlePool?.emitCombatSparks(
              (tx + 0.5) * TILE_SIZE,
              (ty + 0.5) * TILE_SIZE,
              0xe2e8f0,
              7
            );
            if (
              showFloatingText &&
              typeof requiredPower === 'number' &&
              typeof currentPower === 'number'
            ) {
              this.floatingTextPool?.spawn(
                (tx + 0.5) * TILE_SIZE,
                ty * TILE_SIZE - 4,
                `⛏ %${currentPower}/%${requiredPower}`,
                '#fbbf24',
                'damage'
              );
            }
          },
        }
      );
      if (placedItem) {
        inventoryDirty = true;
      }
    }

    // Clear one-shot virtual touch edges after PlayerController, PlayerCombat and WorldInteractionSystem consumed them
    virtualInputBridge.clearFrameEdges();

    if (playing && this.droppedItemPool) {
      const collectedAny = this.droppedItemPool.update(
        dtSec,
        this.activeWorld,
        playerBody,
        this.inventorySystem,
        computeEffectiveMagnetMultiplier(
          this.activeAccessoryAbilities,
          this.activeCompanionBonuses.magnetRadiusBonusPct
        )
      );
      if (collectedAny) {
        inventoryDirty = true;
      }
    }

    if (playing && this.particlePool) {
      this.stepBiomeAmbientParticles(clampedDeltaMs);
      this.stepLightSourceEmbers(clampedDeltaMs);
      this.stepWeatherParticles(clampedDeltaMs);
      this.particlePool.update(dtSec);
    }

    if (playing && this.combatVfxPool) {
      this.combatVfxPool.update(clampedDeltaMs);
    }
    if (playing && this.floatingTextPool) {
      this.floatingTextPool.update(dtSec);
    }

    this.updateBreathingLightGlow(dtSec, clampedDeltaMs);
    this.updateLiquidSurfaceShimmer(dtSec, clampedDeltaMs);
    this.updateOreSenseOverlay(dtSec, clampedDeltaMs);
    this.updateLiveWorldPropsOverlay(dtSec, clampedDeltaMs);

    // Emit combat:changed immediately on state transitions or throttled <= 4 Hz while timers tick
    if (this.player && this.playerCombat) {
      const dash = this.player.getDashState();
      const cStatus = this.playerCombat.getStatus();
      const dashCooldownActive = dash.cooldownRemainingMs > 0;
      const specialCooldownActive = cStatus.specialCooldownRemainingMs > 0;
      const inCombat = this.spellSystem?.isInCombat() ?? false;
      const statusSig = this.playerStatuses?.getSnapshotSignature() ?? '';
      const hasSpellTimers = this.spellSystem?.hasActiveTimers() ?? false;
      const hasPlayerStatuses = (this.playerStatuses?.getCount() ?? 0) > 0;

      if (
        dash.isDashing !== this.lastWasDashing ||
        dash.isInvulnerable !== this.lastWasInvulnerable ||
        dashCooldownActive !== this.lastDashCooldownActive ||
        specialCooldownActive !== this.lastSpecialCooldownActive ||
        inCombat !== this.lastInCombat ||
        statusSig !== this.lastPlayerStatusSig
      ) {
        this.lastWasDashing = dash.isDashing;
        this.lastWasInvulnerable = dash.isInvulnerable;
        this.lastDashCooldownActive = dashCooldownActive;
        this.lastSpecialCooldownActive = specialCooldownActive;
        this.lastInCombat = inCombat;
        this.lastPlayerStatusSig = statusSig;
        combatChanged = true;
      }

      if (combatChanged) {
        this.combatEmitAccumulatorMs = 0;
        this.emitCombatChanged();
      } else if (
        dashCooldownActive ||
        specialCooldownActive ||
        cStatus.bowChargeRatio > 0 ||
        hasSpellTimers ||
        hasPlayerStatuses
      ) {
        this.combatEmitAccumulatorMs += clampedDeltaMs;
        if (this.combatEmitAccumulatorMs >= UI_SNAPSHOT_MIN_INTERVAL_MS) {
          this.combatEmitAccumulatorMs = 0;
          this.emitCombatChanged();
        }
      } else {
        this.combatEmitAccumulatorMs = 0;
      }
    }

    // Tile-change gated proximity scan (5-block stations + 8-block chests); emits ONLY on real change
    const proximityChanged = this.rescanNearbyStations(false);

    if (inventoryDirty) {
      this.emitInventoryChanged();
      this.emitCraftingChanged();
    } else if (proximityChanged) {
      this.emitCraftingChanged();
    }

    this.updatePlayerDynamicLight();

    if (this.chunkPool) {
      this.chunkPool.update(this.cameras.main);
    }

    this.updateParallax(dtSec);

    if (
      playing &&
      shouldTriggerAutoSave(this.autoSaveState, time, {
        isPlaying: playing,
        isHardcoreDead: this.isHardcoreDead(),
        hasActiveSlot: this.activeSlotId.length > 0,
      })
    ) {
      void this.performAutoSave('interval_30s');
    }

    if (this.snapshotThrottler.shouldEmit(time)) {
      this.emitSnapshot(time, false);
    }
  }

  private computeSpawnAndHorizon(result: WorldGenerationResult): void {
    const spawnPos = getSpawnPixelPosition(result.spawnTile);
    this.spawnPixelX = spawnPos.x;
    this.spawnPixelY = spawnPos.y;
    this.horizonY = (result.spawnTile.y + 1) * TILE_SIZE + 18;
  }

  private buildBackdrop(): void {
    const cam = this.cameras.main;
    this.parallaxBg = new BiomeParallaxBackground(this);
    this.parallaxBg.refreshPixelBackgrounds();
    this.parallaxBg.setGraphicsQuality(this.currentGraphicsQuality);
    this.parallaxBg.resize(cam.width, cam.height, this.currentZoom);
  }

  private applySkyAmbience(_ambientSkyFactor: number): void {
    this.updateParallax(0);
  }

  private buildPlayerAndCamera(world: WorldData): void {
    this.player = new PlayerController(
      this,
      this.spawnPixelX,
      this.spawnPixelY,
      settingsManager.getKeyBindings()
    );
    this.player.attachHeroPixelSprite();

    const defaults = resolveDefaultOuterRealmsState(
      this.activeWorldResult?.metadata.worldGenVersion ?? WORLD_GEN_VERSION,
      world.width,
      world.size
    );
    this.worldPlayableBounds = normalizeWorldPlayableBounds(
      world.width,
      this.activeWorldResult?.worldPlayableBounds ?? defaults.worldPlayableBounds
    );
    this.outerRealmsUnlocked = defaults.outerRealmsUnlocked;

    const cam = this.cameras.main;
    this.applyActiveWorldBounds();
    cam.setZoom(this.computeEffectiveZoom(this.currentZoom, cam.width, cam.height));
    cam.setRoundPixels(true);
    cam.centerOn(this.spawnPixelX + 7, this.spawnPixelY - 22);
    cam.startFollow(this.player.getSprite(), true, 0.14, 0.14);
    cam.setFollowOffset(0, 22);
  }

  private applyNewWorld(world: WorldData, result: WorldGenerationResult): void {
    this.activeWorld = world;
    this.activeWorldResult = result;
    this.activeFrostExpansion = gameManager.getActiveFrostExpansion();
    this.frostSanctumDiscovered = false;
    this.activeLightningExpansion = gameManager.getActiveLightningExpansion();
    this.stormSpireDiscovered = false;
    this.computeSpawnAndHorizon(result);

    const defaults = resolveDefaultOuterRealmsState(
      result.metadata.worldGenVersion ?? WORLD_GEN_VERSION,
      world.width,
      world.size
    );
    this.worldPlayableBounds = normalizeWorldPlayableBounds(
      world.width,
      result.worldPlayableBounds ?? defaults.worldPlayableBounds
    );
    this.outerRealmsUnlocked = defaults.outerRealmsUnlocked;

    const cam = this.cameras.main;
    this.applyActiveWorldBounds();

    if (this.player) {
      this.player.reset(this.spawnPixelX, this.spawnPixelY);
    }

    cam.centerOn(this.spawnPixelX + 7, this.spawnPixelY - 22);
    this.resizeBackdrop(cam.width, cam.height);

    if (this.chunkPool) {
      this.chunkPool.bindWorld(world, cam, gameManager.getGameTime().ambientSkyFactor);
    }

    this.worldInteraction?.resetForNewWorld();
    this.droppedItemPool?.reset();
    this.projectilePool?.clearAll();
    this.minionPool?.recallAll();
    this.enemyPool?.clearAll();
    this.bossEntity?.despawn();
    this.bossSystem?.clearActiveBossSilent();
    this.bossSystem?.resetProgression();
    this.playerCombat?.clearInput();
    this.wallet = createEmptyWallet();
    this.deathState = {
      isDead: false,
      lostCopper: 0,
      remainingCopper: 0,
      killedBy: '',
    };
    this.playerHurtIframeMs = 0;
    this.spawnTimerMs = 6500;
    this.postKillGraceTimerMs = 0;
    this.chestSystem?.clear();
    this.seedUndergroundCabinChests(result);
    this.seedSkyIslandChests(result);
    this.inventorySystem?.resetToStarterKit();
    this.craftingSystem?.resetToStarterState();
    if (this.craftingSystem && this.inventorySystem) {
      this.craftingSystem.syncDiscoveryFromInventory(this.inventorySystem);
    }
    if (this.characterStats && this.inventorySystem) {
      this.characterStats.reset(this.inventorySystem.getFullSnapshot(null).equipment);
    }
    this.isMounted = false;
    this.petPosInitialized = false;
    this.mountSprite?.setVisible(false);
    this.player?.setRiderVisualOffsetY(0);
    this.player?.resetMountFlightState(0);
    this.refreshAccessoryAbilities();
    this.oreSenseGfx?.clear();
    this.cachedOreSenseTiles = [];
    this.applyActiveDifficulty(this.activeDifficulty);
    this.spellSystem?.reset();
    this.totalElementReactions = 0;
    this.syncSpellUnlocks(true);
    this.playerStatuses?.clear();
    this.trainingDummy?.spawnNear(world, result.spawnTile.x, result.spawnTile.y, 'right');
    this.deltaTracker?.clear();
    this.liquidSystem?.setWorld(world);
    this.breathMs = 10_000;
    this.isPlayerSubmerged = false;
    this.waterBreathingRemainingMs = 0;
    this.drowningTickAccumMs = 0;
    this.lavaHazardTickAccumMs = 0;
    this.lastEmittedBreathPct = 100;
    this.lastEmittedWaterBreathingSec = 0;
    this.totalEnemiesKilled = 0;
    this.hasOwnedOrPlacedAlchemyTable = false;
    this.hasCaughtFish = false;
    this.discoveredBiomes.clear();
    this.discoveredBiomes.add('starter_forest');
    this.explorationSystem?.resetForNewWorld(world, result.spawnTile.x, result.spawnTile.y);
    this.usedDungeonFeaturedItems.clear();
    this.dungeonSystem?.bindStructures(gameManager.getActiveDungeonStructures(), world);
    this.activeBiomeDungeons = gameManager.getActiveBiomeDungeons();
    this.unlockedBiomeDungeonIds.clear();
    this.clearedMiniBossIds.clear();
    this.discoveredBiomeDungeonIds.clear();
    this.openedBiomeDungeonChestKeys.clear();
    this.spawnedBiomeDungeonIds.clear();
    this.wiringSystem?.clear();
    this.wiringSystem?.rescanWorldMechanisms(world);
    this.seedDungeonWiredTiles(gameManager.getActiveDungeonWiredTiles());
    this.wiringOverlayGfx?.clear();
    this.wireViewEnabled = false;
    this.turretRuntimeMap.clear();
    this.displayStandMap.clear();
    this.hasEmittedNpcHappyMilestone = false;
    this.achievementsState = {
      unlockedIds: [],
      unlockedAt: {},
      stats: { ...DEFAULT_ACHIEVEMENT_STATS },
    };
    this.achievementStats = { ...DEFAULT_ACHIEVEMENT_STATS };
    this.achievementToastQueue = [];
    this.activeAchievementToast = null;
    this.activeAchievementToastExpiresMs = 0;
    this.lastAchievementEvalMs = 0;
    this.npcSystem?.reset();
    this.npcPool?.clearAll();
    this.questSystem?.reset();
    this.worldEventSystem?.reset();
    const resetTime = gameManager.getGameTime();
    const resetTotalMin = getTotalGameMinutes(resetTime.day, resetTime.minuteOfDay);
    this.farmingSystem?.reset(resetTotalMin);
    this.rescanSaplingsFromWorld(world, resetTotalMin);
    this.husbandrySystem?.reset(resetTotalMin);
    this.playerShopSystem?.reset();
    this.lastShopTickTotalMin = resetTotalMin;
    this.devToolsUsed = false;
    this.animalPool?.clearAll();
    this.fishingSystem?.cancel();
    this.fishingGfx?.clear();
    this.fishingAlertText?.setVisible(false);
    this.professionMastery?.reset();
    this.museumSystem?.reset();
    this.museumSystem?.syncFromWorld(world);
    this.collectionSystem?.reset();
    this.backfillCollectionFromCurrentState();
    this.rebuildPedestalVisuals();
    this.activeMealBuff = null;
    this.activeFoodBuffs = [];
    this.weatherStormFlashAlpha = 0;
    this.weatherStormThunderCooldownMs = 6500;
    this.respawnTile = null;
    this.lastDeathPos = null;
    this.waterDropletFx = [];
    this.cropOverlayGfx?.clear();
    this.activeMeteorVisuals = [];
    this.eventOverlayGfx?.clear();
    this.meteorVisualGfx?.clear();
    this.weatherSystem?.reset();
    this.parallaxBg?.snapToBiome('starter_forest');
    this.cachedLiquidSurfaceTiles = [];
    this.liquidShimmerGfx?.clear();
    this.liquidShimmerScanAccumMs = 999;
    this.combatVfxPool?.clear();
    this.floatingTextPool?.clear();
    this.cachedLiveWorldProps = [];
    this.worldPropOverlayGfx?.clear();
    this.worldPropScanAccumMs = 999;
    this.hasOwnedOrPlacedAnvil = false;
    this.closeAllModals();
    this.rescanNearbyStations(true);

    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitBossChanged();
    this.emitExplorationChanged();
    this.emitDungeonChanged();
    this.emitNpcChanged();
    this.emitQuestsChanged();
    this.emitWorldEventsChanged();
    this.emitLifeSystemsChanged();
    this.emitCollectionChanged();
    this.emitPlayerShopChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private applyLoadedSaveData(data: SaveData, sizeBytes: number): void {
    this.activeSlotId = data.id || DEFAULT_SAVE_SLOT_ID;
    this.activeWorldName = normalizeWorldName(data.metadata.worldName);
    this.applyActiveDifficulty(data.metadata.difficulty);
    this.autoSaveState = {
      ...createInitialAutoSaveState(this.time.now),
      lastSavedIso: data.metadata.savedAtIso,
      lastSavedAtMs: this.time.now,
    };

    const restored = saveManager.restoreWorldFromSave(data);
    this.activeWorld = restored.world;
    this.activeWorldResult = restored.result;
    this.activeFrostExpansion = restored.frostExpansion;
    this.frostSanctumDiscovered = Boolean(
      data.collection?.discoveredIds?.includes('structure:frost_sanctum')
    );
    this.activeLightningExpansion = restored.lightningExpansion;
    this.stormSpireDiscovered = Boolean(
      data.collection?.discoveredIds?.includes('structure:storm_spire')
    );
    this.combatVfxPool?.clear();
    this.floatingTextPool?.clear();
    this.cachedLiveWorldProps = [];
    this.worldPropOverlayGfx?.clear();
    this.worldPropScanAccumMs = 999;
    this.computeSpawnAndHorizon(restored.result);

    gameManager.applyLoadedWorld(
      restored.world,
      restored.result,
      data.gameTime,
      restored.dungeonStructures,
      restored.frostExpansion,
      restored.lightningExpansion,
      restored.dungeonVersion,
      restored.dungeonWiredTiles,
      restored.biomeDungeons
    );

    const defaults = resolveDefaultOuterRealmsState(
      restored.result.metadata.worldGenVersion ?? WORLD_GEN_VERSION,
      restored.world.width,
      restored.world.size
    );
    const hasUnlockingBossDefeated = (data.progression?.defeatedBossIds ?? []).some((id: string) =>
      shouldUnlockOuterRealms(id)
    );
    this.worldPlayableBounds = normalizeWorldPlayableBounds(
      restored.world.width,
      data.worldPlayableBounds ?? defaults.worldPlayableBounds
    );
    this.outerRealmsUnlocked =
      typeof data.outerRealmsUnlocked === 'boolean'
        ? data.outerRealmsUnlocked || hasUnlockingBossDefeated
        : defaults.outerRealmsUnlocked || hasUnlockingBossDefeated;

    const cam = this.cameras.main;
    this.applyActiveWorldBounds();

    if (this.player) {
      this.player.setPositionAndFacing(data.player.x, data.player.y, data.player.facing);
    }

    cam.centerOn(data.player.x + 6, data.player.y - 24);
    this.resizeBackdrop(cam.width, cam.height);

    const skyFactor = gameManager.getGameTime().ambientSkyFactor;
    this.applySkyAmbience(skyFactor);
    this.hasEmittedNpcHappyMilestone = false;
    this.rebuildBaseDefenseCachesFromWorld(
      restored.world,
      data.turretStates,
      data.displayStands
    );
    if (this.chunkPool) {
      this.chunkPool.bindWorld(restored.world, cam, skyFactor);
    }

    this.worldInteraction?.resetForNewWorld();
    this.droppedItemPool?.reset();
    this.projectilePool?.clearAll();
    this.minionPool?.recallAll();
    this.enemyPool?.clearAll();
    this.bossEntity?.despawn();
    this.bossSystem?.clearActiveBossSilent();
    this.bossSystem?.restoreProgression(data.progression);
    this.playerCombat?.clearInput();
    this.wallet = normalizeWallet(data.player.wallet);
    this.deathState = {
      isDead: false,
      lostCopper: 0,
      remainingCopper: this.wallet.copper,
      killedBy: '',
    };
    this.playerHurtIframeMs = 1000;
    this.spawnTimerMs = 6500;
    this.postKillGraceTimerMs = 0;
    this.inventorySystem?.restoreState(data.inventory);
    this.chestSystem?.restoreAll(data.chests);
    this.craftingSystem?.restoreState(data.progression);
    if (this.craftingSystem && this.bossSystem) {
      for (const defeatedId of this.bossSystem.getDefeatedBossIds()) {
        this.craftingSystem.unlockBossRewardRecipes(defeatedId);
      }
    }
    if (this.characterStats && this.inventorySystem) {
      this.characterStats.restoreState(
        data.player,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
    }
    this.isMounted = false;
    this.petPosInitialized = false;
    this.mountSprite?.setVisible(false);
    this.player?.setRiderVisualOffsetY(0);
    this.player?.resetMountFlightState(0);
    this.refreshAccessoryAbilities();
    this.oreSenseGfx?.clear();
    this.cachedOreSenseTiles = [];
    this.spellSystem?.reset();
    this.spellSystem?.restoreUnlockedSpells(data.player.unlockedSpellIds);
    this.spellSystem?.restoreActiveSpells(data.player.activeSpells);
    this.totalElementReactions = 0;
    this.syncSpellUnlocks(true);
    this.playerStatuses?.clear();
    const loadedTile = this.getPlayerCenterTile();
    this.trainingDummy?.spawnNear(
      restored.world,
      loadedTile.x,
      loadedTile.y,
      data.player.facing
    );
    this.deltaTracker?.loadFromEntries(data.worldDelta);
    this.liquidSystem?.setWorld(restored.world);
    this.breathMs = 10_000;
    this.isPlayerSubmerged = false;
    this.waterBreathingRemainingMs = 0;
    this.drowningTickAccumMs = 0;
    this.lavaHazardTickAccumMs = 0;
    this.lastEmittedBreathPct = 100;
    this.lastEmittedWaterBreathingSec = 0;

    this.explorationSystem?.restoreFromSave(
      restored.world,
      data.exploration,
      data.progression.discoveredBiomes,
      loadedTile.x,
      loadedTile.y
    );
    this.usedDungeonFeaturedItems.clear();
    this.dungeonSystem?.bindStructures(
      restored.dungeonStructures,
      restored.world,
      data.dungeons
    );
    this.activeBiomeDungeons = restored.biomeDungeons;
    const normDungeonProgress = normalizeDungeonProgress(data.dungeonProgress);
    this.unlockedBiomeDungeonIds = new Set(
      normDungeonProgress.unlockedDungeonIds as BiomeDungeonId[]
    );
    this.clearedMiniBossIds = new Set(normDungeonProgress.clearedMiniBossIds);
    this.discoveredBiomeDungeonIds = new Set(
      (normDungeonProgress.discoveredDungeonIds ?? []) as BiomeDungeonId[]
    );
    this.openedBiomeDungeonChestKeys = new Set(normDungeonProgress.openedChestKeys ?? []);
    this.spawnedBiomeDungeonIds.clear();
    for (const dungeon of this.activeBiomeDungeons) {
      if (this.unlockedBiomeDungeonIds.has(dungeon.id)) {
        for (const gateTile of dungeon.sealGateTiles) {
          if (
            restored.world.inBounds(gateTile.x, gateTile.y) &&
            restored.world.getFg(gateTile.x, gateTile.y) === BLOCK_ID.DUNGEON_SEAL_GATE
          ) {
            restored.world.setFg(gateTile.x, gateTile.y, BLOCK_ID.DUNGEON_SEAL_GATE_OPEN);
          }
        }
      }
    }
    this.wiringSystem?.restoreSaveData(data.wiring, restored.world);
    if (!data.wiring && restored.dungeonWiredTiles.length > 0) {
      this.seedDungeonWiredTiles(restored.dungeonWiredTiles);
    }
    this.wiringOverlayGfx?.clear();
    this.wireViewEnabled = false;
    this.npcSystem?.restoreSaveData(data.npcs, this.craftingSystem ?? undefined);
    this.npcPool?.clearAll();
    this.questSystem?.restoreSaveData(data.quests);
    this.worldEventSystem?.restoreSaveData(data.worldEvents);
    const normalizedLife = normalizeLifeSystemsSaveData(data.lifeSystems);
    const loadedTime = gameManager.getGameTime();
    const loadedTotalMin = getTotalGameMinutes(loadedTime.day, loadedTime.minuteOfDay);
    this.farmingSystem?.loadFromSave(normalizedLife.crops, loadedTotalMin);
    this.rescanSaplingsFromWorld(restored.world, loadedTotalMin);
    this.husbandrySystem?.loadFromSave(normalizedLife.animals, loadedTotalMin);
    this.playerShopSystem?.restoreState(data.playerShop);
    this.lastShopTickTotalMin = loadedTotalMin;
    this.devToolsUsed = Boolean(data.metadata.devToolsUsed);
    this.animalPool?.clearAll();
    if (this.husbandrySystem && this.animalPool) {
      this.animalPool.syncFromAnimals(this.husbandrySystem.getAllAnimals(), loadedTotalMin);
    }
    this.fishingSystem?.cancel();
    this.fishingGfx?.clear();
    this.fishingAlertText?.setVisible(false);
    this.professionMastery?.loadFromSave(normalizedLife.masteries);
    this.respawnTile = normalizedLife.respawnTile;
    const restoredFoodBuffs =
      data.activeFoodBuffs && data.activeFoodBuffs.length > 0
        ? [...data.activeFoodBuffs]
        : normalizedLife.activeFoodBuffs && normalizedLife.activeFoodBuffs.length > 0
          ? [...normalizedLife.activeFoodBuffs]
          : normalizedLife.activeMealBuff
            ? [{ ...normalizedLife.activeMealBuff }]
            : [];
    this.activeFoodBuffs = restoredFoodBuffs;
    this.activeMealBuff = aggregateActiveFoodBuffs(this.activeFoodBuffs);
    this.weatherStormFlashAlpha = 0;
    this.weatherStormThunderCooldownMs = 6500;
    this.waterDropletFx = [];
    this.cropOverlayGfx?.clear();
    if (this.characterStats && this.inventorySystem) {
      this.characterStats.setActiveMealBuff(
        this.activeMealBuff,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
    }
    this.activeMeteorVisuals = [];
    this.eventOverlayGfx?.clear();
    this.meteorVisualGfx?.clear();

    this.discoveredBiomes.clear();
    const restoredBiomeIds = this.explorationSystem?.getDiscoveredBiomeIds() ?? data.progression.discoveredBiomes;
    for (const biome of restoredBiomeIds) {
      this.discoveredBiomes.add(biome);
    }
    if (this.discoveredBiomes.size === 0) {
      this.discoveredBiomes.add('starter_forest');
    }
    this.syncSpellUnlocks(true);

    this.questSystem?.syncRetroactiveProgress(this.buildQuestRetroContext());

    this.museumSystem?.restore(data.collection?.pedestals ?? [], restored.world);
    this.collectionSystem?.restore(data.collection);
    this.backfillCollectionFromCurrentState();
    this.rebuildPedestalVisuals();

    this.tutorialState = normalizeTutorialState(data.tutorial, { isLegacySave: true });
    this.lastDeathPos = data.lastDeathPos ? { ...data.lastDeathPos } : null;
    this.achievementsState = normalizeAchievementsSaveData(data.achievements);
    this.achievementStats = {
      ...DEFAULT_ACHIEVEMENT_STATS,
      ...(this.achievementsState.stats ?? {}),
    };
    this.achievementToastQueue = [];
    this.activeAchievementToast = null;
    this.activeAchievementToastExpiresMs = 0;
    this.evaluateAndBroadcastAchievements(this.time.now, true);

    this.weatherSystem?.loadFromSave(
      data.weather,
      getTotalGameMinutes(data.gameTime.day, data.gameTime.minuteOfDay),
      data.weatherState
    );
    this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
    this.cachedLiquidSurfaceTiles = [];
    this.liquidShimmerGfx?.clear();
    this.liquidShimmerScanAccumMs = 999;

    this.lastSaveSizeBytes = sizeBytes;
    this.closeAllModals();
    gameManager.setState('PLAYING');
    this.rescanNearbyStations(true);

    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitBossChanged();
    this.emitExplorationChanged();
    this.emitDungeonChanged();
    this.emitNpcChanged();
    this.emitQuestsChanged();
    this.emitWorldEventsChanged();
    this.emitLifeSystemsChanged();
    this.emitCollectionChanged();
    this.emitPlayerShopChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private getPlayerCenterTile(): { readonly x: number; readonly y: number } {
    if (!this.player) {
      return { x: 0, y: 0 };
    }
    const body = this.player.getBody();
    return {
      x: Math.floor((body.x + body.width / 2) / TILE_SIZE),
      y: Math.floor((body.y + body.height / 2) / TILE_SIZE),
    };
  }

  private rescanNearbyStations(force: boolean): boolean {
    if (!this.activeWorld || !this.player) {
      return false;
    }
    const tile = this.getPlayerCenterTile();
    if (!force && tile.x === this.lastStationScanTileX && tile.y === this.lastStationScanTileY) {
      return false;
    }

    this.lastStationScanTileX = tile.x;
    this.lastStationScanTileY = tile.y;

    const nextStations = scanNearbyStations(this.activeWorld, tile.x, tile.y, STATION_SCAN_RADIUS);
    const nextSig = serializeNearbyStationsKey(nextStations);
    const nextNearbyChestCount = this.chestSystem
      ? getNearbyChestKeys(this.chestSystem.serializeAll(), tile.x, tile.y, NEARBY_CHEST_RADIUS)
          .length
      : 0;

    const changed =
      force ||
      nextSig !== this.lastNearbyStationsSig ||
      nextNearbyChestCount !== this.lastNearbyChestCount;

    this.nearbyStations = nextStations;
    this.lastNearbyStationsSig = nextSig;
    this.lastNearbyChestCount = nextNearbyChestCount;
    return changed;
  }

  private hasBlockingModalOpen(): boolean {
    return (
      this.isInventoryOpen ||
      this.isCraftingOpen ||
      this.isMapOpen ||
      this.isNpcModalOpen ||
      this.isQuestModalOpen ||
      this.isCollectionModalOpen ||
      this.isSpellbookOpen ||
      this.isEnchantOpen ||
      this.isPlayerShopOpen ||
      this.isForgeOpen ||
      this.activeChestKey !== null
    );
  }

  private closeAllModals(): void {
    const wasOpen = this.hasBlockingModalOpen();
    if (!wasOpen) {
      return;
    }
    this.isInventoryOpen = false;
    this.activeChestKey = null;
    this.isCraftingOpen = false;
    this.isMapOpen = false;
    this.isNpcModalOpen = false;
    this.isQuestModalOpen = false;
    this.isCollectionModalOpen = false;
    this.isSpellbookOpen = false;
    this.isEnchantOpen = false;
    this.isPlayerShopOpen = false;
    this.isForgeOpen = false;
    this.emitModalChanged();
    this.emitInventoryChanged();
  }

  private setInventoryModalOpen(open: boolean, chestKey: string | null): void {
    const nextOpen = open;
    const nextChestKey = open ? chestKey : null;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;
    if (
      this.isInventoryOpen === nextOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isInventoryOpen = nextOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.handleTutorialAction({ type: 'open_inventory' });
    }

    this.emitModalChanged();
    this.emitInventoryChanged();
  }

  private setCraftingModalOpen(
    open: boolean,
    stationFilter?: StationType | 'all' | 'hand'
  ): void {
    const nextOpen = open;
    const nextFilter = stationFilter ?? (nextOpen ? 'all' : this.craftingStationFilter);
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isCraftingOpen === nextOpen &&
      this.craftingStationFilter === nextFilter &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isCraftingOpen = nextOpen;
    this.craftingStationFilter = nextFilter;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.rescanNearbyStations(true);
      this.emitCraftingChanged();
    }

    this.emitModalChanged();
  }

  private setMapModalOpen(open: boolean): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isMapOpen === nextOpen &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isMapOpen = nextOpen;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.emitExplorationChanged();
    }

    this.emitModalChanged();
  }

  private setNpcModalOpen(open: boolean, npcId?: NpcId): void {
    const nextOpen = open;
    const nextNpcId = npcId ?? this.activeNpcId;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isNpcModalOpen === nextOpen &&
      this.activeNpcId === nextNpcId &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isNpcModalOpen = nextOpen;
    this.activeNpcId = nextNpcId;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      eventBus.emit('NPC_INTERACTED', { npcId: nextNpcId });
      this.emitNpcChanged();
      this.emitInventoryChanged();
    }

    this.emitModalChanged();
  }

  private setQuestModalOpen(open: boolean): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isQuestModalOpen === nextOpen &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isQuestModalOpen = nextOpen;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.questSystem?.syncRetroactiveProgress(this.buildQuestRetroContext());
      this.emitQuestsChanged();
      this.handleTutorialAction({ type: 'open_codex_or_journal' });
    }

    this.emitModalChanged();
  }

  private setCollectionModalOpen(
    open: boolean,
    options?: { readonly tab?: CodexTabId; readonly itemId?: string | null }
  ): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    const nextTab: CodexTabId = options?.tab ?? this.collectionInitialTab;
    const nextItemId: string | null =
      options && 'itemId' in options ? (options.itemId ?? null) : nextOpen ? this.collectionInitialItemId : null;

    if (
      this.isCollectionModalOpen === nextOpen &&
      this.collectionInitialTab === nextTab &&
      this.collectionInitialItemId === nextItemId &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isCollectionModalOpen = nextOpen;
    this.collectionInitialTab = nextTab;
    this.collectionInitialItemId = nextItemId;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.backfillCollectionFromCurrentState();
      this.emitCollectionChanged();
      this.handleTutorialAction({ type: 'open_codex_or_journal' });
    }

    this.emitModalChanged();
  }

  private setSpellbookModalOpen(open: boolean): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isSpellbookOpen === nextOpen &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isSpellbookOpen = nextOpen;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.syncSpellUnlocks(true);
      this.emitCombatChanged();
    }

    this.emitModalChanged();
  }

  private setEnchantModalOpen(open: boolean): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;
    const nextForgeOpen = nextOpen ? false : this.isForgeOpen;

    if (
      this.isEnchantOpen === nextOpen &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen &&
      this.isForgeOpen === nextForgeOpen
    ) {
      return;
    }

    this.isEnchantOpen = nextOpen;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;
    this.isForgeOpen = nextForgeOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.emitInventoryChanged();
      this.emitCombatChanged();
    }

    this.emitModalChanged();
  }

  private setPlayerShopModalOpen(open: boolean): void {
    const nextOpen = open;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;

    if (
      this.isPlayerShopOpen === nextOpen &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen
    ) {
      return;
    }

    this.isPlayerShopOpen = nextOpen;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    if (nextOpen) {
      this.isForgeOpen = false;
    }

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.emitInventoryChanged();
      this.emitCombatChanged();
      this.emitPlayerShopChanged();
    }

    this.emitModalChanged();
  }

  private setForgeModalOpen(open: boolean, tab?: ForgeTab): void {
    const nextOpen = open;
    const nextTab = tab ?? this.forgeInitialTab;
    const nextInventoryOpen = nextOpen ? false : this.isInventoryOpen;
    const nextChestKey = nextOpen ? null : this.activeChestKey;
    const nextCraftingOpen = nextOpen ? false : this.isCraftingOpen;
    const nextMapOpen = nextOpen ? false : this.isMapOpen;
    const nextNpcOpen = nextOpen ? false : this.isNpcModalOpen;
    const nextQuestOpen = nextOpen ? false : this.isQuestModalOpen;
    const nextCollectionOpen = nextOpen ? false : this.isCollectionModalOpen;
    const nextSpellbookOpen = nextOpen ? false : this.isSpellbookOpen;
    const nextEnchantOpen = nextOpen ? false : this.isEnchantOpen;
    const nextPlayerShopOpen = nextOpen ? false : this.isPlayerShopOpen;

    if (
      this.isForgeOpen === nextOpen &&
      this.forgeInitialTab === nextTab &&
      this.isInventoryOpen === nextInventoryOpen &&
      this.activeChestKey === nextChestKey &&
      this.isCraftingOpen === nextCraftingOpen &&
      this.isMapOpen === nextMapOpen &&
      this.isNpcModalOpen === nextNpcOpen &&
      this.isQuestModalOpen === nextQuestOpen &&
      this.isCollectionModalOpen === nextCollectionOpen &&
      this.isSpellbookOpen === nextSpellbookOpen &&
      this.isEnchantOpen === nextEnchantOpen &&
      this.isPlayerShopOpen === nextPlayerShopOpen
    ) {
      return;
    }

    this.isForgeOpen = nextOpen;
    this.forgeInitialTab = nextTab;
    this.isInventoryOpen = nextInventoryOpen;
    this.activeChestKey = nextChestKey;
    this.isCraftingOpen = nextCraftingOpen;
    this.isMapOpen = nextMapOpen;
    this.isNpcModalOpen = nextNpcOpen;
    this.isQuestModalOpen = nextQuestOpen;
    this.isCollectionModalOpen = nextCollectionOpen;
    this.isSpellbookOpen = nextSpellbookOpen;
    this.isEnchantOpen = nextEnchantOpen;
    this.isPlayerShopOpen = nextPlayerShopOpen;

    if (nextOpen) {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.rescanNearbyStations(true);
      this.emitCraftingChanged();
      this.emitInventoryChanged();
      this.emitCombatChanged();
    }

    this.emitModalChanged();
  }

  private emitModalChanged(): void {
    eventBus.emit('ui:modalChanged', {
      inventoryOpen: this.isInventoryOpen,
      activeChestKey: this.activeChestKey,
      craftingOpen: this.isCraftingOpen,
      craftingStationFilter: this.craftingStationFilter,
      mapOpen: this.isMapOpen,
      npcOpen: this.isNpcModalOpen,
      activeNpcId: this.activeNpcId,
      questOpen: this.isQuestModalOpen,
      collectionOpen: this.isCollectionModalOpen,
      collectionInitialTab: this.collectionInitialTab,
      collectionInitialItemId: this.collectionInitialItemId,
      spellbookOpen: this.isSpellbookOpen,
      enchantOpen: this.isEnchantOpen,
      playerShopOpen: this.isPlayerShopOpen,
      forgeOpen: this.isForgeOpen,
      forgeInitialTab: this.forgeInitialTab,
    });
  }

  private getCurrentSettlementTierLabel(): string {
    const housed = this.npcSystem?.getHousedCount() ?? 0;
    if (housed >= 7) return 'Şehir';
    if (housed >= 5) return 'Kasaba';
    if (housed >= 3) return 'Köy';
    if (housed >= 2) return 'Karakol';
    if (housed >= 1) return 'Kamp';
    return 'Yalnız';
  }

  private emitPlayerShopChanged(): void {
    if (!this.playerShopSystem) {
      return;
    }
    const isDay = !gameManager.getGameTime().isNight;
    eventBus.emit(
      'playerShop:changed',
      this.playerShopSystem.getSnapshot(this.getCurrentSettlementTierLabel(), isDay)
    );
  }

  private applyGraphicsQuality(quality: GraphicsQuality): void {
    this.currentGraphicsQuality = quality;
    const profile = getGraphicsQualityProfile(quality);
    this.particlePool?.setActiveBudget(profile.particleBudget);
    this.combatVfxPool?.setGraphicsQuality(quality);
    this.parallaxBg?.setGraphicsQuality(quality);
    this.lightGlowScanAccumMs = 999;
    this.liquidShimmerScanAccumMs = 999;
    this.worldPropScanAccumMs = 999;
    if (profile.maxLightHalos <= 0) {
      this.cachedLightSources = [];
      this.lightGlowGfx?.clear();
    }
    if (quality === 'performance') {
      this.cachedLiquidSurfaceTiles = [];
      this.liquidShimmerGfx?.clear();
      this.cachedLiveWorldProps = [];
      this.worldPropOverlayGfx?.clear();
    }
  }

  private buildShopVisitContext(time = gameManager.getGameTime()) {
    const housedNpcIds = this.npcSystem?.getHousedNpcIds() ?? [];
    const settlementTier = getSettlementTierFromHousedCount(housedNpcIds.length);
    return {
      settlementTier,
      isDay: !time.isNight,
      day: time.day,
      minuteOfDay: time.minuteOfDay,
      housedNpcIds,
    };
  }

  private handlePlayerShopSale(sale: {
    readonly buyerNpcId: NpcId;
    readonly buyerName: string;
    readonly itemId: string;
    readonly itemName: string;
    readonly count: number;
    readonly totalCopper: number;
  }): void {
    eventBus.emit('PLAYER_SHOP_SALE', {
      buyerNpcId: sale.buyerNpcId,
      buyerName: sale.buyerName,
      itemId: sale.itemId,
      itemName: sale.itemName,
      count: sale.count,
      totalCopper: sale.totalCopper,
    });
    soundEngine.playSfx('pickup');
    eventBus.emit('hud:notice', {
      message: `🛒 ${sale.buyerName}, dükkânından ${sale.count}× ${sale.itemName} satın aldı (+${formatCopperCoins(sale.totalCopper)} kasaya eklendi)!`,
      tone: 'success',
    });
    this.emitPlayerShopChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
  }

  private emitCollectionChanged(): void {
    this.collectionSystem?.emitSnapshot();
    const snap = this.collectionSystem?.getSnapshot();
    if (snap) {
      const discoveredCount = snap.discoveredItemIds.length;
      if (discoveredCount > 0) {
        eventBus.emit('QUEST_MILESTONE', {
          milestoneId: 'codex_15_items',
          count: discoveredCount,
        });
      }
      const hasTier2 = Object.values(snap.enemyKillCounts).some((kills) => kills >= 5);
      if (hasTier2) {
        eventBus.emit('QUEST_MILESTONE', { milestoneId: 'bestiary_tier2', count: 1 });
      }
    }
  }

  private backfillCollectionFromCurrentState(): void {
    if (!this.collectionSystem) {
      return;
    }
    const ownedItemIds: string[] = [];
    if (this.inventorySystem) {
      const state = this.inventorySystem.serializeState();
      for (const s of state.hotbar) {
        if (s) {
          ownedItemIds.push(s.itemId);
        }
      }
      for (const s of state.main) {
        if (s) {
          ownedItemIds.push(s.itemId);
        }
      }
      for (const eq of Object.values(state.equipment)) {
        if (eq) {
          ownedItemIds.push(eq.itemId);
        }
      }
    }
    if (this.chestSystem) {
      const cabinChestKeys = new Set<string>();
      const cabins = this.activeWorldResult?.undergroundCabins ?? [];
      for (const cabin of cabins) {
        cabinChestKeys.add(makeChestKey(cabin.chestX, cabin.chestY));
      }
      for (const chest of this.chestSystem.serializeAll()) {
        if (cabinChestKeys.has(chest.key)) {
          continue;
        }
        for (const s of chest.slots) {
          if (s) {
            ownedItemIds.push(s.itemId);
          }
        }
      }
    }
    if (this.museumSystem) {
      for (const p of this.museumSystem.getAllOccupiedEntries()) {
        ownedItemIds.push(p.itemId);
      }
    }

    this.collectionSystem.backfillFromWorldState({
      discoveredBiomes: this.explorationSystem
        ? this.explorationSystem.getDiscoveredBiomeIds()
        : Array.from(this.discoveredBiomes),
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      unlockedRecipeIds: this.craftingSystem?.serializeState().unlockedRecipeIds ?? [],
      discoveredDungeonIds: this.dungeonSystem?.serializeSaveData().discoveredDungeonIds ?? [],
      ownedItemIds,
    });
  }

  private buildQuestRetroContext(): QuestRetroSyncContext {
    const discoveredIds = this.explorationSystem
      ? this.explorationSystem.getDiscoveredBiomeIds()
      : [...this.discoveredBiomes];
    const collectionSnap = this.collectionSystem?.getSnapshot();
    const hasActiveArmorSetBonus =
      this.characterStats?.getDerivedStats().activeSetBonuses.some((s) => s.active) ?? false;
    const codexDiscoveredItemCount = collectionSnap?.discoveredItemIds.length ?? 0;
    const hasBestiaryTier2Unlock = collectionSnap
      ? Object.values(collectionSnap.enemyKillCounts).some((kills) => kills >= 5)
      : false;
    return {
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      discoveredBiomesCount: discoveredIds.length,
      discoveredBiomeIds: discoveredIds,
      discoveredDungeonsCount: this.dungeonSystem?.getSnapshot().discoveredCount ?? 0,
      housedNpcCount: this.npcSystem?.getHousedCount() ?? 0,
      hasAncientBalanceSeal: (this.inventorySystem?.countItem('ancient_balance_seal') ?? 0) > 0,
      hasActiveArmorSetBonus,
      codexDiscoveredItemCount,
      hasBestiaryTier2Unlock,
    };
  }

  private getNpcEligibilityContext() {
    const hasAnvilInInventory =
      (this.inventorySystem?.countItem('anvil') ?? 0) > 0 ||
      (this.inventorySystem?.countItem('advanced_anvil') ?? 0) > 0;
    const hasAnvilNearby = (this.nearbyStations.anvil ?? 0) > 0;
    if (hasAnvilInInventory || hasAnvilNearby) {
      this.hasOwnedOrPlacedAnvil = true;
    }
    const hasAlchemyNearby = (this.nearbyStations.alchemy_table ?? 0) > 0;
    const hasAlchemyInInv =
      (this.inventorySystem?.countItem('alchemy_table') ?? 0) > 0 ||
      (this.inventorySystem?.countItem('health_potion') ?? 0) > 0 ||
      (this.inventorySystem?.countItem('mana_potion') ?? 0) > 0 ||
      (this.inventorySystem?.countItem('water_breathing_potion') ?? 0) > 0;
    if (hasAlchemyNearby || hasAlchemyInInv) {
      this.hasOwnedOrPlacedAlchemyTable = true;
    }
    const hasFishingRod =
      (this.inventorySystem?.countItem('wooden_fishing_rod') ?? 0) > 0 ||
      (this.inventorySystem?.countItem('iron_fishing_rod') ?? 0) > 0;
    const mainSummary = this.questSystem?.getActiveMainQuestSummary();
    return {
      wallet: this.wallet,
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      hasAnvil: this.hasOwnedOrPlacedAnvil || hasAnvilInInventory || hasAnvilNearby,
      hasAlchemyTableOrPotion: this.hasOwnedOrPlacedAlchemyTable || hasAlchemyInInv || hasAlchemyNearby,
      unlockedSpellCount: this.spellSystem?.getUnlockedSpellCount() ?? 4,
      totalEnemiesKilled: this.totalEnemiesKilled,
      hasCaughtFishOrRod: this.hasCaughtFish || hasFishingRod,
      nearbyGuardThreats: this.npcPool?.getGuardNearbyThreatCount() ?? 0,
      isNight: gameManager.getGameTime().isNight,
      activeMainQuestTitle: mainSummary?.title ?? null,
      activeMainQuestHint: mainSummary?.hint ?? null,
      travelingMerchant: this.worldEventSystem?.getTravelingMerchantState(),
    };
  }

  private emitNpcChanged(): void {
    if (!this.npcSystem) {
      return;
    }
    const snapshot = this.npcSystem.getSnapshot(this.getNpcEligibilityContext());
    this.npcPool?.syncFromSnapshot(snapshot);
    if (!this.hasEmittedNpcHappyMilestone) {
      const hasHappyNpc = snapshot.npcs.some(
        (n) =>
          n.housed &&
          n.happiness !== undefined &&
          (n.happiness.tier === 'happy' || n.happiness.tier === 'very_happy')
      );
      if (hasHappyNpc) {
        this.hasEmittedNpcHappyMilestone = true;
        eventBus.emit('QUEST_MILESTONE', { milestoneId: 'npc_happy_reached' });
      }
    }
    eventBus.emit('npc:changed', snapshot);
  }

  private emitQuestsChanged(): void {
    if (!this.questSystem) {
      return;
    }
    eventBus.emit('quests:changed', this.questSystem.getSnapshot());
  }

  private emitWorldEventsChanged(): void {
    if (!this.worldEventSystem) {
      return;
    }
    eventBus.emit('worldEvents:changed', this.worldEventSystem.getSnapshot());
  }

  private buildLifeSystemsSaveData(): LifeSystemsSaveData {
    if (this.husbandrySystem && this.animalPool) {
      this.husbandrySystem.syncPositionsFromPool(this.animalPool.getLivePositions());
    }
    return {
      crops: this.farmingSystem?.getSaveData() ?? [],
      animals: this.husbandrySystem?.getSaveData() ?? [],
      respawnTile: this.respawnTile ? { ...this.respawnTile } : null,
      activeMealBuff: this.activeMealBuff ? { ...this.activeMealBuff } : null,
      activeFoodBuffs: this.activeFoodBuffs.map((b) => ({ ...b })),
      masteries: this.professionMastery?.getAll() ?? normalizeLifeSystemsSaveData(undefined).masteries,
    };
  }

  private emitLifeSystemsChanged(): void {
    const time = gameManager.getGameTime();
    const totalMinutes = getTotalGameMinutes(time.day, time.minuteOfDay);
    const cropStats = this.farmingSystem?.getStats(totalMinutes) ?? {
      plantedCropCount: 0,
      matureCropCount: 0,
      wateredCropCount: 0,
    };
    const snapshot: LifeSystemsSnapshot = {
      plantedCropCount: cropStats.plantedCropCount,
      matureCropCount: cropStats.matureCropCount,
      wateredCropCount: cropStats.wateredCropCount,
      activeAnimals: this.husbandrySystem?.getActiveCount() ?? 0,
      animalPoolCapacity: this.husbandrySystem?.getCapacity() ?? ANIMAL_POOL_CAPACITY,
      readyProductCount: this.husbandrySystem?.getReadyProductCount() ?? 0,
      fishing: this.fishingSystem?.getSnapshot() ?? createIdleFishingSnapshot(),
      respawnTile: this.respawnTile ? { ...this.respawnTile } : null,
      activeMealBuff: this.activeMealBuff ? { ...this.activeMealBuff } : null,
      activeFoodBuffs: this.activeFoodBuffs.map((b) => ({ ...b })),
      masteries: this.professionMastery?.getAll() ?? normalizeLifeSystemsSaveData(undefined).masteries,
    };
    eventBus.emit('lifeSystems:changed', snapshot);
  }

  private emitExplorationChanged(): void {
    if (!this.explorationSystem) {
      return;
    }
    eventBus.emit('exploration:changed', this.explorationSystem.getSnapshot());
  }

  private emitDungeonChanged(): void {
    if (!this.dungeonSystem) {
      return;
    }
    const baseSnapshot = this.dungeonSystem.getSnapshot();
    const sanctum = this.activeFrostExpansion?.sanctumStructure;
    const lightningExp = this.activeLightningExpansion;
    const biomeDungeons: BiomeDungeonStatusSnapshot[] = this.activeBiomeDungeons.map((d) => ({
      id: d.id,
      name: d.name,
      biomeId: d.biomeId,
      colorHex: d.colorHex,
      outerRealm: d.outerRealm,
      entranceTileX: d.entranceTile.x,
      entranceTileY: d.entranceTile.y,
      altarTileX: d.altarTile.x,
      altarTileY: d.altarTile.y,
      unlocked: this.unlockedBiomeDungeonIds.has(d.id),
      discovered: this.discoveredBiomeDungeonIds.has(d.id),
      miniBossCleared: this.clearedMiniBossIds.has(d.miniBossEnemyId),
      roomCount: d.rooms.length,
      miniBossName: getEnemyById(d.miniBossEnemyId)?.name ?? d.miniBossEnemyId,
      requirementLabel: getBiomeDungeonDefinition(d.id).requirementLabel,
    }));
    eventBus.emit('dungeon:changed', {
      ...baseSnapshot,
      biomeDungeons,
      ...(sanctum
        ? {
            frostSanctum: {
              id: sanctum.id,
              name: sanctum.name,
              tileX: sanctum.entranceTile.x,
              tileY: sanctum.entranceTile.y,
              discovered: this.frostSanctumDiscovered,
            },
          }
        : {}),
      ...(lightningExp
        ? {
            stormSpire: {
              id: 'storm_spire',
              name: 'Fırtına Kulesi',
              tileX: lightningExp.stormSpireTarget.x,
              tileY: lightningExp.stormSpireTarget.y,
              discovered: this.stormSpireDiscovered,
            },
          }
        : {}),
    });
  }

  private stepExplorationAtTile(tileX: number, tileY: number): boolean {
    if (!this.activeWorld || !this.explorationSystem) {
      return false;
    }
    const step = this.explorationSystem.stepPlayerPosition(this.activeWorld, tileX, tileY);
    let combatChanged = false;

    if (step.newlyDiscoveredBiome) {
      this.discoveredBiomes.add(step.newlyDiscoveredBiome.biomeId);
      let levelText = '';
      if (this.characterStats && step.xpAwarded > 0) {
        const levelUp = this.characterStats.grantXp(step.xpAwarded);
        combatChanged = true;
        if (levelUp) {
          levelText = ` · Lv ${levelUp.newLevel}!`;
          eventBus.emit('PLAYER_LEVEL_UP', {
            previousLevel: levelUp.previousLevel,
            newLevel: levelUp.newLevel,
            unspentStatPoints: levelUp.unspentStatPoints,
          });
        }
      }
      eventBus.emit('hud:notice', {
        message: `Yeni Biyom Keşfedildi: ${step.newlyDiscoveredBiome.biomeName} (+${step.xpAwarded} XP${levelText})`,
        tone: 'success',
      });
      this.syncSpellUnlocks(false);
    }

    if (!this.frostSanctumDiscovered && this.activeFrostExpansion) {
      const sb = this.activeFrostExpansion.sanctumStructure.bounds;
      if (
        tileX >= sb.minX - 6 &&
        tileX <= sb.maxX + 6 &&
        tileY >= sb.minY - 6 &&
        tileY <= sb.maxY + 6
      ) {
        this.frostSanctumDiscovered = true;
        this.collectionSystem?.recordBySource('structure', 'frost_sanctum');
        this.emitDungeonChanged();
        this.emitCollectionChanged();
        this.markWorldDirty();
        eventBus.emit('hud:notice', {
          message: '❄️ Buzul Sığınağı Keşfedildi! Haritada (M) işaretlendi.',
          tone: 'success',
        });
      }
    }

    if (!this.stormSpireDiscovered && this.activeLightningExpansion) {
      const sp = this.activeLightningExpansion.spireBounds;
      if (
        tileX >= sp.minX - 6 &&
        tileX <= sp.maxX + 6 &&
        tileY >= sp.minY - 6 &&
        tileY <= sp.maxY + 6
      ) {
        this.stormSpireDiscovered = true;
        this.collectionSystem?.recordBySource('structure', 'storm_spire');
        this.emitDungeonChanged();
        this.emitCollectionChanged();
        this.markWorldDirty();
        eventBus.emit('hud:notice', {
          message: '⚡ Fırtına Kulesi Keşfedildi! Haritada (M) işaretlendi.',
          tone: 'success',
        });
      }
    }

    for (const dungeon of this.activeBiomeDungeons) {
      const b = dungeon.bounds;
      const bMinX = b.x;
      const bMaxX = b.x + b.width - 1;
      const bMinY = b.y;
      const bMaxY = b.y + b.height - 1;
      const nearDungeon =
        tileX >= bMinX - 6 &&
        tileX <= bMaxX + 6 &&
        tileY >= bMinY - 6 &&
        tileY <= bMaxY + 6;
      if (nearDungeon && !this.discoveredBiomeDungeonIds.has(dungeon.id)) {
        this.discoveredBiomeDungeonIds.add(dungeon.id);
        this.collectionSystem?.recordBySource('structure', dungeon.id);
        this.emitDungeonChanged();
        this.emitCollectionChanged();
        this.markWorldDirty();
        eventBus.emit('hud:notice', {
          message: `🏛 Biyom Zindanı Keşfedildi: ${dungeon.name}! Haritada (M) işaretlendi.`,
          tone: 'success',
        });
      }
      if (
        this.unlockedBiomeDungeonIds.has(dungeon.id) &&
        !this.spawnedBiomeDungeonIds.has(dungeon.id) &&
        tileX >= bMinX &&
        tileX <= bMaxX &&
        tileY >= bMinY &&
        tileY <= bMaxY
      ) {
        this.spawnBiomeDungeonEnemies(dungeon);
      }
    }

    if (step.mapChanged) {
      this.emitExplorationChanged();
    }

    return combatChanged;
  }

  private emitInventoryChanged(): void {
    if (!this.inventorySystem) {
      return;
    }
    const activeChest =
      this.activeChestKey && this.chestSystem
        ? this.chestSystem.getChest(this.activeChestKey)
        : null;
    const fullSnapshot = this.inventorySystem.getFullSnapshot(activeChest);
    if (this.collectionSystem) {
      for (const s of fullSnapshot.hotbar) {
        if (s) this.collectionSystem.recordItemId(s.itemId, true);
      }
      for (const s of fullSnapshot.main) {
        if (s) this.collectionSystem.recordItemId(s.itemId, true);
      }
      for (const s of Object.values(fullSnapshot.equipment)) {
        if (s) this.collectionSystem.recordItemId(s.itemId, true);
      }
    }
    eventBus.emit('inventory:changed', {
      hotbar: this.inventorySystem.getHotbarSnapshot(),
      inventory: fullSnapshot,
    });
  }

  private emitCraftingChanged(): void {
    if (!this.craftingSystem || !this.inventorySystem) {
      return;
    }
    const tile = this.getPlayerCenterTile();
    const snapshot = this.craftingSystem.getSnapshot(
      this.inventorySystem,
      this.nearbyStations,
      this.chestSystem,
      tile.x,
      tile.y
    );
    eventBus.emit('crafting:changed', snapshot);
  }

  private emitCombatChanged(): void {
    if (!this.characterStats) {
      return;
    }

    const dash = this.player?.getDashState();
    const combatStatus = this.playerCombat?.getStatus();
    const selectedSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    const selectedItem = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const derived = this.characterStats.getDerivedStats();

    const intelligence = this.characterStats.getBaseStats().intelligence;
    const inCombat = this.spellSystem?.isInCombat() ?? false;
    const baseManaRegenPerSec = this.spellSystem
      ? this.spellSystem.getCurrentManaRegenPerSec(intelligence)
      : 4.5;
    const manaRegenPerSec =
      Math.round(
        baseManaRegenPerSec *
          this.activeAccessoryAbilities.manaRegenMultiplier *
          (1 + this.activeCompanionBonuses.manaRegenBonusPct) *
          10
      ) / 10;

    const activeCatalystProfile = resolveActiveCatalystProfile(selectedSlot, selectedItem);
    const activeCatalyst = buildActiveCatalystHudSummary(selectedSlot, selectedItem);
    const activeGrimoireSpell =
      selectedItem?.magicRole === 'grimoire' && selectedItem.grimoireProfile
        ? getSpellById(selectedItem.grimoireProfile.boundSpellId)
        : undefined;
    const activeGrimoire =
      selectedItem && activeGrimoireSpell
        ? buildActiveGrimoireHudSummary(
            selectedSlot,
            selectedItem,
            activeGrimoireSpell,
            this.spellSystem?.getGrimoireCooldownRemainingMs(selectedItem.id) ?? 0
          )
        : null;

    const invSnapForAmmo = this.inventorySystem?.getFullSnapshot(null);
    const bestAmmo =
      selectedItem?.weaponType === 'bow' && invSnapForAmmo
        ? selectBestAmmoArrow(
            invSnapForAmmo.hotbar,
            invSnapForAmmo.main,
            getItemById,
            invSnapForAmmo.ammoSlots
          )
        : null;

    const snapshot: CombatStateSnapshot = {
      level: this.characterStats.getLevel(),
      xp: this.characterStats.getXp(),
      xpToNextLevel: this.characterStats.getXpToNextLevel(),
      unspentStatPoints: this.characterStats.getUnspentStatPoints(),
      baseStats: this.characterStats.getBaseStats(),
      derived,
      hp: this.characterStats.getHp(),
      maxHealth: derived.maxHealth,
      mana: this.characterStats.getMana(),
      maxMana: derived.maxMana,
      dashCooldownRemainingMs: Math.round(dash?.cooldownRemainingMs ?? 0),
      dashCooldownTotalMs: Math.round(dash?.cooldownTotalMs ?? derived.dashCooldownMs),
      specialCooldownRemainingMs: combatStatus?.specialCooldownRemainingMs ?? 0,
      specialCooldownTotalMs: combatStatus?.specialCooldownTotalMs ?? 2000,
      isDashing: dash?.isDashing ?? false,
      isInvulnerable: dash?.isInvulnerable ?? false,
      isBlocking: combatStatus?.isBlocking ?? false,
      isParryWindow: combatStatus?.isParryWindow ?? false,
      bowChargeRatio: combatStatus?.bowChargeRatio ?? 0,
      activeWeaponType: selectedItem?.weaponType ?? null,
      activeWeaponName: selectedItem?.weaponType ? selectedItem.name : null,
      activeCatalyst,
      activeGrimoire,
      inCombat,
      manaRegenPerSec,
      fireResistRemainingMs: this.spellSystem?.getFireResistRemainingMs() ?? 0,
      activeSpells: this.spellSystem?.getSlotViews(activeCatalystProfile) ?? [],
      unlockedSpellIds: this.spellSystem?.getUnlockedSpellIds() ?? [],
      activeStatusEffects: this.playerStatuses?.getViews() ?? [],
      dummyProfileId: this.trainingDummy?.getProfileId() ?? 'normal',
      wallet: { ...this.wallet },
      deathState: { ...this.deathState },
      autoSpawnEnabled: this.autoSpawnEnabled,
      godModeEnabled: this.godModeEnabled,
      breathPercent: Math.round((this.breathMs / 10_000) * 100),
      isSubmerged: this.isPlayerSubmerged,
      waterBreathingRemainingMs: Math.round(this.waterBreathingRemainingMs),
      meleeComboStep: this.playerCombat?.getMeleeComboStep() ?? 0,
      activeMinionCount: this.minionPool?.getActiveCount() ?? 0,
      maxMinionSlots: this.minionPool?.getMaxSlots() ?? 1,
      activeArrowAmmo: bestAmmo
        ? {
            itemId: bestAmmo.itemId,
            itemName: bestAmmo.itemName,
            count: bestAmmo.totalCount,
            iconKey: bestAmmo.iconKey,
            accentHex: bestAmmo.spec.accentHex,
            effectLabel: bestAmmo.spec.effectLabel,
          }
        : null,
    };

    eventBus.emit('combat:changed', snapshot);
  }

  private refreshAccessoryAbilities(): void {
    if (!this.inventorySystem) {
      this.activeAccessoryAbilities = DEFAULT_ACCESSORY_ABILITIES;
      this.activeCompanionBonuses = resolveEffectiveCompanionBonuses(null, null, false);
      return;
    }
    const prevRadius = resolveCombinedOreSenseRadius(
      this.activeAccessoryAbilities.oreSenseRadiusTiles,
      this.activeCompanionBonuses.oreSenseRadiusTiles
    );
    const equipment = this.inventorySystem.getFullSnapshot(null).equipment;
    this.activeAccessoryAbilities = resolveAccessoryAbilities(equipment);
    this.refreshCompanionBonuses(true);
    const nextRadius = resolveCombinedOreSenseRadius(
      this.activeAccessoryAbilities.oreSenseRadiusTiles,
      this.activeCompanionBonuses.oreSenseRadiusTiles
    );
    if (nextRadius <= 0 && prevRadius > 0) {
      this.cachedOreSenseTiles = [];
      this.oreSenseGfx?.clear();
    } else if (nextRadius !== prevRadius) {
      this.oreSenseScanAccumMs = 999;
    }
  }

  private refreshCompanionBonuses(playEquipChime: boolean): void {
    const equipment = this.inventorySystem?.getFullSnapshot(null).equipment;
    const prevPetId = this.activePetId;
    const prevMountId = this.activeMountId;
    const rawBonuses = resolveEffectiveCompanionBonuses(
      equipment?.pet ?? null,
      equipment?.mount ?? null,
      this.isMounted,
      getItemById
    );
    const nextPetId = rawBonuses.activePet?.id ?? null;
    const nextMountId = rawBonuses.activeMount?.id ?? null;

    if (nextPetId !== prevPetId) {
      this.activePetId = nextPetId;
      this.petFrames = nextPetId ? assetRegistry.ensurePetFrames4(this, nextPetId) : null;
      this.petAnimFrame = 0;
      this.petAnimTimerMs = 0;
      if (nextPetId && playEquipChime) {
        soundEngine.playSfx('pet_chime');
      }
      if (!nextPetId && this.petSprite) {
        this.petSprite.setVisible(false);
        this.petPosInitialized = false;
      }
    }

    if (nextMountId !== prevMountId) {
      this.activeMountId = nextMountId;
      this.mountFrames = nextMountId ? assetRegistry.ensureMountFrames4(this, nextMountId) : null;
      this.mountAnimFrame = 0;
      this.mountAnimTimerMs = 0;
      if (!nextMountId && this.isMounted) {
        this.isMounted = false;
        this.mountSprite?.setVisible(false);
        this.player?.setRiderVisualOffsetY(0);
        this.player?.resetMountFlightState(0);
      }
    }

    this.activeCompanionBonuses = resolveEffectiveCompanionBonuses(
      equipment?.pet ?? null,
      equipment?.mount ?? null,
      this.isMounted,
      getItemById
    );
    if (!this.isMounted) {
      this.player?.setRiderVisualOffsetY(0);
      this.mountSprite?.setVisible(false);
    }
  }

  private dismountPlayer(playAudio: boolean): void {
    if (!this.isMounted) {
      return;
    }
    this.isMounted = false;
    this.mountSprite?.setVisible(false);
    this.player?.setRiderVisualOffsetY(0);
    this.player?.resetMountFlightState(0);
    this.refreshCompanionBonuses(false);
    if (playAudio) {
      soundEngine.playSfx('mount_summon');
    }
    this.emitSnapshot(this.time.now, true);
  }

  private togglePlayerMount(): void {
    if (!gameManager.isPlaying() || this.deathState.isDead || !this.player || !this.activeWorld) {
      return;
    }
    if (this.isMounted) {
      this.dismountPlayer(true);
      eventBus.emit('hud:notice', {
        message: 'Binekten inildi.',
        tone: 'info',
      });
      return;
    }
    const equipment = this.inventorySystem?.getFullSnapshot(null).equipment;
    const candidate = resolveEffectiveCompanionBonuses(
      equipment?.pet ?? null,
      equipment?.mount ?? null,
      true,
      getItemById
    );
    if (!candidate.activeMount) {
      eventBus.emit('hud:notice', {
        message: 'Önce Envanter (I) → 🐎 Binek yuvasına bir binek tak!',
        tone: 'info',
      });
      return;
    }
    if (this.isPlayerInBlock(BLOCK_ID.WATER) || this.player.isClimbingOrGrappling()) {
      eventBus.emit('hud:notice', {
        message: 'Su içinde veya tırmanırken binek çağrılamaz.',
        tone: 'warning',
      });
      return;
    }
    const body = this.player.getBody();
    const check = canActivateMount(
      this.activeWorld,
      {
        left: body.x,
        right: body.x + body.width,
        top: body.y,
        bottom: body.y + body.height,
      },
      getBlockById
    );
    if (!check.allowed) {
      eventBus.emit('hud:notice', {
        message: 'Tavan çok alçak — burada binek çağrılamaz!',
        tone: 'warning',
      });
      return;
    }

    this.isMounted = true;
    this.refreshCompanionBonuses(false);
    eventBus.emit('QUEST_MILESTONE', { milestoneId: 'mount_summoned', count: 1 });
    if (candidate.activeMount.flightFuelMaxSec > 0) {
      this.player.resetMountFlightState(candidate.activeMount.flightFuelMaxSec);
    }
    soundEngine.playSfx('mount_summon');
    if (
      this.particlePool &&
      this.currentGraphicsQuality !== 'performance' &&
      this.particlePool.getActiveCount() < 60
    ) {
      this.particlePool.emitCloudPuff(body.x + body.width / 2, body.y + body.height - 4);
    }
    eventBus.emit('hud:notice', {
      message: `🐎 ${candidate.activeMount.name} çağrıldı! (İnmek için V)`,
      tone: 'success',
    });
    this.emitSnapshot(this.time.now, true);
  }

  private updateCompanionAndMountVisuals(
    dtSec: number,
    dtMs: number,
    playerBody: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly vx: number;
      readonly vy: number;
      readonly grounded: boolean;
      readonly facing: 'left' | 'right';
    },
    isDead: boolean
  ): void {
    const centerX = playerBody.x + playerBody.width / 2;
    const feetY = playerBody.y + playerBody.height;
    const facingDir = playerBody.facing === 'left' ? -1 : 1;

    // 1) Companion Pet follow, 4-frame animation & bounded ambient sparkle
    const pet = this.activeCompanionBonuses.activePet;
    if (pet && this.petSprite && this.petFrames && !isDead) {
      const targetX = centerX + pet.followOffsetX * facingDir;
      const targetY = playerBody.y + 12 + pet.followOffsetY * 0.45;
      if (!this.petPosInitialized) {
        this.petPos = { x: targetX, y: targetY };
        this.petPosInitialized = true;
      } else {
        this.petPos = stepPetFollowPosition(
          this.petPos,
          { x: targetX, y: targetY },
          dtSec,
          this.lightGlowAnimSec,
          pet.bobAmplitudePx,
          pet.bobSpeedRad
        );
      }

      this.petAnimTimerMs += dtMs;
      if (this.petAnimTimerMs >= 160) {
        this.petAnimTimerMs -= 160;
        this.petAnimFrame = (this.petAnimFrame + 1) % 4;
      }
      const petKey = this.petFrames[this.petAnimFrame];
      if (this.petSprite.texture.key !== petKey) {
        this.petSprite.setTexture(petKey);
      }
      this.petSprite.setPosition(Math.round(this.petPos.x), Math.round(this.petPos.y));
      this.petSprite.setFlipX(facingDir < 0);
      this.petSprite.setVisible(true);

      this.petSparkleAccumMs += dtMs;
      if (
        this.petSparkleAccumMs >= 420 &&
        this.particlePool &&
        this.currentGraphicsQuality !== 'performance' &&
        this.particlePool.getActiveCount() < 60
      ) {
        this.petSparkleAccumMs = 0;
        this.particlePool.emitCombatSparks(
          this.petPos.x,
          this.petPos.y + 4,
          pet.lightColorNumber,
          1
        );
      }
    } else if (this.petSprite?.visible) {
      this.petSprite.setVisible(false);
    }

    // 2) Active Mount sprite sync, 4-frame stride, Ember/Cloud trails & Frost Wolf charge knockback
    if (isDead && this.isMounted) {
      this.dismountPlayer(false);
    }
    const mount = this.isMounted ? this.activeCompanionBonuses.activeMount : null;
    if (mount && this.mountSprite && this.mountFrames && !isDead) {
      const movingFast = Math.abs(playerBody.vx) > 20;
      const frameStepMs = movingFast ? 95 : mount.flightFuelMaxSec > 0 ? 150 : 260;
      this.mountAnimTimerMs += dtMs;
      if (this.mountAnimTimerMs >= frameStepMs) {
        this.mountAnimTimerMs -= frameStepMs;
        this.mountAnimFrame = movingFast || mount.flightFuelMaxSec > 0 ? (this.mountAnimFrame + 1) % 4 : 0;
      }
      const mountKey = this.mountFrames[this.mountAnimFrame];
      if (this.mountSprite.texture.key !== mountKey) {
        this.mountSprite.setTexture(mountKey);
      }
      this.mountSprite.setPosition(Math.round(centerX), Math.round(feetY));
      this.mountSprite.setFlipX(facingDir < 0);
      this.mountSprite.setVisible(true);

      // Performance-guarded trail particles
      this.mountTrailAccumMs += dtMs;
      const canEmitTrail =
        this.particlePool !== null &&
        this.currentGraphicsQuality !== 'performance' &&
        this.particlePool.getActiveCount() < 60;
      if (canEmitTrail && this.mountTrailAccumMs >= 130) {
        if (mount.id === 'mount_ember_hound' && movingFast) {
          this.mountTrailAccumMs = 0;
          this.particlePool?.emitCombatSparks(centerX - facingDir * 12, feetY - 3, 'fire', 2);
        } else if (mount.id === 'mount_cloud_glider' && this.player?.isMountFlightActive()) {
          this.mountTrailAccumMs = 0;
          this.particlePool?.emitCloudPuff(centerX - facingDir * 8, feetY - 4);
        } else if (mount.id === 'mount_frost_wolf' && movingFast && playerBody.grounded) {
          this.mountTrailAccumMs = 0;
          this.particlePool?.emitCombatSparks(centerX - facingDir * 12, feetY - 3, 'frost', 1);
        }
      }

      // Frost Wolf light frontal charge knockback while galloping
      if (this.mountChargeCooldownMs > 0) {
        this.mountChargeCooldownMs = Math.max(0, this.mountChargeCooldownMs - dtMs);
      }
      if (
        mount.chargeKnockback > 0 &&
        Math.abs(playerBody.vx) > 155 &&
        this.mountChargeCooldownMs <= 0 &&
        this.enemyPool
      ) {
        const frontX = facingDir > 0 ? playerBody.x + playerBody.width - 2 : playerBody.x - 18;
        const hits = this.enemyPool.applyMeleeHitbox(
          {
            x: frontX,
            y: playerBody.y + 8,
            width: 20,
            height: playerBody.height - 8,
          },
          {
            rawDamage: mount.chargeDamage,
            damageType: 'frost',
            isCrit: false,
            knockbackDirX: facingDir > 0 ? 1 : -1,
            knockbackStrength: mount.chargeKnockback,
            label: 'Buzul Hücumu',
            statuses: [{ id: 'slow', durationMs: 2200 }],
          },
          (ev) => this.handleEnemyKilled(ev)
        );
        if (hits > 0) {
          this.mountChargeCooldownMs = 650;
          soundEngine.playSfx('hit_enemy');
        }
      }
    } else if (this.mountSprite?.visible) {
      this.mountSprite.setVisible(false);
    }
  }

  private syncStatsFromEquipment(): void {
    if (!this.characterStats || !this.inventorySystem) {
      return;
    }
    const equipment = this.inventorySystem.getFullSnapshot(null).equipment;
    this.characterStats.recalculate(equipment);
    this.refreshAccessoryAbilities();
    const derived = this.characterStats.getDerivedStats();
    if (derived.activeSetBonuses.some((s) => s.active)) {
      eventBus.emit('QUEST_MILESTONE', { milestoneId: 'full_armor_set', count: 1 });
    }
    this.emitCombatChanged();
  }

  private handleTutorialAction(action: TutorialAction): void {
    if (this.tutorialState.status !== 'active') {
      return;
    }
    const transition = advanceTutorialByAction(this.tutorialState, action);
    if (!transition.changed) {
      return;
    }
    this.tutorialState = transition.nextState;

    if (transition.completedStep) {
      if (transition.rewardToGrant) {
        if (transition.rewardToGrant.xp > 0 && this.characterStats) {
          const levelUp = this.characterStats.grantXp(transition.rewardToGrant.xp);
          if (levelUp) {
            eventBus.emit('PLAYER_LEVEL_UP', {
              previousLevel: levelUp.previousLevel,
              newLevel: levelUp.newLevel,
              unspentStatPoints: levelUp.unspentStatPoints,
            });
          }
        }
        if (transition.rewardToGrant.copper > 0) {
          this.wallet = addWalletCopper(this.wallet, transition.rewardToGrant.copper);
        }
        if (transition.rewardToGrant.items && this.inventorySystem) {
          for (const rewardItem of transition.rewardToGrant.items) {
            this.inventorySystem.addItem(
              rewardItem.itemId,
              rewardItem.count,
              rewardItem.rarity ?? 'common',
              0,
              true
            );
          }
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
        }
        this.emitCombatChanged();
      }

      soundEngine.playSfx('level_up');
      if (this.player) {
        const pb = this.player.getBody();
        this.particlePool?.emitCelebration(
          pb.x + pb.width / 2,
          pb.y + pb.height / 2,
          0x38bdf8,
          12
        );
      }

      const suffix = transition.justFinishedAll
        ? ' · Başlangıç Eğitimi Tamamlandı!'
        : transition.isReplayWithoutReward
          ? ' (Tekrar Modu · Ödül daha önce alındı)'
          : transition.rewardToGrant
            ? ` (${transition.rewardToGrant.label})`
            : '';
      eventBus.emit('hud:notice', {
        message: `🎓 Eğitim Adımı Tamamlandı: ${transition.completedStep.title}${suffix}`,
        tone: 'success',
      });
    }

    this.markWorldDirty();
    this.emitSnapshot(this.time.now, true);
  }

  private applyActiveDifficulty(difficulty: DifficultyId): void {
    this.activeDifficulty = normalizeDifficultyId(difficulty);
    this.enemyPool?.setDifficulty(this.activeDifficulty);
    this.bossEntity?.setDifficulty(this.activeDifficulty);
  }

  private isHardcoreDead(): boolean {
    return (
      gameManager.isHardcoreDeath() ||
      (this.deathState.isDead && Boolean(this.deathState.isHardcore))
    );
  }

  private markWorldDirty(): void {
    if (!gameManager.isPlaying() || this.isHardcoreDead()) {
      return;
    }
    this.autoSaveState = markAutoSaveDirty(this.autoSaveState);
  }

  private async publishWorldList(): Promise<void> {
    try {
      const worlds = await saveManager.listWorldSummaries();
      if (!this.isSceneAlive) {
        return;
      }
      eventBus.emit('worlds:changed', {
        worlds,
        activeSlotId: this.activeSlotId,
      });
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.publishWorldList', err);
    }
  }

  private buildSaveCaptureInput() {
    if (
      !this.activeWorld ||
      !this.activeWorldResult ||
      !this.deltaTracker ||
      !this.player ||
      !this.inventorySystem ||
      !this.chestSystem
    ) {
      return null;
    }
    const body = this.player.getBody();
    const progressionStats = this.characterStats?.serializeState();
    return {
      slotId: this.activeSlotId || DEFAULT_SAVE_SLOT_ID,
      worldName: this.activeWorldName,
      difficulty: this.activeDifficulty,
      world: this.activeWorld,
      worldResult: this.activeWorldResult,
      deltaTracker: this.deltaTracker,
      gameTime: gameManager.getGameTime(),
      player: {
        x: body.x,
        y: body.y,
        facing: body.facing,
        ...(progressionStats ?? {}),
        ...(this.spellSystem
          ? {
              activeSpells: this.spellSystem.getActiveSpellIds(),
              unlockedSpellIds: this.spellSystem.getUnlockedSpellIds(),
            }
          : {}),
        wallet: { ...this.wallet },
      },
      inventory: this.inventorySystem.serializeState(),
      chests: this.chestSystem.serializeAll(),
      discoveredBiomes: this.explorationSystem
        ? Array.from(this.explorationSystem.getDiscoveredBiomeIds())
        : Array.from(this.discoveredBiomes),
      crafting: this.craftingSystem?.serializeState(),
      bossProgression: this.bossSystem?.serializeProgression(),
      exploration: this.explorationSystem?.serializeSaveData(this.activeWorld),
      dungeons: this.dungeonSystem?.serializeSaveData(),
      npcs: this.npcSystem?.serializeSaveData(),
      quests: this.questSystem?.serializeSaveData(),
      worldEvents: this.worldEventSystem?.serializeSaveData(),
      lifeSystems: this.buildLifeSystemsSaveData(),
      collection: this.collectionSystem?.serialize(this.museumSystem?.serialize() ?? []),
      playerShop: this.playerShopSystem?.serializeState() ?? null,
      weather: this.weatherSystem?.getSaveData(),
      weatherState: this.weatherSystem?.getWeatherState(),
      activeFoodBuffs: this.activeFoodBuffs.map((b) => ({ ...b })),
      wiring: this.wiringSystem?.serializeSaveData(),
      turretStates: this.serializeTurretStates(),
      displayStands: this.serializeDisplayStands(),
      tutorial: this.tutorialState,
      lastDeathPos: this.lastDeathPos,
      achievements: {
        ...this.achievementsState,
        stats: { ...this.achievementStats },
      },
      dungeonVersion: gameManager.getActiveDungeonVersion(),
      dungeonProgress: {
        unlockedDungeonIds: Array.from(this.unlockedBiomeDungeonIds),
        clearedMiniBossIds: Array.from(this.clearedMiniBossIds),
        discoveredDungeonIds: Array.from(this.discoveredBiomeDungeonIds),
        openedChestKeys: Array.from(this.openedBiomeDungeonChestKeys),
      },
      outerRealmsUnlocked: this.outerRealmsUnlocked,
      worldPlayableBounds: this.worldPlayableBounds,
      devToolsUsed: this.devToolsUsed,
    };
  }

  private async performAutoSave(reason: string): Promise<boolean> {
    if (
      !canRunImmediateAutoSave(this.autoSaveState, {
        isHardcoreDead: this.isHardcoreDead(),
        hasActiveSlot: this.activeSlotId.length > 0,
      })
    ) {
      return false;
    }
    const input = this.buildSaveCaptureInput();
    if (!input) {
      return false;
    }

    const startedAt = this.time.now;
    this.autoSaveState = markAutoSaveStarted(this.autoSaveState, startedAt, reason);
    try {
      const result = await saveManager.saveWorldToSlot(this.activeSlotId, input);
      if (!this.isSceneAlive) {
        return false;
      }
      this.lastSaveSizeBytes = result.sizeBytes;
      this.autoSaveState = markAutoSaveSucceeded(
        this.autoSaveState,
        this.time.now,
        result.data.metadata.savedAtIso,
        reason
      );
      eventBus.emit('autosave:completed', {
        slotId: this.activeSlotId,
        worldName: this.activeWorldName,
        savedAtIso: result.data.metadata.savedAtIso,
        sizeBytes: result.sizeBytes,
        reason,
      });
      void this.publishWorldList();
      this.emitSnapshot(this.time.now, true);
      return true;
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.performAutoSave', err);
      const msg = err instanceof Error ? err.message : 'Otomatik kayıt hatası.';
      if (this.isSceneAlive) {
        this.autoSaveState = markAutoSaveFailed(this.autoSaveState, this.time.now, msg);
        eventBus.emit('hud:notice', {
          message: `Otomatik kayıt başarısız oldu (${msg}). Son sağlam kayıt korundu.`,
          tone: 'warning',
        });
        this.emitSnapshot(this.time.now, true);
      }
      return false;
    }
  }

  private async handleCreateWorldAndPlay(params: {
    readonly worldName: string;
    readonly seed: number;
    readonly size: WorldSize;
    readonly difficulty: DifficultyId;
  }): Promise<void> {
    if (gameManager.isPlaying() && this.autoSaveState.dirty && !this.isHardcoreDead()) {
      await this.performAutoSave('switch_world');
    }

    const nextSlotId = saveManager.createNewWorldSlotId();
    const safeName = normalizeWorldName(params.worldName);
    const safeDifficulty = normalizeDifficultyId(params.difficulty);
    const safeSeed = Number.isFinite(params.seed) ? Math.floor(params.seed) : DEFAULT_WORLD_SEED;

    this.activeSlotId = nextSlotId;
    this.activeWorldName = safeName;
    this.applyActiveDifficulty(safeDifficulty);
    gameManager.setGameTime(1, DEFAULT_START_MINUTE, false);
    gameManager.generateActiveWorld(safeSeed, params.size);
    this.tutorialState = createNewWorldTutorialState();
    this.autoSaveState = createInitialAutoSaveState(this.time.now);
    gameManager.setState('PLAYING');

    await this.performAutoSave('world_created');
    if (!this.isSceneAlive) {
      return;
    }
    const diffName = getDifficultyProfile(safeDifficulty).name;
    eventBus.emit('hud:notice', {
      message: `Yeni dünya oluşturuldu: ${safeName} (${diffName} · Seed ${safeSeed}).`,
      tone: 'success',
    });
    this.emitSnapshot(this.time.now, true);
  }

  private async handleLoadWorldSlot(slotId: string): Promise<void> {
    if (
      gameManager.isPlaying() &&
      this.autoSaveState.dirty &&
      !this.isHardcoreDead() &&
      slotId !== this.activeSlotId
    ) {
      await this.performAutoSave('switch_world');
    }

    try {
      const loaded = await saveManager.loadWorldFromSlot(slotId);
      if (!this.isSceneAlive) {
        return;
      }
      if (!loaded) {
        eventBus.emit('hud:notice', {
          message: 'Seçilen dünya kaydı bulunamadı.',
          tone: 'warning',
        });
        await this.publishWorldList();
        return;
      }
      this.applyLoadedSaveData(loaded.data, loaded.sizeBytes);
      const kb = (loaded.sizeBytes / 1024).toFixed(1);
      const diffName = getDifficultyProfile(this.activeDifficulty).name;
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `${this.activeWorldName} yüklendi (${diffName} · ${kb} KB).`,
        timestamp: Date.now(),
        sizeBytes: loaded.sizeBytes,
      });
      eventBus.emit('hud:notice', {
        message: `${this.activeWorldName} (${diffName}) yüklendi.`,
        tone: 'success',
      });
      void this.publishWorldList();
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.handleLoadWorldSlot', err);
      const msg = err instanceof Error ? err.message : 'Dünya yüklenemedi.';
      eventBus.emit('hud:notice', {
        message: `Dünya yükleme hatası: ${msg}`,
        tone: 'error',
      });
    }
  }

  private async handleContinueOrQuickStart(): Promise<void> {
    try {
      const recent = await saveManager.getMostRecentWorldSummary();
      if (!this.isSceneAlive) {
        return;
      }
      if (recent) {
        await this.handleLoadWorldSlot(recent.slotId);
        return;
      }
      await this.handleCreateWorldAndPlay({
        worldName: DEFAULT_WORLD_NAME,
        seed: DEFAULT_WORLD_SEED,
        size: 'medium',
        difficulty: 'normal',
      });
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.handleContinueOrQuickStart', err);
      await this.handleCreateWorldAndPlay({
        worldName: DEFAULT_WORLD_NAME,
        seed: DEFAULT_WORLD_SEED,
        size: 'medium',
        difficulty: 'normal',
      });
    }
  }

  private async handleDeleteWorldSlot(slotId: string): Promise<void> {
    try {
      await saveManager.deleteWorldSlot(slotId);
      if (!this.isSceneAlive) {
        return;
      }
      if (this.activeSlotId === slotId) {
        this.activeSlotId = '';
      }
      await this.publishWorldList();
      eventBus.emit('hud:notice', {
        message: 'Dünya kaydı kalıcı olarak silindi.',
        tone: 'info',
      });
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.handleDeleteWorldSlot', err);
      eventBus.emit('hud:notice', {
        message: 'Dünya kaydı silinemedi.',
        tone: 'error',
      });
    }
  }

  private async handleExportWorldSlotJson(slotId: string): Promise<void> {
    try {
      const exported = await saveManager.exportWorldSlotJson(slotId);
      if (!this.isSceneAlive || !exported) {
        return;
      }
      downloadSaveJsonFile(
        exported.data,
        buildSaveExportFilename(exported.data.metadata.worldName ?? 'dunya', GAME_VERSION)
      );
      const kb = (exported.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `JSON yedek indirildi (${kb} KB).`,
        timestamp: Date.now(),
        sizeBytes: exported.sizeBytes,
      });
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.handleExportWorldSlotJson', err);
      eventBus.emit('hud:notice', {
        message: 'Dünya JSON yedeği indirilemedi.',
        tone: 'error',
      });
    }
  }

  private async handleImportNewWorldSlot(jsonText: string): Promise<void> {
    const existingSummaries = await saveManager.listWorldSummaries();
    const existingIds = existingSummaries.map((w) => w.slotId);
    const prepared = validateAndPrepareImportedSave(jsonText, existingIds);
    if (!prepared.ok) {
      eventBus.emit('save:feedback', {
        status: 'error',
        message: prepared.error,
        timestamp: Date.now(),
      });
      eventBus.emit('hud:notice', {
        message: prepared.error,
        tone: 'error',
      });
      return;
    }

    try {
      const targetSlotId =
        prepared.idRenamed || prepared.assignedId.length === 0
          ? saveManager.createNewWorldSlotId()
          : prepared.assignedId;
      const safeSlotId = existingIds.includes(targetSlotId)
        ? `imported_${Date.now().toString(36)}`
        : targetSlotId;
      const persisted = await saveManager.persistImportedSave(prepared.data, safeSlotId);
      if (!this.isSceneAlive) {
        return;
      }
      await this.publishWorldList();
      const kb = (persisted.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `Dünya içe aktarıldı: ${normalizeWorldName(persisted.data.metadata.worldName)} (${kb} KB)${prepared.idRenamed ? ' [Yeni ID]' : ''}.`,
        timestamp: Date.now(),
        sizeBytes: persisted.sizeBytes,
      });
      eventBus.emit('hud:notice', {
        message: `JSON yedek yeni dünya olarak içe aktarıldı (${kb} KB).`,
        tone: 'success',
      });
    } catch (err: unknown) {
      ErrorLogger.capture('GameScene.handleImportNewWorldSlot', err);
      const msg = err instanceof Error ? err.message : 'JSON içe aktarılamadı.';
      eventBus.emit('hud:notice', {
        message: `İçe aktarma hatası: ${msg}`,
        tone: 'error',
      });
    }
  }

  private async handleReturnToMainMenu(skipSave: boolean): Promise<void> {
    if (!skipSave && !this.isHardcoreDead() && this.activeSlotId.length > 0) {
      await this.performAutoSave('return_to_menu');
    }
    if (!this.isSceneAlive) {
      return;
    }
    this.player?.clearInput();
    this.worldInteraction?.clearInput();
    this.playerCombat?.clearInput();
    this.closeAllModals();
    if (this.deathState.isHardcore) {
      this.deathState = {
        isDead: false,
        lostCopper: 0,
        remainingCopper: 0,
        killedBy: '',
        isHardcore: false,
      };
      this.emitCombatChanged();
    }
    gameManager.setState('MENU');
    await this.publishWorldList();
    this.emitSnapshot(this.time.now, true);
  }

  private async handleSaveGame(): Promise<void> {
    if (this.isHardcoreDead()) {
      eventBus.emit('save:feedback', {
        status: 'error',
        message: 'Hardcore modunda düşmüş karakter kaydedilemez.',
        timestamp: Date.now(),
      });
      return;
    }
    if (!this.activeSlotId) {
      this.activeSlotId = saveManager.createNewWorldSlotId();
    }
    const input = this.buildSaveCaptureInput();
    if (!input) {
      return;
    }
    try {
      const result = await saveManager.saveWorldToSlot(this.activeSlotId, input);
      if (!this.isSceneAlive) {
        return;
      }
      this.lastSaveSizeBytes = result.sizeBytes;
      this.autoSaveState = markAutoSaveSucceeded(
        this.autoSaveState,
        this.time.now,
        result.data.metadata.savedAtIso,
        'manual_save'
      );
      const kb = (result.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `IndexedDB kaydedildi (${kb} KB · ${result.data.worldDelta.length} chunk delta).`,
        timestamp: Date.now(),
        sizeBytes: result.sizeBytes,
      });
      eventBus.emit('hud:notice', {
        message: `Oyun kaydedildi (${kb} KB).`,
        tone: 'success',
      });
      void this.publishWorldList();
      this.emitSnapshot(this.time.now, true);
    } catch (err: unknown) {
      ErrorLogger.capture('SaveManager.saveGame', err);
      const msg = err instanceof Error ? err.message : 'Kayıt sırasında hata oluştu.';
      eventBus.emit('save:feedback', {
        status: 'error',
        message: `Kayıt hatası: ${msg}`,
        timestamp: Date.now(),
      });
    }
  }

  private async handleLoadGame(): Promise<void> {
    try {
      const targetSlot = this.activeSlotId || DEFAULT_SAVE_SLOT_ID;
      let loaded = await saveManager.loadWorldFromSlot(targetSlot);
      if (!loaded) {
        const recent = await saveManager.getMostRecentWorldSummary();
        if (recent) {
          loaded = await saveManager.loadWorldFromSlot(recent.slotId);
        }
      }
      if (!this.isSceneAlive) {
        return;
      }
      if (!loaded) {
        eventBus.emit('save:feedback', {
          status: 'error',
          message: 'IndexedDB içinde kayıtlı oyun bulunamadı.',
          timestamp: Date.now(),
        });
        return;
      }
      this.applyLoadedSaveData(loaded.data, loaded.sizeBytes);
      const kb = (loaded.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `Son kayıt yüklendi (${kb} KB · ${loaded.data.chests.length} sandık).`,
        timestamp: Date.now(),
        sizeBytes: loaded.sizeBytes,
      });
      eventBus.emit('hud:notice', {
        message: `Kayıt yüklendi (${kb} KB).`,
        tone: 'success',
      });
      void this.publishWorldList();
    } catch (err: unknown) {
      ErrorLogger.capture('SaveManager.loadGame', err);
      const msg = err instanceof Error ? err.message : 'Kayıt yüklenemedi.';
      eventBus.emit('save:feedback', {
        status: 'error',
        message: `Yükleme hatası: ${msg}`,
        timestamp: Date.now(),
      });
    }
  }

  private handleExportSaveJson(): void {
    const input = this.buildSaveCaptureInput();
    if (!input) {
      return;
    }
    try {
      const exported = saveManager.exportBackupJson(input);
      this.lastSaveSizeBytes = exported.sizeBytes;
      downloadSaveJsonFile(
        exported.data,
        buildSaveExportFilename(exported.data.metadata.worldName ?? 'dunya', GAME_VERSION)
      );
      const kb = (exported.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `JSON yedek indirildi (${kb} KB).`,
        timestamp: Date.now(),
        sizeBytes: exported.sizeBytes,
      });
      this.emitSnapshot(this.time.now, true);
    } catch (err: unknown) {
      ErrorLogger.capture('SaveManager.exportJson', err);
      const msg = err instanceof Error ? err.message : 'JSON dışa aktarılamadı.';
      eventBus.emit('save:feedback', {
        status: 'error',
        message: `JSON indirme hatası: ${msg}`,
        timestamp: Date.now(),
      });
    }
  }

  private async handleImportSaveJson(jsonText: string): Promise<void> {
    const parsed = saveManager.parseBackupJson(jsonText);
    if (!parsed.ok) {
      eventBus.emit('save:feedback', {
        status: 'error',
        message: parsed.error,
        timestamp: Date.now(),
      });
      return;
    }

    try {
      const slotId = this.activeSlotId || saveManager.createNewWorldSlotId();
      const persisted = await saveManager.persistImportedSave(parsed.data, slotId);
      if (!this.isSceneAlive) {
        return;
      }
      this.applyLoadedSaveData(persisted.data, persisted.sizeBytes);
      const kb = (persisted.sizeBytes / 1024).toFixed(1);
      eventBus.emit('save:feedback', {
        status: 'success',
        message: `JSON yedek yüklendi ve kaydedildi (${kb} KB).`,
        timestamp: Date.now(),
        sizeBytes: persisted.sizeBytes,
      });
      eventBus.emit('hud:notice', {
        message: `JSON yedek yüklendi (${kb} KB).`,
        tone: 'success',
      });
      void this.publishWorldList();
    } catch (err: unknown) {
      ErrorLogger.capture('SaveManager.importJson', err);
      const msg = err instanceof Error ? err.message : 'JSON yedeği uygulanamadı.';
      eventBus.emit('save:feedback', {
        status: 'error',
        message: `JSON yükleme hatası: ${msg}`,
        timestamp: Date.now(),
      });
    }
  }

  private teleportToTarget(target: ExtendedTeleportTargetKey): void {
    if (!this.activeWorldResult || !this.player || !this.activeWorld) {
      return;
    }
    let tile: { readonly x: number; readonly y: number };
    if (target === 'void_rift') {
      const targetX = Math.max(24, Math.floor(this.worldPlayableBounds.innerMinX * 0.5));
      if (!this.outerRealmsUnlocked) {
        this.outerRealmsUnlocked = true;
        this.applyActiveWorldBounds();
      }
      tile = this.findSurfaceStandTileNearX(this.activeWorld, targetX);
    } else if (target === 'crimson_ruins') {
      const rightMid = Math.floor(
        (this.worldPlayableBounds.innerMaxX + this.activeWorld.width) * 0.5
      );
      const targetX = Math.min(this.activeWorld.width - 24, rightMid);
      if (!this.outerRealmsUnlocked) {
        this.outerRealmsUnlocked = true;
        this.applyActiveWorldBounds();
      }
      tile = this.findSurfaceStandTileNearX(this.activeWorld, targetX);
    } else {
      tile =
        target === 'frost_glacier'
          ? (this.activeFrostExpansion?.frostTeleportTarget ?? this.activeWorldResult.spawnTile)
          : target === 'frost_sanctum'
            ? (this.activeFrostExpansion?.frostSanctumTarget ?? this.activeWorldResult.spawnTile)
            : target === 'storm_peaks'
              ? (this.activeLightningExpansion?.stormPeaksTeleportTarget ??
                this.activeWorldResult.spawnTile)
              : target === 'storm_spire'
                ? (this.activeLightningExpansion?.stormSpireTarget ??
                  this.activeWorldResult.spawnTile)
                : (this.activeWorldResult.teleportTargets[target] ??
                  this.activeWorldResult.spawnTile);
    }
    const pos = getSpawnPixelPosition(tile);
    this.player.reset(pos.x, pos.y);
    const cam = this.cameras.main;
    cam.centerOn(pos.x + 6, pos.y - 24);
    this.chunkPool?.primeVisible(cam);
    this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
    this.updateParallax();
    if (this.stepExplorationAtTile(tile.x, tile.y)) {
      this.emitCombatChanged();
    }
    if (this.rescanNearbyStations(true)) {
      this.emitCraftingChanged();
    }
    this.emitSnapshot(this.time.now, true);
  }

  private bindControlsAndEvents(): void {
    this.handleWindowKeyDown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        document.body.dataset.capturingKey === 'true' ||
        document.body.dataset.uiOverlayOpen === 'true'
      ) {
        return;
      }

      // Esc ALWAYS closes an open Inventory/Chest, Crafting, World Map, NPC, Quest, Collection, Spellbook, or Enchant modal first
      if (
        event.code === 'Escape' &&
        (this.isInventoryOpen ||
          this.isCraftingOpen ||
          this.isMapOpen ||
          this.isNpcModalOpen ||
          this.isQuestModalOpen ||
          this.isCollectionModalOpen ||
          this.isSpellbookOpen ||
          this.isEnchantOpen ||
          this.isPlayerShopOpen ||
          this.isForgeOpen)
      ) {
        event.preventDefault();
        this.closeAllModals();
        return;
      }

      if (isEditableInputTarget(event.target)) {
        return;
      }

      // Pause key (Esc by default) or KeyP toggles pause ONLY when no modal is open
      if (event.code === this.pauseKeyCode || event.code === 'KeyP') {
        if (
          this.isInventoryOpen ||
          this.isCraftingOpen ||
          this.isMapOpen ||
          this.isNpcModalOpen ||
          this.isQuestModalOpen ||
          this.isCollectionModalOpen ||
          this.isSpellbookOpen ||
          this.isEnchantOpen ||
          this.isPlayerShopOpen ||
          this.isForgeOpen
        ) {
          event.preventDefault();
          this.closeAllModals();
          return;
        }
        gameManager.togglePause();
        return;
      }

      if (!gameManager.isPlaying() || this.deathState.isDead) {
        return;
      }

      if (event.code === 'KeyI') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setInventoryModalOpen(!this.isInventoryOpen, null);
        return;
      }

      if (event.code === 'KeyC') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setCraftingModalOpen(!this.isCraftingOpen, 'all');
        return;
      }

      if (event.code === 'KeyM') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setMapModalOpen(!this.isMapOpen);
        return;
      }

      if (event.code === 'KeyN') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setNpcModalOpen(!this.isNpcModalOpen);
        return;
      }

      if (event.code === 'KeyJ') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setQuestModalOpen(!this.isQuestModalOpen);
        return;
      }

      if (event.code === 'KeyK') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setCollectionModalOpen(!this.isCollectionModalOpen);
        return;
      }

      if (event.code === 'KeyB') {
        event.preventDefault();
        this.isForgeOpen = false;
        this.setSpellbookModalOpen(!this.isSpellbookOpen);
        return;
      }

      if (event.code === 'KeyV' && !this.hasBlockingModalOpen()) {
        event.preventDefault();
        this.togglePlayerMount();
        return;
      }

      if (!this.hasBlockingModalOpen() && this.inventorySystem) {
        const slotIndex = HOTBAR_DIGIT_CODES[event.code];
        if (slotIndex !== undefined) {
          this.inventorySystem.selectSlot(slotIndex);
          this.emitInventoryChanged();
          this.emitCombatChanged();
          return;
        }

        const spellSlotIndex = resolveSpellSlotFromKeyEvent(event, this.spellKeyCodes);
        if (spellSlotIndex !== -1) {
          event.preventDefault();
          this.tryCastSpellSlot(spellSlotIndex);
        }
      }
    };
    window.addEventListener('keydown', this.handleWindowKeyDown);

    this.handleCanvasWheel = (event: WheelEvent) => {
      if (
        !gameManager.isPlaying() ||
        this.deathState.isDead ||
        this.isInventoryOpen ||
        this.isCraftingOpen ||
        this.isMapOpen ||
        this.isNpcModalOpen ||
        this.isQuestModalOpen ||
        this.isCollectionModalOpen ||
        this.isSpellbookOpen ||
        this.isEnchantOpen ||
        this.isPlayerShopOpen ||
        this.isForgeOpen ||
        !this.inventorySystem ||
        event.target !== this.game.canvas ||
        document.body.dataset.devtoolsOpen === 'true'
      ) {
        return;
      }
      if (Math.abs(event.deltaY) < 1) {
        return;
      }
      event.preventDefault();
      this.inventorySystem.cycleSlot(event.deltaY > 0 ? 1 : -1);
      this.emitInventoryChanged();
      this.emitCombatChanged();
    };
    this.game.canvas.addEventListener('wheel', this.handleCanvasWheel, { passive: false });

    this.handleVisibilityChange = () => {
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
    };
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.handleResize = (gameSize: Phaser.Structs.Size) => {
      const width = Math.max(1, Math.round(gameSize.width));
      const height = Math.max(1, Math.round(gameSize.height));
      const cam = this.cameras.main;
      cam.setViewport(0, 0, width, height);
      this.chunkPool?.handleResize(width, height);
      const effectiveZoom = this.computeEffectiveZoom(this.currentZoom, width, height);
      cam.setZoom(effectiveZoom);
      cam.setRoundPixels(true);
      this.resizeBackdrop(width, height);
      if (this.player) {
        const sprite = this.player.getSprite();
        cam.centerOn(sprite.x, sprite.y - 22);
      }
      this.chunkPool?.primeVisible(cam);
    };
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize);

    this.eventUnsubscribers.push(
      eventBus.on('game:stateChanged', ({ current }) => {
        if (current !== 'PLAYING') {
          this.player?.clearInput();
          this.worldInteraction?.clearInput();
          this.playerCombat?.clearInput();
          this.closeAllModals();
        }
        this.emitSnapshot(this.time.now, true);
      }),
      eventBus.on('game:resetPlayer', () => {
        this.teleportToTarget('starter_forest');
      }),
      eventBus.on('world:teleport', ({ target }) => {
        this.teleportToTarget(target);
      }),
      eventBus.on('world:generated', ({ result }) => {
        const nextWorld = gameManager.getActiveWorld();
        if (nextWorld) {
          this.applyNewWorld(nextWorld, result);
        }
      }),
      eventBus.on('time:tick', ({ time, immediate }) => {
        this.applySkyAmbience(time.ambientSkyFactor);
        this.chunkPool?.setAmbientSkyFactor(
          time.ambientSkyFactor,
          immediate,
          this.cameras.main
        );
        if (this.npcSystem) {
          const routineChanged = this.npcSystem.updateRoutineStates({
            isNight: time.isNight,
            activeBossPresent: this.bossEntity?.isActive() ?? false,
          });
          if (routineChanged || immediate) {
            this.emitNpcChanged();
          }
        }
        if (this.activeWorld) {
          const totalMin = getTotalGameMinutes(time.day, time.minuteOfDay);
          const currentBiomeId = this.getCurrentPlayerBiomeId();
          const currentLayer = this.getCurrentPlayerLayer();
          this.weatherSystem?.onTimeTick(totalMin, currentBiomeId);

          const activeMajorEvent = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
          const activeMajorEventId =
            activeMajorEvent &&
            (activeMajorEvent.phase === 'warning' || activeMajorEvent.phase === 'active')
              ? activeMajorEvent.eventId
              : null;
          const effectiveWeather =
            this.weatherSystem?.getEffectiveWeather(
              activeMajorEventId,
              currentLayer,
              currentBiomeId
            ) ?? 'clear';

          let lifeDirty = false;
          if (this.farmingSystem) {
            const growthMult = getWeatherFarmingGrowthMultiplier(effectiveWeather);
            if (this.farmingSystem.onTimeTick(this.activeWorld, totalMin, growthMult)) {
              lifeDirty = true;
            }
            if (
              isPrecipitationOrStormWeather(effectiveWeather) &&
              this.farmingSystem.waterOpenCropsByRain(this.activeWorld, totalMin) > 0
            ) {
              lifeDirty = true;
            }
          }
          if (this.husbandrySystem) {
            const husbandryLevel = this.professionMastery?.getLevel('husbandry') ?? 1;
            if (this.husbandrySystem.onTimeTick(this.activeWorld, totalMin, husbandryLevel)) {
              this.animalPool?.syncFromAnimals(this.husbandrySystem.getAllAnimals(), totalMin);
              lifeDirty = true;
            }
          }
          if (lifeDirty) {
            this.emitLifeSystemsChanged();
          }
          this.advanceSaplingGrowth(totalMin);
          if (this.playerShopSystem) {
            const deltaMin =
              this.lastShopTickTotalMin >= 0
                ? Math.max(0, totalMin - this.lastShopTickTotalMin)
                : 0;
            this.lastShopTickTotalMin = totalMin;
            if (deltaMin > 0) {
              const sale = this.playerShopSystem.onTimeTick(
                deltaMin,
                this.buildShopVisitContext(time)
              );
              if (sale) {
                this.handlePlayerShopSale(sale);
              }
            }
          }
        }
        if (immediate) {
          this.emitSnapshot(this.time.now, true);
        }
      }),
      eventBus.on('WEATHER_CHANGED', () => {
        this.emitSnapshot(this.time.now, true);
      }),
      eventBus.on('DAY_CHANGED', ({ day }) => {
        if (this.npcSystem?.handleDayChanged(day)) {
          this.emitNpcChanged();
          eventBus.emit('hud:notice', {
            message: `${day}. Gün başladı — NPC dükkân stokları yenilendi!`,
            tone: 'info',
          });
        }
      }),
      eventBus.on('grapple:launchRequested', ({ targetX, targetY }) => {
        if (!gameManager.isPlaying() || this.deathState.isDead || !this.player) {
          return;
        }
        this.player.triggerGrappleToWorldPoint(
          targetX,
          targetY,
          this.hasGrapplingHookInInventory()
        );
      }),
      eventBus.on('BLOCK_CHANGED', ({ x, y, oldId, newId, layer }) => {
        this.lightGlowScanAccumMs = 999;
        this.deltaTracker?.recordChange(x, y, layer, newId);
        this.explorationSystem?.markMapDirty();
        this.emitExplorationChanged();
        if (layer === 'fg') {
          this.liquidSystem?.notifyTileChanged(x, y);
          if (isSaplingBlock(newId)) {
            const nowTime = gameManager.getGameTime();
            const nowMin = getTotalGameMinutes(nowTime.day, nowTime.minuteOfDay);
            this.plantedSaplings.set(`${x},${y}`, { x, y, plantedAtMin: nowMin });
          } else if (isSaplingBlock(oldId)) {
            this.plantedSaplings.delete(`${x},${y}`);
          }
          if (newId === BLOCK_ID.ANVIL || newId === BLOCK_ID.ADVANCED_ANVIL) {
            this.hasOwnedOrPlacedAnvil = true;
          }
          if (newId === BLOCK_ID.ALCHEMY_TABLE) {
            this.hasOwnedOrPlacedAlchemyTable = true;
          }
          if (newId !== BLOCK_ID.AIR) {
            eventBus.emit('BLOCK_PLACED', { blockId: newId, x, y, layer });
            if (newId === BLOCK_ID.DISPLAY_PEDESTAL) {
              this.museumSystem?.registerPlacedPedestal(x, y);
              this.emitCollectionChanged();
            }
            if (newId === BLOCK_ID.SHOP_STALL) {
              this.playerShopSystem?.registerStall(x, y);
              this.emitPlayerShopChanged();
            }
            this.dungeonSystem?.handleBlockPlaced(
              x,
              y,
              newId,
              this.player?.getBody().facing ?? 'right'
            );
            this.wiringSystem?.registerBlockPlaced(x, y, newId);
            if (isTurretBlockId(newId)) {
              const key = makeBaseTileKey(x, y);
              this.turretRuntimeMap.set(key, {
                x,
                y,
                blockId: newId,
                enabled: true,
                cooldownRemainingSec: 0,
              });
              eventBus.emit('QUEST_MILESTONE', { milestoneId: 'turret_placed' });
              this.achievementStats = {
                ...this.achievementStats,
                turretsPlaced: this.achievementStats.turretsPlaced + 1,
              };
              this.evaluateAndBroadcastAchievements(this.time.now, false);
              this.emitSnapshot(this.time.now, true);
            } else if (isDisplayStandBlockId(newId)) {
              const key = makeBaseTileKey(x, y);
              const standType = getDisplayStandTypeByBlockId(newId);
              if (standType && !this.displayStandMap.has(key)) {
                this.displayStandMap.set(key, {
                  type: standType,
                  items: standType === 'mannequin' ? [null, null, null] : [null],
                });
              }
              this.emitSnapshot(this.time.now, true);
            }
            this.emitDungeonChanged();
            if (
              newId === BLOCK_ID.WORKBENCH ||
              newId === BLOCK_ID.FURNACE ||
              newId === BLOCK_ID.ANVIL ||
              newId === BLOCK_ID.ALCHEMY_TABLE ||
              newId === BLOCK_ID.CAMPFIRE ||
              newId === BLOCK_ID.TINKERER_WORKBENCH ||
              newId === BLOCK_ID.JEWELCRAFTING_TABLE ||
              newId === BLOCK_ID.ANCIENT_FORGE ||
              newId === BLOCK_ID.ENCHANTING_TABLE
            ) {
              this.handleTutorialAction({ type: 'craft_or_place_station' });
            }
          }
          this.rescanNearbyStations(true);
          this.emitCraftingChanged();
        }
        if (this.activeWorld && this.npcSystem) {
          const houses = this.npcSystem.getValidatedHouses();
          const affectsAnyHouse = houses.some(
            (h) =>
              x >= h.bounds.minX - 1 &&
              x <= h.bounds.maxX + 1 &&
              y >= h.bounds.minY - 1 &&
              y <= h.bounds.maxY + 1
          );
          if (affectsAnyHouse) {
            const evicted = this.npcSystem.revalidateHouses(this.activeWorld);
            if (evicted.length > 0) {
              eventBus.emit('hud:notice', {
                message: `Konut bozuldu: ${evicted.join(', ')} evden ayrıldı.`,
                tone: 'warning',
              });
            }
            this.emitNpcChanged();
            this.emitSnapshot(this.time.now, true);
          }
        }
      }),
      eventBus.on('BLOCK_MINED', ({ x, y, blockId, layer }) => {
        if (layer === 'fg') {
          this.liquidSystem?.notifyTileChanged(x, y);
          const minedDrop = getBlockDrop(blockId);
          this.handleTutorialAction({
            type: 'gather_block',
            itemId: minedDrop?.itemId,
            count: 1,
          });
        }
        if (layer === 'fg' && blockId === BLOCK_ID.ANCIENT_WAYSTONE) {
          const removed = this.explorationSystem?.removeWaystoneAtTile(x, y);
          if (removed) {
            this.emitExplorationChanged();
            eventBus.emit('hud:notice', {
              message: `${removed.name} söküldü.`,
              tone: 'info',
            });
          }
        }
        if (layer === 'fg' && blockId === BLOCK_ID.TILLED_SOIL) {
          const droppedSeed = this.farmingSystem?.removeCropAboveSoil(x, y) ?? null;
          if (droppedSeed) {
            this.droppedItemPool?.spawnAtTile(x, y - 1, droppedSeed, 1);
            this.emitLifeSystemsChanged();
          }
        }
        if (layer === 'fg' && blockId === BLOCK_ID.WOODEN_BED) {
          if (this.respawnTile && this.respawnTile.x === x && this.respawnTile.y === y) {
            this.respawnTile = null;
            this.emitLifeSystemsChanged();
            eventBus.emit('hud:notice', {
              message: 'Ahşap Yatak kırıldı — yeniden doğma noktası başlangıç noktasına döndü.',
              tone: 'warning',
            });
          }
        }
        if (layer === 'fg' && blockId === BLOCK_ID.DISPLAY_PEDESTAL) {
          const displayed = this.museumSystem?.breakPedestalAt(x, y) ?? null;
          if (displayed) {
            this.droppedItemPool?.spawnAtTile(x, y, displayed.itemId, 1, displayed.rarity);
            const itemName = getItemById(displayed.itemId)?.name ?? displayed.itemId;
            eventBus.emit('hud:notice', {
              message: `Müze Sergi Standı kırıldı — sergilenen ${itemName} ve stand yere düştü.`,
              tone: 'info',
            });
          }
          this.rebuildPedestalVisuals();
          this.emitCollectionChanged();
        }
        if (layer === 'fg' && blockId === BLOCK_ID.SHOP_STALL) {
          this.playerShopSystem?.removeStallAt(x, y);
          this.emitPlayerShopChanged();
        }
        if (layer === 'fg' && this.dungeonSystem?.handleBlockMined(x, y, blockId)) {
          this.emitDungeonChanged();
        }
        if (layer === 'fg') {
          this.wiringSystem?.handleBlockMined(x, y, blockId);
          if (isTurretBlockId(blockId)) {
            this.turretRuntimeMap.delete(makeBaseTileKey(x, y));
            this.emitSnapshot(this.time.now, true);
          } else if (isDisplayStandBlockId(blockId)) {
            this.handleDisplayStandBroken(x, y);
          }
        }
        const blockColor =
          layer === 'fg'
            ? (getBlockById(blockId)?.colorHex ?? '#a89f91')
            : (getWallById(blockId)?.colorHex ?? '#64748b');
        this.particlePool?.emitBlockBreak(
          (x + 0.5) * TILE_SIZE,
          (y + 0.5) * TILE_SIZE,
          blockColor
        );
        if (layer === 'fg' && isTreeTrunkBlock(blockId)) {
          this.handleTreeTrunkMined(x, y, blockId);
          return;
        }
        const drop = layer === 'fg' ? getBlockDrop(blockId) : getWallDrop(blockId);
        if (drop) {
          let rolledPurity: 'standard' | 'pure' | 'flawless' | undefined;
          if (layer === 'fg' && isPurityEligibleItemId(drop.itemId)) {
            const bsLevel = this.professionMastery?.getLevel('blacksmithing') ?? 1;
            const hasSpelunker =
              resolveCombinedOreSenseRadius(
                this.activeAccessoryAbilities.oreSenseRadiusTiles,
                this.activeCompanionBonuses.oreSenseRadiusTiles
              ) > 0;
            rolledPurity = rollMinedOrePurity(Math.random, bsLevel, hasSpelunker);
          }
          this.droppedItemPool?.spawnAtTile(
            x,
            y,
            drop.itemId,
            drop.count,
            undefined,
            rolledPurity
          );
        }
        // v3.6.2: Graduated Vein Miner (Copper/Iron: 3, Gold: 6, Elemental: 10, Ancient: 16)
        if (!this.isVeinMining && layer === 'fg' && isOreBlock(blockId) && this.activeWorld) {
          const selectedToolSlot = this.inventorySystem?.getSelectedSlot() ?? null;
          const activeTool = selectedToolSlot ? getItemById(selectedToolSlot.itemId) : undefined;
          const maxVeinBlocks = getPickaxeMaxVeinBlocks(activeTool);
          if (maxVeinBlocks > 1) {
            const world = this.activeWorld;
            // Temporarily restore origin id ONLY logically via BFS starting from neighbors:
            // collectConnectedOreVein expects origin to match oreBlockId, so we temporarily write
            // blockId back just for BFS adjacency scan, then immediately clear it again.
            world.setFg(x, y, blockId);
            const vein = collectConnectedOreVein(world, x, y, blockId, maxVeinBlocks);
            world.setFg(x, y, BLOCK_ID.AIR);
            const extras = vein.slice(1);
            if (vein.length > this.achievementStats.veinMinerMaxBurst) {
              this.achievementStats = {
                ...this.achievementStats,
                veinMinerMaxBurst: vein.length,
              };
            }
            if (extras.length > 0) {
              this.isVeinMining = true;
              try {
                let minX = x;
                let maxX = x;
                let minY = y;
                let maxY = y;
                const oreDrop = getBlockDrop(blockId);
                const bsLevel = this.professionMastery?.getLevel('blacksmithing') ?? 1;
                const hasSpelunker =
                  resolveCombinedOreSenseRadius(
                    this.activeAccessoryAbilities.oreSenseRadiusTiles,
                    this.activeCompanionBonuses.oreSenseRadiusTiles
                  ) > 0;
                const oreColor = getBlockById(blockId)?.colorHex ?? '#d4a359';

                for (let i = 0; i < extras.length; i += 1) {
                  const pt = extras[i];
                  world.setFg(pt.x, pt.y, BLOCK_ID.AIR);
                  this.deltaTracker?.recordChange(pt.x, pt.y, 'fg', BLOCK_ID.AIR);
                  this.liquidSystem?.notifyTileChanged(pt.x, pt.y);
                  if (pt.x < minX) minX = pt.x;
                  if (pt.x > maxX) maxX = pt.x;
                  if (pt.y < minY) minY = pt.y;
                  if (pt.y > maxY) maxY = pt.y;

                  if (i < 6) {
                    this.particlePool?.emitBlockBreak(
                      (pt.x + 0.5) * TILE_SIZE,
                      (pt.y + 0.5) * TILE_SIZE,
                      oreColor
                    );
                  }
                  if (oreDrop) {
                    const extraPurity = isPurityEligibleItemId(oreDrop.itemId)
                      ? rollMinedOrePurity(Math.random, bsLevel, hasSpelunker)
                      : undefined;
                    this.droppedItemPool?.spawnAtTile(
                      pt.x,
                      pt.y,
                      oreDrop.itemId,
                      oreDrop.count,
                      undefined,
                      extraPurity
                    );
                  }
                }

                recomputeRegion(
                  world,
                  Math.max(0, minX - LOCAL_LIGHTING_RADIUS),
                  Math.max(0, minY - LOCAL_LIGHTING_RADIUS),
                  Math.min(world.width - 1, maxX + LOCAL_LIGHTING_RADIUS),
                  Math.min(world.height - 1, maxY + LOCAL_LIGHTING_RADIUS)
                );
                const affectedChunks = getAffectedChunkCoords(
                  Math.max(0, minX - LOCAL_LIGHTING_RADIUS),
                  Math.max(0, minY - LOCAL_LIGHTING_RADIUS),
                  Math.min(world.width - 1, maxX + LOCAL_LIGHTING_RADIUS),
                  Math.min(world.height - 1, maxY + LOCAL_LIGHTING_RADIUS),
                  world.width,
                  world.height
                );
                for (const coord of affectedChunks) {
                  this.chunkPool?.markChunkDirty(coord.cx, coord.cy);
                }
                this.floatingTextPool?.spawn(
                  (x + 0.5) * TILE_SIZE,
                  y * TILE_SIZE - 4,
                  `⛏ +${extras.length + 1} Damar!`,
                  '#fde047',
                  'crit'
                );
                this.markWorldDirty();
              } finally {
                this.isVeinMining = false;
              }
            }
          }
        }
        if (layer === 'fg' && blockId === BLOCK_ID.WILD_BUSH) {
          const tileBiome = this.activeWorld
            ? getBiomeByNumericId(this.activeWorld.getBiomeId(x, y)).id
            : 'starter_forest';
          if (tileBiome === 'frost_glacier') {
            this.droppedItemPool?.spawnAtTile(x, y, 'frost_berry_seed', 2);
            this.droppedItemPool?.spawnAtTile(x, y, 'frost_berry', 1);
          } else {
            const seed = this.activeWorldResult?.metadata.seed ?? DEFAULT_WORLD_SEED;
            const bonus = computeWildBushBonusDrop(x, y, seed);
            if (bonus) {
              this.droppedItemPool?.spawnAtTile(x, y, bonus.itemId, bonus.count);
            }
          }
        }
        if (layer === 'fg' && blockId === BLOCK_ID.SNOW_BLOCK && this.activeWorld) {
          const tileBiome = getBiomeByNumericId(this.activeWorld.getBiomeId(x, y)).id;
          if (tileBiome === 'frost_glacier') {
            const seed = this.activeWorldResult?.metadata.seed ?? DEFAULT_WORLD_SEED;
            const roll = Math.abs((x * 73856093) ^ (y * 19349663) ^ seed) % 100;
            if (roll < 15) {
              this.droppedItemPool?.spawnAtTile(x, y, 'frost_berry_seed', 1);
            }
          }
        }
      }),
      eventBus.on('ITEM_COLLECTED', ({ itemId, count }) => {
        if (itemId === 'meteor_ore') {
          this.achievementStats = {
            ...this.achievementStats,
            meteorOreCollected: this.achievementStats.meteorOreCollected + Math.max(1, count ?? 1),
          };
        }
        if (!this.craftingSystem) {
          return;
        }
        const newlyUnlocked = this.craftingSystem.handleItemCollected(itemId);
        const sealUnlocked = this.craftingSystem.unlockAncientBalanceSealIfReady({
          inventory: this.inventorySystem ?? undefined,
          defeatedBossIds: this.bossSystem?.getDefeatedBossIds(),
        });
        if (newlyUnlocked.length > 0 || sealUnlocked) {
          this.emitCraftingChanged();
          if (sealUnlocked) {
            eventBus.emit('hud:notice', {
              message: '4 Element Çekirdeği toplandı — Kadim Denge Mührü tarifi açıldı!',
              tone: 'success',
            });
          } else if (newlyUnlocked.length > 0) {
            const firstDef = getItemById(newlyUnlocked[0].outputItemId);
            const label =
              newlyUnlocked.length === 1
                ? `Yeni tarif açıldı: ${firstDef?.name ?? newlyUnlocked[0].outputItemId}`
                : `${newlyUnlocked.length} yeni tarif keşfedildi (${firstDef?.name ?? newlyUnlocked[0].outputItemId} vb.)`;
            eventBus.emit('hud:notice', {
              message: label,
              tone: 'info',
            });
          }
        }
      }),
      eventBus.on('chest:openRequested', ({ x, y }) => {
        if (!gameManager.isPlaying() || !this.chestSystem) {
          return;
        }
        this.chestSystem.createChest(x, y);
        this.setInventoryModalOpen(true, makeChestKey(x, y));
      }),
      eventBus.on('linkedChest:bindRequested', ({ x, y }) => {
        this.handleLinkedChestBind(x, y);
      }),
      eventBus.on('linkedChest:openRequested', () => {
        this.handleLinkedChestOpen();
      }),
      eventBus.on('station:openRequested', ({ stationType }) => {
        if (!gameManager.isPlaying()) {
          return;
        }
        this.setCraftingModalOpen(true, stationType);
      }),
      eventBus.on('consumable:useRequested', ({ itemId }) => {
        this.handleConsumePotion(itemId);
      }),
      eventBus.on('altar:interactRequested', ({ x, y, blockId }) => {
        this.handleAltarInteract(x, y, blockId);
      }),
      eventBus.on('waystone:interactRequested', ({ x, y }) => {
        this.handleWaystoneInteract(x, y);
      }),
      eventBus.on('dungeon:runeInteractRequested', ({ x, y }) => {
        this.handleDungeonRuneInteract(x, y);
      }),
      eventBus.on('dungeon:chestInteractRequested', ({ x, y }) => {
        this.handleDungeonChestInteract(x, y);
      }),
      eventBus.on('dungeon:templeDoorInteractRequested', ({ x, y }) => {
        this.handleDungeonTempleDoorInteract(x, y);
      }),
      eventBus.on('dungeon:bossChestInteractRequested', ({ x, y }) => {
        this.handleDungeonBossChestInteract(x, y);
      }),
      eventBus.on('dungeon:sealGateInteractRequested', ({ x, y }) => {
        this.handleBiomeDungeonSealGateInteract(x, y);
      }),
      eventBus.on('dungeon:miniBossAltarInteractRequested', ({ x, y }) => {
        this.handleBiomeDungeonMiniBossAltarInteract(x, y);
      }),
      eventBus.on('door:toggleRequested', ({ x, y }) => {
        this.handleDoorToggle(x, y);
      }),
      eventBus.on('wire:placeRequested', ({ x, y }) => {
        this.handleWirePlace(x, y);
      }),
      eventBus.on('wire:cutRequested', ({ x, y }) => {
        this.handleWireCut(x, y);
      }),
      eventBus.on('lever:toggleRequested', ({ x, y }) => {
        this.handleLeverToggle(x, y);
      }),
      eventBus.on('timer:cycleRequested', ({ x, y }) => {
        this.handleTimerCycle(x, y);
      }),
      eventBus.on('bed:interactRequested', ({ x, y }) => {
        this.handleBedInteract(x, y);
      }),
      eventBus.on('pedestal:interactRequested', ({ x, y }) => {
        this.handlePedestalInteract(x, y);
      }),
      eventBus.on('turret:toggleRequested', ({ x, y }) => {
        this.handleTurretToggle(x, y);
      }),
      eventBus.on('displayStand:interactRequested', ({ x, y, blockId }) => {
        this.handleDisplayStandInteract(x, y, blockId);
      }),
      eventBus.on('farming:toolInteractRequested', ({ x, y, itemId }) => {
        this.handleFarmingToolInteract(x, y, itemId);
      }),
      eventBus.on('farming:harvestRequested', ({ x, y }) => {
        this.handleCropHarvest(x, y);
      }),
      eventBus.on('animal:summonRequested', ({ x, y, itemId, typeId }) => {
        this.handleAnimalSummon(x, y, itemId, typeId);
      }),
      eventBus.on('animal:interactRequested', ({ animalId }) => {
        this.handleAnimalInteract(animalId);
      }),
      eventBus.on('fishing:castRequested', ({ x, y, fishingPower }) => {
        this.handleFishingCast(x, y, fishingPower);
      }),
      eventBus.on('fishing:reelRequested', () => {
        this.handleFishingReel();
      }),
      eventBus.on('npc:interactRequested', ({ npcId }) => {
        if (!gameManager.isPlaying()) {
          return;
        }
        this.setNpcModalOpen(true, npcId);
      }),
      eventBus.on('enchant:openRequested', () => {
        if (!gameManager.isPlaying() || this.deathState.isDead) {
          return;
        }
        this.setEnchantModalOpen(true);
      }),
      eventBus.on('playerShop:openRequested', ({ x, y }) => {
        if (!gameManager.isPlaying() || this.deathState.isDead) {
          return;
        }
        this.playerShopSystem?.registerStall(x, y);
        this.setPlayerShopModalOpen(true);
      }),
      eventBus.on('forge:openRequested', ({ tab }) => {
        if (!gameManager.isPlaying() || this.deathState.isDead) {
          return;
        }
        this.setForgeModalOpen(true, tab);
      }),
      eventBus.on('bucket:useRequested', ({ x, y, itemId }) => {
        this.handleBucketUse(x, y, itemId);
      }),
      eventBus.on('BOSS_DEFEATED', ({ bossId, unlockFlags }) => {
        if (this.craftingSystem) {
          const unlocked = this.craftingSystem.unlockBossRewardRecipes(bossId);
          const sealUnlocked =
            unlockFlags.includes(ALL_ELEMENTAL_GUARDIANS_FLAG) &&
            this.craftingSystem.unlockAncientBalanceSealIfReady({
              inventory: this.inventorySystem ?? undefined,
              defeatedBossIds: this.bossSystem?.getDefeatedBossIds(),
            });
          if (unlocked.length > 0 || sealUnlocked) {
            this.emitCraftingChanged();
          }
        }
        this.syncSpellUnlocks(false);
        this.emitNpcChanged();
        this.markWorldDirty();
        void this.performAutoSave('boss_defeated');
      }),
      eventBus.on('QUEST_REWARD_CLAIMED', () => {
        this.markWorldDirty();
        void this.performAutoSave('quest_reward');
      }),
      eventBus.on('BLOCK_CHANGED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('ITEM_COLLECTED', () => {
        this.syncSpellUnlocks(false);
        this.markWorldDirty();
      }),
      eventBus.on('ITEM_CRAFTED', ({ outputItemId }) => {
        if (this.player) {
          const b = this.player.getBody();
          this.particlePool?.emitCelebration(b.x + b.width / 2, b.y + b.height / 2, 0x34d399, 10);
        }
        if (
          outputItemId === 'workbench' ||
          outputItemId === 'furnace' ||
          outputItemId === 'anvil' ||
          outputItemId === 'alchemy_table' ||
          outputItemId === 'campfire' ||
          outputItemId === 'tinkerer_workbench' ||
          outputItemId === 'jewelcrafting_table' ||
          outputItemId === 'ancient_forge' ||
          outputItemId === 'enchanting_table'
        ) {
          this.handleTutorialAction({ type: 'craft_or_place_station', itemId: outputItemId });
        }
        this.syncSpellUnlocks(false);
        this.evaluateAndBroadcastAchievements(this.time.now, false);
        this.markWorldDirty();
      }),
      eventBus.on('PLAYER_LEVEL_UP', ({ newLevel }) => {
        if (this.player) {
          const b = this.player.getBody();
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2;
          this.particlePool?.emitCelebration(cx, cy, 0xfacc15, 16);
          this.particlePool?.emitCelebration(cx, cy - 6, 0xfef9c3, 10);
          this.floatingTextPool?.spawn(
            cx,
            b.y - 10,
            `★ SEVİYE ${newLevel}!`,
            '#fde047',
            'reaction'
          );
        }
        soundEngine.playSfx('level_up', { bypassThrottle: true });
        this.syncSpellUnlocks(false);
        this.markWorldDirty();
      }),
      eventBus.on('ENEMY_KILLED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('CROP_HARVESTED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('ANIMAL_PRODUCT_COLLECTED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('FISH_CAUGHT', () => {
        this.markWorldDirty();
      }),
      eventBus.on('NPC_MOVED_IN', () => {
        this.markWorldDirty();
      }),
      eventBus.on('DUNGEON_DISCOVERED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('BIOME_ENTERED', () => {
        this.markWorldDirty();
      }),
      eventBus.on('time:tick', ({ immediate }) => {
        if (!immediate) {
          this.markWorldDirty();
        }
      }),
      eventBus.on('QUEST_COMPLETED', ({ title }) => {
        eventBus.emit('hud:notice', {
          message: `Görev Tamamlandı: ${title} — Ödülü almak için Görev Günlüğünü (J) aç!`,
          tone: 'success',
        });
        this.emitNpcChanged();
        this.emitSnapshot(this.time.now, true);
      }),
      eventBus.on('EVENT_STARTED', ({ eventId, phase, stormElement }) => {
        const def = getWorldEventById(eventId);
        if (!def) {
          return;
        }
        const label =
          eventId === 'elemental_storm' && stormElement
            ? STORM_ELEMENT_LABELS[stormElement]
            : def.name;
        eventBus.emit('hud:notice', {
          message:
            phase === 'warning'
              ? def.warningText
              : `Dünya Olayı Başladı: ${label}!`,
          tone: eventId === 'traveling_merchant' ? 'success' : 'warning',
        });
        this.emitSnapshot(this.time.now, true);
      }),
      eventBus.on('EVENT_ENDED', ({ eventId, reason }) => {
        const def = getWorldEventById(eventId);
        if (eventId === 'traveling_merchant') {
          this.emitNpcChanged();
        }
        eventBus.emit('hud:notice', {
          message:
            reason === 'cancelled'
              ? `${def?.name ?? eventId} sona erdirildi.`
              : `${def?.name ?? eventId} sona erdi.`,
          tone: 'info',
        });
        this.emitSnapshot(this.time.now, true);
      }),
      eventBus.on('UI_COMMAND', (command) => {
        this.handleUiCommand(command);
      }),
      eventBus.on('settings:changed', ({ settings }) => {
        this.pauseKeyCode = settings.keyBindings.pause;
        this.spellKeyCodes = [
          settings.keyBindings.spell1,
          settings.keyBindings.spell2,
          settings.keyBindings.spell3,
          settings.keyBindings.spell4,
        ];
        this.player?.applyKeyBindings(settings.keyBindings);
        if (settings.cameraZoom !== this.currentZoom) {
          this.applyCameraZoom(settings.cameraZoom);
        }
        if (settings.graphicsQuality !== this.currentGraphicsQuality) {
          this.applyGraphicsQuality(settings.graphicsQuality);
          this.emitSnapshot(this.time.now, true);
        }
        if (settings.hideHelmet !== this.hideHelmet) {
          this.hideHelmet = settings.hideHelmet;
          this.player?.setArmorVisuals(this.resolvePlayerArmorVisuals());
        }
        if (settings.smartCursorEnabled !== this.smartCursorEnabled) {
          this.smartCursorEnabled = settings.smartCursorEnabled;
          this.emitSnapshot(this.time.now, true);
        }
        if (settings.enablePlaytestPlugin !== this.playtestPluginEnabled) {
          this.playtestPluginEnabled = settings.enablePlaytestPlugin;
          if (!this.playtestPluginEnabled) {
            this.playtestNoclipEnabled = false;
            this.playtestTimeScale = 1;
            this.playtestAutoBotEnabled = false;
            this.godModeEnabled = false;
            this.playtestBotStatusLabel = 'Kapalı';
            this.playtestActiveTargetName = null;
            this.lastBotCombatDecision = null;
            this.playtestTargetHpTrack.clear();
            this.playtestLastPlayerHp = -1;
            this.emitCombatChanged();
          }
          this.emitSnapshot(this.time.now, true);
        }
      })
    );
  }

  private handleUiCommand(command: Parameters<Parameters<typeof eventBus.on<'UI_COMMAND'>>[1]>[0]): void {
    if (command.type.startsWith('DEV_')) {
      this.devToolsUsed = true;
    }
    const inv = this.inventorySystem;
    const chests = this.chestSystem;
    const crafting = this.craftingSystem;

    switch (command.type) {
      case 'HOTBAR_SELECT':
        if (inv) {
          inv.selectSlot(command.index);
          this.emitInventoryChanged();
          this.emitCombatChanged();
        }
        break;
      case 'DEV_GIVE_ITEM':
        if (inv) {
          inv.addItem(command.itemId, command.count, command.rarity, 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
        }
        break;
      case 'DEV_CLEAR_HOTBAR':
        if (inv) {
          inv.clearHotbar();
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
        }
        break;
      case 'DEV_GIVE_EQUIPMENT_SET':
        if (inv) {
          for (const itemId of SAMPLE_EQUIPMENT_IDS) {
            inv.addItem(itemId, 1, undefined, 0, false);
          }
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: 'Örnek ekipman seti envantere eklendi.',
            tone: 'info',
          });
        }
        break;
      case 'DEV_GIVE_CRAFTING_PACK':
        if (inv) {
          if (command.pack === 'wood_herbs') {
            inv.addItem('wood', 50, undefined, 0, true);
            inv.addItem('plant_fiber', 30, undefined, 0, true);
            inv.addItem('healing_herb', 25, undefined, 0, true);
            inv.addItem('sand', 20, undefined, 0, true);
            eventBus.emit('hud:notice', {
              message: '+50 Odun, +30 Bitki Lifi, +25 Şifalı Ot ve +20 Kum eklendi.',
              tone: 'info',
            });
          } else if (command.pack === 'ores') {
            inv.addItem('iron_ore', 20, undefined, 0, true);
            inv.addItem('copper_ore', 20, undefined, 0, true);
            inv.addItem('stone', 40, undefined, 0, true);
            eventBus.emit('hud:notice', {
              message: '+20 Demir Cevheri, +20 Bakır Cevheri ve +40 Taş eklendi.',
              tone: 'info',
            });
          } else if (command.pack === 'fire_crystals') {
            inv.addItem('fire_iron_ore', 15, undefined, 0, true);
            inv.addItem('fire_crystal', 15, 'rare', 0, true);
            eventBus.emit('hud:notice', {
              message: '+15 Ateş Demiri Cevheri ve +15 Ateş Kristali eklendi.',
              tone: 'info',
            });
          } else if (command.pack === 'all_stations') {
            const stationItems = [
              'workbench',
              'furnace',
              'advanced_furnace',
              'anvil',
              'elemental_forge',
              'alchemy_table',
              'loom',
            ] as const;
            for (const stationId of stationItems) {
              inv.addItem(stationId, 1, undefined, 0, false);
            }
            eventBus.emit('hud:notice', {
              message: 'Tüm üretim istasyonları envantere eklendi (7 blok).',
              tone: 'success',
            });
          }
          this.emitInventoryChanged();
          this.emitCraftingChanged();
        }
        break;
      case 'DEV_UNLOCK_SPECIAL_RECIPES':
        if (crafting) {
          const unlocked = crafting.unlockSpecialRecipes();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message:
              unlocked.length > 0
                ? `${unlocked.length} özel (Boss/Keşif/NPC) tarif açıldı.`
                : 'Tüm özel tarifler zaten açık.',
            tone: 'success',
          });
        }
        break;
      case 'INVENTORY_TOGGLE':
        if (gameManager.isPlaying()) {
          this.setInventoryModalOpen(!this.isInventoryOpen, null);
        }
        break;
      case 'INVENTORY_CLOSE':
        this.setInventoryModalOpen(false, null);
        break;
      case 'CRAFTING_TOGGLE':
        if (gameManager.isPlaying()) {
          const nextOpen = command.stationFilter ? true : !this.isCraftingOpen;
          this.setCraftingModalOpen(nextOpen, command.stationFilter ?? 'all');
        }
        break;
      case 'CRAFTING_CLOSE':
        this.setCraftingModalOpen(false);
        break;
      case 'CRAFT_RECIPE':
        if (crafting && inv) {
          this.rescanNearbyStations(true);
          const tile = this.getPlayerCenterTile();
          const blacksmithLevel = this.professionMastery?.getLevel('blacksmithing') ?? 1;
          const res = crafting.craft(
            command.recipeId,
            command.quantity,
            inv,
            this.nearbyStations,
            chests,
            tile.x,
            tile.y,
            blacksmithLevel
          );
          if (res.ok && res.outputItemId && res.outputCount) {
            const craftedRecipe = getRecipeById(command.recipeId);
            const outDef = getItemById(res.outputItemId);
            const isTinkerCombine =
              craftedRecipe?.requiredStation?.type === 'tinkerer_workbench';
            const isQualityCraft =
              Boolean(res.craftedQualities && res.craftedQualities.length > 0);
            const isSmeltCraft = Boolean(outDef && isPurityEligibleItem(outDef));

            if (this.professionMastery && (isQualityCraft || isSmeltCraft)) {
              const gainedBsXp = isQualityCraft
                ? 20 * res.craftedBatches
                : 10 * res.craftedBatches;
              const bsOutcome = this.professionMastery.grantXp('blacksmithing', gainedBsXp);
              this.emitLifeSystemsChanged();
              if (bsOutcome.levelsGained > 0) {
                soundEngine.playSfx('level_up', { bypassThrottle: true });
                eventBus.emit('hud:notice', {
                  message: `⚒ Demircilik Seviye ${bsOutcome.state.level} oldu! (${PROFESSION_META.blacksmithing.getBonusSummary(bsOutcome.state.level)})`,
                  tone: 'success',
                });
              }
            }

            this.emitInventoryChanged();
            this.emitCraftingChanged();

            const bestSpec = res.outputRarity
              ? getQualitySpecForRarity(res.outputRarity)
              : null;
            const isHighQualityCraft =
              isQualityCraft && bestSpec !== null && bestSpec.order >= 2;

            if (isTinkerCombine || isHighQualityCraft) {
              soundEngine.playSfx(isTinkerCombine ? 'tinker_combine' : 'gem_socket', {
                bypassThrottle: true,
              });
              if (this.player) {
                const pb = this.player.getBody();
                const sparkleColor = isTinkerCombine
                  ? 0x38bdf8
                  : bestSpec && bestSpec.tier === 'legendary'
                    ? 0xf59e0b
                    : bestSpec && bestSpec.tier === 'epic'
                      ? 0xa855f7
                      : 0x60a5fa;
                this.particlePool?.emitCelebration(
                  pb.x + pb.width / 2,
                  pb.y + pb.height / 2,
                  sparkleColor,
                  isHighQualityCraft ? 18 : 16
                );
              }
            }

            let craftMessage: string;
            if (isTinkerCombine) {
              craftMessage = `⚒ Birleştirildi: ${outDef?.name ?? res.outputItemId} ×${res.outputCount}`;
            } else if (isQualityCraft && bestSpec && outDef) {
              const sockets = getEquipmentSocketCount(outDef, bestSpec.tier);
              const socketText = sockets > 0 ? ` · ${sockets} Soket` : '';
              craftMessage = `${bestSpec.order >= 2 ? '✨ ' : ''}Üretildi: ${bestSpec.label} ${outDef.name}${res.outputCount > 1 ? ` ×${res.outputCount}` : ''}${socketText}`;
            } else if (res.outputPurity && outDef) {
              const prefix = formatPurityDisplayPrefix(res.outputPurity);
              craftMessage = `Üretildi: ${prefix}${outDef.name} ×${res.outputCount}`;
            } else {
              craftMessage = `Üretildi: ${outDef?.name ?? res.outputItemId} ×${res.outputCount}`;
            }
            eventBus.emit('hud:notice', {
              message: craftMessage,
              tone: 'success',
            });
          } else if (res.reason === 'inventory_full') {
            eventBus.emit('hud:notice', {
              message: 'Envanter dolu! Üretim iptal edildi, malzeme harcanmadı.',
              tone: 'warning',
            });
          } else if (res.reason === 'station_missing') {
            eventBus.emit('hud:notice', {
              message: 'Gerekli üretim istasyonu 5 blok menzilinde değil.',
              tone: 'warning',
            });
          } else if (res.reason === 'insufficient_materials') {
            eventBus.emit('hud:notice', {
              message: 'Yeterli malzeme bulunmuyor.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'CRAFTING_TOGGLE_FAVORITE':
        if (crafting) {
          crafting.toggleFavorite(command.recipeId);
          this.emitCraftingChanged();
        }
        break;
      case 'CRAFTING_TOGGLE_TRACK':
        if (crafting) {
          crafting.toggleTrackRecipe(command.recipeId);
          this.emitCraftingChanged();
        }
        break;
      case 'CRAFTING_SET_NEARBY_CHESTS':
        if (crafting) {
          crafting.setUseNearbyChests(command.enabled);
          this.emitCraftingChanged();
        }
        break;
      case 'CRAFTING_SET_PURITY_PREFERENCE':
        if (crafting) {
          crafting.setPurityPreference(command.preference);
          this.emitCraftingChanged();
        }
        break;
      case 'NPC_REFORGE_ITEM':
        this.handleNpcReforgeItem(command.targetRef, command.catalystPurity);
        break;
      case 'INVENTORY_MOVE_OR_SWAP':
        if (inv) {
          if (inv.moveOrSwapSlot(command.from, command.to, chests ?? undefined)) {
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.syncStatsFromEquipment();
            this.emitCombatChanged();
          } else {
            const warning = inv.getLastEquipWarning();
            if (warning) {
              eventBus.emit('hud:notice', {
                message: warning,
                tone: 'warning',
              });
            }
          }
        }
        break;
      case 'INVENTORY_SPLIT_STACK':
        if (inv && inv.splitStack(command.ref, chests ?? undefined)) {
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
        }
        break;
      case 'INVENTORY_SORT':
        if (inv) {
          inv.sortMainInventory();
          this.emitInventoryChanged();
          this.emitCombatChanged();
          soundEngine.playSfx('ui_click');
        }
        break;
      case 'INVENTORY_QUICK_TRANSFER':
        if (inv && inv.quickTransferBetweenHotbarAndMain(command.container, command.index)) {
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          soundEngine.playSfx('ui_click');
        }
        break;
      case 'INVENTORY_USE_SLOT':
        this.handleUseInventorySlot(command.container, command.index);
        break;
      case 'INVENTORY_EQUIP':
        if (inv) {
          const equipped = inv.equipItem(
            { container: command.container, index: command.index },
            command.slotKey
          );
          if (equipped) {
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.syncStatsFromEquipment();
          } else {
            const warning = inv.getLastEquipWarning();
            if (warning) {
              eventBus.emit('hud:notice', {
                message: warning,
                tone: 'warning',
              });
              break;
            }
            const candidate = inv.getSlotByRef({
              container: command.container,
              index: command.index,
            });
            const candidateDef = candidate ? getItemById(candidate.itemId) : undefined;
            if (
              candidate &&
              candidateDef &&
              (candidateDef.armorSlot === 'ring' ||
                candidateDef.armorSlot === 'necklace' ||
                candidateDef.armorSlot === 'trinket')
            ) {
              eventBus.emit('hud:notice', {
                message: `Aynı aksesuarı (${candidateDef.name}) aynı anda iki yuvaya takamazsın.`,
                tone: 'warning',
              });
            }
          }
        }
        break;
      case 'INVENTORY_UNEQUIP':
        if (inv) {
          if (inv.unequipItem(command.slotKey)) {
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.syncStatsFromEquipment();
          } else {
            const warning = inv.getLastEquipWarning();
            if (warning) {
              eventBus.emit('hud:notice', {
                message: warning,
                tone: 'warning',
              });
            }
          }
        }
        break;
      case 'INVENTORY_TRASH_SLOT':
        if (inv) {
          if (inv.trashFromSlot(command.ref, chests ?? undefined)) {
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.syncStatsFromEquipment();
            this.emitCombatChanged();
            soundEngine.playSfx('ui_click');
          } else {
            const warning = inv.getLastEquipWarning();
            if (warning) {
              eventBus.emit('hud:notice', {
                message: warning,
                tone: 'warning',
              });
            }
          }
        }
        break;
      case 'BAG_TOGGLE_AUTO_PICKUP':
        if (inv) {
          if (command.pouch === 'oreBag') {
            const next = inv.toggleOreBagAutoPickup();
            eventBus.emit('hud:notice', {
              message: `⛏ Maden Çantası otomatik toplama: ${next ? 'Açık' : 'Kapalı'}`,
              tone: 'info',
            });
          } else {
            const next = inv.toggleHerbBagAutoPickup();
            eventBus.emit('hud:notice', {
              message: `🌿 Bitki Çantası otomatik toplama: ${next ? 'Açık' : 'Kapalı'}`,
              tone: 'info',
            });
          }
          soundEngine.playSfx('ui_click');
          this.emitInventoryChanged();
          this.markWorldDirty();
        }
        break;
      case 'BAG_QUICK_TRANSFER_TO_POUCH':
        if (inv) {
          const moved = inv.transferEligibleFromMainToPouch(command.pouch);
          const label = command.pouch === 'oreBag' ? 'Maden Çantası' : 'Bitki Çantası';
          if (moved > 0) {
            soundEngine.playSfx('pickup');
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.markWorldDirty();
            eventBus.emit('hud:notice', {
              message: `${command.pouch === 'oreBag' ? '⛏' : '🌿'} ${moved} eşya ${label}'na aktarıldı.`,
              tone: 'success',
            });
          } else {
            soundEngine.playSfx('ui_click');
            eventBus.emit('hud:notice', {
              message: `${label} için ana çantada aktarılacak uygun eşya yok veya kese dolu.`,
              tone: 'info',
            });
          }
        }
        break;
      case 'BAG_SORT_POUCH':
        if (inv) {
          inv.sortPouch(command.pouch);
          soundEngine.playSfx('ui_click');
          this.emitInventoryChanged();
        }
        break;
      case 'LINKED_CHEST_OPEN':
        this.handleLinkedChestOpen();
        break;
      case 'INVENTORY_RESTORE_TRASH':
        if (inv && inv.restoreTrashSlot(command.targetRef, chests ?? undefined)) {
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.syncStatsFromEquipment();
          this.emitCombatChanged();
          soundEngine.playSfx('ui_click');
        }
        break;
      case 'CHEST_QUICK_TRANSFER':
        if (
          inv &&
          chests &&
          chests.quickTransferSlot(command.sourceContainer, command.index, command.chestKey, inv)
        ) {
          this.emitInventoryChanged();
          this.emitCraftingChanged();
        }
        break;
      case 'CHEST_QUICK_STACK':
        if (inv && chests) {
          const moved = chests.quickStackToChest(command.chestKey, inv);
          if (moved > 0) {
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            eventBus.emit('hud:notice', {
              message: `${moved} eşya sandıktaki mevcut yığınlara aktarıldı.`,
              tone: 'info',
            });
          }
        }
        break;
      case 'CHEST_SORT':
        if (chests && chests.sortChest(command.chestKey)) {
          this.emitInventoryChanged();
        }
        break;
      case 'CHEST_UPGRADE':
        if (chests && inv) {
          const res = chests.upgradeChestWithCost(command.chestKey, inv, this.wallet.copper);
          if (res.upgraded && res.chest) {
            if (res.copperSpent > 0) {
              this.wallet = {
                ...this.wallet,
                copper: Math.max(0, this.wallet.copper - res.copperSpent),
              };
            }
            soundEngine.playSfx('craft');
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitCombatChanged();
            this.markWorldDirty();
            eventBus.emit('hud:notice', {
              message: `⬆ ${res.chest.name} yükseltildi (${res.chest.capacity} yuva)!`,
              tone: 'success',
            });
          } else if (res.reason === 'max_tier') {
            eventBus.emit('hud:notice', {
              message: 'Bu sandık zaten maksimum kademede (Kademe 3 · 48 Yuva).',
              tone: 'info',
            });
          } else if (res.reason === 'insufficient_resources' && res.evaluation) {
            soundEngine.playSfx('ui_click');
            eventBus.emit('hud:notice', {
              message: `Sandık yükseltme için yetersiz kaynak — Eksik: ${res.evaluation.missingSummary}`,
              tone: 'warning',
            });
          }
        }
        break;
      case 'SAVE_GAME':
        void this.handleSaveGame();
        break;
      case 'LOAD_GAME':
        void this.handleLoadGame();
        break;
      case 'EXPORT_SAVE_JSON':
        this.handleExportSaveJson();
        break;
      case 'IMPORT_SAVE_JSON':
        void this.handleImportSaveJson(command.jsonText);
        break;
      case 'STAT_ALLOCATE':
        if (this.characterStats && inv) {
          const allocated = this.characterStats.allocatePoint(
            command.stat,
            inv.getFullSnapshot(null).equipment
          );
          if (allocated) {
            this.emitCombatChanged();
          }
        }
        break;
      case 'DEV_GIVE_COMBAT_KIT':
        if (inv) {
          for (const weaponId of COMBAT_KIT_WEAPONS) {
            inv.addItem(weaponId, 1, undefined, 0, true);
          }
          for (const armorId of IRON_ARMOR_SET_IDS) {
            inv.addItem(armorId, 1, undefined, 0, false);
          }
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.syncStatsFromEquipment();
          eventBus.emit('hud:notice', {
            message: '5 silah (Hotbar) ve 3 parçalık Demir Set envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GRANT_XP':
        if (this.characterStats) {
          const levelUp = this.characterStats.grantXp(command.amount);
          this.emitCombatChanged();
          if (levelUp) {
            eventBus.emit('PLAYER_LEVEL_UP', {
              previousLevel: levelUp.previousLevel,
              newLevel: levelUp.newLevel,
              unspentStatPoints: levelUp.unspentStatPoints,
            });
            eventBus.emit('hud:notice', {
              message: `Seviye Atladın! Lv ${levelUp.newLevel} (+${levelUp.levelsGained * 3} Stat Puanı · Can & Mana Doldu)`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: `+${command.amount} XP kazanıldı.`,
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_SUMMON_DUMMY':
        if (this.trainingDummy && this.activeWorld && this.player) {
          const tile = this.getPlayerCenterTile();
          const facing = this.player.getBody().facing;
          this.trainingDummy.spawnNear(this.activeWorld, tile.x, tile.y, facing);
          eventBus.emit('hud:notice', {
            message: 'Eğitim Kuklası çağrıldı.',
            tone: 'info',
          });
        }
        break;
      case 'DEV_DUMMY_TEST_HIT':
        if (this.playerCombat && this.player && this.characterStats && !this.deathState.isDead) {
          if (this.godModeEnabled) {
            this.playerCombat.showPlayerFloatingText(this.player, 'ÖLÜMSÜZ (0)', '#fde047');
            eventBus.emit('hud:notice', {
              message: 'Ölümsüzlük (God Mode) açık — hasar engellendi.',
              tone: 'info',
            });
            break;
          }
          const isShielded = this.playerStatuses?.isShielded() ?? false;
          const res = this.playerCombat.triggerTestIncomingHit(
            command.damage,
            this.player,
            this.characterStats,
            isShielded
              ? {
                  damageType: 'physical',
                  isTargetShielded: true,
                }
              : undefined
          );
          this.spellSystem?.notifyCombatActivity();
          const died = this.checkPlayerDeath('Eğitim Kuklası');
          if (!died) {
            this.emitCombatChanged();
          }
          eventBus.emit('hud:notice', {
            message: `Kukladan Test Darbesi (${command.damage}): ${res.label}`,
            tone:
              res.outcome === 'parried' || res.outcome === 'evaded'
                ? 'success'
                : res.outcome === 'blocked'
                  ? 'info'
                  : 'warning',
          });
        }
        break;
      case 'DEV_REFILL_VITALS':
        if (this.characterStats) {
          this.characterStats.restoreFull();
          this.emitCombatChanged();
          eventBus.emit('hud:notice', {
            message: 'Can ve Mana tamamen yenilendi.',
            tone: 'success',
          });
        }
        break;
      case 'CAST_SPELL_SLOT':
        if (
          gameManager.isPlaying() &&
          !this.deathState.isDead &&
          !this.hasBlockingModalOpen()
        ) {
          this.tryCastSpellSlot(command.slotIndex);
        }
        break;
      case 'DEV_SET_DUMMY_PROFILE':
        if (this.trainingDummy) {
          const profile = this.trainingDummy.setProfile(command.profileId);
          this.emitCombatChanged();
          eventBus.emit('hud:notice', {
            message: `Kukla profili: ${profile.label} (${profile.badge})`,
            tone: 'info',
          });
        }
        break;
      case 'DEV_APPLY_PLAYER_STATUS':
        this.applyDevStatusToPlayer(command.statusId);
        break;
      case 'DEV_GIVE_POTIONS':
        if (inv) {
          inv.addItem('health_potion', 10, undefined, 0, true);
          inv.addItem('mana_potion', 10, undefined, 0, true);
          inv.addItem('fire_resist_potion', 5, undefined, 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '+10 Can İksiri, +10 Mana İksiri ve +5 Ateş Direnci İksiri eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_RESET_SPELL_COOLDOWNS':
        if (this.spellSystem) {
          this.spellSystem.resetCooldowns();
          this.emitCombatChanged();
          eventBus.emit('hud:notice', {
            message: 'Tüm büyü bekleme süreleri sıfırlandı.',
            tone: 'info',
          });
        }
        break;
      case 'PLAYER_RESPAWN':
        this.handlePlayerRespawn();
        break;
      case 'DEV_SPAWN_ENEMY':
        this.handleDevSpawnEnemy(command.enemyId, command.isElite);
        break;
      case 'DEV_CLEAR_ENEMIES':
        if (this.enemyPool) {
          this.enemyPool.clearAll();
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message: 'Tüm aktif düşmanlar temizlendi.',
            tone: 'info',
          });
        }
        break;
      case 'DEV_TOGGLE_AUTO_SPAWN':
        this.autoSpawnEnabled = !this.autoSpawnEnabled;
        this.emitCombatChanged();
        eventBus.emit('hud:notice', {
          message: `Otomatik düşman doğuşu: ${this.autoSpawnEnabled ? 'AÇIK' : 'KAPALI'}.`,
          tone: 'info',
        });
        break;
      case 'DEV_TOGGLE_GOD_MODE':
        this.godModeEnabled = !this.godModeEnabled;
        this.emitCombatChanged();
        eventBus.emit('hud:notice', {
          message: `Ölümsüzlük (God Mode): ${this.godModeEnabled ? 'AÇIK' : 'KAPALI'}.`,
          tone: this.godModeEnabled ? 'success' : 'info',
        });
        break;
      case 'DEV_GIVE_COPPER':
        this.wallet = addWalletCopper(this.wallet, command.amount);
        this.emitCombatChanged();
        eventBus.emit('hud:notice', {
          message: `Cüzdana +${formatCopperCoins(command.amount)} eklendi.`,
          tone: 'success',
        });
        break;
      case 'DEV_SUMMON_BOSS':
        this.handleDevSummonBoss(command.bossId);
        break;
      case 'DEV_GIVE_BOSS_SUMMON_KIT':
        if (inv) {
          inv.addItem('root_seal', 3, 'rare', 0, true);
          inv.addItem('ancient_altar', 1, 'rare', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '+3 Kök Mührü ve +1 Kadim Sunak envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ELEMENTAL_SEALS':
        if (inv) {
          inv.addItem('fire_seal', 2, 'rare', 0, true);
          inv.addItem('water_seal', 2, 'rare', 0, true);
          inv.addItem('earth_seal', 2, 'rare', 0, true);
          inv.addItem('air_seal', 2, 'rare', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '+2 Ateş, Su, Toprak ve Hava Mührü envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ELEMENTAL_CORES':
        if (inv) {
          inv.addItem('fire_core', 1, 'legendary', 0, true);
          inv.addItem('water_core', 1, 'legendary', 0, true);
          inv.addItem('earth_core', 1, 'legendary', 0, true);
          inv.addItem('air_core', 1, 'legendary', 0, true);
          if (!this.hasItemInInventory('elemental_forge')) {
            inv.addItem('elemental_forge', 1, 'rare', 0, true);
          }
          crafting?.unlockAncientBalanceSealIfReady({
            inventory: inv,
            defeatedBossIds: this.bossSystem?.getDefeatedBossIds(),
          });
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '4 Element Çekirdeği eklendi — Kadim Denge Mührü Element Ocağı\'nda üretilebilir!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_BALANCE_SEAL':
        if (inv) {
          inv.addItem('ancient_balance_seal', 1, 'legendary', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: 'Kadim Denge Mührü envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_SET_BOSS_HP_RATIO':
        if (this.bossEntity && this.bossEntity.isActive()) {
          this.bossEntity.setHpRatioForDev(command.ratio);
          this.emitBossChanged();
          this.emitSnapshot(this.time.now, true);
        } else {
          eventBus.emit('hud:notice', {
            message: 'Aktif bir boss yok.',
            tone: 'warning',
          });
        }
        break;
      case 'DEV_BOSS_NEXT_PHASE':
        if (this.bossEntity && this.bossEntity.isActive()) {
          this.bossEntity.advanceToNextPhaseForDev();
          this.emitBossChanged();
          this.emitSnapshot(this.time.now, true);
        } else {
          eventBus.emit('hud:notice', {
            message: 'Aktif bir boss yok.',
            tone: 'warning',
          });
        }
        break;
      case 'DEV_DEFEAT_ACTIVE_BOSS':
        if (this.bossEntity && this.bossEntity.isActive()) {
          this.bossEntity.forceDefeatForDev();
        } else {
          eventBus.emit('hud:notice', {
            message: 'Yenilecek aktif bir boss yok.',
            tone: 'warning',
          });
        }
        break;
      case 'DEV_RESET_BOSS_PROGRESSION':
        this.bossEntity?.despawn();
        this.bossSystem?.clearActiveBossSilent();
        this.bossSystem?.resetProgression();
        this.craftingSystem?.lockBossRewardRecipes();
        this.emitBossChanged();
        this.emitCraftingChanged();
        this.emitSnapshot(this.time.now, true);
        eventBus.emit('hud:notice', {
          message: 'Boss ilerlemesi ve boss ödülü tarifler sıfırlandı.',
          tone: 'info',
        });
        break;
      case 'MAP_TOGGLE':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setMapModalOpen(!this.isMapOpen);
        }
        break;
      case 'MAP_CLOSE':
        this.setMapModalOpen(false);
        break;
      case 'MAP_ADD_PIN':
        if (this.explorationSystem) {
          const pin = this.explorationSystem.addPin({
            name: command.name,
            note: command.note,
            category: command.category,
            tileX: command.tileX,
            tileY: command.tileY,
          });
          this.emitExplorationChanged();
          eventBus.emit('hud:notice', {
            message: `Harita işareti eklendi: ${pin.name} (${pin.tileX}, ${pin.tileY})`,
            tone: 'success',
          });
        }
        break;
      case 'MAP_UPDATE_PIN':
        if (this.explorationSystem) {
          const updated = this.explorationSystem.updatePin(command.id, {
            name: command.name,
            note: command.note,
            category: command.category,
          });
          if (updated) {
            this.emitExplorationChanged();
          }
        }
        break;
      case 'MAP_REMOVE_PIN':
        if (this.explorationSystem && this.explorationSystem.removePin(command.id)) {
          this.emitExplorationChanged();
          eventBus.emit('hud:notice', {
            message: 'Harita işareti silindi.',
            tone: 'info',
          });
        }
        break;
      case 'MAP_RENAME_WAYSTONE':
        if (this.explorationSystem) {
          const renamed = this.explorationSystem.renameWaystone(command.id, command.name);
          if (renamed) {
            this.emitExplorationChanged();
            eventBus.emit('hud:notice', {
              message: `Yol taşı adı güncellendi: ${renamed.name}`,
              tone: 'info',
            });
          }
        }
        break;
      case 'MAP_SET_COMPASS':
        if (this.explorationSystem) {
          if (command.target) {
            this.explorationSystem.setCompassTarget(command.target);
          } else {
            this.explorationSystem.clearCompassTarget();
          }
          this.emitExplorationChanged();
        }
        break;
      case 'MAP_FAST_TRAVEL':
        this.handleFastTravelToWaystone(command.waystoneId);
        break;
      case 'MAP_CLEAR_DEATH_MARKER':
        if (this.lastDeathPos !== null) {
          this.lastDeathPos = null;
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: 'Son ölüm harita işareti temizlendi.',
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_REVEAL_ALL_MAP':
        if (this.explorationSystem && this.activeWorld) {
          this.explorationSystem.revealAll(this.activeWorld);
          this.emitExplorationChanged();
          eventBus.emit('hud:notice', {
            message: 'Tüm dünya haritasının sisi açıldı (%100).',
            tone: 'success',
          });
        }
        break;
      case 'DEV_RESET_FOG':
        if (this.explorationSystem && this.activeWorld) {
          const tile = this.getPlayerCenterTile();
          this.explorationSystem.resetFog(this.activeWorld, tile.x, tile.y);
          this.emitExplorationChanged();
          eventBus.emit('hud:notice', {
            message: 'Harita sisi sıfırlandı (yalnızca oyuncu çevresi açık).',
            tone: 'info',
          });
        }
        break;
      case 'DEV_GIVE_WAYSTONES':
        if (inv) {
          const count = Math.max(1, Math.floor(command.count));
          inv.addItem('ancient_waystone', count, 'rare', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: `+${count} Kadim Yol Taşı envantere eklendi (yerleştirip sağ tıklayarak etkinleştir).`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_ADD_SAMPLE_PIN':
        if (this.explorationSystem) {
          const tile = this.getPlayerCenterTile();
          const pin = this.explorationSystem.addPin({
            name: 'Örnek Keşif Noktası',
            note: 'DevTools ile eklenen örnek işaret',
            category: 'settlement',
            tileX: tile.x + 12,
            tileY: tile.y,
          });
          this.explorationSystem.setCompassTargetByPinId(pin.id);
          this.emitExplorationChanged();
          eventBus.emit('hud:notice', {
            message: `Örnek işaret eklendi ve pusulaya sabitlendi: ${pin.name}`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_TELEPORT_DUNGEON':
        this.handleDevTeleportDungeon(command.kind);
        break;
      case 'DEV_TELEPORT_NEAREST_DUNGEON':
        this.handleDevTeleportNearestDungeon();
        break;
      case 'DEV_TELEPORT_NEAREST_CABIN':
        this.handleDevTeleportNearestCabin();
        break;
      case 'DEV_GIVE_DUNGEON_KIT':
        if (inv) {
          inv.addItem('dungeon_key', 2, 'rare', 0, true);
          inv.addItem('ancient_staff_tome', 1, 'epic', 0, true);
          inv.addItem('temple_traps_tome', 1, 'epic', 0, true);
          inv.addItem('dungeon_relic_tome', 1, 'epic', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '+2 Zindan Anahtarı ve 3 Keşif Tarif Kitabı envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_PICKAXE_KEY_KIT':
        if (inv) {
          inv.addItem('wooden_pickaxe', 1, 'common', 0, true);
          inv.addItem('copper_pickaxe', 1, 'common', 0, true);
          inv.addItem('iron_pickaxe', 1, 'uncommon', 0, true);
          inv.addItem('gold_pickaxe', 1, 'uncommon', 0, true);
          inv.addItem('fire_pickaxe', 1, 'rare', 0, true);
          inv.addItem('frost_pickaxe', 1, 'rare', 0, true);
          inv.addItem('volt_pickaxe', 1, 'epic', 0, true);
          inv.addItem('ancient_pickaxe', 1, 'legendary', 0, true);
          inv.addItem('ancient_temple_key', 1, 'epic', 0, true);
          inv.addItem('boss_vault_key', 2, 'legendary', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '⛏ 8 kademe kazma (%35..%100), Kadim Tapınak Anahtarı ve +2 Boss Hazine Anahtarı eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_BIOME_WOOD_KIT':
        if (inv) {
          inv.addItem('wood', 20, 'common', 0, true);
          inv.addItem('ash_wood', 20, 'common', 0, true);
          inv.addItem('pine_wood', 20, 'common', 0, true);
          inv.addItem('palm_wood', 20, 'common', 0, true);
          inv.addItem('tree_sapling', 5, 'common', 0, true);
          inv.addItem('ash_sapling', 5, 'common', 0, true);
          inv.addItem('pine_sapling', 5, 'common', 0, true);
          inv.addItem('palm_sapling', 5, 'common', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '🌲 4 biyom odunu (x20) ve 4 biyom fidanı (x5) envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ACCESSORY_KIT':
        if (inv) {
          inv.addItem('tinkerer_workbench', 1, 'rare', 0, true);
          inv.addItem('wind_boots', 1, 'uncommon', 0, true);
          inv.addItem('cloud_bottle', 1, 'uncommon', 0, true);
          inv.addItem('feather_horseshoe', 1, 'rare', 0, true);
          inv.addItem('climbing_claws', 1, 'uncommon', 0, true);
          inv.addItem('miner_goggles', 1, 'rare', 0, true);
          inv.addItem('regen_band', 1, 'uncommon', 0, true);
          inv.addItem('mana_band', 1, 'uncommon', 0, true);
          inv.addItem('obsidian_skull', 1, 'rare', 0, true);
          inv.addItem('cobalt_emblem', 1, 'rare', 0, true);
          inv.addItem('magnet_charm', 1, 'rare', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '⚒ Birleştirme Tezgâhı + 10 temel v2.7.0 aksesuar envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_QUALITY_PURITY_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('anvil', 1, 'common', 0, true);
          inv.addItem('furnace', 1, 'common', 0, true);
          inv.addItem('jewelcrafting_table', 1, 'rare', 0, true);
          inv.addItem('iron_ingot', 12, 'common', 0, true, undefined, undefined, 'standard');
          inv.addItem('iron_ingot', 12, 'common', 0, true, undefined, undefined, 'pure');
          inv.addItem('iron_ingot', 12, 'common', 0, true, undefined, undefined, 'flawless');
          inv.addItem('gold_ingot', 6, 'uncommon', 0, true, undefined, undefined, 'pure');
          inv.addItem('gold_ingot', 6, 'uncommon', 0, true, undefined, undefined, 'flawless');
          inv.addItem('fire_ruby', 2, 'rare', 0, true, undefined, undefined, 'pure');
          inv.addItem('water_sapphire', 2, 'rare', 0, true, undefined, undefined, 'pure');
          inv.addItem('earth_emerald', 2, 'rare', 0, true, undefined, undefined, 'flawless');
          inv.addItem('air_topaz', 2, 'rare', 0, true, undefined, undefined, 'flawless');
          inv.addItem('iron_sword', 1, 'common', 0, true, undefined, undefined, undefined, 'common');
          inv.addItem('iron_pickaxe', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          this.wallet = addWalletCopper(this.wallet, 2000);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⚒ v2.9.0 Test Kiti verildi: Standart/Saf/Kusursuz Demir & Altın Külçeleri, 4 Mücevher, Sıradan Demir Kılıç (0 Soket), Epik Demir Kazma (3 Soket) ve +2000 Bakır!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_MAGIC_GEAR_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('fire_catalyst_staff', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem(
            'ancient_crystal_staff',
            1,
            'epic',
            0,
            true,
            undefined,
            undefined,
            undefined,
            'epic'
          );
          inv.addItem('grimoire_fire', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('grimoire_frost', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem(
            'grimoire_lightning',
            1,
            'epic',
            0,
            true,
            undefined,
            undefined,
            undefined,
            'epic'
          );
          inv.addItem('mana_potion', 8, 'common', 0, true);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '🪄 v3.0.0 Asa & Büyü Kitabı Test Kiti verildi: Ateş Katalizör Asası, Kadim Kristal Asa, 3 Grimoire (Kor/Ayaz/Yıldırım) ve 8 Mana İksiri!',
            tone: 'success',
          });
        }
        break;
      case 'MOUNT_TOGGLE':
        this.togglePlayerMount();
        break;
      case 'DEV_GIVE_COMPANION_MOUNT_KIT':
        if (inv) {
          this.devToolsUsed = true;
          for (const petId of ALL_PET_IDS) {
            const def = getItemById(petId);
            inv.addItem(petId, 1, def?.baseRarity ?? 'rare', 0, true);
          }
          for (const mountId of ALL_MOUNT_IDS) {
            const def = getItemById(mountId);
            inv.addItem(mountId, 1, def?.baseRarity ?? 'rare', 0, true);
          }
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('pet_chime');
          eventBus.emit('hud:notice', {
            message:
              '🐾 v3.3.0 Yoldaş & Binek Test Kiti verildi: 5 Işıklı Yoldaş Ruh + 4 Binek! Envanter (I) yuvalarına tak ve V ile binek çağır!',
            tone: 'success',
          });
        }
        break;
      case 'RECALL_ALL_MINIONS':
        {
          const recalled = this.minionPool?.recallAll(this.particlePool) ?? 0;
          if (recalled > 0) {
            this.emitCombatChanged();
            this.emitSnapshot(this.time.now, true);
            eventBus.emit('hud:notice', {
              message: `🐾 ${recalled} aktif çağrı minyonu geri çağrıldı.`,
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_GIVE_COMBAT_VARIETY_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('boomerang_wood', 1, 'common', 0, true, undefined, undefined, undefined, 'common');
          inv.addItem('boomerang_frost', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('boomerang_ember', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('yoyo_iron', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('yoyo_obsidian', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('yoyo_tempest', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('summon_slime_staff', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('summon_ember_imp', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('summon_storm_raven', 1, 'legendary', 0, true, undefined, undefined, undefined, 'legendary');
          inv.addItem('wooden_bow', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('arrow_fire', 40, 'uncommon', 0, true);
          inv.addItem('arrow_frost', 40, 'uncommon', 0, true);
          inv.addItem('arrow_pierce', 40, 'rare', 0, true);
          inv.addItem('arrow_lightning', 40, 'rare', 0, true);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('minion_summon');
          eventBus.emit('hud:notice', {
            message:
              '⚔️ v3.4.0 Savaş Çeşitliliği Test Kiti verildi: 3 Bumerang, 3 Yoyo, 3 Çağrı Asası, Yay ve 4×40 Özel Ok!',
            tone: 'success',
          });
        }
        break;
      case 'TUTORIAL_SKIP_STEP':
        if (this.tutorialState.status === 'active') {
          this.tutorialState = skipCurrentTutorialStep(this.tutorialState);
          this.markWorldDirty();
          this.emitSnapshot(this.time.now, true);
          soundEngine.playSfx('ui_click');
        }
        break;
      case 'TUTORIAL_SKIP_ALL':
        this.tutorialState = skipTutorial(this.tutorialState);
        this.markWorldDirty();
        this.emitSnapshot(this.time.now, true);
        soundEngine.playSfx('ui_click');
        eventBus.emit('hud:notice', {
          message:
            '🎓 Eğitim kapatıldı — istediğin zaman J Görev Günlüğü\'nden yeniden başlatabilirsin.',
          tone: 'info',
        });
        break;
      case 'TUTORIAL_RESTART':
        this.tutorialState = restartTutorial(this.tutorialState);
        this.closeAllModals();
        this.markWorldDirty();
        this.emitSnapshot(this.time.now, true);
        soundEngine.playSfx('ui_click');
        eventBus.emit('hud:notice', {
          message: '🎓 Başlangıç Eğitimi 1. adımdan yeniden başlatıldı!',
          tone: 'success',
        });
        break;
      case 'DEV_RESET_TUTORIAL':
        this.devToolsUsed = true;
        this.tutorialState = createNewWorldTutorialState();
        this.closeAllModals();
        this.markWorldDirty();
        this.emitSnapshot(this.time.now, true);
        soundEngine.playSfx('ui_click');
        eventBus.emit('hud:notice', {
          message: '🎓 Başlangıç Eğitimi sıfırlandı ve Adım 1/6\'dan başlatıldı!',
          tone: 'success',
        });
        break;
      case 'DEV_GIVE_V342_ARMOR_SETS_KIT':
        if (inv) {
          this.devToolsUsed = true;
          // Complete Buzul Seti (3/3)
          inv.addItem('frost_helm', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('glacier_chestplate', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('glacier_greaves', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          // Complete Fırtına Seti (3/3)
          inv.addItem('tempest_helm', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('tempest_plate', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('tempest_greaves', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          // Complete Kül Tahtı Seti (3/3)
          inv.addItem('fire_guardian_helm', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('fire_guardian_chestplate', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('fire_guardian_greaves', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('level_up');
          eventBus.emit('hud:notice', {
            message:
              '🛡️ v3.4.2 Zırh Seti Test Kiti verildi: Buzul (3/3), Fırtına (3/3) ve Kül Tahtı (3/3)! Envanterden (I) kuşanıp set bonusunu test et!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_START_BLOOD_MOON':
        this.devToolsUsed = true;
        this.startV350BloodMoonEvent(true);
        break;
      case 'DEV_START_ELEMENTAL_INVASION':
        this.devToolsUsed = true;
        this.startV350ElementalInvasionEvent(true);
        break;
      case 'DEV_DROP_SAFE_METEOR':
        this.devToolsUsed = true;
        this.triggerV350SafeMeteorStrike();
        break;
      case 'DEV_END_V350_EVENT':
        this.devToolsUsed = true;
        if (this.worldEventSystem) {
          const endedV350 = this.worldEventSystem.cancelV350ActiveEvent();
          const endedLegacy = this.worldEventSystem.endAllActiveEvents('cancelled');
          if (endedV350 || endedLegacy) {
            this.bloodMoonKillCount = 0;
            this.emitWorldEventsChanged();
            this.emitSnapshot(this.time.now, true);
            this.markWorldDirty();
            soundEngine.playSfx('ui_click');
            eventBus.emit('hud:notice', {
              message: 'Aktif dünya olayı sonlandırıldı.',
              tone: 'info',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: 'Sonlandırılacak aktif bir dünya olayı yok.',
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_GIVE_V350_EVENT_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('blood_moon_sigil', 2, 'rare');
          inv.addItem('invasion_banner', 2, 'rare');
          inv.addItem('meteor_caller', 2, 'rare');
          inv.addItem('meteor_helmet', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('meteor_chestplate', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('meteor_leggings', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('meteor_blade', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('meteor_catalyst_staff', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('crimson_fang_blade', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('invasion_emblem', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('meteor_bar', 20, 'rare');
          inv.addItem('blood_shard', 10, 'uncommon');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('level_up');
          eventBus.emit('hud:notice', {
            message:
              '☄ v3.5.0 Olay & Göktaşı Kiti verildi: 3 Çağrı Eşyası, 3/3 Göktaşı Zırh Seti, Göktaşı Kılıcı/Asası, Kızıl Diş ve İstila Amblemi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_V360_BASE_DEFENSE_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('turret_arrow', 2, 'uncommon');
          inv.addItem('turret_flame', 2, 'rare');
          inv.addItem('turret_storm', 2, 'epic');
          inv.addItem('armor_mannequin', 2, 'uncommon');
          inv.addItem('weapon_rack', 2, 'uncommon');
          inv.addItem('chandelier_iron', 2, 'uncommon');
          inv.addItem('bookshelf_ornate', 1, 'uncommon');
          inv.addItem('victory_banner', 2, 'rare');
          inv.addItem('copper_wire', 30, 'common');
          inv.addItem('copper_wrench', 1, 'uncommon');
          inv.addItem('wall_lever', 2, 'common');
          inv.addItem('iron_helmet', 1, 'rare', 2, true, undefined, undefined, undefined, 'rare');
          inv.addItem(
            'iron_chestplate',
            1,
            'rare',
            2,
            true,
            undefined,
            undefined,
            undefined,
            'rare'
          );
          inv.addItem('iron_greaves', 1, 'rare', 2, true, undefined, undefined, undefined, 'rare');
          inv.addItem('sunfire_blade', 1, 'epic', 3, true, undefined, undefined, undefined, 'epic');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('level_up');
          eventBus.emit('hud:notice', {
            message:
              '🏰 v3.6.0 Üs Savunma & Sergileme Kiti verildi: 3 Savunma Tareti, Manken, Silah Rafı, Avize, Kitaplık, Sancak, Kablo & Sergi Ekipmanı!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_V371_BAG_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('backpack_small', 1, 'uncommon');
          inv.addItem('backpack_medium', 1, 'rare');
          inv.addItem('backpack_large', 1, 'epic');
          inv.addItem('bag_ore_pouch', 1, 'rare');
          inv.addItem('bag_herb_pouch', 1, 'rare');
          inv.addItem('bag_linked_chest', 1, 'epic');
          inv.addItem('wooden_chest', 2, 'common');
          inv.addItem('iron_ore', 10, 'common', 0, true, undefined, undefined, 'pure');
          inv.addItem('gold_ore', 6, 'uncommon', 0, true, undefined, undefined, 'flawless');
          inv.addItem('copper_ore', 12, 'common');
          inv.addItem('healing_herb', 10, 'common');
          inv.addItem('wheat_seed', 10, 'common');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('level_up');
          eventBus.emit('hud:notice', {
            message:
              '🎒 v3.7.1 Çanta Test Kiti verildi: Küçük/Orta/Büyük Sırt Çantası, Maden & Bitki Kesesi, Boyutsal Sandık Kesesi ve örnek maden/bitkiler!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_TEST_CAVE_ENEMIES':
        if (this.activeWorld && this.enemyPool && this.player) {
          this.devToolsUsed = true;
          const pt = this.getPlayerCenterTile();
          const facing: 1 | -1 = this.player.getBody().facing === 'left' ? -1 : 1;
          const caveIds = ['cave_bat', 'skeleton_miner', 'rock_beetle', 'glow_shroom_fiend'] as const;
          let spawnedCount = 0;
          caveIds.forEach((enemyId, idx) => {
            const def = getEnemyById(enemyId);
            if (!def || !this.activeWorld || !this.enemyPool) {
              return;
            }
            const spot = findSafeDevSummonTile(
              this.activeWorld,
              pt.x,
              pt.y,
              idx % 2 === 0 ? facing : (facing === 1 ? -1 : 1),
              def.behavior === 'flying',
              5 + idx * 2
            );
            if (this.enemyPool.spawnEnemy(enemyId, spot.tileX, spot.tileY, false)) {
              spawnedCount += 1;
            }
          });
          this.emitSnapshot(this.time.now, true);
          soundEngine.playSfx('boss_warning');
          eventBus.emit('hud:notice', {
            message: `🦇 ${spawnedCount} mağara düşmanı çağrıldı: Mağara Yarasası, İskelet Madenci, Kaya Böceği ve Işıltılı Mantar İblisi!`,
            tone: spawnedCount > 0 ? 'info' : 'warning',
          });
        }
        break;
      case 'DEV_GIVE_NATURAL_BLOCKS_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('clay_block', 64, 'common');
          inv.addItem('gravel_block', 64, 'common');
          inv.addItem('mossy_stone', 64, 'common');
          inv.addItem('granite_block', 64, 'common');
          inv.addItem('marble_block', 64, 'common');
          inv.addItem('slate_block', 64, 'common');
          inv.addItem('clay_brick', 64, 'common');
          inv.addItem('marble_brick', 64, 'uncommon');
          inv.addItem('granite_brick', 64, 'uncommon');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          soundEngine.playSfx('level_up');
          eventBus.emit('hud:notice', {
            message:
              '🪨 Yeni Doğal Blok Kiti verildi: Kil, Çakıl, Yosunlu Taş, Granit, Mermer, Arduvaz ve 3 dekoratif tuğla (x64)!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ARMOR_SHOWCASE_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('iron_helmet', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('iron_chestplate', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('iron_greaves', 1, 'uncommon', 0, true, undefined, undefined, undefined, 'uncommon');
          inv.addItem('ash_wood_armor', 1, 'common', 0, true, undefined, undefined, undefined, 'common');
          inv.addItem('fire_guardian_helm', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('frost_helm', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('glacier_chestplate', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('tempest_plate', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('mountain_chestplate', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          inv.addItem('elemental_cloak', 1, 'epic', 0, true, undefined, undefined, undefined, 'epic');
          inv.addItem('crown_of_balance', 1, 'legendary', 0, true, undefined, undefined, undefined, 'legendary');
          inv.addItem('iron_sword', 1, 'rare', 0, true, undefined, undefined, undefined, 'rare');
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '🛡️ v3.0.1 Zırh Setleri Test Kiti verildi: Demir Set (Miğfer/Göğüslük/Dizlik), Kül Odunu, Ateş/Ayaz/Fırtına/Dağ Zırhları, Elemental Pelerin, Denge Tacı ve Demir Kılıç!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_EXPERT_ACCESSORY_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('acc_expert_root_heart', 1, 'epic', 0, true);
          inv.addItem('acc_expert_tempest_crest', 1, 'epic', 0, true);
          inv.addItem('acc_expert_balance_core', 1, 'legendary', 0, true);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '🔥 Uzman Aksesuar Test Kiti verildi: Kök Kalbi Tılsımı, Fırtına Kanadı Mührü ve Kadim Denge Çekirdeği!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_V390_SKY_FISHING_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('starfury_blade', 1, 'epic', 0, true);
          inv.addItem('acc_sky_wing_charm', 1, 'rare', 0, true);
          inv.addItem('wooden_fishing_rod', 1, 'common', 0, true);
          inv.addItem('iron_fishing_rod', 1, 'uncommon', 0, true);
          inv.addItem('sky_fishing_rod', 1, 'rare', 0, true);
          inv.addItem('fishing_bait', 20, 'common', 0, true);
          inv.addItem('crate_wood', 2, 'uncommon', 0, true);
          inv.addItem('crate_golden', 2, 'rare', 0, true);
          inv.addItem('meal_grilled_carp', 2, 'uncommon', 0, true);
          inv.addItem('meal_frost_stew', 2, 'rare', 0, true);
          inv.addItem('meal_cave_skewer', 2, 'rare', 0, true);
          inv.addItem('meal_sky_feast', 2, 'epic', 0, true);
          inv.addItem('sky_ore', 12, 'rare', 0, true);
          inv.addItem('sky_bar', 6, 'rare', 0, true);
          inv.addItem('sunplate_brick', 20, 'uncommon', 0, true);
          inv.addItem('cloud_block', 20, 'common', 0, true);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⛅ Gökyüzü & Balıkçılık Test Kiti verildi: Yıldız Öfkesi Kılıcı, Gökyüzü Kanat Tılsımı, 3 Olta, Kasalar, 4 Boss Yemeği ve Gökyüzü Blokları!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_SIGNATURE_DROPS_KIT':
        if (inv) {
          this.devToolsUsed = true;
          const sigDrops = getAllSignatureDrops();
          const playerTile = this.getPlayerCenterTile();
          let droppedCount = 0;
          for (const entry of sigDrops) {
            const added = inv.addItem(entry.itemId, 1, entry.rarity, 0, true);
            if (!added) {
              this.droppedItemPool?.spawnAtTile(
                playerTile.x,
                playerTile.y,
                entry.itemId,
                1,
                entry.rarity
              );
              droppedCount += 1;
            }
          }
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              droppedCount > 0
                ? `✦ ${sigDrops.length} Canavar Nadir Ganimeti Kiti verildi (${sigDrops.length - droppedCount} çantaya, ${droppedCount} yere bırakıldı)!`
                : `✦ ${sigDrops.length} Canavar Nadir Ganimeti Kiti envanterine eklendi!`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_OUTER_BOSS_REWARDS_KIT':
        if (inv) {
          this.devToolsUsed = true;
          const playerTile = this.getPlayerCenterTile();
          const outerBossKit = [
            { itemId: 'seal_void_eye', count: 2, rarity: 'epic' },
            { itemId: 'seal_crimson_pharaoh', count: 2, rarity: 'epic' },
            { itemId: 'trophy_void_eye', count: 1, rarity: 'epic' },
            { itemId: 'trophy_crimson_pharaoh', count: 1, rarity: 'epic' },
            { itemId: 'staff_void_singularity', count: 1, rarity: 'legendary' },
            { itemId: 'blade_solar_eclipse', count: 1, rarity: 'legendary' },
            { itemId: 'acc_expert_void_iris', count: 1, rarity: 'legendary' },
            { itemId: 'acc_expert_solar_crown', count: 1, rarity: 'legendary' },
          ] as const;
          let droppedCount = 0;
          for (const entry of outerBossKit) {
            const added = inv.addItem(entry.itemId, entry.count, entry.rarity, 0, true);
            if (!added) {
              this.droppedItemPool?.spawnAtTile(
                playerTile.x,
                playerTile.y,
                entry.itemId,
                entry.count,
                entry.rarity
              );
              droppedCount += 1;
            }
          }
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              droppedCount > 0
                ? `👑 Dış Diyar Boss Ödül Kiti verildi (Mühürler, Kupalar, 2 Efsanevi Silah & 2 Uzman Aksesuar — ${droppedCount} eşya yere bırakıldı)!`
                : '👑 Dış Diyar Boss Ödül Kiti verildi: 2 Mühür, 2 Kupa, Hiçlik Tekilliği Asası, Güneş Tutulması Kılıcı & 2 Uzman Aksesuar!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ABYSS_KIT':
        if (inv) {
          this.devToolsUsed = true;
          const playerTile = this.getPlayerCenterTile();
          const abyssKit = [
            { itemId: 'abyss_helmet', count: 1, rarity: 'epic' },
            { itemId: 'abyss_chestplate', count: 1, rarity: 'epic' },
            { itemId: 'abyss_leggings', count: 1, rarity: 'epic' },
            { itemId: 'pickaxe_abyss', count: 1, rarity: 'epic' },
            { itemId: 'scythe_abyss', count: 1, rarity: 'epic' },
            { itemId: 'greatsword_abyss_rend', count: 1, rarity: 'legendary' },
            { itemId: 'seal_abyss_sovereign', count: 2, rarity: 'epic' },
            { itemId: 'trophy_abyss_sovereign', count: 1, rarity: 'epic' },
            { itemId: 'acc_abyss_veil', count: 1, rarity: 'epic' },
            { itemId: 'acc_obsidian_core', count: 1, rarity: 'epic' },
            { itemId: 'acc_expert_abyss_heart', count: 1, rarity: 'legendary' },
            { itemId: 'shadow_bar', count: 20, rarity: 'rare' },
            { itemId: 'abyss_core_bar', count: 20, rarity: 'epic' },
          ] as const;
          let droppedCount = 0;
          for (const entry of abyssKit) {
            const added = inv.addItem(entry.itemId, entry.count, entry.rarity, 0, true);
            if (!added) {
              this.droppedItemPool?.spawnAtTile(
                playerTile.x,
                playerTile.y,
                entry.itemId,
                entry.count,
                entry.rarity
              );
              droppedCount += 1;
            }
          }
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              droppedCount > 0
                ? `🕳 Kara Uçurum Ekipman Kiti verildi (3/3 Zırh, Kazma, Tırpan, Yarıcı, Mühür, Kupa & 3 Aksesuar — ${droppedCount} eşya yere bırakıldı)!`
                : '🕳 Kara Uçurum Ekipman Kiti envanterine eklendi: 3/3 Kara Uçurum Zırhı, Kazma, Tırpan, Kara Uçurum Yarıcı & 3 Aksesuar!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_TELEPORT_DEEP_ABYSS':
        if (this.activeWorld && this.player) {
          this.devToolsUsed = true;
          const isOuter = command.tier === 'outer';
          if (isOuter && !this.outerRealmsUnlocked) {
            this.outerRealmsUnlocked = true;
            this.applyActiveWorldBounds();
            this.outerBarrierGfx?.clear();
          }
          const bounds = this.activeWorld.getLayerBounds();
          const targetTileX = isOuter
            ? Math.max(24, Math.floor(this.worldPlayableBounds.innerMinX * 0.5))
            : Math.floor(
                (this.worldPlayableBounds.innerMinX + this.worldPlayableBounds.innerMaxX) * 0.5
              );
          const targetTileY = Math.min(
            this.activeWorld.height - 12,
            bounds.lava_world.startY +
              Math.max(8, Math.floor((bounds.lava_world.endY - bounds.lava_world.startY) * 0.42))
          );
          // Carve a safe basalt landing chamber so player never lands in rock or ether liquid
          for (let dy = -3; dy <= 1; dy += 1) {
            for (let dx = -3; dx <= 3; dx += 1) {
              const tx = targetTileX + dx;
              const ty = targetTileY + dy;
              if (!this.activeWorld.inBounds(tx, ty)) continue;
              if (dy === 1) {
                this.activeWorld.setFg(tx, ty, BLOCK_ID.ABYSS_BASALT);
              } else {
                this.activeWorld.setFg(tx, ty, BLOCK_ID.AIR);
                this.activeWorld.setLiquidLevel(tx, ty, 0);
              }
              if (this.activeWorld.getBg(tx, ty) === WALL_ID.NONE) {
                this.activeWorld.setBg(tx, ty, WALL_ID.ABYSS_WALL);
              }
            }
          }
          if (this.activeWorld.inBounds(targetTileX - 2, targetTileY)) {
            this.activeWorld.setFg(targetTileX - 2, targetTileY, BLOCK_ID.TORCH);
          }
          if (this.activeWorld.inBounds(targetTileX + 2, targetTileY)) {
            this.activeWorld.setFg(targetTileX + 2, targetTileY, BLOCK_ID.TORCH);
          }
          this.chunkPool?.markTileDirty(targetTileX, targetTileY);
          const pos = getSpawnPixelPosition({ x: targetTileX, y: targetTileY });
          this.player.reset(pos.x, pos.y);
          const cam = this.cameras.main;
          cam.centerOn(pos.x + 6, pos.y - 24);
          this.chunkPool?.primeVisible(cam);
          this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
          this.updateParallax();
          this.evaluateAndBroadcastAchievements(this.time.now, false);
          eventBus.emit('hud:notice', {
            message: isOuter
              ? '🕳 Kara Uçurum (Dış — Kademe 2: Uçurum Çekirdeği & Dış Diyar Derinliği) bölgesine ışınlandın.'
              : '🕳 Kara Uçurum (İç — Kademe 1: Gölge Cevheri & Eter Havuzları) bölgesine ışınlandın.',
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_GIVE_STATION_SHOWCASE_KIT':
        if (inv) {
          this.devToolsUsed = true;
          inv.addItem('workbench', 1, 'common', 0, true);
          inv.addItem('anvil', 1, 'common', 0, true);
          inv.addItem('campfire', 1, 'common', 0, true);
          inv.addItem('alchemy_table', 1, 'uncommon', 0, true);
          inv.addItem('enchanting_table', 1, 'rare', 0, true);
          inv.addItem('tinkerer_workbench', 1, 'rare', 0, true);
          inv.addItem('furnace', 1, 'common', 0, true);
          inv.addItem('elemental_forge', 1, 'epic', 0, true);
          inv.addItem('ancient_forge', 1, 'legendary', 0, true);
          this.craftingSystem?.syncDiscoveryFromInventory(inv);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⚒️ v3.0.2 Çok-Karolu İstasyon Kiti verildi: Tezgâh/Örs/Kamp (2×1), Simya/Efsun/Birleştirme (2×2), Fırın/Element/Kadim Ocak (3×2)!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_SPAWN_SHOWCASE_CREATURES':
        this.handleDevSpawnShowcaseCreatures();
        break;
      case 'DEV_TOGGLE_OUTER_REALMS_BARRIER':
        if (this.activeWorld) {
          this.outerRealmsUnlocked = !this.outerRealmsUnlocked;
          this.applyActiveWorldBounds();
          if (this.outerRealmsUnlocked) {
            this.outerBarrierGfx?.clear();
            soundEngine.playSfx('temple_unlock');
            this.evaluateAndBroadcastAchievements(this.time.now, false);
            eventBus.emit('hud:notice', {
              message: OUTER_REALMS_UNLOCKED_NOTICE,
              tone: 'success',
            });
          } else {
            // If player is outside inner bounds while re-locking, snap safely inside
            const body = this.player?.getBody();
            if (body) {
              const pTileX = Math.floor((body.x + body.width * 0.5) / TILE_SIZE);
              if (
                pTileX < this.worldPlayableBounds.innerMinX ||
                pTileX >= this.worldPlayableBounds.innerMaxX
              ) {
                this.teleportToTarget('starter_forest');
              }
            }
            eventBus.emit('hud:notice', {
              message: '🛡 Kadim Sınır Kalkanları tekrar mühürlendi (Kilitli Mod).',
              tone: 'info',
            });
          }
          this.markWorldDirty();
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_TELEPORT_OUTER_BOUNDARY':
        if (this.activeWorld && this.player) {
          const isLeft = command.side === 'left';
          const targetTileX = isLeft
            ? Math.max(8, this.worldPlayableBounds.innerMinX + 6)
            : Math.min(this.activeWorld.width - 8, this.worldPlayableBounds.innerMaxX - 6);
          const standTile = this.findSurfaceStandTileNearX(this.activeWorld, targetTileX);
          const pos = getSpawnPixelPosition(standTile);
          this.player.reset(pos.x, pos.y);
          const cam = this.cameras.main;
          cam.centerOn(pos.x + 6, pos.y - 24);
          this.chunkPool?.primeVisible(cam);
          this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
          this.updateParallax();
          eventBus.emit('hud:notice', {
            message: isLeft
              ? '⬅️ Sol Kadim Sınıra (Astral Hiçlik Yarığı sınırı) ışınlandın.'
              : '➡️ Sağ Kadim Sınıra (Kızıl Güneş Harabeleri sınırı) ışınlandın.',
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_TELEPORT_BIOME_DUNGEON':
        if (this.activeWorld && this.player) {
          const targetDungeon = this.activeBiomeDungeons.find((d) => d.id === command.dungeonId);
          if (!targetDungeon) {
            eventBus.emit('hud:notice', {
              message: 'Bu dünyada v4.4.0 Biyom Zindanı bulunamadı (Yeni Dünya v10 oluşturun).',
              tone: 'warning',
            });
            break;
          }
          if (targetDungeon.outerRealm && !this.outerRealmsUnlocked) {
            this.outerRealmsUnlocked = true;
            this.applyActiveWorldBounds();
          }
          const standPos = getSpawnPixelPosition({
            x: targetDungeon.entranceTile.x,
            y: targetDungeon.entranceTile.y,
          });
          this.player.reset(standPos.x, standPos.y);
          const cam = this.cameras.main;
          cam.centerOn(standPos.x + 6, standPos.y - 24);
          this.chunkPool?.primeVisible(cam);
          this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
          this.updateParallax();
          this.stepExplorationAtTile(targetDungeon.entranceTile.x, targetDungeon.entranceTile.y);
          eventBus.emit('hud:notice', {
            message: `🏛 ${targetDungeon.name} girişine ışınlandın (${targetDungeon.rooms.length} oda).`,
            tone: 'info',
          });
          this.emitDungeonChanged();
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_GIVE_BIOME_DUNGEON_KIT':
        if (inv) {
          for (const keyId of ALL_DUNGEON_KEY_IDS) {
            const def = getItemById(keyId);
            inv.addItem(keyId, 1, def?.baseRarity ?? 'rare', 0, true);
          }
          for (const relicId of ALL_DUNGEON_RELIC_IDS) {
            const def = getItemById(relicId);
            inv.addItem(relicId, 1, def?.baseRarity ?? 'epic', 0, true);
          }
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '🗝 5 Zindan Anahtarı ve 12 Benzersiz Zindan Kalıntısı envantere eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_UNLOCK_ALL_BIOME_DUNGEONS':
        if (this.activeWorld) {
          if (!this.outerRealmsUnlocked) {
            this.outerRealmsUnlocked = true;
            this.applyActiveWorldBounds();
          }
          let newlyUnlocked = 0;
          for (const dungeon of this.activeBiomeDungeons) {
            if (!this.unlockedBiomeDungeonIds.has(dungeon.id)) {
              this.unlockBiomeDungeonGate(dungeon, null, true);
              newlyUnlocked += 1;
            }
          }
          this.evaluateAndBroadcastAchievements(this.time.now, false);
          this.emitDungeonChanged();
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              newlyUnlocked > 0
                ? `🔓 ${newlyUnlocked} Biyom Zindanı mührü açıldı!`
                : 'Tüm Biyom Zindanları zaten açık.',
            tone: 'success',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_SPAWN_AI_TEST_ENEMY':
        if (this.enemyPool && this.activeWorld && this.player) {
          const archetypeEnemyMap: Record<string, string> = {
            front_shielded: 'briar_shieldbearer',
            sniper_telegraph: 'crystal_lancer',
            ceiling_ambush: 'canopy_stalker',
            splitter_burst: 'magma_splitter',
            blink_flanker: 'rift_flanker',
          };
          const enemyId = archetypeEnemyMap[command.archetype] ?? 'briar_shieldbearer';
          const pTile = this.getPlayerCenterTile();
          const dir = this.player.getBody().facing === 'left' ? -1 : 1;
          const spawnX = Math.max(4, Math.min(this.activeWorld.width - 5, pTile.x + dir * 6));
          const spawnY = Math.max(4, Math.min(this.activeWorld.height - 5, pTile.y - 1));
          const spawned = this.enemyPool.spawnEnemy(enemyId, spawnX, spawnY, false);
          const enemyDef = getEnemyById(enemyId);
          eventBus.emit('hud:notice', {
            message: spawned
              ? `⚔ AI Test Yaratığı doğdu: ${enemyDef?.name ?? enemyId}`
              : 'Düşman havuzu dolu (24/24).',
            tone: spawned ? 'info' : 'warning',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_GIVE_V450_KIT':
        if (inv) {
          const v450Drops = [
            'acc_briar_buckler',
            'bow_crystal_rail',
            'acc_coral_shell',
            'staff_frost_beam',
            'acc_magma_split_core',
            'dagger_ash_blink',
            'rifle_astral_prism',
            'spear_phalanx_bastion',
          ];
          for (const dropId of v450Drops) {
            const def = getItemById(dropId);
            inv.addItem(dropId, 1, def?.baseRarity ?? 'rare', 0, true);
          }
          for (const potId of BIOME_POTION_IDS) {
            const def = getItemById(potId);
            inv.addItem(potId, 3, def?.baseRarity ?? 'uncommon', 0, true);
          }
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '🧪 v4.5.0 Kiti: 8 Yeni Nadir Ganimet ve 7 Biyom İksiri (×3) envantere eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'PLAYTEST_APPLY_STAGE_PRESET':
        if (this.playtestPluginEnabled) {
          this.handlePlaytestApplyStagePreset(command.presetId);
        }
        break;
      case 'PLAYTEST_SET_NOCLIP':
        if (this.playtestPluginEnabled) {
          this.playtestNoclipEnabled = Boolean(command.enabled);
          if (this.playtestNoclipEnabled) {
            this.playtestAutoBotEnabled = false;
            this.playtestBotStatusLabel = 'Serbest Uçuş Aktif';
          }
          eventBus.emit('hud:notice', {
            message: this.playtestNoclipEnabled
              ? '🕊 Serbest Uçuş (Noclip) AÇIK — WASD/Joystick ile bloklardan geç.'
              : '🕊 Serbest Uçuş (Noclip) KAPALI.',
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'PLAYTEST_SET_GOD_MODE':
        if (this.playtestPluginEnabled) {
          this.godModeEnabled = Boolean(command.enabled);
          eventBus.emit('hud:notice', {
            message: `🛡 Ölümsüzlük (God Mode): ${this.godModeEnabled ? 'AÇIK' : 'KAPALI'}.`,
            tone: this.godModeEnabled ? 'success' : 'info',
          });
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'PLAYTEST_SET_TIME_SCALE':
        if (this.playtestPluginEnabled) {
          this.playtestTimeScale = command.scale;
          eventBus.emit('hud:notice', {
            message: `⏩ Oyun Hızı: ${command.scale}×`,
            tone: 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'PLAYTEST_SET_AUTO_BOT':
        if (this.playtestPluginEnabled) {
          this.playtestAutoBotEnabled = Boolean(command.enabled);
          if (this.playtestAutoBotEnabled) {
            this.playtestNoclipEnabled = false;
            this.playtestBotStatusLabel = 'Aktif';
          } else {
            this.playtestBotStatusLabel = 'Kapalı';
            this.playtestActiveTargetName = null;
          }
          eventBus.emit('hud:notice', {
            message: this.playtestAutoBotEnabled
              ? '🤖 Canlı Oto-Oyuncu AI Botu BAŞLATILDI (Manuel dokununca öncelik sana geçer).'
              : '🤖 Oto-Oyuncu AI Botu DURDURULDU.',
            tone: this.playtestAutoBotEnabled ? 'success' : 'info',
          });
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'PLAYTEST_TELEPORT':
        if (this.playtestPluginEnabled) {
          this.handlePlaytestTeleport(command.target);
        }
        break;
      case 'PLAYTEST_SUMMON_AND_FIGHT':
        if (this.playtestPluginEnabled) {
          this.handlePlaytestSummonAndFight(command.kind, command.targetId, command.enableBot);
        }
        break;
      case 'PLAYTEST_CLEAR_ACTIVE_BOSS':
        if (this.playtestPluginEnabled) {
          const hadBoss = this.bossEntity?.isActive() ?? false;
          this.despawnAllBosses('pt_clear', 'world_reset');
          if (hadBoss) {
            eventBus.emit('hud:notice', {
              message: '🧹 Aktif boss ve tüm görsel/efekt katmanları temizlendi.',
              tone: 'info',
            });
            this.emitSnapshot(this.time.now, true);
          } else {
            eventBus.emit('hud:notice', {
              message: 'Şu anda aktif bir boss yok (sahne temizlendi).',
              tone: 'info',
            });
          }
        }
        break;
      case 'PLAYTEST_RESET_TELEMETRY':
        if (this.playtestPluginEnabled) {
          this.resetPlaytestTelemetry();
          this.emitSnapshot(this.time.now, true);
        }
        break;
      case 'DEV_SOLVE_NEARBY_PUZZLE':
        if (this.dungeonSystem) {
          const tile = this.getPlayerCenterTile();
          const solvedStruct = this.dungeonSystem.solveNearestPuzzleForDev(
            tile.x,
            tile.y,
            this.activeWorld ?? undefined
          );
          if (solvedStruct) {
            this.emitDungeonChanged();
            eventBus.emit('hud:notice', {
              message: `${solvedStruct.name} bulmacası çözüldü! Sandık mührü ve geçit açıldı.`,
              tone: 'success',
            });
          }
        }
        break;
      case 'DEV_GIVE_TRAP_PACK':
        if (inv) {
          inv.addItem('spike_trap', 4, 'uncommon', 0, true);
          inv.addItem('dart_trap', 3, 'rare', 0, true);
          inv.addItem('flame_trap', 3, 'rare', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '+4 Diken, +3 Ok ve +3 Alev Tuzağı envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'NPC_MODAL_TOGGLE':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setNpcModalOpen(!this.isNpcModalOpen);
        }
        break;
      case 'NPC_MODAL_OPEN':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setNpcModalOpen(true, command.npcId);
        }
        break;
      case 'NPC_MODAL_CLOSE':
        this.setNpcModalOpen(false);
        break;
      case 'NPC_SELECT':
        this.activeNpcId = command.npcId;
        eventBus.emit('NPC_INTERACTED', { npcId: command.npcId });
        this.emitModalChanged();
        this.emitNpcChanged();
        break;
      case 'HOUSING_CHECK_CURRENT':
        this.handleCheckCurrentHousing();
        break;
      case 'NPC_ASSIGN_HOUSE':
        if (this.npcSystem) {
          const res = this.npcSystem.assignNpcToHouse(
            command.npcId,
            command.roomId,
            this.getNpcEligibilityContext()
          );
          if (res.ok) {
            const npcDef = getNpcById(command.npcId);
            this.emitNpcChanged();
            this.emitSnapshot(this.time.now, true);
            eventBus.emit('hud:notice', {
              message: `${npcDef?.name ?? command.npcId} yeni evine yerleşti!`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: res.reason ?? 'NPC ataması yapılamadı.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'NPC_UNASSIGN_HOUSE':
        if (this.npcSystem && this.npcSystem.unassignNpc(command.npcId)) {
          this.emitNpcChanged();
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message: `${getNpcById(command.npcId)?.name ?? command.npcId} konut ataması kaldırıldı.`,
            tone: 'info',
          });
        }
        break;
      case 'SHOP_BUY_ITEM':
        if (this.npcSystem && inv) {
          const buyRes = this.npcSystem.buyFromNpc({
            npcId: command.npcId,
            itemId: command.itemId,
            quantity: command.quantity,
            wallet: this.wallet,
            inventory: inv,
            defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
            travelingMerchant: this.worldEventSystem?.getTravelingMerchantState(),
          });
          if (buyRes.ok) {
            this.wallet = buyRes.nextWallet;
            if (command.npcId === 'traveling_merchant') {
              this.worldEventSystem?.consumeTravelingMerchantStock(
                command.itemId,
                buyRes.boughtCount
              );
            }
            const boughtItem = getItemById(command.itemId);
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitCombatChanged();
            this.emitNpcChanged();
            eventBus.emit('hud:notice', {
              message: `Satın alındı: ${buyRes.boughtCount}× ${boughtItem?.name ?? command.itemId} (-${formatCopperCoins(buyRes.totalCostCopper)})`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: buyRes.reason ?? 'Satın alma başarısız.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'SHOP_SELL_SLOT':
        if (this.npcSystem && inv) {
          const sellRes = this.npcSystem.sellToNpc({
            npcId: command.npcId,
            container: command.container,
            slotIndex: command.slotIndex,
            quantity: command.quantity,
            wallet: this.wallet,
            inventory: inv,
          });
          if (sellRes.ok) {
            this.wallet = sellRes.nextWallet;
            const soldDef = sellRes.itemId ? getItemById(sellRes.itemId) : undefined;
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitCombatChanged();
            this.emitNpcChanged();
            eventBus.emit('hud:notice', {
              message: `Satıldı: ${sellRes.soldCount}× ${soldDef?.name ?? sellRes.itemId ?? 'Eşya'} (+${formatCopperCoins(sellRes.earnedCopper)})`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: sellRes.reason ?? 'Eşya satılamadı.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'NPC_LEARN_RECIPE':
        if (this.npcSystem && crafting) {
          const teachRes = this.npcSystem.teachRecipe(
            command.npcId,
            command.recipeId,
            crafting
          );
          if (teachRes.ok) {
            this.emitCraftingChanged();
            this.emitNpcChanged();
            const learnedLabel =
              command.recipeId === 'recipe_water_breathing_potion'
                ? 'Su Altı Nefes İksiri (Simya Masası)'
                : 'Usta İşi Yüzük (Demir Örs)';
            eventBus.emit('hud:notice', {
              message: teachRes.alreadyLearned
                ? 'Bu özel tarif zaten öğrenildi!'
                : `Yeni NPC tarifi öğrenildi: ${learnedLabel}!`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: teachRes.reason ?? 'Tarif öğrenilemedi.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'DEV_BUILD_SAMPLE_HOUSE':
        this.handleDevBuildSampleHouse();
        break;
      case 'DEV_HOUSE_ALL_NPCS':
        this.handleDevHouseAllNpcs();
        break;
      case 'DEV_RESTOCK_SHOPS':
        if (this.npcSystem) {
          this.npcSystem.restockAllShops(gameManager.getGameTime().day);
          this.emitNpcChanged();
          eventBus.emit('hud:notice', {
            message: 'Tüm NPC dükkân stokları yenilendi!',
            tone: 'success',
          });
        }
        break;
      case 'QUEST_TOGGLE':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setQuestModalOpen(!this.isQuestModalOpen);
        }
        break;
      case 'QUEST_CLOSE':
        this.setQuestModalOpen(false);
        break;
      case 'QUEST_ACCEPT':
        if (this.questSystem) {
          const acc = this.questSystem.acceptQuest(command.questId, this.buildQuestRetroContext());
          if (acc.ok) {
            this.emitNpcChanged();
            this.emitSnapshot(this.time.now, true);
            eventBus.emit('hud:notice', {
              message: 'Yeni görev kabul edildi!',
              tone: 'info',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: acc.reason ?? 'Görev kabul edilemedi.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'QUEST_CLAIM_REWARD':
        if (this.questSystem) {
          const claim = this.questSystem.claimQuest({
            questId: command.questId,
            wallet: this.wallet,
            stats: this.characterStats ?? undefined,
            inventory: inv ?? undefined,
            retroCtx: this.buildQuestRetroContext(),
          });
          if (claim.ok && claim.reward) {
            this.wallet = claim.nextWallet;
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitCombatChanged();
            this.emitNpcChanged();
            this.emitSnapshot(this.time.now, true);
            const parts: string[] = [];
            if (claim.reward.xp > 0) parts.push(`+${claim.reward.xp} XP`);
            if (claim.reward.copper > 0) parts.push(`+${formatCopperCoins(claim.reward.copper)}`);
            if (claim.reward.ancientTokens && claim.reward.ancientTokens > 0) {
              parts.push(`+${claim.reward.ancientTokens} Kadim Jeton`);
            }
            eventBus.emit('hud:notice', {
              message: `Görev ödülü alındı: ${parts.join(' · ')}`,
              tone: 'success',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: claim.reason ?? 'Ödül alınamadı.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'QUEST_TOGGLE_TRACK':
        if (this.questSystem) {
          const tr = this.questSystem.toggleTrackQuest(command.questId);
          if (!tr.ok && tr.reason) {
            eventBus.emit('hud:notice', { message: tr.reason, tone: 'warning' });
          }
        }
        break;
      case 'DEV_TRIGGER_WORLD_EVENT':
        this.handleDevTriggerWorldEvent(command.eventId, command.stormElement);
        break;
      case 'DEV_END_WORLD_EVENTS':
        if (this.worldEventSystem) {
          const endedAny = this.worldEventSystem.endAllActiveEvents('cancelled');
          this.activeMeteorVisuals = [];
          this.eventOverlayGfx?.clear();
          this.meteorVisualGfx?.clear();
          this.emitNpcChanged();
          this.emitSnapshot(this.time.now, true);
          if (!endedAny) {
            eventBus.emit('hud:notice', {
              message: 'Şu anda aktif bir dünya olayı bulunmuyor.',
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_COMPLETE_ACTIVE_QUESTS':
        if (this.questSystem) {
          const doneCount = this.questSystem.devCompleteAllActiveQuests();
          this.emitNpcChanged();
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message:
              doneCount > 0
                ? `${doneCount} aktif görev tamamlandı — Ödül almak için (J) aç!`
                : 'Tamamlanacak aktif görev yok.',
            tone: doneCount > 0 ? 'success' : 'info',
          });
        }
        break;
      case 'DEV_GIVE_METEOR_ORE':
        if (inv) {
          const count = Math.max(1, Math.floor(command.count || 10));
          inv.addItem('meteor_ore', count, 'rare');
          eventBus.emit('ITEM_COLLECTED', {
            itemId: 'meteor_ore',
            count,
            rarity: 'rare',
          });
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: `+${count} Meteor Cevheri eklendi — Meteor Külçesi tarifi açıldı!`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_FARMING_KIT':
        if (inv) {
          inv.addItem('wooden_hoe', 1, 'common', 0, true);
          inv.addItem('watering_can', 1, 'common', 0, true);
          inv.addItem('campfire', 2, 'common', 0, true);
          inv.addItem('wooden_bed', 1, 'common', 0, true);
          inv.addItem('wheat_seed', 8, 'common', 0, true);
          inv.addItem('carrot_seed', 8, 'common', 0, true);
          inv.addItem('herb_seed', 8, 'uncommon', 0, true);
          inv.addItem('fire_pepper_seed', 8, 'uncommon', 0, true);
          inv.addItem('wheat', 6, 'common');
          inv.addItem('carrot', 6, 'common');
          inv.addItem('healing_herb', 4, 'uncommon');
          inv.addItem('fire_pepper', 4, 'uncommon');
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: 'Tarım Başlangıç Kiti (Çapa, Sulama Kabı, 4 Tohum, Kamp Ateşi, Ahşap Yatak) eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_MATURE_ALL_CROPS':
        if (this.farmingSystem) {
          const matured = this.farmingSystem.matureAllCropsForTesting();
          this.emitLifeSystemsChanged();
          eventBus.emit('hud:notice', {
            message:
              matured > 0
                ? `${matured} ekili bitki hemen olgunlaştırıldı — hasat etmeye hazır!`
                : 'Olgunlaştırılacak ekili bitki bulunamadı.',
            tone: matured > 0 ? 'success' : 'info',
          });
        }
        break;
      case 'DEV_GRANT_PROFESSION_XP':
        if (this.professionMastery) {
          const xpAmount = Math.max(1, Math.floor(command.amount || 100));
          const farmRes = this.professionMastery.grantXp('farming', xpAmount);
          const cookRes = this.professionMastery.grantXp('cooking', xpAmount);
          if (farmRes.levelsGained > 0) {
            eventBus.emit('PROFESSION_LEVEL_UP', {
              professionId: 'farming',
              previousLevel: farmRes.previousLevel,
              newLevel: farmRes.state.level,
            });
          }
          if (cookRes.levelsGained > 0) {
            eventBus.emit('PROFESSION_LEVEL_UP', {
              professionId: 'cooking',
              previousLevel: cookRes.previousLevel,
              newLevel: cookRes.state.level,
            });
          }
          this.emitLifeSystemsChanged();
          eventBus.emit('hud:notice', {
            message: `+${xpAmount} Çiftçilik (Lv ${farmRes.state.level}) & Aşçılık (Lv ${cookRes.state.level}) Ustalık XP eklendi.`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_HUSBANDRY_FISHING_KIT':
        if (inv) {
          inv.addItem('wooden_fishing_rod', 1, 'common', 0, true);
          inv.addItem('iron_fishing_rod', 1, 'uncommon', 0, true);
          inv.addItem('sky_fishing_rod', 1, 'rare', 0, true);
          inv.addItem('fishing_bait', 15, 'common', 0, true);
          inv.addItem('wheat', 10, 'common', 0, true);
          inv.addItem('chicken_crate', 1, 'common', 0, true);
          inv.addItem('cow_bell', 1, 'uncommon', 0, true);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message:
              'Hayvancılık & Balıkçılık Kiti (Ahşap/Demir/Gökyüzü Oltası, 15 Yem, 10 Buğday, Tavuk Kafesi, İnek Çanı) eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_CREATE_TEST_POND':
        this.handleCreateTestPond();
        break;
      case 'DEV_PREPARE_ANIMAL_PRODUCTS':
        if (this.husbandrySystem) {
          const prepared = this.husbandrySystem.prepareAllProductsForTesting();
          const curTime = gameManager.getGameTime();
          const curTotalMin = getTotalGameMinutes(curTime.day, curTime.minuteOfDay);
          this.animalPool?.syncFromAnimals(this.husbandrySystem.getAllAnimals(), curTotalMin);
          this.emitLifeSystemsChanged();
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message:
              prepared > 0
                ? `${prepared} çiftlik hayvanının ürünü hazırlandı — sağ tıklayarak topla!`
                : 'Önce Tavuk Kafesi veya İnek Çanı ile çiftliğe hayvan yerleştir.',
            tone: prepared > 0 ? 'success' : 'info',
          });
        }
        break;
      case 'DEV_FORCE_FISHING_BITE':
        if (this.fishingSystem) {
          const forced = this.fishingSystem.forceBiteForTesting();
          if (forced) {
            if (this.player) {
              this.playerCombat?.showPlayerFloatingText(this.player, 'BALIK VURDU!', '#fde047');
            }
            this.emitLifeSystemsChanged();
            eventBus.emit('hud:notice', {
              message: '❗ Balık anında vurdu! Çekmek için ekrana tıkla!',
              tone: 'warning',
            });
          } else {
            eventBus.emit('hud:notice', {
              message: 'Önce bir su havuzuna olta at (Olta seçiliyken suya sağ tık).',
              tone: 'info',
            });
          }
        }
        break;
      case 'WORLD_CREATE':
        void this.handleCreateWorldAndPlay({
          worldName: command.worldName,
          seed: command.seed,
          size: command.size,
          difficulty: command.difficulty,
        });
        break;
      case 'WORLD_LOAD_SLOT':
        void this.handleLoadWorldSlot(command.slotId);
        break;
      case 'WORLD_CONTINUE_OR_QUICKSTART':
        void this.handleContinueOrQuickStart();
        break;
      case 'WORLD_DELETE_SLOT':
        void this.handleDeleteWorldSlot(command.slotId);
        break;
      case 'WORLD_EXPORT_SLOT_JSON':
        void this.handleExportWorldSlotJson(command.slotId);
        break;
      case 'WORLD_IMPORT_NEW_SLOT':
        void this.handleImportNewWorldSlot(command.jsonText);
        break;
      case 'WORLD_RETURN_TO_MENU':
        void this.handleReturnToMainMenu(Boolean(command.skipSave));
        break;
      case 'COLLECTION_TOGGLE':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setCollectionModalOpen(!this.isCollectionModalOpen);
        }
        break;
      case 'COLLECTION_CLOSE':
        this.setCollectionModalOpen(false);
        break;
      case 'CODEX_OPEN':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setCollectionModalOpen(true, {
            tab: command.tab ?? 'inspect',
            itemId: command.itemId ?? null,
          });
        }
        break;
      case 'COLLECTION_SET_TITLE':
        if (this.collectionSystem) {
          const res = this.collectionSystem.setActiveTitle(command.titleId);
          if (!res.ok) {
            eventBus.emit('hud:notice', {
              message: res.message ?? 'Bu unvan seçilemedi.',
              tone: 'warning',
            });
          } else {
            const snap = this.collectionSystem.getSnapshot();
            this.markWorldDirty();
            this.emitSnapshot(this.time.now, true);
            eventBus.emit('hud:notice', {
              message: snap.activeTitleName
                ? `Unvan kuşanıldı: ✦ ${snap.activeTitleName}`
                : 'Aktif unvan kaldırıldı.',
              tone: 'success',
            });
          }
        }
        break;
      case 'DEV_GIVE_ECHO_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('echo_resonator', 1, 'epic');
          this.inventorySystem.addItem('display_pedestal', 4, 'common');
          this.collectionSystem?.recordItemId('echo_resonator');
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: 'Yankı Rezonatörü ve 4 Müze Sergi Standı envantere eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_UNLOCK_ANCIENT_ECHOES':
        if (this.bossSystem) {
          this.bossSystem.unlockAncientEchoes();
          this.craftingSystem?.unlockBossRewardRecipes('lord_of_ancient_balance');
          this.emitBossChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: '4 Kadim Yankı kilidi açıldı (Final Boss bayrağı etkin)!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_ECHO_SHARDS':
        if (this.inventorySystem) {
          const qty = Math.max(1, Math.min(99, Math.floor(command.count)));
          this.inventorySystem.addItem('echo_shard', qty, 'epic');
          this.craftingSystem?.handleItemCollected('echo_shard');
          this.collectionSystem?.recordItemId('echo_shard');
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: `+${qty} Yankı Parçası envantere eklendi!`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_ADD_SAMPLE_COLLECTION':
        if (this.collectionSystem) {
          const added = this.collectionSystem.addSampleEntriesForDev();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              added > 0
                ? `${added} örnek koleksiyon kaydı eklendi — Kadim Kodeks (K) penceresini aç!`
                : 'Örnek koleksiyon kayıtları zaten mevcut.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_APPLY_CODEX_TEST_PROGRESS':
        if (this.collectionSystem && this.inventorySystem) {
          if (this.inventorySystem.countItem('wind_boots') === 0) {
            this.inventorySystem.addItem('wind_boots', 1, 'rare');
          }
          if (this.inventorySystem.countItem('ash_wood') < 5) {
            this.inventorySystem.addItem('ash_wood', 8, 'uncommon');
          }
          if (this.inventorySystem.countItem('iron_ore') < 5) {
            this.inventorySystem.addItem('iron_ore', 8, 'common');
          }
          this.collectionSystem.applyCodexTestProgressForDev();
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '📖 Kodeks test ilerlemesi uygulandı (Rüzgâr Çizmeleri, Kül Odunu, 5× Slime, 2× Kurt, 1× Kök Muhafızı)!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_UNLOCK_ALL_CODEX':
        if (this.collectionSystem) {
          const unlocked = this.collectionSystem.unlockAllCodexForDev();
          const allBiomes: readonly BiomeId[] = [
            'starter_forest',
            'fire_volcanic',
            'water_coast',
            'earth_highlands',
            'air_sky',
            'frost_glacier',
            'storm_peaks',
          ];
          for (const biomeId of allBiomes) {
            this.discoveredBiomes.add(biomeId);
          }
          this.emitCollectionChanged();
          this.emitExplorationChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: `📖 Kodeksin tamamı açıldı! (${unlocked.itemsCount} Eşya · ${allBiomes.length} Biyom · ${unlocked.enemiesCount} Düşman · ${unlocked.bossesCount} Boss)`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_TEST_SFX':
        soundEngine.playSfx(command.sfxId ?? 'level_up', {
          fromUserGesture: true,
          bypassThrottle: true,
        });
        this.emitSnapshot(this.time.now, true);
        eventBus.emit('hud:notice', {
          message: `SFX Test çalındı (${command.sfxId ?? 'level_up'}) · Motor: ${soundEngine.getStatus()}`,
          tone: 'info',
        });
        break;
      case 'DEV_TEST_PARTICLES':
        if (this.player && this.particlePool) {
          const b = this.player.getBody();
          const cx = b.x + b.width / 2;
          const cy = b.y + b.height / 2;
          this.particlePool.emitCelebration(cx, cy, 0xf2b749, 18);
          this.particlePool.emitParryBurst(cx, cy);
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message: `Parçacık patlaması tetiklendi (${this.particlePool.getActiveCount()} / ${this.particlePool.getCapacity()})`,
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_SAPLINGS_AND_AXE':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('tree_sapling', 10);
          this.inventorySystem.addItem('wooden_axe', 1);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '10 Ağaç Fidanı ve 1 Ahşap Balta envantere eklendi.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GROW_ALL_SAPLINGS': {
        const grownCount = this.growAllPlantedSaplingsNow();
        eventBus.emit('hud:notice', {
          message:
            grownCount > 0
              ? `${grownCount} fidan sağlıklı birer ağaca büyüdü!`
              : 'Büyütülebilecek uygun fidan bulunamadı (üstte 6 blok boşluk gerekli).',
          tone: grownCount > 0 ? 'success' : 'info',
        });
        break;
      }
      case 'DEV_GIVE_MOBILITY_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('wooden_platform', 30);
          this.inventorySystem.addItem('climbing_rope', 30);
          this.inventorySystem.addItem('grappling_hook', 1);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          eventBus.emit('hud:notice', {
            message: '30 Ahşap Platform, 30 Tırmanma Halatı ve 1 Demir Kanca envantere eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'SPELLBOOK_TOGGLE':
        if (gameManager.isPlaying() && !this.deathState.isDead) {
          this.setSpellbookModalOpen(!this.isSpellbookOpen);
        }
        break;
      case 'SPELLBOOK_CLOSE':
        this.setSpellbookModalOpen(false);
        break;
      case 'SPELL_EQUIP_SLOT':
        if (this.spellSystem) {
          const ok = this.spellSystem.equipSpellToSlot(command.slotIndex, command.spellId);
          if (ok) {
            soundEngine.playSfx('ui_click', { fromUserGesture: true });
            this.markWorldDirty();
            this.emitCombatChanged();
            const spellDef = getSpellById(command.spellId);
            if (spellDef) {
              eventBus.emit('hud:notice', {
                message: `${spellDef.name} → Yuva ${command.slotIndex + 1} kuşanıldı!`,
                tone: 'success',
              });
            }
          } else {
            eventBus.emit('hud:notice', {
              message: 'Bu büyü henüz kilitli — açma koşulunu tamamla.',
              tone: 'warning',
            });
          }
        }
        break;
      case 'DEV_GIVE_V130_WEAPONS':
        if (this.inventorySystem) {
          for (const weaponId of V130_WEAPON_IDS) {
            this.inventorySystem.addItem(weaponId, 1);
            this.collectionSystem?.recordItemId(weaponId);
          }
          this.syncSpellUnlocks(false);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitCollectionChanged();
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: '6 yeni v1.3.0 silahı (Hançer, Büyük Kılıç, Çekiç, Arbalet, Grimoire) eklendi!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_UNLOCK_ALL_SPELLS':
        if (this.spellSystem) {
          const newlyUnlocked = this.spellSystem.unlockAllSpells();
          this.markWorldDirty();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          eventBus.emit('hud:notice', {
            message:
              newlyUnlocked.length > 0
                ? `Tüm 20 büyü açıldı (+${newlyUnlocked.length} yeni)! Büyü Kitabını (B) aç.`
                : 'Tüm 20 büyü zaten açık (20/20).',
            tone: 'success',
          });
        }
        break;
      case 'DEV_APPLY_DUMMY_WET':
        if (this.trainingDummy && this.activeWorld && this.player) {
          if (!this.trainingDummy.isActive()) {
            const tile = this.getPlayerCenterTile();
            this.trainingDummy.spawnNear(
              this.activeWorld,
              tile.x,
              tile.y,
              this.player.getBody().facing
            );
          }
          this.trainingDummy.applyStatusForDev('wet', 8000, 1);
          eventBus.emit('hud:notice', {
            message: 'Kuklaya Islak (8s) uygulandı — Ateş büyüsü (Q) ile Buhar Patlaması tetikle!',
            tone: 'info',
          });
        }
        break;
      case 'ENCHANT_CLOSE':
        this.setEnchantModalOpen(false);
        break;
      case 'ENCHANT_APPLY':
        this.handleApplyEnchant(command.targetRef, command.enchantId);
        break;
      case 'DEV_GIVE_V140_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('iron_bucket', 2);
          this.inventorySystem.addItem('water_bucket', 2);
          this.inventorySystem.addItem('lava_bucket', 2);
          this.inventorySystem.addItem('obsidian', 12);
          this.inventorySystem.addItem('enchanting_table', 1);
          this.inventorySystem.addItem('water_breathing_potion', 4);
          this.inventorySystem.addItem('fire_crystal', 6);
          this.inventorySystem.addItem('coral_crystal', 6);
          this.inventorySystem.addItem('sky_crystal', 6);
          this.inventorySystem.addItem('ancient_stone', 6);
          this.inventorySystem.addItem('water_silver_ingot', 4);
          if (this.inventorySystem.countItem('iron_sword') === 0) {
            this.inventorySystem.addItem('iron_sword', 1);
          }
          if (this.inventorySystem.countItem('iron_helmet') === 0) {
            this.inventorySystem.addItem('iron_helmet', 1);
          }
          this.wallet = addWalletCopper(this.wallet, 1000);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              'v1.4.0 Kiti verildi: Kovalar, Obsidyen, Efsunlama Masası, Su Altı Nefes İksiri, Kristaller ve +1000 Bakır!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_HOUSE_ALL_7_NPCS':
        this.handleDevHouseAll7Npcs();
        break;
      case 'PLAYER_SHOP_CLOSE':
        this.setPlayerShopModalOpen(false);
        break;
      case 'PLAYER_SHOP_SET_NAME':
        if (this.playerShopSystem) {
          this.playerShopSystem.setShopName(command.shopName);
          this.emitPlayerShopChanged();
          this.markWorldDirty();
        }
        break;
      case 'PLAYER_SHOP_TOGGLE_OPEN':
        if (this.playerShopSystem) {
          this.playerShopSystem.setOpen(command.isOpen);
          this.emitPlayerShopChanged();
          this.markWorldDirty();
        }
        break;
      case 'PLAYER_SHOP_LIST_FROM_SLOT':
        if (this.playerShopSystem && this.inventorySystem) {
          const res = this.playerShopSystem.listItemFromInventory(
            this.inventorySystem,
            command.container,
            command.slotIndex,
            command.quantity,
            command.unitPriceCopper
          );
          if (res.ok) {
            soundEngine.playSfx('ui_click');
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitPlayerShopChanged();
            this.emitSnapshot(this.time.now, true);
            this.markWorldDirty();
          } else if (res.reason) {
            eventBus.emit('hud:notice', { message: res.reason, tone: 'warning' });
          }
        }
        break;
      case 'PLAYER_SHOP_UPDATE_PRICE':
        if (this.playerShopSystem) {
          const res = this.playerShopSystem.updateListingPrice(
            command.listingSlotIndex,
            command.unitPriceCopper
          );
          if (res.ok) {
            this.emitPlayerShopChanged();
            this.markWorldDirty();
          } else if (res.reason) {
            eventBus.emit('hud:notice', { message: res.reason, tone: 'warning' });
          }
        }
        break;
      case 'PLAYER_SHOP_REMOVE_LISTING':
        if (this.playerShopSystem && this.inventorySystem) {
          const res = this.playerShopSystem.removeListingToInventory(
            this.inventorySystem,
            command.listingSlotIndex
          );
          if (res.ok) {
            soundEngine.playSfx('ui_click');
            this.emitInventoryChanged();
            this.emitCraftingChanged();
            this.emitPlayerShopChanged();
            this.emitSnapshot(this.time.now, true);
            this.markWorldDirty();
          } else if (res.reason) {
            eventBus.emit('hud:notice', { message: res.reason, tone: 'warning' });
          }
        }
        break;
      case 'PLAYER_SHOP_COLLECT_VAULT':
        if (this.playerShopSystem) {
          const res = this.playerShopSystem.collectVault();
          if (res.collectedCopper > 0) {
            this.wallet = addWalletCopper(this.wallet, res.collectedCopper);
            soundEngine.playSfx('pickup');
            eventBus.emit('hud:notice', {
              message: `Dükkân kasasından +${formatCopperCoins(res.collectedCopper)} toplandı!`,
              tone: 'success',
            });
            this.emitCombatChanged();
            this.emitPlayerShopChanged();
            this.emitSnapshot(this.time.now, true);
            this.markWorldDirty();
          } else {
            eventBus.emit('hud:notice', {
              message: 'Dükkân kasasında toplanacak bakır yok.',
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_GIVE_V150_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('shop_stall', 1);
          this.inventorySystem.addItem('fire_ram_bell', 1);
          this.inventorySystem.addItem('water_deer_horn', 1);
          this.inventorySystem.addItem('cloud_goat_flute', 1);
          this.inventorySystem.addItem('crystal_beetle_jar', 1);
          this.inventorySystem.addItem('wheat', 10);
          this.inventorySystem.addItem('fire_pepper', 6);
          this.inventorySystem.addItem('healing_herb', 6);
          this.inventorySystem.addItem('carrot', 6);
          this.inventorySystem.addItem('stone', 10);
          this.inventorySystem.addItem('baked_bread', 4);
          this.inventorySystem.addItem('elixir_of_renewal', 2);
          this.wallet = addWalletCopper(this.wallet, 500);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              'v1.5.0 Kiti verildi: Satış Tezgâhı, 4 Fantastik Hayvan Çağırıcısı, Yemler, Yenilenme İksiri ve +500 Bakır!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_TRIGGER_SHOP_VISIT':
        if (this.playerShopSystem) {
          const outcome = this.playerShopSystem.triggerVisitNow(
            this.buildShopVisitContext(),
            true
          );
          if (outcome.purchased && outcome.sale) {
            this.handlePlayerShopSale(outcome.sale);
          } else {
            eventBus.emit('hud:notice', {
              message: outcome.reason ?? 'Müşteri satın almadı (satış tezgâhı, açık durum ve raf fiyatlarını kontrol et).',
              tone: 'info',
            });
          }
        }
        break;
      case 'DEV_GIVE_V160_FROST_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('frostbite_blade', 1);
          this.inventorySystem.addItem('glacier_bow', 1);
          this.inventorySystem.addItem('frost_helm', 1);
          this.inventorySystem.addItem('frost_ring', 1);
          this.inventorySystem.addItem('frost_berry_seed', 10);
          this.inventorySystem.addItem('frost_berry', 8);
          this.inventorySystem.addItem('frost_sorbet', 4);
          this.inventorySystem.addItem('snow_block', 40);
          this.inventorySystem.addItem('ice_block', 40);
          this.inventorySystem.addItem('frost_iron_ore', 20);
          this.inventorySystem.addItem('frost_crystal', 20);
          this.inventorySystem.addItem('frost_iron_ingot', 12);
          if (this.inventorySystem.countItem('wooden_hoe') === 0) {
            this.inventorySystem.addItem('wooden_hoe', 1);
          }
          if (this.inventorySystem.countItem('watering_can') === 0) {
            this.inventorySystem.addItem('watering_can', 1);
          }
          if (this.inventorySystem.countItem('wooden_fishing_rod') === 0) {
            this.inventorySystem.addItem('wooden_fishing_rod', 1);
          }
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.syncSpellUnlocks(false);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '❄️ v1.6.0 Buz Kiti verildi: Ayaz Kılıcı, Buzul Yayı, Buz Miğferi, Buzul Yüzüğü, Buz Çileği Tohumu, Şerbet ve Buz Cevherleri!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_FROST_SEAL':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('frost_seal', 3);
          this.inventorySystem.addItem('frost_essence', 10);
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message: '❄️ Ayaz Mührü (x3) ve Ayaz Özü (x10) verildi! Buzul Vadisinde veya Kadim Sunak üzerinde kullanabilirsin.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_V180_LIGHTNING_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('volt_spear', 1);
          this.inventorySystem.addItem('storm_greatsword', 1);
          this.inventorySystem.addItem('thunder_staff', 1);
          this.inventorySystem.addItem('volt_ring', 1);
          this.inventorySystem.addItem('copper_coil', 10);
          this.inventorySystem.addItem('lightning_crystal', 16);
          this.inventorySystem.addItem('thunder_ore', 16);
          this.inventorySystem.addItem('volt_ingot', 12);
          this.inventorySystem.addItem('storm_stone', 40);
          this.inventorySystem.addItem('storm_wall', 20);
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.syncSpellUnlocks(false);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⚡ v1.8.0 Yıldırım Kiti verildi: Volt Mızrağı, Fırtına Büyük Kılıcı, Gök Gürültüsü Asası, Volt Yüzüğü, Bakır Bobin (x10) ve Yıldırım Kristalleri!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_GIVE_STORM_SEAL':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('storm_seal', 3);
          this.inventorySystem.addItem('volt_essence', 10);
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⚡ Fırtına Mührü (x3) ve Volt Özü (x10) verildi! Fırtına Zirvelerinde, Gökyüzü katmanında veya Kadim Sunak üzerinde kullanabilirsin.',
            tone: 'success',
          });
        }
        break;
      case 'DEV_SET_WEATHER': {
        this.weatherSystem?.forceWeather(command.weather);
        this.markWorldDirty();
        const meta = WEATHER_METADATA[command.weather];
        this.emitSnapshot(this.time.now, true);
        eventBus.emit('hud:notice', {
          message: `${meta.icon} Hava durumu değiştirildi: ${meta.label}`,
          tone: 'info',
        });
        break;
      }
      case 'WIRE_VIEW_TOGGLE': {
        this.wireViewEnabled = command.enabled ?? !this.wireViewEnabled;
        soundEngine.playSfx('ui_click');
        this.emitSnapshot(this.time.now, true);
        eventBus.emit('hud:notice', {
          message: this.wireViewEnabled
            ? '⚡ Kablo Görünümü açıldı — tüm bakır devre hatları görünür.'
            : 'Kablo Görünümü kapatıldı (Anahtar veya Kesici eldeyken otomatik görünür).',
          tone: 'info',
        });
        break;
      }
      case 'SMART_CURSOR_TOGGLE': {
        this.smartCursorEnabled = command.enabled ?? !this.smartCursorEnabled;
        if (settingsManager.isSmartCursorEnabled() !== this.smartCursorEnabled) {
          settingsManager.setSmartCursorEnabled(this.smartCursorEnabled);
        }
        soundEngine.playSfx('ui_click');
        this.emitSnapshot(this.time.now, true);
        eventBus.emit('hud:notice', {
          message: this.smartCursorEnabled
            ? '🎯 Akıllı Kazma açıldı — yönüne göre 3 blok tünel veya ağaç gövdesi otomatik seçilir (Ctrl: Kapat).'
            : '🎯 Akıllı Kazma kapatıldı — hassas karo seçimine dönüldü.',
          tone: 'info',
        });
        break;
      }
      case 'DEV_GIVE_V190_MECH_KIT':
        if (this.inventorySystem) {
          this.inventorySystem.addItem('mechanical_workbench', 1);
          this.inventorySystem.addItem('copper_wrench', 1);
          this.inventorySystem.addItem('wire_cutter', 1);
          this.inventorySystem.addItem('copper_wire', 99);
          this.inventorySystem.addItem('wall_lever', 4);
          this.inventorySystem.addItem('pressure_plate', 4);
          this.inventorySystem.addItem('timer_switch', 2);
          this.inventorySystem.addItem('mechanical_lamp', 6);
          this.inventorySystem.addItem('mechanical_bridge', 10);
          this.inventorySystem.addItem('wooden_door', 2);
          this.inventorySystem.addItem('dart_trap', 2);
          this.inventorySystem.addItem('flame_trap', 2);
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '⚙️ v1.9.0 Mekanik Devre Kiti verildi: Mekanik Tezgâh, Bakır Anahtar, Kablo Kesici, 99 Kablo, Şalter, Plaka, Zamanlayıcı, Lamba, Köprü ve Tuzaklar!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_BUILD_SAMPLE_CIRCUIT':
        this.handleDevBuildSampleCircuit();
        break;
      case 'FORGE_CLOSE':
        this.setForgeModalOpen(false);
        break;
      case 'FORGE_OPEN_GEM_RECIPES':
        this.isForgeOpen = false;
        this.setCraftingModalOpen(true, 'jewelcrafting_table');
        break;
      case 'FORGE_SOCKET_GEM':
        this.handleForgeSocketGem(command.targetRef, command.gemId);
        break;
      case 'FORGE_UNSOCKET_GEM':
        this.handleForgeUnsocketGem(command.targetRef, command.gemIndex);
        break;
      case 'FORGE_UPGRADE_ITEM':
        this.handleForgeUpgradeItem(command.targetRef);
        break;
      case 'DEV_GIVE_V200_KIT':
        if (this.inventorySystem) {
          this.devToolsUsed = true;
          this.inventorySystem.addItem('jewelcrafting_table', 1);
          this.inventorySystem.addItem('ancient_forge', 1);
          this.inventorySystem.addItem('storm_greatsword', 1, 'epic');
          for (const gem of getAllGems()) {
            this.inventorySystem.addItem(gem.id, 2);
          }
          this.inventorySystem.addItem('obsidian', 12);
          this.inventorySystem.addItem('iron_ingot', 12);
          this.inventorySystem.addItem('fire_iron_ingot', 18);
          this.inventorySystem.addItem('ancient_stone', 20);
          this.inventorySystem.addItem('fire_crystal', 4);
          this.inventorySystem.addItem('lightning_crystal', 4);
          this.wallet = addWalletCopper(this.wallet, 2600);
          this.wallet = addAncientTokens(this.wallet, 3);
          this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
          this.emitInventoryChanged();
          this.emitCraftingChanged();
          this.emitCombatChanged();
          this.emitCollectionChanged();
          this.emitSnapshot(this.time.now, true);
          this.markWorldDirty();
          eventBus.emit('hud:notice', {
            message:
              '💎 v2.0.0 Kiti verildi: Mücevher Tezgâhı, Kadim Ocak, 6 Yontulmuş Mücevher ×2, Fırtına Büyük Kılıcı (Epik), yükseltme malzemeleri, +2600 Bakır & +3 Kadim Jeton!',
            tone: 'success',
          });
        }
        break;
      case 'DEV_CREATE_STEPPED_LIQUID_POOL':
        this.createSteppedLiquidTestPoolNearPlayer();
        break;
      case 'WORLD_REFRESH_LIST':
        void this.publishWorldList();
        break;
      case 'AUTO_SAVE_NOW':
        void this.performAutoSave('manual_autosave');
        break;
    }
  }

  private createSteppedLiquidTestPoolNearPlayer(): void {
    if (!this.activeWorld || !this.chunkPool || !this.player || !this.liquidSystem) {
      return;
    }
    this.devToolsUsed = true;
    const world = this.activeWorld;
    const body = this.player.getBody();
    const playerTileX = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const playerFeetY = Math.floor((body.y + body.height - 1) / TILE_SIZE);
    const baseX = Math.max(8, Math.min(world.width - 22, playerTileX + 3));
    const floorY = Math.max(12, Math.min(world.height - 12, playerFeetY + 2));

    const writeTile = (tx: number, ty: number, blockId: number, liquidLvl?: number) => {
      if (!world.inBounds(tx, ty)) {
        return;
      }
      world.setFg(tx, ty, blockId, liquidLvl);
      this.deltaTracker?.recordChange(tx, ty, 'fg', blockId, liquidLvl);
    };

    // Clear sky headroom above the stepped stone basin (width 15, height 8)
    for (let dy = -6; dy <= 1; dy += 1) {
      for (let dx = 0; dx < 15; dx += 1) {
        writeTile(baseX + dx, floorY + dy, BLOCK_ID.AIR);
      }
    }
    // Also clear any overhanging surface tree trunk/leaves directly above so no floating canopy remains
    for (let dy = -16; dy <= -7; dy += 1) {
      for (let dx = -2; dx < 17; dx += 1) {
        const existing = world.getFg(baseX + dx, floorY + dy);
        if (isTreeTrunkBlock(existing) || isTreeLeafBlock(existing)) {
          writeTile(baseX + dx, floorY + dy, BLOCK_ID.AIR);
        }
      }
    }

    // Solid bottom foundation & side walls so all water stays trapped and visibly levels out
    for (let dx = 0; dx < 15; dx += 1) {
      writeTile(baseX + dx, floorY + 1, BLOCK_ID.STONE);
      writeTile(baseX + dx, floorY + 2, BLOCK_ID.STONE);
    }
    for (let dy = -4; dy <= 1; dy += 1) {
      writeTile(baseX, floorY + dy, BLOCK_ID.STONE);
      writeTile(baseX + 14, floorY + dy, BLOCK_ID.STONE);
    }

    // 3-tier staircase inside the basin:
    // Left top shelf (dx = 1..4): floor at floorY - 1 (high terrace)
    for (let dx = 1; dx <= 4; dx += 1) {
      writeTile(baseX + dx, floorY, BLOCK_ID.STONE);
      writeTile(baseX + dx, floorY - 1, BLOCK_ID.STONE);
    }
    // Middle shelf (dx = 5..8): floor at floorY (mid terrace, 1 block lower)
    for (let dx = 5; dx <= 8; dx += 1) {
      writeTile(baseX + dx, floorY, BLOCK_ID.STONE);
    }
    // Right deep basin (dx = 9..13): floor at floorY + 1 (lowest tier, 1 block lower again)

    // Pour 4 full blocks of water (level = 8) onto the high terrace so it cascades down and levels!
    for (let dx = 1; dx <= 4; dx += 1) {
      writeTile(baseX + dx, floorY - 2, BLOCK_ID.WATER, MAX_LIQUID_LEVEL);
    }

    recomputeRegion(world, baseX - 2, floorY - 6, baseX + 16, floorY + 4);
    for (const coord of getAffectedChunkCoords(
      baseX + 7,
      floorY - 2,
      12 + LOCAL_LIGHTING_RADIUS,
      world.width,
      world.height
    )) {
      this.chunkPool.markChunkDirty(coord.cx, coord.cy);
    }

    for (let dx = 1; dx <= 13; dx += 1) {
      this.liquidSystem.notifyTileChanged(baseX + dx, floorY - 2);
      this.liquidSystem.notifyTileChanged(baseX + dx, floorY - 1);
      this.liquidSystem.notifyTileChanged(baseX + dx, floorY);
    }

    this.markWorldDirty();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: '💧 Örnek basamaklı taş havuz oluşturuldu — hacimli su akışı ve düzleşmesi başladı!',
      tone: 'success',
    });
  }

  private handleForgeSocketGem(targetRef: SlotRef, gemId: GemId): void {
    if (!this.inventorySystem || !this.characterStats) {
      return;
    }
    this.rescanNearbyStations(true);
    if (!this.nearbyStations.jewelcrafting_table) {
      eventBus.emit('hud:notice', {
        message: 'Mücevher soketlemek için Mücevher Tezgâhı yakınında (5 karo) olmalısın.',
        tone: 'warning',
      });
      return;
    }
    const res = applySocketGemToInventory(this.inventorySystem, targetRef, gemId);
    if (!res.ok || !res.nextSlot) {
      eventBus.emit('hud:notice', {
        message: res.reason ?? 'Mücevher soketlenemedi.',
        tone: 'warning',
      });
      return;
    }
    const gemDef = getGemById(gemId);
    const itemDef = getItemById(res.nextSlot.itemId);
    this.characterStats.recalculate(this.inventorySystem.getEquipment());
    soundEngine.playSfx('gem_socket');
    if (this.player) {
      const b = this.player.getBody();
      this.particlePool?.emitCelebration(
        b.x + b.width / 2,
        b.y + b.height / 2,
        gemDef?.colorNum ?? 0x38bdf8,
        14
      );
    }
    eventBus.emit('GEM_SOCKETED', {
      itemId: res.nextSlot.itemId,
      gemId,
      action: 'socket',
    });
    eventBus.emit('QUEST_MILESTONE', { milestoneId: 'reforge_or_socket', count: 1 });
    this.emitInventoryChanged();
    this.emitCombatChanged();
    this.emitCraftingChanged();
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `💎 ${gemDef?.name ?? gemId}, ${itemDef?.name ?? res.nextSlot.itemId} içine soketlendi!`,
      tone: 'success',
    });
  }

  private handleForgeUnsocketGem(targetRef: SlotRef, gemIndex: number): void {
    if (!this.inventorySystem || !this.characterStats) {
      return;
    }
    this.rescanNearbyStations(true);
    if (!this.nearbyStations.jewelcrafting_table) {
      eventBus.emit('hud:notice', {
        message: 'Mücevher çıkarmak için Mücevher Tezgâhı yakınında (5 karo) olmalısın.',
        tone: 'warning',
      });
      return;
    }
    const res = applyUnsocketGemFromInventory(this.inventorySystem, targetRef, gemIndex);
    if (!res.ok || !res.nextSlot || !res.gemId) {
      eventBus.emit('hud:notice', {
        message: res.reason ?? 'Mücevher çıkarılamadı.',
        tone: 'warning',
      });
      return;
    }
    const gemDef = getGemById(res.gemId);
    this.characterStats.recalculate(this.inventorySystem.getEquipment());
    soundEngine.playSfx('gem_socket');
    eventBus.emit('GEM_SOCKETED', {
      itemId: res.nextSlot.itemId,
      gemId: res.gemId,
      action: 'unsocket',
    });
    this.emitInventoryChanged();
    this.emitCombatChanged();
    this.emitCraftingChanged();
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `💎 ${gemDef?.name ?? res.gemId} çıkarıldı ve envanterine iade edildi.`,
      tone: 'info',
    });
  }

  private handleForgeUpgradeItem(targetRef: SlotRef): void {
    if (!this.inventorySystem || !this.characterStats) {
      return;
    }
    this.rescanNearbyStations(true);
    if (!this.nearbyStations.ancient_forge) {
      eventBus.emit('hud:notice', {
        message: 'Ekipman yükseltmek için Kadim Ocak yakınında (5 karo) olmalısın.',
        tone: 'warning',
      });
      return;
    }
    const currentSlot = this.inventorySystem.getSlotByRef(targetRef);
    if (!currentSlot) {
      return;
    }
    const prevLvl = clampUpgradeLevel(currentSlot.upgradeLevel);
    const res = applyUpgradeToInventory(this.inventorySystem, this.wallet, targetRef);
    if (!res.ok || !res.nextSlot || !res.nextWallet) {
      eventBus.emit('hud:notice', {
        message: res.reason ?? 'Yükseltme başarısız.',
        tone: 'warning',
      });
      return;
    }

    this.wallet = res.nextWallet;
    this.characterStats.recalculate(this.inventorySystem.getEquipment());
    soundEngine.playSfx('forge_upgrade');
    if (this.player) {
      const b = this.player.getBody();
      this.particlePool?.emitCelebration(b.x + b.width / 2, b.y + b.height / 2, 0xfbbf24, 18);
      this.combatVfxPool?.spawnShockwaveRing(
        b.x + b.width / 2,
        b.y + b.height / 2,
        24,
        0xfbbf24,
        0xffffff,
        false,
        220
      );
    }
    const itemDef = getItemById(res.nextSlot.itemId);
    eventBus.emit('ITEM_UPGRADED', {
      itemId: res.nextSlot.itemId,
      previousLevel: prevLvl,
      newLevel: res.nextSlot.upgradeLevel,
    });
    this.emitInventoryChanged();
    this.emitCombatChanged();
    this.emitCraftingChanged();
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `🔥 ${itemDef?.name ?? res.nextSlot.itemId} güvenle +${res.nextSlot.upgradeLevel} seviyesine yükseltildi!`,
      tone: 'success',
    });
  }

  private handleNpcReforgeItem(
    targetRef: SlotRef,
    catalystPurity: ReforgeCatalystOption
  ): void {
    if (!this.inventorySystem || !this.characterStats) {
      return;
    }
    const slot = this.inventorySystem.getSlotByRef(targetRef);
    if (!slot) {
      eventBus.emit('hud:notice', {
        message: 'Yeniden dövülecek ekipman bulunamadı.',
        tone: 'warning',
      });
      return;
    }
    const itemDef = getItemById(slot.itemId);
    if (!itemDef || !isEquipmentQualityEligible(itemDef)) {
      eventBus.emit('hud:notice', {
        message: 'Bu eşya Demirci tarafından yeniden dövülemez.',
        tone: 'warning',
      });
      return;
    }

    const blacksmithLevel = this.professionMastery?.getLevel('blacksmithing') ?? 1;
    const currentRarity = getEffectiveEquipmentRarity(slot, itemDef);
    const borinHappinessMultiplier =
      this.npcSystem?.getNpcHappiness('blacksmith')?.priceMultiplier ?? 1;
    const cost = getReforgeCost(
      itemDef,
      currentRarity,
      blacksmithLevel,
      catalystPurity,
      borinHappinessMultiplier
    );

    if (this.wallet.copper < cost.copperCost) {
      eventBus.emit('hud:notice', {
        message: `Yetersiz bakır! Gereken: ${formatCopperCoins(cost.copperCost)}.`,
        tone: 'warning',
      });
      return;
    }

    const ingotDef = getItemById(cost.ingotItemId);
    const ingotName = ingotDef?.name ?? cost.ingotItemId;
    const exactPurity =
      catalystPurity === 'pure' || catalystPurity === 'flawless' ? catalystPurity : undefined;
    const counts = this.inventorySystem.countItemByPurity(cost.ingotItemId);
    const availableIngots = exactPurity
      ? counts[exactPurity]
      : counts.standard + counts.pure + counts.flawless;
    if (availableIngots < cost.ingotCount) {
      const purityPrefix = exactPurity ? formatPurityDisplayPrefix(exactPurity) : '';
      eventBus.emit('hud:notice', {
        message: `Yetersiz malzeme! Gereken: ${cost.ingotCount}× ${purityPrefix}${ingotName}.`,
        tone: 'warning',
      });
      return;
    }

    const removed = this.inventorySystem.removeItemWithPurity(
      cost.ingotItemId,
      cost.ingotCount,
      exactPurity,
      'standard_first'
    );
    if (!removed) {
      return;
    }

    this.wallet = normalizeWallet({
      ...this.wallet,
      copper: Math.max(0, this.wallet.copper - cost.copperCost),
    });

    const outcome = calculateReforgeOutcome(
      Math.random,
      itemDef,
      slot,
      blacksmithLevel,
      catalystPurity
    );
    this.inventorySystem.setSlotByRef(targetRef, outcome.nextSlot);
    this.characterStats.recalculate(this.inventorySystem.getEquipment());

    let leveledUpNotice: string | null = null;
    if (this.professionMastery) {
      const xpRes = this.professionMastery.grantXp('blacksmithing', outcome.blacksmithXpAward);
      if (xpRes.levelsGained > 0) {
        leveledUpNotice = `⚒ Demircilik Seviye ${xpRes.state.level} oldu!`;
      }
    }

    soundEngine.playSfx('anvil_reforge', { bypassThrottle: true });
    if (this.player) {
      const b = this.player.getBody();
      const sparkColor =
        outcome.nextRarity === 'legendary'
          ? 0xf59e0b
          : outcome.nextRarity === 'epic'
            ? 0xa855f7
            : outcome.nextRarity === 'rare'
              ? 0x60a5fa
              : 0xfbbf24;
      this.particlePool?.emitCelebration(
        b.x + b.width / 2,
        b.y + b.height / 2,
        sparkColor,
        outcome.nextRarity === 'legendary' ? 24 : 16
      );
    }

    eventBus.emit('QUEST_MILESTONE', { milestoneId: 'reforge_or_socket', count: 1 });
    this.emitInventoryChanged();
    this.emitCombatChanged();
    this.emitCraftingChanged();
    this.emitNpcChanged();
    this.emitLifeSystemsChanged();
    this.markWorldDirty();

    const nextSpec = getQualitySpecForRarity(outcome.nextRarity);
    const statLabel = nextSpec.bonusPct > 0 ? `+%${nextSpec.bonusPct} Stat` : 'Temel Stat';
    const socketLabel =
      outcome.nextSockets > 0 ? ` · ${outcome.nextSockets} Soket` : ' · 0 Soket';
    eventBus.emit('hud:notice', {
      message: `🔨 Yeniden Dövüldü: ${nextSpec.label} ${itemDef.name} (${statLabel}${socketLabel})${leveledUpNotice ? ` · ${leveledUpNotice}` : ''}`,
      tone: outcome.upgraded || nextSpec.order >= 2 ? 'success' : 'info',
    });
  }

  private handleElementReaction(ev: ElementReactionTriggerEvent): void {
    this.totalElementReactions += 1;
    const isOverload = ev.result.reactionId === 'overload_blast';
    const isElectroChain = ev.result.reactionId === 'electro_chain';
    this.triggerHitstop(isOverload ? 50 : 40, isOverload ? 0.0048 : 0.0038);
    this.particlePool?.emitCombatSparks(ev.x, ev.y, ev.result.element, 12);
    if (ev.result.reactionId === 'thermal_melt') {
      this.particlePool?.emitCombatSparks(ev.x, ev.y, 'frost', 10);
    } else if (isOverload) {
      this.particlePool?.emitCombatSparks(ev.x, ev.y, 'fire', 10);
      this.particlePool?.emitCombatSparks(ev.x, ev.y, 'lightning', 10);
    }
    this.particlePool?.emitCelebration(ev.x, ev.y, ev.result.accentColorNum, 10);
    if (isOverload) {
      soundEngine.playSfx('thunder_crack', { bypassThrottle: true });
      this.combatVfxPool?.spawnShockwaveRing(
        ev.x,
        ev.y,
        (ev.result.aoeRadiusTiles || 4) * TILE_SIZE,
        0xfacc15,
        0xf97316,
        true,
        320
      );
    } else if (isElectroChain) {
      soundEngine.playSfx('electric_zap', { bypassThrottle: true });
      this.combatVfxPool?.spawnShockwaveRing(
        ev.x,
        ev.y,
        3.2 * TILE_SIZE,
        0x38bdf8,
        0xfde047,
        true,
        240
      );
    } else {
      soundEngine.playSfx('parry', { bypassThrottle: true });
      if (ev.result.aoeRadiusTiles > 0) {
        this.combatVfxPool?.spawnShockwaveRing(
          ev.x,
          ev.y,
          ev.result.aoeRadiusTiles * TILE_SIZE,
          ev.result.accentColorNum,
          0xffffff,
          false,
          240
        );
      }
    }

    const onEnemyKilled = (killed: EnemyKilledEvent) => this.handleEnemyKilled(killed);
    const chainRadiusTiles = ev.result.chainLightningRadiusTiles ?? 0;
    const chainMaxTargets = ev.result.chainLightningMaxTargets ?? 0;

    if (isElectroChain && chainRadiusTiles > 0 && chainMaxTargets > 0) {
      const chainPx = chainRadiusTiles * TILE_SIZE;
      const chainDamage = Math.max(1, Math.round(ev.result.bonusDamage * 0.75));
      const jumps =
        this.enemyPool?.applyChainLightningJumps(
          ev.x,
          ev.y,
          chainPx,
          chainMaxTargets,
          ev.targetId,
          {
            rawDamage: chainDamage,
            damageType: 'lightning',
            isCrit: false,
            label: 'Zincir Şimşek',
            statuses: [{ id: 'shocked', durationMs: 3500, power: 20 }],
          },
          onEnemyKilled
        ) ?? [];
      for (const jump of jumps) {
        this.combatVfxPool?.spawnLightningBolt(jump.fromX, jump.fromY, jump.toX, jump.toY, {
          color: 0x38bdf8,
          accentColor: 0xfde047,
          durationMs: 260,
        });
        this.particlePool?.emitCombatSparks(jump.toX, jump.toY, 'lightning', 6);
      }
      if (jumps.length === 0) {
        // Decorative electric discharge arcs around the reacted target when fighting solo/dummy
        const arcDist = 2.4 * TILE_SIZE;
        this.combatVfxPool?.spawnLightningBolt(ev.x, ev.y, ev.x + arcDist, ev.y - 10, {
          color: 0x38bdf8,
          accentColor: 0xfef9c3,
          durationMs: 220,
        });
        this.combatVfxPool?.spawnLightningBolt(ev.x, ev.y, ev.x - arcDist, ev.y - 8, {
          color: 0xfde047,
          accentColor: 0x67e8f9,
          durationMs: 220,
        });
      }
    }

    if (ev.result.aoeRadiusTiles > 0 && ev.result.bonusDamage > 0) {
      const radiusPx = ev.result.aoeRadiusTiles * TILE_SIZE;
      this.enemyPool?.applyReactionAoeDamage(
        ev.x,
        ev.y,
        radiusPx,
        ev.targetId,
        ev.result.bonusDamage,
        ev.result.element,
        ev.result.shortTitle,
        onEnemyKilled
      );
      this.bossEntity?.applyReactionAoeDamage(
        ev.x,
        ev.y,
        radiusPx,
        ev.targetId,
        ev.result.bonusDamage,
        ev.result.element
      );
      if (ev.targetType !== 'dummy' && this.trainingDummy?.isActive()) {
        const dt = this.trainingDummy.getHitTarget();
        if (dt && Math.hypot(dt.x - ev.x, dt.y - ev.y) <= radiusPx + 18) {
          this.trainingDummy.receiveAttack({
            rawDamage: ev.result.bonusDamage,
            damageType: ev.result.element,
            isCrit: false,
            knockbackDirX: ev.knockbackDirX,
            label: ev.result.shortTitle,
            isReactionSecondary: true,
          });
        }
      }
    }

    if (ev.result.spreadBurningRadiusTiles > 0 && ev.result.spreadBurningDurationMs > 0) {
      const spreadPx = ev.result.spreadBurningRadiusTiles * TILE_SIZE;
      this.enemyPool?.spreadStatusInRadius(
        ev.x,
        ev.y,
        spreadPx,
        ev.targetId,
        'burning',
        ev.result.spreadBurningDurationMs,
        5
      );
      this.bossEntity?.applyStatusIfInRadius(
        ev.x,
        ev.y,
        spreadPx,
        ev.targetId,
        'burning',
        ev.result.spreadBurningDurationMs,
        5
      );
    }

    eventBus.emit('ELEMENT_REACTION_TRIGGERED', {
      reactionId: ev.result.reactionId,
      label: ev.result.label,
      bonusDamage: ev.result.bonusDamage,
      targetType: ev.targetType,
      targetId: ev.targetId,
      x: ev.x,
      y: ev.y,
    });
    this.emitSnapshot(this.time.now, true);
  }

  private syncSpellUnlocks(silent = false): void {
    if (!this.spellSystem) {
      return;
    }
    const ownedItemIds: string[] = [];
    if (this.inventorySystem) {
      const inv = this.inventorySystem.serializeState();
      for (const s of inv.hotbar) {
        if (s) {
          ownedItemIds.push(s.itemId);
        }
      }
      for (const s of inv.main) {
        if (s) {
          ownedItemIds.push(s.itemId);
        }
      }
      const eq = inv.equipment;
      const eqSlots = [
        eq.helmet,
        eq.chest,
        eq.legs,
        eq.ring1,
        eq.ring2,
        eq.necklace,
        eq.trinket,
      ];
      for (const s of eqSlots) {
        if (s) {
          ownedItemIds.push(s.itemId);
        }
      }
    }
    const worldFlagRecord: Record<string, boolean> = {};
    for (const flag of this.bossSystem?.getWorldFlags() ?? []) {
      worldFlagRecord[flag] = true;
    }
    const newlyUnlocked = this.spellSystem.syncUnlocksFromContext({
      level: this.characterStats?.getLevel() ?? 1,
      ownedItemIds,
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      worldFlags: worldFlagRecord,
      discoveredBiomes: Array.from(this.discoveredBiomes),
    });
    if (newlyUnlocked.length === 0) {
      return;
    }
    this.emitCombatChanged();
    if (!silent) {
      for (const spell of newlyUnlocked) {
        let element: PlayableElementId = 'fire';
        if (spell.element === 'water') {
          element = 'water';
        } else if (spell.element === 'earth') {
          element = 'earth';
        } else if (spell.element === 'air') {
          element = 'air';
        } else if (spell.element === 'frost') {
          element = 'frost';
        } else if (spell.element === 'lightning') {
          element = 'lightning';
        }
        eventBus.emit('SPELL_UNLOCKED', {
          spellId: spell.id,
          spellName: spell.name,
          element,
        });
      }
      const first = newlyUnlocked[0];
      eventBus.emit('hud:notice', {
        message:
          newlyUnlocked.length === 1
            ? `✦ Yeni Büyü Açıldı: ${first.name}! (Büyü Kitabı: B)`
            : `✦ ${newlyUnlocked.length} Yeni Büyü Açıldı! (Büyü Kitabı: B)`,
        tone: 'success',
      });
      this.emitSnapshot(this.time.now, true);
    }
  }

  private triggerHitstop(durationMs = 40, shakeIntensity = 0.0026): void {
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, Math.min(60, durationMs));
    if (shakeIntensity > 0 && settingsManager.isScreenShakeEnabled()) {
      this.cameras.main.shake(90, shakeIntensity);
    }
  }

  private hasGrapplingHookInInventory(): boolean {
    if (!this.inventorySystem) {
      return false;
    }
    const snap = this.inventorySystem.getFullSnapshot(null);
    return (
      snap.hotbar.some((s) => s?.itemId === 'grappling_hook') ||
      snap.main.some((s) => s?.itemId === 'grappling_hook')
    );
  }

  private resolvePlayerArmorVisuals(): {
    readonly helmetItemId: string | null;
    readonly chestItemId: string | null;
    readonly legsItemId: string | null;
    readonly hideHelmet: boolean;
    readonly armorAuraColor: number | null;
  } {
    if (!this.inventorySystem) {
      return {
        helmetItemId: null,
        chestItemId: null,
        legsItemId: null,
        hideHelmet: this.hideHelmet,
        armorAuraColor: null,
      };
    }
    const eq = this.inventorySystem.getFullSnapshot(null).equipment;

    // Resolve subtle pixel aura from highest upgraded armor (+3+) or socketed gem
    let armorAuraColor: number | null = null;
    const pieces = [eq.helmet, eq.chest, eq.legs, eq.ring1, eq.ring2, eq.necklace, eq.trinket];
    for (const piece of pieces) {
      if (!piece) continue;
      const gems = normalizeSocketedGems(piece.socketedGems) ?? [];
      if (gems.length > 0) {
        const gDef = getGemById(gems[0]);
        if (gDef) {
          armorAuraColor = gDef.colorNum;
          break;
        }
      }
      if (clampUpgradeLevel(piece.upgradeLevel) >= 3) {
        armorAuraColor = 0xfacc15;
      }
    }

    if (armorAuraColor === null && this.activeAccessoryAbilities.crimsonAura) {
      armorAuraColor = 0xdc2626;
    }

    return {
      helmetItemId: eq.helmet?.itemId ?? null,
      chestItemId: eq.chest?.itemId ?? null,
      legsItemId: eq.legs?.itemId ?? null,
      hideHelmet: this.hideHelmet,
      armorAuraColor,
    };
  }

  private resolvePlayerHeldItemVisual(): {
    readonly iconKey: string;
    readonly kind: 'weapon' | 'tool' | 'shield' | 'block' | 'other';
    readonly weaponType?: WeaponType;
    readonly isMining?: boolean;
    readonly upgradeLevel?: number;
    readonly gemColors?: readonly number[];
    readonly bowChargeRatio?: number;
    readonly isSelfLuminous?: boolean;
  } | null {
    const selected = this.inventorySystem?.getSelectedSlot();
    if (!selected) {
      return null;
    }
    const item = getItemById(selected.itemId);
    if (!item) {
      return null;
    }
    const isMining = this.worldInteraction?.isActivelyMining() ?? false;
    const upgradeLevel = clampUpgradeLevel(selected.upgradeLevel);
    const gemColors = (normalizeSocketedGems(selected.socketedGems) ?? [])
      .map((gId) => getGemById(gId)?.colorNum)
      .filter((c): c is number => typeof c === 'number');
    const bowChargeRatio =
      item.weaponType === 'bow' ? (this.playerCombat?.getStatus().bowChargeRatio ?? 0) : 0;
    const isSelfLuminous =
      (item.placeableBlockId !== undefined && getBlockLightEmission(item.placeableBlockId) > 0) ||
      item.subCategory === 'light';

    if (item.weaponType === 'shield') {
      return {
        iconKey: item.iconKey,
        kind: 'shield',
        weaponType: 'shield',
        isMining: false,
        upgradeLevel,
        gemColors,
      };
    }
    if (item.weaponType !== undefined) {
      return {
        iconKey: item.iconKey,
        kind: 'weapon',
        weaponType: item.weaponType,
        isMining: false,
        upgradeLevel,
        gemColors,
        ...(item.weaponType === 'bow' ? { bowChargeRatio } : {}),
      };
    }
    if (item.toolRole !== undefined) {
      return { iconKey: item.iconKey, kind: 'tool', isMining };
    }
    if (item.placeableBlockId !== undefined || item.category === 'block') {
      return { iconKey: item.iconKey, kind: 'block', isMining: false, isSelfLuminous };
    }
    return { iconKey: item.iconKey, kind: 'other', isMining: false, isSelfLuminous };
  }

  private resolvePlayerOffhandLightVisual(): {
    readonly iconKey: string;
    readonly flameColor: number;
  } | null {
    const slot = this.inventorySystem?.getEquipmentSlot('offhand') ?? null;
    if (!slot || !isOffhandLightItem(slot.itemId)) {
      return null;
    }
    const item = getItemById(slot.itemId);
    if (!item) {
      return null;
    }
    const flameColor =
      item.id === 'glowing_mushroom' || item.id === 'copper_coil'
        ? 0x67e8f9
        : item.placeableBlockId === BLOCK_ID.CORAL_CRYSTAL ||
            item.placeableBlockId === BLOCK_ID.SKY_CRYSTAL ||
            item.placeableBlockId === BLOCK_ID.FROST_CRYSTAL
          ? 0x7dd3fc
          : 0xffc052;
    return {
      iconKey: item.iconKey,
      flameColor,
    };
  }

  private computePlayerAmbientLightRatio(): number {
    if (!this.activeWorld || !this.player) {
      return 1;
    }
    const pTile = this.getPlayerCenterTile();
    const skyLight = this.activeWorld.getSkyLight(pTile.x, pTile.y);
    const blockLight = this.activeWorld.getBlockLight(pTile.x, pTile.y);
    const skyFactor = gameManager.getGameTime().ambientSkyFactor;
    const spec = this.getPlayerDynamicLightSpec();
    // v5.1.0: Player's warm cave lantern light keeps the hero crisply readable underground
    const eff = computeEffectiveTileLight(skyLight, blockLight, skyFactor, spec.intensity);
    return Math.max(0.52, Math.min(1, eff / MAX_LIGHT_LEVEL));
  }

  private updateBreathingLightGlow(dtSec: number, dtMs: number): void {
    const gfx = this.lightGlowGfx;
    const world = this.activeWorld;
    if (!gfx || !world) {
      return;
    }

    const maxHalos = getGraphicsQualityProfile(this.currentGraphicsQuality).maxLightHalos;
    if (maxHalos <= 0) {
      if (this.cachedLightSources.length > 0) {
        this.cachedLightSources = [];
      }
      gfx.clear();
      return;
    }

    this.lightGlowAnimSec += dtSec;
    this.lightGlowScanAccumMs += dtMs;

    const cam = this.cameras.main;
    if (this.lightGlowScanAccumMs >= 240) {
      this.lightGlowScanAccumMs = 0;
      const view = cam.worldView;
      const minTx = Math.max(0, Math.floor(view.x / TILE_SIZE) - 2);
      const maxTx = Math.min(world.width - 1, Math.ceil((view.x + view.width) / TILE_SIZE) + 2);
      const minTy = Math.max(0, Math.floor(view.y / TILE_SIZE) - 2);
      const maxTy = Math.min(world.height - 1, Math.ceil((view.y + view.height) / TILE_SIZE) + 2);

      const sources: Array<{
        readonly x: number;
        readonly y: number;
        readonly color: number;
        readonly radius: number;
        readonly phase: number;
      }> = [];

      const fgBlocks = world.fgBlocks;
      const w = world.width;
      for (let ty = minTy; ty <= maxTy && sources.length < maxHalos; ty += 1) {
        const row = ty * w;
        for (let tx = minTx; tx <= maxTx && sources.length < maxHalos; tx += 1) {
          const id = fgBlocks[row + tx];
          if (id === 0) {
            continue;
          }
          if (id === BLOCK_ID.TORCH || id === BLOCK_ID.CAMPFIRE || id === BLOCK_ID.SHOP_STALL) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.4) * TILE_SIZE,
              color: 0xffb347,
              radius: id === BLOCK_ID.CAMPFIRE ? 38 : id === BLOCK_ID.SHOP_STALL ? 30 : 28,
              phase: (tx * 0.73 + ty * 1.19) % 6.28,
            });
          } else if (id === BLOCK_ID.FIRE_CRYSTAL || id === BLOCK_ID.LAVA) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.5) * TILE_SIZE,
              color: 0xf97316,
              radius: 26,
              phase: (tx * 0.51 + ty * 0.93) % 6.28,
            });
          } else if (id === BLOCK_ID.CORAL_CRYSTAL || id === BLOCK_ID.SKY_CRYSTAL) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.5) * TILE_SIZE,
              color: 0x38bdf8,
              radius: 24,
              phase: (tx * 0.67 + ty * 0.89) % 6.28,
            });
          } else if (id === BLOCK_ID.ANCIENT_WAYSTONE || id === BLOCK_ID.ANCIENT_ALTAR) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.5) * TILE_SIZE,
              color: 0xc084fc,
              radius: 32,
              phase: (tx * 0.41 + ty * 0.61) % 6.28,
            });
          } else if (id === BLOCK_ID.LIGHTNING_CRYSTAL) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.5) * TILE_SIZE,
              color: 0xfacc15,
              radius: 28,
              phase: (tx * 0.77 + ty * 0.53) % 6.28,
            });
          } else if (id === BLOCK_ID.COPPER_COIL) {
            sources.push({
              x: (tx + 0.5) * TILE_SIZE,
              y: (ty + 0.4) * TILE_SIZE,
              color: 0x38bdf8,
              radius: 22,
              phase: (tx * 0.63 + ty * 0.97) % 6.28,
            });
          }
        }
      }
      this.cachedLightSources = sources;
    }

    gfx.clear();

    const skyFactor = gameManager.getGameTime().ambientSkyFactor;
    const nightBoost = 0.55 + (1 - skyFactor) * 0.45;
    for (let i = 0; i < this.cachedLightSources.length; i += 1) {
      const s = this.cachedLightSources[i];
      const pulse = 0.9 + Math.sin(this.lightGlowAnimSec * 3.4 + s.phase) * 0.1;
      const rOuter = s.radius * pulse;
      gfx.fillStyle(s.color, 0.09 * nightBoost);
      gfx.fillCircle(s.x, s.y, rOuter);
      gfx.fillStyle(s.color, 0.16 * nightBoost);
      gfx.fillCircle(s.x, s.y, rOuter * 0.52);
    }

    // v5.1.0: Smooth 60 FPS warm additive halo around player when holding a Torch OR exploring caves
    if (this.player) {
      const spec = this.getPlayerDynamicLightSpec();
      const underground = this.isPlayerUndergroundOrSheltered();
      if (spec.isTorchLike || underground) {
        const body = this.player.getBody();
        const px = body.x + body.width * 0.5;
        const py = body.y + body.height * 0.42;
        const pulse = 0.93 + Math.sin(this.lightGlowAnimSec * 5.2) * 0.07;
        const outerR = Math.min(78, spec.radius * TILE_SIZE * (spec.isTorchLike ? 0.56 : 0.48)) * pulse;
        const caveBoost = underground ? (spec.isTorchLike ? 1.18 : 0.85) : nightBoost;
        gfx.fillStyle(spec.color, 0.036 * caveBoost);
        gfx.fillCircle(px, py, outerR);
        gfx.fillStyle(spec.color, 0.044 * caveBoost);
        gfx.fillCircle(px, py, outerR * 0.72);
        gfx.fillStyle(spec.color, 0.052 * caveBoost);
        gfx.fillCircle(px, py, outerR * 0.48);
        gfx.fillStyle(spec.color, 0.058 * caveBoost);
        gfx.fillCircle(px, py, outerR * 0.26);
      }

      // v3.3.0: Smooth 60 FPS colored additive halo centered on the active Companion Pet sprite
      const activePet = this.activeCompanionBonuses.activePet;
      if (activePet && this.petSprite?.visible) {
        const petPulse = 0.9 + Math.sin(this.lightGlowAnimSec * 4.6) * 0.1;
        const petOuterR = Math.min(76, activePet.lightRadiusTiles * TILE_SIZE * 0.56) * petPulse;
        const petCaveBoost = this.isPlayerUndergroundOrSheltered() ? 1.2 : nightBoost;
        const petX = this.petSprite.x;
        const petY = this.petSprite.y;
        gfx.fillStyle(activePet.lightColorNumber, 0.04 * petCaveBoost);
        gfx.fillCircle(petX, petY, petOuterR);
        gfx.fillStyle(activePet.lightColorNumber, 0.06 * petCaveBoost);
        gfx.fillCircle(petX, petY, petOuterR * 0.68);
        gfx.fillStyle(activePet.lightColorNumber, 0.085 * petCaveBoost);
        gfx.fillCircle(petX, petY, petOuterR * 0.36);
      }
    }
  }

  private isPlayerUndergroundOrSheltered(): boolean {
    const layer = this.getCurrentPlayerLayer();
    if (layer !== 'surface' && layer !== 'sky') {
      return true;
    }
    if (!this.activeWorld || !this.player) {
      return false;
    }
    const pTile = this.getPlayerCenterTile();
    return !isTileSkyExposed(this.activeWorld, pTile.x, pTile.y);
  }

  private resolveActiveBiomeEnvironment(): {
    readonly biomeEnv: BiomeEnvironmentModifiers;
    readonly biomePotions: AggregatedBiomePotionEffects;
  } {
    const biomePotions = aggregateBiomePotionBuffs(this.activeFoodBuffs);
    let biomeId: BiomeId = 'starter_forest';
    let layer: WorldLayer = 'surface';
    if (this.activeWorld && this.player) {
      const pTile = this.getPlayerCenterTile();
      const cx = Math.max(0, Math.min(this.activeWorld.width - 1, pTile.x));
      const cy = Math.max(0, Math.min(this.activeWorld.height - 1, pTile.y));
      biomeId = getBiomeByNumericId(this.activeWorld.getBiomeId(cx, cy)).id;
      layer = this.activeWorld.getLayerAtY(cy);
    }
    const activeMajorEv = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeWeatherEvId =
      activeMajorEv && (activeMajorEv.phase === 'warning' || activeMajorEv.phase === 'active')
        ? activeMajorEv.eventId
        : null;
    const effectiveWeather: WeatherType =
      this.weatherSystem?.getEffectiveWeather(activeWeatherEvId, layer, biomeId) ?? 'clear';
    const derived = this.characterStats?.getDerivedStats();
    const equipment = this.inventorySystem?.getFullSnapshot(null).equipment ?? null;
    const offhandSlot = this.inventorySystem?.getEquipmentSlot('offhand') ?? null;
    const selectedSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    const selectedDef = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const holdingLight =
      selectedDef?.placeableBlockId !== undefined &&
      getBlockLightEmission(selectedDef.placeableBlockId) > 0;

    const hasFrostProtection =
      biomePotions.frostImmune || (derived?.equipmentResistances.frost ?? 0) >= 0.25;
    const hasFireProtection =
      biomePotions.fireLavaResistRatio > 0 ||
      (derived?.equipmentResistances.fire ?? 0) >= 0.25 ||
      this.activeAccessoryAbilities.lavaDamageMultiplier < 0.7;
    const hasAbyssProtection = hasAbyssLightOrRelicProtection({
      equipment,
      hasOffhandLight: Boolean(offhandSlot && isOffhandLightItem(offhandSlot.itemId)) || holdingLight,
      hasAbyssSightPotion: biomePotions.abyssSight,
      hasHelmetMinerLamp: this.activeAccessoryAbilities.helmetLightRadiusTiles > 0,
    });

    const biomeEnv = getBiomeEnvironmentModifiers(biomeId, {
      layer,
      weather: effectiveWeather,
      hasFrostProtection,
      hasFireProtection,
      hasAbyssProtection,
      hasLowGravityPotion: biomePotions.lowGravity,
      hasWaterFluidityPotion: biomePotions.waterFluidity,
    });

    return { biomeEnv, biomePotions };
  }

  private getPlayerDynamicLightSpec(): {
    readonly radius: number;
    readonly intensity: number;
    readonly color: number;
    readonly isTorchLike: boolean;
  } {
    // v5.1.0: Warm baseline underground lantern so caves are atmospheric & readable even without a torch
    const isUnderground = this.isPlayerUndergroundOrSheltered();
    let radius = isUnderground ? 6.8 : 3.4;
    let intensity = isUnderground ? 10.5 : 5.5;
    let color = 0xffcf7a;
    let isTorchLike = false;

    const selected = this.inventorySystem?.getSelectedSlot() ?? null;
    const item = selected ? getItemById(selected.itemId) : undefined;
    if (item) {
      if (item.placeableBlockId !== undefined) {
        const emit = getBlockLightEmission(item.placeableBlockId);
        if (emit > 0) {
          color =
            item.placeableBlockId === BLOCK_ID.CORAL_CRYSTAL ||
            item.placeableBlockId === BLOCK_ID.SKY_CRYSTAL ||
            item.placeableBlockId === BLOCK_ID.FROST_CRYSTAL
              ? 0x7dd3fc
              : item.placeableBlockId === BLOCK_ID.LIGHTNING_CRYSTAL
                ? 0xfef08a
                : 0xffb347;
          radius = 9.0;
          intensity = Math.max(13, emit);
          isTorchLike = true;
        }
      } else if (
        item.category === 'weapon' &&
        (item.weaponType === 'spellbook' ||
          item.element === 'fire' ||
          item.element === 'lightning' ||
          item.element === 'frost')
      ) {
        color =
          item.element === 'frost'
            ? 0x7dd3fc
            : item.element === 'lightning'
              ? 0xfef08a
              : 0xfb923c;
        radius = 7.0;
        intensity = 10.5;
        isTorchLike = true;
      }
    }

    // v3.6.2: Offhand Light Slot (torch / portable light illuminates caves even while holding pickaxe/weapon)
    const offhandSlot = this.inventorySystem?.getEquipmentSlot('offhand') ?? null;
    if (offhandSlot && isOffhandLightItem(offhandSlot.itemId)) {
      const offhandItem = getItemById(offhandSlot.itemId);
      const offhandEmit =
        offhandItem?.placeableBlockId !== undefined
          ? getBlockLightEmission(offhandItem.placeableBlockId)
          : 0;
      const offhandRadius = offhandItem?.id === 'glowing_mushroom' ? 7.8 : 9.0;
      const offhandIntensity = Math.max(13, offhandEmit || 13);
      if (offhandRadius >= radius) {
        radius = offhandRadius;
      }
      intensity = Math.max(intensity, offhandIntensity);
      if (!isTorchLike) {
        color =
          offhandItem?.id === 'glowing_mushroom' || offhandItem?.id === 'copper_coil'
            ? 0x67e8f9
            : 0xffc052;
      }
      isTorchLike = true;
    }

    // v4.1.0: Madenci Kaskı (helmet_miner_lamp) — yan elde meşale olmadan 9 blok dinamik mağara ışığı
    if (this.activeAccessoryAbilities.helmetLightRadiusTiles > 0) {
      radius = Math.max(radius, this.activeAccessoryAbilities.helmetLightRadiusTiles);
      intensity = Math.max(intensity, 13.5);
      if (!isTorchLike) {
        color = 0xfef08a;
      }
      isTorchLike = true;
    }

    // v4.1.0: Yankı Çanı Tılsımı (acc_echo_bell) — karanlık mağara ışık halkasına +3 blok
    if (this.activeAccessoryAbilities.caveLightBonusTiles > 0) {
      radius = Math.max(radius, 4) + this.activeAccessoryAbilities.caveLightBonusTiles;
      intensity = Math.max(intensity, 11);
      if (!isTorchLike) {
        color = 0xa78bfa;
      }
    }

    // v4.1.0: Göktaşı Çekirdeği (acc_meteor_heart) — hafif kızıl aura ışığı
    if (this.activeAccessoryAbilities.crimsonAura && !isTorchLike) {
      radius = Math.max(radius, 4.5);
      intensity = Math.max(intensity, 8.5);
      color = 0xf87171;
    }

    // v3.3.0: Equipped Companion Pet dynamically lights dark caves via existing quantized tile-light pipeline (0 extra redraws)
    const pet = this.activeCompanionBonuses.activePet;
    if (pet && pet.lightRadiusTiles > radius) {
      radius = pet.lightRadiusTiles;
      intensity = Math.max(intensity, pet.lightIntensity);
      if (!isTorchLike) {
        color = pet.lightColorNumber;
      }
    } else if (pet) {
      intensity = Math.max(intensity, pet.lightIntensity);
    }

    // v4.5.0: Uçurum Görüşü İksiri (+6 blok mağara ışığı) & Kara Uçurum Derinlik Baskısı (-4 blok)
    const { biomeEnv: lightBiomeEnv, biomePotions: lightBiomePotions } =
      this.resolveActiveBiomeEnvironment();
    if (lightBiomePotions.caveLightBonusTiles > 0) {
      radius = Math.max(radius, 4) + lightBiomePotions.caveLightBonusTiles;
      intensity = Math.max(intensity, 13.5);
      if (!isTorchLike) {
        color = 0x2dd4bf;
      }
      isTorchLike = true;
    }
    if (lightBiomeEnv.lightRadiusDeltaTiles !== 0) {
      radius = Math.max(1.8, radius + lightBiomeEnv.lightRadiusDeltaTiles);
    }

    return {
      radius,
      intensity,
      color,
      isTorchLike,
    };
  }

  private updatePlayerDynamicLight(): void {
    if (!this.chunkPool || !this.player || !this.activeWorld) {
      return;
    }
    const pTile = this.getPlayerCenterTile();
    const spec = this.getPlayerDynamicLightSpec();
    this.chunkPool.setDynamicPlayerLight(
      pTile.x,
      pTile.y,
      spec.radius,
      spec.intensity,
      this.cameras.main
    );
  }

  /**
   * v1.8.0: Live World Prop Animation Overlay (zero chunk redraws).
   * Animates campfires (dancing flame + ember), copper coils (periodic electric arcs),
   * wild bushes (subtle wind sway accent), and rare crystals/ores (periodic 4-point star glint).
   * Strictly bounded to <= 24 tiles on High, <= 12 on Balanced, 0 on Performance.
   */
  private updateLiveWorldPropsOverlay(dtSec: number, dtMs: number): void {
    const gfx = this.worldPropOverlayGfx;
    const world = this.activeWorld;
    if (!gfx || !world) {
      return;
    }

    const maxProps =
      this.currentGraphicsQuality === 'performance'
        ? 0
        : this.currentGraphicsQuality === 'balanced'
          ? 12
          : 24;

    if (maxProps <= 0) {
      if (this.cachedLiveWorldProps.length > 0) {
        this.cachedLiveWorldProps = [];
      }
      gfx.clear();
      return;
    }

    this.worldPropAnimSec += dtSec;
    this.worldPropScanAccumMs += dtMs;

    if (this.worldPropScanAccumMs >= 260) {
      this.worldPropScanAccumMs = 0;
      const view = this.cameras.main.worldView;
      const minTx = Math.max(0, Math.floor(view.x / TILE_SIZE) - 1);
      const maxTx = Math.min(world.width - 1, Math.ceil((view.x + view.width) / TILE_SIZE) + 1);
      const minTy = Math.max(0, Math.floor(view.y / TILE_SIZE) - 1);
      const maxTy = Math.min(world.height - 1, Math.ceil((view.y + view.height) / TILE_SIZE) + 1);

      const props: Array<{
        readonly kind: 'campfire' | 'copper_coil' | 'bush' | 'glint';
        readonly tx: number;
        readonly ty: number;
        readonly color: number;
        readonly phase: number;
      }> = [];

      const fgBlocks = world.fgBlocks;
      const w = world.width;
      for (let ty = minTy; ty <= maxTy && props.length < maxProps; ty += 1) {
        const row = ty * w;
        for (let tx = minTx; tx <= maxTx && props.length < maxProps; tx += 1) {
          const id = fgBlocks[row + tx];
          if (id === 0) {
            continue;
          }
          const phase = ((tx * 1.13 + ty * 2.07) % 6.28318);
          if (id === BLOCK_ID.CAMPFIRE) {
            props.push({ kind: 'campfire', tx, ty, color: 0xfb923c, phase });
          } else if (id === BLOCK_ID.COPPER_COIL) {
            props.push({ kind: 'copper_coil', tx, ty, color: 0x38bdf8, phase });
          } else if (id === BLOCK_ID.WILD_BUSH) {
            props.push({ kind: 'bush', tx, ty, color: 0x86efac, phase });
          } else if (
            id === BLOCK_ID.LIGHTNING_CRYSTAL ||
            id === BLOCK_ID.THUNDER_ORE
          ) {
            props.push({ kind: 'glint', tx, ty, color: 0xfef08a, phase });
          } else if (
            id === BLOCK_ID.FROST_CRYSTAL ||
            id === BLOCK_ID.SKY_CRYSTAL ||
            id === BLOCK_ID.CORAL_CRYSTAL ||
            id === BLOCK_ID.WATER_SILVER_ORE ||
            id === BLOCK_ID.FROST_IRON_ORE
          ) {
            props.push({ kind: 'glint', tx, ty, color: 0xbae6fd, phase });
          } else if (
            id === BLOCK_ID.FIRE_CRYSTAL ||
            id === BLOCK_ID.METEOR_ORE ||
            id === BLOCK_ID.FIRE_IRON_ORE ||
            id === BLOCK_ID.COPPER_ORE
          ) {
            props.push({ kind: 'glint', tx, ty, color: 0xfdba74, phase });
          } else if (id === BLOCK_ID.IRON_ORE) {
            props.push({ kind: 'glint', tx, ty, color: 0xf8fafc, phase });
          } else if (id === BLOCK_ID.GOLD_ORE) {
            props.push({ kind: 'glint', tx, ty, color: 0xfde047, phase });
          } else if (id === BLOCK_ID.EARTH_ORE) {
            props.push({ kind: 'glint', tx, ty, color: 0x86efac, phase });
          }
        }
      }
      this.cachedLiveWorldProps = props;
    }

    gfx.clear();
    if (this.cachedLiveWorldProps.length === 0) {
      return;
    }

    const t = this.worldPropAnimSec;
    const skyFactor = gameManager.getGameTime().ambientSkyFactor;
    for (let i = 0; i < this.cachedLiveWorldProps.length; i += 1) {
      const p = this.cachedLiveWorldProps[i];
      const baseX = p.tx * TILE_SIZE;
      const baseY = p.ty * TILE_SIZE;

      if (p.kind === 'campfire') {
        const flicker = Math.sin(t * 11 + p.phase);
        const flameH = 4 + Math.round((flicker + 1) * 1.5);
        const swayX = Math.round(Math.sin(t * 7 + p.phase) * 1.2);
        gfx.fillStyle(0xf97316, 0.85);
        gfx.fillRect(baseX + 6 + swayX, baseY + 6 - flameH, 4, flameH);
        gfx.fillStyle(0xfef08a, 0.92);
        gfx.fillRect(baseX + 7 + swayX, baseY + 7 - Math.max(2, flameH - 1), 2, Math.max(2, flameH - 2));
        // Rising ember pixel
        const emberProg = ((t * 1.4 + p.phase * 0.25) % 1);
        const emberY = baseY + 4 - emberProg * 11;
        const emberX = baseX + 7 + Math.sin(t * 6 + p.phase) * 3;
        gfx.fillStyle(0xfde047, (1 - emberProg) * 0.9);
        gfx.fillRect(Math.round(emberX), Math.round(emberY), 1.5, 1.5);
      } else if (p.kind === 'copper_coil') {
        const cycle = (t * 1.35 + p.phase * 0.3) % 1;
        // Brief lively spark discharge every ~0.75s
        if (cycle < 0.26) {
          const cx = baseX + 8;
          const cy = baseY + 3;
          const dir = Math.sin(t * 23 + p.phase) >= 0 ? 1 : -1;
          const midX = cx + dir * 3;
          const midY = cy - 4;
          const endX = cx + dir * 6;
          const endY = cy - 7 + Math.sin(t * 31) * 2;
          gfx.lineStyle(2, 0x38bdf8, 0.55);
          gfx.beginPath();
          gfx.moveTo(cx, cy);
          gfx.lineTo(midX, midY);
          gfx.lineTo(endX, endY);
          gfx.strokePath();
          gfx.lineStyle(1, 0xfef08a, 0.95);
          gfx.beginPath();
          gfx.moveTo(cx, cy);
          gfx.lineTo(midX, midY);
          gfx.lineTo(endX, endY);
          gfx.strokePath();
        }
      } else if (p.kind === 'bush') {
        const sway = Math.round(Math.sin(t * 2.4 + p.phase) * 1.2);
        gfx.fillStyle(p.color, 0.34);
        gfx.fillRect(baseX + 3 + sway, baseY + 5, 2, 2);
        gfx.fillRect(baseX + 10 + sway, baseY + 7, 2, 2);
      } else if (p.kind === 'glint') {
        // v2.5.1: Only glint on tiles with visible light (effectiveLight > 2); pitch-dark rock never reveals ores.
        const staticEff = world.getEffectiveLight(p.tx, p.ty, skyFactor);
        const dynEff = this.chunkPool?.sampleDynamicLight(p.tx, p.ty) ?? 0;
        const effLight = staticEff > dynEff ? staticEff : dynEff;
        if (effLight <= 2) {
          continue;
        }
        const pulse = Math.sin(t * 2.3 + p.phase);
        if (pulse > 0.72) {
          const lightScale = Math.min(1, (effLight - 2) / 6);
          const alpha = ((pulse - 0.72) / 0.28) * 0.9 * lightScale;
          const gx = baseX + 4 + Math.round(((p.tx * 7 + p.ty * 3) % 8));
          const gy = baseY + 4 + Math.round(((p.tx * 5 + p.ty * 11) % 8));
          gfx.fillStyle(p.color, alpha);
          gfx.fillRect(gx - 1, gy, 3, 1);
          gfx.fillRect(gx, gy - 1, 1, 3);
          gfx.fillStyle(0xffffff, alpha);
          gfx.fillRect(gx, gy, 1, 1);
        }
      }
    }
  }

  private stepBiomeAmbientParticles(dtMs: number): void {
    if (!this.particlePool || !this.activeWorld || !this.player) {
      return;
    }
    const pTile = this.getPlayerCenterTile();
    const clampedPx = Math.max(0, Math.min(this.activeWorld.width - 1, pTile.x));
    const clampedPy = Math.max(0, Math.min(this.activeWorld.height - 1, pTile.y));
    const playerBiomeId = getBiomeByNumericId(this.activeWorld.getBiomeId(clampedPx, clampedPy)).id;
    const depthLayer = this.getCurrentPlayerLayer();
    const isSheltered = this.isPlayerUndergroundOrSheltered();
    const isNight = gameManager.getGameTime().isNight;

    const plan = resolveAmbientSpawnPlan({
      biome: playerBiomeId,
      depthLayer,
      isNight,
      graphicsQuality: this.currentGraphicsQuality,
      activeParticles: this.particlePool.getActiveCount(),
      particlePoolCapacity: this.particlePool.getCapacity(),
      isSheltered,
    });
    if (!plan.shouldSpawn || !plan.primaryEffect || plan.maxPerTick <= 0) {
      return;
    }

    this.biomeAmbientAccumMs += dtMs;
    if (this.biomeAmbientAccumMs < plan.intervalMs) {
      return;
    }
    this.biomeAmbientAccumMs = 0;

    const view = this.cameras.main.worldView;
    const world = this.activeWorld;
    for (let i = 0; i < plan.maxPerTick; i += 1) {
      const rx = view.x + Math.random() * view.width;
      const ry = view.y + Math.random() * view.height;
      const tileX = Math.max(0, Math.min(world.width - 1, Math.floor(rx / TILE_SIZE)));
      const tileY = Math.max(0, Math.min(world.height - 1, Math.floor(ry / TILE_SIZE)));
      if (world.getFg(tileX, tileY) !== BLOCK_ID.AIR) {
        continue;
      }

      const tileLayer = world.getLayerAtY(tileY);
      const tileOpenSky = world.getSkyLight(tileX, tileY) > 2;
      if (!plan.isUnderground && !tileOpenSky) {
        continue;
      }
      if (plan.isUnderground && (tileLayer === 'surface' || tileLayer === 'sky') && tileOpenSky) {
        continue;
      }

      const useSecondary =
        plan.secondaryEffect !== null && Math.random() < plan.secondaryChance;
      const chosenKind = useSecondary && plan.secondaryEffect ? plan.secondaryEffect : plan.primaryEffect;

      if (chosenKind === 'ceiling_drip') {
        let ceilingY = -1;
        for (let dy = 1; dy <= 8; dy += 1) {
          const cy = tileY - dy;
          if (cy < 1) {
            break;
          }
          if (isBlockSolid(world.getFg(tileX, cy))) {
            ceilingY = (cy + 1) * TILE_SIZE + 1;
            break;
          }
        }
        if (ceilingY > 0) {
          this.particlePool.emitAmbientEffect(
            (tileX + 0.25 + Math.random() * 0.5) * TILE_SIZE,
            ceilingY,
            'ceiling_drip'
          );
        }
      } else {
        this.particlePool.emitAmbientEffect(rx, ry, chosenKind);
      }
    }
  }

  /**
   * v3.1.0: Sparse visible-camera check every ~390ms emitting 1–2 rising warm sparks from
   * torches, campfires, furnaces, and forges via the existing 96-slot ParticlePool (0 chunk redraws).
   */
  private stepLightSourceEmbers(dtMs: number): void {
    if (!this.particlePool || !this.activeWorld) {
      return;
    }
    if (
      !shouldEmitLightSourceEmbers({
        graphicsQuality: this.currentGraphicsQuality,
        activeParticles: this.particlePool.getActiveCount(),
        particlePoolCapacity: this.particlePool.getCapacity(),
      })
    ) {
      return;
    }
    const intervalMs = this.currentGraphicsQuality === 'balanced' ? 760 : 390;
    this.lightSourceEmberAccumMs += dtMs;
    if (this.lightSourceEmberAccumMs < intervalMs) {
      return;
    }
    this.lightSourceEmberAccumMs = 0;

    const world = this.activeWorld;
    const view = this.cameras.main.worldView;
    const minTx = Math.max(0, Math.floor(view.x / TILE_SIZE));
    const maxTx = Math.min(world.width - 1, Math.ceil((view.x + view.width) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor(view.y / TILE_SIZE));
    const maxTy = Math.min(world.height - 1, Math.ceil((view.y + view.height) / TILE_SIZE));

    const fgBlocks = world.fgBlocks;
    const w = world.width;
    let emittedSources = 0;
    for (let ty = minTy; ty <= maxTy && emittedSources < 4; ty += 1) {
      const row = ty * w;
      for (let tx = minTx; tx <= maxTx && emittedSources < 4; tx += 1) {
        const id = fgBlocks[row + tx];
        if (id === 0 || !isEmberLightBlockId(id)) {
          continue;
        }
        if (Math.random() > 0.55) {
          continue;
        }
        const isForgeOrFurnace =
          id === BLOCK_ID.FURNACE ||
          id === BLOCK_ID.ADVANCED_FURNACE ||
          id === BLOCK_ID.ELEMENTAL_FORGE ||
          id === BLOCK_ID.ANCIENT_FORGE ||
          id === BLOCK_ID.CAMPFIRE;
        this.particlePool.emitLightSourceEmber(
          (tx + 0.5) * TILE_SIZE,
          (ty + 0.25) * TILE_SIZE,
          isForgeOrFurnace
        );
        emittedSources += 1;
      }
    }
  }

  /**
   * v1.7.0: Natural weather particle emitter (rain, snow_drift, ash_breeze, windy)
   * sharing the existing 96-slot ParticlePool while reserving >= 40 slots for combat.
   */
  private stepWeatherParticles(dtMs: number): void {
    if (!this.particlePool || !this.activeWorld || !this.weatherSystem) {
      return;
    }
    if (this.weatherStormFlashAlpha > 0) {
      this.weatherStormFlashAlpha = Math.max(0, this.weatherStormFlashAlpha - (dtMs / 1000) * 0.62);
    }
    if (this.isPlayerUndergroundOrSheltered()) {
      return;
    }
    const layer = this.getCurrentPlayerLayer();
    const biomeId = this.getCurrentPlayerBiomeId();
    const activeMajorEvent = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeMajorEventId =
      activeMajorEvent &&
      (activeMajorEvent.phase === 'warning' || activeMajorEvent.phase === 'active')
        ? activeMajorEvent.eventId
        : null;
    const weatherType: WeatherType = this.weatherSystem.getEffectiveWeather(
      activeMajorEventId,
      layer,
      biomeId
    );
    if (weatherType === 'clear') {
      return;
    }

    const isPerf = this.currentGraphicsQuality === 'performance';
    // v3.9.0: Performance mode skips weather particles completely; cap active ParticlePool usage at < 64
    if (isPerf) {
      return;
    }

    // Occasional distant thunder + gentle sky flash during Storm weather
    if (weatherType === 'storm') {
      this.weatherStormThunderCooldownMs -= dtMs;
      if (this.weatherStormThunderCooldownMs <= 0) {
        this.weatherStormThunderCooldownMs = 9_500 + Math.random() * 8_000;
        this.weatherStormFlashAlpha = 0.14;
        soundEngine.playSfx('thunder_distant');
      }
    }

    if (this.particlePool.getActiveCount() >= 64) {
      return;
    }

    const intervalMs =
      weatherType === 'storm'
        ? 24
        : weatherType === 'rain'
          ? 34
          : weatherType === 'snowstorm'
            ? 32
            : weatherType === 'ashstorm'
              ? 42
              : weatherType === 'snow_drift'
                ? 62
                : weatherType === 'ash_breeze'
                  ? 78
                  : 66;

    this.weatherParticleAccumMs += dtMs;
    if (this.weatherParticleAccumMs < intervalMs) {
      return;
    }
    this.weatherParticleAccumMs = 0;

    const view = this.cameras.main.worldView;
    const spawnCount =
      weatherType === 'storm' || weatherType === 'rain' || weatherType === 'snowstorm' ? 2 : 1;
    for (let i = 0; i < spawnCount; i += 1) {
      if (this.particlePool.getActiveCount() >= 64) {
        break;
      }
      const sx =
        weatherType === 'windy'
          ? view.x - 6 + Math.random() * (view.width * 0.35)
          : view.x + Math.random() * (view.width + 24);
      const sy =
        weatherType === 'rain' ||
        weatherType === 'storm' ||
        weatherType === 'snow_drift' ||
        weatherType === 'snowstorm'
          ? view.y - 6 + Math.random() * 20
          : view.y + Math.random() * view.height;
      this.particlePool.emitWeatherParticle(weatherType, sx, sy, false);
    }

    // Occasional pixel raindrop splash on top of open surface tiles
    if (
      (weatherType === 'rain' || weatherType === 'storm') &&
      this.particlePool.getActiveCount() < 64 &&
      Math.random() < (weatherType === 'storm' ? 0.45 : 0.35)
    ) {
      const sampleX = view.x + Math.random() * view.width;
      const tx = Math.max(0, Math.min(this.activeWorld.width - 1, Math.floor(sampleX / TILE_SIZE)));
      const minTy = Math.max(1, Math.floor(view.y / TILE_SIZE));
      const maxTy = Math.min(this.activeWorld.height - 2, Math.ceil((view.y + view.height) / TILE_SIZE));
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        const blockId = this.activeWorld.getFg(tx, ty);
        if (isBlockSolid(blockId) || blockId === BLOCK_ID.WATER) {
          if (this.activeWorld.getFg(tx, ty - 1) === BLOCK_ID.AIR) {
            this.particlePool.emitRainSplash(tx * TILE_SIZE + 8, ty * TILE_SIZE);
          }
          break;
        }
      }
    }
  }

  /**
   * v1.7.0: Lightweight zero-chunk-redraw shimmer overlay on up to 20 visible surface water/lava tiles.
   * Skipped completely in performance mode.
   */
  private updateLiquidSurfaceShimmer(dtSec: number, dtMs: number): void {
    const gfx = this.liquidShimmerGfx;
    if (!gfx || !this.activeWorld) {
      return;
    }
    if (this.currentGraphicsQuality === 'performance') {
      if (this.cachedLiquidSurfaceTiles.length > 0) {
        this.cachedLiquidSurfaceTiles = [];
        gfx.clear();
      }
      return;
    }

    this.liquidShimmerAnimSec += dtSec;
    this.liquidShimmerScanAccumMs += dtMs;

    if (this.liquidShimmerScanAccumMs >= 320) {
      this.liquidShimmerScanAccumMs = 0;
      const view = this.cameras.main.worldView;
      const minTx = Math.max(0, Math.floor(view.x / TILE_SIZE) - 1);
      const maxTx = Math.min(this.activeWorld.width - 1, Math.ceil((view.x + view.width) / TILE_SIZE) + 1);
      const minTy = Math.max(1, Math.floor(view.y / TILE_SIZE) - 1);
      const maxTy = Math.min(this.activeWorld.height - 1, Math.ceil((view.y + view.height) / TILE_SIZE) + 1);
      const maxTiles = this.currentGraphicsQuality === 'high' ? 20 : 10;

      const found: Array<{
        readonly tx: number;
        readonly ty: number;
        readonly isLava: boolean;
        readonly phase: number;
      }> = [];

      for (let ty = minTy; ty <= maxTy && found.length < maxTiles; ty += 1) {
        for (let tx = minTx; tx <= maxTx && found.length < maxTiles; tx += 1) {
          const b = this.activeWorld.getFg(tx, ty);
          if (b !== BLOCK_ID.WATER && b !== BLOCK_ID.LAVA) {
            continue;
          }
          if (this.activeWorld.getFg(tx, ty - 1) !== BLOCK_ID.AIR) {
            continue;
          }
          if (this.activeWorld.getLiquidLevel(tx, ty) <= 0) {
            continue;
          }
          found.push({
            tx,
            ty,
            isLava: b === BLOCK_ID.LAVA,
            phase: ((tx * 17 + ty * 31) % 23) * 0.28,
          });
        }
      }
      this.cachedLiquidSurfaceTiles = found;
    }

    gfx.clear();
    if (this.cachedLiquidSurfaceTiles.length === 0) {
      return;
    }

    for (let i = 0; i < this.cachedLiquidSurfaceTiles.length; i += 1) {
      const tile = this.cachedLiquidSurfaceTiles[i];
      const liveBlock = this.activeWorld.getFg(tile.tx, tile.ty);
      if (liveBlock !== BLOCK_ID.WATER && liveBlock !== BLOCK_ID.LAVA) {
        continue;
      }
      if (this.activeWorld.getFg(tile.tx, tile.ty - 1) !== BLOCK_ID.AIR) {
        continue;
      }
      const liveLvl = Math.max(0, Math.min(MAX_LIQUID_LEVEL, this.activeWorld.getLiquidLevel(tile.tx, tile.ty)));
      if (liveLvl <= 0) {
        continue;
      }
      const tileX = tile.tx * TILE_SIZE;
      const surfaceY = tile.ty * TILE_SIZE + (TILE_SIZE - liveLvl * 2);
      const wave = Math.sin(this.liquidShimmerAnimSec * 3.8 + tile.phase);
      const sparkleX = Math.round(tileX + 3 + (wave + 1) * 4.5);
      const sparkleY = surfaceY + (tile.isLava && liveLvl >= 2 ? 2 : 1);
      const alpha = 0.28 + Math.abs(wave) * 0.44;
      gfx.fillStyle(tile.isLava ? 0xfef08a : 0xe0f2fe, alpha);
      gfx.fillRect(sparkleX, sparkleY, 4, 1);
      if (wave > 0.35 && liveLvl >= 2) {
        gfx.fillStyle(tile.isLava ? 0xf97316 : 0x7dd3fc, alpha * 0.7);
        gfx.fillRect(tileX + 2, surfaceY + 3, 2, 1);
      }
    }
  }

  /**
   * v2.7.0: Lightweight pulsing Ore & Chest Sense overlay (Miner's Goggles / Spelunker's Charm).
   * Single Phaser Graphics pass, 280ms throttled scan around player inside camera, capped at 24 tiles,
   * never re-renders chunk RenderTextures.
   */
  private updateOreSenseOverlay(dtSec: number, dtMs: number): void {
    const gfx = this.oreSenseGfx;
    if (!gfx || !this.activeWorld || !this.player) {
      return;
    }
    const radiusTiles = Math.min(
      12,
      resolveCombinedOreSenseRadius(
        this.activeAccessoryAbilities.oreSenseRadiusTiles,
        this.activeCompanionBonuses.oreSenseRadiusTiles
      )
    );
    if (radiusTiles <= 0) {
      if (this.cachedOreSenseTiles.length > 0) {
        this.cachedOreSenseTiles = [];
        gfx.clear();
      }
      return;
    }

    this.oreSenseAnimSec += dtSec;
    this.oreSenseScanAccumMs += dtMs;

    if (this.oreSenseScanAccumMs >= 280) {
      this.oreSenseScanAccumMs = 0;
      const center = this.getPlayerCenterTile();
      const view = this.cameras.main.worldView;
      const camMinTx = Math.max(0, Math.floor(view.x / TILE_SIZE) - 1);
      const camMaxTx = Math.min(
        this.activeWorld.width - 1,
        Math.ceil((view.x + view.width) / TILE_SIZE) + 1
      );
      const camMinTy = Math.max(0, Math.floor(view.y / TILE_SIZE) - 1);
      const camMaxTy = Math.min(
        this.activeWorld.height - 1,
        Math.ceil((view.y + view.height) / TILE_SIZE) + 1
      );

      const minTx = Math.max(camMinTx, center.x - radiusTiles);
      const maxTx = Math.min(camMaxTx, center.x + radiusTiles);
      const minTy = Math.max(camMinTy, center.y - radiusTiles);
      const maxTy = Math.min(camMaxTy, center.y + radiusTiles);
      const radiusSq = radiusTiles * radiusTiles;
      const maxTiles = this.currentGraphicsQuality === 'performance' ? 12 : 24;

      const found: Array<{
        readonly tx: number;
        readonly ty: number;
        readonly isChest: boolean;
        readonly phase: number;
      }> = [];

      for (let ty = minTy; ty <= maxTy && found.length < maxTiles; ty += 1) {
        const dy = ty - center.y;
        for (let tx = minTx; tx <= maxTx && found.length < maxTiles; tx += 1) {
          const dx = tx - center.x;
          if (dx * dx + dy * dy > radiusSq) {
            continue;
          }
          const blockId = this.activeWorld.getFg(tx, ty);
          if (!isOreOrChestSenseBlock(blockId)) {
            continue;
          }
          const isChest =
            blockId === BLOCK_ID.WOODEN_CHEST ||
            blockId === BLOCK_ID.DUNGEON_CHEST ||
            blockId === BLOCK_ID.LOCKED_BOSS_CHEST;
          found.push({
            tx,
            ty,
            isChest,
            phase: ((tx * 13 + ty * 29) % 19) * 0.35,
          });
        }
      }
      this.cachedOreSenseTiles = found;
    }

    gfx.clear();
    if (this.cachedOreSenseTiles.length === 0) {
      return;
    }

    for (let i = 0; i < this.cachedOreSenseTiles.length; i += 1) {
      const entry = this.cachedOreSenseTiles[i];
      const liveBlock = this.activeWorld.getFg(entry.tx, entry.ty);
      if (!isOreOrChestSenseBlock(liveBlock)) {
        continue;
      }
      const pulse = 0.5 + 0.5 * Math.sin(this.oreSenseAnimSec * 5.2 + entry.phase);
      const x = entry.tx * TILE_SIZE;
      const y = entry.ty * TILE_SIZE;
      const fillColor = entry.isChest ? 0xf59e0b : 0xfde047;
      const strokeColor = entry.isChest ? 0xfef3c7 : 0xfacc15;
      gfx.fillStyle(fillColor, 0.14 + pulse * 0.18);
      gfx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      gfx.lineStyle(1, strokeColor, 0.52 + pulse * 0.42);
      gfx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      if (pulse > 0.65) {
        gfx.fillStyle(0xffffff, 0.85);
        gfx.fillRect(x + 2, y + 2, 2, 2);
      }
    }
  }

  private rescanSaplingsFromWorld(world: WorldData, currentTotalMin: number): void {
    this.plantedSaplings.clear();
    const saplings = scanWorldSaplings(world);
    for (const s of saplings) {
      this.plantedSaplings.set(`${s.x},${s.y}`, {
        x: s.x,
        y: s.y,
        plantedAtMin: currentTotalMin,
      });
    }
  }

  private advanceSaplingGrowth(currentTotalMin: number): void {
    if (!this.activeWorld || this.plantedSaplings.size === 0) {
      return;
    }
    const ready: Array<{ readonly x: number; readonly y: number }> = [];
    for (const entry of this.plantedSaplings.values()) {
      if (currentTotalMin - entry.plantedAtMin >= SAPLING_GROW_MINUTES) {
        ready.push({ x: entry.x, y: entry.y });
      }
    }
    for (const coord of ready) {
      this.tryGrowSaplingAt(coord.x, coord.y);
    }
  }

  private growAllPlantedSaplingsNow(): number {
    if (!this.activeWorld) {
      return 0;
    }
    const seen = new Set<string>();
    const targets: Array<{ readonly x: number; readonly y: number }> = [];
    for (const entry of this.plantedSaplings.values()) {
      const k = `${entry.x},${entry.y}`;
      seen.add(k);
      targets.push({ x: entry.x, y: entry.y });
    }
    for (const s of scanWorldSaplings(this.activeWorld)) {
      const k = `${s.x},${s.y}`;
      if (!seen.has(k)) {
        seen.add(k);
        targets.push(s);
      }
    }
    let grownCount = 0;
    for (const target of targets) {
      if (this.tryGrowSaplingAt(target.x, target.y)) {
        grownCount += 1;
      }
    }
    return grownCount;
  }

  private tryGrowSaplingAt(
    tileX: number,
    tileY: number,
    height: number = DEFAULT_SAPLING_GROW_HEIGHT
  ): boolean {
    if (!this.activeWorld) {
      return false;
    }
    const result = growSaplingIntoTree(this.activeWorld, tileX, tileY, height);
    if (!result.grown) {
      if (!isSaplingBlock(this.activeWorld.getFg(tileX, tileY))) {
        this.plantedSaplings.delete(`${tileX},${tileY}`);
      }
      return false;
    }

    this.plantedSaplings.delete(`${tileX},${tileY}`);

    let minX = tileX;
    let maxX = tileX;
    let minY = tileY;
    let maxY = tileY;
    for (const change of result.changes) {
      this.deltaTracker?.recordChange(change.x, change.y, 'fg', change.newId);
      if (change.x < minX) minX = change.x;
      if (change.x > maxX) maxX = change.x;
      if (change.y < minY) minY = change.y;
      if (change.y > maxY) maxY = change.y;
    }

    recomputeRegion(
      this.activeWorld,
      minX - LOCAL_LIGHTING_RADIUS,
      minY - LOCAL_LIGHTING_RADIUS,
      maxX + LOCAL_LIGHTING_RADIUS,
      maxY + LOCAL_LIGHTING_RADIUS
    );

    if (this.chunkPool) {
      const centerX = Math.floor((minX + maxX) * 0.5);
      const centerY = Math.floor((minY + maxY) * 0.5);
      const radius = Math.max(maxX - minX, maxY - minY) + LOCAL_LIGHTING_RADIUS;
      for (const chunk of getAffectedChunkCoords(
        centerX,
        centerY,
        radius,
        this.activeWorld.width,
        this.activeWorld.height
      )) {
        this.chunkPool.markChunkDirty(chunk.cx, chunk.cy);
      }
    }

    this.explorationSystem?.markMapDirty();
    this.particlePool?.emitCelebration(
      (tileX + 0.5) * TILE_SIZE,
      (tileY - 2) * TILE_SIZE,
      0x4ade80,
      10
    );
    this.markWorldDirty();
    return true;
  }

  private handleTreeTrunkMined(
    cutX: number,
    cutY: number,
    minedBlockId: number = BLOCK_ID.TREE_TRUNK
  ): void {
    const world = this.activeWorld;
    if (!world) {
      this.droppedItemPool?.spawnAtTile(cutX, cutY, 'wood', 2);
      return;
    }

    const fell = collectTreeBlocksAbove(world, cutX, cutY);
    let minX = cutX;
    let maxX = cutX;
    let minY = cutY;
    let maxY = cutY;

    const leafColor =
      minedBlockId === BLOCK_ID.ASH_TREE_TRUNK
        ? '#c2410c'
        : minedBlockId === BLOCK_ID.PINE_TREE_TRUNK
          ? '#67e8f9'
          : minedBlockId === BLOCK_ID.PALM_TREE_TRUNK
            ? '#65a30d'
            : '#2f853a';
    const trunkColor =
      minedBlockId === BLOCK_ID.ASH_TREE_TRUNK
        ? '#44403c'
        : minedBlockId === BLOCK_ID.PINE_TREE_TRUNK
          ? '#6b4c3b'
          : minedBlockId === BLOCK_ID.PALM_TREE_TRUNK
            ? '#a17449'
            : '#7c4a26';

    let particleBudget = 8;
    for (const tile of fell.allExtraTiles) {
      const prevId = world.getFg(tile.x, tile.y);
      if (prevId === BLOCK_ID.AIR) {
        continue;
      }
      world.setFg(tile.x, tile.y, BLOCK_ID.AIR);
      this.deltaTracker?.recordChange(tile.x, tile.y, 'fg', BLOCK_ID.AIR);

      if (tile.x < minX) minX = tile.x;
      if (tile.x > maxX) maxX = tile.x;
      if (tile.y < minY) minY = tile.y;
      if (tile.y > maxY) maxY = tile.y;

      if (particleBudget > 0) {
        particleBudget -= 1;
        this.particlePool?.emitBlockBreak(
          (tile.x + 0.5) * TILE_SIZE,
          (tile.y + 0.5) * TILE_SIZE,
          isTreeLeafBlock(prevId) ? leafColor : trunkColor
        );
      }
    }

    if (fell.allExtraTiles.length > 0) {
      recomputeRegion(
        world,
        minX - LOCAL_LIGHTING_RADIUS,
        minY - LOCAL_LIGHTING_RADIUS,
        maxX + LOCAL_LIGHTING_RADIUS,
        maxY + LOCAL_LIGHTING_RADIUS
      );
      if (this.chunkPool) {
        const centerX = Math.floor((minX + maxX) * 0.5);
        const centerY = Math.floor((minY + maxY) * 0.5);
        const radius = Math.max(maxX - minX, maxY - minY) + LOCAL_LIGHTING_RADIUS;
        for (const chunk of getAffectedChunkCoords(
          centerX,
          centerY,
          radius,
          world.width,
          world.height
        )) {
          this.chunkPool.markChunkDirty(chunk.cx, chunk.cy);
        }
      }
      this.explorationSystem?.markMapDirty();
      soundEngine.playSfx('block_break');
    }

    const totalTrunks = 1 + fell.trunkTiles.length;
    const seed = this.activeWorldResult?.metadata.seed ?? DEFAULT_WORLD_SEED;
    const loot = computeTreeFellLoot(
      totalTrunks,
      fell.leafTiles.length,
      cutX + cutY + seed,
      minedBlockId
    );

    this.droppedItemPool?.spawnAtTile(cutX, cutY, loot.woodItemId, loot.woodCount);
    if (loot.saplingCount > 0) {
      this.droppedItemPool?.spawnAtTile(
        cutX,
        Math.max(1, cutY - 1),
        loot.saplingItemId,
        loot.saplingCount
      );
    }
    if (loot.fiberCount > 0) {
      this.droppedItemPool?.spawnAtTile(cutX, Math.max(1, cutY - 1), 'plant_fiber', loot.fiberCount);
    }
    if (minedBlockId === BLOCK_ID.ASH_TREE_TRUNK && fell.leafTiles.length >= 3) {
      this.droppedItemPool?.spawnAtTile(cutX, Math.max(1, cutY - 1), 'ember_bloom', 1);
    }
  }

  private tryCastSpellSlot(slotIndex: number): void {
    if (
      !this.spellSystem ||
      !this.characterStats ||
      !this.player ||
      !this.playerCombat ||
      !this.playerStatuses
    ) {
      return;
    }

    const selectedSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    const selectedItem = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const activeCatalyst = resolveActiveCatalystProfile(selectedSlot, selectedItem);

    const derivedManaStats = this.characterStats.getDerivedStats();
    const setManaReduction = Math.min(
      0.65,
      (derivedManaStats.setManaCostReductionRatio ?? 0) +
        (derivedManaStats.accessoryManaCostReductionRatio ?? 0)
    );
    const attempt = this.spellSystem.tryCastSlot(
      slotIndex,
      this.characterStats.getMana(),
      this.playerStatuses.isImmobilized(),
      activeCatalyst,
      setManaReduction
    );

    const manaCost = attempt.effectiveManaCost ?? attempt.spell?.manaCost ?? 0;

    if (!attempt.ok || !attempt.spell) {
      const nowMs = this.time.now;
      const canShowFailFeedback = nowMs - this.lastSpellFailFeedbackMs >= 350;
      if (attempt.reason === 'insufficient_mana' && attempt.spell) {
        if (canShowFailFeedback) {
          this.lastSpellFailFeedbackMs = nowMs;
          soundEngine.playSfx('ui_click');
          this.playerCombat.showPlayerFloatingText(this.player, 'Yetersiz Mana!', '#60a5fa');
          eventBus.emit('hud:notice', {
            message: `💧 Yetersiz Mana! (${attempt.spell.name} için gereken: ${manaCost})`,
            tone: 'warning',
          });
        }
      } else if (attempt.reason === 'on_cooldown' && attempt.spell) {
        if (canShowFailFeedback) {
          this.lastSpellFailFeedbackMs = nowMs;
          const remainingSec = Math.max(0.1, (attempt.cooldownRemainingMs ?? 0) / 1000).toFixed(1);
          soundEngine.playSfx('ui_click');
          this.playerCombat.showPlayerFloatingText(this.player, `⏳ ${remainingSec}s`, '#cbd5e1');
          eventBus.emit('hud:notice', {
            message: `⏳ ${attempt.spell.name} beklemede (${remainingSec}s)`,
            tone: 'info',
          });
        }
      } else if (attempt.reason === 'stunned') {
        if (canShowFailFeedback) {
          this.lastSpellFailFeedbackMs = nowMs;
          soundEngine.playSfx('ui_click');
          this.playerCombat.showPlayerFloatingText(this.player, 'Sersemledin!', '#facc15');
        }
      }
      return;
    }

    if (!this.characterStats.spendMana(manaCost)) {
      return;
    }

    if (activeCatalyst) {
      this.lastMagicGearCastMs = this.time.now;
    }
    this.handleTutorialAction({ type: 'attack_or_cast_spell' });

    const activeMajorEventSpell = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeMajorEventSpellId =
      activeMajorEventSpell &&
      (activeMajorEventSpell.phase === 'warning' || activeMajorEventSpell.phase === 'active')
        ? activeMajorEventSpell.eventId
        : null;
    const spellEffectiveWeather =
      this.weatherSystem?.getEffectiveWeather(
        activeMajorEventSpellId,
        this.getCurrentPlayerLayer(),
        this.getCurrentPlayerBiomeId()
      ) ?? 'clear';
    const weatherSpellMult =
      1 + getWeatherElementSpellBonus(spellEffectiveWeather, attempt.spell.element);

    this.playerCombat.executeSpellCast(
      attempt.spell,
      this.player,
      this.characterStats,
      this.projectilePool,
      this.trainingDummy,
      this.playerStatuses,
      this.enemyPool,
      (ev) => this.handleEnemyKilled(ev),
      this.bossEntity,
      1 + (this.activeMealBuff?.fireDamageBonus ?? 0),
      {
        spellDamageMultiplier: (attempt.damageMultiplier ?? 1) * weatherSpellMult,
        isCatalystBoosted: Boolean(activeCatalyst),
      }
    );
    this.emitCombatChanged();
  }

  private tryCastActiveGrimoire(): boolean {
    if (
      !this.spellSystem ||
      !this.characterStats ||
      !this.player ||
      !this.playerCombat ||
      !this.playerStatuses ||
      !this.inventorySystem
    ) {
      return false;
    }

    const selectedSlot = this.inventorySystem.getSelectedSlot();
    const selectedItem = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    if (!selectedItem || selectedItem.magicRole !== 'grimoire' || !selectedItem.grimoireProfile) {
      return false;
    }

    const boundSpell = getSpellById(selectedItem.grimoireProfile.boundSpellId);
    const spec = resolveGrimoireCastSpec(selectedSlot, selectedItem, boundSpell);
    if (!spec) {
      return false;
    }

    const derivedGrimStats = this.characterStats.getDerivedStats();
    const setManaReduction = Math.min(
      0.65,
      (derivedGrimStats.setManaCostReductionRatio ?? 0) +
        (derivedGrimStats.accessoryManaCostReductionRatio ?? 0)
    );
    const attempt = this.spellSystem.tryCastGrimoire(
      spec,
      this.characterStats.getMana(),
      this.playerStatuses.isImmobilized(),
      setManaReduction
    );

    if (!attempt.ok || !attempt.spell) {
      if (attempt.reason === 'insufficient_mana') {
        this.playerCombat.showPlayerFloatingText(this.player, 'Yetersiz Mana!', '#60a5fa');
        eventBus.emit('hud:notice', {
          message: `💧 Yetersiz Mana! (Gereken: ${attempt.effectiveManaCost})`,
          tone: 'warning',
        });
      } else if (attempt.reason === 'stunned') {
        this.playerCombat.showPlayerFloatingText(this.player, 'Sersemledin!', '#facc15');
      }
      return false;
    }

    if (!this.characterStats.spendMana(attempt.effectiveManaCost)) {
      return false;
    }

    this.lastMagicGearCastMs = this.time.now;
    this.handleTutorialAction({ type: 'attack_or_cast_spell' });

    const activeMajorGrim = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeMajorGrimId =
      activeMajorGrim &&
      (activeMajorGrim.phase === 'warning' || activeMajorGrim.phase === 'active')
        ? activeMajorGrim.eventId
        : null;
    const grimEffectiveWeather =
      this.weatherSystem?.getEffectiveWeather(
        activeMajorGrimId,
        this.getCurrentPlayerLayer(),
        this.getCurrentPlayerBiomeId()
      ) ?? 'clear';
    const grimWeatherMult =
      1 + getWeatherElementSpellBonus(grimEffectiveWeather, attempt.spell.element);

    this.playerCombat.executeSpellCast(
      attempt.spell,
      this.player,
      this.characterStats,
      this.projectilePool,
      this.trainingDummy,
      this.playerStatuses,
      this.enemyPool,
      (ev) => this.handleEnemyKilled(ev),
      this.bossEntity,
      1 + (this.activeMealBuff?.fireDamageBonus ?? 0),
      {
        spellDamageMultiplier: (attempt.damageMultiplier ?? 1) * grimWeatherMult,
        isGrimoireCast: true,
      }
    );
    this.emitCombatChanged();
    return true;
  }

  private stepAmbientSpawning(dtMs: number): void {
    if (!this.enemyPool || !this.activeWorld || !this.player) {
      return;
    }

    // v2.4.0: Post-kill grace cooldown gives calm breathing room after defeating an enemy
    if (this.postKillGraceTimerMs > 0) {
      this.postKillGraceTimerMs = Math.max(0, this.postKillGraceTimerMs - dtMs);
      return;
    }

    const isNight = gameManager.getGameTime().isNight;
    const eventModifiers = this.worldEventSystem?.getSpawnModifiers();
    const v350EventState = this.worldEventSystem?.getWorldEventState() ?? null;
    const activeV350Event = v350EventState?.activeEvent ?? 'none';
    const isWorldEventActive = Boolean(
      this.worldEventSystem?.getSnapshot().activeMajor !== null || activeV350Event !== 'none'
    );
    const playerTile = this.getPlayerCenterTile();
    const playerBiomeId = getBiomeByNumericId(
      this.activeWorld.getBiomeId(playerTile.x, playerTile.y)
    ).id;
    const playerLayer = this.activeWorld.getLayerAtY(playerTile.y);
    const isInDungeon = Boolean(this.dungeonSystem?.getActiveAmbushSnapshot());
    const npcHomes = this.npcSystem?.getHousedHomePoints() ?? [];
    const spawnTile = this.activeWorldResult?.spawnTile ?? null;

    const playerSafeZone = computeSafeZoneSuppression({
      tileX: playerTile.x,
      tileY: playerTile.y,
      spawnTile,
      npcHomes,
      isNight,
      isWorldEventActive,
    });

    const contextMax = getContextMaxActiveEnemies({
      biomeId: playerBiomeId,
      layer: playerLayer,
      isNight,
      isDungeon: isInDungeon,
      eventModifiers,
    });
    const maxAllowed =
      playerSafeZone.maxActiveCap !== null
        ? Math.min(contextMax, playerSafeZone.maxActiveCap)
        : contextMax;

    if (playerSafeZone.blocked || maxAllowed <= 0 || this.enemyPool.getActiveCount() >= maxAllowed) {
      return;
    }

    this.spawnTimerMs -= dtMs;
    if (this.spawnTimerMs > 0) {
      return;
    }
    const baseInterval = getContextSpawnIntervalMs({
      biomeId: playerBiomeId,
      layer: playerLayer,
      isNight,
      isDungeon: isInDungeon,
      eventModifiers,
    });
    const eventScaledInterval =
      activeV350Event === 'elemental_invasion' && playerLayer === 'surface'
        ? Math.min(baseInterval, 3000)
        : activeV350Event === 'blood_moon' && playerLayer === 'surface'
          ? Math.max(2400, Math.round(baseInterval / BLOOD_MOON_SPAWN_RATE_MULTIPLIER))
          : baseInterval;
    // Organic ±15% jitter (e.g., 8.5-11.5s day, 5.5-7.5s night, 5.0-6.6s underground)
    this.spawnTimerMs = Math.round(eventScaledInterval * (0.85 + Math.random() * 0.3));

    // Safe-zone rate suppression (e.g., -85% near Starter Forest spawn during day)
    if (
      activeV350Event === 'none' &&
      playerSafeZone.spawnRateMultiplier < 1 &&
      Math.random() > playerSafeZone.spawnRateMultiplier
    ) {
      return;
    }

    const view = this.cameras.main.worldView;
    const cameraRect = {
      left: Math.floor(view.left / TILE_SIZE),
      right: Math.ceil(view.right / TILE_SIZE),
      top: Math.floor(view.top / TILE_SIZE),
      bottom: Math.ceil(view.bottom / TILE_SIZE),
    };

    const isUndergroundPlayer =
      playerLayer === 'underground' ||
      playerLayer === 'deep_caverns' ||
      playerLayer === 'lava_world';
    const tryFlyingFirst = Math.random() < (isUndergroundPlayer ? 0.34 : 0.25);
    const playerAnchor = { tileX: playerTile.x, tileY: playerTile.y };
    const spawnBounds = this.getActivePlayableBounds();
    const spawnTileBounds = {
      minTileX: spawnBounds.minTileX,
      maxTileX: spawnBounds.maxTileX,
    };
    const candidate = isUndergroundPlayer
      ? (findValidCaveSpawnTile(
          this.activeWorld,
          playerAnchor,
          tryFlyingFirst,
          Math.random,
          42,
          npcHomes,
          spawnTileBounds
        ) ??
        findValidCaveSpawnTile(
          this.activeWorld,
          playerAnchor,
          !tryFlyingFirst,
          Math.random,
          42,
          npcHomes,
          spawnTileBounds
        ))
      : (findValidSpawnTileInRing(
          this.activeWorld,
          cameraRect,
          tryFlyingFirst,
          Math.random,
          24,
          npcHomes,
          playerAnchor,
          MIN_PLAYER_SPAWN_DISTANCE_TILES,
          spawnTileBounds
        ) ??
        findValidSpawnTileInRing(
          this.activeWorld,
          cameraRect,
          !tryFlyingFirst,
          Math.random,
          24,
          npcHomes,
          playerAnchor,
          MIN_PLAYER_SPAWN_DISTANCE_TILES,
          spawnTileBounds
        ));
    if (!candidate) {
      return;
    }

    const candidateSafeZone = computeSafeZoneSuppression({
      tileX: candidate.tileX,
      tileY: candidate.tileY,
      spawnTile,
      npcHomes,
      isNight,
      isWorldEventActive,
    });
    if (candidateSafeZone.blocked) {
      return;
    }

    // v3.5.0: Surface world-event waves (Elemental Invasion / Blood Moon)
    if (
      candidate.layer === 'surface' &&
      (activeV350Event === 'elemental_invasion' ||
        (activeV350Event === 'blood_moon' && Math.random() < 0.65))
    ) {
      const poolIds =
        activeV350Event === 'elemental_invasion' ? INVASION_ENEMY_IDS : BLOOD_MOON_ENEMY_IDS;
      const chosenId = poolIds[Math.floor(Math.random() * poolIds.length)];
      const chosenEventEnemy = chosenId ? getEnemyById(chosenId) : undefined;
      if (chosenEventEnemy) {
        const spawnY =
          chosenEventEnemy.behavior === 'flying'
            ? Math.max(3, candidate.tileY - 3)
            : candidate.tileY;
        const isEliteEvent =
          chosenEventEnemy.rank === 'elite' && Math.random() < 0.2;
        this.enemyPool.spawnEnemy(chosenEventEnemy.id, candidate.tileX, spawnY, isEliteEvent);
        return;
      }
    }

    let eligible = getEligibleEnemies(
      candidate.biomeId,
      candidate.layer,
      isNight,
      undefined,
      undefined,
      eventModifiers
    );
    if (eligible.length === 0) {
      return;
    }
    if (playerSafeZone.forceWeakSlimeOnly || candidateSafeZone.forceWeakSlimeOnly) {
      eligible = filterWeakStarterSlimes(eligible);
      if (eligible.length === 0) {
        return;
      }
    }

    const isFlyingSpot = tryFlyingFirst;
    const matched = eligible.filter((e) => (e.behavior === 'flying') === isFlyingSpot);
    const chosen = pickWeightedEnemy(
      matched.length > 0 ? matched : eligible,
      Math.random,
      eventModifiers
    );
    if (!chosen) {
      return;
    }

    const eliteBonus = getDifficultyProfile(this.activeDifficulty).eliteChanceBonus;
    const playerLevel = this.characterStats?.getLevel() ?? 1;
    const activeEliteCount = this.enemyPool.getActiveEliteCount();
    const isElite = rollIsElite(isNight, Math.random, eventModifiers, eliteBonus, {
      biomeId: candidate.biomeId,
      isNight,
      playerLevel,
      nearSpawnTile: playerSafeZone.nearSpawnTile || candidateSafeZone.nearSpawnTile,
      activeEliteCount,
    });
    const spawnY =
      chosen.behavior === 'flying' ? Math.max(3, candidate.tileY - 2) : candidate.tileY;
    this.enemyPool.spawnEnemy(chosen.id, candidate.tileX, spawnY, isElite);
  }

  private handleDevSpawnEnemy(enemyId: string, isElite: boolean): void {
    if (!this.enemyPool || !this.activeWorld || !this.player) {
      return;
    }
    const def = getEnemyById(enemyId);
    if (!def) {
      return;
    }
    const tile = this.getPlayerCenterTile();
    const facing: 1 | -1 = this.player.getBody().facing === 'left' ? -1 : 1;
    const pos = findSafeDevSummonTile(
      this.activeWorld,
      tile.x,
      tile.y,
      facing,
      def.behavior === 'flying',
      7
    );
    const ok = this.enemyPool.spawnEnemy(def.id, pos.tileX, pos.tileY, isElite);
    if (!ok) {
      eventBus.emit('hud:notice', {
        message: `Düşman havuzu dolu (${ENEMY_POOL_CAPACITY}/${ENEMY_POOL_CAPACITY}).`,
        tone: 'warning',
      });
      return;
    }
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `${isElite ? '★ Elit ' : ''}${def.name} çağrıldı.`,
      tone: isElite ? 'warning' : 'info',
    });
  }

  private handleDevSpawnShowcaseCreatures(): void {
    if (!this.enemyPool || !this.activeWorld || !this.player) {
      return;
    }
    this.devToolsUsed = true;
    const tile = this.getPlayerCenterTile();
    const showcase: ReadonlyArray<{ readonly id: string; readonly dir: 1 | -1; readonly dist: number }> = [
      { id: 'forest_slime', dir: 1, dist: 4 },
      { id: 'cave_bat', dir: 1, dist: 6 },
      { id: 'cavern_spider', dir: -1, dist: 5 },
      { id: 'crystal_golem', dir: 1, dist: 8 },
    ];
    let spawned = 0;
    for (const entry of showcase) {
      const def = getEnemyById(entry.id);
      if (!def) {
        continue;
      }
      const pos = findSafeDevSummonTile(
        this.activeWorld,
        tile.x,
        tile.y,
        entry.dir,
        def.behavior === 'flying',
        entry.dist
      );
      if (this.enemyPool.spawnEnemy(def.id, pos.tileX, pos.tileY, false)) {
        spawned += 1;
      }
    }
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `🐾 v3.1.0 Örnek Yaratıklar doğuruldu (${spawned}/4: Orman Slime, Mağara Yarasası, Örümcek, Kristal Golem).`,
      tone: 'success',
    });
  }

  private handleEnemyMeleeHitPlayer(ev: EnemyHitPlayerEvent): boolean {
    if (
      this.godModeEnabled ||
      this.deathState.isDead ||
      this.playerHurtIframeMs > 0 ||
      !this.player ||
      !this.playerCombat ||
      !this.characterStats
    ) {
      return false;
    }

    const derived = this.characterStats.getDerivedStats();
    const selectedItemDef = this.inventorySystem?.getSelectedSlot()
      ? getItemById(this.inventorySystem.getSelectedSlot()!.itemId)
      : undefined;
    const heldDefBonus = selectedItemDef?.heldDefenseBonus ?? 0;
    const biomePotions = aggregateBiomePotionBuffs(this.activeFoodBuffs);
    const incomingDmg =
      ev.damageType === 'fire' && biomePotions.fireLavaResistRatio > 0
        ? Math.max(1, Math.round(ev.damage * (1 - biomePotions.fireLavaResistRatio)))
        : ev.damage;
    const resistances = this.spellSystem?.getPlayerResistances(derived.equipmentResistances);
    const isShielded = this.playerStatuses?.isShielded() ?? false;
    const resolution = this.playerCombat.triggerTestIncomingHit(
      incomingDmg,
      this.player,
      this.characterStats,
      {
        damageType: ev.damageType,
        targetDefense: derived.defense + heldDefBonus,
        targetResistances: resistances,
        isTargetShielded: isShielded,
      }
    );

    this.spellSystem?.notifyCombatActivity();

    if (resolution.outcome === 'parried') {
      this.enemyPool?.applyParryRecoil(ev.slotIndex, ev.knockbackDirX === 1 ? -1 : 1);
      return true;
    }
    if (resolution.outcome === 'evaded') {
      return true;
    }

    this.playerHurtIframeMs = 650;
    this.applyIncomingStatusesToPlayer(ev.statuses, ev.knockbackDirX);
    if (this.activeAccessoryAbilities.meleeReflectFrostRatio > 0 && this.enemyPool) {
      const reflectedDamage = Math.max(
        2,
        Math.round(ev.damage * this.activeAccessoryAbilities.meleeReflectFrostRatio)
      );
      this.enemyPool.receiveAttackAtSlot(
        ev.slotIndex,
        {
          rawDamage: reflectedDamage,
          damageType: 'ice',
          isCrit: false,
          knockbackDirX: ev.knockbackDirX === 1 ? -1 : 1,
          label: 'Buz Aynası Yansıması',
          statuses: [{ id: 'chilled', durationMs: 2500, power: 1 }],
        },
        (killedEv) => this.handleEnemyKilled(killedEv)
      );
    }
    // v4.5.0: Dikenli Küçük Kalkan (acc_briar_buckler) %15 yakın dövüş diken yansıtması
    if (ev.isMelee && this.activeAccessoryAbilities.meleeReflectThornsRatio > 0 && this.enemyPool) {
      const thornsDamage = Math.max(
        2,
        Math.round(ev.damage * this.activeAccessoryAbilities.meleeReflectThornsRatio)
      );
      this.enemyPool.receiveAttackAtSlot(
        ev.slotIndex,
        {
          rawDamage: thornsDamage,
          damageType: 'earth',
          isCrit: false,
          knockbackDirX: ev.knockbackDirX === 1 ? -1 : 1,
          label: 'Diken Yansıtması',
          isAoe: true,
        },
        (killedEv) => this.handleEnemyKilled(killedEv)
      );
    }
    const sourceLabel = ev.isElite ? `Elit ${ev.enemy.name}` : ev.enemy.name;
    this.checkPlayerDeath(sourceLabel);
    return true;
  }

  private handleEnemyProjectileHitPlayer(hit: ProjectileTargetHit): boolean {
    if (
      this.godModeEnabled ||
      this.deathState.isDead ||
      this.playerHurtIframeMs > 0 ||
      !this.player ||
      !this.playerCombat ||
      !this.characterStats
    ) {
      return false;
    }

    const derived = this.characterStats.getDerivedStats();
    const selectedItemDef = this.inventorySystem?.getSelectedSlot()
      ? getItemById(this.inventorySystem.getSelectedSlot()!.itemId)
      : undefined;
    const heldDefBonus = selectedItemDef?.heldDefenseBonus ?? 0;
    const biomePotions = aggregateBiomePotionBuffs(this.activeFoodBuffs);
    const incomingDmg =
      hit.damageType === 'fire' && biomePotions.fireLavaResistRatio > 0
        ? Math.max(1, Math.round(hit.damage * (1 - biomePotions.fireLavaResistRatio)))
        : hit.damage;
    const resistances = this.spellSystem?.getPlayerResistances(derived.equipmentResistances);
    const isShielded = this.playerStatuses?.isShielded() ?? false;
    const resolution = this.playerCombat.triggerTestIncomingHit(
      incomingDmg,
      this.player,
      this.characterStats,
      {
        damageType: hit.damageType,
        targetDefense: derived.defense + heldDefBonus,
        targetResistances: resistances,
        isTargetShielded: isShielded,
      }
    );

    this.spellSystem?.notifyCombatActivity();
    if (resolution.outcome === 'evaded' || resolution.outcome === 'parried') {
      return true;
    }

    this.playerHurtIframeMs = 650;
    const statuses: DummyStatusApplication[] = [];
    if (hit.statusEffectId && hit.statusDurationMs > 0) {
      statuses.push({
        id: hit.statusEffectId,
        durationMs: hit.statusDurationMs,
        power: hit.statusPower,
      });
    }
    if (hit.secondaryStatusEffectId && hit.secondaryStatusDurationMs > 0) {
      statuses.push({
        id: hit.secondaryStatusEffectId,
        durationMs: hit.secondaryStatusDurationMs,
        power: hit.secondaryStatusPower,
      });
    }
    this.applyIncomingStatusesToPlayer(statuses, hit.knockbackDirX);
    this.checkPlayerDeath(hit.sourceName || hit.label);
    return true;
  }

  private applyIncomingStatusesToPlayer(
    statuses: readonly DummyStatusApplication[],
    knockbackDirX: -1 | 1
  ): void {
    if (!this.playerStatuses || !this.player || statuses.length === 0) {
      return;
    }
    const derived = this.characterStats?.getDerivedStats();
    const kbResist = Math.max(0, Math.min(0.85, derived?.setKnockbackResistRatio ?? 0));
    const burnImmune = derived?.setBurnImmune === true;
    for (const st of statuses) {
      if (st.id === 'burning' && burnImmune) {
        continue;
      }
      if (st.id === 'knockback') {
        const power = Math.max(150, Math.min(260, st.power ?? 190)) * (1 - kbResist);
        this.player.applyKnockback(knockbackDirX * power, -120 * (1 - kbResist));
        this.playerStatuses.apply({ id: 'knockback', durationMs: 420, power: 1 });
      } else {
        this.playerStatuses.apply({
          id: st.id,
          durationMs: st.durationMs,
          power: st.power ?? 0,
        });
      }
    }
  }

  private handleEnemyKilled(ev: EnemyKilledEvent): void {
    this.totalEnemiesKilled += 1;
    this.postKillGraceTimerMs = Math.max(this.postKillGraceTimerMs, POST_KILL_SPAWN_GRACE_MS);
    const loot = rollEnemyLoot(ev.enemy, ev.isElite, Math.random, this.activeDifficulty);
    const baseCopperWithThief = computeBonusEnemyCopper(loot.copper, this.activeAccessoryAbilities);
    const v350State = this.worldEventSystem?.getWorldEventState() ?? null;
    const bloodMoonCopperBonus =
      v350State?.activeEvent === 'blood_moon'
        ? Math.round(baseCopperWithThief * (BLOOD_MOON_COPPER_MULTIPLIER - 1))
        : 0;
    const totalCopperAwarded = baseCopperWithThief + bloodMoonCopperBonus;
    this.wallet = addWalletCopper(this.wallet, totalCopperAwarded);
    if (loot.ancientTokens > 0) {
      this.wallet = addAncientTokens(this.wallet, loot.ancientTokens);
    }

    let leveledUpText = '';
    if (this.characterStats) {
      const levelUp = this.characterStats.grantXp(loot.xp);
      if (levelUp) {
        leveledUpText = ` · Seviye ${levelUp.newLevel}!`;
        eventBus.emit('PLAYER_LEVEL_UP', {
          previousLevel: levelUp.previousLevel,
          newLevel: levelUp.newLevel,
          unspentStatPoints: levelUp.unspentStatPoints,
        });
      }
    }

    for (const drop of loot.drops) {
      this.droppedItemPool?.spawnAtTile(ev.tileX, ev.tileY, drop.itemId, drop.count, drop.rarity);
    }

    // v4.1.0: Canavara Özel Nadir Ganimet (Signature Drop)
    let signatureDropCount = 0;
    const sigRoll = rollSignatureDrop(ev.enemy.id, this.activeDifficulty, Math.random);
    if (sigRoll.dropped && sigRoll.entry) {
      signatureDropCount = 1;
      const sigItemDef = getItemById(sigRoll.entry.itemId);
      const sigItemName = sigItemDef?.name ?? sigRoll.entry.itemId;
      this.droppedItemPool?.spawnAtTile(
        ev.tileX,
        ev.tileY,
        sigRoll.entry.itemId,
        1,
        sigRoll.entry.rarity
      );
      const dropWorldX = (ev.tileX + 0.5) * TILE_SIZE;
      const dropWorldY = (ev.tileY + 0.5) * TILE_SIZE;
      this.particlePool?.emitCombatSparks(dropWorldX, dropWorldY, 0xfacc15, 10);
      this.particlePool?.emitCombatSparks(dropWorldX, dropWorldY, 0xc084fc, 8);
      this.floatingTextPool?.spawn(
        dropWorldX,
        dropWorldY - 18,
        `✦ NADİR GANİMET: ${sigItemName}!`,
        '#facc15',
        'reaction'
      );
      soundEngine.playSfx('achievement_unlock');
      eventBus.emit('hud:notice', {
        message: `✦ NADİR GANİMET: ${sigItemName}! (${ev.enemy.name})`,
        tone: 'success',
      });
    }

    // v4.5.0: Magma Çekirdeği Mührü (acc_magma_split_core) — düşman öldürünce 3 radyal ateş kıvılcımı
    if (this.activeAccessoryAbilities.onKillMagmaSpark && this.projectilePool) {
      const sparkDamage = Math.max(14, Math.round(ev.enemy.maxHp * 0.14));
      for (let k = 0; k < 3; k += 1) {
        const ang = (k * Math.PI * 2) / 3 - Math.PI / 2;
        this.projectilePool.spawn({
          owner: 'player',
          kind: 'magma_split_spark',
          x: ev.worldX,
          y: ev.worldY,
          vx: Math.cos(ang) * 260,
          vy: Math.sin(ang) * 260,
          damage: sparkDamage,
          damageType: 'fire',
          isCrit: false,
          label: 'Magma Kıvılcımı',
          ttlSec: 0.72,
          statusEffectId: 'burning',
          statusDurationMs: 2800,
          statusPower: 6,
        });
      }
    }

    eventBus.emit('ENEMY_KILLED', {
      enemyId: ev.enemy.id,
      enemyName: ev.enemy.name,
      isElite: ev.isElite,
      xpAwarded: loot.xp,
      copperAwarded: totalCopperAwarded,
      ancientTokensAwarded: loot.ancientTokens,
      droppedItemCount: loot.drops.length + signatureDropCount,
    });

    this.achievementStats = {
      ...this.achievementStats,
      totalKills: this.achievementStats.totalKills + 1,
    };

    // v3.5.0: Blood Moon kill milestone (5 kills completes trial early)
    if (
      v350State?.activeEvent === 'blood_moon' &&
      (BLOOD_MOON_ENEMY_IDS as readonly string[]).includes(ev.enemy.id)
    ) {
      this.bloodMoonKillCount += 1;
      if (this.bloodMoonKillCount >= 5) {
        this.achievementStats = {
          ...this.achievementStats,
          bloodMoonsSurvived: this.achievementStats.bloodMoonsSurvived + 1,
        };
        eventBus.emit('QUEST_MILESTONE', { milestoneId: 'blood_moon_survived', count: 1 });
      }
    }

    // v3.5.0: Elemental Invasion kill tracker & 100% Victory Reward
    if (
      this.worldEventSystem &&
      v350State?.activeEvent === 'elemental_invasion' &&
      (INVASION_ENEMY_IDS as readonly string[]).includes(ev.enemy.id)
    ) {
      const invRes = this.worldEventSystem.recordV350InvasionKill(1);
      this.emitWorldEventsChanged();
      if (invRes.completed) {
        this.wallet = addWalletCopper(this.wallet, 320);
        if (this.characterStats) {
          const invLvl = this.characterStats.grantXp(240);
          if (invLvl) {
            eventBus.emit('PLAYER_LEVEL_UP', {
              previousLevel: invLvl.previousLevel,
              newLevel: invLvl.newLevel,
              unspentStatPoints: invLvl.unspentStatPoints,
            });
          }
        }
        const addedEmblem = this.inventorySystem?.addItem(
          'invasion_emblem',
          1,
          'rare',
          0,
          true,
          undefined,
          undefined,
          undefined,
          'rare'
        );
        if (addedEmblem && addedEmblem.leftover > 0) {
          this.droppedItemPool?.spawnAtTile(ev.tileX, ev.tileY, 'invasion_emblem', 1, 'rare');
        }
        this.emitInventoryChanged();
        this.emitCraftingChanged();
        eventBus.emit('QUEST_MILESTONE', { milestoneId: 'invasion_defeated', count: 1 });
        this.achievementStats = {
          ...this.achievementStats,
          invasionsRepelled: this.achievementStats.invasionsRepelled + 1,
        };
        this.evaluateAndBroadcastAchievements(this.time.now, false);
        soundEngine.playSfx('boss_defeated');
        if (this.player) {
          const pBody = this.player.getBody();
          this.particlePool?.emitCelebration(
            pBody.x + pBody.width / 2,
            pBody.y + pBody.height / 2,
            0xc084fc,
            22
          );
        }
        eventBus.emit('hud:notice', {
          message:
            '🏆 Element İstilası püskürtüldü! Ödül: +240 XP, +320 Bakır ve İstila Amblemi!',
          tone: 'success',
        });
        this.markWorldDirty();
      }
    }

    const heldSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    const heldDef = heldSlot ? getItemById(heldSlot.itemId) : undefined;
    const usedMagicGear =
      this.time.now - this.lastMagicGearCastMs <= 6000 ||
      heldDef?.magicRole === 'grimoire' ||
      heldDef?.magicRole === 'catalyst';
    if (usedMagicGear) {
      eventBus.emit('QUEST_MILESTONE', { milestoneId: 'grimoire_spell_kill', count: 1 });
    }
    const collectionSnap = this.collectionSystem?.getSnapshot();
    if (collectionSnap) {
      if (Object.values(collectionSnap.enemyKillCounts).some((kills) => kills >= 5)) {
        eventBus.emit('QUEST_MILESTONE', { milestoneId: 'bestiary_tier2', count: 1 });
      }
    }

    const miniBossDungeon = getBiomeDungeonByMiniBossId(ev.enemy.id);
    if (miniBossDungeon) {
      this.clearedMiniBossIds.add(ev.enemy.id);
      const [relicA, relicB] = miniBossDungeon.relicItemIds;
      const ownsA = this.playerOwnsOrDiscoveredItem(relicA);
      const ownsB = this.playerOwnsOrDiscoveredItem(relicB);
      const chosenRelicId = !ownsA ? relicA : !ownsB ? relicB : Math.random() < 0.5 ? relicA : relicB;
      const relicDef = getItemById(chosenRelicId);
      const relicName = relicDef?.name ?? chosenRelicId;
      this.droppedItemPool?.spawnAtTile(
        ev.tileX,
        ev.tileY,
        chosenRelicId,
        1,
        relicDef?.baseRarity ?? 'epic'
      );
      const dropWorldX = (ev.tileX + 0.5) * TILE_SIZE;
      const dropWorldY = (ev.tileY + 0.5) * TILE_SIZE;
      this.particlePool?.emitCelebration(dropWorldX, dropWorldY, 0xfacc15, 22);
      this.floatingTextPool?.spawn(
        dropWorldX,
        dropWorldY - 22,
        `🏆 ${relicName}!`,
        '#facc15',
        'reaction'
      );
      soundEngine.playSfx('boss_defeated');
      this.achievementStats = {
        ...this.achievementStats,
        clearedMiniBossIds: Array.from(this.clearedMiniBossIds),
      };
      this.evaluateAndBroadcastAchievements(this.time.now, false);
      this.emitDungeonChanged();
      this.markWorldDirty();
      eventBus.emit('hud:notice', {
        message: `🏆 ${ev.enemy.name} yenildi! Zindan Kalıntısı düştü: ${relicName} (+${loot.xp} XP${leveledUpText})`,
        tone: 'success',
      });
    } else if (ev.guardianDungeonId && this.dungeonSystem) {
      const structure = this.dungeonSystem.markGuardianDefeated(ev.guardianDungeonId);
      this.droppedItemPool?.spawnAtTile(ev.tileX, ev.tileY, 'dungeon_key', 1, 'rare');
      this.emitDungeonChanged();
      eventBus.emit('hud:notice', {
        message: `★ ${ev.guardianDisplayName ?? structure?.guardian.displayName ?? 'Zindan Muhafızı'} yenildi! +1 Zindan Anahtarı düştü (+${loot.xp} XP${leveledUpText})`,
        tone: 'success',
      });
    } else {
      const tokenText = loot.ancientTokens > 0 ? ` · +${loot.ancientTokens} Kadim Para` : '';
      eventBus.emit('hud:notice', {
        message: `${ev.isElite ? '★ Elit ' : ''}${ev.enemy.name} yenildi (+${loot.xp} XP · +${formatCopperCoins(totalCopperAwarded)}${tokenText}${leveledUpText})`,
        tone: ev.isElite ? 'success' : 'info',
      });
    }

    this.emitCombatChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private checkPlayerDeath(killedBy: string): boolean {
    if (!this.characterStats || this.deathState.isDead || this.godModeEnabled) {
      return false;
    }
    if (this.characterStats.getHp() > 0) {
      return false;
    }
    if (this.playtestPluginEnabled) {
      this.playtestDeathCount += 1;
    }

    const isHardcore = isPermadeathDifficulty(this.activeDifficulty);

    if (isHardcore) {
      const lostAllCopper = this.wallet.copper;
      this.wallet = { copper: 0, ancientTokens: this.wallet.ancientTokens };
      this.deathState = {
        isDead: true,
        lostCopper: lostAllCopper,
        remainingCopper: 0,
        killedBy,
        isHardcore: true,
      };
      this.player?.clearInput();
      this.worldInteraction?.clearInput();
      this.playerCombat?.clearInput();
      this.playerStatuses?.clear();
      this.closeAllModals();

      // Unconditionally clear ALL boss rigs, sprites, hazards, VFX, and boss projectiles on hardcore death
      this.despawnAllBosses('player_dead', 'player_dead');
      if (this.dungeonSystem && this.activeWorld) {
        if (this.dungeonSystem.handlePlayerDeath(this.activeWorld)) {
          this.emitDungeonChanged();
        }
      }

      const doomedSlotId = this.activeSlotId;
      this.activeSlotId = '';
      this.autoSaveState = createInitialAutoSaveState(this.time.now);
      gameManager.setState('HARDCORE_DEATH');

      if (doomedSlotId.length > 0) {
        void saveManager
          .deleteWorldSlot(doomedSlotId)
          .then(() => this.publishWorldList())
          .catch((err: unknown) => {
            ErrorLogger.capture('GameScene.hardcoreDeleteSlot', err);
          });
      }

      eventBus.emit('PLAYER_DIED', {
        killedBy,
        lostCopper: lostAllCopper,
        remainingCopper: 0,
      });
      eventBus.emit('hud:notice', {
        message: `HARDCORE SONU! ${this.activeWorldName} kaydı kalıcı olarak silindi.`,
        tone: 'error',
      });
      this.emitCombatChanged();
      this.emitSnapshot(this.time.now, true);
      return true;
    }

    const penalty = applyNormalDeathPenalty(this.wallet);
    this.wallet = penalty.nextWallet;
    if (this.player) {
      const deathTile = this.getPlayerCenterTile();
      this.lastDeathPos = {
        x: deathTile.x,
        y: deathTile.y,
        day: gameManager.getGameTime().day,
      };
    }
    this.deathState = {
      isDead: true,
      lostCopper: penalty.lostCopper,
      remainingCopper: this.wallet.copper,
      killedBy,
      isHardcore: false,
    };

    this.player?.clearInput();
    this.worldInteraction?.clearInput();
    this.playerCombat?.clearInput();
    this.playerStatuses?.clear();
    this.closeAllModals();

    // Unconditionally clear ALL boss rigs, sprites, hazards, VFX, and boss projectiles on player death
    this.despawnAllBosses('player_dead', 'player_dead');
    if (this.dungeonSystem && this.activeWorld) {
      if (this.dungeonSystem.handlePlayerDeath(this.activeWorld)) {
        this.emitDungeonChanged();
      }
    }

    eventBus.emit('PLAYER_DIED', {
      killedBy,
      lostCopper: penalty.lostCopper,
      remainingCopper: this.wallet.copper,
    });
    this.emitCombatChanged();
    this.emitSnapshot(this.time.now, true);
    return true;
  }

  /**
   * Central v4.7.4 ghost-boss eradication gate: unconditionally destroys every active boss
   * container, wing/limb sprite, segment chain, arena hazard, VFX layer, and boss projectile.
   */
  private despawnAllBosses(
    trigger: 'player_dead' | 'player_respawn' | 'out_of_range' | 'pt_clear' | 'world_reset',
    bossSystemReason: 'player_dead' | 'out_of_range' | 'world_reset'
  ): void {
    this.bossEntity?.despawn(trigger);
    this.bossEntity?.ensureCleanedWhenInactive();
    this.projectilePool?.clearEnemyProjectiles();
    this.bossSystem?.despawnActiveBoss(bossSystemReason);
    this.emitBossChanged();
  }

  private handlePlayerRespawn(): void {
    if (!this.deathState.isDead || this.deathState.isHardcore || gameManager.isHardcoreDeath()) {
      return;
    }
    // Secondary guarantee on respawn: zero ghost boss sprites, wings, hazards, or projectiles remain
    this.despawnAllBosses('player_respawn', 'player_dead');

    let respawnX = this.spawnPixelX;
    let respawnY = this.spawnPixelY;
    let usedBed = false;

    if (this.respawnTile && this.activeWorld) {
      if (this.activeWorld.getFg(this.respawnTile.x, this.respawnTile.y) === BLOCK_ID.WOODEN_BED) {
        const bedPos = getSpawnPixelPosition(this.respawnTile);
        respawnX = bedPos.x;
        respawnY = bedPos.y;
        usedBed = true;
      } else {
        this.respawnTile = null;
        this.emitLifeSystemsChanged();
      }
    }

    if (this.player) {
      this.player.reset(respawnX, respawnY);
    }
    const cam = this.cameras.main;
    cam.centerOn(respawnX + 6, respawnY - 24);
    this.chunkPool?.primeVisible(cam);
    this.characterStats?.restoreFull();
    this.playerStatuses?.clear();
    this.spellSystem?.resetCooldowns();
    this.breathMs = 10_000;
    this.isPlayerSubmerged = false;
    this.drowningTickAccumMs = 0;
    this.lavaHazardTickAccumMs = 0;
    this.lastEmittedBreathPct = 100;
    this.playerHurtIframeMs = 2000;
    this.deathState = {
      isDead: false,
      lostCopper: 0,
      remainingCopper: this.wallet.copper,
      killedBy: '',
    };
    this.emitCombatChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: usedBed
        ? 'Ahşap Yatağında yeniden doğdun (2 sn koruma).'
        : 'Başlangıç noktasında yeniden doğdun (2 sn koruma).',
      tone: 'success',
    });
  }

  private handleConsumePotion(itemId: string): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      this.isInventoryOpen ||
      this.isCraftingOpen ||
      this.isMapOpen ||
      this.isEnchantOpen ||
      this.isPlayerShopOpen ||
      this.isForgeOpen ||
      !this.inventorySystem ||
      !this.characterStats ||
      !this.spellSystem ||
      !this.player ||
      !this.playerCombat
    ) {
      return;
    }

    const itemDef = getItemById(itemId);
    if (itemId === 'echo_resonator' || itemDef?.summonBossId) {
      this.handleUseBossSummonItem(itemId);
      return;
    }

    // v3.5.0 Dynamic World Event Summon Consumables (Blood Moon Sigil, Invasion Banner, Meteor Caller)
    if (itemDef?.eventSummonKind) {
      this.handleUseWorldEventSummonItem(itemId, itemDef.eventSummonKind);
      return;
    }

    if (itemId === 'elixir_of_renewal') {
      const selected = this.inventorySystem.getSelectedSlot();
      if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      this.characterStats.heal(85);
      this.characterStats.restoreMana(70);
      soundEngine.playSfx('pickup');
      const body = this.player.getBody();
      this.particlePool?.emitCelebration(body.x + body.width / 2, body.y + body.height / 2, 0x38bdf8, 12);
      this.playerCombat.showPlayerFloatingText(this.player, '+85 HP · +70 MP', '#67e8f9');
      this.player.triggerFlash(0x38bdf8, 160);
      eventBus.emit('hud:notice', {
        message: 'Yenilenme İksiri içildi (+85 Can, +70 Mana)!',
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      return;
    }

    if (itemId === 'water_breathing_potion') {
      const selected = this.inventorySystem.getSelectedSlot();
      if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      this.waterBreathingRemainingMs = 60_000;
      this.breathMs = 10_000;
      this.drowningTickAccumMs = 0;
      this.lastEmittedBreathPct = 100;
      this.lastEmittedWaterBreathingSec = 60;
      soundEngine.playSfx('spell_cast');
      this.playerCombat.showPlayerFloatingText(this.player, 'SU ALTI NEFES 60s', '#22d3ee');
      this.player.triggerFlash(0x22d3ee, 160);
      eventBus.emit('hud:notice', {
        message: 'Su Altı Nefes İksiri içildi — 60 sn boyunca nefes tükenmez!',
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      return;
    }

    if (itemDef?.isFishingBait) {
      eventBus.emit('hud:notice', {
        message: 'Balık Yemi, olta attığında envanterden otomatik 1 adet kullanılır.',
        tone: 'info',
      });
      return;
    }

    if (isFishingCrateItemId(itemId)) {
      const selected = this.inventorySystem.getSelectedSlot();
      if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      this.openFishingCrateRewards(itemId);
      return;
    }

    if (isBiomePotionId(itemId)) {
      const selected = this.inventorySystem.getSelectedSlot();
      if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      const potDef = BIOME_POTION_DEFINITIONS[itemId];
      const buff = createBiomePotionActiveBuff(itemId);
      this.activeFoodBuffs = upsertActiveFoodBuff(this.activeFoodBuffs, buff);
      this.activeMealBuff = aggregateActiveFoodBuffs(this.activeFoodBuffs);
      this.characterStats.setActiveMealBuff(
        this.activeMealBuff,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(this.player, `🧪 ${potDef.name}`, potDef.accentHex);
      this.player.triggerFlash(0x38bdf8, 150);
      eventBus.emit('hud:notice', {
        message: `${potDef.name} içildi: ${potDef.summaryText} (${potDef.durationSec} sn)`,
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      this.emitLifeSystemsChanged();
      return;
    }

    if (itemDef?.isMeal) {
      const selected = this.inventorySystem.getSelectedSlot();
      if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      const cookingLevel = this.professionMastery?.getLevel('cooking') ?? 1;
      const mealResult = applyMealBuff(itemDef, cookingLevel);
      if (!mealResult) {
        return;
      }
      if (mealResult.healHp > 0) {
        this.characterStats.heal(mealResult.healHp);
      }
      this.activeFoodBuffs = upsertActiveFoodBuff(this.activeFoodBuffs, mealResult.buff);
      this.activeMealBuff = aggregateActiveFoodBuffs(this.activeFoodBuffs);
      this.characterStats.setActiveMealBuff(
        this.activeMealBuff,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(
        this.player,
        `+${mealResult.healHp} HP · ${mealResult.buff.name}`,
        '#fbbf24'
      );
      this.player.triggerFlash(0xf59e0b, 150);
      const durationSec = Math.round(mealResult.buff.durationMs / 1000);
      eventBus.emit('hud:notice', {
        message: `Yemek yendi: ${mealResult.buff.name} (+${mealResult.healHp} Can · ${durationSec} sn etki)`,
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      this.emitLifeSystemsChanged();
      return;
    }

    if (this.craftingSystem) {
      const tomeCheck = inspectRecipeTome(itemId, (rid) =>
        this.craftingSystem ? this.craftingSystem.isRecipeUnlocked(rid) : false
      );
      if (tomeCheck.isTome) {
        if (tomeCheck.newlyUnlockableIds.length === 0) {
          eventBus.emit('hud:notice', {
            message: 'Bu tarif kitabındaki tüm tarifler zaten öğrenilmiş!',
            tone: 'warning',
          });
          return;
        }
        const selected = this.inventorySystem.getSelectedSlot();
        if (!selected || selected.itemId !== itemId || !this.inventorySystem.consumeSelectedItem(1)) {
          return;
        }
        const unlockedNames: string[] = [];
        for (const rid of tomeCheck.newlyUnlockableIds) {
          if (this.craftingSystem.unlockRecipe(rid)) {
            const recipe = this.craftingSystem
              .getSnapshot(this.inventorySystem, this.nearbyStations)
              .recipes.find((r) => r.recipe.id === rid);
            const outItem = recipe ? getItemById(recipe.recipe.outputItemId) : undefined;
            unlockedNames.push(outItem?.name ?? rid);
          }
        }
        this.playerCombat.showPlayerFloatingText(this.player, 'TARİF ÖĞRENİLDİ!', '#c084fc');
        this.player.triggerFlash(0xc084fc, 160);
        eventBus.emit('hud:notice', {
          message: `Keşif Tarifi Öğrenildi: ${unlockedNames.join(', ')}!`,
          tone: 'success',
        });
        this.emitInventoryChanged();
        this.emitCraftingChanged();
        return;
      }
    }

    if (!isSupportedPotionItemId(itemId)) {
      return;
    }

    const selected = this.inventorySystem.getSelectedSlot();
    if (!selected || selected.itemId !== itemId) {
      return;
    }

    if (!this.inventorySystem.consumeSelectedItem(1)) {
      return;
    }

    const result = this.spellSystem.applyPotionEffect(itemId, this.characterStats);
    if (!result.consumed) {
      return;
    }

    this.playerCombat.showPlayerFloatingText(this.player, result.label, result.colorHex);
    this.player.triggerFlash(
      itemId === 'health_potion'
        ? 0x4ade80
        : itemId === 'mana_potion'
          ? 0x60a5fa
          : 0xfb923c,
      140
    );
    eventBus.emit('hud:notice', {
      message: `İksir içildi: ${result.label}`,
      tone: 'success',
    });
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
  }

  private handleLinkedChestBind(x: number, y: number): void {
    if (!gameManager.isPlaying() || !this.inventorySystem || !this.chestSystem || !this.activeWorld) {
      return;
    }
    if (this.activeWorld.getFg(x, y) !== BLOCK_ID.WOODEN_CHEST) {
      eventBus.emit('hud:notice', {
        message: 'Boyutsal Kese yalnızca yerleştirilmiş bir sandığa bağlanabilir.',
        tone: 'warning',
      });
      return;
    }
    this.chestSystem.createChest(x, y);
    this.inventorySystem.setLinkedChestPos({ x, y });
    this.achievementStats = {
      ...this.achievementStats,
      dimensionalLinkCreated: true,
    };
    this.evaluateAndBroadcastAchievements(this.time.now, false);
    soundEngine.playSfx('spell_cast');
    if (this.player) {
      this.player.triggerFlash(0xa855f7, 180);
      this.playerCombat?.showPlayerFloatingText(this.player, '✦ SANDIK BAĞLANDI', '#d8b4fe');
    }
    this.emitInventoryChanged();
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `🔮 Boyutsal Kese (${x}, ${y}) konumundaki sandığa bağlandı!`,
      tone: 'success',
    });
  }

  private handleLinkedChestOpen(): void {
    if (!gameManager.isPlaying() || !this.inventorySystem || !this.chestSystem || !this.activeWorld) {
      return;
    }
    const resolution = resolveLinkedChest(
      this.inventorySystem.getLinkedChestPos(),
      (x, y) => this.chestSystem?.getChestAt(x, y) ?? null,
      (x, y) => this.activeWorld?.getFg(x, y) === BLOCK_ID.WOODEN_CHEST
    );
    if (resolution.ok && resolution.chest) {
      soundEngine.playSfx('spell_cast');
      this.setInventoryModalOpen(true, resolution.chest.key);
      eventBus.emit('hud:notice', {
        message: `🔮 Bağlı Sandık (${resolution.chest.x}, ${resolution.chest.y}) uzaktan açıldı.`,
        tone: 'info',
      });
      return;
    }
    if (resolution.shouldClearLink) {
      this.inventorySystem.setLinkedChestPos(null);
      this.emitInventoryChanged();
      this.markWorldDirty();
    }
    soundEngine.playSfx('ui_click');
    eventBus.emit('hud:notice', {
      message: resolution.message ?? 'Henüz bir sandığa bağlanmadı. Bir sandığa sağ tıklayarak bağla.',
      tone: 'warning',
    });
  }

  private handleUseInventorySlot(container: 'hotbar' | 'main', index: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.inventorySystem ||
      !this.characterStats ||
      !this.spellSystem ||
      !this.player ||
      !this.playerCombat
    ) {
      return;
    }

    const slot =
      container === 'hotbar'
        ? this.inventorySystem.getSlot(index)
        : this.inventorySystem.getMainSlot(index);
    if (!slot || slot.count <= 0) {
      return;
    }

    const itemDef = getItemById(slot.itemId);
    if (!itemDef) {
      return;
    }

    const consumeOne = (): boolean => {
      const current =
        container === 'hotbar'
          ? this.inventorySystem?.getSlot(index)
          : this.inventorySystem?.getMainSlot(index);
      if (!current || current.itemId !== slot.itemId || current.count < 1) {
        return false;
      }
      const nextSlot = current.count > 1 ? { ...current, count: current.count - 1 } : null;
      return container === 'hotbar'
        ? Boolean(this.inventorySystem?.setHotbarSlot(index, nextSlot))
        : Boolean(this.inventorySystem?.setMainSlot(index, nextSlot));
    };

    if (itemDef.storageRole === 'linked_chest') {
      this.handleLinkedChestOpen();
      return;
    }

    if (slot.itemId === 'elixir_of_renewal') {
      if (!consumeOne()) return;
      this.characterStats.heal(85);
      this.characterStats.restoreMana(70);
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(this.player, '+85 HP · +70 MP', '#67e8f9');
      this.player.triggerFlash(0x38bdf8, 160);
      eventBus.emit('hud:notice', {
        message: 'Yenilenme İksiri içildi (+85 Can, +70 Mana)!',
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      return;
    }

    if (slot.itemId === 'water_breathing_potion') {
      if (!consumeOne()) return;
      this.waterBreathingRemainingMs = 60_000;
      this.breathMs = 10_000;
      this.drowningTickAccumMs = 0;
      this.lastEmittedBreathPct = 100;
      this.lastEmittedWaterBreathingSec = 60;
      soundEngine.playSfx('spell_cast');
      this.playerCombat.showPlayerFloatingText(this.player, 'SU ALTI NEFES 60s', '#22d3ee');
      this.player.triggerFlash(0x22d3ee, 160);
      eventBus.emit('hud:notice', {
        message: 'Su Altı Nefes İksiri içildi — 60 sn boyunca nefes tükenmez!',
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      return;
    }

    if (isFishingCrateItemId(slot.itemId)) {
      if (!consumeOne()) return;
      this.openFishingCrateRewards(slot.itemId);
      return;
    }

    if (itemDef.isMeal) {
      if (!consumeOne()) return;
      const cookingLevel = this.professionMastery?.getLevel('cooking') ?? 1;
      const mealResult = applyMealBuff(itemDef, cookingLevel);
      if (!mealResult) return;
      if (mealResult.healHp > 0) {
        this.characterStats.heal(mealResult.healHp);
      }
      this.activeFoodBuffs = upsertActiveFoodBuff(this.activeFoodBuffs, mealResult.buff);
      this.activeMealBuff = aggregateActiveFoodBuffs(this.activeFoodBuffs);
      this.characterStats.setActiveMealBuff(
        this.activeMealBuff,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(
        this.player,
        `+${mealResult.healHp} HP · ${mealResult.buff.name}`,
        '#fbbf24'
      );
      this.player.triggerFlash(0xf59e0b, 150);
      eventBus.emit('hud:notice', {
        message: `Yemek yendi: ${mealResult.buff.name} (+${mealResult.healHp} Can)!`,
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      this.emitLifeSystemsChanged();
      return;
    }

    if (isBiomePotionId(slot.itemId)) {
      if (!consumeOne()) return;
      const potDef = BIOME_POTION_DEFINITIONS[slot.itemId];
      const buff = createBiomePotionActiveBuff(slot.itemId);
      this.activeFoodBuffs = upsertActiveFoodBuff(this.activeFoodBuffs, buff);
      this.activeMealBuff = aggregateActiveFoodBuffs(this.activeFoodBuffs);
      this.characterStats.setActiveMealBuff(
        this.activeMealBuff,
        this.inventorySystem.getFullSnapshot(null).equipment
      );
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(this.player, `🧪 ${potDef.name}`, potDef.accentHex);
      this.player.triggerFlash(0x38bdf8, 150);
      eventBus.emit('hud:notice', {
        message: `${potDef.name} içildi: ${potDef.summaryText} (${potDef.durationSec} sn)`,
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
      this.emitLifeSystemsChanged();
      return;
    }

    if (isSupportedPotionItemId(slot.itemId)) {
      if (!consumeOne()) return;
      const result = this.spellSystem.applyPotionEffect(slot.itemId, this.characterStats);
      if (!result.consumed) return;
      soundEngine.playSfx('pickup');
      this.playerCombat.showPlayerFloatingText(this.player, result.label, result.colorHex);
      this.player.triggerFlash(
        slot.itemId === 'health_potion'
          ? 0x4ade80
          : slot.itemId === 'mana_potion'
            ? 0x60a5fa
            : 0xfb923c,
        140
      );
      eventBus.emit('hud:notice', {
        message: `İksir içildi: ${result.label}`,
        tone: 'success',
      });
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitCombatChanged();
    }
  }

  private applyDevStatusToPlayer(statusId: StatusEffectId): void {
    if (!this.playerStatuses || !this.player || !this.playerCombat) {
      return;
    }

    const meta = STATUS_EFFECT_META[statusId];
    if (statusId === 'knockback') {
      const dir = this.player.getBody().facing === 'left' ? 1 : -1;
      this.player.applyKnockback(dir * 190, -135);
      this.playerStatuses.apply({ id: 'knockback', durationMs: 500, power: 1 });
    } else if (statusId === 'burning') {
      this.playerStatuses.apply({ id: 'burning', durationMs: 4000, power: 5, sourceId: 'devtools' });
      this.spellSystem?.notifyCombatActivity();
    } else if (statusId === 'poisoned') {
      this.playerStatuses.apply({ id: 'poisoned', durationMs: 4000, power: 4, sourceId: 'devtools' });
      this.spellSystem?.notifyCombatActivity();
    } else if (statusId === 'slow') {
      this.playerStatuses.apply({ id: 'slow', durationMs: 4000, power: 35, sourceId: 'devtools' });
      this.spellSystem?.notifyCombatActivity();
    } else if (statusId === 'wet') {
      this.playerStatuses.apply({ id: 'wet', durationMs: 4000, power: 15, sourceId: 'devtools' });
    } else if (statusId === 'stunned') {
      this.playerStatuses.apply({ id: 'stunned', durationMs: 1500, power: 1, sourceId: 'devtools' });
      this.spellSystem?.notifyCombatActivity();
    } else if (statusId === 'shielded') {
      this.playerStatuses.apply({ id: 'shielded', durationMs: 5000, power: 35, sourceId: 'devtools' });
    }

    this.playerCombat.showPlayerFloatingText(this.player, meta.label, meta.colorHex);
    this.player.triggerFlash(meta.colorNumber, 140);
    eventBus.emit('hud:notice', {
      message: `Oyuncuya durum uygulandı: ${meta.label}`,
      tone: meta.isDebuff ? 'warning' : 'success',
    });
    this.emitCombatChanged();
  }

  private resolvePlayerStatusTint(): number | null {
    if (!this.playerStatuses) {
      return null;
    }
    if (this.playerStatuses.isFrozen()) {
      return 0x7dd3fc;
    }
    if (this.playerStatuses.isStunned()) {
      return 0xfef08a;
    }
    if (this.playerStatuses.has('chilled')) {
      return 0xbae6fd;
    }
    if (this.playerStatuses.has('burning')) {
      return 0xfdba74;
    }
    if (this.playerStatuses.has('poisoned')) {
      return 0x86efac;
    }
    if (this.playerStatuses.has('slow') || this.playerStatuses.has('wet')) {
      return 0x93c5fd;
    }
    return null;
  }

  private computeEffectiveZoom(baseZoom: number, viewportWidth: number, viewportHeight: number): number {
    const poolCapacity = this.chunkPool?.getMetrics().poolSize ?? 30;
    const minSafeZoom = computeMinSafeZoomForPool(
      viewportWidth,
      viewportHeight,
      poolCapacity,
      DEFAULT_CHUNK_MARGIN,
      CHUNK_PIXEL_SIZE,
      MIN_CAMERA_ZOOM
    );
    let clamped = Math.max(minSafeZoom, baseZoom);
    // On short mobile landscape screens (<500px tall), cap zoom so the player retains a comfortable vertical view.
    if (viewportHeight < 500 || viewportWidth < 600) {
      clamped = Math.min(clamped, 2.0);
    }
    return clamped;
  }

  private applyCameraZoom(zoom: number): void {
    this.currentZoom = zoom;
    const cam = this.cameras.main;
    const effectiveZoom = this.computeEffectiveZoom(this.currentZoom, cam.width, cam.height);
    cam.setZoom(effectiveZoom);
    cam.setRoundPixels(true);
    this.resizeBackdrop(cam.width, cam.height);
    this.chunkPool?.primeVisible(cam);
    this.emitSnapshot(this.time.now, true);
  }

  private resizeBackdrop(width: number, height: number): void {
    const activeZoom = Math.max(0.5, this.cameras.main.zoom || this.currentZoom);
    this.parallaxBg?.resize(width, height, activeZoom);
    this.updateParallax(0);
  }

  private updateParallax(dtSec: number = 0): void {
    if (!this.parallaxBg) {
      return;
    }
    const cam = this.cameras.main;
    const time = gameManager.getGameTime();
    const biomeId = this.getCurrentPlayerBiomeId();
    const layer = this.getCurrentPlayerLayer();
    const tileY = this.player
      ? Math.floor((this.player.getBody().y + this.player.getBody().height * 0.5) / TILE_SIZE)
      : 0;
    const worldHeight = this.activeWorld?.height ?? 500;
    const surfaceEndWorldY = this.activeWorld
      ? this.activeWorld.getLayerBounds().surface.endY * TILE_SIZE
      : this.horizonY + 120;
    let localSurfaceWorldY = this.horizonY;
    if (this.activeWorld) {
      const bounds = this.activeWorld.getLayerBounds().surface;
      const sampleX = Math.max(
        2,
        Math.min(this.activeWorld.width - 3, Math.floor(cam.worldView.centerX / TILE_SIZE))
      );
      for (let sy = bounds.startY; sy <= bounds.endY; sy += 1) {
        const fg = this.activeWorld.getFg(sampleX, sy);
        if (fg === BLOCK_ID.AIR || isSurfaceFloraBlock(fg) || fg === BLOCK_ID.CLOUD_BLOCK) {
          continue;
        }
        if (isBlockSolid(fg) || fg === BLOCK_ID.WATER || fg === BLOCK_ID.LAVA) {
          localSurfaceWorldY = sy * TILE_SIZE;
          break;
        }
      }
    }
    const sheltered = this.isPlayerUndergroundOrSheltered();
    const activeMajorEvent = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const v350ActiveEvent = this.worldEventSystem?.getWorldEventState().activeEvent ?? 'none';
    const activeMajorEventId =
      !sheltered &&
      activeMajorEvent &&
      (activeMajorEvent.phase === 'warning' || activeMajorEvent.phase === 'active')
        ? activeMajorEvent.eventId
        : !sheltered && v350ActiveEvent === 'blood_moon'
          ? 'blood_night'
          : null;
    const weatherType: WeatherType = sheltered
      ? 'clear'
      : (this.weatherSystem?.getEffectiveWeather(activeMajorEventId, layer, biomeId) ?? 'clear');

    this.parallaxBg.update({
      dtSec,
      scrollX: cam.scrollX,
      centerWorldY: cam.worldView.centerY,
      horizonY: this.horizonY,
      localSurfaceWorldY,
      minuteOfDay: time.minuteOfDay,
      targetBiomeId: biomeId,
      layer,
      playerTileY: tileY,
      worldHeight,
      weatherType,
      activeMajorEventId,
      surfaceEndWorldY,
    });
  }

  private emitSnapshot(nowMs: number, force: boolean): void {
    if (!this.player) {
      return;
    }
    if (!this.snapshotThrottler.shouldEmit(nowMs, force)) {
      return;
    }

    if (!force && this.lastSnapshotEmitTimeMs !== null) {
      const elapsedMs = nowMs - this.lastSnapshotEmitTimeMs;
      if (elapsedMs > 0) {
        const instantHz = Math.min(1000 / UI_SNAPSHOT_MIN_INTERVAL_MS, 1000 / elapsedMs);
        this.measuredSnapshotRateHz = Math.round(instantHz * 10) / 10;
      }
    }

    const body = this.player.getBody();
    const centerX = body.x + body.width / 2;
    const feetY = body.y + body.height;
    const tileX = Math.floor(centerX / TILE_SIZE);
    const tileY = Math.floor(feetY / TILE_SIZE);
    const worldLayer: WorldLayer = this.activeWorld
      ? this.activeWorld.getLayerAtY(tileY)
      : 'surface';

    let biomeId: BiomeId = 'starter_forest';
    let dominantElement: PlayableElementId = 'earth';
    if (this.activeWorld) {
      const clampedX = Math.max(0, Math.min(this.activeWorld.width - 1, tileX));
      const clampedY = Math.max(0, Math.min(this.activeWorld.height - 1, tileY));
      const biomeDef = getBiomeByNumericId(this.activeWorld.getBiomeId(clampedX, clampedY));
      biomeId = biomeDef.id;
      dominantElement = biomeDef.dominantElement;
      this.discoveredBiomes.add(biomeId);
    }

    const loopFps = this.game.loop.actualFps;
    const derivedFps = this.emaFrameTimeMs > 0 ? 1000 / this.emaFrameTimeMs : 60;
    const fps = Math.round(Number.isFinite(loopFps) && loopFps > 0 ? loopFps : derivedFps);
    const frameTimeMs = Math.round(this.emaFrameTimeMs * 10) / 10;
    const chunkMetrics = this.chunkPool ? this.chunkPool.getMetrics() : EMPTY_CHUNK_METRICS;
    const lightingTimeMs = this.activeWorldResult?.metadata.lightingTimeMs ?? 0;
    const interactionTelemetry = this.worldInteraction?.getTelemetry();

    const currentGameState = gameManager.getState();
    const currentGameTime = gameManager.getGameTime();
    const activeMajorEvent = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeMajorEventId =
      activeMajorEvent &&
      (activeMajorEvent.phase === 'warning' || activeMajorEvent.phase === 'active')
        ? activeMajorEvent.eventId
        : null;

    const naturalWeather: WeatherType = this.weatherSystem?.getNaturalWeather() ?? 'clear';
    const effectiveWeather: WeatherType =
      this.weatherSystem?.getEffectiveWeather(activeMajorEventId, worldLayer, biomeId) ?? 'clear';

    const v350WorldEventState =
      this.worldEventSystem?.getWorldEventState() ?? createDefaultWorldEventState();
    const hasV350Event = v350WorldEventState.activeEvent !== 'none';

    soundEngine.updateContext(
      {
        gameState: currentGameState,
        isBossActive: this.bossSystem?.isBossActive() ?? false,
        activeMajorEventId,
        hasV350Event,
        isNight: currentGameTime.isNight,
        layer: worldLayer,
      },
      {
        gameState: currentGameState,
        biomeId,
        layer: worldLayer,
        activeMajorEventId,
        weatherType: effectiveWeather,
      }
    );

    if (currentGameState === 'PLAYING' && nowMs - this.lastAchievementEvalMs >= 1000) {
      this.evaluateAndBroadcastAchievements(nowMs, false);
    }
    this.tickAchievementToast(nowMs);

    const snapshot: UISnapshot = {
      state: currentGameState,
      playerX: Math.round(centerX),
      playerY: Math.round(feetY),
      tileX,
      tileY,
      worldLayer,
      biomeId,
      dominantElement,
      velocityX: Math.round(body.vx),
      velocityY: Math.round(body.vy),
      grounded: body.grounded,
      facing: body.facing,
      fps,
      frameTimeMs,
      snapshotRateHz: this.measuredSnapshotRateHz,
      cameraZoom: this.currentZoom,
      lightingTimeMs,
      lastLocalLightingMs: interactionTelemetry?.lastLocalLightingMs ?? 0,
      modifiedBlocksCount: interactionTelemetry?.modifiedBlocksCount ?? 0,
      modifiedChunksCount: this.deltaTracker?.getModifiedChunkCount() ?? 0,
      lastSaveSizeKB: Math.round((this.lastSaveSizeBytes / 1024) * 10) / 10,
      storagePersistStatus: this.storagePersistStatus,
      activeDroppedItems: this.droppedItemPool?.getActiveCount() ?? 0,
      droppedItemPoolCapacity: this.droppedItemPool?.getCapacity() ?? DROPPED_ITEM_POOL_CAPACITY,
      activeProjectiles: this.projectilePool?.getActiveCount() ?? 0,
      projectilePoolCapacity: this.projectilePool?.getCapacity() ?? PROJECTILE_POOL_CAPACITY,
      activeEnemies: this.enemyPool?.getActiveCount() ?? 0,
      enemyPoolCapacity: this.enemyPool?.getCapacity() ?? ENEMY_POOL_CAPACITY,
      activeNpcs: this.npcPool?.getActiveCount() ?? 0,
      npcPoolCapacity: this.npcPool?.getCapacity() ?? NPC_POOL_CAPACITY,
      activeAnimals: this.animalPool?.getActiveCount() ?? 0,
      animalPoolCapacity: this.animalPool?.getCapacity() ?? ANIMAL_POOL_CAPACITY,
      spawnMode: currentGameTime.isNight ? 'night' : 'day',
      activeBossName: this.bossSystem?.getActiveBoss()?.name ?? null,
      activeBossPhase: this.bossSystem?.isBossActive()
        ? (this.bossSystem.getActivePhaseNumber())
        : 0,
      defeatedBossCount: this.bossSystem?.getDefeatedBossIds().length ?? 0,
      activeQuestsCount: this.questSystem?.getSnapshot().activeCount ?? 0,
      completedQuestsCount: this.questSystem?.getSnapshot().completedCount ?? 0,
      activeMajorEventName:
        this.worldEventSystem?.getActiveDisplayName(
          this.worldEventSystem.getSnapshot().activeMajor
        ) ?? null,
      activeMinorEventName:
        this.worldEventSystem?.getActiveDisplayName(
          this.worldEventSystem.getSnapshot().activeMinor
        ) ?? null,
      gameTime: currentGameTime,
      chunkMetrics,
      worldName: this.activeWorldName,
      slotId: this.activeSlotId,
      difficulty: this.activeDifficulty,
      autoSave: toAutoSaveSnapshot(this.autoSaveState),
      defeatedEchoCount: this.bossSystem?.getDefeatedEchoCount() ?? 0,
      collectionPercent: this.collectionSystem?.getSnapshot().overallPercent ?? 0,
      pedestalCount: this.museumSystem?.getCounts().total ?? 0,
      activeTitleName: this.collectionSystem?.getSnapshot().activeTitleName ?? null,
      activeTitleColor: this.collectionSystem?.getSnapshot().activeTitleColor ?? null,
      activeParticles: this.particlePool?.getActiveCount() ?? 0,
      particlePoolCapacity: this.particlePool?.getCapacity() ?? PARTICLE_POOL_CAPACITY,
      ambientAtmosphereActive:
        this.currentGraphicsQuality !== 'performance' &&
        (this.particlePool?.getActiveCount() ?? 0) < 60,
      activeCombatVfx: this.combatVfxPool?.getActiveCount() ?? 0,
      combatVfxPoolCapacity: this.combatVfxPool?.getCapacity() ?? COMBAT_VFX_POOL_CAPACITY,
      unlockedSpellCount: this.spellSystem?.getUnlockedSpellCount() ?? 4,
      totalElementReactions: this.totalElementReactions,
      activeLiquidQueueSize: this.liquidSystem?.getActiveQueueSize() ?? 0,
      breathPercent: Math.round((this.breathMs / 10_000) * 100),
      isSubmerged: this.isPlayerSubmerged,
      waterBreathingRemainingMs: Math.round(this.waterBreathingRemainingMs),
      housedNpcCount: this.npcSystem?.getHousedCount() ?? 0,
      totalNpcCount: 7,
      settlementTierLabel: this.getCurrentSettlementTierLabel(),
      graphicsQuality: this.currentGraphicsQuality,
      playerShopVaultCopper: this.playerShopSystem?.getState().vaultCopper ?? 0,
      playerShopListingCount: this.playerShopSystem?.getState().listings.length ?? 0,
      audioStatus: soundEngine.getStatus(),
      activeMusicTrack: soundEngine.getActiveMusicTrack(),
      activeAmbientTrack: soundEngine.getActiveAmbientTrack(),
      naturalWeather,
      effectiveWeather,
      playerAnimFrame: this.player.getAnimTelemetry(),
      parallaxBiomeSummary: this.parallaxBg?.getBiomeBlendSummary() ?? `${biomeId} %100`,
      wiredTileCount: this.wiringSystem?.getWiredTileCount() ?? 0,
      activeTimerCount: this.wiringSystem?.getActiveTimerCount() ?? 0,
      wireViewEnabled: this.wireViewEnabled,
      smartCursorEnabled: this.smartCursorEnabled,
      accessoryAbilities: this.activeAccessoryAbilities,
      companion: this.inventorySystem
        ? buildCompanionHudSummary(
            this.inventorySystem.getFullSnapshot(null).equipment,
            this.isMounted,
            this.player.getMountFlightFuelSec()
          )
        : createEmptyCompanionHudSummary(),
      activeMinions: this.minionPool?.getActiveCount() ?? 0,
      minionPoolCapacity: this.minionPool?.getCapacity() ?? MINION_POOL_CAPACITY,
      tutorial: this.tutorialState,
      worldEventState: v350WorldEventState,
      activeTurretCount: this.turretRuntimeMap.size,
      displayStandCount: this.displayStandMap.size,
      lastDeathPos: this.lastDeathPos,
      worldSeed: this.activeWorldResult?.metadata.seed ?? DEFAULT_WORLD_SEED,
      achievements: {
        ...this.achievementsState,
        stats: { ...this.achievementStats },
      },
      achievementToast: this.activeAchievementToast,
      biomeEnvironmentBadge: this.resolveActiveBiomeEnvironment().biomeEnv.badge,
      dungeonVersion: gameManager.getActiveDungeonVersion(),
      worldGenVersion: this.activeWorldResult?.metadata.worldGenVersion ?? WORLD_GEN_VERSION,
      undergroundCabinCount: this.activeWorldResult?.undergroundCabins?.length ?? 0,
      outerRealmsUnlocked: this.outerRealmsUnlocked,
      worldPlayableBounds: this.worldPlayableBounds,
      solvedDungeonPuzzleCount: this.dungeonSystem?.getSnapshot().solvedPuzzleCount ?? 0,
      clearedDungeonCount: this.dungeonSystem?.getSnapshot().clearedDungeonCount ?? 0,
      activeDungeonAmbush: this.dungeonSystem?.getActiveAmbushSnapshot() ?? null,
      ...(() => {
        const eventMods = this.worldEventSystem?.getSpawnModifiers();
        const isMajorEvent = Boolean(
          this.worldEventSystem?.getSnapshot().activeMajor !== null || hasV350Event
        );
        const safeZone = computeSafeZoneSuppression({
          tileX,
          tileY,
          spawnTile: this.activeWorldResult?.spawnTile ?? null,
          npcHomes: this.npcSystem?.getHousedHomePoints() ?? [],
          isNight: currentGameTime.isNight,
          isWorldEventActive: isMajorEvent,
        });
        const ctxMax = getContextMaxActiveEnemies({
          biomeId,
          layer: worldLayer,
          isNight: currentGameTime.isNight,
          isDungeon: Boolean(this.dungeonSystem?.getActiveAmbushSnapshot()),
          eventModifiers: eventMods,
        });
        const effMax =
          safeZone.maxActiveCap !== null ? Math.min(ctxMax, safeZone.maxActiveCap) : ctxMax;
        const cooldownMs = Math.max(this.postKillGraceTimerMs, Math.max(0, this.spawnTimerMs));
        return {
          maxActiveEnemies: effMax,
          activeEliteEnemies: this.enemyPool?.getActiveEliteCount() ?? 0,
          spawnCooldownSec: Math.round((cooldownMs / 1000) * 10) / 10,
          inSafeZone: safeZone.isSafeZone,
          safeZoneReason: safeZone.reason,
        };
      })(),
      playtest: this.playtestPluginEnabled
        ? {
            enabled: true,
            noclipEnabled: this.playtestNoclipEnabled,
            godModeEnabled: this.godModeEnabled,
            timeScale: this.playtestTimeScale,
            autoBotEnabled: this.playtestAutoBotEnabled,
            botStatusLabel: this.playtestBotStatusLabel,
            activeTargetName: this.playtestActiveTargetName,
            fps,
            botDps: computePlaytestDps(this.playtestDamageDealt, this.playtestCombatDurationSec),
            damageDealt: Math.round(this.playtestDamageDealt),
            damageTaken: Math.round(this.playtestDamageTaken),
            combatDurationSec: Math.round(this.playtestCombatDurationSec * 10) / 10,
            deathCount: this.playtestDeathCount,
          }
        : null,
    };

    this.lastSnapshotEmitTimeMs = nowMs;
    this.snapshotThrottler.markEmitted(nowMs);
    eventBus.emit('ui:snapshot', snapshot);
  }

  private emitBossChanged(): void {
    const activeBoss = this.bossEntity?.getActiveSnapshot() ?? null;
    this.lastBossHp = activeBoss?.hp ?? -1;
    this.lastBossPhase = activeBoss?.phaseNumber ?? 0;
    this.lastBossTelegraphKey = activeBoss?.activeTelegraph?.attackId ?? '';

    eventBus.emit('boss:changed', {
      activeBoss,
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      worldFlags: this.bossSystem?.getWorldFlags() ?? [],
    });
  }

  private getCurrentPlayerBiomeId(): BiomeId {
    if (!this.activeWorld || !this.player) {
      return 'starter_forest';
    }
    const tile = this.getPlayerCenterTile();
    const clampedX = Math.max(0, Math.min(this.activeWorld.width - 1, tile.x));
    const clampedY = Math.max(0, Math.min(this.activeWorld.height - 1, tile.y));
    return getBiomeByNumericId(this.activeWorld.getBiomeId(clampedX, clampedY)).id;
  }

  private getCurrentPlayerLayer(): WorldLayer {
    if (!this.activeWorld || !this.player) {
      return 'surface';
    }
    const tile = this.getPlayerCenterTile();
    return this.activeWorld.getLayerAtY(tile.y);
  }

  private consumeOneItemFromInventory(itemId: string): boolean {
    if (!this.inventorySystem) {
      return false;
    }
    const selected = this.inventorySystem.getSelectedSlot();
    if (selected && selected.itemId === itemId) {
      return this.inventorySystem.consumeSelectedItem(1);
    }
    for (let i = 0; i < 10; i += 1) {
      const slot = this.inventorySystem.getSlot(i);
      if (slot && slot.itemId === itemId && slot.count > 0) {
        const nextCount = slot.count - 1;
        this.inventorySystem.setHotbarSlot(i, nextCount > 0 ? { ...slot, count: nextCount } : null);
        return true;
      }
    }
    for (let i = 0; i < 30; i += 1) {
      const slot = this.inventorySystem.getMainSlot(i);
      if (slot && slot.itemId === itemId && slot.count > 0) {
        const nextCount = slot.count - 1;
        this.inventorySystem.setMainSlot(i, nextCount > 0 ? { ...slot, count: nextCount } : null);
        return true;
      }
    }
    return false;
  }

  private hasItemInInventory(itemId: string): boolean {
    if (!this.inventorySystem) {
      return false;
    }
    for (let i = 0; i < 10; i += 1) {
      const slot = this.inventorySystem.getSlot(i);
      if (slot && slot.itemId === itemId && slot.count > 0) {
        return true;
      }
    }
    for (let i = 0; i < 30; i += 1) {
      const slot = this.inventorySystem.getMainSlot(i);
      if (slot && slot.itemId === itemId && slot.count > 0) {
        return true;
      }
    }
    return false;
  }

  private handleUseBossSummonItem(itemId: string): void {
    if (
      !this.bossSystem ||
      !this.bossEntity ||
      !this.activeWorld ||
      !this.player ||
      !this.inventorySystem
    ) {
      return;
    }

    const currentBiome = this.getCurrentPlayerBiomeId();
    const currentLayer = this.getCurrentPlayerLayer();

    let boss = getBossBySummonItemId(itemId);
    if (itemId === 'echo_resonator') {
      if (!this.bossSystem.hasAncientEchoesUnlocked()) {
        eventBus.emit('hud:notice', {
          message: 'Kadim Yankılar yalnızca Final Boss yenildikten sonra uyanır!',
          tone: 'warning',
        });
        return;
      }
      const echoBossId = resolveEchoBossForContext(currentBiome, currentLayer);
      if (!echoBossId) {
        eventBus.emit('hud:notice', {
          message:
            'Yankı Rezonatörü yalnızca element biyomlarında (Ateş, Su, Toprak, Hava) veya derinliklerde çalışır!',
          tone: 'warning',
        });
        return;
      }
      boss = getBossById(echoBossId);
    }

    if (!boss) {
      return;
    }

    const selected = this.inventorySystem.getSelectedSlot();
    const hasSeal = selected !== null && selected.itemId === itemId && selected.count > 0;
    const playerTile = this.getPlayerCenterTile();
    const facing: 1 | -1 = this.player.getBody().facing === 'left' ? -1 : 1;
    const spawnTile = findSafeDevSummonTile(
      this.activeWorld,
      playerTile.x,
      playerTile.y,
      facing,
      false,
      10
    );

    const attempt = this.bossSystem.tryBeginSummon(boss.id, {
      currentBiome,
      currentLayer,
      hasSummonItem: hasSeal,
      outerRealmsUnlocked: this.outerRealmsUnlocked,
      tileX: spawnTile.tileX,
      tileY: spawnTile.tileY,
    });

    if (!attempt.ok || !attempt.boss) {
      eventBus.emit('hud:notice', {
        message: attempt.message ?? 'Boss çağrılamadı.',
        tone: 'warning',
      });
      return;
    }

    if (
      boss.summonItemId !== 'ancient_balance_seal' &&
      boss.summonItemId !== 'echo_resonator'
    ) {
      this.inventorySystem.consumeSelectedItem(1);
    }
    this.bossEntity.spawn(attempt.boss, spawnTile.tileX, spawnTile.tileY);
    this.cameras.main.shake(260, 0.007);
    eventBus.emit('hud:notice', {
      message: `${attempt.boss.name} uyandı!`,
      tone: 'warning',
    });
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitBossChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private handlePedestalInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.museumSystem ||
      !this.inventorySystem
    ) {
      return;
    }

    const existing = this.museumSystem.getDisplayedItemAt(tileX, tileY);
    if (existing) {
      const canReceive = this.inventorySystem.canAcceptItem(existing.itemId, 1, existing.rarity);
      const take = this.museumSystem.takeItem(tileX, tileY, canReceive);
      if (!take.ok || !take.removedEntry) {
        eventBus.emit('hud:notice', {
          message: 'Envanter dolu! Sergi standındaki eşya güvenle yerinde kaldı.',
          tone: 'warning',
        });
        return;
      }
      this.inventorySystem.addItem(take.removedEntry.itemId, 1, take.removedEntry.rarity);
      this.rebuildPedestalVisuals();
      this.emitInventoryChanged();
      this.emitCollectionChanged();
      this.markWorldDirty();
      const itemName = getItemById(take.removedEntry.itemId)?.name ?? take.removedEntry.itemId;
      eventBus.emit('hud:notice', {
        message: `Sergi standından alındı: ${itemName}`,
        tone: 'info',
      });
      return;
    }

    const selected = this.inventorySystem.getSelectedSlot();
    if (!selected) {
      eventBus.emit('hud:notice', {
        message: 'Sergi standına yerleştirmek için eline bir eşya veya kupa al.',
        tone: 'info',
      });
      return;
    }

    const placed = this.museumSystem.placeItem(tileX, tileY, selected.itemId, selected.rarity);
    if (!placed.ok || !placed.placedEntry) {
      eventBus.emit('hud:notice', {
        message: 'Bu eşya Müze Sergi Standına yerleştirilemez.',
        tone: 'warning',
      });
      return;
    }

    this.inventorySystem.consumeSelectedItem(1);
    this.collectionSystem?.recordItemId(placed.placedEntry.itemId);
    this.rebuildPedestalVisuals();
    this.emitInventoryChanged();
    this.emitCollectionChanged();
    this.markWorldDirty();
    const itemName = getItemById(placed.placedEntry.itemId)?.name ?? placed.placedEntry.itemId;
    eventBus.emit('hud:notice', {
      message: `Sergileniyor: ${itemName}`,
      tone: 'success',
    });
  }

  private clearPedestalVisuals(): void {
    for (const img of this.pedestalSprites.values()) {
      img.destroy();
    }
    this.pedestalSprites.clear();
    this.pedestalDisplayGfx?.clear();
  }

  private rebuildPedestalVisuals(): void {
    this.clearPedestalVisuals();
    if (!this.museumSystem) {
      return;
    }
    for (const entry of this.museumSystem.getAllOccupiedEntries()) {
      const itemDef = getItemById(entry.itemId);
      if (!itemDef) {
        continue;
      }
      const overrideTex = itemIconOverrideLoader.resolvePhaserOverrideTexture(
        this,
        itemDef.iconKey
      );
      const texKey = overrideTex
        ? overrideTex.textureKey
        : this.textures.exists(itemDef.iconKey)
          ? itemDef.iconKey
          : ASSET_KEYS.ITEM_ECHO_SHARD;
      const worldX = (entry.x + 0.5) * TILE_SIZE;
      const worldY = entry.y * TILE_SIZE - 5;
      const img = this.add.image(worldX, worldY, texKey).setDepth(20).setOrigin(0.5, 0.5);
      if (overrideTex) {
        img.setScale(
          computeAspectFitWorldScale(
            overrideTex.width,
            overrideTex.height,
            PEDESTAL_ITEM_OVERRIDE_MAX_WORLD_PX
          )
        );
      }
      this.pedestalSprites.set(makePedestalKey(entry.x, entry.y), img);
    }
  }

  private renderPedestalVisuals(dtSec: number): void {
    const gfx = this.pedestalDisplayGfx;
    if (!gfx || !this.museumSystem) {
      return;
    }
    gfx.clear();
    const entries = this.museumSystem.getAllOccupiedEntries();
    if (entries.length === 0) {
      return;
    }
    this.pedestalAnimTimeSec += dtSec;
    for (const entry of entries) {
      const key = makePedestalKey(entry.x, entry.y);
      const bob = Math.sin(this.pedestalAnimTimeSec * 2.8 + entry.x * 0.9) * 1.8;
      const cx = (entry.x + 0.5) * TILE_SIZE;
      const cy = entry.y * TILE_SIZE - 5 + bob;
      const sprite = this.pedestalSprites.get(key);
      if (sprite) {
        sprite.setPosition(cx, cy);
      }
      const hex = getRarityColor(entry.rarity);
      const color = Phaser.Display.Color.HexStringToColor(hex).color;
      const pulse = 0.22 + (Math.sin(this.pedestalAnimTimeSec * 3.4 + entry.y) * 0.5 + 0.5) * 0.16;
      gfx.fillStyle(color, pulse);
      gfx.fillCircle(cx, cy, 8.5);
      gfx.lineStyle(1, color, 0.65);
      gfx.strokeCircle(cx, cy, 9.5);
    }
  }

  private handleAltarInteract(tileX: number, tileY: number, blockId: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.bossSystem ||
      !this.bossEntity ||
      !this.activeWorld
    ) {
      return;
    }

    // Resolve boss from selected Hotbar seal first, else any summon seal in inventory, else altar default
    const selectedSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    let boss =
      selectedSlot !== null ? getBossBySummonItemId(selectedSlot.itemId) : undefined;
    if (!boss) {
      for (const candidate of getAllBosses()) {
        if (this.hasItemInInventory(candidate.summonItemId)) {
          boss = candidate;
          break;
        }
      }
    }
    if (!boss) {
      boss = getBossByAltarBlockId(blockId);
    }
    if (!boss) {
      return;
    }

    const hasSeal = this.hasItemInInventory(boss.summonItemId);
    const spawnY = Math.max(4, tileY - 2);
    const attempt = this.bossSystem.tryBeginSummon(boss.id, {
      currentBiome: this.getCurrentPlayerBiomeId(),
      currentLayer: this.getCurrentPlayerLayer(),
      hasSummonItem: hasSeal,
      outerRealmsUnlocked: this.outerRealmsUnlocked,
      tileX,
      tileY: spawnY,
      bypassBiomeCheck: true,
    });

    if (!attempt.ok || !attempt.boss) {
      eventBus.emit('hud:notice', {
        message: attempt.message ?? 'Çağrı Mührü gerekli!',
        tone: 'warning',
      });
      return;
    }

    if (boss.summonItemId !== 'ancient_balance_seal') {
      this.consumeOneItemFromInventory(boss.summonItemId);
    }
    this.bossEntity.spawn(attempt.boss, tileX, spawnY);
    this.cameras.main.shake(260, 0.007);
    eventBus.emit('hud:notice', {
      message: `Kadim Sunak aktive oldu — ${attempt.boss.name} uyandı!`,
      tone: 'warning',
    });
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitBossChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private handleWaystoneInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.activeWorld ||
      !this.explorationSystem
    ) {
      return;
    }
    const result = this.explorationSystem.activateWaystone(this.activeWorld, tileX, tileY);
    this.emitExplorationChanged();
    if (result.created) {
      eventBus.emit('hud:notice', {
        message: `Kadim Yol Taşı etkinleştirildi: ${result.waystone.name} (Hızlı seyahat için M)`,
        tone: 'success',
      });
    } else {
      eventBus.emit('hud:notice', {
        message: `${result.waystone.name} aktif — Hızlı seyahat için Haritayı (M) açın.`,
        tone: 'info',
      });
    }
  }

  private handleFastTravelToWaystone(waystoneId: string): void {
    if (!this.explorationSystem || !this.activeWorld || !this.player) {
      return;
    }
    const waystone = this.explorationSystem.getWaystoneById(waystoneId);
    const isBossActive =
      (this.bossEntity?.isActive() ?? false) || (this.bossSystem?.isBossActive() ?? false);
    const check = canFastTravel(isBossActive, !this.deathState.isDead, waystone);
    if (!check.ok || !waystone) {
      eventBus.emit('hud:notice', {
        message: check.message ?? 'Hızlı seyahat gerçekleştirilemedi.',
        tone: 'warning',
      });
      return;
    }

    const landingTile = findWaystoneLandingTile(this.activeWorld, waystone);
    const pos = getSpawnPixelPosition(landingTile);
    this.setMapModalOpen(false);
    this.player.reset(pos.x, pos.y);
    const cam = this.cameras.main;
    cam.centerOn(pos.x + 6, pos.y - 24);
    this.chunkPool?.primeVisible(cam);
    if (this.stepExplorationAtTile(landingTile.x, landingTile.y)) {
      this.emitCombatChanged();
    }
    if (this.rescanNearbyStations(true)) {
      this.emitCraftingChanged();
    }
    this.emitExplorationChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `Hızlı Seyahat: ${waystone.name} (${landingTile.x}, ${landingTile.y})`,
      tone: 'success',
    });
  }

  private handleDevSummonBoss(bossId: string): void {
    if (!this.bossSystem || !this.bossEntity || !this.activeWorld || !this.player) {
      return;
    }
    const boss = getBossById(bossId);
    if (!boss) {
      return;
    }

    const playerTile = this.getPlayerCenterTile();
    const facing: 1 | -1 = this.player.getBody().facing === 'left' ? -1 : 1;
    const spawnTile = findSafeDevSummonTile(
      this.activeWorld,
      playerTile.x,
      playerTile.y,
      facing,
      boss.movementMode === 'flying' || boss.movementMode === 'glide_dive',
      10
    );

    const attempt = this.bossSystem.tryBeginSummon(boss.id, {
      currentBiome: this.getCurrentPlayerBiomeId(),
      currentLayer: this.getCurrentPlayerLayer(),
      hasSummonItem: true,
      tileX: spawnTile.tileX,
      tileY: spawnTile.tileY,
      bypassBiomeCheck: true,
      bypassPrerequisiteCheck: true,
    });

    if (!attempt.ok || !attempt.boss) {
      eventBus.emit('hud:notice', {
        message: attempt.message ?? 'Boss çağrılamadı.',
        tone: 'warning',
      });
      return;
    }

    this.bossEntity.spawn(attempt.boss, spawnTile.tileX, spawnTile.tileY);
    this.cameras.main.shake(240, 0.006);
    eventBus.emit('hud:notice', {
      message: `${attempt.boss.name} çağrıldı! (Aşama 1: ${attempt.boss.phases[0].name})`,
      tone: 'warning',
    });
    this.emitBossChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private handleBossHitPlayer(ev: BossHitPlayerEvent): boolean {
    if (
      this.godModeEnabled ||
      this.deathState.isDead ||
      this.playerHurtIframeMs > 0 ||
      !this.player ||
      !this.playerCombat ||
      !this.characterStats
    ) {
      return false;
    }

    const derived = this.characterStats.getDerivedStats();
    const resistances = this.spellSystem?.getPlayerResistances(derived.equipmentResistances);
    const isShielded = this.playerStatuses?.isShielded() ?? false;

    const resolution = this.playerCombat.triggerTestIncomingHit(
      ev.damage,
      this.player,
      this.characterStats,
      {
        damageType: ev.damageType,
        targetDefense: derived.defense,
        targetResistances: resistances,
        isTargetShielded: isShielded,
        unblockable: ev.unblockable,
      }
    );

    this.spellSystem?.notifyCombatActivity();

    if (resolution.outcome === 'hit' || resolution.outcome === 'blocked') {
      this.playerHurtIframeMs = 650;
      this.player.setIframeBlinkRemainingMs(this.playerHurtIframeMs);
      if (ev.knockbackX !== 0 || ev.knockbackY !== 0) {
        const mult = resolution.outcome === 'blocked' ? 0.45 : 1;
        this.player.applyKnockback(ev.knockbackX * mult, ev.knockbackY * mult);
      }
      if (
        resolution.outcome === 'hit' &&
        ev.statusEffectId &&
        ev.statusDurationMs &&
        this.playerStatuses
      ) {
        this.playerStatuses.apply({
          id: ev.statusEffectId,
          durationMs: ev.statusDurationMs,
          power: ev.statusPower ?? 0.5,
          sourceId: ev.bossId,
        });
      }
    }

    const died = this.checkPlayerDeath(ev.bossName);
    if (!died) {
      this.emitCombatChanged();
    }
    return true;
  }

  private handleBossSummonMinions(
    tilePositions: ReadonlyArray<{ readonly tileX: number; readonly tileY: number }>,
    maxCount: number
  ): void {
    if (!this.enemyPool || !this.activeWorld) {
      return;
    }
    const activeBossId = this.bossSystem?.getActiveBossId();
    const poolIds: readonly string[] =
      activeBossId === 'void_eye_devourer'
        ? ['astral_wisp']
        : activeBossId === 'crimson_pharaoh'
          ? ['scarlet_wraith']
          : activeBossId === 'abyss_sovereign'
            ? ['ether_wisp']
            : ['forest_slime', 'goblin'];
    let spawned = 0;
    for (let i = 0; i < tilePositions.length && spawned < maxCount; i += 1) {
      if (this.enemyPool.getActiveCount() >= ENEMY_POOL_CAPACITY) {
        break;
      }
      const pos = tilePositions[i];
      const minionId = poolIds[i % poolIds.length];
      if (this.enemyPool.spawnEnemy(minionId, pos.tileX, pos.tileY, false)) {
        spawned += 1;
      }
    }
    if (spawned > 0) {
      this.emitSnapshot(this.time.now, true);
    }
  }

  private handleBossDefeated(payload: BossDefeatCallbackPayload): void {
    const { boss, centerX, centerY } = payload;
    const rolled = rollBossLoot(boss, Math.random, this.activeDifficulty);

    this.wallet = addWalletCopper(this.wallet, rolled.copper);
    this.wallet = addAncientTokens(this.wallet, rolled.ancientTokens);

    let levelNotice = '';
    if (this.characterStats) {
      const levelUp = this.characterStats.grantXp(rolled.xp);
      if (levelUp) {
        levelNotice = ` · Lv ${levelUp.newLevel}!`;
        eventBus.emit('PLAYER_LEVEL_UP', {
          previousLevel: levelUp.previousLevel,
          newLevel: levelUp.newLevel,
          unspentStatPoints: levelUp.unspentStatPoints,
        });
      }
    }

    const dropTileX = Math.floor(centerX / TILE_SIZE);
    const dropTileY = Math.floor(centerY / TILE_SIZE);
    for (let i = 0; i < rolled.items.length; i += 1) {
      const item = rolled.items[i];
      const offsetTile = (i % 3) - 1;
      this.droppedItemPool?.spawnAtTile(
        dropTileX + offsetTile,
        dropTileY,
        item.itemId,
        item.count,
        item.rarity
      );
    }

    const defeatRecord = this.bossSystem?.completeBossDefeat({
      xpAwarded: rolled.xp,
      copperAwarded: rolled.copper,
      ancientTokensAwarded: rolled.ancientTokens,
    });

    const allFourJustCompleted =
      defeatRecord?.newlyAddedFlags.includes(ALL_ELEMENTAL_GUARDIANS_FLAG) ?? false;
    const firstKillTag = allFourJustCompleted
      ? ' · 4/4 Muhafız Yenildi — Kadim Denge Mührü Tarifi Açıldı!'
      : defeatRecord?.firstKill
        ? boss.tier === 'final'
          ? ' · Mitik Denge Tarifleri Açıldı!'
          : boss.id === 'ancient_root_guardian'
            ? ' · Yeni Tarifler & Gelişmiş Örs Açıldı!'
            : ' · Element Muhafızı Tarifleri Açıldı!'
        : '';
    eventBus.emit('hud:notice', {
      message: `ZAFER! ${boss.name} yenildi (+${rolled.xp} XP · +${formatCopperCoins(rolled.copper)} · +${rolled.ancientTokens} Kadim Para${levelNotice}${firstKillTag})`,
      tone: 'success',
    });

    if (this.activeDifficulty !== 'normal') {
      this.achievementStats = {
        ...this.achievementStats,
        expertBossDefeatedCount: this.achievementStats.expertBossDefeatedCount + 1,
        expertBalanceLordDefeated:
          this.achievementStats.expertBalanceLordDefeated ||
          boss.id === 'lord_of_ancient_balance',
      };
    }
    this.evaluateAndBroadcastAchievements(this.time.now, false);

    if (!this.outerRealmsUnlocked && shouldUnlockOuterRealms(boss.id)) {
      this.outerRealmsUnlocked = true;
      this.applyActiveWorldBounds();
      this.outerBarrierGfx?.clear();
      this.triggerHitstop(55, 0.005);
      soundEngine.playSfx('temple_unlock');
      this.particlePool?.emitCombatSparks(centerX, centerY, 0xc084fc, 18);
      this.particlePool?.emitCombatSparks(centerX, centerY, 0xfbbf24, 18);
      this.markWorldDirty();
      this.evaluateAndBroadcastAchievements(this.time.now, false);
      eventBus.emit('hud:notice', {
        message: OUTER_REALMS_UNLOCKED_NOTICE,
        tone: 'success',
      });
    }

    this.emitBossChanged();
    this.emitCombatChanged();
    this.emitCraftingChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private getActivePlayableBounds(): ActiveWorldBounds {
    const worldWidth = this.activeWorld?.width ?? 1600;
    return getActiveWorldBounds(
      worldWidth,
      this.worldPlayableBounds.innerMinX,
      this.worldPlayableBounds.innerMaxX,
      this.outerRealmsUnlocked
    );
  }

  private applyActiveWorldBounds(): void {
    if (!this.activeWorld) {
      return;
    }
    const bounds = this.getActivePlayableBounds();
    this.cameras.main.setBounds(
      bounds.minTileX * TILE_SIZE,
      0,
      bounds.widthTiles * TILE_SIZE,
      this.activeWorld.height * TILE_SIZE
    );
  }

  private handleOuterBarrierBlocked(worldX: number, worldY: number): void {
    const now = this.time.now;
    if (now - this.lastBarrierNoticeMs < 2400) {
      return;
    }
    this.lastBarrierNoticeMs = now;
    soundEngine.playSfx('shield_block');
    this.particlePool?.emitCombatSparks(worldX, worldY, 0xc084fc, 8);
    this.particlePool?.emitCombatSparks(worldX, worldY, 0xfbbf24, 6);
    eventBus.emit('hud:notice', {
      message: OUTER_REALM_BARRIER_NOTICE,
      tone: 'warning',
    });
  }

  private renderOuterRealmBarriers(dtSec: number): void {
    const gfx = this.outerBarrierGfx;
    const world = this.activeWorld;
    if (!gfx || !world) {
      return;
    }
    gfx.clear();
    if (
      this.outerRealmsUnlocked ||
      (this.worldPlayableBounds.innerMinX <= 0 &&
        this.worldPlayableBounds.innerMaxX >= world.width)
    ) {
      return;
    }

    this.outerBarrierAnimSec += dtSec;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const padPx = 24 * TILE_SIZE;
    const topY = Math.max(0, view.y - 32);
    const botY = Math.min(world.height * TILE_SIZE, view.y + view.height + 32);
    const spanH = Math.max(32, botY - topY);
    const pulse = 0.72 + Math.sin(this.outerBarrierAnimSec * 3.4) * 0.24;

    const edges = [
      this.worldPlayableBounds.innerMinX * TILE_SIZE,
      this.worldPlayableBounds.innerMaxX * TILE_SIZE,
    ];
    for (const edgeX of edges) {
      if (edgeX < view.x - padPx || edgeX > view.x + view.width + padPx) {
        continue;
      }
      // Outer purple arcane field
      gfx.fillStyle(0x7c3aed, 0.22 * pulse);
      gfx.fillRect(edgeX - 10, topY, 20, spanH);
      // Inner radiant violet beam
      gfx.fillStyle(0xc084fc, 0.48 * pulse);
      gfx.fillRect(edgeX - 4, topY, 8, spanH);
      // Core golden seal line
      gfx.lineStyle(2, 0xfbbf24, 0.92 * pulse);
      gfx.lineBetween(edgeX, topY, edgeX, botY);

      // Floating ancient rune diamonds drifting upward along the barrier
      const scroll = (this.outerBarrierAnimSec * 28) % 36;
      const startRuneY = Math.floor(topY / 36) * 36 - scroll;
      for (let ry = startRuneY; ry <= botY; ry += 36) {
        const rx = edgeX + Math.sin(ry * 0.05 + this.outerBarrierAnimSec * 2.5) * 3;
        gfx.fillStyle(0xfef08a, 0.85 * pulse);
        gfx.fillRect(rx - 2, ry - 2, 4, 4);
        gfx.lineStyle(1, 0xe879f9, 0.78 * pulse);
        gfx.strokeRect(rx - 4, ry - 4, 8, 8);
      }
    }
  }

  private findSurfaceStandTileNearX(
    world: WorldData,
    targetX: number
  ): { readonly x: number; readonly y: number } {
    const safeX = Math.max(4, Math.min(world.width - 5, Math.floor(targetX)));
    const bounds = world.getLayerBounds();
    const scanStart = Math.max(4, bounds.surface.startY - 4);
    const scanEnd = Math.min(world.height - 6, bounds.surface.endY + 12);
    for (let y = scanStart; y < scanEnd; y += 1) {
      if (isBlockSolid(world.getFg(safeX, y))) {
        return { x: safeX, y: Math.max(3, y - 1) };
      }
    }
    return { x: safeX, y: Math.max(6, Math.floor((scanStart + scanEnd) * 0.5)) };
  }

  private tickAchievementToast(nowMs: number): void {
    if (this.activeAchievementToast && nowMs >= this.activeAchievementToastExpiresMs) {
      this.activeAchievementToast = null;
      this.activeAchievementToastExpiresMs = 0;
    }
    if (!this.activeAchievementToast && this.achievementToastQueue.length > 0) {
      const next = this.achievementToastQueue.shift() ?? null;
      if (next) {
        this.activeAchievementToast = next;
        this.activeAchievementToastExpiresMs = nowMs + 3500;
      }
    }
  }

  private evaluateAndBroadcastAchievements(nowMs: number, silentBackfill: boolean): void {
    this.lastAchievementEvalMs = nowMs;
    const invSnap = this.inventorySystem?.getFullSnapshot(null);
    const eq = invSnap?.equipment;
    const hasIronAnvil = Boolean(
      this.inventorySystem &&
        (this.inventorySystem.countItem('anvil') > 0 ||
          this.inventorySystem.countItem('advanced_anvil') > 0)
    );
    const hasLegendaryEquipment = Boolean(
      invSnap &&
        [...invSnap.hotbar, ...invSnap.main, ...Object.values(invSnap.equipment)].some(
          (slot) => slot && slot.rarity === 'legendary'
        )
    );
    const hasVeryHappyNpc = Boolean(
      this.npcSystem
        ?.getSnapshot(this.getNpcEligibilityContext())
        .npcs.some((n) => n.housed && n.happiness?.tier === 'very_happy')
    );
    const playerLayer = this.getCurrentPlayerLayer();
    const hasAbyssOre = Boolean(
      this.inventorySystem &&
        (this.inventorySystem.countItem('shadow_ore') > 0 ||
          this.inventorySystem.countItem('abyss_core_ore') > 0)
    );
    const enteredDeepAbyss =
      Boolean(this.achievementStats.enteredDeepAbyss) ||
      playerLayer === 'lava_world' ||
      hasAbyssOre;
    if (enteredDeepAbyss && !this.achievementStats.enteredDeepAbyss) {
      this.achievementStats = {
        ...this.achievementStats,
        enteredDeepAbyss: true,
      };
    }
    const res = evaluateAchievements(
      {
        isPlaying: gameManager.isPlaying(),
        isUnderground: playerLayer === 'deep_caverns' || playerLayer === 'lava_world',
        discoveredBiomeCount: this.discoveredBiomes.size,
        solvedPuzzleCount: this.dungeonSystem?.getSnapshot().solvedPuzzleCount ?? 0,
        hasDimensionalLink:
          this.achievementStats.dimensionalLinkCreated ||
          Boolean(invSnap?.linkedChestPos),
        hasIronAnvil,
        veinMinerMaxBurst: this.achievementStats.veinMinerMaxBurst,
        hasFullArmorSetBonus:
          this.characterStats?.getDerivedStats().activeSetBonuses.some((s) => s.active) ?? false,
        hasLargeBackpackEquipped: eq?.backpack?.itemId === 'backpack_large',
        hasLegendaryEquipment,
        totalKills: this.achievementStats.totalKills,
        hasCompanionOrMountEquipped: Boolean(eq?.pet || eq?.mount),
        defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
        defeatedEchoCount: this.bossSystem?.getDefeatedEchoCount() ?? 0,
        hasVeryHappyNpc,
        turretsPlaced: Math.max(this.achievementStats.turretsPlaced, this.turretRuntimeMap.size),
        bloodMoonsSurvived: this.achievementStats.bloodMoonsSurvived,
        invasionsRepelled: this.achievementStats.invasionsRepelled,
        meteorOreCollected: this.achievementStats.meteorOreCollected,
        codexDiscoveredItemCount:
          this.collectionSystem?.getSnapshot().discoveredItemIds.length ?? 0,
        expertBossDefeatedCount: this.achievementStats.expertBossDefeatedCount,
        expertBalanceLordDefeated: this.achievementStats.expertBalanceLordDefeated,
        outerRealmsUnlocked: this.outerRealmsUnlocked,
        discoveredBiomeIds: Array.from(this.discoveredBiomes),
        enteredDeepAbyss,
        unlockedBiomeDungeonCount: this.unlockedBiomeDungeonIds.size,
        clearedMiniBossIds: Array.from(this.clearedMiniBossIds),
      },
      {
        ...this.achievementsState,
        stats: { ...this.achievementStats },
      },
      {
        nowMs: Date.now(),
        silentBackfill,
      }
    );

    if (res.newlyUnlockedIds.length > 0) {
      this.achievementsState = res.nextState;
      this.markWorldDirty();
      if (!silentBackfill && res.toasts.length > 0) {
        soundEngine.playSfx('achievement_unlock', { bypassThrottle: true });
        for (const toast of res.toasts) {
          this.achievementToastQueue.push(toast);
          eventBus.emit('ACHIEVEMENT_UNLOCKED', toast);
        }
        this.tickAchievementToast(nowMs);
      }
    }
  }

  private handleTrapHitPlayer(payload: TrapHitPlayerPayload): void {
    if (
      this.godModeEnabled ||
      this.deathState.isDead ||
      this.playerHurtIframeMs > 0 ||
      !this.player ||
      !this.playerCombat ||
      !this.characterStats
    ) {
      return;
    }

    const derived = this.characterStats.getDerivedStats();
    const resistances = this.spellSystem?.getPlayerResistances(derived.equipmentResistances);
    const isShielded = this.playerStatuses?.isShielded() ?? false;
    const resolution = this.playerCombat.triggerTestIncomingHit(
      payload.damage,
      this.player,
      this.characterStats,
      {
        damageType: payload.damageType,
        targetDefense: derived.defense,
        targetResistances: resistances,
        isTargetShielded: isShielded,
      }
    );

    this.spellSystem?.notifyCombatActivity();
    if (resolution.outcome === 'evaded' || resolution.outcome === 'parried') {
      return;
    }

    this.playerHurtIframeMs = 550;
    this.player.applyKnockback(payload.knockbackDirX * 135, payload.knockbackVy ?? -110);
    if (payload.statusEffectId && payload.statusDurationMs && this.playerStatuses) {
      this.playerStatuses.apply({
        id: payload.statusEffectId,
        durationMs: payload.statusDurationMs,
        power: payload.statusPower ?? 3,
        sourceId: `trap_${payload.trapType}`,
      });
    }
    this.checkPlayerDeath(payload.label);
    this.emitCombatChanged();
  }

  private handleDungeonRuneInteract(tileX: number, tileY: number): void {
    if (!gameManager.isPlaying() || !this.dungeonSystem) {
      return;
    }
    const result = this.dungeonSystem.interactRuneAt(
      tileX,
      tileY,
      this.activeWorld ?? undefined
    );
    if (!result) {
      return;
    }

    const tone =
      result.outcome === 'solved'
        ? 'success'
        : result.outcome === 'reset'
          ? 'warning'
          : 'info';
    eventBus.emit('hud:notice', {
      message: result.message,
      tone,
    });
    if (result.outcome === 'solved' && this.player && this.playerCombat) {
      this.playerCombat.showPlayerFloatingText(this.player, 'MÜHÜR AÇILDI!', '#4ade80');
    } else if (result.triggerTrapPenalty && this.player) {
      const wx = (tileX + 0.5) * TILE_SIZE;
      const wy = (tileY + 0.5) * TILE_SIZE;
      this.particlePool?.emitCombatSparks(wx, wy, 'fire', 12);
      this.combatVfxPool?.spawnShockwaveRing(wx, wy, 28, 0xf97316, 0xfef08a, false, 200);
      this.handleTrapHitPlayer({
        trapType: 'spike',
        label: 'Yanlış Rün Şoku',
        damage: 14,
        damageType: 'fire',
        knockbackDirX: this.player.getBody().x + this.player.getBody().width * 0.5 >= wx ? 1 : -1,
        knockbackVy: -150,
      });
    }
    this.emitDungeonChanged();
  }

  private getDungeonUsedFeaturedSet(dungeonId: string): Set<string> {
    let set = this.usedDungeonFeaturedItems.get(dungeonId);
    if (!set) {
      set = new Set<string>();
      this.usedDungeonFeaturedItems.set(dungeonId, set);
    }
    return set;
  }

  private handleDungeonChestInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      !this.dungeonSystem ||
      !this.chestSystem ||
      !this.inventorySystem
    ) {
      return;
    }

    if (this.tryHandleBiomeDungeonChestInteract(tileX, tileY)) {
      return;
    }

    const chestPlacement = this.dungeonSystem.getChestAt(tileX, tileY);
    if (!chestPlacement) {
      const secretChest = this.dungeonSystem.getSecretChestAt(tileX, tileY);
      if (secretChest) {
        const alreadyOpened = this.dungeonSystem.isSecretChestOpened(secretChest.key);
        if (!alreadyOpened) {
          this.dungeonSystem.markSecretChestOpened(secretChest.key);
          const chest = this.chestSystem.createChest(tileX, tileY);
          const seed = (this.activeWorldResult?.metadata.seed ?? 1337) ^ 0x51a7;
          const hostStructure = this.dungeonSystem
            .getStructures()
            .find((s) => s.secretChest?.key === secretChest.key);
          const dungeonId = hostStructure?.id ?? secretChest.key;
          const dungeonKind = hostStructure?.kind ?? 'ancient_crypt';
          const loot = rollUniqueDungeonChestLoot(
            dungeonKind,
            seed,
            this.getDungeonUsedFeaturedSet(dungeonId),
            'secret'
          );
          const bonusCopper = Math.max(45, Math.round(loot.copper * 0.75));
          this.wallet = addWalletCopper(this.wallet, bonusCopper);
          for (let i = 0; i < loot.items.length; i += 1) {
            const entry = loot.items[i];
            this.chestSystem.setSlot(chest.key, i, {
              itemId: entry.itemId,
              count: entry.count,
              rarity: entry.rarity,
              upgradeLevel: 0,
            });
          }
          eventBus.emit('hud:notice', {
            message: `🎁 Gizli Oda Sandığı açıldı! (+${formatCopperCoins(bonusCopper)})`,
            tone: 'success',
          });
          this.emitCombatChanged();
          this.emitDungeonChanged();
        }
        this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
        this.emitInventoryChanged();
        return;
      }
      // Fallback: treat as regular chest if manually placed
      this.chestSystem.createChest(tileX, tileY);
      this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
      return;
    }

    const alreadyOpened = this.dungeonSystem.isChestOpened(chestPlacement.key);
    const puzzleSolved = this.dungeonSystem.isPuzzleSolved(chestPlacement.puzzleId);
    const hasDungeonKey = this.inventorySystem.countItem('dungeon_key') > 0;

    const unlock = evaluateDungeonChestUnlock({
      alreadyOpened,
      puzzleSolved,
      hasDungeonKey,
    });

    if (!unlock.allowed) {
      eventBus.emit('hud:notice', {
        message: unlock.message,
        tone: 'warning',
      });
      return;
    }

    if (!alreadyOpened) {
      if (unlock.consumeKey) {
        this.inventorySystem.removeItem('dungeon_key', 1);
      }
      this.dungeonSystem.markChestOpened(chestPlacement.key);

      // Create chest in ChestSystem and populate deterministic unique dungeon loot
      const chest = this.chestSystem.createChest(tileX, tileY);
      const seed = this.activeWorldResult?.metadata.seed ?? 1337;
      const hostStructure = this.dungeonSystem
        .getStructures()
        .find((s) => s.chest.key === chestPlacement.key);
      const dungeonId = hostStructure?.id ?? chestPlacement.puzzleId;
      const loot = rollUniqueDungeonChestLoot(
        chestPlacement.kind,
        seed,
        this.getDungeonUsedFeaturedSet(dungeonId),
        'main'
      );

      this.wallet = addWalletCopper(this.wallet, loot.copper);
      if (loot.ancientTokens > 0) {
        this.wallet = addAncientTokens(this.wallet, loot.ancientTokens);
      }
      for (let i = 0; i < loot.items.length; i += 1) {
        const entry = loot.items[i];
        this.chestSystem.setSlot(chest.key, i, {
          itemId: entry.itemId,
          count: entry.count,
          rarity: entry.rarity,
          upgradeLevel: 0,
        });
      }

      eventBus.emit('hud:notice', {
        message: `${unlock.message} (+${formatCopperCoins(loot.copper)} · +${loot.ancientTokens} Kadim Para)`,
        tone: 'success',
      });
      this.emitCombatChanged();
      this.emitDungeonChanged();
    }

    this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
    this.emitInventoryChanged();
  }

  private handleDungeonTempleDoorInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      !this.dungeonSystem ||
      !this.activeWorld ||
      !this.inventorySystem
    ) {
      return;
    }

    const structure = this.dungeonSystem.getStructureForTempleDoor(tileX, tileY);
    if (!structure) {
      return;
    }

    const alreadyUnlocked = this.dungeonSystem.isTempleDoorUnlocked(structure.id);
    const hasTempleKey = this.inventorySystem.countItem('ancient_temple_key') > 0;
    const evaluation = evaluateTempleDoorUnlock({
      alreadyUnlocked,
      hasTempleKey,
      dungeonName: structure.name,
    });

    if (!evaluation.unlocked) {
      if (!evaluation.alreadyOpen) {
        soundEngine.playSfx('pickaxe_clink');
        this.particlePool?.emitCombatSparks(
          (tileX + 0.5) * TILE_SIZE,
          (tileY + 0.5) * TILE_SIZE,
          0xfbbf24,
          6
        );
      }
      eventBus.emit('hud:notice', {
        message: evaluation.noticeMessage,
        tone: evaluation.alreadyOpen ? 'info' : 'warning',
      });
      return;
    }

    this.dungeonSystem.unlockTempleDoor(structure, this.activeWorld);
    soundEngine.playSfx('temple_unlock');
    this.particlePool?.emitCelebration(
      (tileX + 0.5) * TILE_SIZE,
      (tileY + 0.5) * TILE_SIZE,
      0xfacc15,
      18
    );
    if (this.player && this.playerCombat) {
      this.playerCombat.showPlayerFloatingText(this.player, 'TAPINAK AÇILDI!', '#facc15');
    }
    eventBus.emit('hud:notice', {
      message: evaluation.noticeMessage,
      tone: 'success',
    });
    this.emitDungeonChanged();
    this.markWorldDirty();
  }

  private getPlayerBestPickaxePower(): number {
    if (!this.inventorySystem) {
      return 0;
    }
    const snap = this.inventorySystem.getFullSnapshot(null);
    let best = 0;
    const allSlots = [...snap.hotbar, ...snap.main];
    for (const slot of allSlots) {
      if (!slot) {
        continue;
      }
      const def = getItemById(slot.itemId);
      if (def?.pickaxePower && def.pickaxePower > best) {
        best = def.pickaxePower;
      }
    }
    return best;
  }

  private playerOwnsOrDiscoveredItem(itemId: string): boolean {
    if (this.inventorySystem && this.inventorySystem.countItem(itemId) > 0) {
      return true;
    }
    const eq = this.inventorySystem?.getFullSnapshot(null).equipment;
    if (eq) {
      for (const slot of Object.values(eq)) {
        if (slot && slot.itemId === itemId) {
          return true;
        }
      }
    }
    const discoveredItems = this.collectionSystem?.getSnapshot().discoveredItemIds ?? [];
    return discoveredItems.includes(itemId);
  }

  private spawnBiomeDungeonEnemies(dungeon: BiomeDungeonMeta): void {
    if (!this.enemyPool) {
      return;
    }
    this.spawnedBiomeDungeonIds.add(dungeon.id);
    for (const spawn of dungeon.enemySpawns) {
      this.enemyPool.spawnEnemy(
        spawn.enemyId,
        spawn.tileX,
        spawn.tileY,
        Boolean(spawn.isElite),
        {
          dungeonId: dungeon.id,
        }
      );
    }
  }

  private unlockBiomeDungeonGate(
    dungeon: BiomeDungeonMeta,
    consumeKeyItemId: string | null,
    silent: boolean = false
  ): void {
    if (!this.activeWorld) {
      return;
    }
    if (consumeKeyItemId && this.inventorySystem) {
      this.inventorySystem.removeItem(consumeKeyItemId, 1);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
    }
    for (const gateTile of dungeon.sealGateTiles) {
      if (this.activeWorld.inBounds(gateTile.x, gateTile.y)) {
        const oldId = this.activeWorld.getFg(gateTile.x, gateTile.y);
        if (oldId === BLOCK_ID.DUNGEON_SEAL_GATE) {
          this.applyMechanismBlockSwap(
            gateTile.x,
            gateTile.y,
            oldId,
            BLOCK_ID.DUNGEON_SEAL_GATE_OPEN
          );
        }
      }
    }
    this.unlockedBiomeDungeonIds.add(dungeon.id);
    this.discoveredBiomeDungeonIds.add(dungeon.id);
    this.collectionSystem?.recordBySource('structure', dungeon.id);
    this.achievementStats = {
      ...this.achievementStats,
      unlockedBiomeDungeonCount: this.unlockedBiomeDungeonIds.size,
    };
    this.spawnBiomeDungeonEnemies(dungeon);

    if (!silent) {
      const centerGate = dungeon.sealGateTiles[0] ?? dungeon.entranceTile;
      const wx = (centerGate.x + 0.5) * TILE_SIZE;
      const wy = (centerGate.y + 0.5) * TILE_SIZE;
      this.particlePool?.emitCelebration(wx, wy, 0xfacc15, 20);
      this.combatVfxPool?.spawnShockwaveRing(wx, wy, 56, 0xfacc15, 0xa855f7, true, 320);
      soundEngine.playSfx('boss_defeated');
      eventBus.emit('hud:notice', {
        message: `🔓 ${dungeon.name} Mührü Açıldı! Zindan duvarları ve derin odalar artık erişilebilir.`,
        tone: 'success',
      });
      this.evaluateAndBroadcastAchievements(this.time.now, false);
      this.emitDungeonChanged();
      this.emitCollectionChanged();
      this.markWorldDirty();
    }
  }

  private handleBiomeDungeonSealGateInteract(tileX: number, tileY: number): void {
    if (!gameManager.isPlaying() || !this.activeWorld || !this.inventorySystem) {
      return;
    }
    const dungeon = this.activeBiomeDungeons.find((d) =>
      d.sealGateTiles.some((t) => Math.abs(t.x - tileX) <= 1 && Math.abs(t.y - tileY) <= 1)
    );
    if (!dungeon) {
      return;
    }
    if (this.unlockedBiomeDungeonIds.has(dungeon.id)) {
      eventBus.emit('hud:notice', {
        message: `${dungeon.name} mührü zaten açık.`,
        tone: 'info',
      });
      return;
    }
    const evaluation = canUnlockBiomeDungeon(dungeon.id, {
      pickaxePower: this.getPlayerBestPickaxePower(),
      defeatedBossIds: this.bossSystem?.getDefeatedBossIds() ?? [],
      outerRealmsUnlocked: this.outerRealmsUnlocked,
      hasItem: (itemId) => (this.inventorySystem?.countItem(itemId) ?? 0) > 0,
    });
    if (!evaluation.allowed) {
      soundEngine.playSfx('ui_click');
      eventBus.emit('hud:notice', {
        message: evaluation.reason,
        tone: 'warning',
      });
      return;
    }
    this.unlockBiomeDungeonGate(dungeon, evaluation.consumedKeyItemId, false);
  }

  private handleBiomeDungeonMiniBossAltarInteract(tileX: number, tileY: number): void {
    if (!gameManager.isPlaying() || !this.activeWorld || !this.enemyPool) {
      return;
    }
    const dungeon = this.activeBiomeDungeons.find(
      (d) => Math.abs(d.altarTile.x - tileX) <= 1 && Math.abs(d.altarTile.y - tileY) <= 1
    );
    if (!dungeon) {
      return;
    }
    if (!this.unlockedBiomeDungeonIds.has(dungeon.id)) {
      eventBus.emit('hud:notice', {
        message: '🔒 Bu sunağı etkinleştirmek için önce zindan kapısının mührünü açmalısın!',
        tone: 'warning',
      });
      return;
    }
    const miniBossDef = getEnemyById(dungeon.miniBossEnemyId);
    const miniBossName = miniBossDef?.name ?? dungeon.miniBossEnemyId;
    if (this.enemyPool.hasActiveEnemyById(dungeon.miniBossEnemyId)) {
      eventBus.emit('hud:notice', {
        message: `⚔ ${miniBossName} zaten arenada aktif!`,
        tone: 'warning',
      });
      return;
    }
    const spawnX = dungeon.altarTile.x;
    const spawnY = Math.max(2, dungeon.altarTile.y - 2);
    const ok = this.enemyPool.spawnEnemy(dungeon.miniBossEnemyId, spawnX, spawnY, false, {
      dungeonId: dungeon.id,
      displayName: miniBossName,
    });
    if (ok) {
      const wx = (dungeon.altarTile.x + 0.5) * TILE_SIZE;
      const wy = (dungeon.altarTile.y + 0.5) * TILE_SIZE;
      this.particlePool?.emitCelebration(wx, wy, 0xc084fc, 22);
      this.combatVfxPool?.spawnShockwaveRing(wx, wy, 64, 0xa855f7, 0xfacc15, true, 360);
      soundEngine.playSfx('boss_warning');
      eventBus.emit('hud:notice', {
        message: `⚔ MİNİ-BOSS UYANDI: ${miniBossName}! Yenerek benzersiz Zindan Kalıntısı kazan.`,
        tone: 'warning',
      });
      this.emitSnapshot(this.time.now, true);
    } else {
      eventBus.emit('hud:notice', {
        message: 'Arenada çok fazla düşman var — önce çevredeki düşmanları temizle!',
        tone: 'warning',
      });
    }
  }

  private tryHandleBiomeDungeonChestInteract(tileX: number, tileY: number): boolean {
    if (!this.chestSystem || !this.inventorySystem) {
      return false;
    }
    for (const dungeon of this.activeBiomeDungeons) {
      const isTreasure = dungeon.treasureChestTiles.some(
        (t) => t.x === tileX && t.y === tileY
      );
      const isArena = dungeon.arenaChestTile.x === tileX && dungeon.arenaChestTile.y === tileY;
      if (!isTreasure && !isArena) {
        continue;
      }
      if (!this.unlockedBiomeDungeonIds.has(dungeon.id)) {
        eventBus.emit('hud:notice', {
          message: `🔒 ${dungeon.name} mührü açılmadan sandığa erişilemez!`,
          tone: 'warning',
        });
        return true;
      }
      if (isArena && !this.clearedMiniBossIds.has(dungeon.miniBossEnemyId)) {
        const mbName = getEnemyById(dungeon.miniBossEnemyId)?.name ?? 'Mini-Boss';
        eventBus.emit('hud:notice', {
          message: `⚔ Arena Sandığı kilitli! Önce sunaktan ${mbName} çağırıp yenmelisin.`,
          tone: 'warning',
        });
        return true;
      }
      const chestKey = `${dungeon.id}:${isArena ? 'arena' : 'treasure'}:${tileX},${tileY}`;
      if (!this.openedBiomeDungeonChestKeys.has(chestKey)) {
        this.openedBiomeDungeonChestKeys.add(chestKey);
        const chest = this.chestSystem.createChest(tileX, tileY);
        const def = getBiomeDungeonDefinition(dungeon.id);
        const tier = Math.max(1, BIOME_DUNGEON_DEFINITIONS.findIndex((d) => d.id === def.id) + 1);
        const copperReward = isArena ? 240 + tier * 90 : 120 + tier * 50;
        const tokenReward = isArena ? 2 + tier : 1;
        this.wallet = addWalletCopper(this.wallet, copperReward);
        this.wallet = addAncientTokens(this.wallet, tokenReward);

        const [relicA, relicB] = def.relicItemIds;
        const ownsA = this.playerOwnsOrDiscoveredItem(relicA);
        const ownsB = this.playerOwnsOrDiscoveredItem(relicB);
        let slotIdx = 0;
        if (isArena || Math.random() < 0.45) {
          const chosenRelicId = !ownsA
            ? relicA
            : !ownsB
              ? relicB
              : isArena
                ? relicB
                : relicA;
          const relicDef = getItemById(chosenRelicId);
          this.chestSystem.setSlot(chest.key, slotIdx++, {
            itemId: chosenRelicId,
            count: 1,
            rarity: relicDef?.baseRarity ?? 'epic',
            upgradeLevel: 0,
          });
        }
        const healingPotionId = tier >= 3 ? 'greater_health_potion' : 'health_potion';
        this.chestSystem.setSlot(chest.key, slotIdx++, {
          itemId: healingPotionId,
          count: isArena ? 3 : 2,
          rarity: tier >= 3 ? 'rare' : 'uncommon',
          upgradeLevel: 0,
        });
        this.chestSystem.setSlot(chest.key, slotIdx++, {
          itemId: 'mana_potion',
          count: 2,
          rarity: 'uncommon',
          upgradeLevel: 0,
        });

        soundEngine.playSfx('achievement_unlock');
        eventBus.emit('hud:notice', {
          message: `🎁 ${dungeon.name} ${isArena ? 'Arena Sandığı' : 'Hazine Sandığı'} açıldı! (+${formatCopperCoins(copperReward)} · +${tokenReward} Kadim Para)`,
          tone: 'success',
        });
        this.emitCombatChanged();
        this.emitDungeonChanged();
        this.markWorldDirty();
      }
      this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
      this.emitInventoryChanged();
      return true;
    }
    return false;
  }

  private handleDungeonBossChestInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      !this.dungeonSystem ||
      !this.chestSystem ||
      !this.inventorySystem
    ) {
      return;
    }

    const bossChest = this.dungeonSystem.getBossChestAt(tileX, tileY);
    if (!bossChest) {
      this.chestSystem.createChest(tileX, tileY);
      this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
      return;
    }

    const alreadyOpened = this.dungeonSystem.isBossChestOpened(bossChest.key);
    if (alreadyOpened) {
      this.chestSystem.createChest(tileX, tileY);
      this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
      return;
    }

    const hasBossVaultKey = this.inventorySystem.countItem('boss_vault_key') > 0;
    const evaluation = evaluateBossChestUnlock({
      alreadyOpened,
      hasBossVaultKey,
    });

    if (!evaluation.opened) {
      soundEngine.playSfx('pickaxe_clink');
      this.particlePool?.emitCombatSparks(
        (tileX + 0.5) * TILE_SIZE,
        (tileY + 0.5) * TILE_SIZE,
        0xc084fc,
        6
      );
      eventBus.emit('hud:notice', {
        message: evaluation.noticeMessage,
        tone: 'warning',
      });
      return;
    }

    if (evaluation.consumeKey) {
      this.inventorySystem.removeItem('boss_vault_key', 1);
    }
    this.dungeonSystem.markBossChestOpened(bossChest.key);

    const chest = this.chestSystem.createChest(tileX, tileY);
    const seed = (this.activeWorldResult?.metadata.seed ?? 1337) ^ 0x9b31;
    const hostStructure = this.dungeonSystem
      .getStructures()
      .find((s) => s.bossChest?.key === bossChest.key);
    const dungeonId = hostStructure?.id ?? bossChest.key;
    const uniqueBossLoot = rollUniqueDungeonChestLoot(
      bossChest.kind,
      seed,
      this.getDungeonUsedFeaturedSet(dungeonId),
      'boss'
    );
    const elementalGemByKind: Record<DungeonKind, string> = {
      ancient_crypt: 'fire_ruby',
      fire_temple: 'fire_ruby',
      water_temple: 'water_sapphire',
      earth_temple: 'earth_emerald',
      air_temple: 'air_topaz',
    };
    const elementalCrystalByKind: Record<DungeonKind, string> = {
      ancient_crypt: 'earth_crystal',
      fire_temple: 'fire_crystal',
      water_temple: 'water_crystal',
      earth_temple: 'earth_crystal',
      air_temple: 'sky_crystal',
    };
    const featuredRelic = uniqueBossLoot.items[0];
    const vaultItems: Array<{
      readonly itemId: string;
      readonly count: number;
      readonly rarity?: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
    }> = [
      { itemId: 'gold_ingot', count: 5 },
      { itemId: elementalCrystalByKind[bossChest.kind], count: 4 },
      { itemId: elementalGemByKind[bossChest.kind], count: 1 },
      { itemId: 'health_potion', count: 4 },
      { itemId: 'mana_potion', count: 4 },
    ];
    if (featuredRelic) {
      vaultItems.unshift({
        itemId: featuredRelic.itemId,
        count: featuredRelic.count,
        rarity: featuredRelic.rarity,
      });
    }
    for (let i = 0; i < vaultItems.length; i += 1) {
      const entry = vaultItems[i];
      const def = getItemById(entry.itemId);
      this.chestSystem.setSlot(chest.key, i, {
        itemId: entry.itemId,
        count: entry.count,
        rarity: entry.rarity ?? def?.baseRarity ?? 'common',
        upgradeLevel: 0,
      });
    }

    this.wallet = addWalletCopper(this.wallet, 320);
    this.wallet = addAncientTokens(this.wallet, 5);
    soundEngine.playSfx('temple_unlock');
    this.particlePool?.emitCelebration(
      (tileX + 0.5) * TILE_SIZE,
      (tileY + 0.5) * TILE_SIZE,
      0xc084fc,
      20
    );
    if (this.player && this.playerCombat) {
      this.playerCombat.showPlayerFloatingText(this.player, 'BOSS HAZİNESİ!', '#e879f9');
    }
    eventBus.emit('hud:notice', {
      message: `${evaluation.noticeMessage} (+${formatCopperCoins(320)}, +5 Kadim Jeton)`,
      tone: 'success',
    });
    this.emitCombatChanged();
    this.emitDungeonChanged();
    this.setInventoryModalOpen(true, makeChestKey(tileX, tileY));
    this.emitInventoryChanged();
    this.markWorldDirty();
  }

  private handleDevTeleportDungeon(kind: DungeonKind): void {
    if (!this.dungeonSystem || !this.activeWorld || !this.player) {
      return;
    }
    const structure = this.dungeonSystem.getStructureByKind(kind);
    if (!structure) {
      return;
    }
    this.teleportPlayerToDungeonStructure(structure);
  }

  private handleDevTeleportNearestDungeon(): void {
    if (!this.dungeonSystem || !this.activeWorld || !this.player) {
      return;
    }
    const tile = this.getPlayerCenterTile();
    const structure = this.dungeonSystem.getNearestStructure(tile.x, tile.y);
    if (!structure) {
      eventBus.emit('hud:notice', {
        message: 'Bu dünyada ışınlanacak zindan bulunamadı.',
        tone: 'warning',
      });
      return;
    }
    this.teleportPlayerToDungeonStructure(structure);
  }

  private seedUndergroundCabinChests(result: WorldGenerationResult): void {
    if (!this.chestSystem || !result.undergroundCabins || result.undergroundCabins.length === 0) {
      return;
    }
    const seed = result.metadata.seed;
    const specialLootIds = UNDERGROUND_CABIN_SPECIAL_LOOT_IDS;

    for (let i = 0; i < result.undergroundCabins.length; i += 1) {
      const cabin = result.undergroundCabins[i];
      if (this.chestSystem.hasChestAt(cabin.chestX, cabin.chestY)) {
        continue;
      }
      const created = this.chestSystem.createChest(cabin.chestX, cabin.chestY, 1);
      const isDeep = cabin.layer === 'deep_caverns';
      const specialId = specialLootIds[Math.abs(seed + i * 7) % specialLootIds.length];
      const loot: ReadonlyArray<{ readonly itemId: string; readonly count: number; readonly rarity?: 'common' | 'uncommon' | 'rare' }> = [
        { itemId: isDeep ? 'iron_ore' : 'copper_ore', count: isDeep ? 10 : 12 },
        { itemId: 'torch', count: 16 },
        { itemId: 'health_potion', count: isDeep ? 4 : 3 },
        { itemId: 'mana_potion', count: 3 },
        { itemId: 'glowing_mushroom', count: isDeep ? 6 : 4 },
        { itemId: isDeep ? 'crystal_shard' : 'iron_ingot', count: isDeep ? 4 : 5 },
        { itemId: specialId, count: 1, rarity: 'rare' },
      ];
      for (let s = 0; s < loot.length; s += 1) {
        const entry = loot[s];
        const def = getItemById(entry.itemId);
        if (def) {
          this.chestSystem.setSlot(created.key, s, {
            itemId: entry.itemId,
            count: entry.count,
            rarity: entry.rarity ?? def.baseRarity,
            upgradeLevel: 0,
          });
        }
      }
    }
  }

  /**
   * v3.9.0: Populates WorldGenerator v7 Sky Island mini-temple chests with guaranteed celestial loot.
   */
  private seedSkyIslandChests(result: WorldGenerationResult): void {
    if (!this.chestSystem || !result.skyChests || result.skyChests.length === 0) {
      return;
    }
    const seed = result.metadata.seed;
    const signatureSkyLoot: readonly {
      readonly itemId: string;
      readonly rarity: 'rare' | 'epic';
    }[] = [
      { itemId: 'starfury_blade', rarity: 'epic' },
      { itemId: 'acc_sky_wing_charm', rarity: 'rare' },
      { itemId: 'sky_fishing_rod', rarity: 'rare' },
    ];

    for (let i = 0; i < result.skyChests.length; i += 1) {
      const chest = result.skyChests[i];
      if (this.chestSystem.hasChestAt(chest.x, chest.y)) {
        continue;
      }
      const created = this.chestSystem.createChest(chest.x, chest.y, 1);
      const sig = signatureSkyLoot[(Math.abs(seed) + i) % signatureSkyLoot.length];
      const loot: ReadonlyArray<{
        readonly itemId: string;
        readonly count: number;
        readonly rarity?: 'common' | 'uncommon' | 'rare' | 'epic';
      }> = [
        { itemId: sig.itemId, count: 1, rarity: sig.rarity },
        { itemId: 'sky_bar', count: 4, rarity: 'rare' },
        { itemId: 'sunplate_brick', count: 16, rarity: 'uncommon' },
        { itemId: 'health_potion', count: 3 },
        { itemId: 'mana_potion', count: 3 },
        { itemId: 'fishing_bait', count: 8 },
      ];
      for (let s = 0; s < loot.length; s += 1) {
        const entry = loot[s];
        const def = getItemById(entry.itemId);
        if (def) {
          this.chestSystem.setSlot(created.key, s, {
            itemId: entry.itemId,
            count: entry.count,
            rarity: entry.rarity ?? def.baseRarity,
            upgradeLevel: 0,
          });
        }
      }
    }
  }

  /**
   * v3.9.0: Opens a Wood or Golden Fishing Crate and delivers coins + items (preserving purity).
   */
  private openFishingCrateRewards(crateItemId: 'crate_wood' | 'crate_golden'): void {
    if (!this.inventorySystem || !this.player) {
      return;
    }
    const loot = openFishingCrate(crateItemId);
    if (loot.copper > 0) {
      this.wallet = addWalletCopper(this.wallet, loot.copper);
    }
    const body = this.player.getBody();
    const pTileX = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const pTileY = Math.floor((body.y + body.height / 2) / TILE_SIZE);
    const summaryParts: string[] = [];
    if (loot.copper > 0) {
      summaryParts.push(formatCopperCoins(loot.copper));
    }
    for (const reward of loot.items) {
      const def = getItemById(reward.itemId);
      const res = this.inventorySystem.addItem(
        reward.itemId,
        reward.count,
        def?.baseRarity,
        0,
        true,
        undefined,
        undefined,
        reward.purity
      );
      if (res.leftover > 0) {
        this.droppedItemPool?.spawnAtTile(pTileX, pTileY, reward.itemId, res.leftover);
      }
      const purityPrefix = reward.purity ? `${formatPurityDisplayPrefix(reward.purity)} ` : '';
      summaryParts.push(`${purityPrefix}${def?.name ?? reward.itemId} ×${reward.count}`);
    }
    soundEngine.playSfx('craft');
    this.player.triggerFlash(crateItemId === 'crate_golden' ? 0xfacc15 : 0x38bdf8, 170);
    this.playerCombat?.showPlayerFloatingText(
      this.player,
      crateItemId === 'crate_golden' ? '✦ ALTIN KASA AÇILDI!' : '📦 KASA AÇILDI!',
      crateItemId === 'crate_golden' ? '#fde047' : '#7dd3fc'
    );
    this.craftingSystem?.syncDiscoveryFromInventory(this.inventorySystem);
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitCollectionChanged();
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `${crateItemId === 'crate_golden' ? '✨ Altın Kasa' : '📦 Tahta Kasa'} açıldı: ${summaryParts.join(', ')}`,
      tone: 'success',
    });
  }

  private handleDevTeleportNearestCabin(): void {
    const cabins = this.activeWorldResult?.undergroundCabins ?? [];
    if (!this.activeWorld || !this.player || cabins.length === 0) {
      eventBus.emit('hud:notice', {
        message: 'Bu dünyada yer altı maden kulübesi bulunamadı (Dünya v2 kaydı olabilir).',
        tone: 'warning',
      });
      return;
    }
    const tile = this.getPlayerCenterTile();
    let best = cabins[0];
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (const cabin of cabins) {
      const dx = cabin.centerX - tile.x;
      const dy = cabin.centerY - tile.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = cabin;
      }
    }
    const standX = best.chestX + 1;
    const standY = best.chestY;
    const spawnPos = getSpawnPixelPosition({ x: standX, y: standY });
    this.player.reset(spawnPos.x, spawnPos.y);
    const cam = this.cameras.main;
    cam.centerOn(spawnPos.x + 6, spawnPos.y + 18);
    this.chunkPool?.primeVisible(cam);
    this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
    this.updateParallax();
    const combatChanged = this.stepExplorationAtTile(standX, standY);
    this.rescanNearbyStations(true);
    if (combatChanged) {
      this.emitCombatChanged();
    }
    this.emitExplorationChanged();
    this.emitCraftingChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `Yer altı maden kulübesine ışınlanıldı: ${best.id} (${standX}, ${standY})`,
      tone: 'success',
    });
  }

  private teleportPlayerToDungeonStructure(structure: DungeonStructureData): void {
    if (!this.dungeonSystem || !this.activeWorld || !this.player) {
      return;
    }
    const spawnX = structure.entranceSpawnTile.x;
    const spawnY = structure.entranceSpawnTile.y;
    const spawnPos = getSpawnPixelPosition({ x: spawnX, y: spawnY });
    this.player.reset(spawnPos.x, spawnPos.y);
    const cam = this.cameras.main;
    cam.centerOn(spawnPos.x + 6, spawnPos.y + 18);
    this.chunkPool?.primeVisible(cam);
    this.updateParallax();

    const combatChanged = this.stepExplorationAtTile(spawnX, spawnY);
    this.dungeonSystem.update(0, this.activeWorld, spawnX, spawnY, !this.deathState.isDead);
    this.rescanNearbyStations(true);
    if (combatChanged) {
      this.emitCombatChanged();
    }
    this.emitExplorationChanged();
    this.emitDungeonChanged();
    this.emitCraftingChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `Zindan ışınlanması: ${structure.name} (${spawnX}, ${spawnY})`,
      tone: 'success',
    });
  }

  private seedDungeonWiredTiles(wiredTiles: readonly string[]): void {
    if (!this.wiringSystem || wiredTiles.length === 0) {
      return;
    }
    for (let i = 0; i < wiredTiles.length; i += 1) {
      const parsed = parseWireKey(wiredTiles[i]);
      if (parsed) {
        this.wiringSystem.placeWire(parsed.x, parsed.y);
      }
    }
  }

  private handleDoorToggle(x: number, y: number): void {
    if (!this.activeWorld || !this.chunkPool || !this.activeWorld.inBounds(x, y)) {
      return;
    }
    const currentId = this.activeWorld.getFg(x, y);
    if (
      currentId !== BLOCK_ID.WOODEN_DOOR_CLOSED &&
      currentId !== BLOCK_ID.WOODEN_DOOR_OPEN
    ) {
      return;
    }
    const nextId =
      currentId === BLOCK_ID.WOODEN_DOOR_CLOSED
        ? BLOCK_ID.WOODEN_DOOR_OPEN
        : BLOCK_ID.WOODEN_DOOR_CLOSED;

    // Collect contiguous stacked door tiles vertically (2 or 3 tiles tall for Terraria-scale clearance)
    const tilesToToggle: Array<{ readonly tx: number; readonly ty: number }> = [{ tx: x, ty: y }];
    for (let dy = 1; dy <= 2; dy += 1) {
      if (this.activeWorld.inBounds(x, y - dy) && this.activeWorld.getFg(x, y - dy) === currentId) {
        tilesToToggle.push({ tx: x, ty: y - dy });
      } else {
        break;
      }
    }
    for (let dy = 1; dy <= 2; dy += 1) {
      if (this.activeWorld.inBounds(x, y + dy) && this.activeWorld.getFg(x, y + dy) === currentId) {
        tilesToToggle.push({ tx: x, ty: y + dy });
      } else {
        break;
      }
    }

    // Prevent closing door directly on top of the player body
    if (nextId === BLOCK_ID.WOODEN_DOOR_CLOSED && this.player) {
      const body = this.player.getBody();
      for (const t of tilesToToggle) {
        const left = t.tx * TILE_SIZE;
        const right = left + TILE_SIZE;
        const top = t.ty * TILE_SIZE;
        const bottom = top + TILE_SIZE;
        if (
          body.x < right &&
          body.x + body.width > left &&
          body.y < bottom &&
          body.y + body.height > top
        ) {
          eventBus.emit('hud:notice', {
            message: 'Kapıyı kapatmak için kapı eşiğinden bir adım çık.',
            tone: 'info',
          });
          return;
        }
      }
    }

    for (const t of tilesToToggle) {
      this.activeWorld.setFg(t.tx, t.ty, nextId);
      this.deltaTracker?.recordChange(t.tx, t.ty, 'fg', nextId);
      recomputeRegion(
        this.activeWorld,
        t.tx - LOCAL_LIGHTING_RADIUS,
        t.ty - LOCAL_LIGHTING_RADIUS,
        t.tx + LOCAL_LIGHTING_RADIUS,
        t.ty + LOCAL_LIGHTING_RADIUS
      );
      const affectedChunks = getAffectedChunkCoords(
        t.tx,
        t.ty,
        LOCAL_LIGHTING_RADIUS,
        this.activeWorld.width,
        this.activeWorld.height
      );
      for (const c of affectedChunks) {
        this.chunkPool.markChunkDirty(c.cx, c.cy);
      }
      eventBus.emit('BLOCK_CHANGED', {
        x: t.tx,
        y: t.ty,
        oldId: currentId,
        newId: nextId,
        layer: 'fg',
      });
    }
  }

  private getWiringCallbacks(): WiringTriggerCallbacks {
    return {
      onSwapMechanismBlock: (tx, ty, oldBlockId, newBlockId) => {
        this.applyMechanismBlockSwap(tx, ty, oldBlockId, newBlockId);
      },
      onFireTrap: (tx, ty) => {
        if (!this.activeWorld || !this.dungeonSystem) {
          return;
        }
        const body = this.player?.getBody();
        const pTileX = body ? (body.x + body.width / 2) / TILE_SIZE : tx;
        const pTileY = body ? (body.y + body.height / 2) / TILE_SIZE : ty;
        const fired = this.dungeonSystem.triggerTrapAt(
          tx,
          ty,
          this.activeWorld,
          pTileX,
          pTileY,
          !this.deathState.isDead
        );
        if (fired) {
          soundEngine.playSfx('mech_click');
          this.combatVfxPool?.spawnShockwaveRing(
            (tx + 0.5) * TILE_SIZE,
            (ty + 0.5) * TILE_SIZE,
            22,
            0xf97316,
            0xfef08a,
            false,
            180
          );
        }
      },
      onWaveStarted: (_wave, triggeredCount) => {
        soundEngine.playSfx('wire_pulse');
        if (triggeredCount > 0) {
          this.markWorldDirty();
        }
      },
      onPressurePlateStep: (tx, ty) => {
        soundEngine.playSfx('mech_click');
        this.particlePool?.emitCombatSparks(
          (tx + 0.5) * TILE_SIZE,
          (ty + 0.85) * TILE_SIZE,
          'lightning',
          5
        );
      },
      onTriggerTurret: (tx, ty) => {
        this.handleWiredTurretTrigger(tx, ty);
      },
    };
  }

  private applyMechanismBlockSwap(
    tx: number,
    ty: number,
    oldBlockId: number,
    newBlockId: number
  ): void {
    if (!this.activeWorld || !this.chunkPool || !this.activeWorld.inBounds(tx, ty)) {
      return;
    }

    // Prevent closing a wooden door or solidifying a bridge right on top of the player body
    if (
      (newBlockId === BLOCK_ID.WOODEN_DOOR_CLOSED ||
        newBlockId === BLOCK_ID.MECHANICAL_BRIDGE_SOLID) &&
      this.player
    ) {
      const body = this.player.getBody();
      const left = tx * TILE_SIZE;
      const right = left + TILE_SIZE;
      const top = ty * TILE_SIZE;
      const bottom = top + TILE_SIZE;
      if (
        body.x < right &&
        body.x + body.width > left &&
        body.y < bottom &&
        body.y + body.height > top
      ) {
        return;
      }
    }

    this.activeWorld.setFg(tx, ty, newBlockId);
    this.deltaTracker?.recordChange(tx, ty, 'fg', newBlockId);
    recomputeRegion(
      this.activeWorld,
      tx - LOCAL_LIGHTING_RADIUS,
      ty - LOCAL_LIGHTING_RADIUS,
      tx + LOCAL_LIGHTING_RADIUS,
      ty + LOCAL_LIGHTING_RADIUS
    );
    const affectedChunks = getAffectedChunkCoords(
      tx,
      ty,
      LOCAL_LIGHTING_RADIUS,
      this.activeWorld.width,
      this.activeWorld.height
    );
    for (const c of affectedChunks) {
      this.chunkPool.markChunkDirty(c.cx, c.cy);
    }

    soundEngine.playSfx('mech_click');
    const wx = (tx + 0.5) * TILE_SIZE;
    const wy = (ty + 0.5) * TILE_SIZE;
    const accentColor =
      newBlockId === BLOCK_ID.MECHANICAL_LAMP_ON
        ? 0xfde047
        : newBlockId === BLOCK_ID.MECHANICAL_BRIDGE_OPEN ||
            newBlockId === BLOCK_ID.MECHANICAL_BRIDGE_SOLID
          ? 0x38bdf8
          : 0xfb923c;
    this.combatVfxPool?.spawnShockwaveRing(wx, wy, 18, accentColor, 0xffffff, false, 160);
    eventBus.emit('BLOCK_CHANGED', {
      x: tx,
      y: ty,
      oldId: oldBlockId,
      newId: newBlockId,
      layer: 'fg',
    });
  }

  private handleWirePlace(x: number, y: number): void {
    if (!this.activeWorld || !this.wiringSystem || !this.inventorySystem) {
      return;
    }
    if (!this.activeWorld.inBounds(x, y)) {
      return;
    }
    if (this.wiringSystem.hasWire(x, y)) {
      return;
    }
    if (this.inventorySystem.countItem('copper_wire') <= 0) {
      const nowMs = this.time.now;
      if (nowMs - this.wireNoticeCooldownMs >= 1600) {
        this.wireNoticeCooldownMs = nowMs;
        eventBus.emit('hud:notice', {
          message: 'Bakır Kablo kalmadı! Mekanik Tezgâhta Bakır Külçe ile üretebilirsin.',
          tone: 'warning',
        });
      }
      return;
    }
    if (!this.inventorySystem.removeItem('copper_wire', 1)) {
      return;
    }
    this.wiringSystem.placeWire(x, y);
    soundEngine.playSfx('mech_click');
    this.particlePool?.emitCombatSparks(
      (x + 0.5) * TILE_SIZE,
      (y + 0.5) * TILE_SIZE,
      'lightning',
      4
    );
    this.emitInventoryChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
  }

  private handleWireCut(x: number, y: number): void {
    if (!this.activeWorld || !this.wiringSystem || !this.inventorySystem) {
      return;
    }
    if (!this.activeWorld.inBounds(x, y)) {
      return;
    }
    if (!this.wiringSystem.removeWire(x, y)) {
      return;
    }
    const addResult = this.inventorySystem.addItem('copper_wire', 1);
    if (addResult.added < 1) {
      this.droppedItemPool?.spawnAtTile(x, y, 'copper_wire', 1);
    }
    soundEngine.playSfx('mech_click');
    this.particlePool?.emitBlockBreak((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, '#ea580c');
    this.emitInventoryChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
  }

  private handleLeverToggle(x: number, y: number): void {
    if (!this.activeWorld || !this.chunkPool || !this.wiringSystem) {
      return;
    }
    if (!this.activeWorld.inBounds(x, y)) {
      return;
    }
    const currentId = this.activeWorld.getFg(x, y);
    if (currentId !== BLOCK_ID.WALL_LEVER_OFF && currentId !== BLOCK_ID.WALL_LEVER_ON) {
      return;
    }
    const nextId =
      currentId === BLOCK_ID.WALL_LEVER_OFF ? BLOCK_ID.WALL_LEVER_ON : BLOCK_ID.WALL_LEVER_OFF;
    this.activeWorld.setFg(x, y, nextId);
    this.deltaTracker?.recordChange(x, y, 'fg', nextId);
    const affectedChunks = getAffectedChunkCoords(
      x,
      y,
      1,
      this.activeWorld.width,
      this.activeWorld.height
    );
    for (const c of affectedChunks) {
      this.chunkPool.markChunkDirty(c.cx, c.cy);
    }
    soundEngine.playSfx('mech_click');
    const isLeverOn = nextId === BLOCK_ID.WALL_LEVER_ON;
    const dungeonSwitchHandled =
      this.dungeonSystem?.notifyLeverToggled(x, y, isLeverOn, this.activeWorld) ?? false;
    if (dungeonSwitchHandled) {
      this.emitDungeonChanged();
    }
    const summary = this.wiringSystem.triggerSignalFrom(
      x,
      y,
      this.time.now,
      this.activeWorld,
      this.getWiringCallbacks(),
      isLeverOn ? 0x38bdf8 : 0xf97316
    );
    this.markWorldDirty();
    if (summary.visitedWireCount === 0 && !dungeonSwitchHandled) {
      eventBus.emit('hud:notice', {
        message: 'Şalter çevrildi — bağlı kablo hattı yok (Bakır Anahtar ile kablo döşe).',
        tone: 'info',
      });
    }
  }

  private handleTimerCycle(x: number, y: number): void {
    if (!this.activeWorld || !this.wiringSystem) {
      return;
    }
    const nextMode = this.wiringSystem.cycleTimerAt(x, y, this.activeWorld);
    if (!nextMode) {
      return;
    }
    soundEngine.playSfx('mech_click');
    this.markWorldDirty();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `⏱ Zamanlayıcı modu: ${getTimerModeLabel(nextMode)}`,
      tone: 'info',
    });
  }

  private handleDevBuildSampleCircuit(): void {
    if (!this.activeWorld || !this.chunkPool || !this.wiringSystem || !this.player) {
      return;
    }
    const body = this.player.getBody();
    const playerTileX = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const playerFeetY = Math.floor((body.y + body.height) / TILE_SIZE);

    const baseX = Math.max(4, Math.min(this.activeWorld.width - 14, playerTileX + 2));
    const floorY = Math.max(8, Math.min(this.activeWorld.height - 6, playerFeetY));

    const setTile = (tx: number, ty: number, fgId: number) => {
      if (!this.activeWorld || !this.activeWorld.inBounds(tx, ty)) {
        return;
      }
      this.activeWorld.setFg(tx, ty, fgId);
      this.deltaTracker?.recordChange(tx, ty, 'fg', fgId);
      if (fgId !== BLOCK_ID.AIR) {
        this.wiringSystem?.registerBlockPlaced(tx, ty, fgId);
        this.dungeonSystem?.handleBlockPlaced(tx, ty, fgId, 'right');
      }
    };

    // Clear a clean 11x4 gallery above floorY and build stone base + bridge pit
    for (let dx = 0; dx <= 10; dx += 1) {
      const tx = baseX + dx;
      for (let dy = -4; dy <= -1; dy += 1) {
        setTile(tx, floorY + dy, BLOCK_ID.AIR);
        if (dx >= 1 && dx <= 9 && dy >= -3) {
          this.activeWorld.setBg(tx, floorY + dy, WALL_ID.STONE_WALL);
          this.deltaTracker?.recordChange(tx, floorY + dy, 'bg', WALL_ID.STONE_WALL);
        }
      }
      if (dx >= 5 && dx <= 7) {
        // 3-tile bridge span with pit below
        setTile(tx, floorY, BLOCK_ID.MECHANICAL_BRIDGE_SOLID);
        setTile(tx, floorY + 1, BLOCK_ID.AIR);
        setTile(tx, floorY + 2, BLOCK_ID.STONE);
      } else {
        setTile(tx, floorY, BLOCK_ID.STONE);
      }
    }

    // Place mechanical workbench, triggers, and actuators
    setTile(baseX, floorY - 1, BLOCK_ID.MECHANICAL_WORKBENCH);
    setTile(baseX + 1, floorY - 1, BLOCK_ID.WALL_LEVER_OFF);
    setTile(baseX + 2, floorY - 1, BLOCK_ID.PRESSURE_PLATE);
    setTile(baseX + 3, floorY - 1, BLOCK_ID.TIMER_SWITCH);
    this.wiringSystem.setTimerModeAt(baseX + 3, floorY - 1, '3s', this.activeWorld);
    setTile(baseX + 4, floorY - 1, BLOCK_ID.WOODEN_DOOR_CLOSED);
    setTile(baseX + 4, floorY - 2, BLOCK_ID.WOODEN_DOOR_CLOSED);
    setTile(baseX + 3, floorY - 3, BLOCK_ID.MECHANICAL_LAMP_OFF);
    setTile(baseX + 6, floorY - 3, BLOCK_ID.MECHANICAL_LAMP_OFF);
    setTile(baseX + 8, floorY - 1, BLOCK_ID.DART_TRAP);

    // Connect copper wire bus along floorY - 1, up to both lamps, and down into the 3 bridge tiles
    for (let dx = 1; dx <= 8; dx += 1) {
      this.wiringSystem.placeWire(baseX + dx, floorY - 1);
    }
    this.wiringSystem.placeWire(baseX + 3, floorY - 2);
    this.wiringSystem.placeWire(baseX + 3, floorY - 3);
    this.wiringSystem.placeWire(baseX + 4, floorY - 2);
    this.wiringSystem.placeWire(baseX + 6, floorY - 2);
    this.wiringSystem.placeWire(baseX + 6, floorY - 3);
    for (let dx = 5; dx <= 7; dx += 1) {
      this.wiringSystem.placeWire(baseX + dx, floorY);
    }

    // Recompute local lighting & mark affected chunks dirty
    recomputeRegion(
      this.activeWorld,
      baseX - LOCAL_LIGHTING_RADIUS,
      floorY - 4 - LOCAL_LIGHTING_RADIUS,
      baseX + 10 + LOCAL_LIGHTING_RADIUS,
      floorY + 2 + LOCAL_LIGHTING_RADIUS
    );
    const affected = getAffectedChunkCoords(
      baseX + 5,
      floorY - 1,
      LOCAL_LIGHTING_RADIUS + 8,
      this.activeWorld.width,
      this.activeWorld.height
    );
    for (const c of affected) {
      this.chunkPool.markChunkDirty(c.cx, c.cy);
    }

    this.wireViewEnabled = true;
    this.rescanNearbyStations(true);
    this.emitCraftingChanged();

    // Immediately fire an initial pulse from the lever so the live circuit lights up!
    this.handleLeverToggle(baseX + 1, floorY - 1);
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message:
        '⚙️ Örnek Otomatik Devre kuruldu (Şalter + Basınç Plakası + 3sn Zamanlayıcı → Kapı, 2 Lamba, 3’lü Köprü ve Ok Tuzağı)!',
      tone: 'success',
    });
  }

  private renderWiringOverlay(nowMs: number): void {
    const g = this.wiringOverlayGfx;
    if (!g || !this.wiringSystem || !this.activeWorld) {
      return;
    }
    g.clear();

    const camView = this.cameras.main.worldView;
    const minTx = Math.max(0, Math.floor(camView.x / TILE_SIZE) - 1);
    const maxTx = Math.min(
      this.activeWorld.width - 1,
      Math.ceil((camView.x + camView.width) / TILE_SIZE) + 1
    );
    const minTy = Math.max(0, Math.floor(camView.y / TILE_SIZE) - 1);
    const maxTy = Math.min(
      this.activeWorld.height - 1,
      Math.ceil((camView.y + camView.height) / TILE_SIZE) + 1
    );

    const selectedSlot = this.inventorySystem?.getSelectedSlot();
    const selectedDef = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const holdingWireTool =
      selectedDef?.toolRole === 'wire_wrench' || selectedDef?.toolRole === 'wire_cutter';
    const showWireGrid = this.wireViewEnabled || holdingWireTool;

    const wiredSet = this.wiringSystem.getWiredTiles();

    // 1. Copper wire grid (rendered only in wire view or while holding wire wrench/cutter)
    if (showWireGrid && wiredSet.size > 0) {
      const half = TILE_SIZE / 2;
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        for (let tx = minTx; tx <= maxTx; tx += 1) {
          if (!wiredSet.has(`${tx},${ty}`)) {
            continue;
          }
          const cx = tx * TILE_SIZE + half;
          const cy = ty * TILE_SIZE + half;
          const mask = computeWireNeighborMask(wiredSet, tx, ty);

          // Outer dark copper conduit shadow
          g.lineStyle(4, 0x7c2d12, 0.72);
          g.beginPath();
          if (mask & WIRE_MASK_TOP) {
            g.moveTo(cx, cy);
            g.lineTo(cx, cy - half);
          }
          if (mask & WIRE_MASK_BOTTOM) {
            g.moveTo(cx, cy);
            g.lineTo(cx, cy + half);
          }
          if (mask & WIRE_MASK_LEFT) {
            g.moveTo(cx, cy);
            g.lineTo(cx - half, cy);
          }
          if (mask & WIRE_MASK_RIGHT) {
            g.moveTo(cx, cy);
            g.lineTo(cx + half, cy);
          }
          g.strokePath();

          // Inner bright copper trace
          g.lineStyle(2, 0xfb923c, 0.92);
          g.beginPath();
          if (mask & WIRE_MASK_TOP) {
            g.moveTo(cx, cy);
            g.lineTo(cx, cy - half);
          }
          if (mask & WIRE_MASK_BOTTOM) {
            g.moveTo(cx, cy);
            g.lineTo(cx, cy + half);
          }
          if (mask & WIRE_MASK_LEFT) {
            g.moveTo(cx, cy);
            g.lineTo(cx - half, cy);
          }
          if (mask & WIRE_MASK_RIGHT) {
            g.moveTo(cx, cy);
            g.lineTo(cx + half, cy);
          }
          g.strokePath();

          // Center junction node
          g.fillStyle(0xfdba74, 0.95);
          g.fillCircle(cx, cy, mask === 0 ? 3 : 2.3);
        }
      }
    }

    // 2. Always render active Mechanical Lamp halos in camera bounds
    const lampPulse = 0.85 + Math.sin(nowMs * 0.005) * 0.15;
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        if (this.activeWorld.getFg(tx, ty) === BLOCK_ID.MECHANICAL_LAMP_ON) {
          const cx = tx * TILE_SIZE + TILE_SIZE / 2;
          const cy = ty * TILE_SIZE + TILE_SIZE / 2;
          g.fillStyle(0xfef08a, 0.14 * lampPulse);
          g.fillCircle(cx, cy, 22);
          g.fillStyle(0xfde047, 0.24 * lampPulse);
          g.fillCircle(cx, cy, 11);
        }
      }
    }

    // 3. Always render Timer Switch animated LEDs
    for (const timer of this.wiringSystem.getTimers().values()) {
      if (
        timer.tileX < minTx ||
        timer.tileX > maxTx ||
        timer.tileY < minTy ||
        timer.tileY > maxTy
      ) {
        continue;
      }
      const cx = timer.tileX * TILE_SIZE + TILE_SIZE / 2;
      const cy = timer.tileY * TILE_SIZE + 5;
      if (timer.mode === 'off') {
        g.fillStyle(0x991b1b, 0.75);
        g.fillCircle(cx, cy, 2);
      } else {
        const blinkPeriod = timer.mode === '1s' ? 260 : 520;
        const lit = Math.floor(nowMs / blinkPeriod) % 2 === 0;
        const ledColor = timer.mode === '1s' ? 0x38bdf8 : 0xfacc15;
        g.fillStyle(ledColor, lit ? 0.95 : 0.35);
        g.fillCircle(cx, cy, lit ? 3.2 : 2.2);
        if (lit) {
          g.lineStyle(1, 0xffffff, 0.8);
          g.strokeCircle(cx, cy, 4.5);
        }
      }
    }

    // 4. Always render Pressure Plate depressed flash
    for (const plate of this.wiringSystem.getPressurePlates().values()) {
      if (
        plate.pressedVisualMs <= 0 ||
        plate.tileX < minTx ||
        plate.tileX > maxTx ||
        plate.tileY < minTy ||
        plate.tileY > maxTy
      ) {
        continue;
      }
      const alpha = Math.min(1, plate.pressedVisualMs / 220);
      g.fillStyle(0xfde047, 0.75 * alpha);
      g.fillRect(
        plate.tileX * TILE_SIZE + 2,
        (plate.tileY + 1) * TILE_SIZE - 4,
        TILE_SIZE - 4,
        3
      );
    }

    // 5. Always render animated travelling signal pulse waves
    const waves = this.wiringSystem.getActivePulseWaves();
    for (let w = 0; w < waves.length; w += 1) {
      const wave = waves[w];
      const progress = Math.min(1, wave.elapsedMs / Math.max(1, wave.durationMs));
      const wavefrontHop = progress * (wave.maxHop + 1.8);
      for (let i = 0; i < wave.nodes.length; i += 1) {
        const node = wave.nodes[i];
        if (node.x < minTx || node.x > maxTx || node.y < minTy || node.y > maxTy) {
          continue;
        }
        const dist = Math.abs(node.hop - wavefrontHop);
        if (dist > 1.85) {
          continue;
        }
        const intensity = Math.max(0, 1 - dist / 1.85);
        const cx = node.x * TILE_SIZE + TILE_SIZE / 2;
        const cy = node.y * TILE_SIZE + TILE_SIZE / 2;
        g.fillStyle(wave.colorHex, 0.35 * intensity);
        g.fillCircle(cx, cy, 4 + intensity * 4.5);
        g.fillStyle(0xffffff, 0.85 * intensity);
        g.fillCircle(cx, cy, 1.5 + intensity * 2);
      }
    }
  }

  private handleCheckCurrentHousing(): void {
    if (!this.activeWorld || !this.npcSystem) {
      return;
    }
    const tile = this.getPlayerCenterTile();
    const res = this.npcSystem.checkAndRegisterHouse(this.activeWorld, tile.x, tile.y);
    this.emitNpcChanged();
    if (res.valid) {
      eventBus.emit('hud:notice', {
        message: `Geçerli konut doğrulandı! (${res.area} karo · #${res.roomId})`,
        tone: 'success',
      });
    } else {
      eventBus.emit('hud:notice', {
        message: `Konut uygun değil: ${res.missingReasons[0] ?? 'Eksik şartlar var.'}`,
        tone: 'warning',
      });
    }
  }

  /**
   * Builds a clean furnished 8x6 interior (10x8 exterior) valid house at (x0, y0)
   * and writes every tile into WorldData + WorldDeltaTracker + LightingEngine + ChunkPool.
   */
  private buildFurnishedSampleHouseAt(x0: number, y0: number): {
    readonly interiorX: number;
    readonly interiorY: number;
    readonly roomId: string;
    readonly valid: boolean;
  } | null {
    if (!this.activeWorld || !this.chunkPool || !this.npcSystem) {
      return null;
    }
    const world = this.activeWorld;
    const extW = 10; // interior x: x0+1 .. x0+8 (width 8)
    const extH = 8; // interior y: y0+1 .. y0+6 (height 6 => area 48, valid 20..300)
    const safeX0 = Math.max(4, Math.min(world.width - extW - 4, Math.floor(x0)));
    const safeY0 = Math.max(4, Math.min(world.height - extH - 4, Math.floor(y0)));

    for (let dy = 0; dy < extH; dy += 1) {
      for (let dx = 0; dx < extW; dx += 1) {
        const tx = safeX0 + dx;
        const ty = safeY0 + dy;
        const isTopOrBottom = dy === 0 || dy === extH - 1;
        const isLeftWall = dx === 0;
        const isRightWall = dx === extW - 1;
        const isDoorSlot =
          (isLeftWall || isRightWall) &&
          (dy === extH - 4 || dy === extH - 3 || dy === extH - 2);

        let fgId: number = BLOCK_ID.AIR;
        if (isDoorSlot) {
          fgId = BLOCK_ID.WOODEN_DOOR_CLOSED;
        } else if (isTopOrBottom || isLeftWall || isRightWall) {
          fgId = BLOCK_ID.STONE;
        }

        world.setFg(tx, ty, fgId);
        this.deltaTracker?.recordChange(tx, ty, 'fg', fgId);

        if (!isTopOrBottom && !isLeftWall && !isRightWall) {
          world.setBg(tx, ty, WALL_ID.STONE_WALL);
          this.deltaTracker?.recordChange(tx, ty, 'bg', WALL_ID.STONE_WALL);
        }
      }
    }

    // Place interior torch, table, and chair
    const torchX = safeX0 + 4;
    const torchY = safeY0 + 3;
    const tableX = safeX0 + 2;
    const tableY = safeY0 + extH - 2;
    const chairX = safeX0 + 3;
    const chairY = safeY0 + extH - 2;

    world.setFg(torchX, torchY, BLOCK_ID.TORCH);
    this.deltaTracker?.recordChange(torchX, torchY, 'fg', BLOCK_ID.TORCH);
    world.setFg(tableX, tableY, BLOCK_ID.WOODEN_TABLE);
    this.deltaTracker?.recordChange(tableX, tableY, 'fg', BLOCK_ID.WOODEN_TABLE);
    world.setFg(chairX, chairY, BLOCK_ID.WOODEN_CHAIR);
    this.deltaTracker?.recordChange(chairX, chairY, 'fg', BLOCK_ID.WOODEN_CHAIR);

    // Ensure solid foundation below floor so structure sits naturally on terrain
    for (let dx = 0; dx < extW; dx += 1) {
      const fx = safeX0 + dx;
      const fy = safeY0 + extH;
      if (world.inBounds(fx, fy) && world.getFg(fx, fy) === BLOCK_ID.AIR) {
        world.setFg(fx, fy, BLOCK_ID.DIRT);
        this.deltaTracker?.recordChange(fx, fy, 'fg', BLOCK_ID.DIRT);
      }
    }

    recomputeRegion(
      world,
      safeX0 - LOCAL_LIGHTING_RADIUS,
      safeY0 - LOCAL_LIGHTING_RADIUS,
      safeX0 + extW + LOCAL_LIGHTING_RADIUS,
      safeY0 + extH + LOCAL_LIGHTING_RADIUS
    );

    const affected = getAffectedChunkCoords(
      safeX0 + Math.floor(extW / 2),
      safeY0 + Math.floor(extH / 2),
      LOCAL_LIGHTING_RADIUS + extW,
      world.width,
      world.height
    );
    for (const c of affected) {
      this.chunkPool.markChunkDirty(c.cx, c.cy);
    }

    this.explorationSystem?.markMapDirty();
    this.emitExplorationChanged();

    const interiorX = safeX0 + 5;
    const interiorY = safeY0 + extH - 2;
    const check = this.npcSystem.checkAndRegisterHouse(world, interiorX, interiorY);

    return {
      interiorX,
      interiorY,
      roomId: check.roomId,
      valid: check.valid,
    };
  }

  private handleDevBuildSampleHouse(): void {
    if (!this.activeWorld || !this.player || !this.npcSystem) {
      return;
    }
    const tile = this.getPlayerCenterTile();
    // Place house so player stands directly inside on the floor
    const built = this.buildFurnishedSampleHouseAt(tile.x - 5, tile.y - 6);
    if (!built) {
      return;
    }
    const standPos = getSpawnPixelPosition({ x: built.interiorX, y: built.interiorY });
    this.player.reset(standPos.x, standPos.y);
    this.cameras.main.centerOn(standPos.x + 6, standPos.y - 24);
    this.chunkPool?.primeVisible(this.cameras.main);
    this.emitNpcChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: built.valid
        ? `Örnek geçerli ev inşa edildi (48 karo · #${built.roomId})!`
        : 'Örnek ev inşa edildi ancak doğrulama başarısız oldu.',
      tone: built.valid ? 'success' : 'warning',
    });
  }

  private handleDevHouseAllNpcs(): void {
    if (!this.activeWorld || !this.player || !this.npcSystem) {
      return;
    }
    const npcIds: readonly NpcId[] = ['guide', 'merchant', 'blacksmith'];
    const baseTile = this.getPlayerCenterTile();

    // Ensure at least 3 distinct valid houses exist (build side-by-side rooms if needed)
    let validHouses = this.npcSystem.getValidatedHouses();
    let offsetIndex = 0;
    while (validHouses.length < npcIds.length && offsetIndex < 6) {
      const originX = baseTile.x - 5 + offsetIndex * 10;
      const originY = baseTile.y - 6;
      const built = this.buildFurnishedSampleHouseAt(originX, originY);
      offsetIndex += 1;
      if (built && offsetIndex === 1) {
        const standPos = getSpawnPixelPosition({ x: built.interiorX, y: built.interiorY });
        this.player.reset(standPos.x, standPos.y);
        this.cameras.main.centerOn(standPos.x + 6, standPos.y - 24);
      }
      validHouses = this.npcSystem.getValidatedHouses();
    }

    const ctx = this.getNpcEligibilityContext();
    let housedNow = 0;
    for (let i = 0; i < npcIds.length && i < validHouses.length; i += 1) {
      const res = this.npcSystem.assignNpcToHouse(npcIds[i], validHouses[i].roomId, ctx, true);
      if (res.ok) {
        housedNow += 1;
      }
    }

    this.chunkPool?.primeVisible(this.cameras.main);
    this.emitNpcChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `${housedNow}/3 NPC geçerli evlere yerleştirildi — Yerleşim seviyesi güncellendi!`,
      tone: 'success',
    });
  }

  private handleDevHouseAll7Npcs(): void {
    if (!this.activeWorld || !this.player || !this.npcSystem) {
      return;
    }
    const npcIds: readonly NpcId[] = [
      'guide',
      'merchant',
      'blacksmith',
      'alchemist',
      'mage',
      'guard',
      'fisherman',
    ];
    const baseTile = this.getPlayerCenterTile();

    let validHouses = this.npcSystem.getValidatedHouses();
    let offsetIndex = 0;
    while (validHouses.length < npcIds.length && offsetIndex < 14) {
      const originX = baseTile.x - 15 + offsetIndex * 10;
      const originY = baseTile.y - 6;
      const built = this.buildFurnishedSampleHouseAt(originX, originY);
      offsetIndex += 1;
      if (built && offsetIndex === 1) {
        const standPos = getSpawnPixelPosition({ x: built.interiorX, y: built.interiorY });
        this.player.reset(standPos.x, standPos.y);
        this.cameras.main.centerOn(standPos.x + 6, standPos.y - 24);
      }
      validHouses = this.npcSystem.getValidatedHouses();
    }

    const ctx = this.getNpcEligibilityContext();
    let housedNow = 0;
    for (let i = 0; i < npcIds.length && i < validHouses.length; i += 1) {
      const res = this.npcSystem.assignNpcToHouse(npcIds[i], validHouses[i].roomId, ctx, true);
      if (res.ok) {
        housedNow += 1;
      }
    }

    this.chunkPool?.primeVisible(this.cameras.main);
    this.emitNpcChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `${housedNow}/7 yerleşik NPC evlere yerleştirildi — Şehir seviyesine ulaşıldı!`,
      tone: 'success',
    });
  }

  private isPlayerInBlock(blockId: number): boolean {
    if (!this.player || !this.activeWorld) {
      return false;
    }
    const body = this.player.getBody();
    const minTx = Math.floor((body.x + 2) / TILE_SIZE);
    const maxTx = Math.floor((body.x + body.width - 2) / TILE_SIZE);
    const minTy = Math.floor((body.y + 4) / TILE_SIZE);
    const maxTy = Math.floor((body.y + body.height - 2) / TILE_SIZE);
    const minLiquidLevel = blockId === BLOCK_ID.WATER ? 3 : blockId === BLOCK_ID.LAVA ? 1 : 0;
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        if (this.activeWorld.inBounds(tx, ty) && this.activeWorld.getFg(tx, ty) === blockId) {
          if (minLiquidLevel > 0 && this.activeWorld.getLiquidLevel(tx, ty) < minLiquidLevel) {
            continue;
          }
          return true;
        }
      }
    }
    return false;
  }

  private stepLiquidPlayerHazards(dtMs: number): boolean {
    if (!this.player || !this.activeWorld || !this.characterStats) {
      return false;
    }
    let changed = false;
    const body = this.player.getBody();
    const headTx = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const headTy = Math.floor((body.y + 6) / TILE_SIZE);
    const nowSubmerged =
      this.activeWorld.inBounds(headTx, headTy) &&
      this.activeWorld.getFg(headTx, headTy) === BLOCK_ID.WATER &&
      this.activeWorld.getLiquidLevel(headTx, headTy) >= 4;

    if (this.waterBreathingRemainingMs > 0) {
      this.waterBreathingRemainingMs = Math.max(0, this.waterBreathingRemainingMs - dtMs);
      const nextWbSec = Math.ceil(this.waterBreathingRemainingMs / 1000);
      if (nextWbSec !== this.lastEmittedWaterBreathingSec) {
        this.lastEmittedWaterBreathingSec = nextWbSec;
        changed = true;
      }
    }

    if (nowSubmerged !== this.isPlayerSubmerged) {
      this.isPlayerSubmerged = nowSubmerged;
      changed = true;
    }

    if (
      nowSubmerged &&
      this.waterBreathingRemainingMs <= 0 &&
      !this.activeAccessoryAbilities.unlimitedBreath
    ) {
      this.breathMs = Math.max(0, this.breathMs - dtMs);
      if (this.breathMs <= 0) {
        this.drowningTickAccumMs += dtMs;
        if (this.drowningTickAccumMs >= 1000) {
          this.drowningTickAccumMs -= 1000;
          if (!this.godModeEnabled) {
            this.characterStats.applyDamage(10);
            this.playerCombat?.showPlayerFloatingText(this.player, '-10 Boğulma', '#38bdf8');
            this.player.triggerFlash(0x38bdf8, 120);
            this.player.triggerHurtAnim(220);
            soundEngine.playSfx('player_hurt');
            this.checkPlayerDeath('Boğulma');
            changed = true;
          }
        }
      }
    } else {
      this.drowningTickAccumMs = 0;
      if (this.breathMs < 10_000) {
        this.breathMs = Math.min(10_000, this.breathMs + dtMs * 3.5);
      }
    }

    const breathPct = Math.round((this.breathMs / 10_000) * 100);
    if (
      Math.abs(breathPct - this.lastEmittedBreathPct) >= 2 ||
      (breathPct === 100 && this.lastEmittedBreathPct !== 100) ||
      (breathPct === 0 && this.lastEmittedBreathPct !== 0)
    ) {
      this.lastEmittedBreathPct = breathPct;
      changed = true;
    }

    if (this.isPlayerInBlock(BLOCK_ID.LAVA)) {
      this.lavaHazardTickAccumMs += dtMs;
      if (this.lavaHazardTickAccumMs >= 650) {
        this.lavaHazardTickAccumMs -= 650;
        if (!this.godModeEnabled) {
          const derived = this.characterStats.getDerivedStats();
          const resistances =
            this.spellSystem?.getPlayerResistances(derived.equipmentResistances) ??
            derived.equipmentResistances;
          const dmgResult = calculateDamage({
            baseDamage: 14,
            damageType: 'fire',
            targetDefense: derived.defense,
            targetResistances: resistances,
            critChance: 0,
          });
          const lavaBiomePotions = aggregateBiomePotionBuffs(this.activeFoodBuffs);
          const effectiveLavaMult =
            Math.min(
              this.activeAccessoryAbilities.lavaDamageMultiplier,
              this.activeCompanionBonuses.lavaDamageMultiplier
            ) *
            Math.max(0.1, 1 - (derived.setEtherLavaResistRatio ?? 0)) *
            Math.max(0.1, 1 - lavaBiomePotions.fireLavaResistRatio);
          const finalDmg = Math.max(
            1,
            Math.round(dmgResult.finalDamage * effectiveLavaMult)
          );
          this.characterStats.applyDamage(finalDmg);
          if (!derived.setBurnImmune) {
            this.playerStatuses?.apply({ id: 'burning', durationMs: 3500, power: 1 });
          }
          this.playerCombat?.showPlayerFloatingText(this.player, `-${finalDmg} Lav`, '#fb923c');
          this.player.triggerFlash(0xf97316, 140);
          this.player.triggerHurtAnim(220);
          this.particlePool?.emitCombatSparks(
            body.x + body.width / 2,
            body.y + body.height / 2,
            'fire',
            8
          );
          soundEngine.playSfx('player_hurt');
          this.checkPlayerDeath('Lav Havuzu');
          changed = true;
        }
      }
    } else {
      this.lavaHazardTickAccumMs = 0;
    }

    if (this.isPlayerInBlock(BLOCK_ID.ETHER_POOL_BLOCK)) {
      this.etherHazardTickAccumMs += dtMs;
      if (this.etherHazardTickAccumMs >= 650) {
        this.etherHazardTickAccumMs -= 650;
        if (!this.godModeEnabled) {
          const derived = this.characterStats.getDerivedStats();
          const resistances =
            this.spellSystem?.getPlayerResistances(derived.equipmentResistances) ??
            derived.equipmentResistances;
          const dmgResult = calculateDamage({
            baseDamage: 16,
            damageType: 'lightning',
            targetDefense: derived.defense,
            targetResistances: resistances,
            critChance: 0,
          });
          const etherMult =
            Math.max(0.1, 1 - (derived.setEtherLavaResistRatio ?? 0)) *
            Math.max(0.1, 1 - this.activeAccessoryAbilities.etherDamageReductionRatio);
          const finalDmg = Math.max(1, Math.round(dmgResult.finalDamage * etherMult));
          this.characterStats.applyDamage(finalDmg);
          this.playerStatuses?.apply({ id: 'shocked', durationMs: 2800, power: 1 });
          this.playerCombat?.showPlayerFloatingText(this.player, `-${finalDmg} Eter`, '#2dd4bf');
          this.player.triggerFlash(0x2dd4bf, 140);
          this.player.triggerHurtAnim(220);
          this.particlePool?.emitCombatSparks(
            body.x + body.width / 2,
            body.y + body.height / 2,
            'lightning',
            8
          );
          soundEngine.playSfx('player_hurt');
          this.checkPlayerDeath('Eter Havuzu');
          changed = true;
        }
      }
    } else {
      this.etherHazardTickAccumMs = 0;
    }

    return changed;
  }

  private handleBucketUse(tileX: number, tileY: number, itemId: string): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.liquidSystem ||
      !this.inventorySystem ||
      !this.player ||
      !this.activeWorld
    ) {
      return;
    }
    const body = this.player.getBody();
    if (!isTileInReach(body, tileX, tileY, INTERACTION_REACH_TILES, TILE_SIZE)) {
      return;
    }
    const selectedSlot = this.inventorySystem.getSelectedSlot();
    if (!selectedSlot || selectedSlot.itemId !== itemId) {
      return;
    }
    const itemDef = getItemById(itemId);
    if (!itemDef || itemDef.toolRole !== 'bucket' || !itemDef.bucketContents) {
      return;
    }

    const res = this.liquidSystem.useBucket(tileX, tileY, itemDef.bucketContents);
    if (!res.ok || !res.nextBucketItemId) {
      return;
    }

    const selIdx = this.inventorySystem.getSelectedIndex();
    if (selectedSlot.count === 1) {
      this.inventorySystem.setHotbarSlot(selIdx, {
        itemId: res.nextBucketItemId,
        count: 1,
        rarity: getItemById(res.nextBucketItemId)?.baseRarity ?? 'common',
        upgradeLevel: 0,
      });
    } else if (this.inventorySystem.consumeSelectedItem(1)) {
      const added = this.inventorySystem.addItem(res.nextBucketItemId, 1);
      if (added.leftover > 0) {
        this.droppedItemPool?.spawnAtTile(tileX, tileY, res.nextBucketItemId, added.leftover);
      }
    }

    const wx = (tileX + 0.5) * TILE_SIZE;
    const wy = (tileY + 0.5) * TILE_SIZE;
    this.particlePool?.emitCombatSparks(
      wx,
      wy,
      itemDef.bucketContents === 'lava' ? 'fire' : 'water',
      6
    );
    soundEngine.playSfx('block_place');

    if (res.obsidianFormed.length > 0) {
      eventBus.emit('hud:notice', {
        message: 'Su ile Lav temas etti — Obsidyen oluştu!',
        tone: 'success',
      });
    }

    this.explorationSystem?.markMapDirty();
    this.emitExplorationChanged();
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
  }

  private handleApplyEnchant(targetRef: SlotRef, enchantId: EnchantId): void {
    if (!this.inventorySystem || !this.characterStats) {
      return;
    }
    const result = applyEnchantToSlot({
      targetRef,
      enchantId,
      inventory: this.inventorySystem,
      wallet: this.wallet,
    });
    if (!result.ok || !result.enchant || !result.itemId) {
      eventBus.emit('hud:notice', {
        message: result.reason ?? 'Efsun uygulanamadı.',
        tone: 'warning',
      });
      return;
    }

    this.wallet = result.nextWallet;
    this.characterStats.recalculate(this.inventorySystem.getEquipment());
    soundEngine.playSfx('level_up', { fromUserGesture: true });

    if (this.player) {
      const body = this.player.getBody();
      this.particlePool?.emitCelebration(
        body.x + body.width / 2,
        body.y + body.height / 2,
        0xa855f7,
        16
      );
      this.playerCombat?.showPlayerFloatingText(
        this.player,
        `✦ ${result.enchant.name}`,
        '#c084fc'
      );
    }

    const itemName = getItemById(result.itemId)?.name ?? result.itemId;
    eventBus.emit('ENCHANT_APPLIED', {
      itemId: result.itemId,
      enchantId: result.enchant.id,
      enchantName: result.enchant.name,
    });
    eventBus.emit('hud:notice', {
      message: `${itemName} üzerine "${result.enchant.name}" efsunu işlendi!`,
      tone: 'success',
    });

    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
  }

  private findSafeMerchantSurfaceTile(): TilePoint | null {
    if (!this.activeWorld || !this.activeWorldResult) {
      return null;
    }
    const baseTile = this.player
      ? this.getPlayerCenterTile()
      : { x: this.activeWorldResult.spawnTile.x, y: this.activeWorldResult.spawnTile.y };
    const dummyTarget = this.trainingDummy?.getHitTarget();
    const dummyTileX = dummyTarget ? Math.floor(dummyTarget.x / TILE_SIZE) : null;
    const offsets = [-5, -6, 7, -4, 8, -8, -3, 9, -2, 0];
    for (const dx of offsets) {
      const tx = Math.max(4, Math.min(this.activeWorld.width - 5, baseTile.x + dx));
      if (dummyTileX !== null && Math.abs(tx - dummyTileX) < 3) {
        continue;
      }
      for (let dy = -8; dy <= 10; dy += 1) {
        const ty = baseTile.y + dy;
        if (ty < 3 || ty >= this.activeWorld.height - 3) {
          continue;
        }
        const curr = this.activeWorld.getFg(tx, ty);
        const above = this.activeWorld.getFg(tx, ty - 1);
        const below = this.activeWorld.getFg(tx, ty + 1);
        if (
          curr === BLOCK_ID.AIR &&
          above === BLOCK_ID.AIR &&
          below !== BLOCK_ID.AIR &&
          below !== BLOCK_ID.WATER &&
          below !== BLOCK_ID.LAVA
        ) {
          return { tileX: tx, tileY: ty };
        }
      }
    }
    return {
      tileX: this.activeWorldResult.spawnTile.x,
      tileY: this.activeWorldResult.spawnTile.y,
    };
  }

  private collectProtectedMeteorBlocks(): TilePoint[] {
    const protectedPoints: TilePoint[] = [];
    if (this.chestSystem) {
      for (const chest of this.chestSystem.serializeAll()) {
        protectedPoints.push({ tileX: chest.x, tileY: chest.y });
      }
    }
    if (this.explorationSystem) {
      for (const ws of this.explorationSystem.getSnapshot().waystones) {
        protectedPoints.push({ tileX: ws.tileX, tileY: ws.tileY });
      }
    }
    return protectedPoints;
  }

  private executeSafeMeteorStrike(): boolean {
    if (!this.activeWorld || !this.activeWorldResult || !this.worldEventSystem) {
      return false;
    }

    const dungeonBounds: TileBoxBounds[] = gameManager
      .getActiveDungeonStructures()
      .map((d) => ({ ...d.bounds }));
    const playerTile = this.player ? this.getPlayerCenterTile() : this.activeWorldResult.spawnTile;

    const spot = findSafeMeteorLandingTile(this.activeWorld, {
      spawnTile: {
        tileX: this.activeWorldResult.spawnTile.x,
        tileY: this.activeWorldResult.spawnTile.y,
      },
      npcHomes: this.npcSystem?.getHousedHomePoints() ?? [],
      protectedBlocks: this.collectProtectedMeteorBlocks(),
      dungeonBounds,
      preferredNearX: playerTile.x,
    });

    if (!spot) {
      eventBus.emit('hud:notice', {
        message: 'Meteor güvenli iniş noktası bulamadı ve gökyüzünde dağıldı.',
        tone: 'info',
      });
      return false;
    }

    const crater = carveMeteorCrater(this.activeWorld, spot.tileX, spot.surfaceY);
    if (crater.modifiedTiles.length === 0) {
      return false;
    }

    for (const change of crater.modifiedTiles) {
      this.deltaTracker?.recordChange(change.x, change.y, 'fg', change.newId);
    }

    recomputeRegion(
      this.activeWorld,
      crater.minX - LOCAL_LIGHTING_RADIUS,
      crater.minY - LOCAL_LIGHTING_RADIUS,
      crater.maxX + LOCAL_LIGHTING_RADIUS,
      crater.maxY + LOCAL_LIGHTING_RADIUS
    );

    const affectedChunks = new Set<string>();
    for (const change of crater.modifiedTiles) {
      for (const chunk of getAffectedChunkCoords(
        change.x,
        change.y,
        LOCAL_LIGHTING_RADIUS,
        this.activeWorld.width,
        this.activeWorld.height
      )) {
        const key = `${chunk.cx},${chunk.cy}`;
        if (!affectedChunks.has(key)) {
          affectedChunks.add(key);
          this.chunkPool?.markChunkDirty(chunk.cx, chunk.cy);
        }
      }
    }

    this.explorationSystem?.markMapDirty();
    this.emitExplorationChanged();
    this.worldEventSystem.recordMeteorImpact();

    const endWorldX = (spot.tileX + 0.5) * TILE_SIZE;
    const endWorldY = (spot.surfaceY + 0.5) * TILE_SIZE;
    this.activeMeteorVisuals.push({
      startX: endWorldX - 180,
      startY: endWorldY - 260,
      endX: endWorldX,
      endY: endWorldY,
      elapsedSec: 0,
      durationSec: 1.25,
    });
    if (this.activeMeteorVisuals.length > 4) {
      this.activeMeteorVisuals.shift();
    }

    eventBus.emit('hud:notice', {
      message: `☄ Meteor düştü (${spot.tileX}, ${spot.surfaceY}) — ${crater.oreCount} Meteor Cevheri oluştu!`,
      tone: 'warning',
    });
    this.emitSnapshot(this.time.now, true);
    return true;
  }

  private handleDevTriggerWorldEvent(eventId: WorldEventId, stormElement?: BaseElementId): void {
    if (!this.worldEventSystem) {
      return;
    }
    const merchantTile =
      eventId === 'traveling_merchant' ? this.findSafeMerchantSurfaceTile() : null;
    const res = this.worldEventSystem.tryStartEvent(
      eventId,
      {
        isNight: gameManager.getGameTime().isNight,
        isBossActive: this.bossEntity?.isActive() ?? false,
        worldFlags: new Set(this.bossSystem?.getWorldFlags() ?? []),
      },
      {
        bypassPreconditions: true,
        stormElement,
        merchantTile,
        skipWarning: true,
      }
    );

    if (!res.ok) {
      eventBus.emit('hud:notice', {
        message: res.reason ?? 'Dünya olayı başlatılamadı.',
        tone: 'warning',
      });
      return;
    }

    if (eventId === 'traveling_merchant') {
      this.emitNpcChanged();
    } else if (eventId === 'meteor_shower') {
      this.executeSafeMeteorStrike();
    }

    this.emitWorldEventsChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private stepWorldEvents(dtSec: number, dtMs: number): void {
    if (!this.worldEventSystem) {
      return;
    }
    const isNight = gameManager.getGameTime().isNight;
    const isBossActive = this.bossEntity?.isActive() ?? false;
    const worldFlags = new Set(this.bossSystem?.getWorldFlags() ?? []);
    const eventCtx = { isNight, isBossActive, worldFlags };

    const tickRes = this.worldEventSystem.tick(dtSec, eventCtx);
    if (tickRes.shouldDropMeteor) {
      this.executeSafeMeteorStrike();
    }
    if (tickRes.merchantArrived) {
      const tile = this.findSafeMerchantSurfaceTile();
      if (tile) {
        this.worldEventSystem.setPendingMerchantTile(tile);
      }
      this.emitNpcChanged();
    } else if (tickRes.merchantDeparted) {
      this.emitNpcChanged();
    }

    const snap = this.worldEventSystem.getSnapshot();
    if (snap.activeMajor || snap.activeMinor) {
      this.worldEventEmitAccumulatorMs += dtMs;
      if (this.worldEventEmitAccumulatorMs >= 500) {
        this.worldEventEmitAccumulatorMs = 0;
        this.emitWorldEventsChanged();
      }
    } else {
      this.worldEventEmitAccumulatorMs = 0;
    }

    // v1.8.1 Thunderstorm World Event periodic 5-9s sky lightning flashes + thunder SFX (strictly open-air surface/sky only)
    if (snap.isThunderstormActive) {
      this.thunderstormFlashCooldownSec -= dtSec;
      if (this.thunderstormFlashCooldownSec <= 0) {
        this.thunderstormFlashCooldownSec = 5 + Math.random() * 4;
        const isOpenAir = !this.isPlayerUndergroundOrSheltered();
        if (isOpenAir) {
          this.thunderstormFlashAlpha =
            this.currentGraphicsQuality === 'performance' ? 0.08 : 0.18;
          this.parallaxBg?.triggerLightningFlash();
          if (gameManager.isPlaying()) {
            soundEngine.playSfx('thunder_crack');
          }
        }
      }
      if (this.thunderstormFlashAlpha > 0) {
        this.thunderstormFlashAlpha = Math.max(0, this.thunderstormFlashAlpha - dtSec * 0.85);
      }
    } else {
      this.thunderstormFlashAlpha = 0;
      this.thunderstormFlashCooldownSec = 2.6;
    }

    // Gentle, non-intrusive natural event roll every ~120s when no boss active
    if (!isBossActive) {
      this.worldEventAmbientRollCooldownSec -= dtSec;
      if (this.worldEventAmbientRollCooldownSec <= 0) {
        this.worldEventAmbientRollCooldownSec = 120;
        if (!snap.activeMajor && isNight && Math.random() < 0.2) {
          const id: WorldEventId =
            worldFlags.has('root_guardian_defeated') && Math.random() < 0.45
              ? 'blood_night'
              : 'meteor_shower';
          this.worldEventSystem.tryStartEvent(id, eventCtx);
        } else if (!snap.activeMajor && this.activeWorld && this.player) {
          const pTile = this.getPlayerCenterTile();
          const curBiome = getBiomeByNumericId(
            this.activeWorld.getBiomeId(pTile.x, pTile.y)
          ).id;
          const thunderstormChance = curBiome === 'storm_peaks' ? 0.28 : 0.07;
          const blizzardChance = curBiome === 'frost_glacier' ? 0.24 : 0.06;
          if (Math.random() < thunderstormChance) {
            this.worldEventSystem.tryStartEvent('thunderstorm_event', eventCtx);
          } else if (Math.random() < blizzardChance) {
            this.worldEventSystem.tryStartEvent('blizzard_event', eventCtx);
          } else if (!snap.activeMinor && !isNight && Math.random() < 0.16) {
            this.worldEventSystem.tryStartEvent('traveling_merchant', eventCtx, {
              merchantTile: this.findSafeMerchantSurfaceTile(),
            });
          }
        } else if (!snap.activeMinor && !isNight && Math.random() < 0.16) {
          this.worldEventSystem.tryStartEvent('traveling_merchant', eventCtx, {
            merchantTile: this.findSafeMerchantSurfaceTile(),
          });
        }
      }
    }

    // v3.5.0: Blood Moon natural night trigger, dawn completion, natural Elemental Invasion roll, & Meteor Head crater spawns
    const curTime = gameManager.getGameTime();
    const v350State = this.worldEventSystem.getWorldEventState();

    if (this.meteorSkyFlashAlpha > 0) {
      this.meteorSkyFlashAlpha = Math.max(0, this.meteorSkyFlashAlpha - dtSec * 1.15);
    }

    if (shouldEndBloodMoonAtDawn(v350State, curTime.minuteOfDay, isNight)) {
      this.worldEventSystem.completeV350BloodMoonAtDawn();
      this.bloodMoonKillCount = 0;
      this.achievementStats = {
        ...this.achievementStats,
        bloodMoonsSurvived: this.achievementStats.bloodMoonsSurvived + 1,
      };
      this.evaluateAndBroadcastAchievements(this.time.now, false);
      eventBus.emit('QUEST_MILESTONE', { milestoneId: 'blood_moon_survived', count: 1 });
      this.emitWorldEventsChanged();
      this.emitSnapshot(this.time.now, true);
      this.markWorldDirty();
      eventBus.emit('hud:notice', {
        message: '☀ Şafak söktü — Kanlı Ay sona erdi!',
        tone: 'success',
      });
    } else if (
      !isBossActive &&
      canTriggerBloodMoon(v350State, {
        day: curTime.day,
        isNight,
        rng: () => 0,
      }).allowed
    ) {
      this.worldEventSystem.markBloodMoonCheckedDay(curTime.day);
      if (Math.random() < BLOOD_MOON_NATURAL_CHANCE) {
        this.startV350BloodMoonEvent(false);
      }
    } else if (
      !isNight &&
      !isBossActive &&
      v350State.activeEvent === 'none' &&
      curTime.day >= 3 &&
      curTime.day !== this.lastInvasionRollDay &&
      curTime.minuteOfDay >= 540 &&
      curTime.minuteOfDay <= 900 &&
      worldFlags.has('root_guardian_defeated')
    ) {
      this.lastInvasionRollDay = curTime.day;
      if (Math.random() < 0.08) {
        this.startV350ElementalInvasionEvent(false);
      }
    }

    // v3.5.0: Meteor Head proximity spawns near any registered crater on surface (pool cap <= 24)
    if (
      v350State.meteorSites.length > 0 &&
      this.activeWorld &&
      this.player &&
      this.enemyPool &&
      gameManager.isPlaying() &&
      !this.deathState.isDead
    ) {
      const pTile = this.getPlayerCenterTile();
      const pLayer = this.activeWorld.getLayerAtY(pTile.y);
      if (
        pLayer === 'surface' &&
        isNearMeteorSite(pTile.x, v350State.meteorSites, METEOR_HEAD_PROXIMITY_TILES)
      ) {
        this.meteorHeadSpawnTimerMs -= dtMs;
        if (this.meteorHeadSpawnTimerMs <= 0) {
          this.meteorHeadSpawnTimerMs = 5600;
          if (
            this.enemyPool.getActiveCount() < this.enemyPool.getCapacity() &&
            this.enemyPool.countActiveByEnemyId('meteor_head') < 3
          ) {
            const side = Math.random() < 0.5 ? -1 : 1;
            const spawnX = Math.max(
              6,
              Math.min(this.activeWorld.width - 7, pTile.x + side * (11 + Math.floor(Math.random() * 7)))
            );
            const spawnY = Math.max(4, pTile.y - 4 - Math.floor(Math.random() * 4));
            this.enemyPool.spawnEnemy('meteor_head', spawnX, spawnY, false);
          }
        }
      }
    }
  }

  private handleUseWorldEventSummonItem(
    itemId: string,
    kind: 'blood_moon' | 'elemental_invasion' | 'meteor'
  ): void {
    if (!this.inventorySystem || !this.worldEventSystem) {
      return;
    }
    const selected = this.inventorySystem.getSelectedSlot();
    if (!selected || selected.itemId !== itemId) {
      return;
    }
    const v350State = this.worldEventSystem.getWorldEventState();

    if (kind === 'blood_moon') {
      if (!gameManager.getGameTime().isNight) {
        eventBus.emit('hud:notice', {
          message: '🩸 Kanlı Mühür yalnızca gece kullanılabilir!',
          tone: 'warning',
        });
        return;
      }
      if (v350State.activeEvent !== 'none') {
        eventBus.emit('hud:notice', {
          message: 'Zaten aktif bir dünya olayı sürüyor!',
          tone: 'warning',
        });
        return;
      }
      if (!this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      this.startV350BloodMoonEvent(false);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      return;
    }

    if (kind === 'elemental_invasion') {
      if (v350State.activeEvent !== 'none') {
        eventBus.emit('hud:notice', {
          message: 'Zaten aktif bir dünya olayı sürüyor!',
          tone: 'warning',
        });
        return;
      }
      if (!this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      this.startV350ElementalInvasionEvent(false);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      return;
    }

    if (kind === 'meteor') {
      const ok = this.triggerV350SafeMeteorStrike();
      if (ok) {
        this.inventorySystem.consumeSelectedItem(1);
        this.emitInventoryChanged();
        this.emitCraftingChanged();
      }
    }
  }

  private spawnNearbyEventWave(enemyIds: readonly string[], count: number): void {
    if (!this.enemyPool || !this.activeWorld || !this.player) {
      return;
    }
    const pTile = this.getPlayerCenterTile();
    for (let i = 0; i < count; i += 1) {
      if (this.enemyPool.getActiveCount() >= this.enemyPool.getCapacity()) {
        break;
      }
      const enemyId = enemyIds[i % enemyIds.length];
      const def = enemyId ? getEnemyById(enemyId) : undefined;
      if (!def) {
        continue;
      }
      const facing: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const pos = findSafeDevSummonTile(
        this.activeWorld,
        pTile.x + facing * 4,
        pTile.y,
        facing,
        def.behavior === 'flying'
      );
      if (pos) {
        this.enemyPool.spawnEnemy(def.id, pos.tileX, pos.tileY, false);
      }
    }
  }

  private startV350BloodMoonEvent(fromDevTools: boolean): void {
    if (!this.worldEventSystem) {
      return;
    }
    if (fromDevTools && !gameManager.getGameTime().isNight) {
      gameManager.setTimeOfDay(20 * 60);
    }
    const curTime = gameManager.getGameTime();
    this.bloodMoonKillCount = 0;
    this.worldEventSystem.startV350BloodMoon(curTime.day);
    soundEngine.playSfx('event_horn');
    this.spawnNearbyEventWave(BLOOD_MOON_ENEMY_IDS, 2);
    this.emitWorldEventsChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: '🩸 Kanlı Ay yükseliyor! Gökyüzü kızıla boyandı — şafağa dek hayatta kal!',
      tone: 'warning',
    });
  }

  private startV350ElementalInvasionEvent(_fromDevTools: boolean): void {
    if (!this.worldEventSystem) {
      return;
    }
    this.worldEventSystem.startV350ElementalInvasion(DEFAULT_INVASION_TARGET_KILLS);
    soundEngine.playSfx('event_horn');
    this.spawnNearbyEventWave(INVASION_ENEMY_IDS, 2);
    this.emitWorldEventsChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `⚔ Element İstilası başladı! İstilacıları püskürt (0/${DEFAULT_INVASION_TARGET_KILLS})!`,
      tone: 'warning',
    });
  }

  private triggerV350SafeMeteorStrike(): boolean {
    if (!this.activeWorld || !this.activeWorldResult || !this.worldEventSystem) {
      return false;
    }
    const v350State = this.worldEventSystem.getWorldEventState();
    if (v350State.meteorSites.length >= MAX_METEOR_SITES) {
      eventBus.emit('hud:notice', {
        message: `☄ Bu dünyada zaten maksimum ${MAX_METEOR_SITES} göktaşı krateri mevcut.`,
        tone: 'warning',
      });
      return false;
    }

    const npcPositions = this.npcSystem?.getHousedHomePoints() ?? [];
    const protectedStationPositions = this.collectProtectedMeteorBlocks();
    const dungeonBounds = gameManager.getActiveDungeonStructures().map((d) => d.bounds);
    const preferredNearX = this.player
      ? Math.floor((this.player.getBody().x + this.player.getBody().width / 2) / TILE_SIZE)
      : this.activeWorldResult.spawnTile.x;

    const impactX = selectSafeMeteorImpactX({
      worldWidth: this.activeWorld.width,
      spawnX: this.activeWorldResult.spawnTile.x,
      npcPositions,
      protectedStationPositions,
      existingMeteorSites: v350State.meteorSites,
      dungeonBounds,
      preferredNearX,
      world: this.activeWorld,
      rng: Math.random,
    });

    if (impactX === null) {
      eventBus.emit('hud:notice', {
        message: '☄ Göktaşı güvenli iniş bölgesi bulamadı ve gökyüzünde dağıldı.',
        tone: 'info',
      });
      return false;
    }

    const surfaceY = findSurfaceSolidYForMeteor(this.activeWorld, impactX);
    if (surfaceY === null) {
      return false;
    }

    const impact = applyMeteorImpactToWorld(
      this.activeWorld,
      impactX,
      surfaceY,
      DEFAULT_METEOR_CRATER_RADIUS
    );
    if (impact.modifiedTiles.length === 0) {
      return false;
    }

    for (const change of impact.modifiedTiles) {
      this.deltaTracker?.recordChange(change.x, change.y, 'fg', change.newId);
    }

    recomputeRegion(
      this.activeWorld,
      impact.minX - LOCAL_LIGHTING_RADIUS,
      impact.minY - LOCAL_LIGHTING_RADIUS,
      impact.maxX + LOCAL_LIGHTING_RADIUS,
      impact.maxY + LOCAL_LIGHTING_RADIUS
    );

    const affectedChunks = new Set<string>();
    for (const change of impact.modifiedTiles) {
      for (const chunk of getAffectedChunkCoords(
        change.x,
        change.y,
        LOCAL_LIGHTING_RADIUS,
        this.activeWorld.width,
        this.activeWorld.height
      )) {
        const key = `${chunk.cx},${chunk.cy}`;
        if (!affectedChunks.has(key)) {
          affectedChunks.add(key);
          this.chunkPool?.markChunkDirty(chunk.cx, chunk.cy);
        }
      }
    }

    this.worldEventSystem.registerV350MeteorSite({
      x: impact.centerX,
      y: impact.surfaceY,
      radius: impact.radius,
      day: gameManager.getGameTime().day,
    });

    this.explorationSystem?.markMapDirty();
    this.emitExplorationChanged();

    // Sky flash + directional camera shake + meteor streak + SFX
    this.meteorSkyFlashAlpha = this.currentGraphicsQuality === 'performance' ? 0.2 : 0.42;
    if (settingsManager.getSettings().screenShake) {
      this.cameras.main.shake(320, 0.008);
    }
    soundEngine.playSfx('meteor_impact');

    const endWorldX = (impact.centerX + 0.5) * TILE_SIZE;
    const endWorldY = (impact.surfaceY + 0.5) * TILE_SIZE;
    this.activeMeteorVisuals.push({
      startX: endWorldX - 200,
      startY: endWorldY - 280,
      endX: endWorldX,
      endY: endWorldY,
      elapsedSec: 0,
      durationSec: 1.4,
    });
    if (this.activeMeteorVisuals.length > 4) {
      this.activeMeteorVisuals.shift();
    }

    this.emitWorldEventsChanged();
    this.emitSnapshot(this.time.now, true);
    this.markWorldDirty();
    eventBus.emit('hud:notice', {
      message: `☄ Gökyüzünden bir göktaşı düştü (${impact.centerX}, ${impact.surfaceY})! Konum Dünya Haritasına (M) işlendi.`,
      tone: 'warning',
    });
    return true;
  }

  private renderWorldEventVisuals(dtSec: number): void {
    if (this.eventOverlayGfx) {
      this.eventOverlayGfx.clear();
      const snap = this.worldEventSystem?.getSnapshot();
      const v350Event = this.worldEventSystem?.getWorldEventState().activeEvent ?? 'none';
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;
      const sheltered = this.isPlayerUndergroundOrSheltered();

      const bossSnap = this.bossEntity?.getActiveSnapshot() ?? null;
      // v2.5.1: Underground / sheltered caves are 100% isolated from surface weather & event overlays.
      const showBlizzardFx =
        (!sheltered && Boolean(snap?.isBlizzardActive)) ||
        bossSnap?.arenaEffectId === 'blizzard_chill';
      const showThunderstormFx =
        (!sheltered && Boolean(snap?.isThunderstormActive)) ||
        bossSnap?.arenaEffectId === 'supercell_storm';

      if (!sheltered && (snap?.isBloodNightActive || v350Event === 'blood_moon')) {
        this.eventOverlayGfx.fillStyle(0x991b1b, 0.16);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
        // Subtle crimson drifting embers (strictly < 60 active particles & not performance mode)
        if (
          this.particlePool &&
          gameManager.isPlaying() &&
          this.currentGraphicsQuality !== 'performance' &&
          this.particlePool.getActiveCount() < 60
        ) {
          this.bloodMoonEmberAccumMs += dtSec * 1000;
          if (this.bloodMoonEmberAccumMs >= 320) {
            this.bloodMoonEmberAccumMs = 0;
            const view = this.cameras.main.worldView;
            const wx = view.left + Math.random() * view.width;
            const wy = view.top + view.height * (0.25 + Math.random() * 0.65);
            this.particlePool.emitWeaponSpark(wx, wy, 0xf43f5e);
          }
        }
      } else if (!sheltered && v350Event === 'elemental_invasion') {
        this.eventOverlayGfx.fillStyle(0x4c1d95, 0.11);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
        if (this.currentGraphicsQuality !== 'performance') {
          this.eventOverlayGfx.lineStyle(1.3, 0xc084fc, 0.28);
          const t = this.time.now * 0.34;
          for (let i = 0; i < 12; i += 1) {
            const sx = ((i * 119 + t * (1.1 + (i % 3) * 0.25)) % (w + 100)) - 50;
            const sy = ((i * 73 + t * 1.35) % (h + 80)) - 40;
            this.eventOverlayGfx.lineBetween(sx, sy, sx - 12, sy + 18);
          }
        }
      } else if (showThunderstormFx) {
        this.eventOverlayGfx.fillStyle(0x1e2952, 0.14);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
        const streakCount = this.currentGraphicsQuality === 'performance' ? 8 : 20;
        this.eventOverlayGfx.lineStyle(1.4, 0x93c5fd, 0.42);
        const t = this.time.now * 0.44;
        for (let i = 0; i < streakCount; i += 1) {
          const sx = w - (((i * 89 + t * (1.2 + (i % 3) * 0.28)) % (w + 140)) - 70);
          const sy = ((i * 67 + t * 1.55) % (h + 90)) - 45;
          this.eventOverlayGfx.lineBetween(sx, sy, sx - 14, sy + 24);
        }
        if (this.thunderstormFlashAlpha > 0.005) {
          this.eventOverlayGfx.fillStyle(0xfef9c3, this.thunderstormFlashAlpha);
          this.eventOverlayGfx.fillRect(0, 0, w, h);
        }
      } else if (showBlizzardFx) {
        this.eventOverlayGfx.fillStyle(0x38bdf8, 0.11);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
        this.eventOverlayGfx.lineStyle(1.5, 0xe0f2fe, 0.44);
        const t = this.time.now * 0.34;
        for (let i = 0; i < 18; i += 1) {
          const sx = w - (((i * 97 + t * (1.1 + (i % 3) * 0.3)) % (w + 140)) - 70);
          const sy = ((i * 71 + t * 1.25) % (h + 90)) - 45;
          this.eventOverlayGfx.lineBetween(sx, sy, sx - 20, sy + 18);
        }
        if (this.particlePool && gameManager.isPlaying()) {
          const view = this.cameras.main.worldView;
          const emitCount = Math.min(2, Math.floor(dtSec * 22) + (Math.random() < dtSec * 22 ? 1 : 0));
          for (let i = 0; i < emitCount; i += 1) {
            const wx = view.left + Math.random() * (view.width + 80);
            const wy = view.top - 8 + Math.random() * (view.height * 0.55);
            this.particlePool.emitBlizzardSnowflake(wx, wy, -1);
          }
        }
      } else if (!sheltered && snap?.activeStormElement) {
        const hexStr = STORM_ELEMENT_COLORS[snap.activeStormElement];
        const colorNum = Number.parseInt(hexStr.replace('#', ''), 16);
        this.eventOverlayGfx.fillStyle(colorNum, 0.08);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
        this.eventOverlayGfx.lineStyle(1.5, colorNum, 0.36);
        const t = this.time.now * 0.28;
        for (let i = 0; i < 16; i += 1) {
          const sx = ((i * 113 + t * (1 + (i % 3) * 0.35)) % (w + 120)) - 60;
          const sy = ((i * 79 + t * 1.45) % (h + 80)) - 40;
          this.eventOverlayGfx.lineBetween(sx, sy, sx - 16, sy + 24);
        }
      }

      if (this.meteorSkyFlashAlpha > 0.005) {
        this.eventOverlayGfx.fillStyle(0xfdba74, this.meteorSkyFlashAlpha);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
      }
      if (!sheltered && this.weatherStormFlashAlpha > 0.005) {
        this.eventOverlayGfx.fillStyle(0xfef9c3, this.weatherStormFlashAlpha);
        this.eventOverlayGfx.fillRect(0, 0, w, h);
      }
    }

    if (this.meteorVisualGfx) {
      this.meteorVisualGfx.clear();
      if (this.activeMeteorVisuals.length > 0) {
        const remaining = this.activeMeteorVisuals.slice(0, 0);
        for (const m of this.activeMeteorVisuals) {
          m.elapsedSec += dtSec;
          const progress = Math.min(1, m.elapsedSec / m.durationSec);
          if (progress < 1) {
            const x = m.startX + (m.endX - m.startX) * progress;
            const y = m.startY + (m.endY - m.startY) * progress;
            const alpha = 1 - progress * 0.5;
            this.meteorVisualGfx.lineStyle(3, 0xa855f7, alpha);
            this.meteorVisualGfx.lineBetween(x - 28, y - 40, x, y);
            this.meteorVisualGfx.fillStyle(0xfef08a, alpha);
            this.meteorVisualGfx.fillCircle(x, y, 5);
            if (progress > 0.72) {
              const burstR = (progress - 0.72) * 140;
              this.meteorVisualGfx.lineStyle(2, 0xc084fc, (1 - progress) * 2.5);
              this.meteorVisualGfx.strokeCircle(m.endX, m.endY, burstR);
            }
            remaining.push(m);
          }
        }
        this.activeMeteorVisuals = remaining;
      }
    }
  }

  private handleItemCraftedLifeBonus(outputItemId: string, count: number): void {
    const def = getItemById(outputItemId);
    if (!def?.isMeal || !this.professionMastery) {
      return;
    }
    const gainedXp = COOKING_MEAL_XP * Math.max(1, Math.floor(count));
    const outcome = this.professionMastery.grantXp('cooking', gainedXp);
    if (outcome.levelsGained > 0) {
      eventBus.emit('PROFESSION_LEVEL_UP', {
        professionId: 'cooking',
        previousLevel: outcome.previousLevel,
        newLevel: outcome.state.level,
      });
      eventBus.emit('hud:notice', {
        message: `${PROFESSION_META.cooking.name} Ustalığı Seviye ${outcome.state.level} oldu! (${PROFESSION_META.cooking.getBonusSummary(outcome.state.level)})`,
        tone: 'success',
      });
    }
    this.emitLifeSystemsChanged();
  }

  private handleFarmingToolInteract(tileX: number, tileY: number, itemId: string): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.activeWorld ||
      !this.chunkPool ||
      !this.farmingSystem ||
      !this.inventorySystem
    ) {
      return;
    }
    if (!this.activeWorld.inBounds(tileX, tileY)) {
      return;
    }

    const itemDef = getItemById(itemId);
    if (!itemDef) {
      return;
    }

    // 1. Wooden Hoe -> till Dirt or Grass to Tilled Soil
    if (itemDef.toolRole === 'hoe') {
      const targetId = this.activeWorld.getFg(tileX, tileY);
      const aboveId = tileY > 0 ? this.activeWorld.getFg(tileX, tileY - 1) : BLOCK_ID.AIR;
      if (!canTillTile(targetId, aboveId)) {
        eventBus.emit('hud:notice', {
          message: 'Sadece üstü boş Toprak veya Çimen blokları sürülebilir.',
          tone: 'info',
        });
        return;
      }

      this.activeWorld.setFg(tileX, tileY, BLOCK_ID.TILLED_SOIL);
      recomputeRegion(
        this.activeWorld,
        tileX - LOCAL_LIGHTING_RADIUS,
        tileY - LOCAL_LIGHTING_RADIUS,
        tileX + LOCAL_LIGHTING_RADIUS,
        tileY + LOCAL_LIGHTING_RADIUS
      );
      const affected = getAffectedChunkCoords(
        tileX,
        tileY,
        LOCAL_LIGHTING_RADIUS,
        this.activeWorld.width,
        this.activeWorld.height
      );
      for (const chunk of affected) {
        this.chunkPool.markChunkDirty(chunk.cx, chunk.cy);
      }
      eventBus.emit('BLOCK_CHANGED', {
        x: tileX,
        y: tileY,
        oldId: targetId,
        newId: BLOCK_ID.TILLED_SOIL,
        layer: 'fg',
      });
      this.emitSnapshot(this.time.now, true);
      return;
    }

    // 2. Seed -> plant on air tile above tilled soil (allow clicking either the tilled soil or air directly above it)
    if (itemDef.seedCropId !== undefined) {
      const clickedBlock = this.activeWorld.getFg(tileX, tileY);
      const cropY = clickedBlock === BLOCK_ID.TILLED_SOIL ? tileY - 1 : tileY;
      const plot = this.farmingSystem.plantSeed(this.activeWorld, tileX, cropY, itemDef.id);
      if (!plot) {
        eventBus.emit('hud:notice', {
          message: 'Tohum sadece boş Sürülmüş Toprak üzerine ekilebilir.',
          tone: 'info',
        });
        return;
      }
      if (!this.inventorySystem.consumeSelectedItem(1)) {
        return;
      }
      const cropDef = getCropBySeedItemId(itemDef.id);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitLifeSystemsChanged();
      eventBus.emit('hud:notice', {
        message: `${cropDef?.name ?? itemDef.name} ekildi — büyümesi için Sulama Kabı ile sula!`,
        tone: 'success',
      });
      return;
    }

    // 3. Watering Can -> water crop plot for 6 game hours
    if (itemDef.toolRole === 'watering_can') {
      const time = gameManager.getGameTime();
      const totalMinutes = getTotalGameMinutes(time.day, time.minuteOfDay);
      const watered = this.farmingSystem.waterPlotAt(tileX, tileY, totalMinutes);
      if (!watered) {
        eventBus.emit('hud:notice', {
          message: 'Sulamak için ekili bir bitkiye veya altındaki sürülmüş toprağa tıkla.',
          tone: 'info',
        });
        return;
      }
      const px = watered.tileX * TILE_SIZE + TILE_SIZE / 2;
      const py = watered.tileY * TILE_SIZE + 8;
      for (let i = 0; i < 6; i += 1) {
        this.waterDropletFx.push({
          x: px + (Math.random() - 0.5) * 10,
          y: py + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 26,
          vy: -18 - Math.random() * 24,
          lifeSec: 0,
          maxLifeSec: 0.45 + Math.random() * 0.25,
        });
      }
      this.emitLifeSystemsChanged();
      const cropDef = getCropById(watered.cropId);
      eventBus.emit('hud:notice', {
        message: `${cropDef?.name ?? 'Bitki'} sulandı (6 oyun saati boyunca büyüyecek).`,
        tone: 'info',
      });
    }
  }

  private handleCropHarvest(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.farmingSystem ||
      !this.professionMastery
    ) {
      return;
    }

    const farmingLevel = this.professionMastery.getLevel('farming');
    const result = this.farmingSystem.harvestAt(tileX, tileY, farmingLevel);
    if (!result || !result.harvested) {
      return;
    }

    for (const drop of result.drops) {
      this.droppedItemPool?.spawnAtTile(tileX, tileY, drop.itemId, drop.count);
    }

    const primaryDrop = result.drops[0];
    if (primaryDrop) {
      eventBus.emit('CROP_HARVESTED', {
        cropId: result.cropId,
        cropName: result.cropName,
        tileX,
        tileY,
        harvestItemId: primaryDrop.itemId,
        harvestCount: primaryDrop.count,
      });
    }

    const masteryOutcome = this.professionMastery.grantXp('farming', FARMING_HARVEST_XP);
    if (masteryOutcome.levelsGained > 0) {
      eventBus.emit('PROFESSION_LEVEL_UP', {
        professionId: 'farming',
        previousLevel: masteryOutcome.previousLevel,
        newLevel: masteryOutcome.state.level,
      });
      eventBus.emit('hud:notice', {
        message: `${PROFESSION_META.farming.name} Ustalığı Seviye ${masteryOutcome.state.level} oldu! (${PROFESSION_META.farming.getBonusSummary(masteryOutcome.state.level)})`,
        tone: 'success',
      });
    } else {
      const regrowHint = result.regrew ? ' (kökten yeniden büyüyecek)' : '';
      eventBus.emit('hud:notice', {
        message: `${result.cropName} hasat edildi (+${FARMING_HARVEST_XP} Çiftçilik XP)${regrowHint}.`,
        tone: 'success',
      });
    }

    this.emitLifeSystemsChanged();
  }

  private handleBedInteract(tileX: number, tileY: number): void {
    if (
      !gameManager.isPlaying() ||
      !this.activeWorld ||
      !this.characterStats ||
      !this.player
    ) {
      return;
    }

    this.respawnTile = { x: tileX, y: tileY };

    const isBossActive =
      (this.bossEntity?.isActive() ?? false) || (this.bossSystem?.isBossActive() ?? false);
    const activeMajorId = this.worldEventSystem?.getSnapshot().activeMajor?.eventId ?? null;
    const sleepCheck = canSleepInBed(isBossActive, activeMajorId, !this.deathState.isDead);

    if (!sleepCheck.allowed) {
      this.emitLifeSystemsChanged();
      eventBus.emit('hud:notice', {
        message: `Yeniden doğma noktası kaydedildi (${tileX}, ${tileY}) · ${sleepCheck.reason ?? 'Şu an uyuyamazsın.'}`,
        tone: 'warning',
      });
      return;
    }

    const currentTime = gameManager.getGameTime();
    const advance = calculateSleepTimeAdvance(currentTime.day, currentTime.minuteOfDay);
    gameManager.setGameTime(advance.nextDay, advance.nextMinuteOfDay, false);

    const nextTotalMin = getTotalGameMinutes(advance.nextDay, advance.nextMinuteOfDay);
    if (this.farmingSystem) {
      this.farmingSystem.onTimeTick(this.activeWorld, nextTotalMin);
    }
    if (this.husbandrySystem) {
      const husbandryLevel = this.professionMastery?.getLevel('husbandry') ?? 1;
      this.husbandrySystem.onTimeTick(this.activeWorld, nextTotalMin, husbandryLevel);
      this.animalPool?.syncFromAnimals(this.husbandrySystem.getAllAnimals(), nextTotalMin);
    }

    this.characterStats.restoreFull();
    this.player.triggerFlash(0x93c5fd, 180);
    this.playerCombat?.showPlayerFloatingText(this.player, 'DİNLENDİN!', '#93c5fd');

    this.emitCombatChanged();
    this.emitLifeSystemsChanged();
    this.emitSnapshot(this.time.now, true);

    eventBus.emit('hud:notice', {
      message: advance.sleptUntilMorning
        ? `Ahşap Yatakta sabaha kadar uyudun (Gün ${advance.nextDay}, 06:00) · Can/Mana doldu & doğma noktası kaydedildi!`
        : `Ahşap Yatakta dinlendin (+4 oyun saati) · Can/Mana doldu & doğma noktası kaydedildi!`,
      tone: 'success',
    });
  }

  private renderCropVisuals(dtSec: number): void {
    if (!this.cropOverlayGfx || !this.farmingSystem) {
      return;
    }

    this.cropAnimTimeSec += dtSec;
    this.cropOverlayGfx.clear();

    const plots = this.farmingSystem.getAllPlots();
    const camView = this.cameras.main.worldView;
    const minVisX = Math.floor(camView.left / TILE_SIZE) - 2;
    const maxVisX = Math.ceil(camView.right / TILE_SIZE) + 2;
    const minVisY = Math.floor(camView.top / TILE_SIZE) - 2;
    const maxVisY = Math.ceil(camView.bottom / TILE_SIZE) + 2;

    const time = gameManager.getGameTime();
    const totalMinutes = getTotalGameMinutes(time.day, time.minuteOfDay);

    for (const plot of plots) {
      if (
        plot.tileX < minVisX ||
        plot.tileX > maxVisX ||
        plot.tileY < minVisY ||
        plot.tileY > maxVisY
      ) {
        continue;
      }

      const cropDef = getCropById(plot.cropId);
      if (!cropDef) {
        continue;
      }

      const px = plot.tileX * TILE_SIZE;
      const py = plot.tileY * TILE_SIZE;
      const watered = isPlotWatered(plot, totalMinutes);
      const mature = isPlotMature(plot, cropDef);

      // Wet tilled soil darkening overlay on tile directly below the crop
      if (watered) {
        this.cropOverlayGfx.fillStyle(0x1e130b, 0.36);
        this.cropOverlayGfx.fillRect(px, py + TILE_SIZE, TILE_SIZE, TILE_SIZE);
        this.cropOverlayGfx.fillStyle(0x38bdf8, 0.32);
        this.cropOverlayGfx.fillRect(px + 2, py + TILE_SIZE + 1, 2, 1);
        this.cropOverlayGfx.fillRect(px + 10, py + TILE_SIZE + 2, 2, 1);
      }

      // Draw 4 visual stages: 0 = seeds, 1 = sprout, 2 = growing, 3 = mature crop
      const stage = plot.stage;
      if (stage <= 0) {
        // Freshly planted seeds nestled on soil top
        const seedColor =
          plot.cropId === 'wheat'
            ? 0xfacc15
            : plot.cropId === 'carrot'
              ? 0xfb923c
              : plot.cropId === 'medicinal_herb'
                ? 0x34d399
                : 0xf97316;
        this.cropOverlayGfx.fillStyle(seedColor, 0.95);
        this.cropOverlayGfx.fillRect(px + 4, py + 13, 2, 2);
        this.cropOverlayGfx.fillRect(px + 8, py + 14, 2, 2);
        this.cropOverlayGfx.fillRect(px + 11, py + 13, 2, 2);
      } else if (stage === 1) {
        // Young green sprouts
        this.cropOverlayGfx.fillStyle(0x22c55e, 1);
        this.cropOverlayGfx.fillRect(px + 5, py + 11, 1, 5);
        this.cropOverlayGfx.fillRect(px + 10, py + 11, 1, 5);
        this.cropOverlayGfx.fillStyle(0x86efac, 1);
        this.cropOverlayGfx.fillRect(px + 4, py + 10, 3, 2);
        this.cropOverlayGfx.fillRect(px + 9, py + 10, 3, 2);
      } else if (stage === 2) {
        // Medium leafy stems
        const stemColor = plot.cropId === 'fire_pepper' ? 0x15803d : 0x16a34a;
        const leafColor = plot.cropId === 'wheat' ? 0xa3e635 : 0x4ade80;
        this.cropOverlayGfx.fillStyle(stemColor, 1);
        this.cropOverlayGfx.fillRect(px + 4, py + 7, 2, 9);
        this.cropOverlayGfx.fillRect(px + 8, py + 6, 2, 10);
        this.cropOverlayGfx.fillRect(px + 11, py + 8, 2, 8);
        this.cropOverlayGfx.fillStyle(leafColor, 1);
        this.cropOverlayGfx.fillRect(px + 3, py + 6, 4, 2);
        this.cropOverlayGfx.fillRect(px + 7, py + 5, 4, 2);
        this.cropOverlayGfx.fillRect(px + 10, py + 7, 4, 2);
      } else {
        // Stage 3: Mature vibrant crop + gentle ready-to-harvest shimmer
        if (plot.cropId === 'wheat') {
          this.cropOverlayGfx.fillStyle(0xca8a04, 1);
          this.cropOverlayGfx.fillRect(px + 3, py + 4, 2, 12);
          this.cropOverlayGfx.fillRect(px + 7, py + 3, 2, 13);
          this.cropOverlayGfx.fillRect(px + 11, py + 4, 2, 12);
          this.cropOverlayGfx.fillStyle(0xfef08a, 1);
          this.cropOverlayGfx.fillRect(px + 2, py + 2, 3, 5);
          this.cropOverlayGfx.fillRect(px + 6, py + 1, 4, 5);
          this.cropOverlayGfx.fillRect(px + 11, py + 2, 3, 5);
        } else if (plot.cropId === 'carrot') {
          this.cropOverlayGfx.fillStyle(0x16a34a, 1);
          this.cropOverlayGfx.fillRect(px + 3, py + 5, 10, 5);
          this.cropOverlayGfx.fillStyle(0x4ade80, 1);
          this.cropOverlayGfx.fillRect(px + 4, py + 3, 8, 3);
          this.cropOverlayGfx.fillStyle(0xf97316, 1);
          this.cropOverlayGfx.fillRect(px + 4, py + 10, 3, 6);
          this.cropOverlayGfx.fillRect(px + 9, py + 10, 3, 6);
        } else if (plot.cropId === 'medicinal_herb') {
          this.cropOverlayGfx.fillStyle(0x047857, 1);
          this.cropOverlayGfx.fillRect(px + 3, py + 6, 10, 10);
          this.cropOverlayGfx.fillStyle(0x34d399, 1);
          this.cropOverlayGfx.fillRect(px + 4, py + 5, 8, 6);
          this.cropOverlayGfx.fillStyle(0xfb7185, 1);
          this.cropOverlayGfx.fillRect(px + 5, py + 2, 3, 3);
          this.cropOverlayGfx.fillRect(px + 9, py + 3, 3, 3);
        } else {
          // fire_pepper
          this.cropOverlayGfx.fillStyle(0x15803d, 1);
          this.cropOverlayGfx.fillRect(px + 4, py + 5, 8, 11);
          this.cropOverlayGfx.fillStyle(0xdc2626, 1);
          this.cropOverlayGfx.fillRect(px + 3, py + 7, 3, 5);
          this.cropOverlayGfx.fillRect(px + 10, py + 6, 3, 5);
          this.cropOverlayGfx.fillStyle(0xfacc15, 1);
          this.cropOverlayGfx.fillRect(px + 4, py + 8, 1, 2);
          this.cropOverlayGfx.fillRect(px + 11, py + 7, 1, 2);
        }

        if (mature) {
          const pulse = 0.45 + 0.45 * Math.sin(this.cropAnimTimeSec * 4.5 + plot.tileX);
          this.cropOverlayGfx.fillStyle(0xfef9c3, pulse);
          this.cropOverlayGfx.fillRect(px + 7, py - 1, 2, 2);
        }
      }
    }

    // Transient blue watering droplets
    if (this.waterDropletFx.length > 0) {
      const nextFx: typeof this.waterDropletFx = [];
      for (const d of this.waterDropletFx) {
        d.lifeSec += dtSec;
        if (d.lifeSec < d.maxLifeSec) {
          d.x += d.vx * dtSec;
          d.y += d.vy * dtSec;
          d.vy += 90 * dtSec;
          const alpha = Math.max(0, 1 - d.lifeSec / d.maxLifeSec);
          this.cropOverlayGfx.fillStyle(0x38bdf8, alpha);
          this.cropOverlayGfx.fillRect(Math.round(d.x), Math.round(d.y), 2, 2);
          nextFx.push(d);
        }
      }
      this.waterDropletFx = nextFx;
    }
  }

  private handleAnimalSummon(
    tileX: number,
    tileY: number,
    itemId: string,
    typeId: AnimalTypeId
  ): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.activeWorld ||
      !this.husbandrySystem ||
      !this.animalPool ||
      !this.inventorySystem
    ) {
      return;
    }

    const selected = this.inventorySystem.getSelectedSlot();
    if (!selected || selected.itemId !== itemId) {
      return;
    }

    // If clicked on solid ground, spawn in the air tile directly above it
    let spawnY = tileY;
    if (isBlockSolid(this.activeWorld.getFg(tileX, spawnY))) {
      spawnY = tileY - 1;
    }
    if (
      !this.activeWorld.inBounds(tileX, spawnY) ||
      isBlockSolid(this.activeWorld.getFg(tileX, spawnY)) ||
      this.activeWorld.getFg(tileX, spawnY) === BLOCK_ID.WATER ||
      this.activeWorld.getFg(tileX, spawnY) === BLOCK_ID.LAVA
    ) {
      eventBus.emit('hud:notice', {
        message: 'Hayvan yerleştirmek için düz ve boş bir zemin seç.',
        tone: 'info',
      });
      return;
    }

    const time = gameManager.getGameTime();
    const totalMin = getTotalGameMinutes(time.day, time.minuteOfDay);
    const spawnRes = this.husbandrySystem.spawnAnimal(
      this.activeWorld,
      typeId,
      tileX,
      spawnY,
      totalMin
    );
    if (!spawnRes.ok || !spawnRes.animal) {
      eventBus.emit('hud:notice', {
        message: spawnRes.reason ?? 'Hayvan yerleştirilemedi.',
        tone: 'warning',
      });
      return;
    }

    if (!this.inventorySystem.consumeSelectedItem(1)) {
      return;
    }

    const def = getAnimalById(typeId);
    this.animalPool.syncFromAnimals(this.husbandrySystem.getAllAnimals(), totalMin);
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitLifeSystemsChanged();
    this.emitSnapshot(this.time.now, true);

    const feedLabels = (def?.feedItemIds ?? ['wheat'])
      .map((fid) => getItemById(fid)?.name ?? fid)
      .join(' veya ');
    eventBus.emit('hud:notice', {
      message: `${def?.name ?? 'Hayvan'} çiftliğe yerleştirildi! ${feedLabels} ile besleyebilir, hazır olunca ${def?.productName ?? 'ürün'} toplayabilirsin.`,
      tone: 'success',
    });
  }

  private handleAnimalInteract(animalId: string): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.husbandrySystem ||
      !this.animalPool ||
      !this.inventorySystem ||
      !this.professionMastery
    ) {
      return;
    }

    const animal = this.husbandrySystem.getAnimalById(animalId);
    if (!animal) {
      return;
    }
    const def = getAnimalById(animal.typeId);
    if (!def) {
      return;
    }

    const time = gameManager.getGameTime();
    const totalMin = getTotalGameMinutes(time.day, time.minuteOfDay);

    // 1. Collect ready product first
    if (animal.productReady) {
      const husbandryLevel = this.professionMastery.getLevel('husbandry');
      const collected = this.husbandrySystem.collectProduct(animalId, husbandryLevel);
      if (!collected || !collected.collected) {
        return;
      }

      const addRes = this.inventorySystem.addItem(collected.itemId, collected.count, 'common');
      if (addRes.leftover > 0) {
        const dropTileX = Math.floor(animal.x / TILE_SIZE);
        const dropTileY = Math.floor((animal.y - 4) / TILE_SIZE);
        this.droppedItemPool?.spawnAtTile(
          dropTileX,
          dropTileY,
          collected.itemId,
          addRes.leftover
        );
      }

      eventBus.emit('ITEM_COLLECTED', {
        itemId: collected.itemId,
        count: collected.count,
        rarity: 'common',
      });
      eventBus.emit('ANIMAL_PRODUCT_COLLECTED', {
        animalId: animal.id,
        typeId: animal.typeId,
        productItemId: collected.itemId,
        count: collected.count,
      });

      const masteryOutcome = this.professionMastery.grantXp('husbandry', HUSBANDRY_COLLECT_XP);
      if (masteryOutcome.levelsGained > 0) {
        eventBus.emit('PROFESSION_LEVEL_UP', {
          professionId: 'husbandry',
          previousLevel: masteryOutcome.previousLevel,
          newLevel: masteryOutcome.state.level,
        });
        eventBus.emit('hud:notice', {
          message: `${PROFESSION_META.husbandry.name} Ustalığı Seviye ${masteryOutcome.state.level} oldu! (${PROFESSION_META.husbandry.getBonusSummary(masteryOutcome.state.level)})`,
          tone: 'success',
        });
      } else {
        const bonusNote = collected.bonusTriggered ? ' (Ustalık Çift Ürün!)' : '';
        eventBus.emit('hud:notice', {
          message: `${def.name} ürün verdi: +${collected.count} ${def.productName} (+${HUSBANDRY_COLLECT_XP} Hayvancılık XP)${bonusNote}`,
          tone: 'success',
        });
      }

      this.animalPool.syncFromAnimals(this.husbandrySystem.getAllAnimals(), totalMin);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
      this.emitLifeSystemsChanged();
      this.emitSnapshot(this.time.now, true);
      return;
    }

    // 2. Feed Wheat if held on hotbar (or present in inventory)
    const selected = this.inventorySystem.getSelectedSlot();
    const holdingFeed = selected !== null && def.feedItemIds.includes(selected.itemId);
    const hasFeedInInventory = def.feedItemIds.some(
      (feedId) => (this.inventorySystem?.countItem(feedId) ?? 0) > 0
    );

    if (holdingFeed || hasFeedInInventory) {
      let consumed = false;
      let usedFeedId = def.feedItemIds[0] ?? 'wheat';
      if (holdingFeed && selected) {
        usedFeedId = selected.itemId;
        consumed = this.inventorySystem.consumeSelectedItem(1);
      } else {
        const feedId = def.feedItemIds.find(
          (id) => (this.inventorySystem?.countItem(id) ?? 0) > 0
        );
        if (feedId) {
          usedFeedId = feedId;
          consumed = this.inventorySystem.removeItem(feedId, 1);
        }
      }

      if (consumed) {
        const fedAnimal = this.husbandrySystem.feedAnimal(animalId, totalMin);
        this.animalPool.syncFromAnimals(this.husbandrySystem.getAllAnimals(), totalMin);
        this.emitInventoryChanged();
        this.emitCraftingChanged();
        this.emitLifeSystemsChanged();
        const usedFeedName = getItemById(usedFeedId)?.name ?? usedFeedId;
        eventBus.emit('hud:notice', {
          message: `${def.name} ${usedFeedName} ile beslendi! Mutluluk: ${Math.round(fedAnimal?.happiness ?? 80)}/100${fedAnimal?.sheltered ? ' · Barınak Bonusu (+%25)' : ''}`,
          tone: 'success',
        });
        return;
      }
    }

    // 3. Status inspection notice when no feed / product not ready
    const pct = Math.round(animal.productionProgress * 100);
    const feedNames = def.feedItemIds
      .map((fid) => getItemById(fid)?.name ?? fid)
      .join(' / ');
    eventBus.emit('hud:notice', {
      message: `${def.name} · Mutluluk ${Math.round(animal.happiness)}/100 · Üretim %${pct} (Beslemek için ${feedNames} gerekir).`,
      tone: 'info',
    });
  }

  private handleFishingCast(tileX: number, tileY: number, fishingPower: number): void {
    if (
      !gameManager.isPlaying() ||
      this.deathState.isDead ||
      !this.activeWorld ||
      !this.player ||
      !this.fishingSystem ||
      !this.inventorySystem ||
      !this.professionMastery
    ) {
      return;
    }

    if (this.fishingSystem.isActive()) {
      this.handleFishingReel();
      return;
    }

    const body = this.player.getBody();
    const playerTileX = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const playerTileY = Math.floor((body.y + body.height / 2) / TILE_SIZE);
    const hasBait = this.inventorySystem.countItem('fishing_bait') > 0;
    const fishingLevel = this.professionMastery.getLevel('fishing');

    const { biomeEnv: castBiomeEnv } = this.resolveActiveBiomeEnvironment();
    const castRes = this.fishingSystem.startCast(
      this.activeWorld,
      playerTileX,
      playerTileY,
      tileX,
      tileY,
      fishingPower,
      hasBait,
      fishingLevel,
      Math.random,
      castBiomeEnv.fishingSpeedBonusRatio
    );

    if (!castRes.ok) {
      eventBus.emit('hud:notice', {
        message: castRes.reason ?? 'Olta atılamadı.',
        tone: 'info',
      });
      return;
    }

    if (castRes.consumedBait) {
      this.inventorySystem.removeItem('fishing_bait', 1);
      this.emitInventoryChanged();
      this.emitCraftingChanged();
    }

    soundEngine.playSfx('water_splash', { bypassThrottle: true });
    this.emitLifeSystemsChanged();
    eventBus.emit('hud:notice', {
      message: castRes.consumedBait
        ? `Olta atıldı (Havuz: ${castRes.poolSize} blok · 1 Balık Yemi kullanıldı). Balık vurmasını bekle!`
        : `Olta atıldı (Havuz: ${castRes.poolSize} blok). Balık vurmasını bekle!`,
      tone: 'info',
    });
  }

  private handleFishingReel(): void {
    if (
      !gameManager.isPlaying() ||
      !this.activeWorld ||
      !this.fishingSystem ||
      !this.inventorySystem ||
      !this.professionMastery
    ) {
      return;
    }

    const bobberTile = this.fishingSystem.getBobberTile();
    const clampedX = Math.max(0, Math.min(this.activeWorld.width - 1, bobberTile.x));
    const clampedY = Math.max(0, Math.min(this.activeWorld.height - 1, bobberTile.y));
    const biomeDef = getBiomeByNumericId(this.activeWorld.getBiomeId(clampedX, clampedY));
    const layer = this.activeWorld.getLayerAtY(clampedY);
    const isNight = gameManager.getGameTime().isNight;
    const activeMajorEv = this.worldEventSystem?.getSnapshot().activeMajor ?? null;
    const activeWorldEventId = activeMajorEv?.eventId ?? null;
    const activeWeatherEvId =
      activeMajorEv && (activeMajorEv.phase === 'warning' || activeMajorEv.phase === 'active')
        ? activeMajorEv.eventId
        : null;
    const effectiveWeather =
      this.weatherSystem?.getEffectiveWeather(activeWeatherEvId, layer, biomeDef.id) ?? 'clear';
    const fishingLevel = this.professionMastery.getLevel('fishing');
    const reelPotions = aggregateBiomePotionBuffs(this.activeFoodBuffs);

    const reelRes = this.fishingSystem.reelIn({
      biomeId: biomeDef.id,
      layer,
      isNight,
      activeWorldEventId,
      fishingMasteryLevel: fishingLevel,
      weatherType: effectiveWeather,
      fishingLuckBonus: reelPotions.fishingLuckBonus,
    });

    if (reelRes.outcome === 'idle') {
      return;
    }

    if (reelRes.outcome === 'early') {
      this.emitLifeSystemsChanged();
      eventBus.emit('hud:notice', {
        message: 'Olta erken çekildi — balık henüz vurmamıştı.',
        tone: 'info',
      });
      return;
    }

    const caught = reelRes.catchResult;
    if (caught.kind === 'fish') {
      const addRes = this.inventorySystem.addItem(caught.itemId, caught.count, caught.rarity);
      if (addRes.leftover > 0 && this.player) {
        const body = this.player.getBody();
        this.droppedItemPool?.spawnAtTile(
          Math.floor((body.x + body.width / 2) / TILE_SIZE),
          Math.floor((body.y + body.height / 2) / TILE_SIZE),
          caught.itemId,
          addRes.leftover
        );
      }
      eventBus.emit('ITEM_COLLECTED', {
        itemId: caught.itemId,
        count: caught.count,
        rarity: caught.rarity,
      });
      this.hasCaughtFish = true;
      eventBus.emit('FISH_CAUGHT', {
        kind: 'fish',
        fishId: caught.fish.id,
        itemId: caught.itemId,
        count: caught.count,
        copperAmount: 0,
        name: caught.name,
      });
    } else {
      if (caught.copperAmount > 0) {
        this.wallet = addWalletCopper(this.wallet, caught.copperAmount);
        this.emitCombatChanged();
      }
      if (caught.itemId && caught.count > 0) {
        const addRes = this.inventorySystem.addItem(caught.itemId, caught.count, caught.rarity);
        if (addRes.leftover > 0 && this.player) {
          const body = this.player.getBody();
          this.droppedItemPool?.spawnAtTile(
            Math.floor((body.x + body.width / 2) / TILE_SIZE),
            Math.floor((body.y + body.height / 2) / TILE_SIZE),
            caught.itemId,
            addRes.leftover
          );
        }
        eventBus.emit('ITEM_COLLECTED', {
          itemId: caught.itemId,
          count: caught.count,
          rarity: caught.rarity,
        });
      }
      eventBus.emit('FISH_CAUGHT', {
        kind: 'treasure',
        fishId: null,
        itemId: caught.itemId,
        count: caught.count,
        copperAmount: caught.copperAmount,
        name: caught.name,
      });
    }

    const masteryOutcome = this.professionMastery.grantXp('fishing', FISHING_CATCH_XP);
    if (this.player) {
      this.playerCombat?.showPlayerFloatingText(
        this.player,
        caught.kind === 'fish' ? `🐟 ${caught.name}` : `💎 ${caught.name}`,
        caught.kind === 'treasure' ? '#fde047' : '#38bdf8'
      );
    }

    if (masteryOutcome.levelsGained > 0) {
      eventBus.emit('PROFESSION_LEVEL_UP', {
        professionId: 'fishing',
        previousLevel: masteryOutcome.previousLevel,
        newLevel: masteryOutcome.state.level,
      });
      eventBus.emit('hud:notice', {
        message: `${PROFESSION_META.fishing.name} Ustalığı Seviye ${masteryOutcome.state.level} oldu! (${PROFESSION_META.fishing.getBonusSummary(masteryOutcome.state.level)})`,
        tone: 'success',
      });
    } else {
      const rewardLabel =
        caught.kind === 'fish'
          ? `Balık yakalandı: ${caught.name}`
          : caught.copperAmount > 0
            ? `Hazine çıktı: ${caught.name} (+${formatCopperCoins(caught.copperAmount)})`
            : `Hazine çıktı: ${caught.name} (×${caught.count})`;
      eventBus.emit('hud:notice', {
        message: `${rewardLabel} (+${FISHING_CATCH_XP} Balıkçılık XP)`,
        tone: 'success',
      });
    }

    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitLifeSystemsChanged();
    this.emitSnapshot(this.time.now, true);
  }

  private handleCreateTestPond(): void {
    if (!this.activeWorld || !this.chunkPool || !this.player) {
      return;
    }

    const body = this.player.getBody();
    const playerTileX = Math.floor((body.x + body.width / 2) / TILE_SIZE);
    const footTileY = Math.floor((body.y + body.height) / TILE_SIZE);
    const dir = body.facing === 'left' ? -1 : 1;

    const pondWidth = 8;
    const pondDepth = 3;
    const startX =
      dir > 0
        ? Math.min(this.activeWorld.width - pondWidth - 3, playerTileX + 2)
        : Math.max(3, playerTileX - pondWidth - 1);
    const startY = Math.max(4, Math.min(this.activeWorld.height - pondDepth - 3, footTileY));

    const protectedBlocks = new Set<number>([
      BLOCK_ID.WOODEN_CHEST,
      BLOCK_ID.DUNGEON_CHEST,
      BLOCK_ID.ANCIENT_WAYSTONE,
      BLOCK_ID.ANCIENT_ALTAR,
      BLOCK_ID.BEDROCK,
    ]);

    let waterPlaced = 0;
    const setTileSafe = (tx: number, ty: number, nextId: number): void => {
      if (!this.activeWorld || !this.activeWorld.inBounds(tx, ty)) {
        return;
      }
      const oldId = this.activeWorld.getFg(tx, ty);
      if (protectedBlocks.has(oldId) || oldId === nextId) {
        return;
      }
      this.activeWorld.setFg(tx, ty, nextId);
      eventBus.emit('BLOCK_CHANGED', {
        x: tx,
        y: ty,
        oldId,
        newId: nextId,
        layer: 'fg',
      });
    };

    // Clear 2 air rows above the pond so player can cast freely
    for (let x = startX; x < startX + pondWidth; x += 1) {
      for (let y = startY - 2; y < startY; y += 1) {
        setTileSafe(x, y, BLOCK_ID.AIR);
      }
    }

    // Build stone basin walls & floor
    for (let x = startX - 1; x <= startX + pondWidth; x += 1) {
      setTileSafe(x, startY + pondDepth, BLOCK_ID.STONE);
    }
    for (let y = startY; y < startY + pondDepth; y += 1) {
      setTileSafe(startX - 1, y, BLOCK_ID.STONE);
      setTileSafe(startX + pondWidth, y, BLOCK_ID.STONE);
    }

    // Fill 8x3 = 24 water tiles
    for (let x = startX; x < startX + pondWidth; x += 1) {
      for (let y = startY; y < startY + pondDepth; y += 1) {
        setTileSafe(x, y, BLOCK_ID.WATER);
        if (this.activeWorld.getFg(x, y) === BLOCK_ID.WATER) {
          waterPlaced += 1;
        }
      }
    }

    const centerX = startX + Math.floor(pondWidth / 2);
    const centerY = startY + 1;
    recomputeRegion(
      this.activeWorld,
      startX - LOCAL_LIGHTING_RADIUS,
      startY - LOCAL_LIGHTING_RADIUS,
      startX + pondWidth + LOCAL_LIGHTING_RADIUS,
      startY + pondDepth + LOCAL_LIGHTING_RADIUS
    );
    const affected = getAffectedChunkCoords(
      centerX,
      centerY,
      LOCAL_LIGHTING_RADIUS + pondWidth,
      this.activeWorld.width,
      this.activeWorld.height
    );
    for (const chunk of affected) {
      this.chunkPool.markChunkDirty(chunk.cx, chunk.cy);
    }

    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `Test Balık Havuzu oluşturuldu (${waterPlaced} su bloğu, ${startX}..${startX + pondWidth - 1}, y=${startY}) — Oltayı seçip suya sağ tıkla!`,
      tone: 'success',
    });
  }

  private renderFishingVisuals(
    dtSec: number,
    playerBody: { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly facing: 'left' | 'right' } | null
  ): void {
    if (!this.fishingGfx || !this.fishingAlertText || !this.fishingSystem) {
      return;
    }

    this.fishingGfx.clear();
    const state = this.fishingSystem.getRenderState();
    if (!state.active || !playerBody) {
      this.fishingAlertText.setVisible(false);
      return;
    }

    this.fishingAnimTimeSec += dtSec;
    const isBite = state.phase === 'bite';
    const rodTipX =
      playerBody.facing === 'right'
        ? playerBody.x + playerBody.width + 6
        : playerBody.x - 6;
    const rodTipY = playerBody.y + 4;

    const bobOffset = isBite
      ? Math.sin(this.fishingAnimTimeSec * 28) * 3.5 + 2.5
      : Math.sin(this.fishingAnimTimeSec * 4.5) * 1.4;
    const bx = state.bobberX;
    const by = state.bobberY + bobOffset;

    // Fishing line with subtle slack sag
    const midX = (rodTipX + bx) * 0.5;
    const midY = (rodTipY + by) * 0.5 + (isBite ? 2 : 7);
    this.fishingGfx.lineStyle(1, isBite ? 0xfef08a : 0xe2e8f0, 0.9);
    this.fishingGfx.beginPath();
    this.fishingGfx.moveTo(rodTipX, rodTipY);
    this.fishingGfx.lineTo(midX, midY);
    this.fishingGfx.lineTo(bx, by - 2);
    this.fishingGfx.strokePath();

    // Water ripples
    const rippleRadius = isBite
      ? 6 + ((this.fishingAnimTimeSec * 22) % 8)
      : 4 + ((this.fishingAnimTimeSec * 6) % 5);
    const rippleAlpha = isBite ? 0.85 : 0.45;
    this.fishingGfx.lineStyle(1, isBite ? 0xfef08a : 0x7dd3fc, rippleAlpha);
    this.fishingGfx.strokeEllipse(bx, state.bobberY + 2, rippleRadius * 2, rippleRadius * 0.65);

    // Classic red & white pixel bobber
    this.fishingGfx.fillStyle(0xef4444, 1);
    this.fishingGfx.fillRect(Math.round(bx - 2), Math.round(by - 3), 4, 3);
    this.fishingGfx.fillStyle(0xf8fafc, 1);
    this.fishingGfx.fillRect(Math.round(bx - 2), Math.round(by), 4, 2);

    if (isBite) {
      this.fishingAlertText.setPosition(
        Math.round(bx),
        Math.round(by - 10 - Math.abs(Math.sin(this.fishingAnimTimeSec * 14)) * 3)
      );
      this.fishingAlertText.setVisible(true);
    } else {
      this.fishingAlertText.setVisible(false);
    }
  }

  private handleShutdown(): void {
    this.isSceneAlive = false;

    if (this.handleWindowKeyDown) {
      window.removeEventListener('keydown', this.handleWindowKeyDown);
      this.handleWindowKeyDown = null;
    }

    if (this.handleCanvasWheel) {
      this.game.canvas?.removeEventListener('wheel', this.handleCanvasWheel);
      this.handleCanvasWheel = null;
    }

    if (this.handleVisibilityChange) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.handleVisibilityChange = null;
    }

    if (this.handleResize) {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize);
      this.handleResize = null;
    }

    for (const unsubscribe of this.eventUnsubscribers) {
      unsubscribe();
    }
    this.eventUnsubscribers.length = 0;

    if (this.questSystem) {
      this.questSystem.destroy();
      this.questSystem = null;
    }
    this.worldEventSystem = null;
    this.farmingSystem = null;
    this.husbandrySystem = null;
    if (this.animalPool) {
      this.animalPool.destroy();
      this.animalPool = null;
    }
    this.fishingSystem?.cancel();
    this.fishingSystem = null;
    if (this.fishingGfx) {
      this.fishingGfx.destroy();
      this.fishingGfx = null;
    }
    if (this.fishingAlertText) {
      this.fishingAlertText.destroy();
      this.fishingAlertText = null;
    }
    if (this.outerBarrierGfx) {
      this.outerBarrierGfx.destroy();
      this.outerBarrierGfx = null;
    }
    this.professionMastery = null;
    if (this.collectionSystem) {
      this.collectionSystem.unbindEvents();
      this.collectionSystem = null;
    }
    this.clearPedestalVisuals();
    if (this.pedestalDisplayGfx) {
      this.pedestalDisplayGfx.destroy();
      this.pedestalDisplayGfx = null;
    }
    this.museumSystem = null;
    this.activeMealBuff = null;
    this.activeFoodBuffs = [];
    this.weatherStormFlashAlpha = 0;
    this.respawnTile = null;
    this.waterDropletFx = [];
    if (this.cropOverlayGfx) {
      this.cropOverlayGfx.destroy();
      this.cropOverlayGfx = null;
    }
    this.activeMeteorVisuals = [];
    if (this.eventOverlayGfx) {
      this.eventOverlayGfx.destroy();
      this.eventOverlayGfx = null;
    }
    if (this.meteorVisualGfx) {
      this.meteorVisualGfx.destroy();
      this.meteorVisualGfx = null;
    }

    if (this.playerCombat) {
      this.playerCombat.destroy();
      this.playerCombat = null;
    }

    if (this.trainingDummy) {
      this.trainingDummy.destroy();
      this.trainingDummy = null;
    }

    if (this.enemyPool) {
      this.enemyPool.destroy();
      this.enemyPool = null;
    }

    if (this.npcPool) {
      this.npcPool.destroy();
      this.npcPool = null;
    }
    this.npcSystem = null;

    if (this.bossEntity) {
      this.bossEntity.destroy();
      this.bossEntity = null;
    }
    this.bossSystem = null;
    this.explorationSystem = null;
    if (this.dungeonSystem) {
      this.dungeonSystem.destroy();
      this.dungeonSystem = null;
    }

    if (this.projectilePool) {
      this.projectilePool.destroy();
      this.projectilePool = null;
    }

    if (this.minionPool) {
      this.minionPool.destroy();
      this.minionPool = null;
    }

    if (this.particlePool) {
      this.particlePool.destroy();
      this.particlePool = null;
    }

    if (this.combatVfxPool) {
      this.combatVfxPool.destroy();
      this.combatVfxPool = null;
    }

    if (this.modernVfxLayer) {
      this.modernVfxLayer.destroy();
      this.modernVfxLayer = null;
    }

    if (this.svgTextureBaker) {
      this.svgTextureBaker.destroy();
      this.svgTextureBaker = null;
    }

    if (this.floatingTextPool) {
      this.floatingTextPool.destroy();
      this.floatingTextPool = null;
    }

    if (this.worldPropOverlayGfx) {
      this.worldPropOverlayGfx.destroy();
      this.worldPropOverlayGfx = null;
    }
    this.cachedLiveWorldProps = [];

    if (this.wiringOverlayGfx) {
      this.wiringOverlayGfx.destroy();
      this.wiringOverlayGfx = null;
    }
    this.wiringSystem?.clear();
    this.wiringSystem = null;

    if (this.lightGlowGfx) {
      this.lightGlowGfx.destroy();
      this.lightGlowGfx = null;
    }
    if (this.petSprite) {
      this.petSprite.destroy();
      this.petSprite = null;
    }
    if (this.mountSprite) {
      this.mountSprite.destroy();
      this.mountSprite = null;
    }
    this.activePetId = null;
    this.petFrames = null;
    this.petPosInitialized = false;
    this.activeMountId = null;
    this.mountFrames = null;
    this.isMounted = false;
    this.cachedLightSources = [];

    if (this.liquidShimmerGfx) {
      this.liquidShimmerGfx.destroy();
      this.liquidShimmerGfx = null;
    }
    this.cachedLiquidSurfaceTiles = [];

    if (this.oreSenseGfx) {
      this.oreSenseGfx.destroy();
      this.oreSenseGfx = null;
    }
    this.cachedOreSenseTiles = [];

    if (this.parallaxBg) {
      this.parallaxBg.destroy();
      this.parallaxBg = null;
    }
    this.weatherSystem = null;

    if (this.worldInteraction) {
      this.worldInteraction.destroy();
      this.worldInteraction = null;
    }

    if (this.droppedItemPool) {
      this.droppedItemPool.destroy();
      this.droppedItemPool = null;
    }

    this.inventorySystem = null;
    this.chestSystem = null;
    this.craftingSystem = null;
    this.characterStats = null;
    this.spellSystem = null;
    this.playerStatuses?.clear();
    this.playerStatuses = null;
    this.deltaTracker = null;
    this.liquidSystem = null;
    this.playerShopSystem = null;

    if (this.chunkPool) {
      this.chunkPool.destroy();
      this.chunkPool = null;
    }

    if (this.player) {
      this.player.destroy();
      this.player = null;
    }

    disposeCreatureTextures(this);

    this.turretRuntimeMap.clear();
    this.displayStandMap.clear();
    this.activeWorld = null;
    this.activeWorldResult = null;
  }

  // ── v3.6.0 Base Defense Turrets & Display Stand Runtime ──────────────────────

  private rebuildBaseDefenseCachesFromWorld(
    world: WorldData,
    savedTurretStates: Record<string, TurretStateEntry> | undefined,
    savedDisplayStands: Record<string, DisplayStandData> | undefined
  ): void {
    this.turretRuntimeMap.clear();
    this.displayStandMap.clear();

    const normalizedTurrets = normalizeTurretStates(savedTurretStates);
    const normalizedStands = normalizeDisplayStands(savedDisplayStands);

    for (let y = 0; y < world.height; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const fg = world.getFg(x, y);
        if (isTurretBlockId(fg)) {
          const key = makeBaseTileKey(x, y);
          const saved = normalizedTurrets[key];
          this.turretRuntimeMap.set(key, {
            x,
            y,
            blockId: fg,
            enabled: saved ? saved.enabled : true,
            cooldownRemainingSec: 0,
          });
        } else if (isDisplayStandBlockId(fg)) {
          const key = makeBaseTileKey(x, y);
          const standType = getDisplayStandTypeByBlockId(fg);
          if (standType) {
            const saved = normalizedStands[key];
            this.displayStandMap.set(
              key,
              saved && saved.type === standType
                ? saved
                : {
                    type: standType,
                    items: standType === 'mannequin' ? [null, null, null] : [null],
                  }
            );
          }
        }
      }
    }
  }

  private serializeTurretStates(): Record<string, TurretStateEntry> {
    const out: Record<string, TurretStateEntry> = {};
    for (const [key, entry] of this.turretRuntimeMap.entries()) {
      out[key] = { enabled: entry.enabled };
    }
    return out;
  }

  private serializeDisplayStands(): Record<string, DisplayStandData> {
    const out: Record<string, DisplayStandData> = {};
    for (const [key, stand] of this.displayStandMap.entries()) {
      out[key] = {
        type: stand.type,
        items: stand.items.map((slot) =>
          slot
            ? {
                ...slot,
                ...(slot.socketedGems ? { socketedGems: [...slot.socketedGems] } : {}),
              }
            : null
        ),
      };
    }
    return out;
  }

  private buildTurretTargetCandidates(): TurretTargetCandidate[] {
    const candidates: TurretTargetCandidate[] = [];
    if (this.enemyPool) {
      const enemies = this.enemyPool.getActiveEnemyPositions();
      for (let i = 0; i < enemies.length; i += 1) {
        candidates.push({
          id: `enemy_${i}`,
          x: enemies[i].x,
          y: enemies[i].y,
          isHostile: true,
          alive: true,
        });
      }
    }
    const bossHit = this.bossEntity?.getHitTarget();
    if (bossHit) {
      candidates.push({
        id: 'boss',
        x: bossHit.x,
        y: bossHit.y,
        isHostile: true,
        alive: true,
      });
    }
    return candidates;
  }

  private stepBaseDefenseTurrets(dtSec: number): void {
    const candidates = this.buildTurretTargetCandidates();
    let evaluated = 0;
    for (const turret of this.turretRuntimeMap.values()) {
      if (evaluated >= TURRET_MAX_ACTIVE_EVAL) {
        break;
      }
      evaluated += 1;

      if (turret.cooldownRemainingSec > 0) {
        turret.cooldownRemainingSec = Math.max(0, turret.cooldownRemainingSec - dtSec);
      }
      if (!turret.enabled || turret.cooldownRemainingSec > 0 || candidates.length === 0) {
        continue;
      }
      this.tryFireSingleTurret(turret, candidates, false);
    }
  }

  private tryFireSingleTurret(
    turret: {
      x: number;
      y: number;
      blockId: number;
      enabled: boolean;
      cooldownRemainingSec: number;
    },
    candidates: readonly TurretTargetCandidate[],
    forcePulse: boolean
  ): boolean {
    if (!this.projectilePool) {
      return false;
    }
    const profile = getTurretProfileByBlockId(turret.blockId);
    if (!profile) {
      return false;
    }
    const originX = (turret.x + 0.5) * TILE_SIZE;
    const originY = (turret.y + 0.35) * TILE_SIZE;
    const target = selectTurretTarget(originX, originY, profile.rangePx, candidates);
    if (!target) {
      return false;
    }

    const dx = target.x - originX;
    const dy = target.y - originY;
    const dist = Math.hypot(dx, dy) || 1;
    const gravityLead = profile.projectileKind === 'bow_arrow' ? -14 : 0;

    this.projectilePool.spawn({
      owner: 'player',
      kind: profile.projectileKind,
      x: originX,
      y: originY,
      vx: (dx / dist) * profile.projectileSpeed,
      vy: (dy / dist) * profile.projectileSpeed + gravityLead,
      damage: profile.damage,
      damageType: profile.element,
      isCrit: false,
      label: profile.name,
      knockbackStrength: 5,
      sourceName: `Taret:${profile.name}`,
      statusEffectId: profile.statusEffectId ?? null,
      statusDurationMs: profile.statusEffectId ? 4000 : 0,
      statusPower: profile.statusEffectId ? 4 : 0,
      chainLightningCount: profile.chainLightningCount ?? 0,
      chainLightningRadiusPx: profile.chainLightningCount ? 140 : 0,
    });

    const isWired = this.wiringSystem?.hasWire(turret.x, turret.y) ?? false;
    turret.cooldownRemainingSec = forcePulse
      ? Math.max(0.25, computeTurretCooldown(profile.baseCooldownSec, true) * 0.5)
      : computeTurretCooldown(profile.baseCooldownSec, isWired);

    soundEngine.playSfx('turret_fire');
    const sparkElem =
      profile.element === 'fire'
        ? 'fire'
        : profile.element === 'lightning'
          ? 'lightning'
          : 'earth';
    this.particlePool?.emitCombatSparks(originX, originY, sparkElem, 4);
    return true;
  }

  private handleWiredTurretTrigger(tx: number, ty: number): void {
    const turret = this.turretRuntimeMap.get(makeBaseTileKey(tx, ty));
    if (!turret || !turret.enabled) {
      return;
    }
    const candidates = this.buildTurretTargetCandidates();
    if (!this.tryFireSingleTurret(turret, candidates, true)) {
      this.particlePool?.emitCombatSparks(
        (tx + 0.5) * TILE_SIZE,
        (ty + 0.35) * TILE_SIZE,
        'lightning',
        3
      );
    }
  }

  private handleTurretToggle(tx: number, ty: number): void {
    if (!this.activeWorld || !this.activeWorld.inBounds(tx, ty)) {
      return;
    }
    const fg = this.activeWorld.getFg(tx, ty);
    const profile = getTurretProfileByBlockId(fg);
    if (!profile) {
      return;
    }
    const key = makeBaseTileKey(tx, ty);
    let entry = this.turretRuntimeMap.get(key);
    if (!entry) {
      entry = {
        x: tx,
        y: ty,
        blockId: fg,
        enabled: true,
        cooldownRemainingSec: 0,
      };
      this.turretRuntimeMap.set(key, entry);
    }
    entry.enabled = !entry.enabled;
    this.chunkPool?.markTileDirty(tx, ty);
    this.markWorldDirty();
    soundEngine.playSfx('mech_click');
    const isWired = this.wiringSystem?.hasWire(tx, ty) ?? false;
    const wireSuffix = isWired ? ' (⚡ Kablo Hızlandırması +%20 Aktif)' : '';
    eventBus.emit('hud:notice', {
      message: entry.enabled
        ? `🎯 ${profile.name} Açıldı.${wireSuffix}`
        : `⏸ ${profile.name} Kapatıldı.`,
      tone: 'info',
    });
  }

  private handleDisplayStandInteract(tx: number, ty: number, blockId: number): void {
    if (!this.inventorySystem || !this.activeWorld) {
      return;
    }
    const standType = getDisplayStandTypeByBlockId(blockId);
    if (!standType) {
      return;
    }
    const key = makeBaseTileKey(tx, ty);
    const currentStand: DisplayStandData = this.displayStandMap.get(key) ?? {
      type: standType,
      items: standType === 'mannequin' ? [null, null, null] : [null],
    };

    const selectedIdx = this.inventorySystem.getSelectedIndex();
    const heldSlot = this.inventorySystem.getSelectedSlot();
    const heldItemDef = heldSlot ? getItemById(heldSlot.itemId) : undefined;

    const result = interactWithDisplayStand(currentStand, heldSlot, heldItemDef);
    if (!result.changed) {
      const rejectMsg =
        result.action === 'empty'
          ? standType === 'mannequin'
            ? '🛡️ Zırh Mankeni boş — Miğfer, Göğüslük veya Pantolon tutup sağ tıkla.'
            : '⚔ Silah Rafı boş — Bir silah veya alet tutup sağ tıkla.'
          : standType === 'mannequin'
            ? '🛡️ Zırh Mankenine yalnızca Miğfer, Göğüslük veya Pantolon takılabilir.'
            : '⚔ Silah Rafına yalnızca silah veya alet asılabilir.';
      eventBus.emit('hud:notice', {
        message: rejectMsg,
        tone: 'warning',
      });
      return;
    }

    this.displayStandMap.set(key, result.nextStand);

    if (result.consumedFromHeld && heldSlot) {
      if (heldSlot.count > 1) {
        this.inventorySystem.setSlotByRef(
          { container: 'hotbar', index: selectedIdx },
          { ...heldSlot, count: heldSlot.count - 1 }
        );
        if (result.returnedItem) {
          this.inventorySystem.addItem(
            result.returnedItem.itemId,
            result.returnedItem.count,
            result.returnedItem.rarity,
            result.returnedItem.upgradeLevel ?? 0,
            false,
            result.returnedItem.enchantId,
            result.returnedItem.socketedGems,
            result.returnedItem.purity,
            result.returnedItem.rolledRarity
          );
        }
      } else {
        this.inventorySystem.setSlotByRef(
          { container: 'hotbar', index: selectedIdx },
          result.returnedItem
        );
      }
    } else if (result.returnedItem) {
      if (!heldSlot) {
        this.inventorySystem.setSlotByRef(
          { container: 'hotbar', index: selectedIdx },
          result.returnedItem
        );
      } else {
        this.inventorySystem.addItem(
          result.returnedItem.itemId,
          result.returnedItem.count,
          result.returnedItem.rarity,
          result.returnedItem.upgradeLevel ?? 0,
          false,
          result.returnedItem.enchantId,
          result.returnedItem.socketedGems,
          result.returnedItem.purity,
          result.returnedItem.rolledRarity
        );
      }
    }

    const equipLabel = heldItemDef?.name ?? 'Eşya';
    const returnedLabel = result.returnedItem
      ? (getItemById(result.returnedItem.itemId)?.name ?? result.returnedItem.itemId)
      : '';
    const noticeMsg =
      result.action === 'equipped'
        ? standType === 'mannequin'
          ? `🛡️ ${equipLabel} Zırh Mankenine giydirildi.`
          : `⚔ ${equipLabel} Silah Rafına asıldı.`
        : result.action === 'swapped'
          ? `🔄 ${equipLabel} sergilendi, ${returnedLabel} envantere geri alındı.`
          : `📦 ${returnedLabel} sergiden eksiksiz geri alındı.`;

    this.chunkPool?.markTileDirty(tx, ty);
    this.markWorldDirty();
    soundEngine.playSfx('display_equip');
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: noticeMsg,
      tone: 'success',
    });
  }

  private handleDisplayStandBroken(tx: number, ty: number): void {
    const key = makeBaseTileKey(tx, ty);
    const stand = this.displayStandMap.get(key);
    this.displayStandMap.delete(key);
    if (stand && this.inventorySystem) {
      let returnedCount = 0;
      for (const storedSlot of stand.items) {
        if (!storedSlot) {
          continue;
        }
        const addRes = this.inventorySystem.addItem(
          storedSlot.itemId,
          storedSlot.count,
          storedSlot.rarity,
          storedSlot.upgradeLevel ?? 0,
          false,
          storedSlot.enchantId,
          storedSlot.socketedGems,
          storedSlot.purity,
          storedSlot.rolledRarity
        );
        returnedCount += addRes.added;
        if (addRes.leftover > 0) {
          this.droppedItemPool?.spawnAtTile(
            tx,
            ty,
            storedSlot.itemId,
            addRes.leftover,
            storedSlot.rolledRarity ?? storedSlot.rarity,
            storedSlot.purity
          );
        }
      }
      if (returnedCount > 0) {
        this.emitInventoryChanged();
        this.emitCraftingChanged();
        this.emitCombatChanged();
        eventBus.emit('hud:notice', {
          message: `🛡️ Sergi standı kırıldı — ${returnedCount} sergilenen eşya tüm kalite/efsun/mücevher değerleriyle envanterine iade edildi.`,
          tone: 'info',
        });
      }
    }
    this.emitSnapshot(this.time.now, true);
  }

  // ==================== v4.6.1 MODULAR PLAYTEST & AUTO-BOT HELPERS ====================

  private resetPlaytestTelemetry(): void {
    this.playtestDamageDealt = 0;
    this.playtestDamageTaken = 0;
    this.playtestCombatDurationSec = 0;
    this.playtestDeathCount = 0;
    this.playtestPotionCooldownSec = 0;
    this.playtestTargetHpTrack.clear();
    this.playtestLastPlayerHp = this.characterStats?.getHp() ?? -1;
  }

  private collectBotPotionSlots(): AutoPlayBotPotionSlot[] {
    if (!this.inventorySystem) {
      return [];
    }
    const snap = this.inventorySystem.getFullSnapshot(null);
    const potions: AutoPlayBotPotionSlot[] = [];
    const scanContainer = (
      slots: readonly (import('../data/types').InventorySlot | null)[],
      container: 'hotbar' | 'main'
    ): void => {
      for (let i = 0; i < slots.length; i += 1) {
        const slot = slots[i];
        if (!slot || slot.count <= 0) {
          continue;
        }
        const def = getItemById(slot.itemId);
        if (!def || def.category !== 'consumable') {
          continue;
        }
        if (slot.itemId === 'elixir_of_renewal') {
          potions.push({
            itemId: slot.itemId,
            kind: 'health',
            restoreAmount: 140,
            container,
            slotIndex: i,
          });
        } else if (slot.itemId === 'health_potion') {
          potions.push({
            itemId: slot.itemId,
            kind: 'health',
            restoreAmount: 60,
            container,
            slotIndex: i,
          });
        } else if ((def.mealHealHp ?? 0) > 0) {
          potions.push({
            itemId: slot.itemId,
            kind: 'health',
            restoreAmount: def.mealHealHp ?? 0,
            container,
            slotIndex: i,
          });
        } else if (slot.itemId === 'mana_potion') {
          potions.push({
            itemId: slot.itemId,
            kind: 'mana',
            restoreAmount: 60,
            container,
            slotIndex: i,
          });
        }
      }
    };
    scanContainer(snap.hotbar, 'hotbar');
    scanContainer(snap.main, 'main');
    return potions;
  }

  private computeLiveAutoPlayBotDecision(dtSec: number): AutoPlayBotDecision | null {
    if (!this.player || !this.activeWorld || !this.characterStats) {
      return null;
    }
    if (this.playtestPotionCooldownSec > 0) {
      this.playtestPotionCooldownSec = Math.max(0, this.playtestPotionCooldownSec - dtSec);
    }

    const body = this.player.getBody();
    const derived = this.characterStats.getDerivedStats();
    const selectedSlot = this.inventorySystem?.getSelectedSlot() ?? null;
    const selectedDef = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const weaponType = selectedDef?.weaponType ?? null;

    let weaponCategory: AutoPlayBotWeaponCategory = 'melee';
    if (weaponType === 'bow' || weaponType === 'crossbow' || weaponType === 'boomerang') {
      weaponCategory = 'ranged';
    } else if (weaponType === 'staff' || weaponType === 'summon') {
      weaponCategory = 'magic';
    }
    const rangePxFromDef = selectedDef?.rangeTiles ? selectedDef.rangeTiles * 16 : undefined;
    const weaponRangePx =
      weaponCategory === 'melee'
        ? Math.max(40, rangePxFromDef ?? 48)
        : Math.max(160, rangePxFromDef ?? 220);

    const targets: AutoPlayBotTarget[] = [];
    const bossTarget = this.bossEntity?.getBotTargetSnapshot() ?? null;
    if (bossTarget) {
      targets.push(bossTarget);
    }
    if (this.enemyPool) {
      const enemyTargets = this.enemyPool.getBotTargetSnapshots();
      for (let i = 0; i < enemyTargets.length; i += 1) {
        targets.push(enemyTargets[i]);
      }
    }

    const decision = computeAutoPlayDecision({
      playerX: body.x,
      playerY: body.y,
      playerWidth: body.width,
      playerHeight: body.height,
      playerGrounded: body.grounded,
      playerHp: this.characterStats.getHp(),
      playerMaxHp: derived.maxHealth,
      playerMana: this.characterStats.getMana(),
      playerMaxMana: derived.maxMana,
      dashReady: this.player.getDashState().cooldownRemainingMs <= 0,
      weaponCategory,
      weaponRangePx,
      wallAheadLeft: this.player.hasSolidWallAtSide(this.activeWorld, -1),
      wallAheadRight: this.player.hasSolidWallAtSide(this.activeWorld, 1),
      manualInputActive: this.player.hasManualMovementInput(),
      targets,
      incomingProjectiles: this.projectilePool?.getEnemyProjectileSnapshots() ?? [],
      potions: this.collectBotPotionSlots(),
    });

    this.playtestBotStatusLabel = decision.statusLabel;
    this.playtestActiveTargetName = decision.activeTargetName;

    if (decision.drinkPotion && this.playtestPotionCooldownSec <= 0) {
      this.handleUseInventorySlot(decision.drinkPotion.container, decision.drinkPotion.slotIndex);
      this.playtestPotionCooldownSec = 0.85;
    }

    return decision;
  }

  private stepPlaytestTelemetry(dtSec: number): void {
    const activeIds = new Set<string>();
    const bossTarget = this.bossEntity?.getBotTargetSnapshot() ?? null;
    if (bossTarget) {
      activeIds.add(bossTarget.id);
      const prev = this.playtestTargetHpTrack.get(bossTarget.id);
      if (prev !== undefined && bossTarget.hp < prev) {
        this.playtestDamageDealt += prev - bossTarget.hp;
      }
      this.playtestTargetHpTrack.set(bossTarget.id, bossTarget.hp);
    }
    const enemyTargets = this.enemyPool?.getBotTargetSnapshots() ?? [];
    for (let i = 0; i < enemyTargets.length; i += 1) {
      const t = enemyTargets[i];
      activeIds.add(t.id);
      const prev = this.playtestTargetHpTrack.get(t.id);
      if (prev !== undefined && t.hp < prev) {
        this.playtestDamageDealt += prev - t.hp;
      }
      this.playtestTargetHpTrack.set(t.id, t.hp);
    }

    // Credit remaining HP of defeated tracked targets that disappeared during active combat
    for (const [trackedId, lastHp] of Array.from(this.playtestTargetHpTrack.entries())) {
      if (!activeIds.has(trackedId)) {
        if (lastHp > 0 && lastHp <= 600) {
          this.playtestDamageDealt += lastHp;
        }
        this.playtestTargetHpTrack.delete(trackedId);
      }
    }

    if (this.characterStats) {
      const curHp = this.characterStats.getHp();
      if (this.playtestLastPlayerHp >= 0 && curHp < this.playtestLastPlayerHp) {
        this.playtestDamageTaken += this.playtestLastPlayerHp - curHp;
      }
      this.playtestLastPlayerHp = curHp;
    }

    if (activeIds.size > 0 && !this.deathState.isDead) {
      this.playtestCombatDurationSec += dtSec;
    }
  }

  private handlePlaytestApplyStagePreset(presetId: PlaytestStagePresetId): void {
    const inv = this.inventorySystem;
    const stats = this.characterStats;
    if (!inv || !stats) {
      return;
    }

    const preset = getPlaytestStagePreset(presetId);
    this.devToolsUsed = true;

    // 1. Equip armor + accessories cleanly (auto-routed to matching EquipmentSlotKey)
    const equipItemAuto = (itemId: string | undefined): void => {
      if (!itemId) {
        return;
      }
      const def = getItemById(itemId);
      if (!def) {
        return;
      }
      inv.setHotbarSlot(8, {
        itemId,
        count: 1,
        rarity: def.baseRarity ?? 'rare',
        upgradeLevel: 0,
      });
      inv.equipItem({ container: 'hotbar', index: 8 });
      inv.setHotbarSlot(8, null);
    };

    inv.clearHotbar();
    equipItemAuto(preset.equipment.head);
    equipItemAuto(preset.equipment.chest);
    equipItemAuto(preset.equipment.legs);
    equipItemAuto(preset.equipment.accessory1);
    equipItemAuto(preset.equipment.accessory2);

    // 2. Populate hotbar slots 0..7 cleanly with stage weapons, pickaxe, and potions
    for (let i = 0; i < preset.hotbarItems.length && i < 8; i += 1) {
      const entry = preset.hotbarItems[i];
      const def = getItemById(entry.itemId);
      if (!def) {
        continue;
      }
      inv.setHotbarSlot(i, {
        itemId: entry.itemId,
        count: entry.count,
        rarity: entry.rarity ?? def.baseRarity ?? 'common',
        upgradeLevel: 0,
      });
    }
    inv.selectSlot(0);

    // 3. Add supplementary ammo, biome potions, and seals into inventory
    for (const entry of preset.supplyItems) {
      const def = getItemById(entry.itemId);
      if (!def) {
        continue;
      }
      inv.addItem(entry.itemId, entry.count, entry.rarity ?? def.baseRarity ?? 'common', 0, false);
    }

    // 4. Apply stage character level & balanced base stats, then refill HP/Mana
    const equipSnap = inv.getFullSnapshot(null).equipment;
    stats.restoreState(
      {
        level: preset.level,
        xp: 0,
        unspentStatPoints: 0,
        baseStats: { ...preset.baseStats },
        hp: 9999,
        mana: 9999,
      },
      equipSnap
    );
    stats.restoreFull();
    this.syncStatsFromEquipment();
    this.player?.setArmorVisuals(this.resolvePlayerArmorVisuals());

    // 5. Apply Outer Realms & Biome Dungeon unlock states if required by preset
    if (preset.unlockOuterRealms && !this.outerRealmsUnlocked && this.activeWorld) {
      this.outerRealmsUnlocked = true;
      this.applyActiveWorldBounds();
      this.outerBarrierGfx?.clear();
    }
    if (preset.unlockAllBiomeDungeons && this.activeWorld) {
      for (const dungeon of this.activeBiomeDungeons) {
        if (!this.unlockedBiomeDungeonIds.has(dungeon.id)) {
          this.unlockBiomeDungeonGate(dungeon, null, true);
        }
      }
    }

    this.craftingSystem?.syncDiscoveryFromInventory(inv);
    this.emitInventoryChanged();
    this.emitCraftingChanged();
    this.emitCombatChanged();
    this.emitDungeonChanged();
    this.resetPlaytestTelemetry();
    this.markWorldDirty();
    this.emitSnapshot(this.time.now, true);
    eventBus.emit('hud:notice', {
      message: `🧪 Aşama Kiti Uygulandı: ${preset.label}`,
      tone: 'success',
    });
  }

  private handlePlaytestTeleport(target: PlaytestTeleportTarget): void {
    if (!this.activeWorld || !this.activeWorldResult || !this.player) {
      return;
    }

    const snapPlayerToTile = (tx: number, ty: number, notice: string): void => {
      if (!this.player) {
        return;
      }
      const pos = getSpawnPixelPosition({ x: tx, y: ty });
      this.player.reset(pos.x, pos.y);
      const cam = this.cameras.main;
      cam.centerOn(pos.x + 6, pos.y - 24);
      this.chunkPool?.primeVisible(cam);
      this.parallaxBg?.snapToBiome(this.getCurrentPlayerBiomeId());
      this.updateParallax();
      if (this.stepExplorationAtTile(tx, ty)) {
        this.emitCombatChanged();
      }
      eventBus.emit('hud:notice', { message: notice, tone: 'info' });
      this.emitSnapshot(this.time.now, true);
    };

    switch (target.kind) {
      case 'spawn':
        this.teleportToTarget('starter_forest');
        eventBus.emit('hud:notice', {
          message: '📍 Başlangıç Noktasına (Spawn) ışınlandın.',
          tone: 'info',
        });
        break;
      case 'biome_surface':
        this.teleportToTarget(target.biomeId);
        eventBus.emit('hud:notice', {
          message: `🧭 Biyom Yüzeyi: ${target.biomeId} bölgesine ışınlandın.`,
          tone: 'info',
        });
        break;
      case 'barrier': {
        const isLeft = target.side === 'left';
        const tx = isLeft
          ? Math.max(8, this.worldPlayableBounds.innerMinX + 6)
          : Math.min(this.activeWorld.width - 8, this.worldPlayableBounds.innerMaxX - 6);
        const stand = this.findSurfaceStandTileNearX(this.activeWorld, tx);
        snapPlayerToTile(
          stand.x,
          stand.y,
          isLeft
            ? '⬅️ Sol Kadim Sınır Kalkanına ışınlandın.'
            : '➡️ Sağ Kadim Sınır Kalkanına ışınlandın.'
        );
        break;
      }
      case 'deep_abyss': {
        const isOuter = target.tier === 'outer';
        if (isOuter && !this.outerRealmsUnlocked) {
          this.outerRealmsUnlocked = true;
          this.applyActiveWorldBounds();
        }
        const tx = isOuter
          ? Math.max(24, Math.floor(this.worldPlayableBounds.innerMinX * 0.5))
          : Math.floor(
              (this.worldPlayableBounds.innerMinX + this.worldPlayableBounds.innerMaxX) * 0.5
            );
        const targetY = Math.min(
          this.activeWorld.height - 16,
          Math.floor(this.activeWorld.height * 0.86)
        );
        // Carve a tiny safe landing alcove if deep abyss rock is completely solid
        let safeY = targetY;
        let foundAir = false;
        for (let y = targetY - 12; y <= Math.min(this.activeWorld.height - 8, targetY + 12); y += 1) {
          if (
            !isBlockSolid(this.activeWorld.getFg(tx, y)) &&
            !isBlockSolid(this.activeWorld.getFg(tx, y - 1)) &&
            !isBlockSolid(this.activeWorld.getFg(tx, y - 2))
          ) {
            safeY = y;
            foundAir = true;
            break;
          }
        }
        if (!foundAir) {
          for (let dx = -2; dx <= 2; dx += 1) {
            for (let dy = -3; dy <= 0; dy += 1) {
              this.activeWorld.setFg(tx + dx, safeY + dy, BLOCK_ID.AIR);
            }
            this.activeWorld.setFg(tx + dx, safeY + 1, BLOCK_ID.OBSIDIAN);
          }
          this.chunkPool?.markTileDirty(tx, safeY);
        }
        snapPlayerToTile(
          tx,
          safeY,
          isOuter
            ? '🕳 2. Kademe Kara Uçurum (Dış Derinlik) bölgesine ışınlandın.'
            : '🕳 1. Kademe Kara Uçurum (İç Derinlik) bölgesine ışınlandın.'
        );
        break;
      }
      case 'biome_dungeon': {
        const dungeon = this.activeBiomeDungeons.find((d) => d.id === target.dungeonId);
        if (!dungeon) {
          eventBus.emit('hud:notice', {
            message: 'Bu dünyada ilgili v4.4.0 Biyom Zindanı bulunamadı.',
            tone: 'warning',
          });
          return;
        }
        if (dungeon.outerRealm && !this.outerRealmsUnlocked) {
          this.outerRealmsUnlocked = true;
          this.applyActiveWorldBounds();
        }
        if (target.spot === 'altar' && !this.unlockedBiomeDungeonIds.has(dungeon.id)) {
          this.unlockBiomeDungeonGate(dungeon, null, true);
        }
        const dest = target.spot === 'altar' ? dungeon.altarTile : dungeon.entranceTile;
        snapPlayerToTile(
          dest.x,
          dest.y,
          target.spot === 'altar'
            ? `⚔ ${dungeon.name} — Mini-Boss Sunağına ışınlandın.`
            : `🏛 ${dungeon.name} — Zindan Girişine ışınlandın.`
        );
        this.emitDungeonChanged();
        break;
      }
    }
  }

  private handlePlaytestSummonAndFight(
    kind: 'boss' | 'miniboss' | 'archetype',
    targetId: string,
    enableBot: boolean
  ): void {
    if (!this.activeWorld || !this.player) {
      return;
    }
    this.resetPlaytestTelemetry();

    if (kind === 'boss') {
      this.handleDevSummonBoss(targetId);
    } else if (this.enemyPool) {
      const pTile = this.getPlayerCenterTile();
      const dir = this.player.getBody().facing === 'left' ? -1 : 1;
      const spawnX = Math.max(4, Math.min(this.activeWorld.width - 5, pTile.x + dir * 7));
      const spawnY = Math.max(4, Math.min(this.activeWorld.height - 5, pTile.y - 1));
      const spawned = this.enemyPool.spawnEnemy(targetId, spawnX, spawnY, false);
      const def = getEnemyById(targetId);
      eventBus.emit('hud:notice', {
        message: spawned
          ? `⚔ Savaş Testi Başladı: ${def?.name ?? targetId}`
          : 'Düşman havuzu dolu (24/24).',
        tone: spawned ? 'info' : 'warning',
      });
    }

    if (enableBot) {
      this.playtestNoclipEnabled = false;
      this.playtestAutoBotEnabled = true;
      this.playtestBotStatusLabel = 'Savaşa Kilitlendi';
    }
    this.emitSnapshot(this.time.now, true);
  }
}
