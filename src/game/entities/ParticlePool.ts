import Phaser from 'phaser';
import type { ElementId } from '../../data/types';
import {
  clearParticlePool,
  createParticlePoolState,
  parseHexColorToInt,
  PARTICLE_POOL_CAPACITY,
  spawnParticleInPool,
  stepParticlePool,
  type ParticlePoolState,
} from './particleLogic';
import {
  AMBIENT_PARTICLE_SOFT_CAP,
  type AmbientEffectKind,
} from '../ambientAtmosphereLogic';

const ELEMENT_PARTICLE_COLORS: Readonly<Record<string, number>> = Object.freeze({
  fire: 0xff7b29,
  water: 0x38bdf8,
  earth: 0xa3e635,
  air: 0xe0f2fe,
  frost: 0x38bdf8,
  lava: 0xf97316,
  ice: 0x67e8f9,
  lightning: 0xfef08a,
  nature: 0x4ade80,
  metal: 0xcbd5e1,
  shadow: 0xa855f7,
  light: 0xfef9c3,
  arcane: 0xe879f9,
});

/**
 * Phase 8.3 — Fixed 96-Capacity Pooled Pixel Particle Renderer.
 * Renders all active particles in a single Phaser Graphics object with zero per-frame allocations.
 */
export class ParticlePool {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly state: ParticlePoolState;
  private activeBudget: number;
  private destroyed = false;
  private rngSeed = 0x517cc1b7;

  constructor(scene: Phaser.Scene, capacity: number = PARTICLE_POOL_CAPACITY) {
    this.state = createParticlePoolState(capacity);
    this.activeBudget = this.state.capacity;
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(29);
  }

  public getCapacity(): number {
    return this.state.capacity;
  }

  public getActiveCount(): number {
    return this.state.activeCount;
  }

  public setActiveBudget(budget: number): void {
    const safe = Number.isFinite(budget) ? Math.floor(budget) : this.state.capacity;
    this.activeBudget = Math.max(1, Math.min(this.state.capacity, safe));
  }

  public getActiveBudget(): number {
    return this.activeBudget;
  }

  private spawnWithinBudget(spec: Parameters<typeof spawnParticleInPool>[1]): void {
    if (this.state.activeCount >= this.activeBudget) {
      return;
    }
    spawnParticleInPool(this.state, spec);
  }

  /** Block break burst: 5–7 crisp block-colored pixel crumbs. */
  public emitBlockBreak(worldX: number, worldY: number, colorHex: string | number): void {
    if (this.destroyed) {
      return;
    }
    const baseColor =
      typeof colorHex === 'number' ? colorHex : parseHexColorToInt(colorHex, 0xc29b6d);
    const count = 6;
    for (let i = 0; i < count; i += 1) {
      const vx = (this.nextUnit() * 2 - 1) * 95;
      const vy = -55 - this.nextUnit() * 85;
      const size = this.nextUnit() > 0.45 ? 3 : 2;
      this.spawnWithinBudget({
        x: worldX + (this.nextUnit() * 2 - 1) * 5,
        y: worldY + (this.nextUnit() * 2 - 1) * 5,
        vx,
        vy,
        size,
        color: baseColor,
        ttlSec: 0.28 + this.nextUnit() * 0.2,
        gravity: 340,
        drag: 1.4,
        alpha: 0.95,
      });
    }
  }

  /** Weapon / spell impact sparks tinted by element or custom hex. */
  public emitCombatSparks(
    worldX: number,
    worldY: number,
    elementOrColor?: ElementId | string | number,
    count = 7
  ): void {
    if (this.destroyed) {
      return;
    }
    const color = this.resolveColor(elementOrColor, 0xfde68a);
    const safeCount = Math.min(12, Math.max(2, count));
    for (let i = 0; i < safeCount; i += 1) {
      const angle = (Math.PI * 2 * i) / safeCount + (this.nextUnit() - 0.5) * 0.6;
      const speed = 65 + this.nextUnit() * 95;
      this.spawnWithinBudget({
        x: worldX,
        y: worldY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        size: this.nextUnit() > 0.5 ? 3 : 2,
        color,
        ttlSec: 0.22 + this.nextUnit() * 0.16,
        gravity: 120,
        drag: 3.5,
        alpha: 1,
      });
    }
  }

  /** Golden parry burst when timing a perfect shield parry. */
  public emitParryBurst(worldX: number, worldY: number): void {
    if (this.destroyed) {
      return;
    }
    const count = 12;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = 95 + this.nextUnit() * 65;
      this.spawnWithinBudget({
        x: worldX,
        y: worldY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: i % 2 === 0 ? 3 : 2,
        color: i % 3 === 0 ? 0xffffff : 0xfacc15,
        ttlSec: 0.28 + this.nextUnit() * 0.14,
        gravity: 40,
        drag: 4.0,
        alpha: 1,
      });
    }
  }

  /** Light dust puff on jump takeoff or ground landing. */
  public emitJumpLandDust(worldX: number, feetY: number, isLand: boolean): void {
    if (this.destroyed) {
      return;
    }
    const count = isLand ? 6 : 4;
    for (let i = 0; i < count; i += 1) {
      const dir = i % 2 === 0 ? -1 : 1;
      const vx = dir * (22 + this.nextUnit() * 48);
      const vy = -(14 + this.nextUnit() * (isLand ? 34 : 24));
      this.spawnWithinBudget({
        x: worldX + (this.nextUnit() * 2 - 1) * 6,
        y: feetY - 2,
        vx,
        vy,
        size: 2,
        color: 0xd6d3d1,
        ttlSec: 0.22 + this.nextUnit() * 0.14,
        gravity: 95,
        drag: 3.2,
        alpha: 0.72,
      });
    }
  }

  /** v2.0.0: Subtle 1–2 particle running foot dust (never starves combat reserve). */
  public emitRunningDust(worldX: number, feetY: number, facingDir: -1 | 1): void {
    if (this.destroyed || this.getActiveCount() >= Math.floor(this.activeBudget * 0.72)) {
      return;
    }
    for (let i = 0; i < 2; i += 1) {
      this.spawnWithinBudget({
        x: worldX - facingDir * (2 + this.nextUnit() * 4),
        y: feetY - 1,
        vx: -facingDir * (14 + this.nextUnit() * 22),
        vy: -(8 + this.nextUnit() * 16),
        size: 1.5,
        color: 0xd6d3d1,
        ttlSec: 0.18 + this.nextUnit() * 0.1,
        gravity: 60,
        drag: 3.5,
        alpha: 0.62,
      });
    }
  }

  /** v2.0.0: Crisp blue water splash droplets on water entry/exit. */
  public emitWaterSplash(worldX: number, feetY: number): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < 6; i += 1) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.spawnWithinBudget({
        x: worldX + (this.nextUnit() * 2 - 1) * 5,
        y: feetY - 6,
        vx: dir * (18 + this.nextUnit() * 42),
        vy: -(36 + this.nextUnit() * 52),
        size: i % 2 === 0 ? 2 : 1.5,
        color: i % 3 === 0 ? 0xe0f2fe : 0x38bdf8,
        ttlSec: 0.28 + this.nextUnit() * 0.16,
        gravity: 190,
        drag: 1.6,
        alpha: 0.9,
      });
    }
  }

  /** v2.0.0: Sparse 1–2 px floating spark from upgraded (+3+) or gem-socketed held weapons. */
  public emitWeaponSpark(worldX: number, worldY: number, colorNum: number): void {
    if (this.destroyed || this.getActiveCount() >= Math.floor(this.activeBudget * 0.7)) {
      return;
    }
    this.spawnWithinBudget({
      x: worldX + (this.nextUnit() * 2 - 1) * 2.5,
      y: worldY + (this.nextUnit() * 2 - 1) * 2.5,
      vx: (this.nextUnit() * 2 - 1) * 14,
      vy: -(16 + this.nextUnit() * 18),
      size: this.nextUnit() > 0.5 ? 2 : 1.5,
      color: this.nextUnit() > 0.7 ? 0xffffff : colorNum,
      ttlSec: 0.3 + this.nextUnit() * 0.22,
      gravity: -8,
      drag: 1.8,
      alpha: 0.92,
    });
  }

  /** Translucent wind/afterimage trail behind a Shift Dash. */
  public emitDashTrail(worldX: number, centerY: number, facingDir: -1 | 1): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < 6; i += 1) {
      this.spawnWithinBudget({
        x: worldX - facingDir * (4 + this.nextUnit() * 10),
        y: centerY + (this.nextUnit() * 2 - 1) * 10,
        vx: -facingDir * (35 + this.nextUnit() * 55),
        vy: (this.nextUnit() * 2 - 1) * 18,
        size: this.nextUnit() > 0.5 ? 3 : 2,
        color: i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe,
        ttlSec: 0.18 + this.nextUnit() * 0.14,
        gravity: 0,
        drag: 4.5,
        alpha: 0.85,
      });
    }
  }

  /** v2.7.0: 7-particle white/sky cloud puff beneath player feet on double jump. */
  public emitCloudPuff(worldX: number, feetY: number): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < 7; i += 1) {
      const spread = (i - 3) * 16 + (this.nextUnit() - 0.5) * 12;
      this.spawnWithinBudget({
        x: worldX + (i - 3) * 2.4,
        y: feetY - 1 + (this.nextUnit() - 0.5) * 2,
        vx: spread,
        vy: 14 + this.nextUnit() * 26,
        size: i % 2 === 0 ? 3.5 : 2.5,
        color: i % 3 === 0 ? 0xe0f2fe : 0xf8fafc,
        ttlSec: 0.28 + this.nextUnit() * 0.16,
        gravity: -18,
        drag: 3.6,
        alpha: 0.92,
      });
    }
  }

  /** v2.7.0: Crisp wind/dust speed streak trailing behind sprinting boots. */
  public emitSprintStreak(worldX: number, feetY: number, facingDir: -1 | 1): void {
    if (this.destroyed || this.getActiveCount() >= Math.floor(this.activeBudget * 0.82)) {
      return;
    }
    for (let i = 0; i < 3; i += 1) {
      this.spawnWithinBudget({
        x: worldX - facingDir * (4 + i * 3),
        y: feetY - 3 - this.nextUnit() * 8,
        vx: -facingDir * (42 + this.nextUnit() * 36),
        vy: -(4 + this.nextUnit() * 14),
        size: i === 0 ? 2.5 : 2,
        color: i === 0 ? 0xbae6fd : 0xe2e8f0,
        ttlSec: 0.18 + this.nextUnit() * 0.1,
        gravity: 25,
        drag: 3.8,
        alpha: 0.78,
      });
    }
  }

  /** v2.7.0: Subtle wall-cling friction dust puff when sliding down a vertical wall. */
  public emitWallSlideDust(worldX: number, centerY: number, wallDir: -1 | 1): void {
    if (this.destroyed || this.getActiveCount() >= Math.floor(this.activeBudget * 0.78)) {
      return;
    }
    for (let i = 0; i < 2; i += 1) {
      this.spawnWithinBudget({
        x: worldX + wallDir * 6,
        y: centerY + (this.nextUnit() - 0.5) * 14,
        vx: -wallDir * (14 + this.nextUnit() * 20),
        vy: -(10 + this.nextUnit() * 20),
        size: 2,
        color: 0xd6d3d1,
        ttlSec: 0.2 + this.nextUnit() * 0.12,
        gravity: 55,
        drag: 3.0,
        alpha: 0.72,
      });
    }
  }

  /** v2.7.0: Subtle golden/white feather glint when fall-damage immunity cushions a high drop. */
  public emitFeatherGlint(worldX: number, feetY: number): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < 6; i += 1) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.spawnWithinBudget({
        x: worldX + (this.nextUnit() * 2 - 1) * 7,
        y: feetY - 4 - this.nextUnit() * 6,
        vx: dir * (20 + this.nextUnit() * 34),
        vy: -(24 + this.nextUnit() * 34),
        size: i % 2 === 0 ? 2.5 : 2,
        color: i % 2 === 0 ? 0xfef08a : 0xf8fafc,
        ttlSec: 0.34 + this.nextUnit() * 0.18,
        gravity: 35,
        drag: 2.6,
        alpha: 0.9,
      });
    }
  }

  /** Celebratory sparkles for Level Up, Craft, and Boss Phase Transitions. */
  public emitCelebration(
    worldX: number,
    worldY: number,
    colorHex: string | number = 0xf2b749,
    count = 14
  ): void {
    if (this.destroyed) {
      return;
    }
    const baseColor =
      typeof colorHex === 'number' ? colorHex : parseHexColorToInt(colorHex, 0xf2b749);
    const safeCount = Math.min(20, Math.max(4, count));
    for (let i = 0; i < safeCount; i += 1) {
      const angle = (Math.PI * 2 * i) / safeCount + (this.nextUnit() - 0.5) * 0.35;
      const speed = 55 + this.nextUnit() * 90;
      this.spawnWithinBudget({
        x: worldX + (this.nextUnit() * 2 - 1) * 8,
        y: worldY + (this.nextUnit() * 2 - 1) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        size: i % 3 === 0 ? 3 : 2,
        color: i % 4 === 0 ? 0xffffff : baseColor,
        ttlSec: 0.4 + this.nextUnit() * 0.28,
        gravity: 110,
        drag: 2.0,
        alpha: 0.95,
      });
    }
  }

  /**
   * v1.2.0 + v1.5.0: Lightweight biome ambient particle using the existing 96-slot pool.
   * Respects the active graphics quality budget so combat/mining particles always have priority.
   */
  public emitBiomeAmbient(
    worldX: number,
    worldY: number,
    biomeId: string,
    isNight: boolean
  ): void {
    const ambientCap = Math.min(48, Math.floor(this.activeBudget * 0.6));
    if (this.destroyed || this.state.activeCount >= ambientCap) {
      return;
    }

    if (biomeId === 'fire_volcanic') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (this.nextUnit() * 2 - 1) * 14,
        vy: -(16 + this.nextUnit() * 22),
        size: this.nextUnit() > 0.65 ? 3 : 2,
        color: this.nextUnit() > 0.4 ? 0xf97316 : 0xfde047,
        ttlSec: 1.1 + this.nextUnit() * 0.7,
        gravity: -8,
        drag: 0.4,
        alpha: 0.75,
      });
      return;
    }

    if (biomeId === 'air_sky') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: 46 + this.nextUnit() * 38,
        vy: (this.nextUnit() * 2 - 1) * 6,
        size: 2,
        color: 0xe0f2fe,
        ttlSec: 0.75 + this.nextUnit() * 0.55,
        gravity: 0,
        drag: 0.25,
        alpha: 0.52,
      });
      return;
    }

    if (biomeId === 'water_coast') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (this.nextUnit() * 2 - 1) * 12,
        vy: -(6 + this.nextUnit() * 10),
        size: 2,
        color: this.nextUnit() > 0.5 ? 0x7dd3fc : 0xe0f2fe,
        ttlSec: 0.95 + this.nextUnit() * 0.55,
        gravity: 6,
        drag: 0.6,
        alpha: 0.58,
      });
      return;
    }

    if (biomeId === 'frost_glacier') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: -14 + this.nextUnit() * 22,
        vy: 14 + this.nextUnit() * 16,
        size: this.nextUnit() > 0.65 ? 3 : 2,
        color: this.nextUnit() > 0.35 ? 0xf0f9ff : 0x7dd3fc,
        ttlSec: 1.4 + this.nextUnit() * 0.8,
        gravity: 4,
        drag: 0.3,
        alpha: 0.78,
      });
      return;
    }

    if (biomeId === 'storm_peaks') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (this.nextUnit() * 2 - 1) * 32,
        vy: -(8 + this.nextUnit() * 24),
        size: this.nextUnit() > 0.55 ? 2 : 3,
        color: this.nextUnit() > 0.45 ? 0xfacc15 : 0x67e8f9,
        ttlSec: 0.42 + this.nextUnit() * 0.35,
        gravity: -10,
        drag: 1.8,
        alpha: 0.88,
      });
      return;
    }

    if (biomeId === 'earth_highlands') {
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (this.nextUnit() * 2 - 1) * 10,
        vy: 5 + this.nextUnit() * 8,
        size: 2,
        color: 0xd6d3d1,
        ttlSec: 1.0 + this.nextUnit() * 0.6,
        gravity: 4,
        drag: 0.8,
        alpha: 0.42,
      });
      return;
    }

    // Default starter_forest: warm fireflies at night, drifting green leaves during daytime
    if (isNight) {
      this.emitAmbientEffect(worldX, worldY, 'firefly');
    } else {
      this.emitAmbientEffect(worldX, worldY, 'forest_leaf');
    }
  }

  /**
   * v3.1.0: Dedicated living biome & cavern atmosphere emitter sharing the fixed 96-slot pool.
   * Hard-capped at <60 active particles so combat & mining effects always retain >=36 slots.
   */
  public emitAmbientEffect(worldX: number, worldY: number, kind: AmbientEffectKind): void {
    const cap = Math.min(AMBIENT_PARTICLE_SOFT_CAP, this.activeBudget);
    if (this.destroyed || this.state.activeCount >= cap) {
      return;
    }

    switch (kind) {
      case 'forest_leaf':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: 11 + this.nextUnit() * 14,
          vy: 9 + this.nextUnit() * 10,
          size: 2,
          color: this.nextUnit() > 0.35 ? 0x4ade80 : this.nextUnit() > 0.5 ? 0xa3e635 : 0xfde047,
          ttlSec: 1.5 + this.nextUnit() * 0.8,
          gravity: 5,
          drag: 0.45,
          alpha: 0.72,
          shape: 'square',
        });
        return;

      case 'sun_pollen':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 8,
          vy: -(3 + this.nextUnit() * 6),
          size: 1.5,
          color: 0xfef9c3,
          ttlSec: 1.4 + this.nextUnit() * 0.9,
          gravity: -1,
          drag: 0.6,
          alpha: 0.68,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'firefly':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 14,
          vy: (this.nextUnit() * 2 - 1) * 11,
          size: 2,
          color: this.nextUnit() > 0.3 ? 0xfef08a : 0xbef264,
          ttlSec: 1.7 + this.nextUnit() * 1.1,
          gravity: -1.5,
          drag: 0.4,
          alpha: 0.92,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'volcanic_ember':
      case 'lava_ember':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 15,
          vy: -(18 + this.nextUnit() * 24),
          size: this.nextUnit() > 0.6 ? 2.5 : 2,
          color: this.nextUnit() > 0.35 ? 0xf97316 : 0xfef08a,
          ttlSec: 1.15 + this.nextUnit() * 0.75,
          gravity: -9,
          drag: 0.35,
          alpha: 0.88,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'volcanic_ash':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: 8 + this.nextUnit() * 14,
          vy: 7 + this.nextUnit() * 10,
          size: 2,
          color: this.nextUnit() > 0.5 ? 0x64748b : 0x94a3b8,
          ttlSec: 1.4 + this.nextUnit() * 0.7,
          gravity: 4,
          drag: 0.5,
          alpha: 0.52,
          shape: 'square',
        });
        return;

      case 'frost_crystal':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: -12 + this.nextUnit() * 20,
          vy: 13 + this.nextUnit() * 14,
          size: this.nextUnit() > 0.55 ? 2.5 : 2,
          color: this.nextUnit() > 0.4 ? 0xf0f9ff : 0x7dd3fc,
          ttlSec: 1.5 + this.nextUnit() * 0.85,
          gravity: 3,
          drag: 0.3,
          alpha: 0.85,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'wind_streak':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: 62 + this.nextUnit() * 48,
          vy: (this.nextUnit() * 2 - 1) * 5,
          size: 2,
          color: 0xe0f2fe,
          ttlSec: 0.65 + this.nextUnit() * 0.45,
          gravity: 0,
          drag: 0.2,
          alpha: 0.54,
          shape: 'streak_h',
        });
        return;

      case 'storm_spark':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 34,
          vy: -(10 + this.nextUnit() * 22),
          size: 2,
          color: this.nextUnit() > 0.45 ? 0x38bdf8 : 0xfef08a,
          ttlSec: 0.38 + this.nextUnit() * 0.3,
          gravity: -6,
          drag: 1.8,
          alpha: 0.92,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'highland_dust':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: 8 + this.nextUnit() * 12,
          vy: 4 + this.nextUnit() * 8,
          size: 2,
          color: 0xd6d3d1,
          ttlSec: 1.15 + this.nextUnit() * 0.6,
          gravity: 3,
          drag: 0.7,
          alpha: 0.46,
          shape: 'square',
        });
        return;

      case 'coast_mist':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 12,
          vy: -(5 + this.nextUnit() * 8),
          size: 2,
          color: this.nextUnit() > 0.5 ? 0x7dd3fc : 0xe0f2fe,
          ttlSec: 1.0 + this.nextUnit() * 0.55,
          gravity: 4,
          drag: 0.5,
          alpha: 0.56,
          shape: 'square',
        });
        return;

      case 'cavern_spore':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: (this.nextUnit() * 2 - 1) * 7,
          vy: -(4 + this.nextUnit() * 8),
          size: 2,
          color: this.nextUnit() > 0.35 ? 0x22d3ee : 0x67e8f9,
          ttlSec: 1.7 + this.nextUnit() * 1.0,
          gravity: -1.5,
          drag: 0.5,
          alpha: 0.85,
          shape: 'glow',
          twinkle: true,
        });
        return;

      case 'ceiling_drip':
        spawnParticleInPool(this.state, {
          x: worldX,
          y: worldY,
          vx: 0,
          vy: 28 + this.nextUnit() * 18,
          size: 2,
          color: 0x7dd3fc,
          ttlSec: 0.72 + this.nextUnit() * 0.42,
          gravity: 165,
          drag: 0.05,
          alpha: 0.78,
          shape: 'drip_v',
        });
        return;
    }
  }

  /**
   * v3.1.0: Delicate rising warm embers from torches, campfires, furnaces, and forges.
   */
  public emitLightSourceEmber(
    worldX: number,
    worldY: number,
    isForgeOrFurnace = false
  ): void {
    const cap = Math.min(AMBIENT_PARTICLE_SOFT_CAP, this.activeBudget);
    if (this.destroyed || this.state.activeCount >= cap) {
      return;
    }
    const count = isForgeOrFurnace && this.state.activeCount + 2 < cap ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      spawnParticleInPool(this.state, {
        x: worldX + (this.nextUnit() * 2 - 1) * (isForgeOrFurnace ? 6 : 3),
        y: worldY - 2 - this.nextUnit() * 3,
        vx: (this.nextUnit() * 2 - 1) * 9,
        vy: -(16 + this.nextUnit() * 16),
        size: this.nextUnit() > 0.55 ? 2 : 1.5,
        color: this.nextUnit() > 0.45 ? 0xfb923c : 0xfef08a,
        ttlSec: 0.55 + this.nextUnit() * 0.4,
        gravity: -10,
        drag: 0.8,
        alpha: 0.88,
        shape: 'glow',
        twinkle: true,
      });
    }
  }

  /**
   * v1.6.1: Diagonal snow particle for Blizzard world event and Frost Lord Phase 2.
   * Reuses the fixed 96-slot pool and respects activeBudget so combat FX keep priority.
   */
  public emitBlizzardSnowflake(
    worldX: number,
    worldY: number,
    windDir: -1 | 1 = -1
  ): void {
    const blizzardCap = Math.min(72, Math.floor(this.activeBudget * 0.75));
    if (this.destroyed || this.state.activeCount >= blizzardCap) {
      return;
    }
    spawnParticleInPool(this.state, {
      x: worldX,
      y: worldY,
      vx: windDir * (75 + this.nextUnit() * 65),
      vy: 68 + this.nextUnit() * 52,
      size: this.nextUnit() > 0.55 ? 3 : 2,
      color: this.nextUnit() > 0.35 ? 0xf0f9ff : 0xbae6fd,
      ttlSec: 0.9 + this.nextUnit() * 0.7,
      gravity: 12,
      drag: 0.15,
      alpha: 0.85,
    });
  }

  /**
   * v1.7.0 + v3.9.0: Natural & biome-adapted weather particles sharing the existing
   * 96-slot ParticlePool. Strictly skips in performance mode and caps below 64 active particles.
   */
  public emitWeatherParticle(
    weatherType:
      | 'clear'
      | 'rain'
      | 'storm'
      | 'snowstorm'
      | 'ashstorm'
      | 'snow_drift'
      | 'ash_breeze'
      | 'windy',
    worldX: number,
    worldY: number,
    isPerformance: boolean
  ): void {
    if (this.destroyed || weatherType === 'clear' || isPerformance) {
      return;
    }
    const weatherCap = Math.min(64, Math.max(8, this.state.capacity - 32));
    if (this.state.activeCount >= weatherCap) {
      return;
    }

    if (weatherType === 'rain' || weatherType === 'storm') {
      const isStorm = weatherType === 'storm';
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (isStorm ? -68 : -28) - this.nextUnit() * (isStorm ? 36 : 18),
        vy: (isStorm ? 290 : 230) + this.nextUnit() * 85,
        size: 2,
        color: isStorm
          ? this.nextUnit() > 0.35
            ? 0x93c5fd
            : 0xe0f2fe
          : this.nextUnit() > 0.4
            ? 0x7dd3fc
            : 0xbae6fd,
        ttlSec: (isStorm ? 0.5 : 0.58) + this.nextUnit() * 0.3,
        gravity: isStorm ? 85 : 65,
        drag: 0.05,
        alpha: isStorm ? 0.85 : 0.78,
      });
      return;
    }

    if (weatherType === 'snow_drift' || weatherType === 'snowstorm') {
      const heavy = weatherType === 'snowstorm';
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: heavy ? -58 - this.nextUnit() * 44 : -18 + this.nextUnit() * 28,
        vy: heavy ? 56 + this.nextUnit() * 42 : 24 + this.nextUnit() * 24,
        size: this.nextUnit() > 0.55 ? 3 : 2,
        color: this.nextUnit() > 0.35 ? 0xf8fafc : 0xbae6fd,
        ttlSec: (heavy ? 1.1 : 1.45) + this.nextUnit() * 0.7,
        gravity: heavy ? 12 : 4,
        drag: heavy ? 0.12 : 0.2,
        alpha: heavy ? 0.9 : 0.84,
      });
      return;
    }

    if (weatherType === 'ash_breeze' || weatherType === 'ashstorm') {
      const heavy = weatherType === 'ashstorm';
      const isEmber = this.nextUnit() > (heavy ? 0.48 : 0.62);
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: (heavy ? 48 : 16) + this.nextUnit() * (heavy ? 42 : 26),
        vy: isEmber
          ? -(16 + this.nextUnit() * (heavy ? 30 : 20))
          : (heavy ? 18 : 8) + this.nextUnit() * 18,
        size: isEmber ? 2 : 3,
        color: isEmber ? 0xf97316 : 0x94a3b8,
        ttlSec: (heavy ? 1.0 : 1.2) + this.nextUnit() * 0.65,
        gravity: isEmber ? -8 : 8,
        drag: heavy ? 0.22 : 0.35,
        alpha: isEmber ? 0.88 : 0.64,
      });
      return;
    }

    // windy
    spawnParticleInPool(this.state, {
      x: worldX,
      y: worldY,
      vx: 135 + this.nextUnit() * 85,
      vy: (this.nextUnit() * 2 - 1) * 14,
      size: 2,
      color: this.nextUnit() > 0.5 ? 0xe0f2fe : 0xd1fae5,
      ttlSec: 0.52 + this.nextUnit() * 0.32,
      gravity: 0,
      drag: 0.25,
      alpha: 0.58,
    });
  }

  /** Small pixel splash when rain strikes ground near player. */
  public emitRainSplash(worldX: number, worldY: number): void {
    const maxNonCombatSlots = Math.max(8, this.state.capacity - 40);
    if (this.destroyed || this.state.activeCount >= Math.min(maxNonCombatSlots, this.activeBudget)) {
      return;
    }
    for (let i = 0; i < 2; i += 1) {
      const dir = i === 0 ? -1 : 1;
      spawnParticleInPool(this.state, {
        x: worldX,
        y: worldY,
        vx: dir * (16 + this.nextUnit() * 22),
        vy: -(24 + this.nextUnit() * 24),
        size: 2,
        color: 0xbae6fd,
        ttlSec: 0.16 + this.nextUnit() * 0.1,
        gravity: 220,
        drag: 1.2,
        alpha: 0.72,
      });
    }
  }

  public update(dtSec: number): void {
    if (this.destroyed) {
      return;
    }
    this.graphics.clear();
    const active = stepParticlePool(this.state, dtSec);
    if (active <= 0) {
      return;
    }

    const slots = this.state.slots;
    for (let i = 0; i < slots.length; i += 1) {
      const p = slots[i];
      if (!p.active || p.alpha <= 0.02) {
        continue;
      }
      const rx = Math.round(p.x);
      const ry = Math.round(p.y);
      if (p.shape === 'glow') {
        this.graphics.fillStyle(p.color, p.alpha * 0.28);
        this.graphics.fillRect(rx - 2, ry - 2, 4, 4);
        this.graphics.fillStyle(p.color, p.alpha);
        this.graphics.fillRect(rx - 1, ry - 1, Math.max(1.5, p.size), Math.max(1.5, p.size));
      } else if (p.shape === 'streak_h') {
        this.graphics.fillStyle(p.color, p.alpha);
        this.graphics.fillRect(rx - 3, ry, 6, 1);
      } else if (p.shape === 'drip_v') {
        this.graphics.fillStyle(p.color, p.alpha);
        this.graphics.fillRect(rx, ry - 2, 1, 4);
      } else {
        this.graphics.fillStyle(p.color, p.alpha);
        const half = p.size * 0.5;
        this.graphics.fillRect(Math.round(p.x - half), Math.round(p.y - half), p.size, p.size);
      }
    }
  }

  public clear(): void {
    clearParticlePool(this.state);
    if (!this.destroyed) {
      this.graphics.clear();
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    clearParticlePool(this.state);
    this.graphics.destroy();
  }

  private resolveColor(
    elementOrColor: ElementId | string | number | undefined,
    fallback: number
  ): number {
    if (typeof elementOrColor === 'number') {
      return elementOrColor & 0xffffff;
    }
    if (typeof elementOrColor === 'string') {
      if (elementOrColor in ELEMENT_PARTICLE_COLORS) {
        return ELEMENT_PARTICLE_COLORS[elementOrColor];
      }
      return parseHexColorToInt(elementOrColor, fallback);
    }
    return fallback;
  }

  private nextUnit(): number {
    this.rngSeed = (Math.imul(this.rngSeed, 1664525) + 1013904223) >>> 0;
    return this.rngSeed / 0xffffffff;
  }
}
