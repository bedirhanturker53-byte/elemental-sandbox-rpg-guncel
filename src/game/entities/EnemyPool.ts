import type Phaser from 'phaser';
import { assetRegistry, type AssetKey } from '../../assets/AssetRegistry';
import type { FloatingTextPool } from './FloatingTextPool';
import { isBlockSolid } from '../../data/BlockRegistry';
import {
  ELITE_DAMAGE_MULTIPLIER,
  ELITE_HP_MULTIPLIER,
  getAllEnemies,
  getEnemyById,
} from '../../data/EnemyRegistry';
import type {
  DamageType,
  DifficultyId,
  ElementReactionResult,
  EnemyData,
  StatusEffectId,
} from '../../data/types';
import { calculateDamage } from '../../systems/damageCalculator';
import { evaluateElementReaction } from '../../systems/elementReactionLogic';
import {
  applyDifficultyToEnemyStats,
  getDifficultyProfile,
  normalizeDifficultyId,
} from '../../systems/difficultyLogic';
import {
  hasCliffAhead,
  hasJumpableObstacleAhead,
  stepEnemyAI,
  type EnemyAIState,
  type SolidTileReader,
} from '../../systems/enemyAILogic';
import {
  createInitialBlinkFlankerState,
  createInitialCeilingAmbushState,
  createInitialSniperState,
  resolveFrontShieldMitigation,
  resolveSplitterBurstDeath,
  stepBlinkFlanker,
  stepCeilingAmbush,
  stepSniperTelegraph,
  type BlinkFlankerState,
  type CeilingAmbushState,
  type SniperTelegraphState,
} from '../../systems/enemyBehaviorLogic';
import type { AutoPlayBotTarget } from '../../systems/autoPlayBotLogic';
import { ENEMY_POOL_CAPACITY } from '../../systems/spawnLogic';
import { StatusEffectManager } from '../../systems/StatusEffectManager';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { WorldData } from '../../world/WorldData';
import {
  resolveCreatureAnimFrame4,
  type CreatureAnimFrame4,
} from '../../assets/creatureVisualLogic';
import type { ProjectileHitTarget, ProjectilePool } from './ProjectilePool';
import {
  getDamageTextColor,
  type DummyIncomingAttack,
  type DummyStatusApplication,
  type ElementReactionTriggerEvent,
} from './TrainingDummy';
import { pixelSpriteLoader } from '../art/PixelSpriteLoader';
import {
  PIXEL_SPRITE_FAMILIES,
  resolveEnemyPixelSpriteConfig,
  resolveSpriteFlipX,
  type PixelSpriteAction,
  type PixelSpriteFamilyId,
} from '../art/PixelSpriteManifest';
import { enemySpriteOverrideLoader } from '../art/EnemySpriteOverrideLoader';
import {
  computeEnemyOverrideMotion,
  computeEnemyOverrideTargetHeight,
  computeEnemyOverrideUniformScale,
  resolveEnemyOverrideFlipX,
} from '../art/EnemySpriteOverrideManifest';

const ENEMY_GRAVITY_PX_PER_SEC2 = 660;
const ENEMY_MAX_FALL_SPEED = 360;
const ENEMY_DESPAWN_DISTANCE_TILES = 48;
const COLLISION_EPS = 1e-3;
const FLOATING_TEXT_POOL_SIZE = 24;

export interface EnemyKilledEvent {
  readonly enemy: EnemyData;
  readonly isElite: boolean;
  readonly guardianDungeonId?: string;
  readonly guardianDisplayName?: string;
  readonly worldX: number;
  readonly worldY: number;
  readonly tileX: number;
  readonly tileY: number;
}

export interface EnemyHitPlayerEvent {
  readonly slotIndex: number;
  readonly enemy: EnemyData;
  readonly isElite: boolean;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly knockbackDirX: -1 | 1;
  readonly isMelee: boolean;
  readonly statuses: readonly DummyStatusApplication[];
}

export interface MeleeHitboxRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface EnemySlot {
  active: boolean;
  uid: number;
  enemy: EnemyData | null;
  isElite: boolean;
  guardianDungeonId: string | null;
  guardianDisplayName: string | null;
  ambushDungeonId: string | null;
  hp: number;
  maxHp: number;
  damage: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  grounded: boolean;
  facing: 1 | -1;
  aiState: EnemyAIState;
  attackCooldownMs: number;
  pulseCooldownMs: number;
  hopTimerMs: number;
  patrolTimerMs: number;
  patrolDir: 1 | -1;
  flyPhase: number;
  flashMs: number;
  knockbackMs: number;
  lastReactionMs: number;
  lastStatusDisplay: string;
  animElapsedMs: number;
  lastAnimFrame: CreatureAnimFrame4;
  frames4: readonly [string, string, string, string];
  pixelFamily: PixelSpriteFamilyId | null;
  pixelTintHex: number | null;
  pixelVisualHeight: number;
  pixelAttackAnimMs: number;
  pixelCurrentAnimKey: string;
  /** v5.1.5: Part 5 single-sprite PNG override texture key when loaded & active. */
  pngOverrideKey: string | null;
  pngOverrideIsFlying: boolean;
  /** v4.5.0: True for miniature enemies spawned by a `splitter_burst` enemy (prevents infinite splitting). */
  isSplitling: boolean;
  /** v4.5.0: Remaining explosion telegraph fuse for `splitter_burst` (`explode` mode). */
  explodeFuseSec: number;
  explodeFuseTotalSec: number;
  explodeRadiusPx: number;
  sniperState: SniperTelegraphState;
  ambushState: CeilingAmbushState;
  blinkState: BlinkFlankerState;
  readonly statusEffects: StatusEffectManager;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly eliteText: Phaser.GameObjects.Text;
  readonly statusText: Phaser.GameObjects.Text;
}

interface PooledDamageText {
  active: boolean;
  readonly text: Phaser.GameObjects.Text;
  vy: number;
  ageSec: number;
  ttlSec: number;
}

/**
 * Fixed-capacity (24) pooled enemy entity manager.
 * Zero per-spawn Phaser object allocations; handles AI, tile collision, status effects,
 * Elite rendering, HP bars (only damaged/Elite), and pooled floating damage numbers.
 */
export class EnemyPool {
  private readonly scene: Phaser.Scene;
  private readonly slots: EnemySlot[] = [];
  private readonly floatingTexts: PooledDamageText[] = [];
  private readonly hpBarGraphics: Phaser.GameObjects.Graphics;
  private activeCount = 0;
  private nextUid = 1;
  private difficulty: DifficultyId = 'normal';
  private onElementReaction: ((ev: ElementReactionTriggerEvent) => void) | null = null;
  private floatingTextPool: FloatingTextPool | null = null;
  private playerArmorPenetration = 0;
  private destroyed = false;

  public setFloatingTextPool(pool: FloatingTextPool | null): void {
    this.floatingTextPool = pool;
  }

  public setPlayerArmorPenetration(armorPenetration: number): void {
    this.playerArmorPenetration = Math.max(0, armorPenetration);
  }

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const allEnemies = getAllEnemies();
    const defaultSpriteKey = assetRegistry.ensureTexture(
      scene,
      allEnemies[0].spriteKey as AssetKey
    );
    for (const enemy of allEnemies) {
      assetRegistry.ensureTexture(scene, enemy.spriteKey as AssetKey);
      assetRegistry.ensureEnemyFrames4(scene, enemy.spriteKey);
    }

    for (let i = 0; i < ENEMY_POOL_CAPACITY; i += 1) {
      const sprite = scene.add.sprite(0, 0, defaultSpriteKey);
      sprite.setOrigin(0.5, 1);
      sprite.setDepth(19);
      sprite.setVisible(false);
      sprite.setActive(false);

      const eliteText = scene.add.text(0, 0, '★ ELİT', {
        fontFamily: 'monospace',
        fontSize: '5.5px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#090d16',
        strokeThickness: 2,
      });
      eliteText.setOrigin(0.5, 1);
      eliteText.setResolution(3);
      eliteText.setDepth(27);
      eliteText.setVisible(false);

      const statusText = scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '5.5px',
        fontStyle: 'bold',
        color: '#fb923c',
        stroke: '#090d16',
        strokeThickness: 2,
        align: 'center',
        wordWrap: { width: 96, useAdvancedWrap: true },
      });
      statusText.setOrigin(0.5, 1);
      statusText.setResolution(3);
      statusText.setDepth(27);
      statusText.setVisible(false);

      this.slots.push({
        active: false,
        uid: 0,
        enemy: null,
        isElite: false,
        guardianDungeonId: null,
        guardianDisplayName: null,
        ambushDungeonId: null,
        hp: 0,
        maxHp: 1,
        damage: 1,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        width: 14,
        height: 14,
        grounded: false,
        facing: 1,
        aiState: 'patrol',
        attackCooldownMs: 0,
        pulseCooldownMs: 2600,
        hopTimerMs: 0,
        patrolTimerMs: 1800,
        patrolDir: i % 2 === 0 ? 1 : -1,
        flyPhase: i * 0.7,
        flashMs: 0,
        knockbackMs: 0,
        lastReactionMs: 0,
        lastStatusDisplay: '',
        animElapsedMs: i * 110,
        lastAnimFrame: 0,
        frames4: [defaultSpriteKey, defaultSpriteKey, defaultSpriteKey, defaultSpriteKey],
        pixelFamily: null,
        pixelTintHex: null,
        pixelVisualHeight: 14,
        pixelAttackAnimMs: 0,
        pixelCurrentAnimKey: '',
        pngOverrideKey: null,
        pngOverrideIsFlying: false,
        isSplitling: false,
        explodeFuseSec: 0,
        explodeFuseTotalSec: 0,
        explodeRadiusPx: 0,
        sniperState: createInitialSniperState(),
        ambushState: createInitialCeilingAmbushState(),
        blinkState: createInitialBlinkFlankerState(),
        statusEffects: new StatusEffectManager(),
        sprite,
        eliteText,
        statusText,
      });
    }

    this.hpBarGraphics = scene.add.graphics();
    this.hpBarGraphics.setDepth(26);

    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i += 1) {
      const text = scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#090d16',
        strokeThickness: 2,
      });
      text.setOrigin(0.5, 1);
      text.setResolution(3);
      text.setDepth(35);
      text.setVisible(false);
      this.floatingTexts.push({
        active: false,
        text,
        vy: -24,
        ageSec: 0,
        ttlSec: 0.95,
      });
    }
  }

  public getCapacity(): number {
    return ENEMY_POOL_CAPACITY;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public getActiveEliteCount(): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.isElite && !slot.guardianDungeonId) {
        count += 1;
      }
    }
    return count;
  }

  public countActiveByEnemyId(enemyId: string): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.enemy?.id === enemyId) {
        count += 1;
      }
    }
    return count;
  }

  public setDifficulty(difficulty: DifficultyId): void {
    this.difficulty = normalizeDifficultyId(difficulty);
  }

  public getDifficulty(): DifficultyId {
    return this.difficulty;
  }

  public setElementReactionCallback(
    callback: ((ev: ElementReactionTriggerEvent) => void) | null
  ): void {
    this.onElementReaction = callback;
  }

  public spreadStatusInRadius(
    cx: number,
    cy: number,
    radiusPx: number,
    excludeTargetId: string,
    statusId: StatusEffectId,
    durationMs: number,
    power: number
  ): number {
    let affected = 0;
    const r2 = radiusPx * radiusPx;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }
      if (`enemy_${slot.uid}` === excludeTargetId) {
        continue;
      }
      const dx = slot.x - cx;
      const dy = slot.y - slot.height / 2 - cy;
      if (dx * dx + dy * dy <= r2) {
        slot.statusEffects.apply({ id: statusId, durationMs, power });
        affected += 1;
      }
    }
    return affected;
  }

  public applyReactionAoeDamage(
    cx: number,
    cy: number,
    radiusPx: number,
    excludeTargetId: string,
    bonusDamage: number,
    damageType: DamageType,
    label: string,
    onEnemyKilled: (ev: EnemyKilledEvent) => void
  ): number {
    let hitCount = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }
      if (`enemy_${slot.uid}` === excludeTargetId) {
        continue;
      }
      const dx = slot.x - cx;
      const dy = slot.y - slot.height / 2 - cy;
      const reach = radiusPx + Math.max(slot.width, slot.height) * 0.5;
      if (dx * dx + dy * dy <= reach * reach) {
        this.receiveAttackAtSlot(
          i,
          {
            rawDamage: bonusDamage,
            damageType,
            isCrit: false,
            label,
            knockbackDirX: dx < 0 ? -1 : 1,
            knockbackStrength: 7,
            isReactionSecondary: true,
            isAoe: true,
          },
          onEnemyKilled
        );
        hitCount += 1;
      }
    }
    return hitCount;
  }

  public spawnEnemy(
    enemyId: string,
    tileX: number,
    tileY: number,
    isElite: boolean,
    guardianOptions?: {
      readonly dungeonId?: string;
      readonly displayName?: string;
      readonly isAmbush?: boolean;
      readonly isSplitling?: boolean;
    }
  ): boolean {
    if (this.destroyed) {
      return false;
    }
    const enemy = getEnemyById(enemyId);
    if (!enemy) {
      return false;
    }

    let freeSlot: EnemySlot | null = null;
    for (let i = 0; i < this.slots.length; i += 1) {
      if (!this.slots[i].active) {
        freeSlot = this.slots[i];
        break;
      }
    }
    if (!freeSlot) {
      return false;
    }

    const isSplitling = Boolean(guardianOptions?.isSplitling);
    const isAmbush = Boolean(guardianOptions?.isAmbush && guardianOptions?.dungeonId);
    const isGuardian = Boolean(guardianOptions?.dungeonId && !isAmbush);
    const effectiveElite = !isSplitling && (isElite || isGuardian);
    const hpMult = isSplitling
      ? 0.32
      : isGuardian
        ? ELITE_HP_MULTIPLIER * 1.2
        : effectiveElite
          ? ELITE_HP_MULTIPLIER
          : 1;
    const dmgMult = isSplitling
      ? 0.65
      : isGuardian
        ? ELITE_DAMAGE_MULTIPLIER * 1.1
        : effectiveElite
          ? ELITE_DAMAGE_MULTIPLIER
          : 1;
    const worldX = tileX * TILE_SIZE + TILE_SIZE / 2;
    const worldY = (tileY + 1) * TILE_SIZE;

    freeSlot.active = true;
    freeSlot.uid = this.nextUid;
    this.nextUid += 1;
    freeSlot.enemy = enemy;
    freeSlot.isElite = effectiveElite;
    freeSlot.guardianDungeonId = isGuardian ? (guardianOptions?.dungeonId ?? null) : null;
    freeSlot.guardianDisplayName = isGuardian ? (guardianOptions?.displayName ?? null) : null;
    freeSlot.ambushDungeonId = isAmbush ? (guardianOptions?.dungeonId ?? null) : null;
    freeSlot.isSplitling = isSplitling;
    freeSlot.explodeFuseSec = 0;
    freeSlot.explodeFuseTotalSec = 0;
    freeSlot.explodeRadiusPx = 0;
    freeSlot.sniperState = createInitialSniperState();
    freeSlot.ambushState = createInitialCeilingAmbushState();
    freeSlot.blinkState = createInitialBlinkFlankerState();
    const scaledBase = applyDifficultyToEnemyStats(
      {
        maxHealth: enemy.maxHp,
        physicalDamage: enemy.damage,
        elementalDamage: 0,
        moveSpeed: enemy.moveSpeed,
        attackCooldownMs: enemy.attackCooldownMs,
      },
      this.difficulty
    );
    freeSlot.maxHp = Math.max(1, Math.round(scaledBase.maxHealth * hpMult));
    freeSlot.hp = freeSlot.maxHp;
    freeSlot.damage = Math.max(1, Math.round(scaledBase.physicalDamage * dmgMult));
    freeSlot.x = worldX;
    freeSlot.y = worldY;
    freeSlot.vx = 0;
    freeSlot.vy = 0;
    freeSlot.width = isSplitling ? Math.max(10, Math.round(enemy.widthPx * 0.72)) : enemy.widthPx;
    freeSlot.height = isSplitling ? Math.max(10, Math.round(enemy.heightPx * 0.72)) : enemy.heightPx;
    freeSlot.grounded = false;
    freeSlot.facing = -1;
    freeSlot.aiState = 'patrol';
    freeSlot.attackCooldownMs = 450;
    freeSlot.pulseCooldownMs = 2800;
    freeSlot.hopTimerMs = 350;
    freeSlot.patrolTimerMs = 1500;
    freeSlot.patrolDir = freeSlot.uid % 2 === 0 ? 1 : -1;
    freeSlot.flyPhase = freeSlot.uid * 0.9;
    freeSlot.flashMs = 0;
    freeSlot.knockbackMs = 0;
    freeSlot.lastReactionMs = 0;
    freeSlot.lastStatusDisplay = '';
    freeSlot.animElapsedMs = freeSlot.uid * 95;
    freeSlot.lastAnimFrame = 0;
    freeSlot.statusEffects.clear();

    const isMiniBoss = enemy.rank === 'mini_boss';
    const isDungeonMiniBoss = enemy.id.startsWith('miniboss_');
    const isLightningMiniBoss = isMiniBoss && !isDungeonMiniBoss && enemy.elements.includes('lightning');
    const rankScale = isSplitling
      ? 0.72
      : isDungeonMiniBoss
        ? 1.42
        : isGuardian
          ? 1.22
          : isMiniBoss
            ? 1.18
            : effectiveElite
              ? 1.12
              : 1;
    const texKey = assetRegistry.ensureTexture(this.scene, enemy.spriteKey as AssetKey);
    freeSlot.frames4 = assetRegistry.ensureEnemyFrames4(this.scene, texKey);
    freeSlot.pixelAttackAnimMs = 0;
    freeSlot.pixelCurrentAnimKey = '';

    const pxCfg = resolveEnemyPixelSpriteConfig(
      enemy.id,
      enemy.behavior,
      enemy.elements,
      enemy.heightPx
    );
    const pngOverrideTex = enemySpriteOverrideLoader.resolvePhaserOverrideTexture(
      this.scene,
      enemy.spriteKey
    );
    const pxTexKey =
      !pngOverrideTex && pixelSpriteLoader.isFamilyReady(this.scene, pxCfg.family)
        ? pixelSpriteLoader.getActionTextureKey(this.scene, pxCfg.family, 'idle')
        : null;

    if (pngOverrideTex) {
      const targetHeight = computeEnemyOverrideTargetHeight(pngOverrideTex.entry, {
        isElite: effectiveElite,
        isGuardian,
        isSplitling,
      });
      const uniformScale = computeEnemyOverrideUniformScale(
        pngOverrideTex.height,
        targetHeight
      );
      freeSlot.pngOverrideKey = pngOverrideTex.textureKey;
      freeSlot.pngOverrideIsFlying = pngOverrideTex.entry.isFlying;
      freeSlot.pixelFamily = null;
      freeSlot.pixelTintHex = null;
      freeSlot.pixelVisualHeight = targetHeight;
      freeSlot.sprite.anims?.stop();
      freeSlot.sprite.setTexture(pngOverrideTex.textureKey);
      freeSlot.sprite.setOrigin(pngOverrideTex.entry.originX, pngOverrideTex.entry.originY);
      freeSlot.sprite.setScale(uniformScale);
      freeSlot.sprite.setRotation(0);
      freeSlot.sprite.setFlipX(resolveEnemyOverrideFlipX(freeSlot.facing));
      freeSlot.sprite.setPosition(
        Math.round(worldX),
        Math.round(pngOverrideTex.entry.isFlying ? worldY - freeSlot.height * 0.5 : worldY)
      );
      this.applySlotTint(freeSlot);
    } else if (pxTexKey) {
      const placement = pixelSpriteLoader.getPlacement(
        this.scene,
        pxCfg.family,
        pxCfg.targetVisualHeight * rankScale
      );
      freeSlot.pngOverrideKey = null;
      freeSlot.pngOverrideIsFlying = false;
      freeSlot.pixelFamily = pxCfg.family;
      freeSlot.pixelTintHex = pxCfg.tintHex ?? null;
      freeSlot.pixelVisualHeight = Math.round(placement.targetVisualHeight);
      freeSlot.sprite.setTexture(pxTexKey);
      freeSlot.sprite.setOrigin(placement.originX, placement.originY);
      freeSlot.sprite.setScale(placement.scale);
      freeSlot.sprite.setRotation(0);
      const isFlyFamily = PIXEL_SPRITE_FAMILIES[pxCfg.family].isFlying;
      freeSlot.sprite.setPosition(
        Math.round(worldX),
        Math.round(isFlyFamily ? worldY - freeSlot.height * 0.5 : worldY)
      );
      const idleAnim = pixelSpriteLoader.getActionAnimKey(this.scene, pxCfg.family, 'idle');
      if (idleAnim) {
        freeSlot.sprite.play(idleAnim);
        freeSlot.pixelCurrentAnimKey = idleAnim;
      }
      this.applySlotTint(freeSlot);
    } else {
      freeSlot.pngOverrideKey = null;
      freeSlot.pngOverrideIsFlying = false;
      freeSlot.pixelFamily = null;
      freeSlot.pixelTintHex = null;
      freeSlot.sprite.anims?.stop();
      freeSlot.sprite.setOrigin(0.5, 1);
      freeSlot.sprite.setRotation(0);
      freeSlot.sprite.setTexture(freeSlot.frames4[0]);
      freeSlot.sprite.setScale(
        isSplitling
          ? 0.72
          : isDungeonMiniBoss
            ? 1.5
            : isGuardian
              ? 1.24
              : isMiniBoss
                ? 1.2
                : effectiveElite
                  ? 1.15
                  : 1
      );
      freeSlot.pixelVisualHeight = Math.max(freeSlot.height, Math.round(freeSlot.sprite.displayHeight));
      freeSlot.sprite.setPosition(Math.round(worldX), Math.round(worldY));
      freeSlot.sprite.clearTint();
    }
    freeSlot.sprite.setVisible(true);
    freeSlot.sprite.setActive(true);

    freeSlot.eliteText.setText(
      isDungeonMiniBoss
        ? `⚔ MİNİ-BOSS · ${enemy.name}`
        : isGuardian
          ? '★ MUHAFIZ'
          : isLightningMiniBoss
            ? '⚡ MİNİ-BOSS'
            : isMiniBoss
              ? '❄ MİNİ-BOSS'
              : '★ ELİT'
    );
    freeSlot.eliteText.setColor(
      isDungeonMiniBoss
        ? '#f0abfc'
        : isGuardian
          ? '#c084fc'
          : isLightningMiniBoss
            ? '#facc15'
            : isMiniBoss
              ? '#38bdf8'
              : '#fde047'
    );
    const visualTop = Math.max(freeSlot.height, freeSlot.pixelVisualHeight);
    freeSlot.eliteText.setPosition(Math.round(worldX), Math.round(worldY - visualTop - 9));
    freeSlot.eliteText.setVisible(effectiveElite || isMiniBoss);

    freeSlot.statusText.setText('');
    freeSlot.statusText.setVisible(false);

    this.activeCount += 1;
    return true;
  }

  public clearAll(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.deactivateSlot(this.slots[i]);
    }
    this.activeCount = 0;
    this.hpBarGraphics.clear();
  }

  public hasActiveEnemyById(enemyId: string): boolean {
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.enemy?.id === enemyId) {
        return true;
      }
    }
    return false;
  }

  public countAmbushEnemies(dungeonId: string): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.ambushDungeonId === dungeonId) {
        count += 1;
      }
    }
    return count;
  }

  public despawnAmbushEnemies(dungeonId: string): number {
    let removed = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.ambushDungeonId === dungeonId) {
        this.deactivateSlot(slot);
        this.activeCount = Math.max(0, this.activeCount - 1);
        removed += 1;
      }
    }
    return removed;
  }

  public applyParryRecoil(slotIndex: number, knockbackDirX: -1 | 1): void {
    const slot = this.slots[slotIndex];
    if (!slot || !slot.active || !slot.enemy) {
      return;
    }
    slot.statusEffects.apply({ id: 'stunned', durationMs: 1100, power: 1 });
    slot.vx = knockbackDirX * 150;
    if (slot.enemy.behavior !== 'flying') {
      slot.vy = -125;
      slot.grounded = false;
    }
    slot.knockbackMs = 280;
    slot.flashMs = 130;
    slot.sprite.setTintFill(0xfef08a);
    this.spawnFloatingText(slot.x, slot.y - slot.height - 8, 'SERSEM!', '#fde047', true);
  }

  public getHitTargets(onEnemyKilled: (ev: EnemyKilledEvent) => void): ProjectileHitTarget[] {
    const targets: ProjectileHitTarget[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }
      const slotIndex = i;
      targets.push({
        id: `enemy_${slot.uid}`,
        x: slot.x,
        y: slot.y - slot.height / 2,
        radiusPx: Math.max(8, Math.max(slot.width, slot.height) * 0.58),
        onProjectileHit: (hit) => {
          const statuses: DummyStatusApplication[] = [];
          if (hit.statusEffectId && hit.statusDurationMs > 0) {
            statuses.push({
              id: hit.statusEffectId,
              durationMs: hit.statusDurationMs,
              power: hit.statusPower,
            });
          }
          if (hit.secondaryStatusEffectId && hit.secondaryStatusDurationMs > 0) {
            statuses.push({
              id: hit.secondaryStatusEffectId,
              durationMs: hit.secondaryStatusDurationMs,
              power: hit.secondaryStatusPower,
            });
          }
          this.receiveAttackAtSlot(
            slotIndex,
            {
              rawDamage: hit.damage,
              damageType: hit.damageType,
              isCrit: hit.isCrit,
              label: hit.isAoe ? `${hit.label} (AoE)` : hit.label,
              statuses,
              knockbackDirX: hit.knockbackDirX,
              knockbackStrength: hit.knockbackStrength,
              attackerX: hit.originX ?? hit.impactX,
              isPiercing: hit.isPiercing,
              isAoe: hit.isAoe,
            },
            onEnemyKilled
          );
        },
      });
    }
    return targets;
  }

  public applyMeleeHitbox(
    rect: MeleeHitboxRect,
    attack: DummyIncomingAttack,
    onEnemyKilled: (ev: EnemyKilledEvent) => void
  ): number {
    let hitCount = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }
      const left = slot.x - slot.width / 2;
      const right = slot.x + slot.width / 2;
      const top = slot.y - slot.height;
      const bottom = slot.y;
      const overlaps =
        right >= rect.x &&
        left <= rect.x + rect.width &&
        bottom >= rect.y &&
        top <= rect.y + rect.height;

      if (overlaps) {
        this.receiveAttackAtSlot(i, attack, onEnemyKilled);
        hitCount += 1;
      }
    }
    return hitCount;
  }

  public applyAreaBurst(
    cx: number,
    cy: number,
    radiusPx: number,
    attack: DummyIncomingAttack,
    onEnemyKilled: (ev: EnemyKilledEvent) => void
  ): number {
    let hitCount = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }
      const dx = slot.x - cx;
      const dy = slot.y - slot.height / 2 - cy;
      const reach = radiusPx + Math.max(slot.width, slot.height) * 0.5;
      if (dx * dx + dy * dy <= reach * reach) {
        const dir: -1 | 1 = dx < 0 ? -1 : 1;
        this.receiveAttackAtSlot(
          i,
          {
            ...attack,
            knockbackDirX: attack.knockbackDirX ?? dir,
            isAoe: true,
          },
          onEnemyKilled
        );
        hitCount += 1;
      }
    }
    return hitCount;
  }

  /**
   * v1.8.0: Chains lightning from an origin point to up to `maxTargets` active enemies within `radiusPx`,
   * applying damage + shocked status and returning exact jump coordinates for CombatVfxPool zigzag bolts.
   */
  public applyChainLightningJumps(
    originX: number,
    originY: number,
    radiusPx: number,
    maxTargets: number,
    excludeTargetId: string | null,
    attack: DummyIncomingAttack,
    onEnemyKilled: (ev: EnemyKilledEvent) => void
  ): readonly { readonly fromX: number; readonly fromY: number; readonly toX: number; readonly toY: number }[] {
    const jumps: { fromX: number; fromY: number; toX: number; toY: number }[] = [];
    const visited = new Set<string>();
    if (excludeTargetId) {
      visited.add(excludeTargetId);
    }

    let curX = originX;
    let curY = originY;
    const radiusSq = radiusPx * radiusPx;
    const limit = Math.max(0, Math.floor(maxTargets));

    for (let step = 0; step < limit; step += 1) {
      let bestSlotIndex = -1;
      let bestDistSq = radiusSq;
      let bestX = 0;
      let bestY = 0;

      for (let i = 0; i < this.slots.length; i += 1) {
        const slot = this.slots[i];
        if (!slot.active || !slot.enemy || slot.hp <= 0) {
          continue;
        }
        const tid = `enemy_${slot.uid}`;
        if (visited.has(tid)) {
          continue;
        }
        const tx = slot.x;
        const ty = slot.y - slot.height / 2;
        const dx = tx - curX;
        const dy = ty - curY;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestSlotIndex = i;
          bestX = tx;
          bestY = ty;
        }
      }

      if (bestSlotIndex < 0) {
        break;
      }

      const chosenSlot = this.slots[bestSlotIndex];
      visited.add(`enemy_${chosenSlot.uid}`);
      jumps.push({ fromX: curX, fromY: curY, toX: bestX, toY: bestY });

      const falloffMult = Math.max(0.55, 1 - step * 0.12);
      this.receiveAttackAtSlot(
        bestSlotIndex,
        {
          ...attack,
          rawDamage: Math.max(1, Math.round(attack.rawDamage * falloffMult)),
          knockbackDirX: bestX < curX ? -1 : 1,
        },
        onEnemyKilled
      );

      curX = bestX;
      curY = bestY;
    }

    return jumps;
  }

  public receiveAttackAtSlot(
    slotIndex: number,
    attack: DummyIncomingAttack,
    onEnemyKilled: (ev: EnemyKilledEvent) => void
  ): number {
    const slot = this.slots[slotIndex];
    if (!slot || !slot.active || !slot.enemy || slot.explodeFuseSec > 0) {
      return 0;
    }

    const isTargetShocked = slot.statusEffects.has('shocked');
    let shockedAdjustedRaw =
      attack.isCrit && isTargetShocked
        ? Math.max(1, Math.round(attack.rawDamage * 1.2))
        : attack.rawDamage;

    // v4.5.0: Front-Shielded directional mitigation (68% front physical block, 115% backstab, bypass on pierce/AoE/elemental)
    let frontShieldBlocked = false;
    if (slot.enemy.behaviorArchetype === 'front_shielded') {
      const shieldResult = resolveFrontShieldMitigation({
        enemyX: slot.x,
        enemyFacing: slot.facing,
        attackerX:
          attack.attackerX ??
          (attack.knockbackDirX !== undefined ? slot.x - attack.knockbackDirX * 24 : undefined),
        damageType: attack.damageType,
        isPiercing: attack.isPiercing,
        isAoe: attack.isAoe,
      });
      shockedAdjustedRaw = Math.max(1, Math.round(shockedAdjustedRaw * shieldResult.multiplier));
      frontShieldBlocked = shieldResult.blockedByShield;
      if (shieldResult.blockedByShield && shieldResult.floatingLabel) {
        this.spawnFloatingText(
          slot.x,
          slot.y - slot.height - 16,
          shieldResult.floatingLabel,
          '#cbd5e1',
          false
        );
      }
    }

    const calc = calculateDamage({
      baseDamage: shockedAdjustedRaw,
      damageType: attack.damageType,
      critChance: 0,
      targetDefense: slot.enemy.defense,
      armorPenetration: this.playerArmorPenetration,
      targetResistances: slot.enemy.resistances,
      isTargetShielded: slot.statusEffects.isShielded(),
      isTargetShocked,
      randomFn: () => 0.99,
    });

    const finalDmg = calc.finalDamage;
    slot.hp = Math.max(0, slot.hp - finalDmg);
    slot.flashMs = 110;
    if (frontShieldBlocked) {
      slot.sprite.setTintFill(0x94a3b8);
    }

    const flashColor = attack.isCrit
      ? 0xfef08a
      : attack.damageType === 'fire'
        ? 0xfb923c
        : attack.damageType === 'water'
          ? 0x38bdf8
          : attack.damageType === 'earth'
            ? 0xf59e0b
            : attack.damageType === 'air'
              ? 0x67e8f9
              : attack.damageType === 'frost'
                ? 0x7dd3fc
                : attack.damageType === 'lightning'
                  ? 0xfacc15
                  : 0xffffff;
    slot.sprite.setTintFill(flashColor);

    // v1.3.0 Evaluate 4-Element Reaction before applying the new hit's statuses
    let reactionTriggered: ElementReactionResult | null = null;
    const targetId = `enemy_${slot.uid}`;
    const targetX = slot.x;
    const targetY = slot.y - slot.height / 2;
    if (!attack.isReactionSecondary) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const activeIds = slot.statusEffects.getActive().map((s) => s.id);
      const reaction = evaluateElementReaction(
        activeIds,
        attack.damageType,
        finalDmg,
        nowMs,
        slot.lastReactionMs
      );
      if (reaction) {
        slot.lastReactionMs = nowMs;
        reactionTriggered = reaction;
        if (reaction.consumeStatus) {
          slot.statusEffects.remove(reaction.consumeStatus);
        }
        if (reaction.applyStunDurationMs > 0) {
          slot.statusEffects.apply({
            id: 'stunned',
            durationMs: reaction.applyStunDurationMs,
            power: 1,
          });
        }
        if (reaction.applySlowDurationMs > 0) {
          slot.statusEffects.apply({
            id: 'slow',
            durationMs: reaction.applySlowDurationMs,
            power: 35,
          });
        }
        if (reaction.applyFrozenDurationMs && reaction.applyFrozenDurationMs > 0) {
          slot.statusEffects.apply({
            id: 'frozen',
            durationMs: reaction.applyFrozenDurationMs,
            power: 1,
          });
        }
        const reactionBonus = reaction.ignoreDefense
          ? reaction.bonusDamage
          : calculateDamage({
              baseDamage: reaction.bonusDamage,
              damageType: reaction.element,
              critChance: 0,
              targetDefense: 0,
              targetResistances: slot.enemy.resistances,
              isTargetShielded: slot.statusEffects.isShielded(),
              randomFn: () => 0.99,
            }).finalDamage;
        slot.hp = Math.max(0, slot.hp - reactionBonus);
        if (reaction.knockbackStrength > 0) {
          const rDir = attack.knockbackDirX ?? 1;
          const rImpulse = Math.min(250, Math.max(95, reaction.knockbackStrength * 14));
          slot.vx = rDir * rImpulse;
          if (slot.enemy.behavior !== 'flying') {
            slot.vy = -135;
            slot.grounded = false;
          }
          slot.knockbackMs = 280;
        }
        this.spawnFloatingText(
          slot.x,
          slot.y - slot.height - 16,
          `${reaction.label} +${reactionBonus}`,
          reaction.colorHex,
          true,
          true
        );
      }
    }

    if (attack.statuses && attack.statuses.length > 0) {
      for (const st of attack.statuses) {
        slot.statusEffects.apply({
          id: st.id,
          durationMs: st.id === 'knockback' ? Math.max(250, st.durationMs) : st.durationMs,
          power: st.power ?? 0,
        });
      }
    }

    if (attack.knockbackStrength && attack.knockbackStrength > 0) {
      const dir = attack.knockbackDirX ?? 1;
      const impulse = Math.min(220, Math.max(70, attack.knockbackStrength * 14));
      slot.vx = dir * impulse;
      if (slot.enemy.behavior !== 'flying') {
        slot.vy = -110;
        slot.grounded = false;
      }
      slot.knockbackMs = 220;
    }

    const suffix = calc.resisted ? ' (Direnç)' : calc.weak ? ' (Zayıf!)' : '';
    const critBang = attack.isCrit ? '!' : '';
    this.spawnFloatingText(
      slot.x + ((slot.uid % 3) - 1) * 4,
      slot.y - slot.height - 6,
      `${finalDmg}${critBang}${suffix}`,
      getDamageTextColor(attack.damageType, attack.isCrit),
      attack.isCrit
    );

    if (slot.hp <= 0) {
      this.handleLethalSlot(slot, onEnemyKilled);
    }

    if (reactionTriggered) {
      this.onElementReaction?.({
        result: reactionTriggered,
        targetType: 'enemy',
        targetId,
        x: targetX,
        y: targetY,
        knockbackDirX: attack.knockbackDirX ?? 1,
      });
    }

    return finalDmg + (reactionTriggered?.bonusDamage ?? 0);
  }

  public update(
    dtSec: number,
    world: WorldData,
    playerCenterX: number,
    playerCenterY: number,
    isPlayerAlive: boolean,
    projectiles: ProjectilePool,
    onEnemyHitPlayer: (ev: EnemyHitPlayerEvent) => void,
    onEnemyKilled: (ev: EnemyKilledEvent) => void,
    playerFacing: 1 | -1 = 1
  ): void {
    if (this.destroyed) {
      return;
    }

    const clampedDt = Math.min(0.05, Math.max(0, dtSec));
    const dtMs = clampedDt * 1000;
    const tileReader: SolidTileReader = {
      isSolidTile: (tx, ty) => {
        if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) {
          return true;
        }
        return isBlockSolid(world.getFg(tx, ty));
      },
    };

    this.hpBarGraphics.clear();
    let count = 0;

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy) {
        continue;
      }

      // Despawn enemies far away from player to recycle fixed 24-slot pool
      const distTiles = Math.hypot(playerCenterX - slot.x, playerCenterY - slot.y) / TILE_SIZE;
      if (distTiles > ENEMY_DESPAWN_DISTANCE_TILES) {
        this.deactivateSlot(slot);
        continue;
      }

      // 1. Status effects & Burn/Poison DoT
      const steppedStatuses = slot.statusEffects.update(dtMs);
      if (steppedStatuses.ticks.length > 0) {
        for (const tick of steppedStatuses.ticks) {
          const isFire = tick.isFireElemental;
          const dotCalc = calculateDamage({
            baseDamage: tick.power,
            damageType: isFire ? 'fire' : 'physical',
            critChance: 0,
            targetDefense: 0,
            targetResistances: isFire ? slot.enemy.resistances : undefined,
            isTargetShielded: slot.statusEffects.isShielded(),
            randomFn: () => 0.99,
          });
          slot.hp = Math.max(0, slot.hp - dotCalc.finalDamage);
          slot.flashMs = 80;
          slot.sprite.setTintFill(isFire ? 0xfb923c : 0x4ade80);
          this.spawnFloatingText(
            slot.x,
            slot.y - slot.height - 6,
            `-${dotCalc.finalDamage} ${isFire ? 'Yanma' : 'Zehir'}`,
            getDamageTextColor(isFire ? 'fire' : 'poison', false),
            false
          );
          if (slot.hp <= 0) {
            this.handleLethalSlot(slot, onEnemyKilled);
            break;
          }
        }
        if (!slot.active) {
          continue;
        }
      }

      // v4.5.0: Splitter Burst explode telegraph countdown & AoE detonation
      if (slot.explodeFuseSec > 0) {
        slot.explodeFuseSec = Math.max(0, slot.explodeFuseSec - clampedDt);
        slot.vx = 0;
        slot.vy = 0;
        const fuseRatio =
          slot.explodeFuseTotalSec > 0
            ? 1 - slot.explodeFuseSec / slot.explodeFuseTotalSec
            : 1;
        const ringColor = slot.enemy.id === 'abyssal_jelly' ? 0x38bdf8 : slot.enemy.id === 'abyss_ether_bomber' ? 0x2dd4bf : 0xf97316;
        const currentR = Math.max(10, slot.explodeRadiusPx * (0.35 + fuseRatio * 0.65));
        this.hpBarGraphics.lineStyle(2, ringColor, 0.45 + fuseRatio * 0.5);
        this.hpBarGraphics.strokeCircle(slot.x, slot.y - slot.height / 2, currentR);
        this.hpBarGraphics.fillStyle(ringColor, 0.14 + fuseRatio * 0.18);
        this.hpBarGraphics.fillCircle(slot.x, slot.y - slot.height / 2, currentR);
        const pulseWhite = Math.floor(slot.explodeFuseSec * 20) % 2 === 0;
        slot.sprite.setTintFill(pulseWhite ? 0xffffff : ringColor);

        if (slot.explodeFuseSec <= 0) {
          const distToPlayer = Math.hypot(
            playerCenterX - slot.x,
            playerCenterY - (slot.y - slot.height / 2)
          );
          if (isPlayerAlive && distToPlayer <= slot.explodeRadiusPx + 10) {
            const burstStatuses: DummyStatusApplication[] = [];
            if (slot.enemy.statusEffectId && slot.enemy.statusDurationMs) {
              burstStatuses.push({
                id: slot.enemy.statusEffectId,
                durationMs: slot.enemy.statusDurationMs,
                power: slot.enemy.statusPower ?? 0,
              });
            }
            onEnemyHitPlayer({
              slotIndex: i,
              enemy: slot.enemy,
              isElite: slot.isElite,
              damage: Math.max(1, Math.round(slot.damage * 1.15)),
              damageType: slot.enemy.attackDamageType,
              knockbackDirX: playerCenterX < slot.x ? -1 : 1,
              isMelee: false,
              statuses: burstStatuses,
            });
          }
          this.killSlot(slot, onEnemyKilled);
          continue;
        }
        count += 1;
        continue;
      }

      slot.knockbackMs = Math.max(0, slot.knockbackMs - dtMs);
      const prevAttackCooldownMs = slot.attackCooldownMs;

      const isFlying = slot.enemy.behavior === 'flying';
      const obstacleAhead = isFlying
        ? false
        : hasJumpableObstacleAhead(
            tileReader,
            slot.x,
            slot.y,
            slot.width / 2,
            slot.facing,
            TILE_SIZE
          );
      const cliffAhead = isFlying
        ? false
        : hasCliffAhead(
            tileReader,
            slot.x,
            slot.y,
            slot.width / 2,
            slot.patrolDir,
            TILE_SIZE
          );

      const diffProfile = getDifficultyProfile(this.difficulty);
      // 2. Pure AI decision step
      const ai = stepEnemyAI({
        enemy: slot.enemy,
        x: slot.x,
        y: slot.y - slot.height / 2,
        vx: slot.vx,
        vy: slot.vy,
        grounded: slot.grounded,
        facing: slot.facing,
        aiState: slot.aiState,
        attackCooldownMs: slot.attackCooldownMs,
        hopTimerMs: slot.hopTimerMs,
        patrolTimerMs: slot.patrolTimerMs,
        patrolDir: slot.patrolDir,
        flyPhase: slot.flyPhase,
        playerX: playerCenterX,
        playerY: playerCenterY,
        playerAlive: isPlayerAlive,
        dtSec: clampedDt,
        tileSize: TILE_SIZE,
        isStunned: slot.statusEffects.isImmobilized(),
        moveSpeedMultiplier:
          slot.statusEffects.getMoveSpeedMultiplier() * diffProfile.enemySpeedMultiplier,
        knockbackMs: slot.knockbackMs,
        obstacleAhead,
        cliffAhead,
        attackCooldownMultiplier: diffProfile.enemyAttackCooldownMultiplier,
      });

      slot.aiState = ai.aiState;
      slot.facing = ai.facing;
      slot.vx = ai.vx;
      slot.vy = ai.vy;
      slot.attackCooldownMs = ai.attackCooldownMs;
      slot.hopTimerMs = ai.hopTimerMs;
      slot.patrolTimerMs = ai.patrolTimerMs;
      slot.patrolDir = ai.patrolDir;
      slot.flyPhase = ai.flyPhase;

      // v4.5.0: Apply specialized behavior archetypes (5 archetypes)
      const archetype = slot.enemy.behaviorArchetype;
      let skipGravityThisFrame = false;
      let suppressDefaultRanged = false;
      let forceArchetypeTint: number | null = null;
      let archetypeWantsBlinkStrike = false;

      if (slot.isSplitling) {
        slot.vx *= 1.38;
      }

      if (archetype === 'sniper_telegraph' && !slot.statusEffects.isImmobilized()) {
        suppressDefaultRanged = true;
        const snipe = stepSniperTelegraph({
          state: slot.sniperState,
          enemyX: slot.x,
          enemyY: slot.y - slot.height / 2,
          playerX: playerCenterX,
          playerY: playerCenterY,
          playerAlive: isPlayerAlive,
          moveSpeed: slot.enemy.moveSpeed * slot.statusEffects.getMoveSpeedMultiplier() * diffProfile.enemySpeedMultiplier,
          dtSec: clampedDt,
          projectileSpeedPx: slot.enemy.projectileSpeedPx,
        });
        slot.sniperState = snipe.nextState;
        slot.facing = snipe.facing;
        if (slot.knockbackMs <= 0) {
          slot.vx = snipe.vx;
        }
        if (snipe.isAiming) {
          const parsedLaser = slot.enemy.sniperTelegraphColorHex
            ? Number.parseInt(slot.enemy.sniperTelegraphColorHex.replace('#', ''), 16)
            : Number.NaN;
          const laserColor = Number.isFinite(parsedLaser) ? parsedLaser : 0xef4444;
          const originY = slot.y - slot.height * 0.55;
          const alpha = 0.35 + snipe.aimProgress * 0.65;
          const lineW = snipe.aimProgress > 0.72 ? 2 : 1;
          this.hpBarGraphics.lineStyle(lineW, laserColor, alpha);
          this.hpBarGraphics.lineBetween(
            slot.x,
            originY,
            snipe.nextState.lockedTargetX,
            snipe.nextState.lockedTargetY
          );
          this.hpBarGraphics.fillStyle(laserColor, alpha);
          this.hpBarGraphics.fillCircle(slot.x, originY, 2 + snipe.aimProgress * 2);
          forceArchetypeTint = laserColor;
        }
        if (snipe.wantsFire) {
          const muzzleX = slot.x + snipe.fireDirX * 9;
          const muzzleY = slot.y - slot.height * 0.55 + snipe.fireDirY * 7;
          projectiles.spawn({
            owner: 'enemy',
            kind: slot.enemy.projectileKind ?? 'crystal_lancer_beam',
            x: muzzleX,
            y: muzzleY,
            vx: snipe.fireDirX * snipe.projectileSpeedPx,
            vy: snipe.fireDirY * snipe.projectileSpeedPx,
            damage: slot.damage,
            damageType: slot.enemy.attackDamageType,
            isCrit: false,
            label: slot.isElite ? `★ ${slot.enemy.name}` : slot.enemy.name,
            sourceName: slot.isElite ? `Elit ${slot.enemy.name}` : slot.enemy.name,
            ttlSec: 2.2,
            piercing: false,
            statusEffectId: slot.enemy.statusEffectId ?? null,
            statusDurationMs: slot.enemy.statusDurationMs ?? 0,
            statusPower: slot.enemy.statusPower ?? 0,
            secondaryStatusEffectId: slot.enemy.secondaryStatusEffectId ?? null,
            secondaryStatusDurationMs: slot.enemy.secondaryStatusDurationMs ?? 0,
            secondaryStatusPower: slot.enemy.secondaryStatusPower ?? 0,
          });
        }
      } else if (archetype === 'ceiling_ambush' && !slot.statusEffects.isImmobilized()) {
        const ambush = stepCeilingAmbush({
          state: slot.ambushState,
          enemyX: slot.x,
          enemyY: slot.y - slot.height / 2,
          playerX: playerCenterX,
          playerY: playerCenterY,
          playerAlive: isPlayerAlive,
          dtSec: clampedDt,
        });
        slot.ambushState = ambush.nextState;
        if (ambush.stayMotionless) {
          slot.vx = 0;
          slot.vy = 0;
          skipGravityThisFrame = true;
          if (ambush.showWarningFlash) {
            forceArchetypeTint = 0xfde047;
            this.hpBarGraphics.fillStyle(0xfde047, 0.95);
            this.hpBarGraphics.fillCircle(slot.x, slot.y - slot.height - 6, 3);
          }
        } else if (ambush.triggerLungeImpulse) {
          slot.vx = ambush.lungeVx;
          slot.vy = ambush.lungeVy;
          slot.grounded = false;
          slot.facing = ambush.lungeVx >= 0 ? 1 : -1;
          this.spawnFloatingText(slot.x, slot.y - slot.height - 8, 'PUSU!', '#fde047', true);
        } else if (ambush.nextState.phase === 'lunging') {
          slot.vx = ambush.lungeVx;
          if (isFlying) {
            slot.vy = ambush.lungeVy;
          }
        }
      } else if (archetype === 'blink_flanker' && !slot.statusEffects.isImmobilized()) {
        const blink = stepBlinkFlanker({
          state: slot.blinkState,
          enemyX: slot.x,
          enemyY: slot.y,
          playerX: playerCenterX,
          playerY: playerCenterY,
          playerFacing,
          playerAlive: isPlayerAlive,
          dtSec: clampedDt,
          minWorldX: TILE_SIZE * 2,
          maxWorldX: (world.width - 2) * TILE_SIZE,
        });
        slot.blinkState = blink.nextState;
        if (blink.freezeMovement) {
          slot.vx = 0;
        }
        if (blink.showTelegraphFlash) {
          const blinkColor = slot.enemy.id === 'rift_flanker' ? 0xc084fc : 0xf97316;
          forceArchetypeTint = blinkColor;
          this.hpBarGraphics.lineStyle(1.5, blinkColor, 0.85);
          this.hpBarGraphics.strokeCircle(slot.x, slot.y - slot.height / 2, 11);
        }
        if (blink.executeBlink) {
          let destX = blink.blinkToX;
          let destY = blink.blinkToY;
          const destTx = Math.floor(destX / TILE_SIZE);
          const destTy = Math.floor((destY - 6) / TILE_SIZE);
          if (!world.inBounds(destTx, destTy) || isBlockSolid(world.getFg(destTx, destTy))) {
            // Safe fallback right beside player if behind tile is solid rock
            const altX = playerCenterX + playerFacing * 40;
            const altTx = Math.floor(altX / TILE_SIZE);
            if (world.inBounds(altTx, destTy) && !isBlockSolid(world.getFg(altTx, destTy))) {
              destX = altX;
            } else {
              destX = playerCenterX;
            }
          }
          slot.x = destX;
          slot.y = destY;
          slot.facing = blink.blinkFacing;
          slot.vx = blink.blinkFacing * 150;
          this.spawnFloatingText(slot.x, slot.y - slot.height - 6, '⚡ IŞIN!', '#e879f9', false);
          archetypeWantsBlinkStrike = blink.wantsFastStrike;
        }
      }

      if (archetype === 'front_shielded') {
        const shieldX = slot.x + slot.facing * (slot.width * 0.52);
        this.hpBarGraphics.fillStyle(0x94a3b8, 0.85);
        this.hpBarGraphics.fillRect(Math.round(shieldX - 1.5), Math.round(slot.y - slot.height + 2), 3, Math.max(8, slot.height - 4));
      }

      // v3.7.2 Rock Beetle short-range armored lunge burst
      if (
        slot.enemy.id === 'rock_beetle' &&
        isPlayerAlive &&
        slot.grounded &&
        slot.aiState === 'chase' &&
        slot.knockbackMs <= 0 &&
        !slot.statusEffects.isImmobilized()
      ) {
        const dxToPlayer = playerCenterX - slot.x;
        const absDxToPlayer = Math.abs(dxToPlayer);
        if (absDxToPlayer >= 36 && absDxToPlayer <= 116 && slot.attackCooldownMs <= 380) {
          const dir = dxToPlayer >= 0 ? 1 : -1;
          slot.vx = dir * Math.max(Math.abs(slot.vx), slot.enemy.moveSpeed * 2.15);
          slot.vy = Math.min(slot.vy, -125);
          slot.grounded = false;
          slot.attackCooldownMs = Math.max(slot.attackCooldownMs, 1150);
        }
      }

      // 3. Apply gravity (ground enemies) & tile collision
      if (!isFlying && !skipGravityThisFrame) {
        slot.vy = Math.min(ENEMY_MAX_FALL_SPEED, slot.vy + ENEMY_GRAVITY_PX_PER_SEC2 * clampedDt);
      }
      this.moveWithTileCollision(slot, world, clampedDt, isFlying || skipGravityThisFrame);
      if (forceArchetypeTint !== null && slot.flashMs <= 0) {
        slot.sprite.setTint(forceArchetypeTint);
      }

      // 4. Execute enemy attacks
      if (!suppressDefaultRanged && ai.wantsRangedAttack && slot.enemy.projectileKind) {
        const speed = slot.enemy.projectileSpeedPx ?? 240;
        const muzzleX = slot.x + ai.aimDx * 8;
        const muzzleY = slot.y - slot.height / 2 + ai.aimDy * 6;
        projectiles.spawn({
          owner: 'enemy',
          kind: slot.enemy.projectileKind,
          x: muzzleX,
          y: muzzleY,
          vx: ai.aimDx * speed,
          vy: ai.aimDy * speed,
          damage: slot.damage,
          damageType: slot.enemy.attackDamageType,
          isCrit: false,
          label: slot.isElite ? `★ ${slot.enemy.name}` : slot.enemy.name,
          sourceName: slot.isElite ? `Elit ${slot.enemy.name}` : slot.enemy.name,
          ttlSec: 2.8,
          piercing: false,
          statusEffectId: slot.enemy.statusEffectId ?? null,
          statusDurationMs: slot.enemy.statusDurationMs ?? 0,
          statusPower: slot.enemy.statusPower ?? 0,
          secondaryStatusEffectId: slot.enemy.secondaryStatusEffectId ?? null,
          secondaryStatusDurationMs: slot.enemy.secondaryStatusDurationMs ?? 0,
          secondaryStatusPower: slot.enemy.secondaryStatusPower ?? 0,
          knockbackStrength:
            slot.enemy.statusEffectId === 'knockback' ||
            slot.enemy.secondaryStatusEffectId === 'knockback'
              ? 12
              : 0,
        });
      } else if (ai.wantsMeleeAttack || (archetypeWantsBlinkStrike && Math.hypot(playerCenterX - slot.x, playerCenterY - (slot.y - slot.height / 2)) <= 104)) {
        const statuses: DummyStatusApplication[] = [];
        if (slot.enemy.statusEffectId && slot.enemy.statusDurationMs) {
          statuses.push({
            id: slot.enemy.statusEffectId,
            durationMs: slot.enemy.statusDurationMs,
            power: slot.enemy.statusPower ?? 0,
          });
        }
        if (slot.enemy.secondaryStatusEffectId && slot.enemy.secondaryStatusDurationMs) {
          statuses.push({
            id: slot.enemy.secondaryStatusEffectId,
            durationMs: slot.enemy.secondaryStatusDurationMs,
            power: slot.enemy.secondaryStatusPower ?? 0,
          });
        }
        onEnemyHitPlayer({
          slotIndex: i,
          enemy: slot.enemy,
          isElite: slot.isElite,
          damage: slot.damage,
          damageType: slot.enemy.attackDamageType,
          knockbackDirX: playerCenterX < slot.x ? -1 : 1,
          isMelee: true,
          statuses,
        });
      }

      // v4.4.0 Biome Dungeon Mini-Bosses unique periodic special attacks
      if (
        slot.enemy.id.startsWith('miniboss_') &&
        isPlayerAlive &&
        !slot.statusEffects.isImmobilized()
      ) {
        slot.pulseCooldownMs = Math.max(0, slot.pulseCooldownMs - dtMs);
        if (slot.pulseCooldownMs <= 0) {
          const originY = slot.y - slot.height / 2;
          const distToPlayer = Math.hypot(playerCenterX - slot.x, playerCenterY - originY);
          if (distToPlayer <= 14 * TILE_SIZE) {
            const baseAng = Math.atan2(playerCenterY - originY, playerCenterX - slot.x);
            const dir = playerCenterX >= slot.x ? 1 : -1;
            switch (slot.enemy.id) {
              case 'miniboss_root_golem': {
                slot.pulseCooldownMs = 3400;
                // Root shockwave + 3-way thorn spore burst
                for (const offset of [-0.28, 0, 0.28]) {
                  const ang = baseAng + offset;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'spore_bolt',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 205,
                    vy: Math.sin(ang) * 205,
                    damage: Math.max(1, Math.round(slot.damage * 0.85)),
                    damageType: 'earth',
                    isCrit: false,
                    label: 'Diken Şoku',
                    sourceName: slot.enemy.name,
                    ttlSec: 1.6,
                    statusEffectId: 'poisoned',
                    statusDurationMs: 3200,
                    statusPower: 4,
                  });
                }
                break;
              }
              case 'miniboss_frost_knight': {
                slot.pulseCooldownMs = 3200;
                // Shielded lunge + 3-way frost shard fan
                slot.vx = dir * Math.max(165, slot.enemy.moveSpeed * 2.1);
                if (slot.grounded) {
                  slot.vy = -140;
                  slot.grounded = false;
                }
                for (const offset of [-0.24, 0, 0.24]) {
                  const ang = baseAng + offset;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'ice_shard',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 245,
                    vy: Math.sin(ang) * 245,
                    damage: Math.max(1, Math.round(slot.damage * 0.85)),
                    damageType: 'frost',
                    isCrit: false,
                    label: 'Buzul Mızrağı',
                    sourceName: slot.enemy.name,
                    ttlSec: 1.8,
                    statusEffectId: 'chilled',
                    statusDurationMs: 2800,
                    statusPower: 25,
                  });
                }
                break;
              }
              case 'miniboss_tide_warden': {
                slot.pulseCooldownMs = 3000;
                // High-speed leap splash + 3-way water vortex bolts
                slot.vx = dir * 185;
                if (slot.grounded) {
                  slot.vy = -195;
                  slot.grounded = false;
                }
                for (const offset of [-0.32, 0, 0.32]) {
                  const ang = baseAng + offset;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'water_bolt',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 235,
                    vy: Math.sin(ang) * 235,
                    damage: Math.max(1, Math.round(slot.damage * 0.88)),
                    damageType: 'water',
                    isCrit: false,
                    label: 'Gelgit Girdabı',
                    sourceName: slot.enemy.name,
                    ttlSec: 2.0,
                    statusEffectId: 'wet',
                    statusDurationMs: 4000,
                    statusPower: 1,
                  });
                }
                break;
              }
              case 'miniboss_ember_smith': {
                slot.pulseCooldownMs = 3300;
                // Hammer slam ember arc
                for (const offset of [-0.42, -0.14, 0.14, 0.42]) {
                  const ang = baseAng + offset;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'magma_bolt',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 240,
                    vy: Math.sin(ang) * 240,
                    damage: Math.max(1, Math.round(slot.damage * 0.86)),
                    damageType: 'fire',
                    isCrit: false,
                    label: 'Köz Çekici Kıvılcımı',
                    sourceName: slot.enemy.name,
                    ttlSec: 1.9,
                    statusEffectId: 'burning',
                    statusDurationMs: 3600,
                    statusPower: 6,
                  });
                }
                break;
              }
              case 'miniboss_void_warden': {
                slot.pulseCooldownMs = 3100;
                // Short astral blink + 4-way piercing void ring
                const blinkX = slot.x + dir * 40;
                const blinkTx = Math.floor(blinkX / TILE_SIZE);
                const blinkTy = Math.floor((slot.y - 8) / TILE_SIZE);
                if (world.inBounds(blinkTx, blinkTy) && !isBlockSolid(world.getFg(blinkTx, blinkTy))) {
                  slot.x = blinkX;
                }
                for (let b = 0; b < 4; b += 1) {
                  const ang = baseAng + (b * Math.PI) / 2;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'void_bolt',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 265,
                    vy: Math.sin(ang) * 265,
                    damage: Math.max(1, Math.round(slot.damage * 0.85)),
                    damageType: 'lightning',
                    isCrit: false,
                    label: 'Hiçlik Işını',
                    sourceName: slot.enemy.name,
                    ttlSec: 1.8,
                    statusEffectId: 'shocked',
                    statusDurationMs: 3200,
                    statusPower: 18,
                  });
                }
                break;
              }
              case 'miniboss_solar_commander': {
                slot.pulseCooldownMs = 2900;
                // Armored spear charge + 3-point solar burst
                slot.vx = dir * Math.max(210, slot.enemy.moveSpeed * 2.2);
                for (const offset of [-0.25, 0, 0.25]) {
                  const ang = baseAng + offset;
                  projectiles.spawn({
                    owner: 'enemy',
                    kind: 'crimson_beam',
                    x: slot.x + Math.cos(ang) * 10,
                    y: originY + Math.sin(ang) * 10,
                    vx: Math.cos(ang) * 290,
                    vy: Math.sin(ang) * 290,
                    damage: Math.max(1, Math.round(slot.damage * 0.9)),
                    damageType: 'fire',
                    isCrit: false,
                    label: 'Kızıl Güneş Patlaması',
                    sourceName: slot.enemy.name,
                    ttlSec: 1.8,
                    statusEffectId: 'burning',
                    statusDurationMs: 4200,
                    statusPower: 9,
                  });
                }
                break;
              }
              default:
                slot.pulseCooldownMs = 3500;
                break;
            }
          }
        }
      }

      // v1.8.1 Tempest Colossus mini-boss periodic 4-bolt electric shock pulse
      if (
        slot.enemy.id === 'tempest_colossus' &&
        isPlayerAlive &&
        !slot.statusEffects.isImmobilized()
      ) {
        slot.pulseCooldownMs = Math.max(0, slot.pulseCooldownMs - dtMs);
        if (slot.pulseCooldownMs <= 0) {
          const distToPlayer = Math.hypot(
            playerCenterX - slot.x,
            playerCenterY - (slot.y - slot.height / 2)
          );
          if (distToPlayer <= 7.5 * TILE_SIZE) {
            slot.pulseCooldownMs = 4000;
            const originY = slot.y - slot.height / 2;
            const baseAng = Math.atan2(playerCenterY - originY, playerCenterX - slot.x);
            for (let b = 0; b < 4; b += 1) {
              const ang = baseAng + (b * Math.PI) / 2;
              projectiles.spawn({
                owner: 'enemy',
                kind: 'spark_bolt',
                x: slot.x + Math.cos(ang) * 8,
                y: originY + Math.sin(ang) * 8,
                vx: Math.cos(ang) * 185,
                vy: Math.sin(ang) * 185,
                damage: Math.max(1, Math.round(slot.damage * 0.72)),
                damageType: 'lightning',
                isCrit: false,
                label: 'Fırtına Şoku',
                sourceName: slot.enemy.name,
                ttlSec: 0.75,
                piercing: false,
                statusEffectId: 'shocked',
                statusDurationMs: 3000,
                statusPower: 24,
                knockbackStrength: 10,
              });
            }
          }
        }
      }

      // 5. Visual sync (real 16-bit pixel sprite sheet OR 4-frame procedural fallback)
      if (slot.attackCooldownMs > prevAttackCooldownMs + 50) {
        slot.pixelAttackAnimMs = 420;
      }
      if (slot.pixelAttackAnimMs > 0) {
        slot.pixelAttackAnimMs = Math.max(0, slot.pixelAttackAnimMs - dtMs);
      }

      const drawX = Math.round(slot.x);
      const drawY = Math.round(slot.y);

      if (slot.pngOverrideKey !== null) {
        if (!slot.statusEffects.isImmobilized()) {
          slot.animElapsedMs += dtMs;
        }
        const motion = computeEnemyOverrideMotion({
          isFlying: slot.pngOverrideIsFlying,
          isImmobilized: slot.statusEffects.isImmobilized(),
          isMovingHorizontally: Math.abs(slot.vx) > 4,
          animElapsedMs: slot.animElapsedMs,
          flyPhase: slot.flyPhase,
          attackAnimMs: slot.pixelAttackAnimMs,
          flashMs: slot.flashMs,
          facing: slot.facing,
        });
        const baseY = slot.pngOverrideIsFlying ? drawY - slot.height * 0.5 : drawY;
        slot.sprite.setPosition(
          Math.round(drawX + motion.offsetX),
          Math.round(baseY + motion.offsetY)
        );
        slot.sprite.setRotation(motion.rotationRad);
        slot.sprite.setFlipX(resolveEnemyOverrideFlipX(slot.facing));
      } else if (slot.pixelFamily !== null) {
        const famSpec = PIXEL_SPRITE_FAMILIES[slot.pixelFamily];
        slot.sprite.setPosition(
          drawX,
          famSpec.isFlying ? Math.round(drawY - slot.height * 0.5) : drawY
        );
        slot.sprite.setRotation(0);
        slot.sprite.setFlipX(resolveSpriteFlipX(slot.pixelFamily, slot.facing));

        if (!slot.statusEffects.isImmobilized()) {
          let action: PixelSpriteAction = 'idle';
          if (slot.flashMs > 0) {
            action = 'hit';
          } else if (slot.pixelAttackAnimMs > 0) {
            action = 'attack1';
          } else if (Math.abs(slot.vx) > 4) {
            action = 'move';
          }
          const animKey = pixelSpriteLoader.getActionAnimKey(
            this.scene,
            slot.pixelFamily,
            action
          );
          if (animKey && animKey !== slot.pixelCurrentAnimKey) {
            slot.sprite.play(animKey, false);
            slot.pixelCurrentAnimKey = animKey;
          }
        }
      } else {
        if (!slot.statusEffects.isImmobilized()) {
          slot.animElapsedMs += dtMs;
          const isMoving = Math.abs(slot.vx) > 4 || Math.abs(slot.vy) > 8;
          const nextFrame = resolveCreatureAnimFrame4({
            elapsedMs: slot.animElapsedMs,
            isMoving,
            isAirborne: !slot.grounded,
            behavior: slot.enemy.behavior,
          });
          if (nextFrame !== slot.lastAnimFrame) {
            slot.lastAnimFrame = nextFrame;
            slot.sprite.setTexture(slot.frames4[nextFrame]);
          }
        }
        slot.sprite.setPosition(drawX, drawY);
        slot.sprite.setRotation(0);
        slot.sprite.setFlipX(slot.facing > 0);
      }

      if (slot.flashMs > 0) {
        slot.flashMs = Math.max(0, slot.flashMs - dtMs);
        if (slot.flashMs <= 0) {
          this.applySlotTint(slot);
        }
      } else {
        this.applySlotTint(slot);
      }

      const isMiniBoss = slot.enemy.rank === 'mini_boss';
      const isDungeonMiniBoss = slot.enemy.id.startsWith('miniboss_');
      const isLightningMiniBoss = isMiniBoss && !isDungeonMiniBoss && slot.enemy.elements.includes('lightning');
      const visualTop =
        slot.pngOverrideKey !== null || slot.pixelFamily !== null
          ? Math.max(slot.height, slot.pixelVisualHeight)
          : Math.max(slot.height, Math.round(slot.sprite.displayHeight));
      const showHpBar = slot.hp < slot.maxHp || slot.isElite || isMiniBoss;
      if (showHpBar) {
        const barWidth = isDungeonMiniBoss ? 36 : isMiniBoss ? 26 : slot.isElite ? 22 : 16;
        const barHeight = isDungeonMiniBoss ? 5 : isMiniBoss ? 4 : 3;
        const barX = Math.round(slot.x - barWidth / 2);
        const barY = Math.round(slot.y - visualTop - 5);
        const ratio = Math.max(0, Math.min(1, slot.hp / Math.max(1, slot.maxHp)));
        this.hpBarGraphics.fillStyle(0x090d16, 0.85);
        this.hpBarGraphics.fillRect(barX - 1, barY - 1, barWidth + 2, barHeight + 2);
        const fillColor = isDungeonMiniBoss
          ? 0xc084fc
          : isLightningMiniBoss
            ? 0xfacc15
            : isMiniBoss
              ? 0x38bdf8
              : slot.isElite
                ? 0xf59e0b
                : 0xef4444;
        this.hpBarGraphics.fillStyle(fillColor, 1);
        this.hpBarGraphics.fillRect(barX, barY, Math.max(1, Math.round(barWidth * ratio)), barHeight);
        if (slot.isElite || isMiniBoss) {
          this.hpBarGraphics.lineStyle(
            1,
            isDungeonMiniBoss
              ? 0xfde047
              : isLightningMiniBoss
                ? 0xfef08a
                : isMiniBoss
                  ? 0xbae6fd
                  : 0xfde047,
            0.95
          );
          this.hpBarGraphics.strokeRect(barX - 1, barY - 1, barWidth + 2, barHeight + 2);
        }
      }

      if (slot.isElite || isMiniBoss) {
        slot.eliteText.setPosition(drawX, Math.round(slot.y - visualTop - 8));
        slot.eliteText.setVisible(true);
      } else {
        slot.eliteText.setVisible(false);
      }

      const tags = slot.statusEffects.formatWorldTags();
      if (tags !== slot.lastStatusDisplay) {
        slot.lastStatusDisplay = tags;
        slot.statusText.setText(tags);
      }
      if (tags) {
        slot.statusText.setPosition(
          drawX,
          Math.round(slot.y - visualTop - (slot.isElite || isMiniBoss ? 16 : 10))
        );
        slot.statusText.setVisible(true);
      } else {
        slot.statusText.setVisible(false);
      }

      count += 1;
    }

    this.activeCount = count;
    this.updateFloatingTexts(clampedDt);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i].active = false;
      this.slots[i].statusEffects.clear();
      this.slots[i].sprite.destroy();
      this.slots[i].eliteText.destroy();
      this.slots[i].statusText.destroy();
    }
    this.slots.length = 0;
    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      this.floatingTexts[i].text.destroy();
    }
    this.floatingTexts.length = 0;
    this.hpBarGraphics.destroy();
    this.activeCount = 0;
  }

  private handleLethalSlot(slot: EnemySlot, onEnemyKilled: (ev: EnemyKilledEvent) => void): void {
    if (!slot.enemy) {
      this.deactivateSlot(slot);
      return;
    }
    if (
      slot.enemy.behaviorArchetype === 'splitter_burst' &&
      !slot.isSplitling &&
      slot.explodeFuseSec <= 0
    ) {
      const outcome = resolveSplitterBurstDeath({
        mode: slot.enemy.splitterMode ?? 'explode',
        activeEnemyCount: this.activeCount,
        isSplitling: slot.isSplitling,
        maxPoolCapacity: ENEMY_POOL_CAPACITY,
      });
      if (outcome.shouldDelayExplosion) {
        slot.hp = 1;
        slot.explodeFuseSec = outcome.fuseDurationSec;
        slot.explodeFuseTotalSec = outcome.fuseDurationSec;
        slot.explodeRadiusPx = outcome.explodeRadiusPx;
        slot.vx = 0;
        slot.vy = 0;
        this.spawnFloatingText(slot.x, slot.y - slot.height - 10, '💥 PATLIYOR!', '#fb923c', true);
        return;
      }
      if (outcome.spawnSplitlingsCount > 0) {
        const baseTileX = Math.floor(slot.x / TILE_SIZE);
        const baseTileY = Math.floor((slot.y - slot.height / 2) / TILE_SIZE);
        this.killSlot(slot, onEnemyKilled);
        const offsets = [-1, 1];
        for (let s = 0; s < outcome.spawnSplitlingsCount; s += 1) {
          this.spawnEnemy('fire_slime', baseTileX + (offsets[s] ?? 0), baseTileY, false, {
            isSplitling: true,
          });
        }
        return;
      }
    }
    this.killSlot(slot, onEnemyKilled);
  }

  private killSlot(slot: EnemySlot, onEnemyKilled: (ev: EnemyKilledEvent) => void): void {
    if (!slot.enemy) {
      this.deactivateSlot(slot);
      return;
    }
    const ev: EnemyKilledEvent = {
      enemy: slot.enemy,
      isElite: slot.isElite,
      ...(slot.guardianDungeonId ? { guardianDungeonId: slot.guardianDungeonId } : {}),
      ...(slot.guardianDisplayName ? { guardianDisplayName: slot.guardianDisplayName } : {}),
      worldX: slot.x,
      worldY: slot.y - slot.height / 2,
      tileX: Math.floor(slot.x / TILE_SIZE),
      tileY: Math.floor((slot.y - slot.height / 2) / TILE_SIZE),
    };
    this.deactivateSlot(slot);
    this.activeCount = Math.max(0, this.activeCount - 1);
    onEnemyKilled(ev);
  }

  /**
   * Upgrades already-spawned enemies in-place if Part 5 PNG overrides finish preloading
   * asynchronously after the initial spawn tick.
   */
  public refreshActiveTextures(): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy || slot.pngOverrideKey !== null) {
        continue;
      }
      const pngOverrideTex = enemySpriteOverrideLoader.resolvePhaserOverrideTexture(
        this.scene,
        slot.enemy.spriteKey
      );
      if (!pngOverrideTex) {
        continue;
      }
      const targetHeight = computeEnemyOverrideTargetHeight(pngOverrideTex.entry, {
        isElite: slot.isElite,
        isGuardian: slot.guardianDungeonId !== null,
        isSplitling: slot.isSplitling,
      });
      const uniformScale = computeEnemyOverrideUniformScale(
        pngOverrideTex.height,
        targetHeight
      );
      slot.pngOverrideKey = pngOverrideTex.textureKey;
      slot.pngOverrideIsFlying = pngOverrideTex.entry.isFlying;
      slot.pixelFamily = null;
      slot.pixelTintHex = null;
      slot.pixelCurrentAnimKey = '';
      slot.pixelVisualHeight = targetHeight;
      slot.sprite.anims?.stop();
      slot.sprite.setTexture(pngOverrideTex.textureKey);
      slot.sprite.setOrigin(pngOverrideTex.entry.originX, pngOverrideTex.entry.originY);
      slot.sprite.setScale(uniformScale);
      slot.sprite.setRotation(0);
      slot.sprite.setFlipX(resolveEnemyOverrideFlipX(slot.facing));
      slot.sprite.setPosition(
        Math.round(slot.x),
        Math.round(pngOverrideTex.entry.isFlying ? slot.y - slot.height * 0.5 : slot.y)
      );
      this.applySlotTint(slot);
    }
  }

  private deactivateSlot(slot: EnemySlot): void {
    slot.active = false;
    slot.enemy = null;
    slot.guardianDungeonId = null;
    slot.guardianDisplayName = null;
    slot.ambushDungeonId = null;
    slot.isSplitling = false;
    slot.explodeFuseSec = 0;
    slot.explodeFuseTotalSec = 0;
    slot.explodeRadiusPx = 0;
    slot.statusEffects.clear();
    slot.lastStatusDisplay = '';
    slot.lastReactionMs = 0;
    slot.pixelFamily = null;
    slot.pixelTintHex = null;
    slot.pixelAttackAnimMs = 0;
    slot.pixelCurrentAnimKey = '';
    slot.pngOverrideKey = null;
    slot.pngOverrideIsFlying = false;
    slot.sprite.anims?.stop();
    slot.sprite.setRotation(0);
    slot.sprite.setVisible(false);
    slot.sprite.setActive(false);
    slot.eliteText.setVisible(false);
    slot.statusText.setVisible(false);
  }

  private applySlotTint(slot: EnemySlot): void {
    if (slot.statusEffects.isFrozen()) {
      slot.sprite.setTint(0x7dd3fc);
    } else if (slot.statusEffects.isStunned()) {
      slot.sprite.setTint(0xfef08a);
    } else if (slot.statusEffects.has('shocked')) {
      slot.sprite.setTint(0xfde047);
    } else if (slot.statusEffects.has('chilled')) {
      slot.sprite.setTint(0xbae6fd);
    } else if (slot.statusEffects.has('burning')) {
      slot.sprite.setTint(0xfdba74);
    } else if (slot.statusEffects.has('poisoned')) {
      slot.sprite.setTint(0x86efac);
    } else if (slot.statusEffects.has('wet') || slot.statusEffects.has('slow')) {
      slot.sprite.setTint(0x93c5fd);
    } else if (slot.pixelTintHex !== null) {
      slot.sprite.setTint(slot.pixelTintHex);
    } else if (slot.isElite) {
      slot.sprite.setTint(0xfef3c7);
    } else {
      slot.sprite.clearTint();
    }
  }

  private moveWithTileCollision(
    slot: EnemySlot,
    world: WorldData,
    dtSec: number,
    isFlying: boolean
  ): void {
    const worldW = world.width * TILE_SIZE;
    const worldH = world.height * TILE_SIZE;
    const halfW = slot.width / 2;

    // v3.5.0: Ghostly/meteoric flying enemies (e.g., meteor_head) phase directly through solid blocks
    if (isFlying && slot.enemy?.phaseThroughBlocks) {
      slot.x = Math.max(halfW, Math.min(worldW - halfW, slot.x + slot.vx * dtSec));
      slot.y = Math.max(slot.height, Math.min(worldH - 1, slot.y + slot.vy * dtSec));
      slot.grounded = false;
      return;
    }

    // Horizontal X
    let nextX = Math.max(halfW, Math.min(worldW - halfW, slot.x + slot.vx * dtSec));
    const topTileY = Math.floor((slot.y - slot.height + COLLISION_EPS) / TILE_SIZE);
    const botTileY = Math.floor((slot.y - COLLISION_EPS) / TILE_SIZE);

    if (slot.vx > 0) {
      const col = Math.floor((nextX + halfW - COLLISION_EPS) / TILE_SIZE);
      if (this.hasSolidInColumn(world, col, topTileY, botTileY)) {
        nextX = col * TILE_SIZE - halfW;
        slot.vx = 0;
      }
    } else if (slot.vx < 0) {
      const col = Math.floor((nextX - halfW + COLLISION_EPS) / TILE_SIZE);
      if (this.hasSolidInColumn(world, col, topTileY, botTileY)) {
        nextX = (col + 1) * TILE_SIZE + halfW;
        slot.vx = 0;
      }
    }
    slot.x = Math.max(halfW, Math.min(worldW - halfW, nextX));

    // Vertical Y
    let nextY = Math.max(slot.height, Math.min(worldH - 1, slot.y + slot.vy * dtSec));
    const leftTileX = Math.floor((slot.x - halfW + COLLISION_EPS) / TILE_SIZE);
    const rightTileX = Math.floor((slot.x + halfW - COLLISION_EPS) / TILE_SIZE);
    slot.grounded = false;

    if (slot.vy >= 0) {
      const row = Math.floor((nextY - COLLISION_EPS) / TILE_SIZE);
      if (this.hasSolidInRow(world, row, leftTileX, rightTileX)) {
        nextY = row * TILE_SIZE;
        slot.vy = 0;
        if (!isFlying) {
          slot.grounded = true;
        }
      }
    } else {
      const row = Math.floor((nextY - slot.height + COLLISION_EPS) / TILE_SIZE);
      if (this.hasSolidInRow(world, row, leftTileX, rightTileX)) {
        nextY = (row + 1) * TILE_SIZE + slot.height;
        slot.vy = 0;
      }
    }
    slot.y = Math.max(slot.height, Math.min(worldH - 1, nextY));
  }

  private hasSolidInColumn(
    world: WorldData,
    tx: number,
    topTy: number,
    botTy: number
  ): boolean {
    if (tx < 0 || tx >= world.width) {
      return true;
    }
    for (let ty = topTy; ty <= botTy; ty += 1) {
      if (ty < 0 || ty >= world.height) {
        return true;
      }
      if (isBlockSolid(world.getFg(tx, ty))) {
        return true;
      }
    }
    return false;
  }

  private hasSolidInRow(
    world: WorldData,
    ty: number,
    leftTx: number,
    rightTx: number
  ): boolean {
    if (ty < 0 || ty >= world.height) {
      return true;
    }
    for (let tx = leftTx; tx <= rightTx; tx += 1) {
      if (tx < 0 || tx >= world.width) {
        return true;
      }
      if (isBlockSolid(world.getFg(tx, ty))) {
        return true;
      }
    }
    return false;
  }

  private spawnFloatingText(
    x: number,
    y: number,
    message: string,
    color: string,
    isCrit: boolean,
    isReaction: boolean = false
  ): void {
    if (this.floatingTextPool) {
      this.floatingTextPool.spawn(
        x,
        y,
        message,
        color,
        isReaction ? 'reaction' : isCrit ? 'crit' : 'damage'
      );
      return;
    }
    let chosen = this.floatingTexts[0];
    let maxAge = -1;
    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      if (!this.floatingTexts[i].active) {
        chosen = this.floatingTexts[i];
        break;
      }
      if (this.floatingTexts[i].ageSec > maxAge) {
        maxAge = this.floatingTexts[i].ageSec;
        chosen = this.floatingTexts[i];
      }
    }
    chosen.active = true;
    chosen.ageSec = 0;
    chosen.ttlSec = isReaction ? 1.45 : isCrit ? 1.1 : 0.9;
    chosen.vy = isReaction ? -20 : isCrit ? -26 : -22;
    chosen.text.setFontSize(isReaction ? '10.5px' : isCrit ? '9px' : '7.5px');
    chosen.text.setText(message);
    chosen.text.setColor(color);
    chosen.text.setAlpha(1);
    chosen.text.setPosition(Math.round(x), Math.round(y));
    chosen.text.setVisible(true);
  }

  private updateFloatingTexts(dtSec: number): void {
    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      const entry = this.floatingTexts[i];
      if (!entry.active) {
        continue;
      }
      entry.ageSec += dtSec;
      if (entry.ageSec >= entry.ttlSec) {
        entry.active = false;
        entry.text.setVisible(false);
        continue;
      }
      entry.text.y += entry.vy * dtSec;
      entry.text.setAlpha(Math.max(0, 1 - entry.ageSec / entry.ttlSec));
    }
  }

  public getActiveEnemyPositions(): readonly { readonly x: number; readonly y: number }[] {
    const out: { readonly x: number; readonly y: number }[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      out.push({
        x: slot.x + slot.width / 2,
        y: slot.y + slot.height / 2,
      });
    }
    return out;
  }

  public getActiveEnemyRects(): readonly {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[] {
    const out: {
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      out.push({
        x: slot.x,
        y: slot.y,
        width: slot.width,
        height: slot.height,
      });
    }
    return out;
  }

  public getBotTargetSnapshots(): AutoPlayBotTarget[] {
    const out: AutoPlayBotTarget[] = [];
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.enemy || slot.hp <= 0) {
        continue;
      }
      const archetype = slot.enemy.behaviorArchetype;
      out.push({
        id: `enemy_${slot.uid}`,
        name: slot.guardianDisplayName ?? slot.enemy.name,
        kind: slot.enemy.rank === 'mini_boss' ? 'miniboss' : 'enemy',
        x: slot.x + slot.width * 0.5,
        y: slot.y + slot.height * 0.5,
        width: slot.width,
        height: slot.height,
        hp: slot.hp,
        maxHp: slot.maxHp,
        facing: slot.facing,
        behaviorArchetype: archetype,
        sniperAiming: archetype === 'sniper_telegraph' && slot.sniperState.phase === 'aiming',
        shieldActive: archetype === 'front_shielded',
      });
    }
    return out;
  }
}
