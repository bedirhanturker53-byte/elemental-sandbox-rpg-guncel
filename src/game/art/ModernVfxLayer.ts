import Phaser from 'phaser';
import { ART_TEXTURE_KEYS } from './ArtPalette';
import type { SvgTextureBaker } from './SvgTextureBaker';

interface PooledSpriteVfx {
  active: boolean;
  readonly sprite: Phaser.GameObjects.Sprite;
  lifeMs: number;
  maxLifeMs: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  vx: number;
  vy: number;
  gravityPx: number;
  rotSpeedRad: number;
}

interface JaggedLightningRibbon {
  readonly points: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  readonly branches: ReadonlyArray<ReadonlyArray<{ readonly x: number; readonly y: number }>>;
  readonly color: number;
  readonly coreColor: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

interface GravityEmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravityPx: number;
  sizePx: number;
  color: number;
  isRock: boolean;
  lifeMs: number;
  maxLifeMs: number;
}

const MAX_SPRITE_VFX_SLOTS = 44;
const MAX_RIBBON_FX = 14;
const MAX_GRAVITY_PARTICLES = 72;

/**
 * v5.0.0 Modern Stylized VFX Layer (`ModernVfxLayer`).
 *
 * Replaces flat thin vector circles with:
 * - ADD-blended soft luminous halos (`VFX_SOFT_HALO`)
 * - Curved luminous SVG smear arcs (`VFX_SMEAR_SWORD`, `VFX_SMEAR_CLAW`, `VFX_SMEAR_MOLTEN`)
 * - Impact flash starbursts (`VFX_IMPACT_STAR`)
 * - Cracked volcanic ground lava fissures (`VFX_LAVA_FISSURE`)
 * - Multi-branch jagged lightning ribbons (outer ADD glow + bright white core)
 * - Gravity-driven embers, sparks, and flying obsidian/stone debris shards.
 *
 * Strictly pooled and bound to central `clear()` / `destroy()` so zero ghost effects ever remain.
 */
export class ModernVfxLayer {
  private readonly scene: Phaser.Scene;
  private readonly baker: SvgTextureBaker;
  private readonly spriteSlots: PooledSpriteVfx[] = [];
  private readonly ribbonGfx: Phaser.GameObjects.Graphics;
  private readonly particleGfx: Phaser.GameObjects.Graphics;
  private readonly ribbons: JaggedLightningRibbon[] = [];
  private readonly particles: GravityEmberParticle[] = [];
  private randSeed = 0x51a7c3;
  private destroyed = false;

  public constructor(scene: Phaser.Scene, baker: SvgTextureBaker, depth: number = 37) {
    this.scene = scene;
    this.baker = baker;

    this.ribbonGfx = scene.add.graphics();
    this.ribbonGfx.setDepth(depth + 1);
    this.ribbonGfx.setBlendMode(Phaser.BlendModes.ADD);

    this.particleGfx = scene.add.graphics();
    this.particleGfx.setDepth(depth + 2);

    const initialTex = scene.textures.exists(ART_TEXTURE_KEYS.VFX_SOFT_HALO)
      ? ART_TEXTURE_KEYS.VFX_SOFT_HALO
      : '__DEFAULT';

    for (let i = 0; i < MAX_SPRITE_VFX_SLOTS; i += 1) {
      const sprite = scene.add.sprite(0, 0, initialTex);
      sprite.setDepth(depth);
      sprite.setOrigin(0.5, 0.5);
      sprite.setBlendMode(Phaser.BlendModes.ADD);
      sprite.setVisible(false);
      sprite.setActive(false);
      this.spriteSlots.push({
        active: false,
        sprite,
        lifeMs: 0,
        maxLifeMs: 240,
        startScale: 0.5,
        endScale: 0.8,
        startAlpha: 1,
        vx: 0,
        vy: 0,
        gravityPx: 0,
        rotSpeedRad: 0,
      });
    }
  }

  private nextRand(): number {
    this.randSeed = (Math.imul(this.randSeed, 1664525) + 1013904223) >>> 0;
    return this.randSeed / 0xffffffff;
  }

  private acquireSpriteSlot(): PooledSpriteVfx | null {
    if (this.destroyed || this.spriteSlots.length === 0) return null;
    let oldest = this.spriteSlots[0];
    let minLife = Number.POSITIVE_INFINITY;
    for (const slot of this.spriteSlots) {
      if (!slot.active) return slot;
      if (slot.lifeMs < minLife) {
        minLife = slot.lifeMs;
        oldest = slot;
      }
    }
    return oldest;
  }

  private spawnSpriteFx(
    textureKey: string,
    x: number,
    y: number,
    options: {
      readonly tint?: number;
      readonly angleRad?: number;
      readonly flipY?: boolean;
      readonly originY?: number;
      readonly startScaleMult?: number;
      readonly endScaleMult?: number;
      readonly startAlpha?: number;
      readonly durationMs?: number;
      readonly vx?: number;
      readonly vy?: number;
      readonly gravityPx?: number;
      readonly rotSpeedRad?: number;
      readonly additive?: boolean;
    }
  ): void {
    if (this.destroyed || !this.scene.textures.exists(textureKey)) return;
    const slot = this.acquireSpriteSlot();
    if (!slot) return;

    const baseScale = this.baker.getDisplayScale(textureKey);
    const dur = Math.max(80, options.durationMs ?? 240);
    const startScale = baseScale * (options.startScaleMult ?? 0.85);
    const endScale = baseScale * (options.endScaleMult ?? 1.2);

    slot.active = true;
    slot.lifeMs = dur;
    slot.maxLifeMs = dur;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.startAlpha = options.startAlpha ?? 0.92;
    slot.vx = options.vx ?? 0;
    slot.vy = options.vy ?? 0;
    slot.gravityPx = options.gravityPx ?? 0;
    slot.rotSpeedRad = options.rotSpeedRad ?? 0;

    slot.sprite.setTexture(textureKey);
    slot.sprite.setOrigin(0.5, options.originY ?? 0.5);
    slot.sprite.setPosition(x, y);
    slot.sprite.setRotation(options.angleRad ?? 0);
    slot.sprite.setFlipY(Boolean(options.flipY));
    slot.sprite.setScale(startScale, startScale);
    slot.sprite.setAlpha(slot.startAlpha);
    slot.sprite.setBlendMode(
      options.additive === false ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD
    );
    if (options.tint !== undefined) {
      slot.sprite.setTint(options.tint);
    } else {
      slot.sprite.clearTint();
    }
    slot.sprite.setVisible(true);
    slot.sprite.setActive(true);
  }

  /**
   * Soft luminous ADD-blended light halo (replaces flat vector rings).
   */
  public spawnLightHalo(
    x: number,
    y: number,
    radiusPx: number,
    color: number,
    durationMs: number = 280,
    alpha: number = 0.72
  ): void {
    const scaleMult = Math.max(0.35, radiusPx / 28);
    this.spawnSpriteFx(ART_TEXTURE_KEYS.VFX_SOFT_HALO, x, y, {
      tint: color,
      startScaleMult: scaleMult * 0.55,
      endScaleMult: scaleMult * 1.28,
      startAlpha: alpha,
      durationMs,
      additive: true,
    });
  }

  /**
   * Luminous curved smear arc for player sword, Griffin claw slash, or Ash Knight molten cleave.
   */
  public spawnSmearArc(
    kind: 'sword' | 'claw' | 'molten',
    x: number,
    y: number,
    angleRad: number,
    scaleMult: number = 1.0,
    tint?: number,
    durationMs: number = 210
  ): void {
    const key =
      kind === 'claw'
        ? ART_TEXTURE_KEYS.VFX_SMEAR_CLAW
        : kind === 'molten'
          ? ART_TEXTURE_KEYS.VFX_SMEAR_MOLTEN
          : ART_TEXTURE_KEYS.VFX_SMEAR_SWORD;

    this.spawnSpriteFx(key, x, y, {
      tint,
      angleRad,
      flipY: Math.cos(angleRad) < 0,
      startScaleMult: scaleMult * 0.84,
      endScaleMult: scaleMult * 1.18,
      startAlpha: 0.96,
      durationMs,
      additive: true,
    });
  }

  /**
   * Crisp cinematic impact flash star + warm/cool ADD halo.
   */
  public spawnImpactFlash(
    x: number,
    y: number,
    color: number = 0xfef08a,
    scaleMult: number = 1.0
  ): void {
    this.spawnSpriteFx(ART_TEXTURE_KEYS.VFX_IMPACT_STAR, x, y, {
      tint: color,
      angleRad: this.nextRand() * Math.PI,
      startScaleMult: scaleMult * 0.45,
      endScaleMult: scaleMult * 1.35,
      startAlpha: 1,
      durationMs: 170,
      rotSpeedRad: 2.2,
      additive: true,
    });
    this.spawnLightHalo(x, y, 28 * scaleMult, color, 220, 0.58);
  }

  /**
   * Erupting cracked ground lava fissure plume + flying ember/rock debris.
   */
  public spawnLavaFissure(x: number, groundY: number, scaleMult: number = 1.05): void {
    this.spawnSpriteFx(ART_TEXTURE_KEYS.VFX_LAVA_FISSURE, x, groundY + 4, {
      originY: 0.95,
      startScaleMult: scaleMult * 0.4,
      endScaleMult: scaleMult * 1.15,
      startAlpha: 0.98,
      durationMs: 420,
      additive: false,
    });
    this.spawnLightHalo(x, groundY - 12, 46 * scaleMult, 0xf97316, 360, 0.65);
    this.spawnGravitySparks(x, groundY - 8, 9, 0xfbbf24, 175, true);
  }

  /**
   * Multi-branch jagged electric lightning ribbon rendered in ADD blend mode.
   */
  public spawnLightningRibbon(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number = 0x38bdf8,
    coreColor: number = 0xf0f9ff,
    durationMs: number = 250
  ): void {
    if (this.destroyed) return;
    const dist = Math.max(16, Math.hypot(x2 - x1, y2 - y1));
    const steps = Math.max(6, Math.min(14, Math.floor(dist / 20)));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const perpX = -dy / dist;
    const perpY = dx / dist;

    const points: Array<{ readonly x: number; readonly y: number }> = [];
    const branches: Array<Array<{ readonly x: number; readonly y: number }>> = [];

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const jitter =
        i === 0 || i === steps ? 0 : (this.nextRand() - 0.5) * Math.min(28, dist * 0.18);
      const px = x1 + dx * t + perpX * jitter;
      const py = y1 + dy * t + perpY * jitter;
      points.push({ x: px, y: py });

      if (i > 1 && i < steps - 1 && i % 2 === 0 && this.nextRand() > 0.35) {
        const bAngle = Math.atan2(dy, dx) + (this.nextRand() > 0.5 ? 0.65 : -0.65);
        const bLen = 14 + this.nextRand() * 20;
        branches.push([
          { x: px, y: py },
          {
            x: px + Math.cos(bAngle) * bLen * 0.55 + (this.nextRand() - 0.5) * 6,
            y: py + Math.sin(bAngle) * bLen * 0.55 + (this.nextRand() - 0.5) * 6,
          },
          {
            x: px + Math.cos(bAngle) * bLen,
            y: py + Math.sin(bAngle) * bLen,
          },
        ]);
      }
    }

    this.ribbons.push({
      points,
      branches,
      color,
      coreColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    });
    if (this.ribbons.length > MAX_RIBBON_FX) {
      this.ribbons.shift();
    }
    this.spawnLightHalo(x2, y2, 34, color, durationMs, 0.65);
    this.spawnGravitySparks(x2, y2, 6, coreColor, 140, false);
  }

  /**
   * Gravity-driven sparks, embers, and optional dark obsidian rock shards.
   */
  public spawnGravitySparks(
    x: number,
    y: number,
    count: number,
    color: number,
    speedPx: number = 140,
    includeRocks: boolean = false
  ): void {
    if (this.destroyed) return;
    const clamped = Math.min(18, Math.max(1, count));
    for (let i = 0; i < clamped; i += 1) {
      const ang = -Math.PI * (0.12 + this.nextRand() * 0.76);
      const spd = speedPx * (0.45 + this.nextRand() * 0.85);
      const isRock = includeRocks && i % 3 === 0;
      const ttl = 280 + this.nextRand() * 280;
      this.particles.push({
        x: x + (this.nextRand() - 0.5) * 14,
        y: y + (this.nextRand() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        gravityPx: isRock ? 420 : 210,
        sizePx: isRock ? 3.5 : 2.4,
        color: isRock ? 0x1e2433 : color,
        isRock,
        lifeMs: ttl,
        maxLifeMs: ttl,
      });
      if (this.particles.length > MAX_GRAVITY_PARTICLES) {
        this.particles.shift();
      }
    }
  }

  public update(dtMs: number): void {
    if (this.destroyed) return;
    const safeDt = Math.max(0, Math.min(50, Number.isFinite(dtMs) ? dtMs : 16));
    const dtSec = safeDt / 1000;

    // 1) Update pooled ADD sprite effects
    for (const slot of this.spriteSlots) {
      if (!slot.active) continue;
      slot.lifeMs -= safeDt;
      if (slot.lifeMs <= 0) {
        slot.active = false;
        slot.sprite.setVisible(false);
        slot.sprite.setActive(false);
        continue;
      }
      const p = 1 - slot.lifeMs / slot.maxLifeMs;
      const easeOut = 1 - (1 - p) * (1 - p);
      const sc = slot.startScale + (slot.endScale - slot.startScale) * easeOut;
      slot.vy += slot.gravityPx * dtSec;
      slot.sprite.x += slot.vx * dtSec;
      slot.sprite.y += slot.vy * dtSec;
      slot.sprite.setScale(sc, sc);
      slot.sprite.setAlpha(slot.startAlpha * Math.max(0, 1 - p * p));
      if (slot.rotSpeedRad !== 0) {
        slot.sprite.rotation += slot.rotSpeedRad * dtSec;
      }
    }

    // 2) Render multi-branch ADD lightning ribbons
    this.ribbonGfx.clear();
    for (let i = this.ribbons.length - 1; i >= 0; i -= 1) {
      const r = this.ribbons[i];
      r.lifeMs -= safeDt;
      if (r.lifeMs <= 0) {
        this.ribbons.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, r.lifeMs / r.maxLifeMs);
      // Wide outer luminous glow
      this.ribbonGfx.lineStyle(5.5, r.color, alpha * 0.42);
      this.strokePolyline(this.ribbonGfx, r.points);
      // Mid electric arc
      this.ribbonGfx.lineStyle(2.6, r.color, alpha * 0.88);
      this.strokePolyline(this.ribbonGfx, r.points);
      // Razor-sharp white-cyan core
      this.ribbonGfx.lineStyle(1.3, r.coreColor, alpha);
      this.strokePolyline(this.ribbonGfx, r.points);
      // Secondary jagged fork branches
      for (const br of r.branches) {
        this.ribbonGfx.lineStyle(1.6, r.color, alpha * 0.7);
        this.strokePolyline(this.ribbonGfx, br);
      }
    }

    // 3) Update & draw gravity embers / rock shards
    this.particleGfx.clear();
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i];
      pt.lifeMs -= safeDt;
      if (pt.lifeMs <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravityPx * dtSec;
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      const alpha = Math.max(0, pt.lifeMs / pt.maxLifeMs);
      if (pt.isRock) {
        this.particleGfx.fillStyle(0x0e1118, alpha);
        this.particleGfx.fillRect(pt.x - pt.sizePx * 0.65, pt.y - pt.sizePx * 0.65, pt.sizePx * 1.3, pt.sizePx * 1.3);
        this.particleGfx.fillStyle(0x4a556e, alpha);
        this.particleGfx.fillRect(pt.x - pt.sizePx * 0.4, pt.y - pt.sizePx * 0.4, pt.sizePx * 0.8, pt.sizePx * 0.8);
      } else {
        this.particleGfx.fillStyle(pt.color, alpha * 0.42);
        this.particleGfx.fillCircle(pt.x, pt.y, pt.sizePx * 1.65);
        this.particleGfx.fillStyle(0xffffff, alpha * 0.95);
        this.particleGfx.fillCircle(pt.x, pt.y, pt.sizePx * 0.65);
      }
    }
  }

  private strokePolyline(
    gfx: Phaser.GameObjects.Graphics,
    pts: ReadonlyArray<{ readonly x: number; readonly y: number }>
  ): void {
    if (pts.length < 2) return;
    gfx.beginPath();
    gfx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      gfx.lineTo(pts[i].x, pts[i].y);
    }
    gfx.strokePath();
  }

  public getActiveCount(): number {
    let spriteCount = 0;
    for (const s of this.spriteSlots) {
      if (s.active || s.sprite.visible) spriteCount += 1;
    }
    return spriteCount + this.ribbons.length + this.particles.length;
  }

  public clear(): void {
    this.ribbons.length = 0;
    this.particles.length = 0;
    this.ribbonGfx.clear();
    this.particleGfx.clear();
    for (const slot of this.spriteSlots) {
      slot.active = false;
      slot.lifeMs = 0;
      slot.sprite.setVisible(false);
      slot.sprite.setActive(false);
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clear();
    this.ribbonGfx.destroy();
    this.particleGfx.destroy();
    for (const slot of this.spriteSlots) {
      slot.sprite.destroy();
    }
    this.spriteSlots.length = 0;
  }
}
