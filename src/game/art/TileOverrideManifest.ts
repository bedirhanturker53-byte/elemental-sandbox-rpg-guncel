/**
 * v5.1.1 + v5.1.2 + v5.1.3 — Modular PNG Tile, Wall, Liquid, Tree, Decor, Furniture & Trophy Override Manifest
 *
 * Pure TypeScript registry (zero Phaser / DOM imports) mapping game texture keys to
 * local PNG override files under:
 * - `/sprites/hazir_tiles/<file>.png` (v5.1.1: 22 core blocks + 8 core walls = 30 PNGs)
 * - `/sprites/hazir_parca2/<file>.png` (v5.1.2: 25 biome blocks + 2 liquids + 5 walls + 4 trees + 19 saplings/decor = 55 PNGs)
 * - `/sprites/hazir_parca3/<file>.png` (v5.1.3: 12 structure/dungeon blocks + 1 wall + 13 furniture/chests/traps + 2 tall doors + 12 trophies = 40 PNGs)
 *
 * Total: 125 modular PNG overrides with silent automatic fallback to procedural pixel art.
 */

export const TILE_OVERRIDE_BASE_URL = '/sprites/hazir_tiles' as const;
export const TILE_OVERRIDE_PARCA2_BASE_URL = '/sprites/hazir_parca2' as const;
export const TILE_OVERRIDE_PARCA3_BASE_URL = '/sprites/hazir_parca3' as const;
export const TILE_OVERRIDE_TEMP_PREFIX = 'override_' as const;
export const TILE_OVERRIDE_TARGET_SIZE = 16 as const;

export type TileOverrideCategory =
  | 'block'
  | 'wall'
  | 'liquid'
  | 'tree'
  | 'door_tall'
  | 'decor'
  | 'item';
export type TileOverrideAnchor = 'fill' | 'bottom' | 'top' | 'vertical_tile';
export type TreeOverrideBiomeVariant = 'forest' | 'ash' | 'pine' | 'palm';

export interface TileOverrideEntry {
  readonly key: string;
  readonly tempTextureKey: string;
  readonly category: TileOverrideCategory;
  readonly filename: string;
  readonly url: string;
  readonly targetSize: number;
  readonly anchor: TileOverrideAnchor;
  readonly originX: number;
  readonly originY: number;
  /** True for full-resolution multi-tile sprites (trees, tall doors) that should NOT be downscaled to 16x16. */
  readonly preserveNativeResolution: boolean;
  /** Optional translucent draw alpha for liquid overrides (e.g., 0.86 for water). */
  readonly liquidAlpha?: number;
  /** Optional tree biome variant for full-tree PNG overrides. */
  readonly treeVariant?: TreeOverrideBiomeVariant;
}

export type TileOverrideSource = 'png_override' | 'procedural';

export interface TileOverrideInjectionPlan {
  readonly toInject: readonly TileOverrideEntry[];
  readonly fallbackKeys: readonly string[];
  readonly totalEntries: number;
  readonly overrideCount: number;
  readonly fallbackCount: number;
}

export interface CreateTileOverrideOptions {
  readonly baseUrl?: string;
  readonly filename?: string;
  readonly targetSize?: number;
  readonly anchor?: TileOverrideAnchor;
  readonly preserveNativeResolution?: boolean;
  readonly liquidAlpha?: number;
  readonly treeVariant?: TreeOverrideBiomeVariant;
}

export interface OpaquePixelBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly hasOpaquePixels: boolean;
}

export interface AnchoredDecorDrawRect {
  readonly dx: number;
  readonly dy: number;
  readonly drawW: number;
  readonly drawH: number;
}

export interface StackedDoorInspection {
  readonly isDoor: boolean;
  readonly stackHeight: number;
  readonly isBaseTile: boolean;
  readonly isOpen: boolean;
}

export const TALL_DOOR_CLOSED_KEY = 'tile_wooden_door_closed_tall' as const;
export const TALL_DOOR_OPEN_KEY = 'tile_wooden_door_open_tall' as const;

export function getTileOverrideTempKey(key: string): string {
  return `${TILE_OVERRIDE_TEMP_PREFIX}${key}`;
}

export function getTreeOverrideKeyForVariant(variant: TreeOverrideBiomeVariant): string {
  switch (variant) {
    case 'forest':
      return 'tree_forest';
    case 'ash':
      return 'tree_ash';
    case 'pine':
      return 'tree_pine';
    case 'palm':
      return 'tree_palm';
  }
}

export function createTileOverrideEntry(
  key: string,
  category: TileOverrideCategory,
  targetSizeOrOptions: number | CreateTileOverrideOptions = TILE_OVERRIDE_TARGET_SIZE
): TileOverrideEntry {
  const opts: CreateTileOverrideOptions =
    typeof targetSizeOrOptions === 'number'
      ? { targetSize: targetSizeOrOptions }
      : targetSizeOrOptions;

  const baseUrl = opts.baseUrl ?? TILE_OVERRIDE_BASE_URL;
  const filename = opts.filename ?? `${key}.png`;
  const targetSize = opts.targetSize ?? TILE_OVERRIDE_TARGET_SIZE;
  const anchor: TileOverrideAnchor =
    opts.anchor ?? (category === 'tree' || category === 'door_tall' ? 'bottom' : 'fill');
  const originX = 0.5;
  const originY = anchor === 'bottom' ? 1.0 : anchor === 'top' ? 0.0 : 0.5;
  const preserveNativeResolution =
    opts.preserveNativeResolution ?? (category === 'tree' || category === 'door_tall');

  return Object.freeze({
    key,
    tempTextureKey: getTileOverrideTempKey(key),
    category,
    filename,
    url: `${baseUrl}/${filename}`,
    targetSize,
    anchor,
    originX,
    originY,
    preserveNativeResolution,
    ...(opts.liquidAlpha !== undefined ? { liquidAlpha: opts.liquidAlpha } : {}),
    ...(opts.treeVariant !== undefined ? { treeVariant: opts.treeVariant } : {}),
  });
}

// ============================================================================
// v5.1.1 — Part 1 (`/sprites/hazir_tiles/`): 22 Core Blocks + 8 Core Walls = 30
// ============================================================================

export const BLOCK_TILE_OVERRIDE_KEYS: readonly string[] = Object.freeze([
  'tile_grass',
  'tile_dirt',
  'tile_stone',
  'tile_deep_stone',
  'tile_sand',
  'tile_mossy_stone',
  'tile_copper_ore',
  'tile_iron_ore',
  'tile_water_silver_ore',
  'tile_earth_ore',
  'tile_fire_iron_ore',
  'tile_meteor_ore',
  'tile_fire_crystal',
  'tile_coral_crystal',
  'tile_sky_crystal',
  'tile_lava_rock',
  'tile_volcanic_rock',
  'tile_ocean_stone',
  'tile_ancient_stone',
  'tile_sky_stone',
  'tile_cloud_block',
  'tile_bedrock',
]);

export const WALL_TILE_OVERRIDE_KEYS: readonly string[] = Object.freeze([
  'wall_dirt',
  'wall_stone',
  'wall_deep_stone',
  'wall_lava_rock',
  'wall_sky_cloud',
  'wall_volcanic',
  'wall_ocean_stone',
  'wall_ancient_stone',
]);

// ============================================================================
// v5.1.2 — Part 2 (`/sprites/hazir_parca2/`): 55 Biome Blocks, Liquids, Walls, Trees & Decor
// ============================================================================

export const PARCA2_BLOCK_FILENAMES: readonly string[] = Object.freeze([
  'gold_ore',
  'snow_block',
  'ice_block',
  'frost_iron_ore',
  'frost_crystal',
  'storm_stone',
  'thunder_ore',
  'lightning_crystal',
  'clay_block',
  'gravel_block',
  'granite_block',
  'marble_block',
  'slate_block',
  'obsidian',
  'obsidian_slate',
  'sky_ore',
  'void_stone',
  'void_ore',
  'astral_crystal_block',
  'crimson_sandstone',
  'solarium_ore',
  'abyss_basalt',
  'shadow_ore',
  'abyss_core_ore',
  'meteor_ore_block',
]);

export const PARCA2_LIQUID_SPECS: readonly {
  readonly baseName: 'water' | 'lava';
  readonly key: string;
  readonly liquidAlpha: number;
}[] = Object.freeze([
  Object.freeze({ baseName: 'water', key: 'tile_water', liquidAlpha: 0.86 }),
  Object.freeze({ baseName: 'lava', key: 'tile_lava', liquidAlpha: 0.96 }),
]);

export const PARCA2_WALL_KEYS: readonly string[] = Object.freeze([
  'wall_frost',
  'wall_storm',
  'wall_void',
  'wall_crimson_ruin',
  'wall_abyss',
]);

export const PARCA2_TREE_SPECS: readonly {
  readonly key: string;
  readonly variant: TreeOverrideBiomeVariant;
}[] = Object.freeze([
  Object.freeze({ key: 'tree_forest', variant: 'forest' }),
  Object.freeze({ key: 'tree_ash', variant: 'ash' }),
  Object.freeze({ key: 'tree_pine', variant: 'pine' }),
  Object.freeze({ key: 'tree_palm', variant: 'palm' }),
]);

export const PARCA2_DECOR_SPECS: readonly {
  readonly baseName: string;
  readonly key: string;
  readonly anchor: TileOverrideAnchor;
}[] = Object.freeze([
  // 4 Saplings (bottom-anchored: originY = 1.0)
  Object.freeze({ baseName: 'tree_sapling', key: 'tile_tree_sapling', anchor: 'bottom' }),
  Object.freeze({ baseName: 'ash_sapling', key: 'tile_ash_sapling', anchor: 'bottom' }),
  Object.freeze({ baseName: 'pine_sapling', key: 'tile_pine_sapling', anchor: 'bottom' }),
  Object.freeze({ baseName: 'palm_sapling', key: 'tile_palm_sapling', anchor: 'bottom' }),
  // 13 Ground Flora / Mushrooms / Rocks / Spires (bottom-anchored: originY = 1.0)
  Object.freeze({ baseName: 'wild_bush', key: 'tile_wild_bush', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wild_flower_red', key: 'tile_wild_flower_red', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wild_flower_blue', key: 'tile_wild_flower_blue', anchor: 'bottom' }),
  Object.freeze({ baseName: 'tall_grass', key: 'tile_tall_grass', anchor: 'bottom' }),
  Object.freeze({ baseName: 'coastal_reeds', key: 'tile_coastal_reeds', anchor: 'bottom' }),
  Object.freeze({ baseName: 'frost_shrub', key: 'tile_frost_shrub', anchor: 'bottom' }),
  Object.freeze({ baseName: 'ember_bloom', key: 'tile_ember_bloom', anchor: 'bottom' }),
  Object.freeze({ baseName: 'forest_mushroom', key: 'tile_forest_mushroom', anchor: 'bottom' }),
  Object.freeze({ baseName: 'glowing_mushroom', key: 'tile_glowing_mushroom', anchor: 'bottom' }),
  Object.freeze({ baseName: 'mossy_rock', key: 'tile_mossy_rock', anchor: 'bottom' }),
  Object.freeze({ baseName: 'stalagmite', key: 'tile_stalagmite', anchor: 'bottom' }),
  Object.freeze({ baseName: 'ice_spire', key: 'tile_ice_spire', anchor: 'bottom' }),
  Object.freeze({ baseName: 'volcanic_spire', key: 'tile_volcanic_spire', anchor: 'bottom' }),
  // 1 Ceiling Hanging Spire (top-anchored: originY = 0.0)
  Object.freeze({ baseName: 'stalactite', key: 'tile_stalactite', anchor: 'top' }),
  // 1 Corner/Wall Cobweb (clean full tile fill)
  Object.freeze({ baseName: 'cobweb', key: 'tile_cobweb', anchor: 'fill' }),
]);

// ============================================================================
// v5.1.3 — Part 3 (`/sprites/hazir_parca3/`): 40 Dungeon Blocks, Furniture, Doors & Trophies
// ============================================================================

export const PARCA3_BLOCK_FILENAMES: readonly string[] = Object.freeze([
  'dungeon_brick',
  'cracked_dungeon_brick',
  'tilled_soil',
  'ash_plank',
  'pine_plank',
  'palm_plank',
  'clay_brick',
  'marble_brick',
  'granite_brick',
  'sunplate_brick',
  'sun_ruin_brick',
  'ether_pool_block',
]);

export const PARCA3_WALL_KEYS: readonly string[] = Object.freeze(['wall_dungeon']);

export const PARCA3_OBJECT_SPECS: readonly {
  readonly baseName: string;
  readonly key: string;
  readonly anchor: TileOverrideAnchor;
}[] = Object.freeze([
  // 11 Ground-anchored chests, furniture, traps, torches, pillars & 1x1 doors (`originY = 1.0`)
  Object.freeze({ baseName: 'torch', key: 'tile_torch', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_chest', key: 'tile_wooden_chest', anchor: 'bottom' }),
  Object.freeze({ baseName: 'dungeon_chest', key: 'tile_dungeon_chest', anchor: 'bottom' }),
  Object.freeze({ baseName: 'locked_boss_chest', key: 'tile_locked_boss_chest', anchor: 'bottom' }),
  Object.freeze({ baseName: 'temple_pillar', key: 'tile_temple_pillar', anchor: 'bottom' }),
  Object.freeze({ baseName: 'spike_trap', key: 'tile_spike_trap', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_door_closed', key: 'tile_wooden_door_closed', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_door_open', key: 'tile_wooden_door_open', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_table', key: 'tile_wooden_table', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_chair', key: 'tile_wooden_chair', anchor: 'bottom' }),
  Object.freeze({ baseName: 'wooden_bed', key: 'tile_wooden_bed', anchor: 'bottom' }),
  // 1 Top-anchored one-way platform (`originY = 0.0`)
  Object.freeze({ baseName: 'wooden_platform', key: 'tile_wooden_platform', anchor: 'top' }),
  // 1 Seamless vertical-tiling climbing rope (`y = 0..16`, zero vertical gaps)
  Object.freeze({ baseName: 'climbing_rope', key: 'tile_climbing_rope', anchor: 'vertical_tile' }),
]);

export const PARCA3_TALL_DOOR_SPECS: readonly {
  readonly baseName: string;
  readonly key: string;
}[] = Object.freeze([
  Object.freeze({ baseName: 'wooden_door_closed_tall', key: TALL_DOOR_CLOSED_KEY }),
  Object.freeze({ baseName: 'wooden_door_open_tall', key: TALL_DOOR_OPEN_KEY }),
]);

export const PARCA3_TROPHY_FILENAMES: readonly string[] = Object.freeze([
  'root_guardian_trophy',
  'fire_guardian_trophy',
  'water_guardian_trophy',
  'earth_guardian_trophy',
  'air_guardian_trophy',
  'balance_guardian_trophy',
  'echo_fire_trophy',
  'echo_water_trophy',
  'echo_earth_trophy',
  'echo_air_trophy',
  'frost_lord_trophy',
  'storm_titan_trophy',
]);

export const PARCA1_TILE_OVERRIDE_ENTRIES: readonly TileOverrideEntry[] = Object.freeze([
  ...BLOCK_TILE_OVERRIDE_KEYS.map((key) =>
    createTileOverrideEntry(key, 'block', { baseUrl: TILE_OVERRIDE_BASE_URL, anchor: 'fill' })
  ),
  ...WALL_TILE_OVERRIDE_KEYS.map((key) =>
    createTileOverrideEntry(key, 'wall', { baseUrl: TILE_OVERRIDE_BASE_URL, anchor: 'fill' })
  ),
]);

export const PARCA2_TILE_OVERRIDE_ENTRIES: readonly TileOverrideEntry[] = Object.freeze([
  ...PARCA2_BLOCK_FILENAMES.map((baseName) =>
    createTileOverrideEntry(`tile_${baseName}`, 'block', {
      baseUrl: TILE_OVERRIDE_PARCA2_BASE_URL,
      filename: `${baseName}.png`,
      anchor: 'fill',
    })
  ),
  ...PARCA2_LIQUID_SPECS.map((spec) =>
    createTileOverrideEntry(spec.key, 'liquid', {
      baseUrl: TILE_OVERRIDE_PARCA2_BASE_URL,
      filename: `${spec.baseName}.png`,
      anchor: 'fill',
      liquidAlpha: spec.liquidAlpha,
    })
  ),
  ...PARCA2_WALL_KEYS.map((key) =>
    createTileOverrideEntry(key, 'wall', {
      baseUrl: TILE_OVERRIDE_PARCA2_BASE_URL,
      filename: `${key}.png`,
      anchor: 'fill',
    })
  ),
  ...PARCA2_TREE_SPECS.map((spec) =>
    createTileOverrideEntry(spec.key, 'tree', {
      baseUrl: TILE_OVERRIDE_PARCA2_BASE_URL,
      filename: `${spec.key}.png`,
      anchor: 'bottom',
      preserveNativeResolution: true,
      treeVariant: spec.variant,
    })
  ),
  ...PARCA2_DECOR_SPECS.map((spec) =>
    createTileOverrideEntry(spec.key, 'decor', {
      baseUrl: TILE_OVERRIDE_PARCA2_BASE_URL,
      filename: `${spec.baseName}.png`,
      anchor: spec.anchor,
    })
  ),
]);

export const PARCA3_TILE_OVERRIDE_ENTRIES: readonly TileOverrideEntry[] = Object.freeze([
  ...PARCA3_BLOCK_FILENAMES.map((baseName) =>
    createTileOverrideEntry(`tile_${baseName}`, 'block', {
      baseUrl: TILE_OVERRIDE_PARCA3_BASE_URL,
      filename: `${baseName}.png`,
      anchor: 'fill',
    })
  ),
  ...PARCA3_WALL_KEYS.map((key) =>
    createTileOverrideEntry(key, 'wall', {
      baseUrl: TILE_OVERRIDE_PARCA3_BASE_URL,
      filename: `${key}.png`,
      anchor: 'fill',
    })
  ),
  ...PARCA3_OBJECT_SPECS.map((spec) =>
    createTileOverrideEntry(spec.key, 'decor', {
      baseUrl: TILE_OVERRIDE_PARCA3_BASE_URL,
      filename: `${spec.baseName}.png`,
      anchor: spec.anchor,
    })
  ),
  ...PARCA3_TALL_DOOR_SPECS.map((spec) =>
    createTileOverrideEntry(spec.key, 'door_tall', {
      baseUrl: TILE_OVERRIDE_PARCA3_BASE_URL,
      filename: `${spec.baseName}.png`,
      anchor: 'bottom',
      preserveNativeResolution: true,
    })
  ),
  ...PARCA3_TROPHY_FILENAMES.map((baseName) =>
    createTileOverrideEntry(`tile_${baseName}`, 'decor', {
      baseUrl: TILE_OVERRIDE_PARCA3_BASE_URL,
      filename: `${baseName}.png`,
      anchor: 'bottom',
    })
  ),
]);

/**
 * Complete modular override manifest:
 * - v5.1.1 Part 1: 30 entries (22 blocks + 8 walls)
 * - v5.1.2 Part 2: 55 entries (25 biome blocks + 2 liquids + 5 walls + 4 trees + 19 saplings/decor)
 * - v5.1.3 Part 3: 40 entries (12 structure/dungeon blocks + 1 wall + 13 chests/furniture/traps + 2 tall doors + 12 trophies)
 * - Total: 125 entries
 */
export const TILE_OVERRIDE_MANIFEST: readonly TileOverrideEntry[] = Object.freeze([
  ...PARCA1_TILE_OVERRIDE_ENTRIES,
  ...PARCA2_TILE_OVERRIDE_ENTRIES,
  ...PARCA3_TILE_OVERRIDE_ENTRIES,
]);

export const TILE_OVERRIDE_BY_KEY: ReadonlyMap<string, TileOverrideEntry> = new Map(
  TILE_OVERRIDE_MANIFEST.map((entry) => [entry.key, entry] as const)
);

export const TILE_OVERRIDE_BY_TEMP_KEY: ReadonlyMap<string, TileOverrideEntry> = new Map(
  TILE_OVERRIDE_MANIFEST.map((entry) => [entry.tempTextureKey, entry] as const)
);

export function getAllTileOverrideEntries(): readonly TileOverrideEntry[] {
  return TILE_OVERRIDE_MANIFEST;
}

export function getTileOverrideEntriesByCategory(
  category: TileOverrideCategory
): readonly TileOverrideEntry[] {
  return TILE_OVERRIDE_MANIFEST.filter((entry) => entry.category === category);
}

export function getTileOverrideEntry(key: string): TileOverrideEntry | undefined {
  return TILE_OVERRIDE_BY_KEY.get(key);
}

export function isTileOverrideKey(key: string): boolean {
  return TILE_OVERRIDE_BY_KEY.has(key);
}

export function isTileOverrideTempKey(tempKey: string): boolean {
  return TILE_OVERRIDE_BY_TEMP_KEY.has(tempKey);
}

/**
 * Pure decision helper determining whether a given texture key should use
 * its loaded PNG override or fall back silently to the built-in procedural renderer.
 */
export function resolveTileOverrideSource(
  key: string,
  loadedTempKeys: ReadonlySet<string>,
  failedTempKeys?: ReadonlySet<string>
): TileOverrideSource {
  const entry = TILE_OVERRIDE_BY_KEY.get(key);
  if (!entry) {
    return 'procedural';
  }
  if (failedTempKeys?.has(entry.tempTextureKey)) {
    return 'procedural';
  }
  return loadedTempKeys.has(entry.tempTextureKey) ? 'png_override' : 'procedural';
}

/**
 * Computes the deterministic injection plan given a manifest and the sets of
 * successfully loaded vs. failed temporary loader keys.
 */
export function computeTileOverrideInjectionPlan(
  entries: readonly TileOverrideEntry[],
  loadedTempKeys: ReadonlySet<string>,
  failedTempKeys: ReadonlySet<string> = new Set<string>()
): TileOverrideInjectionPlan {
  const toInject: TileOverrideEntry[] = [];
  const fallbackKeys: string[] = [];

  for (const entry of entries) {
    const isLoaded =
      loadedTempKeys.has(entry.tempTextureKey) && !failedTempKeys.has(entry.tempTextureKey);
    if (isLoaded) {
      toInject.push(entry);
    } else {
      fallbackKeys.push(entry.key);
    }
  }

  return Object.freeze({
    toInject: Object.freeze(toInject),
    fallbackKeys: Object.freeze(fallbackKeys),
    totalEntries: entries.length,
    overrideCount: toInject.length,
    fallbackCount: fallbackKeys.length,
  });
}

export const PNG_MAGIC_BYTES: readonly number[] = Object.freeze([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/**
 * Pure check ensuring fetched bytes are a real PNG (rejects Vite SPA HTML 200 fallbacks).
 */
export function isValidPngHeader(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_MAGIC_BYTES.length) {
    return false;
  }
  for (let i = 0; i < PNG_MAGIC_BYTES.length; i += 1) {
    if (bytes[i] !== PNG_MAGIC_BYTES[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Pure check ensuring an HTTP response's Content-Type is an image (not text/html SPA fallback).
 */
export function isValidImageContentType(contentType: string | null): boolean {
  if (!contentType) {
    return true;
  }
  const normalized = contentType.toLowerCase().trim();
  if (normalized.includes('text/html') || normalized.includes('application/xhtml')) {
    return false;
  }
  return normalized.startsWith('image/') || normalized.startsWith('application/octet-stream');
}

/**
 * Pure alpha-channel scanner that computes exact tight opaque pixel bounds so
 * bottom-anchored objects/trees touch the ground cleanly and top-anchored objects
 * align flush to the top edge with zero transparent gap.
 */
export function computeOpaqueBoundsFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  alphaThreshold: number = 12
): OpaquePixelBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[rowOffset + x * 4 + 3];
      if (alpha > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return Object.freeze({
      minX: 0,
      minY: 0,
      maxX: Math.max(0, width - 1),
      maxY: Math.max(0, height - 1),
      width: Math.max(1, width),
      height: Math.max(1, height),
      hasOpaquePixels: false,
    });
  }

  return Object.freeze({
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    hasOpaquePixels: true,
  });
}

/**
 * Computes aspect-preserving integer draw rect inside a `tileSize x tileSize` tile slot:
 * - `'bottom'` (`originY = 1.0`): flush to `y = tileSize` (ground contact, zero floating)
 * - `'top'` (`originY = 0.0`): flush to `y = 0` (ceiling / one-way platform top edge)
 * - `'vertical_tile'`: spans full vertical `0..tileSize` edge-to-edge with aspect-preserved centered width (seamless climbing ropes)
 * - `'fill'`: stretches cleanly across `0..tileSize` (solid blocks, walls, liquids, cobwebs)
 */
export function computeAnchoredDecorRect(
  srcWidth: number,
  srcHeight: number,
  tileSize: number = TILE_OVERRIDE_TARGET_SIZE,
  anchor: TileOverrideAnchor = 'fill'
): AnchoredDecorDrawRect {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const safeTile = Math.max(1, Math.round(tileSize));

  if (anchor === 'fill') {
    return Object.freeze({
      dx: 0,
      dy: 0,
      drawW: safeTile,
      drawH: safeTile,
    });
  }

  if (anchor === 'vertical_tile') {
    const scale = safeTile / safeH;
    const drawW = Math.max(2, Math.min(safeTile, Math.round(safeW * scale)));
    const dx = Math.floor((safeTile - drawW) * 0.5);
    return Object.freeze({
      dx,
      dy: 0,
      drawW,
      drawH: safeTile,
    });
  }

  const scale = Math.min(safeTile / safeW, safeTile / safeH);
  const drawW = Math.max(1, Math.min(safeTile, Math.round(safeW * scale)));
  const drawH = Math.max(1, Math.min(safeTile, Math.round(safeH * scale)));
  const dx = Math.floor((safeTile - drawW) * 0.5);
  const dy = anchor === 'bottom' ? safeTile - drawH : 0;

  return Object.freeze({ dx, dy, drawW, drawH });
}

/**
 * Computes aspect-preserving uniform scale factor for a trimmed tree PNG so its
 * rendered world height matches the world tree's tile height (`treeHeightTiles * TILE_SIZE`).
 */
export function computeTreeWorldScale(
  trimmedHeightPx: number,
  treeHeightTiles: number,
  tileSize: number = TILE_OVERRIDE_TARGET_SIZE
): number {
  const safeImgH = Math.max(1, trimmedHeightPx);
  const clampedTiles = Math.max(5, Math.min(13, treeHeightTiles));
  const targetHeightPx = clampedTiles * Math.max(1, tileSize);
  return targetHeightPx / safeImgH;
}

/**
 * Pure helper inspecting whether a tile belongs to a vertically stacked wooden door
 * (1x2 or 1x3 Terraria-scale door) vs. a standalone 1x1 door tile.
 */
export function inspectStackedDoorAt(
  fgBlocks: Uint16Array | Uint8Array,
  worldWidth: number,
  worldHeight: number,
  tx: number,
  ty: number,
  closedDoorId: number,
  openDoorId: number
): StackedDoorInspection {
  if (tx < 0 || tx >= worldWidth || ty < 0 || ty >= worldHeight) {
    return Object.freeze({ isDoor: false, stackHeight: 0, isBaseTile: false, isOpen: false });
  }
  const fgId = fgBlocks[ty * worldWidth + tx];
  if (fgId !== closedDoorId && fgId !== openDoorId) {
    return Object.freeze({ isDoor: false, stackHeight: 0, isBaseTile: false, isOpen: false });
  }

  let belowCount = 0;
  for (let dy = 1; dy <= 2; dy += 1) {
    if (ty + dy < worldHeight && fgBlocks[(ty + dy) * worldWidth + tx] === fgId) {
      belowCount += 1;
    } else {
      break;
    }
  }
  let aboveCount = 0;
  for (let dy = 1; dy <= 2; dy += 1) {
    if (ty - dy >= 0 && fgBlocks[(ty - dy) * worldWidth + tx] === fgId) {
      aboveCount += 1;
    } else {
      break;
    }
  }

  const stackHeight = Math.min(3, 1 + aboveCount + belowCount);
  return Object.freeze({
    isDoor: true,
    stackHeight,
    isBaseTile: belowCount === 0,
    isOpen: fgId === openDoorId,
  });
}

/**
 * Computes crisp NEAREST uniform scale for a trimmed tall door PNG (`wooden_door_closed_tall` /
 * `wooden_door_open_tall`) so it spans `stackHeight * TILE_SIZE` vertically without stretching.
 */
export function computeTallDoorWorldScale(
  trimmedHeightPx: number,
  stackHeightTiles: number,
  tileSize: number = TILE_OVERRIDE_TARGET_SIZE
): number {
  const safeImgH = Math.max(1, trimmedHeightPx);
  const clampedTiles = Math.max(2, Math.min(3, stackHeightTiles));
  return (clampedTiles * Math.max(1, tileSize)) / safeImgH;
}
