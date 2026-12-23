import assert from 'node:assert/strict';
import test from 'node:test';
import { ErrorLogger } from '../core/ErrorLogger';
import type { StorageLike } from '../core/SettingsManager';
import {
  clampTouchCoord,
  clampTouchGroupOpacity,
  clampTouchGroupScale,
  computeClampedScreenPosition,
  createPresetTouchLayout,
  DEFAULT_TOUCH_LAYOUT,
  MAX_TOUCH_COORD,
  MAX_TOUCH_GROUP_OPACITY,
  MAX_TOUCH_GROUP_SCALE,
  MIN_TOUCH_COORD,
  MIN_TOUCH_GROUP_OPACITY,
  MIN_TOUCH_GROUP_SCALE,
  sanitizeTouchLayoutConfig,
  screenPointToNormalized,
  TOUCH_CONTROL_GROUP_IDS,
  TOUCH_LAYOUT_STORAGE_KEY,
  TouchLayoutManager,
} from './TouchLayoutManager';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

test('v4.6.3 TouchLayoutManager provides valid defaults for all 5 control groups', () => {
  assert.equal(DEFAULT_TOUCH_LAYOUT.version, 1);
  assert.equal(DEFAULT_TOUCH_LAYOUT.preset, 'default');
  assert.deepEqual(TOUCH_CONTROL_GROUP_IDS, ['joystick', 'spells', 'modes', 'actions', 'hotbar']);

  for (const id of TOUCH_CONTROL_GROUP_IDS) {
    const g = DEFAULT_TOUCH_LAYOUT.groups[id];
    assert.ok(g.x >= MIN_TOUCH_COORD && g.x <= MAX_TOUCH_COORD, `${id} x in safe bounds`);
    assert.ok(g.y >= MIN_TOUCH_COORD && g.y <= MAX_TOUCH_COORD, `${id} y in safe bounds`);
    assert.ok(g.scale >= MIN_TOUCH_GROUP_SCALE && g.scale <= MAX_TOUCH_GROUP_SCALE);
    assert.ok(g.opacity >= MIN_TOUCH_GROUP_OPACITY && g.opacity <= MAX_TOUCH_GROUP_OPACITY);
  }
  assert.equal(DEFAULT_TOUCH_LAYOUT.groups.spells.orientation, 'horizontal');
  assert.equal(DEFAULT_TOUCH_LAYOUT.groups.hotbar.pinnedBottomCenter, true);
});

test('v4.6.3 TouchLayoutManager clamps normalized coords, scale [0.6..1.4], opacity [0.3..1.0], and screen bounds cleanly', () => {
  assert.equal(clampTouchCoord(-0.5, 0.5), MIN_TOUCH_COORD);
  assert.equal(clampTouchCoord(1.8, 0.5), MAX_TOUCH_COORD);
  assert.equal(clampTouchCoord(Number.NaN, 0.25), 0.25);

  assert.equal(clampTouchGroupScale(0.1, 1), MIN_TOUCH_GROUP_SCALE);
  assert.equal(clampTouchGroupScale(2.5, 1), MAX_TOUCH_GROUP_SCALE);
  assert.equal(clampTouchGroupScale(Number.NaN, 1.1), 1.1);

  assert.equal(clampTouchGroupOpacity(0.05, 0.9), MIN_TOUCH_GROUP_OPACITY);
  assert.equal(clampTouchGroupOpacity(1.7, 0.9), MAX_TOUCH_GROUP_OPACITY);
  assert.equal(clampTouchGroupOpacity(Number.NaN, 0.8), 0.8);

  // Top-left & bottom-right extremes never clip outside a 1024x768 tablet viewport
  const bottomRight = computeClampedScreenPosition(0.99, 0.99, 1024, 768, 180, 120, {
    top: 10,
    right: 10,
    bottom: 10,
    left: 10,
  });
  assert.ok(bottomRight.centerX + 90 <= 1024 - 10, 'right edge never clips');
  assert.ok(bottomRight.centerY + 60 <= 768 - 10, 'bottom edge never clips');

  const topLeft = computeClampedScreenPosition(0.01, 0.01, 667, 375, 120, 100, {
    top: 10,
    right: 10,
    bottom: 10,
    left: 10,
  });
  assert.ok(topLeft.centerX - 60 >= 10, 'left edge never clips');
  assert.ok(topLeft.centerY - 50 >= 10, 'top edge never clips');

  // Screen-to-normalized clamps smoothly
  const topCornerNorm = screenPointToNormalized(-40, -20, 844, 390);
  assert.equal(topCornerNorm.x, MIN_TOUCH_COORD);
  assert.equal(topCornerNorm.y, MIN_TOUCH_COORD);
});

test('v4.6.3 TouchLayoutManager presets switch between default, compact_phone, and left_handed correctly', () => {
  const compact = createPresetTouchLayout('compact_phone');
  assert.equal(compact.preset, 'compact_phone');
  assert.equal(compact.groups.spells.orientation, 'vertical');
  assert.ok(compact.groups.joystick.scale < DEFAULT_TOUCH_LAYOUT.groups.joystick.scale);

  const leftHanded = createPresetTouchLayout('left_handed');
  assert.equal(leftHanded.preset, 'left_handed');
  assert.ok(leftHanded.groups.joystick.x > 0.7, 'left-handed moves joystick to right side');
  assert.ok(leftHanded.groups.actions.x < 0.3, 'left-handed moves action cluster to left side');
  assert.ok(leftHanded.groups.spells.x < 0.3, 'left-handed moves spell strip to left side');
});

test('v4.6.3 TouchLayoutManager persists to elemental_rpg_touch_layout_v1, notifies subscribers, handles reset, and recovers from corrupt JSON', () => {
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  const manager = new TouchLayoutManager(storage, logger);

  let notifiedCount = 0;
  const unsubscribe = manager.subscribe(() => {
    notifiedCount += 1;
  });

  // Drag joystick to top-left and spells to vertical top-right
  manager.updateGroup('joystick', { x: 0.12, y: 0.18, scale: 1.25, opacity: 0.75 });
  manager.updateGroup('spells', { x: 0.9, y: 0.22, orientation: 'vertical', opacity: 0.65 });
  manager.updateGroup('hotbar', { x: 0.5, y: 0.14, pinnedBottomCenter: false });

  assert.equal(notifiedCount, 3);
  assert.ok(storage.getItem(TOUCH_LAYOUT_STORAGE_KEY) !== null);

  // Reload from storage verifies full round-trip persistence
  const reloaded = new TouchLayoutManager(storage, logger);
  const loaded = reloaded.getLayout();
  assert.equal(loaded.preset, 'custom');
  assert.equal(loaded.groups.joystick.x, 0.12);
  assert.equal(loaded.groups.joystick.y, 0.18);
  assert.equal(loaded.groups.joystick.scale, 1.25);
  assert.equal(loaded.groups.joystick.opacity, 0.75);
  assert.equal(loaded.groups.spells.orientation, 'vertical');
  assert.equal(loaded.groups.hotbar.pinnedBottomCenter, false);
  assert.equal(loaded.groups.hotbar.y, 0.14);

  // Apply preset and reset
  manager.applyPreset('left_handed');
  assert.equal(manager.getLayout().preset, 'left_handed');
  manager.resetToDefault();
  assert.equal(manager.getLayout().preset, 'default');
  assert.equal(manager.getLayout().groups.hotbar.pinnedBottomCenter, true);

  unsubscribe();

  // Corrupt JSON fallback
  storage.setItem(TOUCH_LAYOUT_STORAGE_KEY, '{not-valid-json');
  const recovered = new TouchLayoutManager(storage, logger);
  assert.deepEqual(recovered.getLayout(), DEFAULT_TOUCH_LAYOUT);
  assert.equal(logger.getEntries().length, 1);
  assert.equal(logger.getEntries()[0].scope, 'TouchLayoutManager.load');

  // Out-of-range fields inside valid JSON are safely sanitized
  const sanitized = sanitizeTouchLayoutConfig({
    preset: 'unknown_preset',
    groups: {
      joystick: { x: 99, y: -5, scale: 9, opacity: 0.01 },
      spells: { x: 0.5, y: 0.5, scale: 0.1, opacity: 3, orientation: 'diagonal' },
    },
  });
  assert.equal(sanitized.preset, 'custom');
  assert.equal(sanitized.groups.joystick.x, MAX_TOUCH_COORD);
  assert.equal(sanitized.groups.joystick.y, MIN_TOUCH_COORD);
  assert.equal(sanitized.groups.joystick.scale, MAX_TOUCH_GROUP_SCALE);
  assert.equal(sanitized.groups.joystick.opacity, MIN_TOUCH_GROUP_OPACITY);
  assert.equal(sanitized.groups.spells.scale, MIN_TOUCH_GROUP_SCALE);
  assert.equal(sanitized.groups.spells.opacity, MAX_TOUCH_GROUP_OPACITY);
  assert.equal(sanitized.groups.spells.orientation, 'horizontal');
});

test('v4.6.4 TouchLayoutManager guarantees >=12px clearance between spells, modes, and actions across phone viewports and upgrades stored non-custom presets automatically', () => {
  const phoneViewports: ReadonlyArray<{ readonly w: number; readonly h: number }> = [
    { w: 667, h: 375 },
    { w: 844, h: 390 },
    { w: 852, h: 393 },
  ];
  const phoneInsets = { top: 8, right: 8, bottom: 12, left: 8 };
  const hudScale = 0.85;

  const getGroupRect = (
    layout: ReturnType<typeof createPresetTouchLayout>,
    id: 'spells' | 'modes' | 'actions',
    vp: { readonly w: number; readonly h: number }
  ) => {
    const g = layout.groups[id];
    const vertical = g.orientation === 'vertical';
    const baseW = id === 'spells' ? 158 : id === 'modes' ? 215 : 176;
    const baseH = id === 'spells' ? 40 : id === 'modes' ? 32 : 68;
    const w = (vertical ? baseH : baseW) * g.scale * hudScale;
    const h = (vertical ? baseW : baseH) * g.scale * hudScale;
    const pos = computeClampedScreenPosition(g.x, g.y, vp.w, vp.h, w, h, phoneInsets);
    return {
      left: pos.centerX - w / 2,
      right: pos.centerX + w / 2,
      top: pos.centerY - h / 2,
      bottom: pos.centerY + h / 2,
    };
  };

  for (const vp of phoneViewports) {
    // Default and left_handed horizontal presets: spells strictly above modes by >= 12px, modes strictly above actions by >= 12px
    for (const preset of ['default', 'left_handed'] as const) {
      const layout = createPresetTouchLayout(preset);
      const spells = getGroupRect(layout, 'spells', vp);
      const modes = getGroupRect(layout, 'modes', vp);
      const actions = getGroupRect(layout, 'actions', vp);

      assert.ok(
        modes.top - spells.bottom >= 12,
        `${preset} on ${vp.w}x${vp.h}: expected >=12px gap between spells and modes, got ${(modes.top - spells.bottom).toFixed(1)}px`
      );
      assert.ok(
        actions.top - modes.bottom >= 12,
        `${preset} on ${vp.w}x${vp.h}: expected >=12px gap between modes and actions, got ${(actions.top - modes.bottom).toFixed(1)}px`
      );
    }

    // Compact phone preset: vertical spells and single-row modes never intersect, with >= 12px horizontal or vertical separation
    const compact = createPresetTouchLayout('compact_phone');
    const cSpells = getGroupRect(compact, 'spells', vp);
    const cModes = getGroupRect(compact, 'modes', vp);
    const cActions = getGroupRect(compact, 'actions', vp);
    const hGap = Math.max(cSpells.left - cModes.right, cModes.left - cSpells.right);
    const vGap = Math.max(cModes.top - cSpells.bottom, cSpells.top - cModes.bottom);
    assert.ok(
      hGap >= 12 || vGap >= 12,
      `compact_phone on ${vp.w}x${vp.h}: spells and modes must have >=12px separation (hGap=${hGap.toFixed(1)}, vGap=${vGap.toFixed(1)})`
    );
    assert.ok(
      cActions.top - cModes.bottom >= 12,
      `compact_phone on ${vp.w}x${vp.h}: modes and actions must have >=12px vertical gap`
    );
  }

  // Stored legacy preset (not 'custom') seamlessly upgrades to latest v4.6.4 preset coordinates on load
  const storage = createMemoryStorage();
  const logger = new ErrorLogger();
  storage.setItem(
    TOUCH_LAYOUT_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      preset: 'default',
      groups: {
        joystick: { x: 0.11, y: 0.82, scale: 1, opacity: 0.92 },
        spells: { x: 0.84, y: 0.54, scale: 0.95, opacity: 0.92, orientation: 'horizontal' },
        modes: { x: 0.82, y: 0.66, scale: 0.95, opacity: 0.92, orientation: 'horizontal' },
        actions: { x: 0.84, y: 0.82, scale: 1, opacity: 0.94 },
        hotbar: { x: 0.5, y: 0.92, scale: 0.95, opacity: 0.96, pinnedBottomCenter: true },
      },
    })
  );
  const upgraded = new TouchLayoutManager(storage, logger).getLayout();
  assert.deepEqual(upgraded, DEFAULT_TOUCH_LAYOUT);

  // Stored custom manual layout is preserved verbatim without being overwritten by preset defaults
  storage.setItem(
    TOUCH_LAYOUT_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      preset: 'custom',
      groups: {
        ...DEFAULT_TOUCH_LAYOUT.groups,
        spells: { x: 0.55, y: 0.33, scale: 1.1, opacity: 0.8, orientation: 'horizontal' },
      },
    })
  );
  const customLoaded = new TouchLayoutManager(storage, logger).getLayout();
  assert.equal(customLoaded.preset, 'custom');
  assert.equal(customLoaded.groups.spells.x, 0.55);
  assert.equal(customLoaded.groups.spells.y, 0.33);
});

