import {
  stampAsciiMatrix,
  type AsciiPixelPalette,
  type PixelPlotTarget,
} from './BossPixelMatricesPack1';

/**
 * v4.7.6 Terraria-Grade Hard Pixel-Art Rig Parts — Pack 2 (Bosses 9–15).
 *
 * STRICT TERRARIA PIXEL-ART RULES:
 * - Zero gradients, zero pillow shading, zero soft circles/ellipses, zero Bayer checkerboard noise.
 * - Sharp angular silhouettes, crisp directional top-left cel shading (hue-shifted 5-step ramps),
 *   and continuous 1px dark internal linework (`o`) for cracks, armor seams, veins, fangs, and ribs.
 * - Rendered at strict 1:1 world pixel density (`scale = 1`, `FilterMode.NEAREST`).
 */

export const PACK2_BOSS_IDS = [
  'echo_earth_guardian', // 9: Magma Kristal Golemi
  'echo_air_guardian', // 10: Ruh Yıldırım Kaplanı
  'frost_lord', // 11: Buzul Lich'i
  'storm_titan', // 12: Zırhlı Yıldırım Titanı
  'void_eye_devourer', // 13: Kozmik Hiçlik Gözü (Faz 1 Göz -> Faz 2 Dişli Ağız)
  'crimson_pharaoh', // 14: Antik Kızıl Firavun
  'abyss_sovereign', // 15: Uçurum İblis Lordu
] as const;

export type Pack2BossId = (typeof PACK2_BOSS_IDS)[number];

export function isPack2BossId(bossId: string): bossId is Pack2BossId {
  return (PACK2_BOSS_IDS as readonly string[]).includes(bossId);
}

export interface ArticulatedPartSpec {
  readonly partId: string;
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly matrix: readonly string[];
}

export interface BossRigPartBundleSpec {
  readonly bossId: Pack2BossId;
  readonly rigId: string;
  readonly parts: readonly ArticulatedPartSpec[];
}

function mirrorMatrixHorizontal(matrix: readonly string[]): readonly string[] {
  return matrix.map((row) => row.split('').reverse().join(''));
}

function buildPartBuffer(
  width: number,
  height: number,
  matrix: readonly string[],
  palette: AsciiPixelPalette
): {
  readonly rgba: Uint8ClampedArray;
  readonly opaquePixelCount: number;
  readonly outlinePixelCount: number;
} {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const target: PixelPlotTarget = {
    setPixel(x: number, y: number, color: number, alpha: number = 255): void {
      if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0) return;
      const idx = (y * width + x) * 4;
      const r = (color >> 16) & 0xff;
      const g = (color >> 8) & 0xff;
      const b = color & 0xff;
      if (alpha >= 255 || rgba[idx + 3] === 0) {
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = alpha;
      } else {
        const srcA = alpha / 255;
        const invA = 1 - srcA;
        rgba[idx] = Math.round(r * srcA + rgba[idx] * invA);
        rgba[idx + 1] = Math.round(g * srcA + rgba[idx + 1] * invA);
        rgba[idx + 2] = Math.round(b * srcA + rgba[idx + 2] * invA);
        rgba[idx + 3] = Math.min(255, Math.round(alpha + rgba[idx + 3] * invA));
      }
    },
  };

  const maxRowWidth = matrix.reduce((acc, row) => Math.max(acc, row.length), 0);
  const ox = Math.floor((width - maxRowWidth) / 2);
  const oy = Math.floor((height - matrix.length) / 2);
  stampAsciiMatrix(target, ox, oy, matrix, palette);

  // Automatic 1px non-black hue-shifted outline pass around exterior silhouette pixels
  const outlineCol = palette.o;
  const or = (outlineCol >> 16) & 0xff;
  const og = (outlineCol >> 8) & 0xff;
  const ob = outlineCol & 0xff;
  const toOutline: number[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] > 0) continue;
      const hasOpaqueNeighbor =
        (x > 0 && rgba[idx - 4 + 3] >= 110) ||
        (x < width - 1 && rgba[idx + 4 + 3] >= 110) ||
        (y > 0 && rgba[idx - width * 4 + 3] >= 110) ||
        (y < height - 1 && rgba[idx + width * 4 + 3] >= 110);
      if (hasOpaqueNeighbor) {
        toOutline.push(idx);
      }
    }
  }

  for (const idx of toOutline) {
    rgba[idx] = or;
    rgba[idx + 1] = og;
    rgba[idx + 2] = ob;
    rgba[idx + 3] = 255;
  }

  let opaquePixelCount = 0;
  let outlinePixelCount = toOutline.length;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] > 0) {
      opaquePixelCount += 1;
      if (rgba[i] === or && rgba[i + 1] === og && rgba[i + 2] === ob) {
        outlinePixelCount += 1;
      }
    }
  }

  return { rgba, opaquePixelCount, outlinePixelCount };
}

/**
 * v4.7.6 Terraria Hard-Edge Pixel Refinement (ZERO pillow-rounding, ZERO erased seams!):
 * - Expands hand-authored matrices to crisp 1:1 world pixel density matching the hero & terrain.
 * - Preserves sharp 90° stone/armor/spike corners (NO soft Scale2x balloon rounding on silhouettes).
 * - Keeps continuous crisp 1px dark internal linework (`o`) intact along cracks, plates, and ribs.
 * - Applies crisp 1px directional top-left warm rim highlight (`4`/`5`) and bottom-right cool cel
 *   shadow (`1`) so every block/plate reads with unmistakable Terraria hard-edged depth.
 */
export function refineArticulatedPixelGrid(matrix: readonly string[]): readonly string[] {
  const h = matrix.length;
  const w = matrix.reduce((acc, row) => Math.max(acc, row.length), 0);
  if (h === 0 || w === 0) return [];

  const at = (r: number, c: number): string =>
    r >= 0 && r < h && c >= 0 && c < matrix[r].length ? (matrix[r][c] ?? '.') : '.';

  const out: string[][] = Array.from({ length: h * 2 }, () =>
    Array.from({ length: w * 2 }, () => '.')
  );

  for (let r = 0; r < h; r += 1) {
    for (let c = 0; c < w; c += 1) {
      const p = at(r, c);
      if (p === '.' || p === ' ') continue;

      const u = at(r - 1, c);
      const d = at(r + 1, c);
      const l = at(r, c - 1);
      const ri = at(r, c + 1);

      let tl = p;
      let tr = p;
      let bl = p;
      let br = p;

      const isTopExposed = u === '.' || u === 'o';
      const isLeftExposed = l === '.' || l === 'o';
      const isBottomExposed = d === '.' || d === 'o';
      const isRightExposed = ri === '.' || ri === 'o';

      // Keep dark 'o' cracks/seams sharp at 1px where interior fill meets them, while NEVER breaking connectivity
      if (p === 'o') {
        const isInteriorSeam = u !== '.' && d !== '.' && l !== '.' && ri !== '.';
        if (isInteriorSeam) {
          // Preserve a solid continuous 1px dark seam on the top/left edge and let lit fill peek on br
          if (ri !== 'o' && d !== 'o') {
            br = ri;
          }
        } else {
          // Exterior outline: trim inner corner only when surrounded by solid fill so outline stays crisp 1px
          if (u === '.' && l === '.' && ri !== '.' && d !== '.') {
            tl = '.';
          } else if (u === '.' && ri === '.' && l !== '.' && d !== '.') {
            tr = '.';
          } else if (d === '.' && l === '.' && ri !== '.' && u !== '.') {
            bl = '.';
          } else if (d === '.' && ri === '.' && l !== '.' && u !== '.') {
            br = '.';
          }
        }
      } else if (p === '3' || p === '4' || p === '2') {
        // Directional top-left Terraria light source: sharp 1px specular rim on top-left exposed edges
        if (isTopExposed && isLeftExposed) {
          tl = p === '4' ? '5' : p === '3' ? '4' : '3';
        } else if (isTopExposed && p === '4') {
          tl = '5';
          tr = '5';
        }
        // Directional bottom-right hard cel shadow step (never pillowed!)
        if (isBottomExposed && isRightExposed) {
          br = p === '4' ? '3' : p === '3' ? '2' : '1';
        } else if (isBottomExposed && p === '2') {
          bl = '1';
          br = '1';
        }
      } else if (p === 'b' && isTopExposed) {
        tl = 'c';
      }

      out[r * 2][c * 2] = tl;
      out[r * 2][c * 2 + 1] = tr;
      out[r * 2 + 1][c * 2] = bl;
      out[r * 2 + 1][c * 2 + 1] = br;
    }
  }

  return out.map((row) => row.join(''));
}

// =============================================================================
// 9) ECHO EARTH GUARDIAN -> MAGMA KRİSTAL GOLEMİ (Terraria Golem squared cracked basalt + ember rune + fists + crystals)
// =============================================================================
const GOLEM_TORSO_MAT: readonly string[] = [
  '....oooooooooooooooo....',
  '..oo5444333333222111oo..',
  '.o544333o333322o211112o.',
  'o5433322o433322o2211112o',
  'o4433222o3oaaaoo2111112o',
  'o433222o3oagggao2o11112o',
  'o43322ooaghwhhgaoo11112o',
  'o332222oaghwhhgao211111o',
  'o332222ooaggggaoo211111o',
  '.o3222o22o3oao32o21111o.',
  '.o322o3322o333222o1111o.',
  '..o22o22222o2222o1111o..',
  '..o222o22gg2o22o11111o..',
  '...o222oo222ooo11111o...',
  '...o22111ooooo111111o...',
  '...o32111o...o111111o...',
  '...o32111o...o111111o...',
  '...o22111o...o111111o...',
  '..oo43211o...o111122oo..',
  '..o432211o...o1112211o..',
  '..oooooooo...ooooooooo..',
];

const GOLEM_HEAD_MAT: readonly string[] = [
  '.oo............oo.',
  'o54o..oooooo..o32o',
  'o543oo544332oo221o',
  '.o43344333222211o.',
  '.o433322o2222111o.',
  'o432ooooooooo1111o',
  'o32oeeghhhgeeo111o',
  'o322ooooooooo1111o',
  '.o3222o222o11111o.',
  '..o222222211111o..',
  '...oooooooooooo...',
];

const GOLEM_FIST_MAT: readonly string[] = [
  '..oooooooooooo..',
  '.o544433322211o.',
  'o5433o22gg22o11o',
  'o4332o2ghhg2o11o',
  'o43322oo22oo111o',
  'o33222222211111o',
  'o3222o222o22111o',
  'o3222o222o21111o',
  'o2222o222o11111o',
  '.o221o221o1111o.',
  '..oooooooooooo..',
];

const GOLEM_CRYSTAL_MAT: readonly string[] = [
  '....oo....',
  '...o5ho...',
  '..o5ghho..',
  '.o5gghhgo.',
  'o4gghhggao',
  '.o3aggago.',
  '..o2aago..',
  '...o2ao...',
  '....oo....',
];

// =============================================================================
// 10) ECHO AIR GUARDIAN -> RUH YILDIRIM KAPLANI (Angular armored feline, 4 legs, jagged mane, lightning tail)
// =============================================================================
const TIGER_TORSO_MAT: readonly string[] = [
  '....oooo..ooooooooo...........',
  '..oo5443oo544433322oooo.......',
  '.o54433o334433o22333222ooo....',
  'o543322o334332o22233222112oo..',
  'o443222233322222233221111112o.',
  '.o43222o222222o2222211111112o.',
  '..o332222221111111111111112o..',
  '...o221111oooooooooo111112o...',
  '....oooooo..........oooooo....',
];

const TIGER_HEAD_MAT: readonly string[] = [
  '.oo..........oo...',
  'o54o........o43o..',
  'o543oo....oo321o..',
  '.o5443333343211oo.',
  'o5433o2233o221112o',
  'o432oeeo22oeeo112o',
  'o4322oo2222oo2111o',
  'o3322224432222111o',
  '.o3222owwwwo2211o.',
  '..o222o1111o211o..',
  '...o222wwww211o...',
  '....oooooooooo....',
];

const TIGER_LEG_MAT: readonly string[] = [
  '.oooooo.',
  'o543321o',
  'o433211o',
  '.o3221o.',
  '.o3211o.',
  'o43211o.',
  'o5w2w1o.',
  'ooooooo.',
];

const TIGER_TAIL_MAT: readonly string[] = [
  '............oo..',
  '...........o5ho.',
  '..........o5gho.',
  '.........o432o..',
  '.......oo432o...',
  '.....oo3321o....',
  '...oo3221oo.....',
  '.oo2211oo.......',
  'o221ooo.........',
  'oooo............',
];

// =============================================================================
// 11) FROST LORD -> BUZUL LİCH'İ (Jagged ice-crowned skull, tattered sharp cloak, spiked pauldrons, crystal staff)
// =============================================================================
const LICH_CLOAK_MAT: readonly string[] = [
  '.....oooooooooo.....',
  '...oo5443333221oo...',
  '..o44332222211112o..',
  '.o43322o333o111112o.',
  '.o3322o3ggg3o11112o.',
  'o33222o3ghg3o111112o',
  'o322222o333o1111112o',
  'o322211ooooo1111112o',
  'o222111122211111112o',
  'o221112233322111112o',
  'o21112o22322o111112o',
  'o2112o.o222o.o11112o',
  'o212o..o221o..o1112o',
  '.o1o...o211o...o11o.',
  '.oo....o111o....oo..',
  '........o1o.........',
  '.........o..........',
];

const LICH_HEAD_MAT: readonly string[] = [
  '.oo.....oo.....oo.',
  'o5ho...o5ho...o5ho',
  'o454o.o4554o.o454o',
  '.o443oo4554oo344o.',
  '.o43344455443322o.',
  '..o332222222211o..',
  '.o4wwwww22wwwww2o.',
  '.o4wwoeeooeeoww2o.',
  '.o3www22oo22www2o.',
  '..o3ww222222ww2o..',
  '..o22wowooowow2o..',
  '...oo22wwww22oo...',
  '.....oooooooo.....',
];

const LICH_PAULDRON_MAT: readonly string[] = [
  '..oo......',
  '.o5ho.....',
  'o54544oo..',
  'o4334432o.',
  'o33223321o',
  '.o2221111o',
  '..ooooooo.',
];

const LICH_STAFF_MAT: readonly string[] = [
  '...oo...',
  '..o5ho..',
  '.o5ghho.',
  'o4gghggo',
  '.o5ghho.',
  '..o45o..',
  '.o4321o.',
  '..o32o..',
  '..o31o..',
  '..o32o..',
  '..o21o..',
  '..o32o..',
  '..o21o..',
  '..o21o..',
  '..o21o..',
  '..o32o..',
  '..o21o..',
  '...oo...',
];

// =============================================================================
// 12) STORM TITAN -> ZIRHLI YILDIRIM TİTANI (Squared war plate, horned helm, tattered storm cape, angular hammer)
// =============================================================================
const TITAN_CAPE_MAT: readonly string[] = [
  '...oooooooooooooo...',
  '..o33222222222211o..',
  '.o3221111111111121o.',
  '.o2211112222111111o.',
  'o221111223322111111o',
  'o211112211112211111o',
  'o211122111111221111o',
  'o211121111111121111o',
  'o211111112211111111o',
  'o21111o112211o11111o',
  '.o111o.o1111o.o111o.',
  '.o11o...o11o...o11o.',
  '..oo.....oo.....oo..',
];

const TITAN_TORSO_MAT: readonly string[] = [
  '.ooooooo....ooooooo.',
  'o5443322oooo2233445o',
  'o543322o4444o223344o',
  'o43322o43gg34o22333o',
  '.o3222o3ghhg3o2223o.',
  '..o322o33gg33o222o..',
  '..o3222o3333o2212o..',
  '..o22222oooo22111o..',
  '..o22aagggggaa111o..',
  '..o22222222222111o..',
  '.o332211oooo112211o.',
  '.o32211o....o11221o.',
  '.o32211o....o11221o.',
  '.o22111o....o11111o.',
  'o432211o....o112232o',
  'oooooooo....oooooooo',
];

const TITAN_HEAD_MAT: readonly string[] = [
  'oo..............oo',
  'o5oo..........oo5o',
  '.o54oo.oooo.oo45o.',
  '..o443o5444o334o..',
  '..o334433344322o..',
  '..o333222222221o..',
  '..o32oeehhheeo1o..',
  '..o322oooooooo1o..',
  '...o3223322111o...',
  '....oooooooooo....',
];

const TITAN_HAMMER_MAT: readonly string[] = [
  '.oooooooooooooo.',
  'o55443333334455o',
  'o5433gghhhhgg33o',
  'o433ghhhhhhhhg3o',
  'o4322gghhhhgg22o',
  '.o322222222221o.',
  '..oooooo33ooooo.',
  '.......o32o.....',
  '.......o31o.....',
  '.......o43o.....',
  '.......o31o.....',
  '.......o32o.....',
  '.......o43o.....',
  '.......o31o.....',
  '......o4321o....',
  '.......oooo.....',
];

// =============================================================================
// 13) VOID EYE DEVOURER -> KOZMİK HİÇLİK GÖZÜ (Terraria EoC crisp veined sclera + directional cel + jagged Phase 2 sawtooth maw)
// =============================================================================
const VOID_EYE_ORB_P1_MAT: readonly string[] = [
  '.......oooooooooo.......',
  '....ooo5444333221ooo....',
  '..oo5443a333222a1112oo..',
  '.o54433a22333222a11112o.',
  '.o54332a23444332a21111o.',
  'o5433222345554432221111o',
  'o44322a3455555443a21111o',
  'o4332a234555555432a1111o',
  'o4322223455555543221111o',
  'o3322223455555543221111o',
  'o3322a234555555432a1111o',
  'o32222a3455555443a21111o',
  'o3222222344444332211111o',
  '.o2222a223333322a11111o.',
  '.o22222a2222222a111111o.',
  '..oo2222111111111111oo..',
  '....ooo1111111111ooo....',
  '.......oooooooooo.......',
];

const VOID_EYE_PUPIL_MAT: readonly string[] = [
  '..oooooo..',
  '.oggggggo.',
  'ogghhhhggo',
  'ogghoohggo',
  'ogghoohggo',
  'ogghhhhggo',
  '.oggggggo.',
  '..oooooo..',
];

const VOID_EYE_ORB_P2_MAW_MAT: readonly string[] = [
  '.......oooooooooo.......',
  '....ooo5444333221ooo....',
  '..oo5443a333222a1112oo..',
  '.o5443322oooooo2211112o.',
  '.o54332oowowowwoo21111o.',
  'o54332oww1o1o1wwwo11111o',
  'o4432ow111gggg11wwo1111o',
  'o433ow111ghhhhg11wo1111o',
  'o432ow11ghhhhhhg1wo1111o',
  'o332ow11ghhhhhhg1wo1111o',
  'o332ow111ghhhhg11wo1111o',
  'o3222ow111gggg11wwo1111o',
  'o32222oww1o1o1wwwo11111o',
  '.o22222oowowowwoo11111o.',
  '.o2222a22oooooo2a11111o.',
  '..oo2222111111111111oo..',
  '....ooo1111111111ooo....',
  '.......oooooooooo.......',
];

const VOID_EYE_TENDRIL_MAT: readonly string[] = [
  '..........oo..',
  '........oo43o.',
  '......oo3221o.',
  '....oo2211oo..',
  '..oo2111oo....',
  'og211ooo......',
  'oooo..........',
];

// =============================================================================
// 14) CRIMSON PHARAOH -> ANTİK KIZIL FİRAVUN (Uniform-width Nemes headdress, sharp wraps, ruby sun staff)
// =============================================================================
const PHARAOH_WRAPS_MAT: readonly string[] = [
  '...oooooooooooooo...',
  '..o54433333333221o..',
  '.o4332222222222112o.',
  'o4322o22222222o1112o',
  'o322o.o222222o.o112o',
  'o32o..o332221o..o12o',
  '.o2o..o222211o..o1o.',
  '.o3o..o222211o..o2o.',
  'o43o..o221111o..o21o',
  'o32o..o21oo11o..o11o',
  '.oo...o2o..o1o...oo.',
  '......oo....oo......',
];

const PHARAOH_TORSO_MAT: readonly string[] = [
  '..oooooooooooo..',
  '.o554433332211o.',
  'o5432o3333o2111o',
  '.o432o4gg4o111o.',
  '..o32o4hh4o11o..',
  '..o322o44o111o..',
  '..o3222oo2111o..',
  '..o44aaaaaa21o..',
  '..o33aa55aa11o..',
  '..o22aa33aa11o..',
  '..o22aa22aa11o..',
  '..o22aaooaa11o..',
  '...oo22oo11oo...',
  '.....oooooo.....',
];

// Strictly uniform 16-column matrix (fixed v4.7.4/v4.7.5 ragged row bug!)
const PHARAOH_NEMES_MAT: readonly string[] = [
  '.......oo.......',
  '......o5ho......',
  '.....o5445o.....',
  '...oo54aa45oo...',
  '..o54aa44aa45o..',
  '.o544334433443o.',
  '.o4aa3oeeooee3o.',
  '.o4333o2222222o.',
  '.o4aa3o2233222o.',
  '.o3333o2222221o.',
  '.o3aa3oo2222oo1o',
  '..o333o.oooo.o1o',
  '...ooo........oo',
];

const PHARAOH_STAFF_MAT: readonly string[] = [
  '...oooo...',
  '..o5445o..',
  '.o54gg45o.',
  '.o4ghhg4o.',
  '.o54gg45o.',
  '..o5445o..',
  '...o43o...',
  '...o42o...',
  '...o32o...',
  '...o42o...',
  '...o31o...',
  '...o42o...',
  '...o31o...',
  '...o31o...',
  '...o42o...',
  '...o31o...',
  '....oo....',
];

// =============================================================================
// 15) ABYSS SOVEREIGN -> UÇURUM İBLİS LORDU (Shattered horns, sharp bat-rib wings L+R, angular void armor & claws)
// =============================================================================
const DEMON_WING_L_MAT: readonly string[] = [
  '....ooooooo.........',
  '..oo5443322oooo.....',
  '.o543322o222222ooo..',
  'o432211o2222222221o.',
  'o32211o221112222211o',
  'o3211o2211111122211o',
  'o221o22111111112211o',
  'o211o21112211111111o',
  'o21o2111o1122111111o',
  '.o2o211o.o11121111o.',
  '.o1o11o...o111111o..',
  '..oo1o.....o1111o...',
  '....o.......o11o....',
  '.............oo.....',
];

const DEMON_WING_R_MAT: readonly string[] = mirrorMatrixHorizontal(DEMON_WING_L_MAT);

const DEMON_TORSO_MAT: readonly string[] = [
  '.ooooooo....ooooooo.',
  'o5443322oooo2233221o',
  'o433222o3333o222211o',
  'o33222o211112o22111o',
  '.o322o21gggg12o111o.',
  '..o22o1ghhhhg1o11o..',
  '..o22o1ghhhhg1o11o..',
  '..o22o21gggg12o11o..',
  '...o222o2222o111o...',
  '...o2211oooo1111o...',
  '..o32211222211111o..',
  '..o22111o22o11111o..',
  '..o2211o.oo.o1111o..',
  '...o211o....o111o...',
  '...o21o......o11o...',
  '....oo........oo....',
];

const DEMON_HEAD_MAT: readonly string[] = [
  'oo................oo',
  'o5oo............oo4o',
  '.o54oo........oo32o.',
  '..o432oo.oo.oo221o..',
  '...o3222o43o2211o...',
  '...o322222222111o...',
  '...o22oeeooeeo11o...',
  '...o222oo22oo111o...',
  '....o222wwww111o....',
  '.....oo222211oo.....',
  '.......oooooo.......',
];

const DEMON_CLAW_MAT: readonly string[] = [
  '..oooooo..',
  '.o543321o.',
  'o4322gg21o',
  'o32222221o',
  'o22o22o21o',
  'owoo2woowo',
  'oo..oo..oo',
];

const DEMON_VOID_CORE_MAT: readonly string[] = [
  '...oo...',
  '..oggo..',
  '.oghhgo.',
  'oghhhhgo',
  'oghhhhgo',
  '.oghhgo.',
  '..oggo..',
  '...oo...',
];

export const PACK2_RIG_SPECS: Readonly<Record<Pack2BossId, BossRigPartBundleSpec>> = {
  echo_earth_guardian: {
    bossId: 'echo_earth_guardian',
    rigId: 'rig_magma_crystal_golem',
    parts: [
      { partId: 'torso', width: 26, height: 23, originX: 0.5, originY: 0.5, matrix: GOLEM_TORSO_MAT },
      { partId: 'head', width: 20, height: 13, originX: 0.5, originY: 0.72, matrix: GOLEM_HEAD_MAT },
      { partId: 'fist_l', width: 18, height: 13, originX: 0.5, originY: 0.5, matrix: GOLEM_FIST_MAT },
      { partId: 'fist_r', width: 18, height: 13, originX: 0.5, originY: 0.5, matrix: GOLEM_FIST_MAT },
      { partId: 'crystal', width: 12, height: 11, originX: 0.5, originY: 0.5, matrix: GOLEM_CRYSTAL_MAT },
    ],
  },
  echo_air_guardian: {
    bossId: 'echo_air_guardian',
    rigId: 'rig_spirit_lightning_tiger',
    parts: [
      { partId: 'torso', width: 32, height: 11, originX: 0.5, originY: 0.5, matrix: TIGER_TORSO_MAT },
      { partId: 'head', width: 20, height: 14, originX: 0.35, originY: 0.55, matrix: TIGER_HEAD_MAT },
      { partId: 'leg_fl', width: 10, height: 10, originX: 0.5, originY: 0.15, matrix: TIGER_LEG_MAT },
      { partId: 'leg_fr', width: 10, height: 10, originX: 0.5, originY: 0.15, matrix: TIGER_LEG_MAT },
      { partId: 'leg_bl', width: 10, height: 10, originX: 0.5, originY: 0.15, matrix: TIGER_LEG_MAT },
      { partId: 'leg_br', width: 10, height: 10, originX: 0.5, originY: 0.15, matrix: TIGER_LEG_MAT },
      { partId: 'tail', width: 18, height: 12, originX: 0.15, originY: 0.78, matrix: TIGER_TAIL_MAT },
    ],
  },
  frost_lord: {
    bossId: 'frost_lord',
    rigId: 'rig_frost_lich',
    parts: [
      { partId: 'cloak', width: 22, height: 19, originX: 0.5, originY: 0.25, matrix: LICH_CLOAK_MAT },
      { partId: 'head', width: 20, height: 15, originX: 0.5, originY: 0.65, matrix: LICH_HEAD_MAT },
      { partId: 'pauldron_l', width: 12, height: 9, originX: 0.75, originY: 0.55, matrix: LICH_PAULDRON_MAT },
      { partId: 'pauldron_r', width: 12, height: 9, originX: 0.25, originY: 0.55, matrix: LICH_PAULDRON_MAT },
      { partId: 'staff', width: 10, height: 20, originX: 0.5, originY: 0.68, matrix: LICH_STAFF_MAT },
    ],
  },
  storm_titan: {
    bossId: 'storm_titan',
    rigId: 'rig_armored_lightning_titan',
    parts: [
      { partId: 'cape', width: 22, height: 15, originX: 0.5, originY: 0.1, matrix: TITAN_CAPE_MAT },
      { partId: 'torso', width: 22, height: 18, originX: 0.5, originY: 0.5, matrix: TITAN_TORSO_MAT },
      { partId: 'head', width: 20, height: 12, originX: 0.5, originY: 0.7, matrix: TITAN_HEAD_MAT },
      { partId: 'hammer', width: 18, height: 18, originX: 0.5, originY: 0.86, matrix: TITAN_HAMMER_MAT },
    ],
  },
  void_eye_devourer: {
    bossId: 'void_eye_devourer',
    rigId: 'rig_cosmic_void_eye',
    parts: [
      { partId: 'orb_p1', width: 26, height: 20, originX: 0.5, originY: 0.5, matrix: VOID_EYE_ORB_P1_MAT },
      { partId: 'orb_p2', width: 26, height: 20, originX: 0.5, originY: 0.5, matrix: VOID_EYE_ORB_P2_MAW_MAT },
      { partId: 'pupil', width: 12, height: 10, originX: 0.5, originY: 0.5, matrix: VOID_EYE_PUPIL_MAT },
      { partId: 'tendril', width: 16, height: 9, originX: 0.85, originY: 0.5, matrix: VOID_EYE_TENDRIL_MAT },
    ],
  },
  crimson_pharaoh: {
    bossId: 'crimson_pharaoh',
    rigId: 'rig_ancient_crimson_pharaoh',
    parts: [
      { partId: 'wraps', width: 22, height: 14, originX: 0.5, originY: 0.25, matrix: PHARAOH_WRAPS_MAT },
      { partId: 'torso', width: 18, height: 16, originX: 0.5, originY: 0.5, matrix: PHARAOH_TORSO_MAT },
      { partId: 'head', width: 18, height: 15, originX: 0.5, originY: 0.65, matrix: PHARAOH_NEMES_MAT },
      { partId: 'staff', width: 12, height: 19, originX: 0.5, originY: 0.68, matrix: PHARAOH_STAFF_MAT },
    ],
  },
  abyss_sovereign: {
    bossId: 'abyss_sovereign',
    rigId: 'rig_abyss_demon_lord',
    parts: [
      { partId: 'wing_l', width: 22, height: 16, originX: 0.92, originY: 0.28, matrix: DEMON_WING_L_MAT },
      { partId: 'wing_r', width: 22, height: 16, originX: 0.08, originY: 0.28, matrix: DEMON_WING_R_MAT },
      { partId: 'torso', width: 22, height: 18, originX: 0.5, originY: 0.5, matrix: DEMON_TORSO_MAT },
      { partId: 'head', width: 22, height: 13, originX: 0.5, originY: 0.7, matrix: DEMON_HEAD_MAT },
      { partId: 'claw', width: 12, height: 9, originX: 0.5, originY: 0.5, matrix: DEMON_CLAW_MAT },
      { partId: 'void_core', width: 10, height: 10, originX: 0.5, originY: 0.5, matrix: DEMON_VOID_CORE_MAT },
    ],
  },
};

export interface BakedArticulatedPartBuffer {
  readonly partId: string;
  readonly key: string;
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly rgba: Uint8ClampedArray;
  readonly opaquePixelCount: number;
  readonly outlinePixelCount: number;
}

export interface BakedPack2RigBundle {
  readonly bossId: Pack2BossId;
  readonly rigId: string;
  readonly pixelScale: 1;
  readonly normalParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
  readonly enragedParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
}

export function bakePack2RigBundle(
  bossId: Pack2BossId,
  normalPalette: AsciiPixelPalette,
  enragedPalette: AsciiPixelPalette
): BakedPack2RigBundle {
  const spec = PACK2_RIG_SPECS[bossId];
  const normalParts: Record<string, BakedArticulatedPartBuffer> = {};
  const enragedParts: Record<string, BakedArticulatedPartBuffer> = {};

  for (const part of spec.parts) {
    const detailedMatrix = refineArticulatedPixelGrid(part.matrix);
    const w = (detailedMatrix[0]?.length ?? part.width * 2) + 2;
    const h = detailedMatrix.length + 2;

    const norm = buildPartBuffer(w, h, detailedMatrix, normalPalette);
    const enr = buildPartBuffer(w, h, detailedMatrix, enragedPalette);

    normalParts[part.partId] = {
      partId: part.partId,
      key: `boss_rig_${bossId}_${part.partId}_nrm`,
      width: w,
      height: h,
      originX: part.originX,
      originY: part.originY,
      rgba: norm.rgba,
      opaquePixelCount: norm.opaquePixelCount,
      outlinePixelCount: norm.outlinePixelCount,
    };

    enragedParts[part.partId] = {
      partId: part.partId,
      key: `boss_rig_${bossId}_${part.partId}_enr`,
      width: w,
      height: h,
      originX: part.originX,
      originY: part.originY,
      rgba: enr.rgba,
      opaquePixelCount: enr.opaquePixelCount,
      outlinePixelCount: enr.outlinePixelCount,
    };
  }

  return {
    bossId,
    rigId: spec.rigId,
    pixelScale: 1,
    normalParts,
    enragedParts,
  };
}
