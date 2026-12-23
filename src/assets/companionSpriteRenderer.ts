import type Phaser from 'phaser';
import type { MountId, PetId } from '../data/types';
import {
  getMountFrameTextureKey,
  getPetFrameTextureKey,
  MOUNT_SPRITE_HEIGHT,
  MOUNT_SPRITE_WIDTH,
  PET_SPRITE_HEIGHT,
  PET_SPRITE_WIDTH,
  resolveMountVisualProfile,
  resolvePetVisualProfile,
  type CompanionAnimFrame4,
  type CompanionPalette,
  type MountVisualProfile,
  type PetVisualProfile,
} from './companionVisualLogic';

const EMPTY = '';

class CompanionPixelBuffer {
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
    p: Pick<CompanionPalette, 'shadow' | 'base' | 'highlight'>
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
          const light = -dx / (rx + 0.5) * 0.45 - dy / (ry + 0.5) * 0.65;
          const color = light > 0.25 ? p.highlight : light < -0.25 ? p.shadow : p.base;
          this.set(px, py, color);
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
        this.rect(px, py, thick, thick, color);
      }
    }
  }

  public applyOutline(outlineColor: string): void {
    const toOutline: Array<[number, number]> = [];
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
          toOutline.push([x, y]);
        }
      }
    }
    for (const [x, y] of toOutline) {
      this.set(x, y, outlineColor);
    }
  }

  public paintToContext(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, this.w, this.h);
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        const color = this.cells[y * this.w + x];
        if (color !== EMPTY) {
          ctx.fillStyle = color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

function drawPetFrame(profile: PetVisualProfile, frame: CompanionAnimFrame4): CompanionPixelBuffer {
  const buf = new CompanionPixelBuffer(PET_SPRITE_WIDTH, PET_SPRITE_HEIGHT);
  const p = profile.palette;
  const bob = frame === 1 ? -1 : frame === 3 ? 1 : 0;

  switch (profile.id) {
    case 'pet_ember_wisp': {
      // Flame crest swaying with frame
      const tipX = 10 + (frame === 1 ? -1 : frame === 3 ? 1 : 0);
      buf.line(10, 8 + bob, tipX, 2 + bob, p.base, 2);
      buf.set(tipX, 1 + bob, p.highlight);
      buf.set(tipX + (frame % 2 === 0 ? -1 : 1), 4 + bob, profile.secondaryAccent);
      // Glowing wisp orb body
      buf.shadedEllipse(10, 11 + bob, 4.6, 4.8, p);
      buf.ellipse(10, 11 + bob, 2.3, 2.5, p.accent);
      // Tail sparks
      buf.set(7, 16 + bob, p.shadow);
      buf.set(13, 15 + bob, p.highlight);
      buf.set(10 + (frame === 2 ? 1 : -1), 17 + bob, p.accent);
      // Bright eyes
      buf.set(8, 10 + bob, p.outline);
      buf.set(12, 10 + bob, p.outline);
      buf.set(8, 9 + bob, p.eye);
      buf.set(12, 9 + bob, p.eye);
      buf.applyOutline(p.outline);
      break;
    }
    case 'pet_frost_sprite': {
      const wingLift = frame === 1 ? -2 : frame === 3 ? 2 : 0;
      // Crystalline butterfly/pixie wings
      buf.ellipse(5, 9 + bob + wingLift * 0.5, 3.2, 2.2, p.highlight);
      buf.ellipse(15, 9 + bob + wingLift * 0.5, 3.2, 2.2, p.highlight);
      buf.ellipse(6, 13 + bob - wingLift * 0.3, 2.1, 1.7, p.base);
      buf.ellipse(14, 13 + bob - wingLift * 0.3, 2.1, 1.7, p.base);
      // Frost core + skirt
      buf.shadedEllipse(10, 10 + bob, 3.2, 3.6, p);
      buf.rect(8, 13 + bob, 4, 3, profile.secondaryAccent);
      // Ice crown crystal
      buf.set(10, 4 + bob, p.accent);
      buf.set(9, 5 + bob, p.highlight);
      buf.set(11, 5 + bob, p.highlight);
      // Eyes
      buf.set(9, 10 + bob, p.eye);
      buf.set(11, 10 + bob, p.eye);
      buf.applyOutline(p.outline);
      break;
    }
    case 'pet_forest_owl': {
      const wingY = frame === 1 ? 8 : frame === 3 ? 12 : 10;
      // Wings flapping
      buf.ellipse(4, wingY + bob, 2.6, 2.0, p.shadow);
      buf.ellipse(16, wingY + bob, 2.6, 2.0, p.shadow);
      buf.set(3, wingY + bob - 1, p.highlight);
      buf.set(17, wingY + bob - 1, p.highlight);
      // Round feathered owl body
      buf.shadedEllipse(10, 11 + bob, 4.4, 4.8, p);
      // Pale chest feathers
      buf.ellipse(10, 13 + bob, 2.6, 2.4, p.accent);
      // Ear tufts
      buf.set(7, 5 + bob, p.shadow);
      buf.set(6, 4 + bob, p.highlight);
      buf.set(13, 5 + bob, p.shadow);
      buf.set(14, 4 + bob, p.highlight);
      // Big glowing lantern eyes + beak
      buf.rect(7, 8 + bob, 2, 2, p.eye);
      buf.rect(11, 8 + bob, 2, 2, p.eye);
      buf.set(8, 9 + bob, p.outline);
      buf.set(12, 9 + bob, p.outline);
      buf.set(10, 10 + bob, '#f59e0b');
      // Leaf crest detail
      buf.set(10, 5 + bob, profile.secondaryAccent);
      buf.applyOutline(p.outline);
      break;
    }
    case 'pet_crystal_beetle': {
      const wingSpread = frame % 2 === 1 ? 2 : 0;
      // Shimmering crystal wings
      buf.ellipse(5 - wingSpread * 0.5, 8 + bob, 2.4, 1.5, p.accent);
      buf.ellipse(15 + wingSpread * 0.5, 8 + bob, 2.4, 1.5, p.accent);
      // Faceted quartz carapace
      buf.shadedEllipse(10, 11 + bob, 4.8, 3.8, p);
      buf.line(10, 8 + bob, 10, 14 + bob, p.outline);
      buf.set(8, 9 + bob, profile.secondaryAccent);
      buf.set(12, 9 + bob, p.accent);
      buf.set(8, 12 + bob, p.highlight);
      buf.set(12, 12 + bob, p.highlight);
      // Antennae + eyes
      buf.line(8, 7 + bob, 6, 4 + bob, p.accent);
      buf.line(12, 7 + bob, 14, 4 + bob, p.accent);
      buf.set(8, 14 + bob, p.eye);
      buf.set(12, 14 + bob, p.eye);
      buf.applyOutline(p.outline);
      break;
    }
    case 'pet_ancient_lantern': {
      const sway = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      // Top ring & cap
      buf.rect(9, 2 + bob, 2, 2, p.highlight);
      buf.rect(7, 4 + bob, 6, 2, p.base);
      buf.rect(6, 5 + bob, 8, 1, p.highlight);
      // Lantern glass chamber with radiant core
      buf.rect(6, 6 + bob, 8, 8, p.accent);
      buf.ellipse(10 + sway * 0.3, 10 + bob, 2.4, 2.8, p.eye);
      // Ornate bronze ribs
      buf.line(6, 6 + bob, 6, 14 + bob, p.shadow);
      buf.line(13, 6 + bob, 13, 14 + bob, p.shadow);
      buf.line(10, 6 + bob, 10, 14 + bob, p.base);
      // Base + glowing rune tassel
      buf.rect(7, 14 + bob, 6, 2, p.base);
      buf.set(10 + sway, 16 + bob, profile.secondaryAccent);
      buf.set(10 + sway, 17 + bob, p.accent);
      buf.applyOutline(p.outline);
      break;
    }
  }

  return buf;
}

function drawSculptedSaddle(
  buf: CompanionPixelBuffer,
  centerX: number,
  seatY: number,
  saddleColor: string,
  saddleTrim: string,
  outline: string
): void {
  // Raised rear cantle & front pommel forming a clear concave rider seat
  buf.rect(centerX - 5, seatY - 2, 2, 3, saddleColor);
  buf.rect(centerX + 4, seatY - 2, 2, 3, saddleColor);
  buf.set(centerX - 5, seatY - 2, saddleTrim);
  buf.set(centerX + 5, seatY - 2, saddleTrim);
  // Concave saddle seat bed & draped side flap over mount flank
  buf.rect(centerX - 4, seatY, 9, 4, saddleColor);
  buf.rect(centerX - 3, seatY + 4, 7, 2, saddleColor);
  // Gold/elemental stitched trim & stirrup strap
  buf.rect(centerX - 4, seatY + 3, 9, 1, saddleTrim);
  buf.rect(centerX - 3, seatY + 5, 7, 1, saddleTrim);
  buf.line(centerX, seatY + 4, centerX, seatY + 8, outline, 1);
  buf.rect(centerX - 1, seatY + 8, 3, 1, saddleTrim);
}

function drawMountFrame(
  profile: MountVisualProfile,
  frame: CompanionAnimFrame4
): CompanionPixelBuffer {
  const buf = new CompanionPixelBuffer(MOUNT_SPRITE_WIDTH, MOUNT_SPRITE_HEIGHT);
  const p = profile.palette;
  // Mount faces RIGHT by default (Phaser flipX mirrors cleanly for LEFT)
  const strideA = frame === 0 ? 0 : frame === 1 ? -4 : frame === 2 ? 0 : 4;
  const strideB = -strideA;
  const bodyBob = frame === 1 || frame === 3 ? -1 : 0;

  switch (profile.id) {
    case 'mount_forest_stag': {
      // Back legs (darker shadow depth)
      buf.line(13, 22 + bodyBob, 11 + strideB, 34, p.shadow, 2.4);
      buf.line(29, 22 + bodyBob, 30 + strideA, 34, p.shadow, 2.4);
      // Hooves
      buf.rect(10 + strideB, 33, 3, 2, p.outline);
      buf.rect(29 + strideA, 33, 3, 2, p.outline);
      // White stag tail tuft
      buf.ellipse(8, 17 + bodyBob, 2.8, 2.0, p.accent);
      // Broad noble stag torso & chest
      buf.shadedEllipse(22, 19 + bodyBob, 12.2, 5.8, p);
      buf.ellipse(21, 23 + bodyBob, 8.8, 2.2, p.accent);
      // Concave forest-leather saddle (center x=21, seat floor y=14)
      drawSculptedSaddle(buf, 21, 14 + bodyBob, profile.saddleColor, profile.saddleTrim, p.outline);
      // Tall proud neck, mane crest & sculpted head
      buf.line(31, 17 + bodyBob, 35, 10 + bodyBob, p.base, 4.8);
      buf.line(30, 15 + bodyBob, 33, 9 + bodyBob, p.highlight, 1.5);
      buf.shadedEllipse(37, 9 + bodyBob, 4.8, 3.0, p);
      buf.rect(40, 9 + bodyBob, 2, 2, p.outline); // dark muzzle
      buf.set(37, 8 + bodyBob, p.eye);
      buf.set(38, 8 + bodyBob, '#ffffff');
      // Majestic branching golden-tipped antlers
      buf.line(35, 6 + bodyBob, 31, 1 + bodyBob, p.highlight);
      buf.line(33, 4 + bodyBob, 29, 2 + bodyBob, p.accent);
      buf.line(37, 6 + bodyBob, 41, 1 + bodyBob, p.highlight);
      buf.line(39, 3 + bodyBob, 43, 2 + bodyBob, p.accent);
      // Foreground legs & hooves
      buf.line(15, 22 + bodyBob, 14 + strideA, 34, p.base, 2.5);
      buf.line(31, 22 + bodyBob, 32 + strideB, 34, p.base, 2.5);
      buf.rect(13 + strideA, 33, 3, 2, p.outline);
      buf.rect(31 + strideB, 33, 3, 2, p.outline);
      buf.applyOutline(p.outline);
      break;
    }
    case 'mount_ember_hound': {
      // Blazing ember whip-tail
      buf.line(9, 19 + bodyBob, 3, 14 + bodyBob + (frame % 2 === 0 ? -1 : 1), p.accent, 2.5);
      buf.ellipse(3, 13 + bodyBob, 1.8, 1.4, p.eye);
      // Back muscular legs + molten paws
      buf.line(13, 23 + bodyBob, 11 + strideB, 34, p.shadow, 2.6);
      buf.line(30, 23 + bodyBob, 31 + strideA, 34, p.shadow, 2.6);
      buf.rect(10 + strideB, 33, 3, 2, p.accent);
      buf.rect(30 + strideA, 33, 3, 2, p.accent);
      // Muscular volcanic hound torso with glowing magma ribs
      buf.shadedEllipse(22, 20 + bodyBob, 12.2, 5.8, p);
      buf.line(18, 22 + bodyBob, 26, 22 + bodyBob, p.accent, 1);
      // Obsidian leather saddle with fiery trim (center x=21, seat floor y=15)
      drawSculptedSaddle(buf, 21, 15 + bodyBob, profile.saddleColor, profile.saddleTrim, p.outline);
      // Blazing volcanic mane around shoulders & neck
      buf.ellipse(32, 15 + bodyBob, 5.0, 4.6, p.highlight);
      buf.set(30, 10 + bodyBob, p.accent);
      buf.set(33, 9 + bodyBob, p.eye);
      buf.set(28, 12 + bodyBob, p.accent);
      // Fierce hound skull, jaw & swept obsidian horns
      buf.shadedEllipse(38, 13 + bodyBob, 5.2, 3.4, p);
      buf.rect(41, 13 + bodyBob, 3, 2, p.shadow);
      buf.set(38, 12 + bodyBob, p.eye);
      buf.line(36, 10 + bodyBob, 33, 6 + bodyBob, p.accent, 1.5);
      buf.line(38, 10 + bodyBob, 36, 7 + bodyBob, p.highlight, 1);
      // Foreground legs + glowing paws
      buf.line(15, 23 + bodyBob, 14 + strideA, 34, p.base, 2.8);
      buf.line(32, 23 + bodyBob, 33 + strideB, 34, p.base, 2.8);
      buf.rect(13 + strideA, 33, 3, 2, p.accent);
      buf.rect(32 + strideB, 33, 3, 2, p.accent);
      buf.applyOutline(p.outline);
      break;
    }
    case 'mount_frost_wolf': {
      // Plumed winter wolf tail
      buf.ellipse(7, 18 + bodyBob + (frame % 2 === 0 ? 0 : -1), 5.0, 2.6, p.highlight);
      buf.ellipse(4, 17 + bodyBob, 2.2, 1.4, p.accent);
      // Back legs
      buf.line(13, 23 + bodyBob, 11 + strideB, 34, p.shadow, 2.6);
      buf.line(30, 23 + bodyBob, 31 + strideA, 34, p.shadow, 2.6);
      // Muscular silver-frost wolf torso
      buf.shadedEllipse(22, 20 + bodyBob, 12.2, 5.6, p);
      buf.ellipse(22, 24 + bodyBob, 8.6, 2.2, p.highlight);
      // Sapphire war-saddle with ice-silver trim (center x=21, seat floor y=15)
      drawSculptedSaddle(buf, 21, 15 + bodyBob, profile.saddleColor, profile.saddleTrim, p.outline);
      // Thick snow ruff & crystalline ice spikes
      buf.ellipse(32, 15 + bodyBob, 5.2, 4.6, p.highlight);
      buf.set(30, 10 + bodyBob, p.accent);
      buf.set(33, 9 + bodyBob, p.accent);
      buf.set(28, 11 + bodyBob, p.accent);
      // Noble wolf head, pointed ears & icy cyan eye
      buf.shadedEllipse(38, 12 + bodyBob, 5.4, 3.2, p);
      buf.rect(41, 12 + bodyBob, 3, 2, p.highlight);
      buf.line(35, 9 + bodyBob, 34, 5 + bodyBob, p.base, 1.5);
      buf.line(38, 9 + bodyBob, 38, 5 + bodyBob, p.highlight, 1.5);
      buf.set(39, 11 + bodyBob, p.eye);
      buf.set(40, 11 + bodyBob, '#ffffff');
      // Foreground legs & snow paws
      buf.line(15, 23 + bodyBob, 14 + strideA, 34, p.base, 2.8);
      buf.line(32, 23 + bodyBob, 33 + strideB, 34, p.base, 2.8);
      buf.rect(13 + strideA, 33, 3, 2, p.highlight);
      buf.rect(32 + strideB, 33, 3, 2, p.highlight);
      buf.applyOutline(p.outline);
      break;
    }
    case 'mount_cloud_glider': {
      const wingFlap = frame === 0 ? 0 : frame === 1 ? -4 : frame === 2 ? 0 : 3;
      const hover = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      // Billowing cloud tail plumes
      buf.ellipse(8, 22 + hover, 5.0, 3.0, p.base);
      buf.ellipse(4, 23 + hover, 2.8, 2.0, p.highlight);
      // Sweeping celestial back wing
      buf.line(23, 16 + hover, 11, 9 + hover + wingFlap, p.shadow, 3.4);
      buf.ellipse(12, 10 + hover + wingFlap, 6.2, 2.8, p.base);
      // Sculpted sky-steed / cloud-manta cushion body
      buf.shadedEllipse(23, 20 + hover, 13.5, 5.8, p);
      buf.ellipse(16, 25 + hover, 7.2, 3.0, p.highlight);
      buf.ellipse(28, 25 + hover, 6.8, 2.8, p.highlight);
      // Starlight cushioned saddle deck (center x=22, seat floor y=15)
      drawSculptedSaddle(buf, 22, 15 + hover, profile.saddleColor, profile.saddleTrim, p.outline);
      buf.set(22, 16 + hover, p.accent);
      // Foreground celestial wing with golden leading edge
      buf.line(26, 17 + hover, 15, 11 + hover + wingFlap, p.highlight, 3.4);
      buf.ellipse(16, 13 + hover + wingFlap, 6.6, 3.0, p.highlight);
      buf.line(11, 11 + hover + wingFlap, 21, 11 + hover + wingFlap, p.accent, 1.2);
      // Noble sky-spirit head, flowing crest & glowing eye
      buf.shadedEllipse(38, 15 + hover, 5.4, 3.4, p);
      buf.line(36, 12 + hover, 32, 8 + hover, p.accent, 1.5);
      buf.set(40, 14 + hover, p.eye);
      buf.set(41, 14 + hover, '#ffffff');
      buf.applyOutline(p.outline);
      break;
    }
  }

  return buf;
}

function bakeBufferToPhaserTexture(
  scene: Phaser.Scene,
  key: string,
  buf: CompanionPixelBuffer
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const canvasTex = scene.textures.createCanvas(key, buf.w, buf.h);
  if (!canvasTex) {
    return;
  }
  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;
  buf.paintToContext(ctx);
  canvasTex.refresh();
}

export function ensurePetSculptedFrames(
  scene: Phaser.Scene,
  petId: PetId
): readonly [string, string, string, string] {
  const profile = resolvePetVisualProfile(petId);
  const frames: readonly CompanionAnimFrame4[] = [0, 1, 2, 3];
  const keys = frames.map((frame) => {
    const key = getPetFrameTextureKey(petId, frame);
    if (!scene.textures.exists(key)) {
      const buf = drawPetFrame(profile, frame);
      bakeBufferToPhaserTexture(scene, key, buf);
    }
    return key;
  });
  return [keys[0], keys[1], keys[2], keys[3]];
}

export function ensureMountSculptedFrames(
  scene: Phaser.Scene,
  mountId: MountId
): readonly [string, string, string, string] {
  const profile = resolveMountVisualProfile(mountId);
  const frames: readonly CompanionAnimFrame4[] = [0, 1, 2, 3];
  const keys = frames.map((frame) => {
    const key = getMountFrameTextureKey(mountId, frame);
    if (!scene.textures.exists(key)) {
      const buf = drawMountFrame(profile, frame);
      bakeBufferToPhaserTexture(scene, key, buf);
    }
    return key;
  });
  return [keys[0], keys[1], keys[2], keys[3]];
}
