import type { AchievementCategoryId, AchievementDefinition } from './types';

export const ACHIEVEMENT_CATEGORIES: ReadonlyArray<{
  readonly id: AchievementCategoryId;
  readonly label: string;
  readonly icon: string;
}> = Object.freeze([
  { id: 'exploration', label: 'Keşif & Hayatta Kalma', icon: '🧭' },
  { id: 'crafting', label: 'Madencilik & Üretim', icon: '⚒' },
  { id: 'combat', label: 'Savaş & Bosslar', icon: '⚔' },
  { id: 'events', label: 'Olaylar & Yerleşim', icon: '🌙' },
  { id: 'mastery', label: 'Ustalık & Uzman', icon: '👑' },
]);

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = Object.freeze([
  // Keşif & Hayatta Kalma (5)
  Object.freeze({
    id: 'first_step',
    title: 'İlk Adım',
    description: 'Macerana başladın ve kadim dünyaya ilk adımını attın.',
    category: 'exploration',
    icon: '🥾',
  }),
  Object.freeze({
    id: 'underground_explorer',
    title: 'Yer Altı Kâşifi',
    description: 'Yüzeyin altındaki mağara ve maden katmanlarına in.',
    category: 'exploration',
    icon: '🕯',
  }),
  Object.freeze({
    id: 'biome_traveler',
    title: 'Biyom Gezgini',
    description: 'En az 4 farklı biyomu keşfet.',
    category: 'exploration',
    icon: '🗺',
  }),
  Object.freeze({
    id: 'dungeon_conqueror',
    title: 'Zindan Fatihi',
    description: 'Bir zindan veya tapınak rün bulmacasını çöz.',
    category: 'exploration',
    icon: '🏛',
  }),
  Object.freeze({
    id: 'interdimensional',
    title: 'Boyutlar Arası',
    description: 'Boyutsal Bağlantı Kesesini bir sandığa bağla.',
    category: 'exploration',
    icon: '🌀',
  }),
  Object.freeze({
    id: 'outer_realms_breach',
    title: 'Sınır Kıran',
    description: 'Kadim Sınır Kalkanlarını parçala ve Dış Diyarların kapılarını aç.',
    category: 'exploration',
    icon: '🌌',
  }),
  Object.freeze({
    id: 'outer_realms_explorer',
    title: 'Dış Diyar Kâşifi',
    description: 'Hem Astral Hiçlik Yarığını hem de Kızıl Güneş Harabelerini keşfet.',
    category: 'exploration',
    icon: '🧭',
  }),
  Object.freeze({
    id: 'enter_deep_abyss',
    title: 'Karanlığa İniş',
    description: 'Dünyanın en derinindeki Kara Uçurum katmanına in veya Gölge / Uçurum Çekirdeği Cevheri topla.',
    category: 'exploration',
    icon: '🕳',
  }),
  Object.freeze({
    id: 'unlock_biome_dungeon',
    title: 'Mühür Kırıcı',
    description: 'Mühürlü bir Biyom Zindanı kapısını aç ve içeri adım at.',
    category: 'exploration',
    icon: '🗝',
  }),

  // Madencilik & Üretim (5)
  Object.freeze({
    id: 'iron_age',
    title: 'Demir Çağı',
    description: 'Bir Demir Örsü elde et veya yerleştir.',
    category: 'crafting',
    icon: '🔨',
  }),
  Object.freeze({
    id: 'vein_hunter',
    title: 'Damar Avcısı',
    description: 'Damar Kazma (Vein Miner) ile tek seferde 3+ cevher kır.',
    category: 'crafting',
    icon: '⛏',
  }),
  Object.freeze({
    id: 'full_gear',
    title: 'Tam Donanım',
    description: 'Aynı setten 3/3 zırh parçasını birden kuşan.',
    category: 'crafting',
    icon: '🛡',
  }),
  Object.freeze({
    id: 'sturdy_back',
    title: 'Sırtım Sağlam',
    description: '60 yuvalı Büyük Sırt Çantasını kuşan.',
    category: 'crafting',
    icon: '🎒',
  }),
  Object.freeze({
    id: 'legendary_master',
    title: 'Efsanevi Usta',
    description: 'Efsanevi (Legendary) kaliteye sahip bir ekipman üret veya döv.',
    category: 'crafting',
    icon: '✨',
  }),

  // Savaş & Bosslar (6)
  Object.freeze({
    id: 'first_blood',
    title: 'İlk Kan',
    description: 'Toplam 25 düşmanı alt et.',
    category: 'combat',
    icon: '🩸',
  }),
  Object.freeze({
    id: 'companion_and_rider',
    title: 'Yoldaş & Süvari',
    description: 'Bir evcil hayvan (Pet) veya binek (Mount) kuşan.',
    category: 'combat',
    icon: '🐎',
  }),
  Object.freeze({
    id: 'uproot_guardian',
    title: 'Kökleri Sök',
    description: 'Kadim Kök Muhafızını yen.',
    category: 'combat',
    icon: '🌿',
  }),
  Object.freeze({
    id: 'master_of_four_elements',
    title: 'Dört Elementin Hâkimi',
    description: 'Ateş, Su, Toprak ve Hava Muhafızlarının dördünü de yen.',
    category: 'combat',
    icon: '⚜',
  }),
  Object.freeze({
    id: 'echo_breaker',
    title: 'Yankı Kıran',
    description: 'En az 1 Kadim Yankı (Echo) bossunu alt et.',
    category: 'combat',
    icon: '🔮',
  }),
  Object.freeze({
    id: 'lord_of_balance_slayer',
    title: 'Dengenin Efendisi',
    description: 'Kadim Denge Lordunu yen ve ana hikâyeyi tamamla.',
    category: 'combat',
    icon: '⚖',
  }),
  Object.freeze({
    id: 'slay_void_eye',
    title: 'Astral Avcı',
    description: 'Astral Hiçlik Yarığının efendisi Hiçlik Gözü: Astral Yiyici bossunu yen.',
    category: 'combat',
    icon: '👁',
  }),
  Object.freeze({
    id: 'slay_crimson_pharaoh',
    title: 'Güneşin Fatihi',
    description: 'Kızıl Güneş Harabelerinin hükümdarı Kızıl Firavun: Güneşin Gazabı bossunu yen.',
    category: 'combat',
    icon: '☀',
  }),
  Object.freeze({
    id: 'slay_abyss_sovereign',
    title: 'Uçurumun Efendisi',
    description: 'Kara Uçurumun kadim hükümdarı Kara Uçurum Hükümdarı bossunu yen.',
    category: 'combat',
    icon: '👑',
  }),
  Object.freeze({
    id: 'clear_all_biome_dungeons',
    title: 'Zindanlar Fatihi',
    description: '6 Biyom Zindanının tamamındaki Mini-Bossları alt et.',
    category: 'combat',
    icon: '🏛',
  }),

  // Dünya Olayları & Yerleşim (4)
  Object.freeze({
    id: 'peaceful_town',
    title: 'Huzurlu Kasaba',
    description: 'En az 1 NPC’nin mutluluğunu "Çok Mutlu" seviyesine ulaştır.',
    category: 'events',
    icon: '🏡',
  }),
  Object.freeze({
    id: 'base_defender',
    title: 'Üs Savunucusu',
    description: 'Üssüne en az 1 otomatik savunma tareti yerleştir.',
    category: 'events',
    icon: '🏹',
  }),
  Object.freeze({
    id: 'crimson_dawn',
    title: 'Kızıl Şafak',
    description: 'Bir Kanlı Ay gecesinden sağ çık.',
    category: 'events',
    icon: '🌑',
  }),
  Object.freeze({
    id: 'invasion_breaker',
    title: 'İstila Kıran',
    description: 'Bir Elemental İstilayı başarıyla püskürt.',
    category: 'events',
    icon: '⚡',
  }),

  // Ustalık & Uzman (4)
  Object.freeze({
    id: 'star_miner',
    title: 'Yıldız Madencisi',
    description: 'Göktaşı (Meteor) Cevheri topla.',
    category: 'mastery',
    icon: '☄',
  }),
  Object.freeze({
    id: 'codex_scholar',
    title: 'Kodeks Bilgini',
    description: 'Kadim Kodeks’te 100 veya daha fazla eşyayı keşfet.',
    category: 'mastery',
    icon: '📖',
  }),
  Object.freeze({
    id: 'expert_challenger',
    title: 'Uzman Meydan Okuyucu',
    description: 'Uzman (Expert) veya üstü zorlukta bir boss yen.',
    category: 'mastery',
    icon: '🔥',
    expertBadge: true,
  }),
  Object.freeze({
    id: 'flawless_summit',
    title: 'Kusursuz Zirve',
    description: 'Uzman (Expert) veya üstü zorlukta Kadim Denge Lordunu yen.',
    category: 'mastery',
    icon: '👑',
    secret: true,
    expertBadge: true,
  }),
]);

export const TOTAL_ACHIEVEMENTS = ACHIEVEMENT_DEFINITIONS.length;

const ACHIEVEMENT_BY_ID = new Map<string, AchievementDefinition>(
  ACHIEVEMENT_DEFINITIONS.map((def) => [def.id, def])
);

export function getAchievementById(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENT_BY_ID.get(id);
}
