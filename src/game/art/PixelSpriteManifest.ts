/**
 * v5.1.0 Real CC0 / Free 16-Bit Pixel-Art Sprite Sheet Manifest,
 * Automatic Foot-Pivot & Visual-Bounds Scaling Math, and Enemy/Boss Mappings.
 * Pure TypeScript (zero Phaser/DOM runtime imports) — 100% unit-testable via node:test.
 */

export const PIXEL_SPRITE_BASE_URL = '/sprites/hazir_sprites';

export type PixelSpriteFamilyId =
  | 'hero'
  | 'king'
  | 'wiz1'
  | 'wiz2'
  | 'slime'
  | 'eye'
  | 'bat'
  | 'skel'
  | 'goblin'
  | 'mush'
  | 'rat'
  | 'boar'
  | 'bee';

export type PixelSpriteAction =
  | 'idle'
  | 'move'
  | 'jump'
  | 'fall'
  | 'attack1'
  | 'attack2'
  | 'hit'
  | 'death';

export interface PixelBgImageSpec {
  readonly key: string;
  readonly filename: string;
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

export interface PixelSpriteSheetEntry {
  readonly family: PixelSpriteFamilyId;
  readonly action: PixelSpriteAction;
  readonly textureKey: string;
  readonly animKey: string;
  readonly filename: string;
  readonly url: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameCount: number;
  readonly frameRate: number;
  readonly repeat: number;
}

export interface PixelSpriteFamilySpec {
  readonly id: PixelSpriteFamilyId;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly isFlying: boolean;
  /** True if the raw PNG frames face LEFT by default (e.g. Legacy-Fantasy Boar / Bee). */
  readonly defaultFacesLeft: boolean;
  /** Action whose frame 0 is scanned once on an offscreen canvas for exact visible bounds. */
  readonly referenceAction: PixelSpriteAction;
  readonly sheets: Readonly<Partial<Record<PixelSpriteAction, PixelSpriteSheetEntry>>>;
}

export interface SpriteVisualBounds {
  readonly leftX: number;
  readonly rightX: number;
  readonly topY: number;
  readonly bottomY: number;
  readonly visibleWidth: number;
  readonly visibleHeight: number;
  readonly originX: number;
  readonly originY: number;
  readonly hasOpaquePixels: boolean;
}

export interface ComputedSpritePlacement {
  readonly bounds: SpriteVisualBounds;
  readonly originX: number;
  readonly originY: number;
  readonly scale: number;
  readonly targetVisualHeight: number;
}

export interface EnemyPixelSpriteConfig {
  readonly family: PixelSpriteFamilyId;
  readonly targetVisualHeight: number;
  readonly tintHex?: number;
}

export interface BossPixelSpriteConfig {
  readonly bossId: string;
  readonly family: PixelSpriteFamilyId;
  readonly targetVisualHeight: number;
  readonly baseTintHex?: number;
  readonly phase2TintHex?: number;
  readonly auraColorHex: number;
  readonly auraSecondaryHex: number;
  readonly particleStyle: 'ember' | 'solar' | 'frost' | 'void' | 'slime' | 'leaf';
  readonly showGoldCrown?: boolean;
}

export const PIXEL_BG_KEYS = Object.freeze({
  FOREST_SKY: 'px_bg_forest_sky',
  FOREST_TREES: 'px_bg_forest_trees',
} as const);

export const PIXEL_BG_IMAGES: readonly PixelBgImageSpec[] = Object.freeze([
  Object.freeze({
    key: PIXEL_BG_KEYS.FOREST_SKY,
    filename: 'bg_forest_sky.png',
    url: `${PIXEL_SPRITE_BASE_URL}/bg_forest_sky.png`,
    width: 480,
    height: 272,
  }),
  Object.freeze({
    key: PIXEL_BG_KEYS.FOREST_TREES,
    filename: 'bg_forest_trees.png',
    url: `${PIXEL_SPRITE_BASE_URL}/bg_forest_trees.png`,
    width: 896,
    height: 256,
  }),
]);

function makeSheet(
  family: PixelSpriteFamilyId,
  action: PixelSpriteAction,
  filename: string,
  frameWidth: number,
  frameHeight: number,
  frameCount: number,
  frameRate: number,
  repeat: number
): PixelSpriteSheetEntry {
  const textureKey = `px_${family}_${action}`;
  const animKey = `px_anim_${family}_${action}`;
  return Object.freeze({
    family,
    action,
    textureKey,
    animKey,
    filename,
    url: `${PIXEL_SPRITE_BASE_URL}/${filename}`,
    frameWidth,
    frameHeight,
    frameCount,
    frameRate,
    repeat,
  });
}

export const PIXEL_SPRITE_FAMILIES: Readonly<Record<PixelSpriteFamilyId, PixelSpriteFamilySpec>> =
  Object.freeze({
    hero: Object.freeze({
      id: 'hero',
      frameWidth: 180,
      frameHeight: 180,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('hero', 'idle', 'hero_idle.png', 180, 180, 11, 10, -1),
        move: makeSheet('hero', 'move', 'hero_run.png', 180, 180, 8, 12, -1),
        jump: makeSheet('hero', 'jump', 'hero_jump.png', 180, 180, 3, 10, 0),
        fall: makeSheet('hero', 'fall', 'hero_fall.png', 180, 180, 3, 10, -1),
        attack1: makeSheet('hero', 'attack1', 'hero_attack1.png', 180, 180, 7, 16, 0),
        attack2: makeSheet('hero', 'attack2', 'hero_attack2.png', 180, 180, 7, 16, 0),
        hit: makeSheet('hero', 'hit', 'hero_hit.png', 180, 180, 4, 12, 0),
        death: makeSheet('hero', 'death', 'hero_death.png', 180, 180, 11, 10, 0),
      }),
    }),

    king: Object.freeze({
      id: 'king',
      frameWidth: 155,
      frameHeight: 155,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('king', 'idle', 'king_idle.png', 155, 155, 6, 9, -1),
        move: makeSheet('king', 'move', 'king_run.png', 155, 155, 8, 11, -1),
        attack1: makeSheet('king', 'attack1', 'king_attack1.png', 155, 155, 6, 13, 0),
        attack2: makeSheet('king', 'attack2', 'king_attack2.png', 155, 155, 6, 13, 0),
        hit: makeSheet('king', 'hit', 'king_hit.png', 155, 155, 4, 12, 0),
        death: makeSheet('king', 'death', 'king_death.png', 155, 155, 11, 10, 0),
      }),
    }),

    wiz1: Object.freeze({
      id: 'wiz1',
      frameWidth: 150,
      frameHeight: 150,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('wiz1', 'idle', 'wiz1_idle.png', 150, 150, 8, 10, -1),
        move: makeSheet('wiz1', 'move', 'wiz1_move.png', 150, 150, 8, 11, -1),
        attack1: makeSheet('wiz1', 'attack1', 'wiz1_attack.png', 150, 150, 8, 13, 0),
        hit: makeSheet('wiz1', 'hit', 'wiz1_hit.png', 150, 150, 4, 12, 0),
        death: makeSheet('wiz1', 'death', 'wiz1_death.png', 150, 150, 5, 9, 0),
      }),
    }),

    wiz2: Object.freeze({
      id: 'wiz2',
      frameWidth: 250,
      frameHeight: 250,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('wiz2', 'idle', 'wiz2_idle.png', 250, 250, 8, 10, -1),
        move: makeSheet('wiz2', 'move', 'wiz2_run.png', 250, 250, 8, 11, -1),
        attack1: makeSheet('wiz2', 'attack1', 'wiz2_attack1.png', 250, 250, 8, 14, 0),
        attack2: makeSheet('wiz2', 'attack2', 'wiz2_attack2.png', 250, 250, 8, 14, 0),
        hit: makeSheet('wiz2', 'hit', 'wiz2_hit.png', 250, 250, 3, 12, 0),
        death: makeSheet('wiz2', 'death', 'wiz2_death.png', 250, 250, 7, 10, 0),
      }),
    }),

    slime: Object.freeze({
      id: 'slime',
      frameWidth: 156,
      frameHeight: 156,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('slime', 'idle', 'slime_idle.png', 156, 156, 14, 10, -1),
        move: makeSheet('slime', 'move', 'slime_walk.png', 156, 156, 6, 10, -1),
        attack1: makeSheet('slime', 'attack1', 'slime_attack.png', 156, 156, 19, 15, 0),
        hit: makeSheet('slime', 'hit', 'slime_hit.png', 156, 156, 3, 12, 0),
        death: makeSheet('slime', 'death', 'slime_death.png', 156, 156, 11, 11, 0),
      }),
    }),

    eye: Object.freeze({
      id: 'eye',
      frameWidth: 150,
      frameHeight: 150,
      isFlying: true,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('eye', 'idle', 'eye_fly.png', 150, 150, 8, 11, -1),
        attack1: makeSheet('eye', 'attack1', 'eye_attack.png', 150, 150, 8, 14, 0),
        hit: makeSheet('eye', 'hit', 'eye_hit.png', 150, 150, 4, 12, 0),
        death: makeSheet('eye', 'death', 'eye_death.png', 150, 150, 4, 10, 0),
      }),
    }),

    bat: Object.freeze({
      id: 'bat',
      frameWidth: 87,
      frameHeight: 87,
      isFlying: true,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('bat', 'idle', 'bat_fly.png', 87, 87, 11, 13, -1),
        attack1: makeSheet('bat', 'attack1', 'bat_attack.png', 87, 87, 11, 15, 0),
        hit: makeSheet('bat', 'hit', 'bat_hit.png', 87, 87, 3, 12, 0),
        death: makeSheet('bat', 'death', 'bat_death.png', 87, 87, 4, 10, 0),
      }),
    }),

    skel: Object.freeze({
      id: 'skel',
      frameWidth: 150,
      frameHeight: 150,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('skel', 'idle', 'skel_idle.png', 150, 150, 4, 8, -1),
        move: makeSheet('skel', 'move', 'skel_walk.png', 150, 150, 4, 9, -1),
        attack1: makeSheet('skel', 'attack1', 'skel_attack.png', 150, 150, 8, 13, 0),
        hit: makeSheet('skel', 'hit', 'skel_hit.png', 150, 150, 4, 12, 0),
        death: makeSheet('skel', 'death', 'skel_death.png', 150, 150, 4, 10, 0),
      }),
    }),

    goblin: Object.freeze({
      id: 'goblin',
      frameWidth: 150,
      frameHeight: 150,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('goblin', 'idle', 'goblin_idle.png', 150, 150, 4, 8, -1),
        move: makeSheet('goblin', 'move', 'goblin_run.png', 150, 150, 8, 11, -1),
        attack1: makeSheet('goblin', 'attack1', 'goblin_attack.png', 150, 150, 8, 13, 0),
        hit: makeSheet('goblin', 'hit', 'goblin_hit.png', 150, 150, 4, 12, 0),
        death: makeSheet('goblin', 'death', 'goblin_death.png', 150, 150, 4, 10, 0),
      }),
    }),

    mush: Object.freeze({
      id: 'mush',
      frameWidth: 150,
      frameHeight: 150,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('mush', 'idle', 'mush_idle.png', 150, 150, 4, 8, -1),
        move: makeSheet('mush', 'move', 'mush_run.png', 150, 150, 8, 10, -1),
        attack1: makeSheet('mush', 'attack1', 'mush_attack.png', 150, 150, 8, 13, 0),
        hit: makeSheet('mush', 'hit', 'mush_hit.png', 150, 150, 4, 12, 0),
        death: makeSheet('mush', 'death', 'mush_death.png', 150, 150, 4, 10, 0),
      }),
    }),

    rat: Object.freeze({
      id: 'rat',
      frameWidth: 70,
      frameHeight: 70,
      isFlying: false,
      defaultFacesLeft: false,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('rat', 'idle', 'rat_idle.png', 70, 70, 10, 10, -1),
        move: makeSheet('rat', 'move', 'rat_run.png', 70, 70, 8, 12, -1),
        attack1: makeSheet('rat', 'attack1', 'rat_attack.png', 70, 70, 12, 14, 0),
        hit: makeSheet('rat', 'hit', 'rat_hit.png', 70, 70, 3, 12, 0),
        death: makeSheet('rat', 'death', 'rat_death.png', 70, 70, 6, 10, 0),
      }),
    }),

    boar: Object.freeze({
      id: 'boar',
      frameWidth: 48,
      frameHeight: 32,
      isFlying: false,
      defaultFacesLeft: true,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('boar', 'idle', 'boar_idle.png', 48, 32, 4, 8, -1),
        move: makeSheet('boar', 'move', 'boar_run.png', 48, 32, 6, 11, -1),
        hit: makeSheet('boar', 'hit', 'boar_hit.png', 48, 32, 4, 12, 0),
      }),
    }),

    bee: Object.freeze({
      id: 'bee',
      frameWidth: 64,
      frameHeight: 64,
      isFlying: true,
      defaultFacesLeft: true,
      referenceAction: 'idle',
      sheets: Object.freeze({
        idle: makeSheet('bee', 'idle', 'bee_fly.png', 64, 64, 4, 12, -1),
        attack1: makeSheet('bee', 'attack1', 'bee_attack.png', 64, 64, 4, 14, 0),
        hit: makeSheet('bee', 'hit', 'bee_hit.png', 64, 64, 4, 12, 0),
      }),
    }),
  });

export const ALL_PIXEL_SPRITE_FAMILY_IDS: readonly PixelSpriteFamilyId[] = Object.freeze(
  Object.keys(PIXEL_SPRITE_FAMILIES) as PixelSpriteFamilyId[]
);

export function getAllPixelSpriteSheetEntries(): readonly PixelSpriteSheetEntry[] {
  const entries: PixelSpriteSheetEntry[] = [];
  for (const familyId of ALL_PIXEL_SPRITE_FAMILY_IDS) {
    const family = PIXEL_SPRITE_FAMILIES[familyId];
    for (const sheet of Object.values(family.sheets)) {
      if (sheet) {
        entries.push(sheet);
      }
    }
  }
  return entries;
}

/**
 * Resolves the best available sheet for a family + requested action (graceful fallback to idle/move).
 */
export function resolvePixelSheetEntry(
  familyId: PixelSpriteFamilyId,
  action: PixelSpriteAction
): PixelSpriteSheetEntry {
  const fam = PIXEL_SPRITE_FAMILIES[familyId];
  const direct = fam.sheets[action];
  if (direct) return direct;
  if (action === 'attack2' && fam.sheets.attack1) return fam.sheets.attack1;
  if ((action === 'jump' || action === 'fall') && fam.sheets.move) return fam.sheets.move;
  if (action === 'move' && fam.sheets.idle) return fam.sheets.idle;
  if (action === 'attack1' && fam.sheets.move) return fam.sheets.move;
  if (action === 'death' && fam.sheets.hit) return fam.sheets.hit;
  return fam.sheets.idle ?? (Object.values(fam.sheets)[0] as PixelSpriteSheetEntry);
}

/**
 * Scans RGBA pixel data of frame 0 of a sprite sheet to determine exact opaque visual bounds,
 * automatic foot pivot (`originY = (bottomY + 1) / frameHeight` for grounded, visual center for flying),
 * and clean uniform scale (`targetVisualHeight / visibleHeight`).
 */
export function computeSpriteVisualBounds(
  rgbaPixels: Uint8ClampedArray | Uint8Array,
  frameWidth: number,
  frameHeight: number,
  isFlying: boolean,
  alphaThreshold: number = 12
): SpriteVisualBounds {
  const safeW = Math.max(1, Math.floor(frameWidth));
  const safeH = Math.max(1, Math.floor(frameHeight));
  const totalPixels = safeW * safeH;
  const maxBytes = Math.min(rgbaPixels.length, totalPixels * 4);

  let leftX = safeW;
  let rightX = -1;
  let topY = safeH;
  let bottomY = -1;

  for (let i = 3; i < maxBytes; i += 4) {
    if (rgbaPixels[i] > alphaThreshold) {
      const pIdx = (i - 3) >> 2;
      const y = Math.floor(pIdx / safeW);
      const x = pIdx - y * safeW;
      if (x < leftX) leftX = x;
      if (x > rightX) rightX = x;
      if (y < topY) topY = y;
      if (y > bottomY) bottomY = y;
    }
  }

  if (rightX < leftX || bottomY < topY) {
    return {
      leftX: 0,
      rightX: safeW - 1,
      topY: 0,
      bottomY: safeH - 1,
      visibleWidth: safeW,
      visibleHeight: safeH,
      originX: 0.5,
      originY: isFlying ? 0.5 : 1,
      hasOpaquePixels: false,
    };
  }

  const visibleWidth = rightX - leftX + 1;
  const visibleHeight = bottomY - topY + 1;
  const originY = isFlying
    ? (topY + bottomY + 1) / (2 * safeH)
    : (bottomY + 1) / safeH;

  return {
    leftX,
    rightX,
    topY,
    bottomY,
    visibleWidth,
    visibleHeight,
    originX: 0.5,
    originY: Math.max(0.05, Math.min(1, originY)),
    hasOpaquePixels: true,
  };
}

/**
 * Computes exact sprite placement (originX, originY, uniform scale) from measured visual bounds.
 */
export function computeSpritePlacement(
  bounds: SpriteVisualBounds,
  targetVisualHeight: number
): ComputedSpritePlacement {
  const safeTarget = Math.max(8, Number.isFinite(targetVisualHeight) ? targetVisualHeight : 36);
  const safeVisH = Math.max(1, bounds.visibleHeight);
  const scale = safeTarget / safeVisH;
  return {
    bounds,
    originX: bounds.originX,
    originY: bounds.originY,
    scale,
    targetVisualHeight: safeTarget,
  };
}

/**
 * Computes horizontal flipX state for a sprite facing `facingDir` (1 = right, -1 = left).
 */
export function resolveSpriteFlipX(
  familyId: PixelSpriteFamilyId,
  facingDir: 1 | -1
): boolean {
  const fam = PIXEL_SPRITE_FAMILIES[familyId];
  return fam.defaultFacesLeft ? facingDir > 0 : facingDir < 0;
}

/**
 * Maps any standard world/cave/dungeon enemy to a real 16-bit CC0 pixel sprite family
 * with biome/elemental tint variation and crisp target visual height.
 */
export function resolveEnemyPixelSpriteConfig(
  enemyId: string,
  behavior: string,
  elements: readonly string[],
  baseHeightPx: number
): EnemyPixelSpriteConfig {
  const id = enemyId.toLowerCase();
  const primaryEl = elements[0] ?? 'earth';
  const clampedH = Math.max(18, Math.min(54, Math.round(baseHeightPx * 1.35)));

  // 1. Slimes (with elemental/biome tinting)
  if (id.includes('slime') || id === 'magma_splitter') {
    const tintMap: Readonly<Record<string, number>> = {
      forest_slime: 0x86efac,
      fire_slime: 0xfb923c,
      frost_slime: 0x7dd3fc,
      spark_slime: 0xfef08a,
      blood_slime: 0xf87171,
      magma_splitter: 0xf97316,
    };
    return {
      family: 'slime',
      targetVisualHeight: Math.max(20, Math.min(34, Math.round(baseHeightPx * 1.45))),
      tintHex: tintMap[id] ?? 0x86efac,
    };
  }

  // 2. Bats & cave flyers
  if (id.includes('bat') || id === 'sky_harpy' || id === 'storm_hawk') {
    return {
      family: 'bat',
      targetVisualHeight: Math.max(22, Math.min(34, clampedH)),
      tintHex:
        id === 'storm_hawk'
          ? 0xfef08a
          : id === 'sky_harpy'
            ? 0xbae6fd
            : id === 'night_bat'
              ? 0xc4b5fd
              : undefined,
    };
  }

  // 3. Flying Eye / dark/void/astral flyers & floating heads
  if (
    id.includes('wisp') ||
    id.includes('wraith') ||
    id === 'meteor_head' ||
    id === 'abyssal_jelly' ||
    id === 'abyss_ether_bomber' ||
    id === 'void_prism_sniper' ||
    id === 'cloud_wyvern_mini'
  ) {
    const tint =
      primaryEl === 'frost'
        ? 0x7dd3fc
        : primaryEl === 'fire'
          ? 0xfb923c
          : primaryEl === 'water'
            ? 0x38bdf8
            : primaryEl === 'lightning'
              ? 0xfef08a
              : id.includes('scarlet')
                ? 0xf87171
                : 0xc084fc;
    return {
      family: 'eye',
      targetVisualHeight: Math.max(24, Math.min(38, clampedH)),
      tintHex: tint,
    };
  }

  // 4. Bees & flying forest/air insects / fairies
  if (id === 'wind_fairy' || id === 'storm_creature' || id === 'bee') {
    return {
      family: 'bee',
      targetVisualHeight: Math.max(20, Math.min(30, clampedH)),
      tintHex: id === 'wind_fairy' ? 0xbae6fd : id === 'storm_creature' ? 0xfde047 : undefined,
    };
  }

  // 5. Skeletons, armored dungeon warriors, lancers, shieldbearers, mini-boss knights
  if (
    id.includes('skeleton') ||
    id.includes('sentinel') ||
    id.includes('lancer') ||
    id.includes('shield') ||
    id.includes('bulwark') ||
    id.includes('phalanx') ||
    id.includes('knight') ||
    id.includes('warden') ||
    id.includes('commander') ||
    id.includes('reaper') ||
    id.includes('colossus') ||
    id.includes('golem') ||
    id === 'miniboss_ember_smith'
  ) {
    const tint =
      id.includes('frost') || id.includes('glacier') || id.includes('crystal')
        ? 0x93c5fd
        : id.includes('magma') || id.includes('ember') || id.includes('solar') || id.includes('sun')
          ? 0xfdba74
          : id.includes('volt') || id.includes('tempest')
            ? 0xfef08a
            : id.includes('void') || id.includes('rift') || id.includes('abyss')
              ? 0xd8b4fe
              : id.includes('briar') || id.includes('root')
                ? 0x86efac
                : id.includes('tide')
                  ? 0x67e8f9
                  : undefined;
    return {
      family: 'skel',
      targetVisualHeight: Math.max(30, Math.min(48, clampedH + 4)),
      tintHex: tint,
    };
  }

  // 6. Goblins, raiders, assassins, stalkers, flankers, snipers, acolytes
  if (
    id.includes('goblin') ||
    id.includes('raider') ||
    id.includes('assassin') ||
    id.includes('stalker') ||
    id.includes('flanker') ||
    id.includes('sniper') ||
    id.includes('ambusher') ||
    id.includes('acolyte')
  ) {
    const tint =
      id.includes('ember') || id.includes('ash')
        ? 0xfca5a5
        : id.includes('blood')
          ? 0xf87171
          : id.includes('frost') || id.includes('icicle')
            ? 0x7dd3fc
            : id.includes('storm')
              ? 0xfef08a
              : id.includes('void') || id.includes('rift')
                ? 0xc4b5fd
                : undefined;
    return {
      family: 'goblin',
      targetVisualHeight: Math.max(28, Math.min(40, clampedH)),
      tintHex: tint,
    };
  }

  // 7. Mushrooms & glowing forest/water elementals
  if (id.includes('shroom') || id === 'water_elemental' || id === 'coral_crab_guard') {
    return {
      family: 'mush',
      targetVisualHeight: Math.max(26, Math.min(38, clampedH)),
      tintHex:
        id === 'glow_shroom_fiend'
          ? 0x67e8f9
          : id === 'water_elemental'
            ? 0x38bdf8
            : id === 'coral_crab_guard'
              ? 0xfda4af
              : undefined,
    };
  }

  // 8. Boars & wolves / quadrupedal wild beasts
  if (id.includes('wolf') || id.includes('boar')) {
    return {
      family: 'boar',
      targetVisualHeight: Math.max(22, Math.min(32, clampedH)),
      tintHex:
        id === 'frost_wolf'
          ? 0xbae6fd
          : id === 'shadow_wolf'
            ? 0x94a3b8
            : undefined,
    };
  }

  // 9. Rats, spiders, beetles, scorpions, crawlers (small ground skitterers)
  if (
    id.includes('rat') ||
    id.includes('spider') ||
    id.includes('beetle') ||
    id.includes('scorpion') ||
    id.includes('crawler')
  ) {
    return {
      family: 'rat',
      targetVisualHeight: Math.max(20, Math.min(30, clampedH)),
      tintHex:
        id.includes('abyss')
          ? 0xc084fc
          : id.includes('scorpion')
            ? 0xfdba74
            : id.includes('spider')
              ? 0x94a3b8
              : undefined,
    };
  }

  // Generic behavior fallback
  if (behavior === 'flying' || behavior === 'fly') {
    return { family: 'bat', targetVisualHeight: Math.max(22, Math.min(34, clampedH)) };
  }
  return { family: 'goblin', targetVisualHeight: Math.max(26, Math.min(38, clampedH)) };
}

/**
 * Maps the 7 designated showcase bosses to real 16-bit CC0 pixel sprite sheets at giant boss scale
 * (96..128px visible height) with elemental tints, aura colors, and clean pixel accessories.
 * Remaining 8 bosses return null so BossRigRenderer uses their crisp 1:1 procedural pixel fallback.
 */
const BOSS_PIXEL_SPRITE_TABLE: Readonly<Record<string, BossPixelSpriteConfig>> = Object.freeze({
  echo_fire_guardian: Object.freeze({
    bossId: 'echo_fire_guardian',
    family: 'king',
    targetVisualHeight: 118,
    baseTintHex: 0xffd7b5,
    phase2TintHex: 0xff9d5c,
    auraColorHex: 0xf97316,
    auraSecondaryHex: 0xfbbf24,
    particleStyle: 'ember',
  }),
  crimson_pharaoh: Object.freeze({
    bossId: 'crimson_pharaoh',
    family: 'wiz1',
    targetVisualHeight: 112,
    baseTintHex: 0xfde68a,
    phase2TintHex: 0xfb923c,
    auraColorHex: 0xf59e0b,
    auraSecondaryHex: 0xef4444,
    particleStyle: 'solar',
  }),
  frost_lord: Object.freeze({
    bossId: 'frost_lord',
    family: 'wiz2',
    targetVisualHeight: 122,
    baseTintHex: 0x7dd3fc,
    phase2TintHex: 0xbae6fd,
    auraColorHex: 0x38bdf8,
    auraSecondaryHex: 0xe0f2fe,
    particleStyle: 'frost',
  }),
  abyss_sovereign: Object.freeze({
    bossId: 'abyss_sovereign',
    family: 'wiz2',
    targetVisualHeight: 128,
    baseTintHex: 0xd8b4fe,
    phase2TintHex: 0xfb7185,
    auraColorHex: 0xa855f7,
    auraSecondaryHex: 0xf43f5e,
    particleStyle: 'void',
  }),
  water_guardian: Object.freeze({
    bossId: 'water_guardian',
    family: 'slime',
    targetVisualHeight: 96,
    baseTintHex: 0x38bdf8,
    phase2TintHex: 0x0ea5e9,
    auraColorHex: 0x38bdf8,
    auraSecondaryHex: 0xfde047,
    particleStyle: 'slime',
    showGoldCrown: true,
  }),
  void_eye_devourer: Object.freeze({
    bossId: 'void_eye_devourer',
    family: 'eye',
    targetVisualHeight: 108,
    baseTintHex: 0xc084fc,
    phase2TintHex: 0xf43f5e,
    auraColorHex: 0x9333ea,
    auraSecondaryHex: 0xf43f5e,
    particleStyle: 'void',
  }),
  ancient_root_guardian: Object.freeze({
    bossId: 'ancient_root_guardian',
    family: 'mush',
    targetVisualHeight: 120,
    baseTintHex: 0x86efac,
    phase2TintHex: 0x4ade80,
    auraColorHex: 0x22c55e,
    auraSecondaryHex: 0xbef264,
    particleStyle: 'leaf',
  }),
});

export function resolveBossPixelSpriteConfig(
  bossId: string | null | undefined
): BossPixelSpriteConfig | null {
  if (!bossId) {
    return null;
  }
  return BOSS_PIXEL_SPRITE_TABLE[bossId] ?? null;
}

export function getMappedPixelBossIds(): readonly string[] {
  return Object.keys(BOSS_PIXEL_SPRITE_TABLE);
}
