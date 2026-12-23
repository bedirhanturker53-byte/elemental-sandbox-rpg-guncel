import type { MountId, PetId } from '../data/types';
import { MOUNT_PROFILES } from '../systems/companionMountLogic';

export type CompanionAnimFrame4 = 0 | 1 | 2 | 3;

export const PET_SPRITE_WIDTH = 20;
export const PET_SPRITE_HEIGHT = 20;
export const MOUNT_SPRITE_WIDTH = 48;
export const MOUNT_SPRITE_HEIGHT = 36;

export interface CompanionPalette {
  readonly outline: string;
  readonly shadow: string;
  readonly base: string;
  readonly highlight: string;
  readonly accent: string;
  readonly eye: string;
}

export interface PetVisualProfile {
  readonly id: PetId;
  readonly width: number;
  readonly height: number;
  readonly palette: CompanionPalette;
  readonly secondaryAccent: string;
}

export interface MountVisualProfile {
  readonly id: MountId;
  readonly width: number;
  readonly height: number;
  readonly saddleOffsetX: number;
  readonly saddleOffsetY: number;
  readonly palette: CompanionPalette;
  readonly saddleColor: string;
  readonly saddleTrim: string;
}

export const PET_VISUAL_PROFILES: Readonly<Record<PetId, PetVisualProfile>> = Object.freeze({
  pet_ember_wisp: Object.freeze({
    id: 'pet_ember_wisp',
    width: PET_SPRITE_WIDTH,
    height: PET_SPRITE_HEIGHT,
    palette: Object.freeze({
      outline: '#451a03',
      shadow: '#b45309',
      base: '#f97316',
      highlight: '#fdba74',
      accent: '#fef08a',
      eye: '#fffbeb',
    }),
    secondaryAccent: '#ef4444',
  }),
  pet_frost_sprite: Object.freeze({
    id: 'pet_frost_sprite',
    width: PET_SPRITE_WIDTH,
    height: PET_SPRITE_HEIGHT,
    palette: Object.freeze({
      outline: '#0c2d48',
      shadow: '#0284c7',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#e0f2fe',
      eye: '#ffffff',
    }),
    secondaryAccent: '#818cf8',
  }),
  pet_forest_owl: Object.freeze({
    id: 'pet_forest_owl',
    width: PET_SPRITE_WIDTH,
    height: PET_SPRITE_HEIGHT,
    palette: Object.freeze({
      outline: '#271c15',
      shadow: '#6b4423',
      base: '#9c6644',
      highlight: '#d4a373',
      accent: '#fef3c7',
      eye: '#facc15',
    }),
    secondaryAccent: '#4ade80',
  }),
  pet_crystal_beetle: Object.freeze({
    id: 'pet_crystal_beetle',
    width: PET_SPRITE_WIDTH,
    height: PET_SPRITE_HEIGHT,
    palette: Object.freeze({
      outline: '#2e1065',
      shadow: '#6d28d9',
      base: '#a855f7',
      highlight: '#d8b4fe',
      accent: '#67e8f9',
      eye: '#fef08a',
    }),
    secondaryAccent: '#f0abfc',
  }),
  pet_ancient_lantern: Object.freeze({
    id: 'pet_ancient_lantern',
    width: PET_SPRITE_WIDTH,
    height: PET_SPRITE_HEIGHT,
    palette: Object.freeze({
      outline: '#3b240b',
      shadow: '#92400e',
      base: '#d97706',
      highlight: '#fbbf24',
      accent: '#fef9c3',
      eye: '#ffffff',
    }),
    secondaryAccent: '#38bdf8',
  }),
});

export const MOUNT_VISUAL_PROFILES: Readonly<Record<MountId, MountVisualProfile>> = Object.freeze({
  mount_forest_stag: Object.freeze({
    id: 'mount_forest_stag',
    width: MOUNT_SPRITE_WIDTH,
    height: MOUNT_SPRITE_HEIGHT,
    saddleOffsetX: MOUNT_PROFILES.mount_forest_stag.saddleOffsetX,
    saddleOffsetY: MOUNT_PROFILES.mount_forest_stag.saddleOffsetY,
    palette: Object.freeze({
      outline: '#271a12',
      shadow: '#6c4228',
      base: '#a16239',
      highlight: '#d4a06a',
      accent: '#fef3c7',
      eye: '#4ade80',
    }),
    saddleColor: '#166534',
    saddleTrim: '#facc15',
  }),
  mount_ember_hound: Object.freeze({
    id: 'mount_ember_hound',
    width: MOUNT_SPRITE_WIDTH,
    height: MOUNT_SPRITE_HEIGHT,
    saddleOffsetX: MOUNT_PROFILES.mount_ember_hound.saddleOffsetX,
    saddleOffsetY: MOUNT_PROFILES.mount_ember_hound.saddleOffsetY,
    palette: Object.freeze({
      outline: '#261414',
      shadow: '#522222',
      base: '#7f2d2d',
      highlight: '#c2410c',
      accent: '#fb923c',
      eye: '#fef08a',
    }),
    saddleColor: '#3f3f46',
    saddleTrim: '#f97316',
  }),
  mount_frost_wolf: Object.freeze({
    id: 'mount_frost_wolf',
    width: MOUNT_SPRITE_WIDTH,
    height: MOUNT_SPRITE_HEIGHT,
    saddleOffsetX: MOUNT_PROFILES.mount_frost_wolf.saddleOffsetX,
    saddleOffsetY: MOUNT_PROFILES.mount_frost_wolf.saddleOffsetY,
    palette: Object.freeze({
      outline: '#16283d',
      shadow: '#475569',
      base: '#94a3b8',
      highlight: '#e2e8f0',
      accent: '#7dd3fc',
      eye: '#38bdf8',
    }),
    saddleColor: '#1e3a8a',
    saddleTrim: '#bae6fd',
  }),
  mount_cloud_glider: Object.freeze({
    id: 'mount_cloud_glider',
    width: MOUNT_SPRITE_WIDTH,
    height: MOUNT_SPRITE_HEIGHT,
    saddleOffsetX: MOUNT_PROFILES.mount_cloud_glider.saddleOffsetX,
    saddleOffsetY: MOUNT_PROFILES.mount_cloud_glider.saddleOffsetY,
    palette: Object.freeze({
      outline: '#1e3a5f',
      shadow: '#60a5fa',
      base: '#bae6fd',
      highlight: '#f0f9ff',
      accent: '#fde047',
      eye: '#38bdf8',
    }),
    saddleColor: '#312e81',
    saddleTrim: '#fbbf24',
  }),
});

export function getPetFrameTextureKey(petId: PetId, frame: CompanionAnimFrame4): string {
  return `companion_${petId}_f${frame}`;
}

export function getMountFrameTextureKey(mountId: MountId, frame: CompanionAnimFrame4): string {
  return `companion_${mountId}_f${frame}`;
}

export function resolvePetVisualProfile(petId: PetId): PetVisualProfile {
  return PET_VISUAL_PROFILES[petId];
}

export function resolveMountVisualProfile(mountId: MountId): MountVisualProfile {
  return MOUNT_VISUAL_PROFILES[mountId];
}
