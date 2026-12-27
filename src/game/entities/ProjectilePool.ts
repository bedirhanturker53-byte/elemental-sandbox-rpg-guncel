import type Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry, type AssetKey } from '../../assets/AssetRegistry';
import { isBlockSolid } from '../../data/BlockRegistry';
import type { DamageType, StatusEffectId } from '../../data/types';
import type { AutoPlayBotProjectile } from '../../systems/autoPlayBotLogic';
import { stepBoomerangMotion, stepYoyoMotion } from '../../systems/combatVarietyLogic';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import {
  activateProjectileSlot,
  allocateProjectileSlot,
  createProjectileSlot,
  isBoomerangProjectileKind,
  isYoyoProjectileKind,
  PROJECTILE_POOL_CAPACITY,
  projectileHitsCircle,
  stepProjectile,
  type ProjectileBlockGrid,
  type ProjectileKind,
  type ProjectileSlotState,
  type SpawnProjectileInput,
} from './projectileLogic';

interface AoeRingEffect {
  active: boolean;
  x: number;
  y: number;
  maxRadiusPx: number;
  elapsedSec: number;
  durationSec: number;
  color: number;
  strokeColor: number;
}

interface ChainArcEffect {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  elapsedSec: number;
  durationSec: number;
}

export interface ProjectilePlayerAnchor {
  readonly handX: number;
  readonly handY: number;
  readonly cursorX: number;
  readonly cursorY: number;
  readonly holdingYoyo: boolean;
}

export interface ProjectileTargetHit {
  readonly damage: number;
  readonly damageType: DamageType;
  readonly isCrit: boolean;
  readonly label: string;
  readonly sourceName: string;
  readonly impactX: number;
  readonly impactY: number;
  readonly isAoe: boolean;
  readonly statusEffectId: StatusEffectId | null;
  readonly statusDurationMs: number;
  readonly statusPower: number;
  readonly secondaryStatusEffectId: StatusEffectId | null;
  readonly secondaryStatusDurationMs: number;
  readonly secondaryStatusPower: number;
  readonly knockbackDirX: -1 | 1;
  readonly knockbackStrength: number;
  readonly vampiricHealHp?: number;
  readonly projectileKind?: ProjectileKind;
  readonly originX?: number;
  readonly isPiercing?: boolean;
}

export interface ProjectileHitTarget {
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  onProjectileHit(hit: ProjectileTargetHit): void;
}

const MAX_AOE_RINGS = 12;
const MAX_CHAIN_ARCS = 8;

function getTextureKeyForKind(kind: ProjectileKind): AssetKey {
  switch (kind) {
    case 'bow_arrow':
      return ASSET_KEYS.PROJ_ARROW;
    case 'charged_arrow':
    case 'crossbow_bolt':
      return ASSET_KEYS.PROJ_CHARGED_ARROW;
    case 'staff_bolt':
      return ASSET_KEYS.PROJ_STAFF_BOLT;
    case 'staff_orb':
      return ASSET_KEYS.PROJ_STAFF_ORB;
    case 'fireball':
      return ASSET_KEYS.PROJ_FIREBALL;
    case 'wind_blade':
    case 'tornado':
      return ASSET_KEYS.PROJ_WIND_BLADE;
    case 'water_bolt':
      return ASSET_KEYS.PROJ_WATER_BOLT;
    case 'magma_bolt':
      return ASSET_KEYS.PROJ_MAGMA_BOLT;
    case 'storm_bolt':
      return ASSET_KEYS.PROJ_STORM_BOLT;
    case 'boulder':
    case 'stone_bolt':
      return ASSET_KEYS.PROJ_BOULDER;
    case 'trap_dart':
      return ASSET_KEYS.PROJ_ARROW;
    case 'ice_shard':
      return ASSET_KEYS.PROJ_ICE_SHARD;
    case 'glacier_lance':
      return ASSET_KEYS.PROJ_GLACIER_LANCE;
    case 'spark_bolt':
      return ASSET_KEYS.PROJ_SPARK_BOLT;
    case 'boomerang_wood':
      return ASSET_KEYS.PROJ_BOOMERANG_WOOD;
    case 'boomerang_frost':
      return ASSET_KEYS.PROJ_BOOMERANG_FROST;
    case 'boomerang_ember':
      return ASSET_KEYS.PROJ_BOOMERANG_EMBER;
    case 'yoyo_iron':
      return ASSET_KEYS.PROJ_YOYO_IRON;
    case 'yoyo_obsidian':
      return ASSET_KEYS.PROJ_YOYO_OBSIDIAN;
    case 'yoyo_tempest':
      return ASSET_KEYS.PROJ_YOYO_TEMPEST;
    case 'arrow_fire':
      return ASSET_KEYS.PROJ_ARROW_FIRE;
    case 'arrow_frost':
      return ASSET_KEYS.PROJ_ARROW_FROST;
    case 'arrow_pierce':
      return ASSET_KEYS.PROJ_ARROW_PIERCE;
    case 'arrow_lightning':
      return ASSET_KEYS.PROJ_ARROW_LIGHTNING;
    case 'starfury_star':
      return ASSET_KEYS.PROJ_STARFURY_STAR;
    case 'feather_dart':
      return ASSET_KEYS.PROJ_FEATHER_DART;
    case 'spore_bolt':
      return ASSET_KEYS.PROJ_SPORE_BOLT;
    case 'wind_fang_slash':
      return ASSET_KEYS.PROJ_WIND_FANG_SLASH;
    case 'yoyo_static_spark':
      return ASSET_KEYS.PROJ_YOYO_STATIC_SPARK;
    case 'void_rift_bolt':
    case 'void_bolt':
      return ASSET_KEYS.PROJ_VOID_RIFT_BOLT;
    case 'solarium_wave':
      return ASSET_KEYS.PROJ_SOLARIUM_WAVE;
    case 'sun_pierce_arrow':
      return ASSET_KEYS.PROJ_SUN_PIERCE_ARROW;
    case 'crimson_beam':
      return ASSET_KEYS.PROJ_CRIMSON_BEAM;
    case 'void_singularity':
      return ASSET_KEYS.PROJ_VOID_SINGULARITY;
    case 'solar_eclipse_wave':
      return ASSET_KEYS.PROJ_SOLAR_ECLIPSE_WAVE;
    case 'abyss_crescent':
      return ASSET_KEYS.PROJ_ABYSS_CRESCENT;
    case 'abyss_rend_wave':
      return ASSET_KEYS.PROJ_ABYSS_REND_WAVE;
    case 'ether_wisp_orb':
      return ASSET_KEYS.PROJ_ETHER_WISP_ORB;
    case 'tidal_surge_wave':
      return ASSET_KEYS.PROJ_TIDAL_SURGE_WAVE;
    case 'astral_homing_arrow':
      return ASSET_KEYS.PROJ_ASTRAL_HOMING_ARROW;
    case 'solar_phalanx_spark':
      return ASSET_KEYS.PROJ_SOLAR_PHALANX_SPARK;
    case 'crystal_rail_arrow':
      return ASSET_KEYS.PROJ_CRYSTAL_RAIL_ARROW;
    case 'frost_beam_bolt':
      return ASSET_KEYS.PROJ_FROST_BEAM_BOLT;
    case 'astral_prism_shot':
      return ASSET_KEYS.PROJ_ASTRAL_PRISM_SHOT;
    case 'magma_split_spark':
      return ASSET_KEYS.PROJ_MAGMA_SPLIT_SPARK;
    case 'crystal_lancer_beam':
      return ASSET_KEYS.PROJ_CRYSTAL_LANCER_BEAM;
    case 'frost_sniper_arrow':
      return ASSET_KEYS.PROJ_FROST_SNIPER_ARROW;
    case 'void_prism_beam':
      return ASSET_KEYS.PROJ_VOID_PRISM_BEAM;
  }
}

export class ProjectilePool {
  private readonly scene: Phaser.Scene;
  private readonly slots: ProjectileSlotState[] = [];
  private readonly sprites: Phaser.GameObjects.Sprite[] = [];
  private readonly aoeRings: AoeRingEffect[] = [];
  private readonly chainArcs: ChainArcEffect[] = [];
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private activeCount = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const defaultKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_CHARGED_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_STAFF_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_STAFF_ORB);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_FIREBALL);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_WIND_BLADE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_WATER_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_MAGMA_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_STORM_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_BOULDER);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ICE_SHARD);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_GLACIER_LANCE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SPARK_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_STARFURY_STAR);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_FEATHER_DART);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_BOOMERANG_WOOD);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_BOOMERANG_FROST);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_BOOMERANG_EMBER);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_YOYO_IRON);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_YOYO_OBSIDIAN);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_YOYO_TEMPEST);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ARROW_FIRE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ARROW_FROST);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_VOID_RIFT_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SOLARIUM_WAVE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SUN_PIERCE_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_CRIMSON_BEAM);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ARROW_PIERCE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ARROW_LIGHTNING);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SPORE_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_WIND_FANG_SLASH);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_YOYO_STATIC_SPARK);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_VOID_SINGULARITY);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SOLAR_ECLIPSE_WAVE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ABYSS_CRESCENT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ABYSS_REND_WAVE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ETHER_WISP_ORB);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_TIDAL_SURGE_WAVE);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ASTRAL_HOMING_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_SOLAR_PHALANX_SPARK);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_CRYSTAL_RAIL_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_FROST_BEAM_BOLT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_ASTRAL_PRISM_SHOT);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_MAGMA_SPLIT_SPARK);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_CRYSTAL_LANCER_BEAM);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_FROST_SNIPER_ARROW);
    assetRegistry.ensureTexture(scene, ASSET_KEYS.PROJ_VOID_PRISM_BEAM);

    for (let i = 0; i < PROJECTILE_POOL_CAPACITY; i += 1) {
      this.slots.push(createProjectileSlot());
      const sprite = scene.add.sprite(0, 0, defaultKey);
      sprite.setDepth(24);
      sprite.setVisible(false);
      sprite.setActive(false);
      this.sprites.push(sprite);
    }

    for (let i = 0; i < MAX_AOE_RINGS; i += 1) {
      this.aoeRings.push({
        active: false,
        x: 0,
        y: 0,
        maxRadiusPx: 40,
        elapsedSec: 0,
        durationSec: 0.28,
        color: 0xc084fc,
        strokeColor: 0xe9d5ff,
      });
    }

    for (let i = 0; i < MAX_CHAIN_ARCS; i += 1) {
      this.chainArcs.push({
        active: false,
        x1: 0,
        y1: 0,
        x2: 0,
        y2: 0,
        elapsedSec: 0,
        durationSec: 0.16,
      });
    }

    this.fxGraphics = scene.add.graphics();
    this.fxGraphics.setDepth(25);
  }

  private customImpactCallback:
    | ((x: number, y: number, frame: number, displayPx: number) => void)
    | null = null;

  public setCustomImpactCallback(
    cb: ((x: number, y: number, frame: number, displayPx: number) => void) | null
  ): void {
    this.customImpactCallback = cb;
  }

  public getCapacity(): number {
    return PROJECTILE_POOL_CAPACITY;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public countActiveBoomerangs(itemId?: string): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !isBoomerangProjectileKind(slot.kind)) {
        continue;
      }
      if (itemId === undefined || slot.boomerangItemId === itemId) {
        count += 1;
      }
    }
    return count;
  }

  public hasActiveYoyo(): boolean {
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && isYoyoProjectileKind(slot.kind)) {
        return true;
      }
    }
    return false;
  }

  public spawn(input: SpawnProjectileInput): number {
    const index = allocateProjectileSlot(this.slots);
    const slot = this.slots[index];
    const wasActive = slot.active;

    activateProjectileSlot(slot, input);
    if (!wasActive) {
      this.activeCount += 1;
    }

    const sprite = this.sprites[index];
    const hasCustomTex =
      slot.customTextureKey !== null && this.scene.textures.exists(slot.customTextureKey);
    if (hasCustomTex && slot.customTextureKey !== null) {
      sprite.setTexture(slot.customTextureKey, slot.customFrameIndex);
      sprite.setPosition(slot.x, slot.y);
      sprite.setRotation(slot.rotationRad);
      sprite.setFlipY(Math.cos(slot.rotationRad) < 0);
      sprite.setScale(slot.customScale, slot.customScale);
    } else {
      sprite.setTexture(getTextureKeyForKind(slot.kind));
      sprite.setPosition(slot.x, slot.y);
      sprite.setRotation(slot.rotationRad);
      sprite.setFlipY(false);
      sprite.setScale(
        slot.kind === 'tornado'
          ? 1.55
          : isBoomerangProjectileKind(slot.kind)
            ? 1.15
            : isYoyoProjectileKind(slot.kind)
              ? 1.05
              : slot.kind === 'abyss_rend_wave'
                ? 1.28
                : slot.kind === 'staff_orb' ||
                    slot.kind === 'fireball' ||
                    slot.kind === 'magma_bolt' ||
                    slot.kind === 'void_singularity' ||
                    slot.kind === 'solar_eclipse_wave' ||
                    slot.kind === 'abyss_crescent'
                  ? 1.2
                  : slot.kind === 'wind_blade' ||
                      slot.kind === 'storm_bolt' ||
                      slot.kind === 'stone_bolt' ||
                      slot.kind === 'ether_wisp_orb'
                    ? 1.1
                    : 1
      );
    }
    sprite.setVisible(true);
    sprite.setActive(true);

    return index;
  }

  public update(
    dtSec: number,
    grid: ProjectileBlockGrid,
    playerTargetsInput: readonly ProjectileHitTarget[] | ProjectileHitTarget | null,
    enemyTargetPlayer: ProjectileHitTarget | null = null,
    playerAnchor: ProjectilePlayerAnchor | null = null
  ): void {
    const playerTargets: readonly ProjectileHitTarget[] =
      playerTargetsInput === null
        ? []
        : Array.isArray(playerTargetsInput)
          ? playerTargetsInput
          : [playerTargetsInput];

    const clampedDt = Math.min(0.05, Math.max(0, dtSec));
    let nextActiveCount = 0;

    // Clear per-frame fx graphics before drawing AoE rings, chain lightning arcs, and yoyo strings
    this.fxGraphics.clear();

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }

      const sprite = this.sprites[i];
      const isBoomerang = isBoomerangProjectileKind(slot.kind);
      const isYoyo = isYoyoProjectileKind(slot.kind);

      if (isBoomerang) {
        slot.ageSec += clampedDt;
        if (slot.ageSec >= slot.ttlSec) {
          slot.active = false;
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }
        const anchorX = playerAnchor?.handX ?? slot.x;
        const anchorY = playerAnchor?.handY ?? slot.y;
        const prevReturning = slot.boomerangReturning;
        const stepped = stepBoomerangMotion(
          {
            x: slot.x,
            y: slot.y,
            vx: slot.vx,
            vy: slot.vy,
            traveledPx: slot.boomerangTraveledPx,
            maxRangePx: slot.boomerangMaxRangePx,
            returnSpeedPxPerSec: slot.boomerangReturnSpeed,
            returning: slot.boomerangReturning,
            spinRad: sprite.rotation,
          },
          anchorX,
          anchorY,
          clampedDt
        );
        // Check solid terrain collision only on outward flight (rebounds cleanly into return pass!)
        const tx = Math.floor(stepped.next.x / TILE_SIZE);
        const ty = Math.floor(stepped.next.y / TILE_SIZE);
        const hitWall =
          !stepped.next.returning &&
          tx >= 0 &&
          ty >= 0 &&
          tx < grid.width &&
          ty < grid.height &&
          isBlockSolid(grid.getFg(tx, ty));
        if (hitWall) {
          slot.boomerangReturning = true;
          slot.hitTargetIds.clear();
        } else {
          slot.x = stepped.next.x;
          slot.y = stepped.next.y;
          slot.vx = stepped.next.vx;
          slot.vy = stepped.next.vy;
          slot.boomerangTraveledPx = stepped.next.traveledPx;
          slot.boomerangReturning = stepped.next.returning;
          if (!prevReturning && stepped.next.returning) {
            slot.hitTargetIds.clear();
          }
        }
        if (stepped.caughtByPlayer) {
          slot.active = false;
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }
      } else if (isYoyo) {
        slot.ageSec += clampedDt;
        if (slot.multiHitIntervalSec > 0) {
          slot.multiHitTimerSec += clampedDt;
          if (slot.multiHitTimerSec >= slot.multiHitIntervalSec) {
            slot.multiHitTimerSec = 0;
            slot.hitTargetIds.clear();
          }
        }
        const anchorX = playerAnchor?.handX ?? slot.x;
        const anchorY = playerAnchor?.handY ?? slot.y;
        const cursorX = playerAnchor?.cursorX ?? slot.x;
        const cursorY = playerAnchor?.cursorY ?? slot.y;
        const holding = playerAnchor?.holdingYoyo ?? false;
        const stepped = stepYoyoMotion(
          {
            x: slot.x,
            y: slot.y,
            vx: slot.vx,
            vy: slot.vy,
            elapsedSec: slot.ageSec,
            maxDurationSec: slot.yoyoMaxDurationSec,
            tetherRangePx: slot.yoyoTetherRangePx,
            followSpring: slot.yoyoFollowSpring,
            retracting: slot.yoyoRetracting,
            spinRad: sprite.rotation,
          },
          anchorX,
          anchorY,
          cursorX,
          cursorY,
          holding,
          clampedDt
        );
        // Prevent yoyo from clipping deeply through solid blocks while deployed
        const tx = Math.floor(stepped.next.x / TILE_SIZE);
        const ty = Math.floor(stepped.next.y / TILE_SIZE);
        const insideWall =
          !stepped.next.retracting &&
          tx >= 0 &&
          ty >= 0 &&
          tx < grid.width &&
          ty < grid.height &&
          isBlockSolid(grid.getFg(tx, ty));
        if (!insideWall) {
          slot.x = stepped.next.x;
          slot.y = stepped.next.y;
        }
        slot.vx = stepped.next.vx;
        slot.vy = stepped.next.vy;
        slot.yoyoRetracting = stepped.next.retracting;

        if (stepped.returnedToHand || slot.ageSec >= slot.ttlSec) {
          slot.active = false;
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }

        // Draw crisp pixel tether string from player hand to spinning yoyo + glow halo
        this.fxGraphics.lineStyle(1.5, slot.yoyoStringColor, 0.9);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(Math.round(anchorX), Math.round(anchorY));
        this.fxGraphics.lineTo(Math.round(slot.x), Math.round(slot.y));
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(1.5, slot.yoyoGlowColor, 0.55);
        this.fxGraphics.strokeCircle(slot.x, slot.y, 7 + Math.sin(slot.ageSec * 24) * 1.2);
      } else {
        // v4.4.0 Gentle homing steering (e.g. Astral Dokuyucu Yayı dual homing arrows)
        if (slot.owner === 'player' && slot.homingStrength > 0 && playerTargets.length > 0) {
          let bestTarget: (typeof playerTargets)[number] | null = null;
          let bestDistSq = 260 * 260;
          for (let t = 0; t < playerTargets.length; t += 1) {
            const cand = playerTargets[t];
            const candKey = cand.id ?? `target_${t}`;
            if (slot.hitTargetIds.has(candKey)) continue;
            const ddx = cand.x - slot.x;
            const ddy = cand.y - slot.y;
            const dSq = ddx * ddx + ddy * ddy;
            if (dSq < bestDistSq && dSq > 4) {
              bestDistSq = dSq;
              bestTarget = cand;
            }
          }
          if (bestTarget) {
            const speed = Math.max(120, Math.hypot(slot.vx, slot.vy));
            const curAng = Math.atan2(slot.vy, slot.vx);
            const targetAng = Math.atan2(bestTarget.y - slot.y, bestTarget.x - slot.x);
            let diff = targetAng - curAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = slot.homingStrength * Math.min(0.05, Math.max(0, dtSec));
            const nextAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
            slot.vx = Math.cos(nextAng) * speed;
            slot.vy = Math.sin(nextAng) * speed;
            slot.rotationRad = nextAng;
          }
        }
        const outcome = stepProjectile(slot, grid, dtSec);
        if (outcome === 'hit_block') {
          if (slot.onImpactCustomFrame !== null && this.customImpactCallback) {
            this.customImpactCallback(
              slot.x,
              slot.y,
              slot.onImpactCustomFrame,
              slot.onImpactDisplayPx
            );
          }
          if (
            (slot.kind === 'staff_orb' ||
              slot.kind === 'fireball' ||
              slot.kind === 'void_singularity') &&
            slot.aoeRadiusPx > 0
          ) {
            this.triggerExplosion(
              slot,
              slot.owner === 'player'
                ? playerTargets
                : enemyTargetPlayer
                  ? [enemyTargetPlayer]
                  : []
            );
          }
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }

        if (outcome === 'expired') {
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }
      }

      const targets =
        slot.owner === 'player'
          ? playerTargets
          : enemyTargetPlayer
            ? [enemyTargetPlayer]
            : [];

      let terminated = false;
      for (let t = 0; t < targets.length; t += 1) {
        const target = targets[t];
        const targetKey = target.id ?? `target_${t}`;
        if (slot.hitTargetIds.has(targetKey)) {
          continue;
        }
        if (!projectileHitsCircle(slot, target.x, target.y, target.radiusPx)) {
          continue;
        }

        slot.hitTargetIds.add(targetKey);
        if (targetKey === 'training_dummy') {
          slot.hasHitDummy = true;
        }

        if (slot.onImpactCustomFrame !== null && this.customImpactCallback) {
          this.customImpactCallback(
            slot.x,
            slot.y,
            slot.onImpactCustomFrame,
            slot.onImpactDisplayPx
          );
        }

        if (
          (slot.kind === 'staff_orb' ||
            slot.kind === 'fireball' ||
            slot.kind === 'void_singularity') &&
          slot.aoeRadiusPx > 0
        ) {
          this.triggerExplosion(slot, targets);
          slot.active = false;
          sprite.setVisible(false);
          sprite.setActive(false);
          terminated = true;
          break;
        }

        const effectiveDamage =
          isBoomerang && slot.boomerangReturning
            ? Math.max(1, Math.round(slot.damage * slot.boomerangReturnDamageMultiplier))
            : slot.damage;
        const effectiveLabel =
          isBoomerang && slot.boomerangReturning ? `${slot.label} (Dönüş!)` : slot.label;

        target.onProjectileHit({
          damage: effectiveDamage,
          damageType: slot.damageType,
          isCrit: slot.isCrit,
          label: effectiveLabel,
          sourceName: slot.sourceName,
          impactX: slot.x,
          impactY: slot.y,
          isAoe: false,
          statusEffectId: slot.statusEffectId,
          statusDurationMs: slot.statusDurationMs,
          statusPower: slot.statusPower,
          secondaryStatusEffectId: slot.secondaryStatusEffectId,
          secondaryStatusDurationMs: slot.secondaryStatusDurationMs,
          secondaryStatusPower: slot.secondaryStatusPower,
          knockbackDirX: slot.vx < 0 ? -1 : 1,
          knockbackStrength: slot.knockbackStrength,
          vampiricHealHp: slot.vampiricHealHp,
          projectileKind: slot.kind,
          originX: slot.x - Math.sign(slot.vx || 1) * 28,
          isPiercing: slot.piercing || slot.pierceRemaining > 0,
        });

        // v3.4.0 Chain Lightning Arrow / v4.1.0 Static Spark Yoyo jump to nearby secondary target
        if (slot.chainLightningCount > 0 && slot.chainLightningRadiusPx > 0) {
          this.triggerChainLightning(slot, targetKey, target.x, target.y, targets);
        }
        if (slot.kind === 'yoyo_static_spark') {
          this.spawnAoeRing(target.x, target.y, 24, 0xfacc15, 0xfef9c3);
        } else if (slot.kind === 'solar_eclipse_wave') {
          this.spawnAoeRing(target.x, target.y, 22, 0xdc2626, 0xfef08a);
        } else if (slot.kind === 'abyss_crescent') {
          this.spawnAoeRing(target.x, target.y, 20, 0x0d9488, 0x5eead4);
        } else if (slot.kind === 'abyss_rend_wave') {
          this.spawnAoeRing(target.x, target.y, 28, 0x6d28d9, 0x2dd4bf);
        } else if (slot.kind === 'tidal_surge_wave') {
          this.spawnAoeRing(target.x, target.y, 24, 0x06b6d4, 0xccfbf1);
        } else if (slot.kind === 'astral_homing_arrow') {
          this.spawnAoeRing(target.x, target.y, 18, 0x9333ea, 0xf5d0fe);
        } else if (slot.kind === 'solar_phalanx_spark') {
          this.spawnAoeRing(target.x, target.y, 20, 0xf97316, 0xfef08a);
        } else if (slot.kind === 'crystal_rail_arrow') {
          this.spawnAoeRing(target.x, target.y, 20, 0xa855f7, 0xf3e8ff);
        } else if (slot.kind === 'frost_beam_bolt') {
          this.spawnAoeRing(target.x, target.y, 22, 0x38bdf8, 0xe0f2fe);
        } else if (slot.kind === 'astral_prism_shot') {
          this.spawnAoeRing(target.x, target.y, 24, 0xc084fc, 0xf5d0fe);
        } else if (slot.kind === 'magma_split_spark') {
          this.spawnAoeRing(target.x, target.y, 18, 0xf97316, 0xfef08a);
        }

        if (isBoomerang) {
          if (!slot.boomerangReturning) {
            slot.boomerangReturning = true;
            slot.hitTargetIds.clear();
            slot.hitTargetIds.add(targetKey);
            break;
          }
          if (!slot.boomerangPierceOnReturn) {
            break;
          }
          continue;
        }

        if (isYoyo) {
          continue;
        }

        if (slot.pierceRemaining > 0) {
          slot.pierceRemaining -= 1;
          continue;
        }

        if (!slot.piercing) {
          slot.active = false;
          sprite.setVisible(false);
          sprite.setActive(false);
          terminated = true;
          break;
        }
      }

      if (terminated) {
        continue;
      }

      sprite.setPosition(slot.x, slot.y);
      const nextRot =
        slot.customSpinRadPerSec !== 0
          ? slot.ageSec * slot.customSpinRadPerSec
          : slot.kind === 'tornado'
            ? slot.ageSec * 16
            : isBoomerang
              ? slot.ageSec * 19
              : isYoyo
                ? slot.ageSec * 26
                : slot.rotationRad;
      sprite.setRotation(nextRot);
      if (slot.customTextureKey !== null) {
        sprite.setFlipY(
          slot.customSpinRadPerSec === 0 &&
            slot.kind !== 'tornado' &&
            Math.cos(slot.rotationRad) < 0
        );
      }
      nextActiveCount += 1;
    }

    this.activeCount = nextActiveCount;
    this.updateAoeRings(clampedDt);
    this.updateChainArcs(clampedDt);
  }

  public clearAll(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i].active = false;
      this.slots[i].hitTargetIds.clear();
      this.sprites[i].setVisible(false);
      this.sprites[i].setActive(false);
    }
    for (let i = 0; i < this.aoeRings.length; i += 1) {
      this.aoeRings[i].active = false;
    }
    for (let i = 0; i < this.chainArcs.length; i += 1) {
      this.chainArcs[i].active = false;
    }
    this.fxGraphics.clear();
    this.activeCount = 0;
  }

  public destroy(): void {
    for (let i = 0; i < this.sprites.length; i += 1) {
      this.sprites[i].destroy();
    }
    this.sprites.length = 0;
    this.slots.length = 0;
    this.fxGraphics.destroy();
    this.activeCount = 0;
  }

  private triggerChainLightning(
    slot: ProjectileSlotState,
    originTargetKey: string,
    originX: number,
    originY: number,
    targets: readonly ProjectileHitTarget[]
  ): void {
    let jumpsRemaining = slot.chainLightningCount;
    const visited = new Set<string>([originTargetKey]);
    let curX = originX;
    let curY = originY;

    while (jumpsRemaining > 0) {
      let bestTarget: ProjectileHitTarget | null = null;
      let bestKey = '';
      let bestDistSq = slot.chainLightningRadiusPx * slot.chainLightningRadiusPx;

      for (let i = 0; i < targets.length; i += 1) {
        const candidate = targets[i];
        const key = candidate.id ?? `target_${i}`;
        if (visited.has(key)) {
          continue;
        }
        const dx = candidate.x - curX;
        const dy = candidate.y - curY;
        const distSq = dx * dx + dy * dy;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          bestTarget = candidate;
          bestKey = key;
        }
      }

      if (!bestTarget) {
        break;
      }

      visited.add(bestKey);
      const chainDamage = Math.max(1, Math.round(slot.damage * slot.chainDamageRatio));
      bestTarget.onProjectileHit({
        damage: chainDamage,
        damageType: 'lightning',
        isCrit: false,
        label: 'Zincir Şimşek!',
        sourceName: slot.sourceName,
        impactX: bestTarget.x,
        impactY: bestTarget.y,
        isAoe: true,
        statusEffectId: 'shocked',
        statusDurationMs: 2200,
        statusPower: 5,
        secondaryStatusEffectId: null,
        secondaryStatusDurationMs: 0,
        secondaryStatusPower: 0,
        knockbackDirX: bestTarget.x < curX ? -1 : 1,
        knockbackStrength: Math.round(slot.knockbackStrength * 0.5),
      });
      this.spawnChainArc(curX, curY, bestTarget.x, bestTarget.y);
      curX = bestTarget.x;
      curY = bestTarget.y;
      jumpsRemaining -= 1;
    }
  }

  private spawnChainArc(x1: number, y1: number, x2: number, y2: number): void {
    let chosen = this.chainArcs[0];
    for (let i = 0; i < this.chainArcs.length; i += 1) {
      if (!this.chainArcs[i].active) {
        chosen = this.chainArcs[i];
        break;
      }
    }
    chosen.active = true;
    chosen.x1 = x1;
    chosen.y1 = y1;
    chosen.x2 = x2;
    chosen.y2 = y2;
    chosen.elapsedSec = 0;
    chosen.durationSec = 0.18;
  }

  private triggerExplosion(
    slot: ProjectileSlotState,
    targets: readonly ProjectileHitTarget[]
  ): void {
    const isCustomEnemyPng = slot.owner === 'enemy' && slot.customTextureKey !== null;
    if (!isCustomEnemyPng) {
      const isVoidSingularity = slot.kind === 'void_singularity';
      const isFireball = slot.kind === 'fireball';
      const isLightning = slot.damageType === 'lightning';
      this.spawnAoeRing(
        slot.x,
        slot.y,
        slot.aoeRadiusPx,
        isVoidSingularity ? 0x9333ea : isFireball ? 0xf97316 : isLightning ? 0xfacc15 : 0xc084fc,
        isVoidSingularity ? 0xe879f9 : isFireball ? 0xfef08a : isLightning ? 0x67e8f9 : 0xe9d5ff
      );
    }

    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      const dx = target.x - slot.x;
      const dy = target.y - slot.y;
      const reach = slot.aoeRadiusPx + target.radiusPx;
      if (dx * dx + dy * dy <= reach * reach) {
        target.onProjectileHit({
          damage: slot.damage,
          damageType: slot.damageType,
          isCrit: slot.isCrit,
          label: slot.label,
          sourceName: slot.sourceName,
          impactX: slot.x,
          impactY: slot.y,
          isAoe: true,
          statusEffectId: slot.statusEffectId,
          statusDurationMs: slot.statusDurationMs,
          statusPower: slot.statusPower,
          secondaryStatusEffectId: slot.secondaryStatusEffectId,
          secondaryStatusDurationMs: slot.secondaryStatusDurationMs,
          secondaryStatusPower: slot.secondaryStatusPower,
          knockbackDirX: dx < 0 ? -1 : 1,
          knockbackStrength: slot.knockbackStrength,
          vampiricHealHp: slot.vampiricHealHp,
          projectileKind: slot.kind,
        });
      }
    }
  }

  private spawnAoeRing(
    x: number,
    y: number,
    maxRadiusPx: number,
    color: number,
    strokeColor: number
  ): void {
    let chosen = this.aoeRings[0];
    for (let i = 0; i < this.aoeRings.length; i += 1) {
      if (!this.aoeRings[i].active) {
        chosen = this.aoeRings[i];
        break;
      }
    }
    chosen.active = true;
    chosen.x = x;
    chosen.y = y;
    chosen.maxRadiusPx = maxRadiusPx;
    chosen.elapsedSec = 0;
    chosen.durationSec = 0.28;
    chosen.color = color;
    chosen.strokeColor = strokeColor;
  }

  private updateAoeRings(dtSec: number): void {
    for (let i = 0; i < this.aoeRings.length; i += 1) {
      const ring = this.aoeRings[i];
      if (!ring.active) {
        continue;
      }
      ring.elapsedSec += dtSec;
      const progress = ring.elapsedSec / ring.durationSec;
      if (progress >= 1) {
        ring.active = false;
        continue;
      }

      const radius = 6 + (ring.maxRadiusPx - 6) * progress;
      const alpha = Math.max(0, 1 - progress);
      this.fxGraphics.fillStyle(ring.color, alpha * 0.26);
      this.fxGraphics.fillCircle(ring.x, ring.y, radius);
      this.fxGraphics.lineStyle(2, ring.strokeColor, alpha * 0.92);
      this.fxGraphics.strokeCircle(ring.x, ring.y, radius);
    }
  }

  private updateChainArcs(dtSec: number): void {
    for (let i = 0; i < this.chainArcs.length; i += 1) {
      const arc = this.chainArcs[i];
      if (!arc.active) {
        continue;
      }
      arc.elapsedSec += dtSec;
      const progress = arc.elapsedSec / arc.durationSec;
      if (progress >= 1) {
        arc.active = false;
        continue;
      }
      const alpha = Math.max(0, 1 - progress);
      const midX = (arc.x1 + arc.x2) * 0.5;
      const midY = (arc.y1 + arc.y2) * 0.5;
      const perpX = -(arc.y2 - arc.y1) * 0.14;
      const perpY = (arc.x2 - arc.x1) * 0.14;
      const q1X = arc.x1 + (arc.x2 - arc.x1) * 0.33 + perpX;
      const q1Y = arc.y1 + (arc.y2 - arc.y1) * 0.33 + perpY;
      const q2X = midX - perpX * 0.85;
      const q2Y = midY - perpY * 0.85;

      this.fxGraphics.lineStyle(3, 0x38bdf8, alpha * 0.55);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(arc.x1, arc.y1);
      this.fxGraphics.lineTo(q1X, q1Y);
      this.fxGraphics.lineTo(q2X, q2Y);
      this.fxGraphics.lineTo(arc.x2, arc.y2);
      this.fxGraphics.strokePath();

      this.fxGraphics.lineStyle(1.5, 0xfef08a, alpha * 0.95);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(arc.x1, arc.y1);
      this.fxGraphics.lineTo(q1X, q1Y);
      this.fxGraphics.lineTo(q2X, q2Y);
      this.fxGraphics.lineTo(arc.x2, arc.y2);
      this.fxGraphics.strokePath();
    }
  }

  /**
   * Immediately clears all active enemy/boss projectiles from the pool and hides their sprites.
   * Called on boss despawn, player death, respawn, and PT clear so zero boss bullets linger.
   */
  public clearEnemyProjectiles(): number {
    let cleared = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || slot.owner !== 'enemy') {
        continue;
      }
      slot.active = false;
      const sprite = this.sprites[i];
      if (sprite) {
        sprite.setVisible(false);
        sprite.setActive(false);
      }
      cleared += 1;
    }
    this.activeCount = Math.max(0, this.activeCount - cleared);
    return cleared;
  }

  public getEnemyProjectileSnapshots(): AutoPlayBotProjectile[] {
    const out: AutoPlayBotProjectile[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || slot.owner !== 'enemy') {
        continue;
      }
      out.push({
        x: slot.x,
        y: slot.y,
        vx: slot.vx,
        vy: slot.vy,
        radiusPx: slot.radiusPx,
        damage: slot.damage,
      });
    }
    return out;
  }
}
