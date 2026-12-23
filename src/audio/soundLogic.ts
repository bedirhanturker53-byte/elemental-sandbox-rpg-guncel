import type { GameState } from '../core/EventBus';
import type { BiomeId, WeatherType, WorldEventId, WorldLayer } from '../data/types';

/**
 * Phase 8.3 — Pure Sound Logic Module (Phaser / DOM / AudioContext independent).
 * Handles channel gain calculation, music/ambient state resolution, and SFX throttling.
 */

export type SoundEffectId =
  | 'mine_hit'
  | 'block_break'
  | 'block_place'
  | 'pickup'
  | 'sword_swing'
  | 'bow_shot'
  | 'spell_cast'
  | 'hit_enemy'
  | 'player_hurt'
  | 'shield_block'
  | 'parry'
  | 'dash'
  | 'level_up'
  | 'craft'
  | 'boss_warning'
  | 'boss_defeated'
  | 'fish_bite'
  | 'ui_click'
  | 'electric_zap'
  | 'thunder_crack'
  | 'mech_click'
  | 'wire_pulse'
  | 'gem_socket'
  | 'forge_upgrade'
  | 'pickaxe_clink'
  | 'temple_unlock'
  | 'double_jump'
  | 'tinker_combine'
  | 'anvil_reforge'
  | 'grimoire_cast'
  | 'mount_summon'
  | 'pet_chime'
  | 'combo_finisher'
  | 'boomerang_throw'
  | 'yoyo_spin'
  | 'minion_summon'
  | 'event_horn'
  | 'meteor_impact'
  | 'turret_fire'
  | 'display_equip'
  | 'achievement_unlock'
  | 'thunder_distant'
  | 'water_splash';

export const ALL_SOUND_EFFECT_IDS: readonly SoundEffectId[] = Object.freeze([
  'mine_hit',
  'block_break',
  'block_place',
  'pickup',
  'sword_swing',
  'bow_shot',
  'spell_cast',
  'hit_enemy',
  'player_hurt',
  'shield_block',
  'parry',
  'dash',
  'level_up',
  'craft',
  'boss_warning',
  'boss_defeated',
  'fish_bite',
  'ui_click',
  'electric_zap',
  'thunder_crack',
  'mech_click',
  'wire_pulse',
  'gem_socket',
  'forge_upgrade',
  'pickaxe_clink',
  'temple_unlock',
  'double_jump',
  'tinker_combine',
  'anvil_reforge',
  'grimoire_cast',
  'mount_summon',
  'pet_chime',
  'combo_finisher',
  'boomerang_throw',
  'yoyo_spin',
  'minion_summon',
  'event_horn',
  'meteor_impact',
  'turret_fire',
  'display_equip',
  'achievement_unlock',
  'thunder_distant',
  'water_splash',
]);

export type MusicTrackId =
  | 'menu'
  | 'day_surface'
  | 'night'
  | 'underground'
  | 'boss'
  | 'event'
  | 'silent';

export type AmbientId =
  | 'forest'
  | 'ocean'
  | 'cave'
  | 'lava'
  | 'sky'
  | 'storm'
  | 'silent';

export type AudioEngineStatus = 'ready' | 'suspended' | 'muted' | 'unavailable';

export interface MusicResolveContext {
  readonly gameState: GameState;
  readonly isBossActive: boolean;
  readonly activeMajorEventId: WorldEventId | null;
  readonly hasV350Event?: boolean;
  readonly isNight: boolean;
  readonly layer: WorldLayer;
}

export interface AmbientResolveContext {
  readonly gameState: GameState;
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly activeMajorEventId: WorldEventId | null;
  readonly weatherType?: WeatherType;
}

export const DEFAULT_SFX_MIN_INTERVAL_MS = 50;

export const SFX_MIN_INTERVAL_MS: Readonly<Record<SoundEffectId, number>> = Object.freeze({
  mine_hit: 55,
  block_break: 50,
  block_place: 45,
  pickup: 45,
  sword_swing: 55,
  bow_shot: 55,
  spell_cast: 60,
  hit_enemy: 45,
  player_hurt: 80,
  shield_block: 60,
  parry: 80,
  dash: 80,
  level_up: 200,
  craft: 60,
  boss_warning: 250,
  boss_defeated: 250,
  fish_bite: 120,
  ui_click: 40,
  electric_zap: 55,
  thunder_crack: 140,
  mech_click: 45,
  wire_pulse: 70,
  gem_socket: 80,
  forge_upgrade: 110,
  pickaxe_clink: 180,
  temple_unlock: 260,
  double_jump: 90,
  tinker_combine: 120,
  anvil_reforge: 120,
  grimoire_cast: 70,
  mount_summon: 180,
  pet_chime: 140,
  combo_finisher: 120,
  boomerang_throw: 90,
  yoyo_spin: 120,
  minion_summon: 150,
  event_horn: 350,
  meteor_impact: 350,
  turret_fire: 85,
  display_equip: 75,
  achievement_unlock: 350,
  thunder_distant: 1800,
  water_splash: 120,
});

export const MUSIC_TRACK_LABELS: Readonly<Record<MusicTrackId, string>> = Object.freeze({
  menu: 'Ana Menü Teması',
  day_surface: 'Gündüz Yüzey',
  night: 'Gece Atmosferi',
  underground: 'Yeraltı & Mağara',
  boss: 'Boss Savaşı',
  event: 'Dünya Olayı',
  silent: 'Sessiz',
});

export const AMBIENT_TRACK_LABELS: Readonly<Record<AmbientId, string>> = Object.freeze({
  forest: 'Orman Esintisi',
  ocean: 'Okyanus Dalgası',
  cave: 'Mağara Yankısı',
  lava: 'Lav Uğultusu',
  sky: 'Gökyüzü Rüzgârı',
  storm: 'Elemental Fırtına',
  silent: 'Sessiz',
});

export const AUDIO_STATUS_LABELS: Readonly<Record<AudioEngineStatus, string>> = Object.freeze({
  ready: 'Hazır',
  suspended: 'Beklemede',
  muted: 'Sessiz',
  unavailable: 'Desteklenmiyor',
});

/** Clamps a volume scalar cleanly to [0, 1]. */
export function clampUnitVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

/**
 * Computes effective gain for a channel (`sfx` or `music`) taking master volume & mute flag into account.
 */
export function computeChannelGain(
  masterVolume: number,
  channelVolume: number,
  muted: boolean
): number {
  if (muted) {
    return 0;
  }
  const master = clampUnitVolume(masterVolume);
  const channel = clampUnitVolume(channelVolume);
  return Math.round(master * channel * 10000) / 10000;
}

/**
 * Resolves the active procedural music track with strict priority:
 * MENU > Boss > Active Major Event > Underground/Deep/Lava > Night > Day Surface.
 */
export function resolveMusicTrack(context: MusicResolveContext): MusicTrackId {
  if (context.gameState === 'MENU' || context.gameState === 'HARDCORE_DEATH') {
    return 'menu';
  }
  if (context.isBossActive) {
    return 'boss';
  }
  if (context.activeMajorEventId !== null || context.hasV350Event === true) {
    return 'event';
  }
  if (
    context.layer === 'underground' ||
    context.layer === 'deep_caverns' ||
    context.layer === 'lava_world'
  ) {
    return 'underground';
  }
  if (context.isNight) {
    return 'night';
  }
  return 'day_surface';
}

/**
 * Resolves the active biome/layer ambient bed track.
 */
export function resolveAmbientTrack(context: AmbientResolveContext): AmbientId {
  if (context.gameState === 'MENU' || context.gameState === 'HARDCORE_DEATH') {
    return 'silent';
  }
  if (
    context.activeMajorEventId === 'elemental_storm' ||
    context.activeMajorEventId === 'blizzard_event' ||
    context.activeMajorEventId === 'thunderstorm_event'
  ) {
    return 'storm';
  }
  const isSurfaceOrSky = context.layer === 'surface' || context.layer === 'sky';
  if (
    isSurfaceOrSky &&
    (context.weatherType === 'rain' ||
      context.weatherType === 'storm' ||
      context.weatherType === 'snowstorm')
  ) {
    return 'storm';
  }
  if (isSurfaceOrSky && context.weatherType === 'ashstorm') {
    return 'lava';
  }
  if (isSurfaceOrSky && context.weatherType === 'windy') {
    return 'sky';
  }
  if (context.layer === 'lava_world' || context.biomeId === 'fire_volcanic') {
    return 'lava';
  }
  if (context.biomeId === 'water_coast') {
    return 'ocean';
  }
  if (context.biomeId === 'storm_peaks') {
    return 'storm';
  }
  if (context.layer === 'sky' || context.biomeId === 'air_sky' || context.biomeId === 'frost_glacier') {
    if (context.biomeId === 'frost_glacier' && (context.layer === 'underground' || context.layer === 'deep_caverns')) {
      return 'cave';
    }
    return 'sky';
  }
  if (context.layer === 'underground' || context.layer === 'deep_caverns') {
    return 'cave';
  }
  return 'forest';
}

/**
 * Per-SFX throttle tracker preventing audio clipping when multiple identical events occur in the same frame.
 */
export class SfxThrottleTracker {
  private readonly lastPlayedMs = new Map<SoundEffectId, number>();

  public canPlay(
    sfxId: SoundEffectId,
    nowMs: number,
    minIntervalOverrideMs?: number
  ): boolean {
    const minInterval = minIntervalOverrideMs ?? SFX_MIN_INTERVAL_MS[sfxId] ?? DEFAULT_SFX_MIN_INTERVAL_MS;
    const prev = this.lastPlayedMs.get(sfxId);
    if (prev === undefined) {
      return true;
    }
    return nowMs - prev >= minInterval;
  }

  public tryConsume(
    sfxId: SoundEffectId,
    nowMs: number,
    minIntervalOverrideMs?: number
  ): boolean {
    if (!this.canPlay(sfxId, nowMs, minIntervalOverrideMs)) {
      return false;
    }
    this.lastPlayedMs.set(sfxId, nowMs);
    return true;
  }

  public reset(): void {
    this.lastPlayedMs.clear();
  }
}
