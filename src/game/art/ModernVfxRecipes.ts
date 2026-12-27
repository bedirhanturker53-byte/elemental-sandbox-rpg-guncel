import { ART_PALETTE, ART_TEXTURE_KEYS } from './ArtPalette';
import type { SvgTextureRecipe } from './svgTextureLogic';

/**
 * Pure v5.0.0 Modern VFX SVG Recipes (ADD-blend halos, crescent smear arcs,
 * claw slash arcs, molten cleave arcs, impact star bursts, lightning spears, lava fissures).
 * Zero Phaser/DOM imports at definition time — 100% unit-testable.
 */
export function getModernVfxSvgRecipes(): readonly SvgTextureRecipe[] {
  const { ink, stormGriffin, ashKnight } = ART_PALETTE;

  return [
    {
      key: ART_TEXTURE_KEYS.VFX_SOFT_HALO,
      width: 64,
      height: 64,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <defs>
          <radialGradient id="haloGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="28%" stop-color="#bae6fd" stop-opacity="0.62"/>
            <stop offset="62%" stop-color="#38bdf8" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="30" fill="url(#haloGrad)"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 1, w * 0.5, h * 0.5, w * 0.48);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.35, 'rgba(186,230,253,0.55)');
        g.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_SMEAR_SWORD,
      width: 64,
      height: 64,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
        <defs>
          <linearGradient id="swSmear" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.06"/>
            <stop offset="45%" stop-color="#7dd3fc" stop-opacity="0.72"/>
            <stop offset="82%" stop-color="#f8fafc" stop-opacity="0.98"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.92"/>
          </linearGradient>
        </defs>
        <path d="M 10 8 C 42 4, 60 22, 56 46 C 52 56, 36 60, 20 56 C 36 53, 46 44, 46 31 C 46 19, 34 12, 10 8 Z" fill="url(#swSmear)"/>
        <path d="M 18 11 C 42 9, 55 24, 51 44 C 48 51, 39 55, 29 55 C 40 51, 47 43, 47 32 C 47 21, 36 14, 18 11 Z" fill="${ink.whiteCore}" fill-opacity="0.88"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.fillStyle = 'rgba(186,230,253,0.85)';
        ctx.beginPath();
        ctx.arc(w * 0.38, h * 0.5, w * 0.44, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.arc(w * 0.3, h * 0.5, w * 0.34, Math.PI * 0.42, -Math.PI * 0.42, true);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_SMEAR_CLAW,
      width: 84,
      height: 84,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84">
        <defs>
          <linearGradient id="clawGrad" x1="10%" y1="10%" x2="90%" y2="90%">
            <stop offset="0%" stop-color="${stormGriffin.lightningCyan}" stop-opacity="0.1"/>
            <stop offset="50%" stop-color="${stormGriffin.lightningElectric}" stop-opacity="0.88"/>
            <stop offset="92%" stop-color="${stormGriffin.lightningCore}" stop-opacity="1"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0.8"/>
          </linearGradient>
        </defs>
        <path d="M 14 14 C 48 12, 72 30, 70 58 C 60 36, 42 22, 14 14 Z" fill="url(#clawGrad)"/>
        <path d="M 8 28 C 44 26, 66 44, 62 72 C 52 48, 36 34, 8 28 Z" fill="url(#clawGrad)"/>
        <path d="M 24 6 C 56 8, 78 24, 78 46 C 68 28, 50 14, 24 6 Z" fill="${stormGriffin.lightningCore}" fill-opacity="0.92"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.strokeStyle = stormGriffin.lightningElectric;
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i += 1) {
          ctx.lineWidth = Math.max(3, w * 0.055);
          ctx.beginPath();
          ctx.arc(w * 0.32 + i * w * 0.06, h * 0.52 + i * h * 0.06, w * 0.38, -0.9, 0.85);
          ctx.stroke();
        }
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_SMEAR_MOLTEN,
      width: 112,
      height: 112,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 112">
        <defs>
          <linearGradient id="moltSmear" x1="10%" y1="5%" x2="90%" y2="95%">
            <stop offset="0%" stop-color="${ashKnight.emberDeep}" stop-opacity="0.08"/>
            <stop offset="38%" stop-color="${ashKnight.emberMid}" stop-opacity="0.82"/>
            <stop offset="76%" stop-color="${ashKnight.emberBright}" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="${ashKnight.emberCore}" stop-opacity="1"/>
          </linearGradient>
        </defs>
        <path d="M 16 10 C 70 4, 106 36, 98 82 C 90 100, 62 108, 30 102 C 60 95, 78 78, 78 54 C 78 30, 56 16, 16 10 Z" fill="url(#moltSmear)"/>
        <path d="M 28 15 C 70 12, 98 38, 91 78 C 84 91, 64 98, 46 96 C 68 88, 82 74, 82 54 C 82 34, 62 20, 28 15 Z" fill="${ashKnight.emberCore}" fill-opacity="0.92"/>
        <circle cx="88" cy="30" r="3" fill="${ashKnight.emberBright}"/>
        <circle cx="98" cy="64" r="2.6" fill="${ashKnight.emberCore}"/>
        <circle cx="72" cy="96" r="2.4" fill="${ashKnight.emberMid}"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.fillStyle = ashKnight.emberMid;
        ctx.beginPath();
        ctx.arc(w * 0.38, h * 0.5, w * 0.45, -1.35, 1.35);
        ctx.arc(w * 0.28, h * 0.5, w * 0.32, 1.25, -1.25, true);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_IMPACT_STAR,
      width: 48,
      height: 48,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
        <defs>
          <radialGradient id="impStar" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
            <stop offset="45%" stop-color="#fef08a" stop-opacity="0.88"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <path d="M 24 2 L 28 19 L 46 24 L 28 29 L 24 46 L 20 29 L 2 24 L 20 19 Z" fill="url(#impStar)"/>
        <path d="M 24 9 L 26.5 21.5 L 39 24 L 26.5 26.5 L 24 39 L 21.5 26.5 L 9 24 L 21.5 21.5 Z" fill="#ffffff"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, 2);
        ctx.lineTo(w * 0.6, h * 0.4);
        ctx.lineTo(w - 2, h * 0.5);
        ctx.lineTo(w * 0.6, h * 0.6);
        ctx.lineTo(w * 0.5, h - 2);
        ctx.lineTo(w * 0.4, h * 0.6);
        ctx.lineTo(2, h * 0.5);
        ctx.lineTo(w * 0.4, h * 0.4);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_LIGHTNING_SPEAR,
      width: 64,
      height: 24,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 24">
        <defs>
          <linearGradient id="boltSp" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stop-color="${stormGriffin.lightningCyan}" stop-opacity="0.1"/>
            <stop offset="45%" stop-color="${stormGriffin.lightningCyan}" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="${stormGriffin.lightningCore}" stop-opacity="1"/>
          </linearGradient>
        </defs>
        <path d="M 2 12 L 20 8 L 24 11 L 42 5 L 62 12 L 42 19 L 24 13 L 20 16 Z" fill="url(#boltSp)" stroke="${ink.outline}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M 10 12 L 38 9.5 L 57 12 L 38 14.5 Z" fill="#ffffff"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.fillStyle = stormGriffin.lightningCyan;
        ctx.beginPath();
        ctx.moveTo(2, h * 0.5);
        ctx.lineTo(w * 0.68, h * 0.18);
        ctx.lineTo(w - 2, h * 0.5);
        ctx.lineTo(w * 0.68, h * 0.82);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      key: ART_TEXTURE_KEYS.VFX_LAVA_FISSURE,
      width: 44,
      height: 68,
      scale: 2,
      category: 'vfx',
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 68">
        <defs>
          <linearGradient id="fissureGrad" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stop-color="${ashKnight.emberCore}" stop-opacity="0.96"/>
            <stop offset="35%" stop-color="${ashKnight.emberBright}" stop-opacity="0.94"/>
            <stop offset="75%" stop-color="${ashKnight.emberMid}" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="${ashKnight.emberDeep}" stop-opacity="0.25"/>
          </linearGradient>
        </defs>
        <path d="M 22 4 L 30 22 L 25 26 L 35 46 L 28 64 L 16 64 L 9 46 L 19 28 L 14 20 Z" fill="url(#fissureGrad)" stroke="${ink.outline}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M 22 10 L 26 26 L 29 48 L 22 60 L 15 48 L 18 28 Z" fill="${ashKnight.emberCore}" fill-opacity="0.88"/>
      </svg>`,
      drawFallback: (ctx, w, h) => {
        ctx.fillStyle = ashKnight.emberMid;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, 4);
        ctx.lineTo(w * 0.82, h * 0.72);
        ctx.lineTo(w * 0.65, h - 2);
        ctx.lineTo(w * 0.35, h - 2);
        ctx.lineTo(w * 0.18, h * 0.72);
        ctx.closePath();
        ctx.fill();
      },
    },
  ];
}
