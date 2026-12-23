import { isBlockSolid } from '../data/BlockRegistry';
import type {
  CompassTarget,
  MapPinCategory,
  WaystoneData,
} from '../data/types';
import type { WorldData } from '../world/WorldData';

export const DEFAULT_FOG_REVEAL_RADIUS = 15;
export const BIOME_DISCOVERY_XP = 25;
export const WAYSTONE_COLOR_HEX = '#38bdf8';

export interface MapPinCategoryMeta {
  readonly id: MapPinCategory;
  readonly label: string;
  readonly colorHex: string;
  readonly shortCode: string;
}

export const MAP_PIN_CATEGORIES: readonly MapPinCategoryMeta[] = Object.freeze([
  Object.freeze({ id: 'danger', label: 'Tehlike', colorHex: '#ef4444', shortCode: '!' }),
  Object.freeze({ id: 'resource', label: 'Kaynak', colorHex: '#f59e0b', shortCode: 'K' }),
  Object.freeze({ id: 'water', label: 'Su', colorHex: '#38bdf8', shortCode: 'S' }),
  Object.freeze({ id: 'settlement', label: 'Yerleşim', colorHex: '#22c55e', shortCode: 'Y' }),
  Object.freeze({ id: 'structure', label: 'Özel Yapı', colorHex: '#a855f7', shortCode: 'Ö' }),
  Object.freeze({ id: 'boss', label: 'Boss', colorHex: '#f97316', shortCode: 'B' }),
  Object.freeze({ id: 'personal', label: 'Kişisel Not', colorHex: '#e2e8f0', shortCode: 'N' }),
]);

const PIN_CATEGORY_BY_ID: ReadonlyMap<MapPinCategory, MapPinCategoryMeta> = new Map(
  MAP_PIN_CATEGORIES.map((meta) => [meta.id, meta])
);

export function getMapPinCategoryMeta(category: MapPinCategory): MapPinCategoryMeta {
  return PIN_CATEGORY_BY_ID.get(category) ?? MAP_PIN_CATEGORIES[6];
}

export type CompassArrow = '↑' | '↗' | '→' | '↘' | '↓' | '↙' | '←' | '↖';

export interface CompassInfo {
  readonly distanceTiles: number;
  readonly angleRad: number;
  readonly arrow: CompassArrow;
  readonly cardinalLabel: string;
}

export interface FastTravelCheckResult {
  readonly ok: boolean;
  readonly reason?: 'boss_active' | 'player_dead' | 'invalid_waystone';
  readonly message?: string;
}

const POPCOUNT_LUT: Uint8Array = (() => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    let v = i;
    let count = 0;
    while (v !== 0) {
      count += v & 1;
      v >>>= 1;
    }
    lut[i] = count;
  }
  return lut;
})();

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_DECODE_LUT: Int16Array = (() => {
  const lut = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_CHARS.length; i += 1) {
    lut[BASE64_CHARS.charCodeAt(i)] = i;
  }
  return lut;
})();

function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_CHARS[(triplet >>> 18) & 0x3f],
      BASE64_CHARS[(triplet >>> 12) & 0x3f],
      has1 ? BASE64_CHARS[(triplet >>> 6) & 0x3f] : '=',
      has2 ? BASE64_CHARS[triplet & 0x3f] : '='
    );
  }
  return parts.join('');
}

function base64ToBytes(encoded: string): Uint8Array | null {
  if (encoded.length === 0) {
    return new Uint8Array(0);
  }
  if (encoded.length % 4 !== 0) {
    return null;
  }

  let padding = 0;
  if (encoded.endsWith('==')) {
    padding = 2;
  } else if (encoded.endsWith('=')) {
    padding = 1;
  }

  const outLen = (encoded.length / 4) * 3 - padding;
  if (outLen < 0) {
    return null;
  }

  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < encoded.length; i += 4) {
    const c0 = encoded.charCodeAt(i);
    const c1 = encoded.charCodeAt(i + 1);
    const c2 = encoded.charCodeAt(i + 2);
    const c3 = encoded.charCodeAt(i + 3);

    const v0 = c0 < 128 ? BASE64_DECODE_LUT[c0] : -1;
    const v1 = c1 < 128 ? BASE64_DECODE_LUT[c1] : -1;
    const isPad2 = c2 === 61; // '='
    const isPad3 = c3 === 61; // '='
    const v2 = isPad2 ? 0 : c2 < 128 ? BASE64_DECODE_LUT[c2] : -1;
    const v3 = isPad3 ? 0 : c3 < 128 ? BASE64_DECODE_LUT[c3] : -1;

    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      return null;
    }
    if (isPad2 && !isPad3) {
      return null;
    }
    if ((isPad2 || isPad3) && i + 4 < encoded.length) {
      return null;
    }

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < outLen) {
      out[outIdx] = (triplet >>> 16) & 0xff;
      outIdx += 1;
    }
    if (!isPad2 && outIdx < outLen) {
      out[outIdx] = (triplet >>> 8) & 0xff;
      outIdx += 1;
    }
    if (!isPad3 && outIdx < outLen) {
      out[outIdx] = triplet & 0xff;
      outIdx += 1;
    }
  }

  return out;
}

const FOG_RLE_PREFIX = 'rle1:';

/**
 * Reveals a circular fog-of-war area directly on WorldData.fogMap (bit-packed).
 * Returns the exact number of newly revealed tiles.
 */
export function revealFogCircle(
  world: WorldData,
  centerTileX: number,
  centerTileY: number,
  radius: number = DEFAULT_FOG_REVEAL_RADIUS
): number {
  const safeRadius = Math.max(0, Math.floor(radius));
  const cx = Math.floor(centerTileX);
  const cy = Math.floor(centerTileY);

  const minX = Math.max(0, cx - safeRadius);
  const maxX = Math.min(world.width - 1, cx + safeRadius);
  const minY = Math.max(0, cy - safeRadius);
  const maxY = Math.min(world.height - 1, cy + safeRadius);

  if (minX > maxX || minY > maxY) {
    return 0;
  }

  const rSq = safeRadius * safeRadius;
  const fog = world.fogMap;
  const width = world.width;
  let newlyRevealed = 0;

  for (let y = minY; y <= maxY; y += 1) {
    const dy = y - cy;
    const dySq = dy * dy;
    const rowOffset = y * width;

    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - cx;
      if (dx * dx + dySq > rSq) {
        continue;
      }
      const idx = rowOffset + x;
      const byteIdx = idx >>> 3;
      const bitMask = 1 << (idx & 7);
      if ((fog[byteIdx] & bitMask) === 0) {
        fog[byteIdx] |= bitMask;
        newlyRevealed += 1;
      }
    }
  }

  return newlyRevealed;
}

/**
 * Reveals every tile in the world (used by DevTools). Leaves unused padding bits zeroed.
 */
export function revealAllFog(world: WorldData): number {
  const totalTiles = world.tileCount;
  const fullBytes = totalTiles >>> 3;
  const remainingBits = totalTiles & 7;
  const fog = world.fogMap;
  let newlyRevealed = 0;

  for (let i = 0; i < fullBytes; i += 1) {
    const current = fog[i];
    if (current !== 0xff) {
      newlyRevealed += 8 - POPCOUNT_LUT[current];
      fog[i] = 0xff;
    }
  }

  if (remainingBits > 0 && fullBytes < fog.length) {
    const mask = (1 << remainingBits) - 1;
    const current = fog[fullBytes] & mask;
    if (current !== mask) {
      newlyRevealed += remainingBits - POPCOUNT_LUT[current];
      fog[fullBytes] = mask;
    }
  }

  return newlyRevealed;
}

/**
 * Resets all fog-of-war bits back to unexplored (0).
 */
export function resetAllFog(world: WorldData): void {
  world.fogMap.fill(0);
}

/**
 * Compact, lossless RLE + Base64 encoder for bit-packed fogMap Uint8Array.
 * Format: 'rle1:' + Base64([valueByte, countLo, countHi] * N) where count is 1..65535.
 */
export function encodeFogMap(fogMap: Uint8Array): string {
  const len = fogMap.length;
  if (len === 0) {
    return FOG_RLE_PREFIX;
  }

  const runs: number[] = [];
  let i = 0;
  while (i < len) {
    const val = fogMap[i];
    let runLen = 1;
    while (i + runLen < len && fogMap[i + runLen] === val && runLen < 0xffff) {
      runLen += 1;
    }
    runs.push(val, runLen & 0xff, (runLen >>> 8) & 0xff);
    i += runLen;
  }

  return `${FOG_RLE_PREFIX}${bytesToBase64(new Uint8Array(runs))}`;
}

/**
 * Fault-tolerant decoder for encodeFogMap().
 * If input is malformed, truncated, or corrupted, returns a clean zeroed Uint8Array(expectedByteLength).
 */
export function decodeFogMap(encoded: string, expectedByteLength: number): Uint8Array {
  const safeLen = Math.max(0, Math.floor(expectedByteLength));
  const out = new Uint8Array(safeLen);

  if (typeof encoded !== 'string' || !encoded.startsWith(FOG_RLE_PREFIX) || safeLen === 0) {
    return out;
  }

  const payload = encoded.slice(FOG_RLE_PREFIX.length);
  if (payload.length === 0) {
    return out;
  }

  const raw = base64ToBytes(payload);
  if (!raw || raw.length % 3 !== 0) {
    return out;
  }

  let cursor = 0;
  for (let i = 0; i < raw.length; i += 3) {
    const val = raw[i];
    const count = raw[i + 1] | (raw[i + 2] << 8);
    if (count <= 0 || cursor + count > safeLen) {
      return new Uint8Array(safeLen);
    }
    if (val !== 0) {
      out.fill(val, cursor, cursor + count);
    }
    cursor += count;
  }

  return out;
}

/**
 * Computes explored world percentage (0..100, 1 decimal place) from bit-packed WorldData.fogMap.
 */
export function computeExploredPercent(world: WorldData): number {
  const totalTiles = world.tileCount;
  if (totalTiles <= 0) {
    return 0;
  }

  const fullBytes = totalTiles >>> 3;
  const remainingBits = totalTiles & 7;
  const fog = world.fogMap;
  let revealed = 0;

  for (let i = 0; i < fullBytes; i += 1) {
    const byte = fog[i];
    if (byte !== 0) {
      revealed += POPCOUNT_LUT[byte];
    }
  }

  if (remainingBits > 0 && fullBytes < fog.length) {
    const mask = (1 << remainingBits) - 1;
    revealed += POPCOUNT_LUT[fog[fullBytes] & mask];
  }

  const pct = (revealed / totalTiles) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
}

const COMPASS_SECTORS: readonly { readonly arrow: CompassArrow; readonly label: string }[] =
  Object.freeze([
    { arrow: '→', label: 'Doğu' },
    { arrow: '↘', label: 'Güneydoğu' },
    { arrow: '↓', label: 'Güney' },
    { arrow: '↙', label: 'Güneybatı' },
    { arrow: '←', label: 'Batı' },
    { arrow: '↖', label: 'Kuzeybatı' },
    { arrow: '↑', label: 'Kuzey' },
    { arrow: '↗', label: 'Kuzeydoğu' },
  ]);

/**
 * Computes straight-line distance in tiles, angle in radians, and 8-direction arrow toward target.
 */
export function computeCompassInfo(
  playerTileX: number,
  playerTileY: number,
  target: Pick<CompassTarget, 'tileX' | 'tileY'>
): CompassInfo {
  const dx = target.tileX - playerTileX;
  const dy = target.tileY - playerTileY;
  const distanceTiles = Math.round(Math.hypot(dx, dy));

  if (dx === 0 && dy === 0) {
    return {
      distanceTiles: 0,
      angleRad: 0,
      arrow: '↑',
      cardinalLabel: 'Burada',
    };
  }

  const angleRad = Math.atan2(dy, dx);
  // Shift by +2π and +π/8 so each 45° sector centers cleanly on its direction
  const normalized = ((angleRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const sectorIdx = Math.floor((normalized + Math.PI / 8) / (Math.PI / 4)) % 8;
  const sector = COMPASS_SECTORS[sectorIdx];

  return {
    distanceTiles,
    angleRad,
    arrow: sector.arrow,
    cardinalLabel: sector.label,
  };
}

/**
 * Validates whether the player can fast-travel to a Waystone.
 * Fast travel is strictly disabled during active boss fights or while dead.
 */
export function canFastTravel(
  isBossActive: boolean,
  playerAlive: boolean,
  targetWaystone: WaystoneData | null | undefined
): FastTravelCheckResult {
  if (isBossActive) {
    return {
      ok: false,
      reason: 'boss_active',
      message: 'Boss savaşı sırasında hızlı seyahat kullanılamaz!',
    };
  }
  if (!playerAlive) {
    return {
      ok: false,
      reason: 'player_dead',
      message: 'Ölüyken hızlı seyahat kullanılamaz!',
    };
  }
  if (!targetWaystone) {
    return {
      ok: false,
      reason: 'invalid_waystone',
      message: 'Geçerli bir Kadim Yol Taşı bulunamadı.',
    };
  }
  return { ok: true };
}

/**
 * Finds a safe, non-solid 2-tile-tall standing coordinate directly at or just above a Waystone.
 */
export function findWaystoneLandingTile(
  world: WorldData,
  waystone: Pick<WaystoneData, 'tileX' | 'tileY'>
): { readonly x: number; readonly y: number } {
  const tx = Math.max(1, Math.min(world.width - 2, Math.floor(waystone.tileX)));
  const baseY = Math.max(2, Math.min(world.height - 2, Math.floor(waystone.tileY)));

  for (let offset = 0; offset <= 6; offset += 1) {
    const candidateY = Math.max(2, baseY - offset);
    const feetSolid = isBlockSolid(world.getFg(tx, candidateY));
    const headSolid = isBlockSolid(world.getFg(tx, candidateY - 1));
    if (!feetSolid && !headSolid) {
      return { x: tx, y: candidateY };
    }
  }

  return { x: tx, y: baseY };
}
