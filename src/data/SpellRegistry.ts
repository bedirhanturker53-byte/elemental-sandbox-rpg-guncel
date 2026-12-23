import type { BiomeId, PlayableElementId, SpellData } from './types';

export const ACTIVE_SPELL_SLOT_COUNT = 4;

export const SPELL_DEFINITIONS: readonly SpellData[] = Object.freeze([
  // ==================== ATEŞ (FIRE — 4) ====================
  Object.freeze({
    id: 'fireball',
    name: 'Ateş Topu',
    element: 'fire',
    manaCost: 18,
    cooldownMs: 1700,
    baseDamage: 17,
    effectType: 'projectile',
    statusEffectId: 'burning',
    statusDurationMs: 4000,
    statusPower: 4,
    starterUnlocked: true,
    unlockCondition: Object.freeze({ starter: true }),
    unlockConditionText: 'Başlangıç büyüsü',
    reactionHint: 'Islak hedef -> Buhar Patlaması | Sersem hedef -> Magma Çatlağı',
    iconKey: 'spell_fireball',
    description:
      'İmleç yönüne alev topu fırlatır; çarpışmada küçük alan patlaması ve 4 sn Yanma uygular.',
  }),
  Object.freeze({
    id: 'flame_wave',
    name: 'Alev Dalgası',
    element: 'fire',
    manaCost: 20,
    cooldownMs: 2600,
    baseDamage: 26,
    effectType: 'wave',
    statusEffectId: 'burning',
    statusDurationMs: 4500,
    statusPower: 7,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      minLevel: 2,
      anyItemIds: Object.freeze(['fire_crystal']),
    }),
    unlockConditionText: 'Seviye 2 veya Ateş Kristali',
    reactionHint: 'Önündeki hedefleri yakar; Hava ile Alev Girdabı kurar',
    iconKey: 'spell_flame_wave',
    description:
      'İmleç yönüne geniş bir alev dalgası gönderir; yolundaki tüm düşmanlara hasar ve 4.5 sn Yanma uygular.',
  }),
  Object.freeze({
    id: 'lava_burst',
    name: 'Lav Patlaması',
    element: 'fire',
    manaCost: 26,
    cooldownMs: 4200,
    baseDamage: 38,
    effectType: 'ground_burst',
    statusEffectId: 'burning',
    statusDurationMs: 5000,
    statusPower: 9,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['fire_iron_ore']),
      anyDefeatedBossIds: Object.freeze(['ancient_root_guardian']),
      anyWorldFlags: Object.freeze(['root_guardian_defeated']),
    }),
    unlockConditionText: 'Ateş Demiri Cevheri veya Kadim Kök Muhafızı',
    reactionHint: 'Islak/Sersem gruplarda büyük Buhar veya Magma patlaması tetikler',
    iconKey: 'spell_lava_burst',
    description:
      'İmleç noktasında volkanik magma patlaması oluşturur; yüksek ateş hasarı ve güçlü Yanma verir.',
  }),
  Object.freeze({
    id: 'fire_ring_spell',
    name: 'Ateş Çemberi',
    element: 'fire',
    manaCost: 30,
    cooldownMs: 5800,
    baseDamage: 36,
    effectType: 'ring',
    statusEffectId: 'burning',
    statusDurationMs: 5000,
    statusPower: 8,
    secondaryStatusEffectId: 'knockback',
    secondaryStatusDurationMs: 360,
    secondaryStatusPower: 220,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDefeatedBossIds: Object.freeze(['fire_guardian']),
      anyWorldFlags: Object.freeze(['fire_guardian_defeated']),
    }),
    unlockConditionText: 'Ateş Muhafızı yenildiğinde',
    reactionHint: '360° ateş halkası; çevrendeki Islak hedefleri anında patlatır',
    iconKey: 'spell_fire_ring_spell',
    description:
      'Oyuncunun etrafında 360° kavurucu ateş çemberi patlatır; düşmanları geri iter ve tutuşturur.',
  }),

  // ==================== SU (WATER — 4) ====================
  Object.freeze({
    id: 'water_shield',
    name: 'Su Kalkanı',
    element: 'water',
    manaCost: 22,
    cooldownMs: 6500,
    baseDamage: 8,
    effectType: 'self_shield',
    statusEffectId: 'shielded',
    statusDurationMs: 5000,
    statusPower: 35,
    secondaryStatusEffectId: 'wet',
    secondaryStatusDurationMs: 4000,
    secondaryStatusPower: 15,
    starterUnlocked: true,
    unlockCondition: Object.freeze({ starter: true }),
    unlockConditionText: 'Başlangıç büyüsü',
    reactionHint: 'Yakındaki düşmanları Islatır -> Ateş/Toprak kombolarını açar',
    iconKey: 'spell_water_shield',
    description:
      '5 sn boyunca gelen hasarı %35 azaltan Su Kalkanı açar; yakındaki hedefleri Islatır ve Yavaşlatır.',
  }),
  Object.freeze({
    id: 'water_bolt',
    name: 'Su Oku',
    element: 'water',
    manaCost: 11,
    cooldownMs: 950,
    baseDamage: 19,
    effectType: 'projectile',
    statusEffectId: 'wet',
    statusDurationMs: 4500,
    statusPower: 18,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      minLevel: 2,
      anyItemIds: Object.freeze(['coral_crystal']),
    }),
    unlockConditionText: 'Seviye 2 veya Mercan Kristali',
    reactionHint: 'Uzaktan hızlı Islak uygular; Yanan hedefte Buhar Patlaması yapar',
    iconKey: 'spell_water_bolt',
    description:
      'Hızlı ve düşük manalı bir basınçlı su oku fırlatır; hedefi 4.5 sn Islatır.',
  }),
  Object.freeze({
    id: 'water_wave',
    name: 'Su Dalgası',
    element: 'water',
    manaCost: 22,
    cooldownMs: 3200,
    baseDamage: 27,
    effectType: 'wave',
    statusEffectId: 'wet',
    statusDurationMs: 5000,
    statusPower: 22,
    secondaryStatusEffectId: 'knockback',
    secondaryStatusDurationMs: 360,
    secondaryStatusPower: 230,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['water_silver_ore']),
      anyDefeatedBossIds: Object.freeze(['ancient_root_guardian']),
      anyWorldFlags: Object.freeze(['root_guardian_defeated']),
    }),
    unlockConditionText: 'Su Gümüşü Cevheri veya Kadim Kök Muhafızı',
    reactionHint: 'Geniş hat boyunca Islak yayar -> Taş Dikenler ile Çamur Kilidi',
    iconKey: 'spell_water_wave',
    description:
      'Öne doğru kabaran gelgit dalgası salar; düşmanları geri iter ve 5 sn boyunca Islatır.',
  }),
  Object.freeze({
    id: 'whirlpool_spell',
    name: 'Girdap',
    element: 'water',
    manaCost: 28,
    cooldownMs: 5200,
    baseDamage: 34,
    effectType: 'ground_burst',
    statusEffectId: 'wet',
    statusDurationMs: 5500,
    statusPower: 25,
    secondaryStatusEffectId: 'slow',
    secondaryStatusDurationMs: 3500,
    secondaryStatusPower: 35,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDefeatedBossIds: Object.freeze(['water_guardian']),
      anyWorldFlags: Object.freeze(['water_guardian_defeated']),
    }),
    unlockConditionText: 'Su Muhafızı yenildiğinde',
    reactionHint: 'Düşmanları ıslatıp yavaşlatır; Buhar ve Çamur Kilidi için ideal',
    iconKey: 'spell_whirlpool_spell',
    description:
      'İmleç bölgesinde şiddetli bir su girdabı açar; geniş alana Su hasarı, Islak ve Yavaşlatma uygular.',
  }),

  // ==================== TOPRAK (EARTH — 4) ====================
  Object.freeze({
    id: 'stone_spikes',
    name: 'Taş Dikenler',
    element: 'earth',
    manaCost: 20,
    cooldownMs: 3600,
    baseDamage: 20,
    effectType: 'ground_burst',
    statusEffectId: 'stunned',
    statusDurationMs: 1500,
    statusPower: 1,
    secondaryStatusEffectId: 'knockback',
    secondaryStatusDurationMs: 320,
    secondaryStatusPower: 185,
    starterUnlocked: true,
    unlockCondition: Object.freeze({ starter: true }),
    unlockConditionText: 'Başlangıç büyüsü',
    reactionHint: 'Islak -> Çamur Kilidi | Yanma -> Magma Çatlağı',
    iconKey: 'spell_stone_spikes',
    description:
      'Hedef alanda yerden yükselen taş dikenler çıkarır; 1.5 sn Sersemletme ve Geri Savurma uygular.',
  }),
  Object.freeze({
    id: 'stone_bolt',
    name: 'Kaya Fırlatışı',
    element: 'earth',
    manaCost: 14,
    cooldownMs: 1450,
    baseDamage: 25,
    effectType: 'projectile',
    statusEffectId: 'stunned',
    statusDurationMs: 750,
    statusPower: 1,
    secondaryStatusEffectId: 'knockback',
    secondaryStatusDurationMs: 300,
    secondaryStatusPower: 210,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      minLevel: 2,
      anyItemIds: Object.freeze(['earth_ore']),
    }),
    unlockConditionText: 'Seviye 2 veya Toprak Cevheri',
    reactionHint: 'Uzaktan Çamur Kilidi veya Magma Çatlağı tetikler',
    iconKey: 'spell_stone_bolt',
    description:
      'Ağır ve sarsıcı bir kaya parçası fırlatır; kısa Sersemletme ve güçlü Geri Savurma uygular.',
  }),
  Object.freeze({
    id: 'rock_wall',
    name: 'Kaya Duvarı',
    element: 'earth',
    manaCost: 22,
    cooldownMs: 5400,
    baseDamage: 24,
    effectType: 'barrier',
    statusEffectId: 'stunned',
    statusDurationMs: 1200,
    statusPower: 1,
    secondaryStatusEffectId: 'knockback',
    secondaryStatusDurationMs: 360,
    secondaryStatusPower: 240,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['ancient_stone']),
      anyDefeatedBossIds: Object.freeze(['ancient_root_guardian']),
      anyWorldFlags: Object.freeze(['root_guardian_defeated']),
    }),
    unlockConditionText: 'Kadim Taş veya Kadim Kök Muhafızı',
    reactionHint: '4 sn enerji bariyeri diker; sarsıntıyla Çamur/Magma tetikler',
    iconKey: 'spell_rock_wall',
    description:
      'Dünya bloklarını bozmadan 4 sn süren geçici kaya enerji bariyeri yükseltir; yakındaki düşmanları iter ve sersemletir.',
  }),
  Object.freeze({
    id: 'earth_shield',
    name: 'Toprak Kalkanı',
    element: 'earth',
    manaCost: 28,
    cooldownMs: 7500,
    baseDamage: 30,
    effectType: 'self_shield',
    statusEffectId: 'shielded',
    statusDurationMs: 6500,
    statusPower: 50,
    secondaryStatusEffectId: 'stunned',
    secondaryStatusDurationMs: 1200,
    secondaryStatusPower: 1,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDefeatedBossIds: Object.freeze(['earth_guardian']),
      anyWorldFlags: Object.freeze(['earth_guardian_defeated']),
    }),
    unlockConditionText: 'Toprak Muhafızı yenildiğinde',
    reactionHint: '%50 hasar azaltma + çevresel Toprak şokuyla Çamur/Magma kombosu',
    iconKey: 'spell_earth_shield',
    description:
      '6.5 sn boyunca ağır taş zırh kalkanı oluşturur ve çevredeki düşmanlara sersemletici sarsıntı yayar.',
  }),

  // ==================== HAVA (AIR — 4) ====================
  Object.freeze({
    id: 'wind_blade',
    name: 'Rüzgâr Bıçağı',
    element: 'air',
    manaCost: 14,
    cooldownMs: 1250,
    baseDamage: 13,
    effectType: 'projectile',
    statusEffectId: 'knockback',
    statusDurationMs: 380,
    statusPower: 260,
    starterUnlocked: true,
    unlockCondition: Object.freeze({ starter: true }),
    unlockConditionText: 'Başlangıç büyüsü',
    reactionHint: 'Yanan hedefe vur -> Alev Girdabı (Yanmayı 5 karoya yayar)',
    iconKey: 'spell_wind_blade',
    description:
      'Hızlı ve delici rüzgâr bıçağı fırlatır; hedeflere güçlü Geri Savurma uygular.',
  }),
  Object.freeze({
    id: 'air_leap',
    name: 'Hava Sıçrayışı',
    element: 'air',
    manaCost: 16,
    cooldownMs: 3600,
    baseDamage: 20,
    effectType: 'leap',
    statusEffectId: 'knockback',
    statusDurationMs: 360,
    statusPower: 240,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      minLevel: 2,
      anyItemIds: Object.freeze(['sky_crystal']),
    }),
    unlockConditionText: 'Seviye 2 veya Gök Kristali',
    reactionHint: 'Kalkış patlaması Yanan düşmanlarda Alev Girdabı tetikler',
    iconKey: 'spell_air_leap',
    description:
      'İmleç yönüne doğru rüzgâr itişiyle yükseğe sıçrar; kalkış noktasındaki düşmanları hava şokuyla savurur.',
  }),
  Object.freeze({
    id: 'wind_burst',
    name: 'Rüzgâr Patlaması',
    element: 'air',
    manaCost: 22,
    cooldownMs: 4200,
    baseDamage: 26,
    effectType: 'ring',
    statusEffectId: 'knockback',
    statusDurationMs: 420,
    statusPower: 310,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['sky_crystal']),
      anyDefeatedBossIds: Object.freeze(['ancient_root_guardian']),
      anyWorldFlags: Object.freeze(['root_guardian_defeated']),
    }),
    unlockConditionText: 'Gök Kristali veya Kadim Kök Muhafızı',
    reactionHint: '360° hava şoku; tek Yanan hedeften tüm gruba Alev Girdabı yayar',
    iconKey: 'spell_wind_burst',
    description:
      'Oyuncunun çevresinde 360° fırtına patlaması yaratır; yakın düşmanları uzağa fırlatır ve ateşi körükler.',
  }),
  Object.freeze({
    id: 'tornado_spell',
    name: 'Hortum',
    element: 'air',
    manaCost: 30,
    cooldownMs: 6200,
    baseDamage: 20,
    effectType: 'projectile',
    statusEffectId: 'knockback',
    statusDurationMs: 380,
    statusPower: 230,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDefeatedBossIds: Object.freeze(['air_guardian']),
      anyWorldFlags: Object.freeze(['air_guardian_defeated']),
    }),
    unlockConditionText: 'Hava Muhafızı yenildiğinde',
    reactionHint: 'Yavaş ilerleyen çoklu vuruşlu hortum; Alev Girdabı zinciri kurar',
    iconKey: 'spell_tornado_spell',
    description:
      'İleri doğru yavaşça süzülen delici bir hortum çağırır; yolundaki düşmanlara art arda hava hasarı ve itme verir.',
  }),

  // ==================== BUZ (FROST — 4) ====================
  Object.freeze({
    id: 'ice_shard',
    name: 'Buz Parçası',
    element: 'frost',
    manaCost: 11,
    cooldownMs: 900,
    baseDamage: 20,
    effectType: 'projectile',
    statusEffectId: 'chilled',
    statusDurationMs: 3500,
    statusPower: 25,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDiscoveredBiomes: Object.freeze(['frost_glacier'] as readonly BiomeId[]),
      anyItemIds: Object.freeze(['ice_block', 'frost_crystal']),
    }),
    unlockConditionText: 'Buzul Vadisi keşfi veya Buz Bloğu / Buz Kristali',
    reactionHint: 'Islak hedef -> Donma Kırılması | Yanan hedef -> Termal Şok',
    iconKey: 'spell_ice_shard',
    description:
      'Hızlı ve düşük manalı keskin bir buz parçası fırlatır; hedefe Buz hasarı ve 3.5 sn Üşüme (-%25 hız) uygular.',
  }),
  Object.freeze({
    id: 'frost_nova',
    name: 'Buz Patlaması',
    element: 'frost',
    manaCost: 19,
    cooldownMs: 3400,
    baseDamage: 28,
    effectType: 'ring',
    statusEffectId: 'chilled',
    statusDurationMs: 4000,
    statusPower: 25,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['frost_crystal']),
    }),
    unlockConditionText: 'Buz Kristali toplandığında',
    reactionHint: '360° buz şoku; çevredeki Islak/Yanan düşmanlarda kombo tetikler',
    iconKey: 'spell_frost_nova',
    description:
      'Oyuncunun etrafında 360° dondurucu buz patlaması yayar; yakındaki tüm hedeflere Buz hasarı ve 4 sn Üşüme verir.',
  }),
  Object.freeze({
    id: 'glacier_lance',
    name: 'Buzul Mızrağı',
    element: 'frost',
    manaCost: 18,
    cooldownMs: 2200,
    baseDamage: 34,
    effectType: 'projectile',
    statusEffectId: 'chilled',
    statusDurationMs: 3500,
    statusPower: 25,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['frost_iron_ore']),
    }),
    unlockConditionText: 'Buz Demiri Cevheri toplandığında',
    reactionHint: 'Delici yüksek hasarlı mızrak; hat boyunca Donma Kırılması & Termal Şok açar',
    iconKey: 'spell_glacier_lance',
    description:
      'Çok hızlı ve delici bir buzul mızrağı fırlatır; yolundaki tüm düşmanları delerek ağır Buz hasarı ve Üşüme uygular.',
  }),
  Object.freeze({
    id: 'blizzard_aura',
    name: 'Tipi Kalkanı',
    element: 'frost',
    manaCost: 22,
    cooldownMs: 6200,
    baseDamage: 22,
    effectType: 'self_shield',
    statusEffectId: 'shielded',
    statusDurationMs: 5000,
    statusPower: 40,
    secondaryStatusEffectId: 'chilled',
    secondaryStatusDurationMs: 4500,
    secondaryStatusPower: 25,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['frost_iron_ingot']),
      requiredDiscoveredBiomeAndFlag: Object.freeze({
        biomeId: 'frost_glacier' as BiomeId,
        flag: 'root_guardian_defeated',
      }),
    }),
    unlockConditionText: 'Buz Demiri Külçesi veya Buzul Vadisi + Kök Muhafızı',
    reactionHint: '5 sn Kalkan + çevredeki hedeflere Üşüme -> Ateş/Su kombolarına hazırlar',
    iconKey: 'spell_blizzard_aura',
    description:
      '5 sn boyunca koruyucu buz kalkanı açar ve çevredeki düşmanlara soğuk tipi şokuyla Üşüme uygular.',
  }),

  // ==================== YILDIRIM (LIGHTNING — 4) ====================
  Object.freeze({
    id: 'spark_bolt',
    name: 'Kıvılcım Oku',
    element: 'lightning',
    manaCost: 10,
    cooldownMs: 850,
    baseDamage: 21,
    effectType: 'projectile',
    statusEffectId: 'shocked',
    statusDurationMs: 3500,
    statusPower: 20,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyDiscoveredBiomes: Object.freeze(['storm_peaks'] as readonly BiomeId[]),
      anyItemIds: Object.freeze(['thunder_ore', 'lightning_crystal']),
    }),
    unlockConditionText: 'Fırtına Zirveleri keşfi veya Gök Gürültüsü Cevheri / Yıldırım Kristali',
    reactionHint: 'Islak hedef -> Elektro-İletim | Yanan hedef -> Aşırı Yüklenme',
    iconKey: 'spell_spark_bolt',
    description:
      'Çok hızlı ve düşük manalı bir elektrik oku fırlatır; hedefe Yıldırım hasarı ve 3.5 sn Şok (+%20 alınan kritik hasar) uygular.',
  }),
  Object.freeze({
    id: 'chain_lightning',
    name: 'Zincir Şimşek',
    element: 'lightning',
    manaCost: 19,
    cooldownMs: 2400,
    baseDamage: 29,
    effectType: 'chain',
    statusEffectId: 'shocked',
    statusDurationMs: 4000,
    statusPower: 20,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['lightning_crystal']),
    }),
    unlockConditionText: 'Yıldırım Kristali toplandığında',
    reactionHint: 'Anlık zikzak şimşek; 5.5 karo içindeki 3 ek hedefe sıçrar ve kombo patlatır',
    iconKey: 'spell_chain_lightning',
    description:
      'İmleç yönündeki ilk hedefe anlık zikzak şimşek çakar; 5.5 karo içindeki en fazla 3 yakın düşmana daha sıçrayıp Şok uygular.',
  }),
  Object.freeze({
    id: 'thunder_strike',
    name: 'Yıldırım Düşüşü',
    element: 'lightning',
    manaCost: 23,
    cooldownMs: 3800,
    baseDamage: 42,
    effectType: 'sky_strike',
    statusEffectId: 'shocked',
    statusDurationMs: 4500,
    statusPower: 20,
    secondaryStatusEffectId: 'stunned',
    secondaryStatusDurationMs: 650,
    secondaryStatusPower: 1,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['thunder_ore']),
    }),
    unlockConditionText: 'Gök Gürültüsü Cevheri toplandığında',
    reactionHint: 'Gökyüzünden inen dikey yıldırım sütunu; Yanan gruplarda dev Aşırı Yüklenme',
    iconKey: 'spell_thunder_strike',
    description:
      'İmleç noktasına gökyüzünden dikey zikzak yıldırım indirir; geniş alana yüksek hasar, Şok ve kısa sarsıntı verir.',
  }),
  Object.freeze({
    id: 'static_field',
    name: 'Statik Alan',
    element: 'lightning',
    manaCost: 20,
    cooldownMs: 5500,
    baseDamage: 26,
    effectType: 'self_shield',
    statusEffectId: 'shielded',
    statusDurationMs: 4200,
    statusPower: 35,
    secondaryStatusEffectId: 'shocked',
    secondaryStatusDurationMs: 4500,
    secondaryStatusPower: 20,
    starterUnlocked: false,
    unlockCondition: Object.freeze({
      anyItemIds: Object.freeze(['volt_ingot']),
      requiredDiscoveredBiomeAndFlag: Object.freeze({
        biomeId: 'storm_peaks' as BiomeId,
        flag: 'root_guardian_defeated',
      }),
    }),
    unlockConditionText: 'Volt Külçesi veya Fırtına Zirveleri + Kök Muhafızı',
    reactionHint: '360° elektrik dalgası + kısa Kalkan; çevrendeki Islak/Yanan hedefleri anında tetikler',
    iconKey: 'spell_static_field',
    description:
      'Oyuncunun etrafında 360° elektrik darbe halkası patlatır; düşmanları geri iter, Şok uygular ve 4.2 sn koruyucu Kalkan açar.',
  }),
]);

export const DEFAULT_ACTIVE_SPELL_IDS: readonly (string | null)[] = Object.freeze([
  'fireball',
  'water_shield',
  'stone_spikes',
  'wind_blade',
]);

export const STARTER_UNLOCKED_SPELL_IDS: readonly string[] = Object.freeze(
  SPELL_DEFINITIONS.filter((spell) => spell.starterUnlocked === true).map((spell) => spell.id)
);

const SPELL_BY_ID = new Map<string, SpellData>();
for (const spell of SPELL_DEFINITIONS) {
  SPELL_BY_ID.set(spell.id, spell);
}

export function getSpellById(id: string): SpellData | undefined {
  return SPELL_BY_ID.get(id);
}

export function getAllSpells(): readonly SpellData[] {
  return SPELL_DEFINITIONS;
}

export function getSpellsByElement(element: PlayableElementId): readonly SpellData[] {
  return SPELL_DEFINITIONS.filter((spell) => spell.element === element);
}

export function normalizeActiveSpellSlots(
  raw: readonly (string | null)[] | undefined
): Array<string | null> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...DEFAULT_ACTIVE_SPELL_IDS];
  }
  const normalized: Array<string | null> = [];
  for (let i = 0; i < ACTIVE_SPELL_SLOT_COUNT; i += 1) {
    const candidate = raw[i];
    if (typeof candidate === 'string' && SPELL_BY_ID.has(candidate)) {
      normalized.push(candidate);
    } else if (candidate === null) {
      normalized.push(null);
    } else {
      normalized.push(DEFAULT_ACTIVE_SPELL_IDS[i] ?? null);
    }
  }
  return normalized;
}

export function normalizeUnlockedSpellIds(
  raw: readonly string[] | undefined,
  activeSpells?: readonly (string | null)[]
): string[] {
  const set = new Set<string>(STARTER_UNLOCKED_SPELL_IDS);
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string' && SPELL_BY_ID.has(id)) {
        set.add(id);
      }
    }
  }
  if (Array.isArray(activeSpells)) {
    for (const id of activeSpells) {
      if (typeof id === 'string' && SPELL_BY_ID.has(id)) {
        set.add(id);
      }
    }
  }
  return SPELL_DEFINITIONS.filter((spell) => set.has(spell.id)).map((spell) => spell.id);
}
