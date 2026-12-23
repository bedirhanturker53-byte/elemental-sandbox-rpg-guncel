import { BLOCK_DEFINITIONS, WALL_DEFINITIONS } from '../data/BlockRegistry';
import type { MapLayerFilter } from '../data/types';
import type { WorldData } from '../world/WorldData';

interface RgbTuple {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function parseHexRgb(hex: string): RgbTuple {
  const cleaned = hex.startsWith('#') ? hex.slice(1) : hex;
  if (cleaned.length !== 6) {
    return { r: 64, g: 82, b: 108 };
  }
  const num = Number.parseInt(cleaned, 16);
  if (Number.isNaN(num)) {
    return { r: 64, g: 82, b: 108 };
  }
  return {
    r: (num >>> 16) & 0xff,
    g: (num >>> 8) & 0xff,
    b: num & 0xff,
  };
}

const FOG_R = 10;
const FOG_G = 15;
const FOG_B = 28;

const MAX_BLOCK_ID = BLOCK_DEFINITIONS.reduce((m, b) => Math.max(m, b.id), 0);
const MAX_WALL_ID = WALL_DEFINITIONS.reduce((m, w) => Math.max(m, w.id), 0);

// Flat RGB LUTs for zero-allocation hot pixel loops
const BLOCK_RGB_LUT = new Uint8Array((MAX_BLOCK_ID + 1) * 3);
for (const def of BLOCK_DEFINITIONS) {
  const rgb = parseHexRgb(def.colorHex);
  const o = def.id * 3;
  BLOCK_RGB_LUT[o] = rgb.r;
  BLOCK_RGB_LUT[o + 1] = rgb.g;
  BLOCK_RGB_LUT[o + 2] = rgb.b;
}

const WALL_RGB_LUT = new Uint8Array((MAX_WALL_ID + 1) * 3);
for (const def of WALL_DEFINITIONS) {
  const rgb = parseHexRgb(def.colorHex);
  const o = def.id * 3;
  // Slightly darkened background wall tone so foreground terrain pops clearly
  WALL_RGB_LUT[o] = Math.round(rgb.r * 0.72);
  WALL_RGB_LUT[o + 1] = Math.round(rgb.g * 0.72);
  WALL_RGB_LUT[o + 2] = Math.round(rgb.b * 0.72);
}

interface SkyStop {
  readonly fracY: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Continuous vertical atmosphere/depth gradient for explored empty air tiles (fg === 0 && bg === 0).
 * Eliminates sharp vertical per-biome color bands in the sky and flat layer seams on the map.
 */
const ATMOSPHERE_GRADIENT_STOPS: readonly SkyStop[] = Object.freeze([
  { fracY: 0.0, r: 22, g: 46, b: 92 },     // High stratosphere zenith
  { fracY: 0.14, r: 52, g: 102, b: 164 },  // Upper sky islands zone
  { fracY: 0.25, r: 92, g: 146, b: 196 },  // Surface horizon sky
  { fracY: 0.34, r: 62, g: 96, b: 136 },   // Low surface basin air
  { fracY: 0.42, r: 28, g: 34, b: 48 },    // Underground air
  { fracY: 0.65, r: 21, g: 24, b: 36 },    // Deep caverns air
  { fracY: 0.86, r: 15, g: 24, b: 42 },    // Deep Abyss upper obsidian mist
  { fracY: 1.0, r: 9, g: 18, b: 30 },      // Deep Abyss ether depths
]);

function sampleAtmosphereRgb(y: number, worldHeight: number): RgbTuple {
  const frac = worldHeight > 1 ? Math.max(0, Math.min(1, y / (worldHeight - 1))) : 0;
  for (let i = 0; i < ATMOSPHERE_GRADIENT_STOPS.length - 1; i += 1) {
    const a = ATMOSPHERE_GRADIENT_STOPS[i];
    const b = ATMOSPHERE_GRADIENT_STOPS[i + 1];
    if (frac <= b.fracY) {
      const span = Math.max(1e-6, b.fracY - a.fracY);
      const t = Math.max(0, Math.min(1, (frac - a.fracY) / span));
      return {
        r: Math.round(a.r + (b.r - a.r) * t),
        g: Math.round(a.g + (b.g - a.g) * t),
        b: Math.round(a.b + (b.b - a.b) * t),
      };
    }
  }
  const last = ATMOSPHERE_GRADIENT_STOPS[ATMOSPHERE_GRADIENT_STOPS.length - 1];
  return { r: last.r, g: last.g, b: last.b };
}

/**
 * Resolves the RGB color of a single explored tile (fg block -> bg wall -> continuous vertical atmosphere).
 */
function resolveExploredTileRgb(
  fgId: number,
  bgId: number,
  airR: number,
  airG: number,
  airB: number,
  dimFactor: number,
  out: Uint8ClampedArray,
  pxOffset: number
): void {
  let r: number;
  let g: number;
  let b: number;

  if (fgId > 0 && fgId <= MAX_BLOCK_ID) {
    const o = fgId * 3;
    r = BLOCK_RGB_LUT[o];
    g = BLOCK_RGB_LUT[o + 1];
    b = BLOCK_RGB_LUT[o + 2];
  } else if (bgId > 0 && bgId <= MAX_WALL_ID) {
    const o = bgId * 3;
    r = WALL_RGB_LUT[o];
    g = WALL_RGB_LUT[o + 1];
    b = WALL_RGB_LUT[o + 2];
  } else {
    r = airR;
    g = airG;
    b = airB;
  }

  if (dimFactor < 1) {
    out[pxOffset] = Math.round(r * dimFactor);
    out[pxOffset + 1] = Math.round(g * dimFactor);
    out[pxOffset + 2] = Math.round(b * dimFactor);
  } else {
    out[pxOffset] = r;
    out[pxOffset + 1] = g;
    out[pxOffset + 2] = b;
  }
  out[pxOffset + 3] = 255;
}

/**
 * Renders the full WorldData (1 block = 1 pixel) into an RGBA ImageData pixel buffer.
 * Unexplored tiles (fogMap === 0) stay hidden under dark Fog of War.
 * Out-of-filter layers are clearly dimmed when layerFilter !== 'all'.
 */
export function renderWorldToPixelBuffer(
  world: WorldData,
  layerFilter: MapLayerFilter,
  target?: Uint8ClampedArray,
  xBounds?: { readonly minTileX: number; readonly maxTileX: number }
): Uint8ClampedArray {
  const worldWidth = world.width;
  const height = world.height;
  const minX = xBounds ? Math.max(0, Math.min(worldWidth - 1, Math.floor(xBounds.minTileX))) : 0;
  const maxX = xBounds
    ? Math.max(minX + 1, Math.min(worldWidth, Math.floor(xBounds.maxTileX)))
    : worldWidth;
  const regionWidth = maxX - minX;
  const byteLen = regionWidth * height * 4;
  const out = target && target.length === byteLen ? target : new Uint8ClampedArray(byteLen);

  const fg = world.fgBlocks;
  const bg = world.bgWalls;
  const fog = world.fogMap;
  const bounds = world.getLayerBounds();

  const filterStartY = layerFilter === 'all' ? 0 : bounds[layerFilter].startY;
  const filterEndY = layerFilter === 'all' ? height : bounds[layerFilter].endY;

  let pxOffset = 0;
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * worldWidth;
    const dimFactor = y >= filterStartY && y < filterEndY ? 1 : 0.24;
    const airRgb = sampleAtmosphereRgb(y, height);

    for (let x = minX; x < maxX; x += 1) {
      const idx = rowOffset + x;
      const revealed = (fog[idx >>> 3] & (1 << (idx & 7))) !== 0;

      if (!revealed) {
        out[pxOffset] = FOG_R;
        out[pxOffset + 1] = FOG_G;
        out[pxOffset + 2] = FOG_B;
        out[pxOffset + 3] = 255;
      } else {
        resolveExploredTileRgb(
          fg[idx],
          bg[idx],
          airRgb.r,
          airRgb.g,
          airRgb.b,
          dimFactor,
          out,
          pxOffset
        );
      }

      pxOffset += 4;
    }
  }

  return out;
}

/**
 * Renders only a small rectangular tile region centered on the player directly into a Minimap ImageData.
 * Extremely fast (<0.3ms) and never touches full-world buffers.
 */
export function renderMinimapViewport(
  world: WorldData,
  centerTileX: number,
  centerTileY: number,
  outWidth: number,
  outHeight: number,
  tilesPerPixel: number,
  out: Uint8ClampedArray,
  xBounds?: { readonly minTileX: number; readonly maxTileX: number }
): { readonly startTileX: number; readonly startTileY: number } {
  const halfSpanX = Math.floor((outWidth * tilesPerPixel) / 2);
  const halfSpanY = Math.floor((outHeight * tilesPerPixel) / 2);
  const startTileX = Math.floor(centerTileX) - halfSpanX;
  const startTileY = Math.floor(centerTileY) - halfSpanY;

  const worldW = world.width;
  const worldH = world.height;
  const minAllowedX = xBounds ? Math.max(0, Math.floor(xBounds.minTileX)) : 0;
  const maxAllowedX = xBounds ? Math.min(worldW, Math.floor(xBounds.maxTileX)) : worldW;
  const fg = world.fgBlocks;
  const bg = world.bgWalls;
  const fog = world.fogMap;

  let pxOffset = 0;
  for (let py = 0; py < outHeight; py += 1) {
    const ty = startTileY + Math.floor(py * tilesPerPixel);
    const yValid = ty >= 0 && ty < worldH;
    const rowOffset = ty * worldW;
    const airRgb = yValid ? sampleAtmosphereRgb(ty, worldH) : { r: 6, g: 10, b: 18 };

    for (let px = 0; px < outWidth; px += 1) {
      const tx = startTileX + Math.floor(px * tilesPerPixel);
      if (!yValid || tx < minAllowedX || tx >= maxAllowedX) {
        out[pxOffset] = 6;
        out[pxOffset + 1] = 10;
        out[pxOffset + 2] = 18;
        out[pxOffset + 3] = 255;
      } else {
        const idx = rowOffset + tx;
        const revealed = (fog[idx >>> 3] & (1 << (idx & 7))) !== 0;
        if (!revealed) {
          out[pxOffset] = FOG_R;
          out[pxOffset + 1] = FOG_G;
          out[pxOffset + 2] = FOG_B;
          out[pxOffset + 3] = 255;
        } else {
          resolveExploredTileRgb(
            fg[idx],
            bg[idx],
            airRgb.r,
            airRgb.g,
            airRgb.b,
            1,
            out,
            pxOffset
          );
        }
      }
      pxOffset += 4;
    }
  }

  return { startTileX, startTileY };
}
