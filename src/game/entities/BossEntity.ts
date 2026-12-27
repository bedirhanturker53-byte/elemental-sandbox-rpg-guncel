import Phaser from 'phaser';
import { assetRegistry, type AssetKey } from '../../assets/AssetRegistry';
import { soundEngine } from '../../audio/SoundEngine';
import {
  resolveBossAnimFrame4,
  type CreatureAnimFrame4,
} from '../../assets/creatureVisualLogic';
import type { BossSculptedFrameSet } from '../../assets/creatureSpriteRenderer';
import type { CombatVfxPool } from './CombatVfxPool';
import type {
  ActiveBossSnapshot,
  BossArenaEffectId,
  BossAttackPatternId,
  BossData,
  BossPhaseData,
  BossTelegraphSnapshot,
  DamageType,
  DifficultyId,
  StatusEffectId,
} from '../../data/types';
import {
  BOSS_ARENA_EFFECT_META,
  SOLAR_PILLAR_TELEGRAPH_MS,
  applyBossArmorMitigation,
  computeBossCatchupMultiplier,
  computeBossInterceptTarget,
  computePathBlockingEruptionOffsets,
  computePredictiveAimAngle,
  computeSolarPillarLineOffsets,
  computeVoidBlinkInterceptPos,
  evaluateBossPhase,
  getBossChainedLungeCount,
  getBossEnrageMultipliers,
  getBossPhaseThresholds,
  getEffectiveBossDefense,
  getEffectiveBossElement,
  getEffectiveBossResistances,
  resolveBossNavigation,
  scaleBossStunDurationMs,
  selectNextBossAttack,
  updateOneWayRunTracker,
} from '../../systems/bossLogic';
import { isTargetInMeleeHitbox } from '../../systems/combatActionLogic';
import { calculateDamage } from '../../systems/damageCalculator';
import {
  applyDifficultyToBossStats,
  normalizeDifficultyId,
} from '../../systems/difficultyLogic';
import type { AutoPlayBotTarget } from '../../systems/autoPlayBotLogic';
import { isBlockSolid } from '../../data/BlockRegistry';
import { StatusEffectManager } from '../../systems/StatusEffectManager';
import { evaluateElementReaction } from '../../systems/elementReactionLogic';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { WorldData } from '../../world/WorldData';
import { isYoyoProjectileKind, type SpawnProjectileInput } from './projectileLogic';
import type { ProjectileHitTarget, ProjectileTargetHit } from './ProjectilePool';
import type { ElementReactionTriggerEvent } from './TrainingDummy';
import type { FloatingTextPool } from './FloatingTextPool';
import { BossFantasticRenderer } from './BossFantasticRenderer';
import { BossVfxFactory } from './BossVfxFactory';
import type { ModernVfxLayer } from '../art/ModernVfxLayer';
import type { SvgTextureBaker } from '../art/SvgTextureBaker';
import {
  BossLifecycleRegistry,
  type BossDespawnReport,
  type BossDespawnTrigger,
  type BossLifecycleSnapshot,
} from '../../systems/bossLifecycleLogic';
import {
  createBossArchetypeAiState,
  createSegmentChain,
  findHitSegmentInCircle,
  findHitSegmentInMeleeArc,
  findHitSegmentsInCircle,
  flashAllSegments,
  flashSegment,
  formatBossPhaseRoman,
  getBossFantasticProfile,
  resolveBossContactCollision,
  stepBossArchetypeAi,
  stepSegmentChain,
  type BossArchetypeActionEvent,
  type BossArchetypeAiState,
  type BossFantasticProfile,
  type BossSegmentNode,
} from '../../systems/bossKinematicsLogic';

interface TilePhysicsBody {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  grounded: boolean;
}

function moveBodyWithTileCollision(
  world: WorldData,
  body: TilePhysicsBody,
  dtSec: number
): { readonly hitWall: boolean } {
  const eps = 0.001;
  let hitWall = false;

  // Horizontal axis
  body.x += body.vx * dtSec;
  const maxX = world.width * TILE_SIZE - body.width;
  if (body.x < 0) {
    body.x = 0;
    body.vx = 0;
    hitWall = true;
  } else if (body.x > maxX) {
    body.x = maxX;
    body.vx = 0;
    hitWall = true;
  }

  const topTileX = Math.floor((body.y + eps) / TILE_SIZE);
  const bottomTileX = Math.floor((body.y + body.height - eps) / TILE_SIZE);
  if (body.vx > 0) {
    const rightTile = Math.floor((body.x + body.width) / TILE_SIZE);
    for (let ty = topTileX; ty <= bottomTileX; ty += 1) {
      if (isBlockSolid(world.getFg(rightTile, ty))) {
        body.x = rightTile * TILE_SIZE - body.width - eps;
        body.vx = 0;
        hitWall = true;
        break;
      }
    }
  } else if (body.vx < 0) {
    const leftTile = Math.floor(body.x / TILE_SIZE);
    for (let ty = topTileX; ty <= bottomTileX; ty += 1) {
      if (isBlockSolid(world.getFg(leftTile, ty))) {
        body.x = (leftTile + 1) * TILE_SIZE + eps;
        body.vx = 0;
        hitWall = true;
        break;
      }
    }
  }

  // Vertical axis
  body.y += body.vy * dtSec;
  body.grounded = false;
  const maxY = world.height * TILE_SIZE - body.height;
  if (body.y < 0) {
    body.y = 0;
    body.vy = 0;
  } else if (body.y > maxY) {
    body.y = maxY;
    body.vy = 0;
    body.grounded = true;
  }

  const leftTileY = Math.floor((body.x + eps) / TILE_SIZE);
  const rightTileY = Math.floor((body.x + body.width - eps) / TILE_SIZE);
  if (body.vy >= 0) {
    const bottomTile = Math.floor((body.y + body.height) / TILE_SIZE);
    for (let tx = leftTileY; tx <= rightTileY; tx += 1) {
      if (isBlockSolid(world.getFg(tx, bottomTile))) {
        body.y = bottomTile * TILE_SIZE - body.height - eps;
        body.vy = 0;
        body.grounded = true;
        break;
      }
    }
  } else {
    const topTile = Math.floor(body.y / TILE_SIZE);
    for (let tx = leftTileY; tx <= rightTileY; tx += 1) {
      if (isBlockSolid(world.getFg(tx, topTile))) {
        body.y = (topTile + 1) * TILE_SIZE + eps;
        body.vy = 0;
        break;
      }
    }
  }

  return { hitWall };
}

const BOSS_WIDTH_PX = 34;
const BOSS_HEIGHT_PX = 44;
const BOSS_GRAVITY_PX = 680;
const BOSS_MAX_FALL_PX = 460;
const BOSS_JUMP_VEL_PX = -315;

const EARTH_SLAM_RADIUS_PX = 96;
const ROOT_STRIKE_PILLAR_HALF_W = 14;
const ROOT_STRIKE_PILLAR_HEIGHT = 44;
const ROOT_PRISON_RADIUS_PX = 42;

export interface BossHitPlayerEvent {
  readonly bossId: string;
  readonly bossName: string;
  readonly attackId: BossAttackPatternId | 'contact' | 'arena_hazard';
  readonly damage: number;
  readonly damageType: DamageType;
  readonly unblockable: boolean;
  readonly knockbackX: number;
  readonly knockbackY: number;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
}

export interface BossDefeatCallbackPayload {
  readonly boss: BossData;
  readonly centerX: number;
  readonly centerY: number;
}

export interface BossEntityCallbacks {
  readonly onPhaseChanged: (currentHp: number, maxHp: number) => void;
  readonly onBossDefeated: (payload: BossDefeatCallbackPayload) => void;
  readonly onBossHitPlayer: (event: BossHitPlayerEvent) => boolean;
  readonly onSpawnProjectile?: (input: SpawnProjectileInput) => void;
  readonly onClearBossProjectiles?: () => number;
  readonly onSummonMinions: (
    tilePositions: ReadonlyArray<{ readonly tileX: number; readonly tileY: number }>,
    maxCount: number
  ) => void;
  readonly canSummonMinions: () => boolean;
}

interface PendingAttackState {
  readonly id: BossAttackPatternId;
  readonly label: string;
  readonly unblockable: boolean;
  elapsedMs: number;
  readonly durationMs: number;
  readonly pillarPositions: ReadonlyArray<{ readonly x: number; readonly groundY: number }>;
  readonly targetX: number;
  readonly targetY: number;
  readonly aimDir: -1 | 1;
}

interface ActiveImpactFx {
  readonly id: BossAttackPatternId;
  remainingMs: number;
  readonly durationMs: number;
  readonly originX: number;
  readonly originY: number;
  readonly pillarPositions: ReadonlyArray<{ readonly x: number; readonly groundY: number }>;
  readonly targetX: number;
  readonly targetY: number;
  readonly aimDir: -1 | 1;
}

interface LavaPoolHazard {
  readonly x: number;
  readonly groundY: number;
  readonly halfWidthPx: number;
  remainingMs: number;
}

const ATTACK_META: Readonly<
  Record<
    BossAttackPatternId,
    {
      readonly label: string;
      readonly telegraphMs: number;
      readonly unblockable: boolean;
      readonly baseCooldownMs: number;
    }
  >
> = Object.freeze({
  root_strike: {
    label: 'Kök Darbesi!',
    telegraphMs: 650,
    unblockable: false,
    baseCooldownMs: 2250,
  },
  earth_slam: {
    label: 'Toprak Yumruğu!',
    telegraphMs: 850,
    unblockable: true,
    baseCooldownMs: 2900,
  },
  root_prison: {
    label: 'Kök Hapsi!',
    telegraphMs: 700,
    unblockable: false,
    baseCooldownMs: 3200,
  },
  forest_call: {
    label: 'Orman Çağrısı!',
    telegraphMs: 800,
    unblockable: false,
    baseCooldownMs: 4200,
  },
  // Fire Guardian
  fireball_volley: {
    label: 'Ateş Topu Yağmuru!',
    telegraphMs: 650,
    unblockable: false,
    baseCooldownMs: 2200,
  },
  flame_wave: {
    label: 'Alev Dalgası!',
    telegraphMs: 780,
    unblockable: false,
    baseCooldownMs: 2700,
  },
  flame_shield: {
    label: 'Alev Kalkanı!',
    telegraphMs: 650,
    unblockable: false,
    baseCooldownMs: 3600,
  },
  // Water Guardian
  water_bolts: {
    label: 'Su Okları!',
    telegraphMs: 620,
    unblockable: false,
    baseCooldownMs: 2100,
  },
  tidal_wave: {
    label: 'Gelgit Dalgası!',
    telegraphMs: 800,
    unblockable: true,
    baseCooldownMs: 2800,
  },
  whirlpool: {
    label: 'Girdap Çekimi!',
    telegraphMs: 750,
    unblockable: false,
    baseCooldownMs: 3000,
  },
  // Earth Guardian
  stone_fist: {
    label: 'Taş Yumruk!',
    telegraphMs: 720,
    unblockable: false,
    baseCooldownMs: 2300,
  },
  rock_pillars: {
    label: 'Kaya Sütunları!',
    telegraphMs: 760,
    unblockable: false,
    baseCooldownMs: 2600,
  },
  boulder_barrage: {
    label: 'Kaya Yağmuru!',
    telegraphMs: 700,
    unblockable: false,
    baseCooldownMs: 2500,
  },
  seismic_tremor: {
    label: 'Deprem Sarsıntısı!',
    telegraphMs: 860,
    unblockable: true,
    baseCooldownMs: 3100,
  },
  // Air Guardian
  wind_bolts: {
    label: 'Rüzgâr Okları!',
    telegraphMs: 580,
    unblockable: false,
    baseCooldownMs: 1950,
  },
  air_vortex: {
    label: 'Hava Girdabı!',
    telegraphMs: 740,
    unblockable: false,
    baseCooldownMs: 2600,
  },
  gust_blast: {
    label: 'Fırtına Patlaması!',
    telegraphMs: 720,
    unblockable: true,
    baseCooldownMs: 2700,
  },
  sky_dive: {
    label: 'Gök Dalışı!',
    telegraphMs: 760,
    unblockable: false,
    baseCooldownMs: 2600,
  },
  // Final Boss (Lord of Ancient Balance)
  prismatic_barrage: {
    label: 'Prizmatik Salvo!',
    telegraphMs: 700,
    unblockable: false,
    baseCooldownMs: 2100,
  },
  balance_nova: {
    label: 'Denge Patlaması!',
    telegraphMs: 900,
    unblockable: true,
    baseCooldownMs: 3200,
  },
  // Phase 8.2 Ancient Echoes new attack patterns
  echo_meteor_cross: {
    label: 'Kül Haçı Yağmuru!',
    telegraphMs: 680,
    unblockable: false,
    baseCooldownMs: 2150,
  },
  echo_maelstrom_ring: {
    label: 'Girdap Çemberi!',
    telegraphMs: 680,
    unblockable: false,
    baseCooldownMs: 2200,
  },
  echo_tectonic_barrage: {
    label: 'Tektonik Baraj!',
    telegraphMs: 740,
    unblockable: true,
    baseCooldownMs: 2450,
  },
  echo_tempest_spiral: {
    label: 'Kasırga Spirali!',
    telegraphMs: 640,
    unblockable: false,
    baseCooldownMs: 2050,
  },
  // v1.6.1 Frost Lord patterns
  frost_volley: {
    label: 'Buz Kıymığı Salvosu!',
    telegraphMs: 640,
    unblockable: false,
    baseCooldownMs: 2150,
  },
  ice_pillars: {
    label: 'Buzul Sütunları!',
    telegraphMs: 780,
    unblockable: false,
    baseCooldownMs: 2650,
  },
  frost_shield: {
    label: 'Buz Kalkanı!',
    telegraphMs: 650,
    unblockable: false,
    baseCooldownMs: 3600,
  },
  glacial_nova: {
    label: 'Buzul Patlaması!',
    telegraphMs: 1150,
    unblockable: true,
    baseCooldownMs: 3400,
  },
  // v1.8.1 Storm Titan patterns
  volt_barrage: {
    label: 'Volt Salvosu!',
    telegraphMs: 620,
    unblockable: false,
    baseCooldownMs: 2100,
  },
  sky_lightning_pillars: {
    label: 'Gök Yıldırımları!',
    telegraphMs: 780,
    unblockable: false,
    baseCooldownMs: 2650,
  },
  static_barrier: {
    label: 'Statik Bariyer!',
    telegraphMs: 640,
    unblockable: false,
    baseCooldownMs: 3600,
  },
  titan_overload_nova: {
    label: 'Titan Aşırı Yüklemesi!',
    telegraphMs: 1150,
    unblockable: true,
    baseCooldownMs: 3400,
  },
  // v3.6.3 Anti-Kiting & Early/Mid Boss Tactical Patterns
  thorn_volley: {
    label: 'Diken Yaylımı!',
    telegraphMs: 650,
    unblockable: false,
    baseCooldownMs: 2200,
  },
  boss_lunge: {
    label: 'Öfkeli Atılım!',
    telegraphMs: 450,
    unblockable: false,
    baseCooldownMs: 2250,
  },
  targeted_eruption: {
    label: 'Zemin Patlaması!',
    telegraphMs: 480,
    unblockable: false,
    baseCooldownMs: 2100,
  },
  // v4.2.1 Outer Realm Bosses (Void Eye Devourer & Crimson Pharaoh)
  void_blink_intercept: {
    label: 'Astral Sıçrama!',
    telegraphMs: 420,
    unblockable: false,
    baseCooldownMs: 2050,
  },
  astral_fan_volley: {
    label: 'Astral Yelpaze!',
    telegraphMs: 560,
    unblockable: false,
    baseCooldownMs: 2150,
  },
  void_wisp_summon: {
    label: 'Astral Ruh Çağrısı!',
    telegraphMs: 660,
    unblockable: false,
    baseCooldownMs: 3200,
  },
  solar_pillar_line: {
    label: 'Güneş Alev Sütunları!',
    telegraphMs: SOLAR_PILLAR_TELEGRAPH_MS,
    unblockable: false,
    baseCooldownMs: 2200,
  },
  solar_disk_volley: {
    label: 'Kızıl Güneş Diskleri!',
    telegraphMs: 560,
    unblockable: false,
    baseCooldownMs: 2100,
  },
  pharaoh_chain_dash: {
    label: 'Firavun Zincir Hücumu!',
    telegraphMs: 430,
    unblockable: false,
    baseCooldownMs: 2250,
  },
  solar_rain_barrage: {
    label: 'Kızıl Tutulma Yağmuru!',
    telegraphMs: 680,
    unblockable: false,
    baseCooldownMs: 2700,
  },
  ether_rift_pillars: {
    label: 'Eter Yarık Sütunları!',
    telegraphMs: SOLAR_PILLAR_TELEGRAPH_MS,
    unblockable: false,
    baseCooldownMs: 2150,
  },
  abyss_crescent_volley: {
    label: 'Uçurum Eter Hilalleri!',
    telegraphMs: 560,
    unblockable: false,
    baseCooldownMs: 2050,
  },
  abyss_blink_rend: {
    label: 'Karanlık Işınlanma Yarığı!',
    telegraphMs: 440,
    unblockable: false,
    baseCooldownMs: 2250,
  },
  abyss_wisp_summon: {
    label: 'Eter Ruhu Çağrısı!',
    telegraphMs: 640,
    unblockable: false,
    baseCooldownMs: 3100,
  },
});

/**
 * Single reusable Boss entity rendered in Phaser (Phase 5.1).
 * Pre-allocated once per GameScene; hidden when inactive; clean destroy() on shutdown.
 */
export class BossEntity {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: BossEntityCallbacks;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly telegraphGraphics: Phaser.GameObjects.Graphics;
  private readonly warningText: Phaser.GameObjects.Text;
  private readonly statusManager = new StatusEffectManager();
  private floatingTextPool: FloatingTextPool | null = null;
  private playerArmorPenetration = 0;

  public setFloatingTextPool(pool: FloatingTextPool | null): void {
    this.floatingTextPool = pool;
  }

  public setPlayerArmorPenetration(armorPenetration: number): void {
    this.playerArmorPenetration = Math.max(0, armorPenetration);
  }

  private active = false;
  private bossData: BossData | null = null;
  private currentPhase: BossPhaseData | null = null;
  private hp = 0;
  private maxHp = 0;
  private body: TilePhysicsBody = {
    x: 0,
    y: 0,
    width: BOSS_WIDTH_PX,
    height: BOSS_HEIGHT_PX,
    vx: 0,
    vy: 0,
    grounded: false,
  };
  private facing: -1 | 1 = -1;
  private hurtFlashMs = 0;
  private customSheetHurtFlashMs = 0;
  private phaseFlashMs = 0;
  private contactCooldownMs = 0;
  private attackCooldownMs = 1400;
  private minionSummonCooldownMs = 0;
  private lastAttackId: BossAttackPatternId | null = null;
  private pendingAttack: PendingAttackState | null = null;
  private activeImpactFx: ActiveImpactFx | null = null;
  private animTimeMs = 0;
  // Phase 5.2 Arena Effect runtime state (reset cleanly on spawn/despawn)
  private readonly lavaPools: LavaPoolHazard[] = [];
  private lavaSpawnCooldownMs = 0;
  private lavaDamageCooldownMs = 0;
  private arenaFlowDir: -1 | 1 = 1;
  private arenaFlowTimerMs = 0;
  private activeArenaPushVx = 0;
  // Phase 8.1 Difficulty scaling state
  private difficulty: DifficultyId = 'normal';
  private scaledPhysicalDamage = 20;
  private scaledElementalDamage = 20;
  private difficultyCooldownMult = 1;
  private difficultyExtraProjectiles = 0;
  private lastReactionMs = 0;
  private onElementReaction?: (event: ElementReactionTriggerEvent) => void;
  // v3.1.0 64x64 4-Frame Sculpted Boss Animation (+ Phase 2 Enraged) + CombatVfxPool + Supercell Storm
  private combatVfxPool: CombatVfxPool | null = null;
  private bossAnimFrameSet: BossSculptedFrameSet | null = null;
  private lastBossAnimFrame: CreatureAnimFrame4 = 0;
  private lastBossEnraged = false;
  private attackPoseMs = 0;
  private supercellStrikeCooldownMs = 0;
  private supercellTelegraph: {
    readonly x: number;
    readonly groundY: number;
    elapsedMs: number;
    readonly durationMs: number;
  } | null = null;
  // v3.6.3 Phase Transition Armor, Anti-Kiting Lunge Cooldown & Fair Multi-Tick Micro-Invulnerability
  private phaseTransitionArmorMs = 0;
  private rapidMultiHitInvulnMs = 0;
  private lungeCooldownMs = 0;
  // v3.7.2 Terraria-Level Navigation, Terrain Phasing, Chained Lunges & Predictive Aim
  private stallTimeMs = 0;
  private phaseThroughTerrain = false;
  private lastProgressDistPx = 0;
  private lastHitWall = false;
  private chainedLungesRemaining = 0;
  private lungePhaseMs = 0;
  private prevPlayerX: number | null = null;
  private prevPlayerY: number | null = null;
  private playerVxEst = 0;
  private playerVyEst = 0;
  // v3.7.3 Anti-Runaway One-Way Run Tracker & Intercept Cooldown
  private oneWayRunDir: -1 | 0 | 1 = 0;
  private oneWayRunMs = 0;
  private interceptCooldownMs = 0;
  // v4.7.4 Articulated Rig Renderer, Pixel VFX Factory, Lifecycle Registry & Arena Hazards
  private readonly fantasticRenderer: BossFantasticRenderer;
  private readonly bossVfxFactory: BossVfxFactory;
  private readonly lifecycleRegistry = new BossLifecycleRegistry();
  private activeSpawnGeneration = 0;
  private readonly sporeZoneGraphics: Phaser.GameObjects.Graphics;
  private fantasticProfile: BossFantasticProfile | null = null;
  private archetypeAiState: BossArchetypeAiState | null = null;
  private segments: BossSegmentNode[] = [];
  private toxicSporeZones: Array<{
    x: number;
    y: number;
    radiusPx: number;
    remainingMs: number;
    tickTimerMs: number;
    damagePerTick: number;
  }> = [];
  private roamingTornadoes: Array<{
    x: number;
    y: number;
    vx: number;
    pullRadiusPx: number;
    remainingMs: number;
    tickTimerMs: number;
    damage: number;
  }> = [];
  private obeliskLaserHazards: Array<{
    x1: number;
    x2: number;
    groundY: number;
    remainingMs: number;
    tickTimerMs: number;
    damage: number;
  }> = [];
  private sandstormVortices: Array<{
    x: number;
    y: number;
    vx: number;
    pullRadiusPx: number;
    remainingMs: number;
    tickTimerMs: number;
    damage: number;
  }> = [];
  private abyssBlackHoles: Array<{
    x: number;
    y: number;
    pullRadiusPx: number;
    remainingMs: number;
    tickTimerMs: number;
    damage: number;
  }> = [];
  private abyssSpinningLasers: Array<{
    originX: number;
    originY: number;
    baseAngleRad: number;
    angularVelRadPerSec: number;
    beamLengthPx: number;
    beamCount: number;
    remainingMs: number;
    tickTimerMs: number;
    damage: number;
  }> = [];

  public constructor(scene: Phaser.Scene, callbacks: BossEntityCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    const initialKey = assetRegistry.ensureTexture(
      scene,
      'boss_ancient_root_guardian' as AssetKey
    );

    this.sprite = scene.add.sprite(0, 0, initialKey);
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setDepth(21);
    this.sprite.setVisible(false);

    this.telegraphGraphics = scene.add.graphics();
    this.telegraphGraphics.setDepth(20);
    this.telegraphGraphics.setVisible(false);

    this.sporeZoneGraphics = scene.add.graphics();
    this.sporeZoneGraphics.setDepth(26);
    this.sporeZoneGraphics.setVisible(false);

    this.fantasticRenderer = new BossFantasticRenderer(scene);
    this.fantasticRenderer.setVisible(false);

    this.bossVfxFactory = new BossVfxFactory(scene);
    this.bossVfxFactory.setVisible(false);

    this.warningText = scene.add.text(0, 0, '', {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#fef08a',
      backgroundColor: '#290d0d',
      padding: { x: 4, y: 2 },
    });
    this.warningText.setResolution(2);
    this.warningText.setScale(0.5);
    this.warningText.setOrigin(0.5, 1);
    this.warningText.setDepth(24);
    this.warningText.setVisible(false);
  }

  public isActive(): boolean {
    return this.active && this.bossData !== null;
  }

  public getBossData(): BossData | null {
    return this.bossData;
  }

  public getBotTargetSnapshot(): AutoPlayBotTarget | null {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return null;
    }
    return {
      id: `boss_${this.bossData.id}`,
      name: this.bossData.name,
      kind: 'boss',
      x: this.body.x + this.body.width * 0.5,
      y: this.body.y + this.body.height * 0.5,
      width: this.body.width,
      height: this.body.height,
      hp: this.hp,
      maxHp: this.maxHp,
      facing: this.body.vx < -4 ? -1 : 1,
    };
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = normalizeDifficultyId(difficulty);
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public setElementReactionCallback(
    cb?: (event: ElementReactionTriggerEvent) => void
  ): void {
    this.onElementReaction = cb;
  }

  public setCombatVfxPool(pool: CombatVfxPool | null): void {
    this.combatVfxPool = pool;
  }

  /** v5.0.0: Attaches the SVG Texture Baker and Modern VFX Layer to BossRigRenderer & BossVfxFactory. */
  public setArtEngine(baker: SvgTextureBaker | null, modernVfx: ModernVfxLayer | null): void {
    this.fantasticRenderer.setArtEngine(baker, modernVfx);
    this.bossVfxFactory.setModernVfxLayer(modernVfx);
  }

  private handleProjectileHitOnSegment(hit: ProjectileTargetHit, segmentIndex: number): void {
    if (!this.active || !this.bossData || !this.currentPhase || this.hp <= 0) {
      return;
    }
    const isRapidMultiTick =
      (hit.projectileKind !== undefined && isYoyoProjectileKind(hit.projectileKind)) ||
      hit.sourceName.includes('Minyon');
    if (isRapidMultiTick) {
      if (this.rapidMultiHitInvulnMs > 0) {
        return;
      }
      this.rapidMultiHitInvulnMs = 110;
    }
    flashSegment(this.segments, segmentIndex, 170);
    const effectiveDefense = getEffectiveBossDefense(this.bossData, this.currentPhase);
    const effectiveResistances = getEffectiveBossResistances(this.bossData, this.currentPhase);
    const isBossShocked = this.statusManager.has('shocked');
    const shockedAdjustedHitDmg =
      hit.isCrit && isBossShocked ? Math.max(1, Math.round(hit.damage * 1.2)) : hit.damage;
    const calc = calculateDamage({
      baseDamage: shockedAdjustedHitDmg,
      damageType: hit.damageType,
      critChance: 0,
      targetDefense: 0,
      targetResistances: effectiveResistances,
      isTargetShielded: this.statusManager.isShielded(),
      isTargetShocked: isBossShocked,
      randomFn: () => 0.99,
    });
    const mitigatedDamage = applyBossArmorMitigation(
      calc.finalDamage,
      Math.max(0, effectiveDefense - this.playerArmorPenetration),
      hit.damageType
    );
    this.applyCalculatedHit(
      mitigatedDamage,
      hit.isCrit,
      hit.damageType,
      hit.knockbackDirX * hit.knockbackStrength * 3,
      -25,
      hit.statusEffectId ?? undefined,
      hit.statusDurationMs,
      hit.statusPower,
      hit.secondaryStatusEffectId ?? undefined,
      hit.secondaryStatusDurationMs,
      hit.secondaryStatusPower
    );
  }

  public getHitTarget(): ProjectileHitTarget | null {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return null;
    }
    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y + this.body.height / 2;
    const radius = this.fantasticProfile ? Math.max(22, this.fantasticProfile.baseRadiusPx) : 22;
    return {
      id: `boss_${this.bossData.id}`,
      x: cx,
      y: cy,
      radiusPx: radius,
      onProjectileHit: (hit: ProjectileTargetHit) => {
        this.handleProjectileHitOnSegment(hit, 0);
      },
    };
  }

  /**
   * Returns projectile hit targets for all articulated segments (Head, Body, Tail)
   * so arrows, spells, and boomerangs damage multi-segment bosses anywhere along their body.
   */
  public getHitTargets(): ProjectileHitTarget[] {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return [];
    }
    if (this.segments.length <= 1) {
      const single = this.getHitTarget();
      return single ? [single] : [];
    }
    const bossId = this.bossData.id;
    return this.segments.map((seg) => ({
      id: `boss_${bossId}_seg_${seg.index}`,
      x: seg.x,
      y: seg.y,
      radiusPx: seg.radiusPx + 5,
      onProjectileHit: (hit: ProjectileTargetHit) => {
        this.handleProjectileHitOnSegment(hit, seg.index);
      },
    }));
  }

  public getActiveArenaPushVx(): number {
    if (!this.active || !this.currentPhase) {
      return 0;
    }
    return this.activeArenaPushVx;
  }

  public getCenterTile(): { readonly x: number; readonly y: number } {
    return {
      x: Math.floor((this.body.x + this.body.width / 2) / TILE_SIZE),
      y: Math.floor((this.body.y + this.body.height / 2) / TILE_SIZE),
    };
  }

  public spawn(boss: BossData, tileX: number, tileY: number): void {
    // Guarantee zero leftover visuals/hazards from any previous boss before spawning
    if (this.active || this.fantasticRenderer.getLiveVisualCount() > 0) {
      this.despawn('new_spawn');
    }

    const scaled = applyDifficultyToBossStats(
      {
        maxHealth: boss.stats.maxHealth,
        physicalDamage: boss.stats.physicalDamage,
        elementalDamage: boss.stats.elementalDamage,
      },
      this.difficulty
    );
    this.bossData = boss;
    this.maxHp = scaled.maxHealth;
    this.hp = scaled.maxHealth;
    this.scaledPhysicalDamage = scaled.physicalDamage;
    this.scaledElementalDamage = scaled.elementalDamage;
    this.difficultyCooldownMult = scaled.attackCooldownMultiplier;
    this.difficultyExtraProjectiles = scaled.extraProjectiles;
    this.currentPhase = evaluateBossPhase(boss, this.hp, this.maxHp);
    this.active = true;

    const texKey = assetRegistry.ensureTexture(this.scene, boss.spriteKey as AssetKey);
    this.bossAnimFrameSet = assetRegistry.ensureBossFrames4(this.scene, texKey);
    this.lastBossAnimFrame = 0;
    this.lastBossEnraged = (this.currentPhase?.phaseNumber ?? 1) >= 2;
    this.attackPoseMs = 0;
    const initialTex = this.bossAnimFrameSet
      ? (this.lastBossEnraged
          ? this.bossAnimFrameSet.enraged[0]
          : this.bossAnimFrameSet.normal[0])
      : texKey;
    this.sprite.setTexture(initialTex);
    this.sprite.clearTint();
    this.sprite.setScale(1, 1);
    this.sprite.setVisible(false);

    this.body = {
      x: tileX * TILE_SIZE + TILE_SIZE / 2 - BOSS_WIDTH_PX / 2,
      y: (tileY + 1) * TILE_SIZE - BOSS_HEIGHT_PX,
      width: BOSS_WIDTH_PX,
      height: BOSS_HEIGHT_PX,
      vx: 0,
      vy: 0,
      grounded: false,
    };

    this.facing = -1;
    this.hurtFlashMs = 0;
    this.customSheetHurtFlashMs = 0;
    this.phaseFlashMs = 350;
    this.contactCooldownMs = 600;
    this.attackCooldownMs = 1100;
    this.minionSummonCooldownMs = 0;
    this.lastAttackId = null;
    this.pendingAttack = null;
    this.activeImpactFx = null;
    this.animTimeMs = 0;
    this.lavaPools.length = 0;
    this.lavaSpawnCooldownMs = 1200;
    this.lavaDamageCooldownMs = 0;
    this.arenaFlowDir = 1;
    this.arenaFlowTimerMs = 4000;
    this.activeArenaPushVx = 0;
    this.supercellStrikeCooldownMs = 2600;
    this.supercellTelegraph = null;
    this.phaseTransitionArmorMs = 0;
    this.rapidMultiHitInvulnMs = 0;
    this.stallTimeMs = 0;
    this.phaseThroughTerrain = false;
    this.lastProgressDistPx = 999;
    this.lastHitWall = false;
    this.chainedLungesRemaining = 0;
    this.lungePhaseMs = 0;
    this.prevPlayerX = null;
    this.prevPlayerY = null;
    this.playerVxEst = 0;
    this.playerVyEst = 0;
    this.oneWayRunDir = 0;
    this.oneWayRunMs = 0;
    this.interceptCooldownMs = 2400;
    this.lungeCooldownMs = 1600;
    this.lastReactionMs = 0;
    this.statusManager.clear();

    const profile = getBossFantasticProfile(boss.id);
    this.fantasticProfile = profile;
    const isAerialOrBurrow = profile.flies || profile.burrows;
    if (profile.flies) {
      this.body.y = Math.max(TILE_SIZE * 2, this.body.y - 64);
    } else if (profile.burrows) {
      this.body.y = this.body.y + 42;
    } else if (isAerialOrBurrow) {
      this.body.y = Math.max(TILE_SIZE * 2, this.body.y - 36);
    }

    const startCx = this.body.x + this.body.width / 2;
    const startCy = this.body.y + this.body.height / 2;
    this.archetypeAiState = createBossArchetypeAiState(profile, startCx, startCy);
    this.segments = createSegmentChain(
      startCx,
      startCy,
      profile.segmentCount,
      profile.followDistancePx,
      profile.baseRadiusPx
    );
    this.toxicSporeZones.length = 0;
    this.roamingTornadoes.length = 0;
    this.obeliskLaserHazards.length = 0;
    this.sandstormVortices.length = 0;
    this.abyssBlackHoles.length = 0;
    this.abyssSpinningLasers.length = 0;

    this.sporeZoneGraphics.clear();
    this.sporeZoneGraphics.setVisible(true);
    this.bossVfxFactory.clearAll();
    this.bossVfxFactory.setActiveBossId(boss.id);
    this.bossVfxFactory.setVisible(true);

    this.activeSpawnGeneration = this.lifecycleRegistry.registerBossSpawn(
      boss.id,
      ['rig_container', 'telegraph_gfx', 'vfx_gfx', 'spore_gfx'],
      this.segments.length
    );

    this.sprite.setVisible(false);
    this.fantasticRenderer.setVisible(true);
    try {
      this.fantasticRenderer.render({
        profile,
        aiState: this.archetypeAiState,
        segments: this.segments,
        x: startCx,
        y: startCy,
        bodyHeight: this.body.height,
        isEnraged: false,
        isHurtFlashing: false,
        visible: true,
        hpRatio: 1,
        attackPoseActive: false,
      });
    } catch (err: unknown) {
      console.error(`[BossEntity] Safe spawn render guard caught error for "${boss.id}":`, err);
    }
    this.lifecycleRegistry.syncRuntimeCounts({
      segments: this.segments.length,
      hazards: 0,
      projectiles: 0,
    });

    this.telegraphGraphics.clear();
    this.telegraphGraphics.setVisible(true);
    this.warningText.setVisible(false);
    this.syncSpritePosition();
  }

  /**
   * Hard-cleans every visual container, sprite, wing/limb layer, telegraph, hazard graphics,
   * and VFX layer belonging to the boss so ZERO frozen ghost layers can ever linger.
   */
  public cleanupBossVisuals(): void {
    this.sprite.setVisible(false);
    this.fantasticRenderer.clear();
    this.fantasticRenderer.setVisible(false);
    this.bossVfxFactory.setActiveBossId(null);
    this.bossVfxFactory.clearAll();
    this.bossVfxFactory.setVisible(false);
    this.sporeZoneGraphics.clear();
    this.sporeZoneGraphics.setVisible(false);
    this.telegraphGraphics.clear();
    this.telegraphGraphics.setVisible(false);
    this.warningText.setVisible(false);
  }

  /**
   * Per-frame safety invariant called when no boss is active: guarantees that if any
   * visual object or effect somehow stayed visible, it is wiped immediately.
   */
  public ensureCleanedWhenInactive(): void {
    if (this.active) return;
    if (
      this.fantasticRenderer.getLiveVisualCount() > 0 ||
      this.bossVfxFactory.getActiveEffectCount() > 0 ||
      this.sprite.visible ||
      this.sporeZoneGraphics.visible ||
      this.telegraphGraphics.visible ||
      this.warningText.visible
    ) {
      this.cleanupBossVisuals();
    }
  }

  public getLifecycleSnapshot(): BossLifecycleSnapshot {
    return this.lifecycleRegistry.getSnapshot();
  }

  public despawn(trigger: BossDespawnTrigger = 'world_reset'): BossDespawnReport {
    this.active = false;
    this.bossData = null;
    this.currentPhase = null;
    this.hp = 0;
    this.maxHp = 0;
    this.pendingAttack = null;
    this.activeImpactFx = null;
    this.activeArenaPushVx = 0;
    this.bossAnimFrameSet = null;
    this.lastBossAnimFrame = 0;
    this.lastBossEnraged = false;
    this.attackPoseMs = 0;
    this.hurtFlashMs = 0;
    this.customSheetHurtFlashMs = 0;
    this.supercellStrikeCooldownMs = 0;
    this.supercellTelegraph = null;
    this.phaseTransitionArmorMs = 0;
    this.rapidMultiHitInvulnMs = 0;
    this.lungeCooldownMs = 0;
    this.oneWayRunDir = 0;
    this.oneWayRunMs = 0;
    this.interceptCooldownMs = 0;
    this.lastReactionMs = 0;
    this.fantasticProfile = null;
    this.archetypeAiState = null;
    this.statusManager.clear();

    const report = this.lifecycleRegistry.despawnAllBosses(trigger, {
      destroyRigAndVisuals: () => {
        this.segments = [];
        this.cleanupBossVisuals();
      },
      clearHazards: () => {
        this.lavaPools.length = 0;
        this.toxicSporeZones.length = 0;
        this.roamingTornadoes.length = 0;
        this.obeliskLaserHazards.length = 0;
        this.sandstormVortices.length = 0;
        this.abyssBlackHoles.length = 0;
        this.abyssSpinningLasers.length = 0;
      },
      clearBossProjectiles: () => this.callbacks.onClearBossProjectiles?.() ?? 0,
    });
    return report;
  }

  public update(
    dtMs: number,
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number,
    playerAlive: boolean,
    playerIframeMs: number = 0
  ): boolean {
    if (!this.active || !this.bossData || !this.currentPhase) {
      this.ensureCleanedWhenInactive();
      return false;
    }

    const currentBossId = this.bossData.id;
    const spawnGen = this.activeSpawnGeneration;
    try {
      this.bossVfxFactory.update(dtMs);
    } catch (err: unknown) {
      console.error(`[BossEntity] Safe BossVfxFactory update guard for "${currentBossId}":`, err);
    }

    const dtSec = Math.min(0.05, Math.max(0.001, dtMs / 1000));
    this.animTimeMs += dtMs;
    let stateDirty = false;

    if (this.hurtFlashMs > 0) {
      this.hurtFlashMs = Math.max(0, this.hurtFlashMs - dtMs);
    }
    if (this.customSheetHurtFlashMs > 0) {
      this.customSheetHurtFlashMs = Math.max(0, this.customSheetHurtFlashMs - dtMs);
    }
    if (this.phaseFlashMs > 0) {
      this.phaseFlashMs = Math.max(0, this.phaseFlashMs - dtMs);
    }
    if (this.contactCooldownMs > 0) {
      this.contactCooldownMs = Math.max(0, this.contactCooldownMs - dtMs);
    }
    if (this.minionSummonCooldownMs > 0) {
      this.minionSummonCooldownMs = Math.max(0, this.minionSummonCooldownMs - dtMs);
    }
    if (this.attackPoseMs > 0) {
      this.attackPoseMs = Math.max(0, this.attackPoseMs - dtMs);
    }
    if (this.phaseTransitionArmorMs > 0) {
      this.phaseTransitionArmorMs = Math.max(0, this.phaseTransitionArmorMs - dtMs);
    }
    if (this.rapidMultiHitInvulnMs > 0) {
      this.rapidMultiHitInvulnMs = Math.max(0, this.rapidMultiHitInvulnMs - dtMs);
    }
    if (this.lungeCooldownMs > 0) {
      this.lungeCooldownMs = Math.max(0, this.lungeCooldownMs - dtMs);
    }
    if (this.lungePhaseMs > 0) {
      this.lungePhaseMs = Math.max(0, this.lungePhaseMs - dtMs);
    }
    if (this.interceptCooldownMs > 0) {
      this.interceptCooldownMs = Math.max(0, this.interceptCooldownMs - dtMs);
    }

    // Track smoothed player velocity for predictive lead aiming & one-way run detection
    if (this.prevPlayerX !== null && this.prevPlayerY !== null) {
      const rawVx = (playerCenterX - this.prevPlayerX) / dtSec;
      const rawVy = (playerCenterY - this.prevPlayerY) / dtSec;
      const clampedVx = Math.max(-280, Math.min(280, rawVx));
      const clampedVy = Math.max(-320, Math.min(320, rawVy));
      this.playerVxEst = this.playerVxEst * 0.68 + clampedVx * 0.32;
      this.playerVyEst = this.playerVyEst * 0.68 + clampedVy * 0.32;
    }
    this.prevPlayerX = playerCenterX;
    this.prevPlayerY = playerCenterY;

    const runTrack = updateOneWayRunTracker(
      this.oneWayRunDir,
      this.oneWayRunMs,
      playerAlive ? this.playerVxEst : 0,
      dtMs
    );
    this.oneWayRunDir = runTrack.runDir;
    this.oneWayRunMs = runTrack.runDurationMs;

    // Status effects (DoT ticks, Slow, Stun)
    const steppedStatuses = this.statusManager.update(dtMs);
    if (steppedStatuses.expired.length > 0) {
      stateDirty = true;
    }
    if (steppedStatuses.ticks.length > 0) {
      let dotTotal = 0;
      let hasFireTick = false;
      for (const tick of steppedStatuses.ticks) {
        dotTotal += Math.max(1, Math.round(tick.power));
        if (tick.isFireElemental) {
          hasFireTick = true;
        }
      }
      if (dotTotal > 0) {
        this.applyRawDamage(dotTotal, false, hasFireTick ? 'fire' : 'earth', true);
        stateDirty = true;
        if (!this.active) {
          return true;
        }
      }
    }

    const bossCenterX = this.body.x + this.body.width / 2;
    const bossCenterY = this.body.y + this.body.height / 2;
    const dx = playerCenterX - bossCenterX;
    const absDx = Math.abs(dx);
    if (absDx > 6) {
      this.facing = dx >= 0 ? 1 : -1;
    }

    const stunned = this.statusManager.isImmobilized();
    const enrage = getBossEnrageMultipliers(
      this.hp,
      this.maxHp,
      this.currentPhase.cooldownMultiplier,
      this.currentPhase.speedMultiplier
    );
    const speedMult = enrage.speedMultiplier * this.statusManager.getMoveSpeedMultiplier();
    const mode = this.currentPhase.movementModeOverride ?? this.bossData.movementMode ?? 'ground';
    const isAerial = mode === 'flying' || mode === 'glide_dive';
    const isHighTierBoss = this.bossData.tier !== 'starter';
    const currentDistToPlayer = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);

    // v4.7.0 Fantastic Boss 6-Archetype State Machine, Articulated Segments & Contact Damage
    if (this.fantasticProfile && this.archetypeAiState) {
      const profile = this.fantasticProfile;
      const ai = this.archetypeAiState;
      const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 0;
      const surfaceY = this.findGroundSurfaceY(world, bossCenterX, playerCenterY);
      const isEnraged =
        (this.currentPhase?.phaseNumber ?? 1) >= 2 ||
        hpRatio <= profile.phase2ThresholdRatio ||
        ai.phase2Triggered;

      if (!stunned && playerAlive) {
        const step = stepBossArchetypeAi({
          state: ai,
          profile,
          x: bossCenterX,
          y: bossCenterY,
          playerX: playerCenterX,
          playerY: playerCenterY,
          hpRatio,
          isGrounded: this.body.grounded,
          surfaceY,
          dtMs,
          segments: this.segments,
        });

        this.facing = step.facing;
        this.body.vx = step.vx * this.statusManager.getMoveSpeedMultiplier();
        this.body.vy = step.vy;

        if (profile.ignoreSolidCollision || ai.dashActive) {
          const clampedX = Math.max(
            TILE_SIZE * 2,
            Math.min((world.width - 3) * TILE_SIZE, step.nextX - this.body.width / 2)
          );
          const clampedY = Math.max(
            TILE_SIZE * 2,
            Math.min((world.height - 3) * TILE_SIZE, step.nextY - this.body.height / 2)
          );
          this.body.x = clampedX;
          this.body.y = clampedY;
          this.body.grounded = false;
        } else {
          const col = moveBodyWithTileCollision(world, this.body, dtSec);
          this.lastHitWall = col.hitWall;
          // Auto-hop over 1-2 tile ledges when grounded boss hits a wall
          if (col.hitWall && this.body.grounded) {
            this.body.vy = -340;
            this.body.grounded = false;
          }
        }

        const newCx = this.body.x + this.body.width / 2;
        const newCy = this.body.y + this.body.height / 2;
        stepSegmentChain(
          this.segments,
          newCx,
          newCy,
          step.headingRad,
          profile.followDistancePx,
          dtMs
        );

        for (const ev of step.events) {
          this.executeFantasticArchetypeEvent(ev, world, playerCenterX, playerCenterY, playerAlive);
          stateDirty = true;
          // CRITICAL GHOST-BOSS GUARD: event hit may have killed player & despawned boss synchronously!
          if (!this.active || !this.lifecycleRegistry.canRenderFrame(currentBossId, spawnGen)) {
            this.cleanupBossVisuals();
            return true;
          }
        }
      } else {
        const curCx = this.body.x + this.body.width / 2;
        const curCy = this.body.y + this.body.height / 2;
        stepSegmentChain(
          this.segments,
          curCx,
          curCy,
          ai.headingRad,
          profile.followDistancePx,
          dtMs
        );
      }

      // Step Phase 2 Arena Effects & Live Pixel Boss Hazards
      this.updateArenaEffects(dtMs, world, playerCenterX, playerCenterY, playerAlive);
      if (!this.active || !this.lifecycleRegistry.canRenderFrame(currentBossId, spawnGen)) {
        this.cleanupBossVisuals();
        return true;
      }
      this.updateToxicSporeZones(dtMs, playerCenterX, playerCenterY, playerAlive);
      if (!this.active || !this.lifecycleRegistry.canRenderFrame(currentBossId, spawnGen)) {
        this.cleanupBossVisuals();
        return true;
      }

      // Terraria-style instant contact damage across ALL segments (Head 1.35x, Body 1.0x, Tail 0.8x)
      if (playerAlive && !stunned) {
        const contact = resolveBossContactCollision({
          segments: this.segments,
          playerX: playerCenterX,
          playerY: playerCenterY,
          playerRadiusPx: 11,
          baseContactDamage: Math.max(profile.contactDamageBase, Math.round(this.scaledPhysicalDamage)),
          phaseEnraged: isEnraged,
          playerIframeMs,
        });
        if (contact.hit && this.bossData) {
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: profile.fantasticName,
            attackId: 'contact',
            damage: contact.damage,
            damageType: 'physical',
            unblockable: false,
            knockbackX: contact.knockbackX,
            knockbackY: contact.knockbackY,
          });
        }
      }

      // CRITICAL GHOST-BOSS GUARD: NEVER render after synchronous despawn triggered by player death!
      if (
        !this.active ||
        !this.bossData ||
        !this.fantasticProfile ||
        !this.lifecycleRegistry.canRenderFrame(currentBossId, spawnGen)
      ) {
        this.cleanupBossVisuals();
        return true;
      }

      // Sanitize physics coordinates against NaN before rig render
      if (!Number.isFinite(this.body.x) || !Number.isFinite(this.body.y)) {
        this.body.x = Number.isFinite(playerCenterX) ? playerCenterX - this.body.width / 2 : 0;
        this.body.y = Number.isFinite(playerCenterY) ? playerCenterY - 96 : 0;
        this.body.vx = 0;
        this.body.vy = 0;
      }

      const finalCx = this.body.x + this.body.width / 2;
      const finalCy = this.body.y + this.body.height / 2;

      // Crisp 1:1 pixel flame trail during Phoenix swoop dive
      if (
        profile.archetype === 'phoenix' &&
        ai.swoopActive &&
        Math.floor(this.animTimeMs / 48) !== Math.floor((this.animTimeMs - dtMs) / 48)
      ) {
        this.bossVfxFactory.spawnPixelSparks(finalCx, finalCy, 4, 0xf97316, 75);
        this.bossVfxFactory.spawnPixelSparks(finalCx, finalCy, 2, 0xfef08a, 55);
      }

      this.sprite.setVisible(false);
      try {
        this.fantasticRenderer.render({
          profile,
          aiState: ai,
          segments: this.segments,
          x: finalCx,
          y: finalCy,
          bodyHeight: this.body.height,
          isEnraged,
          isHurtFlashing: this.hurtFlashMs > 0 || this.customSheetHurtFlashMs > 0,
          visible: true,
          playerX: playerCenterX,
          hpRatio,
          attackPoseActive: this.attackPoseMs > 0,
          dtMs,
        });
      } catch (err: unknown) {
        console.error(`[BossEntity] Safe frame render guard for "${currentBossId}":`, err);
      }

      const activeHazards =
        this.lavaPools.length +
        this.toxicSporeZones.length +
        this.roamingTornadoes.length +
        this.obeliskLaserHazards.length +
        this.sandstormVortices.length +
        this.abyssBlackHoles.length +
        this.abyssSpinningLasers.length;
      this.lifecycleRegistry.syncRuntimeCounts({
        segments: this.segments.length,
        hazards: activeHazards,
        projectiles: 0,
      });

      this.syncSpritePosition();
      this.renderTelegraphsAndEffects();
      return stateDirty;
    }

    // Legacy fallback (unreachable when fantasticProfile is active)
    this.syncSpritePosition();
    this.updateVisualTints();
    this.renderTelegraphsAndEffects();
    return stateDirty;
  }

  public spawnCustomImpactVfx(
    x: number,
    y: number,
    _frameIndex: number,
    displayPx: number
  ): void {
    this.bossVfxFactory.spawnPixelExplosionRing(
      x,
      y,
      Math.max(32, Math.round(displayPx * 0.55)),
      0x38bdf8,
      0xfef08a,
      280
    );
  }

  private executeFantasticArchetypeEvent(
    ev: BossArchetypeActionEvent,
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number,
    playerAlive: boolean
  ): void {
    if (!this.bossData || !this.fantasticProfile) return;
    const bossDisplayName = this.fantasticProfile.fantasticName;
    const baseDmg = Math.max(this.scaledElementalDamage, this.fantasticProfile.contactDamageBase);

    switch (ev.type) {
      case 'camera_shake':
        this.scene.cameras?.main?.shake(ev.durationMs, ev.intensity);
        break;
      case 'slam_shockwave':
        soundEngine.playSfx('event_horn');
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.x,
          ev.y - 4,
          Math.min(115, ev.radiusPx),
          0x0ea5e9,
          0xe0f2fe,
          340
        );
        this.bossVfxFactory.spawnCrystalPillar(
          ev.x - 42,
          ev.y,
          38,
          0x0ea5e9,
          0xe0f2fe,
          0x0a2540,
          340,
          14
        );
        this.bossVfxFactory.spawnCrystalPillar(
          ev.x + 42,
          ev.y,
          38,
          0x0ea5e9,
          0xe0f2fe,
          0x0a2540,
          340,
          14
        );
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y - 8, 16, 0x7dd3fc, 125);
        if (playerAlive && Math.hypot(playerCenterX - ev.x, playerCenterY - ev.y) <= ev.radiusPx) {
          const dir = playerCenterX >= ev.x ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: bossDisplayName,
            attackId: 'earth_slam',
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'water',
            unblockable: false,
            knockbackX: dir * 280,
            knockbackY: -240,
          });
        }
        break;
      case 'spawn_slimes':
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y - 6, 10, 0x5eead4, 95);
        if (this.callbacks.canSummonMinions()) {
          const baseTx = Math.floor(ev.x / TILE_SIZE);
          const baseTy = Math.floor(ev.y / TILE_SIZE);
          const positions: Array<{ readonly tileX: number; readonly tileY: number }> = [];
          for (let i = 0; i < ev.count; i += 1) {
            const offset = i === 0 ? -3 : 3;
            positions.push({
              tileX: Math.max(3, Math.min(world.width - 4, baseTx + offset)),
              tileY: Math.max(3, Math.min(world.height - 4, baseTy - 1)),
            });
          }
          this.callbacks.onSummonMinions(positions, ev.count);
        }
        break;
      case 'root_spikes':
        soundEngine.playSfx('event_horn');
        for (const m of ev.markers) {
          this.bossVfxFactory.spawnCrystalPillar(
            m.x,
            m.y,
            56,
            0x6b3a18,
            0xa3e635,
            0x241207,
            460,
            Math.max(12, Math.round(m.widthPx * 0.65))
          );
          this.bossVfxFactory.spawnPixelSparks(m.x, m.y - 16, 7, 0x84cc16, 95);
          if (
            playerAlive &&
            Math.abs(playerCenterX - m.x) <= m.widthPx * 0.65 &&
            Math.abs(playerCenterY - m.y) <= 58
          ) {
            const dir = playerCenterX >= m.x ? 1 : -1;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: bossDisplayName,
              attackId: 'root_strike',
              damage: Math.round(baseDmg * ev.damageMultiplier),
              damageType: 'earth',
              unblockable: false,
              knockbackX: dir * 210,
              knockbackY: -250,
            });
          }
        }
        break;
      case 'rock_volley': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const spread = 0.24;
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * spread;
          const speed = 265 + Math.abs(offset) * 55;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'boulder',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * speed,
            vy: Math.sin(baseAngle + offset) * speed - 95,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'earth',
            isCrit: false,
            label: 'Kaya Tohumu',
            sourceName: bossDisplayName,
            ttlSec: 2.6,
            knockbackStrength: 24,
          });
        }
        break;
      }
      case 'toxic_spore_zone':
        this.toxicSporeZones.push({
          x: ev.x,
          y: ev.y,
          radiusPx: ev.radiusPx,
          remainingMs: ev.durationMs,
          tickTimerMs: 250,
          damagePerTick: ev.damagePerTick,
        });
        if (this.toxicSporeZones.length > 4) {
          this.toxicSporeZones.shift();
        }
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.x,
          ev.y,
          Math.min(88, ev.radiusPx),
          0xa855f7,
          0x84cc16,
          340
        );
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y - 6, 10, 0xa3e635, 90);
        break;
      case 'claw_shockwave': {
        const angle = Math.atan2(ev.dirY, ev.dirX);
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX + ev.dirX * 22,
          ev.originY + ev.dirY * 14,
          angle,
          36,
          0x22d3ee,
          0xfef08a,
          240
        );
        this.bossVfxFactory.spawnPixelLightningArc(
          ev.originX,
          ev.originY,
          ev.originX + ev.dirX * 115,
          ev.originY + ev.dirY * 70,
          0x38bdf8,
          0xffffff,
          210
        );
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'storm_bolt',
          x: ev.originX + ev.dirX * 18,
          y: ev.originY + ev.dirY * 18,
          vx: ev.dirX * 420,
          vy: ev.dirY * 420,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'lightning',
          isCrit: false,
          label: 'Pençe Şok Dalgası',
          sourceName: bossDisplayName,
          ttlSec: 1.5,
          knockbackStrength: 28,
        });
        break;
      }
      case 'breach_debris':
        this.bossVfxFactory.spawnPixelExplosionRing(ev.x, ev.y - 4, 68, 0xd97706, 0xfef08a, 300);
        this.bossVfxFactory.spawnCrystalPillar(
          ev.x - 18,
          ev.y,
          44,
          0x784621,
          0xefd0a8,
          0x221409,
          360,
          13
        );
        this.bossVfxFactory.spawnCrystalPillar(
          ev.x + 18,
          ev.y,
          44,
          0x784621,
          0xefd0a8,
          0x221409,
          360,
          13
        );
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y - 8, 16, 0xcf945d, 130);
        for (let i = 0; i < ev.count; i += 1) {
          const angle = -Math.PI * 0.85 + (i / Math.max(1, ev.count - 1)) * Math.PI * 0.7;
          const speed = 220 + (i % 2) * 55;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'stone_bolt',
            x: ev.x,
            y: ev.y - 8,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 75,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'earth',
            isCrit: false,
            label: 'Kaya Şarapneli',
            sourceName: bossDisplayName,
            ttlSec: 2.1,
            knockbackStrength: 20,
            customVfxFrame: 9,
            customDisplayPx: 52,
            customGravityPx: 340,
            customSpinRadPerSec: 9,
          });
        }
        break;
      case 'segment_projectiles':
        for (const orig of ev.origins) {
          const ang = Math.atan2(ev.targetY - orig.y, ev.targetX - orig.x);
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'magma_bolt',
            x: orig.x,
            y: orig.y,
            vx: Math.cos(ang) * 280,
            vy: Math.sin(ang) * 280,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'earth',
            isCrit: false,
            label: 'Zırh Çekirdeği',
            sourceName: bossDisplayName,
            ttlSec: 2.2,
            knockbackStrength: 18,
            customVfxFrame: 9,
            customDisplayPx: 50,
            customSpinRadPerSec: 8,
          });
        }
        break;
      case 'phoenix_dive_trail':
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'fireball',
          x: ev.x,
          y: ev.y,
          vx: ev.vx,
          vy: ev.vy + 22,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'fire',
          isCrit: false,
          label: 'Alev İzi',
          sourceName: bossDisplayName,
          ttlSec: 0.65,
          aoeRadiusPx: 0,
          statusEffectId: 'burning',
          statusDurationMs: 2000,
          statusPower: 5,
          knockbackStrength: 12,
        });
        break;
      case 'phoenix_flame_sweep': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'wind_blade',
          x: ev.originX + Math.cos(baseAngle) * 24,
          y: ev.originY + Math.sin(baseAngle) * 24,
          vx: Math.cos(baseAngle) * 355,
          vy: Math.sin(baseAngle) * 355,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'fire',
          isCrit: false,
          label: 'Alev Hilali',
          sourceName: bossDisplayName,
          ttlSec: 1.85,
          aoeRadiusPx: 0,
          statusEffectId: 'burning',
          statusDurationMs: 2600,
          statusPower: 7,
          knockbackStrength: 24,
        });
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'fireball',
          x: ev.originX,
          y: ev.originY,
          vx: Math.cos(baseAngle) * 285,
          vy: Math.sin(baseAngle) * 285,
          damage: Math.round(baseDmg * ev.damageMultiplier * 0.9),
          damageType: 'fire',
          isCrit: false,
          label: 'Anka Ateş Topu',
          sourceName: bossDisplayName,
          ttlSec: 2.0,
          aoeRadiusPx: 0,
          statusEffectId: 'burning',
          statusDurationMs: 2600,
          statusPower: 7,
          knockbackStrength: 20,
        });
        break;
      }
      case 'feather_fan': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const step = 0.22;
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX,
          ev.originY,
          baseAngle,
          38,
          0xf97316,
          0xfef08a,
          240
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 10, 0xfacc15, 110);
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * step;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'fireball',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * 320,
            vy: Math.sin(baseAngle + offset) * 320,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'fire',
            isCrit: false,
            label: 'Ateş Tüyü',
            sourceName: bossDisplayName,
            ttlSec: 2.0,
            aoeRadiusPx: 0,
            statusEffectId: 'burning',
            statusDurationMs: 2500,
            statusPower: 6,
            knockbackStrength: 18,
          });
        }
        break;
      }
      case 'phoenix_rebirth_burst':
        soundEngine.playSfx('event_horn');
        this.spawnFloatingText('🔥 KÜLLERİNDEN DOĞUŞ!', '#fef08a');
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.x,
          ev.y,
          Math.min(130, ev.radiusPx),
          0xf97316,
          0xfef08a,
          440
        );
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.x,
          ev.y,
          Math.max(40, Math.round(ev.radiusPx * 0.55)),
          0xef4444,
          0xffffff,
          320
        );
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y, 18, 0xfef08a, 140);
        if (playerAlive && Math.hypot(playerCenterX - ev.x, playerCenterY - ev.y) <= ev.radiusPx) {
          const dir = playerCenterX >= ev.x ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: bossDisplayName,
            attackId: 'flame_wave',
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'fire',
            unblockable: true,
            knockbackX: dir * 320,
            knockbackY: -260,
            statusEffectId: 'burning',
            statusDurationMs: 3500,
            statusPower: 8,
          });
        }
        break;
      case 'dragon_breath': {
        const ang = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const elementSpec =
          ev.element === 'fire'
            ? {
                kind: 'fireball' as const,
                damageType: 'fire' as const,
                label: 'Ateş Ejderha Nefesi',
                statusEffectId: 'burning' as const,
                statusDurationMs: 2400,
                statusPower: 7,
                vfxColor: 0xf97316,
                vfxCore: 0xfef08a,
              }
            : ev.element === 'water'
              ? {
                  kind: 'water_bolt' as const,
                  damageType: 'water' as const,
                  label: 'Su Ejderha Nefesi',
                  statusEffectId: 'chilled' as const,
                  statusDurationMs: 2400,
                  statusPower: 18,
                  vfxColor: 0x0ea5e9,
                  vfxCore: 0xe0f2fe,
                }
              : ev.element === 'earth'
                ? {
                    kind: 'stone_bolt' as const,
                    damageType: 'earth' as const,
                    label: 'Toprak Ejderha Nefesi',
                    statusEffectId: 'slow' as const,
                    statusDurationMs: 2100,
                    statusPower: 20,
                    vfxColor: 0x65a30d,
                    vfxCore: 0xecfccb,
                  }
                : {
                    kind: 'storm_bolt' as const,
                    damageType: 'lightning' as const,
                    label: 'Yıldırım Ejderha Nefesi',
                    statusEffectId: 'shocked' as const,
                    statusDurationMs: 2200,
                    statusPower: 16,
                    vfxColor: 0x38bdf8,
                    vfxCore: 0xfef08a,
                  };
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX + Math.cos(ang) * 14,
          ev.originY + Math.sin(ang) * 14,
          ang,
          30,
          elementSpec.vfxColor,
          elementSpec.vfxCore,
          190
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 7, elementSpec.vfxColor, 115);
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: elementSpec.kind,
          x: ev.originX,
          y: ev.originY,
          vx: Math.cos(ang) * 355,
          vy: Math.sin(ang) * 355,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: elementSpec.damageType,
          isCrit: false,
          label: elementSpec.label,
          sourceName: bossDisplayName,
          ttlSec: 1.9,
          statusEffectId: elementSpec.statusEffectId,
          statusDurationMs: elementSpec.statusDurationMs,
          statusPower: elementSpec.statusPower,
          knockbackStrength: 22,
        });
        break;
      }
      case 'acorn_bombs': {
        soundEngine.playSfx('event_horn');
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.originX,
          ev.originY,
          Math.max(36, Math.round(ev.blastRadiusPx * 0.72)),
          0x65a30d,
          0xfef08a,
          280
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 12, 0xa3e635, 110);
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const spread = 0.24;
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * spread;
          const speed = 295 + Math.abs(offset) * 35;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'boulder',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * speed,
            vy: Math.sin(baseAngle + offset) * speed - 30,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'earth',
            isCrit: false,
            label: 'Kök Dikeni Mermisi',
            sourceName: bossDisplayName,
            ttlSec: 2.3,
            statusEffectId: 'poisoned',
            statusDurationMs: 2000,
            statusPower: 5,
            knockbackStrength: 24,
          });
        }
        break;
      }
      case 'griffin_lightning_spear': {
        soundEngine.playSfx('event_horn');
        const ang = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const speed = 470;
        this.bossVfxFactory.spawnPixelLightningArc(
          ev.originX,
          ev.originY,
          ev.originX + Math.cos(ang) * 90,
          ev.originY + Math.sin(ang) * 90,
          0x38bdf8,
          0xf0f9ff,
          240
        );
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'storm_bolt',
          x: ev.originX,
          y: ev.originY,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'lightning',
          isCrit: false,
          label: 'Şimşek Mızrağı',
          sourceName: bossDisplayName,
          ttlSec: 1.85,
          statusEffectId: 'shocked',
          statusDurationMs: 2200,
          statusPower: 14,
          knockbackStrength: 26,
          onImpactCustomFrame: 1,
          onImpactDisplayPx: 88,
        });
        break;
      }
      case 'griffin_claw_slash': {
        const ang = Math.atan2(ev.dirY, ev.dirX);
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX,
          ev.originY,
          ang,
          44,
          0x38bdf8,
          0xf0f9ff,
          250
        );
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'wind_blade',
          x: ev.originX,
          y: ev.originY,
          vx: ev.dirX * 360,
          vy: ev.dirY * 360,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'lightning',
          isCrit: false,
          label: 'Yıldırım Pençesi',
          sourceName: bossDisplayName,
          ttlSec: 0.72,
          statusEffectId: 'shocked',
          statusDurationMs: 1800,
          statusPower: 10,
          knockbackStrength: 26,
        });
        break;
      }
      case 'roaming_tornado': {
        soundEngine.playSfx('event_horn');
        this.roamingTornadoes.push({
          x: ev.originX,
          y: ev.originY,
          vx: (ev.dirX >= 0 ? 1 : -1) * 105,
          pullRadiusPx: ev.pullRadiusPx,
          remainingMs: ev.durationMs,
          tickTimerMs: 180,
          damage: Math.round(baseDmg * ev.damageMultiplier),
        });
        if (this.roamingTornadoes.length > 3) {
          this.roamingTornadoes.shift();
        }
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.originX,
          ev.originY,
          Math.round(ev.pullRadiusPx * 0.6),
          0x38bdf8,
          0xf8fafc,
          300
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 10, 0xe0f2fe, 105);
        break;
      }
      case 'wind_blades': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const step = 0.22;
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX + Math.cos(baseAngle) * 16,
          ev.originY + Math.sin(baseAngle) * 16,
          baseAngle,
          42,
          0x38bdf8,
          0xf8fafc,
          240
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 8, 0xe0f2fe, 105);
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * step;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'wind_blade',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * 375,
            vy: Math.sin(baseAngle + offset) * 375,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'air',
            isCrit: false,
            label: 'Fırtına Tüyü',
            sourceName: bossDisplayName,
            ttlSec: 1.9,
            knockbackStrength: 22,
          });
        }
        break;
      }
      case 'lava_fissure_wave': {
        soundEngine.playSfx('event_horn');
        for (const m of ev.markers) {
          this.bossVfxFactory.spawnCrystalPillar(
            m.x,
            m.y,
            58,
            0xef4444,
            0xfef08a,
            0x2c0e08,
            460,
            Math.max(14, Math.round(m.widthPx * 0.72))
          );
          this.bossVfxFactory.spawnPixelExplosionRing(m.x, m.y - 8, 36, 0xf97316, 0xfef08a, 300);
          this.bossVfxFactory.spawnPixelSparks(m.x, m.y - 16, 8, 0xfef08a, 115);
          if (
            playerAlive &&
            Math.abs(playerCenterX - m.x) <= m.widthPx * 0.72 &&
            Math.abs(playerCenterY - m.y) <= 68
          ) {
            const dir = playerCenterX >= m.x ? 1 : -1;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: bossDisplayName,
              attackId: 'flame_wave',
              damage: Math.round(baseDmg * ev.damageMultiplier),
              damageType: 'fire',
              unblockable: false,
              knockbackX: dir * 235,
              knockbackY: -255,
              statusEffectId: 'burning',
              statusDurationMs: 2800,
              statusPower: 7,
            });
          }
        }
        break;
      }
      case 'ash_sword_dash': {
        soundEngine.playSfx('event_horn');
        const dir = ev.dirX >= 0 ? 1 : -1;
        this.bossVfxFactory.spawnCrescentSlash(
          ev.originX + dir * 24,
          ev.originY,
          dir > 0 ? 0 : Math.PI,
          44,
          0xf97316,
          0xfef08a,
          260
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 10, 0xfef08a, 110);
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'fireball',
          x: ev.originX + dir * 22,
          y: ev.originY,
          vx: dir * 430,
          vy: 0,
          damage: Math.round(baseDmg * ev.damageMultiplier),
          damageType: 'fire',
          isCrit: false,
          label: 'Kor Kılıç Dalgası',
          sourceName: bossDisplayName,
          ttlSec: 1.5,
          statusEffectId: 'burning',
          statusDurationMs: 2500,
          statusPower: 8,
          knockbackStrength: 28,
        });
        break;
      }
      case 'tentacle_whip': {
        soundEngine.playSfx('event_horn');
        const dx = ev.targetX - ev.originX;
        const dy = ev.targetY - ev.originY;
        const rawDist = Math.max(1, Math.hypot(dx, dy));
        const clampedDist = Math.min(ev.reachPx, rawDist);
        const tipX = ev.originX + (dx / rawDist) * clampedDist;
        const tipY = ev.originY + (dy / rawDist) * clampedDist;
        this.bossVfxFactory.spawnPixelExplosionRing(tipX, tipY, 38, 0x22d3ee, 0xfef08a, 260);
        this.bossVfxFactory.spawnPixelSparks(tipX, tipY, 10, 0x67e8f9, 110);
        if (playerAlive) {
          const segDx = tipX - ev.originX;
          const segDy = tipY - ev.originY;
          const segLenSq = Math.max(1, segDx * segDx + segDy * segDy);
          const proj = Math.max(
            0,
            Math.min(
              1,
              ((playerCenterX - ev.originX) * segDx + (playerCenterY - ev.originY) * segDy) /
                segLenSq
            )
          );
          const closestX = ev.originX + segDx * proj;
          const closestY = ev.originY + segDy * proj;
          if (Math.hypot(playerCenterX - closestX, playerCenterY - closestY) <= 28) {
            const dir = playerCenterX >= ev.originX ? 1 : -1;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: bossDisplayName,
              attackId: 'arena_hazard',
              damage: Math.round(baseDmg * ev.damageMultiplier),
              damageType: 'water',
              unblockable: false,
              knockbackX: dir * 290,
              knockbackY: -200,
              statusEffectId: 'wet',
              statusDurationMs: 2500,
              statusPower: 12,
            });
          }
        }
        break;
      }
      case 'ink_pressure_wave': {
        soundEngine.playSfx('event_horn');
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.originX,
          ev.originY,
          Math.min(125, ev.radiusPx),
          0x312e81,
          0x22d3ee,
          380
        );
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.originX,
          ev.originY,
          Math.max(36, Math.round(ev.radiusPx * 0.5)),
          0x1e1b4b,
          0x818cf8,
          300
        );
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 16, 0x4338ca, 120);
        const count = Math.max(4, ev.projectileCount);
        for (let i = 0; i < count; i += 1) {
          const angle = (i / count) * Math.PI * 2;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'water_bolt',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(angle) * 285,
            vy: Math.sin(angle) * 285,
            damage: Math.round(baseDmg * ev.damageMultiplier * 0.85),
            damageType: 'water',
            isCrit: false,
            label: 'Abisal Mürekkep',
            sourceName: bossDisplayName,
            ttlSec: 2.0,
            statusEffectId: 'slow',
            statusDurationMs: 2200,
            statusPower: 22,
            knockbackStrength: 20,
          });
        }
        if (
          playerAlive &&
          Math.hypot(playerCenterX - ev.originX, playerCenterY - ev.originY) <= ev.radiusPx
        ) {
          const dir = playerCenterX >= ev.originX ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: bossDisplayName,
            attackId: 'arena_hazard',
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'water',
            unblockable: false,
            knockbackX: dir * 310,
            knockbackY: -220,
            statusEffectId: 'slow',
            statusDurationMs: 2600,
            statusPower: 25,
          });
        }
        break;
      }
      case 'lightning_pillars':
        soundEngine.playSfx('thunder_crack');
        for (const m of ev.markers) {
          this.bossVfxFactory.spawnPixelLightningArc(
            m.x + (Math.random() - 0.5) * 24,
            m.y - 260,
            m.x,
            m.y,
            0x38bdf8,
            0xfef08a,
            340
          );
          this.bossVfxFactory.spawnPixelExplosionRing(m.x, m.y - 8, 42, 0xfacc15, 0xffffff, 280);
          if (
            playerAlive &&
            Math.abs(playerCenterX - m.x) <= m.widthPx * 0.7 &&
            playerCenterY <= m.y + 24 &&
            playerCenterY >= m.y - 320
          ) {
            const dir = playerCenterX >= m.x ? 1 : -1;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: bossDisplayName,
              attackId: 'sky_lightning_pillars',
              damage: Math.round(baseDmg * ev.damageMultiplier),
              damageType: 'lightning',
              unblockable: false,
              knockbackX: dir * 240,
              knockbackY: -220,
              statusEffectId: 'shocked',
              statusDurationMs: 2400,
              statusPower: 18,
            });
          }
        }
        break;
      // === v4.7.4 PACK-2 BOSSES (9-15) SIGNATURE ATTACKS ===
      case 'golem_fist_slam': {
        soundEngine.playSfx('event_horn');
        this.bossVfxFactory.spawnPixelExplosionRing(
          ev.originX,
          ev.surfaceY - 4,
          Math.min(110, ev.radiusPx),
          0xf97316,
          0xfef08a,
          360
        );
        if (ev.markers.length > 0) {
          for (const m of ev.markers) {
            this.bossVfxFactory.spawnCrystalPillar(
              m.x,
              m.y,
              48,
              0xea580c,
              0xfef08a,
              0x3b1008,
              460,
              Math.max(12, Math.round(m.widthPx * 0.7))
            );
          }
        } else {
          this.bossVfxFactory.spawnCrystalPillar(ev.originX - 44, ev.surfaceY, 46, 0xea580c, 0xfef08a, 0x3b1008, 460, 16);
          this.bossVfxFactory.spawnCrystalPillar(ev.originX + 44, ev.surfaceY, 46, 0xea580c, 0xfef08a, 0x3b1008, 460, 16);
        }
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.surfaceY - 10, 14, 0xf97316, 115);
        if (playerAlive && Math.hypot(playerCenterX - ev.originX, playerCenterY - ev.surfaceY) <= ev.radiusPx) {
          const dir = playerCenterX >= ev.originX ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: bossDisplayName,
            attackId: 'earth_slam',
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'fire',
            unblockable: false,
            knockbackX: dir * 290,
            knockbackY: -250,
            statusEffectId: 'burning',
            statusDurationMs: 2600,
            statusPower: 7,
          });
        }
        break;
      }
      case 'golem_crystal_barrage': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const step = 0.24;
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY - 12, 10, 0xfacc15, 105);
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * step;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'magma_bolt',
            x: ev.originX + Math.cos(baseAngle + offset) * 24,
            y: ev.originY - 12 + Math.sin(baseAngle + offset) * 16,
            vx: Math.cos(baseAngle + offset) * 340,
            vy: Math.sin(baseAngle + offset) * 340,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'fire',
            isCrit: false,
            label: 'Magma Kristali',
            sourceName: bossDisplayName,
            ttlSec: 2.1,
            statusEffectId: 'burning',
            statusDurationMs: 2200,
            statusPower: 6,
            knockbackStrength: 24,
          });
        }
        break;
      }
      case 'ice_crystal_cage': {
        soundEngine.playSfx('event_horn');
        for (const m of ev.markers) {
          this.bossVfxFactory.spawnCrystalPillar(
            m.x,
            m.y,
            62,
            0x38bdf8,
            0xf0f9ff,
            0x0c2848,
            560,
            Math.max(14, Math.round(m.widthPx * 0.72))
          );
          this.bossVfxFactory.spawnPixelSparks(m.x, m.y - 24, 8, 0x7dd3fc, 95);
          if (
            playerAlive &&
            Math.abs(playerCenterX - m.x) <= m.widthPx * 0.72 &&
            Math.abs(playerCenterY - m.y) <= 68
          ) {
            const dir = playerCenterX >= m.x ? 1 : -1;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: bossDisplayName,
              attackId: 'arena_hazard',
              damage: Math.round(baseDmg * ev.damageMultiplier),
              damageType: 'frost',
              unblockable: false,
              knockbackX: dir * 210,
              knockbackY: -210,
              statusEffectId: 'chilled',
              statusDurationMs: 2800,
              statusPower: 24,
            });
          }
        }
        break;
      }
      case 'frost_lance_volley': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const step = 0.2;
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 9, 0x38bdf8, 95);
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * step;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'ice_shard',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * 375,
            vy: Math.sin(baseAngle + offset) * 375,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'frost',
            isCrit: false,
            label: 'Buzul Mızrağı',
            sourceName: bossDisplayName,
            ttlSec: 2.0,
            statusEffectId: 'chilled',
            statusDurationMs: 2400,
            statusPower: 20,
            knockbackStrength: 20,
          });
        }
        break;
      }
      case 'titan_chain_lightning': {
        soundEngine.playSfx('thunder_crack');
        this.bossVfxFactory.spawnPixelExplosionRing(ev.originX, ev.originY, 48, 0xfacc15, 0x38bdf8, 300);
        let prevX = ev.originX;
        let prevY = ev.originY;
        const hops = Math.max(2, ev.jumpCount);
        for (let h = 1; h <= hops; h += 1) {
          const frac = h / hops;
          const nextX = ev.originX + (ev.targetX - ev.originX) * frac + (h < hops ? (h % 2 === 0 ? 18 : -18) : 0);
          const nextY = ev.originY + (ev.targetY - ev.originY) * frac + (h < hops ? -22 : 0);
          this.bossVfxFactory.spawnPixelLightningArc(prevX, prevY, nextX, nextY, 0x38bdf8, 0xfef08a, 340);
          prevX = nextX;
          prevY = nextY;
        }
        if (playerAlive && Math.hypot(playerCenterX - ev.targetX, playerCenterY - ev.targetY) <= 78) {
          const dir = playerCenterX >= ev.originX ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: bossDisplayName,
            attackId: 'sky_lightning_pillars',
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'lightning',
            unblockable: false,
            knockbackX: dir * 255,
            knockbackY: -225,
            statusEffectId: 'shocked',
            statusDurationMs: 2600,
            statusPower: 18,
          });
        }
        break;
      }
      case 'void_eye_maw_transform': {
        soundEngine.playSfx('event_horn');
        this.spawnFloatingText('👁️ KOZMİK AĞIZ AÇILDI!', '#f43f5e');
        this.bossVfxFactory.spawnPixelExplosionRing(ev.x, ev.y, 92, 0xc084fc, 0xf43f5e, 440);
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y, 18, 0xf43f5e, 125);
        break;
      }
      case 'void_orb_volley': {
        const baseAngle = Math.atan2(ev.targetY - ev.originY, ev.targetX - ev.originX);
        const step = 0.22;
        for (let i = 0; i < ev.count; i += 1) {
          const offset = (i - (ev.count - 1) / 2) * step;
          this.callbacks.onSpawnProjectile?.({
            owner: 'enemy',
            kind: 'void_bolt',
            x: ev.originX,
            y: ev.originY,
            vx: Math.cos(baseAngle + offset) * 345,
            vy: Math.sin(baseAngle + offset) * 345,
            damage: Math.round(baseDmg * ev.damageMultiplier),
            damageType: 'lightning',
            isCrit: false,
            label: 'Hiçlik Küresi',
            sourceName: bossDisplayName,
            ttlSec: 2.0,
            knockbackStrength: 20,
          });
        }
        break;
      }
      case 'spawn_void_eyes': {
        if (this.callbacks.canSummonMinions()) {
          const baseTx = Math.floor(ev.x / TILE_SIZE);
          const baseTy = Math.floor(ev.y / TILE_SIZE);
          const positions: Array<{ readonly tileX: number; readonly tileY: number }> = [];
          for (let i = 0; i < ev.count; i += 1) {
            const offset = i === 0 ? -4 : 4;
            positions.push({
              tileX: Math.max(3, Math.min(world.width - 4, baseTx + offset)),
              tileY: Math.max(3, Math.min(world.height - 4, baseTy - 2)),
            });
          }
          this.callbacks.onSummonMinions(positions, ev.count);
        }
        this.bossVfxFactory.spawnPixelSparks(ev.x, ev.y, 12, 0xa855f7, 105);
        break;
      }
      case 'pharaoh_obelisk_laser': {
        soundEngine.playSfx('event_horn');
        this.bossVfxFactory.spawnCrystalPillar(ev.leftX, ev.surfaceY, 66, 0xb45309, 0xfef08a, 0x2c0e08, 420, 16);
        this.bossVfxFactory.spawnCrystalPillar(ev.rightX, ev.surfaceY, 66, 0xb45309, 0xfef08a, 0x2c0e08, 420, 16);
        this.obeliskLaserHazards.push({
          x1: ev.leftX,
          x2: ev.rightX,
          groundY: ev.surfaceY,
          remainingMs: ev.durationMs,
          tickTimerMs: 140,
          damage: Math.round(baseDmg * ev.damageMultiplier),
        });
        if (this.obeliskLaserHazards.length > 2) {
          this.obeliskLaserHazards.shift();
        }
        break;
      }
      case 'sandstorm_vortex': {
        soundEngine.playSfx('event_horn');
        this.sandstormVortices.push({
          x: ev.originX,
          y: ev.originY,
          vx: (ev.dirX >= 0 ? 1 : -1) * 100,
          pullRadiusPx: ev.radiusPx,
          remainingMs: ev.durationMs,
          tickTimerMs: 200,
          damage: Math.round(baseDmg * ev.damageMultiplier),
        });
        if (this.sandstormVortices.length > 2) {
          this.sandstormVortices.shift();
        }
        this.bossVfxFactory.spawnPixelSparks(ev.originX, ev.originY, 12, 0xeab308, 100);
        break;
      }
      case 'abyss_black_hole': {
        soundEngine.playSfx('event_horn');
        this.abyssBlackHoles.push({
          x: ev.x,
          y: ev.y,
          pullRadiusPx: ev.pullRadiusPx,
          remainingMs: ev.durationMs,
          tickTimerMs: 220,
          damage: Math.round(baseDmg * ev.damageMultiplier),
        });
        if (this.abyssBlackHoles.length > 2) {
          this.abyssBlackHoles.shift();
        }
        this.bossVfxFactory.spawnPixelExplosionRing(ev.x, ev.y, 76, 0x9333ea, 0xe879f9, 360);
        break;
      }
      case 'abyss_spinning_lasers': {
        soundEngine.playSfx('thunder_crack');
        this.abyssSpinningLasers.push({
          originX: ev.originX,
          originY: ev.originY,
          baseAngleRad: 0,
          angularVelRadPerSec: 1.05,
          beamLengthPx: ev.beamLengthPx,
          beamCount: 4,
          remainingMs: ev.durationMs,
          tickTimerMs: 180,
          damage: Math.round(baseDmg * ev.damageMultiplier),
        });
        if (this.abyssSpinningLasers.length > 1) {
          this.abyssSpinningLasers.shift();
        }
        break;
      }
    }
  }

  private updateToxicSporeZones(
    dtMs: number,
    playerCenterX: number,
    playerCenterY: number,
    playerAlive: boolean
  ): void {
    this.sporeZoneGraphics.clear();
    if (!this.bossData || !this.fantasticProfile) return;

    for (let i = this.toxicSporeZones.length - 1; i >= 0; i -= 1) {
      const zone = this.toxicSporeZones[i];
      zone.remainingMs -= dtMs;
      if (zone.remainingMs <= 0) {
        this.toxicSporeZones.splice(i, 1);
        continue;
      }

      const fade = Math.min(1, zone.remainingMs / 600);
      const zx = Math.round(zone.x);
      const zy = Math.round(zone.y);
      const r = Math.round(zone.radiusPx);
      this.sporeZoneGraphics.fillStyle(0x9333ea, 0.24 * fade);
      this.sporeZoneGraphics.fillRect(zx - r, zy - 14, r * 2, 14);
      this.sporeZoneGraphics.fillStyle(0xa3e635, 0.65 * fade);
      this.sporeZoneGraphics.fillRect(zx - r, zy - 2, r * 2, 2);
      for (let s = -r + 6; s <= r - 6; s += 14) {
        const rise = Math.round(((this.animTimeMs * 0.03 + Math.abs(s) * 3) % 18));
        this.sporeZoneGraphics.fillStyle(0xa3e635, 0.78 * fade);
        this.sporeZoneGraphics.fillRect(zx + s, zy - 8 - rise, 3, 3);
      }

      zone.tickTimerMs -= dtMs;
      if (zone.tickTimerMs <= 0 && playerAlive) {
        zone.tickTimerMs = 650;
        const dist = Math.hypot(playerCenterX - zone.x, playerCenterY - zone.y);
        if (dist <= zone.radiusPx) {
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.fantasticProfile.fantasticName,
            attackId: 'arena_hazard',
            damage: zone.damagePerTick,
            damageType: 'earth',
            unblockable: true,
            knockbackX: 0,
            knockbackY: -65,
            statusEffectId: 'poisoned',
            statusDurationMs: 2400,
            statusPower: 5,
          });
        }
      }
    }

    // Roaming Storm Griffin cyclones
    const dtSec = dtMs / 1000;
    for (let i = this.roamingTornadoes.length - 1; i >= 0; i -= 1) {
      const tornado = this.roamingTornadoes[i];
      tornado.remainingMs -= dtMs;
      if (tornado.remainingMs <= 0) {
        this.roamingTornadoes.splice(i, 1);
        continue;
      }

      tornado.x += tornado.vx * dtSec;
      const fade = Math.min(1, tornado.remainingMs / 500);
      this.bossVfxFactory.drawPixelVortex(
        this.sporeZoneGraphics,
        tornado.x,
        tornado.y,
        tornado.pullRadiusPx * 0.55,
        0x38bdf8,
        0xf8fafc,
        this.animTimeMs,
        fade,
        'wind'
      );

      tornado.tickTimerMs -= dtMs;
      if (tornado.tickTimerMs <= 0 && playerAlive) {
        tornado.tickTimerMs = 360;
        const dx = tornado.x - playerCenterX;
        const dy = tornado.y - 36 - playerCenterY;
        const dist = Math.hypot(dx, dy);
        if (dist <= tornado.pullRadiusPx) {
          const pullDir = dx === 0 ? (tornado.vx >= 0 ? 1 : -1) : dx > 0 ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.fantasticProfile.fantasticName,
            attackId: 'arena_hazard',
            damage: tornado.damage,
            damageType: 'air',
            unblockable: false,
            knockbackX: pullDir * 195,
            knockbackY: -235,
          });
          if (!this.active || !this.bossData || !this.fantasticProfile) return;
        }
      }
    }

    // Ancient Crimson Pharaoh: Twin Stone Obelisks + Scorching Crimson Pixel Laser Beam
    for (let i = this.obeliskLaserHazards.length - 1; i >= 0; i -= 1) {
      const ob = this.obeliskLaserHazards[i];
      ob.remainingMs -= dtMs;
      if (ob.remainingMs <= 0) {
        this.obeliskLaserHazards.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, ob.remainingMs / 450);
      const beamY = ob.groundY - 38;
      // Draw crisp pixel stone obelisks
      for (const ox of [ob.x1, ob.x2]) {
        const ix = Math.round(ox);
        const iy = Math.round(ob.groundY);
        this.sporeZoneGraphics.fillStyle(0x2c0e08, fade);
        this.sporeZoneGraphics.fillRect(ix - 9, iy - 54, 18, 54);
        this.sporeZoneGraphics.fillStyle(0xb45309, fade);
        this.sporeZoneGraphics.fillRect(ix - 7, iy - 52, 14, 50);
        this.sporeZoneGraphics.fillStyle(0xeab308, fade);
        this.sporeZoneGraphics.fillRect(ix - 5, iy - 58, 10, 6);
        this.sporeZoneGraphics.fillStyle(0xef4444, fade);
        this.sporeZoneGraphics.fillRect(ix - 3, iy - 42, 6, 8);
      }
      this.bossVfxFactory.drawPixelLaserBeam(
        this.sporeZoneGraphics,
        ob.x1,
        beamY,
        ob.x2,
        beamY,
        8,
        0xdc2626,
        0xfef08a,
        this.animTimeMs,
        fade
      );

      ob.tickTimerMs -= dtMs;
      if (ob.tickTimerMs <= 0 && playerAlive) {
        ob.tickTimerMs = 340;
        const minX = Math.min(ob.x1, ob.x2);
        const maxX = Math.max(ob.x1, ob.x2);
        if (
          playerCenterX >= minX - 10 &&
          playerCenterX <= maxX + 10 &&
          Math.abs(playerCenterY - beamY) <= 22
        ) {
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.fantasticProfile.fantasticName,
            attackId: 'arena_hazard',
            damage: ob.damage,
            damageType: 'fire',
            unblockable: false,
            knockbackX: (playerCenterX >= (minX + maxX) * 0.5 ? 1 : -1) * 210,
            knockbackY: -180,
            statusEffectId: 'burning',
            statusDurationMs: 2500,
            statusPower: 7,
          });
          if (!this.active || !this.bossData || !this.fantasticProfile) return;
        }
      }
    }

    // Ancient Crimson Pharaoh: Roaming Pixel Sandstorm Vortex
    for (let i = this.sandstormVortices.length - 1; i >= 0; i -= 1) {
      const sv = this.sandstormVortices[i];
      sv.remainingMs -= dtMs;
      if (sv.remainingMs <= 0) {
        this.sandstormVortices.splice(i, 1);
        continue;
      }
      sv.x += sv.vx * dtSec;
      const fade = Math.min(1, sv.remainingMs / 500);
      this.bossVfxFactory.drawPixelVortex(
        this.sporeZoneGraphics,
        sv.x,
        sv.y,
        sv.pullRadiusPx * 0.55,
        0xeab308,
        0xfef9c3,
        this.animTimeMs,
        fade,
        'sand'
      );
      sv.tickTimerMs -= dtMs;
      if (sv.tickTimerMs <= 0 && playerAlive) {
        sv.tickTimerMs = 380;
        const dx = sv.x - playerCenterX;
        const dy = sv.y - 30 - playerCenterY;
        if (Math.hypot(dx, dy) <= sv.pullRadiusPx) {
          const pullDir = dx === 0 ? 1 : dx > 0 ? 1 : -1;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.fantasticProfile.fantasticName,
            attackId: 'arena_hazard',
            damage: sv.damage,
            damageType: 'earth',
            unblockable: false,
            knockbackX: pullDir * 175,
            knockbackY: -205,
            statusEffectId: 'slow',
            statusDurationMs: 1800,
            statusPower: 22,
          });
          if (!this.active || !this.bossData || !this.fantasticProfile) return;
        }
      }
    }

    // Abyss Demon Lord: Pulling Void Black Hole Singularity
    for (let i = this.abyssBlackHoles.length - 1; i >= 0; i -= 1) {
      const bh = this.abyssBlackHoles[i];
      bh.remainingMs -= dtMs;
      if (bh.remainingMs <= 0) {
        this.bossVfxFactory.spawnPixelExplosionRing(bh.x, bh.y, 70, 0x9333ea, 0xe879f9, 320);
        this.abyssBlackHoles.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, bh.remainingMs / 450);
      this.bossVfxFactory.drawPixelVortex(
        this.sporeZoneGraphics,
        bh.x,
        bh.y,
        bh.pullRadiusPx * 0.52,
        0x9333ea,
        0xe879f9,
        this.animTimeMs,
        fade,
        'void'
      );
      bh.tickTimerMs -= dtMs;
      if (bh.tickTimerMs <= 0 && playerAlive) {
        bh.tickTimerMs = 360;
        const dx = bh.x - playerCenterX;
        const dy = bh.y - playerCenterY;
        const dist = Math.hypot(dx, dy);
        if (dist <= bh.pullRadiusPx) {
          const nx = dist > 1 ? dx / dist : 0;
          const ny = dist > 1 ? dy / dist : 0;
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.fantasticProfile.fantasticName,
            attackId: 'arena_hazard',
            damage: bh.damage,
            damageType: 'lightning',
            unblockable: false,
            knockbackX: nx * 210,
            knockbackY: ny * 185 - 60,
          });
          if (!this.active || !this.bossData || !this.fantasticProfile) return;
        }
      }
    }

    // Abyss Demon Lord: 4-Way Rotating Pixel Void Lasers
    for (let i = this.abyssSpinningLasers.length - 1; i >= 0; i -= 1) {
      const sl = this.abyssSpinningLasers[i];
      sl.remainingMs -= dtMs;
      if (sl.remainingMs <= 0) {
        this.abyssSpinningLasers.splice(i, 1);
        continue;
      }
      sl.originX = this.body.x + this.body.width / 2;
      sl.originY = this.body.y + this.body.height / 2;
      sl.baseAngleRad += sl.angularVelRadPerSec * dtSec;
      const fade = Math.min(1, sl.remainingMs / 450);

      let hitLaser = false;
      for (let b = 0; b < sl.beamCount; b += 1) {
        const ang = sl.baseAngleRad + (b / sl.beamCount) * Math.PI * 2;
        const endX = sl.originX + Math.cos(ang) * sl.beamLengthPx;
        const endY = sl.originY + Math.sin(ang) * sl.beamLengthPx;
        this.bossVfxFactory.drawPixelLaserBeam(
          this.sporeZoneGraphics,
          sl.originX,
          sl.originY,
          endX,
          endY,
          7,
          0x9333ea,
          0xfdf4ff,
          this.animTimeMs,
          fade
        );
        if (playerAlive && !hitLaser) {
          const segDx = endX - sl.originX;
          const segDy = endY - sl.originY;
          const lenSq = Math.max(1, segDx * segDx + segDy * segDy);
          const proj = Math.max(
            0,
            Math.min(1, ((playerCenterX - sl.originX) * segDx + (playerCenterY - sl.originY) * segDy) / lenSq)
          );
          const cx = sl.originX + segDx * proj;
          const cy = sl.originY + segDy * proj;
          if (proj > 0.1 && Math.hypot(playerCenterX - cx, playerCenterY - cy) <= 18) {
            hitLaser = true;
          }
        }
      }

      sl.tickTimerMs -= dtMs;
      if (hitLaser && sl.tickTimerMs <= 0 && playerAlive) {
        sl.tickTimerMs = 340;
        const dir = playerCenterX >= sl.originX ? 1 : -1;
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.fantasticProfile.fantasticName,
          attackId: 'arena_hazard',
          damage: sl.damage,
          damageType: 'lightning',
          unblockable: false,
          knockbackX: dir * 240,
          knockbackY: -190,
        });
        if (!this.active || !this.bossData || !this.fantasticProfile) return;
      }
    }
  }

  public applyMeleeHitbox(params: {
    readonly originX: number;
    readonly originY: number;
    readonly aimAngleRad: number;
    readonly rangePx: number;
    readonly halfArcRad: number;
    readonly rawDamage: number;
    readonly damageType: DamageType;
    readonly critChance: number;
    readonly knockbackPx: number;
    readonly statusEffectId?: StatusEffectId;
    readonly statusDurationMs?: number;
    readonly statusPower?: number;
  }): boolean {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return false;
    }

    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y + this.body.height / 2;
    let hitSegmentIdx = -1;
    if (this.segments.length > 0) {
      hitSegmentIdx = findHitSegmentInMeleeArc(
        this.segments,
        params.originX,
        params.originY,
        params.aimAngleRad,
        params.rangePx,
        params.halfArcRad
      );
    } else if (
      isTargetInMeleeHitbox(
        params.originX,
        params.originY,
        params.aimAngleRad,
        params.rangePx,
        params.halfArcRad,
        cx,
        cy,
        22
      )
    ) {
      hitSegmentIdx = 0;
    }
    if (hitSegmentIdx < 0) {
      return false;
    }
    flashSegment(this.segments, hitSegmentIdx, 170);

    const effectiveDefense = this.currentPhase
      ? getEffectiveBossDefense(this.bossData, this.currentPhase)
      : this.bossData.stats.defense;
    const effectiveResistances = this.currentPhase
      ? getEffectiveBossResistances(this.bossData, this.currentPhase)
      : this.bossData.stats.resistances;

    const calc = calculateDamage({
      baseDamage: params.rawDamage,
      damageType: params.damageType,
      critChance: params.critChance,
      targetDefense: 0,
      targetResistances: effectiveResistances,
      isTargetShielded: this.statusManager.isShielded(),
      isTargetShocked: this.statusManager.has('shocked'),
    });
    const mitigatedDamage = applyBossArmorMitigation(
      calc.finalDamage,
      Math.max(0, effectiveDefense - this.playerArmorPenetration),
      params.damageType
    );
    const hitSeg = this.segments[hitSegmentIdx];
    const hitX = hitSeg ? hitSeg.x : cx;
    const dir = hitX >= params.originX ? 1 : -1;
    this.applyCalculatedHit(
      mitigatedDamage,
      calc.isCrit,
      params.damageType,
      dir * params.knockbackPx * 0.25,
      -35,
      params.statusEffectId,
      params.statusDurationMs,
      params.statusPower
    );
    return true;
  }

  public applyAreaBurst(params: {
    readonly centerX: number;
    readonly centerY: number;
    readonly radiusPx: number;
    readonly rawDamage: number;
    readonly damageType: DamageType;
    readonly critChance: number;
    readonly statusEffectId?: StatusEffectId;
    readonly statusDurationMs?: number;
    readonly statusPower?: number;
  }): boolean {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return false;
    }

    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y + this.body.height / 2;
    if (this.segments.length > 0) {
      const hitIndices = findHitSegmentsInCircle(
        this.segments,
        params.centerX,
        params.centerY,
        params.radiusPx
      );
      if (hitIndices.length === 0) {
        return false;
      }
      for (const idx of hitIndices) {
        flashSegment(this.segments, idx, 180);
      }
    } else if (Math.hypot(cx - params.centerX, cy - params.centerY) > params.radiusPx + 22) {
      return false;
    }

    const effectiveDefense = this.currentPhase
      ? getEffectiveBossDefense(this.bossData, this.currentPhase)
      : this.bossData.stats.defense;
    const effectiveResistances = this.currentPhase
      ? getEffectiveBossResistances(this.bossData, this.currentPhase)
      : this.bossData.stats.resistances;

    const calc = calculateDamage({
      baseDamage: params.rawDamage,
      damageType: params.damageType,
      critChance: params.critChance,
      targetDefense: 0,
      targetResistances: effectiveResistances,
      isTargetShielded: this.statusManager.isShielded(),
      isTargetShocked: this.statusManager.has('shocked'),
    });
    const mitigatedDamage = applyBossArmorMitigation(
      calc.finalDamage,
      Math.max(0, effectiveDefense - this.playerArmorPenetration),
      params.damageType
    );
    this.applyCalculatedHit(
      mitigatedDamage,
      calc.isCrit,
      params.damageType,
      0,
      -25,
      params.statusEffectId,
      params.statusDurationMs,
      params.statusPower
    );
    return true;
  }

  public applyReactionAoeDamage(
    centerX: number,
    centerY: number,
    radiusPx: number,
    excludeTargetId: string,
    damage: number,
    damageType: DamageType
  ): boolean {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return false;
    }
    if (excludeTargetId.startsWith(`boss_${this.bossData.id}`)) {
      return false;
    }
    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y + this.body.height / 2;
    if (this.segments.length > 0) {
      const hitIdx = findHitSegmentInCircle(this.segments, centerX, centerY, radiusPx);
      if (hitIdx < 0) {
        return false;
      }
      flashAllSegments(this.segments, 140);
    } else if (Math.hypot(cx - centerX, cy - centerY) > radiusPx + 22) {
      return false;
    }
    this.applyRawDamage(Math.max(1, Math.round(damage)), false, damageType, false);
    return true;
  }

  public applyStatusIfInRadius(
    centerX: number,
    centerY: number,
    radiusPx: number,
    excludeTargetId: string,
    statusId: StatusEffectId,
    durationMs: number,
    power: number
  ): boolean {
    if (!this.active || !this.bossData || this.hp <= 0) {
      return false;
    }
    if (excludeTargetId.startsWith(`boss_${this.bossData.id}`)) {
      return false;
    }
    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y + this.body.height / 2;
    if (this.segments.length > 0) {
      const hitIdx = findHitSegmentInCircle(this.segments, centerX, centerY, radiusPx);
      if (hitIdx < 0) {
        return false;
      }
    } else if (Math.hypot(cx - centerX, cy - centerY) > radiusPx + 22) {
      return false;
    }
    const scaled =
      statusId === 'stunned' ? scaleBossStunDurationMs(durationMs) : durationMs;
    this.statusManager.apply({ id: statusId, durationMs: scaled, power });
    return true;
  }

  public setHpRatioForDev(ratio: number): boolean {
    if (!this.active || !this.bossData || this.maxHp <= 0) {
      return false;
    }
    const clamped = Math.max(0.01, Math.min(1, ratio));
    this.hp = Math.max(1, Math.round(this.maxHp * clamped));
    this.checkPhaseTransition();
    this.spawnFloatingText(`HP %${Math.round(clamped * 100)}`, '#fde68a');
    return true;
  }

  public advanceToNextPhaseForDev(): boolean {
    if (!this.active || !this.bossData || !this.currentPhase || this.maxHp <= 0) {
      return false;
    }
    const sorted = [...this.bossData.phases].sort((a, b) => a.phaseNumber - b.phaseNumber);
    const nextPhase = sorted.find((p) => p.phaseNumber > this.currentPhase!.phaseNumber);
    if (!nextPhase) {
      return this.setHpRatioForDev(0.05);
    }
    const targetRatio = Math.max(0.02, Number((nextPhase.maxHpRatio - 0.02).toFixed(2)));
    return this.setHpRatioForDev(targetRatio);
  }

  public forceDefeatForDev(): boolean {
    if (!this.active || !this.bossData) {
      return false;
    }
    const remaining = Math.max(1, this.hp);
    this.applyRawDamage(remaining, true, 'physical', false);
    return true;
  }

  public getActiveSnapshot(): ActiveBossSnapshot | null {
    if (!this.active || !this.bossData || !this.currentPhase) {
      return null;
    }

    const archTelegraph = this.archetypeAiState?.telegraph;
    const activeTelegraph: BossTelegraphSnapshot | null = this.pendingAttack
      ? {
          attackId: this.pendingAttack.id,
          label: this.pendingAttack.label,
          progress: Math.min(1, this.pendingAttack.elapsedMs / Math.max(1, this.pendingAttack.durationMs)),
          unblockable: this.pendingAttack.unblockable,
        }
      : archTelegraph
        ? {
            attackId:
              archTelegraph.kind === 'sky_pillars'
                ? 'sky_lightning_pillars'
                : archTelegraph.kind === 'ground_spikes'
                  ? 'root_strike'
                  : archTelegraph.kind === 'rebirth_ring'
                    ? 'flame_wave'
                    : 'boss_lunge',
            label:
              archTelegraph.kind === 'sky_pillars'
                ? '⚡ Gökyüzü Yıldırımı!'
                : archTelegraph.kind === 'ground_spikes'
                  ? '🌿 Kök Dikenleri!'
                  : archTelegraph.kind === 'rebirth_ring'
                    ? '🔥 Küllerinden Doğuş!'
                    : archTelegraph.kind === 'aim_line'
                      ? '⚔ Kilitli Atılım!'
                      : '⚠ Alan Darbesi!',
            progress: archTelegraph.progress,
            unblockable: archTelegraph.kind === 'rebirth_ring',
          }
        : null;

    const arenaEffectId: BossArenaEffectId | null = this.currentPhase.arenaEffectId ?? null;
    const arenaEffectLabel = arenaEffectId ? BOSS_ARENA_EFFECT_META[arenaEffectId].label : null;
    const effectiveDefense = getEffectiveBossDefense(this.bossData, this.currentPhase);
    const activeElement = getEffectiveBossElement(this.bossData, this.currentPhase);
    const profile = this.fantasticProfile ?? getBossFantasticProfile(this.bossData.id);
    const effectivePhaseNum =
      this.archetypeAiState?.phase2Triggered && this.currentPhase.phaseNumber === 1
        ? 2
        : this.currentPhase.phaseNumber;

    return {
      bossId: this.bossData.id,
      name: this.bossData.name,
      title: this.bossData.title,
      tier: this.bossData.tier,
      elements: this.bossData.elements,
      activeElement,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      phaseNumber: this.currentPhase.phaseNumber,
      totalPhases: this.bossData.phases.length,
      phaseName: this.currentPhase.name,
      phaseThresholds: getBossPhaseThresholds(this.bossData),
      activeStatusEffects: this.statusManager.getViews(),
      activeTelegraph,
      arenaEffectId,
      arenaEffectLabel,
      effectiveDefense,
      accentHex: this.currentPhase.accentHex,
      fantasticArchetype: profile.archetype,
      fantasticName: profile.fantasticName,
      fantasticTitle: profile.fantasticTitle,
      phaseRoman: formatBossPhaseRoman(effectivePhaseNum),
    };
  }

  public destroy(): void {
    this.despawn('scene_shutdown');
    this.sprite.destroy();
    this.fantasticRenderer.destroy();
    this.bossVfxFactory.destroy();
    this.sporeZoneGraphics.destroy();
    this.telegraphGraphics.destroy();
    this.warningText.destroy();
  }

  private applyCalculatedHit(
    finalDamage: number,
    isCrit: boolean,
    damageType: DamageType,
    kbX: number,
    kbY: number,
    statusEffectId?: StatusEffectId,
    statusDurationMs?: number,
    statusPower?: number,
    secondaryStatusEffectId?: StatusEffectId,
    secondaryStatusDurationMs?: number,
    secondaryStatusPower?: number
  ): void {
    const nowMs = this.scene.time.now;
    const activeStatuses = this.statusManager.getViews().map((v) => v.id);
    const reaction = evaluateElementReaction(
      activeStatuses,
      damageType,
      finalDamage,
      nowMs,
      this.lastReactionMs
    );

    let totalDamage = finalDamage;
    let extraKbX = kbX;
    let extraKbY = kbY;

    if (reaction && this.bossData) {
      this.lastReactionMs = nowMs;
      if (reaction.consumeStatus) {
        this.statusManager.remove(reaction.consumeStatus);
      }
      totalDamage += reaction.bonusDamage;
      if (reaction.applyStunDurationMs > 0) {
        this.statusManager.apply({
          id: 'stunned',
          durationMs: scaleBossStunDurationMs(reaction.applyStunDurationMs),
          power: 1,
        });
      }
      if (reaction.applySlowDurationMs > 0) {
        this.statusManager.apply({
          id: 'slow',
          durationMs: reaction.applySlowDurationMs,
          power: 35,
        });
      }
      if (reaction.applyFrozenDurationMs && reaction.applyFrozenDurationMs > 0) {
        this.statusManager.apply({
          id: 'frozen',
          durationMs: Math.max(200, Math.round(reaction.applyFrozenDurationMs * 0.6)),
          power: 1,
        });
      }
      if (reaction.knockbackStrength > 0) {
        const dir = kbX !== 0 ? Math.sign(kbX) : -this.facing;
        extraKbX += dir * reaction.knockbackStrength * 3.5;
        extraKbY = Math.min(extraKbY, -60);
      }

      this.spawnComboFloatingText(reaction.label, reaction.colorHex);
      const cx = this.body.x + this.body.width / 2;
      const cy = this.body.y + this.body.height / 2;
      this.onElementReaction?.({
        result: reaction,
        targetType: 'boss',
        targetId: `boss_${this.bossData.id}`,
        x: cx,
        y: cy,
        knockbackDirX: (kbX !== 0 ? Math.sign(kbX) : -this.facing) >= 0 ? 1 : -1,
      });
    }

    if (statusEffectId && statusDurationMs && statusDurationMs > 0) {
      const scaledDuration =
        statusEffectId === 'stunned'
          ? scaleBossStunDurationMs(statusDurationMs)
          : statusDurationMs;
      this.statusManager.apply({
        id: statusEffectId,
        durationMs: scaledDuration,
        power: statusPower ?? 1,
      });
    }

    if (
      secondaryStatusEffectId &&
      secondaryStatusDurationMs &&
      secondaryStatusDurationMs > 0
    ) {
      const scaledSecondary =
        secondaryStatusEffectId === 'stunned'
          ? scaleBossStunDurationMs(secondaryStatusDurationMs)
          : secondaryStatusDurationMs;
      this.statusManager.apply({
        id: secondaryStatusEffectId,
        durationMs: scaledSecondary,
        power: secondaryStatusPower ?? 1,
      });
    }

    if (extraKbX !== 0) {
      this.body.vx += extraKbX;
    }
    if (extraKbY < 0 && this.body.grounded) {
      this.body.vy = Math.min(this.body.vy, extraKbY);
    }

    this.applyRawDamage(totalDamage, isCrit, damageType, false);
  }

  private applyRawDamage(
    amount: number,
    isCrit: boolean,
    damageType: DamageType,
    isDot: boolean
  ): void {
    if (!this.active || !this.bossData || amount <= 0) {
      return;
    }

    const armoredAmount =
      this.phaseTransitionArmorMs > 0 && !isDot ? Math.max(1, Math.round(amount * 0.5)) : amount;
    const dmg = Math.max(1, Math.round(armoredAmount));
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtFlashMs = 70;
    this.customSheetHurtFlashMs = 75;

    const color = isCrit
      ? '#fef08a'
      : damageType === 'fire'
        ? '#fb923c'
        : damageType === 'water'
          ? '#38bdf8'
          : damageType === 'earth'
            ? '#a3e635'
            : damageType === 'air'
              ? '#bae6fd'
              : damageType === 'frost'
                ? '#7dd3fc'
                : '#f8fafc';

    this.spawnFloatingText(
      isCrit ? `-${dmg}!` : isDot ? `-${dmg}` : `-${dmg}`,
      color
    );

    if (this.hp <= 0) {
      const defeatedBoss = this.bossData;
      const cx = this.body.x + this.body.width / 2;
      const cy = this.body.y + this.body.height / 2;
      this.despawn('boss_defeated');
      this.callbacks.onBossDefeated({
        boss: defeatedBoss,
        centerX: cx,
        centerY: cy,
      });
      return;
    }

    this.checkPhaseTransition();
  }

  private checkPhaseTransition(): void {
    if (!this.bossData || !this.currentPhase) {
      return;
    }
    const evaluated = evaluateBossPhase(this.bossData, this.hp, this.maxHp);
    if (evaluated.phaseNumber > this.currentPhase.phaseNumber) {
      this.currentPhase = evaluated;
      this.phaseFlashMs = 850;
      this.phaseTransitionArmorMs = 900;
      this.attackCooldownMs = Math.min(this.attackCooldownMs, 480);
      this.pendingAttack = null;
      this.lavaPools.length = 0;
      this.activeArenaPushVx = 0;
      this.supercellTelegraph = null;
      this.supercellStrikeCooldownMs = 2400;
      this.telegraphGraphics.clear();
      this.scene.cameras.main.shake(220, 0.007);
      soundEngine.playSfx('event_horn');
      const cx = this.body.x + this.body.width / 2;
      const cy = this.body.y + this.body.height / 2;
      const accentColor = Phaser.Display.Color.HexStringToColor(evaluated.accentHex).color;
      this.combatVfxPool?.spawnShockwaveRing(cx, cy, 92, accentColor, 0xfef08a, true, 360);
      if (evaluated.arenaEffectId === 'armor_shattered') {
        this.spawnFloatingText('ZIRH KIRILDI! (Zayıf Nokta)', '#fbbf24');
      } else {
        this.spawnFloatingText(
          `AŞAMA ${evaluated.phaseNumber}: ${evaluated.name.toUpperCase()}!`,
          evaluated.accentHex
        );
      }
      this.callbacks.onPhaseChanged(this.hp, this.maxHp);
    }
  }

  private updateArenaEffects(
    dtMs: number,
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number,
    playerAlive: boolean
  ): void {
    const effectId = this.currentPhase?.arenaEffectId;
    if (!effectId || !this.bossData) {
      this.activeArenaPushVx = 0;
      return;
    }

    if (effectId === 'lava_hazards' || effectId === 'echo_inferno_floor') {
      const isEcho = effectId === 'echo_inferno_floor';
      this.activeArenaPushVx = 0;
      this.lavaSpawnCooldownMs = Math.max(0, this.lavaSpawnCooldownMs - dtMs);
      this.lavaDamageCooldownMs = Math.max(0, this.lavaDamageCooldownMs - dtMs);

      for (let i = this.lavaPools.length - 1; i >= 0; i -= 1) {
        this.lavaPools[i].remainingMs -= dtMs;
        if (this.lavaPools[i].remainingMs <= 0) {
          this.lavaPools.splice(i, 1);
        }
      }

      if (this.lavaSpawnCooldownMs <= 0 && playerAlive) {
        this.lavaSpawnCooldownMs = isEcho ? 2250 : 3400;
        const offset = (this.lavaPools.length % 2 === 0 ? -1 : 1) * (isEcho ? 28 : 32);
        const poolX = Math.max(
          TILE_SIZE * 2,
          Math.min((world.width - 2) * TILE_SIZE, playerCenterX + offset)
        );
        const groundY = this.findGroundSurfaceY(world, poolX, playerCenterY);
        const maxPools = isEcho ? 5 : 3;
        if (this.lavaPools.length >= maxPools) {
          this.lavaPools.shift();
        }
        this.lavaPools.push({
          x: poolX,
          groundY,
          halfWidthPx: isEcho ? 26 : 22,
          remainingMs: isEcho ? 8500 : 7500,
        });
      }

      if (playerAlive && this.lavaDamageCooldownMs <= 0) {
        for (const pool of this.lavaPools) {
          const inX = Math.abs(playerCenterX - pool.x) <= pool.halfWidthPx;
          const inY = Math.abs(playerCenterY - (pool.groundY - 8)) <= 16;
          if (inX && inY) {
            const hit = this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'arena_hazard',
              damage: Math.round(this.scaledElementalDamage * (isEcho ? 0.56 : 0.48)),
              damageType: 'fire',
              unblockable: true,
              knockbackX: 0,
              knockbackY: -95,
              statusEffectId: 'burning',
              statusDurationMs: isEcho ? 3400 : 2800,
              statusPower: isEcho ? 9 : 7,
            });
            if (hit) {
              this.lavaDamageCooldownMs = isEcho ? 900 : 1100;
            }
            break;
          }
        }
      }
      return;
    }

    if (effectId === 'water_currents' || effectId === 'echo_abyssal_surge') {
      const isEcho = effectId === 'echo_abyssal_surge';
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = isEcho ? 3000 : 4200;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * (isEcho ? 66 : 44);
      return;
    }

    if (
      effectId === 'shifting_winds' ||
      effectId === 'echo_cyclone_gale' ||
      effectId === 'blizzard_chill'
    ) {
      const isEcho = effectId === 'echo_cyclone_gale';
      const isBlizzard = effectId === 'blizzard_chill';
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = isEcho ? 2600 : isBlizzard ? 3600 : 4000;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * (isEcho ? 78 : isBlizzard ? 48 : 58);
      return;
    }

    if (effectId === 'echo_quake_shatter') {
      this.activeArenaPushVx = 0;
      this.lavaDamageCooldownMs = Math.max(0, this.lavaDamageCooldownMs - dtMs);
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = 3400;
        this.scene.cameras.main.shake(180, 0.005);
        if (playerAlive && this.lavaDamageCooldownMs <= 0) {
          const bossCenterX = this.body.x + this.body.width / 2;
          const bossFootY = this.body.y + this.body.height;
          const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossFootY);
          if (dist <= 112) {
            const hit = this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'arena_hazard',
              damage: Math.round(this.scaledPhysicalDamage * 0.42),
              damageType: 'earth',
              unblockable: false,
              knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 145,
              knockbackY: -120,
              statusEffectId: 'slow',
              statusDurationMs: 2200,
              statusPower: 1,
            });
            if (hit) {
              this.lavaDamageCooldownMs = 1500;
            }
          }
        }
      }
      return;
    }

    if (effectId === 'supercell_storm') {
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = 3400;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * 44;

      if (this.supercellTelegraph) {
        this.supercellTelegraph.elapsedMs += dtMs;
        if (this.supercellTelegraph.elapsedMs >= this.supercellTelegraph.durationMs) {
          const strike = this.supercellTelegraph;
          this.supercellTelegraph = null;
          this.supercellStrikeCooldownMs = 3000;
          this.combatVfxPool?.spawnLightningBolt(
            strike.x,
            strike.groundY - 170,
            strike.x,
            strike.groundY,
            { color: 0xfde047, accentColor: 0x38bdf8, durationMs: 280 }
          );
          this.combatVfxPool?.spawnShockwaveRing(
            strike.x,
            strike.groundY - 4,
            34,
            0xfacc15,
            0x38bdf8,
            false,
            240
          );
          soundEngine.playSfx('thunder_crack');
          this.scene.cameras.main.shake(110, 0.0035);
          if (playerAlive) {
            const inX = Math.abs(playerCenterX - strike.x) <= 26;
            const inY =
              playerCenterY <= strike.groundY + 10 && playerCenterY >= strike.groundY - 124;
            if (inX && inY) {
              this.callbacks.onBossHitPlayer({
                bossId: this.bossData.id,
                bossName: this.bossData.name,
                attackId: 'arena_hazard',
                damage: Math.round(this.scaledElementalDamage * 0.58),
                damageType: 'lightning',
                unblockable: false,
                knockbackX: (playerCenterX >= strike.x ? 1 : -1) * 145,
                knockbackY: -135,
                statusEffectId: 'shocked',
                statusDurationMs: 3200,
                statusPower: 25,
              });
            }
          }
        }
      } else {
        this.supercellStrikeCooldownMs = Math.max(0, this.supercellStrikeCooldownMs - dtMs);
        if (this.supercellStrikeCooldownMs <= 0 && playerAlive) {
          const jitter = (Math.floor(this.animTimeMs / 100) % 2 === 0 ? 1 : -1) * 18;
          const strikeX = Math.max(
            TILE_SIZE * 2,
            Math.min((world.width - 2) * TILE_SIZE, playerCenterX + jitter)
          );
          const groundY = this.findGroundSurfaceY(world, strikeX, playerCenterY);
          this.supercellTelegraph = {
            x: strikeX,
            groundY,
            elapsedMs: 0,
            durationMs: 700,
          };
        }
      }
      return;
    }

    if (effectId === 'astral_rift_enrage') {
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = 2800;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * 24;
      return;
    }

    if (effectId === 'solar_wrath_halo') {
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = 3000;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * 26;
      return;
    }

    if (effectId === 'abyss_sovereign_domain') {
      this.arenaFlowTimerMs -= dtMs;
      if (this.arenaFlowTimerMs <= 0) {
        this.arenaFlowTimerMs = 2600;
        this.arenaFlowDir = this.arenaFlowDir === 1 ? -1 : 1;
      }
      this.activeArenaPushVx = this.arenaFlowDir * 28;
      return;
    }

    this.activeArenaPushVx = 0;
  }

  private beginNextTelegraph(
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number
  ): void {
    if (!this.bossData || !this.currentPhase) {
      return;
    }

    const canSummon =
      this.minionSummonCooldownMs <= 0 && this.callbacks.canSummonMinions();

    const bossCenterX = this.body.x + this.body.width / 2;
    const bossCenterY = this.body.y + this.body.height / 2;
    const distToPlayer = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
    const mode = this.currentPhase.movementModeOverride ?? this.bossData.movementMode ?? 'ground';
    const isAerial = mode === 'flying' || mode === 'glide_dive';

    let chosen = selectNextBossAttack(this.currentPhase, this.lastAttackId, {
      canSummonMinions: canSummon,
    });

    // v3.6.3 / v3.7.3 / v4.2.1 Anti-Kiting Override: if player retreats far away, actively counter
    if (distToPlayer > 175 && this.lungeCooldownMs <= 0) {
      if (this.bossData.id === 'void_eye_devourer' && this.lastAttackId !== 'void_blink_intercept') {
        chosen = 'void_blink_intercept';
        this.lungeCooldownMs = 2800;
      } else if (
        this.bossData.id === 'crimson_pharaoh' &&
        this.lastAttackId !== 'pharaoh_chain_dash'
      ) {
        chosen = 'pharaoh_chain_dash';
        this.lungeCooldownMs = 2900;
      } else if (
        this.bossData.id === 'abyss_sovereign' &&
        this.lastAttackId !== 'abyss_blink_rend'
      ) {
        chosen = 'abyss_blink_rend';
        this.lungeCooldownMs = 2700;
      } else if (!isAerial && this.lastAttackId !== 'boss_lunge') {
        chosen = 'boss_lunge';
        this.lungeCooldownMs = 3400;
      } else if (
        this.bossData.id !== 'void_eye_devourer' &&
        this.bossData.id !== 'crimson_pharaoh' &&
        this.bossData.id !== 'abyss_sovereign' &&
        this.lastAttackId !== 'targeted_eruption'
      ) {
        chosen = 'targeted_eruption';
        this.lungeCooldownMs = 3000;
      }
    }

    this.lastAttackId = chosen;
    const meta = ATTACK_META[chosen];

    const aimDir: -1 | 1 = playerCenterX >= bossCenterX ? 1 : -1;

    if (chosen === 'boss_lunge') {
      const isEnragedNow = this.hp / Math.max(1, this.maxHp) <= 0.55;
      this.chainedLungesRemaining = Math.max(
        0,
        getBossChainedLungeCount(
          this.currentPhase.phaseNumber,
          isEnragedNow,
          this.difficultyExtraProjectiles
        ) - 1
      );
    } else if (chosen === 'void_blink_intercept' || chosen === 'abyss_blink_rend') {
      // Phase 2 chains 2x blink lunges cleanly
      this.chainedLungesRemaining = this.currentPhase.phaseNumber >= 2 ? 1 : 0;
    } else if (chosen === 'pharaoh_chain_dash') {
      // Phase 1 chains 2x dashes, Phase 2 chains 3x dashes
      this.chainedLungesRemaining = this.currentPhase.phaseNumber >= 2 ? 2 : 1;
    } else {
      this.chainedLungesRemaining = 0;
    }

    const pillarPositions: Array<{ readonly x: number; readonly groundY: number }> = [];
    if (
      chosen === 'root_strike' ||
      chosen === 'targeted_eruption' ||
      chosen === 'rock_pillars' ||
      chosen === 'ice_pillars' ||
      chosen === 'sky_lightning_pillars' ||
      chosen === 'solar_pillar_line' ||
      chosen === 'ether_rift_pillars'
    ) {
      const offsets =
        chosen === 'solar_pillar_line' || chosen === 'ether_rift_pillars'
          ? computeSolarPillarLineOffsets(this.playerVxEst, aimDir)
          : chosen === 'sky_lightning_pillars'
            ? [-52, 0, 52]
            : chosen === 'rock_pillars' || chosen === 'ice_pillars'
              ? [-48, 0, 48]
              : chosen === 'targeted_eruption'
                ? computePathBlockingEruptionOffsets(
                    this.playerVxEst,
                    aimDir,
                    this.currentPhase.phaseNumber >= 2
                  )
                : [-40, 0, 40];
      for (const offset of offsets) {
        const px = Math.max(
          TILE_SIZE * 2,
          Math.min((world.width - 2) * TILE_SIZE, playerCenterX + offset)
        );
        const groundY = this.findGroundSurfaceY(world, px, playerCenterY);
        pillarPositions.push({ x: px, groundY });
      }
    }

    const telegraphDuration =
      chosen === 'solar_pillar_line' || chosen === 'ether_rift_pillars'
        ? SOLAR_PILLAR_TELEGRAPH_MS
        : this.currentPhase.phaseNumber >= 2
          ? Math.max(400, Math.round(meta.telegraphMs * 0.88))
          : meta.telegraphMs;

    const blinkDest =
      chosen === 'void_blink_intercept' || chosen === 'abyss_blink_rend'
        ? computeVoidBlinkInterceptPos(
            playerCenterX,
            playerCenterY,
            this.playerVxEst,
            aimDir,
            world.width * TILE_SIZE,
            world.height * TILE_SIZE
          )
        : null;

    this.pendingAttack = {
      id: chosen,
      label: meta.label,
      unblockable: meta.unblockable,
      elapsedMs: 0,
      durationMs: telegraphDuration,
      pillarPositions,
      targetX: blinkDest ? blinkDest.x : playerCenterX + this.playerVxEst * 0.25,
      targetY: blinkDest ? blinkDest.y : playerCenterY,
      aimDir,
    };
  }

  private executePendingAttack(
    attack: PendingAttackState,
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number
  ): void {
    if (!this.bossData || !this.currentPhase) {
      return;
    }

    const bossCenterX = this.body.x + this.body.width / 2;
    const bossCenterY = this.body.y + this.body.height / 2;
    const bossFootY = this.body.y + this.body.height;
    this.attackPoseMs = 340;

    this.activeImpactFx = {
      id: attack.id,
      remainingMs: 380,
      durationMs: 380,
      originX: bossCenterX,
      originY: bossFootY,
      pillarPositions: attack.pillarPositions,
      targetX: attack.targetX,
      targetY: attack.targetY,
      aimDir: attack.aimDir,
    };

    // --- Ancient Root Guardian Patterns ---
    if (attack.id === 'root_strike' || attack.id === 'rock_pillars') {
      for (const pillar of attack.pillarPositions) {
        const inX = Math.abs(playerCenterX - pillar.x) <= ROOT_STRIKE_PILLAR_HALF_W + 6;
        const inY =
          playerCenterY <= pillar.groundY + 6 &&
          playerCenterY >= pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT - 10;
        if (inX && inY) {
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.bossData.name,
            attackId: attack.id,
            damage:
              attack.id === 'rock_pillars'
                ? Math.round(this.scaledElementalDamage * 1.15)
                : this.scaledElementalDamage,
            damageType: 'earth',
            unblockable: false,
            knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 150,
            knockbackY: -185,
          });
          break;
        }
      }
      return;
    }

    if (attack.id === 'earth_slam' || attack.id === 'seismic_tremor') {
      this.scene.cameras.main.shake(240, 0.009);
      const radius = attack.id === 'seismic_tremor' ? 116 : EARTH_SLAM_RADIUS_PX;
      const dist = Math.hypot(
        playerCenterX - bossCenterX,
        playerCenterY - (bossFootY - 12)
      );
      if (dist <= radius) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: attack.id,
          damage: Math.round(this.scaledPhysicalDamage * 1.2),
          damageType: attack.id === 'seismic_tremor' ? 'earth' : 'physical',
          unblockable: true,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 230,
          knockbackY: -190,
          statusEffectId: attack.id === 'seismic_tremor' ? 'slow' : undefined,
          statusDurationMs: attack.id === 'seismic_tremor' ? 2200 : undefined,
          statusPower: 0.45,
        });
      }
      return;
    }

    if (attack.id === 'root_prison') {
      const dist = Math.hypot(
        playerCenterX - attack.targetX,
        playerCenterY - attack.targetY
      );
      if (dist <= ROOT_PRISON_RADIUS_PX) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'root_prison',
          damage: Math.round(this.scaledElementalDamage * 0.65),
          damageType: 'earth',
          unblockable: false,
          knockbackX: 0,
          knockbackY: 0,
          statusEffectId: 'slow',
          statusDurationMs: 2200,
          statusPower: 0.55,
        });
      }
      return;
    }

    if (attack.id === 'forest_call') {
      const count = this.currentPhase.summonMinionCount ?? 2;
      const baseTileX = Math.floor(bossCenterX / TILE_SIZE);
      const baseTileY = Math.floor((bossFootY - 8) / TILE_SIZE);
      const positions = [
        {
          tileX: Math.max(4, Math.min(world.width - 5, baseTileX - 3)),
          tileY: baseTileY - 1,
        },
        {
          tileX: Math.max(4, Math.min(world.width - 5, baseTileX + 3)),
          tileY: baseTileY - 1,
        },
      ];
      this.minionSummonCooldownMs = 9500;
      this.callbacks.onSummonMinions(positions, count);
      return;
    }

    // --- v3.6.3 / v3.7.2 Anti-Kiting, Predictive Lead-Aim & Chained Lunge Patterns ---
    if (attack.id === 'thorn_volley') {
      const thornSpeed = 380;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: thornSpeed,
      });
      const isPhase2Plus =
        this.currentPhase.phaseNumber >= 2 || this.hp / Math.max(1, this.maxHp) <= 0.55;
      const spread =
        isPhase2Plus && this.difficultyExtraProjectiles >= 1
          ? [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45]
          : isPhase2Plus
            ? [-0.38, -0.19, 0, 0.19, 0.38]
            : this.difficultyExtraProjectiles >= 1
              ? [-0.32, -0.16, 0, 0.16, 0.32]
              : [-0.24, 0, 0.24];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'boulder',
          x: bossCenterX,
          y: bossCenterY - 6,
          vx: Math.cos(angle) * thornSpeed,
          vy: Math.sin(angle) * thornSpeed - 18,
          damage: Math.round(this.scaledElementalDamage * 1.0),
          damageType: 'earth',
          isCrit: false,
          label: 'Diken Mermisi',
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: 'slow',
          statusDurationMs: 2000,
          statusPower: 20,
          knockbackStrength: 20,
        });
      }
      return;
    }

    if (attack.id === 'boss_lunge') {
      const dir = attack.targetX >= bossCenterX ? 1 : -1;
      const dist = Math.min(220, Math.abs(attack.targetX - bossCenterX));
      this.body.vx = dir * Math.max(295, dist * 2.35);
      this.body.vy = -190;
      this.body.grounded = false;
      this.lungePhaseMs = 420; // Phases smoothly through small terrain bumps during lunge
      this.scene.cameras.main.shake(150, 0.0055);
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX + dir * 24,
        bossCenterY,
        48,
        0xef4444,
        0xfef08a,
        false,
        240
      );
      const hitDist = Math.hypot(playerCenterX - attack.targetX, playerCenterY - attack.targetY);
      const bodyDist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (hitDist <= 56 || bodyDist <= 68) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'boss_lunge',
          damage: Math.round(this.scaledPhysicalDamage * 1.2),
          damageType: 'physical',
          unblockable: false,
          knockbackX: dir * 240,
          knockbackY: -160,
        });
      }
      return;
    }

    if (attack.id === 'targeted_eruption') {
      this.scene.cameras.main.shake(175, 0.0055);
      const activeElem = getEffectiveBossElement(this.bossData, this.currentPhase);
      const damageType: DamageType =
        activeElem === 'fire' ||
        activeElem === 'water' ||
        activeElem === 'earth' ||
        activeElem === 'air' ||
        activeElem === 'frost' ||
        activeElem === 'lightning'
          ? activeElem
          : 'earth';
      const ringColor =
        damageType === 'fire'
          ? 0xf97316
          : damageType === 'water' || damageType === 'frost'
            ? 0x38bdf8
            : damageType === 'lightning'
              ? 0xfacc15
              : 0xef4444;
      let hitPlayer = false;
      for (const pillar of attack.pillarPositions) {
        this.combatVfxPool?.spawnShockwaveRing(
          pillar.x,
          pillar.groundY - 6,
          30,
          ringColor,
          0xfef08a,
          false,
          240
        );
        if (!hitPlayer) {
          const inX = Math.abs(playerCenterX - pillar.x) <= ROOT_STRIKE_PILLAR_HALF_W + 7;
          const inY =
            playerCenterY <= pillar.groundY + 8 &&
            playerCenterY >= pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT - 12;
          if (inX && inY) {
            hitPlayer = true;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'targeted_eruption',
              damage: Math.round(this.scaledElementalDamage * 1.08),
              damageType,
              unblockable: false,
              knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 175,
              knockbackY: -190,
            });
          }
        }
      }
      return;
    }

    // --- Fire Guardian Patterns ---
    if (attack.id === 'fireball_volley') {
      const fireSpeed = 410;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: fireSpeed,
      });
      const isPhase2Plus =
        this.currentPhase.phaseNumber >= 2 || this.hp / Math.max(1, this.maxHp) <= 0.55;
      const spread =
        isPhase2Plus && this.difficultyExtraProjectiles >= 1
          ? [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42]
          : isPhase2Plus || this.difficultyExtraProjectiles >= 2
            ? [-0.36, -0.18, 0, 0.18, 0.36]
            : this.difficultyExtraProjectiles === 1
              ? [-0.28, -0.1, 0.1, 0.28]
              : [-0.22, 0, 0.22];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'magma_bolt',
          x: bossCenterX,
          y: bossCenterY - 4,
          vx: Math.cos(angle) * fireSpeed,
          vy: Math.sin(angle) * fireSpeed,
          damage: Math.round(this.scaledElementalDamage * 0.92),
          damageType: 'fire',
          isCrit: false,
          label: 'Ateş Topu',
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: 'burning',
          statusDurationMs: 3000,
          statusPower: 7,
          knockbackStrength: 20,
        });
      }
      return;
    }

    if (attack.id === 'flame_wave') {
      this.scene.cameras.main.shake(150, 0.004);
      const dx = (playerCenterX - bossCenterX) * attack.aimDir;
      const dy = Math.abs(playerCenterY - (bossFootY - 14));
      if (dx >= -16 && dx <= 124 && dy <= 34) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'flame_wave',
          damage: this.scaledElementalDamage,
          damageType: 'fire',
          unblockable: false,
          knockbackX: attack.aimDir * 195,
          knockbackY: -120,
          statusEffectId: 'burning',
          statusDurationMs: 3200,
          statusPower: 8,
        });
      }
      return;
    }

    if (attack.id === 'flame_shield') {
      this.statusManager.apply({
        id: 'shielded',
        durationMs: 3600,
        power: 0.35,
      });
      this.spawnFloatingText('ALEV KALKANI!', '#fb923c');
      return;
    }

    // --- Water Guardian Patterns ---
    if (attack.id === 'water_bolts') {
      const waterSpeed = 390;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: waterSpeed,
      });
      const isPhase2Plus =
        this.currentPhase.phaseNumber >= 2 || this.hp / Math.max(1, this.maxHp) <= 0.55;
      const spread =
        isPhase2Plus || this.difficultyExtraProjectiles >= 2
          ? [-0.34, -0.17, 0, 0.17, 0.34]
          : this.difficultyExtraProjectiles === 1
            ? [-0.24, -0.08, 0.08, 0.24]
            : [-0.18, 0, 0.18];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'water_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * waterSpeed,
          vy: Math.sin(angle) * waterSpeed,
          damage: Math.round(this.scaledElementalDamage * 0.88),
          damageType: 'water',
          isCrit: false,
          label: 'Su Oku',
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: 'wet',
          statusDurationMs: 3500,
          statusPower: 1,
          knockbackStrength: 18,
        });
      }
      return;
    }

    if (attack.id === 'tidal_wave') {
      this.scene.cameras.main.shake(180, 0.005);
      const dx = (playerCenterX - bossCenterX) * attack.aimDir;
      const dy = Math.abs(playerCenterY - bossCenterY);
      if (dx >= -20 && dx <= 136 && dy <= 48) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'tidal_wave',
          damage: Math.round(this.scaledElementalDamage * 1.1),
          damageType: 'water',
          unblockable: true,
          knockbackX: attack.aimDir * 255,
          knockbackY: -135,
          statusEffectId: 'wet',
          statusDurationMs: 4000,
          statusPower: 1,
        });
      }
      return;
    }

    if (attack.id === 'whirlpool') {
      const dist = Math.hypot(playerCenterX - attack.targetX, playerCenterY - attack.targetY);
      if (dist <= 62) {
        const pullDir = playerCenterX >= attack.targetX ? -1 : 1;
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'whirlpool',
          damage: Math.round(this.scaledElementalDamage * 0.78),
          damageType: 'water',
          unblockable: false,
          knockbackX: pullDir * 145,
          knockbackY: -95,
          statusEffectId: 'slow',
          statusDurationMs: 2400,
          statusPower: 0.45,
        });
      }
      return;
    }

    // --- Earth Guardian Patterns ---
    if (attack.id === 'stone_fist') {
      this.scene.cameras.main.shake(170, 0.006);
      const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (dist <= 72) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'stone_fist',
          damage: Math.round(this.scaledPhysicalDamage * 1.1),
          damageType: 'physical',
          unblockable: false,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 235,
          knockbackY: -155,
        });
      }
      return;
    }

    if (attack.id === 'boulder_barrage') {
      const dir = playerCenterX >= bossCenterX ? 1 : -1;
      const isPhase2Plus = this.currentPhase.phaseNumber >= 2;
      const speeds =
        isPhase2Plus || this.difficultyExtraProjectiles >= 2
          ? [340, 365, 390, 415, 440]
          : this.difficultyExtraProjectiles === 1
            ? [340, 375, 410, 445]
            : [340, 385, 430];
      for (const speed of speeds) {
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'boulder',
          x: bossCenterX,
          y: bossCenterY - 12,
          vx: dir * speed,
          vy: -135 - (speed - 340) * 0.42,
          damage: Math.round(this.scaledPhysicalDamage * 0.88),
          damageType: 'earth',
          isCrit: false,
          label: 'Kaya',
          sourceName: this.bossData.name,
          ttlSec: 2.2,
          knockbackStrength: 24,
        });
      }
      return;
    }

    // --- Air Guardian Patterns ---
    if (attack.id === 'wind_bolts') {
      const windSpeed = 460;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: windSpeed,
      });
      const isPhase2Plus = this.currentPhase.phaseNumber >= 2;
      const spread =
        isPhase2Plus || this.difficultyExtraProjectiles >= 2
          ? [-0.36, -0.22, -0.08, 0.08, 0.22, 0.36]
          : this.difficultyExtraProjectiles === 1
            ? [-0.3, -0.15, 0, 0.15, 0.3]
            : [-0.24, -0.08, 0.08, 0.24];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'storm_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * windSpeed,
          vy: Math.sin(angle) * windSpeed,
          damage: Math.round(this.scaledElementalDamage * 0.8),
          damageType: 'air',
          isCrit: false,
          label: 'Rüzgâr Oku',
          sourceName: this.bossData.name,
          ttlSec: 1.8,
          knockbackStrength: 16,
        });
      }
      return;
    }

    if (attack.id === 'air_vortex') {
      const dist = Math.hypot(playerCenterX - attack.targetX, playerCenterY - attack.targetY);
      if (dist <= 58) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'air_vortex',
          damage: Math.round(this.scaledElementalDamage * 0.9),
          damageType: 'air',
          unblockable: false,
          knockbackX: (playerCenterX >= attack.targetX ? 1 : -1) * 190,
          knockbackY: -220,
        });
      }
      return;
    }

    if (attack.id === 'gust_blast') {
      this.scene.cameras.main.shake(140, 0.004);
      const dx = (playerCenterX - bossCenterX) * attack.aimDir;
      const dy = Math.abs(playerCenterY - bossCenterY);
      if (dx >= -18 && dx <= 148 && dy <= 52) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'gust_blast',
          damage: Math.round(this.scaledElementalDamage * 0.85),
          damageType: 'air',
          unblockable: true,
          knockbackX: attack.aimDir * 290,
          knockbackY: -155,
        });
      }
      return;
    }

    if (attack.id === 'sky_dive') {
      const angle = Math.atan2(attack.targetY - bossCenterY, attack.targetX - bossCenterX);
      this.body.vx = Math.cos(angle) * 290;
      this.body.vy = Math.sin(angle) * 240;
      const dist = Math.hypot(playerCenterX - attack.targetX, playerCenterY - attack.targetY);
      if (dist <= 54) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'sky_dive',
          damage: Math.round(this.scaledPhysicalDamage * 1.15),
          damageType: 'air',
          unblockable: false,
          knockbackX: attack.aimDir * 220,
          knockbackY: -165,
        });
      }
      return;
    }

    // --- Final Boss (Lord of Ancient Balance) Phase 5 Patterns ---
    if (attack.id === 'prismatic_barrage') {
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: 430,
      });
      const baseSpecs: Array<{
        readonly delta: number;
        readonly kind: 'magma_bolt' | 'water_bolt' | 'boulder' | 'storm_bolt';
        readonly damageType: 'fire' | 'water' | 'earth' | 'air';
        readonly label: string;
        readonly statusEffectId?: StatusEffectId;
      }> = [
        { delta: -0.27, kind: 'magma_bolt', damageType: 'fire', label: 'Ateş Özü', statusEffectId: 'burning' },
        { delta: -0.09, kind: 'water_bolt', damageType: 'water', label: 'Su Özü', statusEffectId: 'wet' },
        { delta: 0.09, kind: 'boulder', damageType: 'earth', label: 'Toprak Özü' },
        { delta: 0.27, kind: 'storm_bolt', damageType: 'air', label: 'Hava Özü' },
      ];
      if (this.difficultyExtraProjectiles >= 1) {
        baseSpecs.push({
          delta: 0,
          kind: 'magma_bolt',
          damageType: 'fire',
          label: 'Denge Kıvılcımı',
          statusEffectId: 'burning',
        });
      }
      if (this.difficultyExtraProjectiles >= 2) {
        baseSpecs.push({
          delta: 0.4,
          kind: 'storm_bolt',
          damageType: 'air',
          label: 'Denge Fırtınası',
        });
      }
      for (const spec of baseSpecs) {
        const angle = baseAngle + spec.delta;
        const speed = spec.kind === 'boulder' ? 380 : 450;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: spec.kind,
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (spec.kind === 'boulder' ? 35 : 0),
          damage: Math.round(this.scaledElementalDamage * 0.92),
          damageType: spec.damageType,
          isCrit: false,
          label: spec.label,
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: spec.statusEffectId,
          statusDurationMs: spec.statusEffectId ? 2600 : undefined,
          statusPower: spec.statusEffectId === 'burning' ? 7 : 1,
          knockbackStrength: 22,
        });
      }
      return;
    }

    if (attack.id === 'balance_nova') {
      this.scene.cameras.main.shake(300, 0.011);
      const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (dist <= 136) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'balance_nova',
          damage: Math.round(this.scaledElementalDamage * 1.35),
          damageType: 'fire',
          unblockable: true,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 280,
          knockbackY: -205,
          statusEffectId: 'burning',
          statusDurationMs: 2600,
          statusPower: 8,
        });
      }
      return;
    }

    // Phase 8.2 Ancient Echoes new attack patterns (all via existing 64-cap ProjectilePool)
    if (attack.id === 'echo_meteor_cross') {
      this.scene.cameras.main.shake(170, 0.006);
      const speed = 420;
      const angles = [
        Math.PI * 0.25,
        Math.PI * 0.75,
        Math.PI * 1.25,
        Math.PI * 1.75,
        computePredictiveAimAngle({
          originX: bossCenterX,
          originY: bossCenterY,
          targetX: playerCenterX,
          targetY: playerCenterY,
          targetVx: this.playerVxEst,
          targetVy: this.playerVyEst,
          projectileSpeedPx: speed,
        }),
      ];
      for (const angle of angles) {
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'magma_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.96),
          damageType: 'fire',
          isCrit: false,
          label: 'Kül Haçı',
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: 'burning',
          statusDurationMs: 3200,
          statusPower: 9,
          knockbackStrength: 24,
        });
      }
      return;
    }

    if (attack.id === 'echo_maelstrom_ring') {
      const boltCount = 6 + Math.min(2, this.difficultyExtraProjectiles);
      const offset = (this.animTimeMs * 0.002) % (Math.PI * 2);
      const speed = 370;
      for (let i = 0; i < boltCount; i += 1) {
        const angle = offset + (i / boltCount) * Math.PI * 2;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'water_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.92),
          damageType: 'water',
          isCrit: false,
          label: 'Girdap Çemberi',
          sourceName: this.bossData.name,
          ttlSec: 2.1,
          statusEffectId: 'slow',
          statusDurationMs: 2600,
          statusPower: 1,
          knockbackStrength: 22,
        });
      }
      return;
    }

    if (attack.id === 'echo_tectonic_barrage') {
      this.scene.cameras.main.shake(240, 0.008);
      const count = 5 + Math.min(1, this.difficultyExtraProjectiles);
      const aimDir = playerCenterX >= bossCenterX ? 1 : -1;
      for (let i = 0; i < count; i += 1) {
        const speed = 340 + i * 24;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'boulder',
          x: bossCenterX,
          y: bossCenterY - 8,
          vx: aimDir * speed,
          vy: -130 - (i % 3) * 28,
          damage: Math.round(this.scaledPhysicalDamage * 1.0),
          damageType: 'earth',
          isCrit: false,
          label: 'Tektonik Kaya',
          sourceName: this.bossData.name,
          ttlSec: 2.2,
          statusEffectId: 'slow',
          statusDurationMs: 2400,
          statusPower: 1,
          knockbackStrength: 34,
        });
      }
      return;
    }

    if (attack.id === 'echo_tempest_spiral') {
      const boltCount = 6 + Math.min(2, this.difficultyExtraProjectiles);
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: 430,
      });
      for (let i = 0; i < boltCount; i += 1) {
        const angle = baseAngle + (i / boltCount) * Math.PI * 2 + 0.32;
        const speed = 390 + (i % 2) * 90;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'storm_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.94),
          damageType: 'air',
          isCrit: false,
          label: 'Kasırga Spirali',
          sourceName: this.bossData.name,
          ttlSec: 1.9,
          knockbackStrength: 28,
        });
      }
      return;
    }

    // v1.6.1 Frost Lord attack patterns
    if (attack.id === 'frost_volley') {
      const frostSpeed = 400;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: frostSpeed,
      });
      const isPhase2 = this.currentPhase.phaseNumber >= 2;
      const spread =
        isPhase2 || this.difficultyExtraProjectiles >= 2
          ? [-0.34, -0.17, 0, 0.17, 0.34]
          : this.difficultyExtraProjectiles === 1
            ? [-0.26, -0.09, 0.09, 0.26]
            : [-0.22, 0, 0.22];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'ice_shard',
          x: bossCenterX,
          y: bossCenterY - 4,
          vx: Math.cos(angle) * frostSpeed,
          vy: Math.sin(angle) * frostSpeed,
          damage: Math.round(this.scaledElementalDamage * 0.9),
          damageType: 'frost',
          isCrit: false,
          label: 'Buz Kıymığı',
          sourceName: this.bossData.name,
          ttlSec: 2.0,
          statusEffectId: 'chilled',
          statusDurationMs: 3200,
          statusPower: 30,
          knockbackStrength: 18,
        });
      }
      return;
    }

    if (attack.id === 'ice_pillars') {
      this.scene.cameras.main.shake(170, 0.006);
      for (const pillar of attack.pillarPositions) {
        const inX = Math.abs(playerCenterX - pillar.x) <= ROOT_STRIKE_PILLAR_HALF_W + 7;
        const inY =
          playerCenterY <= pillar.groundY + 6 &&
          playerCenterY >= pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT - 12;
        if (inX && inY) {
          this.callbacks.onBossHitPlayer({
            bossId: this.bossData.id,
            bossName: this.bossData.name,
            attackId: 'ice_pillars',
            damage: Math.round(this.scaledElementalDamage * 1.12),
            damageType: 'frost',
            unblockable: false,
            knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 165,
            knockbackY: -190,
            statusEffectId: 'chilled',
            statusDurationMs: 3500,
            statusPower: 30,
          });
          break;
        }
      }
      return;
    }

    if (attack.id === 'frost_shield') {
      this.statusManager.apply({
        id: 'shielded',
        durationMs: 3600,
        power: 0.35,
      });
      this.spawnFloatingText('BUZ KALKANI!', '#7dd3fc');
      return;
    }

    if (attack.id === 'glacial_nova') {
      this.scene.cameras.main.shake(280, 0.01);
      const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (dist <= 132) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'glacial_nova',
          damage: Math.round(this.scaledElementalDamage * 1.32),
          damageType: 'frost',
          unblockable: true,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 270,
          knockbackY: -195,
          statusEffectId: 'chilled',
          statusDurationMs: 4200,
          statusPower: 35,
        });
      }
      return;
    }

    // v1.8.1 Storm Titan attack patterns
    if (attack.id === 'volt_barrage') {
      soundEngine.playSfx('electric_zap');
      const voltSpeed = 470;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: voltSpeed,
      });
      const isPhase2 = this.currentPhase.phaseNumber >= 2;
      const spread =
        isPhase2 || this.difficultyExtraProjectiles >= 2
          ? [-0.34, -0.17, 0, 0.17, 0.34]
          : this.difficultyExtraProjectiles === 1
            ? [-0.26, -0.09, 0.09, 0.26]
            : [-0.22, 0, 0.22];
      for (const delta of spread) {
        const angle = baseAngle + delta;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'spark_bolt',
          x: bossCenterX,
          y: bossCenterY - 4,
          vx: Math.cos(angle) * voltSpeed,
          vy: Math.sin(angle) * voltSpeed,
          damage: Math.round(this.scaledElementalDamage * 0.92),
          damageType: 'lightning',
          isCrit: false,
          label: 'Volt Kıvılcımı',
          sourceName: this.bossData.name,
          ttlSec: 1.8,
          statusEffectId: 'shocked',
          statusDurationMs: 3200,
          statusPower: 26,
          knockbackStrength: 18,
        });
      }
      return;
    }

    if (attack.id === 'sky_lightning_pillars') {
      this.scene.cameras.main.shake(185, 0.0065);
      soundEngine.playSfx('thunder_crack');
      let hitPlayer = false;
      for (const pillar of attack.pillarPositions) {
        this.combatVfxPool?.spawnLightningBolt(
          pillar.x,
          pillar.groundY - 172,
          pillar.x,
          pillar.groundY,
          { color: 0xfde047, accentColor: 0x38bdf8, durationMs: 320 }
        );
        this.combatVfxPool?.spawnShockwaveRing(
          pillar.x,
          pillar.groundY - 4,
          30,
          0xfacc15,
          0x38bdf8,
          false,
          240
        );
        if (!hitPlayer) {
          const inX = Math.abs(playerCenterX - pillar.x) <= 22;
          const inY =
            playerCenterY <= pillar.groundY + 8 && playerCenterY >= pillar.groundY - 134;
          if (inX && inY) {
            hitPlayer = true;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'sky_lightning_pillars',
              damage: Math.round(this.scaledElementalDamage * 1.12),
              damageType: 'lightning',
              unblockable: false,
              knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 170,
              knockbackY: -185,
              statusEffectId: 'shocked',
              statusDurationMs: 3600,
              statusPower: 28,
            });
          }
        }
      }
      return;
    }

    if (attack.id === 'static_barrier') {
      this.statusManager.apply({
        id: 'shielded',
        durationMs: 3600,
        power: 0.35,
      });
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        54,
        0xfacc15,
        0x38bdf8,
        true,
        320
      );
      soundEngine.playSfx('electric_zap');
      this.spawnFloatingText('STATİK BARİYER!', '#facc15');
      return;
    }

    if (attack.id === 'titan_overload_nova') {
      this.scene.cameras.main.shake(300, 0.011);
      soundEngine.playSfx('thunder_crack');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        136,
        0xfacc15,
        0x38bdf8,
        true,
        380
      );
      const arcAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      for (const ang of arcAngles) {
        this.combatVfxPool?.spawnLightningBolt(
          bossCenterX,
          bossCenterY,
          bossCenterX + Math.cos(ang) * 124,
          bossCenterY + Math.sin(ang) * 124,
          { color: 0xfde047, accentColor: 0x38bdf8, durationMs: 300 }
        );
      }
      const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (dist <= 136) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'titan_overload_nova',
          damage: Math.round(this.scaledElementalDamage * 1.34),
          damageType: 'lightning',
          unblockable: true,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 280,
          knockbackY: -200,
          statusEffectId: 'shocked',
          statusDurationMs: 4200,
          statusPower: 32,
        });
      }
      return;
    }

    // =========================================================================
    // v4.2.1 OUTER REALM BOSS PATTERNS (Void Eye Devourer & Crimson Pharaoh)
    // =========================================================================
    if (attack.id === 'void_blink_intercept') {
      const destX = Math.max(
        TILE_SIZE * 2,
        Math.min((world.width - 3) * TILE_SIZE, attack.targetX)
      );
      const destY = Math.max(
        TILE_SIZE * 2,
        Math.min((world.height - 3) * TILE_SIZE, attack.targetY)
      );
      // Departure rift burst
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        42,
        0xa855f7,
        0xe879f9,
        false,
        220
      );
      // Terrain-phasing teleport 120-160px ahead of fleeing player
      this.body.x = destX - this.body.width * 0.5;
      this.body.y = destY - this.body.height * 0.5;
      this.lungePhaseMs = 460;
      const newCenterX = this.body.x + this.body.width * 0.5;
      const newCenterY = this.body.y + this.body.height * 0.5;
      const lungeAngle = Math.atan2(playerCenterY - newCenterY, playerCenterX - newCenterX);
      const lungeSpeed = this.currentPhase.phaseNumber >= 2 ? 470 : 420;
      this.body.vx = Math.cos(lungeAngle) * lungeSpeed;
      this.body.vy = Math.sin(lungeAngle) * lungeSpeed;
      soundEngine.playSfx('electric_zap');
      this.scene.cameras.main.shake(150, 0.005);
      this.combatVfxPool?.spawnShockwaveRing(
        newCenterX,
        newCenterY,
        56,
        0xc084fc,
        0xf0abfc,
        true,
        260
      );
      const dist = Math.hypot(playerCenterX - newCenterX, playerCenterY - newCenterY);
      if (dist <= 64) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'void_blink_intercept',
          damage: Math.round(this.scaledPhysicalDamage * 1.12),
          damageType: 'lightning',
          unblockable: false,
          knockbackX: (playerCenterX >= newCenterX ? 1 : -1) * 210,
          knockbackY: -140,
          statusEffectId: 'shocked',
          statusDurationMs: 2800,
          statusPower: 22,
        });
      }
      return;
    }

    if (attack.id === 'astral_fan_volley') {
      const count =
        (this.currentPhase.phaseNumber >= 2 ? 7 : 5) + this.difficultyExtraProjectiles;
      const speed = 455;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: speed,
      });
      const halfSpread = this.currentPhase.phaseNumber >= 2 ? 0.52 : 0.4;
      soundEngine.playSfx('electric_zap');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        44,
        0xa855f7,
        0xe879f9,
        false,
        220
      );
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const angle = baseAngle + t * halfSpread * 2;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'void_rift_bolt',
          x: bossCenterX,
          y: bossCenterY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.9),
          damageType: 'lightning',
          isCrit: false,
          label: 'Astral Işın',
          sourceName: this.bossData.name,
          ttlSec: 1.85,
          knockbackStrength: 10,
          statusEffectId: 'shocked',
          statusDurationMs: 2800,
          statusPower: 22,
        });
      }
      return;
    }

    if (attack.id === 'void_wisp_summon') {
      const count = Math.min(2, Math.max(1, this.currentPhase.summonMinionCount ?? 2));
      const baseTx = Math.floor(bossCenterX / TILE_SIZE);
      const baseTy = Math.floor(bossCenterY / TILE_SIZE);
      const positions = [
        { tileX: Math.max(2, baseTx - 4), tileY: Math.max(3, baseTy - 1) },
        { tileX: Math.min(world.width - 3, baseTx + 4), tileY: Math.max(3, baseTy - 1) },
      ];
      this.minionSummonCooldownMs = 11_000;
      soundEngine.playSfx('spell_cast');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        72,
        0xc084fc,
        0x7c3aed,
        true,
        280
      );
      this.callbacks.onSummonMinions(positions, count);
      this.spawnFloatingText('ASTRAL RUH ÇAĞRISI!', '#e879f9');
      return;
    }

    if (attack.id === 'solar_pillar_line') {
      this.scene.cameras.main.shake(190, 0.0065);
      soundEngine.playSfx('spell_cast');
      let hitPlayer = false;
      for (const pillar of attack.pillarPositions) {
        this.combatVfxPool?.spawnShockwaveRing(
          pillar.x,
          pillar.groundY - 6,
          38,
          0xf59e0b,
          0xef4444,
          false,
          280
        );
        if (!hitPlayer) {
          const inX = Math.abs(playerCenterX - pillar.x) <= ROOT_STRIKE_PILLAR_HALF_W + 10;
          const inY =
            playerCenterY <= pillar.groundY + 10 &&
            playerCenterY >= pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT - 16;
          if (inX && inY) {
            hitPlayer = true;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'solar_pillar_line',
              damage: Math.round(this.scaledElementalDamage * 1.08),
              damageType: 'fire',
              unblockable: false,
              knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 180,
              knockbackY: -170,
              statusEffectId: 'burning',
              statusDurationMs: 4000,
              statusPower: 10,
            });
          }
        }
      }
      return;
    }

    if (attack.id === 'solar_disk_volley') {
      const count =
        (this.currentPhase.phaseNumber >= 2 ? 6 : 4) + this.difficultyExtraProjectiles;
      const speed = 445;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: speed,
      });
      const halfSpread = this.currentPhase.phaseNumber >= 2 ? 0.48 : 0.34;
      soundEngine.playSfx('spell_cast');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        42,
        0xf59e0b,
        0xdc2626,
        false,
        220
      );
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const angle = baseAngle + t * halfSpread * 2;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'crimson_beam',
          x: bossCenterX,
          y: bossCenterY - 4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.92),
          damageType: 'fire',
          isCrit: false,
          label: 'Güneş Diski',
          sourceName: this.bossData.name,
          ttlSec: 1.8,
          knockbackStrength: 10,
          statusEffectId: 'burning',
          statusDurationMs: 3600,
          statusPower: 8,
        });
      }
      return;
    }

    if (attack.id === 'pharaoh_chain_dash') {
      this.lungePhaseMs = 460;
      const dashAngle = Math.atan2(
        attack.targetY - bossCenterY,
        attack.targetX - bossCenterX
      );
      const dashSpeed = this.currentPhase.phaseNumber >= 2 ? 500 : 445;
      this.body.vx = Math.cos(dashAngle) * dashSpeed;
      this.body.vy = Math.sin(dashAngle) * dashSpeed;
      soundEngine.playSfx('sword_swing');
      this.scene.cameras.main.shake(150, 0.005);
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        48,
        0xf59e0b,
        0xef4444,
        true,
        240
      );
      const dist = Math.hypot(playerCenterX - bossCenterX, playerCenterY - bossCenterY);
      if (dist <= 92) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'pharaoh_chain_dash',
          damage: Math.round(this.scaledPhysicalDamage * 1.15),
          damageType: 'fire',
          unblockable: false,
          knockbackX: (playerCenterX >= bossCenterX ? 1 : -1) * 230,
          knockbackY: -155,
          statusEffectId: 'burning',
          statusDurationMs: 3800,
          statusPower: 9,
        });
      }
      return;
    }

    if (attack.id === 'solar_rain_barrage') {
      const boltCount = 7 + this.difficultyExtraProjectiles;
      const rainSpanPx = 280;
      const skyY = Math.max(TILE_SIZE * 2, playerCenterY - 190);
      soundEngine.playSfx('thunder_crack');
      this.scene.cameras.main.shake(200, 0.007);
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        68,
        0xef4444,
        0xfbbf24,
        true,
        300
      );
      for (let i = 0; i < boltCount; i += 1) {
        const ratio = boltCount === 1 ? 0 : i / (boltCount - 1) - 0.5;
        const spawnX = Math.max(
          TILE_SIZE * 2,
          Math.min(
            (world.width - 2) * TILE_SIZE,
            playerCenterX + this.playerVxEst * 0.32 + ratio * rainSpanPx
          )
        );
        const driftVx = -ratio * 75 + this.playerVxEst * 0.15;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'crimson_beam',
          x: spawnX,
          y: skyY - Math.abs(ratio) * 32,
          vx: driftVx,
          vy: 425,
          damage: Math.round(this.scaledElementalDamage * 0.94),
          damageType: 'fire',
          isCrit: false,
          label: 'Güneş Yağmuru',
          sourceName: this.bossData.name,
          ttlSec: 1.75,
          knockbackStrength: 9,
          statusEffectId: 'burning',
          statusDurationMs: 3800,
          statusPower: 9,
        });
      }
      // Summon 1-2 Scarlet Wraiths in Phase 2 while respecting EnemyPool <= 24
      if (this.minionSummonCooldownMs <= 0 && this.callbacks.canSummonMinions()) {
        const count = Math.min(2, Math.max(1, this.currentPhase.summonMinionCount ?? 2));
        const baseTx = Math.floor(bossCenterX / TILE_SIZE);
        const baseTy = Math.floor(bossCenterY / TILE_SIZE);
        const positions = [
          { tileX: Math.max(2, baseTx - 4), tileY: Math.max(3, baseTy - 1) },
          { tileX: Math.min(world.width - 3, baseTx + 4), tileY: Math.max(3, baseTy - 1) },
        ];
        this.minionSummonCooldownMs = 11_000;
        this.callbacks.onSummonMinions(positions, count);
      }
      return;
    }

    if (attack.id === 'ether_rift_pillars') {
      this.scene.cameras.main.shake(200, 0.007);
      soundEngine.playSfx('thunder_crack');
      let hitPlayer = false;
      for (const pillar of attack.pillarPositions) {
        this.combatVfxPool?.spawnShockwaveRing(
          pillar.x,
          pillar.groundY - 6,
          42,
          0x2dd4bf,
          0x6366f1,
          true,
          290
        );
        if (!hitPlayer) {
          const inX = Math.abs(playerCenterX - pillar.x) <= ROOT_STRIKE_PILLAR_HALF_W + 12;
          const inY =
            playerCenterY <= pillar.groundY + 12 &&
            playerCenterY >= pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT - 18;
          if (inX && inY) {
            hitPlayer = true;
            this.callbacks.onBossHitPlayer({
              bossId: this.bossData.id,
              bossName: this.bossData.name,
              attackId: 'ether_rift_pillars',
              damage: Math.round(this.scaledElementalDamage * 1.12),
              damageType: 'lightning',
              unblockable: false,
              knockbackX: (playerCenterX >= pillar.x ? 1 : -1) * 195,
              knockbackY: -180,
              statusEffectId: 'shocked',
              statusDurationMs: 4000,
              statusPower: 12,
            });
          }
        }
      }
      return;
    }

    if (attack.id === 'abyss_crescent_volley') {
      const count =
        (this.currentPhase.phaseNumber >= 2 ? 6 : 4) + this.difficultyExtraProjectiles;
      const speed = 420;
      const baseAngle = computePredictiveAimAngle({
        originX: bossCenterX,
        originY: bossCenterY,
        targetX: playerCenterX,
        targetY: playerCenterY,
        targetVx: this.playerVxEst,
        targetVy: this.playerVyEst,
        projectileSpeedPx: speed,
      });
      const halfSpread = this.currentPhase.phaseNumber >= 2 ? 0.52 : 0.36;
      soundEngine.playSfx('spell_cast');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        46,
        0x2dd4bf,
        0x581c87,
        false,
        240
      );
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const angle = baseAngle + t * halfSpread * 2;
        this.callbacks.onSpawnProjectile?.({
          owner: 'enemy',
          kind: 'abyss_crescent',
          x: bossCenterX,
          y: bossCenterY - 4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          damage: Math.round(this.scaledElementalDamage * 0.96),
          damageType: 'lightning',
          isCrit: false,
          label: 'Uçurum Eter Hilali',
          sourceName: this.bossData.name,
          ttlSec: 1.9,
          knockbackStrength: 12,
          statusEffectId: 'shocked',
          statusDurationMs: 3600,
          statusPower: 10,
        });
      }
      return;
    }

    if (attack.id === 'abyss_blink_rend') {
      // Teleport to intercept point and cleave with dark-ether rend
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        44,
        0x581c87,
        0x2dd4bf,
        false,
        220
      );
      this.body.x = attack.targetX - this.body.width / 2;
      this.body.y = attack.targetY - this.body.height / 2;
      const newCenterX = this.body.x + this.body.width / 2;
      const newCenterY = this.body.y + this.body.height / 2;
      const lungeAngle = Math.atan2(playerCenterY - newCenterY, playerCenterX - newCenterX);
      const lungeSpeed = this.currentPhase.phaseNumber >= 2 ? 470 : 410;
      this.body.vx = Math.cos(lungeAngle) * lungeSpeed;
      this.body.vy = Math.sin(lungeAngle) * lungeSpeed;
      this.lungePhaseMs = 420;
      soundEngine.playSfx('sword_swing');
      this.scene.cameras.main.shake(180, 0.0065);
      this.combatVfxPool?.spawnShockwaveRing(
        newCenterX,
        newCenterY,
        64,
        0x2dd4bf,
        0x6366f1,
        true,
        280
      );
      const dist = Math.hypot(playerCenterX - newCenterX, playerCenterY - newCenterY);
      if (dist <= 98) {
        this.callbacks.onBossHitPlayer({
          bossId: this.bossData.id,
          bossName: this.bossData.name,
          attackId: 'abyss_blink_rend',
          damage: Math.round(this.scaledPhysicalDamage * 1.18),
          damageType: 'lightning',
          unblockable: false,
          knockbackX: (playerCenterX >= newCenterX ? 1 : -1) * 240,
          knockbackY: -165,
          statusEffectId: 'shocked',
          statusDurationMs: 4000,
          statusPower: 12,
        });
      }
      return;
    }

    if (attack.id === 'abyss_wisp_summon') {
      const count = Math.min(2, Math.max(1, this.currentPhase.summonMinionCount ?? 2));
      const baseTx = Math.floor(bossCenterX / TILE_SIZE);
      const baseTy = Math.floor(bossCenterY / TILE_SIZE);
      const positions = [
        { tileX: Math.max(2, baseTx - 4), tileY: Math.max(3, baseTy - 1) },
        { tileX: Math.min(world.width - 3, baseTx + 4), tileY: Math.max(3, baseTy - 1) },
      ];
      this.minionSummonCooldownMs = 11_000;
      soundEngine.playSfx('spell_cast');
      this.combatVfxPool?.spawnShockwaveRing(
        bossCenterX,
        bossCenterY,
        74,
        0x2dd4bf,
        0x581c87,
        true,
        280
      );
      this.callbacks.onSummonMinions(positions, count);
      this.spawnFloatingText('ETER RUHU ÇAĞRISI!', '#2dd4bf');
    }
  }

  private findGroundSurfaceY(world: WorldData, worldX: number, hintY: number): number {
    const tx = Math.max(1, Math.min(world.width - 2, Math.floor(worldX / TILE_SIZE)));
    const startTy = Math.max(2, Math.min(world.height - 4, Math.floor(hintY / TILE_SIZE) - 2));
    if (isBlockSolid(world.getFg(tx, startTy))) {
      let scanUp = startTy;
      while (scanUp > 2 && isBlockSolid(world.getFg(tx, scanUp - 1))) {
        scanUp -= 1;
      }
      return scanUp * TILE_SIZE;
    }
    for (let ty = startTy; ty < Math.min(world.height - 2, startTy + 16); ty += 1) {
      if (isBlockSolid(world.getFg(tx, ty))) {
        return ty * TILE_SIZE;
      }
    }
    return hintY + 8;
  }

  private syncSpritePosition(): void {
    const footX = Math.round(this.body.x + this.body.width / 2);
    const footY = Math.round(this.body.y + this.body.height);
    const mode = this.currentPhase?.movementModeOverride ?? this.bossData?.movementMode ?? 'ground';
    const isAerial = mode === 'flying' || mode === 'glide_dive';
    const breathWave = Math.sin(this.animTimeMs * 0.0046);
    const bob = isAerial ? Math.sin(this.animTimeMs * 0.0055) * 2.4 : breathWave * 1.2;
    const chargeProgress = this.pendingAttack
      ? Math.min(1, this.pendingAttack.elapsedMs / Math.max(1, this.pendingAttack.durationMs))
      : 0;
    const chargeSwell = chargeProgress > 0 ? 1 + Math.sin(chargeProgress * Math.PI) * 0.055 : 1;
    const scaleX = (1 - breathWave * 0.022) * chargeSwell;
    const scaleY = (1 + breathWave * 0.032) * chargeSwell;
    this.sprite.setPosition(footX, footY + bob);
    this.sprite.setScale(scaleX, scaleY);
    this.sprite.setFlipX(this.facing > 0);
  }

  private updateVisualTints(): void {
    if (this.hurtFlashMs > 0) {
      this.sprite.setTintFill(0xffffff);
      return;
    }
    const isFrostBoss =
      Boolean(this.bossData?.elements.includes('frost')) ||
      this.currentPhase?.activeElement === 'frost';
    const isLightningBoss =
      Boolean(this.bossData?.elements.includes('lightning')) ||
      this.currentPhase?.activeElement === 'lightning';
    if (this.phaseFlashMs > 0) {
      this.sprite.setTint(isFrostBoss ? 0xe0f2fe : isLightningBoss ? 0xfef08a : 0xfde047);
      return;
    }
    if (this.statusManager.isShielded()) {
      const shieldTint = isFrostBoss ? 0xbae6fd : isLightningBoss ? 0xfef08a : 0xfdba74;
      this.sprite.setTint(shieldTint);
      return;
    }
    if (this.pendingAttack) {
      const pulse = Math.floor(this.animTimeMs / 90) % 2 === 0;
      if (isFrostBoss) {
        this.sprite.setTint(
          this.pendingAttack.unblockable
            ? pulse
              ? 0xf87171
              : 0xe0f2fe
            : pulse
              ? 0xffffff
              : 0xbae6fd
        );
      } else if (isLightningBoss) {
        this.sprite.setTint(
          this.pendingAttack.unblockable
            ? pulse
              ? 0xf87171
              : 0xfef08a
            : pulse
              ? 0xffffff
              : 0x38bdf8
        );
      } else {
        this.sprite.setTint(
          this.pendingAttack.unblockable
            ? pulse
              ? 0xf87171
              : 0xfef08a
            : pulse
              ? 0xbae6fd
              : 0xfde68a
        );
      }
      return;
    }
    if (
      this.currentPhase?.arenaEffectId === 'armor_shattered' ||
      this.currentPhase?.arenaEffectId === 'echo_quake_shatter'
    ) {
      this.sprite.setTint(0xfcd34d);
      return;
    }
    if (this.currentPhase?.activeElement === 'balance') {
      const cycleColors = [0xf97316, 0x06b6d4, 0x84cc16, 0x38bdf8, 0xc084fc] as const;
      const idx = Math.floor(this.animTimeMs / 180) % cycleColors.length;
      this.sprite.setTint(cycleColors[idx]);
      return;
    }
    if (
      this.currentPhase?.activeElement === 'frost' ||
      this.currentPhase?.activeElement === 'lightning'
    ) {
      this.sprite.clearTint();
      return;
    }
    if (this.currentPhase?.activeElement) {
      const accent = Phaser.Display.Color.HexStringToColor(this.currentPhase.accentHex).color;
      this.sprite.setTint(accent);
      return;
    }
    if (this.currentPhase?.phaseNumber === 3) {
      this.sprite.setTint(0xfecaca);
      return;
    }
    this.sprite.clearTint();
  }

  private renderTelegraphsAndEffects(): void {
    const g = this.telegraphGraphics;
    g.clear();

    const bossCenterX = this.body.x + this.body.width / 2;
    const bossCenterY = this.body.y + this.body.height / 2;
    const bossFootY = this.body.y + this.body.height;

    // Crisp pixel-art aura indicators (zero vector ellipses/circles on boss sprite)
    if (this.currentPhase) {
      const auraColor = Phaser.Display.Color.HexStringToColor(this.currentPhase.accentHex).color;
      const cx = Math.round(bossCenterX);
      const cy = Math.round(bossCenterY);

      if (this.phaseThroughTerrain) {
        g.fillStyle(0xf43f5e, 0.85);
        for (let k = 0; k < 8; k += 1) {
          const a = (k / 8) * Math.PI * 2 + this.animTimeMs * 0.005;
          g.fillRect(Math.round(cx + Math.cos(a) * 34) - 1, Math.round(cy + Math.sin(a) * 34) - 1, 3, 3);
        }
      }

      if (this.bossData?.tier === 'echo') {
        g.fillStyle(0xc084fc, 0.78);
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2 - this.animTimeMs * 0.003;
          g.fillRect(Math.round(cx + Math.cos(a) * 36) - 1, Math.round(cy + Math.sin(a) * 28) - 1, 3, 3);
        }
      }

      if (
        this.currentPhase.arenaEffectId === 'armor_shattered' ||
        this.currentPhase.arenaEffectId === 'echo_quake_shatter'
      ) {
        g.fillStyle(0xfbbf24, 0.8);
        g.fillRect(cx - 26, cy - 30, 6, 2);
        g.fillRect(cx + 20, cy - 30, 6, 2);
      } else {
        // Subtle 2x2 pixel phase sparks at corners
        g.fillStyle(auraColor, 0.55);
        const bob = Math.round(Math.sin(this.animTimeMs * 0.006) * 3);
        g.fillRect(cx - 34, cy - 18 + bob, 2, 2);
        g.fillRect(cx + 32, cy - 18 - bob, 2, 2);
      }
    }

    if (this.statusManager.isShielded()) {
      const shieldColor =
        this.currentPhase?.activeElement === 'frost'
          ? 0x38bdf8
          : this.currentPhase?.activeElement === 'lightning'
            ? 0xfacc15
            : 0xfb923c;
      const cx = Math.round(bossCenterX);
      const cy = Math.round(bossCenterY);
      // Crisp pixel shield brackets
      g.fillStyle(shieldColor, 0.88);
      g.fillRect(cx - 32, cy - 28, 10, 2);
      g.fillRect(cx - 32, cy - 28, 2, 10);
      g.fillRect(cx + 22, cy - 28, 10, 2);
      g.fillRect(cx + 30, cy - 28, 2, 10);
      g.fillRect(cx - 32, cy + 26, 10, 2);
      g.fillRect(cx - 32, cy + 18, 2, 10);
      g.fillRect(cx + 22, cy + 26, 10, 2);
      g.fillRect(cx + 30, cy + 18, 2, 10);
    }

    // Phase 2 & Echo Arena Effects
    const effectId = this.currentPhase?.arenaEffectId;
    if (
      (effectId === 'lava_hazards' || effectId === 'echo_inferno_floor') &&
      this.lavaPools.length > 0
    ) {
      const isEcho = effectId === 'echo_inferno_floor';
      const pulse = 0.55 + Math.sin(this.animTimeMs * 0.01) * 0.25;
      for (const pool of this.lavaPools) {
        g.fillStyle(isEcho ? 0xc026d3 : 0xea580c, 0.48 * pulse);
        g.fillRect(pool.x - pool.halfWidthPx, pool.groundY - 8, pool.halfWidthPx * 2, 8);
        g.lineStyle(2, isEcho ? 0xfb923c : 0xfacc15, 0.92 * pulse);
        g.strokeRect(pool.x - pool.halfWidthPx, pool.groundY - 8, pool.halfWidthPx * 2, 8);
      }
    } else if (
      effectId === 'water_currents' ||
      effectId === 'shifting_winds' ||
      effectId === 'blizzard_chill' ||
      effectId === 'supercell_storm' ||
      effectId === 'echo_abyssal_surge' ||
      effectId === 'echo_cyclone_gale'
    ) {
      const color =
        effectId === 'water_currents'
          ? 0x22d3ee
          : effectId === 'blizzard_chill'
            ? 0xbae6fd
            : effectId === 'supercell_storm'
              ? 0xfacc15
              : effectId === 'echo_abyssal_surge'
                ? 0xa855f7
                : effectId === 'echo_cyclone_gale'
                  ? 0xc084fc
                  : 0x7dd3fc;
      const speedMult =
        effectId === 'echo_abyssal_surge' || effectId === 'echo_cyclone_gale'
          ? 0.22
          : effectId === 'blizzard_chill' || effectId === 'supercell_storm'
            ? 0.2
            : 0.14;
      const travel = ((this.animTimeMs * speedMult) % 90) * this.arenaFlowDir;
      g.lineStyle(2, color, effectId === 'blizzard_chill' ? 0.78 : 0.68);
      for (let i = -2; i <= 2; i += 1) {
        const y = bossCenterY + i * 24;
        const x1 = bossCenterX - 96 + travel;
        const x2 = x1 + this.arenaFlowDir * 42;
        const y2 = effectId === 'blizzard_chill' || effectId === 'supercell_storm' ? y + 10 : y;
        g.lineBetween(x1, y, x2, y2);
      }
      if (effectId === 'supercell_storm' && this.supercellTelegraph) {
        const sp = Math.min(
          1,
          this.supercellTelegraph.elapsedMs / Math.max(1, this.supercellTelegraph.durationMs)
        );
        const sx = this.supercellTelegraph.x;
        const sy = this.supercellTelegraph.groundY;
        g.fillStyle(0xfacc15, 0.18 + sp * 0.28);
        g.fillRect(sx - 12, sy - 140, 24, 140);
        g.lineStyle(2, 0xfef08a, 0.85);
        g.strokeCircle(sx, sy - 4, 12 + (1 - sp) * 14);
      }
    } else if (effectId === 'astral_rift_enrage') {
      const pulseR = 40 + Math.sin(this.animTimeMs * 0.008) * 10;
      g.lineStyle(2.4, 0xc084fc, 0.78);
      g.strokeCircle(bossCenterX, bossCenterY, pulseR);
      g.lineStyle(1.6, 0xe879f9, 0.6);
      g.strokeCircle(bossCenterX, bossCenterY, pulseR * 1.35);
    } else if (effectId === 'solar_wrath_halo') {
      const haloR = 44 + Math.sin(this.animTimeMs * 0.009) * 8;
      g.lineStyle(2.6, 0xf59e0b, 0.84);
      g.strokeCircle(bossCenterX, bossCenterY, haloR);
      g.lineStyle(1.8, 0xef4444, 0.65);
      g.strokeCircle(bossCenterX, bossCenterY, haloR * 1.28);
    } else if (effectId === 'abyss_sovereign_domain') {
      const domainR = 46 + Math.sin(this.animTimeMs * 0.0085) * 9;
      g.lineStyle(2.6, 0x2dd4bf, 0.85);
      g.strokeCircle(bossCenterX, bossCenterY, domainR);
      g.lineStyle(1.8, 0x6366f1, 0.68);
      g.strokeCircle(bossCenterX, bossCenterY, domainR * 1.32);
    }

    // Active Telegraph warning shapes + glowing element-colored boss charge aura
    if (this.pendingAttack) {
      const p = Math.min(1, this.pendingAttack.elapsedMs / Math.max(1, this.pendingAttack.durationMs));
      const alpha = 0.25 + p * 0.5;

      const elemAuraHex = this.currentPhase
        ? Phaser.Display.Color.HexStringToColor(this.currentPhase.accentHex).color
        : 0xfacc15;
      const chargeR = 24 + (1 - p) * 14;
      const pulseAlpha = 0.45 + Math.sin(this.animTimeMs * 0.024) * 0.22;
      g.fillStyle(elemAuraHex, 0.12 + p * 0.14);
      g.fillCircle(bossCenterX, bossCenterY, 22 + p * 8);
      g.lineStyle(2.2, elemAuraHex, Math.min(0.95, pulseAlpha + p * 0.3));
      g.strokeCircle(bossCenterX, bossCenterY, chargeR);
      g.lineStyle(1.4, 0xffffff, 0.45 + p * 0.4);
      g.strokeCircle(bossCenterX, bossCenterY, Math.max(14, chargeR * 0.72));
      for (let s = 0; s < 4; s += 1) {
        const ang = this.animTimeMs * 0.006 + (s * Math.PI) / 2;
        const sx = bossCenterX + Math.cos(ang) * chargeR;
        const sy = bossCenterY + Math.sin(ang) * chargeR;
        g.fillStyle(0xffffff, 0.85);
        g.fillCircle(sx, sy, 1.8);
      }

      this.warningText.setText(`⚠ ${this.pendingAttack.label}`);
      this.warningText.setPosition(bossCenterX, this.body.y - 8);
      this.warningText.setVisible(true);

      const atkId = this.pendingAttack.id;
      if (
        atkId === 'root_strike' ||
        atkId === 'targeted_eruption' ||
        atkId === 'rock_pillars' ||
        atkId === 'ice_pillars' ||
        atkId === 'solar_pillar_line' ||
        atkId === 'ether_rift_pillars'
      ) {
        const fillColor =
          atkId === 'ice_pillars'
            ? 0x38bdf8
            : atkId === 'ether_rift_pillars'
              ? 0x0d9488
              : atkId === 'solar_pillar_line'
                ? 0xdc2626
                : atkId === 'rock_pillars'
                  ? 0xf97316
                  : 0xef4444;
        const strokeColor =
          atkId === 'ice_pillars'
            ? 0xe0f2fe
            : atkId === 'ether_rift_pillars'
              ? 0x5eead4
              : atkId === 'solar_pillar_line'
                ? 0xfbbf24
                : 0xf97316;
        for (const pillar of this.pendingAttack.pillarPositions) {
          // Bright ground hazard warning fill + pulsing danger ring
          g.fillStyle(fillColor, Math.min(0.8, alpha * 0.68));
          g.fillRect(
            pillar.x - ROOT_STRIKE_PILLAR_HALF_W,
            pillar.groundY - 8,
            ROOT_STRIKE_PILLAR_HALF_W * 2,
            8
          );
          g.lineStyle(2.4, strokeColor, 0.96);
          g.strokeRect(
            pillar.x - ROOT_STRIKE_PILLAR_HALF_W,
            pillar.groundY - Math.round(ROOT_STRIKE_PILLAR_HEIGHT * p),
            ROOT_STRIKE_PILLAR_HALF_W * 2,
            Math.round(ROOT_STRIKE_PILLAR_HEIGHT * p)
          );
          g.lineStyle(2, atkId === 'ether_rift_pillars' ? 0x99f6e4 : 0xfef08a, 0.95);
          g.strokeEllipse(
            pillar.x,
            pillar.groundY - 2,
            (ROOT_STRIKE_PILLAR_HALF_W + 4) * 2 * (1.2 - p * 0.3),
            10
          );
        }
      } else if (atkId === 'void_blink_intercept' || atkId === 'abyss_blink_rend') {
        const isAbyssBlink = atkId === 'abyss_blink_rend';
        g.lineStyle(2.5, isAbyssBlink ? 0x2dd4bf : 0xc084fc, 0.9);
        g.lineBetween(bossCenterX, bossCenterY, this.pendingAttack.targetX, this.pendingAttack.targetY);
        g.fillStyle(isAbyssBlink ? 0x0d9488 : 0x7c3aed, alpha * 0.42);
        g.fillCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 16 + (1 - p) * 18);
        g.lineStyle(2.5, isAbyssBlink ? 0x99f6e4 : 0xf0abfc, 0.96);
        g.strokeCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 18 + (1 - p) * 18);
      } else if (atkId === 'pharaoh_chain_dash') {
        g.lineStyle(3.5, 0xf59e0b, 0.95);
        g.lineBetween(bossCenterX, bossCenterY, this.pendingAttack.targetX, this.pendingAttack.targetY);
        g.fillStyle(0xdc2626, alpha * 0.45);
        g.fillCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 18 + (1 - p) * 16);
        g.lineStyle(2.5, 0xfef08a, 0.98);
        g.strokeCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 20 + (1 - p) * 16);
      } else if (
        atkId === 'astral_fan_volley' ||
        atkId === 'solar_disk_volley' ||
        atkId === 'abyss_crescent_volley'
      ) {
        const baseAngle = Math.atan2(
          this.pendingAttack.targetY - bossCenterY,
          this.pendingAttack.targetX - bossCenterX
        );
        const fan =
          atkId === 'astral_fan_volley'
            ? (this.currentPhase?.phaseNumber ?? 1) >= 2
              ? [-0.52, -0.35, -0.17, 0, 0.17, 0.35, 0.52]
              : [-0.4, -0.2, 0, 0.2, 0.4]
            : [-0.36, -0.12, 0.12, 0.36];
        const rayCol =
          atkId === 'astral_fan_volley'
            ? 0xc084fc
            : atkId === 'abyss_crescent_volley'
              ? 0x2dd4bf
              : 0xf59e0b;
        g.lineStyle(2, rayCol, 0.48 + p * 0.46);
        for (const delta of fan) {
          const a = baseAngle + delta;
          g.lineBetween(
            bossCenterX,
            bossCenterY,
            bossCenterX + Math.cos(a) * (46 + p * 46),
            bossCenterY + Math.sin(a) * (46 + p * 46)
          );
        }
        g.lineStyle(
          2.2,
          atkId === 'astral_fan_volley'
            ? 0xf5d0fe
            : atkId === 'abyss_crescent_volley'
              ? 0x99f6e4
              : 0xfef08a,
          0.95
        );
        g.strokeCircle(bossCenterX, bossCenterY, 16 + p * 14);
      } else if (atkId === 'void_wisp_summon' || atkId === 'abyss_wisp_summon') {
        g.lineStyle(2.4, atkId === 'abyss_wisp_summon' ? 0x2dd4bf : 0xe879f9, 0.94);
        g.strokeCircle(bossCenterX - 54, bossCenterY - 8, 12 + p * 10);
        g.strokeCircle(bossCenterX + 54, bossCenterY - 8, 12 + p * 10);
      } else if (atkId === 'solar_rain_barrage') {
        g.fillStyle(0xf59e0b, alpha * 0.28);
        g.fillRect(this.pendingAttack.targetX - 140, this.pendingAttack.targetY - 190, 280, 18);
        g.lineStyle(2.5, 0xfef08a, 0.94);
        g.strokeCircle(bossCenterX, bossCenterY, 22 + p * 18);
      } else if (atkId === 'boss_lunge') {
        // v3.7.2 High-contrast bright red 0.45s lunge telegraph
        g.lineStyle(3.5, 0xef4444, 0.96);
        g.lineBetween(bossCenterX, bossCenterY, this.pendingAttack.targetX, this.pendingAttack.targetY);
        g.fillStyle(0xdc2626, alpha * 0.48);
        g.fillCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 18 + (1 - p) * 16);
        g.lineStyle(2.5, 0xfef08a, 0.98);
        g.strokeCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 20 + (1 - p) * 16);
      } else if (atkId === 'thorn_volley') {
        const baseAngle = Math.atan2(
          this.pendingAttack.targetY - bossCenterY,
          this.pendingAttack.targetX - bossCenterX
        );
        const fan = (this.currentPhase?.phaseNumber ?? 1) >= 2 ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.24, 0, 0.24];
        g.lineStyle(1.8, 0xf97316, 0.45 + p * 0.45);
        for (const delta of fan) {
          const a = baseAngle + delta;
          g.lineBetween(
            bossCenterX,
            bossCenterY - 4,
            bossCenterX + Math.cos(a) * (44 + p * 42),
            bossCenterY - 4 + Math.sin(a) * (44 + p * 42)
          );
        }
        g.lineStyle(2.2, 0xfef08a, 0.92);
        g.strokeCircle(bossCenterX, bossCenterY - 4, 15 + p * 12);
      } else if (atkId === 'earth_slam' || atkId === 'seismic_tremor' || atkId === 'stone_fist') {
        const maxR =
          atkId === 'seismic_tremor' ? 116 : atkId === 'stone_fist' ? 72 : EARTH_SLAM_RADIUS_PX;
        const currentRadius = Math.max(18, maxR * p);
        g.fillStyle(0xdc2626, alpha * 0.24);
        g.fillCircle(bossCenterX, bossFootY - 10, currentRadius);
        g.lineStyle(2.5, 0xfef08a, 0.95);
        g.strokeCircle(bossCenterX, bossFootY - 10, maxR);
      } else if (atkId === 'root_prison' || atkId === 'whirlpool' || atkId === 'air_vortex') {
        const r = atkId === 'whirlpool' ? 62 : atkId === 'air_vortex' ? 58 : ROOT_PRISON_RADIUS_PX;
        const col = atkId === 'whirlpool' ? 0x06b6d4 : atkId === 'air_vortex' ? 0x38bdf8 : 0x22c55e;
        const contractRadius = r * (1.25 - p * 0.35);
        g.fillStyle(col, alpha * 0.26);
        g.fillCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, r);
        g.lineStyle(2, 0xfacc15, 0.95);
        g.strokeCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, contractRadius);
      } else if (atkId === 'flame_wave' || atkId === 'tidal_wave' || atkId === 'gust_blast') {
        const len = atkId === 'gust_blast' ? 148 : atkId === 'tidal_wave' ? 136 : 124;
        const h = atkId === 'flame_wave' ? 28 : 42;
        const col = atkId === 'flame_wave' ? 0xf97316 : atkId === 'tidal_wave' ? 0x06b6d4 : 0x38bdf8;
        const startX = this.pendingAttack.aimDir > 0 ? bossCenterX : bossCenterX - len;
        g.fillStyle(col, alpha * 0.28);
        g.fillRect(startX, bossCenterY - h / 2, len, h);
        g.lineStyle(2, 0xfef08a, 0.92);
        g.strokeRect(startX, bossCenterY - h / 2, len * p, h);
      } else if (atkId === 'sky_dive') {
        g.lineStyle(2.5, 0x38bdf8, 0.9);
        g.lineBetween(bossCenterX, bossCenterY, this.pendingAttack.targetX, this.pendingAttack.targetY);
        g.strokeCircle(this.pendingAttack.targetX, this.pendingAttack.targetY, 18 + (1 - p) * 18);
      } else if (atkId === 'forest_call') {
        g.lineStyle(2, 0x4ade80, 0.9);
        g.strokeCircle(bossCenterX - 48, bossFootY - 10, 14 + p * 6);
        g.strokeCircle(bossCenterX + 48, bossFootY - 10, 14 + p * 6);
      } else if (atkId === 'balance_nova') {
        const maxR = 136;
        const currentR = Math.max(20, maxR * p);
        g.fillStyle(0xa855f7, alpha * 0.24);
        g.fillCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(3, 0xfde047, 0.95);
        g.strokeCircle(bossCenterX, bossCenterY, maxR);
        g.lineStyle(2, 0xf97316, 0.85);
        g.strokeCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(2, 0x38bdf8, 0.85);
        g.strokeCircle(bossCenterX, bossCenterY, Math.max(12, currentR * 0.65));
      } else if (atkId === 'sky_lightning_pillars') {
        for (const pillar of this.pendingAttack.pillarPositions) {
          g.fillStyle(0xfacc15, alpha * 0.3);
          g.fillRect(pillar.x - 14, pillar.groundY - 150, 28, 150);
          g.lineStyle(2, 0x38bdf8, 0.92);
          g.strokeRect(pillar.x - 14, pillar.groundY - Math.round(150 * p), 28, Math.round(150 * p));
          g.lineStyle(2, 0xfef08a, 0.95);
          g.strokeCircle(pillar.x, pillar.groundY - 4, 14 + (1 - p) * 10);
        }
      } else if (atkId === 'titan_overload_nova') {
        const maxR = 136;
        const currentR = Math.max(20, maxR * p);
        g.fillStyle(0xfacc15, alpha * 0.24);
        g.fillCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(3, 0xfef08a, 0.96);
        g.strokeCircle(bossCenterX, bossCenterY, maxR);
        g.lineStyle(2.5, 0x38bdf8, 0.92);
        g.strokeCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(2, 0xfacc15, 0.85);
        g.strokeCircle(bossCenterX, bossCenterY, Math.max(12, currentR * 0.62));
      } else if (atkId === 'glacial_nova') {
        const maxR = 132;
        const currentR = Math.max(20, maxR * p);
        g.fillStyle(0x0284c7, alpha * 0.26);
        g.fillCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(3, 0xe0f2fe, 0.96);
        g.strokeCircle(bossCenterX, bossCenterY, maxR);
        g.lineStyle(2.5, 0x38bdf8, 0.92);
        g.strokeCircle(bossCenterX, bossCenterY, currentR);
        g.lineStyle(2, 0x7dd3fc, 0.85);
        g.strokeCircle(bossCenterX, bossCenterY, Math.max(12, currentR * 0.6));
      } else if (atkId === 'prismatic_barrage') {
        const haloR = 18 + p * 16;
        g.lineStyle(2.5, 0xf97316, 0.9);
        g.strokeCircle(bossCenterX, bossCenterY, haloR);
        g.lineStyle(2, 0x38bdf8, 0.9);
        g.strokeCircle(bossCenterX, bossCenterY, haloR * 0.72);
      } else if (
        atkId === 'echo_meteor_cross' ||
        atkId === 'echo_maelstrom_ring' ||
        atkId === 'echo_tectonic_barrage' ||
        atkId === 'echo_tempest_spiral'
      ) {
        const ringR = 20 + p * 22;
        const primaryColor =
          atkId === 'echo_meteor_cross'
            ? 0xf97316
            : atkId === 'echo_maelstrom_ring'
              ? 0x06b6d4
              : atkId === 'echo_tectonic_barrage'
                ? 0xa3e635
                : 0x38bdf8;
        g.lineStyle(2.5, 0xc084fc, 0.95);
        g.strokeCircle(bossCenterX, bossCenterY, ringR);
        g.lineStyle(2, primaryColor, 0.92);
        g.strokeCircle(bossCenterX, bossCenterY, ringR * 0.65);
        if (atkId === 'echo_meteor_cross') {
          const arm = 26 + p * 16;
          g.lineBetween(bossCenterX - arm, bossCenterY - arm, bossCenterX + arm, bossCenterY + arm);
          g.lineBetween(bossCenterX - arm, bossCenterY + arm, bossCenterX + arm, bossCenterY - arm);
        }
      } else {
        // Projectile volley / shield charge ring
        const chargeColor =
          atkId === 'volt_barrage' || atkId === 'static_barrier'
            ? 0xfacc15
            : atkId === 'fireball_volley' || atkId === 'flame_shield'
              ? 0xf97316
              : atkId === 'water_bolts'
                ? 0x06b6d4
                : atkId === 'boulder_barrage'
                  ? 0xa3e635
                  : 0x38bdf8;
        g.lineStyle(2.5, chargeColor, 0.92);
        g.strokeCircle(bossCenterX, bossCenterY, 16 + p * 14);
      }
    } else {
      this.warningText.setVisible(false);
    }

    // Brief post-execution eruption FX
    if (this.activeImpactFx) {
      const fade = Math.max(0, this.activeImpactFx.remainingMs / this.activeImpactFx.durationMs);
      const id = this.activeImpactFx.id;
      if (
        id === 'root_strike' ||
        id === 'targeted_eruption' ||
        id === 'rock_pillars' ||
        id === 'ice_pillars' ||
        id === 'solar_pillar_line' ||
        id === 'ether_rift_pillars'
      ) {
        const bodyCol =
          id === 'ice_pillars'
            ? 0x0284c7
            : id === 'ether_rift_pillars'
              ? 0x0d9488
              : id === 'solar_pillar_line'
                ? 0xdc2626
                : id === 'targeted_eruption'
                  ? 0xea580c
                  : id === 'rock_pillars'
                    ? 0x57534e
                    : 0x573114;
        const rimCol =
          id === 'ice_pillars'
            ? 0xe0f2fe
            : id === 'ether_rift_pillars'
              ? 0x5eead4
              : id === 'solar_pillar_line'
                ? 0xfef08a
                : id === 'targeted_eruption'
                  ? 0xfef08a
                  : id === 'rock_pillars'
                    ? 0xa3e635
                    : 0x4ade80;
        for (const pillar of this.activeImpactFx.pillarPositions) {
          g.fillStyle(bodyCol, fade * 0.95);
          g.fillRect(
            pillar.x - ROOT_STRIKE_PILLAR_HALF_W + 2,
            pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT,
            (ROOT_STRIKE_PILLAR_HALF_W - 2) * 2,
            ROOT_STRIKE_PILLAR_HEIGHT
          );
          g.lineStyle(2, rimCol, fade);
          g.strokeRect(
            pillar.x - ROOT_STRIKE_PILLAR_HALF_W + 2,
            pillar.groundY - ROOT_STRIKE_PILLAR_HEIGHT,
            (ROOT_STRIKE_PILLAR_HALF_W - 2) * 2,
            ROOT_STRIKE_PILLAR_HEIGHT
          );
        }
      } else if (
        id === 'boss_lunge' ||
        id === 'void_blink_intercept' ||
        id === 'pharaoh_chain_dash' ||
        id === 'abyss_blink_rend'
      ) {
        const dashCol =
          id === 'void_blink_intercept'
            ? 0xc084fc
            : id === 'abyss_blink_rend'
              ? 0x2dd4bf
              : id === 'pharaoh_chain_dash'
                ? 0xf59e0b
                : 0xf97316;
        g.lineStyle(4, dashCol, fade);
        g.lineBetween(
          this.activeImpactFx.originX,
          this.activeImpactFx.originY - 16,
          this.activeImpactFx.targetX,
          this.activeImpactFx.targetY
        );
        g.strokeCircle(this.activeImpactFx.targetX, this.activeImpactFx.targetY, 34);
      } else if (id === 'earth_slam' || id === 'seismic_tremor' || id === 'stone_fist') {
        const maxR = id === 'seismic_tremor' ? 116 : id === 'stone_fist' ? 72 : EARTH_SLAM_RADIUS_PX;
        g.lineStyle(4, 0xf97316, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 10, maxR);
      } else if (id === 'balance_nova') {
        g.fillStyle(0xa855f7, fade * 0.25);
        g.fillCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 136);
        g.lineStyle(4, 0xfde047, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 136);
        g.lineStyle(3, 0x38bdf8, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 96);
      } else if (id === 'glacial_nova') {
        g.fillStyle(0x38bdf8, fade * 0.3);
        g.fillCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 132);
        g.lineStyle(4, 0xe0f2fe, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 132);
        g.lineStyle(3, 0x0284c7, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 92);
      } else if (id === 'titan_overload_nova') {
        g.fillStyle(0xfacc15, fade * 0.28);
        g.fillCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 136);
        g.lineStyle(4, 0xfef08a, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 136);
        g.lineStyle(3, 0x38bdf8, fade);
        g.strokeCircle(this.activeImpactFx.originX, this.activeImpactFx.originY - 22, 94);
      } else if (id === 'sky_lightning_pillars') {
        for (const pillar of this.activeImpactFx.pillarPositions) {
          g.fillStyle(0xfde047, fade * 0.36);
          g.fillRect(pillar.x - 10, pillar.groundY - 156, 20, 156);
          g.lineStyle(2, 0x38bdf8, fade);
          g.strokeCircle(pillar.x, pillar.groundY - 4, 20);
        }
      } else if (id === 'root_prison' || id === 'whirlpool' || id === 'air_vortex') {
        const col = id === 'whirlpool' ? 0x22d3ee : id === 'air_vortex' ? 0x7dd3fc : 0x4ade80;
        const r = id === 'whirlpool' ? 62 : id === 'air_vortex' ? 58 : ROOT_PRISON_RADIUS_PX;
        g.lineStyle(3, col, fade);
        g.strokeCircle(this.activeImpactFx.targetX, this.activeImpactFx.targetY, r);
      } else if (id === 'flame_wave' || id === 'tidal_wave' || id === 'gust_blast') {
        const len = id === 'gust_blast' ? 148 : id === 'tidal_wave' ? 136 : 124;
        const col = id === 'flame_wave' ? 0xf97316 : id === 'tidal_wave' ? 0x22d3ee : 0x7dd3fc;
        const startX =
          this.activeImpactFx.aimDir > 0
            ? this.activeImpactFx.originX
            : this.activeImpactFx.originX - len;
        g.fillStyle(col, fade * 0.5);
        g.fillRect(startX, this.activeImpactFx.originY - 34, len, 32);
      }
    }
  }

  private spawnFloatingText(text: string, color: string): void {
    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y - 4;
    if (this.floatingTextPool) {
      const isCrit = text.includes('!') || color === '#fde047' || color === '#fbbf24';
      this.floatingTextPool.spawn(cx, cy, text, color, isCrit ? 'crit' : 'damage');
      return;
    }
    const label = this.scene.add.text(cx + (Math.random() - 0.5) * 16, cy, text, {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color,
      stroke: '#090d16',
      strokeThickness: 3,
    });
    label.setOrigin(0.5, 1);
    label.setDepth(26);

    this.scene.tweens.add({
      targets: label,
      y: cy - 22,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        label.destroy();
      },
    });
  }

  private spawnComboFloatingText(text: string, color: string): void {
    const cx = this.body.x + this.body.width / 2;
    const cy = this.body.y - 16;
    if (this.floatingTextPool) {
      this.floatingTextPool.spawn(cx, cy, text, color, 'reaction');
      return;
    }
    const label = this.scene.add.text(cx, cy, text, {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '12px',
      fontStyle: 'bold',
      color,
      stroke: '#090d16',
      strokeThickness: 4,
    });
    label.setOrigin(0.5, 1);
    label.setDepth(28);

    this.scene.tweens.add({
      targets: label,
      y: cy - 28,
      alpha: 0,
      duration: 1050,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        label.destroy();
      },
    });
  }
}
