import type {
  BiomeId,
  ElementId,
  WeatherSaveData,
  WeatherState,
  WeatherType,
  WorldEventId,
  WorldLayer,
} from '../data/types';

export const ALL_WEATHER_TYPES: readonly WeatherType[] = Object.freeze([
  'clear',
  'rain',
  'storm',
  'snowstorm',
  'ashstorm',
  'snow_drift',
  'ash_breeze',
  'windy',
]);

export const PRIMARY_WEATHER_TYPES: readonly WeatherType[] = Object.freeze([
  'clear',
  'rain',
  'storm',
  'snowstorm',
  'ashstorm',
]);

export const MIN_WEATHER_DURATION_GAME_MINUTES = 180;
export const MAX_WEATHER_DURATION_GAME_MINUTES = 420;
export const DEFAULT_WEATHER_DURATION_GAME_MINUTES = 240;

export const RAIN_STORM_FARMING_GROWTH_MULTIPLIER = 1.5;
export const RAIN_STORM_FISHING_RARE_BONUS = 0.2;
export const RAIN_STORM_WATER_LIGHTNING_SPELL_BONUS = 0.08;

export interface WeatherMeta {
  readonly id: WeatherType;
  readonly label: string;
  readonly icon: string;
  readonly accentHex: string;
}

export const WEATHER_METADATA: Readonly<Record<WeatherType, WeatherMeta>> = Object.freeze({
  clear: Object.freeze({
    id: 'clear',
    label: 'Açık',
    icon: '☀',
    accentHex: '#fde047',
  }),
  rain: Object.freeze({
    id: 'rain',
    label: 'Yağmur',
    icon: '🌧',
    accentHex: '#60a5fa',
  }),
  storm: Object.freeze({
    id: 'storm',
    label: 'Fırtına',
    icon: '⛈',
    accentHex: '#facc15',
  }),
  snowstorm: Object.freeze({
    id: 'snowstorm',
    label: 'Kar Fırtınası',
    icon: '❄',
    accentHex: '#bae6fd',
  }),
  ashstorm: Object.freeze({
    id: 'ashstorm',
    label: 'Kül Fırtınası',
    icon: '🌋',
    accentHex: '#fb923c',
  }),
  snow_drift: Object.freeze({
    id: 'snow_drift',
    label: 'Hafif Kar',
    icon: '❄',
    accentHex: '#bae6fd',
  }),
  ash_breeze: Object.freeze({
    id: 'ash_breeze',
    label: 'Kül Esintisi',
    icon: '🌋',
    accentHex: '#fb923c',
  }),
  windy: Object.freeze({
    id: 'windy',
    label: 'Rüzgârlı',
    icon: '💨',
    accentHex: '#a5f3fc',
  }),
});

export interface WeatherRollResult {
  readonly weather: WeatherType;
  readonly durationGameMinutes: number;
}

interface WeightedWeatherOption {
  readonly weather: WeatherType;
  readonly weight: number;
}

const BIOME_WEATHER_TABLES: Readonly<Record<BiomeId, readonly WeightedWeatherOption[]>> =
  Object.freeze({
    starter_forest: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 52 },
      { weather: 'rain', weight: 30 },
      { weather: 'windy', weight: 18 },
    ]),
    water_coast: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 46 },
      { weather: 'rain', weight: 34 },
      { weather: 'windy', weight: 20 },
    ]),
    earth_highlands: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 50 },
      { weather: 'rain', weight: 26 },
      { weather: 'windy', weight: 24 },
    ]),
    fire_volcanic: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 52 },
      { weather: 'ash_breeze', weight: 48 },
    ]),
    air_sky: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 48 },
      { weather: 'windy', weight: 52 },
    ]),
    frost_glacier: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 44 },
      { weather: 'snow_drift', weight: 56 },
    ]),
    storm_peaks: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'windy', weight: 45 },
      { weather: 'rain', weight: 35 },
      { weather: 'clear', weight: 20 },
    ]),
    void_rift: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 45 },
      { weather: 'windy', weight: 35 },
      { weather: 'storm', weight: 20 },
    ]),
    crimson_ruins: Object.freeze<readonly WeightedWeatherOption[]>([
      { weather: 'clear', weight: 48 },
      { weather: 'ash_breeze', weight: 36 },
      { weather: 'windy', weight: 16 },
    ]),
  });

export function isWeatherType(value: unknown): value is WeatherType {
  return (
    value === 'clear' ||
    value === 'rain' ||
    value === 'storm' ||
    value === 'snowstorm' ||
    value === 'ashstorm' ||
    value === 'snow_drift' ||
    value === 'ash_breeze' ||
    value === 'windy'
  );
}

/**
 * Picks the next natural biome-appropriate weather and duration in [180, 420] game minutes.
 * Gently biases away from repeating the exact same non-clear weather twice in a row.
 */
export function rollNextWeather(
  biomeId: BiomeId,
  currentWeather: WeatherType,
  randomFn: () => number = Math.random
): WeatherRollResult {
  const table = BIOME_WEATHER_TABLES[biomeId] ?? BIOME_WEATHER_TABLES.starter_forest;
  const adjusted = table.map((opt) => ({
    weather: opt.weather,
    weight:
      opt.weather === currentWeather && table.length > 1
        ? Math.max(8, Math.round(opt.weight * 0.55))
        : opt.weight,
  }));

  let totalWeight = 0;
  for (const item of adjusted) {
    totalWeight += item.weight;
  }

  const r1 = Math.max(0, Math.min(0.999999, randomFn()));
  let cursor = r1 * totalWeight;
  let chosen: WeatherType = adjusted[0].weather;
  for (const item of adjusted) {
    cursor -= item.weight;
    if (cursor <= 0) {
      chosen = item.weather;
      break;
    }
  }

  const r2 = Math.max(0, Math.min(0.999999, randomFn()));
  const span = MAX_WEATHER_DURATION_GAME_MINUTES - MIN_WEATHER_DURATION_GAME_MINUTES;
  const durationGameMinutes = MIN_WEATHER_DURATION_GAME_MINUTES + Math.round(r2 * span);

  return {
    weather: chosen,
    durationGameMinutes,
  };
}

/**
 * Resolves the effective visible weather for rendering, particles, farming, and audio:
 * - Underground / Deep Caverns / Lava World always suppress surface weather -> 'clear'.
 * - Active major world events (`blizzard_event`, `elemental_storm`) temporarily override
 *   natural weather without modifying the underlying natural weather state.
 */
export function resolveEffectiveWeather(
  naturalWeather: WeatherType,
  activeMajorEventId: WorldEventId | null,
  layer: WorldLayer
): WeatherType {
  if (layer === 'underground' || layer === 'deep_caverns' || layer === 'lava_world') {
    return 'clear';
  }
  if (activeMajorEventId === 'blizzard_event') {
    return 'snow_drift';
  }
  if (activeMajorEventId === 'elemental_storm' || activeMajorEventId === 'thunderstorm_event') {
    return 'rain';
  }
  return naturalWeather;
}

/**
 * v3.9.0 Biome-adaptive weather visual/effect resolution:
 * - Deep underground layers suppress weather particles ('clear').
 * - When global precipitation (`rain` or `storm`) is active:
 *   - `frost_glacier` adapts to `snowstorm` (Kar Fırtınası)
 *   - `fire_volcanic` adapts to `ashstorm` (Kül Fırtınası)
 *   - Forest / Coast / Highlands / Sky / Storm Peaks keep `rain` or `storm`
 * - Explicit `snowstorm` or `ashstorm` preserve their effect on surface/sky layers.
 */
export function resolveBiomeWeatherEffect(
  weather: WeatherType,
  biome: BiomeId,
  layer: WorldLayer = 'surface'
): WeatherType {
  if (layer === 'underground' || layer === 'deep_caverns' || layer === 'lava_world') {
    return 'clear';
  }
  if (weather === 'clear') {
    return 'clear';
  }
  if (weather === 'rain' || weather === 'storm') {
    if (biome === 'frost_glacier') {
      return 'snowstorm';
    }
    if (biome === 'fire_volcanic') {
      return 'ashstorm';
    }
    return weather;
  }
  if (weather === 'snow_drift' && biome === 'fire_volcanic') {
    return 'ashstorm';
  }
  if (weather === 'ash_breeze' && biome === 'frost_glacier') {
    return 'snowstorm';
  }
  return weather;
}

/**
 * Returns true when precipitation / storm gameplay bonuses apply (Rain, Storm, Snowstorm, Ashstorm).
 */
export function isPrecipitationOrStormWeather(weather: WeatherType): boolean {
  return (
    weather === 'rain' ||
    weather === 'storm' ||
    weather === 'snowstorm' ||
    weather === 'ashstorm'
  );
}

/**
 * v3.9.0: During Rain / Storm, crop growth speed increases to 1.5x.
 */
export function getWeatherFarmingGrowthMultiplier(weather: WeatherType): number {
  return isPrecipitationOrStormWeather(weather) ? RAIN_STORM_FARMING_GROWTH_MULTIPLIER : 1;
}

/**
 * v3.9.0: During Rain / Storm, rare fish & loot crate fishing chance increases by +20%.
 */
export function getWeatherFishingRareBonus(weather: WeatherType): number {
  return isPrecipitationOrStormWeather(weather) ? RAIN_STORM_FISHING_RARE_BONUS : 0;
}

/**
 * v3.9.0: During Rain / Storm, Water and Lightning spells deal +8% bonus damage.
 */
export function getWeatherElementSpellBonus(
  weather: WeatherType,
  element: ElementId
): number {
  if (!isPrecipitationOrStormWeather(weather)) {
    return 0;
  }
  if (element === 'water' || element === 'lightning') {
    return RAIN_STORM_WATER_LIGHTNING_SPELL_BONUS;
  }
  return 0;
}

export function getDefaultWeatherIntensity(weather: WeatherType): number {
  switch (weather) {
    case 'clear':
      return 0;
    case 'storm':
      return 1;
    case 'snowstorm':
    case 'ashstorm':
      return 0.85;
    case 'rain':
      return 0.7;
    case 'windy':
    case 'snow_drift':
    case 'ash_breeze':
      return 0.5;
  }
}

export function createWeatherState(
  type: WeatherType = 'clear',
  remainingSec: number = DEFAULT_WEATHER_DURATION_GAME_MINUTES,
  intensity?: number
): WeatherState {
  const safeSec = Number.isFinite(remainingSec) ? Math.max(0, Math.round(remainingSec)) : DEFAULT_WEATHER_DURATION_GAME_MINUTES;
  const rawIntensity = intensity ?? getDefaultWeatherIntensity(type);
  const safeIntensity = Number.isFinite(rawIntensity)
    ? Math.max(0, Math.min(1, Number(rawIntensity.toFixed(2))))
    : getDefaultWeatherIntensity(type);
  return {
    type,
    remainingSec: safeSec,
    intensity: type === 'clear' ? 0 : safeIntensity,
  };
}

export function normalizeWeatherState(
  raw: unknown,
  fallbackSave?: WeatherSaveData
): WeatherState {
  if (typeof raw === 'object' && raw !== null) {
    const rec = raw as Record<string, unknown>;
    const type: WeatherType = isWeatherType(rec.type) ? rec.type : 'clear';
    const remainingSec =
      typeof rec.remainingSec === 'number' && Number.isFinite(rec.remainingSec)
        ? Math.max(0, Math.min(3600, Math.round(rec.remainingSec)))
        : DEFAULT_WEATHER_DURATION_GAME_MINUTES;
    const intensity =
      typeof rec.intensity === 'number' && Number.isFinite(rec.intensity)
        ? Math.max(0, Math.min(1, rec.intensity))
        : getDefaultWeatherIntensity(type);
    return createWeatherState(type, remainingSec, intensity);
  }
  if (fallbackSave) {
    return createWeatherState(
      fallbackSave.currentWeather,
      fallbackSave.remainingGameMinutes
    );
  }
  return createWeatherState('clear', DEFAULT_WEATHER_DURATION_GAME_MINUTES, 0);
}

/**
 * Checks whether a tile (e.g. a planted crop) has clear sky exposure straight above it
 * (no solid roof/ceiling block between tileY - 1 and y = 0).
 */
export function isTileExposedToSky(
  tileX: number,
  tileY: number,
  isSolidAt: (x: number, y: number) => boolean
): boolean {
  const safeY = Math.floor(tileY);
  if (safeY <= 0) {
    return true;
  }
  for (let y = safeY - 1; y >= 0; y -= 1) {
    if (isSolidAt(tileX, y)) {
      return false;
    }
  }
  return true;
}

/**
 * Sanitizes saved weather state for backward compatibility with pre-v1.7.0 saves.
 */
export function normalizeWeatherSaveData(raw: unknown): WeatherSaveData {
  if (typeof raw !== 'object' || raw === null) {
    return {
      currentWeather: 'clear',
      remainingGameMinutes: DEFAULT_WEATHER_DURATION_GAME_MINUTES,
    };
  }
  const rec = raw as Record<string, unknown>;
  const currentWeather: WeatherType = isWeatherType(rec.currentWeather)
    ? rec.currentWeather
    : 'clear';
  const rawMinutes =
    typeof rec.remainingGameMinutes === 'number' && Number.isFinite(rec.remainingGameMinutes)
      ? Math.round(rec.remainingGameMinutes)
      : DEFAULT_WEATHER_DURATION_GAME_MINUTES;

  return {
    currentWeather,
    remainingGameMinutes: Math.max(
      1,
      Math.min(MAX_WEATHER_DURATION_GAME_MINUTES, rawMinutes)
    ),
  };
}
