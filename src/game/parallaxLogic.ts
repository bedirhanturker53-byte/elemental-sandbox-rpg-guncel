import type { BiomeId, WeatherType, WorldEventId, WorldLayer } from '../data/types';

export const ALL_PARALLAX_BIOME_IDS: readonly BiomeId[] = Object.freeze([
  'starter_forest',
  'fire_volcanic',
  'water_coast',
  'earth_highlands',
  'air_sky',
  'frost_glacier',
  'storm_peaks',
  'void_rift',
  'crimson_ruins',
]);

export type BiomeBlendWeights = Record<BiomeId, number>;

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface SkyPalette {
  readonly zenithHex: number;
  readonly midHex: number;
  readonly horizonHex: number;
  readonly mountainTintHex: number;
  readonly midLayerTintHex: number;
  readonly cloudAlpha: number;
  readonly phase: 'night' | 'dawn' | 'day' | 'sunset';
}

export interface CelestialPosition {
  readonly sunVisible: boolean;
  readonly sunNormX: number; // 0..1 across screen width
  readonly sunNormY: number; // 0 (high) .. 1 (horizon)
  readonly sunAlpha: number;
  readonly moonVisible: boolean;
  readonly moonNormX: number; // 0..1 across screen width
  readonly moonNormY: number; // 0 (high) .. 1 (horizon)
  readonly moonAlpha: number;
  readonly starAlpha: number; // 0..1
  readonly auroraAlpha: number; // 0..1 (peaks at deep night)
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) {
    return 0;
  }
  return Math.max(0, Math.min(1, v));
}

function rgbToHex(c: RgbColor): number {
  const r = Math.max(0, Math.min(255, Math.round(c.r)));
  const g = Math.max(0, Math.min(255, Math.round(c.g)));
  const b = Math.max(0, Math.min(255, Math.round(c.b)));
  return (r << 16) | (g << 8) | b;
}

function lerpRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  const k = clamp01(t);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

// Keyframe palettes across 24-hour game clock (0..1439 minutes)
const NIGHT_PALETTE = {
  zenith: { r: 9, g: 15, b: 32 },
  mid: { r: 16, g: 26, b: 52 },
  horizon: { r: 28, g: 43, b: 74 },
  mtnTint: { r: 108, g: 122, b: 156 },
  midTint: { r: 92, g: 108, b: 138 },
  cloudAlpha: 0.22,
};

const DAWN_PALETTE = {
  zenith: { r: 52, g: 64, b: 118 },
  mid: { r: 156, g: 104, b: 116 },
  horizon: { r: 245, g: 166, b: 92 },
  mtnTint: { r: 224, g: 176, b: 156 },
  midTint: { r: 204, g: 162, b: 146 },
  cloudAlpha: 0.65,
};

const DAY_PALETTE = {
  zenith: { r: 34, g: 98, b: 184 },
  mid: { r: 78, g: 148, b: 220 },
  horizon: { r: 148, g: 202, b: 238 },
  mtnTint: { r: 255, g: 255, b: 255 },
  midTint: { r: 255, g: 255, b: 255 },
  cloudAlpha: 0.85,
};

const SUNSET_PALETTE = {
  zenith: { r: 46, g: 36, b: 88 },
  mid: { r: 158, g: 72, b: 98 },
  horizon: { r: 240, g: 122, b: 68 },
  mtnTint: { r: 228, g: 148, b: 136 },
  midTint: { r: 196, g: 130, b: 128 },
  cloudAlpha: 0.72,
};

function blendPalettePair(
  a: typeof DAY_PALETTE,
  b: typeof DAY_PALETTE,
  t: number
): typeof DAY_PALETTE {
  const k = clamp01(t);
  return {
    zenith: lerpRgb(a.zenith, b.zenith, k),
    mid: lerpRgb(a.mid, b.mid, k),
    horizon: lerpRgb(a.horizon, b.horizon, k),
    mtnTint: lerpRgb(a.mtnTint, b.mtnTint, k),
    midTint: lerpRgb(a.midTint, b.midTint, k),
    cloudAlpha: a.cloudAlpha + (b.cloudAlpha - a.cloudAlpha) * k,
  };
}

const BIOME_HORIZON_HAZE: Readonly<Record<BiomeId, RgbColor>> = Object.freeze({
  starter_forest: { r: 144, g: 208, b: 222 },
  fire_volcanic: { r: 214, g: 122, b: 78 },
  water_coast: { r: 132, g: 214, b: 234 },
  earth_highlands: { r: 186, g: 184, b: 146 },
  air_sky: { r: 176, g: 226, b: 252 },
  frost_glacier: { r: 184, g: 226, b: 248 },
  storm_peaks: { r: 92, g: 98, b: 144 },
  void_rift: { r: 122, g: 76, b: 178 },
  crimson_ruins: { r: 222, g: 112, b: 84 },
});

export interface BiomeSkirtPalette {
  readonly far: RgbColor;
  readonly mid: RgbColor;
}

export const BIOME_SKIRT_COLORS: Readonly<Record<BiomeId, BiomeSkirtPalette>> = Object.freeze({
  starter_forest: { far: { r: 21, g: 43, b: 52 }, mid: { r: 16, g: 36, b: 36 } },
  fire_volcanic: { far: { r: 28, g: 14, b: 19 }, mid: { r: 22, g: 11, b: 15 } },
  water_coast: { far: { r: 14, g: 48, b: 69 }, mid: { r: 16, g: 52, b: 61 } },
  earth_highlands: { far: { r: 35, g: 38, b: 29 }, mid: { r: 27, g: 31, b: 23 } },
  air_sky: { far: { r: 138, g: 194, b: 228 }, mid: { r: 152, g: 204, b: 236 } },
  frost_glacier: { far: { r: 20, g: 44, b: 68 }, mid: { r: 16, g: 37, b: 56 } },
  storm_peaks: { far: { r: 20, g: 19, b: 46 }, mid: { r: 16, g: 15, b: 38 } },
  void_rift: { far: { r: 24, g: 10, b: 48 }, mid: { r: 18, g: 7, b: 36 } },
  crimson_ruins: { far: { r: 58, g: 16, b: 16 }, mid: { r: 44, g: 12, b: 12 } },
});

function hexToRgb(hex: number): RgbColor {
  return {
    r: (hex >> 16) & 0xff,
    g: (hex >> 8) & 0xff,
    b: hex & 0xff,
  };
}

function multiplyRgb(base: RgbColor, tint: RgbColor): RgbColor {
  return {
    r: (base.r * tint.r) / 255,
    g: (base.g * tint.g) / 255,
    b: (base.b * tint.b) / 255,
  };
}

function blendBiomeColorMap(
  weights: Readonly<BiomeBlendWeights>,
  selector: (biomeId: BiomeId) => RgbColor
): RgbColor {
  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (const id of ALL_PARALLAX_BIOME_IDS) {
    const w = Math.max(0, Number.isFinite(weights[id]) ? weights[id] : 0);
    if (w <= 0) continue;
    const c = selector(id);
    r += c.r * w;
    g += c.g * w;
    b += c.b * w;
    total += w;
  }
  if (total <= 1e-6) {
    return selector('starter_forest');
  }
  return { r: r / total, g: g / total, b: b / total };
}

/**
 * Computes smoothly blended far & mid bottom-skirt fill colors matching active biome weights
 * and current time-of-day/weather tint so parallax never cuts off mid-screen.
 */
export function computeBlendedSkirtColors(
  weights: Readonly<BiomeBlendWeights>,
  mountainTintHex: number,
  midLayerTintHex: number
): { readonly farSkirtHex: number; readonly midSkirtHex: number } {
  const farBase = blendBiomeColorMap(weights, (id) => BIOME_SKIRT_COLORS[id].far);
  const midBase = blendBiomeColorMap(weights, (id) => BIOME_SKIRT_COLORS[id].mid);
  const farTinted = multiplyRgb(farBase, hexToRgb(mountainTintHex));
  const midTinted = multiplyRgb(midBase, hexToRgb(midLayerTintHex));
  return {
    farSkirtHex: rgbToHex(farTinted),
    midSkirtHex: rgbToHex(midTinted),
  };
}

export interface ParallaxVerticalLayout {
  readonly farY: number;
  readonly midY: number;
  readonly farSkirtTopY: number;
  readonly midSkirtTopY: number;
}

export const PARALLAX_FAR_HEIGHT = 200;
export const PARALLAX_MID_HEIGHT = 180;

/**
 * Aligns far/mid parallax ridges naturally to the local surface height (surfaceY)
 * and computes skirt fill start positions extending cleanly to the bottom of the screen.
 */
export function computeParallaxVerticalOffset(
  camHeight: number,
  viewHeight: number,
  horizonWorldY: number,
  centerWorldY: number,
  localSurfaceWorldY?: number
): ParallaxVerticalLayout {
  const referenceY =
    typeof localSurfaceWorldY === 'number' && Number.isFinite(localSurfaceWorldY)
      ? localSurfaceWorldY
      : horizonWorldY;
  const deltaY = referenceY - centerWorldY;
  const farOffset = Math.max(-28, Math.min(130, deltaY * 0.13));
  const midOffset = Math.max(-20, Math.min(155, deltaY * 0.2));

  const viewTop = camHeight * 0.5 - viewHeight * 0.5;
  const farAnchor = viewTop + viewHeight * 0.34;
  const midAnchor = viewTop + viewHeight * 0.48;

  const farY = Math.round(farAnchor + farOffset);
  const midY = Math.round(midAnchor + midOffset);

  return {
    farY,
    midY,
    farSkirtTopY: farY + PARALLAX_FAR_HEIGHT - 4,
    midSkirtTopY: midY + PARALLAX_MID_HEIGHT - 4,
  };
}

/**
 * Computes smooth interpolated sky & parallax tint palette for minuteOfDay (0..1439),
 * modulated by natural weather, active major world events, and optional biome atmospheric haze.
 * Dawn: 05:00–07:30 (300..450), Day: 07:30–17:30 (450..1050),
 * Sunset: 17:30–20:00 (1050..1200), Night: 20:00–05:00.
 */
export function computeSkyPalette(
  minuteOfDay: number,
  weatherType: WeatherType = 'clear',
  activeMajorEventId: WorldEventId | null = null,
  biomeWeights?: Readonly<BiomeBlendWeights>
): SkyPalette {
  const m = ((Number.isFinite(minuteOfDay) ? minuteOfDay : 660) % 1440 + 1440) % 1440;

  let base: typeof DAY_PALETTE;
  let phase: SkyPalette['phase'];

  if (m >= 300 && m < 375) {
    // 05:00..06:15 Night -> Dawn peak
    const t = (m - 300) / 75;
    base = blendPalettePair(NIGHT_PALETTE, DAWN_PALETTE, t);
    phase = 'dawn';
  } else if (m >= 375 && m < 450) {
    // 06:15..07:30 Dawn peak -> Day
    const t = (m - 375) / 75;
    base = blendPalettePair(DAWN_PALETTE, DAY_PALETTE, t);
    phase = 'dawn';
  } else if (m >= 450 && m < 1050) {
    // 07:30..17:30 Full Day
    base = DAY_PALETTE;
    phase = 'day';
  } else if (m >= 1050 && m < 1125) {
    // 17:30..18:45 Day -> Sunset peak
    const t = (m - 1050) / 75;
    base = blendPalettePair(DAY_PALETTE, SUNSET_PALETTE, t);
    phase = 'sunset';
  } else if (m >= 1125 && m < 1200) {
    // 18:45..20:00 Sunset peak -> Night
    const t = (m - 1125) / 75;
    base = blendPalettePair(SUNSET_PALETTE, NIGHT_PALETTE, t);
    phase = 'sunset';
  } else {
    base = NIGHT_PALETTE;
    phase = 'night';
  }

  let zenith = base.zenith;
  let mid = base.mid;
  let horizon = base.horizon;
  let mtnTint = base.mtnTint;
  let midTint = base.midTint;
  let cloudAlpha = base.cloudAlpha;

  // Natural weather modulation
  if (weatherType === 'rain') {
    const rainGray: RgbColor = { r: 54, g: 72, b: 96 };
    zenith = lerpRgb(zenith, rainGray, 0.42);
    mid = lerpRgb(mid, rainGray, 0.45);
    horizon = lerpRgb(horizon, { r: 86, g: 106, b: 128 }, 0.4);
    mtnTint = lerpRgb(mtnTint, { r: 158, g: 174, b: 196 }, 0.3);
    cloudAlpha = Math.min(1, cloudAlpha + 0.14);
  } else if (weatherType === 'snow_drift') {
    zenith = lerpRgb(zenith, { r: 78, g: 116, b: 156 }, 0.28);
    horizon = lerpRgb(horizon, { r: 176, g: 214, b: 238 }, 0.3);
    cloudAlpha = Math.min(1, cloudAlpha + 0.1);
  } else if (weatherType === 'ash_breeze') {
    zenith = lerpRgb(zenith, { r: 72, g: 46, b: 44 }, 0.34);
    mid = lerpRgb(mid, { r: 108, g: 64, b: 54 }, 0.32);
    horizon = lerpRgb(horizon, { r: 162, g: 94, b: 68 }, 0.34);
  } else if (weatherType === 'windy') {
    horizon = lerpRgb(horizon, { r: 176, g: 222, b: 244 }, 0.15);
  }

  // Active Major World Event atmosphere override
  if (activeMajorEventId === 'blood_night') {
    zenith = lerpRgb(zenith, { r: 62, g: 12, b: 26 }, 0.65);
    mid = lerpRgb(mid, { r: 112, g: 20, b: 36 }, 0.6);
    horizon = lerpRgb(horizon, { r: 158, g: 34, b: 44 }, 0.58);
    mtnTint = lerpRgb(mtnTint, { r: 196, g: 92, b: 104 }, 0.45);
    midTint = lerpRgb(midTint, { r: 178, g: 84, b: 96 }, 0.45);
  } else if (activeMajorEventId === 'blizzard_event') {
    zenith = lerpRgb(zenith, { r: 34, g: 68, b: 108 }, 0.55);
    mid = lerpRgb(mid, { r: 74, g: 122, b: 164 }, 0.55);
    horizon = lerpRgb(horizon, { r: 146, g: 196, b: 228 }, 0.58);
    mtnTint = lerpRgb(mtnTint, { r: 168, g: 206, b: 235 }, 0.4);
  } else if (activeMajorEventId === 'elemental_storm') {
    zenith = lerpRgb(zenith, { r: 32, g: 42, b: 68 }, 0.55);
    mid = lerpRgb(mid, { r: 58, g: 72, b: 102 }, 0.5);
    horizon = lerpRgb(horizon, { r: 92, g: 110, b: 142 }, 0.45);
  } else if (activeMajorEventId === 'thunderstorm_event') {
    zenith = lerpRgb(zenith, { r: 16, g: 24, b: 52 }, 0.72);
    mid = lerpRgb(mid, { r: 34, g: 46, b: 84 }, 0.68);
    horizon = lerpRgb(horizon, { r: 66, g: 82, b: 122 }, 0.62);
    mtnTint = lerpRgb(mtnTint, { r: 118, g: 138, b: 184 }, 0.45);
    midTint = lerpRgb(midTint, { r: 104, g: 124, b: 168 }, 0.45);
    cloudAlpha = Math.min(1, cloudAlpha + 0.2);
  }

  // v2.5.0 Biome-aware atmospheric horizon haze (fire amber/ash, frost mist, forest teal, storm slate)
  if (biomeWeights) {
    const hazeColor = blendBiomeColorMap(biomeWeights, (id) => BIOME_HORIZON_HAZE[id]);
    const phaseStrength = phase === 'night' ? 0.16 : phase === 'day' ? 0.34 : 0.24;
    horizon = lerpRgb(horizon, hazeColor, phaseStrength);
    mid = lerpRgb(mid, hazeColor, phaseStrength * 0.45);
    const volcanicW = biomeWeights.fire_volcanic ?? 0;
    if (volcanicW > 0.05) {
      zenith = lerpRgb(zenith, { r: 86, g: 50, b: 48 }, volcanicW * (phase === 'night' ? 0.15 : 0.34));
      mid = lerpRgb(mid, { r: 138, g: 78, b: 60 }, volcanicW * (phase === 'night' ? 0.16 : 0.36));
      horizon = lerpRgb(horizon, { r: 204, g: 122, b: 82 }, volcanicW * (phase === 'night' ? 0.18 : 0.48));
    }
    const frostW = biomeWeights.frost_glacier ?? 0;
    if (frostW > 0.05) {
      zenith = lerpRgb(zenith, { r: 62, g: 122, b: 178 }, frostW * (phase === 'night' ? 0.12 : 0.24));
    }
  }

  return {
    zenithHex: rgbToHex(zenith),
    midHex: rgbToHex(mid),
    horizonHex: rgbToHex(horizon),
    mountainTintHex: rgbToHex(mtnTint),
    midLayerTintHex: rgbToHex(midTint),
    cloudAlpha: clamp01(cloudAlpha),
    phase,
  };
}

/**
 * Computes normalized Sun/Moon sky arc positions and night star/aurora visibility.
 * Sun travels 05:30..19:30 (330..1170), Moon travels 19:00..06:00 (1140..1440 & 0..360).
 */
export function computeCelestialPosition(minuteOfDay: number): CelestialPosition {
  const m = ((Number.isFinite(minuteOfDay) ? minuteOfDay : 660) % 1440 + 1440) % 1440;

  // Sun arc: 330 (05:30) -> 1170 (19:30), duration = 840 min
  let sunVisible = false;
  let sunNormX = 0.5;
  let sunNormY = 1;
  let sunAlpha = 0;

  if (m >= 330 && m <= 1170) {
    const t = (m - 330) / 840; // 0..1
    sunVisible = true;
    sunNormX = 0.08 + t * 0.84;
    const arc = Math.sin(t * Math.PI); // 0 at horizon, 1 at noon
    sunNormY = 0.88 - arc * 0.72; // 0.16 at zenith, 0.88 at horizon
    sunAlpha = clamp01(Math.min(t * 7, (1 - t) * 7));
  }

  // Moon arc: 1140 (19:00) -> 1440 -> 360 (06:00), duration = 660 min
  let moonVisible = false;
  let moonNormX = 0.5;
  let moonNormY = 1;
  let moonAlpha = 0;

  if (m >= 1140 || m <= 360) {
    const elapsed = m >= 1140 ? m - 1140 : m + 300;
    const t = elapsed / 660;
    moonVisible = true;
    moonNormX = 0.1 + t * 0.8;
    const arc = Math.sin(t * Math.PI);
    moonNormY = 0.86 - arc * 0.68;
    moonAlpha = clamp01(Math.min(t * 6, (1 - t) * 6));
  }

  // Star alpha: 1 at deep night, fading through dawn (300..440) and sunset (1080..1200)
  let starAlpha = 0;
  if (m < 300 || m >= 1200) {
    starAlpha = 1;
  } else if (m < 440) {
    starAlpha = 1 - (m - 300) / 140;
  } else if (m >= 1080) {
    starAlpha = (m - 1080) / 120;
  }

  // Aurora alpha peaks slightly deeper into night (20:30..04:30)
  const auroraAlpha = clamp01((starAlpha - 0.15) / 0.85);

  return {
    sunVisible,
    sunNormX,
    sunNormY,
    sunAlpha,
    moonVisible,
    moonNormX,
    moonNormY,
    moonAlpha,
    starAlpha: clamp01(starAlpha),
    auroraAlpha,
  };
}

export function createInitialBiomeWeights(initialBiomeId: BiomeId): BiomeBlendWeights {
  const weights: BiomeBlendWeights = {
    starter_forest: 0,
    fire_volcanic: 0,
    water_coast: 0,
    earth_highlands: 0,
    air_sky: 0,
    frost_glacier: 0,
    storm_peaks: 0,
    void_rift: 0,
    crimson_ruins: 0,
  };
  weights[initialBiomeId] = 1;
  return weights;
}

/**
 * Smoothly crossfades all 9 biome parallax weights toward `targetBiomeId` over `fadeDurationSec`.
 * Always returns normalized weights whose sum is strictly 1.0 (zero sudden visual snapping).
 */
export function stepBiomeBlendWeights(
  currentWeights: Readonly<BiomeBlendWeights>,
  targetBiomeId: BiomeId,
  deltaSec: number,
  fadeDurationSec: number = 1.2
): BiomeBlendWeights {
  const safeDt = Number.isFinite(deltaSec) && deltaSec > 0 ? deltaSec : 0;
  const safeFade = Number.isFinite(fadeDurationSec) && fadeDurationSec > 0.05 ? fadeDurationSec : 1.2;
  const maxStep = safeDt / safeFade;

  const next: BiomeBlendWeights = {
    starter_forest: currentWeights.starter_forest ?? 0,
    fire_volcanic: currentWeights.fire_volcanic ?? 0,
    water_coast: currentWeights.water_coast ?? 0,
    earth_highlands: currentWeights.earth_highlands ?? 0,
    air_sky: currentWeights.air_sky ?? 0,
    frost_glacier: currentWeights.frost_glacier ?? 0,
    storm_peaks: currentWeights.storm_peaks ?? 0,
    void_rift: currentWeights.void_rift ?? 0,
    crimson_ruins: currentWeights.crimson_ruins ?? 0,
  };

  if (maxStep <= 0) {
    return normalizeWeights(next, targetBiomeId);
  }

  for (const id of ALL_PARALLAX_BIOME_IDS) {
    const goal = id === targetBiomeId ? 1 : 0;
    const cur = next[id];
    if (cur < goal) {
      next[id] = Math.min(goal, cur + maxStep);
    } else if (cur > goal) {
      next[id] = Math.max(goal, cur - maxStep);
    }
  }

  return normalizeWeights(next, targetBiomeId);
}

function normalizeWeights(weights: BiomeBlendWeights, fallbackId: BiomeId): BiomeBlendWeights {
  let sum = 0;
  for (const id of ALL_PARALLAX_BIOME_IDS) {
    const clamped = Math.max(0, Number.isFinite(weights[id]) ? weights[id] : 0);
    weights[id] = clamped;
    sum += clamped;
  }

  if (sum <= 1e-6) {
    weights[fallbackId] = 1;
    return weights;
  }

  for (const id of ALL_PARALLAX_BIOME_IDS) {
    weights[id] = weights[id] / sum;
  }
  return weights;
}

/**
 * Computes how strongly sky parallax should darken as the player descends underground (0 = full sky, 1 = deep cave).
 */
export function computeUndergroundDarkenFactor(
  layer: WorldLayer,
  playerTileY: number,
  worldHeight: number
): number {
  const safeH = Math.max(100, Number.isFinite(worldHeight) ? worldHeight : 500);
  const ratio = clamp01((Number.isFinite(playerTileY) ? playerTileY : 0) / safeH);

  if (layer === 'sky') {
    return 0;
  }
  if (layer === 'surface') {
    // Begin gentle darkening only in lower surface transition (~0.24..0.34 of world height)
    return clamp01((ratio - 0.25) / 0.14) * 0.45;
  }
  if (layer === 'underground') {
    // Smoothly transition from 0.45 at top of underground to 0.96 near deep caverns
    return clamp01(0.45 + clamp01((ratio - 0.34) / 0.22) * 0.52);
  }
  // deep_caverns & lava_world are completely underground
  return 1;
}

/**
 * Formats the top 1–2 active parallax biome weights for DevTools telemetry.
 */
export function formatParallaxWeightsSummary(weights: Readonly<BiomeBlendWeights>): string {
  const sorted = ALL_PARALLAX_BIOME_IDS.map((id) => ({
    id,
    pct: Math.round((weights[id] ?? 0) * 100),
  }))
    .filter((entry) => entry.pct >= 5)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 2);

  if (sorted.length === 0) {
    return 'starter_forest %100';
  }
  return sorted.map((e) => `${e.id} %${e.pct}`).join(' + ');
}
