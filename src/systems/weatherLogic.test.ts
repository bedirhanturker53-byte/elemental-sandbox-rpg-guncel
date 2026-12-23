import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWeatherState,
  getWeatherElementSpellBonus,
  getWeatherFarmingGrowthMultiplier,
  getWeatherFishingRareBonus,
  isTileExposedToSky,
  MAX_WEATHER_DURATION_GAME_MINUTES,
  MIN_WEATHER_DURATION_GAME_MINUTES,
  normalizeWeatherSaveData,
  normalizeWeatherState,
  resolveBiomeWeatherEffect,
  resolveEffectiveWeather,
  rollNextWeather,
  WEATHER_METADATA,
} from './weatherLogic';
import { WeatherSystem } from './WeatherSystem';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { resolveAmbientTrack } from '../audio/soundLogic';

test('rollNextWeather respects biome tables and duration bounds [180, 420]', () => {
  const frostSnow = rollNextWeather('frost_glacier', 'clear', () => 0.9);
  assert.equal(frostSnow.weather, 'snow_drift');
  assert.ok(
    frostSnow.durationGameMinutes >= MIN_WEATHER_DURATION_GAME_MINUTES &&
      frostSnow.durationGameMinutes <= MAX_WEATHER_DURATION_GAME_MINUTES
  );

  const volcanicAsh = rollNextWeather('fire_volcanic', 'clear', () => 0.9);
  assert.equal(volcanicAsh.weather, 'ash_breeze');

  const airWind = rollNextWeather('air_sky', 'clear', () => 0.9);
  assert.equal(airWind.weather, 'windy');

  const coastRain = rollNextWeather('water_coast', 'clear', () => 0.55);
  assert.equal(coastRain.weather, 'rain');

  const forestClear = rollNextWeather('starter_forest', 'rain', () => 0.1);
  assert.equal(forestClear.weather, 'clear');
});

test('resolveEffectiveWeather suppresses underground weather and applies major world event overrides', () => {
  assert.equal(resolveEffectiveWeather('rain', null, 'underground'), 'clear');
  assert.equal(resolveEffectiveWeather('snow_drift', null, 'deep_caverns'), 'clear');
  assert.equal(resolveEffectiveWeather('ash_breeze', null, 'lava_world'), 'clear');

  assert.equal(resolveEffectiveWeather('clear', 'blizzard_event', 'surface'), 'snow_drift');
  assert.equal(resolveEffectiveWeather('clear', 'thunderstorm_event', 'surface'), 'rain');
  assert.equal(resolveEffectiveWeather('clear', 'thunderstorm_event', 'sky'), 'rain');
  assert.equal(resolveEffectiveWeather('clear', 'elemental_storm', 'surface'), 'rain');
  assert.equal(resolveEffectiveWeather('rain', null, 'surface'), 'rain');
  assert.equal(resolveEffectiveWeather('windy', null, 'sky'), 'windy');
});

test('WeatherSystem ticks on totalGameMinutes and emits WEATHER_CHANGED on transitions', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const events: string[] = [];
  bus.on('WEATHER_CHANGED', (payload) => {
    events.push(`${payload.previousWeather}->${payload.currentWeather}`);
  });

  const ws = new WeatherSystem(bus);
  ws.reset(100);
  assert.equal(ws.getNaturalWeather(), 'clear');

  // Tick partway without expiring
  assert.equal(ws.onTimeTick(200, 'starter_forest', () => 0.7), false);
  assert.equal(ws.getNaturalWeather(), 'clear');

  // Tick past remaining duration to trigger roll into rain
  assert.equal(ws.onTimeTick(400, 'starter_forest', () => 0.7), true);
  assert.equal(ws.getNaturalWeather(), 'rain');
  assert.deepEqual(events, ['clear->rain']);

  // Regression: default reset() followed by forceWeather + first game clock tick (e.g. 660m) must NOT prematurely expire weather
  ws.reset();
  ws.forceWeather('rain', 240);
  assert.equal(ws.onTimeTick(660, 'starter_forest', () => 0.99), false);
  assert.equal(ws.getNaturalWeather(), 'rain');
  assert.equal(ws.onTimeTick(665, 'starter_forest', () => 0.99), false);
  assert.equal(ws.getNaturalWeather(), 'rain');
});

test('isTileExposedToSky detects roofed vs open-sky crops accurately', () => {
  assert.equal(
    isTileExposedToSky(10, 50, (_x, _y) => false),
    true
  );
  assert.equal(
    isTileExposedToSky(10, 50, (_x, y) => y === 45),
    false
  );
});

test('normalizeWeatherSaveData sanitizes missing/corrupt legacy save payloads safely', () => {
  const fromUndefined = normalizeWeatherSaveData(undefined);
  assert.equal(fromUndefined.currentWeather, 'clear');
  assert.ok(fromUndefined.remainingGameMinutes >= 1);

  const fromValid = normalizeWeatherSaveData({
    currentWeather: 'snow_drift',
    remainingGameMinutes: 215,
  });
  assert.equal(fromValid.currentWeather, 'snow_drift');
  assert.equal(fromValid.remainingGameMinutes, 215);
  assert.equal(WEATHER_METADATA.rain.label, 'Yağmur');
});

test('resolveAmbientTrack routes rain and windy weather into ambient soundscape on surface', () => {
  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: null,
      weatherType: 'rain',
    }),
    'storm'
  );
  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'surface',
      activeMajorEventId: null,
      weatherType: 'windy',
    }),
    'sky'
  );
  assert.equal(
    resolveAmbientTrack({
      gameState: 'PLAYING',
      biomeId: 'starter_forest',
      layer: 'underground',
      activeMajorEventId: null,
      weatherType: 'rain',
    }),
    'cave'
  );
});

test('v3.9.0 resolveBiomeWeatherEffect adapts rain/storm per biome, suppresses underground, and computes exact gameplay bonuses', () => {
  // Biome-adaptive mapping
  assert.equal(resolveBiomeWeatherEffect('rain', 'starter_forest', 'surface'), 'rain');
  assert.equal(resolveBiomeWeatherEffect('storm', 'water_coast', 'surface'), 'storm');
  assert.equal(resolveBiomeWeatherEffect('rain', 'frost_glacier', 'surface'), 'snowstorm');
  assert.equal(resolveBiomeWeatherEffect('storm', 'frost_glacier', 'surface'), 'snowstorm');
  assert.equal(resolveBiomeWeatherEffect('rain', 'fire_volcanic', 'surface'), 'ashstorm');
  assert.equal(resolveBiomeWeatherEffect('storm', 'fire_volcanic', 'surface'), 'ashstorm');
  assert.equal(resolveBiomeWeatherEffect('storm', 'starter_forest', 'underground'), 'clear');
  assert.equal(resolveBiomeWeatherEffect('storm', 'frost_glacier', 'deep_caverns'), 'clear');

  // Gameplay bonuses during Rain / Storm
  assert.equal(getWeatherFarmingGrowthMultiplier('clear'), 1);
  assert.equal(getWeatherFarmingGrowthMultiplier('rain'), 1.5);
  assert.equal(getWeatherFarmingGrowthMultiplier('storm'), 1.5);
  assert.equal(getWeatherFishingRareBonus('clear'), 0);
  assert.equal(getWeatherFishingRareBonus('rain'), 0.2);
  assert.equal(getWeatherFishingRareBonus('storm'), 0.2);
  assert.equal(getWeatherElementSpellBonus('clear', 'water'), 0);
  assert.equal(getWeatherElementSpellBonus('rain', 'water'), 0.08);
  assert.equal(getWeatherElementSpellBonus('storm', 'lightning'), 0.08);
  assert.equal(getWeatherElementSpellBonus('storm', 'fire'), 0);

  // WeatherState normalization & WeatherSystem persistence
  const stormState = createWeatherState('storm', 300, 0.95);
  assert.equal(stormState.type, 'storm');
  assert.equal(stormState.remainingSec, 300);
  assert.equal(stormState.intensity, 0.95);

  const restored = normalizeWeatherState({ type: 'snowstorm', remainingSec: 180, intensity: 0.8 });
  assert.equal(restored.type, 'snowstorm');
  assert.equal(restored.remainingSec, 180);
  assert.equal(WEATHER_METADATA.storm.label, 'Fırtına');
  assert.equal(WEATHER_METADATA.snowstorm.label, 'Kar Fırtınası');
  assert.equal(WEATHER_METADATA.ashstorm.label, 'Kül Fırtınası');
});
