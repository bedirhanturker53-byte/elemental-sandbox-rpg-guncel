import Phaser from 'phaser';
import type { ElementId, GraphicsQuality } from '../../data/types';
import {
  clearCombatVfxPool,
  COMBAT_VFX_POOL_CAPACITY,
  createCombatVfxPoolState,
  generateLightningBoltPoints,
  spawnCombatVfxInPool,
  stepCombatVfxPool,
  type CombatVfxPoolState,
  type CombatVfxSlot,
} from './combatVfxLogic';
import type { ModernVfxLayer } from '../art/ModernVfxLayer';

const ELEMENT_VFX_COLORS: Readonly<
  Record<string, { readonly primary: number; readonly accent: number }>
> = Object.freeze({
  physical: { primary: 0xe2e8f0, accent: 0xffffff },
  fire: { primary: 0xf97316, accent: 0xfef08a },
  water: { primary: 0x38bdf8, accent: 0xe0f2fe },
  earth: { primary: 0xa3e635, accent: 0xfef08a },
  air: { primary: 0x67e8f9, accent: 0xf0f9ff },
  frost: { primary: 0x38bdf8, accent: 0xe0f2fe },
  lightning: { primary: 0xfacc15, accent: 0x67e8f9 },
});

export function getElementVfxColors(element?: ElementId | 'physical'): {
  readonly primary: number;
  readonly accent: number;
} {
  if (!element) {
    return ELEMENT_VFX_COLORS.physical;
  }
  return ELEMENT_VFX_COLORS[element] ?? ELEMENT_VFX_COLORS.physical;
}

/**
 * v1.8.0 — Fixed 32-Capacity Pooled Combat VFX Renderer.
 * Renders crisp pixel-art weapon slash crescents, spear thrust streaks,
 * warhammer slam rings, flickering zigzag lightning bolts, and expanding
 * reaction/parry shockwave rings in a single Phaser Graphics object.
 */
export class CombatVfxPool {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly state: CombatVfxPoolState;
  private modernVfx: ModernVfxLayer | null = null;
  private quality: GraphicsQuality = 'high';
  private activeBudget: number = COMBAT_VFX_POOL_CAPACITY;
  private destroyed = false;

  public constructor(scene: Phaser.Scene, capacity: number = COMBAT_VFX_POOL_CAPACITY) {
    this.state = createCombatVfxPoolState(capacity);
    this.activeBudget = this.state.capacity;
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(30);
  }

  public setModernVfxLayer(layer: ModernVfxLayer | null): void {
    this.modernVfx = layer;
  }

  public getCapacity(): number {
    return this.state.capacity;
  }

  public getActiveCount(): number {
    return this.state.activeCount;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    if (quality === 'performance') {
      this.activeBudget = Math.min(this.state.capacity, 14);
    } else if (quality === 'balanced') {
      this.activeBudget = Math.min(this.state.capacity, 24);
    } else {
      this.activeBudget = this.state.capacity;
    }
  }

  public spawnSlashArc(
    x: number,
    y: number,
    angleRad: number,
    radiusPx: number,
    sweepRad: number,
    element?: ElementId | 'physical',
    durationMs: number = 175
  ): void {
    if (this.destroyed) return;
    const palette = getElementVfxColors(element);
    if (this.modernVfx) {
      this.modernVfx.spawnSmearArc(
        'sword',
        x,
        y,
        angleRad,
        Math.max(0.75, radiusPx / 32),
        palette.primary,
        durationMs + 30
      );
      if (element && element !== 'physical') {
        this.modernVfx.spawnLightHalo(x, y, radiusPx * 0.72, palette.primary, durationMs, 0.48);
      }
      return;
    }
    spawnCombatVfxInPool(
      this.state,
      {
        kind: 'slash_arc',
        x1: x,
        y1: y,
        angleRad,
        sweepRad,
        radiusPx,
        maxRadiusPx: radiusPx + 4,
        color: palette.primary,
        accentColor: palette.accent,
        durationMs,
      },
      this.activeBudget
    );
  }

  public spawnSpearThrust(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    element?: ElementId | 'physical',
    durationMs: number = 165
  ): void {
    if (this.destroyed) return;
    const palette = getElementVfxColors(element);
    spawnCombatVfxInPool(
      this.state,
      {
        kind: 'spear_thrust',
        x1,
        y1,
        x2,
        y2,
        color: palette.primary,
        accentColor: palette.accent,
        durationMs,
      },
      this.activeBudget
    );
  }

  public spawnSlamRing(
    x: number,
    y: number,
    maxRadiusPx: number,
    element?: ElementId | 'physical',
    durationMs: number = 250
  ): void {
    if (this.destroyed) return;
    const palette = getElementVfxColors(element);
    if (this.modernVfx) {
      this.modernVfx.spawnLightHalo(x, y, maxRadiusPx, palette.primary, durationMs, 0.72);
      this.modernVfx.spawnImpactFlash(x, y, palette.accent, Math.max(0.75, maxRadiusPx / 42));
      this.modernVfx.spawnGravitySparks(x, y, 7, palette.primary, 150, true);
      return;
    }
    spawnCombatVfxInPool(
      this.state,
      {
        kind: 'slam_ring',
        x1: x,
        y1: y,
        radiusPx: 8,
        maxRadiusPx,
        color: palette.primary,
        accentColor: palette.accent,
        durationMs,
        doubleRing: true,
      },
      this.activeBudget
    );
  }

  public spawnLightningBolt(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    options?: {
      readonly color?: number;
      readonly accentColor?: number;
      readonly segments?: number;
      readonly jitterPx?: number;
      readonly durationMs?: number;
    }
  ): void {
    if (this.destroyed) return;
    if (this.modernVfx) {
      this.modernVfx.spawnLightningRibbon(
        x1,
        y1,
        x2,
        y2,
        options?.color ?? 0x38bdf8,
        options?.accentColor ?? 0xf0f9ff,
        options?.durationMs ?? 240
      );
      return;
    }
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const autoSegments = Math.max(5, Math.min(12, Math.round(dist / 22)));
    spawnCombatVfxInPool(
      this.state,
      {
        kind: 'lightning_bolt',
        x1,
        y1,
        x2,
        y2,
        color: options?.color ?? 0xfacc15,
        accentColor: options?.accentColor ?? 0x67e8f9,
        segments: options?.segments ?? autoSegments,
        jitterPx: options?.jitterPx ?? (dist > 140 ? 11 : 7),
        durationMs: options?.durationMs ?? 240,
      },
      this.activeBudget
    );
  }

  public spawnShockwaveRing(
    x: number,
    y: number,
    maxRadiusPx: number,
    color: number,
    accentColor: number = 0xffffff,
    doubleRing: boolean = false,
    durationMs: number = 260
  ): void {
    if (this.destroyed) return;
    if (this.modernVfx) {
      this.modernVfx.spawnLightHalo(x, y, maxRadiusPx, color, durationMs, 0.65);
      this.modernVfx.spawnImpactFlash(x, y, accentColor, Math.max(0.6, maxRadiusPx / 46));
      return;
    }
    spawnCombatVfxInPool(
      this.state,
      {
        kind: 'shockwave_ring',
        x1: x,
        y1: y,
        radiusPx: 6,
        maxRadiusPx,
        color,
        accentColor,
        doubleRing,
        durationMs,
      },
      this.activeBudget
    );
  }

  public update(dtMs: number): void {
    if (this.destroyed) return;
    stepCombatVfxPool(this.state, dtMs);
    this.render();
  }

  public clear(): void {
    clearCombatVfxPool(this.state);
    if (!this.destroyed) {
      this.graphics.clear();
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    clearCombatVfxPool(this.state);
    this.graphics.destroy();
  }

  private render(): void {
    this.graphics.clear();
    if (this.state.activeCount === 0) {
      return;
    }

    const isHigh = this.quality === 'high';
    for (let i = 0; i < this.state.capacity; i += 1) {
      const slot = this.state.slots[i];
      if (!slot.active) {
        continue;
      }
      const t = Math.max(0, Math.min(1, slot.ageMs / slot.durationMs));
      const alpha = Math.max(0, 1 - t * t);
      if (alpha <= 0.02) {
        continue;
      }

      switch (slot.kind) {
        case 'slash_arc':
          this.drawSlashArc(slot, t, alpha, isHigh);
          break;
        case 'spear_thrust':
          this.drawSpearThrust(slot, t, alpha, isHigh);
          break;
        case 'slam_ring':
          this.drawShockwave(slot, t, alpha, isHigh, true);
          break;
        case 'lightning_bolt':
          this.drawLightningBolt(slot, t, alpha, isHigh);
          break;
        case 'shockwave_ring':
          this.drawShockwave(slot, t, alpha, isHigh, false);
          break;
      }
    }
  }

  private drawSlashArc(
    slot: CombatVfxSlot,
    t: number,
    alpha: number,
    isHigh: boolean
  ): void {
    const startAngle = slot.angleRad - slot.sweepRad * 0.5;
    const endAngle = slot.angleRad + slot.sweepRad * 0.5;
    const sweepHead = startAngle + (endAngle - startAngle) * Math.min(1, t * 1.45 + 0.35);
    const sweepTail = startAngle + (endAngle - startAngle) * Math.max(0, t * 0.72 - 0.12);
    const r = slot.radiusPx + t * 4;

    if (isHigh) {
      this.graphics.lineStyle(6, slot.color, alpha * 0.34);
      this.graphics.beginPath();
      this.graphics.arc(slot.x1, slot.y1, r, sweepTail, sweepHead, false);
      this.graphics.strokePath();
    }

    this.graphics.lineStyle(3.2, slot.color, alpha * 0.9);
    this.graphics.beginPath();
    this.graphics.arc(slot.x1, slot.y1, r, sweepTail, sweepHead, false);
    this.graphics.strokePath();

    this.graphics.lineStyle(1.4, slot.accentColor, alpha);
    this.graphics.beginPath();
    this.graphics.arc(slot.x1, slot.y1, r + 1.5, sweepTail + 0.08, sweepHead, false);
    this.graphics.strokePath();
  }

  private drawSpearThrust(
    slot: CombatVfxSlot,
    t: number,
    alpha: number,
    isHigh: boolean
  ): void {
    const extend = Math.min(1, t * 2.4 + 0.35);
    const tx = slot.x1 + (slot.x2 - slot.x1) * extend;
    const ty = slot.y1 + (slot.y2 - slot.y1) * extend;

    if (isHigh) {
      this.graphics.lineStyle(5, slot.color, alpha * 0.36);
      this.graphics.lineBetween(slot.x1, slot.y1, tx, ty);
    }
    this.graphics.lineStyle(2.6, slot.color, alpha * 0.92);
    this.graphics.lineBetween(slot.x1, slot.y1, tx, ty);
    this.graphics.lineStyle(1.2, slot.accentColor, alpha);
    this.graphics.lineBetween(slot.x1, slot.y1, tx, ty);

    // Bright tip sparkle diamond
    this.graphics.fillStyle(slot.accentColor, alpha);
    this.graphics.fillRect(Math.round(tx - 2), Math.round(ty - 2), 4, 4);
  }

  private drawLightningBolt(
    slot: CombatVfxSlot,
    t: number,
    alpha: number,
    isHigh: boolean
  ): void {
    // Flicker seed every ~45ms for authentic crackling lightning motion
    const flickerBucket = Math.floor(slot.ageMs / 45);
    const pts = generateLightningBoltPoints(
      slot.x1,
      slot.y1,
      slot.x2,
      slot.y2,
      slot.segments,
      slot.jitterPx * (1 - t * 0.35),
      slot.seed + flickerBucket * 3571
    );

    if (pts.length < 2) {
      return;
    }

    // Outer glow halo (yellow / cyan electric bloom)
    if (isHigh) {
      this.graphics.lineStyle(6.5, slot.accentColor, alpha * 0.28);
      this.graphics.beginPath();
      this.graphics.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        this.graphics.lineTo(pts[i].x, pts[i].y);
      }
      this.graphics.strokePath();
    }

    // Main yellow bolt
    this.graphics.lineStyle(3.2, slot.color, alpha * 0.92);
    this.graphics.beginPath();
    this.graphics.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      this.graphics.lineTo(pts[i].x, pts[i].y);
    }
    this.graphics.strokePath();

    // Bright white hot core
    this.graphics.lineStyle(1.4, 0xffffff, alpha);
    this.graphics.beginPath();
    this.graphics.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      this.graphics.lineTo(pts[i].x, pts[i].y);
    }
    this.graphics.strokePath();

    // Impact endpoint spark flash
    const end = pts[pts.length - 1];
    this.graphics.fillStyle(0xffffff, alpha);
    this.graphics.fillRect(Math.round(end.x - 2), Math.round(end.y - 2), 4, 4);
    this.graphics.fillStyle(slot.color, alpha * 0.75);
    this.graphics.fillRect(Math.round(end.x - 4), Math.round(end.y - 1), 8, 2);
    this.graphics.fillRect(Math.round(end.x - 1), Math.round(end.y - 4), 2, 8);
  }

  private drawShockwave(
    slot: CombatVfxSlot,
    t: number,
    alpha: number,
    isHigh: boolean,
    isEllipticalSlam: boolean
  ): void {
    const ease = 1 - (1 - t) * (1 - t);
    const r = slot.radiusPx + (slot.maxRadiusPx - slot.radiusPx) * ease;
    const ry = isEllipticalSlam ? r * 0.48 : r;

    if (isHigh) {
      this.graphics.lineStyle(4.5, slot.color, alpha * 0.3);
      if (isEllipticalSlam) {
        this.graphics.strokeEllipse(slot.x1, slot.y1, r * 2, ry * 2);
      } else {
        this.graphics.strokeCircle(slot.x1, slot.y1, r);
      }
    }

    this.graphics.lineStyle(2.2, slot.color, alpha * 0.92);
    if (isEllipticalSlam) {
      this.graphics.strokeEllipse(slot.x1, slot.y1, r * 2, ry * 2);
    } else {
      this.graphics.strokeCircle(slot.x1, slot.y1, r);
    }

    if (slot.doubleRing) {
      const r2 = r * 0.68;
      const ry2 = ry * 0.68;
      this.graphics.lineStyle(1.4, slot.accentColor, alpha * 0.85);
      if (isEllipticalSlam) {
        this.graphics.strokeEllipse(slot.x1, slot.y1, r2 * 2, ry2 * 2);
      } else {
        this.graphics.strokeCircle(slot.x1, slot.y1, r2);
      }
    }
  }
}
