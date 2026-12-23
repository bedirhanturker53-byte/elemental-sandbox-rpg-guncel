import { errorLogger, type ErrorLogger } from '../core/ErrorLogger';
import type { StorageLike } from '../core/SettingsManager';

export type TouchControlGroupId = 'joystick' | 'spells' | 'modes' | 'actions' | 'hotbar';
export type TouchLayoutPresetId = 'default' | 'compact_phone' | 'left_handed';
export type TouchGroupOrientation = 'horizontal' | 'vertical';

export interface TouchGroupLayout {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly opacity: number;
  readonly orientation?: TouchGroupOrientation;
  readonly pinnedBottomCenter?: boolean;
}

export interface TouchLayoutConfig {
  readonly version: 1;
  readonly preset: TouchLayoutPresetId | 'custom';
  readonly groups: Readonly<Record<TouchControlGroupId, TouchGroupLayout>>;
}

export interface SafeAreaInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface ClampedScreenPosition {
  readonly centerX: number;
  readonly centerY: number;
}

export interface TouchControlGroupMeta {
  readonly id: TouchControlGroupId;
  readonly label: string;
  readonly shortLabel: string;
  readonly supportsOrientation: boolean;
  readonly supportsBottomCenterPin: boolean;
  readonly baseWidth: number;
  readonly baseHeight: number;
}

export const TOUCH_LAYOUT_STORAGE_KEY = 'elemental_rpg_touch_layout_v1';
export const MIN_TOUCH_COORD = 0.04;
export const MAX_TOUCH_COORD = 0.96;
export const MIN_TOUCH_GROUP_SCALE = 0.6;
export const MAX_TOUCH_GROUP_SCALE = 1.4;
export const MIN_TOUCH_GROUP_OPACITY = 0.3;
export const MAX_TOUCH_GROUP_OPACITY = 1.0;

export const TOUCH_CONTROL_GROUP_IDS: readonly TouchControlGroupId[] = Object.freeze([
  'joystick',
  'spells',
  'modes',
  'actions',
  'hotbar',
]);

export const TOUCH_CONTROL_GROUP_META: Readonly<Record<TouchControlGroupId, TouchControlGroupMeta>> =
  Object.freeze({
    joystick: Object.freeze({
      id: 'joystick',
      label: 'Hareket Joystick',
      shortLabel: 'Joystick',
      supportsOrientation: false,
      supportsBottomCenterPin: false,
      baseWidth: 112,
      baseHeight: 112,
    }),
    spells: Object.freeze({
      id: 'spells',
      label: '4 Element Büyüleri',
      shortLabel: 'Büyüler',
      supportsOrientation: true,
      supportsBottomCenterPin: false,
      baseWidth: 158,
      baseHeight: 40,
    }),
    modes: Object.freeze({
      id: 'modes',
      label: 'Mod & Atılma (Serbest/Kaz/Atıl)',
      shortLabel: 'Mod/Atıl',
      supportsOrientation: true,
      supportsBottomCenterPin: false,
      baseWidth: 215,
      baseHeight: 32,
    }),
    actions: Object.freeze({
      id: 'actions',
      label: 'Aksiyon Tuşları (Saldır/Özel/Zıpla)',
      shortLabel: 'Aksiyon',
      supportsOrientation: false,
      supportsBottomCenterPin: false,
      baseWidth: 176,
      baseHeight: 68,
    }),
    hotbar: Object.freeze({
      id: 'hotbar',
      label: 'Hızlı Erişim Çubuğu (Hotbar)',
      shortLabel: 'Hotbar',
      supportsOrientation: false,
      supportsBottomCenterPin: true,
      baseWidth: 360,
      baseHeight: 44,
    }),
  });

export const TOUCH_LAYOUT_PRESET_LABELS: Readonly<Record<TouchLayoutPresetId, string>> =
  Object.freeze({
    default: 'Varsayılan',
    compact_phone: 'Kompakt Telefon',
    left_handed: 'Solak (Ters)',
  });

export function clampTouchCoord(value: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_TOUCH_COORD, Math.max(MIN_TOUCH_COORD, value));
  return Math.round(clamped * 1000) / 1000;
}

export function clampTouchGroupScale(value: number, fallback: number = 1.0): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_TOUCH_GROUP_SCALE, Math.max(MIN_TOUCH_GROUP_SCALE, value));
  return Math.round(clamped * 100) / 100;
}

export function clampTouchGroupOpacity(value: number, fallback: number = 0.92): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(MAX_TOUCH_GROUP_OPACITY, Math.max(MIN_TOUCH_GROUP_OPACITY, value));
  return Math.round(clamped * 100) / 100;
}

export function sanitizeTouchGroupOrientation(
  value: unknown,
  fallback: TouchGroupOrientation = 'horizontal'
): TouchGroupOrientation {
  if (value === 'horizontal' || value === 'vertical') {
    return value;
  }
  return fallback;
}

export function createPresetTouchLayout(preset: TouchLayoutPresetId): TouchLayoutConfig {
  if (preset === 'compact_phone') {
    return {
      version: 1,
      preset: 'compact_phone',
      groups: {
        joystick: { x: 0.1, y: 0.76, scale: 0.84, opacity: 0.88 },
        spells: { x: 0.92, y: 0.42, scale: 0.85, opacity: 0.88, orientation: 'vertical' },
        modes: { x: 0.74, y: 0.61, scale: 0.82, opacity: 0.88, orientation: 'horizontal' },
        actions: { x: 0.83, y: 0.79, scale: 0.88, opacity: 0.92 },
        hotbar: { x: 0.48, y: 0.9, scale: 0.84, opacity: 0.94, pinnedBottomCenter: true },
      },
    };
  }

  if (preset === 'left_handed') {
    return {
      version: 1,
      preset: 'left_handed',
      groups: {
        joystick: { x: 0.89, y: 0.77, scale: 0.96, opacity: 0.92 },
        spells: { x: 0.14, y: 0.48, scale: 0.92, opacity: 0.92, orientation: 'horizontal' },
        modes: { x: 0.17, y: 0.62, scale: 0.9, opacity: 0.92, orientation: 'horizontal' },
        actions: { x: 0.15, y: 0.78, scale: 0.96, opacity: 0.95 },
        hotbar: { x: 0.5, y: 0.9, scale: 0.94, opacity: 0.96, pinnedBottomCenter: true },
      },
    };
  }

  return {
    version: 1,
    preset: 'default',
    groups: {
      joystick: { x: 0.11, y: 0.77, scale: 0.96, opacity: 0.92 },
      spells: { x: 0.86, y: 0.48, scale: 0.92, opacity: 0.92, orientation: 'horizontal' },
      modes: { x: 0.83, y: 0.62, scale: 0.9, opacity: 0.92, orientation: 'horizontal' },
      actions: { x: 0.85, y: 0.78, scale: 0.96, opacity: 0.95 },
      hotbar: { x: 0.5, y: 0.9, scale: 0.94, opacity: 0.96, pinnedBottomCenter: true },
    },
  };
}

export const DEFAULT_TOUCH_LAYOUT: TouchLayoutConfig = createPresetTouchLayout('default');

export function sanitizeTouchGroupLayout(
  groupId: TouchControlGroupId,
  raw: unknown,
  fallback: TouchGroupLayout
): TouchGroupLayout {
  if (raw === null || typeof raw !== 'object') {
    return { ...fallback };
  }
  const rec = raw as Record<string, unknown>;
  const meta = TOUCH_CONTROL_GROUP_META[groupId];

  const x = clampTouchCoord(typeof rec.x === 'number' ? rec.x : Number.NaN, fallback.x);
  const y = clampTouchCoord(typeof rec.y === 'number' ? rec.y : Number.NaN, fallback.y);
  const scale = clampTouchGroupScale(
    typeof rec.scale === 'number' ? rec.scale : Number.NaN,
    fallback.scale
  );
  const opacity = clampTouchGroupOpacity(
    typeof rec.opacity === 'number' ? rec.opacity : Number.NaN,
    fallback.opacity
  );

  const result: {
    x: number;
    y: number;
    scale: number;
    opacity: number;
    orientation?: TouchGroupOrientation;
    pinnedBottomCenter?: boolean;
  } = { x, y, scale, opacity };

  if (meta.supportsOrientation) {
    result.orientation = sanitizeTouchGroupOrientation(
      rec.orientation,
      fallback.orientation ?? 'horizontal'
    );
  }
  if (meta.supportsBottomCenterPin) {
    result.pinnedBottomCenter =
      typeof rec.pinnedBottomCenter === 'boolean'
        ? rec.pinnedBottomCenter
        : (fallback.pinnedBottomCenter ?? true);
  }

  return result;
}

export function sanitizeTouchLayoutConfig(raw: unknown): TouchLayoutConfig {
  const defaults = createPresetTouchLayout('default');
  if (raw === null || typeof raw !== 'object') {
    return defaults;
  }
  const rec = raw as Record<string, unknown>;
  const presetRaw = rec.preset;
  const preset: TouchLayoutConfig['preset'] =
    presetRaw === 'default' ||
    presetRaw === 'compact_phone' ||
    presetRaw === 'left_handed' ||
    presetRaw === 'custom'
      ? presetRaw
      : 'custom';

  const rawGroups =
    rec.groups !== null && typeof rec.groups === 'object'
      ? (rec.groups as Record<string, unknown>)
      : {};

  return {
    version: 1,
    preset,
    groups: {
      joystick: sanitizeTouchGroupLayout('joystick', rawGroups.joystick, defaults.groups.joystick),
      spells: sanitizeTouchGroupLayout('spells', rawGroups.spells, defaults.groups.spells),
      modes: sanitizeTouchGroupLayout('modes', rawGroups.modes, defaults.groups.modes),
      actions: sanitizeTouchGroupLayout('actions', rawGroups.actions, defaults.groups.actions),
      hotbar: sanitizeTouchGroupLayout('hotbar', rawGroups.hotbar, defaults.groups.hotbar),
    },
  };
}

export function cloneTouchLayoutConfig(config: TouchLayoutConfig): TouchLayoutConfig {
  return {
    version: 1,
    preset: config.preset,
    groups: {
      joystick: { ...config.groups.joystick },
      spells: { ...config.groups.spells },
      modes: { ...config.groups.modes },
      actions: { ...config.groups.actions },
      hotbar: { ...config.groups.hotbar },
    },
  };
}

/**
 * Converts normalized (0..1) coordinates into viewport pixel center coordinates
 * guaranteed to keep the full scaled control box inside the visible safe area
 * (never clipping off the bottom, top, left, or right on any phone/tablet rotation).
 */
export function computeClampedScreenPosition(
  normX: number,
  normY: number,
  viewportWidth: number,
  viewportHeight: number,
  elementWidth: number,
  elementHeight: number,
  safeInsets: SafeAreaInsets = { top: 6, right: 8, bottom: 6, left: 8 }
): ClampedScreenPosition {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 800;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 450;
  const halfW = Math.max(0, (Number.isFinite(elementWidth) ? elementWidth : 0) / 2);
  const halfH = Math.max(0, (Number.isFinite(elementHeight) ? elementHeight : 0) / 2);

  const minX = Math.min(safeW / 2, safeInsets.left + halfW);
  const maxX = Math.max(safeW / 2, safeW - safeInsets.right - halfW);
  const minY = Math.min(safeH / 2, safeInsets.top + halfH);
  const maxY = Math.max(safeH / 2, safeH - safeInsets.bottom - halfH);

  const rawX = clampTouchCoord(normX, 0.5) * safeW;
  const rawY = clampTouchCoord(normY, 0.5) * safeH;

  return {
    centerX: Math.round(Math.min(maxX, Math.max(minX, rawX))),
    centerY: Math.round(Math.min(maxY, Math.max(minY, rawY))),
  };
}

export function screenPointToNormalized(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number
): { readonly x: number; readonly y: number } {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 1 ? viewportWidth : 800;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 1 ? viewportHeight : 450;
  return {
    x: clampTouchCoord(clientX / safeW, 0.5),
    y: clampTouchCoord(clientY / safeH, 0.5),
  };
}

export function getTouchGroupEstimatedSize(
  groupId: TouchControlGroupId,
  layout: TouchGroupLayout,
  effectiveScale: number
): { readonly width: number; readonly height: number } {
  const meta = TOUCH_CONTROL_GROUP_META[groupId];
  const isVertical = meta.supportsOrientation && layout.orientation === 'vertical';
  const baseW = isVertical ? meta.baseHeight : meta.baseWidth;
  const baseH = isVertical ? meta.baseWidth : meta.baseHeight;
  const safeScale = Number.isFinite(effectiveScale) && effectiveScale > 0.2 ? effectiveScale : 1;
  return {
    width: Math.round(baseW * safeScale),
    height: Math.round(baseH * safeScale),
  };
}

function resolveBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch (err: unknown) {
    errorLogger.capture('TouchLayoutManager.storage', err);
    return null;
  }
}

export type TouchLayoutListener = (layout: TouchLayoutConfig) => void;

export class TouchLayoutManager {
  private layout: TouchLayoutConfig;
  private readonly storage: StorageLike | null;
  private readonly logger: ErrorLogger;
  private readonly listeners = new Set<TouchLayoutListener>();

  public constructor(
    storage: StorageLike | null = resolveBrowserStorage(),
    logger: ErrorLogger = errorLogger
  ) {
    this.storage = storage;
    this.logger = logger;
    this.layout = this.loadFromStorage();
  }

  public getLayout(): TouchLayoutConfig {
    return cloneTouchLayoutConfig(this.layout);
  }

  public subscribe(listener: TouchLayoutListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public saveLayout(next: TouchLayoutConfig): TouchLayoutConfig {
    this.layout = sanitizeTouchLayoutConfig(next);
    this.persistAndNotify();
    return this.getLayout();
  }

  public updateGroup(
    groupId: TouchControlGroupId,
    patch: Partial<TouchGroupLayout>
  ): TouchLayoutConfig {
    const current = this.layout.groups[groupId];
    const merged = sanitizeTouchGroupLayout(groupId, { ...current, ...patch }, current);
    this.layout = {
      version: 1,
      preset: 'custom',
      groups: {
        ...this.layout.groups,
        [groupId]: merged,
      },
    };
    this.persistAndNotify();
    return this.getLayout();
  }

  public applyPreset(preset: TouchLayoutPresetId): TouchLayoutConfig {
    this.layout = createPresetTouchLayout(preset);
    this.persistAndNotify();
    return this.getLayout();
  }

  public resetToDefault(): TouchLayoutConfig {
    this.layout = createPresetTouchLayout('default');
    if (this.storage) {
      try {
        this.storage.removeItem(TOUCH_LAYOUT_STORAGE_KEY);
      } catch (err: unknown) {
        this.logger.capture('TouchLayoutManager.reset', err);
      }
    }
    this.persistAndNotify();
    return this.getLayout();
  }

  private loadFromStorage(): TouchLayoutConfig {
    if (!this.storage) {
      return createPresetTouchLayout('default');
    }
    try {
      const raw = this.storage.getItem(TOUCH_LAYOUT_STORAGE_KEY);
      if (!raw) {
        return createPresetTouchLayout('default');
      }
      const parsed: unknown = JSON.parse(raw);
      const sanitized = sanitizeTouchLayoutConfig(parsed);
      if (
        sanitized.preset === 'default' ||
        sanitized.preset === 'compact_phone' ||
        sanitized.preset === 'left_handed'
      ) {
        return createPresetTouchLayout(sanitized.preset);
      }
      return sanitized;
    } catch (err: unknown) {
      this.logger.capture('TouchLayoutManager.load', err);
      return createPresetTouchLayout('default');
    }
  }

  private persistAndNotify(): void {
    const snapshot = this.getLayout();
    if (this.storage) {
      try {
        this.storage.setItem(TOUCH_LAYOUT_STORAGE_KEY, JSON.stringify(snapshot));
      } catch (err: unknown) {
        this.logger.capture('TouchLayoutManager.save', err);
      }
    }
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const touchLayoutManager = new TouchLayoutManager();
