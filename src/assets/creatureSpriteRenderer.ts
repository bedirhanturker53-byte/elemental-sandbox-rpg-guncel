import type Phaser from 'phaser';
import {
  getBossFrameTextureKey,
  getCreatureFrameTextureKey,
  resolveAnimalVisualProfile,
  resolveBossVisualProfile,
  resolveEnemyVisualProfile,
  type AnimalVisualProfile,
  type BossVisualProfile,
  type CreatureAnimFrame4,
  type CreaturePalette,
  type EnemyVisualProfile,
} from './creatureVisualLogic';

const EMPTY = '';

class PixelBuffer {
  public readonly w: number;
  public readonly h: number;
  public readonly cells: string[];

  public constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Array<string>(w * h).fill(EMPTY);
  }

  public set(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) {
      return;
    }
    this.cells[iy * this.w + ix] = color;
  }

  public get(x: number, y: number): string {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) {
      return EMPTY;
    }
    return this.cells[y * this.w + x];
  }

  public rect(x: number, y: number, w: number, h: number, color: string): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(w);
    const y1 = y0 + Math.round(h);
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        this.set(px, py, color);
      }
    }
  }

  public ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    onlyEmpty = false
  ): void {
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    const rx2 = Math.max(0.25, rx * rx);
    const ry2 = Math.max(0.25, ry * ry);
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = px - cx;
        const dy = py - cy;
        if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1.0) {
          if (!onlyEmpty || this.get(px, py) === EMPTY) {
            this.set(px, py, color);
          }
        }
      }
    }
  }

  public shadedEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    p: Pick<CreaturePalette, 'shadow' | 'base' | 'highlight'>
  ): void {
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    const rx2 = Math.max(0.25, rx * rx);
    const ry2 = Math.max(0.25, ry * ry);
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = px - cx;
        const dy = py - cy;
        const d = (dx * dx) / rx2 + (dy * dy) / ry2;
        if (d <= 1.0) {
          const light = -dx / Math.max(1, rx) * 0.48 - dy / Math.max(1, ry) * 0.62;
          const col = light > 0.34 ? p.highlight : light < -0.26 ? p.shadow : p.base;
          this.set(px, py, col);
        }
      }
    }
  }

  public line(x0: number, y0: number, x1: number, y1: number, color: string, thick = 1): void {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = Math.round(x0 + (x1 - x0) * t);
      const py = Math.round(y0 + (y1 - y0) * t);
      if (thick <= 1) {
        this.set(px, py, color);
      } else {
        this.rect(px - Math.floor(thick / 2), py - Math.floor(thick / 2), thick, thick, color);
      }
    }
  }

  /** Applies crisp 4-connected selective colored outline (sel-out) around filled silhouette pixels. */
  public applySelOut(outlineColor: string): void {
    const mark: Array<[number, number]> = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.get(x, y) !== EMPTY) {
          continue;
        }
        if (
          this.get(x - 1, y) !== EMPTY ||
          this.get(x + 1, y) !== EMPTY ||
          this.get(x, y - 1) !== EMPTY ||
          this.get(x, y + 1) !== EMPTY
        ) {
          mark.push([x, y]);
        }
      }
    }
    for (const [x, y] of mark) {
      this.set(x, y, outlineColor);
    }
  }

  public flushToCanvas(canvas: HTMLCanvasElement): void {
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.w, this.h);
    for (let y = 0; y < this.h; y += 1) {
      const row = y * this.w;
      for (let x = 0; x < this.w; x += 1) {
        const col = this.cells[row + x];
        if (col !== EMPTY) {
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

/* ============================================================================
 * ENEMY PIXEL PAINTERS (24x24 & 28x28, 4-frame animation, feet flush at h-2)
 * ============================================================================ */

function paintSlime(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const squashX = frame === 1 ? 1.5 : frame === 2 ? -1.4 : frame === 3 ? 0.6 : 0;
  const squashY = frame === 1 ? -1.4 : frame === 2 ? 1.8 : frame === 3 ? -0.5 : 0;
  const hopLift = frame === 2 ? -3 : frame === 3 ? -1 : 0;
  const rx = 7.4 + squashX;
  const ry = 5.6 + squashY;
  const baseY = 22 + hopLift;
  const cy = baseY - ry + 0.8;

  // Dome body (flatter bottom, rounded top)
  for (let py = Math.floor(cy - ry); py <= baseY; py += 1) {
    const dy = (py - cy) / ry;
    const widthFactor = dy > 0 ? Math.sqrt(Math.max(0, 1 - dy * dy * 0.55)) : Math.sqrt(Math.max(0, 1 - dy * dy));
    const halfW = rx * widthFactor;
    for (let px = Math.ceil(cx - halfW); px <= Math.floor(cx + halfW); px += 1) {
      const nx = (px - cx) / Math.max(1, rx);
      const light = -nx * 0.45 - dy * 0.65;
      const col =
        py >= baseY - 1
          ? p.secondaryShadow
          : light > 0.36
            ? p.highlight
            : light < -0.22
              ? p.shadow
              : p.base;
      buf.set(px, py, col);
    }
  }

  // Translucent inner core & specular shine bubble
  buf.ellipse(cx, cy + 1, Math.max(2, rx * 0.36), Math.max(1.6, ry * 0.34), p.secondary);
  buf.rect(cx - Math.round(rx * 0.48), Math.round(cy - ry * 0.56), 2, 2, p.accent);
  buf.set(cx - Math.round(rx * 0.48) + 2, Math.round(cy - ry * 0.56) - 1, p.highlight);

  // Variant crests
  const topY = Math.round(cy - ry);
  if (profile.variant === 'forest') {
    buf.rect(cx - 1, topY - 2, 2, 2, '#15803d');
    buf.rect(cx + 1, topY - 3, 2, 2, '#86efac');
    buf.set(cx - 2, topY - 2, '#4ade80');
  } else if (profile.variant === 'fire') {
    const flicker = frame % 2 === 0 ? 0 : 1;
    buf.rect(cx - 1, topY - 3 - flicker, 2, 3, p.accent);
    buf.set(cx + 2, topY - 2 + flicker, p.highlight);
    buf.set(cx - 3, topY - 1, p.base);
  } else if (profile.variant === 'frost') {
    buf.line(cx, topY - 3, cx, topY, p.accent);
    buf.set(cx - 2, topY - 2, p.highlight);
    buf.set(cx + 2, topY - 2, p.highlight);
  } else if (profile.variant === 'spark') {
    const j = frame % 2 === 0 ? -1 : 1;
    buf.set(cx - 2 + j, topY - 3, p.accent);
    buf.set(cx - 1 + j, topY - 2, p.highlight);
    buf.set(cx + 2 - j, topY - 2, p.accent);
  }

  // Expressive eyes
  const eyeY = Math.round(cy + 0.5);
  buf.rect(cx - 4, eyeY, 2, 2, p.outline);
  buf.rect(cx + 1, eyeY, 2, 2, p.outline);
  buf.set(cx - 4, eyeY, p.eyeGlow);
  buf.set(cx + 1, eyeY, p.eyeGlow);

  buf.applySelOut(p.outline);
}

function paintBat(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const bob = frame === 1 ? -2 : frame === 3 ? 1 : 0;
  const cy = 12 + bob;

  // Articulated flapping wing membranes
  const wingTipY = frame === 0 ? cy - 4 : frame === 1 ? cy - 7 : frame === 2 ? cy + 1 : cy + 4;
  const wingMidY = frame === 0 ? cy - 2 : frame === 1 ? cy - 4 : frame === 2 ? cy : cy + 2;

  for (const dir of [-1, 1] as const) {
    // Wing bone
    buf.line(cx + dir * 2, cy - 1, cx + dir * 6, wingMidY, p.highlight);
    buf.line(cx + dir * 6, wingMidY, cx + dir * 10, wingTipY, p.base);
    // Wing membrane fill
    for (let step = 3; step <= 9; step += 1) {
      const t = (step - 3) / 6;
      const top = Math.round(cy - 1 + (wingTipY - (cy - 1)) * t);
      const bottom = Math.round(cy + 3 + (wingTipY + 3 - (cy + 3)) * t - (step % 2));
      for (let y = Math.min(top, bottom); y <= Math.max(top, bottom); y += 1) {
        buf.set(cx + dir * step, y, y === top ? p.base : step > 7 ? p.secondary : p.shadow);
      }
    }
  }

  // Sculpted furry body & ears
  buf.shadedEllipse(cx, cy, 3.4, 4.0, p);
  buf.rect(cx - 3, cy - 6, 2, 3, p.base);
  buf.set(cx - 2, cy - 5, p.accent);
  buf.rect(cx + 1, cy - 6, 2, 3, p.base);
  buf.set(cx + 1, cy - 5, p.accent);

  // Glowing eyes & tiny fangs
  buf.set(cx - 2, cy - 1, p.eyeGlow);
  buf.set(cx + 1, cy - 1, p.eyeGlow);
  buf.set(cx - 1, cy + 1, '#f8fafc');
  buf.set(cx + 1, cy + 1, '#f8fafc');

  // Tiny tucked feet
  buf.set(cx - 1, cy + 4, p.secondaryShadow);
  buf.set(cx + 1, cy + 4, p.secondaryShadow);

  buf.applySelOut(p.outline);
}

function paintSpider(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const bob = frame % 2 === 0 ? 0 : -1;
  const bodyY = 16 + bob;

  // 8 jointed pixel legs alternating gait
  const offsets = [
    { dx: -4, kneeX: -8, footX: -10, lift: frame === 0 || frame === 2 ? -2 : 0 },
    { dx: -3, kneeX: -6, footX: -8, lift: frame === 1 || frame === 3 ? -2 : 0 },
    { dx: -1, kneeX: -4, footX: -5, lift: frame === 0 || frame === 2 ? -1 : 0 },
    { dx: 1, kneeX: 4, footX: 5, lift: frame === 1 || frame === 3 ? -1 : 0 },
    { dx: 3, kneeX: 6, footX: 8, lift: frame === 0 || frame === 2 ? -2 : 0 },
    { dx: 4, kneeX: 8, footX: 10, lift: frame === 1 || frame === 3 ? -2 : 0 },
  ];

  for (const leg of offsets) {
    const kneeY = bodyY - 3 + leg.lift;
    const footY = 22 + Math.min(0, leg.lift);
    buf.line(cx + leg.dx, bodyY, cx + leg.kneeX, kneeY, p.highlight);
    buf.line(cx + leg.kneeX, kneeY, cx + leg.footX, footY, p.shadow);
  }

  // Patterned venomous abdomen (back/right)
  buf.shadedEllipse(cx + 3, bodyY - 2, 4.6, 3.8, p);
  buf.rect(cx + 2, bodyY - 4, 2, 2, p.accent);
  buf.set(cx + 4, bodyY - 2, p.accent);
  buf.set(cx + 1, bodyY - 1, p.highlight);

  // Cephalothorax head (front/left)
  buf.shadedEllipse(cx - 3, bodyY, 3.2, 2.8, p);

  // Multi-eye cluster & venomous fangs
  buf.set(cx - 5, bodyY - 1, p.eyeGlow);
  buf.set(cx - 3, bodyY - 1, p.eyeGlow);
  buf.set(cx - 4, bodyY - 2, p.eyeGlow);
  buf.set(cx - 6, bodyY + 1, p.accent);
  buf.set(cx - 4, bodyY + 2, p.accent);

  buf.applySelOut(p.outline);
}

function paintWolf(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const bodyBob = frame === 1 || frame === 3 ? -1 : 0;

  // Tail (right side, wagging)
  const tailY = 12 + (frame % 2 === 0 ? -1 : 1) + bodyBob;
  buf.line(17, 14 + bodyBob, 21, tailY, p.base, 2);
  buf.set(21, tailY - 1, p.highlight);
  if (profile.variant === 'shadow') {
    buf.set(22, tailY - 2, p.accent);
  }

  // Far legs
  buf.line(8, 17 + bodyBob, 7 - stride, 22, p.secondaryShadow, 2);
  buf.line(15, 17 + bodyBob, 16 + stride, 22, p.secondaryShadow, 2);

  // Sculpted quadruped torso & fluffy mane/ruff
  buf.shadedEllipse(12, 14 + bodyBob, 5.8, 3.3, p);
  buf.shadedEllipse(8, 13 + bodyBob, 3.4, 3.2, p);

  // Near legs
  buf.line(9, 17 + bodyBob, 10 + stride, 22, p.base, 2);
  buf.line(16, 17 + bodyBob, 15 - stride, 22, p.base, 2);
  buf.set(10 + stride, 22, p.highlight);
  buf.set(15 - stride, 22, p.highlight);

  // Head & pointed snout facing left
  buf.shadedEllipse(6, 10 + bodyBob, 3.2, 2.7, p);
  buf.rect(2, 10 + bodyBob, 3, 2, p.base);
  buf.set(2, 10 + bodyBob, p.secondaryShadow);
  // Pointed ears
  buf.rect(6, 6 + bodyBob, 2, 3, p.shadow);
  buf.set(7, 7 + bodyBob, p.highlight);
  buf.rect(8, 7 + bodyBob, 2, 2, p.base);

  // Variant dorsal accents
  if (profile.variant === 'frost') {
    buf.set(11, 10 + bodyBob, p.accent);
    buf.set(14, 10 + bodyBob, p.accent);
  } else if (profile.variant === 'shadow') {
    buf.set(11, 10 + bodyBob, p.accent);
    buf.set(15, 11 + bodyBob, p.accent);
  }

  // Eye glow & fang
  buf.set(5, 9 + bodyBob, p.eyeGlow);
  buf.set(3, 12 + bodyBob, '#f8fafc');

  buf.applySelOut(p.outline);
}

function paintGoblin(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const bob = frame % 2 === 1 ? -1 : 0;

  // Legs
  buf.rect(cx - 3 + stride, 18, 2, 5, p.shadow);
  buf.rect(cx + 1 - stride, 18, 2, 5, p.base);
  buf.rect(cx - 3 + stride, 21, 2, 2, p.secondaryShadow);
  buf.rect(cx + 1 - stride, 21, 2, 2, p.secondaryShadow);

  // Leather tunic torso
  buf.rect(cx - 3, 12 + bob, 6, 6, p.secondary);
  buf.rect(cx - 3, 12 + bob, 2, 5, p.accent);
  buf.rect(cx - 3, 16 + bob, 6, 1, p.secondaryShadow);
  buf.set(cx, 16 + bob, '#fbbf24');

  // Head & iconic long pointed goblin ears
  buf.shadedEllipse(cx, 8 + bob, 3.6, 3.2, p);
  buf.line(cx - 4, 8 + bob, cx - 7, 6 + bob, p.base);
  buf.line(cx + 4, 8 + bob, cx + 7, 6 + bob, p.highlight);
  buf.set(cx - 6, 6 + bob, p.shadow);
  buf.set(cx + 6, 6 + bob, p.base);

  // Expressive eyes & mischievous grin
  buf.set(cx - 2, 8 + bob, p.eyeGlow);
  buf.set(cx + 1, 8 + bob, p.eyeGlow);
  buf.rect(cx - 1, 10 + bob, 3, 1, p.secondaryShadow);

  // Weapon arm (notched rusty dagger swinging forward)
  const swing = frame === 2 ? -2 : frame === 1 ? -1 : 0;
  buf.rect(cx - 5, 13 + bob, 2, 3, p.base);
  buf.line(cx - 6, 13 + bob + swing, cx - 8, 8 + bob + swing, '#cbd5e1');
  buf.set(cx - 8, 7 + bob + swing, '#f8fafc');
  buf.set(cx - 6, 14 + bob + swing, p.secondaryShadow);

  // Small wooden buckler on right arm
  buf.shadedEllipse(cx + 5, 14 + bob, 2.2, 2.8, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.accent,
  });

  buf.applySelOut(p.outline);
}

function paintSkeleton(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const bob = frame % 2 === 1 ? -1 : 0;

  // Bony legs
  buf.line(cx - 2, 17, cx - 3 + stride, 22, p.shadow);
  buf.line(cx + 2, 17, cx + 3 - stride, 22, p.base);
  buf.set(cx - 3 + stride, 22, p.highlight);
  buf.set(cx + 3 - stride, 22, p.highlight);

  // Pelvis & spine + ribcage
  buf.rect(cx - 2, 16 + bob, 5, 2, p.shadow);
  buf.rect(cx, 11 + bob, 1, 6, p.shadow);
  buf.rect(cx - 3, 11 + bob, 7, 1, p.highlight);
  buf.rect(cx - 2, 13 + bob, 5, 1, p.base);
  buf.rect(cx - 2, 15 + bob, 5, 1, p.shadow);

  // Dark tattered shoulder cloak
  buf.rect(cx - 4, 11 + bob, 2, 3, p.secondary);
  buf.rect(cx + 3, 11 + bob, 2, 3, p.secondary);

  // Sculpted skull
  buf.shadedEllipse(cx, 7 + bob, 3.6, 3.2, p);
  buf.rect(cx - 2, 9 + bob, 5, 2, p.shadow);
  // Hollow dark sockets with glowing arcane pupils
  buf.rect(cx - 3, 6 + bob, 2, 2, p.secondaryShadow);
  buf.rect(cx + 1, 6 + bob, 2, 2, p.secondaryShadow);
  buf.set(cx - 2, 7 + bob, p.eyeGlow);
  buf.set(cx + 2, 7 + bob, p.eyeGlow);
  // Teeth notches
  buf.set(cx - 1, 10 + bob, p.secondaryShadow);
  buf.set(cx + 1, 10 + bob, p.secondaryShadow);

  // Curved dark blade on left arm
  const swing = frame === 2 ? -2 : 0;
  buf.line(cx - 4, 13 + bob, cx - 6, 15 + bob, p.base);
  buf.line(cx - 6, 14 + bob + swing, cx - 9, 7 + bob + swing, p.secondary);
  buf.line(cx - 7, 12 + bob + swing, cx - 9, 8 + bob + swing, p.accent);

  buf.applySelOut(p.outline);
}

function paintHawk(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const bob = frame === 1 ? -2 : frame === 3 ? 1 : 0;
  const cy = 12 + bob;

  // Swept layered wings
  const wingUp = frame === 1 ? -6 : frame === 0 ? -3 : frame === 2 ? 2 : 4;
  for (const dir of [-1, 1] as const) {
    buf.line(cx + dir * 2, cy - 1, cx + dir * 8, cy + wingUp, p.highlight, 2);
    buf.line(cx + dir * 3, cy + 1, cx + dir * 9, cy + wingUp + 2, p.base, 2);
    buf.set(cx + dir * 10, cy + wingUp + 1, p.accent);
    buf.set(cx + dir * 9, cy + wingUp, p.accent);
  }

  // Tail fan
  buf.rect(cx + 3, cy + 2, 4, 2, p.secondary);
  buf.set(cx + 7, cy + 3, p.accent);

  // Sleek avian body & head
  buf.shadedEllipse(cx, cy, 4.2, 3.0, p);
  buf.shadedEllipse(cx - 4, cy - 2, 2.6, 2.4, p);
  // Hooked golden beak & eye
  buf.rect(cx - 8, cy - 2, 2, 1, p.accent);
  buf.set(cx - 8, cy - 1, '#b45309');
  buf.set(cx - 5, cy - 3, p.eyeGlow);
  // Talons
  buf.set(cx - 1, cy + 3, p.accent);
  buf.set(cx + 1, cy + 3, p.accent);

  buf.applySelOut(p.outline);
}

function paintWisp(buf: PixelBuffer, profile: EnemyVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const cx = 12;
  const bob = frame === 1 ? -2 : frame === 3 ? 1 : 0;
  const cy = 11 + bob;
  const sway = frame === 0 ? -1 : frame === 2 ? 1 : 0;

  // Flowing elemental tail
  buf.shadedEllipse(cx + sway, cy + 5, 3.2, 3.0, p);
  buf.ellipse(cx + sway * 2, cy + 8, 1.8, 2.0, p.shadow);
  buf.set(cx + sway * 2, cy + 10, p.accent);

  // Variant wings / crest / lightning
  if (profile.variant === 'wind') {
    const fl = frame % 2 === 0 ? -2 : 1;
    buf.ellipse(cx - 6, cy - 1 + fl, 3.2, 1.8, p.accent);
    buf.ellipse(cx + 6, cy - 1 + fl, 3.2, 1.8, p.accent);
  } else if (profile.variant === 'storm') {
    const j = frame % 2 === 0 ? 0 : 1;
    buf.line(cx - 7, cy - 3 + j, cx - 5, cy + 1, p.accent);
    buf.line(cx + 7, cy - 2 - j, cx + 5, cy + 2, p.accent);
  } else if (profile.variant === 'ice') {
    buf.line(cx - 6, cy - 2, cx - 3, cy + 1, p.accent);
    buf.line(cx + 6, cy - 2, cx + 3, cy + 1, p.accent);
    buf.line(cx, cy - 7, cx, cy - 4, p.accent);
  } else {
    // water wave crest
    buf.line(cx - 5, cy - 2, cx - 2, cy - 5, p.highlight);
    buf.line(cx + 5, cy - 2, cx + 2, cy - 5, p.highlight);
  }

  // Radiant core torso/head
  buf.shadedEllipse(cx, cy, 4.6, 4.5, p);
  buf.ellipse(cx, cy - 1, 2.4, 2.2, p.highlight);
  buf.set(cx - 2, cy - 1, p.eyeGlow);
  buf.set(cx + 1, cy - 1, p.eyeGlow);

  buf.applySelOut(p.outline);
}

function paintGolemOrSentinel(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = 14;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const heave = frame === 2 ? -1 : 0;
  const isSentinel = profile.archetype === 'sentinel';

  // Heavy pillar legs flush at y=26 (sel-out at y=27)
  buf.rect(cx - 6, 20 + Math.max(0, stride), 4, 7 - Math.max(0, stride), p.shadow);
  buf.rect(cx - 6, 20 + Math.max(0, stride), 2, 6 - Math.max(0, stride), p.base);
  buf.rect(cx + 2, 20 + Math.max(0, -stride), 4, 7 - Math.max(0, -stride), p.shadow);
  buf.rect(cx + 2, 20 + Math.max(0, -stride), 2, 6 - Math.max(0, -stride), p.base);

  // Massive armored torso
  buf.shadedEllipse(cx, 15 + heave, 6.8, 6.2, p);
  // Chest plates & elemental core/fissures
  buf.rect(cx - 4, 12 + heave, 8, 5, p.secondary);
  buf.rect(cx - 2, 13 + heave, 4, 3, p.accent);
  buf.set(cx - 1, 13 + heave, p.eyeGlow);
  if (profile.variant === 'magma') {
    buf.line(cx - 5, 16 + heave, cx - 2, 14 + heave, p.accent);
    buf.line(cx + 5, 16 + heave, cx + 2, 14 + heave, p.accent);
  } else if (profile.variant === 'rock') {
    buf.rect(cx - 6, 10 + heave, 3, 2, p.accent);
    buf.rect(cx + 3, 11 + heave, 3, 2, p.accent);
  }

  // Heavy pauldrons & fist arms
  const armLiftL = frame === 2 ? -2 : frame === 1 ? 1 : 0;
  const armLiftR = frame === 2 ? -1 : frame === 3 ? 1 : 0;
  buf.shadedEllipse(cx - 9, 13 + heave + armLiftL, 3.2, 3.0, p);
  buf.rect(cx - 11, 15 + heave + armLiftL, 4, 6, p.shadow);
  buf.rect(cx - 11, 15 + heave + armLiftL, 2, 5, p.base);
  buf.shadedEllipse(cx + 9, 13 + heave + armLiftR, 3.2, 3.0, p);
  buf.rect(cx + 7, 15 + heave + armLiftR, 4, 6, p.shadow);
  buf.rect(cx + 7, 15 + heave + armLiftR, 2, 5, p.base);

  // Shoulder crystal spires / storm coils
  if (profile.variant === 'crystal' || isSentinel) {
    buf.line(cx - 9, 9 + heave, cx - 11, 5 + heave, p.accent, 2);
    buf.line(cx + 9, 9 + heave, cx + 11, 5 + heave, p.accent, 2);
    buf.set(cx - 11, 4 + heave, p.eyeGlow);
    buf.set(cx + 11, 4 + heave, p.eyeGlow);
  }

  // Head / Visor helm
  buf.shadedEllipse(cx, 7 + heave, 4.4, 3.5, p);
  if (isSentinel) {
    // Crowned sentinel horns
    buf.line(cx - 3, 4 + heave, cx - 5, 2 + heave, p.accent);
    buf.line(cx + 3, 4 + heave, cx + 5, 2 + heave, p.accent);
    buf.set(cx, 3 + heave, p.eyeGlow);
  }
  // Glowing visor slit
  buf.rect(cx - 3, 7 + heave, 6, 2, p.secondaryShadow);
  buf.rect(cx - 2, 7 + heave, 4, 1, p.eyeGlow);
  if (profile.isMiniBoss) {
    buf.set(cx, 8 + heave, p.accent);
  }

  buf.applySelOut(p.outline);
}

/* ============================================================================
 * ANIMAL PIXEL PAINTERS (20x20 & 24x24, 4-frame animation, feet flush at h-2)
 * ============================================================================ */

function paintChicken(buf: PixelBuffer, profile: AnimalVisualProfile, frame: CreatureAnimFrame4): void {
  const p = profile.palette;
  const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const step = frame === 1 ? 1 : frame === 3 ? -1 : 0;

  // Golden legs flush at y=18
  buf.line(8, 15, 8 + step, 18, p.secondary);
  buf.line(11, 15, 11 - step, 18, p.secondary);
  buf.set(7 + step, 18, p.secondaryShadow);
  buf.set(10 - step, 18, p.secondaryShadow);

  // Plump body & tail feathers
  buf.shadedEllipse(10, 12 + bob, 4.6, 3.6, p);
  buf.rect(14, 9 + bob, 3, 3, p.highlight);
  buf.set(16, 8 + bob, p.base);
  // Tucked wing
  buf.ellipse(11, 12 + bob + (frame === 2 ? -1 : 0), 2.5, 1.6, p.shadow);

  // Head, red comb & golden beak facing left
  buf.shadedEllipse(6, 9 + bob, 2.7, 2.6, p);
  buf.rect(5, 5 + bob, 3, 2, p.accent);
  buf.set(6, 4 + bob, p.accent);
  buf.rect(2, 9 + bob, 2, 2, p.secondary);
  buf.set(4, 11 + bob, p.accent);
  // Eye + bright glint
  buf.set(5, 8 + bob, p.eyeGlow);
  buf.set(6, 8 + bob, '#ffffff');

  buf.applySelOut(p.outline);
}

function paintQuadrupedAnimal(
  buf: PixelBuffer,
  profile: AnimalVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const bob = frame === 1 || frame === 3 ? -1 : 0;

  // Tail
  buf.line(18, 13 + bob, 20, 15 + (frame % 2), p.secondary);
  if (profile.archetype === 'fire_ram') {
    buf.set(20, 14, p.accent);
  }

  // Far legs flush at y=22
  buf.rect(8 - stride, 17 + bob, 2, 6 - bob, p.secondaryShadow);
  buf.rect(15 + stride, 17 + bob, 2, 6 - bob, p.secondaryShadow);

  // Body torso
  const bodyRy = profile.archetype === 'water_deer' ? 3.2 : 4.1;
  buf.shadedEllipse(13, 14 + bob, 5.8, bodyRy, p);

  // Species flank markings
  if (profile.archetype === 'cow') {
    buf.ellipse(14, 13 + bob, 2.3, 1.8, p.secondary);
    buf.ellipse(10, 15 + bob, 1.6, 1.3, p.secondary);
  } else if (profile.archetype === 'fire_ram') {
    buf.rect(10, 10 + bob, 6, 2, p.highlight);
    buf.set(12, 9 + bob, p.accent);
    buf.set(15, 10 + bob, p.accent);
  } else if (profile.archetype === 'water_deer') {
    buf.set(12, 12 + bob, p.accent);
    buf.set(15, 13 + bob, p.accent);
    buf.set(17, 12 + bob, p.accent);
  } else if (profile.archetype === 'cloud_goat') {
    buf.ellipse(11, 11 + bob, 2.5, 1.8, p.highlight);
    buf.ellipse(15, 11 + bob, 2.5, 1.8, p.highlight);
  }

  // Near legs
  buf.rect(9 + stride, 17 + bob, 2, 6 - bob, p.base);
  buf.rect(16 - stride, 17 + bob, 2, 6 - bob, p.base);
  buf.rect(9 + stride, 21, 2, 2, p.secondaryShadow);
  buf.rect(16 - stride, 21, 2, 2, p.secondaryShadow);

  // Neck & Head facing left
  const headY = profile.archetype === 'water_deer' ? 8 + bob : 10 + bob;
  buf.rect(6, headY + 1, 3, 4, p.base);
  buf.shadedEllipse(6, headY, 3.2, 2.8, p);

  // Muzzle / Horns / Antlers
  if (profile.archetype === 'cow') {
    buf.rect(2, headY + 1, 3, 2, p.accent);
    buf.line(6, headY - 3, 5, headY - 5, '#fef3c7');
    buf.line(8, headY - 3, 9, headY - 5, '#fef3c7');
  } else if (profile.archetype === 'fire_ram') {
    buf.line(7, headY - 3, 10, headY - 4, p.accent);
    buf.line(10, headY - 4, 10, headY - 1, p.highlight);
    buf.set(8, headY - 1, p.accent);
  } else if (profile.archetype === 'water_deer') {
    buf.line(6, headY - 3, 5, headY - 6, p.accent);
    buf.set(4, headY - 5, '#ffffff');
    buf.line(8, headY - 3, 10, headY - 6, p.accent);
    buf.set(11, headY - 5, '#ffffff');
  } else if (profile.archetype === 'cloud_goat') {
    buf.line(7, headY - 3, 9, headY - 6, p.accent);
    buf.set(4, headY + 3, p.highlight); // little goat beard
  }

  // Eye with glint
  buf.set(5, headY - 1, p.eyeGlow);
  buf.set(6, headY - 1, '#ffffff');

  buf.applySelOut(p.outline);
}

function paintCrystalBeetle(
  buf: PixelBuffer,
  profile: AnimalVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const bob = frame % 2 === 1 ? -1 : 0;
  const shift = frame === 1 || frame === 3 ? 1 : 0;

  // 6 scuttling crystal legs flush at y=18
  buf.line(6, 15, 5 + shift, 18, p.secondary);
  buf.line(10, 15, 10 - shift, 18, p.secondary);
  buf.line(14, 15, 15 + shift, 18, p.secondary);

  // Faceted prismatic shell
  buf.shadedEllipse(11, 12 + bob, 5.4, 4.0, p);
  buf.line(9, 8 + bob, 13, 8 + bob, p.accent);
  buf.line(10, 7 + bob, 12, 7 + bob, '#ffffff');
  buf.rect(8, 10 + bob, 2, 2, p.highlight);
  buf.rect(12, 11 + bob, 2, 2, p.accent);

  // Head, antennae & glowing eye
  buf.shadedEllipse(5, 13 + bob, 2.3, 2.2, p);
  buf.line(4, 11 + bob, 2, 8 + bob, p.accent);
  buf.set(2, 8 + bob, '#ffffff');
  buf.set(4, 12 + bob, p.eyeGlow);

  buf.applySelOut(p.outline);
}

/* ============================================================================
 * BOSS PIXEL PAINTERS (64x64, 4 frames x Phase 1 / Phase 2 Enraged)
 * ============================================================================ */

function paintRootColossusBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const heave = frame === 1 ? -1 : frame === 2 ? -2 : frame === 3 ? 1 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Spreading ancient root legs anchored at y=62
  buf.line(cx - 10, 44 + heave, cx - 18, 61, p.shadow, 5);
  buf.line(cx - 10, 44 + heave, cx - 17, 61, p.base, 3);
  buf.line(cx + 10, 44 + heave, cx + 18, 61, p.shadow, 5);
  buf.line(cx + 10, 44 + heave, cx + 17, 61, p.base, 3);
  buf.line(cx - 3, 46 + heave, cx - 5, 62, p.base, 4);
  buf.line(cx + 3, 46 + heave, cx + 5, 62, p.shadow, 4);

  // Massive gnarled trunk torso
  buf.shadedEllipse(cx, 35 + heave, 15, 16, p);
  // Bark vertical ridges
  for (const dx of [-9, -4, 4, 9]) {
    buf.line(cx + dx, 24 + heave, cx + dx + (dx < 0 ? -2 : 2), 48 + heave, p.shadow, 2);
  }

  // Mossy ancient canopy shoulders & crown
  buf.shadedEllipse(cx - 15, 22 + heave, 9, 7, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.accent,
  });
  buf.shadedEllipse(cx + 15, 22 + heave, 9, 7, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.accent,
  });
  buf.shadedEllipse(cx, 13 + heave, 14, 8, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.accent,
  });
  // Branch horns
  buf.line(cx - 11, 14 + heave, cx - 20, 6 + heave, p.base, 3);
  buf.line(cx + 11, 14 + heave, cx + 20, 6 + heave, p.base, 3);
  buf.set(cx - 21, 5 + heave, coreCol);
  buf.set(cx + 21, 5 + heave, coreCol);

  // Heavy root arms (raise on telegraph/attack frames 2 & 3)
  const armLift = frame === 2 ? -5 : frame === 3 ? 3 : frame === 1 ? -2 : 0;
  buf.line(cx - 16, 28 + heave, cx - 25, 39 + heave + armLift, p.base, 6);
  buf.shadedEllipse(cx - 25, 43 + heave + armLift, 5, 5, p);
  buf.line(cx + 16, 28 + heave, cx + 25, 39 + heave - Math.round(armLift * 0.5), p.base, 6);
  buf.shadedEllipse(cx + 25, 43 + heave - Math.round(armLift * 0.5), 5, 5, p);
  // Glowing vine wraps
  buf.line(cx - 24, 38 + heave + armLift, cx - 20, 44 + heave + armLift, coreCol, 2);
  buf.line(cx + 24, 38 + heave - Math.round(armLift * 0.5), cx + 20, 44 + heave - Math.round(armLift * 0.5), coreCol, 2);

  // Heartwood emerald rune core
  buf.ellipse(cx, 36 + heave, 5.5, 6.5, p.secondaryShadow);
  buf.ellipse(cx, 36 + heave, 3.8, 4.8, coreCol);
  buf.ellipse(cx, 35 + heave, 2, 2.5, enraged ? '#ffffff' : p.eyeGlow);

  // Carved bark face & glowing eyes
  buf.rect(cx - 7, 21 + heave, 5, 3, p.outline);
  buf.rect(cx + 2, 21 + heave, 5, 3, p.outline);
  buf.rect(cx - 6, 22 + heave, 3, 2, eyeCol);
  buf.rect(cx + 3, 22 + heave, 3, 2, eyeCol);
  if (enraged) {
    // Phase 2 flaring eye trails & aura motes
    buf.line(cx - 7, 21 + heave, cx - 10, 19 + heave, eyeCol);
    buf.line(cx + 7, 21 + heave, cx + 10, 19 + heave, eyeCol);
    buf.rect(cx - 4, 27 + heave, 8, 2, coreCol);
  } else {
    buf.rect(cx - 4, 27 + heave, 8, 2, p.outline);
  }

  buf.applySelOut(p.outline);
}

function paintFlameOrFrostOrStormLordBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const heave = frame === 1 ? -1 : frame === 2 ? -3 : frame === 3 ? 1 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;
  const isStorm = profile.archetype === 'storm_titan';
  const isFrost = profile.archetype === 'frost_monarch';

  // Armored greaves anchored at y=62
  buf.rect(cx - 14, 46 + heave, 9, 16 - heave, p.shadow);
  buf.rect(cx - 13, 46 + heave, 5, 15 - heave, p.base);
  buf.rect(cx + 5, 46 + heave, 9, 16 - heave, p.shadow);
  buf.rect(cx + 6, 46 + heave, 5, 15 - heave, p.base);
  buf.rect(cx - 15, 59, 11, 3, p.secondary);
  buf.rect(cx + 4, 59, 11, 3, p.secondary);

  // Flowing elemental mantle behind torso
  buf.shadedEllipse(cx, 38 + heave, 18, 17, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.shadow,
  });

  // Heavy breastplate torso
  buf.shadedEllipse(cx, 34 + heave, 14, 14, p);
  // Reactor / molten chest emblem
  buf.ellipse(cx, 33 + heave, 5.5, 5.5, p.secondaryShadow);
  buf.ellipse(cx, 33 + heave, 3.6, 3.6, coreCol);
  buf.set(cx, 32 + heave, '#ffffff');
  if (enraged) {
    buf.line(cx - 10, 34 + heave, cx - 5, 33 + heave, coreCol, 2);
    buf.line(cx + 10, 34 + heave, cx + 5, 33 + heave, coreCol, 2);
  }

  // Towering horned pauldrons
  const armLift = frame === 2 ? -5 : frame === 3 ? 3 : 0;
  buf.shadedEllipse(cx - 18, 25 + heave, 8, 7, p);
  buf.shadedEllipse(cx + 18, 25 + heave, 8, 7, p);
  // Shoulder spikes / Tesla spires / Ice blades
  buf.line(cx - 21, 20 + heave, cx - 26, 10 + heave, isStorm ? coreCol : p.highlight, 3);
  buf.line(cx + 21, 20 + heave, cx + 26, 10 + heave, isStorm ? coreCol : p.highlight, 3);
  if (isStorm) {
    const arcY = 12 + heave + (frame % 2 === 0 ? -2 : 2);
    buf.line(cx - 25, 11 + heave, cx - 12, arcY, coreCol, 1);
    buf.line(cx + 25, 11 + heave, cx + 12, arcY, coreCol, 1);
  }

  // Massive gauntleted arms + elemental weapon on right hand
  buf.line(cx - 20, 29 + heave, cx - 24, 42 + heave + armLift, p.base, 6);
  buf.shadedEllipse(cx - 24, 45 + heave + armLift, 5, 5, p);
  buf.line(cx + 20, 29 + heave, cx + 24, 42 + heave - armLift, p.base, 6);
  buf.shadedEllipse(cx + 24, 45 + heave - armLift, 5, 5, p);
  // Right hand elemental blade/scepter
  const wY = 44 + heave - armLift;
  buf.line(cx + 24, wY - 16, cx + 27, wY + 10, p.secondary, 3);
  buf.line(cx + 24, wY - 22, cx + 25, wY - 6, coreCol, 4);
  buf.line(cx + 24, wY - 22, cx + 24, wY - 10, '#ffffff', 1);

  // Crowned helm & horns
  buf.shadedEllipse(cx, 17 + heave, 9, 8, p);
  if (isFrost) {
    // Jagged glacial crown
    buf.line(cx - 6, 10 + heave, cx - 9, 3 + heave, p.accent, 2);
    buf.line(cx, 9 + heave, cx, 2 + heave, '#ffffff', 3);
    buf.line(cx + 6, 10 + heave, cx + 9, 3 + heave, p.accent, 2);
  } else {
    // Sweeping demon/titan horns + crown flame
    buf.line(cx - 7, 13 + heave, cx - 15, 5 + heave, p.secondary, 3);
    buf.line(cx + 7, 13 + heave, cx + 15, 5 + heave, p.secondary, 3);
    buf.ellipse(cx, 8 + heave - (frame % 2), 4.5, 4.5, coreCol);
    buf.ellipse(cx, 9 + heave, 2.5, 2.5, '#ffffff');
  }

  // Visor & blazing eyes
  buf.rect(cx - 6, 16 + heave, 12, 4, p.secondaryShadow);
  buf.rect(cx - 5, 17 + heave, 3, 2, eyeCol);
  buf.rect(cx + 2, 17 + heave, 3, 2, eyeCol);
  if (enraged) {
    buf.set(cx - 6, 16 + heave, eyeCol);
    buf.set(cx + 5, 16 + heave, eyeCol);
  }

  if (profile.isEcho) {
    // Echo void astral rings
    buf.rect(cx - 28, 30 + (frame % 2) * 2, 2, 6, '#e879f9');
    buf.rect(cx + 26, 30 - (frame % 2) * 2, 2, 6, '#e879f9');
  }

  buf.applySelOut(p.outline);
}

function paintTidalSerpentBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const wave = frame === 1 ? -2 : frame === 3 ? 2 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Churning sea foam base anchored at y=62
  buf.shadedEllipse(cx, 56, 22, 6, {
    shadow: p.shadow,
    base: p.highlight,
    highlight: '#ffffff',
  });

  // Coiled leviathan body S-curve
  buf.shadedEllipse(cx + 8 + wave, 48, 12, 8, p);
  buf.shadedEllipse(cx - 7 - wave, 40, 11, 8, p);
  buf.shadedEllipse(cx + 2, 28 + Math.round(wave * 0.5), 11, 10, p);

  // Sweeping coral pectoral fins
  const finLift = frame === 2 ? -4 : frame === 1 ? -2 : 1;
  buf.line(cx - 10, 30, cx - 25, 22 + finLift, p.highlight, 4);
  buf.line(cx - 10, 33, cx - 24, 30 + finLift, p.base, 4);
  buf.line(cx + 12, 30, cx + 25, 22 - finLift, p.highlight, 4);
  buf.line(cx + 12, 33, cx + 24, 30 - finLift, p.base, 4);

  // Glowing abyssal pearl core on chest
  buf.ellipse(cx + 2, 31, 4.5, 4.5, p.secondaryShadow);
  buf.ellipse(cx + 2, 31, 3.0, 3.0, coreCol);
  buf.set(cx + 1, 30, '#ffffff');

  // Sculpted serpent head & royal aquatic crest
  const headY = 16 + Math.round(wave * 0.5);
  buf.shadedEllipse(cx - 2, headY, 10, 8, p);
  // Coral horns/crest
  buf.line(cx - 7, headY - 6, cx - 13, headY - 12, p.accent, 2);
  buf.line(cx, headY - 7, cx, headY - 13, coreCol, 3);
  buf.line(cx + 6, headY - 6, cx + 12, headY - 12, p.accent, 2);

  // Fierce eyes & sea whiskers
  buf.rect(cx - 7, headY - 1, 4, 2, eyeCol);
  buf.rect(cx + 1, headY - 1, 4, 2, eyeCol);
  buf.line(cx - 10, headY + 3, cx - 18, headY + 7 + wave, coreCol, 1);
  buf.line(cx + 8, headY + 3, cx + 16, headY + 7 - wave, coreCol, 1);

  buf.applySelOut(p.outline);
}

function paintStoneTitanBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const heave = frame === 2 ? -2 : frame === 3 ? 2 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Massive monolithic pillar legs flush at y=62
  buf.rect(cx - 16, 46, 12, 16, p.shadow);
  buf.rect(cx - 15, 46, 6, 15, p.base);
  buf.rect(cx + 4, 46, 12, 16, p.shadow);
  buf.rect(cx + 5, 46, 6, 15, p.base);

  // Towering cliff-rock torso
  buf.shadedEllipse(cx, 32 + heave, 17, 17, p);
  // Jagged shoulder boulders
  buf.shadedEllipse(cx - 19, 23 + heave, 9, 8, p);
  buf.shadedEllipse(cx + 19, 23 + heave, 9, 8, p);
  // Moss/rune veins across shoulders & chest
  buf.line(cx - 19, 17 + heave, cx - 12, 23 + heave, coreCol, 2);
  buf.line(cx + 19, 17 + heave, cx + 12, 23 + heave, coreCol, 2);

  // Giant boulder fists
  const slam = frame === 2 ? -5 : frame === 3 ? 4 : 0;
  buf.shadedEllipse(cx - 24, 42 + heave + slam, 7, 8, p);
  buf.shadedEllipse(cx + 24, 42 + heave - Math.round(slam * 0.5), 7, 8, p);

  // Carved glowing earth rune core
  buf.rect(cx - 6, 28 + heave, 12, 10, p.secondaryShadow);
  buf.line(cx, 29 + heave, cx, 37 + heave, coreCol, 2);
  buf.line(cx - 4, 33 + heave, cx + 4, 33 + heave, coreCol, 2);
  if (enraged) {
    buf.ellipse(cx, 33 + heave, 4, 4, '#ffffff');
  }

  // Monolith head & glowing rune eyes
  buf.rect(cx - 9, 10 + heave, 18, 12, p.base);
  buf.rect(cx - 9, 10 + heave, 18, 3, p.highlight);
  buf.rect(cx - 7, 15 + heave, 14, 3, p.secondaryShadow);
  buf.rect(cx - 6, 16 + heave, 4, 2, eyeCol);
  buf.rect(cx + 2, 16 + heave, 4, 2, eyeCol);

  buf.applySelOut(p.outline);
}

function paintWingedTempestBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const bob = frame === 1 ? -3 : frame === 3 ? 2 : 0;
  const wingFlap = frame === 0 ? -4 : frame === 1 ? -10 : frame === 2 ? 2 : 7;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Sweeping layered sky-seraph wings
  for (const dir of [-1, 1] as const) {
    buf.line(cx + dir * 7, 24 + bob, cx + dir * 28, 14 + bob + wingFlap, p.highlight, 6);
    buf.line(cx + dir * 8, 29 + bob, cx + dir * 26, 23 + bob + wingFlap, p.base, 5);
    buf.line(cx + dir * 8, 34 + bob, cx + dir * 22, 31 + bob + wingFlap, p.shadow, 4);
    buf.set(cx + dir * 29, 13 + bob + wingFlap, coreCol);
    buf.set(cx + dir * 27, 22 + bob + wingFlap, coreCol);
  }

  // Swirling cyclone funnel lower body (reaches y=62)
  for (let i = 0; i < 4; i += 1) {
    const wy = 40 + i * 6;
    const rx = 11 - i * 2.3;
    const shift = Math.round(Math.sin(frame * 1.5 + i) * 2);
    buf.shadedEllipse(cx + shift, wy, rx, 3.2, p);
  }

  // Torso armor & core
  buf.shadedEllipse(cx, 28 + bob, 9, 10, p);
  buf.ellipse(cx, 28 + bob, 3.5, 4.0, coreCol);
  buf.set(cx, 27 + bob, '#ffffff');

  // Winged helm & radiant halo
  buf.ellipse(cx, 10 + bob, 9, 2.2, coreCol);
  buf.shadedEllipse(cx, 17 + bob, 6.5, 6.0, p);
  buf.rect(cx - 4, 16 + bob, 3, 2, eyeCol);
  buf.rect(cx + 1, 16 + bob, 3, 2, eyeCol);

  buf.applySelOut(p.outline);
}

function paintBalanceMonarchBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const bob = frame === 1 ? -2 : frame === 3 ? 1 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Royal cosmic cloak sweeping to y=62
  buf.shadedEllipse(cx, 44 + Math.round(bob * 0.5), 17, 17, {
    shadow: p.secondaryShadow,
    base: p.shadow,
    highlight: p.base,
  });
  buf.rect(cx - 3, 32 + bob, 6, 28, p.accent);
  buf.rect(cx - 1, 32 + bob, 2, 28, '#fef08a');

  // Grand shoulder mantle & raised spellcasting sleeves
  buf.shadedEllipse(cx, 28 + bob, 14, 10, p);
  const handLift = frame === 2 ? -4 : frame === 3 ? 2 : 0;
  buf.shadedEllipse(cx - 17, 30 + bob + handLift, 5, 5, p);
  buf.shadedEllipse(cx + 17, 30 + bob - handLift, 5, 5, p);

  // Floating celestial crown & sovereign face
  buf.shadedEllipse(cx, 16 + bob, 7.5, 7.0, p);
  buf.line(cx - 7, 8 + bob, cx - 9, 4 + bob, coreCol, 2);
  buf.line(cx, 7 + bob, cx, 2 + bob, '#ffffff', 3);
  buf.line(cx + 7, 8 + bob, cx + 9, 4 + bob, coreCol, 2);
  buf.rect(cx - 6, 8 + bob, 12, 2, p.accent);

  // Sovereign visor & blazing prismatic eyes
  buf.rect(cx - 5, 15 + bob, 10, 3, p.secondaryShadow);
  buf.rect(cx - 4, 16 + bob, 3, 2, eyeCol);
  buf.rect(cx + 1, 16 + bob, 3, 2, eyeCol);

  // 4 orbiting elemental spheres (Fire, Water, Earth, Air) rotating across frames 0..3
  const orbColors = ['#f97316', '#06b6d4', '#84cc16', '#38bdf8'] as const;
  for (let i = 0; i < 4; i += 1) {
    const angle = (Math.PI / 2) * i + frame * (Math.PI / 4);
    const ox = Math.round(cx + Math.cos(angle) * 24);
    const oy = Math.round(28 + bob + Math.sin(angle) * 14);
    buf.ellipse(ox, oy, enraged ? 4.2 : 3.4, enraged ? 4.2 : 3.4, orbColors[i]);
    buf.set(ox - 1, oy - 1, '#ffffff');
  }

  buf.applySelOut(p.outline);
}

/**
 * v4.2.1 Outer Realm Boss 13: Void Eye Devourer (Hiçlik Gözü: Astral Yiyici)
 * Large purple-indigo ancient eye silhouette with orbiting glowing astral rings
 * and cracking glowing astral core in Phase 2.
 */
function paintVoidEyeDevourerBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const cy = 32 + (frame === 1 ? -2 : frame === 3 ? 2 : 0);
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Back astral halo ring (phase 2 expands into radiant rift aura)
  if (enraged) {
    buf.ellipse(cx, cy, 29, 25, '#581c87');
    buf.ellipse(cx, cy, 26, 22, '#3b0764');
  }

  // Sweeping astral tendrils behind the orb
  const tendrilSwing = frame === 0 ? -2 : frame === 2 ? 2 : 0;
  for (let i = -2; i <= 2; i += 1) {
    const startX = cx + i * 7;
    const endX = cx + i * 11 + tendrilSwing;
    buf.line(startX, cy + 10, endX, cy + 25 + Math.abs(i), p.secondaryShadow, 3);
    buf.line(startX, cy + 12, endX, cy + 23 + Math.abs(i), p.shadow, 1);
  }

  // Tilted orbiting astral ring (back arc)
  for (let a = 0; a < 24; a += 1) {
    const theta = (a / 24) * Math.PI * 2 + frame * (Math.PI / 4);
    if (Math.sin(theta) > 0) continue;
    const rx = Math.round(cx + Math.cos(theta) * 26);
    const ry = Math.round(cy + Math.sin(theta) * 9 - Math.cos(theta) * 5);
    buf.rect(rx - 1, ry - 1, 3, 2, a % 3 === 0 ? coreCol : p.highlight);
  }

  // Main giant ancient eye sphere (deep purple-indigo)
  buf.shadedEllipse(cx, cy, 18, 17, {
    shadow: p.secondaryShadow,
    base: p.shadow,
    highlight: p.base,
  });
  // Crystalline brow ridges / eyelid plates
  buf.shadedEllipse(cx, cy - 11, 15, 5, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.highlight,
  });
  buf.shadedEllipse(cx, cy + 11, 14, 4, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: p.base,
  });

  // Glowing sclera & astral iris
  buf.ellipse(cx, cy, 13, 9, '#f3e8ff');
  buf.ellipse(cx, cy, 11, 7.5, '#d8b4fe');
  buf.shadedEllipse(cx, cy, 8, 7, {
    shadow: '#581c87',
    base: p.highlight,
    highlight: coreCol,
  });

  // Vertical slit pupil (narrows and glows in Phase 2)
  const pupilW = enraged ? 2 : 3;
  buf.rect(cx - Math.floor(pupilW / 2), cy - 6, pupilW, 12, '#0f051d');
  buf.rect(cx, cy - 4, 1, 8, enraged ? '#ffffff' : eyeCol);
  // Specular eye glint
  buf.rect(cx - 4, cy - 4, 2, 2, '#ffffff');
  buf.set(cx - 5, cy - 2, '#f5d0fe');

  // Phase 2 cracking glowing core fissures radiating across the orb
  if (enraged) {
    buf.line(cx - 14, cy - 8, cx - 7, cy - 3, '#ffffff', 1);
    buf.line(cx + 14, cy - 7, cx + 8, cy - 2, '#f0abfc', 1);
    buf.line(cx - 12, cy + 9, cx - 5, cy + 4, '#f0abfc', 1);
    buf.line(cx + 13, cy + 8, cx + 6, cy + 3, '#ffffff', 1);
    buf.rect(cx - 1, cy - 15, 2, 4, '#f0abfc');
  }

  // Tilted orbiting astral ring (front arc + 3 orbiting glowing crystal nodes)
  for (let a = 0; a < 24; a += 1) {
    const theta = (a / 24) * Math.PI * 2 + frame * (Math.PI / 4);
    if (Math.sin(theta) <= 0) continue;
    const rx = Math.round(cx + Math.cos(theta) * 26);
    const ry = Math.round(cy + Math.sin(theta) * 9 - Math.cos(theta) * 5);
    buf.rect(rx - 1, ry - 1, 3, 2, a % 2 === 0 ? coreCol : '#ffffff');
  }
  for (let i = 0; i < 3; i += 1) {
    const angle = (Math.PI * 2 * i) / 3 + frame * (Math.PI / 3);
    const ox = Math.round(cx + Math.cos(angle) * 25);
    const oy = Math.round(cy + Math.sin(angle) * 14);
    buf.ellipse(ox, oy, enraged ? 3.5 : 2.8, enraged ? 3.5 : 2.8, coreCol);
    buf.set(ox, oy, '#ffffff');
  }

  buf.applySelOut(p.outline);
}

/**
 * v4.2.1 Outer Realm Boss 14: Crimson Pharaoh (Kızıl Firavun: Güneşin Gazabı)
 * Gold-crimson masked levitating pharaoh silhouette with crowned solar disk
 * and blazing solar halo in Phase 2.
 */
function paintCrimsonPharaohBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const bob = frame === 1 ? -2 : frame === 3 ? 2 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Blazing Solar Halo behind head & shoulders (intensified in Phase 2)
  const rayCount = enraged ? 12 : 8;
  const rayLen = enraged ? 27 : 21;
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (i / rayCount) * Math.PI * 2 + frame * (Math.PI / 12);
    const tx = Math.round(cx + Math.cos(angle) * rayLen);
    const ty = Math.round(24 + bob + Math.sin(angle) * rayLen * 0.85);
    buf.line(cx, 24 + bob, tx, ty, i % 2 === 0 ? coreCol : '#ef4444', enraged ? 2 : 1);
  }
  // Radiant sun disk crown behind Nemes headdress
  buf.shadedEllipse(cx, 12 + bob, enraged ? 10 : 8, enraged ? 9 : 7.5, {
    shadow: '#ea580c',
    base: '#f59e0b',
    highlight: '#fef08a',
  });
  if (enraged) {
    buf.ellipse(cx, 12 + bob, 4.5, 4.5, '#ffffff');
  }

  // Levitating tattered crimson-gold royal robes (floating above ground)
  buf.shadedEllipse(cx, 44 + Math.round(bob * 0.6), 15, 16, {
    shadow: '#450a0a',
    base: p.shadow,
    highlight: p.base,
  });
  // Central golden pharaoh sash with crimson hieroglyph diamonds
  buf.rect(cx - 3, 33 + bob, 6, 25, p.secondary);
  buf.rect(cx - 1, 35 + bob, 2, 22, coreCol);
  buf.set(cx, 39 + bob, '#dc2626');
  buf.set(cx, 45 + bob, '#dc2626');
  buf.set(cx, 51 + bob, '#dc2626');

  // Broad golden pectoral collar & outstretched hovering arms
  buf.shadedEllipse(cx, 30 + bob, 14, 6, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: coreCol,
  });
  const armWave = frame === 0 ? -2 : frame === 2 ? 2 : 0;
  buf.line(cx - 13, 30 + bob, cx - 22, 26 + bob + armWave, p.base, 4);
  buf.line(cx + 13, 30 + bob, cx + 22, 26 + bob - armWave, p.base, 4);
  buf.ellipse(cx - 23, 25 + bob + armWave, 3.5, 3.5, coreCol);
  buf.ellipse(cx + 23, 25 + bob - armWave, 3.5, 3.5, coreCol);
  if (enraged) {
    buf.set(cx - 23, 25 + bob + armWave, '#ffffff');
    buf.set(cx + 23, 25 + bob - armWave, '#ffffff');
  }

  // Pharaoh Nemes headdress wings (gold & crimson stripes)
  buf.shadedEllipse(cx, 20 + bob, 13, 8, {
    shadow: p.secondaryShadow,
    base: p.secondary,
    highlight: coreCol,
  });
  buf.rect(cx - 12, 19 + bob, 4, 11, p.shadow);
  buf.rect(cx + 8, 19 + bob, 4, 11, p.shadow);
  buf.rect(cx - 12, 21 + bob, 4, 2, coreCol);
  buf.rect(cx + 8, 21 + bob, 4, 2, coreCol);
  buf.rect(cx - 12, 25 + bob, 4, 2, coreCol);
  buf.rect(cx + 8, 25 + bob, 4, 2, coreCol);

  // Golden funeral mask & burning crimson-gold eyes
  buf.shadedEllipse(cx, 20 + bob, 6.5, 7, {
    shadow: p.secondaryShadow,
    base: '#f59e0b',
    highlight: '#fef08a',
  });
  // Royal cobra uraeus crest on forehead
  buf.rect(cx - 1, 12 + bob, 2, 4, '#ef4444');
  buf.set(cx, 12 + bob, '#fef08a');
  // Eye slits
  buf.rect(cx - 5, 19 + bob, 4, 2, '#2b0907');
  buf.rect(cx + 1, 19 + bob, 4, 2, '#2b0907');
  buf.rect(cx - 4, 19 + bob, 2, 2, eyeCol);
  buf.rect(cx + 2, 19 + bob, 2, 2, eyeCol);
  // Ceremonial pharaoh beard
  buf.rect(cx - 1, 27 + bob, 2, 5, coreCol);

  buf.applySelOut(p.outline);
}

/**
 * v4.3.0 15th Boss: Kara Uçurum Hükümdarı — Crowned obsidian-violet sovereign hovering over
 * glowing turquoise ether runes, with horned obsidian helm, glowing core, and raging Phase 2 halo.
 */
function paintAbyssSovereignBoss(
  buf: PixelBuffer,
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): void {
  const p = profile.palette;
  const cx = 32;
  const bob = frame === 1 ? -2 : frame === 3 ? 2 : 0;
  const eyeCol = enraged ? profile.phase2EyeGlow : p.eyeGlow;
  const coreCol = enraged ? profile.phase2CoreGlow : p.accent;

  // Floating turquoise ether rune orbit behind the Sovereign
  const runeCount = enraged ? 8 : 6;
  const runeRadius = enraged ? 25 : 22;
  for (let i = 0; i < runeCount; i += 1) {
    const angle = (i / runeCount) * Math.PI * 2 + frame * (Math.PI / 8);
    const rx = Math.round(cx + Math.cos(angle) * runeRadius);
    const ry = Math.round(28 + bob + Math.sin(angle) * (runeRadius * 0.78));
    buf.ellipse(rx, ry, enraged ? 2.6 : 2.1, enraged ? 2.6 : 2.1, i % 2 === 0 ? coreCol : '#6366f1');
    buf.set(rx, ry, '#ffffff');
  }

  // Sweeping obsidian abyssal mantle & tattered shadow cloak
  buf.shadedEllipse(cx, 44 + Math.round(bob * 0.6), 17, 16, {
    shadow: '#090d1a',
    base: p.shadow,
    highlight: p.secondary,
  });
  buf.line(cx - 14, 34 + bob, cx - 22, 52 + bob, p.secondaryShadow, 3);
  buf.line(cx + 14, 34 + bob, cx + 22, 52 + bob, p.secondaryShadow, 3);
  buf.line(cx - 13, 36 + bob, cx - 20, 50 + bob, coreCol, 1);
  buf.line(cx + 13, 36 + bob, cx + 20, 50 + bob, coreCol, 1);

  // Armored obsidian chestplate & glowing turquoise ether core
  buf.shadedEllipse(cx, 31 + bob, 14, 9, {
    shadow: '#0b0e1e',
    base: p.base,
    highlight: p.highlight,
  });
  buf.ellipse(cx, 31 + bob, enraged ? 5.2 : 4.2, enraged ? 5.2 : 4.2, '#0d9488');
  buf.ellipse(cx, 31 + bob, enraged ? 3.2 : 2.5, enraged ? 3.2 : 2.5, coreCol);
  buf.set(cx, 31 + bob, '#ffffff');

  // Outstretched sovereign gauntlets conjuring crescent ether blades
  const armWave = frame === 0 ? -2 : frame === 2 ? 2 : 0;
  buf.line(cx - 13, 29 + bob, cx - 23, 24 + bob + armWave, p.base, 4);
  buf.line(cx + 13, 29 + bob, cx + 23, 24 + bob - armWave, p.base, 4);
  buf.ellipse(cx - 24, 23 + bob + armWave, 3.6, 3.6, coreCol);
  buf.ellipse(cx + 24, 23 + bob - armWave, 3.6, 3.6, coreCol);
  buf.set(cx - 24, 23 + bob + armWave, '#ffffff');
  buf.set(cx + 24, 23 + bob - armWave, '#ffffff');

  // Horned Obsidian Crown & Abyssal Sovereign Helm
  buf.shadedEllipse(cx, 18 + bob, 9, 8.5, {
    shadow: '#090d1a',
    base: p.shadow,
    highlight: p.base,
  });
  // Twin sweeping obsidian horns with glowing turquoise tips
  buf.line(cx - 7, 14 + bob, cx - 15, 5 + bob, p.secondary, 3);
  buf.line(cx + 7, 14 + bob, cx + 15, 5 + bob, p.secondary, 3);
  buf.line(cx - 13, 7 + bob, cx - 16, 4 + bob, coreCol, 2);
  buf.line(cx + 13, 7 + bob, cx + 16, 4 + bob, coreCol, 2);
  // Central crown spire
  buf.rect(cx - 1, 6 + bob, 2, 7, coreCol);
  buf.set(cx, 6 + bob, '#ffffff');

  // Visor slit & blazing turquoise-white eyes
  buf.rect(cx - 6, 17 + bob, 12, 3, '#05070f');
  buf.rect(cx - 5, 18 + bob, 3, 2, eyeCol);
  buf.rect(cx + 2, 18 + bob, 3, 2, eyeCol);
  if (enraged) {
    buf.rect(cx - 1, 17 + bob, 2, 2, coreCol);
  }

  buf.applySelOut(p.outline);
}

/* ============================================================================
 * v3.5.0 BESPOKE METEOR HEAD PAINTER (Flaming Cosmic Rock Skull)
 * ============================================================================ */

function paintMeteorHead(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;
  const cy = 12 + bob;

  // Drifting cosmic purple-orange flame halo behind the rocky skull
  const flameLift = frame % 2 === 0 ? 0 : -1;
  buf.ellipse(cx, cy - 6 + flameLift, 5, 4, p.secondary);
  buf.ellipse(cx - 5, cy - 4 - flameLift, 3, 3, p.accent);
  buf.ellipse(cx + 5, cy - 4 + flameLift, 3, 3, p.accent);
  buf.ellipse(cx, cy - 8 + flameLift, 2.5, 3, p.eyeGlow);

  // Craggy meteor boulder skull
  buf.ellipse(cx, cy, 7.2, 6.6, p.shadow);
  buf.ellipse(cx, cy - 1, 6.2, 5.4, p.base);
  buf.ellipse(cx - 2, cy - 3, 3.2, 2.4, p.highlight);

  // Glowing molten magma cracks & cosmic violet mineral veins
  buf.set(cx - 5, cy - 1, p.accent);
  buf.set(cx - 4, cy, p.accent);
  buf.set(cx + 4, cy - 2, p.secondary);
  buf.set(cx + 5, cy - 1, p.accent);
  buf.set(cx, cy - 5, p.accent);
  buf.set(cx + 1, cy - 4, p.eyeGlow);

  // Fiery eye sockets
  buf.rect(cx - 4, cy - 2, 3, 3, p.outline);
  buf.rect(cx + 2, cy - 2, 3, 3, p.outline);
  buf.rect(cx - 3, cy - 1, 2, 2, p.accent);
  buf.rect(cx + 2, cy - 1, 2, 2, p.accent);
  buf.set(cx - 3, cy - 1, p.eyeGlow);
  buf.set(cx + 3, cy - 1, p.eyeGlow);

  // Jagged molten jaw & animated trailing embers
  buf.rect(cx - 3, cy + 3, 7, 2, p.outline);
  buf.set(cx - 2, cy + 3, p.accent);
  buf.set(cx, cy + 3, p.eyeGlow);
  buf.set(cx + 2, cy + 3, p.accent);

  // Bottom drifting sparks across 4 frames
  const sparkShift = frame - 1;
  buf.set(cx - 3 + sparkShift, cy + 7, p.accent);
  buf.set(cx + 2 - sparkShift, cy + 8, p.secondary);
  buf.set(cx, cy + 7 + (frame % 2), p.eyeGlow);

  buf.applySelOut(p.outline);
}

/* ============================================================================
 * v3.7.2 BESPOKE CAVE ENEMY PAINTERS (Skeleton Miner, Rock Beetle, Glow Shroom)
 * ============================================================================ */

function paintSkeletonMiner(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  const bob = frame === 1 || frame === 3 ? -1 : 0;

  // Bony legs
  buf.rect(cx - 3 - stride, 17 + bob, 2, 5 - bob, p.shadow);
  buf.rect(cx + 1 + stride, 17 + bob, 2, 5 - bob, p.base);
  buf.rect(cx - 3 - stride, 21, 2, 2, p.secondaryShadow);
  buf.rect(cx + 1 + stride, 21, 2, 2, p.secondaryShadow);

  // Ribcage & miner strap
  buf.rect(cx - 3, 12 + bob, 6, 5, p.shadow);
  buf.rect(cx - 2, 12 + bob, 4, 4, p.base);
  buf.set(cx - 2, 14 + bob, p.outline);
  buf.set(cx + 1, 14 + bob, p.outline);
  buf.line(cx - 3, 12 + bob, cx + 2, 16 + bob, p.secondary);

  // Skull
  buf.ellipse(cx, 8 + bob, 4.2, 3.8, p.base);
  buf.ellipse(cx - 1, 7 + bob, 2.2, 1.8, p.highlight);
  buf.rect(cx - 2, 10 + bob, 4, 2, p.shadow);

  // Miner hard-hat with glowing headlamp
  buf.ellipse(cx, 5 + bob, 5.2, 2.2, p.accent);
  buf.rect(cx - 5, 5 + bob, 10, 2, p.secondary);
  buf.rect(cx - 5, 4 + bob, 3, 2, p.eyeGlow);
  buf.set(cx - 4, 4 + bob, '#ffffff');

  // Eye sockets facing left
  buf.rect(cx - 3, 8 + bob, 2, 2, p.outline);
  buf.rect(cx, 8 + bob, 2, 2, p.outline);
  buf.set(cx - 3, 8 + bob, p.eyeGlow);
  buf.set(cx, 8 + bob, p.eyeGlow);

  // Swinging miner pickaxe
  const swing = frame === 2 ? -2 : frame === 1 ? -1 : 0;
  buf.line(cx + 4, 15 + bob, cx + 7, 8 + bob + swing, p.secondary);
  buf.line(cx + 5, 7 + bob + swing, cx + 9, 9 + bob + swing, p.shadow);
  buf.set(cx + 5, 7 + bob + swing, p.highlight);

  buf.applySelOut(p.outline);
}

function paintRockBeetle(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const legShift = frame === 1 ? 1 : frame === 3 ? -1 : 0;

  // Armored scuttling legs (3 pairs)
  buf.rect(cx - 6 + legShift, 17, 2, 4, p.secondaryShadow);
  buf.rect(cx - 1 - legShift, 17, 2, 4, p.secondaryShadow);
  buf.rect(cx + 4 + legShift, 17, 2, 4, p.secondaryShadow);

  // Heavy domed granite carapace
  buf.ellipse(cx + 1, 14 + bob, 7.6, 5.2, p.shadow);
  buf.ellipse(cx + 1, 13 + bob, 6.8, 4.4, p.base);
  buf.ellipse(cx, 11 + bob, 4.2, 2.2, p.highlight);

  // Glowing arcane/crystalline shell seams
  buf.line(cx - 2, 10 + bob, cx - 2, 16 + bob, p.secondary);
  buf.set(cx + 2, 12 + bob, p.accent);
  buf.set(cx + 3, 13 + bob, p.accent);
  buf.set(cx + 5, 11 + bob, p.accent);
  buf.set(cx, 14 + bob, p.eyeGlow);

  // Horned mandible head facing left
  buf.ellipse(cx - 6, 15 + bob, 2.6, 2.4, p.shadow);
  buf.line(cx - 7, 13 + bob, cx - 10, 10 + bob, p.highlight);
  buf.set(cx - 10, 10 + bob, p.accent);
  buf.set(cx - 7, 14 + bob, p.eyeGlow);
  buf.set(cx - 9, 16 + bob, p.highlight);

  buf.applySelOut(p.outline);
}

function paintGlowShroomFiend(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const bob = frame === 1 || frame === 3 ? -1 : 0;
  const wobble = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  // Bioluminescent spore puffs floating above cap
  buf.set(cx - 6 + wobble, 4 + (frame % 2), p.accent);
  buf.set(cx + 5 - wobble, 3 + ((frame + 1) % 2), p.highlight);
  buf.set(cx + 1 + wobble, 2, p.eyeGlow);

  // Pale sturdy stalk body & stubby feet
  const stride = frame === 1 ? 1 : frame === 3 ? -1 : 0;
  buf.rect(cx - 3 - stride, 19, 2, 3, p.secondaryShadow);
  buf.rect(cx + 1 + stride, 19, 2, 3, p.secondaryShadow);
  buf.ellipse(cx, 15 + bob, 4.1, 4.6, p.secondary);
  buf.ellipse(cx - 1, 14 + bob, 2.2, 3.2, '#f5f5f4');

  // Glowing wide mushroom cap
  buf.ellipse(cx, 10 + bob, 7.6, 4.3, p.shadow);
  buf.ellipse(cx, 9 + bob, 7.0, 3.8, p.base);
  buf.ellipse(cx - 2, 7 + bob, 3.8, 1.8, p.highlight);

  // Radiant bioluminescent spots
  buf.ellipse(cx - 4, 9 + bob, 1.3, 1.1, p.accent);
  buf.ellipse(cx + 1, 7 + bob, 1.4, 1.1, p.accent);
  buf.ellipse(cx + 4, 10 + bob, 1.1, 0.9, p.highlight);
  buf.set(cx - 1, 9 + bob, '#ffffff');

  // Fierce glowing cave eyes under the cap brim
  buf.rect(cx - 3, 13 + bob, 2, 2, p.outline);
  buf.rect(cx + 1, 13 + bob, 2, 2, p.outline);
  buf.set(cx - 3, 13 + bob, p.eyeGlow);
  buf.set(cx + 1, 13 + bob, p.eyeGlow);

  buf.applySelOut(p.outline);
}

function paintSkyHarpy(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const flap = frame === 0 ? -2 : frame === 1 ? 0 : frame === 2 ? 2 : 0;
  const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  // Sweeping feathered wings (4-frame flap cycle)
  buf.line(cx - 2, 11 + bob, cx - 9, 8 + flap + bob, p.shadow, 3);
  buf.line(cx - 3, 10 + bob, cx - 9, 7 + flap + bob, p.base, 2);
  buf.line(cx - 5, 9 + bob, cx - 10, 6 + flap + bob, p.highlight, 1);

  buf.line(cx + 2, 11 + bob, cx + 9, 8 + flap + bob, p.shadow, 3);
  buf.line(cx + 3, 10 + bob, cx + 9, 7 + flap + bob, p.base, 2);
  buf.line(cx + 5, 9 + bob, cx + 10, 6 + flap + bob, p.highlight, 1);

  // Feathered tail plume
  buf.line(cx, 16 + bob, cx - 2, 21 + bob, p.shadow, 2);
  buf.line(cx, 16 + bob, cx + 2, 21 + bob, p.base, 2);

  // Agile torso & golden chest crest
  buf.shadedEllipse(cx, 13 + bob, 3.6, 4.4, p);
  buf.rect(cx - 1, 12 + bob, 2, 3, p.secondary);
  buf.set(cx, 12 + bob, p.accent);

  // Crowned head & piercing golden eyes
  buf.shadedEllipse(cx, 7 + bob, 3.3, 3.1, p);
  buf.line(cx - 2, 4 + bob, cx - 4, 2 + bob, p.accent);
  buf.line(cx + 2, 4 + bob, cx + 4, 2 + bob, p.accent);
  buf.set(cx - 2, 7 + bob, p.eyeGlow);
  buf.set(cx + 1, 7 + bob, p.eyeGlow);
  buf.set(cx - 1, 9 + bob, p.accent);

  // Talons
  buf.line(cx - 2, 17 + bob, cx - 3, 20 + bob, p.accent);
  buf.line(cx + 2, 17 + bob, cx + 3, 20 + bob, p.accent);

  buf.applySelOut(p.outline);
}

function paintCloudWyvern(
  buf: PixelBuffer,
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): void {
  const p = profile.palette;
  const cx = Math.floor(profile.width / 2);
  const wave = frame === 0 ? -1 : frame === 1 ? 0 : frame === 2 ? 1 : 0;
  const wingLift = frame === 0 ? -3 : frame === 1 ? -1 : frame === 2 ? 2 : 0;

  // Serpentine cloud-scaled body & curling tail
  buf.shadedEllipse(cx + 7, 13 - wave, 3.2, 2.4, p);
  buf.line(cx + 9, 13 - wave, cx + 12, 10 + wave, p.secondary, 2);
  buf.set(cx + 12, 9 + wave, p.accent);
  buf.shadedEllipse(cx + 2, 13 + wave, 4.2, 3.2, p);
  buf.shadedEllipse(cx - 3, 12 - wave, 3.6, 3.1, p);

  // Sky-blue dorsal fin ridge
  buf.line(cx - 4, 9 - wave, cx + 6, 10 - wave, p.secondary, 1);
  buf.set(cx - 1, 8 - wave, p.accent);
  buf.set(cx + 3, 9 + wave, p.accent);

  // Swept golden-trimmed wyvern wings
  buf.line(cx + 1, 11 + wave, cx + 5, 5 + wingLift, p.secondaryShadow, 3);
  buf.line(cx + 1, 10 + wave, cx + 5, 4 + wingLift, p.secondary, 2);
  buf.line(cx + 2, 9 + wave, cx + 6, 4 + wingLift, p.accent, 1);

  // Dragon snout & horns facing left
  buf.shadedEllipse(cx - 8, 11 - wave, 3.2, 2.6, p);
  buf.line(cx - 7, 8 - wave, cx - 5, 5 - wave, p.accent);
  buf.line(cx - 9, 8 - wave, cx - 8, 5 - wave, p.accent);
  buf.set(cx - 9, 10 - wave, p.eyeGlow);
  buf.set(cx - 11, 11 - wave, p.highlight);

  // Cloud-tuft belly & claws
  buf.rect(cx - 4, 15 - wave, 2, 2, p.accent);
  buf.rect(cx + 2, 16 + wave, 2, 2, p.accent);

  buf.applySelOut(p.outline);
}

/* ============================================================================
 * PUBLIC CANVAS RENDERING, PHASER TEXTURE BAKING & ICON DATA URL CACHE
 * ============================================================================ */

export function renderEnemyToCanvas(
  profile: EnemyVisualProfile,
  frame: CreatureAnimFrame4
): HTMLCanvasElement {
  const buf = new PixelBuffer(profile.width, profile.height);
  switch (profile.archetype) {
    case 'slime':
      paintSlime(buf, profile, frame);
      break;
    case 'bat':
      paintBat(buf, profile, frame);
      break;
    case 'spider':
      paintSpider(buf, profile, frame);
      break;
    case 'wolf':
      paintWolf(buf, profile, frame);
      break;
    case 'goblin':
      paintGoblin(buf, profile, frame);
      break;
    case 'skeleton':
      paintSkeleton(buf, profile, frame);
      break;
    case 'hawk':
      paintHawk(buf, profile, frame);
      break;
    case 'wisp':
    case 'wraith':
      paintWisp(buf, profile, frame);
      break;
    case 'golem':
    case 'sentinel':
      paintGolemOrSentinel(buf, profile, frame);
      break;
    case 'meteor_head':
      paintMeteorHead(buf, profile, frame);
      break;
    case 'skeleton_miner':
      paintSkeletonMiner(buf, profile, frame);
      break;
    case 'rock_beetle':
      paintRockBeetle(buf, profile, frame);
      break;
    case 'glow_shroom_fiend':
      paintGlowShroomFiend(buf, profile, frame);
      break;
    case 'sky_harpy':
      paintSkyHarpy(buf, profile, frame);
      break;
    case 'cloud_wyvern':
      paintCloudWyvern(buf, profile, frame);
      break;
  }
  const canvas = document.createElement('canvas');
  buf.flushToCanvas(canvas);
  return canvas;
}

export function renderAnimalToCanvas(
  profile: AnimalVisualProfile,
  frame: CreatureAnimFrame4
): HTMLCanvasElement {
  const buf = new PixelBuffer(profile.width, profile.height);
  if (profile.archetype === 'chicken') {
    paintChicken(buf, profile, frame);
  } else if (profile.archetype === 'crystal_beetle') {
    paintCrystalBeetle(buf, profile, frame);
  } else {
    paintQuadrupedAnimal(buf, profile, frame);
  }
  const canvas = document.createElement('canvas');
  buf.flushToCanvas(canvas);
  return canvas;
}

export function renderBossToCanvas(
  profile: BossVisualProfile,
  frame: CreatureAnimFrame4,
  enraged: boolean
): HTMLCanvasElement {
  const buf = new PixelBuffer(profile.width, profile.height);
  switch (profile.archetype) {
    case 'root_colossus':
      paintRootColossusBoss(buf, profile, frame, enraged);
      break;
    case 'tidal_serpent':
      paintTidalSerpentBoss(buf, profile, frame, enraged);
      break;
    case 'stone_titan':
      paintStoneTitanBoss(buf, profile, frame, enraged);
      break;
    case 'winged_tempest':
      paintWingedTempestBoss(buf, profile, frame, enraged);
      break;
    case 'balance_monarch':
      paintBalanceMonarchBoss(buf, profile, frame, enraged);
      break;
    case 'flame_lord':
    case 'frost_monarch':
    case 'storm_titan':
      paintFlameOrFrostOrStormLordBoss(buf, profile, frame, enraged);
      break;
    case 'void_eye':
      paintVoidEyeDevourerBoss(buf, profile, frame, enraged);
      break;
    case 'crimson_pharaoh':
      paintCrimsonPharaohBoss(buf, profile, frame, enraged);
      break;
    case 'abyss_sovereign':
      paintAbyssSovereignBoss(buf, profile, frame, enraged);
      break;
  }
  const canvas = document.createElement('canvas');
  buf.flushToCanvas(canvas);
  return canvas;
}

const iconDataUrlCache = new Map<string, string>();
const trackedDynamicTextureKeys = new Set<string>();

function addCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): string {
  if (!scene.textures.exists(key)) {
    scene.textures.addCanvas(key, canvas);
    trackedDynamicTextureKeys.add(key);
  }
  return key;
}

export function bakeCreatureBaseTexture(scene: Phaser.Scene, spriteKey: string): boolean {
  const enemy = resolveEnemyVisualProfile(spriteKey);
  if (enemy) {
    addCanvasTexture(scene, spriteKey, renderEnemyToCanvas(enemy, 0));
    return true;
  }
  const animal = resolveAnimalVisualProfile(spriteKey);
  if (animal) {
    addCanvasTexture(scene, spriteKey, renderAnimalToCanvas(animal, 0));
    return true;
  }
  const boss = resolveBossVisualProfile(spriteKey);
  if (boss) {
    addCanvasTexture(scene, spriteKey, renderBossToCanvas(boss, 0, false));
    return true;
  }
  return false;
}

export function ensureEnemySculptedFrames(
  scene: Phaser.Scene,
  spriteKey: string
): readonly [string, string, string, string] | null {
  const profile = resolveEnemyVisualProfile(spriteKey);
  if (!profile) {
    return null;
  }
  const keys = ([0, 1, 2, 3] as const).map((frame) => {
    const key = getCreatureFrameTextureKey(spriteKey, frame);
    if (!scene.textures.exists(key)) {
      addCanvasTexture(scene, key, renderEnemyToCanvas(profile, frame));
    }
    return key;
  });
  return [keys[0], keys[1], keys[2], keys[3]] as const;
}

export function ensureAnimalSculptedFrames(
  scene: Phaser.Scene,
  spriteKey: string
): readonly [string, string, string, string] | null {
  const profile = resolveAnimalVisualProfile(spriteKey);
  if (!profile) {
    return null;
  }
  const keys = ([0, 1, 2, 3] as const).map((frame) => {
    const key = getCreatureFrameTextureKey(spriteKey, frame);
    if (!scene.textures.exists(key)) {
      addCanvasTexture(scene, key, renderAnimalToCanvas(profile, frame));
    }
    return key;
  });
  return [keys[0], keys[1], keys[2], keys[3]] as const;
}

export interface BossSculptedFrameSet {
  readonly normal: readonly [string, string, string, string];
  readonly enraged: readonly [string, string, string, string];
}

export function ensureBossSculptedFrames(
  scene: Phaser.Scene,
  spriteKey: string
): BossSculptedFrameSet | null {
  const profile = resolveBossVisualProfile(spriteKey);
  if (!profile) {
    return null;
  }
  const normalKeys = ([0, 1, 2, 3] as const).map((frame) => {
    const key = getBossFrameTextureKey(spriteKey, frame, false);
    if (!scene.textures.exists(key)) {
      addCanvasTexture(scene, key, renderBossToCanvas(profile, frame, false));
    }
    return key;
  });
  const enragedKeys = ([0, 1, 2, 3] as const).map((frame) => {
    const key = getBossFrameTextureKey(spriteKey, frame, true);
    if (!scene.textures.exists(key)) {
      addCanvasTexture(scene, key, renderBossToCanvas(profile, frame, true));
    }
    return key;
  });
  return {
    normal: [normalKeys[0], normalKeys[1], normalKeys[2], normalKeys[3]] as const,
    enraged: [enragedKeys[0], enragedKeys[1], enragedKeys[2], enragedKeys[3]] as const,
  };
}

export function getCreatureIconDataUrl(spriteKey: string): string | null {
  const cached = iconDataUrlCache.get(spriteKey);
  if (cached) {
    return cached;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const enemy = resolveEnemyVisualProfile(spriteKey);
  if (enemy) {
    const url = renderEnemyToCanvas(enemy, 0).toDataURL('image/png');
    iconDataUrlCache.set(spriteKey, url);
    return url;
  }
  const animal = resolveAnimalVisualProfile(spriteKey);
  if (animal) {
    const url = renderAnimalToCanvas(animal, 0).toDataURL('image/png');
    iconDataUrlCache.set(spriteKey, url);
    return url;
  }
  const boss = resolveBossVisualProfile(spriteKey);
  if (boss) {
    const url = renderBossToCanvas(boss, 0, false).toDataURL('image/png');
    iconDataUrlCache.set(spriteKey, url);
    return url;
  }
  return null;
}

export function disposeCreatureTextures(scene: Phaser.Scene): void {
  for (const key of trackedDynamicTextureKeys) {
    if (scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
  }
  trackedDynamicTextureKeys.clear();
}
