import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { AssetRegistry } from '../../assets/AssetRegistry';
import { getItemById } from '../../data/ItemRegistry';
import {
  computeAspectFitWorldScale,
  computeItemIconLoadPlan,
  DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX,
  getAllItemIconOverrideEntries,
  getItemIconOverrideEntry,
  getItemIconOverridesByCategory,
  getItemIconOverrideUrl,
  getItemIconPhaserTextureKey,
  HELD_ITEM_OVERRIDE_MAX_WORLD_PX,
  isItemIconOverrideKey,
  ITEM_ICON_OVERRIDE_BASE_URL,
  ITEM_ICON_OVERRIDE_TEXTURE_PREFIX,
  ITEM_ICON_OVERRIDES,
  PARCA4_ESSENCE_ORE_SPECS,
  PARCA4_FISH_SPECS,
  PARCA4_GEM_SPECS,
  PARCA4_INGOT_SPECS,
  PARCA4_MATERIAL_SPECS,
  PARCA4_POTION_SPECS,
  PARCA4_SEAL_CORE_SPECS,
  resolveItemIconDisplayUrl,
} from './ItemIconOverrideManifest';
import { isValidPngHeader } from './TileOverrideManifest';

test('v5.1.4 ItemIconOverrideManifest maps all 76 Part 4 PNGs to real ItemRegistry IDs and iconKeys with zero collisions', () => {
  const entries = getAllItemIconOverrideEntries();
  assert.equal(PARCA4_MATERIAL_SPECS.length, 8);
  assert.equal(PARCA4_INGOT_SPECS.length, 14);
  assert.equal(PARCA4_POTION_SPECS.length, 11);
  assert.equal(PARCA4_ESSENCE_ORE_SPECS.length, 12);
  assert.equal(PARCA4_SEAL_CORE_SPECS.length, 15);
  assert.equal(PARCA4_FISH_SPECS.length, 10);
  assert.equal(PARCA4_GEM_SPECS.length, 6);
  assert.equal(entries.length, 76);

  assert.equal(getItemIconOverridesByCategory('material').length, 8);
  assert.equal(getItemIconOverridesByCategory('ingot').length, 14);
  assert.equal(getItemIconOverridesByCategory('potion').length, 11);
  assert.equal(getItemIconOverridesByCategory('essence_ore').length, 12);
  assert.equal(getItemIconOverridesByCategory('seal_core').length, 15);
  assert.equal(getItemIconOverridesByCategory('fish').length, 10);
  assert.equal(getItemIconOverridesByCategory('gem').length, 6);

  const seenItemIds = new Set<string>();
  const seenIconKeys = new Set<string>();
  const seenTextureKeys = new Set<string>();
  const seenFilenames = new Set<string>();

  for (const entry of entries) {
    const itemDef = getItemById(entry.itemId);
    assert.ok(itemDef, `Part 4 override itemId "${entry.itemId}" must exist in ItemRegistry`);
    assert.equal(
      entry.iconKey,
      itemDef.iconKey,
      `Override iconKey "${entry.iconKey}" must match ItemRegistry iconKey "${itemDef.iconKey}"`
    );
    assert.equal(entry.phaserTextureKey, `${ITEM_ICON_OVERRIDE_TEXTURE_PREFIX}${entry.iconKey}`);
    assert.equal(isItemIconOverrideKey(entry.iconKey), true);
    assert.equal(isItemIconOverrideKey(entry.itemId), true);
    assert.equal(getItemIconOverrideEntry(entry.iconKey), entry);
    assert.equal(getItemIconOverrideEntry(entry.itemId), entry);
    assert.ok(!/^https?:\/\//i.test(entry.url), `External URL forbidden: ${entry.url}`);
    assert.ok(
      entry.url.startsWith(`${ITEM_ICON_OVERRIDE_BASE_URL}/`),
      `Unexpected Part 4 URL prefix: ${entry.url}`
    );

    assert.ok(!seenItemIds.has(entry.itemId), `Duplicate itemId: ${entry.itemId}`);
    assert.ok(!seenIconKeys.has(entry.iconKey), `Duplicate iconKey: ${entry.iconKey}`);
    assert.ok(
      !seenTextureKeys.has(entry.phaserTextureKey),
      `Duplicate phaserTextureKey: ${entry.phaserTextureKey}`
    );
    assert.ok(!seenFilenames.has(entry.filename), `Duplicate filename: ${entry.filename}`);

    seenItemIds.add(entry.itemId);
    seenIconKeys.add(entry.iconKey);
    seenTextureKeys.add(entry.phaserTextureKey);
    seenFilenames.add(entry.filename);
  }

  // Spot-check exact filename alias (`potion_volcanic_ward` <-> `potion_volcanic_war.png`)
  const volcanicPotion = getItemIconOverrideEntry('item_potion_volcanic_ward');
  assert.ok(volcanicPotion);
  assert.equal(volcanicPotion.itemId, 'potion_volcanic_ward');
  assert.equal(volcanicPotion.filename, 'potion_volcanic_war.png');
  assert.equal(volcanicPotion.url, '/sprites/hazir_parca4/potion_volcanic_war.png');

  // Spot-check ore/block item icons use `item_*` so they never collide with world `tile_*` keys
  assert.equal(getItemIconOverrideEntry('item_obsidian')?.url, '/sprites/hazir_parca4/obsidian.png');
  assert.equal(
    getItemIconOverrideEntry('item_meteor_ore')?.url,
    '/sprites/hazir_parca4/meteor_ore.png'
  );
  assert.equal(getItemIconOverrideEntry('tile_obsidian'), undefined);
});

test('v5.1.4 URL resolution, onError procedural fallback, and AssetRegistry failure memory work silently', () => {
  const procUrl = 'data:image/png;base64,MOCK_PROCEDURAL';

  // 1. Registered Part 4 icon prioritizes local PNG URL and retains procedural fallback
  const okRes = resolveItemIconDisplayUrl('item_health_potion', procUrl);
  assert.deepEqual(okRes, {
    url: '/sprites/hazir_parca4/health_potion.png',
    source: 'png_override',
    fallbackUrl: procUrl,
  });

  // 2. After onError marks the key failed, resolver silently falls back to procedural data URL
  const failed = new Set<string>(['item_health_potion']);
  const fbRes = resolveItemIconDisplayUrl('item_health_potion', procUrl, failed);
  assert.deepEqual(fbRes, {
    url: procUrl,
    source: 'procedural',
    fallbackUrl: null,
  });

  // 3. Unregistered item key goes straight to procedural data URL
  const unregRes = resolveItemIconDisplayUrl('item_wooden_pickaxe', procUrl);
  assert.deepEqual(unregRes, {
    url: procUrl,
    source: 'procedural',
    fallbackUrl: null,
  });

  // 4. Missing both returns clean none
  assert.deepEqual(resolveItemIconDisplayUrl('unknown_item_xyz', null), {
    url: null,
    source: 'none',
    fallbackUrl: null,
  });

  // 5. AssetRegistry.getIconDataUrl prioritizes Part 4 URL and falls back after markIconOverrideFailed
  const registry = new AssetRegistry();
  assert.equal(
    registry.getIconDataUrl('item_copper_ingot'),
    '/sprites/hazir_parca4/copper_ingot.png'
  );
  assert.equal(
    registry.getIconDataUrl('item_potion_volcanic_ward'),
    '/sprites/hazir_parca4/potion_volcanic_war.png'
  );
  registry.markIconOverrideFailed('item_copper_ingot');
  // In Node environment (no DOM canvas), procedural fallback returns null cleanly without throwing
  assert.equal(registry.getIconDataUrl('item_copper_ingot'), null);
  assert.equal(getItemIconOverrideUrl('copper_ingot', new Set(['item_copper_ingot'])), null);
});

test('v5.1.4 aspect-ratio-preserving world scaling & Phaser load plans prevent potion/fish distortion', () => {
  // Tall potion (`water_breathing_potion.png` 81x123) fits max 13px height without horizontal stretching
  const potionScale = computeAspectFitWorldScale(81, 123, DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX);
  assert.ok(Math.abs(123 * potionScale - 13) < 0.001);
  assert.ok(Math.abs((81 * potionScale) / (123 * potionScale) - 81 / 123) < 0.0001);

  // Wide fish (`glacier_pike.png` 153x75) fits max 13px width without vertical stretching
  const fishScale = computeAspectFitWorldScale(153, 75, DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX);
  assert.ok(Math.abs(153 * fishScale - 13) < 0.001);
  assert.ok(Math.abs((153 * fishScale) / (75 * fishScale) - 153 / 75) < 0.0001);

  // Held ingot (`copper_ingot.png` 165x118) fits max 16px held size uniformly
  const heldScale = computeAspectFitWorldScale(165, 118, HELD_ITEM_OVERRIDE_MAX_WORLD_PX);
  assert.ok(Math.abs(165 * heldScale - 16) < 0.001);

  // Guard against degenerate/NaN inputs
  assert.equal(computeAspectFitWorldScale(0, -10, 13), 13 / 16);

  // Deterministic Phaser load plans: empty, partial + failed, and full 76/76
  const emptyPlan = computeItemIconLoadPlan(ITEM_ICON_OVERRIDES, new Set(), new Set());
  assert.equal(emptyPlan.totalEntries, 76);
  assert.equal(emptyPlan.loadedCount, 0);
  assert.equal(emptyPlan.fallbackCount, 76);

  const loaded = new Set<string>([
    getItemIconPhaserTextureKey('item_wood'),
    getItemIconPhaserTextureKey('item_fire_ruby'),
    getItemIconPhaserTextureKey('item_river_trout'),
  ]);
  const failed = new Set<string>([getItemIconPhaserTextureKey('item_river_trout')]);
  const partialPlan = computeItemIconLoadPlan(ITEM_ICON_OVERRIDES, loaded, failed);
  assert.equal(partialPlan.loadedCount, 2);
  assert.equal(partialPlan.fallbackCount, 74);

  const allLoaded = new Set<string>(ITEM_ICON_OVERRIDES.map((e) => e.phaserTextureKey));
  const fullPlan = computeItemIconLoadPlan(ITEM_ICON_OVERRIDES, allLoaded, new Set());
  assert.equal(fullPlan.loadedCount, 76);
  assert.equal(fullPlan.fallbackCount, 0);
});

test('v5.1.4 validates all 76 Part 4 PNGs on disk with 1:1 coverage, valid PNG signatures, and positive dimensions', () => {
  const parca4Dir = path.resolve(process.cwd(), 'public', 'sprites', 'hazir_parca4');
  const diskFiles = fs
    .readdirSync(parca4Dir)
    .filter((f) => f.endsWith('.png'))
    .sort();
  assert.equal(diskFiles.length, 76, 'Expected exactly 76 PNG files in public/sprites/hazir_parca4');

  const manifestFiles = ITEM_ICON_OVERRIDES.map((e) => e.filename).sort();
  assert.deepEqual(
    manifestFiles,
    diskFiles,
    'ITEM_ICON_OVERRIDES must cover every PNG in public/sprites/hazir_parca4 1:1'
  );

  for (const entry of ITEM_ICON_OVERRIDES) {
    const filePath = path.join(parca4Dir, entry.filename);
    assert.equal(fs.existsSync(filePath), true, `Missing Part 4 PNG on disk: ${filePath}`);
    const raw = fs.readFileSync(filePath);
    assert.equal(isValidPngHeader(raw), true, `Invalid PNG header for ${entry.url}`);
    const width = raw.readUInt32BE(16);
    const height = raw.readUInt32BE(20);
    assert.ok(
      width > 0 && height > 0,
      `Invalid PNG dimensions for ${entry.url}: ${width}x${height}`
    );
  }
});
