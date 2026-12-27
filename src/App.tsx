import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { soundEngine } from './audio/SoundEngine';
import { ErrorLogger, type ErrorLogEntry } from './core/ErrorLogger';
import {
  eventBus,
  type GameSettings,
  type GameState,
  type UISnapshot,
} from './core/EventBus';
import { shouldShowOrientationGuard } from './core/fullscreenLogic';
import { gameManager } from './core/GameManager';
import { settingsManager } from './core/SettingsManager';
import { TOTAL_ACHIEVEMENTS } from './data/AchievementRegistry';
import type {
  BossStateSnapshot,
  CollectionSnapshot,
  CombatStateSnapshot,
  CraftingSnapshot,
  DeterminismCheckResult,
  DungeonSnapshot,
  ExplorationSnapshot,
  ForgeTab,
  HotbarSnapshot,
  InventorySnapshot,
  LifeSystemsSnapshot,
  NpcId,
  NpcSnapshot,
  PlayerShopSnapshot,
  QuestSnapshot,
  SaveOperationFeedback,
  StationType,
  WorldEventSnapshot,
  WorldGenerationResult,
  WorldSlotSummary,
} from './data/types';
import { COMBAT_VFX_POOL_CAPACITY } from './game/entities/combatVfxLogic';
import { DROPPED_ITEM_POOL_CAPACITY } from './game/entities/droppedItemLogic';
import { PARTICLE_POOL_CAPACITY } from './game/entities/particleLogic';
import { PROJECTILE_POOL_CAPACITY } from './game/entities/projectileLogic';
import { readJsonFile } from './storage/BackupManager';
import { GAME_VERSION, saveManager } from './storage/SaveManager';
import { DEFAULT_ACCESSORY_ABILITIES } from './systems/accessoryAbilityLogic';
import { DEFAULT_ACHIEVEMENT_STATS } from './systems/achievementLogic';
import { CharacterStatsSystem } from './systems/CharacterStatsSystem';
import { createEmptyCompanionHudSummary } from './systems/companionMountLogic';
import { computeCollectionStats } from './systems/collectionLogic';
import { CraftingSystem } from './systems/CraftingSystem';
import { getDifficultyProfile } from './systems/difficultyLogic';
import { createEmptyEquipmentState, InventorySystem } from './systems/InventorySystem';
import { ANIMAL_POOL_CAPACITY } from './systems/husbandryLogic';
import { createDefaultMasteries, createIdleFishingSnapshot } from './systems/lifeSystemsLogic';
import { ENEMY_POOL_CAPACITY } from './systems/spawnLogic';
import { SpellSystem } from './systems/SpellSystem';
import {
  isCompactHudViewport,
  resolveActiveInputMode,
  resolveHudDeviceTier,
  type ActiveInputMode,
  type HudDeviceTier,
} from './systems/touchInputLogic';
import {
  touchLayoutManager,
  type TouchLayoutConfig,
} from './systems/TouchLayoutManager';
import {
  IOS_DELAYED_RESIZE_MS,
  resolveVisualViewportSize,
} from './game/phaserViewportLogic';
import { createNewWorldTutorialState } from './systems/tutorialLogic';
import { createDefaultWorldEventState } from './systems/worldEventLogic';
import { virtualInputBridge } from './systems/VirtualInputBridge';
import { AchievementsModal } from './ui/AchievementsModal';
import { BossBar } from './ui/BossBar';
import type { CodexTabId } from './systems/codexLogic';
import { CollectionModal } from './ui/CollectionModal';
import { ControlsHelpModal } from './ui/ControlsHelpModal';
import { CraftingModal } from './ui/CraftingModal';
import { DevToolsPanel } from './ui/DevToolsPanel';
import { EnchantModal } from './ui/EnchantModal';
import { ForgeModal } from './ui/ForgeModal';
import { HUD, type HudNoticeState } from './ui/HUD';
import { InventoryModal } from './ui/InventoryModal';
import { MainMenu } from './ui/MainMenu';
import { Minimap } from './ui/Minimap';
import {
  createEmptyPlayerShopState,
  PLAYER_SHOP_SLOT_COUNT,
} from './systems/playerShopLogic';
import { FullscreenToggleButton } from './ui/FullscreenToggleButton';
import { NPCModal } from './ui/NPCModal';
import { OrientationGuard } from './ui/OrientationGuard';
import { PlayerShopModal } from './ui/PlayerShopModal';
import { PlaytestPluginDrawer } from './ui/PlaytestPluginDrawer';
import { QuestJournalModal } from './ui/QuestJournalModal';
import { SettingsModal } from './ui/SettingsModal';
import { SpellbookModal } from './ui/SpellbookModal';
import {
  StoryVictoryModal,
  type StoryVictoryPayload,
} from './ui/StoryVictoryModal';
import { TouchControls } from './ui/TouchControls';
import { TouchLayoutEditor } from './ui/TouchLayoutEditor';
import { WorldMapModal } from './ui/WorldMapModal';

const INITIAL_NPC_POOL_CAPACITY = 8;

const LazyPhaserHost = lazy(() =>
  import('./game/PhaserHost').then((mod) => ({ default: mod.PhaserHost }))
);

const INITIAL_SETTINGS: GameSettings = settingsManager.getSettings();

const INITIAL_SNAPSHOT: UISnapshot = {
  state: gameManager.getState(),
  playerX: 12808,
  playerY: 1968,
  tileX: 800,
  tileY: 123,
  worldLayer: 'surface',
  biomeId: 'starter_forest',
  dominantElement: 'earth',
  velocityX: 0,
  velocityY: 0,
  grounded: true,
  facing: 'right',
  fps: 60,
  frameTimeMs: 16.7,
  snapshotRateHz: 4.0,
  cameraZoom: INITIAL_SETTINGS.cameraZoom,
  lightingTimeMs: 0,
  lastLocalLightingMs: 0,
  modifiedBlocksCount: 0,
  modifiedChunksCount: 0,
  lastSaveSizeKB: 0,
  storagePersistStatus: 'unknown',
  activeDroppedItems: 0,
  droppedItemPoolCapacity: DROPPED_ITEM_POOL_CAPACITY,
  activeProjectiles: 0,
  projectilePoolCapacity: PROJECTILE_POOL_CAPACITY,
  activeEnemies: 0,
  enemyPoolCapacity: ENEMY_POOL_CAPACITY,
  activeNpcs: 0,
  npcPoolCapacity: INITIAL_NPC_POOL_CAPACITY,
  activeAnimals: 0,
  animalPoolCapacity: ANIMAL_POOL_CAPACITY,
  spawnMode: 'day',
  activeBossName: null,
  activeBossPhase: 0,
  defeatedBossCount: 0,
  defeatedEchoCount: 0,
  collectionPercent: 0,
  pedestalCount: 0,
  activeTitleName: null,
  activeTitleColor: null,
  activeQuestsCount: 1,
  completedQuestsCount: 0,
  activeMajorEventName: null,
  activeMinorEventName: null,
  worldName: 'Kadim Dünya',
  slotId: 'autosave_main',
  difficulty: 'normal',
  autoSave: {
    dirty: false,
    saving: false,
    lastSavedIso: null,
    lastSavedAtMs: null,
    lastReason: null,
    lastError: null,
  },
  gameTime: gameManager.getGameTime(),
  chunkMetrics: {
    poolSize: 0,
    activeChunks: 0,
    dirtyQueueLength: 0,
    lastRedrawMs: 0,
    avgRedrawMs: 0,
  },
  activeParticles: 0,
  particlePoolCapacity: PARTICLE_POOL_CAPACITY,
  ambientAtmosphereActive: INITIAL_SETTINGS.graphicsQuality !== 'performance',
  activeCombatVfx: 0,
  combatVfxPoolCapacity: COMBAT_VFX_POOL_CAPACITY,
  unlockedSpellCount: 4,
  totalElementReactions: 0,
  activeLiquidQueueSize: 0,
  breathPercent: 100,
  isSubmerged: false,
  waterBreathingRemainingMs: 0,
  housedNpcCount: 0,
  totalNpcCount: 7,
  settlementTierLabel: 'Yalnız',
  graphicsQuality: INITIAL_SETTINGS.graphicsQuality,
  playerShopVaultCopper: 0,
  playerShopListingCount: 0,
  audioStatus: soundEngine.getStatus(),
  activeMusicTrack: soundEngine.getActiveMusicTrack(),
  activeAmbientTrack: soundEngine.getActiveAmbientTrack(),
  naturalWeather: 'clear',
  effectiveWeather: 'clear',
  playerAnimFrame: 'idle #1/2',
  parallaxBiomeSummary: 'starter_forest %100',
  wiredTileCount: 0,
  activeTimerCount: 0,
  wireViewEnabled: false,
  smartCursorEnabled: settingsManager.isSmartCursorEnabled(),
  accessoryAbilities: DEFAULT_ACCESSORY_ABILITIES,
  dungeonVersion: 4,
  worldGenVersion: 8,
  outerRealmsUnlocked: false,
  worldPlayableBounds: { innerMinX: 600, innerMaxX: 1800 },
  undergroundCabinCount: 0,
  solvedDungeonPuzzleCount: 0,
  clearedDungeonCount: 0,
  activeDungeonAmbush: null,
  maxActiveEnemies: 2,
  activeEliteEnemies: 0,
  spawnCooldownSec: 6.5,
  inSafeZone: true,
  safeZoneReason: 'spawn_day',
  companion: createEmptyCompanionHudSummary(),
  activeMinions: 0,
  minionPoolCapacity: 4,
  tutorial: createNewWorldTutorialState(),
  worldEventState: createDefaultWorldEventState(),
  activeTurretCount: 0,
  displayStandCount: 0,
  lastDeathPos: null,
  worldSeed: 1337,
  achievements: {
    unlockedIds: [],
    unlockedAt: {},
    stats: DEFAULT_ACHIEVEMENT_STATS,
  },
  achievementToast: null,
};

const INITIAL_PLAYER_SHOP_STATE: PlayerShopSnapshot = {
  ...createEmptyPlayerShopState(),
  maxListings: PLAYER_SHOP_SLOT_COUNT,
  settlementTierLabel: 'Kamp',
  isDay: true,
};

const INITIAL_BOSS_STATE: BossStateSnapshot = {
  activeBoss: null,
  defeatedBossIds: [],
  worldFlags: [],
};

const INITIAL_EXPLORATION_STATE: ExplorationSnapshot = {
  exploredPercent: 0,
  discoveredBiomes: [],
  pins: [],
  waystones: [],
  compassTarget: null,
  mapRevision: 1,
};

const INITIAL_DUNGEON_STATE: DungeonSnapshot = {
  discoveredCount: 0,
  solvedPuzzleCount: 0,
  openedChestCount: 0,
  defeatedGuardianCount: 0,
  activeTrapCount: 0,
  structures: [],
};

const INITIAL_NPC_STATE: NpcSnapshot = {
  houses: [],
  npcs: [],
  housedCount: 0,
  totalNpcCount: 7,
  settlementTier: 'camp',
  settlementTierLabel: 'Kamp',
  lastRestockDay: 1,
  lastHousingCheck: null,
};

const INITIAL_QUEST_STATE: QuestSnapshot = {
  quests: [],
  trackedQuestIds: [],
  activeCount: 1,
  readyToClaimCount: 0,
  completedCount: 0,
  activeMainQuestTitle: null,
  activeMainQuestHint: null,
};

const INITIAL_WORLD_EVENT_STATE: WorldEventSnapshot = {
  activeMajor: null,
  activeMinor: null,
  cooldownRemainingSec: {},
  travelingMerchant: {
    active: false,
    visitIndex: 0,
    tileX: null,
    tileY: null,
    offers: [],
    remainingByItemId: {},
  },
  totalMeteorImpacts: 0,
  activeStormElement: null,
  isBloodNightActive: false,
};

const INITIAL_LIFE_SYSTEMS_STATE: LifeSystemsSnapshot = {
  plantedCropCount: 0,
  matureCropCount: 0,
  wateredCropCount: 0,
  activeAnimals: 0,
  animalPoolCapacity: ANIMAL_POOL_CAPACITY,
  readyProductCount: 0,
  fishing: createIdleFishingSnapshot(),
  respawnTile: null,
  activeMealBuff: null,
  activeFoodBuffs: [],
  masteries: createDefaultMasteries(),
};

function createInitialCollectionSnapshot(): CollectionSnapshot {
  const stats = computeCollectionStats([]);
  return {
    discoveredIds: [],
    discoveredItemIds: [],
    enemyKillCounts: {},
    totalDiscovered: stats.totalDiscovered,
    totalEntries: stats.totalEntries,
    overallPercent: stats.overallPercent,
    byCategory: stats.byCategory,
    unlockedTitleIds: [],
    activeTitleId: null,
    activeTitleName: null,
    activeTitleColor: null,
    pedestalCount: 0,
    occupiedPedestalCount: 0,
    defeatedEchoCount: 0,
  };
}

function createInitialCombatSnapshot(): CombatStateSnapshot {
  const stats = new CharacterStatsSystem(createEmptyEquipmentState());
  const spells = new SpellSystem();
  const derived = stats.getDerivedStats();
  const intelligence = stats.getBaseStats().intelligence;
  return {
    level: stats.getLevel(),
    xp: stats.getXp(),
    xpToNextLevel: stats.getXpToNextLevel(),
    unspentStatPoints: stats.getUnspentStatPoints(),
    baseStats: stats.getBaseStats(),
    derived,
    hp: stats.getHp(),
    maxHealth: derived.maxHealth,
    mana: stats.getMana(),
    maxMana: derived.maxMana,
    dashCooldownRemainingMs: 0,
    dashCooldownTotalMs: derived.dashCooldownMs,
    specialCooldownRemainingMs: 0,
    specialCooldownTotalMs: 2000,
    isDashing: false,
    isInvulnerable: false,
    isBlocking: false,
    isParryWindow: false,
    bowChargeRatio: 0,
    activeWeaponType: null,
    activeWeaponName: null,
    inCombat: false,
    manaRegenPerSec: spells.getCurrentManaRegenPerSec(intelligence),
    fireResistRemainingMs: 0,
    activeSpells: spells.getSlotViews(),
    unlockedSpellIds: spells.getUnlockedSpellIds(),
    activeStatusEffects: [],
    dummyProfileId: 'normal',
    wallet: { copper: 0, ancientTokens: 0 },
    deathState: {
      isDead: false,
      lostCopper: 0,
      remainingCopper: 0,
      killedBy: '',
    },
    autoSpawnEnabled: true,
    godModeEnabled: false,
    breathPercent: 100,
    isSubmerged: false,
    waterBreathingRemainingMs: 0,
  };
}

export default function App() {
  const [snapshot, setSnapshot] = useState<UISnapshot>(INITIAL_SNAPSHOT);
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [isDevToolsOpen, setIsDevToolsOpen] = useState<boolean>(false);
  const [isPlaytestOpen, setIsPlaytestOpen] = useState<boolean>(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState<boolean>(false);
  const [isCraftingOpen, setIsCraftingOpen] = useState<boolean>(false);
  const [isMapOpen, setIsMapOpen] = useState<boolean>(false);
  const [isNpcOpen, setIsNpcOpen] = useState<boolean>(false);
  const [isQuestOpen, setIsQuestOpen] = useState<boolean>(false);
  const [isCollectionOpen, setIsCollectionOpen] = useState<boolean>(false);
  const [isAchievementsOpen, setIsAchievementsOpen] = useState<boolean>(false);
  const [pauseSeedCopied, setPauseSeedCopied] = useState<boolean>(false);
  const [collectionInitialTab, setCollectionInitialTab] = useState<CodexTabId>('inspect');
  const [collectionInitialItemId, setCollectionInitialItemId] = useState<string | null>(null);
  const [isSpellbookOpen, setIsSpellbookOpen] = useState<boolean>(false);
  const [isEnchantOpen, setIsEnchantOpen] = useState<boolean>(false);
  const [isPlayerShopOpen, setIsPlayerShopOpen] = useState<boolean>(false);
  const [isForgeOpen, setIsForgeOpen] = useState<boolean>(false);
  const [forgeInitialTab, setForgeInitialTab] = useState<ForgeTab>('gems');
  const [activeNpcId, setActiveNpcId] = useState<NpcId>('guide');
  const [isMinimapVisible, setIsMinimapVisible] = useState<boolean>(true);
  const [craftingStationFilter, setCraftingStationFilter] = useState<
    StationType | 'all' | 'hand'
  >('all');
  const [errors, setErrors] = useState<readonly ErrorLogEntry[]>(() =>
    ErrorLogger.getEntries()
  );
  const [worldResult, setWorldResult] = useState<WorldGenerationResult | null>(null);
  const hasLoggedBootRenderRef = useRef<boolean>(false);
  if (!hasLoggedBootRenderRef.current) {
    hasLoggedBootRenderRef.current = true;
    console.info('[boot] App first render', { state: snapshot.state });
  }
  const [hotbar, setHotbar] = useState<HotbarSnapshot>(() =>
    new InventorySystem(true).getHotbarSnapshot()
  );
  const [inventory, setInventory] = useState<InventorySnapshot>(() =>
    new InventorySystem(true).getFullSnapshot(null)
  );
  const [crafting, setCrafting] = useState<CraftingSnapshot>(() =>
    new CraftingSystem().getSnapshot(new InventorySystem(true), {})
  );
  const [combat, setCombat] = useState<CombatStateSnapshot>(createInitialCombatSnapshot);
  const [bossState, setBossState] = useState<BossStateSnapshot>(INITIAL_BOSS_STATE);
  const [exploration, setExploration] = useState<ExplorationSnapshot>(INITIAL_EXPLORATION_STATE);
  const [dungeons, setDungeons] = useState<DungeonSnapshot>(INITIAL_DUNGEON_STATE);
  const [npcs, setNpcs] = useState<NpcSnapshot>(INITIAL_NPC_STATE);
  const [quests, setQuests] = useState<QuestSnapshot>(INITIAL_QUEST_STATE);
  const [worldEvents, setWorldEvents] = useState<WorldEventSnapshot>(INITIAL_WORLD_EVENT_STATE);
  const [lifeSystems, setLifeSystems] = useState<LifeSystemsSnapshot>(INITIAL_LIFE_SYSTEMS_STATE);
  const [collection, setCollection] = useState<CollectionSnapshot>(
    createInitialCollectionSnapshot
  );
  const [playerShop, setPlayerShop] = useState<PlayerShopSnapshot>(INITIAL_PLAYER_SHOP_STATE);
  const [determinismCheck, setDeterminismCheck] =
    useState<DeterminismCheckResult | null>(null);
  const [hudNotice, setHudNotice] = useState<HudNoticeState | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<SaveOperationFeedback | null>(null);
  const [storyVictory, setStoryVictory] = useState<StoryVictoryPayload | null>(null);
  const [worlds, setWorlds] = useState<readonly WorldSlotSummary[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isTouchLayoutEditorOpen, setIsTouchLayoutEditorOpen] = useState<boolean>(false);
  const [touchLayout, setTouchLayout] = useState<TouchLayoutConfig>(() =>
    touchLayoutManager.getLayout()
  );
  const [autoSaveBadgeVisible, setAutoSaveBadgeVisible] = useState<boolean>(false);
  const [portraitHintDismissed, setPortraitHintDismissed] = useState<boolean>(false);
  const [inputEnv, setInputEnv] = useState<{
    readonly coarsePointer: boolean;
    readonly maxTouchPoints: number;
    readonly viewportWidth: number;
    readonly viewportHeight: number;
  }>(() => {
    const size =
      typeof window !== 'undefined'
        ? resolveVisualViewportSize(window.innerWidth, window.innerHeight, window.visualViewport)
        : { width: 1440, height: 900 };
    return {
      coarsePointer:
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          ? window.matchMedia('(pointer: coarse)').matches
          : false,
      maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
      viewportWidth: size.width,
      viewportHeight: size.height,
    };
  });
  const pauseImportInputRef = useRef<HTMLInputElement | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    const delayedTimers = new Set<number>();

    const updateEnv = () => {
      const size = resolveVisualViewportSize(
        window.innerWidth,
        window.innerHeight,
        window.visualViewport
      );
      setInputEnv({
        coarsePointer: mediaQuery ? mediaQuery.matches : false,
        maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0,
        viewportWidth: size.width,
        viewportHeight: size.height,
      });
      if (size.width > size.height) {
        setPortraitHintDismissed(false);
      }
    };

    const scheduleDelayedEnvUpdate = () => {
      updateEnv();
      for (const timerId of delayedTimers) {
        window.clearTimeout(timerId);
      }
      delayedTimers.clear();
      for (const delayMs of IOS_DELAYED_RESIZE_MS) {
        const timerId = window.setTimeout(() => {
          delayedTimers.delete(timerId);
          updateEnv();
        }, delayMs);
        delayedTimers.add(timerId);
      }
    };

    const visualViewport = window.visualViewport ?? null;
    window.addEventListener('resize', updateEnv);
    window.addEventListener('orientationchange', scheduleDelayedEnvUpdate);
    visualViewport?.addEventListener('resize', scheduleDelayedEnvUpdate);
    mediaQuery?.addEventListener('change', updateEnv);

    return () => {
      for (const timerId of delayedTimers) {
        window.clearTimeout(timerId);
      }
      delayedTimers.clear();
      window.removeEventListener('resize', updateEnv);
      window.removeEventListener('orientationchange', scheduleDelayedEnvUpdate);
      visualViewport?.removeEventListener('resize', scheduleDelayedEnvUpdate);
      mediaQuery?.removeEventListener('change', updateEnv);
    };
  }, []);

  useEffect(() => {
    return touchLayoutManager.subscribe(setTouchLayout);
  }, []);

  const activeInputMode: ActiveInputMode = resolveActiveInputMode(settings.controlMode, inputEnv);
  const isCompactViewport = isCompactHudViewport(inputEnv.viewportWidth, inputEnv.viewportHeight);
  const hudDeviceTier: HudDeviceTier = resolveHudDeviceTier(
    inputEnv.viewportWidth,
    inputEnv.viewportHeight,
    inputEnv.coarsePointer || inputEnv.maxTouchPoints > 0
  );

  useEffect(() => {
    virtualInputBridge.setModes(activeInputMode, settings.touchActionMode);
    document.body.dataset.inputMode = activeInputMode;
    return () => {
      delete document.body.dataset.inputMode;
    };
  }, [activeInputMode, settings.touchActionMode]);

  useEffect(() => {
    console.info('[boot] App mounted');
    soundEngine.attach();
    const uninstallErrors = ErrorLogger.installGlobalListeners();
    const offErrors = ErrorLogger.subscribe((nextEntries) => {
      setErrors(nextEntries);
    });

    const offSnapshot = eventBus.on('ui:snapshot', (nextSnapshot) => {
      setSnapshot(nextSnapshot);
    });

    const offState = eventBus.on('game:stateChanged', ({ current }) => {
      setSnapshot((prev) =>
        prev.state === current ? prev : { ...prev, state: current }
      );
      if (current !== 'PLAYING') {
        setIsInventoryOpen(false);
        setIsCraftingOpen(false);
        setIsMapOpen(false);
        setIsNpcOpen(false);
        setIsQuestOpen(false);
        setIsCollectionOpen(false);
        setIsSpellbookOpen(false);
        setIsEnchantOpen(false);
        setIsPlayerShopOpen(false);
        setIsForgeOpen(false);
        setIsPlaytestOpen(false);
      }
    });

    const offSettings = eventBus.on('settings:changed', ({ settings: nextSettings }) => {
      setSettings(nextSettings);
      if (!nextSettings.devToolsEnabled) {
        setIsDevToolsOpen(false);
      }
      if (!nextSettings.enablePlaytestPlugin) {
        setIsPlaytestOpen(false);
      }
    });

    const offDevTools = eventBus.on('devtools:toggle', () => {
      if (!settingsManager.isDevToolsEnabled()) {
        setIsDevToolsOpen(false);
        return;
      }
      setIsDevToolsOpen((prev) => !prev);
    });

    const offWorldGenerated = eventBus.on('world:generated', ({ result }) => {
      setWorldResult(result);
      setDeterminismCheck(null);
    });

    const offWorldLoaded = eventBus.on('world:loaded', ({ result }) => {
      setWorldResult(result);
      setDeterminismCheck(null);
    });

    const offDeterminism = eventBus.on('world:determinismChecked', (check) => {
      setDeterminismCheck(check);
    });

    const offInventory = eventBus.on(
      'inventory:changed',
      ({ hotbar: nextHotbar, inventory: nextInventory }) => {
        setHotbar(nextHotbar);
        setInventory(nextInventory);
      }
    );

    const offCrafting = eventBus.on('crafting:changed', (nextCrafting) => {
      setCrafting(nextCrafting);
    });

    const offCombat = eventBus.on('combat:changed', (nextCombat) => {
      setCombat(nextCombat);
    });

    const offBoss = eventBus.on('boss:changed', (nextBossState) => {
      setBossState(nextBossState);
    });

    const offExploration = eventBus.on('exploration:changed', (nextExploration) => {
      setExploration(nextExploration);
    });

    const offDungeons = eventBus.on('dungeon:changed', (nextDungeons) => {
      setDungeons(nextDungeons);
    });

    const offNpcs = eventBus.on('npc:changed', (nextNpcs) => {
      setNpcs(nextNpcs);
    });

    const offQuests = eventBus.on('quests:changed', (nextQuests) => {
      setQuests(nextQuests);
    });

    const offWorldEvents = eventBus.on('worldEvents:changed', (nextEvents) => {
      setWorldEvents(nextEvents);
    });

    const offLifeSystems = eventBus.on('lifeSystems:changed', (nextLife) => {
      setLifeSystems(nextLife);
    });

    const offCollection = eventBus.on('collection:changed', (nextCollection) => {
      setCollection(nextCollection);
    });

    const offPlayerShop = eventBus.on('playerShop:changed', (nextPlayerShop) => {
      setPlayerShop(nextPlayerShop);
    });

    const offModalChanged = eventBus.on(
      'ui:modalChanged',
      ({
        inventoryOpen,
        craftingOpen,
        craftingStationFilter: nextFilter,
        mapOpen,
        npcOpen,
        activeNpcId: nextActiveNpcId,
        questOpen,
        collectionOpen,
        collectionInitialTab: nextCollectionTab,
        collectionInitialItemId: nextCollectionItemId,
        spellbookOpen,
        enchantOpen,
        playerShopOpen,
        forgeOpen,
        forgeInitialTab: nextForgeTab,
      }) => {
        setIsInventoryOpen(inventoryOpen);
        setIsCraftingOpen(craftingOpen);
        setCraftingStationFilter(nextFilter);
        setIsMapOpen(mapOpen);
        setIsNpcOpen(npcOpen);
        setActiveNpcId(nextActiveNpcId);
        setIsQuestOpen(questOpen);
        setIsCollectionOpen(collectionOpen);
        if (nextCollectionTab) {
          setCollectionInitialTab(nextCollectionTab);
        }
        if (nextCollectionItemId !== undefined) {
          setCollectionInitialItemId(nextCollectionItemId);
        }
        setIsSpellbookOpen(spellbookOpen);
        setIsEnchantOpen(enchantOpen);
        setIsPlayerShopOpen(playerShopOpen);
        setIsForgeOpen(forgeOpen);
        setForgeInitialTab(nextForgeTab);
      }
    );

    const offHudNotice = eventBus.on('hud:notice', (notice) => {
      setHudNotice(notice);
    });

    const offSaveFeedback = eventBus.on('save:feedback', (feedback) => {
      setSaveFeedback(feedback);
    });

    const offWorldsChanged = eventBus.on('worlds:changed', ({ worlds: nextWorlds }) => {
      setWorlds(nextWorlds);
    });

    const offAutoSaveCompleted = eventBus.on('autosave:completed', () => {
      setAutoSaveBadgeVisible(true);
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = window.setTimeout(() => {
        setAutoSaveBadgeVisible(false);
        autoSaveTimerRef.current = null;
      }, 2500);
    });

    let cancelled = false;
    void saveManager
      .listWorldSummaries()
      .then((loadedWorlds) => {
        if (!cancelled) {
          setWorlds(loadedWorlds);
        }
      })
      .catch((err: unknown) => {
        ErrorLogger.capture('App.listWorldSummaries', err);
      });

    const offStoryCompleted = eventBus.on('STORY_COMPLETED', (payload) => {
      setIsInventoryOpen(false);
      setIsCraftingOpen(false);
      setIsMapOpen(false);
      setIsNpcOpen(false);
      setIsQuestOpen(false);
      setIsCollectionOpen(false);
      setIsSpellbookOpen(false);
      setIsEnchantOpen(false);
      setIsPlayerShopOpen(false);
      setIsForgeOpen(false);
      setStoryVictory(payload);
    });

    return () => {
      cancelled = true;
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      uninstallErrors();
      offErrors();
      offSnapshot();
      offState();
      offSettings();
      offDevTools();
      offWorldGenerated();
      offWorldLoaded();
      offDeterminism();
      offInventory();
      offCrafting();
      offCombat();
      offBoss();
      offExploration();
      offDungeons();
      offNpcs();
      offQuests();
      offWorldEvents();
      offLifeSystems();
      offCollection();
      offPlayerShop();
      offModalChanged();
      offHudNotice();
      offSaveFeedback();
      offWorldsChanged();
      offAutoSaveCompleted();
      offStoryCompleted();
      soundEngine.destroy();
    };
  }, []);

  useEffect(() => {
    if (!hudNotice) {
      return;
    }
    const timer = window.setTimeout(() => {
      setHudNotice(null);
    }, 3200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [hudNotice]);

  useEffect(() => {
    document.body.dataset.state = snapshot.state.toLowerCase();
  }, [snapshot.state]);

  useEffect(() => {
    const modalOpen =
      isInventoryOpen ||
      isCraftingOpen ||
      isMapOpen ||
      isNpcOpen ||
      isQuestOpen ||
      isCollectionOpen ||
      isSpellbookOpen ||
      isEnchantOpen ||
      isPlayerShopOpen ||
      isForgeOpen ||
      isSettingsOpen ||
      isHelpOpen ||
      storyVictory !== null ||
      combat.deathState.isDead ||
      snapshot.state !== 'PLAYING';
    const uiOverlayOpen = isSettingsOpen || isHelpOpen;
    document.body.dataset.modalOpen = modalOpen ? 'true' : 'false';
    document.body.dataset.uiOverlayOpen = uiOverlayOpen ? 'true' : 'false';
    return () => {
      delete document.body.dataset.modalOpen;
      delete document.body.dataset.uiOverlayOpen;
    };
  }, [
    isInventoryOpen,
    isCraftingOpen,
    isMapOpen,
    isNpcOpen,
    isQuestOpen,
    isCollectionOpen,
    isSpellbookOpen,
    isEnchantOpen,
    isPlayerShopOpen,
    isForgeOpen,
    isSettingsOpen,
    isHelpOpen,
    storyVictory,
    combat.deathState.isDead,
    snapshot.state,
  ]);

  useEffect(() => {
    document.body.dataset.devtoolsOpen = isDevToolsOpen ? 'true' : 'false';
    return () => {
      delete document.body.dataset.devtoolsOpen;
    };
  }, [isDevToolsOpen]);

  useEffect(() => {
    const devToolsCode = settings.keyBindings.toggleDevTools;

    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || document.body.dataset.capturingKey === 'true') {
        return;
      }
      if (event.code === devToolsCode) {
        if (!settingsManager.isDevToolsEnabled()) {
          return;
        }
        event.preventDefault();
        eventBus.emit('devtools:toggle', undefined);
        return;
      }
      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) {
        return;
      }

      if (
        event.code === 'KeyH' &&
        snapshot.state === 'PLAYING' &&
        !isInventoryOpen &&
        !isCraftingOpen &&
        !isMapOpen &&
        !isNpcOpen &&
        !isQuestOpen &&
        !isCollectionOpen &&
        !isSpellbookOpen &&
        !isEnchantOpen &&
        !isPlayerShopOpen &&
        !isForgeOpen &&
        !isSettingsOpen &&
        !combat.deathState.isDead &&
        storyVictory === null
      ) {
        event.preventDefault();
        soundEngine.playSfx('ui_click', { fromUserGesture: true });
        setIsHelpOpen((prev) => !prev);
        return;
      }

      if (
        (event.code === 'ControlLeft' || event.code === 'ControlRight') &&
        !event.repeat &&
        !event.altKey &&
        !event.shiftKey &&
        !event.metaKey &&
        snapshot.state === 'PLAYING' &&
        !isInventoryOpen &&
        !isCraftingOpen &&
        !isMapOpen &&
        !isNpcOpen &&
        !isQuestOpen &&
        !isCollectionOpen &&
        !isSpellbookOpen &&
        !isEnchantOpen &&
        !isPlayerShopOpen &&
        !isForgeOpen &&
        !isSettingsOpen &&
        !isHelpOpen &&
        !combat.deathState.isDead &&
        storyVictory === null
      ) {
        eventBus.emit('UI_COMMAND', { type: 'SMART_CURSOR_TOGGLE' });
        return;
      }

      if (
        event.code === 'Tab' &&
        snapshot.state === 'PLAYING' &&
        !isInventoryOpen &&
        !isCraftingOpen &&
        !isMapOpen &&
        !isNpcOpen &&
        !isQuestOpen &&
        !isCollectionOpen &&
        !isSpellbookOpen &&
        !isEnchantOpen &&
        !isPlayerShopOpen &&
        !isForgeOpen &&
        !isSettingsOpen &&
        !isHelpOpen &&
        !combat.deathState.isDead &&
        storyVictory === null
      ) {
        event.preventDefault();
        setIsMinimapVisible((prev) => !prev);
        return;
      }

      if (
        (event.code === 'Equal' ||
          event.code === 'NumpadAdd' ||
          event.code === 'Minus' ||
          event.code === 'NumpadSubtract') &&
        snapshot.state === 'PLAYING' &&
        !isInventoryOpen &&
        !isCraftingOpen &&
        !isMapOpen &&
        !isNpcOpen &&
        !isQuestOpen &&
        !isCollectionOpen &&
        !isSpellbookOpen &&
        !isEnchantOpen &&
        !isPlayerShopOpen &&
        !isForgeOpen &&
        !isSettingsOpen &&
        !isHelpOpen &&
        !combat.deathState.isDead &&
        storyVictory === null
      ) {
        event.preventDefault();
        const delta = event.code === 'Equal' || event.code === 'NumpadAdd' ? 0.25 : -0.25;
        const currentZoom = settingsManager.getCameraZoom();
        const next = settingsManager.setCameraZoom(currentZoom + delta);
        if (Math.abs(next.cameraZoom - currentZoom) > 0.001) {
          eventBus.emit('hud:notice', {
            message: `Kamera Yakınlaştırma: ${next.cameraZoom.toFixed(2)}x`,
            tone: 'info',
          });
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    settings.keyBindings.toggleDevTools,
    settings.devToolsEnabled,
    snapshot.state,
    isInventoryOpen,
    isCraftingOpen,
    isMapOpen,
    isNpcOpen,
    isQuestOpen,
    isCollectionOpen,
    isSpellbookOpen,
    isEnchantOpen,
    isPlayerShopOpen,
    isForgeOpen,
    isSettingsOpen,
    isHelpOpen,
    combat.deathState.isDead,
    storyVictory,
  ]);

  const requestState = (
    next: GameState,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('game:requestState', { next });
  };

  const handleTogglePause = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('game:togglePause', undefined);
  };

  const handleToggleDevTools = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('devtools:toggle', undefined);
  };

  const handleToggleInventory = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'INVENTORY_TOGGLE' });
  };

  const handleCloseInventory = () => {
    eventBus.emit('UI_COMMAND', { type: 'INVENTORY_CLOSE' });
  };

  const handleToggleCrafting = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'CRAFTING_TOGGLE' });
  };

  const handleCloseCrafting = () => {
    eventBus.emit('UI_COMMAND', { type: 'CRAFTING_CLOSE' });
  };

  const handleToggleMap = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'MAP_TOGGLE' });
  };

  const handleCloseMap = () => {
    eventBus.emit('UI_COMMAND', { type: 'MAP_CLOSE' });
  };

  const handleToggleNpc = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'NPC_MODAL_TOGGLE' });
  };

  const handleCloseNpc = () => {
    eventBus.emit('UI_COMMAND', { type: 'NPC_MODAL_CLOSE' });
  };

  const handleToggleQuest = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'QUEST_TOGGLE' });
  };

  const handleCloseQuest = () => {
    eventBus.emit('UI_COMMAND', { type: 'QUEST_CLOSE' });
  };

  const handleToggleCollection = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'COLLECTION_TOGGLE' });
  };

  const handleCloseCollection = () => {
    eventBus.emit('UI_COMMAND', { type: 'COLLECTION_CLOSE' });
  };

  const handleToggleSpellbook = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'SPELLBOOK_TOGGLE' });
  };

  const handleCloseSpellbook = () => {
    eventBus.emit('UI_COMMAND', { type: 'SPELLBOOK_CLOSE' });
  };

  const handleCloseEnchant = () => {
    eventBus.emit('UI_COMMAND', { type: 'ENCHANT_CLOSE' });
  };

  const handleClosePlayerShop = () => {
    eventBus.emit('UI_COMMAND', { type: 'PLAYER_SHOP_CLOSE' });
  };

  const handleCloseForge = () => {
    eventBus.emit('UI_COMMAND', { type: 'FORGE_CLOSE' });
  };

  const handleResetPlayer = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('game:resetPlayer', undefined);
    eventBus.emit('game:requestState', { next: 'PLAYING' });
  };

  const handleSaveGame = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'SAVE_GAME' });
  };

  const handleLoadGame = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'LOAD_GAME' });
  };

  const handleExportSaveJson = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'EXPORT_SAVE_JSON' });
  };

  const handleTriggerPauseImport = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    pauseImportInputRef.current?.click();
  };

  const handlePauseImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const jsonText = await readJsonFile(file);
      eventBus.emit('UI_COMMAND', { type: 'IMPORT_SAVE_JSON', jsonText });
    } catch (err: unknown) {
      ErrorLogger.capture('PauseMenu.importJson', err);
      setSaveFeedback({
        status: 'error',
        message: 'JSON dosyası okunamadı.',
        timestamp: Date.now(),
      });
    }
  };

  const handleSaveAndReturnToMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'WORLD_RETURN_TO_MENU', skipSave: false });
  };

  const handleToggleMute = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    const next = settingsManager.toggleMuted();
    if (!next.muted) {
      soundEngine.playSfx('ui_click', { fromUserGesture: true, bypassThrottle: true });
    }
  };

  const handleToggleHelp = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    setIsHelpOpen((prev) => !prev);
  };

  const activeDifficultyProfile = getDifficultyProfile(snapshot.difficulty);
  const isAnyGameplayModalOpen =
    isInventoryOpen ||
    isCraftingOpen ||
    isMapOpen ||
    isNpcOpen ||
    isQuestOpen ||
    isCollectionOpen ||
    isSpellbookOpen ||
    isEnchantOpen ||
    isPlayerShopOpen ||
    isForgeOpen ||
    storyVictory !== null;
  const handleOpenTouchLayoutEditor = () => {
    setIsSettingsOpen(false);
    setIsHelpOpen(false);
    if (snapshot.state === 'PLAYING') {
      eventBus.emit('game:togglePause', undefined);
    }
    setIsTouchLayoutEditorOpen(true);
  };

  const showTouchControls =
    activeInputMode === 'touch' &&
    snapshot.state === 'PLAYING' &&
    !isAnyGameplayModalOpen &&
    !isSettingsOpen &&
    !isHelpOpen &&
    !isTouchLayoutEditorOpen &&
    !combat.deathState.isDead;
  const showOrientationGuard = shouldShowOrientationGuard({
    coarsePointer: inputEnv.coarsePointer,
    maxTouchPoints: inputEnv.maxTouchPoints,
    viewportWidth: inputEnv.viewportWidth,
    viewportHeight: inputEnv.viewportHeight,
    dismissed: portraitHintDismissed,
  });

  return (
    <main className="game-root relative h-full h-[100dvh] max-h-[100dvh] w-full touch-none overflow-hidden bg-[#10192b]">
      <Suspense fallback={null}>
        <LazyPhaserHost />
      </Suspense>

      <HUD
        snapshot={snapshot}
        hotbar={hotbar}
        crafting={crafting}
        combat={combat}
        exploration={exploration}
        quests={quests}
        worldEvents={worldEvents}
        lifeSystems={lifeSystems}
        keyBindings={settings.keyBindings}
        hudScale={settings.hudScale}
        muted={settings.muted}
        activeInputMode={activeInputMode}
        isCompactViewport={isCompactViewport}
        hudDeviceTier={hudDeviceTier}
        touchLayout={touchLayout}
        viewportWidth={inputEnv.viewportWidth}
        viewportHeight={inputEnv.viewportHeight}
        devToolsEnabled={settings.devToolsEnabled}
        isDevToolsOpen={isDevToolsOpen}
        playtestPluginEnabled={settings.enablePlaytestPlugin}
        isPlaytestOpen={isPlaytestOpen}
        isInventoryOpen={isInventoryOpen}
        isCraftingOpen={isCraftingOpen}
        isMapOpen={isMapOpen}
        isNpcOpen={isNpcOpen}
        isQuestOpen={isQuestOpen}
        isCollectionOpen={isCollectionOpen}
        isSpellbookOpen={isSpellbookOpen}
        isHelpOpen={isHelpOpen}
        hasActiveBoss={bossState.activeBoss !== null}
        autoSaveBadgeVisible={autoSaveBadgeVisible}
        errorCount={errors.length}
        hudNotice={hudNotice}
        onTogglePause={handleTogglePause}
        onToggleDevTools={handleToggleDevTools}
        onTogglePlaytest={(event) => {
          event.currentTarget.blur();
          soundEngine.playSfx('ui_click', { fromUserGesture: true });
          setIsPlaytestOpen((prev) => !prev);
        }}
        onToggleInventory={handleToggleInventory}
        onToggleCrafting={handleToggleCrafting}
        onToggleMap={handleToggleMap}
        onToggleNpc={handleToggleNpc}
        onToggleQuest={handleToggleQuest}
        onToggleCollection={handleToggleCollection}
        isAchievementsOpen={isAchievementsOpen}
        onToggleAchievements={(event) => {
          event.currentTarget.blur();
          soundEngine.playSfx('ui_click', { fromUserGesture: true });
          setIsAchievementsOpen((prev) => !prev);
        }}
        onToggleSpellbook={handleToggleSpellbook}
        onToggleMute={handleToggleMute}
        onToggleHelp={handleToggleHelp}
        showBottomShortcutBar={settings.showBottomShortcutBar}
        onOpenSettings={() => {
          soundEngine.playSfx('ui_click', { fromUserGesture: true });
          setIsSettingsOpen(true);
        }}
      />

      <TouchControls
        visible={showTouchControls}
        touchControlScale={settings.touchControlScale}
        hudScale={settings.hudScale}
        touchLayout={touchLayout}
        viewportWidth={inputEnv.viewportWidth}
        viewportHeight={inputEnv.viewportHeight}
        touchActionMode={settings.touchActionMode}
        smartCursorEnabled={snapshot.smartCursorEnabled}
        terrariaAimJoystickEnabled={settings.terrariaAimJoystick}
        combat={combat}
        hasGrapplingHook={
          inventory.hotbar.some((slot) => slot?.itemId === 'grappling_hook') ||
          inventory.main.some((slot) => slot?.itemId === 'grappling_hook')
        }
        hasEquippedMount={Boolean(snapshot.companion.mountItemId)}
        isMounted={snapshot.companion.isMounted}
      />

      {snapshot.state === 'PLAYING' &&
        !isDevToolsOpen &&
        hudDeviceTier !== 'phone' &&
        !isCompactViewport &&
        !isAnyGameplayModalOpen &&
        !isHelpOpen &&
        !isTouchLayoutEditorOpen &&
        !combat.deathState.isDead && (
          <Minimap
            tileX={snapshot.tileX}
            tileY={snapshot.tileY}
            exploration={exploration}
            lastDeathPos={snapshot.lastDeathPos}
            outerRealmsUnlocked={snapshot.outerRealmsUnlocked}
            worldPlayableBounds={snapshot.worldPlayableBounds}
            isVisible={isMinimapVisible}
            minimapSize={settings.minimapSize}
            hudDeviceTier={hudDeviceTier}
            hudScale={settings.hudScale}
            onChangeMinimapSize={(size) => settingsManager.setMinimapSize(size)}
            onToggleVisible={() => setIsMinimapVisible((prev) => !prev)}
            onOpenWorldMap={() => eventBus.emit('UI_COMMAND', { type: 'MAP_TOGGLE' })}
          />
        )}

      {snapshot.state === 'PLAYING' &&
        bossState.activeBoss !== null &&
        !isAnyGameplayModalOpen &&
        !combat.deathState.isDead && <BossBar boss={bossState.activeBoss} />}

      {storyVictory !== null && snapshot.state === 'PLAYING' && (
        <StoryVictoryModal
          payload={storyVictory}
          playerLevel={combat.level}
          onContinue={() => setStoryVictory(null)}
        />
      )}

      {isInventoryOpen && snapshot.state === 'PLAYING' && (
        <InventoryModal
          inventory={inventory}
          combat={combat}
          lifeSystems={lifeSystems}
          activeTitleName={collection.activeTitleName}
          activeTitleColor={collection.activeTitleColor}
          hideHelmet={settings.hideHelmet}
          onToggleHideHelmet={() => settingsManager.toggleHideHelmet()}
          onClose={handleCloseInventory}
        />
      )}

      {isCraftingOpen && snapshot.state === 'PLAYING' && (
        <CraftingModal
          crafting={crafting}
          inventory={inventory}
          blacksmithLevel={lifeSystems.masteries?.blacksmithing?.level ?? 1}
          initialStationFilter={craftingStationFilter}
          onClose={handleCloseCrafting}
        />
      )}

      {isMapOpen && snapshot.state === 'PLAYING' && (
        <WorldMapModal
          playerTileX={snapshot.tileX}
          playerTileY={snapshot.tileY}
          exploration={exploration}
          dungeons={dungeons}
          meteorSites={snapshot.worldEventState.meteorSites}
          lastDeathPos={snapshot.lastDeathPos}
          worldSeed={snapshot.worldSeed}
          outerRealmsUnlocked={snapshot.outerRealmsUnlocked}
          worldPlayableBounds={snapshot.worldPlayableBounds}
          hasActiveBoss={bossState.activeBoss !== null}
          onClose={handleCloseMap}
        />
      )}

      {isAchievementsOpen && !isSettingsOpen && !isHelpOpen && (
        <AchievementsModal
          achievements={snapshot.achievements}
          onClose={() => setIsAchievementsOpen(false)}
        />
      )}

      {isNpcOpen && snapshot.state === 'PLAYING' && (
        <NPCModal
          npcs={npcs}
          activeNpcId={activeNpcId}
          inventory={inventory}
          wallet={combat.wallet}
          blacksmithMastery={lifeSystems.masteries?.blacksmithing}
          onClose={handleCloseNpc}
        />
      )}

      {isQuestOpen && snapshot.state === 'PLAYING' && (
        <QuestJournalModal
          quests={quests}
          tutorial={snapshot.tutorial}
          onClose={handleCloseQuest}
        />
      )}

      {isCollectionOpen && snapshot.state === 'PLAYING' && (
        <CollectionModal
          collection={collection}
          inventory={inventory}
          initialTab={collectionInitialTab}
          initialItemId={collectionInitialItemId}
          onClose={handleCloseCollection}
        />
      )}

      {isSpellbookOpen && snapshot.state === 'PLAYING' && (
        <SpellbookModal
          combat={combat}
          keyBindings={settings.keyBindings}
          onClose={handleCloseSpellbook}
        />
      )}

      {isEnchantOpen && snapshot.state === 'PLAYING' && (
        <EnchantModal
          isOpen={isEnchantOpen}
          inventory={inventory}
          wallet={combat.wallet}
          onClose={handleCloseEnchant}
        />
      )}

      {isPlayerShopOpen && snapshot.state === 'PLAYING' && (
        <PlayerShopModal
          shop={playerShop}
          inventory={inventory}
          wallet={combat.wallet}
          settlementTier={npcs.settlementTier}
          onClose={handleClosePlayerShop}
        />
      )}

      {isForgeOpen && snapshot.state === 'PLAYING' && (
        <ForgeModal
          inventory={inventory}
          hotbar={hotbar}
          crafting={crafting}
          combat={combat}
          initialTab={forgeInitialTab}
          onClose={handleCloseForge}
        />
      )}

      {isDevToolsOpen && settings.devToolsEnabled && (
        <DevToolsPanel
          snapshot={snapshot}
          combat={combat}
          bossState={bossState}
          exploration={exploration}
          dungeons={dungeons}
          npcs={npcs}
          quests={quests}
          worldEvents={worldEvents}
          lifeSystems={lifeSystems}
          collection={collection}
          settings={settings}
          activeInputMode={activeInputMode}
          viewportWidth={inputEnv.viewportWidth}
          viewportHeight={inputEnv.viewportHeight}
          errors={errors}
          worldResult={worldResult ?? gameManager.ensureWorldInitialized()}
          determinismCheck={determinismCheck}
          saveFeedback={saveFeedback}
          onClose={() => setIsDevToolsOpen(false)}
        />
      )}

      {isPlaytestOpen && settings.enablePlaytestPlugin && snapshot.state === 'PLAYING' && (
        <PlaytestPluginDrawer
          snapshot={snapshot}
          onClose={() => setIsPlaytestOpen(false)}
        />
      )}

      {/* PAUSED Modal */}
      {snapshot.state === 'PAUSED' && !isSettingsOpen && !isHelpOpen && !isTouchLayoutEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
          data-testid="pause-modal"
          className="safe-area-modal fixed inset-0 z-30 flex items-center justify-center bg-[#090e19]/65"
        >
          <div className="modal-scroll rpg-modal-panel max-h-[92dvh] w-full max-w-sm overflow-y-auto border-2 border-[#3c5278] bg-[#121c30] p-5 sm:p-6 shadow-[0_8px_0_rgba(6,10,18,0.75)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2
                  id="pause-modal-title"
                  className="text-lg font-bold tracking-wide text-[#f4f7fb]"
                >
                  Duraklatıldı
                </h2>
                <div
                  data-testid="pause-version-label"
                  className="font-mono text-[10px] tracking-wide text-[#7e95b8]"
                >
                  Elemental Sandbox RPG · v{GAME_VERSION}
                </div>
              </div>
              <span
                data-testid="pause-difficulty-badge"
                style={{
                  borderColor: activeDifficultyProfile.badgeColor,
                  color: activeDifficultyProfile.badgeColor,
                }}
                className="border bg-[#0b1322] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase"
              >
                {activeDifficultyProfile.name}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums text-[#9fb2cf]">
              <span data-testid="pause-world-name" className="truncate font-semibold text-[#dce6f5]">
                {snapshot.worldName || 'Kadim Dünya'} · X {snapshot.playerX} · Y {snapshot.playerY}
              </span>
              <button
                type="button"
                data-testid="pause-copy-seed-btn"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(String(snapshot.worldSeed)).catch(() => {
                      // Clipboard permission may be restricted in headless contexts.
                    });
                  }
                  setPauseSeedCopied(true);
                  window.setTimeout(() => setPauseSeedCopied(false), 1800);
                }}
                className="shrink-0 cursor-pointer border border-[#32476b] bg-[#101c33] px-1.5 py-0.5 text-[10px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
              >
                {pauseSeedCopied ? '✓ Kopyalandı' : `Tohum: ${snapshot.worldSeed} 📋`}
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={(event) => requestState('PLAYING', event)}
                className="w-full cursor-pointer border border-[#f2b749] bg-[#1f6b62] px-4 py-2 text-sm font-semibold text-[#f8fafc] transition-colors hover:bg-[#27857a] focus-visible:outline-2 focus-visible:outline-[#f2b749]"
              >
                Devam Et
              </button>

              <button
                type="button"
                data-testid="pause-achievements-btn"
                onClick={(event) => {
                  event.currentTarget.blur();
                  soundEngine.playSfx('ui_click', { fromUserGesture: true });
                  setIsAchievementsOpen(true);
                }}
                className="w-full cursor-pointer border border-[#f59e0b] bg-[#2e210a] px-4 py-2 text-sm font-bold text-[#fde68a] transition-colors hover:bg-[#402d0c] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
              >
                🏆 Başarımlar ({snapshot.achievements.unlockedIds.length}/{TOTAL_ACHIEVEMENTS})
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="pause-settings-btn"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    soundEngine.playSfx('ui_click', { fromUserGesture: true });
                    setIsSettingsOpen(true);
                  }}
                  className="w-full cursor-pointer border border-[#3a4f73] bg-[#192640] px-3 py-2 text-sm font-medium text-[#dce6f5] transition-colors hover:border-[#f2b749] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
                >
                  Ayarlar
                </button>
                <button
                  type="button"
                  data-testid="pause-help-btn"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    soundEngine.playSfx('ui_click', { fromUserGesture: true });
                    setIsHelpOpen(true);
                  }}
                  className="w-full cursor-pointer border border-[#3a4f73] bg-[#192640] px-3 py-2 text-sm font-medium text-[#fde68a] transition-colors hover:border-[#f2b749] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
                >
                  Kontroller
                </button>
              </div>

              <button
                type="button"
                data-testid="pause-customize-touch-layout-btn"
                onClick={(event) => {
                  event.currentTarget.blur();
                  soundEngine.playSfx('ui_click', { fromUserGesture: true });
                  handleOpenTouchLayoutEditor();
                }}
                className="w-full cursor-pointer border border-[#38bdf8] bg-[#0e223d] px-4 py-2 text-xs font-bold tracking-wide text-[#bae6fd] transition-colors hover:border-[#7dd3fc] hover:bg-[#143055] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
              >
                🎛️ Kontrol Düzenini Özelleştir
              </button>

              <FullscreenToggleButton compact testId="pause-fullscreen-btn" className="w-full" />

              <div className="my-1 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#9fb2cf]">
                  Kayıt &amp; Yedekleme (IndexedDB)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="pause-save-btn"
                    onClick={handleSaveGame}
                    className="cursor-pointer border border-[#2c7a6e] bg-[#133336] px-3 py-1.5 text-xs font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white"
                  >
                    Kaydet
                  </button>
                  <button
                    type="button"
                    data-testid="pause-load-btn"
                    onClick={handleLoadGame}
                    className="cursor-pointer border border-[#3a4f73] bg-[#192640] px-3 py-1.5 text-xs font-semibold text-[#dce6f5] transition-colors hover:border-[#f2b749] hover:text-white"
                  >
                    Son Kaydı Yükle
                  </button>
                  <button
                    type="button"
                    data-testid="pause-export-json-btn"
                    onClick={handleExportSaveJson}
                    className="cursor-pointer border border-[#3a4f73] bg-[#162238] px-3 py-1.5 text-xs font-medium text-[#cbd8eb] transition-colors hover:border-[#627fa8] hover:text-white"
                  >
                    JSON Dışa Aktar
                  </button>
                  <button
                    type="button"
                    data-testid="pause-import-json-btn"
                    onClick={handleTriggerPauseImport}
                    className="cursor-pointer border border-[#3a4f73] bg-[#162238] px-3 py-1.5 text-xs font-medium text-[#cbd8eb] transition-colors hover:border-[#627fa8] hover:text-white"
                  >
                    JSON İçe Aktar
                  </button>
                </div>
                <input
                  ref={pauseImportInputRef}
                  type="file"
                  accept=".json,application/json"
                  data-testid="pause-import-json-input"
                  onChange={handlePauseImportFileChange}
                  className="hidden"
                />
                {saveFeedback && (
                  <div
                    data-testid="pause-save-feedback"
                    className={`mt-2 border px-2.5 py-1.5 font-mono text-[11px] ${
                      saveFeedback.status === 'success'
                        ? 'border-[#1f7a5c] bg-[#0f2922] text-[#a7f3d0]'
                        : 'border-[#8f2d2d] bg-[#2a1215] text-[#fecaca]'
                    }`}
                  >
                    {saveFeedback.message}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetPlayer}
                className="w-full cursor-pointer border border-[#3a4f73] bg-[#192640] px-4 py-2 text-sm font-medium text-[#dce6f5] transition-colors hover:border-[#627fa8] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
              >
                Konumu Sıfırla
              </button>
              <button
                type="button"
                data-testid="pause-save-return-menu-btn"
                onClick={handleSaveAndReturnToMenu}
                className="w-full cursor-pointer border border-[#d97706] bg-[#2c1d0a] px-4 py-2 text-sm font-semibold text-[#fde68a] transition-colors hover:border-[#f59e0b] hover:bg-[#3a260d] hover:text-white focus-visible:outline-2 focus-visible:outline-[#f2b749]"
              >
                Kaydet ve Ana Menüye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MENU Screen (Phase 8.1 Main Menu, World Creation & World Selection) */}
      {snapshot.state === 'MENU' && !isSettingsOpen && !isHelpOpen && !isTouchLayoutEditorOpen && (
        <MainMenu
          worlds={worlds}
          keyBindings={settings.keyBindings}
          saveFeedback={saveFeedback}
          onOpenSettings={() => {
            soundEngine.playSfx('ui_click', { fromUserGesture: true });
            setIsSettingsOpen(true);
          }}
          onOpenHelp={() => {
            soundEngine.playSfx('ui_click', { fromUserGesture: true });
            setIsHelpOpen(true);
          }}
        />
      )}

      {/* Controls & Help Modal (Accessible from Main Menu, Pause Menu, HUD `?` or `H`) */}
      {isHelpOpen && (
        <ControlsHelpModal
          keyBindings={settings.keyBindings}
          onClose={() => setIsHelpOpen(false)}
        />
      )}

      {/* Settings Modal (Accessible from Main Menu & Pause Menu) */}
      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setIsSettingsOpen(false)}
          onOpenTouchLayoutEditor={handleOpenTouchLayoutEditor}
        />
      )}

      {/* Interactive Touch Control Layout Editor (v4.6.3) */}
      {isTouchLayoutEditorOpen && (
        <TouchLayoutEditor
          initialLayout={touchLayout}
          hudScale={settings.hudScale}
          touchControlScale={settings.touchControlScale}
          viewportWidth={inputEnv.viewportWidth}
          viewportHeight={inputEnv.viewportHeight}
          onSave={(nextLayout) => {
            touchLayoutManager.saveLayout(nextLayout);
            setIsTouchLayoutEditorOpen(false);
          }}
          onCancel={() => setIsTouchLayoutEditorOpen(false)}
        />
      )}

      {/* Mobile Portrait Orientation Guard Overlay (v4.0.2, touch small screens only, dismissible) */}
      <OrientationGuard
        visible={showOrientationGuard && !isTouchLayoutEditorOpen}
        onDismiss={() => setPortraitHintDismissed(true)}
      />
    </main>
  );
}
