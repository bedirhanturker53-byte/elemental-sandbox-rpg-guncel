export type BossFantasticArchetypeId =
  | 'giant_slime'
  | 'ancient_treant'
  | 'underground_worm'
  | 'phoenix'
  | 'celestial_dragon'
  | 'storm_griffin'
  | 'ash_knight'
  | 'deep_kraken'
  | 'magma_crystal_golem'
  | 'spirit_lightning_tiger'
  | 'frost_lich'
  | 'armored_lightning_titan'
  | 'cosmic_void_eye'
  | 'ancient_crimson_pharaoh'
  | 'abyss_demon_lord';

export type BossSegmentRole = 'head' | 'body' | 'tail';

export type BossPixelVariantId =
  | 'tidal_slime_king'
  | 'deep_sea_kraken'
  | 'forest_treant'
  | 'frost_lich_sovereign'
  | 'armored_lightning_titan'
  | 'ancient_crimson_pharaoh'
  | 'spirit_lightning_tiger'
  | 'stone_armored_worm'
  | 'magma_crystal_golem'
  | 'obsidian_ash_knight'
  | 'flame_phoenix'
  | 'storm_griffin'
  | 'cosmic_void_eye'
  | 'imperial_celestial_dragon'
  | 'abyss_demon_lord';

export type DragonBreathElement = 'fire' | 'water' | 'earth' | 'lightning';

export interface BossFantasticPalette {
  readonly primary: number;
  readonly secondary: number;
  readonly accent: number;
  readonly glow: number;
  readonly dark: number;
}

export interface BossFantasticProfile {
  readonly bossId: string;
  readonly archetype: BossFantasticArchetypeId;
  readonly pixelVariant: BossPixelVariantId;
  readonly visualTemplateId: string;
  readonly signatureAttackId: string;
  readonly fantasticName: string;
  readonly fantasticTitle: string;
  readonly isSegmented: boolean;
  readonly segmentCount: number;
  readonly segmentVisualSizePx: number;
  readonly followDistancePx: number;
  readonly ignoreSolidCollision: boolean;
  readonly flies: boolean;
  readonly burrows: boolean;
  readonly baseRadiusPx: number;
  readonly contactDamageBase: number;
  readonly phase2ThresholdRatio: number;
  readonly rebirthThresholdRatio: number | null;
  readonly palette: BossFantasticPalette;
}

export interface FeaturedFantasticBossEntry {
  readonly bossId: string;
  readonly archetype: BossFantasticArchetypeId;
  readonly shortLabel: string;
  readonly title: string;
  readonly icon: string;
  readonly accentHex: string;
}

export interface BossSegmentNode {
  index: number;
  role: BossSegmentRole;
  x: number;
  y: number;
  angleRad: number;
  radiusPx: number;
  flashMs: number;
}

export interface BossContactCollisionInput {
  readonly segments: ReadonlyArray<BossSegmentNode>;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerRadiusPx: number;
  readonly baseContactDamage: number;
  readonly phaseEnraged: boolean;
  readonly playerIframeMs: number;
}

export interface BossContactCollisionResult {
  readonly hit: boolean;
  readonly segmentIndex: number;
  readonly segmentRole: BossSegmentRole;
  readonly damage: number;
  readonly knockbackX: number;
  readonly knockbackY: number;
  readonly nextPlayerIframeMs: number;
}

export type BossArchetypeAiPhase =
  | 'idle'
  | 'move'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'burrow_chase'
  | 'burrow_breach'
  | 'rebirth_burst';

export type BossAttackActionKind =
  | 'none'
  | 'root_slam'
  | 'thorn_fan'
  | 'spore_zone'
  | 'flame_dive'
  | 'flame_sweep'
  | 'feather_fan'
  | 'rebirth_nova'
  | 'slime_jump'
  | 'lightning_roar'
  | 'lightning_dive'
  | 'claw_slash'
  | 'storm_feather';

export type BossAttackSubPhase =
  | 'none'
  | 'telegraph'
  | 'impact'
  | 'jump_up'
  | 'fall_down'
  | 'land_slam'
  | 'active';

export const FLYING_BOSS_MIN_GROUND_CLEARANCE_PX = 56;
export const FLYING_BOSS_MAX_HORIZONTAL_DIST_PX = 300;
export const FLYING_BOSS_MAX_VERTICAL_DIST_PX = 210;

export interface FlyingBossArenaClampInput {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly surfaceY: number;
  readonly minGroundClearancePx?: number;
  readonly maxHorizontalDistPx?: number;
  readonly maxVerticalDistPx?: number;
}

export interface FlyingBossArenaClampResult {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly clampedGround: boolean;
  readonly clampedHorizontal: boolean;
  readonly clampedVertical: boolean;
}

/**
 * Keeps every non-burrowing flying boss strictly above the terrain surface
 * (`surfaceY - 56px`) and within a readable player-centered combat arena
 * (`|dx| <= 300px`, `|dy| <= 210px`) so bosses never clip underground or flee off-screen.
 */
export function clampFlyingBossToArena(
  input: FlyingBossArenaClampInput
): FlyingBossArenaClampResult {
  const clearance = Math.max(0, input.minGroundClearancePx ?? FLYING_BOSS_MIN_GROUND_CLEARANCE_PX);
  const maxHoriz = Math.max(40, input.maxHorizontalDistPx ?? FLYING_BOSS_MAX_HORIZONTAL_DIST_PX);
  const maxVert = Math.max(40, input.maxVerticalDistPx ?? FLYING_BOSS_MAX_VERTICAL_DIST_PX);

  let x = input.x;
  let y = input.y;
  let vx = input.vx;
  let vy = input.vy;
  let clampedGround = false;
  let clampedHorizontal = false;
  let clampedVertical = false;

  const minX = input.playerX - maxHoriz;
  const maxX = input.playerX + maxHoriz;
  if (x < minX) {
    x = minX;
    if (vx < 0) vx = 0;
    clampedHorizontal = true;
  } else if (x > maxX) {
    x = maxX;
    if (vx > 0) vx = 0;
    clampedHorizontal = true;
  }

  const maxGroundY = input.surfaceY - clearance;
  const minVertY = Math.min(maxGroundY, input.playerY - maxVert);
  const maxVertY = Math.min(maxGroundY, input.playerY + maxVert);

  if (y > maxGroundY) {
    y = maxGroundY;
    if (vy > 0) vy = 0;
    clampedGround = true;
  }

  if (y < minVertY) {
    y = minVertY;
    if (vy < 0) vy = 0;
    clampedVertical = true;
  } else if (y > maxVertY) {
    y = maxVertY;
    if (vy > 0) vy = 0;
    clampedVertical = true;
  }

  return {
    x,
    y,
    vx,
    vy,
    clampedGround,
    clampedHorizontal,
    clampedVertical,
  };
}

export type BossTelegraphKind =
  | 'aim_line'
  | 'ground_zone'
  | 'ground_spikes'
  | 'sky_pillars'
  | 'charge_glow'
  | 'rebirth_ring';

export interface BossTelegraphMarker {
  readonly x: number;
  readonly y: number;
  readonly widthPx: number;
}

export interface BossTelegraphVisual {
  readonly kind: BossTelegraphKind;
  readonly x: number;
  readonly y: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly radiusPx: number;
  readonly progress: number;
  readonly color: number;
  readonly markers?: ReadonlyArray<BossTelegraphMarker>;
}

export interface BossAfterimageNode {
  x: number;
  y: number;
  facing: 1 | -1;
  alpha: number;
  lifeMs: number;
  maxLifeMs: number;
  animPhase: number;
}

export type BossArchetypeActionEvent =
  | {
      readonly type: 'slam_shockwave';
      readonly x: number;
      readonly y: number;
      readonly radiusPx: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'spawn_slimes';
      readonly x: number;
      readonly y: number;
      readonly count: number;
    }
  | {
      readonly type: 'root_spikes';
      readonly markers: ReadonlyArray<BossTelegraphMarker>;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'rock_volley';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'toxic_spore_zone';
      readonly x: number;
      readonly y: number;
      readonly radiusPx: number;
      readonly durationMs: number;
      readonly damagePerTick: number;
    }
  | {
      readonly type: 'claw_shockwave';
      readonly originX: number;
      readonly originY: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'breach_debris';
      readonly x: number;
      readonly y: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'segment_projectiles';
      readonly origins: ReadonlyArray<{ readonly x: number; readonly y: number }>;
      readonly targetX: number;
      readonly targetY: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'feather_fan';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'phoenix_rebirth_burst';
      readonly x: number;
      readonly y: number;
      readonly radiusPx: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'dragon_breath';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly damageMultiplier: number;
      readonly element: DragonBreathElement;
    }
  | {
      readonly type: 'lightning_pillars';
      readonly markers: ReadonlyArray<BossTelegraphMarker>;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'acorn_bombs';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly blastRadiusPx: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'roaming_tornado';
      readonly originX: number;
      readonly originY: number;
      readonly dirX: number;
      readonly pullRadiusPx: number;
      readonly durationMs: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'wind_blades';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'lava_fissure_wave';
      readonly originX: number;
      readonly surfaceY: number;
      readonly markers: ReadonlyArray<BossTelegraphMarker>;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'ash_sword_dash';
      readonly originX: number;
      readonly originY: number;
      readonly dirX: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'tentacle_whip';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly reachPx: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'ink_pressure_wave';
      readonly originX: number;
      readonly originY: number;
      readonly radiusPx: number;
      readonly projectileCount: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'golem_fist_slam';
      readonly originX: number;
      readonly surfaceY: number;
      readonly markers: ReadonlyArray<BossTelegraphMarker>;
      readonly radiusPx: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'golem_crystal_barrage';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'ice_crystal_cage';
      readonly markers: ReadonlyArray<BossTelegraphMarker>;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'frost_lance_volley';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'titan_chain_lightning';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly jumpCount: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'void_eye_maw_transform';
      readonly x: number;
      readonly y: number;
      readonly radiusPx: number;
    }
  | {
      readonly type: 'void_orb_volley';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly count: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'spawn_void_eyes';
      readonly x: number;
      readonly y: number;
      readonly count: number;
    }
  | {
      readonly type: 'pharaoh_obelisk_laser';
      readonly leftX: number;
      readonly rightX: number;
      readonly surfaceY: number;
      readonly durationMs: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'sandstorm_vortex';
      readonly originX: number;
      readonly originY: number;
      readonly dirX: number;
      readonly radiusPx: number;
      readonly durationMs: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'abyss_black_hole';
      readonly x: number;
      readonly y: number;
      readonly pullRadiusPx: number;
      readonly durationMs: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'abyss_spinning_lasers';
      readonly originX: number;
      readonly originY: number;
      readonly beamLengthPx: number;
      readonly durationMs: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'phoenix_flame_sweep';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'phoenix_dive_trail';
      readonly x: number;
      readonly y: number;
      readonly vx: number;
      readonly vy: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'griffin_lightning_spear';
      readonly originX: number;
      readonly originY: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'griffin_claw_slash';
      readonly originX: number;
      readonly originY: number;
      readonly dirX: number;
      readonly dirY: number;
      readonly damageMultiplier: number;
    }
  | {
      readonly type: 'camera_shake';
      readonly durationMs: number;
      readonly intensity: number;
    };

export interface BossArchetypeAiState {
  archetype: BossFantasticArchetypeId;
  aiPhase: BossArchetypeAiPhase;
  activeAttackKind: BossAttackActionKind;
  attackSubPhase: BossAttackSubPhase;
  attackSubPhaseProgress: number;
  attackSubPhaseTimerMs: number;
  attackSubPhaseDurationMs: number;
  breachVfxCooldownMs: number;
  diveTrailTimerMs: number;
  phaseTimerMs: number;
  telegraphDurationMs: number;
  elapsedMs: number;
  attackCycleIndex: number;
  elementCycleIndex: number;
  comboRemaining: number;
  facing: 1 | -1;
  vx: number;
  vy: number;
  headingRad: number;
  aimX: number;
  aimY: number;
  playerLookX: number;
  playerLookY: number;
  groundY: number;
  isGrounded: boolean;
  wasGrounded: boolean;
  slamPending: boolean;
  swoopActive: boolean;
  dashActive: boolean;
  phase2Triggered: boolean;
  phase2Transformed: boolean;
  phoenixRebirthTriggered: boolean;
  attackSwingProgress: number;
  squashX: number;
  squashY: number;
  animPhase: number;
  afterimageTimerMs: number;
  afterimages: BossAfterimageNode[];
  subShotTimerMs: number;
  segmentShotCooldownMs: number;
  isUnderground: boolean;
  breachTargetX: number;
  breachTargetY: number;
  activeWhipTargetX: number;
  activeWhipTargetY: number;
  activeWhipTimerMs: number;
  activeWhipMaxMs: number;
  telegraph: BossTelegraphVisual | null;
  pendingMarkers: BossTelegraphMarker[];
}

export interface BossArchetypeAiStepInput {
  readonly state: BossArchetypeAiState;
  readonly profile: BossFantasticProfile;
  readonly x: number;
  readonly y: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly hpRatio: number;
  readonly isGrounded: boolean;
  readonly surfaceY: number;
  readonly dtMs: number;
  readonly segments: ReadonlyArray<BossSegmentNode>;
}

export interface BossArchetypeAiStepResult {
  readonly nextX: number;
  readonly nextY: number;
  readonly vx: number;
  readonly vy: number;
  readonly headingRad: number;
  readonly facing: 1 | -1;
  readonly isEnraged: boolean;
  readonly events: BossArchetypeActionEvent[];
}

export const BOSS_PLAYER_CONTACT_IFRAME_MS = 650;

export const BOSS_SEGMENT_CONTACT_MULT: Readonly<Record<BossSegmentRole, number>> = {
  head: 1.35,
  body: 1.0,
  tail: 0.8,
};

export const FANTASTIC_BOSS_ARCHETYPES: ReadonlyArray<BossFantasticArchetypeId> = [
  'giant_slime',
  'ancient_treant',
  'underground_worm',
  'phoenix',
  'celestial_dragon',
  'storm_griffin',
  'ash_knight',
  'deep_kraken',
  'magma_crystal_golem',
  'spirit_lightning_tiger',
  'frost_lich',
  'armored_lightning_titan',
  'cosmic_void_eye',
  'ancient_crimson_pharaoh',
  'abyss_demon_lord',
];

export const FEATURED_FANTASTIC_BOSSES: ReadonlyArray<FeaturedFantasticBossEntry> = [
  {
    bossId: 'water_guardian',
    archetype: 'giant_slime',
    shortLabel: 'Dev Slime',
    title: 'Su Muhafızı · Gelgit Slime Kralı',
    icon: '🟢',
    accentHex: '#38bdf8',
  },
  {
    bossId: 'ancient_root_guardian',
    archetype: 'ancient_treant',
    shortLabel: 'Ağaç Adam',
    title: 'Kadim Kök Muhafızı · Orman Treantı',
    icon: '🌳',
    accentHex: '#4ade80',
  },
  {
    bossId: 'air_guardian',
    archetype: 'storm_griffin',
    shortLabel: 'Fırtına Grifonu',
    title: 'Hava Muhafızı · Altın Kanatlı Grifon',
    icon: '🦅',
    accentHex: '#38bdf8',
  },
  {
    bossId: 'earth_guardian',
    archetype: 'underground_worm',
    shortLabel: 'Yeraltı Solucanı',
    title: 'Toprak Muhafızı · Zırhlı Yeraltı Solucanı',
    icon: '🪱',
    accentHex: '#d97706',
  },
  {
    bossId: 'fire_guardian',
    archetype: 'phoenix',
    shortLabel: 'Anka Kuşu',
    title: 'Ateş Muhafızı · Küllerinden Doğan Anka',
    icon: '🔥',
    accentHex: '#fb923c',
  },
  {
    bossId: 'lord_of_ancient_balance',
    archetype: 'celestial_dragon',
    shortLabel: 'Çin Ejderhası',
    title: 'Kadim Dengenin Efendisi · Göksel Ejderha',
    icon: '🐉',
    accentHex: '#facc15',
  },
  {
    bossId: 'echo_fire_guardian',
    archetype: 'ash_knight',
    shortLabel: 'Kül Şövalyesi',
    title: 'Yankı Kül Tahtı · Obsidyen Kül Şövalyesi',
    icon: '⚔️',
    accentHex: '#ef4444',
  },
  {
    bossId: 'echo_water_guardian',
    archetype: 'deep_kraken',
    shortLabel: 'Derin Kraken',
    title: 'Yankı Derinlikler · Sekiz Dokunaçlı Kraken',
    icon: '🐙',
    accentHex: '#818cf8',
  },
  {
    bossId: 'echo_earth_guardian',
    archetype: 'magma_crystal_golem',
    shortLabel: 'Magma Golemi',
    title: 'Yankı Dağ Kalbi · Magma Kristal Golemi',
    icon: '🌋',
    accentHex: '#f97316',
  },
  {
    bossId: 'echo_air_guardian',
    archetype: 'spirit_lightning_tiger',
    shortLabel: 'Yıldırım Kaplanı',
    title: 'Yankı Fırtına · Ruh Yıldırım Kaplanı',
    icon: '⚡',
    accentHex: '#22d3ee',
  },
  {
    bossId: 'frost_lord',
    archetype: 'frost_lich',
    shortLabel: 'Buzul Lich',
    title: 'Ayaz Lordu · Buzul Lich’i',
    icon: '❄️',
    accentHex: '#38bdf8',
  },
  {
    bossId: 'storm_titan',
    archetype: 'armored_lightning_titan',
    shortLabel: 'Yıldırım Titanı',
    title: 'Fırtına Titanı · Zırhlı Yıldırım Titanı',
    icon: '🔨',
    accentHex: '#60a5fa',
  },
  {
    bossId: 'void_eye_devourer',
    archetype: 'cosmic_void_eye',
    shortLabel: 'Kozmik Göz',
    title: 'Hiçlik Gözü · Kozmik Hiçlik Gözü',
    icon: '👁️',
    accentHex: '#c084fc',
  },
  {
    bossId: 'crimson_pharaoh',
    archetype: 'ancient_crimson_pharaoh',
    shortLabel: 'Kızıl Firavun',
    title: 'Kızıl Firavun · Antik Güneş Hükümdarı',
    icon: '☀️',
    accentHex: '#f59e0b',
  },
  {
    bossId: 'abyss_sovereign',
    archetype: 'abyss_demon_lord',
    shortLabel: 'İblis Lordu',
    title: 'Kara Uçurum · Uçurum İblis Lordu',
    icon: '😈',
    accentHex: '#a855f7',
  },
];

export const BOSS_FANTASTIC_PROFILE_BY_ID: Readonly<Record<string, BossFantasticProfile>> = {
  // PACK 1 (1/8) — WATER GUARDIAN -> GIANT SLIME KING
  water_guardian: {
    bossId: 'water_guardian',
    archetype: 'giant_slime',
    pixelVariant: 'tidal_slime_king',
    visualTemplateId: 'rig_slime_king',
    signatureAttackId: 'slime_king_shockwave_summon',
    fantasticName: 'Su Muhafızı · Dev Slime Kralı',
    fantasticTitle: 'Altın-Safir Taçlı Jelatin Hükümdar',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 22,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x0ea5e9,
      secondary: 0x2dd4bf,
      accent: 0xfacc15,
      glow: 0x7dd3fc,
      dark: 0x0c3456,
    },
  },
  // PACK 1 (8/8) — ECHO WATER GUARDIAN -> DEEP SEA KRAKEN (NOT A SLIME COPY!)
  echo_water_guardian: {
    bossId: 'echo_water_guardian',
    archetype: 'deep_kraken',
    pixelVariant: 'deep_sea_kraken',
    visualTemplateId: 'rig_deep_kraken',
    signatureAttackId: 'kraken_tentacle_whip_ink',
    fantasticName: 'Yankı Derinlikler · Derin Deniz Krakeni',
    fantasticTitle: 'Sekiz Dokunaçlı & Çok Gözlü Abisal Kâbus',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 32,
    contactDamageBase: 36,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x312e81,
      secondary: 0x0ea5e9,
      accent: 0xf43f5e,
      glow: 0x38bdf8,
      dark: 0x0f0b29,
    },
  },

  // PACK 1 (2/8) — ANCIENT ROOT GUARDIAN -> ANCIENT TREANT
  ancient_root_guardian: {
    bossId: 'ancient_root_guardian',
    archetype: 'ancient_treant',
    pixelVariant: 'forest_treant',
    visualTemplateId: 'rig_ancient_treant',
    signatureAttackId: 'treant_root_wave_acorns',
    fantasticName: 'Kadim Ağaç Adam',
    fantasticTitle: 'Sarmaşık Omuzlu & Zümrüt Rünlü Treant',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 20,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x7c4a21,
      secondary: 0x22c55e,
      accent: 0xa3e635,
      glow: 0x4ade80,
      dark: 0x2b1708,
    },
  },
  // PACK 2 (11/15) — FROST LORD -> BUZUL LİCH'İ (Floating Ice-Crowned Lich + Ice Crystal Cage)
  frost_lord: {
    bossId: 'frost_lord',
    archetype: 'frost_lich',
    pixelVariant: 'frost_lich_sovereign',
    visualTemplateId: 'rig_frost_lich',
    signatureAttackId: 'frost_lich_ice_crystal_cage',
    fantasticName: 'Ayaz Lordu · Buzul Lich’i',
    fantasticTitle: 'Buz Taçlı & Rün Asalı Sonsuz Kış Büyücüsü',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 28,
    contactDamageBase: 28,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x1d4ed8,
      secondary: 0x38bdf8,
      accent: 0xe0f2fe,
      glow: 0x67e8f9,
      dark: 0x0c1e3e,
    },
  },

  // PACK 2 (12/15) — STORM TITAN -> ZIRHLI YILDIRIM TİTANI (Horned Armored Warrior + Giant Storm Hammer)
  storm_titan: {
    bossId: 'storm_titan',
    archetype: 'armored_lightning_titan',
    pixelVariant: 'armored_lightning_titan',
    visualTemplateId: 'rig_armored_lightning_titan',
    signatureAttackId: 'titan_hammer_chain_lightning',
    fantasticName: 'Fırtına Titanı · Zırhlı Yıldırım Titanı',
    fantasticTitle: 'Boynuzlu Miğferli & Dev Fırtına Çekiçli Savaşçı',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 34,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x2563eb,
      secondary: 0x93c5fd,
      accent: 0xfacc15,
      glow: 0xfef08a,
      dark: 0x0f1a3d,
    },
  },

  // PACK 2 (14/15) — CRIMSON PHARAOH -> ANTİK KIZIL FİRAVUN (Gold-Navy Nemes + Twin Obelisk Lasers + Sandstorm)
  crimson_pharaoh: {
    bossId: 'crimson_pharaoh',
    archetype: 'ancient_crimson_pharaoh',
    pixelVariant: 'ancient_crimson_pharaoh',
    visualTemplateId: 'rig_ancient_crimson_pharaoh',
    signatureAttackId: 'pharaoh_obelisk_laser_sandstorm',
    fantasticName: 'Kızıl Firavun · Antik Güneş Hükümdarı',
    fantasticTitle: 'Altın Nemes Başlıklı & Dikilitaş Lazerli Firavun',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 28,
    contactDamageBase: 32,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0xd97706,
      secondary: 0x1e3a8a,
      accent: 0xef4444,
      glow: 0xfef08a,
      dark: 0x3b1206,
    },
  },

  // PACK 2 (10/15) — ECHO AIR GUARDIAN -> RUH YILDIRIM KAPLANI (Sleek Articulated 4-Legged Lightning Tiger)
  echo_air_guardian: {
    bossId: 'echo_air_guardian',
    archetype: 'spirit_lightning_tiger',
    pixelVariant: 'spirit_lightning_tiger',
    visualTemplateId: 'rig_spirit_lightning_tiger',
    signatureAttackId: 'spirit_tiger_triple_phantom_pounce',
    fantasticName: 'Yankı Fırtına · Ruh Yıldırım Kaplanı',
    fantasticTitle: 'Elektrik Yeleli & 4 Eklemli Hayalet Avcı',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 28,
    contactDamageBase: 44,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x06b6d4,
      secondary: 0xc084fc,
      accent: 0xfef08a,
      glow: 0x67e8f9,
      dark: 0x131138,
    },
  },

  // PACK 1 (4/8) — EARTH GUARDIAN -> UNDERGROUND WORM (50% OVERLAPPING SEGMENTS)
  earth_guardian: {
    bossId: 'earth_guardian',
    archetype: 'underground_worm',
    pixelVariant: 'stone_armored_worm',
    visualTemplateId: 'rig_earth_worm',
    signatureAttackId: 'worm_breach_shrapnel',
    fantasticName: 'Toprak Muhafızı · Yeraltı Solucanı',
    fantasticTitle: 'Kıskaç Çeneli & Kaya-Demir Zırhlı Solucan',
    isSegmented: true,
    segmentCount: 14,
    segmentVisualSizePx: 58,
    followDistancePx: 31,
    ignoreSolidCollision: true,
    flies: false,
    burrows: true,
    baseRadiusPx: 22,
    contactDamageBase: 24,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x92400e,
      secondary: 0xd97706,
      accent: 0x34d399,
      glow: 0x6ee7b7,
      dark: 0x261509,
    },
  },
  // PACK 2 (9/15) — ECHO EARTH GUARDIAN -> MAGMA KRİSTAL GOLEMİ (Basalt Torso + Floating Fists + 3 Orbiting Crystals)
  echo_earth_guardian: {
    bossId: 'echo_earth_guardian',
    archetype: 'magma_crystal_golem',
    pixelVariant: 'magma_crystal_golem',
    visualTemplateId: 'rig_magma_crystal_golem',
    signatureAttackId: 'golem_floating_fist_slam_crystals',
    fantasticName: 'Yankı Dağ Kalbi · Magma Kristal Golemi',
    fantasticTitle: 'Süzülen Taş Yumruklu & Altın Kor Çekirdekli Golem',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 40,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x44403c,
      secondary: 0xf97316,
      accent: 0xfacc15,
      glow: 0xfef08a,
      dark: 0x1c1412,
    },
  },
  // PACK 1 (7/8) — ECHO FIRE GUARDIAN -> OBSIDIAN ASH KNIGHT (NOT A WORM COPY!)
  echo_fire_guardian: {
    bossId: 'echo_fire_guardian',
    archetype: 'ash_knight',
    pixelVariant: 'obsidian_ash_knight',
    visualTemplateId: 'rig_ash_knight',
    signatureAttackId: 'ash_knight_lava_fissure_cleave',
    fantasticName: 'Yankı Kül Tahtı · Obsidyen Kül Şövalyesi',
    fantasticTitle: 'Kırık Taçlı & Dev Kor Kılıçlı Kara Savaşçı',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: false,
    flies: false,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 44,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x3f3f46,
      secondary: 0x991b1b,
      accent: 0xf97316,
      glow: 0xfef08a,
      dark: 0x18181b,
    },
  },

  // PACK 1 (3/8) — FIRE GUARDIAN -> FLAME PHOENIX
  fire_guardian: {
    bossId: 'fire_guardian',
    archetype: 'phoenix',
    pixelVariant: 'flame_phoenix',
    visualTemplateId: 'rig_flame_phoenix',
    signatureAttackId: 'phoenix_flame_dive_rebirth',
    fantasticName: 'Ateş Muhafızı · Anka Kuşu',
    fantasticTitle: 'Küllerinden Doğan Alev Hükümdarı',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 28,
    contactDamageBase: 26,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: 0.35,
    palette: {
      primary: 0xf97316,
      secondary: 0xfacc15,
      accent: 0xef4444,
      glow: 0xfef08a,
      dark: 0x431407,
    },
  },
  // PACK 1 (5/8) — AIR GUARDIAN -> STORM GRIFFIN (NOT A PHOENIX COPY!)
  air_guardian: {
    bossId: 'air_guardian',
    archetype: 'storm_griffin',
    pixelVariant: 'storm_griffin',
    visualTemplateId: 'rig_storm_griffin',
    signatureAttackId: 'griffin_roaming_tornado_blades',
    fantasticName: 'Hava Muhafızı · Fırtına Grifonu',
    fantasticTitle: 'Beyaz-Altın Kanatlı & Aslan Pençeli Kasırga Efendisi',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 29,
    contactDamageBase: 26,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0xe2e8f0,
      secondary: 0xfacc15,
      accent: 0x38bdf8,
      glow: 0xfef08a,
      dark: 0x1e293b,
    },
  },
  // PACK 2 (13/15) — VOID EYE DEVOURER -> KOZMİK HİÇLİK GÖZÜ (FAZ 1 GÖZ -> FAZ 2 DİŞLİ AĞIZ)
  void_eye_devourer: {
    bossId: 'void_eye_devourer',
    archetype: 'cosmic_void_eye',
    pixelVariant: 'cosmic_void_eye',
    visualTemplateId: 'rig_cosmic_void_eye',
    signatureAttackId: 'void_eye_maw_chain_dashes',
    fantasticName: 'Kozmik Hiçlik Gözü',
    fantasticTitle: 'Takip Eden Gözbebeği & Dişli Kozmik Ağız',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 30,
    contactDamageBase: 48,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x6b21a8,
      secondary: 0xc084fc,
      accent: 0xf43f5e,
      glow: 0xf5d0fe,
      dark: 0x1b0b33,
    },
  },

  // PACK 1 (6/8) — LORD OF ANCIENT BALANCE -> CELESTIAL CHINESE DRAGON (50% OVERLAPPING SEGMENTS)
  lord_of_ancient_balance: {
    bossId: 'lord_of_ancient_balance',
    archetype: 'celestial_dragon',
    pixelVariant: 'imperial_celestial_dragon',
    visualTemplateId: 'rig_celestial_dragon',
    signatureAttackId: 'dragon_four_element_breath_pillars',
    fantasticName: 'Denge Efendisi · Göksel Çin Ejderhası',
    fantasticTitle: 'Dallı Boynuzlu & Dört Elementli İmparator Ejderha',
    isSegmented: true,
    segmentCount: 14,
    segmentVisualSizePx: 44,
    followDistancePx: 22,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 20,
    contactDamageBase: 52,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x0d9488,
      secondary: 0x38bdf8,
      accent: 0xfacc15,
      glow: 0xfef08a,
      dark: 0x0f2544,
    },
  },
  // PACK 2 (15/15) — ABYSS SOVEREIGN -> UÇURUM İBLİS LORDU
  abyss_sovereign: {
    bossId: 'abyss_sovereign',
    archetype: 'abyss_demon_lord',
    pixelVariant: 'abyss_demon_lord',
    visualTemplateId: 'rig_abyss_demon_lord',
    signatureAttackId: 'abyss_black_hole_spinning_lasers',
    fantasticName: 'Uçurum İblis Lordu',
    fantasticTitle: 'Kara Delik Çekimi & 4 Yönlü Hiçlik Lazerleri',
    isSegmented: false,
    segmentCount: 1,
    segmentVisualSizePx: 0,
    followDistancePx: 0,
    ignoreSolidCollision: true,
    flies: true,
    burrows: false,
    baseRadiusPx: 34,
    contactDamageBase: 54,
    phase2ThresholdRatio: 0.5,
    rebirthThresholdRatio: null,
    palette: {
      primary: 0x4c1d95,
      secondary: 0x2dd4bf,
      accent: 0xe879f9,
      glow: 0xc084fc,
      dark: 0x140b29,
    },
  },
};

const DEFAULT_FALLBACK_PROFILE: BossFantasticProfile = BOSS_FANTASTIC_PROFILE_BY_ID.water_guardian;

export function getBossFantasticProfile(bossId: string): BossFantasticProfile {
  return BOSS_FANTASTIC_PROFILE_BY_ID[bossId] ?? DEFAULT_FALLBACK_PROFILE;
}

export function formatBossPhaseRoman(phaseNumber: number): string {
  const clamped = Math.max(1, Math.floor(phaseNumber));
  if (clamped === 1) return 'FAZ I';
  if (clamped === 2) return 'FAZ II';
  if (clamped === 3) return 'FAZ III';
  if (clamped === 4) return 'FAZ IV';
  return `FAZ ${clamped}`;
}

export function computeBossContactDamage(
  baseContactDamage: number,
  role: BossSegmentRole,
  phaseEnraged: boolean
): number {
  const roleMult = BOSS_SEGMENT_CONTACT_MULT[role];
  const enrageMult = phaseEnraged ? 1.18 : 1.0;
  return Math.max(1, Math.round(baseContactDamage * roleMult * enrageMult));
}

/**
 * v4.7.3: Progressive segment width taper from head (1.0x) -> body (0.94x..0.60x) -> tail (0.55x)
 * so segmented worms & celestial dragons look like a continuous armored/scaled body rather than uniform beads.
 */
export function computeSegmentTaperScale(index: number, totalCount: number): number {
  if (totalCount <= 1 || index <= 0) return 1.0;
  if (index >= totalCount - 1) return 0.55;
  const bodySpan = Math.max(1, totalCount - 2);
  const t = (index - 1) / bodySpan;
  return Number((0.94 - t * 0.34).toFixed(3));
}

export function createSegmentChain(
  originX: number,
  originY: number,
  segmentCount: number,
  followDistancePx: number,
  baseRadiusPx: number
): BossSegmentNode[] {
  const count = Math.max(1, Math.floor(segmentCount));
  const spacing = Math.max(0, followDistancePx);
  const nodes: BossSegmentNode[] = [];

  for (let i = 0; i < count; i += 1) {
    let role: BossSegmentRole = 'body';
    if (i === 0) {
      role = 'head';
    } else if (i === count - 1 && count > 1) {
      role = 'tail';
    }

    const taper = count > 1 ? computeSegmentTaperScale(i, count) : 1.0;
    const radiusScale = role === 'head' && count > 1 ? 1.05 : taper;

    nodes.push({
      index: i,
      role,
      x: originX - i * spacing,
      y: originY,
      angleRad: 0,
      radiusPx: Math.max(8, Math.round(baseRadiusPx * radiusScale)),
      flashMs: 0,
    });
  }

  return nodes;
}

export function stepSegmentChain(
  segments: BossSegmentNode[],
  headX: number,
  headY: number,
  headAngleRad: number,
  followDistancePx: number,
  dtMs: number
): void {
  if (segments.length === 0) return;

  const safeDt = Math.max(0, dtMs);
  const head = segments[0];
  head.x = headX;
  head.y = headY;
  head.angleRad = headAngleRad;
  if (head.flashMs > 0) {
    head.flashMs = Math.max(0, head.flashMs - safeDt);
  }

  if (segments.length === 1) return;

  const spacing = Math.max(1, followDistancePx);

  for (let i = 1; i < segments.length; i += 1) {
    const prev = segments[i - 1];
    const curr = segments[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 0.0001) {
      curr.x = prev.x - Math.cos(prev.angleRad) * spacing;
      curr.y = prev.y - Math.sin(prev.angleRad) * spacing;
      curr.angleRad = prev.angleRad;
    } else {
      const nx = dx / dist;
      const ny = dy / dist;
      curr.x = prev.x + nx * spacing;
      curr.y = prev.y + ny * spacing;
      curr.angleRad = Math.atan2(prev.y - curr.y, prev.x - curr.x);
    }

    if (curr.flashMs > 0) {
      curr.flashMs = Math.max(0, curr.flashMs - safeDt);
    }
  }
}

export function flashSegment(
  segments: BossSegmentNode[],
  index: number,
  durationMs: number = 160
): void {
  if (index < 0 || index >= segments.length) return;
  segments[index].flashMs = Math.max(segments[index].flashMs, durationMs);
}

export function flashAllSegments(
  segments: BossSegmentNode[],
  durationMs: number = 140
): void {
  for (let i = 0; i < segments.length; i += 1) {
    segments[i].flashMs = Math.max(segments[i].flashMs, durationMs);
  }
}

export function findHitSegmentInCircle(
  segments: ReadonlyArray<BossSegmentNode>,
  cx: number,
  cy: number,
  radiusPx: number
): number {
  let bestIdx = -1;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const dx = seg.x - cx;
    const dy = seg.y - cy;
    const hitR = seg.radiusPx + radiusPx;
    const distSq = dx * dx + dy * dy;
    if (distSq <= hitR * hitR && distSq < bestDistSq) {
      bestDistSq = distSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function findHitSegmentsInCircle(
  segments: ReadonlyArray<BossSegmentNode>,
  cx: number,
  cy: number,
  radiusPx: number
): number[] {
  const hits: number[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const dx = seg.x - cx;
    const dy = seg.y - cy;
    const hitR = seg.radiusPx + radiusPx;
    if (dx * dx + dy * dy <= hitR * hitR) {
      hits.push(i);
    }
  }
  return hits;
}

export function normalizeAngleRad(angleRad: number): number {
  let a = angleRad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function findHitSegmentInMeleeArc(
  segments: ReadonlyArray<BossSegmentNode>,
  originX: number,
  originY: number,
  aimAngleRad: number,
  reachPx: number,
  halfArcRad: number
): number {
  let bestIdx = -1;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const dx = seg.x - originX;
    const dy = seg.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > reachPx + seg.radiusPx) continue;

    if (dist <= seg.radiusPx + 14) {
      if (dist * dist < bestDistSq) {
        bestDistSq = dist * dist;
        bestIdx = i;
      }
      continue;
    }

    const angleToSeg = Math.atan2(dy, dx);
    const diff = Math.abs(normalizeAngleRad(angleToSeg - aimAngleRad));
    if (diff <= halfArcRad && dist * dist < bestDistSq) {
      bestDistSq = dist * dist;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function resolveBossContactCollision(
  input: BossContactCollisionInput
): BossContactCollisionResult {
  if (input.playerIframeMs > 0 || input.segments.length === 0) {
    return {
      hit: false,
      segmentIndex: -1,
      segmentRole: 'head',
      damage: 0,
      knockbackX: 0,
      knockbackY: 0,
      nextPlayerIframeMs: Math.max(0, input.playerIframeMs),
    };
  }

  let chosen: BossSegmentNode | null = null;
  let chosenPriority = -1;

  for (let i = 0; i < input.segments.length; i += 1) {
    const seg = input.segments[i];
    const dx = input.playerX - seg.x;
    const dy = input.playerY - seg.y;
    const hitR = seg.radiusPx + input.playerRadiusPx;
    if (dx * dx + dy * dy <= hitR * hitR) {
      const priority = seg.role === 'head' ? 3 : seg.role === 'body' ? 2 : 1;
      if (priority > chosenPriority) {
        chosenPriority = priority;
        chosen = seg;
      }
    }
  }

  if (!chosen) {
    return {
      hit: false,
      segmentIndex: -1,
      segmentRole: 'head',
      damage: 0,
      knockbackX: 0,
      knockbackY: 0,
      nextPlayerIframeMs: 0,
    };
  }

  const dx = input.playerX - chosen.x;
  const dy = input.playerY - chosen.y;
  const dirX = dx === 0 ? 1 : Math.sign(dx);
  const knockbackSpeedX = chosen.role === 'head' ? 310 : 250;
  const knockbackSpeedY = dy < -4 ? -275 : -235;
  const damage = computeBossContactDamage(
    input.baseContactDamage,
    chosen.role,
    input.phaseEnraged
  );

  return {
    hit: true,
    segmentIndex: chosen.index,
    segmentRole: chosen.role,
    damage,
    knockbackX: dirX * knockbackSpeedX,
    knockbackY: knockbackSpeedY,
    nextPlayerIframeMs: BOSS_PLAYER_CONTACT_IFRAME_MS,
  };
}

export function createBossArchetypeAiState(
  profile: BossFantasticProfile,
  originX: number,
  originY: number
): BossArchetypeAiState {
  const initialPhase: BossArchetypeAiPhase =
    profile.archetype === 'underground_worm' ? 'burrow_chase' : 'move';

  return {
    archetype: profile.archetype,
    aiPhase: initialPhase,
    activeAttackKind: 'none',
    attackSubPhase: 'none',
    attackSubPhaseProgress: 0,
    attackSubPhaseTimerMs: 0,
    attackSubPhaseDurationMs: 0,
    breachVfxCooldownMs: 0,
    diveTrailTimerMs: 0,
    phaseTimerMs: profile.archetype === 'underground_worm' ? 1200 : 900,
    telegraphDurationMs: 500,
    elapsedMs: 0,
    attackCycleIndex: 0,
    elementCycleIndex: 0,
    comboRemaining: 0,
    facing: -1,
    vx: 0,
    vy: 0,
    headingRad: Math.PI,
    aimX: originX - 80,
    aimY: originY,
    playerLookX: originX - 80,
    playerLookY: originY,
    groundY: originY,
    isGrounded: !profile.flies && !profile.burrows,
    wasGrounded: !profile.flies && !profile.burrows,
    slamPending: false,
    swoopActive: false,
    dashActive: false,
    phase2Triggered: false,
    phase2Transformed: false,
    phoenixRebirthTriggered: false,
    attackSwingProgress: 0,
    squashX: 1,
    squashY: 1,
    animPhase: 0,
    afterimageTimerMs: 0,
    afterimages: [],
    subShotTimerMs: 0,
    segmentShotCooldownMs: 2200,
    isUnderground: profile.archetype === 'underground_worm',
    breachTargetX: originX,
    breachTargetY: originY,
    activeWhipTargetX: originX,
    activeWhipTargetY: originY,
    activeWhipTimerMs: 0,
    activeWhipMaxMs: 360,
    telegraph: null,
    pendingMarkers: [],
  };
}

function stepAfterimages(
  state: BossArchetypeAiState,
  x: number,
  y: number,
  dtMs: number,
  emitIntervalMs: number
): void {
  for (let i = state.afterimages.length - 1; i >= 0; i -= 1) {
    const node = state.afterimages[i];
    node.lifeMs -= dtMs;
    if (node.lifeMs <= 0) {
      state.afterimages.splice(i, 1);
    } else {
      node.alpha = Math.max(0, (node.lifeMs / node.maxLifeMs) * 0.58);
    }
  }

  if (emitIntervalMs > 0) {
    state.afterimageTimerMs -= dtMs;
    if (state.afterimageTimerMs <= 0) {
      state.afterimageTimerMs = emitIntervalMs;
      state.afterimages.push({
        x,
        y,
        facing: state.facing,
        alpha: 0.58,
        lifeMs: 260,
        maxLifeMs: 260,
        animPhase: state.animPhase,
      });
      if (state.afterimages.length > 7) {
        state.afterimages.shift();
      }
    }
  }
}

function steerAngleToward(currentRad: number, targetRad: number, maxDeltaRad: number): number {
  const diff = normalizeAngleRad(targetRad - currentRad);
  if (Math.abs(diff) <= maxDeltaRad) return targetRad;
  return normalizeAngleRad(currentRad + Math.sign(diff) * maxDeltaRad);
}

export function stepBossArchetypeAi(input: BossArchetypeAiStepInput): BossArchetypeAiStepResult {
  const { state, profile, playerX, playerY, hpRatio, isGrounded, surfaceY, dtMs, segments } = input;
  const safeDtMs = Math.max(1, Math.min(100, dtMs));
  const dtSec = safeDtMs / 1000;

  let x = input.x;
  let y = input.y;
  const events: BossArchetypeActionEvent[] = [];

  state.elapsedMs += safeDtMs;
  state.animPhase += dtSec * (state.phase2Triggered ? 7.2 : 5.2);
  state.wasGrounded = state.isGrounded;
  state.isGrounded = isGrounded;
  state.groundY = surfaceY;

  const dx = playerX - x;
  const dy = playerY - y;
  if (Math.abs(dx) > 4 && !state.dashActive && !state.swoopActive) {
    state.facing = dx >= 0 ? 1 : -1;
  }

  const isPhase2 = hpRatio <= profile.phase2ThresholdRatio;
  if (isPhase2 && !state.phase2Triggered) {
    state.phase2Triggered = true;
    events.push({ type: 'camera_shake', durationMs: 240, intensity: 0.008 });
  }

  // Ease squash/stretch back toward 1.0
  state.squashX += (1 - state.squashX) * Math.min(1, dtSec * 8);
  state.squashY += (1 - state.squashY) * Math.min(1, dtSec * 8);

  switch (profile.archetype) {
    case 'giant_slime': {
      stepAfterimages(state, x, y, safeDtMs, 0);
      const landedThisFrame = !state.wasGrounded && isGrounded;

      if (landedThisFrame) {
        state.vx = 0;
        state.vy = 0;
        state.squashX = 1.38;
        state.squashY = 0.66;
        if (state.slamPending) {
          state.slamPending = false;
          events.push({
            type: 'slam_shockwave',
            x,
            y: y + profile.baseRadiusPx * 0.6,
            radiusPx: state.phase2Triggered ? 156 : 128,
            damageMultiplier: state.phase2Triggered ? 1.25 : 1.05,
          });
          events.push({
            type: 'camera_shake',
            durationMs: 220,
            intensity: 0.009,
          });
          events.push({
            type: 'spawn_slimes',
            x,
            y: y - 8,
            count: state.phase2Triggered ? 2 : 1,
          });
        }
        state.aiPhase = 'recover';
        state.activeAttackKind = 'slime_jump';
        state.attackSubPhase = 'land_slam';
        state.attackSubPhaseDurationMs = 350;
        state.attackSubPhaseTimerMs = 350;
        state.attackSubPhaseProgress = 0;
        // 1.8s–2.4s rhythmic Terraria King Slime cadence (350ms land_slam + ~1.5–1.9s idle)
        state.phaseTimerMs = state.phase2Triggered ? 1850 : 2150;
      }

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;

        if (state.attackSubPhase === 'land_slam') {
          state.attackSubPhaseTimerMs = Math.max(0, state.attackSubPhaseTimerMs - safeDtMs);
          state.attackSubPhaseProgress = Math.min(
            1,
            1 - state.attackSubPhaseTimerMs / Math.max(1, state.attackSubPhaseDurationMs)
          );
          if (state.attackSubPhaseTimerMs <= 0) {
            state.activeAttackKind = 'none';
            state.attackSubPhase = 'none';
            state.attackSubPhaseProgress = 0;
          }
        }

        if (isGrounded) {
          // Terraria King Slime NEVER slides along the ground while idle/recovering
          state.vx = 0;
          if (state.phaseTimerMs <= 0) {
            state.attackCycleIndex += 1;
            state.aiPhase = 'telegraph';
            state.activeAttackKind = 'slime_jump';
            state.attackSubPhase = 'telegraph';
            state.telegraphDurationMs = 350;
            state.attackSubPhaseDurationMs = 350;
            state.attackSubPhaseTimerMs = 350;
            state.attackSubPhaseProgress = 0;
            state.phaseTimerMs = 350;
            state.aimX = playerX;
            state.aimY = surfaceY;
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        const progress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs))
        );
        state.activeAttackKind = 'slime_jump';
        state.attackSubPhase = 'telegraph';
        state.attackSubPhaseProgress = progress;
        state.squashX = 1 + progress * 0.3;
        state.squashY = 1 - progress * 0.26;
        state.telegraph = {
          kind: 'ground_zone',
          x: state.aimX,
          y: state.aimY,
          targetX: state.aimX,
          targetY: state.aimY,
          radiusPx: state.phase2Triggered ? 112 : 92,
          progress,
          color: 0x38bdf8,
        };
        if (state.phaseTimerMs <= 0) {
          const isHighSlam = state.attackCycleIndex % 2 === 0;
          const jumpDx = state.aimX - x;
          const maxJumpVx = state.phase2Triggered ? 330 : 285;
          const desiredVx =
            Math.abs(jumpDx) > 24
              ? Math.max(-maxJumpVx, Math.min(maxJumpVx, jumpDx * 1.45))
              : state.facing * 155;
          state.vx = desiredVx;
          state.vy = isHighSlam
            ? state.phase2Triggered
              ? -595
              : -545
            : state.phase2Triggered
              ? -495
              : -455;
          state.squashX = 0.7;
          state.squashY = 1.38;
          state.slamPending = true;
          state.aiPhase = 'attack';
          state.activeAttackKind = 'slime_jump';
          state.attackSubPhase = 'jump_up';
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = 1900;
          state.telegraph = null;
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        state.activeAttackKind = 'slime_jump';
        if (state.vy < -50) {
          state.attackSubPhase = 'jump_up';
        } else if (state.vy > 50) {
          state.attackSubPhase = 'fall_down';
        }
        if (state.vy > 130) {
          state.vy += 360 * dtSec;
        }
        if (state.phaseTimerMs <= 0) {
          state.slamPending = false;
          state.aiPhase = 'recover';
          state.activeAttackKind = 'none';
          state.attackSubPhase = 'none';
          state.phaseTimerMs = 1800;
        }
      }

      if (!isGrounded) {
        state.vy = Math.min(740, state.vy + 980 * dtSec);
      } else {
        state.vx = 0;
        if (state.vy > 0) {
          state.vy = 0;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    case 'ancient_treant': {
      stepAfterimages(state, x, y, safeDtMs, 0);
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.activeAttackKind = 'none';
        state.attackSubPhase = 'none';
        state.attackSubPhaseProgress = 0;
        state.phaseTimerMs -= safeDtMs;
        const walkSpeed = state.phase2Triggered ? 88 : 66;
        if (Math.abs(dx) > 68) {
          state.vx = Math.sign(dx) * walkSpeed;
        } else {
          state.vx = 0;
        }

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const cycleMod = state.phase2Triggered ? 3 : 2;
          const mode = state.attackCycleIndex % cycleMod;
          state.aiPhase = 'telegraph';
          state.vx = 0;
          state.telegraphDurationMs = 450;
          state.phaseTimerMs = 450;
          state.attackSubPhase = 'telegraph';
          state.attackSubPhaseDurationMs = 450;
          state.attackSubPhaseTimerMs = 450;
          state.attackSubPhaseProgress = 0;

          if (mode === 0) {
            state.activeAttackKind = 'root_slam';
            const dir = Math.sign(dx || state.facing);
            const spikeCount = state.phase2Triggered ? 5 : 4;
            const markers: BossTelegraphMarker[] = [];
            for (let s = 1; s <= spikeCount; s += 1) {
              markers.push({
                x: x + dir * (56 * s),
                y: surfaceY,
                widthPx: 38,
              });
            }
            state.pendingMarkers = markers;
          } else if (mode === 1) {
            state.activeAttackKind = 'thorn_fan';
            state.aimX = playerX;
            state.aimY = playerY;
            state.pendingMarkers = [];
          } else {
            state.activeAttackKind = 'spore_zone';
            state.aimX = playerX;
            state.aimY = surfaceY;
            state.pendingMarkers = [{ x: playerX, y: surfaceY, widthPx: 88 }];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        const progress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs))
        );
        state.attackSubPhase = 'telegraph';
        state.attackSubPhaseProgress = progress;

        if (state.activeAttackKind === 'root_slam') {
          state.telegraph = {
            kind: 'ground_spikes',
            x,
            y: surfaceY,
            targetX: playerX,
            targetY: surfaceY,
            radiusPx: 42,
            progress,
            color: 0x84cc16,
            markers: state.pendingMarkers,
          };
        } else if (state.activeAttackKind === 'thorn_fan') {
          state.telegraph = {
            kind: 'charge_glow',
            x,
            y: y - 16,
            targetX: state.aimX,
            targetY: state.aimY,
            radiusPx: 44,
            progress,
            color: 0xa3e635,
          };
        } else {
          state.telegraph = {
            kind: 'ground_zone',
            x: state.aimX,
            y: state.aimY,
            targetX: state.aimX,
            targetY: state.aimY,
            radiusPx: 76,
            progress,
            color: 0x22c55e,
          };
        }

        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          if (state.activeAttackKind === 'root_slam') {
            events.push({
              type: 'root_spikes',
              markers: [...state.pendingMarkers],
              damageMultiplier: state.phase2Triggered ? 1.2 : 1.0,
            });
            events.push({ type: 'camera_shake', durationMs: 210, intensity: 0.008 });
            state.aiPhase = 'attack';
            state.attackSubPhase = 'impact';
            state.attackSubPhaseDurationMs = 450;
            state.attackSubPhaseTimerMs = 450;
            state.attackSubPhaseProgress = 0;
            state.phaseTimerMs = 450;
          } else if (state.activeAttackKind === 'thorn_fan') {
            events.push({
              type: 'acorn_bombs',
              originX: x,
              originY: y - 28,
              targetX: playerX,
              targetY: playerY,
              count: state.phase2Triggered ? 5 : 3,
              blastRadiusPx: 48,
              damageMultiplier: 1.0,
            });
            state.aiPhase = 'attack';
            state.attackSubPhase = 'impact';
            state.attackSubPhaseDurationMs = 420;
            state.attackSubPhaseTimerMs = 420;
            state.attackSubPhaseProgress = 0;
            state.phaseTimerMs = 420;
          } else {
            events.push({
              type: 'toxic_spore_zone',
              x: state.aimX,
              y: state.aimY,
              radiusPx: 76,
              durationMs: 4200,
              damagePerTick: Math.max(8, Math.round(profile.contactDamageBase * 0.45)),
            });
            events.push({ type: 'camera_shake', durationMs: 160, intensity: 0.006 });
            state.aiPhase = 'attack';
            state.attackSubPhase = 'impact';
            state.attackSubPhaseDurationMs = 420;
            state.attackSubPhaseTimerMs = 420;
            state.attackSubPhaseProgress = 0;
            state.phaseTimerMs = 420;
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        state.attackSubPhase = 'impact';
        state.attackSubPhaseProgress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.attackSubPhaseDurationMs))
        );
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.activeAttackKind = 'none';
          state.attackSubPhase = 'none';
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = state.phase2Triggered ? 820 : 1120;
        }
      }

      if (!isGrounded) {
        state.vy = Math.min(620, state.vy + 900 * dtSec);
      } else if (state.vy > 0) {
        state.vy = 0;
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    case 'spirit_lightning_tiger': {
      const speedMag = Math.hypot(state.vx, state.vy);
      stepAfterimages(state, x, y, safeDtMs, state.dashActive || speedMag > 210 ? 48 : 0);

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.dashActive = false;
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;
        const stalkSpeed = (state.phase2Triggered ? 210 : 165);
        state.vx = Math.sign(dx || state.facing) * stalkSpeed;

        // Platform leap when player is elevated or periodic agile hop
        if (isGrounded && (dy < -42 || Math.abs(dx) > 220)) {
          state.vy = dy < -42 ? -470 : -340;
          state.squashX = 0.8;
          state.squashY = 1.24;
        }

        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'telegraph';
          state.telegraphDurationMs = state.phase2Triggered ? 440 : 510;
          state.phaseTimerMs = state.telegraphDurationMs;
          state.aimX = playerX;
          state.aimY = playerY;
          state.comboRemaining = state.phase2Triggered ? 2 : 0; // 1 + 2 = 3-dash chain in Phase 2
          state.vx = 0;
          state.vy = Math.min(0, state.vy);
        }
      } else if (state.aiPhase === 'telegraph') {
        state.dashActive = false;
        state.vx *= Math.max(0, 1 - dtSec * 12);
        state.vy *= Math.max(0, 1 - dtSec * 12);
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        // Track player slightly during first half of lock-on
        if (progress < 0.55) {
          state.aimX = playerX;
          state.aimY = playerY;
          state.facing = playerX >= x ? 1 : -1;
        }
        state.telegraph = {
          kind: 'aim_line',
          x,
          y,
          targetX: state.aimX,
          targetY: state.aimY,
          radiusPx: 26,
          progress,
          color: 0x38bdf8,
        };
        if (state.phaseTimerMs <= 0) {
          const aimDx = state.aimX - x;
          const aimDy = state.aimY - y;
          const dist = Math.max(1, Math.hypot(aimDx, aimDy));
          const dashSpeed = state.phase2Triggered ? 680 : 560;
          const dirX = aimDx / dist;
          const dirY = aimDy / dist;
          state.vx = dirX * dashSpeed;
          state.vy = dirY * dashSpeed;
          state.facing = dirX >= 0 ? 1 : -1;
          state.dashActive = true;
          state.aiPhase = 'attack';
          state.phaseTimerMs = 310;
          state.telegraph = null;
          events.push({
            type: 'claw_shockwave',
            originX: x,
            originY: y,
            dirX,
            dirY,
            damageMultiplier: state.phase2Triggered ? 1.2 : 1.0,
          });
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.dashActive = false;
          state.vx *= 0.35;
          state.vy *= 0.35;
          if (state.comboRemaining > 0) {
            state.comboRemaining -= 1;
            state.aiPhase = 'telegraph';
            state.telegraphDurationMs = 420;
            state.phaseTimerMs = 420;
            state.aimX = playerX;
            state.aimY = playerY;
          } else {
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Triggered ? 720 : 1080;
          }
        }
      }

      if (!state.dashActive && !isGrounded) {
        state.vy = Math.min(640, state.vy + 900 * dtSec);
      } else if (!state.dashActive && isGrounded && state.vy > 0) {
        state.vy = 0;
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    case 'underground_worm': {
      stepAfterimages(state, x, y, safeDtMs, 0);
      if (state.breachVfxCooldownMs > 0) {
        state.breachVfxCooldownMs = Math.max(0, state.breachVfxCooldownMs - safeDtMs);
      }
      const undergroundThresholdY = surfaceY + 26;
      const nowUnderground = y >= undergroundThresholdY;
      const breachedUpward = state.isUnderground && !nowUnderground;
      const divedDownward = !state.isUnderground && nowUnderground;
      state.isUnderground = nowUnderground;

      if ((breachedUpward || divedDownward) && state.breachVfxCooldownMs <= 0) {
        state.breachVfxCooldownMs = 420;
        events.push({
          type: 'breach_debris',
          x,
          y: surfaceY,
          count: 4,
          damageMultiplier: 0.9,
        });
        events.push({ type: 'camera_shake', durationMs: 180, intensity: 0.0075 });
      }

      // Phase 2: fire projectiles from body segments toward player
      if (state.phase2Triggered && segments.length >= 6) {
        state.segmentShotCooldownMs -= safeDtMs;
        if (state.segmentShotCooldownMs <= 0) {
          state.segmentShotCooldownMs = 2400;
          const shooterIndices = [3, Math.floor(segments.length * 0.55), segments.length - 3];
          const origins = shooterIndices
            .filter((idx) => idx >= 1 && idx < segments.length)
            .map((idx) => ({ x: segments[idx].x, y: segments[idx].y }));
          if (origins.length > 0) {
            events.push({
              type: 'segment_projectiles',
              origins,
              targetX: playerX,
              targetY: playerY,
              damageMultiplier: 0.85,
            });
          }
        }
      }

      if (state.aiPhase === 'burrow_chase') {
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;
        // Dive under player before curving up
        const diveTargetX = playerX + Math.sin(state.elapsedMs * 0.002) * 90;
        const diveTargetY = surfaceY + 130;
        const targetAngle = Math.atan2(diveTargetY - y, diveTargetX - x);
        state.headingRad = steerAngleToward(state.headingRad, targetAngle, dtSec * 3.4);
        const speed = (state.phase2Triggered ? 310 : 250);
        state.vx = Math.cos(state.headingRad) * speed;
        state.vy = Math.sin(state.headingRad) * speed;

        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'telegraph';
          state.telegraphDurationMs = 460;
          state.phaseTimerMs = 460;
          state.breachTargetX = playerX;
          state.breachTargetY = surfaceY;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        const targetAngle = Math.atan2(state.breachTargetY - y, state.breachTargetX - x);
        state.headingRad = steerAngleToward(state.headingRad, targetAngle, dtSec * 4.2);
        const slowSpeed = 140;
        state.vx = Math.cos(state.headingRad) * slowSpeed;
        state.vy = Math.sin(state.headingRad) * slowSpeed;
        state.telegraph = {
          kind: 'ground_zone',
          x: state.breachTargetX,
          y: state.breachTargetY,
          targetX: state.breachTargetX,
          targetY: state.breachTargetY,
          radiusPx: 62,
          progress,
          color: 0xf59e0b,
        };
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'burrow_breach';
          state.phaseTimerMs = state.phase2Triggered ? 1350 : 1550;
          state.headingRad = Math.atan2(playerY - 70 - y, playerX - x);
        }
      } else {
        // burrow_breach: lunge through player & arc back into ground
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;
        const lungeTargetY = state.phaseTimerMs > 700 ? playerY - 65 : surfaceY + 145;
        const lungeTargetX = state.phaseTimerMs > 700 ? playerX : playerX + state.facing * 120;
        const targetAngle = Math.atan2(lungeTargetY - y, lungeTargetX - x);
        state.headingRad = steerAngleToward(state.headingRad, targetAngle, dtSec * 2.8);
        const breachSpeed = state.phase2Triggered ? 375 : 315;
        state.vx = Math.cos(state.headingRad) * breachSpeed;
        state.vy = Math.sin(state.headingRad) * breachSpeed;

        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'burrow_chase';
          state.phaseTimerMs = state.phase2Triggered ? 1100 : 1450;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      state.facing = state.vx >= 0 ? 1 : -1;
      break;
    }

    case 'phoenix': {
      stepAfterimages(state, x, y, safeDtMs, state.swoopActive ? 45 : 0);

      // Küllerinden Doğuş rebirth burst at <= 35% HP — ONLY time Frame 7 (rebirth_nova) is shown
      const rebirthThreshold = profile.rebirthThresholdRatio ?? 0.35;
      if (hpRatio <= rebirthThreshold && !state.phoenixRebirthTriggered && state.aiPhase !== 'rebirth_burst') {
        state.phoenixRebirthTriggered = true;
        state.phase2Triggered = true;
        state.aiPhase = 'rebirth_burst';
        state.activeAttackKind = 'rebirth_nova';
        state.attackSubPhase = 'active';
        state.telegraphDurationMs = 600;
        state.attackSubPhaseDurationMs = 600;
        state.attackSubPhaseTimerMs = 600;
        state.attackSubPhaseProgress = 0;
        state.phaseTimerMs = 600;
        state.swoopActive = false;
        state.vx = 0;
        state.vy = 0;
        events.push({
          type: 'phoenix_rebirth_burst',
          x,
          y,
          radiusPx: 165,
          damageMultiplier: 1.35,
        });
        events.push({
          type: 'camera_shake',
          durationMs: 320,
          intensity: 0.011,
        });
      }

      if (state.aiPhase === 'rebirth_burst') {
        state.vx *= Math.max(0, 1 - dtSec * 8);
        state.vy *= Math.max(0, 1 - dtSec * 8);
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        const progress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs))
        );
        state.activeAttackKind = 'rebirth_nova';
        state.attackSubPhase = 'active';
        state.attackSubPhaseProgress = progress;
        state.telegraph = {
          kind: 'rebirth_ring',
          x,
          y,
          targetX: x,
          targetY: y,
          radiusPx: 160,
          progress,
          color: 0xfb923c,
        };
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'move';
          state.activeAttackKind = 'none';
          state.attackSubPhase = 'none';
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = 780;
        }
      } else if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.swoopActive = false;
        state.telegraph = null;
        state.activeAttackKind = 'none';
        state.attackSubPhase = 'none';
        state.attackSubPhaseProgress = 0;
        state.phaseTimerMs -= safeDtMs;

        const hoverSide = Math.cos(state.elapsedMs * 0.0014) >= 0 ? 1 : -1;
        const targetX = playerX + hoverSide * 155;
        const targetY = Math.min(surfaceY - 96, playerY - 115 + Math.sin(state.elapsedMs * 0.004) * 24);
        const toX = targetX - x;
        const toY = targetY - y;
        const flySpeed = state.phase2Triggered ? 285 : 225;
        const dist = Math.max(1, Math.hypot(toX, toY));
        const desiredVx = (toX / dist) * Math.min(flySpeed, dist * 3);
        const desiredVy = (toY / dist) * Math.min(flySpeed, dist * 3);
        state.vx += (desiredVx - state.vx) * Math.min(1, dtSec * 5);
        state.vy += (desiredVy - state.vy) * Math.min(1, dtSec * 5);

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 3;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = Math.min(surfaceY - FLYING_BOSS_MIN_GROUND_CLEARANCE_PX, playerY);
          if (mode === 1) {
            state.activeAttackKind = 'feather_fan';
            state.telegraphDurationMs = 260;
          } else if (mode === 2) {
            state.activeAttackKind = 'flame_dive';
            state.telegraphDurationMs = 380;
          } else {
            state.activeAttackKind = 'flame_sweep';
            state.telegraphDurationMs = 260;
          }
          state.attackSubPhase = 'telegraph';
          state.attackSubPhaseDurationMs = state.telegraphDurationMs;
          state.attackSubPhaseTimerMs = state.telegraphDurationMs;
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = state.telegraphDurationMs;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        state.vx *= Math.max(0, 1 - dtSec * 6);
        state.vy *= Math.max(0, 1 - dtSec * 6);
        const progress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs))
        );
        state.attackSubPhaseProgress = progress;
        if (progress < 0.5) {
          state.aimX = playerX;
          state.aimY = Math.min(surfaceY - FLYING_BOSS_MIN_GROUND_CLEARANCE_PX, playerY);
        }
        state.telegraph = {
          kind: state.activeAttackKind === 'flame_dive' ? 'aim_line' : 'charge_glow',
          x,
          y,
          targetX: state.aimX,
          targetY: state.aimY,
          radiusPx: 48,
          progress,
          color: 0xf97316,
        };
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.attackSubPhase = 'active';
          state.attackSubPhaseProgress = 0;
          if (state.activeAttackKind === 'flame_dive') {
            const aimDx = state.aimX - x;
            const aimDy = state.aimY - y;
            const dist = Math.max(1, Math.hypot(aimDx, aimDy));
            const swoopSpeed = state.phase2Triggered ? 510 : 430;
            state.vx = (aimDx / dist) * swoopSpeed;
            state.vy = (aimDy / dist) * swoopSpeed;
            state.swoopActive = true;
            state.diveTrailTimerMs = 40;
            state.attackSubPhaseDurationMs = 640;
            state.attackSubPhaseTimerMs = 640;
            state.phaseTimerMs = 640;
          } else if (state.activeAttackKind === 'flame_sweep') {
            events.push({
              type: 'phoenix_flame_sweep',
              originX: x,
              originY: y,
              targetX: playerX,
              targetY: playerY,
              damageMultiplier: state.phase2Triggered ? 1.2 : 1.0,
            });
            state.attackSubPhaseDurationMs = 450;
            state.attackSubPhaseTimerMs = 450;
            state.phaseTimerMs = 450;
          } else {
            events.push({
              type: 'feather_fan',
              originX: x,
              originY: y,
              targetX: playerX,
              targetY: playerY,
              count: 5,
              damageMultiplier: state.phase2Triggered ? 1.15 : 0.95,
            });
            state.attackSubPhaseDurationMs = 500;
            state.attackSubPhaseTimerMs = 500;
            state.phaseTimerMs = 500;
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        state.attackSubPhaseProgress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.attackSubPhaseDurationMs))
        );
        if (state.activeAttackKind === 'flame_dive') {
          state.diveTrailTimerMs -= safeDtMs;
          if (state.diveTrailTimerMs <= 0) {
            state.diveTrailTimerMs = 95;
            events.push({
              type: 'phoenix_dive_trail',
              x: x - state.facing * 24,
              y,
              vx: -state.vx * 0.14,
              vy: -state.vy * 0.14,
              damageMultiplier: 0.72,
            });
          }
          if (state.phaseTimerMs < 240) {
            state.vy -= 720 * dtSec;
          }
        } else {
          state.vx *= Math.max(0, 1 - dtSec * 5);
          state.vy *= Math.max(0, 1 - dtSec * 5);
        }
        if (state.phaseTimerMs <= 0) {
          state.swoopActive = false;
          state.aiPhase = 'recover';
          state.activeAttackKind = 'none';
          state.attackSubPhase = 'none';
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = state.phase2Triggered ? 720 : 960;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      if (Math.abs(state.vx) > 8) {
        state.facing = state.vx >= 0 ? 1 : -1;
      }
      state.headingRad = Math.atan2(state.vy, state.vx || state.facing);
      break;
    }

    case 'celestial_dragon': {
      stepAfterimages(state, x, y, safeDtMs, state.swoopActive ? 55 : 0);

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.swoopActive = false;
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;

        // Aerial serpentine S-curve orbit above player
        const orbitAngle = state.elapsedMs * (state.phase2Triggered ? 0.0018 : 0.0013);
        const targetX = playerX + Math.cos(orbitAngle) * 210;
        const targetY = playerY - 125 + Math.sin(orbitAngle * 2.2) * 58;
        const desiredAngle = Math.atan2(targetY - y, targetX - x);
        state.headingRad = steerAngleToward(state.headingRad, desiredAngle, dtSec * 3.1);
        const waveOffset = Math.sin(state.elapsedMs * 0.0065) * 0.35;
        const glideAngle = state.headingRad + waveOffset;
        const glideSpeed = state.phase2Triggered ? 285 : 230;
        state.vx = Math.cos(glideAngle) * glideSpeed;
        state.vy = Math.sin(glideAngle) * glideSpeed;

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const modeCount = state.phase2Triggered ? 3 : 2;
          const mode = state.attackCycleIndex % modeCount;
          state.aiPhase = 'telegraph';
          if (mode === 0) {
            // Elemental breath
            state.telegraphDurationMs = 490;
            state.phaseTimerMs = 490;
            state.aimX = playerX;
            state.aimY = playerY;
            state.pendingMarkers = [];
          } else if (mode === 1) {
            // Sky lightning pillars
            state.telegraphDurationMs = 560;
            state.phaseTimerMs = 560;
            state.pendingMarkers = [
              { x: playerX - 88, y: surfaceY, widthPx: 34 },
              { x: playerX, y: surfaceY, widthPx: 38 },
              { x: playerX + 88, y: surfaceY, widthPx: 34 },
            ];
            if (state.phase2Triggered) {
              state.pendingMarkers.push({ x: playerX + 172, y: surfaceY, widthPx: 34 });
            }
          } else {
            // Phase 2 weaving swoop dive through player
            state.telegraphDurationMs = 470;
            state.phaseTimerMs = 470;
            state.aimX = playerX;
            state.aimY = playerY;
            state.pendingMarkers = [];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        const modeCount = state.phase2Triggered ? 3 : 2;
        const mode = state.attackCycleIndex % modeCount;

        // Keep gentle serpentine forward motion during telegraph so segments stay sleek
        const targetAngle = Math.atan2(playerY - y, playerX - x);
        state.headingRad = steerAngleToward(state.headingRad, targetAngle, dtSec * 2.2);
        const slowGlide = 145;
        state.vx = Math.cos(state.headingRad) * slowGlide;
        state.vy = Math.sin(state.headingRad) * slowGlide;

        if (mode === 0) {
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraph = {
            kind: 'aim_line',
            x,
            y,
            targetX: state.aimX,
            targetY: state.aimY,
            radiusPx: 34,
            progress,
            color: 0x38bdf8,
          };
        } else if (mode === 1) {
          state.telegraph = {
            kind: 'sky_pillars',
            x,
            y: surfaceY,
            targetX: playerX,
            targetY: surfaceY,
            radiusPx: 40,
            progress,
            color: 0xfacc15,
            markers: state.pendingMarkers,
          };
        } else {
          if (progress < 0.55) {
            state.aimX = playerX;
            state.aimY = playerY;
          }
          state.telegraph = {
            kind: 'aim_line',
            x,
            y,
            targetX: state.aimX,
            targetY: state.aimY,
            radiusPx: 38,
            progress,
            color: 0xc084fc,
          };
        }

        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          if (mode === 0) {
            state.aiPhase = 'attack';
            state.phaseTimerMs = 900;
            state.subShotTimerMs = 0;
          } else if (mode === 1) {
            events.push({
              type: 'lightning_pillars',
              markers: [...state.pendingMarkers],
              damageMultiplier: state.phase2Triggered ? 1.25 : 1.05,
            });
            events.push({ type: 'camera_shake', durationMs: 220, intensity: 0.008 });
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Triggered ? 900 : 1240;
          } else {
            state.swoopActive = true;
            state.aiPhase = 'attack';
            state.phaseTimerMs = 950;
            state.headingRad = Math.atan2(state.aimY - y, state.aimX - x);
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.swoopActive) {
          // Fast weaving swoop dive through player
          const weave = Math.sin(state.elapsedMs * 0.015) * 0.42;
          const swoopSpeed = 430;
          state.vx = Math.cos(state.headingRad + weave) * swoopSpeed;
          state.vy = Math.sin(state.headingRad + weave) * swoopSpeed;
        } else {
          // Steered elemental breath stream
          const targetAngle = Math.atan2(playerY - y, playerX - x);
          state.headingRad = steerAngleToward(state.headingRad, targetAngle, dtSec * 1.9);
          state.vx = Math.cos(state.headingRad) * 165;
          state.vy = Math.sin(state.headingRad) * 165;
          state.subShotTimerMs -= safeDtMs;
          if (state.subShotTimerMs <= 0) {
            state.subShotTimerMs = 175;
            const cycleElements: readonly DragonBreathElement[] = ['fire', 'water', 'earth', 'lightning'];
            const breathElement = cycleElements[state.elementCycleIndex % cycleElements.length];
            state.elementCycleIndex += 1;
            events.push({
              type: 'dragon_breath',
              originX: x + Math.cos(state.headingRad) * 20,
              originY: y + Math.sin(state.headingRad) * 20,
              targetX: playerX,
              targetY: playerY,
              damageMultiplier: 0.78,
              element: breathElement,
            });
          }
        }

        if (state.phaseTimerMs <= 0) {
          state.swoopActive = false;
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 860 : 1180;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      state.facing = state.vx >= 0 ? 1 : -1;
      break;
    }

    case 'storm_griffin': {
      // Pack 1 (5/8): Storm Griffin — 4 distinct attack locks (Frame 4 Roar/Spear, Frame 5 Dive, Frame 6 Claw, Frame 7 Feathers)
      stepAfterimages(state, x, y, safeDtMs, state.swoopActive ? 45 : 0);

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.swoopActive = false;
        state.telegraph = null;
        state.activeAttackKind = 'none';
        state.attackSubPhase = 'none';
        state.attackSubPhaseProgress = 0;
        state.phaseTimerMs -= safeDtMs;
        const hoverSide = dx >= 0 ? -1 : 1;
        const targetX = playerX + hoverSide * 170 + Math.cos(state.elapsedMs * 0.0022) * 44;
        const targetY = Math.min(surfaceY - 96, playerY - 115 + Math.sin(state.elapsedMs * 0.004) * 28);
        state.vx = Math.max(-240, Math.min(240, (targetX - x) * 2.2));
        state.vy = Math.max(-180, Math.min(180, (targetY - y) * 2.4));

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 4;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = Math.min(surfaceY - FLYING_BOSS_MIN_GROUND_CLEARANCE_PX, playerY);
          if (mode === 1) {
            state.activeAttackKind = 'lightning_roar';
            state.telegraphDurationMs = 260;
          } else if (mode === 2) {
            state.activeAttackKind = 'storm_feather';
            state.telegraphDurationMs = 240;
          } else if (mode === 3) {
            state.activeAttackKind = 'lightning_dive';
            state.telegraphDurationMs = 340;
          } else {
            state.activeAttackKind = 'claw_slash';
            state.telegraphDurationMs = 240;
          }
          state.attackSubPhase = 'telegraph';
          state.attackSubPhaseDurationMs = state.telegraphDurationMs;
          state.attackSubPhaseTimerMs = state.telegraphDurationMs;
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = state.telegraphDurationMs;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        state.vx *= Math.max(0, 1 - dtSec * 4);
        state.vy *= Math.max(0, 1 - dtSec * 4);
        const progress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs))
        );
        state.attackSubPhaseProgress = progress;
        state.aimX = playerX;
        state.aimY = Math.min(surfaceY - FLYING_BOSS_MIN_GROUND_CLEARANCE_PX, playerY);
        state.telegraph = {
          kind: state.activeAttackKind === 'lightning_dive' ? 'aim_line' : 'charge_glow',
          x,
          y,
          targetX: state.aimX,
          targetY: state.aimY,
          radiusPx: 34,
          progress,
          color: state.activeAttackKind === 'lightning_dive' ? 0xfacc15 : 0x38bdf8,
        };

        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.attackSubPhase = 'active';
          state.attackSubPhaseProgress = 0;

          if (state.activeAttackKind === 'lightning_roar') {
            events.push({
              type: 'griffin_lightning_spear',
              originX: x + state.facing * 24,
              originY: y - 4,
              targetX: playerX,
              targetY: playerY,
              damageMultiplier: state.phase2Triggered ? 1.2 : 1.0,
            });
            events.push({
              type: 'roaming_tornado',
              originX: x + state.facing * 26,
              originY: surfaceY,
              dirX: Math.sign(dx || state.facing),
              pullRadiusPx: 112,
              durationMs: state.phase2Triggered ? 4000 : 3200,
              damageMultiplier: 0.72,
            });
            events.push({ type: 'camera_shake', durationMs: 170, intensity: 0.006 });
            state.attackSubPhaseDurationMs = 500;
            state.attackSubPhaseTimerMs = 500;
            state.phaseTimerMs = 500;
          } else if (state.activeAttackKind === 'storm_feather') {
            events.push({
              type: 'wind_blades',
              originX: x,
              originY: y,
              targetX: playerX,
              targetY: playerY,
              count: state.phase2Triggered ? 5 : 3,
              damageMultiplier: 0.94,
            });
            state.attackSubPhaseDurationMs = 460;
            state.attackSubPhaseTimerMs = 460;
            state.phaseTimerMs = 460;
          } else if (state.activeAttackKind === 'claw_slash') {
            const ang = Math.atan2(playerY - y, playerX - x);
            events.push({
              type: 'griffin_claw_slash',
              originX: x + Math.cos(ang) * 32,
              originY: y + Math.sin(ang) * 24,
              dirX: Math.cos(ang),
              dirY: Math.sin(ang),
              damageMultiplier: state.phase2Triggered ? 1.18 : 1.0,
            });
            state.vx = Math.cos(ang) * 190;
            state.vy = Math.sin(ang) * 90;
            state.attackSubPhaseDurationMs = 450;
            state.attackSubPhaseTimerMs = 450;
            state.phaseTimerMs = 450;
          } else {
            state.swoopActive = true;
            const ang = Math.atan2(state.aimY - y, state.aimX - x);
            const diveSpeed = state.phase2Triggered ? 470 : 410;
            state.vx = Math.cos(ang) * diveSpeed;
            state.vy = Math.sin(ang) * diveSpeed;
            state.attackSubPhaseDurationMs = 620;
            state.attackSubPhaseTimerMs = 620;
            state.phaseTimerMs = 620;
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        state.attackSubPhaseTimerMs = Math.max(0, state.phaseTimerMs);
        state.attackSubPhaseProgress = Math.min(
          1,
          Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.attackSubPhaseDurationMs))
        );
        if (state.activeAttackKind === 'lightning_dive') {
          if (state.phaseTimerMs < 200) {
            state.vy -= 560 * dtSec;
          }
        } else if (state.activeAttackKind !== 'claw_slash') {
          state.vx *= Math.max(0, 1 - dtSec * 5);
          state.vy *= Math.max(0, 1 - dtSec * 5);
        }
        if (state.phaseTimerMs <= 0) {
          state.swoopActive = false;
          state.aiPhase = 'recover';
          state.activeAttackKind = 'none';
          state.attackSubPhase = 'none';
          state.attackSubPhaseProgress = 0;
          state.phaseTimerMs = state.phase2Triggered ? 720 : 960;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      if (Math.abs(state.vx) > 8) {
        state.facing = state.vx >= 0 ? 1 : -1;
      }
      state.headingRad = Math.atan2(state.vy, state.vx || state.facing);
      break;
    }

    case 'ash_knight': {
      // Pack 1 (7/8): Obsidian Ash Knight — sword slam twin lava fissure wave + blazing greatsword dash
      stepAfterimages(state, x, y, safeDtMs, state.dashActive ? 42 : 0);

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.dashActive = false;
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;
        const walkSpeed = state.phase2Triggered ? 118 : 88;
        if (Math.abs(dx) > 74) {
          state.vx = Math.sign(dx) * walkSpeed;
        } else {
          state.vx *= Math.max(0, 1 - dtSec * 8);
        }

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.vx = 0;
          if (mode === 0) {
            // Plunge giant ember greatsword -> twin lava fissure wave racing left & right
            state.telegraphDurationMs = 540;
            state.phaseTimerMs = 540;
            const spreadCount = state.phase2Triggered ? 4 : 3;
            const markers: BossTelegraphMarker[] = [];
            for (let k = 1; k <= spreadCount; k += 1) {
              markers.push({ x: x - k * 54, y: surfaceY, widthPx: 36 });
              markers.push({ x: x + k * 54, y: surfaceY, widthPx: 36 });
            }
            state.pendingMarkers = markers;
          } else {
            // Blazing heavy greatsword lunge dash
            state.telegraphDurationMs = 460;
            state.phaseTimerMs = 460;
            state.aimX = playerX;
            state.aimY = y;
            state.pendingMarkers = [];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        const mode = state.attackCycleIndex % 2;

        if (mode === 0) {
          state.telegraph = {
            kind: 'ground_spikes',
            x,
            y: surfaceY,
            targetX: x,
            targetY: surfaceY,
            radiusPx: 140,
            progress,
            color: 0xf97316,
            markers: state.pendingMarkers,
          };
        } else {
          state.telegraph = {
            kind: 'aim_line',
            x,
            y,
            targetX: state.aimX,
            targetY: y,
            radiusPx: 36,
            progress,
            color: 0xef4444,
          };
        }

        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          if (mode === 0) {
            events.push({
              type: 'lava_fissure_wave',
              originX: x,
              surfaceY,
              markers: [...state.pendingMarkers],
              damageMultiplier: state.phase2Triggered ? 1.25 : 1.05,
            });
            events.push({ type: 'camera_shake', durationMs: 220, intensity: 0.008 });
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Triggered ? 820 : 1140;
          } else {
            const dir = Math.sign(state.aimX - x || state.facing);
            state.facing = dir >= 0 ? 1 : -1;
            state.dashActive = true;
            state.aiPhase = 'attack';
            state.phaseTimerMs = 420;
            state.vx = dir * (state.phase2Triggered ? 510 : 440);
            state.vy = 0;
            events.push({
              type: 'ash_sword_dash',
              originX: x,
              originY: y,
              dirX: dir,
              damageMultiplier: state.phase2Triggered ? 1.2 : 1.0,
            });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.dashActive = false;
          state.vx *= 0.25;
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 760 : 1080;
        }
      }

      if (!isGrounded && !state.dashActive) {
        state.vy = Math.min(620, state.vy + 900 * dtSec);
      } else if (state.vy > 0) {
        state.vy = 0;
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    case 'deep_kraken': {
      // Pack 1 (8/8): Deep Sea Kraken — sudden extending tentacle whip + dark ink / abyssal pressure wave
      stepAfterimages(state, x, y, safeDtMs, 0);
      if (state.activeWhipTimerMs > 0) {
        state.activeWhipTimerMs = Math.max(0, state.activeWhipTimerMs - safeDtMs);
      }

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.phaseTimerMs -= safeDtMs;
        const bobX = playerX + Math.cos(state.elapsedMs * 0.0017) * 165;
        const bobY = playerY - 92 + Math.sin(state.elapsedMs * 0.0032) * 34;
        state.vx = Math.max(-185, Math.min(185, (bobX - x) * 1.9));
        state.vy = Math.max(-150, Math.min(150, (bobY - y) * 2.1));

        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraphDurationMs = mode === 0 ? 450 : 540;
          state.phaseTimerMs = state.telegraphDurationMs;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.phaseTimerMs -= safeDtMs;
        state.vx *= Math.max(0, 1 - dtSec * 5);
        state.vy *= Math.max(0, 1 - dtSec * 5);
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        const mode = state.attackCycleIndex % 2;

        if (mode === 0) {
          if (progress < 0.65) {
            state.aimX = playerX;
            state.aimY = playerY;
          }
          state.telegraph = {
            kind: 'aim_line',
            x,
            y: y + 18,
            targetX: state.aimX,
            targetY: state.aimY,
            radiusPx: 28,
            progress,
            color: 0xf43f5e,
          };
        } else {
          state.telegraph = {
            kind: 'charge_glow',
            x,
            y,
            targetX: x,
            targetY: y,
            radiusPx: 118,
            progress,
            color: 0x38bdf8,
          };
        }

        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          if (mode === 0) {
            state.activeWhipTargetX = state.aimX;
            state.activeWhipTargetY = state.aimY;
            state.activeWhipMaxMs = 360;
            state.activeWhipTimerMs = 360;
            events.push({
              type: 'tentacle_whip',
              originX: x,
              originY: y + 18,
              targetX: state.aimX,
              targetY: state.aimY,
              reachPx: state.phase2Triggered ? 260 : 220,
              damageMultiplier: state.phase2Triggered ? 1.25 : 1.05,
            });
            events.push({ type: 'camera_shake', durationMs: 170, intensity: 0.006 });
            state.aiPhase = 'attack';
            state.phaseTimerMs = 340;
          } else {
            events.push({
              type: 'ink_pressure_wave',
              originX: x,
              originY: y,
              radiusPx: state.phase2Triggered ? 136 : 112,
              projectileCount: state.phase2Triggered ? 10 : 7,
              damageMultiplier: 0.96,
            });
            events.push({ type: 'camera_shake', durationMs: 210, intensity: 0.007 });
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Triggered ? 860 : 1200;
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 720 : 1020;
        }
      }

      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 9. MAGMA CRYSTAL GOLEM (echo_earth_guardian — Floating Fist Slam + Orbiting Crystal Barrage)
    // =========================================================================
    case 'magma_crystal_golem': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.attackSwingProgress = 0;
        const speed = state.phase2Triggered ? 78 : 58;
        state.vx = Math.abs(dx) > 58 ? Math.sign(dx) * speed : 0;
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraphDurationMs = mode === 0 ? 500 : 480;
          state.phaseTimerMs = state.telegraphDurationMs;
          if (mode === 0) {
            state.pendingMarkers = [
              { x: x - 56, y: surfaceY, widthPx: 38 },
              { x: x + 56, y: surfaceY, widthPx: 38 },
              { x: playerX, y: surfaceY, widthPx: 34 },
            ];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        state.attackSwingProgress = progress;
        const mode = state.attackCycleIndex % 2;
        if (mode === 0) {
          state.telegraph = {
            kind: 'ground_spikes',
            x,
            y: surfaceY,
            targetX: x,
            targetY: surfaceY,
            radiusPx: 118,
            progress,
            color: 0xf97316,
            markers: state.pendingMarkers,
          };
        } else {
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraph = {
            kind: 'aim_line',
            x,
            y: y - 16,
            targetX: playerX,
            targetY: playerY,
            radiusPx: 26,
            progress,
            color: 0xfacc15,
          };
        }
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.phaseTimerMs = 380;
          state.attackSwingProgress = 1;
          if (mode === 0) {
            events.push({
              type: 'golem_fist_slam',
              originX: x,
              surfaceY,
              markers: [...state.pendingMarkers],
              radiusPx: state.phase2Triggered ? 132 : 108,
              damageMultiplier: state.phase2Triggered ? 1.25 : 1.08,
            });
            events.push({ type: 'camera_shake', durationMs: 240, intensity: 0.009 });
          } else {
            events.push({
              type: 'golem_crystal_barrage',
              originX: x,
              originY: y - 14,
              targetX: state.aimX,
              targetY: state.aimY,
              count: state.phase2Triggered ? 5 : 3,
              damageMultiplier: 0.96,
            });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 880 : 1220;
        }
      }
      if (!isGrounded) {
        state.vy = Math.min(480, state.vy + 780 * dtSec);
      } else {
        state.vy = 0;
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 11. FROST LICH (frost_lord — Floating Ice-Crowned Lich + Ice Crystal Cage + Frost Lance Volley)
    // =========================================================================
    case 'frost_lich': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      const hoverY = surfaceY - 102 + Math.sin(state.elapsedMs * 0.0032) * 14;
      const desiredX = playerX + (dx >= 0 ? -135 : 135);
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.attackSwingProgress = 0;
        const speed = state.phase2Triggered ? 145 : 112;
        state.vx += ((Math.max(-speed, Math.min(speed, (desiredX - x) * 1.9)) - state.vx) * Math.min(1, dtSec * 4.5));
        state.vy += ((Math.max(-110, Math.min(110, (hoverY - y) * 2.8)) - state.vy) * Math.min(1, dtSec * 4.5));
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraphDurationMs = mode === 0 ? 520 : 460;
          state.phaseTimerMs = state.telegraphDurationMs;
          if (mode === 0) {
            state.pendingMarkers = [
              { x: playerX - 52, y: surfaceY, widthPx: 26 },
              { x: playerX + 52, y: surfaceY, widthPx: 26 },
              ...(state.phase2Triggered
                ? [
                    { x: playerX - 96, y: surfaceY, widthPx: 24 },
                    { x: playerX + 96, y: surfaceY, widthPx: 24 },
                  ]
                : []),
            ];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx *= Math.max(0, 1 - dtSec * 5);
        state.vy *= Math.max(0, 1 - dtSec * 5);
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        state.attackSwingProgress = progress;
        const mode = state.attackCycleIndex % 2;
        if (mode === 0) {
          state.telegraph = {
            kind: 'ground_spikes',
            x,
            y: surfaceY,
            targetX: state.aimX,
            targetY: surfaceY,
            radiusPx: 96,
            progress,
            color: 0x38bdf8,
            markers: state.pendingMarkers,
          };
        } else {
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraph = {
            kind: 'aim_line',
            x,
            y,
            targetX: playerX,
            targetY: playerY,
            radiusPx: 22,
            progress,
            color: 0x67e8f9,
          };
        }
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.phaseTimerMs = 340;
          state.attackSwingProgress = 1;
          if (mode === 0) {
            events.push({
              type: 'ice_crystal_cage',
              markers: [...state.pendingMarkers],
              damageMultiplier: state.phase2Triggered ? 1.2 : 1.02,
            });
            events.push({ type: 'camera_shake', durationMs: 180, intensity: 0.006 });
          } else {
            events.push({
              type: 'frost_lance_volley',
              originX: x,
              originY: y - 4,
              targetX: state.aimX,
              targetY: state.aimY,
              count: state.phase2Triggered ? 6 : 4,
              damageMultiplier: 0.92,
            });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 820 : 1120;
        }
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 12. ARMORED LIGHTNING TITAN (storm_titan — Overhead Hammer Chain Lightning + Sky Thunder Pillars)
    // =========================================================================
    case 'armored_lightning_titan': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.attackSwingProgress = 0;
        const speed = state.phase2Triggered ? 112 : 84;
        state.vx = Math.abs(dx) > 52 ? Math.sign(dx) * speed : 0;
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraphDurationMs = mode === 0 ? 520 : 500;
          state.phaseTimerMs = state.telegraphDurationMs;
          if (mode === 1) {
            const count = state.phase2Triggered ? 4 : 3;
            const markers: BossTelegraphMarker[] = [];
            for (let i = 0; i < count; i += 1) {
              const offset = (i - (count - 1) / 2) * 78;
              markers.push({ x: playerX + offset, y: surfaceY, widthPx: 28 });
            }
            state.pendingMarkers = markers;
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        state.attackSwingProgress = progress;
        const mode = state.attackCycleIndex % 2;
        if (mode === 0) {
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraph = {
            kind: 'aim_line',
            x: x + state.facing * 18,
            y: y - 16,
            targetX: playerX,
            targetY: playerY,
            radiusPx: 28,
            progress,
            color: 0xfacc15,
          };
        } else {
          state.telegraph = {
            kind: 'sky_pillars',
            x,
            y: surfaceY,
            targetX: state.aimX,
            targetY: surfaceY,
            radiusPx: 92,
            progress,
            color: 0x38bdf8,
            markers: state.pendingMarkers,
          };
        }
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.phaseTimerMs = 360;
          state.attackSwingProgress = 1;
          if (mode === 0) {
            events.push({
              type: 'titan_chain_lightning',
              originX: x + state.facing * 24,
              originY: surfaceY - 8,
              targetX: state.aimX,
              targetY: state.aimY,
              jumpCount: state.phase2Triggered ? 4 : 3,
              damageMultiplier: state.phase2Triggered ? 1.22 : 1.05,
            });
            events.push({ type: 'camera_shake', durationMs: 240, intensity: 0.0085 });
          } else {
            events.push({
              type: 'lightning_pillars',
              markers: [...state.pendingMarkers],
              damageMultiplier: state.phase2Triggered ? 1.18 : 1.0,
            });
            events.push({ type: 'camera_shake', durationMs: 220, intensity: 0.0075 });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.vx = 0;
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 840 : 1140;
        }
      }
      if (!isGrounded) {
        state.vy = Math.min(480, state.vy + 780 * dtSec);
      } else {
        state.vy = 0;
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 13. COSMIC VOID EYE (void_eye_devourer — Terraria EoC: Phase 1 Tracking Eye -> Phase 2 Fanged Maw Chain Dash)
    // =========================================================================
    case 'cosmic_void_eye': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      // Trigger dramatic Phase 2 transformation below 50% HP!
      if (state.phase2Triggered && !state.phase2Transformed) {
        state.phase2Transformed = true;
        state.telegraph = null;
        state.dashActive = false;
        state.aiPhase = 'attack';
        state.phaseTimerMs = 460;
        events.push({
          type: 'void_eye_maw_transform',
          x,
          y,
          radiusPx: 120,
        });
        events.push({ type: 'spawn_void_eyes', x, y, count: 2 });
        events.push({ type: 'camera_shake', durationMs: 280, intensity: 0.01 });
      }

      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.dashActive = false;
        const orbitR = state.phase2Transformed ? 130 : 165;
        const targetX = playerX + Math.cos(state.elapsedMs * 0.0022) * orbitR;
        const targetY = playerY - 96 + Math.sin(state.elapsedMs * 0.0031) * 34;
        const maxSpd = state.phase2Transformed ? 225 : 155;
        state.vx += ((Math.max(-maxSpd, Math.min(maxSpd, (targetX - x) * 2.4)) - state.vx) * Math.min(1, dtSec * 4.8));
        state.vy += ((Math.max(-maxSpd, Math.min(maxSpd, (targetY - y) * 2.4)) - state.vy) * Math.min(1, dtSec * 4.8));
        state.headingRad = Math.atan2(playerY - y, playerX - x);

        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          // Phase 2 favors aggressive chain dashes; Phase 1 mixes void orbs + eye summons + dash
          const isDash = state.phase2Transformed || state.attackCycleIndex % 2 === 0;
          state.comboRemaining = isDash ? (state.phase2Transformed ? 3 : 1) : 0;
          state.telegraphDurationMs = isDash ? (state.phase2Transformed ? 340 : 480) : 460;
          state.phaseTimerMs = state.telegraphDurationMs;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx *= Math.max(0, 1 - dtSec * 6);
        state.vy *= Math.max(0, 1 - dtSec * 6);
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        if (progress < 0.72) {
          state.aimX = playerX;
          state.aimY = playerY;
        }
        state.headingRad = Math.atan2(state.aimY - y, state.aimX - x);
        state.telegraph = {
          kind: state.comboRemaining > 0 ? 'aim_line' : 'charge_glow',
          x,
          y,
          targetX: state.aimX,
          targetY: state.aimY,
          radiusPx: state.comboRemaining > 0 ? 28 : 42,
          progress,
          color: state.phase2Transformed ? 0xf43f5e : 0xc084fc,
        };
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          if (state.comboRemaining > 0) {
            const ang = Math.atan2(state.aimY - y, state.aimX - x);
            const dashSpd = state.phase2Transformed ? 460 : 350;
            state.vx = Math.cos(ang) * dashSpd;
            state.vy = Math.sin(ang) * dashSpd;
            state.headingRad = ang;
            state.dashActive = true;
            state.aiPhase = 'attack';
            state.phaseTimerMs = state.phase2Transformed ? 330 : 420;
            events.push({ type: 'camera_shake', durationMs: 140, intensity: 0.006 });
          } else {
            events.push({
              type: 'void_orb_volley',
              originX: x,
              originY: y,
              targetX: state.aimX,
              targetY: state.aimY,
              count: state.phase2Transformed ? 6 : 4,
              damageMultiplier: 0.96,
            });
            if (state.attackCycleIndex % 3 === 1) {
              events.push({ type: 'spawn_void_eyes', x, y, count: 2 });
            }
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Transformed ? 720 : 1080;
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.dashActive) {
          state.afterimageTimerMs -= safeDtMs;
          if (state.afterimageTimerMs <= 0) {
            state.afterimageTimerMs = 55;
            state.afterimages.push({
              x,
              y,
              facing: state.facing,
              alpha: 0.72,
              lifeMs: 260,
              maxLifeMs: 260,
              animPhase: state.animPhase,
            });
          }
        }
        if (state.phaseTimerMs <= 0) {
          state.dashActive = false;
          if (state.comboRemaining > 1) {
            state.comboRemaining -= 1;
            state.aiPhase = 'telegraph';
            state.aimX = playerX;
            state.aimY = playerY;
            state.telegraphDurationMs = 260;
            state.phaseTimerMs = 260;
          } else {
            state.comboRemaining = 0;
            state.aiPhase = 'recover';
            state.phaseTimerMs = state.phase2Transformed ? 720 : 1040;
          }
        }
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 14. ANCIENT CRIMSON PHARAOH (crimson_pharaoh — Twin Obelisk Crimson Laser + Whirling Sandstorm Vortex)
    // =========================================================================
    case 'ancient_crimson_pharaoh': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      const hoverY = surfaceY - 88 + Math.sin(state.elapsedMs * 0.003) * 12;
      const desiredX = playerX + (dx >= 0 ? -140 : 140);
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.attackSwingProgress = 0;
        const speed = state.phase2Triggered ? 138 : 105;
        state.vx += ((Math.max(-speed, Math.min(speed, (desiredX - x) * 1.8)) - state.vx) * Math.min(1, dtSec * 4.2));
        state.vy += ((Math.max(-100, Math.min(100, (hoverY - y) * 2.5)) - state.vy) * Math.min(1, dtSec * 4.2));
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = surfaceY;
          state.telegraphDurationMs = mode === 0 ? 520 : 480;
          state.phaseTimerMs = state.telegraphDurationMs;
          if (mode === 0) {
            state.pendingMarkers = [
              { x: playerX - 88, y: surfaceY, widthPx: 26 },
              { x: playerX + 88, y: surfaceY, widthPx: 26 },
            ];
          }
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx *= Math.max(0, 1 - dtSec * 5);
        state.vy *= Math.max(0, 1 - dtSec * 5);
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        state.attackSwingProgress = progress;
        const mode = state.attackCycleIndex % 2;
        if (mode === 0) {
          state.telegraph = {
            kind: 'ground_spikes',
            x,
            y: surfaceY,
            targetX: state.aimX,
            targetY: surfaceY,
            radiusPx: 96,
            progress,
            color: 0xef4444,
            markers: state.pendingMarkers,
          };
        } else {
          state.telegraph = {
            kind: 'ground_zone',
            x,
            y: surfaceY,
            targetX: playerX,
            targetY: surfaceY,
            radiusPx: 72,
            progress,
            color: 0xf59e0b,
          };
        }
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.phaseTimerMs = 380;
          state.attackSwingProgress = 1;
          if (mode === 0) {
            const leftX = state.pendingMarkers[0]?.x ?? state.aimX - 88;
            const rightX = state.pendingMarkers[1]?.x ?? state.aimX + 88;
            events.push({
              type: 'pharaoh_obelisk_laser',
              leftX,
              rightX,
              surfaceY,
              durationMs: state.phase2Triggered ? 2800 : 2200,
              damageMultiplier: state.phase2Triggered ? 1.18 : 1.0,
            });
            events.push({ type: 'camera_shake', durationMs: 210, intensity: 0.007 });
          } else {
            events.push({
              type: 'sandstorm_vortex',
              originX: x + state.facing * 40,
              originY: surfaceY,
              dirX: dx >= 0 ? 1 : -1,
              radiusPx: state.phase2Triggered ? 88 : 74,
              durationMs: state.phase2Triggered ? 4200 : 3400,
              damageMultiplier: 0.94,
            });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 860 : 1180;
        }
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }

    // =========================================================================
    // 15. ABYSS DEMON LORD (abyss_sovereign — Pulling Black Hole Vortex + 4-Way Spinning Pixel Void Lasers)
    // =========================================================================
    case 'abyss_demon_lord': {
      state.playerLookX = playerX;
      state.playerLookY = playerY;
      const hoverY = surfaceY - 110 + Math.sin(state.elapsedMs * 0.0028) * 16;
      const desiredX = playerX + (dx >= 0 ? -125 : 125);
      if (state.aiPhase === 'move' || state.aiPhase === 'recover') {
        state.telegraph = null;
        state.attackSwingProgress = 0;
        const speed = state.phase2Triggered ? 155 : 120;
        state.vx += ((Math.max(-speed, Math.min(speed, (desiredX - x) * 1.9)) - state.vx) * Math.min(1, dtSec * 4.5));
        state.vy += ((Math.max(-110, Math.min(110, (hoverY - y) * 2.5)) - state.vy) * Math.min(1, dtSec * 4.5));
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.attackCycleIndex += 1;
          const mode = state.attackCycleIndex % 2;
          state.aiPhase = 'telegraph';
          state.aimX = playerX;
          state.aimY = playerY;
          state.telegraphDurationMs = mode === 0 ? 520 : 500;
          state.phaseTimerMs = state.telegraphDurationMs;
        }
      } else if (state.aiPhase === 'telegraph') {
        state.vx *= Math.max(0, 1 - dtSec * 5);
        state.vy *= Math.max(0, 1 - dtSec * 5);
        state.phaseTimerMs -= safeDtMs;
        const progress = Math.min(1, Math.max(0, 1 - state.phaseTimerMs / Math.max(1, state.telegraphDurationMs)));
        state.attackSwingProgress = progress;
        const mode = state.attackCycleIndex % 2;
        state.telegraph = {
          kind: mode === 0 ? 'charge_glow' : 'rebirth_ring',
          x: mode === 0 ? state.aimX : x,
          y: mode === 0 ? Math.min(surfaceY - 36, state.aimY) : y,
          targetX: x,
          targetY: y,
          radiusPx: mode === 0 ? 115 : 88,
          progress,
          color: mode === 0 ? 0xa855f7 : 0xf43f5e,
        };
        if (state.phaseTimerMs <= 0) {
          state.telegraph = null;
          state.aiPhase = 'attack';
          state.phaseTimerMs = mode === 0 ? 440 : 620;
          state.attackSwingProgress = 1;
          if (mode === 0) {
            events.push({
              type: 'abyss_black_hole',
              x: state.aimX,
              y: Math.min(surfaceY - 38, state.aimY),
              pullRadiusPx: state.phase2Triggered ? 168 : 138,
              durationMs: state.phase2Triggered ? 3400 : 2800,
              damageMultiplier: state.phase2Triggered ? 1.15 : 0.98,
            });
            events.push({ type: 'camera_shake', durationMs: 240, intensity: 0.0085 });
          } else {
            events.push({
              type: 'abyss_spinning_lasers',
              originX: x,
              originY: y,
              beamLengthPx: state.phase2Triggered ? 210 : 175,
              durationMs: state.phase2Triggered ? 2800 : 2300,
              damageMultiplier: state.phase2Triggered ? 1.22 : 1.05,
            });
            events.push({ type: 'camera_shake', durationMs: 220, intensity: 0.008 });
          }
        }
      } else if (state.aiPhase === 'attack') {
        state.vx *= Math.max(0, 1 - dtSec * 4);
        state.vy *= Math.max(0, 1 - dtSec * 4);
        state.phaseTimerMs -= safeDtMs;
        if (state.phaseTimerMs <= 0) {
          state.aiPhase = 'recover';
          state.phaseTimerMs = state.phase2Triggered ? 840 : 1140;
        }
      }
      x += state.vx * dtSec;
      y += state.vy * dtSec;
      break;
    }
  }

  if (profile.flies && !profile.burrows) {
    const clamped = clampFlyingBossToArena({
      x,
      y,
      vx: state.vx,
      vy: state.vy,
      playerX,
      playerY,
      surfaceY,
    });
    x = clamped.x;
    y = clamped.y;
    state.vx = clamped.vx;
    state.vy = clamped.vy;
  }

  return {
    nextX: x,
    nextY: y,
    vx: state.vx,
    vy: state.vy,
    headingRad: state.headingRad,
    facing: state.facing,
    isEnraged: state.phase2Triggered,
    events,
  };
}
