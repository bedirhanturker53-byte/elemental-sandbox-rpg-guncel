import type { GraphicsQuality } from '../data/types';
import {
  eventBus,
  type AppEventMap,
  type AudioSettings,
  type ControlMode,
  type GameSettings,
  type KeyBindings,
  type MinimapSize,
  type SettingsChangeScope,
  type TouchActionMode,
  type TypedEventBus,
} from './EventBus';
import { errorLogger, type ErrorLogger } from './ErrorLogger';

export type {
  AudioSettings,
  ControlMode,
  GameSettings,
  GraphicsQuality,
  KeyBindings,
  MinimapSize,
  SettingsChangeScope,
  TouchActionMode,
};

export interface GraphicsQualityProfile {
  readonly id: GraphicsQuality;
  readonly label: string;
  readonly description: string;
  readonly particleBudget: number;
  readonly maxLightHalos: number;
  readonly biomeAmbientEnabled: boolean;
  readonly biomeAmbientIntervalMs: number;
}

export const GRAPHICS_QUALITY_PROFILES: Readonly<Record<GraphicsQuality, GraphicsQualityProfile>> =
  Object.freeze({
    high: Object.freeze({
      id: 'high',
      label: 'Yüksek',
      description: '96 parçacık, 24 ışık halesi, tam biyom atmosferi.',
      particleBudget: 96,
      maxLightHalos: 24,
      biomeAmbientEnabled: true,
      biomeAmbientIntervalMs: 185,
    }),
    balanced: Object.freeze({
      id: 'balanced',
      label: 'Dengeli',
      description: '48 parçacık, 12 ışık halesi, seyreltilmiş biyom atmosferi.',
      particleBudget: 48,
      maxLightHalos: 12,
      biomeAmbientEnabled: true,
      biomeAmbientIntervalMs: 370,
    }),
    performance: Object.freeze({
      id: 'performance',
      label: 'Performans (Mobil)',
      description: '24 parçacık, 0 ışık halesi, biyom ortam parçacıkları kapalı.',
      particleBudget: 24,
      maxLightHalos: 0,
      biomeAmbientEnabled: false,
      biomeAmbientIntervalMs: 0,
    }),
  });

export function getGraphicsQualityProfile(quality: GraphicsQuality): GraphicsQualityProfile {
  return GRAPHICS_QUALITY_PROFILES[quality] ?? GRAPHICS_QUALITY_PROFILES.high;
}

export const SETTINGS_STORAGE_KEY = 'elemental_sandbox_rpg_settings_v1';
export const CAMERA_ZOOM_CALIBRATION_VERSION = 231;
export const MIN_CAMERA_ZOOM = 1.5;
export const MAX_CAMERA_ZOOM = 3.0;
export const MIN_HUD_SCALE = 0.65;
export const MAX_HUD_SCALE = 1.15;
export const MIN_TOUCH_CONTROL_SCALE = 0.85;
export const MAX_TOUCH_CONTROL_SCALE = 1.25;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  pause: 'Escape',
  toggleDevTools: 'F9',
  spell1: 'KeyQ',
  spell2: 'KeyE',
  spell3: 'KeyR',
  spell4: 'KeyF',
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.8,
  sfx: 0.8,
  music: 0.6,
};

export const DEFAULT_SETTINGS: GameSettings = {
  keyBindings: DEFAULT_KEY_BINDINGS,
  audio: DEFAULT_AUDIO_SETTINGS,
  cameraZoom: 2.0,
  hudScale: 1.0,
  muted: false,
  controlMode: 'auto',
  touchControlScale: 1.0,
  touchActionMode: 'primary',
  terrariaAimJoystick: true,
  smartCursorEnabled: true,
  graphicsQuality: 'high',
  devToolsEnabled: false,
  enablePlaytestPlugin: false,
  hideHelmet: false,
  screenShake: true,
  minimapSize: 'small',
  showBottomShortcutBar: false,
};

function clampUnitVolume(value: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

export function clampCameraZoom(value: number, fallback: number = DEFAULT_SETTINGS.cameraZoom): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export function clampHudScale(value: number, fallback: number = DEFAULT_SETTINGS.hudScale): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_HUD_SCALE, Math.max(MIN_HUD_SCALE, value));
  return Math.round(clamped * 100) / 100;
}

export function clampTouchControlScale(
  value: number,
  fallback: number = DEFAULT_SETTINGS.touchControlScale
): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_TOUCH_CONTROL_SCALE, Math.max(MIN_TOUCH_CONTROL_SCALE, value));
  return Math.round(clamped * 100) / 100;
}

function sanitizeControlMode(value: unknown, fallback: ControlMode): ControlMode {
  if (value === 'auto' || value === 'desktop' || value === 'touch') {
    return value;
  }
  return fallback;
}

function sanitizeTouchActionMode(value: unknown, fallback: TouchActionMode): TouchActionMode {
  if (value === 'primary' || value === 'secondary') {
    return value;
  }
  return fallback;
}

function sanitizeGraphicsQuality(value: unknown, fallback: GraphicsQuality): GraphicsQuality {
  if (value === 'high' || value === 'balanced' || value === 'performance') {
    return value;
  }
  return fallback;
}

function resolveDefaultGraphicsQuality(): GraphicsQuality {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return 'balanced';
  }
  return DEFAULT_SETTINGS.graphicsQuality;
}

export function resolveDefaultCameraZoom(): number {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    return 1.75;
  }
  return DEFAULT_SETTINGS.cameraZoom;
}

export function resolveDefaultHudScale(): number {
  if (typeof window !== 'undefined') {
    const isCoarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (isCoarse || window.innerWidth <= 1280) {
      return 0.85;
    }
  }
  return DEFAULT_SETTINGS.hudScale;
}

function sanitizeKeyCode(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 24) {
    return fallback;
  }
  return trimmed;
}

function sanitizeMinimapSize(value: unknown, fallback: MinimapSize): MinimapSize {
  if (value === 'small' || value === 'medium' || value === 'large') {
    return value;
  }
  return fallback;
}

function cloneSettings(settings: GameSettings): GameSettings {
  return {
    keyBindings: { ...settings.keyBindings },
    audio: { ...settings.audio },
    cameraZoom: settings.cameraZoom,
    hudScale: settings.hudScale,
    muted: settings.muted,
    controlMode: settings.controlMode,
    touchControlScale: settings.touchControlScale,
    touchActionMode: settings.touchActionMode,
    terrariaAimJoystick: settings.terrariaAimJoystick,
    smartCursorEnabled: settings.smartCursorEnabled,
    graphicsQuality: settings.graphicsQuality,
    devToolsEnabled: settings.devToolsEnabled,
    enablePlaytestPlugin: settings.enablePlaytestPlugin,
    hideHelmet: settings.hideHelmet,
    screenShake: settings.screenShake,
    minimapSize: settings.minimapSize,
    showBottomShortcutBar: settings.showBottomShortcutBar,
  };
}

function resolveBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch (err: unknown) {
    errorLogger.capture('SettingsManager.storage', err);
    return null;
  }
}

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3);
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  switch (code) {
    case 'Space':
      return 'Space';
    case 'Escape':
      return 'Esc';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    default:
      return code;
  }
}

export class SettingsManager {
  private settings: GameSettings;
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly storage: StorageLike | null;
  private readonly logger: ErrorLogger;

  public constructor(
    bus: TypedEventBus<AppEventMap>,
    storage: StorageLike | null = resolveBrowserStorage(),
    logger: ErrorLogger = errorLogger
  ) {
    this.bus = bus;
    this.storage = storage;
    this.logger = logger;
    this.settings = this.loadFromStorage();
  }

  public getSettings(): GameSettings {
    return cloneSettings(this.settings);
  }

  public getKeyBindings(): KeyBindings {
    return { ...this.settings.keyBindings };
  }

  public getAudioSettings(): AudioSettings {
    return { ...this.settings.audio };
  }

  public getCameraZoom(): number {
    return this.settings.cameraZoom;
  }

  public getHudScale(): number {
    return this.settings.hudScale;
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public getControlMode(): ControlMode {
    return this.settings.controlMode;
  }

  public getTouchControlScale(): number {
    return this.settings.touchControlScale;
  }

  public getTouchActionMode(): TouchActionMode {
    return this.settings.touchActionMode;
  }

  public isTerrariaAimJoystickEnabled(): boolean {
    return this.settings.terrariaAimJoystick;
  }

  public isSmartCursorEnabled(): boolean {
    return this.settings.smartCursorEnabled;
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.settings.graphicsQuality;
  }

  public isDevToolsEnabled(): boolean {
    return this.settings.devToolsEnabled;
  }

  public isPlaytestPluginEnabled(): boolean {
    return this.settings.enablePlaytestPlugin;
  }

  public isHelmetHidden(): boolean {
    return this.settings.hideHelmet;
  }

  public isScreenShakeEnabled(): boolean {
    return this.settings.screenShake;
  }

  public getMinimapSize(): MinimapSize {
    return this.settings.minimapSize;
  }

  public isBottomShortcutBarEnabled(): boolean {
    return this.settings.showBottomShortcutBar;
  }

  public setKeyBinding<K extends keyof KeyBindings>(action: K, code: string): GameSettings {
    const nextCode = sanitizeKeyCode(code, this.settings.keyBindings[action]);
    if (nextCode === this.settings.keyBindings[action]) {
      return this.getSettings();
    }

    this.settings = {
      ...this.settings,
      keyBindings: {
        ...this.settings.keyBindings,
        [action]: nextCode,
      },
    };
    this.persistAndEmit('keyBindings');
    return this.getSettings();
  }

  public setAudioVolume<K extends keyof AudioSettings>(channel: K, volume: number): GameSettings {
    const nextVolume = clampUnitVolume(volume, this.settings.audio[channel]);
    if (nextVolume === this.settings.audio[channel]) {
      return this.getSettings();
    }

    this.settings = {
      ...this.settings,
      audio: {
        ...this.settings.audio,
        [channel]: nextVolume,
      },
    };
    this.persistAndEmit('audio');
    return this.getSettings();
  }

  public setCameraZoom(zoom: number): GameSettings {
    const nextZoom = clampCameraZoom(zoom, this.settings.cameraZoom);
    if (nextZoom === this.settings.cameraZoom) {
      return this.getSettings();
    }

    this.settings = {
      ...this.settings,
      cameraZoom: nextZoom,
    };
    this.persistAndEmit('cameraZoom');
    return this.getSettings();
  }

  public setHudScale(scale: number): GameSettings {
    const nextScale = clampHudScale(scale, this.settings.hudScale);
    if (nextScale === this.settings.hudScale) {
      return this.getSettings();
    }

    this.settings = {
      ...this.settings,
      hudScale: nextScale,
    };
    this.persistAndEmit('hudScale');
    return this.getSettings();
  }

  public setMuted(muted: boolean): GameSettings {
    const nextMuted = Boolean(muted);
    if (nextMuted === this.settings.muted) {
      return this.getSettings();
    }

    this.settings = {
      ...this.settings,
      muted: nextMuted,
    };
    this.persistAndEmit('audio');
    return this.getSettings();
  }

  public toggleMuted(): GameSettings {
    return this.setMuted(!this.settings.muted);
  }

  public setControlMode(mode: ControlMode): GameSettings {
    const nextMode = sanitizeControlMode(mode, this.settings.controlMode);
    if (nextMode === this.settings.controlMode) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      controlMode: nextMode,
    };
    this.persistAndEmit('controls');
    return this.getSettings();
  }

  public setTouchControlScale(scale: number): GameSettings {
    const nextScale = clampTouchControlScale(scale, this.settings.touchControlScale);
    if (nextScale === this.settings.touchControlScale) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      touchControlScale: nextScale,
    };
    this.persistAndEmit('controls');
    return this.getSettings();
  }

  public setTouchActionMode(mode: TouchActionMode): GameSettings {
    const nextMode = sanitizeTouchActionMode(mode, this.settings.touchActionMode);
    if (nextMode === this.settings.touchActionMode) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      touchActionMode: nextMode,
    };
    this.persistAndEmit('controls');
    return this.getSettings();
  }

  public setTerrariaAimJoystick(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.terrariaAimJoystick) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      terrariaAimJoystick: nextEnabled,
    };
    this.persistAndEmit('controls');
    return this.getSettings();
  }

  public toggleTerrariaAimJoystick(): GameSettings {
    return this.setTerrariaAimJoystick(!this.settings.terrariaAimJoystick);
  }

  public setSmartCursorEnabled(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.smartCursorEnabled) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      smartCursorEnabled: nextEnabled,
    };
    this.persistAndEmit('controls');
    return this.getSettings();
  }

  public toggleSmartCursorEnabled(): GameSettings {
    return this.setSmartCursorEnabled(!this.settings.smartCursorEnabled);
  }

  public setGraphicsQuality(quality: GraphicsQuality): GameSettings {
    const nextQuality = sanitizeGraphicsQuality(quality, this.settings.graphicsQuality);
    if (nextQuality === this.settings.graphicsQuality) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      graphicsQuality: nextQuality,
    };
    this.persistAndEmit('graphics');
    return this.getSettings();
  }

  public setDevToolsEnabled(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.devToolsEnabled) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      devToolsEnabled: nextEnabled,
    };
    this.persistAndEmit('devTools');
    return this.getSettings();
  }

  public toggleDevToolsEnabled(): GameSettings {
    return this.setDevToolsEnabled(!this.settings.devToolsEnabled);
  }

  public setPlaytestPluginEnabled(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.enablePlaytestPlugin) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      enablePlaytestPlugin: nextEnabled,
    };
    this.persistAndEmit('devTools');
    return this.getSettings();
  }

  public togglePlaytestPluginEnabled(): GameSettings {
    return this.setPlaytestPluginEnabled(!this.settings.enablePlaytestPlugin);
  }

  public setHideHelmet(hidden: boolean): GameSettings {
    const nextHidden = Boolean(hidden);
    if (nextHidden === this.settings.hideHelmet) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      hideHelmet: nextHidden,
    };
    this.persistAndEmit('appearance');
    return this.getSettings();
  }

  public toggleHideHelmet(): GameSettings {
    return this.setHideHelmet(!this.settings.hideHelmet);
  }

  public setScreenShake(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.screenShake) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      screenShake: nextEnabled,
    };
    this.persistAndEmit('graphics');
    return this.getSettings();
  }

  public toggleScreenShake(): GameSettings {
    return this.setScreenShake(!this.settings.screenShake);
  }

  public setMinimapSize(size: MinimapSize): GameSettings {
    const nextSize = sanitizeMinimapSize(size, this.settings.minimapSize);
    if (nextSize === this.settings.minimapSize) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      minimapSize: nextSize,
    };
    this.persistAndEmit('appearance');
    return this.getSettings();
  }

  public cycleMinimapSize(): GameSettings {
    const order: readonly MinimapSize[] = ['small', 'medium', 'large'];
    const idx = order.indexOf(this.settings.minimapSize);
    const next = order[(idx + 1) % order.length];
    return this.setMinimapSize(next);
  }

  public setShowBottomShortcutBar(enabled: boolean): GameSettings {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === this.settings.showBottomShortcutBar) {
      return this.getSettings();
    }
    this.settings = {
      ...this.settings,
      showBottomShortcutBar: nextEnabled,
    };
    this.persistAndEmit('appearance');
    return this.getSettings();
  }

  public toggleShowBottomShortcutBar(): GameSettings {
    return this.setShowBottomShortcutBar(!this.settings.showBottomShortcutBar);
  }

  public resetDefaults(): GameSettings {
    this.settings = cloneSettings(DEFAULT_SETTINGS);
    if (this.storage) {
      try {
        this.storage.removeItem(SETTINGS_STORAGE_KEY);
      } catch (err: unknown) {
        this.logger.capture('SettingsManager.reset', err);
      }
    }
    this.persistAndEmit('reset');
    return this.getSettings();
  }

  private loadFromStorage(): GameSettings {
    const fallbackQuality = resolveDefaultGraphicsQuality();
    const fallbackZoom = resolveDefaultCameraZoom();
    const fallbackHudScale = resolveDefaultHudScale();
    const initialDefaults: GameSettings = {
      ...cloneSettings(DEFAULT_SETTINGS),
      cameraZoom: fallbackZoom,
      hudScale: fallbackHudScale,
      graphicsQuality: fallbackQuality,
    };
    if (!this.storage) {
      return initialDefaults;
    }

    try {
      const raw = this.storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) {
        return initialDefaults;
      }

      const parsed: unknown = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object') {
        return initialDefaults;
      }

      const record = parsed as Record<string, unknown>;
      const rawKeys =
        record.keyBindings !== null && typeof record.keyBindings === 'object'
          ? (record.keyBindings as Record<string, unknown>)
          : {};
      const rawAudio =
        record.audio !== null && typeof record.audio === 'object'
          ? (record.audio as Record<string, unknown>)
          : {};

      const keyBindings: KeyBindings = {
        moveLeft: sanitizeKeyCode(rawKeys.moveLeft, DEFAULT_KEY_BINDINGS.moveLeft),
        moveRight: sanitizeKeyCode(rawKeys.moveRight, DEFAULT_KEY_BINDINGS.moveRight),
        jump: sanitizeKeyCode(rawKeys.jump, DEFAULT_KEY_BINDINGS.jump),
        pause: sanitizeKeyCode(rawKeys.pause, DEFAULT_KEY_BINDINGS.pause),
        toggleDevTools: sanitizeKeyCode(
          rawKeys.toggleDevTools,
          DEFAULT_KEY_BINDINGS.toggleDevTools
        ),
        spell1: sanitizeKeyCode(rawKeys.spell1, DEFAULT_KEY_BINDINGS.spell1),
        spell2: sanitizeKeyCode(rawKeys.spell2, DEFAULT_KEY_BINDINGS.spell2),
        spell3: sanitizeKeyCode(rawKeys.spell3, DEFAULT_KEY_BINDINGS.spell3),
        spell4: sanitizeKeyCode(rawKeys.spell4, DEFAULT_KEY_BINDINGS.spell4),
      };

      const audio: AudioSettings = {
        master: clampUnitVolume(
          typeof rawAudio.master === 'number' ? rawAudio.master : Number.NaN,
          DEFAULT_AUDIO_SETTINGS.master
        ),
        sfx: clampUnitVolume(
          typeof rawAudio.sfx === 'number' ? rawAudio.sfx : Number.NaN,
          DEFAULT_AUDIO_SETTINGS.sfx
        ),
        music: clampUnitVolume(
          typeof rawAudio.music === 'number' ? rawAudio.music : Number.NaN,
          DEFAULT_AUDIO_SETTINGS.music
        ),
      };

      const rawStoredZoom = typeof record.cameraZoom === 'number' ? record.cameraZoom : Number.NaN;
      const storedCalibration =
        typeof record.zoomCalibrationVersion === 'number' ? record.zoomCalibrationVersion : 0;
      const isLegacyOverscaledZoom =
        storedCalibration < CAMERA_ZOOM_CALIBRATION_VERSION &&
        Number.isFinite(rawStoredZoom) &&
        (rawStoredZoom > 2.1 || rawStoredZoom < MIN_CAMERA_ZOOM);
      const cameraZoom = isLegacyOverscaledZoom
        ? fallbackZoom
        : clampCameraZoom(rawStoredZoom, fallbackZoom);

      const hudScale = clampHudScale(
        typeof record.hudScale === 'number' ? record.hudScale : Number.NaN,
        fallbackHudScale
      );

      const muted =
        typeof record.muted === 'boolean' ? record.muted : DEFAULT_SETTINGS.muted;

      const controlMode = sanitizeControlMode(
        record.controlMode,
        DEFAULT_SETTINGS.controlMode
      );

      const touchControlScale = clampTouchControlScale(
        typeof record.touchControlScale === 'number' ? record.touchControlScale : Number.NaN,
        DEFAULT_SETTINGS.touchControlScale
      );

      const touchActionMode = sanitizeTouchActionMode(
        record.touchActionMode,
        DEFAULT_SETTINGS.touchActionMode
      );

      const terrariaAimJoystick =
        typeof record.terrariaAimJoystick === 'boolean'
          ? record.terrariaAimJoystick
          : DEFAULT_SETTINGS.terrariaAimJoystick;

      const smartCursorEnabled =
        typeof record.smartCursorEnabled === 'boolean'
          ? record.smartCursorEnabled
          : DEFAULT_SETTINGS.smartCursorEnabled;

      const graphicsQuality = sanitizeGraphicsQuality(
        record.graphicsQuality,
        fallbackQuality
      );

      const devToolsEnabled =
        typeof record.devToolsEnabled === 'boolean'
          ? record.devToolsEnabled
          : DEFAULT_SETTINGS.devToolsEnabled;

      const enablePlaytestPlugin =
        typeof record.enablePlaytestPlugin === 'boolean'
          ? record.enablePlaytestPlugin
          : DEFAULT_SETTINGS.enablePlaytestPlugin;

      const hideHelmet =
        typeof record.hideHelmet === 'boolean'
          ? record.hideHelmet
          : DEFAULT_SETTINGS.hideHelmet;

      const screenShake =
        typeof record.screenShake === 'boolean'
          ? record.screenShake
          : DEFAULT_SETTINGS.screenShake;

      const minimapSize = sanitizeMinimapSize(
        record.minimapSize,
        DEFAULT_SETTINGS.minimapSize
      );

      const showBottomShortcutBar =
        typeof record.showBottomShortcutBar === 'boolean'
          ? record.showBottomShortcutBar
          : DEFAULT_SETTINGS.showBottomShortcutBar;

      return {
        keyBindings,
        audio,
        cameraZoom,
        hudScale,
        muted,
        controlMode,
        touchControlScale,
        touchActionMode,
        terrariaAimJoystick,
        smartCursorEnabled,
        graphicsQuality,
        devToolsEnabled,
        enablePlaytestPlugin,
        hideHelmet,
        screenShake,
        minimapSize,
        showBottomShortcutBar,
      };
    } catch (err: unknown) {
      this.logger.capture('SettingsManager.load', err);
      return initialDefaults;
    }
  }

  private persistAndEmit(scope: SettingsChangeScope): void {
    const snapshot = this.getSettings();
    if (this.storage) {
      try {
        this.storage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify({
            ...snapshot,
            zoomCalibrationVersion: CAMERA_ZOOM_CALIBRATION_VERSION,
          })
        );
      } catch (err: unknown) {
        this.logger.capture('SettingsManager.save', err);
      }
    }

    this.bus.emit('settings:changed', {
      settings: snapshot,
      scope,
    });
  }
}

export const settingsManager = new SettingsManager(eventBus);
