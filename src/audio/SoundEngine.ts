import { ErrorLogger } from '../core/ErrorLogger';
import { eventBus, type AppEventMap, type TypedEventBus } from '../core/EventBus';
import { settingsManager, type SettingsManager } from '../core/SettingsManager';
import {
  computeChannelGain,
  resolveAmbientTrack,
  resolveMusicTrack,
  SfxThrottleTracker,
  type AmbientId,
  type AmbientResolveContext,
  type AudioEngineStatus,
  type MusicResolveContext,
  type MusicTrackId,
  type SoundEffectId,
} from './soundLogic';

type BrowserAudioContextCtor = new () => AudioContext;

interface WindowWithWebkitAudio extends Window {
  readonly webkitAudioContext?: BrowserAudioContextCtor;
}

const MUSIC_STEP_INTERVAL_MS = 640;

const MUSIC_PATTERNS: Readonly<Record<Exclude<MusicTrackId, 'silent'>, readonly number[]>> =
  Object.freeze({
    // Soft Dorian / Pentatonic frequencies (Hz)
    menu: [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 246.94],
    day_surface: [261.63, 293.66, 329.63, 392, 440, 392, 329.63, 293.66],
    night: [196, 233.08, 293.66, 349.23, 293.66, 233.08, 220, 196],
    underground: [146.83, 174.61, 220, 196, 164.81, 146.83, 130.81, 164.81],
    boss: [146.83, 155.56, 220, 207.65, 146.83, 233.08, 220, 174.61],
    event: [196, 220, 261.63, 311.13, 293.66, 261.63, 220, 196],
  });

const AMBIENT_BASE_FREQ: Readonly<Record<Exclude<AmbientId, 'silent'>, number>> = Object.freeze({
  forest: 420,
  ocean: 240,
  cave: 165,
  lava: 95,
  sky: 560,
  storm: 310,
});

function getBrowserAudioContextCtor(): BrowserAudioContextCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as WindowWithWebkitAudio;
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Phase 8.3 — Standalone Web Audio API Procedural Sound Engine.
 *
 * Completely independent from Phaser's sound manager (PhaserHost keeps `audio: { noAudio: true }`).
 * - Lazy-initializes AudioContext on first user gesture (zero autoplay warnings).
 * - Safe silent no-op in Node.js test environments.
 * - StrictMode-safe attach() / destroy() lifecycle with zero leaked listeners or timers.
 * - Never spawns a second requestAnimationFrame; music/ambient ticks use a single low-CPU interval.
 */
export class SoundEngine {
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly settings: SettingsManager;
  private readonly throttle = new SfxThrottleTracker();

  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGainNode: GainNode | null = null;
  private sfxGainNode: GainNode | null = null;
  private musicGainNode: GainNode | null = null;

  private activeMusicTrack: MusicTrackId = 'menu';
  private activeAmbientTrack: AmbientId = 'silent';
  private musicStepIndex = 0;

  private attached = false;
  private gestureListenersBound = false;
  private musicIntervalId: number | null = null;
  private unsubscribers: Array<() => void> = [];
  private gestureHandler: (() => void) | null = null;

  constructor(bus: TypedEventBus<AppEventMap> = eventBus, settings: SettingsManager = settingsManager) {
    this.bus = bus;
    this.settings = settings;
  }

  public isSupported(): boolean {
    return getBrowserAudioContextCtor() !== null;
  }

  public getActiveMusicTrack(): MusicTrackId {
    return this.activeMusicTrack;
  }

  public getActiveAmbientTrack(): AmbientId {
    return this.activeAmbientTrack;
  }

  public getStatus(): AudioEngineStatus {
    if (!this.isSupported()) {
      return 'unavailable';
    }
    const current = this.settings.getSettings();
    if (current.muted || current.audio.master <= 0.0001) {
      return 'muted';
    }
    if (!this.ctx || this.ctx.state !== 'running') {
      return 'suspended';
    }
    return 'ready';
  }

  public attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;

    this.bindGestureUnlock();
    this.bindEventBusSubscriptions();
    this.startMusicLoop();
    this.syncGainNodes();
  }

  public destroy(): void {
    this.attached = false;

    if (this.musicIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicIntervalId);
      this.musicIntervalId = null;
    }

    this.unbindGestureUnlock();

    for (const off of this.unsubscribers) {
      off();
    }
    this.unsubscribers = [];
    this.throttle.reset();

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      this.noiseBuffer = null;
      this.masterGainNode = null;
      this.sfxGainNode = null;
      this.musicGainNode = null;
      if (ctxToClose.state !== 'closed') {
        void ctxToClose.close().catch((err: unknown) => {
          ErrorLogger.capture('SoundEngine.closeContext', err);
        });
      }
    }
  }

  /**
   * Lazily unlocks/resumes AudioContext upon an explicit user interaction.
   * Safe to call in Node.js or when already unlocked.
   */
  public unlockFromUserGesture(): boolean {
    const Ctor = getBrowserAudioContextCtor();
    if (!Ctor) {
      return false;
    }

    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = new Ctor();
        this.ctx = ctx;

        const master = ctx.createGain();
        const sfx = ctx.createGain();
        const music = ctx.createGain();

        sfx.connect(master);
        music.connect(master);
        master.connect(ctx.destination);

        this.masterGainNode = master;
        this.sfxGainNode = sfx;
        this.musicGainNode = music;
        this.noiseBuffer = this.createNoiseBuffer(ctx);
        this.syncGainNodes();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch((err: unknown) => {
          ErrorLogger.capture('SoundEngine.resumeContext', err);
        });
      }

      return this.ctx.state !== 'closed';
    } catch (err: unknown) {
      ErrorLogger.capture('SoundEngine.unlockFromUserGesture', err);
      return false;
    }
  }

  /** Updates active music & ambient state from GameScene context. */
  public updateContext(
    musicCtx: MusicResolveContext,
    ambientCtx: AmbientResolveContext
  ): void {
    const nextMusic = resolveMusicTrack(musicCtx);
    const nextAmbient = resolveAmbientTrack(ambientCtx);
    if (nextMusic !== this.activeMusicTrack) {
      this.activeMusicTrack = nextMusic;
      this.musicStepIndex = 0;
    }
    if (nextAmbient !== this.activeAmbientTrack) {
      this.activeAmbientTrack = nextAmbient;
    }
  }

  /**
   * Plays a procedural Web Audio sound effect.
   * Returns true if synthesized, false if muted, throttled, suspended, or unavailable.
   */
  public playSfx(
    sfxId: SoundEffectId,
    options?: { readonly bypassThrottle?: boolean; readonly fromUserGesture?: boolean }
  ): boolean {
    if (!this.isSupported()) {
      return false;
    }

    if (options?.fromUserGesture) {
      this.unlockFromUserGesture();
    }

    const currentSettings = this.settings.getSettings();
    const sfxEffectiveGain = computeChannelGain(
      currentSettings.audio.master,
      currentSettings.audio.sfx,
      currentSettings.muted
    );
    if (sfxEffectiveGain <= 0.0001) {
      return false;
    }

    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGainNode) {
      return false;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!options?.bypassThrottle && !this.throttle.tryConsume(sfxId, nowMs)) {
      return false;
    }

    this.syncGainNodes();

    try {
      this.synthesizeSfx(this.ctx, this.sfxGainNode, sfxId);
      return true;
    } catch (err: unknown) {
      ErrorLogger.capture(`SoundEngine.playSfx.${sfxId}`, err);
      return false;
    }
  }

  private bindGestureUnlock(): void {
    if (this.gestureListenersBound || typeof window === 'undefined') {
      return;
    }
    this.gestureHandler = () => {
      this.unlockFromUserGesture();
    };
    window.addEventListener('pointerdown', this.gestureHandler, { passive: true });
    window.addEventListener('touchstart', this.gestureHandler, { passive: true });
    window.addEventListener('keydown', this.gestureHandler, { passive: true });
    this.gestureListenersBound = true;
  }

  private unbindGestureUnlock(): void {
    if (!this.gestureListenersBound || !this.gestureHandler || typeof window === 'undefined') {
      return;
    }
    window.removeEventListener('pointerdown', this.gestureHandler);
    window.removeEventListener('touchstart', this.gestureHandler);
    window.removeEventListener('keydown', this.gestureHandler);
    this.gestureHandler = null;
    this.gestureListenersBound = false;
  }

  private bindEventBusSubscriptions(): void {
    this.unsubscribers = [
      this.bus.on('settings:changed', () => {
        this.syncGainNodes();
      }),
      this.bus.on('BLOCK_MINED', () => {
        this.playSfx('block_break');
      }),
      this.bus.on('BLOCK_CHANGED', ({ newId, oldId }) => {
        if (newId !== 0 && newId !== oldId) {
          this.playSfx('block_place');
        }
      }),
      this.bus.on('ITEM_COLLECTED', () => {
        this.playSfx('pickup');
      }),
      this.bus.on('ITEM_CRAFTED', () => {
        this.playSfx('craft');
      }),
      this.bus.on('PLAYER_LEVEL_UP', () => {
        this.playSfx('level_up', { bypassThrottle: true });
      }),
      this.bus.on('BOSS_SUMMONED', () => {
        this.playSfx('boss_warning', { bypassThrottle: true });
      }),
      this.bus.on('BOSS_DEFEATED', () => {
        this.playSfx('boss_defeated', { bypassThrottle: true });
      }),
      this.bus.on('EVENT_STARTED', () => {
        this.playSfx('boss_warning');
      }),
      this.bus.on('FISH_CAUGHT', () => {
        this.playSfx('pickup');
      }),
      this.bus.on('QUEST_COMPLETED', () => {
        this.playSfx('level_up');
      }),
    ];
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined' || this.musicIntervalId !== null) {
      return;
    }
    this.musicIntervalId = window.setInterval(() => {
      this.tickProceduralMusicAndAmbient();
    }, MUSIC_STEP_INTERVAL_MS);
  }

  private syncGainNodes(): void {
    if (!this.ctx || this.ctx.state === 'closed' || !this.masterGainNode || !this.sfxGainNode || !this.musicGainNode) {
      return;
    }
    const { audio, muted } = this.settings.getSettings();
    const now = this.ctx.currentTime;
    const masterVal = muted ? 0 : Math.min(1, Math.max(0, audio.master));
    const sfxVal = Math.min(1, Math.max(0, audio.sfx));
    const musicVal = Math.min(1, Math.max(0, audio.music));

    this.masterGainNode.gain.setTargetAtTime(masterVal, now, 0.02);
    this.sfxGainNode.gain.setTargetAtTime(sfxVal, now, 0.02);
    this.musicGainNode.gain.setTargetAtTime(musicVal, now, 0.04);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    // Deterministic pseudo-white noise for zero external assets
    let seed = 0x9e3779b9;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      channel[i] = (seed / 0xffffffff) * 2 - 1;
    }
    return buffer;
  }

  private tickProceduralMusicAndAmbient(): void {
    if (!this.attached || typeof document === 'undefined' || document.hidden) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running' || !this.musicGainNode) {
      return;
    }

    const currentSettings = this.settings.getSettings();
    const effectiveMusicGain = computeChannelGain(
      currentSettings.audio.master,
      currentSettings.audio.music,
      currentSettings.muted
    );
    if (effectiveMusicGain <= 0.001) {
      return;
    }

    const t = this.ctx.currentTime;
    const step = this.musicStepIndex;
    this.musicStepIndex = (this.musicStepIndex + 1) % 16;

    // 1. Soft procedural music note/chord step
    if (this.activeMusicTrack !== 'silent') {
      const pattern = MUSIC_PATTERNS[this.activeMusicTrack];
      const freq = pattern[step % pattern.length];
      const isBossOrEvent =
        this.activeMusicTrack === 'boss' || this.activeMusicTrack === 'event';
      const wave: OscillatorType =
        this.activeMusicTrack === 'boss'
          ? 'sawtooth'
          : this.activeMusicTrack === 'underground'
            ? 'triangle'
            : 'sine';

      this.playTone(this.ctx, this.musicGainNode, {
        type: wave,
        startFreq: freq,
        endFreq: freq,
        durationSec: isBossOrEvent ? 0.32 : 0.56,
        attackSec: 0.04,
        peakGain: isBossOrEvent ? 0.045 : 0.055,
        filterFreq: isBossOrEvent ? 900 : 1200,
        startTime: t,
      });

      // Soft bass root every 4th beat
      if (step % 4 === 0) {
        this.playTone(this.ctx, this.musicGainNode, {
          type: 'triangle',
          startFreq: freq * 0.5,
          endFreq: freq * 0.5,
          durationSec: 0.72,
          attackSec: 0.06,
          peakGain: 0.04,
          filterFreq: 420,
          startTime: t,
        });
      }
    }

    // 2. Gentle ambient bed shimmer every 4 steps
    if (this.activeAmbientTrack !== 'silent' && step % 4 === 2) {
      const centerFreq = AMBIENT_BASE_FREQ[this.activeAmbientTrack];
      this.playNoiseBurst(this.ctx, this.musicGainNode, {
        durationSec: 0.32,
        filterType: 'bandpass',
        filterFreq: centerFreq,
        q: this.activeAmbientTrack === 'lava' ? 1.2 : 2.8,
        peakGain: this.activeAmbientTrack === 'storm' ? 0.045 : 0.024,
        startTime: t,
      });
    }
  }

  private synthesizeSfx(ctx: AudioContext, dest: AudioNode, sfxId: SoundEffectId): void {
    const t = ctx.currentTime;

    switch (sfxId) {
      case 'mine_hit':
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 210,
          endFreq: 110,
          durationSec: 0.065,
          attackSec: 0.004,
          peakGain: 0.16,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.045,
          filterType: 'bandpass',
          filterFreq: 1100,
          q: 1.5,
          peakGain: 0.11,
          startTime: t,
        });
        return;

      case 'block_break':
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.11,
          filterType: 'lowpass',
          filterFreq: 1400,
          q: 0.8,
          peakGain: 0.18,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 185,
          endFreq: 72,
          durationSec: 0.1,
          attackSec: 0.005,
          peakGain: 0.14,
          filterFreq: 900,
          startTime: t,
        });
        return;

      case 'block_place':
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 140,
          endFreq: 245,
          durationSec: 0.075,
          attackSec: 0.004,
          peakGain: 0.16,
          startTime: t,
        });
        return;

      case 'pickup':
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 520,
          endFreq: 780,
          durationSec: 0.08,
          attackSec: 0.005,
          peakGain: 0.15,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 780,
          endFreq: 1046,
          durationSec: 0.09,
          attackSec: 0.005,
          peakGain: 0.13,
          startTime: t + 0.045,
        });
        return;

      case 'sword_swing':
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.12,
          filterType: 'bandpass',
          filterFreq: 1650,
          q: 1.8,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 420,
          endFreq: 170,
          durationSec: 0.095,
          attackSec: 0.005,
          peakGain: 0.11,
          startTime: t,
        });
        return;

      case 'bow_shot':
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 310,
          endFreq: 690,
          durationSec: 0.09,
          attackSec: 0.004,
          peakGain: 0.15,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.06,
          filterType: 'highpass',
          filterFreq: 2200,
          q: 1.2,
          peakGain: 0.09,
          startTime: t,
        });
        return;

      case 'spell_cast':
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 330,
          endFreq: 880,
          durationSec: 0.18,
          attackSec: 0.012,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 495,
          endFreq: 1180,
          durationSec: 0.16,
          attackSec: 0.015,
          peakGain: 0.1,
          startTime: t + 0.025,
        });
        return;

      case 'hit_enemy':
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 240,
          endFreq: 95,
          durationSec: 0.085,
          attackSec: 0.003,
          peakGain: 0.16,
          filterFreq: 1000,
          startTime: t,
        });
        return;

      case 'player_hurt':
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 190,
          endFreq: 80,
          durationSec: 0.16,
          attackSec: 0.005,
          peakGain: 0.19,
          filterFreq: 650,
          startTime: t,
        });
        return;

      case 'shield_block':
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 420,
          endFreq: 310,
          durationSec: 0.09,
          attackSec: 0.004,
          peakGain: 0.14,
          filterFreq: 1200,
          startTime: t,
        });
        return;

      case 'parry':
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 680,
          endFreq: 1360,
          durationSec: 0.14,
          attackSec: 0.004,
          peakGain: 0.2,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1020,
          endFreq: 1530,
          durationSec: 0.18,
          attackSec: 0.008,
          peakGain: 0.15,
          startTime: t + 0.03,
        });
        return;

      case 'dash':
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.13,
          filterType: 'bandpass',
          filterFreq: 950,
          q: 1.4,
          peakGain: 0.15,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 280,
          endFreq: 520,
          durationSec: 0.11,
          attackSec: 0.006,
          peakGain: 0.1,
          startTime: t,
        });
        return;

      case 'level_up': {
        // Triumphant ascending C-major arpeggio (C5 -> E5 -> G5 -> C6 -> E6)
        const arpNotes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        arpNotes.forEach((freq, idx) => {
          const noteStart = t + idx * 0.068;
          const isPeak = idx === arpNotes.length - 1;
          this.playTone(ctx, dest, {
            type: 'triangle',
            startFreq: freq,
            endFreq: freq,
            durationSec: isPeak ? 0.34 : 0.19,
            attackSec: 0.008,
            peakGain: isPeak ? 0.22 : 0.18,
            startTime: noteStart,
          });
          // Warm octave-lower brassy body on the chord tones
          if (idx === 0 || idx === 2 || idx === 3) {
            this.playTone(ctx, dest, {
              type: 'sine',
              startFreq: freq * 0.5,
              endFreq: freq * 0.5,
              durationSec: 0.26,
              attackSec: 0.012,
              peakGain: 0.12,
              startTime: noteStart,
            });
          }
        });
        // Final golden shimmer chord (C6 + G6)
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1046.5,
          endFreq: 1046.5,
          durationSec: 0.38,
          attackSec: 0.015,
          peakGain: 0.14,
          startTime: t + 0.28,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1567.98,
          endFreq: 1567.98,
          durationSec: 0.34,
          attackSec: 0.015,
          peakGain: 0.1,
          startTime: t + 0.31,
        });
        return;
      }

      case 'craft':
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 392,
          endFreq: 523.25,
          durationSec: 0.11,
          attackSec: 0.006,
          peakGain: 0.15,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 587.33,
          endFreq: 783.99,
          durationSec: 0.13,
          attackSec: 0.006,
          peakGain: 0.14,
          startTime: t + 0.06,
        });
        return;

      case 'boss_warning':
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 110,
          endFreq: 82.41,
          durationSec: 0.36,
          attackSec: 0.03,
          peakGain: 0.18,
          filterFreq: 520,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 164.81,
          endFreq: 123.47,
          durationSec: 0.32,
          attackSec: 0.03,
          peakGain: 0.14,
          filterFreq: 680,
          startTime: t + 0.14,
        });
        return;

      case 'boss_defeated': {
        const chord = [261.63, 329.63, 392, 523.25, 659.25];
        chord.forEach((freq, idx) => {
          this.playTone(ctx, dest, {
            type: 'triangle',
            startFreq: freq,
            endFreq: freq * 1.01,
            durationSec: 0.34,
            attackSec: 0.015,
            peakGain: 0.16,
            startTime: t + idx * 0.07,
          });
        });
        return;
      }

      case 'fish_bite':
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 660,
          endFreq: 990,
          durationSec: 0.09,
          attackSec: 0.005,
          peakGain: 0.17,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 880,
          endFreq: 1175,
          durationSec: 0.11,
          attackSec: 0.005,
          peakGain: 0.16,
          startTime: t + 0.08,
        });
        return;

      case 'ui_click':
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 620,
          endFreq: 760,
          durationSec: 0.045,
          attackSec: 0.004,
          peakGain: 0.11,
          startTime: t,
        });
        return;

      case 'electric_zap':
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 1420,
          endFreq: 520,
          durationSec: 0.095,
          attackSec: 0.003,
          peakGain: 0.14,
          filterFreq: 2600,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.085,
          filterType: 'bandpass',
          filterFreq: 3100,
          q: 3.4,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 960,
          endFreq: 1680,
          durationSec: 0.06,
          attackSec: 0.003,
          peakGain: 0.09,
          filterFreq: 2400,
          startTime: t + 0.03,
        });
        return;

      case 'thunder_crack':
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.16,
          filterType: 'highpass',
          filterFreq: 1650,
          q: 1.2,
          peakGain: 0.22,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 190,
          endFreq: 48,
          durationSec: 0.34,
          attackSec: 0.008,
          peakGain: 0.2,
          filterFreq: 420,
          startTime: t + 0.02,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.32,
          filterType: 'lowpass',
          filterFreq: 620,
          q: 0.9,
          peakGain: 0.18,
          startTime: t + 0.05,
        });
        return;

      case 'mech_click':
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 520,
          endFreq: 210,
          durationSec: 0.045,
          attackSec: 0.002,
          peakGain: 0.14,
          filterFreq: 1800,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 880,
          endFreq: 640,
          durationSec: 0.055,
          attackSec: 0.003,
          peakGain: 0.11,
          filterFreq: 2200,
          startTime: t + 0.024,
        });
        return;

      case 'wire_pulse':
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 640,
          endFreq: 1320,
          durationSec: 0.09,
          attackSec: 0.005,
          peakGain: 0.12,
          filterFreq: 2600,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 960,
          endFreq: 1760,
          durationSec: 0.075,
          attackSec: 0.004,
          peakGain: 0.08,
          filterFreq: 3000,
          startTime: t + 0.03,
        });
        return;

      case 'gem_socket':
        // Bright crystalline chime arpeggio
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1046.5,
          endFreq: 1318.5,
          durationSec: 0.14,
          attackSec: 0.004,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 1568,
          endFreq: 2093,
          durationSec: 0.18,
          attackSec: 0.006,
          peakGain: 0.13,
          startTime: t + 0.045,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 2093,
          endFreq: 2637,
          durationSec: 0.2,
          attackSec: 0.008,
          peakGain: 0.09,
          startTime: t + 0.09,
        });
        return;

      case 'forge_upgrade':
        // Metallic anvil clang + resonant golden harmonic triad
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.07,
          filterType: 'bandpass',
          filterFreq: 2600,
          q: 3.2,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 660,
          endFreq: 440,
          durationSec: 0.09,
          attackSec: 0.002,
          peakGain: 0.15,
          filterFreq: 2400,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 523.25,
          endFreq: 659.25,
          durationSec: 0.22,
          attackSec: 0.008,
          peakGain: 0.15,
          startTime: t + 0.055,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 783.99,
          endFreq: 1046.5,
          durationSec: 0.28,
          attackSec: 0.01,
          peakGain: 0.14,
          startTime: t + 0.11,
        });
        return;

      case 'pickaxe_clink':
        // Crisp metallic deflect ping when pickaxe power is too low
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.032,
          filterType: 'highpass',
          filterFreq: 3400,
          q: 4.0,
          peakGain: 0.14,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 1960,
          endFreq: 1480,
          durationSec: 0.085,
          attackSec: 0.002,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 2840,
          endFreq: 2420,
          durationSec: 0.065,
          attackSec: 0.002,
          peakGain: 0.1,
          startTime: t + 0.012,
        });
        return;

      case 'temple_unlock':
        // Ancient stone rumble + golden triumphant triad
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.26,
          filterType: 'lowpass',
          filterFreq: 520,
          q: 1.1,
          peakGain: 0.18,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 392,
          endFreq: 523.25,
          durationSec: 0.22,
          attackSec: 0.008,
          peakGain: 0.16,
          startTime: t + 0.04,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 659.25,
          endFreq: 783.99,
          durationSec: 0.28,
          attackSec: 0.01,
          peakGain: 0.16,
          startTime: t + 0.12,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1046.5,
          endFreq: 1318.5,
          durationSec: 0.34,
          attackSec: 0.012,
          peakGain: 0.14,
          startTime: t + 0.2,
        });
        return;

      case 'double_jump':
        // Airy cloud puff + crisp ascending sky-whoosh
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.12,
          filterType: 'bandpass',
          filterFreq: 1450,
          q: 1.6,
          peakGain: 0.14,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 340,
          endFreq: 760,
          durationSec: 0.14,
          attackSec: 0.006,
          peakGain: 0.14,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 520,
          endFreq: 980,
          durationSec: 0.11,
          attackSec: 0.005,
          peakGain: 0.09,
          startTime: t + 0.03,
        });
        return;

      case 'tinker_combine':
        // Crisp tinker workshop chime + harmonic epic combine chord
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.055,
          filterType: 'bandpass',
          filterFreq: 2800,
          q: 3.0,
          peakGain: 0.13,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 587.33,
          endFreq: 880,
          durationSec: 0.14,
          attackSec: 0.004,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 880,
          endFreq: 1174.66,
          durationSec: 0.2,
          attackSec: 0.006,
          peakGain: 0.15,
          startTime: t + 0.06,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1318.5,
          endFreq: 1760,
          durationSec: 0.26,
          attackSec: 0.008,
          peakGain: 0.13,
          startTime: t + 0.12,
        });
        return;

      case 'anvil_reforge':
        // Resonant blacksmith hammer double-strike on steel anvil + golden spark chime
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.045,
          filterType: 'highpass',
          filterFreq: 2600,
          q: 3.2,
          peakGain: 0.18,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 1180,
          endFreq: 960,
          durationSec: 0.16,
          attackSec: 0.002,
          peakGain: 0.2,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.045,
          filterType: 'highpass',
          filterFreq: 3100,
          q: 3.6,
          peakGain: 0.16,
          startTime: t + 0.09,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 1480,
          endFreq: 1240,
          durationSec: 0.22,
          attackSec: 0.002,
          peakGain: 0.2,
          startTime: t + 0.09,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1975.5,
          endFreq: 2349.3,
          durationSec: 0.28,
          attackSec: 0.006,
          peakGain: 0.12,
          startTime: t + 0.14,
        });
        return;

      case 'grimoire_cast':
        // Crisp parchment page-flutter + twin harmonic arcane rune chime
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.065,
          filterType: 'bandpass',
          filterFreq: 2100,
          q: 2.2,
          peakGain: 0.13,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 523.25,
          endFreq: 783.99,
          durationSec: 0.14,
          attackSec: 0.005,
          peakGain: 0.16,
          startTime: t + 0.02,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1046.5,
          endFreq: 1567.98,
          durationSec: 0.19,
          attackSec: 0.008,
          peakGain: 0.14,
          startTime: t + 0.06,
        });
        return;

      case 'mount_summon':
        // Noble summoning horn/whistle sweep + air whoosh
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.14,
          filterType: 'bandpass',
          filterFreq: 1200,
          q: 1.4,
          peakGain: 0.14,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 392,
          endFreq: 587.33,
          durationSec: 0.18,
          attackSec: 0.012,
          peakGain: 0.18,
          startTime: t + 0.02,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 587.33,
          endFreq: 783.99,
          durationSec: 0.22,
          attackSec: 0.01,
          peakGain: 0.15,
          startTime: t + 0.1,
        });
        return;

      case 'pet_chime':
        // Gentle luminous crystal bell chime for pet equip / summon
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 880,
          endFreq: 1318.5,
          durationSec: 0.16,
          attackSec: 0.006,
          peakGain: 0.13,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 1318.5,
          endFreq: 1760,
          durationSec: 0.22,
          attackSec: 0.008,
          peakGain: 0.1,
          startTime: t + 0.055,
        });
        return;

      case 'combo_finisher':
        // Punchy 3rd-hit melee finisher slash + metallic resonance ring
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.12,
          filterType: 'bandpass',
          filterFreq: 1150,
          q: 1.6,
          peakGain: 0.24,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 310,
          endFreq: 115,
          durationSec: 0.14,
          attackSec: 0.006,
          peakGain: 0.18,
          filterFreq: 1300,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 660,
          endFreq: 990,
          durationSec: 0.16,
          attackSec: 0.008,
          peakGain: 0.12,
          startTime: t + 0.025,
        });
        return;

      case 'boomerang_throw':
        // Rapid rhythmic whoosh for spinning boomerang release
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.14,
          filterType: 'bandpass',
          filterFreq: 920,
          q: 2.2,
          peakGain: 0.17,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 260,
          endFreq: 480,
          durationSec: 0.09,
          attackSec: 0.008,
          peakGain: 0.11,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 460,
          endFreq: 280,
          durationSec: 0.09,
          attackSec: 0.008,
          peakGain: 0.09,
          startTime: t + 0.075,
        });
        return;

      case 'yoyo_spin':
        // Crisp zippy mechanical whir for yoyo tether throw
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 520,
          endFreq: 980,
          durationSec: 0.13,
          attackSec: 0.006,
          peakGain: 0.12,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.1,
          filterType: 'highpass',
          filterFreq: 1800,
          q: 1.5,
          peakGain: 0.08,
          startTime: t + 0.02,
        });
        return;

      case 'minion_summon':
        // Arcane rising summon chime with warm harmonic fifth
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 392,
          endFreq: 587.33,
          durationSec: 0.15,
          attackSec: 0.01,
          peakGain: 0.16,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 587.33,
          endFreq: 880,
          durationSec: 0.22,
          attackSec: 0.012,
          peakGain: 0.14,
          startTime: t + 0.06,
        });
        return;

      case 'event_horn':
        // Deep dramatic brass war horn announcing Blood Moon / Elemental Invasion
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 130.81,
          endFreq: 146.83,
          durationSec: 0.55,
          attackSec: 0.06,
          peakGain: 0.16,
          filterFreq: 520,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sawtooth',
          startFreq: 196,
          endFreq: 220,
          durationSec: 0.62,
          attackSec: 0.08,
          peakGain: 0.14,
          filterFreq: 680,
          startTime: t + 0.07,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 98,
          endFreq: 92.5,
          durationSec: 0.72,
          attackSec: 0.05,
          peakGain: 0.18,
          filterFreq: 320,
          startTime: t + 0.02,
        });
        return;

      case 'meteor_impact':
        // High falling whistle -> subterranean boom -> rocky crackle
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 920,
          endFreq: 160,
          durationSec: 0.24,
          attackSec: 0.01,
          peakGain: 0.12,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 118,
          endFreq: 34,
          durationSec: 0.62,
          attackSec: 0.012,
          peakGain: 0.28,
          filterFreq: 220,
          startTime: t + 0.14,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.52,
          filterType: 'lowpass',
          filterFreq: 480,
          q: 1.2,
          peakGain: 0.24,
          startTime: t + 0.14,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.25,
          filterType: 'bandpass',
          filterFreq: 1350,
          q: 1.8,
          peakGain: 0.11,
          startTime: t + 0.24,
        });
        return;

      case 'turret_fire':
        // Mechanical snap + energetic launch burst for automated defense turrets
        this.playTone(ctx, dest, {
          type: 'square',
          startFreq: 540,
          endFreq: 220,
          durationSec: 0.055,
          attackSec: 0.002,
          peakGain: 0.14,
          filterFreq: 1900,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.07,
          filterType: 'bandpass',
          filterFreq: 1850,
          q: 2.2,
          peakGain: 0.14,
          startTime: t + 0.01,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 860,
          endFreq: 420,
          durationSec: 0.08,
          attackSec: 0.004,
          peakGain: 0.1,
          startTime: t + 0.015,
        });
        return;

      case 'display_equip':
        // Warm wooden thump + subtle armor/weapon rack latch chime
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 240,
          endFreq: 150,
          durationSec: 0.06,
          attackSec: 0.004,
          peakGain: 0.15,
          filterFreq: 900,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 660,
          endFreq: 990,
          durationSec: 0.11,
          attackSec: 0.006,
          peakGain: 0.12,
          startTime: t + 0.03,
        });
        return;

      case 'achievement_unlock': {
        const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
        notes.forEach((freq, idx) => {
          this.playTone(ctx, dest, {
            type: idx >= 3 ? 'sine' : 'triangle',
            startFreq: freq,
            endFreq: freq,
            durationSec: idx === notes.length - 1 ? 0.38 : 0.18,
            attackSec: 0.008,
            peakGain: idx === notes.length - 1 ? 0.2 : 0.16,
            startTime: t + idx * 0.065,
          });
        });
        return;
      }

      case 'thunder_distant':
        // Deep muffled distant storm rumble with soft rolling tail
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.75,
          filterType: 'lowpass',
          filterFreq: 260,
          q: 0.85,
          peakGain: 0.2,
          startTime: t,
        });
        this.playTone(ctx, dest, {
          type: 'triangle',
          startFreq: 86,
          endFreq: 38,
          durationSec: 0.62,
          attackSec: 0.04,
          peakGain: 0.17,
          filterFreq: 180,
          startTime: t + 0.03,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.55,
          filterType: 'lowpass',
          filterFreq: 190,
          q: 0.7,
          peakGain: 0.12,
          startTime: t + 0.28,
        });
        return;

      case 'water_splash':
        // Crisp water droplet plop + sparkling splash burst for fishing cast/bite
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 340,
          endFreq: 760,
          durationSec: 0.08,
          attackSec: 0.004,
          peakGain: 0.16,
          startTime: t,
        });
        this.playNoiseBurst(ctx, dest, {
          durationSec: 0.13,
          filterType: 'bandpass',
          filterFreq: 1900,
          q: 1.8,
          peakGain: 0.15,
          startTime: t + 0.015,
        });
        this.playTone(ctx, dest, {
          type: 'sine',
          startFreq: 620,
          endFreq: 980,
          durationSec: 0.07,
          attackSec: 0.004,
          peakGain: 0.1,
          startTime: t + 0.045,
        });
        return;
    }
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    params: {
      readonly type: OscillatorType;
      readonly startFreq: number;
      readonly endFreq: number;
      readonly durationSec: number;
      readonly attackSec: number;
      readonly peakGain: number;
      readonly filterFreq?: number;
      readonly startTime: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = params.type;
    osc.frequency.setValueAtTime(Math.max(20, params.startFreq), params.startTime);
    if (params.endFreq !== params.startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, params.endFreq),
        params.startTime + params.durationSec
      );
    }

    gain.gain.setValueAtTime(0.0001, params.startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, params.peakGain),
      params.startTime + Math.min(params.attackSec, params.durationSec * 0.5)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, params.startTime + params.durationSec);

    if (params.filterFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(params.filterFreq, params.startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(dest);
    osc.start(params.startTime);
    osc.stop(params.startTime + params.durationSec + 0.015);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    params: {
      readonly durationSec: number;
      readonly filterType: BiquadFilterType;
      readonly filterFreq: number;
      readonly q: number;
      readonly peakGain: number;
      readonly startTime: number;
    }
  ): void {
    if (!this.noiseBuffer) {
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = params.filterType;
    filter.frequency.setValueAtTime(params.filterFreq, params.startTime);
    filter.Q.setValueAtTime(params.q, params.startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, params.startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, params.peakGain),
      params.startTime + 0.008
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, params.startTime + params.durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    source.start(params.startTime);
    source.stop(params.startTime + params.durationSec + 0.015);
  }
}

export const soundEngine = new SoundEngine(eventBus, settingsManager);
