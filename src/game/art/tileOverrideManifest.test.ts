import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { WORLD_TILE_KEYS } from '../../assets/ProceduralAtlas';
import { getTreeBaseVariantAt, measureTreeHeightTiles } from '../../assets/treeVisualLogic';
import { BLOCK_ID } from '../../data/BlockRegistry';
import {
  BLOCK_TILE_OVERRIDE_KEYS,
  computeAnchoredDecorRect,
  computeOpaqueBoundsFromRgba,
  computeTallDoorWorldScale,
  computeTileOverrideInjectionPlan,
  computeTreeWorldScale,
  createTileOverrideEntry,
  getAllTileOverrideEntries,
  getTileOverrideEntriesByCategory,
  getTileOverrideEntry,
  getTileOverrideTempKey,
  getTreeOverrideKeyForVariant,
  inspectStackedDoorAt,
  isTileOverrideKey,
  isTileOverrideTempKey,
  isValidImageContentType,
  isValidPngHeader,
  PARCA1_TILE_OVERRIDE_ENTRIES,
  PARCA2_BLOCK_FILENAMES,
  PARCA2_DECOR_SPECS,
  PARCA2_LIQUID_SPECS,
  PARCA2_TILE_OVERRIDE_ENTRIES,
  PARCA2_TREE_SPECS,
  PARCA2_WALL_KEYS,
  PARCA3_BLOCK_FILENAMES,
  PARCA3_OBJECT_SPECS,
  PARCA3_TALL_DOOR_SPECS,
  PARCA3_TILE_OVERRIDE_ENTRIES,
  PARCA3_TROPHY_FILENAMES,
  PARCA3_WALL_KEYS,
  PNG_MAGIC_BYTES,
  resolveTileOverrideSource,
  TALL_DOOR_CLOSED_KEY,
  TALL_DOOR_OPEN_KEY,
  TILE_OVERRIDE_BASE_URL,
  TILE_OVERRIDE_MANIFEST,
  TILE_OVERRIDE_PARCA2_BASE_URL,
  TILE_OVERRIDE_PARCA3_BASE_URL,
  TILE_OVERRIDE_TARGET_SIZE,
  TILE_OVERRIDE_TEMP_PREFIX,
  WALL_TILE_OVERRIDE_KEYS,
} from './TileOverrideManifest';

test('v5.1.3 TileOverrideManifest preserves 30 Part 1 + 55 Part 2 overrides and adds exact 40 Part 3 overrides (125 total)', () => {
  const entries = getAllTileOverrideEntries();
  assert.equal(BLOCK_TILE_OVERRIDE_KEYS.length, 22);
  assert.equal(WALL_TILE_OVERRIDE_KEYS.length, 8);
  assert.equal(PARCA1_TILE_OVERRIDE_ENTRIES.length, 30);

  assert.equal(PARCA2_BLOCK_FILENAMES.length, 25);
  assert.equal(PARCA2_LIQUID_SPECS.length, 2);
  assert.equal(PARCA2_WALL_KEYS.length, 5);
  assert.equal(PARCA2_TREE_SPECS.length, 4);
  assert.equal(PARCA2_DECOR_SPECS.length, 19);
  assert.equal(PARCA2_TILE_OVERRIDE_ENTRIES.length, 55);

  assert.equal(PARCA3_BLOCK_FILENAMES.length, 12);
  assert.equal(PARCA3_WALL_KEYS.length, 1);
  assert.equal(PARCA3_OBJECT_SPECS.length, 13);
  assert.equal(PARCA3_TALL_DOOR_SPECS.length, 2);
  assert.equal(PARCA3_TROPHY_FILENAMES.length, 12);
  assert.equal(PARCA3_TILE_OVERRIDE_ENTRIES.length, 40);

  assert.equal(entries.length, 125);
  assert.equal(getTileOverrideEntriesByCategory('block').length, 59); // 22 + 25 + 12
  assert.equal(getTileOverrideEntriesByCategory('liquid').length, 2);
  assert.equal(getTileOverrideEntriesByCategory('wall').length, 14); // 8 + 5 + 1
  assert.equal(getTileOverrideEntriesByCategory('tree').length, 4);
  assert.equal(getTileOverrideEntriesByCategory('door_tall').length, 2);
  assert.equal(getTileOverrideEntriesByCategory('decor').length, 44); // 19 + 13 + 12

  const worldTileKeySet = new Set<string>(WORLD_TILE_KEYS);
  const seenKeys = new Set<string>();
  const seenTempKeys = new Set<string>();

  for (const entry of entries) {
    assert.equal(isTileOverrideKey(entry.key), true);
    assert.equal(getTileOverrideEntry(entry.key), entry);
    assert.equal(entry.tempTextureKey, `${TILE_OVERRIDE_TEMP_PREFIX}${entry.key}`);
    assert.equal(isTileOverrideTempKey(entry.tempTextureKey), true);
    assert.equal(entry.targetSize, TILE_OVERRIDE_TARGET_SIZE);
    assert.ok(!/^https?:\/\//i.test(entry.url), `External URL forbidden: ${entry.url}`);
    assert.ok(
      entry.url.startsWith(`${TILE_OVERRIDE_BASE_URL}/`) ||
        entry.url.startsWith(`${TILE_OVERRIDE_PARCA2_BASE_URL}/`) ||
        entry.url.startsWith(`${TILE_OVERRIDE_PARCA3_BASE_URL}/`),
      `Unexpected override URL prefix: ${entry.url}`
    );
    assert.ok(!seenKeys.has(entry.key), `Duplicate key: ${entry.key}`);
    assert.ok(!seenTempKeys.has(entry.tempTextureKey), `Duplicate tempKey: ${entry.tempTextureKey}`);
    seenKeys.add(entry.key);
    seenTempKeys.add(entry.tempTextureKey);

    if (!entry.preserveNativeResolution) {
      assert.ok(
        worldTileKeySet.has(entry.key),
        `Atlas override key "${entry.key}" must exist in WORLD_TILE_KEYS`
      );
    }
  }

  // Spot-check filename -> tile_ prefix mapping across Part 2 and Part 3
  assert.equal(getTileOverrideEntry('tile_gold_ore')?.url, '/sprites/hazir_parca2/gold_ore.png');
  assert.equal(getTileOverrideEntry('tile_water')?.url, '/sprites/hazir_parca2/water.png');
  assert.equal(getTileOverrideEntry('tile_lava')?.url, '/sprites/hazir_parca2/lava.png');
  assert.equal(getTileOverrideEntry('wall_frost')?.url, '/sprites/hazir_parca2/wall_frost.png');
  assert.equal(getTileOverrideEntry('tree_forest')?.url, '/sprites/hazir_parca2/tree_forest.png');
  assert.equal(getTileOverrideEntry('tile_stalactite')?.url, '/sprites/hazir_parca2/stalactite.png');
  assert.equal(getTileOverrideEntry('tile_cobweb')?.url, '/sprites/hazir_parca2/cobweb.png');

  assert.equal(
    getTileOverrideEntry('tile_dungeon_brick')?.url,
    '/sprites/hazir_parca3/dungeon_brick.png'
  );
  assert.equal(getTileOverrideEntry('wall_dungeon')?.url, '/sprites/hazir_parca3/wall_dungeon.png');
  assert.equal(
    getTileOverrideEntry('tile_ether_pool_block')?.url,
    '/sprites/hazir_parca3/ether_pool_block.png'
  );
  assert.equal(
    getTileOverrideEntry('tile_locked_boss_chest')?.url,
    '/sprites/hazir_parca3/locked_boss_chest.png'
  );
  assert.equal(
    getTileOverrideEntry(TALL_DOOR_CLOSED_KEY)?.url,
    '/sprites/hazir_parca3/wooden_door_closed_tall.png'
  );
  assert.equal(
    getTileOverrideEntry(TALL_DOOR_OPEN_KEY)?.url,
    '/sprites/hazir_parca3/wooden_door_open_tall.png'
  );
  assert.equal(
    getTileOverrideEntry('tile_climbing_rope')?.url,
    '/sprites/hazir_parca3/climbing_rope.png'
  );
  assert.equal(
    getTileOverrideEntry('tile_storm_titan_trophy')?.url,
    '/sprites/hazir_parca3/storm_titan_trophy.png'
  );
});

test('v5.1.3 tree, tall door, furniture, platform, rope, trophy, and decor anchor contracts enforce crisp alignment', () => {
  for (const variant of ['forest', 'ash', 'pine', 'palm'] as const) {
    const treeKey = getTreeOverrideKeyForVariant(variant);
    const entry = getTileOverrideEntry(treeKey);
    assert.ok(entry, `Missing tree entry for ${variant}`);
    assert.equal(entry.category, 'tree');
    assert.equal(entry.anchor, 'bottom');
    assert.equal(entry.originX, 0.5);
    assert.equal(entry.originY, 1.0);
    assert.equal(entry.preserveNativeResolution, true);
    assert.equal(entry.treeVariant, variant);
  }

  for (const tallDoorKey of [TALL_DOOR_CLOSED_KEY, TALL_DOOR_OPEN_KEY] as const) {
    const entry = getTileOverrideEntry(tallDoorKey);
    assert.ok(entry, `Missing tall door entry ${tallDoorKey}`);
    assert.equal(entry.category, 'door_tall');
    assert.equal(entry.anchor, 'bottom');
    assert.equal(entry.originX, 0.5);
    assert.equal(entry.originY, 1.0);
    assert.equal(entry.preserveNativeResolution, true);
  }

  const water = getTileOverrideEntry('tile_water');
  const lava = getTileOverrideEntry('tile_lava');
  assert.ok(water && lava);
  assert.equal(water.category, 'liquid');
  assert.ok((water.liquidAlpha ?? 1) < 1 && (water.liquidAlpha ?? 0) > 0.7);
  assert.equal(lava.category, 'liquid');

  const stalactite = getTileOverrideEntry('tile_stalactite');
  assert.equal(stalactite?.anchor, 'top');
  assert.equal(stalactite?.originY, 0.0);

  const platform = getTileOverrideEntry('tile_wooden_platform');
  assert.equal(platform?.anchor, 'top');
  assert.equal(platform?.originY, 0.0);

  const rope = getTileOverrideEntry('tile_climbing_rope');
  assert.equal(rope?.anchor, 'vertical_tile');
  assert.equal(rope?.preserveNativeResolution, false);

  const cobweb = getTileOverrideEntry('tile_cobweb');
  assert.equal(cobweb?.anchor, 'fill');

  for (const groundDecorKey of [
    'tile_tree_sapling',
    'tile_ash_sapling',
    'tile_pine_sapling',
    'tile_palm_sapling',
    'tile_wild_bush',
    'tile_wild_flower_red',
    'tile_wild_flower_blue',
    'tile_tall_grass',
    'tile_coastal_reeds',
    'tile_frost_shrub',
    'tile_ember_bloom',
    'tile_forest_mushroom',
    'tile_glowing_mushroom',
    'tile_mossy_rock',
    'tile_stalagmite',
    'tile_ice_spire',
    'tile_volcanic_spire',
    'tile_torch',
    'tile_wooden_chest',
    'tile_dungeon_chest',
    'tile_locked_boss_chest',
    'tile_temple_pillar',
    'tile_spike_trap',
    'tile_wooden_door_closed',
    'tile_wooden_door_open',
    'tile_wooden_table',
    'tile_wooden_chair',
    'tile_wooden_bed',
    ...PARCA3_TROPHY_FILENAMES.map((name) => `tile_${name}`),
  ]) {
    const entry = getTileOverrideEntry(groundDecorKey);
    assert.equal(entry?.anchor, 'bottom', `${groundDecorKey} must be bottom-anchored`);
    assert.equal(entry?.originY, 1.0, `${groundDecorKey} must use originY=1.0`);
  }
});

test('v5.1.3 opaque bounds trim, anchored decor rect, seamless rope tiling, stacked doors, and tree scale math work deterministically', () => {
  // 1. Opaque bounds trimming removes transparent top/bottom/side margins cleanly
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const paintPixel = (x: number, y: number, a: number) => {
    const idx = (y * w + x) * 4;
    rgba[idx] = 255;
    rgba[idx + 1] = 255;
    rgba[idx + 2] = 255;
    rgba[idx + 3] = a;
  };
  paintPixel(2, 3, 255);
  paintPixel(7, 8, 255);
  const bounds = computeOpaqueBoundsFromRgba(rgba, w, h, 12);
  assert.equal(bounds.hasOpaquePixels, true);
  assert.equal(bounds.minX, 2);
  assert.equal(bounds.maxX, 7);
  assert.equal(bounds.minY, 3);
  assert.equal(bounds.maxY, 8);
  assert.equal(bounds.width, 6);
  assert.equal(bounds.height, 6);

  // 2. Ground decor (`mossy_rock` 48x24 / `wooden_table` 64x44) sits flush at bottom y=16
  const rockRect = computeAnchoredDecorRect(48, 24, 16, 'bottom');
  assert.equal(rockRect.drawW, 16);
  assert.equal(rockRect.drawH, 8);
  assert.equal(rockRect.dy + rockRect.drawH, 16);

  // 3. Tall flower (`wild_flower_red` 33x45) sits flush at bottom y=16, horizontally centered
  const flowerRect = computeAnchoredDecorRect(33, 45, 16, 'bottom');
  assert.equal(flowerRect.drawH, 16);
  assert.equal(flowerRect.drawW, 12);
  assert.equal(flowerRect.dy + flowerRect.drawH, 16);
  assert.equal(flowerRect.dx, 2);

  // 4. Ceiling stalactite & one-way wooden_platform (64x36) align flush to top y=0
  const stalRect = computeAnchoredDecorRect(45, 45, 16, 'top');
  assert.equal(stalRect.dy, 0);
  assert.equal(stalRect.drawH, 16);

  const platformRect = computeAnchoredDecorRect(64, 36, 16, 'top');
  assert.equal(platformRect.dy, 0);
  assert.equal(platformRect.drawW, 16);
  assert.equal(platformRect.drawH, 9);

  // 5. Seamless vertical climbing_rope (20x64) fills y=0..16 with zero vertical gap and centered width
  const ropeRect = computeAnchoredDecorRect(20, 64, 16, 'vertical_tile');
  assert.equal(ropeRect.dy, 0);
  assert.equal(ropeRect.drawH, 16);
  assert.equal(ropeRect.drawW, 5);
  assert.equal(ropeRect.dx, 5);

  // 6. Cobweb / solid fill fills 0..16 edge-to-edge
  const webRect = computeAnchoredDecorRect(48, 48, 16, 'fill');
  assert.deepEqual(webRect, { dx: 0, dy: 0, drawW: 16, drawH: 16 });

  // 7. Tree world scale matches treeHeightTiles * 16 while preserving aspect ratio
  const scale = computeTreeWorldScale(432, 9, 16);
  assert.ok(Math.abs(scale * 432 - 144) < 0.001);

  // 8. Standing tree base detection & height measurement on WorldData fgBlocks grid
  const worldW = 16;
  const worldH = 24;
  const fg = new Uint16Array(worldW * worldH);
  fg[18 * worldW + 8] = BLOCK_ID.GRASS;
  for (let y = 12; y <= 17; y += 1) {
    fg[y * worldW + 8] = BLOCK_ID.TREE_TRUNK;
  }
  fg[11 * worldW + 8] = BLOCK_ID.TREE_LEAVES;
  fg[10 * worldW + 8] = BLOCK_ID.TREE_LEAVES;

  assert.equal(getTreeBaseVariantAt(fg, worldW, worldH, 8, 17), 'forest');
  assert.equal(getTreeBaseVariantAt(fg, worldW, worldH, 8, 16), null);
  assert.equal(measureTreeHeightTiles(fg, worldW, worldH, 8, 17, 'forest'), 8);

  // 9. Stacked wooden door inspection (1x1 standalone vs 1x2 closed vs 1x3 open)
  // Standalone 1x1 closed door at (2, 15)
  fg[15 * worldW + 2] = BLOCK_ID.WOODEN_DOOR_CLOSED;
  const soloDoor = inspectStackedDoorAt(
    fg,
    worldW,
    worldH,
    2,
    15,
    BLOCK_ID.WOODEN_DOOR_CLOSED,
    BLOCK_ID.WOODEN_DOOR_OPEN
  );
  assert.deepEqual(soloDoor, { isDoor: true, stackHeight: 1, isBaseTile: true, isOpen: false });

  // 1x2 closed door at (4, 14..15)
  fg[14 * worldW + 4] = BLOCK_ID.WOODEN_DOOR_CLOSED;
  fg[15 * worldW + 4] = BLOCK_ID.WOODEN_DOOR_CLOSED;
  assert.deepEqual(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      4,
      15,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ),
    { isDoor: true, stackHeight: 2, isBaseTile: true, isOpen: false }
  );
  assert.deepEqual(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      4,
      14,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ),
    { isDoor: true, stackHeight: 2, isBaseTile: false, isOpen: false }
  );

  // 1x3 open door at (6, 13..15)
  fg[13 * worldW + 6] = BLOCK_ID.WOODEN_DOOR_OPEN;
  fg[14 * worldW + 6] = BLOCK_ID.WOODEN_DOOR_OPEN;
  fg[15 * worldW + 6] = BLOCK_ID.WOODEN_DOOR_OPEN;
  assert.deepEqual(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      6,
      15,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ),
    { isDoor: true, stackHeight: 3, isBaseTile: true, isOpen: true }
  );
  assert.deepEqual(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      6,
      13,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ),
    { isDoor: true, stackHeight: 3, isBaseTile: false, isOpen: true }
  );

  // Non-door and out-of-bounds checks
  assert.equal(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      0,
      0,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ).isDoor,
    false
  );
  assert.equal(
    inspectStackedDoorAt(
      fg,
      worldW,
      worldH,
      -1,
      0,
      BLOCK_ID.WOODEN_DOOR_CLOSED,
      BLOCK_ID.WOODEN_DOOR_OPEN
    ).isDoor,
    false
  );

  // Tall door scale maps 192px native PNG cleanly to 32px (1x2) or 48px (1x3)
  assert.ok(Math.abs(computeTallDoorWorldScale(192, 2, 16) * 192 - 32) < 0.001);
  assert.ok(Math.abs(computeTallDoorWorldScale(192, 3, 16) * 192 - 48) < 0.001);
});

test('v5.1.3 TileOverrideManifest createTileOverrideEntry supports future extensions & graceful fallback plans', () => {
  const itemEntry = createTileOverrideEntry('item_wooden_pickaxe', 'item', 16);
  assert.equal(itemEntry.category, 'item');
  assert.equal(itemEntry.url, '/sprites/hazir_tiles/item_wooden_pickaxe.png');

  const emptyPlan = computeTileOverrideInjectionPlan(TILE_OVERRIDE_MANIFEST, new Set(), new Set());
  assert.equal(emptyPlan.totalEntries, 125);
  assert.equal(emptyPlan.overrideCount, 0);
  assert.equal(emptyPlan.fallbackCount, 125);
  assert.equal(resolveTileOverrideSource('tree_forest', new Set()), 'procedural');
  assert.equal(resolveTileOverrideSource(TALL_DOOR_CLOSED_KEY, new Set()), 'procedural');
  assert.equal(resolveTileOverrideSource('tile_dungeon_brick', new Set()), 'procedural');

  const loaded = new Set<string>([
    getTileOverrideTempKey('tile_grass'),
    getTileOverrideTempKey('tile_gold_ore'),
    getTileOverrideTempKey('tree_forest'),
    getTileOverrideTempKey(TALL_DOOR_CLOSED_KEY),
    getTileOverrideTempKey('tile_wooden_chest'),
    getTileOverrideTempKey('tile_stalactite'),
  ]);
  const failed = new Set<string>([getTileOverrideTempKey('tile_stalactite')]);

  assert.equal(resolveTileOverrideSource('tile_gold_ore', loaded, failed), 'png_override');
  assert.equal(resolveTileOverrideSource('tree_forest', loaded, failed), 'png_override');
  assert.equal(resolveTileOverrideSource(TALL_DOOR_CLOSED_KEY, loaded, failed), 'png_override');
  assert.equal(resolveTileOverrideSource('tile_wooden_chest', loaded, failed), 'png_override');
  assert.equal(resolveTileOverrideSource('tile_stalactite', loaded, failed), 'procedural');

  const partialPlan = computeTileOverrideInjectionPlan(TILE_OVERRIDE_MANIFEST, loaded, failed);
  assert.equal(partialPlan.overrideCount, 5);
  assert.equal(partialPlan.fallbackCount, 120);

  const allLoaded = new Set<string>(TILE_OVERRIDE_MANIFEST.map((e) => e.tempTextureKey));
  const fullPlan = computeTileOverrideInjectionPlan(TILE_OVERRIDE_MANIFEST, allLoaded, new Set());
  assert.equal(fullPlan.overrideCount, 125);
  assert.equal(fullPlan.fallbackCount, 0);
});

test('v5.1.3 PNG header & Content-Type guards reject Vite SPA HTML fallbacks and validate all 125 PNGs on disk', () => {
  assert.equal(isValidImageContentType('image/png'), true);
  assert.equal(isValidImageContentType('image/png; charset=binary'), true);
  assert.equal(isValidImageContentType('text/html; charset=utf-8'), false);
  assert.equal(isValidImageContentType('application/xhtml+xml'), false);

  assert.equal(isValidPngHeader(new Uint8Array(PNG_MAGIC_BYTES)), true);
  assert.equal(isValidPngHeader(new TextEncoder().encode('<!doctype html>')), false);
  assert.equal(isValidPngHeader(new Uint8Array([0x89, 0x50])), false);

  const publicDir = path.resolve(process.cwd(), 'public');
  for (const entry of TILE_OVERRIDE_MANIFEST) {
    const relPath = entry.url.replace(/^\//, '');
    const filePath = path.join(publicDir, relPath);
    assert.equal(fs.existsSync(filePath), true, `Missing PNG on disk: ${filePath}`);
    const raw = fs.readFileSync(filePath);
    assert.equal(
      isValidPngHeader(raw),
      true,
      `Override file is not a valid PNG: ${entry.url}`
    );
    const width = raw.readUInt32BE(16);
    const height = raw.readUInt32BE(20);
    assert.ok(width > 0 && height > 0, `Invalid PNG dimensions for ${entry.url}: ${width}x${height}`);
  }
});
