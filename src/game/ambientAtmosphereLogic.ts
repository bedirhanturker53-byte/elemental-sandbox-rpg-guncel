import { BLOCK_ID } from '../data/BlockRegistry';
import type { BiomeId, GraphicsQuality, WorldLayer } from '../data/types';
import { PARTICLE_POOL_CAPACITY } from './entities/particleLogic';

export const AMBIENT_PARTICLE_SOFT_CAP = 60;
export const AMBIENT_COMBAT_RESERVE = 36;

export type AmbientEffectKind =
  | 'forest_leaf'
  | 'sun_pollen'
  | 'firefly'
  | 'volcanic_ember'
  | 'volcanic_ash'
  | 'frost_crystal'
  | 'wind_streak'
  | 'storm_spark'
  | 'highland_dust'
  | 'coast_mist'
  | 'cavern_spore'
  | 'ceiling_drip'
  | 'lava_ember';

export interface AmbientSpawnInput {
  readonly biome: BiomeId;
  readonly depthLayer: WorldLayer;
  readonly isNight: boolean;
  readonly graphicsQuality: GraphicsQuality;
  readonly activeParticles: number;
  readonly particlePoolCapacity?: number;
  readonly isSheltered?: boolean;
}

export interface AmbientSpawnPlan {
  readonly shouldSpawn: boolean;
  readonly isUnderground: boolean;
  readonly maxPerTick: number;
  readonly intervalMs: number;
  readonly primaryEffect: AmbientEffectKind | null;
  readonly secondaryEffect: AmbientEffectKind | null;
  readonly secondaryChance: number;
}

const SURFACE_ONLY_EFFECTS: ReadonlySet<AmbientEffectKind> = new Set([
  'forest_leaf',
  'sun_pollen',
  'firefly',
  'frost_crystal',
  'wind_streak',
  'storm_spark',
  'highland_dust',
  'coast_mist',
]);

export function isSurfaceOnlyAmbientEffect(kind: AmbientEffectKind): boolean {
  return SURFACE_ONLY_EFFECTS.has(kind);
}

export function getAmbientSoftCap(particlePoolCapacity: number = PARTICLE_POOL_CAPACITY): number {
  const safeCap = Number.isFinite(particlePoolCapacity)
    ? Math.max(0, Math.floor(particlePoolCapacity))
    : PARTICLE_POOL_CAPACITY;
  return Math.min(AMBIENT_PARTICLE_SOFT_CAP, Math.max(0, safeCap - AMBIENT_COMBAT_RESERVE));
}

export function resolveAmbientSpawnPlan(input: AmbientSpawnInput): AmbientSpawnPlan {
  const isUnderground =
    input.depthLayer === 'underground' ||
    input.depthLayer === 'deep_caverns' ||
    input.depthLayer === 'lava_world' ||
    Boolean(input.isSheltered);

  if (input.graphicsQuality === 'performance') {
    return {
      shouldSpawn: false,
      isUnderground,
      maxPerTick: 0,
      intervalMs: 0,
      primaryEffect: null,
      secondaryEffect: null,
      secondaryChance: 0,
    };
  }

  const softCap = getAmbientSoftCap(input.particlePoolCapacity);
  if (input.activeParticles >= softCap) {
    return {
      shouldSpawn: false,
      isUnderground,
      maxPerTick: 0,
      intervalMs: 0,
      primaryEffect: null,
      secondaryEffect: null,
      secondaryChance: 0,
    };
  }

  const isBalanced = input.graphicsQuality === 'balanced';
  const baseIntervalMs = isUnderground ? 260 : 170;
  const intervalMs = isBalanced ? baseIntervalMs * 2 : baseIntervalMs;

  if (input.depthLayer === 'lava_world') {
    return {
      shouldSpawn: true,
      isUnderground: true,
      maxPerTick: !isBalanced && input.activeParticles < 32 ? 2 : 1,
      intervalMs,
      primaryEffect: 'lava_ember',
      secondaryEffect: 'volcanic_ash',
      secondaryChance: 0.35,
    };
  }

  if (isUnderground) {
    // Strict cavern isolation: NEVER surface leaves, snow, pollen, or fireflies underground
    return {
      shouldSpawn: true,
      isUnderground: true,
      maxPerTick: 1,
      intervalMs,
      primaryEffect: 'cavern_spore',
      secondaryEffect: 'ceiling_drip',
      secondaryChance: 0.34,
    };
  }

  // Open-air surface / sky biome ambient
  let primaryEffect: AmbientEffectKind = 'forest_leaf';
  let secondaryEffect: AmbientEffectKind | null = 'sun_pollen';
  let secondaryChance = 0.4;

  switch (input.biome) {
    case 'starter_forest':
      if (input.isNight) {
        primaryEffect = 'firefly';
        secondaryEffect = null;
        secondaryChance = 0;
      } else {
        primaryEffect = 'forest_leaf';
        secondaryEffect = 'sun_pollen';
        secondaryChance = 0.42;
      }
      break;
    case 'water_coast':
      if (input.isNight) {
        primaryEffect = 'firefly';
        secondaryEffect = 'coast_mist';
        secondaryChance = 0.35;
      } else {
        primaryEffect = 'coast_mist';
        secondaryEffect = 'sun_pollen';
        secondaryChance = 0.25;
      }
      break;
    case 'fire_volcanic':
      primaryEffect = 'volcanic_ember';
      secondaryEffect = 'volcanic_ash';
      secondaryChance = 0.38;
      break;
    case 'frost_glacier':
      primaryEffect = 'frost_crystal';
      secondaryEffect = null;
      secondaryChance = 0;
      break;
    case 'storm_peaks':
      primaryEffect = 'wind_streak';
      secondaryEffect = 'storm_spark';
      secondaryChance = 0.28;
      break;
    case 'air_sky':
      primaryEffect = 'wind_streak';
      secondaryEffect = 'sun_pollen';
      secondaryChance = 0.22;
      break;
    case 'earth_highlands':
      primaryEffect = 'highland_dust';
      secondaryEffect = 'sun_pollen';
      secondaryChance = 0.25;
      break;
  }

  const richEffect = primaryEffect === 'firefly' || primaryEffect === 'volcanic_ember';
  const maxPerTick = !isBalanced && richEffect && input.activeParticles < 32 ? 2 : 1;

  return {
    shouldSpawn: true,
    isUnderground: false,
    maxPerTick,
    intervalMs,
    primaryEffect,
    secondaryEffect,
    secondaryChance,
  };
}

export function shouldEmitLightSourceEmbers(params: {
  readonly graphicsQuality: GraphicsQuality;
  readonly activeParticles: number;
  readonly particlePoolCapacity?: number;
}): boolean {
  if (params.graphicsQuality === 'performance') {
    return false;
  }
  return params.activeParticles < getAmbientSoftCap(params.particlePoolCapacity);
}

export function isEmberLightBlockId(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TORCH ||
    blockId === BLOCK_ID.CAMPFIRE ||
    blockId === BLOCK_ID.FURNACE ||
    blockId === BLOCK_ID.ADVANCED_FURNACE ||
    blockId === BLOCK_ID.ELEMENTAL_FORGE ||
    blockId === BLOCK_ID.ANCIENT_FORGE
  );
}
