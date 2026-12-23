import type { QuestCategory, QuestDefinition } from './types';

export const QUEST_CATEGORY_LABELS: Readonly<Record<QuestCategory, string>> = Object.freeze({
  main: 'Ana Görev',
  side: 'Yan Görev',
  exploration: 'Keşif',
  hunt: 'Avlanma',
  gather_craft: 'Toplama & Üretim',
  repeatable: 'Tekrarlanabilir',
});

/**
 * Frozen Phase 6.4 Quest Registry (MASTER_GDD Section 12).
 * 5 Main Story Chapters + 7 Side / Exploration / Hunt / Gather-Craft / Repeatable Quests (12 total).
 * Mandatory boss progression cores/seals are NEVER handed out as simple side quest rewards.
 */
export const QUEST_DEFINITIONS: readonly QuestDefinition[] = Object.freeze([
  // --- 5 MAIN STORY CHAPTERS ---
  Object.freeze({
    id: 'main_1_new_world',
    title: 'Bölüm 1: Yeni Bir Dünya',
    description:
      'Kadim topraklara adım attın. İlk olarak temel kaynakları topla, ilk eşyanı üret ve yerleşimine bir sakin kabul et.',
    category: 'main',
    chapterOrder: 1,
    autoAccept: true,
    guideHint:
      'Odun veya taş topla, Çalışma Tezgâhı ya da temel bir eşya üret ve 20–300 karoluk mobilyalı bir eve ilk NPC’yi yerleştir.',
    objectives: Object.freeze([
      Object.freeze({
        id: 'gather_basics',
        type: 'collect',
        description: 'Odun veya Taş topla (10 adet)',
        targetIds: Object.freeze(['wood', 'stone', 'dirt']),
        requiredCount: 10,
      }),
      Object.freeze({
        id: 'craft_first_item',
        type: 'craft',
        description: 'Herhangi 1 eşya üret (C)',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'house_first_npc',
        type: 'build',
        description: 'Geçerli bir eve en az 1 NPC yerleştir (N)',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 120,
      copper: 150,
      items: Object.freeze([
        Object.freeze({ itemId: 'torch', count: 12 }),
        Object.freeze({ itemId: 'health_potion', count: 3 }),
      ]),
    }),
  }),
  Object.freeze({
    id: 'main_2_ancient_awakening',
    title: 'Bölüm 2: Kadim Uyanış',
    description:
      'Ormanın derinliklerinde kadim bir tehdit uyanıyor. Kadim Kök Muhafızı’nı yen ve dünyada en az bir zindan veya element tapınağı keşfet.',
    category: 'main',
    chapterOrder: 2,
    prerequisiteQuestIds: Object.freeze(['main_1_new_world']),
    autoAccept: true,
    guideHint:
      'Kök Mührü ile Kadim Sunakta Kadim Kök Muhafızı’nı çağırıp yen; haritada bir Zindan veya Tapınak keşfet.',
    objectives: Object.freeze([
      Object.freeze({
        id: 'defeat_root_guardian',
        type: 'defeat_boss',
        description: 'Kadim Kök Muhafızı’nı yen',
        targetId: 'ancient_root_guardian',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'discover_first_dungeon',
        type: 'discover',
        description: 'En az 1 Zindan veya Element Tapınağı keşfet',
        targetId: 'dungeon',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 280,
      copper: 350,
      ancientTokens: 2,
      items: Object.freeze([Object.freeze({ itemId: 'mana_potion', count: 4 })]),
    }),
  }),
  Object.freeze({
    id: 'main_3_four_elements',
    title: 'Bölüm 3: Dört Element',
    description:
      'Dört temel elementin dengesi bozuldu. Ateş, Su, Toprak ve Hava Muhafızlarını istediğin sırada alt et.',
    category: 'main',
    chapterOrder: 3,
    prerequisiteQuestIds: Object.freeze(['main_2_ancient_awakening']),
    autoAccept: true,
    guideHint:
      'Dört element biyomundaki Ateş, Su, Toprak ve Hava Muhafızlarını istediğin sırayla alt et.',
    objectives: Object.freeze([
      Object.freeze({
        id: 'defeat_fire_guardian',
        type: 'defeat_boss',
        description: 'Ateş Muhafızı’nı yen',
        targetId: 'fire_guardian',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'defeat_water_guardian',
        type: 'defeat_boss',
        description: 'Su Muhafızı’nı yen',
        targetId: 'water_guardian',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'defeat_earth_guardian',
        type: 'defeat_boss',
        description: 'Toprak Muhafızı’nı yen',
        targetId: 'earth_guardian',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'defeat_air_guardian',
        type: 'defeat_boss',
        description: 'Hava Muhafızı’nı yen',
        targetId: 'air_guardian',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 600,
      copper: 650,
      ancientTokens: 4,
    }),
  }),
  Object.freeze({
    id: 'main_4_ancient_balance',
    title: 'Bölüm 4: Kadim Denge',
    description:
      'Dört Element Çekirdeğini birleştirmenin zamanı geldi. Element Ocağında Kadim Denge Mührü üret.',
    category: 'main',
    chapterOrder: 4,
    prerequisiteQuestIds: Object.freeze(['main_3_four_elements']),
    autoAccept: true,
    guideHint:
      'Dört muhafızdan düşen element çekirdekleriyle Element Ocağında Kadim Denge Mührünü üret.',
    objectives: Object.freeze([
      Object.freeze({
        id: 'craft_balance_seal',
        type: 'craft',
        description: 'Kadim Denge Mührü üret',
        targetId: 'ancient_balance_seal',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 450,
      copper: 500,
      ancientTokens: 3,
    }),
  }),
  Object.freeze({
    id: 'main_5_final_awakening',
    title: 'Bölüm 5: Son Uyanış',
    description:
      'Kadim Denge Mührü ile son sınavı başlat ve Kadim Dengenin Efendisi’ni alt ederek dünyaya dengeyi geri getir.',
    category: 'main',
    chapterOrder: 5,
    prerequisiteQuestIds: Object.freeze(['main_4_ancient_balance']),
    autoAccept: true,
    guideHint:
      'Kadim Sunakta Kadim Denge Mührünü kullanıp Kadim Dengenin Efendisi ile son karşılaşmaya çık!',
    objectives: Object.freeze([
      Object.freeze({
        id: 'defeat_final_boss',
        type: 'defeat_boss',
        description: 'Kadim Dengenin Efendisi’ni yen',
        targetId: 'lord_of_ancient_balance',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 1200,
      copper: 1000,
      ancientTokens: 8,
    }),
  }),

  // --- 7 SIDE / EXPLORATION / HUNT / GATHER-CRAFT / REPEATABLE QUESTS ---
  Object.freeze({
    id: 'side_first_home',
    title: 'Sıcak Bir Yuva',
    description:
      'Rehber Kael ile konuş ve yerleşimini en az 2 NPC’li bir Karakol seviyesine yükselt.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'talk_guide',
        type: 'interact',
        description: 'Rehber Kael ile konuş',
        targetId: 'guide',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'house_two_npcs',
        type: 'build',
        description: 'Yerleşime toplam 2 NPC yerleştir',
        requiredCount: 2,
      }),
    ]),
    rewards: Object.freeze({
      xp: 140,
      copper: 180,
      items: Object.freeze([
        Object.freeze({ itemId: 'wooden_door', count: 2 }),
        Object.freeze({ itemId: 'torch', count: 10 }),
      ]),
    }),
  }),
  Object.freeze({
    id: 'explore_biomes',
    title: 'Dört Rüzgârın Kâşifi',
    description:
      'Dünyanın farklı element bölgelerine yolculuk yaparak 4 farklı biyomu keşfet ve haritanı genişlet.',
    category: 'exploration',
    objectives: Object.freeze([
      Object.freeze({
        id: 'discover_4_biomes',
        type: 'explore',
        description: '4 farklı biyom keşfet',
        targetId: 'biome',
        requiredCount: 4,
      }),
    ]),
    rewards: Object.freeze({
      xp: 260,
      copper: 300,
      ancientTokens: 2,
      items: Object.freeze([Object.freeze({ itemId: 'ancient_waystone', count: 1 })]),
    }),
  }),
  Object.freeze({
    id: 'explore_temples',
    title: 'Kadim Tapınakların Sırrı',
    description:
      'Yeraltında ve element diyarlarında saklı 3 Zindan veya Element Tapınağını bul.',
    category: 'exploration',
    objectives: Object.freeze([
      Object.freeze({
        id: 'discover_3_dungeons',
        type: 'discover',
        description: '3 Zindan / Element Tapınağı keşfet',
        targetId: 'dungeon',
        requiredCount: 3,
      }),
    ]),
    rewards: Object.freeze({
      xp: 320,
      copper: 380,
      ancientTokens: 2,
      items: Object.freeze([Object.freeze({ itemId: 'dungeon_key', count: 1 })]),
    }),
  }),
  Object.freeze({
    id: 'hunt_slimes',
    title: 'Orman Temizliği',
    description:
      'Yerleşim çevresinde çoğalan 5 Orman veya Ateş Slime’ını alt et.',
    category: 'hunt',
    objectives: Object.freeze([
      Object.freeze({
        id: 'kill_slimes',
        type: 'kill',
        description: '5 Slime yen',
        targetIds: Object.freeze(['forest_slime', 'fire_slime']),
        requiredCount: 5,
      }),
    ]),
    rewards: Object.freeze({
      xp: 110,
      copper: 120,
      items: Object.freeze([Object.freeze({ itemId: 'health_potion', count: 2 })]),
    }),
  }),
  Object.freeze({
    id: 'hunt_night',
    title: 'Gece Avcısı',
    description:
      'Gece çöktüğünde ortaya çıkan tehlikeli yaratıklardan 4 tanesini yen.',
    category: 'hunt',
    objectives: Object.freeze([
      Object.freeze({
        id: 'kill_night_enemies',
        type: 'kill',
        description: 'Gece düşmanlarından 4 tane yen',
        targetIds: Object.freeze(['shadow_wolf', 'night_bat', 'dark_skeleton']),
        requiredCount: 4,
      }),
    ]),
    rewards: Object.freeze({
      xp: 220,
      copper: 260,
      ancientTokens: 1,
      items: Object.freeze([Object.freeze({ itemId: 'mana_potion', count: 3 })]),
    }),
  }),
  Object.freeze({
    id: 'craft_iron_gear',
    title: 'Demircinin Çırağı',
    description:
      'Ocakta Demir Külçesi erit ve Örs başında bir Demir Kılıç veya Demir Kazma döv.',
    category: 'gather_craft',
    objectives: Object.freeze([
      Object.freeze({
        id: 'craft_iron_ingots',
        type: 'craft',
        description: '4 Demir Külçesi üret',
        targetId: 'iron_ingot',
        requiredCount: 4,
      }),
      Object.freeze({
        id: 'craft_iron_tool_or_weapon',
        type: 'craft',
        description: '1 Demir Kılıç veya Demir Kazma üret',
        targetIds: Object.freeze(['iron_sword', 'iron_pickaxe']),
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 190,
      copper: 240,
      items: Object.freeze([Object.freeze({ itemId: 'iron_ingot', count: 3 })]),
    }),
  }),
  Object.freeze({
    id: 'repeatable_bounty',
    title: 'Yerleşim Av Sözleşmesi',
    description:
      'Tekrarlanabilir av görevi: Dünyadaki herhangi 6 düşmanı yenerek yerleşim güvenliğine katkı sağla ve ödülünü topla.',
    category: 'repeatable',
    repeatable: true,
    objectives: Object.freeze([
      Object.freeze({
        id: 'kill_any_6',
        type: 'kill',
        description: 'Herhangi 6 düşman yen',
        requiredCount: 6,
      }),
    ]),
    rewards: Object.freeze({
      xp: 150,
      copper: 200,
    }),
  }),
  // v1.6.1 Optional 5th-Element Frost Side Quests
  Object.freeze({
    id: 'side_frost_expedition',
    title: 'Buzul Keşfi',
    description:
      'Kuzeyin donmuş topraklarına adım at. Buzul Vadisini keşfet ve buz diyarında kol gezen 3 Buz düşmanını alt et.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'discover_frost_glacier',
        type: 'explore',
        description: 'Buzul Vadisi biyomunu keşfet',
        targetId: 'frost_glacier',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'kill_frost_enemies',
        type: 'kill',
        description: '3 Buz düşmanı yen',
        targetIds: Object.freeze(['frost_slime', 'frost_wolf', 'ice_wraith', 'glacier_sentinel']),
        requiredCount: 3,
      }),
    ]),
    rewards: Object.freeze({
      xp: 240,
      copper: 300,
      items: Object.freeze([Object.freeze({ itemId: 'frost_seal', count: 1 })]),
    }),
  }),
  Object.freeze({
    id: 'side_frost_lord',
    title: 'Sonsuz Kışın Sonu',
    description:
      'Ayaz Mührü ile Buzul Vadisinde veya Kadim Sunak üzerinde Ayaz Lordunu çağır ve Sonsuz Kışın Hükümdarını yen.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'defeat_frost_lord',
        type: 'defeat_boss',
        description: 'Ayaz Lordu’nu yen',
        targetId: 'frost_lord',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 450,
      copper: 600,
      ancientTokens: 4,
    }),
  }),
  // v1.8.1 Optional 6th-Element Lightning Side Quests
  Object.freeze({
    id: 'side_storm_expedition',
    title: 'Fırtına Zirveleri Keşfi',
    description:
      'Gökyüzünün yükseklerindeki fırtına adalarına tırman. Fırtına Zirvelerini keşfet ve elektrik yüklü 3 Yıldırım düşmanını alt et.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'discover_storm_peaks',
        type: 'explore',
        description: 'Fırtına Zirveleri biyomunu keşfet',
        targetId: 'storm_peaks',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'kill_lightning_enemies',
        type: 'kill',
        description: '3 Yıldırım düşmanı yen',
        targetIds: Object.freeze([
          'spark_slime',
          'storm_hawk',
          'volt_sentinel',
          'tempest_colossus',
        ]),
        requiredCount: 3,
      }),
    ]),
    rewards: Object.freeze({
      xp: 250,
      copper: 350,
      items: Object.freeze([Object.freeze({ itemId: 'storm_seal', count: 1 })]),
    }),
  }),
  Object.freeze({
    id: 'side_storm_titan',
    title: 'Göklerin Hâkimi',
    description:
      'Fırtına Mührü ile Fırtına Zirvelerinde, Gökyüzü katmanında veya Kadim Sunak üzerinde Fırtına Titanını çağır ve onu alt et.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'defeat_storm_titan',
        type: 'defeat_boss',
        description: 'Fırtına Titanı’nı yen',
        targetId: 'storm_titan',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 500,
      copper: 650,
      ancientTokens: 4,
    }),
  }),
  // v3.4.2 New Progression & System Mastery Quests (6 Quests)
  Object.freeze({
    id: 'side_full_armor_set',
    title: 'Tam Donanım (3/3 Zırh Seti)',
    description:
      'Miğfer, Göğüslük ve Dizlikten oluşan herhangi bir 3/3 zırh setini tamamlayıp kuşanarak güçlü Set Bonusunu uyandır.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'equip_full_armor_set',
        type: 'milestone',
        description: 'Herhangi bir 3/3 zırh setini kuşan (Set Bonusu aktif)',
        targetId: 'full_armor_set',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 240,
      copper: 300,
      items: Object.freeze([Object.freeze({ itemId: 'earth_emerald', count: 1 })]),
    }),
    guideHint: 'Envanterde (I) aynı sete ait Miğfer, Göğüslük ve Dizliği kuşan.',
  }),
  Object.freeze({
    id: 'side_master_blacksmith',
    title: 'Usta Demirciye Uğra',
    description:
      'Ekipman kalitesini ve soketlerini geliştirmek için Demirci Borin\'de bir eşyayı yeniden döv veya Mücevher Tezgâhında bir mücevher soketle.',
    category: 'gather_craft',
    objectives: Object.freeze([
      Object.freeze({
        id: 'reforge_or_socket_gear',
        type: 'milestone',
        description: 'Demircide eşya yeniden döv veya 1 mücevher soketle',
        targetId: 'reforge_or_socket',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 200,
      copper: 250,
      items: Object.freeze([Object.freeze({ itemId: 'health_potion', count: 2 })]),
    }),
    guideHint: 'Demirci Borin ile konuşarak Yeniden Döv veya Mücevher Tezgâhını kullan.',
  }),
  Object.freeze({
    id: 'side_accessory_tinker',
    title: 'Aksesuar Birleştirme',
    description:
      'Birleştirme Tezgâhında iki uyumlu aksesuarı tek yuvada birleştirerek üstün hareket ve savaş becerileri kazan.',
    category: 'gather_craft',
    objectives: Object.freeze([
      Object.freeze({
        id: 'craft_combined_accessory',
        type: 'craft',
        description: 'Birleştirme Tezgâhında 1 birleşik aksesuar üret',
        targetIds: Object.freeze([
          'storm_boots',
          'skywalker_boots',
          'mountaineer_gear',
          'harmony_band',
          'obsidian_emblem',
          'spelunker_charm',
        ]),
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 260,
      copper: 350,
      items: Object.freeze([Object.freeze({ itemId: 'mana_potion', count: 2 })]),
    }),
    guideHint: 'Birleştirme Tezgâhı (Tinkerer) yanında C Üretim panelini aç.',
  }),
  Object.freeze({
    id: 'side_grimoire_mastery',
    title: 'Grimoire & Büyü Ustalığı',
    description:
      'Bağımsız bir Grimoire kitabı veya Katalizör Asa ile güçlendirilmiş bir büyü kullanarak savaş alanında bir düşmanı alt et.',
    category: 'hunt',
    objectives: Object.freeze([
      Object.freeze({
        id: 'grimoire_spell_kill',
        type: 'milestone',
        description: 'Grimoire veya Katalizör Asa büyüsüyle 1 düşman yen',
        targetId: 'grimoire_spell_kill',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 220,
      copper: 280,
      items: Object.freeze([Object.freeze({ itemId: 'mana_potion', count: 3 })]),
    }),
    guideHint: 'Elinde Grimoire veya Katalizör Asa varken büyüyle bir düşmanı yen.',
  }),
  Object.freeze({
    id: 'side_companion_mount',
    title: 'Yoldaş & Binek Yolculuğu',
    description:
      'Geniş dünyayı hızla aşmak ve karanlık mağaraları aydınlatmak için bir Yoldaş Ruh veya Binek kuşan ve V tuşuyla bineğini çağır.',
    category: 'exploration',
    objectives: Object.freeze([
      Object.freeze({
        id: 'summon_companion_mount',
        type: 'milestone',
        description: 'Bineğini kuşan ve V tuşuyla çağır',
        targetId: 'mount_summoned',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 240,
      copper: 300,
      items: Object.freeze([Object.freeze({ itemId: 'elixir_of_renewal', count: 1 })]),
    }),
    guideHint: 'Envanter (I) Binek yuvasına bir binek tak ve sahnede V tuşuna bas.',
  }),
  Object.freeze({
    id: 'side_codex_explorer',
    title: 'Kadim Kodeks Kâşifi',
    description:
      'Dünyadaki eşyaları ve yaratıkları belgeleyerek Kadim Kodeksi zenginleştir: 15 farklı eşya keşfet ve 1 yaratığın 2. kademe Bestiary kaydını (5 yenme) aç.',
    category: 'exploration',
    objectives: Object.freeze([
      Object.freeze({
        id: 'codex_discover_15',
        type: 'milestone',
        description: 'Kadim Kodekste 15 farklı eşya keşfet',
        targetId: 'codex_15_items',
        requiredCount: 15,
      }),
      Object.freeze({
        id: 'bestiary_unlock_t2',
        type: 'milestone',
        description: 'Bestiary\'de 1 yaratığın 2. kademesini (5 yenme) aç',
        targetId: 'bestiary_tier2',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 300,
      copper: 400,
      ancientTokens: 2,
    }),
    guideHint: 'K tuşuyla Kadim Kodeksi açarak keşiflerini ve Bestiary kademelerini incele.',
  }),
  // ============================================================================
  // v3.5.0 — Dynamic World Event & Meteor Quests (+3 -> Total 25)
  // ============================================================================
  Object.freeze({
    id: 'side_blood_moon_trial',
    title: 'Kızıl Geceye Diren',
    description:
      'Gökyüzü kızıl aya büründüğünde gece boyunca hayatta kal veya 5 Kanlı Ay yaratığını alt et.',
    category: 'hunt',
    objectives: Object.freeze([
      Object.freeze({
        id: 'survive_blood_moon',
        type: 'milestone',
        description: 'Kanlı Ay\'ı atlat veya 5 Kanlı Ay düşmanı yen',
        targetId: 'blood_moon_survived',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 380,
      copper: 440,
      ancientTokens: 2,
      items: Object.freeze([
        Object.freeze({ itemId: 'blood_shard', count: 4, rarity: 'uncommon' as const }),
      ]),
    }),
    guideHint: 'Gece Kanlı Ay\'ı bekle veya Örs\'te Kanlı Mühür üretip gece kullan.',
  }),
  Object.freeze({
    id: 'side_repel_invasion',
    title: 'İstilayı Püskürt',
    description:
      'Elemental akıncı dalgalarına karşı köyünü savun ve bir Element İstilası\'nı %100 zaferle tamamla.',
    category: 'hunt',
    objectives: Object.freeze([
      Object.freeze({
        id: 'complete_invasion',
        type: 'milestone',
        description: '1 Element İstilası\'nı %100 tamamla',
        targetId: 'invasion_defeated',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 450,
      copper: 500,
      ancientTokens: 2,
    }),
    guideHint: 'Tezgâhta İstila Sancağı üretip kullanarak veya doğal istilayı püskürterek tamamla.',
  }),
  Object.freeze({
    id: 'side_star_miner',
    title: 'Yıldız Madencisi',
    description:
      'Dünya Haritasında (M) işaretlenen Göktaşı Krateri\'ni keşfet, 12 Göktaşı Cevheri topla ve Fırın\'da 3 Göktaşı Külçesi erit.',
    category: 'exploration',
    objectives: Object.freeze([
      Object.freeze({
        id: 'collect_meteor_ore_12',
        type: 'collect',
        description: '12 Göktaşı Cevheri topla',
        targetId: 'meteor_ore',
        requiredCount: 12,
      }),
      Object.freeze({
        id: 'craft_meteor_bar_3',
        type: 'craft',
        description: '3 Göktaşı Külçesi erit',
        targetId: 'meteor_bar',
        requiredCount: 3,
      }),
    ]),
    rewards: Object.freeze({
      xp: 420,
      copper: 480,
      ancientTokens: 2,
      items: Object.freeze([
        Object.freeze({ itemId: 'meteor_bar', count: 4, rarity: 'rare' as const }),
      ]),
    }),
    guideHint: 'Örs\'te Göktaşı Çağırıcı üretip göktaşı düşür, krateri Demir/Altın kazmayla kaz ve Fırın\'da erit.',
  }),
  // v3.6.0 Base Defense & NPC Happiness Side Quests
  Object.freeze({
    id: 'side_base_defender',
    title: 'Üs Savunucusu',
    description:
      'Üssünü istilalardan korumak için 1 otomatik savunma tareti yerleştir ve taretle en az 1 düşmanı vur.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'place_turret_1',
        type: 'milestone',
        description: '1 Savunma Tareti yerleştir',
        targetId: 'turret_placed',
        requiredCount: 1,
      }),
      Object.freeze({
        id: 'turret_hit_enemy_1',
        type: 'milestone',
        description: 'Savunma Tareti ile 1 düşmanı vur',
        targetId: 'turret_hit_enemy',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 320,
      copper: 360,
      ancientTokens: 1,
      items: Object.freeze([
        Object.freeze({ itemId: 'copper_wire', count: 12, rarity: 'common' as const }),
      ]),
    }),
    guideHint: 'Örs veya Mekanik Tezgâhta Otomatik Ok Tareti üretip düz zemine koy; kablo bağlarsan %20 hızlanır.',
  }),
  Object.freeze({
    id: 'side_peaceful_settlement',
    title: 'Huzurlu Yerleşim',
    description:
      'En az 1 yerleşik NPC\'yi sevdiği biyomda veya ideal komşu dengesiyle "Mutlu" ya da "Çok Mutlu" seviyesine ulaştır.',
    category: 'side',
    objectives: Object.freeze([
      Object.freeze({
        id: 'reach_npc_happy_1',
        type: 'milestone',
        description: 'En az 1 NPC\'yi Mutlu veya Çok Mutlu yap',
        targetId: 'npc_happy_reached',
        requiredCount: 1,
      }),
    ]),
    rewards: Object.freeze({
      xp: 300,
      copper: 340,
      ancientTokens: 1,
      items: Object.freeze([
        Object.freeze({ itemId: 'chandelier_iron', count: 1, rarity: 'uncommon' as const }),
      ]),
    }),
    guideHint: 'NPC\'leri (N) sevdikleri biyomdaki evlere 1-2 komşulu dengeli gruplar hâlinde yerleştirerek indirim aç.',
  }),
]);

const QUEST_BY_ID = new Map<string, QuestDefinition>();
for (const q of QUEST_DEFINITIONS) {
  QUEST_BY_ID.set(q.id, q);
}

export function getQuestById(id: string): QuestDefinition | undefined {
  return QUEST_BY_ID.get(id);
}

export function getAllQuests(): readonly QuestDefinition[] {
  return QUEST_DEFINITIONS;
}
