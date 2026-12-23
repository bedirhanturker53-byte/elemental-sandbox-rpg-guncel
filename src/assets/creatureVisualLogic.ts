import type { AnimalTypeId } from '../data/types';

export type EnemyVisualId =
  | 'forest_slime'
  | 'fire_slime'
  | 'frost_slime'
  | 'spark_slime'
  | 'wolf'
  | 'shadow_wolf'
  | 'frost_wolf'
  | 'goblin'
  | 'dark_skeleton'
  | 'cave_spider'
  | 'cavern_spider'
  | 'night_bat'
  | 'cave_bat'
  | 'storm_hawk'
  | 'water_elemental'
  | 'wind_fairy'
  | 'storm_creature'
  | 'ice_wraith'
  | 'rock_golem'
  | 'magma_golem'
  | 'crystal_golem'
  | 'glacier_sentinel'
  | 'volt_sentinel'
  | 'tempest_colossus'
  | 'blood_slime'
  | 'blood_stalker'
  | 'ember_raider'
  | 'frost_lancer'
  | 'storm_acolyte'
  | 'meteor_head'
  | 'skeleton_miner'
  | 'rock_beetle'
  | 'glow_shroom_fiend'
  | 'sky_harpy'
  | 'cloud_wyvern_mini'
  | 'void_stalker'
  | 'astral_wisp'
  | 'rift_golem'
  | 'sun_sentinel'
  | 'dune_scorpion'
  | 'scarlet_wraith'
  | 'abyss_crawler'
  | 'ether_wisp'
  | 'void_reaper'
  | 'abyssal_colossus'
  | 'miniboss_root_golem'
  | 'miniboss_frost_knight'
  | 'miniboss_tide_warden'
  | 'miniboss_ember_smith'
  | 'miniboss_void_warden'
  | 'miniboss_solar_commander'
  | 'briar_shieldbearer'
  | 'canopy_stalker'
  | 'granite_bulwark'
  | 'crystal_lancer'
  | 'coral_crab_guard'
  | 'abyssal_jelly'
  | 'frost_sniper'
  | 'icicle_ambusher'
  | 'magma_splitter'
  | 'ash_assassin'
  | 'void_prism_sniper'
  | 'rift_flanker'
  | 'phalanx_shield_guard'
  | 'abyss_ether_bomber';

export type BossVisualId =
  | 'ancient_root_guardian'
  | 'fire_guardian'
  | 'water_guardian'
  | 'earth_guardian'
  | 'air_guardian'
  | 'lord_of_ancient_balance'
  | 'echo_fire_guardian'
  | 'echo_water_guardian'
  | 'echo_earth_guardian'
  | 'echo_air_guardian'
  | 'frost_lord'
  | 'storm_titan'
  | 'void_eye_devourer'
  | 'crimson_pharaoh'
  | 'abyss_sovereign';

export interface CreaturePalette {
  /** Selective colored outline (sel-out) — never harsh pure #000000. */
  readonly outline: string;
  readonly shadow: string;
  readonly base: string;
  readonly highlight: string;
  readonly accent: string;
  readonly eyeGlow: string;
  readonly secondary: string;
  readonly secondaryShadow: string;
}

export type EnemySilhouetteArchetype =
  | 'slime'
  | 'bat'
  | 'spider'
  | 'golem'
  | 'goblin'
  | 'skeleton'
  | 'wolf'
  | 'hawk'
  | 'wisp'
  | 'sentinel'
  | 'meteor_head'
  | 'skeleton_miner'
  | 'rock_beetle'
  | 'glow_shroom_fiend'
  | 'sky_harpy'
  | 'cloud_wyvern'
  | 'wraith';

export type AnimalSilhouetteArchetype =
  | 'chicken'
  | 'cow'
  | 'fire_ram'
  | 'water_deer'
  | 'cloud_goat'
  | 'crystal_beetle';

export type BossSilhouetteArchetype =
  | 'root_colossus'
  | 'flame_lord'
  | 'tidal_serpent'
  | 'stone_titan'
  | 'winged_tempest'
  | 'balance_monarch'
  | 'frost_monarch'
  | 'storm_titan'
  | 'void_eye'
  | 'crimson_pharaoh'
  | 'abyss_sovereign';

export interface EnemyVisualProfile {
  readonly id: EnemyVisualId;
  readonly spriteKey: string;
  readonly width: 24 | 28;
  readonly height: 24 | 28;
  readonly archetype: EnemySilhouetteArchetype;
  readonly variant: string;
  readonly isMiniBoss: boolean;
  readonly palette: CreaturePalette;
}

export interface AnimalVisualProfile {
  readonly id: AnimalTypeId;
  readonly spriteKey: string;
  readonly width: 20 | 24;
  readonly height: 20 | 24;
  readonly archetype: AnimalSilhouetteArchetype;
  readonly palette: CreaturePalette;
}

export interface BossVisualProfile {
  readonly id: BossVisualId;
  readonly spriteKey: string;
  readonly width: 64;
  readonly height: 64;
  readonly archetype: BossSilhouetteArchetype;
  readonly isEcho: boolean;
  readonly palette: CreaturePalette;
  readonly phase2EyeGlow: string;
  readonly phase2CoreGlow: string;
  readonly phase2AuraHex: string;
}

export const ENEMY_VISUAL_PROFILES: Readonly<Record<EnemyVisualId, EnemyVisualProfile>> = Object.freeze({
  forest_slime: {
    id: 'forest_slime',
    spriteKey: 'enemy_forest_slime',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'forest',
    isMiniBoss: false,
    palette: {
      outline: '#13301d',
      shadow: '#1e6b3a',
      base: '#34b55c',
      highlight: '#86efac',
      accent: '#dcfce7',
      eyeGlow: '#fef08a',
      secondary: '#15803d',
      secondaryShadow: '#14532d',
    },
  },
  fire_slime: {
    id: 'fire_slime',
    spriteKey: 'enemy_fire_slime',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'fire',
    isMiniBoss: false,
    palette: {
      outline: '#3b1109',
      shadow: '#9a2410',
      base: '#f97316',
      highlight: '#fdba74',
      accent: '#fef08a',
      eyeGlow: '#ffffff',
      secondary: '#dc2626',
      secondaryShadow: '#7f1d1d',
    },
  },
  frost_slime: {
    id: 'frost_slime',
    spriteKey: 'enemy_frost_slime',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'frost',
    isMiniBoss: false,
    palette: {
      outline: '#0d2a42',
      shadow: '#0284c7',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#f0f9ff',
      eyeGlow: '#ffffff',
      secondary: '#0369a1',
      secondaryShadow: '#0c4a6e',
    },
  },
  spark_slime: {
    id: 'spark_slime',
    spriteKey: 'enemy_spark_slime',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'spark',
    isMiniBoss: false,
    palette: {
      outline: '#2b2008',
      shadow: '#b45309',
      base: '#eab308',
      highlight: '#fef08a',
      accent: '#38bdf8',
      eyeGlow: '#ffffff',
      secondary: '#0284c7',
      secondaryShadow: '#1e3a5f',
    },
  },
  wolf: {
    id: 'wolf',
    spriteKey: 'enemy_wolf',
    width: 24,
    height: 24,
    archetype: 'wolf',
    variant: 'timber',
    isMiniBoss: false,
    palette: {
      outline: '#1e2430',
      shadow: '#475569',
      base: '#8190a5',
      highlight: '#cbd5e1',
      accent: '#f1f5f9',
      eyeGlow: '#fbbf24',
      secondary: '#334155',
      secondaryShadow: '#1e293b',
    },
  },
  shadow_wolf: {
    id: 'shadow_wolf',
    spriteKey: 'enemy_shadow_wolf',
    width: 24,
    height: 24,
    archetype: 'wolf',
    variant: 'shadow',
    isMiniBoss: false,
    palette: {
      outline: '#150d26',
      shadow: '#2e1a4d',
      base: '#4c2c7a',
      highlight: '#7c4db8',
      accent: '#c084fc',
      eyeGlow: '#f43f5e',
      secondary: '#1e1033',
      secondaryShadow: '#120921',
    },
  },
  frost_wolf: {
    id: 'frost_wolf',
    spriteKey: 'enemy_frost_wolf',
    width: 24,
    height: 24,
    archetype: 'wolf',
    variant: 'frost',
    isMiniBoss: false,
    palette: {
      outline: '#122a40',
      shadow: '#38769c',
      base: '#7dd3fc',
      highlight: '#e0f2fe',
      accent: '#ffffff',
      eyeGlow: '#38bdf8',
      secondary: '#0284c7',
      secondaryShadow: '#0c4a6e',
    },
  },
  goblin: {
    id: 'goblin',
    spriteKey: 'enemy_goblin',
    width: 24,
    height: 24,
    archetype: 'goblin',
    variant: 'raider',
    isMiniBoss: false,
    palette: {
      outline: '#1a2b14',
      shadow: '#3f6212',
      base: '#65a30d',
      highlight: '#a3e635',
      accent: '#d97706',
      eyeGlow: '#fde047',
      secondary: '#78350f',
      secondaryShadow: '#451a03',
    },
  },
  dark_skeleton: {
    id: 'dark_skeleton',
    spriteKey: 'enemy_dark_skeleton',
    width: 24,
    height: 24,
    archetype: 'skeleton',
    variant: 'dark',
    isMiniBoss: false,
    palette: {
      outline: '#1b1629',
      shadow: '#94a3b8',
      base: '#e2e8f0',
      highlight: '#f8fafc',
      accent: '#a855f7',
      eyeGlow: '#e879f9',
      secondary: '#475569',
      secondaryShadow: '#262f40',
    },
  },
  cave_spider: {
    id: 'cave_spider',
    spriteKey: 'enemy_cave_spider',
    width: 24,
    height: 24,
    archetype: 'spider',
    variant: 'cave',
    isMiniBoss: false,
    palette: {
      outline: '#1d102b',
      shadow: '#3b1d59',
      base: '#5b2d8a',
      highlight: '#8b5cf6',
      accent: '#4ade80',
      eyeGlow: '#ef4444',
      secondary: '#2b1542',
      secondaryShadow: '#160b24',
    },
  },
  cavern_spider: {
    id: 'cavern_spider',
    spriteKey: 'enemy_cavern_spider',
    width: 24,
    height: 24,
    archetype: 'spider',
    variant: 'cavern',
    isMiniBoss: false,
    palette: {
      outline: '#1a0c26',
      shadow: '#4c1d95',
      base: '#7e22ce',
      highlight: '#c084fc',
      accent: '#84cc16',
      eyeGlow: '#bef264',
      secondary: '#3b0764',
      secondaryShadow: '#1e0633',
    },
  },
  night_bat: {
    id: 'night_bat',
    spriteKey: 'enemy_night_bat',
    width: 24,
    height: 24,
    archetype: 'bat',
    variant: 'night',
    isMiniBoss: false,
    palette: {
      outline: '#18102b',
      shadow: '#312054',
      base: '#54388c',
      highlight: '#8b68c9',
      accent: '#c084fc',
      eyeGlow: '#fb7185',
      secondary: '#261842',
      secondaryShadow: '#160d29',
    },
  },
  cave_bat: {
    id: 'cave_bat',
    spriteKey: 'enemy_cave_bat',
    width: 24,
    height: 24,
    archetype: 'bat',
    variant: 'cave',
    isMiniBoss: false,
    palette: {
      outline: '#21181c',
      shadow: '#473640',
      base: '#6e5563',
      highlight: '#a38996',
      accent: '#fca5a5',
      eyeGlow: '#facc15',
      secondary: '#382a33',
      secondaryShadow: '#241a21',
    },
  },
  storm_hawk: {
    id: 'storm_hawk',
    spriteKey: 'enemy_storm_hawk',
    width: 24,
    height: 24,
    archetype: 'hawk',
    variant: 'storm',
    isMiniBoss: false,
    palette: {
      outline: '#122238',
      shadow: '#1d4ed8',
      base: '#3b82f6',
      highlight: '#93c5fd',
      accent: '#facc15',
      eyeGlow: '#fef08a',
      secondary: '#1e3a8a',
      secondaryShadow: '#172554',
    },
  },
  water_elemental: {
    id: 'water_elemental',
    spriteKey: 'enemy_water_elemental',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'water',
    isMiniBoss: false,
    palette: {
      outline: '#0b2b40',
      shadow: '#0284c7',
      base: '#06b6d4',
      highlight: '#67e8f9',
      accent: '#e0f2fe',
      eyeGlow: '#ffffff',
      secondary: '#0369a1',
      secondaryShadow: '#083344',
    },
  },
  wind_fairy: {
    id: 'wind_fairy',
    spriteKey: 'enemy_wind_fairy',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'wind',
    isMiniBoss: false,
    palette: {
      outline: '#113347',
      shadow: '#38bdf8',
      base: '#7dd3fc',
      highlight: '#e0f2fe',
      accent: '#a7f3d0',
      eyeGlow: '#fef9c3',
      secondary: '#0ea5e9',
      secondaryShadow: '#0c4a6e',
    },
  },
  storm_creature: {
    id: 'storm_creature',
    spriteKey: 'enemy_storm_creature',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'storm',
    isMiniBoss: false,
    palette: {
      outline: '#171738',
      shadow: '#4338ca',
      base: '#6366f1',
      highlight: '#a5b4fc',
      accent: '#facc15',
      eyeGlow: '#fef08a',
      secondary: '#312e81',
      secondaryShadow: '#1e1b4b',
    },
  },
  ice_wraith: {
    id: 'ice_wraith',
    spriteKey: 'enemy_ice_wraith',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'ice',
    isMiniBoss: false,
    palette: {
      outline: '#0e253d',
      shadow: '#0369a1',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#f0f9ff',
      eyeGlow: '#67e8f9',
      secondary: '#1d4ed8',
      secondaryShadow: '#1e3a8a',
    },
  },
  rock_golem: {
    id: 'rock_golem',
    spriteKey: 'enemy_rock_golem',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'rock',
    isMiniBoss: false,
    palette: {
      outline: '#1f1c1a',
      shadow: '#57534e',
      base: '#78716c',
      highlight: '#a8a29e',
      accent: '#84cc16',
      eyeGlow: '#bef264',
      secondary: '#44403c',
      secondaryShadow: '#292524',
    },
  },
  magma_golem: {
    id: 'magma_golem',
    spriteKey: 'enemy_magma_golem',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'magma',
    isMiniBoss: false,
    palette: {
      outline: '#2b100b',
      shadow: '#4a2118',
      base: '#6b3022',
      highlight: '#9a4932',
      accent: '#f97316',
      eyeGlow: '#fef08a',
      secondary: '#dc2626',
      secondaryShadow: '#7f1d1d',
    },
  },
  crystal_golem: {
    id: 'crystal_golem',
    spriteKey: 'enemy_crystal_golem',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'crystal',
    isMiniBoss: false,
    palette: {
      outline: '#12273d',
      shadow: '#3b4e6b',
      base: '#5c7394',
      highlight: '#94abc9',
      accent: '#38bdf8',
      eyeGlow: '#67e8f9',
      secondary: '#0284c7',
      secondaryShadow: '#0c4a6e',
    },
  },
  glacier_sentinel: {
    id: 'glacier_sentinel',
    spriteKey: 'enemy_glacier_sentinel',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'glacier',
    isMiniBoss: true,
    palette: {
      outline: '#0d2238',
      shadow: '#0369a1',
      base: '#0284c7',
      highlight: '#7dd3fc',
      accent: '#e0f2fe',
      eyeGlow: '#ffffff',
      secondary: '#1e3a5f',
      secondaryShadow: '#0f2036',
    },
  },
  volt_sentinel: {
    id: 'volt_sentinel',
    spriteKey: 'enemy_volt_sentinel',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'volt',
    isMiniBoss: false,
    palette: {
      outline: '#171d36',
      shadow: '#334155',
      base: '#475569',
      highlight: '#94a3b8',
      accent: '#facc15',
      eyeGlow: '#38bdf8',
      secondary: '#1e293b',
      secondaryShadow: '#0f172a',
    },
  },
  tempest_colossus: {
    id: 'tempest_colossus',
    spriteKey: 'enemy_tempest_colossus',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'tempest',
    isMiniBoss: true,
    palette: {
      outline: '#141933',
      shadow: '#1e3a8a',
      base: '#2563eb',
      highlight: '#60a5fa',
      accent: '#facc15',
      eyeGlow: '#fef08a',
      secondary: '#38bdf8',
      secondaryShadow: '#0c4a6e',
    },
  },
  blood_slime: {
    id: 'blood_slime',
    spriteKey: 'enemy_blood_slime',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'blood',
    isMiniBoss: false,
    palette: {
      outline: '#380912',
      shadow: '#881337',
      base: '#dc2626',
      highlight: '#fda4af',
      accent: '#fb7185',
      eyeGlow: '#fef08a',
      secondary: '#4c0519',
      secondaryShadow: '#2b0510',
    },
  },
  blood_stalker: {
    id: 'blood_stalker',
    spriteKey: 'enemy_blood_stalker',
    width: 28,
    height: 28,
    archetype: 'wolf',
    variant: 'blood_stalker',
    isMiniBoss: false,
    palette: {
      outline: '#2b0710',
      shadow: '#7f1d1d',
      base: '#b91c1c',
      highlight: '#f87171',
      accent: '#f43f5e',
      eyeGlow: '#fef08a',
      secondary: '#450a0a',
      secondaryShadow: '#260508',
    },
  },
  ember_raider: {
    id: 'ember_raider',
    spriteKey: 'enemy_ember_raider',
    width: 24,
    height: 24,
    archetype: 'goblin',
    variant: 'ember_raider',
    isMiniBoss: false,
    palette: {
      outline: '#301008',
      shadow: '#9a3412',
      base: '#ea580c',
      highlight: '#fdba74',
      accent: '#fde047',
      eyeGlow: '#fef9c3',
      secondary: '#431407',
      secondaryShadow: '#260b04',
    },
  },
  frost_lancer: {
    id: 'frost_lancer',
    spriteKey: 'enemy_frost_lancer',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'frost_lancer',
    isMiniBoss: false,
    palette: {
      outline: '#0d2238',
      shadow: '#0369a1',
      base: '#0ea5e9',
      highlight: '#bae6fd',
      accent: '#e0f2fe',
      eyeGlow: '#ffffff',
      secondary: '#1e3a5f',
      secondaryShadow: '#0f2036',
    },
  },
  storm_acolyte: {
    id: 'storm_acolyte',
    spriteKey: 'enemy_storm_acolyte',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'storm_acolyte',
    isMiniBoss: false,
    palette: {
      outline: '#1e1038',
      shadow: '#5b21b6',
      base: '#9333ea',
      highlight: '#d8b4fe',
      accent: '#facc15',
      eyeGlow: '#fef08a',
      secondary: '#3b0764',
      secondaryShadow: '#1e0638',
    },
  },
  meteor_head: {
    id: 'meteor_head',
    spriteKey: 'enemy_meteor_head',
    width: 24,
    height: 24,
    archetype: 'meteor_head',
    variant: 'meteor',
    isMiniBoss: false,
    palette: {
      outline: '#2b1414',
      shadow: '#57332a',
      base: '#7c4a3a',
      highlight: '#c08457',
      accent: '#f97316',
      eyeGlow: '#fef08a',
      secondary: '#a855f7',
      secondaryShadow: '#581c87',
    },
  },
  skeleton_miner: {
    id: 'skeleton_miner',
    spriteKey: 'enemy_skeleton_miner',
    width: 24,
    height: 24,
    archetype: 'skeleton_miner',
    variant: 'miner',
    isMiniBoss: false,
    palette: {
      outline: '#1e1b18',
      shadow: '#a8a29e',
      base: '#e7e5e4',
      highlight: '#fafaf9',
      accent: '#facc15',
      eyeGlow: '#fb923c',
      secondary: '#92400e',
      secondaryShadow: '#451a03',
    },
  },
  rock_beetle: {
    id: 'rock_beetle',
    spriteKey: 'enemy_rock_beetle',
    width: 24,
    height: 24,
    archetype: 'rock_beetle',
    variant: 'beetle',
    isMiniBoss: false,
    palette: {
      outline: '#141724',
      shadow: '#2c324a',
      base: '#4b5578',
      highlight: '#808db8',
      accent: '#818cf8',
      eyeGlow: '#c7d2fe',
      secondary: '#3730a3',
      secondaryShadow: '#1e1b4b',
    },
  },
  glow_shroom_fiend: {
    id: 'glow_shroom_fiend',
    spriteKey: 'enemy_glow_shroom_fiend',
    width: 24,
    height: 24,
    archetype: 'glow_shroom_fiend',
    variant: 'shroom',
    isMiniBoss: false,
    palette: {
      outline: '#0d2233',
      shadow: '#1e4e6e',
      base: '#0284c7',
      highlight: '#67e8f9',
      accent: '#a5f3fc',
      eyeGlow: '#fef08a',
      secondary: '#d6d3d1',
      secondaryShadow: '#78716c',
    },
  },
  sky_harpy: {
    id: 'sky_harpy',
    spriteKey: 'enemy_sky_harpy',
    width: 24,
    height: 24,
    archetype: 'sky_harpy',
    variant: 'harpy',
    isMiniBoss: false,
    palette: {
      outline: '#162447',
      shadow: '#0369a1',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#fde047',
      eyeGlow: '#fef08a',
      secondary: '#f8fafc',
      secondaryShadow: '#94a3b8',
    },
  },
  cloud_wyvern_mini: {
    id: 'cloud_wyvern_mini',
    spriteKey: 'enemy_cloud_wyvern_mini',
    width: 28,
    height: 28,
    archetype: 'cloud_wyvern',
    variant: 'wyvern',
    isMiniBoss: false,
    palette: {
      outline: '#1e293b',
      shadow: '#64748b',
      base: '#e2e8f0',
      highlight: '#ffffff',
      accent: '#fbbf24',
      eyeGlow: '#38bdf8',
      secondary: '#38bdf8',
      secondaryShadow: '#0284c7',
    },
  },
  // v4.2.0 Outer Realms Enemies
  void_stalker: {
    id: 'void_stalker',
    spriteKey: 'enemy_void_stalker',
    width: 28,
    height: 28,
    archetype: 'wolf',
    variant: 'void_stalker',
    isMiniBoss: false,
    palette: {
      outline: '#120624',
      shadow: '#3b0764',
      base: '#6d28d9',
      highlight: '#c084fc',
      accent: '#e879f9',
      eyeGlow: '#f5d0fe',
      secondary: '#1e1b4b',
      secondaryShadow: '#0f0a24',
    },
  },
  astral_wisp: {
    id: 'astral_wisp',
    spriteKey: 'enemy_astral_wisp',
    width: 24,
    height: 24,
    archetype: 'wraith',
    variant: 'astral',
    isMiniBoss: false,
    palette: {
      outline: '#180830',
      shadow: '#581c87',
      base: '#9333ea',
      highlight: '#d8b4fe',
      accent: '#38bdf8',
      eyeGlow: '#ffffff',
      secondary: '#4c1d95',
      secondaryShadow: '#2e1065',
    },
  },
  rift_golem: {
    id: 'rift_golem',
    spriteKey: 'enemy_rift_golem',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'rift',
    isMiniBoss: false,
    palette: {
      outline: '#10061f',
      shadow: '#2e1065',
      base: '#4c1d95',
      highlight: '#8b5cf6',
      accent: '#e879f9',
      eyeGlow: '#f0abfc',
      secondary: '#1e1b4b',
      secondaryShadow: '#090414',
    },
  },
  sun_sentinel: {
    id: 'sun_sentinel',
    spriteKey: 'enemy_sun_sentinel',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'sun',
    isMiniBoss: false,
    palette: {
      outline: '#2b0a07',
      shadow: '#991b1b',
      base: '#d97706',
      highlight: '#fde047',
      accent: '#ef4444',
      eyeGlow: '#fef9c3',
      secondary: '#7f1d1d',
      secondaryShadow: '#450a0a',
    },
  },
  dune_scorpion: {
    id: 'dune_scorpion',
    spriteKey: 'enemy_dune_scorpion',
    width: 24,
    height: 24,
    archetype: 'rock_beetle',
    variant: 'scorpion',
    isMiniBoss: false,
    palette: {
      outline: '#2b0907',
      shadow: '#7f1d1d',
      base: '#b91c1c',
      highlight: '#f87171',
      accent: '#fbbf24',
      eyeGlow: '#fef08a',
      secondary: '#92400e',
      secondaryShadow: '#451a03',
    },
  },
  scarlet_wraith: {
    id: 'scarlet_wraith',
    spriteKey: 'enemy_scarlet_wraith',
    width: 24,
    height: 24,
    archetype: 'wraith',
    variant: 'scarlet',
    isMiniBoss: false,
    palette: {
      outline: '#290707',
      shadow: '#991b1b',
      base: '#dc2626',
      highlight: '#fb923c',
      accent: '#fde047',
      eyeGlow: '#fef9c3',
      secondary: '#7f1d1d',
      secondaryShadow: '#450a0a',
    },
  },
  abyss_crawler: {
    id: 'abyss_crawler',
    spriteKey: 'enemy_abyss_crawler',
    width: 24,
    height: 24,
    archetype: 'rock_beetle',
    variant: 'abyss_crawler',
    isMiniBoss: false,
    palette: {
      outline: '#090d1a',
      shadow: '#1e1b4b',
      base: '#312e81',
      highlight: '#6366f1',
      accent: '#2dd4bf',
      eyeGlow: '#5eead4',
      secondary: '#0f766e',
      secondaryShadow: '#134e4a',
    },
  },
  ether_wisp: {
    id: 'ether_wisp',
    spriteKey: 'enemy_ether_wisp',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'ether_wisp',
    isMiniBoss: false,
    palette: {
      outline: '#042f2e',
      shadow: '#0f766e',
      base: '#14b8a6',
      highlight: '#5eead4',
      accent: '#ccfbf1',
      eyeGlow: '#f0fdfa',
      secondary: '#38bdf8',
      secondaryShadow: '#0369a1',
    },
  },
  void_reaper: {
    id: 'void_reaper',
    spriteKey: 'enemy_void_reaper',
    width: 24,
    height: 24,
    archetype: 'wraith',
    variant: 'void_reaper',
    isMiniBoss: false,
    palette: {
      outline: '#0f0720',
      shadow: '#3b0764',
      base: '#581c87',
      highlight: '#a855f7',
      accent: '#2dd4bf',
      eyeGlow: '#99f6e4',
      secondary: '#1e1b4b',
      secondaryShadow: '#090d1a',
    },
  },
  abyssal_colossus: {
    id: 'abyssal_colossus',
    spriteKey: 'enemy_abyssal_colossus',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'abyssal_colossus',
    isMiniBoss: false,
    palette: {
      outline: '#080a14',
      shadow: '#1e1b4b',
      base: '#2e1065',
      highlight: '#4c1d95',
      accent: '#2dd4bf',
      eyeGlow: '#5eead4',
      secondary: '#0d9488',
      secondaryShadow: '#115e59',
    },
  },
  miniboss_root_golem: {
    id: 'miniboss_root_golem',
    spriteKey: 'enemy_miniboss_root_golem',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'miniboss_root_golem',
    isMiniBoss: true,
    palette: {
      outline: '#122111',
      shadow: '#3f2e1e',
      base: '#6b4c32',
      highlight: '#a17449',
      accent: '#4ade80',
      eyeGlow: '#fef08a',
      secondary: '#15803d',
      secondaryShadow: '#14532d',
    },
  },
  miniboss_frost_knight: {
    id: 'miniboss_frost_knight',
    spriteKey: 'enemy_miniboss_frost_knight',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'miniboss_frost_knight',
    isMiniBoss: true,
    palette: {
      outline: '#0c1e38',
      shadow: '#1e3a8a',
      base: '#2563eb',
      highlight: '#60a5fa',
      accent: '#7dd3fc',
      eyeGlow: '#f0f9ff',
      secondary: '#0284c7',
      secondaryShadow: '#075985',
    },
  },
  miniboss_tide_warden: {
    id: 'miniboss_tide_warden',
    spriteKey: 'enemy_miniboss_tide_warden',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'miniboss_tide_warden',
    isMiniBoss: true,
    palette: {
      outline: '#061f2e',
      shadow: '#0c4a6e',
      base: '#0284c7',
      highlight: '#38bdf8',
      accent: '#2dd4bf',
      eyeGlow: '#ccfbf1',
      secondary: '#0f766e',
      secondaryShadow: '#134e4a',
    },
  },
  miniboss_ember_smith: {
    id: 'miniboss_ember_smith',
    spriteKey: 'enemy_miniboss_ember_smith',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'miniboss_ember_smith',
    isMiniBoss: true,
    palette: {
      outline: '#240b06',
      shadow: '#44403c',
      base: '#57534e',
      highlight: '#a8a29e',
      accent: '#f97316',
      eyeGlow: '#fef08a',
      secondary: '#dc2626',
      secondaryShadow: '#7f1d1d',
    },
  },
  miniboss_void_warden: {
    id: 'miniboss_void_warden',
    spriteKey: 'enemy_miniboss_void_warden',
    width: 28,
    height: 28,
    archetype: 'wraith',
    variant: 'miniboss_void_warden',
    isMiniBoss: true,
    palette: {
      outline: '#120524',
      shadow: '#3b0764',
      base: '#6b21a8',
      highlight: '#a855f7',
      accent: '#e879f9',
      eyeGlow: '#fae8ff',
      secondary: '#581c87',
      secondaryShadow: '#2e1065',
    },
  },
  miniboss_solar_commander: {
    id: 'miniboss_solar_commander',
    spriteKey: 'enemy_miniboss_solar_commander',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'miniboss_solar_commander',
    isMiniBoss: true,
    palette: {
      outline: '#2e0a06',
      shadow: '#991b1b',
      base: '#dc2626',
      highlight: '#f97316',
      accent: '#facc15',
      eyeGlow: '#fef9c3',
      secondary: '#ca8a04',
      secondaryShadow: '#854d0e',
    },
  },
  briar_shieldbearer: {
    id: 'briar_shieldbearer',
    spriteKey: 'enemy_briar_shieldbearer',
    width: 24,
    height: 24,
    archetype: 'sentinel',
    variant: 'briar_shield',
    isMiniBoss: false,
    palette: {
      outline: '#122414',
      shadow: '#14532d',
      base: '#166534',
      highlight: '#22c55e',
      accent: '#a3e635',
      eyeGlow: '#fef08a',
      secondary: '#92400e',
      secondaryShadow: '#451a03',
    },
  },
  canopy_stalker: {
    id: 'canopy_stalker',
    spriteKey: 'enemy_canopy_stalker',
    width: 24,
    height: 24,
    archetype: 'spider',
    variant: 'canopy_ambush',
    isMiniBoss: false,
    palette: {
      outline: '#0e2214',
      shadow: '#14532d',
      base: '#15803d',
      highlight: '#4ade80',
      accent: '#bef264',
      eyeGlow: '#facc15',
      secondary: '#365314',
      secondaryShadow: '#1a2e05',
    },
  },
  granite_bulwark: {
    id: 'granite_bulwark',
    spriteKey: 'enemy_granite_bulwark',
    width: 28,
    height: 28,
    archetype: 'golem',
    variant: 'granite_bulwark',
    isMiniBoss: false,
    palette: {
      outline: '#1c1917',
      shadow: '#44403c',
      base: '#78716c',
      highlight: '#d6d3d1',
      accent: '#f59e0b',
      eyeGlow: '#fef08a',
      secondary: '#57534e',
      secondaryShadow: '#292524',
    },
  },
  crystal_lancer: {
    id: 'crystal_lancer',
    spriteKey: 'enemy_crystal_lancer',
    width: 24,
    height: 24,
    archetype: 'sentinel',
    variant: 'crystal_sniper',
    isMiniBoss: false,
    palette: {
      outline: '#0a1f33',
      shadow: '#075985',
      base: '#0284c7',
      highlight: '#38bdf8',
      accent: '#bae6fd',
      eyeGlow: '#f0f9ff',
      secondary: '#64748b',
      secondaryShadow: '#334155',
    },
  },
  coral_crab_guard: {
    id: 'coral_crab_guard',
    spriteKey: 'enemy_coral_crab_guard',
    width: 24,
    height: 24,
    archetype: 'rock_beetle',
    variant: 'coral_crab',
    isMiniBoss: false,
    palette: {
      outline: '#2d0c18',
      shadow: '#9f1239',
      base: '#e11d48',
      highlight: '#fb7185',
      accent: '#22d3ee',
      eyeGlow: '#fef9c3',
      secondary: '#0891b2',
      secondaryShadow: '#164e63',
    },
  },
  abyssal_jelly: {
    id: 'abyssal_jelly',
    spriteKey: 'enemy_abyssal_jelly',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'abyssal_jelly',
    isMiniBoss: false,
    palette: {
      outline: '#06202e',
      shadow: '#0e7490',
      base: '#06b6d4',
      highlight: '#67e8f9',
      accent: '#e879f9',
      eyeGlow: '#ecfeff',
      secondary: '#0284c7',
      secondaryShadow: '#075985',
    },
  },
  frost_sniper: {
    id: 'frost_sniper',
    spriteKey: 'enemy_frost_sniper',
    width: 24,
    height: 24,
    archetype: 'sentinel',
    variant: 'frost_sniper',
    isMiniBoss: false,
    palette: {
      outline: '#0c1e38',
      shadow: '#1e3a8a',
      base: '#0284c7',
      highlight: '#7dd3fc',
      accent: '#e0f2fe',
      eyeGlow: '#ffffff',
      secondary: '#38bdf8',
      secondaryShadow: '#0369a1',
    },
  },
  icicle_ambusher: {
    id: 'icicle_ambusher',
    spriteKey: 'enemy_icicle_ambusher',
    width: 24,
    height: 24,
    archetype: 'bat',
    variant: 'icicle_bat',
    isMiniBoss: false,
    palette: {
      outline: '#0c1e38',
      shadow: '#0369a1',
      base: '#0ea5e9',
      highlight: '#bae6fd',
      accent: '#f0f9ff',
      eyeGlow: '#fef08a',
      secondary: '#1d4ed8',
      secondaryShadow: '#1e3a8a',
    },
  },
  magma_splitter: {
    id: 'magma_splitter',
    spriteKey: 'enemy_magma_splitter',
    width: 24,
    height: 24,
    archetype: 'slime',
    variant: 'magma_split',
    isMiniBoss: false,
    palette: {
      outline: '#260906',
      shadow: '#991b1b',
      base: '#dc2626',
      highlight: '#f97316',
      accent: '#facc15',
      eyeGlow: '#fef9c3',
      secondary: '#7f1d1d',
      secondaryShadow: '#450a0a',
    },
  },
  ash_assassin: {
    id: 'ash_assassin',
    spriteKey: 'enemy_ash_assassin',
    width: 24,
    height: 24,
    archetype: 'wraith',
    variant: 'ash_assassin',
    isMiniBoss: false,
    palette: {
      outline: '#1c0b09',
      shadow: '#292524',
      base: '#57534e',
      highlight: '#a8a29e',
      accent: '#f97316',
      eyeGlow: '#fde047',
      secondary: '#dc2626',
      secondaryShadow: '#7f1d1d',
    },
  },
  void_prism_sniper: {
    id: 'void_prism_sniper',
    spriteKey: 'enemy_void_prism_sniper',
    width: 24,
    height: 24,
    archetype: 'sentinel',
    variant: 'void_sniper',
    isMiniBoss: false,
    palette: {
      outline: '#15072c',
      shadow: '#4c1d95',
      base: '#7e22ce',
      highlight: '#c084fc',
      accent: '#f5d0fe',
      eyeGlow: '#ffffff',
      secondary: '#3b0764',
      secondaryShadow: '#1e1b4b',
    },
  },
  rift_flanker: {
    id: 'rift_flanker',
    spriteKey: 'enemy_rift_flanker',
    width: 24,
    height: 24,
    archetype: 'wraith',
    variant: 'rift_flanker',
    isMiniBoss: false,
    palette: {
      outline: '#120624',
      shadow: '#3b0764',
      base: '#6b21a8',
      highlight: '#a855f7',
      accent: '#38bdf8',
      eyeGlow: '#e0f2fe',
      secondary: '#1e1b4b',
      secondaryShadow: '#0f172a',
    },
  },
  phalanx_shield_guard: {
    id: 'phalanx_shield_guard',
    spriteKey: 'enemy_phalanx_shield_guard',
    width: 28,
    height: 28,
    archetype: 'sentinel',
    variant: 'phalanx_shield',
    isMiniBoss: false,
    palette: {
      outline: '#2a0b06',
      shadow: '#7f1d1d',
      base: '#b91c1c',
      highlight: '#f97316',
      accent: '#facc15',
      eyeGlow: '#fef9c3',
      secondary: '#ca8a04',
      secondaryShadow: '#713f12',
    },
  },
  abyss_ether_bomber: {
    id: 'abyss_ether_bomber',
    spriteKey: 'enemy_abyss_ether_bomber',
    width: 24,
    height: 24,
    archetype: 'wisp',
    variant: 'ether_bomber',
    isMiniBoss: false,
    palette: {
      outline: '#0c081f',
      shadow: '#3b0764',
      base: '#701a75',
      highlight: '#c026d3',
      accent: '#2dd4bf',
      eyeGlow: '#ccfbf1',
      secondary: '#14b8a6',
      secondaryShadow: '#115e59',
    },
  },
});

export const ANIMAL_VISUAL_PROFILES: Readonly<Record<AnimalTypeId, AnimalVisualProfile>> =
  Object.freeze({
    chicken: {
      id: 'chicken',
      spriteKey: 'animal_chicken',
      width: 20,
      height: 20,
      archetype: 'chicken',
      palette: {
        outline: '#36271c',
        shadow: '#d6cfc2',
        base: '#f5f0e6',
        highlight: '#ffffff',
        accent: '#ef4444',
        eyeGlow: '#1e1b18',
        secondary: '#f59e0b',
        secondaryShadow: '#b45309',
      },
    },
    cow: {
      id: 'cow',
      spriteKey: 'animal_cow',
      width: 24,
      height: 24,
      archetype: 'cow',
      palette: {
        outline: '#2b211c',
        shadow: '#d6cdc4',
        base: '#f5f2ed',
        highlight: '#ffffff',
        accent: '#f9a8d4',
        eyeGlow: '#1f1916',
        secondary: '#4a3a32',
        secondaryShadow: '#2e241f',
      },
    },
    fire_ram: {
      id: 'fire_ram',
      spriteKey: 'animal_fire_ram',
      width: 24,
      height: 24,
      archetype: 'fire_ram',
      palette: {
        outline: '#38160d',
        shadow: '#9a3412',
        base: '#ea580c',
        highlight: '#fdba74',
        accent: '#fde047',
        eyeGlow: '#fef9c3',
        secondary: '#7c2d12',
        secondaryShadow: '#431407',
      },
    },
    water_deer: {
      id: 'water_deer',
      spriteKey: 'animal_water_deer',
      width: 24,
      height: 24,
      archetype: 'water_deer',
      palette: {
        outline: '#102b3d',
        shadow: '#0284c7',
        base: '#38bdf8',
        highlight: '#bae6fd',
        accent: '#e0f2fe',
        eyeGlow: '#f0f9ff',
        secondary: '#0369a1',
        secondaryShadow: '#083344',
      },
    },
    cloud_goat: {
      id: 'cloud_goat',
      spriteKey: 'animal_cloud_goat',
      width: 24,
      height: 24,
      archetype: 'cloud_goat',
      palette: {
        outline: '#1f2d40',
        shadow: '#cbd5e1',
        base: '#f1f5f9',
        highlight: '#ffffff',
        accent: '#7dd3fc',
        eyeGlow: '#0284c7',
        secondary: '#94a3b8',
        secondaryShadow: '#64748b',
      },
    },
    crystal_beetle: {
      id: 'crystal_beetle',
      spriteKey: 'animal_crystal_beetle',
      width: 20,
      height: 20,
      archetype: 'crystal_beetle',
      palette: {
        outline: '#1d1238',
        shadow: '#6d28d9',
        base: '#a855f7',
        highlight: '#e9d5ff',
        accent: '#38bdf8',
        eyeGlow: '#fef08a',
        secondary: '#4c1d95',
        secondaryShadow: '#2e1065',
      },
    },
  });

export const BOSS_VISUAL_PROFILES: Readonly<Record<BossVisualId, BossVisualProfile>> = Object.freeze({
  ancient_root_guardian: {
    id: 'ancient_root_guardian',
    spriteKey: 'boss_ancient_root_guardian',
    width: 64,
    height: 64,
    archetype: 'root_colossus',
    isEcho: false,
    palette: {
      outline: '#172614',
      shadow: '#4a3019',
      base: '#754c29',
      highlight: '#a67546',
      accent: '#22c55e',
      eyeGlow: '#4ade80',
      secondary: '#15803d',
      secondaryShadow: '#14532d',
    },
    phase2EyeGlow: '#fef08a',
    phase2CoreGlow: '#86efac',
    phase2AuraHex: '#4ade80',
  },
  fire_guardian: {
    id: 'fire_guardian',
    spriteKey: 'boss_fire_guardian',
    width: 64,
    height: 64,
    archetype: 'flame_lord',
    isEcho: false,
    palette: {
      outline: '#300f08',
      shadow: '#7c2112',
      base: '#c2410c',
      highlight: '#fb923c',
      accent: '#fde047',
      eyeGlow: '#fef08a',
      secondary: '#451a12',
      secondaryShadow: '#290d08',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fef08a',
    phase2AuraHex: '#f97316',
  },
  water_guardian: {
    id: 'water_guardian',
    spriteKey: 'boss_water_guardian',
    width: 64,
    height: 64,
    archetype: 'tidal_serpent',
    isEcho: false,
    palette: {
      outline: '#092438',
      shadow: '#0369a1',
      base: '#06b6d4',
      highlight: '#67e8f9',
      accent: '#e0f2fe',
      eyeGlow: '#fef08a',
      secondary: '#0e7490',
      secondaryShadow: '#083344',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#a5f3fc',
    phase2AuraHex: '#22d3ee',
  },
  earth_guardian: {
    id: 'earth_guardian',
    spriteKey: 'boss_earth_guardian',
    width: 64,
    height: 64,
    archetype: 'stone_titan',
    isEcho: false,
    palette: {
      outline: '#1e1b18',
      shadow: '#44403c',
      base: '#78716c',
      highlight: '#a8a29e',
      accent: '#84cc16',
      eyeGlow: '#bef264',
      secondary: '#57534e',
      secondaryShadow: '#292524',
    },
    phase2EyeGlow: '#fde047',
    phase2CoreGlow: '#a3e635',
    phase2AuraHex: '#84cc16',
  },
  air_guardian: {
    id: 'air_guardian',
    spriteKey: 'boss_air_guardian',
    width: 64,
    height: 64,
    archetype: 'winged_tempest',
    isEcho: false,
    palette: {
      outline: '#132840',
      shadow: '#0284c7',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#f0f9ff',
      eyeGlow: '#fef08a',
      secondary: '#1d4ed8',
      secondaryShadow: '#1e3a8a',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fef08a',
    phase2AuraHex: '#7dd3fc',
  },
  lord_of_ancient_balance: {
    id: 'lord_of_ancient_balance',
    spriteKey: 'boss_lord_of_ancient_balance',
    width: 64,
    height: 64,
    archetype: 'balance_monarch',
    isEcho: false,
    palette: {
      outline: '#1c1236',
      shadow: '#4c1d95',
      base: '#7c3aed',
      highlight: '#c4b5fd',
      accent: '#fbbf24',
      eyeGlow: '#fef08a',
      secondary: '#38bdf8',
      secondaryShadow: '#1e1b4b',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fde047',
    phase2AuraHex: '#c084fc',
  },
  echo_fire_guardian: {
    id: 'echo_fire_guardian',
    spriteKey: 'boss_echo_fire_guardian',
    width: 64,
    height: 64,
    archetype: 'flame_lord',
    isEcho: true,
    palette: {
      outline: '#240c30',
      shadow: '#701a75',
      base: '#c026d3',
      highlight: '#f472b6',
      accent: '#fb923c',
      eyeGlow: '#fef08a',
      secondary: '#4a044e',
      secondaryShadow: '#2e0636',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fdba74',
    phase2AuraHex: '#e879f9',
  },
  echo_water_guardian: {
    id: 'echo_water_guardian',
    spriteKey: 'boss_echo_water_guardian',
    width: 64,
    height: 64,
    archetype: 'tidal_serpent',
    isEcho: true,
    palette: {
      outline: '#161138',
      shadow: '#4338ca',
      base: '#6366f1',
      highlight: '#a5b4fc',
      accent: '#22d3ee',
      eyeGlow: '#67e8f9',
      secondary: '#312e81',
      secondaryShadow: '#1e1b4b',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#67e8f9',
    phase2AuraHex: '#818cf8',
  },
  echo_earth_guardian: {
    id: 'echo_earth_guardian',
    spriteKey: 'boss_echo_earth_guardian',
    width: 64,
    height: 64,
    archetype: 'stone_titan',
    isEcho: true,
    palette: {
      outline: '#1a122e',
      shadow: '#3b2c59',
      base: '#5c4782',
      highlight: '#967ec2',
      accent: '#a3e635',
      eyeGlow: '#d9f99d',
      secondary: '#2d1e47',
      secondaryShadow: '#1a112b',
    },
    phase2EyeGlow: '#fef08a',
    phase2CoreGlow: '#bef264',
    phase2AuraHex: '#c084fc',
  },
  echo_air_guardian: {
    id: 'echo_air_guardian',
    spriteKey: 'boss_echo_air_guardian',
    width: 64,
    height: 64,
    archetype: 'winged_tempest',
    isEcho: true,
    palette: {
      outline: '#181036',
      shadow: '#5b21b6',
      base: '#8b5cf6',
      highlight: '#ddd6fe',
      accent: '#38bdf8',
      eyeGlow: '#e0f2fe',
      secondary: '#4c1d95',
      secondaryShadow: '#2e1065',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#7dd3fc',
    phase2AuraHex: '#a78bfa',
  },
  frost_lord: {
    id: 'frost_lord',
    spriteKey: 'boss_frost_lord',
    width: 64,
    height: 64,
    archetype: 'frost_monarch',
    isEcho: false,
    palette: {
      outline: '#0b223b',
      shadow: '#0369a1',
      base: '#38bdf8',
      highlight: '#bae6fd',
      accent: '#f0f9ff',
      eyeGlow: '#ffffff',
      secondary: '#1e3a8a',
      secondaryShadow: '#0f2354',
    },
    phase2EyeGlow: '#67e8f9',
    phase2CoreGlow: '#ffffff',
    phase2AuraHex: '#7dd3fc',
  },
  storm_titan: {
    id: 'storm_titan',
    spriteKey: 'boss_storm_titan',
    width: 64,
    height: 64,
    archetype: 'storm_titan',
    isEcho: false,
    palette: {
      outline: '#121833',
      shadow: '#1e3a8a',
      base: '#2563eb',
      highlight: '#60a5fa',
      accent: '#facc15',
      eyeGlow: '#fef08a',
      secondary: '#334155',
      secondaryShadow: '#1e293b',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fef08a',
    phase2AuraHex: '#facc15',
  },
  void_eye_devourer: {
    id: 'void_eye_devourer',
    spriteKey: 'boss_void_eye_devourer',
    width: 64,
    height: 64,
    archetype: 'void_eye',
    isEcho: false,
    palette: {
      outline: '#160829',
      shadow: '#3b0764',
      base: '#6d28d9',
      highlight: '#a855f7',
      accent: '#e879f9',
      eyeGlow: '#f5d0fe',
      secondary: '#1e1b4b',
      secondaryShadow: '#0f0a2a',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#f0abfc',
    phase2AuraHex: '#c084fc',
  },
  crimson_pharaoh: {
    id: 'crimson_pharaoh',
    spriteKey: 'boss_crimson_pharaoh',
    width: 64,
    height: 64,
    archetype: 'crimson_pharaoh',
    isEcho: false,
    palette: {
      outline: '#2b0907',
      shadow: '#7f1d1d',
      base: '#b91c1c',
      highlight: '#ef4444',
      accent: '#fbbf24',
      eyeGlow: '#fef08a',
      secondary: '#d97706',
      secondaryShadow: '#78350f',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#fde047',
    phase2AuraHex: '#f59e0b',
  },
  abyss_sovereign: {
    id: 'abyss_sovereign',
    spriteKey: 'boss_abyss_sovereign',
    width: 64,
    height: 64,
    archetype: 'abyss_sovereign',
    isEcho: false,
    palette: {
      outline: '#070a14',
      shadow: '#1e1b4b',
      base: '#312e81',
      highlight: '#6366f1',
      accent: '#2dd4bf',
      eyeGlow: '#5eead4',
      secondary: '#581c87',
      secondaryShadow: '#2e1065',
    },
    phase2EyeGlow: '#ffffff',
    phase2CoreGlow: '#99f6e4',
    phase2AuraHex: '#2dd4bf',
  },
});

const ENEMY_BY_SPRITE_KEY = new Map<string, EnemyVisualProfile>(
  Object.values(ENEMY_VISUAL_PROFILES).map((p) => [p.spriteKey, p])
);

const ANIMAL_BY_SPRITE_KEY = new Map<string, AnimalVisualProfile>(
  Object.values(ANIMAL_VISUAL_PROFILES).map((p) => [p.spriteKey, p])
);

const BOSS_BY_SPRITE_KEY = new Map<string, BossVisualProfile>(
  Object.values(BOSS_VISUAL_PROFILES).map((p) => [p.spriteKey, p])
);

export function resolveEnemyVisualProfile(idOrSpriteKey: string): EnemyVisualProfile | null {
  if (idOrSpriteKey in ENEMY_VISUAL_PROFILES) {
    return ENEMY_VISUAL_PROFILES[idOrSpriteKey as EnemyVisualId];
  }
  return ENEMY_BY_SPRITE_KEY.get(idOrSpriteKey) ?? null;
}

export function resolveAnimalVisualProfile(idOrSpriteKey: string): AnimalVisualProfile | null {
  if (idOrSpriteKey in ANIMAL_VISUAL_PROFILES) {
    return ANIMAL_VISUAL_PROFILES[idOrSpriteKey as AnimalTypeId];
  }
  return ANIMAL_BY_SPRITE_KEY.get(idOrSpriteKey) ?? null;
}

export function resolveBossVisualProfile(idOrSpriteKey: string): BossVisualProfile | null {
  if (idOrSpriteKey in BOSS_VISUAL_PROFILES) {
    return BOSS_VISUAL_PROFILES[idOrSpriteKey as BossVisualId];
  }
  return BOSS_BY_SPRITE_KEY.get(idOrSpriteKey) ?? null;
}

export function isEnemySpriteKey(key: string): boolean {
  return ENEMY_BY_SPRITE_KEY.has(key);
}

export function isAnimalSpriteKey(key: string): boolean {
  return ANIMAL_BY_SPRITE_KEY.has(key);
}

export function isBossSpriteKey(key: string): boolean {
  return BOSS_BY_SPRITE_KEY.has(key);
}

export type CreatureAnimFrame4 = 0 | 1 | 2 | 3;

export function resolveCreatureAnimFrame4(params: {
  readonly elapsedMs: number;
  readonly isMoving: boolean;
  readonly isAirborne?: boolean;
  readonly behavior?: string;
}): CreatureAnimFrame4 {
  const behavior = params.behavior ?? 'melee';
  const cadenceMs =
    behavior === 'flying'
      ? 145
      : behavior === 'hopper'
        ? params.isAirborne
          ? 125
          : 230
        : params.isMoving
          ? 165
          : 340;
  const safeElapsed = Number.isFinite(params.elapsedMs) ? Math.max(0, params.elapsedMs) : 0;
  const idx = Math.floor(safeElapsed / cadenceMs) % 4;
  return idx as CreatureAnimFrame4;
}

export function resolveBossAnimFrame4(params: {
  readonly isTelegraphing: boolean;
  readonly isAttacking: boolean;
  readonly elapsedMs: number;
}): CreatureAnimFrame4 {
  const safeElapsed = Number.isFinite(params.elapsedMs) ? Math.max(0, params.elapsedMs) : 0;
  if (params.isAttacking) {
    return 3;
  }
  if (params.isTelegraphing) {
    return Math.floor(safeElapsed / 140) % 2 === 0 ? 2 : 3;
  }
  const idx = Math.floor(safeElapsed / 240) % 4;
  return idx as CreatureAnimFrame4;
}

export function getCreatureFrameTextureKey(baseKey: string, frame: CreatureAnimFrame4): string {
  return frame === 0 ? baseKey : `${baseKey}_v31_f${frame}`;
}

export function getBossFrameTextureKey(
  baseKey: string,
  frame: CreatureAnimFrame4,
  enraged: boolean
): string {
  if (!enraged && frame === 0) {
    return baseKey;
  }
  return `${baseKey}_v31_${enraged ? 'p2' : 'p1'}_f${frame}`;
}
