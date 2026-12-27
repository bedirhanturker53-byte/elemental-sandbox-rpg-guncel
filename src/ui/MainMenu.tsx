import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';
import { ErrorLogger } from '../core/ErrorLogger';
import { eventBus, type KeyBindings } from '../core/EventBus';
import { formatKeyCodeLabel } from '../core/SettingsManager';
import { getAllDifficultyProfiles } from '../data/DifficultyRegistry';
import type {
  DifficultyId,
  SaveOperationFeedback,
  WorldSize,
  WorldSlotSummary,
} from '../data/types';
import { readJsonFile } from '../storage/BackupManager';
import { getDifficultyProfile, parseWorldSeedInput } from '../systems/difficultyLogic';
import { soundEngine } from '../audio/SoundEngine';
import { ElementalCrestIcon } from './HUD';
import { FullscreenToggleButton } from './FullscreenToggleButton';
import { PWAInstallButton } from './PWAInstallButton';
import { ReleaseNotesModal } from './ReleaseNotesModal';

type MenuScreen = 'home' | 'create' | 'select';

interface MainMenuProps {
  readonly worlds: readonly WorldSlotSummary[];
  readonly keyBindings: KeyBindings;
  readonly saveFeedback: SaveOperationFeedback | null;
  readonly onOpenSettings: () => void;
  readonly onOpenHelp: () => void;
}

const WORLD_SIZE_OPTIONS: ReadonlyArray<{
  readonly size: WorldSize;
  readonly title: string;
  readonly dims: string;
  readonly note: string;
}> = [
  {
    size: 'small',
    title: 'Küçük',
    dims: '800 × 300',
    note: 'Hızlı keşif ve kısa maceralar',
  },
  {
    size: 'medium',
    title: 'Orta',
    dims: '1600 × 500',
    note: 'Önerilen · Dengeli keşif ve zindanlar',
  },
  {
    size: 'large',
    title: 'Büyük',
    dims: '2400 × 650',
    note: 'Geniş kıtalar ve derin mağaralar',
  },
];

const SIZE_SHORT_LABEL: Readonly<Record<WorldSize, string>> = Object.freeze({
  small: 'Küçük',
  medium: 'Orta',
  large: 'Büyük',
});

const SIX_ELEMENT_ACCENTS: ReadonlyArray<{ readonly id: string; readonly color: string; readonly name: string }> = [
  { id: 'fire', color: '#f97316', name: 'Ateş' },
  { id: 'water', color: '#38bdf8', name: 'Su' },
  { id: 'earth', color: '#84cc16', name: 'Toprak' },
  { id: 'air', color: '#e2e8f0', name: 'Hava' },
  { id: 'ice', color: '#67e8f9', name: 'Buz' },
  { id: 'lightning', color: '#facc15', name: 'Yıldırım' },
];

const PIXEL_STARS: ReadonlyArray<{
  readonly left: string;
  readonly top: string;
  readonly size: number;
  readonly delay: string;
  readonly color: string;
}> = [
  { left: '6%', top: '9%', size: 3, delay: '0.0s', color: '#fef9c3' },
  { left: '14%', top: '18%', size: 2, delay: '0.8s', color: '#e0f2fe' },
  { left: '22%', top: '7%', size: 2, delay: '1.5s', color: '#fde68a' },
  { left: '31%', top: '14%', size: 3, delay: '2.1s', color: '#ffffff' },
  { left: '43%', top: '6%', size: 2, delay: '0.4s', color: '#bae6fd' },
  { left: '58%', top: '11%', size: 2, delay: '1.9s', color: '#fef08a' },
  { left: '67%', top: '8%', size: 3, delay: '1.1s', color: '#ffffff' },
  { left: '76%', top: '17%', size: 2, delay: '2.6s', color: '#e0f2fe' },
  { left: '84%', top: '10%', size: 3, delay: '0.6s', color: '#fde68a' },
  { left: '92%', top: '21%', size: 2, delay: '1.7s', color: '#ffffff' },
  { left: '11%', top: '31%', size: 2, delay: '2.3s', color: '#cbd5e1' },
  { left: '79%', top: '29%', size: 2, delay: '0.3s', color: '#bae6fd' },
];

const PIXEL_FIREFLIES: ReadonlyArray<{
  readonly left: string;
  readonly bottom: string;
  readonly delay: string;
  readonly color: string;
}> = [
  { left: '9%', bottom: '18%', delay: '0.0s', color: '#fde047' },
  { left: '21%', bottom: '12%', delay: '1.4s', color: '#6ee7b7' },
  { left: '34%', bottom: '20%', delay: '2.7s', color: '#fbbf24' },
  { left: '68%', bottom: '15%', delay: '0.9s', color: '#6ee7b7' },
  { left: '82%', bottom: '22%', delay: '2.1s', color: '#fde047' },
  { left: '91%', bottom: '13%', delay: '3.2s', color: '#38bdf8' },
];

function formatSavedDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) {
    return iso;
  }
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function generateRandomSeed(): number {
  return Math.floor(100_000 + Math.random() * 899_999);
}

/**
 * Pure CSS + Inline Pixel SVG Parallax Backdrop.
 * Zero external URLs, zero extra Phaser canvases, zero RAF/timers; unmounts cleanly on game start.
 */
function LivePixelParallaxBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-testid="main-menu-parallax-backdrop"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{
        background:
          'linear-gradient(180deg, #070b1a 0%, #101936 32%, #1d274c 58%, #3c2f54 78%, #6d4347 92%, #111b2c 100%)',
      }}
    >
      {/* Crisp Pixel Stars */}
      {PIXEL_STARS.map((star, idx) => (
        <span
          key={idx}
          className="menu-star-twinkle absolute block"
          style={{
            left: star.left,
            top: star.top,
            width: `${star.size}px`,
            height: `${star.size}px`,
            backgroundColor: star.color,
            animationDelay: star.delay,
          }}
        />
      ))}

      {/* Pixel Moon */}
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className="absolute top-[9%] right-[12%] h-12 w-12 opacity-90 sm:h-16 sm:w-16"
      >
        <rect x="5" y="1" width="6" height="1" fill="#fef3c7" />
        <rect x="3" y="2" width="10" height="1" fill="#fef3c7" />
        <rect x="2" y="3" width="11" height="2" fill="#fde68a" />
        <rect x="1" y="5" width="12" height="6" fill="#fde68a" />
        <rect x="2" y="11" width="11" height="2" fill="#fcd34d" />
        <rect x="3" y="13" width="10" height="1" fill="#fcd34d" />
        <rect x="5" y="14" width="6" height="1" fill="#f59e0b" />
        {/* Crescent shadow */}
        <rect x="9" y="3" width="4" height="2" fill="#131d3d" />
        <rect x="10" y="5" width="4" height="6" fill="#131d3d" />
        <rect x="9" y="11" width="4" height="2" fill="#131d3d" />
        {/* Subtle crater pixel */}
        <rect x="4" y="6" width="2" height="2" fill="#f59e0b" />
        <rect x="6" y="10" width="2" height="1" fill="#f59e0b" />
      </svg>

      {/* Slow Drifting Pixel Clouds (Layer 1 — Far) */}
      <div className="menu-cloud-track-slow absolute top-[14%] left-0 flex w-[200%] opacity-45">
        {[0, 1].map((dup) => (
          <svg
            key={dup}
            viewBox="0 0 320 40"
            preserveAspectRatio="none"
            shapeRendering="crispEdges"
            className="h-14 w-1/2 shrink-0 sm:h-20"
          >
            <g fill="#5b6ea3">
              <rect x="16" y="16" width="32" height="8" />
              <rect x="22" y="10" width="20" height="6" />
              <rect x="10" y="20" width="44" height="5" />
              <rect x="102" y="12" width="42" height="8" />
              <rect x="112" y="6" width="24" height="6" />
              <rect x="96" y="16" width="54" height="5" />
              <rect x="208" y="18" width="36" height="7" />
              <rect x="216" y="12" width="20" height="6" />
              <rect x="276" y="10" width="28" height="7" />
            </g>
            <g fill="#8aa0d4">
              <rect x="22" y="10" width="16" height="2" />
              <rect x="112" y="6" width="20" height="2" />
              <rect x="216" y="12" width="16" height="2" />
            </g>
          </svg>
        ))}
      </div>

      {/* Faster Drifting Pixel Clouds (Layer 2 — Mid) */}
      <div className="menu-cloud-track-fast absolute top-[28%] left-0 flex w-[200%] opacity-55">
        {[0, 1].map((dup) => (
          <svg
            key={dup}
            viewBox="0 0 320 36"
            preserveAspectRatio="none"
            shapeRendering="crispEdges"
            className="h-12 w-1/2 shrink-0 sm:h-16"
          >
            <g fill="#7d628c">
              <rect x="44" y="14" width="38" height="7" />
              <rect x="54" y="9" width="20" height="5" />
              <rect x="38" y="18" width="50" height="4" />
              <rect x="160" y="12" width="46" height="7" />
              <rect x="170" y="7" width="26" height="5" />
              <rect x="252" y="16" width="42" height="6" />
              <rect x="262" y="11" width="22" height="5" />
            </g>
            <g fill="#d99a7e">
              <rect x="54" y="9" width="16" height="2" />
              <rect x="170" y="7" width="20" height="2" />
              <rect x="262" y="11" width="18" height="2" />
            </g>
          </svg>
        ))}
      </div>

      {/* Distant Pixel Mountain Range Silhouette (Layer 3) */}
      <svg
        viewBox="0 0 320 90"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="absolute right-0 bottom-0 left-0 h-[36%] w-full sm:h-[42%]"
      >
        <polygon
          fill="#1b2645"
          points="0,90 0,58 18,46 32,46 48,30 62,30 82,48 98,48 118,22 134,22 154,44 176,36 196,18 214,18 238,44 260,34 282,26 300,38 320,30 320,90"
        />
        {/* Subtle moonlit snow-peak pixels */}
        <rect x="48" y="30" width="14" height="3" fill="#465c8c" />
        <rect x="118" y="22" width="16" height="4" fill="#4f679c" />
        <rect x="196" y="18" width="18" height="4" fill="#5b73ab" />
        <rect x="282" y="26" width="10" height="3" fill="#465c8c" />
      </svg>

      {/* Foreground Pixel Pine Forest & Foothills Silhouette (Layer 4) */}
      <svg
        viewBox="0 0 320 72"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        className="absolute right-0 bottom-0 left-0 h-[24%] w-full sm:h-[28%]"
      >
        {/* Dark emerald-slate ridge */}
        <polygon
          fill="#0d1828"
          points="0,72 0,44 24,38 52,42 84,34 116,44 152,38 190,46 228,36 266,42 296,35 320,40 320,72"
        />
        {/* Pixel Pine Silhouettes along ridge */}
        <g fill="#08101c">
          {[8, 22, 34, 62, 76, 92, 134, 148, 212, 226, 240, 274, 290, 306].map((tx, i) => {
            const topY = i % 3 === 0 ? 18 : i % 2 === 0 ? 22 : 26;
            return (
              <g key={tx}>
                <rect x={tx} y={topY} width="2" height="4" />
                <rect x={tx - 2} y={topY + 4} width="6" height="5" />
                <rect x={tx - 4} y={topY + 9} width="10" height="6" />
                <rect x={tx - 5} y={topY + 15} width="12" height="8" />
                <rect x={tx - 1} y={topY + 23} width="4" height="14" />
              </g>
            );
          })}
        </g>
        {/* Ground base */}
        <rect x="0" y="54" width="320" height="18" fill="#070d18" />
        {/* Warm camp-lantern pixels in the forest */}
        <rect x="52" y="47" width="3" height="3" fill="#f59e0b" />
        <rect x="53" y="46" width="1" height="1" fill="#fef08a" />
        <rect x="254" y="48" width="3" height="3" fill="#38bdf8" />
        <rect x="255" y="47" width="1" height="1" fill="#e0f2fe" />
      </svg>

      {/* Drifting Pixel Fireflies */}
      {PIXEL_FIREFLIES.map((ff, idx) => (
        <span
          key={idx}
          className="menu-firefly absolute block h-1 w-1"
          style={{
            left: ff.left,
            bottom: ff.bottom,
            backgroundColor: ff.color,
            boxShadow: `0 0 6px ${ff.color}`,
            animationDelay: ff.delay,
          }}
        />
      ))}

      {/* Subtle Vignette for Crisp Panel Readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(7, 12, 24, 0.18) 0%, rgba(5, 9, 18, 0.62) 100%)',
        }}
      />
    </div>
  );
}

export function MainMenu({
  worlds,
  keyBindings,
  saveFeedback,
  onOpenSettings,
  onOpenHelp,
}: MainMenuProps) {
  const [screen, setScreen] = useState<MenuScreen>('home');
  const [worldName, setWorldName] = useState<string>('');
  const [seedText, setSeedText] = useState<string>('');
  const [worldSize, setWorldSize] = useState<WorldSize>('medium');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [confirmDeleteSlotId, setConfirmDeleteSlotId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedSeedSlotId, setCopiedSeedSlotId] = useState<string | null>(null);
  const [showReleaseNotes, setShowReleaseNotes] = useState<boolean>(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    console.info('[boot] MainMenu mounted', { worldsCount: worlds.length });
  }, []);

  const mostRecent = worlds.length > 0 ? worlds[0] : null;
  const difficulties = getAllDifficultyProfiles();
  const selectedDiffProfile = getDifficultyProfile(difficulty);

  const openCreateScreen = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setWorldName(`Yeni Dünya ${worlds.length + 1}`);
    setSeedText('');
    setWorldSize('medium');
    setDifficulty('normal');
    setScreen('create');
  };

  const openSelectScreen = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setConfirmDeleteSlotId(null);
    setImportError(null);
    eventBus.emit('UI_COMMAND', { type: 'WORLD_REFRESH_LIST' });
    setScreen('select');
  };

  const handleContinueOrQuickStart = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'WORLD_CONTINUE_OR_QUICKSTART' });
  };

  const handleRandomSeed = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setSeedText(String(generateRandomSeed()));
  };

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const finalSeed = parseWorldSeedInput(seedText);
    const finalName = worldName.trim() || `Yeni Dünya ${worlds.length + 1}`;
    eventBus.emit('UI_COMMAND', {
      type: 'WORLD_CREATE',
      worldName: finalName,
      seed: finalSeed,
      size: worldSize,
      difficulty,
    });
  };

  const handleCopySeed = (slotId: string, seed: number) => {
    const text = String(seed);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch((err: unknown) => {
        ErrorLogger.capture('MainMenu.copySeed', err);
      });
    }
    setCopiedSeedSlotId(slotId);
    window.setTimeout(() => {
      setCopiedSeedSlotId((prev) => (prev === slotId ? null : prev));
    }, 1800);
  };

  const handlePlaySlot = (slotId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'WORLD_LOAD_SLOT', slotId });
  };

  const handleExportSlot = (slotId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'WORLD_EXPORT_SLOT_JSON', slotId });
  };

  const handleConfirmDeleteSlot = (slotId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setConfirmDeleteSlotId(null);
    eventBus.emit('UI_COMMAND', { type: 'WORLD_DELETE_SLOT', slotId });
  };

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    setImportError(null);
    try {
      const jsonText = await readJsonFile(file);
      eventBus.emit('UI_COMMAND', { type: 'WORLD_IMPORT_NEW_SLOT', jsonText });
    } catch (err: unknown) {
      ErrorLogger.capture('MainMenu.importJson', err);
      setImportError('JSON dosyası okunamadı.');
    }
  };

  const leftLabel = formatKeyCodeLabel(keyBindings.moveLeft);
  const rightLabel = formatKeyCodeLabel(keyBindings.moveRight);
  const jumpLabel = formatKeyCodeLabel(keyBindings.jump);
  const pauseLabel = formatKeyCodeLabel(keyBindings.pause);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="main-menu-title"
      data-testid="main-menu"
      className="safe-area-modal fixed inset-0 z-30 flex items-center justify-center overflow-hidden select-none"
    >
      <LivePixelParallaxBackdrop />

      {/* HOME SCREEN */}
      {screen === 'home' && (
        <div className="rpg-panel rpg-modal-panel rpg-scroll relative z-10 max-h-[94dvh] w-full max-w-[440px] overflow-y-auto bg-[#0e1729]/92 p-4 sm:p-6 [@media(max-height:520px)]:p-3">
          {/* 6-Element Top Accent Strip */}
          <div className="mb-3 [@media(max-height:520px)]:mb-1.5 flex h-1 w-full overflow-hidden">
            {SIX_ELEMENT_ACCENTS.map((el) => (
              <span
                key={el.id}
                title={el.name}
                className="flex-1"
                style={{ backgroundColor: el.color }}
              />
            ))}
          </div>

          {/* Pixel-RPG Hero Title & Emblem */}
          <div className="flex flex-col items-center text-center">
            <div className="flex h-11 w-11 sm:h-14 sm:w-14 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8 items-center justify-center border-2 border-[#f2b749] bg-[#13203a] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_0_rgba(5,9,18,0.85)]">
              <ElementalCrestIcon />
            </div>
            <h1
              id="main-menu-title"
              className="mt-2.5 sm:mt-3.5 [@media(max-height:520px)]:mt-1.5 text-lg sm:text-2xl [@media(max-height:520px)]:text-base font-black tracking-wider text-[#f8fafc] [text-shadow:0_2px_0_rgba(0,0,0,0.9),0_0_18px_rgba(242,183,73,0.28)]"
            >
              ELEMENTAL SANDBOX RPG
            </h1>
            <div className="mt-1 [@media(max-height:520px)]:mt-0.5 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10.5px] text-[#a9bbd6]">
              <button
                type="button"
                data-testid="menu-release-notes-btn"
                title="v5.1.5 Yenilikler ve Rehber penceresini aç"
                onClick={(event) => {
                  event.currentTarget.blur();
                  soundEngine.playSfx('ui_click', { fromUserGesture: true });
                  setShowReleaseNotes(true);
                }}
                className="cursor-pointer border border-[#f2b749]/85 bg-[#271e0c] px-1.5 py-0.5 font-bold text-[#fde68a] transition-colors hover:border-[#fef08a] hover:bg-[#3a2c10] hover:text-white"
              >
                ✦ v5.1.5
              </button>
              <span>Dünya v10 · 16-Bit Piksel-Sanat Motoru</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-4 sm:mt-5 [@media(max-height:520px)]:mt-2.5 flex flex-col gap-2 [@media(max-height:520px)]:gap-1.5">
            {/* Primary Continue / Quick Start CTA */}
            <button
              type="button"
              data-start="true"
              data-testid="menu-continue-btn"
              onClick={handleContinueOrQuickStart}
              className="rpg-btn-emerald w-full cursor-pointer px-4 py-2.5 sm:py-3 [@media(max-height:520px)]:py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#f2b749]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold tracking-wide text-white">
                  ▶ {mostRecent ? 'Devam Et' : 'Hızlı Başlat'}
                </span>
                {mostRecent && (
                  <span
                    style={{
                      borderColor: getDifficultyProfile(mostRecent.difficulty).badgeColor,
                      color: getDifficultyProfile(mostRecent.difficulty).badgeColor,
                    }}
                    className="border bg-[#0b1322] px-1.5 py-0.5 font-mono text-[10px] font-bold"
                  >
                    {getDifficultyProfile(mostRecent.difficulty).name}
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate font-mono text-[10.5px] text-[#d1fae5]">
                {mostRecent
                  ? `${mostRecent.worldName} · Lv ${mostRecent.playerLevel} · Gün ${mostRecent.day} · ${SIZE_SHORT_LABEL[mostRecent.size]}`
                  : 'Orta Dünya (v7) · Normal Zorluk · Hemen maceraya atıl'}
              </div>
            </button>

            <button
              type="button"
              data-testid="menu-new-world-btn"
              onClick={openCreateScreen}
              className="rpg-btn-gold w-full cursor-pointer px-4 py-2 sm:py-2.5 [@media(max-height:520px)]:py-1.5 text-sm font-bold tracking-wide transition-colors"
            >
              ✦ Yeni Dünya Oluştur
            </button>

            <button
              type="button"
              data-testid="menu-select-world-btn"
              onClick={openSelectScreen}
              className="rpg-btn flex w-full cursor-pointer items-center justify-between px-4 py-2 sm:py-2.5 [@media(max-height:520px)]:py-1.5 text-sm font-bold transition-colors"
            >
              <span>🌍 Kayıtlı Dünyalar</span>
              <span
                data-testid="menu-world-count"
                className="border border-[#2b4269] bg-[#0b1322] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#7dd3fc]"
              >
                {worlds.length} Kayıtlı
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2 [@media(max-height:520px)]:gap-1.5">
              <button
                type="button"
                data-testid="menu-settings-btn"
                onClick={(event) => {
                  event.currentTarget.blur();
                  onOpenSettings();
                }}
                className="rpg-btn w-full cursor-pointer px-3 py-2 [@media(max-height:520px)]:py-1.5 text-xs sm:text-sm font-semibold transition-colors"
              >
                ⚙ Ayarlar
              </button>
              <button
                type="button"
                data-testid="menu-help-btn"
                onClick={(event) => {
                  event.currentTarget.blur();
                  onOpenHelp();
                }}
                className="rpg-btn w-full cursor-pointer px-3 py-2 [@media(max-height:520px)]:py-1.5 text-xs sm:text-sm font-semibold text-[#fde68a] transition-colors"
              >
                ❓ Kontroller
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <FullscreenToggleButton compact testId="menu-fullscreen-btn" className="w-full" />
              <PWAInstallButton compact />
            </div>
          </div>

          <p className="mt-3 sm:mt-4 [@media(max-height:520px)]:hidden border-t border-[#24344f] pt-2.5 text-center font-mono text-[10px] leading-relaxed text-[#8da3c4]">
            {leftLabel}/{rightLabel} Hareket · {jumpLabel} Zıpla · I Envanter · C Üretim · M Harita ·{' '}
            {pauseLabel} Duraklat
          </p>
        </div>
      )}

      {/* CREATE NEW WORLD SCREEN */}
      {screen === 'create' && (
        <form
          onSubmit={handleCreateSubmit}
          data-testid="create-world-screen"
          className="rpg-panel rpg-modal-panel relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden text-[#e7eef8]"
        >
          <div className="rpg-header flex items-center justify-between px-4 py-2.5 sm:px-5 sm:py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center border border-[#f2b749] bg-[#2a210f] text-sm font-bold text-[#fde68a]">
                ✦
              </span>
              <div>
                <h2 id="main-menu-title" className="text-sm sm:text-base font-extrabold text-[#f4f7fb]">
                  Yeni Dünya Oluştur
                </h2>
                <p className="text-[11px] text-[#9fb2cf]">
                  Dünya adı, tohum (seed), boyut ve zorluk seviyesini belirle.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="create-world-back-btn"
              onClick={() => setScreen('home')}
              className="rpg-btn cursor-pointer px-3 py-1.5 text-xs font-semibold"
            >
              Geri
            </button>
          </div>

          <div className="rpg-scroll flex-1 space-y-4 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
            {/* Name + Seed */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              <div>
                <label
                  htmlFor="create-world-name"
                  className="mb-1 block text-xs font-bold text-[#cbd8eb]"
                >
                  Dünya Adı
                </label>
                <input
                  id="create-world-name"
                  data-testid="create-world-name-input"
                  type="text"
                  maxLength={40}
                  value={worldName}
                  onChange={(e) => setWorldName(e.target.value)}
                  placeholder={`Yeni Dünya ${worlds.length + 1}`}
                  className="w-full border border-[#3a4f73] bg-[#0b1324] px-3 py-2 text-sm text-[#f8fafc] focus:border-[#f2b749] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="create-world-seed"
                  className="mb-1 block text-xs font-bold text-[#cbd8eb]"
                >
                  Tohum (Seed — Boş = Rastgele)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="create-world-seed"
                    data-testid="create-world-seed-input"
                    type="text"
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value.slice(0, 32))}
                    placeholder="Örn: 4242"
                    className="min-w-0 flex-1 border border-[#3a4f73] bg-[#0b1324] px-3 py-2 font-mono text-sm text-[#f8fafc] focus:border-[#f2b749] focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="create-world-random-seed-btn"
                    onClick={handleRandomSeed}
                    className="rpg-btn-gold shrink-0 cursor-pointer px-2.5 py-2 text-xs font-semibold"
                  >
                    Rastgele Seed
                  </button>
                </div>
              </div>
            </div>

            {/* World Size */}
            <div>
              <div className="mb-1.5 text-xs font-bold text-[#cbd8eb]">Dünya Boyutu</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {WORLD_SIZE_OPTIONS.map((opt) => {
                  const selected = worldSize === opt.size;
                  return (
                    <button
                      key={opt.size}
                      type="button"
                      data-testid={`create-size-${opt.size}`}
                      onClick={() => setWorldSize(opt.size)}
                      className={`cursor-pointer border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#f2b749] bg-[#1c2e4d] text-white'
                          : 'border-[#2c3e5e] bg-[#131f36] text-[#cbd8eb] hover:border-[#4b6796]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{opt.title}</span>
                        <span className="font-mono text-[10px] text-[#9fb2cf]">{opt.dims}</span>
                      </div>
                      <div className="mt-1 text-[10.5px] text-[#8da3c4]">{opt.note}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Selection */}
            <div>
              <div className="mb-1.5 text-xs font-bold text-[#cbd8eb]">Zorluk Seviyesi</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {difficulties.map((prof) => {
                  const selected = difficulty === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      data-testid={`create-diff-${prof.id}`}
                      onClick={() => setDifficulty(prof.id)}
                      style={{
                        borderColor: selected ? prof.badgeColor : undefined,
                      }}
                      className={`cursor-pointer border-2 p-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-[#1a2944] text-white'
                          : 'border-[#283a57] bg-[#121d33] text-[#cbd8eb] hover:border-[#4b6796]'
                      }`}
                    >
                      <div
                        style={{ color: prof.badgeColor }}
                        className="text-xs font-extrabold tracking-wide uppercase"
                      >
                        {prof.id === 'expert' ? `🔥 ${prof.name} (Expert)` : prof.name}
                      </div>
                      <div className="mt-1 space-y-0.5 font-mono text-[10px] text-[#a9bbd6]">
                        <div>Can ×{prof.enemyHpMultiplier.toFixed(2)}</div>
                        <div>Hasar ×{prof.enemyDamageMultiplier.toFixed(2)}</div>
                        <div>Bakır ×{prof.copperMultiplier.toFixed(2)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Difficulty Details */}
              <div className="rpg-subpanel mt-2.5 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    style={{ color: selectedDiffProfile.badgeColor }}
                    className="font-bold"
                  >
                    {selectedDiffProfile.name} Modu
                  </span>
                  <span className="font-mono text-[10.5px] text-[#9fb2cf]">
                    Boss Can ×{selectedDiffProfile.bossHpMultiplier.toFixed(2)} · Ek Mermi +
                    {selectedDiffProfile.bossExtraProjectiles} · Bonus Kadim Para +
                    {selectedDiffProfile.bonusAncientTokensOnBoss}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#cbd8eb]">
                  {selectedDiffProfile.shortDescription}
                </p>
                {selectedDiffProfile.warningText && (
                  <div
                    data-testid="create-hardcore-warning"
                    className="mt-2 border border-[#dc2626] bg-[#311015] px-2.5 py-2 text-[11px] font-bold text-[#fecaca]"
                  >
                    {selectedDiffProfile.warningText}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rpg-footer flex items-center justify-end gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
            <button
              type="button"
              onClick={() => setScreen('home')}
              className="rpg-btn cursor-pointer px-4 py-2 text-xs font-semibold"
            >
              İptal
            </button>
            <button
              type="submit"
              data-testid="create-world-submit-btn"
              className="rpg-btn-emerald cursor-pointer px-5 py-2 text-xs font-extrabold tracking-wide transition-colors"
            >
              Dünyayı Oluştur ve Başla
            </button>
          </div>
        </form>
      )}

      {/* WORLD SELECTION SCREEN */}
      {screen === 'select' && (
        <div
          data-testid="world-select-screen"
          className="rpg-panel rpg-modal-panel relative z-10 flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden text-[#e7eef8]"
        >
          <div className="rpg-header flex items-center justify-between px-4 py-2.5 sm:px-5 sm:py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center border border-[#38bdf8] bg-[#0e263d] text-sm font-bold text-[#7dd3fc]">
                🌍
              </span>
              <div>
                <h2 id="main-menu-title" className="text-sm sm:text-base font-extrabold text-[#f4f7fb]">
                  Kayıtlı Dünyalar ({worlds.length})
                </h2>
                <p className="text-[11px] text-[#9fb2cf]">
                  Kayıtlı dünyaların son oynanma sırasına göre listelenir.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="world-select-back-btn"
              onClick={() => setScreen('home')}
              className="rpg-btn cursor-pointer px-3 py-1.5 text-xs font-semibold"
            >
              Geri
            </button>
          </div>

          <div className="rpg-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
            {worlds.length === 0 ? (
              <div
                data-testid="world-select-empty"
                className="rpg-subpanel p-6 text-center"
              >
                <p className="text-sm font-semibold text-[#cbd8eb]">
                  Henüz kayıtlı bir dünya bulunmuyor.
                </p>
                <p className="mt-1 text-xs text-[#8da3c4]">
                  Yeni bir dünya oluşturabilir veya JSON yedeğinden içe aktarabilirsin.
                </p>
                <button
                  type="button"
                  onClick={openCreateScreen}
                  className="rpg-btn-emerald mt-4 cursor-pointer px-4 py-2 text-xs font-bold"
                >
                  ✦ Yeni Dünya Oluştur
                </button>
              </div>
            ) : (
              worlds.map((world) => {
                const diffProf = getDifficultyProfile(world.difficulty);
                const isConfirmingDelete = confirmDeleteSlotId === world.slotId;
                const sizeKb = (world.sizeBytes / 1024).toFixed(1);
                return (
                  <article
                    key={world.slotId}
                    data-testid={`world-card-${world.slotId}`}
                    data-world-name={world.worldName}
                    data-difficulty={world.difficulty}
                    className="rpg-subpanel flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-extrabold text-[#f8fafc]">
                          {world.worldName}
                        </h3>
                        <span
                          style={{
                            borderColor: diffProf.badgeColor,
                            color: diffProf.badgeColor,
                          }}
                          className="border bg-[#0b1324] px-1.5 py-0.5 font-mono text-[10px] font-bold"
                        >
                          {diffProf.name}
                        </span>
                        {world.storyCompleted && (
                          <span className="border border-[#f2b749] bg-[#2e210a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#fde68a]">
                            Ana Hikâye Tamamlandı
                          </span>
                        )}
                        {world.devToolsUsed && (
                          <span
                            data-testid={`world-dev-badge-${world.slotId}`}
                            className="border border-[#a855f7] bg-[#241038] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e9d5ff]"
                          >
                            DEV
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#a9bbd6]">
                        <span>Seviye {world.playerLevel}</span>
                        <span>·</span>
                        <span>Gün {world.day}</span>
                        <span>·</span>
                        <span>Boss {world.defeatedBossCount}/6</span>
                        <span>·</span>
                        <span>{SIZE_SHORT_LABEL[world.size]}</span>
                        <span>·</span>
                        <span>Tohum: {world.seed}</span>
                        <button
                          type="button"
                          data-testid={`world-copy-seed-${world.slotId}`}
                          onClick={() => handleCopySeed(world.slotId, world.seed)}
                          className="cursor-pointer border border-[#32476b] bg-[#101c33] px-1.5 py-0.2 text-[9.5px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white"
                        >
                          {copiedSeedSlotId === world.slotId ? '✓ Kopyalandı' : '📋 Kopyala'}
                        </button>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[#7e95b8]">
                        Son Kayıt: {formatSavedDate(world.savedAtIso)} · {sizeKb} KB
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`world-play-${world.slotId}`}
                        onClick={(e) => handlePlaySlot(world.slotId, e)}
                        className="rpg-btn-emerald cursor-pointer px-3.5 py-1.5 text-xs font-bold"
                      >
                        Oyna
                      </button>
                      <button
                        type="button"
                        data-testid={`world-export-${world.slotId}`}
                        onClick={(e) => handleExportSlot(world.slotId, e)}
                        className="rpg-btn cursor-pointer px-2.5 py-1.5 text-xs font-semibold"
                      >
                        ⬇ Dışa Aktar
                      </button>
                      {isConfirmingDelete ? (
                        <>
                          <button
                            type="button"
                            data-testid={`world-delete-confirm-${world.slotId}`}
                            onClick={(e) => handleConfirmDeleteSlot(world.slotId, e)}
                            className="cursor-pointer border border-[#ef4444] bg-[#7f1d1d] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#991b1b]"
                          >
                            Emin misin? Sil
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlotId(null)}
                            className="rpg-btn cursor-pointer px-2 py-1.5 text-xs"
                          >
                            İptal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          data-testid={`world-delete-${world.slotId}`}
                          onClick={() => setConfirmDeleteSlotId(world.slotId)}
                          className="cursor-pointer border border-[#7f1d1d] bg-[#2a1216] px-2.5 py-1.5 text-xs font-semibold text-[#fca5a5] hover:border-[#ef4444] hover:text-white"
                        >
                          Sil
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}

            {(importError || saveFeedback) && (
              <div
                data-testid="world-select-feedback"
                className={`border px-3 py-2 font-mono text-xs ${
                  importError || saveFeedback?.status === 'error'
                    ? 'border-[#b91c1c] bg-[#2a1216] text-[#fecaca]'
                    : 'border-[#1f7a5c] bg-[#0f2922] text-[#a7f3d0]'
                }`}
              >
                {importError ?? saveFeedback?.message}
              </div>
            )}
          </div>

          <div className="rpg-footer flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
            <div>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                data-testid="world-import-input"
                onChange={handleImportFileChange}
                className="hidden"
              />
              <button
                type="button"
                data-testid="world-import-btn"
                onClick={() => importInputRef.current?.click()}
                className="rpg-btn cursor-pointer px-3.5 py-1.5 text-xs font-semibold text-[#bae6fd]"
              >
                ⬆ Kayıt İçe Aktar (.json)
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openCreateScreen}
                className="rpg-btn-emerald cursor-pointer px-3.5 py-1.5 text-xs font-bold"
              >
                + Yeni Dünya
              </button>
              <button
                type="button"
                onClick={() => setScreen('home')}
                className="rpg-btn cursor-pointer px-3.5 py-1.5 text-xs font-semibold"
              >
                Ana Menü
              </button>
            </div>
          </div>
        </div>
      )}
      {showReleaseNotes && <ReleaseNotesModal onClose={() => setShowReleaseNotes(false)} />}
    </div>
  );
}
