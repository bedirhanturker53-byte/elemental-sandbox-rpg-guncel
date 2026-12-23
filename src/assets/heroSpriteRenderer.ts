/**
 * v3.0.1 Single-Source Sculptural 28x44 Pixel-Art Hero & Layered Armor Renderer.
 *
 * Renders ALL 15 animation frames (idle_0..1, walk_0..3, jump, fall, attack_0..1,
 * climb_0..1, swim_0..1, hurt) with:
 * - Sculpted 3/4 anatomy (rounded head, windswept layered hair, visible neck + scarf,
 *   sloped shoulders, elbow-bent arms, staggered 3/4 legs with shaped boots,
 *   and seamless shoulder-anchored flowing cape).
 * - Selective colored outlines (sel-out) matched per anatomical/material region.
 * - Full 15-frame synchronized armor rendering (pauldrons + armored sleeves/gauntlets
 *   matched to chestplate, articulated greaves/boots matched to both legs, and fitted
 *   helmets/crowns/hoods that honor the cosmetic hideHelmet toggle).
 *
 * Used identically by in-world Phaser texture baking AND the Inventory HeroPaperDoll!
 */

import type Phaser from 'phaser';
import { getItemById } from '../data/ItemRegistry';
import {
  ALL_HERO_POSE_IDS,
  HERO_POSE_LAYOUTS,
  HERO_SPRITE_HEIGHT,
  HERO_SPRITE_WIDTH,
  resolveArmorVisualStyle,
  type ArmorPalette,
  type ArmorVisualStyle,
  type HeroPoseId,
  type HeroVisualLoadout,
} from '../game/entities/armorVisualLogic';

export interface PaperDollRenderOptions {
  readonly loadout: HeroVisualLoadout;
  readonly auraColorHex?: string | null;
  readonly pose?: HeroPoseId;
}

type PixelCell = {
  readonly color: string;
  readonly outline: string;
};

interface JointPoint {
  readonly x: number;
  readonly y: number;
}

interface LimbRig {
  readonly backLegHip: JointPoint;
  readonly backLegKnee: JointPoint;
  readonly backLegFoot: JointPoint;
  readonly frontLegHip: JointPoint;
  readonly frontLegKnee: JointPoint;
  readonly frontLegFoot: JointPoint;
  readonly backShoulder: JointPoint;
  readonly backElbow: JointPoint;
  readonly backHand: JointPoint;
  readonly frontShoulder: JointPoint;
  readonly frontElbow: JointPoint;
  readonly frontHand: JointPoint;
}

// Selective-colored base hero palette (adventurer chestnut hair, warm 3-tone skin, deep cobalt tunic, leather boots, crimson cape)
const BASE_HERO = Object.freeze({
  skinOutline: '#5c3420',
  skinShadow: '#c9885b',
  skinBase: '#f0be92',
  skinHighlight: '#ffe0c2',
  cheek: '#e69b7a',

  hairOutline: '#2e150c',
  hairShadow: '#592914',
  hairBase: '#8a4522',
  hairHighlight: '#c4743e',

  eyeDark: '#131c31',
  eyeWhite: '#f8fafc',
  brow: '#4d2310',

  tunicOutline: '#122038',
  tunicShadow: '#1d3c6a',
  tunicBase: '#2b5ea3',
  tunicHighlight: '#528ed4',
  tunicTrim: '#d97706',
  tunicBuckle: '#fde047',

  scarfOutline: '#421210',
  scarfShadow: '#8c2219',
  scarfBase: '#c93822',
  scarfHighlight: '#f0643c',

  pantsOutline: '#1b2030',
  pantsShadow: '#2b344a',
  pantsBase: '#404e6b',
  pantsHighlight: '#5c6f94',

  bootOutline: '#26140c',
  bootShadow: '#4a2615',
  bootBase: '#784122',
  bootHighlight: '#a86238',
  bootSole: '#2e180d',

  beltShadow: '#3d1f11',
  beltBase: '#6b381e',

  capeOutline: '#3d100d',
  capeShadow: '#7d1b16',
  capeBase: '#b82e1e',
  capeHighlight: '#e65532',
});

const POSE_RIGS: Readonly<Record<HeroPoseId, LimbRig>> = Object.freeze({
  idle_0: Object.freeze({
    backLegHip: { x: 11, y: 29 },
    backLegKnee: { x: 11, y: 35 },
    backLegFoot: { x: 10, y: 41 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 16, y: 35 },
    frontLegFoot: { x: 16, y: 41 },
    backShoulder: { x: 17, y: 19 },
    backElbow: { x: 19, y: 23 },
    backHand: { x: 20, y: 25 },
    frontShoulder: { x: 11, y: 19 },
    frontElbow: { x: 11, y: 24 },
    frontHand: { x: 15, y: 26 },
  }),
  idle_1: Object.freeze({
    backLegHip: { x: 11, y: 30 },
    backLegKnee: { x: 11, y: 35 },
    backLegFoot: { x: 10, y: 41 },
    frontLegHip: { x: 15, y: 30 },
    frontLegKnee: { x: 16, y: 35 },
    frontLegFoot: { x: 16, y: 41 },
    backShoulder: { x: 17, y: 20 },
    backElbow: { x: 19, y: 24 },
    backHand: { x: 20, y: 26 },
    frontShoulder: { x: 11, y: 20 },
    frontElbow: { x: 11, y: 25 },
    frontHand: { x: 15, y: 27 },
  }),
  walk_0: Object.freeze({
    backLegHip: { x: 11, y: 29 },
    backLegKnee: { x: 9, y: 34 },
    backLegFoot: { x: 7, y: 40 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 18, y: 34 },
    frontLegFoot: { x: 19, y: 41 },
    backShoulder: { x: 17, y: 18 },
    backElbow: { x: 15, y: 23 },
    backHand: { x: 13, y: 26 },
    frontShoulder: { x: 11, y: 18 },
    frontElbow: { x: 14, y: 23 },
    frontHand: { x: 18, y: 25 },
  }),
  walk_1: Object.freeze({
    backLegHip: { x: 12, y: 29 },
    backLegKnee: { x: 12, y: 35 },
    backLegFoot: { x: 11, y: 41 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 16, y: 35 },
    frontLegFoot: { x: 15, y: 40 },
    backShoulder: { x: 17, y: 19 },
    backElbow: { x: 18, y: 23 },
    backHand: { x: 19, y: 26 },
    frontShoulder: { x: 11, y: 19 },
    frontElbow: { x: 11, y: 24 },
    frontHand: { x: 15, y: 26 },
  }),
  walk_2: Object.freeze({
    backLegHip: { x: 12, y: 29 },
    backLegKnee: { x: 16, y: 34 },
    backLegFoot: { x: 19, y: 41 },
    frontLegHip: { x: 14, y: 29 },
    frontLegKnee: { x: 11, y: 34 },
    frontLegFoot: { x: 8, y: 40 },
    backShoulder: { x: 17, y: 18 },
    backElbow: { x: 20, y: 22 },
    backHand: { x: 22, y: 24 },
    frontShoulder: { x: 11, y: 18 },
    frontElbow: { x: 9, y: 23 },
    frontHand: { x: 12, y: 26 },
  }),
  walk_3: Object.freeze({
    backLegHip: { x: 12, y: 29 },
    backLegKnee: { x: 13, y: 35 },
    backLegFoot: { x: 13, y: 40 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 15, y: 35 },
    frontLegFoot: { x: 16, y: 41 },
    backShoulder: { x: 17, y: 19 },
    backElbow: { x: 18, y: 23 },
    backHand: { x: 19, y: 26 },
    frontShoulder: { x: 11, y: 19 },
    frontElbow: { x: 12, y: 24 },
    frontHand: { x: 16, y: 26 },
  }),
  jump: Object.freeze({
    backLegHip: { x: 11, y: 28 },
    backLegKnee: { x: 10, y: 34 },
    backLegFoot: { x: 9, y: 39 },
    frontLegHip: { x: 15, y: 28 },
    frontLegKnee: { x: 19, y: 32 },
    frontLegFoot: { x: 17, y: 37 },
    backShoulder: { x: 17, y: 18 },
    backElbow: { x: 20, y: 16 },
    backHand: { x: 22, y: 14 },
    frontShoulder: { x: 11, y: 18 },
    frontElbow: { x: 14, y: 21 },
    frontHand: { x: 18, y: 23 },
  }),
  fall: Object.freeze({
    backLegHip: { x: 11, y: 29 },
    backLegKnee: { x: 9, y: 34 },
    backLegFoot: { x: 8, y: 40 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 18, y: 35 },
    frontLegFoot: { x: 19, y: 40 },
    backShoulder: { x: 17, y: 19 },
    backElbow: { x: 21, y: 17 },
    backHand: { x: 23, y: 15 },
    frontShoulder: { x: 11, y: 19 },
    frontElbow: { x: 9, y: 17 },
    frontHand: { x: 18, y: 20 },
  }),
  attack_0: Object.freeze({
    backLegHip: { x: 10, y: 29 },
    backLegKnee: { x: 9, y: 35 },
    backLegFoot: { x: 8, y: 41 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 17, y: 35 },
    frontLegFoot: { x: 18, y: 41 },
    backShoulder: { x: 16, y: 19 },
    backElbow: { x: 19, y: 22 },
    backHand: { x: 21, y: 24 },
    frontShoulder: { x: 10, y: 19 },
    frontElbow: { x: 9, y: 15 },
    frontHand: { x: 13, y: 16 },
  }),
  attack_1: Object.freeze({
    backLegHip: { x: 11, y: 30 },
    backLegKnee: { x: 9, y: 35 },
    backLegFoot: { x: 8, y: 41 },
    frontLegHip: { x: 16, y: 30 },
    frontLegKnee: { x: 19, y: 35 },
    frontLegFoot: { x: 20, y: 41 },
    backShoulder: { x: 18, y: 20 },
    backElbow: { x: 15, y: 24 },
    backHand: { x: 13, y: 26 },
    frontShoulder: { x: 12, y: 20 },
    frontElbow: { x: 16, y: 22 },
    frontHand: { x: 21, y: 23 },
  }),
  climb_0: Object.freeze({
    backLegHip: { x: 11, y: 29 },
    backLegKnee: { x: 10, y: 34 },
    backLegFoot: { x: 11, y: 40 },
    frontLegHip: { x: 15, y: 29 },
    frontLegKnee: { x: 17, y: 33 },
    frontLegFoot: { x: 16, y: 38 },
    backShoulder: { x: 17, y: 19 },
    backElbow: { x: 19, y: 15 },
    backHand: { x: 18, y: 12 },
    frontShoulder: { x: 11, y: 19 },
    frontElbow: { x: 14, y: 19 },
    frontHand: { x: 17, y: 17 },
  }),
  climb_1: Object.freeze({
    backLegHip: { x: 11, y: 28 },
    backLegKnee: { x: 10, y: 32 },
    backLegFoot: { x: 11, y: 37 },
    frontLegHip: { x: 15, y: 28 },
    frontLegKnee: { x: 16, y: 34 },
    frontLegFoot: { x: 16, y: 40 },
    backShoulder: { x: 17, y: 18 },
    backElbow: { x: 19, y: 20 },
    backHand: { x: 18, y: 22 },
    frontShoulder: { x: 11, y: 18 },
    frontElbow: { x: 13, y: 15 },
    frontHand: { x: 17, y: 13 },
  }),
  swim_0: Object.freeze({
    backLegHip: { x: 11, y: 30 },
    backLegKnee: { x: 8, y: 34 },
    backLegFoot: { x: 6, y: 38 },
    frontLegHip: { x: 15, y: 30 },
    frontLegKnee: { x: 14, y: 36 },
    frontLegFoot: { x: 12, y: 40 },
    backShoulder: { x: 18, y: 20 },
    backElbow: { x: 21, y: 18 },
    backHand: { x: 23, y: 19 },
    frontShoulder: { x: 12, y: 20 },
    frontElbow: { x: 16, y: 22 },
    frontHand: { x: 21, y: 22 },
  }),
  swim_1: Object.freeze({
    backLegHip: { x: 11, y: 31 },
    backLegKnee: { x: 11, y: 36 },
    backLegFoot: { x: 9, y: 40 },
    frontLegHip: { x: 15, y: 31 },
    frontLegKnee: { x: 12, y: 35 },
    frontLegFoot: { x: 8, y: 37 },
    backShoulder: { x: 18, y: 21 },
    backElbow: { x: 20, y: 24 },
    backHand: { x: 18, y: 26 },
    frontShoulder: { x: 12, y: 21 },
    frontElbow: { x: 15, y: 25 },
    frontHand: { x: 19, y: 26 },
  }),
  hurt: Object.freeze({
    backLegHip: { x: 10, y: 30 },
    backLegKnee: { x: 9, y: 35 },
    backLegFoot: { x: 8, y: 41 },
    frontLegHip: { x: 15, y: 30 },
    frontLegKnee: { x: 16, y: 35 },
    frontLegFoot: { x: 17, y: 41 },
    backShoulder: { x: 16, y: 20 },
    backElbow: { x: 19, y: 18 },
    backHand: { x: 21, y: 17 },
    frontShoulder: { x: 10, y: 20 },
    frontElbow: { x: 8, y: 22 },
    frontHand: { x: 13, y: 24 },
  }),
  mount_sit: Object.freeze({
    backLegHip: { x: 12, y: 31 },
    backLegKnee: { x: 16, y: 33 },
    backLegFoot: { x: 14, y: 39 },
    frontLegHip: { x: 14, y: 31 },
    frontLegKnee: { x: 19, y: 33 },
    frontLegFoot: { x: 17, y: 40 },
    backShoulder: { x: 18, y: 22 },
    backElbow: { x: 20, y: 25 },
    backHand: { x: 22, y: 26 },
    frontShoulder: { x: 12, y: 22 },
    frontElbow: { x: 15, y: 26 },
    frontHand: { x: 20, y: 27 },
  }),
});

class HeroPixelBuffer {
  private readonly cells: (PixelCell | null)[];

  public constructor() {
    this.cells = new Array<PixelCell | null>(HERO_SPRITE_WIDTH * HERO_SPRITE_HEIGHT).fill(null);
  }

  public set(x: number, y: number, color: string, outline: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= HERO_SPRITE_WIDTH - 1 || iy < 1 || iy >= HERO_SPRITE_HEIGHT - 1) {
      return;
    }
    this.cells[iy * HERO_SPRITE_WIDTH + ix] = { color, outline };
  }

  public setEdgeSafe(x: number, y: number, color: string, outline: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= HERO_SPRITE_WIDTH || iy < 0 || iy >= HERO_SPRITE_HEIGHT) {
      return;
    }
    this.cells[iy * HERO_SPRITE_WIDTH + ix] = { color, outline };
  }

  public hLine(x1: number, x2: number, y: number, color: string, outline: string): void {
    const start = Math.min(Math.round(x1), Math.round(x2));
    const end = Math.max(Math.round(x1), Math.round(x2));
    for (let x = start; x <= end; x += 1) {
      this.set(x, y, color, outline);
    }
  }

  public vLine(x: number, y1: number, y2: number, color: string, outline: string): void {
    const start = Math.min(Math.round(y1), Math.round(y2));
    const end = Math.max(Math.round(y1), Math.round(y2));
    for (let y = start; y <= end; y += 1) {
      this.set(x, y, color, outline);
    }
  }

  /** Draws a sculpted 2px-wide or 3px-wide organic limb segment between two joint points. */
  public limbSegment(
    a: JointPoint,
    b: JointPoint,
    widthPx: 2 | 3,
    shadow: string,
    base: string,
    highlight: string,
    outline: string,
    isBack: boolean
  ): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.5));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const cx = Math.round(a.x + dx * t);
      const cy = Math.round(a.y + dy * t);
      if (widthPx === 3) {
        this.set(cx - 1, cy, shadow, outline);
        this.set(cx, cy, isBack ? shadow : base, outline);
        this.set(cx + 1, cy, isBack ? base : highlight, outline);
      } else {
        this.set(cx, cy, isBack ? shadow : base, outline);
        this.set(cx + 1, cy, isBack ? base : highlight, outline);
      }
    }
  }

  /** Renders all filled pixels PLUS 4-connected selective colored outlines (sel-out) onto ctx. */
  public flushToContext(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT);

    // Pass 1: Selective colored outer silhouette (sel-out) on transparent neighbors
    const dirs: readonly [number, number][] = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (let y = 0; y < HERO_SPRITE_HEIGHT; y += 1) {
      for (let x = 0; x < HERO_SPRITE_WIDTH; x += 1) {
        if (this.cells[y * HERO_SPRITE_WIDTH + x] !== null) {
          continue;
        }
        let outlineColor: string | null = null;
        for (const [ox, oy] of dirs) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx < 0 || nx >= HERO_SPRITE_WIDTH || ny < 0 || ny >= HERO_SPRITE_HEIGHT) {
            continue;
          }
          const neighbor = this.cells[ny * HERO_SPRITE_WIDTH + nx];
          if (neighbor) {
            outlineColor = neighbor.outline;
            break;
          }
        }
        if (outlineColor) {
          ctx.fillStyle = outlineColor;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    // Pass 2: Sculpted interior pixels
    for (let y = 0; y < HERO_SPRITE_HEIGHT; y += 1) {
      for (let x = 0; x < HERO_SPRITE_WIDTH; x += 1) {
        const cell = this.cells[y * HERO_SPRITE_WIDTH + x];
        if (cell) {
          ctx.fillStyle = cell.color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

function resolveCapeColors(chestStyle: ArmorVisualStyle | null): {
  readonly outline: string;
  readonly shadow: string;
  readonly base: string;
  readonly highlight: string;
  readonly isLongMantle: boolean;
} {
  if (chestStyle) {
    return {
      outline: chestStyle.palette.capeOutline,
      shadow: chestStyle.palette.capeShadow,
      base: chestStyle.palette.capeBase,
      highlight: chestStyle.palette.capeHighlight,
      isLongMantle: chestStyle.silhouette === 'ancient' || chestStyle.itemId === 'elemental_cloak',
    };
  }
  return {
    outline: BASE_HERO.capeOutline,
    shadow: BASE_HERO.capeShadow,
    base: BASE_HERO.capeBase,
    highlight: BASE_HERO.capeHighlight,
    isLongMantle: false,
  };
}

function drawFlowingCape(
  buf: HeroPixelBuffer,
  tx: number,
  ty: number,
  capeLift: number,
  capeSpread: number,
  chestStyle: ArmorVisualStyle | null
): void {
  const cape = resolveCapeColors(chestStyle);
  const length = cape.isLongMantle ? 20 : 17;
  const startX = 10 + tx;
  const startY = 17 + ty;

  for (let i = 0; i < length; i += 1) {
    const t = i / (length - 1);
    // Natural curved arc streaming smoothly from shoulder clasp downward & backward
    const sway = Math.round(t * (3.2 + capeSpread * 0.95) + Math.sin(t * Math.PI) * 0.8);
    const lift = Math.round(t * capeLift * 0.95);
    const rowY = startY + i - lift;
    const width = Math.max(2, Math.round(2.4 + t * (cape.isLongMantle ? 4.2 : 3.2)));
    const rightEdge = startX - Math.round(t * (1.2 + capeSpread * 0.45)) + (i < 3 ? 2 : 0);
    const leftEdge = rightEdge - width;

    for (let x = leftEdge; x <= rightEdge; x += 1) {
      let col = cape.base;
      if (x === leftEdge || (i >= length - 2 && (x - leftEdge) % 2 === 0)) {
        col = cape.highlight;
      } else if (x >= rightEdge - 1) {
        col = cape.shadow;
      }
      // Subtle golden hem trim for ancient/royal cape
      if (cape.isLongMantle && i === length - 1 && x > leftEdge && x < rightEdge) {
        col = chestStyle?.palette.trim ?? '#f59e0b';
      }
      buf.set(x - Math.round(sway * 0.35), rowY, col, cape.outline);
    }
  }
}

function drawLegAndBoot(
  buf: HeroPixelBuffer,
  hip: JointPoint,
  knee: JointPoint,
  foot: JointPoint,
  isBack: boolean,
  legsStyle: ArmorVisualStyle | null
): void {
  const pal = legsStyle?.palette;
  const thighShadow = pal ? pal.shadow : BASE_HERO.pantsShadow;
  const thighBase = pal ? pal.base : BASE_HERO.pantsBase;
  const thighHighlight = pal ? pal.highlight : BASE_HERO.pantsHighlight;
  const legOutline = pal ? pal.outline : BASE_HERO.pantsOutline;

  // 1) Thigh segment (hip -> knee)
  buf.limbSegment(hip, knee, 3, thighShadow, thighBase, thighHighlight, legOutline, isBack);

  // 2) Lower leg / Greave segment (knee -> ankle)
  const ankle: JointPoint = { x: foot.x, y: foot.y - 2 };
  if (pal) {
    buf.limbSegment(knee, ankle, 3, pal.shadow, pal.base, pal.highlight, pal.outline, isBack);
    // Sculpted knee-cop (poleyn) & trim rivet
    buf.set(knee.x + 1, knee.y, isBack ? pal.base : pal.highlight, pal.outline);
    buf.set(knee.x, knee.y, isBack ? pal.shadow : pal.base, pal.outline);
    if (legsStyle.silhouette !== 'light_wood') {
      buf.set(knee.x + 1, knee.y - 1, pal.trim, pal.outline);
    }
  } else {
    buf.limbSegment(
      knee,
      ankle,
      3,
      BASE_HERO.pantsShadow,
      BASE_HERO.pantsBase,
      BASE_HERO.pantsHighlight,
      BASE_HERO.pantsOutline,
      isBack
    );
  }

  // 3) Shaped leather or armored sabaton boot with forward-pointing rounded toe
  const bootOutline = pal ? pal.outline : BASE_HERO.bootOutline;
  const bootShadow = pal ? pal.shadow : BASE_HERO.bootShadow;
  const bootBase = pal ? pal.base : BASE_HERO.bootBase;
  const bootHighlight = pal ? pal.highlight : BASE_HERO.bootHighlight;
  const bootTrim = pal ? pal.trim : BASE_HERO.bootHighlight;

  // Boot cuff
  buf.set(foot.x - 1, foot.y - 3, bootShadow, bootOutline);
  buf.set(foot.x, foot.y - 3, isBack ? bootShadow : bootTrim, bootOutline);
  buf.set(foot.x + 1, foot.y - 3, isBack ? bootBase : bootHighlight, bootOutline);

  // Ankle body
  buf.set(foot.x - 1, foot.y - 2, bootShadow, bootOutline);
  buf.set(foot.x, foot.y - 2, isBack ? bootShadow : bootBase, bootOutline);
  buf.set(foot.x + 1, foot.y - 2, isBack ? bootBase : bootHighlight, bootOutline);

  // Instep + forward rounded toe
  buf.set(foot.x - 1, foot.y - 1, bootShadow, bootOutline);
  buf.set(foot.x, foot.y - 1, isBack ? bootShadow : bootBase, bootOutline);
  buf.set(foot.x + 1, foot.y - 1, isBack ? bootBase : bootHighlight, bootOutline);
  buf.set(foot.x + 2, foot.y - 1, isBack ? bootShadow : bootBase, bootOutline);

  // Grounded boot sole (foot.y = 41 -> sole at 41..42, sel-out at 43)
  buf.set(foot.x - 1, foot.y, BASE_HERO.bootSole, bootOutline);
  buf.set(foot.x, foot.y, bootShadow, bootOutline);
  buf.set(foot.x + 1, foot.y, isBack ? bootShadow : bootBase, bootOutline);
  buf.set(foot.x + 2, foot.y, isBack ? bootShadow : bootBase, bootOutline);
  buf.set(foot.x + 3, foot.y, isBack ? BASE_HERO.bootSole : bootShadow, bootOutline);
}

function drawArmLimb(
  buf: HeroPixelBuffer,
  shoulder: JointPoint,
  elbow: JointPoint,
  hand: JointPoint,
  isBack: boolean,
  chestStyle: ArmorVisualStyle | null
): void {
  const pal = chestStyle?.palette;
  const sleeveOutline = pal ? pal.outline : BASE_HERO.tunicOutline;
  const sleeveShadow = pal ? pal.shadow : BASE_HERO.tunicShadow;
  const sleeveBase = pal ? pal.base : BASE_HERO.tunicBase;
  const sleeveHighlight = pal ? pal.highlight : BASE_HERO.tunicHighlight;

  // Upper arm (shoulder -> elbow)
  buf.limbSegment(
    shoulder,
    elbow,
    2,
    sleeveShadow,
    sleeveBase,
    sleeveHighlight,
    sleeveOutline,
    isBack
  );

  // Forearm (elbow -> wrist/hand): armored vambrace if chestplate equipped, else tunic sleeve + cuff
  const wrist: JointPoint = {
    x: Math.round(elbow.x + (hand.x - elbow.x) * 0.65),
    y: Math.round(elbow.y + (hand.y - elbow.y) * 0.65),
  };
  buf.limbSegment(
    elbow,
    wrist,
    2,
    sleeveShadow,
    sleeveBase,
    sleeveHighlight,
    sleeveOutline,
    isBack
  );

  // Hand / Gauntlet
  if (pal) {
    // Armored gauntlet matched to chestplate!
    buf.set(wrist.x, wrist.y, pal.trim, pal.outline);
    buf.set(hand.x - 1, hand.y, pal.shadow, pal.outline);
    buf.set(hand.x, hand.y, isBack ? pal.shadow : pal.base, pal.outline);
    buf.set(hand.x + 1, hand.y, isBack ? pal.base : pal.highlight, pal.outline);
    buf.set(hand.x, hand.y + 1, pal.shadow, pal.outline);
  } else {
    // Warm sculpted skin hand + subtle leather wrist cuff
    buf.set(wrist.x, wrist.y, BASE_HERO.beltBase, BASE_HERO.beltShadow);
    buf.set(hand.x - 1, hand.y, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
    buf.set(hand.x, hand.y, isBack ? BASE_HERO.skinShadow : BASE_HERO.skinBase, BASE_HERO.skinOutline);
    buf.set(
      hand.x + 1,
      hand.y,
      isBack ? BASE_HERO.skinBase : BASE_HERO.skinHighlight,
      BASE_HERO.skinOutline
    );
    buf.set(hand.x, hand.y + 1, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  }

  // Sculpted Pauldron on shoulder when chest armor is equipped
  if (chestStyle && pal) {
    drawPauldron(buf, shoulder.x, shoulder.y, isBack, chestStyle);
  }
}

function drawPauldron(
  buf: HeroPixelBuffer,
  sx: number,
  sy: number,
  isBack: boolean,
  chestStyle: ArmorVisualStyle
): void {
  const pal = chestStyle.palette;
  if (chestStyle.silhouette === 'light_wood') {
    // Organic strapped shoulder guard
    buf.hLine(sx - 1, sx + 1, sy - 1, isBack ? pal.base : pal.highlight, pal.outline);
    buf.hLine(sx - 1, sx + 1, sy, isBack ? pal.shadow : pal.base, pal.outline);
    buf.set(sx, sy + 1, pal.trim, pal.outline);
    return;
  }

  // Rounded knight/elemental/ancient pauldron dome
  buf.hLine(sx - 1, sx + 1, sy - 1, isBack ? pal.base : pal.highlight, pal.outline);
  buf.hLine(sx - 2, sx + 1, sy, isBack ? pal.shadow : pal.base, pal.outline);
  buf.set(sx + 1, sy, isBack ? pal.base : pal.highlight, pal.outline);
  buf.hLine(sx - 1, sx + 1, sy + 1, pal.shadow, pal.outline);
  buf.set(sx, sy + 1, pal.trim, pal.outline);

  // Winged/flared shoulder crest for elemental & ancient armors
  if (chestStyle.hasWingedPauldrons && !isBack) {
    buf.set(sx - 2, sy - 1, pal.trim, pal.outline);
    buf.set(sx - 3, sy - 2, pal.highlight, pal.outline);
    buf.set(sx - 2, sy - 2, pal.accent, pal.outline);
  } else if (chestStyle.hasWingedPauldrons && isBack) {
    buf.set(sx + 2, sy - 1, pal.trim, pal.outline);
    buf.set(sx + 2, sy - 2, pal.base, pal.outline);
  }
}

function drawTorso(
  buf: HeroPixelBuffer,
  tx: number,
  ty: number,
  chestStyle: ArmorVisualStyle | null
): void {
  const cx = 14 + tx;
  const topY = 17 + ty;

  if (!chestStyle) {
    // Sculpted adventurer tunic: sloped shoulders, tapered waist, leather belt + brass buckle, split hem
    // Row 0 (collarbone slope)
    buf.hLine(cx - 3, cx + 2, topY, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
    // Row 1-2 (upper chest, widest)
    for (let dy = 1; dy <= 2; dy += 1) {
      buf.hLine(cx - 4, cx + 3, topY + dy, BASE_HERO.tunicBase, BASE_HERO.tunicOutline);
      buf.vLine(cx - 4, topY + dy, topY + dy, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
      buf.hLine(cx + 1, cx + 3, topY + dy, BASE_HERO.tunicHighlight, BASE_HERO.tunicOutline);
    }
    // Row 3-6 (sculpted chest tapering toward waist)
    for (let dy = 3; dy <= 6; dy += 1) {
      const inset = dy >= 5 ? 1 : 0;
      buf.hLine(cx - 4 + inset, cx + 3, topY + dy, BASE_HERO.tunicBase, BASE_HERO.tunicOutline);
      buf.set(cx - 4 + inset, topY + dy, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
      buf.set(cx - 3 + inset, topY + dy, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
      buf.set(cx + 2, topY + dy, BASE_HERO.tunicHighlight, BASE_HERO.tunicOutline);
      buf.set(cx + 3, topY + dy, BASE_HERO.tunicHighlight, BASE_HERO.tunicOutline);
    }
    // Diagonal adventurer baldric strap across chest for rich silhouette depth
    buf.set(cx - 2, topY + 2, BASE_HERO.beltBase, BASE_HERO.tunicOutline);
    buf.set(cx - 1, topY + 3, BASE_HERO.beltBase, BASE_HERO.tunicOutline);
    buf.set(cx, topY + 4, BASE_HERO.beltBase, BASE_HERO.tunicOutline);
    buf.set(cx + 1, topY + 5, BASE_HERO.beltShadow, BASE_HERO.tunicOutline);

    // Row 7-8 (tapered leather belt + golden buckle)
    buf.hLine(cx - 3, cx + 3, topY + 7, BASE_HERO.beltBase, BASE_HERO.bootOutline);
    buf.hLine(cx - 3, cx - 1, topY + 7, BASE_HERO.beltShadow, BASE_HERO.bootOutline);
    buf.set(cx + 1, topY + 7, BASE_HERO.tunicBuckle, BASE_HERO.bootOutline);
    buf.set(cx + 2, topY + 7, BASE_HERO.tunicTrim, BASE_HERO.bootOutline);

    // Row 9-11 (flared tunic skirt with front center slit so legs articulate cleanly)
    buf.hLine(cx - 4, cx + 3, topY + 8, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
    buf.hLine(cx - 4, cx + 3, topY + 9, BASE_HERO.tunicBase, BASE_HERO.tunicOutline);
    buf.set(cx + 2, topY + 9, BASE_HERO.tunicHighlight, BASE_HERO.tunicOutline);
    buf.hLine(cx - 4, cx - 1, topY + 10, BASE_HERO.tunicShadow, BASE_HERO.tunicOutline);
    buf.hLine(cx + 1, cx + 3, topY + 10, BASE_HERO.tunicBase, BASE_HERO.tunicOutline);
    buf.set(cx - 3, topY + 10, BASE_HERO.tunicTrim, BASE_HERO.tunicOutline);
    buf.set(cx + 2, topY + 10, BASE_HERO.tunicTrim, BASE_HERO.tunicOutline);
    return;
  }

  // Sculpted Armored Cuirass / Chestplate (4 distinct silhouettes!)
  const pal: ArmorPalette = chestStyle.palette;
  // Row 0: armored gorget / shoulder slope
  buf.hLine(cx - 3, cx + 3, topY, pal.shadow, pal.outline);
  buf.hLine(cx - 1, cx + 2, topY, pal.trim, pal.outline);

  // Row 1-6: contoured breastplate (curved chest bevel, NOT a flat box)
  for (let dy = 1; dy <= 6; dy += 1) {
    const left = dy >= 5 ? cx - 3 : cx - 4;
    const right = dy >= 6 ? cx + 3 : cx + 4;
    buf.hLine(left, right, topY + dy, pal.base, pal.outline);
    // Shaded back-side curvature
    buf.set(left, topY + dy, pal.shadow, pal.outline);
    buf.set(left + 1, topY + dy, pal.shadow, pal.outline);
    // Front specular chest curve
    if (dy <= 4) {
      buf.set(right - 1, topY + dy, pal.highlight, pal.outline);
      buf.set(right, topY + dy, dy === 2 || dy === 3 ? pal.highlight : pal.base, pal.outline);
    } else {
      buf.set(right, topY + dy, pal.shadow, pal.outline);
    }
  }

  // Silhouette-specific chest detail
  if (chestStyle.silhouette === 'light_wood') {
    // Carved bark grain + leather diagonal strap + elemental herb clasp
    buf.set(cx - 2, topY + 2, BASE_HERO.beltBase, pal.outline);
    buf.set(cx - 1, topY + 3, BASE_HERO.beltBase, pal.outline);
    buf.set(cx, topY + 4, BASE_HERO.beltBase, pal.outline);
    buf.set(cx + 1, topY + 5, BASE_HERO.beltShadow, pal.outline);
    buf.set(cx + 1, topY + 2, pal.trim, pal.outline);
    buf.set(cx + 2, topY + 3, pal.accent, pal.outline);
  } else if (chestStyle.hasRuneCore) {
    // Glowing 2x3 elemental / ancient rune core embedded cleanly in center chest
    buf.set(cx + 1, topY + 2, pal.trim, pal.outline);
    buf.set(cx, topY + 3, pal.trim, pal.outline);
    buf.set(cx + 1, topY + 3, pal.accent, pal.outline);
    buf.set(cx + 2, topY + 3, pal.trim, pal.outline);
    buf.set(cx + 1, topY + 4, pal.trim, pal.outline);
  } else {
    // Knight metal V-bevel ridge + brass chest trim
    buf.hLine(cx - 1, cx + 3, topY + 1, pal.highlight, pal.outline);
    buf.set(cx + 1, topY + 2, pal.highlight, pal.outline);
    buf.set(cx + 1, topY + 3, pal.highlight, pal.outline);
    buf.hLine(cx - 2, cx + 2, topY + 5, pal.shadow, pal.outline);
  }

  // Row 7: Armored waist belt & centerpiece buckle
  buf.hLine(cx - 3, cx + 3, topY + 7, pal.shadow, pal.outline);
  buf.hLine(cx, cx + 2, topY + 7, pal.trim, pal.outline);
  buf.set(cx + 1, topY + 7, pal.accent, pal.outline);

  // Row 8-10: Articulated armored tassets (hip plates with center split for legs)
  buf.hLine(cx - 4, cx - 1, topY + 8, pal.base, pal.outline);
  buf.hLine(cx + 1, cx + 3, topY + 8, pal.base, pal.outline);
  buf.set(cx - 4, topY + 8, pal.shadow, pal.outline);
  buf.set(cx + 3, topY + 8, pal.highlight, pal.outline);

  buf.hLine(cx - 4, cx - 1, topY + 9, pal.shadow, pal.outline);
  buf.hLine(cx + 1, cx + 3, topY + 9, pal.base, pal.outline);
  buf.set(cx - 2, topY + 9, pal.trim, pal.outline);
  buf.set(cx + 2, topY + 9, pal.trim, pal.outline);

  buf.hLine(cx - 3, cx - 1, topY + 10, pal.shadow, pal.outline);
  buf.hLine(cx + 1, cx + 2, topY + 10, pal.shadow, pal.outline);
}

function drawNeckAndScarf(
  buf: HeroPixelBuffer,
  hx: number,
  hy: number,
  chestStyle: ArmorVisualStyle | null
): void {
  const cx = 14 + hx;
  const neckY = 15 + hy;

  // Narrow 4px sculpted neck (clear silhouette break between rounded head & sloped shoulders!)
  buf.hLine(cx - 2, cx + 1, neckY, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  buf.set(cx, neckY, BASE_HERO.skinBase, BASE_HERO.skinOutline);
  buf.hLine(cx - 2, cx + 1, neckY + 1, BASE_HERO.skinShadow, BASE_HERO.skinOutline);

  // Draped collar / adventurer scarf / armored gorget wrap
  if (chestStyle && chestStyle.silhouette !== 'light_wood') {
    const pal = chestStyle.palette;
    buf.hLine(cx - 3, cx + 2, neckY + 1, pal.shadow, pal.outline);
    buf.hLine(cx - 2, cx + 2, neckY + 2, pal.base, pal.outline);
    buf.set(cx + 1, neckY + 2, pal.trim, pal.outline);
    buf.set(cx + 2, neckY + 2, pal.highlight, pal.outline);
  } else {
    const scOut = chestStyle ? chestStyle.palette.capeOutline : BASE_HERO.scarfOutline;
    const scShd = chestStyle ? chestStyle.palette.capeShadow : BASE_HERO.scarfShadow;
    const scBas = chestStyle ? chestStyle.palette.capeBase : BASE_HERO.scarfBase;
    const scHi = chestStyle ? chestStyle.palette.capeHighlight : BASE_HERO.scarfHighlight;
    buf.hLine(cx - 3, cx + 2, neckY + 1, scShd, scOut);
    buf.hLine(cx - 3, cx + 3, neckY + 2, scBas, scOut);
    buf.hLine(cx, cx + 2, neckY + 2, scHi, scOut);
    // Tiny front scarf tail tuck
    buf.set(cx - 1, neckY + 3, scBas, scOut);
    buf.set(cx, neckY + 3, scHi, scOut);
  }
}

function drawSculptedHeadAndHair(
  buf: HeroPixelBuffer,
  hx: number,
  hy: number,
  pose: HeroPoseId,
  helmetStyle: ArmorVisualStyle | null
): void {
  const cx = 14 + hx;
  const topY = 5 + hy;

  // 1) Rounded 3/4 skull & jawline (chamfered crown & tapered chin — ZERO rectangular box!)
  // Row 0: rounded top crown
  buf.hLine(cx - 2, cx + 2, topY, BASE_HERO.skinBase, BASE_HERO.skinOutline);
  // Row 1: forehead
  buf.hLine(cx - 3, cx + 3, topY + 1, BASE_HERO.skinBase, BASE_HERO.skinOutline);
  // Rows 2-7: sculpted 3/4 face volume
  for (let dy = 2; dy <= 7; dy += 1) {
    const left = dy === 7 ? cx - 3 : cx - 4;
    const right = dy === 6 ? cx + 5 : cx + 4; // subtle 1px nose ridge at dy=6!
    buf.hLine(left, right, topY + dy, BASE_HERO.skinBase, BASE_HERO.skinOutline);
    buf.set(left, topY + dy, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
    buf.set(left + 1, topY + dy, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
    buf.set(right, topY + dy, BASE_HERO.skinHighlight, BASE_HERO.skinOutline);
  }
  // Row 8: tapered jawline
  buf.hLine(cx - 3, cx + 3, topY + 8, BASE_HERO.skinBase, BASE_HERO.skinOutline);
  buf.set(cx - 3, topY + 8, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  buf.set(cx + 3, topY + 8, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  // Row 9: sculpted rounded chin
  buf.hLine(cx - 2, cx + 2, topY + 9, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  buf.set(cx + 1, topY + 9, BASE_HERO.skinBase, BASE_HERO.skinOutline);

  // Subtle ear contour on back-cheek
  buf.set(cx - 3, topY + 5, BASE_HERO.skinShadow, BASE_HERO.skinOutline);

  // 2) Expressive 3/4 eyes, brows, and cheek tone
  if (pose === 'hurt') {
    // Wincing hurt expression
    buf.hLine(cx + 1, cx + 3, topY + 5, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.set(cx + 2, topY + 6, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.hLine(cx - 1, cx, topY + 5, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.hLine(cx + 1, cx + 2, topY + 8, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  } else {
    // Expressive front eye (2px dark iris + crisp 1px glint) & 3/4 rear eye
    buf.hLine(cx + 1, cx + 3, topY + 4, BASE_HERO.brow, BASE_HERO.skinOutline);
    buf.set(cx - 1, topY + 4, BASE_HERO.brow, BASE_HERO.skinOutline);

    buf.set(cx + 2, topY + 5, BASE_HERO.eyeWhite, BASE_HERO.skinOutline);
    buf.set(cx + 3, topY + 5, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.set(cx + 2, topY + 6, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.set(cx + 3, topY + 6, BASE_HERO.eyeDark, BASE_HERO.skinOutline);

    // Subtle 3/4 rear eye for face depth
    buf.set(cx - 1, topY + 5, BASE_HERO.eyeDark, BASE_HERO.skinOutline);
    buf.set(cx - 1, topY + 6, BASE_HERO.eyeDark, BASE_HERO.skinOutline);

    // Warm cheek tint & subtle mouth shadow
    buf.set(cx + 1, topY + 7, BASE_HERO.cheek, BASE_HERO.skinOutline);
    buf.set(cx + 2, topY + 8, BASE_HERO.skinShadow, BASE_HERO.skinOutline);
  }

  // 3) Layered windswept chestnut hair (drawn fully when no helmet OR when wearing an open royal crown!)
  const showFullHair = !helmetStyle || helmetStyle.helmetVariant === 'royal_crown';
  const windShift =
    pose === 'walk_0' ||
    pose === 'walk_2' ||
    pose === 'fall' ||
    pose === 'attack_1' ||
    pose === 'mount_sit'
      ? -1
      : 0;

  if (showFullHair) {
    // Crown volume with organic tuft silhouette (extends smoothly 1-2px above/behind skull)
    buf.hLine(cx - 2, cx + 2, topY - 1, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx, topY - 2, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx + 1, topY - 2, BASE_HERO.hairBase, BASE_HERO.hairOutline);

    buf.hLine(cx - 4, cx + 3, topY, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.hLine(cx - 1, cx + 2, topY, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx - 4, topY, BASE_HERO.hairShadow, BASE_HERO.hairOutline);

    buf.hLine(cx - 5, cx + 4, topY + 1, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.hLine(cx - 2, cx + 2, topY + 1, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx - 5, topY + 1, BASE_HERO.hairShadow, BASE_HERO.hairOutline);

    // Sweeping front fringe bangs across forehead (layered, jagged natural locks)
    buf.hLine(cx - 5, cx + 4, topY + 2, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.set(cx + 4, topY + 2, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx + 5, topY + 2, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.hLine(cx - 5, cx - 1, topY + 3, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.set(cx + 1, topY + 3, BASE_HERO.hairHighlight, BASE_HERO.hairOutline);
    buf.set(cx + 3, topY + 3, BASE_HERO.hairBase, BASE_HERO.hairOutline);

    // Sideburn framing cheek + layered windswept nape tufts trailing 1-2px behind head
    buf.hLine(cx - 5 + windShift, cx - 2, topY + 4, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
    buf.set(cx - 3, topY + 4, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.hLine(cx - 6 + windShift, cx - 3, topY + 5, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
    buf.set(cx - 4, topY + 5, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.hLine(cx - 6 + windShift, cx - 3, topY + 6, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
    buf.set(cx - 5 + windShift, topY + 7, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
    buf.set(cx - 4 + windShift, topY + 7, BASE_HERO.hairBase, BASE_HERO.hairOutline);
    buf.set(cx - 5 + windShift, topY + 8, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
  } else {
    // Under-helmet hair nape & subtle front bang tuft so hero never looks bald under a helm
    buf.hLine(cx - 4, cx - 2, topY + 7, BASE_HERO.hairShadow, BASE_HERO.hairOutline);
    buf.set(cx - 4 + windShift, topY + 8, BASE_HERO.hairBase, BASE_HERO.hairOutline);
  }

  // 4) Sculpted Fitted Helmet / Hood / Crown
  if (helmetStyle) {
    drawFittedHelmet(buf, cx, topY, helmetStyle);
  }
}

function drawFittedHelmet(
  buf: HeroPixelBuffer,
  cx: number,
  topY: number,
  helmetStyle: ArmorVisualStyle
): void {
  const pal = helmetStyle.palette;

  switch (helmetStyle.helmetVariant) {
    case 'royal_crown': {
      // Mythic Crown of Balance — sits regally atop the hero's sculpted chestnut hair!
      buf.hLine(cx - 3, cx + 4, topY, pal.base, pal.outline);
      buf.hLine(cx - 1, cx + 3, topY, pal.highlight, pal.outline);
      buf.hLine(cx - 3, cx + 3, topY - 1, pal.base, pal.outline);
      // Crown spires + central radiant prismatic gem
      buf.set(cx - 3, topY - 2, pal.base, pal.outline);
      buf.set(cx - 1, topY - 2, pal.highlight, pal.outline);
      buf.set(cx + 1, topY - 2, pal.highlight, pal.outline);
      buf.set(cx + 1, topY - 3, pal.accent, pal.outline);
      buf.set(cx + 3, topY - 2, pal.highlight, pal.outline);
      buf.set(cx + 1, topY - 1, pal.trim, pal.outline);
      buf.set(cx + 2, topY, pal.trim, pal.outline);
      return;
    }

    case 'hood': {
      // Organic ranger wood/leather hood wrapping skull & brow, leaving face expressive
      buf.hLine(cx - 3, cx + 3, topY - 1, pal.highlight, pal.outline);
      buf.hLine(cx - 4, cx + 4, topY, pal.base, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 1, pal.base, pal.outline);
      buf.hLine(cx - 1, cx + 4, topY + 1, pal.highlight, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 2, pal.shadow, pal.outline);
      buf.hLine(cx + 1, cx + 4, topY + 2, pal.trim, pal.outline);
      // Hood sides & back drape
      for (let dy = 3; dy <= 7; dy += 1) {
        buf.hLine(cx - 5, cx - 2, topY + dy, dy > 5 ? pal.shadow : pal.base, pal.outline);
      }
      buf.hLine(cx - 6, cx - 3, topY + 6, pal.shadow, pal.outline);
      buf.hLine(cx - 5, cx - 3, topY + 8, pal.shadow, pal.outline);
      return;
    }

    case 'horned_helm': {
      // Elemental forged horned helm (Fire Guardian / Lightning Storm)
      // Domed crown
      buf.hLine(cx - 3, cx + 3, topY - 1, pal.highlight, pal.outline);
      buf.hLine(cx - 4, cx + 4, topY, pal.base, pal.outline);
      buf.hLine(cx - 2, cx + 3, topY, pal.highlight, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 1, pal.base, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 2, pal.base, pal.outline);
      // Glowing elemental brow band
      buf.hLine(cx - 3, cx + 5, topY + 3, pal.trim, pal.outline);
      buf.set(cx + 2, topY + 3, pal.accent, pal.outline);
      buf.set(cx + 3, topY + 3, pal.accent, pal.outline);
      // Sweeping curved elemental horns rising above temples
      buf.set(cx - 4, topY - 1, pal.trim, pal.outline);
      buf.set(cx - 5, topY - 2, pal.trim, pal.outline);
      buf.set(cx - 4, topY - 3, pal.accent, pal.outline);
      buf.set(cx + 3, topY - 1, pal.trim, pal.outline);
      buf.set(cx + 4, topY - 2, pal.trim, pal.outline);
      buf.set(cx + 5, topY - 3, pal.accent, pal.outline);
      // Protective side & cheek guards (eyes stay visible & fierce!)
      for (let dy = 4; dy <= 7; dy += 1) {
        buf.hLine(cx - 5, cx - 2, topY + dy, dy >= 6 ? pal.shadow : pal.base, pal.outline);
      }
      buf.set(cx - 1, topY + 7, pal.base, pal.outline);
      buf.set(cx, topY + 7, pal.shadow, pal.outline);
      buf.set(cx - 3, topY + 8, pal.shadow, pal.outline);
      buf.set(cx - 2, topY + 8, pal.base, pal.outline);
      return;
    }

    case 'frost_crown': {
      // Crystalline glacier/elemental helm with ice spires & radiant forehead gem
      buf.hLine(cx - 3, cx + 3, topY - 1, pal.highlight, pal.outline);
      buf.hLine(cx - 4, cx + 4, topY, pal.base, pal.outline);
      buf.hLine(cx - 1, cx + 3, topY, pal.highlight, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 1, pal.base, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 2, pal.base, pal.outline);
      buf.hLine(cx - 4, cx + 5, topY + 3, pal.shadow, pal.outline);
      buf.hLine(cx + 1, cx + 4, topY + 3, pal.highlight, pal.outline);
      // Crystalline crown spires
      buf.set(cx - 2, topY - 2, pal.highlight, pal.outline);
      buf.set(cx + 1, topY - 2, pal.accent, pal.outline);
      buf.set(cx + 1, topY - 3, pal.highlight, pal.outline);
      buf.set(cx + 3, topY - 2, pal.highlight, pal.outline);
      // Luminous brow crystal
      buf.set(cx + 2, topY + 2, pal.accent, pal.outline);
      buf.set(cx + 3, topY + 2, pal.trim, pal.outline);
      // Sculpted temple & ear guards
      for (let dy = 4; dy <= 7; dy += 1) {
        buf.hLine(cx - 5, cx - 2, topY + dy, dy > 5 ? pal.shadow : pal.base, pal.outline);
      }
      buf.set(cx - 1, topY + 7, pal.highlight, pal.outline);
      return;
    }

    case 'visored_helm':
    default: {
      // Classic sculpted knight dome helm (Iron / Copper / Gold / Earth) with crest ridge, open visor & cheek guards
      // Top plume / forged crest ridge
      buf.hLine(cx - 2, cx + 2, topY - 2, pal.trim, pal.outline);
      buf.set(cx - 3, topY - 1, pal.trim, pal.outline);
      buf.hLine(cx - 2, cx + 3, topY - 1, pal.highlight, pal.outline);
      // Rounded helmet dome
      buf.hLine(cx - 4, cx + 4, topY, pal.base, pal.outline);
      buf.hLine(cx - 1, cx + 3, topY, pal.highlight, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 1, pal.base, pal.outline);
      buf.hLine(cx, cx + 4, topY + 1, pal.highlight, pal.outline);
      buf.hLine(cx - 5, cx + 5, topY + 2, pal.base, pal.outline);
      buf.set(cx - 5, topY + 2, pal.shadow, pal.outline);
      // Sculpted brow visor rim (trim accent)
      buf.hLine(cx - 5, cx + 5, topY + 3, pal.shadow, pal.outline);
      buf.hLine(cx, cx + 5, topY + 3, pal.highlight, pal.outline);
      buf.set(cx + 2, topY + 3, pal.trim, pal.outline);
      // Curved back-skull + cheek plates leaving eyes clearly visible!
      for (let dy = 4; dy <= 7; dy += 1) {
        buf.hLine(cx - 5, cx - 2, topY + dy, dy >= 6 ? pal.shadow : pal.base, pal.outline);
      }
      buf.set(cx - 1, topY + 7, pal.base, pal.outline);
      buf.set(cx, topY + 7, pal.highlight, pal.outline);
      buf.set(cx - 3, topY + 8, pal.shadow, pal.outline);
      buf.set(cx - 2, topY + 8, pal.base, pal.outline);
      buf.set(cx - 1, topY + 8, pal.shadow, pal.outline);
      return;
    }
  }
}

/**
 * Core single-source renderer: paints ONE exact 28x44 hero frame onto any Canvas2D context.
 */
export function renderHeroPoseToCanvas(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseId,
  loadout: HeroVisualLoadout
): void {
  const layout = HERO_POSE_LAYOUTS[pose];
  const rig = POSE_RIGS[pose];

  const helmetStyle = loadout.hideHelmet
    ? null
    : resolveArmorVisualStyle(loadout.helmetItemId ? getItemById(loadout.helmetItemId) : null);
  const chestStyle = resolveArmorVisualStyle(
    loadout.chestItemId ? getItemById(loadout.chestItemId) : null
  );
  const legsStyle = resolveArmorVisualStyle(
    loadout.legsItemId ? getItemById(loadout.legsItemId) : null
  );

  const buf = new HeroPixelBuffer();

  // Strict painter's order (back -> front):
  // 1) Seamless shoulder-attached flowing cape
  drawFlowingCape(buf, layout.torsoDx, layout.torsoDy, layout.capeLift, layout.capeSpread, chestStyle);
  // 2) Back arm (shaded depth)
  drawArmLimb(buf, rig.backShoulder, rig.backElbow, rig.backHand, true, chestStyle);
  // 3) Back leg & shaped boot / greave
  drawLegAndBoot(buf, rig.backLegHip, rig.backLegKnee, rig.backLegFoot, true, legsStyle);
  // 4) Tapered torso / sculpted breastplate + tassets
  drawTorso(buf, layout.torsoDx, layout.torsoDy, chestStyle);
  // 5) Front leg & shaped boot / greave
  drawLegAndBoot(buf, rig.frontLegHip, rig.frontLegKnee, rig.frontLegFoot, false, legsStyle);
  // 6) Distinct narrow neck + draped scarf/gorget
  drawNeckAndScarf(buf, layout.headDx, layout.headDy, chestStyle);
  // 7) Rounded 3/4 head, expressive eyes, windswept layered hair, and fitted helmet
  drawSculptedHeadAndHair(buf, layout.headDx, layout.headDy, pose, helmetStyle);
  // 8) Front arm, pauldron & gauntlet/hand (topmost body layer)
  drawArmLimb(buf, rig.frontShoulder, rig.frontElbow, rig.frontHand, false, chestStyle);

  buf.flushToContext(ctx);
}

/**
 * Renders the exact same 28x44 sculptural hero + equipped armor at crisp integer pixel scale
 * onto the Inventory Paper-Doll canvas (zero separate drawing code!).
 */
export function renderHeroPaperDoll(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  options: PaperDollRenderOptions
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  const offscreen = document.createElement('canvas');
  offscreen.width = HERO_SPRITE_WIDTH;
  offscreen.height = HERO_SPRITE_HEIGHT;
  const octx = offscreen.getContext('2d');
  if (!octx) {
    return;
  }

  renderHeroPoseToCanvas(octx, options.pose ?? 'idle_0', options.loadout);

  const scale = Math.max(
    1,
    Math.floor(Math.min(canvasWidth / HERO_SPRITE_WIDTH, canvasHeight / HERO_SPRITE_HEIGHT))
  );
  const drawW = HERO_SPRITE_WIDTH * scale;
  const drawH = HERO_SPRITE_HEIGHT * scale;
  const dx = Math.floor((canvasWidth - drawW) / 2);
  const dy = Math.floor(canvasHeight - drawH);

  // Subtle grounded pedestal contact shadow
  ctx.fillStyle = 'rgba(2, 6, 18, 0.52)';
  ctx.fillRect(dx + 6 * scale, dy + 42 * scale, 16 * scale, 2 * scale);

  // Subtle upgraded/gem aura glow around hero
  if (options.auraColorHex) {
    ctx.save();
    ctx.strokeStyle = options.auraColorHex;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = Math.max(1, Math.floor(scale * 0.5));
    ctx.strokeRect(dx + 4 * scale, dy + 2 * scale, 20 * scale, 41 * scale);
    ctx.restore();
  }

  ctx.drawImage(
    offscreen,
    0,
    0,
    HERO_SPRITE_WIDTH,
    HERO_SPRITE_HEIGHT,
    dx,
    dy,
    drawW,
    drawH
  );
}

/**
 * Builds deterministic texture key for a baked composite hero loadout + pose.
 */
export function getHeroLoadoutTextureKey(signatureHash: string, pose: HeroPoseId): string {
  return `hero_v301_${signatureHash}_${pose}`;
}

export function hashVisualSignature(signature: string): string {
  let h = 2166136261;
  for (let i = 0; i < signature.length; i += 1) {
    h ^= signature.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Bakes all 15 crisp 28x44 animation frames for the given equipment loadout onto Phaser
 * CanvasTextures once (cached per signature; 0 per-frame Graphics draw cost!).
 */
export function bakeHeroLoadoutTextures(
  scene: Phaser.Scene,
  loadout: HeroVisualLoadout,
  signature: string
): Readonly<Record<HeroPoseId, string>> {
  const sigHash = hashVisualSignature(signature);
  const keys: Partial<Record<HeroPoseId, string>> = {};

  for (const pose of ALL_HERO_POSE_IDS) {
    const texKey = getHeroLoadoutTextureKey(sigHash, pose);
    if (!scene.textures.exists(texKey)) {
      const canvasTex = scene.textures.createCanvas(
        texKey,
        HERO_SPRITE_WIDTH,
        HERO_SPRITE_HEIGHT
      );
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        renderHeroPoseToCanvas(ctx, pose, loadout);
        canvasTex.refresh();
      }
    }
    keys[pose] = texKey;
  }

  return Object.freeze(keys as Record<HeroPoseId, string>);
}

/**
 * Safely destroys a baked 15-frame texture set from Phaser's TextureManager (zero memory leaks).
 */
export function destroyHeroLoadoutTextures(
  scene: Phaser.Scene,
  poseKeys: Readonly<Record<HeroPoseId, string>>
): void {
  if (!scene.textures) {
    return;
  }
  for (const pose of ALL_HERO_POSE_IDS) {
    const key = poseKeys[pose];
    if (key && scene.textures.exists(key)) {
      scene.textures.remove(key);
    }
  }
}
