import { getAllAnimals } from '../data/AnimalRegistry';
import { getAllBlocks } from '../data/BlockRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { makeCollectionEntryId } from '../data/CollectionRegistry';
import { getAllCrops } from '../data/CropRegistry';
import { getElementById } from '../data/ElementRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { getAllFish } from '../data/FishRegistry';
import {
  ARMOR_SET_DEFINITIONS,
  getAllItems,
  getItemById,
  getItemPickaxePower,
  getRarityLabel,
  WOOD_GROUP_ITEM_IDS,
} from '../data/ItemRegistry';
import {
  buildTravelingMerchantOffers,
  getAllNpcs,
  TRAVELING_MERCHANT_DEFINITION,
} from '../data/NPCRegistry';
import {
  getAllRecipes,
  getRecipeById,
  STATION_LABELS,
} from '../data/RecipeRegistry';
import type {
  AnimalTypeId,
  BiomeId,
  BossData,
  CropId,
  EnemyData,
  ItemData,
  NpcId,
  PlayableElementId,
  Rarity,
  RecipeData,
  StationType,
  WorldLayer,
} from '../data/types';
import {
  ALL_DUNGEON_KINDS,
  DUNGEON_KIND_LABELS,
  rollDungeonChestLoot,
  UNDERGROUND_CABIN_COMMON_LOOT_IDS,
  UNDERGROUND_CABIN_SPECIAL_LOOT_IDS,
} from './dungeonLogic';
import { getNpcSellPrice } from './economyLogic';
import { FISHING_TREASURE_TABLE } from './fishingLogic';
import {
  formatSignatureDropPercent,
  getSignatureDropForEnemy,
} from './signatureDropLogic';
import { normalizeTurkishText } from './uiLogic';
import {
  BIOME_DUNGEON_DEFINITIONS,
  getBiomeDungeonByMiniBossId,
} from '../world/biomeDungeonLogic';

export type CodexTabId = 'inspect' | 'encyclopedia' | 'bestiary' | 'museum';

export type CodexEncyclopediaCategory =
  | 'all'
  | 'weapon_magic'
  | 'tool'
  | 'armor'
  | 'accessory'
  | 'material_ore'
  | 'station'
  | 'consumable';

export type BestiaryTier = 0 | 1 | 2;

export const BESTIARY_ENEMY_FULL_KILLS = 5;
export const BESTIARY_BOSS_FULL_KILLS = 1;

/**
 * v4.3.0 Canonical 1 -> 15 Boss Progression Order for Bestiary & Codex.
 */
export const BOSS_PROGRESSION_ORDER: readonly BossData['id'][] = Object.freeze([
  'ancient_root_guardian',
  'air_guardian',
  'water_guardian',
  'fire_guardian',
  'earth_guardian',
  'frost_lord',
  'storm_titan',
  'echo_air_guardian',
  'echo_water_guardian',
  'echo_fire_guardian',
  'echo_earth_guardian',
  'lord_of_ancient_balance',
  'void_eye_devourer',
  'crimson_pharaoh',
  'abyss_sovereign',
]);

const BOSS_RANK_MAP = new Map<string, number>(
  BOSS_PROGRESSION_ORDER.map((id, idx) => [id, idx + 1] as const)
);

export function getBossProgressionRank(bossId: string): number {
  return BOSS_RANK_MAP.get(bossId) ?? 999;
}

export function sortBossesByProgression(bosses: readonly BossData[]): readonly BossData[] {
  return Object.freeze(
    [...bosses].sort((a, b) => {
      const rankDiff = getBossProgressionRank(a.id) - getBossProgressionRank(b.id);
      if (rankDiff !== 0) {
        return rankDiff;
      }
      return a.name.localeCompare(b.name, 'tr');
    })
  );
}

const RARITY_SORT_RANK: Readonly<Record<Rarity, number>> = Object.freeze({
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
});

const ARMOR_SET_INDEX_BY_ITEM_ID = new Map<string, { readonly setIdx: number; readonly slotIdx: number }>();
for (let s = 0; s < ARMOR_SET_DEFINITIONS.length; s += 1) {
  const setDef = ARMOR_SET_DEFINITIONS[s];
  for (const itemId of setDef.itemIds) {
    const def = getItemById(itemId);
    const slotIdx =
      def?.armorSlot === 'helmet' ? 0 : def?.armorSlot === 'chest' ? 1 : def?.armorSlot === 'legs' ? 2 : 3;
    ARMOR_SET_INDEX_BY_ITEM_ID.set(itemId, { setIdx: s, slotIdx });
  }
}

const STATION_SORT_ORDER: Readonly<Record<string, number>> = Object.freeze({
  workbench: 1,
  campfire: 2,
  furnace: 3,
  loom: 4,
  anvil: 5,
  alchemy_table: 6,
  mechanical_workbench: 7,
  advanced_furnace: 8,
  advanced_anvil: 9,
  tinkerer_workbench: 10,
  jewelcrafting_table: 11,
  elemental_forge: 12,
  enchanting_table: 13,
  ancient_forge: 14,
});

const WEAPON_SUB_ORDER: Readonly<Record<string, number>> = Object.freeze({
  sword: 1,
  greatsword: 2,
  spear: 3,
  dagger: 4,
  warhammer: 5,
  shield: 6,
  bow: 7,
  crossbow: 8,
  boomerang: 9,
  yoyo: 10,
  summon: 11,
});

const STORAGE_ORDER: Readonly<Record<string, number>> = Object.freeze({
  backpack_small: 1,
  backpack_medium: 2,
  backpack_large: 3,
  bag_ore_pouch: 4,
  bag_herb_pouch: 5,
  bag_linked_chest: 6,
});

interface CodexSortTuple {
  readonly group: number;
  readonly sub: number;
  readonly tier: number;
  readonly secondary: number;
}

function resolveCodexSortTuple(item: ItemData): CodexSortTuple {
  const rarityRank = RARITY_SORT_RANK[item.baseRarity] ?? 0;
  const val = item.baseValueCopper ?? 0;

  // Group 8: Crafting Stations, Turrets & Mechanisms
  if (
    item.category === 'station' ||
    item.subCategory === 'station' ||
    item.subCategory === 'crafting_station' ||
    item.id in STATION_SORT_ORDER
  ) {
    return { group: 8, sub: 0, tier: STATION_SORT_ORDER[item.id] ?? 50, secondary: val };
  }
  if (
    item.id.startsWith('turret_') ||
    item.subCategory === 'mechanism' ||
    item.subCategory === 'trap'
  ) {
    const isTurret = item.id.startsWith('turret_');
    return { group: 8, sub: isTurret ? 1 : 2, tier: rarityRank, secondary: val };
  }

  // Group 9: Bags, Backpacks, Pouches, Keys, Boss Seals, Trophies, Tomes
  if (item.storageRole !== undefined) {
    return { group: 9, sub: 0, tier: STORAGE_ORDER[item.id] ?? 20, secondary: val };
  }
  if (
    item.subCategory === 'boss_summon' ||
    item.subCategory === 'final_boss_seal' ||
    item.subCategory === 'event_summon'
  ) {
    return { group: 9, sub: 1, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'key' || item.category === 'quest') {
    return { group: 9, sub: 2, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'trophy') {
    return { group: 9, sub: 3, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'recipe_tome') {
    return { group: 9, sub: 4, tier: rarityRank, secondary: val };
  }

  // Group 2: Tools (Pickaxes %25->%100, Axes, Fishing Rods %20->%65, Other tools)
  if (item.toolRole === 'pickaxe' || getItemPickaxePower(item) > 0) {
    return { group: 2, sub: 0, tier: getItemPickaxePower(item), secondary: val };
  }
  if (item.toolRole === 'axe' || (item.axePower ?? 0) > 0) {
    return { group: 2, sub: 1, tier: item.axePower ?? 0, secondary: val };
  }
  if (item.toolRole === 'fishing_rod') {
    return { group: 2, sub: 2, tier: item.fishingPower ?? 0, secondary: val };
  }
  if (item.toolRole !== undefined) {
    return { group: 2, sub: 3, tier: rarityRank, secondary: val };
  }

  // Group 6: Magic Staves (Catalysts) & Grimoires
  if (item.magicRole === 'catalyst') {
    return { group: 6, sub: 0, tier: rarityRank, secondary: item.baseDamage ?? val };
  }
  if (item.magicRole === 'grimoire') {
    return { group: 6, sub: 1, tier: rarityRank, secondary: item.baseDamage ?? val };
  }

  // Group 3: Weapons (grouped by weapon subCategory, sorted by damage/tier)
  if (item.category === 'weapon') {
    const sub = WEAPON_SUB_ORDER[item.subCategory ?? ''] ?? 20;
    return { group: 3, sub, tier: item.baseDamage ?? 0, secondary: rarityRank * 1000 + val };
  }

  // Group 4: Armor (13 x 3/3 sets side-by-side: Helmet -> Chest -> Legs)
  if (item.category === 'armor') {
    const setInfo = ARMOR_SET_INDEX_BY_ITEM_ID.get(item.id);
    if (setInfo) {
      return { group: 4, sub: setInfo.setIdx, tier: setInfo.slotIdx, secondary: val };
    }
    const slotOrder =
      item.armorSlot === 'helmet' ? 0 : item.armorSlot === 'chest' ? 1 : item.armorSlot === 'legs' ? 2 : 3;
    return { group: 4, sub: 99, tier: rarityRank * 10 + slotOrder, secondary: val };
  }

  // Group 5: Accessories (Rings -> Necklaces -> Trinkets -> Pets -> Mounts)
  if (item.category === 'accessory') {
    const sub =
      item.armorSlot === 'ring'
        ? 0
        : item.armorSlot === 'necklace'
          ? 1
          : item.armorSlot === 'trinket'
            ? 2
            : item.armorSlot === 'pet'
              ? 3
              : item.armorSlot === 'mount'
                ? 4
                : 5;
    return { group: 5, sub, tier: rarityRank, secondary: val };
  }

  // Group 7: Potions, Fish, Meals, Ammo, Crates, Bait
  if (item.subCategory === 'potion') {
    return { group: 7, sub: 0, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'fish') {
    return { group: 7, sub: 1, tier: rarityRank, secondary: val };
  }
  if (item.isMeal || item.subCategory === 'meal') {
    return { group: 7, sub: 2, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'crate') {
    return { group: 7, sub: 3, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'ammo') {
    return { group: 7, sub: 4, tier: rarityRank, secondary: val };
  }
  if (item.category === 'consumable') {
    return { group: 7, sub: 5, tier: rarityRank, secondary: val };
  }

  // Group 1: Ores, Ingots, Gems, Crystals, Essences, Materials
  if (
    item.subCategory === 'ore' ||
    item.id.endsWith('_ore')
  ) {
    return { group: 1, sub: 0, tier: rarityRank, secondary: val };
  }
  if (
    item.subCategory === 'ingot' ||
    item.id.endsWith('_ingot') ||
    item.id.endsWith('_bar')
  ) {
    return { group: 1, sub: 1, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'gem') {
    return { group: 1, sub: 2, tier: rarityRank, secondary: val };
  }
  if (item.subCategory === 'crystal' || item.subCategory === 'essence') {
    return { group: 1, sub: 3, tier: rarityRank, secondary: val };
  }
  if (
    item.category === 'material' ||
    item.category === 'processed'
  ) {
    const matSub =
      item.subCategory === 'wood' || item.subCategory === 'lumber'
        ? 4
        : item.subCategory === 'herb' || item.subCategory === 'crop' || item.subCategory === 'seed' || item.subCategory === 'animal_product'
          ? 5
          : item.subCategory === 'monster_drop'
            ? 6
            : item.subCategory === 'boss_drop' || item.subCategory === 'boss_core' || item.subCategory === 'elemental_core' || item.subCategory === 'boss_material'
              ? 7
              : 8;
    return { group: 1, sub: matSub, tier: rarityRank, secondary: val };
  }

  // Group 0: Natural & Building Blocks, Walls, Platforms, Furniture, Lighting
  if (item.category === 'block') {
    const blockSub =
      item.subCategory === 'wall'
        ? 2
        : item.subCategory === 'construction' || item.subCategory === 'light'
          ? 3
          : item.subCategory === 'furniture' || item.subCategory === 'storage' || item.subCategory === 'decor'
            ? 4
            : item.id.includes('brick') || item.id.includes('plank')
              ? 1
              : 0;
    return { group: 0, sub: blockSub, tier: rarityRank, secondary: val };
  }

  // Group 9 fallback: Special / Other items (husbandry tools, banners, cosmetics)
  return { group: 9, sub: 5, tier: rarityRank, secondary: val };
}

/**
 * v4.0.1 Smart Codex Sorting:
 * Orders items logically by Category -> Tier / Set Family instead of version-added order:
 * Blocks -> Ores & Materials -> Tools (%25..%100) -> Weapons -> Armor (13 x 3/3 sets side-by-side)
 * -> Accessories -> Magic Staves & Grimoires -> Potions, Fish & Meals -> Stations & Turrets -> Bags & Relics.
 */
export function sortCodexEntries(items: readonly ItemData[]): readonly ItemData[] {
  const decorated = items.map((item) => ({ item, key: resolveCodexSortTuple(item) }));
  decorated.sort((a, b) => {
    if (a.key.group !== b.key.group) return a.key.group - b.key.group;
    if (a.key.sub !== b.key.sub) return a.key.sub - b.key.sub;
    if (a.key.tier !== b.key.tier) return a.key.tier - b.key.tier;
    if (a.key.secondary !== b.key.secondary) return a.key.secondary - b.key.secondary;
    return a.item.name.localeCompare(b.item.name, 'tr');
  });
  return Object.freeze(decorated.map((d) => d.item));
}

export const BIOME_DISPLAY_LABELS: Readonly<Record<BiomeId, string>> = Object.freeze({
  starter_forest: 'Başlangıç Ormanı',
  fire_volcanic: 'Volkanik Ateş Diyarı',
  water_coast: 'Su Kıyısı',
  earth_highlands: 'Toprak Yaylaları',
  air_sky: 'Gökyüzü Adaları',
  frost_glacier: 'Buzul Vadisi',
  storm_peaks: 'Fırtına Zirveleri',
  void_rift: 'Astral Hiçlik Yarığı',
  crimson_ruins: 'Kızıl Güneş Harabeleri',
});

export const LAYER_DISPLAY_LABELS: Readonly<Record<WorldLayer, string>> = Object.freeze({
  sky: 'Gökyüzü',
  surface: 'Yüzey',
  underground: 'Yer Altı',
  deep_caverns: 'Derin Mağaralar',
  lava_world: 'Kara Uçurum / Lav',
});

const CATEGORY_SHORT_LABELS: Readonly<Record<ItemData['category'], string>> = Object.freeze({
  weapon: 'Silah',
  armor: 'Zırh',
  accessory: 'Aksesuar',
  consumable: 'Tüketilebilir',
  block: 'Blok',
  station: 'Çalışma İstasyonu',
  material: 'Malzeme',
  processed: 'İşlenmiş Malzeme',
  quest: 'Görev / Mührü',
  other: 'Özel Eşya',
});

const TIME_LABELS: Readonly<Record<'any' | 'day' | 'night', string>> = Object.freeze({
  any: 'Her Zaman',
  day: 'Gündüz',
  night: 'Gece',
});

export type CodexRawSource =
  | {
      readonly kind: 'craft';
      readonly recipeId: string;
      readonly station: StationType | 'hand';
      readonly stationLabel: string;
      readonly outputCount: number;
    }
  | {
      readonly kind: 'vendor';
      readonly npcId: NpcId;
      readonly npcName: string;
      readonly roleTitle: string;
      readonly priceCopper: number;
      readonly unlockBossId?: string;
      readonly isTemporaryVisitor?: boolean;
    }
  | {
      readonly kind: 'mining';
      readonly blockId: number;
      readonly blockName: string;
      readonly requiredPickaxePower: number;
    }
  | {
      readonly kind: 'crop';
      readonly cropId: CropId;
      readonly cropName: string;
      readonly seedItemId: string;
      readonly preferredElement?: string;
    }
  | {
      readonly kind: 'fishing';
      readonly fishName: string;
      readonly isTreasure: boolean;
      readonly minRodPower: number;
      readonly zoneLabel: string;
      readonly timeCondition: 'any' | 'day' | 'night';
    }
  | {
      readonly kind: 'animal';
      readonly animalId: AnimalTypeId;
      readonly animalName: string;
      readonly summonItemId: string;
      readonly preferredElement?: string;
    }
  | {
      readonly kind: 'chest';
      readonly locationId: string;
      readonly locationLabel: string;
    }
  | {
      readonly kind: 'enemy_drop';
      readonly enemyId: string;
      readonly enemyName: string;
      readonly chance: number;
      readonly minCount: number;
      readonly maxCount: number;
      readonly eliteOnly: boolean;
      readonly isSignatureDrop?: boolean;
      readonly spawnBiomes: readonly BiomeId[];
      readonly spawnLayers: readonly WorldLayer[];
    }
  | {
      readonly kind: 'boss_drop';
      readonly bossId: string;
      readonly bossName: string;
      readonly chance: number;
      readonly minCount: number;
      readonly maxCount: number;
      readonly biomeTag: BiomeId;
      readonly layerTag: WorldLayer;
    };

export interface CodexIndex {
  readonly allItems: readonly ItemData[];
  readonly allEnemies: readonly EnemyData[];
  readonly allBosses: readonly BossData[];
  readonly woodGroupItemIds: readonly string[];
  readonly usedInRecipes: ReadonlyMap<string, readonly RecipeData[]>;
  readonly craftedByRecipes: ReadonlyMap<string, readonly RecipeData[]>;
  readonly sourcesByItemId: ReadonlyMap<string, readonly CodexRawSource[]>;
}

export interface CodexRecipeIngredientView {
  readonly itemId: string;
  readonly count: number;
  readonly acceptedItemIds?: readonly string[];
  readonly labelOverride?: string;
  readonly discovered: boolean;
  readonly masked: boolean;
  readonly isFocusItem: boolean;
  readonly displayName: string;
  readonly iconKey: string | null;
  readonly rarity: Rarity;
  readonly hint: string;
  readonly navigableItemId: string | null;
}

export interface CodexRecipeView {
  readonly recipeId: string;
  readonly station: StationType | 'hand';
  readonly stationLabel: string;
  readonly outputItemId: string;
  readonly outputCount: number;
  readonly outputMasked: boolean;
  readonly outputDisplayName: string;
  readonly outputIconKey: string | null;
  readonly outputRarity: Rarity;
  readonly outputHint: string;
  readonly allIngredientsDiscovered: boolean;
  readonly isFullyRevealed: boolean;
  readonly ingredients: readonly CodexRecipeIngredientView[];
}

export interface CodexResolvedSource {
  readonly key: string;
  readonly kind: CodexRawSource['kind'];
  readonly masked: boolean;
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
  readonly accentHex: string;
  readonly jumpToItemId?: string;
  readonly jumpToBestiary?: { readonly kind: 'enemy' | 'boss'; readonly id: string };
  readonly recipeView?: CodexRecipeView;
}

export interface CodexSourceContext {
  readonly discoveredItemIds: ReadonlySet<string>;
  readonly discoveredCollectionIds: ReadonlySet<string>;
  readonly enemyKillCounts: Readonly<Record<string, number>>;
}

export interface BestiaryElementAffinity {
  readonly elementId: PlayableElementId;
  readonly name: string;
  readonly colorHex: string;
  readonly percent: number;
}

export interface BestiaryLootView {
  readonly key: string;
  readonly itemId: string;
  readonly masked: boolean;
  readonly displayName: string;
  readonly iconKey: string | null;
  readonly rarity: Rarity;
  readonly chancePercent: number;
  readonly chanceText?: string;
  readonly countText: string;
  readonly eliteOnly: boolean;
  readonly isSignatureDrop?: boolean;
}

export interface BestiaryEntryView {
  readonly id: string;
  readonly kind: 'enemy' | 'boss';
  readonly isMiniBoss?: boolean;
  readonly name: string;
  readonly title?: string;
  readonly spriteKey: string;
  readonly accentHex: string;
  readonly tier: BestiaryTier;
  readonly killCount: number;
  readonly requiredKillsForFull: number;
  readonly progressPercent: number;
  readonly showSprite: boolean;
  readonly showStats: boolean;
  readonly showLoot: boolean;
  readonly biomeLabels: readonly string[];
  readonly layerLabels: readonly string[];
  readonly timeLabel: string;
  readonly isBiomeDiscovered: boolean;
  readonly hp: number;
  readonly attack: number;
  readonly defense: number;
  readonly xpReward: number;
  readonly weaknesses: readonly BestiaryElementAffinity[];
  readonly resistances: readonly BestiaryElementAffinity[];
  readonly lootEntries: readonly BestiaryLootView[];
}

let cachedCodexIndex: CodexIndex | null = null;

export function getBiomeDisplayName(biomeId: BiomeId): string {
  return BIOME_DISPLAY_LABELS[biomeId] ?? biomeId;
}

export function getLayerDisplayName(layer: WorldLayer): string {
  return LAYER_DISPLAY_LABELS[layer] ?? layer;
}

/**
 * Pure Bestiary tier calculation:
 * - 0 kills -> Tier 0 (silhouette only)
 * - Normal enemy 1..4 kills -> Tier 1 (sprite + stats + weaknesses, loot locked)
 * - Normal enemy >= 5 kills OR Boss >= 1 kill -> Tier 2 (full drops & % rates unlocked)
 */
export function resolveBestiaryTier(killCount: number, isBoss: boolean): BestiaryTier {
  const safeKills = Number.isFinite(killCount) ? Math.max(0, Math.floor(killCount)) : 0;
  if (safeKills <= 0) {
    return 0;
  }
  if (isBoss) {
    return safeKills >= BESTIARY_BOSS_FULL_KILLS ? 2 : 0;
  }
  return safeKills >= BESTIARY_ENEMY_FULL_KILLS ? 2 : 1;
}

function pushToMapArray<T>(map: Map<string, T[]>, key: string, value: T): void {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  list.push(value);
}

/**
 * Dynamically builds the single-source Codex index directly from live game registries.
 * Zero hardcoded duplicate item/recipe/loot tables. Built once and cached.
 */
export function buildCodexIndex(): CodexIndex {
  const allItems = sortCodexEntries(getAllItems());
  const allRecipes = getAllRecipes();
  const allEnemies = getAllEnemies();
  const allBosses = sortBossesByProgression(getAllBosses());
  const allNpcs = getAllNpcs();
  const allBlocks = getAllBlocks();
  const allFish = getAllFish();
  const allCrops = getAllCrops();
  const allAnimals = getAllAnimals();

  const usedInMutable = new Map<string, RecipeData[]>();
  const usedInSeen = new Map<string, Set<string>>();
  const craftedByMutable = new Map<string, RecipeData[]>();
  const sourcesMutable = new Map<string, CodexRawSource[]>();

  const addUsedIn = (itemId: string, recipe: RecipeData) => {
    let seen = usedInSeen.get(itemId);
    if (!seen) {
      seen = new Set<string>();
      usedInSeen.set(itemId, seen);
    }
    if (seen.has(recipe.id)) {
      return;
    }
    seen.add(recipe.id);
    pushToMapArray(usedInMutable, itemId, recipe);
  };

  // 1. Recipes (usedInRecipes + craftedByRecipes + craft sources)
  // Crucially indexes BOTH ing.itemId AND every acceptedItemIds (e.g. WOOD_GROUP -> ash_wood, snow_wood, etc.)
  for (const recipe of allRecipes) {
    const reqStation = recipe.requiredStation?.type ?? 'hand';
    const reqLabel =
      reqStation === 'hand'
        ? 'El ile Üretim'
        : `${STATION_LABELS[reqStation] ?? reqStation}${
            recipe.requiredStation && recipe.requiredStation.minLevel > 1
              ? ` (Sv.${recipe.requiredStation.minLevel})`
              : ''
          }`;

    pushToMapArray(craftedByMutable, recipe.outputItemId, recipe);
    pushToMapArray(sourcesMutable, recipe.outputItemId, {
      kind: 'craft',
      recipeId: recipe.id,
      station: reqStation,
      stationLabel: reqLabel,
      outputCount: recipe.outputCount,
    });

    for (const ing of recipe.ingredients) {
      addUsedIn(ing.itemId, recipe);
      if (ing.acceptedItemIds && ing.acceptedItemIds.length > 0) {
        for (const acceptedId of ing.acceptedItemIds) {
          addUsedIn(acceptedId, recipe);
        }
      }
    }
  }

  // 2. NPC Vendors (with real deterministic prices from economyLogic, including Traveling Merchant rotations)
  const vendorNpcs = [...allNpcs, TRAVELING_MERCHANT_DEFINITION];
  for (const npc of vendorNpcs) {
    const seenOfferIds = new Set<string>();
    const rotatingOffers = npc.isTemporaryVisitor
      ? [
          ...buildTravelingMerchantOffers(0),
          ...buildTravelingMerchantOffers(1),
          ...buildTravelingMerchantOffers(2),
        ]
      : [];
    const allOffers = [...npc.shopOffers, ...rotatingOffers];
    for (const offer of allOffers) {
      if (seenOfferIds.has(offer.itemId)) {
        continue;
      }
      seenOfferIds.add(offer.itemId);
      const itemDef = getItemById(offer.itemId);
      if (!itemDef) {
        continue;
      }
      const priceCopper = getNpcSellPrice(itemDef, npc.id, offer.priceOverrideCopper);
      pushToMapArray(sourcesMutable, offer.itemId, {
        kind: 'vendor',
        npcId: npc.id,
        npcName: npc.name,
        roleTitle: npc.roleTitle,
        priceCopper,
        unlockBossId:
          'unlockBossId' in offer && typeof offer.unlockBossId === 'string'
            ? offer.unlockBossId
            : undefined,
        isTemporaryVisitor: npc.isTemporaryVisitor,
      });
    }
  }

  // 3. Mining & Gathering from BlockRegistry (including requiredPickaxePower)
  const seenMiningItemBlock = new Set<string>();
  for (const block of allBlocks) {
    if (!block.dropItemId) {
      continue;
    }
    const itemDef = getItemById(block.dropItemId);
    if (!itemDef) {
      continue;
    }
    // Skip player-placed stations/furniture/chests whose block just drops itself when picked up
    if (itemDef.category === 'station' || block.dropItemId === 'wooden_chest') {
      continue;
    }
    const dedupeKey = `${block.dropItemId}:${block.name}:${block.requiredPickaxePower ?? 0}`;
    if (seenMiningItemBlock.has(dedupeKey)) {
      continue;
    }
    seenMiningItemBlock.add(dedupeKey);
    pushToMapArray(sourcesMutable, block.dropItemId, {
      kind: 'mining',
      blockId: block.id,
      blockName: block.name,
      requiredPickaxePower: block.requiredPickaxePower ?? 0,
    });
  }

  // 4. Crops (CropRegistry)
  for (const crop of allCrops) {
    pushToMapArray(sourcesMutable, crop.harvestItemId, {
      kind: 'crop',
      cropId: crop.id,
      cropName: crop.name,
      seedItemId: crop.seedItemId,
      preferredElement: crop.preferredElement,
    });
  }

  // 5. Fishing (FishRegistry + FISHING_TREASURE_TABLE)
  for (const fish of allFish) {
    const zoneParts: string[] = [];
    if (fish.allowedBiomes && fish.allowedBiomes.length > 0) {
      zoneParts.push(fish.allowedBiomes.map(getBiomeDisplayName).join(', '));
    }
    if (fish.allowedLayers && fish.allowedLayers.length > 0) {
      zoneParts.push(fish.allowedLayers.map(getLayerDisplayName).join(', '));
    }
    pushToMapArray(sourcesMutable, fish.itemId, {
      kind: 'fishing',
      fishName: fish.name,
      isTreasure: false,
      minRodPower: fish.minRodPower,
      zoneLabel: zoneParts.length > 0 ? zoneParts.join(' · ') : 'Tüm Su Kaynakları',
      timeCondition: fish.timeCondition,
    });
  }
  const seenFishingTreasures = new Set<string>();
  for (const entry of FISHING_TREASURE_TABLE) {
    if (!entry.itemId || seenFishingTreasures.has(entry.itemId)) {
      continue;
    }
    seenFishingTreasures.add(entry.itemId);
    pushToMapArray(sourcesMutable, entry.itemId, {
      kind: 'fishing',
      fishName: 'Balıkçılık Hazine Sandığı',
      isTreasure: true,
      minRodPower: 1,
      zoneLabel: 'Olta + Yem ile Su Göletleri',
      timeCondition: 'any',
    });
  }

  // 6. Animals (AnimalRegistry)
  for (const animal of allAnimals) {
    pushToMapArray(sourcesMutable, animal.productItemId, {
      kind: 'animal',
      animalId: animal.id,
      animalName: animal.name,
      summonItemId: animal.summonItemId,
      preferredElement: animal.preferredElement,
    });
  }

  // 7. Dungeon & Underground Cabin Chests (single-source from dungeonLogic)
  for (const kind of ALL_DUNGEON_KINDS) {
    const bundle = rollDungeonChestLoot(kind, 1);
    const seenInKind = new Set<string>();
    for (const entry of bundle.items) {
      if (seenInKind.has(entry.itemId)) {
        continue;
      }
      seenInKind.add(entry.itemId);
      pushToMapArray(sourcesMutable, entry.itemId, {
        kind: 'chest',
        locationId: `dungeon:${kind}`,
        locationLabel: DUNGEON_KIND_LABELS[kind],
      });
    }
  }
  const seenCabinItems = new Set<string>();
  for (const itemId of [...UNDERGROUND_CABIN_SPECIAL_LOOT_IDS, ...UNDERGROUND_CABIN_COMMON_LOOT_IDS]) {
    if (seenCabinItems.has(itemId)) {
      continue;
    }
    seenCabinItems.add(itemId);
    pushToMapArray(sourcesMutable, itemId, {
      kind: 'chest',
      locationId: 'underground_cabin',
      locationLabel: 'Yer Altı Terk Edilmiş Madenci Kulübesi Sandığı',
    });
  }

  // 7b. v4.4.0 Biome Dungeon Chests & Mini-Boss Relics
  for (const dungeonDef of BIOME_DUNGEON_DEFINITIONS) {
    const miniBoss = allEnemies.find((e) => e.id === dungeonDef.miniBossEnemyId);
    for (const relicId of dungeonDef.relicItemIds) {
      pushToMapArray(sourcesMutable, relicId, {
        kind: 'chest',
        locationId: `biome_dungeon:${dungeonDef.id}`,
        locationLabel: `🏛 ${dungeonDef.name} (Hazine & Arena Sandığı)`,
      });
      const alreadyInMiniBossLoot =
        miniBoss?.lootTable.entries.some((entry) => entry.itemId === relicId) ?? false;
      if (miniBoss && !alreadyInMiniBossLoot) {
        pushToMapArray(sourcesMutable, relicId, {
          kind: 'enemy_drop',
          enemyId: miniBoss.id,
          enemyName: `⚔ ${miniBoss.name}`,
          chance: 0.5,
          minCount: 1,
          maxCount: 1,
          eliteOnly: false,
          spawnBiomes: miniBoss.spawnBiomes,
          spawnLayers: miniBoss.spawnLayers,
        });
      }
    }
  }

  // 8. Enemy Drops (EnemyRegistry)
  for (const enemy of allEnemies) {
    const grouped = new Map<
      string,
      { chance: number; minCount: number; maxCount: number; eliteOnly: boolean }
    >();
    for (const drop of enemy.lootTable.entries) {
      const key = `${drop.itemId}:${drop.eliteOnly ? 'elite' : 'std'}`;
      const existing = grouped.get(key);
      if (!existing || drop.chance > existing.chance) {
        grouped.set(key, {
          chance: drop.chance,
          minCount: drop.minCount,
          maxCount: drop.maxCount,
          eliteOnly: Boolean(drop.eliteOnly),
        });
      }
    }
    for (const [key, info] of grouped) {
      const itemId = key.split(':')[0];
      pushToMapArray(sourcesMutable, itemId, {
        kind: 'enemy_drop',
        enemyId: enemy.id,
        enemyName: enemy.name,
        chance: info.chance,
        minCount: info.minCount,
        maxCount: info.maxCount,
        eliteOnly: info.eliteOnly,
        spawnBiomes: enemy.spawnBiomes,
        spawnLayers: enemy.spawnLayers,
      });
    }
    const sigDrop = getSignatureDropForEnemy(enemy.id);
    if (sigDrop) {
      pushToMapArray(sourcesMutable, sigDrop.itemId, {
        kind: 'enemy_drop',
        enemyId: enemy.id,
        enemyName: enemy.name,
        chance: sigDrop.baseChance,
        minCount: 1,
        maxCount: 1,
        eliteOnly: false,
        isSignatureDrop: true,
        spawnBiomes: enemy.spawnBiomes,
        spawnLayers: enemy.spawnLayers,
      });
    }
  }

  // 9. Boss Drops (BossRegistry)
  for (const boss of allBosses) {
    const seenBossItem = new Set<string>();
    for (const drop of boss.lootTable) {
      if (seenBossItem.has(drop.itemId)) {
        continue;
      }
      seenBossItem.add(drop.itemId);
      pushToMapArray(sourcesMutable, drop.itemId, {
        kind: 'boss_drop',
        bossId: boss.id,
        bossName: boss.name,
        chance: drop.chance,
        minCount: drop.minCount,
        maxCount: drop.maxCount,
        biomeTag: boss.biomeTag,
        layerTag: boss.layerTag,
      });
    }
  }

  return Object.freeze({
    allItems,
    allEnemies,
    allBosses,
    woodGroupItemIds: WOOD_GROUP_ITEM_IDS,
    usedInRecipes: usedInMutable,
    craftedByRecipes: craftedByMutable,
    sourcesByItemId: sourcesMutable,
  });
}

export function getCodexIndex(): CodexIndex {
  if (!cachedCodexIndex) {
    cachedCodexIndex = buildCodexIndex();
  }
  return cachedCodexIndex;
}

/**
 * Generates a graceful non-spoiler acquisition hint for a masked item without naming specific bosses/enemies.
 */
export function buildMaskedItemHint(itemId: string, index: CodexIndex = getCodexIndex()): string {
  const def = getItemById(itemId);
  const sources = index.sourcesByItemId.get(itemId) ?? [];

  if (sources.some((s) => s.kind === 'chest')) {
    return 'Yer Altı / Zindan Sandığı';
  }
  if (sources.some((s) => s.kind === 'fishing')) {
    return 'Balıkçılık / Su Hazinesi';
  }
  if (sources.some((s) => s.kind === 'mining')) {
    const mine = sources.find((s) => s.kind === 'mining');
    if (mine && mine.kind === 'mining' && mine.requiredPickaxePower > 0) {
      return `Maden (⛏ %${mine.requiredPickaxePower} Kazma)`;
    }
    return 'Madencilik / Toplama';
  }
  if (sources.some((s) => s.kind === 'boss_drop')) {
    return 'Bölge Muhafızı Ganimeti';
  }
  if (sources.some((s) => s.kind === 'enemy_drop')) {
    return 'Yaratık Ganimeti';
  }
  if (sources.some((s) => s.kind === 'crop')) {
    return 'Tarım Hasadı';
  }
  if (sources.some((s) => s.kind === 'animal')) {
    return 'Hayvancılık Ürünü';
  }
  if (sources.some((s) => s.kind === 'vendor')) {
    return 'Tüccar / Gezgin Kervan';
  }
  if (sources.some((s) => s.kind === 'craft')) {
    const craft = sources.find((s) => s.kind === 'craft');
    if (craft && craft.kind === 'craft') {
      return `Üretim (${craft.stationLabel})`;
    }
  }
  if (def) {
    return `${getRarityLabel(def.baseRarity)} ${CATEGORY_SHORT_LABELS[def.category]}`;
  }
  return 'Keşfedilmemiş Malzeme';
}

/**
 * Anti-spoiler recipe view:
 * - Any ingredient NOT in discoveredItemIds (nor matched by acceptedItemIds/focusItemId) -> masked: true ("???" + non-spoiler hint).
 * - Output -> masked: true ("???" + station/rarity/category hint) UNLESS all ingredients are discovered OR output item itself is discovered.
 */
export function resolveCodexRecipeView(
  recipe: RecipeData,
  discoveredItemIds: ReadonlySet<string>,
  focusItemId?: string | null,
  index: CodexIndex = getCodexIndex()
): CodexRecipeView {
  const reqStation = recipe.requiredStation?.type ?? 'hand';
  const stationLabel =
    reqStation === 'hand'
      ? 'El ile Üretim'
      : `${STATION_LABELS[reqStation] ?? reqStation}${
          recipe.requiredStation && recipe.requiredStation.minLevel > 1
            ? ` (Sv.${recipe.requiredStation.minLevel})`
            : ''
        }`;
  const outputDef = getItemById(recipe.outputItemId);

  const ingredients: CodexRecipeIngredientView[] = recipe.ingredients.map((ing) => {
    const accepted = ing.acceptedItemIds;
    const isFocusItem =
      Boolean(focusItemId) &&
      (ing.itemId === focusItemId || Boolean(accepted && accepted.includes(focusItemId!)));

    const discovered =
      isFocusItem ||
      discoveredItemIds.has(ing.itemId) ||
      Boolean(accepted && accepted.some((id) => discoveredItemIds.has(id)));

    const ingDef = getItemById(ing.itemId);
    const focusDef = isFocusItem && focusItemId ? getItemById(focusItemId) : undefined;
    const activeDef = focusDef ?? ingDef;

    const navigableItemId = discovered
      ? isFocusItem && focusItemId
        ? focusItemId
        : accepted && !discoveredItemIds.has(ing.itemId)
          ? (accepted.find((id) => discoveredItemIds.has(id)) ?? ing.itemId)
          : ing.itemId
      : null;

    return {
      itemId: ing.itemId,
      count: ing.count,
      acceptedItemIds: accepted,
      labelOverride: ing.labelOverride,
      discovered,
      masked: !discovered,
      isFocusItem,
      displayName: discovered
        ? (ing.labelOverride ?? activeDef?.name ?? ing.itemId)
        : '???',
      iconKey: activeDef?.iconKey ?? null,
      rarity: activeDef?.baseRarity ?? 'common',
      hint: discovered ? '' : buildMaskedItemHint(ing.itemId, index),
      navigableItemId,
    };
  });

  const allIngredientsDiscovered = ingredients.every((ing) => ing.discovered);
  const outputDiscovered = discoveredItemIds.has(recipe.outputItemId);
  const outputMasked = !(outputDiscovered || allIngredientsDiscovered);

  const outputCategoryLabel = outputDef
    ? CATEGORY_SHORT_LABELS[outputDef.category]
    : 'Eşya';
  const outputRarityLabel = outputDef ? getRarityLabel(outputDef.baseRarity) : 'Sıradan';

  return {
    recipeId: recipe.id,
    station: reqStation,
    stationLabel,
    outputItemId: recipe.outputItemId,
    outputCount: recipe.outputCount,
    outputMasked,
    outputDisplayName: outputMasked ? '???' : (outputDef?.name ?? recipe.outputItemId),
    outputIconKey: outputDef?.iconKey ?? null,
    outputRarity: outputDef?.baseRarity ?? 'common',
    outputHint: outputMasked
      ? `⚒ ${stationLabel} · ${outputRarityLabel} ${outputCategoryLabel}`
      : `${stationLabel}`,
    allIngredientsDiscovered,
    isFullyRevealed: !outputMasked && allIngredientsDiscovered,
    ingredients,
  };
}

/**
 * Resolves all recipes that consume a given itemId ("Bununla Ne Yapılır?"),
 * including generic ingredient groups like WOOD_GROUP.
 */
export function resolveCodexUsedInRecipes(
  itemId: string,
  discoveredItemIds: ReadonlySet<string>,
  index: CodexIndex = getCodexIndex()
): readonly CodexRecipeView[] {
  const recipes = index.usedInRecipes.get(itemId) ?? [];
  return recipes.map((recipe) =>
    resolveCodexRecipeView(recipe, discoveredItemIds, itemId, index)
  );
}

/**
 * Resolves all non-spoiler acquisition sources ("Nasıl Elde Edilir?") for an item.
 * - Enemy drops with Bestiary Tier < 2 are masked WITHOUT leaking enemy names.
 * - Boss drops with Bestiary Tier < 2 are masked WITHOUT leaking boss names.
 */
export function resolveCodexItemSources(
  itemId: string,
  context: CodexSourceContext,
  index: CodexIndex = getCodexIndex()
): readonly CodexResolvedSource[] {
  const rawSources = index.sourcesByItemId.get(itemId) ?? [];
  const resolved: CodexResolvedSource[] = [];
  const seenResolvedKeys = new Set<string>();
  const seenMaskedEnemyRegions = new Set<string>();
  const seenMaskedBossRegions = new Set<string>();
  const pushUniqueSource = (entry: CodexResolvedSource): void => {
    if (seenResolvedKeys.has(entry.key)) {
      return;
    }
    seenResolvedKeys.add(entry.key);
    resolved.push(entry);
  };

  for (let i = 0; i < rawSources.length; i += 1) {
    const src = rawSources[i];
    switch (src.kind) {
      case 'craft': {
        const recipe = getRecipeById(src.recipeId);
        if (!recipe) {
          break;
        }
        const recipeView = resolveCodexRecipeView(
          recipe,
          context.discoveredItemIds,
          null,
          index
        );
        resolved.push({
          key: `craft:${src.recipeId}`,
          kind: 'craft',
          masked: !recipeView.isFullyRevealed && recipeView.outputMasked,
          badge: '⚒ Üretim',
          title: `${src.stationLabel} (×${src.outputCount})`,
          detail: recipeView.allIngredientsDiscovered
            ? 'Tüm malzemeler keşfedildi · Üretilebilir'
            : 'Bazı üretim malzemeleri henüz keşfedilmedi',
          accentHex: '#f59e0b',
          recipeView,
        });
        break;
      }

      case 'vendor': {
        const bossUnlocked =
          !src.unlockBossId ||
          resolveBestiaryTier(context.enemyKillCounts[src.unlockBossId] ?? 0, true) >= 2 ||
          context.discoveredCollectionIds.has(makeCollectionEntryId('boss', src.unlockBossId));

        if (!bossUnlocked) {
          resolved.push({
            key: `vendor:${src.npcId}:${i}`,
            kind: 'vendor',
            masked: true,
            badge: '🪙 Tüccar',
            title: src.isTemporaryVisitor ? 'Gezgin Kervan (İlerleme Kilidi)' : `${src.npcName} (Kilitli Stok)`,
            detail: 'İlerleyen bir bölge muhafızı yenildiğinde dükkânda açılır',
            accentHex: '#eab308',
          });
        } else {
          resolved.push({
            key: `vendor:${src.npcId}:${i}`,
            kind: 'vendor',
            masked: false,
            badge: '🪙 Tüccar',
            title: `${src.npcName} (${src.roleTitle})`,
            detail: `Fiyat: ${src.priceCopper} Bakır${src.isTemporaryVisitor ? ' · Dönen Kervan Stoğu' : ''}`,
            accentHex: '#fde047',
          });
        }
        break;
      }

      case 'mining': {
        resolved.push({
          key: `mining:${src.blockId}:${i}`,
          kind: 'mining',
          masked: false,
          badge: '⛏ Maden / Blok',
          title: src.blockName,
          detail:
            src.requiredPickaxePower > 0
              ? `Gereken Kazma Gücü: %${src.requiredPickaxePower}`
              : 'Her kazma veya aletle kırılabilir',
          accentHex: '#93c5fd',
        });
        break;
      }

      case 'crop': {
        const seedDef = getItemById(src.seedItemId);
        const seedDiscovered = context.discoveredItemIds.has(src.seedItemId);
        resolved.push({
          key: `crop:${src.cropId}`,
          kind: 'crop',
          masked: false,
          badge: '🌾 Tarım',
          title: `${src.cropName} Hasadı`,
          detail: seedDiscovered && seedDef
            ? `Tohum: ${seedDef.name}`
            : 'Sürülmüş toprağa tohum ekilerek hasat edilir',
          accentHex: '#4ade80',
          jumpToItemId: seedDiscovered ? src.seedItemId : undefined,
        });
        break;
      }

      case 'fishing': {
        resolved.push({
          key: `fishing:${src.fishName}:${i}`,
          kind: 'fishing',
          masked: false,
          badge: src.isTreasure ? '🎣 Balık Hazinesi' : '🐟 Balıkçılık',
          title: src.fishName,
          detail: `${src.zoneLabel} · Olta Gücü ≥ ${src.minRodPower} · ${TIME_LABELS[src.timeCondition]}`,
          accentHex: '#38bdf8',
        });
        break;
      }

      case 'animal': {
        resolved.push({
          key: `animal:${src.animalId}`,
          kind: 'animal',
          masked: false,
          badge: '🐾 Hayvancılık',
          title: `${src.animalName} Ürünü`,
          detail: 'Beslendiğinde düzenli olarak üretir',
          accentHex: '#a3e635',
        });
        break;
      }

      case 'chest': {
        resolved.push({
          key: `chest:${src.locationId}:${i}`,
          kind: 'chest',
          masked: false,
          badge: '📦 Sandık',
          title: src.locationLabel,
          detail: 'Keşif sırasında hazine sandığından çıkabilir',
          accentHex: '#fbbf24',
        });
        break;
      }

      case 'enemy_drop': {
        const tier = resolveBestiaryTier(context.enemyKillCounts[src.enemyId] ?? 0, false);
        if (tier >= 2) {
          const pctText = src.isSignatureDrop
            ? `%${formatSignatureDropPercent(src.chance)}`
            : `%${Math.round(src.chance * 100)}`;
          const countLabel =
            src.minCount === src.maxCount
              ? `${src.minCount}×`
              : `${src.minCount}–${src.maxCount}×`;
          pushUniqueSource({
            key: `enemy_drop:${src.enemyId}:${src.isSignatureDrop ? 'sig' : src.eliteOnly ? 'elite' : 'std'}`,
            kind: 'enemy_drop',
            masked: false,
            badge: src.isSignatureDrop
              ? '✦ Nadir Ganimet'
              : src.eliteOnly
                ? '⚔ Elit Ganimet'
                : '⚔ Yaratık',
            title: src.enemyName,
            detail: `${pctText} şans · ${countLabel}${src.isSignatureDrop ? ' (Canavara Özel)' : src.eliteOnly ? ' (Sadece Elit)' : ''}`,
            accentHex: src.isSignatureDrop ? '#facc15' : '#f87171',
            jumpToBestiary: { kind: 'enemy', id: src.enemyId },
          });
        } else {
          const regionLabel =
            src.spawnBiomes.length > 0
              ? src.spawnBiomes.slice(0, 2).map(getBiomeDisplayName).join(' / ')
              : src.spawnLayers.map(getLayerDisplayName).join(' / ');
          if (!seenMaskedEnemyRegions.has(regionLabel)) {
            seenMaskedEnemyRegions.add(regionLabel);
            pushUniqueSource({
              key: `enemy_drop_masked:${regionLabel}`,
              kind: 'enemy_drop',
              masked: true,
              badge: '⚔ Gizli Ganimet',
              title: '⚔ Gizemli Yaratık Ganimeti',
              detail: `Bölge: ${regionLabel} · Bestiary'de 5 öldürme ile açılır`,
              accentHex: '#94a3b8',
            });
          }
        }
        break;
      }

      case 'boss_drop': {
        const tier = resolveBestiaryTier(context.enemyKillCounts[src.bossId] ?? 0, true);
        if (tier >= 2) {
          const pct = Math.round(src.chance * 100);
          const countLabel =
            src.minCount === src.maxCount
              ? `${src.minCount}×`
              : `${src.minCount}–${src.maxCount}×`;
          pushUniqueSource({
            key: `boss_drop:${src.bossId}`,
            kind: 'boss_drop',
            masked: false,
            badge: '👑 Boss Ganimeti',
            title: src.bossName,
            detail: `%${pct} şans · ${countLabel}`,
            accentHex: '#e879f9',
            jumpToBestiary: { kind: 'boss', id: src.bossId },
          });
        } else {
          const regionLabel = getBiomeDisplayName(src.biomeTag);
          if (!seenMaskedBossRegions.has(regionLabel)) {
            seenMaskedBossRegions.add(regionLabel);
            pushUniqueSource({
              key: `boss_drop_masked:${regionLabel}`,
              kind: 'boss_drop',
              masked: true,
              badge: '👑 Gizli Boss',
              title: '👑 Gizemli Boss Ganimeti',
              detail: `Bölge: ${regionLabel} · Muhafızı yendiğinde açılır`,
              accentHex: '#a78bfa',
            });
          }
        }
        break;
      }
    }
  }

  return resolved;
}

function buildAffinities(
  resistances: Partial<Record<PlayableElementId, number>>
): {
  readonly weaknesses: readonly BestiaryElementAffinity[];
  readonly resistances: readonly BestiaryElementAffinity[];
} {
  const weaknesses: BestiaryElementAffinity[] = [];
  const resList: BestiaryElementAffinity[] = [];

  for (const [elKey, rawVal] of Object.entries(resistances)) {
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal === 0) {
      continue;
    }
    const elementId = elKey as PlayableElementId;
    const meta = getElementById(elementId);
    const entry: BestiaryElementAffinity = {
      elementId,
      name: meta?.name ?? elementId,
      colorHex: meta?.colorHex ?? '#cbd5e1',
      percent: Math.round(Math.abs(rawVal) * 100),
    };
    if (rawVal < 0) {
      weaknesses.push(entry);
    } else {
      resList.push(entry);
    }
  }

  return { weaknesses, resistances: resList };
}

/**
 * Resolves a single enemy or boss into a Tier 0 / Tier 1 / Tier 2 Bestiary view.
 */
export function resolveBestiaryEntryView(
  creature: EnemyData | BossData,
  isBoss: boolean,
  killCount: number,
  discoveredCollectionIds: ReadonlySet<string>
): BestiaryEntryView {
  const safeKills = Number.isFinite(killCount) ? Math.max(0, Math.floor(killCount)) : 0;
  const isMiniBoss = !isBoss && (creature as EnemyData).rank === 'mini_boss';
  const tier = resolveBestiaryTier(safeKills, isBoss || isMiniBoss);
  const requiredKillsForFull =
    isBoss || isMiniBoss ? BESTIARY_BOSS_FULL_KILLS : BESTIARY_ENEMY_FULL_KILLS;
  const progressPercent = Math.min(100, Math.round((safeKills / requiredKillsForFull) * 100));

  if (isBoss) {
    const boss = creature as BossData;
    const isBiomeDiscovered = discoveredCollectionIds.has(
      makeCollectionEntryId('biome', boss.biomeTag)
    );
    const affinities = buildAffinities(boss.stats.resistances);
    const lootEntries: BestiaryLootView[] = boss.lootTable.map((entry, idx) => {
      const def = getItemById(entry.itemId);
      const countText =
        entry.minCount === entry.maxCount
          ? `${entry.minCount}×`
          : `${entry.minCount}–${entry.maxCount}×`;
      return {
        key: `${boss.id}-drop-${entry.itemId}-${idx}`,
        itemId: entry.itemId,
        masked: tier < 2,
        displayName: tier >= 2 ? (def?.name ?? entry.itemId) : '???',
        iconKey: def?.iconKey ?? null,
        rarity: entry.rarity ?? def?.baseRarity ?? 'rare',
        chancePercent: Math.round(entry.chance * 100),
        countText,
        eliteOnly: false,
      };
    });

    return {
      id: boss.id,
      kind: 'boss',
      name: boss.name,
      title: boss.title,
      spriteKey: boss.spriteKey,
      accentHex: boss.accentHex,
      tier,
      killCount: safeKills,
      requiredKillsForFull,
      progressPercent,
      showSprite: tier >= 1,
      showStats: tier >= 1,
      showLoot: tier >= 2,
      biomeLabels: [getBiomeDisplayName(boss.biomeTag)],
      layerLabels: [getLayerDisplayName(boss.layerTag)],
      timeLabel: 'Çağrı / Arena',
      isBiomeDiscovered,
      hp: boss.stats.maxHealth,
      attack: Math.max(boss.stats.physicalDamage, boss.stats.elementalDamage),
      defense: boss.stats.defense,
      xpReward: boss.xpReward,
      weaknesses: affinities.weaknesses,
      resistances: affinities.resistances,
      lootEntries,
    };
  }

  const enemy = creature as EnemyData;
  const isBiomeDiscovered = enemy.spawnBiomes.some((b) =>
    discoveredCollectionIds.has(makeCollectionEntryId('biome', b))
  );
  const affinities = buildAffinities(enemy.resistances);
  const lootEntries: BestiaryLootView[] = enemy.lootTable.entries.map((entry, idx) => {
    const def = getItemById(entry.itemId);
    const countText =
      entry.minCount === entry.maxCount
        ? `${entry.minCount}×`
        : `${entry.minCount}–${entry.maxCount}×`;
    return {
      key: `${enemy.id}-drop-${entry.itemId}-${idx}`,
      itemId: entry.itemId,
      masked: tier < 2,
      displayName: tier >= 2 ? (def?.name ?? entry.itemId) : '???',
      iconKey: def?.iconKey ?? null,
      rarity: entry.rarity ?? def?.baseRarity ?? 'common',
      chancePercent: Math.round(entry.chance * 100),
      countText,
      eliteOnly: Boolean(entry.eliteOnly),
    };
  });

  const sigDrop = getSignatureDropForEnemy(enemy.id);
  if (sigDrop) {
    const sigDef = getItemById(sigDrop.itemId);
    lootEntries.push({
      key: `${enemy.id}-sig-${sigDrop.itemId}`,
      itemId: sigDrop.itemId,
      masked: tier < 2,
      displayName: tier >= 2 ? (sigDef?.name ?? sigDrop.itemId) : '???',
      iconKey: sigDef?.iconKey ?? null,
      rarity: sigDrop.rarity,
      chancePercent: Number((sigDrop.baseChance * 100).toFixed(1)),
      chanceText: `%${formatSignatureDropPercent(sigDrop.baseChance)}`,
      countText: '1×',
      eliteOnly: false,
      isSignatureDrop: true,
    });
  }

  const miniBossDungeon = getBiomeDungeonByMiniBossId(enemy.id);
  if (miniBossDungeon) {
    for (const relicId of miniBossDungeon.relicItemIds) {
      const relicDef = getItemById(relicId);
      lootEntries.push({
        key: `${enemy.id}-relic-${relicId}`,
        itemId: relicId,
        masked: tier < 2,
        displayName: tier >= 2 ? (relicDef?.name ?? relicId) : '???',
        iconKey: relicDef?.iconKey ?? null,
        rarity: relicDef?.baseRarity ?? 'epic',
        chancePercent: 50,
        chanceText: '%50 (Garanti 1/2)',
        countText: '1×',
        eliteOnly: false,
        isSignatureDrop: true,
      });
    }
  }

  return {
    id: enemy.id,
    kind: 'enemy',
    isMiniBoss,
    name: enemy.name,
    spriteKey: enemy.spriteKey,
    accentHex: enemy.accentHex,
    tier,
    killCount: safeKills,
    requiredKillsForFull,
    progressPercent,
    showSprite: tier >= 1,
    showStats: tier >= 1,
    showLoot: tier >= 2,
    biomeLabels: enemy.spawnBiomes.map(getBiomeDisplayName),
    layerLabels: enemy.spawnLayers.map(getLayerDisplayName),
    timeLabel: TIME_LABELS[enemy.timeCondition],
    isBiomeDiscovered,
    hp: enemy.maxHp,
    attack: enemy.damage,
    defense: enemy.defense,
    xpReward: enemy.xpReward,
    weaknesses: affinities.weaknesses,
    resistances: affinities.resistances,
    lootEntries,
  };
}

export function getCodexEncyclopediaCategory(item: ItemData): Exclude<CodexEncyclopediaCategory, 'all'> {
  if (item.toolRole) {
    return 'tool';
  }
  if (item.category === 'weapon' || item.magicRole === 'catalyst' || item.magicRole === 'grimoire') {
    return 'weapon_magic';
  }
  if (item.category === 'armor') {
    return 'armor';
  }
  if (item.category === 'accessory') {
    return 'accessory';
  }
  if (item.category === 'station') {
    return 'station';
  }
  if (item.category === 'consumable' || item.isMeal) {
    return 'consumable';
  }
  return 'material_ore';
}

export function filterCodexEncyclopediaItems(
  items: readonly ItemData[],
  options: {
    readonly category: CodexEncyclopediaCategory;
    readonly searchQuery: string;
    readonly discoveredOnly: boolean;
    readonly discoveredItemIds: ReadonlySet<string>;
  }
): readonly ItemData[] {
  const query = normalizeTurkishText(options.searchQuery);

  return items.filter((item) => {
    const discovered = options.discoveredItemIds.has(item.id);
    if (options.discoveredOnly && !discovered) {
      return false;
    }
    if (options.category !== 'all' && getCodexEncyclopediaCategory(item) !== options.category) {
      return false;
    }
    if (query.length > 0) {
      // Never match undiscovered items by their secret real name (anti-spoiler search!)
      if (!discovered) {
        return false;
      }
      const nameMatch = normalizeTurkishText(item.name).includes(query);
      const idMatch = normalizeTurkishText(item.id).includes(query);
      if (!nameMatch && !idMatch) {
        return false;
      }
    }
    return true;
  });
}
