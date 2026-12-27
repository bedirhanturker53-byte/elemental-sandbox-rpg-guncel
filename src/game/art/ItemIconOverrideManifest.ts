/**
 * v5.1.4 — Part 4 Modular Item Icon PNG Override Manifest (`/sprites/hazir_parca4/*.png`)
 *
 * Pure TypeScript registry (zero Phaser / DOM imports) mapping 76 local pixel-art item PNGs
 * directly to their real `ItemRegistry` item IDs and `iconKey`s:
 * - Materials & Woods (8)
 * - Ingots & Bars (14)
 * - Potions (11) — including `potion_volcanic_ward` <-> `potion_volcanic_war.png`
 * - Essences, Shards & Ores (12)
 * - Boss Seals & Cores (15)
 * - Fish (10)
 * - Precious Gems (6)
 *
 * Total: 76 modular item icon PNG overrides with aspect-preserving `object-contain` UI display,
 * `NEAREST` Phaser loot/world rendering, and silent procedural fallback on error.
 */

export const ITEM_ICON_OVERRIDE_BASE_URL = '/sprites/hazir_parca4' as const;
export const ITEM_ICON_OVERRIDE_TEXTURE_PREFIX = 'item_png_' as const;
export const DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX = 13 as const;
export const HELD_ITEM_OVERRIDE_MAX_WORLD_PX = 16 as const;
export const PEDESTAL_ITEM_OVERRIDE_MAX_WORLD_PX = 14 as const;

export type ItemIconOverrideCategory =
  | 'material'
  | 'ingot'
  | 'potion'
  | 'essence_ore'
  | 'seal_core'
  | 'fish'
  | 'gem';

export interface ItemIconOverrideSpec {
  readonly itemId: string;
  readonly filename?: string;
  readonly iconKey?: string;
}

export interface ItemIconOverrideEntry {
  readonly itemId: string;
  readonly iconKey: string;
  readonly phaserTextureKey: string;
  readonly category: ItemIconOverrideCategory;
  readonly filename: string;
  readonly url: string;
}

export type ItemIconResolvedSource = 'png_override' | 'procedural' | 'none';

export interface ResolvedItemIconDisplay {
  readonly url: string | null;
  readonly source: ItemIconResolvedSource;
  readonly fallbackUrl: string | null;
}

export interface ItemIconLoadPlan {
  readonly loadedEntries: readonly ItemIconOverrideEntry[];
  readonly fallbackIconKeys: readonly string[];
  readonly totalEntries: number;
  readonly loadedCount: number;
  readonly fallbackCount: number;
}

export function getItemIconPhaserTextureKey(iconKey: string): string {
  return `${ITEM_ICON_OVERRIDE_TEXTURE_PREFIX}${iconKey}`;
}

export function createItemIconOverrideEntry(
  spec: ItemIconOverrideSpec,
  category: ItemIconOverrideCategory,
  baseUrl: string = ITEM_ICON_OVERRIDE_BASE_URL
): ItemIconOverrideEntry {
  const iconKey = spec.iconKey ?? `item_${spec.itemId}`;
  const filename = spec.filename ?? `${spec.itemId}.png`;
  return Object.freeze({
    itemId: spec.itemId,
    iconKey,
    phaserTextureKey: getItemIconPhaserTextureKey(iconKey),
    category,
    filename,
    url: `${baseUrl}/${filename}`,
  });
}

// 1. Materials & Woods (8)
export const PARCA4_MATERIAL_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'wood' }),
  Object.freeze({ itemId: 'planks' }),
  Object.freeze({ itemId: 'stone_brick' }),
  Object.freeze({ itemId: 'glass' }),
  Object.freeze({ itemId: 'obsidian' }),
  Object.freeze({ itemId: 'ash_wood' }),
  Object.freeze({ itemId: 'pine_wood' }),
  Object.freeze({ itemId: 'palm_wood' }),
]);

// 2. Ingots & Bars (14)
export const PARCA4_INGOT_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'copper_ingot' }),
  Object.freeze({ itemId: 'iron_ingot' }),
  Object.freeze({ itemId: 'fire_iron_ingot' }),
  Object.freeze({ itemId: 'water_silver_ingot' }),
  Object.freeze({ itemId: 'meteor_ingot' }),
  Object.freeze({ itemId: 'frost_iron_ingot' }),
  Object.freeze({ itemId: 'volt_ingot' }),
  Object.freeze({ itemId: 'gold_ingot' }),
  Object.freeze({ itemId: 'meteor_bar' }),
  Object.freeze({ itemId: 'sky_bar' }),
  Object.freeze({ itemId: 'void_bar' }),
  Object.freeze({ itemId: 'solarium_bar' }),
  Object.freeze({ itemId: 'shadow_bar' }),
  Object.freeze({ itemId: 'abyss_core_bar' }),
]);

// 3. Potions (11)
// Note: disk filename is `potion_volcanic_war.png`, matching real ItemRegistry ID `potion_volcanic_ward`
export const PARCA4_POTION_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'health_potion' }),
  Object.freeze({ itemId: 'mana_potion' }),
  Object.freeze({ itemId: 'fire_resist_potion' }),
  Object.freeze({ itemId: 'water_breathing_potion' }),
  Object.freeze({ itemId: 'potion_forest_sap' }),
  Object.freeze({ itemId: 'potion_frost_warmth' }),
  Object.freeze({ itemId: 'potion_tide_swift' }),
  Object.freeze({ itemId: 'potion_volcanic_ward', filename: 'potion_volcanic_war.png' }),
  Object.freeze({ itemId: 'potion_astral_feather' }),
  Object.freeze({ itemId: 'potion_solar_fury' }),
  Object.freeze({ itemId: 'potion_abyss_sight' }),
]);

// 4. Essences, Shards & Ore Icons (12)
export const PARCA4_ESSENCE_ORE_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'shadow_essence' }),
  Object.freeze({ itemId: 'storm_shard' }),
  Object.freeze({ itemId: 'echo_shard' }),
  Object.freeze({ itemId: 'frost_essence' }),
  Object.freeze({ itemId: 'volt_essence' }),
  Object.freeze({ itemId: 'crystal_shard' }),
  Object.freeze({ itemId: 'blood_shard' }),
  Object.freeze({ itemId: 'meteor_ore' }),
  Object.freeze({ itemId: 'void_ore' }),
  Object.freeze({ itemId: 'solarium_ore' }),
  Object.freeze({ itemId: 'shadow_ore' }),
  Object.freeze({ itemId: 'abyss_core_ore' }),
]);

// 5. Boss Seals & Cores (15)
export const PARCA4_SEAL_CORE_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'root_seal' }),
  Object.freeze({ itemId: 'fire_seal' }),
  Object.freeze({ itemId: 'water_seal' }),
  Object.freeze({ itemId: 'earth_seal' }),
  Object.freeze({ itemId: 'air_seal' }),
  Object.freeze({ itemId: 'ancient_balance_seal' }),
  Object.freeze({ itemId: 'frost_seal' }),
  Object.freeze({ itemId: 'storm_seal' }),
  Object.freeze({ itemId: 'fire_core' }),
  Object.freeze({ itemId: 'water_core' }),
  Object.freeze({ itemId: 'earth_core' }),
  Object.freeze({ itemId: 'air_core' }),
  Object.freeze({ itemId: 'balance_core' }),
  Object.freeze({ itemId: 'frost_core' }),
  Object.freeze({ itemId: 'storm_core' }),
]);

// 6. Fish (10)
export const PARCA4_FISH_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'river_trout' }),
  Object.freeze({ itemId: 'ocean_perch' }),
  Object.freeze({ itemId: 'cave_catfish' }),
  Object.freeze({ itemId: 'moon_carp' }),
  Object.freeze({ itemId: 'golden_koi' }),
  Object.freeze({ itemId: 'glacier_pike' }),
  Object.freeze({ itemId: 'fish_forest_carp' }),
  Object.freeze({ itemId: 'fish_frost_trout' }),
  Object.freeze({ itemId: 'fish_cave_blindfish' }),
  Object.freeze({ itemId: 'fish_sky_koi' }),
]);

// 7. Gems (6)
export const PARCA4_GEM_SPECS: readonly ItemIconOverrideSpec[] = Object.freeze([
  Object.freeze({ itemId: 'fire_ruby' }),
  Object.freeze({ itemId: 'water_sapphire' }),
  Object.freeze({ itemId: 'earth_emerald' }),
  Object.freeze({ itemId: 'air_topaz' }),
  Object.freeze({ itemId: 'frost_diamond' }),
  Object.freeze({ itemId: 'lightning_citrine' }),
]);

/**
 * Complete v5.1.4 Part 4 Item Icon PNG Override Manifest:
 * 8 + 14 + 11 + 12 + 15 + 10 + 6 = 76 entries.
 */
export const ITEM_ICON_OVERRIDES: readonly ItemIconOverrideEntry[] = Object.freeze([
  ...PARCA4_MATERIAL_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'material')),
  ...PARCA4_INGOT_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'ingot')),
  ...PARCA4_POTION_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'potion')),
  ...PARCA4_ESSENCE_ORE_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'essence_ore')),
  ...PARCA4_SEAL_CORE_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'seal_core')),
  ...PARCA4_FISH_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'fish')),
  ...PARCA4_GEM_SPECS.map((spec) => createItemIconOverrideEntry(spec, 'gem')),
]);

export const ITEM_ICON_OVERRIDE_BY_ICON_KEY: ReadonlyMap<string, ItemIconOverrideEntry> = new Map(
  ITEM_ICON_OVERRIDES.map((entry) => [entry.iconKey, entry] as const)
);

export const ITEM_ICON_OVERRIDE_BY_ITEM_ID: ReadonlyMap<string, ItemIconOverrideEntry> = new Map(
  ITEM_ICON_OVERRIDES.map((entry) => [entry.itemId, entry] as const)
);

export const ITEM_ICON_OVERRIDE_BY_TEXTURE_KEY: ReadonlyMap<string, ItemIconOverrideEntry> =
  new Map(ITEM_ICON_OVERRIDES.map((entry) => [entry.phaserTextureKey, entry] as const));

export function getAllItemIconOverrideEntries(): readonly ItemIconOverrideEntry[] {
  return ITEM_ICON_OVERRIDES;
}

export function getItemIconOverridesByCategory(
  category: ItemIconOverrideCategory
): readonly ItemIconOverrideEntry[] {
  return ITEM_ICON_OVERRIDES.filter((entry) => entry.category === category);
}

/**
 * Looks up a Part 4 item icon override entry by either `iconKey` (`item_wood`) or `itemId` (`wood`).
 */
export function getItemIconOverrideEntry(
  iconKeyOrItemId: string
): ItemIconOverrideEntry | undefined {
  return (
    ITEM_ICON_OVERRIDE_BY_ICON_KEY.get(iconKeyOrItemId) ??
    ITEM_ICON_OVERRIDE_BY_ITEM_ID.get(iconKeyOrItemId)
  );
}

export function isItemIconOverrideKey(iconKeyOrItemId: string): boolean {
  return getItemIconOverrideEntry(iconKeyOrItemId) !== undefined;
}

/**
 * Returns the local PNG URL (`/sprites/hazir_parca4/<file>.png`) for an item icon if registered
 * and not in the optional `failedIconKeys` set; otherwise returns `null`.
 */
export function getItemIconOverrideUrl(
  iconKeyOrItemId: string,
  failedIconKeys?: ReadonlySet<string>
): string | null {
  const entry = getItemIconOverrideEntry(iconKeyOrItemId);
  if (!entry) {
    return null;
  }
  if (failedIconKeys?.has(entry.iconKey) || failedIconKeys?.has(entry.itemId)) {
    return null;
  }
  return entry.url;
}

/**
 * Pure UI display resolver: prioritizes the Part 4 PNG URL, falling back silently to the
 * procedural icon data URL whenever an entry is missing or failed to load (`onError`).
 */
export function resolveItemIconDisplayUrl(
  iconKey: string,
  proceduralFallbackUrl: string | null,
  failedIconKeys?: ReadonlySet<string>
): ResolvedItemIconDisplay {
  const overrideUrl = getItemIconOverrideUrl(iconKey, failedIconKeys);
  if (overrideUrl) {
    return Object.freeze({
      url: overrideUrl,
      source: 'png_override',
      fallbackUrl: proceduralFallbackUrl,
    });
  }
  if (proceduralFallbackUrl) {
    return Object.freeze({
      url: proceduralFallbackUrl,
      source: 'procedural',
      fallbackUrl: null,
    });
  }
  return Object.freeze({
    url: null,
    source: 'none',
    fallbackUrl: null,
  });
}

/**
 * Computes a uniform, aspect-ratio-preserving Phaser scale factor so an arbitrary non-square PNG
 * (e.g. tall `81x123` potion or wide `153x75` fish) fits cleanly inside `targetMaxWorldPx`
 * without ever stretching horizontally or vertically.
 */
export function computeAspectFitWorldScale(
  srcWidth: number,
  srcHeight: number,
  targetMaxWorldPx: number = DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX
): number {
  const safeW = Number.isFinite(srcWidth) && srcWidth > 0 ? srcWidth : 16;
  const safeH = Number.isFinite(srcHeight) && srcHeight > 0 ? srcHeight : 16;
  const safeMax = Number.isFinite(targetMaxWorldPx) && targetMaxWorldPx > 0 ? targetMaxWorldPx : 13;
  return safeMax / Math.max(safeW, safeH);
}

/**
 * Deterministic load planner for Phaser world loot/held item textures.
 */
export function computeItemIconLoadPlan(
  entries: readonly ItemIconOverrideEntry[],
  loadedTextureKeys: ReadonlySet<string>,
  failedTextureKeys: ReadonlySet<string> = new Set<string>()
): ItemIconLoadPlan {
  const loadedEntries: ItemIconOverrideEntry[] = [];
  const fallbackIconKeys: string[] = [];

  for (const entry of entries) {
    const isLoaded =
      loadedTextureKeys.has(entry.phaserTextureKey) &&
      !failedTextureKeys.has(entry.phaserTextureKey);
    if (isLoaded) {
      loadedEntries.push(entry);
    } else {
      fallbackIconKeys.push(entry.iconKey);
    }
  }

  return Object.freeze({
    loadedEntries: Object.freeze(loadedEntries),
    fallbackIconKeys: Object.freeze(fallbackIconKeys),
    totalEntries: entries.length,
    loadedCount: loadedEntries.length,
    fallbackCount: fallbackIconKeys.length,
  });
}
