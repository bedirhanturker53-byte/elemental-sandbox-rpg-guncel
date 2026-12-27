import type Phaser from 'phaser';
import type { EntityAnimBehavior } from '../game/animationLogic';
import {
  HERO_SPRITE_HEIGHT,
  HERO_SPRITE_WIDTH,
  type HeroVisualLoadout,
} from '../game/entities/armorVisualLogic';
import { renderHeroPaperDoll, renderHeroPoseToCanvas } from './heroSpriteRenderer';
import {
  isSculptedNpcSpriteKey,
  NPC_SPRITE_HEIGHT,
  NPC_SPRITE_WIDTH,
  renderNpcPoseToCanvas,
} from './npcSpriteRenderer';
import {
  drawStationWorldSprite,
  STATION_WORLD_ATLAS_HEIGHT,
  STATION_WORLD_ATLAS_WIDTH,
  STATION_WORLD_SPECS,
} from './stationSpriteRenderer';
import {
  bakeCreatureBaseTexture,
  ensureAnimalSculptedFrames,
  ensureBossSculptedFrames,
  ensureEnemySculptedFrames,
  getCreatureIconDataUrl,
} from './creatureSpriteRenderer';
import {
  buildOrganicLeafPixelGrid,
  getLeafFrameKey,
  getTrunkBranchFrameKey,
  LEAF_BIOME_PALETTES,
  LEAF_BIOME_VARIANTS,
  LEAF_TRUNK_JUNCTION_SHADOW_FRAME_KEY,
  LEAF_TRUNK_JUNCTION_SHADOW_PALETTE,
  LEAF_TRUNK_JUNCTION_SHADOW_ROWS,
  LEAF_VARIATION_COUNT,
  TRUNK_BRANCH_PALETTES,
  TRUNK_BRANCH_TRANSITION_ROWS,
  TRUNK_CANOPY_SHADOW_FRAME_KEY,
  TRUNK_CANOPY_SHADOW_PALETTE,
  TRUNK_CANOPY_SHADOW_ROWS,
} from './treeVisualLogic';

const DEFAULT_UNARMORED_HERO_LOADOUT: HeroVisualLoadout = Object.freeze({
  helmetItemId: null,
  chestItemId: null,
  legsItemId: null,
  hideHelmet: false,
});

export const PROCEDURAL_TEXTURE_KEYS = {
  PLAYER_IDLE: 'player_idle',
  PLAYER_IDLE_2: 'player_idle_2',
  PLAYER_WALK_1: 'player_walk_1',
  PLAYER_WALK_2: 'player_walk_2',
  PLAYER_WALK_3: 'player_walk_3',
  PLAYER_WALK_4: 'player_walk_4',
  PLAYER_JUMP: 'player_jump',
  PLAYER_FALL: 'player_fall',
  PLAYER_ATTACK_1: 'player_attack_1',
  PLAYER_ATTACK_2: 'player_attack_2',
  PLAYER_CLIMB_1: 'player_climb_1',
  PLAYER_CLIMB_2: 'player_climb_2',
  PLAYER_SWIM_1: 'player_swim_1',
  PLAYER_SWIM_2: 'player_swim_2',
  PLAYER_HURT: 'player_hurt',
  PLAYER_MOUNT_SIT: 'player_mount_sit',
  TILE_GRASS: 'tile_grass',
  TILE_DIRT: 'tile_dirt',
  TILE_STONE: 'tile_stone',
  TILE_DEEP_STONE: 'tile_deep_stone',
  TILE_LAVA_ROCK: 'tile_lava_rock',
  TILE_CLOUD_BLOCK: 'tile_cloud_block',
  TILE_SKY_STONE: 'tile_sky_stone',
  TILE_COPPER_ORE: 'tile_copper_ore',
  TILE_IRON_ORE: 'tile_iron_ore',
  TILE_LAVA: 'tile_lava',
  TILE_WATER: 'tile_water',
  TILE_BEDROCK: 'tile_bedrock',
  TILE_VOLCANIC_ROCK: 'tile_volcanic_rock',
  TILE_FIRE_IRON_ORE: 'tile_fire_iron_ore',
  TILE_FIRE_CRYSTAL: 'tile_fire_crystal',
  TILE_SAND: 'tile_sand',
  TILE_OCEAN_STONE: 'tile_ocean_stone',
  TILE_WATER_SILVER_ORE: 'tile_water_silver_ore',
  TILE_CORAL_CRYSTAL: 'tile_coral_crystal',
  TILE_ANCIENT_STONE: 'tile_ancient_stone',
  TILE_EARTH_ORE: 'tile_earth_ore',
  TILE_MOSSY_STONE: 'tile_mossy_stone',
  TILE_SKY_CRYSTAL: 'tile_sky_crystal',
  TILE_TORCH: 'tile_torch',
  TILE_WOODEN_CHEST: 'tile_wooden_chest',
  TILE_WORKBENCH: 'tile_workbench',
  TILE_FURNACE: 'tile_furnace',
  TILE_ADVANCED_FURNACE: 'tile_advanced_furnace',
  TILE_ANVIL: 'tile_anvil',
  TILE_ELEMENTAL_FORGE: 'tile_elemental_forge',
  TILE_ALCHEMY_TABLE: 'tile_alchemy_table',
  TILE_LOOM: 'tile_loom',
  TILE_ANCIENT_ALTAR: 'tile_ancient_altar',
  TILE_ROOT_GUARDIAN_TROPHY: 'tile_root_guardian_trophy',
  TILE_ADVANCED_ANVIL: 'tile_advanced_anvil',
  TILE_FIRE_GUARDIAN_TROPHY: 'tile_fire_guardian_trophy',
  TILE_WATER_GUARDIAN_TROPHY: 'tile_water_guardian_trophy',
  TILE_EARTH_GUARDIAN_TROPHY: 'tile_earth_guardian_trophy',
  TILE_AIR_GUARDIAN_TROPHY: 'tile_air_guardian_trophy',
  TILE_BALANCE_GUARDIAN_TROPHY: 'tile_balance_guardian_trophy',
  TILE_ANCIENT_WAYSTONE: 'tile_ancient_waystone',
  TILE_DUNGEON_BRICK: 'tile_dungeon_brick',
  TILE_TEMPLE_PILLAR: 'tile_temple_pillar',
  TILE_SPIKE_TRAP: 'tile_spike_trap',
  TILE_DART_TRAP: 'tile_dart_trap',
  TILE_FLAME_TRAP: 'tile_flame_trap',
  TILE_PUZZLE_RUNE: 'tile_puzzle_rune',
  TILE_DUNGEON_CHEST: 'tile_dungeon_chest',
  TILE_WOODEN_DOOR_CLOSED: 'tile_wooden_door_closed',
  TILE_WOODEN_DOOR_OPEN: 'tile_wooden_door_open',
  TILE_WOODEN_TABLE: 'tile_wooden_table',
  TILE_WOODEN_CHAIR: 'tile_wooden_chair',
  TILE_METEOR_ORE: 'tile_meteor_ore',
  TILE_TILLED_SOIL: 'tile_tilled_soil',
  TILE_CAMPFIRE: 'tile_campfire',
  TILE_WOODEN_BED: 'tile_wooden_bed',
  TILE_ECHO_FIRE_TROPHY: 'tile_echo_fire_trophy',
  TILE_ECHO_WATER_TROPHY: 'tile_echo_water_trophy',
  TILE_ECHO_EARTH_TROPHY: 'tile_echo_earth_trophy',
  TILE_ECHO_AIR_TROPHY: 'tile_echo_air_trophy',
  TILE_DISPLAY_PEDESTAL: 'tile_display_pedestal',
  TILE_TREE_TRUNK: 'tile_tree_trunk',
  TILE_TREE_LEAVES: 'tile_tree_leaves',
  TILE_TREE_SAPLING: 'tile_tree_sapling',
  TILE_WILD_BUSH: 'tile_wild_bush',
  WALL_DIRT: 'wall_dirt',
  WALL_STONE: 'wall_stone',
  WALL_DEEP_STONE: 'wall_deep_stone',
  WALL_LAVA_ROCK: 'wall_lava_rock',
  WALL_SKY_CLOUD: 'wall_sky_cloud',
  WALL_VOLCANIC: 'wall_volcanic',
  WALL_OCEAN_STONE: 'wall_ocean_stone',
  WALL_ANCIENT_STONE: 'wall_ancient_stone',
  WALL_DUNGEON: 'wall_dungeon',
  ITEM_WOODEN_PICKAXE: 'item_wooden_pickaxe',
  ITEM_IRON_HELMET: 'item_iron_helmet',
  ITEM_IRON_CHESTPLATE: 'item_iron_chestplate',
  ITEM_IRON_GREAVES: 'item_iron_greaves',
  ITEM_FIRE_RING: 'item_fire_ring',
  ITEM_VITALITY_NECKLACE: 'item_vitality_necklace',
  ITEM_WIND_TRINKET: 'item_wind_trinket',
  ITEM_WOOD: 'item_wood',
  ITEM_PLANT_FIBER: 'item_plant_fiber',
  ITEM_HEALING_HERB: 'item_healing_herb',
  ITEM_PLANKS: 'item_planks',
  ITEM_STONE_BRICK: 'item_stone_brick',
  ITEM_GLASS: 'item_glass',
  ITEM_COPPER_INGOT: 'item_copper_ingot',
  ITEM_IRON_INGOT: 'item_iron_ingot',
  ITEM_FIRE_IRON_INGOT: 'item_fire_iron_ingot',
  ITEM_FABRIC: 'item_fabric',
  ITEM_WOODEN_SWORD: 'item_wooden_sword',
  ITEM_IRON_PICKAXE: 'item_iron_pickaxe',
  ITEM_IRON_SWORD: 'item_iron_sword',
  ITEM_FIRE_IRON_SWORD: 'item_fire_iron_sword',
  ITEM_ANCIENT_CRYSTAL_STAFF: 'item_ancient_crystal_staff',
  ITEM_HEALTH_POTION: 'item_health_potion',
  ITEM_MANA_POTION: 'item_mana_potion',
  ITEM_FIRE_RESIST_POTION: 'item_fire_resist_potion',
  ITEM_WOVEN_BANNER: 'item_woven_banner',
  ITEM_IRON_SPEAR: 'item_iron_spear',
  ITEM_WOODEN_BOW: 'item_wooden_bow',
  ITEM_APPRENTICE_STAFF: 'item_apprentice_staff',
  ITEM_WOODEN_SHIELD: 'item_wooden_shield',
  PROJ_ARROW: 'proj_arrow',
  PROJ_CHARGED_ARROW: 'proj_charged_arrow',
  PROJ_STAFF_BOLT: 'proj_staff_bolt',
  PROJ_STAFF_ORB: 'proj_staff_orb',
  PROJ_FIREBALL: 'proj_fireball',
  PROJ_WIND_BLADE: 'proj_wind_blade',
  SPELL_FIREBALL: 'spell_fireball',
  SPELL_WATER_SHIELD: 'spell_water_shield',
  SPELL_STONE_SPIKES: 'spell_stone_spikes',
  SPELL_WIND_BLADE: 'spell_wind_blade',
  STATUS_BURNING: 'status_burning',
  STATUS_WET: 'status_wet',
  STATUS_STUNNED: 'status_stunned',
  STATUS_KNOCKBACK: 'status_knockback',
  STATUS_SLOW: 'status_slow',
  STATUS_POISONED: 'status_poisoned',
  STATUS_SHIELDED: 'status_shielded',
  ITEM_SLIME_GEL: 'item_slime_gel',
  ITEM_WOLF_PELT: 'item_wolf_pelt',
  ITEM_GOBLIN_LEATHER: 'item_goblin_leather',
  ITEM_GOBLIN_TOOTH: 'item_goblin_tooth',
  ITEM_SPIDER_SILK: 'item_spider_silk',
  ITEM_SHADOW_ESSENCE: 'item_shadow_essence',
  ITEM_STORM_SHARD: 'item_storm_shard',
  PROJ_WATER_BOLT: 'proj_water_bolt',
  PROJ_MAGMA_BOLT: 'proj_magma_bolt',
  PROJ_STORM_BOLT: 'proj_storm_bolt',
  ENEMY_FOREST_SLIME: 'enemy_forest_slime',
  ENEMY_WOLF: 'enemy_wolf',
  ENEMY_GOBLIN: 'enemy_goblin',
  ENEMY_CAVE_SPIDER: 'enemy_cave_spider',
  ENEMY_FIRE_SLIME: 'enemy_fire_slime',
  ENEMY_WATER_ELEMENTAL: 'enemy_water_elemental',
  ENEMY_ROCK_GOLEM: 'enemy_rock_golem',
  ENEMY_WIND_FAIRY: 'enemy_wind_fairy',
  ENEMY_SHADOW_WOLF: 'enemy_shadow_wolf',
  ENEMY_NIGHT_BAT: 'enemy_night_bat',
  ENEMY_DARK_SKELETON: 'enemy_dark_skeleton',
  ENEMY_MAGMA_GOLEM: 'enemy_magma_golem',
  ENEMY_STORM_CREATURE: 'enemy_storm_creature',
  ENTITY_TRAINING_DUMMY: 'entity_training_dummy',
  ITEM_ROOT_SEAL: 'item_root_seal',
  ITEM_ANCIENT_ROOT_FRAGMENT: 'item_ancient_root_fragment',
  ITEM_GUARDIAN_BARK: 'item_guardian_bark',
  ITEM_GUARDIAN_HEART_CHARM: 'item_guardian_heart_charm',
  ITEM_ROOT_GUARDIAN_BLADE: 'item_root_guardian_blade',
  BOSS_ANCIENT_ROOT_GUARDIAN: 'boss_ancient_root_guardian',
  PROJ_BOULDER: 'proj_boulder',
  ITEM_FIRE_SEAL: 'item_fire_seal',
  ITEM_WATER_SEAL: 'item_water_seal',
  ITEM_EARTH_SEAL: 'item_earth_seal',
  ITEM_AIR_SEAL: 'item_air_seal',
  ITEM_FIRE_CORE: 'item_fire_core',
  ITEM_WATER_CORE: 'item_water_core',
  ITEM_EARTH_CORE: 'item_earth_core',
  ITEM_AIR_CORE: 'item_air_core',
  ITEM_WATER_SILVER_INGOT: 'item_water_silver_ingot',
  ITEM_FIRE_GUARDIAN_HELM: 'item_fire_guardian_helm',
  ITEM_WATER_SPEAR: 'item_water_spear',
  ITEM_TIDAL_CHARM: 'item_tidal_charm',
  ITEM_EARTH_BULWARK_SHIELD: 'item_earth_bulwark_shield',
  ITEM_MOUNTAIN_CHESTPLATE: 'item_mountain_chestplate',
  ITEM_STORM_BOW: 'item_storm_bow',
  ITEM_GALE_RING: 'item_gale_ring',
  ITEM_ANCIENT_BALANCE_SEAL: 'item_ancient_balance_seal',
  BOSS_FIRE_GUARDIAN: 'boss_fire_guardian',
  BOSS_WATER_GUARDIAN: 'boss_water_guardian',
  BOSS_EARTH_GUARDIAN: 'boss_earth_guardian',
  BOSS_AIR_GUARDIAN: 'boss_air_guardian',
  ITEM_BALANCE_CORE: 'item_balance_core',
  ITEM_BLADE_OF_BALANCE: 'item_blade_of_balance',
  ITEM_CROWN_OF_BALANCE: 'item_crown_of_balance',
  ITEM_DUNGEON_KEY: 'item_dungeon_key',
  ITEM_RELIC_AMULET: 'item_relic_amulet',
  ITEM_ANCIENT_STAFF_TOME: 'item_ancient_staff_tome',
  ITEM_TEMPLE_TRAPS_TOME: 'item_temple_traps_tome',
  ITEM_DUNGEON_RELIC_TOME: 'item_dungeon_relic_tome',
  ITEM_MASTERWORK_RING: 'item_masterwork_ring',
  NPC_GUIDE: 'npc_guide',
  NPC_MERCHANT: 'npc_merchant',
  NPC_BLACKSMITH: 'npc_blacksmith',
  ITEM_METEOR_ORE: 'item_meteor_ore',
  ITEM_METEOR_INGOT: 'item_meteor_ingot',
  ITEM_STARFALL_BLADE: 'item_starfall_blade',
  NPC_TRAVELING_MERCHANT: 'npc_traveling_merchant',
  ITEM_WOODEN_HOE: 'item_wooden_hoe',
  ITEM_WATERING_CAN: 'item_watering_can',
  ITEM_WHEAT_SEED: 'item_wheat_seed',
  ITEM_CARROT_SEED: 'item_carrot_seed',
  ITEM_HERB_SEED: 'item_herb_seed',
  ITEM_FIRE_PEPPER_SEED: 'item_fire_pepper_seed',
  ITEM_WHEAT: 'item_wheat',
  ITEM_CARROT: 'item_carrot',
  ITEM_FIRE_PEPPER: 'item_fire_pepper',
  ITEM_BAKED_BREAD: 'item_baked_bread',
  ITEM_VEGETABLE_STEW: 'item_vegetable_stew',
  ITEM_SPICY_FIRE_STEW: 'item_spicy_fire_stew',
  ITEM_EXPLORER_RATION: 'item_explorer_ration',
  ANIMAL_CHICKEN: 'animal_chicken',
  ANIMAL_COW: 'animal_cow',
  ITEM_CHICKEN_CRATE: 'item_chicken_crate',
  ITEM_COW_BELL: 'item_cow_bell',
  ITEM_EGG: 'item_egg',
  ITEM_MILK: 'item_milk',
  ITEM_BASIC_FISHING_ROD: 'item_basic_fishing_rod',
  ITEM_ADVANCED_FISHING_ROD: 'item_advanced_fishing_rod',
  ITEM_FISHING_BAIT: 'item_fishing_bait',
  ITEM_RIVER_TROUT: 'item_river_trout',
  ITEM_OCEAN_PERCH: 'item_ocean_perch',
  ITEM_CAVE_CATFISH: 'item_cave_catfish',
  ITEM_MOON_CARP: 'item_moon_carp',
  ITEM_GOLDEN_KOI: 'item_golden_koi',
  ITEM_GRILLED_FISH: 'item_grilled_fish',
  ITEM_FARM_OMELETTE: 'item_farm_omelette',
  ITEM_ECHO_RESONATOR: 'item_echo_resonator',
  ITEM_ECHO_SHARD: 'item_echo_shard',
  ITEM_ECHO_PRISM_AMULET: 'item_echo_prism_amulet',
  ITEM_ECHO_BANNER: 'item_echo_banner',
  ITEM_WOODEN_AXE: 'item_wooden_axe',
  ITEM_IRON_AXE: 'item_iron_axe',
  TILE_WOODEN_PLATFORM: 'tile_wooden_platform',
  TILE_CLIMBING_ROPE: 'tile_climbing_rope',
  ITEM_GRAPPLING_HOOK: 'item_grappling_hook',
  SPELL_FLAME_WAVE: 'spell_flame_wave',
  SPELL_LAVA_BURST: 'spell_lava_burst',
  SPELL_FIRE_RING_SPELL: 'spell_fire_ring_spell',
  SPELL_WATER_BOLT: 'spell_water_bolt',
  SPELL_WATER_WAVE: 'spell_water_wave',
  SPELL_WHIRLPOOL_SPELL: 'spell_whirlpool_spell',
  SPELL_STONE_BOLT: 'spell_stone_bolt',
  SPELL_ROCK_WALL: 'spell_rock_wall',
  SPELL_EARTH_SHIELD: 'spell_earth_shield',
  SPELL_AIR_LEAP: 'spell_air_leap',
  SPELL_WIND_BURST: 'spell_wind_burst',
  SPELL_TORNADO_SPELL: 'spell_tornado_spell',
  ITEM_IRON_DAGGER: 'item_iron_dagger',
  ITEM_EMBER_DAGGER: 'item_ember_dagger',
  ITEM_IRON_GREATSWORD: 'item_iron_greatsword',
  ITEM_STONE_WARHAMMER: 'item_stone_warhammer',
  ITEM_IRON_CROSSBOW: 'item_iron_crossbow',
  ITEM_TIDAL_GRIMOIRE: 'item_tidal_grimoire',
  // v1.4.0 Obsidian, Enchanting Table, Buckets, Potion & 4 New NPCs
  TILE_OBSIDIAN: 'tile_obsidian',
  TILE_ENCHANTING_TABLE: 'tile_enchanting_table',
  ITEM_OBSIDIAN: 'item_obsidian',
  ITEM_IRON_BUCKET: 'item_iron_bucket',
  ITEM_WATER_BUCKET: 'item_water_bucket',
  ITEM_LAVA_BUCKET: 'item_lava_bucket',
  ITEM_WATER_BREATHING_POTION: 'item_water_breathing_potion',
  NPC_ALCHEMIST: 'npc_alchemist',
  NPC_MAGE: 'npc_mage',
  NPC_GUARD: 'npc_guard',
  NPC_FISHERMAN: 'npc_fisherman',
  // v1.5.0 Player Shop Stall, 4 Fantasy Animals, Summons, Products, Cloak & Elixir
  TILE_SHOP_STALL: 'tile_shop_stall',
  ANIMAL_FIRE_RAM: 'animal_fire_ram',
  ANIMAL_WATER_DEER: 'animal_water_deer',
  ANIMAL_CLOUD_GOAT: 'animal_cloud_goat',
  ANIMAL_CRYSTAL_BEETLE: 'animal_crystal_beetle',
  ITEM_FIRE_RAM_BELL: 'item_fire_ram_bell',
  ITEM_WATER_DEER_HORN: 'item_water_deer_horn',
  ITEM_CLOUD_GOAT_FLUTE: 'item_cloud_goat_flute',
  ITEM_CRYSTAL_BEETLE_JAR: 'item_crystal_beetle_jar',
  ITEM_EMBER_WOOL: 'item_ember_wool',
  ITEM_AQUA_DEW: 'item_aqua_dew',
  ITEM_CLOUD_FLEECE: 'item_cloud_fleece',
  ITEM_PRISM_DUST: 'item_prism_dust',
  ITEM_ELEMENTAL_CLOAK: 'item_elemental_cloak',
  ITEM_ELIXIR_OF_RENEWAL: 'item_elixir_of_renewal',
  // v1.6.0 5th Element: Frost (Buz)
  TILE_SNOW_BLOCK: 'tile_snow_block',
  TILE_ICE_BLOCK: 'tile_ice_block',
  TILE_FROST_IRON_ORE: 'tile_frost_iron_ore',
  TILE_FROST_CRYSTAL: 'tile_frost_crystal',
  WALL_FROST: 'wall_frost',
  ITEM_FROST_IRON_INGOT: 'item_frost_iron_ingot',
  ITEM_FROST_BERRY_SEED: 'item_frost_berry_seed',
  ITEM_FROST_BERRY: 'item_frost_berry',
  ITEM_FROST_SORBET: 'item_frost_sorbet',
  ITEM_GLACIER_PIKE: 'item_glacier_pike',
  ITEM_FROSTBITE_BLADE: 'item_frostbite_blade',
  ITEM_GLACIER_BOW: 'item_glacier_bow',
  ITEM_FROST_HELM: 'item_frost_helm',
  ITEM_FROST_RING: 'item_frost_ring',
  SPELL_ICE_SHARD: 'spell_ice_shard',
  SPELL_FROST_NOVA: 'spell_frost_nova',
  SPELL_GLACIER_LANCE: 'spell_glacier_lance',
  SPELL_BLIZZARD_AURA: 'spell_blizzard_aura',
  STATUS_CHILLED: 'status_chilled',
  STATUS_FROZEN: 'status_frozen',
  PROJ_ICE_SHARD: 'proj_ice_shard',
  PROJ_GLACIER_LANCE: 'proj_glacier_lance',
  // v1.6.1 Frost Enemies, Trophy, Items & Frost Lord Boss
  ENEMY_FROST_SLIME: 'enemy_frost_slime',
  ENEMY_FROST_WOLF: 'enemy_frost_wolf',
  ENEMY_ICE_WRAITH: 'enemy_ice_wraith',
  ENEMY_GLACIER_SENTINEL: 'enemy_glacier_sentinel',
  TILE_FROST_LORD_TROPHY: 'tile_frost_lord_trophy',
  ITEM_FROST_ESSENCE: 'item_frost_essence',
  ITEM_FROST_SEAL: 'item_frost_seal',
  ITEM_FROST_CORE: 'item_frost_core',
  ITEM_FROST_LORD_SCEPTER: 'item_frost_lord_scepter',
  ITEM_GLACIER_CHESTPLATE: 'item_glacier_chestplate',
  ITEM_PERMAFROST_TRINKET: 'item_permafrost_trinket',
  BOSS_FROST_LORD: 'boss_frost_lord',
  AUTOTILE_EDGE_TOP: 'autotile_edge_top',
  AUTOTILE_EDGE_RIGHT: 'autotile_edge_right',
  AUTOTILE_EDGE_BOTTOM: 'autotile_edge_bottom',
  AUTOTILE_EDGE_LEFT: 'autotile_edge_left',
  AUTOTILE_CORNER_TL: 'autotile_corner_tl',
  AUTOTILE_CORNER_TR: 'autotile_corner_tr',
  AUTOTILE_CORNER_BL: 'autotile_corner_bl',
  AUTOTILE_CORNER_BR: 'autotile_corner_br',
  AUTOTILE_INNER_AO: 'autotile_inner_ao',
  BOSS_LORD_OF_ANCIENT_BALANCE: 'boss_lord_of_ancient_balance',
  BOSS_ECHO_FIRE_GUARDIAN: 'boss_echo_fire_guardian',
  BOSS_ECHO_WATER_GUARDIAN: 'boss_echo_water_guardian',
  BOSS_ECHO_EARTH_GUARDIAN: 'boss_echo_earth_guardian',
  BOSS_ECHO_AIR_GUARDIAN: 'boss_echo_air_guardian',
  WORLD_TILE_ATLAS: 'world_tile_atlas',
  STATION_WORLD_ATLAS: 'station_world_atlas',
  BG_SKY: 'bg_sky',
  BG_STARS: 'bg_stars',
  BG_CLOUDS: 'bg_clouds',
  BG_MOUNTAINS: 'bg_mountains',
  BG_HILLS: 'bg_hills',
  // v1.7.0 6-Biome Parallax Far & Mid Silhouette Layers
  BG_FOREST_FAR: 'bg_forest_far',
  BG_FOREST_MID: 'bg_forest_mid',
  BG_VOLCANIC_FAR: 'bg_volcanic_far',
  BG_VOLCANIC_MID: 'bg_volcanic_mid',
  BG_COAST_FAR: 'bg_coast_far',
  BG_COAST_MID: 'bg_coast_mid',
  BG_HIGHLANDS_FAR: 'bg_highlands_far',
  BG_HIGHLANDS_MID: 'bg_highlands_mid',
  BG_SKY_FAR: 'bg_sky_far',
  BG_SKY_MID: 'bg_sky_mid',
  BG_FROST_FAR: 'bg_frost_far',
  BG_FROST_MID: 'bg_frost_mid',
  // v1.8.0 6th Element: Lightning (Yıldırım) & Storm Peaks Parallax
  TILE_STORM_STONE: 'tile_storm_stone',
  TILE_THUNDER_ORE: 'tile_thunder_ore',
  TILE_LIGHTNING_CRYSTAL: 'tile_lightning_crystal',
  TILE_COPPER_COIL: 'tile_copper_coil',
  WALL_STORM: 'wall_storm',
  ITEM_VOLT_INGOT: 'item_volt_ingot',
  ITEM_VOLT_SPEAR: 'item_volt_spear',
  ITEM_STORM_GREATSWORD: 'item_storm_greatsword',
  ITEM_THUNDER_STAFF: 'item_thunder_staff',
  ITEM_VOLT_RING: 'item_volt_ring',
  SPELL_SPARK_BOLT: 'spell_spark_bolt',
  SPELL_CHAIN_LIGHTNING: 'spell_chain_lightning',
  SPELL_THUNDER_STRIKE: 'spell_thunder_strike',
  SPELL_STATIC_FIELD: 'spell_static_field',
  STATUS_SHOCKED: 'status_shocked',
  PROJ_SPARK_BOLT: 'proj_spark_bolt',
  BG_STORM_FAR: 'bg_storm_far',
  BG_STORM_MID: 'bg_storm_mid',
  // v1.8.1 Lightning Enemies, Mini-Boss, Trophy, Boss Items & Storm Titan Boss
  ENEMY_SPARK_SLIME: 'enemy_spark_slime',
  ENEMY_STORM_HAWK: 'enemy_storm_hawk',
  ENEMY_VOLT_SENTINEL: 'enemy_volt_sentinel',
  ENEMY_TEMPEST_COLOSSUS: 'enemy_tempest_colossus',
  TILE_STORM_TITAN_TROPHY: 'tile_storm_titan_trophy',
  ITEM_VOLT_ESSENCE: 'item_volt_essence',
  ITEM_STORM_SEAL: 'item_storm_seal',
  ITEM_STORM_CORE: 'item_storm_core',
  ITEM_STORM_TITAN_HAMMER: 'item_storm_titan_hammer',
  ITEM_TEMPEST_PLATE: 'item_tempest_plate',
  ITEM_LIGHTNING_CONDUIT_TRINKET: 'item_lightning_conduit_trinket',
  BOSS_STORM_TITAN: 'boss_storm_titan',
  // v1.9.0 Mechanical Workbench, Circuits, Switches & Wiring Tools
  TILE_MECHANICAL_WORKBENCH: 'tile_mechanical_workbench',
  TILE_WALL_LEVER_OFF: 'tile_wall_lever_off',
  TILE_WALL_LEVER_ON: 'tile_wall_lever_on',
  TILE_PRESSURE_PLATE: 'tile_pressure_plate',
  TILE_TIMER_SWITCH: 'tile_timer_switch',
  TILE_MECHANICAL_LAMP_OFF: 'tile_mechanical_lamp_off',
  TILE_MECHANICAL_LAMP_ON: 'tile_mechanical_lamp_on',
  TILE_MECHANICAL_BRIDGE_SOLID: 'tile_mechanical_bridge_solid',
  TILE_MECHANICAL_BRIDGE_OPEN: 'tile_mechanical_bridge_open',
  ITEM_COPPER_WRENCH: 'item_copper_wrench',
  ITEM_WIRE_CUTTER: 'item_wire_cutter',
  ITEM_COPPER_WIRE: 'item_copper_wire',
  // v2.0.0 Jewelcrafting Table, Ancient Forge & 6 Cut Elemental Gems
  TILE_JEWELCRAFTING_TABLE: 'tile_jewelcrafting_table',
  TILE_ANCIENT_FORGE: 'tile_ancient_forge',
  ITEM_FIRE_RUBY: 'item_fire_ruby',
  ITEM_WATER_SAPPHIRE: 'item_water_sapphire',
  ITEM_EARTH_EMERALD: 'item_earth_emerald',
  ITEM_AIR_TOPAZ: 'item_air_topaz',
  ITEM_FROST_DIAMOND: 'item_frost_diamond',
  ITEM_LIGHTNING_CITRINE: 'item_lightning_citrine',
  // v2.1.0 Multi-Floor Puzzle & Ambush Dungeon Tiles
  TILE_CRACKED_DUNGEON_BRICK: 'tile_cracked_dungeon_brick',
  TILE_DUNGEON_SPIKES: 'tile_dungeon_spikes',
  TILE_ELEMENT_RUNE_SEAL: 'tile_element_rune_seal',
  TILE_DUNGEON_VAULT_GATE_CLOSED: 'tile_dungeon_vault_gate_closed',
  TILE_DUNGEON_VAULT_GATE_OPEN: 'tile_dungeon_vault_gate_open',
  // v2.5.0 Rich Biome Surface Flora, Trees, Cave Decor & Underground Enemies
  TILE_WILD_FLOWER_RED: 'tile_wild_flower_red',
  TILE_WILD_FLOWER_BLUE: 'tile_wild_flower_blue',
  TILE_TALL_GRASS: 'tile_tall_grass',
  TILE_FOREST_MUSHROOM: 'tile_forest_mushroom',
  TILE_MOSSY_ROCK: 'tile_mossy_rock',
  TILE_ASH_TREE_TRUNK: 'tile_ash_tree_trunk',
  TILE_ASH_TREE_LEAVES: 'tile_ash_tree_leaves',
  TILE_EMBER_BLOOM: 'tile_ember_bloom',
  TILE_VOLCANIC_SPIRE: 'tile_volcanic_spire',
  TILE_PINE_TREE_TRUNK: 'tile_pine_tree_trunk',
  TILE_PINE_TREE_LEAVES: 'tile_pine_tree_leaves',
  TILE_ICE_SPIRE: 'tile_ice_spire',
  TILE_FROST_SHRUB: 'tile_frost_shrub',
  TILE_PALM_TREE_TRUNK: 'tile_palm_tree_trunk',
  TILE_PALM_TREE_LEAVES: 'tile_palm_tree_leaves',
  TILE_COASTAL_REEDS: 'tile_coastal_reeds',
  TILE_COBWEB: 'tile_cobweb',
  TILE_STALACTITE: 'tile_stalactite',
  TILE_STALAGMITE: 'tile_stalagmite',
  TILE_GLOWING_MUSHROOM: 'tile_glowing_mushroom',
  ITEM_CRYSTAL_SHARD: 'item_crystal_shard',
  ENEMY_CAVE_BAT: 'enemy_cave_bat',
  ENEMY_CAVERN_SPIDER: 'enemy_cavern_spider',
  ENEMY_CRYSTAL_GOLEM: 'enemy_crystal_golem',
  // v2.6.0 Biome Woods, Saplings, Planks, Gold Ore, Pickaxe Tiers & Mystery Dungeon Gates/Keys
  TILE_ASH_SAPLING: 'tile_ash_sapling',
  TILE_PINE_SAPLING: 'tile_pine_sapling',
  TILE_PALM_SAPLING: 'tile_palm_sapling',
  TILE_ASH_PLANK: 'tile_ash_plank',
  TILE_PINE_PLANK: 'tile_pine_plank',
  TILE_PALM_PLANK: 'tile_palm_plank',
  TILE_GOLD_ORE: 'tile_gold_ore',
  TILE_LOCKED_TEMPLE_DOOR_CLOSED: 'tile_locked_temple_door_closed',
  TILE_LOCKED_TEMPLE_DOOR_OPEN: 'tile_locked_temple_door_open',
  TILE_LOCKED_BOSS_CHEST: 'tile_locked_boss_chest',
  ITEM_ASH_WOOD: 'item_ash_wood',
  ITEM_PINE_WOOD: 'item_pine_wood',
  ITEM_PALM_WOOD: 'item_palm_wood',
  ITEM_ASH_WOOD_SWORD: 'item_ash_wood_sword',
  ITEM_ASH_WOOD_ARMOR: 'item_ash_wood_armor',
  ITEM_PINE_WOOD_BOW: 'item_pine_wood_bow',
  ITEM_PINE_WOOD_ARMOR: 'item_pine_wood_armor',
  ITEM_PALM_WOOD_SPEAR: 'item_palm_wood_spear',
  ITEM_PALM_WOOD_ARMOR: 'item_palm_wood_armor',
  ITEM_GOLD_INGOT: 'item_gold_ingot',
  ITEM_STONE_PICKAXE: 'item_stone_pickaxe',
  ITEM_COPPER_PICKAXE: 'item_copper_pickaxe',
  ITEM_GOLD_PICKAXE: 'item_gold_pickaxe',
  ITEM_FIRE_PICKAXE: 'item_fire_pickaxe',
  ITEM_FROST_PICKAXE: 'item_frost_pickaxe',
  ITEM_VOLT_PICKAXE: 'item_volt_pickaxe',
  ITEM_ANCIENT_PICKAXE: 'item_ancient_pickaxe',
  ITEM_ANCIENT_TEMPLE_KEY: 'item_ancient_temple_key',
  ITEM_BOSS_VAULT_KEY: 'item_boss_vault_key',
  // v2.7.0 Tinkerer's Workshop & 16 Terraria-Style Accessories
  TILE_TINKERER_WORKBENCH: 'tile_tinkerer_workbench',
  ITEM_WIND_BOOTS: 'item_wind_boots',
  ITEM_CLOUD_BOTTLE: 'item_cloud_bottle',
  ITEM_FEATHER_HORSESHOE: 'item_feather_horseshoe',
  ITEM_CLIMBING_CLAWS: 'item_climbing_claws',
  ITEM_MINER_GOGGLES: 'item_miner_goggles',
  ITEM_REGEN_BAND: 'item_regen_band',
  ITEM_MANA_BAND: 'item_mana_band',
  ITEM_OBSIDIAN_SKULL: 'item_obsidian_skull',
  ITEM_COBALT_EMBLEM: 'item_cobalt_emblem',
  ITEM_MAGNET_CHARM: 'item_magnet_charm',
  ITEM_STORM_BOOTS: 'item_storm_boots',
  ITEM_SKYWALKER_BOOTS: 'item_skywalker_boots',
  ITEM_MOUNTAINEER_GEAR: 'item_mountaineer_gear',
  ITEM_HARMONY_BAND: 'item_harmony_band',
  ITEM_OBSIDIAN_EMBLEM: 'item_obsidian_emblem',
  ITEM_SPELUNKER_CHARM: 'item_spelunker_charm',
  // v3.8.0 Expert Mode Boss Accessories
  ITEM_ACC_EXPERT_ROOT_HEART: 'item_acc_expert_root_heart',
  ITEM_ACC_EXPERT_TEMPEST_CREST: 'item_acc_expert_tempest_crest',
  ITEM_ACC_EXPERT_BALANCE_CORE: 'item_acc_expert_balance_core',
  // v3.0.0 Fire Catalyst Staff & 8 Elemental Grimoires
  ITEM_FIRE_CATALYST_STAFF: 'item_fire_catalyst_staff',
  ITEM_GRIMOIRE_FIRE: 'item_grimoire_fire',
  ITEM_GRIMOIRE_WATER: 'item_grimoire_water',
  ITEM_GRIMOIRE_EARTH: 'item_grimoire_earth',
  ITEM_GRIMOIRE_AIR: 'item_grimoire_air',
  ITEM_GRIMOIRE_FROST: 'item_grimoire_frost',
  ITEM_GRIMOIRE_LIGHTNING: 'item_grimoire_lightning',
  ITEM_GRIMOIRE_METEOR: 'item_grimoire_meteor',
  ITEM_GRIMOIRE_TEMPEST: 'item_grimoire_tempest',
  // v3.3.0 5 Light-Emitting Companion Pets & 4 Traversal Mounts
  ITEM_PET_EMBER_WISP: 'item_pet_ember_wisp',
  ITEM_PET_FROST_SPRITE: 'item_pet_frost_sprite',
  ITEM_PET_FOREST_OWL: 'item_pet_forest_owl',
  ITEM_PET_CRYSTAL_BEETLE: 'item_pet_crystal_beetle',
  ITEM_PET_ANCIENT_LANTERN: 'item_pet_ancient_lantern',
  ITEM_MOUNT_FOREST_STAG: 'item_mount_forest_stag',
  ITEM_MOUNT_EMBER_HOUND: 'item_mount_ember_hound',
  ITEM_MOUNT_FROST_WOLF: 'item_mount_frost_wolf',
  ITEM_MOUNT_CLOUD_GLIDER: 'item_mount_cloud_glider',
  // v3.4.0 Combat Variety Weapons, Special Arrows & Projectiles
  ITEM_BOOMERANG_WOOD: 'item_boomerang_wood',
  ITEM_BOOMERANG_FROST: 'item_boomerang_frost',
  ITEM_BOOMERANG_EMBER: 'item_boomerang_ember',
  ITEM_YOYO_IRON: 'item_yoyo_iron',
  ITEM_YOYO_OBSIDIAN: 'item_yoyo_obsidian',
  ITEM_YOYO_TEMPEST: 'item_yoyo_tempest',
  ITEM_SUMMON_SLIME_STAFF: 'item_summon_slime_staff',
  ITEM_SUMMON_EMBER_IMP: 'item_summon_ember_imp',
  ITEM_SUMMON_STORM_RAVEN: 'item_summon_storm_raven',
  ITEM_ARROW_FIRE: 'item_arrow_fire',
  ITEM_ARROW_FROST: 'item_arrow_frost',
  ITEM_ARROW_PIERCE: 'item_arrow_pierce',
  ITEM_ARROW_LIGHTNING: 'item_arrow_lightning',
  PROJ_BOOMERANG_WOOD: 'proj_boomerang_wood',
  PROJ_BOOMERANG_FROST: 'proj_boomerang_frost',
  PROJ_BOOMERANG_EMBER: 'proj_boomerang_ember',
  PROJ_YOYO_IRON: 'proj_yoyo_iron',
  PROJ_YOYO_OBSIDIAN: 'proj_yoyo_obsidian',
  PROJ_YOYO_TEMPEST: 'proj_yoyo_tempest',
  PROJ_ARROW_FIRE: 'proj_arrow_fire',
  PROJ_ARROW_FROST: 'proj_arrow_frost',
  PROJ_ARROW_PIERCE: 'proj_arrow_pierce',
  PROJ_ARROW_LIGHTNING: 'proj_arrow_lightning',
  // v3.4.2 Complete 3/3 Armor Set Icons (23 New Armor Pieces)
  ITEM_ASH_WOOD_HELMET: 'item_ash_wood_helmet',
  ITEM_ASH_WOOD_GREAVES: 'item_ash_wood_greaves',
  ITEM_PINE_WOOD_HELMET: 'item_pine_wood_helmet',
  ITEM_PINE_WOOD_GREAVES: 'item_pine_wood_greaves',
  ITEM_PALM_WOOD_HELMET: 'item_palm_wood_helmet',
  ITEM_PALM_WOOD_GREAVES: 'item_palm_wood_greaves',
  ITEM_FIRE_GUARDIAN_CHESTPLATE: 'item_fire_guardian_chestplate',
  ITEM_FIRE_GUARDIAN_GREAVES: 'item_fire_guardian_greaves',
  ITEM_TIDAL_HELM: 'item_tidal_helm',
  ITEM_TIDAL_CHESTPLATE: 'item_tidal_chestplate',
  ITEM_TIDAL_GREAVES: 'item_tidal_greaves',
  ITEM_MOUNTAIN_HELM: 'item_mountain_helm',
  ITEM_MOUNTAIN_GREAVES: 'item_mountain_greaves',
  ITEM_GALE_HELM: 'item_gale_helm',
  ITEM_GALE_CHESTPLATE: 'item_gale_chestplate',
  ITEM_GALE_GREAVES: 'item_gale_greaves',
  ITEM_GLACIER_GREAVES: 'item_glacier_greaves',
  ITEM_TEMPEST_HELM: 'item_tempest_helm',
  ITEM_TEMPEST_GREAVES: 'item_tempest_greaves',
  ITEM_ELEMENTAL_HOOD: 'item_elemental_hood',
  ITEM_ELEMENTAL_GREAVES: 'item_elemental_greaves',
  ITEM_BALANCE_CHESTPLATE: 'item_balance_chestplate',
  ITEM_BALANCE_GREAVES: 'item_balance_greaves',
  // v3.5.0 — Dynamic World Events, Meteor Crater Ore & Gear
  TILE_METEOR_ORE_BLOCK: 'tile_meteor_ore_block',
  ENEMY_BLOOD_SLIME: 'enemy_blood_slime',
  ENEMY_BLOOD_STALKER: 'enemy_blood_stalker',
  ENEMY_EMBER_RAIDER: 'enemy_ember_raider',
  ENEMY_FROST_LANCER: 'enemy_frost_lancer',
  ENEMY_STORM_ACOLYTE: 'enemy_storm_acolyte',
  ENEMY_METEOR_HEAD: 'enemy_meteor_head',
  ITEM_METEOR_BAR: 'item_meteor_bar',
  ITEM_BLOOD_SHARD: 'item_blood_shard',
  ITEM_BLOOD_MOON_SIGIL: 'item_blood_moon_sigil',
  ITEM_INVASION_BANNER: 'item_invasion_banner',
  ITEM_METEOR_CALLER: 'item_meteor_caller',
  ITEM_METEOR_HELMET: 'item_meteor_helmet',
  ITEM_METEOR_CHESTPLATE: 'item_meteor_chestplate',
  ITEM_METEOR_LEGGINGS: 'item_meteor_leggings',
  ITEM_METEOR_BLADE: 'item_meteor_blade',
  ITEM_METEOR_CATALYST_STAFF: 'item_meteor_catalyst_staff',
  ITEM_CRIMSON_FANG_BLADE: 'item_crimson_fang_blade',
  ITEM_INVASION_EMBLEM: 'item_invasion_emblem',
  // v3.6.0 — Base Defense Turrets, Display Stands & Base Decor
  TILE_TURRET_ARROW: 'tile_turret_arrow',
  TILE_TURRET_FLAME: 'tile_turret_flame',
  TILE_TURRET_STORM: 'tile_turret_storm',
  TILE_ARMOR_MANNEQUIN: 'tile_armor_mannequin',
  TILE_WEAPON_RACK: 'tile_weapon_rack',
  TILE_CHANDELIER_IRON: 'tile_chandelier_iron',
  TILE_BOOKSHELF_ORNATE: 'tile_bookshelf_ornate',
  TILE_VICTORY_BANNER: 'tile_victory_banner',
  // v3.7.1 — Backpacks, Ore/Herb Pouches & Dimensional Linked Chest Bag
  ITEM_BACKPACK_SMALL: 'item_backpack_small',
  ITEM_BACKPACK_MEDIUM: 'item_backpack_medium',
  ITEM_BACKPACK_LARGE: 'item_backpack_large',
  ITEM_BAG_ORE_POUCH: 'item_bag_ore_pouch',
  ITEM_BAG_HERB_POUCH: 'item_bag_herb_pouch',
  ITEM_BAG_LINKED_CHEST: 'item_bag_linked_chest',
  // v3.7.2 — Natural Geology Blocks, Decorative Bricks & Lively Cave Enemies
  TILE_CLAY_BLOCK: 'tile_clay_block',
  TILE_GRAVEL_BLOCK: 'tile_gravel_block',
  TILE_GRANITE_BLOCK: 'tile_granite_block',
  TILE_MARBLE_BLOCK: 'tile_marble_block',
  TILE_SLATE_BLOCK: 'tile_slate_block',
  TILE_CLAY_BRICK: 'tile_clay_brick',
  TILE_MARBLE_BRICK: 'tile_marble_brick',
  TILE_GRANITE_BRICK: 'tile_granite_brick',
  ENEMY_SKELETON_MINER: 'enemy_skeleton_miner',
  ENEMY_ROCK_BEETLE: 'enemy_rock_beetle',
  ENEMY_GLOW_SHROOM_FIEND: 'enemy_glow_shroom_fiend',
  // v3.9.0 — Enriched Sky Islands, Active Fishing, Crates, Boss-Prep Meals & Sky Enemies
  TILE_SUNPLATE_BRICK: 'tile_sunplate_brick',
  TILE_SKY_ORE: 'tile_sky_ore',
  ITEM_SKY_BAR: 'item_sky_bar',
  ITEM_STARFURY_BLADE: 'item_starfury_blade',
  ITEM_ACC_SKY_WING_CHARM: 'item_acc_sky_wing_charm',
  ITEM_WOODEN_FISHING_ROD: 'item_wooden_fishing_rod',
  ITEM_IRON_FISHING_ROD: 'item_iron_fishing_rod',
  ITEM_SKY_FISHING_ROD: 'item_sky_fishing_rod',
  ITEM_FISH_FOREST_CARP: 'item_fish_forest_carp',
  ITEM_FISH_FROST_TROUT: 'item_fish_frost_trout',
  ITEM_FISH_CAVE_BLINDFISH: 'item_fish_cave_blindfish',
  ITEM_FISH_SKY_KOI: 'item_fish_sky_koi',
  ITEM_CRATE_WOOD: 'item_crate_wood',
  ITEM_CRATE_GOLDEN: 'item_crate_golden',
  ITEM_MEAL_GRILLED_CARP: 'item_meal_grilled_carp',
  ITEM_MEAL_FROST_STEW: 'item_meal_frost_stew',
  ITEM_MEAL_CAVE_SKEWER: 'item_meal_cave_skewer',
  ITEM_MEAL_SKY_FEAST: 'item_meal_sky_feast',
  PROJ_STARFURY_STAR: 'proj_starfury_star',
  PROJ_FEATHER_DART: 'proj_feather_dart',
  ENEMY_SKY_HARPY: 'enemy_sky_harpy',
  ENEMY_CLOUD_WYVERN_MINI: 'enemy_cloud_wyvern_mini',
  // v4.1.0 — 16 Monster-Specific Rare Signature Drops & Projectiles
  ITEM_HELMET_MINER_LAMP: 'item_helmet_miner_lamp',
  ITEM_ACC_CARAPACE_SHIELD: 'item_acc_carapace_shield',
  ITEM_ACC_ECHO_BELL: 'item_acc_echo_bell',
  ITEM_ACC_GEL_BOOTS: 'item_acc_gel_boots',
  ITEM_ACC_WOLF_FANG: 'item_acc_wolf_fang',
  ITEM_ACC_THIEF_POUCH: 'item_acc_thief_pouch',
  ITEM_ACC_NIGHT_LOCKET: 'item_acc_night_locket',
  ITEM_STAFF_SPORE_BLOOM: 'item_staff_spore_bloom',
  ITEM_ACC_HARPY_CLOAK: 'item_acc_harpy_cloak',
  ITEM_SWORD_WIND_FANG: 'item_sword_wind_fang',
  ITEM_PICKAXE_BONE_CLAW: 'item_pickaxe_bone_claw',
  ITEM_ACC_MAGMA_SIGNET: 'item_acc_magma_signet',
  ITEM_BOW_FROSTBITE: 'item_bow_frostbite',
  ITEM_SPEAR_TIDE_TRIDENT: 'item_spear_tide_trident',
  ITEM_YOYO_STATIC_SPARK: 'item_yoyo_static_spark',
  ITEM_ACC_METEOR_HEART: 'item_acc_meteor_heart',
  PROJ_SPORE_BOLT: 'proj_spore_bolt',
  PROJ_WIND_FANG_SLASH: 'proj_wind_fang_slash',
  PROJ_YOYO_STATIC_SPARK: 'proj_yoyo_static_spark',
  // v4.2.0 — Outer Realms Blocks, Walls, Items, Projectiles, Enemies & Parallax
  TILE_VOID_STONE: 'tile_void_stone',
  TILE_ASTRAL_CRYSTAL_BLOCK: 'tile_astral_crystal_block',
  TILE_VOID_ORE: 'tile_void_ore',
  TILE_CRIMSON_SANDSTONE: 'tile_crimson_sandstone',
  TILE_SUN_RUIN_BRICK: 'tile_sun_ruin_brick',
  TILE_SOLARIUM_ORE: 'tile_solarium_ore',
  WALL_VOID: 'wall_void',
  WALL_CRIMSON_RUIN: 'wall_crimson_ruin',
  ITEM_VOID_ORE: 'item_void_ore',
  ITEM_VOID_BAR: 'item_void_bar',
  ITEM_SOLARIUM_ORE: 'item_solarium_ore',
  ITEM_SOLARIUM_BAR: 'item_solarium_bar',
  ITEM_VOID_HELMET: 'item_void_helmet',
  ITEM_VOID_CHESTPLATE: 'item_void_chestplate',
  ITEM_VOID_LEGGINGS: 'item_void_leggings',
  ITEM_SOLARIUM_HELMET: 'item_solarium_helmet',
  ITEM_SOLARIUM_CHESTPLATE: 'item_solarium_chestplate',
  ITEM_SOLARIUM_LEGGINGS: 'item_solarium_leggings',
  ITEM_PICKAXE_VOID: 'item_pickaxe_void',
  ITEM_STAFF_ASTRAL_RIFT: 'item_staff_astral_rift',
  ITEM_SWORD_SOLARIUM_BLADE: 'item_sword_solarium_blade',
  ITEM_BOW_CRIMSON_SUN: 'item_bow_crimson_sun',
  ITEM_ACC_VOID_BLINK_BAND: 'item_acc_void_blink_band',
  ITEM_ACC_SOLAR_AEGIS: 'item_acc_solar_aegis',
  PROJ_VOID_RIFT_BOLT: 'proj_void_rift_bolt',
  PROJ_SOLARIUM_WAVE: 'proj_solarium_wave',
  PROJ_SUN_PIERCE_ARROW: 'proj_sun_pierce_arrow',
  PROJ_CRIMSON_BEAM: 'proj_crimson_beam',
  ENEMY_VOID_STALKER: 'enemy_void_stalker',
  ENEMY_ASTRAL_WISP: 'enemy_astral_wisp',
  ENEMY_RIFT_GOLEM: 'enemy_rift_golem',
  ENEMY_SUN_SENTINEL: 'enemy_sun_sentinel',
  ENEMY_DUNE_SCORPION: 'enemy_dune_scorpion',
  ENEMY_SCARLET_WRAITH: 'enemy_scarlet_wraith',
  BG_VOID_FAR: 'bg_void_far',
  BG_VOID_MID: 'bg_void_mid',
  BG_CRIMSON_FAR: 'bg_crimson_far',
  BG_CRIMSON_MID: 'bg_crimson_mid',
  // v4.2.1 — Outer Realm Bosses, Seals, Trophies, Legendary Weapons, Expert Relics & Projectiles
  BOSS_VOID_EYE_DEVOURER: 'boss_void_eye_devourer',
  BOSS_CRIMSON_PHARAOH: 'boss_crimson_pharaoh',
  ITEM_SEAL_VOID_EYE: 'item_seal_void_eye',
  ITEM_SEAL_CRIMSON_PHARAOH: 'item_seal_crimson_pharaoh',
  ITEM_TROPHY_VOID_EYE: 'item_trophy_void_eye',
  ITEM_TROPHY_CRIMSON_PHARAOH: 'item_trophy_crimson_pharaoh',
  ITEM_STAFF_VOID_SINGULARITY: 'item_staff_void_singularity',
  ITEM_BLADE_SOLAR_ECLIPSE: 'item_blade_solar_eclipse',
  ITEM_ACC_EXPERT_VOID_IRIS: 'item_acc_expert_void_iris',
  ITEM_ACC_EXPERT_SOLAR_CROWN: 'item_acc_expert_solar_crown',
  PROJ_VOID_SINGULARITY: 'proj_void_singularity',
  PROJ_SOLAR_ECLIPSE_WAVE: 'proj_solar_eclipse_wave',
  // v4.3.0 — Deep Abyss (Kara Uçurum) Blocks, Wall, Ores, Bars, Armor, Tools, Weapons, Accessories, Enemies, Boss & Projectiles
  TILE_ABYSS_BASALT: 'tile_abyss_basalt',
  TILE_OBSIDIAN_SLATE: 'tile_obsidian_slate',
  TILE_ETHER_POOL_BLOCK: 'tile_ether_pool_block',
  TILE_SHADOW_ORE: 'tile_shadow_ore',
  TILE_ABYSS_CORE_ORE: 'tile_abyss_core_ore',
  WALL_ABYSS: 'wall_abyss',
  ITEM_SHADOW_ORE: 'item_shadow_ore',
  ITEM_SHADOW_BAR: 'item_shadow_bar',
  ITEM_ABYSS_CORE_ORE: 'item_abyss_core_ore',
  ITEM_ABYSS_CORE_BAR: 'item_abyss_core_bar',
  ITEM_ABYSS_HELMET: 'item_abyss_helmet',
  ITEM_ABYSS_CHESTPLATE: 'item_abyss_chestplate',
  ITEM_ABYSS_LEGGINGS: 'item_abyss_leggings',
  ITEM_PICKAXE_ABYSS: 'item_pickaxe_abyss',
  ITEM_SCYTHE_ABYSS: 'item_scythe_abyss',
  ITEM_SEAL_ABYSS_SOVEREIGN: 'item_seal_abyss_sovereign',
  ITEM_TROPHY_ABYSS_SOVEREIGN: 'item_trophy_abyss_sovereign',
  ITEM_GREATSWORD_ABYSS_REND: 'item_greatsword_abyss_rend',
  ITEM_ACC_ABYSS_VEIL: 'item_acc_abyss_veil',
  ITEM_ACC_OBSIDIAN_CORE: 'item_acc_obsidian_core',
  ITEM_ACC_EXPERT_ABYSS_HEART: 'item_acc_expert_abyss_heart',
  ENEMY_ABYSS_CRAWLER: 'enemy_abyss_crawler',
  ENEMY_ETHER_WISP: 'enemy_ether_wisp',
  ENEMY_VOID_REAPER: 'enemy_void_reaper',
  ENEMY_ABYSSAL_COLOSSUS: 'enemy_abyssal_colossus',
  BOSS_ABYSS_SOVEREIGN: 'boss_abyss_sovereign',
  PROJ_ABYSS_CRESCENT: 'proj_abyss_crescent',
  PROJ_ABYSS_REND_WAVE: 'proj_abyss_rend_wave',
  PROJ_ETHER_WISP_ORB: 'proj_ether_wisp_orb',
  // v4.4.0 — Biome Dungeons (DungeonGenerator v5): Seal Gate, Mini-Boss Altar, 5 Keys, 12 Relics, 6 Mini-Bosses & Projectiles
  TILE_DUNGEON_SEAL_GATE: 'tile_dungeon_seal_gate',
  TILE_DUNGEON_SEAL_GATE_OPEN: 'tile_dungeon_seal_gate_open',
  TILE_DUNGEON_MINIBOSS_ALTAR: 'tile_dungeon_miniboss_altar',
  ITEM_KEY_FROST_DUNGEON: 'item_key_frost_dungeon',
  ITEM_KEY_TIDE_DUNGEON: 'item_key_tide_dungeon',
  ITEM_KEY_ASH_DUNGEON: 'item_key_ash_dungeon',
  ITEM_KEY_VOID_VAULT: 'item_key_void_vault',
  ITEM_KEY_SOLAR_TOMB: 'item_key_solar_tomb',
  ITEM_WHIP_BRIAR_VINE: 'item_whip_briar_vine',
  ITEM_ACC_MOSS_HEART: 'item_acc_moss_heart',
  ITEM_LANCE_GLACIER_PIERCER: 'item_lance_glacier_piercer',
  ITEM_ACC_FROST_MIRROR: 'item_acc_frost_mirror',
  ITEM_TOME_ABYSSAL_SURGE: 'item_tome_abyssal_surge',
  ITEM_ACC_PEARL_GILL: 'item_acc_pearl_gill',
  ITEM_HAMMER_FORGE_BREAKER: 'item_hammer_forge_breaker',
  ITEM_ACC_EMBER_ANVIL: 'item_acc_ember_anvil',
  ITEM_BOW_ASTRAL_WEAVER: 'item_bow_astral_weaver',
  ITEM_ACC_RIFT_COMPASS: 'item_acc_rift_compass',
  ITEM_GLAIVE_SUN_PHALANX: 'item_glaive_sun_phalanx',
  ITEM_ACC_SCARAB_CREST: 'item_acc_scarab_crest',
  ENEMY_MINIBOSS_ROOT_GOLEM: 'enemy_miniboss_root_golem',
  ENEMY_MINIBOSS_FROST_KNIGHT: 'enemy_miniboss_frost_knight',
  ENEMY_MINIBOSS_TIDE_WARDEN: 'enemy_miniboss_tide_warden',
  ENEMY_MINIBOSS_EMBER_SMITH: 'enemy_miniboss_ember_smith',
  ENEMY_MINIBOSS_VOID_WARDEN: 'enemy_miniboss_void_warden',
  ENEMY_MINIBOSS_SOLAR_COMMANDER: 'enemy_miniboss_solar_commander',
  PROJ_TIDAL_SURGE_WAVE: 'proj_tidal_surge_wave',
  PROJ_ASTRAL_HOMING_ARROW: 'proj_astral_homing_arrow',
  PROJ_SOLAR_PHALANX_SPARK: 'proj_solar_phalanx_spark',
  // v4.5.0 — 8 Signature Drops, 7 Biome Potions, 14 New Biome Enemies & 7 Projectiles
  ITEM_ACC_BRIAR_BUCKLER: 'item_acc_briar_buckler',
  ITEM_BOW_CRYSTAL_RAIL: 'item_bow_crystal_rail',
  ITEM_ACC_CORAL_SHELL: 'item_acc_coral_shell',
  ITEM_STAFF_FROST_BEAM: 'item_staff_frost_beam',
  ITEM_ACC_MAGMA_SPLIT_CORE: 'item_acc_magma_split_core',
  ITEM_DAGGER_ASH_BLINK: 'item_dagger_ash_blink',
  ITEM_RIFLE_ASTRAL_PRISM: 'item_rifle_astral_prism',
  ITEM_SPEAR_PHALANX_BASTION: 'item_spear_phalanx_bastion',
  ITEM_POTION_FOREST_SAP: 'item_potion_forest_sap',
  ITEM_POTION_FROST_WARMTH: 'item_potion_frost_warmth',
  ITEM_POTION_TIDE_SWIFT: 'item_potion_tide_swift',
  ITEM_POTION_VOLCANIC_WARD: 'item_potion_volcanic_ward',
  ITEM_POTION_ASTRAL_FEATHER: 'item_potion_astral_feather',
  ITEM_POTION_SOLAR_FURY: 'item_potion_solar_fury',
  ITEM_POTION_ABYSS_SIGHT: 'item_potion_abyss_sight',
  ENEMY_BRIAR_SHIELDBEARER: 'enemy_briar_shieldbearer',
  ENEMY_CANOPY_STALKER: 'enemy_canopy_stalker',
  ENEMY_GRANITE_BULWARK: 'enemy_granite_bulwark',
  ENEMY_CRYSTAL_LANCER: 'enemy_crystal_lancer',
  ENEMY_CORAL_CRAB_GUARD: 'enemy_coral_crab_guard',
  ENEMY_ABYSSAL_JELLY: 'enemy_abyssal_jelly',
  ENEMY_FROST_SNIPER: 'enemy_frost_sniper',
  ENEMY_ICICLE_AMBUSHER: 'enemy_icicle_ambusher',
  ENEMY_MAGMA_SPLITTER: 'enemy_magma_splitter',
  ENEMY_ASH_ASSASSIN: 'enemy_ash_assassin',
  ENEMY_VOID_PRISM_SNIPER: 'enemy_void_prism_sniper',
  ENEMY_RIFT_FLANKER: 'enemy_rift_flanker',
  ENEMY_PHALANX_SHIELD_GUARD: 'enemy_phalanx_shield_guard',
  ENEMY_ABYSS_ETHER_BOMBER: 'enemy_abyss_ether_bomber',
  PROJ_CRYSTAL_RAIL_ARROW: 'proj_crystal_rail_arrow',
  PROJ_FROST_BEAM_BOLT: 'proj_frost_beam_bolt',
  PROJ_ASTRAL_PRISM_SHOT: 'proj_astral_prism_shot',
  PROJ_MAGMA_SPLIT_SPARK: 'proj_magma_split_spark',
  PROJ_CRYSTAL_LANCER_BEAM: 'proj_crystal_lancer_beam',
  PROJ_FROST_SNIPER_ARROW: 'proj_frost_sniper_arrow',
  PROJ_VOID_PRISM_BEAM: 'proj_void_prism_beam',
} as const;

export type ProceduralTextureKey =
  (typeof PROCEDURAL_TEXTURE_KEYS)[keyof typeof PROCEDURAL_TEXTURE_KEYS];

type PaletteMap = Readonly<Record<string, string>>;

interface TileSpec {
  readonly rows: readonly string[];
  readonly palette: PaletteMap;
}

function paintPixelGrid(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: PaletteMap,
  offsetX: number = 0,
  offsetY: number = 0
): void {
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const symbol = row[x];
      if (symbol === '.') {
        continue;
      }
      const color = palette[symbol];
      if (!color) {
        continue;
      }
      ctx.fillStyle = color;
      ctx.fillRect(offsetX + x, offsetY + y, 1, 1);
    }
  }
}

const PLAYER_PALETTE: PaletteMap = {
  O: '#111622',
  H: '#1f4e79',
  h: '#2d72a8',
  C: '#1a6b62',
  c: '#299688',
  S: '#f1c29b',
  s: '#d69c72',
  E: '#fff7d6',
  G: '#f2b749',
  g: '#c98828',
  T: '#2b3447',
  B: '#3b2820',
  b: '#5c3f32',
};

const PLAYER_IDLE_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '...OOCcGGcCOO...',
  '..OCCCcggcCCCO..',
  '..OCCCTTTTCCCO..',
  '..OCCCTgTTCCCO..',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '....OOBOOBOO....',
  '....OOBOOBOO....',
  '....ObBOObBO....',
  '....OOOOOOOO....',
];

const PLAYER_WALK_1_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '...OOCcGGcCOO...',
  '..OCCCcggcCCCO..',
  '.OCCCCTTTTCCCO..',
  '..OOCCTgTTCCCO..',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '...OOBO..OOBO...',
  '..OObBO...OBOO..',
  '..OOOO.....ObBO.',
  '...........OOOO.',
];

const PLAYER_WALK_2_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '...OOCcGGcCOO...',
  '..OCCCcggcCCCO..',
  '..OCCCTTTTCCCO..',
  '...OCCTgTTCCCO..',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '....OOBOOBOO....',
  '...OOBO..ObBO...',
  '...ObBO..OOOO...',
  '...OOOO.........',
];

const PLAYER_JUMP_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '..OOOCcGGcCOOO..',
  '.OCCCCcggcCCCCO.',
  '.OCCOOTTTTOOCCO.',
  '..OO..TgTT..OO..',
  '.....OTTTTO.....',
  '....OOBOOBOO....',
  '...OObBOObBOO...',
  '...OOOO..OOOO...',
  '................',
  '................',
];

const PLAYER_IDLE_2_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '..OOOCcGGcCOOO..',
  '..OCCCcggcCCCO..',
  '..OCCCTgTTCCCO..',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '....OOBOOBOO....',
  '....OOBOOBOO....',
  '....ObBOObBO....',
  '....OOOOOOOO....',
];

const PLAYER_WALK_3_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '...OOCcGGcCOO...',
  '..OCCCcggcCCCO..',
  '..OCCCTTTTCCCO..',
  '...OOCTgTTCOO...',
  '....OOTTTTOO....',
  '....OOBOOBOO....',
  '....OObBOOBO....',
  '....OOOOObBO....',
  '........OOOO....',
];

const PLAYER_WALK_4_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO...',
  '...OHOsSSsOHO...',
  '...OOCcGGcCOO...',
  '..OCCCcggcCCCO..',
  '..OCCCTTTTCCCCO.',
  '..OCCCTgTTCCOO..',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '...OOBO..OOBO...',
  '..OOBO...OObBO..',
  '.ObBO.....OOOO..',
  '.OOOO...........',
];

const PLAYER_FALL_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '..OOHHOOOOHHOO..',
  '.OCCOHOSESOSHCCO',
  '.OCCOHOsSSsOHCCO',
  '..OOCcGGcCCcCOO.',
  '...OOCcggcCCOO..',
  '....OCTTTTCO....',
  '....OCTgTTCO....',
  '....OOTTTTOO....',
  '....OOBOOBOO....',
  '...OOBO..OOBO...',
  '...ObBO..ObBO...',
  '...OOOO..OOOO...',
  '................',
];

const PLAYER_ATTACK_1_GRID: readonly string[] = [
  '......OOOOOO....',
  '.....OhhhhhhO...',
  '....OhHHhhHHhO..',
  '....OHHOOOOHHO..',
  '....OHOSESOSHO..',
  '....OHOsSSsOHO..',
  '...OOOCcGGcCOO..',
  '..OCCCCcggcCCOO.',
  '.OCCCCTTTTCCCsSO',
  '..OOCCTgTTCCOSSO',
  '...OOCTTTTCOOOO.',
  '....OOTTTTOO....',
  '...OOBO..OOBO...',
  '...OObBO..OBOO..',
  '...OOOO...ObBO..',
  '..........OOOO..',
];

const PLAYER_ATTACK_2_GRID: readonly string[] = [
  '......OOOOOO....',
  '.....OhhhhhhO...',
  '....OhHHhhHHhO..',
  '....OHHOOOOHHO..',
  '....OHOSESOSHO..',
  '....OHOsSSsOHO..',
  '....OOCcGGcCOOO.',
  '...OCCCcggcCCCCO',
  '..OCCCTTTTCCCSSO',
  '..OOCCTgTTCCCOOO',
  '...OOCTTTTCOO...',
  '....OOTTTTOO....',
  '...OOBO..OOBO...',
  '..OObBO...OObBO.',
  '..OOOO.....OOOO.',
  '................',
];

const PLAYER_CLIMB_1_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  '...OHOSESOSHO.OO',
  '...OHOsSSsOHOOSO',
  '..OOCcGGcCCCOCCO',
  '..OCCcggcCCCCOO.',
  '..OCCTTTTCCOO...',
  '..OCCTgTTCO.....',
  '...OOTTTTOO.....',
  '...OOBO.OOBO....',
  '..OObBO..OBO....',
  '..OOOO...ObBO...',
  '.........OOOO...',
  '................',
];

const PLAYER_CLIMB_2_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OhhhhhhO....',
  '...OhHHhhHHhO...',
  '...OHHOOOOHHO...',
  'OO.OHOSESOSHO...',
  'OSOOHOsSSsOHO...',
  'OCCOCCCcGGcCOO..',
  '.OOCCCCcggcCCO..',
  '...OOCCTTTTCCO..',
  '.....OCTgTTCCO..',
  '.....OOTTTTOO...',
  '....OOBO.OOBO...',
  '....OBO..OObBO..',
  '...ObBO...OOOO..',
  '...OOOO.........',
  '................',
];

const PLAYER_SWIM_1_GRID: readonly string[] = [
  '................',
  '................',
  '......OOOOOO....',
  '.....OhhhhhhO...',
  '....OhHHhhHHhO..',
  '....OHOSESOSHO..',
  '..OOOHOsSSsOHO..',
  '.OCCCCcGGcCCOOO.',
  'OCCCcggcTTCCCSSO',
  '.OOOCTgTTTCCCOOO',
  '..OOOTTTTCOO....',
  '.OOBOOBOOOO.....',
  'OObBOObBO.......',
  '.OOOO.OOO.......',
  '................',
  '................',
];

const PLAYER_SWIM_2_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '......OOOOOO....',
  '.....OhhhhhhO...',
  '....OhHHhhHHhO..',
  '....OHOSESOSHO..',
  '...OOHOsSSsOHO..',
  '..OCCCcGGcCCCO..',
  '.OCCCcggcTTCCSO.',
  '..OOCTgTTTCCCOO.',
  '..OOBOTTTTOO....',
  '.OObBOOBOO......',
  '..OOOOObBO......',
  '......OOOO......',
  '................',
];

const PLAYER_HURT_GRID: readonly string[] = [
  '....OOOOOO......',
  '...OhhhhhhO.....',
  '..OhHHhhHHhO....',
  '..OHHOOOOHHO....',
  '..OHOSESOSHO....',
  '..OHOsSSsOHO....',
  '..OOOCcGGcCOOO..',
  '.OCCCCcggcCCCCO.',
  '.OOCCCTTTTCCCOO.',
  '...OCCTgTTCCO...',
  '....OCTTTTCO....',
  '....OOTTTTOO....',
  '...OOBO..OOBO...',
  '...ObBO..ObBO...',
  '...OOOO..OOOO...',
  '................',
];

const GRASS_PALETTE: PaletteMap = {
  L: '#88d463',
  G: '#4ea84b',
  g: '#2f7a3e',
  D: '#7a5136',
  d: '#5e3c26',
  P: '#966b4c',
  K: '#43291a',
};

const TILE_GRASS_GRID: readonly string[] = [
  'LLGLLGLLLGLLGLLG',
  'GGGGGGGGGGGGGGGG',
  'GggGgggGGggGGggG',
  'ggDgGggDDgGgggDg',
  'dDDggdDDDDggdDDD',
  'DDPDDdDDKDDDDPDD',
  'dDDDDDDdDDDDdDDD',
  'DDDDdDDDDPDDDDdD',
  'DDKDDDDdDDDDDDKD',
  'dDDDDPDDDDdDDDDD',
  'DDDDDDdDDDDDPDDD',
  'DPDDKDDDDdDDDDdD',
  'DDDDDDDDDDDDKDDD',
  'dDDdDDPDDDDDDDDD',
  'DDDDDDDDdDDPDDdD',
  'dDDKDDDDDDDDdDDD',
];

const TILE_DIRT_GRID: readonly string[] = [
  'dDDDDPDDDDdDDDDD',
  'DDDDDDdDDDDDKDDD',
  'DPDDDDDDDDdDDDDD',
  'DDdDDKDDPDDDDdDD',
  'DDDDDDDDDDDDDDDD',
  'dDDPDDdDDDDPDDKD',
  'DDDDDDDDdDDDDDDD',
  'DDKDDDDDDDDDdDDD',
  'DDDDdDDPDDDDDDPD',
  'dDDDDDDDDKDDdDDD',
  'DDDPDDdDDDDDDDDD',
  'DDDDDDDDDDPDDdDD',
  'dDKDDdDDDDDDDDKD',
  'DDDDDDDDPDDdDDDD',
  'DDPDDDDDDDDDDDDd',
  'dDDDDdDDKDDDDPDD',
];

const STONE_PALETTE: PaletteMap = {
  H: '#99aac2',
  S: '#6a7a92',
  s: '#526177',
  D: '#394456',
  M: '#262e3c',
  A: '#b8c7dc',
};

const TILE_STONE_GRID: readonly string[] = [
  'AHHHHHHHMHHHHHHA',
  'HSSSSSSSMSSSSSSH',
  'HSSsSSSSMSSsSSSH',
  'HSSSSsSSMSSSsSSH',
  'HsSSsSSsMsSSSSsH',
  'DDDDDDDDMDDDDDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHHMHHHHHHHMHHH',
  'SSSSMSSSSSSSMSSS',
  'SSsSMSSsSSSSMSSs',
  'SsSSMSSSsSSsMSSS',
  'DDDDMDDDDDDDMDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHMHHHHHHHMHHHH',
  'SSsMSSSSsSSMSSSS',
  'DDDMDDDDDDDMDDDD',
];

const DEEP_STONE_PALETTE: PaletteMap = {
  H: '#596985',
  S: '#3c475c',
  s: '#2e374a',
  D: '#212838',
  M: '#141924',
  A: '#6f81a1',
};

const TILE_DEEP_STONE_GRID: readonly string[] = [
  'HHHHHMMHHHHHHHMA',
  'HSSSSMMSSSSSSSMH',
  'HsSSSMMSSsSSSSMH',
  'HSSsSMMSSSSsSSMH',
  'DDDDDMMDDDDDDDMH',
  'MMMMMMMMMMMMMMMM',
  'MHHHHHHHMMHHHHHH',
  'MSSSSsSSMMSSSSsS',
  'MSsSSSSSMMSsSSSS',
  'MSSSSsSSMMSSsSSS',
  'MDDDDDDDMMDDDDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHHMHHHHHHHMHHH',
  'SSsSMSSsSSSSMSSs',
  'SsSSMSSSSsSSMSSS',
  'DDDDMDDDDDDDMDDD',
];

const LAVA_ROCK_PALETTE: PaletteMap = {
  H: '#5b3939',
  R: '#3d2424',
  r: '#2c191a',
  D: '#1d1011',
  E: '#ff6b2c',
  e: '#b5341b',
  G: '#ffb347',
};

const TILE_LAVA_ROCK_GRID: readonly string[] = [
  'DHHHHHHDHHHHHHHD',
  'HRRRRRRDHRRRRRRH',
  'HRrRRRDRRRrRRRRH',
  'HRRRReEeRRRrRRRH',
  'HRrRReGRRRRRRRRH',
  'DRRRRReeRRRrRRRD',
  'DDDDDDDeDDDDDDDD',
  'HRRRRRrRDRRRRRRH',
  'HRrRRRRRDRRrRRRH',
  'HRRRRRrRDRRRReEH',
  'HRRRRrRRDRRReGRe',
  'DRRRRRRRDRRRReeD',
  'DDDDDDDDDDDDDDDD',
  'HRRrRRRRDRRRRRRH',
  'HRRRRRrRDRrRRRRH',
  'DDDDDDDDDDDDDDDD',
];

const CLOUD_PALETTE: PaletteMap = {
  W: '#f2f8ff',
  C: '#d7e5f5',
  c: '#b8cde6',
  S: '#95b2d4',
};

const TILE_CLOUD_GRID: readonly string[] = [
  'CCWWWWWWCCWWWWCC',
  'CWWWWWWWWWWWWWWC',
  'WWWWWWWWWWWWWWWW',
  'WWCWWWWWWWWWWCWW',
  'WCCCWWWWWWWWCCCW',
  'CCCCCCCCCCCCCCCC',
  'cCCCCCCCCCCCCCCc',
  'ccCCCCcCCCcCCCcc',
  'cCCCCCCcCCcCCCCc',
  'CCcCCCCCCCCCCcCC',
  'cCCCcCCCCCCcCCCc',
  'ccCCCCCCCCCCCCcc',
  'SccCCCCCCCCCCccS',
  'SSccCCCCCCCCccSS',
  'SSSccccccccccSSS',
  'cSSSccccccccSSSc',
];

const SKY_STONE_PALETTE: PaletteMap = {
  A: '#d4e6fa',
  H: '#abc5e3',
  S: '#8ba7c9',
  s: '#7390b5',
  D: '#5b7699',
  M: '#465e7d',
};

const TILE_SKY_STONE_GRID: readonly string[] = [
  'AHHHHHHHHHHHHHHA',
  'HSSSSSSSMSSSSSSH',
  'HSsSSSSSMSSsSSSH',
  'HSSSSSSSMSSSSSSH',
  'HDDDDDDDMDDDDDDH',
  'MMMMMMMMMMMMMMMM',
  'HHHMHHHHHHHHMHHH',
  'SSSMSSsSSSSSMSSS',
  'SSSMSSSSsSSSMSSs',
  'DDDMDDDDDDDDMDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHHHHHHMHHHHHHH',
  'SSSSsSSSMSSSSsSS',
  'SSsSSSSSMSSsSSSS',
  'DDDDDDDDMDDDDDDD',
  'MMMMMMMMMMMMMMMM',
];

const COPPER_ORE_PALETTE: PaletteMap = {
  H: '#6b778c',
  S: '#4f5a6e',
  s: '#3e4859',
  D: '#2d3545',
  O: '#1a1f2b',
  W: '#fff7ed',
  G: '#fdba74',
  C: '#f97316',
  c: '#c2410c',
};

const TILE_COPPER_ORE_GRID: readonly string[] = [
  'SHssSSSHsSSssSSD',
  'SDOOOSSsSSDOOOsS',
  'SOWGCOsSSOWGCOsS',
  'SOCGCcOSsOCGCcOS',
  'SOCccCOSsOCCCcOS',
  'sDOOOODssDOOOODs',
  'SsSSsSHSSsSSssSH',
  'sSHSSsSSDOOOsSSS',
  'SSsDOOOOWGCOsSsS',
  'SSOWGCOOCGCcOsSS',
  'sSOCGCcOCCCcOSSH',
  'sSOCccCODDOODsSS',
  'SSDOOOODSSsDOOOS',
  'sSSSHssSSsOWGCOS',
  'DSsSSsSHsSOCccOS',
  'DsSDDsSSsDDOOODD',
];

const IRON_ORE_PALETTE: PaletteMap = {
  H: '#5d697d',
  S: '#434d60',
  s: '#353e4f',
  D: '#252c3a',
  O: '#141821',
  W: '#ffffff',
  I: '#f3e5cf',
  i: '#cfa882',
  R: '#99643d',
};

const TILE_IRON_ORE_GRID: readonly string[] = [
  'SsSHssSSsHSSssSD',
  'sDOOOOsSSSDOOOsS',
  'OWIIiOSSSSOWIiOS',
  'OIWIRIOssOIIiROS',
  'OIIRROsSSOiRROsS',
  'sDOOOSSsSSDOOODs',
  'SHSsSSDOOOOsSHSS',
  'SsSsSOWIIiOSSSss',
  'sDOOOOIIRIOsSHSs',
  'OWIIiOIiRROsSSsS',
  'OIWIRIOOOODsDOOS',
  'OiIRROsSSsSOWIiO',
  'sDOOODSSHsOIIRRO',
  'SSsSSsSHSSOiRROD',
  'DsHSSsSSsSDDOOOD',
  'DDssSDDsSsSSsDDD',
];

const LAVA_PALETTE: PaletteMap = {
  Y: '#ffe27a',
  O: '#ff8c2b',
  R: '#e84a1c',
  D: '#b82914',
};

const TILE_LAVA_GRID: readonly string[] = [
  'OOYYOOOOOOYYOOOO',
  'ROOYYOOOOOOYYOOR',
  'RROOOOOOOOOOOORR',
  'DRROOOYYOOOOORRD',
  'DDRROOYYOOOORRDD',
  'RDRRROOOOOORRRDR',
  'RRROOOOOOOOOORRR',
  'OOOOYYOOOOYYOOOO',
  'ROOOYYOOOOYYOORR',
  'RROOOOOOOOOOOORR',
  'DRRROOOYYOOORRRD',
  'DDRROOOYYOOORRDD',
  'RDRRROOOOOORRRDR',
  'RRROOOOYYOOOORRR',
  'OOOOOOYYYYOOOOOO',
  'RROOOOOOOOOOOORR',
];

const WATER_PALETTE: PaletteMap = {
  F: 'rgba(194, 232, 255, 0.85)',
  L: 'rgba(84, 166, 235, 0.78)',
  W: 'rgba(47, 128, 201, 0.74)',
  D: 'rgba(31, 93, 158, 0.78)',
};

const TILE_WATER_GRID: readonly string[] = [
  'LLFFLLLLLLFFLLLL',
  'WLLFFLLLLLLFFLLW',
  'WWWWLLLLLLLLWWWW',
  'DWWWWWWWWWWWWWWD',
  'WWWWWLLLLWWWWWWW',
  'WWWWWWFFWWWWWWWW',
  'DWWWWWWWWWWWWWWD',
  'DDWWWWWWWWWWWWDD',
  'WWWWLLLLWWWWWWWW',
  'WWWWWFFWWWWWWWWW',
  'WWWWWWWWWWLLLLWW',
  'DWWWWWWWWWWFFWWD',
  'DDWWWWWWWWWWWWDD',
  'WWWWWWWWWWWWWWWW',
  'WLLLLWWWWWWLLLLW',
  'DDDDWWWWWWWWDDDD',
];

const BEDROCK_PALETTE: PaletteMap = {
  H: '#384154',
  B: '#222836',
  b: '#181c26',
  K: '#0e1118',
};

const TILE_BEDROCK_GRID: readonly string[] = [
  'KHHHHKHHHHKHHHHK',
  'HBBBBHBBBBHBBBBH',
  'HBbBBHBbBBHBbBBH',
  'HKKKKHKKKKHKKKKH',
  'KKKKKHHHHKKKKKHH',
  'BBKKHBBBBHKKHBBB',
  'bBKKHBbBBHKKHBbB',
  'KKBBHKKKKHBBHKKK',
  'KHHHHKHHHHKHHHHK',
  'HBBBBHBBBBHBBBBH',
  'HBbBBHBbBBHBbBBH',
  'HKKKKHKKKKHKKKKH',
  'KKKKKHHHHKKKKKHH',
  'BBKKHBBBBHKKHBBB',
  'bBKKHBbBBHKKHBbB',
  'KKKKKKKKKKKKKKKK',
];

// Background walls: intentionally darker and lower contrast than foreground blocks.
const WALL_DIRT_PALETTE: PaletteMap = {
  D: '#4a3020',
  d: '#3b2518',
  P: '#573a27',
  K: '#2d1b11',
};

const WALL_STONE_PALETTE: PaletteMap = {
  H: '#445063',
  S: '#343e4f',
  s: '#2b3442',
  D: '#232a36',
  M: '#1a202b',
  A: '#4a566b',
};

const WALL_DEEP_STONE_PALETTE: PaletteMap = {
  H: '#2d3647',
  S: '#212836',
  s: '#1b212e',
  D: '#151a24',
  M: '#0f131b',
  A: '#323c4f',
};

const WALL_LAVA_ROCK_PALETTE: PaletteMap = {
  H: '#331d1f',
  R: '#261617',
  r: '#1d1012',
  D: '#140b0c',
  E: '#7a2b19',
  e: '#541d12',
  G: '#993a1f',
};

const WALL_SKY_CLOUD_PALETTE: PaletteMap = {
  W: '#9cb3cc',
  C: '#869fb8',
  c: '#728aa3',
  S: '#60778f',
};

// Phase 2.3 Elemental Biome Blocks & Walls
const VOLCANIC_ROCK_PALETTE: PaletteMap = {
  H: '#54353c',
  R: '#362127',
  r: '#26161b',
  D: '#170d11',
  A: '#70494f',
  E: '#c74422',
};

const TILE_VOLCANIC_ROCK_GRID: readonly string[] = [
  'DHHHHHHDHHHHHHAD',
  'HRRRRRRDHRRRRRRH',
  'HRrRRRRDRRRrRRRH',
  'HRRRRRrDRRRRRrRH',
  'DRRrRRRDHRRRRRRD',
  'DDDDDDDDDDDDDDDD',
  'HRRRRRRDRrRRRRRH',
  'HRrRRRRDRRRRRERH',
  'HRRRRRrDRRRrRRRH',
  'DRRRRRRDRRRRRRRD',
  'DDDDDDDDDDDDDDDD',
  'HRRrRRRDHRRRRRRH',
  'HRRRRRRDHRrRRRRH',
  'HRrRRRRDRRRRRrRH',
  'DRRRRRRDHRRRRRRD',
  'DDDDDDDDDDDDDDDD',
];

const FIRE_IRON_ORE_PALETTE: PaletteMap = {
  H: '#4c3037',
  R: '#331e24',
  r: '#241419',
  D: '#170c10',
  O: '#0f070a',
  W: '#fffbeb',
  G: '#ffd166',
  F: '#ff5a1f',
  f: '#b8250a',
};

const TILE_FIRE_IRON_ORE_GRID: readonly string[] = [
  'RHrrRRRHrRRrrRRD',
  'RDOOOORRrRDOOOrR',
  'ROWGFORrROWGFORR',
  'ROFGFfORrOFGFfOR',
  'ROFffFORrOFFFfOR',
  'rDOOOODrrDOOOODr',
  'RrRRrRHRRrRRrrRH',
  'rRHRRrRRDOOOrRRR',
  'RRrDOOOOWGFORrRr',
  'RROWGFOOFGFfOrRR',
  'rROFGFfOFFFfORRH',
  'rROFffFODDOODrRR',
  'RRDOOOODRRrDOOOR',
  'rRRRHrrRRrOWGFOR',
  'DRrRRrRHrROFffOR',
  'DrRDDrrRrDDOOODD',
];

const FIRE_CRYSTAL_PALETTE: PaletteMap = {
  D: '#241114',
  R: '#4a1d1f',
  F: '#ff6a1f',
  O: '#ff9d3b',
  Y: '#fff1a8',
  r: '#b82e18',
};

const TILE_FIRE_CRYSTAL_GRID: readonly string[] = [
  'DRRRRRRFFRRRRRRD',
  'RRrRRRFOORRRrRRR',
  'RRrRRFYOOFRRrRRR',
  'RFFRRFYOOFrrFFRR',
  'FOORFFYOOFRFOOFR',
  'FYOOFYOOOFFYOOFD',
  'rFOOFYOOOFYOOFrD',
  'RrFFFOOOOFOOFrRD',
  'DRrFFOYYOOFFrRRD',
  'RRrRFFYOOFFRrRRR',
  'RFFRFFYOOFrrFFRR',
  'FOORFFOOOFFFOOFR',
  'FYOOFROOORFYOOFD',
  'rFOOFRrFFrFOOFrD',
  'RrFFrRRFFRrFFrRD',
  'DDDDDDDDDDDDDDDD',
];

const SAND_PALETTE: PaletteMap = {
  L: '#efe0a8',
  S: '#d9c07e',
  s: '#c4a862',
  D: '#a88c4b',
};

const TILE_SAND_GRID: readonly string[] = [
  'LLSSLLSSSSLLSSLS',
  'SSSSSSSSSSSSSSSS',
  'SSsSSSSSSsSSSSsS',
  'SSSSSLSSSSSSSLSS',
  'sSSSSSSSSsSSSSSS',
  'SSSSsSSSSSSSDSSS',
  'SSLSSSSSsSSSSSSS',
  'SSSSSSDSSSSSSsSS',
  'SSsSSSSSSSLSSSSS',
  'SSSSSSsSSSSSSsSS',
  'DSSSSSSSSLSSSSSS',
  'SSSLSSSSSSSSDSSS',
  'SSSSSSsSSSSSSSSS',
  'SSsSSSSSSSsSSSLs',
  'SSSSSDSSSSSSSSSS',
  'sSSSSSSSsSSSSDsS',
];

const OCEAN_STONE_PALETTE: PaletteMap = {
  A: '#70a4bd',
  H: '#50829c',
  S: '#3b677d',
  s: '#2d5266',
  D: '#203d4d',
  M: '#162b38',
};

const TILE_OCEAN_STONE_GRID: readonly string[] = [
  'AHHHHHHMHHHHHHHA',
  'HSSSSSSMSSSSSSSH',
  'HSSsSSSMSSsSSSSH',
  'HSSSSsSMSSSSsSSH',
  'DDDDDDDMDDDDDDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHMHHHHHHHHMHHH',
  'SSSMSSsSSSSSMSSS',
  'SsSMSSSSsSSSMSSs',
  'DDDMDDDDDDDDMDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHHHHMHHHHHHMHH',
  'SSSSsSMSSsSSSMSS',
  'SSsSSSMSSSSsSMSS',
  'DDDDDDMDDDDDDMDD',
  'MMMMMMMMMMMMMMMM',
];

const WATER_SILVER_ORE_PALETTE: PaletteMap = {
  H: '#446d85',
  S: '#305266',
  s: '#243f50',
  D: '#182d3b',
  O: '#0d1b24',
  W: '#ffffff',
  L: '#cffafe',
  C: '#67e8f9',
  c: '#0891b2',
};

const TILE_WATER_SILVER_ORE_GRID: readonly string[] = [
  'SsSHssSSsHSSssSD',
  'sDOOOOsSSSDOOOsS',
  'OWLCcOSSSSOWLCOS',
  'OLCCcOsssOLCCcOS',
  'OCccCOsSSOCccOsS',
  'sDOOOSSsSSDOOODs',
  'SHSsSSDOOOOsSHSS',
  'SsSsSOWLCcOSSSss',
  'sDOOOOLCCcOsSHSs',
  'OWLCcOCccCOsSSsS',
  'OLCCcOOOOODsDOOS',
  'OCccCOsSSsSOWLCc',
  'sDOOODSSHsOLCCcO',
  'SSsSSsSHSSOCccOD',
  'DsHSSsSSsSDDOOOD',
  'DDssSDDsSsSSsDDD',
];

const CORAL_CRYSTAL_PALETTE: PaletteMap = {
  D: '#15333d',
  S: '#245261',
  C: '#24bfa8',
  L: '#5ef2db',
  W: '#d1fff7',
  P: '#f27999',
};

const TILE_CORAL_CRYSTAL_GRID: readonly string[] = [
  'DSSSSSSCCSSSSSSD',
  'SSCSSSCLLCSSSCSS',
  'SCLLCSCWLLCSCLLS',
  'SCWLCSSCLCCSCWLS',
  'SSCLCSSCCCSSCLCS',
  'DDCCCSSPPSSSCCCD',
  'SSCSSCLLLLCSSCSS',
  'SCLLCWLLLLWCSLLS',
  'SCWLCLLLLLLCWLLS',
  'SSCLCSCLCCSSCLCS',
  'DDCCCSSCCSSSCCCD',
  'SSCSSSCLLCSSSCSS',
  'SCLLCSCWLLCSCLLS',
  'SSCLCSSCLCSSCLCS',
  'SSCCSSSCCSSSCCSS',
  'DDDDDDDDDDDDDDDD',
];

const ANCIENT_STONE_PALETTE: PaletteMap = {
  A: '#998f7d',
  H: '#787061',
  S: '#5d564b',
  s: '#4a443b',
  D: '#38332c',
  M: '#26221d',
};

const TILE_ANCIENT_STONE_GRID: readonly string[] = [
  'AHHHHHHHMHHHHHHA',
  'HSSSSSSSMSSSSSSH',
  'HSSsAAsSMSSsSSSH',
  'HSSsDDsSMSSsAAsH',
  'HSSSSSSSMSSsDDsH',
  'DDDDDDDDMDDDDDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHHMHHHHHHHMHHH',
  'SSSSMSSSSSSSMSSS',
  'SsSSMSSAAsSSMSSs',
  'SSSSMSSDDsSSMSSS',
  'DDDDMDDDDDDDMDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHMHHHHHHHMHHHH',
  'SSsMSSSSsSSMSSSS',
  'DDDMDDDDDDDMDDDD',
];

const EARTH_ORE_PALETTE: PaletteMap = {
  H: '#6b6456',
  S: '#4f493e',
  s: '#3d382f',
  D: '#2b2720',
  O: '#171510',
  W: '#f0fdf4',
  Y: '#fde047',
  G: '#4ade80',
  E: '#16a34a',
};

const TILE_EARTH_ORE_GRID: readonly string[] = [
  'SHssSSSHsSSssSSD',
  'SDOOOSSsSSDOOOsS',
  'SOWYGOSsSOWYGOSs',
  'SOGGEGOSsOGGEGOS',
  'SOEEeGOSsOEEEGOS',
  'sDOOOODssDOOOODs',
  'SsSSsSHSSsSSssSH',
  'sSHSSsSSDOOOsSSS',
  'SSsDOOOOWYGOSsSs',
  'SSOWYGOOGGEGOsSS',
  'sSOGGEGOEEEGOSSH',
  'sSOEEEGODDOODsSS',
  'SSDOOOODSSsDOOOS',
  'sSSSHssSSsOWYGOS',
  'DSsSSsSHsSOEEEOS',
  'DsSDDsSSsDDOOODD',
].map((row) => row.replace(/e/g, 'E'));

const MOSSY_STONE_PALETTE: PaletteMap = {
  L: '#78c95b',
  G: '#4b8f48',
  g: '#336636',
  H: '#7c877d',
  S: '#5c665f',
  s: '#47524b',
  D: '#333b36',
  M: '#222925',
};

const TILE_MOSSY_STONE_GRID: readonly string[] = [
  'LLGGLLGGLGGLLGGL',
  'GGGGgGGGGgGGGGgG',
  'gGHgSSgHgSSgHgSG',
  'HSSSSSSMgSSsSSgH',
  'HsSSsSSMsSSSSsSH',
  'DDDDDDDMDDDDDDDD',
  'MMMMMMMMMMMMMMMM',
  'GHHMHHGGHHHMHHGH',
  'gSSMSSggSSSMSSgS',
  'SSsSMSSSSsSMSSSS',
  'DDDDMDDDDDDDMDDD',
  'MMMMMMMMMMMMMMMM',
  'HHHMHGgHHHHMHHHH',
  'SSsMSSgSsSSMSSSS',
  'SsSSMSSSSsSMSSsS',
  'DDDMDDDDDDDMDDDD',
];

const SKY_CRYSTAL_PALETTE: PaletteMap = {
  D: '#5b7699',
  S: '#8ba7c9',
  B: '#66c7ff',
  L: '#b8ecff',
  W: '#f5fcff',
};

const TILE_SKY_CRYSTAL_GRID: readonly string[] = [
  'DSSSSSSBBSSSSSSD',
  'SSBSSSBLLBSSSBSB',
  'SBLBSBBWLBSSBLBS',
  'SBWLBSBLBBSBWLBD',
  'SSBLBSSBBSSSBLBS',
  'DDBBBSSLLSSBBBBD',
  'SSBSBBLLLLBBSBSS',
  'SBLBBWLLLLWBSBLS',
  'SBWLBLLLLLLBWLBS',
  'SSBLBSBLBBSSBLBS',
  'DDBBBSSBBSSBBBBD',
  'SSBSSSBLLBSSSBSS',
  'SBLBSBBWLBSSBLBS',
  'SSBLBSBLBSSBLBSS',
  'SSBBBSSBBSSBBBSS',
  'DDDDDDDDDDDDDDDD',
];

const TORCH_PALETTE: PaletteMap = {
  W: '#fff9d6',
  Y: '#ffd166',
  O: '#ff8c2b',
  R: '#d9481c',
  B: '#6e4527',
  b: '#4a2d18',
};

const TILE_TORCH_GRID: readonly string[] = [
  '.......O........',
  '......OYO.......',
  '......YWO.......',
  '.....OYWYO......',
  '.....RYWYR......',
  '......OYO.......',
  '......RBR.......',
  '......BBb.......',
  '......BBb.......',
  '......BBb.......',
  '......BBb.......',
  '......BBb.......',
  '......BBb.......',
  '......BBb.......',
  '......bBb.......',
  '................',
];

const WALL_VOLCANIC_PALETTE: PaletteMap = {
  H: '#361f25',
  R: '#241418',
  r: '#1a0e11',
  D: '#11080a',
  A: '#42272e',
  E: '#5e2115',
};

const WALL_OCEAN_STONE_PALETTE: PaletteMap = {
  A: '#365869',
  H: '#294857',
  S: '#203a47',
  s: '#192e38',
  D: '#12222b',
  M: '#0c181f',
};

const WALL_ANCIENT_STONE_PALETTE: PaletteMap = {
  A: '#4d473e',
  H: '#3f3a32',
  S: '#332e28',
  s: '#292520',
  D: '#1f1c18',
  M: '#161411',
};

export const WORLD_TILE_KEYS: readonly ProceduralTextureKey[] = Object.freeze([
  PROCEDURAL_TEXTURE_KEYS.TILE_GRASS,
  PROCEDURAL_TEXTURE_KEYS.TILE_DIRT,
  PROCEDURAL_TEXTURE_KEYS.TILE_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_DEEP_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_LAVA_ROCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_CLOUD_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SKY_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_COPPER_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_IRON_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_LAVA,
  PROCEDURAL_TEXTURE_KEYS.TILE_WATER,
  PROCEDURAL_TEXTURE_KEYS.TILE_BEDROCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_VOLCANIC_ROCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_IRON_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_CRYSTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_SAND,
  PROCEDURAL_TEXTURE_KEYS.TILE_OCEAN_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_WATER_SILVER_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_CORAL_CRYSTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_EARTH_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_MOSSY_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_SKY_CRYSTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_TORCH,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_CHEST,
  PROCEDURAL_TEXTURE_KEYS.TILE_WORKBENCH,
  PROCEDURAL_TEXTURE_KEYS.TILE_FURNACE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ADVANCED_FURNACE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ANVIL,
  PROCEDURAL_TEXTURE_KEYS.TILE_ELEMENTAL_FORGE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ALCHEMY_TABLE,
  PROCEDURAL_TEXTURE_KEYS.TILE_LOOM,
  PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_ALTAR,
  PROCEDURAL_TEXTURE_KEYS.TILE_ROOT_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_ADVANCED_ANVIL,
  PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_WATER_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_EARTH_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_AIR_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_BALANCE_GUARDIAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_WAYSTONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_TEMPLE_PILLAR,
  PROCEDURAL_TEXTURE_KEYS.TILE_SPIKE_TRAP,
  PROCEDURAL_TEXTURE_KEYS.TILE_DART_TRAP,
  PROCEDURAL_TEXTURE_KEYS.TILE_FLAME_TRAP,
  PROCEDURAL_TEXTURE_KEYS.TILE_PUZZLE_RUNE,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_CHEST,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_DOOR_CLOSED,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_DOOR_OPEN,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_TABLE,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_CHAIR,
  PROCEDURAL_TEXTURE_KEYS.TILE_METEOR_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_TILLED_SOIL,
  PROCEDURAL_TEXTURE_KEYS.TILE_CAMPFIRE,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_BED,
  PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_FIRE_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_WATER_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_EARTH_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_AIR_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_DISPLAY_PEDESTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_TREE_TRUNK,
  PROCEDURAL_TEXTURE_KEYS.TILE_TREE_LEAVES,
  PROCEDURAL_TEXTURE_KEYS.TILE_TREE_SAPLING,
  PROCEDURAL_TEXTURE_KEYS.TILE_WILD_BUSH,
  PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_PLATFORM,
  PROCEDURAL_TEXTURE_KEYS.TILE_CLIMBING_ROPE,
  PROCEDURAL_TEXTURE_KEYS.TILE_OBSIDIAN,
  PROCEDURAL_TEXTURE_KEYS.TILE_ENCHANTING_TABLE,
  PROCEDURAL_TEXTURE_KEYS.TILE_SHOP_STALL,
  PROCEDURAL_TEXTURE_KEYS.TILE_SNOW_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_ICE_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_FROST_IRON_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_FROST_CRYSTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_FROST_LORD_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_STORM_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_THUNDER_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_LIGHTNING_CRYSTAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_COPPER_COIL,
  PROCEDURAL_TEXTURE_KEYS.TILE_STORM_TITAN_TROPHY,
  PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_WORKBENCH,
  PROCEDURAL_TEXTURE_KEYS.TILE_WALL_LEVER_OFF,
  PROCEDURAL_TEXTURE_KEYS.TILE_WALL_LEVER_ON,
  PROCEDURAL_TEXTURE_KEYS.TILE_PRESSURE_PLATE,
  PROCEDURAL_TEXTURE_KEYS.TILE_TIMER_SWITCH,
  PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_LAMP_OFF,
  PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_LAMP_ON,
  PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_BRIDGE_SOLID,
  PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_BRIDGE_OPEN,
  PROCEDURAL_TEXTURE_KEYS.TILE_JEWELCRAFTING_TABLE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_FORGE,
  PROCEDURAL_TEXTURE_KEYS.TILE_CRACKED_DUNGEON_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SPIKES,
  PROCEDURAL_TEXTURE_KEYS.TILE_ELEMENT_RUNE_SEAL,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_VAULT_GATE_CLOSED,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_VAULT_GATE_OPEN,
  PROCEDURAL_TEXTURE_KEYS.TILE_WILD_FLOWER_RED,
  PROCEDURAL_TEXTURE_KEYS.TILE_WILD_FLOWER_BLUE,
  PROCEDURAL_TEXTURE_KEYS.TILE_TALL_GRASS,
  PROCEDURAL_TEXTURE_KEYS.TILE_FOREST_MUSHROOM,
  PROCEDURAL_TEXTURE_KEYS.TILE_MOSSY_ROCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_ASH_TREE_TRUNK,
  PROCEDURAL_TEXTURE_KEYS.TILE_ASH_TREE_LEAVES,
  PROCEDURAL_TEXTURE_KEYS.TILE_EMBER_BLOOM,
  PROCEDURAL_TEXTURE_KEYS.TILE_VOLCANIC_SPIRE,
  PROCEDURAL_TEXTURE_KEYS.TILE_PINE_TREE_TRUNK,
  PROCEDURAL_TEXTURE_KEYS.TILE_PINE_TREE_LEAVES,
  PROCEDURAL_TEXTURE_KEYS.TILE_ICE_SPIRE,
  PROCEDURAL_TEXTURE_KEYS.TILE_FROST_SHRUB,
  PROCEDURAL_TEXTURE_KEYS.TILE_PALM_TREE_TRUNK,
  PROCEDURAL_TEXTURE_KEYS.TILE_PALM_TREE_LEAVES,
  PROCEDURAL_TEXTURE_KEYS.TILE_COASTAL_REEDS,
  PROCEDURAL_TEXTURE_KEYS.TILE_COBWEB,
  PROCEDURAL_TEXTURE_KEYS.TILE_STALACTITE,
  PROCEDURAL_TEXTURE_KEYS.TILE_STALAGMITE,
  PROCEDURAL_TEXTURE_KEYS.TILE_GLOWING_MUSHROOM,
  PROCEDURAL_TEXTURE_KEYS.TILE_ASH_SAPLING,
  PROCEDURAL_TEXTURE_KEYS.TILE_PINE_SAPLING,
  PROCEDURAL_TEXTURE_KEYS.TILE_PALM_SAPLING,
  PROCEDURAL_TEXTURE_KEYS.TILE_ASH_PLANK,
  PROCEDURAL_TEXTURE_KEYS.TILE_PINE_PLANK,
  PROCEDURAL_TEXTURE_KEYS.TILE_PALM_PLANK,
  PROCEDURAL_TEXTURE_KEYS.TILE_GOLD_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_TEMPLE_DOOR_CLOSED,
  PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_TEMPLE_DOOR_OPEN,
  PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_BOSS_CHEST,
  PROCEDURAL_TEXTURE_KEYS.TILE_TINKERER_WORKBENCH,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_TOP,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_RIGHT,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_BOTTOM,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_LEFT,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_TL,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_TR,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_BL,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_BR,
  PROCEDURAL_TEXTURE_KEYS.AUTOTILE_INNER_AO,
  PROCEDURAL_TEXTURE_KEYS.WALL_DIRT,
  PROCEDURAL_TEXTURE_KEYS.WALL_STONE,
  PROCEDURAL_TEXTURE_KEYS.WALL_DEEP_STONE,
  PROCEDURAL_TEXTURE_KEYS.WALL_LAVA_ROCK,
  PROCEDURAL_TEXTURE_KEYS.WALL_SKY_CLOUD,
  PROCEDURAL_TEXTURE_KEYS.WALL_VOLCANIC,
  PROCEDURAL_TEXTURE_KEYS.WALL_OCEAN_STONE,
  PROCEDURAL_TEXTURE_KEYS.WALL_ANCIENT_STONE,
  PROCEDURAL_TEXTURE_KEYS.WALL_DUNGEON,
  PROCEDURAL_TEXTURE_KEYS.WALL_FROST,
  PROCEDURAL_TEXTURE_KEYS.WALL_STORM,
  PROCEDURAL_TEXTURE_KEYS.TILE_METEOR_ORE_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_ARROW,
  PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_FLAME,
  PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_STORM,
  PROCEDURAL_TEXTURE_KEYS.TILE_CLAY_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_GRAVEL_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_GRANITE_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_MARBLE_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SLATE_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_CLAY_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_MARBLE_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_GRANITE_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SUNPLATE_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SKY_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_VOID_STONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ASTRAL_CRYSTAL_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_VOID_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_CRIMSON_SANDSTONE,
  PROCEDURAL_TEXTURE_KEYS.TILE_SUN_RUIN_BRICK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SOLARIUM_ORE,
  PROCEDURAL_TEXTURE_KEYS.WALL_VOID,
  PROCEDURAL_TEXTURE_KEYS.WALL_CRIMSON_RUIN,
  PROCEDURAL_TEXTURE_KEYS.TILE_ABYSS_BASALT,
  PROCEDURAL_TEXTURE_KEYS.TILE_OBSIDIAN_SLATE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ETHER_POOL_BLOCK,
  PROCEDURAL_TEXTURE_KEYS.TILE_SHADOW_ORE,
  PROCEDURAL_TEXTURE_KEYS.TILE_ABYSS_CORE_ORE,
  PROCEDURAL_TEXTURE_KEYS.WALL_ABYSS,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SEAL_GATE,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SEAL_GATE_OPEN,
  PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_MINIBOSS_ALTAR,
]);

const WOODEN_PICKAXE_PALETTE: PaletteMap = {
  O: '#14110f',
  H: '#d4a36a',
  W: '#a67442',
  D: '#734a26',
  B: '#c4b7a3',
  S: '#786e60',
};

const ITEM_WOODEN_PICKAXE_GRID: readonly string[] = [
  '.....OOOOOOO....',
  '...OOHHHWWWO....',
  '..OHHWWDDDWOO...',
  '..OOWDDOOBBWO...',
  '...OO..OBBSWWO..',
  '......OOWBBDWO..',
  '.....OOWWDOOOWO.',
  '....OOWWDO..OWO.',
  '...OOWWDO....OO.',
  '..OOWWDO........',
  '..OWWDO.........',
  '.OOWDO..........',
  '.OWDO...........',
  '.ODO............',
  '.OO.............',
  '................',
];

const WOODEN_CHEST_PALETTE: PaletteMap = {
  O: '#1a110b',
  L: '#cf9658',
  W: '#a36b38',
  D: '#754822',
  B: '#4d2d14',
  M: '#99a8bd',
  m: '#5f6d82',
  G: '#f5c556',
  g: '#b88225',
};

const TILE_WOODEN_CHEST_GRID: readonly string[] = [
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OMLLLLLLLLLLMO.',
  '.OMWWWWWWWWWWMO.',
  '.OODDDDDDDDDDOO.',
  '.OOMMMOGGOMMMOO.',
  '.OOWWWOGGOWWWOO.',
  '.OOWWWWggWWWWOO.',
  '.OOMWWWWWWWWMO..',
  '.OOWWWDDDDWWWOO.',
  '.OOWWWWWWWWWWOO.',
  '.OODDDDDDDDDDOO.',
  '.OMBBBBBBBBBBMO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const IRON_ARMOR_PALETTE: PaletteMap = {
  O: '#141924',
  H: '#e2ebf5',
  M: '#a8b8cc',
  S: '#74859c',
  D: '#49566b',
  G: '#f2b749',
  L: '#5c3c24',
};

const ITEM_IRON_HELMET_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '...OOHHHHMMOO...',
  '..OHHHMMMMMMMO..',
  '..OHMMSSSSSSMO..',
  '.OOMMSSSSSSSSOO.',
  '.OOMSOOOGGOOSMO.',
  '.OOMSOOOOOOOSMO.',
  '.OOMSOO.GOOOSMO.',
  '.OODSOO.SOOOSDO.',
  '..OODSO.SSOSDO..',
  '..OODDO.OODDO...',
  '...OOOO.OOOO....',
  '................',
  '................',
  '................',
];

const ITEM_IRON_CHESTPLATE_GRID: readonly string[] = [
  '................',
  '..OOO......OOO..',
  '.OHMMO....OMMHO.',
  '.OHMMOOOOOOMMHO.',
  'OOHMMMMMMMMMMHOO',
  'OOMMHHMMMMHHMMOO',
  'OOSMMGGGGGGMMSOO',
  '.OOSMMMMMMMMSSO.',
  '..OOSMMSSMMSSO..',
  '..OODSSLLSSDOO..',
  '..OODMMGGMMDOO..',
  '..OODSSSSSSDOO..',
  '..OODDDDDDDDOO..',
  '...OOOOOOOOOO...',
  '................',
  '................',
];

const ITEM_IRON_GREAVES_GRID: readonly string[] = [
  '................',
  '...OOOOOOOOOO...',
  '..OOHMMMMMMHOO..',
  '..OODLLGGLLDOO..',
  '..OOMMMSSMMMOO..',
  '..OOHMMSSMMHOO..',
  '..OOMMSOOSSMOO..',
  '..OOMSO..OSMOO..',
  '..OOMSO..OSMOO..',
  '..OODSO..OSDOO..',
  '..OODSO..OSDOO..',
  '..OODDO..ODDOO..',
  '.OODDDO..ODDDDO.',
  '.OOOOOO..OOOOOO.',
  '................',
  '................',
];

const FIRE_RING_PALETTE: PaletteMap = {
  O: '#1a1012',
  G: '#fbbf24',
  g: '#c77d1a',
  F: '#ff5e1a',
  Y: '#fff3a8',
  R: '#b82514',
};

const ITEM_FIRE_RING_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '.....OFFYFO.....',
  '....OFYYFFFO....',
  '....OFRFFRFO....',
  '....OOGGGGOO....',
  '...OGGGOOGGGO...',
  '..OGGO....OGGO..',
  '..OGgO....OgGO..',
  '..OGgO....OgGO..',
  '..OgGO....OGgO..',
  '...OggO..OggO...',
  '....OOggggOO....',
  '......OOOO......',
  '................',
  '................',
];

const VITALITY_NECKLACE_PALETTE: PaletteMap = {
  O: '#101a16',
  G: '#f2c14e',
  g: '#b07b22',
  E: '#34d399',
  L: '#a7f3d0',
  D: '#059669',
};

const ITEM_VITALITY_NECKLACE_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OGgOOOOgGO...',
  '..OGgO....OgGO..',
  '..OgO......OgO..',
  '..OgO......OgO..',
  '...OgO....OgO...',
  '....OgOOOOgO....',
  '.....OOGGOO.....',
  '....OOGLLGOO....',
  '...OGGLEELGGO...',
  '...OGGEEEDGGO...',
  '....OOGDDGOO....',
  '.....OOGGOO.....',
  '.......OO.......',
  '................',
];

const WIND_TRINKET_PALETTE: PaletteMap = {
  O: '#121829',
  W: '#f0f9ff',
  L: '#bae6fd',
  C: '#38bdf8',
  P: '#c084fc',
  D: '#6d28d9',
};

const ITEM_WIND_TRINKET_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '.....OPLWPO.....',
  '....OPWWCLPO....',
  '...OPLCCCLDPO...',
  '..OPLWCCCCWLPO..',
  '..OPWWLCCLWWPO..',
  '..ODPCCWWCCPDO..',
  '...ODPCCCCPDO...',
  '....OODPPDOO....',
  '.....OPLWPO.....',
  '....OPLCCWPO....',
  '...OPLW..WLPO...',
  '....OO....OO....',
  '................',
  '................',
];

const STATION_WORKBENCH_PALETTE: PaletteMap = {
  O: '#1a110b',
  L: '#d9a166',
  W: '#ad723b',
  D: '#754922',
  M: '#94a3b8',
  H: '#e2e8f0',
};

const TILE_WORKBENCH_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '.OOOOOOOOOOOOOO.',
  'OLLLLLLLLLLLLLLO',
  'OWWMMWWWWWWWHHWO',
  'ODDDDDDDDDDDDDDO',
  '.OOOOOOOOOOOOOO.',
  '..OWO.ODDO.OWO..',
  '..OWO..OO..OWO..',
  '..OWO......OWO..',
  '..ODO......ODO..',
  '..ODO......ODO..',
  '..OOO......OOO..',
  '................',
];

const STATION_FURNACE_PALETTE: PaletteMap = {
  O: '#14171f',
  L: '#9ca8b8',
  S: '#6d788a',
  D: '#454e5e',
  B: '#262b36',
  F: '#ff6a1a',
  Y: '#ffe066',
  R: '#b82914',
};

const TILE_FURNACE_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '...OLLLLLLLLO...',
  '..OSSSSSSSSSSO..',
  '.OOSLSSSSSSSLOO.',
  '.OOSSDDDDDDSSOO.',
  '.OOSDBBBBBBDSSO.',
  '.OOSDBRFFRBDSSO.',
  '.OOSDBFYFFBDSSO.',
  '.OOSDBFYYFBDSSO.',
  '.OOSDBRFFRBDSSO.',
  '.OOSDBBBBBBDSSO.',
  '.OODDDDDDDDDDOO.',
  '.OOSSDDDDDDSSOO.',
  '.OODDDDDDDDDDOO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const STATION_ADV_FURNACE_PALETTE: PaletteMap = {
  O: '#120f1c',
  L: '#a78bfa',
  S: '#5b5270',
  D: '#38304a',
  G: '#f59e0b',
  B: '#1d1829',
  F: '#ff4500',
  Y: '#fff280',
  C: '#38bdf8',
};

const TILE_ADVANCED_FURNACE_GRID: readonly string[] = [
  '...OOOOOOOOOO...',
  '..OGLLLLLLLLGO..',
  '.OOSGSSSSSSGSOO.',
  '.OOSCCCCCCCCSOO.',
  '.OODSDDDDDDSDOO.',
  '.OODDBBBBBBDDOO.',
  '.OODDBFFFFBDDOO.',
  '.OODDBFYYFBDDOO.',
  '.OODDBFYYFBDDOO.',
  '.OODDBFFFFBDDOO.',
  '.OODDBBBBBBDDOO.',
  '.OOGGDDDDDDGGOO.',
  '.OODSDDDDDDSDOO.',
  '.OODDDDDDDDDDOO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const STATION_ANVIL_PALETTE: PaletteMap = {
  O: '#111622',
  H: '#d8e3f0',
  M: '#96a6ba',
  S: '#607085',
  D: '#3a4659',
};

const TILE_ANVIL_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OHHHHHHHHHHHMO.',
  'OOHHMMMMMMMMMMOO',
  'OOMMSSSSSSSSSSOO',
  '..OOODDDDDDDOOO.',
  '.....OSSSSO.....',
  '.....ODDDDO.....',
  '....OOMMMMOO....',
  '...OOMSSSSMOO...',
  '..OODDDDDDDDOO..',
  '..OOOOOOOOOOOO..',
  '................',
];

const STATION_ELEMENTAL_FORGE_PALETTE: PaletteMap = {
  O: '#140c14',
  R: '#7c2d12',
  D: '#451a14',
  G: '#fbbf24',
  F: '#ff5e1a',
  Y: '#fff3a8',
  C: '#38bdf8',
  P: '#c084fc',
};

const TILE_ELEMENTAL_FORGE_GRID: readonly string[] = [
  '......OOOO......',
  '....OOFYYFOO....',
  '...OFYYFFYYFO...',
  '...OGRFFFFRGO...',
  '..OORGGFFGGROO..',
  '.OORRDDDDDDRROO.',
  '.OORCCDDDDPPROO.',
  '.OORDDDDDDDDRRO.',
  '.OOGGDDDDDDGGOO.',
  '..OORDFYYFDRRO..',
  '..OORDFYYFDRRO..',
  '.OORRDDDDDDRROO.',
  '.OODDDDDDDDDDOO.',
  '.OOGGDDDDDDGGOO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const STATION_ALCHEMY_TABLE_PALETTE: PaletteMap = {
  O: '#151021',
  W: '#8c5a32',
  D: '#59371d',
  G: '#bae6fd',
  R: '#ef4444',
  B: '#3b82f6',
  E: '#34d399',
  P: '#a855f7',
};

const TILE_ALCHEMY_TABLE_GRID: readonly string[] = [
  '................',
  '...OO......OO...',
  '..OGGO....OGGO..',
  '..ORRO.OO.OBBO..',
  '..ORROOGGOOBBO..',
  '..OOOOOEEOOOOO..',
  '.OOOOOOOOOOOOOO.',
  'OPPPPPPPPPPPPPPO',
  'OWWWWWWWWWWWWWWO',
  'ODDDDDDDDDDDDDDO',
  '..OWO......OWO..',
  '..OWO..OO..OWO..',
  '..ODO.OEEO.ODO..',
  '..ODO..OO..ODO..',
  '..OOO......OOO..',
  '................',
];

const STATION_LOOM_PALETTE: PaletteMap = {
  O: '#1a120c',
  L: '#d49d61',
  W: '#9e6837',
  D: '#69401d',
  T: '#e2e8f0',
  R: '#e11d48',
  G: '#f59e0b',
};

const TILE_LOOM_GRID: readonly string[] = [
  '..OOOOOOOOOOOO..',
  '.OLLLLLLLLLLLLO.',
  '.OWOTTTTTTTTOWO.',
  '.OWOTRRRRRRTOWO.',
  '.OWOTRGGGGRTOWO.',
  '.OWOTRRRRRRTOWO.',
  '.OWOTTTTTTTTOWO.',
  '.OOWWWWWWWWWWOO.',
  '.OWOTTTTTTTTOWO.',
  '.OWOTRRRRRRTOWO.',
  '.OWOTTTTTTTTOWO.',
  '.OODDDDDDDDDDOO.',
  '.OWO........OWO.',
  '.ODO........ODO.',
  '.OOO........OOO.',
  '................',
];

const ITEM_WOOD_PALETTE: PaletteMap = {
  O: '#1a110b',
  L: '#d6a46d',
  W: '#9e6837',
  D: '#6b421f',
  B: '#4a2b12',
};

const ITEM_WOOD_GRID: readonly string[] = [
  '................',
  '................',
  '....OOOOOOOO....',
  '..OOBWWWWWWBOO..',
  '.OBWWDWWWWWWLLO.',
  '.OBWWWWDDWWLBLO.',
  '.OBBWWWWWWWLBLO.',
  '.OBWWWWWWWWLLBO.',
  '.OBWDDWWWWWWBO..',
  '.OBWWWWWWWWBBO..',
  '..OOBBWWWWBOO...',
  '....OOOOOOOO....',
  '................',
  '................',
  '................',
  '................',
];

const ITEM_PLANT_FIBER_PALETTE: PaletteMap = {
  O: '#111f12',
  L: '#a3e635',
  G: '#4d7c0f',
  D: '#365314',
  Y: '#d9f99d',
};

const ITEM_PLANT_FIBER_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OYYO......',
  '....OOOLLOOO....',
  '...OLLYLLGGLO...',
  '..OLLGGLLGGLGO..',
  '...OOGGLLGGDO...',
  '....OOGLLGDO....',
  '...OOLGLLGGDO...',
  '..OOGGDDGGDDO...',
  '...OODDDGDDO....',
  '.....OODDOO.....',
  '......OOOO......',
  '................',
  '................',
  '................',
];

const ITEM_HEALING_HERB_PALETTE: PaletteMap = {
  O: '#101f17',
  G: '#10b981',
  L: '#6ee7b7',
  D: '#047857',
  R: '#fb7185',
  W: '#ffe4e6',
};

const ITEM_HEALING_HERB_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '.....ORWWRO.....',
  '....ORRRRRRO....',
  '.....OORROO.....',
  '...OOOGLLGOOO...',
  '..OLLGGGGGGLLO..',
  '..OGGGDDDDGGGO..',
  '...OOOGDDGOOO...',
  '......OGDO......',
  '....OOGDDGOO....',
  '...OLLGDDGLLO...',
  '....OOODDOOO....',
  '......OOOO......',
  '................',
  '................',
];

const ITEM_PLANKS_PALETTE: PaletteMap = {
  O: '#1a110b',
  H: '#e6b883',
  L: '#c98f55',
  W: '#9e6835',
  D: '#6e451e',
};

const ITEM_PLANKS_GRID: readonly string[] = [
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OHHHHHHHHHHHLO.',
  '.OLLLLLLLLLLLWO.',
  '.ODDDDDDDDDDDDO.',
  '.OHHHHHOHHHHHLO.',
  '.OLLLLLOLLLLLWO.',
  '.ODDDDDDDDDDDDO.',
  '.OHHHHHHHHHOLLO.',
  '.OLLLLLLLLLOWWO.',
  '.ODDDDDDDDDDDDO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
  '................',
];

const ITEM_STONE_BRICK_PALETTE: PaletteMap = {
  O: '#141922',
  H: '#b6c2d1',
  M: '#8391a3',
  S: '#5b6778',
  D: '#38414f',
};

const ITEM_STONE_BRICK_GRID: readonly string[] = [
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OHHHHHOMMMMMHO.',
  '.OMMMMMOSSSSSMO.',
  '.ODDDDDDDDDDDDO.',
  '.OMMMOHHHHHHMOO.',
  '.OSSSOMMMMMMSOO.',
  '.ODDDDDDDDDDDDO.',
  '.OHHHHHHHOHHMOO.',
  '.OMMMMMMMOSSSOO.',
  '.ODDDDDDDDDDDDO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
  '................',
];

const ITEM_GLASS_PALETTE: PaletteMap = {
  O: '#2c4c63',
  W: '#f0f9ff',
  L: '#bae6fd',
  C: '#7dd3fc',
  B: '#38bdf8',
};

const ITEM_GLASS_GRID: readonly string[] = [
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OLLLLLLLLLLLLO.',
  '.OLWWLLLLLLLLCO.',
  '.OLWLLCCLLLLLCO.',
  '.OLLLWWLLCCLLCO.',
  '.OLLLWLLWWLLLCO.',
  '.OLLLLLLWLLCCCO.',
  '.OLLLLLLLLWWCCO.',
  '.OCCLLLLLLWCCBO.',
  '.OBBBBBBBBBBBBO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
  '................',
];

const COPPER_INGOT_PALETTE: PaletteMap = {
  O: '#1f100b',
  H: '#fdba74',
  M: '#ea580c',
  S: '#b45309',
  D: '#7c2d12',
};

const IRON_INGOT_PALETTE: PaletteMap = {
  O: '#141924',
  H: '#f1f5f9',
  M: '#cbd5e1',
  S: '#94a3b8',
  D: '#475569',
};

const FIRE_IRON_INGOT_PALETTE: PaletteMap = {
  O: '#1a0c0e',
  H: '#fef08a',
  M: '#f97316',
  S: '#dc2626',
  D: '#7f1d1d',
};

const ITEM_INGOT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '.....OOOOOO.....',
  '....OHHHHHMO....',
  '...OHHHMMMMMO...',
  '..OHHMMMMMMSSO..',
  '.OHMMMMMMSSSSDO.',
  '.OMMMMMSSSSSDDO.',
  '.OSSSSSSDDDDDDO.',
  '..OODDDDDDDDOO..',
  '...OOOOOOOOOO...',
  '................',
  '................',
  '................',
  '................',
];

const ITEM_FABRIC_PALETTE: PaletteMap = {
  O: '#1c1926',
  H: '#f8fafc',
  L: '#e2e8f0',
  M: '#cbd5e1',
  S: '#94a3b8',
  A: '#f59e0b',
};

const ITEM_FABRIC_GRID: readonly string[] = [
  '................',
  '................',
  '...OOOOOOOOOO...',
  '..OHHHHHHHHLLO..',
  '.OHLLLLLLLLLLMO.',
  '.OLLAALLLLAALMO.',
  '.OLMMMMMMMMMMMO.',
  '.OMMSSSSSSSSMMO.',
  '..OOMMMMMMMMOO..',
  '..OOHHHHHHHHOO..',
  '..OOLLLLLLLLOO..',
  '..OOMMMMMMMMOO..',
  '...OOOOOOOOOO...',
  '................',
  '................',
  '................',
];

const WOODEN_SWORD_PALETTE: PaletteMap = {
  O: '#1a110b',
  H: '#e0b075',
  M: '#b37b42',
  D: '#734822',
  G: '#94a3b8',
};

const IRON_SWORD_PALETTE: PaletteMap = {
  O: '#121824',
  H: '#f8fafc',
  M: '#cbd5e1',
  D: '#64748b',
  G: '#f59e0b',
};

const FIRE_IRON_SWORD_PALETTE: PaletteMap = {
  O: '#1c0c10',
  H: '#fef08a',
  M: '#f97316',
  D: '#b91c1c',
  G: '#fbbf24',
};

const ITEM_SWORD_GRID: readonly string[] = [
  '............OOO.',
  '...........OHHO.',
  '..........OHHMO.',
  '.........OHHMO..',
  '........OHHMO...',
  '.......OHHMO....',
  '......OHHMO.....',
  '.....OHHMO......',
  '...OOHHMO.......',
  '..OGGGMO........',
  '...OGGGO........',
  '...ODOGO........',
  '..ODDO.O........',
  '.ODDO...........',
  '.OOO............',
  '................',
];

const IRON_PICKAXE_PALETTE: PaletteMap = {
  O: '#121824',
  H: '#f1f5f9',
  W: '#a67442',
  D: '#6b421f',
  B: '#cbd5e1',
  S: '#64748b',
};

const ANCIENT_STAFF_PALETTE: PaletteMap = {
  O: '#141224',
  W: '#7c5230',
  D: '#4a2e19',
  G: '#fbbf24',
  C: '#38bdf8',
  L: '#e0f2fe',
  P: '#c084fc',
};

const ITEM_ANCIENT_STAFF_GRID: readonly string[] = [
  '..........OOOO..',
  '.........OPLLO..',
  '........OPCCLLO.',
  '........OPCCPO..',
  '........OOGGOO..',
  '.......OGGWGO...',
  '......OOWWDO....',
  '.....OOWWDO.....',
  '....OOWWDO......',
  '...OOWWDO.......',
  '..OOWWDO........',
  '..OWWDO.........',
  '.OOWDO..........',
  '.OGDO...........',
  '.OOO............',
  '................',
];

const HEALTH_POTION_PALETTE: PaletteMap = {
  O: '#1a0f18',
  C: '#b07b42',
  G: '#e0f2fe',
  L: '#fda4af',
  M: '#ef4444',
  D: '#991b1b',
};

const MANA_POTION_PALETTE: PaletteMap = {
  O: '#0f1424',
  C: '#b07b42',
  G: '#e0f2fe',
  L: '#93c5fd',
  M: '#3b82f6',
  D: '#1d4ed8',
};

const FIRE_RESIST_POTION_PALETTE: PaletteMap = {
  O: '#1f120b',
  C: '#b07b42',
  G: '#fef3c7',
  L: '#fde047',
  M: '#f97316',
  D: '#c2410c',
};

const ITEM_POTION_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '......OCCO......',
  '.....OOGGOO.....',
  '......OGGO......',
  '.....OGGGGO.....',
  '....OGGGGGGO....',
  '...OGLLLLLLGO...',
  '...OMMMMMMMMO...',
  '...OMMLMMMMMO...',
  '...OMMMMMMMMO...',
  '...ODDDDDDDDO...',
  '....ODDDDDDO....',
  '.....OOOOOO.....',
  '................',
  '................',
];

const WOVEN_BANNER_PALETTE: PaletteMap = {
  O: '#181320',
  W: '#b87d44',
  G: '#f59e0b',
  R: '#e11d48',
  L: '#fb7185',
  D: '#881337',
};

const ITEM_WOVEN_BANNER_GRID: readonly string[] = [
  '................',
  '..OOOOOOOOOOOO..',
  '.OWWWWWWWWWWWWO.',
  '..OOORRRRRROOO..',
  '....ORLGGGLRO...',
  '....ORLGGGLRO...',
  '....ORRRRRRRO...',
  '....ORRRRRRRO...',
  '....ORGGGGGRO...',
  '....ORRRRRRRO...',
  '....ODDDDDDDO...',
  '....ODD..ODDO...',
  '....OD....DDO...',
  '....O......OO...',
  '................',
  '................',
];

const IRON_SPEAR_PALETTE: PaletteMap = {
  O: '#121824',
  H: '#f8fafc',
  M: '#cbd5e1',
  S: '#64748b',
  W: '#a67442',
  D: '#6e4522',
  G: '#f59e0b',
};

const ITEM_IRON_SPEAR_GRID: readonly string[] = [
  '...........OOOO.',
  '..........OHHMO.',
  '.........OHHSMO.',
  '........OHMSMO..',
  '........OOGGO...',
  '.......OOWDO....',
  '......OOWDO.....',
  '.....OOWDO......',
  '....OOWDO.......',
  '...OOWDO........',
  '..OOWDO.........',
  '.OOWDO..........',
  '.OWDO...........',
  '.ODO............',
  '.OO.............',
  '................',
];

const WOODEN_BOW_PALETTE: PaletteMap = {
  O: '#1a110b',
  H: '#d9a166',
  W: '#a36b38',
  D: '#6e4522',
  S: '#e2e8f0',
  G: '#f59e0b',
};

const ITEM_WOODEN_BOW_GRID: readonly string[] = [
  '................',
  '....OOOO........',
  '...OHHWOO.......',
  '..OHWDO.OS......',
  '..OWDO...OS.....',
  '..OWO.....OS....',
  '..OGO......OS...',
  '..OGO.......OS..',
  '..OGO......OS...',
  '..OWO.....OS....',
  '..OWDO...OS.....',
  '..OHWDO.OS......',
  '...OHHWOO.......',
  '....OOOO........',
  '................',
  '................',
];

const APPRENTICE_STAFF_PALETTE: PaletteMap = {
  O: '#141526',
  W: '#9c6838',
  D: '#5e3a1c',
  G: '#fbbf24',
  C: '#38bdf8',
  L: '#e0f2fe',
  B: '#0284c7',
};

const ITEM_APPRENTICE_STAFF_GRID: readonly string[] = [
  '..........OOOO..',
  '.........OCLLO..',
  '........OCLLBO..',
  '........OBCBOO..',
  '........OOGGO...',
  '.......OOWDO....',
  '......OOWDO.....',
  '.....OOWDO......',
  '....OOWDO.......',
  '...OOWDO........',
  '..OOWDO.........',
  '.OOWDO..........',
  '.OWDO...........',
  '.ODO............',
  '.OO.............',
  '................',
];

const WOODEN_SHIELD_PALETTE: PaletteMap = {
  O: '#1a110b',
  M: '#94a3b8',
  H: '#e2e8f0',
  L: '#cf9658',
  W: '#9e6835',
  D: '#6e4522',
  G: '#f59e0b',
};

const ITEM_WOODEN_SHIELD_GRID: readonly string[] = [
  '................',
  '...OOOOOOOOOO...',
  '..OMHHHHHHHHMO..',
  '.OMLLLLLLLLLLMO.',
  '.OMWWLWWWWLWWMO.',
  '.OMWWLWGGLWWMOO.',
  '.OMWWLWGGLWWMO..',
  '.OMWWLWWWWLWWMO.',
  '.OMDDDWWWWDDDMO.',
  '..OMWWWWWWWWMO..',
  '..OMWDDDDDDWMO..',
  '...OMWWWWWWMO...',
  '....OMDDDDMO....',
  '.....OMMMMO.....',
  '......OOOO......',
  '................',
];

const PROJ_ARROW_PALETTE: PaletteMap = {
  O: '#141924',
  W: '#c98f55',
  D: '#754922',
  H: '#f8fafc',
  M: '#94a3b8',
  F: '#ef4444',
};

const PROJ_ARROW_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '.FF.......OO....',
  '..FF.....OHMO...',
  '..WWWWWWWHHHMO..',
  '..DDDDDDDMMMMO..',
  '..FF.....OMMO...',
  '.FF.......OO....',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const PROJ_CHARGED_ARROW_PALETTE: PaletteMap = {
  O: '#1a130b',
  W: '#fbbf24',
  D: '#d97706',
  H: '#fef9c3',
  M: '#38bdf8',
  F: '#f97316',
};

const PROJ_CHARGED_ARROW_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '.FF........OO...',
  '..FFF....OOHMO..',
  '..FWWWWWWWHHHMO.',
  '.FFHHHHHHHHHHHMO',
  '..FDDDDDDDMMMMO.',
  '..FFF....OOMMO..',
  '.FF........OO...',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const PROJ_STAFF_BOLT_PALETTE: PaletteMap = {
  W: '#f0f9ff',
  L: '#7dd3fc',
  C: '#38bdf8',
  B: '#0284c7',
};

const PROJ_STAFF_BOLT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '......BBBB......',
  '....BBCCCCBB....',
  '...BCLLWWLLCB...',
  '...BCLLWWLLCB...',
  '....BBCCCCBB....',
  '......BBBB......',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const PROJ_STAFF_ORB_PALETTE: PaletteMap = {
  W: '#faf5ff',
  L: '#e9d5ff',
  P: '#c084fc',
  C: '#38bdf8',
  D: '#7e22ce',
};

const PROJ_STAFF_ORB_GRID: readonly string[] = [
  '................',
  '................',
  '.....DDDDDD.....',
  '....DPPPPPPD....',
  '...DPLLLLLLPD...',
  '..DPLCCWWCCLPD..',
  '..DPLCWWWWCLPD..',
  '..DPLWWWWWWLPD..',
  '..DPLWWWWWWLPD..',
  '..DPLCWWWWCLPD..',
  '..DPLCCWWCCLPD..',
  '...DPLLLLLLPD...',
  '....DPPPPPPD....',
  '.....DDDDDD.....',
  '................',
  '................',
];

const TRAINING_DUMMY_PALETTE: PaletteMap = {
  O: '#1a110b',
  S: '#eab676',
  s: '#c98f4d',
  D: '#7c4d25',
  W: '#9e6835',
  R: '#dc2626',
  H: '#fef3c7',
  B: '#4a2b12',
};

const ENTITY_TRAINING_DUMMY_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OSSSSSSO....',
  '....OSsHSSsO....',
  '....OSSSSsSO....',
  '.....OODDOO.....',
  '..OOOOOOOOOOOO..',
  '.OWWWSSSSSSWWWO.',
  '..OOOSSRRSSOOO..',
  '....OSRHHRSsO...',
  '....OSSRRSsO....',
  '....OSSSSssO....',
  '.....OOWWOO.....',
  '......OWDO......',
  '......OWDO......',
  '....OOBBBBOO....',
  '....OOOOOOOO....',
];

// Phase 4.2 Spell Icons, Projectiles & 7 Status Effect Icons (16x16)
const SPELL_FIREBALL_PALETTE: PaletteMap = {
  O: '#240b08',
  D: '#b91c1c',
  R: '#ea580c',
  F: '#f97316',
  Y: '#fde047',
  W: '#fefce8',
};

const SPELL_FIREBALL_GRID: readonly string[] = [
  '................',
  '.........OO.....',
  '.......OORRO....',
  '......ORFFRRO...',
  '....OORFFYYFOO..',
  '...ORFFYYYYFFRO.',
  '..ORFFYYWWYYFRO.',
  '.ODFFYYWWWWYFFO.',
  '.ODRFFYYWWYYFDO.',
  '..ODRFFYYYYFFDO.',
  '..OODRFFFFFFDO..',
  '...OODRRFFRDO...',
  '....OODDRDDO....',
  '.....OOOOOO.....',
  '................',
  '................',
];

const PROJ_FIREBALL_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '......OOOOOO....',
  '....OORFFFFRO...',
  '..OORFFYYYYFFO..',
  '.ORFFYYWWWWYFFO.',
  'ODFFYYWWWWWWYFO.',
  'ODFFYYWWWWWWYFO.',
  '.ORFFYYWWWWYFFO.',
  '..OORFFYYYYFFO..',
  '....OORFFFFRO...',
  '......OOOOOO....',
  '................',
  '................',
  '................',
];

const SPELL_WATER_SHIELD_PALETTE: PaletteMap = {
  O: '#081b2e',
  D: '#0369a1',
  B: '#0ea5e9',
  C: '#38bdf8',
  L: '#bae6fd',
  W: '#f0f9ff',
};

const SPELL_WATER_SHIELD_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '...OOCCCCCCOO...',
  '..OCLLWWWWLLCO..',
  '.OCLWWCCCCWWLCO.',
  '.OCWCCBBBBCCWCO.',
  '.OBCBBLLLLBBCBO.',
  '.OBCBBLWWLBBCBO.',
  '.OBCBBLLLLBBCBO.',
  '.ODBBCBBBBCBBDO.',
  '..ODBBBBBBBBDO..',
  '...ODDBBBBDDO...',
  '....OODDDDOO....',
  '......OOOO......',
  '................',
  '................',
];

const SPELL_STONE_SPIKES_PALETTE: PaletteMap = {
  O: '#1a1510',
  D: '#574636',
  M: '#8c7258',
  L: '#c2a684',
  H: '#ede0cc',
  G: '#d97706',
};

const SPELL_STONE_SPIKES_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OHLO......',
  '......OLMO......',
  '...OO.OLMO..OO..',
  '..OHLOOLMO.OHLO.',
  '..OLMOOLMOOOLMO.',
  '..OLMOOMMDOLMMO.',
  '.OOMMDOMMDOMMDO.',
  '.OMMMDOMMDOMMDO.',
  '.ODDDDOMMDODDDO.',
  '.OOGGDDDDDDGGOO.',
  '.OGGGDDDDDDGGGO.',
  '.OOOOOOOOOOOOOO.',
  '................',
  '................',
];

const SPELL_WIND_BLADE_PALETTE: PaletteMap = {
  O: '#0f202e',
  D: '#0284c7',
  C: '#38bdf8',
  L: '#a5f3fc',
  W: '#f0fdfa',
};

const SPELL_WIND_BLADE_GRID: readonly string[] = [
  '................',
  '........OOOOO...',
  '......OOLLLLWO..',
  '....OOLLWWWWWO..',
  '...OLLWWCCCCLO..',
  '..OLWWCCDDCCLO..',
  '.OLWCCDO..OO....',
  '.OLWCCO.........',
  '.OLWCCO..OOO....',
  '..OLWCCOOLLWO...',
  '...OLLWWCCLO....',
  '....OOCCDDLO....',
  '......OOOO......',
  '................',
  '................',
  '................',
];

const PROJ_WIND_BLADE_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '.......OLLO.....',
  '........OLWO....',
  '.........OLWO...',
  '....OOO...OLWO..',
  '..OOLLLO...OWO..',
  '.OLLWWWLO..OWWO.',
  '.OLLWWWLO..OWWO.',
  '..OOLLLO...OWO..',
  '....OOO...OLWO..',
  '.........OLWO...',
  '........OLWO....',
  '.......OLLO.....',
  '......OOOO......',
  '................',
];

const STATUS_BURNING_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......ORRO......',
  '.....ORFFRO.....',
  '....ORFFYRO.....',
  '...ORFFYYFRO....',
  '...OFFYYWFFO....',
  '..ORFFYWWYFFO...',
  '..ORFFYWWYFFO...',
  '..ODFFYYYYFFO...',
  '...ODFFYYFDO....',
  '....ODFFFFDO....',
  '.....OODDOO.....',
  '......OOOO......',
  '................',
  '................',
];

const STATUS_WET_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OCCO......',
  '.....OCLLCO.....',
  '....OCLWWLCO....',
  '...OCLWWCCLCO...',
  '...OCLWCCCCCO...',
  '..OBCCCCBBBBBO..',
  '..OBCCCBBBBBB0..'.replace('0', 'O'),
  '..OBBBBBBBBBBO..',
  '..ODBBBBBBBBDO..',
  '...ODDBBBBDDO...',
  '....OODDDDOO....',
  '......OOOO......',
  '................',
  '................',
];

const STATUS_STUNNED_PALETTE: PaletteMap = {
  O: '#1f1608',
  D: '#b45309',
  G: '#f59e0b',
  Y: '#fde047',
  W: '#fefce8',
};

const STATUS_STUNNED_GRID: readonly string[] = [
  '................',
  '......OOOO......',
  '.....OYYYYO.....',
  '..OO.OYWWYO.OO..',
  '.OYYOOYGGYOOYYO.',
  '.OYWYO.OO.OYWYO.',
  '..OO........OO..',
  '....OO....OO....',
  '...OGGO..OGGO...',
  '....OOGGGGOO....',
  '......OYYO......',
  '.....OYWWYO.....',
  '......OYYO......',
  '.......OO.......',
  '................',
  '................',
];

const STATUS_KNOCKBACK_PALETTE: PaletteMap = {
  O: '#111827',
  D: '#0369a1',
  C: '#38bdf8',
  L: '#bae6fd',
  W: '#f8fafc',
};

const STATUS_KNOCKBACK_GRID: readonly string[] = [
  '................',
  '................',
  '........OOO.....',
  '........OLLO....',
  '.........OLWO...',
  '.OOOOOOOO.OLWO..',
  '.OCCCCLLLLOLWWO.',
  '.OLLLLWWWWWWWWWO',
  '.OLLLLWWWWWWWWWO',
  '.ODDDDCCCCOLWWO.',
  '.OOOOOOOO.OLWO..',
  '.........OLWO...',
  '........OLLO....',
  '........OOO.....',
  '................',
  '................',
];

const STATUS_SLOW_PALETTE: PaletteMap = {
  O: '#14172b',
  D: '#3730a3',
  M: '#6366f1',
  L: '#a5b4fc',
  W: '#e0e7ff',
};

const STATUS_SLOW_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OLLLLLLLL0...'.replace('0', 'O'),
  '...OOMMMMMMOO...',
  '....OOMMMMOO....',
  '.....OOMMOO.....',
  '......OOOO......',
  '......OYYO......'.replace(/Y/g, 'W'),
  '.....OOMMOO.....',
  '....OOMWWMMO....',
  '...OOMWWWWMMO...',
  '...ODDDDDDDDO...',
  '....OOOOOOOO....',
  '................',
  '................',
  '................',
];

const STATUS_POISONED_PALETTE: PaletteMap = {
  O: '#0b1f12',
  D: '#15803d',
  G: '#22c55e',
  L: '#86efac',
  W: '#f0fdf4',
};

const STATUS_POISONED_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '...OOGGGGGGOO...',
  '..OGGLLGGLLGGO..',
  '..OGGLWGGWLGGO..',
  '..OGGGGGGGGGGO..',
  '..OGGOOGGOOGGO..',
  '..OGGOOGGOOGGO..',
  '...OGGGDDGGGO...',
  '....OOGGGGGO....',
  '....OG.OG.GO....',
  '....OO.OO.OO....',
  '.......OO.......',
  '......OGLO......',
  '.......OO.......',
  '................',
];

// =========================================================================
// Phase 4.3: 7 Creature Loot Materials (16x16)
// =========================================================================
const ITEM_SLIME_GEL_PALETTE: PaletteMap = {
  O: '#0b2616',
  D: '#15803d',
  G: '#4ade80',
  L: '#bbf7d0',
  W: '#f0fdf4',
};

const ITEM_SLIME_GEL_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OGGO......',
  '.....OGLLGO.....',
  '....OGLWGGGO....',
  '...OGGLGGGGGO...',
  '..OGGGGGGGGGGO..',
  '..OGGGGGGGGGGO..',
  '..OGGGGGGGDGGO..',
  '..ODGGGGGGDDGO..',
  '..ODDDGGGGDDDO..',
  '...ODDDDDDDDO...',
  '....OOOOOOOO....',
  '................',
  '................',
  '................',
];

const ITEM_WOLF_PELT_PALETTE: PaletteMap = {
  O: '#18181b',
  D: '#52525b',
  M: '#94a3b8',
  L: '#cbd5e1',
  W: '#f1f5f9',
};

const ITEM_WOLF_PELT_GRID: readonly string[] = [
  '................',
  '...OO......OO...',
  '..OMMO....OMMO..',
  '..OMMMOOOOOMMO..',
  '...OMMLWWLMMO...',
  '...OMMLLLLMMO...',
  '..OMMMLLLLMMMO..',
  '..OMMMMMMMMMMO..',
  '..ODMMLLLLMMDO..',
  '..ODMMMMMMMMDO..',
  '...ODDDDDDDDO...',
  '..ODDO.OO.ODDO..',
  '..OOO..OO..OOO..',
  '................',
  '................',
  '................',
];

const ITEM_GOBLIN_LEATHER_PALETTE: PaletteMap = {
  O: '#24140a',
  D: '#713f12',
  M: '#a16207',
  L: '#ca8a04',
  S: '#d97706',
};

const ITEM_GOBLIN_LEATHER_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OMLLLLLLMO...',
  '..OMMLMMMMMLMO..',
  '..OMMMMSMMMMMO..',
  '..OMMMMMMMMMMO..',
  '..ODMMMMMMMMDO..',
  '..ODMMMSMMMMDO..',
  '..ODMMMMMMMMDO..',
  '...ODDDDDDDDO...',
  '..ODDDM..MDDDO..',
  '..OOOO....OOOO..',
  '................',
  '................',
  '................',
  '................',
];

const ITEM_GOBLIN_TOOTH_PALETTE: PaletteMap = {
  O: '#1e1b18',
  D: '#a8a29e',
  M: '#e7e5e4',
  L: '#fafaf9',
  G: '#fbbf24',
};

const ITEM_GOBLIN_TOOTH_GRID: readonly string[] = [
  '................',
  '..........OOO...',
  '.........OGGGO..',
  '........OMLLMO..',
  '.......OMLLLMO..',
  '......OMLLLMMO..',
  '.....OMLLMMMO...',
  '....OMLLMMDO....',
  '...OMLLMMDO.....',
  '...OMLMMDO......',
  '..OMLMMDO.......',
  '..OMMMDO........',
  '..OMMDO.........',
  '..ODDO..........',
  '...OO...........',
  '................',
];

const ITEM_SPIDER_SILK_PALETTE: PaletteMap = {
  O: '#1e1b2e',
  D: '#94a3b8',
  M: '#cbd5e1',
  L: '#e2e8f0',
  W: '#ffffff',
};

const ITEM_SPIDER_SILK_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OLLLLLLLLO...',
  '..OLWWLMMWWLLO..',
  '..OLMWLLWWMLMO..',
  '..OMMLLWWLLMMO..',
  '..OLWWLMMLLWLO..',
  '..OLMMWWLLMMDO..',
  '..ODLLMMWWLLDO..',
  '...ODMMMMMMDO...',
  '....OOOOOOOO....',
  '......O..O......',
  '.....O....O.....',
  '....O......O....',
  '................',
  '................',
];

const ITEM_SHADOW_ESSENCE_PALETTE: PaletteMap = {
  O: '#0f0720',
  D: '#4c1d95',
  M: '#7c3aed',
  L: '#c084fc',
  W: '#f3e8ff',
};

const ITEM_SHADOW_ESSENCE_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OMMO......',
  '.....OMLLMO.....',
  '....OMLWWLMO....',
  '...OMLWWWWLMO...',
  '...OMLLWWLLMO...',
  '..ODMMLLLLMMDO..',
  '..ODMMMMMMMMDO..',
  '...ODMMMMMMDO...',
  '....ODDDDDDO....',
  '.....OODDOO.....',
  '......OMMO......',
  '.......OO.......',
  '................',
  '................',
];

const ITEM_STORM_SHARD_PALETTE: PaletteMap = {
  O: '#082032',
  D: '#0284c7',
  M: '#38bdf8',
  L: '#a5f3fc',
  W: '#ffffff',
};

const ITEM_STORM_SHARD_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OMMO......',
  '.....OMLLMO.....',
  '....OMLWWLMO....',
  '...OMLLWWLLMO...',
  '..OMMLLWWLLMMO..',
  '..ODMMLLLLMMDO..',
  '...ODMMLLMMDO...',
  '....ODMMMMDO....',
  '.....ODMMDO.....',
  '......ODDO......',
  '.......OO.......',
  '................',
  '................',
  '................',
];

// =========================================================================
// Phase 4.3: 3 Enemy Projectiles (16x16)
// =========================================================================
const PROJ_WATER_BOLT_PALETTE: PaletteMap = {
  O: '#082f49',
  D: '#0284c7',
  M: '#38bdf8',
  L: '#bae6fd',
  W: '#ffffff',
};

const PROJ_WATER_BOLT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '......OOOOOO....',
  '....OOMMLLLLOO..',
  '..OODMMLLWWLLMO.',
  '.ODDDMLLWWWWLMO.',
  '.ODDDMLLWWWWLMO.',
  '..OODMMLLWWLLMO.',
  '....OOMMLLLLOO..',
  '......OOOOOO....',
  '................',
  '................',
  '................',
  '................',
];

const PROJ_MAGMA_BOLT_PALETTE: PaletteMap = {
  O: '#290a04',
  D: '#991b1b',
  M: '#ea580c',
  L: '#facc15',
  W: '#fef9c3',
};

const PROJ_MAGMA_BOLT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '.....OOOOOOO....',
  '...OODMMMMMMOO..',
  '..ODMMLLLLLLMMO.',
  '.ODMMLLWWWWLLMO.',
  '.ODMMLLWWWWLLMO.',
  '.ODMMLLWWWWLLMO.',
  '..ODMMLLLLLLMMO.',
  '...OODMMMMMMOO..',
  '.....OOOOOOO....',
  '................',
  '................',
  '................',
  '................',
];

const PROJ_STORM_BOLT_PALETTE: PaletteMap = {
  O: '#0c1c30',
  D: '#0369a1',
  M: '#22d3ee',
  L: '#e0f2fe',
  W: '#ffffff',
};

const PROJ_STORM_BOLT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '........OOO.....',
  '......OOMMLO....',
  '....OOMLLWWLO...',
  '..OOMLLWWWWLLO..',
  '.ODMMWWWWWWLLMO.',
  '..OOMLLWWWWLLO..',
  '....OOMLLWWLO...',
  '......OOMMLO....',
  '........OOO.....',
  '................',
  '................',
  '................',
  '................',
];

// =========================================================================
// Phase 4.3: 13 Core Enemy Sprites (16x16)
// =========================================================================
const ENEMY_FOREST_SLIME_PALETTE: PaletteMap = {
  O: '#0b2616',
  D: '#15803d',
  M: '#22c55e',
  L: '#86efac',
  W: '#f0fdf4',
  E: '#0f172a',
};

const ENEMY_FOREST_SLIME_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '................',
  '.....OOOOOO.....',
  '...OOMMMMMMOO...',
  '..OMMLLMMLLMMO..',
  '..OMLWWMMLLMMO..',
  '.OMMMMMMMMMMMMO.',
  '.OMMMEEMMMMEEMO.',
  '.OMMMEEMMMMEEMO.',
  '.OMMMMMMMMMMMMO.',
  '.ODMMMMMMMMMMDO.',
  '.ODDDDDDDDDDDDO.',
  '..OOOOOOOOOOOO..',
  '................',
];

const ENEMY_WOLF_PALETTE: PaletteMap = {
  O: '#18181b',
  D: '#475569',
  M: '#94a3b8',
  L: '#e2e8f0',
  E: '#facc15',
  N: '#0f172a',
};

const ENEMY_WOLF_GRID: readonly string[] = [
  '................',
  '................',
  '.........OO.OO..',
  '........OMMOMMO.',
  '........OMMMMMO.',
  '....OOOOOMMEMMO.',
  '..OOMMMMMMMLMNO.',
  '.ODMMMMMMMMLLOO.',
  '.ODMMLLLLMMMMO..',
  '.ODMMMMMMMMMDO..',
  '..ODDDDDDDDDO...',
  '..ODDO...ODDO...',
  '..ODDO...ODDO...',
  '..OOMO...OOMO...',
  '..OOOO...OOOO...',
  '................',
];

const ENEMY_GOBLIN_PALETTE: PaletteMap = {
  O: '#141a0d',
  D: '#3f6212',
  M: '#65a30d',
  L: '#a3e635',
  E: '#ef4444',
  C: '#78350f',
  S: '#94a3b8',
};

const ENEMY_GOBLIN_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '.OOOMMLLLLMMOOO.',
  '.OOMMMMMMMMMMOO.',
  '...OMEMMMMEMO...',
  '...OMMMMMMMMO...',
  '....ODMMMMDO....',
  '...OCCCCCCCCO.S.',
  '..OMCCCCCCCCO.S.',
  '..OMCCCCCCCCOSS.',
  '...OCCCCCCCCO...',
  '....OCC..CCO....',
  '....OMM..MMO....',
  '....ODD..DDO....',
  '...OOOO..OOOO...',
  '................',
];

const ENEMY_CAVE_SPIDER_PALETTE: PaletteMap = {
  O: '#0f0a1a',
  D: '#3b0764',
  M: '#6b21a8',
  L: '#a855f7',
  E: '#ef4444',
};

const ENEMY_CAVE_SPIDER_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '....OOOOOOOO....',
  '..OOMMLLLLMMOO..',
  '.OMMMMMMMMMMMMO.',
  '.OMMMMEMMEMMMMO.',
  'OOMMMMEEEMEMMMOO',
  'O.ODMMMMMMMMDO.O',
  'O.O.ODDDDDDO.O.O',
  'O.O..O.OO.O..O.O',
  'O....O....O....O',
  '.....O....O.....',
  '................',
  '................',
  '................',
];

const ENEMY_FIRE_SLIME_PALETTE: PaletteMap = {
  O: '#2e0b05',
  D: '#b91c1c',
  M: '#f97316',
  L: '#fde047',
  W: '#fef9c3',
  E: '#1c0a00',
};

const ENEMY_FIRE_SLIME_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OLLO......',
  '....OOMLLMOO....',
  '...OMMLLLLMMO...',
  '..OMMLWWMMLLMO..',
  '..OMMMMMMMMMMO..',
  '.OMMMMEEMMEEMMO.',
  '.OMMMMEEMMEEMMO.',
  '.OMMMMMMMMMMMMO.',
  '.ODMMMMMMMMMMDO.',
  '.ODDDMMMMMMDDDO.',
  '.ODDDDDDDDDDDDO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
];

const ENEMY_WATER_ELEMENTAL_PALETTE: PaletteMap = {
  O: '#082f49',
  D: '#0284c7',
  M: '#38bdf8',
  L: '#bae6fd',
  W: '#ffffff',
  E: '#0f172a',
};

const ENEMY_WATER_ELEMENTAL_GRID: readonly string[] = [
  '.......OO.......',
  '......OLLO......',
  '.....OLWWLO.....',
  '....OMLLLLMO....',
  '...OMMMLLMMMO...',
  '...OMMEEMMEMO...',
  '...OMMMMMMMMO...',
  '..ODMMLLLLMMDO..',
  '..ODMMMMMMMMDO..',
  '..OOMMMMMMMMOO..',
  '...OOMMMMMMOO...',
  '....ODMMMMDO....',
  '.....ODMMDO.....',
  '....O..OO..O....',
  '...O........O...',
  '................',
];

const ENEMY_ROCK_GOLEM_PALETTE: PaletteMap = {
  O: '#1c1917',
  D: '#57534e',
  M: '#78716c',
  L: '#a8a29e',
  E: '#f59e0b',
};

const ENEMY_ROCK_GOLEM_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '...OMMLLLLMMO...',
  '..OMMMMMMMMMMO..',
  '..OMMEEMMMEMMO..',
  '..ODMMMMMMMMDO..',
  '.OODDDDDDDDDDOO.',
  'OMMMLLLLLLLLMMMO',
  'OMMMMMMMMMMMMMMO',
  'OMMDDMMMMMMDDMMO',
  'ODDDDDMMMMDDDDDO',
  'OODDDMMMMMMDDDOO',
  '..OOODDDDDDOOO..',
  '...ODDD..DDDO...',
  '...ODDD..DDDO...',
  '..OOOOO..OOOOO..',
  '................',
];

const ENEMY_WIND_FAIRY_PALETTE: PaletteMap = {
  O: '#0b2533',
  D: '#0891b2',
  M: '#22d3ee',
  L: '#a5f3fc',
  W: '#ecfeff',
  E: '#0f172a',
};

const ENEMY_WIND_FAIRY_GRID: readonly string[] = [
  '................',
  '..OOO......OOO..',
  '.OLWWO....OWWLO.',
  '.OLWWLOOOOLWWLO.',
  '..OLWMMLLMMWLO..',
  '...OMMLLLLMMO...',
  '..OLMMEMMEMMLO..',
  '.OLWWMMMMMMWWLO.',
  '..OOOMMMMMMOOO..',
  '.....OMLLMO.....',
  '....OOMMMMOO....',
  '.....ODMMDO.....',
  '......ODDO......',
  '.......OO.......',
  '................',
  '................',
];

const ENEMY_SHADOW_WOLF_PALETTE: PaletteMap = {
  O: '#090612',
  D: '#312e81',
  M: '#4f46e5',
  L: '#818cf8',
  E: '#f43f5e',
  W: '#c7d2fe',
};

const ENEMY_SHADOW_WOLF_GRID: readonly string[] = [
  '................',
  '.........OO.OO..',
  '........OMMOMMO.',
  '.......OOMMMMMO.',
  '...OOOOOOMMEMMO.',
  '..ODMMMMMMMLMMO.',
  '.ODMMMMLLLLWWOO.',
  '.ODMMLLLLMMMMO..',
  '.ODDDDDDDDDDDO..',
  '..ODDDDDDDDDO...',
  '..ODDO...ODDO...',
  '..ODDO...ODDO...',
  '..OOMO...OOMO...',
  '..OOOO...OOOO...',
  '................',
  '................',
];

const ENEMY_NIGHT_BAT_PALETTE: PaletteMap = {
  O: '#0c0814',
  D: '#4c1d95',
  M: '#7e22ce',
  L: '#c084fc',
  E: '#ef4444',
};

const ENEMY_NIGHT_BAT_GRID: readonly string[] = [
  '................',
  '................',
  '......O..O......',
  '.OO...OOOO...OO.',
  'OMMO.OMMMMO.OMMO',
  'OMMMOOMEMMOOMMMO',
  'ODMMMMMMMMMMMMDO',
  '.ODMMMLMMMLMMDO.',
  '..ODDDDDDDDDDO..',
  '...OOD.OO.DOO...',
  '.......OO.......',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const ENEMY_DARK_SKELETON_PALETTE: PaletteMap = {
  O: '#0f172a',
  D: '#64748b',
  M: '#cbd5e1',
  L: '#f8fafc',
  E: '#a855f7',
  C: '#334155',
};

const ENEMY_DARK_SKELETON_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '...OMMLLLLMMO...',
  '...OMLLLLLLMO...',
  '...OMEMMMMEMO...',
  '...OMMMOOMMMO...',
  '....OMMMMMMO....',
  '...OCCCCCCCCO...',
  '..OMOMLMLMLOMO..',
  '..OMOMMMMMMOMO..',
  '...OOMLLLLMO....',
  '....OCCCCCCOO...',
  '....OMM..MMO....',
  '....OMM..MMO....',
  '....ODD..DDO....',
  '...OOOO..OOOO...',
  '................',
];

const ENEMY_MAGMA_GOLEM_PALETTE: PaletteMap = {
  O: '#1a0a06',
  D: '#44403c',
  M: '#57534e',
  F: '#f97316',
  L: '#fde047',
  E: '#fef08a',
};

const ENEMY_MAGMA_GOLEM_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '...OMMFFFFMMO...',
  '..OMMFFLLFFMMO..',
  '..OMMEEMMMEMMO..',
  '..ODMMFFFFMMDO..',
  '.OODDDFFFFDDDOO.',
  'OMMMFFLLLLFFMMMO',
  'OMMMFFMMMMFFMMMO',
  'OMMDDFFFFFFDDMMO',
  'ODDDDDFFFFDDDDDO',
  'OODDDMMMMMMDDDOO',
  '..OOODDDDDDOOO..',
  '...ODDF..FDDO...',
  '...ODDD..DDDO...',
  '..OOOOO..OOOOO..',
  '................',
];

const ENEMY_STORM_CREATURE_PALETTE: PaletteMap = {
  O: '#081b2e',
  D: '#0369a1',
  M: '#38bdf8',
  L: '#bae6fd',
  W: '#ffffff',
  E: '#fde047',
};

const ENEMY_STORM_CREATURE_GRID: readonly string[] = [
  '......OOOO......',
  '....OOMLLLMO....',
  '..OOMLLWWLLMOO..',
  '.OMMLLWWWWLLMMO.',
  '.OMMMEEMMMEMMMO.',
  'OOMMMMMMMMMMMMOO',
  'ODMMLLLLLLLLMMDO',
  '.ODMMWWLLWWMMDO.',
  '..ODMMMMMMMMDO..',
  '...OOMMLLMMOO...',
  '....OOMMMMOO....',
  '...O..OLLO..O...',
  '..O....OO....O..',
  '.......O........',
  '................',
  '................',
];

// Phase 5.1 Boss Altar, Trophy, Tier-2 Anvil & Boss Item Icons (16x16)
const ANCIENT_ALTAR_PALETTE: PaletteMap = {
  O: '#0f1612',
  S: '#6b756b',
  s: '#4a534c',
  d: '#2f3833',
  G: '#4ade80',
  g: '#16a34a',
  L: '#bbf7d0',
  M: '#3f6212',
};

const TILE_ANCIENT_ALTAR_GRID: readonly string[] = [
  '......OOOO......',
  '.....OGLLGO.....',
  '....OGGLLGGO....',
  '.....OggggO.....',
  '..OOOOOOOOOOOO..',
  '.OSSSSGGGGSSSSO.',
  '.OsMMsggggsMMsO.',
  '..OOOssssssOOO..',
  '....OdsGsdO.....',
  '....OdsGsdO.....',
  '...OdsgGGsdO....',
  '...OdsgGGsdO....',
  '..OOssssssOO....',
  '.OSSSSssssSSSO..',
  'OddddddddddddddO',
  'OOOOOOOOOOOOOOOO',
];

const ROOT_TROPHY_PALETTE: PaletteMap = {
  O: '#140f0a',
  W: '#7c4a21',
  w: '#573114',
  G: '#f59e0b',
  g: '#b45309',
  L: '#fef08a',
  E: '#4ade80',
  B: '#3f2511',
};

const TILE_ROOT_GUARDIAN_TROPHY_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OGGGGGGGGO...',
  '..OGLWBBBBWLGO..',
  '..OGWBEBBBEWGO..',
  '..OGWBBBBBBWGO..',
  '..OGwBWGgBWwGO..',
  '..OGwwWWWWwwGO..',
  '...OGwwwwwwGO...',
  '....OOGGGGOO....',
  '......OGGO......',
  '.....OGLLGO.....',
  '....OggggggO....',
  '...OwwwwwwwwO...',
  '..OggggggggggO..',
  '..OOOOOOOOOOOO..',
];

const ADVANCED_ANVIL_PALETTE: PaletteMap = {
  O: '#0b101b',
  L: '#e0f2fe',
  C: '#38bdf8',
  c: '#0284c7',
  S: '#94a3b8',
  s: '#475569',
  d: '#1e293b',
  G: '#facc15',
};

const TILE_ADVANCED_ANVIL_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '..OOOOOOOOOOOO..',
  '.OLLLLLCCCCLLLO.',
  'OSSSSSSccccSSSSO',
  'OsssssCGCCcssssO',
  '.OOdddddddddddOO',
  '...OOOsssssOOO..',
  '.....OdCCsdO....',
  '.....OdsssdO....',
  '....OdsCCssdO...',
  '...OsssssssssO..',
  '..OddddCCdddddO.',
  '.OSSSSSSSSSSSSSO',
  '.OOOOOOOOOOOOOOO',
];

const ROOT_SEAL_PALETTE: PaletteMap = {
  O: '#0f1612',
  B: '#713f12',
  b: '#422006',
  G: '#4ade80',
  g: '#15803d',
  L: '#dcfce7',
  Y: '#facc15',
};

const ITEM_ROOT_SEAL_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '...OOBBBBBBOO...',
  '..OBbGGGGGGbBO..',
  '.OBbGgLLLLgGbBO.',
  '.OBGGLYYYYLGGBO.',
  '.OBGGLYGGYLGGBO.',
  '.OBGGLYYYYLGGBO.',
  '.OBbGgLLLLgGbBO.',
  '..OBbGGGGGGbBO..',
  '...OOBbggbBOO...',
  '....OOBbbBOO....',
  '.....OObBOO.....',
  '......OOOO......',
  '................',
  '................',
];

const ROOT_FRAGMENT_PALETTE: PaletteMap = {
  O: '#140f0a',
  B: '#7c4a21',
  b: '#573114',
  d: '#3b210d',
  G: '#4ade80',
  g: '#16a34a',
  L: '#bbf7d0',
};

const ITEM_ANCIENT_ROOT_FRAGMENT_GRID: readonly string[] = [
  '................',
  '.........OOO....',
  '........OBBBO...',
  '.......OBbGBO...',
  '......OBbGLBO...',
  '....OOOBbGBO....',
  '...OBBBbGGbO....',
  '..OBbGBbggBO....',
  '..OBGLbBbbO.....',
  '..OBbGBbBO......',
  '...OOBbbBO......',
  '....OBbdBO......',
  '...OBbdBO.......',
  '..OdddBO........',
  '..OOOOO.........',
  '................',
];

const GUARDIAN_BARK_PALETTE: PaletteMap = {
  O: '#140e09',
  B: '#854d0e',
  b: '#5c3309',
  d: '#3b1f05',
  M: '#65a30d',
  m: '#3f6212',
  G: '#bef264',
};

const ITEM_GUARDIAN_BARK_GRID: readonly string[] = [
  '................',
  '....OOOOOOOO....',
  '...OMMGGMMMMO...',
  '..OmmBbbbbBmmO..',
  '..OBbBddddBbBO..',
  '..OBbBbbbbBbBO..',
  '..OBdBmmmmBdBO..',
  '..OBbBbbbbBbBO..',
  '..OBbBddddBbBO..',
  '..OBdBbbbbBdBO..',
  '..OBbBbbbbBbBO..',
  '..OBbBddddBbBO..',
  '...OBbBbbBbBO...',
  '....OOBbbBOO....',
  '......OOOO......',
  '................',
];

const GUARDIAN_CHARM_PALETTE: PaletteMap = {
  O: '#120e17',
  Y: '#facc15',
  y: '#ca8a04',
  G: '#4ade80',
  g: '#15803d',
  L: '#ecfccb',
  E: '#84cc16',
};

const ITEM_GUARDIAN_HEART_CHARM_GRID: readonly string[] = [
  '......OOOO......',
  '.....OY..YO.....',
  '.....OY..YO.....',
  '....OOYYYYOO....',
  '...OYGGEEGGYO...',
  '..OYGLLGLLGGYO..',
  '..OYGLLLLGGGYO..',
  '..OYGGLLGGGGYO..',
  '..OYgGGGGGGgYO..',
  '...OYgGGGGgYO...',
  '....OYgGGgYO....',
  '.....OYggYO.....',
  '......OYYO......',
  '.......OO.......',
  '................',
  '................',
];

const ROOT_BLADE_PALETTE: PaletteMap = {
  O: '#0d140e',
  L: '#d9f99d',
  G: '#84cc16',
  g: '#4d7c0f',
  E: '#4ade80',
  B: '#7c4a21',
  b: '#4a2b11',
  Y: '#facc15',
};

const ITEM_ROOT_GUARDIAN_BLADE_GRID: readonly string[] = [
  '............OOO.',
  '...........OLLO.',
  '..........OLGLO.',
  '.........OLGELO.',
  '........OLGEgO..',
  '.......OLGEgO...',
  '......OLGEgO....',
  '.....OLGEgO.....',
  '....OLGEgO......',
  '..OOYGGgO.......',
  '.OYYBBYO........',
  '..OOBbOO........',
  '...OBbO.........',
  '..OBbO..........',
  '.OYYO...........',
  '.OOO............',
];

// Phase 5.2 Elemental Guardian Trophies, Seals, Cores, Equipment & Ancient Balance Seal (16x16)
const ELEMENTAL_TROPHY_GRID: readonly string[] = [
  '....OOOOOOOO....',
  '...OYYYYYYYYO...',
  '..OYYCYYYYCYYO..',
  '.OYYCCYYYYCCYYO.',
  '.OYOYYCCCCYYOYO.',
  '.OYOYYCCCCYYOYO.',
  '..OOYYYCCYYYOO..',
  '...OYYYYYYYYO...',
  '....OYYddYYO....',
  '.....OYYYYO.....',
  '.....OYddYO.....',
  '....OOYddYOO....',
  '...OYYYYYYYYO...',
  '..OYYddddddYYO..',
  '..OOOOOOOOOOOO..',
  '................',
];

const FIRE_TROPHY_PALETTE: PaletteMap = {
  O: '#1a0a06',
  Y: '#fb923c',
  d: '#9a3412',
  C: '#fef08a',
};

const WATER_TROPHY_PALETTE: PaletteMap = {
  O: '#082032',
  Y: '#22d3ee',
  d: '#0e7490',
  C: '#e0f2fe',
};

const EARTH_TROPHY_PALETTE: PaletteMap = {
  O: '#141a10',
  Y: '#a3e635',
  d: '#4d7c0f',
  C: '#fef08a',
};

const AIR_TROPHY_PALETTE: PaletteMap = {
  O: '#0c1a2e',
  Y: '#7dd3fc',
  d: '#0284c7',
  C: '#f8fafc',
};

const PROJ_BOULDER_PALETTE: PaletteMap = {
  O: '#171411',
  D: '#44403c',
  M: '#78716c',
  L: '#a8a29e',
  G: '#84cc16',
};

const PROJ_BOULDER_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '...OOLLMMDOO....',
  '..OLLLMMMGDOO...',
  '..OLMMMMGGDDO...',
  '.OOLMMGGDDDDDO..',
  '.OOMMMGDDDDDDO..',
  '.OOMDDDDDDDDDO..',
  '..OODDDDDDDDO...',
  '..OODDDDDDDOO...',
  '...OODDDDDOO....',
  '....OOOOOOO.....',
  '................',
  '................',
  '................',
  '................',
];

const ELEMENTAL_SEAL_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '...OOBBBBBBOO...',
  '..OBBCCCCCCBBO..',
  '.OBBCGGGGGGCBBO.',
  '.OBCGHHGGHGCBBO.',
  'OBCGHWWWWWHGCBBO',
  'OBCGHWWWWWGGCBBO',
  'OBCGHWWWWWHGCBBO',
  'OBCGHGGWWGHGCBBO',
  '.OBCGHGGGGHCBBO.',
  '.OBBCGGGGGGCBBO.',
  '..OBBCCCCCCBBO..',
  '...OOBBBBBBOO...',
  '....OOBBBBOO....',
  '.....OOOOOO.....',
  '................',
];

const FIRE_SEAL_PALETTE: PaletteMap = {
  O: '#1c0904',
  B: '#7c2d12',
  C: '#ea580c',
  G: '#fb923c',
  H: '#fde047',
  W: '#fffbeb',
};

const WATER_SEAL_PALETTE: PaletteMap = {
  O: '#071b2c',
  B: '#155e75',
  C: '#0891b2',
  G: '#22d3ee',
  H: '#7dd3fc',
  W: '#f0f9ff',
};

const EARTH_SEAL_PALETTE: PaletteMap = {
  O: '#11190c',
  B: '#3f6212',
  C: '#65a30d',
  G: '#a3e635',
  H: '#d9f99d',
  W: '#fefce8',
};

const AIR_SEAL_PALETTE: PaletteMap = {
  O: '#0f172a',
  B: '#1d4ed8',
  C: '#38bdf8',
  G: '#bae6fd',
  H: '#e0f2fe',
  W: '#ffffff',
};

const ELEMENTAL_CORE_GRID: readonly string[] = [
  '......OOOO......',
  '.....OGGGGO.....',
  '....OGHHHHGO....',
  '...OGHWWWWHGO...',
  '..OGHWWCCWWHGO..',
  '.OGHWWCCCCWWHGO.',
  'OGHWWCCCCCCWWHGO',
  'OGHWWCCCCCCWWHGO',
  'OGHWWCCCCCCWWHGO',
  '.OGHWWCCCCWWHGO.',
  '..OGHWWCCWWHGO..',
  '...OGHWWWWHGO...',
  '....OGHHHHGO....',
  '.....OGGGGO.....',
  '......OOOO......',
  '................',
];

const FIRE_CORE_PALETTE: PaletteMap = {
  O: '#260804',
  G: '#dc2626',
  H: '#f97316',
  W: '#facc15',
  C: '#fffbeb',
};

const WATER_CORE_PALETTE: PaletteMap = {
  O: '#061a2e',
  G: '#0284c7',
  H: '#06b6d4',
  W: '#67e8f9',
  C: '#f0f9ff',
};

const EARTH_CORE_PALETTE: PaletteMap = {
  O: '#111c0c',
  G: '#4d7c0f',
  H: '#84cc16',
  W: '#bef264',
  C: '#fefce8',
};

const AIR_CORE_PALETTE: PaletteMap = {
  O: '#0c162b',
  G: '#2563eb',
  H: '#38bdf8',
  W: '#bae6fd',
  C: '#ffffff',
};

const WATER_SILVER_INGOT_PALETTE: PaletteMap = {
  O: '#0b1e2e',
  D: '#0e7490',
  M: '#38bdf8',
  L: '#bae6fd',
  W: '#f0f9ff',
};

const ITEM_WATER_SILVER_INGOT_GRID: readonly string[] = [
  '................',
  '................',
  '................',
  '....OOOOOOOO....',
  '...OLLLLWWWWO...',
  '..OLLMMMMWWLMO..',
  '.OLLMMMMMMLLDMO.',
  '.OMMMMMMMDDDDMO.',
  '.OMMMMDDDDDDDDO.',
  '.ODDDDDDDDDDDDO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const FIRE_HELM_PALETTE: PaletteMap = {
  O: '#1a0a06',
  D: '#7c2d12',
  M: '#c2410c',
  L: '#fb923c',
  G: '#fde047',
  V: '#1f1210',
};

const ITEM_FIRE_GUARDIAN_HELM_GRID: readonly string[] = [
  '..OO........OO..',
  '.OGGO..OO..OGGO.',
  '.OLLO.OGGO.OLLO.',
  '..OLLOOOOOOLLO..',
  '..OMMLLLLLLMMO..',
  '.ODMMLLLLLLMMDO.',
  '.ODMMMMGGMMMMDO.',
  '.ODMMVVVVVVMMDO.',
  '.ODMVVGGGGVVMDO.',
  '.ODMVVVVVVVVMDO.',
  '.ODMMVOOOOvMMDO.',
  '..ODMMOOOOOMDO..',
  '..ODMMO..OMMDO..',
  '...OOO....OOO...',
  '................',
  '................',
];

const WATER_SPEAR_PALETTE: PaletteMap = {
  O: '#081b2a',
  S: '#0e7490',
  L: '#38bdf8',
  W: '#e0f2fe',
  B: '#1e3a5f',
  G: '#2dd4bf',
};

const ITEM_WATER_SPEAR_GRID: readonly string[] = [
  '...........OOO..',
  '..........OWWO..',
  '.........OWLWWO.',
  '........OWLLGWO.',
  '.........OSLGWO.',
  '........OSSWWO..',
  '.......OSSO.....',
  '......OBBO......',
  '.....OBBO.......',
  '....OBBO........',
  '...OBBO.........',
  '..OBBO..........',
  '.OBGO...........',
  '.OGO............',
  '.OO.............',
  '................',
];

const TIDAL_CHARM_PALETTE: PaletteMap = {
  O: '#061a2b',
  Y: '#94a3b8',
  W: '#e0f2fe',
  C: '#06b6d4',
  L: '#67e8f9',
  D: '#0e7490',
};

const ITEM_TIDAL_CHARM_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OYWWWWYO....',
  '....OYO..OYO....',
  '.....OYYYYO.....',
  '....OOCCCCOO....',
  '...OCCLLLLCCO...',
  '..OCLLWWWWLLCO..',
  '..OCLWWCCWWLCO..',
  '..OCLWCWWCWLCO..',
  '..OCLLWWWWLLCO..',
  '...OCCDDDDCCO...',
  '....OODDDDOO....',
  '.....OCCCCO.....',
  '......OOOO......',
  '................',
  '................',
];

const EARTH_BULWARK_PALETTE: PaletteMap = {
  O: '#141910',
  D: '#44403c',
  M: '#78716c',
  L: '#a8a29e',
  G: '#84cc16',
  Y: '#facc15',
};

const ITEM_EARTH_BULWARK_SHIELD_GRID: readonly string[] = [
  '...OOOOOOOOOO...',
  '..OYYLLLLLLYYO..',
  '.OYLLMMMMMMLLYO.',
  '.OLMMGGGGGGMMLO.',
  '.OLMGYYYYYYGMLO.',
  '.OLMGYMMMMYGMLO.',
  '.OLMGYMGGMYGMLO.',
  '.OLMGYMMMMYGMLO.',
  '.OLMGYYYYYYGMLO.',
  '..OLMMGGGGMMLO..',
  '..ODMMDDDDMMDO..',
  '...ODDDDDDDDO...',
  '....ODDDDDDO....',
  '.....ODDDDO.....',
  '......OOOO......',
  '................',
];

const MOUNTAIN_CHEST_PALETTE: PaletteMap = {
  O: '#141810',
  D: '#3f3f46',
  M: '#71717a',
  L: '#a1a1aa',
  G: '#84cc16',
  Y: '#eab308',
};

const ITEM_MOUNTAIN_CHESTPLATE_GRID: readonly string[] = [
  '..OOOO....OOOO..',
  '.OLLLLOOOOLLLLO.',
  'OLLMMYYYYYYMMLLO',
  'OLMMMGGGGGGMMMLO',
  'OLMMGGYYYYGGMMLO',
  '.OOMMGYGGYGMMOO.',
  '..ODMMGGGGMMDO..',
  '..ODMMMMMMMMDO..',
  '..ODMMLLLLMMDO..',
  '..ODMMDDDDMMDO..',
  '..ODMMYYYYMMDO..',
  '..ODMMMMMMMMDO..',
  '..ODDDDDDDDDDO..',
  '...OOOOOOOOOO...',
  '................',
  '................',
];

const STORM_BOW_PALETTE: PaletteMap = {
  O: '#0c162b',
  B: '#1d4ed8',
  L: '#38bdf8',
  W: '#f0f9ff',
  S: '#cbd5e1',
  G: '#a5f3fc',
};

const ITEM_STORM_BOW_GRID: readonly string[] = [
  '......OOOO......',
  '....OOLLWWOO....',
  '...OLBBWSSLO....',
  '..OLBBO..SO.....',
  '.OLBBO....SO....',
  '.OLBO......SO...',
  'OLBGO.......SO..',
  'OLGWO........SO.',
  'OLBGO.......SO..',
  '.OLBO......SO...',
  '.OLBBO....SO....',
  '..OLBBO..SO.....',
  '...OLBBWSSLO....',
  '....OOLLWWOO....',
  '......OOOO......',
  '................',
];

const GALE_RING_PALETTE: PaletteMap = {
  O: '#0c182c',
  D: '#0284c7',
  M: '#38bdf8',
  L: '#bae6fd',
  W: '#ffffff',
};

const ITEM_GALE_RING_GRID: readonly string[] = [
  '................',
  '.....OOOOOO.....',
  '....OLWWWWLO....',
  '...OLWWMMWWLO...',
  '....OOMMMMOO....',
  '...OMMOOOOOMMO..',
  '..OMLO....OLMO..',
  '..OMDO....ODMO..',
  '..OMDO....ODMO..',
  '..OMDO....ODMO..',
  '...OMDO..ODMO...',
  '....OMDDDDMO....',
  '.....OOMMOO.....',
  '......OOOO......',
  '................',
  '................',
];

const ANCIENT_BALANCE_SEAL_PALETTE: PaletteMap = {
  O: '#140f1f',
  Y: '#facc15',
  D: '#ca8a04',
  F: '#f97316',
  W: '#06b6d4',
  E: '#84cc16',
  A: '#38bdf8',
  C: '#ffffff',
};

const ITEM_ANCIENT_BALANCE_SEAL_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '...OOYYYYYYOO...',
  '..OYYFFOOAAYYO..',
  '.OYFFFFOOAAAAYO.',
  '.OYFFFYCCYAAAYO.',
  'OYYFFYCCCCYAAYYO',
  'OYYDYCCCCCCYDYYO',
  'OYYOOCCCCCCOOYYO',
  'OYYOOCCCCCCOOYYO',
  'OYYDYCCCCCCYDYYO',
  'OYYWWYCCCCYEEYYO',
  '.OYWWWYCCYEEEYO.',
  '.OYWWWWOOEEEEYO.',
  '..OYYWWOOEEYYO..',
  '...OOYYYYYYOO...',
  '.....OOOOOO.....',
];

const BALANCE_TROPHY_PALETTE: PaletteMap = {
  O: '#130b24',
  G: '#f59e0b',
  Y: '#fde047',
  P: '#a855f7',
  V: '#e879f9',
  F: '#f97316',
  W: '#06b6d4',
  E: '#84cc16',
  A: '#38bdf8',
  S: '#475569',
  D: '#1e293b',
};

const TILE_BALANCE_GUARDIAN_TROPHY_GRID: readonly string[] = [
  '.....OOOOOO.....',
  '....OYYPPYYO....',
  '...OYFPVVPAYO...',
  '..OYYPVCCVPYYO..',
  '..OGGPVCCVPGGO..',
  '...OGWPVVPEGO...',
  '....OGGPPGGO....',
  '.....OOGGOO.....',
  '......OGGO......',
  '......OGGO......',
  '.....OYYYYO.....',
  '....OSSSSSSO....',
  '...OSSDYYDSSO...',
  '..OSSDFFFFDSSO..',
  '..ODDDDDDDDDDO..',
  '..OOOOOOOOOOOO..',
];

const BALANCE_CORE_PALETTE: PaletteMap = {
  O: '#140b24',
  P: '#9333ea',
  V: '#d946ef',
  Y: '#fde047',
  F: '#f97316',
  W: '#06b6d4',
  E: '#84cc16',
  A: '#38bdf8',
  C: '#ffffff',
};

const ITEM_BALANCE_CORE_GRID: readonly string[] = [
  '......OOOO......',
  '....OOPVVPOO....',
  '...OPFVVVVAOP...',
  '..OPFFVYYVAAOP..',
  '.OPFFVYCCYVAAOP.',
  '.OPPVYCCCCYVPPO.',
  'OPVVYCCCCCCYVVPO',
  'OPVYCCCCCCCCYVPO',
  'OPVYCCCCCCCCYVPO',
  'OPVVYCCCCCCYVVPO',
  '.OPPVYCCCCYVPPO.',
  '.OPWWVYCCYVEEOP.',
  '..OPWWVYYVEEOP..',
  '...OPWVVVVEOP...',
  '....OOPVVPOO....',
  '......OOOO......',
];

const BLADE_OF_BALANCE_PALETTE: PaletteMap = {
  O: '#140b24',
  C: '#ffffff',
  V: '#e879f9',
  P: '#9333ea',
  G: '#f59e0b',
  Y: '#fde047',
  F: '#f97316',
  W: '#06b6d4',
  E: '#84cc16',
  A: '#38bdf8',
  H: '#4c1d95',
};

const ITEM_BLADE_OF_BALANCE_GRID: readonly string[] = [
  '............OOO.',
  '...........OCCO.',
  '..........OCVCO.',
  '.........OCVPCO.',
  '........OCVPCO..',
  '.......OCVPCO...',
  '......OCVPCO....',
  '.....OCVPCO.....',
  '..OO.OVPCO......',
  '.OGFOYPCO..OO...',
  '..OGGYGO..OGAO..',
  '...OHGGYOGGWO...',
  '..OHHGOOGEO.....',
  '.OYYHO..........',
  '.OYOO...........',
  '.OO.............',
];

const CROWN_OF_BALANCE_PALETTE: PaletteMap = {
  O: '#140b24',
  G: '#d97706',
  Y: '#fde047',
  P: '#a855f7',
  V: '#f0abfc',
  F: '#f97316',
  W: '#06b6d4',
  E: '#84cc16',
  A: '#38bdf8',
};

const ITEM_CROWN_OF_BALANCE_GRID: readonly string[] = [
  '................',
  '.......OO.......',
  '......OVVO......',
  '..OO..OPPO..OO..',
  '.OYYO.OYYO.OYYO.',
  '.OYGOOOGGOOOGYO.',
  '.OGGGYYYYYYGGGO.',
  '.OGYFGYVVGYAGGO.',
  '.OGGGYYPPYYGGGO.',
  '.OGYWGYPPGYEGGO.',
  '.OGGGYYYYYYGGGO.',
  '.OYYYYGGGGYYYYO.',
  '..OOOOOOOOOOOO..',
  '................',
  '................',
  '................',
];

const TILE_SPEC_MAP: Readonly<Record<string, TileSpec>> = Object.freeze({
  [PROCEDURAL_TEXTURE_KEYS.TILE_GRASS]: { rows: TILE_GRASS_GRID, palette: GRASS_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DIRT]: { rows: TILE_DIRT_GRID, palette: GRASS_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_STONE]: { rows: TILE_STONE_GRID, palette: STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DEEP_STONE]: { rows: TILE_DEEP_STONE_GRID, palette: DEEP_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LAVA_ROCK]: { rows: TILE_LAVA_ROCK_GRID, palette: LAVA_ROCK_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CLOUD_BLOCK]: { rows: TILE_CLOUD_GRID, palette: CLOUD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SKY_STONE]: { rows: TILE_SKY_STONE_GRID, palette: SKY_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_COPPER_ORE]: { rows: TILE_COPPER_ORE_GRID, palette: COPPER_ORE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_IRON_ORE]: { rows: TILE_IRON_ORE_GRID, palette: IRON_ORE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LAVA]: { rows: TILE_LAVA_GRID, palette: LAVA_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WATER]: { rows: TILE_WATER_GRID, palette: WATER_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_BEDROCK]: { rows: TILE_BEDROCK_GRID, palette: BEDROCK_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_VOLCANIC_ROCK]: { rows: TILE_VOLCANIC_ROCK_GRID, palette: VOLCANIC_ROCK_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_IRON_ORE]: { rows: TILE_FIRE_IRON_ORE_GRID, palette: FIRE_IRON_ORE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_CRYSTAL]: { rows: TILE_FIRE_CRYSTAL_GRID, palette: FIRE_CRYSTAL_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SAND]: { rows: TILE_SAND_GRID, palette: SAND_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_OCEAN_STONE]: { rows: TILE_OCEAN_STONE_GRID, palette: OCEAN_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WATER_SILVER_ORE]: { rows: TILE_WATER_SILVER_ORE_GRID, palette: WATER_SILVER_ORE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CORAL_CRYSTAL]: { rows: TILE_CORAL_CRYSTAL_GRID, palette: CORAL_CRYSTAL_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_STONE]: { rows: TILE_ANCIENT_STONE_GRID, palette: ANCIENT_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_EARTH_ORE]: { rows: TILE_EARTH_ORE_GRID, palette: EARTH_ORE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MOSSY_STONE]: { rows: TILE_MOSSY_STONE_GRID, palette: MOSSY_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SKY_CRYSTAL]: { rows: TILE_SKY_CRYSTAL_GRID, palette: SKY_CRYSTAL_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TORCH]: { rows: TILE_TORCH_GRID, palette: TORCH_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_CHEST]: { rows: TILE_WOODEN_CHEST_GRID, palette: WOODEN_CHEST_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WORKBENCH]: { rows: TILE_WORKBENCH_GRID, palette: STATION_WORKBENCH_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FURNACE]: { rows: TILE_FURNACE_GRID, palette: STATION_FURNACE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ADVANCED_FURNACE]: { rows: TILE_ADVANCED_FURNACE_GRID, palette: STATION_ADV_FURNACE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ANVIL]: { rows: TILE_ANVIL_GRID, palette: STATION_ANVIL_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ELEMENTAL_FORGE]: { rows: TILE_ELEMENTAL_FORGE_GRID, palette: STATION_ELEMENTAL_FORGE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ALCHEMY_TABLE]: { rows: TILE_ALCHEMY_TABLE_GRID, palette: STATION_ALCHEMY_TABLE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LOOM]: { rows: TILE_LOOM_GRID, palette: STATION_LOOM_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_DIRT]: { rows: TILE_DIRT_GRID, palette: WALL_DIRT_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_STONE]: { rows: TILE_STONE_GRID, palette: WALL_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_DEEP_STONE]: { rows: TILE_DEEP_STONE_GRID, palette: WALL_DEEP_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_LAVA_ROCK]: { rows: TILE_LAVA_ROCK_GRID, palette: WALL_LAVA_ROCK_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_SKY_CLOUD]: { rows: TILE_CLOUD_GRID, palette: WALL_SKY_CLOUD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_VOLCANIC]: { rows: TILE_VOLCANIC_ROCK_GRID, palette: WALL_VOLCANIC_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_OCEAN_STONE]: { rows: TILE_OCEAN_STONE_GRID, palette: WALL_OCEAN_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.WALL_ANCIENT_STONE]: { rows: TILE_ANCIENT_STONE_GRID, palette: WALL_ANCIENT_STONE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: WOODEN_PICKAXE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_HELMET]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: IRON_ARMOR_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: IRON_ARMOR_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: IRON_ARMOR_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_RING]: {
    rows: ITEM_FIRE_RING_GRID,
    palette: FIRE_RING_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VITALITY_NECKLACE]: {
    rows: ITEM_VITALITY_NECKLACE_GRID,
    palette: VITALITY_NECKLACE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WIND_TRINKET]: {
    rows: ITEM_WIND_TRINKET_GRID,
    palette: WIND_TRINKET_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOOD]: { rows: ITEM_WOOD_GRID, palette: ITEM_WOOD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PLANT_FIBER]: { rows: ITEM_PLANT_FIBER_GRID, palette: ITEM_PLANT_FIBER_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HEALING_HERB]: { rows: ITEM_HEALING_HERB_GRID, palette: ITEM_HEALING_HERB_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PLANKS]: { rows: ITEM_PLANKS_GRID, palette: ITEM_PLANKS_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STONE_BRICK]: { rows: ITEM_STONE_BRICK_GRID, palette: ITEM_STONE_BRICK_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLASS]: { rows: ITEM_GLASS_GRID, palette: ITEM_GLASS_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COPPER_INGOT]: { rows: ITEM_INGOT_GRID, palette: COPPER_INGOT_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_INGOT]: { rows: ITEM_INGOT_GRID, palette: IRON_INGOT_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_IRON_INGOT]: { rows: ITEM_INGOT_GRID, palette: FIRE_IRON_INGOT_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FABRIC]: { rows: ITEM_FABRIC_GRID, palette: ITEM_FABRIC_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_SWORD]: { rows: ITEM_SWORD_GRID, palette: WOODEN_SWORD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_PICKAXE]: { rows: ITEM_WOODEN_PICKAXE_GRID, palette: IRON_PICKAXE_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_SWORD]: { rows: ITEM_SWORD_GRID, palette: IRON_SWORD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_IRON_SWORD]: { rows: ITEM_SWORD_GRID, palette: FIRE_IRON_SWORD_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_CRYSTAL_STAFF]: { rows: ITEM_ANCIENT_STAFF_GRID, palette: ANCIENT_STAFF_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HEALTH_POTION]: { rows: ITEM_POTION_GRID, palette: HEALTH_POTION_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MANA_POTION]: { rows: ITEM_POTION_GRID, palette: MANA_POTION_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_RESIST_POTION]: { rows: ITEM_POTION_GRID, palette: FIRE_RESIST_POTION_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOVEN_BANNER]: { rows: ITEM_WOVEN_BANNER_GRID, palette: WOVEN_BANNER_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_SPEAR]: { rows: ITEM_IRON_SPEAR_GRID, palette: IRON_SPEAR_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_BOW]: { rows: ITEM_WOODEN_BOW_GRID, palette: WOODEN_BOW_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_APPRENTICE_STAFF]: {
    rows: ITEM_APPRENTICE_STAFF_GRID,
    palette: APPRENTICE_STAFF_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_SHIELD]: {
    rows: ITEM_WOODEN_SHIELD_GRID,
    palette: WOODEN_SHIELD_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ARROW]: { rows: PROJ_ARROW_GRID, palette: PROJ_ARROW_PALETTE },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_CHARGED_ARROW]: {
    rows: PROJ_CHARGED_ARROW_GRID,
    palette: PROJ_CHARGED_ARROW_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_STAFF_BOLT]: {
    rows: PROJ_STAFF_BOLT_GRID,
    palette: PROJ_STAFF_BOLT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_STAFF_ORB]: {
    rows: PROJ_STAFF_ORB_GRID,
    palette: PROJ_STAFF_ORB_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_FIREBALL]: {
    rows: PROJ_FIREBALL_GRID,
    palette: SPELL_FIREBALL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_WIND_BLADE]: {
    rows: PROJ_WIND_BLADE_GRID,
    palette: SPELL_WIND_BLADE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_FIREBALL]: {
    rows: SPELL_FIREBALL_GRID,
    palette: SPELL_FIREBALL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WATER_SHIELD]: {
    rows: SPELL_WATER_SHIELD_GRID,
    palette: SPELL_WATER_SHIELD_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_STONE_SPIKES]: {
    rows: SPELL_STONE_SPIKES_GRID,
    palette: SPELL_STONE_SPIKES_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WIND_BLADE]: {
    rows: SPELL_WIND_BLADE_GRID,
    palette: SPELL_WIND_BLADE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_BURNING]: {
    rows: STATUS_BURNING_GRID,
    palette: SPELL_FIREBALL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_WET]: {
    rows: STATUS_WET_GRID,
    palette: SPELL_WATER_SHIELD_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_STUNNED]: {
    rows: STATUS_STUNNED_GRID,
    palette: STATUS_STUNNED_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_KNOCKBACK]: {
    rows: STATUS_KNOCKBACK_GRID,
    palette: STATUS_KNOCKBACK_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_SLOW]: {
    rows: STATUS_SLOW_GRID,
    palette: STATUS_SLOW_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_POISONED]: {
    rows: STATUS_POISONED_GRID,
    palette: STATUS_POISONED_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_SHIELDED]: {
    rows: SPELL_WATER_SHIELD_GRID,
    palette: SPELL_WATER_SHIELD_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SLIME_GEL]: {
    rows: ITEM_SLIME_GEL_GRID,
    palette: ITEM_SLIME_GEL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOLF_PELT]: {
    rows: ITEM_WOLF_PELT_GRID,
    palette: ITEM_WOLF_PELT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GOBLIN_LEATHER]: {
    rows: ITEM_GOBLIN_LEATHER_GRID,
    palette: ITEM_GOBLIN_LEATHER_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GOBLIN_TOOTH]: {
    rows: ITEM_GOBLIN_TOOTH_GRID,
    palette: ITEM_GOBLIN_TOOTH_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SPIDER_SILK]: {
    rows: ITEM_SPIDER_SILK_GRID,
    palette: ITEM_SPIDER_SILK_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SHADOW_ESSENCE]: {
    rows: ITEM_SHADOW_ESSENCE_GRID,
    palette: ITEM_SHADOW_ESSENCE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_SHARD]: {
    rows: ITEM_STORM_SHARD_GRID,
    palette: ITEM_STORM_SHARD_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_WATER_BOLT]: {
    rows: PROJ_WATER_BOLT_GRID,
    palette: PROJ_WATER_BOLT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_MAGMA_BOLT]: {
    rows: PROJ_MAGMA_BOLT_GRID,
    palette: PROJ_MAGMA_BOLT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_STORM_BOLT]: {
    rows: PROJ_STORM_BOLT_GRID,
    palette: PROJ_STORM_BOLT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_FOREST_SLIME]: {
    rows: ENEMY_FOREST_SLIME_GRID,
    palette: ENEMY_FOREST_SLIME_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_WOLF]: {
    rows: ENEMY_WOLF_GRID,
    palette: ENEMY_WOLF_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_GOBLIN]: {
    rows: ENEMY_GOBLIN_GRID,
    palette: ENEMY_GOBLIN_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CAVE_SPIDER]: {
    rows: ENEMY_CAVE_SPIDER_GRID,
    palette: ENEMY_CAVE_SPIDER_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_FIRE_SLIME]: {
    rows: ENEMY_FIRE_SLIME_GRID,
    palette: ENEMY_FIRE_SLIME_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_WATER_ELEMENTAL]: {
    rows: ENEMY_WATER_ELEMENTAL_GRID,
    palette: ENEMY_WATER_ELEMENTAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ROCK_GOLEM]: {
    rows: ENEMY_ROCK_GOLEM_GRID,
    palette: ENEMY_ROCK_GOLEM_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_WIND_FAIRY]: {
    rows: ENEMY_WIND_FAIRY_GRID,
    palette: ENEMY_WIND_FAIRY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_SHADOW_WOLF]: {
    rows: ENEMY_SHADOW_WOLF_GRID,
    palette: ENEMY_SHADOW_WOLF_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_NIGHT_BAT]: {
    rows: ENEMY_NIGHT_BAT_GRID,
    palette: ENEMY_NIGHT_BAT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_DARK_SKELETON]: {
    rows: ENEMY_DARK_SKELETON_GRID,
    palette: ENEMY_DARK_SKELETON_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MAGMA_GOLEM]: {
    rows: ENEMY_MAGMA_GOLEM_GRID,
    palette: ENEMY_MAGMA_GOLEM_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_STORM_CREATURE]: {
    rows: ENEMY_STORM_CREATURE_GRID,
    palette: ENEMY_STORM_CREATURE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ENTITY_TRAINING_DUMMY]: {
    rows: ENTITY_TRAINING_DUMMY_GRID,
    palette: TRAINING_DUMMY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_ALTAR]: {
    rows: TILE_ANCIENT_ALTAR_GRID,
    palette: ANCIENT_ALTAR_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ROOT_GUARDIAN_TROPHY]: {
    rows: TILE_ROOT_GUARDIAN_TROPHY_GRID,
    palette: ROOT_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ADVANCED_ANVIL]: {
    rows: TILE_ADVANCED_ANVIL_GRID,
    palette: ADVANCED_ANVIL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ROOT_SEAL]: {
    rows: ITEM_ROOT_SEAL_GRID,
    palette: ROOT_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_ROOT_FRAGMENT]: {
    rows: ITEM_ANCIENT_ROOT_FRAGMENT_GRID,
    palette: ROOT_FRAGMENT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GUARDIAN_BARK]: {
    rows: ITEM_GUARDIAN_BARK_GRID,
    palette: GUARDIAN_BARK_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GUARDIAN_HEART_CHARM]: {
    rows: ITEM_GUARDIAN_HEART_CHARM_GRID,
    palette: GUARDIAN_CHARM_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ROOT_GUARDIAN_BLADE]: {
    rows: ITEM_ROOT_GUARDIAN_BLADE_GRID,
    palette: ROOT_BLADE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FIRE_GUARDIAN_TROPHY]: {
    rows: ELEMENTAL_TROPHY_GRID,
    palette: FIRE_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WATER_GUARDIAN_TROPHY]: {
    rows: ELEMENTAL_TROPHY_GRID,
    palette: WATER_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_EARTH_GUARDIAN_TROPHY]: {
    rows: ELEMENTAL_TROPHY_GRID,
    palette: EARTH_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_AIR_GUARDIAN_TROPHY]: {
    rows: ELEMENTAL_TROPHY_GRID,
    palette: AIR_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_BOULDER]: {
    rows: PROJ_BOULDER_GRID,
    palette: PROJ_BOULDER_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_SEAL]: {
    rows: ELEMENTAL_SEAL_GRID,
    palette: FIRE_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_SEAL]: {
    rows: ELEMENTAL_SEAL_GRID,
    palette: WATER_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EARTH_SEAL]: {
    rows: ELEMENTAL_SEAL_GRID,
    palette: EARTH_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_AIR_SEAL]: {
    rows: ELEMENTAL_SEAL_GRID,
    palette: AIR_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_CORE]: {
    rows: ELEMENTAL_CORE_GRID,
    palette: FIRE_CORE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_CORE]: {
    rows: ELEMENTAL_CORE_GRID,
    palette: WATER_CORE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EARTH_CORE]: {
    rows: ELEMENTAL_CORE_GRID,
    palette: EARTH_CORE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_AIR_CORE]: {
    rows: ELEMENTAL_CORE_GRID,
    palette: AIR_CORE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_SILVER_INGOT]: {
    rows: ITEM_WATER_SILVER_INGOT_GRID,
    palette: WATER_SILVER_INGOT_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_GUARDIAN_HELM]: {
    rows: ITEM_FIRE_GUARDIAN_HELM_GRID,
    palette: FIRE_HELM_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_SPEAR]: {
    rows: ITEM_WATER_SPEAR_GRID,
    palette: WATER_SPEAR_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TIDAL_CHARM]: {
    rows: ITEM_TIDAL_CHARM_GRID,
    palette: TIDAL_CHARM_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EARTH_BULWARK_SHIELD]: {
    rows: ITEM_EARTH_BULWARK_SHIELD_GRID,
    palette: EARTH_BULWARK_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNTAIN_CHESTPLATE]: {
    rows: ITEM_MOUNTAIN_CHESTPLATE_GRID,
    palette: MOUNTAIN_CHEST_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_BOW]: {
    rows: ITEM_STORM_BOW_GRID,
    palette: STORM_BOW_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GALE_RING]: {
    rows: ITEM_GALE_RING_GRID,
    palette: GALE_RING_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_BALANCE_SEAL]: {
    rows: ITEM_ANCIENT_BALANCE_SEAL_GRID,
    palette: ANCIENT_BALANCE_SEAL_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_BALANCE_GUARDIAN_TROPHY]: {
    rows: TILE_BALANCE_GUARDIAN_TROPHY_GRID,
    palette: BALANCE_TROPHY_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BALANCE_CORE]: {
    rows: ITEM_BALANCE_CORE_GRID,
    palette: BALANCE_CORE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BLADE_OF_BALANCE]: {
    rows: ITEM_BLADE_OF_BALANCE_GRID,
    palette: BLADE_OF_BALANCE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CROWN_OF_BALANCE]: {
    rows: ITEM_CROWN_OF_BALANCE_GRID,
    palette: CROWN_OF_BALANCE_PALETTE,
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_WAYSTONE]: {
    rows: [
      '......OOOO......',
      '.....OGYYGO.....',
      '....OGSCCGSGO...',
      '....OSBCCBSO....',
      '...OSBCCCCBSO...',
      '...OSBCWWCBSO...',
      '...OSGCCCCGSO...',
      '...OSDBCCBDSO...',
      '...OSDBWWBDSO...',
      '...OSDBCCBDSO...',
      '...OSGGBBGGSO...',
      '...OSDDDDDDSO...',
      '..OOSSGGGGSSOO..',
      '..ODDDDDDDDDDO..',
      '.OODDDDDDDDDDOO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#0b1222',
      S: '#64748b',
      D: '#334155',
      G: '#d97706',
      Y: '#fde047',
      B: '#0284c7',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_BRICK]: {
    rows: [
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSCSSSMLSSSSDM',
      'MLSSSSDDMLSSDDDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLMLLLLLLLMLLM',
      'MLSSMLSSSSSSMLSM',
      'MLSSMLSSCSSSMLSM',
      'MLDDMLSSSSDDMLDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSSDDDMLSSDDDM',
      'MDDDDDDDMDDDDDDM',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      M: '#1b2130',
      D: '#333d52',
      S: '#4a556e',
      L: '#697896',
      C: '#8fa1c2',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_DUNGEON]: {
    rows: [
      'MMMMMMMMMMMMMMMM',
      'MDDDDDDDMDDDDDDM',
      'MDSSSSSSMDSSSSSM',
      'MDSDDSSSMDSDDSSM',
      'MDDDDDDDMDDDDDDM',
      'MMMMMMMMMMMMMMMM',
      'MDDDMDDDDDDDMDDM',
      'MDSSMDSSSSSSMDSS',
      'MDSDMDSSDDSSMDSM',
      'MDDDMDDDDDDDMDDM',
      'MMMMMMMMMMMMMMMM',
      'MDDDDDDDMDDDDDDM',
      'MDSSSSSSMDSSSSSM',
      'MDDDDDDDMDDDDDDM',
      'MDSSDDSSMDSSDDDM',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      M: '#101420',
      D: '#1e2536',
      S: '#2b344a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TEMPLE_PILLAR]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '..OGGGGGGGGGGO..',
      '..OYYYYYYYYYYO..',
      '...OSSSSSSSSO...',
      '....OSLSSLSO....',
      '....OSLCCLS0....',
      '....OSLWWLSO....',
      '....OSLCCLSO....',
      '....OSLSSLSO....',
      '....OSLCCLSO....',
      '....OSLWWLSO....',
      '....OSLCCLSO....',
      '...OSSSSSSSSO...',
      '..OGGGGGGGGGGO..',
      '..ODDDDDDDDDDO..',
      '..OOOOOOOOOOOO..',
    ],
    palette: {
      O: '#141724',
      S: '#5b6680',
      L: '#8a97b5',
      D: '#353d52',
      G: '#b45309',
      Y: '#fbbf24',
      C: '#c084fc',
      W: '#f5d0fe',
      '0': '#141724',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SPIKE_TRAP]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..M....MM....M..',
      '..MC..MLLM..MC..',
      '.MLSM.MSSM.MLSM.',
      '.MSSMMMSSMMMSSM.',
      'MDDDDDDDDDDDDDDM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      M: '#1b2130',
      D: '#333d52',
      S: '#4a556e',
      L: '#697896',
      C: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DART_TRAP]: {
    rows: [
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSDDDDMLSSDDDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLMDDDDDDDMLLM',
      'MLSSMDMMMMMDMLSM',
      'MLSSMDMOOOMDMLSM',
      'MLSSMDMMMMMDMLSM',
      'MLDDMDDDDDDDMLDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSSDDDMLSSDDDM',
      'MDDDDDDDMDDDDDDM',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      M: '#1b2130',
      O: '#0b0f19',
      D: '#333d52',
      S: '#4a556e',
      L: '#697896',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FLAME_TRAP]: {
    rows: [
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSDDDDMLSSDDDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLMDDDDDDDMLLM',
      'MLSSMDMMMMMDMLSM',
      'MLSSMDMOEOMDMLSM',
      'MLSSMDMMMMMDMLSM',
      'MLDDMDDDDDDDMLDM',
      'MMMMMMMMMMMMMMMM',
      'MLLLLLLLMLLLLLLM',
      'MLSSSSSSMLSSSSSM',
      'MLSSSDDDMLSSDDDM',
      'MDDDDDDDMDDDDDDM',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      M: '#1b2130',
      O: '#140c0a',
      E: '#7c2d12',
      D: '#333d52',
      S: '#4a556e',
      L: '#697896',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PUZZLE_RUNE]: {
    rows: [
      '....OOOOOOOO....',
      '...OGYYYYYYGO...',
      '..OGYCCCCCCYGO..',
      '..OYCCWWWWCCYO..',
      '..OYCWWGGWWCYO..',
      '..OYCWGGGGWCYO..',
      '..OYCWWGGWWCYO..',
      '..OYCCWWWWCCYO..',
      '..OYCCWWWWCCYO..',
      '..OYCWWGGWWCYO..',
      '..OGYCCCCCCYGO..',
      '...OGGGGGGGGO...',
      '..OSSSSSSSSSSO..',
      '..ODDDDDDDDDDO..',
      '.OODDDDDDDDDDOO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#111524',
      S: '#64748b',
      D: '#334155',
      G: '#d97706',
      Y: '#fde047',
      C: '#f59e0b',
      W: '#fef3c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_CHEST]: {
    rows: [
      '................',
      '................',
      '.OOOOOOOOOOOOOO.',
      'OGYYYYYYYYYYYYGO',
      'OYPPPPPPPPPPPPYO',
      'OYPBBBBBBBBBBPYO',
      'OGGGGGGGGGGGGGGO',
      'OYYYYGGWWGGYYYYO',
      'OPPPPGWYYWGPPPPO',
      'OPPPPGWWWWGPPPPO',
      'OPPPPGGGGGGPPPPO',
      'OPBBBBBBBBBBBBPO',
      'OPBBBBBBBBBBBBPO',
      'OGYYYYYYYYYYYYGO',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
    palette: {
      O: '#130e1c',
      G: '#b45309',
      Y: '#facc15',
      W: '#fef9c3',
      P: '#6d28d9',
      B: '#4c1d95',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_DUNGEON_KEY]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OYYYYYYO....',
      '...OYWWGGWWYO...',
      '...OYWOOOWWYO...',
      '...OYWOOOWWYO...',
      '...OYGGYYGGYO...',
      '....OOYYYYOO....',
      '......OYYO......',
      '......OYYOO.....',
      '......OYYYYO....',
      '......OYYOO.....',
      '......OYYYYO....',
      '......OYYYO.....',
      '......OOOO......',
      '................',
    ],
    palette: {
      O: '#171108',
      Y: '#facc15',
      G: '#d97706',
      W: '#fef9c3',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_RELIC_AMULET]: {
    rows: [
      '.....OOOOOO.....',
      '....OGYYYYGO....',
      '...OGOO..OOGO...',
      '...OGO....OGO...',
      '....OGO..OGO....',
      '....OOGGGGOO....',
      '...OGYYYYYYGO...',
      '..OGYCCCCCCYGO..',
      '..OYCCWWWWCCYO..',
      '..OYCCWPPWCCYO..',
      '..OYCCWWWWCCYO..',
      '..OGYCCCCCCYGO..',
      '...OGYYYYYYGO...',
      '....OOGGGGOO....',
      '......OOOO......',
      '................',
    ],
    palette: {
      O: '#140f1f',
      G: '#b45309',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#e0f2fe',
      P: '#c084fc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_STAFF_TOME]: {
    rows: [
      '...OOOOOOOOOO...',
      '..OBBBBBBBBBBO..',
      '.OBBYYYYYYYYBBO.',
      '.OBYCCCCCCCCYBO.',
      '.OBYCWWWWWWCYBO.',
      '.OBYCWPPPPWCYBO.',
      '.OBYCWWWWWWCYBO.',
      '.OBYCCCCCCCCYBO.',
      '.OBBYYYYYYYYBBO.',
      '.OBBBBBBBBBBBBO.',
      '.OBBPPPPPPPPBBO.',
      '.OBBPPPPPPPPBBO.',
      '.OOWWWWWWWWWWO..',
      '..OYYYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#0f1020',
      B: '#312e81',
      P: '#6366f1',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#f8fafc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TEMPLE_TRAPS_TOME]: {
    rows: [
      '...OOOOOOOOOO...',
      '..ORRRRRRRRRRO..',
      '.ORRYYYYYYYYRRO.',
      '.ORYFFFFFFFFYRO.',
      '.ORYFWWWWWWFYRO.',
      '.ORYFWGGGGWFYRO.',
      '.ORYFWWWWWWFYRO.',
      '.ORYFFFFFFFFYRO.',
      '.ORRYYYYYYYYRRO.',
      '.ORRRRRRRRRRRRO.',
      '.ORRDDDDDDDDRRO.',
      '.ORRDDDDDDDDRRO.',
      '.OOWWWWWWWWWWO..',
      '..OYYYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#1a0f0c',
      R: '#991b1b',
      D: '#dc2626',
      Y: '#facc15',
      F: '#f97316',
      G: '#475569',
      W: '#fef9c3',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_DUNGEON_RELIC_TOME]: {
    rows: [
      '...OOOOOOOOOO...',
      '..OPPPPPPPPPPO..',
      '.OPPYYYYYYYYPPO.',
      '.OPYGGGGGGGGYPO.',
      '.OPYGWWWWWWGYPO.',
      '.OPYGWCCCCWGYPO.',
      '.OPYGWWWWWWGYPO.',
      '.OPYGGGGGGGGYPO.',
      '.OPPYYYYYYYYPPO.',
      '.OPPPPPPPPPPPPO.',
      '.OPPLLLLLLLLPPO.',
      '.OPPLLLLLLLLPPO.',
      '.OOWWWWWWWWWWO..',
      '..OYYYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#140c1f',
      P: '#581c87',
      L: '#9333ea',
      Y: '#facc15',
      G: '#10b981',
      C: '#38bdf8',
      W: '#f5f3ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_DOOR_CLOSED]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '..OLLLLLLLLLLO..',
      '..OLWWWWWWWWLO..',
      '..OLWDDDDDDWLO..',
      '..OLWDWWWWWDLO..',
      '..OLWDDDDDDWLO..',
      '..OLWWWWWWWWLO..',
      '..OLWWWWWWYYLO..',
      '..OLWWWWWWYYLO..',
      '..OLWWWWWWWWLO..',
      '..OLWDDDDDDWLO..',
      '..OLWDWWWWWDLO..',
      '..OLWDDDDDDWLO..',
      '..OLWWWWWWWWLO..',
      '..OLLLLLLLLLLO..',
      '..OOOOOOOOOOOO..',
    ],
    palette: {
      O: '#24140a',
      L: '#6b3d1e',
      W: '#9a5d30',
      D: '#7a4722',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_DOOR_OPEN]: {
    rows: [
      '..OOOO..........',
      '..OLLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OYLO..........',
      '..OYLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OWLO..........',
      '..OLLO..........',
      '..OOOO..........',
    ],
    palette: {
      O: '#24140a',
      L: '#6b3d1e',
      W: '#b47440',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_TABLE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.OOOOOOOOOOOOOO.',
      '.OLLLLLLLLLLLLO.',
      '.OWWWWWWWWWWWWO.',
      '.OOOOOOOOOOOOOO.',
      '..OOWO....OWOO..',
      '..OOWO....OWOO..',
      '..OOWO....OWOO..',
      '..OOWO....OWOO..',
      '..OOWO....OWOO..',
      '..OOWO....OWOO..',
      '..OODO....ODOO..',
      '..OOOO....OOOO..',
    ],
    palette: {
      O: '#24140a',
      L: '#c9884c',
      W: '#9a5d30',
      D: '#6b3d1e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_CHAIR]: {
    rows: [
      '................',
      '................',
      '....OOO.........',
      '....OWO.........',
      '....OWO.........',
      '....OWO.........',
      '....OWO.........',
      '....OWO.........',
      '....OOOOOOOOO...',
      '....OLLLLLLLO...',
      '....OOOOOOOOO...',
      '....OWO...OWO...',
      '....OWO...OWO...',
      '....OWO...OWO...',
      '....ODO...ODO...',
      '....OOO...OOO...',
    ],
    palette: {
      O: '#24140a',
      L: '#c9884c',
      W: '#9a5d30',
      D: '#6b3d1e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MASTERWORK_RING]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCWWWWCO....',
      '.....OCCCCO.....',
      '....OOYYYYOO....',
      '...OYGYYYYGYO...',
      '..OYGGOOOOGGYO..',
      '..OYGO....OGYO..',
      '..OYGO....OGYO..',
      '..OYGO....OGYO..',
      '..OYGGOOOOGGYO..',
      '...OYGYYYYGYO...',
      '....OOYYYYOO....',
      '......OOOO......',
      '................',
    ],
    palette: {
      O: '#161b26',
      Y: '#facc15',
      G: '#d97706',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_GUIDE]: {
    rows: [
      '.....OOOOOO.....',
      '....OBBBBBBO....',
      '...OBBbbbbBBO...',
      '...OBOOOOOOBO...',
      '...OBOSESOSBO...',
      '...OBOsSSsOBO...',
      '...OOCcYYcCOO...',
      '..OCCCCyyCCCCO..',
      '..OCCCBBBBCCCO..',
      '..OCCCByBBCCCO..',
      '...OOCBBBBCOO...',
      '....OOBBBBOO....',
      '....OODDODDO....',
      '....OODDODDO....',
      '....OdDOOdDO....',
      '....OOOOOOOO....',
    ],
    palette: {
      O: '#111622',
      B: '#0369a1',
      b: '#38bdf8',
      C: '#0f766e',
      c: '#14b8a6',
      S: '#f1c29b',
      s: '#d69c72',
      E: '#f8fafc',
      Y: '#facc15',
      y: '#ca8a04',
      D: '#3b2820',
      d: '#5c3f32',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_MERCHANT]: {
    rows: [
      '....OOOOOOOO....',
      '...OYYYYYYYYO...',
      '..OYRRRRRRRRYO..',
      '...OROOOOOORO...',
      '...OROSESOSRO...',
      '...OROsSSsORO...',
      '...OORrYYrROO...',
      '..ORRRRyyRRRRO..',
      '..ORRRGGGGGGRO..',
      '..ORRRGyGGGRRO..',
      '...OORGGGGRRO...',
      '....OOGGGGOO....',
      '....OODDODDO....',
      '....OODDODDO....',
      '....OdDOOdDO....',
      '....OOOOOOOO....',
    ],
    palette: {
      O: '#1a1118',
      Y: '#facc15',
      y: '#ca8a04',
      R: '#9f1239',
      r: '#e11d48',
      G: '#166534',
      S: '#f1c29b',
      s: '#d69c72',
      E: '#fef9c3',
      D: '#451a03',
      d: '#78350f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_BLACKSMITH]: {
    rows: [
      '.....OOOOOO.....',
      '....OAAAAAAO....',
      '...OAAaaaaAAO...',
      '...OAOOOOOOAO...',
      '...OAOSESOSAO...',
      '...OAOBBBBBAO...',
      '...OOBBbbBBOO...',
      '..ORRRRYYRRRRO..',
      '..ORRRAAAARRRO..',
      '..ORRRAyAARRRO..',
      '...OORAAAARRO...',
      '....OOAAAAOO....',
      '....OODDODDO....',
      '....OODDODDO....',
      '....OdDOOdDO....',
      '....OOOOOOOO....',
    ],
    palette: {
      O: '#141212',
      A: '#475569',
      a: '#94a3b8',
      B: '#7c2d12',
      b: '#9a3412',
      R: '#b45309',
      Y: '#fb923c',
      y: '#facc15',
      S: '#e2ab82',
      E: '#fff7ed',
      D: '#292524',
      d: '#57534e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_METEOR_ORE]: {
    rows: [
      'DdDDdDDdDDDdDDdD',
      'DPOOOODDDPOOOODD',
      'POWYOOPDDOWYOOPD',
      'POYOoOPDDOYOoOPD',
      'POooPPODDOooPPOD',
      'DDPOOOODDDPOOOOD',
      'dDDDDdDDdDDDDdDD',
      'DDPOOOODDDDDdDDD',
      'DPOWYOOPDDPOOOOD',
      'DPOYOoOPDOWYOOPD',
      'DPOooPPODPOYOoOD',
      'DDPOOOODDPooPPOD',
      'dDDDDDDdDDPOOOOD',
      'DDdPOOOODDDDDdDD',
      'DDPOWYOOPDDdDDDD',
      'DDDPOOOODDDDDdDD',
    ],
    palette: {
      D: '#1a1228',
      d: '#2b1e42',
      P: '#7e22ce',
      O: '#ff6b1a',
      o: '#c2410c',
      Y: '#fef08a',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_ORE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ODdPPdDO....',
      '...ODPPppPPDO...',
      '..ODPpFOOFpPDO..',
      '..ODPFoYYoFPDO..',
      '.ODPPoYWWYoPPDO.',
      '.ODPpFOYYOFpPDO.',
      '.ODdPPFOOFPPdDO.',
      '..ODdPPppPPdDO..',
      '..ODDDdPPdDDDO..',
      '...ODdPPpDDDO...',
      '....ODDDDDDO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#140b24',
      D: '#27173d',
      d: '#3b215c',
      P: '#7e22ce',
      p: '#c084fc',
      F: '#ea580c',
      o: '#fb923c',
      Y: '#fde047',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_INGOT]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '...OPppppppPO...',
      '..OPpFOYYOFpPO..',
      '.OPpFoYWWYoFpPO.',
      '.OPpFFOYYOFFpPO.',
      '.OPPPpFOOFpPPPO.',
      '.ODPPppppppPPDO.',
      '..ODDDDDDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#140b24',
      D: '#3b0764',
      P: '#6b21a8',
      p: '#c084fc',
      F: '#f97316',
      o: '#fb923c',
      Y: '#fde047',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STARFALL_BLADE]: {
    rows: [
      '.............OO.',
      '............OWYO',
      '...........OYFWO',
      '..........OYFPYO',
      '.........OYFPpO.',
      '........OYFPpO..',
      '.......OYFPpO...',
      '......OYFPpO....',
      '...OOOYFPpO.....',
      '...OGgFPpO......',
      '....OGgGO.......',
      '...OBOGgGO......',
      '..OBBO.OOO......',
      '.OGBO...........',
      '.OOO............',
      '................',
    ],
    palette: {
      O: '#140b24',
      W: '#ffffff',
      Y: '#fef08a',
      F: '#f97316',
      P: '#a855f7',
      p: '#6b21a8',
      G: '#facc15',
      g: '#ca8a04',
      B: '#581c87',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_TRAVELING_MERCHANT]: {
    rows: [
      '.....OOOOOO.....',
      '....OPPPPPPO....',
      '...OPpYPPYpPO...',
      '..OYYYYYYYYYYO..',
      '...OPOOOOOOPO...',
      '...OPOSESOSPO...',
      '...OPOsSSsOPO...',
      '..OOCCYYYYCCOO..',
      '.OCCCcPYYPcCCCO.',
      '.OCCCcPPPPcCCCO.',
      '..OOCcPYYPcCOO..',
      '...OOCPPPPCOO...',
      '....OOBOOBOO....',
      '....OOBOOBOO....',
      '....ObBOObBO....',
      '....OOOOOOOO....',
    ],
    palette: {
      O: '#140b24',
      P: '#6b21a8',
      p: '#c084fc',
      Y: '#facc15',
      C: '#4c1d95',
      c: '#a855f7',
      S: '#f1c29b',
      s: '#d69c72',
      E: '#fef08a',
      B: '#3b2820',
      b: '#78350f',
    },
  },
  // Phase 7.1 Farming, Campfire, Bed, Seeds, Crops & Cooked Meals (16x16)
  [PROCEDURAL_TEXTURE_KEYS.TILE_TILLED_SOIL]: {
    rows: [
      'DDDDLDDDDDLDDDDD',
      'MMLLLMMMMLLLMMMM',
      'DDDDDDDDDDDDDDDD',
      'MMMMMLMMMMMLMMMM',
      'MMmMMMMMMmMMMMMM',
      'DDDDDDDDDDDDDDDD',
      'MMMLMMMMMMLMMMMM',
      'MMMMMmMMMMMMmMMM',
      'DDDDDDDDDDDDDDDD',
      'MMLMMMMMMMLMMMMM',
      'MMMMmMMMMMMMmMMM',
      'DDDDDDDDDDDDDDDD',
      'MMMLMMMMMMLMMMMM',
      'MMmMMMMMMmMMMMMM',
      'DDDDDDDDDDDDDDDD',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      D: '#3b2212',
      M: '#5c361e',
      m: '#4d2c17',
      L: '#7d4d2c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CAMPFIRE]: {
    rows: [
      '................',
      '.......OO.......',
      '......ORRO......',
      '.....ORFFRO.....',
      '.....OFFYFO.....',
      '....ORFYHYRO....',
      '....OFFYYFFO....',
      '...ORFFYYFFRO...',
      '...ODFFHHFFDO...',
      '....ODFFFFDO....',
      '..OO.OODDOO.OO..',
      '.OWWOOWDDWOOWWO.',
      'OSDDWWDDDDWWDDsO',
      'OSSDDDDDDDDDDsSO',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
    palette: {
      O: '#1a100b',
      D: '#593318',
      W: '#92582c',
      S: '#64748b',
      s: '#94a3b8',
      R: '#dc2626',
      F: '#f97316',
      Y: '#facc15',
      H: '#fef9c3',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_BED]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.OO.............',
      '.OWO..OOOOOO....',
      '.OWO.OPPPPPPO...',
      '.OWOOOPPLLPPOOO.',
      '.OWWWWRRRRRRRWO.',
      '.OWWWRRLLRRRRWO.',
      '.ODDDRRRRRRRRDO.',
      '.ODDDDDDDDDDDDO.',
      '.OWO........OWO.',
      '.OOO........OOO.',
      '................',
    ],
    palette: {
      O: '#1a110b',
      W: '#a66b38',
      D: '#6e421e',
      P: '#e2e8f0',
      L: '#f8fafc',
      R: '#dc2626',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_HOE]: {
    rows: [
      '................',
      '......OOOOOOO...',
      '.....OHHHHHHMO..',
      '....OHHMMMMMDO..',
      '....OOMMDOOWDO..',
      '.....OOOO.OWDO..',
      '.........OWDO...',
      '........OWDO....',
      '.......OWDO.....',
      '......OWDO......',
      '.....OWDO.......',
      '....OWDO........',
      '...OWDO.........',
      '..OWDO..........',
      '..OOO...........',
      '................',
    ],
    palette: {
      O: '#1a110b',
      H: '#e5b880',
      M: '#b88046',
      W: '#996534',
      D: '#663f1d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATERING_CAN]: {
    rows: [
      '................',
      '......OOOOOO....',
      '.....OMMMMMMO...',
      '....OMO....OMO..',
      '..OO.O.OOOO.OO..',
      '.OCMO.OMHHMO.OO.',
      '..OCMOMMMMMMOMO.',
      '...OCMMBBBBMMMO.',
      '....OMMBCCBMOMO.',
      '....OMMBBBBMOO..',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '.....OOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#111827',
      H: '#f1f5f9',
      M: '#94a3b8',
      D: '#475569',
      B: '#0284c7',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WHEAT_SEED]: {
    rows: [
      '................',
      '................',
      '.....OOOO.......',
      '....OYYLLO......',
      '....OYLLYO......',
      '.....OYYO.OOO...',
      '......OO.OYYLO..',
      '...OOO...OYLYO..',
      '..OYYLO...OYYO..',
      '..OYLYO....OO...',
      '...OYYO..OOO....',
      '....OO..OYYLO...',
      '........OYYYO...',
      '.........OOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#261b0a',
      Y: '#eab308',
      L: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CARROT_SEED]: {
    rows: [
      '................',
      '................',
      '.....OOO........',
      '....OGGGO.......',
      '....OFLLFO.OO...',
      '.....OFFO.OGGO..',
      '......OO..OFLO..',
      '...OOO....OFFO..',
      '..OGGGO....OO...',
      '..OFLFO...OOO...',
      '...OFFO..OGGGO..',
      '....OO...OFLFO..',
      '..........OOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#24140a',
      G: '#22c55e',
      F: '#f97316',
      L: '#fdba74',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HERB_SEED]: {
    rows: [
      '................',
      '................',
      '.....OOOO.......',
      '....OGLLGO......',
      '....OGGGGO.OO...',
      '.....OGGO.OGLO..',
      '......OO..OGGO..',
      '...OOO....OODO..',
      '..OGLLO....OO...',
      '..OGGGO...OOO...',
      '...ODO...OGLLO..',
      '....OO...OGGGO..',
      '..........OOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0b2217',
      G: '#10b981',
      L: '#a7f3d0',
      D: '#047857',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_PEPPER_SEED]: {
    rows: [
      '................',
      '................',
      '.....OOOO.......',
      '....ORFFRO......',
      '....OFYYFO.OO...',
      '.....ORRO.ORFO..',
      '......OO..OFYO..',
      '...OOO....ORRO..',
      '..ORFFO....OO...',
      '..OFYYO...OOO...',
      '...ORRO..ORFFO..',
      '....OO...OFYYO..',
      '..........OOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#240b08',
      R: '#dc2626',
      F: '#f97316',
      Y: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WHEAT]: {
    rows: [
      '................',
      '..........OO....',
      '.........OYYO...',
      '........OYLLYO..',
      '.......OYYLLYO..',
      '......OYLLYYO...',
      '.....OYYLLYO....',
      '....OYLLYYO.....',
      '....OYYGGO......',
      '...OOGGDO.......',
      '...OGGDO........',
      '..OGGDO.........',
      '..OGDO..........',
      '.OGDO...........',
      '.OOO............',
      '................',
    ],
    palette: {
      O: '#241908',
      L: '#fef08a',
      Y: '#eab308',
      G: '#ca8a04',
      D: '#854d0e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CARROT]: {
    rows: [
      '................',
      '.........OO.OO..',
      '........OGGOGGO.',
      '........OGGGGGO.',
      '.......OOGGGOO..',
      '......OOFLLFO...',
      '.....OOFFLLFO...',
      '....OOFLLFFO....',
      '...OOFFFFDO.....',
      '...OFFFDOO......',
      '..OFFFDO........',
      '..OFFDO.........',
      '.OFFDO..........',
      '.OODO...........',
      '.OO.............',
      '................',
    ],
    palette: {
      O: '#241206',
      G: '#22c55e',
      L: '#fdba74',
      F: '#f97316',
      D: '#c2410c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_PEPPER]: {
    rows: [
      '................',
      '........OOO.....',
      '.......OGGGO....',
      '.......OOGOO....',
      '......OORFFO....',
      '.....ORFFYYFO...',
      '....ORFFYYFFO...',
      '....ORRFFFFRO...',
      '...ORRRFFRRRO...',
      '...ODRRRRRDO....',
      '....ODRRRDO.....',
      '.....ODRRDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#240906',
      G: '#16a34a',
      D: '#991b1b',
      R: '#dc2626',
      F: '#f97316',
      Y: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BAKED_BREAD]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '..OOHHHHHHHHOO..',
      '.OHHLLHHLLHHHLO.',
      '.OHLLLLLLLLLLMO.',
      'OHHLLMMLLMMLLMMO',
      'OMMMMMMMMMMMMMMO',
      'OMMMDDDDDDDDMMMO',
      '.ODDDDDDDDDDDDO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#241408',
      H: '#fde68a',
      L: '#f59e0b',
      M: '#d97706',
      D: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VEGETABLE_STEW]: {
    rows: [
      '................',
      '.....O...O......',
      '....OWO.OWO.....',
      '.....O...O......',
      '..OOOOOOOOOOOO..',
      '.OSGFFGGGGFFGSO.',
      '.OSFFGYYGGFFGSO.',
      '.OSSSSSSSSSSSSO.',
      '..OBBBBBBBBBBO..',
      '..OBBDDDDDDBBO..',
      '...OBBBBBBBBO...',
      '....ODDDDDDO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1a110b',
      W: '#e2e8f0',
      S: '#cbd5e1',
      G: '#22c55e',
      F: '#f97316',
      Y: '#fde047',
      B: '#92582c',
      D: '#593318',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SPICY_FIRE_STEW]: {
    rows: [
      '................',
      '.....O...O......',
      '....OYO.OFO.....',
      '.....O...O......',
      '..OOOOOOOOOOOO..',
      '.OSRFFYYYYFFRSO.',
      '.OSFFRRRRRRFFSO.',
      '.OSSSSSSSSSSSSO.',
      '..OBBBBBBBBBBO..',
      '..OBBDDDDDDBBO..',
      '...OBBBBBBBBO...',
      '....ODDDDDDO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1f0b08',
      S: '#94a3b8',
      R: '#dc2626',
      F: '#f97316',
      Y: '#fde047',
      B: '#7c2d12',
      D: '#451a03',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EXPLORER_RATION]: {
    rows: [
      '................',
      '................',
      '...OOOOOOOOOO...',
      '..OBBBBBBBBBBO..',
      '.OBBHHHHHHHHBBO.',
      '.OBBHLLBBLLHBBO.',
      '.OBBHHBBBBHHBBO.',
      '.OBBBGGFFGGBBBO.',
      '.OBBBGGFFGGBBBO.',
      '.OBBDDDDDDDDBBO.',
      '..OBBDDDDDDBBO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1a110b',
      B: '#92582c',
      D: '#5c3317',
      H: '#fde68a',
      L: '#f59e0b',
      G: '#22c55e',
      F: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN]: {
    rows: [
      '................',
      '................',
      '.........OO.....',
      '........ORRO....',
      '.......OOWWOO...',
      '.......OWEWWO...',
      '.......OWWWYOO..',
      '....OOOWWWOO....',
      '...OWWWWWWWOO...',
      '..OWWWLLWWWWWO..',
      '..OWWLLLLWWWWO..',
      '...OWWWWWWWWO...',
      '....OOWWWWOO....',
      '......O..O......',
      '.....OY..YO.....',
      '................',
    ],
    palette: {
      O: '#1c1917',
      W: '#fafaf9',
      L: '#e7e5e4',
      R: '#dc2626',
      Y: '#f59e0b',
      E: '#111827',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_COW]: {
    rows: [
      '................',
      '................',
      '..........OO.OO.',
      '.........OHWOHO.',
      '........OWWWWWW.',
      '..OOOOOOWWKEWWO.',
      '.OWWWKKWWWWWWPO.',
      '.OWWKKKWWWWPPPO.',
      '.OWWWWWWWKKWOO..',
      '.OWWLLWWKKWWWO..',
      '.OWWLLWWWWWWWO..',
      '..OOWWWWWWWOO...',
      '...OWO....OWO...',
      '...OWO....OWO...',
      '...OKO....OKO...',
      '................',
    ],
    palette: {
      O: '#18181b',
      W: '#f8fafc',
      L: '#e2e8f0',
      K: '#3f3f46',
      P: '#f9a8d4',
      H: '#d6d3d1',
      E: '#0f172a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CHICKEN_CRATE]: {
    rows: [
      '................',
      '..OOOOOOOOOOOO..',
      '.OBBBBBBBBBBBBO.',
      '.OBLLBWWWWBLLBO.',
      '.OBLLBWEWWBLLBO.',
      '.OBLLBWWYYBLLBO.',
      '.OBBBBBBBBBBBBO.',
      '.OBLLBLLBLLBLBO.',
      '.OBLLBLLBLLBLBO.',
      '.OBDDDDDDDDDDBO.',
      '.OBLLBLLBLLBLBO.',
      '.OBLLBLLBLLBLBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
    ],
    palette: {
      O: '#1c120a',
      B: '#92582c',
      L: '#c28149',
      D: '#5c3317',
      W: '#fafaf9',
      Y: '#f59e0b',
      E: '#111827',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COW_BELL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ORRRRRRO....',
      '....OROOOOOO....',
      '.....OYYYYO.....',
      '....OYLLLLYO....',
      '....OYLLLLYO....',
      '...OYYLLLLYYO...',
      '...OYYLLLLYYO...',
      '..OYYYLLLLYYYO..',
      '..OYYYDDDDYYYO..',
      '..OYYYYYYYYYYO..',
      '...OOOOYYOOOO...',
      '......OYYO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#1f160c',
      R: '#b91c1c',
      Y: '#eab308',
      L: '#fef08a',
      D: '#a16207',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EGG]: {
    rows: [
      '................',
      '................',
      '......OOOO......',
      '.....OWWWWO.....',
      '....OWLLWWWO....',
      '....OWLWWWWWO...',
      '...OWWWWWWWWO...',
      '...OWWWWWWWWO...',
      '...OWWWWWDDWO...',
      '...OWWWWWWDDWO..',
      '....OWWWWWDDWO..',
      '....OWWWWWDDWO..',
      '.....OOWWWDOO...',
      '.......OOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#292524',
      W: '#fef3c7',
      L: '#fffbeb',
      D: '#e7d5a8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MILK]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '.....ORRRRO.....',
      '......OOOO......',
      '.....OGGGGO.....',
      '....OGWWWWGO....',
      '...OGWWWWWWGO...',
      '...OGWLLLLWGO...',
      '...OGWWWWWWGO...',
      '...OGWWWWWWGO...',
      '...OGWBBBBWGO...',
      '...OGWWWWWWGO...',
      '...OGWWWWWWGO...',
      '....OGGGGGGO....',
      '.....OOOOOO.....',
      '................',
    ],
    palette: {
      O: '#1e293b',
      R: '#dc2626',
      G: '#cbd5e1',
      W: '#f8fafc',
      L: '#ffffff',
      B: '#93c5fd',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BASIC_FISHING_ROD]: {
    rows: [
      '................',
      '...........OO...',
      '..........OBLO..',
      '.........OBLO.S.',
      '........OBLO..S.',
      '.......OBLO...S.',
      '......OBLO....S.',
      '.....OBLO.....S.',
      '....OBLO......S.',
      '...OBLO......OR.',
      '..OBLO.......OR.',
      '.OBLO........OW.',
      '.OBO..........O.',
      '..O.............',
      '................',
      '................',
    ],
    palette: {
      O: '#1c120a',
      B: '#854d0e',
      L: '#ca8a04',
      S: '#e2e8f0',
      R: '#ef4444',
      W: '#f8fafc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ADVANCED_FISHING_ROD]: {
    rows: [
      '................',
      '...........OO...',
      '..........OICO..',
      '.........OICO.S.',
      '........OICO..S.',
      '.......OICO...S.',
      '......OICO....S.',
      '.....OICO.....S.',
      '....OICO......S.',
      '...OGCO......OC.',
      '..OGGO.......OY.',
      '.OIGO........OC.',
      '.OIO..........O.',
      '..O.............',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      I: '#64748b',
      C: '#38bdf8',
      G: '#f59e0b',
      S: '#f1f5f9',
      Y: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FISHING_BAIT]: {
    rows: [
      '................',
      '................',
      '.....OOOO.......',
      '....OPPPPO......',
      '...OPLLLPPO.....',
      '...OPPPOOPO.....',
      '....OOO..OPO....',
      '........OPPP....',
      '......OOPPPLPO..',
      '.....OPPPPLPPO..',
      '....OPPLLLPPPO..',
      '....OPPPOOOOO...',
      '.....OOOO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#2e1018',
      P: '#f472b6',
      L: '#fbcfe8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_RIVER_TROUT]: {
    rows: [
      '................',
      '................',
      '................',
      '......OOOOOO....',
      '....OOBBBBBBOO..',
      '..OOBBLLLLBBBOO.',
      '.OBBBLLSSLLBEBO.',
      '.OBBSSSSSSSSBBO.',
      '.OBBBBSSSSBBBBO.',
      '..OOBBBBBBBBOO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      B: '#0d9488',
      L: '#5eead4',
      S: '#f1f5f9',
      E: '#111827',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_OCEAN_PERCH]: {
    rows: [
      '................',
      '................',
      '.......OOOO.....',
      '.....OOBBBBOO...',
      '...OOBBCCCCBBO..',
      '..OBBCCLLLLCCBO.',
      '.OBBCCCLLCCCEBO.',
      '.OBBCCCCCCCCBBO.',
      '..OBBDDDDDDBBO..',
      '...OOBBBBBBOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0c192c',
      B: '#0284c7',
      C: '#38bdf8',
      L: '#bae6fd',
      D: '#0369a1',
      E: '#0f172a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CAVE_CATFISH]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOOO....',
      '...OOPPPPPPPPO..',
      '..OPPLLLLLPPPO..',
      '.OPPPPLLLLPPPEO.',
      '.OPPPPPPPPPPPOW.',
      '.OPPPDDDDDPPOW..',
      '..OOPPPPPPPPO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e1b2e',
      P: '#6366f1',
      L: '#a5b4fc',
      D: '#4338ca',
      W: '#cbd5e1',
      E: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOON_CARP]: {
    rows: [
      '................',
      '................',
      '......OOOOOO....',
      '....OOCCCCCCO...',
      '..OOCCLLLLLCCO..',
      '.OCCLLWWWWLLCEO.',
      '.OCCLLWWWWLLCCO.',
      '.OCCCLLLLLLCCCO.',
      '..OOCCCCCCCCOO..',
      '....OOOOOOOO....',
      '.......OO.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#172554',
      C: '#60a5fa',
      L: '#dbeafe',
      W: '#ffffff',
      E: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GOLDEN_KOI]: {
    rows: [
      '................',
      '................',
      '......OOOOOO....',
      '....OOGGGGGGO...',
      '..OOGGYYYYYGGO..',
      '.OGGYYLLRRYYGEO.',
      '.OGGYYYYRRYYGGO.',
      '.OGGGYYYYYYGGGO.',
      '..OOGGGGGGGGOO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#451a03',
      G: '#d97706',
      Y: '#facc15',
      L: '#fef9c3',
      R: '#ef4444',
      E: '#111827',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRILLED_FISH]: {
    rows: [
      '................',
      '......S..S......',
      '.......S..S.....',
      '................',
      '.....OOOOOOOO...',
      '...OOBBBBBBBBO..',
      '..OBBKKBBBBKKBO.',
      '.OBBBKKBBBBKKBO.',
      '.OBBBBBLLLLBBBO.',
      '..OOBBBBBBBBOO..',
      '...OOGGGGGGOO...',
      '..OOGGGGGGGGOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1c120a',
      B: '#c2410c',
      K: '#7c2d12',
      L: '#fdba74',
      G: '#64748b',
      S: '#e2e8f0',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FARM_OMELETTE]: {
    rows: [
      '................',
      '................',
      '....OOOOOOOO....',
      '..OOYYYYYYYYOO..',
      '.OYYLLLLLLYYYYO.',
      '.OYYLLGGOOYYYYO.',
      '.OYYYYGGCCYYYYO.',
      '.OYYYYYYCCYYYYO.',
      '..OOYYYYYYYYOO..',
      '..OODDDDDDDDOO..',
      '...OOWWWWWWOO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#292524',
      Y: '#facc15',
      L: '#fef08a',
      G: '#22c55e',
      C: '#f97316',
      D: '#ca8a04',
      W: '#e2e8f0',
    },
  },
  // Phase 8.2 Ancient Echoes Trophies, Display Pedestal & Mythic Items
  [PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_FIRE_TROPHY]: {
    rows: [
      '......PPPP......',
      '....PPFFFFPP....',
      '...PFFYYYYFFP...',
      '..POFFYWWYFFOP..',
      '..POOOFFFFOOOP..',
      '...POGFFFFGOP...',
      '....POGGGGOP....',
      '.....POGGOP.....',
      '.....POGGOP.....',
      '....PPGGGGPP....',
      '...POOOOOOOOP...',
      '..POODDDDDDOOP..',
      '..POODPPPPDOOP..',
      '..POODDDDDDOOP..',
      '.POOOOOOOOOOOOP.',
      '................',
    ],
    palette: {
      O: '#1c1917',
      P: '#c026d3',
      F: '#f97316',
      Y: '#facc15',
      W: '#fef9c3',
      G: '#f59e0b',
      D: '#44403c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_WATER_TROPHY]: {
    rows: [
      '......PPPP......',
      '....PPCCCCPP....',
      '...PCCLLLLCCP...',
      '..POCCLWWLCCOP..',
      '..POOOCCCCOOOP..',
      '...POGCCCCGOP...',
      '....POGGGGOP....',
      '.....POGGOP.....',
      '.....POGGOP.....',
      '....PPGGGGPP....',
      '...POOOOOOOOP...',
      '..POODDDDDDOOP..',
      '..POODPPPPDOOP..',
      '..POODDDDDDOOP..',
      '.POOOOOOOOOOOOP.',
      '................',
    ],
    palette: {
      O: '#0f172a',
      P: '#a855f7',
      C: '#06b6d4',
      L: '#67e8f9',
      W: '#ecfeff',
      G: '#eab308',
      D: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_EARTH_TROPHY]: {
    rows: [
      '......PPPP......',
      '....PPEEEEPP....',
      '...PEELLLLEEP...',
      '..POEELWWLEEOP..',
      '..POOOEEEEOOOP..',
      '...POGEEEEGOP...',
      '....POGGGGOP....',
      '.....POGGOP.....',
      '.....POGGOP.....',
      '....PPGGGGPP....',
      '...POOOOOOOOP...',
      '..POODDDDDDOOP..',
      '..POODPPPPDOOP..',
      '..POODDDDDDOOP..',
      '.POOOOOOOOOOOOP.',
      '................',
    ],
    palette: {
      O: '#141a12',
      P: '#a855f7',
      E: '#65a30d',
      L: '#bef264',
      W: '#f7fee7',
      G: '#d97706',
      D: '#3f3f46',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ECHO_AIR_TROPHY]: {
    rows: [
      '......PPPP......',
      '....PPAAAAPP....',
      '...PAALLLLAAP...',
      '..POAALWWLAAOP..',
      '..POOOAAAAOOOP..',
      '...POGAAAAGOP...',
      '....POGGGGOP....',
      '.....POGGOP.....',
      '.....POGGOP.....',
      '....PPGGGGPP....',
      '...POOOOOOOOP...',
      '..POODDDDDDOOP..',
      '..POODPPPPDOOP..',
      '..POODDDDDDOOP..',
      '.POOOOOOOOOOOOP.',
      '................',
    ],
    palette: {
      O: '#1e1b4b',
      P: '#c084fc',
      A: '#38bdf8',
      L: '#bae6fd',
      W: '#ffffff',
      G: '#facc15',
      D: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DISPLAY_PEDESTAL]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..OOOOOOOOOOOO..',
      '.OGGLLLLLLLLGGO.',
      '.OGGVVVVVVVVGGO.',
      '..OOOOOOOOOOOO..',
      '....OSSSSSSO....',
      '....OSDDDDSSO...',
      '....OSDGDDSSO...',
      '...OSSSSSSSSO...',
      '..OOGGGGGGGGOO..',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#1c1917',
      G: '#d97706',
      L: '#fde047',
      V: '#7e22ce',
      S: '#64748b',
      D: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ECHO_RESONATOR]: {
    rows: [
      '......OOOO......',
      '....OOPPPPOO....',
      '...OPPLWWLPPO...',
      '..OPPLWWWWLPPO..',
      '..OPCCWWWWFFPO..',
      '.OPCCCWWWWFFFPO.',
      '.OPCEEWWWWAAAPO.',
      '..OPEEWWWWAAOP..',
      '..OPPLWWWWLPPO..',
      '...OOGGLLGGOO...',
      '....OOGGGGOO....',
      '.....OOGGOO.....',
      '.....OOGGOO.....',
      '....OOGGGGOO....',
      '.....OOOOOO.....',
      '................',
    ],
    palette: {
      O: '#140b24',
      P: '#9333ea',
      L: '#e879f9',
      W: '#ffffff',
      C: '#06b6d4',
      F: '#f97316',
      E: '#84cc16',
      A: '#38bdf8',
      G: '#f59e0b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ECHO_SHARD]: {
    rows: [
      '.......OO.......',
      '......OLLO......',
      '.....OLWWLO.....',
      '....OLWPPWLO....',
      '...OLWPCCPWLO...',
      '...OPPCCCCPPO...',
      '..OPPPCCFFPPPO..',
      '..OPPPFFFFPPPO..',
      '...OPPFLLFPPO...',
      '...OODPPPDDOO...',
      '....OODPPDOO....',
      '.....OODDOO.....',
      '......OODO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#1b1030',
      P: '#9333ea',
      L: '#f0abfc',
      W: '#ffffff',
      C: '#22d3ee',
      F: '#fb923c',
      D: '#581c87',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ECHO_PRISM_AMULET]: {
    rows: [
      '....OOOOOOOO....',
      '...OGG....GGO...',
      '..OG........GO..',
      '..OG........GO..',
      '...OG......GO...',
      '....OOGGGGOO....',
      '....OGPPPPGO....',
      '...OGPWWWWPGO...',
      '...OGPFWWCPGO...',
      '...OGPEWWAPGO...',
      '....OGPPPPGO....',
      '.....OGLLGO.....',
      '......OGGO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#1c1028',
      G: '#f59e0b',
      P: '#9333ea',
      L: '#e879f9',
      W: '#ffffff',
      F: '#f97316',
      C: '#06b6d4',
      E: '#84cc16',
      A: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ECHO_BANNER]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OGGGGGGGGGGGGO.',
      '..OOVVVVVVVVOO..',
      '...OVPPWWPPVO...',
      '...OVPWWWWPVO...',
      '...OVPFWWCPVO...',
      '...OVPEWWAPVO...',
      '...OVPPWWPPVO...',
      '...OVVVGGVVVO...',
      '...OVVVGGVVVO...',
      '...OVVVVVVVVO...',
      '...OVVO..OVVO...',
      '...OVO....OVO...',
      '...OO......OO...',
      '................',
      '................',
    ],
    palette: {
      O: '#1c1028',
      G: '#facc15',
      V: '#4c1d95',
      P: '#a855f7',
      W: '#ffffff',
      F: '#f97316',
      C: '#06b6d4',
      E: '#84cc16',
      A: '#38bdf8',
    },
  },
  // v1.0.1 Natural Trees, Sapling, Wild Bush & Axes
  [PROCEDURAL_TEXTURE_KEYS.TILE_TREE_TRUNK]: {
    rows: [
      '....ODBMBLDO....',
      '....OBMBLMDO....',
      '....OBDMBBDO....',
      '....ODBMBLDO....',
      '....OBLMBBDO....',
      '....OBDMBMDO....',
      '....ODBMBLDO....',
      '....OBMBBMDO....',
      '....OBDMLMDO....',
      '....ODBMBLDO....',
      '....OBLMBBDO....',
      '....OBDMBMDO....',
      '....ODBMBLDO....',
      '...OOBMBBMDOO...',
      '...ODBMBMLDDO...',
      '..OODBBBBBBDOO..',
    ],
    palette: {
      O: '#261409',
      D: '#4a2a14',
      B: '#704120',
      M: '#8c552b',
      L: '#ad6d3b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TREE_LEAVES]: {
    rows: [
      '.DGGLLGGGGGLLGD.',
      'DGGLLHGGGGLLHGGD',
      'GGLHLLGGDGLLLGGD',
      'GGGLLGGGGGGLLGDD',
      'DGGGGLLGGGGGGDGG',
      'GGDGLHLLGGDGLHGG',
      'GGDDGLLGGGGLLGGD',
      'DGGGGGDDGGGGGDDD',
      'GGLLGGGGLLGGGGGD',
      'GLHLLGGGLHLLGGDD',
      'GLLGGDDGGLLGDDGG',
      'DGGGGGGDGGGGGDGD',
      'DDGGLLGGDGGLLGDD',
      'DGGLLHGGGGLLGGDO',
      'ODDGGGDGDDGGDDDO',
      '.OODDDODODDDDOO.',
    ],
    palette: {
      O: '#14381c',
      D: '#1f5e2c',
      G: '#2f853a',
      L: '#4eb34d',
      H: '#86e06e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TREE_SAPLING]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.....OOOOO......',
      '....OGLLHGO.....',
      '...OGGLLGGGO....',
      '...ODGGGGGDO....',
      '....OOGGGGO.....',
      '......OOBO......',
      '....OOGBBO......',
      '....OGLBBO......',
      '.....OOBBO......',
      '......OBBO......',
      '.....OOBBOO.....',
      '....OODBBDOO....',
    ],
    palette: {
      O: '#142612',
      D: '#245c26',
      G: '#38963c',
      L: '#5ec454',
      H: '#96e87c',
      B: '#7a4924',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WILD_BUSH]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '....OOO..OOO....',
      '...OGHGOOGHGO...',
      '..OGLLGGGGLLGO..',
      '.OGGGLGGRGGGLGO.',
      '.ODGGGGGGGGGGDO.',
      'ODGGYGGGGLGGGGDO',
      'ODDGGGGGDGGGDDDO',
      '.ODDDGDDDDGGDDO.',
      '..OOOOOOOOOOOO..',
    ],
    palette: {
      O: '#102614',
      D: '#1f5927',
      G: '#32853a',
      L: '#52b54c',
      H: '#86de6e',
      R: '#e85d75',
      Y: '#f6d55c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_AXE]: {
    rows: [
      '................',
      '......OOOOO.....',
      '.....OLLLLBO....',
      '....OLLMLLBBO...',
      '....OLMMBBBBO...',
      '....OOBBBBBBO...',
      '.....OODBBHO....',
      '......OOHHO.....',
      '.......OOHHO....',
      '........OOHHO...',
      '.........OOHHO..',
      '..........OOHHO.',
      '...........OOHHO',
      '............OOHO',
      '.............OO.',
      '................',
    ],
    palette: {
      O: '#1a110b',
      D: '#593319',
      B: '#854e27',
      M: '#a66838',
      L: '#cf8f55',
      H: '#7a4a24',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_AXE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OWWSSSSO....',
      '...OWWWSSDDDO...',
      '...OWWSSDDDDO...',
      '...OOWSSDDDDO...',
      '....OODDDDHO....',
      '......OOHHO.....',
      '.......OOHHO....',
      '........OOHHO...',
      '.........OOHHO..',
      '..........OOHHO.',
      '...........OOHHO',
      '............OOHO',
      '.............OO.',
      '................',
    ],
    palette: {
      O: '#121620',
      W: '#f1f5f9',
      S: '#cbd5e1',
      D: '#64748b',
      H: '#8a552c',
    },
  },
  // v1.2.0 Mobility Blocks, Grappling Hook & Shared 4-Bit Auto-Tiling Overlays
  [PROCEDURAL_TEXTURE_KEYS.TILE_WOODEN_PLATFORM]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'LHHHHHHLHHHHHHHH',
      'WMMMMMMNMMMMMMMM',
      'WDDDDDDNDDDDDDDD',
      'OOOOOOOOOOOOOOOO',
      '..OO........OO..',
      '..OD........DO..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#24160c',
      H: '#deb075',
      L: '#f0cc96',
      M: '#b57b42',
      W: '#9c6633',
      D: '#70441f',
      N: '#4a2d15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CLIMBING_ROPE]: {
    rows: [
      '......OLLO......',
      '......OMDO......',
      '......ODLO......',
      '......OLMO......',
      '.....OOMMOO.....',
      '.....ODDDDO.....',
      '......OLLO......',
      '......OMDO......',
      '......ODLO......',
      '......OLMO......',
      '......OMDO......',
      '.....OOMMOO.....',
      '.....ODDDDO.....',
      '......OLLO......',
      '......OMDO......',
      '......ODLO......',
    ],
    palette: {
      O: '#2a1d11',
      L: '#e7c68c',
      M: '#c29656',
      D: '#8a6232',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRAPPLING_HOOK]: {
    rows: [
      '.........OO.....',
      '........OSSO....',
      '......OOSSWO....',
      '.....OSSOOSSO...',
      '....OSWO..OSSO..',
      '....OSO...OSSO..',
      '.....O...OSSO...',
      '........OSSO....',
      '.......OSSO.....',
      '......ODSO......',
      '.....ORRDO......',
      '....ORMMO.......',
      '...ORMMO........',
      '..ORMMO.........',
      '..OOMO..........',
      '...OO...........',
    ],
    palette: {
      O: '#141923',
      W: '#f8fafc',
      S: '#cbd5e1',
      D: '#64748b',
      R: '#e3bf85',
      M: '#a67a42',
    },
  },
  // v1.3.0 — 12 New Spell Icons (Fire, Water, Earth, Air)
  [PROCEDURAL_TEXTURE_KEYS.SPELL_FLAME_WAVE]: {
    rows: [
      '................',
      '.........OO.....',
      '.......OORRO....',
      '.....OORROYO....',
      '....ORROYYYO....',
      '..OORROYYWYO....',
      '.ORROOYYWWYO....',
      '.ORROYYWWWYO....',
      '..ORROYYWWYO....',
      '...OORROYYYO....',
      '....ORROOYO.....',
      '.....OORROO.....',
      '......ORRO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#2b0905',
      R: '#dc2626',
      Y: '#f97316',
      W: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_LAVA_BURST]: {
    rows: [
      '.......OO.......',
      '......OYYO......',
      '....OOYWWYOO....',
      '...ORRYWWYRRO...',
      '..ORRYYWWYYRRO..',
      '..ORRYWWWWYRRO..',
      '.ORRYYWWWWYYRRO.',
      '.ORRYWWWWWWYRRO.',
      '.ORRRYYWWYYRRRO.',
      '..ORRRYYYYRRRO..',
      '..ODORRRRRRODO..',
      '.ODDDORRRRODDDO.',
      '.ODDDDDDDDDDDDO.',
      '..ODDDODDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#1c0907',
      D: '#44403c',
      R: '#dc2626',
      Y: '#f97316',
      W: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_FIRE_RING_SPELL]: {
    rows: [
      '....OOOOOOOO....',
      '..OORRYYYYRROO..',
      '.ORRYYWWWWYYRRO.',
      '.ORYWWOOOOOWYRO.',
      'ORYWOO....OOWYRO',
      'ORYWO..OO..OWYRO',
      'ORWO..OYYO..OWRO',
      'ORWO..YWWY..OWRO',
      'ORWO..OYYO..OWRO',
      'ORYWO..OO..OWYRO',
      'ORYWOO....OOWYRO',
      '.ORYWWOOOOOWYRO.',
      '.ORRYYWWWWYYRRO.',
      '..OORRYYYYRROO..',
      '....OOOOOOOO....',
      '................',
    ],
    palette: {
      O: '#260805',
      R: '#ef4444',
      Y: '#f97316',
      W: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WATER_BOLT]: {
    rows: [
      '................',
      '..........OO....',
      '........OOCWO...',
      '......OOCBWWO...',
      '....OOCBBWWWO...',
      '..OOCBBBBWWCO...',
      '.OCBBBBWWWWCO...',
      '.OBBBBWWWCCOO...',
      '..OCBBWWCCO.....',
      '...OOCBCCO......',
      '....OOCOO.......',
      '.....OOO........',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#082032',
      B: '#0284c7',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WATER_WAVE]: {
    rows: [
      '................',
      '......OOOOO.....',
      '....OOCWWWCO....',
      '...OCWWCCBBCO...',
      '..OCWCCBBBBCCO..',
      '..OCWCBBOOBBCO..',
      '.OOCWCBBO..OOO..',
      '.OCWWCBBO.......',
      'OCWWCCBBCOOO....',
      'OCWCCBBBBCCCOO..',
      'OCBBBBBBBBBCCCO.',
      'OBBBBBBBBBBBBBO.',
      'OBBBBBBBBBBBBBO.',
      '.OOOOOOOOOOOOO..',
      '................',
      '................',
    ],
    palette: {
      O: '#071c2c',
      B: '#0284c7',
      C: '#22d3ee',
      W: '#ecfeff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WHIRLPOOL_SPELL]: {
    rows: [
      '....OOOOOOOO....',
      '..OOBBCCCCBBOO..',
      '.OBBCWWWWWWCBBO.',
      '.OBCWOOOOOOWCBO.',
      'OBCWO.OCCO.OWCBO',
      'OBWO.OCWWCO.OWBO',
      'OBWO.OWOOWO.OWBO',
      'OBWO.OWCCWO.OWBO',
      'OBWO.OCCCCO.OWBO',
      'OBCWO..OO..OWCBO',
      'OBCCWOOOOOOWCCBO',
      '.OBBCCWWWWCCBBO.',
      '.OOBBBCCCCBBBOO.',
      '..OOOBBBBBBOOO..',
      '.....OOOOOO.....',
      '................',
    ],
    palette: {
      O: '#041826',
      B: '#0369a1',
      C: '#06b6d4',
      W: '#cffafe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_STONE_BOLT]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OODDSSGGO....',
      '..ODDSSLLLGGO...',
      '.ODDSSLLLLSSDO..',
      '.ODDSLLGGLSSDO..',
      '.ODSSGGGGSSSDDO.',
      '.ODSSSSSSDDDDDO.',
      '.ODDDSSDDDDDDDO.',
      '..ODDDDDDDDDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#18181b',
      D: '#57534e',
      S: '#78716c',
      L: '#d6d3d1',
      G: '#a3e635',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_ROCK_WALL]: {
    rows: [
      '....OOOOOOOO....',
      '...OGGLLLLGGO...',
      '..OGGLLLLLLGGO..',
      '..ODDSLLLLSSDO..',
      '..ODSSGGGGSSDO..',
      '..ODDSLLLLSSDO..',
      '..ODDSSGGSSDDDO.',
      '..ODDDDDDDDDDDO.',
      '.OODSSLLLLSSDDDO',
      '.ODDSSGGGGSSDDDO',
      '.ODDDDDDDDDDDDDO',
      '.ODDSLLLLLLSSDDO',
      '.ODDDDDDDDDDDDDO',
      '.OOOOOOOOOOOOOOO',
      '................',
      '................',
    ],
    palette: {
      O: '#1c1917',
      D: '#44403c',
      S: '#78716c',
      L: '#a8a29e',
      G: '#84cc16',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_EARTH_SHIELD]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OGGLLLLLLLLGGO.',
      '.OGLSSSSSSSSGLO.',
      '.OGLSGGGGGGLSGO.',
      '.OGLSGLLLLGLSGO.',
      '.OGLSGLWWLGLSGO.',
      '.OGLSGLLLLGLSGO.',
      '..OGLSGGGGLSGO..',
      '..OGLLSSSSLLGO..',
      '...OGLLSSLLGO...',
      '...OGDDSSDDGO...',
      '....OGDDDDGO....',
      '.....OGDDGO.....',
      '......OGGO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#1c1917',
      D: '#44403c',
      S: '#78716c',
      L: '#d6d3d1',
      G: '#84cc16',
      W: '#ecfccb',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_AIR_LEAP]: {
    rows: [
      '.......OO.......',
      '......OWWO......',
      '.....OWCCWO.....',
      '....OWCCCCWO....',
      '...OWCCWWCCWO...',
      '..OWCCW..WCCWO..',
      '..OOWW....WWOO..',
      '......OWWO......',
      '.....OWCCWO.....',
      '....OWCCCCWO....',
      '...OWCWWWWCWO...',
      '..OOWC....CWOO..',
      '.....OOWWOO.....',
      '....OWCCCCWO....',
      '.....OOOOOO.....',
      '................',
    ],
    palette: {
      O: '#0c1f3a',
      C: '#38bdf8',
      W: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_WIND_BURST]: {
    rows: [
      '.......OO.......',
      '......OWWO......',
      '..OO..OCCO..OO..',
      '.OWWO.OWWO.OWWO.',
      '.OWCCOOWWOOCCWO.',
      '..OCCCWWWWCCCO..',
      'OO.OCWWWWWWCO.OO',
      'WWCCWWWWWWWWCCWW',
      'OO.OCWWWWWWCO.OO',
      '..OCCCWWWWCCCO..',
      '.OWCCOOWWOOCCWO.',
      '.OWWO.OWWO.OWWO.',
      '..OO..OCCO..OO..',
      '......OWWO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#0c2240',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_TORNADO_SPELL]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OCWWWWWWWWWWCO.',
      '.OCCCCCCCCCCCCO.',
      '..OOCWWWWWWCOO..',
      '...OCCCCCCCCO...',
      '...OCWWWWWWCO...',
      '....OCCCCCCOO...',
      '....OCWWWWCO....',
      '.....OCCCCO.....',
      '.....OCWWCO.....',
      '......OCCO......',
      '......OWWO......',
      '.......OO.......',
      '......OWWO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#0c1e36',
      C: '#38bdf8',
      W: '#f0f9ff',
    },
  },
  // v1.3.0 — 6 New Weapon Icons
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_DAGGER]: {
    rows: [
      '................',
      '.............OO.',
      '............OWO.',
      '...........OWSO.',
      '..........OWSDO.',
      '.........OWSDO..',
      '........OWSDO...',
      '.......OWSDO....',
      '.....OOWSDO.....',
      '....OGGSSO......',
      '.....OGGDO......',
      '....OBBGG.......',
      '...OBBO.........',
      '..OOBO..........',
      '..OOO...........',
      '................',
    ],
    palette: {
      O: '#141923',
      W: '#f8fafc',
      S: '#cbd5e1',
      D: '#64748b',
      G: '#d97706',
      B: '#7c2d12',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EMBER_DAGGER]: {
    rows: [
      '................',
      '.............OO.',
      '............OYO.',
      '...........OYFO.',
      '..........OYFRO.',
      '.........OYFRO..',
      '........OYFRO...',
      '.......OYFRO....',
      '.....OOYFRO.....',
      '....OGGFFO......',
      '.....OGGRO......',
      '....ODDGG.......',
      '...ODDO.........',
      '..OODO..........',
      '..OOO...........',
      '................',
    ],
    palette: {
      O: '#240805',
      Y: '#fef08a',
      F: '#f97316',
      R: '#dc2626',
      G: '#fbbf24',
      D: '#44403c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_GREATSWORD]: {
    rows: [
      '.............OOO',
      '............OWWO',
      '...........OWWWO',
      '..........OWSSWO',
      '.........OWSSDO.',
      '........OWSSDO..',
      '.......OWSSDO...',
      '......OWSSDO....',
      '.....OWSSDO.....',
      '...OOWSSDO......',
      '..OGGWWDO.......',
      '...OGGGO........',
      '..OBBGGGO.......',
      '.OBBO..OO.......',
      'OGGO............',
      'OOO.............',
    ],
    palette: {
      O: '#111827',
      W: '#f8fafc',
      S: '#cbd5e1',
      D: '#64748b',
      G: '#eab308',
      B: '#78350f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STONE_WARHAMMER]: {
    rows: [
      '......OOOOOO....',
      '.....OLLLLLLO...',
      '....OLSSGGSSLO..',
      '....OLSGLLGSLO..',
      '....OLSSGGSSLO..',
      '.....ODDDDDDO...',
      '......OOBBOO....',
      '.......OBBO.....',
      '......OBBO......',
      '.....OBBO.......',
      '....OBBO........',
      '...OBBO.........',
      '..OBBO..........',
      '.OGGO...........',
      '.OOO............',
      '................',
    ],
    palette: {
      O: '#18181b',
      L: '#d6d3d1',
      S: '#78716c',
      D: '#44403c',
      G: '#84cc16',
      B: '#78350f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_CROSSBOW]: {
    rows: [
      '................',
      '.........OOO....',
      '........OSSOO...',
      '.......OSOOSSO..',
      '......OSO..OSSO.',
      '....OOSOWWWWOSSO',
      '...OBBSSWWWWSSO.',
      '..OBBBSSOOOOSSO.',
      '...OBBSSO..OSSO.',
      '....OOSO...OSO..',
      '.....OO...OSO...',
      '.........OOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#141923',
      S: '#94a3b8',
      W: '#f8fafc',
      B: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TIDAL_GRIMOIRE]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGBBBBBBBBO..',
      '..OGBCCCCCCBBO..',
      '..OGBCWWWWCBBO..',
      '..OGBCWCCWCBBO..',
      '..OGBCWWWWCBBO..',
      '..OGBCCCCCCBBO..',
      '..OGBBBBBBBBBO..',
      '..OGGCCCCCCCBO..',
      '..OGBBBBBBBBBO..',
      '..OGGWWWWWWWW...',
      '..OGGCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#071c2c',
      B: '#0369a1',
      C: '#22d3ee',
      W: '#ecfeff',
      G: '#eab308',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_TOP]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'HHHHHHHHHHHHHHHH',
      'LLLLLLLLLLLLLLLL',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      D: 'rgba(8,12,20,0.42)',
      H: 'rgba(255,255,255,0.28)',
      L: 'rgba(255,255,255,0.10)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_RIGHT]: {
    rows: [
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
      '..............LS',
    ],
    palette: {
      S: 'rgba(6,10,18,0.56)',
      L: 'rgba(6,10,18,0.22)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_BOTTOM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      'LLLLLLLLLLLLLLLL',
      'SSSSSSSSSSSSSSSS',
    ],
    palette: {
      S: 'rgba(5,9,16,0.58)',
      L: 'rgba(5,9,16,0.24)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_EDGE_LEFT]: {
    rows: [
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
      'DH..............',
    ],
    palette: {
      D: 'rgba(6,10,18,0.44)',
      H: 'rgba(255,255,255,0.20)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_TL]: {
    rows: [
      'DH..............',
      'HL..............',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      D: 'rgba(8,12,20,0.34)',
      H: 'rgba(255,255,255,0.34)',
      L: 'rgba(255,255,255,0.14)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_TR]: {
    rows: [
      '..............HD',
      '..............LS',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      D: 'rgba(6,10,18,0.48)',
      H: 'rgba(255,255,255,0.24)',
      L: 'rgba(6,10,18,0.20)',
      S: 'rgba(6,10,18,0.38)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_BL]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      'SL..............',
      'DS..............',
    ],
    palette: {
      D: 'rgba(5,8,15,0.56)',
      S: 'rgba(5,8,15,0.38)',
      L: 'rgba(5,8,15,0.20)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_CORNER_BR]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..............LS',
      '..............SD',
    ],
    palette: {
      D: 'rgba(4,7,14,0.62)',
      S: 'rgba(4,7,14,0.44)',
      L: 'rgba(4,7,14,0.24)',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.AUTOTILE_INNER_AO]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DAAAAAAAAAAAAAAD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DA............AD',
      'DAAAAAAAAAAAAAAD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      D: 'rgba(5,8,16,0.34)',
      A: 'rgba(5,8,16,0.14)',
    },
  },
  // v1.4.0 Obsidian, Enchanting Table, Buckets, Water Breathing Potion & 4 New NPCs
  [PROCEDURAL_TEXTURE_KEYS.TILE_OBSIDIAN]: {
    rows: [
      'DDDDDBBDDDDDBDDD',
      'DBBPPBBBBDDDDBDD',
      'DBPGGPPBDDDDDBDD',
      'DDBBPPBDDDDPBBDD',
      'DDDDDBDDDDPPGBDD',
      'DDPBBDDDDDBPPBDD',
      'DPGGBDDDDDDBBDDD',
      'DDPPBDDDDDDDDDDD',
      'DDDDDBBDDDDPPBDD',
      'DDDDPGBDDDPGGBDD',
      'DDDBPPBDDDBPPBDD',
      'DDBBDDDDDDDBBDDD',
      'DBPPBDDDDDDDBDDD',
      'DBPGBDDPBBDDDBDD',
      'DDBBDDDGBBDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      D: '#140926',
      B: '#251042',
      P: '#5b21b6',
      G: '#a855f7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ENCHANTING_TABLE]: {
    rows: [
      '......GGGG......',
      '.....GYYYYG.....',
      '....GYYPPYYG....',
      '.....GYYYYG.....',
      '....OCCCCCCOO...',
      '...ORRRRRRRRO...',
      '..ORRGYYYYGRRO..',
      '..OOOOOOOOOOOO..',
      '..ODDDPPPPDDDO..',
      '...ODDPGGPDDO...',
      '...ODDPPPPDDO...',
      '...ODDDDDDDDO...',
      '..OODDDPPDDDOO..',
      '..ODDDPGGPDDDO..',
      '.OODDDDDDDDDDOO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#0f071f',
      D: '#241142',
      P: '#7e22ce',
      G: '#d8b4fe',
      C: '#38bdf8',
      R: '#991b1b',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_OBSIDIAN]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOBBBBOO....',
      '...OBBPPPGGBO...',
      '..OBPPGGPPBBBO..',
      '..OBPGGPPBBBBDO.',
      '.OBBBPPBBBBDDDO.',
      '.OBBBBBPPBDDDDO.',
      '.OBBPPGGPBBDDDO.',
      '..OBPPGBBBDDDO..',
      '..OBBBBBDDDDDO..',
      '...OBBDDDDDDO...',
      '....OODDDDDO....',
      '......OOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0b0516',
      D: '#1b0b33',
      B: '#311459',
      P: '#7c3aed',
      G: '#c084fc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_BUCKET]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OSSSSSSO....',
      '...OS......SO...',
      '..OOSSSSSSSSOO..',
      '..OLLLLLLLLLLO..',
      '..OSDDDDDDDDSO..',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '....OSLSSDSO....',
      '....OSLSSDSO....',
      '....OSDDDDSO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      L: '#e2e8f0',
      S: '#94a3b8',
      D: '#475569',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_BUCKET]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OSSSSSSO....',
      '...OS..WW..SO...',
      '..OOCCCCCCCCOO..',
      '..OCWWBBBBBBCO..',
      '..OSBBBBBBBBSO..',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '....OSLSSDSO....',
      '....OSLSSDSO....',
      '....OSDDDDSO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      L: '#e2e8f0',
      S: '#94a3b8',
      D: '#475569',
      C: '#38bdf8',
      B: '#0284c7',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_LAVA_BUCKET]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OSSSSSSO....',
      '...OS..YY..SO...',
      '..OOYYYYYYYYOO..',
      '..OYFFRRRRRRYO..',
      '..OSRRRRRRRRS0..',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '...OSLSSSSDSO...',
      '....OSLSSDSO....',
      '....OSLSSDSO....',
      '....OSDDDDSO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      '0': '#0f172a',
      L: '#e2e8f0',
      S: '#94a3b8',
      D: '#475569',
      Y: '#facc15',
      F: '#f97316',
      R: '#dc2626',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_BREATHING_POTION]: {
    rows: [
      '................',
      '......OOOO......',
      '......OYYO......',
      '......OOOO......',
      '.....OGGGGO.....',
      '.....OGWWGO.....',
      '....OGCCCCGO....',
      '...OGCWBBBCGO...',
      '...OGCBBBBBG0...',
      '...OGBBBBBBGO...',
      '...OGBWWWWBGO...',
      '....OGBBBBGO....',
      '.....OGGGGO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#0c192c',
      '0': '#0c192c',
      Y: '#b45309',
      G: '#cbd5e1',
      W: '#e0f2fe',
      C: '#38bdf8',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_ALCHEMIST]: {
    rows: [
      '.....OOOOOO.....',
      '....OPPPPPPO....',
      '...OPPHHHHPPO...',
      '...OSSSSSSSSO...',
      '...OSESSSSESO...',
      '....OSSSSSSO....',
      '...OOTTTTTTOO...',
      '..OTTTCCCCCTTO..',
      '..OTTTCCGGCTTO..',
      '..OOTTTTTTTTOO..',
      '...OTTTTTTTTO...',
      '...OTTTYYTTTO...',
      '....OTTTTTTO....',
      '....OOB..BOO....',
      '....OOB..BOO....',
      '....OOO..OOO....',
    ],
    palette: {
      O: '#140f1f',
      P: '#7e22ce',
      H: '#a855f7',
      S: '#f5cba7',
      E: '#1e1b4b',
      T: '#0f766e',
      C: '#2dd4bf',
      G: '#a7f3d0',
      Y: '#facc15',
      B: '#451a03',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_MAGE]: {
    rows: [
      '......OOOO......',
      '.....OIIIIO.....',
      '....OIIYYIIO....',
      '..OOIIIIIIIIOO..',
      '...OSSSSSSSSO...',
      '...OSESSSSESO...',
      '....OSWWWWSSO...',
      '...OOIIIIIIOO...',
      '..OIIIPPPPIIIO..',
      '..OIIPPYYPPIIO..',
      '..OOIIIIIIIIOO..',
      '...OIIIIIIIIO...',
      '....OIIYYIIO....',
      '....OII..IIO....',
      '....OOB..BOO....',
      '....OOO..OOO....',
    ],
    palette: {
      O: '#0f1026',
      I: '#312e81',
      P: '#6366f1',
      Y: '#facc15',
      S: '#f5cba7',
      E: '#0f172a',
      W: '#e2e8f0',
      B: '#1e293b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_GUARD]: {
    rows: [
      '.....OOOOOO.....',
      '....ORRRRRRO....',
      '...OLLLLLLLLO...',
      '...OLDDDDDDLO...',
      '...OSSSSSSSSO...',
      '...OSESSSSESO...',
      '...OOLLLLLLOO...',
      '..OLLLRRRRLLLO..',
      '..OLLLRYYRLLLO..',
      '..OOLLLLLLLLOO..',
      '...OLDDDDDDLO...',
      '...OLLL..LLLO...',
      '....OLL..LLO....',
      '....ODD..DDO....',
      '....OOB..BOO....',
      '....OOO..OOO....',
    ],
    palette: {
      O: '#0f172a',
      R: '#dc2626',
      L: '#cbd5e1',
      D: '#64748b',
      S: '#f5cba7',
      E: '#0f172a',
      Y: '#facc15',
      B: '#451a03',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_FISHERMAN]: {
    rows: [
      '....OOOOOOOO....',
      '...OYYYYYYYYO...',
      '..OYYYYYYYYYYO..',
      '...OSSSSSSSSO...',
      '...OSESSSSESO...',
      '....OSWWWWSSO...',
      '...OOBBBBBBOO...',
      '..OBBBCCCCBBBO..',
      '..OBBBCYYCBBBO..',
      '..OOBBBBBBBBOO..',
      '...OBBBBBBBBO...',
      '...ODDDDDDDDO...',
      '....ODD..DDO....',
      '....OOB..BOO....',
      '....OOB..BOO....',
      '....OOO..OOO....',
    ],
    palette: {
      O: '#0f172a',
      Y: '#eab308',
      S: '#f5cba7',
      E: '#0f172a',
      W: '#cbd5e1',
      B: '#1d4ed8',
      C: '#38bdf8',
      D: '#475569',
    },
  },
  // v1.5.0 Player Shop Stall & 4 Fantasy Animals + Items
  [PROCEDURAL_TEXTURE_KEYS.TILE_SHOP_STALL]: {
    rows: [
      '.OOOOOOOOOOOOOO.',
      'ORRWWRRWWRRWWRRO',
      'ORRWWRRWWRRWWRRO',
      'OYYYYYYYYYYYYYYO',
      '.OW..........WO.',
      '.OW..G.G..Y..WO.',
      '.OW.GGG..YYY.WO.',
      '.OW..........WO.',
      'OOWWWWWWWWWWWWOO',
      'OWWWBBBBBBBBWWWO',
      'OWWBBYYYYYYBBWWO',
      'OWWBBYWWWWYBBWWO',
      'OWWWBBBBBBBBWWWO',
      '.OW..........WO.',
      '.OW..........WO.',
      '.OO..........OO.',
    ],
    palette: {
      O: '#1e1b24',
      R: '#dc2626',
      W: '#fef3c7',
      Y: '#f59e0b',
      G: '#34d399',
      B: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_FIRE_RAM]: {
    rows: [
      '................',
      '..OO........OO..',
      '.OYYO......OYYO.',
      '.OYOO.OOOO.OOYO.',
      '..OOORRRRRROOO..',
      '...ORROORRRRO...',
      '..ORROWWORRRRO..',
      '..ORROEWORRRRO..',
      '...ORRRRRRRRO...',
      '..OORFFRRFFROO..',
      '.ORFFRFFRRFFRRO.',
      '.ORRRRRFFRRRRRO.',
      '..ORRRRRRRRRRO..',
      '...OOBB..BBOO...',
      '...OOBB..BBOO...',
      '...OOOO..OOOO...',
    ],
    palette: {
      O: '#1c1917',
      Y: '#fbbf24',
      R: '#ea580c',
      F: '#f97316',
      W: '#fef3c7',
      E: '#0f172a',
      B: '#451a03',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_WATER_DEER]: {
    rows: [
      '..O..........O..',
      '.OCO..O..O..OCO.',
      '..OCCO....OCCO..',
      '...OCCOOOOCCO...',
      '....OBBBBBBO....',
      '...OBBWWBBBBO...',
      '...OBBEWBBBBO...',
      '....OBBBBBBO....',
      '...OOBCCCCBOO...',
      '..OBBCCCCCCBBO..',
      '..OBBCWWWWCBBO..',
      '...OBBCCCCBBO...',
      '....OBB..BBO....',
      '....OBB..BBO....',
      '....OOD..DOO....',
      '....OOO..OOO....',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      B: '#0284c7',
      W: '#e0f2fe',
      E: '#0f172a',
      D: '#1e3a8a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_CLOUD_GOAT]: {
    rows: [
      '................',
      '...OO......OO...',
      '..OSSO....OSSO..',
      '...OOWWWWWWO....',
      '..OWWWWWWWWWWO..',
      '..OWWCCWWCCWWO..',
      '..OWWECWWECWWO..',
      '...OWWWWWWWWO...',
      '..OOWWSSSSWWOO..',
      '.OWWWSSSSSSWWWO.',
      '.OWWWWWSSWWWWWO.',
      '..OWWWWWWWWWWO..',
      '...OOWW..WWOO...',
      '...OOSS..SSOO...',
      '...OODD..DDOO...',
      '...OOOO..OOOO...',
    ],
    palette: {
      O: '#1e293b',
      W: '#f8fafc',
      S: '#bae6fd',
      C: '#7dd3fc',
      E: '#0f172a',
      D: '#64748b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ANIMAL_CRYSTAL_BEETLE]: {
    rows: [
      '................',
      '................',
      '.....OO..OO.....',
      '....OYYOOYYO....',
      '...OOGGGGGGOO...',
      '..OGGCCCCCCGG0..',
      '.OGGCCWWWWCCGGO.',
      '.OGGCCWPPWCCGGO.',
      '.OGGCCCCCCCCGGO.',
      '.OOGGGGGGGGGGOO.',
      '..OODDDDDDDDOO..',
      '.OODD.O..O.DDOO.',
      '.OO...O..O...OO.',
      '......O..O......',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      0: '#0f172a',
      Y: '#facc15',
      G: '#10b981',
      C: '#2dd4bf',
      W: '#ccfbf1',
      P: '#a855f7',
      D: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_RAM_BELL]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OYYYYO.....',
      '....OYOOOOYO....',
      '.....OYYYYO.....',
      '....OORRRROO....',
      '...ORRRRRRRRO...',
      '...ORRFYYFRRO...',
      '..ORRRFFFFRRRO..',
      '..ORRRRRRRRRRO..',
      '..OYYYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '......OYYO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#1c1917',
      Y: '#fbbf24',
      R: '#ea580c',
      F: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_DEER_HORN]: {
    rows: [
      '................',
      '..........OOO...',
      '.........OCCCO..',
      '........OCWWCO..',
      '.......OCWWCO...',
      '......OCBBCO....',
      '.....OCBBCO.....',
      '....OCBBCO......',
      '...OCBBCO.......',
      '..OCBBCO........',
      '..OBBCO.........',
      '..OYYO..........',
      '...OO...........',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      B: '#0284c7',
      W: '#e0f2fe',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CLOUD_GOAT_FLUTE]: {
    rows: [
      '................',
      '...........OO...',
      '..........OWWO..',
      '.........OWSSO..',
      '........OWSO....',
      '.......OWSO.....',
      '......OWEO......',
      '.....OWSO.......',
      '....OWEO........',
      '...OWSO.........',
      '..OWEO..........',
      '..OSSO..........',
      '...OO...........',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e293b',
      W: '#f8fafc',
      S: '#bae6fd',
      E: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CRYSTAL_BEETLE_JAR]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OBBBBBBO....',
      '.....OOOOOO.....',
      '....OCCCCCC0....',
      '...OCWWWWWWCO...',
      '...OCWGGGGWCO...',
      '...OCWGPPGWCO...',
      '...OCWGGGGWCO...',
      '...OCWCCCCWCO...',
      '...OCWWWWWWCO...',
      '...OCCCCCCCCO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      0: '#0f172a',
      B: '#92400e',
      C: '#7dd3fc',
      W: '#e0f2fe',
      G: '#10b981',
      P: '#c084fc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EMBER_WOOL]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OORRRRRROO...',
      '..ORRFYYYYFRRO..',
      '.ORRFYWWWWYFRRO.',
      '.ORRFYWWWWYFRRO.',
      '.ORRRFFYYFFRRRO.',
      '.OORRRRRRRRRROO.',
      '..OORRFYYFRROO..',
      '...OORRRRRROO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1c1917',
      R: '#ea580c',
      F: '#f97316',
      Y: '#fbbf24',
      W: '#fef3c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_AQUA_DEW]: {
    rows: [
      '................',
      '.......OO.......',
      '......OCCO......',
      '.....OCWWCO.....',
      '....OCWWWWCO....',
      '...OCWWCCWWCO...',
      '...OCWCCCCWCO...',
      '..OCWCCCCCCWCO..',
      '..OCBCCCCCCBCO..',
      '..OBBCCCCCCBBO..',
      '...OBBBBBBBBO...',
      '....OBBBBBBO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      W: '#e0f2fe',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CLOUD_FLEECE]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOWWWWWWO....',
      '..OWWWWWWWWWOO..',
      '.OWWWSSSSWWWWWO.',
      '.OWWSSWWWWSSWWO.',
      '.OWWWWWWWWWWWWO.',
      '.OOWWWSSSSWWWOO.',
      '..OOWWWWWWWWOO..',
      '...OSSSSSSSSO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#334155',
      W: '#f8fafc',
      S: '#bae6fd',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PRISM_DUST]: {
    rows: [
      '................',
      '.......OO.......',
      '......OPPO......',
      '.....OPWWPO.....',
      '....OGGWWCCO....',
      '...OGGWWWWCCO...',
      '..OGGWWYYWWCCO..',
      '..OOGGYYYYCCOO..',
      '...OOPPPPPPOO...',
      '....OOGGCCOO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      P: '#c084fc',
      W: '#f8fafc',
      G: '#34d399',
      C: '#38bdf8',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ELEMENTAL_CLOAK]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OYYYYYYYYO...',
      '..ORROWWWWOCOO..',
      '..ORRROOOOCCCO..',
      '..ORRRPPPPCCCO..',
      '.OORRRPPPPCCCOO.',
      '.ORRGGPPPPGGCCO.',
      '.ORRGGYYYYGGCCO.',
      '.ORRGGGGGGGGCCO.',
      '..OORGGGGGGCOO..',
      '..ORRGGGGGGCCO..',
      '..ORROO..OOCCO..',
      '...OO......OO...',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      Y: '#facc15',
      R: '#f97316',
      C: '#38bdf8',
      G: '#34d399',
      P: '#a855f7',
      W: '#f8fafc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ELIXIR_OF_RENEWAL]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OBBBBO.....',
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCWWWWCO....',
      '...OCWGGGGWCO...',
      '..OCWGGPPGGWCO..',
      '..OCGGPPPPGGCO..',
      '..OCGPPPWWPGCO..',
      '..OCGGPPPPGGCO..',
      '...OCGGGGGGCO...',
      '....OCCCCCC0....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      0: '#0f172a',
      B: '#92400e',
      C: '#38bdf8',
      W: '#f8fafc',
      G: '#34d399',
      P: '#c084fc',
    },
  },
  // v1.6.0 5th Element: Frost (Buz) 16x16 Pixel Art
  [PROCEDURAL_TEXTURE_KEYS.TILE_SNOW_BLOCK]: {
    rows: [
      'WWWWWWWWWWWWWWWW',
      'WWLWWWWWWWWLWWWW',
      'WLLWWWWWWWLLLWWW',
      'LLLLWWWWWLLLLLLW',
      'LLLLLLLLLLLLLLLL',
      'LLBLLLLLLLLBLLLL',
      'LBBBLLLLLLBBBLLL',
      'LLLLLLLLLLLLLLLL',
      'LLLLLBLLLLLLLLLL',
      'LLLLBBBLLLLLLBLL',
      'LLLLLLLLLLLLBBBL',
      'LDDLLLLLLLLLLLLL',
      'DDDDLLLLLLDDLLLL',
      'DDDDDDLLDDDDDDLL',
      'DDDDDDDDDDDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      W: '#f8fdff',
      L: '#e2f1ff',
      B: '#cfe6fa',
      D: '#b6d5f2',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ICE_BLOCK]: {
    rows: [
      'BBBBBBBBBBBBBBBB',
      'BWWWWWWWWWWWWWCB',
      'BWCCCCCCCCCCCCCB',
      'BWCWWCCCCCCCCCCB',
      'BWCWCCCCCCCCCCDB',
      'BWCCCCCCWWCCCCDB',
      'BWCCCCCWWCCCCCDB',
      'BWCCCCWWCCCCCCDB',
      'BWCCCCCCCCCCCCDB',
      'BWCCCCCCCCWWCCDB',
      'BWCCCCCCCWWCCCDB',
      'BWCCCCCCCCCCCCDB',
      'BWDCCCCCCCCCCCDB',
      'BWDDCCCCCCCCDDDB',
      'BCDDDDDDDDDDDDDB',
      'BBBBBBBBBBBBBBBB',
    ],
    palette: {
      W: '#e0f2fe',
      C: '#7dd3fc',
      D: '#38bdf8',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FROST_IRON_ORE]: {
    rows: [
      'SHssSSSHsSSssSSD',
      'SDOOOSSsSSDOOOsS',
      'SOWLCOSsSOWLCOSs',
      'SOLCCBOSsOLCCBOS',
      'SOCBBBOSsOCBBBOS',
      'sDOOOODssDOOOODs',
      'SsSSsSHSSsSSssSH',
      'sSHSSsSSDOOOsSSS',
      'SSsDOOOOWLCOSsSs',
      'SSOWLCOLCCBOsSSS',
      'sSOLCCBOCBBBOSSH',
      'sSOCBBBODDOODsSS',
      'SSDOOOODSSsDOOOS',
      'sSSSHssSSsOWLCOS',
      'DSsSSsSHsSOCBBOS',
      'DsSDDsSSsDDOOODD',
    ],
    palette: {
      H: '#546f8c',
      S: '#3d546e',
      s: '#2e4157',
      D: '#1f2d3d',
      O: '#101924',
      W: '#ffffff',
      L: '#e0f2fe',
      C: '#38bdf8',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FROST_CRYSTAL]: {
    rows: [
      '.......OO.......',
      '......OWWO......',
      '.....OWCCWO.....',
      '....OWCCCCWO....',
      '..OOOWCWWCWO....',
      '.OWCOWCWWCWOOO..',
      '.OWCWWCCCCWCWO..',
      '.OCCCWCCCCWCCO..',
      '..OCCWCCCCWCCO..',
      '..OBCCWCCWCCBO..',
      '...OBCCWWCCBO...',
      '...OBBCCCCBBO...',
      '....OBBBBBBO....',
      '...ODDDDDDDDO...',
      '..ODDDDDDDDDDO..',
      '..OOOOOOOOOOOO..',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0ea5e9',
      D: '#1e3a5f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_FROST]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DMMMMMMMDMMMMMMD',
      'DMMLLLLMDMLLLLMD',
      'DMMMMMMMDMMMMMMD',
      'DDDDDDDDDDDDDDDD',
      'DMMMDMMMMMMMDMMD',
      'DMLMDMMLLLLMDMLD',
      'DMMMDMMMMMMMDMMD',
      'DDDDDDDDDDDDDDDD',
      'DMMMMMMMDMMMMMMD',
      'DMMLLLLMDMLLLLMD',
      'DMMMMMMMDMMMMMMD',
      'DDDDDDDDDDDDDDDD',
      'DMMMDMMMMMMMDMMD',
      'DMLMDMMLLLLMDMLD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      D: '#132640',
      M: '#1e3a5f',
      L: '#2b517f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_IRON_INGOT]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOO.....',
      '....OWWWWWWO....',
      '...OWCCCCCCWO...',
      '..OWCCWWWWCCWO..',
      '.OWCCCCCCCCCCWO.',
      '.OBCCCCCCCCCCBO.',
      '.OBBCCCCCCCCBBO.',
      '..OBBBBBBBBBBO..',
      '...ODDDDDDDDO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#e0f2fe',
      C: '#38bdf8',
      B: '#0284c7',
      D: '#0369a1',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_BERRY_SEED]: {
    rows: [
      '................',
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCWWWWCO....',
      '....OCWCCWCO....',
      '...OOBCCCCBOO...',
      '..OCCCCWWCCCCO..',
      '..OCWWCCCCWWCO..',
      '..OBCCCCCCCCBO..',
      '...OOBBBBBBOO...',
      '....OCCCCCC0....',
      '.....OBBBBO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      '0': '#0f172a',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_BERRY]: {
    rows: [
      '................',
      '.......OO.......',
      '......OGGO......',
      '.....OGGGGO.....',
      '....OOCCCCOO....',
      '...OCWWWWCCCO...',
      '..OCWWCCCCCCC0..',
      '..OCWCCCCCCCCO..',
      '..OCCCCCCCCBBO..',
      '..OCCCCCCCBBBO..',
      '...OCCCCCCBBO...',
      '....OCCCCBBO....',
      '.....OBBBBO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      '0': '#0c2340',
      G: '#34d399',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0369a1',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_SORBET]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OWWWWO.....',
      '....OWCCCCWO....',
      '...OWCCPPCCWO...',
      '...OCCCCCCCCO...',
      '..OOWWCCCCWWOO..',
      '..OGGGGGGGGGG0..',
      '...OSSSSSSSSO...',
      '....OSSSSSSO....',
      '.....OSSSSO.....',
      '......OSSO......',
      '.....OSSSSO.....',
      '....OSSSSSSO....',
      '....OOOOOOOO....',
      '................',
    ],
    palette: {
      O: '#0f172a',
      '0': '#0f172a',
      W: '#f8fafc',
      C: '#38bdf8',
      P: '#c084fc',
      G: '#e0f2fe',
      S: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLACIER_PIKE]: {
    rows: [
      '................',
      '................',
      '................',
      '........OOOOO...',
      '......OOWWWWWOO.',
      '.....OWCCCCCCCCO',
      '.OO.OWCCWWWWCWEO',
      'OCCOOWCCCCCCCCCO',
      'OWCOOBBBBBBBBBBO',
      'OCCOOBBCCCCCCBBO',
      '.OO..OOBBBBBBOO.',
      '.......OCCCCO...',
      '........OOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      E: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROSTBITE_BLADE]: {
    rows: [
      '.............OO.',
      '............OWWO',
      '...........OWCWO',
      '..........OWCCWO',
      '.........OWCCBO.',
      '........OWCCBO..',
      '.......OWCCBO...',
      '......OWCCBO....',
      '.....OWCCBO.....',
      '..OOOWCCBO......',
      '.OGGWWCBO.......',
      '..OOGGGO........',
      '..OHHOGO........',
      '.OHHO...........',
      '.OOO............',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0284c7',
      G: '#cbd5e1',
      H: '#1e3a5f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLACIER_BOW]: {
    rows: [
      '.....OOOO.......',
      '....OWCCWO......',
      '...OWCCBO.O.....',
      '..OWCCBO..OS....',
      '..OWCBO....OS...',
      '.OWCBO......OS..',
      '.OWBO........OS.',
      '.OWBO........OS.',
      '.OWBO........OS.',
      '.OWCBO......OS..',
      '..OWCBO....OS...',
      '..OWCCBO..OS....',
      '...OWCCBO.O.....',
      '....OWCCWO......',
      '.....OOOO.......',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#e0f2fe',
      C: '#38bdf8',
      B: '#0369a1',
      S: '#cbd5e1',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_HELM]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OWWWWWWO....',
      '...OWCCCCCCWO...',
      '..OWCCWWWWCCWO..',
      '..OWCCCCCCCCWO..',
      '..OBCCCCCCCCBO..',
      '..OBBGOOOOGBBO..',
      '..OBBGOCCOGBBO..',
      '..OBBGOOOOGBBO..',
      '..OBBCCCCCCBBO..',
      '...OBBCCCCBBO...',
      '...OOBBBBBBOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      G: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_RING]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OWWWWO.....',
      '....OWCCCCWO....',
      '....OWCWWCWO....',
      '....OOBBBBOO....',
      '...OSSSSSSSSO...',
      '..OSSOOOOOOSSO..',
      '..OSO......OSO..',
      '..OSO......OSO..',
      '..OSSOOOOOOSSO..',
      '...OSSSSSSSSO...',
      '....OODDDDOO....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0284c7',
      S: '#cbd5e1',
      D: '#64748b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_ICE_SHARD]: {
    rows: [
      '................',
      '...........OO...',
      '..........OWWO..',
      '.........OWCWO..',
      '........OWCCWO..',
      '.......OWCCBO...',
      '......OWCCBO....',
      '.....OWCCBO.....',
      '....OWCCBO......',
      '...OWCCBO.......',
      '..OWCCBO........',
      '..OWCBO.........',
      '..OBBO..........',
      '...OO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_FROST_NOVA]: {
    rows: [
      '.......OO.......',
      '......OWWO......',
      '..OO..OCCO..OO..',
      '..OWO.OWWO.OWO..',
      '...OCOWWWCOCO...',
      '....OCWWWWCO....',
      'OO..OWWWWWWO..OO',
      'OWWOCWWBBWWCOWWO',
      'OWWOCWWBBWWCOWWO',
      'OO..OWWWWWWO..OO',
      '....OCWWWWCO....',
      '...OCOWWWCOCO...',
      '..OWO.OWWO.OWO..',
      '..OO..OCCO..OO..',
      '......OWWO......',
      '.......OO.......',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_GLACIER_LANCE]: {
    rows: [
      '..............OO',
      '.............OWO',
      '............OWCO',
      '...........OWCCO',
      '..........OWCCBO',
      '.........OWCCBO.',
      '........OWCCBO..',
      '.......OWCCBO...',
      '......OWCCBO....',
      '.....OWCCBO.....',
      '....OWCCBO......',
      '...OWCCBO.......',
      '..OWCCBO........',
      '.OWCCBO.........',
      'OWCBOO..........',
      'OOOO............',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_BLIZZARD_AURA]: {
    rows: [
      '....OOOOOOOO....',
      '..OOCCCCCCCCOO..',
      '.OCWWCCCCCCWWCO.',
      '.OCWOOCCCCOOWCO.',
      'OCWO..OWWO..OWCO',
      'OCWO.OWCCWO.OWCO',
      'OCW..OCWWCO..WCO',
      'OCW..OWWWWO..WCO',
      'OCW..OCWWCO..WCO',
      'OCWO.OWCCWO.OWCO',
      'OCWO..OWWO..OWCO',
      '.OCWOOCCCCOOWCO.',
      '.OCWWCCCCCCWWCO.',
      '..OOBBBBBBBBOO..',
      '....OOOOOOOO....',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_CHILLED]: {
    rows: [
      '.......OO.......',
      '......OWWO......',
      '...OO.OCCO.OO...',
      '...OWOOWWOOWO...',
      '....OCCCCCC0....',
      '..OO.OCWWCO.OO..',
      '.OWWOCWWWWCOWWO.',
      '.OWWOCWWWWCOWWO.',
      '..OO.OCWWCO.OO..',
      '....OCCCCCC0....',
      '...OWOOWWOOWO...',
      '...OO.OCCO.OO...',
      '......OWWO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      '0': '#0c2340',
      W: '#f0f9ff',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_FROZEN]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OWWWWWWWWWWWWO.',
      '.OWCCCCCCCCCCWO.',
      '.OWCWWCCCCCCWWO.',
      '.OWCWCCCCCCCWWO.',
      '.OWCCCCWWCCCWWO.',
      '.OWCCCWWCCCCWWO.',
      '.OWCCCCCCCCCBBO.',
      '.OWCCCCCCWWCBBO.',
      '.OWCCCCCWWCCBBO.',
      '.OWCCCCCCCCCBBO.',
      '.OBCCCCCCCCBBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ICE_SHARD]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......OOOOOO...',
      '....OOOWWWWWOO..',
      '..OOWWCCCCCCCCO.',
      '.OOWCCCCCCCCCCWO',
      '..OOBBBBBBBBBBO.',
      '....OOOBBBBBBO..',
      '.......OOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_GLACIER_LANCE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '..........OOO...',
      '......OOOOWWWO..',
      '..OOOOWWWWWCCWO.',
      'OOWWWWWCCCCCCWWO',
      'OOBBBBBCCCCCCBBO',
      '..OOOOBBBBBBBBO.',
      '......OOOOBBBO..',
      '..........OOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0284c7',
    },
  },
  // v1.6.1 4 Frost Enemies, Frost Lord Trophy & 6 Frost Items (16x16)
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_FROST_SLIME]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOWWCCWWOO...',
      '..OWWCCCCCCWWO..',
      '.OOWCCWWWWCCWOO.',
      '.OWCCCOCCCOCCWO.',
      '.OCCCBOCCOBCCCO.',
      '.OCCBBBBBBBBCCO.',
      '.OBBBBBBBBBBBBO.',
      '.OBBBDDDDDDBBBO.',
      '..OODDDDDDDDOO..',
      '...OOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#082032',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      D: '#075985',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_FROST_WOLF]: {
    rows: [
      '................',
      '................',
      '................',
      '..OO........OO..',
      '.OWWO..OO..OWWO.',
      '.OWCCOOOOOOCCWO.',
      '..OCCCCCCCCCCO..',
      '.OOWCCWCCWCCWOO.',
      '.OWCCEOCCOECCWO.',
      '.OCCCCCCCCCCCCO.',
      '.OBBCCCCCCCCBBO.',
      '..OBBBBBBBBBBO..',
      '..OBBO....OBBO..',
      '..ODDO....ODDO..',
      '..OOOO....OOOO..',
      '................',
    ],
    palette: {
      O: '#0a1c2e',
      W: '#f0f9ff',
      C: '#bae6fd',
      B: '#38bdf8',
      D: '#0369a1',
      E: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ICE_WRAITH]: {
    rows: [
      '.....OOOOOO.....',
      '...OOWWWWWWO....',
      '..OWWCCCCCCWWO..',
      '.OWCCWWWWWWCCWO.',
      '.OWCWOOOOOOWCWO.',
      '.OWCOEWWWWEOCCWO',
      '.OWCWWOOOOOWCWO.',
      '..OCCCCCCCCCCO..',
      '..OBBCCCCCCBBO..',
      '.OBBCCCCCCCCBBO.',
      '..OBBBBBBBBBBO..',
      '...OBB.OBB.OBO..',
      '...ODO.ODO.ODO..',
      '....O...O...O...',
      '................',
      '................',
    ],
    palette: {
      O: '#081b2e',
      W: '#f0f9ff',
      C: '#67e8f9',
      B: '#0284c7',
      D: '#075985',
      E: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_GLACIER_SENTINEL]: {
    rows: [
      '..OO..OOOO..OO..',
      '.OWWOOWWWWOOWWO.',
      '.OWCCWWCCWWCCWO.',
      '..OCCCCCCCCCCO..',
      '.OOBBCCCCCCBBOO.',
      'OOBBCOEWWEOCCBBO',
      'OBBBCCCCCCCCBBBO',
      'OBBCWWCCCCWWCBBO',
      'OBBCWCCCCCCWCBBO',
      'OBBBCCCCCCCCBBBO',
      '.OOBBDDDDDDBBOO.',
      '..ODDBB..BBDDO..',
      '..ODDBB..BBDDO..',
      '..ODDDD..DDDDO..',
      '..OOOOO..OOOOO..',
      '................',
    ],
    palette: {
      O: '#061524',
      W: '#f0f9ff',
      C: '#38bdf8',
      B: '#0369a1',
      D: '#1e3a5f',
      E: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FROST_LORD_TROPHY]: {
    rows: ELEMENTAL_TROPHY_GRID,
    palette: {
      O: '#071b2e',
      Y: '#38bdf8',
      d: '#0369a1',
      C: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_ESSENCE]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWWO......',
      '.....OWCCWO.....',
      '....OWCCCCWO....',
      '...OWCCWWCCWO...',
      '..OWCCWWWWCCWO..',
      '..OWCWWWWWWCWO..',
      '..OWCCWWWWCCWO..',
      '...OWCCCCCCWO...',
      '...OBBCCCCBBO...',
      '....OBBBBBBO....',
      '.....OBBBBO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#081f33',
      W: '#f0f9ff',
      C: '#67e8f9',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_SEAL]: {
    rows: ELEMENTAL_SEAL_GRID,
    palette: {
      O: '#061626',
      B: '#075985',
      C: '#0284c7',
      G: '#38bdf8',
      H: '#bae6fd',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_CORE]: {
    rows: ELEMENTAL_CORE_GRID,
    palette: {
      O: '#051526',
      G: '#0369a1',
      H: '#38bdf8',
      W: '#bae6fd',
      C: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_LORD_SCEPTER]: {
    rows: [
      '..........OOOO..',
      '.........OWWWWO.',
      '........OWWCCWWO',
      '........OWCWWCWO',
      '........OWWCCWWO',
      '.........OBBBBO.',
      '........OBBOOO..',
      '.......OBBO.....',
      '......OBBO......',
      '.....OBBO.......',
      '....OBBO........',
      '...OBBO.........',
      '..OBBO..........',
      '.OWBO...........',
      '.OWO............',
      '.OO.............',
    ],
    palette: {
      O: '#081b2e',
      W: '#f0f9ff',
      C: '#67e8f9',
      B: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLACIER_CHESTPLATE]: {
    rows: ITEM_MOUNTAIN_CHESTPLATE_GRID,
    palette: {
      O: '#081b2e',
      D: '#075985',
      M: '#0284c7',
      L: '#7dd3fc',
      G: '#67e8f9',
      Y: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PERMAFROST_TRINKET]: {
    rows: ITEM_TIDAL_CHARM_GRID,
    palette: {
      O: '#071a2e',
      Y: '#bae6fd',
      W: '#ffffff',
      C: '#38bdf8',
      L: '#67e8f9',
      D: '#0369a1',
    },
  },
  // v1.8.0 6th Element: Lightning (Yıldırım) 16x16 Pixel Art
  [PROCEDURAL_TEXTURE_KEYS.TILE_STORM_STONE]: {
    rows: [
      'AHHHHHHHMHHHHHHA',
      'HSSSSSSSMSSSSSSH',
      'HSSsYSSSMSSsSSSH',
      'HSSSSSSSMSSsYSSH',
      'DDDDDDDDMDDDDDDD',
      'MMMMMMMMMMMMMMMM',
      'HHHHMHHHHHHHMHHH',
      'SSSSMSSsSSSSMSSS',
      'SsSSMSSYSSSSMSSs',
      'DDDDMDDDDDDDMDDD',
      'MMMMMMMMMMMMMMMM',
      'HHHMHHHHHHHMHHHH',
      'SSsMSSSSYSSMSSSS',
      'SSSMSSsSSSSMSSsS',
      'DDDMDDDDDDDMDDDD',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      A: '#6b729e',
      H: '#4c527a',
      S: '#373c5e',
      s: '#2a2e4a',
      D: '#1d2036',
      M: '#121424',
      Y: '#a896e8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_THUNDER_ORE]: {
    rows: [
      'SsSHssSSsHSSssSD',
      'sDOOOOsSSSDOOOsS',
      'OWYYgOSSSSOWYgOS',
      'OYYgAOsssOYYgAOS',
      'OYgAAOsSSOgAAOsS',
      'sDOOOSSsSSDOOODs',
      'SHSsSSDOOOOsSHSS',
      'SsSsSOWYYgOSSSss',
      'sDOOOOYYgAOsSHSs',
      'OWYYgOYgAAOsSSsS',
      'OYYgAOOOOODsDOOS',
      'OYgAAOsSSsSOWYgO',
      'sDOOODSSHsOYYgAO',
      'SSsSSsSHSSOgAAOD',
      'DsHSSsSSsSDDOOOD',
      'DDssSDDsSsSSsDDD',
    ],
    palette: {
      H: '#4b5178',
      S: '#343959',
      s: '#262a45',
      D: '#1a1d33',
      O: '#0e101f',
      W: '#ffffff',
      Y: '#fde047',
      g: '#facc15',
      A: '#ca8a04',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LIGHTNING_CRYSTAL]: {
    rows: [
      '.......YY.......',
      '......YWYY......',
      '.....YYWWYY.....',
      '....GYYWWYYG....',
      '...GGYYWWYYGG...',
      '..GGYYYWWYYYGG..',
      '..GYYYYWWYYYYG..',
      '.GGYYYWWWWYYYGG.',
      '.GYYYYWWWWYYYYG.',
      '..GGYYYWWYYYGG..',
      '...GGYYWWYYGG...',
      '....GYYYYYYG....',
      '....OGGYYGGO....',
      '...OODGGGGDOO...',
      '..OODDDDDDDDOO..',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#141329',
      D: '#2e2959',
      G: '#eab308',
      Y: '#fde047',
      W: '#fefce8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_COPPER_COIL]: {
    rows: [
      '.......WW.......',
      '......WYYW......',
      '.......YY.......',
      '.....OOOOOO.....',
      '....OCCCCCCOO...',
      '....OCCWWCCCO...',
      '.....OOOOOO.....',
      '....OCCCCCCOO...',
      '....OCCWWCCCO...',
      '.....OOOOOO.....',
      '....OCCCCCCOO...',
      '....OBBBBBBOO...',
      '...OOSSTTTSSOO..',
      '..OOSSDDDDSSOO..',
      '.OOSSSSSSSSSSOO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#171426',
      W: '#fef9c3',
      Y: '#67e8f9',
      C: '#ea7c3c',
      B: '#9a4318',
      S: '#4c527a',
      T: '#7c84b3',
      D: '#252842',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_STORM]: {
    rows: [
      'AHHHHHHHMHHHHHHA',
      'HSSSSSSSMSSSSSSH',
      'HSSsSSSMSSsSSSSH',
      'HSSSSSSSMSSSSSSH',
      'DDDDDDDDMDDDDDDD',
      'MMMMMMMMMMMMMMMM',
      'HHHHMHHHHHHHMHHH',
      'SSSSMSSsSSSSMSSS',
      'SsSSMSSSSSSSMSSs',
      'DDDDMDDDDDDDMDDD',
      'MMMMMMMMMMMMMMMM',
      'HHHMHHHHHHHMHHHH',
      'SSsMSSSSSSSMSSSS',
      'SSSMSSsSSSSMSSsS',
      'DDDMDDDDDDDMDDDD',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: {
      A: '#363a57',
      H: '#292c45',
      S: '#1f2238',
      s: '#181a2c',
      D: '#121424',
      M: '#0c0d1a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOLT_INGOT]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOWWYYYYOO...',
      '..OWWYYYYYYGGO..',
      '.OOWYYYYYYGGGGO.',
      '.OWYYYYYGGGGGGO.',
      '.OYYYYGGGGDDDGO.',
      '.OYYYGGGDDDDDDO.',
      '.OOGGGDDDDDDDO..',
      '..OODDDDDDDDO...',
      '...OOOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1a152e',
      W: '#fefce8',
      Y: '#facc15',
      G: '#eab308',
      D: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOLT_SPEAR]: {
    rows: [
      '............OOO.',
      '...........OWYO.',
      '..........OWYYO.',
      '.........OWYCYO.',
      '........OWYCCOO.',
      '.......OYYCCOO..',
      '......OOYCCOO...',
      '.....OOBSOOO....',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.OBBO...........',
      'OOBO............',
      'OOO.............',
      '................',
    ],
    palette: {
      O: '#141329',
      W: '#fefce8',
      Y: '#facc15',
      C: '#67e8f9',
      S: '#94a3b8',
      B: '#7c3f1d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_GREATSWORD]: {
    rows: [
      '...........OOOO.',
      '..........OWYYO.',
      '.........OWYYYO.',
      '........OWYCYOO.',
      '.......OWYYCYO..',
      '......OWYYCYYO..',
      '.....OWYYCYOO...',
      '....OWYYCYO.....',
      '...OWYYCYO......',
      '..OOGGYYO.......',
      '..OOGGGGO.......',
      '...OOGGGO.......',
      '..OOBBGO........',
      '.OOBBBO.........',
      '.OOGGO..........',
      '..OOO...........',
    ],
    palette: {
      O: '#141329',
      W: '#fefce8',
      Y: '#fde047',
      C: '#38bdf8',
      G: '#475569',
      B: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_THUNDER_STAFF]: {
    rows: [
      '.........OOOO...',
      '........OWYYWO..',
      '.......OWYCCYWO.',
      '.......OYCWWCYO.',
      '.......OWYCCYWO.',
      '........OYYYYO..',
      '.......OOGGGO...',
      '......OOBBGO....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.OBBO...........',
      '.OOO............',
      '................',
    ],
    palette: {
      O: '#141329',
      W: '#ffffff',
      Y: '#facc15',
      C: '#67e8f9',
      G: '#6366f1',
      B: '#7c3f1d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOLT_RING]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OWYYWO.....',
      '....OWYCCYWO....',
      '.....OYYYYO.....',
      '....OOOGGOOO....',
      '...OGGGOOGGGO...',
      '..OGGGO..OGGGO..',
      '..OGGO....OGGO..',
      '..OGGO....OGGO..',
      '..OGGGO..OGGGO..',
      '...OGGGOOGGGO...',
      '....OOGGGGOO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      W: '#fefce8',
      Y: '#facc15',
      C: '#38bdf8',
      G: '#ca8a04',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_SPARK_BOLT]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OBBBBBBBBBBBBO.',
      '.OBBBBBWWBBBBBO.',
      '.OBBBBWWYBBBBBO.',
      '.OBBBWWYYBBBBBO.',
      '.OBBWWYYYYYYBBO.',
      '.OBBWWYYYYYYBBO.',
      '.OBBBBBWWYYBBBO.',
      '.OBBBBWWYYBBBBO.',
      '.OBBBWWYYBBBBBO.',
      '.OBBWWYYBBBBBBO.',
      '.OBBWWYBBBBBBBO.',
      '.OBBWWBBBBBBBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: {
      O: '#141329',
      B: '#2e2461',
      Y: '#facc15',
      W: '#fefce8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_CHAIN_LIGHTNING]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OBBBBBBBBBBBBO.',
      '.OBWWBBBBBBWWBO.',
      '.OBBWWYBBYWWBBO.',
      '.OBBBWWYYWWBBBO.',
      '.OBBBBWWWWBBBBO.',
      '.OBBBBBYYBBBBBO.',
      '.OBBBBCCCCBBBBO.',
      '.OBBBCCWWCCBBBO.',
      '.OBBWWYBBYWWBBO.',
      '.OBWWYBBBBYWWBO.',
      '.OBWWBBBBBBWWBO.',
      '.OBBBBBBBBBBBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: {
      O: '#141329',
      B: '#1e224d',
      Y: '#fde047',
      C: '#38bdf8',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_THUNDER_STRIKE]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OBCCCCCCCCCBO..',
      '.OBCCCCCCCCCBO..',
      '.OBBBBBBWWBBBBO.',
      '.OBBBBBWWYBBBBO.',
      '.OBBBBWWYYBBBBO.',
      '.OBBBWWYYYYBBBO.',
      '.OBBBBBWWYYBBBO.',
      '.OBBBBWWYYBBBBO.',
      '.OBBBWWYYBBBBBO.',
      '.OBBWWYYYYYBBBO.',
      '.OBYYYYWWWWYYBO.',
      '.OBBYYYYYYYYBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: {
      O: '#141329',
      B: '#221c47',
      C: '#475569',
      Y: '#facc15',
      W: '#fefce8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.SPELL_STATIC_FIELD]: {
    rows: [
      '..OOOOOOOOOOOO..',
      '.OBBBBBBBBBBBBO.',
      '.OBBBBCCCCBBBBO.',
      '.OBBCCYYYYCCBBO.',
      '.OBCYBBBBBBYCBO.',
      '.OBCBBWWWWBBCBO.',
      '.OBCBBWYYWBBCBO.',
      '.OBCBBWYYWBBCBO.',
      '.OBCBBWWWWBBCBO.',
      '.OBCYBBBBBBYCBO.',
      '.OBBCCYYYYCCBBO.',
      '.OBBBBCCCCBBBBO.',
      '.OBBBBBBBBBBBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: {
      O: '#141329',
      B: '#1b2045',
      C: '#38bdf8',
      Y: '#fde047',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.STATUS_SHOCKED]: {
    rows: [
      '.......OO.......',
      '......OWYO......',
      '.....OWYYO......',
      '....OWYYYO......',
      '...OWYYYYYOO....',
      '..OWYYYYYYYO....',
      '..OOOCWWYYYO....',
      '....OCWWYYO.....',
      '...OCWWYYO......',
      '..OCWWYYO.......',
      '..OCWYYO........',
      '..OCWYO.........',
      '..OCYO..........',
      '...OO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      W: '#ffffff',
      Y: '#facc15',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SPARK_BOLT]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.......CC.......',
      '.....CCYYCC.....',
      '...CCYYWWYYCC...',
      '..CYYWWWWWWYYC..',
      '...CCYYWWYYCC...',
      '.....CCYYCC.....',
      '.......CC.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      C: '#38bdf8',
      Y: '#fde047',
      W: '#ffffff',
    },
  },
  // v1.8.1 Lightning Enemies, Trophy & Storm Titan Items
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_SPARK_SLIME]: {
    rows: [
      '................',
      '................',
      '......W.........',
      '.....WY....Y....',
      '....OOOOOO......',
      '...OYYWWYYO.....',
      '..OYYYYYYYYO....',
      '..OYYBYYBYYO....',
      '.OYYYYYYYYYYO...',
      '.OCYYYYYYYYCO...',
      '.OCCYYYYYYCCO...',
      '.OCCCCYYCCCCO...',
      '..OOOOOOOOOO....',
      '....C....C......',
      '................',
      '................',
    ],
    palette: {
      O: '#17153b',
      W: '#ffffff',
      Y: '#facc15',
      C: '#38bdf8',
      B: '#0f172a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_STORM_HAWK]: {
    rows: [
      '................',
      '..OO........OO..',
      '.OYYO......OYYO.',
      '.OIIYO.OO.OYIIO.',
      '..OIIYOWWOYIIO..',
      '...OIIWYYWIIO...',
      '....OIYYYYIO....',
      '....OIBWWBIO....',
      '.....OIIIIO.....',
      '....OOICCCOO....',
      '...OYO.OO.OYO...',
      '.......YY.......',
      '......Y..Y......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      I: '#312e81',
      C: '#38bdf8',
      Y: '#facc15',
      W: '#fefce8',
      B: '#0f172a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_VOLT_SENTINEL]: {
    rows: [
      '......OOOO......',
      '.....OYYYYO.....',
      '....OIIWWIIO....',
      '....OIYIIYIO....',
      '...OOIIIIIIOO...',
      '..OICIIWWIIICO..',
      '..OICIYWWYICICO.',
      '..OICIIWWIIICO..',
      '...OOIIIIIIOO...',
      '....OICCCCIO....',
      '....OIY..YIO....',
      '....OII..IIO....',
      '....OII..IIO....',
      '....OOO..OOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#121126',
      I: '#3b3763',
      C: '#38bdf8',
      Y: '#facc15',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_TEMPEST_COLOSSUS]: {
    rows: [
      '...OO..OO..OO...',
      '..OYYOOWWOOYYO..',
      '..OIIYYYYYYIIO..',
      '.OOIIWIIIIWIIOO.',
      'OICIIIIIIIIIIICO',
      'OICYIIWWWWIIYICO',
      'OICIIWYYYYWIICO.',
      'OICIIWYYYYWIICO.',
      'OOIIIICCCCIIIIOO',
      '.OIIYIIIIIIYIIO.',
      '..OIIIIOOIIIIO..',
      '..OIIIO..OIIIO..',
      '..OICCO..OCCIO..',
      '..OOOOO..OOOOO..',
      '................',
      '................',
    ],
    palette: {
      O: '#0f0e21',
      I: '#312e81',
      C: '#38bdf8',
      Y: '#facc15',
      W: '#fefce8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_STORM_TITAN_TROPHY]: {
    rows: [
      '.......OO.......',
      '......OWYO......',
      '....OOYYYYOO....',
      '...OYYWWWWYYO...',
      '..OYCCYWWYCCYO..',
      '..OYCYYYYYYCYO..',
      '...OYYYYYYYYO...',
      '....OOYYYYOO....',
      '......OYYO......',
      '.....OYYYYO.....',
      '....OIIIIIIO....',
      '...OIIYYYYIIO...',
      '..OIIIIIIIIIIO..',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      I: '#312e81',
      Y: '#facc15',
      W: '#fefce8',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOLT_ESSENCE]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWYO......',
      '.....OWYYYO.....',
      '....OCWYYWCO....',
      '...OCYYYYYYCO...',
      '...OCYYWWYYCO...',
      '...OCYWWWWYCO...',
      '...OCYYWWYYCO...',
      '....OCYYYYCO....',
      '.....OCCYCO.....',
      '......OOOO......',
      '.......YY.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#17153b',
      W: '#ffffff',
      Y: '#facc15',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_SEAL]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OIIIIIIIIO...',
      '..OIYYYYYYYYIO..',
      '..OIYCCWWCCYIO..',
      '..OIYCWWWWCYIO..',
      '..OIYCWYYWCYIO..',
      '..OIYCWYYWCYIO..',
      '..OIYCWWWWCYIO..',
      '..OIYCCWWCCYIO..',
      '..OIYYYYYYYYIO..',
      '...OIIIIIIIIO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#121126',
      I: '#3730a3',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_CORE]: {
    rows: [
      '.......OO.......',
      '.....OOYYOO.....',
      '....OYYWWYYO....',
      '...OYCCWWCCYO...',
      '..OYCCWWWWCCYO..',
      '..OYCWWYYWWCYO..',
      '.OYCWWYYYYWWCYO.',
      '.OYCWWYYYYWWCYO.',
      '..OYCWWYYWWCYO..',
      '..OYCCWWWWCCYO..',
      '...OYCCWWCCYO...',
      '....OYYWWYYO....',
      '.....OOYYOO.....',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_TITAN_HAMMER]: {
    rows: [
      '......OOOOOO....',
      '.....OYYYYYYO...',
      '....OYIIWWIIYO..',
      '...OYCCWWWWCCYO.',
      '...OYCCWWWWCCYO.',
      '....OYIIWWIIYO..',
      '.....OOYYYYOO...',
      '......OOBOO.....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '..OYBO..........',
      '..OOO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      I: '#312e81',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
      B: '#7c4a21',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TEMPEST_PLATE]: {
    rows: [
      '................',
      '..OOOO....OOOO..',
      '.OYYYYOOOOYYYYO.',
      '.OIIYIIIIIIYIIO.',
      '.OICIIWWWWIIICO.',
      '..OIIIWYYWIIIO..',
      '..OIIIWYYWIIIO..',
      '..OIIICCCCIIIO..',
      '..OIIYYYYYYIIO..',
      '..OIIIIIIIIIIO..',
      '..OIIYIIIIYIIO..',
      '...OIIIIIIIIO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#121126',
      I: '#312e81',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_LIGHTNING_CONDUIT_TRINKET]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OYYYYO.....',
      '....OYCCCCYO....',
      '....OYCWWCYO....',
      '.....OYYYYO.....',
      '....OOICCCOO....',
      '...OYICWWCIYO...',
      '...OYICWWCIYO...',
      '....OOICCCOO....',
      '.....OYYYYO.....',
      '......OYYO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#141329',
      I: '#3730a3',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
    },
  },
  // v1.9.0 Mechanical Workbench, Switches, Lamps, Bridges & Wiring Tools (16x16)
  [PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_WORKBENCH]: {
    rows: [
      '................',
      '................',
      '....OO....OO....',
      '...OGGO..OCCO...',
      '..OGWWG..OCYCO..',
      '..OGGGO..OCCCO..',
      '.OOOOOOOOOOOOOO.',
      'OCCCCCCCCCCCCCCO',
      'OWWWWWWWWWWWWWWO',
      'ODWWWWWWWWWWWWDO',
      '.OODODGGGGDODDO.',
      '..OODOGWWGODOO..',
      '..OODOGGGGODOO..',
      '..OOD..OO..DOO..',
      '..OOD......DOO..',
      '..OOO......OOO..',
    ],
    palette: {
      O: '#14131c',
      W: '#9a6539',
      D: '#5e3819',
      C: '#d97706',
      Y: '#fde047',
      G: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WALL_LEVER_OFF]: {
    rows: [
      '................',
      '................',
      '..OOO...........',
      '.ORRRO..........',
      '.ORWRO..........',
      '..OROO..........',
      '...OSSO.........',
      '....OSSO........',
      '.....OSSO.......',
      '....OOMMMOO.....',
      '...OMGGGGMMO....',
      '...OMDDDDMMO....',
      '...OMMMMMMMO....',
      '....OOOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#12151f',
      M: '#64748b',
      G: '#cbd5e1',
      D: '#334155',
      S: '#94a3b8',
      R: '#dc2626',
      W: '#fca5a5',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WALL_LEVER_ON]: {
    rows: [
      '................',
      '................',
      '...........OOO..',
      '..........OEEEO.',
      '..........OEWEO.',
      '..........OOEO..',
      '.........OSSO...',
      '........OSSO....',
      '.......OSSO.....',
      '.....OOMMMOO....',
      '....OMGGGGMMO...',
      '....OMEEEEEMO...',
      '....OMMMMMMMO...',
      '.....OOOOOOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#12151f',
      M: '#64748b',
      G: '#cbd5e1',
      S: '#94a3b8',
      E: '#22c55e',
      W: '#bbf7d0',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PRESSURE_PLATE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '..MMMMMMMMMMMM..',
      '.MLSSSSSSSSSSLM.',
      'MDDDDDDDDDDDDDDM',
    ],
    palette: {
      M: '#1b2130',
      D: '#333d52',
      S: '#4a556e',
      L: '#697896',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TIMER_SWITCH]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OCCCCCCCCO...',
      '..OCMMMMMMMMCO..',
      '..OCMGGGGGGMCO..',
      '..OCMGWWWWGMCO..',
      '..OCMGWOOYGMCO..',
      '..OCMGWOYYGMCO..',
      '..OCMGWOOOGMCO..',
      '..OCMGGGGGGMCO..',
      '..OCMMRRRRMMCO..',
      '..OCMMMMMMMMCO..',
      '...OCCCCCCCCO...',
      '....OOOOOOOO....',
      '.....OO..OO.....',
      '................',
    ],
    palette: {
      O: '#131620',
      C: '#d97706',
      M: '#475569',
      G: '#cbd5e1',
      W: '#f8fafc',
      Y: '#facc15',
      R: '#ef4444',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_LAMP_OFF]: {
    rows: [
      '......OOOO......',
      '.....OMMMMO.....',
      '......OSSO......',
      '....OOMMMMOO....',
      '...OCCSSSSCCO...',
      '..OCSDDDDDDSCO..',
      '..OCSDGGGGDSCO..',
      '..OCSDGGGGDSCO..',
      '..OCSDGGGGDSCO..',
      '..OCSDDDDDDSCO..',
      '...OCCSSSSCCO...',
      '....OOMMMMOO....',
      '.....OCCCCO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#12151f',
      M: '#475569',
      S: '#94a3b8',
      C: '#9a5a1a',
      D: '#1e293b',
      G: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_LAMP_ON]: {
    rows: [
      '......OOOO......',
      '.....OMMMMO.....',
      '......OSSO......',
      '....OOMMMMOO....',
      '...OCCYYYYCCO...',
      '..OCYWWWWWWYCO..',
      '..OCYWLLLLWYCO..',
      '..OCYWLLLLWYCO..',
      '..OCYWWWWWWYCO..',
      '..OCYYYYYYYYCO..',
      '...OCCYYYYCCO...',
      '....OOMMMMOO....',
      '.....OCCCCO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: {
      O: '#12151f',
      M: '#64748b',
      S: '#cbd5e1',
      C: '#d97706',
      Y: '#f59e0b',
      W: '#fef08a',
      L: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_BRIDGE_SOLID]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OMGGGGGGGGGGGGMO',
      'OMMMMMMMMMMMMMMO',
      'OCDDCDDDDDDCDDC0'.replace('0', 'O'),
      'OCDDCCCCCCCCDDCO',
      'OMMMMMMMMMMMMMMO',
      'OMGDGGDDDDGGDGMO',
      'OMDDDDDDDDDDDDMO',
      'OMDDDDDDDDDDDDMO',
      'OMGDGGDDDDGGDGMO',
      'OMMMMMMMMMMMMMMO',
      'OCDDCCCCCCCCDDCO',
      'OCDDCDDDDDDCDDC0'.replace('0', 'O'),
      'OMMMMMMMMMMMMMMO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#11151f',
      M: '#64748b',
      G: '#cbd5e1',
      D: '#334155',
      C: '#d97706',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MECHANICAL_BRIDGE_OPEN]: {
    rows: [
      'OOO..........OOO',
      'OCMO........OMCO',
      'OMMO........OMMO',
      'OOO..........OOO',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      'OOO..........OOO',
      'OMMO........OMMO',
      'OCMO........OMCO',
      'OOO..........OOO',
    ],
    palette: {
      O: '#11151f',
      M: '#475569',
      C: '#b45309',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COPPER_WRENCH]: {
    rows: [
      '................',
      '.........OOO....',
      '........OCCCO...',
      '.......OCY..O...',
      '.......OCY.OO...',
      '.......OCCYYO...',
      '......OCCCCO....',
      '.....OCCYCO.....',
      '....OCCYCO......',
      '...OCCYCO.......',
      '..OCCYCO........',
      '.OCCYCO.........',
      '.OCYCO..........',
      '.ODDO...........',
      '..OO............',
      '................',
    ],
    palette: {
      O: '#1a110a',
      C: '#d97706',
      Y: '#fde68a',
      D: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WIRE_CUTTER]: {
    rows: [
      '................',
      '....OO....OO....',
      '...OGGO..OGGO...',
      '...OGWO..OWGO...',
      '....OGGOOGGO....',
      '.....OGGGGO.....',
      '.....OOGGOO.....',
      '......OCCO......',
      '.....OR..RO.....',
      '....ORR..RRO....',
      '...ORR....RRO...',
      '..ORR......RRO..',
      '..ODRO....ORDO..',
      '...OO......OO...',
      '................',
      '................',
    ],
    palette: {
      O: '#131620',
      G: '#94a3b8',
      W: '#f8fafc',
      C: '#f59e0b',
      R: '#dc2626',
      D: '#991b1b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COPPER_WIRE]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OCCCCCCCCO...',
      '..OCYYYYYYYYCO..',
      '..OCYOOOOOOYCO..',
      '..OCYOCCCCOYCO..',
      '..OCYOCYYCOYCO..',
      '..OCYOCOOYCOYO..',
      '..OCYOCYYCOYCO..',
      '..OCYOCCCCOYCO..',
      '..OCYOOOOOOYCO..',
      '..OCYYYYYYYYCO..',
      '...OCCCCCCCCO...',
      '....OOOOOOCCO...',
      '..........OOCC..',
      '................',
    ],
    palette: {
      O: '#1a110a',
      C: '#ea580c',
      Y: '#fbbf24',
    },
  },
  // =========================================================================
  // v2.0.0 JEWELCRAFTING TABLE, ANCIENT FORGE & 6 CUT ELEMENTAL GEMS (16x16)
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_JEWELCRAFTING_TABLE]: {
    rows: [
      '................',
      '.....OO..OO.....',
      '....OCWOORWO....',
      '....OCCOORRO....',
      '..OOOOOOOOOOOO..',
      '.OLLLLGGGGLLLLOO',
      '.OBBBBBBBBBBBBOO',
      '..OOOBWWWWBOOO..',
      '...OBBCCCCBBO...',
      '...OBBCCCCBBO...',
      '...OBBBBBBBBO...',
      '..OOBBGGGGbbOO..',
      '..OBBBO..OBBBO..',
      '..OBbBO..OBbBO..',
      '..OBbBO..OBbBO..',
      '..OOOOO..OOOOO..',
    ],
    palette: {
      O: '#111624',
      L: '#94a3b8',
      G: '#facc15',
      B: '#5c3a21',
      b: '#3b2413',
      W: '#f8fafc',
      C: '#38bdf8',
      R: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ANCIENT_FORGE]: {
    rows: [
      '....OO....OO....',
      '...OYYO..OYYO...',
      '..OYFFYOOYFFYO..',
      '..OSSSSSSSSSSO..',
      '.OSGGGGGGGGGGSO.',
      '.OSDDOOOOOODDSO.',
      '.OSDOOFFFFOODSO.',
      '.OSDOFYYYYFODSO.',
      '.OSDOFYWWYFODSO.',
      '.OSDOFYYYYFODSO.',
      '.OSDDOFFFFODDSO.',
      '.OSSSSSSSSSSSSO.',
      '.OSGGDDDDDDGGSO.',
      'OSSSSSSSSSSSSSSO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#120d17',
      S: '#57534e',
      D: '#292524',
      G: '#f59e0b',
      F: '#ea580c',
      Y: '#fde047',
      W: '#fffbeb',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CRACKED_DUNGEON_BRICK]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DMMMMMMLDMMCMMLD',
      'DMMLMMKLDMMCMLMD',
      'DMMMMCKLDMMKMLMD',
      'DDDDDCKDDDDKDDDD',
      'DMMKDCKMMMMKMMMD',
      'DMLKMMCKMMKMLMLD',
      'DMMKMMMCKKMMMLMD',
      'DDDDKDDDCKDDDDDD',
      'DMMMMKMMCKMMMMMD',
      'DMMLMKMLCKMMLMMD',
      'DMMMKMMMCKMMMMMD',
      'DDDDKDDDCKDDDDDD',
      'DMMKMMMMMKCMMMMD',
      'DMLKMLMMMKCMLMLD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      D: '#1e2433',
      M: '#4b5563',
      L: '#6b7280',
      K: '#0b0f19',
      C: '#f59e0b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SPIKES]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '..O...O...O...O.',
      '..O...O...O...O.',
      '.ORO.ORO.ORO.ORO',
      '.OWO.OWO.OWO.OWO',
      '.OWS.OWS.OWS.OWS',
      'OWSSOWSSOWSSOWSS',
      'OSDSOSDSOSDSOSDS',
      'ODDDODDDODDDODDD',
      'OSSSSSSSSSSSSSSO',
      'ODDDDDDDDDDDDDDO',
      'OSSSSSSSSSSSSSSO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#0f172a',
      D: '#334155',
      S: '#94a3b8',
      W: '#f8fafc',
      R: '#ef4444',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ELEMENT_RUNE_SEAL]: {
    rows: [
      '....OOOOOOOO....',
      '..OOSGGGGGGSOO..',
      '.OSGDCCCCCCDGS0.',
      '.OSDCBBBBBBCDSO.',
      'OSGCBWWCCWWBCGSO',
      'OSDCBWCCCCWBCDSO',
      'OSGCBWCWWCWBCGSO',
      'OSDCBCWWWWCBCDSO',
      'OSGCBCWWWWCBCGSO',
      'OSDCBWCCCCWBCDSO',
      'OSGCBWWCCWWBCGSO',
      '.OSDCBBBBBBCDSO.',
      '.OSGDCCCCCCDGS0.',
      '..OOSGGGGGGSOO..',
      '....OOOOOOOO....',
      '................',
    ],
    palette: {
      O: '#0f172a',
      '0': '#0f172a',
      S: '#475569',
      D: '#1e293b',
      G: '#f59e0b',
      B: '#0284c7',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_VAULT_GATE_CLOSED]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OSSSSSGGGGSSSSSO',
      'OSDDOSGYYGSODDSO',
      'OSDDOSSGGSSODDSO',
      'OSDDOSDDDDOSDDSO',
      'OSDDOSDDDDOSDDSO',
      'OSSSSSGGGGSSSSSO',
      'OSGGSSGYYGSSGGSO',
      'OSGGSSGWWGSSGGSO',
      'OSSSSSGGGGSSSSSO',
      'OSDDOSDDDDOSDDSO',
      'OSDDOSDDDDOSDDSO',
      'OSDDOSDDDDOSDDSO',
      'OSDDOSGGGGOSDDSO',
      'OSSSSSSSSSSSSSSO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#090d16',
      D: '#1e293b',
      S: '#64748b',
      G: '#d97706',
      Y: '#facc15',
      W: '#fef9c3',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_VAULT_GATE_OPEN]: {
    rows: [
      'OOOO........OOOO',
      'OSSGO......OGSSO',
      'OSDO........ODSO',
      'OSDO........ODSO',
      'OSEO........OESO',
      'OSDO........ODSO',
      'OSDO........ODSO',
      'OSEO........OESO',
      'OSDO........ODSO',
      'OSDO........ODSO',
      'OSEO........OESO',
      'OSDO........ODSO',
      'OSDO........ODSO',
      'OSSGO......OGSSO',
      'OOOO........OOOO',
      '................',
    ],
    palette: {
      O: '#0f172a',
      D: '#1e293b',
      S: '#475569',
      G: '#d97706',
      E: '#34d399',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_RUBY]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OLLWWLLO....',
      '...OLWMMMMMLO...',
      '..OLWMMLLLLMLO..',
      '..OMMMLLLLMMMO..',
      '..OMMMMMMMMMMO..',
      '..ODMMMMMMMMDO..',
      '...ODMMMMMMDO...',
      '....ODMMMMDO....',
      '.....ODMMDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#240806',
      D: '#991b1b',
      M: '#ef4444',
      L: '#fb923c',
      W: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WATER_SAPPHIRE]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOLLLLOO....',
      '...OLLWWWWLLO...',
      '..OLWMMMMMMWLO..',
      '..OMMLLWWLLMMO..',
      '..OMMMMMMMMMMO..',
      '..OMMMMMMMMMMO..',
      '..ODMMMMMMMMDO..',
      '...ODMMMMMMDO...',
      '....ODMMMMDO....',
      '.....OODDOO.....',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#071a2e',
      D: '#1d4ed8',
      M: '#0284c7',
      L: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_EARTH_EMERALD]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OLLWWWWLLO...',
      '..OLWMMMMMMMLO..',
      '..OLMMLLLLMMMO..',
      '..OLMMLWWLMMMO..',
      '..OMMMLLLLMMMO..',
      '..OMMMMMMMMMMO..',
      '..ODMMMMMMMMDO..',
      '..ODDDDDDDDDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#081f12',
      D: '#15803d',
      M: '#22c55e',
      L: '#86efac',
      W: '#f0fdf4',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_AIR_TOPAZ]: {
    rows: [
      '................',
      '.......OO.......',
      '......OLLO......',
      '.....OLWWLO.....',
      '....OLWMMWLO....',
      '...OLWMLLMMLO...',
      '..OLWMMWWMMMLO..',
      '..ODMMMMMMMMDO..',
      '...ODMMLLMMDO...',
      '....ODMMMMDO....',
      '.....ODMMDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0b2230',
      D: '#0891b2',
      M: '#22d3ee',
      L: '#a5f3fc',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_DIAMOND]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OLLLL0.....'.replace('0', 'O'),
      '...OOLWWWWLOO...',
      '..OLWMMWWMMWLO..',
      '.OLWMMLWWLMMLMO.',
      '.OMMLLWWWWLLMMO.',
      '..ODMMLLLLMMDO..',
      '...ODMMMMMMDO...',
      '....ODMMMMDO....',
      '.....ODMMDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0a1e33',
      D: '#0369a1',
      M: '#38bdf8',
      L: '#bae6fd',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_LIGHTNING_CITRINE]: {
    rows: [
      '................',
      '.......OO.......',
      '......OLLO......',
      '.....OLWWLO.....',
      '....OLWMMWLO....',
      '...OLWMMMMMLO...',
      '..OLWMMWWMMMLO..',
      '..OMMMWWWWMMMO..',
      '...ODMMWWMMDO...',
      '....ODMMMMDO....',
      '.....ODMMDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#241805',
      D: '#ca8a04',
      M: '#eab308',
      L: '#fef08a',
      W: '#ffffff',
    },
  },
  // =========================================================================
  // v2.5.0 Rich Biome Surface Flora, Trees, Cave Decor & Cave Monsters
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_WILD_FLOWER_RED]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '....RR..........',
      '...RYRR....RR...',
      '....RR....RYRR..',
      '.....G.....RR...',
      '...g.G....G.....',
      '....gGg..gG.g...',
      '.....G....Gg....',
      '....gGg...G.....',
      '.....G...gGg....',
      '...g.G..g.G.g...',
      '..ggGGGggGGGgg..',
    ],
    palette: {
      R: '#e11d48',
      Y: '#fde047',
      G: '#22c55e',
      g: '#15803d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WILD_FLOWER_BLUE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.........BB.....',
      '...BB...BWWB....',
      '..BWWB...BB.....',
      '...BB.....G.....',
      '....G....gGg....',
      '...gGg....G.....',
      '....G....gG.....',
      '...gG.....G.g...',
      '....G....gGg....',
      '..g.G..g..G.....',
      '...gGg.g.gG.g...',
      '..ggGGgggGGGgg..',
    ],
    palette: {
      B: '#38bdf8',
      W: '#e0f2fe',
      G: '#22c55e',
      g: '#15803d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TALL_GRASS]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '......L.........',
      '..L...G....L....',
      '..G..gG...G.....',
      '..Gg..G...Gg..L.',
      '...G..G..gG...G.',
      '.L.Gg.G...G..gG.',
      '.G..G.Gg..G...G.',
      '.Gg.G..G.gGg..G.',
      '..G.Gg.G..G..gG.',
      '.gG..G.Gg.G..G..',
      'gGGggGGgGGgGGGg.',
    ],
    palette: {
      L: '#86efac',
      G: '#22c55e',
      g: '#15803d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FOREST_MUSHROOM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....OOOO.......',
      '....ORWWRO......',
      '...ORRRRRO..OO..',
      '...ODDDDDO.ORWO.',
      '.....OSSO..ODDO.',
      '.....OSSO...OS..',
      '....gOSSO..gOSg.',
      '...ggOSSOggOSSg.',
      '..ggggOOggggOOg.',
    ],
    palette: {
      O: '#2e160d',
      R: '#ea580c',
      D: '#9a3412',
      W: '#fef3c7',
      S: '#e7e5e4',
      g: '#166534',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MOSSY_ROCK]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....GGGG.......',
      '...GGLLLLGG.....',
      '..GggSSSSggG....',
      '.OSSSLSSSSSSO...',
      '.OSSSSDDSSSSO...',
      '.OSDDSSSSSSDO...',
      'OSSSSDDSSSSSDO..',
      'ODDDSSSSSDDDDO..',
      'OOOOOOOOOOOOOO..',
    ],
    palette: {
      O: '#1e293b',
      L: '#a3e635',
      G: '#4d7c0f',
      g: '#365314',
      S: '#64748b',
      D: '#475569',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ASH_TREE_TRUNK]: {
    rows: [
      '....OCCCCCCOO...',
      '....OCDDCCEEO...',
      '....OCDDCCCEO...',
      '....OCCCCDCEO...',
      '....OCEECCDTO...',
      '....OCCDDCCCO...',
      '....OCCCCDDCO...',
      '....OCDDCCCCO...',
      '....OCCCCEECO...',
      '....OCDDCCCCO...',
      '....OCCDDCCCO...',
      '....OCCCCDDCO...',
      '....OCEECCCCO...',
      '....OCDDCCDTO...',
      '....OCCCCDCEO...',
      '....OCDDCCCEO...',
    ],
    palette: {
      O: '#1c1917',
      C: '#44403c',
      D: '#292524',
      T: '#57534e',
      E: '#ea580c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ASH_TREE_LEAVES]: {
    rows: [
      '..OOCCOOOOCCOO..',
      '.OCCDDCCCCDDCCO.',
      'OCDDCCEECCDDCCCO',
      'OCCCEEYYEECCCCDO',
      'OCDDCCEECCDDCCCO',
      'OCCCCDDCCCCEECCO',
      'OCEECCCCDDCCYYCO',
      'OCYYCCDDCCCCEECO',
      'OCEECCCCDDCCCCDO',
      'OCCDDCCCCDDCCCCO',
      'OCCCCEECCCCDDCCO',
      'OCDDCCEECCEECCDO',
      'OCCCCDDCCCCDDCCO',
      '.OCDDCCCCDDCCCO.',
      '..OOCCOOOOCCOO..',
      '....OO....OO....',
    ],
    palette: {
      O: '#1c1917',
      D: '#292524',
      C: '#44403c',
      E: '#ea580c',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_EMBER_BLOOM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '......OO........',
      '.....OYYO.......',
      '....OYWWYO......',
      '....OROOYO......',
      '.....ORRO.......',
      '......DD...OO...',
      '....d.DD..OYYO..',
      '.....dDD..ORRO..',
      '......DD...DD...',
      '....d.DD..dDD...',
      '...ddDDDddDDD...',
      '..ddddDDddddDD..',
    ],
    palette: {
      O: '#9a3412',
      R: '#ea580c',
      Y: '#facc15',
      W: '#fef9c3',
      D: '#57534e',
      d: '#292524',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_VOLCANIC_SPIRE]: {
    rows: [
      '................',
      '.......OO.......',
      '......OSSO......',
      '......OSDO......',
      '.....OSSHDO.....',
      '.....OSSDO......',
      '.....OSSDDO.....',
      '....OSSSDDO.....',
      '....OSSEDDO.....',
      '....OSSDDOO.....',
      '...OSSSDDDO.....',
      '...OSSSDDDO..O..',
      '...OSSHDDDDOOSO.',
      '..OSSSDDDDDOSSO.',
      '..OSDDDDDDDOSSO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#18181b',
      H: '#78716c',
      S: '#57534e',
      D: '#3f3f46',
      E: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PINE_TREE_TRUNK]: {
    rows: [
      '....OBBBBBBOO...',
      '....OBDDBBBHO...',
      '....OBBBBBDBO...',
      '....OBDDBBBBO...',
      '....OBBBBBHBO...',
      '....OBDDBBBBO...',
      '....OBBBBBDBO...',
      '....OBHBBBBBO...',
      '....OBDDBBBBO...',
      '....OBBBBBHBO...',
      '....OBDDBBBBO...',
      '....OBBBBBDBO...',
      '....OBDDBBBBO...',
      '....OBBBBBHBO...',
      '....OBDDBBBBO...',
      '....OBBBBBDBO...',
    ],
    palette: {
      O: '#271409',
      B: '#5c3a21',
      D: '#3f2512',
      H: '#7c5030',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PINE_TREE_LEAVES]: {
    rows: [
      '..OOWWOOOOWWOO..',
      '.OWWWWSWWWWWWWO.',
      'OWWSSPPPPSSWWWW.',
      'OPPPDDPPPPDDPPPO',
      'OPDDPPPPPPDDPPPO',
      'OPPPWWPPPPPPPPDO',
      'OPWWSSPPDDPPPPPO',
      'OPPPPPPPPPWWPPDO',
      'OPDDPPPPWWSSPPPO',
      'OPPPPPPPDDPPPPPO',
      'OPPPDDPPPPDDPPDO',
      'OPDDPPPPPPPPPPPO',
      'OPPPPPDDPPPPDDPO',
      '.OPDDPPPPPPDDPO.',
      '..OOPPOOOOPPOO..',
      '....OO....OO....',
    ],
    palette: {
      O: '#062624',
      P: '#0f766e',
      D: '#115e59',
      S: '#bae6fd',
      W: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ICE_SPIRE]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWWO......',
      '......OWLO......',
      '.....OWLLCO.....',
      '.....OWLLCO.....',
      '....OWLLCCCO....',
      '....OWLCCCCO....',
      '....OWLCCDD.....',
      '...OWLLCCDO..O..',
      '...OWLCCCDO.OWO.',
      '...OWCCCDDOOWLO.',
      '..OWLLCCDDOWLCO.',
      '..OWLCCCDDOWCCO.',
      '..OCCCCDDDOCDDO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#0c4a6e',
      W: '#f0f9ff',
      L: '#bae6fd',
      C: '#38bdf8',
      D: '#0284c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_FROST_SHRUB]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....WWWW.......',
      '...WWSSSSWW.....',
      '..WSSPPPPSSW....',
      '.WSPPPWWPPPSW...',
      '.OPPPWSSWPPPO...',
      '.OPDDPPPPDDPO...',
      '..OPPPPPPPPO....',
      '...ODDDDDDO.....',
      '....OOOOOO......',
    ],
    palette: {
      O: '#0c3040',
      P: '#0e7490',
      D: '#155e75',
      S: '#bae6fd',
      W: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PALM_TREE_TRUNK]: {
    rows: [
      '....OLLLLLLOO...',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '....OLLLLLLLO...',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '....OLLLLLLLO...',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '....OLLLLLLLO...',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '....OLLLLLLLO...',
      '....OMMMMMMMO...',
      '....ODDDDDDDO...',
      '....OLLLLLLLO...',
    ],
    palette: {
      O: '#422006',
      L: '#ca8a04',
      M: '#a16207',
      D: '#713f12',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PALM_TREE_LEAVES]: {
    rows: [
      '..OOLLOOOOLLOO..',
      '.OLLGGLLLLGGLLO.',
      'OLGGLLGGGGLLGGLO',
      'OGGGDDGGGGDDGGGO',
      'OGLLGGGGGGLLGGGO',
      'OGGGLLGGGGGGGGDO',
      'OGGGGGDDGGGGGGGO',
      'OLLGGGGGGGLLGGDO',
      'OGGGDDGGGGGGGGGO',
      'OGGGGGLLGGGGDDGO',
      'OGDDGGGGGGLLGGGO',
      'OGGGLLGGGGGGDDGO',
      'OGGGGGDDGGGGGGGO',
      '.OGGDDGGGGDDGGO.',
      '..OOGGOOOOGGOO..',
      '....OO....OO....',
    ],
    palette: {
      O: '#14532d',
      L: '#86efac',
      G: '#22c55e',
      D: '#15803d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_COASTAL_REEDS]: {
    rows: [
      '................',
      '................',
      '....BB..........',
      '....BB.....BB...',
      '....G......BB...',
      '....G..L...G....',
      '..L.G..G...G....',
      '..G.Gg.G..gG..L.',
      '..GgG..G...G..G.',
      '...GG..Gg..G.gG.',
      '.L..G...G.gG..G.',
      '.G..Gg..G..G..G.',
      '.Gg.G..gGg.G.gG.',
      '..G.G...G..G..G.',
      '.gG.Gg..G.gG.gG.',
      'gGGgGGggGGgGGgGG',
    ],
    palette: {
      B: '#92400e',
      L: '#6ee7b7',
      G: '#10b981',
      g: '#047857',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_COBWEB]: {
    rows: [
      'W......W.......W',
      '.W....W.W.....W.',
      '..W..W...W...W..',
      '...WW..s..W.W...',
      '....W.s.s..W....',
      '...s.W...sW.....',
      '..s...W.s..W....',
      'WWWWWWW.WWWWWWWW',
      '....W..s.W...s..',
      '...W.s....W.s...',
      '..W...s.s..W....',
      '.W..s.....s.W...',
      'W..W.......W.W..',
      '..W....W....W.W.',
      '.W.....W.....W.W',
      'W......W.......W',
    ],
    palette: {
      W: '#e2e8f0',
      s: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_STALACTITE]: {
    rows: [
      '.OOOOOOOOOOOOOO.',
      '..OSSSSDDSSSSO..',
      '..OSHHSSDDSSDO..',
      '...OSSSSDDDDO...',
      '...OSHSSDDDO....',
      '....OSSSSDO.....',
      '....OSSSDDO.....',
      '....OSHSDDO.....',
      '.....OSSDO......',
      '.....OSSDO......',
      '......OSDO......',
      '......OSDO......',
      '......OSO.......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#1e293b',
      H: '#94a3b8',
      S: '#64748b',
      D: '#475569',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_STALAGMITE]: {
    rows: [
      '................',
      '................',
      '.......OO.......',
      '......OSO.......',
      '......OSDO......',
      '......OSDO......',
      '.....OSSDO......',
      '.....OSSDO......',
      '....OSHSDDO.....',
      '....OSSSDDO.....',
      '....OSSSSDO.....',
      '...OSHSSDDDO....',
      '...OSSSSDDDDO...',
      '..OSHHSSDDSSDO..',
      '..OSSSSDDSSSSO..',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#1e293b',
      H: '#94a3b8',
      S: '#64748b',
      D: '#475569',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_GLOWING_MUSHROOM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....OOOOO......',
      '...OOCWWCCOO....',
      '..OCCWWWWCCCO...',
      '..OCBCCCCBBCO...',
      '...OOBBBBOO..OO.',
      '.....OSSO..OCWCO',
      '.....OSBO..OCBCO',
      '.....OSSO...OSO.',
      '....gOSSO..gOSOg',
      '...ggOSSOggOSSOg',
      '..ggggOOggggOOgg',
    ],
    palette: {
      O: '#082f49',
      W: '#ecfeff',
      C: '#22d3ee',
      B: '#0284c7',
      S: '#bae6fd',
      g: '#155e75',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CRYSTAL_SHARD]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWLO......',
      '.....OWWLLO.....',
      '.....OWLLCO.....',
      '....OWLLCCCO....',
      '....OWLCCCCO....',
      '...OWLLCCCCDO...',
      '...OWLCCCCDDO...',
      '....OCCCCDDO....',
      '....OCCCDDDO....',
      '.....OCDDDO.....',
      '.....ODDDDO.....',
      '......ODDO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#f0f9ff',
      L: '#7dd3fc',
      C: '#38bdf8',
      D: '#0369a1',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CAVE_BAT]: {
    rows: [
      '................',
      '................',
      '................',
      '.OO..........OO.',
      'OPWO...OO...OWPO',
      'OPPPWOOPPOOOWPPO',
      '.OPPPPOBBOOPPPO.',
      '..OPPPBRRBPPPO..',
      '...OOOBBBBOOO...',
      '.....OBWWBO.....',
      '......OBBO......',
      '.....OO..OO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f0a1a',
      B: '#3b2457',
      P: '#6d28d9',
      W: '#a78bfa',
      R: '#f43f5e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CAVERN_SPIDER]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '..O..........O..',
      '.O.O..OOOO..O.O.',
      'O..O.ODGGDO.O..O',
      '.O..ODDDDDDO..O.',
      '..OODDDGGDDDOO..',
      '.O..ODRRRRDO..O.',
      'O..O.ODDDDO.O..O',
      '.O.O..OOOO..O.O.',
      '..O..O....O..O..',
      '....O......O....',
      '................',
      '................',
    ],
    palette: {
      O: '#0c0a09',
      D: '#292524',
      G: '#4ade80',
      R: '#ef4444',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CRYSTAL_GOLEM]: {
    rows: [
      '......OLLO......',
      '.....OWLLCO.....',
      '....OOCCCCOO....',
      '...OSSCCCCSSO...',
      '..OSWWCSSCWWCO..',
      '.OSSDDDDDDDDSSO.',
      'OSSDDCWWWWCDDSDO',
      'OSSDDCCWWCCDDSSO',
      'OSSDDSCCCCSDDSSO',
      '.OOSDDDDDDDDDSO.',
      '..OSSDDSDDSSDO..',
      '...OSSDD..DDSSO.',
      '...OSSD....DSSO.',
      '...ODDO....ODDO.',
      '..OODDO....ODDO.',
      '..OOOOO....OOOO.',
    ],
    palette: {
      O: '#0f172a',
      S: '#64748b',
      D: '#334155',
      C: '#0284c7',
      L: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  // === v2.6.0 Biome Woods, Saplings, Planks, Gold Ore, Pickaxe Tiers & Mystery Dungeon Gates/Keys ===
  [PROCEDURAL_TEXTURE_KEYS.TILE_ASH_SAPLING]: {
    rows: [
      '................',
      '................',
      '......OOOO......',
      '.....OEEEEO.....',
      '....OEFFEFEO....',
      '....OEFWFFEO....',
      '.....OEEEEO.....',
      '......OOBO......',
      '.......OBO......',
      '......OOBO......',
      '.......OBO......',
      '.......OBO......',
      '......OOBOO.....',
      '.....OBBBDBO....',
      '.....OOOOOOO....',
      '................',
    ],
    palette: {
      O: '#1c1917',
      B: '#44403c',
      D: '#292524',
      E: '#ea580c',
      F: '#f97316',
      W: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PINE_SAPLING]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWWO......',
      '.....OWGGWO.....',
      '....OGGGGGGO....',
      '.....OWGGWO.....',
      '....OGGGGGGO....',
      '...OWGGGGGGWO...',
      '...OGGGGGGGGO...',
      '....OOOOBOOO....',
      '.......OBO......',
      '.......OBO......',
      '......OOBOO.....',
      '.....OBBBBBO....',
      '.....OOOOOOO....',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#e0f2fe',
      G: '#0f766e',
      B: '#573b26',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PALM_SAPLING]: {
    rows: [
      '................',
      '................',
      '..OOOO....OOOO..',
      '.OLLLLO..OLLLLO.',
      '..OOGGLOOLLGOO..',
      '....OOGGGGOO....',
      '.....OOGGOO.....',
      '.......OBO......',
      '.......OBO......',
      '......OBO.......',
      '......OBO.......',
      '......OBO.......',
      '.....OOBOO......',
      '....OBBBBBO.....',
      '....OOOOOOO.....',
      '................',
    ],
    palette: {
      O: '#14261c',
      L: '#4ade80',
      G: '#16a34a',
      B: '#a16207',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ASH_PLANK]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'ODDDDDDDDDDDDDDO',
      'ODBBBBEBBBBBBBDO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'ODBBBBBDOBBBBBD0',
      'ODBBBBBDODBBBBD0',
      'ODDDDDDDODDDDDD0',
      'OOOOOOOOOOOOOOOO',
      'ODDDDDDDDDDDDDDO',
      'ODBBBEBBBBBBBBDO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'ODBBBDOBBBBBBBDO',
      'ODDDDDODDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#181412',
      D: '#342b28',
      B: '#574740',
      E: '#ea580c',
      '0': '#181412',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PINE_PLANK]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OLLLLLLLLLLLLLLO',
      'OLBBBBBBBBBBBBLO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLBBBBBDOLBBBBLO',
      'OLBBBBBDOLBBBBLO',
      'ODDDDDDDODDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLLLLLLLLLLLLLLO',
      'OLBBBBBWBBBBBBDO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLBBBDOLBBBBBBDO',
      'ODDDDDODDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#1e293b',
      L: '#94a3b8',
      B: '#64748b',
      D: '#475569',
      W: '#bae6fd',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_PALM_PLANK]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OLLLLLLLLLLLLLLO',
      'OLYYYYYYYYYYYYLO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLYYYYYDOLYYYYLO',
      'OLYYYYYDOLYYYYLO',
      'ODDDDDDDODDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLLLLLLLLLLLLLLO',
      'OLYYYYYYYYYYYYDO',
      'ODDDDDDDDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
      'OLYYYDOLYYYYYYDO',
      'ODDDDDODDDDDDDDO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#422006',
      L: '#facc15',
      Y: '#ca8a04',
      D: '#854d0e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_GOLD_ORE]: {
    rows: [
      'DDDDSSSSSSSSDDDD',
      'DSSSOOSSSSSSSDDD',
      'DSOOWYOSSSSSSSDD',
      'DSOYYYOSSSOOOSDD',
      'DSSOYYOSSOYYWOSD',
      'DDSSOOSSSOYYYOSS',
      'DDSSSSSSSOOYYOSS',
      'DSSSSOSSSSOOSSDD',
      'DSSOOYOSSSSSSSDD',
      'DSOYWYYOSSSSSSSD',
      'DSOYYYYOSSOOSSSD',
      'DSSOOOOSSOYYWOSD',
      'DDDSSSSSSOYYYOSS',
      'DDDDSSSSSSOOOSS' + 'D',
      'DDDDDDDDSSSSSSDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: {
      D: '#2d3546',
      S: '#4a5568',
      O: '#422006',
      Y: '#facc15',
      W: '#fef9c3',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_TEMPLE_DOOR_CLOSED]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OGGGGGGGGGGGGGGO',
      'OGDDDDDDDDDDDDGO',
      'OGDSSSSSSSSSSDGO',
      'OGDSGGGGGGGGSDGO',
      'OGDSGYYYYYYGSDGO',
      'OGDSGYOOOOYGSDGO',
      'OGDSGYOYYOYGSDGO',
      'OGDSGYOOOOYGSDGO',
      'OGDSGYOYYOYGSDGO',
      'OGDSGYYYYYYGSDGO',
      'OGDSGGGGGGGGSDGO',
      'OGDSSSSSSSSSSDGO',
      'OGDDDDDDDDDDDDGO',
      'OGGGGGGGGGGGGGGO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#0f131f',
      D: '#333d52',
      S: '#4a556e',
      G: '#b45309',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_TEMPLE_DOOR_OPEN]: {
    rows: [
      'OGGO........OGGO',
      'OGDO........ODGO',
      'OGSO........OSGO',
      'OGSO........OSGO',
      'OGDO........ODGO',
      'OGYO........OYGO',
      'OGYO........OYGO',
      'OGDO........ODGO',
      'OGSO........OSGO',
      'OGSO........OSGO',
      'OGDO........ODGO',
      'OGYO........OYGO',
      'OGDO........ODGO',
      'OGSO........OSGO',
      'OGDO........ODGO',
      'OGGO........OGGO',
    ],
    palette: {
      O: '#0f131f',
      D: '#333d52',
      S: '#4a556e',
      G: '#b45309',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_LOCKED_BOSS_CHEST]: {
    rows: [
      '................',
      '................',
      '..OOOOOOOOOOOO..',
      '.OGYYYYYYYYYYGO.',
      'OGPPPPPPPPPPPPGO',
      'OGPLLLLLLLLLLPGO',
      'OGPPPPGGGGPPPPGO',
      'OYYYYGWWWWGYYYYO',
      'OGPPPGWPPWGPPPGO',
      'OGPPPGWWWWGPPPGO',
      'OGPPPPGGGGPPPPGO',
      'OGPPPPPPPPPPPPGO',
      'OGDDDDDDDDDDDDGO',
      'OYYYYYYYYYYYYYYO',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
    palette: {
      O: '#140c24',
      G: '#b45309',
      Y: '#facc15',
      W: '#fef9c3',
      P: '#581c87',
      L: '#9333ea',
      D: '#3b0764',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ASH_WOOD]: {
    rows: [
      '................',
      '................',
      '.....OOOOOOO....',
      '...OOBBBBBBBO...',
      '..OBBEBBBBBBBO..',
      '.OBBBBBBDDDBBBO.',
      '.OBBBDDBBBEBBBO.',
      '.OBBBBBBBBBBBBO.',
      '.OODDDDDDDDDDOO.',
      '..OBBBBBBBBBBO..',
      '..OBBBEBBBBBBO..',
      '..ODDDDDDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#181412',
      B: '#574740',
      D: '#342b28',
      E: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PINE_WOOD]: {
    rows: [
      '................',
      '................',
      '.....OOOOOOO....',
      '...OOLLLLLLLO...',
      '..OLLWLLLLLLLO..',
      '.OLLBBBBBBBBBLO.',
      '.OLBBBBWBBBBBLO.',
      '.OLBBBBBBBBBBBO.',
      '.OODDDDDDDDDDOO.',
      '..OBBBBBBBBBBO..',
      '..OBBBWBBBBBBO..',
      '..ODDDDDDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e293b',
      L: '#94a3b8',
      B: '#64748b',
      D: '#475569',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PALM_WOOD]: {
    rows: [
      '................',
      '................',
      '.....OOOOOOO....',
      '...OOLLLLLLLO...',
      '..OLLLLLLLLLLO..',
      '.OLYYYYYYYYYYLO.',
      '.OLYYYDDDYYYYLO.',
      '.OLYYYYYYYYYYYO.',
      '.OODDDDDDDDDDOO.',
      '..OYYYYYYYYYYO..',
      '..OYYYDDDYYYYO..',
      '..ODDDDDDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#422006',
      L: '#facc15',
      Y: '#ca8a04',
      D: '#854d0e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ASH_WOOD_SWORD]: {
    rows: [
      '............OOO.',
      '...........OEEO.',
      '..........OEFEO.',
      '.........OEBEO..',
      '........OEBEO...',
      '.......OEFEO....',
      '......OEBEO.....',
      '.....OEBEO......',
      '..OO.OEEO.......',
      '..OEOOEO........',
      '...OEEO.........',
      '..OBOEO.........',
      '.OBBOOO.........',
      '.OBO............',
      '.OO.............',
      '................',
    ],
    palette: {
      O: '#181412',
      B: '#574740',
      E: '#ea580c',
      F: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ASH_WOOD_ARMOR]: {
    rows: [
      '................',
      '..OOO......OOO..',
      '.OBBBOOOOOOBBBO.',
      '.OBBBEBBBBBBBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OOBBEFFEBBOO..',
      '...OBBEEEEBBO...',
      '...OBBBBBBBBO...',
      '...OBBDDDDDBO...',
      '...OBBBBBBBBO...',
      '...OBBEBBBEBO...',
      '...ODDDDDDDDO...',
      '...OOBB..BBOO...',
      '....OOO..OOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#181412',
      B: '#574740',
      D: '#342b28',
      E: '#ea580c',
      F: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PINE_WOOD_BOW]: {
    rows: [
      '......OOO.......',
      '.....OWBBO......',
      '....OBO.OSO.....',
      '...OBO...OSO....',
      '..OWO.....OSO...',
      '..OBO.....OSO...',
      '..OBO.....OSO...',
      '..OBO.....OSO...',
      '..OWO.....OSO...',
      '...OBO...OSO....',
      '....OBO.OSO.....',
      '.....OWBBO......',
      '......OOO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      B: '#64748b',
      W: '#7dd3fc',
      S: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PINE_WOOD_ARMOR]: {
    rows: [
      '................',
      '..OOO......OOO..',
      '.OLLLOOOOOOLLLO.',
      '.OLWWLLLLLLWWLO.',
      '.OLBBBBBBBBBBBO.',
      '..OOBBWWWWBBOO..',
      '...OBBCCCCBBO...',
      '...OBBBBBBBBO...',
      '...OBBDDDDDBO...',
      '...OBBBBBBBBO...',
      '...OBBWBBBWBO...',
      '...ODDDDDDDDO...',
      '...OOBB..BBOO...',
      '....OOO..OOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      L: '#94a3b8',
      B: '#64748b',
      D: '#475569',
      C: '#38bdf8',
      W: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PALM_WOOD_SPEAR]: {
    rows: [
      '...........OOOO.',
      '..........OLLLO.',
      '.........OLWLLO.',
      '........OLLLLOO.',
      '........OYYOO...',
      '.......OYYO.....',
      '......OYYO......',
      '.....OYYO.......',
      '....OYYO........',
      '...OYYO.........',
      '..OYYO..........',
      '.OYYO...........',
      '.OYO............',
      '.OO.............',
      '................',
      '................',
    ],
    palette: {
      O: '#422006',
      Y: '#ca8a04',
      L: '#94a3b8',
      W: '#f8fafc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PALM_WOOD_ARMOR]: {
    rows: [
      '................',
      '..OOO......OOO..',
      '.OLLLOOOOOOLLLO.',
      '.OLYYYYYYYYYYLO.',
      '.OYYYYYYYYYYYYO.',
      '..OOYYGLLGYYOO..',
      '...OYYGGGGYYO...',
      '...OYYYYYYYYO...',
      '...OYYDDDDDYO...',
      '...OYYYYYYYYO...',
      '...OYYLGGLLYO...',
      '...ODDDDDDDDO...',
      '...OOYY..YYOO...',
      '....OOO..OOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#422006',
      L: '#facc15',
      Y: '#ca8a04',
      D: '#854d0e',
      G: '#22c55e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GOLD_INGOT]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '...OOWWWWWWOO...',
      '..OWWYYYYYYWWO..',
      '.OWYYYYYYYYYYGO.',
      '.OYYYYYYYYYYGGO.',
      '.OYYGGGGGGGGGOO.',
      '.OGGGGGGGGGGDDO.',
      '..OOGGGGGGGDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#422006',
      W: '#fef9c3',
      Y: '#facc15',
      G: '#eab308',
      D: '#a16207',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STONE_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#1e293b',
      H: '#cbd5e1',
      W: '#94a3b8',
      D: '#475569',
      B: '#92400e',
      S: '#573216',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COPPER_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#1c1917',
      H: '#fb923c',
      W: '#d97706',
      D: '#92400e',
      B: '#a16207',
      S: '#78350f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GOLD_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#422006',
      H: '#fef08a',
      W: '#facc15',
      D: '#ca8a04',
      B: '#92400e',
      S: '#713f12',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#1c0a05',
      H: '#fde047',
      W: '#f97316',
      D: '#dc2626',
      B: '#57534e',
      S: '#292524',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FROST_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#0c1c2c',
      H: '#e0f2fe',
      W: '#38bdf8',
      D: '#0284c7',
      B: '#64748b',
      S: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOLT_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#1a1625',
      H: '#fef9c3',
      W: '#facc15',
      D: '#7c3aed',
      B: '#475569',
      S: '#1e293b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_PICKAXE]: {
    rows: ITEM_WOODEN_PICKAXE_GRID,
    palette: {
      O: '#12081f',
      H: '#f5d0fe',
      W: '#c084fc',
      D: '#7e22ce',
      B: '#facc15',
      S: '#a16207',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ANCIENT_TEMPLE_KEY]: {
    rows: [
      '................',
      '....OOOOOO......',
      '...OYYYYYYO.....',
      '..OYWOOOOYGO....',
      '..OYO....OYO....',
      '..OYWOOOOYGO....',
      '...OYYYYYYO.....',
      '.....OYYO.......',
      '.....OYYO.......',
      '.....OYYOOO.....',
      '.....OYYYYO.....',
      '.....OYYOOO.....',
      '.....OYYYYO.....',
      '.....OOGGOO.....',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#2e1a05',
      W: '#fef9c3',
      Y: '#facc15',
      G: '#b45309',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOSS_VAULT_KEY]: {
    rows: [
      '................',
      '....OOOOOO......',
      '...OPPPPPPO.....',
      '..OPWOOOOYPO....',
      '..OPO.CC.OPO....',
      '..OPWOOOOYPO....',
      '...OPPPPPPO.....',
      '.....OYYO.......',
      '.....OYYO.......',
      '.....OYYOOO.....',
      '.....OYYPPO.....',
      '.....OYYOOO.....',
      '.....OYYPPO.....',
      '.....OOYYOO.....',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#140c24',
      W: '#f5d0fe',
      P: '#a855f7',
      Y: '#facc15',
      C: '#38bdf8',
    },
  },
  // =========================================================================
  // v2.7.0 Tinkerer's Workshop & 16 Terraria-Style Accessories (16x16 Pixel Art)
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_TINKERER_WORKBENCH]: {
    rows: [
      '................',
      '....OO....OO....',
      '...OGGO..OCCO...',
      '...OYGO..OCWO...',
      '..OOGGOO.OCCO...',
      '.OOOOOOOOOOOOOO.',
      '.OWBBBBBBBBBBWO.',
      '.OBBYYYYYYYYBBO.',
      '.OOBBBBBBBBBBOO.',
      '..OODDO..ODDOO..',
      '..OODDOGGODDOO..',
      '..OODDOGYODDOO..',
      '..OODDO..ODDOO..',
      '..OODDO..ODDOO..',
      '..OOOOO..OOOOO..',
      '................',
    ],
    palette: {
      O: '#1a110a',
      W: '#f8fafc',
      B: '#9a5b2c',
      D: '#5c3317',
      G: '#f59e0b',
      Y: '#fde047',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WIND_BOOTS]: {
    rows: [
      '................',
      '.........OOOO...',
      '........OCCCCO..',
      '....OO..OCCWCO..',
      '...OCCO.OCCCCO..',
      '...OCWO.OBBBBO..',
      '...OCCO.OBWGBO..',
      '..OOBBBBBBBBBO..',
      '..OBBBBBBBBBBO..',
      '..OBGGGBBBGGBO..',
      '.OOBBBBBBBBBBO..',
      '.OBWBBBBBBBBBO..',
      '.OBBBBBBBBBBOO..',
      '.OODDDDDDDDDO...',
      '..OOOOOOOOOO....',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      W: '#f0f9ff',
      B: '#10b981',
      G: '#fde047',
      D: '#065f46',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CLOUD_BOTTLE]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OBBBBO.....',
      '......OOOO......',
      '.....OGGGGO.....',
      '....OGGGGGGO....',
      '...OGGWWWWGGO...',
      '..OGGWWWWWWGGO..',
      '..OGWWCCCCWWGO..',
      '..OGWWWWWWWWGO..',
      '..OGGWWCCWWGGO..',
      '..OGGWWWWWWGGO..',
      '...OGGGGGGGGO...',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      B: '#b45309',
      G: '#7dd3fc',
      W: '#ffffff',
      C: '#bae6fd',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FEATHER_HORSESHOE]: {
    rows: [
      '................',
      '....OO....OO....',
      '...OYYO..OWWO...',
      '..OYYYO..OWCCO..',
      '..OYYO..OWWCO...',
      '..OYYO..OWCO....',
      '..OYYO.OWWO.....',
      '..OYYO.OYYO.....',
      '..OYYO.OYYO.....',
      '..OYYYOYYYO.....',
      '...OYYYYYO......',
      '....OYYYO.......',
      '.....OOO........',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#2e1a05',
      Y: '#facc15',
      W: '#ffffff',
      C: '#7dd3fc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CLIMBING_CLAWS]: {
    rows: [
      '................',
      '......OOOOO.....',
      '.....OBBBBBO....',
      '....OBBBBBBO....',
      '....OBBBBBBO....',
      '...OOBBYYBBO....',
      '..OSSOBBBBBO....',
      '.OSWSSOOBBBO....',
      '.OSS.OSWSSOO....',
      '..O..OSS.OSWO...',
      '......O..OSSO...',
      '.........OSSO...',
      '..........OO....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      B: '#7c4a26',
      Y: '#f59e0b',
      S: '#cbd5e1',
      W: '#f8fafc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MINER_GOGGLES]: {
    rows: [
      '................',
      '................',
      '................',
      '...OOOOOOOOOO...',
      '..OBBYYYYYYBBO..',
      '.OOBYCCYYCCYBOO.',
      '.OBBYCWYYCWYBBO.',
      '.OBBYCCYYCCYBBO.',
      '.OOBBYYYYYYBBOO.',
      '..OOBBYYYYBBOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e1b18',
      B: '#78350f',
      Y: '#f59e0b',
      C: '#fde047',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_REGEN_BAND]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OGRRRGGO....',
      '...OGRWWWRGO....',
      '...OGRRRRRGO....',
      '..OOOGGGGGGOOO..',
      '..OYYOOOOOOYYO..',
      '..OYO......OYO..',
      '..OYO......OYO..',
      '..OYO......OYO..',
      '..OYYO....OYYO..',
      '...OYYOOOOYYO...',
      '....OYYYYYYO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#1f1206',
      Y: '#f59e0b',
      G: '#fde047',
      R: '#ef4444',
      W: '#fecaca',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MANA_BAND]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OSBBBSGO....',
      '...OSBWWWBGO....',
      '...OSBBBBBGO....',
      '..OOOSSGGGSOOO..',
      '..OSSO....OSSO..',
      '..OSO......OSO..',
      '..OSO......OSO..',
      '..OSO......OSO..',
      '..OSSO....OSSO..',
      '...OSSOOOOSSO...',
      '....OSSSSSSO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      S: '#cbd5e1',
      G: '#93c5fd',
      B: '#3b82f6',
      W: '#eff6ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_OBSIDIAN_SKULL]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OPPPPPPPPO...',
      '..OPWPPPPPPPPO..',
      '..OPPPPPPPPPPO..',
      '..OPOOOPPOOOPO..',
      '..OPOROPPOROPO..',
      '..OPOOOPPOOOPO..',
      '...OPPPOPPPPO...',
      '...OPPPPPPPPO...',
      '....OPOPOPOO....',
      '....OPOPOPOO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0b0614',
      P: '#4c1d95',
      W: '#a855f7',
      R: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_COBALT_EMBLEM]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OCCCCCCCCO...',
      '..OCCWWWWWWCCO..',
      '..OCWBBBBBBWCO..',
      '..OCWBBYYBBWCO..',
      '..OCWBYYYYBWCO..',
      '..OCWBBYYBBWCO..',
      '...OCWBBBBWCO...',
      '...OCCBBBBCCO...',
      '....OCBBBBCO....',
      '.....OCBBCO.....',
      '......OCCO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      B: '#1d4ed8',
      W: '#e0f2fe',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MAGNET_CHARM]: {
    rows: [
      '................',
      '................',
      '...OOOO..OOOO...',
      '..OSSSSOOSSSSO..',
      '..OSWSSOOSWSSO..',
      '..ORRRROOBBBBO..',
      '..ORRRROOBBBBO..',
      '..ORRRROOBBBBO..',
      '..ORRRROOBBBBO..',
      '...ORRRROBBBO...',
      '...OORRRBBBOO...',
      '....OORRBBOO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      S: '#e2e8f0',
      W: '#ffffff',
      R: '#ef4444',
      B: '#3b82f6',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STORM_BOOTS]: {
    rows: [
      '................',
      '........OOOOO...',
      '.......OWWWWCO..',
      '...OO..OWCCWCO..',
      '..OWWO.OCCCCCO..',
      '..OCCO.OPPPPPO..',
      '..OCCO.OPYYPPO..',
      '.OOPPPPPPPPPPO..',
      '.OPPPPPPPPPPPO..',
      '.OPYYYPPYYYYPO..',
      'OOPPPPPPPPPPPO..',
      'OPWPPPPPPPPPPO..',
      'OPPPPPPPPPPPPO..',
      'OODDDDDDDDDDDO..',
      '.OOOOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#ffffff',
      C: '#7dd3fc',
      P: '#6366f1',
      Y: '#fde047',
      D: '#312e81',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SKYWALKER_BOOTS]: {
    rows: [
      '................',
      '.......OOOOOO...',
      '......OWWWWWCO..',
      '..OOO.OWCCCCCO..',
      '.OWWWO.OGGGGGO..',
      '.OWCCO.OGYYGGO..',
      '.OCCCO.OGWWGGO..',
      'OOGGGGGGGGGGGO..',
      'OGGCCCGGGGCCGO..',
      'OGGYYGGGGGYYGO..',
      'OGGGGGGGGGGGGO..',
      'OGWGGGGGGGGGGO..',
      'OGGGGGGGGGGGGO..',
      'OODDDDDDDDDDDO..',
      '.OOOOOOOOOOOO...',
      '................',
    ],
    palette: {
      O: '#1c1917',
      W: '#ffffff',
      C: '#38bdf8',
      G: '#f59e0b',
      Y: '#fef08a',
      D: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNTAINEER_GEAR]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OYYYYYYO....',
      '...OYYWWWWYYO...',
      '...OYO.OO.OYO...',
      '..OOBBOYYOBBOO..',
      '..OBBBYYYYBBBO..',
      '.OSSOBBBBBBOSSO.',
      '.OSWSSOBBOOSSWO.',
      '.OSSO.OSSO.OSSO.',
      '..OO..OSSO..OO..',
      '......OSSO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      Y: '#facc15',
      W: '#ffffff',
      B: '#7c4a26',
      S: '#cbd5e1',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HARMONY_BAND]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ORRRBBBO....',
      '...ORWWWBWBBO...',
      '...ORRRRBBBBO...',
      '..OOOGGGGGGOOO..',
      '..OGGOOOOOOGGO..',
      '..OGO......OGO..',
      '..OGO......OGO..',
      '..OGO......OGO..',
      '..OGGO....OGGO..',
      '...OGGOOOOGGO...',
      '....OGGGGGGO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      R: '#f43f5e',
      B: '#38bdf8',
      W: '#ffffff',
      G: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_OBSIDIAN_EMBLEM]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OYYYYYYYYO...',
      '..OYYPPPPPPYYO..',
      '..OYPPWPPWPPYO..',
      '..OYPPOPPOPPYO..',
      '..OYPORPPORPYO..',
      '..OYPPOPPOPPYO..',
      '...OYPPPPPPYO...',
      '...OYYPPPPYYO...',
      '....OYPPPPYO....',
      '.....OYPPYO.....',
      '......OYYO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#0b0614',
      Y: '#f59e0b',
      P: '#581c87',
      W: '#c084fc',
      R: '#fb923c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_ROOT_HEART]: {
    rows: [
      '................',
      '.....OO..OO.....',
      '...OOGGOOGGOO...',
      '..OGEEGGGGEEGO..',
      '..OGEWGGGGEEGO..',
      '..OGEEERRGEEGO..',
      '...OGERRRRGGO...',
      '...OORRRRRROO...',
      '....OBRRRRBO....',
      '.....OBRRBO.....',
      '....OBB..BBO....',
      '...OBB....BBO...',
      '..OB........BO..',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      G: '#16a34a',
      E: '#4ade80',
      W: '#dcfce7',
      R: '#e11d48',
      B: '#78350f',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_TEMPEST_CREST]: {
    rows: [
      '................',
      '..OO........OO..',
      '.OCCO......OCCO.',
      '.OWCCOO..OOCCWO.',
      '.OCCWWCCCCWWCCO.',
      '..OCCCCYYCCCCO..',
      '...OOCYYYYCOO...',
      '....OCYWWYCO....',
      '....OCYYYYCO....',
      '...OOCCYYCCOO...',
      '..OCCC.OO.CCCO..',
      '.OCCO......OCCO.',
      '..OO........OO..',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      W: '#f0f9ff',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_BALANCE_CORE]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOYYYYOO....',
      '...OYPPYYPPYO...',
      '..OYPCCCCCCPYO..',
      '..OYPCWWWWCPYO..',
      '.OYYPCWFFWCPYYO.',
      '.OYYPCWFFWCPYYO.',
      '..OYPCWWWWCPYO..',
      '..OYPCCCCCCPYO..',
      '...OYPPYYPPYO...',
      '....OOYYYYOO....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      Y: '#f59e0b',
      P: '#c084fc',
      C: '#38bdf8',
      W: '#ffffff',
      F: '#fb7185',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SPELUNKER_CHARM]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ORROOBBO....',
      '...ORRRBBBBB....',
      '..OYYYYYYYYYYO..',
      '.OYYCCYYYYCCYYO.',
      '.OYYCWYYYYCWYYO.',
      '.OYYCCYYYYCCYYO.',
      '..OYYYYYYYYYYO..',
      '...OORROOBBOO...',
      '...OSSOOOSSOO...',
      '....OO....OO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      Y: '#facc15',
      C: '#38bdf8',
      W: '#ffffff',
      R: '#ef4444',
      B: '#3b82f6',
      S: '#e2e8f0',
    },
  },
  // v3.0.0 Fire Catalyst Staff & 8 Elemental Grimoires
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_CATALYST_STAFF]: {
    rows: [
      '................',
      '..........OO....',
      '.........OYYO...',
      '........OYFFYO..',
      '.......OGFRRFGO.',
      '........OGFFGO..',
      '........OGGGO...',
      '.......OOBBO....',
      '......OOBBO.....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '..OGGO..........',
      '...OO...........',
      '................',
    ],
    palette: {
      O: '#1c1008',
      B: '#7c2d12',
      G: '#f59e0b',
      F: '#f97316',
      R: '#ef4444',
      Y: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_FIRE]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGRRRRRRRRO..',
      '..OGRRRYYRRRRO..',
      '..OGRRYFFYRRRO..',
      '..OGRRFWWFRRRO..',
      '..OGRRYFFYRRRO..',
      '..OGRRRYYRRRRO..',
      '..OGRRRRRRRRRO..',
      '..OGGYYYYYYYRO..',
      '..OGRRRRRRRRRO..',
      '..OGGPPPPPPPP...',
      '..OGGYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#260a08',
      R: '#991b1b',
      F: '#f97316',
      Y: '#fbbf24',
      W: '#fef9c3',
      G: '#d97706',
      P: '#fef3c7',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_WATER]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGBBBBBBBBO..',
      '..OGBBBCCBBBBO..',
      '..OGBBCWWCBBBO..',
      '..OGBCWCCWCBBO..',
      '..OGBBCWWCBBBO..',
      '..OGBBBCCBBBBO..',
      '..OGBBBBBBBBBO..',
      '..OGGCCCCCCCBO..',
      '..OGBBBBBBBBBO..',
      '..OGGPPPPPPPP...',
      '..OGGCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#081b2e',
      B: '#1d4ed8',
      C: '#38bdf8',
      W: '#e0f2fe',
      G: '#eab308',
      P: '#f0f9ff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_EARTH]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGEEEEEEEGO..',
      '..OGEEGGGGEEEO..',
      '..OGEGWWWWGEEO..',
      '..OGEGWGGWGEEO..',
      '..OGEGWWWWGEEO..',
      '..OGEEGGGGEEEO..',
      '..OGEEEEEEEEEO..',
      '..OGGAAAAAAAEO..',
      '..OGEEEEEEEEEO..',
      '..OGGPPPPPPPP...',
      '..OGGAAAAAAAAO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#1a140d',
      E: '#573c22',
      A: '#22c55e',
      G: '#d97706',
      W: '#bbf7d0',
      P: '#f5f5dc',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_AIR]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGTTTTTTTTO..',
      '..OGTTWWWWTTTO..',
      '..OGTWCCCCWTTO..',
      '..OGTWWCCWWTTO..',
      '..OGTWCCCCWTTO..',
      '..OGTTWWWWTTTO..',
      '..OGTTTTTTTTTO..',
      '..OGGCCCCCCCRO..',
      '..OGTTTTTTTTTO..',
      '..OGGPPPPPPPP...',
      '..OGGCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2329',
      T: '#0f766e',
      C: '#67e8f9',
      W: '#f0fdfa',
      G: '#facc15',
      R: '#14b8a6',
      P: '#ecfeff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_FROST]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGIIIIIIIIO..',
      '..OGIIWCCWIIIO..',
      '..OGIWCWWCWIIO..',
      '..OGICWWWWCIIO..',
      '..OGIWCWWCWIIO..',
      '..OGIIWCCWIIIO..',
      '..OGIIIIIIIIIO..',
      '..OGGCCCCCCCIO..',
      '..OGIIIIIIIIIO..',
      '..OGGPPPPPPPP...',
      '..OGGCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#0b1830',
      I: '#1e3a8a',
      C: '#7dd3fc',
      W: '#ffffff',
      G: '#e2e8f0',
      P: '#e0f2fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_LIGHTNING]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGVVVVVVVVO..',
      '..OGVVVYYVVVVO..',
      '..OGVVYYWVVVVO..',
      '..OGVYYWWYYVVO..',
      '..OGVVVWYYVVVO..',
      '..OGVVVYYVVVVO..',
      '..OGVVVVVVVVVO..',
      '..OGGYYYYYYYVO..',
      '..OGVVVVVVVVVO..',
      '..OGGPPPPPPPP...',
      '..OGGYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#1e1033',
      V: '#4c1d95',
      Y: '#facc15',
      W: '#fef9c3',
      G: '#eab308',
      P: '#fefce8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_METEOR]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGDDDDDDDDO..',
      '..OGDDYYYYDDDO..',
      '..OGDYFFFFYDDO..',
      '..OGDFWWWWFDDO..',
      '..OGDYFFFFYDDO..',
      '..OGDDYYYYDDDO..',
      '..OGDDDDDDDDDO..',
      '..OGGFFFFFFFDO..',
      '..OGDDDDDDDDDO..',
      '..OGGPPPPPPPP...',
      '..OGGYYYYYYYYO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#1a0707',
      D: '#581c1c',
      F: '#ea580c',
      Y: '#fbbf24',
      W: '#fffbeb',
      G: '#f59e0b',
      P: '#fde68a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GRIMOIRE_TEMPEST]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OGGNNNNNNNNO..',
      '..OGNNCCCCNNNO..',
      '..OGNCYYYYCNNO..',
      '..OGNYWWWWYNNO..',
      '..OGNCYYYYCNNO..',
      '..OGNNCCCCNNNO..',
      '..OGNNNNNNNNNO..',
      '..OGGYYYYYYYNO..',
      '..OGNNNNNNNNNO..',
      '..OGGPPPPPPPP...',
      '..OGGCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      N: '#312e81',
      C: '#38bdf8',
      Y: '#facc15',
      W: '#ffffff',
      G: '#fbbf24',
      P: '#e0e7ff',
    },
  },
  // v3.3.0 5 Companion Pets & 4 Mounts 16x16 Icons
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PET_EMBER_WISP]: {
    rows: [
      '.......OO.......',
      '......OYYO......',
      '.....OFYYFO.....',
      '....OFFYYFFO....',
      '...OOFYYYYFOO...',
      '...OFOYYYYOFO...',
      '..OFFYWYYWYFFO..',
      '..OFFYYYYYYFFO..',
      '..OOSFFYYFFSOO..',
      '...OOSFFFFSOO...',
      '....OOSSSSOO....',
      '.....O.OO.O.....',
      '....OY....YO....',
      '......OYYO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#451a03',
      S: '#b45309',
      F: '#f97316',
      Y: '#fef08a',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PET_FROST_SPRITE]: {
    rows: [
      '.......OO.......',
      '......OCCO......',
      '..OOO.OICO.OOO..',
      '.OCCCOCWWCOCCCO.',
      '.OCBBCCWWCCBBCO.',
      '..OBBCWWWWCBBO..',
      '...OOCWCCWCOO...',
      '...OOBCCCCBOO...',
      '..OBBCOCCOBBBO..',
      '..OOBBOPPPBBOO..',
      '....OOPPPPOO....',
      '.....OPPPPO.....',
      '......OPPO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2d48',
      B: '#0284c7',
      C: '#38bdf8',
      I: '#bae6fd',
      W: '#ffffff',
      P: '#818cf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PET_FOREST_OWL]: {
    rows: [
      '....OO....OO....',
      '...OBBO..OBBO...',
      '...OBBGGBGBBO...',
      '..OOBBBBBBBBOO..',
      '..OBYYBYYBYYBO..',
      '.OOBYOBBBYOBBOO.',
      '.OSBYYBYYBYYBSO.',
      '.OSBBBBAABBBBSO.',
      '.OSBBCCCCCCBBSO.',
      '..OOBCCCCCCBOO..',
      '...OBCCCCCCBO...',
      '...OOBBBBBBOO...',
      '....OOYOOYOO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: {
      O: '#271c15',
      S: '#6b4423',
      B: '#9c6644',
      C: '#fef3c7',
      Y: '#facc15',
      A: '#f59e0b',
      G: '#4ade80',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PET_CRYSTAL_BEETLE]: {
    rows: [
      '....OC....CO....',
      '.....OC..CO.....',
      '....OOCCCCOO....',
      '..OOCCPPPPCCOO..',
      '.OCCPPPLLLPPCCO.',
      '.OCPPPLOCLPPPCO.',
      '..OOPPLOCLPPOO..',
      '..OODPPLLLPPDO..',
      '..OODPPOCLPPDO..',
      '...ODPPOCLPPDO..',
      '...OODPPPPDDO...',
      '....OOYOOYOO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#2e1065',
      D: '#6d28d9',
      P: '#a855f7',
      L: '#e9d5ff',
      C: '#67e8f9',
      Y: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PET_ANCIENT_LANTERN]: {
    rows: [
      '......OOOO......',
      '.....OGGGGO.....',
      '....OOGGGGOO....',
      '...OGGGGGGGGO...',
      '...OODGGGGDOO...',
      '...ODYYYYYYDO...',
      '...ODYWWWWYDO...',
      '...ODYWWWWYDO...',
      '...ODYYYYYYDO...',
      '...ODYYYYYYDO...',
      '...OODGGGGDOO...',
      '....OOGGGGOO....',
      '......OCCO......',
      '......OYYO......',
      '.......OO.......',
      '................',
    ],
    palette: {
      O: '#3b240b',
      D: '#92400e',
      G: '#f59e0b',
      Y: '#fef08a',
      W: '#ffffff',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNT_FOREST_STAG]: {
    rows: [
      '....OY....YO....',
      '.....OY..YO.....',
      '......OYYO......',
      '.......OBBO.....',
      '......OBGGBO....',
      '.....OBBBBOO....',
      '...OOGGGBBBO....',
      '..OOBGGYBBBBBO..',
      '.OOBBBBBBBBBBBO.',
      '.OOCBBBBBBBBBOO.',
      '..OOBBBOOBBBOO..',
      '...OBBO..OBBO...',
      '...OBBO..OBBO...',
      '...OSSO..OSSO...',
      '....OO....OO....',
      '................',
    ],
    palette: {
      O: '#271a12',
      S: '#6c4228',
      B: '#a16239',
      C: '#fef3c7',
      G: '#16a34a',
      Y: '#facc15',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNT_EMBER_HOUND]: {
    rows: [
      '.........OF.....',
      '........OYYO....',
      '.......OFFFOO...',
      '......OFROYRRO..',
      '.....OFFRRRRRO..',
      '.OF..OOGGRRROO..',
      'OYF.OORGGYRRRO..',
      '.OFOORRRRRRRRRO.',
      '..OORRRRRRRRROO.',
      '...OORRROORRRO..',
      '...ORRO...ORRO..',
      '...ORRO...ORRO..',
      '...OFFO...OFFO..',
      '....OO.....OO...',
      '................',
      '................',
    ],
    palette: {
      O: '#261414',
      R: '#991b1b',
      F: '#f97316',
      Y: '#fef08a',
      G: '#52525b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNT_FROST_WOLF]: {
    rows: [
      '........OO..O...',
      '.......OWO.OWO..',
      '.......OICWWWO..',
      '......OWWWWWCO..',
      '.....OOWWWWWWOO.',
      '.OO..OOBBWWWO...',
      'OICOOOWBBICWWO..',
      '.OOWWWWWWWWWWO..',
      '..OOWWWWWWWWOO..',
      '...OOWWWOOWWWO..',
      '...OSSO...OSSO..',
      '...OSSO...OSSO..',
      '...OWWO...OWWO..',
      '....OO.....OO...',
      '................',
      '................',
    ],
    palette: {
      O: '#16283d',
      S: '#64748b',
      W: '#e2e8f0',
      I: '#7dd3fc',
      C: '#38bdf8',
      B: '#1e3a8a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNT_CLOUD_GLIDER]: {
    rows: [
      '.....OOOOOO.....',
      '...OOYYYYYYOO...',
      '..OWWWWWWWWWWO..',
      '.OWWCCCCWWWWWO..',
      '.OWCCBBYYCWWCCO.',
      '..OOCBBBBCWCCWO.',
      '.OOCCWWWWWWWWWWO',
      'OWWWWWWWWWWWWWWO',
      '.OOWWWWWWWWWWOO.',
      '..OOCCWWWWCCOO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e3a5f',
      C: '#7dd3fc',
      W: '#f0f9ff',
      Y: '#fde047',
      B: '#312e81',
    },
  },
  // =========================================================================
  // v3.4.0 Combat Variety: Boomerangs, Yoyos, Summon Staves, Special Arrows
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOOMERANG_WOOD]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOHHLLLLOO...',
      '..OHHLLMMMMDDO..',
      '..OHLMOOODDDMO..',
      '..OOMOO...ODMO..',
      '...........OMO..',
      '..........OLMO..',
      '.........OHLMO..',
      '........OHLMDO..',
      '.......OHLMDO...',
      '......OHLMDO....',
      '.....OHLMDO.....',
      '.....OODDO......',
      '......OOO.......',
      '................',
    ],
    palette: {
      O: '#231308',
      H: '#f5d0a9',
      L: '#c98a4b',
      M: '#9a5b25',
      D: '#5f3212',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_BOOMERANG_WOOD]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOHHLLLLOO...',
      '..OHHLLMMMMDDO..',
      '..OHLMOOODDDMO..',
      '..OOMOO...ODMO..',
      '...........OMO..',
      '..........OLMO..',
      '.........OHLMO..',
      '........OHLMDO..',
      '.......OHLMDO...',
      '......OHLMDO....',
      '.....OHLMDO.....',
      '.....OODDO......',
      '......OOO.......',
      '................',
    ],
    palette: {
      O: '#231308',
      H: '#f5d0a9',
      L: '#c98a4b',
      M: '#9a5b25',
      D: '#5f3212',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOOMERANG_FROST]: {
    rows: [
      '................',
      '....OOOOOOO.....',
      '..OOWWCCCCCOO...',
      '.OWWCCBBBBBBDO..',
      '.OWCBOOOODBBMO..',
      '..OOO.....OBMO..',
      '..........OCMO..',
      '.........OWCMO..',
      '........OWCBDO..',
      '.......OWCBDO...',
      '......OWCBDO....',
      '.....OWCBDO.....',
      '....OWCBDO......',
      '....OODDO.......',
      '.....OOO........',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      M: '#0369a1',
      D: '#1e3a8a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_BOOMERANG_FROST]: {
    rows: [
      '................',
      '....OOOOOOO.....',
      '..OOWWCCCCCOO...',
      '.OWWCCBBBBBBDO..',
      '.OWCBOOOODBBMO..',
      '..OOO.....OBMO..',
      '..........OCMO..',
      '.........OWCMO..',
      '........OWCBDO..',
      '.......OWCBDO...',
      '......OWCBDO....',
      '.....OWCBDO.....',
      '....OWCBDO......',
      '....OODDO.......',
      '.....OOO........',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      M: '#0369a1',
      D: '#1e3a8a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOOMERANG_EMBER]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '..OOYYFFFFRROO..',
      '.OYYFFRRRRDDDRO.',
      '.OYFRROOODDRRRO.',
      '.OFRRO....ORRYO.',
      '.OFRDO....ORFFO.',
      '.ODRDO....ORFFO.',
      '.OFRDO....ORYFO.',
      '.OFRRO....ORRYO.',
      '.OYFRROOODDRRRO.',
      '.OYYFFRRRRDDDRO.',
      '..OOYYFFFFRROO..',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#2c0905',
      Y: '#fef08a',
      F: '#f97316',
      R: '#dc2626',
      D: '#7f1d1d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_BOOMERANG_EMBER]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '..OOYYFFFFRROO..',
      '.OYYFFRRRRDDDRO.',
      '.OYFRROOODDRRRO.',
      '.OFRRO....ORRYO.',
      '.OFRDO....ORFFO.',
      '.ODRDO....ORFFO.',
      '.OFRDO....ORYFO.',
      '.OFRRO....ORRYO.',
      '.OYFRROOODDRRRO.',
      '.OYYFFRRRRDDDRO.',
      '..OOYYFFFFRROO..',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: {
      O: '#2c0905',
      Y: '#fef08a',
      F: '#f97316',
      R: '#dc2626',
      D: '#7f1d1d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_YOYO_IRON]: {
    rows: [
      '...........S....',
      '..........S.....',
      '.........S......',
      '....OOOOOO......',
      '...OHHLLLLOO....',
      '..OHLLMMMMDDO...',
      '..OLMMOOOOOMO...',
      '..OLMOCCCCOMO...',
      '..OLMOCCCCOMO...',
      '..OLMMOOOOOMO...',
      '..ODMMMMMMMDO...',
      '...ODDDDDDDO....',
      '....OOOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e293b',
      H: '#f8fafc',
      L: '#cbd5e1',
      M: '#94a3b8',
      D: '#475569',
      C: '#38bdf8',
      S: '#e2e8f0',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_YOYO_IRON]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOHHLLLLOO...',
      '..OHLLMMMMDDDO..',
      '..OLMMOOOOODMO..',
      '..OLMOCCCCODMO..',
      '..OLMOCCCCODMO..',
      '..OLMMOOOOODMO..',
      '..ODMMMMMMMDD...',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      H: '#f8fafc',
      L: '#cbd5e1',
      M: '#94a3b8',
      D: '#475569',
      C: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_YOYO_OBSIDIAN]: {
    rows: [
      '...........S....',
      '..........S.....',
      '.........S......',
      '....OOOOOO......',
      '...OPPMMMMOO....',
      '..OPMMDDDDDDO...',
      '..OMDDOOOODDO...',
      '..OMDOFFYYODO...',
      '..OMDOYYFFODO...',
      '..OMDDOOOODDO...',
      '..ODDDDDDDDDO...',
      '...OOOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#12081c',
      P: '#a855f7',
      M: '#581c87',
      D: '#2e1065',
      F: '#f97316',
      Y: '#fde047',
      S: '#fb923c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_YOYO_OBSIDIAN]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOPPMMMMOO...',
      '..OPMMDDDDDDDO..',
      '..OMDDOOOODDDO..',
      '..OMDOFFYYODDO..',
      '..OMDOYYFFODDO..',
      '..OMDDOOOODDDO..',
      '..ODDDDDDDDDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#12081c',
      P: '#a855f7',
      M: '#581c87',
      D: '#2e1065',
      F: '#f97316',
      Y: '#fde047',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_YOYO_TEMPEST]: {
    rows: [
      '...........S....',
      '..........S.....',
      '.........S......',
      '....OOOOOO......',
      '...OCCBBBBBO....',
      '..OCBYYYYBBDO...',
      '..OBBYOOOOBDO...',
      '..OBYOWWWYOBO...',
      '..OBYOWWWYOBO...',
      '..OBBYOOOOBDO...',
      '..ODBBBBBBBDO...',
      '...OODDDDDOO....',
      '....OOOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#7dd3fc',
      B: '#0284c7',
      D: '#1e3a8a',
      Y: '#fde047',
      W: '#ffffff',
      S: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_YOYO_TEMPEST]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOCCBBBBBO...',
      '..OCBYYYYBBBDO..',
      '..OBBYOOOOBBDO..',
      '..OBYOWWWYOBDO..',
      '..OBYOWWWYOBDO..',
      '..OBBYOOOOBBDO..',
      '..ODBBBBBBBBDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#7dd3fc',
      B: '#0284c7',
      D: '#1e3a8a',
      Y: '#fde047',
      W: '#ffffff',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SUMMON_SLIME_STAFF]: {
    rows: [
      '.........OOOO...',
      '........OLLLLOO.',
      '.......OLHGGGLMO',
      '.......OLGEGGEMO',
      '........OGGGGGMO',
      '........OODDDDO.',
      '.......OYYOO....',
      '......OWMO......',
      '.....OWMO.......',
      '....OWMO........',
      '...OWMO.........',
      '..OWMO..........',
      '.OWMO...........',
      '.OMO............',
      '..O.............',
      '................',
    ],
    palette: {
      O: '#142918',
      H: '#dcfce7',
      L: '#86efac',
      G: '#22c55e',
      M: '#15803d',
      D: '#166534',
      E: '#052e16',
      Y: '#facc15',
      W: '#b45309',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SUMMON_EMBER_IMP]: {
    rows: [
      '........OO..OO..',
      '.......OHHOOHHO.',
      '.......OYYFFRRO.',
      '......OYWFFFFRDO',
      '.......OFFRRRDO.',
      '.......OODDDDO..',
      '......OGGGO.....',
      '.....OPMO.......',
      '....OPMO........',
      '...OPMO.........',
      '..OPMO..........',
      '.OPMO...........',
      '.OPO............',
      '..O.............',
      '................',
      '................',
    ],
    palette: {
      O: '#2b0907',
      H: '#451a03',
      W: '#fffbeb',
      Y: '#fde047',
      F: '#f97316',
      R: '#dc2626',
      D: '#7f1d1d',
      G: '#f59e0b',
      P: '#581c87',
      M: '#3b0764',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SUMMON_STORM_RAVEN]: {
    rows: [
      '.......OO...OO..',
      '......OCYO.OYCO.',
      '......OLLMMLMO..',
      '.......OMYMMYO..',
      '.......ODCCMMO..',
      '.......OOYYOO...',
      '......OYYO......',
      '.....OCBO.......',
      '....OCBO........',
      '...OCBO.........',
      '..OCBO..........',
      '.OCBO...........',
      '.OBO............',
      '..O.............',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      C: '#38bdf8',
      Y: '#fde047',
      L: '#818cf8',
      M: '#4338ca',
      D: '#1e1b4b',
      B: '#334155',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ARROW_FIRE]: {
    rows: [
      '..........OO....',
      '.........OYYO...',
      '........OYFFRO..',
      '.......OYYFRRO..',
      '......OOWMFRO...',
      '.....OOWMOO.....',
      '....OOWMO.......',
      '...OOWMO........',
      '..OOWMO.........',
      '.ORWMO..........',
      'ORRWMO..........',
      '.OORRO..........',
      '..ORRO..........',
      '...OO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#260b06',
      Y: '#fef08a',
      F: '#f97316',
      R: '#dc2626',
      W: '#d97706',
      M: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ARROW_FIRE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.OO.......OOO...',
      'ORRO.....OYYFO..',
      'OORWWWWWMWYYFFO.',
      'ORRO.....OYYFO..',
      '.OO.......OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#260b06',
      Y: '#fef08a',
      F: '#f97316',
      R: '#dc2626',
      W: '#d97706',
      M: '#92400e',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ARROW_FROST]: {
    rows: [
      '..........OO....',
      '.........OWWO...',
      '........OWCCBO..',
      '.......OWWCBBO..',
      '......OOWMCBO...',
      '.....OOWMOO.....',
      '....OOWMO.......',
      '...OOWMO........',
      '..OOWMO.........',
      '.OCWMO..........',
      'OCCWMO..........',
      '.OOCCO..........',
      '..OCCO..........',
      '...OO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      B: '#0284c7',
      M: '#64748b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ARROW_FROST]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.OO.......OOO...',
      'OCCO.....OWWCO..',
      'OOCWWWWWMWWWCCO.',
      'OCCO.....OWWCO..',
      '.OO.......OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0c2340',
      W: '#f0f9ff',
      C: '#7dd3fc',
      M: '#64748b',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ARROW_PIERCE]: {
    rows: [
      '...........OO...',
      '..........OWWO..',
      '.........OWSSMO.',
      '........OWWSSMO.',
      '.......OWWSMOO..',
      '......OOSMO.....',
      '.....OOSMO......',
      '....OOSMO.......',
      '...OOSMO........',
      '..OBSMO.........',
      '.OBBSMO.........',
      '..OOBBO.........',
      '...OBBO.........',
      '....OO..........',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#ffffff',
      S: '#e2e8f0',
      M: '#94a3b8',
      B: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ARROW_PIERCE]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.OO........OOO..',
      'OBBO......OWWSO.',
      'OOBSSSSSSMWWWSWO',
      'OBBO......OWWSO.',
      '.OO........OOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#0f172a',
      W: '#ffffff',
      S: '#e2e8f0',
      M: '#94a3b8',
      B: '#38bdf8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ARROW_LIGHTNING]: {
    rows: [
      '..........OO....',
      '.........OWYO...',
      '........OYYCYO..',
      '.......OWYYCCO..',
      '......OOWMCYO...',
      '.....OOWMOO.....',
      '....OOWMO.......',
      '...OOWMO........',
      '..OOWMO.........',
      '.OYWMO..........',
      'OYYWMO..........',
      '.OOYYO..........',
      '..OYYO..........',
      '...OO...........',
      '................',
      '................',
    ],
    palette: {
      O: '#1e1b4b',
      W: '#ffffff',
      Y: '#fde047',
      C: '#38bdf8',
      M: '#475569',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ARROW_LIGHTNING]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.OO.......OOO...',
      'OYYO.....OWYYO..',
      'OOYCCCCCCMWWYYCO',
      'OYYO.....OWYYO..',
      '.OO.......OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e1b4b',
      W: '#ffffff',
      Y: '#fde047',
      C: '#38bdf8',
      M: '#475569',
    },
  },
  // v3.4.2 Complete 3/3 Armor Set 16x16 Pixel Icons (23 New Pieces)
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ASH_WOOD_HELMET]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#1f0d0a', H: '#9a5a42', M: '#6e3a29', S: '#472219', D: '#2d140f', G: '#fb923c', L: '#3b1c14' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ASH_WOOD_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#1f0d0a', H: '#9a5a42', M: '#6e3a29', S: '#472219', D: '#2d140f', G: '#fb923c', L: '#3b1c14' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PINE_WOOD_HELMET]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#0f1c26', H: '#7ba3b8', M: '#4c7187', S: '#324d5e', D: '#1d3240', G: '#7dd3fc', L: '#263d4d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PINE_WOOD_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#0f1c26', H: '#7ba3b8', M: '#4c7187', S: '#324d5e', D: '#1d3240', G: '#7dd3fc', L: '#263d4d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PALM_WOOD_HELMET]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#24180b', H: '#eab366', M: '#b97c38', S: '#85531f', D: '#563311', G: '#22d3ee', L: '#6b4219' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PALM_WOOD_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#24180b', H: '#eab366', M: '#b97c38', S: '#85531f', D: '#563311', G: '#22d3ee', L: '#6b4219' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_GUARDIAN_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: { O: '#260807', H: '#fb923c', M: '#dc2626', S: '#991b1b', D: '#581010', G: '#fde047', L: '#7c2d12' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FIRE_GUARDIAN_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#260807', H: '#fb923c', M: '#dc2626', S: '#991b1b', D: '#581010', G: '#fde047', L: '#7c2d12' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TIDAL_HELM]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#061a2b', H: '#7dd3fc', M: '#0284c7', S: '#0369a1', D: '#0c3b5e', G: '#67e8f9', L: '#084c73' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TIDAL_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: { O: '#061a2b', H: '#7dd3fc', M: '#0284c7', S: '#0369a1', D: '#0c3b5e', G: '#67e8f9', L: '#084c73' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TIDAL_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#061a2b', H: '#7dd3fc', M: '#0284c7', S: '#0369a1', D: '#0c3b5e', G: '#67e8f9', L: '#084c73' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNTAIN_HELM]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#181c14', H: '#a8a29e', M: '#78716c', S: '#57534e', D: '#383431', G: '#84cc16', L: '#44403c' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MOUNTAIN_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#181c14', H: '#a8a29e', M: '#78716c', S: '#57534e', D: '#383431', G: '#84cc16', L: '#44403c' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GALE_HELM]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#0e1e2b', H: '#f0f9ff', M: '#bae6fd', S: '#7dd3fc', D: '#387194', G: '#fde047', L: '#4f8db3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GALE_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: { O: '#0e1e2b', H: '#f0f9ff', M: '#bae6fd', S: '#7dd3fc', D: '#387194', G: '#fde047', L: '#4f8db3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GALE_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#0e1e2b', H: '#f0f9ff', M: '#bae6fd', S: '#7dd3fc', D: '#387194', G: '#fde047', L: '#4f8db3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLACIER_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#071b2e', H: '#e0f2fe', M: '#38bdf8', S: '#0284c7', D: '#0c4a6e', G: '#a5f3fc', L: '#0369a1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TEMPEST_HELM]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#120f2b', H: '#818cf8', M: '#4338ca', S: '#312e81', D: '#1e1b4b', G: '#facc15', L: '#272363' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TEMPEST_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#120f2b', H: '#818cf8', M: '#4338ca', S: '#312e81', D: '#1e1b4b', G: '#facc15', L: '#272363' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ELEMENTAL_HOOD]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOHHHHMMOO...',
      '..OHHHMMMMMMMO..',
      '.OOHMMSSSSSSMMO.',
      '.OOMMOOOGGOOMMO.',
      '.OOMSOOOOOOOSMO.',
      '.OOMSO.OOOO.SMO.',
      '.OOMSO..OO..SMO.',
      '.OODMMO....OMDO.',
      '..OODMMG..GMDO..',
      '..OODSSMMMMSSO..',
      '...OODDDDDDDO...',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: { O: '#1a0f2e', H: '#d8b4fe', M: '#9333ea', S: '#6b21a8', D: '#3b0764', G: '#38bdf8', L: '#4c1d95' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ELEMENTAL_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#1a0f2e', H: '#d8b4fe', M: '#9333ea', S: '#6b21a8', D: '#3b0764', G: '#38bdf8', L: '#4c1d95' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BALANCE_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: { O: '#241706', H: '#fef08a', M: '#f59e0b', S: '#b45309', D: '#78350f', G: '#38bdf8', L: '#92400e' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BALANCE_GREAVES]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#241706', H: '#fef08a', M: '#f59e0b', S: '#b45309', D: '#78350f', G: '#38bdf8', L: '#92400e' },
  },
  // ============================================================================
  // v3.5.0 — World Event Tiles & Item Icons
  // ============================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_METEOR_ORE_BLOCK]: {
    rows: [
      'DDDDMMSSSSMMDDDD',
      'DDMMGGOOOOMMSSDD',
      'DMGHHGDDMMVVSSMD',
      'DMGOGDSSSSVVSMMD',
      'SSDDDDMMMMSSDDDD',
      'SMMVVSDDDDMGGMMD',
      'SMVVVSDSSMGHHGMD',
      'DDSSSDMMMMGOGMDD',
      'DDMMSSDDDDSSDDDD',
      'DMGGMSMMVVSDMMSS',
      'DMHHGDMVVVSDMMMD',
      'DDGGMDDSSSDDMGMD',
      'SSDDDDMMSSDDGGMD',
      'SMMVVSDDMGGSDSSD',
      'DDMVVSDDMHHGSDDD',
      'DDDDSSDDDDSSDDDD',
    ],
    palette: {
      D: '#2a1816',
      S: '#4a2b24',
      M: '#6e4234',
      O: '#ea580c',
      G: '#f97316',
      H: '#fde047',
      V: '#a855f7',
    },
  },
  // ============================================================================
  // v3.6.0 — Base Defense Turrets, Display Stands & Base Decor (16x16)
  // ============================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_ARROW]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '....OHMMMMHO....',
      '..OOHMMGGMMHOO..',
      '.OHMMMMMMMMMMHO.',
      '.OOMMMSSSMMMMOO.',
      '...OOOSSSOOO....',
      '.....OOMOO......',
      '....OOWWWOO.....',
      '...OOWHHWWOO....',
      '..OOWWDDDWWO....',
      '..OOWDDDDWWO....',
      '.OOMMMMMMMMMO...',
      '.OODDDDDDDDDO...',
      '.OOOOOOOOOOOO...',
    ],
    palette: {
      O: '#1e293b',
      H: '#e2e8f0',
      M: '#94a3b8',
      S: '#475569',
      G: '#f59e0b',
      W: '#a16207',
      D: '#643818',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_FLAME]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOGFFGOO....',
      '...OGFHHHHFGO...',
      '..OOMMGGGGMMOO..',
      '.OHMMMMMMMMMMHO.',
      '.OOMMFFFFFMMMOO.',
      '...OOMSSSMOO....',
      '.....OMMMO......',
      '....OMGGMMO.....',
      '...OMMFFMMMO....',
      '..OMMDDGDDMMO...',
      '..OMDDDDDDDMO...',
      '.OOMMMMMMMMMO...',
      '.OODDDDDDDDDO...',
      '.OOOOOOOOOOOO...',
    ],
    palette: {
      O: '#26100c',
      H: '#fef08a',
      F: '#f97316',
      G: '#dc2626',
      M: '#78350f',
      S: '#451a03',
      D: '#291512',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_TURRET_STORM]: {
    rows: [
      '......OOOO......',
      '.....OHCCHO.....',
      '....OHCCCCOO....',
      '....OOCCCCOO....',
      '...OOMMGGMMOO...',
      '..OOMCCCCCCMOO..',
      '...OOMSSSMMOO...',
      '....OOMGGMOO....',
      '.....OCCCCO.....',
      '....OOMMMMOO....',
      '...OOMHGGHMOO...',
      '..OOMMDDDDMMOO..',
      '..OOMDDDDDDMOO..',
      '.OOMMMMMMMMMMOO.',
      '.OODDDDDDDDDDOO.',
      '.OOOOOOOOOOOOOO.',
    ],
    palette: {
      O: '#161130',
      H: '#ffffff',
      C: '#38bdf8',
      G: '#facc15',
      M: '#6d4ec2',
      S: '#3b2470',
      D: '#251a4d',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ARMOR_MANNEQUIN]: {
    rows: [
      '......OOOO......',
      '.....OWHHWO.....',
      '.....OWWWWO.....',
      '......OODO......',
      '...OOOOOOOOOO...',
      '..OWHHHHHHHHWO..',
      '..OOOWWWWWWO.O..',
      '....OWHWWWO.....',
      '....OWWWWDO.....',
      '.....OWWDO......',
      '......OODO......',
      '......OODO......',
      '....OODDDDOO....',
      '...OWMMMMMMWO...',
      '...ODDDDDDDDO...',
      '...OOOOOOOOOO...',
    ],
    palette: {
      O: '#241208',
      H: '#e6ba8a',
      W: '#b57b47',
      D: '#734521',
      M: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_WEAPON_RACK]: {
    rows: [
      '................',
      '................',
      '.OOOOOOOOOOOOOO.',
      '.OHHHHHHHHHHHHO.',
      '.OHWWDDDDDDWWHO.',
      '.OHWDMMMMMMDWHO.',
      '.OHWDMHWWMDMWHO.',
      '.OHWDMMMMMMDWHO.',
      '.OHWWDDDDDDWWHO.',
      '.OODDDDDDDDDDOO.',
      '..OOWWDDDDWWOO..',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#241208',
      H: '#c28146',
      W: '#8c5326',
      D: '#4a260f',
      M: '#94a3b8',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CHANDELIER_IRON]: {
    rows: [
      '.......OO.......',
      '.......OM.......',
      '..F....OM....F..',
      '.FGF...GF...FGF.',
      '..C....CC....C..',
      '..C....CC....C..',
      '.OOO..OOOO..OOO.',
      '.OMMMMMMMMMMMMO.',
      '..OOMMMMMMMMOO..',
      '....OOMMMMOO....',
      '......OGGO......',
      '.......OO.......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      O: '#1e293b',
      M: '#64748b',
      C: '#fef3c7',
      F: '#fde047',
      G: '#f97316',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_BOOKSHELF_ORNATE]: {
    rows: [
      '.OOOOOOOOOOOOOO.',
      '.OHHHGGGGGGHHHO.',
      '.OOWWWWWWWWWWOO.',
      '.OWDRRBBGGPPDWO.',
      '.OWDRRBBGGPPDWO.',
      '.OOWWWWWWWWWWOO.',
      '.OWDYYCCRRGGDWO.',
      '.OWDYYCCRRGGDWO.',
      '.OOWWWWWWWWWWOO.',
      '.OWDBBPPYYCCDWO.',
      '.OWDBBPPYYCCDWO.',
      '.OOWWWWWWWWWWOO.',
      '.ODDDDDDDDDDDDO.',
      '.OOOOOOOOOOOOOO.',
      '................',
      '................',
    ],
    palette: {
      O: '#241108',
      H: '#b56e38',
      W: '#7c431f',
      D: '#3d1d0b',
      G: '#16a34a',
      R: '#dc2626',
      B: '#2563eb',
      P: '#9333ea',
      Y: '#f59e0b',
      C: '#0891b2',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_VICTORY_BANNER]: {
    rows: [
      '.......OO.......',
      '..GGOMMMMMMOGG..',
      '...OOOOOOOOOO...',
      '....OGCRRCGO....',
      '....OGCRRCGO....',
      '....OGCYCCGO....',
      '....OGYYYYGO....',
      '....OGCYCCGO....',
      '....OGCRRCGO....',
      '....OGCRRCGO....',
      '....OGCRRCGO....',
      '....OOC..COO....',
      '....OOC..COO....',
      '.....OG..GO.....',
      '.....OO..OO.....',
      '................',
    ],
    palette: {
      O: '#3b0712',
      M: '#94a3b8',
      G: '#f59e0b',
      Y: '#fde047',
      C: '#dc2626',
      R: '#b91c1c',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOOOO...',
      '....OHHHHGGGO...',
      '...OHHMMMMGGOO..',
      '..OHMMVVMMGGDO..',
      '..OMMVVVMMMGDO..',
      '.OOMMMVVMMMMDO..',
      '.OODDDDDDDDMDO..',
      '..OODDDDDDDDDO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#241312', H: '#fde047', G: '#f97316', M: '#7c4f3b', V: '#c084fc', D: '#4a3228' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BLOOD_SHARD]: {
    rows: [
      '................',
      '.......OO.......',
      '......OHHO......',
      '.....OHMMHO.....',
      '.....OMGGMO.....',
      '....OHMGGMMO....',
      '....OMMGGSMO....',
      '...OHMMSSMMO....',
      '...OMMMSSSMO....',
      '....OMMSSSO.....',
      '....OMSSSO......',
      '.....OSSSO......',
      '......OSO.......',
      '.......O........',
      '................',
      '................',
    ],
    palette: { O: '#2b0610', H: '#fda4af', G: '#f43f5e', M: '#dc2626', S: '#881337' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BLOOD_MOON_SIGIL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOHHGGHHOO...',
      '..OHGMMMMMMGHO..',
      '.OHMMOOMMOOMMHO.',
      '.OGMO.OMMO.OMGO.',
      '.OGMO.OGGO.OMGO.',
      '.OGMMOOGGOOMMGO.',
      '.OGMMOOGGOOMMGO.',
      '.OGMO.OGGO.OMGO.',
      '.OGMO.OMMO.OMGO.',
      '.OHMMOOMMOOMMHO.',
      '..OHGMMMMMMGHO..',
      '...OOHHGGHHOO...',
      '.....OOOOOO.....',
      '................',
    ],
    palette: { O: '#2b0610', H: '#fef08a', G: '#f43f5e', M: '#b91c1c' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_INVASION_BANNER]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OGGGGGGGGO...',
      '....OOMMMMOO....',
      '....OMFFIIMO....',
      '....OMFLLIMO....',
      '....OMFLLIMO....',
      '....OMMVVMMO....',
      '....OMMVVMMO....',
      '....OMMMMMMO....',
      '.....OMMMMO.....',
      '......OMMO......',
      '.......OO.......',
      '.......OO.......',
      '.......OO.......',
      '................',
    ],
    palette: { O: '#1e1038', G: '#f59e0b', M: '#5b21b6', F: '#f97316', I: '#38bdf8', L: '#facc15', V: '#c084fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_CALLER]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOVVVVOO....',
      '...OVVGGHHVVO...',
      '..OVVGHHHHGVVO..',
      '..OVGHHMMHHGVO..',
      '..OVGHMMMMHGVO..',
      '..OVGHMMMMHGVO..',
      '..OVGHHMMHHGVO..',
      '...OVGHHHHGVO...',
      '....OOGGGGOO....',
      '.....OODDOO.....',
      '....OODDDDOO....',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: { O: '#241312', V: '#a855f7', G: '#f97316', H: '#fde047', M: '#7c4f3b', D: '#4a3228' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_HELMET]: {
    rows: ITEM_IRON_HELMET_GRID,
    palette: { O: '#241312', H: '#c08457', M: '#7c4f3b', S: '#4a3228', D: '#331e19', G: '#f97316', L: '#c084fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_CHESTPLATE]: {
    rows: ITEM_IRON_CHESTPLATE_GRID,
    palette: { O: '#241312', H: '#c08457', M: '#7c4f3b', S: '#4a3228', D: '#331e19', G: '#f97316', L: '#c084fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_LEGGINGS]: {
    rows: ITEM_IRON_GREAVES_GRID,
    palette: { O: '#241312', H: '#c08457', M: '#7c4f3b', S: '#4a3228', D: '#331e19', G: '#f97316', L: '#c084fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_BLADE]: {
    rows: [
      '............OOO.',
      '...........OHHO.',
      '..........OHGHO.',
      '.........OHGGMO.',
      '........OHGVMO..',
      '.......OHGVMO...',
      '......OHGVMO....',
      '.....OHGVMO.....',
      '....OHGVMO......',
      '..OOHGVMO.......',
      '..OGGGOO........',
      '...OODO.........',
      '..OODDO.........',
      '.OODDO..........',
      '.OOOO...........',
      '................',
    ],
    palette: { O: '#241312', H: '#fde047', G: '#f97316', V: '#c084fc', M: '#7c4f3b', D: '#4a3228' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_METEOR_CATALYST_STAFF]: {
    rows: [
      '..........OOOO..',
      '.........OVHHVO.',
      '........OVHGGHVO',
      '........OVGHHGVO',
      '.........OVGGVO.',
      '........OOMMMOO.',
      '.......OOMDO....',
      '......OOMDO.....',
      '.....OOMDO......',
      '....OOMDO.......',
      '...OOMDO........',
      '..OOMDO.........',
      '.OOMDO..........',
      '.OODO...........',
      '.OOO............',
      '................',
    ],
    palette: { O: '#241312', V: '#c084fc', H: '#fde047', G: '#f97316', M: '#7c4f3b', D: '#4a3228' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CRIMSON_FANG_BLADE]: {
    rows: [
      '............OOO.',
      '...........OHHO.',
      '..........OHRRO.',
      '.........OHRRSO.',
      '........OHRRSO..',
      '.......OHRBSO...',
      '......OHRRSO....',
      '.....OHRBSO.....',
      '....OHRRSO......',
      '..OOHRSO........',
      '..OGGGOO........',
      '...OOSO.........',
      '..OOSSO.........',
      '.OOSSO..........',
      '.OOOO...........',
      '................',
    ],
    palette: { O: '#2b0610', H: '#fda4af', R: '#dc2626', B: '#f43f5e', S: '#7f1d1d', G: '#f59e0b' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_INVASION_EMBLEM]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOGGGGOO....',
      '...OGGVVVVGGO...',
      '..OGVVFFIIVVGO..',
      '..OGVFFLLIIVGO..',
      '..OGVFLLLLIVGO..',
      '..OGVFFLLIIVGO..',
      '..OGVVFFIIVVGO..',
      '...OGGVVVVGGO...',
      '....OOGGGGOO....',
      '.....OOGGOO.....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1038', G: '#f59e0b', V: '#7c3aed', F: '#f97316', I: '#38bdf8', L: '#fef08a' },
  },
  // v3.7.1 — Backpacks, Ore/Herb Pouches & Dimensional Linked Chest Bag (16x16 high-contrast)
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BACKPACK_SMALL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OBBBBBBO....',
      '...OBBHHHHBBO...',
      '...OBLLLLLLBO...',
      '..OOBLLLLLLBOO..',
      '..OBBLGGGGLLBO..',
      '..OBBDDDDDDBBO..',
      '..OBBLLLLLLBBO..',
      '..OBBLSSSSLLBO..',
      '..OBBLSSSSLLBO..',
      '..OOBBSSSSBBOO..',
      '...OBBBBBBBBO...',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: { O: '#1f1209', B: '#5c3416', L: '#9a5b25', H: '#c98442', D: '#3f220e', S: '#78421b', G: '#d97706' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BACKPACK_MEDIUM]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OSSSSSSSSO...',
      '..OSSTTTTTTSSO..',
      '..OSTFFFFFFTSO..',
      '.OOSTFFFFFFTSOO.',
      '.OSFFMIIIIIMFFSO',
      '.OSFFDDDDDDFFSO.',
      '.OSFFBBBBBBFFSO.',
      '.OSFMBBBBBBSMFSO',
      '.OSFMBBBBBBSMFSO',
      '.OOSFBBBBBBFSOO.',
      '..OOSFFFFFFSOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', S: '#334155', T: '#475569', F: '#1e40af', B: '#2563eb', D: '#1e293b', M: '#94a3b8', I: '#e2e8f0' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BACKPACK_LARGE]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OGGGGGGGGO...',
      '..OGGCCCCCCGGO..',
      '..OGGRRRRRRGGO..',
      '.OOGGRRRRRRGGOO.',
      '.OGRGGKKKKGGRGO.',
      '.OGRGDDDDDDGRGO.',
      '.OGRGCCCCCCGRGO.',
      '.OGRGCCKKCCGRGO.',
      '.OGRGCCCCCCGRGO.',
      '.OOGGRRRRRRGGOO.',
      '..OOGGGGGGGGOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: { O: '#1a0a24', G: '#f59e0b', R: '#991b1b', C: '#dc2626', D: '#450a0a', K: '#38bdf8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BAG_ORE_POUCH]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ODDDDDDO....',
      '.....OOGGOO.....',
      '....OBBBBBBO....',
      '...OBBLLLLBBO...',
      '..OBBLCCCCLBBO..',
      '..OBLCKKKKCLBO..',
      '..OBLCKHHKCLBO..',
      '..OBBLCCCCLBBO..',
      '..OBBLLLLLLBBO..',
      '...OBBSSSSBBO...',
      '....OOBBBBOO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', D: '#44403c', G: '#f59e0b', B: '#57534e', L: '#78716c', S: '#292524', C: '#0284c7', K: '#38bdf8', H: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BAG_HERB_POUCH]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OGGGGGGO....',
      '.....OOYYOO.....',
      '....ODDDDDDO....',
      '...ODDLLLLDDO...',
      '..ODDLGGGGLDDO..',
      '..ODLGHHHHGLDO..',
      '..ODLGHEEHGLDO..',
      '..ODDLGGGGLDDO..',
      '..ODDLLLLLLDDO..',
      '...ODDSSSSDDDO..',
      '....OODDDDOO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#0b1f14', D: '#14532d', L: '#166534', S: '#052e16', Y: '#d97706', G: '#22c55e', H: '#86efac', E: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BAG_LINKED_CHEST]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OPPPPPPPPO...',
      '..OPPGGGGGGPPO..',
      '..OPGVVVVVVGPO..',
      '.OOPGVCCCCVGPOO.',
      '.OPGVCWWWWCVGPO.',
      '.OPGVCWLLWCVGPO.',
      '.OPGVCWWWWCVGPO.',
      '.OPGGVCCCCVGGPO.',
      '.OPGVVVVVVVVGPO.',
      '.OOPGGGGGGGGPOO.',
      '..OOPPPPPPPPOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: { O: '#170826', P: '#4c1d95', V: '#7c3aed', G: '#f59e0b', C: '#c084fc', W: '#f0abfc', L: '#ffffff' },
  },
  // ============================================================================
  // v3.7.2 — Natural Geology Blocks & Decorative Bricks (16x16)
  // ============================================================================
  [PROCEDURAL_TEXTURE_KEYS.TILE_CLAY_BLOCK]: {
    rows: [
      'HHHHMMMMMHHHHMMM',
      'HMMMBBBBMMMBBBMM',
      'MMBBSSSSBMBBSSSS',
      'MBBSSSSSMBBBSSSM',
      'MHHMMMMMMHHMMMMM',
      'MMBDDDDDMMBDDDMM',
      'MBBBBSMMMMBBBSMM',
      'MSSSSMMMMMSSSMMM',
      'HHHHMMMMHHHHMMMM',
      'MMBBBBMMMBBBBBMM',
      'MBBSSSSMBBSSSSSM',
      'MBSSSMMBBSSSMMBM',
      'MMDDDDMMDDDDMMDM',
      'MHHHMMMMHHHMMMMM',
      'MMBBBBMMBBBBMMBM',
      'DDDDMMMMDDDDMMMM',
    ],
    palette: { H: '#c98a6b', M: '#a36b4f', B: '#b57859', S: '#8a553d', D: '#6e422e' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_GRAVEL_BLOCK]: {
    rows: [
      'DHHMMDDLLMMDDHHM',
      'HLLHMDDLLMDDHLLH',
      'MDDMDSSMMDDMDSSM',
      'MLLMDLLMDSSMDLLM',
      'DDHLLMDHHMMDDHLL',
      'MHHLLMDLLMDDHLLM',
      'MDDSSMDSSMDHHMMD',
      'DLLMMDDHHMDDSSMD',
      'HLLHMDDLLMDDHLLM',
      'MDDMDHHMMDDMDHHM',
      'MLLMDSSMDLLMDSSM',
      'DDSSMDLLMDSSMDLL',
      'MHHMMDDHLLMMDDHM',
      'HLLHMDSSMMDDHLLM',
      'MDDMDLLMDHHMDSSM',
      'DDSSMMDDSSMMDDSS',
    ],
    palette: { L: '#bab8b0', H: '#9c9a92', M: '#7e7d78', S: '#62615d', D: '#494845' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_GRANITE_BLOCK]: {
    rows: [
      'SSMBBBHHSSSMMBBM',
      'SMBBBBBSSSMBBGGB',
      'MDBBBSMSSDBBBSSS',
      'MDDSSSMSSDDSSGMS',
      'SSMMGBBHHSSMMBBM',
      'MBBGBBBSSSMMBBBS',
      'BBBBBSSMDDBBBSSM',
      'DDSSSMMMDDDDSSSM',
      'SSMBBHHMMSSMBBHH',
      'SMBBBBSMSSMBBGBB',
      'MDBBSSMDDDBBGGSS',
      'MDDSSMMSSDDSSSMM',
      'SSMHHBBSSSMMHHBB',
      'SMGBBBBSSMMBBBBS',
      'MDGGBSSMDDDBBSSM',
      'DDDDSSMMDDDSSDDD',
    ],
    palette: { H: '#7b80a6', G: '#6366f1', B: '#4b4e63', M: '#3b3d52', S: '#2c2e40', D: '#1d1f2d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MARBLE_BLOCK]: {
    rows: [
      'WWWWWWLLLLWWVWWW',
      'WWWWLWWWWWLVWWWW',
      'WWVWWWWWLLVWWWLL',
      'WVWWWWLLWWWWWWWW',
      'LLVWWWWWLLWWVWWL',
      'WWVWWWWWWWWLVWWW',
      'WWLLWWWWWVWWWWWW',
      'WWWWLWWVWWWWWLLW',
      'WWWWVVWWWWWWLLLL',
      'WWLLWWWWWWVVWWWW',
      'LWWWWWWWLLVWWWWW',
      'WWWWWWVWWWWWWWLL',
      'WWWWWLVWWWLLWWWW',
      'LLWWVWWWWWWWWWWV',
      'WWLWWWWLLWWWWWVW',
      'WWWWWWWWWWWLLWLL',
    ],
    palette: { W: '#f4f2ec', L: '#dfd9cc', V: '#a7a298' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SLATE_BLOCK]: {
    rows: [
      'HHHHHHHHHHHHHHHS',
      'BBBBBBBBBBBBBBBB',
      'BBBSBBBSBBBBBSBB',
      'DDDDDDDDDDDDDDDD',
      'SSHHHHHHHHHHHHHS',
      'BBBBBSBBBBBSBBBB',
      'BBBBBBBBBBBBBBSB',
      'DDDDDDDDDDDDDDDD',
      'HHHHHHHHHHHHSSHH',
      'BBBSBBBBBBBBBBBB',
      'BBBBBBBBBSBBBBBB',
      'DDDDDDDDDDDDDDDD',
      'HHSSHHHHHHHHHHHH',
      'BBBBBBBBBBBSBBBB',
      'BSBBBBBBBSBBBBBB',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { H: '#546575', B: '#3b4956', S: '#2b3640', D: '#1c252d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CLAY_BRICK]: {
    rows: [
      'HHHHHHHHMHHHHHHH',
      'BBBBBBBBMBBBBBBB',
      'BBSSSSSSMBBSSSSS',
      'MMMMMMMMMMMMMMMM',
      'HHHMHHHHHHHMHHHH',
      'BBBMBBBBBBBMBBBB',
      'SSSMBBSSSSSMBBSS',
      'MMMMMMMMMMMMMMMM',
      'HHHHHHHMHHHHHHHH',
      'BBBBBBBMBBBBBBBB',
      'SSSSSSSMBBSSSSSS',
      'MMMMMMMMMMMMMMMM',
      'HHMHHHHHHHMHHHHH',
      'BBMBBBBBBBMBBBBB',
      'SSMBBSSSSSMBBSSS',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: { H: '#cf6d58', B: '#a84f3d', S: '#843829', M: '#5c261c' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_MARBLE_BRICK]: {
    rows: [
      'WWWWWWWGMGGGGGGW',
      'WLLLLWWGMLLLLWWW',
      'WLLVLLWGMLLLVLLW',
      'GGGGGGGGGGGGGGGG',
      'WWWGWWWWWWWGWWWW',
      'LLLGLWLLLLLGLWLL',
      'LVVGLWLLLVVGLWLV',
      'GGGGGGGGGGGGGGGG',
      'WWWWWWGWWWWWWWWG',
      'LLLLLLGLLLLLLLLG',
      'LLLVVVGLLVLLLLLG',
      'GGGGGGGGGGGGGGGG',
      'WWGWWWWWWWGWWWWW',
      'LLGLLLLLLLGLLLLL',
      'VVGLLLVVVVGLLVLL',
      'GGGGGGGGGGGGGGGG',
    ],
    palette: { W: '#ffffff', L: '#eae6dc', V: '#c9c3b6', G: '#9e998c' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_GRANITE_BRICK]: {
    rows: [
      'HHHHHHHMHHHHHHHH',
      'BBBBBBBMBBBBBBBB',
      'SSGGSSSMSSSGSSSM',
      'MMMMMMMMMMMMMMMM',
      'HHHMHHHHHHHMHHHH',
      'BBBMBBBBBBBMBBBB',
      'SSSMSSGGSSSMSSSG',
      'MMMMMMMMMMMMMMMM',
      'HHHHHHHMHHHHHHHH',
      'BBBBBBBMBBBBBBBB',
      'SSSSSSSMSSGGSSSS',
      'MMMMMMMMMMMMMMMM',
      'HHMHHHHHHHMHHHHH',
      'BBMBBBBBBBMBBBBB',
      'GGMSSSGSSSMSSSSG',
      'MMMMMMMMMMMMMMMM',
    ],
    palette: { H: '#6e7396', B: '#474a66', S: '#32354a', G: '#818cf8', M: '#1e2030' },
  },
  // v3.9.0 — Sky Blocks, Bar, Starfury Blade, Wing Charm, Rods, Fish, Crates, Meals & Projectiles
  [PROCEDURAL_TEXTURE_KEYS.TILE_SUNPLATE_BRICK]: {
    rows: [
      'GGGGGGGGGGGGGGGG',
      'GYYYYYYGGYYYYYYG',
      'GYBBBYYGGYBBBYYG',
      'GYBBBYYGGYBBBYYG',
      'GYYYYYYGGYYYYYYG',
      'GGGGGGGGGGGGGGGG',
      'YYYYGGYYYYGGYYYY',
      'BBYYGGYBBYGGYBBY',
      'BBYYGGYBBYGGYBBY',
      'YYYYGGYYYYGGYYYY',
      'GGGGGGGGGGGGGGGG',
      'GYYYYYYGGYYYYYYG',
      'GYBBBYYGGYBBBYYG',
      'GYBBBYYGGYBBBYYG',
      'GYYYYYYGGYYYYYYG',
      'GGGGGGGGGGGGGGGG',
    ],
    palette: { G: '#92400e', Y: '#facc15', B: '#1d4ed8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SKY_ORE]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DDLLCCDDDDLLLLDD',
      'DLLCWWCDDLLCCCDD',
      'DDLCWCCDDLCWWCDD',
      'DDDCCCCDDDCCCCDD',
      'DDLLLLDDDDLLLLDD',
      'DLLLLLCCCDDDDDDD',
      'DDDDDCWWCDDDLLDD',
      'DDLLDCWCCDDLCCDD',
      'DLCCDDCCDDLCWCDD',
      'DLCWCDDDDDCCCCDD',
      'DDCCCDDLLLDDDDDD',
      'DDDDDLLCCCDDLLDD',
      'DDLLDLCWWCDLLDDD',
      'DDLLDDCCCCDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#475569', L: '#64748b', C: '#38bdf8', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SKY_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '...OOWWWWWWOO...',
      '..OWWWCCCCWWWO..',
      '.OOWCCCCCCCCWOO.',
      '.OWCCBBCCBBCCWO.',
      '.OBBBBBBBBBBBBO.',
      '.OBBDDDDDDDDBBO.',
      '..OODDDDDDDDOO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', W: '#e0f2fe', C: '#38bdf8', B: '#0284c7', D: '#0369a1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STARFURY_BLADE]: {
    rows: [
      '............OOO.',
      '...........OWYO.',
      '..........OWYBO.',
      '.........OWYBOO.',
      '........OWYBOO..',
      '.......OWYBOO...',
      '......OWYBOO....',
      '....OOWYBOO.....',
      '...OGGGBOO......',
      '..OGYGGGO.......',
      '...OOGGGO.......',
      '...OBBOOG.......',
      '..OBBOO.........',
      '.OGGOO..........',
      '.OGGO...........',
      '..OO............',
    ],
    palette: { O: '#1e1b4b', W: '#fef9c3', Y: '#facc15', B: '#ec4899', G: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_SKY_WING_CHARM]: {
    rows: [
      '................',
      '.OOO........OOO.',
      'OWWWO......OWWWO',
      'OWCCWO....OWCCWO',
      'OWCCCWO..OWCCCWO',
      '.OWCCCWOOWCCCWO.',
      '..OWCCWGGWCCWO..',
      '...OWWGYGGWWO...',
      '....OOGYYGOO....',
      '.....OGYYGO.....',
      '....OWGYYGWO....',
      '...OWWOYYOWWO...',
      '....OO.OO.OO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e293b', W: '#f8fafc', C: '#7dd3fc', G: '#eab308', Y: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WOODEN_FISHING_ROD]: {
    rows: [
      '.............OO.',
      '............OWO.',
      '...........OWO.S',
      '..........OWO..S',
      '.........OWO...S',
      '........OWO....S',
      '.......OWO.....S',
      '......OWO......S',
      '.....OWO.......S',
      '....OWO.......OR',
      '...OWO........OR',
      '..ODO.........OW',
      '.ODO..........OO',
      '.OO.............',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', W: '#b45309', D: '#78350f', S: '#cbd5e1', R: '#ef4444' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_IRON_FISHING_ROD]: {
    rows: [
      '.............OO.',
      '............OMO.',
      '...........OMO.S',
      '..........OMO..S',
      '.........OMO...S',
      '........OMO....S',
      '.......OMO.....S',
      '......OMO......S',
      '.....OMO.......S',
      '....OMO.......OB',
      '...OOMO.......OB',
      '..ODMO........OW',
      '.ODMO.........OO',
      '.OOO............',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', M: '#94a3b8', D: '#475569', S: '#e2e8f0', B: '#38bdf8', W: '#f8fafc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SKY_FISHING_ROD]: {
    rows: [
      '.............OO.',
      '............OGO.',
      '...........OCO.S',
      '..........OGO..S',
      '.........OCO...S',
      '........OGO....S',
      '.......OCO.....S',
      '......OGO......S',
      '.....OCO.......S',
      '....OGO.......OY',
      '...OOGO.......OC',
      '..OGCO........OW',
      '.OGCO.........OO',
      '.OOO............',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', G: '#facc15', C: '#38bdf8', S: '#bae6fd', Y: '#fef08a', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FISH_FOREST_CARP]: {
    rows: [
      '................',
      '................',
      '................',
      '......OOOOO.....',
      '....OOGGGGGOO...',
      '..OOGGLLLLGGGO..',
      '.OOGELLLLLLGGGO.',
      '.OOGLLLLLLLGGOO.',
      '..OOGGDDDDGGGO..',
      '....OODDDDOOGO..',
      '......OOOO..OO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#14532d', G: '#22c55e', L: '#86efac', D: '#15803d', E: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FISH_FROST_TROUT]: {
    rows: [
      '................',
      '................',
      '................',
      '......OOOOO.....',
      '....OOBBBBBOO...',
      '..OOBBCCCCBBBO..',
      '.OOBECCCCCCBBBO.',
      '.OOBCCCCCCCBBGO.',
      '..OOBBDDDDGBBO..',
      '....OODDDDOOBO..',
      '......OOOO..OO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c4a6e', B: '#0ea5e9', C: '#bae6fd', D: '#0369a1', E: '#ffffff', G: '#67e8f9' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FISH_CAVE_BLINDFISH]: {
    rows: [
      '................',
      '................',
      '................',
      '......OOOOO.....',
      '....OOPPPPPOO...',
      '..OOPPGGGGPPPO..',
      '.OOPPGGGGGGPPPO.',
      '.OOPGGGGGGGPPOO.',
      '..OOPPDDDDPPPO..',
      '....OODDDDOOPO..',
      '......OOOO..OO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1b4b', P: '#a855f7', G: '#67e8f9', D: '#6b21a8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_FISH_SKY_KOI]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOYYYYYYOO...',
      '..OYYWWCCWWYYO..',
      '.OYEWWCCCCWWYYO.',
      '.OYWWCCCCCCWWYO.',
      '.OYYWWCCCCWWYOO.',
      '..OOYYWWWWYYOO..',
      '....OOYYYYOOYO..',
      '......OOOO..OO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e3a8a', Y: '#facc15', W: '#f8fafc', C: '#38bdf8', E: '#0f172a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CRATE_WOOD]: {
    rows: [
      '................',
      '.OOOOOOOOOOOOOO.',
      '.OBBBBBBBBBBBBO.',
      '.OBWLLLLLLLLWBO.',
      '.OBLWWLLLLWWLBO.',
      '.OBLLWWLLWWLLBO.',
      '.OBLLLWWWWLLLBO.',
      '.OBBBBBMMBBBBBO.',
      '.OBBBBBMMBBBBBO.',
      '.OBLLLWWWWLLLBO.',
      '.OBLLWWLLWWLLBO.',
      '.OBLWWLLLLWWLBO.',
      '.OBWLLLLLLLLWBO.',
      '.OBBBBBBBBBBBBO.',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
    palette: { O: '#1c1917', B: '#78350f', W: '#b45309', L: '#d97706', M: '#94a3b8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_CRATE_GOLDEN]: {
    rows: [
      '................',
      '.OOOOOOOOOOOOOO.',
      '.OGGGGGGGGGGGGO.',
      '.OGYYYYYYYYYYGO.',
      '.OGYWWYYYYWWYGO.',
      '.OGYYWWYYWWYYGO.',
      '.OGYYYWWWWYYYGO.',
      '.OGGGGGCCGGGGGO.',
      '.OGGGGGCCGGGGGO.',
      '.OGYYYWWWWYYYGO.',
      '.OGYYWWYYWWYYGO.',
      '.OGYWWYYYYWWYGO.',
      '.OGYYYYYYYYYYGO.',
      '.OGGGGGGGGGGGGO.',
      '.OOOOOOOOOOOOOO.',
      '................',
    ],
    palette: { O: '#422006', G: '#b45309', Y: '#facc15', W: '#fef08a', C: '#38bdf8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MEAL_GRILLED_CARP]: {
    rows: [
      '................',
      '.....S....S.....',
      '....S....S......',
      '................',
      '....OOOOOOOO....',
      '..OOBBGGGGGBOO..',
      '.OBBGGMMMMGGBBO.',
      '.OBGMMMDDMMGGBO.',
      '.OBBGGMMMMGGBBO.',
      '..OOBBBBBBBBOO..',
      '.OOPPPPPPPPPPOO.',
      '.OPWWWWWWWWWWPO.',
      '..OOPPPPPPPPOO..',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', S: '#e2e8f0', B: '#92400e', M: '#f59e0b', D: '#78350f', G: '#22c55e', P: '#94a3b8', W: '#f8fafc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MEAL_FROST_STEW]: {
    rows: [
      '................',
      '....S...S...S...',
      '...S...S...S....',
      '................',
      '..OOOOOOOOOOOO..',
      '.OCCCCCCCCCCCCO.',
      '.OCCWWCCCCWWCCO.',
      '.OOBBBBBBBBBBOO.',
      '..OBBBBBBBBBBO..',
      '..OBBDDDDDDBBO..',
      '...OBDDDDDDBO...',
      '....OOBBBBOO....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', S: '#bae6fd', C: '#38bdf8', W: '#e0f2fe', B: '#64748b', D: '#334155' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MEAL_CAVE_SKEWER]: {
    rows: [
      '............OO..',
      '...........OWO..',
      '.........OOOWO..',
      '........OCCCCO..',
      '.......OCCWWCO..',
      '......OOCCCCO...',
      '.....OMMMMOO....',
      '....OMMLLMO.....',
      '...OOMMMOO......',
      '..OCCCCOO.......',
      '.OCCWWCO........',
      '.OOCCOO.........',
      '..OWO...........',
      '.OWO............',
      '.OO.............',
      '................',
    ],
    palette: { O: '#1c1917', W: '#d97706', M: '#b91c1c', L: '#f97316', C: '#22d3ee' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_MEAL_SKY_FEAST]: {
    rows: [
      '.......YY.......',
      '......YWWY......',
      '.......YY.......',
      '....OOOOOOOO....',
      '..OOYYYYYYYYOO..',
      '.OYYWWCCCCWWYYO.',
      '.OYWCCGGGGCCWYO.',
      '.OYYWWCCCCWWYYO.',
      '..OOYYYYYYYYOO..',
      '.OOGGGGGGGGGGGO.',
      '.OGYYYYYYYYYYGO.',
      '..OOGGGGGGGGOO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1b4b', Y: '#facc15', W: '#ffffff', C: '#38bdf8', G: '#eab308' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_STARFURY_STAR]: {
    rows: [
      '.......OO.......',
      '......OYYO......',
      '......OWYO......',
      '.....OYWWYO.....',
      '.OOOOYWWWWYOOOO.',
      'OYYYYWWWWWWYYYYO',
      '.OOYYWWWWWWYYOO.',
      '...OYWWWWWWYO...',
      '...OYYWWWWYYO...',
      '..OYWWYOOYWWYO..',
      '..OYYO....OYYO..',
      '..OOO......OOO..',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#9d174d', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_FEATHER_DART]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '..........OOO...',
      '........OOCWWO..',
      '....OOOCCCWWWOO.',
      '..OOCCCCWWWWYYO.',
      '..OOBBBBCCCCYYO.',
      '....OOOBBBCCOO..',
      '........OOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', B: '#0284c7', C: '#38bdf8', W: '#f8fafc', Y: '#facc15' },
  },
  // =========================================================================
  // v4.1.0 — 16 Monster-Specific Rare Signature Drop Icons + 3 Projectiles
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HELMET_MINER_LAMP]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOBBBBBBOO...',
      '..OBBBBBBBBBBO..',
      '..OBBGGGGYYBBO..',
      '.OBBBGYYYYWGBBO.',
      '.OBBBGYYYYWGBBO.',
      '.OBBBGGGGYYBBBO.',
      '.ODDDDDDDDDDDDO.',
      'OOGGGGGGGGGGGGOO',
      'OODDDDDDDDDDDDOO',
      '.OOOOOOOOOOOOOO.',
      '...OO......OO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', B: '#92400e', D: '#57534e', G: '#d97706', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_CARAPACE_SHIELD]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OIIIIIIIIIIO..',
      '.OISSSPPPPSSISO.',
      '.OISPPBBBBPPISO.',
      '.OISPPBWWBPPISO.',
      '.OISPPBBBBPPISO.',
      '.OISSSPPPPSSISO.',
      '..OISSSSSSSSIO..',
      '..OISSPPPPSSIO..',
      '...OISSSSSSIO...',
      '....OISSSSIO....',
      '.....OISSIO.....',
      '......OIIO......',
      '.......OO.......',
      '................',
    ],
    palette: { O: '#0f172a', I: '#312e81', S: '#475569', P: '#6366f1', B: '#818cf8', W: '#e0e7ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_ECHO_BELL]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OGGGGO.....',
      '......OOOO......',
      '..C..OSWWSSO..C.',
      '.C..OSWWWWSSO..C',
      '.C..OSWWWWSSO..C',
      '....OSWWWWSSO...',
      '...OSSWWWWSSSO..',
      '...OSSWWWWSSSO..',
      '..OSSSSSSSSSSSO.',
      '..OGGGGGGGGGGGO.',
      '..OOOOOOOOOOOOO.',
      '......OYYO......',
      '.......OO.......',
      '................',
    ],
    palette: { O: '#0f172a', G: '#eab308', S: '#94a3b8', W: '#e2e8f0', Y: '#facc15', C: '#22d3ee' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_GEL_BOOTS]: {
    rows: [
      '................',
      '................',
      '...OOOOOO.......',
      '..OGGGGGGO......',
      '..OGWLLGGO......',
      '..OGWLLGGO......',
      '..OGGGGGGO......',
      '..OGGGGGGOOO....',
      '..OGGLLLLGGGOO..',
      '..OGWLLLLLLGGGO.',
      '..OGGGGGGGGGGG0.'.replace('0', 'O'),
      '..ODDDDDDDDDDDO.',
      '..OCWCCCCCCWWCO.',
      '..OOOOOOOOOOOOO.',
      '................',
      '................',
    ],
    palette: { O: '#052e16', G: '#16a34a', L: '#4ade80', W: '#bbf7d0', D: '#15803d', C: '#86efac' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_WOLF_FANG]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '..OOBB....BBOO..',
      '.OBB........BBO.',
      '.OB..........BO.',
      '.OB..........BO.',
      '..OB........BO..',
      '...OBBGGGGGBO...',
      '....OOGGGGOO....',
      '.....OOWWOO.....',
      '.....OWWWIO.....',
      '......OWWIO.....',
      '......OWIIO.....',
      '.......OWO......',
      '........O.......',
      '................',
    ],
    palette: { O: '#1c1917', B: '#92400e', G: '#ca8a04', W: '#f8fafc', I: '#cbd5e1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_THIEF_POUCH]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OYYWWYYO....',
      '....OYYYYYYO....',
      '.....OOGGOO.....',
      '....OOBBBBOO....',
      '...OBBGGGGGBO...',
      '..OBBGGGGGGGGO..',
      '..OBGLLLLLLGBO..',
      '..OBGLLLLLLGBO..',
      '..OBGLLLLLLGBO..',
      '..OBBGGGGGGGBO..',
      '...OBBDDDDDBO...',
      '....OOOOOOOO....',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', Y: '#facc15', W: '#fef08a', G: '#15803d', L: '#22c55e', B: '#92400e', D: '#14532d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_NIGHT_LOCKET]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOS....SOO...',
      '..OS........SO..',
      '...OOS....SOO...',
      '.....OOOOOO.....',
      '....OSWWWWSSO...',
      '...OSWWPPPWSSO..',
      '...OSWPPYYPWSSO.',
      '...OSWPPYYPWSSO.',
      '...OSWWPPPWSSO..',
      '....OSWWWWSSO...',
      '.....OSSSSOO....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', S: '#64748b', W: '#cbd5e1', P: '#7c3aed', Y: '#facc15' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STAFF_SPORE_BLOOM]: {
    rows: [
      '................',
      '.........OOOO...',
      '.......OOCCCCOO.',
      '......OCCWWWWCCO',
      '.....OCCPPWWPPCO',
      '.....OCCCCCCCCCO',
      '......OOPPPPPOO.',
      '.......OOBBOO...',
      '......OOBBO..C..',
      '.....OOBBO......',
      '....OOBBO...P...',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.OOOO...........',
      '................',
    ],
    palette: { O: '#1e1b4b', C: '#22d3ee', W: '#ecfeff', P: '#a855f7', B: '#78350f' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_HARPY_CLOAK]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OGGYYYYGGO...',
      '..OOCCWWWWCCOO..',
      '.OCCCCWWWWCCCCO.',
      '.OCBBCCWWCCBBCO.',
      '.OCBBCCCCCCBBCO.',
      '.OCBCCCCCCCCBCO.',
      '.OCBBCCCCCCBBCO.',
      '.OCBBBCCCCBBBCO.',
      '.OCBB.CCCC.BBCO.',
      '.OCB..CCCC..BCO.',
      '..O...CWWC...O..',
      '......O..O......',
      '................',
      '................',
    ],
    palette: { O: '#0f172a', G: '#ca8a04', Y: '#fde047', C: '#38bdf8', B: '#0284c7', W: '#f8fafc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SWORD_WIND_FANG]: {
    rows: [
      '..............OO',
      '.............OWO',
      '............OWCO',
      '...........OWCCO',
      '..........OWCCBO',
      '.........OWCCBO.',
      '........OWCCBO..',
      '.......OWCCBO...',
      '......OWCCBO....',
      '...OOOWCCBO.....',
      '...OYYYYYO......',
      '....OYYYO.......',
      '...OGGYYO.......',
      '..OGGO.OO.......',
      '.OYYO...........',
      '.OOO............',
    ],
    palette: { O: '#0f172a', W: '#f8fafc', C: '#67e8f9', B: '#0ea5e9', Y: '#facc15', G: '#a16207' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PICKAXE_BONE_CLAW]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '..OOWWWWWWWWOO..',
      '.OWWWDDDDWWWWWO.',
      '.OWWO....OOWWWWO',
      '..OO....OOBBOOWO',
      '.......OOBBO..OO',
      '......OOBBO.....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.ODDO...........',
      '..OO............',
      '................',
    ],
    palette: { O: '#1c1917', W: '#f5f5f4', D: '#a8a29e', B: '#57534e' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_MAGMA_SIGNET]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OORRRROO....',
      '...ORROYYORRO...',
      '...OROYWWYORO...',
      '....OORRRROO....',
      '...OODDDDDDOO...',
      '..ODDD....DDDO..',
      '..ODD......DDO..',
      '..ODD......DDO..',
      '..ODD......DDO..',
      '..ODDD....DDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', D: '#57534e', R: '#ea580c', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOW_FROSTBITE]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOCCCCO.....',
      '...OCCWWCCSO....',
      '..OCCWWC..SO....',
      '..OCCWC...SO....',
      '..OCWC....SO....',
      '..OCCC....SO....',
      '..OCCC....SO....',
      '..OCWC....SO....',
      '..OCCWC...SO....',
      '..OCCWWC..SO....',
      '...OCCWWCCSO....',
      '....OOCCCCO.....',
      '......OOOO......',
      '................',
    ],
    palette: { O: '#0f172a', C: '#38bdf8', W: '#e0f2fe', S: '#cbd5e1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SPEAR_TIDE_TRIDENT]: {
    rows: [
      '..........O..O..',
      '.........OWOOWO.',
      '........OWCCWCO.',
      '........OCCCCO..',
      '.........OYYYO..',
      '........OCCCCO..',
      '.......OOBBBO...',
      '......OOBBO.....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.OYYO...........',
      '..OO............',
      '................',
    ],
    palette: { O: '#0f172a', W: '#e0f2fe', C: '#22d3ee', B: '#0284c7', Y: '#facc15' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_YOYO_STATIC_SPARK]: {
    rows: [
      '................',
      '.......WW.......',
      '......W.........',
      '.....OOOOOO.....',
      '...OOPPPPPPOO...',
      '..OPPYYYYYYPPO..',
      '.OPPYYWWWWYYPPO.',
      '.OPPYWWYYWWYPPO.',
      '.OPPYWWYYWWYPPO.',
      '.OPPYYWWWWYYPPO.',
      '..OPPYYYYYYPPO..',
      '...OOPPPPPPOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1b4b', P: '#9333ea', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_METEOR_HEART]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OODDDDDDOO...',
      '..ODDRRRRRRDDO..',
      '.ODDRROOOORRDDO.',
      '.ODDROYYYYORDDO.',
      '.ODDROYWWYORDDO.',
      '.ODDROYWWYORDDO.',
      '.ODDROYYYYORDDO.',
      '.ODDRROOOORRDDO.',
      '..ODDRRRRRRDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', D: '#44403c', R: '#dc2626', Y: '#fb923c', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SPORE_BOLT]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOO.....',
      '....OCCPPCCO....',
      '...OCWWCCWWCO...',
      '...OPWWWWWWPO...',
      '...OPWWWWWWPO...',
      '...OCWWCCWWCO...',
      '....OCCPPCCO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1b4b', C: '#22d3ee', P: '#a855f7', W: '#ecfeff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_WIND_FANG_SLASH]: {
    rows: [
      '................',
      '................',
      '.......OOOO.....',
      '.....OOCCCCOO...',
      '....OCCWWWWCCO..',
      '.....OOCCWWWWCO.',
      '........OOCWWCO.',
      '.........OCWWCO.',
      '.........OCWWCO.',
      '........OOCWWCO.',
      '.....OOCCWWWWCO.',
      '....OCCWWWWCCO..',
      '.....OOCCCCOO...',
      '.......OOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#0c4a6e', C: '#38bdf8', W: '#f0f9ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_YOYO_STATIC_SPARK]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOPPPPPPOO...',
      '..OPPYYYYYYPPO..',
      '..OPPYWWWWYPPO..',
      '..OPPYWYYWYPPO..',
      '..OPPYWWWWYPPO..',
      '..OPPYYYYYYPPO..',
      '...OOPPPPPPOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1e1b4b', P: '#9333ea', Y: '#facc15', W: '#fef9c3' },
  },
  // === v4.2.0 Outer Realms Tiles, Walls, Items, Projectiles & Enemy Fallbacks ===
  [PROCEDURAL_TEXTURE_KEYS.TILE_VOID_STONE]: {
    rows: [
      'LLLLMMMMDDDDMMMM',
      'LMMMMDDMMMMMMDDD',
      'MMDDDDMMLLMMMMMD',
      'MDDDMMMMLLMDDMMM',
      'MMMMMMDDDDDDMMMM',
      'MMLLMMDDDMMMMDDL',
      'MLLMMMMMDDDMMMML',
      'MMMMDDMMMMMMDDDD',
      'DDDMMMMMMLLMMMMM',
      'DDMMMMMMLLMMDDDD',
      'MMMMDDDDMMMMDDMM',
      'MMDDDDMMMMMMMDMM',
      'MMMMMLLMMMMDDMMM',
      'MDDDMLMMMMDDDMMM',
      'DDDDMMMMMMDDDDMM',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#1b0938', M: '#2e1065', L: '#581c87' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ASTRAL_CRYSTAL_BLOCK]: {
    rows: [
      'DDDDMMMMMMMMDDDD',
      'DMMLLLLLLLLLLMMD',
      'MLWWLLLLPPPPLMMD',
      'MLWLLPPPPPPPLMMD',
      'MLLPPWWPPPPPLMMD',
      'MLPPPWWPPPPPPLMD',
      'MLPPPPPPPLLLPLMD',
      'MLPPPLLPPWWPPLMD',
      'MLPPPLLPWWPPPLMD',
      'MLPPPPPPPPPPLMMD',
      'MLLPPPPPPPLLLMMD',
      'MMLLLLLLLLLLMMMD',
      'DMMMLLLLLLMMMMDD',
      'DDMMMMMMMMMMMMDD',
      'DDDMMMMMMMMMMDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#2e1065', M: '#6d28d9', P: '#a855f7', L: '#d8b4fe', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_VOID_ORE]: {
    rows: [
      'MMMMDDDDMMMMDDDD',
      'MMMDDPPPMMMMDMMM',
      'MMDPWWPPDMMMMMMM',
      'MMDPPPLPDMMDDDDM',
      'MMMMDDPDMMMMMDDD',
      'DDDDMMMMMMDPPPMM',
      'DDMMMMMMMDPWWPDM',
      'MMMMDDDDMDPLPPDM',
      'MMDPPPMMMMDPMMMM',
      'MDPWWPDMMMMDDDDM',
      'MDPPPLPDMMMMMDDD',
      'MMMDDPDMMMMDDMMM',
      'DDDDMMMMMDPPPMMM',
      'DDDMMMMMDPWPPDMM',
      'MMMMDDDDMDDPDMMM',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#190833', M: '#2e1065', P: '#9333ea', L: '#d8b4fe', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_CRIMSON_SANDSTONE]: {
    rows: [
      'LLLLLLLLLLLLLLLL',
      'LMMMMMMMMMMMMMML',
      'MMMMDDMMMMDDMMMM',
      'DDDDDDDDDDDDDDDD',
      'MMMMMMLLLLMMMMMM',
      'MMMMMMMMMMMMMMMM',
      'MMDDDDMMMMDDDDMM',
      'DDDDDDDDDDDDDDDD',
      'LLLLMMMMMMMMLLLL',
      'MMMMMMMMMMMMMMMM',
      'MMMMDDMMMMDDMMMM',
      'DDDDDDDDDDDDDDDD',
      'MMLLLLMMMMMMMMMM',
      'MMMMMMMMMMDDDDMM',
      'DDDDDDDDDDDDDDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#5f1111', M: '#991b1b', L: '#dc2626' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SUN_RUIN_BRICK]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DGGGGGGDDGGGGGGD',
      'DGRRRRRDDRRRRRGD',
      'DGRYYRRDDRRYYRGD',
      'DGRRRRRDDRRRRRGD',
      'DGGGGGGDDGGGGGGD',
      'DDDDDDDDDDDDDDDD',
      'DDDGGGGGGGGGDDDD',
      'DDGRRRRRRRRRGDDD',
      'DDGRRYYYYYRRGDDD',
      'DDGRRRRRRRRRGDDD',
      'DDDGGGGGGGGGDDDD',
      'DDDDDDDDDDDDDDDD',
      'DGGGGGGDDGGGGGGD',
      'DGRRRRRDDRRRRRGD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#450a0a', R: '#991b1b', G: '#d97706', Y: '#fde047' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SOLARIUM_ORE]: {
    rows: [
      'MMMMDDDDMMMMDDDD',
      'MMMDDGGGMMMMDMMM',
      'MMDGYYGGDMMMMMMM',
      'MMDGGWGGDMMDDDDM',
      'MMMMDDGDMMMMMDDD',
      'DDDDMMMMMMDGGGMM',
      'DDMMMMMMMDGYYGDM',
      'MMMMDDDDMDGWGGDM',
      'MMDGGGMMMMDGMMMM',
      'MDGYYGDMMMMDDDDM',
      'MDGGWGGDMMMMMDDD',
      'MMMDDGDMMMMDDMMM',
      'DDDDMMMMMDGGGMMM',
      'DDDMMMMMDGYGGDMM',
      'MMMMDDDDMDDGDMMM',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#5f1111', M: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_VOID]: {
    rows: [
      'DDDDMMMMDDDDMMMM',
      'DDMMMMMMMMDDMMMM',
      'DMMMMDDMMMMMMDDD',
      'MMMMMMMMMMDDDDDD',
      'MMMMDDDDMMMMMMMM',
      'MMDDDDMMMMMMMMDD',
      'DDDDMMMMMMDDDDMM',
      'DDMMMMMMDDDDMMMM',
      'DDDDMMMMDDDDMMMM',
      'DDMMMMMMMMDDMMMM',
      'DMMMMDDMMMMMMDDD',
      'MMMMMMMMMMDDDDDD',
      'MMMMDDDDMMMMMMMM',
      'MMDDDDMMMMMMMMDD',
      'DDDDMMMMMMDDDDMM',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#100521', M: '#1f0b3d' },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_CRIMSON_RUIN]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DMMMMMMDDMMMMMMD',
      'DMMMMMMGGMMMMMMD',
      'DMMMMMMDDMMMMMMD',
      'DDDDDDDDDDDDDDDD',
      'DDDMMMMMMMMMMDDD',
      'DDDMMMMGGMMMMDDD',
      'DDDMMMMMMMMMMDDD',
      'DDDDDDDDDDDDDDDD',
      'DMMMMMMDDMMMMMMD',
      'DMMMMMMGGMMMMMMD',
      'DMMMMMMDDMMMMMMD',
      'DDDDDDDDDDDDDDDD',
      'DDDMMMMMMMMMMDDD',
      'DDDMMMMMMMMMMDDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#2a0606', M: '#450a0a', G: '#78350f' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOID_ORE]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOPPPPOO....',
      '...OPWWPPPPDO...',
      '..OPWWPPPLLPD...',
      '..OPPPPLLLPPDO..',
      '..OPPPPLPPWWDO..',
      '..ODPPPPPPWWDO..',
      '...ODPPPPPDDDO..',
      '...ODPPDDPPDO...',
      '....ODDDDDDO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#3b0764', P: '#7c3aed', L: '#c084fc', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOID_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOLLLLLLOO...',
      '..OLWWLLLLLLPO..',
      '.OLWWLLPPPPPPDO.',
      '.OLPPPPPPPPPPDO.',
      '.OPPPPPPPPPPDDO.',
      '.ODDDDDDDDDDDDO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#3b0764', P: '#7c3aed', L: '#c084fc', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SOLARIUM_ORE]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOGGGGOO....',
      '...OGWWGGGGRO...',
      '..OGWWGGGYYGRO..',
      '..OGGGGYYYGGRO..',
      '..OGGGGYGGWWRO..',
      '..ORGGGGGGWWRO..',
      '...ORGGGGGRRRO..',
      '...ORGGRRGGRO...',
      '....ORRRRRRO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SOLARIUM_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOYYYYYYOO...',
      '..OYWWYYYYYYGO..',
      '.OYWWYYGGGGGGRO.',
      '.OYGGGGGGGGGGRO.',
      '.OGGGGGGGGGGRRO.',
      '.ORRRRRRRRRRRRO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOID_HELMET]: {
    rows: [
      '................',
      '..OO........OO..',
      '..OLO..OO..OLO..',
      '...OLOOLOOLO....',
      '...OOPPPPPPOO...',
      '..OPPLLLLLLPPO..',
      '..OPPPPPPPPPPO..',
      '..OPDWWWWWWDPPO.',
      '..OPDWPPPPWDPPO.',
      '..OPDDDDDDDDPPO.',
      '...OPPPDDPPPO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#2e1065', P: '#6d28d9', L: '#c084fc', W: '#f0abfc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOID_CHESTPLATE]: {
    rows: [
      '................',
      '..OOOO....OOOO..',
      '.OPLLPOOOOPPLLO.',
      '.OPPPPPPPPPPPPO.',
      '..OPPPWWWWPPPO..',
      '...OPPWLLWPPO...',
      '...OPPPWWPPPO...',
      '...OPPPPPPPPO...',
      '...OPDDDDDDPO...',
      '...OPPLLLLPPO...',
      '...OPPPPPPPPO...',
      '...ODDDDDDDDO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#2e1065', P: '#6d28d9', L: '#c084fc', W: '#f0abfc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_VOID_LEGGINGS]: {
    rows: [
      '................',
      '................',
      '...OOOOOOOOOO...',
      '...OLLLLLLLLO...',
      '...OPPPPPPPPO...',
      '...OPPPDDPPPO...',
      '...OPPO..OPPO...',
      '...OPPO..OPPO...',
      '...OPLO..OLPO...',
      '...OPDO..ODPO...',
      '...OPDO..ODPO...',
      '...ODDO..ODDO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#2e1065', P: '#6d28d9', L: '#c084fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SOLARIUM_HELMET]: {
    rows: [
      '................',
      '...O...OO...O...',
      '..OYO.OYYO.OYO..',
      '...OYOYYYYOYO...',
      '...OOGGGGGGOO...',
      '..OGGYYYYYYGGO..',
      '..OGGGRRRRGGGO..',
      '..OGRWWWWWWGRGO.',
      '..OGRRRRRRRRGO..',
      '..OGGRRRRRRGGO..',
      '...OGGGRRGGGO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SOLARIUM_CHESTPLATE]: {
    rows: [
      '................',
      '..OOOO....OOOO..',
      '.OGYYGOOOOGYYGO.',
      '.OGGGGGGGGGGGGO.',
      '..OGGGWWWWGGGO..',
      '...OGGWYYWGGO...',
      '...OGGRWWGRGO...',
      '...OGGRRRRGGGO..',
      '...OGRRRRRRRO...',
      '...OGGYYYYGGO...',
      '...OGGGGGGGGO...',
      '...ORRRRRRRRO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SOLARIUM_LEGGINGS]: {
    rows: [
      '................',
      '................',
      '...OOOOOOOOOO...',
      '...OYYYYYYYYO...',
      '...OGGGGGGGGO...',
      '...OGGGRRGGGO...',
      '...OGGO..OGGO...',
      '...OGGO..OGGO...',
      '...OGYO..OYGO...',
      '...OGRO..ORGO...',
      '...OGRO..ORGO...',
      '...ORRO..ORRO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#991b1b', G: '#d97706', Y: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PICKAXE_VOID]: {
    rows: [
      '................',
      '....OOOOOOO.....',
      '..OOLWWLLLLOO...',
      '.OLWLLPPPPPLLO..',
      '.OPLPPDOOODPLLO.',
      '..OOODDO..OPLPO.',
      '....OOO..ODPLPO.',
      '........ODP.OO..',
      '.......ODP......',
      '......ODP.......',
      '.....ODP........',
      '....ODP.........',
      '...ODP..........',
      '..ODP...........',
      '..OO............',
      '................',
    ],
    palette: { O: '#120624', D: '#2e1065', P: '#7c3aed', L: '#c084fc', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STAFF_ASTRAL_RIFT]: {
    rows: [
      '...........OOO..',
      '..........OLWLO.',
      '.........OLWWWLO',
      '.........OLWWPLO',
      '..........OPLPO.',
      '.........OODDO..',
      '........ODPO....',
      '.......ODPO.....',
      '......ODPO......',
      '.....ODPO.......',
      '....ODPO........',
      '...ODPO.........',
      '..ODPO..........',
      '.ODPO...........',
      '.OOO............',
      '................',
    ],
    palette: { O: '#120624', D: '#3b0764', P: '#9333ea', L: '#d8b4fe', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SWORD_SOLARIUM_BLADE]: {
    rows: [
      '.............OO.',
      '............OWYO',
      '...........OWYYO',
      '..........OWYGYO',
      '.........OWYGYO.',
      '........OWYGYO..',
      '.......OWYGYO...',
      '......OWYGYO....',
      '....OOWYGYO.....',
      '...ORRYGYO......',
      '....ORRYO.......',
      '...OGRRRO.......',
      '..OGR.OO........',
      '.OGR............',
      '.OO.............',
      '................',
    ],
    palette: { O: '#2b0907', R: '#b91c1c', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOW_CRIMSON_SUN]: {
    rows: [
      '................',
      '.....OOOO.......',
      '....OYYYYO......',
      '...OGG.OSSO.....',
      '..OGR...OS......',
      '..OGR....OS.....',
      '.OGR.....OS.....',
      '.OWY......OS....',
      '.OGR.....OS.....',
      '..OGR....OS.....',
      '..OGR...OS......',
      '...OGG.OSSO.....',
      '....OYYYYO......',
      '.....OOOO.......',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#b91c1c', G: '#d97706', Y: '#fbbf24', W: '#fef9c3', S: '#fde68a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_VOID_BLINK_BAND]: {
    rows: [
      '................',
      '................',
      '......OOOO......',
      '.....OLWWLO.....',
      '....OPLWWLPO....',
      '...OPLPOOOPLO...',
      '...OPO....OPO...',
      '...OPO....OPO...',
      '...OPO....OPO...',
      '...OPDO..ODPO...',
      '....OPDDDDPO....',
      '.....OOPPOO.....',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#3b0764', P: '#7c3aed', L: '#d8b4fe', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_SOLAR_AEGIS]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OGYYYYYYGO...',
      '..OGYRRRRRRYGO..',
      '..OGYRWWWWYRGO..',
      '..OGYRWYYWYRGO..',
      '..OGYRWWWWYRGO..',
      '..OGYRRRRRRYGO..',
      '...OGYRRRRYGO...',
      '...OGGYYYYGGO...',
      '....OGGRRGGO....',
      '.....OGGGGO.....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#b91c1c', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_VOID_RIFT_BOLT]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '......OOOOO.....',
      '....OOLLLLLOO...',
      '..OPLWWWWWWWLO..',
      '.OPPLWWWWWWWWWO.',
      '..OPLWWWWWWWLO..',
      '....OOLLLLLOO...',
      '......OOOOO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#180830', P: '#7c3aed', L: '#c084fc', W: '#fdf4ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SOLARIUM_WAVE]: {
    rows: [
      '................',
      '.......OOO......',
      '......OYYWO.....',
      '.....OYYWWWO....',
      '....OGYYWWWO....',
      '...ORGYYWWWO....',
      '...ORGYYWWWO....',
      '...ORGYYWWWO....',
      '...ORGYYWWWO....',
      '....OGYYWWWO....',
      '.....OYYWWWO....',
      '......OYYWO.....',
      '.......OOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#450a0a', R: '#dc2626', G: '#f97316', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SUN_PIERCE_ARROW]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '..........OOO...',
      '..OO.....OYYWO..',
      '.ORRYYYYYWWWWWO.',
      '..OO.....OYYWO..',
      '..........OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#450a0a', R: '#dc2626', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_CRIMSON_BEAM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '..OORRRRRRRROO..',
      '.ORRYYYYYYYYWWO.',
      '.ORRWWWWWWWWWWO.',
      '.ORRYYYYYYYYWWO.',
      '..OORRRRRRRROO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#dc2626', Y: '#f97316', W: '#fef9c3' },
  },
  // v4.2.1 — Outer Realm Boss Seals, Trophies, Legendary Weapons, Expert Relics & Projectiles
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SEAL_VOID_EYE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOPPPPPPOO...',
      '..OPPLLLLLLPPO..',
      '.OPLLOOOOOOLLPO.',
      '.OPLOWWWWWWOPLO.',
      '.OPLOWPPPWWOLPO.',
      '.OPLOWPWWPWOLPO.',
      '.OPLOWPPPWWOLPO.',
      '.OPLOWWWWWWOPLO.',
      '.OPLLOOOOOOLLPO.',
      '..OPPLLLLLLPPO..',
      '...OOPPPPPPOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#160829', P: '#6d28d9', L: '#c084fc', W: '#fae8ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SEAL_CRIMSON_PHARAOH]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOGGGGGGOO...',
      '..OGGYYYYYYGGO..',
      '.OGYRRRRRRRRYGO.',
      '.OGYRYYYYYYRYGO.',
      '.OGYRYWWWWYRYGO.',
      '.OGYRYWWWWYRYGO.',
      '.OGYRYYYYYYRYGO.',
      '.OGYRRRRRRRRYGO.',
      '..OGGYYYYYYGGO..',
      '...OOGGGGGGOO...',
      '.....OOGGOO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', G: '#b45309', Y: '#fbbf24', R: '#dc2626', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TROPHY_VOID_EYE]: {
    rows: [
      '................',
      '..OOOOOOOOOOOO..',
      '.OWWWWWWWWWWWWO.',
      '.OWDDPPPPPPDDWO.',
      '.OWDPPLLLLPDDWO.',
      '.OWDPLWWWWLPDWO.',
      '.OWDPLWPPWLPDWO.',
      '.OWDPLWWWWLPDWO.',
      '.OWDPPLLLLPDDWO.',
      '.OWDDPPPPPPDDWO.',
      '.OWDDDDDDDDDDWO.',
      '..OOOOOOOOOOOO..',
      '....OOOGGOOO....',
      '...OOGGGGGGOO...',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: { O: '#160829', W: '#78350f', D: '#2e1065', P: '#7c3aed', L: '#e879f9', G: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TROPHY_CRIMSON_PHARAOH]: {
    rows: [
      '................',
      '..OOOOOOOOOOOO..',
      '.OWWWWWWWWWWWWO.',
      '.OWDDRYYYYRDDWO.',
      '.OWDRGYYYYGRDWO.',
      '.OWDGYYWWYYGDWO.',
      '.OWDGYYYYYYGDWO.',
      '.OWDRGYYYYGRDWO.',
      '.OWDRRGGGGGRDWO.',
      '.OWDDRRRRRRDDWO.',
      '.OWDDDDDDDDDDWO.',
      '..OOOOOOOOOOOO..',
      '....OOOGGOOO....',
      '...OOGGGGGGOO...',
      '..OOOOOOOOOOOO..',
      '................',
    ],
    palette: { O: '#2b0907', W: '#78350f', D: '#450a0a', R: '#dc2626', G: '#f59e0b', Y: '#fde047', B: '#b45309' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STAFF_VOID_SINGULARITY]: {
    rows: [
      '.........OOOO...',
      '........OPLLLO..',
      '.......OPLWWLPO.',
      '......OPLWPPWLO.',
      '......OPLWWWLPO.',
      '.......OPLLLPO..',
      '........OOPPO...',
      '.......OOPO.....',
      '......OODO......',
      '.....OODO.......',
      '....OODO........',
      '...OODO.........',
      '..OODO..........',
      '.OODO...........',
      '.OOO............',
      '................',
    ],
    palette: { O: '#160829', D: '#3b0764', P: '#7c3aed', L: '#d946ef', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BLADE_SOLAR_ECLIPSE]: {
    rows: [
      '............OO..',
      '...........OYYO.',
      '..........OYWYO.',
      '.........ORYWYO.',
      '........ORYWYO..',
      '.......ORYWYO...',
      '......ORYWYO....',
      '.....ORYWYO.....',
      '....ORYWYO......',
      '..OORYWYO.......',
      '..OGGGYO........',
      '...OOGGO........',
      '..OOROGGO.......',
      '.OORO..OO.......',
      '.OOO............',
      '................',
    ],
    palette: { O: '#2b0907', R: '#dc2626', Y: '#f59e0b', W: '#fef08a', G: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_VOID_IRIS]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOPPPPOO....',
      '...OPLLLLLLPO...',
      '..OPLWWWWWWLPO..',
      '..OPLWPPPPWLPO..',
      '.OPLWPPWWPPWLPO.',
      '.OPLWPPWWPPWLPO.',
      '..OPLWPPPPWLPO..',
      '..OPLWWWWWWLPO..',
      '...OPLLLLLLPO...',
      '....OOPPPPOO....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#160829', P: '#6d28d9', L: '#c084fc', W: '#f5d0fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_SOLAR_CROWN]: {
    rows: [
      '................',
      '.......OO.......',
      '..OO..OYYO..OO..',
      '.OYYO.OYWO.OYYO.',
      '.OYROOYYYYOORYO.',
      '.OYYRYYYYYYRYYO.',
      '.OGYYYYWWYYYYGO.',
      '.OGGYYYYYYYYGGO.',
      '..OGRRYYYYRRGO..',
      '..OGGGGGGGGGGO..',
      '..OYYYYYYYYYYO..',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', G: '#b45309', Y: '#fbbf24', R: '#dc2626', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_VOID_SINGULARITY]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOPPPPPPOO...',
      '..OPPLLLLLLPPO..',
      '..OPLWWWWWLLPO..',
      '.OPLWWPPPPWWLPO.',
      '.OPLWPPWWPPWLPO.',
      '.OPLWPPWWPPWLPO.',
      '.OPLWWPPPPWWLPO.',
      '..OPLWWWWWLLPO..',
      '..OPPLLLLLLPPO..',
      '...OOPPPPPPOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#160829', P: '#7c3aed', L: '#e879f9', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SOLAR_ECLIPSE_WAVE]: {
    rows: [
      '................',
      '......OOOO......',
      '.....ORRYOO.....',
      '....ORRYWYYO....',
      '.....ORRYWWYO...',
      '......ORRYWWYO..',
      '......ORRYWWYO..',
      '.......ORYWWYO..',
      '.......ORYWWYO..',
      '......ORRYWWYO..',
      '......ORRYWWYO..',
      '.....ORRYWWYO...',
      '....ORRYWYYO....',
      '.....ORRYOO.....',
      '......OOOO......',
      '................',
    ],
    palette: { O: '#2b0907', R: '#dc2626', Y: '#f59e0b', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_VOID_STALKER]: {
    rows: [
      '................',
      '....OO....OO....',
      '...OPLO..OLPO...',
      '...OPPPPPPPPO...',
      '..OPWPPPPPWPPO..',
      '..OPPPPPPPPPPO..',
      '..ODPPPPPPPPDO..',
      '.ODPPPPPPPPPPDO.',
      '.ODPPPLLLLPPPDO.',
      '..ODPPPPPPPPDO..',
      '...ODPO..ODPO...',
      '...ODPO..ODPO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', D: '#3b0764', P: '#6d28d9', L: '#c084fc', W: '#f5d0fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ASTRAL_WISP]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOLLLLLLOO...',
      '..OLPPPPPPPPLO..',
      '..OPPWPPPPWPPO..',
      '..OPPPPPPPPPPO..',
      '..OLPPLLLLPPPO..',
      '...OPPPPPPPPO...',
      '....OPP..PPO....',
      '....OPL..LPO....',
      '.....OO..OO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#180830', P: '#9333ea', L: '#d8b4fe', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_RIFT_GOLEM]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OPPPPPPPPO...',
      '..OPPWPPPPWPPO..',
      '.OOPPPPPPPPPPOO.',
      '.OPDDPLLLLPPDPO.',
      '.OPDDPPPPPPPDPO.',
      '.OPDDPPWWPPPDPO.',
      '.OOPPPPPPPPPPOO.',
      '..ODPPPPPPPPDO..',
      '..ODPDD..DDPDO..',
      '..ODPDO..ODPDO..',
      '..ODPDO..ODPDO..',
      '..OOOOO..OOOOO..',
      '................',
      '................',
    ],
    palette: { O: '#10061f', D: '#2e1065', P: '#4c1d95', L: '#a855f7', W: '#f0abfc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_SUN_SENTINEL]: {
    rows: [
      '................',
      '....O.OOOO.O....',
      '...OYOYYYYOYO...',
      '...OOGGGGGGOO...',
      '..OGRWGGGGWRGO..',
      '..OGRGGGGGGGRO..',
      '.OOGGRYYYYRGGOO.',
      '.OGGGRRRRRRGGGO.',
      '.OGGGRRYYRRGGGO.',
      '..OGRRRRRRRRGO..',
      '...OGRR..RRGO...',
      '...OGRO..ORGO...',
      '...ORRO..ORRO...',
      '...OOOO..OOOO...',
      '................',
      '................',
    ],
    palette: { O: '#2b0a07', R: '#991b1b', G: '#d97706', Y: '#fbbf24', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_DUNE_SCORPION]: {
    rows: [
      '................',
      '...........OO...',
      '..........OYYO..',
      '...........ORO..',
      '..OO......ORRO..',
      '.ORRO....ORRO...',
      '..ORROOOORRO....',
      '...ORRRRRRO.....',
      '..ORWRRRRRO.....',
      '..ORRRRRRRO.....',
      '..OR.OR.OR.O....',
      '.OO..OO.OO......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2b0907', R: '#b91c1c', Y: '#fbbf24', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_SCARLET_WRAITH]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OORRRRRROO...',
      '..ORGGGRRRRGRO..',
      '..ORRWGRRRWRRO..',
      '..ORRRRRRRRRRO..',
      '..ORRYYYYYYRRO..',
      '...ORRRRRRRRO...',
      '....ORR..RRO....',
      '....ORG..GRO....',
      '.....OO..OO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#290707', R: '#dc2626', G: '#f97316', Y: '#fde047', W: '#fef9c3' },
  },
  // v4.3.0 — Deep Abyss (Kara Uçurum) Tiles, Wall, Items, Projectiles & Enemies
  [PROCEDURAL_TEXTURE_KEYS.TILE_ABYSS_BASALT]: {
    rows: [
      'BBBBBBBBBBBBBBBB',
      'BDDDDLLBBBBDDDBB',
      'BDLLLLBDDDDDDDBB',
      'BBBBBBBBBBBBBBBB',
      'BBBDDDBBBLLBBBBH',
      'BBDDDDDBBLLBBBBB',
      'BBDDDDDBBBBBBBDB',
      'BBBBBBBBBBBBDDDD',
      'BBBBLLBBBBBBDDDD',
      'BBBLLBBBBBBBBBBB',
      'BBBBBBBBDDDBBBBB',
      'BBHBBBBDDDDDBBBB',
      'BBBBBBBDDDDDBBBL',
      'BDDDDDBBBBBBBBLL',
      'BDDDDDBBBBBBBBBB',
      'BBBBBBBBBBBBBBBB',
    ],
    palette: { B: '#141926', D: '#0d111b', L: '#242d42', H: '#334155' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_OBSIDIAN_SLATE]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DVVVVVVVVVDDDDDD',
      'DVPPPPPPVVDDDDDD',
      'DVPVVVVVVVDDTTDD',
      'DDDDDDDDDDDDDDDD',
      'DDVVVVDDDDVVVVVD',
      'DDVPPVDDDDVPPPVD',
      'DDVVVVDDDDVVVVVD',
      'DDDDDDDDDDDDDDDD',
      'DVVVVVVDDVVVVVVD',
      'DVPPPVVDDVPVVVVD',
      'DVVVVVVDDVVVVVVD',
      'DDDDTTDDDDDDDDDD',
      'DDVVVVVVVVVVVVDD',
      'DDVPPPPPPPPPPVDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#120b24', V: '#231642', P: '#3b246b', T: '#2dd4bf' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ETHER_POOL_BLOCK]: {
    rows: [
      'TTTTWWWWTTTTTTWT',
      'TGGGGTTGGGGGGTTT',
      'GGDDDDGGGDDDDGGG',
      'GDDTTDDGGDDTTDDG',
      'GGDDDDGGGGDDDDGG',
      'GGGGGGGGGGGGGGGG',
      'GGWWGGGGGGTTTGGG',
      'GGDDGGGGGGDDDGGG',
      'GDDDDGGGGDDDDDGG',
      'GGDDDDGGDDDDDDGG',
      'GGGGGGGGGGGGGGGG',
      'GGGTTTGGGGWWGGGG',
      'GGDDDDDGGGDDDGGG',
      'GDDTTDDGGDDDDDGG',
      'GGDDDDGGGGDDDDGG',
      'GGGGGGGGGGGGGGGG',
    ],
    palette: { D: '#0f766e', G: '#14b8a6', T: '#5eead4', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_SHADOW_ORE]: {
    rows: [
      'BBBBBBBBBBBBBBBB',
      'BDDDDIIBBBBDDDBB',
      'BDDDIILLBBBDDDBB',
      'BBBBIILLBBBBBBBB',
      'BBBDDDBBBBBBIIBB',
      'BBDDDDDBBBBIILLB',
      'BBDDIIBBBBBBIIBB',
      'BBBIILWBBBBBBBBB',
      'BBBIILLBBBBBBBBB',
      'BBBBBBBBBBIIBBBB',
      'BBBBBBBBBIILLBBB',
      'BBIIBBBBBBILWBBB',
      'BIILLBBBBBBIIBBB',
      'BBIILWBBBBBBBBBB',
      'BBBIIBBBBBBDDDBB',
      'BBBBBBBBBBBBBBBB',
    ],
    palette: { B: '#141926', D: '#0d111b', I: '#4f46e5', L: '#818cf8', W: '#e0e7ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_ABYSS_CORE_ORE]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DVVTTEEVVVDDDDDD',
      'DVTTWWTEEVDDDDDD',
      'DVVTTEEVVVDDDDDD',
      'DDDDDDDDDDVVVVDD',
      'DDVVVVDDDDVTTVDD',
      'DDVTTVDDDDTWTVDD',
      'DDVTWVDDDDVTTVDD',
      'DDDDDDDDDDDDDDDD',
      'DVVVVVVDDVVVVVVD',
      'DVTTWWVDDVPVVVVD',
      'DVTTEEVDDVVTTVVD',
      'DDDDDDDDDDVTWVVD',
      'DDVVVVVVVVVVVVDD',
      'DDVPPVVTTVVPPVDD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#100c20', V: '#1e1638', P: '#312e81', E: '#0d9488', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.WALL_ABYSS]: {
    rows: [
      'DDDDDDDDDDDDDDDD',
      'DBBBBBBBDBBBBBBD',
      'DBBBBBBBDBBBBBBD',
      'DBBBBBBBDBBBBBBD',
      'DDDDDDDDDDDDDDDD',
      'DBBBDBBBBBBBDBBD',
      'DBBBDBBBBBBBDBBD',
      'DBBBDBBBTBBBDBBD',
      'DDDDDDDDDDDDDDDD',
      'DBBBBBBBDBBBBBBD',
      'DBBBBBBBDBBBBBBD',
      'DBBBBBBBDBBBBBBD',
      'DDDDDDDDDDDDDDDD',
      'DBBBTBBBDBBBBBBD',
      'DBBBBBBBDBBBBBBD',
      'DDDDDDDDDDDDDDDD',
    ],
    palette: { D: '#070912', B: '#101524', T: '#134e4a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SHADOW_ORE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOIIIILLOO...',
      '..OIIDDIIWWILO..',
      '..OIDDDIILLIIO..',
      '.OIIDDDDIIIIIIO.',
      '.OIIIIDDIILLIIO.',
      '.OIILLDDIIWWIIO.',
      '.OIIWWDDIILLIIO.',
      '..OIIIDDDIIIIO..',
      '..OIIDDDDIIIIO..',
      '...OIIIDDIIIO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0b0c1c', D: '#1e1b4b', I: '#4f46e5', L: '#818cf8', W: '#e0e7ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SHADOW_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '...OLLLLWWWWOO..',
      '..OLLIIIILLLLOO.',
      '.OIIIIIIIIIIIIO.',
      '.OIIIDDDDDDIIIO.',
      '.OIDDDDDDDDDDIO.',
      '.OODDDDDDDDDDOO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#090a17', D: '#312e81', I: '#4f46e5', L: '#818cf8', W: '#e0e7ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ABYSS_CORE_ORE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOTTTTWTOO...',
      '..OTTVVTTWWTTO..',
      '..OTVVVTTTTEEO..',
      '.OTTVVVTTTTTTEO.',
      '.OTTTTVVTTWWTEO.',
      '.OTTWTVVTTTTTEO.',
      '.OTTWWVVTTTEEEO.',
      '..OTTTVVVTTTEO..',
      '..OTVVVVTTTEEO..',
      '...OTTTVVTEEO...',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#060c14', V: '#1e1b4b', E: '#0f766e', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ABYSS_CORE_BAR]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '...OTTTTWWWWOO..',
      '..OTTEEEETTTTOO.',
      '.OTEEEEEEEEEEEO.',
      '.OTEEVVVVVVEEEO.',
      '.OEVVVVVVVVVVEO.',
      '.OOVVVVVVVVVVOO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#060a14', V: '#1e1b4b', E: '#0d9488', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ABYSS_HELMET]: {
    rows: [
      '................',
      '..OO........OO..',
      '..OTO..OO..OTO..',
      '...OTOBBBBOTO...',
      '...OBBBTTBBBO...',
      '..OBBVVVVVVBBO..',
      '..OBVVWWWWVVBO..',
      '..OBVVTTTTVVBO..',
      '..OBBBBBBBBBBO..',
      '..OBBTVVVVTBBO..',
      '...OBBVVVVBBO...',
      '....OOBBBBOO....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ABYSS_CHESTPLATE]: {
    rows: [
      '................',
      '..OOO......OOO..',
      '.OBBTOOOOOOTBBO.',
      '.OBBVBBBBBBVBBO.',
      '.OBBVBTTTTBVBBO.',
      '..OBBBTWWTTBBO..',
      '..OOBBTTTTBBOO..',
      '....OBBBBBBO....',
      '....OBVTTVBO....',
      '....OBVVVVBO....',
      '....OBBBBBBO....',
      '....OBBTTBBO....',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ABYSS_LEGGINGS]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OBBTTTTBBO...',
      '...OBBBBBBBBO...',
      '...OBBVVVVBBO...',
      '...OBBVOOVBBO...',
      '...OBBTOOTBBO...',
      '...OBBBOOBBBO...',
      '...OBBBOOBBBO...',
      '...OBVVOOVVBO...',
      '...OBTTOOTTBO...',
      '...OBBBOOBBBO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_PICKAXE_ABYSS]: {
    rows: [
      '.....OOOOOOO....',
      '...OOTTTWWBBO...',
      '..OTTBBBBTTBOO..',
      '..OOBBOOVVBTBO..',
      '...OO..OVVBTTBO.',
      '......OOBBVVBOO.',
      '.....OOBBVOOTBO.',
      '....OOBBVO..OTO.',
      '...OOBBVO....OO.',
      '..OOBBVO........',
      '.OOBBVO.........',
      '.OBBVO..........',
      '.OTTO...........',
      '..OO............',
      '................',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SCYTHE_ABYSS]: {
    rows: [
      '....OOOOOOOO....',
      '..OOTTTTWWWWOO..',
      '.OTTTBBBBTTTTBO.',
      '.OTBBOOOOBBTTBO.',
      '.OO......OBBBO..',
      '........OOBBVO..',
      '.......OOBBVO...',
      '......OOBBVO....',
      '.....OOBBVO.....',
      '....OOBBVO......',
      '...OOBBVO.......',
      '..OOBBVO........',
      '.OOBBVO.........',
      '.OTTVO..........',
      '..OOO...........',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SEAL_ABYSS_SOVEREIGN]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOBBTTBBOO...',
      '..OBBVTTTTVBBO..',
      '..OBTTWWWWTTBO..',
      '.OBVTWVVVVWTBBO.',
      '.OBTTWVTTVWTTBO.',
      '.OBTTWVTTVWTTBO.',
      '.OBVTWVVVVWTBBO.',
      '..OBTTWWWWTTBO..',
      '..OBBVTTTTVBBO..',
      '...OOBBTTBBOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#060a14', V: '#1e1b4b', B: '#312e81', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TROPHY_ABYSS_SOVEREIGN]: {
    rows: [
      '................',
      '..OO........OO..',
      '..OTOOOOOOOOO...',
      '..OOTTTTTTTTOO..',
      '...OBBWWWWBBO...',
      '...OBBVVVVBBO...',
      '....OBBTTBBO....',
      '.....OBBBBO.....',
      '......OBBO......',
      '......OTTO......',
      '.....OBBBBO.....',
      '....OBBTTBBO....',
      '...OBBBBBBBBO...',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: { O: '#060a14', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GREATSWORD_ABYSS_REND]: {
    rows: [
      '.............OO.',
      '...........OOWTO',
      '..........OWWTBO',
      '.........OWWTBBO',
      '........OWWTBBVO',
      '.......OWWTBBVO.',
      '......OWWTBBVO..',
      '.....OWWTBBVO...',
      '..OO.OWTBBVO....',
      '..OTTOWBBVO.....',
      '...OOTTTVO......',
      '...OOBBTTTO.....',
      '..OOBBVOOTTO....',
      '.OOBBVO..OO.....',
      '.OTTVO..........',
      '..OOO...........',
    ],
    palette: { O: '#050811', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_ABYSS_VEIL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OBBTTBBO....',
      '...OBBVWWVBBO...',
      '..OBBVVTTVVBBO..',
      '..OBVVVVVVVVBO..',
      '.OBVVVTTTTVVVBO.',
      '.OBVVVVVVVVVVBO.',
      '.OBBVVTVVTVVBBO.',
      '..OBBVVVVVVBBO..',
      '..OBBVOOBVOBBO..',
      '...OOB..OO.OO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#060a14', V: '#1e1b4b', B: '#312e81', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_OBSIDIAN_CORE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOVVVVVVOO...',
      '..OVVBBBBBBVVO..',
      '..OVBTTTTTTBVO..',
      '.OVBTWWWWWWTVBO.',
      '.OVBTWVVVVWTBVO.',
      '.OVBTWVVVVWTBVO.',
      '.OVBTWWWWWWTVBO.',
      '..OVBTTTTTTBVO..',
      '..OVVBBBBBBVVO..',
      '...OOVVVVVVOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#06080f', V: '#2e1065', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EXPERT_ABYSS_HEART]: {
    rows: [
      '................',
      '...OOO....OOO...',
      '..OBBTO..OTBBO..',
      '.OBTTTTOOTTTTBO.',
      '.OBTTWWWWWWTTBO.',
      '.OBTWVVVVVVWTBO.',
      '.OBTWVTTTTVWTBO.',
      '..OBTWTTTTWTBO..',
      '...OBTWWWWBBO...',
      '....OBTTTTBO....',
      '.....OBTTBO.....',
      '......OBBO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#050811', V: '#1e1b4b', B: '#0f766e', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ABYSS_CRESCENT]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OTTWOO.....',
      '....OTTWTTWO....',
      '.....OVTTWWTO...',
      '......OVTTWWTO..',
      '......OVTTWWTO..',
      '.......OVTWWTO..',
      '.......OVTWWTO..',
      '......OVTTWWTO..',
      '......OVTTWWTO..',
      '.....OVTTWWTO...',
      '....OTTWTTWO....',
      '.....OTTWOO.....',
      '......OOOO......',
      '................',
    ],
    palette: { O: '#060a14', V: '#312e81', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ABYSS_REND_WAVE]: {
    rows: [
      '.....OOOOOO.....',
      '....OTTTTTWO....',
      '...OVVTTTWWTO...',
      '..OVVVTTTWWWTO..',
      '...OVVVTTWWWTO..',
      '....OVVTTTWWTO..',
      '.....OVTTTWWTO..',
      '.....OVTTTWWTO..',
      '.....OVTTTWWTO..',
      '....OVVTTTWWTO..',
      '...OVVVTTWWWTO..',
      '..OVVVTTTWWWTO..',
      '...OVVTTTWWTO...',
      '....OTTTTTWO....',
      '.....OOOOOO.....',
      '................',
    ],
    palette: { O: '#050811', V: '#1e1b4b', T: '#14b8a6', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ETHER_WISP_ORB]: {
    rows: [
      '................',
      '................',
      '.....OOOOOO.....',
      '...OOTTTTTTOO...',
      '..OTTTWWWWTTTO..',
      '..OTWWVVVVWWTO..',
      '.OTTWVWWWWVWTO..',
      '.OTTWVWWWWVWTO..',
      '..OTWWVVVVWWTO..',
      '..OTTTWWWWTTTO..',
      '...OOTTTTTTOO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#061217', V: '#0f766e', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ABYSS_CRAWLER]: {
    rows: [
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '..OOBBBBBBBBOO..',
      '.OBBVVVVVVVVBBO.',
      '.OBVWWVVVVWWVBO.',
      '.OBBBBBBBBBBBBO.',
      '.OOBBTTTTTTBBOO.',
      '..OBO.OBO.OBO...',
      '.OBO..OBO..OBO..',
      '.OO...OO...OO...',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#070a12', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ETHER_WISP]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOTTTTTTOO...',
      '..OTVVVVVVVVTO..',
      '..OVWVVVVVVWVO..',
      '..OVVVVVVVVVVO..',
      '..OTVVTTTTVVTO..',
      '...OVVVVVVVVO...',
      '....OVT..TVO....',
      '....OTT..TTO....',
      '.....OO..OO.....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#061217', V: '#0f766e', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_VOID_REAPER]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '...OBBVVVVBBO...',
      '..OBVWWVVWWVBO..',
      '..OBVVVVVVVVBO..',
      '.OTBBVTTTTVBBTO.',
      '.OTTBVVVVVVBTTTO',
      '..OOBVVVVVVBBOO.',
      '...OBVVVVVVBO...',
      '...OBVO..OVBO...',
      '....OO....OO....',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#060812', V: '#312e81', B: '#1e1b4b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ABYSSAL_COLOSSUS]: {
    rows: [
      '....OOOOOOOO....',
      '...OBBTTTTBBO...',
      '..OBBVVVVVVBBO..',
      '..OBVWWVVWWVBO..',
      '.OBBBBBBBBBBBBO.',
      '.OBBVBTTTTBVBBO.',
      '.OBBVBTWWBTBVBO.',
      '.OBBBBBBBBBBBBO.',
      '..OBBVVVVVVBBO..',
      '..OBBBO..OBBBO..',
      '..OBVVO..OVVBO..',
      '..OBBBO..OBBBO..',
      '..OOOOO..OOOOO..',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#05070e', V: '#1e1b4b', B: '#1e293b', T: '#2dd4bf', W: '#ccfbf1' },
  },
  // v4.4.0 — Biome Dungeon Tiles, Keys, 12 Relics, 6 Mini-Bosses & Projectiles
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SEAL_GATE]: {
    rows: [
      'OOOOOOOOOOOOOOOO',
      'OBBBBBGGGGGBBBBO',
      'OBDDDGYYYYGDDDBO',
      'OBDGGYWWWWYGGDBO',
      'OBDGYWGGGGWYGBBO',
      'OBDGYWGWWGWYGDBO',
      'OBDGYWGWWGWYGDBO',
      'OBDGYWGGGGWYGDBO',
      'OBDGGYWWWWYGGDBO',
      'OBDDDGYYYYGDDDBO',
      'OBBBBBGGGGGBBBBO',
      'OBDDDGBBBBGDDBBO',
      'OBDDDGBYYBGDDDBO',
      'OBDDDGBYYBGDDDBO',
      'OBBBBBGGGGGBBBBO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#13111c',
      B: '#3b3452',
      D: '#241e38',
      G: '#b45309',
      Y: '#f59e0b',
      W: '#fef08a',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_SEAL_GATE_OPEN]: {
    rows: [
      'OOOOO......OOOOO',
      'OBBGO......OGBBO',
      'OBDGO......OGDBO',
      'OBDYO......OYDBO',
      'OBDGO......OGDBO',
      'OBBGO......OGBBO',
      'OBDGO......OGDBO',
      'OBDYO......OYDBO',
      'OBDGO......OGDBO',
      'OBBGO......OGBBO',
      'OBDGO......OGDBO',
      'OBDYO......OYDBO',
      'OBDGO......OGDBO',
      'OBBGO......OGBBO',
      'OBBGO......OGBBO',
      'OOOOO......OOOOO',
    ],
    palette: { O: '#13111c', B: '#3b3452', D: '#241e38', G: '#b45309', Y: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.TILE_DUNGEON_MINIBOSS_ALTAR]: {
    rows: [
      '................',
      '.......OO.......',
      '......OWWO......',
      '.....OWPPWO.....',
      '.....OPWWPO.....',
      '......OPPO......',
      '....OOOOOOOO....',
      '...OGGGGGGGGO...',
      '..OGGYYYYYYGGO..',
      '..OBBBBBBBBBBO..',
      '...OBBPPPPBBO...',
      '...OBBWWWWBBO...',
      '..OBBBBBBBBBBO..',
      '.OBBDDDDDDDDBBO.',
      'OBBBBBBBBBBBBBBO',
      'OOOOOOOOOOOOOOOO',
    ],
    palette: {
      O: '#140f24',
      B: '#33294d',
      D: '#1f1833',
      G: '#d97706',
      Y: '#fde047',
      P: '#a855f7',
      W: '#f5d0fe',
    },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_KEY_FROST_DUNGEON]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OCCWWCCO....',
      '...OCW....WCO...',
      '...OCW.OO.WCO...',
      '....OCCWWCCO....',
      '......OCCO......',
      '......OCWO......',
      '......OCCOOO....',
      '......OCWWCO....',
      '......OCCOOO....',
      '......OCWCO.....',
      '......OCCO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#0f2942', C: '#38bdf8', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_KEY_TIDE_DUNGEON]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OTTWWTT0....'.replace('0', 'O'),
      '...OTW....WTO...',
      '...OTW.OO.WTO...',
      '....OTTWWTT0....'.replace('0', 'O'),
      '......OTTO......',
      '......OTWO......',
      '......OTTOOO....',
      '......OTWWTO....',
      '......OTTOOO....',
      '......OTWTO.....',
      '......OTTO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#0a2538', T: '#14b8a6', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_KEY_ASH_DUNGEON]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....ORRYYRRO....',
      '...ORY....YRO...',
      '...ORY.OO.YRO...',
      '....ORRYYRRO....',
      '......ORRO......',
      '......ORYO......',
      '......ORROOO....',
      '......ORYYRO....',
      '......ORROOO....',
      '......ORYRO.....',
      '......ORRO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#2d0d08', R: '#f97316', Y: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_KEY_VOID_VAULT]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OPPMMPPO....',
      '...OPM....MPO...',
      '...OPM.OO.MPO...',
      '....OPPMMPPO....',
      '......OPPO......',
      '......OPMO......',
      '......OPPOOO....',
      '......OPMMPO....',
      '......OPPOOO....',
      '......OPMPO.....',
      '......OPPO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#17072e', P: '#9333ea', M: '#e9d5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_KEY_SOLAR_TOMB]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OGGYYGGO....',
      '...OGY....YGO...',
      '...OGY.OO.YGO...',
      '....OGGYYGGO....',
      '......OGGO......',
      '......OGYO......',
      '......OGGOOO....',
      '......OGYYGO....',
      '......OGGOOO....',
      '......OGYGO.....',
      '......OGGO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#3b1008', G: '#eab308', Y: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_WHIP_BRIAR_VINE]: {
    rows: [
      '................',
      '......OOOOO.....',
      '....OOGGGLLO....',
      '...OGLO..OGLO...',
      '..OGLO....OGTO..',
      '..OGTO....OGLO..',
      '...OGLO..OGTO...',
      '....OGGGGGGO....',
      '.....OOOOOGLO...',
      '.........OGLO...',
      '....OOWWOGLO....',
      '...OWBBWOGO.....',
      '..OWBBOOO.......',
      '..OWBO..........',
      '...OO...........',
      '................',
    ],
    palette: { O: '#132615', G: '#16a34a', L: '#86efac', T: '#f43f5e', W: '#92400e', B: '#451a03' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_MOSS_HEART]: {
    rows: [
      '................',
      '................',
      '...OOO....OOO...',
      '..OGGGO..OGGGO..',
      '.OGLLGGOOGGLLGO.',
      '.OGLLGGGGGGLLGO.',
      '.OGGGEEGGEEGGGO.',
      '..OGGEEWWEEGG0..'.replace('0', 'O'),
      '..OGGEEEEEEGG0..'.replace('0', 'O'),
      '...OGGEEEEGGO...',
      '....OGGGGGGO....',
      '.....OGGGGO.....',
      '......OGGO......',
      '.......OO.......',
      '................',
      '................',
    ],
    palette: { O: '#122918', G: '#15803d', L: '#4ade80', E: '#10b981', W: '#d1fae5' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_LANCE_GLACIER_PIERCER]: {
    rows: [
      '.............OO.',
      '............OWWO',
      '...........OWCWO',
      '..........OWCCWO',
      '.........OWCCWO.',
      '........OWCCWO..',
      '.......OWCCWO...',
      '......OWCCWO....',
      '.....OOBBWO.....',
      '....OBBBBB0.....'.replace('0', 'O'),
      '....OBBOO.......',
      '...OBBO.........',
      '..OBBO..........',
      '.OBBO...........',
      '.OOO............',
      '................',
    ],
    palette: { O: '#0f2942', C: '#38bdf8', W: '#e0f2fe', B: '#1d4ed8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_FROST_MIRROR]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOBBWWBBOO...',
      '..OBBWWWWWWBBO..',
      '..OBWWCCCCWWBO..',
      '.OBWWCWWWWCWWBO.',
      '.OBWWCWCCWCWWBO.',
      '.OBWWCWWWWCWWBO.',
      '.OBWWCCCCCCWWBO.',
      '..OBWWCCCCWWBO..',
      '..OBBWWWWWWBBO..',
      '...OOBBWWBBOO...',
      '.....OOBBOO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#0f253c', B: '#0284c7', C: '#7dd3fc', W: '#f0f9ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_TOME_ABYSSAL_SURGE]: {
    rows: [
      '................',
      '...OOOOOOOOOO...',
      '..OBBTTTTTTBBO..',
      '..OBTWWWWWWBBO..',
      '..OBTWTTTTWBBO..',
      '..OBTWTWWTWBBO..',
      '..OBTWTWWTWBBO..',
      '..OBTWTTTTWBBO..',
      '..OBTWWWWWWBBO..',
      '..OBBTTTTTTBBO..',
      '..OBBBBBBBBBBO..',
      '..OWWWWWWWWWWO..',
      '..OBBBBBBBBBBO..',
      '...OOOOOOOOOO...',
      '................',
      '................',
    ],
    palette: { O: '#081e30', B: '#0369a1', T: '#14b8a6', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_PEARL_GILL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOTTTTTTOO...',
      '..OTTO....OTTO..',
      '..OTO......OTO..',
      '..OTO..OO..OTO..',
      '..OTTOOWWOOTTO..',
      '...OTOWPPWOTO...',
      '....OOWWWWO0....'.replace('0', 'O'),
      '....OTWWWWTO....',
      '.....OTWWTO.....',
      '......OTTO......',
      '.......OO.......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0b2538', T: '#0d9488', W: '#f8fafc', P: '#f9a8d4' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_HAMMER_FORGE_BREAKER]: {
    rows: [
      '................',
      '......OOOOOOOO..',
      '.....ODDRRRRDDO.',
      '....ODDRYYYYRDO.',
      '....ODDRYYYYRDO.',
      '....ODDRRRRRDDO.',
      '.....OOODDDDOO..',
      '.......OOBBO....',
      '......OBBBO.....',
      '.....OBBBO......',
      '....OBBBO.......',
      '...OBBBO........',
      '..OBBBO.........',
      '..OBBO..........',
      '...OO...........',
      '................',
    ],
    palette: { O: '#1f0c08', D: '#44403c', R: '#ea580c', Y: '#fde047', B: '#78350f' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_EMBER_ANVIL]: {
    rows: [
      '................',
      '................',
      '................',
      '.OOOOOOOOOOOOOO.',
      'ODDRRYYYYYYRRDDO',
      'ODDRRRRRRRRRRDDO',
      '..OODDDDDDDDOO..',
      '....OODDDDOO....',
      '.....ODDDDO.....',
      '....ODDRRDDO....',
      '...ODDRYYRDDO...',
      '..ODDDDDDDDDDO..',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c0b07', D: '#57534e', R: '#ea580c', Y: '#fde047' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOW_ASTRAL_WEAVER]: {
    rows: [
      '................',
      '......OOOO......',
      '....OOPMMPO.....',
      '...OPMW..MO.....',
      '..OPMW....MO....',
      '..OPM......MO...',
      '..OPM...WW.MO...',
      '..OPMW.WPPWMO...',
      '..OPM...WW.MO...',
      '..OPM......MO...',
      '..OPMW....MO....',
      '...OPMW..MO.....',
      '....OOPMMPO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#190830', P: '#9333ea', M: '#d8b4fe', W: '#f5d0fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_RIFT_COMPASS]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOPPMMPPOO...',
      '..OPMWWWWWWMPO..',
      '..OMW..OO..WMO..',
      '.OMW..OYYO..WMO.',
      '.OMW.OYPPYO.WMO.',
      '.OMW.OYWWYO.WMO.',
      '.OMW.OYPPYO.WMO.',
      '.OMW..OYYO..WMO.',
      '..OMW..OO..WMO..',
      '..OPMWWWWWWMPO..',
      '...OOPPMMPPOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ],
    palette: { O: '#17072e', P: '#7e22ce', M: '#c084fc', Y: '#fde047', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_GLAIVE_SUN_PHALANX]: {
    rows: [
      '............OOO.',
      '...........OYYYO',
      '..........OYGGYO',
      '.........OYGRGYO',
      '........OYGGRYO.',
      '.......OYYGGYO..',
      '......OOGGYOO...',
      '.....OGGGO......',
      '....OGGGO.......',
      '...OGGGO........',
      '..OGGGO.........',
      '.OGGGO..........',
      '.OGGO...........',
      '..OO............',
      '................',
      '................',
    ],
    palette: { O: '#3b0e08', G: '#eab308', R: '#dc2626', Y: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_SCARAB_CREST]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OGYYGO.....',
      '...OOGGYYGGOO...',
      '..OGRRGGGGGRGO..',
      '.OGGRGYYYYGRGGO.',
      '.OGGRGYWWYGRGGO.',
      '.OGGRGYYYYGRGGO.',
      '.OGRRGGGGGGGRGO.',
      '..OGRGYYYYGRGO..',
      '..OGGGYYYYGGGO..',
      '...OOGGYYGGOO...',
      '.....OGGGGO.....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#380f07', G: '#eab308', R: '#dc2626', Y: '#fef08a', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_ROOT_GOLEM]: {
    rows: [
      '....OOOOOOOO....',
      '...OGGLLLLGGO...',
      '..OGBWWWWWWBGO..',
      '..OBBWWGGWWBBO..',
      '.OBBBBBBBBBBBBO.',
      '.OBBGBLLLLBGBBO.',
      '.OBBGBLWWBLGBBO.',
      '.OBBBBBBBBBBBBO.',
      '..OBBGGGGGGGBO..',
      '..OBBBO..OBBBO..',
      '..OGGGO..OGGGO..',
      '..OBBBO..OBBBO..',
      '..OOOOO..OOOOO..',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#132010', B: '#5c4028', G: '#15803d', L: '#4ade80', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_FROST_KNIGHT]: {
    rows: [
      '.....OOOOOO.....',
      '....OCCWWCCO....',
      '...OCBWWWWBCO...',
      '...OBBCCCCBBO...',
      '..OBBBWWWWBBBO..',
      '..OBBCWWWWCBBO..',
      '..OBBCCCCCCBBO..',
      '...OBBBBBBBBO...',
      '...OBBCWWCBBO...',
      '...OBBO..OBBO...',
      '...OCCO..OCCO...',
      '...OBBO..OBBO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0f2138', B: '#1d4ed8', C: '#38bdf8', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_TIDE_WARDEN]: {
    rows: [
      '.....OOOOOO.....',
      '....OTTWWTT0....'.replace('0', 'O'),
      '...OTBWWWWBTO...',
      '...OBBTTTTBBO...',
      '..OBBTWWWWBTBO..',
      '..OBBTTTTTTBBO..',
      '..OTBTTWWTTBTO..',
      '...OTBBBBBBTO...',
      '...OTTBWWBTTO...',
      '....OTO..OTO....',
      '...OTTO..OTTO...',
      '....OO....OO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#082032', B: '#0369a1', T: '#14b8a6', W: '#ccfbf1' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_EMBER_SMITH]: {
    rows: [
      '....OOOOOOOO....',
      '...ODDRRRRDDO...',
      '..ODDYYYYYYDDO..',
      '..ODDYWDDWYDDO..',
      '.ODDDDDDDDDDDDO.',
      '.ODDRRYYYYRRDDO.',
      '.ODDRRYWWYRRDDO.',
      '.ODDDDDDDDDDDDO.',
      '..ODDRRRRRRDDO..',
      '..ODDD0..0DDDO..'.replace(/0/g, 'O'),
      '..ORRRO..ORRRO..',
      '..ODDD0..0DDDO..'.replace(/0/g, 'O'),
      '..OOOOO..OOOOO..',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c0b07', D: '#44403c', R: '#ea580c', Y: '#fde047', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_VOID_WARDEN]: {
    rows: [
      '.....OOOOOO.....',
      '....OPPMMPPO....',
      '...OPVWWWWVPO...',
      '...OVVPPPPVV0...'.replace('0', 'O'),
      '..OVVPMWWMPVVO..',
      '..OVVPPWWPPVVO..',
      '..OPVPPPPPPVPO..',
      '...OPVVVVVVPO...',
      '...OPVPMMPVPO...',
      '....OVO..OVO....',
      '...OPVO..OVPO...',
      '....OO....OO....',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', V: '#3b0764', P: '#9333ea', M: '#d8b4fe', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MINIBOSS_SOLAR_COMMANDER]: {
    rows: [
      '.....OOOOOO.....',
      '....OGGYYGGO....',
      '...OGRWWWWGRO...',
      '...ORRGYYGRRO...',
      '..ORRGYYYYGRRO..',
      '..ORGGYWWYGGRO..',
      '..ORGGGGGGGGRO..',
      '...ORRRRRRRRO...',
      '...ORRGYYGRRO...',
      '...ORRO..ORRO...',
      '...OGGO..OGGO...',
      '...ORRO..ORRO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2d0a06', R: '#b91c1c', G: '#eab308', Y: '#fef08a', W: '#ffffff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_TIDAL_SURGE_WAVE]: {
    rows: [
      '................',
      '................',
      '......OOOO......',
      '....OOTTTTOO....',
      '...OTWWTTTTTO...',
      '..OTWTTWWTTTTO..',
      '..OTWTTTTWTTTO..',
      '..OTWWTTTWWTT0..'.replace('0', 'O'),
      '...OTTTTTTTTO...',
      '....OOTTTTOO....',
      '......OOOO......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#082032', T: '#06b6d4', W: '#ecfeff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ASTRAL_HOMING_ARROW]: {
    rows: [
      '................',
      '................',
      '................',
      '.........OOO....',
      '........OPWWO...',
      '..OOOOOOPPWWWO..',
      '.OMMPPPPPWWWWWO.',
      '..OOOOOOPPWWWO..',
      '........OPWWO...',
      '.........OOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#17072e', P: '#9333ea', M: '#c084fc', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_SOLAR_PHALANX_SPARK]: {
    rows: [
      '................',
      '................',
      '.......OO.......',
      '......OYYO......',
      '.....OYWWYO.....',
      '...OOYWWWWYOO...',
      '..OGGYWWWWYGGO..',
      '..OGGYWWWWYGGO..',
      '...OOYWWWWYOO...',
      '.....OYWWYO.....',
      '......OYYO......',
      '.......OO.......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#3b0e08', G: '#f97316', Y: '#facc15', W: '#fef9c3' },
  },
  // =========================================================================
  // v4.5.0 — 8 Signature Drops, 7 Biome Potions, 14 Biome Enemies & 7 Projectiles
  // =========================================================================
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_BRIAR_BUCKLER]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOGGGGGGOO...',
      '..OGGLLLLLLGGO..',
      '..OGLWBBBBWLGO..',
      '.OGLWBYYYYBWLGO.',
      '.OGLWBYWWYBWLGO.',
      '.OGLWBYWWYBWLGO.',
      '.OGLWBYYYYBWLGO.',
      '..OGLWBBBBWLGO..',
      '..OGGLLLLLLGGO..',
      '...OOGGGGGGOO...',
      '....OOGGGGOO....',
      '......OOOO......',
      '................',
      '................',
    ],
    palette: { O: '#132414', G: '#15803d', L: '#4ade80', W: '#78350f', B: '#92400e', Y: '#a3e635' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_BOW_CRYSTAL_RAIL]: {
    rows: [
      '................',
      '........OOOO....',
      '......OOCCCCO...',
      '.....OCCWWCCO...',
      '....OCCO..OSSO..',
      '...OCCO....OSO..',
      '..OCCO..OOOOSO..',
      '..OCWOOOWWWCSO..',
      '..OCWOOOWWWCSO..',
      '..OCCO..OOOOSO..',
      '...OCCO....OSO..',
      '....OCCO..OSSO..',
      '.....OCCWWCCO...',
      '......OOCCCCO...',
      '........OOOO....',
      '................',
    ],
    palette: { O: '#0a1f33', C: '#0284c7', W: '#bae6fd', S: '#94a3b8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_CORAL_SHELL]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OOPPPPPPOO...',
      '..OPPRRRRRRPPO..',
      '..OPRWWCCWWRPO..',
      '.OPRWCCCCCCWRPO.',
      '.OPRWCWWWWCWRPO.',
      '.OPRWCCCCCCWRPO.',
      '..OPRWWWWWWPRO..',
      '..OPPRRRRRRPPO..',
      '...OOPPPPPPOO...',
      '....OORRRROO....',
      '......OOOO......',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2d0c18', P: '#e11d48', R: '#fb7185', C: '#22d3ee', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_STAFF_FROST_BEAM]: {
    rows: [
      '..........OOOO..',
      '.........OCCWWO.',
      '........OCWWWWCO',
      '........OCWCCWCO',
      '.........OCCWCO.',
      '........OOBBOO..',
      '.......OOBBO....',
      '......OOBBO.....',
      '.....OOBBO......',
      '....OOBBO.......',
      '...OOBBO........',
      '..OOBBO.........',
      '.OOBBO..........',
      '.OBBO...........',
      '..OO............',
      '................',
    ],
    palette: { O: '#091a2e', C: '#38bdf8', W: '#f0f9ff', B: '#1d4ed8' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_ACC_MAGMA_SPLIT_CORE]: {
    rows: [
      '................',
      '.....OOOOOO.....',
      '...OORRRRRROO...',
      '..ORRFFFFFFRRO..',
      '..ORFYYYYYYFRO..',
      '.ORFYWWWWWWYFRO.',
      '.ORFYWWOOOWYFRO.',
      '.ORFYWOOOOOYFRO.',
      '.ORFYWWOOOWYFRO.',
      '..ORFYYYYYYFRO..',
      '..ORRFFFFFFRRO..',
      '...OORRRRRROO...',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#260805', R: '#b91c1c', F: '#f97316', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_DAGGER_ASH_BLINK]: {
    rows: [
      '................',
      '............OOO.',
      '...........OWWO.',
      '..........OWFFO.',
      '.........OWFFO..',
      '........OWFFO...',
      '.......OWFFO....',
      '......OWFFO.....',
      '....OOODDO......',
      '...ODDYDDO......',
      '....OODDO.......',
      '...ODDO.........',
      '..ODDO..........',
      '..OOO...........',
      '................',
      '................',
    ],
    palette: { O: '#1c0b09', W: '#fef3c7', F: '#f97316', D: '#57534e', Y: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_RIFLE_ASTRAL_PRISM]: {
    rows: [
      '................',
      '................',
      '................',
      '........OOOOOO..',
      '.......OPPPWWPO.',
      '.OOOOOOPPMMWWPO.',
      'OVVVVPPPMMMMMPO.',
      'OVVWWPPPPPPPPPO.',
      'OVVVVOOOOOOOOO..',
      '.OOOVO..OO......',
      '..OOVO..........',
      '..OOO...........',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', V: '#3b0764', P: '#9333ea', M: '#c084fc', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_SPEAR_PHALANX_BASTION]: {
    rows: [
      '...........OOOO.',
      '..........OYYWWO',
      '.........OYYWWYO',
      '........ORRYWYO.',
      '.......ORRRYYO..',
      '......OOGGGGO...',
      '.....OOGYYGO....',
      '.....OOGGGO.....',
      '....OORRO.......',
      '...OORRO........',
      '..OORRO.........',
      '.OORRO..........',
      '.ORRO...........',
      '..OO............',
      '................',
      '................',
    ],
    palette: { O: '#2a0b06', R: '#b91c1c', G: '#d97706', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_FOREST_SAP]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OGGO......',
      '.....OGLLGO.....',
      '....OGGGGGGO....',
      '...OGGLLLLGGO...',
      '...OGGGGGGGGO...',
      '...OGGLLGGGGO...',
      '...OGGGGGGGGO...',
      '....OGGGGGGO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0f2414', C: '#a16207', G: '#16a34a', L: '#86efac' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_FROST_WARMTH]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OBBO......',
      '.....OBFFBO.....',
      '....OBFFFFBO....',
      '...OBFFYYFFBO...',
      '...OBFYYYYFBO...',
      '...OBFFYYFFBO...',
      '...OBBFFFFBBO...',
      '....OBBBBBBO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c1c2e', C: '#a16207', B: '#38bdf8', F: '#f97316', Y: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_TIDE_SWIFT]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OBBO......',
      '.....OBWWBO.....',
      '....OBBBBBBO....',
      '...OBBWWWWBBO...',
      '...OBBBBBBBBO...',
      '...OBBWWBBBBO...',
      '...OBBBBBBBBO...',
      '....OBBBBBBO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#06202e', C: '#a16207', B: '#06b6d4', W: '#a5f3fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_VOLCANIC_WARD]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......ORRO......',
      '.....ORFFRO.....',
      '....ORRRRRRO....',
      '...ORRFFFFRRO...',
      '...ORFFYYFFRO...',
      '...ORRRRRRRRO...',
      '...ORRRRRRRRO...',
      '....ORRRRRRO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#260906', C: '#a16207', R: '#dc2626', F: '#f97316', Y: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_ASTRAL_FEATHER]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OPPO......',
      '.....OPWWPO.....',
      '....OPPPPPPO....',
      '...OPPWWWWPPO...',
      '...OPPPPPPPPO...',
      '...OPPWWPPPPO...',
      '...OPPPPPPPPO...',
      '....OPPPPPPO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#15072c', C: '#a16207', P: '#9333ea', W: '#e9d5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_SOLAR_FURY]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OYYO......',
      '.....OYWWYO.....',
      '....OYYYYYYO....',
      '...OYYWWWWYYO...',
      '...OYYGGGGYYO...',
      '...OYYYYYYYYO...',
      '...OYYYYYYYYO...',
      '....OYYYYYYO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2c1104', C: '#a16207', Y: '#facc15', G: '#f97316', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ITEM_POTION_ABYSS_SIGHT]: {
    rows: [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......OOOO......',
      '......OVVO......',
      '.....OVMMVO.....',
      '....OVVVVVVO....',
      '...OVVMMMMVVO...',
      '...OVMCCCCMVO...',
      '...OVVVVVVVVO...',
      '...OVVVVVVVVO...',
      '....OVVVVVVO....',
      '.....OOOOOO.....',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c081f', C: '#2dd4bf', V: '#4c1d95', M: '#e879f9' },
  },
  // 14 New Biome Enemies (16x16 Codex/Fallback Icons; in-world uses sculpted 4-frame renderer)
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_BRIAR_SHIELDBEARER]: {
    rows: [
      '.....OOOOOO.....',
      '....OGGGGGGO....',
      '...OGGWWWWGGO...',
      '..OOGGGGGGGGO...',
      '.OLLOOGGGGGGO...',
      '.OLLLOGGLLGGO...',
      '.OLLLOGGGGGGO...',
      '.OLLOOGGGGGGO...',
      '..OO.OGGOOGGO...',
      '.....OGGOOGGO...',
      '.....OOOO.OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#132414', G: '#166534', L: '#4ade80', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CANOPY_STALKER]: {
    rows: [
      '................',
      '....OO....OO....',
      '...OGGO..OGGO...',
      '..OGGGGGGGGGGO..',
      '.OGGWWGGGGWWGGO.',
      '.OGGGGGGGGGGGGO.',
      '..OOGGGGGGGGOO..',
      '.OGOOOGGGGOOOGO.',
      'OGGO..OOOO..OGGO',
      '.OO..........OO.',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#112214', G: '#15803d', W: '#a3e635' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_GRANITE_BULWARK]: {
    rows: [
      '....OOOOOOOO....',
      '...OSSSSSSSSO...',
      '..OSSYSSSSYSSO..',
      '.OOSSSSSSSSSSO..',
      'OLLOSSSSSSSSSO..',
      'OLLLOSSSSSSSSO..',
      'OLLLOSSSSSSSSO..',
      '.OOO.OSSO.OSSO..',
      '.....OSSO.OSSO..',
      '.....OOOO.OOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c1917', S: '#78716c', L: '#d6d3d1', Y: '#fbbf24' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CRYSTAL_LANCER]: {
    rows: [
      '......OOOO......',
      '.....OCCCCO.....',
      '....OCWWWWCO....',
      '....OCCCCCCOO...',
      '...OCCCCCCCWWO..',
      '...OCCCCCCCCO...',
      '....OCCCCCCCO...',
      '....OCCO.OCCO...',
      '....OCCO.OCCO...',
      '....OOOO.OOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0a1f33', C: '#0284c7', W: '#bae6fd' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_CORAL_CRAB_GUARD]: {
    rows: [
      '................',
      '...OO......OO...',
      '..ORROOOOOORRO..',
      '.ORRRRRRRRRRRRO.',
      '.ORRWWCCCCWWRRO.',
      '.ORRRRRRRRRRRRO.',
      '..OORRRRRRRROO..',
      '.ORRO.OOOO.ORRO.',
      '.OOO........OOO.',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2d0c18', R: '#e11d48', C: '#22d3ee', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ABYSSAL_JELLY]: {
    rows: [
      '.....OOOOOO.....',
      '...OOCCCCCCOO...',
      '..OCCWWWWWWCCO..',
      '..OCWCCCCCCWCO..',
      '..OCCCCCCCCCCO..',
      '...OOOOOOOOOO...',
      '...OC.OCCO.CO...',
      '...OC.OCCO.CO...',
      '....O..OO..O....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#06202e', C: '#06b6d4', W: '#a5f3fc' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_FROST_SNIPER]: {
    rows: [
      '.....OOOOOO.....',
      '....OBBBBBBO....',
      '...OBBWWWWBBO...',
      '...OBBBBBBBBOO..',
      '..OBBBBBBBBWWO..',
      '..OBBBBBBBBBBO..',
      '...OBBBBBBBBO...',
      '...OBBO..OBBO...',
      '...OBBO..OBBO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c1e38', B: '#0284c7', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ICICLE_AMBUSHER]: {
    rows: [
      '................',
      '.OO..........OO.',
      'OBBO..OOOO..OBBO',
      'OBBBOOBBBBOOBBBO',
      '.OBBBBWBBWBBBBO.',
      '..OOBBBBBBBBOO..',
      '....OOBBBBOO....',
      '.....OOWWOO.....',
      '......OOOO......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c1e38', B: '#38bdf8', W: '#f0f9ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_MAGMA_SPLITTER]: {
    rows: [
      '................',
      '....OOOOOOOO....',
      '..OORRRRRRRROO..',
      '.ORRFFFFFFFFRRO.',
      '.ORFWYFFFFYWFRO.',
      '.ORFFFFOOFFFFRO.',
      '.ORRFFFOOFFFRRO.',
      '..OORRRRRRRROO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#260906', R: '#b91c1c', F: '#f97316', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ASH_ASSASSIN]: {
    rows: [
      '.....OOOOOO.....',
      '....ODDDDDDO....',
      '...ODDFWWFDDO...',
      '...ODDDDDDDDO...',
      '..ODDDFFFFDDDO..',
      '..ODDDDDDDDDDO..',
      '...ODDDDDDDDO...',
      '...ODDO..ODDO...',
      '...ODDO..ODDO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#1c0b09', D: '#44403c', F: '#f97316', W: '#fef08a' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_VOID_PRISM_SNIPER]: {
    rows: [
      '.....OOOOOO.....',
      '....OPPPPPPO....',
      '...OPPWWWWPPO...',
      '...OPPPPPPPPOO..',
      '..OPPPPPPPPWWO..',
      '..OPPPPPPPPPPO..',
      '...OPPPPPPPPO...',
      '...OPPO..OPPO...',
      '...OPPO..OPPO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#15072c', P: '#9333ea', W: '#f5d0fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_RIFT_FLANKER]: {
    rows: [
      '.....OOOOOO.....',
      '....OVVVVVVO....',
      '...OVVPWWPVVO...',
      '...OVVVVVVVVO...',
      '..OVVVPPPPVVVO..',
      '..OVVVVVVVVVVO..',
      '...OVVVVVVVVO...',
      '...OVVO..OVVO...',
      '...OVVO..OVVO...',
      '...OOOO..OOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#120624', V: '#4c1d95', P: '#c084fc', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_PHALANX_SHIELD_GUARD]: {
    rows: [
      '.....OOOOOO.....',
      '....ORRRRRRO....',
      '...ORRWWWWGGO...',
      '..OORRRRRRRRO...',
      '.OYYOORRRRRRO...',
      '.OYYYORRYRRRO...',
      '.OYYYORRRRRRO...',
      '.OYYOORRRRRRO...',
      '..OO.ORROORRO...',
      '.....ORROORRO...',
      '.....OOOO.OOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#2a0b06', R: '#b91c1c', G: '#eab308', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.ENEMY_ABYSS_ETHER_BOMBER]: {
    rows: [
      '....OOOOOOOO....',
      '..OOVVVVVVVVOO..',
      '.OVVMMMMMMMMVVO.',
      '.OVMWWCCCCWWMVO.',
      '.OVMMCCCCCCMMVO.',
      '.OVVMMMMMMMMVVO.',
      '..OOVVVVVVVVOO..',
      '....OOOOOOOO....',
      '.....OV..VO.....',
      '......O..O......',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c081f', V: '#4c1d95', M: '#c026d3', C: '#2dd4bf', W: '#f5d0fe' },
  },
  // 7 New Projectiles
  [PROCEDURAL_TEXTURE_KEYS.PROJ_CRYSTAL_RAIL_ARROW]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........OOO....',
      '..OOOOOOCCWWO...',
      '.OCCCCCCWWWWWO..',
      '..OOOOOOCCWWO...',
      '.........OOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0a1f33', C: '#38bdf8', W: '#f0f9ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_FROST_BEAM_BOLT]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '....OOOOOOOO....',
      '..OOBBWWWWBBOO..',
      '.OBBWWWWWWWWBBO.',
      '..OOBBWWWWBBOO..',
      '....OOOOOOOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c1e38', B: '#38bdf8', W: '#f0f9ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_ASTRAL_PRISM_SHOT]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '...OOOOOOOOOO...',
      '.OOPPWWWWWWPPOO.',
      'OPPWWWWWWWWWWPPO',
      '.OOPPWWWWWWPPOO.',
      '...OOOOOOOOOO...',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#15072c', P: '#c084fc', W: '#faf5ff' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_MAGMA_SPLIT_SPARK]: {
    rows: [
      '................',
      '................',
      '................',
      '.......OO.......',
      '.....OOFFOO.....',
      '....OFFYYFFO....',
      '...OFFYWWYFFO...',
      '...OFFYWWYFFO...',
      '....OFFYYFFO....',
      '.....OOFFOO.....',
      '.......OO.......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#260805', F: '#f97316', Y: '#facc15', W: '#fef9c3' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_CRYSTAL_LANCER_BEAM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '..OOOOOOOOOOOO..',
      '.OCCWWWWWWWWCCO.',
      'OCCWWWWWWWWWWCCO',
      '.OCCWWWWWWWWCCO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0a1f33', C: '#0ea5e9', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_FROST_SNIPER_ARROW]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.........OOO....',
      '.OOOOOOOBBWWO...',
      'OBBBBBBBWWWWWO..',
      '.OOOOOOOBBWWO...',
      '.........OOO....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#0c1e38', B: '#0284c7', W: '#e0f2fe' },
  },
  [PROCEDURAL_TEXTURE_KEYS.PROJ_VOID_PRISM_BEAM]: {
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '..OOOOOOOOOOOO..',
      '.OPPWWWWWWWWPPO.',
      'OPPWWWWWWWWWWPPO',
      '.OPPWWWWWWWWPPO.',
      '..OOOOOOOOOOOO..',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: { O: '#15072c', P: '#a855f7', W: '#f5d0fe' },
  },
});

const ICON_DATA_URL_CACHE = new Map<string, string>();
const TILE_OVERRIDE_CANVAS_MAP = new Map<string, HTMLCanvasElement>();
// Phaser.Textures.FilterMode.NEAREST === 1 (kept numeric so ProceduralAtlas stays type-only for Phaser imports in Node tests)
const FILTER_MODE_NEAREST = 1 as Phaser.Textures.FilterMode;

/**
 * v5.1.1: Registers a rasterized 16x16 PNG override canvas for a tile/wall texture key.
 * Updates both the tile atlas override map and React UI icon data-URL cache in lockstep.
 */
export function registerProceduralTileOverride(
  key: string,
  canvas: HTMLCanvasElement,
  dataUrl?: string | null
): void {
  TILE_OVERRIDE_CANVAS_MAP.set(key, canvas);
  if (typeof dataUrl === 'string' && dataUrl.length > 0) {
    ICON_DATA_URL_CACHE.set(key, dataUrl);
  } else {
    ICON_DATA_URL_CACHE.delete(key);
  }
}

export function getProceduralTileOverrideCanvas(key: string): HTMLCanvasElement | undefined {
  return TILE_OVERRIDE_CANVAS_MAP.get(key);
}

export function clearProceduralTileOverrides(): void {
  for (const key of TILE_OVERRIDE_CANVAS_MAP.keys()) {
    ICON_DATA_URL_CACHE.delete(key);
  }
  TILE_OVERRIDE_CANVAS_MAP.clear();
}

/**
 * v5.1.2: Paints a volumetric partial-height liquid top frame (levels 1..8) directly from
 * a loaded `tile_water` or `tile_lava` PNG override canvas while preserving foam/crust shimmer.
 */
function paintPartialLiquidFromOverride(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
  overrideCanvas: HTMLCanvasElement,
  kind: 'water' | 'lava',
  level: number
): void {
  const clamped = Math.max(1, Math.min(8, Math.floor(level)));
  const fillH = clamped * 2;
  const topY = offsetY + (16 - fillH);

  ctx.clearRect(offsetX, offsetY, 16, 16);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    overrideCanvas,
    0,
    Math.max(0, overrideCanvas.height - Math.round((overrideCanvas.height * fillH) / 16)),
    overrideCanvas.width,
    Math.max(1, Math.round((overrideCanvas.height * fillH) / 16)),
    offsetX,
    topY,
    16,
    fillH
  );

  // Preserve crisp surface meniscus crest so shallow liquid levels remain instantly legible
  if (kind === 'water') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.fillRect(offsetX, topY, 16, 1);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
    ctx.fillRect(offsetX + 1, topY, 4, 1);
    ctx.fillRect(offsetX + 8, topY, 3, 1);
    ctx.fillRect(offsetX + 13, topY, 2, 1);
  } else {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.fillRect(offsetX, topY, 16, 1);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.96)';
    ctx.fillRect(offsetX + 2, topY, 3, 1);
    ctx.fillRect(offsetX + 8, topY, 4, 1);
  }
}

/**
 * v5.1.1 + v5.1.2: Patches already-built WORLD_TILE_ATLAS frames in-place with crisp 16x16 PNG overrides
 * (`imageSmoothingEnabled = false` + `FilterMode.NEAREST`) before ChunkPool draws chunks.
 * Also refreshes partial liquid surface frames (`tile_water_top_1..8`, `tile_lava_top_1..8`) when liquid PNGs are overridden.
 */
export function patchWorldTileAtlasFrames(
  scene: Phaser.Scene,
  overrides: ReadonlyMap<string, HTMLCanvasElement>
): number {
  const atlasKey = PROCEDURAL_TEXTURE_KEYS.WORLD_TILE_ATLAS;
  if (!scene.textures.exists(atlasKey) || overrides.size === 0) {
    return 0;
  }
  const tex = scene.textures.get(atlasKey) as Phaser.Textures.CanvasTexture;
  if (!tex || typeof tex.getContext !== 'function') {
    return 0;
  }
  const ctx = tex.getContext();
  if (!ctx) {
    return 0;
  }
  ctx.imageSmoothingEnabled = false;
  let patched = 0;

  for (const [frameKey, overrideCanvas] of overrides.entries()) {
    const frame = tex.get(frameKey);
    if (!frame || frame.name !== frameKey) {
      continue;
    }
    ctx.clearRect(frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight);
    ctx.drawImage(
      overrideCanvas,
      0,
      0,
      overrideCanvas.width,
      overrideCanvas.height,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight
    );
    patched += 1;

    if (
      frameKey === PROCEDURAL_TEXTURE_KEYS.TILE_WATER ||
      frameKey === PROCEDURAL_TEXTURE_KEYS.TILE_LAVA
    ) {
      const kind = frameKey === PROCEDURAL_TEXTURE_KEYS.TILE_WATER ? 'water' : 'lava';
      for (let lvl = 1; lvl <= 8; lvl += 1) {
        const topFrameKey = kind === 'water' ? `tile_water_top_${lvl}` : `tile_lava_top_${lvl}`;
        const topFrame = tex.get(topFrameKey);
        if (topFrame && topFrame.name === topFrameKey) {
          paintPartialLiquidFromOverride(
            ctx,
            topFrame.cutX,
            topFrame.cutY,
            overrideCanvas,
            kind,
            lvl
          );
          patched += 1;
        }
      }
    }
  }

  if (patched > 0) {
    tex.refresh();
  }
  tex.setFilter(FILTER_MODE_NEAREST);
  return patched;
}

function getBossPortraitDrawer(key: string): ((ctx: CanvasRenderingContext2D) => void) | null {
  switch (key) {
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ANCIENT_ROOT_GUARDIAN:
      return drawAncientRootGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_FIRE_GUARDIAN:
      return drawFireGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_WATER_GUARDIAN:
      return drawWaterGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_EARTH_GUARDIAN:
      return drawEarthGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_AIR_GUARDIAN:
      return drawAirGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_LORD_OF_ANCIENT_BALANCE:
      return drawLordOfAncientBalance48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_FIRE_GUARDIAN:
      return drawEchoFireGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_WATER_GUARDIAN:
      return drawEchoWaterGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_EARTH_GUARDIAN:
      return drawEchoEarthGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_AIR_GUARDIAN:
      return drawEchoAirGuardian48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_FROST_LORD:
      return drawFrostLord48;
    case PROCEDURAL_TEXTURE_KEYS.BOSS_STORM_TITAN:
      return drawStormTitan48;
    default:
      return null;
  }
}

/**
 * Lazily renders any 16x16 procedural icon/tile spec (or 48x48 boss portrait) to a cached PNG data URL for crisp pixelated React UI rendering.
 */
export function getProceduralIconDataUrl(key: string): string | null {
  const cached = ICON_DATA_URL_CACHE.get(key);
  if (cached !== undefined) {
    return cached;
  }

  if (typeof document === 'undefined') {
    return null;
  }

  // v3.0.2: Single-source 28x44 sculptural NPC portrait matching in-world NPCPool sprites 1:1
  if (isSculptedNpcSpriteKey(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = NPC_SPRITE_WIDTH;
    canvas.height = NPC_SPRITE_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, NPC_SPRITE_WIDTH, NPC_SPRITE_HEIGHT);
    renderNpcPoseToCanvas(ctx, key, 'idle_0');
    const dataUrl = canvas.toDataURL('image/png');
    ICON_DATA_URL_CACHE.set(key, dataUrl);
    return dataUrl;
  }

  // v3.1.0: Single-source sculpted pixel portraits for all 24 enemies, 6 animals & 12 bosses
  const creatureIconUrl = getCreatureIconDataUrl(key);
  if (creatureIconUrl) {
    ICON_DATA_URL_CACHE.set(key, creatureIconUrl);
    return creatureIconUrl;
  }

  // v5.1.1: Prefer registered PNG tile/wall override canvas so UI icons match world tiles 1:1
  const overrideCanvas = TILE_OVERRIDE_CANVAS_MAP.get(key);
  if (overrideCanvas) {
    try {
      const dataUrl = overrideCanvas.toDataURL('image/png');
      ICON_DATA_URL_CACHE.set(key, dataUrl);
      return dataUrl;
    } catch {
      ICON_DATA_URL_CACHE.delete(key);
    }
  }

  const spec = TILE_SPEC_MAP[key];
  if (spec) {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 16, 16);
    paintPixelGrid(ctx, spec.rows, spec.palette);

    const dataUrl = canvas.toDataURL('image/png');
    ICON_DATA_URL_CACHE.set(key, dataUrl);
    return dataUrl;
  }

  const bossDrawer = getBossPortraitDrawer(key);
  if (bossDrawer) {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 48, 48);
    bossDrawer(ctx);
    const dataUrl = canvas.toDataURL('image/png');
    ICON_DATA_URL_CACHE.set(key, dataUrl);
    return dataUrl;
  }

  return null;
}

function createCanvasTexture(
  scene: Phaser.Scene,
  key: ProceduralTextureKey,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): boolean {
  if (scene.textures.exists(key)) {
    return true;
  }

  const canvasTexture = scene.textures.createCanvas(key, width, height);
  if (!canvasTexture) {
    return false;
  }

  const ctx = canvasTexture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  draw(ctx, width, height);
  canvasTexture.refresh();
  canvasTexture.setFilter(FILTER_MODE_NEAREST);
  return true;
}

function paintPartialLiquidTile(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  offsetY: number,
  kind: 'water' | 'lava',
  level: number
): void {
  const clamped = Math.max(1, Math.min(8, Math.floor(level)));
  const fillH = clamped * 2;
  const topY = offsetY + (16 - fillH);
  const endY = offsetY + 16;

  if (kind === 'water') {
    // Deep translucent-feel water gradient bands from surface down to floor
    for (let y = topY; y < endY; y += 1) {
      const depth = y - topY;
      ctx.fillStyle = depth <= 2 ? '#0ea5e9' : depth <= 7 ? '#0284c7' : '#0369a1';
      ctx.fillRect(offsetX, y, 16, 1);
    }
    // Subtle shimmer ripples inside body
    if (fillH >= 4) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(offsetX + 2, topY + 2, 4, 1);
      ctx.fillRect(offsetX + 10, topY + 3, 4, 1);
    }
    if (fillH >= 8) {
      ctx.fillStyle = '#075985';
      ctx.fillRect(offsetX + 1, topY + 6, 5, 1);
      ctx.fillRect(offsetX + 9, topY + 7, 5, 1);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(offsetX + 5, topY + 5, 3, 1);
    }
    if (fillH >= 12) {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(offsetX + 3, topY + 10, 6, 1);
      ctx.fillRect(offsetX + 11, topY + 11, 4, 1);
    }
    // Crisp bright foam / meniscus crest along top exposed edge
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(offsetX, topY, 16, 1);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(offsetX + 1, topY, 4, 1);
    ctx.fillRect(offsetX + 7, topY, 3, 1);
    ctx.fillRect(offsetX + 12, topY, 3, 1);
    if (fillH >= 4) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(offsetX, topY + 1, 16, 1);
    }
    return;
  }

  // Molten lava body with bright incandescent surface crust
  for (let y = topY; y < endY; y += 1) {
    const depth = y - topY;
    ctx.fillStyle = depth <= 2 ? '#f97316' : depth <= 7 ? '#ea580c' : '#c2410c';
    ctx.fillRect(offsetX, y, 16, 1);
  }
  if (fillH >= 4) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(offsetX + 2, topY + 2, 3, 1);
    ctx.fillRect(offsetX + 9, topY + 2, 4, 1);
  }
  if (fillH >= 8) {
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(offsetX + 1, topY + 6, 4, 2);
    ctx.fillRect(offsetX + 10, topY + 7, 4, 1);
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(offsetX + 6, topY + 5, 3, 1);
  }
  // Glowing hot yellow-white surface crust
  ctx.fillStyle = '#facc15';
  ctx.fillRect(offsetX, topY, 16, 1);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(offsetX + 2, topY, 3, 1);
  ctx.fillRect(offsetX + 8, topY, 4, 1);
  ctx.fillRect(offsetX + 14, topY, 1, 1);
}

function createWorldTileAtlas(scene: Phaser.Scene): boolean {
  const key = PROCEDURAL_TEXTURE_KEYS.WORLD_TILE_ATLAS;
  if (scene.textures.exists(key)) {
    return true;
  }

  const tileSize = 16;
  const partialLiquidCount = 16; // 8 water levels + 8 lava levels
  const organicLeafCount = LEAF_BIOME_VARIANTS.length * 16 * LEAF_VARIATION_COUNT; // 4 biomes x 16 masks x 4 tile variations (v4.0.1)
  const trunkBranchCount = LEAF_BIOME_VARIANTS.length; // 4 per-biome trunk-to-canopy branch overlays (v4.0.1)
  const trunkShadowCount = 2; // Legacy trunk shadow + leaf-trunk junction shadow
  const totalSlots =
    WORLD_TILE_KEYS.length +
    partialLiquidCount +
    organicLeafCount +
    trunkBranchCount +
    trunkShadowCount;
  const atlasCols = 64; // 1024px wide WebGL-safe 2D grid atlas
  const atlasRows = Math.max(1, Math.ceil(totalSlots / atlasCols));
  const atlasWidth = atlasCols * tileSize;
  const atlasHeight = atlasRows * tileSize;

  const canvasTexture = scene.textures.createCanvas(key, atlasWidth, atlasHeight);
  if (!canvasTexture) {
    return false;
  }

  const ctx = canvasTexture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, atlasWidth, atlasHeight);

  const slotOffset = (slotIdx: number): { readonly ox: number; readonly oy: number } => ({
    ox: (slotIdx % atlasCols) * tileSize,
    oy: Math.floor(slotIdx / atlasCols) * tileSize,
  });

  for (let i = 0; i < WORLD_TILE_KEYS.length; i += 1) {
    const frameKey = WORLD_TILE_KEYS[i];
    const overrideCanvas = TILE_OVERRIDE_CANVAS_MAP.get(frameKey);
    const { ox, oy } = slotOffset(i);
    if (overrideCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        overrideCanvas,
        0,
        0,
        overrideCanvas.width,
        overrideCanvas.height,
        ox,
        oy,
        tileSize,
        tileSize
      );
      canvasTexture.add(frameKey, 0, ox, oy, tileSize, tileSize);
      continue;
    }
    const spec = TILE_SPEC_MAP[frameKey];
    if (!spec) {
      continue;
    }
    paintPixelGrid(ctx, spec.rows, spec.palette, ox, oy);
    canvasTexture.add(frameKey, 0, ox, oy, tileSize, tileSize);
  }

  // v2.2.0 + v5.1.2: Append 16 partial-height volumetric surface frames (water 1..8, lava 1..8)
  let extraCursor = WORLD_TILE_KEYS.length;
  const waterOverrideCanvas = TILE_OVERRIDE_CANVAS_MAP.get(PROCEDURAL_TEXTURE_KEYS.TILE_WATER);
  for (let lvl = 1; lvl <= 8; lvl += 1) {
    const { ox, oy } = slotOffset(extraCursor);
    if (waterOverrideCanvas) {
      paintPartialLiquidFromOverride(ctx, ox, oy, waterOverrideCanvas, 'water', lvl);
    } else {
      paintPartialLiquidTile(ctx, ox, oy, 'water', lvl);
    }
    canvasTexture.add(`tile_water_top_${lvl}`, 0, ox, oy, tileSize, tileSize);
    extraCursor += 1;
  }
  const lavaOverrideCanvas = TILE_OVERRIDE_CANVAS_MAP.get(PROCEDURAL_TEXTURE_KEYS.TILE_LAVA);
  for (let lvl = 1; lvl <= 8; lvl += 1) {
    const { ox, oy } = slotOffset(extraCursor);
    if (lavaOverrideCanvas) {
      paintPartialLiquidFromOverride(ctx, ox, oy, lavaOverrideCanvas, 'lava', lvl);
    } else {
      paintPartialLiquidTile(ctx, ox, oy, 'lava', lvl);
    }
    canvasTexture.add(`tile_lava_top_${lvl}`, 0, ox, oy, tileSize, tileSize);
    extraCursor += 1;
  }

  // v3.4.1 + v4.0.1: Append 256 organic 4-bit neighbor-aware rounded leaf canopy frames (4 biomes x 16 masks x 4 variations)
  for (const variant of LEAF_BIOME_VARIANTS) {
    const palette = LEAF_BIOME_PALETTES[variant];
    const paletteMap: PaletteMap = {
      O: palette.O,
      D: palette.D,
      M: palette.M,
      L: palette.L,
      H: palette.H,
    };
    for (let mask = 0; mask < 16; mask += 1) {
      for (let v = 0; v < LEAF_VARIATION_COUNT; v += 1) {
        const { ox, oy } = slotOffset(extraCursor);
        const rows = buildOrganicLeafPixelGrid(variant, mask, v);
        paintPixelGrid(ctx, rows, paletteMap, ox, oy);
        canvasTexture.add(getLeafFrameKey(variant, mask, v), 0, ox, oy, tileSize, tileSize);
        extraCursor += 1;
      }
    }
  }

  // v4.0.1: Append per-biome organic trunk-to-canopy branch transition overlays
  for (const variant of LEAF_BIOME_VARIANTS) {
    const bp = TRUNK_BRANCH_PALETTES[variant];
    const branchPaletteMap: PaletteMap = {
      B: bp.B,
      b: bp.b,
      k: bp.k,
      D: bp.D,
      M: bp.M,
      L: bp.L,
      S: bp.S,
      s: bp.s,
    };
    const { ox, oy } = slotOffset(extraCursor);
    paintPixelGrid(ctx, TRUNK_BRANCH_TRANSITION_ROWS, branchPaletteMap, ox, oy);
    canvasTexture.add(getTrunkBranchFrameKey(variant), 0, ox, oy, tileSize, tileSize);
    extraCursor += 1;
  }

  // v3.4.1: Append soft canopy shadow overlay for tree trunks directly beneath foliage
  {
    const { ox, oy } = slotOffset(extraCursor);
    paintPixelGrid(ctx, TRUNK_CANOPY_SHADOW_ROWS, TRUNK_CANOPY_SHADOW_PALETTE, ox, oy);
    canvasTexture.add(TRUNK_CANOPY_SHADOW_FRAME_KEY, 0, ox, oy, tileSize, tileSize);
    extraCursor += 1;
  }

  // v4.0.1: Append underside canopy-trunk junction shadow for leaves resting right above a tree trunk
  {
    const { ox, oy } = slotOffset(extraCursor);
    paintPixelGrid(ctx, LEAF_TRUNK_JUNCTION_SHADOW_ROWS, LEAF_TRUNK_JUNCTION_SHADOW_PALETTE, ox, oy);
    canvasTexture.add(LEAF_TRUNK_JUNCTION_SHADOW_FRAME_KEY, 0, ox, oy, tileSize, tileSize);
    extraCursor += 1;
  }

  canvasTexture.refresh();
  canvasTexture.setFilter(FILTER_MODE_NEAREST);
  return true;
}

function createStationWorldAtlas(scene: Phaser.Scene): boolean {
  const key = PROCEDURAL_TEXTURE_KEYS.STATION_WORLD_ATLAS;
  if (scene.textures.exists(key)) {
    return true;
  }

  const canvasTexture = scene.textures.createCanvas(
    key,
    STATION_WORLD_ATLAS_WIDTH,
    STATION_WORLD_ATLAS_HEIGHT
  );
  if (!canvasTexture) {
    return false;
  }

  const ctx = canvasTexture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, STATION_WORLD_ATLAS_WIDTH, STATION_WORLD_ATLAS_HEIGHT);

  let cursorX = 0;
  for (const spec of STATION_WORLD_SPECS) {
    drawStationWorldSprite(ctx, spec.frameKey, cursorX, 0);
    canvasTexture.add(spec.frameKey, 0, cursorX, 0, spec.width, spec.height);
    cursorX += spec.width;
  }

  canvasTexture.refresh();
  return true;
}

function drawSkyBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const bands: readonly string[] = [
    '#0e1628',
    '#111b30',
    '#142138',
    '#182742',
    '#1d2f4d',
    '#223759',
    '#284166',
    '#2f4b73',
    '#365680',
    '#40628c',
    '#4b6f97',
    '#587ca1',
    '#688aad',
    '#7a99b8',
  ];

  const bandHeight = Math.ceil(height / bands.length);
  for (let i = 0; i < bands.length; i += 1) {
    ctx.fillStyle = bands[i];
    ctx.fillRect(0, i * bandHeight, width, bandHeight);
  }
}

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  _width: number,
  _height: number
): void {
  const brightStars: ReadonlyArray<readonly [number, number]> = [
    [12, 11],
    [47, 19],
    [88, 9],
    [114, 27],
    [29, 44],
    [71, 36],
    [102, 52],
    [18, 68],
    [61, 61],
  ];

  const dimStars: ReadonlyArray<readonly [number, number]> = [
    [6, 26],
    [34, 14],
    [59, 28],
    [79, 17],
    [97, 34],
    [122, 14],
    [43, 56],
    [85, 68],
    [111, 74],
    [24, 82],
  ];

  ctx.fillStyle = '#e2eeff';
  for (const [x, y] of brightStars) {
    ctx.fillRect(x, y, 1, 1);
  }

  ctx.fillStyle = '#8aa8cf';
  for (const [x, y] of dimStars) {
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawMountainLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const ridgeBaseY = 64;
  const peaks: ReadonlyArray<{ readonly center: number; readonly peakY: number; readonly halfW: number }> = [
    { center: 22, peakY: 16, halfW: 28 },
    { center: 62, peakY: 8, halfW: 36 },
    { center: 104, peakY: 18, halfW: 32 },
  ];

  for (let x = 0; x < width; x += 1) {
    let minY = ridgeBaseY;
    let lit = false;
    for (const peak of peaks) {
      const dist = Math.abs(x - peak.center);
      if (dist <= peak.halfW) {
        const slopeY = Math.floor(
          peak.peakY + (dist / peak.halfW) * (ridgeBaseY - peak.peakY)
        );
        if (slopeY < minY) {
          minY = slopeY;
          lit = x < peak.center;
        }
      }
    }

    if (minY < ridgeBaseY) {
      ctx.fillStyle = lit ? '#2d415f' : '#21314a';
      ctx.fillRect(x, minY, 1, height - minY);
      if (minY < 24) {
        ctx.fillStyle = lit ? '#5f7aa0' : '#405678';
        ctx.fillRect(x, minY, 1, 3);
      }
    } else {
      ctx.fillStyle = '#21314a';
      ctx.fillRect(x, ridgeBaseY, 1, height - ridgeBaseY);
    }
  }
}

function drawHillLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  for (let x = 0; x < width; x += 1) {
    const waveA = Math.sin((x / width) * Math.PI * 2) * 8;
    const waveB = Math.cos((x / width) * Math.PI * 4 + 0.8) * 4;
    const ridgeY = Math.floor(22 + waveA + waveB);

    ctx.fillStyle = '#1b3438';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);

    ctx.fillStyle = '#254a4d';
    ctx.fillRect(x, ridgeY, 1, 2);

    if (x % 9 === 0 && ridgeY > 8) {
      ctx.fillStyle = '#162b30';
      ctx.fillRect(x, ridgeY - 4, 1, 4);
      ctx.fillRect(x - 1, ridgeY - 2, 3, 2);
    }
  }
}

function drawCloudsLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  // v2.5.0 Wide 512px non-repeating soft cloud banks
  const puffs: ReadonlyArray<{ readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }> = [
    // Bank 1 (large)
    { cx: 36, cy: 26, rx: 24, ry: 8 },
    { cx: 56, cy: 21, rx: 20, ry: 10 },
    { cx: 78, cy: 25, rx: 18, ry: 7 },
    { cx: 96, cy: 28, rx: 12, ry: 5 },
    // Bank 2 (high wisp)
    { cx: 158, cy: 14, rx: 18, ry: 5 },
    { cx: 176, cy: 13, rx: 14, ry: 6 },
    // Bank 3 (mid cumulus)
    { cx: 230, cy: 48, rx: 22, ry: 8 },
    { cx: 252, cy: 43, rx: 20, ry: 10 },
    { cx: 274, cy: 47, rx: 17, ry: 7 },
    // Bank 4 (distant puff)
    { cx: 332, cy: 24, rx: 15, ry: 6 },
    { cx: 348, cy: 22, rx: 12, ry: 7 },
    // Bank 5 (wide sunset cloud)
    { cx: 408, cy: 56, rx: 26, ry: 8 },
    { cx: 434, cy: 51, rx: 22, ry: 10 },
    { cx: 458, cy: 55, rx: 18, ry: 7 },
    // Wrap puff near right edge
    { cx: 498, cy: 28, rx: 16, ry: 6 },
  ];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let inside = false;
      let isTop = false;
      let isBottom = false;
      for (const puff of puffs) {
        let dx = Math.abs(x - puff.cx);
        if (dx > width * 0.5) {
          dx = width - dx;
        }
        const dy = y - puff.cy;
        const norm = (dx * dx) / (puff.rx * puff.rx) + (dy * dy) / (puff.ry * puff.ry);
        if (norm <= 1.0) {
          inside = true;
          if (dy < -puff.ry * 0.24) isTop = true;
          if (dy > puff.ry * 0.34) isBottom = true;
        }
      }
      if (!inside) continue;
      if (isTop) {
        ctx.fillStyle = 'rgba(250, 252, 255, 0.80)';
      } else if (isBottom) {
        ctx.fillStyle = 'rgba(182, 204, 232, 0.54)';
      } else {
        ctx.fillStyle = 'rgba(228, 240, 252, 0.70)';
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawPeriodicMountains(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  peaks: ReadonlyArray<{ readonly center: number; readonly peakY: number; readonly halfW: number }>,
  ridgeBaseY: number,
  litColor: string,
  darkColor: string,
  capColor: string | null,
  capThresholdY: number,
  skirtColor: string
): void {
  for (let x = 0; x < width; x += 1) {
    let minY = ridgeBaseY;
    let lit = false;
    for (const peak of peaks) {
      let rawDx = x - peak.center;
      if (rawDx > width * 0.5) rawDx -= width;
      if (rawDx < -width * 0.5) rawDx += width;
      const dist = Math.abs(rawDx);
      if (dist <= peak.halfW) {
        // Gentle organic jitter on slopes for natural crags
        const jitter = Math.round(Math.sin(x * 0.17 + peak.center) * 1.4);
        const slopeY = Math.floor(
          peak.peakY + (dist / peak.halfW) * (ridgeBaseY - peak.peakY) + jitter
        );
        if (slopeY < minY) {
          minY = slopeY;
          lit = rawDx < 0;
        }
      }
    }

    ctx.fillStyle = minY < ridgeBaseY ? (lit ? litColor : darkColor) : darkColor;
    ctx.fillRect(x, minY, 1, height - minY);
    if (capColor && minY < capThresholdY) {
      ctx.fillStyle = capColor;
      ctx.fillRect(x, minY, 1, Math.min(6, capThresholdY - minY + 1));
    }
  }
  // Smooth lower atmospheric transition into skirtColor for seamless bottom extension
  const blendStart = Math.max(ridgeBaseY + 14, height - 46);
  const grad = ctx.createLinearGradient(0, blendStart, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, skirtColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, blendStart, width, height - blendStart);
}

function drawForestFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 46, peakY: 42, halfW: 68 },
      { center: 148, peakY: 26, halfW: 82 },
      { center: 268, peakY: 44, halfW: 72 },
      { center: 382, peakY: 22, halfW: 86 },
      { center: 472, peakY: 40, halfW: 60 },
    ],
    74,
    '#4a7060',
    '#2f4e45',
    '#7fb095',
    32,
    '#243d38'
  );
}

function drawForestMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  for (let x = 0; x < width; x += 1) {
    const hillY = Math.round(
      52 + Math.sin((x / width) * Math.PI * 2) * 10 + Math.cos((x / width) * Math.PI * 6) * 5
    );
    ctx.fillStyle = '#1f4531';
    ctx.fillRect(x, hillY, 1, height - hillY);
    ctx.fillStyle = '#2d6243';
    ctx.fillRect(x, hillY, 1, 4);
  }
  const pines = [16, 46, 78, 112, 148, 184, 222, 260, 298, 336, 374, 412, 448, 486];
  for (let i = 0; i < pines.length; i += 1) {
    const px = pines[i];
    const baseY = Math.round(
      52 + Math.sin((px / width) * Math.PI * 2) * 10 + Math.cos((px / width) * Math.PI * 6) * 5
    );
    const h = i % 3 === 0 ? 20 : i % 2 === 0 ? 15 : 12;
    for (let row = 0; row < h; row += 1) {
      const halfW = Math.max(1, Math.floor(((row + 1) / h) * (h * 0.45)));
      ctx.fillStyle = row < 4 ? '#356f49' : '#163525';
      ctx.fillRect(px - halfW, baseY - h + row, halfW * 2 + 1, 1);
    }
  }
}

function drawVolcanicFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  // Wide 512px rugged volcanic range with ONLY ONE iconic smoking volcano peak (at x=212)
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 54, peakY: 42, halfW: 66 },
      { center: 132, peakY: 50, halfW: 54 },
      { center: 212, peakY: 16, halfW: 78 },
      { center: 318, peakY: 44, halfW: 68 },
      { center: 416, peakY: 34, halfW: 74 },
      { center: 486, peakY: 48, halfW: 48 },
    ],
    96,
    '#432328',
    '#28141a',
    null,
    0,
    '#1c0e13'
  );
  // Truncate the single volcano summit into a glowing caldera & subtle lava rivulet
  ctx.clearRect(202, 13, 20, 8);
  ctx.fillStyle = '#fb923c';
  ctx.fillRect(204, 21, 16, 2);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(208, 23, 4, 14);
  ctx.fillRect(214, 25, 2, 18);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(207, 20, 10, 2);
  // Drifting translucent ash plume above the single crater
  ctx.fillStyle = 'rgba(84, 52, 56, 0.44)';
  ctx.fillRect(204, 11, 18, 6);
  ctx.fillRect(210, 6, 24, 6);
  ctx.fillStyle = 'rgba(110, 74, 76, 0.30)';
  ctx.fillRect(222, 2, 30, 5);
}

function drawVolcanicMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const ventCols = new Set([68, 194, 342, 448]);
  for (let x = 0; x < width; x += 1) {
    const crag =
      Math.sin((x / width) * Math.PI * 2) * 10 +
      Math.sin((x / width) * Math.PI * 8 + 0.4) * 6 +
      ((x * 11) % 7 === 0 ? -3 : 0);
    const ridgeY = Math.floor(54 + crag);

    ctx.fillStyle = '#201116';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
    ctx.fillStyle = '#4e1f22';
    ctx.fillRect(x, ridgeY, 1, 3);

    if (ventCols.has(x)) {
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x, ridgeY + 14, 3, 11);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + 1, ridgeY + 17, 1, 5);
    }
  }
  const grad = ctx.createLinearGradient(0, height - 38, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#160b0f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 38, width, 38);
}

function drawCoastFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const horizonY = 88;
  drawPeriodicMountains(
    ctx,
    width,
    horizonY + 10,
    [
      { center: 72, peakY: 54, halfW: 36 },
      { center: 248, peakY: 42, halfW: 48 },
      { center: 410, peakY: 56, halfW: 32 },
    ],
    horizonY,
    '#2e6c84',
    '#1e4d64',
    '#5ea1b8',
    56,
    '#123e59'
  );

  // Shimmering wide horizon ocean
  ctx.fillStyle = '#123e59';
  ctx.fillRect(0, horizonY, width, height - horizonY);
  ctx.fillStyle = '#1e6284';
  ctx.fillRect(0, horizonY, width, 16);
  for (let x = 0; x < width; x += 17) {
    ctx.fillStyle = '#4cc9df';
    ctx.fillRect(x, horizonY + 4 + (x % 7), 7, 1);
    ctx.fillRect((x + 8) % width, horizonY + 16 + (x % 6), 5, 1);
  }
  const grad = ctx.createLinearGradient(0, height - 38, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#0e3045');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 38, width, 38);
}

function drawCoastMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const palmCols = new Set([46, 138, 266, 378, 464]);
  for (let x = 0; x < width; x += 1) {
    const wave =
      Math.sin((x / width) * Math.PI * 2 + 0.5) * 9 +
      Math.cos((x / width) * Math.PI * 6) * 4;
    const ridgeY = Math.floor(60 + wave);

    ctx.fillStyle = '#174854';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
    ctx.fillStyle = '#2d7a7e';
    ctx.fillRect(x, ridgeY, 1, 3);

    if (palmCols.has(x) && ridgeY > 24) {
      ctx.fillStyle = '#12353d';
      ctx.fillRect(x, ridgeY - 14, 2, 14);
      ctx.fillStyle = '#1f5e5c';
      ctx.fillRect(x - 6, ridgeY - 15, 14, 2);
      ctx.fillRect(x - 8, ridgeY - 13, 6, 2);
      ctx.fillRect(x + 4, ridgeY - 13, 6, 2);
    }
  }
  const grad = ctx.createLinearGradient(0, height - 38, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#10343d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 38, width, 38);
}

function drawHighlandsFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  // Wide stepped mesa plateaus & single distant ancient stone arch
  for (let x = 0; x < width; x += 1) {
    let topY = 90;
    if (x >= 26 && x <= 140) {
      topY = x < 46 ? 90 - Math.floor((x - 26) * 2.1) : x > 120 ? 90 - Math.floor((140 - x) * 2.1) : 48;
    } else if (x >= 198 && x <= 338) {
      topY = x < 224 ? 90 - Math.floor((x - 198) * 2.4) : x > 312 ? 90 - Math.floor((338 - x) * 2.4) : 28;
    } else if (x >= 384 && x <= 478) {
      topY = x < 402 ? 90 - Math.floor((x - 384) * 2.0) : x > 460 ? 90 - Math.floor((478 - x) * 2.0) : 54;
    }
    ctx.fillStyle = (x + 12) % 80 < 40 ? '#3f4435' : '#31362a';
    ctx.fillRect(x, topY, 1, height - topY);
    ctx.fillStyle = '#5c6647';
    ctx.fillRect(x, topY, 1, 3);
  }
  // Single distant ancient stone arch on central tall mesa
  ctx.fillStyle = '#262a20';
  ctx.fillRect(256, 15, 5, 13);
  ctx.fillRect(272, 15, 5, 13);
  ctx.fillRect(254, 12, 25, 4);
  const grad = ctx.createLinearGradient(0, height - 42, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#23261d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 42, width, 42);
}

function drawHighlandsMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const monolithCols = new Set([78, 214, 348, 456]);
  for (let x = 0; x < width; x += 1) {
    const wave =
      Math.sin((x / width) * Math.PI * 2) * 10 +
      Math.sin((x / width) * Math.PI * 8) * 4;
    const ridgeY = Math.floor(52 + wave);

    ctx.fillStyle = '#262b21';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
    ctx.fillStyle = '#485a35';
    ctx.fillRect(x, ridgeY, 1, 3);

    if (monolithCols.has(x) && ridgeY > 18) {
      ctx.fillStyle = '#333b2d';
      ctx.fillRect(x, ridgeY - 12, 5, 12);
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(x + 1, ridgeY - 8, 3, 2);
    }
  }
  const grad = ctx.createLinearGradient(0, height - 38, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#1b1f17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 38, width, 38);
}

function drawSkyFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const islands: ReadonlyArray<{ readonly cx: number; readonly cy: number; readonly rx: number; readonly depth: number }> = [
    { cx: 74, cy: 50, rx: 28, depth: 18 },
    { cx: 218, cy: 32, rx: 38, depth: 24 },
    { cx: 368, cy: 54, rx: 26, depth: 16 },
    { cx: 468, cy: 38, rx: 22, depth: 14 },
  ];

  for (const isl of islands) {
    for (let dx = -isl.rx; dx <= isl.rx; dx += 1) {
      const px = (isl.cx + dx + width) % width;
      const ratio = 1 - Math.abs(dx) / isl.rx;
      const taper = Math.max(1, Math.floor(ratio * ratio * isl.depth));
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(px, isl.cy - 2, 1, 2);
      ctx.fillStyle = '#3b5978';
      ctx.fillRect(px, isl.cy, 1, taper);
      if (Math.abs(dx) < 3) {
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(px, isl.cy + taper, 1, 10);
      }
    }
  }

  for (let x = 0; x < width; x += 1) {
    const cloudY = Math.floor(110 + Math.sin((x / width) * Math.PI * 6) * 8);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.fillRect(x, cloudY, 1, height - cloudY);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.48)';
    ctx.fillRect(x, cloudY, 1, 4);
  }
}

function drawSkyMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const islands: ReadonlyArray<{ readonly cx: number; readonly cy: number; readonly rx: number; readonly depth: number }> = [
    { cx: 112, cy: 62, rx: 30, depth: 20 },
    { cx: 318, cy: 50, rx: 34, depth: 22 },
  ];

  for (const isl of islands) {
    for (let dx = -isl.rx; dx <= isl.rx; dx += 1) {
      const px = (isl.cx + dx + width) % width;
      const ratio = 1 - Math.abs(dx) / isl.rx;
      const taper = Math.max(2, Math.floor(ratio * isl.depth));
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(px, isl.cy - 2, 1, 3);
      ctx.fillStyle = '#47688a';
      ctx.fillRect(px, isl.cy + 1, 1, taper);
    }
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(isl.cx - 5, isl.cy - 11, 2, 9);
    ctx.fillRect(isl.cx + 3, isl.cy - 11, 2, 9);
    ctx.fillRect(isl.cx - 7, isl.cy - 12, 14, 2);
  }

  for (let x = 0; x < width; x += 1) {
    const cloudY = Math.floor(116 + Math.cos((x / width) * Math.PI * 4) * 6);
    ctx.fillStyle = 'rgba(203, 232, 250, 0.28)';
    ctx.fillRect(x, cloudY, 1, height - cloudY);
  }
}

function drawFrostFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 46, peakY: 28, halfW: 54 },
      { center: 142, peakY: 12, halfW: 68 },
      { center: 248, peakY: 24, halfW: 60 },
      { center: 356, peakY: 14, halfW: 66 },
      { center: 460, peakY: 32, halfW: 56 },
    ],
    96,
    '#43779b',
    '#1f3f5d',
    '#dff5ff',
    42,
    '#142c44'
  );
  // Crisp glacial facet reflections
  ctx.fillStyle = 'rgba(224, 242, 254, 0.26)';
  ctx.fillRect(128, 24, 6, 36);
  ctx.fillRect(342, 26, 6, 34);
  // Soft glacier valley mist
  ctx.fillStyle = 'rgba(186, 230, 253, 0.20)';
  ctx.fillRect(0, 96, width, 24);
}

function drawFrostMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const pineCols = new Set([26, 64, 108, 152, 198, 254, 306, 362, 414, 466]);
  const spireCols = new Set([86, 224, 336, 442]);
  for (let x = 0; x < width; x += 1) {
    const wave =
      Math.sin((x / width) * Math.PI * 2) * 10 +
      Math.cos((x / width) * Math.PI * 6) * 5;
    const ridgeY = Math.floor(52 + wave);

    ctx.fillStyle = '#17344d';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
    ctx.fillStyle = '#d8f3ff';
    ctx.fillRect(x, ridgeY, 1, 4);

    if (pineCols.has(x) && ridgeY > 18) {
      ctx.fillStyle = '#10283d';
      ctx.fillRect(x, ridgeY - 11, 2, 11);
      ctx.fillRect(x - 2, ridgeY - 8, 6, 3);
      ctx.fillRect(x - 4, ridgeY - 4, 10, 4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x, ridgeY - 11, 2, 3);
      ctx.fillRect(x - 2, ridgeY - 7, 4, 1);
    } else if (spireCols.has(x) && ridgeY > 18) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x, ridgeY - 11, 3, 11);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x, ridgeY - 11, 1, 8);
    }
  }
  const grad = ctx.createLinearGradient(0, height - 38, 0, height);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, '#102538');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - 38, width, 38);
}

function drawStormFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 56, peakY: 26, halfW: 58 },
      { center: 164, peakY: 10, halfW: 70 },
      { center: 288, peakY: 22, halfW: 64 },
      { center: 406, peakY: 14, halfW: 68 },
      { center: 488, peakY: 34, halfW: 44 },
    ],
    98,
    '#343263',
    '#1b1a3d',
    '#818cf8',
    34,
    '#14132e'
  );
  ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
  ctx.fillRect(162, 10, 3, 16);
  ctx.fillRect(404, 14, 3, 14);
  for (let x = 0; x < width; x += 1) {
    const cloudY = Math.floor(114 + Math.sin((x / width) * Math.PI * 6) * 6);
    ctx.fillStyle = 'rgba(49, 46, 129, 0.42)';
    ctx.fillRect(x, cloudY, 1, height - cloudY);
    ctx.fillStyle = 'rgba(129, 140, 248, 0.30)';
    ctx.fillRect(x, cloudY, 1, 2);
  }
}

function drawStormMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const islands: ReadonlyArray<{ readonly cx: number; readonly cy: number; readonly rx: number; readonly depth: number }> = [
    { cx: 104, cy: 56, rx: 30, depth: 20 },
    { cx: 332, cy: 44, rx: 36, depth: 24 },
  ];
  for (const isl of islands) {
    for (let dx = -isl.rx; dx <= isl.rx; dx += 1) {
      const px = (isl.cx + dx + width) % width;
      const ratio = 1 - Math.abs(dx) / isl.rx;
      const taper = Math.max(2, Math.floor(ratio * ratio * isl.depth));
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(px, isl.cy - 2, 1, 2);
      ctx.fillStyle = '#26234d';
      ctx.fillRect(px, isl.cy, 1, taper);
    }
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(isl.cx - 3, isl.cy - 16, 6, 14);
    ctx.fillRect(isl.cx - 1, isl.cy - 24, 2, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(isl.cx - 1, isl.cy - 26, 2, 2);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(isl.cx - 4, isl.cy - 13, 1, 2);
    ctx.fillRect(isl.cx + 3, isl.cy - 13, 1, 2);
  }
  for (let x = 0; x < width; x += 1) {
    const ridgeY = Math.floor(110 + Math.cos((x / width) * Math.PI * 4) * 6);
    ctx.fillStyle = 'rgba(20, 19, 46, 0.45)';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
  }
}

function drawVoidFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 64, peakY: 20, halfW: 60 },
      { center: 184, peakY: 12, halfW: 72 },
      { center: 312, peakY: 26, halfW: 62 },
      { center: 432, peakY: 14, halfW: 68 },
    ],
    96,
    '#3b0764',
    '#1b0938',
    '#a855f7',
    30,
    '#14062b'
  );
  // Floating astral crystal shards in sky
  ctx.fillStyle = 'rgba(216, 180, 254, 0.55)';
  ctx.fillRect(110, 28, 3, 12);
  ctx.fillRect(256, 18, 4, 15);
  ctx.fillRect(384, 34, 3, 11);
  ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
  for (let x = 0; x < width; x += 1) {
    const mistY = Math.floor(116 + Math.sin((x / width) * Math.PI * 6) * 5);
    ctx.fillRect(x, mistY, 1, 2);
  }
}

function drawVoidMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const spires: ReadonlyArray<{ readonly cx: number; readonly topY: number; readonly w: number }> = [
    { cx: 74, topY: 48, w: 14 },
    { cx: 214, topY: 36, w: 18 },
    { cx: 368, topY: 44, w: 16 },
    { cx: 468, topY: 54, w: 12 },
  ];
  for (const sp of spires) {
    ctx.fillStyle = '#240b4c';
    ctx.fillRect(sp.cx - Math.floor(sp.w / 2), sp.topY, sp.w, height - sp.topY);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(sp.cx - 1, sp.topY + 4, 2, 18);
    ctx.fillStyle = '#f0abfc';
    ctx.fillRect(sp.cx - 1, sp.topY - 4, 2, 4);
  }
  for (let x = 0; x < width; x += 1) {
    const ridgeY = Math.floor(108 + Math.sin((x / width) * Math.PI * 4) * 7);
    ctx.fillStyle = 'rgba(20, 6, 43, 0.65)';
    ctx.fillRect(x, ridgeY, 1, height - ridgeY);
  }
}

function drawCrimsonFar(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  drawPeriodicMountains(
    ctx,
    width,
    height,
    [
      { center: 76, peakY: 34, halfW: 78 },
      { center: 212, peakY: 22, halfW: 82 },
      { center: 356, peakY: 30, halfW: 76 },
      { center: 464, peakY: 24, halfW: 66 },
    ],
    102,
    '#7f1d1d',
    '#450a0a',
    '#f59e0b',
    28,
    '#320707'
  );
  // Distant golden sun obelisks
  ctx.fillStyle = '#b45309';
  ctx.fillRect(148, 56, 6, 46);
  ctx.fillRect(398, 50, 8, 52);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(150, 52, 2, 4);
  ctx.fillRect(401, 46, 2, 4);
}

function drawCrimsonMid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const pillars: ReadonlyArray<{ readonly cx: number; readonly topY: number; readonly w: number }> = [
    { cx: 88, topY: 58, w: 12 },
    { cx: 196, topY: 46, w: 16 },
    { cx: 324, topY: 52, w: 14 },
    { cx: 446, topY: 44, w: 16 },
  ];
  for (const p of pillars) {
    ctx.fillStyle = '#5f1111';
    ctx.fillRect(p.cx - Math.floor(p.w / 2), p.topY, p.w, height - p.topY);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(p.cx - Math.floor(p.w / 2) - 2, p.topY, p.w + 4, 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(p.cx - 2, p.topY + 10, 4, 4);
  }
  for (let x = 0; x < width; x += 1) {
    const duneY = Math.floor(110 + Math.cos((x / width) * Math.PI * 5) * 6);
    ctx.fillStyle = 'rgba(69, 10, 10, 0.65)';
    ctx.fillRect(x, duneY, 1, height - duneY);
  }
}

export function getEntityFrame2Key(baseKey: string): string {
  return `${baseKey}_f2`;
}

function shiftRowHorizontal(row: string, delta: number): string {
  const len = row.length;
  if (delta === 0 || len === 0) return row;
  let out = '';
  for (let x = 0; x < len; x += 1) {
    const srcX = x - delta;
    out += srcX >= 0 && srcX < len ? row[srcX] : '.';
  }
  return out;
}

function buildEntityFrame2Rows(
  rows: readonly string[],
  behavior: EntityAnimBehavior
): readonly string[] {
  const h = rows.length;
  if (h !== 16) return rows;

  if (behavior === 'flying') {
    // Wing flap: shift outer left/right 4 columns down 2px while lifting torso 1px
    const next: string[] = [];
    for (let y = 0; y < h; y += 1) {
      let line = '';
      for (let x = 0; x < 16; x += 1) {
        const isWingCol = x < 4 || x >= 12;
        const srcY = isWingCol ? y - 2 : y + 1;
        line += srcY >= 0 && srcY < h ? rows[srcY][x] : '.';
      }
      next.push(line);
    }
    return next;
  }

  if (behavior === 'hopper') {
    // Squash-and-widen: lower top by 1px and flare middle rows by 1px outward
    const emptyRow = '................';
    const next: string[] = [emptyRow];
    for (let y = 0; y < 15; y += 1) {
      let row = rows[y];
      if (y >= 8 && y <= 13) {
        let widened = '';
        for (let x = 0; x < 16; x += 1) {
          if (x < 8) {
            widened += row[x] !== '.' ? row[x] : x + 1 < 8 ? row[x + 1] : '.';
          } else {
            widened += row[x] !== '.' ? row[x] : x - 1 >= 8 ? row[x - 1] : '.';
          }
        }
        row = widened;
      }
      next.push(row);
    }
    return next;
  }

  // melee / ranged / npc / animal: subtle 1px upper bob + alternating stride on bottom leg rows
  const next: string[] = [];
  for (let y = 0; y < 16; y += 1) {
    if (y === 0) {
      next.push('................');
    } else if (y < 12) {
      next.push(rows[y - 1]);
    } else if (y === 12) {
      next.push(shiftRowHorizontal(rows[12], 1));
    } else if (y === 13) {
      next.push(shiftRowHorizontal(rows[13], -1));
    } else {
      next.push(shiftRowHorizontal(rows[y], 1));
    }
  }
  return next;
}

interface TerrariaHumanoidPalette {
  readonly outline: string;
  readonly skinHighlight: string;
  readonly skin: string;
  readonly skinShadow: string;
  readonly cheek: string;
  readonly eye: string;
  readonly hairHighlight: string;
  readonly hair: string;
  readonly hairShadow: string;
  readonly hatPrimary: string;
  readonly hatAccent: string;
  readonly hatStyle:
    | 'none'
    | 'hood'
    | 'cap'
    | 'bandana'
    | 'turban'
    | 'goggles'
    | 'wizard'
    | 'helmet'
    | 'straw';
  readonly outfitStyle: 'adventurer' | 'vest' | 'apron' | 'cloak' | 'coat' | 'robe' | 'plate';
  readonly tunicHighlight: string;
  readonly tunicPrimary: string;
  readonly tunicShadow: string;
  readonly undershirt: string;
  readonly pauldronHighlight: string;
  readonly pauldronPrimary: string;
  readonly pauldronShadow: string;
  readonly scarfOrTrim: string;
  readonly belt: string;
  readonly buckle: string;
  readonly pantsHighlight: string;
  readonly pants: string;
  readonly pantsShadow: string;
  readonly boots: string;
  readonly bootHighlight: string;
  readonly bootSole: string;
  readonly beard?: string;
  readonly beardShadow?: string;
}

const TERRARIA_PLAYER_PALETTE: TerrariaHumanoidPalette = {
  outline: '#141824',
  skinHighlight: '#fce2c8',
  skin: '#f4c49a',
  skinShadow: '#d09164',
  cheek: '#e79d86',
  eye: '#182338',
  hairHighlight: '#9c5d33',
  hair: '#69391e',
  hairShadow: '#3e1f0f',
  hatPrimary: '#69391e',
  hatAccent: '#9c5d33',
  hatStyle: 'none',
  outfitStyle: 'adventurer',
  tunicHighlight: '#38bdf8',
  tunicPrimary: '#1d6fa5',
  tunicShadow: '#123e63',
  undershirt: '#e8dcc8',
  pauldronHighlight: '#b9783e',
  pauldronPrimary: '#8a5023',
  pauldronShadow: '#542e12',
  scarfOrTrim: '#c2410c',
  belt: '#5c3114',
  buckle: '#fbbf24',
  pantsHighlight: '#3b4c6b',
  pants: '#263248',
  pantsShadow: '#172030',
  boots: '#7c431e',
  bootHighlight: '#b56e38',
  bootSole: '#2c180b',
};

const TERRARIA_NPC_PALETTES: Readonly<Record<string, TerrariaHumanoidPalette>> = {
  [PROCEDURAL_TEXTURE_KEYS.NPC_GUIDE]: {
    outline: '#141824',
    skinHighlight: '#fbe0c4',
    skin: '#f2c195',
    skinShadow: '#cc8f61',
    cheek: '#e69d85',
    eye: '#182338',
    hairHighlight: '#a56738',
    hair: '#714222',
    hairShadow: '#462611',
    hatPrimary: '#047857',
    hatAccent: '#34d399',
    hatStyle: 'none',
    outfitStyle: 'adventurer',
    tunicHighlight: '#34d399',
    tunicPrimary: '#059669',
    tunicShadow: '#065f46',
    undershirt: '#ecfdf5',
    pauldronHighlight: '#b4733a',
    pauldronPrimary: '#854d22',
    pauldronShadow: '#512d12',
    scarfOrTrim: '#a7f3d0',
    belt: '#6b3a17',
    buckle: '#fbbf24',
    pantsHighlight: '#475569',
    pants: '#334155',
    pantsShadow: '#1e293b',
    boots: '#63371a',
    bootHighlight: '#9a5b2c',
    bootSole: '#2c180b',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_MERCHANT]: {
    outline: '#141824',
    skinHighlight: '#fadbc0',
    skin: '#f1be93',
    skinShadow: '#cb8d5e',
    cheek: '#e49982',
    eye: '#182338',
    hairHighlight: '#9a5824',
    hair: '#6b3914',
    hairShadow: '#422008',
    hatPrimary: '#92400e',
    hatAccent: '#fbbf24',
    hatStyle: 'cap',
    outfitStyle: 'vest',
    tunicHighlight: '#dc2626',
    tunicPrimary: '#991b1b',
    tunicShadow: '#651313',
    undershirt: '#fef3c7',
    pauldronHighlight: '#b45309',
    pauldronPrimary: '#78350f',
    pauldronShadow: '#451a03',
    scarfOrTrim: '#fde047',
    belt: '#451a03',
    buckle: '#facc15',
    pantsHighlight: '#334155',
    pants: '#1e293b',
    pantsShadow: '#0f172a',
    boots: '#52290e',
    bootHighlight: '#854d27',
    bootSole: '#261206',
    beard: '#7c4318',
    beardShadow: '#4f280c',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_BLACKSMITH]: {
    outline: '#141824',
    skinHighlight: '#f3c69f',
    skin: '#e5af83',
    skinShadow: '#bf8054',
    cheek: '#d98f76',
    eye: '#182338',
    hairHighlight: '#57534e',
    hair: '#292524',
    hairShadow: '#171514',
    hatPrimary: '#dc2626',
    hatAccent: '#fb923c',
    hatStyle: 'bandana',
    outfitStyle: 'apron',
    tunicHighlight: '#78716c',
    tunicPrimary: '#57534e',
    tunicShadow: '#292524',
    undershirt: '#d6d3d1',
    pauldronHighlight: '#78716c',
    pauldronPrimary: '#44403c',
    pauldronShadow: '#1c1917',
    scarfOrTrim: '#f97316',
    belt: '#292524',
    buckle: '#cbd5e1',
    pantsHighlight: '#3f3f46',
    pants: '#27272a',
    pantsShadow: '#18181b',
    boots: '#475569',
    bootHighlight: '#94a3b8',
    bootSole: '#1e293b',
    beard: '#332e2c',
    beardShadow: '#1c1917',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_TRAVELING_MERCHANT]: {
    outline: '#141824',
    skinHighlight: '#efc097',
    skin: '#e0a678',
    skinShadow: '#b87a4c',
    cheek: '#d58a71',
    eye: '#182338',
    hairHighlight: '#3730a3',
    hair: '#1e1b4b',
    hairShadow: '#110f2c',
    hatPrimary: '#7e22ce',
    hatAccent: '#facc15',
    hatStyle: 'turban',
    outfitStyle: 'cloak',
    tunicHighlight: '#22d3ee',
    tunicPrimary: '#0e7490',
    tunicShadow: '#164e63',
    undershirt: '#fef08a',
    pauldronHighlight: '#a855f7',
    pauldronPrimary: '#6b21a8',
    pauldronShadow: '#4c1d95',
    scarfOrTrim: '#facc15',
    belt: '#581c87',
    buckle: '#fde047',
    pantsHighlight: '#4338ca',
    pants: '#312e81',
    pantsShadow: '#1e1b4b',
    boots: '#6b21a8',
    bootHighlight: '#a855f7',
    bootSole: '#2e1065',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_ALCHEMIST]: {
    outline: '#141824',
    skinHighlight: '#fce2c7',
    skin: '#f4c79d',
    skinShadow: '#cf9568',
    cheek: '#e99e8b',
    eye: '#182338',
    hairHighlight: '#7c3aed',
    hair: '#4c1d95',
    hairShadow: '#2e1065',
    hatPrimary: '#0f766e',
    hatAccent: '#a3e635',
    hatStyle: 'goggles',
    outfitStyle: 'coat',
    tunicHighlight: '#2dd4bf',
    tunicPrimary: '#0f766e',
    tunicShadow: '#134e4a',
    undershirt: '#f1f5f9',
    pauldronHighlight: '#14b8a6',
    pauldronPrimary: '#0d9488',
    pauldronShadow: '#115e59',
    scarfOrTrim: '#c084fc',
    belt: '#5c3114',
    buckle: '#a3e635',
    pantsHighlight: '#334155',
    pants: '#1e293b',
    pantsShadow: '#0f172a',
    boots: '#52525b',
    bootHighlight: '#a1a1aa',
    bootSole: '#27272a',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_MAGE]: {
    outline: '#141824',
    skinHighlight: '#fce2cc',
    skin: '#f4c8a8',
    skinShadow: '#ce9774',
    cheek: '#e6a08b',
    eye: '#38bdf8',
    hairHighlight: '#f8fafc',
    hair: '#cbd5e1',
    hairShadow: '#94a3b8',
    hatPrimary: '#312e81',
    hatAccent: '#facc15',
    hatStyle: 'wizard',
    outfitStyle: 'robe',
    tunicHighlight: '#6366f1',
    tunicPrimary: '#3730a3',
    tunicShadow: '#1e1b4b',
    undershirt: '#e0e7ff',
    pauldronHighlight: '#818cf8',
    pauldronPrimary: '#4f46e5',
    pauldronShadow: '#312e81',
    scarfOrTrim: '#38bdf8',
    belt: '#1e1b4b',
    buckle: '#facc15',
    pantsHighlight: '#3730a3',
    pants: '#1e1b4b',
    pantsShadow: '#110f2c',
    boots: '#312e81',
    bootHighlight: '#6366f1',
    bootSole: '#1e1b4b',
    beard: '#e2e8f0',
    beardShadow: '#94a3b8',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_GUARD]: {
    outline: '#141824',
    skinHighlight: '#f8d5b6',
    skin: '#efbc92',
    skinShadow: '#c78c5d',
    cheek: '#df947d',
    eye: '#182338',
    hairHighlight: '#475569',
    hair: '#334155',
    hairShadow: '#1e293b',
    hatPrimary: '#94a3b8',
    hatAccent: '#ef4444',
    hatStyle: 'helmet',
    outfitStyle: 'plate',
    tunicHighlight: '#cbd5e1',
    tunicPrimary: '#64748b',
    tunicShadow: '#334155',
    undershirt: '#1d4ed8',
    pauldronHighlight: '#e2e8f0',
    pauldronPrimary: '#94a3b8',
    pauldronShadow: '#475569',
    scarfOrTrim: '#2563eb',
    belt: '#52290e',
    buckle: '#facc15',
    pantsHighlight: '#64748b',
    pants: '#475569',
    pantsShadow: '#1e293b',
    boots: '#64748b',
    bootHighlight: '#cbd5e1',
    bootSole: '#1e293b',
  },
  [PROCEDURAL_TEXTURE_KEYS.NPC_FISHERMAN]: {
    outline: '#141824',
    skinHighlight: '#f6d0af',
    skin: '#ebb78c',
    skinShadow: '#c58658',
    cheek: '#dc917a',
    eye: '#182338',
    hairHighlight: '#9a5824',
    hair: '#6b3914',
    hairShadow: '#422008',
    hatPrimary: '#d97706',
    hatAccent: '#fef08a',
    hatStyle: 'straw',
    outfitStyle: 'vest',
    tunicHighlight: '#38bdf8',
    tunicPrimary: '#0369a1',
    tunicShadow: '#0c4a6e',
    undershirt: '#f8fafc',
    pauldronHighlight: '#0284c7',
    pauldronPrimary: '#0369a1',
    pauldronShadow: '#0c4a6e',
    scarfOrTrim: '#f59e0b',
    belt: '#6b3a17',
    buckle: '#cbd5e1',
    pantsHighlight: '#b45309',
    pants: '#92400e',
    pantsShadow: '#5c2b09',
    boots: '#1d4ed8',
    bootHighlight: '#60a5fa',
    bootSole: '#0f172a',
  },
};

type TerrariaPlayerPose =
  | 'idle'
  | 'idle_2'
  | 'walk_1'
  | 'walk_2'
  | 'walk_3'
  | 'walk_4'
  | 'jump'
  | 'fall'
  | 'attack_1'
  | 'attack_2'
  | 'climb_1'
  | 'climb_2'
  | 'swim_1'
  | 'swim_2'
  | 'hurt';

function drawTerrariaHumanoid(
  ctx: CanvasRenderingContext2D,
  pal: TerrariaHumanoidPalette,
  pose: TerrariaPlayerPose
): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  // 24x44 1:1 Terraria world-texel canvas (~2.75 blocks tall, feet planted on y = 43)
  let bodyBobY = 0;
  let bodyShiftX = 0;
  let hairTrailY = 0;
  let leftLegX = 7;
  let leftLegY = 30;
  let rightLegX = 12;
  let rightLegY = 30;
  let leftArmX = 4;
  let leftArmY = 18;
  let rightArmX = 16;
  let rightArmY = 18;
  let rightArmW = 4;
  let rightArmH = 11;
  let leftArmW = 4;
  let leftArmH = 11;

  switch (pose) {
    case 'idle_2':
      bodyBobY = 1;
      hairTrailY = 1;
      break;
    case 'walk_1':
      leftLegX = 5;
      leftLegY = 29;
      rightLegX = 14;
      rightLegY = 30;
      leftArmX = 15;
      leftArmY = 18;
      rightArmX = 5;
      rightArmY = 19;
      hairTrailY = 0;
      break;
    case 'walk_2':
      bodyBobY = -1;
      hairTrailY = 1;
      leftLegX = 8;
      leftLegY = 30;
      rightLegX = 11;
      rightLegY = 29;
      leftArmX = 5;
      leftArmY = 18;
      rightArmX = 15;
      rightArmY = 18;
      break;
    case 'walk_3':
      leftLegX = 14;
      leftLegY = 30;
      rightLegX = 5;
      rightLegY = 29;
      leftArmX = 4;
      leftArmY = 19;
      rightArmX = 16;
      rightArmY = 17;
      hairTrailY = 0;
      break;
    case 'walk_4':
      bodyBobY = -1;
      hairTrailY = 1;
      leftLegX = 11;
      leftLegY = 29;
      rightLegX = 8;
      rightLegY = 30;
      leftArmX = 5;
      leftArmY = 18;
      rightArmX = 15;
      rightArmY = 18;
      break;
    case 'jump':
      bodyBobY = -1;
      hairTrailY = 1;
      leftLegX = 6;
      leftLegY = 28;
      rightLegX = 13;
      rightLegY = 27;
      leftArmX = 3;
      leftArmY = 14;
      rightArmX = 16;
      rightArmY = 13;
      break;
    case 'fall':
      bodyBobY = -1;
      hairTrailY = -1;
      leftLegX = 6;
      leftLegY = 29;
      rightLegX = 13;
      rightLegY = 30;
      leftArmX = 2;
      leftArmY = 13;
      rightArmX = 17;
      rightArmY = 13;
      break;
    case 'attack_1':
      bodyShiftX = 1;
      leftLegX = 6;
      rightLegX = 14;
      leftArmX = 4;
      leftArmY = 18;
      rightArmX = 14;
      rightArmY = 12;
      rightArmW = 5;
      rightArmH = 8;
      break;
    case 'attack_2':
      bodyShiftX = 2;
      leftLegX = 5;
      rightLegX = 14;
      leftArmX = 4;
      leftArmY = 19;
      rightArmX = 16;
      rightArmY = 18;
      rightArmW = 6;
      rightArmH = 5;
      break;
    case 'climb_1':
      leftLegX = 7;
      leftLegY = 28;
      rightLegX = 12;
      rightLegY = 31;
      leftArmX = 4;
      leftArmY = 12;
      rightArmX = 15;
      rightArmY = 18;
      break;
    case 'climb_2':
      leftLegX = 7;
      leftLegY = 31;
      rightLegX = 12;
      rightLegY = 28;
      leftArmX = 4;
      leftArmY = 18;
      rightArmX = 15;
      rightArmY = 12;
      break;
    case 'swim_1':
      bodyBobY = 1;
      leftLegX = 5;
      leftLegY = 29;
      rightLegX = 13;
      rightLegY = 31;
      leftArmX = 3;
      leftArmY = 16;
      rightArmX = 17;
      rightArmY = 17;
      rightArmW = 5;
      rightArmH = 5;
      break;
    case 'swim_2':
      bodyBobY = 2;
      leftLegX = 7;
      leftLegY = 31;
      rightLegX = 14;
      rightLegY = 29;
      leftArmX = 2;
      leftArmY = 18;
      rightArmX = 16;
      rightArmY = 15;
      rightArmW = 5;
      rightArmH = 5;
      break;
    case 'hurt':
      bodyShiftX = -1;
      bodyBobY = 1;
      leftLegX = 6;
      rightLegX = 13;
      leftArmX = 3;
      leftArmY = 16;
      rightArmX = 15;
      rightArmY = 17;
      break;
    default:
      break;
  }

  const bx = bodyShiftX;
  const by = bodyBobY;
  const bareForearm = pal.outfitStyle === 'apron';

  // --- Back arm (3-tone sleeve + leather bracer + shaded hand) ---
  px(leftArmX + bx, leftArmY + by + 1, leftArmW, Math.max(4, leftArmH - 2), pal.outline);
  px(leftArmX + bx + 1, leftArmY + by, Math.max(1, leftArmW - 2), leftArmH, pal.outline);
  const backInnerW = Math.max(1, leftArmW - 2);
  const backSleeveH = Math.max(2, leftArmH - 5);
  px(
    leftArmX + bx + 1,
    leftArmY + by + 1,
    backInnerW,
    backSleeveH,
    bareForearm ? pal.skinShadow : pal.tunicShadow
  );
  // Subtle leather wrist bracer on adventurer/plate/guard
  if (pal.outfitStyle === 'adventurer' || pal.outfitStyle === 'plate') {
    px(leftArmX + bx + 1, leftArmY + by + backSleeveH, backInnerW, 1, pal.pauldronShadow);
  }
  px(
    leftArmX + bx + 1,
    leftArmY + by + Math.max(2, leftArmH - 4),
    backInnerW,
    3,
    pal.skinShadow
  );

  // --- Back scarf tail (subtle trailing fabric for adventurer & cloak) ---
  if (pal.outfitStyle === 'adventurer' || pal.outfitStyle === 'cloak') {
    px(4 + bx, 18 + by + hairTrailY, 3, 5, pal.outline);
    px(5 + bx, 19 + by + hairTrailY, 2, 3, pal.scarfOrTrim);
  }

  // --- Articulated Legs & 3-Tone Leather Boots (soles planted cleanly on y = 43) ---
  const drawLeg = (lx: number, ly: number, isBack: boolean) => {
    const legBottom = Math.min(44, ly + 14);
    const totalH = Math.max(8, legBottom - ly);
    const bootH = Math.min(5, Math.max(4, totalH - 7));
    const pantH = totalH - bootH;
    // Soft rounded outline
    px(lx, ly, 5, totalH - 1, pal.outline);
    px(lx, ly + totalH - 2, 6, 2, pal.outline);
    // 3-tone trousers
    px(lx + 1, ly, 3, pantH, isBack ? pal.pantsShadow : pal.pants);
    if (!isBack) {
      px(lx + 2, ly, 1, Math.max(1, pantH - 1), pal.pantsHighlight);
    }
    // 3-tone leather boot with folded cuff & dark sole
    px(lx + 1, ly + pantH, 4, bootH - 1, pal.boots);
    px(lx + 1, ly + pantH, 3, 1, pal.bootHighlight);
    px(lx + 3, ly + pantH + 1, 2, Math.max(1, bootH - 2), isBack ? pal.boots : pal.bootHighlight);
    px(lx + 1, ly + totalH - 2, 4, 1, pal.bootSole);
  };
  drawLeg(leftLegX, leftLegY, true);
  drawLeg(rightLegX, rightLegY, false);

  // --- Torso / Layered Profession Outfit (x = 6..17, y = 16..31) ---
  px(7 + bx, 16 + by, 10, 15, pal.outline);
  px(6 + bx, 17 + by, 12, 13, pal.outline);
  // Base 3-tone tunic fill
  px(7 + bx, 17 + by, 10, 13, pal.tunicPrimary);
  px(7 + bx, 17 + by, 3, 12, pal.tunicShadow);
  px(12 + bx, 17 + by, 4, 9, pal.tunicHighlight);
  px(15 + bx, 18 + by, 2, 8, pal.tunicPrimary);

  // Distinct RPG outfit layers (breaks up solid rectangle!)
  if (pal.outfitStyle === 'adventurer') {
    // Cream undershirt V-collar + layered adventurer scarf
    px(10 + bx, 17 + by, 4, 2, pal.undershirt);
    px(7 + bx, 17 + by, 10, 2, pal.scarfOrTrim);
    px(11 + bx, 17 + by, 3, 1, pal.undershirt);
    px(11 + bx, 19 + by, 3, 2, pal.scarfOrTrim);
    // Cross-body leather adventurer strap
    px(8 + bx, 19 + by, 2, 2, pal.pauldronShadow);
    px(10 + bx, 21 + by, 2, 2, pal.pauldronPrimary);
    px(12 + bx, 23 + by, 2, 2, pal.pauldronHighlight);
    // Leather shoulder pauldrons (3-tone)
    px(5 + bx, 16 + by, 4, 4, pal.outline);
    px(6 + bx, 17 + by, 2, 2, pal.pauldronPrimary);
    px(6 + bx, 17 + by, 2, 1, pal.pauldronHighlight);
    px(15 + bx, 16 + by, 4, 4, pal.outline);
    px(16 + bx, 17 + by, 2, 2, pal.pauldronPrimary);
    px(16 + bx, 17 + by, 2, 1, pal.pauldronHighlight);
    // Tunic hem below belt
    px(7 + bx, 29 + by, 10, 2, pal.outline);
    px(8 + bx, 29 + by, 8, 1, pal.tunicShadow);
    px(11 + bx, 29 + by, 3, 1, pal.tunicPrimary);
  } else if (pal.outfitStyle === 'vest') {
    // Open merchant / fisherman vest over cream undershirt + buttons
    px(10 + bx, 17 + by, 4, 9, pal.undershirt);
    px(11 + bx, 19 + by, 1, 1, pal.scarfOrTrim);
    px(11 + bx, 22 + by, 1, 1, pal.scarfOrTrim);
    px(11 + bx, 24 + by, 1, 1, pal.scarfOrTrim);
    px(7 + bx, 17 + by, 3, 9, pal.tunicShadow);
    px(14 + bx, 17 + by, 3, 9, pal.tunicHighlight);
  } else if (pal.outfitStyle === 'apron') {
    // Blacksmith heavy leather forge apron with glowing forge trim
    px(7 + bx, 17 + by, 10, 2, pal.undershirt);
    px(8 + bx, 18 + by, 8, 13, pal.tunicShadow);
    px(9 + bx, 19 + by, 6, 11, pal.tunicPrimary);
    px(11 + bx, 19 + by, 3, 9, pal.tunicHighlight);
    px(9 + bx, 18 + by, 1, 2, pal.scarfOrTrim);
    px(14 + bx, 18 + by, 1, 2, pal.scarfOrTrim);
  } else if (pal.outfitStyle === 'robe') {
    // Mage flowing arcane robe with gold/cyan vertical rune sash
    px(11 + bx, 17 + by, 3, 15, pal.scarfOrTrim);
    px(12 + bx, 18 + by, 1, 12, pal.undershirt);
    px(7 + bx, 29 + by, 10, 4, pal.outline);
    px(8 + bx, 29 + by, 8, 3, pal.tunicPrimary);
    px(11 + bx, 29 + by, 2, 3, pal.scarfOrTrim);
  } else if (pal.outfitStyle === 'cloak') {
    // Traveling merchant brocade cloak over chest
    px(7 + bx, 17 + by, 10, 2, pal.scarfOrTrim);
    px(7 + bx, 19 + by, 3, 12, pal.pauldronPrimary);
    px(8 + bx, 19 + by, 1, 10, pal.pauldronHighlight);
    px(11 + bx, 20 + by, 4, 2, pal.scarfOrTrim);
  } else if (pal.outfitStyle === 'coat') {
    // Alchemist scholar lab coat with glowing potion vials on belt
    px(10 + bx, 17 + by, 4, 8, pal.undershirt);
    px(8 + bx, 17 + by, 2, 12, pal.tunicShadow);
    px(14 + bx, 17 + by, 3, 12, pal.tunicHighlight);
    px(8 + bx, 24 + by, 2, 2, '#a3e635');
    px(14 + bx, 24 + by, 2, 2, '#c084fc');
  } else if (pal.outfitStyle === 'plate') {
    // Guard steel cuirass with royal blue tabard + gleaming shoulder plates
    px(10 + bx, 18 + by, 4, 12, pal.scarfOrTrim);
    px(11 + bx, 19 + by, 2, 9, pal.undershirt);
    px(5 + bx, 16 + by, 4, 4, pal.outline);
    px(6 + bx, 17 + by, 2, 2, pal.pauldronHighlight);
    px(15 + bx, 16 + by, 4, 4, pal.outline);
    px(16 + bx, 17 + by, 2, 2, pal.pauldronHighlight);
  }

  // Buckled leather belt across waist
  px(7 + bx, 26 + by, 10, 3, pal.belt);
  px(7 + bx, 26 + by, 10, 1, pal.pauldronShadow);
  px(11 + bx, 26 + by, 3, 3, pal.buckle);
  px(12 + bx, 27 + by, 1, 1, '#fef9c3');

  // --- Rounded Pixel Head & 3-Tone Face (x = 6..17, y = 4..16) ---
  // Rounded contour (1px chamfered corners so head is NOT a harsh box)
  px(7 + bx, 4 + by, 10, 12, pal.outline);
  px(6 + bx, 5 + by, 12, 10, pal.outline);
  // 3-tone warm skin fill
  px(7 + bx, 5 + by, 10, 10, pal.skin);
  px(10 + bx, 6 + by, 6, 4, pal.skinHighlight);
  px(7 + bx, 13 + by, 10, 2, pal.skinShadow);
  px(7 + bx, 5 + by, 2, 9, pal.skinShadow);
  // Subtle ear / jaw pixel + warm cheek blush
  px(8 + bx, 10 + by, 1, 2, pal.skin);
  px(12 + bx, 12 + by, 2, 1, pal.cheek);

  // --- Expressive 2px RPG Eye + Highlight Sparkle + Brow ---
  if (pose === 'hurt') {
    px(12 + bx, 9 + by, 3, 1, pal.outline);
    px(13 + bx, 10 + by, 2, 1, pal.outline);
    px(12 + bx, 13 + by, 3, 1, '#991b1b');
  } else {
    // Subtle brow above eye
    px(12 + bx, 8 + by, 3, 1, pal.hairShadow);
    // Crisp sclera + dark iris + white catchlight dot
    px(12 + bx, 9 + by, 3, 3, '#ffffff');
    px(13 + bx, 9 + by, 2, 3, pal.eye);
    px(13 + bx, 9 + by, 1, 1, '#ffffff');
  }

  // --- Natural 3-Tone Layered Hair (crown, back lock, sideburn & swept fringe) ---
  // Back hair silhouette outside outline
  px(5 + bx, 6 + by, 2, 7 + Math.max(0, hairTrailY), pal.outline);
  px(6 + bx, 6 + by, 2, 6 + Math.max(0, hairTrailY), pal.hairShadow);
  // Rounded hair top crown (y = 2..7)
  px(7 + bx, 2 + by, 9, 2, pal.outline);
  px(6 + bx, 3 + by, 11, 3, pal.outline);
  px(7 + bx, 3 + by, 9, 3, pal.hair);
  px(9 + bx, 3 + by, 5, 1, pal.hairHighlight);
  px(7 + bx, 4 + by, 3, 2, pal.hairShadow);
  // Back locks + sideburn + dynamic swept front bangs/fringe
  px(7 + bx, 5 + by, 3, 6, pal.hair);
  px(7 + bx, 6 + by, 2, 5, pal.hairShadow);
  px(9 + bx, 5 + by, 2, 4, pal.hair);
  px(10 + bx, 5 + by, 6, 2, pal.hair);
  px(12 + bx, 5 + by, 3, 1, pal.hairHighlight);
  px(14 + bx, 6 + by, 3, 2, pal.hair);
  px(16 + bx, 7 + by, 1, 1, pal.hairShadow);

  // Optional NPC beard (shaded)
  if (pal.beard) {
    px(9 + bx, 12 + by, 8, 4, pal.beard);
    if (pal.beardShadow) {
      px(9 + bx, 14 + by, 7, 1, pal.beardShadow);
    }
    px(10 + bx, 15 + by, 6, 1, pal.outline);
  }

  // --- Distinct NPC Headgear / Hat Styles (bare Hero uses 'none' so hair shines!) ---
  switch (pal.hatStyle) {
    case 'none':
      break;
    case 'hood':
      px(5 + bx, 2 + by, 13, 5, pal.outline);
      px(6 + bx, 3 + by, 11, 3, pal.hatPrimary);
      px(5 + bx, 6 + by, 4, 9, pal.outline);
      px(6 + bx, 6 + by, 2, 8, pal.hatPrimary);
      px(8 + bx, 3 + by, 6, 1, pal.hatAccent);
      break;
    case 'cap':
      px(5 + bx, 2 + by, 14, 5, pal.outline);
      px(6 + bx, 3 + by, 12, 3, pal.hatPrimary);
      px(7 + bx, 3 + by, 9, 1, pal.hatAccent);
      break;
    case 'bandana':
      px(6 + bx, 4 + by, 12, 4, pal.outline);
      px(7 + bx, 5 + by, 10, 2, pal.hatPrimary);
      px(4 + bx, 6 + by, 3, 4, pal.hatAccent);
      break;
    case 'turban':
      px(5 + bx, 1 + by, 14, 6, pal.outline);
      px(6 + bx, 2 + by, 12, 4, pal.hatPrimary);
      px(11 + bx, 1 + by, 3, 4, pal.hatAccent);
      px(12 + bx, 2 + by, 1, 2, '#fef9c3');
      break;
    case 'goggles':
      px(6 + bx, 3 + by, 12, 4, pal.outline);
      px(7 + bx, 4 + by, 10, 2, pal.hatPrimary);
      px(9 + bx, 4 + by, 3, 2, pal.hatAccent);
      px(13 + bx, 4 + by, 3, 2, pal.hatAccent);
      px(10 + bx, 4 + by, 1, 1, '#ffffff');
      px(14 + bx, 4 + by, 1, 1, '#ffffff');
      break;
    case 'wizard':
      px(9 + bx, 0 + by, 6, 3, pal.outline);
      px(10 + bx, 1 + by, 4, 2, pal.hatPrimary);
      px(3 + bx, 3 + by, 18, 3, pal.outline);
      px(4 + bx, 4 + by, 16, 1, pal.hatPrimary);
      px(7 + bx, 3 + by, 10, 1, pal.hatAccent);
      break;
    case 'helmet':
      px(5 + bx, 2 + by, 14, 7, pal.outline);
      px(6 + bx, 3 + by, 12, 5, pal.hatPrimary);
      px(8 + bx, 3 + by, 7, 1, '#e2e8f0');
      px(9 + bx, 0 + by, 6, 3, pal.hatAccent);
      px(12 + bx, 7 + by, 5, 1, '#141824');
      break;
    case 'straw':
      px(2 + bx, 4 + by, 20, 2, pal.outline);
      px(3 + bx, 4 + by, 18, 1, pal.hatPrimary);
      px(6 + bx, 2 + by, 12, 3, pal.outline);
      px(7 + bx, 3 + by, 10, 2, pal.hatAccent);
      break;
  }

  // --- Front arm (3-tone sleeve + leather bracer + skin hand positioned cleanly at y = 26..28) ---
  px(rightArmX + bx, rightArmY + by + 1, rightArmW, Math.max(3, rightArmH - 2), pal.outline);
  px(rightArmX + bx + 1, rightArmY + by, Math.max(1, rightArmW - 2), rightArmH, pal.outline);
  if (rightArmW >= 5 && rightArmH <= 6) {
    // Extended attack / swim arm
    px(
      rightArmX + bx + 1,
      rightArmY + by + 1,
      rightArmW - 4,
      rightArmH - 2,
      bareForearm ? pal.skin : pal.tunicHighlight
    );
    px(
      rightArmX + bx + rightArmW - 3,
      rightArmY + by + 1,
      2,
      rightArmH - 2,
      pal.skin
    );
  } else {
    const frontInnerW = Math.max(1, rightArmW - 2);
    const frontSleeveH = Math.max(2, rightArmH - 5);
    px(
      rightArmX + bx + 1,
      rightArmY + by + 1,
      frontInnerW,
      frontSleeveH,
      bareForearm ? pal.skin : pal.tunicPrimary
    );
    if (!bareForearm) {
      px(rightArmX + bx + 1, rightArmY + by + 1, 1, Math.max(1, frontSleeveH - 1), pal.tunicHighlight);
    }
    if (pal.outfitStyle === 'adventurer' || pal.outfitStyle === 'plate') {
      px(rightArmX + bx + 1, rightArmY + by + frontSleeveH, frontInnerW, 1, pal.pauldronPrimary);
    }
    px(
      rightArmX + bx + 1,
      rightArmY + by + Math.max(2, rightArmH - 4),
      frontInnerW,
      3,
      pal.skin
    );
    px(
      rightArmX + bx + 1,
      rightArmY + by + Math.max(2, rightArmH - 4),
      1,
      1,
      pal.skinHighlight
    );
  }
}

export interface PaperDollHeroOptions {
  readonly helmetColorHex?: string | null;
  readonly chestColorHex?: string | null;
  readonly legsColorHex?: string | null;
  readonly auraColorHex?: string | null;
  readonly pose?: TerrariaPlayerPose;
}

/**
 * Renders the exact 24x44 Hero sprite + equipped pixel-armor overlays onto a standard HTML5 Canvas
 * at integer pixel scale for the Inventory Paper-Doll live character preview (zero Phaser dependency).
 */
export function drawPaperDollHero(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  options?: PaperDollHeroOptions
): void {
  renderHeroPaperDoll(ctx, canvasWidth, canvasHeight, {
    loadout: DEFAULT_UNARMORED_HERO_LOADOUT,
    auraColorHex: options?.auraColorHex ?? null,
    pose: 'idle_0',
  });
}

/**
 * Deterministically generates & caches a 2nd animation frame texture (`${baseKey}_f2`)
 * for all entities: 24x44 1:1 Terraria-proportioned frames for the 8 humanoid NPCs,
 * and 16x16 frames for enemies and animals.
 */
export function ensureEntityFrame2Texture(
  scene: Phaser.Scene,
  baseKey: string,
  behavior: EntityAnimBehavior
): string {
  const frame2Key = getEntityFrame2Key(baseKey);
  if (scene.textures.exists(frame2Key)) {
    return frame2Key;
  }

  // v3.0.2: 28x44 sculptural 3/4 walk frame for all 8 humanoid NPCs
  if (isSculptedNpcSpriteKey(baseKey)) {
    const canvasTexture = scene.textures.createCanvas(
      frame2Key,
      NPC_SPRITE_WIDTH,
      NPC_SPRITE_HEIGHT
    );
    if (!canvasTexture) {
      return baseKey;
    }
    const ctx = canvasTexture.getContext();
    renderNpcPoseToCanvas(ctx, baseKey, 'walk_0');
    canvasTexture.refresh();
    return frame2Key;
  }

  // v3.1.0: Sculpted 4-frame enemy & animal sheets (frame 1 as frame2 compatibility key)
  const sculptedEnemyFrames = ensureEnemySculptedFrames(scene, baseKey);
  if (sculptedEnemyFrames) {
    return sculptedEnemyFrames[1];
  }
  const sculptedAnimalFrames = ensureAnimalSculptedFrames(scene, baseKey);
  if (sculptedAnimalFrames) {
    return sculptedAnimalFrames[1];
  }

  const npcPalette = TERRARIA_NPC_PALETTES[baseKey];
  if (npcPalette) {
    const canvasTexture = scene.textures.createCanvas(frame2Key, 24, 44);
    if (!canvasTexture) {
      return baseKey;
    }
    const ctx = canvasTexture.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 24, 44);
    drawTerrariaHumanoid(ctx, npcPalette, 'walk_1');
    canvasTexture.refresh();
    return frame2Key;
  }

  const spec = TILE_SPEC_MAP[baseKey];
  if (!spec) {
    return baseKey;
  }

  const canvasTexture = scene.textures.createCanvas(frame2Key, 16, 16);
  if (!canvasTexture) {
    return baseKey;
  }

  const ctx = canvasTexture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 16, 16);
  const frame2Rows = buildEntityFrame2Rows(spec.rows, behavior);
  paintPixelGrid(ctx, frame2Rows, spec.palette);
  canvasTexture.refresh();
  return frame2Key;
}

/**
 * Deterministically generates & caches 3-frame 48x48 pixel animations (`baseKey`, `${baseKey}_f1`, `${baseKey}_f2`)
 * for ALL 12 bosses without allocating any extra sprites:
 * - Frame 0 (`baseKey`): base stance
 * - Frame 1 (`${baseKey}_f1`): subtle upper/wing breathing shift + core shimmer pulse
 * - Frame 2 (`${baseKey}_f2`): telegraph / attack pose with glowing eyes, elemental charge sparks & core flare
 */
export function ensureBossAnimFramesTexture(
  scene: Phaser.Scene,
  baseKey: string,
  accentHex: string = '#facc15'
): { readonly f0: string; readonly f1: string; readonly f2: string } {
  // v3.1.0: Sculpted 64x64 4-frame boss sheets (+ Phase 2 enraged set)
  const sculptedBossFrames = ensureBossSculptedFrames(scene, baseKey);
  if (sculptedBossFrames) {
    return {
      f0: sculptedBossFrames.normal[0],
      f1: sculptedBossFrames.normal[1],
      f2: sculptedBossFrames.normal[2],
    };
  }

  const f1Key = `${baseKey}_f1`;
  const f2Key = `${baseKey}_f2`;
  const drawer = getBossPortraitDrawer(baseKey);
  if (!drawer) {
    return { f0: baseKey, f1: baseKey, f2: baseKey };
  }

  if (!scene.textures.exists(baseKey)) {
    createCanvasTexture(scene, baseKey as ProceduralTextureKey, 48, 48, drawer);
  }

  // Build offscreen base canvas once if either f1 or f2 is missing
  if (!scene.textures.exists(f1Key) || !scene.textures.exists(f2Key)) {
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = 48;
    baseCanvas.height = 48;
    const baseCtx = baseCanvas.getContext('2d');
    if (baseCtx) {
      baseCtx.imageSmoothingEnabled = false;
      drawer(baseCtx);

      if (!scene.textures.exists(f1Key)) {
        const tex1 = scene.textures.createCanvas(f1Key, 48, 48);
        if (tex1) {
          const ctx1 = tex1.getContext();
          ctx1.imageSmoothingEnabled = false;
          ctx1.clearRect(0, 0, 48, 48);
          // Center torso & crown lifted by 1px, wings/arms shifted outward by 1px for crisp pixel-art idle motion
          ctx1.drawImage(baseCanvas, 12, 0, 24, 34, 12, 1, 24, 34);
          ctx1.drawImage(baseCanvas, 0, 4, 12, 32, 0, 3, 12, 32);
          ctx1.drawImage(baseCanvas, 36, 4, 12, 32, 36, 3, 12, 32);
          ctx1.drawImage(baseCanvas, 0, 34, 48, 14, 0, 34, 48, 14);
          // Subtle core energy pulse highlight
          ctx1.fillStyle = accentHex;
          ctx1.globalAlpha = 0.32;
          ctx1.fillRect(20, 21, 8, 8);
          ctx1.fillStyle = '#ffffff';
          ctx1.globalAlpha = 0.45;
          ctx1.fillRect(22, 23, 4, 4);
          ctx1.globalAlpha = 1;
          tex1.refresh();
        }
      }

      if (!scene.textures.exists(f2Key)) {
        const tex2 = scene.textures.createCanvas(f2Key, 48, 48);
        if (tex2) {
          const ctx2 = tex2.getContext();
          ctx2.imageSmoothingEnabled = false;
          ctx2.clearRect(0, 0, 48, 48);
          // Attack / telegraph stance: torso leans forward/up 1px, arms/wings flare up 2px
          ctx2.drawImage(baseCanvas, 11, 1, 26, 35, 11, 0, 26, 35);
          ctx2.drawImage(baseCanvas, 0, 4, 11, 32, 0, 2, 11, 32);
          ctx2.drawImage(baseCanvas, 37, 4, 11, 32, 37, 2, 11, 32);
          ctx2.drawImage(baseCanvas, 0, 35, 48, 13, 0, 35, 48, 13);
          // Elemental charge sparks & glowing attack eyes + energized core
          ctx2.fillStyle = accentHex;
          ctx2.fillRect(3, 8, 3, 3);
          ctx2.fillRect(42, 8, 3, 3);
          ctx2.fillRect(2, 24, 2, 4);
          ctx2.fillRect(44, 24, 2, 4);
          ctx2.fillRect(19, 1, 10, 2);
          // Bright core flare
          ctx2.globalAlpha = 0.55;
          ctx2.fillRect(18, 19, 12, 10);
          ctx2.fillStyle = '#ffffff';
          ctx2.globalAlpha = 0.85;
          ctx2.fillRect(21, 21, 6, 6);
          // Intense glowing telegraph eyes
          ctx2.fillStyle = '#ffffff';
          ctx2.globalAlpha = 0.92;
          ctx2.fillRect(17, 10, 4, 2);
          ctx2.fillRect(27, 10, 4, 2);
          ctx2.globalAlpha = 1;
          tex2.refresh();
        }
      }
    }
  }

  return {
    f0: baseKey,
    f1: scene.textures.exists(f1Key) ? f1Key : baseKey,
    f2: scene.textures.exists(f2Key) ? f2Key : baseKey,
  };
}

export function generateProceduralTexture(
  scene: Phaser.Scene,
  key: ProceduralTextureKey
): boolean {
  if (key === PROCEDURAL_TEXTURE_KEYS.WORLD_TILE_ATLAS) {
    return createWorldTileAtlas(scene);
  }
  if (key === PROCEDURAL_TEXTURE_KEYS.STATION_WORLD_ATLAS) {
    return createStationWorldAtlas(scene);
  }

  // v3.0.2: 28x44 sculptural 3/4 pixel-art world sprites for all 8 humanoid NPCs
  if (isSculptedNpcSpriteKey(key)) {
    return createCanvasTexture(scene, key, NPC_SPRITE_WIDTH, NPC_SPRITE_HEIGHT, (ctx) => {
      renderNpcPoseToCanvas(ctx, key, 'idle_0');
    });
  }

  // v3.1.0: Sculpted 24x24/28x28 enemies, 20x20/24x24 animals, and 64x64 bosses
  if (bakeCreatureBaseTexture(scene, key)) {
    return true;
  }

  const npcPalette = TERRARIA_NPC_PALETTES[key];
  if (npcPalette) {
    return createCanvasTexture(scene, key, 24, 44, (ctx) => {
      drawTerrariaHumanoid(ctx, npcPalette, 'idle');
    });
  }

  const overrideCanvas = TILE_OVERRIDE_CANVAS_MAP.get(key);
  if (overrideCanvas) {
    return createCanvasTexture(scene, key, overrideCanvas.width, overrideCanvas.height, (ctx) => {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(overrideCanvas, 0, 0, overrideCanvas.width, overrideCanvas.height);
    });
  }

  const tileSpec = TILE_SPEC_MAP[key];
  if (tileSpec) {
    return createCanvasTexture(scene, key, 16, 16, (ctx) => {
      paintPixelGrid(ctx, tileSpec.rows, tileSpec.palette);
    });
  }

  switch (key) {
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_IDLE:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'idle_0', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_IDLE_2:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'idle_1', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_WALK_1:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'walk_0', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_WALK_2:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'walk_1', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_WALK_3:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'walk_2', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_WALK_4:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'walk_3', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_JUMP:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'jump', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_FALL:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'fall', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_ATTACK_1:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'attack_0', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_ATTACK_2:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'attack_1', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_CLIMB_1:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'climb_0', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_CLIMB_2:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'climb_1', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_SWIM_1:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'swim_0', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_SWIM_2:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'swim_1', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_HURT:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'hurt', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.PLAYER_MOUNT_SIT:
      return createCanvasTexture(scene, key, HERO_SPRITE_WIDTH, HERO_SPRITE_HEIGHT, (ctx) => {
        renderHeroPoseToCanvas(ctx, 'mount_sit', DEFAULT_UNARMORED_HERO_LOADOUT);
      });
    case PROCEDURAL_TEXTURE_KEYS.BG_SKY:
      return createCanvasTexture(scene, key, 16, 256, drawSkyBackdrop);
    case PROCEDURAL_TEXTURE_KEYS.BG_STARS:
      return createCanvasTexture(scene, key, 128, 96, drawStarfield);
    case PROCEDURAL_TEXTURE_KEYS.BG_CLOUDS:
      return createCanvasTexture(scene, key, 512, 96, drawCloudsLayer);
    case PROCEDURAL_TEXTURE_KEYS.BG_MOUNTAINS:
      return createCanvasTexture(scene, key, 128, 160, drawMountainLayer);
    case PROCEDURAL_TEXTURE_KEYS.BG_HILLS:
      return createCanvasTexture(scene, key, 96, 160, drawHillLayer);
    case PROCEDURAL_TEXTURE_KEYS.BG_FOREST_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawForestFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_FOREST_MID:
      return createCanvasTexture(scene, key, 512, 180, drawForestMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_VOLCANIC_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawVolcanicFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_VOLCANIC_MID:
      return createCanvasTexture(scene, key, 512, 180, drawVolcanicMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_COAST_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawCoastFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_COAST_MID:
      return createCanvasTexture(scene, key, 512, 180, drawCoastMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_HIGHLANDS_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawHighlandsFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_HIGHLANDS_MID:
      return createCanvasTexture(scene, key, 512, 180, drawHighlandsMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_SKY_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawSkyFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_SKY_MID:
      return createCanvasTexture(scene, key, 512, 180, drawSkyMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_FROST_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawFrostFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_FROST_MID:
      return createCanvasTexture(scene, key, 512, 180, drawFrostMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_STORM_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawStormFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_STORM_MID:
      return createCanvasTexture(scene, key, 512, 180, drawStormMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_VOID_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawVoidFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_VOID_MID:
      return createCanvasTexture(scene, key, 512, 180, drawVoidMid);
    case PROCEDURAL_TEXTURE_KEYS.BG_CRIMSON_FAR:
      return createCanvasTexture(scene, key, 512, 200, drawCrimsonFar);
    case PROCEDURAL_TEXTURE_KEYS.BG_CRIMSON_MID:
      return createCanvasTexture(scene, key, 512, 180, drawCrimsonMid);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ANCIENT_ROOT_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawAncientRootGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_FIRE_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawFireGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_WATER_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawWaterGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_EARTH_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawEarthGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_AIR_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawAirGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_LORD_OF_ANCIENT_BALANCE:
      return createCanvasTexture(scene, key, 48, 48, drawLordOfAncientBalance48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_FIRE_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawEchoFireGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_WATER_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawEchoWaterGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_EARTH_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawEchoEarthGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_ECHO_AIR_GUARDIAN:
      return createCanvasTexture(scene, key, 48, 48, drawEchoAirGuardian48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_FROST_LORD:
      return createCanvasTexture(scene, key, 48, 48, drawFrostLord48);
    case PROCEDURAL_TEXTURE_KEYS.BOSS_STORM_TITAN:
      return createCanvasTexture(scene, key, 48, 48, drawStormTitan48);
    default:
      return false;
  }
}

function drawAncientRootGuardian48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Dark silhouette outline for torso, horned crown, massive root arms & rooted base
  px(12, 2, 24, 10, '#0f1610');
  px(8, 6, 32, 10, '#0f1610');
  px(10, 14, 28, 22, '#0f1610');
  // Branch horns
  px(6, 2, 6, 8, '#0f1610');
  px(36, 2, 6, 8, '#0f1610');
  // Massive left & right root-claw arms
  px(2, 14, 10, 20, '#0f1610');
  px(36, 14, 10, 20, '#0f1610');
  px(1, 30, 8, 8, '#0f1610');
  px(39, 30, 8, 8, '#0f1610');
  // Wide rooted legs / base
  px(6, 34, 36, 12, '#0f1610');
  px(4, 41, 40, 6, '#0f1610');

  // Mossy crown & leafy canopy
  px(13, 3, 22, 8, '#365314');
  px(9, 7, 30, 7, '#4d7c0f');
  px(12, 4, 18, 4, '#65a30d');
  px(15, 5, 10, 2, '#a3e635');
  px(28, 6, 6, 2, '#84cc16');
  // Bark branch horns
  px(7, 3, 4, 6, '#5c3309');
  px(8, 3, 2, 4, '#854d0e');
  px(37, 3, 4, 6, '#5c3309');
  px(38, 3, 2, 4, '#854d0e');

  // Main gnarled trunk torso
  px(12, 13, 24, 24, '#573114');
  px(14, 14, 20, 22, '#713f12');
  // Vertical bark grain grooves
  px(15, 14, 2, 22, '#422006');
  px(22, 15, 1, 20, '#422006');
  px(31, 14, 2, 22, '#422006');
  px(17, 14, 2, 8, '#92541c');
  px(28, 14, 2, 10, '#92541c');

  // Fierce glowing eyes + brow
  px(14, 16, 20, 3, '#3b210d');
  px(15, 18, 6, 4, '#0f1610');
  px(27, 18, 6, 4, '#0f1610');
  px(16, 19, 4, 2, '#4ade80');
  px(17, 19, 2, 2, '#fef08a');
  px(28, 19, 4, 2, '#4ade80');
  px(29, 19, 2, 2, '#fef08a');

  // Glowing ancient emerald rune core in chest
  px(19, 24, 10, 9, '#14532d');
  px(20, 25, 8, 7, '#16a34a');
  px(21, 26, 6, 5, '#4ade80');
  px(22, 27, 4, 3, '#dcfce7');
  // Glowing cracks radiating from core
  px(16, 28, 3, 1, '#4ade80');
  px(29, 28, 3, 1, '#4ade80');
  px(23, 22, 2, 2, '#22c55e');

  // Massive root arms + mossy shoulders + glowing knuckles
  px(3, 15, 8, 18, '#5c3309');
  px(4, 16, 5, 15, '#7c4a21');
  px(3, 14, 8, 4, '#4d7c0f');
  px(4, 14, 5, 2, '#84cc16');
  px(2, 31, 6, 6, '#422006');
  px(3, 33, 2, 3, '#4ade80');

  px(37, 15, 8, 18, '#5c3309');
  px(39, 16, 5, 15, '#7c4a21');
  px(37, 14, 8, 4, '#4d7c0f');
  px(39, 14, 5, 2, '#84cc16');
  px(40, 31, 6, 6, '#422006');
  px(43, 33, 2, 3, '#4ade80');

  // Twisted grounded roots base
  px(8, 35, 32, 10, '#573114');
  px(10, 36, 8, 8, '#713f12');
  px(20, 36, 8, 9, '#422006');
  px(30, 36, 8, 8, '#713f12');
  px(5, 42, 10, 4, '#5c3309');
  px(18, 42, 12, 4, '#5c3309');
  px(33, 42, 10, 4, '#5c3309');
  // Moss accents on roots
  px(8, 38, 4, 2, '#65a30d');
  px(35, 39, 4, 2, '#65a30d');
  px(22, 41, 4, 2, '#4ade80');
}

function drawFireGuardian48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Obsidian silhouette + flaming crown + magma gauntlets
  px(10, 4, 28, 12, '#1a0704');
  px(8, 14, 32, 24, '#1a0704');
  px(2, 16, 10, 18, '#1a0704');
  px(36, 16, 10, 18, '#1a0704');
  px(10, 36, 12, 10, '#1a0704');
  px(26, 36, 12, 10, '#1a0704');
  // Flame crown spires
  px(12, 1, 4, 6, '#ea580c');
  px(13, 2, 2, 4, '#facc15');
  px(21, 0, 6, 8, '#ea580c');
  px(23, 1, 2, 6, '#fef08a');
  px(32, 1, 4, 6, '#ea580c');
  px(33, 2, 2, 4, '#facc15');
  // Basalt helmet & armor torso
  px(12, 6, 24, 10, '#451a03');
  px(14, 7, 20, 8, '#7c2d12');
  px(10, 16, 28, 20, '#3b150c');
  px(12, 17, 24, 18, '#5c1d0c');
  // Glowing visor eyes
  px(15, 10, 6, 3, '#f97316');
  px(16, 10, 4, 2, '#fef08a');
  px(27, 10, 6, 3, '#f97316');
  px(28, 10, 4, 2, '#fef08a');
  // Molten chest furnace core
  px(18, 20, 12, 11, '#b91c1c');
  px(20, 21, 8, 9, '#f97316');
  px(22, 23, 4, 5, '#fef08a');
  // Lava veins on shoulders & arms
  px(4, 18, 7, 14, '#5c1d0c');
  px(5, 20, 4, 10, '#ea580c');
  px(4, 29, 6, 4, '#facc15');
  px(37, 18, 7, 14, '#5c1d0c');
  px(39, 20, 4, 10, '#ea580c');
  px(38, 29, 6, 4, '#facc15');
  // Armored greaves with magma cracks
  px(12, 37, 8, 8, '#451a03');
  px(14, 38, 3, 6, '#ea580c');
  px(28, 37, 8, 8, '#451a03');
  px(31, 38, 3, 6, '#ea580c');
}

function drawWaterGuardian48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Finned abyssal silhouette + hydro crest + serpent wave tail
  px(14, 2, 20, 10, '#041826');
  px(6, 10, 36, 14, '#041826');
  px(10, 22, 28, 16, '#041826');
  px(14, 36, 20, 10, '#041826');
  // Coral fin crest
  px(16, 3, 4, 7, '#06b6d4');
  px(22, 1, 4, 9, '#67e8f9');
  px(28, 3, 4, 7, '#06b6d4');
  // Flowing fin wings / shoulders
  px(4, 12, 8, 12, '#0e7490');
  px(6, 13, 5, 9, '#22d3ee');
  px(36, 12, 8, 12, '#0e7490');
  px(37, 13, 5, 9, '#22d3ee');
  // Head & abyssal silver scales
  px(15, 8, 18, 10, '#0c4a6e');
  px(17, 9, 14, 8, '#0284c7');
  // Luminous cyan eyes
  px(18, 11, 4, 3, '#cffafe');
  px(26, 11, 4, 3, '#cffafe');
  // Torso & tidal pearl core
  px(12, 18, 24, 18, '#0369a1');
  px(14, 19, 20, 16, '#0891b2');
  px(19, 22, 10, 9, '#22d3ee');
  px(21, 24, 6, 5, '#e0f2fe');
  // Hydro vortex lower body
  px(14, 36, 20, 6, '#0284c7');
  px(18, 40, 12, 5, '#38bdf8');
  px(21, 43, 6, 3, '#bae6fd');
}

function drawEarthGuardian48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Massive jagged monolith golem outline
  px(8, 4, 32, 14, '#141710');
  px(4, 14, 40, 22, '#141710');
  px(1, 18, 10, 20, '#141710');
  px(37, 18, 10, 20, '#141710');
  px(8, 34, 14, 12, '#141710');
  px(26, 34, 14, 12, '#141710');
  // Crystal-studded stone head & shoulders
  px(10, 6, 28, 10, '#44403c');
  px(12, 7, 24, 8, '#57534e');
  px(14, 3, 5, 5, '#84cc16');
  px(29, 3, 5, 5, '#84cc16');
  // Heavy boulder chest plate
  px(8, 16, 32, 18, '#57534e');
  px(10, 17, 28, 16, '#78716c');
  // Glowing amber-emerald rune eyes
  px(16, 10, 5, 3, '#bef264');
  px(27, 10, 5, 3, '#bef264');
  // Glowing earth core embedded in rock
  px(18, 21, 12, 10, '#3f6212');
  px(20, 22, 8, 8, '#84cc16');
  px(22, 24, 4, 4, '#fef08a');
  // Colossal stone fists
  px(3, 20, 8, 16, '#57534e');
  px(4, 21, 5, 13, '#78716c');
  px(4, 31, 5, 4, '#a3e635');
  px(37, 20, 8, 16, '#57534e');
  px(39, 21, 5, 13, '#78716c');
  px(39, 31, 5, 4, '#a3e635');
  // Pillar legs
  px(10, 35, 10, 10, '#44403c');
  px(12, 36, 6, 8, '#78716c');
  px(28, 35, 10, 10, '#44403c');
  px(30, 36, 6, 8, '#78716c');
}

function drawAirGuardian48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Winged storm sovereign silhouette + cyclone tail
  px(15, 4, 18, 14, '#0c162b');
  px(2, 8, 14, 18, '#0c162b');
  px(32, 8, 14, 18, '#0c162b');
  px(14, 18, 20, 16, '#0c162b');
  px(18, 34, 12, 12, '#0c162b');
  // Sweeping sky wings
  px(3, 10, 12, 13, '#0284c7');
  px(5, 11, 10, 10, '#38bdf8');
  px(7, 12, 6, 6, '#e0f2fe');
  px(33, 10, 12, 13, '#0284c7');
  px(33, 11, 10, 10, '#38bdf8');
  px(35, 12, 6, 6, '#e0f2fe');
  // Storm crown & celestial helm
  px(17, 5, 14, 11, '#1e3a8a');
  px(19, 6, 10, 9, '#38bdf8');
  px(22, 2, 4, 5, '#e0f2fe');
  // Lightning eyes
  px(19, 9, 4, 3, '#ffffff');
  px(25, 9, 4, 3, '#ffffff');
  // Core storm torso
  px(16, 18, 16, 15, '#1d4ed8');
  px(18, 19, 12, 13, '#38bdf8');
  px(20, 21, 8, 8, '#bae6fd');
  px(22, 23, 4, 4, '#ffffff');
  // Swirling gale funnel lower half
  px(17, 33, 14, 4, '#7dd3fc');
  px(19, 37, 10, 4, '#bae6fd');
  px(21, 41, 6, 4, '#f0f9ff');
}

function drawLordOfAncientBalance48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Celestial prismatic halo & 4 elemental orbiting relics (Earth, Fire, Water, Air)
  // Top-left: Fire orb
  px(2, 6, 7, 7, '#1a0704');
  px(3, 7, 5, 5, '#f97316');
  px(4, 8, 3, 3, '#fde047');
  // Top-right: Air orb
  px(39, 6, 7, 7, '#0c162b');
  px(40, 7, 5, 5, '#38bdf8');
  px(41, 8, 3, 3, '#e0f2fe');
  // Bottom-left: Earth orb
  px(2, 28, 7, 7, '#141710');
  px(3, 29, 5, 5, '#84cc16');
  px(4, 30, 3, 3, '#d9f99d');
  // Bottom-right: Water orb
  px(39, 28, 7, 7, '#041826');
  px(40, 29, 5, 5, '#06b6d4');
  px(41, 30, 3, 3, '#cffafe');

  // Sovereign dark obsidian-violet silhouette
  px(14, 2, 20, 12, '#140b24');
  px(10, 12, 28, 22, '#140b24');
  px(14, 32, 20, 12, '#140b24');
  // Radiant golden-prismatic wing mantles
  px(7, 13, 6, 14, '#581c87');
  px(8, 14, 4, 11, '#a855f7');
  px(9, 15, 2, 8, '#f59e0b');
  px(35, 13, 6, 14, '#581c87');
  px(36, 14, 4, 11, '#a855f7');
  px(37, 15, 2, 8, '#f59e0b');

  // Crown of Ancient Balance
  px(16, 1, 3, 5, '#f59e0b');
  px(22, 0, 4, 6, '#fde047');
  px(29, 1, 3, 5, '#f59e0b');
  px(15, 5, 18, 4, '#d97706');
  px(17, 6, 14, 2, '#fde047');
  px(23, 3, 2, 2, '#ffffff');

  // Sovereign helm & luminous white-gold eyes
  px(16, 9, 16, 7, '#3b0764');
  px(18, 10, 12, 5, '#581c87');
  px(18, 11, 4, 3, '#fef08a');
  px(19, 12, 2, 1, '#ffffff');
  px(26, 11, 4, 3, '#fef08a');
  px(27, 12, 2, 1, '#ffffff');

  // Armored astral torso with gold trim
  px(13, 16, 22, 17, '#3b0764');
  px(15, 17, 18, 15, '#6b21a8');
  px(13, 16, 22, 2, '#f59e0b');
  px(15, 30, 18, 2, '#f59e0b');

  // Central Prismatic Balance Core (4 quadrants + radiant center)
  px(19, 19, 10, 10, '#140b24');
  px(20, 20, 4, 4, '#f97316'); // Fire
  px(24, 20, 4, 4, '#38bdf8'); // Air
  px(20, 24, 4, 4, '#06b6d4'); // Water
  px(24, 24, 4, 4, '#84cc16'); // Earth
  px(22, 22, 4, 4, '#fde047');
  px(23, 23, 2, 2, '#ffffff');

  // Floating astral lower robes & prismatic energy trail
  px(16, 33, 16, 6, '#581c87');
  px(18, 34, 12, 5, '#9333ea');
  px(20, 39, 8, 4, '#c084fc');
  px(22, 43, 4, 3, '#fde047');
}

function drawEchoHaloFrame48(ctx: CanvasRenderingContext2D, accentColor: string): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Spectral violet-prismatic Echo aura around boss silhouette
  px(6, 2, 36, 2, '#9333ea');
  px(4, 4, 4, 4, '#c084fc');
  px(40, 4, 4, 4, '#c084fc');
  px(2, 12, 2, 24, '#7e22ce');
  px(44, 12, 2, 24, '#7e22ce');
  px(20, 0, 8, 2, accentColor);
  px(14, 44, 20, 2, '#a855f7');
  px(18, 46, 12, 2, accentColor);
}

function drawEchoFireGuardian48(ctx: CanvasRenderingContext2D): void {
  drawEchoHaloFrame48(ctx, '#fb923c');
  drawFireGuardian48(ctx);
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Echo crown sigil & spectral violet core flames
  px(18, 4, 12, 3, '#d946ef');
  px(21, 2, 6, 3, '#fef08a');
  px(19, 19, 10, 8, '#7e22ce');
  px(21, 21, 6, 4, '#f97316');
  px(23, 22, 2, 2, '#ffffff');
}

function drawEchoWaterGuardian48(ctx: CanvasRenderingContext2D): void {
  drawEchoHaloFrame48(ctx, '#22d3ee');
  drawWaterGuardian48(ctx);
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Echo abyssal crown & glowing vortex heart
  px(16, 4, 16, 3, '#a855f7');
  px(22, 2, 4, 3, '#67e8f9');
  px(19, 20, 10, 8, '#581c87');
  px(21, 22, 6, 4, '#06b6d4');
  px(23, 23, 2, 2, '#ffffff');
}

function drawEchoEarthGuardian48(ctx: CanvasRenderingContext2D): void {
  drawEchoHaloFrame48(ctx, '#a3e635');
  drawEarthGuardian48(ctx);
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Echo amethyst runes & fractured core
  px(16, 6, 16, 2, '#c084fc');
  px(18, 19, 12, 10, '#4c1d95');
  px(20, 21, 8, 6, '#84cc16');
  px(22, 23, 4, 2, '#fef08a');
  px(8, 22, 4, 8, '#a855f7');
  px(36, 22, 4, 8, '#a855f7');
}

function drawEchoAirGuardian48(ctx: CanvasRenderingContext2D): void {
  drawEchoHaloFrame48(ctx, '#38bdf8');
  drawAirGuardian48(ctx);
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  // Echo tempest halo & prism eye
  px(15, 3, 18, 3, '#c084fc');
  px(20, 1, 8, 2, '#e0f2fe');
  px(19, 18, 10, 8, '#6b21a8');
  px(21, 20, 6, 4, '#38bdf8');
  px(23, 21, 2, 2, '#ffffff');
}

function drawFrostLord48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Dark glacial silhouette: jagged ice crown, broad crystal mantle, armored torso & hovering frost cape
  px(12, 3, 24, 13, '#061524');
  px(4, 12, 40, 22, '#061524');
  px(2, 16, 10, 18, '#061524');
  px(36, 16, 10, 18, '#061524');
  px(12, 32, 24, 14, '#061524');

  // Towering crystalline frost crown spires
  px(13, 1, 4, 7, '#0284c7');
  px(14, 2, 2, 5, '#e0f2fe');
  px(21, 0, 6, 9, '#38bdf8');
  px(23, 1, 2, 7, '#ffffff');
  px(31, 1, 4, 7, '#0284c7');
  px(32, 2, 2, 5, '#e0f2fe');

  // Sovereign glacial helm & intense icy-cyan eyes
  px(15, 7, 18, 9, '#075985');
  px(17, 8, 14, 7, '#0284c7');
  px(17, 10, 5, 3, '#e0f2fe');
  px(18, 11, 3, 1, '#ffffff');
  px(26, 10, 5, 3, '#e0f2fe');
  px(27, 11, 3, 1, '#ffffff');

  // Spiked glacier shoulder pauldrons
  px(4, 13, 10, 9, '#0369a1');
  px(5, 14, 8, 6, '#38bdf8');
  px(6, 12, 4, 3, '#bae6fd');
  px(34, 13, 10, 9, '#0369a1');
  px(35, 14, 8, 6, '#38bdf8');
  px(38, 12, 4, 3, '#bae6fd');

  // Armored permafrost chest & radiant frost core
  px(12, 16, 24, 17, '#0c4a6e');
  px(14, 17, 20, 15, '#0369a1');
  px(18, 19, 12, 11, '#0284c7');
  px(20, 21, 8, 7, '#67e8f9');
  px(22, 23, 4, 3, '#ffffff');

  // Frozen gauntlets & crystal claws
  px(4, 22, 6, 11, '#075985');
  px(5, 24, 4, 7, '#7dd3fc');
  px(38, 22, 6, 11, '#075985');
  px(39, 24, 4, 7, '#7dd3fc');

  // Swirling blizzard robe & icicle hem
  px(14, 33, 20, 6, '#0284c7');
  px(16, 35, 16, 5, '#38bdf8');
  px(15, 40, 4, 5, '#bae6fd');
  px(22, 40, 4, 6, '#e0f2fe');
  px(29, 40, 4, 5, '#bae6fd');
}

function drawStormTitan48(ctx: CanvasRenderingContext2D): void {
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Dark storm-indigo titan silhouette: crackling lightning crown, arc-wing pauldrons, armored torso & vortex core
  px(12, 3, 24, 13, '#0e0c24');
  px(3, 10, 42, 22, '#0e0c24');
  px(1, 16, 10, 18, '#0e0c24');
  px(37, 16, 10, 18, '#0e0c24');
  px(13, 32, 22, 14, '#0e0c24');

  // Crackling golden lightning crown spires
  px(12, 1, 4, 7, '#eab308');
  px(13, 2, 2, 5, '#fef08a');
  px(21, 0, 6, 9, '#facc15');
  px(23, 1, 2, 7, '#ffffff');
  px(32, 1, 4, 7, '#eab308');
  px(33, 2, 2, 5, '#fef08a');

  // Storm-steel sovereign helm & luminous electric eyes
  px(15, 7, 18, 9, '#1e1b4b');
  px(17, 8, 14, 7, '#312e81');
  px(17, 10, 5, 3, '#facc15');
  px(18, 11, 3, 1, '#ffffff');
  px(26, 10, 5, 3, '#facc15');
  px(27, 11, 3, 1, '#ffffff');

  // Floating copper-coil & lightning-wing shoulder pauldrons
  px(3, 12, 11, 9, '#312e81');
  px(4, 13, 9, 6, '#38bdf8');
  px(5, 11, 4, 3, '#facc15');
  px(2, 17, 3, 2, '#fef08a');
  px(34, 12, 11, 9, '#312e81');
  px(35, 13, 9, 6, '#38bdf8');
  px(39, 11, 4, 3, '#facc15');
  px(43, 17, 3, 2, '#fef08a');

  // Armored thunder-plate chest & high-voltage core
  px(12, 16, 24, 17, '#1e1b4b');
  px(14, 17, 20, 15, '#3730a3');
  px(13, 16, 22, 2, '#eab308');
  px(18, 19, 12, 11, '#0284c7');
  px(20, 21, 8, 7, '#facc15');
  px(22, 23, 4, 3, '#ffffff');

  // Crackling volt gauntlets
  px(3, 22, 7, 11, '#312e81');
  px(4, 24, 5, 7, '#facc15');
  px(5, 29, 3, 3, '#ffffff');
  px(38, 22, 7, 11, '#312e81');
  px(39, 24, 5, 7, '#facc15');
  px(40, 29, 3, 3, '#ffffff');

  // Swirling supercell storm funnel base with electric arcs
  px(15, 33, 18, 5, '#312e81');
  px(17, 36, 14, 5, '#38bdf8');
  px(19, 40, 10, 4, '#facc15');
  px(21, 43, 6, 3, '#fefce8');
}

