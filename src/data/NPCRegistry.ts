import type { ItemCategory, NpcDefinition, NpcId, NpcPersonality } from './types';

export const PERSONALITY_LABELS: Readonly<Record<NpcPersonality, string>> = Object.freeze({
  wise: 'Bilge',
  friendly: 'Dost Canlısı',
  brave: 'Cesur',
  curious: 'Meraklı',
  greedy: 'Kurnaz',
});

export const NPC_DEFINITIONS: readonly NpcDefinition[] = Object.freeze([
  Object.freeze({
    id: 'guide',
    name: 'Kael · Rehber',
    roleTitle: 'Keşif & İlerleme Rehberi',
    personality: 'wise',
    personalityLabel: PERSONALITY_LABELS.wise,
    accentHex: '#38bdf8',
    spriteKey: 'npc_guide',
    hasShop: false,
    preferredCategories: Object.freeze<readonly ItemCategory[]>([]),
    arrivalHint: 'Başlangıçtan itibaren yerleşmeye hazırdır. Uygun bir konut inşa et ve ata.',
    teachesRecipeIds: Object.freeze([]),
    shopOffers: Object.freeze([]),
    favoriteBiomes: Object.freeze(['starter_forest'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'storm_peaks'] as const),
  }),
  Object.freeze({
    id: 'merchant',
    name: 'Mira · Tüccar',
    roleTitle: 'Gezgin Malzeme Tüccarı',
    personality: 'friendly',
    personalityLabel: PERSONALITY_LABELS.friendly,
    accentHex: '#facc15',
    spriteKey: 'npc_merchant',
    hasShop: true,
    preferredCategories: Object.freeze<readonly ItemCategory[]>([
      'consumable',
      'block',
      'material',
      'other',
    ]),
    arrivalHint: 'En az 100 Bakır veya 1 geçerli konut bulunduğunda yerleşmeye hazırdır.',
    teachesRecipeIds: Object.freeze([]),
    shopOffers: Object.freeze([
      Object.freeze({ itemId: 'torch', maxStock: 40 }),
      Object.freeze({ itemId: 'health_potion', maxStock: 12 }),
      Object.freeze({ itemId: 'mana_potion', maxStock: 12 }),
      Object.freeze({ itemId: 'wood', maxStock: 50 }),
      Object.freeze({ itemId: 'wooden_chest', maxStock: 6 }),
      Object.freeze({ itemId: 'wooden_door', maxStock: 8 }),
      Object.freeze({ itemId: 'wooden_table', maxStock: 6 }),
      Object.freeze({ itemId: 'wooden_chair', maxStock: 8 }),
      Object.freeze({ itemId: 'wheat_seed', maxStock: 24 }),
      Object.freeze({ itemId: 'carrot_seed', maxStock: 24 }),
      Object.freeze({ itemId: 'herb_seed', maxStock: 16 }),
      Object.freeze({ itemId: 'fire_pepper_seed', maxStock: 12 }),
      Object.freeze({ itemId: 'chicken_crate', maxStock: 4 }),
      Object.freeze({ itemId: 'cow_bell', maxStock: 4 }),
      Object.freeze({ itemId: 'fishing_bait', maxStock: 30 }),
      Object.freeze({
        itemId: 'ancient_waystone',
        maxStock: 3,
        unlockBossId: 'ancient_root_guardian',
      }),
      // v1.5.0 4 Fantasy Elemental Animal Summon Items
      Object.freeze({
        itemId: 'fire_ram_bell',
        maxStock: 2,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'water_deer_horn',
        maxStock: 2,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'cloud_goat_flute',
        maxStock: 2,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'crystal_beetle_jar',
        maxStock: 2,
        unlockBossId: 'ancient_root_guardian',
      }),
      // v2.7.0 Exploration Base Accessories
      Object.freeze({ itemId: 'climbing_claws', maxStock: 1 }),
      Object.freeze({ itemId: 'miner_goggles', maxStock: 1 }),
      Object.freeze({ itemId: 'magnet_charm', maxStock: 1 }),
      // v3.3.0 Companion & Mount Offers
      Object.freeze({ itemId: 'pet_forest_owl', maxStock: 1 }),
      Object.freeze({
        itemId: 'mount_forest_stag',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      // v3.6.0 Çok Mutlu özel stok
      Object.freeze({
        itemId: 'armor_mannequin',
        maxStock: 2,
        priceOverrideCopper: 135,
        requiresVeryHappy: true,
      }),
    ]),
    favoriteBiomes: Object.freeze(['starter_forest', 'water_coast'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'storm_peaks'] as const),
  }),
  Object.freeze({
    id: 'blacksmith',
    name: 'Borin · Demirci',
    roleTitle: 'Usta Zırh & Silah Demircisi',
    personality: 'brave',
    personalityLabel: PERSONALITY_LABELS.brave,
    accentHex: '#fb923c',
    spriteKey: 'npc_blacksmith',
    hasShop: true,
    preferredCategories: Object.freeze<readonly ItemCategory[]>([
      'weapon',
      'armor',
      'accessory',
      'processed',
    ]),
    arrivalHint:
      'Kadim Kök Muhafızı yenildiğinde VEYA envanterinde/dünyada Demir Örs bulunduğunda hazırdır.',
    teachesRecipeIds: Object.freeze(['recipe_masterwork_ring']),
    shopOffers: Object.freeze([
      Object.freeze({ itemId: 'iron_ingot', maxStock: 20 }),
      Object.freeze({ itemId: 'iron_pickaxe', maxStock: 2 }),
      Object.freeze({ itemId: 'iron_sword', maxStock: 2 }),
      Object.freeze({ itemId: 'wooden_shield', maxStock: 3 }),
      Object.freeze({ itemId: 'iron_helmet', maxStock: 2 }),
      Object.freeze({ itemId: 'iron_chestplate', maxStock: 2 }),
      Object.freeze({ itemId: 'iron_greaves', maxStock: 2 }),
      Object.freeze({
        itemId: 'fire_iron_ingot',
        maxStock: 8,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'water_silver_ingot',
        maxStock: 8,
        unlockBossId: 'water_guardian',
      }),
      // v2.7.0 Tinkerer's Workshop
      Object.freeze({ itemId: 'tinkerer_workbench', maxStock: 2, priceOverrideCopper: 380 }),
      // v3.6.0 Çok Mutlu özel stok
      Object.freeze({
        itemId: 'turret_arrow',
        maxStock: 2,
        priceOverrideCopper: 220,
        requiresVeryHappy: true,
      }),
    ]),
    favoriteBiomes: Object.freeze(['earth_highlands', 'fire_volcanic'] as const),
    dislikedBiomes: Object.freeze(['water_coast', 'frost_glacier'] as const),
  }),
  // v1.4.0 4 New Permanent NPCs (Total 7 Permanent + 1 Traveling Merchant = 8 fixed NPCPool cap)
  Object.freeze({
    id: 'alchemist',
    name: 'Lyra · Simyacı',
    roleTitle: 'İksir & Element Simyacısı',
    personality: 'curious',
    personalityLabel: PERSONALITY_LABELS.curious,
    accentHex: '#2dd4bf',
    spriteKey: 'npc_alchemist',
    hasShop: true,
    preferredCategories: Object.freeze<readonly ItemCategory[]>(['consumable', 'material']),
    arrivalHint:
      'Dünyada/envanterde Simya Masası bulunduğunda VEYA herhangi bir iksir elde edildiğinde hazırdır.',
    teachesRecipeIds: Object.freeze(['recipe_water_breathing_potion']),
    shopOffers: Object.freeze([
      Object.freeze({ itemId: 'health_potion', maxStock: 16 }),
      Object.freeze({ itemId: 'mana_potion', maxStock: 16 }),
      Object.freeze({ itemId: 'fire_resist_potion', maxStock: 8 }),
      Object.freeze({ itemId: 'water_breathing_potion', maxStock: 8 }),
      Object.freeze({ itemId: 'healing_herb', maxStock: 24 }),
      // v3.6.0 Çok Mutlu özel stok
      Object.freeze({
        itemId: 'chandelier_iron',
        maxStock: 2,
        priceOverrideCopper: 150,
        requiresVeryHappy: true,
      }),
    ]),
    favoriteBiomes: Object.freeze(['frost_glacier', 'starter_forest'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic'] as const),
  }),
  Object.freeze({
    id: 'mage',
    name: 'Orin · Büyücü',
    roleTitle: 'Element Reaksiyon & Efsun Bilgini',
    personality: 'wise',
    personalityLabel: PERSONALITY_LABELS.wise,
    accentHex: '#818cf8',
    spriteKey: 'npc_mage',
    hasShop: true,
    preferredCategories: Object.freeze<readonly ItemCategory[]>(['accessory', 'weapon', 'material']),
    arrivalHint:
      'Kadim Kök Muhafızı yenildiğinde VEYA en az 6 büyü açıldığında yerleşmeye hazırdır.',
    teachesRecipeIds: Object.freeze([]),
    shopOffers: Object.freeze([
      Object.freeze({ itemId: 'fire_crystal', maxStock: 10 }),
      Object.freeze({ itemId: 'coral_crystal', maxStock: 10 }),
      Object.freeze({ itemId: 'sky_crystal', maxStock: 10 }),
      Object.freeze({ itemId: 'mana_potion', maxStock: 14 }),
      Object.freeze({ itemId: 'apprentice_staff', maxStock: 2 }),
      Object.freeze({ itemId: 'grimoire_fire', maxStock: 1 }),
      Object.freeze({ itemId: 'grimoire_air', maxStock: 1 }),
      Object.freeze({
        itemId: 'fire_catalyst_staff',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'tidal_grimoire',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'grimoire_frost',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'grimoire_lightning',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({
        itemId: 'obsidian',
        maxStock: 12,
        unlockBossId: 'ancient_root_guardian',
      }),
      // v3.6.0 Çok Mutlu özel stok
      Object.freeze({
        itemId: 'turret_storm',
        maxStock: 1,
        priceOverrideCopper: 620,
        requiresVeryHappy: true,
      }),
    ]),
    favoriteBiomes: Object.freeze(['storm_peaks', 'air_sky'] as const),
    dislikedBiomes: Object.freeze(['earth_highlands'] as const),
  }),
  Object.freeze({
    id: 'guard',
    name: 'Varek · Muhafız',
    roleTitle: 'Yerleşim Savunma Nöbetçisi',
    personality: 'brave',
    personalityLabel: PERSONALITY_LABELS.brave,
    accentHex: '#ef4444',
    spriteKey: 'npc_guard',
    hasShop: false,
    preferredCategories: Object.freeze<readonly ItemCategory[]>([]),
    arrivalHint:
      'En az 2 yerleşik NPC (Karakol seviyesi) VEYA 10 düşman yenildiğinde yerleşmeye hazırdır.',
    teachesRecipeIds: Object.freeze([]),
    shopOffers: Object.freeze([]),
    favoriteBiomes: Object.freeze(['earth_highlands', 'storm_peaks'] as const),
    dislikedBiomes: Object.freeze(['water_coast'] as const),
  }),
  Object.freeze({
    id: 'fisherman',
    name: 'Toren · Balıkçı',
    roleTitle: 'Kıyı & Göl Balıkçılığı Ustası',
    personality: 'friendly',
    personalityLabel: PERSONALITY_LABELS.friendly,
    accentHex: '#38bdf8',
    spriteKey: 'npc_fisherman',
    hasShop: true,
    preferredCategories: Object.freeze<readonly ItemCategory[]>(['consumable']),
    arrivalHint:
      'En az 1 balık yakalandığında VEYA envanterinde olta bulunduğunda yerleşmeye hazırdır.',
    teachesRecipeIds: Object.freeze([]),
    shopOffers: Object.freeze([
      Object.freeze({ itemId: 'fishing_bait', maxStock: 40 }),
      Object.freeze({ itemId: 'wooden_fishing_rod', maxStock: 2 }),
      Object.freeze({
        itemId: 'iron_fishing_rod',
        maxStock: 1,
        unlockBossId: 'ancient_root_guardian',
      }),
      Object.freeze({ itemId: 'grilled_fish', maxStock: 12 }),
      // v3.6.0 Çok Mutlu özel stok
      Object.freeze({
        itemId: 'victory_banner',
        maxStock: 2,
        priceOverrideCopper: 170,
        requiresVeryHappy: true,
      }),
    ]),
    favoriteBiomes: Object.freeze(['water_coast', 'frost_glacier'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'earth_highlands'] as const),
  }),
]);

export const TRAVELING_MERCHANT_DEFINITION: NpcDefinition = Object.freeze({
  id: 'traveling_merchant',
  name: 'Vael · Gezgin Tüccar',
  roleTitle: 'Nadir Eser & Yıldız Tüccarı',
  personality: 'curious',
  personalityLabel: PERSONALITY_LABELS.curious,
  accentHex: '#c084fc',
  spriteKey: 'npc_traveling_merchant',
  hasShop: true,
  preferredCategories: Object.freeze<readonly ItemCategory[]>([
    'accessory',
    'consumable',
    'material',
    'processed',
  ]),
  arrivalHint: 'Yalnızca Gezgin Tüccar dünya olayı aktifken yerleşime uğrar; süre dolunca ayrılır.',
  teachesRecipeIds: Object.freeze([]),
  isTemporaryVisitor: true,
  shopOffers: Object.freeze([
    Object.freeze({ itemId: 'ancient_waystone', maxStock: 2, priceOverrideCopper: 180 }),
    Object.freeze({ itemId: 'dungeon_key', maxStock: 2, priceOverrideCopper: 220 }),
    Object.freeze({ itemId: 'health_potion', maxStock: 10 }),
    Object.freeze({ itemId: 'fire_crystal', maxStock: 6 }),
    Object.freeze({ itemId: 'wind_trinket', maxStock: 1, priceOverrideCopper: 340 }),
    Object.freeze({ itemId: 'tinkerer_workbench', maxStock: 1, priceOverrideCopper: 320 }),
    Object.freeze({ itemId: 'wind_boots', maxStock: 1, priceOverrideCopper: 340 }),
    Object.freeze({ itemId: 'fire_ram_bell', maxStock: 2 }),
    Object.freeze({ itemId: 'water_deer_horn', maxStock: 2 }),
    Object.freeze({ itemId: 'pet_forest_owl', maxStock: 1, priceOverrideCopper: 300 }),
    Object.freeze({ itemId: 'bag_linked_chest', maxStock: 1, priceOverrideCopper: 880 }),
  ]),
  favoriteBiomes: Object.freeze(['starter_forest', 'water_coast', 'air_sky'] as const),
  dislikedBiomes: Object.freeze([] as const),
});

const TRAVELING_MERCHANT_ROTATION_POOLS: readonly (readonly {
  readonly itemId: string;
  readonly maxStock: number;
  readonly priceOverrideCopper?: number;
}[])[] = Object.freeze([
  Object.freeze([
    Object.freeze({ itemId: 'ancient_waystone', maxStock: 2, priceOverrideCopper: 180 }),
    Object.freeze({ itemId: 'dungeon_key', maxStock: 2, priceOverrideCopper: 220 }),
    Object.freeze({ itemId: 'tinkerer_workbench', maxStock: 1, priceOverrideCopper: 320 }),
    Object.freeze({ itemId: 'bag_linked_chest', maxStock: 1, priceOverrideCopper: 880 }),
    Object.freeze({ itemId: 'wind_boots', maxStock: 1, priceOverrideCopper: 340 }),
    Object.freeze({ itemId: 'pet_forest_owl', maxStock: 1, priceOverrideCopper: 300 }),
    Object.freeze({ itemId: 'fire_crystal', maxStock: 6 }),
    Object.freeze({ itemId: 'fire_ram_bell', maxStock: 2 }),
    Object.freeze({ itemId: 'cloud_goat_flute', maxStock: 2 }),
  ]),
  Object.freeze([
    Object.freeze({ itemId: 'ancient_waystone', maxStock: 2, priceOverrideCopper: 180 }),
    Object.freeze({ itemId: 'dungeon_key', maxStock: 2, priceOverrideCopper: 220 }),
    Object.freeze({ itemId: 'tinkerer_workbench', maxStock: 1, priceOverrideCopper: 320 }),
    Object.freeze({ itemId: 'cloud_bottle', maxStock: 1, priceOverrideCopper: 360 }),
    Object.freeze({ itemId: 'mana_band', maxStock: 1, priceOverrideCopper: 310 }),
    Object.freeze({ itemId: 'pet_ancient_lantern', maxStock: 1, priceOverrideCopper: 1250 }),
    Object.freeze({ itemId: 'water_deer_horn', maxStock: 2 }),
    Object.freeze({ itemId: 'crystal_beetle_jar', maxStock: 2 }),
  ]),
  Object.freeze([
    Object.freeze({ itemId: 'ancient_waystone', maxStock: 3, priceOverrideCopper: 170 }),
    Object.freeze({ itemId: 'tinkerer_workbench', maxStock: 1, priceOverrideCopper: 320 }),
    Object.freeze({ itemId: 'feather_horseshoe', maxStock: 1, priceOverrideCopper: 340 }),
    Object.freeze({ itemId: 'regen_band', maxStock: 1, priceOverrideCopper: 310 }),
    Object.freeze({ itemId: 'fire_ring', maxStock: 1, priceOverrideCopper: 350 }),
    Object.freeze({ itemId: 'mount_forest_stag', maxStock: 1, priceOverrideCopper: 620 }),
    Object.freeze({ itemId: 'fire_ram_bell', maxStock: 2 }),
    Object.freeze({ itemId: 'water_deer_horn', maxStock: 2 }),
  ]),
]);

export function buildTravelingMerchantOffers(visitIndex: number) {
  const safe = Math.abs(Math.floor(visitIndex)) % TRAVELING_MERCHANT_ROTATION_POOLS.length;
  return TRAVELING_MERCHANT_ROTATION_POOLS[safe];
}

const NPC_BY_ID = new Map<string, NpcDefinition>();
for (const npc of NPC_DEFINITIONS) {
  NPC_BY_ID.set(npc.id, npc);
}
NPC_BY_ID.set(TRAVELING_MERCHANT_DEFINITION.id, TRAVELING_MERCHANT_DEFINITION);

export function getNpcById(id: NpcId): NpcDefinition | undefined {
  return NPC_BY_ID.get(id);
}

export function getAllNpcs(): readonly NpcDefinition[] {
  return NPC_DEFINITIONS;
}

export function getNpcContextualDialogue(
  npcId: NpcId,
  options: {
    readonly defeatedBossIds: readonly string[];
    readonly housedCount: number;
    readonly isNight: boolean;
    readonly hasLearnedBlacksmithRecipe: boolean;
    readonly hasLearnedAlchemistRecipe?: boolean;
    readonly nearbyGuardThreats?: number;
    readonly activeMainQuestTitle?: string | null;
    readonly activeMainQuestHint?: string | null;
  }
): string {
  const defeated = new Set(options.defeatedBossIds);
  const hasRoot = defeated.has('ancient_root_guardian');
  const hasFinal = defeated.has('lord_of_ancient_balance');
  const elementalCount = ['fire_guardian', 'water_guardian', 'earth_guardian', 'air_guardian'].filter(
    (id) => defeated.has(id)
  ).length;

  if (npcId === 'traveling_merchant') {
    return 'Uzak diyarlardan nadir eserler getirdim! Stoklarım her ziyarette değişir; ayrılmadan önce Kadim Yol Taşı, Zindan Anahtarı ve element kristallerime göz at!';
  }

  if (npcId === 'guide') {
    if (options.activeMainQuestTitle && options.activeMainQuestHint) {
      return `Aktif Ana Görev (${options.activeMainQuestTitle}): ${options.activeMainQuestHint}`;
    }
    if (hasFinal) {
      return 'Kadim Dengenin Efendisi düştü! Mitik ekipmanlarını dövebilir, kalan zindanları ve tapınakları keşfedebilirsin.';
    }
    if (elementalCount >= 4) {
      return 'Dört Element Çekirdeği tamamlandı! Element Ocağında Kadim Denge Mührünü üretip son savaşa hazırlan.';
    }
    if (hasRoot) {
      return `Kadim Kök Muhafızı yenildi (${elementalCount}/4 Element Muhafızı tamam). Gelişmiş Örs kurup dört element biyomundaki muhafızların peşine düş.`;
    }
    if (options.isNight) {
      return 'Gece yaratıkları dışarıda kol geziyor! Yerleşim evlerinin çevresi güvendedir; gündüz yeraltında bakır ve demir topla, Kök Mührü ile ilk bossa hazırlan.';
    }
    return 'Hoş geldin! Önce Çalışma Tezgâhı, Ocak ve Örs kur; 20–300 karoluk duvarlı, kapılı, meşaleli, masalı ve sandalyeli bir ev yaparak yerleşimini büyüt.';
  }

  if (npcId === 'merchant') {
    if (options.isNight) {
      return 'Gece sakinliğinde raflarımı düzenliyorum. Yeni gün doğduğunda dükkân stoklarım tazelenir!';
    }
    if (hasRoot) {
      return 'Kadim Kök Muhafızı’nı yendiğini duydum! Artık stoklarımda Kadim Yol Taşı da var; fazlalık ganimetlerini adil fiyattan alırım.';
    }
    return `Yerleşiminde ${options.housedCount} sakin var. Meşale, iksir ve mobilya ihtiyaçların için raflarıma göz at; kullanmadığın eşyaları bana satabilirsin!`;
  }

  if (npcId === 'blacksmith') {
    if (!options.hasLearnedBlacksmithRecipe) {
      return 'Örsüm yeniden alev aldı! İstersen sana özel "Usta İşi Yüzük" dövme tarifimi öğretebilirim; ayrıca demir teçhizatlarımı inceleyebilirsin.';
    }
    if (hasRoot) {
      return 'Sağlam dövüştün! Artık Ateş Demiri Külçesi de bulunduruyorum. Silah ve zırhlarını satmak istersen en yüksek bedeli ben veririm.';
    }
    return 'Demir sağlam dövülmelidir. Demir Örs başında Usta İşi Yüzük dahil tüm demir donanımlarını hazırlayabilirsin.';
  }

  if (npcId === 'alchemist') {
    if (!options.hasLearnedAlchemistRecipe) {
      return 'Kazanım fokurduyor! Derin göllere dalmadan önce sana özel "Su Altı Nefes İksiri" tarifimi öğretebilirim; ayrıca şifa, mana ve ateş direnci iksirlerim hazır.';
    }
    return 'Su Altı Nefes İksiri ile 60 saniye boyunca nefes kaybetmeden yüzebilir, Ateş Direnci İksiri ile lav katmanında yanık hasarını azaltabilirsin!';
  }

  if (npcId === 'mage') {
    if (hasRoot) {
      return 'Su + Lav temasından doğan Obsidyen ile Efsunlama Masası kur! Silahlarına Can Çalma veya Yakıcı Kenar, zırhlarına Rüzgâr Adımı ve Kaya Kalkanı işleyebilirsin.';
    }
    return 'İpucu: Islak düşmana Ateş vurursan Buhar Patlaması, Toprak vurursan Çamur Patlaması, Hava vurursan Alev Girdabı tetiklenir! Büyü Kitabından (B) 16 büyüyü düzenle.';
  }

  if (npcId === 'guard') {
    const threats = options.nearbyGuardThreats ?? 0;
    if (threats > 0) {
      return `Tetikte ol! Yerleşim çevresinde ${threats} aktif tehdit tespit ettim — menzilime giren düşmanları oklarımla püskürtüyorum!`;
    }
    if (options.isNight) {
      return `Gece nöbeti sürüyor! Yerleşimdeki ${options.housedCount} sakinin güvenliği benden sorulur; 10 karo yakınıma yaklaşan her yaratığa anında ateş açarım.`;
    }
    return `Devriye raporu: Çevre sakin (0 aktif tehdit). Yerleşim büyüdükçe gece ve Kanlı Ay baskınlarında hattı tutacağım.`;
  }

  if (npcId === 'fisherman') {
    if (options.isNight) {
      return 'Gece sularında Ay Sazanı yüzeye yaklaşır! Yakaladığın tüm balıkları %55 uzman fiyatından satın alırım.';
    }
    return 'Oltanı suya bırakmadan önce yem almayı unutma! Yakaladığın taze balıkları en yüksek bedelle (%55) ben alırım; ayrıca ızgara balıklarım da sıcacık.';
  }

  return 'Yerleşimimize hoş geldin!';
}
