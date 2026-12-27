import type Phaser from 'phaser';
import { soundEngine } from '../../audio/SoundEngine';
import type { FloatingTextPool } from './FloatingTextPool';
import { eventBus } from '../../core/EventBus';
import { getItemById } from '../../data/ItemRegistry';
import type {
  BaseElementId,
  DamageType,
  DerivedCharacterStats,
  ElementResistances,
  EnchantId,
  ItemData,
  SpellData,
  StatusEffectId,
  WeaponType,
} from '../../data/types';
import { getSetElementDamageBonus } from '../../systems/armorSetLogic';
import type { CharacterStatsSystem } from '../../systems/CharacterStatsSystem';
import { resolveAimStickDirection } from '../../systems/SmartCursor';
import {
  computeBowChargeRatio,
  computeToolMeleeAttackDamage,
  computeWeaponAttackDamage,
  createInitialShieldState,
  isTargetInMeleeHitbox,
  resolveIncomingHit,
  resolveToolMeleeProfile,
  STAFF_SPECIAL_MANA_COST,
  stepShieldBlockState,
  type IncomingHitResolution,
  type ShieldBlockState,
  type ToolMeleeProfile,
} from '../../systems/combatActionLogic';
import {
  advanceMeleeCombo,
  createInitialMeleeComboState,
  MINION_META_PROFILES,
  resolveMaxAirborneBoomerangs,
  resolveMaxMinionSlots,
  resolvePlayerMaxMinionSlots,
  selectBestAmmoArrow,
  type MeleeComboState,
} from '../../systems/combatVarietyLogic';
import { calculateDamage } from '../../systems/damageCalculator';
import {
  createEmptyEquipmentState,
  type InventorySystem,
} from '../../systems/InventorySystem';
import type { StatusEffectManager } from '../../systems/StatusEffectManager';
import { resolveTouchCanvasAction } from '../../systems/touchInputLogic';
import {
  getEffectiveEquipmentRarity,
  getSlotScaledEquipmentStats,
} from '../../systems/itemQualityLogic';
import { aggregateUpgradeAndGemBonuses } from '../../systems/upgradeGemLogic';
import { virtualInputBridge } from '../../systems/VirtualInputBridge';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { BossEntity } from './BossEntity';
import type { CombatVfxPool } from './CombatVfxPool';
import type { EnemyKilledEvent, EnemyPool } from './EnemyPool';
import type { SummonMinionRequest } from './MinionPool';
import type { ParticlePool } from './ParticlePool';
import type { PlayerController } from './PlayerController';
import type { ProjectileKind } from './projectileLogic';
import type { ProjectilePool } from './ProjectilePool';
import type { DummyStatusApplication, TrainingDummy } from './TrainingDummy';

interface SlashArcFx {
  active: boolean;
  kind:
    | 'sword_arc'
    | 'spear_thrust'
    | 'shield_bash'
    | 'parry_ring'
    | 'water_wave'
    | 'stone_spikes'
    | 'directional_wave'
    | 'rock_wall';
  x: number;
  y: number;
  angleRad: number;
  rangePx: number;
  halfArcRad: number;
  color: number;
  accentColor: number;
  ageSec: number;
  durationSec: number;
}

interface PlayerFloatingLabel {
  active: boolean;
  text: Phaser.GameObjects.Text;
  ageSec: number;
  ttlSec: number;
  vy: number;
}

const MAX_COMBAT_FX = 12;
const MAX_PLAYER_LABELS = 8;

export interface PlayerCombatStatus {
  readonly specialCooldownRemainingMs: number;
  readonly specialCooldownTotalMs: number;
  readonly isBlocking: boolean;
  readonly isParryWindow: boolean;
  readonly bowChargeRatio: number;
  readonly activeWeaponType: WeaponType | null;
  readonly activeWeaponName: string | null;
}

export interface PlayerCombatUpdateResult {
  readonly meaningfulChange: boolean;
  readonly combatTriggered: boolean;
}

export interface PlayerCombatBotInput {
  readonly aimWorldX: number;
  readonly aimWorldY: number;
  readonly firePrimary: boolean;
}

/**
 * Phaser-side weapon & spell combat controller (Phase 4.1 + 4.2).
 * Handles all 5 weapon behaviors, 4 elemental spell casts (Fireball, Water Shield, Stone Spikes, Wind Blade),
 * Phaser Graphics visual FX, Bow charge meter, Shield Block/Parry stance, and Training Dummy interactions.
 */
export class PlayerCombat {
  private readonly scene: Phaser.Scene;
  private readonly canvas: HTMLCanvasElement;
  private readonly combatGraphics: Phaser.GameObjects.Graphics;
  private readonly hudOverlayGraphics: Phaser.GameObjects.Graphics;
  private readonly activeFx: SlashArcFx[] = [];
  private readonly playerLabels: PlayerFloatingLabel[] = [];
  private floatingTextPool: FloatingTextPool | null = null;
  private balanceElementIndex = 0;

  public setFloatingTextPool(pool: FloatingTextPool | null): void {
    this.floatingTextPool = pool;
  }

  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointer = false;
  private leftHeld = false;
  private leftJustPressed = false;
  private leftJustReleased = false;
  private rightHeld = false;
  private rightJustPressed = false;
  private activeTouchPointerId: number | null = null;
  private touchCanvasHeld = false;
  private touchCanvasJustPressed = false;
  private touchCanvasJustReleased = false;

  private normalCooldownMs = 0;
  private specialCooldownMs = 0;
  private specialCooldownTotalMs = 2000;
  private bowCharging = false;
  private bowChargeMs = 0;
  private shieldState: ShieldBlockState = createInitialShieldState();
  private activeWeaponType: WeaponType | null = null;
  private activeWeaponName: string | null = null;
  private activeWeaponEnchantId: EnchantId | null = null;
  private activeWeaponUpgradeBonusDamage = 0;
  private activeWeaponGemElementalDamage = 0;
  private activeWeaponGemCritBonusRatio = 0;
  private activeWeaponGemAttackSpeedPct = 0;
  private activeMeleeInflictsBurn = false;
  private activeNightOrUndergroundDamageRatio = 0;
  private activeNightOrUndergroundCritBonus = 0;
  private activeBiomeFireDamageBonusRatio = 0;
  private activeBiomeCritBonus = 0;
  private activePlayerStats: CharacterStatsSystem | null = null;
  private activePlayerOriginX = 0;
  private activePlayerOriginY = 0;
  private readonly vampiricLastHealByTarget = new Map<string, number>();
  private particlePool: ParticlePool | null = null;
  private combatVfxPool: CombatVfxPool | null = null;
  private onHitstop: ((durationMs: number, shakeIntensity?: number) => void) | null = null;
  private onElementalStrikeAt:
    | ((worldX: number, worldY: number, radiusPx: number, damageType: DamageType) => void)
    | null = null;
  private onGrimoireCastRequested: (() => boolean) | null = null;
  private onSummonMinionRequested:
    | ((req: SummonMinionRequest) => { readonly activeCount: number; readonly maxSlots: number } | null)
    | null = null;
  private onRecallMinionsRequested: (() => number) | null = null;
  private onInventoryConsumed: (() => void) | null = null;
  private meleeComboState: MeleeComboState = createInitialMeleeComboState();
  private yoyoHeldActive = false;
  private destroyed = false;

  private readonly handlePointerDown: (event: PointerEvent) => void;
  private readonly handlePointerMove: (event: PointerEvent) => void;
  private readonly handlePointerUp: (event: PointerEvent) => void;
  private readonly handleWindowBlur: () => void;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.canvas = scene.game.canvas;

    this.combatGraphics = scene.add.graphics();
    this.combatGraphics.setDepth(27);

    this.hudOverlayGraphics = scene.add.graphics();
    this.hudOverlayGraphics.setDepth(28);

    for (let i = 0; i < MAX_COMBAT_FX; i += 1) {
      this.activeFx.push({
        active: false,
        kind: 'sword_arc',
        x: 0,
        y: 0,
        angleRad: 0,
        rangePx: 32,
        halfArcRad: 0.9,
        color: 0xffffff,
        accentColor: 0xfde047,
        ageSec: 0,
        durationSec: 0.18,
      });
    }

    for (let i = 0; i < MAX_PLAYER_LABELS; i += 1) {
      const text = scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#090d16',
        strokeThickness: 2,
      });
      text.setOrigin(0.5, 1);
      text.setResolution(3);
      text.setDepth(36);
      text.setVisible(false);
      this.playerLabels.push({
        active: false,
        text,
        ageSec: 0,
        ttlSec: 1.0,
        vy: -20,
      });
    }

    this.handlePointerDown = (event: PointerEvent) => {
      if (event.target !== this.canvas || virtualInputBridge.isTouchUiPointer(event.pointerId)) {
        return;
      }
      if (event.pointerType === 'touch') {
        this.activeTouchPointerId = event.pointerId;
        this.hasPointer = true;
        this.pointerClientX = event.clientX;
        this.pointerClientY = event.clientY;
        this.touchCanvasHeld = true;
        this.touchCanvasJustPressed = true;
        this.recordTouchWorldAim(event.clientX, event.clientY);
        return;
      }
      this.hasPointer = true;
      this.pointerClientX = event.clientX;
      this.pointerClientY = event.clientY;
      if (event.button === 0) {
        this.leftHeld = true;
        this.leftJustPressed = true;
      } else if (event.button === 2) {
        this.rightHeld = true;
        this.rightJustPressed = true;
      }
    };

    this.handlePointerMove = (event: PointerEvent) => {
      if (virtualInputBridge.isTouchUiPointer(event.pointerId)) {
        return;
      }
      if (event.pointerType === 'touch') {
        if (event.pointerId !== this.activeTouchPointerId) {
          return;
        }
        this.hasPointer = true;
        this.pointerClientX = event.clientX;
        this.pointerClientY = event.clientY;
        this.recordTouchWorldAim(event.clientX, event.clientY);
        return;
      }
      this.hasPointer = true;
      this.pointerClientX = event.clientX;
      this.pointerClientY = event.clientY;
    };

    this.handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (event.pointerId === this.activeTouchPointerId) {
          if (this.touchCanvasHeld) {
            this.touchCanvasJustReleased = true;
          }
          this.touchCanvasHeld = false;
          this.activeTouchPointerId = null;
        }
        return;
      }
      if (event.button === 0) {
        if (this.leftHeld) {
          this.leftJustReleased = true;
        }
        this.leftHeld = false;
      } else if (event.button === 2) {
        this.rightHeld = false;
      }
    };

    this.handleWindowBlur = () => {
      this.clearInput();
    };

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  public setParticlePool(pool: ParticlePool | null): void {
    this.particlePool = pool;
  }

  public setCombatVfxPool(pool: CombatVfxPool | null): void {
    this.combatVfxPool = pool;
  }

  public setHitstopCallback(
    callback: ((durationMs: number, shakeIntensity?: number) => void) | null
  ): void {
    this.onHitstop = callback;
  }

  public setElementalStrikeCallback(
    callback:
      | ((worldX: number, worldY: number, radiusPx: number, damageType: DamageType) => void)
      | null
  ): void {
    this.onElementalStrikeAt = callback;
  }

  public setGrimoireCastCallback(callback: (() => boolean) | null): void {
    this.onGrimoireCastRequested = callback;
  }

  public setMinionCallbacks(
    onSummon:
      | ((req: SummonMinionRequest) => { readonly activeCount: number; readonly maxSlots: number } | null)
      | null,
    onRecall: (() => number) | null
  ): void {
    this.onSummonMinionRequested = onSummon;
    this.onRecallMinionsRequested = onRecall;
  }

  public setInventoryConsumedCallback(callback: (() => void) | null): void {
    this.onInventoryConsumed = callback;
  }

  public isHoldingYoyo(): boolean {
    return this.yoyoHeldActive;
  }

  public getMeleeComboStep(): 0 | 1 | 2 | 3 {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.meleeComboState.lastSwingAtMs > 750) {
      return 0;
    }
    return this.meleeComboState.step;
  }

  public getAimWorldPoint(
    player: PlayerController
  ): { readonly x: number; readonly y: number } | null {
    const body = player.getBody();
    const originX = body.x + body.width / 2;
    const originY = body.y + body.height * 0.45;

    if (virtualInputBridge.isAimStickActive() && this.activeTouchPointerId === null) {
      const aimDir = resolveAimStickDirection(
        {
          aimX: virtualInputBridge.aimStickDirX,
          aimY: virtualInputBridge.aimStickDirY,
          angleRad: virtualInputBridge.aimStickAngleRad,
          magnitude: virtualInputBridge.aimStickMagnitude,
          inDeadzone: virtualInputBridge.aimStickInDeadzone,
        },
        body.facing
      );
      return {
        x: originX + aimDir.dirX * 160,
        y: originY + aimDir.dirY * 160,
      };
    }

    if (virtualInputBridge.activeInputMode === 'touch' && this.activeTouchPointerId === null) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const recentAim = virtualInputBridge.getRecentWorldAim(nowMs, 4000);
      if (recentAim) {
        return recentAim;
      }
      const dir = body.facing === 'left' ? -1 : 1;
      return { x: originX + dir * 160, y: originY - 120 };
    }

    if (this.hasPointer) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const gameX = ((this.pointerClientX - rect.left) / rect.width) * this.scene.scale.width;
        const gameY = ((this.pointerClientY - rect.top) / rect.height) * this.scene.scale.height;
        const worldPt = this.scene.cameras.main.getWorldPoint(gameX, gameY);
        return { x: worldPt.x, y: worldPt.y };
      }
    }

    const dir = body.facing === 'left' ? -1 : 1;
    return { x: originX + dir * 160, y: originY - 120 };
  }

  public clearInput(): void {
    this.leftHeld = false;
    this.leftJustPressed = false;
    this.leftJustReleased = false;
    this.rightHeld = false;
    this.rightJustPressed = false;
    this.activeTouchPointerId = null;
    this.touchCanvasHeld = false;
    this.touchCanvasJustPressed = false;
    this.touchCanvasJustReleased = false;
    this.bowCharging = false;
    this.bowChargeMs = 0;
    this.yoyoHeldActive = false;
    this.shieldState = createInitialShieldState();
    this.hudOverlayGraphics.clear();
  }

  public isBlocking(): boolean {
    return this.shieldState.isBlocking;
  }

  public getShieldState(): ShieldBlockState {
    return this.shieldState;
  }

  public getStatus(): PlayerCombatStatus {
    return {
      specialCooldownRemainingMs: Math.round(this.specialCooldownMs),
      specialCooldownTotalMs: Math.round(this.specialCooldownTotalMs),
      isBlocking: this.shieldState.isBlocking,
      isParryWindow: this.shieldState.isParryWindow,
      bowChargeRatio: this.bowCharging ? computeBowChargeRatio(this.bowChargeMs) : 0,
      activeWeaponType: this.activeWeaponType,
      activeWeaponName: this.activeWeaponName,
    };
  }

  public showPlayerFloatingText(
    player: PlayerController,
    message: string,
    color: string
  ): void {
    const body = player.getBody();
    this.spawnPlayerLabel(body.x + body.width / 2, body.y - 6, message, color);
  }

  /**
   * Processes weapon input, animations, projectiles, bow charge, and shield stance inside GameScene.update.
   */
  public update(
    dtSec: number,
    canControlWorld: boolean,
    player: PlayerController | null,
    inventory: InventorySystem | null,
    stats: CharacterStatsSystem | null,
    projectiles: ProjectilePool | null,
    dummy: TrainingDummy | null,
    isPlayerStunned: boolean = false,
    enemies: EnemyPool | null = null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    botCombatInput: PlayerCombatBotInput | null = null
  ): PlayerCombatUpdateResult {
    if (this.destroyed) {
      return { meaningfulChange: false, combatTriggered: false };
    }

    const dtMs = dtSec * 1000;
    this.normalCooldownMs = Math.max(0, this.normalCooldownMs - dtMs);
    this.specialCooldownMs = Math.max(0, this.specialCooldownMs - dtMs);

    const prevWeaponType = this.activeWeaponType;
    const prevBlocking = this.shieldState.isBlocking;
    const prevParry = this.shieldState.isParryWindow;

    const selectedSlot = inventory?.getSelectedSlot() ?? null;
    const weaponDef = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const weaponType = weaponDef?.weaponType ?? null;
    const toolMeleeProfile = !weaponType ? resolveToolMeleeProfile(weaponDef) : null;
    this.activeWeaponType = weaponType;
    this.activeWeaponName = weaponType && weaponDef ? weaponDef.name : null;
    this.activeWeaponEnchantId = weaponType ? (selectedSlot?.enchantId ?? null) : null;
    if (weaponType && selectedSlot && weaponDef) {
      const weaponMods = aggregateUpgradeAndGemBonuses(
        createEmptyEquipmentState(),
        selectedSlot
      );
      const scaledWeaponStats = getSlotScaledEquipmentStats(selectedSlot, weaponDef);
      const qualityBonusDamage = Math.max(
        0,
        scaledWeaponStats.baseDamage - (weaponDef.baseDamage ?? 0)
      );
      this.activeWeaponUpgradeBonusDamage = weaponMods.weaponDamageBonus + qualityBonusDamage;
      this.activeWeaponGemElementalDamage = weaponMods.weaponElementalDamage;
      this.activeWeaponGemCritBonusRatio = weaponMods.weaponCritChancePct / 100;
      this.activeWeaponGemAttackSpeedPct = weaponMods.weaponAttackSpeedPct;
    } else {
      this.activeWeaponUpgradeBonusDamage = 0;
      this.activeWeaponGemElementalDamage = 0;
      this.activeWeaponGemCritBonusRatio = 0;
      this.activeWeaponGemAttackSpeedPct = 0;
    }
    this.activePlayerStats = stats;

    if (weaponDef?.specialCooldownMs) {
      this.specialCooldownTotalMs = weaponDef.specialCooldownMs;
    }

    const prevNormalCooldownMs = this.normalCooldownMs;
    let meaningfulChange = prevWeaponType !== this.activeWeaponType;
    let combatTriggered = false;

    if (
      !canControlWorld ||
      isPlayerStunned ||
      !player ||
      !stats ||
      !weaponDef ||
      (!weaponType && !toolMeleeProfile)
    ) {
      if (this.bowCharging) {
        this.bowCharging = false;
        this.bowChargeMs = 0;
        meaningfulChange = true;
      }
      if (this.shieldState.isBlocking) {
        this.shieldState = createInitialShieldState();
        meaningfulChange = true;
      }
      this.yoyoHeldActive = false;
      this.leftJustPressed = false;
      this.leftJustReleased = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.touchCanvasJustReleased = false;
      this.hudOverlayGraphics.clear();
      this.updateCombatGraphics(dtSec);
      this.updatePlayerLabels(dtSec);
      return { meaningfulChange, combatTriggered };
    }

    if (weaponType !== 'bow' && this.bowCharging) {
      this.bowCharging = false;
      this.bowChargeMs = 0;
      meaningfulChange = true;
    }
    if (weaponType !== 'yoyo') {
      this.yoyoHeldActive = false;
    }

    const touchCanvasRoute = resolveTouchCanvasAction(
      virtualInputBridge.touchActionMode,
      weaponDef
    );
    const manualPrimaryHeld =
      this.leftHeld ||
      virtualInputBridge.primaryHeld ||
      (touchCanvasRoute === 'primary' && this.touchCanvasHeld);
    const manualPrimaryJustPressed =
      this.leftJustPressed ||
      virtualInputBridge.primaryJustPressed ||
      (touchCanvasRoute === 'primary' && this.touchCanvasJustPressed);
    const manualPrimaryJustReleased =
      this.leftJustReleased ||
      virtualInputBridge.primaryJustReleased ||
      (touchCanvasRoute === 'primary' && this.touchCanvasJustReleased);
    const secondaryHeld =
      this.rightHeld ||
      virtualInputBridge.secondaryHeld ||
      (touchCanvasRoute === 'secondary' && this.touchCanvasHeld);
    const secondaryJustPressed =
      this.rightJustPressed ||
      virtualInputBridge.secondaryJustPressed ||
      (touchCanvasRoute === 'secondary' && this.touchCanvasJustPressed);

    const botActive =
      botCombatInput !== null &&
      !manualPrimaryHeld &&
      !manualPrimaryJustPressed &&
      !secondaryHeld &&
      !secondaryJustPressed;

    let primaryHeld = manualPrimaryHeld;
    let primaryJustPressed = manualPrimaryJustPressed;
    let primaryJustReleased = manualPrimaryJustReleased;

    if (botActive && botCombatInput.firePrimary) {
      if (weaponType === 'bow') {
        if (this.bowCharging && this.bowChargeMs >= 260) {
          primaryHeld = false;
          primaryJustReleased = true;
        } else {
          primaryHeld = true;
          primaryJustPressed = !this.bowCharging;
        }
      } else if (this.normalCooldownMs <= 0) {
        primaryHeld = true;
        primaryJustPressed = true;
      }
    }

    // v4.7.2: Terraria Mobile 360° Aim Stick continuous weapon attack & projectile firing
    const aimStickCombatAutoFire =
      !botActive &&
      virtualInputBridge.isAimStickActive('primary') &&
      weaponType !== null;
    if (aimStickCombatAutoFire) {
      if (weaponType === 'bow') {
        if (this.bowCharging && this.bowChargeMs >= 260) {
          primaryHeld = false;
          primaryJustReleased = true;
        } else {
          primaryHeld = true;
          primaryJustPressed = !this.bowCharging;
        }
      } else if (weaponType === 'yoyo') {
        primaryHeld = true;
      } else if (this.normalCooldownMs <= 0) {
        primaryHeld = true;
        primaryJustPressed = true;
      }
    }

    const body = player.getBody();
    const originX = body.x + body.width / 2;
    const originY = body.y + body.height * 0.45;
    this.activePlayerOriginX = originX;
    this.activePlayerOriginY = originY;
    const aimAngle = botActive
      ? Math.atan2(botCombatInput.aimWorldY - originY, botCombatInput.aimWorldX - originX)
      : this.resolveAimAngle(originX, originY, body.facing);

    // Shield Block / Parry stance (Right-Click / Virtual Secondary hold)
    const holdingShieldBlock = weaponType === 'shield' && secondaryHeld;
    this.shieldState = stepShieldBlockState(this.shieldState, holdingShieldBlock, dtMs);
    if (
      prevBlocking !== this.shieldState.isBlocking ||
      prevParry !== this.shieldState.isParryWindow
    ) {
      meaningfulChange = true;
    }

    // v2.1.0 Pickaxe & Axe Basic Melee Swing (Left-Click / Mobile Saldır-Kaz ONLY, NEVER right-click special)
    if (!weaponType && toolMeleeProfile) {
      if ((primaryJustPressed || primaryHeld) && this.normalCooldownMs <= 0) {
        const hitTarget = this.performToolMeleeAttack(
          originX,
          originY,
          aimAngle,
          toolMeleeProfile,
          primaryJustPressed,
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        if (hitTarget || primaryJustPressed) {
          meaningfulChange = true;
          combatTriggered = true;
        }
      }
      this.leftJustPressed = false;
      this.leftJustReleased = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.touchCanvasJustReleased = false;
      this.hudOverlayGraphics.clear();
      this.updateCombatGraphics(dtSec);
      this.updatePlayerLabels(dtSec);
      return { meaningfulChange, combatTriggered };
    }

    // Handle active weapon attacks
    if (weaponType === 'bow') {
      if (primaryHeld && this.normalCooldownMs <= 0) {
        player.setFacing(Math.cos(aimAngle) < 0 ? 'left' : 'right');
        if (!this.bowCharging) {
          this.bowCharging = true;
          this.bowChargeMs = 0;
          meaningfulChange = true;
        } else {
          this.bowChargeMs += dtMs;
        }
      } else if (
        primaryJustReleased &&
        (this.bowCharging || (primaryJustPressed && this.normalCooldownMs <= 0))
      ) {
        const chargeRatio = this.bowCharging ? computeBowChargeRatio(this.bowChargeMs) : 0;
        this.bowCharging = false;
        this.bowChargeMs = 0;
        player.setFacing(Math.cos(aimAngle) < 0 ? 'left' : 'right');
        this.fireBowNormal(
          originX,
          originY,
          aimAngle,
          weaponDef,
          stats,
          projectiles,
          chargeRatio,
          inventory
        );
        player.triggerWeaponSwing(145, 'bow_release');
        meaningfulChange = true;
        combatTriggered = true;
      }

      if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        this.bowCharging = false;
        this.bowChargeMs = 0;
        player.setFacing(Math.cos(aimAngle) < 0 ? 'left' : 'right');
        this.fireBowSpecial(originX, originY, aimAngle, weaponDef, stats, projectiles, inventory);
        player.triggerWeaponSwing(175, 'bow_release');
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'sword') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        this.performSwordAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        this.performSwordAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'spear') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        player.triggerWeaponSwing(180, 'thrust');
        this.performSpearAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        player.triggerWeaponSwing(220, 'thrust');
        this.performSpearAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'staff') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        player.triggerWeaponSwing(150, 'slash');
        this.fireStaffNormal(originX, originY, aimAngle, weaponDef, stats, projectiles);
        meaningfulChange = true;
        combatTriggered = true;
      } else if (
        weaponDef.magicRole !== 'catalyst' &&
        secondaryJustPressed &&
        this.specialCooldownMs <= 0
      ) {
        const fired = this.fireStaffSpecial(originX, originY, aimAngle, weaponDef, stats, projectiles);
        if (fired) {
          player.triggerWeaponSwing(210, 'slash');
          meaningfulChange = true;
          combatTriggered = true;
        }
      }
    } else if (weaponType === 'shield') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        player.triggerWeaponSwing(180, 'bash');
        this.performShieldBash(
          originX,
          originY,
          aimAngle,
          weaponDef,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'dagger') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        this.performDaggerAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        this.performDaggerAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'greatsword') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        this.performGreatswordAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        this.performGreatswordAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'warhammer') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        this.performWarhammerAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        this.performWarhammerAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss,
          projectiles
        );
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'crossbow') {
      if (primaryJustPressed && this.normalCooldownMs <= 0) {
        player.triggerWeaponSwing(140, 'thrust');
        this.fireCrossbowNormal(originX, originY, aimAngle, weaponDef, stats, projectiles);
        meaningfulChange = true;
        combatTriggered = true;
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        player.triggerWeaponSwing(180, 'thrust');
        this.fireCrossbowSpecial(originX, originY, aimAngle, weaponDef, stats, projectiles);
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'spellbook') {
      if (weaponDef.magicRole === 'grimoire' && this.onGrimoireCastRequested) {
        if (primaryJustPressed) {
          const castOk = this.onGrimoireCastRequested();
          if (castOk) {
            player.triggerWeaponSwing(165, 'slash');
            meaningfulChange = true;
            combatTriggered = true;
          }
        }
      } else if (primaryJustPressed && this.normalCooldownMs <= 0) {
        const castOk = this.performSpellbookAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'normal',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        if (castOk) {
          meaningfulChange = true;
          combatTriggered = true;
        }
      } else if (secondaryJustPressed && this.specialCooldownMs <= 0) {
        const castOk = this.performSpellbookAttack(
          originX,
          originY,
          aimAngle,
          weaponDef,
          'special',
          player,
          stats,
          dummy,
          enemies,
          onEnemyKilled,
          boss
        );
        if (castOk) {
          meaningfulChange = true;
          combatTriggered = true;
        }
      }
    } else if (weaponType === 'boomerang') {
      if ((primaryJustPressed || primaryHeld) && this.normalCooldownMs <= 0 && projectiles) {
        const effectiveRarity = getEffectiveEquipmentRarity(selectedSlot, weaponDef);
        const maxAirborne = resolveMaxAirborneBoomerangs(effectiveRarity);
        if (projectiles.countActiveBoomerangs(weaponDef.id) < maxAirborne) {
          this.fireBoomerang(originX, originY, aimAngle, weaponDef, stats, projectiles);
          player.triggerWeaponSwing(165, 'slash');
          meaningfulChange = true;
          combatTriggered = true;
        }
      }
    } else if (weaponType === 'yoyo') {
      this.yoyoHeldActive = primaryHeld;
      if (
        (primaryJustPressed || primaryHeld) &&
        this.normalCooldownMs <= 0 &&
        projectiles &&
        !projectiles.hasActiveYoyo()
      ) {
        this.fireYoyo(originX, originY, aimAngle, weaponDef, stats, projectiles);
        player.triggerWeaponSwing(150, 'thrust');
        meaningfulChange = true;
        combatTriggered = true;
      }
    } else if (weaponType === 'summon') {
      if (primaryJustPressed && this.normalCooldownMs <= 0 && weaponDef.summonSpec) {
        const spec = weaponDef.summonSpec;
        const profile = MINION_META_PROFILES[spec.minionType];
        if (stats.getMana() < spec.manaCost) {
          this.spawnPlayerLabel(originX, body.y - 6, 'Yetersiz Mana!', '#38bdf8');
          this.normalCooldownMs = 260;
        } else {
          const derived = stats.getDerivedStats();
          const dmg = computeWeaponAttackDamage({ weapon: weaponDef, attackType: 'normal', derived });
          const effectiveRarity = getEffectiveEquipmentRarity(selectedSlot, weaponDef);
          const invSnapForSummon = inventory?.getFullSnapshot(null);
          const baseMaxSlots = invSnapForSummon
            ? resolvePlayerMaxMinionSlots(
                effectiveRarity,
                invSnapForSummon.hotbar,
                invSnapForSummon.main,
                getItemById
              )
            : resolveMaxMinionSlots(effectiveRarity);
          const maxSlots = Math.min(
            4,
            baseMaxSlots +
              (derived.setBonusMaxMinionSlots ?? 0) +
              (derived.accessoryBonusMaxMinionSlots ?? 0)
          );
          const scaledDamage = this.applyWeaponEnchantDamage(dmg.damage);
          const result = this.onSummonMinionRequested?.({
            minionType: spec.minionType,
            minionName: spec.minionName,
            damage: scaledDamage,
            damageType: spec.element ?? profile.element,
            moveSpeed: profile.speedPxPerSec,
            attackCooldownSec: spec.attackCooldownMs / 1000,
            attackRangePx: profile.attackRangePx,
            maxSlots,
            spawnX: originX + Math.cos(aimAngle) * 18,
            spawnY: originY - 6,
          });
          if (result) {
            stats.spendMana(spec.manaCost);
            this.normalCooldownMs = weaponDef.attackCooldownMs ?? 380;
            player.triggerWeaponSwing(170, 'slash');
            soundEngine.playSfx('minion_summon');
            this.spawnPlayerLabel(
              originX,
              body.y - 8,
              `🐾 ${spec.minionName} (${result.activeCount}/${result.maxSlots})`,
              '#a78bfa'
            );
            meaningfulChange = true;
            combatTriggered = true;
          }
        }
      } else if (secondaryJustPressed) {
        const recalled = this.onRecallMinionsRequested?.() ?? 0;
        if (recalled > 0) {
          this.spawnPlayerLabel(originX, body.y - 8, `🐾 ${recalled} Minyon Geri Çağrıldı`, '#94a3b8');
          meaningfulChange = true;
        }
      }
    }

    if (
      combatTriggered &&
      prevNormalCooldownMs <= 0 &&
      this.normalCooldownMs > 0
    ) {
      if (this.activeWeaponEnchantId === 'gale_strike') {
        this.normalCooldownMs = Math.max(80, Math.round(this.normalCooldownMs * 0.84));
      }
      if (this.activeWeaponGemAttackSpeedPct > 0) {
        this.normalCooldownMs = Math.max(
          80,
          Math.round(this.normalCooldownMs / (1 + this.activeWeaponGemAttackSpeedPct / 100))
        );
      }
    }

    this.leftJustPressed = false;
    this.leftJustReleased = false;
    this.rightJustPressed = false;
    this.touchCanvasJustPressed = false;
    this.touchCanvasJustReleased = false;

    this.drawPlayerCombatOverlays(
      originX,
      originY,
      aimAngle,
      aimStickCombatAutoFire
    );
    this.updateCombatGraphics(dtSec);
    this.updatePlayerLabels(dtSec);

    return { meaningfulChange, combatTriggered };
  }

  public tryTriggerVampiricHeal(targetKey: string, healHp = 3): void {
    if (!this.activePlayerStats || healHp <= 0) {
      return;
    }
    const now = Date.now();
    const last = this.vampiricLastHealByTarget.get(targetKey) ?? 0;
    if (now - last < 900) {
      return;
    }
    this.vampiricLastHealByTarget.set(targetKey, now);
    const healed = this.activePlayerStats.heal(healHp);
    if (healed > 0) {
      this.spawnPlayerLabel(
        this.activePlayerOriginX,
        this.activePlayerOriginY - 14,
        `+${healed} Can`,
        '#4ade80'
      );
    }
  }

  public setSignatureCombatContext(ctx: {
    readonly meleeInflictsBurn: boolean;
    readonly nightOrUndergroundDamageRatio: number;
    readonly nightOrUndergroundCritBonus: number;
    readonly biomeFireDamageBonusRatio?: number;
    readonly biomeCritBonus?: number;
  }): void {
    this.activeMeleeInflictsBurn = ctx.meleeInflictsBurn;
    this.activeNightOrUndergroundDamageRatio = Math.max(0, ctx.nightOrUndergroundDamageRatio);
    this.activeNightOrUndergroundCritBonus = Math.max(0, ctx.nightOrUndergroundCritBonus);
    this.activeBiomeFireDamageBonusRatio = Math.max(0, ctx.biomeFireDamageBonusRatio ?? 0);
    this.activeBiomeCritBonus = Math.max(0, ctx.biomeCritBonus ?? 0);
  }

  private getCombatDerivedStats(stats: CharacterStatsSystem): DerivedCharacterStats {
    const base = stats.getDerivedStats();
    const extraCrit = this.activeNightOrUndergroundCritBonus + this.activeBiomeCritBonus;
    if (extraCrit <= 0 && this.activeBiomeFireDamageBonusRatio <= 0) {
      return base;
    }
    return {
      ...base,
      critChance: Math.min(0.95, base.critChance + extraCrit),
      setElementDamageBonus:
        this.activeBiomeFireDamageBonusRatio > 0
          ? {
              ...base.setElementDamageBonus,
              fire: (base.setElementDamageBonus.fire ?? 0) + this.activeBiomeFireDamageBonusRatio,
            }
          : base.setElementDamageBonus,
    };
  }

  private getEffectiveWeaponCritChance(baseCritChance: number): number {
    return Math.min(
      0.95,
      baseCritChance +
        this.activeWeaponGemCritBonusRatio +
        this.activeNightOrUndergroundCritBonus +
        this.activeBiomeCritBonus
    );
  }

  private applyWeaponEnchantDamage(rawDamage: number, damageType?: DamageType): number {
    const withForgeAndGems =
      rawDamage + this.activeWeaponUpgradeBonusDamage + this.activeWeaponGemElementalDamage;
    const enchantMult = this.activeWeaponEnchantId === 'blazing_edge' ? 1.15 : 1;
    const envMult =
      1 +
      this.activeNightOrUndergroundDamageRatio +
      (damageType === 'fire' ? this.activeBiomeFireDamageBonusRatio : 0);
    return Math.max(1, Math.round(withForgeAndGems * enchantMult * envMult));
  }

  private applyWeaponEnchantStatuses(
    baseStatuses: readonly DummyStatusApplication[]
  ): readonly DummyStatusApplication[] {
    let result: DummyStatusApplication[] = [...baseStatuses];
    if (this.activeWeaponEnchantId === 'blazing_edge') {
      result = [...result, { id: 'burning', durationMs: 4000, power: 5 }];
    } else if (this.activeWeaponEnchantId === 'tidal_grip') {
      result = [
        ...result,
        { id: 'wet', durationMs: 4500, power: 18 },
        { id: 'slow', durationMs: 3000, power: 30 },
      ];
    }
    if (this.activeMeleeInflictsBurn && !result.some((s) => s.id === 'burning')) {
      result = [...result, { id: 'burning', durationMs: 3500, power: 4 }];
    }
    return result;
  }

  private getWeaponEnchantProjectileFields(baseDamage: number): {
    readonly damage: number;
    readonly statusEffectId: StatusEffectId | null;
    readonly statusDurationMs: number;
    readonly statusPower: number;
    readonly secondaryStatusEffectId: StatusEffectId | null;
    readonly secondaryStatusDurationMs: number;
    readonly secondaryStatusPower: number;
    readonly vampiricHealHp: number;
  } {
    const damage = this.applyWeaponEnchantDamage(baseDamage);
    if (this.activeWeaponEnchantId === 'blazing_edge') {
      return {
        damage,
        statusEffectId: 'burning',
        statusDurationMs: 4000,
        statusPower: 5,
        secondaryStatusEffectId: null,
        secondaryStatusDurationMs: 0,
        secondaryStatusPower: 0,
        vampiricHealHp: 0,
      };
    }
    if (this.activeWeaponEnchantId === 'tidal_grip') {
      return {
        damage,
        statusEffectId: 'wet',
        statusDurationMs: 4500,
        statusPower: 18,
        secondaryStatusEffectId: 'slow',
        secondaryStatusDurationMs: 3000,
        secondaryStatusPower: 30,
        vampiricHealHp: 0,
      };
    }
    return {
      damage,
      statusEffectId: null,
      statusDurationMs: 0,
      statusPower: 0,
      secondaryStatusEffectId: null,
      secondaryStatusDurationMs: 0,
      secondaryStatusPower: 0,
      vampiricHealHp: this.activeWeaponEnchantId === 'vampiric' ? 3 : 0,
    };
  }

  /**
   * Executes one of the 4 Phase 4.2 elemental spells (Fireball, Water Shield, Stone Spikes, Wind Blade).
   * Mana spending and cooldown tracking are already validated by SpellSystem + CharacterStatsSystem.
   */
  public executeSpellCast(
    spell: SpellData,
    player: PlayerController,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null,
    dummy: TrainingDummy | null,
    playerStatuses: StatusEffectManager,
    enemies: EnemyPool | null = null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    fireDamageMultiplier: number = 1,
    options?: {
      readonly spellDamageMultiplier?: number;
      readonly isGrimoireCast?: boolean;
      readonly isCatalystBoosted?: boolean;
    }
  ): void {
    const body = player.getBody();
    const originX = body.x + body.width / 2;
    const originY = body.y + body.height * 0.45;
    const derived = stats.getDerivedStats();

    // Aim toward cursor; if cursor hasn't moved and dummy is nearby, aim naturally toward dummy
    let aimAngle = this.resolveAimAngle(originX, originY, body.facing);
    if (!this.hasPointer && dummy && dummy.isActive()) {
      const dummyPos = dummy.getPosition();
      const dx = dummyPos.x - originX;
      const dy = dummyPos.y - originY;
      if (Math.hypot(dx, dy) <= 14 * TILE_SIZE) {
        aimAngle = Math.atan2(dy, dx);
      }
    }

    // Roll spell base damage + magic scaling + crit (elemental resistance applied by target's DamageCalculator)
    const rawPreMitigation = calculateDamage({
      baseDamage: spell.baseDamage,
      statBonus: derived.magicDamageBonus * 0.7,
      extraBonus: derived.equipmentElementalDamage,
      damageType: spell.element,
      critChance: Math.min(0.95, derived.critChance + this.activeNightOrUndergroundCritBonus),
    });
    const setAllBonus =
      (derived.setAllDamageBonusRatio ?? 0) +
      (derived.equipmentAllDamageBonusRatio ?? 0) +
      (derived.mealAllDamageBonusRatio ?? 0) +
      this.activeNightOrUndergroundDamageRatio;
    const setMagicBonus =
      (derived.setMagicDamageBonusRatio ?? 0) +
      (derived.mealMagicDamageBonusRatio ?? 0) +
      (derived.accessoryMagicDamageBonusRatio ?? 0);
    const setElemBonus = getSetElementDamageBonus(derived.setElementDamageBonus, spell.element);
    const spellScale =
      Math.max(0.25, options?.spellDamageMultiplier ?? 1) *
      (1 + setAllBonus + setMagicBonus + setElemBonus);
    const preMitigation =
      spellScale !== 1
        ? {
            ...rawPreMitigation,
            finalDamage: Math.max(1, Math.round(rawPreMitigation.finalDamage * spellScale)),
          }
        : rawPreMitigation;

    const leanDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;
    player.triggerAttackLean(leanDir, 0.16);
    soundEngine.playSfx(options?.isGrimoireCast ? 'grimoire_cast' : 'spell_cast');
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 12,
      originY + Math.sin(aimAngle) * 12,
      spell.element,
      options?.isGrimoireCast ? 11 : 8
    );

    if (options?.isGrimoireCast) {
      const runeColorByElement: Record<string, { readonly primary: number; readonly accent: number }> = {
        fire: { primary: 0xf97316, accent: 0xfef08a },
        water: { primary: 0x38bdf8, accent: 0xe0f2fe },
        earth: { primary: 0x84cc16, accent: 0xfef08a },
        air: { primary: 0x2dd4bf, accent: 0xf0fdfa },
        frost: { primary: 0x7dd3fc, accent: 0xffffff },
        lightning: { primary: 0xfacc15, accent: 0xfef9c3 },
      };
      const palette = runeColorByElement[spell.element] ?? { primary: 0xc084fc, accent: 0xf5d0fe };
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: 2.1 * TILE_SIZE,
        halfArcRad: Math.PI,
        color: palette.primary,
        accentColor: palette.accent,
        durationSec: 0.24,
      });
    } else if (options?.isCatalystBoosted) {
      player.triggerWeaponSwing(135, 'thrust');
      this.particlePool?.emitCombatSparks(
        originX + Math.cos(aimAngle) * 18,
        originY + Math.sin(aimAngle) * 18,
        spell.element,
        6
      );
    }

    // Notify DungeonSystem for nearby Element Rune Seals on direct spell casts
    this.onElementalStrikeAt?.(
      originX + Math.cos(aimAngle) * 32,
      originY + Math.sin(aimAngle) * 32,
      5.5 * TILE_SIZE,
      spell.element
    );

    if (spell.id === 'fireball') {
      const boostedFireDamage = Math.max(
        1,
        Math.round(preMitigation.finalDamage * Math.max(1, fireDamageMultiplier))
      );
      player.triggerFlash(0xfb923c, 120);
      this.spawnPlayerLabel(originX, body.y - 6, 'Ateş Topu!', '#fb923c');
      if (projectiles) {
        const speed = 290;
        projectiles.spawn({
          kind: 'fireball',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: boostedFireDamage,
          damageType: 'fire',
          isCrit: preMitigation.isCrit,
          label: 'Ateş Topu',
          aoeRadiusPx: 2.2 * TILE_SIZE,
          statusEffectId: 'burning',
          statusDurationMs: 4000,
          statusPower: 4,
        });
      }
      return;
    }

    if (spell.id === 'water_shield') {
      playerStatuses.apply({
        id: 'shielded',
        durationMs: 5000,
        power: 35,
        sourceId: 'water_shield',
      });
      player.triggerFlash(0x38bdf8, 160);
      this.spawnPlayerLabel(originX, body.y - 6, 'Su Kalkanı! (-%35)', '#38bdf8');

      const waveRadiusPx = 5.5 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: waveRadiusPx,
        halfArcRad: Math.PI,
        color: 0x38bdf8,
        accentColor: 0xbae6fd,
        durationSec: 0.34,
      });

      if (dummy && dummy.isActive()) {
        const targetPos = dummy.getPosition();
        const dist = Math.hypot(targetPos.x - originX, targetPos.y - originY);
        if (dist <= waveRadiusPx + 14) {
          dummy.receiveAttack({
            rawDamage: preMitigation.finalDamage,
            damageType: 'water',
            isCrit: preMitigation.isCrit,
            label: 'Su Kalkanı',
            statuses: [
              { id: 'wet', durationMs: 4000, power: 15 },
              { id: 'slow', durationMs: 3500, power: 35 },
            ],
            knockbackDirX: targetPos.x < originX ? -1 : 1,
            knockbackStrength: 6,
          });
        }
      }
      if (enemies && onEnemyKilled) {
        enemies.applyAreaBurst(
          originX,
          originY,
          waveRadiusPx,
          {
            rawDamage: preMitigation.finalDamage,
            damageType: 'water',
            isCrit: preMitigation.isCrit,
            label: 'Su Kalkanı',
            statuses: [
              { id: 'wet', durationMs: 4000, power: 15 },
              { id: 'slow', durationMs: 3500, power: 35 },
            ],
            knockbackStrength: 6,
          },
          onEnemyKilled
        );
      }
      if (boss && boss.isActive()) {
        boss.applyAreaBurst({
          centerX: originX,
          centerY: originY,
          radiusPx: waveRadiusPx,
          rawDamage: preMitigation.finalDamage,
          damageType: 'water',
          critChance: 0,
          statusEffectId: 'slow',
          statusDurationMs: 3000,
          statusPower: 30,
        });
      }
      return;
    }

    if (spell.id === 'stone_spikes') {
      player.triggerFlash(0xf59e0b, 140);
      this.spawnPlayerLabel(originX, body.y - 6, 'Taş Dikenler!', '#f59e0b');

      const burstCenter = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      const burstRadiusPx = 2.6 * TILE_SIZE;
      this.spawnFx({
        kind: 'stone_spikes',
        x: burstCenter.x,
        y: burstCenter.y,
        angleRad: 0,
        rangePx: burstRadiusPx,
        halfArcRad: Math.PI,
        color: 0xd97706,
        accentColor: 0xfde68a,
        durationSec: 0.42,
      });

      if (dummy && dummy.isActive()) {
        const targetPos = dummy.getPosition();
        const dist = Math.hypot(targetPos.x - burstCenter.x, targetPos.y - burstCenter.y);
        if (dist <= burstRadiusPx + 14) {
          dummy.receiveAttack({
            rawDamage: preMitigation.finalDamage,
            damageType: 'earth',
            isCrit: preMitigation.isCrit,
            label: 'Taş Dikenler',
            statuses: [
              { id: 'stunned', durationMs: 1500, power: 1 },
              { id: 'knockback', durationMs: 450, power: 12 },
            ],
            knockbackDirX: targetPos.x < originX ? -1 : 1,
            knockbackStrength: 12,
          });
        }
      }
      if (enemies && onEnemyKilled) {
        enemies.applyAreaBurst(
          burstCenter.x,
          burstCenter.y,
          burstRadiusPx,
          {
            rawDamage: preMitigation.finalDamage,
            damageType: 'earth',
            isCrit: preMitigation.isCrit,
            label: 'Taş Dikenler',
            statuses: [
              { id: 'stunned', durationMs: 1500, power: 1 },
              { id: 'knockback', durationMs: 450, power: 12 },
            ],
            knockbackStrength: 12,
          },
          onEnemyKilled
        );
      }
      if (boss && boss.isActive()) {
        boss.applyAreaBurst({
          centerX: burstCenter.x,
          centerY: burstCenter.y,
          radiusPx: burstRadiusPx,
          rawDamage: preMitigation.finalDamage,
          damageType: 'earth',
          critChance: 0,
          statusEffectId: 'stunned',
          statusDurationMs: 1500,
          statusPower: 1,
        });
      }
      return;
    }

    if (spell.id === 'wind_blade') {
      player.triggerFlash(0x67e8f9, 110);
      this.spawnPlayerLabel(originX, body.y - 6, 'Rüzgâr Bıçağı!', '#67e8f9');
      if (projectiles) {
        const speed = 470;
        projectiles.spawn({
          kind: 'wind_blade',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'air',
          isCrit: preMitigation.isCrit,
          label: 'Rüzgâr Bıçağı',
          piercing: true,
          statusEffectId: 'knockback',
          statusDurationMs: 450,
          statusPower: 18,
          knockbackStrength: 18,
        });
      }
      return;
    }

    // ==================== v1.3.0 — 12 NEW SPELLS ====================
    const fireBoostedDmg = Math.max(
      1,
      Math.round(preMitigation.finalDamage * Math.max(1, fireDamageMultiplier))
    );

    if (spell.id === 'flame_wave') {
      player.triggerFlash(0xf97316, 130);
      this.spawnPlayerLabel(originX, body.y - 6, 'Alev Dalgası!', '#fb923c');
      const rangePx = 5.6 * TILE_SIZE;
      const halfArcRad = 0.55;
      this.spawnFx({
        kind: 'directional_wave',
        x: originX,
        y: originY,
        angleRad: aimAngle,
        rangePx,
        halfArcRad,
        color: 0xf97316,
        accentColor: 0xfef08a,
        durationSec: 0.34,
      });
      this.applyDirectionalSpellCone(
        originX,
        originY,
        aimAngle,
        rangePx,
        halfArcRad,
        {
          rawDamage: fireBoostedDmg,
          damageType: 'fire',
          isCrit: preMitigation.isCrit,
          label: 'Alev Dalgası',
          statuses: [{ id: 'burning', durationMs: 4500, power: 7 }],
          knockbackStrength: 9,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'lava_burst') {
      player.triggerFlash(0xef4444, 150);
      this.spawnPlayerLabel(originX, body.y - 6, 'Lav Patlaması!', '#fb7185');
      const center = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      const radiusPx = 3.2 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: center.x,
        y: center.y,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0xef4444,
        accentColor: 0xfde047,
        durationSec: 0.42,
      });
      this.particlePool?.emitCombatSparks(center.x, center.y, 'fire', 14);
      this.applyAreaSpellToAllTargets(
        center.x,
        center.y,
        originX,
        radiusPx,
        {
          rawDamage: fireBoostedDmg,
          damageType: 'fire',
          isCrit: preMitigation.isCrit,
          label: 'Lav Patlaması',
          statuses: [{ id: 'burning', durationMs: 5000, power: 9 }],
          knockbackStrength: 12,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'fire_ring_spell') {
      player.triggerFlash(0xf97316, 160);
      this.spawnPlayerLabel(originX, body.y - 6, 'Ateş Çemberi!', '#fb923c');
      const radiusPx = 4.8 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0xf97316,
        accentColor: 0xfef08a,
        durationSec: 0.38,
      });
      this.particlePool?.emitCombatSparks(originX, originY, 'fire', 16);
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: fireBoostedDmg,
          damageType: 'fire',
          isCrit: preMitigation.isCrit,
          label: 'Ateş Çemberi',
          statuses: [
            { id: 'burning', durationMs: 5000, power: 8 },
            { id: 'knockback', durationMs: 360, power: 13 },
          ],
          knockbackStrength: 13,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'water_bolt') {
      player.triggerFlash(0x38bdf8, 100);
      this.spawnPlayerLabel(originX, body.y - 6, 'Su Oku!', '#38bdf8');
      if (projectiles) {
        const speed = 440;
        projectiles.spawn({
          kind: 'water_bolt',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'water',
          isCrit: preMitigation.isCrit,
          label: 'Su Oku',
          statusEffectId: 'wet',
          statusDurationMs: 4500,
          statusPower: 18,
          knockbackStrength: 7,
        });
      }
      return;
    }

    if (spell.id === 'water_wave') {
      player.triggerFlash(0x22d3ee, 130);
      this.spawnPlayerLabel(originX, body.y - 6, 'Su Dalgası!', '#22d3ee');
      const rangePx = 6.0 * TILE_SIZE;
      const halfArcRad = 0.58;
      this.spawnFx({
        kind: 'directional_wave',
        x: originX,
        y: originY,
        angleRad: aimAngle,
        rangePx,
        halfArcRad,
        color: 0x06b6d4,
        accentColor: 0xcffafe,
        durationSec: 0.36,
      });
      this.applyDirectionalSpellCone(
        originX,
        originY,
        aimAngle,
        rangePx,
        halfArcRad,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'water',
          isCrit: preMitigation.isCrit,
          label: 'Su Dalgası',
          statuses: [
            { id: 'wet', durationMs: 5000, power: 22 },
            { id: 'knockback', durationMs: 360, power: 14 },
          ],
          knockbackStrength: 14,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'whirlpool_spell') {
      player.triggerFlash(0x06b6d4, 150);
      this.spawnPlayerLabel(originX, body.y - 6, 'Girdap!', '#22d3ee');
      const center = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      const radiusPx = 3.8 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: center.x,
        y: center.y,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x0284c7,
        accentColor: 0x67e8f9,
        durationSec: 0.48,
      });
      this.particlePool?.emitCombatSparks(center.x, center.y, 'water', 14);
      this.applyAreaSpellToAllTargets(
        center.x,
        center.y,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'water',
          isCrit: preMitigation.isCrit,
          label: 'Girdap',
          statuses: [
            { id: 'wet', durationMs: 5500, power: 25 },
            { id: 'slow', durationMs: 3500, power: 35 },
          ],
          knockbackStrength: 6,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'stone_bolt') {
      player.triggerFlash(0xa3e635, 110);
      this.spawnPlayerLabel(originX, body.y - 6, 'Kaya Fırlatışı!', '#a3e635');
      if (projectiles) {
        const speed = 340;
        projectiles.spawn({
          kind: 'stone_bolt',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'earth',
          isCrit: preMitigation.isCrit,
          label: 'Kaya Fırlatışı',
          statusEffectId: 'stunned',
          statusDurationMs: 750,
          statusPower: 1,
          knockbackStrength: 13,
        });
      }
      return;
    }

    if (spell.id === 'rock_wall') {
      player.triggerFlash(0x84cc16, 150);
      this.spawnPlayerLabel(originX, body.y - 6, 'Kaya Duvarı! (4s)', '#a3e635');
      const center = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      // 4s temporary rock energy barrier graphic (does NOT mutate WorldData tiles)
      this.spawnFx({
        kind: 'rock_wall',
        x: center.x,
        y: center.y,
        angleRad: 0,
        rangePx: 36,
        halfArcRad: Math.PI,
        color: 0x78716c,
        accentColor: 0xa3e635,
        durationSec: 4.0,
      });
      this.particlePool?.emitCombatSparks(center.x, center.y, 'earth', 12);
      this.applyAreaSpellToAllTargets(
        center.x,
        center.y,
        originX,
        3.0 * TILE_SIZE,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'earth',
          isCrit: preMitigation.isCrit,
          label: 'Kaya Duvarı',
          statuses: [
            { id: 'stunned', durationMs: 1200, power: 1 },
            { id: 'knockback', durationMs: 360, power: 15 },
          ],
          knockbackStrength: 15,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'earth_shield') {
      playerStatuses.apply({
        id: 'shielded',
        durationMs: 6500,
        power: 50,
        sourceId: 'earth_shield',
      });
      player.triggerFlash(0xa3e635, 170);
      this.spawnPlayerLabel(originX, body.y - 6, 'Toprak Kalkanı! (-%50)', '#a3e635');
      const radiusPx = 4.5 * TILE_SIZE;
      this.spawnFx({
        kind: 'stone_spikes',
        x: originX,
        y: originY + 4,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x78716c,
        accentColor: 0xa3e635,
        durationSec: 0.44,
      });
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x84cc16,
        accentColor: 0xd9f99d,
        durationSec: 0.36,
      });
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'earth',
          isCrit: preMitigation.isCrit,
          label: 'Toprak Kalkanı',
          statuses: [{ id: 'stunned', durationMs: 1200, power: 1 }],
          knockbackStrength: 12,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'air_leap') {
      player.triggerFlash(0x7dd3fc, 130);
      this.spawnPlayerLabel(originX, body.y - 6, 'Hava Sıçrayışı!', '#bae6fd');
      const leapVx = Math.cos(aimAngle) * 260;
      const leapVy = Math.min(-245, Math.sin(aimAngle) * 300 - 160);
      player.applyAirLeap(leapVx, leapVy);
      const radiusPx = 3.6 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x38bdf8,
        accentColor: 0xf0f9ff,
        durationSec: 0.32,
      });
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'air',
          isCrit: preMitigation.isCrit,
          label: 'Hava Sıçrayışı',
          statuses: [{ id: 'knockback', durationMs: 360, power: 16 }],
          knockbackStrength: 16,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'wind_burst') {
      player.triggerFlash(0x38bdf8, 150);
      this.spawnPlayerLabel(originX, body.y - 6, 'Rüzgâr Patlaması!', '#bae6fd');
      const radiusPx = 5.4 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x38bdf8,
        accentColor: 0xf0f9ff,
        durationSec: 0.36,
      });
      this.particlePool?.emitCombatSparks(originX, originY, 'air', 16);
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'air',
          isCrit: preMitigation.isCrit,
          label: 'Rüzgâr Patlaması',
          statuses: [{ id: 'knockback', durationMs: 420, power: 20 }],
          knockbackStrength: 20,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'tornado_spell') {
      player.triggerFlash(0x7dd3fc, 150);
      this.spawnPlayerLabel(originX, body.y - 6, 'Hortum!', '#e0f2fe');
      if (projectiles) {
        const speed = 115;
        projectiles.spawn({
          kind: 'tornado',
          x: originX + Math.cos(aimAngle) * 12,
          y: originY + Math.sin(aimAngle) * 12,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed * 0.45,
          damage: preMitigation.finalDamage,
          damageType: 'air',
          isCrit: preMitigation.isCrit,
          label: 'Hortum',
          piercing: true,
          ttlSec: 3.4,
          multiHitIntervalSec: 0.28,
          statusEffectId: 'knockback',
          statusDurationMs: 380,
          statusPower: 14,
          knockbackStrength: 14,
        });
      }
      return;
    }

    // ==================== v1.6.0 BUZ (FROST) BÜYÜLERİ ====================
    if (spell.id === 'ice_shard') {
      player.triggerFlash(0x7dd3fc, 110);
      this.spawnPlayerLabel(originX, body.y - 6, 'Buz Parçası!', '#7dd3fc');
      if (projectiles) {
        const speed = 420;
        projectiles.spawn({
          kind: 'ice_shard',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'frost',
          isCrit: preMitigation.isCrit,
          label: 'Buz Parçası',
          piercing: false,
          statusEffectId: 'chilled',
          statusDurationMs: spell.statusDurationMs ?? 3500,
          statusPower: spell.statusPower ?? 25,
          knockbackStrength: 4,
        });
      }
      this.particlePool?.emitCombatSparks(originX, originY, 'frost', 6);
      return;
    }

    if (spell.id === 'frost_nova') {
      player.triggerFlash(0x38bdf8, 160);
      this.spawnPlayerLabel(originX, body.y - 6, 'Buz Patlaması!', '#bae6fd');
      const radiusPx = 4.8 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x38bdf8,
        accentColor: 0xf0f9ff,
        durationSec: 0.38,
      });
      this.particlePool?.emitCombatSparks(originX, originY, 'frost', 16);
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'frost',
          isCrit: preMitigation.isCrit,
          label: 'Buz Patlaması',
          statuses: [
            {
              id: 'chilled',
              durationMs: spell.statusDurationMs ?? 4000,
              power: spell.statusPower ?? 25,
            },
          ],
          knockbackStrength: 8,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'glacier_lance') {
      player.triggerFlash(0x38bdf8, 130);
      this.spawnPlayerLabel(originX, body.y - 6, 'Buzul Mızrağı!', '#e0f2fe');
      if (projectiles) {
        const speed = 510;
        projectiles.spawn({
          kind: 'glacier_lance',
          x: originX + Math.cos(aimAngle) * 12,
          y: originY + Math.sin(aimAngle) * 12,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'frost',
          isCrit: preMitigation.isCrit,
          label: 'Buzul Mızrağı',
          piercing: true,
          statusEffectId: 'chilled',
          statusDurationMs: spell.statusDurationMs ?? 3500,
          statusPower: spell.statusPower ?? 25,
          knockbackStrength: 7,
        });
      }
      this.particlePool?.emitCombatSparks(originX, originY, 'frost', 10);
      return;
    }

    if (spell.id === 'blizzard_aura') {
      playerStatuses.apply({
        id: 'shielded',
        durationMs: spell.statusDurationMs ?? 5000,
        power: spell.statusPower ?? 40,
      });
      player.triggerFlash(0x7dd3fc, 180);
      this.spawnPlayerLabel(originX, body.y - 6, 'Tipi Kalkanı!', '#bae6fd');
      const radiusPx = 4.6 * TILE_SIZE;
      this.spawnFx({
        kind: 'water_wave',
        x: originX,
        y: originY,
        angleRad: 0,
        rangePx: radiusPx,
        halfArcRad: Math.PI,
        color: 0x7dd3fc,
        accentColor: 0xe0f2fe,
        durationSec: 0.42,
      });
      this.particlePool?.emitCombatSparks(originX, originY, 'frost', 14);
      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'frost',
          isCrit: preMitigation.isCrit,
          label: 'Tipi Kalkanı',
          statuses: [
            {
              id: 'chilled',
              durationMs: spell.secondaryStatusDurationMs ?? 4500,
              power: spell.secondaryStatusPower ?? 25,
            },
          ],
          knockbackStrength: 6,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    // ==================== v1.8.0 YILDIRIM (LIGHTNING) BÜYÜLERİ ====================
    if (spell.id === 'spark_bolt') {
      player.triggerFlash(0xfacc15, 100);
      soundEngine.playSfx('electric_zap');
      this.spawnPlayerLabel(originX, body.y - 6, 'Kıvılcım Oku!', '#facc15');
      if (projectiles) {
        const speed = 520;
        projectiles.spawn({
          kind: 'spark_bolt',
          x: originX + Math.cos(aimAngle) * 10,
          y: originY + Math.sin(aimAngle) * 10,
          vx: Math.cos(aimAngle) * speed,
          vy: Math.sin(aimAngle) * speed,
          damage: preMitigation.finalDamage,
          damageType: 'lightning',
          isCrit: preMitigation.isCrit,
          label: 'Kıvılcım Oku',
          piercing: false,
          statusEffectId: 'shocked',
          statusDurationMs: spell.statusDurationMs ?? 3500,
          statusPower: spell.statusPower ?? 20,
          knockbackStrength: 4,
        });
      }
      this.particlePool?.emitCombatSparks(originX, originY, 'lightning', 7);
      return;
    }

    if (spell.id === 'chain_lightning') {
      player.triggerFlash(0xfde047, 150);
      soundEngine.playSfx('electric_zap');
      this.spawnPlayerLabel(originX, body.y - 6, 'Zincir Şimşek!', '#fde047');

      const searchRadiusPx = 10.5 * TILE_SIZE;
      const chainRadiusPx = 5.5 * TILE_SIZE;
      const shockStatus: DummyStatusApplication = {
        id: 'shocked',
        durationMs: spell.statusDurationMs ?? 3500,
        power: spell.statusPower ?? 20,
      };

      // Pick nearest primary target in range (prefer dummy if nearby, else enemy/boss)
      let primaryX = originX + Math.cos(aimAngle) * (6.5 * TILE_SIZE);
      let primaryY = originY + Math.sin(aimAngle) * (6.5 * TILE_SIZE);
      let hitPrimary = false;
      const excludeEnemyId: string | null = null;

      if (dummy && dummy.isActive()) {
        const dPos = dummy.getPosition();
        if (Math.hypot(dPos.x - originX, dPos.y - originY) <= searchRadiusPx) {
          primaryX = dPos.x;
          primaryY = dPos.y;
          hitPrimary = true;
          dummy.receiveAttack({
            rawDamage: preMitigation.finalDamage,
            damageType: 'lightning',
            isCrit: preMitigation.isCrit,
            label: 'Zincir Şimşek',
            statuses: [shockStatus],
            knockbackDirX: dPos.x < originX ? -1 : 1,
            knockbackStrength: 6,
          });
        }
      }

      if (!hitPrimary && enemies && onEnemyKilled) {
        const firstHop = enemies.applyChainLightningJumps(
          originX,
          originY,
          searchRadiusPx,
          1,
          null,
          {
            rawDamage: preMitigation.finalDamage,
            damageType: 'lightning',
            isCrit: preMitigation.isCrit,
            label: 'Zincir Şimşek',
            statuses: [shockStatus],
            knockbackStrength: 6,
          },
          onEnemyKilled
        );
        if (firstHop.length > 0) {
          primaryX = firstHop[0].toX;
          primaryY = firstHop[0].toY;
          hitPrimary = true;
        }
      }

      if (!hitPrimary && boss && boss.isActive()) {
        const bPos = boss.getHitTarget();
        if (bPos && Math.hypot(bPos.x - originX, bPos.y - originY) <= searchRadiusPx) {
          primaryX = bPos.x;
          primaryY = bPos.y;
          hitPrimary = true;
          boss.applyAreaBurst({
            centerX: bPos.x,
            centerY: bPos.y,
            radiusPx: 42,
            rawDamage: preMitigation.finalDamage,
            damageType: 'lightning',
            critChance: 0,
            statusEffectId: 'shocked',
            statusDurationMs: shockStatus.durationMs,
            statusPower: shockStatus.power,
          });
        }
      }

      this.combatVfxPool?.spawnLightningBolt(originX, originY, primaryX, primaryY, {
        color: 0xfacc15,
        accentColor: 0x67e8f9,
        durationMs: 340,
      });
      this.particlePool?.emitCombatSparks(primaryX, primaryY, 'lightning', 10);

      // Jump to up to 3 additional enemies within 5.5 tiles from primary impact
      if (enemies && onEnemyKilled) {
        const jumps = enemies.applyChainLightningJumps(
          primaryX,
          primaryY,
          chainRadiusPx,
          3,
          excludeEnemyId,
          {
            rawDamage: Math.max(1, Math.round(preMitigation.finalDamage * 0.82)),
            damageType: 'lightning',
            isCrit: preMitigation.isCrit,
            label: 'Zincir Şimşek',
            statuses: [shockStatus],
            knockbackStrength: 5,
          },
          onEnemyKilled
        );
        for (const jump of jumps) {
          this.combatVfxPool?.spawnLightningBolt(jump.fromX, jump.fromY, jump.toX, jump.toY, {
            color: 0x67e8f9,
            accentColor: 0xfef9c3,
            durationMs: 320,
          });
          this.particlePool?.emitCombatSparks(jump.toX, jump.toY, 'lightning', 6);
        }
      }
      return;
    }

    if (spell.id === 'thunder_strike') {
      player.triggerFlash(0xfef08a, 180);
      soundEngine.playSfx('thunder_crack');
      this.spawnPlayerLabel(originX, body.y - 6, 'Gök Gürültüsü!', '#fef08a');

      const center = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      const radiusPx = 3.4 * TILE_SIZE;
      this.combatVfxPool?.spawnLightningBolt(
        center.x + 8,
        center.y - 210,
        center.x,
        center.y + 4,
        { color: 0xfef08a, accentColor: 0x38bdf8, durationMs: 420 }
      );
      this.combatVfxPool?.spawnLightningBolt(
        center.x - 10,
        center.y - 195,
        center.x,
        center.y + 4,
        { color: 0x67e8f9, accentColor: 0xffffff, durationMs: 340 }
      );
      this.combatVfxPool?.spawnShockwaveRing(
        center.x,
        center.y,
        radiusPx,
        0xfacc15,
        0x67e8f9,
        true,
        380
      );
      this.particlePool?.emitCombatSparks(center.x, center.y, 'lightning', 14);
      this.onHitstop?.(36, 0.004);

      this.applyAreaSpellToAllTargets(
        center.x,
        center.y,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'lightning',
          isCrit: preMitigation.isCrit,
          label: 'Gök Gürültüsü',
          statuses: [
            {
              id: 'shocked',
              durationMs: spell.statusDurationMs ?? 4000,
              power: spell.statusPower ?? 20,
            },
            {
              id: 'stunned',
              durationMs: spell.secondaryStatusDurationMs ?? 600,
              power: spell.secondaryStatusPower ?? 1,
            },
          ],
          knockbackStrength: 13,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }

    if (spell.id === 'static_field') {
      playerStatuses.apply({
        id: 'shielded',
        durationMs: spell.secondaryStatusDurationMs ?? 3500,
        power: spell.secondaryStatusPower ?? 30,
        sourceId: 'static_field',
      });
      player.triggerFlash(0x67e8f9, 170);
      soundEngine.playSfx('electric_zap');
      this.spawnPlayerLabel(originX, body.y - 6, 'Statik Alan! (-%30)', '#67e8f9');

      const radiusPx = 4.8 * TILE_SIZE;
      this.combatVfxPool?.spawnShockwaveRing(
        originX,
        originY,
        radiusPx,
        0x38bdf8,
        0xfacc15,
        true,
        340
      );
      // 4 radial mini static arcs around the player
      for (let k = 0; k < 4; k += 1) {
        const a = Math.PI * 0.5 * k + 0.4;
        this.combatVfxPool?.spawnLightningBolt(
          originX,
          originY,
          originX + Math.cos(a) * (radiusPx * 0.78),
          originY + Math.sin(a) * (radiusPx * 0.78),
          { color: 0xfacc15, accentColor: 0x67e8f9, durationMs: 200 }
        );
      }
      this.particlePool?.emitCombatSparks(originX, originY, 'lightning', 14);

      this.applyAreaSpellToAllTargets(
        originX,
        originY,
        originX,
        radiusPx,
        {
          rawDamage: preMitigation.finalDamage,
          damageType: 'lightning',
          isCrit: preMitigation.isCrit,
          label: 'Statik Alan',
          statuses: [
            {
              id: 'shocked',
              durationMs: spell.statusDurationMs ?? 4000,
              power: spell.statusPower ?? 20,
            },
            { id: 'knockback', durationMs: 360, power: 12 },
          ],
          knockbackStrength: 12,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      return;
    }
  }

  /**
   * Simulates an incoming test hit (e.g. DevTools "Kukladan Test Darbesi (20 Hasar)").
   */
  public triggerTestIncomingHit(
    rawDamage: number,
    player: PlayerController,
    stats: CharacterStatsSystem,
    options?: {
      readonly damageType?: DamageType;
      readonly targetDefense?: number;
      readonly targetResistances?: ElementResistances;
      readonly isTargetShielded?: boolean;
      readonly unblockable?: boolean;
    }
  ): IncomingHitResolution {
    const body = player.getBody();
    const centerX = body.x + body.width / 2;
    const topY = body.y - 6;

    const resolution = resolveIncomingHit(
      rawDamage,
      player.isInvulnerable(),
      this.shieldState,
      options
    );

    if (resolution.finalDamage > 0) {
      const dmgReduction = stats.getDerivedStats().accessoryDamageReductionRatio ?? 0;
      const mitigated =
        dmgReduction > 0
          ? Math.max(1, Math.round(resolution.finalDamage * (1 - dmgReduction)))
          : resolution.finalDamage;
      stats.applyDamage(mitigated);
    }

    if (resolution.outcome === 'evaded') {
      this.spawnPlayerLabel(centerX, topY, resolution.label, '#38bdf8');
      player.triggerFlash(0x38bdf8, 120);
      soundEngine.playSfx('dash');
    } else if (resolution.outcome === 'parried') {
      this.spawnPlayerLabel(centerX, topY, resolution.label, '#fde047');
      player.triggerFlash(0xfef08a, 180);
      soundEngine.playSfx('parry', { bypassThrottle: true });
      this.onHitstop?.(42, 0.0032);
      this.particlePool?.emitParryBurst(centerX, body.y + body.height * 0.5);
      this.combatVfxPool?.spawnShockwaveRing(
        centerX,
        body.y + body.height * 0.5,
        34,
        0xfde047,
        0x67e8f9,
        true,
        280
      );
      this.spawnFx({
        kind: 'parry_ring',
        x: centerX,
        y: body.y + body.height * 0.5,
        angleRad: 0,
        rangePx: 24,
        halfArcRad: Math.PI,
        color: 0xfef08a,
        accentColor: 0xffffff,
        durationSec: 0.28,
      });
    } else if (resolution.outcome === 'blocked') {
      this.spawnPlayerLabel(centerX, topY, resolution.label, '#93c5fd');
      player.triggerFlash(0x60a5fa, 120);
      soundEngine.playSfx('shield_block');
      this.particlePool?.emitCombatSparks(centerX, body.y + body.height * 0.5, 0x60a5fa, 6);
    } else {
      this.spawnPlayerLabel(centerX, topY, resolution.label, '#f87171');
      player.triggerFlash(0xf87171, 140);
      player.triggerHurtAnim(220);
      soundEngine.playSfx('player_hurt');
      this.particlePool?.emitCombatSparks(centerX, body.y + body.height * 0.5, 0xf87171, 6);
    }

    return resolution;
  }

  private performSwordAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    projectiles: ProjectilePool | null = null
  ): void {
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });

    // v3.4.0 3-hit melee combo on normal sword swings
    let comboMultiplier = 1;
    let comboArcScale = 1;
    let comboKnockbackScale = 1;
    let isComboFinisher = false;
    let comboStep: 0 | 1 | 2 | 3 = 0;
    if (attackType === 'normal') {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const comboRes = advanceMeleeCombo(this.meleeComboState, nowMs);
      this.meleeComboState = comboRes.nextState;
      comboMultiplier = comboRes.damageMultiplier;
      comboArcScale = comboRes.arcWidthMultiplier;
      comboKnockbackScale = comboRes.knockbackMultiplier;
      isComboFinisher = comboRes.isFinisher;
      comboStep = comboRes.step;
    }

    const baseRangeTiles = weapon.rangeTiles ?? 2.4;
    const rangePx =
      (attackType === 'special'
        ? baseRangeTiles + 0.7
        : isComboFinisher
          ? baseRangeTiles + 0.35
          : baseRangeTiles) * TILE_SIZE;
    const halfArcRad =
      (attackType === 'special' ? 1.25 : 0.95) * comboArcScale;

    if (attackType === 'special') {
      const dir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;
      player.applyLunge(dir, 290, 115);
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 2200;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 260);
    } else {
      const baseCd = weapon.attackCooldownMs ?? 350;
      this.normalCooldownMs = isComboFinisher ? Math.round(baseCd * 1.15) : Math.round(baseCd * 0.88);
    }

    let effectiveDamageType: DamageType = dmg.damageType;
    if (weapon.id === 'blade_of_balance') {
      const cycle: readonly BaseElementId[] = ['fire', 'water', 'earth', 'air'];
      effectiveDamageType = cycle[this.balanceElementIndex % cycle.length];
      this.balanceElementIndex = (this.balanceElementIndex + 1) % cycle.length;
    }

    const isFireWeapon = effectiveDamageType === 'fire';
    const isWaterWeapon = effectiveDamageType === 'water';
    const isFrostWeapon = effectiveDamageType === 'frost';
    const isLightningWeapon = effectiveDamageType === 'lightning';
    const isBriarWhip = weapon.id === 'whip_briar_vine';
    const baseStatuses: DummyStatusApplication[] = isBriarWhip
      ? [{ id: 'poisoned', durationMs: 4200, power: 6 }]
      : isFireWeapon
        ? [{ id: 'burning', durationMs: 4000, power: 4 }]
        : isWaterWeapon
          ? [{ id: 'wet', durationMs: 3200, power: 1 }]
          : isFrostWeapon
            ? [{ id: 'chilled', durationMs: 3500, power: 25 }]
            : isLightningWeapon
              ? [{ id: 'shocked', durationMs: 3500, power: 20 }]
              : [];
    const statuses = this.applyWeaponEnchantStatuses(baseStatuses);
    const effectiveDmg = Math.max(
      1,
      Math.round(this.applyWeaponEnchantDamage(dmg.damage) * comboMultiplier)
    );
    const effectiveBossRawDmg = Math.max(
      1,
      Math.round(this.applyWeaponEnchantDamage(dmg.rawScaledDamage) * comboMultiplier)
    );
    const hitLabel = isComboFinisher
      ? `${dmg.label} (BİTİRİCİ!)`
      : comboStep === 2
        ? `${dmg.label} (×2)`
        : dmg.label;
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;
    player.triggerAttackLean(
      knockDir,
      attackType === 'special' || isComboFinisher ? 0.25 : 0.17
    );
    player.triggerWeaponSwing(
      attackType === 'special' || isComboFinisher ? 225 : 165,
      comboStep === 2 ? 'thrust' : 'slash'
    );
    soundEngine.playSfx(
      isComboFinisher
        ? 'combo_finisher'
        : isLightningWeapon
          ? 'electric_zap'
          : 'sword_swing'
    );
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 16,
      originY + Math.sin(aimAngle) * 16,
      isComboFinisher
        ? 0xfde047
        : effectiveDamageType === 'physical'
          ? 0xe2e8f0
          : effectiveDamageType,
      attackType === 'special' || isComboFinisher ? 10 : 5
    );

    const arcColor =
      isComboFinisher && effectiveDamageType === 'physical'
        ? 0xf59e0b
        : effectiveDamageType === 'fire'
          ? 0xf97316
          : effectiveDamageType === 'water'
            ? 0x06b6d4
            : effectiveDamageType === 'earth'
              ? 0x84cc16
              : effectiveDamageType === 'lightning'
                ? 0xfacc15
                : effectiveDamageType === 'air' || effectiveDamageType === 'frost'
                  ? 0x38bdf8
                  : attackType === 'special'
                    ? 0xfbbf24
                    : comboStep === 2
                      ? 0x93c5fd
                      : 0xe2e8f0;
    const arcAccent =
      isComboFinisher || weapon.id === 'blade_of_balance'
        ? 0xfef08a
        : isLightningWeapon
          ? 0x67e8f9
          : isFireWeapon
            ? 0xfef08a
            : isFrostWeapon
              ? 0xf0f9ff
              : attackType === 'special'
                ? 0xfef08a
                : 0x38bdf8;

    this.combatVfxPool?.spawnSlashArc(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad * 2,
      effectiveDamageType,
      attackType === 'special' || isComboFinisher ? 235 : 170
    );

    this.spawnFx({
      kind: 'sword_arc',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: arcColor,
      accentColor: arcAccent,
      durationSec: attackType === 'special' || isComboFinisher ? 0.24 : 0.17,
    });
    if (isComboFinisher) {
      this.spawnFx({
        kind: 'sword_arc',
        x: originX,
        y: originY,
        angleRad: aimAngle,
        rangePx: rangePx * 0.84,
        halfArcRad: halfArcRad * 0.92,
        color: 0xfef08a,
        accentColor: 0xffffff,
        durationSec: 0.2,
      });
    }

    let landedHit = false;
    const kbStrength = Math.round((attackType === 'special' ? 10 : 6) * comboKnockbackScale);

    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      if (
        isTargetInMeleeHitbox(
          originX,
          originY,
          aimAngle,
          rangePx,
          halfArcRad,
          targetPos.x,
          targetPos.y,
          10
        )
      ) {
        dummy.receiveAttack({
          rawDamage: effectiveDmg,
          damageType: effectiveDamageType,
          isCrit: dmg.isCrit || isComboFinisher,
          label: hitLabel,
          statuses,
          knockbackDirX: knockDir,
          knockbackStrength: kbStrength,
        });
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('training_dummy');
        }
        if ((weapon.lifestealOnHit ?? 0) > 0) {
          this.tryTriggerVampiricHeal('crimson_fang_dummy', weapon.lifestealOnHit);
        }
      }
    }

    if (enemies && onEnemyKilled) {
      const cx = originX + Math.cos(aimAngle) * (rangePx * 0.55);
      const cy = originY + Math.sin(aimAngle) * (rangePx * 0.55);
      const box = rangePx * 1.1;
      const hitCount = enemies.applyMeleeHitbox(
        { x: cx - box / 2, y: cy - box / 2, width: box, height: box },
        {
          rawDamage: effectiveDmg,
          damageType: effectiveDamageType,
          isCrit: dmg.isCrit,
          label: hitLabel,
          statuses,
          knockbackDirX: knockDir,
          knockbackStrength: kbStrength,
          attackerX: originX,
        },
        onEnemyKilled
      );
      if (hitCount > 0) {
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('enemy_melee');
        }
        if ((weapon.lifestealOnHit ?? 0) > 0) {
          this.tryTriggerVampiricHeal('crimson_fang_enemy', weapon.lifestealOnHit);
        }
      }
    }

    if (boss && boss.isActive()) {
      const primaryStatus = statuses[0];
      const hitBoss = boss.applyMeleeHitbox({
        originX,
        originY,
        aimAngleRad: aimAngle,
        rangePx,
        halfArcRad,
        rawDamage: effectiveBossRawDmg,
        damageType: effectiveDamageType,
        critChance: this.getEffectiveWeaponCritChance(derived.critChance),
        knockbackPx: Math.round((attackType === 'special' ? 120 : 65) * comboKnockbackScale),
        statusEffectId: primaryStatus?.id,
        statusDurationMs: primaryStatus?.durationMs,
        statusPower: primaryStatus?.power,
      });
      if (hitBoss) {
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('boss');
        }
        if ((weapon.lifestealOnHit ?? 0) > 0) {
          this.tryTriggerVampiricHeal('crimson_fang_boss', weapon.lifestealOnHit);
        }
      }
    }

    // v3.5.0 Göktaşı Kılıcı: 3. kombo bitirici vuruşunda alev dalgası fırlatır
    if (weapon.id === 'meteor_blade' && isComboFinisher && projectiles) {
      const waveSpeed = 290;
      const waveDamage = Math.max(1, Math.round(effectiveDmg * 0.72));
      projectiles.spawn({
        kind: 'fireball',
        x: originX + Math.cos(aimAngle) * 14,
        y: originY + Math.sin(aimAngle) * 14,
        vx: Math.cos(aimAngle) * waveSpeed,
        vy: Math.sin(aimAngle) * waveSpeed,
        damage: waveDamage,
        damageType: 'fire',
        isCrit: dmg.isCrit,
        label: 'Göktaşı Alev Dalgası',
        aoeRadiusPx: 2.0 * TILE_SIZE,
        statusEffectId: 'burning',
        statusDurationMs: 4000,
        statusPower: 5,
      });
    }

    // v3.9.0 Yıldız Öfkesi Kılıcı: her savuruşta gökyüzünden imleç yönüne parlayan yıldız düşürür
    if (weapon.id === 'starfury_blade' && projectiles) {
      const aimTarget = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
      const targetX = aimTarget.x;
      const targetY = aimTarget.y;
      const spawnOffsetX = Math.cos(aimAngle) * -28;
      const starSpawnX = targetX + spawnOffsetX;
      const starSpawnY = targetY - 165;
      const fallAngle = Math.atan2(targetY - starSpawnY, targetX - starSpawnX);
      const starSpeed = 440;
      const starDamage = Math.max(1, Math.round(effectiveDmg * 0.85));
      projectiles.spawn({
        kind: 'starfury_star',
        x: starSpawnX,
        y: starSpawnY,
        vx: Math.cos(fallAngle) * starSpeed,
        vy: Math.sin(fallAngle) * starSpeed,
        damage: starDamage,
        damageType: 'air',
        isCrit: dmg.isCrit,
        label: 'Yıldız Öfkesi',
        aoeRadiusPx: 22,
        ttlSec: 1.25,
      });
    }

    // v4.1.0 Rüzgâr Dişi Kılıcı: her savuruşta kısa menzilli rüzgâr kesiği mermisi fırlatır
    if (weapon.id === 'sword_wind_fang' && projectiles) {
      const slashSpeed = 360;
      const slashDamage = Math.max(1, Math.round(effectiveDmg * 0.65));
      projectiles.spawn({
        kind: 'wind_fang_slash',
        x: originX + Math.cos(aimAngle) * 14,
        y: originY + Math.sin(aimAngle) * 14,
        vx: Math.cos(aimAngle) * slashSpeed,
        vy: Math.sin(aimAngle) * slashSpeed,
        damage: slashDamage,
        damageType: 'air',
        isCrit: dmg.isCrit,
        label: 'Rüzgâr Dişi',
        piercing: true,
        ttlSec: 0.42,
        knockbackStrength: 8,
      });
    }

    // v4.2.0 Güneş Altını Kılıcı: her savuruşta yakıcı güneş alev dalgası fırlatır
    if (weapon.id === 'sword_solarium_blade' && projectiles) {
      const waveSpeed = 385;
      const waveDamage = Math.max(1, Math.round(effectiveDmg * 0.72));
      projectiles.spawn({
        kind: 'solarium_wave',
        x: originX + Math.cos(aimAngle) * 14,
        y: originY + Math.sin(aimAngle) * 14,
        vx: Math.cos(aimAngle) * waveSpeed,
        vy: Math.sin(aimAngle) * waveSpeed,
        damage: waveDamage,
        damageType: 'fire',
        isCrit: dmg.isCrit,
        label: 'Güneş Alev Dalgası',
        piercing: true,
        ttlSec: 0.62,
        statusEffectId: 'burning',
        statusDurationMs: 3600,
        statusPower: 8,
        knockbackStrength: 10,
      });
    }

    // v4.2.1 Güneş Tutulması Kılıcı: her savuruşta 3'lü yakıcı güneş dalgası yelpazesi fırlatır
    if (weapon.id === 'blade_solar_eclipse' && projectiles) {
      const waveSpeed = 410;
      const waveDamage = Math.max(1, Math.round(effectiveDmg * 0.72));
      const fanAngles = [-0.22, 0, 0.22];
      for (let i = 0; i < fanAngles.length; i += 1) {
        const angle = aimAngle + fanAngles[i];
        projectiles.spawn({
          kind: 'solar_eclipse_wave',
          x: originX + Math.cos(angle) * 14,
          y: originY + Math.sin(angle) * 14,
          vx: Math.cos(angle) * waveSpeed,
          vy: Math.sin(angle) * waveSpeed,
          damage: waveDamage,
          damageType: 'fire',
          isCrit: dmg.isCrit,
          label: 'Güneş Tutulması Dalgası',
          pierceCount: 2,
          ttlSec: 0.68,
          statusEffectId: 'burning',
          statusDurationMs: 4000,
          statusPower: 10,
          knockbackStrength: 12,
        });
      }
    }

    // v4.3.0 Kara Uçurum Tırpanı: duvarlardan geçen eter hilal dalgası fırlatır
    if (weapon.id === 'scythe_abyss' && projectiles) {
      const crescentSpeed = 395;
      const crescentDamage = Math.max(1, Math.round(effectiveDmg * 0.78));
      projectiles.spawn({
        kind: 'abyss_crescent',
        x: originX + Math.cos(aimAngle) * 14,
        y: originY + Math.sin(aimAngle) * 14,
        vx: Math.cos(aimAngle) * crescentSpeed,
        vy: Math.sin(aimAngle) * crescentSpeed,
        damage: crescentDamage,
        damageType: 'lightning',
        isCrit: dmg.isCrit,
        label: 'Uçurum Eter Hilali',
        pierceCount: 3,
        ttlSec: 0.75,
        statusEffectId: 'shocked',
        statusDurationMs: 3600,
        statusPower: 12,
        knockbackStrength: 11,
      });
    }

    if (landedHit && (dmg.isCrit || attackType === 'special' || isComboFinisher)) {
      this.onHitstop?.(
        isComboFinisher ? 35 : 40,
        dmg.isCrit || isComboFinisher ? 0.0028 : 0.0022
      );
      if (isComboFinisher) {
        this.spawnPlayerLabel(originX, originY - 22, '✦ 3. VURUŞ BİTİRİCİ!', '#fde047');
      }
    }
  }

  private performSpearAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    projectiles: ProjectilePool | null = null
  ): void {
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });
    const rangeTiles = attackType === 'special' ? 5.0 : (weapon.rangeTiles ?? 3.6);
    const rangePx = rangeTiles * TILE_SIZE;
    const halfArcRad = attackType === 'special' ? 0.28 : 0.24;

    if (attackType === 'special') {
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 2600;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 280);
    } else {
      this.normalCooldownMs = weapon.attackCooldownMs ?? 420;
    }

    const isLightningSpear = dmg.damageType === 'lightning';
    const isFrostSpear = dmg.damageType === 'frost';
    soundEngine.playSfx(isLightningSpear ? 'electric_zap' : 'sword_swing');
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 20,
      originY + Math.sin(aimAngle) * 20,
      dmg.damageType === 'physical' ? 0xe2e8f0 : dmg.damageType,
      isLightningSpear ? 8 : 5
    );

    const spearColor = isLightningSpear
      ? 0xfacc15
      : isFrostSpear
        ? 0x7dd3fc
        : attackType === 'special'
          ? 0x38bdf8
          : 0xe2e8f0;
    const spearAccent = isLightningSpear
      ? 0x67e8f9
      : attackType === 'special'
        ? 0xfef08a
        : 0x94a3b8;

    const spearEndX = originX + Math.cos(aimAngle) * rangePx;
    const spearEndY = originY + Math.sin(aimAngle) * rangePx;
    this.combatVfxPool?.spawnSpearThrust(
      originX,
      originY,
      spearEndX,
      spearEndY,
      dmg.damageType,
      attackType === 'special' ? 220 : 165
    );
    if (isLightningSpear) {
      this.combatVfxPool?.spawnLightningBolt(originX, originY, spearEndX, spearEndY, {
        color: 0xfacc15,
        accentColor: 0x67e8f9,
        durationMs: 180,
      });
    }

    this.spawnFx({
      kind: 'spear_thrust',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: spearColor,
      accentColor: spearAccent,
      durationSec: attackType === 'special' ? 0.24 : 0.16,
    });

    const isGlacierPiercer = weapon.id === 'lance_glacier_piercer';
    const isSunPhalanx = weapon.id === 'glaive_sun_phalanx';
    const isPhalanxBastion = weapon.id === 'spear_phalanx_bastion';
    const spearBaseStatuses: DummyStatusApplication[] = isGlacierPiercer
      ? [
          { id: 'chilled', durationMs: 2500, power: 25 },
          { id: 'slow', durationMs: 2000, power: 35 },
        ]
      : isSunPhalanx
        ? [{ id: 'burning', durationMs: 4000, power: 9 }]
        : isPhalanxBastion
          ? [{ id: 'burning', durationMs: 3600, power: 7 }]
          : isLightningSpear
            ? [{ id: 'shocked', durationMs: 3500, power: 20 }]
            : isFrostSpear
              ? [{ id: 'chilled', durationMs: 3500, power: 25 }]
              : [];
    const enchantStatuses = this.applyWeaponEnchantStatuses(spearBaseStatuses);
    const armorPierceBonus = isGlacierPiercer ? 10 : 0;
    const effectiveDmg = this.applyWeaponEnchantDamage(dmg.damage, dmg.damageType) + armorPierceBonus;
    const effectiveBossRawDmg =
      this.applyWeaponEnchantDamage(dmg.rawScaledDamage, dmg.damageType) + armorPierceBonus;

    let landedHit = false;
    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      if (
        isTargetInMeleeHitbox(
          originX,
          originY,
          aimAngle,
          rangePx,
          halfArcRad,
          targetPos.x,
          targetPos.y,
          10
        )
      ) {
        dummy.receiveAttack({
          rawDamage: effectiveDmg,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          label: dmg.label,
          statuses: enchantStatuses,
        });
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('training_dummy');
        }
      }
    }

    if (enemies && onEnemyKilled) {
      const endX = originX + Math.cos(aimAngle) * rangePx;
      const endY = originY + Math.sin(aimAngle) * rangePx;
      const minX = Math.min(originX, endX) - 10;
      const minY = Math.min(originY, endY) - 10;
      const maxX = Math.max(originX, endX) + 10;
      const maxY = Math.max(originY, endY) + 10;
      const hitCount = enemies.applyMeleeHitbox(
        { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
        {
          rawDamage: effectiveDmg,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          label: dmg.label,
          statuses: enchantStatuses,
          knockbackDirX: Math.cos(aimAngle) < 0 ? -1 : 1,
          knockbackStrength: attackType === 'special' ? 11 : 7,
          attackerX: originX,
          isPiercing: isPhalanxBastion || isGlacierPiercer || attackType === 'special',
        },
        onEnemyKilled
      );
      if (hitCount > 0) {
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('enemy_melee');
        }
      }
    }

    if (boss && boss.isActive()) {
      const primaryStatus = enchantStatuses[0];
      const hitBoss = boss.applyMeleeHitbox({
        originX,
        originY,
        aimAngleRad: aimAngle,
        rangePx,
        halfArcRad,
        rawDamage: effectiveBossRawDmg,
        damageType: dmg.damageType,
        critChance: this.getEffectiveWeaponCritChance(derived.critChance),
        knockbackPx: attackType === 'special' ? 115 : 70,
        statusEffectId: primaryStatus?.id,
        statusDurationMs: primaryStatus?.durationMs,
        statusPower: primaryStatus?.power,
      });
      if (hitBoss) {
        landedHit = true;
        if (this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('boss');
        }
      }
    }

    // v4.4.0 Güneş Falanksı Mızrağı & v4.5.0 Falanks Burç Mızrağı (özel saldırıda) güneş kıvılcımı saçar
    if ((isSunPhalanx || (isPhalanxBastion && attackType === 'special')) && projectiles) {
      const sparkSpeed = 385;
      const sparkDamage = Math.max(1, Math.round(effectiveDmg * 0.52));
      const offsets = isSunPhalanx ? [-0.24, 0, 0.24] : [0];
      for (const offset of offsets) {
        const ang = aimAngle + offset;
        projectiles.spawn({
          kind: 'solar_phalanx_spark',
          x: originX + Math.cos(ang) * 18,
          y: originY + Math.sin(ang) * 18,
          vx: Math.cos(ang) * sparkSpeed,
          vy: Math.sin(ang) * sparkSpeed,
          damage: sparkDamage,
          damageType: 'fire',
          isCrit: dmg.isCrit,
          label: isPhalanxBastion ? 'Burç Kıvılcımı' : 'Güneş Falanksı Kıvılcımı',
          pierceCount: 1,
          ttlSec: 0.62,
          statusEffectId: 'burning',
          statusDurationMs: 3600,
          statusPower: 8,
        });
      }
    }

    if (landedHit && dmg.isCrit) {
      this.onHitstop?.(40, 0.0028);
    }
  }

  private fireBowNormal(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null,
    chargeRatio: number,
    inventory: InventorySystem | null = null
  ): void {
    this.normalCooldownMs = weapon.attackCooldownMs ?? 380;
    if (!projectiles) {
      return;
    }
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({
      weapon,
      attackType: 'normal',
      derived,
      bowChargeRatio: chargeRatio,
    });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);

    // v3.4.1 Automatic special arrow selection (Ammo Quiver 1..4 -> Hotbar -> Main; fallback to standard arrow)
    const invSnap = inventory?.getFullSnapshot(null);
    const specialAmmo = invSnap
      ? selectBestAmmoArrow(invSnap.hotbar, invSnap.main, getItemById, invSnap.ammoSlots)
      : null;
    if (specialAmmo && inventory) {
      if (inventory.removeItem(specialAmmo.itemId, 1)) {
        this.onInventoryConsumed?.();
      }
    }

    const isFrostBow = dmg.damageType === 'frost';
    const isCrimsonSunBow = weapon.id === 'bow_crimson_sun';
    const isAstralWeaverBow = weapon.id === 'bow_astral_weaver';
    const isCrystalRailBow = weapon.id === 'bow_crystal_rail';
    const frostChillDurationMs = weapon.id === 'bow_frostbite' ? 2500 : 3500;
    const baseSpeed = isCrystalRailBow
      ? 540
      : (isCrimsonSunBow || isAstralWeaverBow ? 320 : 250) + chargeRatio * 220;
    const speed = Math.round(baseSpeed * (specialAmmo?.spec.speedMultiplier ?? 1));
    const kind: ProjectileKind = isCrystalRailBow
      ? 'crystal_rail_arrow'
      : isAstralWeaverBow
        ? 'astral_homing_arrow'
        : specialAmmo
          ? (specialAmmo.itemId as ProjectileKind)
          : isCrimsonSunBow
            ? 'sun_pierce_arrow'
            : isFrostBow
              ? 'ice_shard'
              : chargeRatio >= 0.85
                ? 'charged_arrow'
                : 'bow_arrow';
    const damageType: DamageType = isCrystalRailBow
      ? 'earth'
      : isAstralWeaverBow
        ? 'lightning'
        : (specialAmmo?.spec.element ?? dmg.damageType);
    const totalDamage = ench.damage + (specialAmmo?.spec.bonusDamage ?? 0);
    const statusEffectId =
      specialAmmo?.spec.statusEffectId ??
      ench.statusEffectId ??
      (isAstralWeaverBow
        ? 'shocked'
        : isCrimsonSunBow
          ? 'burning'
          : isFrostBow
            ? 'chilled'
            : null);
    const statusDurationMs = specialAmmo?.spec.statusEffectId
      ? specialAmmo.spec.statusDurationMs ?? 3000
      : ench.statusEffectId
        ? ench.statusDurationMs
        : isAstralWeaverBow
          ? 3000
          : isCrimsonSunBow
            ? 3600
            : isFrostBow
              ? frostChillDurationMs
              : 0;
    const statusPower = specialAmmo?.spec.statusEffectId
      ? specialAmmo.spec.statusPower ?? 5
      : ench.statusEffectId
        ? ench.statusPower
        : isAstralWeaverBow
          ? 16
          : isCrimsonSunBow
            ? 7
            : isFrostBow
              ? 25
              : 0;

    soundEngine.playSfx(
      isAstralWeaverBow || specialAmmo?.itemId === 'arrow_lightning' ? 'electric_zap' : 'bow_shot'
    );
    const arrowOffsets = isAstralWeaverBow ? [-0.1, 0.1] : [0];
    const perArrowDamage = isAstralWeaverBow
      ? Math.max(1, Math.round(totalDamage * 0.72))
      : totalDamage;
    for (let a = 0; a < arrowOffsets.length; a += 1) {
      const shotAng = aimAngle + arrowOffsets[a];
      projectiles.spawn({
        kind,
        x: originX + Math.cos(shotAng) * 8,
        y: originY + Math.sin(shotAng) * 8,
        vx: Math.cos(shotAng) * speed,
        vy: Math.sin(shotAng) * speed,
        damage: perArrowDamage,
        damageType,
        isCrit: dmg.isCrit,
        label: isCrystalRailBow
          ? 'Kristal Ray Oku'
          : isAstralWeaverBow
            ? 'Astral Güdümlü Ok'
            : specialAmmo
              ? specialAmmo.itemName
              : dmg.label,
        piercing: false,
        pierceCount:
          specialAmmo?.spec.pierceCount ?? (isCrystalRailBow || isCrimsonSunBow ? 3 : 0),
        homingStrength: isAstralWeaverBow ? 5.8 : 0,
        statusEffectId,
        statusDurationMs,
        statusPower,
        secondaryStatusEffectId:
          ench.secondaryStatusEffectId ?? (ench.statusEffectId && isFrostBow ? 'chilled' : null),
        secondaryStatusDurationMs: ench.secondaryStatusEffectId
          ? ench.secondaryStatusDurationMs
          : ench.statusEffectId && isFrostBow
            ? 3500
            : 0,
        secondaryStatusPower: ench.secondaryStatusEffectId
          ? ench.secondaryStatusPower
          : ench.statusEffectId && isFrostBow
            ? 25
            : 0,
        vampiricHealHp: ench.vampiricHealHp,
        chainLightningCount: specialAmmo?.spec.chainLightningCount ?? 0,
        chainLightningRadiusPx: specialAmmo?.spec.chainLightningRadiusPx ?? 0,
      });
    }
  }

  private fireBowSpecial(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null,
    inventory: InventorySystem | null = null
  ): void {
    this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 2800;
    this.specialCooldownMs = this.specialCooldownTotalMs;
    this.normalCooldownMs = Math.max(this.normalCooldownMs, 260);
    if (!projectiles) {
      return;
    }
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({
      weapon,
      attackType: 'special',
      derived,
      bowChargeRatio: 1,
    });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);

    const invSnap = inventory?.getFullSnapshot(null);
    const specialAmmo = invSnap
      ? selectBestAmmoArrow(invSnap.hotbar, invSnap.main, getItemById, invSnap.ammoSlots)
      : null;
    if (specialAmmo && inventory) {
      if (inventory.removeItem(specialAmmo.itemId, 1)) {
        this.onInventoryConsumed?.();
      }
    }

    const isFrostBow = dmg.damageType === 'frost';
    const frostSpecialChillMs = weapon.id === 'bow_frostbite' ? 2500 : 4000;
    const speed = Math.round(520 * (specialAmmo?.spec.speedMultiplier ?? 1));
    const kind: ProjectileKind = specialAmmo
      ? (specialAmmo.itemId as ProjectileKind)
      : isFrostBow
        ? 'glacier_lance'
        : 'charged_arrow';
    soundEngine.playSfx(
      specialAmmo?.itemId === 'arrow_lightning' ? 'electric_zap' : 'bow_shot'
    );
    projectiles.spawn({
      kind,
      x: originX + Math.cos(aimAngle) * 10,
      y: originY + Math.sin(aimAngle) * 10,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      damage: ench.damage + (specialAmmo?.spec.bonusDamage ?? 0),
      damageType: specialAmmo?.spec.element ?? dmg.damageType,
      isCrit: dmg.isCrit,
      label: specialAmmo ? `${specialAmmo.itemName} (Güç!)` : dmg.label,
      piercing: true,
      pierceCount: specialAmmo?.spec.pierceCount ?? 0,
      statusEffectId:
        specialAmmo?.spec.statusEffectId ?? ench.statusEffectId ?? (isFrostBow ? 'chilled' : null),
      statusDurationMs: specialAmmo?.spec.statusEffectId
        ? specialAmmo.spec.statusDurationMs ?? 3500
        : ench.statusEffectId
          ? ench.statusDurationMs
          : isFrostBow
            ? frostSpecialChillMs
            : 0,
      statusPower: specialAmmo?.spec.statusEffectId
        ? specialAmmo.spec.statusPower ?? 6
        : ench.statusEffectId
          ? ench.statusPower
          : isFrostBow
            ? 25
            : 0,
      secondaryStatusEffectId:
        ench.secondaryStatusEffectId ?? (ench.statusEffectId && isFrostBow ? 'chilled' : null),
      secondaryStatusDurationMs: ench.secondaryStatusEffectId
        ? ench.secondaryStatusDurationMs
        : ench.statusEffectId && isFrostBow
          ? 4000
          : 0,
      secondaryStatusPower: ench.secondaryStatusEffectId
        ? ench.secondaryStatusPower
        : ench.statusEffectId && isFrostBow
          ? 25
          : 0,
      vampiricHealHp: ench.vampiricHealHp,
      chainLightningCount: specialAmmo?.spec.chainLightningCount ?? 0,
      chainLightningRadiusPx: specialAmmo?.spec.chainLightningRadiusPx ?? 0,
    });
  }

  private fireBoomerang(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool
  ): void {
    const spec = weapon.boomerangSpec;
    this.normalCooldownMs = weapon.attackCooldownMs ?? 300;
    const derived = stats.getDerivedStats();
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'normal', derived });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
    const speed = spec?.throwSpeedPxPerSec ?? 320;
    const kind: ProjectileKind =
      weapon.id === 'boomerang_frost'
        ? 'boomerang_frost'
        : weapon.id === 'boomerang_ember'
          ? 'boomerang_ember'
          : 'boomerang_wood';
    soundEngine.playSfx('boomerang_throw');
    projectiles.spawn({
      kind,
      x: originX + Math.cos(aimAngle) * 10,
      y: originY + Math.sin(aimAngle) * 10,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      damage: ench.damage,
      damageType: dmg.damageType,
      isCrit: dmg.isCrit,
      label: weapon.name,
      sourceName: weapon.name,
      knockbackStrength: weapon.id === 'boomerang_ember' ? 14 : weapon.id === 'boomerang_frost' ? 12 : 10,
      statusEffectId: spec?.statusEffectId ?? ench.statusEffectId,
      statusDurationMs: spec?.statusEffectId ? spec.statusDurationMs ?? 2800 : ench.statusDurationMs,
      statusPower: spec?.statusEffectId ? spec.statusPower ?? 5 : ench.statusPower,
      vampiricHealHp: ench.vampiricHealHp,
      boomerangItemId: weapon.id,
      boomerangMaxRangePx: spec?.maxRangePx ?? 180,
      boomerangReturnSpeed: spec?.returnSpeedPxPerSec ?? 360,
      boomerangReturnDamageMultiplier: spec?.returnDamageMultiplier ?? 1.15,
      boomerangPierceOnReturn: spec?.pierceOnReturn ?? false,
    });
  }

  private fireYoyo(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool
  ): void {
    const spec = weapon.yoyoSpec;
    this.normalCooldownMs = 220;
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'normal', derived });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
    const isStaticSpark = weapon.id === 'yoyo_static_spark';
    const kind: ProjectileKind =
      isStaticSpark
        ? 'yoyo_static_spark'
        : weapon.id === 'yoyo_obsidian'
          ? 'yoyo_obsidian'
          : weapon.id === 'yoyo_tempest'
            ? 'yoyo_tempest'
            : 'yoyo_iron';
    const parseHex = (hex: string | undefined, fallback: number): number => {
      if (!hex || !hex.startsWith('#')) return fallback;
      const parsed = Number.parseInt(hex.slice(1), 16);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    soundEngine.playSfx(isStaticSpark ? 'electric_zap' : 'yoyo_spin');
    projectiles.spawn({
      kind,
      x: originX + Math.cos(aimAngle) * 14,
      y: originY + Math.sin(aimAngle) * 14,
      vx: Math.cos(aimAngle) * 260,
      vy: Math.sin(aimAngle) * 260,
      damage: ench.damage,
      damageType: dmg.damageType,
      isCrit: dmg.isCrit,
      label: weapon.name,
      sourceName: weapon.name,
      piercing: true,
      multiHitIntervalSec: spec?.hitIntervalSec ?? 0.3,
      knockbackStrength: weapon.id === 'yoyo_tempest' ? 9 : weapon.id === 'yoyo_obsidian' ? 8 : 6,
      statusEffectId: spec?.statusEffectId ?? ench.statusEffectId,
      statusDurationMs: spec?.statusEffectId ? spec.statusDurationMs ?? 2600 : ench.statusDurationMs,
      statusPower: spec?.statusEffectId ? spec.statusPower ?? 5 : ench.statusPower,
      vampiricHealHp: ench.vampiricHealHp,
      chainLightningCount: isStaticSpark ? 1 : 0,
      chainLightningRadiusPx: isStaticSpark ? 78 : 0,
      yoyoTetherRangePx: spec?.tetherRangePx ?? 135,
      yoyoMaxDurationSec: spec?.maxDurationSec ?? 4.0,
      yoyoFollowSpring: spec?.followSpring ?? 11,
      yoyoStringColor: parseHex(spec?.stringColorHex, 0xe2e8f0),
      yoyoGlowColor: parseHex(spec?.glowColorHex, 0x94a3b8),
    });
  }

  private fireStaffNormal(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null
  ): void {
    this.normalCooldownMs = weapon.attackCooldownMs ?? 440;
    if (!projectiles) {
      return;
    }
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'normal', derived });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
    const isSporeStaff = weapon.id === 'staff_spore_bloom';
    const isAstralRiftStaff = weapon.id === 'staff_astral_rift';
    const isVoidSingularityStaff = weapon.id === 'staff_void_singularity';
    const isAbyssalSurgeTome = weapon.id === 'tome_abyssal_surge';
    const isFrostBeamStaff = weapon.id === 'staff_frost_beam';
    const isFrostStaff =
      isFrostBeamStaff || weapon.id === 'frost_lord_scepter' || weapon.element === 'frost';
    const isLightningStaff = weapon.id === 'thunder_staff' || weapon.element === 'lightning';
    const speed = isFrostBeamStaff
      ? 520
      : isAstralRiftStaff
        ? 490
        : isVoidSingularityStaff
          ? 470
          : isAbyssalSurgeTome
            ? 395
            : isLightningStaff
              ? 470
              : isFrostStaff
                ? 385
                : isSporeStaff
                  ? 330
                  : 350;
    soundEngine.playSfx(
      isVoidSingularityStaff || isAstralRiftStaff || isLightningStaff ? 'electric_zap' : 'spell_cast'
    );
    projectiles.spawn({
      kind: isFrostBeamStaff
        ? 'frost_beam_bolt'
        : isAbyssalSurgeTome
          ? 'tidal_surge_wave'
          : isVoidSingularityStaff
            ? 'void_singularity'
            : isAstralRiftStaff
              ? 'void_rift_bolt'
              : isSporeStaff
                ? 'spore_bolt'
                : isLightningStaff
                  ? 'spark_bolt'
                  : isFrostStaff
                    ? 'ice_shard'
                    : 'staff_bolt',
      x: originX + Math.cos(aimAngle) * 10,
      y: originY + Math.sin(aimAngle) * 10,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      damage: ench.damage,
      damageType: isAbyssalSurgeTome
        ? 'water'
        : isVoidSingularityStaff || isAstralRiftStaff || isLightningStaff
          ? 'lightning'
          : isFrostStaff
            ? 'frost'
            : dmg.damageType,
      isCrit: dmg.isCrit,
      label: isFrostBeamStaff
        ? 'Buzul Işını'
        : isAbyssalSurgeTome
          ? 'Gelgit Dalgası'
          : isVoidSingularityStaff
            ? 'Hiçlik Tekilliği'
            : isAstralRiftStaff
              ? 'Astral Yarık Işını'
              : isSporeStaff
                ? 'Parlayan Spor'
                : dmg.label,
      aoeRadiusPx: isVoidSingularityStaff ? 52 : undefined,
      pierceCount: isAstralRiftStaff ? 3 : isAbyssalSurgeTome ? 2 : 0,
      maxBounces: isAbyssalSurgeTome ? 3 : 0,
      knockbackStrength: isAbyssalSurgeTome ? 12 : 0,
      statusEffectId:
        ench.statusEffectId ??
        (isFrostBeamStaff
          ? 'slow'
          : isAbyssalSurgeTome
            ? 'wet'
            : isSporeStaff
              ? 'poisoned'
              : isVoidSingularityStaff || isAstralRiftStaff || isLightningStaff
                ? 'shocked'
                : isFrostStaff
                  ? 'chilled'
                  : null),
      statusDurationMs: ench.statusEffectId
        ? ench.statusDurationMs
        : isFrostBeamStaff
          ? 2000
          : isAbyssalSurgeTome
            ? 4500
            : isSporeStaff
              ? 4200
              : isVoidSingularityStaff
                ? 3600
                : isAstralRiftStaff || isLightningStaff
                  ? 3500
                  : isFrostStaff
                    ? 3000
                    : 0,
      statusPower: ench.statusEffectId
        ? ench.statusPower
        : isFrostBeamStaff
          ? 38
          : isAbyssalSurgeTome
            ? 18
            : isSporeStaff
              ? 5
              : isVoidSingularityStaff
                ? 24
                : isAstralRiftStaff || isLightningStaff
                  ? 20
                  : isFrostStaff
                    ? 30
                    : 0,
      secondaryStatusEffectId:
        ench.secondaryStatusEffectId ??
        (isFrostBeamStaff
          ? 'chilled'
          : ench.statusEffectId && isSporeStaff
            ? 'poisoned'
            : ench.statusEffectId && (isVoidSingularityStaff || isLightningStaff)
              ? 'shocked'
              : ench.statusEffectId && isFrostStaff
                ? 'chilled'
                : null),
      secondaryStatusDurationMs: ench.secondaryStatusEffectId
        ? ench.secondaryStatusDurationMs
        : isFrostBeamStaff
          ? 3000
          : ench.statusEffectId && isSporeStaff
            ? 4200
            : ench.statusEffectId && isLightningStaff
              ? 3500
              : ench.statusEffectId && isFrostStaff
                ? 3000
                : 0,
      secondaryStatusPower: ench.secondaryStatusEffectId
        ? ench.secondaryStatusPower
        : isFrostBeamStaff
          ? 28
          : ench.statusEffectId && isSporeStaff
            ? 5
            : ench.statusEffectId && isLightningStaff
              ? 20
              : ench.statusEffectId && isFrostStaff
                ? 30
                : 0,
      vampiricHealHp: ench.vampiricHealHp,
    });
  }

  private fireStaffSpecial(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null
  ): boolean {
    const manaCost = weapon.specialManaCost ?? STAFF_SPECIAL_MANA_COST;
    if (!stats.spendMana(manaCost)) {
      this.spawnPlayerLabel(originX, originY - 12, 'Yetersiz Mana!', '#60a5fa');
      eventBus.emit('hud:notice', {
        message: `Asa özel saldırısı için ${manaCost} Mana gerekiyor.`,
        tone: 'warning',
      });
      return false;
    }

    this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 3000;
    this.specialCooldownMs = this.specialCooldownTotalMs;
    this.normalCooldownMs = Math.max(this.normalCooldownMs, 300);

    if (projectiles) {
      const derived = this.getCombatDerivedStats(stats);
      const dmg = computeWeaponAttackDamage({ weapon, attackType: 'special', derived });
      const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
      const isSporeStaff = weapon.id === 'staff_spore_bloom';
      const isFrostScepter = weapon.id === 'frost_lord_scepter' || weapon.element === 'frost';
      const isLightningStaff = weapon.id === 'thunder_staff' || weapon.element === 'lightning';
      const speed = isLightningStaff ? 280 : isFrostScepter ? 250 : 220;
      soundEngine.playSfx(isLightningStaff ? 'thunder_crack' : 'spell_cast');
      projectiles.spawn({
        kind: 'staff_orb',
        x: originX + Math.cos(aimAngle) * 10,
        y: originY + Math.sin(aimAngle) * 10,
        vx: Math.cos(aimAngle) * speed,
        vy: Math.sin(aimAngle) * speed,
        damage: ench.damage,
        damageType: isLightningStaff ? 'lightning' : isFrostScepter ? 'frost' : dmg.damageType,
        isCrit: dmg.isCrit,
        label: isSporeStaff
          ? 'Spor Patlaması'
          : isLightningStaff
            ? 'Gök Küresi'
            : isFrostScepter
              ? 'Ayaz Patlaması'
              : dmg.label,
        aoeRadiusPx: (isFrostScepter ? 4.5 : isLightningStaff ? 3.8 : isSporeStaff ? 3.0 : 2.5) * TILE_SIZE,
        statusEffectId:
          ench.statusEffectId ??
          (isSporeStaff
            ? 'poisoned'
            : isLightningStaff
              ? 'shocked'
              : isFrostScepter
                ? 'chilled'
                : null),
        statusDurationMs: ench.statusEffectId
          ? ench.statusDurationMs
          : isSporeStaff
            ? 5000
            : isLightningStaff
              ? 4200
              : isFrostScepter
                ? 4200
                : 0,
        statusPower: ench.statusEffectId
          ? ench.statusPower
          : isSporeStaff
            ? 6
            : isLightningStaff
              ? 20
              : isFrostScepter
                ? 35
                : 0,
        secondaryStatusEffectId:
          ench.secondaryStatusEffectId ??
          (ench.statusEffectId && isSporeStaff
            ? 'poisoned'
            : ench.statusEffectId && isLightningStaff
              ? 'shocked'
              : ench.statusEffectId && isFrostScepter
                ? 'chilled'
                : null),
        secondaryStatusDurationMs: ench.secondaryStatusEffectId
          ? ench.secondaryStatusDurationMs
          : ench.statusEffectId && (isSporeStaff || isLightningStaff || isFrostScepter)
            ? 4200
            : 0,
        secondaryStatusPower: ench.secondaryStatusEffectId
          ? ench.secondaryStatusPower
          : ench.statusEffectId && isSporeStaff
            ? 6
            : ench.statusEffectId && isLightningStaff
              ? 20
              : ench.statusEffectId && isFrostScepter
                ? 35
                : 0,
        vampiricHealHp: ench.vampiricHealHp,
      });

      if (isSporeStaff) {
        for (const offset of [-0.22, 0.22]) {
          const angle = aimAngle + offset;
          projectiles.spawn({
            kind: 'spore_bolt',
            x: originX + Math.cos(angle) * 10,
            y: originY + Math.sin(angle) * 10,
            vx: Math.cos(angle) * 320,
            vy: Math.sin(angle) * 320,
            damage: Math.max(1, Math.round(ench.damage * 0.6)),
            damageType: 'earth',
            isCrit: false,
            label: 'Spor Saçılması',
            statusEffectId: 'poisoned',
            statusDurationMs: 4200,
            statusPower: 5,
          });
        }
      } else if (isLightningStaff) {
        for (const offset of [-0.18, 0.18]) {
          const angle = aimAngle + offset;
          projectiles.spawn({
            kind: 'spark_bolt',
            x: originX + Math.cos(angle) * 10,
            y: originY + Math.sin(angle) * 10,
            vx: Math.cos(angle) * 440,
            vy: Math.sin(angle) * 440,
            damage: Math.max(1, Math.round(ench.damage * 0.65)),
            damageType: 'lightning',
            isCrit: false,
            label: 'Yıldırım Kıvılcımı',
            statusEffectId: 'shocked',
            statusDurationMs: 3200,
            statusPower: 20,
          });
        }
      } else if (isFrostScepter) {
        for (const offset of [-0.22, 0.22]) {
          const angle = aimAngle + offset;
          projectiles.spawn({
            kind: 'ice_shard',
            x: originX + Math.cos(angle) * 10,
            y: originY + Math.sin(angle) * 10,
            vx: Math.cos(angle) * 340,
            vy: Math.sin(angle) * 340,
            damage: Math.max(1, Math.round(ench.damage * 0.6)),
            damageType: 'frost',
            isCrit: false,
            label: 'Ayaz Kıymığı',
            statusEffectId: 'chilled',
            statusDurationMs: 3200,
            statusPower: 30,
          });
        }
      }
    }
    return true;
  }

  private performShieldBash(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): void {
    this.normalCooldownMs = weapon.attackCooldownMs ?? 420;
    soundEngine.playSfx('shield_block');
    const derived = stats.getDerivedStats();
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'normal', derived });
    const rangePx = (weapon.rangeTiles ?? 1.8) * TILE_SIZE;
    const halfArcRad = 0.85;

    this.spawnFx({
      kind: 'shield_bash',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: 0x60a5fa,
      accentColor: 0xe0f2fe,
      durationSec: 0.16,
    });

    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      if (
        isTargetInMeleeHitbox(
          originX,
          originY,
          aimAngle,
          rangePx,
          halfArcRad,
          targetPos.x,
          targetPos.y,
          10
        )
      ) {
        dummy.receiveAttack({
          rawDamage: dmg.damage,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          label: dmg.label,
          knockbackDirX: targetPos.x < originX ? -1 : 1,
          knockbackStrength: 8,
        });
      }
    }

    if (enemies && onEnemyKilled) {
      const cx = originX + Math.cos(aimAngle) * (rangePx * 0.5);
      const cy = originY + Math.sin(aimAngle) * (rangePx * 0.5);
      enemies.applyMeleeHitbox(
        { x: cx - rangePx / 2, y: cy - rangePx / 2, width: rangePx, height: rangePx },
        {
          rawDamage: dmg.damage,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          label: dmg.label,
          knockbackDirX: Math.cos(aimAngle) < 0 ? -1 : 1,
          knockbackStrength: 10,
          attackerX: originX,
        },
        onEnemyKilled
      );
    }

    if (boss && boss.isActive()) {
      boss.applyMeleeHitbox({
        originX,
        originY,
        aimAngleRad: aimAngle,
        rangePx,
        halfArcRad,
        rawDamage: dmg.rawScaledDamage,
        damageType: dmg.damageType,
        critChance: this.getEffectiveWeaponCritChance(derived.critChance),
        knockbackPx: 110,
      });
    }
  }

  private performDaggerAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): void {
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });
    const baseRangeTiles = weapon.rangeTiles ?? 1.9;
    const rangePx = (attackType === 'special' ? baseRangeTiles + 0.9 : baseRangeTiles) * TILE_SIZE;
    const halfArcRad = attackType === 'special' ? 0.95 : 0.65;
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;

    if (attackType === 'special') {
      player.applyLunge(knockDir, 360, 115);
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 2200;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 210);
      this.spawnPlayerLabel(originX, originY - 14, 'Gölge Çift Kesisi!', '#f8fafc');
    } else {
      this.normalCooldownMs = weapon.attackCooldownMs ?? 190;
    }

    const isAshBlinkDagger = weapon.id === 'dagger_ash_blink';
    const isFire = dmg.damageType === 'fire' || isAshBlinkDagger;
    const statuses: DummyStatusApplication[] = isAshBlinkDagger
      ? [{ id: 'burning', durationMs: 3000, power: 9 }]
      : isFire
        ? [{ id: 'burning', durationMs: 3500, power: 5 }]
        : [];

    player.triggerAttackLean(knockDir, attackType === 'special' ? 0.24 : 0.14);
    player.triggerWeaponSwing(attackType === 'special' ? 185 : 120, 'thrust');
    soundEngine.playSfx('sword_swing');
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 14,
      originY + Math.sin(aimAngle) * 14,
      isFire ? 'fire' : 0xe2e8f0,
      attackType === 'special' ? 8 : 4
    );

    this.combatVfxPool?.spawnSlashArc(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad * 2,
      isFire ? 'fire' : 'physical',
      attackType === 'special' ? 185 : 135
    );

    this.spawnFx({
      kind: 'sword_arc',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: isFire ? 0xf97316 : 0xf8fafc,
      accentColor: isFire ? 0xfef08a : 0x38bdf8,
      durationSec: attackType === 'special' ? 0.19 : 0.12,
    });

    const strikeCount = attackType === 'special' ? 2 : 1;
    let landedHit = false;
    for (let s = 0; s < strikeCount; s += 1) {
      const strikeDmg = s === 0 ? dmg.damage : Math.max(1, Math.round(dmg.damage * 0.72));
      const hit = this.applyMeleeConeToAllTargets(
        originX,
        originY,
        aimAngle,
        rangePx,
        halfArcRad,
        {
          rawDamage: strikeDmg,
          rawScaledForBoss: s === 0 ? dmg.rawScaledDamage : dmg.rawScaledDamage * 0.72,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          critChance: Math.min(0.95, this.getEffectiveWeaponCritChance(derived.critChance) + 0.15),
          label: dmg.label,
          statuses,
          knockbackStrength: attackType === 'special' ? 8 : 4,
          bossKnockbackPx: attackType === 'special' ? 75 : 40,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      if (hit) {
        landedHit = true;
      }
    }

    if (landedHit && (dmg.isCrit || attackType === 'special')) {
      this.onHitstop?.(34, dmg.isCrit ? 0.0024 : 0.0018);
    }
  }

  private performGreatswordAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    projectiles: ProjectilePool | null = null
  ): void {
    const derived = stats.getDerivedStats();
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });
    const baseRangeTiles = weapon.rangeTiles ?? 3.4;
    const rangePx = (attackType === 'special' ? baseRangeTiles + 0.6 : baseRangeTiles) * TILE_SIZE;
    const halfArcRad = attackType === 'special' ? 1.55 : 1.35;
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;

    if (attackType === 'special') {
      player.applyLunge(knockDir, 220, 100);
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 3200;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 420);
      this.spawnPlayerLabel(originX, originY - 14, 'Ağır Şok Darbesi!', '#fbbf24');
    } else {
      this.normalCooldownMs = weapon.attackCooldownMs ?? 560;
    }

    const isLightningGreatsword = dmg.damageType === 'lightning';
    player.triggerAttackLean(knockDir, attackType === 'special' ? 0.3 : 0.24);
    player.triggerWeaponSwing(attackType === 'special' ? 320 : 260, 'slash');
    soundEngine.playSfx(
      isLightningGreatsword
        ? attackType === 'special'
          ? 'thunder_crack'
          : 'electric_zap'
        : 'sword_swing'
    );
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 24,
      originY + Math.sin(aimAngle) * 24,
      isLightningGreatsword ? 'lightning' : attackType === 'special' ? 0xfbbf24 : 0xe2e8f0,
      attackType === 'special' ? 12 : 7
    );

    const gsColor = isLightningGreatsword
      ? 0xfacc15
      : attackType === 'special'
        ? 0xf59e0b
        : 0xcbd5e1;
    const gsAccent = isLightningGreatsword ? 0x67e8f9 : 0xfef08a;

    this.combatVfxPool?.spawnSlashArc(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad * 2,
      isLightningGreatsword ? 'lightning' : dmg.damageType,
      attackType === 'special' ? 280 : 220
    );

    this.spawnFx({
      kind: 'sword_arc',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: gsColor,
      accentColor: gsAccent,
      durationSec: attackType === 'special' ? 0.3 : 0.24,
    });

    if (attackType === 'special') {
      const slamX = originX + Math.cos(aimAngle) * (rangePx * 0.65);
      const slamY = originY + Math.sin(aimAngle) * (rangePx * 0.65);
      if (isLightningGreatsword) {
        this.combatVfxPool?.spawnLightningBolt(slamX, slamY - 120, slamX, slamY + 6, {
          color: 0xfef08a,
          accentColor: 0x67e8f9,
          durationMs: 260,
        });
        this.combatVfxPool?.spawnShockwaveRing(
          slamX,
          slamY,
          3.4 * TILE_SIZE,
          0xfacc15,
          0x67e8f9,
          true,
          300
        );
      } else {
        this.combatVfxPool?.spawnSlamRing(slamX, slamY, 3.1 * TILE_SIZE, dmg.damageType, 300);
      }
      this.spawnFx({
        kind: 'water_wave',
        x: slamX,
        y: slamY,
        angleRad: 0,
        rangePx: 3.1 * TILE_SIZE,
        halfArcRad: Math.PI,
        color: isLightningGreatsword ? 0xfacc15 : 0xf59e0b,
        accentColor: isLightningGreatsword ? 0x67e8f9 : 0xfef08a,
        durationSec: 0.34,
      });
    }

    const gsStatuses: DummyStatusApplication[] = isLightningGreatsword
      ? [
          { id: 'shocked', durationMs: 3500, power: 20 },
          { id: 'knockback', durationMs: 360, power: attackType === 'special' ? 18 : 14 },
        ]
      : [{ id: 'knockback', durationMs: 360, power: attackType === 'special' ? 18 : 14 }];

    const landedHit = this.applyMeleeConeToAllTargets(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad,
      {
        rawDamage: dmg.damage,
        rawScaledForBoss: dmg.rawScaledDamage,
        damageType: dmg.damageType,
        isCrit: dmg.isCrit,
        critChance: this.getEffectiveWeaponCritChance(derived.critChance),
        label: dmg.label,
        statuses: gsStatuses,
        knockbackStrength: attackType === 'special' ? 18 : 14,
        bossKnockbackPx: attackType === 'special' ? 150 : 115,
      },
      dummy,
      enemies,
      onEnemyKilled,
      boss
    );

    // v4.3.0 Kara Uçurum Yarıcı (Efsanevi Büyük Kılıç): geniş delen eter-hiçlik şok dalgası fırlatır
    if (weapon.id === 'greatsword_abyss_rend' && projectiles) {
      const waveSpeed = attackType === 'special' ? 460 : 420;
      const waveDamage = Math.max(
        1,
        Math.round(dmg.damage * (attackType === 'special' ? 0.92 : 0.76))
      );
      const angles = attackType === 'special' ? [-0.2, 0, 0.2] : [0];
      for (let i = 0; i < angles.length; i += 1) {
        const ang = aimAngle + angles[i];
        projectiles.spawn({
          kind: 'abyss_rend_wave',
          x: originX + Math.cos(ang) * 18,
          y: originY + Math.sin(ang) * 18,
          vx: Math.cos(ang) * waveSpeed,
          vy: Math.sin(ang) * waveSpeed,
          damage: waveDamage,
          damageType: 'lightning',
          isCrit: dmg.isCrit,
          label: 'Uçurum Yarık Dalgası',
          pierceCount: 4,
          ttlSec: 0.78,
          statusEffectId: 'shocked',
          statusDurationMs: 4200,
          statusPower: 16,
          knockbackStrength: 16,
        });
      }
    }

    if (landedHit) {
      this.onHitstop?.(attackType === 'special' ? 46 : 36, attackType === 'special' ? 0.0036 : 0.0024);
    }
  }

  private performWarhammerAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null,
    projectiles: ProjectilePool | null = null
  ): void {
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;
    const isLightningHammer = weapon.element === 'lightning';
    const isForgeBreaker = weapon.id === 'hammer_forge_breaker';

    if (attackType === 'special') {
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 3600;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 460);
      this.spawnPlayerLabel(
        originX,
        originY - 14,
        isLightningHammer ? 'Gök Gürültüsü Ezişi!' : 'Sismik Eziş!',
        isLightningHammer ? '#facc15' : '#a3e635'
      );
    } else {
      this.normalCooldownMs = weapon.attackCooldownMs ?? 620;
    }

    player.triggerAttackLean(knockDir, 0.28);
    player.triggerWeaponSwing(attackType === 'special' ? 320 : 270, 'slash');
    soundEngine.playSfx(
      isLightningHammer ? (attackType === 'special' ? 'thunder_crack' : 'electric_zap') : 'mine_hit'
    );

    if (attackType === 'special') {
      const impactX = originX + Math.cos(aimAngle) * (2.2 * TILE_SIZE);
      const impactY = originY + Math.sin(aimAngle) * (1.2 * TILE_SIZE) + 6;
      const radiusPx = 4.0 * TILE_SIZE;
      if (isLightningHammer) {
        this.combatVfxPool?.spawnShockwaveRing(
          impactX,
          impactY,
          radiusPx,
          0xfacc15,
          0x38bdf8,
          true,
          360
        );
        this.combatVfxPool?.spawnLightningBolt(
          impactX,
          impactY - 128,
          impactX,
          impactY + 4,
          { color: 0xfde047, accentColor: 0x38bdf8, durationMs: 280 }
        );
        this.spawnFx({
          kind: 'water_wave',
          x: impactX,
          y: impactY,
          angleRad: 0,
          rangePx: radiusPx,
          halfArcRad: Math.PI,
          color: 0xfacc15,
          accentColor: 0x38bdf8,
          durationSec: 0.36,
        });
        this.particlePool?.emitCombatSparks(impactX, impactY, 'lightning', 16);
      } else {
        this.combatVfxPool?.spawnSlamRing(impactX, impactY, radiusPx, 'earth', 340);
        this.spawnFx({
          kind: 'stone_spikes',
          x: impactX,
          y: impactY,
          angleRad: 0,
          rangePx: radiusPx,
          halfArcRad: Math.PI,
          color: 0x78716c,
          accentColor: 0xa3e635,
          durationSec: 0.44,
        });
        this.spawnFx({
          kind: 'water_wave',
          x: impactX,
          y: impactY,
          angleRad: 0,
          rangePx: radiusPx,
          halfArcRad: Math.PI,
          color: 0x84cc16,
          accentColor: 0xd9f99d,
          durationSec: 0.36,
        });
        this.particlePool?.emitCombatSparks(impactX, impactY, 'earth', 14);
      }
      const hit = this.applyAreaSpellToAllTargets(
        impactX,
        impactY,
        originX,
        radiusPx,
        {
          rawDamage: dmg.damage,
          damageType: dmg.damageType,
          isCrit: dmg.isCrit,
          label: dmg.label,
          statuses: isLightningHammer
            ? [
                { id: 'shocked', durationMs: 3600, power: 25 },
                { id: 'stunned', durationMs: 1350, power: 1 },
                { id: 'knockback', durationMs: 360, power: 16 },
              ]
            : [
                { id: 'stunned', durationMs: 1350, power: 1 },
                { id: 'knockback', durationMs: 360, power: 16 },
              ],
          knockbackStrength: 16,
        },
        dummy,
        enemies,
        onEnemyKilled,
        boss
      );
      if (hit) {
        this.onHitstop?.(48, 0.004);
      }
      return;
    }

    const rangePx = (weapon.rangeTiles ?? 2.9) * TILE_SIZE;
    const halfArcRad = 1.15;
    this.combatVfxPool?.spawnSlashArc(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad * 2,
      isLightningHammer ? 'lightning' : 'earth',
      230
    );
    if (isLightningHammer) {
      this.combatVfxPool?.spawnLightningBolt(
        originX,
        originY,
        originX + Math.cos(aimAngle) * rangePx,
        originY + Math.sin(aimAngle) * rangePx,
        { color: 0xfde047, accentColor: 0x38bdf8, durationMs: 190 }
      );
    }
    this.spawnFx({
      kind: 'sword_arc',
      x: originX,
      y: originY,
      angleRad: aimAngle,
      rangePx,
      halfArcRad,
      color: isLightningHammer ? 0xfacc15 : 0x84cc16,
      accentColor: isLightningHammer ? 0x38bdf8 : 0xd9f99d,
      durationSec: 0.25,
    });
    this.particlePool?.emitCombatSparks(
      originX + Math.cos(aimAngle) * 20,
      originY + Math.sin(aimAngle) * 20,
      isLightningHammer ? 'lightning' : 'earth',
      8
    );

    const landedHit = this.applyMeleeConeToAllTargets(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad,
      {
        rawDamage: dmg.damage,
        rawScaledForBoss: dmg.rawScaledDamage,
        damageType: dmg.damageType,
        isCrit: dmg.isCrit,
        critChance: this.getEffectiveWeaponCritChance(derived.critChance),
        label: dmg.label,
        statuses: isForgeBreaker
          ? [
              { id: 'burning', durationMs: 4200, power: 8 },
              { id: 'stunned', durationMs: 900, power: 1 },
            ]
          : isLightningHammer
            ? [
                { id: 'shocked', durationMs: 3000, power: 22 },
                { id: 'stunned', durationMs: 850, power: 1 },
              ]
            : [{ id: 'stunned', durationMs: 900, power: 1 }],
        knockbackStrength: isForgeBreaker ? 18 : 14,
        bossKnockbackPx: isForgeBreaker ? 150 : 120,
      },
      dummy,
      enemies,
      onEnemyKilled,
      boss
    );
    // v4.4.0 Döküm Kıran Çekiç: her darbede yerden çift alev şok dalgası fırlatır
    if (isForgeBreaker && projectiles) {
      const waveDmg = Math.max(1, Math.round(dmg.damage * 0.55));
      for (const offset of [-0.22, 0.22]) {
        const ang = aimAngle + offset;
        projectiles.spawn({
          kind: 'magma_bolt',
          x: originX + Math.cos(ang) * 16,
          y: originY + Math.sin(ang) * 16,
          vx: Math.cos(ang) * 320,
          vy: Math.sin(ang) * 320,
          damage: waveDmg,
          damageType: 'fire',
          isCrit: dmg.isCrit,
          label: 'Alev Şok Dalgası',
          pierceCount: 1,
          ttlSec: 0.55,
          statusEffectId: 'burning',
          statusDurationMs: 3800,
          statusPower: 7,
          knockbackStrength: 12,
        });
      }
    }
    if (landedHit) {
      this.onHitstop?.(40, 0.003);
    }
  }

  private fireCrossbowNormal(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null
  ): void {
    this.normalCooldownMs = weapon.attackCooldownMs ?? 520;
    if (!projectiles) {
      return;
    }
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'normal', derived });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
    const isAstralPrism = weapon.id === 'rifle_astral_prism';
    const speed = isAstralPrism ? 590 : 560;
    soundEngine.playSfx(isAstralPrism ? 'electric_zap' : 'bow_shot');
    projectiles.spawn({
      kind: isAstralPrism ? 'astral_prism_shot' : 'crossbow_bolt',
      x: originX + Math.cos(aimAngle) * 10,
      y: originY + Math.sin(aimAngle) * 10,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      damage: ench.damage,
      damageType: isAstralPrism ? 'lightning' : dmg.damageType,
      isCrit: dmg.isCrit,
      label: isAstralPrism ? 'Astral Prizma Işını' : dmg.label,
      piercing: !isAstralPrism,
      pierceCount: isAstralPrism ? 4 : 0,
      knockbackStrength: 8,
      statusEffectId: ench.statusEffectId ?? (isAstralPrism ? 'shocked' : null),
      statusDurationMs: ench.statusEffectId ? ench.statusDurationMs : isAstralPrism ? 3200 : 0,
      statusPower: ench.statusEffectId ? ench.statusPower : isAstralPrism ? 20 : 0,
      secondaryStatusEffectId: ench.secondaryStatusEffectId,
      secondaryStatusDurationMs: ench.secondaryStatusDurationMs,
      secondaryStatusPower: ench.secondaryStatusPower,
      vampiricHealHp: ench.vampiricHealHp,
    });
  }

  private fireCrossbowSpecial(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    stats: CharacterStatsSystem,
    projectiles: ProjectilePool | null
  ): void {
    this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 3000;
    this.specialCooldownMs = this.specialCooldownTotalMs;
    this.normalCooldownMs = Math.max(this.normalCooldownMs, 340);
    if (!projectiles) {
      return;
    }
    const derived = this.getCombatDerivedStats(stats);
    const dmg = computeWeaponAttackDamage({ weapon, attackType: 'special', derived });
    const ench = this.getWeaponEnchantProjectileFields(dmg.damage);
    const isAstralPrism = weapon.id === 'rifle_astral_prism';
    const speed = isAstralPrism ? 580 : 540;
    const spreadAngles = [-0.14, 0, 0.14];
    soundEngine.playSfx(isAstralPrism ? 'electric_zap' : 'bow_shot');
    for (const offset of spreadAngles) {
      const a = aimAngle + offset;
      projectiles.spawn({
        kind: isAstralPrism ? 'astral_prism_shot' : 'crossbow_bolt',
        x: originX + Math.cos(a) * 10,
        y: originY + Math.sin(a) * 10,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        damage: ench.damage,
        damageType: isAstralPrism ? 'lightning' : dmg.damageType,
        isCrit: dmg.isCrit,
        label: isAstralPrism ? 'Astral Prizma Işını' : dmg.label,
        piercing: !isAstralPrism,
        pierceCount: isAstralPrism ? 4 : 0,
        knockbackStrength: 7,
        statusEffectId: ench.statusEffectId ?? (isAstralPrism ? 'shocked' : null),
        statusDurationMs: ench.statusEffectId ? ench.statusDurationMs : isAstralPrism ? 3200 : 0,
        statusPower: ench.statusEffectId ? ench.statusPower : isAstralPrism ? 20 : 0,
        secondaryStatusEffectId: ench.secondaryStatusEffectId,
        secondaryStatusDurationMs: ench.secondaryStatusDurationMs,
        secondaryStatusPower: ench.secondaryStatusPower,
        vampiricHealHp: ench.vampiricHealHp,
      });
    }
  }

  private performSpellbookAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    weapon: ItemData,
    attackType: 'normal' | 'special',
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): boolean {
    const manaCost = attackType === 'special' ? (weapon.specialManaCost ?? 16) : 6;
    if (!stats.spendMana(manaCost)) {
      this.spawnPlayerLabel(originX, originY - 12, 'Yetersiz Mana!', '#60a5fa');
      eventBus.emit('hud:notice', {
        message: `${weapon.name} için ${manaCost} Mana gerekiyor.`,
        tone: 'warning',
      });
      return false;
    }

    if (attackType === 'special') {
      this.specialCooldownTotalMs = weapon.specialCooldownMs ?? 3200;
      this.specialCooldownMs = this.specialCooldownTotalMs;
      this.normalCooldownMs = Math.max(this.normalCooldownMs, 300);
      this.spawnPlayerLabel(originX, originY - 14, 'Gelgit Halkası!', '#22d3ee');
    } else {
      this.normalCooldownMs = weapon.attackCooldownMs ?? 360;
    }

    const derived = stats.getDerivedStats();
    const dmg = computeWeaponAttackDamage({ weapon, attackType, derived });
    const center = this.resolveGroundSpellPoint(originX, originY, aimAngle, dummy);
    const radiusPx = (attackType === 'special' ? 4.2 : 2.5) * TILE_SIZE;
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;

    player.triggerAttackLean(knockDir, 0.14);
    player.triggerWeaponSwing(attackType === 'special' ? 240 : 165, 'slash');
    soundEngine.playSfx('spell_cast');

    this.spawnFx({
      kind: 'water_wave',
      x: center.x,
      y: center.y,
      angleRad: 0,
      rangePx: radiusPx,
      halfArcRad: Math.PI,
      color: 0x06b6d4,
      accentColor: 0xbae6fd,
      durationSec: attackType === 'special' ? 0.42 : 0.28,
    });
    this.particlePool?.emitCombatSparks(center.x, center.y, 'water', attackType === 'special' ? 14 : 8);

    const baseStatuses: DummyStatusApplication[] =
      attackType === 'special'
        ? [
            { id: 'wet', durationMs: 5500, power: 22 },
            { id: 'slow', durationMs: 3000, power: 30 },
          ]
        : [{ id: 'wet', durationMs: 4500, power: 18 }];
    const statuses = this.applyWeaponEnchantStatuses(baseStatuses);
    const effectiveDmg = this.applyWeaponEnchantDamage(dmg.damage);

    const hitAny = this.applyAreaSpellToAllTargets(
      center.x,
      center.y,
      originX,
      radiusPx,
      {
        rawDamage: effectiveDmg,
        damageType: dmg.damageType,
        isCrit: dmg.isCrit,
        label: dmg.label,
        statuses,
        knockbackStrength: attackType === 'special' ? 10 : 5,
      },
      dummy,
      enemies,
      onEnemyKilled,
      boss
    );
    if (hitAny && this.activeWeaponEnchantId === 'vampiric') {
      this.tryTriggerVampiricHeal('spellbook_hit');
    }
    return true;
  }

  private applyMeleeConeToAllTargets(
    originX: number,
    originY: number,
    aimAngle: number,
    rangePx: number,
    halfArcRad: number,
    payload: {
      readonly rawDamage: number;
      readonly rawScaledForBoss: number;
      readonly damageType: DamageType;
      readonly isCrit: boolean;
      readonly critChance: number;
      readonly label: string;
      readonly statuses: readonly DummyStatusApplication[];
      readonly knockbackStrength: number;
      readonly bossKnockbackPx: number;
      readonly applyWeaponEnchants?: boolean;
    },
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): boolean {
    const applyEnchants = payload.applyWeaponEnchants !== false;
    const effectiveRawDmg = applyEnchants
      ? this.applyWeaponEnchantDamage(payload.rawDamage)
      : payload.rawDamage;
    const effectiveBossRawDmg = applyEnchants
      ? this.applyWeaponEnchantDamage(payload.rawScaledForBoss)
      : payload.rawScaledForBoss;
    const effectiveStatuses = applyEnchants
      ? this.applyWeaponEnchantStatuses(payload.statuses)
      : payload.statuses;

    let landedHit = false;
    const knockDir: -1 | 1 = Math.cos(aimAngle) < 0 ? -1 : 1;

    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      if (
        isTargetInMeleeHitbox(
          originX,
          originY,
          aimAngle,
          rangePx,
          halfArcRad,
          targetPos.x,
          targetPos.y,
          10
        )
      ) {
        dummy.receiveAttack({
          rawDamage: effectiveRawDmg,
          damageType: payload.damageType,
          isCrit: payload.isCrit,
          label: payload.label,
          statuses: effectiveStatuses,
          knockbackDirX: knockDir,
          knockbackStrength: payload.knockbackStrength,
        });
        landedHit = true;
        if (applyEnchants && this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('training_dummy');
        }
      }
    }

    if (enemies && onEnemyKilled) {
      const cx = originX + Math.cos(aimAngle) * (rangePx * 0.55);
      const cy = originY + Math.sin(aimAngle) * (rangePx * 0.55);
      const box = rangePx * 1.15;
      const hitCount = enemies.applyMeleeHitbox(
        { x: cx - box / 2, y: cy - box / 2, width: box, height: box },
        {
          rawDamage: effectiveRawDmg,
          damageType: payload.damageType,
          isCrit: payload.isCrit,
          label: payload.label,
          statuses: effectiveStatuses,
          knockbackDirX: knockDir,
          knockbackStrength: payload.knockbackStrength,
          attackerX: originX,
        },
        onEnemyKilled
      );
      if (hitCount > 0) {
        landedHit = true;
        if (applyEnchants && this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('enemy_melee');
        }
      }
    }

    if (boss && boss.isActive()) {
      const primaryStatus = effectiveStatuses[0];
      const hitBoss = boss.applyMeleeHitbox({
        originX,
        originY,
        aimAngleRad: aimAngle,
        rangePx,
        halfArcRad,
        rawDamage: effectiveBossRawDmg,
        damageType: payload.damageType,
        critChance: payload.critChance,
        knockbackPx: payload.bossKnockbackPx,
        statusEffectId: primaryStatus?.id,
        statusDurationMs: primaryStatus?.durationMs,
        statusPower: primaryStatus?.power,
      });
      if (hitBoss) {
        landedHit = true;
        if (applyEnchants && this.activeWeaponEnchantId === 'vampiric') {
          this.tryTriggerVampiricHeal('boss');
        }
      }
    }

    if (payload.damageType !== 'physical') {
      const strikeX = originX + Math.cos(aimAngle) * (rangePx * 0.65);
      const strikeY = originY + Math.sin(aimAngle) * (rangePx * 0.65);
      this.onElementalStrikeAt?.(strikeX, strikeY, Math.max(28, rangePx * 0.85), payload.damageType);
    }

    return landedHit;
  }

  private performToolMeleeAttack(
    originX: number,
    originY: number,
    aimAngle: number,
    profile: ToolMeleeProfile,
    isFreshClick: boolean,
    player: PlayerController,
    stats: CharacterStatsSystem,
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): boolean {
    const derived = stats.getDerivedStats();
    const atk = computeToolMeleeAttackDamage(profile, derived);
    this.normalCooldownMs = profile.cooldownMs;

    const hitTarget = this.applyMeleeConeToAllTargets(
      originX,
      originY,
      aimAngle,
      profile.rangePx,
      profile.halfArcRad,
      {
        rawDamage: atk.damage,
        rawScaledForBoss: atk.rawScaledDamage,
        damageType: 'physical',
        isCrit: atk.isCrit,
        critChance: Math.min(0.5, derived.critChance * 0.5),
        label: atk.label,
        statuses: [],
        knockbackStrength: profile.knockbackStrength,
        bossKnockbackPx: 6,
        applyWeaponEnchants: false,
      },
      dummy,
      enemies,
      onEnemyKilled,
      boss
    );

    if (hitTarget || isFreshClick) {
      player.triggerWeaponSwing(150, 'slash');
      const accentHex = profile.toolRole === 'axe' ? 0xf59e0b : 0x94a3b8;
      this.spawnFx({
        kind: 'sword_arc',
        x: originX,
        y: originY,
        angleRad: aimAngle,
        rangePx: profile.rangePx,
        halfArcRad: profile.halfArcRad,
        color: 0xe2e8f0,
        accentColor: accentHex,
        durationSec: 0.14,
      });
      if (hitTarget) {
        soundEngine.playSfx('sword_swing');
        this.onHitstop?.(24, 0.002);
        this.particlePool?.emitCombatSparks(
          originX + Math.cos(aimAngle) * (profile.rangePx * 0.7),
          originY + Math.sin(aimAngle) * (profile.rangePx * 0.7),
          'earth',
          5
        );
      }
    }

    return hitTarget;
  }

  private applyDirectionalSpellCone(
    originX: number,
    originY: number,
    aimAngle: number,
    rangePx: number,
    halfArcRad: number,
    payload: {
      readonly rawDamage: number;
      readonly damageType: DamageType;
      readonly isCrit: boolean;
      readonly label: string;
      readonly statuses: readonly DummyStatusApplication[];
      readonly knockbackStrength: number;
    },
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): boolean {
    return this.applyMeleeConeToAllTargets(
      originX,
      originY,
      aimAngle,
      rangePx,
      halfArcRad,
      {
        rawDamage: payload.rawDamage,
        rawScaledForBoss: payload.rawDamage,
        damageType: payload.damageType,
        isCrit: payload.isCrit,
        critChance: 0,
        label: payload.label,
        statuses: payload.statuses,
        knockbackStrength: payload.knockbackStrength,
        bossKnockbackPx: payload.knockbackStrength * 8,
        applyWeaponEnchants: false,
      },
      dummy,
      enemies,
      onEnemyKilled,
      boss
    );
  }

  private applyAreaSpellToAllTargets(
    centerX: number,
    centerY: number,
    originX: number,
    radiusPx: number,
    payload: {
      readonly rawDamage: number;
      readonly damageType: DamageType;
      readonly isCrit: boolean;
      readonly label: string;
      readonly statuses: readonly DummyStatusApplication[];
      readonly knockbackStrength: number;
    },
    dummy: TrainingDummy | null,
    enemies: EnemyPool | null,
    onEnemyKilled?: (ev: EnemyKilledEvent) => void,
    boss: BossEntity | null = null
  ): boolean {
    let hitAny = false;
    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      if (Math.hypot(targetPos.x - centerX, targetPos.y - centerY) <= radiusPx + 14) {
        dummy.receiveAttack({
          rawDamage: payload.rawDamage,
          damageType: payload.damageType,
          isCrit: payload.isCrit,
          label: payload.label,
          statuses: payload.statuses,
          knockbackDirX: targetPos.x < originX ? -1 : 1,
          knockbackStrength: payload.knockbackStrength,
        });
        hitAny = true;
      }
    }

    if (enemies && onEnemyKilled) {
      const hitCount = enemies.applyAreaBurst(
        centerX,
        centerY,
        radiusPx,
        {
          rawDamage: payload.rawDamage,
          damageType: payload.damageType,
          isCrit: payload.isCrit,
          label: payload.label,
          statuses: payload.statuses,
          knockbackStrength: payload.knockbackStrength,
        },
        onEnemyKilled
      );
      if (hitCount > 0) {
        hitAny = true;
      }
    }

    if (boss && boss.isActive()) {
      const primaryStatus = payload.statuses[0];
      const hitBoss = boss.applyAreaBurst({
        centerX,
        centerY,
        radiusPx,
        rawDamage: payload.rawDamage,
        damageType: payload.damageType,
        critChance: 0,
        statusEffectId: primaryStatus?.id,
        statusDurationMs: primaryStatus?.durationMs,
        statusPower: primaryStatus?.power,
      });
      if (hitBoss) {
        hitAny = true;
      }
    }

    return hitAny;
  }

  private resolveGroundSpellPoint(
    originX: number,
    originY: number,
    aimAngle: number,
    dummy: TrainingDummy | null
  ): { readonly x: number; readonly y: number } {
    const maxDist = 7 * TILE_SIZE;

    if (this.hasPointer) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const gameX = ((this.pointerClientX - rect.left) / rect.width) * this.scene.scale.width;
        const gameY = ((this.pointerClientY - rect.top) / rect.height) * this.scene.scale.height;
        const worldPt = this.scene.cameras.main.getWorldPoint(gameX, gameY);
        const dx = worldPt.x - originX;
        const dy = worldPt.y - originY;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const clamped = Math.min(maxDist, dist);
          return {
            x: originX + (dx / dist) * clamped,
            y: originY + (dy / dist) * clamped,
          };
        }
      }
    }

    if (dummy && dummy.isActive()) {
      const targetPos = dummy.getPosition();
      const dist = Math.hypot(targetPos.x - originX, targetPos.y - originY);
      if (dist <= maxDist) {
        return { x: targetPos.x, y: targetPos.y + 4 };
      }
    }

    return {
      x: originX + Math.cos(aimAngle) * (3.5 * TILE_SIZE),
      y: originY + 6,
    };
  }

  private recordTouchWorldAim(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const gameX = ((clientX - rect.left) / rect.width) * this.scene.scale.width;
    const gameY = ((clientY - rect.top) / rect.height) * this.scene.scale.height;
    const worldPt = this.scene.cameras.main.getWorldPoint(gameX, gameY);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    virtualInputBridge.setWorldAim(worldPt.x, worldPt.y, nowMs);
  }

  private resolveAimAngle(originX: number, originY: number, facing: 'left' | 'right'): number {
    if (virtualInputBridge.isAimStickActive() && this.activeTouchPointerId === null) {
      return resolveAimStickDirection(
        {
          aimX: virtualInputBridge.aimStickDirX,
          aimY: virtualInputBridge.aimStickDirY,
          angleRad: virtualInputBridge.aimStickAngleRad,
          magnitude: virtualInputBridge.aimStickMagnitude,
          inDeadzone: virtualInputBridge.aimStickInDeadzone,
        },
        facing
      ).angleRad;
    }
    if (virtualInputBridge.activeInputMode === 'touch' && this.activeTouchPointerId === null) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const recentAim = virtualInputBridge.getRecentWorldAim(nowMs, 3500);
      if (recentAim) {
        const dx = recentAim.x - originX;
        const dy = recentAim.y - originY;
        if (dx * dx + dy * dy >= 4) {
          return Math.atan2(dy, dx);
        }
      }
      return facing === 'left' ? Math.PI : 0;
    }
    if (!this.hasPointer) {
      return facing === 'left' ? Math.PI : 0;
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return facing === 'left' ? Math.PI : 0;
    }
    const gameX = ((this.pointerClientX - rect.left) / rect.width) * this.scene.scale.width;
    const gameY = ((this.pointerClientY - rect.top) / rect.height) * this.scene.scale.height;
    const worldPt = this.scene.cameras.main.getWorldPoint(gameX, gameY);
    const dx = worldPt.x - originX;
    const dy = worldPt.y - originY;
    if (dx * dx + dy * dy < 4) {
      return facing === 'left' ? Math.PI : 0;
    }
    return Math.atan2(dy, dx);
  }

  private drawPlayerCombatOverlays(
    originX: number,
    originY: number,
    aimAngle: number,
    showAimStickRay = false
  ): void {
    this.hudOverlayGraphics.clear();

    // v4.7.2: Crisp pixel-art dashed aim direction ray when dragging the SALDIR aim stick with a weapon
    if (showAimStickRay) {
      const cosA = Math.cos(aimAngle);
      const sinA = Math.sin(aimAngle);
      for (let dist = 14; dist <= 68; dist += 6) {
        const sx = Math.round(originX + cosA * dist) - 1;
        const sy = Math.round(originY + sinA * dist) - 1;
        this.hudOverlayGraphics.fillStyle(0x0b0f19, 0.65);
        this.hudOverlayGraphics.fillRect(sx - 1, sy - 1, 4, 4);
        this.hudOverlayGraphics.fillStyle(0xfbbf24, 0.88);
        this.hudOverlayGraphics.fillRect(sx, sy, 2, 2);
      }
      const tipX = Math.round(originX + cosA * 74);
      const tipY = Math.round(originY + sinA * 74);
      this.hudOverlayGraphics.fillStyle(0x0b0f19, 0.78);
      this.hudOverlayGraphics.fillRect(tipX - 3, tipY - 3, 6, 6);
      this.hudOverlayGraphics.fillStyle(0xfef08a, 0.96);
      this.hudOverlayGraphics.fillRect(tipX - 2, tipY - 2, 4, 4);
    }

    if (this.bowCharging) {
      const ratio = computeBowChargeRatio(this.bowChargeMs);
      const barW = 20;
      const barH = 3;
      const bx = Math.round(originX - barW / 2);
      const by = Math.round(originY - 14);
      this.hudOverlayGraphics.fillStyle(0x090d16, 0.85);
      this.hudOverlayGraphics.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const fillColor = ratio >= 0.85 ? 0xfbbf24 : 0x38bdf8;
      this.hudOverlayGraphics.fillStyle(fillColor, 0.95);
      this.hudOverlayGraphics.fillRect(bx, by, Math.max(1, Math.round(barW * ratio)), barH);
    }

    if (this.shieldState.isBlocking) {
      const isParry = this.shieldState.isParryWindow;
      const color = isParry ? 0xfef08a : 0x38bdf8;
      const alpha = isParry ? 0.95 : 0.72;
      const radius = 12;
      this.hudOverlayGraphics.lineStyle(isParry ? 3 : 2, color, alpha);
      this.hudOverlayGraphics.beginPath();
      this.hudOverlayGraphics.arc(
        originX,
        originY,
        radius,
        aimAngle - 0.95,
        aimAngle + 0.95,
        false
      );
      this.hudOverlayGraphics.strokePath();

      if (isParry) {
        this.hudOverlayGraphics.fillStyle(0xfef08a, 0.16);
        this.hudOverlayGraphics.fillCircle(originX, originY, radius);
      }
    }
  }

  private spawnFx(config: Omit<SlashArcFx, 'active' | 'ageSec'>): void {
    let chosen = this.activeFx[0];
    for (let i = 0; i < this.activeFx.length; i += 1) {
      if (!this.activeFx[i].active) {
        chosen = this.activeFx[i];
        break;
      }
    }
    chosen.active = true;
    chosen.kind = config.kind;
    chosen.x = config.x;
    chosen.y = config.y;
    chosen.angleRad = config.angleRad;
    chosen.rangePx = config.rangePx;
    chosen.halfArcRad = config.halfArcRad;
    chosen.color = config.color;
    chosen.accentColor = config.accentColor;
    chosen.ageSec = 0;
    chosen.durationSec = config.durationSec;
  }

  private updateCombatGraphics(dtSec: number): void {
    this.combatGraphics.clear();

    for (let i = 0; i < this.activeFx.length; i += 1) {
      const fx = this.activeFx[i];
      if (!fx.active) {
        continue;
      }
      fx.ageSec += dtSec;
      const progress = fx.ageSec / fx.durationSec;
      if (progress >= 1) {
        fx.active = false;
        continue;
      }

      const alpha = Math.max(0, 1 - progress);

      if (fx.kind === 'sword_arc' || fx.kind === 'shield_bash') {
        const outerR = fx.rangePx * (0.78 + progress * 0.22);
        const startA = fx.angleRad - fx.halfArcRad;
        const endA = fx.angleRad + fx.halfArcRad;

        this.combatGraphics.lineStyle(fx.kind === 'sword_arc' ? 3 : 4, fx.color, alpha * 0.92);
        this.combatGraphics.beginPath();
        this.combatGraphics.arc(fx.x, fx.y, outerR, startA, endA, false);
        this.combatGraphics.strokePath();

        this.combatGraphics.lineStyle(1.5, fx.accentColor, alpha * 0.7);
        this.combatGraphics.beginPath();
        this.combatGraphics.arc(fx.x, fx.y, outerR * 0.72, startA + 0.15, endA - 0.15, false);
        this.combatGraphics.strokePath();
      } else if (fx.kind === 'spear_thrust') {
        const reach = fx.rangePx * (0.35 + Math.min(1, progress * 2.2) * 0.65);
        const endX = fx.x + Math.cos(fx.angleRad) * reach;
        const endY = fx.y + Math.sin(fx.angleRad) * reach;
        const perpX = -Math.sin(fx.angleRad);
        const perpY = Math.cos(fx.angleRad);

        this.combatGraphics.lineStyle(3, fx.color, alpha * 0.92);
        this.combatGraphics.beginPath();
        this.combatGraphics.moveTo(fx.x, fx.y);
        this.combatGraphics.lineTo(endX, endY);
        this.combatGraphics.strokePath();

        const backX = endX - Math.cos(fx.angleRad) * 9;
        const backY = endY - Math.sin(fx.angleRad) * 9;
        this.combatGraphics.lineStyle(2, fx.accentColor, alpha * 0.95);
        this.combatGraphics.beginPath();
        this.combatGraphics.moveTo(backX + perpX * 4, backY + perpY * 4);
        this.combatGraphics.lineTo(endX, endY);
        this.combatGraphics.lineTo(backX - perpX * 4, backY - perpY * 4);
        this.combatGraphics.strokePath();
      } else if (fx.kind === 'parry_ring') {
        const r = 8 + fx.rangePx * progress;
        this.combatGraphics.lineStyle(2.5, fx.color, alpha);
        this.combatGraphics.strokeCircle(fx.x, fx.y, r);
      } else if (fx.kind === 'water_wave') {
        const r = 10 + (fx.rangePx - 10) * progress;
        this.combatGraphics.fillStyle(fx.color, alpha * 0.16);
        this.combatGraphics.fillCircle(fx.x, fx.y, r);
        this.combatGraphics.lineStyle(2.5, fx.accentColor, alpha * 0.92);
        this.combatGraphics.strokeCircle(fx.x, fx.y, r);
      } else if (fx.kind === 'stone_spikes') {
        // 3 rising stone spike triangles centered on burst point
        const rise = Math.sin(Math.min(1, progress * 1.4) * Math.PI * 0.5);
        const offsets = [-14, 0, 14];
        const heights = [16, 23, 15];
        for (let k = 0; k < offsets.length; k += 1) {
          const sx = fx.x + offsets[k];
          const baseY = fx.y + 8;
          const tipY = baseY - heights[k] * rise;
          this.combatGraphics.fillStyle(fx.color, alpha * 0.92);
          this.combatGraphics.fillTriangle(sx - 5, baseY, sx + 5, baseY, sx, tipY);
          this.combatGraphics.lineStyle(1.5, fx.accentColor, alpha);
          this.combatGraphics.strokeTriangle(sx - 5, baseY, sx + 5, baseY, sx, tipY);
        }
      } else if (fx.kind === 'directional_wave') {
        const travel = 0.25 + progress * 0.75;
        const r = fx.rangePx * travel;
        const startA = fx.angleRad - fx.halfArcRad;
        const endA = fx.angleRad + fx.halfArcRad;
        this.combatGraphics.lineStyle(6, fx.color, alpha * 0.85);
        this.combatGraphics.beginPath();
        this.combatGraphics.arc(fx.x, fx.y, r, startA, endA, false);
        this.combatGraphics.strokePath();
        this.combatGraphics.lineStyle(2.5, fx.accentColor, alpha * 0.95);
        this.combatGraphics.beginPath();
        this.combatGraphics.arc(fx.x, fx.y, r * 0.84, startA + 0.08, endA - 0.08, false);
        this.combatGraphics.strokePath();
      } else if (fx.kind === 'rock_wall') {
        // Temporary 4s glowing stone energy barrier (pure visual FX, no WorldData mutation)
        const fade = progress > 0.82 ? Math.max(0, (1 - progress) / 0.18) : 1;
        const rise = Math.min(1, progress * 12);
        const wallH = Math.round(fx.rangePx * rise);
        const wallW = 14;
        const bx = Math.round(fx.x - wallW / 2);
        const by = Math.round(fx.y + 10 - wallH);
        this.combatGraphics.fillStyle(fx.color, 0.88 * fade);
        this.combatGraphics.fillRoundedRect(bx, by, wallW, wallH, 3);
        this.combatGraphics.lineStyle(2, fx.accentColor, 0.92 * fade);
        this.combatGraphics.strokeRoundedRect(bx, by, wallW, wallH, 3);
        this.combatGraphics.fillStyle(fx.accentColor, 0.4 * fade);
        this.combatGraphics.fillRect(bx + 4, by + 4, 6, Math.max(2, wallH - 8));
      }
    }
  }

  private spawnPlayerLabel(x: number, y: number, message: string, color: string): void {
    if (this.floatingTextPool) {
      const isHeal = message.startsWith('+') || color === '#4ade80' || color === '#86efac';
      const isCrit = message.includes('PARRY') || message.includes('KRİT');
      this.floatingTextPool.spawn(
        x,
        y,
        message,
        color,
        isHeal ? 'heal' : isCrit ? 'crit' : 'label'
      );
      return;
    }
    let chosen = this.playerLabels[0];
    let maxAge = -1;
    for (let i = 0; i < this.playerLabels.length; i += 1) {
      if (!this.playerLabels[i].active) {
        chosen = this.playerLabels[i];
        break;
      }
      if (this.playerLabels[i].ageSec > maxAge) {
        maxAge = this.playerLabels[i].ageSec;
        chosen = this.playerLabels[i];
      }
    }
    chosen.active = true;
    chosen.ageSec = 0;
    chosen.ttlSec = 1.05;
    chosen.vy = -22;
    chosen.text.setText(message);
    chosen.text.setColor(color);
    chosen.text.setAlpha(1);
    chosen.text.setPosition(Math.round(x), Math.round(y));
    chosen.text.setVisible(true);
  }

  private updatePlayerLabels(dtSec: number): void {
    for (let i = 0; i < this.playerLabels.length; i += 1) {
      const entry = this.playerLabels[i];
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

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.combatGraphics.destroy();
    this.hudOverlayGraphics.destroy();
    for (let i = 0; i < this.playerLabels.length; i += 1) {
      this.playerLabels[i].text.destroy();
    }
    this.playerLabels.length = 0;
  }
}
