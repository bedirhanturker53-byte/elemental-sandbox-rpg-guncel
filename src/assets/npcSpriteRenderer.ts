/**
 * v3.0.2 Sculptural 28x44 3/4 Pixel-Art Humanoid NPC Renderer (All 8 NPCs).
 *
 * Uses the exact same organic pixel-buffer + automatic selective-colored outline (sel-out)
 * craft established in heroSpriteRenderer.ts:
 * - Rounded 3/4 skull, jawline, expressive eyes, visible narrow neck, sloped shoulders,
 *   bent articulated arms, staggered 3/4 legs + shaped boots, and custom headgear/beards/capes/props.
 * - ZERO flat stacked rectangles ("box/brick silhouettes").
 * - Single-source renderer shared by in-world NPCPool sprites AND NPCModal portraits!
 */

import type Phaser from 'phaser';

export const NPC_SPRITE_WIDTH = 28;
export const NPC_SPRITE_HEIGHT = 44;

export type NpcPoseId = 'idle_0' | 'idle_1' | 'walk_0' | 'walk_1';

export type NpcSpriteKey =
  | 'npc_guide'
  | 'npc_merchant'
  | 'npc_blacksmith'
  | 'npc_alchemist'
  | 'npc_mage'
  | 'npc_guard'
  | 'npc_fisherman'
  | 'npc_traveling_merchant';

export type NpcHeadgearKind =
  | 'hood_collar'
  | 'feathered_beret'
  | 'smith_bandana'
  | 'alchemy_goggles'
  | 'wizard_hat'
  | 'plumed_helm'
  | 'angler_hat'
  | 'cavalier_hat';

export type NpcBeardKind = 'none' | 'bushy' | 'long_wizard' | 'stubble';
export type NpcBodyStyle = 'tunic' | 'apron_vest' | 'smith_apron' | 'scholar_coat' | 'wizard_robe' | 'guard_plate' | 'rain_vest' | 'merchant_doublet';

export interface NpcColorRamp {
  readonly outline: string;
  readonly shadow: string;
  readonly base: string;
  readonly highlight: string;
}

export interface NpcVisualProfile {
  readonly spriteKey: NpcSpriteKey;
  readonly displayName: string;
  readonly headgear: NpcHeadgearKind;
  readonly beard: NpcBeardKind;
  readonly bodyStyle: NpcBodyStyle;
  readonly hasCape: boolean;
  readonly hasSatchel: boolean;
  readonly hasPauldrons: boolean;
  readonly skin: NpcColorRamp;
  readonly hair: NpcColorRamp;
  readonly hat: NpcColorRamp;
  readonly primary: NpcColorRamp;
  readonly secondary: NpcColorRamp;
  readonly pants: NpcColorRamp;
  readonly boots: NpcColorRamp;
  readonly cape: NpcColorRamp;
  readonly accent: string;
  readonly accentBright: string;
  readonly eyeColor: string;
}

export const ALL_NPC_SPRITE_KEYS: readonly NpcSpriteKey[] = Object.freeze([
  'npc_guide',
  'npc_merchant',
  'npc_blacksmith',
  'npc_alchemist',
  'npc_mage',
  'npc_guard',
  'npc_fisherman',
  'npc_traveling_merchant',
]);

export const ALL_NPC_POSE_IDS: readonly NpcPoseId[] = Object.freeze([
  'idle_0',
  'idle_1',
  'walk_0',
  'walk_1',
]);

const SKIN_WARM: NpcColorRamp = Object.freeze({
  outline: '#5c3420',
  shadow: '#c9885b',
  base: '#f0be92',
  highlight: '#ffe0c2',
});

const SKIN_TANNED: NpcColorRamp = Object.freeze({
  outline: '#4f2917',
  shadow: '#ad6d45',
  base: '#d99a6c',
  highlight: '#f2be94',
});

const SKIN_ELDER: NpcColorRamp = Object.freeze({
  outline: '#5c3a2b',
  shadow: '#c79678',
  base: '#ebd0bd',
  highlight: '#fff0e6',
});

export const NPC_VISUAL_PROFILES: Readonly<Record<NpcSpriteKey, NpcVisualProfile>> = Object.freeze({
  // 1. Kael · Rehber (Explorer hood/scarf, cerulean tunic, diagonal satchel, traveler cape)
  npc_guide: Object.freeze({
    spriteKey: 'npc_guide',
    displayName: 'Kael · Rehber',
    headgear: 'hood_collar',
    beard: 'none',
    bodyStyle: 'tunic',
    hasCape: true,
    hasSatchel: true,
    hasPauldrons: false,
    skin: SKIN_WARM,
    hair: { outline: '#2e150c', shadow: '#592914', base: '#8a4522', highlight: '#c4743e' },
    hat: { outline: '#143321', shadow: '#1f5437', base: '#2e7d52', highlight: '#4fb07b' },
    primary: { outline: '#112540', shadow: '#1d467a', base: '#2b6cb0', highlight: '#63b3ed' },
    secondary: { outline: '#3b1f0e', shadow: '#6b3a1b', base: '#9c5b2e', highlight: '#c98653' },
    pants: { outline: '#1b2030', shadow: '#2b344a', base: '#404e6b', highlight: '#5c6f94' },
    boots: { outline: '#26140c', shadow: '#4a2615', base: '#784122', highlight: '#a86238' },
    cape: { outline: '#122b1e', shadow: '#1c4730', base: '#276749', highlight: '#48bb78' },
    accent: '#f59e0b',
    accentBright: '#fde68a',
    eyeColor: '#132a47',
  }),

  // 2. Mira · Tüccar (Feathered emerald beret, braided auburn hair, merchant apron vest & coin pouch)
  npc_merchant: Object.freeze({
    spriteKey: 'npc_merchant',
    displayName: 'Mira · Tüccar',
    headgear: 'feathered_beret',
    beard: 'none',
    bodyStyle: 'apron_vest',
    hasCape: false,
    hasSatchel: true,
    hasPauldrons: false,
    skin: SKIN_WARM,
    hair: { outline: '#3d130e', shadow: '#7c2418', base: '#b83b24', highlight: '#e86a42' },
    hat: { outline: '#0e3022', shadow: '#16593d', base: '#1e8258', highlight: '#34d399' },
    primary: { outline: '#0e3022', shadow: '#16593d', base: '#1e8258', highlight: '#4ade80' },
    secondary: { outline: '#523415', shadow: '#b58438', base: '#f5deb3', highlight: '#fffbeb' },
    pants: { outline: '#291a14', shadow: '#4a2e22', base: '#6b4332', highlight: '#8c5d47' },
    boots: { outline: '#21110b', shadow: '#452216', base: '#6b3622', highlight: '#965236' },
    cape: { outline: '#450a0a', shadow: '#7f1d1d', base: '#b91c1c', highlight: '#ef4444' },
    accent: '#eab308',
    accentBright: '#fef08a',
    eyeColor: '#14532d',
  }),

  // 3. Borin · Demirci (Bushy beard, crimson smith bandana, heavy leather apron, rolled sleeves, hammer)
  npc_blacksmith: Object.freeze({
    spriteKey: 'npc_blacksmith',
    displayName: 'Borin · Demirci',
    headgear: 'smith_bandana',
    beard: 'bushy',
    bodyStyle: 'smith_apron',
    hasCape: false,
    hasSatchel: false,
    hasPauldrons: false,
    skin: SKIN_TANNED,
    hair: { outline: '#1c100a', shadow: '#382115', base: '#573623', highlight: '#7d5239' },
    hat: { outline: '#450a0a', shadow: '#881313', base: '#c92a2a', highlight: '#f87171' },
    primary: { outline: '#24120a', shadow: '#4a2614', base: '#753f22', highlight: '#a35d36' },
    secondary: { outline: '#1e2430', shadow: '#374151', base: '#4b5563', highlight: '#9ca3af' },
    pants: { outline: '#141924', shadow: '#262f40', base: '#38455c', highlight: '#526380' },
    boots: { outline: '#171312', shadow: '#2e2522', base: '#4a3c37', highlight: '#6e5b54' },
    cape: { outline: '#29150b', shadow: '#4a2614', base: '#753f22', highlight: '#a35d36' },
    accent: '#f97316',
    accentBright: '#fde047',
    eyeColor: '#1f140e',
  }),

  // 4. Lyra · Simyacı (Teal bob hair, brass goggles, plum scholar coat, glowing potion bandolier)
  npc_alchemist: Object.freeze({
    spriteKey: 'npc_alchemist',
    displayName: 'Lyra · Simyacı',
    headgear: 'alchemy_goggles',
    beard: 'none',
    bodyStyle: 'scholar_coat',
    hasCape: false,
    hasSatchel: true,
    hasPauldrons: false,
    skin: SKIN_WARM,
    hair: { outline: '#0c3338', shadow: '#115e66', base: '#14b8a6', highlight: '#5eead4' },
    hat: { outline: '#451a03', shadow: '#92400e', base: '#d97706', highlight: '#fde047' },
    primary: { outline: '#271042', shadow: '#4c1d7a', base: '#6d28d9', highlight: '#a78bfa' },
    secondary: { outline: '#1e293b', shadow: '#334155', base: '#475569', highlight: '#94a3b8' },
    pants: { outline: '#14192b', shadow: '#252e4a', base: '#364369', highlight: '#526496' },
    boots: { outline: '#1f1210', shadow: '#402521', base: '#663c35', highlight: '#8f594f' },
    cape: { outline: '#271042', shadow: '#4c1d7a', base: '#6d28d9', highlight: '#a78bfa' },
    accent: '#34d399',
    accentBright: '#a7f3d0',
    eyeColor: '#0f766e',
  }),

  // 5. Orin · Büyücü (Pointed star-trimmed indigo wizard hat, flowing silver beard, royal arcane robes)
  npc_mage: Object.freeze({
    spriteKey: 'npc_mage',
    displayName: 'Orin · Büyücü',
    headgear: 'wizard_hat',
    beard: 'long_wizard',
    bodyStyle: 'wizard_robe',
    hasCape: true,
    hasSatchel: false,
    hasPauldrons: false,
    skin: SKIN_ELDER,
    hair: { outline: '#475569', shadow: '#94a3b8', base: '#cbd5e1', highlight: '#f8fafc' },
    hat: { outline: '#161242', shadow: '#272075', base: '#4338ca', highlight: '#818cf8' },
    primary: { outline: '#1e1042', shadow: '#3b1f7a', base: '#5b21b6', highlight: '#8b5cf6' },
    secondary: { outline: '#451a03', shadow: '#b45309', base: '#f59e0b', highlight: '#fef08a' },
    pants: { outline: '#161036', shadow: '#2c1e66', base: '#432d99', highlight: '#6344cc' },
    boots: { outline: '#1b1133', shadow: '#362266', base: '#523499', highlight: '#7a52cc' },
    cape: { outline: '#161242', shadow: '#272075', base: '#3730a3', highlight: '#6366f1' },
    accent: '#38bdf8',
    accentBright: '#e0f2fe',
    eyeColor: '#1e3a8a',
  }),

  // 6. Varek · Muhafız (Crimson-plumed steel helm, rounded pauldrons, crimson tabard over chainmail, greaves)
  npc_guard: Object.freeze({
    spriteKey: 'npc_guard',
    displayName: 'Varek · Muhafız',
    headgear: 'plumed_helm',
    beard: 'none',
    bodyStyle: 'guard_plate',
    hasCape: true,
    hasSatchel: false,
    hasPauldrons: true,
    skin: SKIN_TANNED,
    hair: { outline: '#1f1612', shadow: '#3d2c24', base: '#5e4539', highlight: '#856454' },
    hat: { outline: '#1e293b', shadow: '#475569', base: '#94a3b8', highlight: '#e2e8f0' },
    primary: { outline: '#450a0a', shadow: '#881313', base: '#c92a2a', highlight: '#f87171' },
    secondary: { outline: '#1e293b', shadow: '#475569', base: '#94a3b8', highlight: '#f1f5f9' },
    pants: { outline: '#1e293b', shadow: '#475569', base: '#7b8fa8', highlight: '#cbd5e1' },
    boots: { outline: '#172030', shadow: '#334155', base: '#64748b', highlight: '#cbd5e1' },
    cape: { outline: '#450a0a', shadow: '#7f1d1d', base: '#b91c1c', highlight: '#ef4444' },
    accent: '#facc15',
    accentBright: '#fef08a',
    eyeColor: '#1e293b',
  }),

  // 7. Toren · Balıkçı (Wide straw/oilskin angler hat, yellow rain vest over striped navy sweater, sea boots)
  npc_fisherman: Object.freeze({
    spriteKey: 'npc_fisherman',
    displayName: 'Toren · Balıkçı',
    headgear: 'angler_hat',
    beard: 'stubble',
    bodyStyle: 'rain_vest',
    hasCape: false,
    hasSatchel: true,
    hasPauldrons: false,
    skin: SKIN_TANNED,
    hair: { outline: '#3b2412', shadow: '#6e4522', base: '#a36c38', highlight: '#d49d62' },
    hat: { outline: '#452b0d', shadow: '#9c6821', base: '#d9a441', highlight: '#fae08c' },
    primary: { outline: '#4a3106', shadow: '#a16207', base: '#eab308', highlight: '#fef08a' },
    secondary: { outline: '#0f203d', shadow: '#1e3a6e', base: '#2b559e', highlight: '#60a5fa' },
    pants: { outline: '#17253b', shadow: '#294066', base: '#3d5c8f', highlight: '#6485bd' },
    boots: { outline: '#0f172a', shadow: '#1e293b', base: '#334155', highlight: '#eab308' },
    cape: { outline: '#0f203d', shadow: '#1e3a6e', base: '#2b559e', highlight: '#60a5fa' },
    accent: '#38bdf8',
    accentBright: '#bae6fd',
    eyeColor: '#1e3a5f',
  }),

  // 8. Vael · Gezgin Tüccar (Wide plumed purple cavalier hat, gilded doublet, flowing violet-gold cape & treasure pack)
  npc_traveling_merchant: Object.freeze({
    spriteKey: 'npc_traveling_merchant',
    displayName: 'Vael · Gezgin Tüccar',
    headgear: 'cavalier_hat',
    beard: 'none',
    bodyStyle: 'merchant_doublet',
    hasCape: true,
    hasSatchel: true,
    hasPauldrons: false,
    skin: SKIN_WARM,
    hair: { outline: '#1a1129', shadow: '#33224f', base: '#50377a', highlight: '#7a59b0' },
    hat: { outline: '#2b0d47', shadow: '#581c87', base: '#7e22ce', highlight: '#c084fc' },
    primary: { outline: '#2b0d47', shadow: '#581c87', base: '#7e22ce', highlight: '#a855f7' },
    secondary: { outline: '#451a03', shadow: '#b45309', base: '#f59e0b', highlight: '#fef08a' },
    pants: { outline: '#1f1233', shadow: '#3b2461', base: '#56368a', highlight: '#7a52ba' },
    boots: { outline: '#29150b', shadow: '#542c17', base: '#804526', highlight: '#b86d42' },
    cape: { outline: '#3b0764', shadow: '#6b21a8', base: '#9333ea', highlight: '#e879f9' },
    accent: '#38bdf8',
    accentBright: '#fef08a',
    eyeColor: '#3b0764',
  }),
});

export function isSculptedNpcSpriteKey(key: string): key is NpcSpriteKey {
  return Object.prototype.hasOwnProperty.call(NPC_VISUAL_PROFILES, key);
}

export function getNpcVisualProfile(key: string): NpcVisualProfile | null {
  return isSculptedNpcSpriteKey(key) ? NPC_VISUAL_PROFILES[key] : null;
}

interface JointPoint {
  readonly x: number;
  readonly y: number;
}

interface NpcLimbRig {
  readonly headBobY: number;
  readonly torsoBobY: number;
  readonly capeSwayX: number;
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

const NPC_POSE_RIGS: Readonly<Record<NpcPoseId, NpcLimbRig>> = Object.freeze({
  idle_0: Object.freeze({
    headBobY: 0,
    torsoBobY: 0,
    capeSwayX: 0,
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
    headBobY: 1,
    torsoBobY: 1,
    capeSwayX: -1,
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
    headBobY: -1,
    torsoBobY: -1,
    capeSwayX: -2,
    backLegHip: { x: 11, y: 29 },
    backLegKnee: { x: 9, y: 34 },
    backLegFoot: { x: 8, y: 40 },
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
    headBobY: -1,
    torsoBobY: -1,
    capeSwayX: -1,
    backLegHip: { x: 12, y: 29 },
    backLegKnee: { x: 16, y: 34 },
    backLegFoot: { x: 18, y: 41 },
    frontLegHip: { x: 14, y: 29 },
    frontLegKnee: { x: 11, y: 34 },
    frontLegFoot: { x: 9, y: 40 },
    backShoulder: { x: 17, y: 18 },
    backElbow: { x: 20, y: 22 },
    backHand: { x: 21, y: 25 },
    frontShoulder: { x: 11, y: 18 },
    frontElbow: { x: 9, y: 23 },
    frontHand: { x: 12, y: 26 },
  }),
});

type PixelCell = {
  readonly color: string;
  readonly outline: string;
};

class NpcPixelBuffer {
  private readonly cells: (PixelCell | null)[];

  public constructor() {
    this.cells = new Array<PixelCell | null>(NPC_SPRITE_WIDTH * NPC_SPRITE_HEIGHT).fill(null);
  }

  public set(x: number, y: number, color: string, outline: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= NPC_SPRITE_WIDTH - 1 || iy < 1 || iy >= NPC_SPRITE_HEIGHT - 1) {
      return;
    }
    this.cells[iy * NPC_SPRITE_WIDTH + ix] = { color, outline };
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

  public limbSegment(
    a: JointPoint,
    b: JointPoint,
    widthPx: 2 | 3,
    ramp: NpcColorRamp,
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
        this.set(cx - 1, cy, ramp.shadow, ramp.outline);
        this.set(cx, cy, isBack ? ramp.shadow : ramp.base, ramp.outline);
        this.set(cx + 1, cy, isBack ? ramp.base : ramp.highlight, ramp.outline);
      } else {
        this.set(cx, cy, isBack ? ramp.shadow : ramp.base, ramp.outline);
        this.set(cx + 1, cy, isBack ? ramp.base : ramp.highlight, ramp.outline);
      }
    }
  }

  public flushToContext(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, NPC_SPRITE_WIDTH, NPC_SPRITE_HEIGHT);

    // Pass 1: 4-connected selective colored outlines (sel-out)
    const dirs: readonly [number, number][] = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (let y = 0; y < NPC_SPRITE_HEIGHT; y += 1) {
      for (let x = 0; x < NPC_SPRITE_WIDTH; x += 1) {
        if (this.cells[y * NPC_SPRITE_WIDTH + x] !== null) {
          continue;
        }
        let outlineColor: string | null = null;
        for (const [ox, oy] of dirs) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx < 0 || nx >= NPC_SPRITE_WIDTH || ny < 0 || ny >= NPC_SPRITE_HEIGHT) {
            continue;
          }
          const neighbor = this.cells[ny * NPC_SPRITE_WIDTH + nx];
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
    for (let y = 0; y < NPC_SPRITE_HEIGHT; y += 1) {
      for (let x = 0; x < NPC_SPRITE_WIDTH; x += 1) {
        const cell = this.cells[y * NPC_SPRITE_WIDTH + x];
        if (cell) {
          ctx.fillStyle = cell.color;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
}

function drawBackCapeAndPack(
  buf: NpcPixelBuffer,
  profile: NpcVisualProfile,
  rig: NpcLimbRig
): void {
  const by = rig.torsoBobY;
  // Slung treasure pack peeking behind shoulder for Traveling Merchant (Vael)
  if (profile.spriteKey === 'npc_traveling_merchant') {
    for (let y = 17 + by; y <= 26 + by; y += 1) {
      buf.hLine(6, 10, y, y <= 19 + by ? '#a86238' : '#784122', '#26140c');
    }
    buf.hLine(6, 9, 17 + by, '#fde047', '#451a03'); // gold trim clasp on pack
    buf.set(7, 19 + by, '#38bdf8', '#0c4a6e'); // peeking sapphire relic
  }

  if (!profile.hasCape) {
    return;
  }
  const cape = profile.cape;
  const maxLen = profile.bodyStyle === 'wizard_robe' || profile.spriteKey === 'npc_traveling_merchant' ? 20 : 16;
  for (let i = 0; i < maxLen; i += 1) {
    const t = i / maxLen;
    const y = 18 + by + i;
    const sway = Math.round(t * t * (rig.capeSwayX - 2));
    const leftX = 9 + sway - Math.floor(t * 2.5);
    const rightX = 12 + Math.floor(sway * 0.4);
    for (let x = leftX; x <= rightX; x += 1) {
      const col =
        x === leftX
          ? cape.highlight
          : i >= maxLen - 2 && profile.spriteKey === 'npc_traveling_merchant'
            ? profile.secondary.base
            : x === rightX
              ? cape.shadow
              : cape.base;
      buf.set(x, y, col, cape.outline);
    }
  }
}

function drawLeg(
  buf: NpcPixelBuffer,
  hip: JointPoint,
  knee: JointPoint,
  foot: JointPoint,
  profile: NpcVisualProfile,
  isBack: boolean
): void {
  // 1) Upper trouser thigh (3px wide — identical to heroSpriteRenderer)
  buf.limbSegment(hip, knee, 3, profile.pants, isBack);
  // 2) Full 3px shin segment down to ankle (eliminates skinny stick-leg mismatch vs hero)
  const ankle: JointPoint = { x: foot.x, y: foot.y - 2 };
  buf.limbSegment(knee, ankle, 3, profile.pants, isBack);

  // 3) Hero-matched shaped boot (cuff + ankle + rounded toe + 5px grounded sole)
  const b = profile.boots;
  // Boot cuff
  buf.set(foot.x - 1, foot.y - 3, b.shadow, b.outline);
  buf.set(foot.x, foot.y - 3, isBack ? b.shadow : b.highlight, b.outline);
  buf.set(foot.x + 1, foot.y - 3, isBack ? b.base : b.highlight, b.outline);

  // Ankle body
  buf.set(foot.x - 1, foot.y - 2, b.shadow, b.outline);
  buf.set(foot.x, foot.y - 2, isBack ? b.shadow : b.base, b.outline);
  buf.set(foot.x + 1, foot.y - 2, isBack ? b.base : b.highlight, b.outline);

  // Instep + forward rounded toe
  buf.set(foot.x - 1, foot.y - 1, b.shadow, b.outline);
  buf.set(foot.x, foot.y - 1, isBack ? b.shadow : b.base, b.outline);
  buf.set(foot.x + 1, foot.y - 1, isBack ? b.base : b.highlight, b.outline);
  buf.set(foot.x + 2, foot.y - 1, isBack ? b.shadow : b.base, b.outline);

  // Grounded 5px boot sole (matches hero foot.y=41..42 footprint)
  buf.set(foot.x - 1, foot.y, b.outline, b.outline);
  buf.set(foot.x, foot.y, b.shadow, b.outline);
  buf.set(foot.x + 1, foot.y, isBack ? b.shadow : b.base, b.outline);
  buf.set(foot.x + 2, foot.y, isBack ? b.shadow : b.base, b.outline);
  buf.set(foot.x + 3, foot.y, isBack ? b.outline : b.shadow, b.outline);
}

function drawArm(
  buf: NpcPixelBuffer,
  shoulder: JointPoint,
  elbow: JointPoint,
  hand: JointPoint,
  profile: NpcVisualProfile,
  isBack: boolean
): void {
  const isBareForearm = profile.bodyStyle === 'smith_apron';
  const sleeveRamp =
    profile.bodyStyle === 'guard_plate' || profile.bodyStyle === 'rain_vest'
      ? profile.secondary
      : profile.bodyStyle === 'smith_apron'
        ? profile.secondary
        : profile.primary;

  buf.limbSegment(shoulder, elbow, 2, sleeveRamp, isBack);
  const wrist: JointPoint = {
    x: Math.round(elbow.x + (hand.x - elbow.x) * 0.65),
    y: Math.round(elbow.y + (hand.y - elbow.y) * 0.65),
  };
  buf.limbSegment(elbow, wrist, 2, isBareForearm ? profile.skin : sleeveRamp, isBack);

  // Hero-matched sculpted hand / gauntlet with wrist cuff
  const handRamp =
    profile.bodyStyle === 'smith_apron' || profile.bodyStyle === 'guard_plate'
      ? profile.boots
      : profile.skin;
  buf.set(wrist.x, wrist.y, profile.boots.base, profile.boots.outline);
  buf.set(hand.x - 1, hand.y, handRamp.shadow, handRamp.outline);
  buf.set(hand.x, hand.y, isBack ? handRamp.shadow : handRamp.base, handRamp.outline);
  buf.set(hand.x + 1, hand.y, isBack ? handRamp.base : handRamp.highlight, handRamp.outline);
  buf.set(hand.x, hand.y + 1, handRamp.shadow, handRamp.outline);

  // Rounded steel pauldron on shoulders for Guard
  if (profile.hasPauldrons) {
    const p = profile.secondary;
    buf.hLine(shoulder.x - 1, shoulder.x + 1, shoulder.y - 1, isBack ? p.base : p.highlight, p.outline);
    buf.hLine(shoulder.x - 2, shoulder.x + 1, shoulder.y, isBack ? p.shadow : p.base, p.outline);
    buf.set(shoulder.x + 1, shoulder.y, isBack ? p.base : p.highlight, p.outline);
    buf.hLine(shoulder.x - 1, shoulder.x + 1, shoulder.y + 1, p.shadow, p.outline);
    buf.set(shoulder.x, shoulder.y + 1, profile.accent, p.outline);
  }
}

function drawTorso(
  buf: NpcPixelBuffer,
  profile: NpcVisualProfile,
  rig: NpcLimbRig
): void {
  const cx = 14;
  const topY = 17 + rig.torsoBobY;
  const by = rig.torsoBobY;
  const p = profile.primary;
  const s = profile.secondary;

  // Hero-matched 4px sculpted neck (cx-2..cx+1 = 12..15 at y=15..16)
  buf.hLine(cx - 2, cx + 1, 15 + by, profile.skin.shadow, profile.skin.outline);
  buf.set(cx, 15 + by, profile.skin.base, profile.skin.outline);
  buf.hLine(cx - 2, cx + 1, 16 + by, profile.skin.shadow, profile.skin.outline);

  // Hero-matched torso bulk: full 8px chest (9px for broad guard plate/smith), tapered waist, flared hem
  const isBroadBuild =
    profile.bodyStyle === 'guard_plate' || profile.bodyStyle === 'smith_apron';
  const torsoRows: readonly [number, number, number][] = [
    [0, cx - 3, cx + (isBroadBuild ? 3 : 2)],
    [1, cx - 4, cx + (isBroadBuild ? 4 : 3)],
    [2, cx - 4, cx + (isBroadBuild ? 4 : 3)],
    [3, cx - 4, cx + (isBroadBuild ? 4 : 3)],
    [4, cx - 4, cx + (isBroadBuild ? 4 : 3)],
    [5, cx - 3, cx + 3],
    [6, cx - 3, cx + 3],
    [7, cx - 3, cx + 3],
    [8, cx - 4, cx + 3],
    [9, cx - 4, cx + 3],
    [10, cx - 4, cx + 3],
  ];

  for (const [dy, x1, x2] of torsoRows) {
    const y = topY + dy;
    const ry = 17 + dy;
    for (let x = x1; x <= x2; x += 1) {
      let col = x <= x1 + 1 ? p.shadow : x >= x2 - 1 ? p.highlight : p.base;
      let out = p.outline;

      // Body-style specialty tailoring
      if (profile.bodyStyle === 'apron_vest' && ry >= 19 && ry <= 24 && x >= 13 && x <= 15) {
        col = x === 14 ? s.highlight : s.base;
        out = s.outline;
      } else if (profile.bodyStyle === 'rain_vest' && ry >= 19 && ry <= 25 && x >= 13 && x <= 15) {
        col = ry % 2 === 0 ? s.highlight : s.base; // sailor striped shirt inside vest
        out = s.outline;
      } else if (profile.bodyStyle === 'smith_apron') {
        if (ry <= 18) {
          col = s.base;
          out = s.outline;
        } else if (x >= 11 && x <= 17) {
          col = x === 11 ? p.shadow : x === 17 ? p.highlight : p.base;
          out = p.outline;
        }
      } else if (profile.bodyStyle === 'guard_plate') {
        if (ry <= 18) {
          col = s.highlight;
          out = s.outline;
        } else if (x === 14 && ry >= 20 && ry <= 24) {
          col = profile.accent; // golden guard crest on crimson surcoat
        }
      } else if (profile.bodyStyle === 'wizard_robe') {
        if (x === 14 && ry >= 18) {
          col = ry % 2 === 0 ? s.highlight : s.base; // gilded rune stripe
        }
      } else if (profile.bodyStyle === 'merchant_doublet') {
        if (x === 14 && ry >= 19 && ry <= 25) {
          col = ry % 2 === 0 ? s.highlight : s.base; // ornate golden doublet buttons
        }
      }

      buf.set(x, y, col, out);
    }
  }

  // Draped collar / scarf / gorget wrap (matches hero neck scarf silhouette at y=16..18)
  if (profile.spriteKey === 'npc_guide') {
    buf.hLine(cx - 3, cx + 2, 16 + by, profile.hat.shadow, profile.hat.outline);
    buf.hLine(cx - 3, cx + 3, 17 + by, profile.hat.base, profile.hat.outline);
    buf.hLine(cx, cx + 2, 17 + by, profile.hat.highlight, profile.hat.outline);
    buf.set(cx - 1, 18 + by, profile.hat.base, profile.hat.outline);
    buf.set(cx, 18 + by, profile.hat.highlight, profile.hat.outline);
  } else if (profile.spriteKey === 'npc_traveling_merchant') {
    buf.hLine(cx - 3, cx + 3, 17 + by, s.base, s.outline);
    buf.set(cx + 1, 18 + by, profile.accent, '#0c4a6e'); // sapphire brooch
    buf.set(cx + 2, 18 + by, '#e0f2fe', '#0c4a6e');
  } else if (profile.spriteKey === 'npc_mage') {
    buf.hLine(cx - 3, cx + 3, 17 + by, s.base, s.outline);
    buf.set(cx + 1, 18 + by, profile.accent, '#0c4a6e');
  } else if (profile.spriteKey === 'npc_guard') {
    buf.hLine(cx - 3, cx + 2, 16 + by, s.shadow, s.outline);
    buf.hLine(cx - 2, cx + 2, 17 + by, s.base, s.outline);
    buf.set(cx + 1, 17 + by, profile.accent, s.outline);
  } else if (profile.spriteKey === 'npc_alchemist') {
    // Glowing emerald & magenta vials on leather bandolier
    for (let i = 0; i <= 6; i += 1) {
      buf.set(11 + i, 19 + by + i, '#5c3114', '#26140c');
    }
    buf.set(13, 21 + by, '#34d399', '#064e3b');
    buf.set(13, 22 + by, '#a7f3d0', '#064e3b');
    buf.set(16, 23 + by, '#e879f9', '#4a044e');
    buf.set(16, 24 + by, '#f5d0fe', '#4a044e');
  }

  // Diagonal satchel strap for Guide / Merchant / Fisherman / Traveling Merchant
  if (profile.hasSatchel && profile.spriteKey !== 'npc_alchemist') {
    for (let i = 0; i <= 5; i += 1) {
      buf.set(11 + i, 19 + by + i, '#784122', '#26140c');
    }
    // Side leather pouch or coin bag at hip
    buf.hLine(16, 18, 25 + by, '#a86238', '#26140c');
    buf.hLine(16, 18, 26 + by, '#784122', '#26140c');
    buf.set(17, 25 + by, profile.accentBright, '#451a03');
  }

  // Waist belt & signature belt prop (topY + 7 = y=24)
  buf.hLine(cx - 3, cx + 3, topY + 7, '#4a2615', '#211008');
  buf.hLine(cx, cx + 2, topY + 7, profile.accent, '#451a03'); // brass/gold belt buckle
  if (profile.spriteKey === 'npc_blacksmith') {
    // Small steel smithing hammer tucked at hip
    buf.vLine(17, topY + 6, topY + 10, '#94a3b8', '#1e293b');
    buf.hLine(16, 18, topY + 6, '#e2e8f0', '#1e293b');
  }

  // Long flowing lower robe skirt for Wizard (Orin), coat-tails for Scholar/Doublet, apron for Blacksmith
  if (profile.bodyStyle === 'wizard_robe') {
    for (let y = topY + 10; y <= 38 + by; y += 1) {
      const expand = y >= 34 + by ? 1 : 0;
      buf.hLine(cx - 5 - expand, cx + 4 + expand, y, p.base, p.outline);
      buf.set(cx - 5 - expand, y, p.shadow, p.outline);
      buf.set(cx + 4 + expand, y, p.highlight, p.outline);
      buf.set(cx, y, y % 2 === 0 ? s.highlight : s.base, s.outline);
    }
    buf.hLine(cx - 6, cx + 5, 38 + by, s.base, s.outline);
  } else if (profile.bodyStyle === 'scholar_coat' || profile.bodyStyle === 'merchant_doublet') {
    for (let y = topY + 10; y <= 32 + by; y += 1) {
      buf.hLine(cx - 4, cx - 1, y, p.shadow, p.outline);
      buf.hLine(cx + 1, cx + 3, y, p.base, p.outline);
    }
    buf.hLine(cx - 4, cx - 1, 32 + by, s.base, s.outline);
    buf.hLine(cx + 1, cx + 3, 32 + by, s.highlight, s.outline);
  } else if (profile.bodyStyle === 'smith_apron') {
    for (let y = topY + 10; y <= 32 + by; y += 1) {
      buf.hLine(cx - 3, cx + 3, y, p.base, p.outline);
      buf.set(cx - 3, y, p.shadow, p.outline);
      buf.set(cx + 3, y, p.highlight, p.outline);
    }
  } else {
    // Hero-matched split tunic trim at hem
    buf.set(cx - 3, topY + 10, profile.accent, p.outline);
    buf.set(cx + 2, topY + 10, profile.accent, p.outline);
  }
}

function drawHeadAndHeadgear(
  buf: NpcPixelBuffer,
  profile: NpcVisualProfile,
  rig: NpcLimbRig
): void {
  const cx = 14;
  const topY = 5 + rig.headBobY;
  const sk = profile.skin;
  const hr = profile.hair;
  const ht = profile.hat;

  // 1) Exact heroSpriteRenderer 3/4 skull & jawline (topY=5..14, width 9..10px with subtle nose ridge!)
  buf.hLine(cx - 2, cx + 2, topY, sk.base, sk.outline);
  buf.hLine(cx - 3, cx + 3, topY + 1, sk.base, sk.outline);
  for (let dy = 2; dy <= 7; dy += 1) {
    const left = dy === 7 ? cx - 3 : cx - 4;
    const right = dy === 6 ? cx + 5 : cx + 4; // subtle 1px nose ridge at dy=6!
    buf.hLine(left, right, topY + dy, sk.base, sk.outline);
    buf.set(left, topY + dy, sk.shadow, sk.outline);
    buf.set(left + 1, topY + dy, sk.shadow, sk.outline);
    buf.set(right, topY + dy, sk.highlight, sk.outline);
  }
  buf.hLine(cx - 3, cx + 3, topY + 8, sk.base, sk.outline);
  buf.set(cx - 3, topY + 8, sk.shadow, sk.outline);
  buf.set(cx + 3, topY + 8, sk.shadow, sk.outline);
  buf.hLine(cx - 2, cx + 2, topY + 9, sk.shadow, sk.outline);
  buf.set(cx + 1, topY + 9, sk.base, sk.outline);
  // Subtle ear contour
  buf.set(cx - 3, topY + 5, sk.shadow, sk.outline);

  // 2) Hero-matched expressive 3/4 eyes (2x2 front eye + crisp white glint + rear eye + brows + cheek)
  buf.hLine(cx + 1, cx + 3, topY + 4, hr.shadow, sk.outline);
  buf.set(cx - 1, topY + 4, hr.shadow, sk.outline);

  buf.set(cx + 2, topY + 5, '#f8fafc', sk.outline);
  buf.set(cx + 3, topY + 5, profile.eyeColor, sk.outline);
  buf.set(cx + 2, topY + 6, profile.eyeColor, sk.outline);
  buf.set(cx + 3, topY + 6, profile.eyeColor, sk.outline);

  buf.set(cx - 1, topY + 5, profile.eyeColor, sk.outline);
  buf.set(cx - 1, topY + 6, profile.eyeColor, sk.outline);

  // Warm cheek tint & subtle mouth shadow
  buf.set(cx + 1, topY + 7, '#e69b7a', sk.outline);
  buf.set(cx + 2, topY + 8, sk.shadow, sk.outline);

  // 3) Lush hero-scale back hair & side volume (tailored per character)
  if (profile.headgear !== 'plumed_helm') {
    for (let dy = 1; dy <= 8; dy += 1) {
      buf.set(cx - 5, topY + dy, hr.shadow, hr.outline);
      buf.set(cx - 4, topY + dy, dy <= 4 ? hr.base : hr.shadow, hr.outline);
      if (dy <= 6) {
        buf.set(cx - 3, topY + dy, dy <= 3 ? hr.highlight : hr.base, hr.outline);
      }
    }
    // Auburn braid for Merchant (Mira)
    if (profile.spriteKey === 'npc_merchant') {
      for (let dy = 8; dy <= 14; dy += 1) {
        buf.set(cx - 5, topY + dy, dy % 2 === 0 ? hr.base : hr.highlight, hr.outline);
        buf.set(cx - 4, topY + dy, hr.shadow, hr.outline);
      }
    }
    // Layered teal bob for Alchemist (Lyra)
    if (profile.spriteKey === 'npc_alchemist') {
      for (let dy = 6; dy <= 11; dy += 1) {
        buf.set(cx - 5, topY + dy, hr.shadow, hr.outline);
        buf.set(cx - 4, topY + dy, hr.base, hr.outline);
        buf.set(cx - 3, topY + dy, hr.highlight, hr.outline);
      }
    }
  }

  // 4) Sculpted beards (Borin bushy beard, Orin flowing silver wizard beard, Toren scruffy stubble)
  if (profile.beard === 'bushy') {
    buf.hLine(cx - 2, cx + 4, topY + 7, hr.base, hr.outline);
    buf.hLine(cx - 2, cx + 4, topY + 8, hr.base, hr.outline);
    buf.hLine(cx - 1, cx + 4, topY + 9, hr.shadow, hr.outline);
    buf.hLine(cx - 1, cx + 3, topY + 10, hr.shadow, hr.outline);
    buf.hLine(cx, cx + 2, topY + 11, hr.base, hr.outline);
    buf.set(cx + 1, topY + 8, hr.highlight, hr.outline);
  } else if (profile.beard === 'long_wizard') {
    buf.hLine(cx - 2, cx + 4, topY + 7, hr.base, hr.outline);
    buf.hLine(cx - 2, cx + 4, topY + 8, hr.highlight, hr.outline);
    buf.hLine(cx - 1, cx + 4, topY + 9, hr.base, hr.outline);
    buf.hLine(cx - 1, cx + 3, topY + 10, hr.highlight, hr.outline);
    buf.hLine(cx - 1, cx + 3, topY + 11, hr.base, hr.outline);
    buf.hLine(cx, cx + 3, topY + 12, hr.shadow, hr.outline);
    buf.hLine(cx, cx + 2, topY + 13, hr.highlight, hr.outline);
    buf.hLine(cx, cx + 2, topY + 14, hr.base, hr.outline);
    buf.set(cx + 1, topY + 15, hr.shadow, hr.outline);
  } else if (profile.beard === 'stubble') {
    buf.hLine(cx - 1, cx + 3, topY + 8, hr.shadow, hr.outline);
    buf.hLine(cx, cx + 2, topY + 9, hr.base, hr.outline);
  }

  // 5) Distinct sculptural headgear anchored to hero topY=5..14
  switch (profile.headgear) {
    case 'hood_collar': {
      // Hero-matched lush windswept chestnut adventurer hair crown + swept bangs
      buf.hLine(cx - 3, cx + 2, topY - 1, hr.highlight, hr.outline);
      buf.hLine(cx - 4, cx + 3, topY, hr.base, hr.outline);
      buf.hLine(cx - 2, cx + 2, topY, hr.highlight, hr.outline);
      buf.hLine(cx - 5, cx + 4, topY + 1, hr.base, hr.outline);
      buf.hLine(cx - 4, cx + 4, topY + 2, hr.base, hr.outline);
      buf.hLine(cx + 1, cx + 3, topY + 2, hr.highlight, hr.outline);
      buf.set(cx + 4, topY + 3, hr.base, hr.outline);
      buf.set(cx - 6, topY + 3, hr.shadow, hr.outline);
      break;
    }
    case 'feathered_beret': {
      // Jaunty emerald merchant beret + golden feather plume
      buf.hLine(cx - 3, cx + 2, topY - 1, ht.base, ht.outline);
      buf.hLine(cx - 4, cx + 3, topY, ht.highlight, ht.outline);
      buf.hLine(cx - 5, cx + 4, topY + 1, ht.base, ht.outline);
      buf.hLine(cx - 4, cx + 4, topY + 2, ht.shadow, ht.outline);
      // Curved golden feather on side
      buf.set(cx - 4, topY - 1, profile.accent, '#451a03');
      buf.set(cx - 5, topY - 2, profile.accentBright, '#451a03');
      buf.set(cx - 6, topY - 3, profile.accent, '#451a03');
      break;
    }
    case 'smith_bandana': {
      // Crimson smith's forehead wrap + knot tail in back
      buf.hLine(cx - 4, cx + 3, topY, hr.base, hr.outline);
      buf.hLine(cx - 4, cx + 4, topY + 1, ht.highlight, ht.outline);
      buf.hLine(cx - 4, cx + 4, topY + 2, ht.base, ht.outline);
      buf.hLine(cx - 4, cx + 4, topY + 3, ht.shadow, ht.outline);
      // Knot fluttering at back
      buf.set(cx - 6, topY + 2, ht.base, ht.outline);
      buf.set(cx - 7, topY + 3, ht.highlight, ht.outline);
      buf.set(cx - 6, topY + 4, ht.shadow, ht.outline);
      break;
    }
    case 'alchemy_goggles': {
      // Teal layered top hair + brass alchemy goggles with glowing cyan lenses
      buf.hLine(cx - 3, cx + 2, topY - 1, hr.highlight, hr.outline);
      buf.hLine(cx - 4, cx + 3, topY, hr.highlight, hr.outline);
      buf.hLine(cx - 4, cx + 4, topY + 1, hr.base, hr.outline);
      // Leather goggle strap + brass rings
      buf.hLine(cx - 4, cx + 4, topY + 2, ht.shadow, ht.outline);
      buf.hLine(cx - 2, cx + 4, topY + 2, ht.highlight, ht.outline);
      buf.hLine(cx - 2, cx + 4, topY + 3, ht.base, ht.outline);
      // Glowing cyan glass lenses
      buf.set(cx - 1, topY + 2, '#67e8f9', ht.outline);
      buf.set(cx, topY + 2, '#cffafe', ht.outline);
      buf.set(cx + 2, topY + 2, '#67e8f9', ht.outline);
      buf.set(cx + 3, topY + 2, '#cffafe', ht.outline);
      break;
    }
    case 'wizard_hat': {
      // Sweeping brim + tall curved pointed indigo wizard hat + golden band
      buf.hLine(cx - 7, cx + 6, topY + 2, ht.base, ht.outline);
      buf.hLine(cx - 6, cx + 5, topY + 3, ht.shadow, ht.outline);
      buf.hLine(cx - 4, cx + 3, topY + 1, profile.secondary.highlight, profile.secondary.outline);
      buf.hLine(cx - 4, cx + 3, topY, ht.base, ht.outline);
      buf.hLine(cx - 4, cx + 2, topY - 1, ht.highlight, ht.outline);
      buf.hLine(cx - 4, cx + 1, topY - 2, ht.base, ht.outline);
      buf.hLine(cx - 5, cx - 1, topY - 3, ht.highlight, ht.outline);
      buf.hLine(cx - 6, cx - 3, topY - 4, ht.base, ht.outline);
      // Gold star emblem on hat
      buf.set(cx, topY - 1, '#fef08a', ht.outline);
      break;
    }
    case 'plumed_helm': {
      // Sculpted steel guard helm matching hero knight helmet width + sweeping crimson plume
      buf.hLine(cx - 3, cx + 3, topY, ht.highlight, ht.outline);
      buf.hLine(cx - 4, cx + 4, topY + 1, ht.highlight, ht.outline);
      buf.hLine(cx - 4, cx + 4, topY + 2, ht.base, ht.outline);
      buf.hLine(cx - 5, cx + 4, topY + 3, ht.shadow, ht.outline);
      // Cheek & neck guard plates
      buf.vLine(cx - 4, topY + 3, topY + 9, ht.shadow, ht.outline);
      buf.vLine(cx - 3, topY + 3, topY + 8, ht.base, ht.outline);
      buf.set(cx - 2, topY + 8, ht.highlight, ht.outline);
      // Noseguard bridge
      buf.vLine(cx + 1, topY + 3, topY + 6, ht.highlight, ht.outline);
      // Sweeping crimson helmet plume arching up & back
      buf.hLine(cx - 3, cx + 1, topY - 1, profile.primary.base, profile.primary.outline);
      buf.hLine(cx - 5, cx, topY - 2, profile.primary.highlight, profile.primary.outline);
      buf.hLine(cx - 6, cx - 2, topY - 3, profile.primary.base, profile.primary.outline);
      buf.set(cx - 7, topY - 2, profile.primary.shadow, profile.primary.outline);
      buf.set(cx - 7, topY - 1, profile.primary.shadow, profile.primary.outline);
      break;
    }
    case 'angler_hat': {
      // Wide-brimmed straw/oilskin angler hat + navy band + bright cyan lure
      buf.hLine(cx - 7, cx + 7, topY + 2, ht.highlight, ht.outline);
      buf.hLine(cx - 6, cx + 6, topY + 3, ht.shadow, ht.outline);
      buf.hLine(cx - 4, cx + 3, topY + 1, profile.secondary.base, profile.secondary.outline);
      buf.set(cx + 2, topY + 1, profile.accent, profile.secondary.outline); // fishing lure
      buf.hLine(cx - 4, cx + 3, topY, ht.base, ht.outline);
      buf.hLine(cx - 3, cx + 2, topY - 1, ht.highlight, ht.outline);
      break;
    }
    case 'cavalier_hat': {
      // Iconic wide-brimmed purple cavalier traveler's hat + gold band + sweeping plume
      buf.hLine(cx - 7, cx + 7, topY + 2, ht.base, ht.outline);
      buf.hLine(cx - 6, cx + 6, topY + 3, ht.shadow, ht.outline);
      buf.set(cx + 6, topY + 1, ht.highlight, ht.outline); // upturned front brim
      buf.hLine(cx - 4, cx + 3, topY + 1, profile.secondary.highlight, profile.secondary.outline);
      buf.hLine(cx - 4, cx + 3, topY, ht.base, ht.outline);
      buf.hLine(cx - 3, cx + 2, topY - 1, ht.highlight, ht.outline);
      // Sweeping dramatic feather plume arching back
      buf.hLine(cx - 6, cx - 3, topY - 1, '#f472b6', '#4a044e');
      buf.hLine(cx - 8, cx - 4, topY - 2, '#fde047', '#451a03');
      buf.hLine(cx - 9, cx - 6, topY - 3, '#f472b6', '#4a044e');
      buf.set(cx - 9, topY - 2, '#e879f9', '#4a044e');
      break;
    }
  }
}

export function renderNpcPoseToCanvas(
  ctx: CanvasRenderingContext2D,
  spriteKey: NpcSpriteKey,
  pose: NpcPoseId
): void {
  const profile = NPC_VISUAL_PROFILES[spriteKey];
  const rig = NPC_POSE_RIGS[pose];
  const buf = new NpcPixelBuffer();

  // Layered 3/4 painter's order (identical craft to heroSpriteRenderer.ts):
  // 1. Flowing back cape / treasure pack
  drawBackCapeAndPack(buf, profile, rig);
  // 2. Back arm (far side)
  drawArm(buf, rig.backShoulder, rig.backElbow, rig.backHand, profile, true);
  // 3. Back leg (far side)
  drawLeg(buf, rig.backLegHip, rig.backLegKnee, rig.backLegFoot, profile, true);
  // 4. Front leg (near side)
  drawLeg(buf, rig.frontLegHip, rig.frontLegKnee, rig.frontLegFoot, profile, false);
  // 5. Sculpted torso, neck, collar, apron/robe/plate & belt props
  drawTorso(buf, profile, rig);
  // 6. Sculpted 3/4 head, expressive face, beard & signature headgear
  drawHeadAndHeadgear(buf, profile, rig);
  // 7. Front arm (near side)
  drawArm(buf, rig.frontShoulder, rig.frontElbow, rig.frontHand, profile, false);

  buf.flushToContext(ctx);
}

export interface NpcAnimFrameKeys {
  readonly idle0: string;
  readonly idle1: string;
  readonly walk0: string;
  readonly walk1: string;
}

/**
 * Ensures all 4 sculpted 28x44 textures for an NPC (`baseKey`, `_idle1`, `_walk0`, `_walk1`)
 * are baked once and cached in Phaser's TextureManager.
 */
export function ensureNpcSculptedFrames(
  scene: Phaser.Scene,
  baseKey: string
): NpcAnimFrameKeys {
  if (!isSculptedNpcSpriteKey(baseKey)) {
    return { idle0: baseKey, idle1: baseKey, walk0: baseKey, walk1: baseKey };
  }

  const keys: Record<NpcPoseId, string> = {
    idle_0: baseKey,
    idle_1: `${baseKey}_idle1`,
    walk_0: `${baseKey}_walk0`,
    walk_1: `${baseKey}_walk1`,
  };

  for (const pose of ALL_NPC_POSE_IDS) {
    const texKey = keys[pose];
    if (scene.textures.exists(texKey)) {
      continue;
    }
    const canvasTex = scene.textures.createCanvas(texKey, NPC_SPRITE_WIDTH, NPC_SPRITE_HEIGHT);
    if (!canvasTex) {
      continue;
    }
    const ctx = canvasTex.getContext();
    renderNpcPoseToCanvas(ctx, baseKey, pose);
    canvasTex.refresh();
  }

  return {
    idle0: keys.idle_0,
    idle1: scene.textures.exists(keys.idle_1) ? keys.idle_1 : keys.idle_0,
    walk0: scene.textures.exists(keys.walk_0) ? keys.walk_0 : keys.idle_0,
    walk1: scene.textures.exists(keys.walk_1) ? keys.walk_1 : keys.idle_0,
  };
}
