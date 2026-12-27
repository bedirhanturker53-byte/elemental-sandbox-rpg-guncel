import test from 'node:test';
import assert from 'node:assert/strict';
import { TypedEventBus, type AppEventMap, type SettingsChangeScope } from './EventBus';
import { ErrorLogger } from './ErrorLogger';
import {
  DEFAULT_SETTINGS,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  SETTINGS_STORAGE_KEY,
  SettingsManager,
  type StorageLike,
} from './SettingsManager';
import { computeMinSafeZoomForPool } from '../world/ChunkPoolLogic';

function createMemoryStorage(): StorageLike & { readonly store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

test('SettingsManager initializes with defaults and clamps zoom/audio updates', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.deepEqual(manager.getSettings(), DEFAULT_SETTINGS);

  manager.setCameraZoom(5.0);
  assert.equal(manager.getCameraZoom(), MAX_CAMERA_ZOOM);
  // Default is 2.0, so 5.0 clamps to 3.0 and emits cameraZoom; 0.2 clamps to MIN_CAMERA_ZOOM (1.5)
  manager.setCameraZoom(0.2);
  assert.equal(manager.getCameraZoom(), MIN_CAMERA_ZOOM);

  manager.setCameraZoom(2.25);
  assert.equal(manager.getCameraZoom(), 2.25);

  manager.setAudioVolume('master', 1.5);
  assert.equal(manager.getAudioSettings().master, 1);

  manager.setAudioVolume('music', -0.4);
  assert.equal(manager.getAudioSettings().music, 0);

  manager.setKeyBinding('jump', 'KeyW');
  assert.equal(manager.getKeyBindings().jump, 'KeyW');

  assert.deepEqual(scopes, [
    'cameraZoom',
    'cameraZoom',
    'cameraZoom',
    'audio',
    'audio',
    'keyBindings',
  ]);
  assert.ok(storage.getItem(SETTINGS_STORAGE_KEY) !== null);
});

test('SettingsManager persists across instances and recovers safely from corrupt storage', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();

  const first = new SettingsManager(bus, storage, logger);
  first.setCameraZoom(1.75);
  first.setKeyBinding('moveLeft', 'KeyJ');

  const second = new SettingsManager(bus, storage, logger);
  assert.equal(second.getCameraZoom(), 1.75);
  assert.equal(second.getKeyBindings().moveLeft, 'KeyJ');

  // Corrupt JSON should fall back to defaults and log cleanly (no crash)
  storage.setItem(SETTINGS_STORAGE_KEY, '{invalid-json');
  const recovered = new SettingsManager(bus, storage, logger);
  assert.deepEqual(recovered.getSettings(), DEFAULT_SETTINGS);
  assert.equal(logger.getEntries().length, 1);
  assert.equal(logger.getEntries()[0].scope, 'SettingsManager.load');
});

test('SettingsManager resetDefaults restores defaults and emits reset event', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  let resetSeen = false;
  bus.on('settings:changed', ({ scope, settings }) => {
    if (scope === 'reset') {
      resetSeen = true;
      assert.deepEqual(settings, DEFAULT_SETTINGS);
    }
  });

  manager.setCameraZoom(1.5);
  manager.setKeyBinding('moveRight', 'KeyL');
  manager.setAudioVolume('sfx', 0.25);

  const restored = manager.resetDefaults();
  assert.deepEqual(restored, DEFAULT_SETTINGS);
  assert.equal(resetSeen, true);
});

test('SettingsManager clamps hudScale [0.65..1.15], persists muted state, and resets cleanly', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  assert.equal(manager.getHudScale(), 1.0);
  assert.equal(manager.isMuted(), false);

  manager.setHudScale(1.8);
  assert.equal(manager.getHudScale(), 1.15);

  manager.setHudScale(0.4);
  assert.equal(manager.getHudScale(), 0.65);

  manager.setHudScale(0.85);
  assert.equal(manager.getHudScale(), 0.85);

  manager.setHudScale(1.1);
  assert.equal(manager.getHudScale(), 1.1);

  manager.toggleMuted();
  assert.equal(manager.isMuted(), true);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.getHudScale(), 1.1);
  assert.equal(reloaded.isMuted(), true);

  reloaded.resetDefaults();
  assert.equal(reloaded.getHudScale(), 1.0);
  assert.equal(reloaded.isMuted(), false);
});

test('SettingsManager clamps touchControlScale [0.85..1.25], persists controlMode & touchActionMode, and resets cleanly', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(manager.getControlMode(), 'auto');
  assert.equal(manager.getTouchControlScale(), 1.0);
  assert.equal(manager.getTouchActionMode(), 'primary');

  manager.setControlMode('touch');
  assert.equal(manager.getControlMode(), 'touch');

  manager.setTouchControlScale(2.0);
  assert.equal(manager.getTouchControlScale(), 1.25);

  manager.setTouchControlScale(0.3);
  assert.equal(manager.getTouchControlScale(), 0.85);

  manager.setTouchControlScale(1.15);
  assert.equal(manager.getTouchControlScale(), 1.15);

  manager.setTouchActionMode('secondary');
  assert.equal(manager.getTouchActionMode(), 'secondary');

  assert.deepEqual(scopes, ['controls', 'controls', 'controls', 'controls', 'controls']);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.getControlMode(), 'touch');
  assert.equal(reloaded.getTouchControlScale(), 1.15);
  assert.equal(reloaded.getTouchActionMode(), 'secondary');

  reloaded.resetDefaults();
  assert.equal(reloaded.getControlMode(), 'auto');
  assert.equal(reloaded.getTouchControlScale(), 1.0);
  assert.equal(reloaded.getTouchActionMode(), 'primary');
});

test('v1.5.0 SettingsManager persists graphicsQuality (high/balanced/performance) and devToolsEnabled (default false)', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  // Clean release defaults
  assert.equal(manager.getGraphicsQuality(), 'high');
  assert.equal(manager.isDevToolsEnabled(), false);

  manager.setGraphicsQuality('balanced');
  assert.equal(manager.getGraphicsQuality(), 'balanced');

  manager.setGraphicsQuality('performance');
  assert.equal(manager.getGraphicsQuality(), 'performance');

  manager.setDevToolsEnabled(true);
  assert.equal(manager.isDevToolsEnabled(), true);

  assert.deepEqual(scopes, ['graphics', 'graphics', 'devTools']);

  // Reload from storage verifies persistence
  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.getGraphicsQuality(), 'performance');
  assert.equal(reloaded.isDevToolsEnabled(), true);

  reloaded.toggleDevToolsEnabled();
  assert.equal(reloaded.isDevToolsEnabled(), false);

  reloaded.resetDefaults();
  assert.equal(reloaded.getGraphicsQuality(), 'high');
  assert.equal(reloaded.isDevToolsEnabled(), false);
});

test('v2.2.0 camera zoom defaults to 2.0x with [1.5x..3.0x] clamp and safe 30-RT ChunkPool lower bound', () => {
  assert.equal(MIN_CAMERA_ZOOM, 1.5);
  assert.equal(MAX_CAMERA_ZOOM, 3.0);
  assert.equal(DEFAULT_SETTINGS.cameraZoom, 2.0);

  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  manager.setCameraZoom(1.0);
  assert.equal(manager.getCameraZoom(), 1.5);

  // Desktop 1440x900 must fit cleanly in 30-RT ChunkPool at 1.5x zoom (safe min <= 1.5)
  const minZoom1440 = computeMinSafeZoomForPool(1440, 900, 30);
  assert.ok(minZoom1440 <= 1.5, `Expected 1440x900 safe zoom <= 1.5, got ${minZoom1440}`);
  // Ultrawide 3840x2160 must clamp upward so required chunk grid never exceeds 30 RTs
  const minZoom4k = computeMinSafeZoomForPool(3840, 2160, 30);
  assert.ok(minZoom4k > 1.5, `Expected 4K viewport to raise min safe zoom above 1.5, got ${minZoom4k}`);
});

test('v2.3.1 migrates legacy pre-v2.3.1 overscaled cameraZoom back to calibrated 2.0x while preserving other settings and calibrated user zoom', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();

  // Simulate legacy localStorage saved prior to v2.3.1 (no zoomCalibrationVersion, stale 2.8x zoom)
  storage.setItem(
    SETTINGS_STORAGE_KEY,
    JSON.stringify({
      ...DEFAULT_SETTINGS,
      cameraZoom: 2.8,
      hudScale: 1.05,
      muted: true,
    })
  );

  const migrated = new SettingsManager(bus, storage, logger);
  assert.equal(migrated.getCameraZoom(), 2.0, 'Stale legacy zoom > 2.1 must calibrate back to 2.0x');
  assert.equal(migrated.getHudScale(), 1.05, 'Other user settings must be preserved');
  assert.equal(migrated.isMuted(), true);

  // Explicitly choosing 2.5x after v2.3.1 writes zoomCalibrationVersion and persists cleanly
  migrated.setCameraZoom(2.5);
  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.getCameraZoom(), 2.5);
});

test('v3.0.1 SettingsManager persists cosmetic hideHelmet toggle, emits appearance scope, and resets cleanly', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(manager.isHelmetHidden(), false);
  assert.equal(DEFAULT_SETTINGS.hideHelmet, false);

  manager.setHideHelmet(true);
  assert.equal(manager.isHelmetHidden(), true);
  assert.equal(manager.getSettings().hideHelmet, true);

  // Idempotent call should not emit duplicate event
  manager.setHideHelmet(true);
  assert.deepEqual(scopes, ['appearance']);

  // Reload from storage verifies persistence across sessions
  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.isHelmetHidden(), true);

  reloaded.toggleHideHelmet();
  assert.equal(reloaded.isHelmetHidden(), false);

  reloaded.toggleHideHelmet();
  assert.equal(reloaded.isHelmetHidden(), true);

  reloaded.resetDefaults();
  assert.equal(reloaded.isHelmetHidden(), false);
});

test('v3.4.0 SettingsManager persists screenShake toggle (default true) and resets cleanly', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(DEFAULT_SETTINGS.screenShake, true);
  assert.equal(manager.isScreenShakeEnabled(), true);
  assert.equal(manager.getSettings().screenShake, true);

  manager.setScreenShake(false);
  assert.equal(manager.isScreenShakeEnabled(), false);

  // Idempotent call should not emit duplicate event
  manager.setScreenShake(false);
  assert.deepEqual(scopes, ['graphics']);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.isScreenShakeEnabled(), false);

  reloaded.toggleScreenShake();
  assert.equal(reloaded.isScreenShakeEnabled(), true);

  reloaded.toggleScreenShake();
  assert.equal(reloaded.isScreenShakeEnabled(), false);

  reloaded.resetDefaults();
  assert.equal(reloaded.isScreenShakeEnabled(), true);
});

test('v3.7.0 SettingsManager persists minimapSize (small/medium/large), cycles cleanly, and resets to small', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(DEFAULT_SETTINGS.minimapSize, 'small');
  assert.equal(manager.getMinimapSize(), 'small');

  assert.equal(manager.cycleMinimapSize().minimapSize, 'medium');
  assert.equal(manager.getMinimapSize(), 'medium');

  assert.equal(manager.cycleMinimapSize().minimapSize, 'large');
  assert.equal(manager.getMinimapSize(), 'large');

  // Idempotent set does not emit duplicate event
  manager.setMinimapSize('large');
  assert.deepEqual(scopes, ['appearance', 'appearance']);

  // Reload verifies localStorage persistence
  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.getMinimapSize(), 'large');

  assert.equal(reloaded.cycleMinimapSize().minimapSize, 'small');
  reloaded.setMinimapSize('medium');
  reloaded.resetDefaults();
  assert.equal(reloaded.getMinimapSize(), 'small');
});

test('v4.6.1 SettingsManager persists enablePlaytestPlugin (default false), toggles cleanly, and resets to false', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(DEFAULT_SETTINGS.enablePlaytestPlugin, false);
  assert.equal(manager.isPlaytestPluginEnabled(), false);
  assert.equal(manager.getSettings().enablePlaytestPlugin, false);

  manager.setPlaytestPluginEnabled(true);
  assert.equal(manager.isPlaytestPluginEnabled(), true);
  assert.deepEqual(scopes, ['devTools']);

  // Idempotent call emits nothing extra
  manager.setPlaytestPluginEnabled(true);
  assert.deepEqual(scopes, ['devTools']);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.isPlaytestPluginEnabled(), true);

  reloaded.togglePlaytestPluginEnabled();
  assert.equal(reloaded.isPlaytestPluginEnabled(), false);

  reloaded.setPlaytestPluginEnabled(true);
  reloaded.resetDefaults();
  assert.equal(reloaded.isPlaytestPluginEnabled(), false);
});

test('v4.7.2 SettingsManager persists terrariaAimJoystick & smartCursorEnabled (both default true), toggles cleanly, and resets to true', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(DEFAULT_SETTINGS.terrariaAimJoystick, true);
  assert.equal(DEFAULT_SETTINGS.smartCursorEnabled, true);
  assert.equal(manager.isTerrariaAimJoystickEnabled(), true);
  assert.equal(manager.isSmartCursorEnabled(), true);

  manager.setTerrariaAimJoystick(false);
  manager.setSmartCursorEnabled(false);
  assert.equal(manager.isTerrariaAimJoystickEnabled(), false);
  assert.equal(manager.isSmartCursorEnabled(), false);
  assert.deepEqual(scopes, ['controls', 'controls']);

  // Idempotent calls emit nothing extra
  manager.setTerrariaAimJoystick(false);
  manager.setSmartCursorEnabled(false);
  assert.deepEqual(scopes, ['controls', 'controls']);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.isTerrariaAimJoystickEnabled(), false);
  assert.equal(reloaded.isSmartCursorEnabled(), false);

  reloaded.toggleTerrariaAimJoystick();
  reloaded.toggleSmartCursorEnabled();
  assert.equal(reloaded.isTerrariaAimJoystickEnabled(), true);
  assert.equal(reloaded.isSmartCursorEnabled(), true);

  reloaded.setTerrariaAimJoystick(false);
  reloaded.setSmartCursorEnabled(false);
  reloaded.resetDefaults();
  assert.equal(reloaded.isTerrariaAimJoystickEnabled(), true);
  assert.equal(reloaded.isSmartCursorEnabled(), true);
});

test('v4.7.7 SettingsManager persists showBottomShortcutBar (default false), toggles cleanly, and resets to false', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new SettingsManager(bus, storage, logger);

  const scopes: SettingsChangeScope[] = [];
  bus.on('settings:changed', ({ scope }) => {
    scopes.push(scope);
  });

  assert.equal(DEFAULT_SETTINGS.showBottomShortcutBar, false);
  assert.equal(manager.isBottomShortcutBarEnabled(), false);
  assert.equal(manager.getSettings().showBottomShortcutBar, false);

  manager.setShowBottomShortcutBar(true);
  assert.equal(manager.isBottomShortcutBarEnabled(), true);
  assert.deepEqual(scopes, ['appearance']);

  // Idempotent call emits nothing extra
  manager.setShowBottomShortcutBar(true);
  assert.deepEqual(scopes, ['appearance']);

  const reloaded = new SettingsManager(bus, storage, logger);
  assert.equal(reloaded.isBottomShortcutBarEnabled(), true);

  reloaded.toggleShowBottomShortcutBar();
  assert.equal(reloaded.isBottomShortcutBarEnabled(), false);

  reloaded.setShowBottomShortcutBar(true);
  reloaded.resetDefaults();
  assert.equal(reloaded.isBottomShortcutBarEnabled(), false);
});


