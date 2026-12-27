import { useEffect, useState, type MouseEvent } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus, type KeyBindings, type UISnapshot } from '../core/EventBus';
import { formatGameClock } from '../core/GameManager';
import { formatKeyCodeLabel } from '../core/SettingsManager';
import type { ActiveInputMode, HudDeviceTier } from '../systems/touchInputLogic';
import {
  computeClampedScreenPosition,
  getTouchGroupEstimatedSize,
  type TouchLayoutConfig,
} from '../systems/TouchLayoutManager';
import { TOTAL_ACHIEVEMENTS } from '../data/AchievementRegistry';
import { getBiomeById, getElementById } from '../data/ElementRegistry';
import { getGemById } from '../data/GemRegistry';
import { getItemById, getRarityColor, getRarityLabel } from '../data/ItemRegistry';
import { getSpellById } from '../data/SpellRegistry';
import { getWorldEventById, STORM_ELEMENT_COLORS, STORM_ELEMENT_LABELS } from '../data/WorldEventRegistry';
import type {
  ActiveMealBuff,
  ActiveWorldEventState,
  CombatStateSnapshot,
  CraftingSnapshot,
  ExplorationSnapshot,
  HotbarSnapshot,
  LifeSystemsSnapshot,
  PlayableElementId,
  QuestSnapshot,
  WorldEventSnapshot,
  WorldLayer,
} from '../data/types';
import { computeCompassInfo } from '../systems/explorationLogic';
import { getDifficultyProfile } from '../systems/difficultyLogic';
import { formatMealBuffSummaryLines } from '../systems/lifeSystemsLogic';
import { breakDownCopper, formatCopperCoins } from '../systems/LootSystem';
import { MAX_TRACKED_QUESTS } from '../systems/questLogic';
import { STATUS_EFFECT_META } from '../systems/statusEffectLogic';
import { getCurrentTutorialStep, TUTORIAL_STEP_COUNT } from '../systems/tutorialLogic';
import { clampUpgradeLevel, normalizeSocketedGems } from '../systems/upgradeGemLogic';
import { WEATHER_METADATA } from '../systems/weatherLogic';
import { getInvasionProgressPct } from '../systems/worldEventLogic';

function formatEventCountdown(sec: number): string {
  const safe = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatMealBuffSummary(buff: ActiveMealBuff): string {
  return formatMealBuffSummaryLines(buff).join(' · ');
}

function getEventBannerMeta(ev: ActiveWorldEventState): {
  readonly label: string;
  readonly accentHex: string;
  readonly icon: string;
} {
  const def = getWorldEventById(ev.eventId);
  if (ev.eventId === 'elemental_storm' && ev.stormElement) {
    return {
      label: STORM_ELEMENT_LABELS[ev.stormElement],
      accentHex: STORM_ELEMENT_COLORS[ev.stormElement],
      icon: '⚡',
    };
  }
  if (ev.eventId === 'meteor_shower') {
    return { label: def?.name ?? 'Meteor Yağmuru', accentHex: '#a855f7', icon: '☄' };
  }
  if (ev.eventId === 'blood_night') {
    return { label: def?.name ?? 'Kanlı Gece', accentHex: '#ef4444', icon: '🩸' };
  }
  if (ev.eventId === 'blizzard_event') {
    return { label: def?.name ?? 'Tipi Fırtınası', accentHex: '#38bdf8', icon: '❄️' };
  }
  if (ev.eventId === 'thunderstorm_event') {
    return { label: def?.name ?? 'Gök Gürültülü Fırtına', accentHex: '#facc15', icon: '⛈️' };
  }
  return { label: def?.name ?? 'Gezgin Tüccar', accentHex: '#c084fc', icon: '🧳' };
}

const WORLD_LAYER_DISPLAY: Readonly<Record<WorldLayer, string>> = Object.freeze({
  sky: 'Gökyüzü',
  surface: 'Yüzey',
  underground: 'Yer Altı',
  deep_caverns: 'Derin Mağaralar',
  lava_world: 'Lav Dünyası',
});

const ELEMENT_DOT_COLOR: Readonly<Record<PlayableElementId, string>> = Object.freeze({
  fire: '#f97316',
  water: '#38bdf8',
  earth: '#84cc16',
  air: '#cbd5e1',
  frost: '#7dd3fc',
  lightning: '#facc15',
});

export interface HudNoticeState {
  readonly message: string;
  readonly tone: 'info' | 'warning' | 'success' | 'error';
}

interface HUDProps {
  readonly snapshot: UISnapshot;
  readonly hotbar: HotbarSnapshot;
  readonly crafting: CraftingSnapshot;
  readonly combat: CombatStateSnapshot;
  readonly exploration: ExplorationSnapshot;
  readonly quests: QuestSnapshot;
  readonly worldEvents: WorldEventSnapshot;
  readonly lifeSystems: LifeSystemsSnapshot;
  readonly keyBindings: KeyBindings;
  readonly hudScale: number;
  readonly muted: boolean;
  readonly activeInputMode: ActiveInputMode;
  readonly isCompactViewport: boolean;
  readonly hudDeviceTier?: HudDeviceTier;
  readonly touchLayout?: TouchLayoutConfig;
  readonly viewportWidth?: number;
  readonly viewportHeight?: number;
  readonly devToolsEnabled: boolean;
  readonly isDevToolsOpen: boolean;
  readonly playtestPluginEnabled?: boolean;
  readonly isPlaytestOpen?: boolean;
  readonly isInventoryOpen: boolean;
  readonly isCraftingOpen: boolean;
  readonly isMapOpen: boolean;
  readonly isNpcOpen: boolean;
  readonly isQuestOpen: boolean;
  readonly isCollectionOpen: boolean;
  readonly isSpellbookOpen: boolean;
  readonly isHelpOpen: boolean;
  readonly hasActiveBoss: boolean;
  readonly autoSaveBadgeVisible: boolean;
  readonly errorCount: number;
  readonly hudNotice: HudNoticeState | null;
  readonly onTogglePause: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleDevTools: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onTogglePlaytest?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleInventory: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleCrafting: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleMap: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleNpc: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleQuest: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleCollection: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleAchievements?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly isAchievementsOpen?: boolean;
  readonly onToggleSpellbook: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleMute: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onToggleHelp: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly showBottomShortcutBar?: boolean;
  readonly onOpenSettings?: () => void;
}

export function ElementalCrestIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2L20 12L12 22L4 12L12 2Z"
        fill="#1a6b62"
        stroke="#0b101b"
        strokeWidth="2"
      />
      <path d="M12 5L17 12L12 19L7 12L12 5Z" fill="#299688" />
      <path d="M12 8.5L14.8 12L12 15.5L9.2 12L12 8.5Z" fill="#f2b749" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="6" y="5" width="4" height="14" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" fill="currentColor" />
    </svg>
  );
}

export function HUD({
  snapshot,
  hotbar,
  crafting,
  combat,
  exploration,
  quests,
  worldEvents,
  lifeSystems,
  keyBindings,
  hudScale,
  muted,
  activeInputMode,
  isCompactViewport,
  hudDeviceTier,
  touchLayout,
  viewportWidth = 1280,
  viewportHeight = 720,
  devToolsEnabled,
  isDevToolsOpen,
  playtestPluginEnabled = false,
  isPlaytestOpen = false,
  isInventoryOpen,
  isCraftingOpen,
  isMapOpen,
  isNpcOpen,
  isQuestOpen,
  isCollectionOpen,
  isSpellbookOpen,
  isHelpOpen,
  hasActiveBoss,
  autoSaveBadgeVisible,
  errorCount,
  hudNotice,
  onTogglePause,
  onToggleDevTools,
  onTogglePlaytest,
  onToggleInventory,
  onToggleCrafting,
  onToggleMap,
  onToggleNpc,
  onToggleQuest,
  onToggleCollection,
  onToggleAchievements,
  isAchievementsOpen = false,
  onToggleSpellbook,
  onToggleMute,
  onToggleHelp,
  showBottomShortcutBar = false,
  onOpenSettings,
}: HUDProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [devMenuOpen, setDevMenuOpen] = useState(false);
  const [questTrackerCollapsed, setQuestTrackerCollapsed] = useState(false);
  const [recipeTrackerCollapsed, setRecipeTrackerCollapsed] = useState(false);
  const [itemLabelDimmed, setItemLabelDimmed] = useState(false);
  const [tutorialCollapsed, setTutorialCollapsed] = useState(false);
  const [levelUpBanner, setLevelUpBanner] = useState<{
    readonly level: number;
    readonly statPointsGained: number;
  } | null>(null);
  const difficultyProfile = getDifficultyProfile(snapshot.difficulty);
  const isTouchMode = activeInputMode === 'touch';
  const resolvedTier: HudDeviceTier =
    hudDeviceTier ?? (isCompactViewport ? 'phone' : 'desktop');
  const isPhone = resolvedTier === 'phone';
  const isTablet = resolvedTier === 'tablet';
  const useCompactTopMenu = isPhone || isTablet || isCompactViewport;
  const activeSlotForFade = hotbar.slots[hotbar.selectedIndex] ?? null;
  const activeItemFadeKey = `${hotbar.selectedIndex}:${activeSlotForFade?.itemId ?? ''}:${activeSlotForFade?.upgradeLevel ?? 0}`;

  useEffect(() => {
    setItemLabelDimmed(false);
    const fadeTimer = window.setTimeout(() => {
      setItemLabelDimmed(true);
    }, 2600);
    return () => {
      window.clearTimeout(fadeTimer);
    };
  }, [activeItemFadeKey]);

  useEffect(() => {
    let hideTimer: number | null = null;
    const offLevelUp = eventBus.on('PLAYER_LEVEL_UP', ({ previousLevel, newLevel }) => {
      const gained = Math.max(3, (newLevel - previousLevel) * 3);
      setLevelUpBanner({ level: newLevel, statPointsGained: gained });
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
      }
      hideTimer = window.setTimeout(() => {
        setLevelUpBanner(null);
        hideTimer = null;
      }, 3200);
    });
    return () => {
      offLevelUp();
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
      }
    };
  }, []);

  if (snapshot.state === 'MENU') {
    return null;
  }

  if (snapshot.state === 'HARDCORE_DEATH') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hardcore-death-title"
        data-testid="hardcore-death-modal"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0407]/90 px-4 select-none"
      >
        <div className="w-full max-w-md border-2 border-[#ef4444] bg-[#19090d] p-6 text-[#f8fafc] shadow-[0_10px_0_rgba(6,2,4,0.92)]">
          <div className="mb-1.5 inline-flex items-center gap-2 border border-[#ef4444]/80 bg-[#3a0b12] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#fca5a5] uppercase">
            <span>☠ HARDCORE SONU</span>
          </div>
          <h2
            id="hardcore-death-title"
            className="mt-1 text-2xl font-extrabold tracking-wide text-[#fecaca]"
          >
            Karakterin Düştü
          </h2>
          <p className="mt-1.5 text-xs text-[#e2c6cc]">
            Son darbe:{' '}
            <span data-testid="hardcore-killed-by" className="font-bold text-[#fde68a]">
              {combat.deathState.killedBy || 'Bilinmeyen Tehlike'}
            </span>
          </p>

          <div className="mt-4 space-y-2 border border-[#5c1923] bg-[#240d13] p-3.5 font-mono text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-[#fca5a5]">Dünya</span>
              <span data-testid="hardcore-world-name" className="font-bold text-[#f8fafc]">
                {snapshot.worldName || 'Kadim Dünya'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#fca5a5]">Ulaşılan Seviye</span>
              <span className="font-bold text-[#fde68a]">Seviye {combat.level}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#fca5a5]">Hayatta Kalınan Gün</span>
              <span className="font-bold text-[#e7eef8]">Gün {snapshot.gameTime.day}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#fca5a5]">Yenilen Boss</span>
              <span className="font-bold text-[#e7eef8]">{snapshot.defeatedBossCount} / 6</span>
            </div>
            <div className="border-t border-[#5c1923] pt-2 font-sans text-[11px] leading-relaxed text-[#fca5a5]">
              Hardcore kalıcı ölüm kuralı uygulandı: Bu dünyanın kayıt slotu IndexedDB&apos;den kalıcı olarak silindi. Diğer dünyaların güvende.
            </div>
          </div>

          <button
            type="button"
            data-testid="hardcore-return-menu-btn"
            onClick={(event) => {
              event.currentTarget.blur();
              eventBus.emit('UI_COMMAND', { type: 'WORLD_RETURN_TO_MENU', skipSave: true });
            }}
            className="mt-5 w-full cursor-pointer border-2 border-[#ef4444] bg-[#7f1d1d] px-4 py-2.5 text-sm font-bold tracking-wide text-[#fef2f2] transition-colors hover:bg-[#991b1b] focus-visible:outline-2 focus-visible:outline-[#f2b749]"
          >
            Ana Menüye Dön
          </button>
        </div>
      </div>
    );
  }
  const leftLabel = formatKeyCodeLabel(keyBindings.moveLeft);
  const rightLabel = formatKeyCodeLabel(keyBindings.moveRight);
  const jumpLabel = formatKeyCodeLabel(keyBindings.jump);
  const pauseLabel = formatKeyCodeLabel(keyBindings.pause);
  const devLabel = formatKeyCodeLabel(keyBindings.toggleDevTools);
  const spellKeyLabels = [
    formatKeyCodeLabel(keyBindings.spell1),
    formatKeyCodeLabel(keyBindings.spell2),
    formatKeyCodeLabel(keyBindings.spell3),
    formatKeyCodeLabel(keyBindings.spell4),
  ] as const;

  const layerLabel = WORLD_LAYER_DISPLAY[snapshot.worldLayer];
  const biomeDef = getBiomeById(snapshot.biomeId);
  const elementDef = getElementById(snapshot.dominantElement);
  const elementName = elementDef?.name ?? snapshot.dominantElement;
  const clockLabel = formatGameClock(snapshot.gameTime.minuteOfDay);
  const phaseLabel = snapshot.gameTime.isNight ? 'Gece' : 'Gündüz';

  const activeSlot = hotbar.slots[hotbar.selectedIndex] ?? null;
  const activeItemDef = activeSlot ? getItemById(activeSlot.itemId) : null;
  const activeRarityColor = activeSlot ? getRarityColor(activeSlot.rarity) : '#8da3c4';

  const hpPct = combat.maxHealth > 0 ? Math.min(100, Math.round((combat.hp / combat.maxHealth) * 100)) : 0;
  const manaPct = combat.maxMana > 0 ? Math.min(100, Math.round((combat.mana / combat.maxMana) * 100)) : 0;
  const xpPct =
    combat.xpToNextLevel > 0
      ? Math.min(100, Math.round((combat.xp / combat.xpToNextLevel) * 100))
      : 0;
  const dashReady = combat.dashCooldownRemainingMs <= 0;
  const specialReady = combat.specialCooldownRemainingMs <= 0;
  const walletBreakdown = breakDownCopper(combat.wallet.copper);
  const isDead = combat.deathState.isDead;
  const isAnyModalOpen =
    isInventoryOpen ||
    isCraftingOpen ||
    isMapOpen ||
    isNpcOpen ||
    isQuestOpen ||
    isCollectionOpen ||
    isSpellbookOpen ||
    isHelpOpen;
  const activeEventList: ActiveWorldEventState[] = [];
  if (
    worldEvents.activeMajor &&
    (worldEvents.activeMajor.phase === 'warning' || worldEvents.activeMajor.phase === 'active')
  ) {
    activeEventList.push(worldEvents.activeMajor);
  }
  if (
    worldEvents.activeMinor &&
    (worldEvents.activeMinor.phase === 'warning' || worldEvents.activeMinor.phase === 'active')
  ) {
    activeEventList.push(worldEvents.activeMinor);
  }
  const hasEventBanner =
    snapshot.state === 'PLAYING' && !isAnyModalOpen && !isDead && activeEventList.length > 0;
  const trackedQuestViews = quests.trackedQuestIds
    .map((id) => quests.quests.find((q) => q.definition.id === id))
    .filter(
      (q): q is NonNullable<typeof q> =>
        Boolean(
          q &&
            (q.progress.status === 'active' || q.progress.status === 'ready_to_claim')
        )
    )
    .slice(0, MAX_TRACKED_QUESTS);

  const handleSelectHotbarSlot = (
    index: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'HOTBAR_SELECT', index });
  };

  const handleCastSpellSlot = (
    slotIndex: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'CAST_SPELL_SLOT', slotIndex });
  };

  const handleRespawn = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'PLAYER_RESPAWN' });
  };

  return (
    <>
      <header
        data-hud-scale={hudScale.toFixed(2)}
        data-hud-tier={resolvedTier}
        data-input-mode={activeInputMode}
        data-compact-hud={isCompactViewport ? 'true' : 'false'}
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 flex items-start justify-between select-none ${
          isPhone || isCompactViewport
            ? 'safe-area-hud gap-1'
            : isTablet
              ? 'safe-area-hud gap-1.5'
              : 'safe-area-hud-wide gap-2'
        }`}
      >
        <div
          className={`flex flex-col items-start ${isPhone || isTablet ? 'gap-1' : 'gap-1.5'}`}
          style={
            hudScale !== 1
              ? { transform: `scale(${hudScale})`, transformOrigin: 'top left' }
              : undefined
          }
        >
          {snapshot.state === 'PLAYING' && !isAnyModalOpen && !isDead && (
            <section
              aria-label="Karakter Durumu"
              data-testid="hud-vitals"
              className={`border border-[#2b3f63]/80 bg-[#0b1220]/78 text-[#e7eef8] shadow-[0_3px_0_rgba(5,9,18,0.65)] ${
                isPhone ? 'w-40 p-1.5' : isTablet ? 'w-44 p-1.5' : 'w-52 px-2 py-1.5'
              }`}
            >
              {/* Compact Level Badge + Slim XP Strip */}
              <div className="mb-1 flex items-center gap-1.5">
                <span
                  data-testid="hud-level"
                  title={
                    snapshot.activeTitleName
                      ? `Seviye ${combat.level} · Unvan: ${snapshot.activeTitleName}`
                      : `Seviye ${combat.level}`
                  }
                  className="shrink-0 border border-[#f2b749]/90 bg-gradient-to-b from-[#4a340f] to-[#261906] px-1.5 py-0.2 font-mono text-[9.5px] font-extrabold text-[#fef08a]"
                >
                  Sv.{combat.level}
                </span>
                {combat.godModeEnabled && (
                  <span
                    data-testid="hud-god-badge"
                    className="shrink-0 border border-[#c084fc] bg-[#2a1242] px-1 py-0.2 font-mono text-[8.5px] font-bold text-[#e9d5ff]"
                  >
                    GOD
                  </span>
                )}
                {combat.unspentStatPoints > 0 && (
                  <span
                    data-testid="hud-unspent-points"
                    title={`${combat.unspentStatPoints} dağıtılmamış stat puanı (I)`}
                    className="shrink-0 border border-[#34d399] bg-[#0d2e24] px-1 py-0.2 font-mono text-[8.5px] font-bold text-[#6ee7b7]"
                  >
                    +{combat.unspentStatPoints}
                  </span>
                )}
                <div
                  className="rpg-bar-track h-1 flex-1 overflow-hidden"
                  title={`XP ${combat.xp}/${combat.xpToNextLevel}`}
                >
                  <div
                    className="rpg-bar-xp h-full transition-[width] duration-150"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <span
                  data-testid="hud-xp-value"
                  className="shrink-0 font-mono text-[8.5px] tabular-nums text-[#8da3c4]"
                >
                  {combat.xp}/{combat.xpToNextLevel}
                </span>
              </div>

              {/* Sleek HP Bar (Icon + Slim Track + Overlaid Tabular Value) */}
              <div className="mb-1 flex items-center gap-1.5" title={`Can: ${combat.hp}/${combat.maxHealth}`}>
                <span aria-hidden="true" className="w-3 shrink-0 text-center text-[10px] leading-none text-[#f87171]">
                  ❤
                </span>
                <div
                  className={`rpg-bar-track relative flex-1 overflow-hidden border-[#5b212a] ${
                    isPhone ? 'h-3' : 'h-3.5'
                  }`}
                >
                  <div
                    className="rpg-bar-hp h-full transition-[width] duration-150"
                    style={{ width: `${hpPct}%` }}
                  />
                  <span
                    data-testid="hud-hp-value"
                    className="pointer-events-none absolute inset-0 flex items-center justify-end pr-1.5 font-mono text-[9.5px] leading-none font-bold tabular-nums text-[#f8fafc] [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]"
                  >
                    {combat.hp}/{combat.maxHealth}
                  </span>
                </div>
              </div>

              {/* Sleek Mana Bar (Icon + Slim Track + Overlaid Tabular Value) */}
              <div
                className="mb-1 flex items-center gap-1.5"
                title={`Mana: ${combat.mana}/${combat.maxMana} (+${combat.manaRegenPerSec.toFixed(1)}/sn${combat.inCombat ? ', Savaşta' : ''})`}
              >
                <span aria-hidden="true" className="w-3 shrink-0 text-center text-[10px] leading-none text-[#60a5fa]">
                  ✦
                </span>
                <div
                  className={`rpg-bar-track relative flex-1 overflow-hidden border-[#1d3a5c] ${
                    isPhone ? 'h-3' : 'h-3.5'
                  }`}
                >
                  <div
                    className="rpg-bar-mana h-full transition-[width] duration-150"
                    style={{ width: `${manaPct}%` }}
                  />
                  <span
                    data-testid="hud-mana-value"
                    className="pointer-events-none absolute inset-0 flex items-center justify-end pr-1.5 font-mono text-[9.5px] leading-none font-bold tabular-nums text-[#f8fafc] [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]"
                  >
                    {combat.mana}/{combat.maxMana}
                  </span>
                </div>
                <span
                  data-testid="hud-mana-regen"
                  data-in-combat={combat.inCombat ? 'true' : 'false'}
                  className="sr-only"
                >
                  +{combat.manaRegenPerSec.toFixed(1)}/sn
                </span>
              </div>

              {/* Breath Bar (visible only while submerged or breath < 100%) */}
              {(combat.isSubmerged || (combat.breathPercent ?? 100) < 100) && (
                <div className="mb-1 flex items-center gap-1.5" data-testid="hud-breath-bar">
                  <span aria-hidden="true" className="w-3 shrink-0 text-center text-[10px] leading-none text-[#67e8f9]">
                    🫧
                  </span>
                  <div className="rpg-bar-track relative h-3 flex-1 overflow-hidden border-[#0284c7]">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        (combat.breathPercent ?? 100) <= 25 ? 'rpg-bar-hp' : 'rpg-bar-breath'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, combat.breathPercent ?? 100))}%` }}
                    />
                    <span
                      data-testid="hud-breath-value"
                      className="pointer-events-none absolute inset-0 flex items-center justify-end pr-1.5 font-mono text-[9px] leading-none font-bold tabular-nums text-[#e0f2fe] [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]"
                    >
                      {(combat.waterBreathingRemainingMs ?? 0) > 0
                        ? `${Math.ceil((combat.waterBreathingRemainingMs ?? 0) / 1000)}s`
                        : `%${combat.breathPercent ?? 100}`}
                    </span>
                  </div>
                </div>
              )}

              {/* Single Compact Bottom Row: Coins + Ancient Tokens (left) | Dash & Special Mini Icons (right) */}
              {!isPhone && !isCompactViewport && (
                <div className="mt-1 flex items-center justify-between gap-1.5 border-t border-[#22324f]/80 pt-1 font-mono text-[9.5px] tabular-nums">
                  <div
                    data-testid="hud-wallet"
                    data-copper={combat.wallet.copper}
                    data-ancient-tokens={combat.wallet.ancientTokens}
                    className="flex min-w-0 items-center gap-1.5"
                  >
                    <div
                      data-testid="hud-wallet-coins"
                      className="flex items-center gap-1 font-bold"
                      title={`Cüzdan: ${formatCopperCoins(combat.wallet.copper)}`}
                    >
                      {walletBreakdown.gold > 0 && (
                        <span className="text-[#fbbf24]">{walletBreakdown.gold}A</span>
                      )}
                      {(walletBreakdown.silver > 0 || walletBreakdown.gold > 0) && (
                        <span className="text-[#cbd5e1]">{walletBreakdown.silver}G</span>
                      )}
                      <span className="text-[#fb923c]">{walletBreakdown.copper}B</span>
                    </div>
                    <span
                      data-testid="hud-wallet-tokens"
                      className="font-bold text-[#c4b5fd]"
                      title={`Kadim Para: ${combat.wallet.ancientTokens} (Ölümde kaybedilmez)`}
                    >
                      ◈{combat.wallet.ancientTokens}
                    </span>
                  </div>

                  <div data-testid="hud-cooldowns" className="flex shrink-0 items-center gap-1">
                    <span
                      data-testid="hud-dash-badge"
                      title={
                        combat.isInvulnerable
                          ? 'Atılma: Dokunulmazlık (Shift)'
                          : dashReady
                            ? 'Atılma Hazır (Shift)'
                            : `Atılma Bekleme: ${(combat.dashCooldownRemainingMs / 1000).toFixed(1)}s`
                      }
                      className={`inline-flex h-4 min-w-5 items-center justify-center border px-1 text-[9px] font-extrabold transition-colors ${
                        combat.isInvulnerable
                          ? 'border-[#38bdf8] bg-[#0c3147] text-[#e0f2fe] shadow-[0_0_6px_rgba(56,189,248,0.65)]'
                          : dashReady
                            ? 'border-[#34d399]/80 bg-[#0d2d25] text-[#6ee7b7] shadow-[0_0_5px_rgba(52,211,153,0.45)]'
                            : 'border-[#334155] bg-[#11192b] text-[#7c90ad]'
                      }`}
                    >
                      {combat.isInvulnerable
                        ? '✦'
                        : dashReady
                          ? '⚡'
                          : `${(combat.dashCooldownRemainingMs / 1000).toFixed(1)}`}
                    </span>
                    <span
                      data-testid="hud-special-badge"
                      title={
                        combat.isParryWindow
                          ? 'Kusursuz Savuşturma!'
                          : combat.isBlocking
                            ? 'Kalkan Bloku Aktif'
                            : specialReady
                              ? `${combat.activeWeaponType === 'shield' ? 'Kalkan' : 'Özel Saldırı'} Hazır (Sağ Tık)`
                              : `Özel Bekleme: ${(combat.specialCooldownRemainingMs / 1000).toFixed(1)}s`
                      }
                      className={`inline-flex h-4 min-w-5 items-center justify-center border px-1 text-[9px] font-extrabold transition-colors ${
                        combat.isParryWindow
                          ? 'border-[#fde047] bg-[#3d310c] text-[#fef08a] shadow-[0_0_6px_rgba(250,204,21,0.7)]'
                          : combat.isBlocking
                            ? 'border-[#60a5fa] bg-[#13294a] text-[#bfdbfe]'
                            : specialReady
                              ? 'border-[#f2b749]/80 bg-[#2c210b] text-[#fde68a] shadow-[0_0_5px_rgba(242,183,73,0.4)]'
                              : 'border-[#334155] bg-[#11192b] text-[#7c90ad]'
                      }`}
                    >
                      {combat.isParryWindow
                        ? '★'
                        : combat.isBlocking
                          ? '🛡'
                          : specialReady
                            ? combat.activeWeaponType === 'shield'
                              ? '🛡'
                              : '⚔'
                            : `${(combat.specialCooldownRemainingMs / 1000).toFixed(1)}`}
                    </span>
                  </div>
                </div>
              )}

              {/* Active Player Status Effects, Fire Resist & Water Breathing Potion Buffs */}
              {(combat.activeStatusEffects.length > 0 ||
                combat.fireResistRemainingMs > 0 ||
                (combat.waterBreathingRemainingMs ?? 0) > 0) && (
                <div
                  data-testid="hud-status-effects"
                  className="mt-1 flex flex-wrap gap-1 border-t border-[#22324f]/80 pt-1 font-mono text-[9px] tabular-nums"
                >
                  {combat.activeStatusEffects.map((effect) => {
                    const meta = STATUS_EFFECT_META[effect.id];
                    const iconUrl = assetRegistry.getIconDataUrl(meta.iconKey);
                    return (
                      <div
                        key={effect.id}
                        data-testid={`hud-status-${effect.id}`}
                        title={`${meta.label} (${(effect.remainingMs / 1000).toFixed(1)}s)`}
                        style={{ borderColor: meta.colorHex }}
                        className="flex items-center gap-0.5 border bg-[#0d172a]/90 px-1 py-0.2"
                      >
                        {iconUrl && (
                          <img
                            src={iconUrl}
                            alt={meta.label}
                            width={12}
                            height={12}
                            draggable={false}
                            className="h-3 w-3 shrink-0 [image-rendering:pixelated]"
                          />
                        )}
                        <span className="text-[#cbd8eb]">
                          {(effect.remainingMs / 1000).toFixed(0)}s
                        </span>
                      </div>
                    );
                  })}
                  {combat.fireResistRemainingMs > 0 && (
                    <div
                      data-testid="hud-buff-fire-resist"
                      title={`Ateş Direnci +%50 (${Math.ceil(combat.fireResistRemainingMs / 1000)}s)`}
                      className="flex items-center gap-0.5 border border-[#f97316]/80 bg-[#2c1509]/90 px-1 py-0.2 text-[#fdba74]"
                    >
                      <span>🔥</span>
                      <span className="text-[#fde68a]">
                        {Math.ceil(combat.fireResistRemainingMs / 1000)}s
                      </span>
                    </div>
                  )}
                  {(combat.waterBreathingRemainingMs ?? 0) > 0 && (
                    <div
                      data-testid="hud-buff-water-breathing"
                      title={`Su Altı Nefes (${Math.ceil((combat.waterBreathingRemainingMs ?? 0) / 1000)}s)`}
                      className="flex items-center gap-0.5 border border-[#06b6d4]/80 bg-[#082f49]/90 px-1 py-0.2 text-[#67e8f9]"
                    >
                      <span>🫧</span>
                      <span className="text-[#cffafe]">
                        {Math.ceil((combat.waterBreathingRemainingMs ?? 0) / 1000)}s
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {autoSaveBadgeVisible && (
            <div
              role="status"
              data-testid="hud-autosave-indicator"
              className="flex items-center gap-1 border border-[#10b981]/80 bg-[#0b261f]/85 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#a7f3d0]"
            >
              <span aria-hidden="true">💾</span>
              <span>Kaydedildi</span>
            </div>
          )}

          {/* Compact HUD Active Food Buff Bar */}
          {snapshot.state === 'PLAYING' &&
            !isAnyModalOpen &&
            !isDead &&
            (() => {
              const activeFoodBuffs =
                lifeSystems.activeFoodBuffs && lifeSystems.activeFoodBuffs.length > 0
                  ? lifeSystems.activeFoodBuffs
                  : lifeSystems.activeMealBuff
                    ? [lifeSystems.activeMealBuff]
                    : [];
              if (activeFoodBuffs.length === 0) {
                return null;
              }
              return (
                <div
                  data-testid="hud-meal-buff"
                  data-meal-id={activeFoodBuffs[0].itemId}
                  data-buff-count={activeFoodBuffs.length}
                  aria-label="Aktif Yemek Etkileri"
                  className={`pointer-events-auto flex flex-wrap items-center gap-1 ${
                    isCompactViewport ? 'max-w-44' : 'max-w-52'
                  }`}
                >
                  {activeFoodBuffs.map((mealBuff) => {
                    const mealDef = getItemById(mealBuff.itemId);
                    const mealIconUrl = mealDef
                      ? assetRegistry.getIconDataUrl(mealDef.iconKey)
                      : null;
                    const summary = formatMealBuffSummary(mealBuff);
                    const remSec = Math.max(0, Math.ceil(mealBuff.remainingMs / 1000));
                    const tooltipText = summary
                      ? `${mealBuff.name} (${formatEventCountdown(remSec)})\n${summary}`
                      : `${mealBuff.name} (${formatEventCountdown(remSec)})`;
                    return (
                      <div
                        key={mealBuff.itemId}
                        title={tooltipText}
                        data-testid={`hud-food-buff-${mealBuff.itemId}`}
                        className="group relative flex items-center gap-1 border border-[#d97706]/80 bg-[#1e1206]/85 px-1 py-0.5 font-mono text-[9px] tabular-nums"
                      >
                        {mealIconUrl && mealDef && (
                          <img
                            src={mealIconUrl}
                            alt={mealBuff.name}
                            width={13}
                            height={13}
                            draggable={false}
                            onError={(e) =>
                              assetRegistry.handleIconImgError(mealDef.iconKey, e.currentTarget)
                            }
                            className="h-3 w-3 shrink-0 object-contain [image-rendering:pixelated]"
                          />
                        )}
                        <span
                          data-testid="hud-meal-buff-timer"
                          className="font-bold text-[#fef3c7]"
                        >
                          {formatEventCountdown(remSec)}
                        </span>
                        <div className="pointer-events-none absolute top-full left-0 z-40 mt-1 hidden w-48 border border-[#f59e0b] bg-[#130d06]/98 px-2 py-1.5 text-left shadow-lg group-hover:block">
                          <div className="font-sans text-[10.5px] font-bold text-[#fde68a]">
                            {mealBuff.name}
                          </div>
                          {summary && (
                            <div className="mt-0.5 font-sans text-[9.5px] leading-snug text-[#fbbf24]">
                              {summary}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          {/* Frameless Minimal Quest Tracker (1-click collapsible, translucent) */}
          {snapshot.state === 'PLAYING' &&
            !isAnyModalOpen &&
            !isDead &&
            !isCompactViewport &&
            trackedQuestViews.length > 0 && (
              <aside
                aria-label="Görev Takibi"
                data-testid="hud-quest-tracker"
                data-collapsed={questTrackerCollapsed ? 'true' : 'false'}
                className="pointer-events-auto w-52 border-l-2 border-[#f2b749]/75 bg-[#0b1220]/55 px-2 py-1 text-[#e7eef8] select-none transition-colors hover:bg-[#0b1220]/75"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-quest-tracker-toggle"
                  aria-expanded={!questTrackerCollapsed}
                  title={questTrackerCollapsed ? 'Görev takibini genişlet' : 'Görev takibini daralt'}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setQuestTrackerCollapsed((prev) => !prev);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-1 text-left font-mono text-[9.5px] font-bold tracking-wide text-[#fde68a]/90 hover:text-white"
                >
                  <span className="flex items-center gap-1">
                    <span aria-hidden="true">📜</span>
                    <span>Görevler ({trackedQuestViews.length})</span>
                  </span>
                  <span aria-hidden="true" className="text-[#9fb2cf]">
                    {questTrackerCollapsed ? '▸' : '▾'}
                  </span>
                </button>
                {!questTrackerCollapsed && (
                  <div className="mt-1 space-y-1">
                    {trackedQuestViews.map((q) => {
                      const isReady = q.progress.status === 'ready_to_claim';
                      const activeObj =
                        q.definition.objectives.find(
                          (o) => (q.progress.objectiveCounts[o.id] ?? 0) < o.requiredCount
                        ) ?? q.definition.objectives[0];
                      const objCurr = activeObj
                        ? Math.min(
                            activeObj.requiredCount,
                            q.progress.objectiveCounts[activeObj.id] ?? 0
                          )
                        : 0;
                      return (
                        <div
                          key={q.definition.id}
                          data-testid={`hud-tracked-quest-${q.definition.id}`}
                          className={`pl-1 ${
                            isReady
                              ? 'border-l border-[#10b981]'
                              : 'border-l border-[#334666]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-[10px] font-semibold text-[#f4f7fb] [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
                              {q.definition.title}
                            </span>
                            {isReady && (
                              <span className="shrink-0 font-mono text-[8.5px] font-bold text-[#6ee7b7]">
                                ✓ ÖDÜL
                              </span>
                            )}
                          </div>
                          {activeObj && !isReady && (
                            <div className="flex items-center justify-between gap-1.5 font-mono text-[9px] text-[#b7c7df]">
                              <span className="truncate">{activeObj.description}</span>
                              <span className="shrink-0 tabular-nums font-bold text-[#fde68a]">
                                {objCurr}/{activeObj.requiredCount}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </aside>
            )}

          {/* Frameless Minimal Recipe Tracker (1-click collapsible, translucent) */}
          {snapshot.state === 'PLAYING' &&
            !isAnyModalOpen &&
            !isDead &&
            !isCompactViewport &&
            crafting.trackedRecipes.length > 0 && (
              <aside
                aria-label="Tarif Takibi"
                data-testid="hud-recipe-tracker"
                data-collapsed={recipeTrackerCollapsed ? 'true' : 'false'}
                className="pointer-events-auto w-52 border-l-2 border-[#34d399]/75 bg-[#0b1220]/55 px-2 py-1 text-[#e7eef8] select-none transition-colors hover:bg-[#0b1220]/75"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-recipe-tracker-toggle"
                  aria-expanded={!recipeTrackerCollapsed}
                  title={recipeTrackerCollapsed ? 'Tarif takibini genişlet' : 'Tarif takibini daralt'}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setRecipeTrackerCollapsed((prev) => !prev);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-1 text-left font-mono text-[9.5px] font-bold tracking-wide text-[#a7f3d0]/90 hover:text-white"
                >
                  <span className="flex items-center gap-1">
                    <span aria-hidden="true">⚒</span>
                    <span>Tarifler ({crafting.trackedRecipes.length})</span>
                  </span>
                  <span aria-hidden="true" className="text-[#9fb2cf]">
                    {recipeTrackerCollapsed ? '▸' : '▾'}
                  </span>
                </button>
                {!recipeTrackerCollapsed && (
                  <div className="mt-1 space-y-1.5">
                    {crafting.trackedRecipes.map((tracked) => {
                      const outDef = getItemById(tracked.outputItemId);
                      const outIcon = outDef ? assetRegistry.getIconDataUrl(outDef.iconKey) : null;
                      const isReady = tracked.status === 'craftable';
                      return (
                        <div
                          key={tracked.recipeId}
                          data-testid={`tracked-recipe-${tracked.recipeId}`}
                          className="border-l border-[#2d4561]/80 pl-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex min-w-0 items-center gap-1">
                              {outIcon && outDef && (
                                <img
                                  src={outIcon}
                                  alt={outDef.name}
                                  width={14}
                                  height={14}
                                  draggable={false}
                                  onError={(e) =>
                                    assetRegistry.handleIconImgError(
                                      outDef.iconKey,
                                      e.currentTarget
                                    )
                                  }
                                  className="h-3.5 w-3.5 shrink-0 object-contain [image-rendering:pixelated]"
                                />
                              )}
                              <span className="truncate text-[10px] font-semibold text-[#f4f7fb]">
                                {outDef?.name ?? tracked.outputItemId}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {isReady && (
                                <span className="font-mono text-[8.5px] font-bold text-[#6ee7b7]">
                                  ✓
                                </span>
                              )}
                              <button
                                type="button"
                                tabIndex={-1}
                                aria-label="Takibi Kaldır"
                                onClick={(event) => {
                                  event.currentTarget.blur();
                                  eventBus.emit('UI_COMMAND', {
                                    type: 'CRAFTING_TOGGLE_TRACK',
                                    recipeId: tracked.recipeId,
                                  });
                                }}
                                className="cursor-pointer px-0.5 font-mono text-[10px] text-[#8da3c4] hover:text-white"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                          <div className="mt-0.5 space-y-0.5 pl-4 font-mono text-[9px]">
                            {tracked.ingredients.map((ing) => {
                              const ingDef = getItemById(ing.itemId);
                              const ok = ing.available >= ing.required;
                              return (
                                <div
                                  key={ing.itemId}
                                  className="flex items-center justify-between gap-1.5"
                                >
                                  <span className="truncate text-[#a9bbd6]">
                                    {ingDef?.name ?? ing.itemId}
                                  </span>
                                  <span
                                    className={`tabular-nums font-bold ${
                                      ok ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                                    }`}
                                  >
                                    {ing.available}/{ing.required}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </aside>
            )}
        </div>

        {/* TOP-CENTER MINIMAL TRANSLUCENT WORLD BAR (Biome · Clock · Weather/Env Icons) */}
        {!isPhone && !isCompactViewport && (
          <div
            data-testid="hud-coords"
            title={`${biomeDef.name} · Element: ${elementName} · Katman: ${layerLabel} · ${clockLabel} (${phaseLabel})`}
            className={`pointer-events-auto flex items-center whitespace-nowrap border border-[#2b3f63]/80 bg-[#0b1220]/74 font-mono tabular-nums text-[#e7eef8] shadow-[0_2px_0_rgba(5,9,18,0.55)] ${
              isTablet ? 'h-7 gap-1.5 px-2 text-[10px]' : 'h-7 gap-2 px-2.5 text-[10.5px]'
            }`}
            style={
              hudScale !== 1
                ? { transform: `scale(${hudScale})`, transformOrigin: 'top center' }
                : undefined
            }
          >
            <div className="flex items-center gap-1.5">
              <span
                data-testid="hud-element"
                aria-label={`Element: ${elementName}`}
                title={`Baskın Element: ${elementName} · Katman: ${layerLabel}`}
                style={{ backgroundColor: ELEMENT_DOT_COLOR[snapshot.dominantElement] }}
                className="inline-block h-2 w-2 shrink-0 border border-black/60"
              />
              <span
                data-testid="hud-biome"
                className="font-sans text-[11px] font-bold tracking-wide text-[#f8fafc]"
              >
                {biomeDef.name}
              </span>
              <span data-testid="hud-layer" className="sr-only">
                {layerLabel}
              </span>
            </div>

            <span className="text-[#4a6085]" aria-hidden="true">
              ·
            </span>

            <span
              data-testid="hud-clock"
              title={`${clockLabel} · ${phaseLabel} · Gün ${snapshot.gameTime.day}`}
              className={`flex items-center gap-1 text-[10.5px] font-bold ${
                snapshot.gameTime.isNight ? 'text-[#93c5fd]' : 'text-[#fde68a]'
              }`}
            >
              <span aria-hidden="true">{snapshot.gameTime.isNight ? '🌙' : '☀'}</span>
              <span>{clockLabel}</span>
            </span>

            {(snapshot.worldLayer === 'surface' || snapshot.worldLayer === 'sky') && (
              <span
                data-testid="hud-weather-badge"
                title={`Hava Durumu: ${WEATHER_METADATA[snapshot.effectiveWeather].label}`}
                style={{ color: WEATHER_METADATA[snapshot.effectiveWeather].accentHex }}
                className="text-xs leading-none"
              >
                {WEATHER_METADATA[snapshot.effectiveWeather].icon}
              </span>
            )}

            {snapshot.biomeEnvironmentBadge && (
              <span
                data-testid="hud-biome-env-badge"
                title={`${snapshot.biomeEnvironmentBadge.label}: ${snapshot.biomeEnvironmentBadge.detail}`}
                style={{
                  borderColor: snapshot.biomeEnvironmentBadge.accentHex,
                  color: snapshot.biomeEnvironmentBadge.accentHex,
                }}
                className="inline-flex h-4 w-4 items-center justify-center border bg-[#0b1322]/90 text-[10px] leading-none"
              >
                {snapshot.biomeEnvironmentBadge.icon}
              </span>
            )}
          </div>
        )}

        {/* TOP-RIGHT SLEEK ICON-ONLY MENU BAR */}
        <div
          className="relative flex items-center gap-1"
          style={
            hudScale !== 1
              ? { transform: `scale(${hudScale})`, transformOrigin: 'top right' }
              : undefined
          }
        >
          {/* Compact Mobile World Info Pill */}
          {isCompactViewport && (
            <div
              data-testid="hud-coords"
              title={`${biomeDef.name} · ${elementName} · ${layerLabel} · ${clockLabel}`}
              className="pointer-events-auto flex h-7 items-center gap-1.5 whitespace-nowrap border border-[#2b3f63]/80 bg-[#0b1220]/76 px-2 font-mono text-[10px] tabular-nums text-[#e7eef8]"
            >
              <span
                data-testid="hud-element"
                style={{ backgroundColor: ELEMENT_DOT_COLOR[snapshot.dominantElement] }}
                className="inline-block h-1.5 w-1.5 shrink-0"
              />
              <span data-testid="hud-biome" className="hidden font-sans font-bold md:inline">
                {biomeDef.name}
              </span>
              <span
                data-testid="hud-clock"
                className={`font-bold ${
                  snapshot.gameTime.isNight ? 'text-[#93c5fd]' : 'text-[#fde68a]'
                }`}
              >
                {snapshot.gameTime.isNight ? '🌙' : '☀'} {clockLabel}
              </span>
              {(snapshot.worldLayer === 'surface' || snapshot.worldLayer === 'sky') && (
                <span
                  data-testid="hud-weather-badge"
                  title={WEATHER_METADATA[snapshot.effectiveWeather].label}
                  style={{ color: WEATHER_METADATA[snapshot.effectiveWeather].accentHex }}
                  className="text-[11px] leading-none"
                >
                  {WEATHER_METADATA[snapshot.effectiveWeather].icon}
                </span>
              )}
            </div>
          )}

          {snapshot.state === 'PLAYING' && useCompactTopMenu && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-mobile-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-label="Oyun Menüsü Çekmecesini Aç veya Kapat"
              onClick={(event) => {
                event.currentTarget.blur();
                setMobileMenuOpen((prev) => !prev);
              }}
              className={`pointer-events-auto relative flex h-7 cursor-pointer items-center justify-center gap-1 border px-2 font-mono text-[10px] font-bold tracking-wider whitespace-nowrap transition-colors ${
                mobileMenuOpen
                  ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                  : 'border-[#2b3f63]/85 bg-[#0b1220]/78 text-[#fde68a] hover:border-[#f2b749]'
              }`}
            >
              <span>☰</span>
              {quests.readyToClaimCount > 0 && (
                <span className="bg-[#10b981] px-1 text-[8.5px] font-extrabold text-[#052e16]">
                  {quests.readyToClaimCount}
                </span>
              )}
            </button>
          )}

          {snapshot.state === 'PLAYING' && !useCompactTopMenu && (
            <nav
              aria-label="Oyun Kısayol Çubuğu"
              className="pointer-events-auto flex h-7 items-center gap-0.5 border border-[#2b3f63]/80 bg-[#0b1220]/76 px-0.5 shadow-[0_2px_0_rgba(5,9,18,0.55)]"
            >
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-inventory-btn"
                aria-expanded={isInventoryOpen}
                aria-label="Envanter ve Ekipman Panelini Aç veya Kapat"
                title="Envanter & Ekipman (I)"
                onClick={onToggleInventory}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isInventoryOpen
                    ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                    : 'border-transparent text-[#e2ecf9] hover:border-[#4b6a9c] hover:bg-[#172642]'
                }`}
              >
                <span aria-hidden="true">🎒</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  I
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-crafting-btn"
                aria-expanded={isCraftingOpen}
                aria-label="Üretim ve Tarifler Panelini Aç veya Kapat"
                title="Üretim & Tarifler (C)"
                onClick={onToggleCrafting}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isCraftingOpen
                    ? 'border-[#4ade80] bg-[#10382d] text-[#a7f3d0]'
                    : 'border-transparent text-[#a7f3d0] hover:border-[#4ade80]/70 hover:bg-[#142d2b]'
                }`}
              >
                <span aria-hidden="true">⚒</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  C
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-spellbook-btn"
                aria-expanded={isSpellbookOpen}
                aria-label="Büyü Kitabı ve Element Kombo Rehberini Aç veya Kapat"
                title="Büyü Kitabı (B)"
                onClick={onToggleSpellbook}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isSpellbookOpen
                    ? 'border-[#38bdf8] bg-[#0e3a5c] text-[#e0f2fe]'
                    : 'border-transparent text-[#7dd3fc] hover:border-[#38bdf8]/70 hover:bg-[#102944]'
                }`}
              >
                <span aria-hidden="true">📖</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  B
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-map-btn"
                aria-expanded={isMapOpen}
                aria-label="Dünya Haritası ve Keşif Günlüğünü Aç veya Kapat"
                title="Dünya Haritası (M)"
                onClick={onToggleMap}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isMapOpen
                    ? 'border-[#38bdf8] bg-[#0e3a5c] text-[#e0f2fe]'
                    : 'border-transparent text-[#93c5fd] hover:border-[#60a5fa]/70 hover:bg-[#142646]'
                }`}
              >
                <span aria-hidden="true">🗺</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  M
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-quest-btn"
                aria-expanded={isQuestOpen}
                aria-label="Görev Günlüğünü Aç veya Kapat"
                title="Görev Günlüğü (J)"
                onClick={onToggleQuest}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isQuestOpen
                    ? 'border-[#c084fc] bg-[#2f164f] text-[#f3e8ff]'
                    : quests.readyToClaimCount > 0
                      ? 'border-[#10b981] bg-[#0d2d24] text-[#6ee7b7]'
                      : 'border-transparent text-[#c4b5fd] hover:border-[#c084fc]/70 hover:bg-[#21183d]'
                }`}
              >
                <span aria-hidden="true">📜</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  J
                </span>
                {quests.readyToClaimCount > 0 && (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex h-3.5 min-w-3.5 items-center justify-center bg-[#10b981] px-0.5 font-mono text-[8px] font-extrabold text-[#052e16]">
                    {quests.readyToClaimCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-npc-btn"
                aria-expanded={isNpcOpen}
                aria-label="Yerleşim ve NPC Panelini Aç veya Kapat"
                title="Yerleşim & NPC (N)"
                onClick={onToggleNpc}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isNpcOpen
                    ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                    : 'border-transparent text-[#fde68a] hover:border-[#f2b749]/70 hover:bg-[#2a2112]'
                }`}
              >
                <span aria-hidden="true">🏠</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  N
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-collection-btn"
                aria-expanded={isCollectionOpen}
                aria-label="Kadim Kodeks Merkezini Aç veya Kapat"
                title="Kadim Kodeks (K)"
                onClick={onToggleCollection}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  isCollectionOpen
                    ? 'border-[#e879f9] bg-[#4a1d6a] text-[#fdf4ff]'
                    : 'border-transparent text-[#e879f9] hover:border-[#e879f9]/70 hover:bg-[#2b153c]'
                }`}
              >
                <span aria-hidden="true">✦</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  K
                </span>
              </button>

              {onToggleAchievements && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-achievements-btn"
                  aria-expanded={isAchievementsOpen}
                  aria-label="Başarımları Aç veya Kapat"
                  title={`Başarımlar (${snapshot.achievements.unlockedIds.length}/${TOTAL_ACHIEVEMENTS})`}
                  onClick={onToggleAchievements}
                  className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                    isAchievementsOpen
                      ? 'border-[#f59e0b] bg-[#3b280b] text-[#fef08a]'
                      : 'border-transparent text-[#fde68a] hover:border-[#f59e0b]/70 hover:bg-[#2a1e0c]'
                  }`}
                >
                  <span aria-hidden="true">🏆</span>
                </button>
              )}

              <span className="mx-0.5 h-4 w-px bg-[#2b3f63]/80" aria-hidden="true" />

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-help-btn"
                aria-expanded={isHelpOpen}
                aria-label="Kontroller ve Yardım"
                title="Kontroller & Yardım (H)"
                onClick={onToggleHelp}
                className={`group relative flex h-6 w-6 cursor-pointer items-center justify-center border font-mono text-[11px] font-extrabold transition-colors ${
                  isHelpOpen
                    ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                    : 'border-transparent text-[#fde68a] hover:border-[#f2b749]/70 hover:bg-[#1c2842]'
                }`}
              >
                <span>?</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[7px] leading-none font-bold opacity-55 group-hover:opacity-95">
                  H
                </span>
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-settings-btn"
                  aria-label="Ayarlar"
                  title="Ayarlar"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenSettings();
                  }}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center border border-transparent text-xs text-[#cbd8eb] transition-colors hover:border-[#60a5fa]/70 hover:bg-[#172642] hover:text-white"
                >
                  ⚙
                </button>
              )}
            </nav>
          )}

          {/* Consolidated Developer / Playtest Trigger */}
          {devToolsEnabled && playtestPluginEnabled && onTogglePlaytest ? (
            <div className="relative">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-dev-menu-btn"
                aria-expanded={devMenuOpen}
                aria-label="Geliştirici Araçları Menüsü"
                title={`Geliştirici Araçları · DevTools (${devLabel}) & Playtest`}
                onClick={(event) => {
                  event.currentTarget.blur();
                  setDevMenuOpen((prev) => !prev);
                }}
                className={`pointer-events-auto relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  devMenuOpen || isDevToolsOpen || isPlaytestOpen
                    ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                    : errorCount > 0
                      ? 'border-[#d97706] bg-[#2a1c08]/85 text-[#fbbf24]'
                      : 'border-[#2b3f63]/80 bg-[#0b1220]/76 text-[#cbd8eb] hover:border-[#f2b749] hover:text-white'
                }`}
              >
                <span aria-hidden="true">🛠</span>
                {(errorCount > 0 || snapshot.playtest?.autoBotEnabled) && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 border border-[#0b1220] ${
                      errorCount > 0 ? 'bg-[#f59e0b]' : 'bg-[#4ade80]'
                    }`}
                  />
                )}
              </button>
              {devMenuOpen && (
                <div
                  data-testid="hud-dev-menu-popover"
                  className="pointer-events-auto absolute top-8 right-0 z-30 flex w-36 flex-col gap-1 border border-[#3c5278] bg-[#0d1628]/96 p-1.5 shadow-[0_6px_0_rgba(5,9,18,0.85)]"
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="devtools-toggle-btn"
                    aria-expanded={isDevToolsOpen}
                    onClick={(event) => {
                      setDevMenuOpen(false);
                      onToggleDevTools(event);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                      isDevToolsOpen
                        ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                        : 'border-[#2b3f63] bg-[#131f36] text-[#e7eef8] hover:border-[#f2b749]'
                    }`}
                  >
                    <span>🛠 DevTools</span>
                    <span className="text-[9px] text-[#9fb2cf]">
                      {errorCount > 0 ? `!${errorCount}` : devLabel}
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="playtest-toggle-btn"
                    aria-expanded={isPlaytestOpen}
                    onClick={(event) => {
                      setDevMenuOpen(false);
                      onTogglePlaytest(event);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                      isPlaytestOpen
                        ? 'border-[#4ade80] bg-[#143322] text-[#bbf7d0]'
                        : 'border-[#2b3f63] bg-[#131f36] text-[#a7f3d0] hover:border-[#4ade80]'
                    }`}
                  >
                    <span>🧪 Playtest</span>
                    {snapshot.playtest?.autoBotEnabled && (
                      <span className="h-1.5 w-1.5 bg-[#4ade80]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : devToolsEnabled ? (
            <button
              type="button"
              tabIndex={-1}
              data-testid="devtools-toggle-btn"
              aria-expanded={isDevToolsOpen}
              aria-label="DevTools Panelini Aç veya Kapat"
              title={errorCount > 0 ? `DevTools (${devLabel}) · ${errorCount} Hata` : `DevTools (${devLabel})`}
              onClick={onToggleDevTools}
              className={`pointer-events-auto relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border text-xs transition-colors ${
                isDevToolsOpen
                  ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                  : errorCount > 0
                    ? 'border-[#d97706] bg-[#2a1c08]/85 text-[#fbbf24]'
                    : 'border-[#2b3f63]/80 bg-[#0b1220]/76 text-[#e7eef8] hover:border-[#f2b749]'
              }`}
            >
              <span aria-hidden="true">🛠</span>
              {errorCount > 0 && (
                <span className="pointer-events-none absolute -top-1 -right-1 bg-[#f59e0b] px-1 font-mono text-[8px] font-extrabold text-[#1c1002]">
                  {errorCount}
                </span>
              )}
            </button>
          ) : playtestPluginEnabled && onTogglePlaytest ? (
            <button
              type="button"
              tabIndex={-1}
              data-testid="playtest-toggle-btn"
              aria-expanded={isPlaytestOpen}
              aria-label="Playtest & Oto-Test Eklentisini Aç veya Kapat"
              title="Playtest & Oto-Test Çekmecesi"
              onClick={onTogglePlaytest}
              className={`pointer-events-auto relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border text-xs transition-colors ${
                isPlaytestOpen
                  ? 'border-[#4ade80] bg-[#143322] text-[#bbf7d0]'
                  : snapshot.playtest?.autoBotEnabled
                    ? 'border-[#22c55e] bg-[#0f291c] text-[#86efac]'
                    : 'border-[#2b3f63]/80 bg-[#0b1220]/76 text-[#a7f3d0] hover:border-[#4ade80]'
              }`}
            >
              <span aria-hidden="true">🧪</span>
              {snapshot.playtest?.autoBotEnabled && (
                <span className="pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 bg-[#4ade80]" aria-hidden="true" />
              )}
            </button>
          ) : null}

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-mute-btn"
            aria-pressed={muted}
            aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
            title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
            onClick={onToggleMute}
            className={`pointer-events-auto flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border text-xs transition-colors ${
              muted
                ? 'border-[#ef4444]/85 bg-[#2f1016]/85 text-[#fca5a5]'
                : 'border-[#2b3f63]/80 bg-[#0b1220]/76 text-[#bae6fd] hover:border-[#60a5fa]'
            }`}
          >
            {muted ? '🔇' : '🔊'}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Duraklat"
            title={`Duraklat (${pauseLabel})`}
            onClick={onTogglePause}
            className="pointer-events-auto flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-[#2b3f63]/80 bg-[#0b1220]/76 text-[#e7eef8] transition-colors hover:border-[#f2b749] hover:text-[#f2b749]"
          >
            <PauseIcon />
          </button>

          {/* Compact Phone & Tablet Menu Drawer */}
          {snapshot.state === 'PLAYING' && useCompactTopMenu && mobileMenuOpen && (
            <nav
              aria-label="Mobil Oyun Menüsü"
              data-testid="hud-mobile-menu-drawer"
              className="pointer-events-auto absolute top-11 right-0 z-30 grid w-56 grid-cols-2 gap-1.5 border-2 border-[#3c5278] bg-[#0e1729]/98 p-2 shadow-[0_8px_0_rgba(5,9,18,0.9)]"
            >
              <button
                type="button"
                data-testid="mobile-menu-inventory"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleInventory(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#e7eef8] hover:border-[#f2b749]"
              >
                🎒 Envanter
              </button>
              <button
                type="button"
                data-testid="mobile-menu-crafting"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleCrafting(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#e7eef8] hover:border-[#f2b749]"
              >
                🔨 Üretim
              </button>
              <button
                type="button"
                data-testid="mobile-menu-map"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleMap(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#7dd3fc] hover:border-[#f2b749]"
              >
                🗺 Harita
              </button>
              <button
                type="button"
                data-testid="mobile-menu-quest"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleQuest(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#c4b5fd] hover:border-[#f2b749]"
              >
                📜 Görev{quests.readyToClaimCount > 0 ? ` (${quests.readyToClaimCount})` : ''}
              </button>
              <button
                type="button"
                data-testid="mobile-menu-npc"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleNpc(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#fde68a] hover:border-[#f2b749]"
              >
                🏠 Yerleşim
              </button>
              <button
                type="button"
                data-testid="mobile-menu-collection"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleCollection(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#e879f9] hover:border-[#f2b749]"
              >
                ✦ Kadim Kodeks
              </button>
              <button
                type="button"
                data-testid="hud-mobile-spellbook-btn"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleSpellbook(e);
                }}
                className={`${onToggleAchievements ? '' : 'col-span-2'} cursor-pointer border border-[#38bdf8] bg-[#0e263b] px-2 py-2 font-mono text-[11px] font-bold text-[#bae6fd] hover:border-[#f2b749] hover:text-white`}
              >
                📖 Büyü Kitabı
              </button>
              {onToggleAchievements && (
                <button
                  type="button"
                  data-testid="mobile-menu-achievements"
                  onClick={(e) => {
                    setMobileMenuOpen(false);
                    onToggleAchievements(e);
                  }}
                  className="cursor-pointer border border-[#f59e0b] bg-[#2b1f09] px-2 py-2 font-mono text-[11px] font-bold text-[#fde68a] hover:border-[#fef08a] hover:text-white"
                >
                  🏆 Başarımlar ({snapshot.achievements.unlockedIds.length}/{TOTAL_ACHIEVEMENTS})
                </button>
              )}
              <button
                type="button"
                data-testid="mobile-menu-help"
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  onToggleHelp(e);
                }}
                className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#fde68a] hover:border-[#f2b749]"
              >
                ? Yardım
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  data-testid="mobile-menu-settings"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setMobileMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="cursor-pointer border border-[#334666] bg-[#15223b] px-2 py-2 font-mono text-[11px] font-bold text-[#cbd8eb] hover:border-[#f2b749]"
                >
                  ⚙ Ayarlar
                </button>
              )}
            </nav>
          )}
        </div>
      </header>

      {/* Phase 6.4 World Event Banner (Cleanly avoids BossBar overlap) */}
      {hasEventBanner && (
        <div
          aria-label="Aktif Dünya Olayları"
          data-testid="hud-event-banner"
          className={`pointer-events-none fixed ${
            hasActiveBoss ? 'top-36' : 'top-16'
          } left-1/2 z-15 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 select-none`}
        >
          {activeEventList.map((ev) => {
            const meta = getEventBannerMeta(ev);
            const isUnderground = snapshot.worldLayer !== 'surface' && snapshot.worldLayer !== 'sky';
            const isSurfaceWeatherEvent =
              ev.eventId === 'blizzard_event' ||
              ev.eventId === 'thunderstorm_event' ||
              ev.eventId === 'blood_night' ||
              ev.eventId === 'meteor_shower' ||
              ev.eventId === 'elemental_storm';
            const displayLabel =
              isUnderground && isSurfaceWeatherEvent ? `${meta.label} (Yüzey)` : meta.label;
            return (
              <div
                key={`${ev.category}-${ev.eventId}`}
                data-testid={`hud-event-chip-${ev.eventId}`}
                data-phase={ev.phase}
                style={{ borderColor: meta.accentHex }}
                className="flex items-center gap-2 border-2 bg-[#0e1729]/95 px-3 py-1 font-mono text-xs text-[#f8fafc] shadow-[0_3px_0_rgba(6,10,18,0.85)]"
              >
                <span aria-hidden="true">{meta.icon}</span>
                <span className="font-sans font-bold" style={{ color: meta.accentHex }}>
                  {displayLabel}
                </span>
                <span className="border border-[#334666] bg-[#152238] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#cbd5e1]">
                  {ev.suppressedByBoss
                    ? 'BOSS'
                    : ev.phase === 'warning'
                      ? 'UYARI'
                      : 'AKTİF'}
                </span>
                <span className="tabular-nums font-bold text-[#fde68a]">
                  {formatEventCountdown(ev.remainingSec)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* v3.5.0 Dynamic World Event Bar (Blood Moon & Elemental Invasion) */}
      {snapshot.state === 'PLAYING' &&
        !isAnyModalOpen &&
        !isDead &&
        snapshot.worldEventState.activeEvent !== 'none' &&
        (() => {
          const evState = snapshot.worldEventState;
          const isBloodMoon = evState.activeEvent === 'blood_moon';
          const isInvasion = evState.activeEvent === 'elemental_invasion';
          const curMin = Math.floor(snapshot.gameTime.minuteOfDay) % 1440;
          const minsUntilDawn = curMin < 360 ? 360 - curMin : 1440 - curMin + 360;
          const invasionPct = getInvasionProgressPct(evState);
          const barTopClass = hasActiveBoss
            ? 'top-36'
            : hasEventBanner
              ? 'top-26'
              : isCompactViewport
                ? 'top-11'
                : 'top-14';
          return (
            <div
              role="status"
              aria-label={isBloodMoon ? 'Kanlı Ay Etkinliği' : 'Element İstilası Etkinliği'}
              data-testid="hud-world-event-bar"
              data-event-type={evState.activeEvent}
              data-invasion-pct={isInvasion ? invasionPct : undefined}
              className={`pointer-events-none fixed ${barTopClass} left-1/2 z-25 flex -translate-x-1/2 items-center gap-2 border-2 font-mono shadow-[0_4px_0_rgba(6,10,18,0.88)] select-none whitespace-nowrap ${
                isBloodMoon
                  ? 'border-[#e11d48] bg-[#2a0912]/95 text-[#ffe4e6]'
                  : 'border-[#a855f7] bg-[#1a0d2e]/95 text-[#f3e8ff]'
              } ${
                isCompactViewport
                  ? 'max-w-[calc(100vw-16px)] px-2.5 py-1 text-[10px]'
                  : 'px-3.5 py-1.5 text-xs'
              }`}
            >
              {isBloodMoon ? (
                <>
                  <span aria-hidden="true" className="text-sm leading-none">
                    🩸
                  </span>
                  <span className="font-sans font-extrabold tracking-wide text-[#fda4af]">
                    KANLI AY
                  </span>
                  <span className="text-[#fb7185]/70">·</span>
                  <span className="font-semibold text-[#fecdd3]">
                    {isCompactViewport
                      ? `Şafağa ${minsUntilDawn} dk`
                      : `Şafağa dek (Kalan: ${minsUntilDawn} dk)`}
                  </span>
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="text-sm leading-none">
                    ⚔
                  </span>
                  <span className="font-sans font-extrabold tracking-wide text-[#e9d5ff]">
                    ELEMENT İSTİLASI
                  </span>
                  <span className="text-[#c084fc]/70">·</span>
                  <span className="tabular-nums font-bold text-[#fde68a]">
                    %{invasionPct} ({evState.invasionKills}/{evState.invasionTargetKills})
                  </span>
                  <div
                    className={`${
                      isCompactViewport ? 'h-2 w-16' : 'h-2.5 w-28'
                    } overflow-hidden border border-[#7e22ce] bg-[#0e071a]`}
                  >
                    <div
                      className="h-full bg-gradient-to-r from-[#a855f7] via-[#d946ef] to-[#facc15] transition-[width] duration-200"
                      style={{ width: `${invasionPct}%` }}
                    />
                  </div>
                </>
              )}
            </div>
          );
        })()}

      {/* Phase 6.1 HUD Compass Target Bar */}
      {snapshot.state === 'PLAYING' &&
        !isAnyModalOpen &&
        !isDead &&
        exploration.compassTarget !== null && (() => {
          const target = exploration.compassTarget;
          const info = computeCompassInfo(snapshot.tileX, snapshot.tileY, target);
          const hasV350Bar = snapshot.worldEventState.activeEvent !== 'none';
          const compassTopClass = hasActiveBoss
            ? hasEventBanner || hasV350Bar
              ? 'top-48'
              : 'top-36'
            : hasEventBanner || hasV350Bar
              ? 'top-27'
              : 'top-16';
          return (
            <div
              aria-label="Pusula Hedefi"
              data-testid="hud-compass"
              className={`pointer-events-auto fixed ${compassTopClass} left-1/2 z-15 flex -translate-x-1/2 items-center gap-2.5 border border-[#3c5278] bg-[#0e1729]/94 px-3 py-1 font-mono text-xs text-[#e7eef8] shadow-[0_3px_0_rgba(6,10,18,0.8)] select-none`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0"
                style={{ backgroundColor: target.colorHex }}
              />
              <span data-testid="hud-compass-name" className="max-w-40 truncate font-sans font-bold text-[#f4f7fb]">
                {target.name}
              </span>
              <span
                data-testid="hud-compass-arrow"
                className="border border-[#334666] bg-[#16233b] px-1.5 py-0.5 text-sm leading-none font-bold text-[#f2b749]"
                title={info.cardinalLabel}
              >
                {info.arrow}
              </span>
              <span
                data-testid="hud-compass-distance"
                className="tabular-nums font-semibold text-[#7dd3fc]"
              >
                {info.distanceTiles} karo
              </span>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-compass-clear"
                aria-label="Pusula Hedefini Temizle"
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'MAP_SET_COMPASS', target: null });
                }}
                className="cursor-pointer border border-[#324463] px-1 text-[10px] font-bold text-[#9fb2cf] hover:border-[#f2b749] hover:text-white"
              >
                ×
              </button>
            </div>
          );
        })()}

      {snapshot.state === 'PLAYING' &&
        !isAnyModalOpen &&
        !isDead &&
        snapshot.activeDungeonAmbush && (
          <div
            role="status"
            data-testid="hud-ambush-banner"
            data-wave={snapshot.activeDungeonAmbush.wave}
            data-remaining={snapshot.activeDungeonAmbush.remainingEnemies}
            className={`pointer-events-none fixed ${
              isCompactViewport ? 'top-11 px-2.5 py-1 text-[10.5px]' : 'top-14 px-3.5 py-1.5 text-xs'
            } left-1/2 z-25 -translate-x-1/2 flex items-center gap-2 border-2 border-[#ef4444] bg-[#2a0f14]/95 font-mono font-bold tracking-wide text-[#fecaca] shadow-[0_3px_0_rgba(6,10,18,0.88)] whitespace-nowrap`}
          >
            <span className="text-[#facc15]">⚔️ Zindan Pususu</span>
            <span className="text-[#fca5a5]">·</span>
            <span>
              Dalga {snapshot.activeDungeonAmbush.wave}/{snapshot.activeDungeonAmbush.totalWaves}
            </span>
            <span className="text-[#fca5a5]">·</span>
            <span className="tabular-nums text-[#fde68a]">
              Kalan: {snapshot.activeDungeonAmbush.remainingEnemies}
            </span>
          </div>
        )}

      {/* v4.6.3 Non-Overlapping Collapsible Interactive Tutorial Card */}
      {(() => {
        const activeTutorialStep =
          snapshot.state === 'PLAYING' && !isAnyModalOpen && !isDead && !hasActiveBoss
            ? getCurrentTutorialStep(snapshot.tutorial)
            : null;
        if (!activeTutorialStep) {
          return null;
        }
        const currentProgress = Math.min(
          activeTutorialStep.targetCount,
          snapshot.tutorial.stepProgress
        );
        const progressPct =
          activeTutorialStep.targetCount > 0
            ? Math.round((currentProgress / activeTutorialStep.targetCount) * 100)
            : 0;
        const alreadyClaimed = snapshot.tutorial.rewardsClaimedStepIds.includes(
          activeTutorialStep.id
        );
        const hasV350Bar = snapshot.worldEventState.activeEvent !== 'none';
        const topPosClass = hasV350Bar
          ? isPhone || isCompactViewport
            ? 'top-19'
            : isTablet
              ? 'top-21'
              : 'top-26'
          : isPhone || isCompactViewport
            ? 'top-11'
            : isTablet
              ? 'top-11'
              : 'top-14';
        const placementClass =
          isPhone || isCompactViewport
            ? 'right-2 w-[min(296px,calc(100vw-176px))] px-2 py-1'
            : isTablet
              ? 'left-1/2 -translate-x-1/2 w-[min(340px,calc(100vw-404px))] px-2.5 py-1.5'
              : 'left-1/2 -translate-x-1/2 w-[428px] max-w-[calc(100vw-32px)] px-3 py-2';
        return (
          <aside
            aria-label="Başlangıç Eğitimi"
            data-testid="hud-tutorial-card"
            data-step-id={activeTutorialStep.id}
            data-step-index={activeTutorialStep.index}
            data-collapsed={tutorialCollapsed ? 'true' : 'false'}
            style={
              isPhone || isCompactViewport
                ? {
                    right: 'max(0.5rem, env(safe-area-inset-right))',
                    transform: hudScale !== 1 ? `scale(${hudScale})` : undefined,
                    transformOrigin: 'top right',
                  }
                : hudScale !== 1
                  ? {
                      transform: `translateX(-50%) scale(${hudScale})`,
                      transformOrigin: 'top center',
                    }
                  : undefined
            }
            className={`pointer-events-auto fixed ${topPosClass} z-20 border-2 border-[#38bdf8]/85 bg-[#0c182c]/94 text-[#e7eef8] shadow-[0_5px_0_rgba(5,10,20,0.82)] select-none ${placementClass}`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  data-testid="tutorial-step-badge"
                  className="shrink-0 border border-[#f2b749] bg-[#2a200c] px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-[#fde68a]"
                >
                  Adım {activeTutorialStep.index + 1}/{TUTORIAL_STEP_COUNT}
                </span>
                <span
                  data-testid="tutorial-step-title"
                  className={`truncate font-extrabold text-[#f8fafc] ${
                    isPhone ? 'text-[10.5px]' : 'text-[11.5px]'
                  }`}
                >
                  {activeTutorialStep.title}
                </span>
                {tutorialCollapsed && (
                  <span className="shrink-0 font-mono text-[9px] font-bold tabular-nums text-[#7dd3fc]">
                    {currentProgress}/{activeTutorialStep.targetCount}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {!tutorialCollapsed && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="tutorial-skip-step-btn"
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', { type: 'TUTORIAL_SKIP_STEP' });
                      }}
                      className="cursor-pointer border border-[#3b5278] bg-[#14223b] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#cbd8eb] transition-colors hover:border-[#f2b749] hover:text-white"
                    >
                      {isPhone ? 'Geç' : 'Adımı Geç'}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="tutorial-skip-all-btn"
                      onClick={(event) => {
                        event.currentTarget.blur();
                        eventBus.emit('UI_COMMAND', { type: 'TUTORIAL_SKIP_ALL' });
                      }}
                      className="cursor-pointer border border-[#92400e] bg-[#2b170b] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#fdba74] transition-colors hover:border-[#f97316] hover:text-white"
                    >
                      {isPhone ? '⏭' : '⏭ Kapat'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="tutorial-collapse-btn"
                  aria-expanded={!tutorialCollapsed}
                  aria-label={tutorialCollapsed ? 'Eğitim Kartını Genişlet' : 'Eğitim Kartını Daralt'}
                  title={tutorialCollapsed ? 'Genişlet' : 'Tek Satıra Daralt'}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setTutorialCollapsed((prev) => !prev);
                  }}
                  className="cursor-pointer border border-[#38bdf8]/70 bg-[#10243d] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                >
                  {tutorialCollapsed ? '▾' : '▴'}
                </button>
              </div>
            </div>

            {!tutorialCollapsed && (
              <>
                <p
                  data-testid="tutorial-step-instruction"
                  className={`mt-1 leading-snug text-[#d6e4f7] ${
                    isPhone || isCompactViewport ? 'text-[9.5px]' : 'text-[11px]'
                  }`}
                >
                  {activeTutorialStep.instruction}
                </p>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <div className="h-1.5 flex-1 overflow-hidden border border-[#24344f] bg-[#08101e]">
                      <div
                        className="h-full bg-[#38bdf8] transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[9px] font-bold tabular-nums text-[#7dd3fc]">
                      {currentProgress}/{activeTutorialStep.targetCount}
                    </span>
                  </div>
                  <span
                    data-testid="tutorial-step-reward"
                    className={`shrink-0 font-mono text-[9px] font-bold ${
                      alreadyClaimed ? 'text-[#94a3b8]' : 'text-[#6ee7b7]'
                    }`}
                  >
                    {alreadyClaimed
                      ? 'Ödül alındı'
                      : `Ödül: ${activeTutorialStep.reward.label}`}
                  </span>
                </div>
              </>
            )}
          </aside>
        );
      })()}

      {levelUpBanner && !isDead && (
        <div
          role="status"
          aria-live="polite"
          data-testid="hud-level-up-banner"
          className={`pointer-events-none fixed ${
            hasActiveBoss
              ? 'top-44'
              : snapshot.tutorial.status === 'active'
                ? isCompactViewport
                  ? 'top-34'
                  : 'top-38'
                : 'top-16'
          } left-1/2 z-45 -translate-x-1/2 border-2 border-[#facc15] bg-gradient-to-b from-[#3d2908]/96 via-[#261804]/96 to-[#170e03]/96 px-5 py-2 text-center shadow-[0_0_24px_rgba(250,204,21,0.45),0_4px_0_rgba(6,10,18,0.9)] select-none`}
        >
          <div className="font-mono text-xs sm:text-sm font-black tracking-[0.14em] text-[#fef08a] uppercase [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
            ★ SEVİYE ATLADIN! ★
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] sm:text-xs font-bold text-[#fde68a]">
            Seviye {levelUpBanner.level} · +{levelUpBanner.statPointsGained} Nitelik Puanı (I)
          </div>
        </div>
      )}

      {snapshot.achievementToast && !isDead && (
        <div
          role="status"
          aria-live="polite"
          data-testid="hud-achievement-toast"
          className="safe-area-toast pointer-events-none fixed sm:bottom-24 z-45 flex max-w-[min(92vw,340px)] items-center gap-2.5 border-2 border-[#f59e0b] bg-gradient-to-r from-[#2c1e08]/96 via-[#3d2909]/96 to-[#241605]/96 px-3.5 py-2 shadow-[0_0_18px_rgba(245,158,11,0.4),0_4px_0_rgba(6,10,18,0.88)] select-none"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#fde047] bg-[#1e1406] text-base" aria-hidden="true">
            {snapshot.achievementToast.icon}
          </span>
          <div className="min-w-0">
            <div className="font-mono text-[9.5px] font-black tracking-wider text-[#fde047] uppercase">
              🏆 BAŞARIM AÇILDI
            </div>
            <div className="truncate text-xs font-extrabold text-[#fef3c7]">
              {snapshot.achievementToast.title}
            </div>
          </div>
        </div>
      )}

      {hudNotice && (() => {
        const hasV350Bar = snapshot.worldEventState.activeEvent !== 'none';
        const noticePosClass = isAnyModalOpen
          ? 'bottom-3'
          : hasActiveBoss
            ? hasEventBanner || hasV350Bar
              ? 'top-58'
              : 'top-48'
            : snapshot.tutorial.status === 'active' && !isDead
              ? isCompactViewport
                ? hasV350Bar
                  ? 'top-44'
                  : 'top-32'
                : hasV350Bar
                  ? 'top-54'
                  : 'top-40'
              : (hasEventBanner || hasV350Bar) && exploration.compassTarget !== null && !isMapOpen
                ? 'top-38'
                : hasEventBanner || hasV350Bar || (exploration.compassTarget !== null && !isMapOpen)
                  ? 'top-27'
                  : 'top-16';
        return (
        <div
          role="status"
          data-testid="hud-notice"
          className={`pointer-events-none fixed ${noticePosClass} left-1/2 z-35 -translate-x-1/2 border-2 px-4 py-1.5 text-xs font-semibold tracking-wide shadow-[0_4px_0_rgba(6,10,18,0.85)] ${
            hudNotice.tone === 'warning'
              ? 'border-[#f59e0b] bg-[#33200a]/96 text-[#fde68a]'
              : hudNotice.tone === 'error'
                ? 'border-[#ef4444] bg-[#2f1014]/96 text-[#fecaca]'
                : hudNotice.tone === 'success'
                  ? 'border-[#10b981] bg-[#0c2921]/96 text-[#a7f3d0]'
                  : 'border-[#38bdf8] bg-[#0e2238]/96 text-[#e0f2fe]'
          }`}
        >
          {hudNotice.message}
        </div>
        );
      })()}

      {snapshot.state === 'PLAYING' && !isAnyModalOpen && !isDead && (() => {
        const hotbarGroup = touchLayout?.groups.hotbar;
        const useFreeHotbar = Boolean(isTouchMode && hotbarGroup && hotbarGroup.pinnedBottomCenter === false);
        const hotbarEffectiveScale = isTouchMode && hotbarGroup
          ? Math.max(0.55, Math.min(1.4, hotbarGroup.scale * hudScale))
          : hudScale;
        const hotbarOpacity = isTouchMode && hotbarGroup ? hotbarGroup.opacity : 1;
        const hotbarEstSize =
          useFreeHotbar && hotbarGroup
            ? getTouchGroupEstimatedSize('hotbar', hotbarGroup, hotbarEffectiveScale)
            : null;
        const freePos =
          useFreeHotbar && hotbarGroup && hotbarEstSize
            ? computeClampedScreenPosition(
                hotbarGroup.x,
                hotbarGroup.y,
                viewportWidth,
                viewportHeight,
                hotbarEstSize.width,
                hotbarEstSize.height,
                { top: 10, right: 12, bottom: isTablet ? 24 : 12, left: 12 }
              )
            : null;
        return (
        <div
          data-testid="hud-hotbar-wrapper"
          data-hotbar-free={useFreeHotbar ? 'true' : 'false'}
          className={
            useFreeHotbar
              ? 'pointer-events-none fixed z-14 flex flex-col items-center gap-1 select-none'
              : `pointer-events-none fixed inset-x-0 z-10 flex flex-col items-center select-none ${
                  isPhone || isCompactViewport
                    ? 'safe-area-bottom gap-0.5'
                    : isTablet
                      ? 'safe-area-bottom-tablet gap-1'
                      : 'safe-area-bottom-wide gap-1.5'
                }`
          }
          style={
            useFreeHotbar && freePos
              ? {
                  left: `${freePos.centerX}px`,
                  top: `${freePos.centerY}px`,
                  transform: `translate(-50%, -50%) scale(${hotbarEffectiveScale})`,
                  transformOrigin: 'center center',
                  opacity: hotbarOpacity,
                }
              : {
                  transform: hotbarEffectiveScale !== 1 ? `scale(${hotbarEffectiveScale})` : undefined,
                  transformOrigin: 'bottom center',
                  opacity: hotbarOpacity,
                }
          }
        >
          {/* Phase 7.2 Compact Fishing Status Strip */}
          {lifeSystems.fishing.phase !== 'idle' && (
            <div
              data-testid="hud-fishing-banner"
              data-phase={lifeSystems.fishing.phase}
              className={`flex items-center gap-2 border-2 px-3 py-1 text-xs font-bold tracking-wide shadow-[0_3px_0_rgba(6,10,18,0.85)] ${
                lifeSystems.fishing.phase === 'bite'
                  ? 'border-[#facc15] bg-[#3b2208]/95 text-[#fef08a]'
                  : 'border-[#38bdf8] bg-[#0b1f36]/95 text-[#bae6fd]'
              }`}
            >
              <span>
                {lifeSystems.fishing.phase === 'bite'
                  ? '❗ BALIK VURDU! Çekmek için tıkla!'
                  : `🎣 Şamandıra suda${lifeSystems.fishing.usingBait ? ' (Yemli)' : ''} · Havuz ${lifeSystems.fishing.poolSize} blok`}
              </span>
            </div>
          )}

          {/* v3.3.0 Cloud Glider Flight Fuel Bar (visible when mounted on a flying mount) */}
          {snapshot.companion.isMounted &&
            snapshot.companion.flightFuelMaxSec > 0 && (() => {
              const fuel = snapshot.companion.flightFuelSec;
              const maxFuel = snapshot.companion.flightFuelMaxSec;
              const fuelPct = Math.max(0, Math.min(100, Math.round((fuel / maxFuel) * 100)));
              const compactTouchFuel = isTouchMode && isCompactViewport;
              return (
                <div
                  data-testid="hud-flight-fuel-bar"
                  data-flight-fuel={fuel.toFixed(2)}
                  className={
                    compactTouchFuel
                      ? 'pointer-events-none flex w-36 flex-col gap-0.5 border border-[#38bdf8] bg-[#0a1c30]/95 px-2 py-0.5 shadow-[0_3px_0_rgba(6,10,18,0.85)]'
                      : 'pointer-events-none flex w-52 flex-col gap-0.5 border border-[#38bdf8] bg-[#0a1c30]/95 px-2.5 py-1 shadow-[0_3px_0_rgba(6,10,18,0.85)]'
                  }
                >
                  <div className="flex items-center justify-between font-mono text-[9.5px] font-bold tabular-nums">
                    <span className="text-[#bae6fd]">
                      ☁ {fuel > 0.02 ? 'Bulut Uçuşu' : 'Süzülme'}
                    </span>
                    <span className={fuel > 0.4 ? 'text-[#fef08a]' : 'text-[#7dd3fc]'}>
                      {fuel.toFixed(1)} / {maxFuel.toFixed(1)}s
                    </span>
                  </div>
                  <div className="rpg-bar-track h-1.5 w-full overflow-hidden border-[#1d4d73]">
                    <div
                      className="h-full transition-[width] duration-75"
                      style={{
                        width: `${fuelPct}%`,
                        background:
                          fuelPct > 25
                            ? 'linear-gradient(90deg, #38bdf8 0%, #fde047 100%)'
                            : 'linear-gradient(90deg, #0284c7 0%, #7dd3fc 100%)',
                      }}
                    />
                  </div>
                </div>
              );
            })()}

          {/* v3.0.0 Compact Active Catalyst / Grimoire Status Strip */}
          {(combat.activeCatalyst || combat.activeGrimoire) && (
            <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5">
              {combat.activeCatalyst && (() => {
                const cat = combat.activeCatalyst;
                const catColor =
                  cat.element === 'fire'
                    ? '#f97316'
                    : cat.element === 'water'
                      ? '#38bdf8'
                      : cat.element === 'earth'
                        ? '#84cc16'
                        : cat.element === 'air'
                          ? '#2dd4bf'
                          : cat.element === 'frost'
                            ? '#7dd3fc'
                            : cat.element === 'lightning'
                              ? '#facc15'
                              : '#c084fc';
                const totalDmgPct =
                  cat.element !== 'all'
                    ? cat.elementSpellDamageBonusPct + cat.allSpellDamageBonusPct
                    : cat.allSpellDamageBonusPct;
                return (
                  <div
                    data-testid="hud-catalyst-badge"
                    data-catalyst-id={cat.itemId}
                    style={{ borderColor: catColor }}
                    className={`flex items-center gap-1.5 border bg-[#120d24]/92 font-mono font-bold shadow-[0_2px_0_rgba(6,10,18,0.8)] whitespace-nowrap ${
                      isCompactViewport ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-0.5 text-[10.5px]'
                    }`}
                  >
                    <span style={{ color: catColor }}>🪄 Katalizör</span>
                    <span className="text-[#fde68a]">+%{totalDmgPct}</span>
                    {cat.manaCostReductionPct > 0 && (
                      <span className="text-[#7dd3fc]">-%{cat.manaCostReductionPct} Mana</span>
                    )}
                    {!isCompactViewport && cat.cooldownReductionPct > 0 && (
                      <span className="text-[#86efac]">-%{cat.cooldownReductionPct} BS</span>
                    )}
                  </div>
                );
              })()}
              {combat.activeGrimoire && (() => {
                const grim = combat.activeGrimoire;
                const grimColor =
                  grim.element === 'fire'
                    ? '#f97316'
                    : grim.element === 'water'
                      ? '#38bdf8'
                      : grim.element === 'earth'
                        ? '#84cc16'
                        : grim.element === 'air'
                          ? '#2dd4bf'
                          : grim.element === 'frost'
                            ? '#7dd3fc'
                            : '#facc15';
                const grimOnCd = grim.cooldownRemainingMs > 0;
                const grimLowMana = combat.mana < grim.effectiveManaCost;
                return (
                  <div
                    data-testid="hud-grimoire-badge"
                    data-grimoire-id={grim.itemId}
                    data-bound-spell={grim.boundSpellId}
                    data-on-cooldown={grimOnCd ? 'true' : 'false'}
                    style={{ borderColor: grimOnCd ? '#475569' : grimColor }}
                    className={`flex items-center gap-1.5 border bg-[#0b192e]/92 font-mono font-bold shadow-[0_2px_0_rgba(6,10,18,0.8)] whitespace-nowrap ${
                      isCompactViewport ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-0.5 text-[10.5px]'
                    }`}
                  >
                    <span style={{ color: grimColor }}>📖 {grim.boundSpellName}</span>
                    <span className={grimLowMana ? 'text-[#f87171]' : 'text-[#93c5fd]'}>
                      {grim.effectiveManaCost}M
                    </span>
                    <span className={grimOnCd ? 'text-[#fbbf24]' : 'text-[#4ade80]'}>
                      {grimOnCd ? `${(grim.cooldownRemainingMs / 1000).toFixed(1)}s` : 'Hazır'}
                    </span>
                  </div>
                );
              })()}
            </div>
          )}

          {/* v3.4.0 Active Summoner Minions & Bow Arrow Ammo Strip */}
          {((combat.activeMinionCount ?? 0) > 0 || combat.activeWeaponType === 'bow') && (
            <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5">
              {(combat.activeMinionCount ?? 0) > 0 && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-minion-badge"
                  data-minion-count={combat.activeMinionCount ?? 0}
                  data-minion-max={combat.maxMinionSlots ?? 1}
                  title="Tıkla: Tüm aktif minyonları geri çağır"
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'RECALL_ALL_MINIONS' });
                  }}
                  className={`pointer-events-auto flex cursor-pointer items-center gap-1 border border-[#a855f7] bg-[#1e1038]/94 font-mono font-bold whitespace-nowrap text-[#e9d5ff] shadow-[0_2px_0_rgba(6,10,18,0.8)] transition-colors hover:border-[#d8b4fe] hover:bg-[#2c1752] ${
                    isCompactViewport ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-0.5 text-[10.5px]'
                  }`}
                >
                  <span>🐾 Minyon: {combat.activeMinionCount}/{combat.maxMinionSlots ?? 1}</span>
                  {!isCompactViewport && (
                    <span className="text-[9px] text-[#c4b5fd]">· Geri Çağır</span>
                  )}
                </button>
              )}
              {combat.activeWeaponType === 'bow' && (
                <div
                  data-testid="hud-active-ammo"
                  data-ammo-id={combat.activeArrowAmmo?.itemId ?? 'basic'}
                  data-ammo-count={combat.activeArrowAmmo?.count ?? -1}
                  title={
                    combat.activeArrowAmmo
                      ? `Aktif Özel Ok: ${combat.activeArrowAmmo.itemName} (${combat.activeArrowAmmo.count} adet)`
                      : 'Özel ok yok — Sınırsız Standart Ok kullanılıyor'
                  }
                  className={`flex items-center gap-1.5 border bg-[#0b1f1c]/94 font-mono font-bold whitespace-nowrap shadow-[0_2px_0_rgba(6,10,18,0.8)] ${
                    combat.activeArrowAmmo
                      ? 'border-[#34d399] text-[#a7f3d0]'
                      : 'border-[#334666] text-[#cbd8eb]'
                  } ${
                    isCompactViewport ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-0.5 text-[10.5px]'
                  }`}
                >
                  <span>
                    🏹 {combat.activeArrowAmmo ? combat.activeArrowAmmo.itemName : 'Standart Ok'}
                  </span>
                  <span className="tabular-nums text-[#fde68a]">
                    {combat.activeArrowAmmo ? `×${combat.activeArrowAmmo.count}` : '∞'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Compact 4-Slot Elemental Spell Bar (Desktop) + Active Hotbar Label */}
          <div className="flex items-end gap-2.5">
            {!isTouchMode && (
              <nav
                aria-label="Büyü Çubuğu"
                data-testid="spell-bar"
                className="rpg-panel-hud pointer-events-auto flex items-center gap-1 p-1"
              >
                {combat.activeSpells.map((slot) => {
                  const spell = slot.spellId ? getSpellById(slot.spellId) : undefined;
                  const iconUrl = spell ? assetRegistry.getIconDataUrl(spell.iconKey) : null;
                  const effectiveManaCost = slot.effectiveManaCost ?? spell?.manaCost ?? 0;
                  const effectiveCooldownMs = slot.effectiveCooldownMs ?? spell?.cooldownMs ?? 0;
                  const isManaDiscounted = Boolean(spell && effectiveManaCost < spell.manaCost);
                  const onCooldown = slot.cooldownRemainingMs > 0;
                  const insufficientMana = spell ? combat.mana < effectiveManaCost : false;
                  const keyLabel = spellKeyLabels[slot.slotIndex] ?? '';
                  const elementAccent =
                    spell?.element === 'fire'
                      ? '#f97316'
                      : spell?.element === 'water'
                        ? '#38bdf8'
                        : spell?.element === 'earth'
                          ? '#f59e0b'
                          : spell?.element === 'air'
                            ? '#67e8f9'
                            : spell?.element === 'frost'
                              ? '#a5f3fc'
                              : spell?.element === 'lightning'
                                ? '#facc15'
                                : '#334666';

                  return (
                    <button
                      key={slot.slotIndex}
                      type="button"
                      tabIndex={-1}
                      data-testid={`spell-slot-${slot.slotIndex}`}
                      data-spell-id={slot.spellId ?? ''}
                      data-effective-mana={spell ? effectiveManaCost : ''}
                      data-on-cooldown={onCooldown ? 'true' : 'false'}
                      data-insufficient-mana={insufficientMana ? 'true' : 'false'}
                      title={
                        spell
                          ? `${spell.name} (${keyLabel}) · ${effectiveManaCost} Mana · ${(effectiveCooldownMs / 1000).toFixed(1)}s${
                              slot.catalystBoostPct ? ` · Katalizör +%${slot.catalystBoostPct}` : ''
                            } — ${spell.description}`
                          : `Büyü Yuvası ${slot.slotIndex + 1} (${keyLabel})`
                      }
                      onClick={(event) => handleCastSpellSlot(slot.slotIndex, event)}
                      style={{
                        borderColor: onCooldown
                          ? '#32415c'
                          : insufficientMana
                            ? '#7f1d1d'
                            : elementAccent,
                        boxShadow:
                          !onCooldown && !insufficientMana && spell
                            ? `inset 0 0 8px ${elementAccent}2c`
                            : undefined,
                      }}
                      className={`rpg-slot relative flex h-10 w-10 cursor-pointer items-center justify-center transition-opacity ${
                        insufficientMana ? 'opacity-55' : onCooldown ? 'opacity-80' : ''
                      }`}
                    >
                      <span className="pointer-events-none absolute top-0.5 left-1 font-mono text-[8.5px] leading-none font-extrabold text-[#fef08a]">
                        {keyLabel}
                      </span>

                      {iconUrl && spell && (
                        <img
                          src={iconUrl}
                          alt={spell.name}
                          width={24}
                          height={24}
                          draggable={false}
                          className="pixel-icon pointer-events-none h-6 w-6"
                        />
                      )}

                      {spell && !onCooldown && (
                        <span
                          className={`pointer-events-none absolute right-0.5 bottom-0.5 font-mono text-[8.5px] leading-none font-bold tabular-nums ${
                            insufficientMana
                              ? 'text-[#f87171]'
                              : isManaDiscounted
                                ? 'text-[#6ee7b7]'
                                : 'text-[#93c5fd]'
                          }`}
                        >
                          {effectiveManaCost}
                        </span>
                      )}

                      {onCooldown && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#060b16]/82 font-mono text-[10px] font-extrabold tabular-nums text-[#f8fafc]">
                          {(slot.cooldownRemainingMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            )}

            {/* Borderless Floating Active Item Name (Rarity-Colored, Auto-Dims after selection) */}
            <div
              data-testid="hud-active-item"
              data-dimmed={itemLabelDimmed ? 'true' : 'false'}
              className={`pointer-events-auto flex items-center gap-1.5 font-semibold tracking-wide transition-opacity duration-500 [text-shadow:0_1px_2px_rgba(0,0,0,0.98),0_0_6px_rgba(0,0,0,0.85)] ${
                isCompactViewport ? 'text-[11px]' : 'text-xs'
              } ${
                activeSlot && activeItemDef
                  ? itemLabelDimmed
                    ? 'opacity-55 hover:opacity-100'
                    : 'opacity-100'
                  : 'opacity-35'
              }`}
            >
              {activeSlot && activeItemDef ? (
                <>
                  <span style={{ color: activeRarityColor }}>
                    {activeItemDef.name}
                    {clampUpgradeLevel(activeSlot.upgradeLevel) > 0
                      ? ` +${clampUpgradeLevel(activeSlot.upgradeLevel)}`
                      : ''}
                  </span>
                  {(normalizeSocketedGems(activeSlot.socketedGems)?.length ?? 0) > 0 && (
                    <span className="font-mono text-[10px] font-bold text-[#7dd3fc]">
                      💎{normalizeSocketedGems(activeSlot.socketedGems)?.length ?? 0}
                    </span>
                  )}
                  {activeSlot.count > 1 && (
                    <span className="font-mono text-[10.5px] tabular-nums text-[#cbd5e1]">
                      ×{activeSlot.count}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[10.5px] text-[#94a3b8]">Boş Yuva</span>
              )}
            </div>

            {/* Compact Icon + Status Light Smart Cursor Toggle */}
            {!(isTouchMode && isCompactViewport) && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-smart-cursor-toggle"
                aria-pressed={snapshot.smartCursorEnabled}
                aria-label={`Akıllı Kazma: ${snapshot.smartCursorEnabled ? 'Açık' : 'Kapalı'}`}
                title={`Akıllı Kazma: ${snapshot.smartCursorEnabled ? 'Açık' : 'Kapalı'} (Ctrl)`}
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'SMART_CURSOR_TOGGLE' });
                }}
                className={`pointer-events-auto relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  snapshot.smartCursorEnabled
                    ? 'border-[#facc15]/85 bg-[#2d2207]/85 text-[#fef08a] shadow-[0_0_6px_rgba(250,204,21,0.3)]'
                    : 'border-[#2b3f63]/80 bg-[#0b1220]/75 text-[#8da3c4] hover:border-[#facc15]/70 hover:text-[#fef08a]'
                }`}
              >
                <span aria-hidden="true">🎯</span>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full border border-[#0b1220] ${
                    snapshot.smartCursorEnabled
                      ? 'bg-[#4ade80] shadow-[0_0_5px_rgba(74,222,128,0.9)]'
                      : 'bg-[#64748b]'
                  }`}
                />
              </button>
            )}

            {!(isTouchMode && isCompactViewport) && snapshot.companion.mountItemId && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-mount-badge"
                data-mount-id={snapshot.companion.mountItemId}
                data-mounted={snapshot.companion.isMounted ? 'true' : 'false'}
                title={`${snapshot.companion.mountName ?? 'Binek'}: ${snapshot.companion.isMounted ? 'Aktif' : 'Hazır'} (V)`}
                onClick={(event) => {
                  event.currentTarget.blur();
                  eventBus.emit('UI_COMMAND', { type: 'MOUNT_TOGGLE' });
                }}
                className={`pointer-events-auto relative flex h-6 w-6 cursor-pointer items-center justify-center border text-xs transition-colors ${
                  snapshot.companion.isMounted
                    ? 'border-[#f59e0b]/90 bg-[#332007]/88 text-[#fef08a]'
                    : 'border-[#2b3f63]/80 bg-[#0b1220]/75 text-[#cbd8eb] hover:border-[#f59e0b]'
                }`}
              >
                <span aria-hidden="true">🐎</span>
                <span className="pointer-events-none absolute right-0.5 bottom-0 font-mono text-[6.5px] leading-none font-bold opacity-65">
                  V
                </span>
              </button>
            )}

            {!isCompactViewport && snapshot.companion.petItemId && (
              <div
                data-testid="hud-pet-badge"
                data-pet-id={snapshot.companion.petItemId}
                data-light-radius={snapshot.companion.petLightRadiusTiles}
                title={`Aktif Yoldaş: ${snapshot.companion.petName ?? 'Yoldaş'} (Işık Yarıçapı: ${snapshot.companion.petLightRadiusTiles} karo)`}
                className="pointer-events-auto flex h-6 items-center gap-0.5 border border-[#10b981]/65 bg-[#09201c]/78 px-1.5 font-mono text-[9.5px] font-bold text-[#a7f3d0]"
              >
                <span aria-hidden="true">🐾</span>
                <span className="text-[#fde047]">☀{snapshot.companion.petLightRadiusTiles}</span>
              </div>
            )}

            {(() => {
              const holdingWireTool =
                activeItemDef?.toolRole === 'wire_wrench' ||
                activeItemDef?.toolRole === 'wire_cutter';
              const showWireChip =
                isTouchMode && isCompactViewport
                  ? snapshot.wireViewEnabled || holdingWireTool
                  : snapshot.wireViewEnabled || holdingWireTool || snapshot.wiredTileCount > 0;
              if (!showWireChip) {
                return null;
              }
              return (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-wire-view-toggle"
                  aria-pressed={snapshot.wireViewEnabled}
                  title={`Kablo Katmanı: ${snapshot.wireViewEnabled ? 'Açık' : holdingWireTool ? 'Oto' : 'Kapalı'} (${snapshot.wiredTileCount} kablo)`}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    eventBus.emit('UI_COMMAND', { type: 'WIRE_VIEW_TOGGLE' });
                  }}
                  className={`pointer-events-auto flex h-6 cursor-pointer items-center gap-0.5 border px-1.5 font-mono text-[9.5px] font-bold transition-colors ${
                    snapshot.wireViewEnabled || holdingWireTool
                      ? 'border-[#fb923c]/85 bg-[#331807]/88 text-[#fed7aa]'
                      : 'border-[#2b3f63]/80 bg-[#0b1220]/75 text-[#9fb2cf] hover:border-[#fb923c]'
                  }`}
                >
                  <span>⚡</span>
                  <span className="tabular-nums">{snapshot.wiredTileCount}</span>
                </button>
              );
            })()}
          </div>

          {/* 10-Slot Pixel-RPG Hotbar */}
          <nav
            aria-label="Hotbar"
            data-testid="hotbar"
            className={`rpg-panel-hud pointer-events-auto flex items-center ${
              isCompactViewport ? 'gap-0.5 p-1' : 'gap-1 p-1.5'
            }`}
          >
            {hotbar.slots.map((slot, index) => {
              const isSelected = hotbar.selectedIndex === index;
              const keyDigit = index === 9 ? '0' : String(index + 1);
              const itemDef = slot ? getItemById(slot.itemId) : null;
              const iconUrl = itemDef ? assetRegistry.getIconDataUrl(itemDef.iconKey) : null;
              const rarityColor = slot ? getRarityColor(slot.rarity) : '#2c3d5c';
              const upgradeLvl = slot ? clampUpgradeLevel(slot.upgradeLevel) : 0;
              const hasEnchant = Boolean(slot?.enchantId);
              const socketedGems = slot ? (normalizeSocketedGems(slot.socketedGems) ?? []) : [];
              const borderColor = isSelected ? '#f2b749' : upgradeLvl >= 3 ? '#f59e0b' : rarityColor;

              return (
                <button
                  key={index}
                  type="button"
                  tabIndex={-1}
                  data-testid={`hotbar-slot-${index}`}
                  data-selected={isSelected ? 'true' : 'false'}
                  data-item-id={slot?.itemId ?? ''}
                  data-rarity={slot?.rarity ?? ''}
                  data-upgrade-level={upgradeLvl}
                  data-gem-count={socketedGems.length}
                  aria-label={
                    itemDef
                      ? `Yuva ${keyDigit}: ${itemDef.name}${upgradeLvl > 0 ? ` +${upgradeLvl}` : ''}${slot && slot.count > 1 ? ` (${slot.count})` : ''}`
                      : `Yuva ${keyDigit}: Boş`
                  }
                  title={
                    itemDef && slot
                      ? `${itemDef.name}${upgradeLvl > 0 ? ` +${upgradeLvl}` : ''} (${getRarityLabel(slot.rarity)})`
                      : `Yuva ${keyDigit}`
                  }
                  onClick={(event) => handleSelectHotbarSlot(index, event)}
                  style={{ borderColor }}
                  className={`rpg-slot relative flex cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-[#f2b749] ${
                    isPhone || isCompactViewport
                      ? 'compact-hotbar-slot'
                      : isTablet
                        ? 'tablet-hotbar-slot'
                        : 'h-12 w-12'
                  } ${
                    isSelected
                      ? 'rpg-slot-active -translate-y-0.5'
                      : ''
                  }`}
                >
                  {/* Key Number (shifts to bottom-left when upgraded so badges never collide) */}
                  <span
                    className={`pointer-events-none absolute font-mono leading-none font-bold ${
                      upgradeLvl > 0 ? 'bottom-0.5 left-0.5' : 'top-0.5 left-0.5'
                    } ${
                      isCompactViewport ? 'text-[7.5px]' : 'text-[9px]'
                    } ${isSelected ? 'text-[#fef08a]' : 'text-[#8da3c4]'}`}
                  >
                    {keyDigit}
                  </span>

                  {/* Top-Left Gold Upgrade Level Badge (+1..+5) */}
                  {upgradeLvl > 0 && (
                    <span
                      data-testid={`hotbar-slot-upgrade-${index}`}
                      className={`pointer-events-none absolute top-0.5 left-0.5 border border-[#f59e0b]/80 bg-[#3a2408]/95 px-0.5 font-mono leading-none font-extrabold text-[#fde68a] ${
                        isCompactViewport ? 'text-[7px]' : 'text-[8.5px]'
                      }`}
                    >
                      +{upgradeLvl}
                    </span>
                  )}

                  {/* Top-Right Purple Enchant Star (✦) */}
                  {hasEnchant && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 right-0.5 font-mono text-[9.5px] leading-none font-black text-[#d8b4fe] [text-shadow:0_0_5px_rgba(168,85,247,0.95)]"
                    >
                      ✦
                    </span>
                  )}

                  {/* Rarity Bottom Strip (always visible even when selected) */}
                  {slot && slot.rarity !== 'common' && (
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: rarityColor }}
                      className="pointer-events-none absolute inset-x-0.5 bottom-0.5 h-0.5"
                    />
                  )}

                  {/* Socketed Gem Dots */}
                  {socketedGems.length > 0 && (
                    <span
                      data-testid={`hotbar-slot-gems-${index}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-0.5"
                    >
                      {socketedGems.map((gemId, gemIdx) => {
                        const gemDef = getGemById(gemId);
                        return (
                          <span
                            key={`${gemId}-${gemIdx}`}
                            style={{ backgroundColor: gemDef?.colorHex ?? '#38bdf8' }}
                            className="h-[5px] w-[5px] border border-[#0b1322]"
                          />
                        );
                      })}
                    </span>
                  )}

                  {/* 16x16 Pixel-Art Item Icon */}
                  {iconUrl && itemDef && (
                    <img
                      src={iconUrl}
                      alt={itemDef.name}
                      width={32}
                      height={32}
                      draggable={false}
                      onError={(e) =>
                        assetRegistry.handleIconImgError(itemDef.iconKey, e.currentTarget)
                      }
                      className={`pointer-events-none object-contain [image-rendering:pixelated] ${
                        isCompactViewport ? 'h-5 w-5' : 'h-7 w-7'
                      }`}
                    />
                  )}

                  {/* Stack Count (> 1) */}
                  {slot && slot.count > 1 && (
                    <span
                      data-testid={`hotbar-slot-count-${index}`}
                      className={`pointer-events-none absolute right-0.5 bottom-0.5 font-mono leading-none font-bold tabular-nums text-[#f8fafc] [text-shadow:0_1px_2px_rgba(0,0,0,0.95),1px_0_0_rgba(0,0,0,0.95)] ${
                        isCompactViewport ? 'text-[8.5px]' : 'text-[10px]'
                      }`}
                    >
                      {slot.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Optional Bottom Keyboard Shortcut Strip (OFF by default in v4.7.7; opt-in via Settings) */}
          {showBottomShortcutBar && !isTouchMode && !isPhone && !isTablet && !isCompactViewport && (
            <div
              data-testid="hud-bottom-shortcut-bar"
              className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border border-[#2b3c59]/75 bg-[#0b1220]/78 px-2.5 py-0.5 text-[10.5px] font-medium tracking-wide text-[#c5d4ea]"
            >
              <span>
                {leftLabel}/{rightLabel} Hareket · {jumpLabel} Zıpla · V Binek · Shift Atılma · {spellKeyLabels.join('/')} Büyü · B Büyü Kitabı · J Görev · N Yerleşim · M Harita · K Koleksiyon · I Env · C Üretim · H Yardım · {activeItemDef?.magicRole === 'catalyst' ? 'Sol Tık Kıvılcım · Q/E/R/F Katalizör' : activeItemDef?.magicRole === 'grimoire' ? 'Sol Tık Kitap Büyüsü' : combat.activeWeaponType === 'yoyo' ? 'Sol Tık Basılı Tut: Yoyo' : combat.activeWeaponType === 'summon' ? 'Sol Tık Çağır · Sağ Tık Geri Çağır' : combat.activeWeaponType === 'boomerang' ? 'Sol Tık Bumerang Fırlat' : `Sol/Sağ Tık ${combat.activeWeaponType ? 'Saldırı / Özel' : activeItemDef?.toolRole === 'fishing_rod' ? 'Çek / Olta At' : activeItemDef?.category === 'consumable' ? 'Kır / Kullan' : 'Kır / Koy'}`} · {pauseLabel} Duraklat{devToolsEnabled ? ` · ${devLabel} DevTools` : ''}
              </span>
            </div>
          )}
        </div>
        );
      })()}
      {/* Phase 4.3 Death & Respawn Modal */}
      {snapshot.state === 'PLAYING' && isDead && !combat.deathState.isHardcore && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="death-modal-title"
          data-testid="death-modal"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#090812]/80 px-4 select-none"
        >
          <div className="w-full max-w-md border-2 border-[#b91c1c] bg-[#140e1a] p-6 text-[#f4f7fb] shadow-[0_10px_0_rgba(6,6,12,0.88)]">
            <div className="mb-1 font-mono text-[10px] font-bold tracking-widest text-[#f87171] uppercase">
              {difficultyProfile.name} Mod · Yenilgi
            </div>
            <h2
              id="death-modal-title"
              className="text-2xl font-extrabold tracking-wide text-[#fecaca]"
            >
              Yenildin!
            </h2>
            <p className="mt-1.5 text-xs text-[#cbd5e1]">
              Son darbe:{' '}
              <span data-testid="death-killed-by" className="font-bold text-[#fde68a]">
                {combat.deathState.killedBy || 'Bilinmeyen Tehlike'}
              </span>
            </p>

            <div className="mt-4 space-y-2 border border-[#3a2233] bg-[#1b1224] p-3 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-[#fca5a5]">Para Cezası (-%20)</span>
                <span data-testid="death-lost-copper" className="font-bold text-[#f87171]">
                  -{formatCopperCoins(combat.deathState.lostCopper)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#cbd5e1]">Kalan Cüzdan</span>
                <span data-testid="death-remaining-copper" className="font-bold text-[#fde68a]">
                  {formatCopperCoins(combat.deathState.remainingCopper)}
                </span>
              </div>
              <div className="border-t border-[#322036] pt-2 font-sans text-[11px] text-[#86efac]">
                Eşyaların, ekipmanların ve Kadim Paraların ({combat.wallet.ancientTokens}) güvende.
              </div>
            </div>

            <button
              type="button"
              data-testid="respawn-btn"
              onClick={handleRespawn}
              className="mt-5 w-full cursor-pointer border-2 border-[#f2b749] bg-[#1f6b62] px-4 py-2.5 text-sm font-bold tracking-wide text-[#f8fafc] transition-colors hover:bg-[#27857a] focus-visible:outline-2 focus-visible:outline-[#f2b749]"
            >
              Yeniden Doğ
            </button>
          </div>
        </div>
      )}
    </>
  );
}
