import {
  stampAsciiMatrix,
  type AsciiPixelPalette,
  type PixelPlotTarget,
} from './BossPixelMatricesPack1';
import {
  refineArticulatedPixelGrid,
  type ArticulatedPartSpec,
  type BakedArticulatedPartBuffer,
} from './BossRigPartsPack2';

/**
 * v4.7.6 Terraria-Grade Hard Pixel-Art Rig Parts — Pack 1 (Bosses 1–8).
 *
 * STRICT TERRARIA PIXEL-ART RULES:
 * - ZERO balloon/pillow shading, ZERO radial gradients, ZERO soft circles/ellipses, ZERO Bayer noise.
 * - Sharp angular threatening silhouettes (jagged bark slabs, notched individual feathers,
 *   hexagonal Destroyer armor segments, diamond Wyvern scales, spiked gothic plate, angled chitin).
 * - Crisp directional top-left cel shading with hue-shifted 5-step ramps and continuous 1px dark
 *   internal linework (`o`) for bark cracks, feather shafts, armor bevels, and teeth.
 */

export const PACK1_RIG_BOSS_IDS = [
  'ancient_root_guardian', // 1: Kadim Ağaç Adam
  'fire_guardian', // 2: Anka Kuşu
  'water_guardian', // 3: Dev Slime Kralı
  'earth_guardian', // 4: Yeraltı Solucanı
  'air_guardian', // 5: Fırtına Grifonu
  'lord_of_ancient_balance', // 6: Göksel Çin Ejderhası
  'echo_fire_guardian', // 7: Obsidyen Kül Şövalyesi
  'echo_water_guardian', // 8: Derin Deniz Krakeni
] as const;

export type Pack1RigBossId = (typeof PACK1_RIG_BOSS_IDS)[number];

export interface Pack1RigPartBundleSpec {
  readonly bossId: Pack1RigBossId;
  readonly rigId: string;
  readonly parts: readonly ArticulatedPartSpec[];
}

export interface BakedPack1RigBundle {
  readonly bossId: Pack1RigBossId;
  readonly rigId: string;
  readonly normalParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
  readonly enragedParts: Readonly<Record<string, BakedArticulatedPartBuffer>>;
}

export function isPack1RigBossId(bossId: string): bossId is Pack1RigBossId {
  return (PACK1_RIG_BOSS_IDS as readonly string[]).includes(bossId);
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

  // Automatic 1px dark hue-shifted outline pass around exterior silhouette pixels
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
        (x > 0 && rgba[idx - 4 + 3] >= 120) ||
        (x < width - 1 && rgba[idx + 4 + 3] >= 120) ||
        (y > 0 && rgba[idx - width * 4 + 3] >= 120) ||
        (y < height - 1 && rgba[idx + width * 4 + 3] >= 120);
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

// =============================================================================
// 1) ANCIENT ROOT GUARDIAN -> KADİM AĞAÇ ADAM (rig_ancient_treant)
//    Jagged cracked bark slabs, deep vertical 'o' bark fissures, asymmetric sharp roots,
//    recessed hollow eye cavern, jagged leaf-cluster crown & splintered spiky branch arms
// =============================================================================
const TREANT_TRUNK_MAT: readonly string[] = [
  '.....oooo..oooooo..oooo.....',
  '....o543o.o543321o.o321o....',
  '...o5433oo443o2211oo2111o...',
  '...o443o33322o222o111111o...',
  '..o5432o33o22222o211o1111o..',
  '..o4322o2oooooooooo2o1111o..',
  '..o432o2o11eheo1ehe1o1111o..',
  '..o332o2o11eeeo1eeeo2o111o..',
  '..o3322o2oooooooooo22o111o..',
  '...o322o32o111111o221o11o...',
  '..o4322o22o2oggo2o211o111o..',
  '..o432o322ooghggoo2111o11o..',
  '..o332o32o2oghggo2o111o11o..',
  '..o322o222o2oggo2o2111o11o..',
  '...o322o222oo22oo2111o11o...',
  '...o3222o22o2222o211o111o...',
  '...o222o222o2211o111o111o...',
  '..oo322o221o1111o111o111oo..',
  '.o4322o211oo1111oo111o1121o.',
  'o4321oo11o..o21o..o11oo1111o',
  'o321o.o1o...o11o...o1o.o111o',
  'oooo..oo....oooo....oo..oooo',
];

const TREANT_CANOPY_MAT: readonly string[] = [
  '..........oo......ooo...............',
  '.........ocbo....occbo......oo......',
  '....oo..occbbo..occcbbbo...ocbo.....',
  '...ocbooccbbbaoooccbbaabo.occbbbo...',
  '..occbbccbbbaobccbbbaaabboocbbbaao..',
  '.occbbbaaabbooccbbbaooaaabbcbbbaaao.',
  'occbbaaaoaaabccbbbaaooaaabbbbaaaaaoo',
  'ocbbaaooabbbbbaaaaooabbbbaaaaaao11o.',
  '.oaaaao.oabbaaoo...oabaaaooaaao..oo.',
  '..oooo..oaaao.......oaaao..ooo......',
  '.........ooo.........ooo............',
];

const TREANT_ARM_L_MAT: readonly string[] = [
  '...........oooooooo.',
  '.........oo54332111o',
  '.......oo543o221111o',
  '.....oo44322o21111o.',
  '...oo4322oo32111oo..',
  '..o432oo432111oo....',
  '.o432o332o111o......',
  'o532o322o111o.......',
  'o32o321o11oo........',
  'o2o.o2o11o..........',
  'oo..oo.o1o..........',
  '........oo..........',
];

const TREANT_ARM_R_MAT: readonly string[] = mirrorMatrixHorizontal(TREANT_ARM_L_MAT);

// =============================================================================
// 2) FIRE GUARDIAN -> ANKA KUŞU (rig_flame_phoenix)
//    Fierce hooked beak, jagged swept flame crest, armored plumage torso,
//    NOTCHED INDIVIDUAL-FEATHER PREDATORY WINGS (zero puffy pillow pads!) & forked flame tail
// =============================================================================
const PHOENIX_BODY_MAT: readonly string[] = [
  '.......oo..oo.........',
  '......o5go.o5o........',
  '.....o54go54go........',
  '.....o433o432o........',
  '....o543333211o.......',
  '...o543oehe2111o......',
  '.ooo432oooo3211o......',
  'o55422o33332111o......',
  '.ooo43o44332111o......',
  '...o43345542111o......',
  '...o43o45h54o11o......',
  '...o33334543211o......',
  '....o322332211o.......',
  '....o222221111o.......',
  '...oo54o..o42oo.......',
  '..o5w2o....o2w1o......',
  '...ooo......ooo.......',
];

const PHOENIX_WING_L_MAT: readonly string[] = [
  '......................oooooooo..',
  '................oooooo55443321o.',
  '...........ooooo554433o33221111o',
  '......ooooo55443o33222o33221111o',
  '...ooo55443o3322o22111o33221111o',
  '..o5543o332o2211o22111o2211111o.',
  '.o5432o3211o2111o2111o221111oo..',
  'o5432o3211o.o211o211o.o211oo....',
  'o542o.o21o..o21o.o1o..o21o......',
  'o42o..o1o...o1o..oo....oo.......',
  '.oo....o.....o..................',
];

const PHOENIX_WING_R_MAT: readonly string[] = mirrorMatrixHorizontal(PHOENIX_WING_L_MAT);

const PHOENIX_TAIL_MAT: readonly string[] = [
  '....oooooooo....',
  '...o54333211o...',
  '..o543o44o211o..',
  '..o5g3o5h4o11o..',
  '.o5g3o34g4o211o.',
  '.o4g2o33g3o111o.',
  'o5g2o.o3g3o.o21o',
  'o42o..o2g2o..o1o',
  '.oo...o5h5o...oo',
  '......o54o......',
  '.......oo.......',
];

// =============================================================================
// 3) WATER GUARDIAN -> DEV SLIME KRALI (rig_slime_king)
//    Authentic Terraria King Slime: crisp dark navy outline, flat base,
//    ONLY 2-3 clean stepped directional gel bands (zero concentric onion rings!),
//    sharp L-shaped white specular highlight & angular 3-spike jeweled gold crown
// =============================================================================
const SLIME_GEL_MAT: readonly string[] = [
  '...........oooooooooooooooo...........',
  '.......oooo5554444444433332oooo.......',
  '.....oo5544lllkkkkkkkkkkkkk3322oo.....',
  '....o544llkkkkkkkkkkkkkkkkkkk3221o....',
  '...o54llkkkkkkkkkkkkkkkkkkkkkk2211o...',
  '..o54llkkkkkkkkkkkkkkkkkkkkkkkk2211o..',
  '.o54llkkkkkkkkkkkkkkkkkkkkkkjjjj2111o.',
  '.o4llkkkkkkkkkkkkkkkkkkkkkkjjjjjj211o.',
  'o4llkkkkkkkkkkkkkkkkkkkkkkjjjjjjjj111o',
  'o4lkkkkkkkkkkkkkkkkkkkkkkjjjjjjjjj111o',
  'o4lkkkkkkkkkkkkkkkkkkkkkjjjjjjjjjj111o',
  'o3lkkkkkkkkkkkkkkkkkkkkjjjjjjjjjjj111o',
  'o3lkkkkkkkkkkkkkkkkkkkjjjjjjjjjjjj111o',
  'o3lkkkkkkkkkkkkkkkkkkjjjjjjjjjjjjj111o',
  'o3llkkkkkkkkkkkkkkkkjjjjjjjjjjjjj2111o',
  'o23llkkkkkkkkkkkkkkjjjjjjjjjjjjj22111o',
  'o2233llllllllllllljjjjjjjjjjjj2221111o',
  '.o2223333333333333322222222222221111o.',
  '.o1122222222222222222222111111111111o.',
  '..oooooooooooooooooooooooooooooooooo..',
];

const SLIME_CROWN_MAT: readonly string[] = [
  'oo.......ooo.......oo',
  'ocho....ochco....ocho',
  'obbo....obbbo....obbo',
  'oabbo..oabbbo..oabbao',
  'oabbbboabggbboabbbbao',
  'oabbbbbbghhgbbbbbbbao',
  'oabbbggbbggbbggbbbbao',
  'oaaabbbbbbbbbbbbbbaao',
  '.ooooooooooooooooooo.',
];

const SLIME_CORE_MAT: readonly string[] = [
  '.....oooo.....',
  '...oo5432oo...',
  '..o55hh4321o..',
  '.o544gg43211o.',
  'o44gggg332111o',
  '.o33gg332111o.',
  '..o33222111o..',
  '...oo2211oo...',
  '.....oooo.....',
];

// Sharp Terraria King Slime L-shaped crisp white specular corner glint
const SLIME_GLINT_MAT: readonly string[] = [
  '....ooooo',
  '..oohhhho',
  '.ohhh55oo',
  'ohhh5oo..',
  'oh5oo....',
  'oho......',
  'oo.......',
];

// =============================================================================
// 4) EARTH GUARDIAN -> YERALTI SOLUCANI (rig_earth_worm)
//    Terraria Destroyer-style ANGULAR HEXAGONAL ARMOR PLATES, corner metallic rivets,
//    glowing side core vents, sharp dorsal spikes & jagged pincer mandibles (ZERO round pebbles!)
// =============================================================================
const WORM_HEAD_MAT: readonly string[] = [
  '....oooooooooooooooo....',
  '..oo5444333332221111oo..',
  '.o5w433o222222o1111w11o.',
  'o543322o33bb33o21111111o',
  'o43322o3bbccbb3o2111111o',
  'o4322oee3bbbb3eeo111111o',
  'o4322oeh3o22o3heo111111o',
  'o33222oo222222oo2111111o',
  'o3222o2233443322o111111o',
  '.o2w22o22333222o111w11o.',
  '..oo222oooooooo11111oo..',
  '....oooooooooooooooo....',
];

const WORM_MANDIBLE_L_MAT: readonly string[] = [
  '....ooooooooo..',
  '..oo5544bb321o.',
  '.o5543o2bb2111o',
  'o5432o221111oo.',
  'o42oo..ooooo...',
  '.oo............',
];

const WORM_MANDIBLE_R_MAT: readonly string[] = [
  '.oo............',
  'o42oo..ooooo...',
  'o5432o221111oo.',
  '.o5543o2bb2111o',
  '..oo5544bb321o.',
  '....ooooooooo..',
];

const WORM_BODY_A_MAT: readonly string[] = [
  '....oo..oooooooo..oo....',
  '...o54oo54333211oo31o...',
  '..o5w43o222222o111w11o..',
  '.o44322o3bggb3o2111111o.',
  'o433222o3bhhb3o21111111o',
  'o332222o3bggb3o21111111o',
  '.o32222o33bb33o1111111o.',
  '..o2w22o222222o111w11o..',
  '...o21oo11111111oo11o...',
  '....oo..oooooooo..oo....',
];

const WORM_BODY_B_MAT: readonly string[] = [
  '....oooooooooooooooo....',
  '..oo5443333222111111oo..',
  '.o5w332o22oo22o1111w11o.',
  'o433222obcggcbo21111111o',
  'o332222obchhcbo21111111o',
  'o322222obcggcbo11111111o',
  '.o2w222o22oo22o1111w11o.',
  '..oo2211111111111111oo..',
  '....oooooooooooooooo....',
];

const WORM_TAIL_MAT: readonly string[] = [
  '............oooooo....',
  '........oooo543211o...',
  '....oooo5543o221111o..',
  'oooo55443bb2o1111111o.',
  'o55443322bb2o11111111o',
  '....oooo4bb2o1111111o.',
  '........oooo3221111o..',
  '............oooooo....',
];

// =============================================================================
// 5) AIR GUARDIAN -> FIRTINA GRİFONU (rig_storm_griffin)
//    Hooked golden eagle beak, squared breastplate, NOTCHED INDIVIDUAL-FEATHER STORM WINGS
//    (zero puffy white pillow wings!), curved talons & jagged lightning tail
// =============================================================================
const GRIFFIN_BODY_MAT: readonly string[] = [
  '.....oooooooooooooo.......',
  '...oo55444333222111oo.....',
  '..o544bbccbb4433o2111o....',
  '.o544bbccggcb433o21111o...',
  'o5433bbccghgcb33o211111o..',
  'o43322bbbbbbbb32o211111o..',
  '.o322222oooo2222211111o...',
  '..oo2222222222211111oo....',
  '....oooooooooooooooo......',
];

const GRIFFIN_HEAD_MAT: readonly string[] = [
  '.....oooooooo.......',
  '...oo55544321oo.....',
  '..o55443o322111o....',
  '.o54433oehe2111o....',
  '.o44333oooo2111ooo..',
  '.o4333332222bbcc55o.',
  '..o33222222bbbcco5o.',
  '...o3222222bboo..oo.',
  '....ooooooooo.......',
];

const GRIFFIN_WING_L_MAT: readonly string[] = [
  '......................oooooooo..',
  '................oooooo55544321o.',
  '...........ooooo55444bbcc432111o',
  '......ooooo55443o33bbbccgg42111o',
  '...ooo55443o3322o3344bbcc432111o',
  '..o5543o332o2211o3344332221111o.',
  '.o5432o3211o2111o22332211111oo..',
  'o5432o3211o.o211o2211o.o211oo...',
  'o432o.o21o..o21o.o11o..o11o.....',
  'o32o..o1o...o1o...oo....oo......',
  '.oo....o.....o..................',
];

const GRIFFIN_WING_R_MAT: readonly string[] = mirrorMatrixHorizontal(GRIFFIN_WING_L_MAT);

const GRIFFIN_LEG_MAT: readonly string[] = [
  '.oooooo.',
  'o543321o',
  'o432211o',
  '.o3211o.',
  '.o2bb1o.',
  'o5cbb1o.',
  'o5wo2w5o',
  'ooo..ooo',
];

const GRIFFIN_TAIL_MAT: readonly string[] = [
  '..oooo.............',
  '.o5bbbo............',
  'o5bggbboooooooooo..',
  'o4bbbb22223344321o.',
  '.o4bb2o..oooooooo..',
  '..oooo.............',
];

// =============================================================================
// 6) LORD OF ANCIENT BALANCE -> GÖKSEL ÇİN EJDERHASI (rig_celestial_dragon)
//    Terraria Wyvern / Imperial Dragon: jagged antlers, angular snout, sawtooth hinged jaw,
//    DIAMOND-PLATED SERRATED DORSAL FIN SEGMENTS (zero round beads!) & imperial claws
// =============================================================================
const DRAGON_HEAD_MAT: readonly string[] = [
  '..oo....oo..................',
  '.obbo..obbo.................',
  '..obboobbo.....ooooooo......',
  '...obbbbo....oo5544321oo....',
  '....obbbo...o54433o22111o...',
  '...oo4433ooo443322o211111o..',
  '.oo4433334433oehe221111111o.',
  'o54333o444333oooo22bbcc2111o',
  'o43322o45543322222bbcggc211o',
  '.o3222222222wwwwww22bbcc11o.',
  '..oooooooooooooooooooooooo..',
];

const DRAGON_JAW_MAT: readonly string[] = [
  '.oooooooooooooooooo.',
  'o4322w1w1w1w1w1w221o',
  '.o3222222222222211o.',
  '..oo22bbbbbb2211oo..',
  '....oooooooooooo....',
];

const DRAGON_WHISKER_MAT: readonly string[] = [
  'oooooooo.............',
  'o55ccbbbooooo........',
  '........oo5cbboooo...',
  '.............oo5ccbo.',
  '.................ooo.',
];

const DRAGON_BODY_A_MAT: readonly string[] = [
  '....oo..oo..oo..oo....',
  '...obboobboobboobbo...',
  '..o544bb333333bb211o..',
  '.o5433o3344332o21111o.',
  'o44322o3345432o211111o',
  'o33222o3334322o211111o',
  '.o32222o22222o111111o.',
  '..o22bbbbccccbbb111o..',
  '...oooooooooooooooo...',
];

const DRAGON_BODY_B_MAT: readonly string[] = [
  '.....oo....oo....oo...',
  '...oobbo..obbo..obbo..',
  '..o5433344333322111o..',
  '.o4332o334433o211111o.',
  'o43222o334543o2111111o',
  'o322222o2222o21111111o',
  '.o22bbbbbbbbbbbb1111o.',
  '..oo22bbccccccbb11oo..',
  '....oooooooooooooo....',
];

const DRAGON_CLAW_MAT: readonly string[] = [
  '..oooooo..',
  '.o543321o.',
  '.o332211o.',
  'o4321111o.',
  'o5wo2wo2wo',
  'ooo.oo.ooo',
];

const DRAGON_TAIL_MAT: readonly string[] = [
  '.............ooooooo...',
  '.........oooo55gg431o..',
  '.....oooo54433gghh411o.',
  '.oooo54433322bbgg43211o',
  'o5544332222bbccgg43211o',
  '.....oooo43322bbg4311o.',
  '.........oooo322211oo..',
  '.............oooooo....',
];

// =============================================================================
// 7) ECHO FIRE GUARDIAN -> OBSİDYEN KÜL ŞÖVALYESİ (rig_ash_knight)
//    Squared jagged gothic obsidian plate, sharp horned broken-crown helm, glowing T-visor,
//    tattered burning cape, armored greaves & beveled razor ember greatsword
// =============================================================================
const ASH_KNIGHT_TORSO_MAT: readonly string[] = [
  '.ooooooo....ooooooo....',
  'o5443322oooo2233221o...',
  'o543322o4334o222211o...',
  'o43322o32oggo23o1111o..',
  '.o3222o2oghhgo2o111o...',
  '..o322o32oggo23o111o...',
  '..o2222o22gg22o1111o...',
  '..o2222oo2222oo1111o...',
  '..o22111o4332o11111o...',
  '...o2111o3221o1111o....',
  '...ooooooooooooooo.....',
];

const ASH_KNIGHT_HEAD_MAT: readonly string[] = [
  'oo.....oo.....oo',
  'o54o..o54o..o32o',
  'o433oo4433oo221o',
  '.o433344332211o.',
  'o432oooooooo111o',
  'o32oeeghhgeeo11o',
  'o322oooooooo111o',
  '.o3222o22o1111o.',
  '..o2222221111o..',
  '...oooooooooo...',
];

const ASH_KNIGHT_CAPE_MAT: readonly string[] = [
  '.........oooooooo..',
  '......ooocccbbbao..',
  '....oocccbbbbaaao..',
  '...occbbbbaaaabao..',
  '..ocbbbbaaaabbbbo..',
  '.ocbbbaaaabbbggbo..',
  '.obbaaaabbbgghgbo..',
  'obaaaooabbgghggbo..',
  'oaoo...oabggbbo....',
  'oo......oabboo.....',
  '.........ooo.......',
];

const ASH_KNIGHT_LEG_MAT: readonly string[] = [
  '.oooooo.',
  'o543321o',
  'o432211o',
  'o332111o',
  'o32g111o',
  'o222111o',
  'o432112o',
  'oooooooo',
];

const ASH_KNIGHT_SWORD_MAT: readonly string[] = [
  '.......oo...................................',
  '......o54o..................................',
  '.ooooo543ooooooooooooooooooooooooooooooo....',
  'o5g4322345554443333344455555ggggghhhhhh5oo..',
  'o5gh4322345gggghhhhhhggggghhhhhhhgghhhhhh55o',
  'o5g4322345554443333344455555ggggghhhhhh5oo..',
  '.ooooo543ooooooooooooooooooooooooooooooo....',
  '......o54o..................................',
  '.......oo...................................',
];

// =============================================================================
// 8) ECHO WATER GUARDIAN -> DERİN DENİZ KRAKENİ (rig_deep_kraken)
//    Spiked angular abyssal cephalopod mantle with sharp chitin ridge plates (ZERO round onion!),
//    menacing V-brow over 4 sharp bioluminescent eyes, hooked beak & sucker-lined tentacles
// =============================================================================
const KRAKEN_DOME_MAT: readonly string[] = [
  '..............oooooooo..............',
  '...........ooo54433221ooo...........',
  '.......oooo5443o3322o1111oooo.......',
  '....ooo5443322o334433o1111111ooo....',
  '..oo544332o22o345bb543o111o11111oo..',
  '.o5433222o222o34bccb43o2111o111111o.',
  'o5432222o22222o34bb432o21111o111111o',
  'o432222o2222222oo33oo22111111111111o',
  'o3322oeeee222222oooo222222eeeeo1111o',
  'o3222oehhe22oeee2222eeeo22ehheo1111o',
  '.o322ooooo22oehh2222hheo22ooooo111o.',
  '.o22222222222ooo2222ooo22222211111o.',
  '..o22222222222o5wwww5o22222211111o..',
  '...oo2222222222o5ww5o2222211111oo...',
  '.....ooooooooooo5ww5ooooooooooo.....',
  '................oooo................',
];

const KRAKEN_TENTACLE_BASE_MAT: readonly string[] = [
  '.oooooooo.',
  'o54332211o',
  'o43322111o',
  'o3322c111o',
  'o32222111o',
  'o3222c111o',
  '.o222c11o.',
  '.o222111o.',
  '.o222c11o.',
  '..oooooo..',
];

const KRAKEN_TENTACLE_MID_MAT: readonly string[] = [
  '.oooooo.',
  'o533211o',
  'o432c11o',
  'o322111o',
  'o322c11o',
  '.o2211o.',
  '.o22c1o.',
  '..oooo..',
];

const KRAKEN_TENTACLE_TIP_MAT: readonly string[] = [
  '.ooooo.',
  'o43211o',
  'o32c11o',
  '.o211o.',
  '.o2c1o.',
  '..o1o..',
  '..ooo..',
];

export const PACK1_RIG_SPECS: Readonly<Record<Pack1RigBossId, Pack1RigPartBundleSpec>> = {
  ancient_root_guardian: {
    bossId: 'ancient_root_guardian',
    rigId: 'rig_ancient_treant',
    parts: [
      { partId: 'trunk', width: 30, height: 24, originX: 0.5, originY: 0.55, matrix: TREANT_TRUNK_MAT },
      { partId: 'canopy', width: 38, height: 13, originX: 0.5, originY: 0.86, matrix: TREANT_CANOPY_MAT },
      { partId: 'arm_l', width: 22, height: 14, originX: 0.88, originY: 0.22, matrix: TREANT_ARM_L_MAT },
      { partId: 'arm_r', width: 22, height: 14, originX: 0.12, originY: 0.22, matrix: TREANT_ARM_R_MAT },
    ],
  },
  fire_guardian: {
    bossId: 'fire_guardian',
    rigId: 'rig_flame_phoenix',
    parts: [
      { partId: 'body', width: 24, height: 19, originX: 0.5, originY: 0.5, matrix: PHOENIX_BODY_MAT },
      { partId: 'wing_l', width: 34, height: 13, originX: 0.94, originY: 0.42, matrix: PHOENIX_WING_L_MAT },
      { partId: 'wing_r', width: 34, height: 13, originX: 0.06, originY: 0.42, matrix: PHOENIX_WING_R_MAT },
      { partId: 'tail', width: 18, height: 13, originX: 0.5, originY: 0.1, matrix: PHOENIX_TAIL_MAT },
    ],
  },
  water_guardian: {
    bossId: 'water_guardian',
    rigId: 'rig_slime_king',
    parts: [
      { partId: 'gel_body', width: 40, height: 22, originX: 0.5, originY: 0.88, matrix: SLIME_GEL_MAT },
      { partId: 'crown', width: 23, height: 11, originX: 0.5, originY: 0.85, matrix: SLIME_CROWN_MAT },
      { partId: 'core', width: 16, height: 11, originX: 0.5, originY: 0.5, matrix: SLIME_CORE_MAT },
      { partId: 'glint', width: 11, height: 9, originX: 0.5, originY: 0.5, matrix: SLIME_GLINT_MAT },
    ],
  },
  earth_guardian: {
    bossId: 'earth_guardian',
    rigId: 'rig_earth_worm',
    parts: [
      { partId: 'head', width: 26, height: 14, originX: 0.5, originY: 0.5, matrix: WORM_HEAD_MAT },
      { partId: 'mandible_l', width: 17, height: 8, originX: 0.14, originY: 0.72, matrix: WORM_MANDIBLE_L_MAT },
      { partId: 'mandible_r', width: 17, height: 8, originX: 0.14, originY: 0.28, matrix: WORM_MANDIBLE_R_MAT },
      { partId: 'body_a', width: 26, height: 12, originX: 0.5, originY: 0.5, matrix: WORM_BODY_A_MAT },
      { partId: 'body_b', width: 26, height: 11, originX: 0.5, originY: 0.5, matrix: WORM_BODY_B_MAT },
      { partId: 'tail', width: 24, height: 10, originX: 0.5, originY: 0.5, matrix: WORM_TAIL_MAT },
    ],
  },
  air_guardian: {
    bossId: 'air_guardian',
    rigId: 'rig_storm_griffin',
    parts: [
      { partId: 'body', width: 28, height: 11, originX: 0.5, originY: 0.5, matrix: GRIFFIN_BODY_MAT },
      { partId: 'head', width: 22, height: 11, originX: 0.34, originY: 0.68, matrix: GRIFFIN_HEAD_MAT },
      { partId: 'wing_l', width: 34, height: 13, originX: 0.94, originY: 0.42, matrix: GRIFFIN_WING_L_MAT },
      { partId: 'wing_r', width: 34, height: 13, originX: 0.06, originY: 0.42, matrix: GRIFFIN_WING_R_MAT },
      { partId: 'leg', width: 10, height: 10, originX: 0.5, originY: 0.14, matrix: GRIFFIN_LEG_MAT },
      { partId: 'tail', width: 21, height: 8, originX: 0.92, originY: 0.5, matrix: GRIFFIN_TAIL_MAT },
    ],
  },
  lord_of_ancient_balance: {
    bossId: 'lord_of_ancient_balance',
    rigId: 'rig_celestial_dragon',
    parts: [
      { partId: 'head', width: 30, height: 13, originX: 0.5, originY: 0.58, matrix: DRAGON_HEAD_MAT },
      { partId: 'jaw', width: 22, height: 7, originX: 0.28, originY: 0.18, matrix: DRAGON_JAW_MAT },
      { partId: 'whisker', width: 23, height: 7, originX: 0.08, originY: 0.5, matrix: DRAGON_WHISKER_MAT },
      { partId: 'body_a', width: 24, height: 11, originX: 0.5, originY: 0.5, matrix: DRAGON_BODY_A_MAT },
      { partId: 'body_b', width: 24, height: 11, originX: 0.5, originY: 0.5, matrix: DRAGON_BODY_B_MAT },
      { partId: 'claw', width: 12, height: 8, originX: 0.5, originY: 0.14, matrix: DRAGON_CLAW_MAT },
      { partId: 'tail', width: 25, height: 10, originX: 0.5, originY: 0.5, matrix: DRAGON_TAIL_MAT },
    ],
  },
  echo_fire_guardian: {
    bossId: 'echo_fire_guardian',
    rigId: 'rig_ash_knight',
    parts: [
      { partId: 'cape', width: 21, height: 13, originX: 0.78, originY: 0.14, matrix: ASH_KNIGHT_CAPE_MAT },
      { partId: 'leg', width: 10, height: 10, originX: 0.5, originY: 0.12, matrix: ASH_KNIGHT_LEG_MAT },
      { partId: 'torso', width: 25, height: 13, originX: 0.5, originY: 0.5, matrix: ASH_KNIGHT_TORSO_MAT },
      { partId: 'head', width: 18, height: 12, originX: 0.5, originY: 0.84, matrix: ASH_KNIGHT_HEAD_MAT },
      { partId: 'greatsword', width: 46, height: 11, originX: 0.16, originY: 0.55, matrix: ASH_KNIGHT_SWORD_MAT },
    ],
  },
  echo_water_guardian: {
    bossId: 'echo_water_guardian',
    rigId: 'rig_deep_kraken',
    parts: [
      { partId: 'dome', width: 38, height: 18, originX: 0.5, originY: 0.62, matrix: KRAKEN_DOME_MAT },
      { partId: 'tentacle_base', width: 12, height: 12, originX: 0.5, originY: 0.12, matrix: KRAKEN_TENTACLE_BASE_MAT },
      { partId: 'tentacle_mid', width: 10, height: 10, originX: 0.5, originY: 0.12, matrix: KRAKEN_TENTACLE_MID_MAT },
      { partId: 'tentacle_tip', width: 9, height: 9, originX: 0.5, originY: 0.12, matrix: KRAKEN_TENTACLE_TIP_MAT },
    ],
  },
};

export function bakePack1RigBundle(
  bossId: Pack1RigBossId,
  normalPalette: AsciiPixelPalette,
  enragedPalette: AsciiPixelPalette
): BakedPack1RigBundle {
  const spec = PACK1_RIG_SPECS[bossId];
  const normalParts: Record<string, BakedArticulatedPartBuffer> = {};
  const enragedParts: Record<string, BakedArticulatedPartBuffer> = {};

  for (const part of spec.parts) {
    const detailedMatrix = refineArticulatedPixelGrid(part.matrix);
    const w = (detailedMatrix[0]?.length ?? part.width * 2) + 2;
    const h = detailedMatrix.length + 2;

    const nBuf = buildPartBuffer(w, h, detailedMatrix, normalPalette);
    normalParts[part.partId] = {
      key: `boss_rig_${bossId}_${part.partId}_nrm`,
      partId: part.partId,
      width: w,
      height: h,
      originX: part.originX,
      originY: part.originY,
      rgba: nBuf.rgba,
      opaquePixelCount: nBuf.opaquePixelCount,
      outlinePixelCount: nBuf.outlinePixelCount,
    };

    const eBuf = buildPartBuffer(w, h, detailedMatrix, enragedPalette);
    enragedParts[part.partId] = {
      key: `boss_rig_${bossId}_${part.partId}_enr`,
      partId: part.partId,
      width: w,
      height: h,
      originX: part.originX,
      originY: part.originY,
      rgba: eBuf.rgba,
      opaquePixelCount: eBuf.opaquePixelCount,
      outlinePixelCount: eBuf.outlinePixelCount,
    };
  }

  return {
    bossId,
    rigId: spec.rigId,
    normalParts,
    enragedParts,
  };
}
