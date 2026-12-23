import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import {
  AMBIENT_TRACK_LABELS,
  AUDIO_STATUS_LABELS,
  MUSIC_TRACK_LABELS,
} from '../audio/soundLogic';
import { soundEngine } from '../audio/SoundEngine';
import { ErrorLogger, MAX_ERROR_LOG_ENTRIES, type ErrorLogEntry } from '../core/ErrorLogger';
import { eventBus, type AudioSettings, type GameSettings, type KeyBindings, type UISnapshot } from '../core/EventBus';
import { formatGameClock } from '../core/GameManager';
import {
  formatKeyCodeLabel,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  settingsManager,
} from '../core/SettingsManager';
import { TOTAL_ACHIEVEMENTS } from '../data/AchievementRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { getBiomeById, getElementById } from '../data/ElementRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { formatActiveAccessorySummary } from '../systems/accessoryAbilityLogic';
import { BIOME_DUNGEON_DEFINITIONS } from '../world/biomeDungeonLogic';
import type {
  BaseElementId,
  BossStateSnapshot,
  CollectionSnapshot,
  CombatStateSnapshot,
  DeterminismCheckResult,
  DummyResistanceProfileId,
  DungeonKind,
  DungeonSnapshot,
  ExplorationSnapshot,
  ExtendedTeleportTargetKey,
  LifeSystemsSnapshot,
  NpcSnapshot,
  QuestSnapshot,
  Rarity,
  SaveOperationFeedback,
  SaveStorageStatus,
  StatusEffectId,
  WeatherType,
  WorldEventId,
  WorldEventSnapshot,
  WorldGenerationResult,
  WorldLayer,
  WorldSize,
} from '../data/types';
import { readJsonFile } from '../storage/BackupManager';
import { getDefeatedElementalGuardianCount } from '../systems/bossLogic';
import { getDifficultyProfile } from '../systems/difficultyLogic';
import type { ActiveInputMode } from '../systems/touchInputLogic';
import { ALL_WEATHER_TYPES, WEATHER_METADATA } from '../systems/weatherLogic';

interface DevToolsPanelProps {
  readonly snapshot: UISnapshot;
  readonly combat: CombatStateSnapshot;
  readonly bossState: BossStateSnapshot;
  readonly exploration: ExplorationSnapshot;
  readonly dungeons: DungeonSnapshot;
  readonly npcs: NpcSnapshot;
  readonly quests: QuestSnapshot;
  readonly worldEvents: WorldEventSnapshot;
  readonly lifeSystems: LifeSystemsSnapshot;
  readonly collection: CollectionSnapshot;
  readonly settings: GameSettings;
  readonly activeInputMode: ActiveInputMode;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly errors: readonly ErrorLogEntry[];
  readonly worldResult: WorldGenerationResult;
  readonly determinismCheck: DeterminismCheckResult | null;
  readonly saveFeedback: SaveOperationFeedback | null;
  readonly onClose: () => void;
}

type DevToolsTab = 'telemetry' | 'world' | 'settings';

const WORLD_SIZE_OPTIONS: ReadonlyArray<{
  readonly size: WorldSize;
  readonly label: string;
  readonly dims: string;
}> = [
  { size: 'small', label: 'Small', dims: '800×300' },
  { size: 'medium', label: 'Medium', dims: '1600×500' },
  { size: 'large', label: 'Large', dims: '2400×650' },
];

const LAYER_LABELS: ReadonlyArray<{
  readonly layer: WorldLayer;
  readonly label: string;
}> = [
  { layer: 'sky', label: 'Gökyüzü (%0–15)' },
  { layer: 'surface', label: 'Yüzey (%15–35)' },
  { layer: 'underground', label: 'Yeraltı (%35–60)' },
  { layer: 'deep_caverns', label: 'Derin Mağara (%60–85)' },
  { layer: 'lava_world', label: 'Kara Uçurum / Lav (%85–100)' },
];

const KEY_ACTION_LABELS: ReadonlyArray<{
  readonly action: keyof KeyBindings;
  readonly label: string;
}> = [
  { action: 'moveLeft', label: 'Sola Hareket' },
  { action: 'moveRight', label: 'Sağa Hareket' },
  { action: 'jump', label: 'Zıplama' },
  { action: 'spell1', label: 'Büyü 1 (Ateş)' },
  { action: 'spell2', label: 'Büyü 2 (Su)' },
  { action: 'spell3', label: 'Büyü 3 (Toprak)' },
  { action: 'spell4', label: 'Büyü 4 (Hava)' },
  { action: 'pause', label: 'Duraklat' },
  { action: 'toggleDevTools', label: 'DevTools' },
];

const DUMMY_PROFILE_OPTIONS: ReadonlyArray<{
  readonly id: DummyResistanceProfileId;
  readonly label: string;
  readonly hint: string;
}> = [
  { id: 'normal', label: 'Normal', hint: 'DEF 0' },
  { id: 'fire_resistant', label: 'Ateş Direnci %75', hint: 'DEF 5' },
  { id: 'armored', label: 'Ağır Zırh', hint: 'DEF 60' },
  { id: 'fire_weak', label: 'Ateş Zayıflığı', hint: '-%30' },
];

const PLAYER_STATUS_TEST_OPTIONS: ReadonlyArray<{
  readonly id: StatusEffectId;
  readonly label: string;
  readonly accentClass: string;
}> = [
  { id: 'burning', label: 'Yanma', accentClass: 'border-[#c2410c]/80 text-[#fdba74] hover:border-[#fb923c]' },
  { id: 'poisoned', label: 'Zehir', accentClass: 'border-[#15803d]/80 text-[#86efac] hover:border-[#4ade80]' },
  { id: 'slow', label: 'Yavaşlama', accentClass: 'border-[#1d4ed8]/80 text-[#93c5fd] hover:border-[#60a5fa]' },
  { id: 'shielded', label: 'Kalkanlı', accentClass: 'border-[#0284c7]/80 text-[#7dd3fc] hover:border-[#38bdf8]' },
];

const AUDIO_CHANNEL_LABELS: ReadonlyArray<{
  readonly channel: keyof AudioSettings;
  readonly label: string;
}> = [
  { channel: 'master', label: 'Ana Ses' },
  { channel: 'sfx', label: 'Efekt (SFX)' },
  { channel: 'music', label: 'Müzik' },
];

const BIOME_TELEPORT_OPTIONS: ReadonlyArray<{
  readonly target: ExtendedTeleportTargetKey;
  readonly label: string;
  readonly accentClass: string;
}> = [
  { target: 'starter_forest', label: 'Başlangıç Ormanı', accentClass: 'hover:border-[#88d463]' },
  { target: 'fire_volcanic', label: 'Ateş (Volkan)', accentClass: 'hover:border-[#ff7b29]' },
  { target: 'water_coast', label: 'Su (Kıyı)', accentClass: 'hover:border-[#38bdf8]' },
  { target: 'earth_highlands', label: 'Toprak (Dağlar)', accentClass: 'hover:border-[#a3e635]' },
  { target: 'air_sky', label: 'Hava (Gökyüzü)', accentClass: 'hover:border-[#bae6fd]' },
  { target: 'frost_glacier', label: '❄️ Buzul Vadisi', accentClass: 'hover:border-[#38bdf8]' },
  { target: 'storm_peaks', label: '⚡ Fırtına Zirveleri', accentClass: 'hover:border-[#facc15]' },
  { target: 'lava_world', label: '🕳 Kara Uçurum / Lav', accentClass: 'hover:border-[#2dd4bf]' },
];

interface DevGiveOption {
  readonly testId: string;
  readonly label: string;
  readonly itemId: string;
  readonly count: number;
  readonly rarity?: Rarity;
  readonly accentClass: string;
}

const DEV_GIVE_ITEM_OPTIONS: ReadonlyArray<DevGiveOption> = [
  {
    testId: 'dev-give-dirt',
    label: '+50 Toprak',
    itemId: 'dirt',
    count: 50,
    accentClass: 'hover:border-[#a1744d]',
  },
  {
    testId: 'dev-give-stone',
    label: '+50 Taş',
    itemId: 'stone',
    count: 50,
    accentClass: 'hover:border-[#94a3b8]',
  },
  {
    testId: 'dev-give-torch',
    label: '+25 Meşale',
    itemId: 'torch',
    count: 25,
    accentClass: 'hover:border-[#f59e0b]',
  },
  {
    testId: 'dev-give-stone_wall',
    label: '+30 Taş Duvar',
    itemId: 'stone_wall',
    count: 30,
    accentClass: 'hover:border-[#64748b]',
  },
  {
    testId: 'dev-give-fire_iron_ore',
    label: '+10 Ateş Demiri',
    itemId: 'fire_iron_ore',
    count: 10,
    accentClass: 'hover:border-[#f97316]',
  },
  {
    testId: 'dev-give-fire_crystal-rare',
    label: '+5 Ateş Kristali (Rare)',
    itemId: 'fire_crystal',
    count: 5,
    rarity: 'rare',
    accentClass: 'border-[#0284c7]/70 hover:border-[#38bdf8] text-[#bae6fd]',
  },
  {
    testId: 'dev-give-fire_crystal-epic',
    label: '+5 Ateş Kristali (Epic)',
    itemId: 'fire_crystal',
    count: 5,
    rarity: 'epic',
    accentClass: 'border-[#9333ea]/70 hover:border-[#c084fc] text-[#e9d5ff]',
  },
  {
    testId: 'dev-give-wooden_pickaxe',
    label: 'Ahşap Kazma Ver',
    itemId: 'wooden_pickaxe',
    count: 1,
    accentClass: 'hover:border-[#f2b749]',
  },
  {
    testId: 'dev-give-wooden_chest',
    label: '+2 Ahşap Sandık',
    itemId: 'wooden_chest',
    count: 2,
    accentClass: 'border-[#92400e]/80 hover:border-[#fbbf24] text-[#fde68a]',
  },
];

const PERSIST_STATUS_LABELS: Readonly<Record<SaveStorageStatus, string>> = Object.freeze({
  unknown: 'Bekleniyor',
  persisted: 'Kalıcı (Onaylı)',
  best_effort: 'Geçici (Best-Effort)',
  unsupported: 'Desteklenmiyor',
});

function formatShortTime(isoTimestamp: string): string {
  const timeStart = isoTimestamp.indexOf('T');
  if (timeStart === -1) {
    return isoTimestamp;
  }
  return isoTimestamp.slice(timeStart + 1, timeStart + 9);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  let primaryError: unknown = null;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (clipboardError: unknown) {
      primaryError = clipboardError;
    }
  }

  if (typeof document === 'undefined') {
    if (primaryError !== null) {
      ErrorLogger.capture('DevTools.clipboard', primaryError);
    }
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (fallbackError: unknown) {
    ErrorLogger.capture('DevTools.clipboardFallback', fallbackError);
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }

  if (!copied && primaryError !== null) {
    ErrorLogger.capture('DevTools.clipboard', primaryError);
  }
  return copied;
}

export function DevToolsPanel({
  snapshot,
  combat,
  bossState,
  exploration,
  dungeons,
  npcs,
  quests,
  worldEvents,
  lifeSystems,
  collection,
  settings,
  activeInputMode,
  viewportWidth,
  viewportHeight,
  errors,
  worldResult,
  determinismCheck,
  saveFeedback,
  onClose,
}: DevToolsPanelProps) {
  const [activeTab, setActiveTab] = useState<DevToolsTab>('telemetry');
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [capturingAction, setCapturingAction] = useState<keyof KeyBindings | null>(null);
  const [selectedEnemyId, setSelectedEnemyId] = useState<string>('forest_slime');
  const [selectedBossId, setSelectedBossId] = useState<string>('fire_guardian');
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const allEnemies = getAllEnemies();
  const allBosses = getAllBosses();

  useEffect(() => {
    if (!capturingAction) {
      delete document.body.dataset.capturingKey;
      return;
    }

    document.body.dataset.capturingKey = 'true';

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      settingsManager.setKeyBinding(capturingAction, event.code);
      setCapturingAction(null);
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleCaptureKeyDown, true);
      delete document.body.dataset.capturingKey;
    };
  }, [capturingAction]);

  useEffect(() => {
    if (copyFeedback === 'idle') {
      return;
    }
    const timer = window.setTimeout(() => {
      setCopyFeedback('idle');
    }, 1800);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copyFeedback]);

  const handleZoomRangeChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextZoom = Number.parseFloat(event.target.value);
    settingsManager.setCameraZoom(nextZoom);
  };

  const handleZoomPreset = (zoom: number, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    settingsManager.setCameraZoom(zoom);
  };

  const handleTeleportSpawn = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('game:resetPlayer', undefined);
  };

  const handleGiveEchoKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ECHO_KIT' });
  };

  const handleUnlockAncientEchoes = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ANCIENT_ECHOES' });
  };

  const handleGiveEchoShards = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ECHO_SHARDS', count: 10 });
  };

  const handleAddSampleCollection = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_ADD_SAMPLE_COLLECTION' });
  };

  const handleTestSfx = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('level_up', { fromUserGesture: true, bypassThrottle: true });
    eventBus.emit('UI_COMMAND', { type: 'DEV_TEST_SFX', sfxId: 'level_up' });
  };

  const handleTestParticles = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_TEST_PARTICLES' });
  };

  const handleTriggerTestError = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    ErrorLogger.capture(
      'DevTools.Test',
      new Error(`Kontrollü test hatası (X:${snapshot.playerX}, Y:${snapshot.playerY})`)
    );
  };

  const handleCopyErrors = async (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    const formatted = ErrorLogger.formatForClipboard();
    const ok = await copyTextToClipboard(formatted);
    setCopyFeedback(ok ? 'copied' : 'failed');
  };

  const handleClearErrors = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    ErrorLogger.clear();
  };

  const handleVolumeChange = (
    channel: keyof AudioSettings,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const percent = Number.parseInt(event.target.value, 10);
    settingsManager.setAudioVolume(channel, percent / 100);
  };

  const handleResetDefaults = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setCapturingAction(null);
    settingsManager.resetDefaults();
  };

  const handleSelectWorldSize = (
    nextSize: WorldSize,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('world:requestGenerate', {
      seed: worldResult.metadata.seed,
      size: nextSize,
    });
  };

  const handleGenerateRandomSeed = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    const randomSeed = Math.floor(Math.random() * 0xffffffff) >>> 0;
    eventBus.emit('world:requestGenerate', {
      seed: randomSeed,
      size: worldResult.metadata.size,
    });
  };

  const handleVerifyDeterminism = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('world:requestVerifyDeterminism', undefined);
  };

  const handleTeleportBiome = (
    target: ExtendedTeleportTargetKey,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('world:teleport', { target });
  };

  const handleSetTimeMinute = (
    minuteOfDay: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('time:setMinute', { minuteOfDay });
  };

  const handleToggleTimePause = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('time:togglePause', undefined);
  };

  const handleGiveItem = (
    option: DevGiveOption,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', {
      type: 'DEV_GIVE_ITEM',
      itemId: option.itemId,
      count: option.count,
      rarity: option.rarity,
    });
  };

  const handleClearHotbar = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_CLEAR_HOTBAR' });
  };

  const handleGiveEquipmentSet = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_EQUIPMENT_SET' });
  };

  const handleGiveCraftingPack = (
    pack: 'wood_herbs' | 'ores' | 'fire_crystals' | 'all_stations',
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_CRAFTING_PACK', pack });
  };

  const handleUnlockSpecialRecipes = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_SPECIAL_RECIPES' });
  };

  const handleGiveCombatKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_COMBAT_KIT' });
  };

  const handleGrantXp = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GRANT_XP', amount: 150 });
  };

  const handleSummonDummy = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_SUMMON_DUMMY' });
  };

  const handleDummyTestHit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_DUMMY_TEST_HIT', damage: 20 });
  };

  const handleRefillVitals = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_REFILL_VITALS' });
  };

  const handleSetDummyProfile = (
    profileId: DummyResistanceProfileId,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_SET_DUMMY_PROFILE', profileId });
  };

  const handleApplyPlayerStatus = (
    statusId: StatusEffectId,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_APPLY_PLAYER_STATUS', statusId });
  };

  const handleGivePotions = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_POTIONS' });
  };

  const handleResetSpellCooldowns = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_RESET_SPELL_COOLDOWNS' });
  };

  const handleSpawnEnemy = (isElite: boolean, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', {
      type: 'DEV_SPAWN_ENEMY',
      enemyId: selectedEnemyId,
      isElite,
    });
  };

  const handleClearEnemies = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_CLEAR_ENEMIES' });
  };

  const handleToggleAutoSpawn = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_TOGGLE_AUTO_SPAWN' });
  };

  const handleToggleGodMode = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_TOGGLE_GOD_MODE' });
  };

  const handleGiveCopper = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_COPPER', amount: 500 });
  };

  const handleSummonSelectedBoss = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', {
      type: 'DEV_SUMMON_BOSS',
      bossId: selectedBossId,
    });
  };

  const handleGiveBossSummonKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_BOSS_SUMMON_KIT' });
  };

  const handleGiveElementalSeals = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ELEMENTAL_SEALS' });
  };

  const handleGiveElementalCores = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ELEMENTAL_CORES' });
  };

  const handleGiveBalanceSeal = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_BALANCE_SEAL' });
  };

  const handleSetBossHpRatio = (ratio: number, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_SET_BOSS_HP_RATIO', ratio });
  };

  const handleBossNextPhase = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_BOSS_NEXT_PHASE' });
  };

  const handleDefeatActiveBoss = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_DEFEAT_ACTIVE_BOSS' });
  };

  const handleResetBossProgression = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_RESET_BOSS_PROGRESSION' });
  };

  const handleRevealAllMap = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_REVEAL_ALL_MAP' });
  };

  const handleResetFog = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_RESET_FOG' });
  };

  const handleGiveWaystones = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_WAYSTONES', count: 3 });
  };

  const handleAddSamplePin = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_ADD_SAMPLE_PIN' });
  };

  const handleTeleportDungeon = (kind: DungeonKind, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_TELEPORT_DUNGEON', kind });
  };

  const handleGiveDungeonKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_DUNGEON_KIT' });
  };

  const handleGivePickaxeKeyKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_PICKAXE_KEY_KIT' });
  };

  const handleGiveBiomeWoodKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_BIOME_WOOD_KIT' });
  };

  const handleGiveAccessoryKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ACCESSORY_KIT' });
  };

  const handleGiveQualityPurityKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_QUALITY_PURITY_KIT' });
  };

  const handleGiveMagicGearKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_MAGIC_GEAR_KIT' });
  };

  const handleGiveArmorShowcaseKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ARMOR_SHOWCASE_KIT' });
  };

  const handleGiveStationShowcaseKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_STATION_SHOWCASE_KIT' });
  };

  const handleGiveCompanionMountKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_COMPANION_MOUNT_KIT' });
  };

  const handleToggleMount = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'MOUNT_TOGGLE' });
  };

  const handleGiveCombatVarietyKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_COMBAT_VARIETY_KIT' });
  };

  const handleRecallAllMinions = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'RECALL_ALL_MINIONS' });
  };

  const handleGiveV342ArmorSetsKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V342_ARMOR_SETS_KIT' });
  };

  const handleResetTutorial = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_RESET_TUTORIAL' });
  };

  const handleSetNightFireflyTest = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('time:setMinute', { minuteOfDay: 1320 });
  };

  const handleSpawnShowcaseCreatures = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_SPAWN_SHOWCASE_CREATURES' });
  };

  const handleSolveNearbyPuzzle = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_SOLVE_NEARBY_PUZZLE' });
  };

  const handleGiveTrapPack = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_TRAP_PACK' });
  };

  const handleBuildSampleHouse = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_BUILD_SAMPLE_HOUSE' });
  };

  const handleHouseAllNpcs = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_HOUSE_ALL_NPCS' });
  };

  const handleRestockShops = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_RESTOCK_SHOPS' });
  };

  const handleGive1000Copper = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_COPPER', amount: 1000 });
  };

  const handleTriggerWorldEvent = (
    eventId: WorldEventId,
    event: MouseEvent<HTMLButtonElement>,
    stormElement?: BaseElementId
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', {
      type: 'DEV_TRIGGER_WORLD_EVENT',
      eventId,
      stormElement,
    });
  };

  const handleEndWorldEvents = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_END_WORLD_EVENTS' });
  };

  const handleCompleteActiveQuests = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_COMPLETE_ACTIVE_QUESTS' });
  };

  const handleGiveMeteorOre = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_METEOR_ORE', count: 12 });
  };

  const handleGiveFarmingKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_FARMING_KIT' });
  };

  const handleMatureAllCrops = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_MATURE_ALL_CROPS' });
  };

  const handleGrantProfessionXp = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GRANT_PROFESSION_XP', amount: 100 });
  };

  const handleGiveHusbandryFishingKit = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_HUSBANDRY_FISHING_KIT' });
  };

  const handleCreateTestPond = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_CREATE_TEST_POND' });
  };

  const handlePrepareAnimalProducts = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_PREPARE_ANIMAL_PRODUCTS' });
  };

  const handleForceFishingBite = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'DEV_FORCE_FISHING_BITE' });
  };

  const handleAutoSaveNow = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'AUTO_SAVE_NOW' });
  };

  const handleReturnToMainMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'WORLD_RETURN_TO_MENU', skipSave: false });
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

  const handleTriggerImportJson = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    importFileInputRef.current?.click();
  };

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const jsonText = await readJsonFile(file);
      eventBus.emit('UI_COMMAND', { type: 'IMPORT_SAVE_JSON', jsonText });
    } catch (err: unknown) {
      ErrorLogger.capture('DevTools.importJson', err);
      eventBus.emit('save:feedback', {
        status: 'error',
        message: 'JSON dosyası okunamadı.',
        timestamp: Date.now(),
      });
    }
  };

  const recentErrors = [...errors].reverse();
  const activeBiomeDef = getBiomeById(snapshot.biomeId);
  const activeElementDef = getElementById(snapshot.dominantElement);
  const activeDifficultyProfile = getDifficultyProfile(snapshot.difficulty);
  const clockText = formatGameClock(snapshot.gameTime.minuteOfDay);
  const autoSaveTimeText = snapshot.autoSave.lastSavedIso
    ? (() => {
        const d = new Date(snapshot.autoSave.lastSavedIso);
        return Number.isNaN(d.getTime())
          ? '-'
          : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
      })()
    : 'Henüz yok';

  return (
    <aside
      data-testid="devtools-panel"
      aria-label="DevTools Paneli"
      className="pointer-events-auto fixed top-14 right-3 sm:top-16 sm:right-5 z-20 flex max-h-[calc(100dvh-4.5rem)] w-[372px] max-w-[calc(100vw-1.5rem)] flex-col border-2 border-[#3c5278] bg-[#0e1729]/96 text-[#e7eef8] shadow-[0_8px_0_rgba(6,10,18,0.82)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#2a3b59] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold tracking-wider text-[#f4f7fb]">
            DevTools
          </h2>
          <span className="font-mono text-[11px] text-[#8da3c4]">
            · {formatKeyCodeLabel(settings.keyBindings.toggleDevTools)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            tabIndex={-1}
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('telemetry');
            }}
            className={`cursor-pointer px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'telemetry'
                ? 'border border-[#f2b749] bg-[#1a2c47] text-[#f8fafc]'
                : 'border border-transparent text-[#9fb2cf] hover:text-white'
            }`}
          >
            Telemetri
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="devtools-tab-world"
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('world');
            }}
            className={`cursor-pointer px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'world'
                ? 'border border-[#f2b749] bg-[#1a2c47] text-[#f8fafc]'
                : 'border border-transparent text-[#9fb2cf] hover:text-white'
            }`}
          >
            Dünya
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('settings');
            }}
            className={`cursor-pointer px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              activeTab === 'settings'
                ? 'border border-[#f2b749] bg-[#1a2c47] text-[#f8fafc]'
                : 'border border-transparent text-[#9fb2cf] hover:text-white'
            }`}
          >
            Ayarlar
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="DevTools Panelini Kapat"
            onClick={(event) => {
              event.currentTarget.blur();
              onClose();
            }}
            className="ml-1 flex h-6 w-6 cursor-pointer items-center justify-center border border-[#324463] text-xs font-bold text-[#a9bbd6] hover:border-[#f2b749] hover:text-white"
          >
            ×
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="modal-scroll flex-1 space-y-4 overflow-y-auto p-3.5">
        {activeTab === 'telemetry' ? (
          <>
            {/* Input Mode & Touch Preview (v1.1.0) */}
            <section
              aria-labelledby="devtools-input-mode-heading"
              className="border border-[#2b4269] bg-[#101c33] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-input-mode-heading"
                  className="text-[11px] font-bold tracking-wider text-[#f2b749] uppercase"
                >
                  Giriş Modu (v1.1.0)
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-[#9fb2cf]">
                  {viewportWidth}×{viewportHeight}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <div className="border border-[#24344f] bg-[#131f35] px-2 py-1">
                  <div className="text-[9.5px] text-[#8da3c4]">Aktif Mod</div>
                  <div
                    data-testid="devtools-input-mode"
                    data-active-mode={activeInputMode}
                    className={`font-bold ${
                      activeInputMode === 'touch' ? 'text-[#6ee7b7]' : 'text-[#93c5fd]'
                    }`}
                  >
                    {activeInputMode === 'touch' ? 'Dokunmatik' : 'PC (Klavye+Fare)'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2 py-1">
                  <div className="text-[9.5px] text-[#8da3c4]">Ayar Tercihi</div>
                  <div className="font-bold text-[#e7eef8]">
                    {settings.controlMode === 'auto'
                      ? 'Otomatik'
                      : settings.controlMode === 'touch'
                        ? 'Mobil'
                        : 'PC'}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="devtools-toggle-touch-preview"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    settingsManager.setControlMode(
                      activeInputMode === 'touch' ? 'desktop' : 'touch'
                    );
                  }}
                  className={`flex-1 cursor-pointer border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    activeInputMode === 'touch'
                      ? 'border-[#10b981] bg-[#0f2f28] text-[#a7f3d0] hover:bg-[#154238]'
                      : 'border-[#f2b749] bg-[#1f2f4d] text-[#fde68a] hover:bg-[#2a3f66]'
                  }`}
                >
                  {activeInputMode === 'touch'
                    ? 'Dokunmatik Önizleme: AÇIK (PC’ye Geç)'
                    : 'Dokunmatik Önizleme Aç'}
                </button>
                {settings.controlMode !== 'auto' && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="devtools-reset-auto-input"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      settingsManager.setControlMode('auto');
                    }}
                    className="cursor-pointer border border-[#324463] bg-[#142038] px-2 py-1.5 text-[10.5px] font-semibold text-[#cbd8eb] hover:border-[#f2b749] hover:text-white"
                  >
                    Oto
                  </button>
                )}
              </div>
            </section>

            {/* v3.3.0 Companion Pets & Mounts Test Controls + Live Telemetry */}
            <section
              aria-labelledby="devtools-companion-heading"
              className="border border-[#1f6b62] bg-[#0a1f24] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-companion-heading"
                  className="text-[11px] font-bold tracking-wider text-[#6ee7b7] uppercase"
                >
                  🐾 Yoldaş &amp; Binek (v3.3.0)
                </h3>
                <span className="font-mono text-[10px] text-[#fde68a]">
                  {snapshot.companion.isMounted ? 'Binek: Aktif' : 'Binek: İnik'}
                </span>
              </div>
              <div
                data-testid="devtools-companion-status"
                className="mb-2 space-y-0.5 border border-[#1a3c42] bg-[#08151a] px-2 py-1.5 font-mono text-[10px] text-[#cbe4e8]"
              >
                <div>
                  Yoldaş:{' '}
                  <span className="font-bold text-[#a7f3d0]">
                    {snapshot.companion.petName ?? 'Yok'}
                  </span>
                  {snapshot.companion.petLightRadiusTiles > 0 && (
                    <span className="text-[#fde047]">
                      {' '}
                      (☀{snapshot.companion.petLightRadiusTiles} karo)
                    </span>
                  )}
                </div>
                <div>
                  Binek:{' '}
                  <span className="font-bold text-[#fde68a]">
                    {snapshot.companion.mountName ?? 'Yok'}
                  </span>
                  {snapshot.companion.flightFuelMaxSec > 0 && (
                    <span className="text-[#7dd3fc]">
                      {' '}
                      · Uçuş {snapshot.companion.flightFuelSec.toFixed(1)}/
                      {snapshot.companion.flightFuelMaxSec.toFixed(1)}s
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-companion-kit"
                  onClick={handleGiveCompanionMountKit}
                  className="w-full cursor-pointer border border-[#34d399] bg-[#0f382f] px-2.5 py-1.5 text-[11px] font-bold text-[#d1fae5] transition-colors hover:bg-[#155245]"
                >
                  🐾 Yoldaş &amp; Binek Test Kiti Ver (5 Ruh + 4 Binek)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-toggle-mount"
                  onClick={handleToggleMount}
                  className="w-full cursor-pointer border border-[#f59e0b]/80 bg-[#2d1e08] px-2.5 py-1 text-[10.5px] font-bold text-[#fde68a] transition-colors hover:bg-[#422b0c]"
                >
                  🐎 Binek Çağır / İn (V)
                </button>
              </div>
            </section>

            {/* v3.4.0 Combat Variety Test Controls */}
            <section
              aria-labelledby="devtools-combat-variety-heading"
              className="border border-[#6d28d9] bg-[#160e29] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-combat-variety-heading"
                  className="text-[11px] font-bold tracking-wider text-[#d8b4fe] uppercase"
                >
                  ⚔️ Savaş Çeşitliliği (v3.4.0)
                </h3>
                <span className="font-mono text-[10px] text-[#fde68a]">
                  Minyon: {snapshot.activeMinions}/{snapshot.minionPoolCapacity}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-combat-variety-kit"
                  onClick={handleGiveCombatVarietyKit}
                  className="w-full cursor-pointer border border-[#a855f7] bg-[#2a144a] px-2.5 py-1.5 text-[11px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#3b1c69]"
                >
                  ⚔️ Savaş Çeşitliliği Test Kiti Ver (Bumerang / Yoyo / Çağrı Asaları / 4 Özel Ok)
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-recall-minions"
                    onClick={handleRecallAllMinions}
                    className="cursor-pointer border border-[#64748b] bg-[#162033] px-2 py-1 text-[10.5px] font-semibold text-[#cbd8eb] hover:border-[#d8b4fe] hover:text-white"
                  >
                    🐾 Minyonları Geri Çağır
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-summon-dummy-quick"
                    onClick={handleSummonDummy}
                    className="cursor-pointer border border-[#3a4f73] bg-[#182640] px-2 py-1 text-[10.5px] font-semibold text-[#fde68a] hover:border-[#f2b749] hover:text-white"
                  >
                    🎯 Eğitim Kuklası Çağır
                  </button>
                </div>
              </div>
            </section>

            {/* v3.6.0 Base Defense Turrets, Display Stands & NPC Happiness Controls */}
            <section
              data-testid="devtools-v360-section"
              aria-labelledby="devtools-v360-heading"
              className="border border-[#10b981] bg-[#0a1f1c] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-v360-heading"
                  className="text-[11px] font-bold tracking-wider text-[#6ee7b7] uppercase"
                >
                  🏰 Üs Savunması &amp; Mutluluk (v3.6.0)
                </h3>
                <span
                  data-testid="dev-v360-status"
                  className="font-mono text-[10px] text-[#fde68a]"
                >
                  Aktif Taret: {snapshot.activeTurretCount} · Sergi Standı:{' '}
                  {snapshot.displayStandCount}
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v360-give-base-defense-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V360_BASE_DEFENSE_KIT' });
                }}
                className="w-full cursor-pointer border border-[#10b981] bg-[#0d332c] px-2.5 py-1.5 text-[11px] font-bold text-[#d1fae5] transition-colors hover:bg-[#134e44]"
              >
                🏰 Üs Savunma &amp; Sergileme Kiti Ver
              </button>
            </section>

            {/* v3.7.1 Backpacks, Auto-Pickup Ore/Herb Pouches & Dimensional Linked Chest Bag */}
            <section
              data-testid="devtools-v371-section"
              aria-labelledby="devtools-v371-heading"
              className="border border-[#f2b749] bg-[#1e170a] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-v371-heading"
                  className="text-[11px] font-bold tracking-wider text-[#fde68a] uppercase"
                >
                  🎒 Çantalar &amp; Depolama (v3.7.1)
                </h3>
                <span className="font-mono text-[9.5px] text-[#cbd5e1]">
                  40/50/60 Yuva · Maden/Bitki · Boyutsal
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v371-give-bag-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V371_BAG_KIT' });
                }}
                className="w-full cursor-pointer border border-[#f2b749] bg-[#36260c] px-2.5 py-1.5 text-[11px] font-bold text-[#fef08a] transition-colors hover:bg-[#4b3510]"
              >
                🎒 Çanta Test Kiti Ver (Sırt + Maden/Bitki + Bağlantı Kesesi)
              </button>
            </section>

            {/* v3.9.0 Dynamic Weather, Enriched Sky Islands v7 & Active Fishing / Cooking */}
            <section
              data-testid="devtools-v390-section"
              aria-labelledby="devtools-v390-heading"
              className="border border-[#38bdf8] bg-[#0d1c2e] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v390-heading"
                  className="text-[11px] font-bold tracking-wider text-[#7dd3fc] uppercase"
                >
                  ⛅ Hava Durumu, Gökyüzü &amp; Balıkçılık (v3.9.0)
                </h3>
                <span
                  data-testid="dev-v390-telemetry"
                  className="font-mono text-[9.5px] text-[#bae6fd]"
                >
                  Hava: {WEATHER_METADATA[snapshot.effectiveWeather].icon}{' '}
                  {WEATHER_METADATA[snapshot.effectiveWeather].label} · Dünya v{snapshot.worldGenVersion}
                </span>
              </div>
              <div className="mb-1.5 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v390-weather-clear"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_SET_WEATHER', weather: 'clear' });
                  }}
                  className="cursor-pointer border border-[#fbbf24] bg-[#2a210c] px-2 py-1 text-[10.5px] font-bold text-[#fde68a] transition-colors hover:bg-[#3f3112]"
                >
                  ☀ Açık
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v390-weather-rain"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_SET_WEATHER', weather: 'rain' });
                  }}
                  className="cursor-pointer border border-[#38bdf8] bg-[#0f2940] px-2 py-1 text-[10.5px] font-bold text-[#bae6fd] transition-colors hover:bg-[#163a5a]"
                >
                  🌧 Yağmur
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v390-weather-storm"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_SET_WEATHER', weather: 'storm' });
                  }}
                  className="cursor-pointer border border-[#60a5fa] bg-[#172145] px-2 py-1 text-[10.5px] font-bold text-[#dbeafe] transition-colors hover:bg-[#233266]"
                >
                  ⛈ Fırtına
                </button>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v390-give-sky-fishing-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V390_SKY_FISHING_KIT' });
                }}
                className="w-full cursor-pointer border border-[#38bdf8] bg-[#102d48] px-2.5 py-1.5 text-[11px] font-bold text-[#e0f2fe] transition-colors hover:bg-[#174166]"
              >
                ☁ Gökyüzü &amp; Balıkçılık Test Kiti Ver (Yıldız Kılıcı · Kanat · 3 Olta · Kasalar · 4 Yemek)
              </button>
            </section>

            {/* v4.2.0 Outer Realms & Ancient Boundary Barrier Controls */}
            <section
              data-testid="devtools-v420-section"
              aria-labelledby="devtools-v420-heading"
              className="border border-[#c084fc] bg-[#1a102b] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v420-heading"
                  className="text-[11px] font-bold tracking-wider text-[#e9d5ff] uppercase"
                >
                  🛡 Dış Diyarlar &amp; Sınır Kalkanı (v4.2.0)
                </h3>
                <span
                  data-testid="dev-v420-barrier-status"
                  className={`font-mono text-[9.5px] font-bold ${
                    snapshot.outerRealmsUnlocked ? 'text-[#86efac]' : 'text-[#fde047]'
                  }`}
                >
                  {snapshot.outerRealmsUnlocked ? 'Açık (2× Harita)' : 'Kilitli (İç Dünya)'} · İç [
                  {snapshot.worldPlayableBounds.innerMinX}..{snapshot.worldPlayableBounds.innerMaxX}]
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v420-toggle-barrier"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_TOGGLE_OUTER_REALMS_BARRIER' });
                }}
                className="mb-1.5 w-full cursor-pointer border border-[#c084fc] bg-[#2c174a] px-2.5 py-1.5 text-[11px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#3d2166]"
              >
                🛡 Sınır Kalkanlarını Kır / Kilitle
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v420-tp-left-boundary"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_TELEPORT_OUTER_BOUNDARY',
                      side: 'left',
                    });
                  }}
                  className="cursor-pointer border border-[#a855f7] bg-[#1d1136] px-2 py-1 text-[10.5px] font-bold text-[#e9d5ff] transition-colors hover:bg-[#2d1a52]"
                >
                  ⬅️ Sol Sınır (Hiçlik)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v420-tp-right-boundary"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_TELEPORT_OUTER_BOUNDARY',
                      side: 'right',
                    });
                  }}
                  className="cursor-pointer border border-[#f97316] bg-[#30160d] px-2 py-1 text-[10.5px] font-bold text-[#fed7aa] transition-colors hover:bg-[#472112]"
                >
                  ➡️ Sağ Sınır (Kızıl Harabe)
                </button>
              </div>
            </section>

            {/* v4.4.0 Procedural Biome Dungeons (DungeonGenerator v5 & WorldGen v10) Controls */}
            <section
              data-testid="devtools-v440-section"
              aria-labelledby="devtools-v440-heading"
              className="border border-[#c084fc] bg-[#1a1030] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v440-heading"
                  className="text-[11px] font-bold tracking-wider text-[#e9d5ff] uppercase"
                >
                  🏛 Biyom Zindanları (v4.4.0)
                </h3>
                <span className="font-mono text-[9.5px] font-bold text-[#d8b4fe]">
                  DG v{snapshot.dungeonVersion} · 6 Zindan · 6 Mini-Boss · 12 Kalıntı
                </span>
              </div>
              <div className="mb-1.5 grid grid-cols-2 gap-1.5">
                {BIOME_DUNGEON_DEFINITIONS.map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`dev-v440-tp-${def.id}`}
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', {
                        type: 'DEV_TELEPORT_BIOME_DUNGEON',
                        dungeonId: def.id,
                      });
                    }}
                    className="cursor-pointer truncate border border-[#a855f7]/80 bg-[#271547] px-2 py-1 text-left text-[10px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#381e66]"
                    title={`${def.name} (${def.requirementLabel})`}
                  >
                    🏛 {def.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v440-give-kit"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_BIOME_DUNGEON_KIT' });
                  }}
                  className="w-full cursor-pointer border border-[#facc15] bg-[#30240b] px-2.5 py-1 text-[10.5px] font-bold text-[#fef08a] transition-colors hover:bg-[#473611]"
                >
                  🗝 5 Zindan Anahtarı + 12 Zindan Kalıntısı Kiti Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v440-unlock-all"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ALL_BIOME_DUNGEONS' });
                  }}
                  className="w-full cursor-pointer border border-[#4ade80] bg-[#102b1c] px-2.5 py-1 text-[10.5px] font-bold text-[#bbf7d0] transition-colors hover:bg-[#17402a]"
                >
                  🔓 Tüm Biyom Zindanı Mühürlerini Aç
                </button>
              </div>
            </section>

            {/* v4.5.0 Monster AI Archetypes (5) & Biome Potions (7) + 8 New Rare Drops Controls */}
            <section
              data-testid="devtools-v450-section"
              aria-labelledby="devtools-v450-heading"
              className="border border-[#fb923c] bg-[#24130a] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v450-heading"
                  className="text-[11px] font-bold tracking-wider text-[#fed7aa] uppercase"
                >
                  ⚔ Canavar AI &amp; Biyom Mekanikleri (v4.5.0)
                </h3>
                <span className="font-mono text-[9.5px] font-bold text-[#fdba74]">
                  5 AI · 65 Yaratık · 7 İksir
                </span>
              </div>
              <div className="mb-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {(
                  [
                    { archetype: 'front_shielded', label: '🛡 Kalkanlı' },
                    { archetype: 'sniper_telegraph', label: '🎯 Nişancı' },
                    { archetype: 'ceiling_ambush', label: '🕷 Pusu' },
                    { archetype: 'splitter_burst', label: '💥 Bölünen' },
                    { archetype: 'blink_flanker', label: '⚡ Suikastçı' },
                  ] as const
                ).map((entry) => (
                  <button
                    key={entry.archetype}
                    type="button"
                    tabIndex={-1}
                    data-testid={`dev-v450-spawn-${entry.archetype}`}
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', {
                        type: 'DEV_SPAWN_AI_TEST_ENEMY',
                        archetype: entry.archetype,
                      });
                    }}
                    className="cursor-pointer truncate border border-[#fb923c]/80 bg-[#3a1c0d] px-2 py-1 text-left text-[10px] font-bold text-[#ffedd5] transition-colors hover:bg-[#522712]"
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v450-give-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V450_KIT' });
                }}
                className="w-full cursor-pointer border border-[#facc15] bg-[#30240b] px-2.5 py-1 text-[10.5px] font-bold text-[#fef08a] transition-colors hover:bg-[#473611]"
              >
                🧪 v4.5.0 8 Nadir Ganimet &amp; 7 Biyom İksiri Kiti Ver
              </button>
            </section>

            {/* v4.3.0 Deep Abyss (WorldGen v9, 15th Boss & Abyss Gear) Controls */}
            <section
              data-testid="devtools-v430-section"
              aria-labelledby="devtools-v430-heading"
              className="border border-[#2dd4bf] bg-[#0b1b26] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v430-heading"
                  className="text-[11px] font-bold tracking-wider text-[#99f6e4] uppercase"
                >
                  🕳 Kara Uçurum (v4.3.0)
                </h3>
                <span className="font-mono text-[9.5px] font-bold text-[#5eead4]">
                  WG v{snapshot.worldGenVersion} · 15 Boss · 32 Başarım
                </span>
              </div>
              <div className="mb-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v430-tp-abyss-inner"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_TELEPORT_DEEP_ABYSS',
                      tier: 'inner',
                    });
                  }}
                  className="cursor-pointer border border-[#14b8a6] bg-[#0d2d30] px-2 py-1 text-[10.5px] font-bold text-[#ccfbf1] transition-colors hover:bg-[#134247]"
                >
                  🕳 Kara Uçurum (İç)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v430-tp-abyss-outer"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_TELEPORT_DEEP_ABYSS',
                      tier: 'outer',
                    });
                  }}
                  className="cursor-pointer border border-[#6366f1] bg-[#171940] px-2 py-1 text-[10.5px] font-bold text-[#e0e7ff] transition-colors hover:bg-[#23265c]"
                >
                  🕳 Kara Uçurum (Dış)
                </button>
              </div>
              <div className="mb-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v430-summon-abyss-sovereign"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_SUMMON_BOSS',
                      bossId: 'abyss_sovereign',
                    });
                  }}
                  className="w-full cursor-pointer border border-[#2dd4bf] bg-[#13293d] px-2.5 py-1 text-[10.5px] font-bold text-[#99f6e4] transition-colors hover:bg-[#1c3d59]"
                >
                  👑 Kara Uçurum Hükümdarı Çağır (15. Boss)
                </button>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v430-give-abyss-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_ABYSS_KIT' });
                }}
                className="w-full cursor-pointer border border-[#a855f7] bg-[#22123d] px-2.5 py-1.5 text-[11px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#311a57]"
              >
                ⚔ Uçurum Ekipman Kiti Ver (3/3 Zırh · Kazma · Tırpan · Yarıcı · 3 Aksesuar)
              </button>
            </section>

            {/* v4.2.1 Outer Realm Bosses (Void Eye & Crimson Pharaoh) Controls */}
            <section
              data-testid="devtools-v421-section"
              aria-labelledby="devtools-v421-heading"
              className="border border-[#e879f9] bg-[#1e0f2e] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v421-heading"
                  className="text-[11px] font-bold tracking-wider text-[#f5d0fe] uppercase"
                >
                  👑 Dış Diyar Bossları (v4.2.1)
                </h3>
                <span className="font-mono text-[9.5px] font-bold text-[#fde047]">
                  14 Boss · 28 Başarım
                </span>
              </div>
              <div className="mb-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v421-summon-void-eye"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_SUMMON_BOSS',
                      bossId: 'void_eye_devourer',
                    });
                  }}
                  className="cursor-pointer border border-[#a855f7] bg-[#2a124a] px-2 py-1 text-[10.5px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#3d1c6b]"
                >
                  👁 Hiçlik Gözü Çağır
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v421-summon-crimson-pharaoh"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', {
                      type: 'DEV_SUMMON_BOSS',
                      bossId: 'crimson_pharaoh',
                    });
                  }}
                  className="cursor-pointer border border-[#ef4444] bg-[#361114] px-2 py-1 text-[10.5px] font-bold text-[#fecaca] transition-colors hover:bg-[#52181c]"
                >
                  ☀ Kızıl Firavun Çağır
                </button>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v421-give-rewards-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_OUTER_BOSS_REWARDS_KIT' });
                }}
                className="w-full cursor-pointer border border-[#f59e0b] bg-[#301e0b] px-2.5 py-1.5 text-[11px] font-bold text-[#fef08a] transition-colors hover:bg-[#472d10]"
              >
                👑 Dış Diyar Boss Ödül Kiti Ver (2 Mühür · 2 Kupa · 2 Efsanevi Silah · 2 Uzman Aksesuar)
              </button>
            </section>

            {/* v4.1.0 16 Monster Signature Drops Test Kit */}
            <section
              data-testid="devtools-v410-section"
              aria-labelledby="devtools-v410-heading"
              className="border border-[#facc15] bg-[#1f162b] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v410-heading"
                  className="text-[11px] font-bold tracking-wider text-[#fef08a] uppercase"
                >
                  ✦ Canavar Nadir Ganimetleri (v4.1.0–v4.3.0)
                </h3>
                <span className="font-mono text-[9.5px] text-[#e9d5ff]">
                  20 Canavara Özel · %2.5–%3.5
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-give-signature-drops-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_SIGNATURE_DROPS_KIT' });
                }}
                className="w-full cursor-pointer border border-[#facc15] bg-[#2e1e42] px-2.5 py-1.5 text-[11px] font-bold text-[#fef08a] transition-colors hover:bg-[#3f295c]"
              >
                ✦ 20 Canavar Nadir Ganimeti Kiti Ver (Madenci Kaskı · 13 Aksesuar · 5 Silah · 1 Kazma)
              </button>
            </section>

            {/* v3.8.0 Expert Mode Accessories, Seed & Achievements Telemetry */}
            <section
              data-testid="devtools-v380-section"
              aria-labelledby="devtools-v380-heading"
              className="border border-[#f97316] bg-[#22130c] p-2.5"
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <h3
                  id="devtools-v380-heading"
                  className="text-[11px] font-bold tracking-wider text-[#fed7aa] uppercase"
                >
                  🔥 Uzman Mod &amp; Başarımlar (v3.8.0)
                </h3>
                <span
                  data-testid="dev-v380-telemetry"
                  className="font-mono text-[9.5px] text-[#fde68a]"
                >
                  Zorluk: {snapshot.difficulty === 'expert' ? 'Uzman' : snapshot.difficulty} · Tohum: {snapshot.worldSeed} · Başarım: {snapshot.achievements.unlockedIds.length}/{TOTAL_ACHIEVEMENTS}
                </span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-v380-give-expert-kit"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_EXPERT_ACCESSORY_KIT' });
                }}
                className="w-full cursor-pointer border border-[#f97316] bg-[#3b1c0c] px-2.5 py-1.5 text-[11px] font-bold text-[#ffedd5] transition-colors hover:bg-[#522710]"
              >
                Uzman Aksesuar Test Kiti Ver (3 Aksesuar)
              </button>
            </section>

            {/* v3.7.2 Lively Caves, Natural Geology Blocks & Terraria-Level Boss AI */}
            <section
              data-testid="devtools-v372-section"
              aria-labelledby="devtools-v372-heading"
              className="border border-[#6366f1] bg-[#121528] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-v372-heading"
                  className="text-[11px] font-bold tracking-wider text-[#a5b4fc] uppercase"
                >
                  🦇 Mağaralar &amp; Jeoloji (v3.7.2)
                </h3>
                <span className="font-mono text-[9.5px] text-[#cbd5e1]">
                  33 Düşman · WorldGen v6
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v372-test-cave-enemies"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_TEST_CAVE_ENEMIES' });
                  }}
                  className="w-full cursor-pointer border border-[#818cf8] bg-[#1e2347] px-2.5 py-1.5 text-[11px] font-bold text-[#e0e7ff] transition-colors hover:bg-[#2a3163]"
                >
                  🦇 Mağara Düşmanlarını Test Et
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v372-give-natural-blocks"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_NATURAL_BLOCKS_KIT' });
                  }}
                  className="w-full cursor-pointer border border-[#94a3b8] bg-[#1f2937] px-2.5 py-1.5 text-[11px] font-bold text-[#f1f5f9] transition-colors hover:bg-[#334155]"
                >
                  🪨 Yeni Doğal Blok Kiti Ver
                </button>
              </div>
            </section>

            {/* v3.5.0 Dynamic World Events, Invasions & Safe Meteor Controls */}
            <section
              data-testid="devtools-v350-section"
              aria-labelledby="devtools-v350-heading"
              className="border border-[#a855f7] bg-[#170d26] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-v350-heading"
                  className="text-[11px] font-bold tracking-wider text-[#e9d5ff] uppercase"
                >
                  ☄ Dünya Olayları (v3.5.0)
                </h3>
                <span
                  data-testid="dev-v350-status"
                  className="font-mono text-[10px] text-[#fdba74]"
                >
                  {snapshot.worldEventState.activeEvent === 'blood_moon'
                    ? 'Kanlı Ay'
                    : snapshot.worldEventState.activeEvent === 'elemental_invasion'
                      ? `İstila ${snapshot.worldEventState.invasionKills}/${snapshot.worldEventState.invasionTargetKills}`
                      : 'Sakin'}{' '}
                  · Krater: {snapshot.worldEventState.meteorSites.length}/3
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v350-start-blood-moon"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_START_BLOOD_MOON' });
                  }}
                  className="w-full cursor-pointer border border-[#e11d48] bg-[#3b0b18] px-2.5 py-1.5 text-[11px] font-bold text-[#ffe4e6] transition-colors hover:bg-[#571124]"
                >
                  🩸 Kanlı Ay Başlat
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v350-start-invasion"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_START_ELEMENTAL_INVASION' });
                  }}
                  className="w-full cursor-pointer border border-[#a855f7] bg-[#2a1247] px-2.5 py-1.5 text-[11px] font-bold text-[#f3e8ff] transition-colors hover:bg-[#3d1c66]"
                >
                  ⚔ Element İstilası Başlat
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-v350-drop-meteor"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_DROP_SAFE_METEOR' });
                  }}
                  className="w-full cursor-pointer border border-[#f97316] bg-[#3a1707] px-2.5 py-1.5 text-[11px] font-bold text-[#ffedd5] transition-colors hover:bg-[#57240c]"
                >
                  ☄ Güvenli Göktaşı Düşür
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-v350-end-event"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_END_V350_EVENT' });
                    }}
                    className="w-full cursor-pointer border border-[#475569] bg-[#1e293b] px-2 py-1 text-[10.5px] font-bold text-[#e2e8f0] transition-colors hover:bg-[#334155]"
                  >
                    Olayı Sonlandır
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-v350-give-event-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V350_EVENT_KIT' });
                    }}
                    className="w-full cursor-pointer border border-[#f59e0b] bg-[#332208] px-2 py-1 text-[10.5px] font-bold text-[#fde68a] transition-colors hover:bg-[#4d340d]"
                  >
                    Olay &amp; Göktaşı Kiti
                  </button>
                </div>
              </div>
            </section>

            {/* v3.4.2 Complete 3/3 Armor Sets & Tutorial Controls */}
            <section
              data-testid="devtools-v342-section"
              aria-labelledby="devtools-v342-heading"
              className="border border-[#0284c7] bg-[#0b1b30] p-2.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <h3
                  id="devtools-v342-heading"
                  className="text-[11px] font-bold tracking-wider text-[#7dd3fc] uppercase"
                >
                  🛡️ Zırh Setleri &amp; Eğitim (v3.4.2)
                </h3>
                <span className="font-mono text-[10px] text-[#fde68a]">
                  Eğitim: {snapshot.tutorial.status}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-v342-armor-sets-kit"
                  onClick={handleGiveV342ArmorSetsKit}
                  className="w-full cursor-pointer border border-[#38bdf8] bg-[#0f2f4d] px-2.5 py-1.5 text-[11px] font-bold text-[#e0f2fe] transition-colors hover:bg-[#17446e]"
                >
                  🛡️ Eksiksiz 3/3 Zırh Seti Test Kiti Ver (Buzul + Fırtına + Kül Tahtı)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-reset-tutorial"
                  onClick={handleResetTutorial}
                  className="w-full cursor-pointer border border-[#f59e0b]/80 bg-[#2d1e08] px-2.5 py-1 text-[10.5px] font-bold text-[#fde68a] transition-colors hover:bg-[#422b0c]"
                >
                  🎓 Eğitimi Sıfırla &amp; Başlat
                </button>
              </div>
            </section>

            {/* Live Telemetry */}
            <section aria-labelledby="devtools-telemetry-heading">
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-telemetry-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Canlı Telemetri
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-[#7e95b8]">
                  Throttled ≤ 4 Hz
                </span>
              </div>

              <div
                data-testid="devtools-telemetry"
                className="grid grid-cols-2 gap-1.5 font-mono text-xs tabular-nums"
              >
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">FPS</div>
                  <div data-testid="telemetry-fps" className="text-sm font-bold text-[#f2b749]">
                    {snapshot.fps}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Kare Süresi</div>
                  <div className="text-sm font-bold text-[#e7eef8]">
                    {snapshot.frameTimeMs.toFixed(1)} ms
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Oyuncu (X / Y)</div>
                  <div className="text-xs font-semibold text-[#e7eef8]">
                    {snapshot.playerX} / {snapshot.playerY}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Karo</div>
                  <div className="text-xs font-semibold text-[#e7eef8]">
                    {snapshot.tileX}, {snapshot.tileY}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">UISnapshot Hızı</div>
                  <div className="text-xs font-semibold text-[#6ee7b7]">
                    {snapshot.snapshotRateHz.toFixed(1)} Hz
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Kamera Zoom</div>
                  <div data-testid="telemetry-zoom" className="text-xs font-semibold text-[#e7eef8]">
                    {snapshot.cameraZoom.toFixed(2)}x
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Işık Hesabı</div>
                  <div data-testid="telemetry-lighting-ms" className="text-xs font-semibold text-[#fde68a]">
                    {snapshot.lightingTimeMs.toFixed(1)} ms
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-1 text-[10px] text-[#8da3c4]">
                    <span>Biyom</span>
                    <span
                      className="font-semibold"
                      style={{ color: activeElementDef?.accentHex ?? '#e7eef8' }}
                    >
                      {activeElementDef?.name ?? snapshot.dominantElement}
                    </span>
                  </div>
                  <div
                    data-testid="telemetry-biome"
                    className="truncate text-[11px] font-semibold text-[#e7eef8]"
                  >
                    {activeBiomeDef.name}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Yerel Işık</div>
                  <div
                    data-testid="telemetry-local-lighting-ms"
                    className="text-xs font-semibold text-[#93c5fd]"
                  >
                    {snapshot.lastLocalLightingMs.toFixed(2)} ms
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Değişen Blok</div>
                  <div
                    data-testid="telemetry-modified-blocks"
                    className="text-xs font-semibold text-[#6ee7b7]"
                  >
                    {snapshot.modifiedBlocksCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Düşen Eşya</div>
                  <div
                    data-testid="telemetry-dropped-items"
                    className="text-xs font-bold text-[#fde68a]"
                  >
                    {snapshot.activeDroppedItems} / {snapshot.droppedItemPoolCapacity}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Mermi Havuzu</div>
                  <div
                    data-testid="telemetry-projectiles"
                    className="text-xs font-bold text-[#c084fc]"
                  >
                    {snapshot.activeProjectiles} / {snapshot.projectilePoolCapacity}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Minyon Havuzu</div>
                  <div
                    data-testid="telemetry-minions"
                    className="text-xs font-bold text-[#d8b4fe]"
                  >
                    {snapshot.activeMinions} / {snapshot.minionPoolCapacity}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Değişen Chunk</div>
                  <div
                    data-testid="telemetry-modified-chunks"
                    className="text-xs font-bold text-[#6ee7b7]"
                  >
                    {snapshot.modifiedChunksCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Kayıt Boyutu</div>
                  <div
                    data-testid="telemetry-save-size"
                    className="text-xs font-bold text-[#93c5fd]"
                  >
                    {snapshot.lastSaveSizeKB.toFixed(1)} KB
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Düşman</div>
                  <div
                    data-testid="telemetry-enemies"
                    className="text-xs font-bold text-[#fca5a5]"
                  >
                    {snapshot.activeEnemies} / {snapshot.maxActiveEnemies}{' '}
                    <span className="font-normal text-[10px] text-[#8da3c4]">
                      (Havuz {snapshot.enemyPoolCapacity} · Elit {snapshot.activeEliteEnemies}/1)
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Güvenli Alan &amp; Doğma</div>
                  <div
                    data-testid="telemetry-spawn-mode"
                    className={`text-xs font-bold ${
                      snapshot.inSafeZone ? 'text-[#6ee7b7]' : snapshot.spawnMode === 'night' ? 'text-[#93c5fd]' : 'text-[#fde68a]'
                    }`}
                  >
                    Güvenli Alan: {snapshot.inSafeZone ? 'Evet' : 'Hayır'}{' '}
                    <span className="font-normal text-[10px] text-[#9cb3d4]">
                      · {snapshot.spawnCooldownSec.toFixed(1)}s
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Boss</div>
                  <div
                    data-testid="telemetry-active-boss"
                    className={`truncate text-[11px] font-bold ${
                      snapshot.activeBossName ? 'text-[#bef264]' : 'text-[#8da3c4]'
                    }`}
                  >
                    {snapshot.activeBossName
                      ? `${snapshot.activeBossName} (Aşama ${snapshot.activeBossPhase})`
                      : 'Yok'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Yenilen Boss</div>
                  <div
                    data-testid="telemetry-defeated-bosses"
                    className="text-xs font-bold text-[#fde68a]"
                  >
                    {Math.max(snapshot.defeatedBossCount, bossState.defeatedBossIds.length)}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Ana Hikâye / Endgame</div>
                  <div
                    data-testid="telemetry-endgame-status"
                    className={`text-xs font-bold ${
                      bossState.worldFlags.includes('main_story_completed')
                        ? 'text-[#e879f9]'
                        : 'text-[#9fb2cf]'
                    }`}
                  >
                    {bossState.worldFlags.includes('main_story_completed')
                      ? 'Tamamlandı (Endgame)'
                      : 'Devam Ediyor'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Harita Keşif</div>
                  <div
                    data-testid="telemetry-explored-percent"
                    className="text-xs font-bold text-[#f2b749]"
                  >
                    %{exploration.exploredPercent.toFixed(1)}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Keşfedilen Biyom</div>
                  <div
                    data-testid="telemetry-biomes-discovered"
                    className="text-xs font-bold text-[#6ee7b7]"
                  >
                    {exploration.discoveredBiomes.length} / 7
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Yol Taşı</div>
                  <div
                    data-testid="telemetry-waystones-count"
                    className="text-xs font-bold text-[#7dd3fc]"
                  >
                    {exploration.waystones.length}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Harita İşareti</div>
                  <div
                    data-testid="telemetry-pins-count"
                    className="text-xs font-bold text-[#e7eef8]"
                  >
                    {exploration.pins.length}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Keşfedilen Zindan</div>
                  <div
                    data-testid="telemetry-dungeons-discovered"
                    className="text-xs font-bold text-[#c084fc]"
                  >
                    {dungeons.discoveredCount} / {dungeons.structures.length || 5}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Bulmaca / Muhafız</div>
                  <div
                    data-testid="telemetry-dungeons-progress"
                    className="text-xs font-bold text-[#4ade80]"
                  >
                    {dungeons.solvedPuzzleCount}/5 · {dungeons.defeatedGuardianCount}/5
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">NPCPool</div>
                  <div
                    data-testid="telemetry-npcs-pool"
                    className="text-xs font-bold text-[#fde68a]"
                  >
                    {snapshot.activeNpcs} / {snapshot.npcPoolCapacity}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Yerleşim</div>
                  <div
                    data-testid="telemetry-settlement"
                    className="truncate text-[11px] font-bold text-[#6ee7b7]"
                  >
                    {npcs.housedCount}/{npcs.totalNpcCount} · {npcs.houses.length} Ev ·{' '}
                    {npcs.settlementTierLabel}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Sıvı</div>
                  <div
                    data-testid="telemetry-liquid-queue"
                    className="text-xs font-bold text-[#38bdf8]"
                  >
                    {snapshot.activeLiquidQueueSize} karo
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Nefes %</div>
                  <div
                    data-testid="telemetry-breath-percent"
                    className={`text-xs font-bold ${
                      snapshot.isSubmerged ? 'text-[#38bdf8]' : 'text-[#a5f3fc]'
                    }`}
                  >
                    %{snapshot.breathPercent}{snapshot.isSubmerged ? ' (Su Altı)' : ''}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Görevler</div>
                  <div
                    data-testid="telemetry-quests"
                    className="text-xs font-bold text-[#c4b5fd]"
                  >
                    Aktif {quests.activeCount} · Biten {quests.completedCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Gezgin Tüccar</div>
                  <div
                    data-testid="telemetry-traveling-merchant"
                    className={`text-xs font-bold ${
                      worldEvents.travelingMerchant.active
                        ? 'text-[#d8b4fe]'
                        : 'text-[#8da3c4]'
                    }`}
                  >
                    {worldEvents.travelingMerchant.active ? 'Yerleşimde ✓' : 'Yok'}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8da3c4]">Aktif Dünya Olayı</span>
                    <span
                      data-testid="telemetry-major-event"
                      className={`text-[11px] font-bold ${
                        snapshot.activeMajorEventName ? 'text-[#f97316]' : 'text-[#8da3c4]'
                      }`}
                    >
                      {snapshot.activeMajorEventName ?? 'Yok'}
                      {worldEvents.totalMeteorImpacts > 0
                        ? ` · ☄ ${worldEvents.totalMeteorImpacts}`
                        : ''}
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Tarım (Ekili/Olgun/Sulu)</div>
                  <div
                    data-testid="telemetry-crops"
                    className="text-xs font-bold text-[#4ade80]"
                  >
                    {lifeSystems.plantedCropCount} / {lifeSystems.matureCropCount} /{' '}
                    {lifeSystems.wateredCropCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Yatak Doğuş</div>
                  <div
                    data-testid="telemetry-respawn-tile"
                    className="text-xs font-bold text-[#fde68a]"
                  >
                    {lifeSystems.respawnTile
                      ? `(${lifeSystems.respawnTile.x}, ${lifeSystems.respawnTile.y})`
                      : 'Başlangıç'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Meslek (Çif / Aşç)</div>
                  <div
                    data-testid="telemetry-professions"
                    className="truncate text-[11px] font-bold text-[#fb923c]"
                  >
                    Ç: Lv{lifeSystems.masteries.farming.level} ({lifeSystems.masteries.farming.xp}) ·
                    A: Lv{lifeSystems.masteries.cooking.level} ({lifeSystems.masteries.cooking.xp})
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Yemek</div>
                  <div
                    data-testid="telemetry-active-meal"
                    className="truncate text-[11px] font-bold text-[#fbbf24]"
                  >
                    {lifeSystems.activeMealBuff
                      ? `${lifeSystems.activeMealBuff.name} (${Math.ceil(lifeSystems.activeMealBuff.remainingMs / 1000)}s)`
                      : 'Yok'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Hayvan Havuzu</div>
                  <div
                    data-testid="telemetry-animals-pool"
                    className="text-xs font-bold text-[#fde047]"
                  >
                    {snapshot.activeAnimals} / {snapshot.animalPoolCapacity}
                    {lifeSystems.readyProductCount > 0
                      ? ` · Hazır ${lifeSystems.readyProductCount}`
                      : ''}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Meslek (Bal / Hay)</div>
                  <div
                    data-testid="telemetry-professions-72"
                    className="truncate text-[11px] font-bold text-[#38bdf8]"
                  >
                    B: Lv{lifeSystems.masteries.fishing.level} ({lifeSystems.masteries.fishing.xp}) ·
                    H: Lv{lifeSystems.masteries.husbandry.level} ({lifeSystems.masteries.husbandry.xp})
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Koleksiyon</div>
                  <div
                    data-testid="telemetry-collection-percent"
                    className="truncate text-[11px] font-bold text-[#e879f9]"
                  >
                    %{collection.overallPercent} ({collection.totalDiscovered}/{collection.totalEntries})
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Sergi Standı</div>
                  <div
                    data-testid="telemetry-pedestals"
                    className="truncate text-[11px] font-bold text-[#fde68a]"
                  >
                    {collection.occupiedPedestalCount} / {collection.pedestalCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Yenilen Yankı</div>
                  <div
                    data-testid="telemetry-echo-bosses"
                    className="truncate text-[11px] font-bold text-[#c084fc]"
                  >
                    {snapshot.defeatedEchoCount} / 4
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Unvan</div>
                  <div
                    data-testid="telemetry-active-title"
                    className="truncate text-[11px] font-bold text-[#f5d0fe]"
                  >
                    {collection.activeTitleName ?? 'Yok'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Parçacık Havuzu</div>
                  <div
                    data-testid="telemetry-particles"
                    className="text-xs font-bold text-[#7dd3fc]"
                  >
                    {snapshot.activeParticles} / {snapshot.particlePoolCapacity}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Ses Motoru</div>
                  <div
                    data-testid="telemetry-audio-status"
                    className={`text-xs font-bold ${
                      snapshot.audioStatus === 'ready'
                        ? 'text-[#6ee7b7]'
                        : snapshot.audioStatus === 'muted'
                          ? 'text-[#fca5a5]'
                          : 'text-[#fde68a]'
                    }`}
                  >
                    {AUDIO_STATUS_LABELS[snapshot.audioStatus]}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8da3c4]">Müzik / Ortam</span>
                    <span
                      data-testid="telemetry-audio-tracks"
                      className="truncate text-[11px] font-semibold text-[#bae6fd]"
                    >
                      {MUSIC_TRACK_LABELS[snapshot.activeMusicTrack]} ·{' '}
                      {AMBIENT_TRACK_LABELS[snapshot.activeAmbientTrack]}
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Açık Büyü</div>
                  <div
                    data-testid="telemetry-unlocked-spells"
                    className="text-xs font-bold text-[#7dd3fc]"
                  >
                    {snapshot.unlockedSpellCount} / 24
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Element Kombo</div>
                  <div
                    data-testid="telemetry-element-reactions"
                    className="text-xs font-bold text-[#fb923c]"
                  >
                    {snapshot.totalElementReactions}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8da3c4]">Savaş VFX Havuzu (v1.8.0)</span>
                    <span
                      data-testid="telemetry-combat-vfx"
                      className="text-xs font-bold text-[#fde047]"
                    >
                      {snapshot.activeCombatVfx} / {snapshot.combatVfxPoolCapacity}
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Döşeli Kablo</div>
                  <div
                    data-testid="telemetry-wired-tiles"
                    className="text-xs font-bold text-[#fb923c]"
                  >
                    {snapshot.wiredTileCount}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Zamanlayıcı</div>
                  <div
                    data-testid="telemetry-active-timers"
                    className="text-xs font-bold text-[#38bdf8]"
                  >
                    {snapshot.activeTimerCount}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#8da3c4]">Hava Durumu (v1.7.0)</span>
                    <span
                      data-testid="telemetry-weather"
                      className="truncate text-[11px] font-bold text-[#7dd3fc]"
                    >
                      {WEATHER_METADATA[snapshot.effectiveWeather].icon}{' '}
                      {WEATHER_METADATA[snapshot.effectiveWeather].label}
                      {snapshot.naturalWeather !== snapshot.effectiveWeather
                        ? ` (Doğal: ${WEATHER_METADATA[snapshot.naturalWeather].label})`
                        : ''}
                    </span>
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Oyuncu Anim.</div>
                  <div
                    data-testid="telemetry-player-anim"
                    className="truncate font-mono text-[11px] font-bold text-[#fde68a]"
                  >
                    {snapshot.playerAnimFrame}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Paralaks Biyom</div>
                  <div
                    data-testid="telemetry-parallax-biomes"
                    className="truncate font-mono text-[10.5px] font-bold text-[#6ee7b7]"
                  >
                    {snapshot.parallaxBiomeSummary}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[#8da3c4]">Kalıcı Depolama (Persist)</span>
                    <span
                      data-testid="telemetry-persist-status"
                      className="text-[11px] font-semibold text-[#e7eef8]"
                    >
                      {PERSIST_STATUS_LABELS[snapshot.storagePersistStatus]}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* v1.7.0 Görsel & Hava Durumu */}
            <section
              aria-labelledby="devtools-v170-heading"
              data-testid="devtools-v170-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-v170-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#7dd3fc]"
                >
                  Görsel &amp; Hava Durumu (v1.7.0)
                </h3>
                <span className="font-mono text-[10px] text-[#9fb2cf]">
                  {WEATHER_METADATA[snapshot.effectiveWeather].icon}{' '}
                  {WEATHER_METADATA[snapshot.effectiveWeather].label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_WEATHER_TYPES.map((wType: WeatherType) => {
                  const meta = WEATHER_METADATA[wType];
                  const active = snapshot.naturalWeather === wType;
                  return (
                    <button
                      key={wType}
                      type="button"
                      tabIndex={-1}
                      data-testid={`dev-weather-${wType}`}
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', {
                          type: 'DEV_SET_WEATHER',
                          weather: wType,
                        });
                      }}
                      className={`cursor-pointer border px-2 py-1.5 text-[10.5px] font-bold transition-colors ${
                        active
                          ? 'border-[#38bdf8] bg-[#103452] text-white'
                          : 'border-[#2c4060] bg-[#131f35] text-[#cbd5e1] hover:border-[#7dd3fc] hover:text-white'
                      }`}
                    >
                      {meta.icon} {meta.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Phase 8.3 v1.0 Audio & Pooled Particles */}
            <section
              aria-labelledby="devtools-phase83-heading"
              data-testid="devtools-phase83-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-phase83-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#38bdf8]"
                >
                  Ses &amp; Parçacıklar (Faz 8.3 · v1.0)
                </h3>
                <span className="font-mono text-[10px] text-[#7dd3fc]">
                  {snapshot.activeParticles}/{snapshot.particlePoolCapacity} · {AUDIO_STATUS_LABELS[snapshot.audioStatus]}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-test-sfx-btn"
                  onClick={handleTestSfx}
                  className="cursor-pointer border border-[#38bdf8] bg-[#0e263b] px-2 py-1.5 text-[10.5px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                >
                  SFX Test
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-test-particles-btn"
                  onClick={handleTestParticles}
                  className="cursor-pointer border border-[#f2b749] bg-[#2a200d] px-2 py-1.5 text-[10.5px] font-bold text-[#fde68a] hover:border-[#fde047] hover:text-white"
                >
                  Parçacık Test
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-saplings-axe-btn"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_SAPLINGS_AND_AXE' });
                  }}
                  className="cursor-pointer border border-[#4ade80] bg-[#0f291c] px-2 py-1.5 text-[10px] font-bold text-[#bbf7d0] hover:border-[#86efac] hover:text-white"
                >
                  Yakına Fidan &amp; Balta Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-grow-saplings-btn"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GROW_ALL_SAPLINGS' });
                  }}
                  className="cursor-pointer border border-[#22c55e] bg-[#0d2417] px-2 py-1.5 text-[10px] font-bold text-[#86efac] hover:border-[#4ade80] hover:text-white"
                >
                  Tüm Fidanları Büyüt (Test)
                </button>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2" data-testid="devtools-v220-section">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#38bdf8]">
                    💧 Ölçek &amp; Sıvı (v2.3.1)
                  </span>
                  <span
                    data-testid="dev-v220-telemetry"
                    className="font-mono text-[9.5px] text-[#bae6fd]"
                  >
                    14×40 · Zoom {snapshot.cameraZoom.toFixed(2)}x · Kuyruk {snapshot.activeLiquidQueueSize}
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-create-stepped-pool"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_CREATE_STEPPED_LIQUID_POOL' });
                  }}
                  className="w-full cursor-pointer border border-[#0ea5e9] bg-[#0c263b] px-2 py-1.5 text-[10px] font-bold text-[#e0f2fe] hover:border-[#38bdf8] hover:text-white"
                >
                  💧 Örnek Basamaklı Havuz Oluştur (Sıvı Testi)
                </button>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2" data-testid="devtools-v210-section">
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v270-section">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#38bdf8]">
                      ⚒ Aksesuar &amp; Birleştirme (v2.7.0)
                    </span>
                    <span className="font-mono text-[9.5px] font-bold text-[#bae6fd]">
                      4 Esnek Yuva
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-accessory-kit"
                    onClick={handleGiveAccessoryKit}
                    className="w-full cursor-pointer border border-[#38bdf8] bg-[#0a253b] px-2 py-1.5 text-[10px] font-bold text-[#e0f2fe] hover:border-[#7dd3fc] hover:text-white"
                  >
                    ⚒ Birleştirme Tezgâhı + 10 Temel Aksesuar Kiti Ver
                  </button>
                  <div
                    data-testid="dev-active-accessory-abilities"
                    className="mt-1.5 border border-[#24344f] bg-[#0a1324] px-2 py-1 font-mono text-[9.5px] leading-snug text-[#93c5fd]"
                  >
                    {formatActiveAccessorySummary(snapshot.accessoryAbilities)}
                  </div>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v320-section">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#e9d5ff]">
                      📖 Kadim Kodeks (v3.2.0)
                    </span>
                    <span className="font-mono text-[9.5px] font-bold text-[#c4b5fd]">
                      {collection.discoveredItemIds.length} Eşya · Bestiary
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-v320-apply-codex-progress"
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', { type: 'DEV_APPLY_CODEX_TEST_PROGRESS' });
                      }}
                      className="w-full cursor-pointer border border-[#c084fc] bg-[#291246] px-2 py-1.5 text-[10px] font-bold text-[#f5d0fe] hover:border-[#e879f9] hover:text-white"
                    >
                      📖 Kodeks Test İlerlemesi Uygula (Örnek Keşifler + 5× Slime + 1× Kök Muhafızı)
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-v370-unlock-all-codex"
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ALL_CODEX' });
                      }}
                      className="w-full cursor-pointer border border-[#f59e0b] bg-[#33200a] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fbbf24] hover:text-white"
                    >
                      📖 Kodeksin Tamamını Aç (Tüm Eşya, Biyom &amp; Bestiary)
                    </button>
                  </div>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v310-section">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#6ee7b7]">
                      ✨ Atmosfer &amp; Yaratık (v3.1.0)
                    </span>
                    <span className="font-mono text-[9.5px] font-bold text-[#94a3b8]">
                      39 Düşman · 6 Hayvan · 14 Boss
                    </span>
                  </div>
                  <div
                    data-testid="dev-v310-ambient-telemetry"
                    className="mb-1.5 flex items-center justify-between gap-2 border border-[#24344f] bg-[#0a1324] px-2 py-1 font-mono text-[9.5px]"
                  >
                    <span
                      className={
                        snapshot.ambientAtmosphereActive
                          ? 'font-bold text-[#6ee7b7]'
                          : 'font-bold text-[#f87171]'
                      }
                    >
                      Ortam Parçacığı: {snapshot.ambientAtmosphereActive ? 'Aktif' : 'Kapalı'}
                    </span>
                    <span className="font-bold tabular-nums text-[#fde68a]">
                      Parçacık Bütçesi: {snapshot.activeParticles} / {snapshot.particlePoolCapacity}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-v310-night-fireflies"
                      onClick={handleSetNightFireflyTest}
                      className="w-full cursor-pointer border border-[#a855f7] bg-[#1e1238] px-2 py-1.5 text-[10px] font-bold text-[#f3e8ff] hover:border-[#c084fc] hover:text-white"
                    >
                      🌙 Geceye Geç (Ateşböceği Testi)
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-v310-spawn-showcase"
                      onClick={handleSpawnShowcaseCreatures}
                      className="w-full cursor-pointer border border-[#10b981] bg-[#0b2a22] px-2 py-1.5 text-[10px] font-bold text-[#d1fae5] hover:border-[#34d399] hover:text-white"
                    >
                      🐾 Yakına Örnek Yaratıklar Doğur (Slime / Yarasa / Golem)
                    </button>
                  </div>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v302-section">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#fde68a]">
                      ⚒️ Çok-Karolu İstasyon &amp; NPC (v3.0.2)
                    </span>
                    <span className="truncate font-mono text-[9.5px] font-bold text-[#fcd34d]">
                      2×1 / 2×2 / 3×2 · 8 NPC 28×44
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-station-showcase-kit"
                    onClick={handleGiveStationShowcaseKit}
                    className="w-full cursor-pointer border border-[#f59e0b] bg-[#2a1c0b] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fbbf24] hover:text-white"
                  >
                    ⚒️ Çok-Karolu İstasyon Kiti Ver (2×1 · 2×2 · 3×2)
                  </button>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v301-section">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#93c5fd]">
                      🛡️ Kahraman &amp; Zırh Anatomisi (v3.0.1)
                    </span>
                    <span
                      data-testid="dev-v301-armor-telemetry"
                      className="truncate font-mono text-[9.5px] font-bold text-[#bfdbfe]"
                    >
                      28×44 · Miğfer: {settings.hideHelmet ? 'Gizli' : 'Görünür'}
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-armor-showcase-kit"
                    onClick={handleGiveArmorShowcaseKit}
                    className="w-full cursor-pointer border border-[#60a5fa] bg-[#0e233e] px-2 py-1.5 text-[10px] font-bold text-[#e0f2fe] hover:border-[#93c5fd] hover:text-white"
                  >
                    🛡️ Zırh Setleri Test Kiti Ver
                  </button>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v300-section">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#d8b4fe]">
                      🪄 Asa &amp; Grimoire (v3.0.0)
                    </span>
                    <span
                      data-testid="dev-v300-magic-gear-telemetry"
                      className="truncate font-mono text-[9.5px] font-bold text-[#c4b5fd]"
                    >
                      {combat.activeCatalyst
                        ? `Katalizör: ${combat.activeCatalyst.itemName}`
                        : combat.activeGrimoire
                          ? `Grimoire: ${combat.activeGrimoire.boundSpellName}`
                          : 'Katalizör/Kitap Yok'}
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-magic-gear-kit"
                    onClick={handleGiveMagicGearKit}
                    className="w-full cursor-pointer border border-[#a855f7] bg-[#22103b] px-2 py-1.5 text-[10px] font-bold text-[#f3e8ff] hover:border-[#c084fc] hover:text-white"
                  >
                    🪄 Asa &amp; Büyü Kitabı Test Kiti Ver
                  </button>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v290-section">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#fbbf24]">
                      ⚒ Kalite &amp; Saflık (v2.9.0)
                    </span>
                    <span
                      data-testid="dev-v290-blacksmith-telemetry"
                      className="font-mono text-[9.5px] font-bold text-[#fde68a]"
                    >
                      Demircilik Sv.{lifeSystems.masteries?.blacksmithing?.level ?? 1} (XP{' '}
                      {lifeSystems.masteries?.blacksmithing?.xp ?? 0}/
                      {lifeSystems.masteries?.blacksmithing?.xpToNextLevel ?? 50})
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-quality-purity-kit"
                    onClick={handleGiveQualityPurityKit}
                    className="w-full cursor-pointer border border-[#f59e0b] bg-[#2e1c07] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fbbf24] hover:text-white"
                  >
                    ✦ Saflık Külçe &amp; Mücevher Test Kiti Ver
                  </button>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v260-section">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#facc15]">
                      ⛏ İlerleme, Maden &amp; Zindan (v2.9.0)
                    </span>
                    <span
                      data-testid="dev-v260-version-telemetry"
                      className="font-mono text-[9.5px] font-bold text-[#fde68a]"
                    >
                      Dünya: v{snapshot.worldGenVersion} · Zindan: v{snapshot.dungeonVersion}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-give-pickaxe-key-kit"
                      onClick={handleGivePickaxeKeyKit}
                      className="w-full cursor-pointer border border-[#f59e0b] bg-[#2e1e09] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fbbf24] hover:text-white"
                    >
                      ⛏ Tüm Kazma Kademeleri + Anahtarları Ver
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-give-biome-wood-kit"
                      onClick={handleGiveBiomeWoodKit}
                      className="w-full cursor-pointer border border-[#22c55e] bg-[#0e2918] px-2 py-1.5 text-[10px] font-bold text-[#dcfce7] hover:border-[#4ade80] hover:text-white"
                    >
                      🌲 4 Biyom Odun/Fidan Kiti Ver
                    </button>
                  </div>
                </div>
                <div className="mb-2 border-b border-[#24344f] pb-2" data-testid="devtools-v250-section">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold tracking-wider text-[#38bdf8]">
                      🌍 Dünya v{snapshot.worldGenVersion} &amp; Mağaralar
                    </span>
                    <span
                      data-testid="dev-world-v250-telemetry"
                      className="font-mono text-[9.5px] text-[#bae6fd]"
                    >
                      v{snapshot.worldGenVersion} · Kulübe {snapshot.undergroundCabinCount}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="dev-tp-nearest-cabin"
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', { type: 'DEV_TELEPORT_NEAREST_CABIN' });
                      }}
                      className="w-full cursor-pointer border border-[#f59e0b] bg-[#2c1d0b] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fbbf24] hover:text-white"
                    >
                      🏚️ En Yakın Yer Altı Kulübesine Işınlan
                    </button>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-tp-fire-surface"
                        onClick={(event) => {
                          event.currentTarget.blur();
                          eventBus.emit('world:teleport', { target: 'fire_volcanic' });
                        }}
                        className="cursor-pointer border border-[#ea580c] bg-[#2a120a] px-2 py-1 text-[10px] font-bold text-[#fed7aa] hover:border-[#fb923c] hover:text-white"
                      >
                        🔥 Ateş Yüzeyi
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-tp-frost-surface"
                        onClick={(event) => {
                          event.currentTarget.blur();
                          eventBus.emit('world:teleport', { target: 'frost_glacier' });
                        }}
                        className="cursor-pointer border border-[#0284c7] bg-[#0b1f33] px-2 py-1 text-[10px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                      >
                        ❄️ Buzul Yüzeyi
                      </button>
                    </div>
                  </div>
                </div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#c084fc]">
                    🏰 Zindan &amp; Aletler (v2.1.0)
                  </span>
                  <span
                    data-testid="dev-dungeon-v210-telemetry"
                    className="font-mono text-[9.5px] text-[#e9d5ff]"
                  >
                    v{snapshot.dungeonVersion} · Bulmaca {snapshot.solvedDungeonPuzzleCount} · Temiz {snapshot.clearedDungeonCount}
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-nearest-dungeon"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_TELEPORT_NEAREST_DUNGEON' });
                  }}
                  className="w-full cursor-pointer border border-[#a855f7] bg-[#2a123d] px-2 py-1.5 text-[10px] font-bold text-[#f3e8ff] hover:border-[#c084fc] hover:text-white"
                >
                  🏰 En Yakın Zindan Girişine Işınlan
                </button>
                {snapshot.activeDungeonAmbush && (
                  <div className="mt-1 border border-[#ef4444]/60 bg-[#2a0f14] px-2 py-1 font-mono text-[9.5px] text-[#fecaca]">
                    ⚔️ Aktif Pusu: Dalga {snapshot.activeDungeonAmbush.wave}/2 · Kalan:{' '}
                    {snapshot.activeDungeonAmbush.remainingEnemies}
                  </div>
                )}
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2" data-testid="devtools-v200-section">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#fbbf24]">
                    💎 Mücevher &amp; Kadim Ocak (v2.0.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#fde68a]">
                    Soket +1..+5
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-v200-kit"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V200_KIT' });
                  }}
                  className="w-full cursor-pointer border border-[#fbbf24] bg-[#36220a] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fde047] hover:text-white"
                >
                  💎 Mücevher Tezgâhı + Kadim Ocak + 6 Mücevher Kiti Ver
                </button>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2" data-testid="devtools-v190-section">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#fb923c]">
                    ⚙️ Mekanik &amp; Devre (v1.9.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#fed7aa]">
                    Kablo {snapshot.wiredTileCount} · Zamanlayıcı {snapshot.activeTimerCount}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v190-mech-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V190_MECH_KIT' });
                    }}
                    className="cursor-pointer border border-[#fb923c] bg-[#361b08] px-2 py-1.5 text-[10px] font-bold text-[#fed7aa] hover:border-[#fdba74] hover:text-white"
                  >
                    ⚙️ Mekanik Devre Kiti Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-wire-view-toggle"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'WIRE_VIEW_TOGGLE' });
                    }}
                    className={`cursor-pointer border px-2 py-1.5 text-[10px] font-bold transition-colors ${
                      snapshot.wireViewEnabled
                        ? 'border-[#38bdf8] bg-[#0e3454] text-white'
                        : 'border-[#334666] bg-[#131f35] text-[#cbd5e1] hover:border-[#fb923c] hover:text-white'
                    }`}
                  >
                    ⚡ Kablo Görünümü: {snapshot.wireViewEnabled ? 'Açık' : 'Kapalı'}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-build-sample-circuit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_BUILD_SAMPLE_CIRCUIT' });
                    }}
                    className="col-span-2 cursor-pointer border border-[#f59e0b] bg-[#2e2007] px-2 py-1.5 text-[10px] font-bold text-[#fef3c7] hover:border-[#fde047] hover:text-white"
                  >
                    🔌 Örnek Otomatik Devre Kur (Test)
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2" data-testid="devtools-v180-section">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#facc15]">
                    ⚡ 6. Element: Yıldırım, Titan &amp; VFX (v1.8.1)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#fef08a]">
                    VFX {snapshot.activeCombatVfx}/{snapshot.combatVfxPoolCapacity} · Büyü {snapshot.unlockedSpellCount}/24
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-teleport-storm-peaks"
                    onClick={(event) => handleTeleportBiome('storm_peaks', event)}
                    className="cursor-pointer border border-[#facc15] bg-[#2e2408] px-2 py-1.5 text-[10px] font-bold text-[#fef08a] hover:border-[#fde047] hover:text-white"
                  >
                    ⚡ Fırtına Zirvelerine Işınlan
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-teleport-storm-spire"
                    onClick={(event) => handleTeleportBiome('storm_spire', event)}
                    className="cursor-pointer border border-[#eab308] bg-[#261e06] px-2 py-1.5 text-[10px] font-bold text-[#fde047] hover:border-[#facc15] hover:text-white"
                  >
                    🗼 Fırtına Kulesine Işınlan
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v180-lightning-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V180_LIGHTNING_KIT' });
                    }}
                    className="col-span-2 cursor-pointer border border-[#fde047] bg-[#362908] px-2 py-1.5 text-[10px] font-bold text-[#fef9c3] hover:border-white hover:text-white"
                  >
                    ⚡ Yıldırım Ekipman &amp; Bobin Kiti Ver (v1.8.0)
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-storm-seal"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_STORM_SEAL' });
                    }}
                    className="cursor-pointer border border-[#facc15] bg-[#2e2408] px-2 py-1.5 text-[10px] font-bold text-[#fef08a] hover:border-[#fde047] hover:text-white"
                  >
                    ⚡ Fırtına Mührü Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-lightning-thunderstorm-btn"
                    onClick={(event) => handleTriggerWorldEvent('thunderstorm_event', event)}
                    className="cursor-pointer border border-[#38bdf8] bg-[#172244] px-2 py-1.5 text-[10px] font-bold text-[#fef08a] hover:border-[#facc15] hover:text-white"
                  >
                    ⛈️ Gök Gürültülü Fırtına
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-unlock-all-24-spells"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ALL_SPELLS' });
                    }}
                    className="col-span-2 cursor-pointer border border-[#38bdf8] bg-[#0c2640] px-2 py-1.5 text-[10px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                  >
                    ✦ Tüm 24 Büyüyü Aç (6 Element)
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#38bdf8]">
                    ❄️ 5. Element: Buz (v1.6.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#bae6fd]">
                    Büyü {snapshot.unlockedSpellCount}/24 · Biyom {exploration.discoveredBiomes.length}/7
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-teleport-frost-glacier"
                    onClick={(event) => handleTeleportBiome('frost_glacier', event)}
                    className="cursor-pointer border border-[#38bdf8] bg-[#0a2740] px-2 py-1.5 text-[10px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                  >
                    Buzul Vadisine Işınlan
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-teleport-frost-sanctum"
                    onClick={(event) => handleTeleportBiome('frost_sanctum', event)}
                    className="cursor-pointer border border-[#0284c7] bg-[#092038] px-2 py-1.5 text-[10px] font-bold text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white"
                  >
                    Buzul Sığınağına Işınlan
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v160-frost-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V160_FROST_KIT' });
                    }}
                    className="col-span-2 cursor-pointer border border-[#7dd3fc] bg-[#0d3352] px-2 py-1.5 text-[10px] font-bold text-[#e0f2fe] hover:border-[#bae6fd] hover:text-white"
                  >
                    Buz Ekipman &amp; Tohum Kiti Ver (v1.6.0)
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-frost-seal"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_FROST_SEAL' });
                    }}
                    className="cursor-pointer border border-[#38bdf8] bg-[#0c2d4a] px-2 py-1.5 text-[10px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                  >
                    ❄️ Ayaz Mührü Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-frost-blizzard-btn"
                    onClick={(event) => handleTriggerWorldEvent('blizzard_event', event)}
                    className="cursor-pointer border border-[#0284c7] bg-[#08243d] px-2 py-1.5 text-[10px] font-bold text-[#e0f2fe] hover:border-[#38bdf8] hover:text-white"
                  >
                    ❄️ Tipi Fırtınası
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#f2b749]">
                    Dükkân &amp; Fantastik Hayvan (v1.5.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#a7f3d0]">
                    Raf {snapshot.playerShopListingCount}/6 · Kasa {snapshot.playerShopVaultCopper}B · {snapshot.graphicsQuality}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v150-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V150_KIT' });
                    }}
                    className="cursor-pointer border border-[#f2b749] bg-[#2e200a] px-2 py-1.5 text-[10px] font-bold text-[#fde68a] hover:border-[#facc15] hover:text-white"
                  >
                    Satış Tezgâhı &amp; 4 Fantastik Hayvan Kiti Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-trigger-shop-visit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_TRIGGER_SHOP_VISIT' });
                    }}
                    className="cursor-pointer border border-[#10b981] bg-[#0a2b22] px-2 py-1.5 text-[10px] font-bold text-[#a7f3d0] hover:border-[#34d399] hover:text-white"
                  >
                    Müşteri Ziyareti Tetikle (Test)
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#c084fc]">
                    Sıvı, NPC &amp; Efsun (v1.4.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#38bdf8]">
                    Sıvı {snapshot.activeLiquidQueueSize} · NPC {snapshot.housedNpcCount}/{snapshot.totalNpcCount} ({snapshot.settlementTierLabel})
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v140-kit"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V140_KIT' });
                    }}
                    className="cursor-pointer border border-[#a855f7] bg-[#241038] px-2 py-1.5 text-[10px] font-bold text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                  >
                    Kova + Obsidyen + Efsun Masası Kiti Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-house-all-7-npcs"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_HOUSE_ALL_7_NPCS' });
                    }}
                    className="cursor-pointer border border-[#10b981] bg-[#0a2b22] px-2 py-1.5 text-[10px] font-bold text-[#a7f3d0] hover:border-[#34d399] hover:text-white"
                  >
                    Tüm 7 NPC&apos;yi Örnek Evlerle Yerleştir (Şehir)
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#fb923c]">
                    Savaş &amp; Element (v1.3.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#7dd3fc]">
                    Büyü {snapshot.unlockedSpellCount}/20 · Kombo {snapshot.totalElementReactions}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-v130-weapons"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_V130_WEAPONS' });
                    }}
                    className="cursor-pointer border border-[#f97316] bg-[#33160a] px-2 py-1.5 text-[10px] font-bold text-[#fed7aa] hover:border-[#fb923c] hover:text-white"
                  >
                    6 Yeni Silah Ver
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-unlock-all-spells"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ALL_SPELLS' });
                    }}
                    className="cursor-pointer border border-[#38bdf8] bg-[#0c263b] px-2 py-1.5 text-[10px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                  >
                    Tüm 20 Büyüyü Aç
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-apply-dummy-wet"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      eventBus.emit('UI_COMMAND', { type: 'DEV_APPLY_DUMMY_WET' });
                    }}
                    className="col-span-2 cursor-pointer border border-[#22d3ee] bg-[#0a2936] px-2 py-1.5 text-[10.5px] font-bold text-[#a5f3fc] hover:border-[#67e8f9] hover:text-white"
                  >
                    Kuklaya Islak Uygula (Kombo Testi)
                  </button>
                </div>
              </div>
              <div className="mt-2 border-t border-[#24344f] pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wider text-[#7dd3fc]">
                    Hareket &amp; Cila (v1.2.0)
                  </span>
                  <span className="font-mono text-[9.5px] text-[#94a3b8]">
                    4-Bit Auto-Tile · Hitstop
                  </span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-mobility-kit"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'DEV_GIVE_MOBILITY_KIT' });
                  }}
                  className="w-full cursor-pointer border border-[#38bdf8] bg-[#0c243b] px-2.5 py-1.5 text-[10.5px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                >
                  Platform + Halat + Kanca Kiti Ver (30+30+1)
                </button>
              </div>
            </section>

            {/* Phase 8.2 Ancient Echoes & Collection / Museum */}
            <section
              aria-labelledby="devtools-echo-collection-heading"
              data-testid="devtools-echo-collection-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-echo-collection-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#e879f9]"
                >
                  Yankılar &amp; Koleksiyon (Faz 8.2)
                </h3>
                <span className="font-mono text-[10px] text-[#c084fc]">
                  Yankı: {snapshot.defeatedEchoCount}/4 · %{collection.overallPercent}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-echo-kit"
                  onClick={handleGiveEchoKit}
                  className="cursor-pointer border border-[#a855f7] bg-[#2a1242] px-2.5 py-1.5 text-[11px] font-bold text-[#f5d0fe] hover:border-[#e879f9] hover:text-white"
                >
                  Yankı Rezonatörü &amp; 4 Sergi Standı Ver
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-unlock-ancient-echoes"
                    onClick={handleUnlockAncientEchoes}
                    className="cursor-pointer border border-[#9333ea] bg-[#241038] px-2 py-1.5 text-[10.5px] font-bold text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                  >
                    4 Kadim Yankıyı Aç (Final Bayrağı)
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-give-echo-shards"
                    onClick={handleGiveEchoShards}
                    className="cursor-pointer border border-[#c026d3] bg-[#30103a] px-2 py-1.5 text-[10.5px] font-bold text-[#f5d0fe] hover:border-[#e879f9] hover:text-white"
                  >
                    +10 Yankı Parçası Ver
                  </button>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-add-sample-collection"
                  onClick={handleAddSampleCollection}
                  className="cursor-pointer border border-[#6366f1] bg-[#161c3d] px-2.5 py-1.5 text-[10.5px] font-bold text-[#c7d2fe] hover:border-[#818cf8] hover:text-white"
                >
                  Örnek Koleksiyon Kayıtları Ekle (Test)
                </button>
              </div>
            </section>

            {/* Phase 8.1 Multi-World, Difficulty & Auto-Save */}
            <section
              aria-labelledby="devtools-phase81-heading"
              data-testid="devtools-phase81-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-phase81-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#f2b749]"
                >
                  Dünya &amp; Zorluk (Faz 8.1)
                </h3>
                <span
                  data-testid="dev-difficulty-label"
                  style={{ color: activeDifficultyProfile.badgeColor }}
                  className="font-mono text-[10px] font-bold uppercase"
                >
                  {activeDifficultyProfile.name}
                </span>
              </div>
              <div className="mb-2 grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
                <div className="border border-[#24344f] bg-[#131f35] px-2 py-1.5">
                  <div className="text-[9.5px] text-[#8da3c4]">Dünya Adı</div>
                  <div data-testid="dev-world-name" className="truncate font-bold text-[#f4f7fb]">
                    {snapshot.worldName || 'Kadim Dünya'}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2 py-1.5">
                  <div className="text-[9.5px] text-[#8da3c4]">Slot ID</div>
                  <div data-testid="dev-slot-id" className="truncate font-bold text-[#93c5fd]">
                    {snapshot.slotId || '-'}
                  </div>
                </div>
                <div className="col-span-2 flex items-center justify-between border border-[#24344f] bg-[#131f35] px-2 py-1.5">
                  <span className="text-[9.5px] text-[#8da3c4]">Otomatik Kayıt (30s)</span>
                  <span
                    data-testid="dev-autosave-status"
                    className={`font-bold ${
                      snapshot.autoSave.saving
                        ? 'text-[#fde68a]'
                        : snapshot.autoSave.dirty
                          ? 'text-[#fb923c]'
                          : 'text-[#6ee7b7]'
                    }`}
                  >
                    {snapshot.autoSave.saving
                      ? 'Kaydediliyor...'
                      : snapshot.autoSave.dirty
                        ? `Kirli · Son: ${autoSaveTimeText}`
                        : `Temiz · Son: ${autoSaveTimeText}`}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-autosave-now-btn"
                  onClick={handleAutoSaveNow}
                  className="cursor-pointer border border-[#10b981] bg-[#0e2d24] px-2 py-1.5 text-[10.5px] font-bold text-[#a7f3d0] hover:border-[#34d399] hover:text-white"
                >
                  Otomatik Kaydı Şimdi Tetikle
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-return-menu-btn"
                  onClick={handleReturnToMainMenu}
                  className="cursor-pointer border border-[#3a4f73] bg-[#192640] px-2 py-1.5 text-[10.5px] font-bold text-[#dce6f5] hover:border-[#f2b749] hover:text-white"
                >
                  Ana Menüye Dön
                </button>
              </div>
            </section>

            {/* Phase 7.2 Husbandry & Fishing */}
            <section
              aria-labelledby="devtools-husbandry-fishing-heading"
              data-testid="devtools-husbandry-fishing-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-husbandry-fishing-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#38bdf8]"
                >
                  Hayvancılık &amp; Balıkçılık (Faz 7.2)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  Hayvan: {snapshot.activeAnimals}/{snapshot.animalPoolCapacity}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-husbandry-fishing-kit-btn"
                  onClick={handleGiveHusbandryFishingKit}
                  className="cursor-pointer border border-[#0284c7] bg-[#0c243a] px-2.5 py-1.5 text-[11px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                >
                  Hayvancılık &amp; Balıkçılık Kiti Ver
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-create-test-pond-btn"
                    onClick={handleCreateTestPond}
                    className="cursor-pointer border border-[#0891b2] bg-[#0c2a33] px-2 py-1.5 text-[10.5px] font-bold text-[#a5f3fc] hover:border-[#22d3ee] hover:text-white"
                  >
                    Test Balık Havuzu Oluştur
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-prepare-animal-products-btn"
                    onClick={handlePrepareAnimalProducts}
                    className="cursor-pointer border border-[#ca8a04] bg-[#2f2309] px-2 py-1.5 text-[10.5px] font-bold text-[#fef08a] hover:border-[#facc15] hover:text-white"
                  >
                    Tüm Hayvan Ürünlerini Hazırla (Test)
                  </button>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-force-fishing-bite-btn"
                  onClick={handleForceFishingBite}
                  className="cursor-pointer border border-[#f59e0b] bg-[#362007] px-2.5 py-1.5 text-[10.5px] font-bold text-[#fde68a] hover:border-[#fbbf24] hover:text-white"
                >
                  Oltaya Anında Balık Vurdur (Test)
                </button>
              </div>
            </section>

            {/* Phase 7.1 Farming, Cooking, Bed & Profession Masteries */}
            <section
              aria-labelledby="devtools-life-heading"
              data-testid="devtools-life-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-life-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#4ade80]"
                >
                  Tarım &amp; Yaşam (Faz 7.1)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  Ekili: {lifeSystems.plantedCropCount}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-farming-kit-btn"
                  onClick={handleGiveFarmingKit}
                  className="cursor-pointer border border-[#16a34a] bg-[#0e2e1e] px-2.5 py-1.5 text-[11px] font-bold text-[#bbf7d0] hover:border-[#4ade80] hover:text-white"
                >
                  Tarım Başlangıç Kiti Ver (Çapa, Kova, Tohum, Kamp Ateşi, Yatak)
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-mature-crops-btn"
                    onClick={handleMatureAllCrops}
                    className="cursor-pointer border border-[#d97706] bg-[#30200b] px-2 py-1.5 text-[10.5px] font-bold text-[#fde68a] hover:border-[#fbbf24] hover:text-white"
                  >
                    Tüm Bitkileri Olgunlaştır
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="dev-grant-profession-xp-btn"
                    onClick={handleGrantProfessionXp}
                    className="cursor-pointer border border-[#ea580c] bg-[#33180b] px-2 py-1.5 text-[10.5px] font-bold text-[#fed7aa] hover:border-[#fb923c] hover:text-white"
                  >
                    +100 Çiftçilik/Aşçılık XP
                  </button>
                </div>
              </div>
            </section>

            {/* Phase 6.4 Quest System & 4 World Events */}
            <section
              aria-labelledby="devtools-events-heading"
              data-testid="devtools-events-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-events-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#c4b5fd]"
                >
                  Görev &amp; Olaylar (Faz 6.4)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  Takip: {quests.trackedQuestIds.length}/3
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-meteor"
                  onClick={(e) => handleTriggerWorldEvent('meteor_shower', e)}
                  className="cursor-pointer border border-[#9333ea] bg-[#27123d] px-2 py-1.5 text-[10.5px] font-bold text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                >
                  ☄ Meteor Yağmuru
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-blood-night"
                  onClick={(e) => handleTriggerWorldEvent('blood_night', e)}
                  className="cursor-pointer border border-[#dc2626] bg-[#361115] px-2 py-1.5 text-[10.5px] font-bold text-[#fecaca] hover:border-[#f87171] hover:text-white"
                >
                  🩸 Kanlı Gece
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-storm-fire"
                  onClick={(e) => handleTriggerWorldEvent('elemental_storm', e, 'fire')}
                  className="cursor-pointer border border-[#ea580c] bg-[#36160a] px-2 py-1.5 text-[10px] font-semibold text-[#fdba74] hover:border-[#fb923c] hover:text-white"
                >
                  ⚡ Ateş Fırtınası
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-storm-water"
                  onClick={(e) => handleTriggerWorldEvent('elemental_storm', e, 'water')}
                  className="cursor-pointer border border-[#0284c7] bg-[#0c263b] px-2 py-1.5 text-[10px] font-semibold text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white"
                >
                  ⚡ Su Fırtınası
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-storm-earth"
                  onClick={(e) => handleTriggerWorldEvent('elemental_storm', e, 'earth')}
                  className="cursor-pointer border border-[#65a30d] bg-[#1a2b09] px-2 py-1.5 text-[10px] font-semibold text-[#bef264] hover:border-[#84cc16] hover:text-white"
                >
                  ⚡ Toprak Fırtınası
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-storm-air"
                  onClick={(e) => handleTriggerWorldEvent('elemental_storm', e, 'air')}
                  className="cursor-pointer border border-[#38bdf8] bg-[#10263b] px-2 py-1.5 text-[10px] font-semibold text-[#e0f2fe] hover:border-[#bae6fd] hover:text-white"
                >
                  ⚡ Hava Fırtınası
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-blizzard"
                  onClick={(e) => handleTriggerWorldEvent('blizzard_event', e)}
                  className="col-span-2 cursor-pointer border border-[#38bdf8] bg-[#082f49] px-2 py-1.5 text-[10.5px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                >
                  ❄️ Tipi Fırtınası (v1.6.1)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-thunderstorm"
                  onClick={(e) => handleTriggerWorldEvent('thunderstorm_event', e)}
                  className="col-span-2 cursor-pointer border border-[#facc15] bg-[#1e264a] px-2 py-1.5 text-[10.5px] font-bold text-[#fef08a] hover:border-[#fde047] hover:text-white"
                >
                  ⛈️ Gök Gürültülü Fırtına (v1.8.1)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-traveling-merchant"
                  onClick={(e) => handleTriggerWorldEvent('traveling_merchant', e)}
                  className="col-span-2 cursor-pointer border border-[#a855f7] bg-[#2a1442] px-2 py-1.5 text-[10.5px] font-bold text-[#e9d5ff] hover:border-[#d8b4fe] hover:text-white"
                >
                  🧳 Gezgin Tüccar (Vael) Çağır
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-event-end-all"
                  onClick={handleEndWorldEvents}
                  className="cursor-pointer border border-[#475569] bg-[#172133] px-2 py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#f2b749] hover:text-white"
                >
                  Aktif Olayları Bitir
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-meteor-ore"
                  onClick={handleGiveMeteorOre}
                  className="cursor-pointer border border-[#9333ea] bg-[#221036] px-2 py-1.5 text-[10px] font-bold text-[#d8b4fe] hover:border-[#c084fc] hover:text-white"
                >
                  +10 Meteor Cevheri
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-quests-complete-active"
                  onClick={handleCompleteActiveQuests}
                  className="col-span-2 cursor-pointer border border-[#16a34a] bg-[#0e2a1c] px-2 py-1.5 text-[10.5px] font-bold text-[#86efac] hover:border-[#4ade80] hover:text-white"
                >
                  Aktif Görevleri Tamamla (Ödül Hazır)
                </button>
              </div>
            </section>

            {/* Phase 6.3 Housing Validation, Core NPCs & Economy */}
            <section
              aria-labelledby="devtools-npc-heading"
              data-testid="devtools-npc-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-npc-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#fde68a]"
                >
                  NPC &amp; Konut (Faz 6.3)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  {npcs.settlementTierLabel} · {npcs.housedCount}/3 NPC
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-build-sample-house"
                  onClick={handleBuildSampleHouse}
                  className="col-span-2 cursor-pointer border border-[#16a34a] bg-[#0e2a1c] px-2 py-1.5 text-[10.5px] font-bold text-[#86efac] hover:border-[#4ade80] hover:text-white"
                >
                  Örnek Geçerli Ev İnşa Et (Test)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-house-all-npcs"
                  onClick={handleHouseAllNpcs}
                  className="col-span-2 cursor-pointer border border-[#0284c7] bg-[#0e263d] px-2 py-1.5 text-[10.5px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                >
                  Tüm 3 NPC&apos;yi Eve Yerleştir
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-restock-shops"
                  onClick={handleRestockShops}
                  className="cursor-pointer border border-[#9333ea] bg-[#24133d] px-2 py-1.5 text-[10.5px] font-semibold text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                >
                  Dükkân Stoklarını Yenile
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-1000-copper"
                  onClick={handleGive1000Copper}
                  className="cursor-pointer border border-[#ca8a04] bg-[#2a210c] px-2 py-1.5 text-[10.5px] font-bold text-[#fde047] hover:border-[#facc15] hover:text-white"
                >
                  +1000 Bakır Ver
                </button>
              </div>
            </section>

            {/* Phase 6.2 Procedural Dungeons, Elemental Temples, Traps & Puzzles */}
            <section
              aria-labelledby="devtools-dungeon-heading"
              data-testid="devtools-dungeon-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-dungeon-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#c084fc]"
                >
                  Zindan &amp; Tapınak (v{snapshot.dungeonVersion})
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  Tuzak: {dungeons.activeTrapCount} · Temiz: {snapshot.clearedDungeonCount}
                </span>
              </div>
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-dungeon-ancient_crypt"
                  onClick={(e) => handleTeleportDungeon('ancient_crypt', e)}
                  className="col-span-2 cursor-pointer border border-[#9333ea] bg-[#2a123d] px-2 py-1.5 text-[10.5px] font-bold text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                >
                  Kadim Mahzen&apos;e Işınlan
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-dungeon-fire_temple"
                  onClick={(e) => handleTeleportDungeon('fire_temple', e)}
                  className="cursor-pointer border border-[#ea580c] bg-[#36160a] px-2 py-1.5 text-[10.5px] font-semibold text-[#fdba74] hover:border-[#fb923c] hover:text-white"
                >
                  Ateş Tapınağı
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-dungeon-water_temple"
                  onClick={(e) => handleTeleportDungeon('water_temple', e)}
                  className="cursor-pointer border border-[#0284c7] bg-[#0c263b] px-2 py-1.5 text-[10.5px] font-semibold text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white"
                >
                  Su Tapınağı
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-dungeon-earth_temple"
                  onClick={(e) => handleTeleportDungeon('earth_temple', e)}
                  className="cursor-pointer border border-[#65a30d] bg-[#1a2b09] px-2 py-1.5 text-[10.5px] font-semibold text-[#bef264] hover:border-[#84cc16] hover:text-white"
                >
                  Toprak Tapınağı
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-tp-dungeon-air_temple"
                  onClick={(e) => handleTeleportDungeon('air_temple', e)}
                  className="cursor-pointer border border-[#38bdf8] bg-[#10263b] px-2 py-1.5 text-[10.5px] font-semibold text-[#e0f2fe] hover:border-[#bae6fd] hover:text-white"
                >
                  Hava Tapınağı
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-dungeon-kit"
                  onClick={handleGiveDungeonKit}
                  className="col-span-2 cursor-pointer border border-[#ca8a04] bg-[#2a210c] px-2 py-1.5 text-[10.5px] font-bold text-[#fde68a] hover:border-[#facc15] hover:text-white"
                >
                  +2 Zindan Anahtarı &amp; 3 Tarif Kitabı Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-solve-nearby-puzzle"
                  onClick={handleSolveNearbyPuzzle}
                  className="cursor-pointer border border-[#16a34a] bg-[#0e2a1c] px-2 py-1.5 text-[10.5px] font-bold text-[#86efac] hover:border-[#4ade80] hover:text-white"
                >
                  Yakındaki Bulmacayı Çöz
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-trap-pack"
                  onClick={handleGiveTrapPack}
                  className="cursor-pointer border border-[#dc2626] bg-[#301215] px-2 py-1.5 text-[10.5px] font-semibold text-[#fecaca] hover:border-[#f87171] hover:text-white"
                >
                  +10 Tuzak Paketi Ver
                </button>
              </div>
            </section>

            {/* Phase 6.1 Map, Fog of War & Ancient Waystone Test Controls */}
            <section
              aria-labelledby="devtools-exploration-heading"
              data-testid="devtools-exploration-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-exploration-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#7dd3fc]"
                >
                  Harita &amp; Keşif (Faz 6.1)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  M Harita · Tab Minimap
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-reveal-all-map"
                  onClick={handleRevealAllMap}
                  className="cursor-pointer border border-[#0284c7] bg-[#0e2a40] px-2 py-1.5 text-[10.5px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                >
                  Tüm Haritayı Aç (Sis)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-reset-fog"
                  onClick={handleResetFog}
                  className="cursor-pointer border border-[#475569] bg-[#162033] px-2 py-1.5 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#94a3b8] hover:text-white"
                >
                  Sisi Sıfırla
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-waystones"
                  onClick={handleGiveWaystones}
                  className="cursor-pointer border border-[#0ea5e9] bg-[#0c263b] px-2 py-1.5 text-[10.5px] font-bold text-[#7dd3fc] hover:border-[#7dd3fc] hover:text-white"
                >
                  +3 Kadim Yol Taşı Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-add-sample-pin"
                  onClick={handleAddSamplePin}
                  className="cursor-pointer border border-[#ca8a04] bg-[#2a210c] px-2 py-1.5 text-[10.5px] font-semibold text-[#fde68a] hover:border-[#f2b749] hover:text-white"
                >
                  Örnek İşaret Ekle
                </button>
              </div>
            </section>

            {/* Phase 5.1 & 5.2 Boss & 4 Elemental Guardians Test Controls */}
            <section
              aria-labelledby="devtools-boss-heading"
              data-testid="devtools-boss-section"
              className="border-t border-[#24344f] pt-3"
            >
              {(() => {
                const defeatedGuardiansCount = getDefeatedElementalGuardianCount(
                  bossState.defeatedBossIds
                );
                const guardianBadges = [
                  {
                    id: 'fire_guardian',
                    label: 'Ateş',
                    doneClass: 'border-[#ea580c] bg-[#3b1507] text-[#fdba74]',
                  },
                  {
                    id: 'water_guardian',
                    label: 'Su',
                    doneClass: 'border-[#0284c7] bg-[#082c42] text-[#7dd3fc]',
                  },
                  {
                    id: 'earth_guardian',
                    label: 'Toprak',
                    doneClass: 'border-[#65a30d] bg-[#1a2e05] text-[#bef264]',
                  },
                  {
                    id: 'air_guardian',
                    label: 'Hava',
                    doneClass: 'border-[#38bdf8] bg-[#10263b] text-[#e0f2fe]',
                  },
                ] as const;

                return (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <h3
                        id="devtools-boss-heading"
                        className="text-[11px] font-semibold tracking-wider text-[#bef264]"
                      >
                        Boss &amp; Kadim Denge (Faz 5.3)
                      </h3>
                      <span className="font-mono text-[10px] text-[#7e95b8]">
                        {bossState.activeBoss
                          ? `Aşama ${bossState.activeBoss.phaseNumber}/${bossState.activeBoss.phaseThresholds.length + 1}`
                          : `${defeatedGuardiansCount}/4 Muhafız`}
                      </span>
                    </div>

                    {/* 4 Elemental Guardians Progress Strip */}
                    <div
                      data-testid="devtools-guardian-progress"
                      data-count={defeatedGuardiansCount}
                      className="mb-2 border border-[#24344f] bg-[#101a2e] p-1.5"
                    >
                      <div className="mb-1 flex items-center justify-between font-mono text-[9.5px]">
                        <span className="font-semibold text-[#9fb2cf]">
                          Element Muhafızları İlerlemesi
                        </span>
                        <span
                          data-testid="devtools-guardian-count"
                          className={`font-bold ${
                            defeatedGuardiansCount >= 4 ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                          }`}
                        >
                          {defeatedGuardiansCount}/4
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
                        {guardianBadges.map((g) => {
                          const defeated = bossState.defeatedBossIds.includes(g.id);
                          return (
                            <div
                              key={g.id}
                              data-testid={`devtools-guardian-${g.id}`}
                              data-defeated={defeated ? 'true' : 'false'}
                              className={`flex items-center justify-center gap-1 border px-1 py-0.5 font-bold ${
                                defeated
                                  ? g.doneClass
                                  : 'border-[#2c3d5c] bg-[#141f35] text-[#7e95b8]'
                              }`}
                            >
                              <span>{defeated ? '✓' : '○'}</span>
                              <span>{g.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Boss Selector (All Bosses including Final Boss) */}
                    <div className="mb-2">
                      <label
                        htmlFor="dev-boss-select"
                        className="mb-1 block text-[10px] font-semibold text-[#9fb2cf]"
                      >
                        Boss Seçimi ({allBosses.length} Boss)
                      </label>
                      <select
                        id="dev-boss-select"
                        data-testid="dev-boss-select"
                        value={selectedBossId}
                        onChange={(event) => setSelectedBossId(event.target.value)}
                        className="w-full border border-[#324669] bg-[#131f35] px-2 py-1.5 text-xs font-medium text-[#e7eef8] focus:border-[#f2b749] focus:outline-none"
                      >
                        {allBosses.map((bossDef) => (
                          <option key={bossDef.id} value={bossDef.id}>
                            {bossDef.name}
                            {bossDef.tier === 'echo'
                              ? ' (Yankı)'
                              : bossDef.tier === 'final'
                                ? ' (Final)'
                                : ''}{' '}
                            (HP {bossDef.stats.maxHealth} · {bossDef.phases.length} Aşama)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-summon-boss"
                        onClick={handleSummonSelectedBoss}
                        className="col-span-2 cursor-pointer border border-[#65a30d] bg-[#1b2e0e] px-2 py-1.5 text-center text-[11px] font-bold text-[#d9f99d] hover:border-[#84cc16] hover:text-white"
                      >
                        Seçili Bossu Çağır
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-give-elemental-seals"
                        onClick={handleGiveElementalSeals}
                        className="cursor-pointer border border-[#ea580c]/85 bg-[#2d1609] px-2 py-1.5 text-[10.5px] font-semibold text-[#fed7aa] hover:border-[#fb923c] hover:text-white"
                      >
                        4 Element Mührü Ver
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-give-elemental-cores"
                        onClick={handleGiveElementalCores}
                        className="cursor-pointer border border-[#0284c7]/85 bg-[#0d2438] px-2 py-1.5 text-[10.5px] font-semibold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                      >
                        4 Çekirdek Ver (Test)
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-give-balance-seal"
                        onClick={handleGiveBalanceSeal}
                        className="cursor-pointer border border-[#a855f7]/85 bg-[#261240] px-2 py-1.5 text-[10.5px] font-semibold text-[#f5d0fe] hover:border-[#d946ef] hover:text-white"
                      >
                        Kadim Denge Mührü Ver
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-give-boss-kit"
                        onClick={handleGiveBossSummonKit}
                        className="cursor-pointer border border-[#4d7c0f] bg-[#162612] px-2 py-1.5 text-[10.5px] font-semibold text-[#bef264] hover:border-[#a3e635] hover:text-white"
                      >
                        Kök Mührü + Sunak
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-boss-next-phase"
                        onClick={handleBossNextPhase}
                        className="col-span-2 cursor-pointer border border-[#c084fc] bg-[#24133d] px-2 py-1.5 text-center text-[11px] font-bold text-[#f5d0fe] hover:border-[#e879f9] hover:text-white"
                      >
                        Sonraki Aşamaya Geç (Boss HP)
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-boss-phase-2"
                        onClick={(event) => handleSetBossHpRatio(0.5, event)}
                        className="cursor-pointer border border-[#b45309] bg-[#2a1c10] px-2 py-1.5 text-[10.5px] font-semibold text-[#fde68a] hover:border-[#f59e0b] hover:text-white"
                      >
                        Boss HP → %50 (Aşama 2)
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-boss-phase-3"
                        onClick={(event) => handleSetBossHpRatio(0.2, event)}
                        className="cursor-pointer border border-[#991b1b] bg-[#2f1217] px-2 py-1.5 text-[10.5px] font-semibold text-[#fecaca] hover:border-[#ef4444] hover:text-white"
                      >
                        Boss HP → %20 (Aşama 3)
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-defeat-boss"
                        onClick={handleDefeatActiveBoss}
                        className="cursor-pointer border border-[#2c7a6e] bg-[#133336] px-2 py-1.5 text-[10.5px] font-bold text-[#a7f3d0] hover:border-[#34d399] hover:text-white"
                      >
                        Aktif Bossu Yen (Test)
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dev-reset-boss-progression"
                        onClick={handleResetBossProgression}
                        className="cursor-pointer border border-[#475569] bg-[#161f30] px-2 py-1.5 text-[10.5px] font-semibold text-[#cbd5e1] hover:border-[#94a3b8] hover:text-white"
                      >
                        Boss İlerlemesini Sıfırla
                      </button>
                    </div>
                  </>
                );
              })()}
            </section>

            {/* Phase 4.3 Enemy, AI & Loot Test Controls */}
            <section
              aria-labelledby="devtools-enemy-heading"
              data-testid="devtools-enemy-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-enemy-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#f87171]"
                >
                  Düşman &amp; Spawn Testi (Faz 4.3)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  {allEnemies.length} Tür · 24 Havuz
                </span>
              </div>

              <div className="mb-2">
                <label
                  htmlFor="dev-enemy-select"
                  className="mb-1 block text-[10px] font-semibold text-[#9fb2cf]"
                >
                  Düşman Türü
                </label>
                <select
                  id="dev-enemy-select"
                  data-testid="dev-enemy-select"
                  value={selectedEnemyId}
                  onChange={(event) => setSelectedEnemyId(event.target.value)}
                  className="w-full border border-[#324669] bg-[#131f35] px-2 py-1.5 text-xs font-medium text-[#e7eef8] focus:border-[#f2b749] focus:outline-none"
                >
                  {allEnemies.map((enemy) => (
                    <option key={enemy.id} value={enemy.id}>
                      {enemy.name} (HP {enemy.maxHp} · {enemy.behavior})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-spawn-normal"
                  onClick={(event) => handleSpawnEnemy(false, event)}
                  className="cursor-pointer border border-[#b45309] bg-[#2a1c10] px-2 py-1.5 text-[11px] font-semibold text-[#fde68a] hover:border-[#f59e0b] hover:text-white"
                >
                  Normal Çağır
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-spawn-elite"
                  onClick={(event) => handleSpawnEnemy(true, event)}
                  className="cursor-pointer border border-[#d97706] bg-[#36220c] px-2 py-1.5 text-[11px] font-bold text-[#fef08a] hover:border-[#fbbf24] hover:text-white"
                >
                  Elite Çağır ★
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-clear-enemies"
                  onClick={handleClearEnemies}
                  className="col-span-2 cursor-pointer border border-[#7f2d2d] bg-[#2a1519] px-2 py-1.5 text-center text-[11px] font-semibold text-[#fecaca] hover:border-[#ef4444] hover:text-white"
                >
                  Tüm Düşmanları Temizle
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-toggle-autospawn"
                  data-enabled={combat.autoSpawnEnabled ? 'true' : 'false'}
                  onClick={handleToggleAutoSpawn}
                  className={`cursor-pointer border px-2 py-1.5 text-[10.5px] font-semibold transition-colors ${
                    combat.autoSpawnEnabled
                      ? 'border-[#15803d] bg-[#102b1e] text-[#86efac]'
                      : 'border-[#475569] bg-[#161f30] text-[#94a3b8]'
                  }`}
                >
                  Oto Spawn: {combat.autoSpawnEnabled ? 'Açık' : 'Kapalı'}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-toggle-godmode"
                  data-enabled={combat.godModeEnabled ? 'true' : 'false'}
                  onClick={handleToggleGodMode}
                  className={`cursor-pointer border px-2 py-1.5 text-[10.5px] font-semibold transition-colors ${
                    combat.godModeEnabled
                      ? 'border-[#9333ea] bg-[#2a1242] text-[#e9d5ff]'
                      : 'border-[#475569] bg-[#161f30] text-[#94a3b8]'
                  }`}
                >
                  God Mode: {combat.godModeEnabled ? 'Açık' : 'Kapalı'}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-copper"
                  onClick={handleGiveCopper}
                  className="col-span-2 cursor-pointer border border-[#ca8a04] bg-[#2c220c] px-2 py-1.5 text-center text-[11px] font-semibold text-[#fde047] hover:border-[#facc15] hover:text-white"
                >
                  +500 Bakır Ver (5 Gümüş)
                </button>
              </div>
            </section>

            {/* Phase 4.2 Spell, Resistance & Status Test Controls */}
            <section
              aria-labelledby="devtools-spell-heading"
              data-testid="devtools-spell-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-spell-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#38bdf8]"
                >
                  Büyü &amp; Durum Testi (Faz 4.2)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">Q/E/R/F · Direnç</span>
              </div>

              <div className="mb-2">
                <div className="mb-1 text-[10px] font-semibold text-[#9fb2cf]">
                  Kukla Direnç Profili
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DUMMY_PROFILE_OPTIONS.map((opt) => {
                    const active = combat.dummyProfileId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        tabIndex={-1}
                        data-testid={`dev-dummy-profile-${opt.id}`}
                        data-active={active ? 'true' : 'false'}
                        onClick={(event) => handleSetDummyProfile(opt.id, event)}
                        className={`flex cursor-pointer items-center justify-between border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                          active
                            ? 'border-[#f2b749] bg-[#2a2110] text-[#fde68a]'
                            : 'border-[#2f4263] bg-[#131f35] text-[#cbd8eb] hover:border-[#627fa8] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="ml-1 font-mono text-[9px] text-[#8da3c4]">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-2">
                <div className="mb-1 text-[10px] font-semibold text-[#9fb2cf]">
                  Oyuncuya Durum Uygula
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PLAYER_STATUS_TEST_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      tabIndex={-1}
                      data-testid={`dev-status-${st.id}`}
                      onClick={(event) => handleApplyPlayerStatus(st.id, event)}
                      className={`cursor-pointer border bg-[#131f35] px-2 py-1 text-[11px] font-semibold transition-colors hover:bg-[#1a2b47] ${st.accentClass}`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-potions"
                  onClick={handleGivePotions}
                  className="col-span-2 cursor-pointer border border-[#15803d]/85 bg-[#102b1e] px-2 py-1.5 text-center text-[11px] font-semibold text-[#86efac] hover:border-[#4ade80] hover:text-white"
                >
                  +10 Can &amp; Mana İksiri Ver (+5 Ateş Dir.)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-reset-spell-cds"
                  onClick={handleResetSpellCooldowns}
                  className="col-span-2 cursor-pointer border border-[#0284c7]/80 bg-[#0f243b] px-2 py-1.5 text-center text-[11px] font-semibold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                >
                  Büyü Beklemelerini Sıfırla
                </button>
              </div>
            </section>

            {/* Phase 4.1 Combat & Stat Test Controls */}
            <section
              aria-labelledby="devtools-combat-heading"
              data-testid="devtools-combat-section"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-combat-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#f2b749]"
                >
                  Savaş Testi (Faz 4.1)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">5 Silah · Kukla</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-combat-kit"
                  onClick={handleGiveCombatKit}
                  className="col-span-2 cursor-pointer border border-[#f2b749]/80 bg-[#292010] px-2 py-1.5 text-center text-[11px] font-semibold text-[#fde68a] hover:border-[#fbbf24] hover:text-white"
                >
                  5 Silah + Demir Set Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-grant-xp"
                  onClick={handleGrantXp}
                  className="cursor-pointer border border-[#2c7a6e] bg-[#133336] px-2 py-1.5 text-[11px] font-semibold text-[#a7f3d0] hover:border-[#34d399] hover:text-white"
                >
                  +150 XP Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-summon-dummy"
                  onClick={handleSummonDummy}
                  className="cursor-pointer border border-[#3a4f73] bg-[#182640] px-2 py-1.5 text-[11px] font-semibold text-[#e7eef8] hover:border-[#f2b749] hover:text-white"
                >
                  Eğitim Kuklası Çağır
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-dummy-test-hit"
                  onClick={handleDummyTestHit}
                  className="col-span-2 cursor-pointer border border-[#991b1b] bg-[#2f1217] px-2 py-1.5 text-center text-[11px] font-semibold text-[#fecaca] hover:border-[#ef4444] hover:text-white"
                >
                  Kukladan Test Darbesi (20 Hasar)
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-refill-vitals"
                  onClick={handleRefillVitals}
                  className="col-span-2 cursor-pointer border border-[#1d4ed8]/80 bg-[#122240] px-2 py-1.5 text-center text-[11px] font-semibold text-[#bfdbfe] hover:border-[#60a5fa] hover:text-white"
                >
                  Can/Mana Doldur
                </button>
              </div>
            </section>

            {/* Phase 3.3 Save & Backup Controls */}
            <section
              aria-labelledby="devtools-save-heading"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-save-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Kayıt &amp; Yedekleme (Faz 3.3)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">IndexedDB</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-save-game-btn"
                  onClick={handleSaveGame}
                  className="cursor-pointer border border-[#2c7a6e] bg-[#133336] px-2 py-1.5 text-[11px] font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white"
                >
                  Kaydet
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-load-game-btn"
                  onClick={handleLoadGame}
                  className="cursor-pointer border border-[#3a4f73] bg-[#182640] px-2 py-1.5 text-[11px] font-semibold text-[#e7eef8] transition-colors hover:border-[#f2b749] hover:text-white"
                >
                  Son Kaydı Yükle
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-export-json-btn"
                  onClick={handleExportSaveJson}
                  className="cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-[11px] font-medium text-[#cbd8eb] transition-colors hover:border-[#627fa8] hover:text-white"
                >
                  JSON Dışa Aktar
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-import-json-btn"
                  onClick={handleTriggerImportJson}
                  className="cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-[11px] font-medium text-[#cbd8eb] transition-colors hover:border-[#627fa8] hover:text-white"
                >
                  JSON İçe Aktar
                </button>
              </div>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".json,application/json"
                data-testid="dev-import-json-input"
                onChange={handleImportFileChange}
                className="hidden"
              />
              {saveFeedback && (
                <div
                  data-testid="dev-save-feedback"
                  data-status={saveFeedback.status}
                  className={`mt-2 border px-2 py-1.5 font-mono text-[10px] ${
                    saveFeedback.status === 'success'
                      ? 'border-[#1f7a5c] bg-[#0f2922] text-[#a7f3d0]'
                      : 'border-[#8f2d2d] bg-[#2a1215] text-[#fecaca]'
                  }`}
                >
                  {saveFeedback.message}
                </div>
              )}
            </section>

            {/* Phase 3.2 / 3.3 Item & Equipment Grant Tools */}
            <section
              aria-labelledby="devtools-give-items-heading"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-give-items-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Malzeme Ver (Faz 3.2 / 3.3)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  Envanter Testi
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {DEV_GIVE_ITEM_OPTIONS.map((option) => (
                  <button
                    key={option.testId}
                    type="button"
                    tabIndex={-1}
                    data-testid={option.testId}
                    onClick={(event) => handleGiveItem(option, event)}
                    className={`cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-left text-[11px] font-medium text-[#dce6f5] transition-colors hover:bg-[#1a2b47] hover:text-white ${option.accentClass}`}
                  >
                    {option.label}
                  </button>
                ))}
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-equipment-set"
                  onClick={handleGiveEquipmentSet}
                  className="cursor-pointer border border-[#1d4ed8]/80 bg-[#142342] px-2 py-1.5 text-left text-[11px] font-semibold text-[#bfdbfe] transition-colors hover:border-[#60a5fa] hover:text-white"
                >
                  Örnek Ekipman Seti Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-clear-hotbar"
                  onClick={handleClearHotbar}
                  className="col-span-2 cursor-pointer border border-[#7f2d2d] bg-[#2a1519] px-2 py-1.5 text-center text-[11px] font-semibold text-[#fecaca] transition-colors hover:border-[#ef4444] hover:text-white"
                >
                  Hotbar Temizle
                </button>
              </div>
              <p className="mt-1.5 text-[10px] text-[#8da3c4]">
                I: Envanter · C: Üretim · 1-0 / Tekerlek: Yuva · Sol Tık: Kır · Sağ Tık: Koy / Sandık / İstasyon
              </p>
            </section>

            {/* Phase 3.4 Crafting & Station Test Tools */}
            <section
              aria-labelledby="devtools-crafting-test-heading"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-crafting-test-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Üretim Testi (Faz 3.4)
                </h3>
                <span className="font-mono text-[10px] text-[#7e95b8]">
                  6 İstasyon
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-crafting-wood"
                  onClick={(event) => handleGiveCraftingPack('wood_herbs', event)}
                  className="cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-left text-[11px] font-medium text-[#dce6f5] transition-colors hover:border-[#84cc16] hover:bg-[#1a2b47] hover:text-white"
                >
                  +50 Odun &amp; Bitki/Lif
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-crafting-ores"
                  onClick={(event) => handleGiveCraftingPack('ores', event)}
                  className="cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-left text-[11px] font-medium text-[#dce6f5] transition-colors hover:border-[#94a3b8] hover:bg-[#1a2b47] hover:text-white"
                >
                  +20 Demir &amp; Bakır Cevheri
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-crafting-fire"
                  onClick={(event) => handleGiveCraftingPack('fire_crystals', event)}
                  className="cursor-pointer border border-[#9a3412]/80 bg-[#261614] px-2 py-1.5 text-left text-[11px] font-medium text-[#fdba74] transition-colors hover:border-[#f97316] hover:text-white"
                >
                  +15 Ateş Demiri &amp; Kristal
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-give-all-stations"
                  onClick={(event) => handleGiveCraftingPack('all_stations', event)}
                  className="cursor-pointer border border-[#2c7a6e] bg-[#12302d] px-2 py-1.5 text-left text-[11px] font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white"
                >
                  Tüm İstasyonları Ver
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="dev-unlock-special-recipes"
                  onClick={handleUnlockSpecialRecipes}
                  className="col-span-2 cursor-pointer border border-[#7e22ce]/85 bg-[#231438] px-2 py-1.5 text-center text-[11px] font-semibold text-[#e9d5ff] transition-colors hover:border-[#c084fc] hover:text-white"
                >
                  Boss/Keşif Tariflerini Aç (Test)
                </button>
              </div>
            </section>

            {/* Biome & Time Controls (Phase 2.3) */}
            <section
              aria-labelledby="devtools-biome-time-heading"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-biome-time-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Biyom &amp; Zaman (Faz 2.3)
                </h3>
                <span
                  data-testid="devtools-clock-status"
                  className="font-mono text-[10px] tabular-nums text-[#fde68a]"
                >
                  {clockText} · Işık {Math.round(snapshot.gameTime.ambientSkyFactor * 100)}%
                </span>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {BIOME_TELEPORT_OPTIONS.map(({ target, label, accentClass }) => (
                    <button
                      key={target}
                      type="button"
                      tabIndex={-1}
                      data-testid={`teleport-${target}`}
                      onClick={(event) => handleTeleportBiome(target, event)}
                      className={`cursor-pointer border border-[#2f4263] bg-[#131f35] px-2 py-1.5 text-left text-[11px] font-medium text-[#dce6f5] transition-colors hover:bg-[#1a2b47] hover:text-white ${accentClass}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-day-btn"
                    onClick={(event) => handleSetTimeMinute(720, event)}
                    className={`cursor-pointer border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      !snapshot.gameTime.isNight
                        ? 'border-[#f2b749] bg-[#362c14] text-[#fde68a]'
                        : 'border-[#2f4263] bg-[#131f35] text-[#cbd8eb] hover:border-[#f2b749] hover:text-white'
                    }`}
                  >
                    Gündüz (12:00)
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-night-btn"
                    onClick={(event) => handleSetTimeMinute(0, event)}
                    className={`cursor-pointer border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      snapshot.gameTime.isNight
                        ? 'border-[#60a5fa] bg-[#14233d] text-[#bfdbfe]'
                        : 'border-[#2f4263] bg-[#131f35] text-[#cbd8eb] hover:border-[#60a5fa] hover:text-white'
                    }`}
                  >
                    Gece (00:00)
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-pause-btn"
                    onClick={handleToggleTimePause}
                    className={`cursor-pointer border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      snapshot.gameTime.timePaused
                        ? 'border-[#f59e0b] bg-[#2e2012] text-[#fdba74]'
                        : 'border-[#2f4263] bg-[#131f35] text-[#cbd8eb] hover:border-[#f2b749] hover:text-white'
                    }`}
                  >
                    {snapshot.gameTime.timePaused ? 'Devam' : 'Duraklat'}
                  </button>
                </div>
              </div>
            </section>

            {/* Chunk Pool Performance (Phase 2.2) */}
            <section
              aria-labelledby="devtools-chunk-heading"
              className="border-t border-[#24344f] pt-3"
            >
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-chunk-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Chunk Performansı (Faz 2.2)
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-[#7e95b8]">
                  32×32 · max 2/kare
                </span>
              </div>

              <div
                data-testid="devtools-chunk-metrics"
                className="grid grid-cols-2 gap-1.5 font-mono text-xs tabular-nums"
              >
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Havuz Boyutu</div>
                  <div data-testid="chunk-pool-size" className="text-xs font-bold text-[#93c5fd]">
                    {snapshot.chunkMetrics.poolSize} RT
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Aktif Chunk</div>
                  <div data-testid="chunk-active-count" className="text-xs font-bold text-[#e7eef8]">
                    {snapshot.chunkMetrics.activeChunks}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Kirli Kuyruk</div>
                  <div data-testid="chunk-dirty-queue" className="text-xs font-semibold text-[#f2b749]">
                    {snapshot.chunkMetrics.dirtyQueueLength}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Son / Ort. Çizim</div>
                  <div
                    data-testid="chunk-redraw-ms"
                    className={`text-xs font-bold ${
                      snapshot.chunkMetrics.avgRedrawMs < 4
                        ? 'text-[#6ee7b7]'
                        : 'text-[#fdba74]'
                    }`}
                  >
                    {snapshot.chunkMetrics.lastRedrawMs.toFixed(2)} /{' '}
                    {snapshot.chunkMetrics.avgRedrawMs.toFixed(2)} ms
                  </div>
                </div>
              </div>
            </section>

            {/* Quick Test Tools */}
            <section aria-labelledby="devtools-tools-heading" className="border-t border-[#24344f] pt-3">
              <h3
                id="devtools-tools-heading"
                className="mb-2 text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
              >
                Hızlı Test Araçları
              </h3>

              <div className="space-y-2.5">
                <div className="border border-[#24344f] bg-[#131f35] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="devtools-zoom-slider" className="font-medium text-[#dce6f5]">
                      Kamera Zoom
                    </label>
                    <span className="font-mono text-xs tabular-nums text-[#f2b749]">
                      {settings.cameraZoom.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="devtools-zoom-slider"
                    data-testid="zoom-slider"
                    type="range"
                    min={MIN_CAMERA_ZOOM}
                    max={MAX_CAMERA_ZOOM}
                    step={0.25}
                    value={settings.cameraZoom}
                    onChange={handleZoomRangeChange}
                    onMouseUp={(event) => event.currentTarget.blur()}
                    className="w-full cursor-pointer accent-[#f2b749]"
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-1.5">
                    {[1.5, 2.0, 2.5, 3.0].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        tabIndex={-1}
                        onClick={(event) => handleZoomPreset(preset, event)}
                        className={`flex-1 cursor-pointer border py-1 font-mono text-[11px] transition-colors ${
                          Math.abs(settings.cameraZoom - preset) < 0.01
                            ? 'border-[#f2b749] bg-[#1f6b62] text-white'
                            : 'border-[#2f4263] bg-[#0f182a] text-[#a9bbd6] hover:border-[#627fa8] hover:text-white'
                        }`}
                      >
                        {preset.toFixed(1)}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={handleTeleportSpawn}
                    className="cursor-pointer border border-[#3a4f73] bg-[#182640] px-2.5 py-2 text-xs font-medium text-[#e7eef8] whitespace-nowrap transition-colors hover:border-[#f2b749] hover:text-white"
                  >
                    Başlangıca Işınla
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={handleTriggerTestError}
                    className="cursor-pointer border border-[#8a4b2a] bg-[#2a1b18] px-2.5 py-2 text-xs font-medium text-[#fdba74] whitespace-nowrap transition-colors hover:border-[#f59e0b] hover:text-white"
                  >
                    Test Hatası Tetikle
                  </button>
                </div>
              </div>
            </section>

            {/* Error Logger */}
            <section aria-labelledby="devtools-errors-heading" className="border-t border-[#24344f] pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3
                  id="devtools-errors-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Hata Günlüğü ({errors.length}/{MAX_ERROR_LOG_ENTRIES})
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={handleCopyErrors}
                    className="cursor-pointer border border-[#324463] bg-[#162238] px-2 py-1 text-[11px] font-medium text-[#dce6f5] whitespace-nowrap transition-colors hover:border-[#f2b749] hover:text-white"
                  >
                    {copyFeedback === 'copied'
                      ? 'Kopyalandı'
                      : copyFeedback === 'failed'
                        ? 'Başarısız'
                        : 'Kopyala'}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={handleClearErrors}
                    className="cursor-pointer border border-[#324463] bg-[#162238] px-2 py-1 text-[11px] font-medium text-[#a9bbd6] whitespace-nowrap transition-colors hover:border-[#f2b749] hover:text-white"
                  >
                    Temizle
                  </button>
                </div>
              </div>

              <div
                data-testid="error-log-list"
                className="max-h-40 space-y-1.5 overflow-y-auto border border-[#24344f] bg-[#0b1220] p-2 font-mono text-[11px]"
              >
                {recentErrors.length === 0 ? (
                  <p className="py-3 text-center text-[#6e84a8]">
                    Henüz kayıtlı hata yok.
                  </p>
                ) : (
                  recentErrors.map((entry) => (
                    <div
                      key={entry.id}
                      className="border border-[#3d2626] bg-[#1b1419] px-2 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#fca5a5]">
                        <span className="font-semibold">[{entry.scope}]</span>
                        <span className="tabular-nums text-[#a68a8a]">
                          {formatShortTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="mt-0.5 break-words text-[#f8d7da]">
                        {entry.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        ) : activeTab === 'world' ? (
          <>
            {/* World Engine (Phase 2.1) */}
            <section aria-labelledby="devtools-world-heading">
              <div className="mb-2 flex items-center justify-between">
                <h3
                  id="devtools-world-heading"
                  className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
                >
                  Dünya Motoru (Faz 2.1)
                </h3>
                <span className="font-mono text-[10px] tabular-nums text-[#7e95b8]">
                  v{worldResult.metadata.generatorVersion} · TypedArray
                </span>
              </div>

              <div
                data-testid="world-engine-metrics"
                className="grid grid-cols-2 gap-1.5 font-mono text-xs tabular-nums"
              >
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Seed</div>
                  <div data-testid="world-seed" className="text-xs font-bold text-[#f2b749]">
                    {worldResult.metadata.seed}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Üretim Süresi</div>
                  <div
                    data-testid="world-gen-time"
                    className={`text-xs font-bold ${
                      worldResult.metadata.generationTimeMs < 1500
                        ? 'text-[#6ee7b7]'
                        : 'text-[#fca5a5]'
                    }`}
                  >
                    {worldResult.metadata.generationTimeMs.toFixed(1)} ms
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Dünya Boyutu</div>
                  <div data-testid="world-size-info" className="text-xs font-semibold text-[#e7eef8]">
                    {worldResult.metadata.size.toUpperCase()} ({worldResult.metadata.width}×
                    {worldResult.metadata.height})
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">TypedArray Bellek</div>
                  <div data-testid="world-memory" className="text-xs font-semibold text-[#e7eef8]">
                    {worldResult.metadata.memoryMB.toFixed(2)} MB
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Spawn Karosu</div>
                  <div className="text-xs font-semibold text-[#e7eef8]">
                    {worldResult.spawnTile.x}, {worldResult.spawnTile.y}
                  </div>
                </div>
                <div className="border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">GeneratorVersion</div>
                  <div className="text-xs font-semibold text-[#e7eef8]">
                    v{worldResult.metadata.generatorVersion}
                  </div>
                </div>
                <div className="col-span-2 border border-[#24344f] bg-[#131f35] px-2.5 py-1.5">
                  <div className="text-[10px] text-[#8da3c4]">Checksum (FNV-1a)</div>
                  <div
                    data-testid="world-checksum"
                    className="text-xs font-bold tracking-wider text-[#93c5fd]"
                  >
                    {worldResult.checksum}
                  </div>
                </div>
              </div>
            </section>

            {/* Size Selector & Generator Actions */}
            <section className="space-y-2 border-t border-[#24344f] pt-3">
              <div className="text-[11px] font-semibold tracking-wider text-[#9fb2cf]">
                Dünya Boyutu
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {WORLD_SIZE_OPTIONS.map(({ size, label, dims }) => {
                  const isActive = worldResult.metadata.size === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      tabIndex={-1}
                      onClick={(event) => handleSelectWorldSize(size, event)}
                      className={`cursor-pointer border px-2 py-1.5 text-center transition-colors ${
                        isActive
                          ? 'border-[#f2b749] bg-[#1f6b62] text-white'
                          : 'border-[#2f4263] bg-[#131f35] text-[#a9bbd6] hover:border-[#627fa8] hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-semibold whitespace-nowrap">{label}</div>
                      <div className="font-mono text-[10px] opacity-80">{dims}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={handleGenerateRandomSeed}
                  className="w-full cursor-pointer border border-[#3a4f73] bg-[#182640] px-3 py-2 text-xs font-semibold text-[#e7eef8] transition-colors hover:border-[#f2b749] hover:text-white"
                >
                  Yeni Rastgele Seed Üret
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="verify-determinism-btn"
                  onClick={handleVerifyDeterminism}
                  className="w-full cursor-pointer border border-[#2c7a6e] bg-[#133336] px-3 py-2 text-xs font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white"
                >
                  Aynı Seed ile Determinizm Doğrula
                </button>
              </div>

              {determinismCheck && (
                <div
                  data-testid="determinism-result"
                  className={`border px-2.5 py-2 font-mono text-[11px] ${
                    determinismCheck.passed
                      ? 'border-[#1f7a5c] bg-[#0f2922] text-[#a7f3d0]'
                      : 'border-[#8f2d2d] bg-[#2a1215] text-[#fecaca]'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      {determinismCheck.passed ? 'PASS · Determinizm Doğrulandı' : 'FAIL · Uyuşmazlık'}
                    </span>
                    <span className="tabular-nums text-[10px] opacity-85">
                      {determinismCheck.verifyTimeMs.toFixed(1)} ms
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] opacity-90">
                    Beklenen: {determinismCheck.expectedChecksum}
                  </div>
                  <div className="text-[10px] opacity-90">
                    Üretilen: {determinismCheck.actualChecksum}
                  </div>
                </div>
              )}
            </section>

            {/* 5-Layer Block Distribution */}
            <section className="border-t border-[#24344f] pt-3">
              <h4 className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#9fb2cf]">
                5 Dikey Katman İstatistiği
              </h4>
              <div className="space-y-1 font-mono text-[10px] tabular-nums">
                {LAYER_LABELS.map(({ layer, label }) => {
                  const s = worldResult.stats.layers[layer];
                  const solidPct =
                    s.totalBlocks > 0
                      ? Math.round((s.solidBlocks / s.totalBlocks) * 100)
                      : 0;
                  return (
                    <div
                      key={layer}
                      className="flex items-center justify-between border border-[#1f2e47] bg-[#111b2e] px-2 py-1"
                    >
                      <span className="text-[#cbd8eb]">{label}</span>
                      <span className="text-[#8da3c4]">
                        Y:{s.startY}–{s.endY - 1} · Katı %{solidPct}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* Key Bindings */}
            <section aria-labelledby="devtools-keys-heading">
              <h3
                id="devtools-keys-heading"
                className="mb-2 text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
              >
                Tuş Atamaları
              </h3>
              <div className="space-y-1.5">
                {KEY_ACTION_LABELS.map(({ action, label }) => {
                  const isCapturing = capturingAction === action;
                  return (
                    <div
                      key={action}
                      className="flex items-center justify-between border border-[#24344f] bg-[#131f35] px-2.5 py-1.5 text-xs"
                    >
                      <span className="text-[#dce6f5]">{label}</span>
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(event) => {
                          event.currentTarget.blur();
                          setCapturingAction(isCapturing ? null : action);
                        }}
                        className={`min-w-20 cursor-pointer border px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                          isCapturing
                            ? 'border-[#f2b749] bg-[#1f6b62] text-white'
                            : 'border-[#334666] bg-[#0e1729] text-[#f2b749] hover:border-[#f2b749]'
                        }`}
                      >
                        {isCapturing
                          ? 'Tuşa bas...'
                          : formatKeyCodeLabel(settings.keyBindings[action])}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Audio Levels */}
            <section aria-labelledby="devtools-audio-heading" className="border-t border-[#24344f] pt-3">
              <h3
                id="devtools-audio-heading"
                className="mb-2 text-[11px] font-semibold tracking-wider text-[#9fb2cf]"
              >
                Ses Seviyeleri
              </h3>
              <div className="space-y-2">
                {AUDIO_CHANNEL_LABELS.map(({ channel, label }) => {
                  const percent = Math.round(settings.audio[channel] * 100);
                  return (
                    <div
                      key={channel}
                      className="border border-[#24344f] bg-[#131f35] px-2.5 py-2"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <label htmlFor={`audio-${channel}`} className="text-[#dce6f5]">
                          {label}
                        </label>
                        <span className="font-mono text-[11px] tabular-nums text-[#f2b749]">
                          %{percent}
                        </span>
                      </div>
                      <input
                        id={`audio-${channel}`}
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={percent}
                        onChange={(event) => handleVolumeChange(channel, event)}
                        onMouseUp={(event) => event.currentTarget.blur()}
                        className="w-full cursor-pointer accent-[#f2b749]"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="border-t border-[#24344f] pt-3">
              <button
                type="button"
                tabIndex={-1}
                onClick={handleResetDefaults}
                className="w-full cursor-pointer border border-[#3a4f73] bg-[#182640] px-3 py-2 text-xs font-semibold text-[#e7eef8] transition-colors hover:border-[#f2b749] hover:text-white"
              >
                Varsayılan Ayarlara Sıfırla
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
