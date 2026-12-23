import type Phaser from 'phaser';
import { assetRegistry } from '../../assets/AssetRegistry';
import type { DamageType, MinionTypeId, StatusEffectId } from '../../data/types';
import {
  MINION_HARD_ACTIVE_CAP,
  MINION_POOL_CAPACITY,
  planMinionSummonSlot,
  selectMinionTarget,
  type MinionTargetCandidate,
} from '../../systems/combatVarietyLogic';
import type { ParticlePool } from './ParticlePool';
import type { ProjectileHitTarget, ProjectilePool } from './ProjectilePool';

export interface SummonMinionRequest {
  readonly minionType: MinionTypeId;
  readonly minionName: string;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly moveSpeed: number;
  readonly attackCooldownSec: number;
  readonly attackRangePx: number;
  readonly maxSlots: number;
  readonly spawnX: number;
  readonly spawnY: number;
}

interface MinionSlotState {
  active: boolean;
  minionType: MinionTypeId;
  minionName: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  damageType: DamageType;
  moveSpeed: number;
  attackCooldownSec: number;
  attackTimerSec: number;
  attackRangePx: number;
  ageSec: number;
  summonSeq: number;
  animTimerSec: number;
  animFrame: 0 | 1 | 2 | 3;
  facing: -1 | 1;
  hopPhase: number;
}

const MINION_LEASH_TELEPORT_PX = 420;
const MINION_ACQUIRE_RANGE_PX = 300;

function getMinionAccentColor(type: MinionTypeId): number {
  if (type === 'slime') return 0x4ade80;
  if (type === 'ember_imp') return 0xf97316;
  return 0x38bdf8;
}

function getMinionStatus(type: MinionTypeId): {
  readonly id: StatusEffectId | null;
  readonly durationMs: number;
  readonly power: number;
} {
  if (type === 'ember_imp') {
    return { id: 'burning', durationMs: 2800, power: 5 };
  }
  if (type === 'storm_raven') {
    return { id: 'shocked', durationMs: 2400, power: 6 };
  }
  return { id: null, durationMs: 0, power: 0 };
}

/**
 * v3.4.0 Fixed-Capacity Summoner Minion Pool (capacity = 4, active cap 1..3 by staff quality).
 * Zero runtime Phaser GameObject allocations; cleaned up in GameScene.destroy().
 */
export class MinionPool {
  private readonly slots: MinionSlotState[] = [];
  private readonly sprites: Phaser.GameObjects.Sprite[] = [];
  private readonly frameSets: Record<MinionTypeId, readonly [string, string, string, string]>;
  private readonly auraGraphics: Phaser.GameObjects.Graphics;
  private activeCount = 0;
  private maxAllowedSlots = 1;
  private nextSummonSeq = 1;

  constructor(scene: Phaser.Scene) {
    this.frameSets = {
      slime: assetRegistry.ensureMinionFrames4(scene, 'slime'),
      ember_imp: assetRegistry.ensureMinionFrames4(scene, 'ember_imp'),
      storm_raven: assetRegistry.ensureMinionFrames4(scene, 'storm_raven'),
    };

    this.auraGraphics = scene.add.graphics();
    this.auraGraphics.setDepth(21);

    for (let i = 0; i < MINION_POOL_CAPACITY; i += 1) {
      this.slots.push({
        active: false,
        minionType: 'slime',
        minionName: 'Orman Slime Minyonu',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        damage: 18,
        damageType: 'earth',
        moveSpeed: 170,
        attackCooldownSec: 0.95,
        attackTimerSec: 0,
        attackRangePx: 26,
        ageSec: 0,
        summonSeq: 0,
        animTimerSec: 0,
        animFrame: 0,
        facing: 1,
        hopPhase: i * 1.4,
      });

      const sprite = scene.add.sprite(0, 0, this.frameSets.slime[0]);
      sprite.setDepth(22);
      sprite.setVisible(false);
      sprite.setActive(false);
      this.sprites.push(sprite);
    }
  }

  public getCapacity(): number {
    return MINION_POOL_CAPACITY;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public getMaxSlots(): number {
    return this.maxAllowedSlots;
  }

  public summon(
    request: SummonMinionRequest,
    particlePool?: ParticlePool | null
  ): { readonly activeCount: number; readonly maxSlots: number } {
    const cap = Math.max(1, Math.min(MINION_HARD_ACTIVE_CAP, Math.floor(request.maxSlots)));
    this.maxAllowedSlots = cap;

    // Trim excess only if the player's total max summon capacity genuinely shrank below active count
    while (this.countActive() > cap) {
      this.deactivateOldest();
    }

    const plan = planMinionSummonSlot(this.slots, cap);
    const targetIndex = plan.targetIndex;

    const slot = this.slots[targetIndex];
    slot.active = true;
    slot.minionType = request.minionType;
    slot.minionName = request.minionName;
    slot.x = request.spawnX + (targetIndex - 1) * 16;
    slot.y = request.spawnY - 10 - targetIndex * 4;
    slot.vx = 0;
    slot.vy = 0;
    slot.damage = Math.max(1, Math.round(request.damage));
    slot.damageType = request.damageType;
    slot.moveSpeed = Math.max(90, request.moveSpeed);
    slot.attackCooldownSec = Math.max(0.35, request.attackCooldownSec);
    slot.attackTimerSec = 0.25;
    slot.attackRangePx = Math.max(22, request.attackRangePx);
    slot.ageSec = 0;
    slot.summonSeq = this.nextSummonSeq;
    this.nextSummonSeq += 1;
    slot.animTimerSec = 0;
    slot.animFrame = 0;
    slot.facing = 1;

    const sprite = this.sprites[targetIndex];
    sprite.setTexture(this.frameSets[slot.minionType][0]);
    sprite.setPosition(Math.round(slot.x), Math.round(slot.y));
    sprite.setVisible(true);
    sprite.setActive(true);

    if (particlePool) {
      particlePool.emitCombatSparks(slot.x, slot.y, getMinionAccentColor(slot.minionType), 6);
    }

    this.activeCount = this.countActive();
    return { activeCount: this.activeCount, maxSlots: this.maxAllowedSlots };
  }

  public recallAll(particlePool?: ParticlePool | null): number {
    let recalled = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      recalled += 1;
      if (particlePool) {
        particlePool.emitCombatSparks(slot.x, slot.y, getMinionAccentColor(slot.minionType), 5);
      }
      slot.active = false;
      this.sprites[i].setVisible(false);
      this.sprites[i].setActive(false);
    }
    this.auraGraphics.clear();
    this.activeCount = 0;
    return recalled;
  }

  public update(
    dtSec: number,
    playerX: number,
    playerY: number,
    playerFacing: -1 | 1,
    targets: readonly ProjectileHitTarget[],
    projectilePool: ProjectilePool,
    particlePool?: ParticlePool | null
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0, dtSec));
    this.auraGraphics.clear();

    if (this.activeCount === 0) {
      return;
    }

    const candidates: MinionTargetCandidate[] = [];
    for (let t = 0; t < targets.length; t += 1) {
      candidates.push({
        id: targets[t].id ?? `target_${t}`,
        x: targets[t].x,
        y: targets[t].y,
        radiusPx: targets[t].radiusPx,
      });
    }

    let activeOrdinal = 0;
    let nextActiveCount = 0;

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }

      nextActiveCount += 1;
      const ordinal = activeOrdinal;
      activeOrdinal += 1;

      slot.ageSec += clampedDt;
      slot.hopPhase += clampedDt * (slot.minionType === 'slime' ? 7.5 : 5.5);
      slot.attackTimerSec = Math.max(0, slot.attackTimerSec - clampedDt);

      // Leash teleport if player outruns minion (> 420 px)
      const distPlayer = Math.hypot(slot.x - playerX, slot.y - playerY);
      if (distPlayer > MINION_LEASH_TELEPORT_PX) {
        slot.x = playerX - playerFacing * (22 + ordinal * 16);
        slot.y = playerY - 12 - ordinal * 6;
        slot.vx = 0;
        slot.vy = 0;
      }

      const chosenCandidate = selectMinionTarget(
        playerX,
        playerY,
        candidates,
        MINION_ACQUIRE_RANGE_PX
      );
      const chosenTarget =
        chosenCandidate !== null
          ? targets.find((t, idx) => (t.id ?? `target_${idx}`) === chosenCandidate.id) ?? null
          : null;

      let goalX = playerX - playerFacing * (26 + ordinal * 18);
      let goalY =
        slot.minionType === 'slime'
          ? playerY + 4 - Math.abs(Math.sin(slot.hopPhase)) * 8
          : playerY - 22 - ordinal * 8 + Math.sin(slot.hopPhase) * 5;

      if (chosenTarget) {
        const dxToTarget = chosenTarget.x - slot.x;
        const dyToTarget = chosenTarget.y - slot.y;
        const distToTarget = Math.hypot(dxToTarget, dyToTarget);

        if (slot.minionType === 'ember_imp') {
          // Hover at mid-range and launch firebolts
          const desiredSide = dxToTarget >= 0 ? -1 : 1;
          goalX = chosenTarget.x + desiredSide * 78 + (ordinal - 1) * 14;
          goalY = chosenTarget.y - 26 + Math.sin(slot.hopPhase) * 7;

          if (distToTarget <= slot.attackRangePx && slot.attackTimerSec <= 0) {
            const len = Math.max(1, distToTarget);
            const speed = 290;
            const status = getMinionStatus(slot.minionType);
            projectilePool.spawn({
              owner: 'player',
              kind: 'magma_bolt',
              x: slot.x,
              y: slot.y,
              vx: (dxToTarget / len) * speed,
              vy: (dyToTarget / len) * speed,
              damage: slot.damage,
              damageType: 'fire',
              isCrit: false,
              label: slot.minionName,
              sourceName: slot.minionName,
              ttlSec: 1.4,
              aoeRadiusPx: 0,
              statusEffectId: status.id,
              statusDurationMs: status.durationMs,
              statusPower: status.power,
              knockbackStrength: 6,
            });
            slot.attackTimerSec = slot.attackCooldownSec;
            if (particlePool) {
              particlePool.emitCombatSparks(slot.x, slot.y, 0xf97316, 4);
            }
          }
        } else {
          // Slime (hopping earth melee) and Storm Raven (fast lightning dive) with ordinal spread
          const spreadOffsetX = (ordinal - 1) * 14;
          goalX = chosenTarget.x + spreadOffsetX;
          goalY =
            slot.minionType === 'slime'
              ? chosenTarget.y + 2 - Math.abs(Math.sin(slot.hopPhase)) * 11
              : chosenTarget.y - 4 - ordinal * 5 + Math.sin(slot.hopPhase * 1.4) * 6;

          const strikeDist = slot.attackRangePx + chosenTarget.radiusPx;
          if (distToTarget <= strikeDist && slot.attackTimerSec <= 0) {
            const status = getMinionStatus(slot.minionType);
            chosenTarget.onProjectileHit({
              damage: slot.damage,
              damageType: slot.damageType,
              isCrit: false,
              label: slot.minionName,
              sourceName: slot.minionName,
              impactX: chosenTarget.x + (ordinal - 1) * 6,
              impactY: chosenTarget.y - ordinal * 12,
              isAoe: false,
              statusEffectId: status.id,
              statusDurationMs: status.durationMs,
              statusPower: status.power,
              secondaryStatusEffectId: null,
              secondaryStatusDurationMs: 0,
              secondaryStatusPower: 0,
              knockbackDirX: dxToTarget < 0 ? -1 : 1,
              knockbackStrength: slot.minionType === 'storm_raven' ? 9 : 7,
            });
            slot.attackTimerSec = slot.attackCooldownSec;
            // Small recoil hop after melee hit
            slot.vx = (dxToTarget < 0 ? 1 : -1) * 85;
            slot.vy = -55;
            if (particlePool) {
              particlePool.emitCombatSparks(
                chosenTarget.x,
                chosenTarget.y,
                getMinionAccentColor(slot.minionType),
                5
              );
            }
          }
        }
      }

      // Smooth spring-clamped motion toward goal
      const dx = goalX - slot.x;
      const dy = goalY - slot.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const desiredSpeed = Math.min(slot.moveSpeed, dist * 6.5);
        const desiredVx = (dx / dist) * desiredSpeed;
        const desiredVy = (dy / dist) * desiredSpeed;
        const blend = Math.min(1, clampedDt * 9);
        slot.vx += (desiredVx - slot.vx) * blend;
        slot.vy += (desiredVy - slot.vy) * blend;
      } else {
        slot.vx *= Math.max(0, 1 - clampedDt * 10);
        slot.vy *= Math.max(0, 1 - clampedDt * 10);
      }

      slot.x += slot.vx * clampedDt;
      slot.y += slot.vy * clampedDt;
      if (Math.abs(slot.vx) > 6) {
        slot.facing = slot.vx < 0 ? -1 : 1;
      } else if (chosenTarget) {
        slot.facing = chosenTarget.x < slot.x ? -1 : 1;
      } else {
        slot.facing = playerFacing;
      }

      // 4-frame animation tick
      slot.animTimerSec += clampedDt;
      if (slot.animTimerSec >= 0.14) {
        slot.animTimerSec = 0;
        slot.animFrame = ((slot.animFrame + 1) % 4) as 0 | 1 | 2 | 3;
      }

      const sprite = this.sprites[i];
      sprite.setTexture(this.frameSets[slot.minionType][slot.animFrame]);
      sprite.setPosition(Math.round(slot.x), Math.round(slot.y));
      sprite.setFlipX(slot.facing < 0);

      // Subtle elemental aura ring beneath/behind minion
      const accent = getMinionAccentColor(slot.minionType);
      this.auraGraphics.fillStyle(accent, 0.18);
      this.auraGraphics.fillCircle(slot.x, slot.y + 1, 9 + Math.sin(slot.hopPhase) * 1.2);
    }

    this.activeCount = nextActiveCount;
  }

  public destroy(): void {
    for (let i = 0; i < this.sprites.length; i += 1) {
      this.sprites[i].destroy();
    }
    this.sprites.length = 0;
    this.slots.length = 0;
    this.auraGraphics.destroy();
    this.activeCount = 0;
  }

  private countActive(): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      if (this.slots[i].active) {
        count += 1;
      }
    }
    return count;
  }

  private findOldestActiveIndex(): number {
    let oldestIndex = -1;
    let oldestSeq = Number.POSITIVE_INFINITY;
    let oldestAge = -1;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      if (
        slot.summonSeq < oldestSeq ||
        (slot.summonSeq === oldestSeq && slot.ageSec > oldestAge)
      ) {
        oldestSeq = slot.summonSeq;
        oldestAge = slot.ageSec;
        oldestIndex = i;
      }
    }
    return oldestIndex;
  }

  private deactivateOldest(): void {
    const idx = this.findOldestActiveIndex();
    if (idx >= 0) {
      this.slots[idx].active = false;
      this.sprites[idx].setVisible(false);
      this.sprites[idx].setActive(false);
    }
  }
}
