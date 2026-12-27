/**
 * v4.7.3 Hand-Crafted ASCII Pixel-Art Matrices — Pack 1 (First 8 Bosses).
 *
 * STRICT PIXEL-ART RULES:
 * - Pure hand-authored pixel grids only — zero procedural ovals, circles, radial gradients, or checkerboard noise.
 * - Every boss part is defined via clean, palette-indexed ASCII pixel matrices (`string[]`):
 *     '.' = transparent
 *     'o' = dark external & internal anatomical linework (bark fissures, armor seams, feather layers, jaws)
 *     '1' = deepest cel shadow
 *     '2' = mid shadow
 *     '3' = main base tone
 *     '4' = top-left cel highlight
 *     '5' = crisp rim specular
 *     'a','b','c' = secondary material ramp (foliage, gold trim, cape, stone/crystal, gel wall)
 *     'w' = bone / ivory / teeth / claws / bright metal glint
 *     'e' = bright glowing eye
 *     'g' = glowing rune / ember / pearl / arcane core
 *     'h' = hot white-gold core center
 *     'j','k','l' = translucent slime gel tones (alpha-blended so inner core gleams cleanly)
 */

export interface AsciiPixelPalette {
  readonly o: number;
  readonly '1': number;
  readonly '2': number;
  readonly '3': number;
  readonly '4': number;
  readonly '5': number;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly w: number;
  readonly e: number;
  readonly g: number;
  readonly h: number;
  readonly j?: number;
  readonly k?: number;
  readonly l?: number;
}

export interface PixelPlotTarget {
  setPixel(x: number, y: number, hex: number, alpha?: number): void;
}

export function stampAsciiMatrix(
  target: PixelPlotTarget,
  originX: number,
  originY: number,
  rows: readonly string[],
  palette: AsciiPixelPalette,
  flipX: boolean = false
): void {
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    const rowLen = row.length;
    for (let c = 0; c < rowLen; c += 1) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      let hex: number | undefined;
      let alpha = 255;

      switch (ch) {
        case 'o':
          hex = palette.o;
          break;
        case '1':
          hex = palette['1'];
          break;
        case '2':
          hex = palette['2'];
          break;
        case '3':
          hex = palette['3'];
          break;
        case '4':
          hex = palette['4'];
          break;
        case '5':
          hex = palette['5'];
          break;
        case 'a':
          hex = palette.a;
          break;
        case 'b':
          hex = palette.b;
          break;
        case 'c':
          hex = palette.c;
          break;
        case 'w':
          hex = palette.w;
          break;
        case 'e':
          hex = palette.e;
          break;
        case 'g':
          hex = palette.g;
          break;
        case 'h':
          hex = palette.h;
          break;
        case 'j':
          hex = palette.j ?? palette['2'];
          alpha = 195;
          break;
        case 'k':
          hex = palette.k ?? palette['3'];
          alpha = 185;
          break;
        case 'l':
          hex = palette.l ?? palette['4'];
          alpha = 215;
          break;
        default:
          break;
      }

      if (hex !== undefined) {
        const px = flipX ? originX + (rowLen - 1 - c) : originX + c;
        target.setPixel(px, originY + r, hex, alpha);
      }
    }
  }
}

export const PACK1_BOSS_IDS = [
  'ancient_root_guardian',
  'fire_guardian',
  'water_guardian',
  'earth_guardian',
  'air_guardian',
  'lord_of_ancient_balance',
  'echo_fire_guardian',
  'echo_water_guardian',
] as const;

export type Pack1BossId = (typeof PACK1_BOSS_IDS)[number];

export function isPack1BossId(bossId: string): bossId is Pack1BossId {
  return (PACK1_BOSS_IDS as readonly string[]).includes(bossId);
}

// ============================================================================
// 1. ANCIENT ROOT GUARDIAN -> ANCIENT TREANT (Asymmetric Bark, Vines, Rune)
// ============================================================================

const TREANT_BODY_MATRIX: readonly string[] = [
  '..........oooo..ooooo...................',
  '........oocccboobcccoo..oooo............',
  '......ooccbbbccbbccccboobccoo...........',
  '.....ocbbaaabbbbaabbbccbbccbo...........',
  '....ocbaaaaooaaaooaaabbbbaaco...........',
  '....obaaaoo433o344ooaaaooabao...........',
  '....ooaoo44332o3332ooao43ooao...........',
  '.....ooo4433o2o2321o443321oo............',
  '....oo44332o12321o2o33211o..............',
  '...o4433o21oo221oo2o3211o.ooo...........',
  '..o4332o1ooeoo1ooeoo211oocccbo..........',
  '..o332o1ooeheo1oeheo21oobccbbco.........',
  '..o321o1oooeoo1oooeo11oobbaaaco.........',
  '..o21o112o111o1111o11oocbaaaoo..........',
  '...oo1123o1oo1oo1oo12oobbaao............',
  '....o1233oo11oo11oo232ooaao.............',
  '...o433221o111111o23211ooo..............',
  '..o4432o21o21ggh1o221o21o...............',
  '..o432o21o21ghhgh1o1o211o...............',
  '..o32o211o211ggh1o11o211o...............',
  '..o32o211o2211g11o12o111o...............',
  '..o21o221o2321112o22o11oo...............',
  '..o21o232o2332123o21o11o................',
  '...oo1232o1232122o21o11o................',
  '....o12321o122o12o11o1o.................',
  '...o432211o111o11o1111o.................',
  '..o4321o11o11ooo11o1121o................',
  '..o321o111o1o...o1o11221o...............',
  '.o432o1121o1o...o1o122211o..............',
  '.o321o1221oo.....oo123211o..............',
  'o4321o1211o.......o1232111o.............',
  'o3211o111o.........o1221111o............',
  'oo2111ooo...........ooo1111oo...........',
  '.oooooo...............ooooooo...........',
];

const TREANT_ARM_IDLE_L: readonly string[] = [
  '.....ooo....',
  '...ooccco...',
  '..ocbbbaoo..',
  '..o43321o...',
  '.o432o11o...',
  '.o32o211o...',
  'o432o111o...',
  'o321o11oo...',
  'o211o1oo....',
  'o21o11o.....',
  'o11o1oo.....',
  '.oo.oo......',
];

const TREANT_ARM_IDLE_R: readonly string[] = [
  '..oooo......',
  '.occcbo.....',
  '.obba43o....',
  '..o33211o...',
  '...o2o211o..',
  '...o2o111o..',
  '...o1o1211o.',
  '....oo1211o.',
  '....o1121oo.',
  '.....o11oo..',
  '.....oo.oo..',
];

const TREANT_ARM_SLAM_L: readonly string[] = [
  '.oo.oo......',
  'o43o43o.....',
  'o32o321o....',
  '.o32o211o...',
  '..o432o11o..',
  '...o43211o..',
  '....o3321o..',
  '....oocbbo..',
  '.....oooo...',
];

const TREANT_ARM_SLAM_R: readonly string[] = [
  '.....oo.oo..',
  '....o43o32o.',
  '...o432o21o.',
  '..o432o11o..',
  '..o321o11o..',
  '..o3211oo...',
  '.ocbboo.....',
  '..oooo......',
];

const TREANT_VINE_SWAY: readonly string[] = [
  '.oao..',
  'ocbo..',
  '.obo..',
  '..oao.',
  '..obo.',
  '...oo.',
];

// ============================================================================
// 2. FIRE GUARDIAN -> FLAME PHOENIX (Hooked Beak, Crest, 4-Frame Layered Wings)
// ============================================================================

const PHOENIX_BODY_MATRIX: readonly string[] = [
  '.................ooo....................',
  '................oghho...................',
  '..............ooggghho..................',
  '............oog44gghgo..................',
  '...........o44334gggo...................',
  '..........o4332o443o....................',
  '.........o4322o4432oo...................',
  '........o432o34e4321o...................',
  '.......oww3o33o43211o...................',
  '......owwwwo33o3211o....................',
  '.......oowoo32o211o.....................',
  '..........o432o211oo....................',
  '.........o4432o22111o...................',
  '........o44321o232111o..................',
  '.......o4432o1o3432111o.................',
  '......o4332o12o4h432111o................',
  '......o3321o23o4gh32111o................',
  '.......o321o23o3432111o.................',
  '........o21o22o232111o..................',
  '.........oo112o12111o...................',
  '..........o111o1111o....................',
  '.........owwo..oowwo....................',
  '........ow.wo...ow.wo...................',
];

const PHOENIX_TAIL_F0: readonly string[] = [
  '...........ooo....',
  '........oogghho...',
  '......oog44ghgo...',
  '....oog4334ggo....',
  '..oog432o34go.....',
  '.og4321oo3go......',
  'og4321o..oo.......',
  'oo321o............',
  '.oooo.............',
];

const PHOENIX_TAIL_F1: readonly string[] = [
  '..........ooo.....',
  '.......oogghho....',
  '.....oog44ggho....',
  '...oog433o4ggo....',
  '..og4321o34go.....',
  'og4321o.oo3o......',
  'og321o...oo.......',
  '.oooo.............',
];

// 4 hand-crafted layered feathered wing frames (pivoted from shoulder)
const PHOENIX_WING_HIGH: readonly string[] = [
  '....oooo..............',
  '..oogghho.............',
  '.og444ghho............',
  'og44334ggho...........',
  'o4332o44ggho..........',
  '.o32o4434ggho.........',
  '..oo4432o4ggho........',
  '...o432o443ggho.......',
  '....o32o4324ggho......',
  '.....oo321o43ggo......',
  '......o211o321go......',
  '.......o11o211o.......',
  '........ooo11o........',
];

const PHOENIX_WING_MID: readonly string[] = [
  '........ooooooo.......',
  '....ooogghhhhggoo.....',
  '..oog4444444gghggo....',
  '.og44333o33444gggho...',
  'og4322oo432o334ggho...',
  'o4321o44321o234ggo....',
  '.o21o33211oo234go.....',
  '..ooo2211o.o232o......',
  '....oo11o...ooo.......',
];

const PHOENIX_WING_LOW: readonly string[] = [
  '............oooo......',
  '..........oo4432o.....',
  '........oo443211o.....',
  '......oo4432o211o.....',
  '....oo4432o3321o......',
  '..oog432o34321o.......',
  '.og4432o44321o........',
  'og44g3o4g432o.........',
  'ogghgo4gh42o..........',
  'oohgo.oghgo...........',
  '..oo...ooo............',
];

const PHOENIX_WING_DIVE: readonly string[] = [
  '.............ooooo....',
  '.........ooogghhggo...',
  '.....ooog44444gggho...',
  '..ooog4433o3344ggo....',
  '.og44322o432o34go.....',
  'og43211o3321o23o......',
  '.oo211o.oo11o.oo......',
];

// ============================================================================
// 3. WATER GUARDIAN -> GIANT SLIME KING (Royal Crown, Organic Melting Gel, Pearl Core)
// ============================================================================

const SLIME_CROWN_MATRIX: readonly string[] = [
  '..oo......oo......oo..',
  '.obbo....obbo....obbo.',
  '.ocwo....ocwo....ocwo.',
  '.obco...obcbo...obco..',
  '..obco.obcwcbo.obco...',
  '..obcbobccwccbobcbo...',
  '..oaaabbbcccbbbaaao...',
  '..oaoaaooeoeooaaoao...',
  '..oaaaaaaaaaaaaaaao...',
  '..ooooooooooooooooo...',
];

const SLIME_BODY_IDLE: readonly string[] = [
  '.............oooooooooooo.............',
  '.........oooolllllllllllloooo.........',
  '.......oollll555lllllllkkkklloo.......',
  '.....ooll5555llkkkkkkkkkkkkkklloo.....',
  '....oll555llkkkkkk444kkkkkkjjjjklo....',
  '...oll55lkkkkkkk44kkk44kkkkjjjjjklo...',
  '..oll5lkkkkkkkkkkkkkkkkkkkkkjjjjjklo..',
  '..ollkkkkkkkkkkoooooookkkkkkkjjjjjlo..',
  '.ollkkkkkkkkkkogghhhggokkkkkkkjjjjjlo.',
  '.olkkkkkoookkoghwwwwwghokkoookkjjjjlo.',
  '.olkkkkoeheokoghwwhwwghokoeheokkjjjlo.',
  '.olkkkkoeheokogghwwwhggokoeheokkjjjlo.',
  '.olkkkkkoookkkogghhhggokkoookkkjjjjlo.',
  '.olkkkkkkkkkkkkoooooookkkkkkkkjjjjjlo.',
  '.olkkkkkkkkkkkkkkkkkkkkkkkkkkjjjjjjlo.',
  'ooljjkkkkkkkkkkkkkkkkkkkkkkkjjjjjjjloo',
  'oljjjjkkkkkkkkoooooooookkkkjjjjjjjjjlo',
  'oljjjjjkkkkkko111111111okkkjjjjjjjjjlo',
  'oljjjjjjkkkkkkooooooooookkjjjjjjjjjjlo',
  'ol1jjjjjjkkkkkkkkkkkkkkkkjjjjjjjjjj1lo',
  'ol11jjjjjjjjkkkkkkkkkkjjjjjjjjjjjj11lo',
  '.ol111jjjjjjjjjjjjjjjjjjjjjjjjjj111lo.',
  '.oo11111jjjjjjjjjjjjjjjjjjjjjj11111oo.',
  '..o1111111jjjjj1111111jjjjjj1111111o..',
  '.o111oo11111111oo111oo11111111oo1111o.',
  '.oooo..oooooooo..ooo..oooooooo..ooooo.',
];

const SLIME_BODY_JUMP: readonly string[] = [
  '.............oooooooooo.............',
  '..........ooolllllllllooo...........',
  '........oolll555lllllkkkloo.........',
  '.......oll555llkkkkkkkkkkklo........',
  '......oll55lkkkkkkkkkkkjjjklo.......',
  '.....oll5lkkkkkkkkkkkkjjjjjklo......',
  '.....olkkkkkkkkkkkkkkkjjjjjjlo......',
  '....olkkkkkkkkkooooookkjjjjjjlo.....',
  '....olkkkkkkkkooghhgookkjjjjjlo.....',
  '....olkkkkoookoghwwhgokooojjjlo.....',
  '....olkkkoeheokghwwhgokeheojjlo.....',
  '....olkkkkoookoghwwhgokooojjjlo.....',
  '....olkkkkkkkkooghhgookkjjjjjlo.....',
  '....olkkkkkkkkkooooookkjjjjjjlo.....',
  '....olkkkkkkkkkkkkkkkkkjjjjjjlo.....',
  '.....oljjkkkkkkkkkkkkkjjjjjjlo......',
  '.....oljjjjkkkkkkkkkkjjjjjjjlo......',
  '......oljjjjjkkkkkkkjjjjjjjlo.......',
  '......ol1jjjjjjjjjjjjjjjjj1lo.......',
  '.......ol11jjjjjjjjjjjjjj11lo.......',
  '.......oo111jjjjjjjjjjjj111oo.......',
  '........o1111oo1111oo11111o.........',
  '........oo11o..o11o..o111oo.........',
  '.........ooo....oo....ooo...........',
];

const SLIME_BODY_SQUASH: readonly string[] = [
  '.............oooooooooooo.............',
  '........ooooollllllllllllooooo........',
  '.....ooolll5555lllllllllkkkkklooo.....',
  '...oolll555llkkkkkkkkkkkkkkkkkkkloo...',
  '..oll55lkkkkkkkkkooooookkkkkkjjjjklo..',
  '.oll5lkkkkkkkkkkogghhgokkkkkkkjjjjjlo.',
  '.olkkkkkkoookkkoghwwwhgokkkoookkjjjlo.',
  'oolkkkkkoeheokkoghwwwhgokkoeheokkjjloo',
  'olkkkkkkkoookkkkogghhgokkkkoookkkjjjlo',
  'oljjkkkkkkkkkkkkkooooookkkkkkkkkjjjjlo',
  'oljjjjkkkkkkkkkkkkkkkkkkkkkkkkkjjjjjlo',
  'ol1jjjjjjkkkkkkoooooooookkkkjjjjjjj1lo',
  'ol11jjjjjjjjjjkkkkkkkkkkkjjjjjjjjj11lo',
  'ol1111jjjjjjjjjjjjjjjjjjjjjjjjjj1111lo',
  'oo111111jjjjjjjjjjjjjjjjjjjjjj111111oo',
  '.o111oo1111111oo11111oo1111111oo1111o.',
  '.oooo..ooooooo..ooooo..ooooooo..ooooo.',
];

// ============================================================================
// 4. EARTH GUARDIAN -> UNDERGROUND WORM (Mandibles, Armored Overlapping Rings, Drill Tail)
// ============================================================================

// Facing RIGHT (+X), 32x32 head frame
const WORM_HEAD_OPEN: readonly string[] = [
  '............ooooo...............',
  '.........ooo44332oo.............',
  '.......oo443322o211oo...........',
  '.....oo443322o3432111oo....ooo..',
  '....o44332o12o44321111oo..owwwo.',
  '...o4332o1122o3321o2111o.ow44wo.',
  '..o432o112332o221o33211oow43wo..',
  '.o432o1234432o21o343211oo432o...',
  '.o32o1234g432o1o34432111o21o....',
  'o432o234gg432o1o3332o111oo......',
  'o321o23444321o1o221oee1o........',
  'o321o23332211o1o21oehheo........',
  'o211o12221111o1o11oeeeeo........',
  'o211o1111111oo1o111oooo.........',
  'o211o111111oo..o111o............',
  'o211o111111oo..o111o............',
  'o211o1111111oo1o111oooo.........',
  'o211o12221111o1o11oeeeeo........',
  'o321o23332211o1o21oehheo........',
  'o321o23444321o1o221oee1o........',
  'o432o234gg432o1o3332o111oo......',
  '.o32o1234g432o1o34432111o21o....',
  '.o432o1234432o21o343211oo432o...',
  '..o432o112332o221o33211oow43wo..',
  '...o4332o1122o3321o2111o.ow44wo.',
  '....o44332o12o44321111oo..owwwo.',
  '.....oo443322o3432111oo....ooo..',
  '.......oo443322o211oo...........',
  '.........ooo44332oo.............',
  '............ooooo...............',
];

const WORM_HEAD_SNAP: readonly string[] = [
  '............ooooo...............',
  '.........ooo44332oo.............',
  '.......oo443322o211oo...........',
  '.....oo443322o3432111oo.........',
  '....o44332o12o44321111oo........',
  '...o4332o1122o3321o2111oo.......',
  '..o432o112332o221o332111oo......',
  '.o432o1234432o21o34321111oo.....',
  '.o32o1234g432o1o3443211o43wo....',
  'o432o234gg432o1o3332o11ow44wo...',
  'o321o23444321o1o221oeeoowwwwo...',
  'o321o23332211o1o21oehheoo432o...',
  'o211o12221111o1o11oeeeeoo21wo...',
  'o211o1111111oo1o111oooooowwwo...',
  'o211o111111oo..o11111111oowwo...',
  'o211o111111oo..o11111111oowwo...',
  'o211o1111111oo1o111oooooowwwo...',
  'o211o12221111o1o11oeeeeoo21wo...',
  'o321o23332211o1o21oehheoo432o...',
  'o321o23444321o1o221oeeoowwwwo...',
  'o432o234gg432o1o3332o11ow44wo...',
  '.o32o1234g432o1o3443211o43wo....',
  '.o432o1234432o21o34321111oo.....',
  '..o432o112332o221o332111oo......',
  '...o4332o1122o3321o2111oo.......',
  '....o44332o12o44321111oo........',
  '.....oo443322o3432111oo.........',
  '.......oo443322o211oo...........',
  '.........ooo44332oo.............',
  '............ooooo...............',
];

// 22x22 armored rock-iron ring with dorsal spike & glowing emerald ore vein
const WORM_BODY_F0: readonly string[] = [
  '........oooo..........',
  '.......ow432o.........',
  '.....ooo4432oo........',
  '...oo443322o21oo......',
  '..o44332o2332o11o.....',
  '.o4332o1234432o11o....',
  '.o332o1234g432o21o....',
  'o432o1234ggh32o211o...',
  'o321o1234ggh32o211o...',
  'o321o12344g432o211o...',
  'o211o123333322o111o...',
  'o211o122222221o111o...',
  'o211o123333322o111o...',
  'o321o12344g432o211o...',
  'o321o1234ggh32o211o...',
  'o432o1234ggh32o211o...',
  '.o332o1234g432o21o....',
  '.o4332o1234432o11o....',
  '..o44332o2332o11o.....',
  '...oo443322o21oo......',
  '.....ooo4432oo........',
  '........oooo..........',
];

const WORM_BODY_F1: readonly string[] = [
  '.........oooo.........',
  '........ow432o........',
  '.....ooo4432oo........',
  '...oo443322o21oo......',
  '..o44332o2332o11o.....',
  '.o4332o1234432o11o....',
  '.o332o12344432o21o....',
  'o432o12344g432o211o...',
  'o321o1234ggh32o211o...',
  'o321o1234ggh32o211o...',
  'o211o12334g422o111o...',
  'o211o122222221o111o...',
  'o211o12334g422o111o...',
  'o321o1234ggh32o211o...',
  'o321o1234ggh32o211o...',
  'o432o12344g432o211o...',
  '.o332o12344432o21o....',
  '.o4332o1234432o11o....',
  '..o44332o2332o11o.....',
  '...oo443322o21oo......',
  '.....ooo4432oo........',
  '.........oooo.........',
];

// 24x18 pointed armored drill tail
const WORM_TAIL_MATRIX: readonly string[] = [
  '.............oooo.......',
  '..........ooo4432o......',
  '.......ooo443o3211o.....',
  '.....oo4432o33o2111o....',
  '...oo432o23o34o21111o...',
  '..o432o2343o4go211111o..',
  '.ow32o23443o4go211111o..',
  'oww2o123332o33o111111o..',
  'owww1o12221o22o111111o..',
  'owww1o12221o22o111111o..',
  'oww2o123332o33o111111o..',
  '.ow32o23443o4go211111o..',
  '..o432o2343o4go211111o..',
  '...oo432o23o34o21111o...',
  '.....oo4432o33o2111o....',
  '.......ooo443o3211o.....',
  '..........ooo4432o......',
  '.............oooo.......',
];

// ============================================================================
// 5. AIR GUARDIAN -> STORM GRIFFIN (Eagle Head, Armored Chest, Lion Hindquarters & Tail)
// ============================================================================

const GRIFFIN_BODY_MATRIX: readonly string[] = [
  '..............................oooo......',
  '............................oo5544o.....',
  '...........................o5543345o....',
  '..........................o5433o455o....',
  '.........................o5432o4e45oo...',
  '........................o5432o44o4ccbo..',
  '.......................o5432o443oocbbo..',
  '......................o5432o44321oocbo..',
  '.....................o5432o343211o.oo...',
  '....................o4432o2bcbc21o......',
  '....ooo............o4332o2bcccb21o......',
  '...occbo.........oo4322o2bcggcb21o......',
  '..occbbo.......oo33221o2bbccbb211o......',
  '..oobbo......oo332211o22bbbb2211o.......',
  '....obo....oo3322111o23222222111o.......',
  '....obo...o43322111o33322112211o........',
  '.....obo.o43221111o332211o1111o.........',
  '......obo43211o11o322111o.o111o.........',
  '.......oo3211o111o22111o..o432o.........',
  '........o321o1111o1111o...o432o.........',
  '........o211o11o21o11o....o321o.........',
  '........o21o11o.o21o1o....o321o.........',
  '........o11o1o..o11oo.....owwwo.........',
  '.......owwwo1o..owwwo....ow.w.wo........',
  '......ow.w.wo..ow.w.wo..................',
];

const GRIFFIN_WING_HIGH: readonly string[] = [
  '..oooo..................',
  '.o5554o.................',
  'o554434o................',
  'o5433o45o...............',
  '.o432o445o..............',
  '..o32o4345o.............',
  '...oo432o45o............',
  '....o432o345o...........',
  '.....o32o3345o..........',
  '......o2o23345o.........',
  '.......oo22334o.........',
  '........o12232o.........',
  '.........oo12o..........',
];

const GRIFFIN_WING_MID: readonly string[] = [
  '......oooooooo..........',
  '...ooo55555544oo........',
  '.oo554444o444455o.......',
  'o554333oo443o4455o......',
  'o43322o44321o3445o......',
  '.o321o33211oo334o.......',
  '..ooo2211o..o232o.......',
  '....oo11o....ooo........',
];

const GRIFFIN_WING_LOW: readonly string[] = [
  '.............oooo.......',
  '...........oo5543o......',
  '.........oo544321o......',
  '.......oo5432o211o......',
  '.....oo5432o3321o.......',
  '...oo5432o44321o........',
  '..o55432o54321o.........',
  '.o55432o55432o..........',
  'o55442o.o542o...........',
  'oo44o...oo2o............',
];

const GRIFFIN_WING_DIVE: readonly string[] = [
  '............ooooo.......',
  '........ooo555544o......',
  '....ooo5544o444455o.....',
  '.oo554332oo432o445o.....',
  'o543211o33211o334o......',
  '.oo211o.oo11o.ooo.......',
];

// ============================================================================
// 6. LORD OF ANCIENT BALANCE -> CELESTIAL CHINESE DRAGON (Antlers, Whiskers, Claws, Flame Tail)
// ============================================================================

// Facing RIGHT (+X), 32x32 majestic horned dragon head
const DRAGON_HEAD_F0: readonly string[] = [
  '....oo.......oo.................',
  '...obco.....obco................',
  '....obco...obco.................',
  '.....obcooobco..................',
  '......obcccbbo..oooo............',
  '.....ooaabbccbo44332oo..........',
  '....og44oabbbo44332211oo........',
  '...oggh4o4332o4432111111oo......',
  '..og4432o4321o3321oee11111o.....',
  '.og4321o43211o221oehhe11111o....',
  'og4321o332111o211oeeee111122o...',
  'o4321o3321232o1111oooo1123445o..',
  'o321o23212343o11111111234555o...',
  'o321o22123443o1111111234wwwo....',
  'o211o22123332o1111111o1o1w1o....',
  'o211o11122221o111111oo.ooooo....',
  'o211o11122221o11111oo....b......',
  'o211o22123332o11111o.....bc.....',
  'o321o22123443o111111oo...o.bc...',
  'o321o23212343o1111111oo..o..bc..',
  'o4321o3321232o11111111oo.o...b..',
  'og4321o332111o2111oww111oo......',
  '.og4321o43211o221o1234432o......',
  '..og4432o4321o332o123321o.......',
  '...oggh4o4332o443o11221o........',
  '....og44oabbbo4432oo11o.........',
  '.....ooaabbccbo44332oo..........',
  '......obcccbbo..oooo............',
  '.....obcooobco..................',
  '....obco...obco.................',
];

const DRAGON_HEAD_F1: readonly string[] = [
  '....oo.......oo.................',
  '...obco.....obco................',
  '....obco...obco.................',
  '.....obcooobco..................',
  '......obcccbbo..oooo............',
  '.....ooaabbccbo44332oo..........',
  '....og44oabbbo44332211oo........',
  '...oggh4o4332o4432111111oo......',
  '..og4432o4321o3321oee11111o.....',
  '.og4321o43211o221oehhe11111o....',
  'og4321o332111o211oeeee111122o...',
  'o4321o3321232o1111oooo1123445o..',
  'o321o23212343o11111111234wwwo...',
  'o321o22123443o11111111o1w1o.....',
  'o211o22123332o111111ghhooo......',
  'o211o11122221o11111ghhho........',
  'o211o11122221o11111ghhho........',
  'o211o22123332o111111ghhooo......',
  'o321o22123443o11111111o1w1o.....',
  'o321o23212343o11111111234wwwo...',
  'o4321o3321232o1111111123445o....',
  'og4321o332111o21111111232o..bc..',
  '.og4321o43211o2211111121o....bc.',
  '..og4432o4321o33211111oo......b.',
  '...oggh4o4332o4432111o..........',
  '....og44oabbbo4432oo1o..........',
  '.....ooaabbccbo44332oo..........',
  '......obcccbbo..oooo............',
  '.....obcooobco..................',
  '....obco...obco.................',
];

// 22x22 overlapping dragon scale ring with golden dorsal ridge & belly plates
const DRAGON_BODY_F0: readonly string[] = [
  '.......oooo...........',
  '.....oobccbo..........',
  '....oabcccboo.........',
  '...oo4433221oo........',
  '..o4433o2332o1o.......',
  '.o4332o234432o1o......',
  '.o332o2345432o11o.....',
  'o432o23444321o211o....',
  'o321o233o3321o211o....',
  'o321o2343o321o211o....',
  'o211o23443o21o111o....',
  'o211o23332o21o111o....',
  'o211o12221o11o111o....',
  'o321o12321o11o211o....',
  'o321oabbbbbo1o211o....',
  'o432oabcccbbo211o.....',
  '.o332oabbbbo211o......',
  '.o4332oaaao111o.......',
  '..o4433ooo111o........',
  '...oo443321oo.........',
  '.....oooooo...........',
];

const DRAGON_BODY_F1: readonly string[] = [
  '........oooo..........',
  '......oobccbo.........',
  '.....oabcccboo........',
  '...oo4433221oo........',
  '..o4433o2332o1o.......',
  '.o4332o234432o1o......',
  '.o332o2345432o11o.....',
  'o432o23444321o211o....',
  'o321o2343o321o211o....',
  'o321o233o3321o211o....',
  'o211o23443o21o111o....',
  'o211o23332o21o111o....',
  'o211o12221o11o111o....',
  'o321o12321o11o211o....',
  'o321oabbbbbo1o211o....',
  'o432oabcccbbo211o.....',
  '.o332oabbbbo211o......',
  '.o4332oaaao111o.......',
  '..o4433ooo111o........',
  '...oo443321oo.........',
  '.....oooooo...........',
];

// 22x22 dragon clawed leg segment (rendered on front & rear leg indices)
const DRAGON_CLAW_LEG_OVERLAY: readonly string[] = [
  '.......o321o..........',
  '......o4321o..........',
  '.....o4321oo..........',
  '....owwwo2o...........',
  '...ow.w.wo............',
];

// 24x18 flaming celestial dragon tail
const DRAGON_TAIL_MATRIX: readonly string[] = [
  '..........ooo...........',
  '........oobcco..........',
  '......oogghh43o.........',
  '....oog44ggh432o........',
  '..oog4433ggh4321o.......',
  '.og4432o44gh43211o......',
  'og4321o4432o332111o.....',
  'og321o33211o2321111o....',
  'oggh4o22111o2211111o....',
  'oggh4o22111o2211111o....',
  'og321o33211o2321111o....',
  'og4321o4432o332111o.....',
  '.og4432o44gh43211o......',
  '..oog4433ggh4321o.......',
  '....oog44ggh432o........',
  '......oogghh43o.........',
  '........oobcco..........',
  '..........ooo...........',
];

// ============================================================================
// 7. ECHO FIRE GUARDIAN -> OBSIDIAN ASH KNIGHT (Broken Crown Helm, Cape, Giant Ember Greatsword)
// ============================================================================

const ASH_KNIGHT_BODY_MATRIX: readonly string[] = [
  '............oo..oo..oo..................',
  '...........o34oo45oo43o.................',
  '...........o2344444432o.................',
  '..........o1233o33o3321o................',
  '..........o122oeeeeo221o................',
  '..........o122oehheo221o................',
  '..........o112oeeeeo211o................',
  '.........oo1122oooo2211oo...............',
  '......ooo4433o123321o3344ooo............',
  '....oo4433221o234432o1223344oo..........',
  '...o433221o11o23gg32o11o122334o.........',
  '..oa32211o122o2ghhg2o221o11223ao........',
  '.oaa2111o1232o23gg32o2321o1112aao.......',
  '.oab211o12342o123321o24321o112bao.......',
  'oaab11o123321o122221o123321o11baao......',
  'oabbo1o122211o11oo11o112221o1obbao......',
  'oabo.oo111111o22cc22o111111oo.obao......',
  'oao...o112211o123321o112211o...oao......',
  'oo....o123321o112211o123321o....oo......',
  '.....oa12321o11o..o11o12321ao...........',
  '....oaa12211o11o..o11o11221aao..........',
  '....oab1221o121o..o121o1221bao..........',
  '...oab1121o1221o..o1221o1211bao.........',
  '...oao1111o1221o..o1221o1111oao.........',
  '...oo.o111o1211o..o1121o111o.oo.........',
  '......o221o121o....o121o122o............',
  '.....o3321o111o....o111o1233o...........',
  '.....o2211o11o......o11o1122o...........',
  '.....oooooooo........oooooooo...........',
];

// Giant Glowing Ember Greatsword — 3 animated orientations (guard, raised slam, forward cleave)
const ASH_SWORD_GUARD: readonly string[] = [
  '.........ooo...',
  '........ohgho..',
  '.......oghhgo..',
  '......og4hhgo..',
  '.....og43hhgo..',
  '....og432hgo...',
  '...og4321go....',
  '..og4321go.....',
  '.og4321go......',
  '.og321go.......',
  'o4321go........',
  'ow432o.........',
  'oow4o..........',
  '..o21o.........',
  '...oo..........',
];

const ASH_SWORD_RAISED: readonly string[] = [
  '...ooo.........',
  '..ohgho........',
  '..oghhgo.......',
  '..og4hhgo......',
  '..og43hhgo.....',
  '..og432hgo.....',
  '..og4321go.....',
  '..og4321go.....',
  '..og4321go.....',
  '..og4321go.....',
  'oow4321wwoo....',
  'oo4321134oo....',
  '...o211o.......',
  '...o211o.......',
  '...oowoo.......',
];

const ASH_SWORD_CLEAVE: readonly string[] = [
  '......................ooo.....',
  '................oooooghgho....',
  '.........ooooooog4444hhghgo...',
  '..oow433344444444ggggghhhggo..',
  'oow432221112223334444gggghho..',
  '..oow433344444444ggggghhhggo..',
  '.........ooooooog4444hhghgo...',
  '................oooooghgho....',
  '......................ooo.....',
];

// ============================================================================
// 8. ECHO WATER GUARDIAN -> DEEP SEA KRAKEN (Armored Octopus Dome, 4 Abyssal Eyes, Beak)
// ============================================================================

const KRAKEN_MANTLE_F0: readonly string[] = [
  '............oooooooo............',
  '.........ooo44444433ooo.........',
  '.......oo44554433332221oo.......',
  '......o4455443o3322o22111o......',
  '.....o4454332o34321o211111o.....',
  '....o4443322o344321o2111111o....',
  '...o4433221o3454321o21111111o...',
  '...o4332211o3443211o21111111o...',
  '..o4332211o23332111o111111111o..',
  '..o4322111o22221111o111111111o..',
  '..o3322111o11111111o111111111o..',
  '..o32211111o111111o1111111111o..',
  '..o321111oo1111111111oo111111o..',
  '.o432111oeeo11111111oeeo111121o.',
  '.o33211oehheo112211oehheo11221o.',
  '.o32211oeeeeo123321oeeeeo11221o.',
  '..o32111oooo12333211oooo11221o..',
  '..o2211oeeo112333211oeeo11211o..',
  '...o211oeheo1122211oeheo1111o...',
  '...o2111ooo111o11o11ooo11111o...',
  '....o11111111owwwo111111111o....',
  '....oo111221ow4w4wo1221111oo....',
  '.....oo12321oowwwoo123211oo.....',
  '......oo232111ooo1112321oo......',
  '.......oo11111111111111oo.......',
  '........oooooooooooooooo........',
];

const KRAKEN_MANTLE_F1: readonly string[] = [
  '.............oooooo.............',
  '.........ooo44444433ooo.........',
  '.......oo44554433332221oo.......',
  '......o4455443o3322o22111o......',
  '.....o4454332o34321o211111o.....',
  '....o4443322o344321o2111111o....',
  '...o4433221o3454321o21111111o...',
  '..o44332211o3443211o211111111o..',
  '..o4332211o23332111o111111111o..',
  '..o4322111o22221111o111111111o..',
  '.o43322111o11111111o1111111111o.',
  '.o332211111o111111o11111111111o.',
  '.o3221111oo1111111111oo1111111o.',
  '.o432111oeeo11111111oeeo111121o.',
  '.o33211oehheo112211oehheo11221o.',
  '.o32211oeeeeo123321oeeeeo11221o.',
  '..o32111oooo12333211oooo11221o..',
  '..o2211oeeo112333211oeeo11211o..',
  '...o211oeheo1122211oeheo1111o...',
  '...o2111ooo111o11o11ooo11111o...',
  '....o1111111oww4wwo11111111o....',
  '....oo11122ow44w44wo221111oo....',
  '.....oo12321oowwwoo123211oo.....',
  '......oo232111ooo1112321oo......',
  '.......oo11111111111111oo.......',
  '........oooooooooooooooo........',
];

const KRAKEN_STATIC_TENTACLE_L: readonly string[] = [
  '......oo32o.',
  '.....o4321o.',
  '....o432o1o.',
  '...o432ow1o.',
  '..o432o11o..',
  '.o432ow1o...',
  '.o321o1o....',
  'o432ow1o....',
  'o321o1o.....',
  'oo21oo......',
  '.ooo........',
];

const KRAKEN_STATIC_TENTACLE_R: readonly string[] = [
  '.o23oo......',
  '.o1234o.....',
  '.o1o234o....',
  '.o1wo234o...',
  '..o11o234o..',
  '...o1wo234o.',
  '....o1o123o.',
  '....o1wo234o',
  '.....o1o123o',
  '......oo12oo',
  '........ooo.',
];

// ============================================================================
// PACK 1 COMPOSITE RENDERERS (100% ASCII MATRICES, ZERO ELLIPSES/BAYER)
// ============================================================================

export function renderPack1SingleBossFrame(
  target: PixelPlotTarget,
  bossId: Pack1BossId,
  frameIdx: number,
  palette: AsciiPixelPalette
): void {
  switch (bossId) {
    case 'ancient_root_guardian': {
      // Frame 0: idle guard, Frame 1: heavy march step, Frame 2: dual-arm slam
      const bodyY = frameIdx === 1 ? 14 : frameIdx === 2 ? 17 : 15;
      stampAsciiMatrix(target, 12, bodyY, TREANT_BODY_MATRIX, palette);
      // Hanging vines on both shoulders (sway per frame)
      const vineDx = frameIdx === 1 ? 1 : frameIdx === 2 ? -1 : 0;
      stampAsciiMatrix(target, 14 + vineDx, bodyY + 6, TREANT_VINE_SWAY, palette);
      stampAsciiMatrix(target, 42 - vineDx, bodyY + 7, TREANT_VINE_SWAY, palette);
      if (frameIdx === 2) {
        stampAsciiMatrix(target, 2, bodyY + 5, TREANT_ARM_SLAM_L, palette);
        stampAsciiMatrix(target, 46, bodyY + 5, TREANT_ARM_SLAM_R, palette);
      } else {
        const armY = frameIdx === 1 ? bodyY + 11 : bodyY + 13;
        stampAsciiMatrix(target, 4, armY, TREANT_ARM_IDLE_L, palette);
        stampAsciiMatrix(target, 45, armY - 1, TREANT_ARM_IDLE_R, palette);
      }
      break;
    }

    case 'fire_guardian': {
      // 4-frame wing flap + ember tail wave
      const wingMatrices = [
        PHOENIX_WING_HIGH,
        PHOENIX_WING_MID,
        PHOENIX_WING_LOW,
        PHOENIX_WING_DIVE,
      ] as const;
      const wingOffsets: readonly (readonly [number, number])[] = [
        [2, 5],
        [1, 16],
        [4, 24],
        [2, 18],
      ];
      const f = frameIdx % 4;
      const tailMatrix = f % 2 === 0 ? PHOENIX_TAIL_F0 : PHOENIX_TAIL_F1;
      const bodyY = f === 0 ? 15 : f === 2 ? 12 : 14;
      // Back wing (slightly shifted)
      const [wx, wy] = wingOffsets[f];
      stampAsciiMatrix(target, wx + 22, wy - 2, wingMatrices[f], palette, true);
      // Tail behind body
      stampAsciiMatrix(target, 8, bodyY + 15, tailMatrix, palette);
      // Main phoenix body & hooked beak
      stampAsciiMatrix(target, 15, bodyY, PHOENIX_BODY_MATRIX, palette);
      // Foreground wing
      stampAsciiMatrix(target, wx, wy, wingMatrices[f], palette, false);
      break;
    }

    case 'water_guardian': {
      // Frame 0: idle wobble, Frame 1: airborne stretch, Frame 2: impact squash
      if (frameIdx === 1) {
        stampAsciiMatrix(target, 19, 4, SLIME_CROWN_MATRIX, palette);
        stampAsciiMatrix(target, 12, 13, SLIME_BODY_JUMP, palette);
      } else if (frameIdx === 2) {
        stampAsciiMatrix(target, 19, 19, SLIME_CROWN_MATRIX, palette);
        stampAsciiMatrix(target, 11, 28, SLIME_BODY_SQUASH, palette);
      } else {
        stampAsciiMatrix(target, 19, 10, SLIME_CROWN_MATRIX, palette);
        stampAsciiMatrix(target, 11, 19, SLIME_BODY_IDLE, palette);
      }
      break;
    }

    case 'air_guardian': {
      // Storm Griffin: 4-frame flapping white-gold wings + eagle/lion composite
      const wingMatrices = [
        GRIFFIN_WING_HIGH,
        GRIFFIN_WING_MID,
        GRIFFIN_WING_LOW,
        GRIFFIN_WING_DIVE,
      ] as const;
      const wingOffsets: readonly (readonly [number, number])[] = [
        [12, 4],
        [10, 14],
        [13, 21],
        [11, 15],
      ];
      const f = frameIdx % 4;
      const bodyY = f === 0 ? 18 : f === 2 ? 15 : 17;
      const [wx, wy] = wingOffsets[f];
      // Far wing behind back
      stampAsciiMatrix(target, wx + 8, wy - 3, wingMatrices[f], palette, false);
      // Griffin body (eagle head + armored chest + lion legs + lion tail)
      stampAsciiMatrix(target, 12, bodyY, GRIFFIN_BODY_MATRIX, palette);
      // Near foreground wing attached at shoulder
      stampAsciiMatrix(target, wx, wy, wingMatrices[f], palette, false);
      break;
    }

    case 'echo_fire_guardian': {
      // Obsidian Ash Knight: Frame 0 guard, Frame 1 greatsword raised, Frame 2 blazing forward cleave
      const bodyY = frameIdx === 2 ? 15 : 14;
      if (frameIdx === 0) {
        stampAsciiMatrix(target, 10, bodyY, ASH_KNIGHT_BODY_MATRIX, palette);
        stampAsciiMatrix(target, 42, bodyY + 5, ASH_SWORD_GUARD, palette);
      } else if (frameIdx === 1) {
        stampAsciiMatrix(target, 41, bodyY - 8, ASH_SWORD_RAISED, palette);
        stampAsciiMatrix(target, 10, bodyY, ASH_KNIGHT_BODY_MATRIX, palette);
      } else {
        stampAsciiMatrix(target, 8, bodyY, ASH_KNIGHT_BODY_MATRIX, palette);
        stampAsciiMatrix(target, 32, bodyY + 11, ASH_SWORD_CLEAVE, palette);
      }
      break;
    }

    case 'echo_water_guardian': {
      // Deep Sea Kraken: Armored octopus dome + 4 abyssal eyes + beak + base shoulder tentacles
      // (Live 6-8 undulating articulated tentacles are animated in BossFantasticRenderer!)
      const bobY = frameIdx === 1 ? 6 : frameIdx === 2 ? 9 : 7;
      const mantle = frameIdx === 2 ? KRAKEN_MANTLE_F1 : KRAKEN_MANTLE_F0;
      stampAsciiMatrix(target, 14, bobY, mantle, palette);
      // Flanking stub/upper tentacles baked cleanly onto sprite for silhouette richness
      const spread = frameIdx === 2 ? 2 : frameIdx === 1 ? -1 : 0;
      stampAsciiMatrix(target, 6 - spread, bobY + 21, KRAKEN_STATIC_TENTACLE_L, palette);
      stampAsciiMatrix(target, 42 + spread, bobY + 21, KRAKEN_STATIC_TENTACLE_R, palette);
      break;
    }

    default:
      break;
  }
}

export function renderPack1SegmentedPart(
  target: PixelPlotTarget,
  bossId: 'earth_guardian' | 'lord_of_ancient_balance',
  part: 'head' | 'body' | 'clawed_body' | 'tail',
  frameIdx: number,
  palette: AsciiPixelPalette
): void {
  if (bossId === 'earth_guardian') {
    if (part === 'head') {
      stampAsciiMatrix(target, 0, 1, frameIdx === 1 ? WORM_HEAD_SNAP : WORM_HEAD_OPEN, palette);
    } else if (part === 'tail') {
      stampAsciiMatrix(target, 0, 0, WORM_TAIL_MATRIX, palette);
    } else {
      stampAsciiMatrix(target, 0, 0, frameIdx === 1 ? WORM_BODY_F1 : WORM_BODY_F0, palette);
    }
    return;
  }

  // lord_of_ancient_balance -> Celestial Chinese Dragon
  if (part === 'head') {
    stampAsciiMatrix(target, 0, 1, frameIdx === 1 ? DRAGON_HEAD_F1 : DRAGON_HEAD_F0, palette);
  } else if (part === 'tail') {
    stampAsciiMatrix(target, 0, 0, DRAGON_TAIL_MATRIX, palette);
  } else {
    stampAsciiMatrix(target, 0, 1, frameIdx === 1 ? DRAGON_BODY_F1 : DRAGON_BODY_F0, palette);
    if (part === 'clawed_body') {
      stampAsciiMatrix(target, 0, 17, DRAGON_CLAW_LEG_OVERLAY, palette);
    }
  }
}
