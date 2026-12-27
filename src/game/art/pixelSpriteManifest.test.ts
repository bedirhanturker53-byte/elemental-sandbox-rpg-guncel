import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getAllBosses } from '../../data/BossRegistry';
import { getAllEnemies } from '../../data/EnemyRegistry';
import {
  ALL_PIXEL_SPRITE_FAMILY_IDS,
  computeSpritePlacement,
  computeSpriteVisualBounds,
  getAllPixelSpriteSheetEntries,
  getMappedPixelBossIds,
  PIXEL_BG_IMAGES,
  PIXEL_SPRITE_BASE_URL,
  PIXEL_SPRITE_FAMILIES,
  resolveBossPixelSpriteConfig,
  resolveEnemyPixelSpriteConfig,
  resolvePixelSheetEntry,
  resolveSpriteFlipX,
} from './PixelSpriteManifest';

function readPngDimensions(filePath: string): { readonly width: number; readonly height: number } {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 24, `PNG file too small: ${filePath}`);
  assert.equal(buf[0], 0x89, `Invalid PNG signature byte 0 in ${filePath}`);
  assert.equal(buf[1], 0x50, `Invalid PNG signature byte 1 in ${filePath}`);
  assert.equal(buf[2], 0x4e, `Invalid PNG signature byte 2 in ${filePath}`);
  assert.equal(buf[3], 0x47, `Invalid PNG signature byte 3 in ${filePath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

test('v5.1.0 PixelSpriteManifest: all 66 local CC0 PNGs exist on disk with exact matching frame dimensions', () => {
  const spritesDir = path.resolve(process.cwd(), 'public/sprites/hazir_sprites');
  const allSheets = getAllPixelSpriteSheetEntries();
  assert.equal(PIXEL_BG_IMAGES.length, 2);
  assert.equal(allSheets.length, 64);
  assert.equal(PIXEL_BG_IMAGES.length + allSheets.length, 66);

  const seenUrls = new Set<string>();

  for (const bg of PIXEL_BG_IMAGES) {
    assert.ok(bg.url.startsWith(`${PIXEL_SPRITE_BASE_URL}/`), `BG URL must be local: ${bg.url}`);
    assert.ok(!bg.url.includes('http'), `External URL forbidden: ${bg.url}`);
    assert.ok(!seenUrls.has(bg.url), `Duplicate BG URL: ${bg.url}`);
    seenUrls.add(bg.url);

    const filePath = path.join(spritesDir, bg.filename);
    assert.ok(fs.existsSync(filePath), `Missing background PNG on disk: ${filePath}`);
    const dims = readPngDimensions(filePath);
    assert.equal(dims.width, bg.width, `BG width mismatch for ${bg.filename}`);
    assert.equal(dims.height, bg.height, `BG height mismatch for ${bg.filename}`);
  }

  for (const sheet of allSheets) {
    assert.ok(sheet.url.startsWith(`${PIXEL_SPRITE_BASE_URL}/`), `Sheet URL must be local: ${sheet.url}`);
    assert.ok(!sheet.url.includes('http'), `External URL forbidden: ${sheet.url}`);
    assert.ok(!seenUrls.has(sheet.url), `Duplicate sheet URL: ${sheet.url}`);
    seenUrls.add(sheet.url);

    const filePath = path.join(spritesDir, sheet.filename);
    assert.ok(fs.existsSync(filePath), `Missing spritesheet PNG on disk: ${filePath}`);
    const dims = readPngDimensions(filePath);
    assert.equal(
      dims.height,
      sheet.frameHeight,
      `Frame height mismatch for ${sheet.filename}: got ${dims.height}, expected ${sheet.frameHeight}`
    );
    assert.equal(
      dims.width,
      sheet.frameWidth * sheet.frameCount,
      `Sheet width mismatch for ${sheet.filename}: got ${dims.width}, expected ${sheet.frameWidth * sheet.frameCount}`
    );
  }
});

test('v5.1.0 computeSpriteVisualBounds & computeSpritePlacement: exact foot pivot, flying center, and transparent fallback', () => {
  // 1. Grounded 100x100 frame with opaque sprite occupying rows y=30..69 (visibleHeight = 40px)
  const w = 100;
  const h = 100;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 30; y <= 69; y += 1) {
    for (let x = 40; x <= 59; x += 1) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 220;
      rgba[idx + 1] = 180;
      rgba[idx + 2] = 120;
      rgba[idx + 3] = 255;
    }
  }

  const grounded = computeSpriteVisualBounds(rgba, w, h, false);
  assert.equal(grounded.hasOpaquePixels, true);
  assert.equal(grounded.topY, 30);
  assert.equal(grounded.bottomY, 69);
  assert.equal(grounded.visibleHeight, 40);
  assert.equal(grounded.visibleWidth, 20);
  assert.equal(grounded.originX, 0.5);
  assert.ok(Math.abs(grounded.originY - 70 / 100) < 1e-6);

  const placement = computeSpritePlacement(grounded, 80);
  assert.equal(placement.scale, 2);
  assert.ok(Math.abs(placement.originY - 0.7) < 1e-6);

  // 2. Flying sprite: originY should be visual vertical midpoint (30 + 69 + 1) / 200 = 0.5
  const flying = computeSpriteVisualBounds(rgba, w, h, true);
  assert.ok(Math.abs(flying.originY - 0.5) < 1e-6);

  // 3. Fully transparent buffer falls back safely without NaN/Infinity
  const empty = new Uint8ClampedArray(32 * 32 * 4);
  const fallback = computeSpriteVisualBounds(empty, 32, 32, false);
  assert.equal(fallback.hasOpaquePixels, false);
  assert.equal(fallback.originY, 1);
  const emptyPlacement = computeSpritePlacement(fallback, 40);
  assert.ok(Number.isFinite(emptyPlacement.scale) && emptyPlacement.scale > 0);
});

test('v5.1.0 sprite orientation flipX, action fallbacks, and full enemy/boss coverage', () => {
  // Hero faces right by default -> flipX when facing left (-1)
  assert.equal(resolveSpriteFlipX('hero', 1), false);
  assert.equal(resolveSpriteFlipX('hero', -1), true);
  // Boar & Bee face left by default -> flipX when facing right (+1)
  assert.equal(resolveSpriteFlipX('boar', -1), false);
  assert.equal(resolveSpriteFlipX('boar', 1), true);
  assert.equal(resolveSpriteFlipX('bee', -1), false);
  assert.equal(resolveSpriteFlipX('bee', 1), true);

  // Fallback resolution never throws for any family x action
  const actions = ['idle', 'move', 'jump', 'fall', 'attack1', 'attack2', 'hit', 'death'] as const;
  for (const fam of ALL_PIXEL_SPRITE_FAMILY_IDS) {
    for (const act of actions) {
      const entry = resolvePixelSheetEntry(fam, act);
      assert.ok(entry.textureKey.length > 0 && entry.animKey.length > 0);
    }
  }
  assert.equal(resolvePixelSheetEntry('boar', 'attack1').action, 'move');
  assert.equal(resolvePixelSheetEntry('wiz1', 'attack2').action, 'attack1');
  assert.equal(resolvePixelSheetEntry('eye', 'move').action, 'idle');

  // Every enemy in EnemyRegistry maps to a valid pixel sprite family with valid visual height
  const usedEnemyFamilies = new Set<string>();
  for (const enemy of getAllEnemies()) {
    const cfg = resolveEnemyPixelSpriteConfig(
      enemy.id,
      enemy.behavior,
      enemy.elements,
      enemy.heightPx
    );
    assert.ok(PIXEL_SPRITE_FAMILIES[cfg.family], `Unknown family for enemy ${enemy.id}`);
    assert.ok(cfg.targetVisualHeight >= 18 && cfg.targetVisualHeight <= 56);
    usedEnemyFamilies.add(cfg.family);
  }
  for (const expectedFam of ['slime', 'bat', 'skel', 'goblin', 'mush', 'rat', 'boar', 'bee', 'eye']) {
    assert.ok(usedEnemyFamilies.has(expectedFam), `Expected enemy family "${expectedFam}" to be mapped`);
  }

  // Exact 7 designated showcase bosses map to giant pixel sprite sheets; remaining 8 use procedural fallback
  const mappedBossIds = getMappedPixelBossIds();
  assert.equal(mappedBossIds.length, 7);
  assert.equal(resolveBossPixelSpriteConfig('echo_fire_guardian')?.family, 'king');
  assert.equal(resolveBossPixelSpriteConfig('crimson_pharaoh')?.family, 'wiz1');
  assert.equal(resolveBossPixelSpriteConfig('frost_lord')?.family, 'wiz2');
  assert.equal(resolveBossPixelSpriteConfig('abyss_sovereign')?.family, 'wiz2');
  assert.equal(resolveBossPixelSpriteConfig('water_guardian')?.family, 'slime');
  assert.equal(resolveBossPixelSpriteConfig('water_guardian')?.showGoldCrown, true);
  assert.equal(resolveBossPixelSpriteConfig('void_eye_devourer')?.family, 'eye');
  assert.equal(resolveBossPixelSpriteConfig('ancient_root_guardian')?.family, 'mush');

  const allBosses = getAllBosses();
  assert.equal(allBosses.length, 15);
  const unmappedCount = allBosses.filter((b) => resolveBossPixelSpriteConfig(b.id) === null).length;
  assert.equal(unmappedCount, 8, 'Exactly 8 bosses should remain on crisp 1:1 procedural fallback');
});
