import type Phaser from 'phaser';
import type { EntityAnimBehavior } from '../game/animationLogic';
import {
  ensureBossAnimFramesTexture,
  ensureEntityFrame2Texture,
  generateProceduralTexture,
  getProceduralIconDataUrl,
  PROCEDURAL_TEXTURE_KEYS,
  WORLD_TILE_KEYS,
  type ProceduralTextureKey,
} from './ProceduralAtlas';
import {
  getItemIconOverrideEntry,
  getItemIconOverrideUrl,
} from '../game/art/ItemIconOverrideManifest';
import {
  getEnemySpriteOverrideEntry,
  getEnemySpriteOverrideUrl,
} from '../game/art/EnemySpriteOverrideManifest';
import type { MinionTypeId, MountId, PetId } from '../data/types';
import {
  ensureAnimalSculptedFrames,
  ensureBossSculptedFrames,
  ensureEnemySculptedFrames,
  type BossSculptedFrameSet,
} from './creatureSpriteRenderer';
import {
  ensureMountSculptedFrames,
  ensurePetSculptedFrames,
} from './companionSpriteRenderer';
import { ensureMinionSculptedFrames } from './minionSpriteRenderer';
import {
  STATION_WORLD_ATLAS_HEIGHT,
  STATION_WORLD_ATLAS_WIDTH,
} from './stationSpriteRenderer';

export type AssetKey = ProceduralTextureKey;

export const ASSET_KEYS = PROCEDURAL_TEXTURE_KEYS;

export interface AssetDescriptor {
  readonly key: AssetKey;
  readonly category: 'character' | 'terrain' | 'background' | 'item';
  readonly width: number;
  readonly height: number;
}

export interface AssetPreloadReport {
  readonly keys: readonly AssetKey[];
  readonly fallbackCount: number;
}

const ASSET_MANIFEST: readonly AssetDescriptor[] = [
  { key: ASSET_KEYS.PLAYER_IDLE, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_IDLE_2, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_WALK_1, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_WALK_2, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_WALK_3, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_WALK_4, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_JUMP, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_FALL, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_ATTACK_1, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_ATTACK_2, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_CLIMB_1, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_CLIMB_2, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_SWIM_1, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_SWIM_2, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_HURT, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.PLAYER_MOUNT_SIT, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.TILE_GRASS, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DIRT, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DEEP_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LAVA_ROCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CLOUD_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SKY_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_COPPER_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_IRON_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LAVA, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WATER, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_BEDROCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_VOLCANIC_ROCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FIRE_IRON_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FIRE_CRYSTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SAND, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_OCEAN_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WATER_SILVER_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CORAL_CRYSTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ANCIENT_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_EARTH_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MOSSY_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SKY_CRYSTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TORCH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_CHEST, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WORKBENCH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FURNACE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ADVANCED_FURNACE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ANVIL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ELEMENTAL_FORGE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ALCHEMY_TABLE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LOOM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ANCIENT_ALTAR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ROOT_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ADVANCED_ANVIL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FIRE_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WATER_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_EARTH_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_AIR_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_BALANCE_GUARDIAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ANCIENT_WAYSTONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_DIRT, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_DEEP_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_LAVA_ROCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_SKY_CLOUD, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_VOLCANIC, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_OCEAN_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_ANCIENT_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_RING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VITALITY_NECKLACE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WIND_TRINKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PLANT_FIBER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_HEALING_HERB, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PLANKS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STONE_BRICK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLASS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COPPER_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_IRON_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FABRIC, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_SWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_SWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_IRON_SWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_CRYSTAL_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_HEALTH_POTION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MANA_POTION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_RESIST_POTION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOVEN_BANNER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_SPEAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_BOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_APPRENTICE_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_SHIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_CHARGED_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_STAFF_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_STAFF_ORB, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_FIREBALL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_WIND_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_FIREBALL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WATER_SHIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_STONE_SPIKES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WIND_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_BURNING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_WET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_STUNNED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_KNOCKBACK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_SLOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_POISONED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_SHIELDED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SLIME_GEL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOLF_PELT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GOBLIN_LEATHER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GOBLIN_TOOTH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SPIDER_SILK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SHADOW_ESSENCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_WATER_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_MAGMA_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_STORM_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_FOREST_SLIME, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_WOLF, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_GOBLIN, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_CAVE_SPIDER, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_FIRE_SLIME, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_WATER_ELEMENTAL, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_ROCK_GOLEM, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_WIND_FAIRY, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_SHADOW_WOLF, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_NIGHT_BAT, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_DARK_SKELETON, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_MAGMA_GOLEM, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_STORM_CREATURE, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENTITY_TRAINING_DUMMY, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ROOT_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_ROOT_FRAGMENT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GUARDIAN_BARK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GUARDIAN_HEART_CHARM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ROOT_GUARDIAN_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.BOSS_ANCIENT_ROOT_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.PROJ_BOULDER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EARTH_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_AIR_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EARTH_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_AIR_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_SILVER_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_GUARDIAN_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_SPEAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TIDAL_CHARM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EARTH_BULWARK_SHIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNTAIN_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_BOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GALE_RING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_BALANCE_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.BOSS_FIRE_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_WATER_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_EARTH_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_AIR_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.ITEM_BALANCE_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BLADE_OF_BALANCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CROWN_OF_BALANCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_DUNGEON, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TEMPLE_PILLAR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SPIKE_TRAP, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DART_TRAP, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FLAME_TRAP, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PUZZLE_RUNE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_CHEST, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_DUNGEON_KEY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_RELIC_AMULET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_STAFF_TOME, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TEMPLE_TRAPS_TOME, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_DUNGEON_RELIC_TOME, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_DOOR_CLOSED, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_DOOR_OPEN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_TABLE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_CHAIR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MASTERWORK_RING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.NPC_GUIDE, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.NPC_MERCHANT, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.NPC_BLACKSMITH, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.TILE_METEOR_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_ORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STARFALL_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.NPC_TRAVELING_MERCHANT, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.TILE_TILLED_SOIL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CAMPFIRE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_BED, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_HOE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATERING_CAN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WHEAT_SEED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CARROT_SEED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_HERB_SEED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_PEPPER_SEED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WHEAT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CARROT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_PEPPER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BAKED_BREAD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VEGETABLE_STEW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SPICY_FIRE_STEW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EXPLORER_RATION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_CHICKEN, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_COW, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CHICKEN_CRATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COW_BELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EGG, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MILK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BASIC_FISHING_ROD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ADVANCED_FISHING_ROD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FISHING_BAIT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_RIVER_TROUT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_OCEAN_PERCH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CAVE_CATFISH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOON_CARP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GOLDEN_KOI, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRILLED_FISH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FARM_OMELETTE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ECHO_FIRE_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ECHO_WATER_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ECHO_EARTH_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ECHO_AIR_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DISPLAY_PEDESTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ECHO_RESONATOR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ECHO_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ECHO_PRISM_AMULET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ECHO_BANNER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TREE_TRUNK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TREE_LEAVES, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TREE_SAPLING, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WILD_BUSH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_AXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_AXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WOODEN_PLATFORM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CLIMBING_ROPE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRAPPLING_HOOK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_FLAME_WAVE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_LAVA_BURST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_FIRE_RING_SPELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WATER_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WATER_WAVE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WHIRLPOOL_SPELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_STONE_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_ROCK_WALL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_EARTH_SHIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_AIR_LEAP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_WIND_BURST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_TORNADO_SPELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_DAGGER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EMBER_DAGGER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_GREATSWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STONE_WARHAMMER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_CROSSBOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TIDAL_GRIMOIRE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_OBSIDIAN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ENCHANTING_TABLE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_OBSIDIAN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_BUCKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_BUCKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_LAVA_BUCKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_BREATHING_POTION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.NPC_ALCHEMIST, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.NPC_MAGE, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.NPC_GUARD, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.NPC_FISHERMAN, category: 'character', width: 28, height: 44 },
  { key: ASSET_KEYS.TILE_SHOP_STALL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_FIRE_RAM, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_WATER_DEER, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_CLOUD_GOAT, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ANIMAL_CRYSTAL_BEETLE, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_RAM_BELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_DEER_HORN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CLOUD_GOAT_FLUTE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CRYSTAL_BEETLE_JAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EMBER_WOOL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_AQUA_DEW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CLOUD_FLEECE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PRISM_DUST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ELEMENTAL_CLOAK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ELIXIR_OF_RENEWAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SNOW_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ICE_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FROST_IRON_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FROST_CRYSTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_FROST, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_IRON_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_BERRY_SEED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_BERRY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_SORBET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLACIER_PIKE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROSTBITE_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLACIER_BOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_RING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_ICE_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_FROST_NOVA, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_GLACIER_LANCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_BLIZZARD_AURA, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_CHILLED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_FROZEN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ICE_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_GLACIER_LANCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_FROST_SLIME, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_FROST_WOLF, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_ICE_WRAITH, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_GLACIER_SENTINEL, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FROST_LORD_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_ESSENCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_LORD_SCEPTER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLACIER_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PERMAFROST_TRINKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_EDGE_TOP, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_EDGE_RIGHT, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_EDGE_BOTTOM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_EDGE_LEFT, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_CORNER_TL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_CORNER_TR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_CORNER_BL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_CORNER_BR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.AUTOTILE_INNER_AO, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.BOSS_LORD_OF_ANCIENT_BALANCE, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_ECHO_FIRE_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_ECHO_WATER_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_ECHO_EARTH_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_ECHO_AIR_GUARDIAN, category: 'character', width: 48, height: 48 },
  { key: ASSET_KEYS.BOSS_FROST_LORD, category: 'character', width: 48, height: 48 },
  // v1.8.0 6th Element: Lightning (Yıldırım)
  { key: ASSET_KEYS.TILE_STORM_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_THUNDER_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LIGHTNING_CRYSTAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_COPPER_COIL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_STORM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOLT_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOLT_SPEAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_GREATSWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_THUNDER_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOLT_RING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_SPARK_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_CHAIN_LIGHTNING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_THUNDER_STRIKE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.SPELL_STATIC_FIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.STATUS_SHOCKED, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SPARK_BOLT, category: 'item', width: 16, height: 16 },
  // v1.8.1 Lightning Enemies, Trophy, Boss Items & Storm Titan
  { key: ASSET_KEYS.ENEMY_SPARK_SLIME, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_STORM_HAWK, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_VOLT_SENTINEL, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_TEMPEST_COLOSSUS, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_STORM_TITAN_TROPHY, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOLT_ESSENCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_SEAL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_TITAN_HAMMER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TEMPEST_PLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_LIGHTNING_CONDUIT_TRINKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.BOSS_STORM_TITAN, category: 'character', width: 48, height: 48 },
  // v1.9.0 Mechanical Workbench, Circuits, Switches & Wiring Tools
  { key: ASSET_KEYS.TILE_MECHANICAL_WORKBENCH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WALL_LEVER_OFF, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WALL_LEVER_ON, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PRESSURE_PLATE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TIMER_SWITCH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MECHANICAL_LAMP_OFF, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MECHANICAL_LAMP_ON, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MECHANICAL_BRIDGE_SOLID, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MECHANICAL_BRIDGE_OPEN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COPPER_WRENCH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WIRE_CUTTER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COPPER_WIRE, category: 'item', width: 16, height: 16 },
  // v2.0.0 Jewelcrafting Table, Ancient Forge & 6 Cut Elemental Gems
  { key: ASSET_KEYS.TILE_JEWELCRAFTING_TABLE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ANCIENT_FORGE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_RUBY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WATER_SAPPHIRE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_EARTH_EMERALD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_AIR_TOPAZ, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_DIAMOND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_LIGHTNING_CITRINE, category: 'item', width: 16, height: 16 },
  // v2.1.0 Multi-Floor Puzzle & Ambush Dungeon Tiles
  { key: ASSET_KEYS.TILE_CRACKED_DUNGEON_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_SPIKES, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ELEMENT_RUNE_SEAL, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_VAULT_GATE_CLOSED, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_VAULT_GATE_OPEN, category: 'terrain', width: 16, height: 16 },
  // v2.5.0 Rich Biome Surface Flora, Trees, Cave Decor & Underground Enemies
  { key: ASSET_KEYS.TILE_WILD_FLOWER_RED, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WILD_FLOWER_BLUE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TALL_GRASS, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FOREST_MUSHROOM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MOSSY_ROCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ASH_TREE_TRUNK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ASH_TREE_LEAVES, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_EMBER_BLOOM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_VOLCANIC_SPIRE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PINE_TREE_TRUNK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PINE_TREE_LEAVES, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ICE_SPIRE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_FROST_SHRUB, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PALM_TREE_TRUNK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PALM_TREE_LEAVES, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_COASTAL_REEDS, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_COBWEB, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_STALACTITE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_STALAGMITE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_GLOWING_MUSHROOM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CRYSTAL_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_CAVE_BAT, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_CAVERN_SPIDER, category: 'character', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_CRYSTAL_GOLEM, category: 'character', width: 16, height: 16 },
  // v2.6.0 Biome Woods, Saplings, Planks, Gold Ore, Pickaxe Tiers & Mystery Dungeon Gates/Keys
  { key: ASSET_KEYS.TILE_ASH_SAPLING, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PINE_SAPLING, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PALM_SAPLING, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ASH_PLANK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PINE_PLANK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_PALM_PLANK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_GOLD_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LOCKED_TEMPLE_DOOR_CLOSED, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LOCKED_TEMPLE_DOOR_OPEN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_LOCKED_BOSS_CHEST, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ASH_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PINE_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PALM_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ASH_WOOD_SWORD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ASH_WOOD_ARMOR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PINE_WOOD_BOW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PINE_WOOD_ARMOR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PALM_WOOD_SPEAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PALM_WOOD_ARMOR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GOLD_INGOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STONE_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COPPER_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GOLD_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FROST_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOLT_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_PICKAXE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ANCIENT_TEMPLE_KEY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOSS_VAULT_KEY, category: 'item', width: 16, height: 16 },
  // v2.7.0 Tinkerer's Workshop & 16 Terraria-Style Accessories
  { key: ASSET_KEYS.TILE_TINKERER_WORKBENCH, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WIND_BOOTS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CLOUD_BOTTLE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FEATHER_HORSESHOE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CLIMBING_CLAWS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MINER_GOGGLES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_REGEN_BAND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MANA_BAND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_OBSIDIAN_SKULL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_COBALT_EMBLEM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MAGNET_CHARM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STORM_BOOTS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SKYWALKER_BOOTS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNTAINEER_GEAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_HARMONY_BAND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_OBSIDIAN_EMBLEM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SPELUNKER_CHARM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_ROOT_HEART, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_TEMPEST_CREST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_BALANCE_CORE, category: 'item', width: 16, height: 16 },
  // v3.0.0 Fire Catalyst Staff & 8 Elemental Grimoires
  { key: ASSET_KEYS.ITEM_FIRE_CATALYST_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_FIRE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_WATER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_EARTH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_AIR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_FROST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_LIGHTNING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_METEOR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GRIMOIRE_TEMPEST, category: 'item', width: 16, height: 16 },
  // v3.3.0 5 Light-Emitting Companion Pets & 4 Traversal Mounts
  { key: ASSET_KEYS.ITEM_PET_EMBER_WISP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PET_FROST_SPRITE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PET_FOREST_OWL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PET_CRYSTAL_BEETLE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PET_ANCIENT_LANTERN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNT_FOREST_STAG, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNT_EMBER_HOUND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNT_FROST_WOLF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNT_CLOUD_GLIDER, category: 'item', width: 16, height: 16 },
  // v3.4.0 Combat Variety Weapons, Special Arrows & Projectiles
  { key: ASSET_KEYS.ITEM_BOOMERANG_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOOMERANG_FROST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOOMERANG_EMBER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_YOYO_IRON, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_YOYO_OBSIDIAN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_YOYO_TEMPEST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SUMMON_SLIME_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SUMMON_EMBER_IMP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SUMMON_STORM_RAVEN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ARROW_FIRE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ARROW_FROST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ARROW_PIERCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ARROW_LIGHTNING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_BOOMERANG_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_BOOMERANG_FROST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_BOOMERANG_EMBER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_YOYO_IRON, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_YOYO_OBSIDIAN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_YOYO_TEMPEST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ARROW_FIRE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ARROW_FROST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ARROW_PIERCE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ARROW_LIGHTNING, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ASH_WOOD_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ASH_WOOD_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PINE_WOOD_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PINE_WOOD_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PALM_WOOD_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PALM_WOOD_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_GUARDIAN_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FIRE_GUARDIAN_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TIDAL_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TIDAL_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TIDAL_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNTAIN_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MOUNTAIN_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GALE_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GALE_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GALE_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLACIER_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TEMPEST_HELM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TEMPEST_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ELEMENTAL_HOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ELEMENTAL_GREAVES, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BALANCE_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BALANCE_GREAVES, category: 'item', width: 16, height: 16 },
  // v3.5.0 — World Events, Meteor Crater Ore, 6 Event Enemies & Gear
  { key: ASSET_KEYS.TILE_METEOR_ORE_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_BLOOD_SLIME, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_BLOOD_STALKER, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_EMBER_RAIDER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_FROST_LANCER, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_STORM_ACOLYTE, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_METEOR_HEAD, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ITEM_METEOR_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BLOOD_SHARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BLOOD_MOON_SIGIL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_INVASION_BANNER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_CALLER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_LEGGINGS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_METEOR_CATALYST_STAFF, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CRIMSON_FANG_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_INVASION_EMBLEM, category: 'item', width: 16, height: 16 },
  // v3.6.0 — Base Defense Turrets, Display Stands & Base Decor
  { key: ASSET_KEYS.TILE_TURRET_ARROW, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TURRET_FLAME, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_TURRET_STORM, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ARMOR_MANNEQUIN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_WEAPON_RACK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CHANDELIER_IRON, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_BOOKSHELF_ORNATE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_VICTORY_BANNER, category: 'terrain', width: 16, height: 16 },
  // v3.7.1 — Backpacks, Ore/Herb Pouches & Dimensional Linked Chest Bag
  { key: ASSET_KEYS.ITEM_BACKPACK_SMALL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BACKPACK_MEDIUM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BACKPACK_LARGE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BAG_ORE_POUCH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BAG_HERB_POUCH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BAG_LINKED_CHEST, category: 'item', width: 16, height: 16 },
  // v3.7.2 — Natural Geology Blocks, Decorative Bricks & Lively Cave Enemies
  { key: ASSET_KEYS.TILE_CLAY_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_GRAVEL_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_GRANITE_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MARBLE_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SLATE_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CLAY_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_MARBLE_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_GRANITE_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_SKELETON_MINER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_ROCK_BEETLE, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_GLOW_SHROOM_FIEND, category: 'character', width: 24, height: 24 },
  // v3.9.0 — Enriched Sky Islands, Active Fishing, Crates, Boss-Prep Meals & Sky Enemies
  { key: ASSET_KEYS.TILE_SUNPLATE_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SKY_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SKY_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STARFURY_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_SKY_WING_CHARM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WOODEN_FISHING_ROD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_IRON_FISHING_ROD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SKY_FISHING_ROD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FISH_FOREST_CARP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FISH_FROST_TROUT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FISH_CAVE_BLINDFISH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_FISH_SKY_KOI, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CRATE_WOOD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_CRATE_GOLDEN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MEAL_GRILLED_CARP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MEAL_FROST_STEW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MEAL_CAVE_SKEWER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_MEAL_SKY_FEAST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_STARFURY_STAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_FEATHER_DART, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_SKY_HARPY, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_CLOUD_WYVERN_MINI, category: 'character', width: 28, height: 24 },
  // v4.1.0 — 16 Monster-Specific Rare Signature Drops & Projectiles
  { key: ASSET_KEYS.ITEM_HELMET_MINER_LAMP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_CARAPACE_SHIELD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_ECHO_BELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_GEL_BOOTS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_WOLF_FANG, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_THIEF_POUCH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_NIGHT_LOCKET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STAFF_SPORE_BLOOM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_HARPY_CLOAK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SWORD_WIND_FANG, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PICKAXE_BONE_CLAW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_MAGMA_SIGNET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOW_FROSTBITE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SPEAR_TIDE_TRIDENT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_YOYO_STATIC_SPARK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_METEOR_HEART, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SPORE_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_WIND_FANG_SLASH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_YOYO_STATIC_SPARK, category: 'item', width: 16, height: 16 },
  // v4.2.0 — Outer Realms Blocks, Walls, Ores, Bars, Armor Sets, Gear, Enemies & Projectiles
  { key: ASSET_KEYS.TILE_VOID_STONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ASTRAL_CRYSTAL_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_VOID_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_CRIMSON_SANDSTONE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SUN_RUIN_BRICK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SOLARIUM_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_VOID, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_CRIMSON_RUIN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOID_ORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOID_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SOLARIUM_ORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SOLARIUM_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOID_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOID_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_VOID_LEGGINGS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SOLARIUM_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SOLARIUM_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SOLARIUM_LEGGINGS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PICKAXE_VOID, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STAFF_ASTRAL_RIFT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SWORD_SOLARIUM_BLADE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOW_CRIMSON_SUN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_VOID_BLINK_BAND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_SOLAR_AEGIS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_VOID_RIFT_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SOLARIUM_WAVE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SUN_PIERCE_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_CRIMSON_BEAM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_VOID_STALKER, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_ASTRAL_WISP, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_RIFT_GOLEM, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_SUN_SENTINEL, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_DUNE_SCORPION, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_SCARLET_WRAITH, category: 'character', width: 24, height: 24 },
  // v4.2.1 — Outer Realm Bosses, Seals, Trophies, Legendary Weapons, Expert Relics & Projectiles
  { key: ASSET_KEYS.BOSS_VOID_EYE_DEVOURER, category: 'character', width: 64, height: 64 },
  { key: ASSET_KEYS.BOSS_CRIMSON_PHARAOH, category: 'character', width: 64, height: 64 },
  { key: ASSET_KEYS.ITEM_SEAL_VOID_EYE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SEAL_CRIMSON_PHARAOH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TROPHY_VOID_EYE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TROPHY_CRIMSON_PHARAOH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STAFF_VOID_SINGULARITY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BLADE_SOLAR_ECLIPSE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_VOID_IRIS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_SOLAR_CROWN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_VOID_SINGULARITY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SOLAR_ECLIPSE_WAVE, category: 'item', width: 16, height: 16 },
  // v4.3.0 — Deep Abyss (Kara Uçurum) Blocks, Wall, Ores, Bars, Armor, Gear, Enemies, Boss & Projectiles
  { key: ASSET_KEYS.TILE_ABYSS_BASALT, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_OBSIDIAN_SLATE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ETHER_POOL_BLOCK, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_SHADOW_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_ABYSS_CORE_ORE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.WALL_ABYSS, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SHADOW_ORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SHADOW_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ABYSS_CORE_ORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ABYSS_CORE_BAR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ABYSS_HELMET, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ABYSS_CHESTPLATE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ABYSS_LEGGINGS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_PICKAXE_ABYSS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SCYTHE_ABYSS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SEAL_ABYSS_SOVEREIGN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TROPHY_ABYSS_SOVEREIGN, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GREATSWORD_ABYSS_REND, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_ABYSS_VEIL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_OBSIDIAN_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EXPERT_ABYSS_HEART, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_ABYSS_CRAWLER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_ETHER_WISP, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_VOID_REAPER, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_ABYSSAL_COLOSSUS, category: 'character', width: 32, height: 32 },
  { key: ASSET_KEYS.BOSS_ABYSS_SOVEREIGN, category: 'character', width: 64, height: 64 },
  { key: ASSET_KEYS.PROJ_ABYSS_CRESCENT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ABYSS_REND_WAVE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ETHER_WISP_ORB, category: 'item', width: 16, height: 16 },
  // v4.4.0 — Biome Dungeons: Seal Gate, Mini-Boss Altar, 5 Keys, 12 Relics, 6 Mini-Bosses & Projectiles
  { key: ASSET_KEYS.TILE_DUNGEON_SEAL_GATE, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_SEAL_GATE_OPEN, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.TILE_DUNGEON_MINIBOSS_ALTAR, category: 'terrain', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_KEY_FROST_DUNGEON, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_KEY_TIDE_DUNGEON, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_KEY_ASH_DUNGEON, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_KEY_VOID_VAULT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_KEY_SOLAR_TOMB, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_WHIP_BRIAR_VINE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_MOSS_HEART, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_LANCE_GLACIER_PIERCER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_FROST_MIRROR, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_TOME_ABYSSAL_SURGE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_PEARL_GILL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_HAMMER_FORGE_BREAKER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_EMBER_ANVIL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOW_ASTRAL_WEAVER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_RIFT_COMPASS, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_GLAIVE_SUN_PHALANX, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_SCARAB_CREST, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_ROOT_GOLEM, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_FROST_KNIGHT, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_TIDE_WARDEN, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_EMBER_SMITH, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_VOID_WARDEN, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_MINIBOSS_SOLAR_COMMANDER, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.PROJ_TIDAL_SURGE_WAVE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ASTRAL_HOMING_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_SOLAR_PHALANX_SPARK, category: 'item', width: 16, height: 16 },
  // v4.5.0 — 8 Signature Drops, 7 Biome Potions, 14 New Biome Enemies & 7 Projectiles
  { key: ASSET_KEYS.ITEM_ACC_BRIAR_BUCKLER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_BOW_CRYSTAL_RAIL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_CORAL_SHELL, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_STAFF_FROST_BEAM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_ACC_MAGMA_SPLIT_CORE, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_DAGGER_ASH_BLINK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_RIFLE_ASTRAL_PRISM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_SPEAR_PHALANX_BASTION, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_FOREST_SAP, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_FROST_WARMTH, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_TIDE_SWIFT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_VOLCANIC_WARD, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_ASTRAL_FEATHER, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_SOLAR_FURY, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ITEM_POTION_ABYSS_SIGHT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.ENEMY_BRIAR_SHIELDBEARER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_CANOPY_STALKER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_GRANITE_BULWARK, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_CRYSTAL_LANCER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_CORAL_CRAB_GUARD, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_ABYSSAL_JELLY, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_FROST_SNIPER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_ICICLE_AMBUSHER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_MAGMA_SPLITTER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_ASH_ASSASSIN, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_VOID_PRISM_SNIPER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_RIFT_FLANKER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.ENEMY_PHALANX_SHIELD_GUARD, category: 'character', width: 28, height: 28 },
  { key: ASSET_KEYS.ENEMY_ABYSS_ETHER_BOMBER, category: 'character', width: 24, height: 24 },
  { key: ASSET_KEYS.PROJ_CRYSTAL_RAIL_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_FROST_BEAM_BOLT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_ASTRAL_PRISM_SHOT, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_MAGMA_SPLIT_SPARK, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_CRYSTAL_LANCER_BEAM, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_FROST_SNIPER_ARROW, category: 'item', width: 16, height: 16 },
  { key: ASSET_KEYS.PROJ_VOID_PRISM_BEAM, category: 'item', width: 16, height: 16 },
  {
    key: ASSET_KEYS.WORLD_TILE_ATLAS,
    category: 'terrain',
    width: WORLD_TILE_KEYS.length * 16,
    height: 16,
  },
  {
    key: ASSET_KEYS.STATION_WORLD_ATLAS,
    category: 'terrain',
    width: STATION_WORLD_ATLAS_WIDTH,
    height: STATION_WORLD_ATLAS_HEIGHT,
  },
  { key: ASSET_KEYS.BG_SKY, category: 'background', width: 16, height: 256 },
  { key: ASSET_KEYS.BG_STARS, category: 'background', width: 128, height: 96 },
  { key: ASSET_KEYS.BG_CLOUDS, category: 'background', width: 512, height: 96 },
  { key: ASSET_KEYS.BG_MOUNTAINS, category: 'background', width: 128, height: 160 },
  { key: ASSET_KEYS.BG_HILLS, category: 'background', width: 96, height: 160 },
  { key: ASSET_KEYS.BG_FOREST_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_FOREST_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_VOLCANIC_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_VOLCANIC_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_COAST_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_COAST_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_HIGHLANDS_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_HIGHLANDS_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_SKY_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_SKY_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_FROST_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_FROST_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_STORM_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_STORM_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_VOID_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_VOID_MID, category: 'background', width: 512, height: 180 },
  { key: ASSET_KEYS.BG_CRIMSON_FAR, category: 'background', width: 512, height: 200 },
  { key: ASSET_KEYS.BG_CRIMSON_MID, category: 'background', width: 512, height: 180 },
];

const VALID_ASSET_KEYS = new Set<string>(ASSET_MANIFEST.map((entry) => entry.key));

export class AssetRegistry {
  private readonly fallbackKeys = new Set<AssetKey>();
  private readonly failedItemIconKeys = new Set<string>();

  public getManifest(): readonly AssetDescriptor[] {
    return ASSET_MANIFEST;
  }

  public preloadAll(scene: Phaser.Scene): AssetPreloadReport {
    this.fallbackKeys.clear();
    const loadedKeys: AssetKey[] = [];

    for (const entry of ASSET_MANIFEST) {
      if (!scene.textures.exists(entry.key)) {
        const created = generateProceduralTexture(scene, entry.key);
        if (created) {
          this.fallbackKeys.add(entry.key);
        }
      }
      loadedKeys.push(entry.key);
    }

    return {
      keys: loadedKeys,
      fallbackCount: this.fallbackKeys.size,
    };
  }

  public ensureTexture(scene: Phaser.Scene, key: AssetKey): AssetKey {
    if (!scene.textures.exists(key)) {
      const created = generateProceduralTexture(scene, key);
      if (created) {
        this.fallbackKeys.add(key);
      }
    }
    return key;
  }

  public ensureIconTexture(scene: Phaser.Scene, iconKey: string): AssetKey {
    const resolvedKey: AssetKey = VALID_ASSET_KEYS.has(iconKey)
      ? (iconKey as AssetKey)
      : ASSET_KEYS.TILE_DIRT;
    return this.ensureTexture(scene, resolvedKey);
  }

  public getIconDataUrl(iconKey: string): string | null {
    const itemOverrideUrl = getItemIconOverrideUrl(iconKey, this.failedItemIconKeys);
    if (itemOverrideUrl) {
      return itemOverrideUrl;
    }
    const enemyOverrideUrl = getEnemySpriteOverrideUrl(iconKey, this.failedItemIconKeys);
    if (enemyOverrideUrl) {
      return enemyOverrideUrl;
    }
    return getProceduralIconDataUrl(iconKey);
  }

  public getProceduralIconFallbackUrl(iconKey: string): string | null {
    return getProceduralIconDataUrl(iconKey);
  }

  public markIconOverrideFailed(iconKey: string): void {
    const itemEntry = getItemIconOverrideEntry(iconKey);
    if (itemEntry) {
      this.failedItemIconKeys.add(itemEntry.iconKey);
      this.failedItemIconKeys.add(itemEntry.itemId);
      return;
    }
    const enemyEntry = getEnemySpriteOverrideEntry(iconKey);
    if (enemyEntry) {
      this.failedItemIconKeys.add(enemyEntry.spriteKey);
      this.failedItemIconKeys.add(enemyEntry.enemyId);
      this.failedItemIconKeys.add(enemyEntry.phaserTextureKey);
      return;
    }
    this.failedItemIconKeys.add(iconKey);
  }

  public handleIconImgError(iconKey: string, img: HTMLImageElement): void {
    this.markIconOverrideFailed(iconKey);
    if (img.dataset.fallbackApplied === '1') {
      return;
    }
    img.dataset.fallbackApplied = '1';
    const fallbackUrl = this.getProceduralIconFallbackUrl(iconKey);
    if (fallbackUrl) {
      img.src = fallbackUrl;
    } else {
      img.style.visibility = 'hidden';
    }
  }

  public ensureEntityFrame2(
    scene: Phaser.Scene,
    baseKey: string,
    behavior: EntityAnimBehavior
  ): string {
    return ensureEntityFrame2Texture(scene, baseKey, behavior);
  }

  public ensureBossAnimFrames(
    scene: Phaser.Scene,
    baseKey: string,
    accentHex?: string
  ): { readonly f0: string; readonly f1: string; readonly f2: string } {
    return ensureBossAnimFramesTexture(scene, baseKey, accentHex);
  }

  public ensureEnemyFrames4(
    scene: Phaser.Scene,
    baseKey: string
  ): readonly [string, string, string, string] {
    return (
      ensureEnemySculptedFrames(scene, baseKey) ?? [baseKey, baseKey, baseKey, baseKey]
    );
  }

  public ensureAnimalFrames4(
    scene: Phaser.Scene,
    baseKey: string
  ): readonly [string, string, string, string] {
    return (
      ensureAnimalSculptedFrames(scene, baseKey) ?? [baseKey, baseKey, baseKey, baseKey]
    );
  }

  public ensureBossFrames4(
    scene: Phaser.Scene,
    baseKey: string
  ): BossSculptedFrameSet | null {
    return ensureBossSculptedFrames(scene, baseKey);
  }

  public ensurePetFrames4(
    scene: Phaser.Scene,
    petId: PetId
  ): readonly [string, string, string, string] {
    return ensurePetSculptedFrames(scene, petId);
  }

  public ensureMountFrames4(
    scene: Phaser.Scene,
    mountId: MountId
  ): readonly [string, string, string, string] {
    return ensureMountSculptedFrames(scene, mountId);
  }

  public ensureMinionFrames4(
    scene: Phaser.Scene,
    minionType: MinionTypeId
  ): readonly [string, string, string, string] {
    return ensureMinionSculptedFrames(scene, minionType);
  }

  public isUsingFallback(key: AssetKey): boolean {
    return this.fallbackKeys.has(key);
  }
}

export const assetRegistry = new AssetRegistry();
