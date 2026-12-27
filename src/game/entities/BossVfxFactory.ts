import Phaser from 'phaser';
import type { BossTelegraphVisual } from '../../systems/bossKinematicsLogic';
import type { ModernVfxLayer } from '../art/ModernVfxLayer';

interface PixelLightningArcFx {
  readonly points: ReadonlyArray<{ readonly x: number; readonly y: number }>;
  readonly color: number;
  readonly coreColor: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

interface PixelCrescentSlashFx {
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly radiusPx: number;
  readonly color: number;
  readonly coreColor: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

interface PixelPillarBurstFx {
  readonly x: number;
  readonly groundY: number;
  readonly heightPx: number;
  readonly widthPx: number;
  readonly primaryColor: number;
  readonly highlightColor: number;
  readonly outlineColor: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

interface PixelExplosionRingFx {
  readonly x: number;
  readonly y: number;
  readonly maxRadiusPx: number;
  readonly outerColor: number;
  readonly coreColor: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

interface PixelSparkBurstFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly size: number;
  readonly color: number;
  lifeMs: number;
  readonly maxLifeMs: number;
}

/**
 * v4.7.4 Crisp Low-Res Pixel VFX Engine for Boss Attacks & Telegraphs.
 * Uses strictly integer fillRect pixel plots (ZERO vector circles/ellipses/arcs)
 * so every lightning arc, crescent slash, crystal/lava pillar, vortex, laser beam,
 * explosion ring, and ground rune matches the game's 1:1 pixel-art scale.
 */
export class BossVfxFactory {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private modernVfx: ModernVfxLayer | null = null;
  private activeBossId: string | null = null;
  private readonly lightningArcs: PixelLightningArcFx[] = [];
  private readonly crescentSlashes: PixelCrescentSlashFx[] = [];
  private readonly pillarBursts: PixelPillarBurstFx[] = [];
  private readonly explosionRings: PixelExplosionRingFx[] = [];
  private readonly sparks: PixelSparkBurstFx[] = [];
  private seed = 1337;

  public constructor(scene: Phaser.Scene, depth: number = 36) {
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(depth);
  }

  public setModernVfxLayer(layer: ModernVfxLayer | null): void {
    this.modernVfx = layer;
  }

  public setActiveBossId(bossId: string | null): void {
    this.activeBossId = bossId;
  }

  private useModernVfx(): boolean {
    return this.modernVfx !== null && this.activeBossId !== null && false;
  }

  private nextRand(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 0xffffffff;
  }

  public getActiveEffectCount(): number {
    return (
      this.lightningArcs.length +
      this.crescentSlashes.length +
      this.pillarBursts.length +
      this.explosionRings.length +
      this.sparks.length
    );
  }

  public spawnPixelLightningArc(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number = 0x38bdf8,
    coreColor: number = 0xfef08a,
    durationMs: number = 280
  ): void {
    if (this.useModernVfx() && this.modernVfx) {
      this.modernVfx.spawnLightningRibbon(x1, y1, x2, y2, color, coreColor, durationMs);
      this.modernVfx.spawnImpactFlash(x2, y2, color, 1.05);
      return;
    }

    const dist = Math.max(12, Math.hypot(x2 - x1, y2 - y1));
    const steps = Math.max(5, Math.min(14, Math.floor(dist / 18)));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const perpX = -dy / dist;
    const perpY = dx / dist;
    const points: Array<{ readonly x: number; readonly y: number }> = [];

    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const jitter =
        i === 0 || i === steps ? 0 : (this.nextRand() - 0.5) * Math.min(26, dist * 0.16);
      points.push({
        x: Math.round(x1 + dx * t + perpX * jitter),
        y: Math.round(y1 + dy * t + perpY * jitter),
      });
    }

    this.lightningArcs.push({
      points,
      color,
      coreColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    });
    if (this.lightningArcs.length > 14) {
      this.lightningArcs.shift();
    }
    this.spawnPixelSparks(x2, y2, 6, coreColor, 90);
  }

  public spawnCrescentSlash(
    x: number,
    y: number,
    angleRad: number,
    radiusPx: number = 34,
    color: number = 0x38bdf8,
    coreColor: number = 0xfef08a,
    durationMs: number = 220
  ): void {
    if (this.useModernVfx() && this.modernVfx) {
      const kind = this.activeBossId === 'echo_fire_guardian' ? 'molten' : 'claw';
      this.modernVfx.spawnSmearArc(
        kind,
        x,
        y,
        angleRad,
        Math.max(0.95, radiusPx / 30),
        color,
        durationMs + 40
      );
      this.modernVfx.spawnImpactFlash(x, y, coreColor, 0.9);
      return;
    }

    this.crescentSlashes.push({
      x: Math.round(x),
      y: Math.round(y),
      angleRad,
      radiusPx: Math.max(16, Math.round(radiusPx)),
      color,
      coreColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    });
    if (this.crescentSlashes.length > 10) {
      this.crescentSlashes.shift();
    }
  }

  public spawnCrystalPillar(
    x: number,
    groundY: number,
    heightPx: number = 56,
    primaryColor: number = 0x38bdf8,
    highlightColor: number = 0xe0f2fe,
    outlineColor: number = 0x0c2848,
    durationMs: number = 520,
    widthPx: number = 14
  ): void {
    if (this.useModernVfx() && this.modernVfx) {
      if (this.activeBossId === 'echo_fire_guardian') {
        this.modernVfx.spawnLavaFissure(x, groundY, Math.max(0.9, heightPx / 54));
      } else {
        this.modernVfx.spawnLightningRibbon(x, groundY - heightPx * 1.4, x, groundY, primaryColor, highlightColor, 300);
        this.modernVfx.spawnLightHalo(x, groundY - 12, 42, primaryColor, 320, 0.68);
      }
      return;
    }

    this.pillarBursts.push({
      x: Math.round(x),
      groundY: Math.round(groundY),
      heightPx: Math.max(24, Math.round(heightPx)),
      widthPx: Math.max(8, Math.round(widthPx)),
      primaryColor,
      highlightColor,
      outlineColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    });
    if (this.pillarBursts.length > 18) {
      this.pillarBursts.shift();
    }
    this.spawnPixelSparks(x, groundY - 8, 5, highlightColor, 75);
  }

  public spawnPixelExplosionRing(
    x: number,
    y: number,
    maxRadiusPx: number = 48,
    outerColor: number = 0xf97316,
    coreColor: number = 0xfef08a,
    durationMs: number = 300
  ): void {
    if (this.useModernVfx() && this.modernVfx) {
      this.modernVfx.spawnLightHalo(x, y, maxRadiusPx * 1.1, outerColor, durationMs, 0.78);
      this.modernVfx.spawnImpactFlash(x, y, coreColor, Math.max(0.9, maxRadiusPx / 38));
      this.modernVfx.spawnGravitySparks(x, y, 10, outerColor, 175, this.activeBossId === 'echo_fire_guardian');
      return;
    }

    this.explosionRings.push({
      x: Math.round(x),
      y: Math.round(y),
      maxRadiusPx: Math.max(14, Math.round(maxRadiusPx)),
      outerColor,
      coreColor,
      lifeMs: durationMs,
      maxLifeMs: durationMs,
    });
    if (this.explosionRings.length > 16) {
      this.explosionRings.shift();
    }
    this.spawnPixelSparks(x, y, 8, coreColor, 110);
  }

  public spawnPixelSparks(
    x: number,
    y: number,
    count: number,
    color: number,
    speedPx: number = 85
  ): void {
    if (this.useModernVfx() && this.modernVfx) {
      this.modernVfx.spawnGravitySparks(
        x,
        y,
        count,
        color,
        Math.max(120, speedPx * 1.35),
        this.activeBossId === 'echo_fire_guardian'
      );
      return;
    }

    for (let i = 0; i < count; i += 1) {
      const a = this.nextRand() * Math.PI * 2;
      const sp = speedPx * (0.45 + this.nextRand() * 0.75);
      this.sparks.push({
        x: Math.round(x),
        y: Math.round(y),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        size: i % 3 === 0 ? 3 : 2,
        color,
        lifeMs: 220 + Math.round(this.nextRand() * 140),
        maxLifeMs: 360,
      });
    }
    while (this.sparks.length > 64) {
      this.sparks.shift();
    }
  }

  public update(dtMs: number): void {
    this.gfx.clear();
    const dtSec = Math.min(0.05, Math.max(0.001, dtMs / 1000));

    // 1. Fractured pixel lightning arcs
    for (let i = this.lightningArcs.length - 1; i >= 0; i -= 1) {
      const arc = this.lightningArcs[i];
      arc.lifeMs -= dtMs;
      if (arc.lifeMs <= 0) {
        this.lightningArcs.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, arc.lifeMs / arc.maxLifeMs + 0.15);
      for (let p = 0; p < arc.points.length - 1; p += 1) {
        const a = arc.points[p];
        const b = arc.points[p + 1];
        this.drawPixelLine(this.gfx, a.x, a.y, b.x, b.y, 4, arc.color, alpha * 0.65);
        this.drawPixelLine(this.gfx, a.x, a.y, b.x, b.y, 2, arc.coreColor, alpha);
      }
    }

    // 2. Crescent sword/claw slash arcs
    for (let i = this.crescentSlashes.length - 1; i >= 0; i -= 1) {
      const slash = this.crescentSlashes[i];
      slash.lifeMs -= dtMs;
      if (slash.lifeMs <= 0) {
        this.crescentSlashes.splice(i, 1);
        continue;
      }
      const progress = 1 - slash.lifeMs / slash.maxLifeMs;
      const alpha = Math.max(0, 1 - progress * 0.9);
      const r = slash.radiusPx + Math.round(progress * 10);
      const steps = 16;
      const arcSpan = Math.PI * 0.78;
      for (let s = 0; s <= steps; s += 1) {
        const u = s / steps;
        const a = slash.angleRad - arcSpan * 0.5 + u * arcSpan;
        const thickness = Math.max(2, Math.round(Math.sin(u * Math.PI) * 6));
        const px = Math.round(slash.x + Math.cos(a) * r);
        const py = Math.round(slash.y + Math.sin(a) * r);
        this.gfx.fillStyle(slash.color, alpha * 0.85);
        this.gfx.fillRect(px - Math.floor(thickness / 2), py - Math.floor(thickness / 2), thickness, thickness);
        if (thickness >= 4) {
          this.gfx.fillStyle(slash.coreColor, alpha);
          this.gfx.fillRect(px - 1, py - 1, 2, 2);
        }
      }
    }

    // 3. Erupting pixel crystal/ice/lava pillars
    for (let i = this.pillarBursts.length - 1; i >= 0; i -= 1) {
      const pillar = this.pillarBursts[i];
      pillar.lifeMs -= dtMs;
      if (pillar.lifeMs <= 0) {
        this.pillarBursts.splice(i, 1);
        continue;
      }
      const elapsedRatio = 1 - pillar.lifeMs / pillar.maxLifeMs;
      const riseRatio =
        elapsedRatio < 0.22
          ? elapsedRatio / 0.22
          : elapsedRatio > 0.78
            ? Math.max(0, (1 - elapsedRatio) / 0.22)
            : 1;
      const h = Math.max(4, Math.round(pillar.heightPx * riseRatio));
      const baseHalfW = Math.max(3, Math.floor(pillar.widthPx / 2));
      const slices = Math.max(4, Math.floor(h / 4));
      for (let s = 0; s < slices; s += 1) {
        const u = s / slices;
        const sliceW = Math.max(2, Math.round((1 - u * 0.82) * baseHalfW * 2));
        const half = Math.floor(sliceW / 2);
        const sy = pillar.groundY - (s + 1) * 4;
        this.gfx.fillStyle(pillar.outlineColor, 0.95);
        this.gfx.fillRect(pillar.x - half - 1, sy, sliceW + 2, 4);
        this.gfx.fillStyle(pillar.primaryColor, 0.95);
        this.gfx.fillRect(pillar.x - half, sy, sliceW, 4);
        if (sliceW >= 4) {
          this.gfx.fillStyle(pillar.highlightColor, 0.9);
          this.gfx.fillRect(pillar.x - half + 1, sy, Math.max(1, Math.floor(sliceW * 0.35)), 4);
        }
      }
    }

    // 4. Stepped pixel explosion rings (Bresenham octants — zero vector circles)
    for (let i = this.explosionRings.length - 1; i >= 0; i -= 1) {
      const ring = this.explosionRings[i];
      ring.lifeMs -= dtMs;
      if (ring.lifeMs <= 0) {
        this.explosionRings.splice(i, 1);
        continue;
      }
      const progress = 1 - ring.lifeMs / ring.maxLifeMs;
      const alpha = Math.max(0, 1 - progress * 0.92);
      const r = Math.max(4, Math.round(ring.maxRadiusPx * (0.25 + progress * 0.75)));
      const dots = Math.max(16, Math.min(40, Math.round(r * 0.9)));
      for (let d = 0; d < dots; d += 1) {
        const a = (d / dots) * Math.PI * 2;
        const px = Math.round(ring.x + Math.cos(a) * r);
        const py = Math.round(ring.y + Math.sin(a) * r);
        this.gfx.fillStyle(d % 2 === 0 ? ring.outerColor : ring.coreColor, alpha);
        this.gfx.fillRect(px - 1, py - 1, 3, 3);
      }
    }

    // 5. Pixel debris sparks
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const sp = this.sparks[i];
      sp.lifeMs -= dtMs;
      if (sp.lifeMs <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += 190 * dtSec;
      sp.x += sp.vx * dtSec;
      sp.y += sp.vy * dtSec;
      const alpha = Math.min(1, sp.lifeMs / sp.maxLifeMs);
      this.gfx.fillStyle(sp.color, alpha);
      this.gfx.fillRect(Math.round(sp.x), Math.round(sp.y), sp.size, sp.size);
    }
  }

  public drawPixelLaserBeam(
    targetGfx: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    widthPx: number,
    outerColor: number,
    coreColor: number,
    elapsedMs: number,
    alpha: number = 0.92
  ): void {
    const outerW = Math.max(4, Math.round(widthPx));
    const coreW = Math.max(2, Math.floor(outerW * 0.45));
    const pulse = 0.8 + Math.sin(elapsedMs * 0.03) * 0.2;
    this.drawPixelLine(targetGfx, x1, y1, x2, y2, outerW, outerColor, alpha * 0.72 * pulse);
    this.drawPixelLine(targetGfx, x1, y1, x2, y2, coreW, coreColor, alpha * pulse);
    // Endpoint pixel flare
    const ex = Math.round(x2);
    const ey = Math.round(y2);
    targetGfx.fillStyle(coreColor, alpha);
    targetGfx.fillRect(ex - 4, ey - 1, 8, 2);
    targetGfx.fillRect(ex - 1, ey - 4, 2, 8);
  }

  public drawPixelVortex(
    targetGfx: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radiusPx: number,
    outerColor: number,
    coreColor: number,
    elapsedMs: number,
    alpha: number = 0.9,
    kind: 'sand' | 'void' | 'wind' = 'void'
  ): void {
    const rx = Math.round(cx);
    const ry = Math.round(cy);
    const t = elapsedMs * (kind === 'void' ? 0.006 : 0.009);

    if (kind === 'void') {
      // Dark singularity center built strictly from concentric pixel squares
      const coreR = Math.max(6, Math.round(radiusPx * 0.24));
      targetGfx.fillStyle(0x05030d, alpha);
      targetGfx.fillRect(rx - coreR, ry - coreR, coreR * 2, coreR * 2);
      targetGfx.fillStyle(outerColor, alpha * 0.85);
      targetGfx.fillRect(rx - coreR - 2, ry - coreR, 2, coreR * 2);
      targetGfx.fillRect(rx + coreR, ry - coreR, 2, coreR * 2);
      targetGfx.fillRect(rx - coreR, ry - coreR - 2, coreR * 2, 2);
      targetGfx.fillRect(rx - coreR, ry + coreR, coreR * 2, 2);

      // 4 swirling pixel accretion arms pulling inward
      for (let arm = 0; arm < 4; arm += 1) {
        const baseA = t + (arm * Math.PI) / 2;
        for (let step = 1; step <= 9; step += 1) {
          const u = step / 9;
          const r = coreR + u * (radiusPx - coreR);
          const a = baseA + u * 2.2;
          const px = Math.round(rx + Math.cos(a) * r);
          const py = Math.round(ry + Math.sin(a) * r * 0.88);
          const sz = step <= 3 ? 3 : 2;
          targetGfx.fillStyle(step % 2 === 0 ? outerColor : coreColor, alpha * (1 - u * 0.45));
          targetGfx.fillRect(px - 1, py - 1, sz, sz);
        }
      }
      return;
    }

    // Sand / Wind tall pixel funnel vortex
    const layers = 11;
    for (let layer = 0; layer < layers; layer += 1) {
      const ly = ry - layer * 7;
      const halfW = Math.round(8 + layer * (radiusPx * 0.052));
      const wobble = Math.round(Math.sin(t * 2.1 + layer * 0.85) * 5);
      targetGfx.fillStyle(layer % 2 === 0 ? outerColor : coreColor, 0.48 * alpha);
      targetGfx.fillRect(rx - halfW + wobble, ly - 4, halfW * 2, 5);
      targetGfx.fillStyle(coreColor, 0.82 * alpha);
      targetGfx.fillRect(
        rx - Math.floor(halfW * 0.55) - wobble,
        ly - 3,
        Math.max(6, Math.round(halfW * 0.9)),
        2
      );
    }
  }

  public drawPixelRuneTelegraph(
    targetGfx: Phaser.GameObjects.Graphics,
    telegraph: BossTelegraphVisual,
    elapsedMs: number
  ): void {
    const pulse = 0.58 + Math.sin(elapsedMs * 0.026) * 0.34;
    const alpha = Math.min(0.95, 0.34 + telegraph.progress * 0.6);

    if (telegraph.kind === 'aim_line') {
      const dx = telegraph.targetX - telegraph.x;
      const dy = telegraph.targetY - telegraph.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const steps = Math.max(4, Math.floor(dist / 9));
      targetGfx.fillStyle(telegraph.color, alpha);
      for (let i = 0; i <= steps; i += 1) {
        if (i % 2 === 1 && telegraph.progress < 0.7) continue;
        const t = i / steps;
        targetGfx.fillRect(
          Math.round(telegraph.x + dx * t) - 1,
          Math.round(telegraph.y + dy * t) - 1,
          3,
          3
        );
      }
      BossVfxFactory.drawPixelRuneDiamond(
        targetGfx,
        Math.round(telegraph.targetX),
        Math.round(telegraph.targetY),
        Math.max(10, Math.round(telegraph.radiusPx * (1.18 - telegraph.progress * 0.4))),
        telegraph.color,
        0xfef08a,
        alpha * pulse
      );
      return;
    }

    if (telegraph.kind === 'ground_zone') {
      const halfW = Math.max(20, Math.round(telegraph.radiusPx));
      const gx = Math.round(telegraph.targetX);
      const gy = Math.round(telegraph.targetY);
      const zoneH = 12;
      targetGfx.fillStyle(telegraph.color, alpha * 0.28);
      targetGfx.fillRect(gx - halfW, gy - zoneH, halfW * 2, zoneH);
      targetGfx.fillStyle(telegraph.color, alpha);
      targetGfx.fillRect(gx - halfW, gy - 2, halfW * 2, 2);
      targetGfx.fillRect(gx - halfW, gy - zoneH, halfW * 2, 2);
      // Center pixel rune sigil
      BossVfxFactory.drawPixelRuneDiamond(targetGfx, gx, gy - 6, 8, telegraph.color, 0xfef08a, alpha * pulse);
      const toothCount = Math.max(3, Math.floor(halfW / 14));
      const toothRise = Math.round(4 + telegraph.progress * 8);
      targetGfx.fillStyle(0xfef08a, alpha * pulse);
      for (let i = -toothCount; i <= toothCount; i += 1) {
        const px = gx + i * 14;
        targetGfx.fillRect(px - 2, gy - zoneH - toothRise, 4, 2);
        targetGfx.fillRect(px - 1, gy - zoneH - toothRise - 2, 2, 2);
      }
      return;
    }

    if (telegraph.kind === 'sky_pillars') {
      const markers =
        telegraph.markers && telegraph.markers.length > 0
          ? telegraph.markers
          : [-1, 0, 1].map((i) => ({
              x: telegraph.targetX + i * 86,
              y: telegraph.targetY,
              widthPx: 26,
            }));
      const beamW = Math.max(8, Math.round(12 + telegraph.progress * 10));
      for (const m of markers) {
        const px = Math.round(m.x);
        const py = Math.round(m.y);
        targetGfx.fillStyle(telegraph.color, alpha * 0.22);
        targetGfx.fillRect(px - Math.floor(beamW / 2), py - 240, beamW, 240);
        targetGfx.fillStyle(0xfef08a, alpha * pulse);
        targetGfx.fillRect(px - 1, py - 240, 2, 240);
        BossVfxFactory.drawPixelRuneDiamond(targetGfx, px, py - 6, 9, telegraph.color, 0xfef08a, alpha);
      }
      return;
    }

    if (telegraph.kind === 'ground_spikes') {
      const rise = Math.round(6 + telegraph.progress * 10);
      if (telegraph.markers && telegraph.markers.length > 0) {
        for (const m of telegraph.markers) {
          const mx = Math.round(m.x);
          const my = Math.round(m.y);
          const halfW = Math.max(8, Math.round(m.widthPx * 0.5));
          targetGfx.fillStyle(telegraph.color, alpha * 0.45);
          targetGfx.fillRect(mx - halfW, my - 5, halfW * 2, 5);
          BossVfxFactory.drawPixelRuneDiamond(targetGfx, mx, my - 8, 6, telegraph.color, 0xfef08a, alpha);
          targetGfx.fillStyle(0xfef08a, alpha * pulse);
          targetGfx.fillRect(mx - 3, my - 5 - rise, 6, 3);
          targetGfx.fillRect(mx - 1, my - 10 - rise, 2, 5);
        }
        return;
      }
      const halfW = Math.max(24, Math.round(telegraph.radiusPx));
      const gx = Math.round(telegraph.targetX);
      const gy = Math.round(telegraph.targetY);
      const spikeCount = Math.max(3, Math.floor(halfW / 18));
      targetGfx.fillStyle(telegraph.color, alpha * 0.42);
      targetGfx.fillRect(gx - halfW, gy - 4, halfW * 2, 4);
      targetGfx.fillStyle(0xfef08a, alpha * pulse);
      for (let i = -spikeCount; i <= spikeCount; i += 1) {
        const px = gx + i * 18;
        targetGfx.fillRect(px - 3, gy - 4 - rise, 6, 3);
        targetGfx.fillRect(px - 1, gy - 8 - rise, 2, 4);
      }
      return;
    }

    if (telegraph.kind === 'charge_glow' || telegraph.kind === 'rebirth_ring') {
      const cx = Math.round(telegraph.x);
      const cy = Math.round(telegraph.y);
      const r = Math.max(14, Math.round(telegraph.radiusPx * (0.45 + telegraph.progress * 0.65)));
      BossVfxFactory.drawPixelRuneDiamond(targetGfx, cx, cy, r, telegraph.color, 0xfef08a, alpha * pulse);
    }
  }

  public static drawPixelRuneBadge(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radiusPx: number,
    progress: number,
    color: number,
    elapsedMs: number
  ): void {
    const pulse = 0.62 + Math.sin(elapsedMs * 0.026) * 0.34;
    const alpha = Math.min(0.95, (0.4 + progress * 0.55) * pulse);
    const r = Math.max(6, Math.round(radiusPx * (0.8 + progress * 0.35)));
    BossVfxFactory.drawPixelRuneDiamond(g, Math.round(cx), Math.round(cy), r, color, 0xfef08a, alpha);
  }

  public static drawPixelRuneDiamond(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    r: number,
    color: number,
    coreColor: number,
    alpha: number
  ): void {
    const steps = Math.max(6, Math.round(r * 0.8));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const dx = Math.round(r * t);
      const dy = Math.round(r * (1 - t));
      const c = i % 2 === 0 ? color : coreColor;
      g.fillStyle(c, alpha);
      g.fillRect(cx + dx - 1, cy - dy - 1, 2, 2);
      g.fillRect(cx - dx - 1, cy - dy - 1, 2, 2);
      g.fillRect(cx + dx - 1, cy + dy - 1, 2, 2);
      g.fillRect(cx - dx - 1, cy + dy - 1, 2, 2);
    }
    g.fillStyle(coreColor, alpha);
    g.fillRect(cx - 3, cy - 1, 7, 2);
    g.fillRect(cx - 1, cy - 3, 2, 7);
  }

  private drawPixelLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    color: number,
    alpha: number
  ): void {
    const dist = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    const stepPx = Math.max(2, Math.floor(thickness * 0.85));
    const steps = Math.max(2, Math.ceil(dist / stepPx));
    const half = Math.floor(thickness / 2);
    g.fillStyle(color, alpha);
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = Math.round(x1 + (x2 - x1) * t);
      const py = Math.round(y1 + (y2 - y1) * t);
      g.fillRect(px - half, py - half, thickness, thickness);
    }
  }

  public clearAll(): void {
    this.lightningArcs.length = 0;
    this.crescentSlashes.length = 0;
    this.pillarBursts.length = 0;
    this.explosionRings.length = 0;
    this.sparks.length = 0;
    this.gfx.clear();
    this.modernVfx?.clear();
  }

  public setVisible(visible: boolean): void {
    this.gfx.setVisible(visible);
    if (!visible) {
      this.gfx.clear();
    }
  }

  public destroy(): void {
    this.clearAll();
    this.activeBossId = null;
    this.modernVfx = null;
    this.gfx.destroy();
  }
}
