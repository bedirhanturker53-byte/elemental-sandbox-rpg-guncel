import type { WorldPlayableBounds, WorldSize } from '../data/types';

export interface ActiveWorldBounds {
  readonly minTileX: number;
  readonly maxTileX: number;
  readonly widthTiles: number;
  readonly isLocked: boolean;
}

export interface V8WorldSpec {
  readonly width: number;
  readonly height: number;
  readonly innerMinX: number;
  readonly innerMaxX: number;
}

export const WORLD_V8_SPECS: Readonly<Record<WorldSize, V8WorldSpec>> = {
  small: { width: 1600, height: 300, innerMinX: 400, innerMaxX: 1200 },
  medium: { width: 2400, height: 500, innerMinX: 600, innerMaxX: 1800 },
  large: { width: 3200, height: 650, innerMinX: 800, innerMaxX: 2400 },
};

export const OUTER_REALM_BARRIER_NOTICE =
  'Kadim Sınır Kalkanı yolu kapatıyor — Toprak Muhafızı yenildiğinde Dış Diyarlar açılır!';

export const OUTER_REALMS_UNLOCKED_NOTICE =
  'KADİM SINIR KALKANLARI PARÇALANDI! Astral Hiçlik Yarığı ve Kızıl Güneş Harabeleri artık erişilebilir!';

const BOSS_PROGRESSION_RANKS: Readonly<Record<string, number>> = {
  ancient_root_guardian: 1,
  air_guardian: 2,
  water_guardian: 3,
  fire_guardian: 4,
  earth_guardian: 5,
  frost_lord: 6,
  storm_titan: 7,
  echo_air_warden: 8,
  echo_water_warden: 9,
  echo_fire_warden: 10,
  echo_earth_warden: 11,
  lord_of_ancient_balance: 12,
  void_eye_devourer: 13,
  crimson_pharaoh: 14,
  abyss_sovereign: 15,
};

export function getV8WorldSpec(size: WorldSize): V8WorldSpec {
  return WORLD_V8_SPECS[size];
}

export function getBossProgressionRank(bossId: string): number {
  return BOSS_PROGRESSION_RANKS[bossId] ?? 0;
}

/**
 * 5th boss (Toprak Muhafızı — earth_guardian) or any higher-rank boss unlocks
 * the Left & Right Ancient Boundary Barriers if they are still locked.
 */
export function shouldUnlockOuterRealms(bossId: string): boolean {
  return getBossProgressionRank(bossId) >= 5;
}

export function normalizeWorldPlayableBounds(
  worldWidth: number,
  bounds?: Partial<WorldPlayableBounds> | null,
): WorldPlayableBounds {
  const safeWidth = Math.max(16, Math.floor(worldWidth));
  if (
    !bounds ||
    typeof bounds.innerMinX !== 'number' ||
    typeof bounds.innerMaxX !== 'number' ||
    !Number.isFinite(bounds.innerMinX) ||
    !Number.isFinite(bounds.innerMaxX)
  ) {
    return { innerMinX: 0, innerMaxX: safeWidth };
  }
  const innerMinX = Math.max(0, Math.min(safeWidth - 16, Math.floor(bounds.innerMinX)));
  const innerMaxX = Math.max(innerMinX + 16, Math.min(safeWidth, Math.floor(bounds.innerMaxX)));
  return { innerMinX, innerMaxX };
}

export function getActiveWorldBounds(
  worldWidth: number,
  innerMinX: number,
  innerMaxX: number,
  outerRealmsUnlocked: boolean,
): ActiveWorldBounds {
  const safeWidth = Math.max(16, Math.floor(worldWidth));
  const normalized = normalizeWorldPlayableBounds(safeWidth, { innerMinX, innerMaxX });
  const hasOuterWings = normalized.innerMinX > 0 || normalized.innerMaxX < safeWidth;

  if (outerRealmsUnlocked || !hasOuterWings) {
    return {
      minTileX: 0,
      maxTileX: safeWidth,
      widthTiles: safeWidth,
      isLocked: false,
    };
  }

  return {
    minTileX: normalized.innerMinX,
    maxTileX: normalized.innerMaxX,
    widthTiles: normalized.innerMaxX - normalized.innerMinX,
    isLocked: true,
  };
}

export function isTileWithinActiveBounds(tileX: number, bounds: ActiveWorldBounds): boolean {
  return tileX >= bounds.minTileX && tileX < bounds.maxTileX;
}

export function clampTileXToActiveBounds(tileX: number, bounds: ActiveWorldBounds): number {
  if (tileX < bounds.minTileX) {
    return bounds.minTileX;
  }
  if (tileX >= bounds.maxTileX) {
    return bounds.maxTileX - 1;
  }
  return tileX;
}

/**
 * Legacy saves (v0.3.3 – v4.1.0 / worldGenVersion <= 7) have no outer wings,
 * so they default to outerRealmsUnlocked = true and full [0, worldWidth] bounds.
 * New WorldGenerator v8 worlds default to locked inner bounds until Boss #5 falls.
 */
export function resolveDefaultOuterRealmsState(
  worldGenVersion: number,
  worldWidth: number,
  size?: WorldSize,
): { outerRealmsUnlocked: boolean; worldPlayableBounds: WorldPlayableBounds } {
  const safeWidth = Math.max(16, Math.floor(worldWidth));
  if (worldGenVersion >= 8) {
    const spec = size ? WORLD_V8_SPECS[size] : null;
    if (spec && spec.width === safeWidth) {
      return {
        outerRealmsUnlocked: false,
        worldPlayableBounds: {
          innerMinX: spec.innerMinX,
          innerMaxX: spec.innerMaxX,
        },
      };
    }
    const quarter = Math.floor(safeWidth / 4);
    return {
      outerRealmsUnlocked: false,
      worldPlayableBounds: {
        innerMinX: quarter,
        innerMaxX: safeWidth - quarter,
      },
    };
  }
  return {
    outerRealmsUnlocked: true,
    worldPlayableBounds: {
      innerMinX: 0,
      innerMaxX: safeWidth,
    },
  };
}
