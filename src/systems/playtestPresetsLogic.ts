import type {
  BiomeDungeonId,
  BiomeId,
  CharacterBaseStats,
  EnemyBehaviorArchetype,
  Rarity,
} from '../data/types';

export type PlaytestStagePresetId =
  | 'early_game'
  | 'pre_barrier'
  | 'outer_realms'
  | 'abyss_pinnacle';

export interface PlaytestPresetItemEntry {
  readonly itemId: string;
  readonly count: number;
  readonly rarity?: Rarity;
}

export interface PlaytestStagePreset {
  readonly id: PlaytestStagePresetId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly level: number;
  readonly baseStats: CharacterBaseStats;
  readonly unlockOuterRealms: boolean;
  readonly unlockAllBiomeDungeons: boolean;
  readonly equipment: {
    readonly head: string;
    readonly chest: string;
    readonly legs: string;
    readonly accessory1?: string;
    readonly accessory2?: string;
  };
  readonly hotbarItems: readonly PlaytestPresetItemEntry[];
  readonly supplyItems: readonly PlaytestPresetItemEntry[];
}

const STAGE_PRESET_LIST: readonly PlaytestStagePreset[] = [
  {
    id: 'early_game',
    label: '1. Erken Oyun (Sv.3 Demir)',
    shortLabel: 'Erken Oyun',
    description: 'Sv.3, Demir 3/3 Zırh, Demir Kazma, başlangıç silahları ve temel iksirler.',
    level: 3,
    baseStats: {
      strength: 12,
      agility: 11,
      intelligence: 11,
      vitality: 12,
      endurance: 11,
    },
    unlockOuterRealms: false,
    unlockAllBiomeDungeons: false,
    equipment: {
      head: 'iron_helmet',
      chest: 'iron_chestplate',
      legs: 'iron_greaves',
    },
    hotbarItems: [
      { itemId: 'iron_sword', count: 1, rarity: 'uncommon' },
      { itemId: 'iron_pickaxe', count: 1, rarity: 'uncommon' },
      { itemId: 'iron_crossbow', count: 1, rarity: 'uncommon' },
      { itemId: 'apprentice_staff', count: 1, rarity: 'uncommon' },
      { itemId: 'health_potion', count: 10, rarity: 'common' },
      { itemId: 'mana_potion', count: 10, rarity: 'common' },
    ],
    supplyItems: [
      { itemId: 'arrow_fire', count: 80, rarity: 'uncommon' },
      { itemId: 'potion_forest_sap', count: 3, rarity: 'uncommon' },
    ],
  },
  {
    id: 'pre_barrier',
    label: '2. Kalkan Öncesi (Sv.10 Element)',
    shortLabel: 'Kalkan Öncesi',
    description:
      'Sv.10, Ateş Muhafızı 3/3 Zırh, Ateş Kazması, Element silahları & Toprak Muhafızı hazırlık iksirleri.',
    level: 10,
    baseStats: {
      strength: 19,
      agility: 17,
      intelligence: 17,
      vitality: 20,
      endurance: 18,
    },
    unlockOuterRealms: false,
    unlockAllBiomeDungeons: false,
    equipment: {
      head: 'fire_guardian_helm',
      chest: 'fire_guardian_chestplate',
      legs: 'fire_guardian_greaves',
      accessory1: 'fire_ring',
      accessory2: 'wind_boots',
    },
    hotbarItems: [
      { itemId: 'fire_iron_sword', count: 1, rarity: 'rare' },
      { itemId: 'fire_pickaxe', count: 1, rarity: 'rare' },
      { itemId: 'bow_frostbite', count: 1, rarity: 'rare' },
      { itemId: 'fire_catalyst_staff', count: 1, rarity: 'rare' },
      { itemId: 'health_potion', count: 15, rarity: 'uncommon' },
      { itemId: 'mana_potion', count: 15, rarity: 'uncommon' },
    ],
    supplyItems: [
      { itemId: 'arrow_frost', count: 120, rarity: 'rare' },
      { itemId: 'spicy_fire_stew', count: 4, rarity: 'uncommon' },
      { itemId: 'potion_volcanic_ward', count: 3, rarity: 'rare' },
      { itemId: 'potion_frost_warmth', count: 3, rarity: 'rare' },
      { itemId: 'earth_seal', count: 2, rarity: 'rare' },
    ],
  },
  {
    id: 'outer_realms',
    label: '3. Dış Diyarlar (Sv.16 Astral)',
    shortLabel: 'Dış Diyarlar',
    description:
      'Sv.16, Dış Diyarlar AÇIK, Hiçlik 3/3 Zırh, Hiçlik Kazması (90 Güç) ve Dış Diyar silahları.',
    level: 16,
    baseStats: {
      strength: 26,
      agility: 24,
      intelligence: 25,
      vitality: 28,
      endurance: 25,
    },
    unlockOuterRealms: true,
    unlockAllBiomeDungeons: false,
    equipment: {
      head: 'void_helmet',
      chest: 'void_chestplate',
      legs: 'void_leggings',
      accessory1: 'acc_void_blink_band',
      accessory2: 'acc_solar_aegis',
    },
    hotbarItems: [
      { itemId: 'sword_solarium_blade', count: 1, rarity: 'epic' },
      { itemId: 'pickaxe_void', count: 1, rarity: 'epic' },
      { itemId: 'bow_crimson_sun', count: 1, rarity: 'epic' },
      { itemId: 'staff_astral_rift', count: 1, rarity: 'epic' },
      { itemId: 'elixir_of_renewal', count: 12, rarity: 'rare' },
      { itemId: 'mana_potion', count: 20, rarity: 'uncommon' },
    ],
    supplyItems: [
      { itemId: 'arrow_lightning', count: 150, rarity: 'epic' },
      { itemId: 'potion_astral_feather', count: 4, rarity: 'epic' },
      { itemId: 'potion_solar_fury', count: 4, rarity: 'epic' },
      { itemId: 'health_potion', count: 20, rarity: 'uncommon' },
    ],
  },
  {
    id: 'abyss_pinnacle',
    label: '4. Kara Uçurum Zirve (Sv.22)',
    shortLabel: 'Uçurum Zirve',
    description:
      'Sv.22, Dış Diyarlar & Zindanlar AÇIK, Kara Uçurum 3/3 Zırh, Uçurum Kazması (100 Güç) ve 13–15 Boss hazırlık kiti.',
    level: 22,
    baseStats: {
      strength: 34,
      agility: 30,
      intelligence: 32,
      vitality: 38,
      endurance: 34,
    },
    unlockOuterRealms: true,
    unlockAllBiomeDungeons: true,
    equipment: {
      head: 'abyss_helmet',
      chest: 'abyss_chestplate',
      legs: 'abyss_leggings',
      accessory1: 'acc_void_blink_band',
      accessory2: 'acc_obsidian_core',
    },
    hotbarItems: [
      { itemId: 'greatsword_abyss_rend', count: 1, rarity: 'legendary' },
      { itemId: 'pickaxe_abyss', count: 1, rarity: 'legendary' },
      { itemId: 'bow_astral_weaver', count: 1, rarity: 'epic' },
      { itemId: 'staff_void_singularity', count: 1, rarity: 'legendary' },
      { itemId: 'elixir_of_renewal', count: 20, rarity: 'rare' },
      { itemId: 'mana_potion', count: 25, rarity: 'uncommon' },
    ],
    supplyItems: [
      { itemId: 'blade_solar_eclipse', count: 1, rarity: 'legendary' },
      { itemId: 'arrow_lightning', count: 200, rarity: 'epic' },
      { itemId: 'potion_abyss_sight', count: 5, rarity: 'epic' },
      { itemId: 'potion_solar_fury', count: 5, rarity: 'epic' },
      { itemId: 'potion_astral_feather', count: 5, rarity: 'epic' },
      { itemId: 'health_potion', count: 25, rarity: 'uncommon' },
    ],
  },
];

export const PLAYTEST_STAGE_PRESETS: readonly PlaytestStagePreset[] = Object.freeze(
  STAGE_PRESET_LIST
);

export function getPlaytestStagePreset(id: PlaytestStagePresetId): PlaytestStagePreset {
  return PLAYTEST_STAGE_PRESETS.find((p) => p.id === id) ?? PLAYTEST_STAGE_PRESETS[0];
}

export type PlaytestTeleportTarget =
  | { readonly kind: 'spawn' }
  | { readonly kind: 'biome_surface'; readonly biomeId: BiomeId }
  | {
      readonly kind: 'biome_dungeon';
      readonly dungeonId: BiomeDungeonId;
      readonly spot: 'entrance' | 'altar';
    }
  | { readonly kind: 'barrier'; readonly side: 'left' | 'right' }
  | { readonly kind: 'deep_abyss'; readonly tier: 'inner' | 'outer' };

export type PlaytestTimeScale = 1 | 1.5 | 2;

export interface PlaytestTelemetrySnapshot {
  readonly enabled: boolean;
  readonly noclipEnabled: boolean;
  readonly godModeEnabled: boolean;
  readonly timeScale: PlaytestTimeScale;
  readonly autoBotEnabled: boolean;
  readonly botStatusLabel: string;
  readonly activeTargetName: string | null;
  readonly fps: number;
  readonly botDps: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  readonly combatDurationSec: number;
  readonly deathCount: number;
}

export function createEmptyPlaytestTelemetry(enabled = false): PlaytestTelemetrySnapshot {
  return {
    enabled,
    noclipEnabled: false,
    godModeEnabled: false,
    timeScale: 1,
    autoBotEnabled: false,
    botStatusLabel: 'Kapalı',
    activeTargetName: null,
    fps: 60,
    botDps: 0,
    damageDealt: 0,
    damageTaken: 0,
    combatDurationSec: 0,
    deathCount: 0,
  };
}

export function computePlaytestDps(damageDealt: number, combatDurationSec: number): number {
  if (!Number.isFinite(damageDealt) || !Number.isFinite(combatDurationSec) || combatDurationSec <= 0.25) {
    return Math.max(0, Math.round(Number.isFinite(damageDealt) ? damageDealt : 0));
  }
  return Math.round((Math.max(0, damageDealt) / combatDurationSec) * 10) / 10;
}

export const PLAYTEST_BIOME_SURFACE_BUTTONS: ReadonlyArray<{
  readonly biomeId: BiomeId;
  readonly label: string;
  readonly outerRealm: boolean;
}> = Object.freeze([
  { biomeId: 'starter_forest', label: '🌲 Başlangıç Ormanı', outerRealm: false },
  { biomeId: 'frost_glacier', label: '❄ Buzul Diyarı', outerRealm: false },
  { biomeId: 'water_coast', label: '🌊 Su Kıyısı', outerRealm: false },
  { biomeId: 'earth_highlands', label: '⛰ Toprak Yaylası', outerRealm: false },
  { biomeId: 'fire_volcanic', label: '🌋 Volkanik Diyar', outerRealm: false },
  { biomeId: 'void_rift', label: '🌌 Astral Hiçlik (Sol)', outerRealm: true },
  { biomeId: 'crimson_ruins', label: '☀ Kızıl Güneş (Sağ)', outerRealm: true },
]);

export const PLAYTEST_AI_ARCHETYPE_BUTTONS: ReadonlyArray<{
  readonly archetype: EnemyBehaviorArchetype;
  readonly enemyId: string;
  readonly label: string;
}> = Object.freeze([
  { archetype: 'front_shielded', enemyId: 'briar_shieldbearer', label: '🛡 Kalkanlı (Dikenli Muhafız)' },
  { archetype: 'sniper_telegraph', enemyId: 'crystal_lancer', label: '🎯 Keskin Nişancı (Kristal Mızrakçı)' },
  { archetype: 'ceiling_ambush', enemyId: 'canopy_stalker', label: '🕷 Tavan Pususu (Gölge Avcı)' },
  { archetype: 'splitter_burst', enemyId: 'magma_splitter', label: '💥 Bölünen Patlayıcı (Magma Bölüneni)' },
  { archetype: 'blink_flanker', enemyId: 'rift_flanker', label: '⚡ Işınlanan Çevirici (Yarık Suikastçısı)' },
]);
