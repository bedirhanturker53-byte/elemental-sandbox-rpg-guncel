import {
  getBossFantasticProfile,
  type BossFantasticArchetypeId,
  type BossPixelVariantId,
} from '../systems/bossKinematicsLogic';
import type { AsciiPixelPalette } from './BossPixelMatricesPack1';
import {
  bakePack1RigBundle,
  isPack1RigBossId,
  type BakedPack1RigBundle,
} from './BossRigPartsPack1';
import {
  bakePack2RigBundle,
  isPack2BossId,
  type BakedArticulatedPartBuffer,
  type BakedPack2RigBundle,
} from './BossRigPartsPack2';

export interface PixelToneRamp5 {
  readonly outline: number;
  readonly deepShadow: number;
  readonly shadow: number;
  readonly main: number;
  readonly highlight: number;
  readonly bright: number;
  readonly secondaryShadow: number;
  readonly secondaryMain: number;
  readonly secondaryLight: number;
  readonly accentDark: number;
  readonly accentMain: number;
  readonly accentBright: number;
  readonly glow: number;
  readonly enrageGlow: number;
}

export interface BossPixelAnatomyConfig {
  readonly bossId: string;
  readonly archetype: BossFantasticArchetypeId;
  readonly variant: BossPixelVariantId;
  readonly visualTemplateId: string;
  readonly palette: PixelToneRamp5;
  /** Strict 1:1 world pixel equality with hero (28x44 @ 1x) and terrain tiles (16x16 @ 1x). */
  readonly pixelScale: 1;
  readonly anatomyTag: string;
}

export interface BossPixelFrameBuffer {
  readonly key: string;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly opaquePixelCount: number;
  readonly outlinePixelCount: number;
}

export interface BossSingleSpriteFrameSet {
  readonly kind: 'single';
  readonly bossId: string;
  readonly variant: BossPixelVariantId;
  readonly pixelScale: 1;
  readonly normalFrames: readonly BossPixelFrameBuffer[];
  readonly enragedFrames: readonly BossPixelFrameBuffer[];
  readonly hitFlashFrames: readonly BossPixelFrameBuffer[];
}

export interface BossSegmentedSpriteFrameSet {
  readonly kind: 'segmented';
  readonly bossId: string;
  readonly variant: BossPixelVariantId;
  readonly pixelScale: 1;
  readonly headFrames: readonly BossPixelFrameBuffer[];
  readonly headEnragedFrames: readonly BossPixelFrameBuffer[];
  readonly headFlashFrames: readonly BossPixelFrameBuffer[];
  readonly bodyFrames: readonly BossPixelFrameBuffer[];
  readonly bodyEnragedFrames: readonly BossPixelFrameBuffer[];
  readonly bodyFlashFrames: readonly BossPixelFrameBuffer[];
  readonly clawedBodyFrames: readonly BossPixelFrameBuffer[];
  readonly clawedBodyEnragedFrames: readonly BossPixelFrameBuffer[];
  readonly clawedBodyFlashFrames: readonly BossPixelFrameBuffer[];
  readonly tailFrame: BossPixelFrameBuffer;
  readonly tailEnragedFrame: BossPixelFrameBuffer;
  readonly tailFlashFrame: BossPixelFrameBuffer;
}

export interface BossRigSpriteFrameSet {
  readonly kind: 'rig';
  readonly bossId: string;
  readonly variant: BossPixelVariantId;
  readonly rigId: string;
  readonly pixelScale: 1;
  readonly normalParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
  readonly enragedParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
}

export type BossPixelSpriteBundle = BossRigSpriteFrameSet;

/**
 * Pure integer pixel-art raster buffer (1x1 pixel writes only).
 * Zero anti-aliased vector circles/ellipses/arcs, zero checkerboard Bayer noise.
 * Pack 1 bosses (1-8) render hand-crafted ASCII matrices refined via EPX pixel-art chamfering
 * to 1:1 world pixel scale; Pack 2 bosses (9-15) use articulated multi-part 1:1 rigs.
 */
export class PixelCanvas {
  public readonly width: number;
  public readonly height: number;
  public readonly rgba: Uint8ClampedArray;
  private outlinePixelsAdded = 0;

  public constructor(width: number, height: number) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.rgba = new Uint8ClampedArray(this.width * this.height * 4);
  }

  public setPixel(x: number, y: number, hex: number, alpha: number = 255): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return;
    }
    const idx = (iy * this.width + ix) * 4;
    const r = (hex >> 16) & 0xff;
    const g = (hex >> 8) & 0xff;
    const b = hex & 0xff;
    const a = Math.max(0, Math.min(255, Math.floor(alpha)));

    if (a === 255 || this.rgba[idx + 3] === 0) {
      this.rgba[idx] = r;
      this.rgba[idx + 1] = g;
      this.rgba[idx + 2] = b;
      this.rgba[idx + 3] = a;
      return;
    }
    const srcA = a / 255;
    const invA = 1 - srcA;
    this.rgba[idx] = Math.round(r * srcA + this.rgba[idx] * invA);
    this.rgba[idx + 1] = Math.round(g * srcA + this.rgba[idx + 1] * invA);
    this.rgba[idx + 2] = Math.round(b * srcA + this.rgba[idx + 2] * invA);
    this.rgba[idx + 3] = Math.min(255, Math.round(a + this.rgba[idx + 3] * invA));
  }

  public getAlpha(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) {
      return 0;
    }
    return this.rgba[(iy * this.width + ix) * 4 + 3];
  }

  public fillRect(x: number, y: number, w: number, h: number, hex: number, alpha: number = 255): void {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.floor(x + w);
    const y1 = Math.floor(y + h);
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        this.setPixel(px, py, hex, alpha);
      }
    }
  }

  /**
   * Automatic 1-pixel dark palette outline pass around all opaque silhouette pixels.
   * Never uses flat #000000; uses the boss's darkest hue-shifted shadow color.
   */
  public applyOutlinePass(outlineHex: number): number {
    const w = this.width;
    const h = this.height;
    const snapshotAlpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i += 1) {
      snapshotAlpha[i] = this.rgba[i * 4 + 3];
    }

    let added = 0;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x;
        if (snapshotAlpha[idx] >= 60) continue;
        const hasOpaqueNeighbor =
          (x > 0 && snapshotAlpha[idx - 1] >= 110) ||
          (x + 1 < w && snapshotAlpha[idx + 1] >= 110) ||
          (y > 0 && snapshotAlpha[idx - w] >= 110) ||
          (y + 1 < h && snapshotAlpha[idx + w] >= 110);
        if (hasOpaqueNeighbor) {
          this.setPixel(x, y, outlineHex, 255);
          added += 1;
        }
      }
    }
    this.outlinePixelsAdded += added;
    return added;
  }

  /**
   * Refines an authored ASCII matrix canvas to native 1:1 world pixel density
   * using crisp pixel-art EPX corner-chamfering + 1px thinned contour pass.
   * Preserves epic boss screen size while keeping 1px crisp edges matching the hero sprite.
   */
  public refineToWorld1x(outlineHex: number): PixelCanvas {
    const sw = this.width;
    const sh = this.height;
    const dst = new PixelCanvas(sw * 2, sh * 2);

    const packed = (x: number, y: number): number => {
      if (x < 0 || y < 0 || x >= sw || y >= sh) return 0;
      const i = (y * sw + x) * 4;
      if (this.rgba[i + 3] === 0) return 0;
      return (
        ((this.rgba[i] & 0xff) << 24) |
        ((this.rgba[i + 1] & 0xff) << 16) |
        ((this.rgba[i + 2] & 0xff) << 8) |
        (this.rgba[i + 3] & 0xff)
      ) >>> 0;
    };

    const writePacked = (dx: number, dy: number, val: number): void => {
      if (val === 0) return;
      const idx = (dy * dst.width + dx) * 4;
      dst.rgba[idx] = (val >>> 24) & 0xff;
      dst.rgba[idx + 1] = (val >>> 16) & 0xff;
      dst.rgba[idx + 2] = (val >>> 8) & 0xff;
      dst.rgba[idx + 3] = val & 0xff;
    };

    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const p = packed(x, y);
        const u = packed(x, y - 1);
        const d = packed(x, y + 1);
        const l = packed(x - 1, y);
        const r = packed(x + 1, y);

        let tl = p;
        let tr = p;
        let bl = p;
        let br = p;

        if (u !== d && l !== r) {
          if (u === l && u !== 0) tl = u;
          if (u === r && u !== 0) tr = u;
          if (d === l && d !== 0) bl = d;
          if (d === r && d !== 0) br = d;
        }

        writePacked(x * 2, y * 2, tl);
        writePacked(x * 2 + 1, y * 2, tr);
        writePacked(x * 2, y * 2 + 1, bl);
        writePacked(x * 2 + 1, y * 2 + 1, br);
      }
    }

    dst.applyOutlinePass(outlineHex);
    return dst;
  }

  public toFrameBuffer(key: string): BossPixelFrameBuffer {
    let opaque = 0;
    for (let i = 3; i < this.rgba.length; i += 4) {
      if (this.rgba[i] > 0) opaque += 1;
    }
    return {
      key,
      width: this.width,
      height: this.height,
      rgba: new Uint8ClampedArray(this.rgba),
      opaquePixelCount: opaque,
      outlinePixelCount: this.outlinePixelsAdded,
    };
  }

  /**
   * Subtle crisp highlight-tint hit flash buffer (never a solid flat white blob).
   * Preserves dark linework and silhouette depth while flashing bright for 70ms.
   */
  public toHitFlashBuffer(key: string): BossPixelFrameBuffer {
    const out = new Uint8ClampedArray(this.rgba.length);
    let opaque = 0;
    for (let i = 0; i < this.rgba.length; i += 4) {
      const a = this.rgba[i + 3];
      if (a > 0) {
        const r = this.rgba[i];
        const g = this.rgba[i + 1];
        const b = this.rgba[i + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        // Keep darkest outline pixels crisp so the creature never turns into a white blob
        const blend = lum < 52 ? 0.22 : 0.62;
        out[i] = Math.min(255, Math.round(r + (255 - r) * blend));
        out[i + 1] = Math.min(255, Math.round(g + (248 - g) * blend));
        out[i + 2] = Math.min(255, Math.round(b + (228 - b) * blend));
        out[i + 3] = a;
        opaque += 1;
      }
    }
    return {
      key,
      width: this.width,
      height: this.height,
      rgba: out,
      opaquePixelCount: opaque,
      outlinePixelCount: this.outlinePixelsAdded,
    };
  }
}

export const BOSS_PIXEL_ANATOMY_BY_ID: Readonly<Record<string, BossPixelAnatomyConfig>> = {
  // === PACK 1 (1–8): ARTICULATED MULTI-PART 1:1 PIXEL RIGS (v4.7.5) ===
  water_guardian: {
    bossId: 'water_guardian',
    archetype: 'giant_slime',
    variant: 'tidal_slime_king',
    visualTemplateId: 'rig_slime_king',
    pixelScale: 1,
    anatomyTag: 'rig_translucent_gel_dome_inner_pearl_core_floating_gold_crown_glints',
    palette: {
      outline: 0x071936,
      deepShadow: 0x0d3b75,
      shadow: 0x0e6cc4,
      main: 0x16a3d8,
      highlight: 0x6ee7f9,
      bright: 0xf0fdff,
      secondaryShadow: 0x7c2d12,
      secondaryMain: 0xeab308,
      secondaryLight: 0xfef9c3,
      accentDark: 0x1d4ed8,
      accentMain: 0x38bdf8,
      accentBright: 0xe0f2fe,
      glow: 0x67e8f9,
      enrageGlow: 0xfef08a,
    },
  },
  echo_water_guardian: {
    bossId: 'echo_water_guardian',
    archetype: 'deep_kraken',
    variant: 'deep_sea_kraken',
    visualTemplateId: 'rig_deep_kraken',
    pixelScale: 1,
    anatomyTag: 'rig_armored_abyssal_dome_4_eyes_beak_8_articulated_tentacles',
    palette: {
      outline: 0x0b0820,
      deepShadow: 0x1b1548,
      shadow: 0x2f287d,
      main: 0x4740bf,
      highlight: 0x7077f2,
      bright: 0xc2ccff,
      secondaryShadow: 0x0c5973,
      secondaryMain: 0x08a8c7,
      secondaryLight: 0x72f1ff,
      accentDark: 0x881337,
      accentMain: 0xf43f5e,
      accentBright: 0xffe4e6,
      glow: 0x38bdf8,
      enrageGlow: 0xf43f5e,
    },
  },
  ancient_root_guardian: {
    bossId: 'ancient_root_guardian',
    archetype: 'ancient_treant',
    variant: 'forest_treant',
    visualTemplateId: 'rig_ancient_treant',
    pixelScale: 1,
    anatomyTag: 'rig_cracked_bark_trunk_swaying_canopy_shoulder_socketed_branch_arms',
    palette: {
      outline: 0x1c0f14,
      deepShadow: 0x3b1d1b,
      shadow: 0x5e311d,
      main: 0x874e26,
      highlight: 0xc2813e,
      bright: 0xe8b96a,
      secondaryShadow: 0x0f3d26,
      secondaryMain: 0x1ea34a,
      secondaryLight: 0x8be872,
      accentDark: 0x3f6212,
      accentMain: 0xa3e635,
      accentBright: 0xecfccb,
      glow: 0x4ade80,
      enrageGlow: 0xfacc15,
    },
  },
  earth_guardian: {
    bossId: 'earth_guardian',
    archetype: 'underground_worm',
    variant: 'stone_armored_worm',
    visualTemplateId: 'rig_earth_worm',
    pixelScale: 1,
    anatomyTag: 'rig_hinged_pincer_mandibles_tight_armored_segments_drill_tail',
    palette: {
      outline: 0x1a1216,
      deepShadow: 0x382422,
      shadow: 0x633d28,
      main: 0x996238,
      highlight: 0xd19754,
      bright: 0xf5d69b,
      secondaryShadow: 0x2e313d,
      secondaryMain: 0x656c7a,
      secondaryLight: 0xd9e0eb,
      accentDark: 0x047857,
      accentMain: 0x34d399,
      accentBright: 0xd1fae5,
      glow: 0x6ee7b7,
      enrageGlow: 0xfacc15,
    },
  },
  echo_fire_guardian: {
    bossId: 'echo_fire_guardian',
    archetype: 'ash_knight',
    variant: 'obsidian_ash_knight',
    visualTemplateId: 'rig_ash_knight',
    pixelScale: 1,
    anatomyTag: 'rig_striding_greaves_burning_cape_broken_crown_pivoting_ember_greatsword',
    palette: {
      outline: 0x100c18,
      deepShadow: 0x1f1b2e,
      shadow: 0x363447,
      main: 0x525263,
      highlight: 0x838494,
      bright: 0xdbe0ea,
      secondaryShadow: 0x6b121c,
      secondaryMain: 0xb91c1c,
      secondaryLight: 0xf87171,
      accentDark: 0xc2410c,
      accentMain: 0xf97316,
      accentBright: 0xfef08a,
      glow: 0xf97316,
      enrageGlow: 0xfef08a,
    },
  },
  fire_guardian: {
    bossId: 'fire_guardian',
    archetype: 'phoenix',
    variant: 'flame_phoenix',
    visualTemplateId: 'rig_flame_phoenix',
    pixelScale: 1,
    anatomyTag: 'rig_raptor_body_shoulder_socketed_flame_wings_flowing_plume_tail',
    palette: {
      outline: 0x2d0a12,
      deepShadow: 0x6e1418,
      shadow: 0xb83214,
      main: 0xf26716,
      highlight: 0xfba826,
      bright: 0xfff3a3,
      secondaryShadow: 0x881327,
      secondaryMain: 0xe11d48,
      secondaryLight: 0xfda4af,
      accentDark: 0xb45309,
      accentMain: 0xfacc15,
      accentBright: 0xffffff,
      glow: 0xfef08a,
      enrageGlow: 0xffffff,
    },
  },
  air_guardian: {
    bossId: 'air_guardian',
    archetype: 'storm_griffin',
    variant: 'storm_griffin',
    visualTemplateId: 'rig_storm_griffin',
    pixelScale: 1,
    anatomyTag: 'rig_eagle_head_gold_chest_shoulder_socketed_wings_lion_legs_tail',
    palette: {
      outline: 0x121c33,
      deepShadow: 0x344666,
      shadow: 0x647a9e,
      main: 0xaabbd4,
      highlight: 0xe1ecfa,
      bright: 0xffffff,
      secondaryShadow: 0x854d0e,
      secondaryMain: 0xeab308,
      secondaryLight: 0xfef08a,
      accentDark: 0x0369a1,
      accentMain: 0x38bdf8,
      accentBright: 0xe0f2fe,
      glow: 0x38bdf8,
      enrageGlow: 0xfef08a,
    },
  },
  lord_of_ancient_balance: {
    bossId: 'lord_of_ancient_balance',
    archetype: 'celestial_dragon',
    variant: 'imperial_celestial_dragon',
    visualTemplateId: 'rig_celestial_dragon',
    pixelScale: 1,
    anatomyTag: 'rig_antlered_head_hinged_jaw_swaying_whiskers_scaled_segments_claws_tail',
    palette: {
      outline: 0x091633,
      deepShadow: 0x0c3d59,
      shadow: 0x0b7b7d,
      main: 0x14b89f,
      highlight: 0x62f2cf,
      bright: 0xe6fff9,
      secondaryShadow: 0x92400e,
      secondaryMain: 0xf5b818,
      secondaryLight: 0xfef9c3,
      accentDark: 0xc2410c,
      accentMain: 0xf97316,
      accentBright: 0xfef08a,
      glow: 0xfef08a,
      enrageGlow: 0xffffff,
    },
  },

  // === PACK 2 (9–15): ARTICULATED MULTI-PART 1:1 PIXEL RIGS ===
  echo_earth_guardian: {
    bossId: 'echo_earth_guardian',
    archetype: 'magma_crystal_golem',
    variant: 'magma_crystal_golem',
    visualTemplateId: 'rig_magma_crystal_golem',
    pixelScale: 1,
    anatomyTag: 'rig_basalt_torso_gold_ember_core_twin_floating_fists_3_orbiting_crystals',
    palette: {
      outline: 0x181110,
      deepShadow: 0x29201e,
      shadow: 0x3f3430,
      main: 0x574a44,
      highlight: 0x7c6d66,
      bright: 0xb8aba4,
      secondaryShadow: 0x9a3412,
      secondaryMain: 0xf97316,
      secondaryLight: 0xfdba74,
      accentDark: 0xb45309,
      accentMain: 0xfacc15,
      accentBright: 0xfef9c3,
      glow: 0xf97316,
      enrageGlow: 0xfef08a,
    },
  },
  echo_air_guardian: {
    bossId: 'echo_air_guardian',
    archetype: 'spirit_lightning_tiger',
    variant: 'spirit_lightning_tiger',
    visualTemplateId: 'rig_spirit_lightning_tiger',
    pixelScale: 1,
    anatomyTag: 'rig_armored_feline_electric_mane_4_galloping_legs_whip_tail',
    palette: {
      outline: 0x121030,
      deepShadow: 0x1e2559,
      shadow: 0x0e7490,
      main: 0x22d3ee,
      highlight: 0x67e8f9,
      bright: 0xecfeff,
      secondaryShadow: 0x4c1d95,
      secondaryMain: 0x8b5cf6,
      secondaryLight: 0xddd6fe,
      accentDark: 0x0284c7,
      accentMain: 0x38bdf8,
      accentBright: 0xffffff,
      glow: 0xa5f3fc,
      enrageGlow: 0xfef08a,
    },
  },
  frost_lord: {
    bossId: 'frost_lord',
    archetype: 'frost_lich',
    variant: 'frost_lich_sovereign',
    visualTemplateId: 'rig_frost_lich',
    pixelScale: 1,
    anatomyTag: 'rig_ice_crowned_skull_tattered_cloak_ice_pauldrons_rune_staff',
    palette: {
      outline: 0x0a1930,
      deepShadow: 0x14335c,
      shadow: 0x1d5f9e,
      main: 0x38bdf8,
      highlight: 0x7dd3fc,
      bright: 0xf0f9ff,
      secondaryShadow: 0x1e293b,
      secondaryMain: 0x475569,
      secondaryLight: 0xcbd5e1,
      accentDark: 0x0369a1,
      accentMain: 0x67e8f9,
      accentBright: 0xffffff,
      glow: 0x67e8f9,
      enrageGlow: 0xfef08a,
    },
  },
  storm_titan: {
    bossId: 'storm_titan',
    archetype: 'armored_lightning_titan',
    variant: 'armored_lightning_titan',
    visualTemplateId: 'rig_armored_lightning_titan',
    pixelScale: 1,
    anatomyTag: 'rig_horned_war_helm_armored_torso_billowing_cape_colossal_storm_hammer',
    palette: {
      outline: 0x0e1634,
      deepShadow: 0x1e293b,
      shadow: 0x334155,
      main: 0x64748b,
      highlight: 0x94a3b8,
      bright: 0xf1f5f9,
      secondaryShadow: 0x1d4ed8,
      secondaryMain: 0x3b82f6,
      secondaryLight: 0x93c5fd,
      accentDark: 0xb45309,
      accentMain: 0xfacc15,
      accentBright: 0xfef9c3,
      glow: 0xfef08a,
      enrageGlow: 0xffffff,
    },
  },
  void_eye_devourer: {
    bossId: 'void_eye_devourer',
    archetype: 'cosmic_void_eye',
    variant: 'cosmic_void_eye',
    visualTemplateId: 'rig_cosmic_void_eye',
    pixelScale: 1,
    anatomyTag: 'rig_giant_cosmic_eyeball_tracking_pupil_optical_tendrils_phase2_fanged_maw',
    palette: {
      outline: 0x150826,
      deepShadow: 0x2e1065,
      shadow: 0x581c87,
      main: 0x7e22ce,
      highlight: 0xc084fc,
      bright: 0xfaf5ff,
      secondaryShadow: 0x881337,
      secondaryMain: 0xe11d48,
      secondaryLight: 0xfda4af,
      accentDark: 0x9f1239,
      accentMain: 0xf43f5e,
      accentBright: 0xffe4e6,
      glow: 0xf5d0fe,
      enrageGlow: 0xf43f5e,
    },
  },
  crimson_pharaoh: {
    bossId: 'crimson_pharaoh',
    archetype: 'ancient_crimson_pharaoh',
    variant: 'ancient_crimson_pharaoh',
    visualTemplateId: 'rig_ancient_crimson_pharaoh',
    pixelScale: 1,
    anatomyTag: 'rig_gold_navy_nemes_headdress_ruby_eyes_linen_wraps_ruby_sun_staff',
    palette: {
      outline: 0x2c0e08,
      deepShadow: 0x1e293b,
      shadow: 0x9a3412,
      main: 0xeab308,
      highlight: 0xfde047,
      bright: 0xfef9c3,
      secondaryShadow: 0x7f1d1d,
      secondaryMain: 0xdc2626,
      secondaryLight: 0xf87171,
      accentDark: 0x991b1b,
      accentMain: 0xef4444,
      accentBright: 0xfef08a,
      glow: 0xf43f5e,
      enrageGlow: 0xfef08a,
    },
  },
  abyss_sovereign: {
    bossId: 'abyss_sovereign',
    archetype: 'abyss_demon_lord',
    variant: 'abyss_demon_lord',
    visualTemplateId: 'rig_abyss_demon_lord',
    pixelScale: 1,
    anatomyTag: 'rig_shattered_horns_rotating_void_core_shoulder_hinged_demon_wings_claws',
    palette: {
      outline: 0x100720,
      deepShadow: 0x231044,
      shadow: 0x4c1d95,
      main: 0x6d28d9,
      highlight: 0x9333ea,
      bright: 0xd8b4fe,
      secondaryShadow: 0x0f766e,
      secondaryMain: 0x2dd4bf,
      secondaryLight: 0x99f6e4,
      accentDark: 0xa21caf,
      accentMain: 0xe879f9,
      accentBright: 0xfdf4ff,
      glow: 0xe879f9,
      enrageGlow: 0x2dd4bf,
    },
  },
};

export function getBossPixelAnatomyConfig(bossId: string): BossPixelAnatomyConfig {
  const exact = BOSS_PIXEL_ANATOMY_BY_ID[bossId];
  if (exact) return exact;
  const profile = getBossFantasticProfile(bossId);
  return BOSS_PIXEL_ANATOMY_BY_ID[profile.bossId] ?? BOSS_PIXEL_ANATOMY_BY_ID.water_guardian;
}

const BUNDLE_CACHE = new Map<string, BossPixelSpriteBundle>();

function toAsciiPalette(cfg: BossPixelAnatomyConfig, enraged: boolean): AsciiPixelPalette {
  const p = cfg.palette;
  const eyeColor = enraged ? p.enrageGlow : p.glow;
  const glowColor = enraged ? p.enrageGlow : p.accentMain;
  return {
    o: p.outline,
    '1': p.deepShadow,
    '2': p.shadow,
    '3': p.main,
    '4': p.highlight,
    '5': p.bright,
    a: p.secondaryShadow,
    b: p.secondaryMain,
    c: p.secondaryLight,
    w: p.accentBright,
    e: eyeColor,
    g: glowColor,
    h: 0xffffff,
    j: p.shadow,
    k: p.main,
    l: p.highlight,
  };
}

/**
 * Generates (and caches) the complete 1:1 world-pixel articulated rig bundle
 * for ALL 15/15 existing bosses (Pack 1: 1–8 + Pack 2: 9–15).
 * Every single boss uses `kind: 'rig'`, `pixelScale: 1`, and unique `rig_*` IDs.
 */
export function buildBossPixelSpriteBundle(bossId: string): BossPixelSpriteBundle {
  const cfg = getBossPixelAnatomyConfig(bossId);
  const cached = BUNDLE_CACHE.get(cfg.bossId);
  if (cached) {
    return cached;
  }

  const normalPal = toAsciiPalette(cfg, false);
  const enragedPal = toAsciiPalette(cfg, true);

  let bundle: BossRigSpriteFrameSet;

  if (isPack2BossId(cfg.bossId)) {
    const baked: BakedPack2RigBundle = bakePack2RigBundle(cfg.bossId, normalPal, enragedPal);
    bundle = {
      kind: 'rig',
      bossId: cfg.bossId,
      variant: cfg.variant,
      rigId: baked.rigId,
      pixelScale: 1,
      normalParts: baked.normalParts,
      enragedParts: baked.enragedParts,
    };
  } else {
    const pack1Id = isPack1RigBossId(cfg.bossId) ? cfg.bossId : 'water_guardian';
    const baked: BakedPack1RigBundle = bakePack1RigBundle(pack1Id, normalPal, enragedPal);
    bundle = {
      kind: 'rig',
      bossId: cfg.bossId,
      variant: cfg.variant,
      rigId: baked.rigId,
      pixelScale: 1,
      normalParts: baked.normalParts,
      enragedParts: baked.enragedParts,
    };
  }

  BUNDLE_CACHE.set(cfg.bossId, bundle);
  return bundle;
}
