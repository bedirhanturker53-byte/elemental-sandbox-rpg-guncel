import { getAllBiomes } from './ElementRegistry';
import { ECHO_BOSS_IDS, FROST_LORD_ID, STORM_TITAN_ID, getAllBosses } from './BossRegistry';
import { getAllCrops } from './CropRegistry';
import { getAllEnemies } from './EnemyRegistry';
import { getAllFish } from './FishRegistry';
import { getItemById } from './ItemRegistry';
import { getAllRecipes } from './RecipeRegistry';
import type {
  BiomeId,
  CollectionCategoryId,
  CollectionCategoryMeta,
  CollectionEntryDef,
  PlayerTitleDef,
} from './types';

export const COLLECTION_CATEGORIES: readonly CollectionCategoryMeta[] = Object.freeze([
  Object.freeze({
    id: 'biome',
    name: 'Biyomlar',
    shortName: 'Biyom',
    description: 'Dünyadaki 7 element biyomunu keşfet.',
    accentHex: '#22c55e',
  }),
  Object.freeze({
    id: 'ore',
    name: 'Madenler & Kristaller',
    shortName: 'Maden',
    description: 'Yeraltı ve gökyüzündeki tüm cevher ve kristalleri topla.',
    accentHex: '#f59e0b',
  }),
  Object.freeze({
    id: 'plant',
    name: 'Bitkiler & Mahsuller',
    shortName: 'Bitki',
    description: 'Tarlada yetiştirilen tüm mahsul ve şifalı bitkileri hasat et.',
    accentHex: '#84cc16',
  }),
  Object.freeze({
    id: 'fish',
    name: 'Balıklar',
    shortName: 'Balık',
    description: 'Nehir, kıyı ve mağara sularından tüm balık türlerini yakala.',
    accentHex: '#06b6d4',
  }),
  Object.freeze({
    id: 'enemy',
    name: 'Düşmanlar',
    shortName: 'Düşman',
    description: '65 düşman türünü yenerek yaratık ansiklopedisini tamamla.',
    accentHex: '#ef4444',
  }),
  Object.freeze({
    id: 'boss',
    name: 'Bosslar & Yankılar',
    shortName: 'Boss',
    description: '15 ana, Yankı, Dış Diyar ve Kara Uçurum bossunu yenerek tüm zafer kaydını doldur.',
    accentHex: '#a855f7',
  }),
  Object.freeze({
    id: 'recipe',
    name: 'Üretim Tarifleri',
    shortName: 'Tarif',
    description: 'Keşfedilen ve öğrenilen tüm üretim tarifleri.',
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'rare_item',
    name: 'Nadir Eşyalar & Kupalar',
    shortName: 'Nadir',
    description: 'Boss kupaları, kadim yadigârlar ve mitik ödüller.',
    accentHex: '#facc15',
  }),
  Object.freeze({
    id: 'structure',
    name: 'Yapılar & Tapınaklar',
    shortName: 'Yapı',
    description: 'Kadim Mahzen, 4 Element Tapınağı, Buzul Sığınağı ve Fırtına Kulesini keşfet.',
    accentHex: '#fb923c',
  }),
]);

export const COLLECTION_CATEGORY_ORDER: readonly CollectionCategoryId[] = Object.freeze(
  COLLECTION_CATEGORIES.map((c) => c.id)
);

const BIOME_ICON_MAP: Readonly<Record<BiomeId, string>> = Object.freeze({
  starter_forest: 'tile_grass',
  fire_volcanic: 'tile_volcanic_rock',
  water_coast: 'tile_sand',
  earth_highlands: 'tile_ancient_stone',
  air_sky: 'tile_cloud_block',
  frost_glacier: 'tile_snow_block',
  storm_peaks: 'tile_storm_stone',
  void_rift: 'tile_void_stone',
  crimson_ruins: 'tile_crimson_sandstone',
});

const ORE_ITEM_IDS = Object.freeze([
  'copper_ore',
  'iron_ore',
  'fire_iron_ore',
  'water_silver_ore',
  'earth_ore',
  'fire_crystal',
  'coral_crystal',
  'sky_crystal',
  'meteor_ore',
  // v1.6.0 Frost Ores & Crystals
  'frost_iron_ore',
  'frost_crystal',
  // v1.8.0 Lightning Ores & Crystals
  'thunder_ore',
  'lightning_crystal',
  // v3.9.0 Sky Island Ore
  'sky_ore',
  // v4.2.0 Outer Realms Ores
  'void_ore',
  'solarium_ore',
  // v4.3.0 Deep Abyss Ores
  'shadow_ore',
  'abyss_core_ore',
] as const);

const RARE_ITEM_IDS = Object.freeze([
  'ancient_crystal_staff',
  'root_guardian_trophy',
  'fire_guardian_trophy',
  'water_guardian_trophy',
  'earth_guardian_trophy',
  'air_guardian_trophy',
  'balance_guardian_trophy',
  'relic_amulet',
  'starfall_blade',
  'echo_resonator',
  'echo_shard',
  'echo_fire_trophy',
  'echo_water_trophy',
  'echo_earth_trophy',
  'echo_air_trophy',
  'echo_prism_amulet',
  'echo_banner',
  // v1.5.0 Fantasy Elemental Animal Products & Crafted Relics
  'ember_wool',
  'aqua_dew',
  'cloud_fleece',
  'prism_dust',
  'elemental_cloak',
  'elixir_of_renewal',
  // v1.6.0 Frost Weapons, Armor & Accessories
  'frostbite_blade',
  'glacier_bow',
  'frost_helm',
  'frost_ring',
  // v1.6.1 Frost Lord & Glacial Expansion Relics
  'frost_essence',
  'frost_core',
  'frost_lord_trophy',
  'frost_lord_scepter',
  'glacier_chestplate',
  'permafrost_trinket',
  // v1.8.0 Lightning Equipment & Copper Coil
  'copper_coil',
  'volt_spear',
  'storm_greatsword',
  'thunder_staff',
  'volt_ring',
  // v1.8.1 Storm Titan & Lightning Expansion Relics
  'volt_essence',
  'storm_core',
  'storm_titan_trophy',
  'storm_titan_hammer',
  'tempest_plate',
  'lightning_conduit_trinket',
  // v2.0.0 Cut Elemental Gems
  'fire_ruby',
  'water_sapphire',
  'earth_emerald',
  'air_topaz',
  'frost_diamond',
  'lightning_citrine',
  // v2.7.0 Terraria-Style Base & Combined Accessories
  'wind_boots',
  'cloud_bottle',
  'feather_horseshoe',
  'climbing_claws',
  'miner_goggles',
  'regen_band',
  'mana_band',
  'obsidian_skull',
  'cobalt_emblem',
  'magnet_charm',
  'storm_boots',
  'skywalker_boots',
  'mountaineer_gear',
  'harmony_band',
  'obsidian_emblem',
  'spelunker_charm',
  // v3.0.0 Fire Catalyst Staff & 8 Elemental Grimoires
  'fire_catalyst_staff',
  'grimoire_fire',
  'grimoire_water',
  'grimoire_earth',
  'grimoire_air',
  'grimoire_frost',
  'grimoire_lightning',
  'grimoire_meteor',
  'grimoire_tempest',
  // v3.3.0 5 Light-Emitting Companion Pets & 4 Traversal Mounts
  'pet_ember_wisp',
  'pet_frost_sprite',
  'pet_forest_owl',
  'pet_crystal_beetle',
  'pet_ancient_lantern',
  'mount_forest_stag',
  'mount_ember_hound',
  'mount_frost_wolf',
  'mount_cloud_glider',
  // v3.4.0 Combat Variety Rare & Epic Weapons
  'boomerang_frost',
  'boomerang_ember',
  'yoyo_obsidian',
  'yoyo_tempest',
  'summon_slime_staff',
  'summon_ember_imp',
  'summon_storm_raven',
  // v3.4.2 Complete 3/3 Armor Set Pieces (Epic / Legendary / Mythic)
  'fire_guardian_chestplate',
  'fire_guardian_greaves',
  'tidal_helm',
  'tidal_chestplate',
  'tidal_greaves',
  'mountain_helm',
  'mountain_greaves',
  'gale_helm',
  'gale_chestplate',
  'gale_greaves',
  'glacier_greaves',
  'tempest_helm',
  'tempest_greaves',
  'elemental_hood',
  'elemental_greaves',
  'balance_chestplate',
  'balance_greaves',
  // v3.5.0 World Events, Invasions & Meteor Gear
  'blood_shard',
  'blood_moon_sigil',
  'invasion_banner',
  'meteor_caller',
  'meteor_helmet',
  'meteor_chestplate',
  'meteor_leggings',
  'meteor_blade',
  'meteor_catalyst_staff',
  'crimson_fang_blade',
  'invasion_emblem',
  // v3.9.0 Enriched Sky Islands & Fishing Relics
  'starfury_blade',
  'acc_sky_wing_charm',
  'sky_fishing_rod',
  // v4.2.0 Outer Realms Gear & Signature Drops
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
  // v4.2.1 Outer Realm Boss Trophies, Legendary Weapons & Expert Relics
  'trophy_void_eye',
  'trophy_crimson_pharaoh',
  'staff_void_singularity',
  'blade_solar_eclipse',
  'acc_expert_void_iris',
  'acc_expert_solar_crown',
  // v4.3.0 Deep Abyss Armor, Weapons, Signature Drops, 15th Boss Trophy & Expert Relic
  'abyss_helmet',
  'abyss_chestplate',
  'abyss_leggings',
  'pickaxe_abyss',
  'scythe_abyss',
  'trophy_abyss_sovereign',
  'greatsword_abyss_rend',
  'acc_abyss_veil',
  'acc_obsidian_core',
  'acc_expert_abyss_heart',
  // v4.4.0 12 Non-Craftable Biome Dungeon Relics
  'whip_briar_vine',
  'acc_moss_heart',
  'lance_glacier_piercer',
  'acc_frost_mirror',
  'tome_abyssal_surge',
  'acc_pearl_gill',
  'hammer_forge_breaker',
  'acc_ember_anvil',
  'bow_astral_weaver',
  'acc_rift_compass',
  'glaive_sun_phalanx',
  'acc_scarab_crest',
  // v4.5.0 8 New Monster-Specific Signature Drops
  'acc_briar_buckler',
  'bow_crystal_rail',
  'acc_coral_shell',
  'staff_frost_beam',
  'acc_magma_split_core',
  'dagger_ash_blink',
  'rifle_astral_prism',
  'spear_phalanx_bastion',
] as const);

const STRUCTURE_SPECS = Object.freeze([
  Object.freeze({
    id: 'dungeon_ancient_crypt',
    name: 'Kadim Mahzen',
    hint: 'Başlangıç Ormanı yeraltında gizli Kadim Mahzeni keşfet.',
    iconKey: 'tile_dungeon_brick',
    rarity: 'rare' as const,
    accentHex: '#94a3b8',
  }),
  Object.freeze({
    id: 'dungeon_fire_temple',
    name: 'Ateş Tapınağı',
    hint: 'Ateş Volkanik biyomu altında Ateş Tapınağını keşfet.',
    iconKey: 'tile_fire_crystal',
    rarity: 'epic' as const,
    accentHex: '#f97316',
  }),
  Object.freeze({
    id: 'dungeon_water_temple',
    name: 'Su Tapınağı',
    hint: 'Su Kıyısı biyomu altında Su Tapınağını keşfet.',
    iconKey: 'tile_coral_crystal',
    rarity: 'epic' as const,
    accentHex: '#06b6d4',
  }),
  Object.freeze({
    id: 'dungeon_earth_temple',
    name: 'Toprak Tapınağı',
    hint: 'Toprak Dağlık biyomu derinliklerinde Toprak Tapınağını keşfet.',
    iconKey: 'tile_earth_ore',
    rarity: 'epic' as const,
    accentHex: '#84cc16',
  }),
  Object.freeze({
    id: 'dungeon_air_temple',
    name: 'Hava Tapınağı',
    hint: 'Hava Gökyüzü bölgesinde Hava Tapınağını keşfet.',
    iconKey: 'tile_sky_crystal',
    rarity: 'epic' as const,
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'frost_sanctum',
    name: 'Buzul Sığınağı',
    hint: 'Buzul Vadisi yeraltındaki parıldayan Buzul Sığınağını keşfet.',
    iconKey: 'tile_frost_crystal',
    rarity: 'epic' as const,
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'storm_spire',
    name: 'Fırtına Kulesi',
    hint: 'Fırtına Zirvelerinin yüksek adalarındaki Bakır Bobinli Fırtına Kulesini keşfet.',
    iconKey: 'tile_lightning_crystal',
    rarity: 'epic' as const,
    accentHex: '#facc15',
  }),
  // v4.4.0 6 Procedural Biome Dungeons
  Object.freeze({
    id: 'dungeon_forest_vault',
    name: 'Orman Kök Mahzeni',
    hint: 'Başlangıç Ormanı altındaki yosunlu kök mahzeninin mührünü aç ve Yosunlu Kök Golemini yen.',
    iconKey: 'tile_mossy_stone',
    rarity: 'uncommon' as const,
    accentHex: '#4ade80',
  }),
  Object.freeze({
    id: 'dungeon_frost_citadel',
    name: 'Buzul Kristal Kalesi',
    hint: 'Buzul Vadisi altındaki donmuş kaleye gir ve Ayaz Şövalyesini alt et.',
    iconKey: 'tile_ice_block',
    rarity: 'rare' as const,
    accentHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'dungeon_sunken_temple',
    name: 'Sular Altındaki Tapınak',
    hint: 'Su Kıyısı derinliklerindeki batık tapınağı aç ve Derinlik Muhafızını yen.',
    iconKey: 'tile_ocean_stone',
    rarity: 'rare' as const,
    accentHex: '#06b6d4',
  }),
  Object.freeze({
    id: 'dungeon_ash_foundry',
    name: 'Kül Dökümhanesi',
    hint: 'Ateş Volkanik altındaki kor dökümhanesine gir ve Kor Dökümcüsünü alt et.',
    iconKey: 'tile_volcanic_rock',
    rarity: 'rare' as const,
    accentHex: '#f97316',
  }),
  Object.freeze({
    id: 'dungeon_astral_spire',
    name: 'Astral Kule Mahzeni',
    hint: 'Astral Hiçlik Yarığındaki kule mahzenini Hiçlik Mahzen Anahtarıyla aç ve Hiçlik Gardiyanını yen.',
    iconKey: 'tile_astral_crystal_block',
    rarity: 'epic' as const,
    accentHex: '#a855f7',
  }),
  Object.freeze({
    id: 'dungeon_solar_tomb',
    name: 'Kızıl Piramit Mezarı',
    hint: 'Kızıl Güneş Harabeleri piramidinin altındaki mezarı Güneş Mezar Anahtarıyla aç ve Güneş Muhafızı Komutanını yen.',
    iconKey: 'tile_sun_ruin_brick',
    rarity: 'epic' as const,
    accentHex: '#fbbf24',
  }),
]);

export function makeCollectionEntryId(category: CollectionCategoryId, sourceId: string): string {
  return `${category}:${sourceId}`;
}

function buildCollectionEntries(): readonly CollectionEntryDef[] {
  const entries: CollectionEntryDef[] = [];

  // 1. Biomes (5)
  for (const biome of getAllBiomes()) {
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('biome', biome.id),
        category: 'biome',
        sourceId: biome.id,
        name: biome.name,
        hint: `${biome.name} biyomuna ayak basarak keşfet.`,
        iconKey: BIOME_ICON_MAP[biome.id],
        rarity: biome.id === 'starter_forest' ? 'common' : 'uncommon',
        accentHex: biome.accentHex,
      })
    );
  }

  // 2. Ores & Crystals (9)
  for (const itemId of ORE_ITEM_IDS) {
    const item = getItemById(itemId);
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('ore', itemId),
        category: 'ore',
        sourceId: itemId,
        name: item?.name ?? itemId,
        hint: `${item?.name ?? itemId} madenini kazıp toplayarak kaydet.`,
        iconKey: item?.iconKey ?? 'tile_copper_ore',
        rarity: item?.baseRarity ?? 'common',
      })
    );
  }

  // 3. Plants & Crops (4)
  for (const crop of getAllCrops()) {
    const harvestItem = getItemById(crop.harvestItemId);
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('plant', crop.id),
        category: 'plant',
        sourceId: crop.id,
        name: crop.name,
        hint: `${crop.name} ek ve olgunlaşınca hasat ederek kaydet.`,
        iconKey: harvestItem?.iconKey ?? 'item_wheat',
        rarity: harvestItem?.baseRarity ?? 'common',
      })
    );
  }

  // 4. Fish (5)
  for (const fish of getAllFish()) {
    const fishItem = getItemById(fish.itemId);
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('fish', fish.id),
        category: 'fish',
        sourceId: fish.id,
        name: fish.name,
        hint: `Olta ile su havuzundan ${fish.name} yakalayarak kaydet.`,
        iconKey: fishItem?.iconKey ?? 'item_river_trout',
        rarity: fish.rarity,
      })
    );
  }

  // 5. Enemies (17)
  for (const enemy of getAllEnemies()) {
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('enemy', enemy.id),
        category: 'enemy',
        sourceId: enemy.id,
        name: enemy.name,
        hint: `${enemy.name} düşmanını yenerek yaratık kaydını aç.`,
        iconKey: enemy.spriteKey,
        rarity:
          enemy.rank === 'mini_boss'
            ? 'epic'
            : enemy.rank === 'elite'
              ? 'rare'
              : 'uncommon',
      })
    );
  }

  // 6. Bosses & Ancient Echoes (14) in canonical 1 -> 14 progression order
  const canonicalBossOrder = new Map<string, number>([
    ['ancient_root_guardian', 1],
    ['air_guardian', 2],
    ['water_guardian', 3],
    ['fire_guardian', 4],
    ['earth_guardian', 5],
    ['frost_lord', 6],
    ['storm_titan', 7],
    ['echo_air_guardian', 8],
    ['echo_water_guardian', 9],
    ['echo_fire_guardian', 10],
    ['echo_earth_guardian', 11],
    ['lord_of_ancient_balance', 12],
    ['void_eye_devourer', 13],
    ['crimson_pharaoh', 14],
    ['abyss_sovereign', 15],
  ]);
  const orderedBosses = [...getAllBosses()].sort(
    (a, b) => (canonicalBossOrder.get(a.id) ?? 999) - (canonicalBossOrder.get(b.id) ?? 999)
  );
  for (const boss of orderedBosses) {
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('boss', boss.id),
        category: 'boss',
        sourceId: boss.id,
        name: boss.name,
        hint:
          boss.tier === 'echo'
            ? `Final Boss sonrasında Yankı Rezonatörü ile ${boss.name} savaşını kazan.`
            : `${boss.name} bossunu yenerek kaydet.`,
        iconKey: boss.spriteKey,
        rarity: boss.tier === 'final' ? 'legendary' : boss.tier === 'echo' ? 'epic' : 'rare',
        accentHex: boss.accentHex,
      })
    );
  }

  // 7. Recipes (all registered recipes)
  for (const recipe of getAllRecipes()) {
    const outputItem = getItemById(recipe.outputItemId);
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('recipe', recipe.id),
        category: 'recipe',
        sourceId: recipe.id,
        name: outputItem?.name ?? recipe.outputItemId,
        hint: recipe.unlockHint ?? 'Bu üretim tarifini öğrenerek veya üreterek kaydet.',
        iconKey: outputItem?.iconKey ?? 'tile_workbench',
        rarity: recipe.outputRarity ?? outputItem?.baseRarity ?? 'common',
      })
    );
  }

  // 8. Rare Items & Trophies
  for (const itemId of RARE_ITEM_IDS) {
    const item = getItemById(itemId);
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('rare_item', itemId),
        category: 'rare_item',
        sourceId: itemId,
        name: item?.name ?? itemId,
        hint: `${item?.name ?? itemId} eşyasını elde ederek koleksiyona ekle.`,
        iconKey: item?.iconKey ?? 'item_relic_amulet',
        rarity: item?.baseRarity ?? 'rare',
      })
    );
  }

  // 9. Structures & Elemental Temples (5)
  for (const structure of STRUCTURE_SPECS) {
    entries.push(
      Object.freeze({
        id: makeCollectionEntryId('structure', structure.id),
        category: 'structure',
        sourceId: structure.id,
        name: structure.name,
        hint: structure.hint,
        iconKey: structure.iconKey,
        rarity: structure.rarity,
        accentHex: structure.accentHex,
      })
    );
  }

  return Object.freeze(entries);
}

export const COLLECTION_ENTRIES: readonly CollectionEntryDef[] = buildCollectionEntries();

export const PLAYER_TITLE_DEFINITIONS: readonly PlayerTitleDef[] = Object.freeze([
  Object.freeze({
    id: 'title_explorer',
    name: 'Kâşif',
    description: 'Dünyanın tüm 7 element biyomuna ayak bastı.',
    requirementText: '7/7 Biyom keşfet',
    accentHex: '#22c55e',
    ruleType: 'category_complete',
    categoryId: 'biome',
  }),
  Object.freeze({
    id: 'title_master_miner',
    name: 'Usta Madenci',
    description: 'Tüm cevherleri ve element kristallerini çıkardı.',
    requirementText: 'Tüm Madenler & Kristaller',
    accentHex: '#f59e0b',
    ruleType: 'category_complete',
    categoryId: 'ore',
  }),
  Object.freeze({
    id: 'title_botanist',
    name: 'Botanikçi',
    description: 'Tüm tarım mahsullerini başarıyla yetiştirdi ve hasat etti.',
    requirementText: '5/5 Bitki hasat et',
    accentHex: '#84cc16',
    ruleType: 'category_complete',
    categoryId: 'plant',
  }),
  Object.freeze({
    id: 'title_lake_lord',
    name: 'Göl Hükümdarı',
    description: 'Dünyadaki tüm 6 balık türünü oltasıyla yakaladı.',
    requirementText: '6/6 Balık yakala',
    accentHex: '#06b6d4',
    ruleType: 'category_complete',
    categoryId: 'fish',
  }),
  Object.freeze({
    id: 'title_monster_hunter',
    name: 'Canavar Avcısı',
    description: 'Dünyadaki 65 düşman türünün tamamını yendi.',
    requirementText: '65/65 Düşman yen',
    accentHex: '#ef4444',
    ruleType: 'category_complete',
    categoryId: 'enemy',
  }),
  Object.freeze({
    id: 'title_temple_explorer',
    name: 'Tapınak Kâşifi',
    description: 'Kadim Mahzen, 4 Element Tapınağı, Buzul Sığınağı ve Fırtına Kulesini gün yüzüne çıkardı.',
    requirementText: '7/7 Yapı & Tapınak keşfet',
    accentHex: '#fb923c',
    ruleType: 'category_complete',
    categoryId: 'structure',
  }),
  Object.freeze({
    id: 'title_frost_conqueror',
    name: '❄️ Ayaz Fatihi',
    description: 'Sonsuz Kışın Hükümdarı Ayaz Lordu’nu dize getirdi.',
    requirementText: 'Ayaz Lordu’nu yen',
    accentHex: '#38bdf8',
    ruleType: 'specific_entries',
    requiredEntryIds: Object.freeze([makeCollectionEntryId('boss', FROST_LORD_ID)]),
  }),
  Object.freeze({
    id: 'title_storm_conqueror',
    name: '⚡ Fırtına Fatihi',
    description: 'Göklerin Hâkimi Fırtına Titanı’nı göklerden indirdi.',
    requirementText: 'Fırtına Titanı’nı yen',
    accentHex: '#facc15',
    ruleType: 'specific_entries',
    requiredEntryIds: Object.freeze([makeCollectionEntryId('boss', STORM_TITAN_ID)]),
  }),
  Object.freeze({
    id: 'title_echo_conqueror',
    name: 'Yankı Fatihi',
    description: 'Endgame çağındaki 4 Kadim Yankının tamamına boyun eğdirdi.',
    requirementText: '4/4 Kadim Yankıyı yen',
    accentHex: '#c084fc',
    ruleType: 'specific_entries',
    requiredEntryIds: Object.freeze(
      ECHO_BOSS_IDS.map((bossId) => makeCollectionEntryId('boss', bossId))
    ),
  }),
  Object.freeze({
    id: 'title_ancient_collector',
    name: 'Kadim Koleksiyoncu',
    description: 'Dünya Koleksiyonunun %75 veya daha fazlasını tamamladı.',
    requirementText: 'Genel Koleksiyon ≥ %75',
    accentHex: '#facc15',
    ruleType: 'overall_percent',
    requiredOverallPercent: 75,
  }),
]);

const ENTRY_BY_ID = new Map<string, CollectionEntryDef>();
const ENTRIES_BY_CATEGORY = new Map<CollectionCategoryId, CollectionEntryDef[]>();
const ENTRY_BY_ORE_ITEM_ID = new Map<string, CollectionEntryDef>();
const ENTRY_BY_RARE_ITEM_ID = new Map<string, CollectionEntryDef>();
const ENTRY_BY_PLANT_HARVEST_ITEM_ID = new Map<string, CollectionEntryDef>();
const ENTRY_BY_FISH_ITEM_ID = new Map<string, CollectionEntryDef>();

for (const cat of COLLECTION_CATEGORY_ORDER) {
  ENTRIES_BY_CATEGORY.set(cat, []);
}

for (const entry of COLLECTION_ENTRIES) {
  ENTRY_BY_ID.set(entry.id, entry);
  ENTRIES_BY_CATEGORY.get(entry.category)?.push(entry);
  if (entry.category === 'ore') {
    ENTRY_BY_ORE_ITEM_ID.set(entry.sourceId, entry);
  } else if (entry.category === 'rare_item') {
    ENTRY_BY_RARE_ITEM_ID.set(entry.sourceId, entry);
  }
}

for (const crop of getAllCrops()) {
  const entry = ENTRY_BY_ID.get(makeCollectionEntryId('plant', crop.id));
  if (entry) {
    ENTRY_BY_PLANT_HARVEST_ITEM_ID.set(crop.harvestItemId, entry);
  }
}

for (const fish of getAllFish()) {
  const entry = ENTRY_BY_ID.get(makeCollectionEntryId('fish', fish.id));
  if (entry) {
    ENTRY_BY_FISH_ITEM_ID.set(fish.itemId, entry);
  }
}

const TITLE_BY_ID = new Map<string, PlayerTitleDef>();
for (const title of PLAYER_TITLE_DEFINITIONS) {
  TITLE_BY_ID.set(title.id, title);
}

export function getAllCollectionEntries(): readonly CollectionEntryDef[] {
  return COLLECTION_ENTRIES;
}

export function getCollectionEntryById(entryId: string): CollectionEntryDef | undefined {
  return ENTRY_BY_ID.get(entryId);
}

export function getCollectionEntriesByCategory(
  category: CollectionCategoryId
): readonly CollectionEntryDef[] {
  return ENTRIES_BY_CATEGORY.get(category) ?? [];
}

export function getCollectionCategoryMeta(
  category: CollectionCategoryId
): CollectionCategoryMeta | undefined {
  return COLLECTION_CATEGORIES.find((c) => c.id === category);
}

export function getCollectionEntriesForItemId(itemId: string): readonly CollectionEntryDef[] {
  const matches: CollectionEntryDef[] = [];
  const ore = ENTRY_BY_ORE_ITEM_ID.get(itemId);
  if (ore) {
    matches.push(ore);
  }
  const rare = ENTRY_BY_RARE_ITEM_ID.get(itemId);
  if (rare) {
    matches.push(rare);
  }
  const plant = ENTRY_BY_PLANT_HARVEST_ITEM_ID.get(itemId);
  if (plant) {
    matches.push(plant);
  }
  const fish = ENTRY_BY_FISH_ITEM_ID.get(itemId);
  if (fish) {
    matches.push(fish);
  }
  return matches;
}

export function getAllPlayerTitles(): readonly PlayerTitleDef[] {
  return PLAYER_TITLE_DEFINITIONS;
}

export function getPlayerTitleById(titleId: string): PlayerTitleDef | undefined {
  return TITLE_BY_ID.get(titleId);
}
