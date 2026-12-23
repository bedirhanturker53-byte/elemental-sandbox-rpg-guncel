import type Phaser from 'phaser';
import type { MinionTypeId } from '../data/types';

export type MinionAnimFrame4 = 0 | 1 | 2 | 3;

export const MINION_SPRITE_SIZE = 18;

export function getMinionFrameTextureKey(
  minionType: MinionTypeId,
  frame: MinionAnimFrame4
): string {
  return `minion_${minionType}_f${frame}`;
}

interface MinionPixelGrid {
  readonly rows: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
}

const SLIME_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  O: '#14532d',
  D: '#15803d',
  M: '#22c55e',
  L: '#86efac',
  H: '#dcfce7',
  E: '#052e16',
  W: '#f8fafc',
  C: '#4ade80',
});

const EMBER_IMP_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  O: '#3b0a06',
  D: '#991b1b',
  M: '#dc2626',
  L: '#f97316',
  Y: '#fde047',
  W: '#fffbeb',
  H: '#451a03',
  G: '#fb923c',
});

const STORM_RAVEN_PALETTE: Readonly<Record<string, string>> = Object.freeze({
  O: '#0f172a',
  D: '#1e1b4b',
  M: '#312e81',
  L: '#6366f1',
  C: '#38bdf8',
  Y: '#fde047',
  W: '#f8fafc',
});

function buildSlimeFrame(frame: MinionAnimFrame4): MinionPixelGrid {
  // 18x18 cute sculpted elemental forest slime minion with squash/stretch & shiny leaf crown
  if (frame === 1) {
    // Stretched hop up
    return {
      palette: SLIME_PALETTE,
      rows: [
        '........OO........',
        '.......OLLOO......',
        '......OOLDO.......',
        '.....OOOOOOO......',
        '....OOMMLLMMO.....',
        '...OMMHHLLMMMO....',
        '...OMHLLLLMMMO....',
        '..OMMLLMLLMMMO....',
        '..OMMEWMMMEWMO....',
        '..OMMEEMMMEEMO....',
        '..OMMMMMMMMMMO....',
        '..ODMMMMMMMMDO....',
        '...ODDDDDDDDO.....',
        '....OOOOOOOO......',
        '..................',
        '..................',
        '..................',
        '..................',
      ],
    };
  }
  if (frame === 3) {
    // Squashed landing
    return {
      palette: SLIME_PALETTE,
      rows: [
        '..................',
        '..................',
        '..................',
        '..................',
        '........OO........',
        '.......OLLOO......',
        '.....OOOOOOOO.....',
        '...OOMMMLLMMOO....',
        '..OMMHHLLLLMMMO...',
        '.OMMMLLLLLLMMMMO..',
        '.OMMEWMMMMMEWMMO..',
        '.OMMEEMMMMMEEMMO..',
        '.ODMMMMMMMMMMMDO..',
        '.ODDDDDDDDDDDDDO..',
        '..OOOOOOOOOOOOO...',
        '..................',
        '..................',
        '..................',
      ],
    };
  }
  const eyeShift = frame === 2 ? 1 : 0;
  const eyeRowTop = eyeShift ? '..OMMMEWMMMEWO....' : '..OMMEWMMMEWMO....';
  const eyeRowBot = eyeShift ? '..OMMMEEMMMEEO....' : '..OMMEEMMMEEMO....';
  return {
    palette: SLIME_PALETTE,
    rows: [
      '..................',
      '........OO........',
      '.......OLLOO......',
      '......OOLDO.......',
      '....OOOOOOOOO.....',
      '...OMMMLLMMMMO....',
      '..OMMHHLLLMMMMO...',
      '..OMHLLLLLMMMMO...',
      '..OMMMMMMMMMMMO...',
      eyeRowTop,
      eyeRowBot,
      '..OMMMMMMMMMMMO...',
      '..ODMMMMMMMMMDO...',
      '...ODDDDDDDDDO....',
      '....OOOOOOOOO.....',
      '..................',
      '..................',
      '..................',
    ],
  };
}

function buildEmberImpFrame(frame: MinionAnimFrame4): MinionPixelGrid {
  // 18x18 hovering fiery ember imp with tiny devil horns, flapping flame wings & glowing eyes
  const wingUp = frame === 0 || frame === 2;
  const bob = frame === 1 || frame === 2;
  if (wingUp) {
    return {
      palette: EMBER_IMP_PALETTE,
      rows: [
        bob ? '..................': '.....OO....OO.....',
        bob ? '.....OO....OO.....' : '....OHHO..OHHO....',
        '....OHHO..OHHO....',
        '.OO..OOMMMMOO..OO.',
        'OGYO.OMLLLLMO.OYGO',
        'OYYOOMMLLLLMMOOYYO',
        '.OO.OMMWYMWYMO.OO.',
        '....OMMYYMYYMO....',
        '....ODMMMMMMDO....',
        '.....ODLLLLDO.....',
        '....OODYYYYDOO....',
        '....ODDMLLMDDO....',
        '.....OODMMDOO.....',
        '......OOYYOO......',
        '.......OGGO.......',
        '........OO........',
        '..................',
        '..................',
      ],
    };
  }
  return {
    palette: EMBER_IMP_PALETTE,
    rows: [
      '..................',
      '.....OO....OO.....',
      '....OHHO..OHHO....',
      '.....OOMMMMOO.....',
      '....OMMLLLLMMO....',
      '....OMMWYMWYMO....',
      '.OO.OMMYYMYYMO.OO.',
      'OGYOOODMMMMDOOOYGO',
      'OYYO.ODLLLLDO.OYYO',
      '.OO.OODYYYYDOO.OO.',
      '....ODDMLLMDDO....',
      '.....OODMMDOO.....',
      '......OOGGOO......',
      '.......OYYO.......',
      '........OO........',
      '..................',
      '..................',
      '..................',
    ],
  };
}

function buildStormRavenFrame(frame: MinionAnimFrame4): MinionPixelGrid {
  // 18x18 electric storm raven with indigo plumage, lightning wing tips & bright yellow eyes
  const wingsHigh = frame === 0 || frame === 3;
  if (wingsHigh) {
    return {
      palette: STORM_RAVEN_PALETTE,
      rows: [
        '.OO............OO.',
        'OCYO..........OYCO',
        'OLLO..OOOOOO..OLLO',
        '.OMMOOMMMMMMOOMMO.',
        '..OMMMMMMMMMMMMO..',
        '...ODMMLLLLMDO....',
        '....OMMYWMMYWO....',
        '....OMMMMMMMMO....',
        '.....ODMMYYDO.....',
        '.....ODDMDDDO.....',
        '......ODMMDO......',
        '.....OODCCDOO.....',
        '....OODDDDDDOO....',
        '.....OO....OO.....',
        '..................',
        '..................',
        '..................',
        '..................',
      ],
    };
  }
  return {
    palette: STORM_RAVEN_PALETTE,
    rows: [
      '..................',
      '......OOOOOO......',
      '.....OMMMMMMO.....',
      '....OMMLLMMMMO....',
      '....OMMYWMMYWO....',
      '...OOMMMMMMMMOO...',
      '.OOMMMMDMMYMMMMOO.',
      'OCLLMMODDDDMMLLCCO',
      'OYYO..ODMMDO..OYYO',
      '.OO..OODCCDOO..OO.',
      '....OODDDDDDOO....',
      '.....OO....OO.....',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
    ],
  };
}

function paintGridToTexture(
  scene: Phaser.Scene,
  key: string,
  grid: MinionPixelGrid
): void {
  if (scene.textures.exists(key)) {
    return;
  }
  const canvasTex = scene.textures.createCanvas(
    key,
    MINION_SPRITE_SIZE,
    MINION_SPRITE_SIZE
  );
  if (!canvasTex) {
    return;
  }
  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, MINION_SPRITE_SIZE, MINION_SPRITE_SIZE);

  for (let y = 0; y < grid.rows.length && y < MINION_SPRITE_SIZE; y += 1) {
    const row = grid.rows[y];
    for (let x = 0; x < row.length && x < MINION_SPRITE_SIZE; x += 1) {
      const ch = row[x];
      if (ch === '.') {
        continue;
      }
      const color = grid.palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  canvasTex.refresh();
}

export function ensureMinionSculptedFrames(
  scene: Phaser.Scene,
  minionType: MinionTypeId
): readonly [string, string, string, string] {
  const frames: readonly MinionAnimFrame4[] = [0, 1, 2, 3];
  const keys = frames.map((frame) => {
    const key = getMinionFrameTextureKey(minionType, frame);
    if (!scene.textures.exists(key)) {
      const grid =
        minionType === 'slime'
          ? buildSlimeFrame(frame)
          : minionType === 'ember_imp'
            ? buildEmberImpFrame(frame)
            : buildStormRavenFrame(frame);
      paintGridToTexture(scene, key, grid);
    }
    return key;
  });
  return [keys[0], keys[1], keys[2], keys[3]];
}
