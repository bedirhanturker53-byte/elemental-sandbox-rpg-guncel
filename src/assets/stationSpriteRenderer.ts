/**
 * v3.0.2 Multi-Tile World Station Pixel-Art Renderer (2x1 = 32x16, 2x2 = 32x32, 3x2 = 48x32).
 *
 * Paints all 14 crafting, forging, alchemy, enchanting, jewelcrafting & tinkering stations
 * directly onto a single compact STATION_WORLD_ATLAS canvas at 1:1 native pixel resolution
 * (zero external URLs, zero extra Phaser sprites — drawn straight into ChunkPool RenderTextures).
 *
 * Every station uses crisp 3-tone + dark selective outlines, beveled highlights, grounded feet/plinths
 * resting flush on the bottom pixel row (y = height - 1), and signature silhouette props.
 */

import {
  ALL_ARMOR_PALETTE_KEYS,
  ARMOR_PALETTE_BY_KEY,
  type ArmorPalette,
  type ArmorPaletteKey,
} from '../game/entities/armorVisualLogic';

export interface StationWorldSpriteSpec {
  readonly blockKey: string;
  readonly frameKey: string;
  readonly width: number;
  readonly height: number;
}

const MANNEQUIN_OVERLAY_SPECS: readonly StationWorldSpriteSpec[] = Object.freeze(
  ALL_ARMOR_PALETTE_KEYS.flatMap((paletteKey) => [
    Object.freeze({
      blockKey: `mannequin_legs_${paletteKey}`,
      frameKey: `mannequin_legs_${paletteKey}`,
      width: 16,
      height: 32,
    }),
    Object.freeze({
      blockKey: `mannequin_chest_${paletteKey}`,
      frameKey: `mannequin_chest_${paletteKey}`,
      width: 16,
      height: 32,
    }),
    Object.freeze({
      blockKey: `mannequin_helmet_${paletteKey}`,
      frameKey: `mannequin_helmet_${paletteKey}`,
      width: 16,
      height: 32,
    }),
  ])
);

export const STATION_WORLD_SPECS: readonly StationWorldSpriteSpec[] = Object.freeze([
  // 2x1 (32x16)
  Object.freeze({ blockKey: 'workbench', frameKey: 'station_world_workbench', width: 32, height: 16 }),
  Object.freeze({ blockKey: 'anvil', frameKey: 'station_world_anvil', width: 32, height: 16 }),
  Object.freeze({ blockKey: 'advanced_anvil', frameKey: 'station_world_advanced_anvil', width: 32, height: 16 }),
  Object.freeze({ blockKey: 'campfire', frameKey: 'station_world_campfire', width: 32, height: 16 }),
  // 2x2 (32x32)
  Object.freeze({ blockKey: 'alchemy_table', frameKey: 'station_world_alchemy_table', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'loom', frameKey: 'station_world_loom', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'mechanical_workbench', frameKey: 'station_world_mechanical_workbench', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'enchanting_table', frameKey: 'station_world_enchanting_table', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'jewelcrafting_table', frameKey: 'station_world_jewelcrafting_table', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'tinkerer_workbench', frameKey: 'station_world_tinkerer_workbench', width: 32, height: 32 }),
  // 3x2 (48x32)
  Object.freeze({ blockKey: 'furnace', frameKey: 'station_world_furnace', width: 48, height: 32 }),
  Object.freeze({ blockKey: 'advanced_furnace', frameKey: 'station_world_advanced_furnace', width: 48, height: 32 }),
  Object.freeze({ blockKey: 'elemental_forge', frameKey: 'station_world_elemental_forge', width: 48, height: 32 }),
  Object.freeze({ blockKey: 'ancient_forge', frameKey: 'station_world_ancient_forge', width: 48, height: 32 }),
  // v3.6.0 Display Stands & Base Decor
  Object.freeze({ blockKey: 'armor_mannequin', frameKey: 'station_world_armor_mannequin', width: 16, height: 32 }),
  Object.freeze({ blockKey: 'weapon_rack', frameKey: 'station_world_weapon_rack', width: 32, height: 16 }),
  Object.freeze({ blockKey: 'chandelier_iron', frameKey: 'station_world_chandelier_iron', width: 32, height: 16 }),
  Object.freeze({ blockKey: 'bookshelf_ornate', frameKey: 'station_world_bookshelf_ornate', width: 32, height: 32 }),
  Object.freeze({ blockKey: 'victory_banner', frameKey: 'station_world_victory_banner', width: 16, height: 32 }),
  ...MANNEQUIN_OVERLAY_SPECS,
]);

export const STATION_WORLD_ATLAS_WIDTH = STATION_WORLD_SPECS.reduce(
  (sum, spec) => sum + spec.width,
  0
);
export const STATION_WORLD_ATLAS_HEIGHT = 32;

function rect(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, oy + y, w, h);
}

function px(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, oy + y, 1, 1);
}

function drawOutlinedBox(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  w: number,
  h: number,
  outline: string,
  fill: string,
  highlight?: string,
  shadow?: string
): void {
  rect(ctx, ox, oy, x, y, w, h, outline);
  if (w > 2 && h > 2) {
    rect(ctx, ox, oy, x + 1, y + 1, w - 2, h - 2, fill);
    if (highlight) {
      rect(ctx, ox, oy, x + 1, y + 1, w - 2, 1, highlight);
    }
    if (shadow && h > 3) {
      rect(ctx, ox, oy, x + 1, y + h - 2, w - 2, 1, shadow);
    }
  }
}

/** 1. Workbench (32x16): Carpenter's oak bench with iron corner straps, saw, mallet & scroll */
function drawWorkbench(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Props sitting on tabletop (y=1..4)
  // Rolled parchment blueprint on left
  drawOutlinedBox(ctx, ox, oy, 4, 2, 7, 3, '#3b2416', '#f5e6c8', '#fffbeb', '#d6bc8c');
  px(ctx, ox, oy, 7, 3, '#3b82f6');
  px(ctx, ox, oy, 8, 3, '#60a5fa');
  // Wooden mallet in center-right
  rect(ctx, ox, oy, 15, 3, 5, 1, '#7c4a21');
  drawOutlinedBox(ctx, ox, oy, 19, 1, 4, 4, '#29150b', '#9a5b2c', '#d18b4e', '#5c3114');
  // Steel hand saw on far right
  rect(ctx, ox, oy, 24, 3, 4, 2, '#94a3b8');
  rect(ctx, ox, oy, 24, 3, 4, 1, '#e2e8f0');
  rect(ctx, ox, oy, 27, 2, 2, 3, '#8c4b22');

  // Heavy oak tabletop (y=4..8)
  drawOutlinedBox(ctx, ox, oy, 1, 4, 30, 5, '#2b160a', '#b3743b', '#e0a564', '#75441c');
  // Plank grain accents
  rect(ctx, ox, oy, 6, 6, 6, 1, '#9c5f2b');
  rect(ctx, ox, oy, 18, 6, 7, 1, '#9c5f2b');
  // Iron corner brackets
  rect(ctx, ox, oy, 2, 5, 2, 3, '#475569');
  px(ctx, ox, oy, 2, 5, '#94a3b8');
  rect(ctx, ox, oy, 28, 5, 2, 3, '#475569');
  px(ctx, ox, oy, 29, 5, '#94a3b8');

  // Under-apron & drawer (y=9..10)
  drawOutlinedBox(ctx, ox, oy, 4, 8, 24, 3, '#2b160a', '#7c471e', '#995b29', '#542d10');
  rect(ctx, ox, oy, 14, 9, 4, 1, '#fbbf24'); // brass handle

  // Sturdy wooden legs planted solidly at y=15
  drawOutlinedBox(ctx, ox, oy, 3, 9, 4, 7, '#261208', '#8c5223', '#b3743b', '#542d10');
  drawOutlinedBox(ctx, ox, oy, 25, 9, 4, 7, '#261208', '#8c5223', '#b3743b', '#542d10');

  // Lower crossbar stretcher & bottom plank shelf
  drawOutlinedBox(ctx, ox, oy, 6, 12, 20, 3, '#261208', '#6b3b18', '#8c5223', '#42220c');
  // Foot shadow trim at y=15
  rect(ctx, ox, oy, 3, 15, 4, 1, '#261208');
  rect(ctx, ox, oy, 25, 15, 4, 1, '#261208');
}

/** 2. Anvil (32x16): Heavy forged steel blacksmith anvil on oak stump mount */
function drawAnvil(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Steel horn (left tapering point)
  rect(ctx, ox, oy, 2, 4, 2, 2, '#1e293b');
  rect(ctx, ox, oy, 4, 3, 5, 4, '#1e293b');
  rect(ctx, ox, oy, 3, 4, 6, 2, '#94a3b8');
  rect(ctx, ox, oy, 4, 4, 5, 1, '#e2e8f0');
  rect(ctx, ox, oy, 5, 6, 4, 1, '#475569');

  // Broad striking face & heel (x=8..28, y=2..7)
  drawOutlinedBox(ctx, ox, oy, 8, 2, 20, 6, '#172033', '#64748b', '#cbd5e1', '#334155');
  rect(ctx, ox, oy, 10, 3, 15, 1, '#f1f5f9'); // polished specular top
  rect(ctx, ox, oy, 25, 4, 2, 2, '#1e293b'); // hardy hole

  // Tapered steel waist (x=11..23, y=7..11)
  drawOutlinedBox(ctx, ox, oy, 11, 7, 13, 5, '#172033', '#475569', '#64748b', '#1e293b');
  rect(ctx, ox, oy, 13, 8, 9, 2, '#64748b');

  // Flared steel footplate (x=7..27, y=11..14)
  drawOutlinedBox(ctx, ox, oy, 7, 11, 20, 4, '#111827', '#334155', '#64748b', '#1e293b');

  // Heavy oak & iron base plinth resting flush at y=15
  drawOutlinedBox(ctx, ox, oy, 5, 13, 24, 3, '#1f120b', '#6b3b1c', '#8c5228', '#3d1f0e');
  px(ctx, ox, oy, 8, 14, '#cbd5e1');
  px(ctx, ox, oy, 25, 14, '#cbd5e1');
}

/** 3. Advanced Anvil (32x16): Sky-steel mythril double-horn anvil with glowing cyan runes */
function drawAdvancedAnvil(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Left & right sculpted double horns
  rect(ctx, ox, oy, 1, 4, 7, 3, '#0f233c');
  rect(ctx, ox, oy, 2, 4, 6, 2, '#38bdf8');
  rect(ctx, ox, oy, 3, 4, 5, 1, '#bae6fd');

  rect(ctx, ox, oy, 24, 4, 7, 3, '#0f233c');
  rect(ctx, ox, oy, 24, 4, 6, 2, '#38bdf8');
  rect(ctx, ox, oy, 24, 4, 5, 1, '#bae6fd');

  // Gilded steel striking deck
  drawOutlinedBox(ctx, ox, oy, 7, 2, 18, 6, '#0c1d33', '#2563eb', '#7dd3fc', '#1e3a8a');
  rect(ctx, ox, oy, 9, 3, 14, 1, '#e0f2fe');
  rect(ctx, ox, oy, 8, 6, 16, 1, '#f59e0b'); // gold trim band

  // Runed waist
  drawOutlinedBox(ctx, ox, oy, 10, 7, 12, 5, '#0c1d33', '#1e3a8a', '#3b82f6', '#0f172a');
  rect(ctx, ox, oy, 13, 9, 2, 2, '#22d3ee'); // glowing rune left
  rect(ctx, ox, oy, 17, 9, 2, 2, '#22d3ee'); // glowing rune right
  px(ctx, ox, oy, 15, 8, '#fde047');

  // Heavy gilded foot plinth flush at y=15
  drawOutlinedBox(ctx, ox, oy, 5, 12, 22, 4, '#0c192c', '#1e293b', '#38bdf8', '#0f172a');
  rect(ctx, ox, oy, 7, 13, 18, 1, '#fbbf24');
}

/** 4. Campfire (32x16): Wide stone hearth ring, crossed oak logs, embers & sculpted bright flames */
function drawCampfire(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Sculpted flickering multi-tier flames (y=1..11)
  // Outer red-orange flame silhouette
  rect(ctx, ox, oy, 10, 7, 12, 5, '#dc2626');
  rect(ctx, ox, oy, 12, 4, 8, 4, '#ea580c');
  rect(ctx, ox, oy, 14, 2, 4, 3, '#f97316');
  px(ctx, ox, oy, 15, 1, '#fb923c');
  px(ctx, ox, oy, 11, 5, '#ef4444');
  px(ctx, ox, oy, 20, 6, '#ef4444');
  // Mid bright orange-gold tongue
  rect(ctx, ox, oy, 12, 6, 8, 5, '#f97316');
  rect(ctx, ox, oy, 13, 4, 6, 3, '#fbbf24');
  px(ctx, ox, oy, 15, 3, '#fde047');
  // White-hot inner flame core
  rect(ctx, ox, oy, 14, 7, 4, 4, '#fef08a');
  rect(ctx, ox, oy, 15, 8, 2, 2, '#ffffff');
  // Floating ember sparks
  px(ctx, ox, oy, 9, 3, '#fb923c');
  px(ctx, ox, oy, 22, 2, '#fde047');
  px(ctx, ox, oy, 19, 1, '#f97316');

  // Crossed firewood logs (y=10..14)
  drawOutlinedBox(ctx, ox, oy, 5, 11, 22, 3, '#261209', '#783f1d', '#a15b2c', '#451f0d');
  drawOutlinedBox(ctx, ox, oy, 8, 10, 16, 3, '#261209', '#5c2d13', '#8c4b22', '#381909');
  // Glowing charcoal bed beneath logs
  rect(ctx, ox, oy, 10, 13, 12, 2, '#991b1b');
  rect(ctx, ox, oy, 12, 13, 8, 1, '#f97316');
  rect(ctx, ox, oy, 14, 13, 4, 1, '#fde047');

  // Grounded cobblestone hearth ring along y=12..15
  const stones: readonly [number, number, number][] = [
    [2, 12, 5],
    [7, 13, 5],
    [12, 13, 5],
    [17, 13, 5],
    [22, 13, 5],
    [26, 12, 4],
  ];
  for (const [sx, sy, sw] of stones) {
    drawOutlinedBox(ctx, ox, oy, sx, sy, sw, 16 - sy, '#1e293b', '#64748b', '#94a3b8', '#334155');
  }
}

/** 5. Alchemy Table (32x32): Apothecary table with violet runner, brass still, bubbling flasks & mortar */
function drawAlchemyTable(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Left brass distillation stand & glowing emerald bubbling flask (y=3..16)
  rect(ctx, ox, oy, 5, 4, 2, 12, '#78350f');
  rect(ctx, ox, oy, 6, 4, 1, 11, '#fbbf24');
  rect(ctx, ox, oy, 6, 5, 7, 1, '#f59e0b'); // coil arm
  rect(ctx, ox, oy, 12, 5, 1, 4, '#d97706');
  // Round emerald flask
  drawOutlinedBox(ctx, ox, oy, 8, 8, 7, 8, '#134e4a', '#10b981', '#6ee7b7', '#047857');
  rect(ctx, ox, oy, 10, 6, 3, 3, '#94a3b8'); // glass neck
  px(ctx, ox, oy, 10, 10, '#d1fae5'); // glass shine
  px(ctx, ox, oy, 12, 12, '#34d399');
  // Floating alchemy bubbles
  px(ctx, ox, oy, 11, 3, '#6ee7b7');
  px(ctx, ox, oy, 14, 2, '#c084fc');

  // Center glowing purple/magenta elixir bottle
  drawOutlinedBox(ctx, ox, oy, 16, 9, 5, 7, '#3b0764', '#a855f7', '#e9d5ff', '#6b21a8');
  rect(ctx, ox, oy, 17, 7, 3, 2, '#cbd5e1');
  px(ctx, ox, oy, 18, 6, '#b45309'); // cork
  px(ctx, ox, oy, 17, 11, '#f5d0fe');

  // Right stone mortar & pestle + small cyan vial
  drawOutlinedBox(ctx, ox, oy, 22, 11, 6, 5, '#1e293b', '#64748b', '#cbd5e1', '#334155');
  rect(ctx, ox, oy, 25, 8, 2, 4, '#cbd5e1'); // pestle
  px(ctx, ox, oy, 24, 12, '#4ade80'); // crushed herbs

  // Tabletop & royal purple embroidered cloth runner (y=16..20)
  drawOutlinedBox(ctx, ox, oy, 1, 16, 30, 4, '#29150b', '#7c4322', '#b56c3b', '#4d2611');
  drawOutlinedBox(ctx, ox, oy, 11, 16, 10, 8, '#3b0764', '#7e22ce', '#c084fc', '#581c87');
  rect(ctx, ox, oy, 12, 22, 8, 1, '#fbbf24'); // gold fringe

  // Apothecary legs & lower bottle shelf (y=20..31)
  drawOutlinedBox(ctx, ox, oy, 3, 20, 4, 12, '#241108', '#6b361a', '#9a542c', '#3d1c0c');
  drawOutlinedBox(ctx, ox, oy, 25, 20, 4, 12, '#241108', '#6b361a', '#9a542c', '#3d1c0c');
  drawOutlinedBox(ctx, ox, oy, 6, 26, 20, 3, '#241108', '#5c2d14', '#854522', '#381a0a');
  // Small bottles tucked on lower shelf
  rect(ctx, ox, oy, 8, 23, 3, 3, '#38bdf8');
  rect(ctx, ox, oy, 21, 23, 3, 3, '#f43f5e');
  rect(ctx, ox, oy, 16, 24, 3, 2, '#facc15');
}

/** 6. Loom (32x32): Upright timber weaving frame with taut warp threads & woven crimson tapestry */
function drawLoom(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Tall side posts planted solidly at y=31
  drawOutlinedBox(ctx, ox, oy, 2, 2, 5, 30, '#29150b', '#8f5528', '#c27f44', '#542d12');
  drawOutlinedBox(ctx, ox, oy, 25, 2, 5, 30, '#29150b', '#8f5528', '#c27f44', '#542d12');

  // Top beam & upper yarn roller (y=3..8)
  drawOutlinedBox(ctx, ox, oy, 1, 2, 30, 4, '#29150b', '#a36231', '#d9985b', '#633716');
  drawOutlinedBox(ctx, ox, oy, 6, 6, 20, 3, '#3b2416', '#f5e6c8', '#ffffff', '#cbb289');

  // Vertical warp threads (y=9..24)
  for (let x = 8; x <= 23; x += 2) {
    rect(ctx, ox, oy, x, 9, 1, 16, '#e2d5be');
  }

  // Woven crimson & gold tapestry in progress (y=13..21)
  drawOutlinedBox(ctx, ox, oy, 7, 13, 18, 9, '#450a0a', '#b91c1c', '#ef4444', '#7f1d1d');
  rect(ctx, ox, oy, 8, 15, 16, 1, '#fbbf24');
  rect(ctx, ox, oy, 8, 19, 16, 1, '#fbbf24');
  rect(ctx, ox, oy, 12, 16, 8, 3, '#991b1b');
  rect(ctx, ox, oy, 14, 17, 4, 1, '#fde047'); // diamond motif

  // Horizontal wooden beater bar & shuttle
  drawOutlinedBox(ctx, ox, oy, 5, 11, 22, 3, '#29150b', '#78411c', '#b36b37', '#45220c');
  rect(ctx, ox, oy, 21, 10, 6, 2, '#f59e0b'); // shuttle

  // Lower cloth roller & foot treadles (y=24..31)
  drawOutlinedBox(ctx, ox, oy, 6, 24, 20, 4, '#29150b', '#7c431e', '#b36b37', '#4d260f');
  drawOutlinedBox(ctx, ox, oy, 8, 29, 6, 3, '#29150b', '#6b3617', '#995428', '#3d1c0a');
  drawOutlinedBox(ctx, ox, oy, 18, 29, 6, 3, '#29150b', '#6b3617', '#995428', '#3d1c0a');
}

/** 7. Mechanical Workbench (32x32): Steel & brass engineer bench with gears, pegboard & vise */
function drawMechanicalWorkbench(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Back iron pegboard panel (y=3..17)
  drawOutlinedBox(ctx, ox, oy, 3, 3, 26, 15, '#0f172a', '#334155', '#64748b', '#1e293b');
  // Large toothed brass cog on left
  drawOutlinedBox(ctx, ox, oy, 6, 6, 8, 8, '#451a03', '#d97706', '#fbbf24', '#92400e');
  rect(ctx, ox, oy, 9, 9, 2, 2, '#1e293b');
  px(ctx, ox, oy, 9, 5, '#f59e0b');
  px(ctx, ox, oy, 9, 14, '#f59e0b');
  px(ctx, ox, oy, 5, 9, '#f59e0b');
  px(ctx, ox, oy, 14, 9, '#f59e0b');

  // Smaller copper gear interlocking right
  drawOutlinedBox(ctx, ox, oy, 14, 9, 6, 6, '#431407', '#ea580c', '#fdba74', '#9a3412');
  rect(ctx, ox, oy, 16, 11, 2, 2, '#1e293b');

  // Redstone/coil pressure gauge on top right
  drawOutlinedBox(ctx, ox, oy, 22, 5, 5, 5, '#0f172a', '#e2e8f0', '#ffffff', '#94a3b8');
  rect(ctx, ox, oy, 24, 6, 2, 2, '#ef4444');
  // Hanging steel wrench
  rect(ctx, ox, oy, 23, 11, 2, 5, '#94a3b8');
  px(ctx, ox, oy, 22, 11, '#cbd5e1');
  px(ctx, ox, oy, 25, 11, '#cbd5e1');

  // Heavy steel-rimmed workbench tabletop (y=17..21)
  drawOutlinedBox(ctx, ox, oy, 1, 17, 30, 4, '#0f172a', '#475569', '#94a3b8', '#1e293b');
  // Mounted iron bench vise on left corner
  drawOutlinedBox(ctx, ox, oy, 2, 14, 5, 4, '#0f172a', '#0284c7', '#38bdf8', '#0c4a6e');
  rect(ctx, ox, oy, 1, 15, 2, 1, '#e2e8f0');

  // Heavy bolted legs & industrial drawer cabinet (y=21..31)
  drawOutlinedBox(ctx, ox, oy, 3, 21, 5, 11, '#0f172a', '#334155', '#64748b', '#1e293b');
  drawOutlinedBox(ctx, ox, oy, 24, 21, 5, 11, '#0f172a', '#334155', '#64748b', '#1e293b');
  drawOutlinedBox(ctx, ox, oy, 8, 21, 16, 7, '#0f172a', '#475569', '#64748b', '#1e293b');
  rect(ctx, ox, oy, 13, 24, 6, 1, '#f59e0b');
  // Cross brace at bottom
  drawOutlinedBox(ctx, ox, oy, 7, 28, 18, 3, '#0f172a', '#334155', '#475569', '#1e293b');
}

/** 8. Enchanting Table (32x32): Obsidian arcane pedestal, violet cloth, glowing runes & floating grimoire */
function drawEnchantingTable(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Floating arcane star motes around book
  px(ctx, ox, oy, 5, 5, '#e879f9');
  px(ctx, ox, oy, 26, 4, '#38bdf8');
  px(ctx, ox, oy, 7, 12, '#a855f7');
  px(ctx, ox, oy, 25, 11, '#c084fc');

  // Open levitating glowing grimoire (y=4..11)
  drawOutlinedBox(ctx, ox, oy, 8, 5, 16, 6, '#2e1065', '#7e22ce', '#d8b4fe', '#4c1d95');
  // Left & right illuminated pages
  rect(ctx, ox, oy, 9, 4, 6, 5, '#fef3c7');
  rect(ctx, ox, oy, 17, 4, 6, 5, '#fef3c7');
  rect(ctx, ox, oy, 15, 5, 2, 5, '#581c87'); // book spine
  // Glowing cyan arcane script on pages
  rect(ctx, ox, oy, 10, 5, 4, 1, '#a855f7');
  rect(ctx, ox, oy, 10, 7, 3, 1, '#38bdf8');
  rect(ctx, ox, oy, 18, 5, 4, 1, '#a855f7');
  rect(ctx, ox, oy, 18, 7, 4, 1, '#38bdf8');
  // Soft levitation shimmer underneath book
  rect(ctx, ox, oy, 12, 12, 8, 1, '#c084fc');
  rect(ctx, ox, oy, 14, 13, 4, 1, '#38bdf8');

  // Royal purple altar cloth & obsidian top slab (y=14..20)
  drawOutlinedBox(ctx, ox, oy, 2, 14, 28, 5, '#130724', '#3b0764', '#7e22ce', '#1e0b36');
  drawOutlinedBox(ctx, ox, oy, 6, 15, 20, 7, '#2e1065', '#9333ea', '#d8b4fe', '#581c87');
  rect(ctx, ox, oy, 7, 20, 18, 1, '#fbbf24'); // golden hem
  rect(ctx, ox, oy, 14, 17, 4, 2, '#38bdf8'); // central crystal crest

  // Carved obsidian pedestal & stepped base resting flush at y=31
  drawOutlinedBox(ctx, ox, oy, 5, 21, 22, 7, '#0b0514', '#1e1b4b', '#4338ca', '#0f0a24');
  // Glowing rune pillars
  rect(ctx, ox, oy, 8, 23, 2, 3, '#c084fc');
  rect(ctx, ox, oy, 22, 23, 2, 3, '#c084fc');
  rect(ctx, ox, oy, 14, 24, 4, 2, '#38bdf8');
  // Wide stepped stone plinth
  drawOutlinedBox(ctx, ox, oy, 2, 27, 28, 5, '#090412', '#27224d', '#4f46e5', '#120d26');
  px(ctx, ox, oy, 5, 29, '#facc15');
  px(ctx, ox, oy, 26, 29, '#facc15');
}

/** 9. Jewelcrafting Table (32x32): Mahogany lapidary desk, brass magnifier lamp & sparkling cut gems */
function drawJewelcraftingTable(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Arched brass jeweler's magnifier lamp on left (y=3..16)
  rect(ctx, ox, oy, 5, 6, 2, 10, '#78350f');
  rect(ctx, ox, oy, 6, 6, 1, 10, '#fbbf24');
  rect(ctx, ox, oy, 6, 4, 9, 2, '#d97706');
  rect(ctx, ox, oy, 7, 4, 7, 1, '#fde047');
  // Magnifier lens ring
  drawOutlinedBox(ctx, ox, oy, 13, 3, 7, 7, '#78350f', '#bae6fd', '#ffffff', '#38bdf8');
  rect(ctx, ox, oy, 14, 4, 5, 5, '#e0f2fe');
  px(ctx, ox, oy, 15, 5, '#ffffff');
  // Subtle light beam onto gems
  rect(ctx, ox, oy, 15, 11, 3, 2, '#7dd3fc');

  // Cut gems & velvet cutting tray on tabletop (y=12..16)
  drawOutlinedBox(ctx, ox, oy, 10, 14, 14, 3, '#064e3b', '#059669', '#34d399', '#022c22');
  // Ruby, Sapphire, Emerald sparkling on mat
  rect(ctx, ox, oy, 12, 12, 3, 3, '#f43f5e');
  px(ctx, ox, oy, 13, 12, '#ffe4e6');
  rect(ctx, ox, oy, 16, 11, 3, 4, '#38bdf8');
  px(ctx, ox, oy, 17, 11, '#e0f2fe');
  rect(ctx, ox, oy, 20, 12, 3, 3, '#10b981');
  px(ctx, ox, oy, 21, 12, '#d1fae5');
  // Small polishing wheel on far right
  drawOutlinedBox(ctx, ox, oy, 25, 11, 4, 5, '#1e293b', '#94a3b8', '#f1f5f9', '#475569');

  // Rich mahogany bench top (y=16..20)
  drawOutlinedBox(ctx, ox, oy, 1, 16, 30, 4, '#2a0f0a', '#7f2c1f', '#b84b39', '#4d1911');
  rect(ctx, ox, oy, 2, 17, 28, 1, '#fbbf24'); // inlaid gold trim

  // Neat mahogany drawer unit & legs planted at y=31
  drawOutlinedBox(ctx, ox, oy, 3, 20, 4, 12, '#240c08', '#6b2217', '#9c3a2b', '#40120b');
  drawOutlinedBox(ctx, ox, oy, 25, 20, 4, 12, '#240c08', '#6b2217', '#9c3a2b', '#40120b');
  drawOutlinedBox(ctx, ox, oy, 7, 20, 18, 8, '#240c08', '#6b2217', '#8f3426', '#40120b');
  rect(ctx, ox, oy, 8, 24, 16, 1, '#2a0f0a'); // drawer split
  rect(ctx, ox, oy, 14, 22, 4, 1, '#fde047'); // brass pull 1
  rect(ctx, ox, oy, 14, 26, 4, 1, '#fde047'); // brass pull 2
  drawOutlinedBox(ctx, ox, oy, 6, 28, 20, 3, '#240c08', '#521910', '#7f2c1f', '#300d08');
}

/** 10. Tinkerer's Workbench (32x32): Terraria-style combination bench with blueprint board, brass lens & fusion crystal */
function drawTinkererWorkbench(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Upright timber-framed cyan blueprint schematic board (y=2..16)
  drawOutlinedBox(ctx, ox, oy, 3, 2, 26, 15, '#29150b', '#1d4ed8', '#3b82f6', '#1e3a8a');
  // Crisp cyan architectural blueprint lines on board
  rect(ctx, ox, oy, 5, 4, 22, 11, '#1e40af');
  rect(ctx, ox, oy, 6, 5, 9, 1, '#93c5fd');
  rect(ctx, ox, oy, 6, 6, 1, 7, '#93c5fd');
  rect(ctx, ox, oy, 14, 6, 1, 7, '#93c5fd');
  rect(ctx, ox, oy, 6, 12, 9, 1, '#93c5fd');
  rect(ctx, ox, oy, 8, 8, 5, 3, '#38bdf8'); // schematic gear box
  rect(ctx, ox, oy, 17, 6, 8, 1, '#bfdbfe');
  rect(ctx, ox, oy, 17, 9, 6, 1, '#7dd3fc');
  rect(ctx, ox, oy, 17, 12, 7, 1, '#7dd3fc');
  // Brass corner pins on blueprint
  px(ctx, ox, oy, 5, 4, '#fde047');
  px(ctx, ox, oy, 26, 4, '#fde047');

  // Fusion crystal & golden tinkerer's lens sitting on tabletop (y=12..17)
  drawOutlinedBox(ctx, ox, oy, 7, 13, 6, 4, '#451a03', '#f59e0b', '#fef08a', '#b45309');
  drawOutlinedBox(ctx, ox, oy, 18, 11, 6, 6, '#3b0764', '#38bdf8', '#e0f2fe', '#0284c7');
  px(ctx, ox, oy, 20, 13, '#ffffff');
  px(ctx, ox, oy, 21, 14, '#fde047');

  // Thick warm workshop tabletop with brass brackets (y=16..20)
  drawOutlinedBox(ctx, ox, oy, 1, 16, 30, 4, '#29150b', '#a86734', '#db9a58', '#6b3b17');
  rect(ctx, ox, oy, 2, 17, 2, 2, '#f59e0b');
  rect(ctx, ox, oy, 28, 17, 2, 2, '#f59e0b');

  // Solid legs, tool cubby & X-brace stretcher planted flush at y=31
  drawOutlinedBox(ctx, ox, oy, 3, 20, 4, 12, '#241108', '#8c5223', '#bd7a40', '#542d10');
  drawOutlinedBox(ctx, ox, oy, 25, 20, 4, 12, '#241108', '#8c5223', '#bd7a40', '#542d10');
  drawOutlinedBox(ctx, ox, oy, 7, 20, 18, 5, '#241108', '#734019', '#9c5b28', '#45220b');
  rect(ctx, ox, oy, 14, 22, 4, 1, '#fbbf24'); // drawer handle
  // Lower shelf with coiled brass wire & spare gear
  drawOutlinedBox(ctx, ox, oy, 6, 27, 20, 3, '#241108', '#6b3b17', '#8c5223', '#3d1f0a');
  rect(ctx, ox, oy, 9, 25, 4, 2, '#f59e0b');
  rect(ctx, ox, oy, 19, 25, 4, 2, '#38bdf8');
}

/** 11. Furnace (48x32): Classic cobblestone smelter with chimney, iron straps & roaring arched firebox */
function drawFurnace(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Tapering stone chimney on upper-left (x=6..18, y=1..12)
  drawOutlinedBox(ctx, ox, oy, 5, 1, 13, 3, '#111827', '#475569', '#94a3b8', '#1e293b');
  drawOutlinedBox(ctx, ox, oy, 7, 4, 9, 9, '#111827', '#64748b', '#94a3b8', '#334155');
  rect(ctx, ox, oy, 8, 7, 7, 1, '#334155'); // mortar seam
  rect(ctx, ox, oy, 11, 4, 1, 4, '#334155');
  // Subtle wisp of warm smoke above chimney rim
  px(ctx, ox, oy, 10, 0, '#94a3b8');
  px(ctx, ox, oy, 13, 0, '#cbd5e1');

  // Domed cobblestone body (x=3..44, y=9..31)
  drawOutlinedBox(ctx, ox, oy, 6, 9, 34, 6, '#111827', '#64748b', '#94a3b8', '#334155');
  drawOutlinedBox(ctx, ox, oy, 3, 13, 41, 19, '#111827', '#526075', '#8293ab', '#2a3447');

  // Stone masonry block texture lines
  for (let row = 16; row <= 28; row += 4) {
    rect(ctx, ox, oy, 4, row, 39, 1, '#2d3748');
  }
  rect(ctx, ox, oy, 11, 13, 1, 4, '#2d3748');
  rect(ctx, ox, oy, 23, 13, 1, 4, '#2d3748');
  rect(ctx, ox, oy, 35, 13, 1, 4, '#2d3748');
  rect(ctx, ox, oy, 8, 20, 1, 4, '#2d3748');
  rect(ctx, ox, oy, 38, 20, 1, 4, '#2d3748');

  // Forged iron reinforcement band across upper hearth
  rect(ctx, ox, oy, 3, 14, 41, 2, '#1e293b');
  px(ctx, ox, oy, 6, 14, '#cbd5e1');
  px(ctx, ox, oy, 23, 14, '#cbd5e1');
  px(ctx, ox, oy, 40, 14, '#cbd5e1');

  // Arched blazing firebox (x=14..33, y=18..29)
  drawOutlinedBox(ctx, ox, oy, 14, 18, 20, 12, '#0f172a', '#7c2d12', '#9a3412', '#450a0a');
  rect(ctx, ox, oy, 16, 17, 16, 2, '#334155'); // stone arch crown
  // Blazing fire & glowing coal bed inside
  rect(ctx, ox, oy, 16, 20, 16, 8, '#dc2626');
  rect(ctx, ox, oy, 17, 21, 14, 7, '#f97316');
  rect(ctx, ox, oy, 19, 22, 10, 6, '#fbbf24');
  rect(ctx, ox, oy, 21, 24, 6, 4, '#fef08a');
  rect(ctx, ox, oy, 22, 25, 4, 2, '#ffffff');
  // Iron firebox grate bars
  rect(ctx, ox, oy, 19, 19, 1, 9, '#1e293b');
  rect(ctx, ox, oy, 24, 19, 1, 9, '#1e293b');
  rect(ctx, ox, oy, 29, 19, 1, 9, '#1e293b');

  // Small pile of ore/charcoal on right stone ledge
  rect(ctx, ox, oy, 36, 10, 6, 3, '#1e293b');
  rect(ctx, ox, oy, 37, 10, 2, 2, '#f59e0b');
  rect(ctx, ox, oy, 40, 11, 2, 2, '#cbd5e1');

  // Heavy grounded hearth base plinth (y=29..31)
  drawOutlinedBox(ctx, ox, oy, 1, 28, 46, 4, '#0f172a', '#334155', '#64748b', '#1e293b');
}

/** 12. Advanced Furnace (48x32): Twin-chimney dark-slate & amethyst runic blast furnace */
function drawAdvancedFurnace(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Twin crowned chimneys
  drawOutlinedBox(ctx, ox, oy, 6, 1, 10, 11, '#0f0a1f', '#312e81', '#6366f1', '#1e1b4b');
  drawOutlinedBox(ctx, ox, oy, 32, 1, 10, 11, '#0f0a1f', '#312e81', '#6366f1', '#1e1b4b');
  rect(ctx, ox, oy, 5, 1, 12, 2, '#a855f7');
  rect(ctx, ox, oy, 31, 1, 12, 2, '#a855f7');
  rect(ctx, ox, oy, 9, 5, 4, 2, '#38bdf8');
  rect(ctx, ox, oy, 35, 5, 4, 2, '#38bdf8');

  // Reinforced slate-violet armored chamber (x=3..44, y=10..31)
  drawOutlinedBox(ctx, ox, oy, 3, 10, 42, 21, '#090614', '#1e1b4b', '#4338ca', '#110c29');
  // Steel & amethyst vertical ribs
  rect(ctx, ox, oy, 11, 11, 2, 18, '#4c1d95');
  rect(ctx, ox, oy, 35, 11, 2, 18, '#4c1d95');
  rect(ctx, ox, oy, 4, 13, 40, 2, '#7e22ce');

  // Arcane magenta-cyan plasma firebox (x=15..32, y=16..28)
  drawOutlinedBox(ctx, ox, oy, 15, 16, 18, 13, '#090614', '#581c87', '#a855f7', '#2e1065');
  rect(ctx, ox, oy, 17, 18, 14, 9, '#c026d3');
  rect(ctx, ox, oy, 19, 19, 10, 7, '#e879f9');
  rect(ctx, ox, oy, 21, 21, 6, 4, '#f0abfc');
  rect(ctx, ox, oy, 22, 22, 4, 2, '#ffffff');
  // Arcane diamond lattice grate
  rect(ctx, ox, oy, 23, 17, 2, 11, '#1e1b4b');
  rect(ctx, ox, oy, 16, 22, 16, 1, '#1e1b4b');

  // Side crystal vents
  rect(ctx, ox, oy, 6, 19, 3, 5, '#38bdf8');
  px(ctx, ox, oy, 7, 20, '#e0f2fe');
  rect(ctx, ox, oy, 39, 19, 3, 5, '#38bdf8');
  px(ctx, ox, oy, 40, 20, '#e0f2fe');

  // Heavy grounded base plinth (y=28..31)
  drawOutlinedBox(ctx, ox, oy, 1, 28, 46, 4, '#090614', '#2e1065', '#7e22ce', '#14082b');
}

/** 13. Elemental Forge (48x32): Obsidian & bronze smelter with fire+frost crystal pillars & molten crucible */
function drawElementalForge(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Sculpted bronze dragon-crest exhaust hood (x=11..36, y=2..11)
  drawOutlinedBox(ctx, ox, oy, 14, 2, 20, 4, '#29150b', '#b45309', '#fbbf24', '#78350f');
  drawOutlinedBox(ctx, ox, oy, 10, 5, 28, 7, '#1c1212', '#451a03', '#d97706', '#29150b');
  // Central elemental medallion on hood
  drawOutlinedBox(ctx, ox, oy, 21, 6, 6, 5, '#1c1212', '#f97316', '#fef08a', '#9a3412');

  // Left Fire Crystal Pillar (x=2..10, y=5..29)
  drawOutlinedBox(ctx, ox, oy, 3, 11, 8, 18, '#140c14', '#2d1e2f', '#57415c', '#1a111c');
  drawOutlinedBox(ctx, ox, oy, 4, 5, 6, 7, '#450a0a', '#f97316', '#fde047', '#dc2626');
  px(ctx, ox, oy, 6, 6, '#ffffff');
  // Right Frost Crystal Pillar (x=37..45, y=5..29)
  drawOutlinedBox(ctx, ox, oy, 37, 11, 8, 18, '#140c14', '#2d1e2f', '#57415c', '#1a111c');
  drawOutlinedBox(ctx, ox, oy, 38, 5, 6, 7, '#0c4a6e', '#06b6d4', '#cffafe', '#0284c7');
  px(ctx, ox, oy, 40, 6, '#ffffff');

  // Central volcanic obsidian body & roaring molten crucible (x=10..37, y=12..29)
  drawOutlinedBox(ctx, ox, oy, 10, 12, 28, 17, '#120a12', '#261c29', '#4a3a52', '#17101a');
  // Roaring molten hearth opening
  drawOutlinedBox(ctx, ox, oy, 13, 14, 22, 13, '#120a12', '#7c2d12', '#ea580c', '#450a0a');
  rect(ctx, ox, oy, 15, 16, 18, 9, '#ea580c');
  rect(ctx, ox, oy, 17, 17, 14, 7, '#facc15');
  rect(ctx, ox, oy, 20, 19, 8, 4, '#fef9c3');
  rect(ctx, ox, oy, 22, 20, 4, 2, '#ffffff');

  // Magma energy veins flowing along base plinth (y=28..31)
  drawOutlinedBox(ctx, ox, oy, 1, 28, 46, 4, '#0f0810', '#2b1e2e', '#523e57', '#140c17');
  rect(ctx, ox, oy, 5, 29, 8, 1, '#f97316');
  rect(ctx, ox, oy, 18, 29, 12, 1, '#facc15');
  rect(ctx, ox, oy, 35, 29, 8, 1, '#38bdf8');
}

/** 14. Ancient Forge (48x32): Golden-stone relic sanctuary forge with stepped temple arch & eternal flame */
function drawAncientForge(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Stepped golden relic arch crown (y=1..10)
  drawOutlinedBox(ctx, ox, oy, 15, 1, 18, 4, '#291b06', '#b45309', '#fde047', '#78350f');
  drawOutlinedBox(ctx, ox, oy, 9, 4, 30, 5, '#261a08', '#92400e', '#f59e0b', '#5c2d0c');
  // Emerald relic gem inlaid at crown center
  rect(ctx, ox, oy, 22, 3, 4, 4, '#10b981');
  rect(ctx, ox, oy, 23, 4, 2, 2, '#a7f3d0');

  // Twin carved ancient stone temple columns (left & right)
  drawOutlinedBox(ctx, ox, oy, 3, 8, 9, 21, '#1c1917', '#57534e', '#a8a29e', '#292524');
  drawOutlinedBox(ctx, ox, oy, 36, 8, 9, 21, '#1c1917', '#57534e', '#a8a29e', '#292524');
  // Golden runic bands on columns
  rect(ctx, ox, oy, 4, 11, 7, 2, '#f59e0b');
  rect(ctx, ox, oy, 4, 22, 7, 2, '#f59e0b');
  rect(ctx, ox, oy, 37, 11, 7, 2, '#f59e0b');
  rect(ctx, ox, oy, 37, 22, 7, 2, '#f59e0b');
  // Glowing rune glyphs inside pillars
  rect(ctx, ox, oy, 6, 15, 3, 5, '#fde047');
  rect(ctx, ox, oy, 39, 15, 3, 5, '#fde047');

  // Sanctuary forge chamber & eternal golden-sun flame (x=12..35, y=9..28)
  drawOutlinedBox(ctx, ox, oy, 12, 9, 24, 20, '#14110f', '#292524', '#78716c', '#1c1917');
  // Inner gilded sanctuary niche
  drawOutlinedBox(ctx, ox, oy, 15, 11, 18, 15, '#1c1206', '#451a03', '#b45309', '#29150b');
  // Eternal golden-amber flame floating over ancient anvil basin
  rect(ctx, ox, oy, 18, 17, 12, 7, '#d97706');
  rect(ctx, ox, oy, 20, 14, 8, 9, '#f59e0b');
  rect(ctx, ox, oy, 22, 12, 4, 10, '#fde047');
  rect(ctx, ox, oy, 23, 15, 2, 6, '#ffffff');
  // Floating relic embers
  px(ctx, ox, oy, 18, 13, '#fef08a');
  px(ctx, ox, oy, 29, 13, '#fef08a');

  // Monumental stepped plinth resting flush at y=31
  drawOutlinedBox(ctx, ox, oy, 1, 27, 46, 5, '#1c1917', '#44403c', '#d97706', '#292524');
  rect(ctx, ox, oy, 4, 29, 40, 1, '#fbbf24');
  rect(ctx, ox, oy, 21, 28, 6, 3, '#10b981');
  rect(ctx, ox, oy, 23, 29, 2, 1, '#a7f3d0');
}

/** v3.6.0 15. Armor Mannequin (16x32): Sculpted wooden display dummy on beveled oak plinth */
function drawArmorMannequin(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Wooden head knob (x=5..10, y=3..9)
  drawOutlinedBox(ctx, ox, oy, 5, 3, 6, 7, '#261409', '#c48f5a', '#e6ba8a', '#8c5a2f');
  rect(ctx, ox, oy, 7, 10, 2, 2, '#734521'); // neck post
  // Crossbar shoulders & torso form (x=2..13, y=11..20)
  drawOutlinedBox(ctx, ox, oy, 2, 11, 12, 3, '#261409', '#9c6232', '#c48f5a', '#693c19');
  drawOutlinedBox(ctx, ox, oy, 4, 12, 8, 9, '#261409', '#b57b47', '#deb07e', '#784821');
  rect(ctx, ox, oy, 7, 13, 2, 7, '#8c5a2f'); // carved chest seam
  // Central support post & hip peg (x=6..9, y=21..28)
  drawOutlinedBox(ctx, ox, oy, 5, 21, 6, 3, '#261409', '#8c5a2f', '#b57b47', '#593314');
  rect(ctx, ox, oy, 7, 24, 2, 5, '#593314');
  rect(ctx, ox, oy, 8, 24, 1, 5, '#8c5a2f');
  // Grounded oak & iron base plinth resting flush at y=31
  drawOutlinedBox(ctx, ox, oy, 2, 28, 12, 4, '#1c0f08', '#6b3e1b', '#a36836', '#3d200d');
  rect(ctx, ox, oy, 4, 29, 8, 1, '#94a3b8'); // iron bracket
}

function drawMannequinHelmetOverlay(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  p: ArmorPalette
): void {
  drawOutlinedBox(ctx, ox, oy, 4, 2, 8, 8, p.outline, p.base, p.highlight, p.shadow);
  rect(ctx, ox, oy, 5, 1, 6, 2, p.highlight);
  rect(ctx, ox, oy, 5, 5, 6, 2, p.outline); // visor slit
  rect(ctx, ox, oy, 6, 5, 4, 1, p.trim); // crest/visor glint
  px(ctx, ox, oy, 7, 3, p.accent);
  px(ctx, ox, oy, 8, 3, p.accent);
}

function drawMannequinChestOverlay(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  p: ArmorPalette
): void {
  // Pauldrons
  drawOutlinedBox(ctx, ox, oy, 1, 10, 4, 5, p.outline, p.base, p.highlight, p.shadow);
  drawOutlinedBox(ctx, ox, oy, 11, 10, 4, 5, p.outline, p.base, p.highlight, p.shadow);
  // Breastplate
  drawOutlinedBox(ctx, ox, oy, 3, 11, 10, 10, p.outline, p.base, p.highlight, p.shadow);
  rect(ctx, ox, oy, 4, 19, 8, 2, p.trim); // waist belt
  rect(ctx, ox, oy, 7, 14, 2, 3, p.trim); // rune emblem
  px(ctx, ox, oy, 7, 14, p.accent);
}

function drawMannequinLegsOverlay(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  p: ArmorPalette
): void {
  // Left & right armored greaves
  drawOutlinedBox(ctx, ox, oy, 4, 21, 4, 8, p.outline, p.base, p.highlight, p.shadow);
  drawOutlinedBox(ctx, ox, oy, 8, 21, 4, 8, p.outline, p.base, p.highlight, p.shadow);
  rect(ctx, ox, oy, 5, 24, 2, 1, p.trim);
  rect(ctx, ox, oy, 9, 24, 2, 1, p.trim);
  // Boots sitting on plinth
  rect(ctx, ox, oy, 3, 27, 5, 2, p.outline);
  rect(ctx, ox, oy, 8, 27, 5, 2, p.outline);
  rect(ctx, ox, oy, 4, 27, 3, 1, p.shadow);
  rect(ctx, ox, oy, 9, 27, 3, 1, p.shadow);
}

/** v3.6.0 16. Weapon Rack (32x16): Carved oak mount plaque with wrought-iron weapon hooks */
function drawWeaponRack(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Carved timber backplate (x=2..29, y=3..12)
  drawOutlinedBox(ctx, ox, oy, 2, 3, 28, 10, '#241208', '#8c5326', '#c28146', '#542c10');
  // Recessed inner felt / dark wood inset
  drawOutlinedBox(ctx, ox, oy, 4, 5, 24, 6, '#3b1d0c', '#5e3418', '#784623', '#3b1d0c');
  // Corner iron studs
  px(ctx, ox, oy, 3, 4, '#cbd5e1');
  px(ctx, ox, oy, 28, 4, '#cbd5e1');
  px(ctx, ox, oy, 3, 11, '#cbd5e1');
  px(ctx, ox, oy, 28, 11, '#cbd5e1');
  // Two wrought-iron support hooks for holding a weapon horizontally/diagonally
  rect(ctx, ox, oy, 8, 7, 3, 4, '#1e293b');
  rect(ctx, ox, oy, 9, 7, 2, 3, '#94a3b8');
  px(ctx, ox, oy, 9, 7, '#f1f5f9');
  rect(ctx, ox, oy, 21, 7, 3, 4, '#1e293b');
  rect(ctx, ox, oy, 21, 7, 2, 3, '#94a3b8');
  px(ctx, ox, oy, 22, 7, '#f1f5f9');
  // Grounded bottom rim shadow
  rect(ctx, ox, oy, 5, 13, 22, 2, '#3b1d0c');
  rect(ctx, ox, oy, 6, 13, 20, 1, '#6b3b18');
}

/** v3.6.0 17. Iron Chandelier (32x16): Hanging ceiling wrought-iron chandelier with 3 warm candles */
function drawChandelierIron(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Ceiling chain mount flush at y=0
  rect(ctx, ox, oy, 14, 0, 4, 2, '#1e293b');
  rect(ctx, ox, oy, 15, 0, 2, 6, '#64748b');
  px(ctx, ox, oy, 15, 1, '#cbd5e1');
  px(ctx, ox, oy, 16, 3, '#cbd5e1');
  // Curved wrought-iron arms
  rect(ctx, ox, oy, 5, 8, 22, 3, '#1e293b');
  rect(ctx, ox, oy, 6, 9, 20, 1, '#64748b');
  rect(ctx, ox, oy, 12, 11, 8, 2, '#1e293b');
  rect(ctx, ox, oy, 14, 13, 4, 2, '#334155');
  px(ctx, ox, oy, 15, 14, '#fbbf24'); // brass finial
  // 3 candle holders + ivory candles + golden flames
  const candleXs = [6, 15, 24];
  for (const cx of candleXs) {
    rect(ctx, ox, oy, cx - 1, 7, 4, 2, '#334155');
    rect(ctx, ox, oy, cx, 4, 2, 3, '#fef3c7');
    rect(ctx, ox, oy, cx, 2, 2, 2, '#f97316');
    px(ctx, ox, oy, cx, 1, '#fde047');
    px(ctx, ox, oy, cx + 1, 2, '#ffffff');
  }
}

/** v3.6.0 18. Ornate Bookshelf (32x32): Carved mahogany bookcase packed with colorful tomes & potion vial */
function drawBookshelfOrnate(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Crown molding top (y=1..4)
  drawOutlinedBox(ctx, ox, oy, 1, 1, 30, 4, '#241108', '#7c431f', '#b56e38', '#47220c');
  rect(ctx, ox, oy, 13, 2, 6, 2, '#fbbf24'); // gilded center crest
  // Outer cabinet frame (x=2..29, y=4..30)
  drawOutlinedBox(ctx, ox, oy, 2, 4, 28, 27, '#241108', '#6b3818', '#99582a', '#3d1d0b');
  // 3 recessed shelf bays
  const shelfYs = [6, 14, 22];
  const bookColors: readonly string[] = [
    '#dc2626',
    '#2563eb',
    '#16a34a',
    '#9333ea',
    '#d97706',
    '#0891b2',
    '#b91c1c',
    '#4f46e5',
  ];
  for (let row = 0; row < shelfYs.length; row += 1) {
    const sy = shelfYs[row];
    rect(ctx, ox, oy, 4, sy, 24, 6, '#1f1008');
    // Books arranged across the bay
    let bx = 5;
    for (let i = 0; i < 7; i += 1) {
      const bw = i === 3 ? 4 : 3;
      const bh = (i + row) % 2 === 0 ? 5 : 4;
      const color = bookColors[(i + row * 3) % bookColors.length];
      rect(ctx, ox, oy, bx, sy + (6 - bh), bw, bh, color);
      rect(ctx, ox, oy, bx, sy + (6 - bh), bw, 1, '#fef08a'); // gilded spine band
      bx += bw;
    }
    // Shelf divider plank
    rect(ctx, ox, oy, 3, sy + 6, 26, 2, '#8c5025');
    rect(ctx, ox, oy, 4, sy + 6, 24, 1, '#c4834b');
  }
  // Grounded plinth flush at y=31
  drawOutlinedBox(ctx, ox, oy, 1, 29, 30, 3, '#1a0c06', '#542a12', '#7c431f', '#2e1508');
}

/** v3.6.0 19. Victory Banner (16x32): Royal crimson & gold swallowtail war banner on iron crossbar */
function drawVictoryBanner(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  // Top hanging iron crossbar & gold finials (y=1..4)
  rect(ctx, ox, oy, 1, 2, 14, 2, '#1e293b');
  rect(ctx, ox, oy, 2, 2, 12, 1, '#94a3b8');
  rect(ctx, ox, oy, 1, 1, 2, 3, '#f59e0b');
  rect(ctx, ox, oy, 13, 1, 2, 3, '#f59e0b');
  rect(ctx, ox, oy, 7, 0, 2, 2, '#64748b'); // ceiling loop
  // Crimson cloth body (x=3..12, y=4..25)
  drawOutlinedBox(ctx, ox, oy, 3, 4, 10, 22, '#3b0712', '#b91c1c', '#ef4444', '#7f1d1d');
  // Gold border trim
  rect(ctx, ox, oy, 4, 5, 1, 19, '#f59e0b');
  rect(ctx, ox, oy, 11, 5, 1, 19, '#f59e0b');
  // Golden star / crown emblem in center
  rect(ctx, ox, oy, 7, 10, 2, 6, '#fde047');
  rect(ctx, ox, oy, 5, 12, 6, 2, '#fde047');
  px(ctx, ox, oy, 7, 12, '#ffffff');
  px(ctx, ox, oy, 8, 13, '#f59e0b');
  // Swallowtail V-cut bottom (y=26..30)
  rect(ctx, ox, oy, 3, 26, 4, 4, '#3b0712');
  rect(ctx, ox, oy, 4, 26, 2, 3, '#b91c1c');
  rect(ctx, ox, oy, 9, 26, 4, 4, '#3b0712');
  rect(ctx, ox, oy, 10, 26, 2, 3, '#b91c1c');
  px(ctx, ox, oy, 4, 29, '#f59e0b');
  px(ctx, ox, oy, 11, 29, '#f59e0b');
}

export function drawStationWorldSprite(
  ctx: CanvasRenderingContext2D,
  frameKey: string,
  ox: number,
  oy: number
): boolean {
  if (frameKey.startsWith('mannequin_helmet_')) {
    const key = frameKey.slice('mannequin_helmet_'.length) as ArmorPaletteKey;
    const palette = ARMOR_PALETTE_BY_KEY[key];
    if (palette) {
      drawMannequinHelmetOverlay(ctx, ox, oy, palette);
      return true;
    }
  } else if (frameKey.startsWith('mannequin_chest_')) {
    const key = frameKey.slice('mannequin_chest_'.length) as ArmorPaletteKey;
    const palette = ARMOR_PALETTE_BY_KEY[key];
    if (palette) {
      drawMannequinChestOverlay(ctx, ox, oy, palette);
      return true;
    }
  } else if (frameKey.startsWith('mannequin_legs_')) {
    const key = frameKey.slice('mannequin_legs_'.length) as ArmorPaletteKey;
    const palette = ARMOR_PALETTE_BY_KEY[key];
    if (palette) {
      drawMannequinLegsOverlay(ctx, ox, oy, palette);
      return true;
    }
  }

  switch (frameKey) {
    case 'station_world_workbench':
      drawWorkbench(ctx, ox, oy);
      return true;
    case 'station_world_anvil':
      drawAnvil(ctx, ox, oy);
      return true;
    case 'station_world_advanced_anvil':
      drawAdvancedAnvil(ctx, ox, oy);
      return true;
    case 'station_world_campfire':
      drawCampfire(ctx, ox, oy);
      return true;
    case 'station_world_alchemy_table':
      drawAlchemyTable(ctx, ox, oy);
      return true;
    case 'station_world_loom':
      drawLoom(ctx, ox, oy);
      return true;
    case 'station_world_mechanical_workbench':
      drawMechanicalWorkbench(ctx, ox, oy);
      return true;
    case 'station_world_enchanting_table':
      drawEnchantingTable(ctx, ox, oy);
      return true;
    case 'station_world_jewelcrafting_table':
      drawJewelcraftingTable(ctx, ox, oy);
      return true;
    case 'station_world_tinkerer_workbench':
      drawTinkererWorkbench(ctx, ox, oy);
      return true;
    case 'station_world_furnace':
      drawFurnace(ctx, ox, oy);
      return true;
    case 'station_world_advanced_furnace':
      drawAdvancedFurnace(ctx, ox, oy);
      return true;
    case 'station_world_elemental_forge':
      drawElementalForge(ctx, ox, oy);
      return true;
    case 'station_world_ancient_forge':
      drawAncientForge(ctx, ox, oy);
      return true;
    case 'station_world_armor_mannequin':
      drawArmorMannequin(ctx, ox, oy);
      return true;
    case 'station_world_weapon_rack':
      drawWeaponRack(ctx, ox, oy);
      return true;
    case 'station_world_chandelier_iron':
      drawChandelierIron(ctx, ox, oy);
      return true;
    case 'station_world_bookshelf_ornate':
      drawBookshelfOrnate(ctx, ox, oy);
      return true;
    case 'station_world_victory_banner':
      drawVictoryBanner(ctx, ox, oy);
      return true;
    default:
      return false;
  }
}
