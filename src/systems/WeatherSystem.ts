import type { AppEventMap, TypedEventBus } from '../core/EventBus';
import type {
  BiomeId,
  WeatherSaveData,
  WeatherState,
  WeatherType,
  WorldEventId,
  WorldLayer,
} from '../data/types';
import {
  createWeatherState,
  DEFAULT_WEATHER_DURATION_GAME_MINUTES,
  normalizeWeatherSaveData,
  normalizeWeatherState,
  resolveBiomeWeatherEffect,
  resolveEffectiveWeather,
  rollNextWeather,
} from './weatherLogic';

/**
 * v1.7.0 + v3.9.0 — Dynamic Natural Weather System.
 * Tracks biome-appropriate natural weather duration on TIME_TICK, emits WEATHER_CHANGED,
 * and computes biome-adapted effective surface weather respecting underground suppression and major world events.
 */
export class WeatherSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private currentWeather: WeatherType = 'clear';
  private remainingGameMinutes: number = DEFAULT_WEATHER_DURATION_GAME_MINUTES;
  private lastTotalGameMinutes: number = -1;

  public constructor(bus: TypedEventBus<AppEventMap>) {
    this.bus = bus;
  }

  public reset(initialTotalGameMinutes: number = -1): void {
    this.currentWeather = 'clear';
    this.remainingGameMinutes = DEFAULT_WEATHER_DURATION_GAME_MINUTES;
    this.lastTotalGameMinutes =
      initialTotalGameMinutes >= 0 ? Math.floor(initialTotalGameMinutes) : -1;
  }

  public loadFromSave(
    saved: WeatherSaveData | undefined,
    currentTotalGameMinutes: number,
    savedWeatherState?: WeatherState
  ): void {
    if (savedWeatherState) {
      const state = normalizeWeatherState(savedWeatherState, saved);
      this.currentWeather = state.type;
      this.remainingGameMinutes = Math.max(1, state.remainingSec);
      this.lastTotalGameMinutes = Math.max(0, Math.floor(currentTotalGameMinutes));
      return;
    }
    const normalized = normalizeWeatherSaveData(saved);
    this.currentWeather = normalized.currentWeather;
    this.remainingGameMinutes = normalized.remainingGameMinutes;
    this.lastTotalGameMinutes = Math.max(0, Math.floor(currentTotalGameMinutes));
  }

  public getSaveData(): WeatherSaveData {
    return {
      currentWeather: this.currentWeather,
      remainingGameMinutes: Math.max(1, Math.round(this.remainingGameMinutes)),
    };
  }

  public getWeatherState(): WeatherState {
    return createWeatherState(
      this.currentWeather,
      Math.max(1, Math.round(this.remainingGameMinutes))
    );
  }

  public getNaturalWeather(): WeatherType {
    return this.currentWeather;
  }

  public getRemainingGameMinutes(): number {
    return this.remainingGameMinutes;
  }

  public getEffectiveWeather(
    activeMajorEventId: WorldEventId | null,
    layer: WorldLayer,
    biomeId?: BiomeId
  ): WeatherType {
    const resolved = resolveEffectiveWeather(this.currentWeather, activeMajorEventId, layer);
    if (!biomeId) {
      return resolved;
    }
    return resolveBiomeWeatherEffect(resolved, biomeId, layer);
  }

  public forceWeather(
    weather: WeatherType,
    durationGameMinutes: number = DEFAULT_WEATHER_DURATION_GAME_MINUTES
  ): void {
    const previous = this.currentWeather;
    this.currentWeather = weather;
    this.remainingGameMinutes = Math.max(30, Math.round(durationGameMinutes));
    this.bus.emit('WEATHER_CHANGED', {
      previousWeather: previous,
      currentWeather: this.currentWeather,
      remainingGameMinutes: this.remainingGameMinutes,
    });
  }

  public onTimeTick(
    totalGameMinutes: number,
    biomeId: BiomeId,
    randomFn: () => number = Math.random
  ): boolean {
    const safeMinutes = Math.max(0, Math.floor(totalGameMinutes));
    if (this.lastTotalGameMinutes < 0) {
      this.lastTotalGameMinutes = safeMinutes;
      return false;
    }

    const deltaMinutes = safeMinutes - this.lastTotalGameMinutes;
    this.lastTotalGameMinutes = safeMinutes;
    if (deltaMinutes <= 0) {
      return false;
    }

    this.remainingGameMinutes -= deltaMinutes;
    if (this.remainingGameMinutes > 0) {
      return false;
    }

    const previous = this.currentWeather;
    const rolled = rollNextWeather(biomeId, this.currentWeather, randomFn);
    this.currentWeather = rolled.weather;
    this.remainingGameMinutes = rolled.durationGameMinutes;

    if (previous !== this.currentWeather) {
      this.bus.emit('WEATHER_CHANGED', {
        previousWeather: previous,
        currentWeather: this.currentWeather,
        remainingGameMinutes: this.remainingGameMinutes,
      });
      return true;
    }

    return false;
  }
}
