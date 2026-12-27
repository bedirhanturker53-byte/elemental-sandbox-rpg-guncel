import { useEffect, useState, type ChangeEvent, type MouseEvent } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import type { AudioSettings, ControlMode, GameSettings, KeyBindings } from '../core/EventBus';
import {
  formatKeyCodeLabel,
  GRAPHICS_QUALITY_PROFILES,
  MAX_CAMERA_ZOOM,
  MAX_HUD_SCALE,
  MAX_TOUCH_CONTROL_SCALE,
  MIN_CAMERA_ZOOM,
  MIN_HUD_SCALE,
  MIN_TOUCH_CONTROL_SCALE,
  settingsManager,
} from '../core/SettingsManager';
import type { GraphicsQuality } from '../data/types';
import { RpgModalShell } from './components/RpgModalShell';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  readonly settings: GameSettings;
  readonly onClose: () => void;
  readonly onOpenTouchLayoutEditor?: () => void;
}

type SettingsSectionFilter = 'all' | 'display' | 'audio' | 'gameplay' | 'data';

const SECTION_TABS: ReadonlyArray<{ readonly id: SettingsSectionFilter; readonly label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'display', label: 'Görüntü & Kamera' },
  { id: 'audio', label: 'Ses' },
  { id: 'gameplay', label: 'Oynanış & Tuşlar' },
  { id: 'data', label: 'Veri & Gelişmiş' },
];

const KEY_BINDING_ROWS: ReadonlyArray<{
  readonly action: keyof KeyBindings;
  readonly label: string;
}> = [
  { action: 'moveLeft', label: 'Sola Hareket' },
  { action: 'moveRight', label: 'Sağa Hareket' },
  { action: 'jump', label: 'Zıplama' },
  { action: 'pause', label: 'Duraklat / Menü' },
  { action: 'toggleDevTools', label: 'DevTools Aç / Kapa' },
  { action: 'spell1', label: 'Büyü Yuvası 1' },
  { action: 'spell2', label: 'Büyü Yuvası 2' },
  { action: 'spell3', label: 'Büyü Yuvası 3' },
  { action: 'spell4', label: 'Büyü Yuvası 4' },
];

const AUDIO_ROWS: ReadonlyArray<{
  readonly channel: keyof AudioSettings;
  readonly label: string;
}> = [
  { channel: 'master', label: 'Ana Ses' },
  { channel: 'sfx', label: 'Efekt Sesleri (SFX)' },
  { channel: 'music', label: 'Müzik' },
];

const CONTROL_MODE_OPTIONS: ReadonlyArray<{
  readonly mode: ControlMode;
  readonly label: string;
  readonly hint: string;
}> = [
  { mode: 'auto', label: 'Otomatik', hint: 'Cihaza göre aç/kapat' },
  { mode: 'touch', label: 'Her Zaman Göster', hint: 'Dokunmatik tuşlar hep açık' },
  { mode: 'desktop', label: 'Gizle (PC)', hint: 'Klavye + Fare modu' },
];

const GRAPHICS_QUALITY_OPTIONS: ReadonlyArray<GraphicsQuality> = [
  'high',
  'balanced',
  'performance',
];

export function SettingsModal({
  settings,
  onClose,
  onOpenTouchLayoutEditor,
}: SettingsModalProps) {
  const [capturingAction, setCapturingAction] = useState<keyof KeyBindings | null>(null);
  const [activeSection, setActiveSection] = useState<SettingsSectionFilter>('all');

  useEffect(() => {
    if (!capturingAction) {
      delete document.body.dataset.capturingKey;
      return;
    }

    document.body.dataset.capturingKey = 'true';

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        setCapturingAction(null);
        return;
      }
      settingsManager.setKeyBinding(capturingAction, event.code);
      setCapturingAction(null);
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => {
      delete document.body.dataset.capturingKey;
      window.removeEventListener('keydown', handleCaptureKeyDown, true);
    };
  }, [capturingAction]);

  const handleClose = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    onClose();
  };

  const handleZoomChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      settingsManager.setCameraZoom(val);
    }
  };

  const handleHudScaleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      settingsManager.setHudScale(val);
    }
  };

  const handleControlModeSelect = (mode: ControlMode, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.setControlMode(mode);
  };

  const handleTouchScaleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      settingsManager.setTouchControlScale(val);
    }
  };

  const handleGraphicsQualitySelect = (
    quality: GraphicsQuality,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.setGraphicsQuality(quality);
  };

  const handleToggleDevToolsEnabled = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.setDevToolsEnabled(!settings.devToolsEnabled);
  };

  const handleTogglePlaytestPluginEnabled = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.setPlaytestPluginEnabled(!settings.enablePlaytestPlugin);
  };

  const handleToggleScreenShake = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.toggleScreenShake();
  };

  const handleToggleBottomShortcutBar = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.toggleShowBottomShortcutBar();
  };

  const handleToggleTerrariaAimJoystick = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.toggleTerrariaAimJoystick();
  };

  const handleToggleSmartCursor = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    settingsManager.toggleSmartCursorEnabled();
  };

  const handleAudioChange = (
    channel: keyof AudioSettings,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      settingsManager.setAudioVolume(channel, val);
    }
  };

  const handleToggleMute = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    const next = settingsManager.toggleMuted();
    if (!next.muted) {
      soundEngine.playSfx('ui_click', { fromUserGesture: true, bypassThrottle: true });
    }
  };

  const handleTestSfx = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('level_up', { fromUserGesture: true, bypassThrottle: true });
  };

  const handleReset = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setCapturingAction(null);
    settingsManager.resetDefaults();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
  };

  const showDisplay = activeSection === 'all' || activeSection === 'display';
  const showAudio = activeSection === 'all' || activeSection === 'audio';
  const showGameplay = activeSection === 'all' || activeSection === 'gameplay';
  const showData = activeSection === 'all' || activeSection === 'data';

  return (
    <RpgModalShell
      testId="settings-modal"
      closeBtnTestId="settings-close-btn"
      title="Oyun Ayarları"
      subtitle="Ses, kamera yakınlaştırma, kontrol modu ve tuş atamaları anında kaydedilir"
      accentHex="#38bdf8"
      icon={<span className="text-sm font-bold text-[#7dd3fc]">⚙</span>}
      maxWidthClass="max-w-2xl"
      heightClass="max-h-[92dvh]"
      zIndexClass="z-50"
      closeOnEscape={!capturingAction}
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={handleClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="settings-reset-btn"
            onClick={handleReset}
            className="cursor-pointer border border-[#7c2d12] bg-[#2c1509] px-3 py-1.5 text-xs font-semibold text-[#fdba74] transition-colors hover:border-[#f97316] hover:text-white"
          >
            Varsayılana Sıfırla
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="rpg-btn-emerald cursor-pointer px-4 py-1.5 text-xs font-bold"
          >
            Tamam
          </button>
        </div>
      }
    >
      {/* Section Filter Tabs */}
      <nav
        aria-label="Ayar Kategorileri"
        className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[#24344f] bg-[#101a2e] px-3 py-2 sm:px-4"
      >
        {SECTION_TABS.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`settings-tab-${tab.id}`}
              onClick={() => setActiveSection(tab.id)}
              className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                active
                  ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                  : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Settings Cards */}
      <div className="rpg-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
        {/* Display & Camera Card */}
        {showDisplay && (
          <section aria-labelledby="settings-zoom-heading" className="rpg-subpanel space-y-4 p-3.5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  id="settings-zoom-heading"
                  htmlFor="settings-zoom-slider"
                  className="text-xs font-bold tracking-wider text-[#f2b749] uppercase"
                >
                  Kamera Yakınlaştırma
                </label>
                <span
                  data-testid="settings-zoom-value"
                  className="border border-[#334666] bg-[#0b1324] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#fde68a]"
                >
                  {settings.cameraZoom.toFixed(2)}x
                </span>
              </div>
              <input
                id="settings-zoom-slider"
                data-testid="settings-zoom-slider"
                type="range"
                min={MIN_CAMERA_ZOOM}
                max={MAX_CAMERA_ZOOM}
                step={0.25}
                value={settings.cameraZoom}
                onChange={handleZoomChange}
                className="h-2 w-full cursor-pointer accent-[#f2b749]"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-[#7e95b8]">
                <span>1.50x (Geniş)</span>
                <span>2.00x (Varsayılan)</span>
                <span>3.00x (Yakın)</span>
              </div>
              <p className="mt-1 text-[10.5px] text-[#9fb2cf]">
                Oyun içinde <span className="font-mono text-[#fde68a]">+ / -</span> tuşlarıyla da
                kamera yakınlaştırmasını değiştirebilirsin.
              </p>
            </div>

            <div className="border-t border-[#22324d] pt-3">
              <div className="mb-2 flex items-center justify-between">
                <label
                  id="settings-hud-scale-heading"
                  htmlFor="settings-hud-scale-slider"
                  className="text-xs font-bold tracking-wider text-[#6ee7b7] uppercase"
                >
                  Arayüz (HUD) Ölçeği
                </label>
                <span
                  data-testid="settings-hud-scale-value"
                  className="border border-[#334666] bg-[#0b1324] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#a7f3d0]"
                >
                  %{Math.round(settings.hudScale * 100)}
                </span>
              </div>
              <input
                id="settings-hud-scale-slider"
                data-testid="settings-hud-scale-slider"
                type="range"
                min={MIN_HUD_SCALE}
                max={MAX_HUD_SCALE}
                step={0.05}
                value={settings.hudScale}
                onChange={handleHudScaleChange}
                className="h-2 w-full cursor-pointer accent-[#34d399]"
              />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-[#7e95b8]">
                <span>%65 (Küçük)</span>
                <span>%85 (Mobil)</span>
                <span>%100 (Masaüstü)</span>
                <span>%115 (Büyük)</span>
              </div>
              <p className="mt-1 text-[10.5px] text-[#9fb2cf]">
                Üst HUD, harita, hotbar ve dokunmatik kontrolleri tüm ekranlarda birlikte ölçekler.
              </p>
            </div>

            <div className="border-t border-[#22324d] pt-3">
              <h3
                id="settings-graphics-heading"
                className="mb-2 text-xs font-bold tracking-wider text-[#c084fc] uppercase"
              >
                Grafik &amp; Performans Kalitesi
              </h3>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {GRAPHICS_QUALITY_OPTIONS.map((quality) => {
                  const profile = GRAPHICS_QUALITY_PROFILES[quality];
                  const selected = settings.graphicsQuality === quality;
                  return (
                    <button
                      key={quality}
                      type="button"
                      data-testid={`settings-graphics-${quality}`}
                      aria-pressed={selected}
                      onClick={(e) => handleGraphicsQualitySelect(quality, e)}
                      className={`cursor-pointer border px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#c084fc] bg-[#24163c] text-white'
                          : 'border-[#2c3e5e] bg-[#131f36] text-[#cbd8eb] hover:border-[#6e4ba3]'
                      }`}
                    >
                      <div className="text-xs font-bold">{profile.label}</div>
                      <div className="mt-0.5 text-[10px] leading-snug text-[#9fb2cf]">
                        {profile.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#22324d] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#e7eef8]">
                    Kamera Sarsıntısı (Vuruş Hissi)
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                    3. vuruş bitirici darbeler, ağır büyü patlamaları ve boss vuruşlarında hafif
                    ekran sarsıntısı uygular.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.screenShake}
                  data-testid="settings-screen-shake-toggle"
                  onClick={handleToggleScreenShake}
                  className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                    settings.screenShake
                      ? 'border-[#34d399] bg-[#0f382f] text-[#a7f3d0] hover:border-[#6ee7b7]'
                      : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                  }`}
                >
                  {settings.screenShake ? 'AÇIK' : 'KAPALI'}
                </button>
              </div>
            </div>

            <div className="border-t border-[#22324d] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#e7eef8]">
                    Alt Kısayol Çubuğunu Göster
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                    Ekranın en altında klavye tuş kısayol şeridini gösterir. Kapalıyken tuş rehberine{' '}
                    <span className="font-mono text-[#fde68a]">H</span> (Yardım) penceresinden ulaşabilirsin.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showBottomShortcutBar}
                  data-testid="settings-bottom-shortcut-bar-toggle"
                  onClick={handleToggleBottomShortcutBar}
                  className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                    settings.showBottomShortcutBar
                      ? 'border-[#34d399] bg-[#0f382f] text-[#a7f3d0] hover:border-[#6ee7b7]'
                      : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                  }`}
                >
                  {settings.showBottomShortcutBar ? 'AÇIK' : 'KAPALI'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Audio Card */}
        {showAudio && (
          <section aria-labelledby="settings-audio-heading" className="rpg-subpanel p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3
                id="settings-audio-heading"
                className="text-xs font-bold tracking-wider text-[#38bdf8] uppercase"
              >
                Ses Seviyeleri (Web Audio)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="settings-mute-btn"
                  onClick={handleToggleMute}
                  className={`cursor-pointer border px-2.5 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                    settings.muted
                      ? 'border-[#ef4444] bg-[#3a1218] text-[#fecaca] hover:bg-[#4e1820]'
                      : 'border-[#334666] bg-[#142038] text-[#bae6fd] hover:border-[#38bdf8] hover:text-white'
                  }`}
                >
                  {settings.muted ? '🔇 Sesi Aç' : '🔊 Sesi Kapat'}
                </button>
                <button
                  type="button"
                  data-testid="settings-test-sfx-btn"
                  onClick={handleTestSfx}
                  className="rpg-btn-gold cursor-pointer px-2.5 py-1 font-mono text-[10.5px] font-bold"
                >
                  Test Sesi Çal
                </button>
              </div>
            </div>
            <div className="space-y-3">
              {AUDIO_ROWS.map((row) => {
                const value = settings.audio[row.channel];
                const pct = Math.round(value * 100);
                return (
                  <div key={row.channel}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <label htmlFor={`settings-audio-${row.channel}`} className="text-[#cbd8eb]">
                        {row.label}
                      </label>
                      <span
                        data-testid={`settings-audio-val-${row.channel}`}
                        className="font-mono text-[11px] font-bold tabular-nums text-[#7dd3fc]"
                      >
                        %{pct}
                      </span>
                    </div>
                    <input
                      id={`settings-audio-${row.channel}`}
                      data-testid={`settings-audio-${row.channel}`}
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={value}
                      onChange={(e) => handleAudioChange(row.channel, e)}
                      className="h-2 w-full cursor-pointer accent-[#38bdf8]"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Gameplay & Controls Card */}
        {showGameplay && (
          <section aria-labelledby="settings-control-mode-heading" className="rpg-subpanel space-y-4 p-3.5">
            <div>
              <h3
                id="settings-control-mode-heading"
                className="mb-2 text-xs font-bold tracking-wider text-[#f2b749] uppercase"
              >
                Kontrol Modu (PC &amp; Mobil)
              </h3>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {CONTROL_MODE_OPTIONS.map((opt) => {
                  const selected = settings.controlMode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      data-testid={`settings-control-mode-${opt.mode}`}
                      aria-pressed={selected}
                      onClick={(e) => handleControlModeSelect(opt.mode, e)}
                      className={`cursor-pointer border px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#f2b749] bg-[#1c2e4d] text-white'
                          : 'border-[#2c3e5e] bg-[#131f36] text-[#cbd8eb] hover:border-[#4b6796]'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="mt-0.5 text-[10px] text-[#9fb2cf]">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="settings-touch-scale-slider"
                    className="text-xs font-semibold text-[#cbd8eb]"
                  >
                    Dokunmatik Tuş Ölçeği
                  </label>
                  <span
                    data-testid="settings-touch-scale-value"
                    className="border border-[#334666] bg-[#0b1324] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[#fde68a]"
                  >
                    %{Math.round(settings.touchControlScale * 100)}
                  </span>
                </div>
                <input
                  id="settings-touch-scale-slider"
                  data-testid="settings-touch-scale-slider"
                  type="range"
                  min={MIN_TOUCH_CONTROL_SCALE}
                  max={MAX_TOUCH_CONTROL_SCALE}
                  step={0.05}
                  value={settings.touchControlScale}
                  onChange={handleTouchScaleChange}
                  className="h-2 w-full cursor-pointer accent-[#f2b749]"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-[#7e95b8]">
                  <span>%85 (Küçük)</span>
                  <span>%100 (Varsayılan)</span>
                  <span>%125 (Büyük)</span>
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-[#22324d] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#e7eef8]">
                      Terraria Tarzı Kazma/Nişan Joystick&apos;i
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                      KAZ/SALDIR ve KOY tuşlarını basılı tutup sürükleyerek 360° sürekli kazma,
                      blok koyma ve nişan alma sağlar.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.terrariaAimJoystick}
                    data-testid="settings-terraria-aim-toggle"
                    onClick={handleToggleTerrariaAimJoystick}
                    className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                      settings.terrariaAimJoystick
                        ? 'border-[#34d399] bg-[#0f382f] text-[#a7f3d0] hover:border-[#6ee7b7]'
                        : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                    }`}
                  >
                    {settings.terrariaAimJoystick ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#e7eef8]">
                      Akıllı Blok Hedefleme (Smart Cursor)
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                      Kazarken yönündeki sonraki bloğa otomatik atlar; blok koyarken erişimdeki en
                      uygun destekli boş kareyi seçer.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.smartCursorEnabled}
                    data-testid="settings-smart-cursor-toggle"
                    onClick={handleToggleSmartCursor}
                    className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                      settings.smartCursorEnabled
                        ? 'border-[#facc15] bg-[#362809] text-[#fef08a] hover:border-[#fde047]'
                        : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                    }`}
                  >
                    {settings.smartCursorEnabled ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>
              </div>

              {onOpenTouchLayoutEditor && (
                <div className="mt-3 border-t border-[#22324d] pt-3">
                  <button
                    type="button"
                    data-testid="settings-customize-touch-layout-btn"
                    onClick={(event) => {
                      event.currentTarget.blur();
                      soundEngine.playSfx('ui_click', { fromUserGesture: true });
                      onOpenTouchLayoutEditor();
                    }}
                    className="rpg-btn-gold flex w-full cursor-pointer items-center justify-center gap-2 px-3 py-2 text-xs font-extrabold tracking-wide"
                  >
                    <span>🎛️ Kontrol Düzenini Özelleştir</span>
                    <span className="font-mono text-[10px] opacity-85">(Sürükle &amp; Bırak)</span>
                  </button>
                  <p className="mt-1 text-[10px] text-[#9fb2cf]">
                    Joystick, büyüler, mod tuşları, aksiyon kümesi ve hotbar&apos;ı ekranın istediğin
                    yerine taşıyıp boyut ve saydamlığını ayarla.
                  </p>
                </div>
              )}
            </div>

            <div className="border-t border-[#22324d] pt-3">
              <div className="mb-2.5 flex items-center justify-between">
                <h3
                  id="settings-keys-heading"
                  className="text-xs font-bold tracking-wider text-[#6ee7b7] uppercase"
                >
                  Tuş Atamaları
                </h3>
                {capturingAction && (
                  <span className="font-mono text-[10px] font-bold text-[#fde047]">
                    Yeni tuşa bas (Esc = İptal)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {KEY_BINDING_ROWS.map((row) => {
                  const isCapturing = capturingAction === row.action;
                  const code = settings.keyBindings[row.action];
                  return (
                    <div
                      key={row.action}
                      className="flex items-center justify-between gap-2 border border-[#24344f] bg-[#142038] px-2.5 py-1.5"
                    >
                      <span className="text-xs text-[#cbd8eb]">{row.label}</span>
                      <button
                        type="button"
                        data-testid={`settings-key-${row.action}`}
                        onClick={(event) => {
                          event.currentTarget.blur();
                          setCapturingAction(isCapturing ? null : row.action);
                        }}
                        className={`min-w-[72px] cursor-pointer border px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                          isCapturing
                            ? 'border-[#facc15] bg-[#3b2c0a] text-[#fef08a]'
                            : 'border-[#3a4f73] bg-[#0e1729] text-[#f4f7fb] hover:border-[#f2b749]'
                        }`}
                      >
                        {isCapturing ? 'Tuşa Bas...' : formatKeyCodeLabel(code)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Data & Advanced Card */}
        {showData && (
          <section className="rpg-subpanel space-y-3 p-3.5">
            <h3 className="text-xs font-bold tracking-wider text-[#c084fc] uppercase">
              Veri, Kayıt &amp; Geliştirici Seçenekleri
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#e7eef8]">
                  Geliştirici Araçları (F9 / DEV)
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                  Kapalıyken HUD temiz yayın modundadır ve F9 engellenir. Açıldığında test/hile
                  araçları kullanılır (dünya kartına DEV rozeti eklenir).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.devToolsEnabled}
                data-testid="settings-devtools-toggle"
                onClick={handleToggleDevToolsEnabled}
                className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                  settings.devToolsEnabled
                    ? 'border-[#a855f7] bg-[#2e1647] text-[#e9d5ff] hover:border-[#c084fc]'
                    : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                }`}
              >
                {settings.devToolsEnabled ? 'AÇIK' : 'KAPALI'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#24344f] bg-[#131f36] px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#e7eef8]">
                  🧪 Playtest &amp; Oto-Test Eklentisi
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-[#9fb2cf]">
                  Açıldığında HUD&apos;a aşama kitleri, serbest uçuş/ışınlanma, canlı Oto-Oyuncu AI
                  Botu ve 1 saniyelik Denge &amp; Seed Tarayıcı çekmecesi eklenir. Kapatılınca sıfır
                  etkiyle tamamen devre dışı kalır.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.enablePlaytestPlugin}
                data-testid="settings-playtest-toggle"
                onClick={handleTogglePlaytestPluginEnabled}
                className={`shrink-0 cursor-pointer border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                  settings.enablePlaytestPlugin
                    ? 'border-[#22c55e] bg-[#143322] text-[#86efac] hover:border-[#4ade80]'
                    : 'border-[#334666] bg-[#0c1425] text-[#9fb2cf] hover:border-[#627fa8] hover:text-white'
                }`}
              >
                {settings.enablePlaytestPlugin ? 'AÇIK' : 'KAPALI'}
              </button>
            </div>

            <div className="border border-[#24344f] bg-[#0c1424] px-3 py-2 text-[11px] text-[#9fb2cf]">
              Dünya kayıtları tarayıcı içi IndexedDB&apos;de güvenle saklanır. JSON yedek alma ve
              içe aktarma işlemlerini Ana Menü → Kayıtlı Dünyalar ekranından yapabilirsin.
            </div>

            <PWAInstallButton />
          </section>
        )}
      </div>
    </RpgModalShell>
  );
}
