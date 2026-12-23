import type { ItemData, Rarity } from '../data/types';

export type StandardRarityTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const STANDARD_RARITY_TIERS: readonly StandardRarityTier[] = Object.freeze([
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
]);

export const LEGENDARY_PINNACLE_ITEM_IDS: ReadonlySet<string> = new Set([
  // 12th Boss (Kadim Dengenin Efendisi) exclusive loot & Balance 3/3 armor set
  'balance_core',
  'balance_guardian_trophy',
  'blade_of_balance',
  'crown_of_balance',
  'balance_chestplate',
  'balance_greaves',
  // 3 Expert Mode exclusive Boss accessories (v3.8.0) + 2 Outer Realm Expert Boss accessories (v4.2.1)
  'acc_expert_root_heart',
  'acc_expert_tempest_crest',
  'acc_expert_balance_core',
  'acc_expert_void_iris',
  'acc_expert_solar_crown',
  // v4.2.1 Outer Realm Boss exclusive legendary weapons
  'staff_void_singularity',
  'blade_solar_eclipse',
  // v4.3.0 Deep Abyss Sovereign (15th Boss) legendary weapon & Expert relic
  'greatsword_abyss_rend',
  'acc_expert_abyss_heart',
  // Top pinnacle endgame companion & mount relics
  'pet_ancient_lantern',
  'mount_cloud_glider',
]);

const EPIC_ITEM_IDS: ReadonlySet<string> = new Set([
  // Meteor / Ancient tier ores, ingots, tools, stations & gear
  'meteor_ore',
  'meteor_ingot',
  'meteor_bar',
  'meteor_helmet',
  'meteor_chestplate',
  'meteor_leggings',
  'meteor_blade',
  'meteor_catalyst_staff',
  'starfall_blade',
  'crimson_fang_blade',
  'ancient_forge',
  'ancient_pickaxe',
  'ancient_crystal_staff',
  'grimoire_meteor',
  'grimoire_tempest',
  'boomerang_ember',
  'yoyo_tempest',
  'summon_storm_raven',
  'turret_storm',
  // High Boss (Frost Lord & Storm Titan) pinnacle gear
  'glacier_chestplate',
  'glacier_greaves',
  'permafrost_trinket',
  'frost_lord_scepter',
  'tempest_plate',
  'tempest_helm',
  'tempest_greaves',
  'storm_titan_hammer',
  'lightning_conduit_trinket',
  // Boss seals, event summoners, cores, echo shards & trophies (1..11)
  'root_seal',
  'fire_seal',
  'water_seal',
  'earth_seal',
  'air_seal',
  'frost_seal',
  'storm_seal',
  'ancient_balance_seal',
  'echo_resonator',
  'blood_moon_sigil',
  'invasion_banner',
  'meteor_caller',
  'fire_core',
  'water_core',
  'earth_core',
  'air_core',
  'frost_core',
  'storm_core',
  'echo_shard',
  'root_guardian_trophy',
  'fire_guardian_trophy',
  'water_guardian_trophy',
  'earth_guardian_trophy',
  'air_guardian_trophy',
  'frost_lord_trophy',
  'storm_titan_trophy',
  'echo_fire_trophy',
  'echo_water_trophy',
  'echo_earth_trophy',
  'echo_air_trophy',
  // Endgame combined accessories, dungeon relics, keys, pets, mounts & tomes
  'ancient_temple_key',
  'boss_vault_key',
  'relic_amulet',
  'cobalt_emblem',
  'invasion_emblem',
  'storm_boots',
  'mountaineer_gear',
  'harmony_band',
  'spelunker_charm',
  'skywalker_boots',
  'obsidian_emblem',
  'echo_prism_amulet',
  'echo_banner',
  'pet_crystal_beetle',
  'mount_ember_hound',
  'mount_frost_wolf',
  'ancient_staff_tome',
  'temple_traps_tome',
  'dungeon_relic_tome',
  // v4.2.0 Outer Realms Ores, Bars, Armor Sets, Gear & Signature Drops (16 epic)
  'void_ore',
  'void_bar',
  'solarium_ore',
  'solarium_bar',
  'void_helmet',
  'void_chestplate',
  'void_leggings',
  'solarium_helmet',
  'solarium_chestplate',
  'solarium_leggings',
  'pickaxe_void',
  'staff_astral_rift',
  'sword_solarium_blade',
  'bow_crimson_sun',
  'acc_void_blink_band',
  'acc_solar_aegis',
  // v4.2.1 Outer Realm Boss Seals & Trophies (4 epic)
  'seal_void_eye',
  'seal_crimson_pharaoh',
  'trophy_void_eye',
  'trophy_crimson_pharaoh',
  // v4.3.0 Deep Abyss Core Ore/Bar, 16th Armor Set, Tools, Seal, Trophy & Signature Drops (11 epic)
  'abyss_core_ore',
  'abyss_core_bar',
  'abyss_helmet',
  'abyss_chestplate',
  'abyss_leggings',
  'pickaxe_abyss',
  'scythe_abyss',
  'seal_abyss_sovereign',
  'trophy_abyss_sovereign',
  'acc_abyss_veil',
  'acc_obsidian_core',
  // v4.4.0 Biome Dungeon Outer Realm Keys (2) & Relics (4)
  'key_void_vault',
  'key_solar_tomb',
  'bow_astral_weaver',
  'acc_rift_compass',
  'glaive_sun_phalanx',
  'acc_scarab_crest',
  // v4.5.0 Epic Signature Drops (2) & High-Tier Biome Potions (3)
  'rifle_astral_prism',
  'spear_phalanx_bastion',
  'potion_astral_feather',
  'potion_solar_fury',
  'potion_abyss_sight',
]);

const RARE_ITEM_IDS: ReadonlySet<string> = new Set([
  // 6 Element ores, ingots, crystals, essences & cut gems
  'fire_iron_ore',
  'water_silver_ore',
  'earth_ore',
  'frost_iron_ore',
  'thunder_ore',
  'fire_iron_ingot',
  'water_silver_ingot',
  'frost_iron_ingot',
  'volt_ingot',
  'fire_crystal',
  'coral_crystal',
  'sky_crystal',
  'frost_crystal',
  'lightning_crystal',
  'crystal_shard',
  'blood_shard',
  'shadow_essence',
  'frost_essence',
  'volt_essence',
  'storm_shard',
  'fire_ruby',
  'water_sapphire',
  'earth_emerald',
  'air_topaz',
  'frost_diamond',
  'lightning_citrine',
  // Elemental / Sky / Dungeon stations & special mechanisms
  'elemental_forge',
  'enchanting_table',
  'ancient_waystone',
  'ancient_altar',
  'dart_trap',
  'flame_trap',
  'timer_switch',
  'turret_flame',
  'victory_banner',
  // Elemental pickaxes, sky rod, sky/dungeon/guardian gear & accessories
  'fire_pickaxe',
  'frost_pickaxe',
  'volt_pickaxe',
  'sky_fishing_rod',
  'grappling_hook',
  'starfury_blade',
  'acc_sky_wing_charm',
  'fire_iron_sword',
  'ember_dagger',
  'fire_catalyst_staff',
  'frostbite_blade',
  'glacier_bow',
  'frost_helm',
  'frost_ring',
  'volt_spear',
  'storm_greatsword',
  'thunder_staff',
  'volt_ring',
  'boomerang_frost',
  'yoyo_obsidian',
  'summon_ember_imp',
  'grimoire_frost',
  'grimoire_lightning',
  'tidal_grimoire',
  'fire_ring',
  'vitality_necklace',
  'wind_trinket',
  'masterwork_ring',
  'wind_boots',
  'cloud_bottle',
  'feather_horseshoe',
  'regen_band',
  'mana_band',
  'obsidian_skull',
  'fire_guardian_helm',
  'fire_guardian_chestplate',
  'fire_guardian_greaves',
  'tidal_helm',
  'tidal_chestplate',
  'tidal_greaves',
  'mountain_helm',
  'mountain_chestplate',
  'mountain_greaves',
  'gale_helm',
  'gale_chestplate',
  'gale_greaves',
  'water_spear',
  'tidal_charm',
  'earth_bulwark_shield',
  'storm_bow',
  'gale_ring',
  'elemental_cloak',
  'elemental_hood',
  'elemental_greaves',
  'root_guardian_blade',
  'guardian_heart_charm',
  'ancient_root_fragment',
  'guardian_bark',
  'pet_ember_wisp',
  'pet_frost_sprite',
  'mount_forest_stag',
  // Elemental husbandry & products
  'fire_ram_bell',
  'water_deer_horn',
  'cloud_goat_flute',
  'crystal_beetle_jar',
  'ember_wool',
  'aqua_dew',
  'cloud_fleece',
  'prism_dust',
  // High storage, keys, crates, potions, special fish & boss-prep meals
  'backpack_large',
  'bag_linked_chest',
  'dungeon_key',
  'elixir_of_renewal',
  'arrow_pierce',
  'arrow_lightning',
  'crate_golden',
  'moon_carp',
  'glacier_pike',
  'fish_sky_koi',
  'golden_koi',
  'spicy_fire_stew',
  'frost_sorbet',
  'meal_frost_stew',
  'meal_cave_skewer',
  'meal_sky_feast',
  // v4.1.0 Monster-Specific Rare Signature Drops (9 rare)
  'staff_spore_bloom',
  'acc_harpy_cloak',
  'sword_wind_fang',
  'pickaxe_bone_claw',
  'acc_magma_signet',
  'bow_frostbite',
  'spear_tide_trident',
  'yoyo_static_spark',
  'acc_meteor_heart',
  // v4.3.0 Deep Abyss Tier 1 Ore & Bar (2 rare)
  'shadow_ore',
  'shadow_bar',
  // v4.4.0 Biome Dungeon Mid-Tier Key (1) & Relics (6)
  'key_ash_dungeon',
  'lance_glacier_piercer',
  'acc_frost_mirror',
  'tome_abyssal_surge',
  'acc_pearl_gill',
  'hammer_forge_breaker',
  'acc_ember_anvil',
  // v4.5.0 Rare Signature Drops (3) & Mid-High Biome Potion (1)
  'staff_frost_beam',
  'acc_magma_split_core',
  'dagger_ash_blink',
  'potion_volcanic_ward',
]);

const UNCOMMON_ITEM_IDS: ReadonlySet<string> = new Set([
  // Mid-tier ores, ingots & materials
  'iron_ore',
  'iron_ingot',
  'gold_ore',
  'gold_ingot',
  'sky_ore',
  'sky_bar',
  'spider_silk',
  'goblin_tooth',
  'glowing_mushroom',
  'ember_bloom',
  'herb_seed',
  'fire_pepper_seed',
  'fire_pepper',
  'frost_berry_seed',
  'frost_berry',
  'obsidian',
  'cow_bell',
  // Mid-tier stations & mechanisms
  'alchemy_table',
  'mechanical_workbench',
  'advanced_furnace',
  'advanced_anvil',
  'jewelcrafting_table',
  'tinkerer_workbench',
  'copper_wrench',
  'wire_cutter',
  'mechanical_lamp',
  'mechanical_bridge',
  'spike_trap',
  'turret_arrow',
  'copper_coil',
  'lava_bucket',
  // Iron / Gold / Biome Wood tools & gear
  'iron_pickaxe',
  'gold_pickaxe',
  'iron_axe',
  'iron_fishing_rod',
  'iron_helmet',
  'iron_chestplate',
  'iron_greaves',
  'ash_wood_sword',
  'ash_wood_helmet',
  'ash_wood_armor',
  'ash_wood_greaves',
  'pine_wood_bow',
  'pine_wood_helmet',
  'pine_wood_armor',
  'pine_wood_greaves',
  'palm_wood_spear',
  'palm_wood_helmet',
  'palm_wood_armor',
  'palm_wood_greaves',
  'iron_sword',
  'iron_dagger',
  'iron_spear',
  'iron_greatsword',
  'iron_crossbow',
  'stone_warhammer',
  'yoyo_iron',
  'apprentice_staff',
  'summon_slime_staff',
  'climbing_claws',
  'miner_goggles',
  'magnet_charm',
  'pet_forest_owl',
  'grimoire_fire',
  'grimoire_water',
  'grimoire_earth',
  'grimoire_air',
  // Bags & specialty pouches
  'backpack_small',
  'backpack_medium',
  'bag_ore_pouch',
  'bag_herb_pouch',
  // Mid-tier fish, crates, potions, ammo & meals
  'ocean_perch',
  'cave_catfish',
  'fish_frost_trout',
  'fish_cave_blindfish',
  'crate_wood',
  'water_breathing_potion',
  'fire_resist_potion',
  'arrow_fire',
  'arrow_frost',
  'vegetable_stew',
  'explorer_ration',
  'grilled_fish',
  'meal_grilled_carp',
  'farm_omelette',
  // v4.1.0 Monster-Specific Rare Signature Drops (7 uncommon)
  'helmet_miner_lamp',
  'acc_carapace_shield',
  'acc_echo_bell',
  'acc_gel_boots',
  'acc_wolf_fang',
  'acc_thief_pouch',
  'acc_night_locket',
  // v4.4.0 Biome Dungeon Early-Mid Keys (2) & Forest Vault Relics (2)
  'key_frost_dungeon',
  'key_tide_dungeon',
  'whip_briar_vine',
  'acc_moss_heart',
  // v4.5.0 Uncommon Signature Drops (3) & Biome Potions (2)
  'acc_briar_buckler',
  'bow_crystal_rail',
  'acc_coral_shell',
  'potion_frost_warmth',
  'potion_tide_swift',
]);

const COMMON_ITEM_IDS: ReadonlySet<string> = new Set([
  // Natural terrain & building blocks
  'dirt',
  'stone',
  'deep_stone',
  'lava_rock',
  'cloud_block',
  'sky_stone',
  'volcanic_rock',
  'sand',
  'ocean_stone',
  'ancient_stone',
  'mossy_stone',
  'snow_block',
  'ice_block',
  'storm_stone',
  'clay_block',
  'gravel_block',
  'granite_block',
  'marble_block',
  'slate_block',
  // Bricks, planks, walls, platforms, furniture & basic wiring
  'dungeon_brick',
  'dungeon_wall',
  'clay_brick',
  'marble_brick',
  'granite_brick',
  'sunplate_brick',
  'void_stone',
  'astral_crystal_block',
  'crimson_sandstone',
  'sun_ruin_brick',
  // v4.3.0 Deep Abyss terrain blocks (2 common)
  'abyss_basalt',
  'obsidian_slate',
  'stone_brick',
  'planks',
  'ash_plank',
  'pine_plank',
  'palm_plank',
  'dirt_wall',
  'stone_wall',
  'deep_stone_wall',
  'lava_rock_wall',
  'sky_cloud_wall',
  'volcanic_wall',
  'ocean_stone_wall',
  'ancient_stone_wall',
  'frost_wall',
  'storm_wall',
  'wooden_platform',
  'climbing_rope',
  'torch',
  'wooden_chest',
  'wooden_door',
  'wooden_table',
  'wooden_chair',
  'wooden_bed',
  'display_pedestal',
  'shop_stall',
  'armor_mannequin',
  'weapon_rack',
  'chandelier_iron',
  'bookshelf_ornate',
  'woven_banner',
  'copper_wire',
  'wall_lever',
  'pressure_plate',
  'tree_sapling',
  'ash_sapling',
  'pine_sapling',
  'palm_sapling',
  // Basic crafting stations
  'workbench',
  'furnace',
  'campfire',
  'loom',
  'anvil',
  // Early materials, farming, husbandry & starter fish
  'wood',
  'ash_wood',
  'pine_wood',
  'palm_wood',
  'plant_fiber',
  'healing_herb',
  'glass',
  'fabric',
  'copper_ore',
  'copper_ingot',
  'slime_gel',
  'wolf_pelt',
  'goblin_leather',
  'wheat_seed',
  'carrot_seed',
  'wheat',
  'carrot',
  'egg',
  'milk',
  'chicken_crate',
  'fishing_bait',
  'river_trout',
  'fish_forest_carp',
  // Basic consumables
  'health_potion',
  'mana_potion',
  'baked_bread',
  // Starter tools & weapons
  'wooden_pickaxe',
  'stone_pickaxe',
  'copper_pickaxe',
  'wooden_axe',
  'wooden_hoe',
  'watering_can',
  'wooden_fishing_rod',
  'iron_bucket',
  'water_bucket',
  'wooden_sword',
  'wooden_bow',
  'wooden_shield',
  'boomerang_wood',
  // v4.5.0 Starter Biome Potion (1)
  'potion_forest_sap',
]);

/**
 * Resolves the canonical v4.0.1 5-tier baseRarity for any item in the catalog.
 */
export function resolveCanonicalItemRarity(item: Pick<ItemData, 'id' | 'category' | 'subCategory'>): StandardRarityTier {
  if (LEGENDARY_PINNACLE_ITEM_IDS.has(item.id)) return 'legendary';
  if (EPIC_ITEM_IDS.has(item.id)) return 'epic';
  if (RARE_ITEM_IDS.has(item.id)) return 'rare';
  if (UNCOMMON_ITEM_IDS.has(item.id)) return 'uncommon';
  if (COMMON_ITEM_IDS.has(item.id)) return 'common';

  // Sensible fallback for any future items added after v4.0.1
  if (item.category === 'block' && item.subCategory !== 'mechanism' && item.subCategory !== 'trap') {
    return 'common';
  }
  return 'uncommon';
}

export interface RarityAuditIssue {
  readonly itemId: string;
  readonly itemName: string;
  readonly actual: Rarity;
  readonly expected: StandardRarityTier;
  readonly reason: string;
}

export interface RarityAuditReport {
  readonly totalItems: number;
  readonly counts: Readonly<Record<StandardRarityTier, number>>;
  readonly mythicCount: number;
  readonly issues: readonly RarityAuditIssue[];
  readonly unclassifiedIds: readonly string[];
}

export function isExplicitlyClassifiedItemId(itemId: string): boolean {
  return (
    LEGENDARY_PINNACLE_ITEM_IDS.has(itemId) ||
    EPIC_ITEM_IDS.has(itemId) ||
    RARE_ITEM_IDS.has(itemId) ||
    UNCOMMON_ITEM_IDS.has(itemId) ||
    COMMON_ITEM_IDS.has(itemId)
  );
}

/**
 * Audits all items against the v4.0.1 strict 5-tier rarity rules:
 * - Zero 'mythic' baseRarity drift
 * - Zero non-pinnacle 'legendary' items
 * - All terrain/building blocks & walls are 'common'
 * - 100% of items match their canonical tier
 */
export function auditItemRarityCatalog(items: readonly ItemData[]): RarityAuditReport {
  const counts: Record<StandardRarityTier, number> = {
    common: 0,
    uncommon: 0,
    rare: 0,
    epic: 0,
    legendary: 0,
  };
  let mythicCount = 0;
  const issues: RarityAuditIssue[] = [];
  const unclassifiedIds: string[] = [];

  for (const item of items) {
    if (!isExplicitlyClassifiedItemId(item.id)) {
      unclassifiedIds.push(item.id);
    }

    if (item.baseRarity === 'mythic') {
      mythicCount += 1;
    } else {
      counts[item.baseRarity] += 1;
    }

    const expected = resolveCanonicalItemRarity(item);
    if (item.baseRarity !== expected) {
      issues.push({
        itemId: item.id,
        itemName: item.name,
        actual: item.baseRarity,
        expected,
        reason: `Expected '${expected}' per v4.0.1 5-tier standard, found '${item.baseRarity}'`,
      });
    }
  }

  return Object.freeze({
    totalItems: items.length,
    counts: Object.freeze(counts),
    mythicCount,
    issues: Object.freeze(issues),
    unclassifiedIds: Object.freeze(unclassifiedIds),
  });
}
