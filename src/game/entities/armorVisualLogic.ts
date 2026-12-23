/**
 * v3.0.1 Pure Armor Visual Logic & 15-Frame Hero Pose Layout Metadata.
 *
 * Strictly Phaser-free and DOM-free so every armor palette, silhouette, visual
 * cache signature, and 28x44 pose anchor is deterministic and unit-testable.
 */

import type { ItemData } from '../../data/types';
import type { PlayerAnimState } from '../animationLogic';

export const HERO_SPRITE_WIDTH = 28;
export const HERO_SPRITE_HEIGHT = 44;
export const HERO_CENTER_X = 14;
export const HERO_FOOT_Y = 43;

export type HeroPoseId =
  | 'idle_0'
  | 'idle_1'
  | 'walk_0'
  | 'walk_1'
  | 'walk_2'
  | 'walk_3'
  | 'jump'
  | 'fall'
  | 'attack_0'
  | 'attack_1'
  | 'climb_0'
  | 'climb_1'
  | 'swim_0'
  | 'swim_1'
  | 'hurt'
  | 'mount_sit';

export const ALL_HERO_POSE_IDS: readonly HeroPoseId[] = Object.freeze([
  'idle_0',
  'idle_1',
  'walk_0',
  'walk_1',
  'walk_2',
  'walk_3',
  'jump',
  'fall',
  'attack_0',
  'attack_1',
  'climb_0',
  'climb_1',
  'swim_0',
  'swim_1',
  'hurt',
  'mount_sit',
]);

export type ArmorSilhouette = 'light_wood' | 'knight_metal' | 'elemental' | 'ancient';

export type HelmetVariant =
  | 'hood'
  | 'visored_helm'
  | 'horned_helm'
  | 'frost_crown'
  | 'royal_crown';

export interface ArmorPalette {
  /** Selective dark outline color tailored to material (sel-out). */
  readonly outline: string;
  /** Deep shaded bevel / crevice tone. */
  readonly shadow: string;
  /** Primary body tone. */
  readonly base: string;
  /** Top specular highlight tone. */
  readonly highlight: string;
  /** Accent trim / buckle / glowing elemental rune core. */
  readonly trim: string;
  /** Secondary bright core sparkle or leather strap tone. */
  readonly accent: string;
  /** Harmonized cape colors when chest armor is equipped. */
  readonly capeOutline: string;
  readonly capeShadow: string;
  readonly capeBase: string;
  readonly capeHighlight: string;
}

export interface ArmorVisualStyle {
  readonly itemId: string;
  readonly slot: 'helmet' | 'chest' | 'legs';
  readonly silhouette: ArmorSilhouette;
  readonly helmetVariant: HelmetVariant;
  readonly palette: ArmorPalette;
  readonly hasRuneCore: boolean;
  readonly hasWingedPauldrons: boolean;
}

export interface HeroVisualLoadout {
  readonly helmetItemId: string | null;
  readonly chestItemId: string | null;
  readonly legsItemId: string | null;
  readonly hideHelmet: boolean;
}

export interface HeroHandPivot {
  /** Pixel X inside 28x44 canvas (facing right). */
  readonly x: number;
  /** Pixel Y inside 28x44 canvas (0=top, 43=foot bottom). */
  readonly y: number;
}

export interface HeroPoseBounds {
  readonly headDx: number;
  readonly headDy: number;
  readonly torsoDx: number;
  readonly torsoDy: number;
  readonly frontHand: HeroHandPivot;
  readonly capeLift: number;
  readonly capeSpread: number;
}

/**
 * Deterministic 28x44 pose offsets and front-hand anchor coordinates for all 15 frames.
 * Used identically by heroSpriteRenderer.ts (sprite painting) and PlayerController.ts (held item alignment).
 */
export const HERO_POSE_LAYOUTS: Readonly<Record<HeroPoseId, HeroPoseBounds>> = Object.freeze({
  idle_0: Object.freeze({
    headDx: 0,
    headDy: 0,
    torsoDx: 0,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 18, y: 26 }),
    capeLift: 0,
    capeSpread: 0,
  }),
  idle_1: Object.freeze({
    headDx: 0,
    headDy: 1,
    torsoDx: 0,
    torsoDy: 1,
    frontHand: Object.freeze({ x: 18, y: 27 }),
    capeLift: 0,
    capeSpread: 1,
  }),
  walk_0: Object.freeze({
    headDx: 0,
    headDy: -1,
    torsoDx: 0,
    torsoDy: -1,
    frontHand: Object.freeze({ x: 20, y: 25 }),
    capeLift: 1,
    capeSpread: 2,
  }),
  walk_1: Object.freeze({
    headDx: 0,
    headDy: 0,
    torsoDx: 0,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 17, y: 26 }),
    capeLift: 1,
    capeSpread: 1,
  }),
  walk_2: Object.freeze({
    headDx: 0,
    headDy: -1,
    torsoDx: 0,
    torsoDy: -1,
    frontHand: Object.freeze({ x: 15, y: 26 }),
    capeLift: 2,
    capeSpread: 3,
  }),
  walk_3: Object.freeze({
    headDx: 0,
    headDy: 0,
    torsoDx: 0,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 18, y: 26 }),
    capeLift: 1,
    capeSpread: 2,
  }),
  jump: Object.freeze({
    headDx: 0,
    headDy: -1,
    torsoDx: 0,
    torsoDy: -1,
    frontHand: Object.freeze({ x: 20, y: 23 }),
    capeLift: -1,
    capeSpread: 1,
  }),
  fall: Object.freeze({
    headDx: 0,
    headDy: 0,
    torsoDx: 0,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 21, y: 21 }),
    capeLift: 4,
    capeSpread: 4,
  }),
  attack_0: Object.freeze({
    headDx: -1,
    headDy: 0,
    torsoDx: -1,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 15, y: 18 }),
    capeLift: 2,
    capeSpread: 3,
  }),
  attack_1: Object.freeze({
    headDx: 1,
    headDy: 1,
    torsoDx: 1,
    torsoDy: 1,
    frontHand: Object.freeze({ x: 22, y: 24 }),
    capeLift: 3,
    capeSpread: 4,
  }),
  climb_0: Object.freeze({
    headDx: 0,
    headDy: 0,
    torsoDx: 0,
    torsoDy: 0,
    frontHand: Object.freeze({ x: 19, y: 18 }),
    capeLift: 0,
    capeSpread: 0,
  }),
  climb_1: Object.freeze({
    headDx: 0,
    headDy: -1,
    torsoDx: 0,
    torsoDy: -1,
    frontHand: Object.freeze({ x: 19, y: 22 }),
    capeLift: 0,
    capeSpread: 1,
  }),
  swim_0: Object.freeze({
    headDx: 1,
    headDy: 1,
    torsoDx: 1,
    torsoDy: 1,
    frontHand: Object.freeze({ x: 22, y: 23 }),
    capeLift: 3,
    capeSpread: 4,
  }),
  swim_1: Object.freeze({
    headDx: 1,
    headDy: 2,
    torsoDx: 1,
    torsoDy: 2,
    frontHand: Object.freeze({ x: 20, y: 26 }),
    capeLift: 2,
    capeSpread: 3,
  }),
  hurt: Object.freeze({
    headDx: -1,
    headDy: 1,
    torsoDx: -1,
    torsoDy: 1,
    frontHand: Object.freeze({ x: 16, y: 25 }),
    capeLift: 2,
    capeSpread: 3,
  }),
  mount_sit: Object.freeze({
    headDx: 1,
    headDy: 3,
    torsoDx: 1,
    torsoDy: 3,
    frontHand: Object.freeze({ x: 20, y: 27 }),
    capeLift: 2,
    capeSpread: 3,
  }),
});

export function resolveHeroPoseId(
  animState: PlayerAnimState,
  animFrame: number,
  isMounted: boolean = false
): HeroPoseId {
  if (isMounted && animState !== 'hurt' && animState !== 'attack') {
    return 'mount_sit';
  }
  switch (animState) {
    case 'hurt':
      return 'hurt';
    case 'attack':
      return animFrame === 0 ? 'attack_0' : 'attack_1';
    case 'climb':
      return animFrame === 0 ? 'climb_0' : 'climb_1';
    case 'swim':
      return animFrame === 0 ? 'swim_0' : 'swim_1';
    case 'jump':
      return 'jump';
    case 'fall':
      return 'fall';
    case 'walk':
      if (animFrame === 0) return 'walk_0';
      if (animFrame === 1) return 'walk_1';
      if (animFrame === 2) return 'walk_2';
      return 'walk_3';
    case 'idle':
    default:
      return animFrame === 0 ? 'idle_0' : 'idle_1';
  }
}

const PALETTE_IRON: ArmorPalette = Object.freeze({
  outline: '#1e293b',
  shadow: '#52627a',
  base: '#94a3b8',
  highlight: '#e2e8f0',
  trim: '#d97706',
  accent: '#fef08a',
  capeOutline: '#3b1018',
  capeShadow: '#7f1d1d',
  capeBase: '#b91c1c',
  capeHighlight: '#ef4444',
});

const PALETTE_COPPER: ArmorPalette = Object.freeze({
  outline: '#3b1d12',
  shadow: '#854324',
  base: '#c9723b',
  highlight: '#f4b584',
  trim: '#eab308',
  accent: '#fef08a',
  capeOutline: '#2c1810',
  capeShadow: '#5c2d16',
  capeBase: '#9a3412',
  capeHighlight: '#ea580c',
});

const PALETTE_GOLD: ArmorPalette = Object.freeze({
  outline: '#422a06',
  shadow: '#a16207',
  base: '#eab308',
  highlight: '#fef08a',
  trim: '#38bdf8',
  accent: '#e0f2fe',
  capeOutline: '#2e1065',
  capeShadow: '#581c87',
  capeBase: '#7e22ce',
  capeHighlight: '#a855f7',
});

const PALETTE_ASH_WOOD: ArmorPalette = Object.freeze({
  outline: '#2b1614',
  shadow: '#573026',
  base: '#854d38',
  highlight: '#b87659',
  trim: '#f97316',
  accent: '#fde047',
  capeOutline: '#3a140d',
  capeShadow: '#7c2d12',
  capeBase: '#c2410c',
  capeHighlight: '#fb923c',
});

const PALETTE_PINE_WOOD: ArmorPalette = Object.freeze({
  outline: '#162834',
  shadow: '#355066',
  base: '#5a7b91',
  highlight: '#9bc0d6',
  trim: '#38bdf8',
  accent: '#e0f2fe',
  capeOutline: '#172554',
  capeShadow: '#1e3a8a',
  capeBase: '#2563eb',
  capeHighlight: '#60a5fa',
});

const PALETTE_PALM_WOOD: ArmorPalette = Object.freeze({
  outline: '#332414',
  shadow: '#705232',
  base: '#a37b4d',
  highlight: '#d6b280',
  trim: '#0ea5e9',
  accent: '#bae6fd',
  capeOutline: '#0f2e3a',
  capeShadow: '#155e75',
  capeBase: '#0891b2',
  capeHighlight: '#22d3ee',
});

const PALETTE_FIRE_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#2d0c09',
  shadow: '#7c2112',
  base: '#c2410c',
  highlight: '#fb923c',
  trim: '#facc15',
  accent: '#fef9c3',
  capeOutline: '#2a0808',
  capeShadow: '#7f1d1d',
  capeBase: '#dc2626',
  capeHighlight: '#f97316',
});

const PALETTE_WATER_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#0c243c',
  shadow: '#0c4a6e',
  base: '#0284c7',
  highlight: '#7dd3fc',
  trim: '#2dd4bf',
  accent: '#ccfbf1',
  capeOutline: '#082032',
  capeShadow: '#155e75',
  capeBase: '#0e7490',
  capeHighlight: '#38bdf8',
});

const PALETTE_EARTH_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#261d14',
  shadow: '#574430',
  base: '#8c6d46',
  highlight: '#c9a675',
  trim: '#f59e0b',
  accent: '#fde68a',
  capeOutline: '#1b2b18',
  capeShadow: '#2f5228',
  capeBase: '#4d7c3f',
  capeHighlight: '#84cc16',
});

const PALETTE_AIR_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#162c42',
  shadow: '#386387',
  base: '#7cc4eb',
  highlight: '#e0f2fe',
  trim: '#f8fafc',
  accent: '#fef08a',
  capeOutline: '#1e3a5f',
  capeShadow: '#2b5b84',
  capeBase: '#38bdf8',
  capeHighlight: '#bae6fd',
});

const PALETTE_FROST_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#102542',
  shadow: '#275287',
  base: '#5ba8de',
  highlight: '#d6f1ff',
  trim: '#38bdf8',
  accent: '#ffffff',
  capeOutline: '#111d42',
  capeShadow: '#1e3a8a',
  capeBase: '#2563eb',
  capeHighlight: '#93c5fd',
});

const PALETTE_LIGHTNING_ELEMENTAL: ArmorPalette = Object.freeze({
  outline: '#1d1338',
  shadow: '#432d7a',
  base: '#6d4ec2',
  highlight: '#c4b5fd',
  trim: '#facc15',
  accent: '#fef9c3',
  capeOutline: '#170d30',
  capeShadow: '#3b0764',
  capeBase: '#6b21a8',
  capeHighlight: '#facc15',
});

const PALETTE_ANCIENT_ROYAL: ArmorPalette = Object.freeze({
  outline: '#241736',
  shadow: '#5b3c1c',
  base: '#d4a024',
  highlight: '#fef08a',
  trim: '#38bdf8',
  accent: '#f0abfc',
  capeOutline: '#1b1033',
  capeShadow: '#3b1c69',
  capeBase: '#5b21b6',
  capeHighlight: '#c084fc',
});

const PALETTE_ELEMENTAL_CLOAK: ArmorPalette = Object.freeze({
  outline: '#141b36',
  shadow: '#29396b',
  base: '#435da6',
  highlight: '#93c5fd',
  trim: '#f59e0b',
  accent: '#38bdf8',
  capeOutline: '#131630',
  capeShadow: '#2a2259',
  capeBase: '#4c3599',
  capeHighlight: '#818cf8',
});

// v3.5.0 Meteor Armor Set (Dark bronze plating + molten orange/violet cosmic core)
const PALETTE_METEOR: ArmorPalette = Object.freeze({
  outline: '#241312',
  shadow: '#4a3228',
  base: '#7c4f3b',
  highlight: '#c08457',
  trim: '#f97316',
  accent: '#c084fc',
  capeOutline: '#1d0d29',
  capeShadow: '#3b1557',
  capeBase: '#6b21a8',
  capeHighlight: '#fb923c',
});

// v4.2.0 Astral Void Armor Set (Obsidian violet plating + glowing astral purple trim)
const PALETTE_VOID: ArmorPalette = Object.freeze({
  outline: '#140826',
  shadow: '#3b0764',
  base: '#6d28d9',
  highlight: '#c084fc',
  trim: '#e879f9',
  accent: '#f5d0fe',
  capeOutline: '#0f051d',
  capeShadow: '#2e1065',
  capeBase: '#581c87',
  capeHighlight: '#a855f7',
});

// v4.2.0 Solarium Sun Armor Set (Crimson-gold imperial plate + radiant solar crest)
const PALETTE_SOLARIUM: ArmorPalette = Object.freeze({
  outline: '#2a0a07',
  shadow: '#991b1b',
  base: '#d97706',
  highlight: '#fde047',
  trim: '#ef4444',
  accent: '#fef9c3',
  capeOutline: '#290707',
  capeShadow: '#7f1d1d',
  capeBase: '#b91c1c',
  capeHighlight: '#fbbf24',
});

// v4.3.0 Kara Uçurum Armor Set (Obsidian black-violet plating + glowing turquoise ether trim)
const PALETTE_ABYSS: ArmorPalette = Object.freeze({
  outline: '#090b14',
  shadow: '#1e1b4b',
  base: '#1e293b',
  highlight: '#38bdf8',
  trim: '#2dd4bf',
  accent: '#99f6e4',
  capeOutline: '#06080f',
  capeShadow: '#17153b',
  capeBase: '#0f172a',
  capeHighlight: '#14b8a6',
});

export type ArmorPaletteKey =
  | 'iron'
  | 'copper'
  | 'gold'
  | 'ash_wood'
  | 'pine_wood'
  | 'palm_wood'
  | 'fire'
  | 'water'
  | 'earth'
  | 'air'
  | 'frost'
  | 'lightning'
  | 'ancient'
  | 'elemental_cloak'
  | 'meteor'
  | 'void'
  | 'solarium'
  | 'abyss';

export const ALL_ARMOR_PALETTE_KEYS: readonly ArmorPaletteKey[] = Object.freeze([
  'iron',
  'copper',
  'gold',
  'ash_wood',
  'pine_wood',
  'palm_wood',
  'fire',
  'water',
  'earth',
  'air',
  'frost',
  'lightning',
  'ancient',
  'elemental_cloak',
  'meteor',
  'void',
  'solarium',
  'abyss',
]);

export const ARMOR_PALETTE_BY_KEY: Readonly<Record<ArmorPaletteKey, ArmorPalette>> = Object.freeze({
  iron: PALETTE_IRON,
  copper: PALETTE_COPPER,
  gold: PALETTE_GOLD,
  ash_wood: PALETTE_ASH_WOOD,
  pine_wood: PALETTE_PINE_WOOD,
  palm_wood: PALETTE_PALM_WOOD,
  fire: PALETTE_FIRE_ELEMENTAL,
  water: PALETTE_WATER_ELEMENTAL,
  earth: PALETTE_EARTH_ELEMENTAL,
  air: PALETTE_AIR_ELEMENTAL,
  frost: PALETTE_FROST_ELEMENTAL,
  lightning: PALETTE_LIGHTNING_ELEMENTAL,
  ancient: PALETTE_ANCIENT_ROYAL,
  elemental_cloak: PALETTE_ELEMENTAL_CLOAK,
  meteor: PALETTE_METEOR,
  void: PALETTE_VOID,
  solarium: PALETTE_SOLARIUM,
  abyss: PALETTE_ABYSS,
});

export function resolveArmorPaletteKey(
  itemDef: ItemData | null | undefined
): ArmorPaletteKey | null {
  const style = resolveArmorVisualStyle(itemDef);
  if (!style) {
    return null;
  }
  for (const key of ALL_ARMOR_PALETTE_KEYS) {
    if (ARMOR_PALETTE_BY_KEY[key] === style.palette) {
      return key;
    }
  }
  return 'iron';
}

/**
 * Resolves the complete 5-tone palette + sculptural silhouette for ANY armor item
 * in ItemRegistry (helmet, chest, legs). Returns null for non-armor or accessories.
 */
export function resolveArmorVisualStyle(
  itemDef: ItemData | null | undefined
): ArmorVisualStyle | null {
  if (!itemDef || itemDef.category !== 'armor') {
    return null;
  }
  const slot = itemDef.armorSlot;
  if (slot !== 'helmet' && slot !== 'chest' && slot !== 'legs') {
    return null;
  }

  const id = itemDef.id.toLowerCase();

  // 1) Mythic / Ancient / Regal unique armors
  if (
    id === 'crown_of_balance' ||
    id.includes('balance') ||
    id.includes('ancient') ||
    itemDef.armorSetId === 'balance_set' ||
    itemDef.baseRarity === 'mythic'
  ) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'ancient',
      helmetVariant: 'royal_crown',
      palette: PALETTE_ANCIENT_ROYAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }

  if (
    id === 'elemental_cloak' ||
    id.startsWith('elemental_') ||
    itemDef.armorSetId === 'elemental_set'
  ) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'ancient',
      helmetVariant: 'hood',
      palette: PALETTE_ELEMENTAL_CLOAK,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }

  // 2) Light wood / ranger organic armors
  if (id.includes('ash_wood')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'light_wood',
      helmetVariant: 'hood',
      palette: PALETTE_ASH_WOOD,
      hasRuneCore: false,
      hasWingedPauldrons: false,
    });
  }
  if (id.includes('pine_wood')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'light_wood',
      helmetVariant: 'hood',
      palette: PALETTE_PINE_WOOD,
      hasRuneCore: false,
      hasWingedPauldrons: false,
    });
  }
  if (id.includes('palm_wood') || id.includes('wood') || id.includes('leather')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'light_wood',
      helmetVariant: 'hood',
      palette: PALETTE_PALM_WOOD,
      hasRuneCore: false,
      hasWingedPauldrons: false,
    });
  }

  // 3) Deep Abyss, Outer Realms & 6-Element themed armors
  if (id.includes('abyss') || itemDef.armorSetId === 'abyss_set') {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'ancient',
      helmetVariant: 'horned_helm',
      palette: PALETTE_ABYSS,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (id.includes('void') || itemDef.armorSetId === 'void_set') {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'ancient',
      helmetVariant: 'horned_helm',
      palette: PALETTE_VOID,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (id.includes('solarium') || itemDef.armorSetId === 'solarium_set') {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'ancient',
      helmetVariant: 'royal_crown',
      palette: PALETTE_SOLARIUM,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (id.includes('meteor') || itemDef.armorSetId === 'meteor_set') {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'visored_helm',
      palette: PALETTE_METEOR,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (itemDef.element === 'fire' || id.includes('fire') || id.includes('magma')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'horned_helm',
      palette: PALETTE_FIRE_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (itemDef.element === 'frost' || id.includes('frost') || id.includes('glacier')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'frost_crown',
      palette: PALETTE_FROST_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (itemDef.element === 'lightning' || id.includes('tempest') || id.includes('volt') || id.includes('storm')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'horned_helm',
      palette: PALETTE_LIGHTNING_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (itemDef.element === 'earth' || id.includes('mountain') || id.includes('earth')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'visored_helm',
      palette: PALETTE_EARTH_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }
  if (itemDef.element === 'water' || id.includes('water') || id.includes('tidal')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'frost_crown',
      palette: PALETTE_WATER_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: false,
    });
  }
  if (itemDef.element === 'air' || id.includes('air') || id.includes('wind') || id.includes('gale')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'elemental',
      helmetVariant: 'frost_crown',
      palette: PALETTE_AIR_ELEMENTAL,
      hasRuneCore: true,
      hasWingedPauldrons: true,
    });
  }

  // 4) Classic knight metal tiers (Gold / Copper / Iron) & v4.1.0 Miner Lamp Helmet
  if (id === 'helmet_miner_lamp') {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'knight_metal',
      helmetVariant: 'visored_helm',
      palette: Object.freeze({
        outline: '#2b1b08',
        shadow: '#78480f',
        base: '#ca8a04',
        highlight: '#facc15',
        trim: '#fbbf24',
        accent: '#fef08a',
        capeOutline: '#291707',
        capeShadow: '#52320c',
        capeBase: '#854d0e',
        capeHighlight: '#eab308',
      }),
      hasRuneCore: true,
      hasWingedPauldrons: false,
    });
  }
  if (id.includes('gold')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'knight_metal',
      helmetVariant: 'visored_helm',
      palette: PALETTE_GOLD,
      hasRuneCore: false,
      hasWingedPauldrons: false,
    });
  }
  if (id.includes('copper')) {
    return Object.freeze({
      itemId: itemDef.id,
      slot,
      silhouette: 'knight_metal',
      helmetVariant: 'visored_helm',
      palette: PALETTE_COPPER,
      hasRuneCore: false,
      hasWingedPauldrons: false,
    });
  }

  return Object.freeze({
    itemId: itemDef.id,
    slot,
    silhouette: 'knight_metal',
    helmetVariant: 'visored_helm',
    palette: PALETTE_IRON,
    hasRuneCore: false,
    hasWingedPauldrons: false,
  });
}

/**
 * Deterministic visual signature for texture caching.
 * Changes whenever equipped helmet/chest/legs or hideHelmet changes.
 */
export function buildEquipmentVisualSignature(loadout: HeroVisualLoadout): string {
  const effectiveHelmet = loadout.hideHelmet ? 'hidden' : (loadout.helmetItemId ?? 'none');
  const chest = loadout.chestItemId ?? 'none';
  const legs = loadout.legsItemId ?? 'none';
  return `v331|h:${effectiveHelmet}|c:${chest}|l:${legs}`;
}

export function isDefaultUnarmoredLoadout(loadout: HeroVisualLoadout): boolean {
  const effectiveHelmet = loadout.hideHelmet ? null : loadout.helmetItemId;
  return effectiveHelmet === null && loadout.chestItemId === null && loadout.legsItemId === null;
}
