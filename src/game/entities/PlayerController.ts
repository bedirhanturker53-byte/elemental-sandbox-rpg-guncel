import Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry, type AssetKey } from '../../assets/AssetRegistry';
import { itemIconOverrideLoader } from '../art/ItemIconOverrideLoader';
import {
  computeAspectFitWorldScale,
  HELD_ITEM_OVERRIDE_MAX_WORLD_PX,
} from '../art/ItemIconOverrideManifest';
import {
  bakeHeroLoadoutTextures,
  destroyHeroLoadoutTextures,
} from '../../assets/heroSpriteRenderer';
import { soundEngine } from '../../audio/SoundEngine';
import type { KeyBindings } from '../../core/EventBus';
import { isBlockSolid } from '../../data/BlockRegistry';
import type { AccessoryAbilities, GraphicsQuality, WeaponType } from '../../data/types';
import { DEFAULT_KEY_BINDINGS } from '../../core/SettingsManager';
import {
  DEFAULT_ACCESSORY_ABILITIES,
  DOUBLE_JUMP_VY,
  HARPY_GLIDE_MAX_FALL_SPEED,
  INITIAL_SPRINT_STATE,
  stepSprintState,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
  WALL_SLIDE_MAX_VY,
  type SprintRuntimeState,
} from '../../systems/accessoryAbilityLogic';
import { stepMountFlightFuel } from '../../systems/companionMountLogic';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import {
  createInitialDashState,
  DASH_SPEED_PX_PER_SEC,
  SHIELD_MOVE_SPEED_MULTIPLIER,
  stepDashState,
  triggerDashState,
  type DashRuntimeState,
} from '../../systems/combatActionLogic';
import { virtualInputBridge } from '../../systems/VirtualInputBridge';
import {
  advanceAnimFrame,
  formatPlayerAnimTelemetry,
  PLAYER_ANIM_FRAME_COUNTS,
  PLAYER_ANIM_FRAME_DURATION_MS,
  resolvePlayerAnimState,
  type PlayerAnimState,
} from '../animationLogic';
import {
  cancelGrapplingHook,
  createIdleGrappleState,
  findOverlappingClimbableTile,
  launchGrapplingHook,
  PLATFORM_DROP_THROUGH_SEC,
  stepGrapplingHook,
  stepRopeClimbing,
  type GrappleState,
} from './mobilityLogic';
import {
  createInitialPlayerBody,
  stepPlayerPhysics,
  type PhysicsWorldBounds,
  type PlatformRect,
  type PlayerBodyState,
  type PlayerInputState,
  type PlayerPhysicsConfig,
} from './playerPhysics';
import {
  buildEquipmentVisualSignature,
  HERO_CENTER_X,
  HERO_POSE_LAYOUTS,
  HERO_SPRITE_HEIGHT,
  isDefaultUnarmoredLoadout,
  resolveHeroPoseId,
  type HeroPoseId,
  type HeroVisualLoadout,
} from './armorVisualLogic';
import {
  stepTileCollisionPhysics,
  TILE_PLAYER_PHYSICS,
  type SolidTileGrid,
} from './tileCollision';
import {
  OFFHAND_TORCH_FRONT_DEPTH,
  resolveOffhandTorchPosition,
} from './offhandVisualLogic';
import { pixelSpriteLoader } from '../art/PixelSpriteLoader';
import { resolveSpriteFlipX, type PixelSpriteAction } from '../art/PixelSpriteManifest';

export interface PlayerArmorVisuals {
  readonly helmetItemId: string | null;
  readonly chestItemId: string | null;
  readonly legsItemId: string | null;
  readonly hideHelmet: boolean;
  readonly armorAuraColor?: number | null;
}

export interface PlayerHeldItemVisual {
  readonly iconKey: string;
  readonly kind: 'weapon' | 'tool' | 'shield' | 'block' | 'other';
  readonly weaponType?: WeaponType;
  readonly isMining?: boolean;
  readonly isSelfLuminous?: boolean;
  readonly upgradeLevel?: number;
  readonly gemColors?: readonly number[];
  readonly bowChargeRatio?: number;
}

export interface PlayerOffhandLightVisual {
  readonly iconKey: string;
  readonly flameColor: number;
}

export interface MountFlightOptions {
  readonly maxFuelSec: number;
  readonly regenPerSec: number;
  readonly liftAccel: number;
  readonly maxAscentSpeed: number;
  readonly glideMaxFallSpeed: number;
}

export interface PlayerMovementOptions {
  readonly moveSpeedMultiplier?: number;
  readonly jumpVelocityMultiplier?: number;
  /** v4.5.0: Low-gravity multiplier (e.g. Astral Void Rift 0.72, Astral Feather Potion 0.65). */
  readonly gravityMultiplier?: number;
  readonly maxFallSpeedMultiplier?: number;
  readonly dashCooldownMs?: number;
  readonly isBlocking?: boolean;
  readonly isStunned?: boolean;
  readonly isShielded?: boolean;
  readonly activeStatusTint?: number | null;
  readonly ambientLightRatio?: number;
  readonly externalPushVx?: number;
  readonly hasGrapplingHook?: boolean;
  readonly aimWorldPoint?: { readonly x: number; readonly y: number } | null;
  readonly armorVisuals?: PlayerArmorVisuals;
  readonly heldItemVisual?: PlayerHeldItemVisual | null;
  readonly offhandLightVisual?: PlayerOffhandLightVisual | null;
  readonly isInWater?: boolean;
  readonly underwaterSpeedBonusMultiplier?: number;
  readonly isOnIce?: boolean;
  readonly mountIceTraction?: boolean;
  readonly isMounted?: boolean;
  readonly mountSaddleOffsetX?: number;
  readonly mountSaddleOffsetY?: number;
  readonly mountBobOffsetY?: number;
  readonly mountFlight?: MountFlightOptions | null;
  readonly graphicsQuality?: GraphicsQuality;
  readonly accessoryAbilities?: AccessoryAbilities;
  readonly activeTileBounds?: {
    readonly minTileX: number;
    readonly maxTileX: number;
    readonly isLocked: boolean;
  };
  readonly onBarrierHit?: (side: 'left' | 'right', worldX: number, worldY: number) => void;
  /** v4.6.1 Playtest free flight (noclip through blocks, no gravity/fall damage). */
  readonly noclipFlight?: boolean;
  /** v4.6.1 Playtest Auto-Play Bot movement override (automatically yields to manual input). */
  readonly botInputOverride?: {
    readonly moveX: -1 | 0 | 1;
    readonly jumpPressed: boolean;
    readonly jumpHeld: boolean;
    readonly dashPressed: boolean;
    readonly dashDirection: -1 | 1 | null;
  } | null;
}

export interface PlayerPolishEvents {
  readonly landedHard: boolean;
  readonly runningDust: boolean;
  readonly waterSplash: boolean;
  readonly doubleJumped: boolean;
  readonly sprintDust: boolean;
  readonly wallSlideDustDir: -1 | 0 | 1;
  readonly wallJumped: boolean;
  readonly landedFallTiles: number;
}

interface DashGhostSample {
  x: number;
  y: number;
  ageSec: number;
  ttlSec: number;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  if (tag === 'INPUT') {
    const inputType = (target as HTMLInputElement).type;
    return inputType !== 'range' && inputType !== 'button' && inputType !== 'checkbox';
  }
  return false;
}

export class PlayerController {
  private readonly scene: Phaser.Scene;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private heroPixelSprite: Phaser.GameObjects.Sprite | null = null;
  private heroPixelScale = 1;
  private heroCurrentAnimKey = '';
  private heroAttackCombo = 0;
  private heroAttackRestartPending = false;
  private heroDeadVisual = false;
  private readonly trailGraphics: Phaser.GameObjects.Graphics;
  private readonly grappleGraphics: Phaser.GameObjects.Graphics;
  private readonly weaponFxGraphics: Phaser.GameObjects.Graphics;
  private readonly heldItemSprite: Phaser.GameObjects.Image;
  private readonly offhandItemSprite: Phaser.GameObjects.Image;
  private readonly heldCodes = new Set<string>();
  private keyBindings: KeyBindings;
  private body: PlayerBodyState;
  private wasJumpHeld = false;
  private wasShiftHeld = false;
  private wasHookKeyHeld = false;
  private dashState: DashRuntimeState = createInitialDashState();
  private grappleState: GrappleState = createIdleGrappleState();
  private isClimbing = false;
  private ropeRegrabBlockSec = 0;
  private dropThroughTimerSec = 0;
  private lungeRemainingMs = 0;
  private lungeDirection: -1 | 1 = 1;
  private lungeSpeedPx = 0;
  private flashTimerSec = 0;
  private flashTint = 0xffffff;
  private iframeBlinkRemainingMs = 0;
  private isShieldedVisual = false;
  private isBlockingVisual = false;
  private isStunnedVisual = false;
  private statusTintVisual: number | null = null;
  private armorVisuals: PlayerArmorVisuals = {
    helmetItemId: null,
    chestItemId: null,
    legsItemId: null,
    hideHelmet: false,
    armorAuraColor: null,
  };
  private activeVisualSignature = '';
  private activeBakedPoseKeys: Readonly<Record<HeroPoseId, string>> | null = null;
  private readonly bakedLoadoutCache = new Map<string, Readonly<Record<HeroPoseId, string>>>();
  private heldItemVisual: PlayerHeldItemVisual | null = null;
  private heldItemTextureKey: string | null = null;
  private heldItemResolvedTexKey: string | null = null;
  private heldItemBaseScale = 1;
  private offhandLightVisual: PlayerOffhandLightVisual | null = null;
  private offhandTextureKey: string | null = null;
  private ambientLightRatio = 1;
  private currentAmbientTint = 0xffffff;
  private aimWorldPointVisual: { readonly x: number; readonly y: number } | null = null;
  private weaponSwingRemainingMs = 0;
  private weaponSwingTotalMs = 180;
  private weaponSwingStyle: 'slash' | 'thrust' | 'bash' | 'mine' | 'bow_release' = 'slash';
  private auraPulseSec = 0;
  private dashGhostTimerSec = 0;
  private readonly dashGhosts: DashGhostSample[] = [];
  private scaleX = 1;
  private scaleY = 1;
  private attackLeanRad = 0;
  private dashJustTriggered = false;
  private swimStrokeCooldownSec = 0;
  private swimSplashPending = false;
  private isInWaterVisual = false;
  private wasInWaterVisual = false;
  private graphicsQuality: GraphicsQuality = 'high';
  private maxAirFallVy = 0;
  private runningDustCooldownSec = 0;
  private pendingLandedHard = false;
  private pendingRunningDust = false;
  private pendingWaterSplash = false;
  private pendingDoubleJumped = false;
  private pendingSprintDust = false;
  private pendingWallSlideDustDir: -1 | 0 | 1 = 0;
  private pendingWallJumped = false;
  private pendingLandedFallTiles = 0;
  private knockbackImmune = false;
  private airJumpsRemaining = 0;
  private sprintState: SprintRuntimeState = INITIAL_SPRINT_STATE;
  private wallSlideDustCooldownSec = 0;
  private airbornePeakY = 0;
  private airborneTrackingActive = false;
  private weaponTipWorldX = 0;
  private weaponTipWorldY = 0;
  private weaponTipActive = false;
  private animState: PlayerAnimState = 'idle';
  private animFrame = 0;
  private animTimerMs = 0;
  private hurtAnimTimerMs = 0;
  private currentTextureKey: string;
  private isMountedVisual = false;
  private riderVisualOffsetX = 0;
  private riderVisualOffsetY = 0;
  private riderBobOffsetY = 0;
  private mountFlightFuelSec = 0;
  private mountFlightMaxFuelSec = 0;
  private mountFlightThrusting = false;
  private mountFlightGliding = false;
  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleWindowBlur: () => void;
  private readonly handleVisibilityChange: () => void;

  public constructor(
    scene: Phaser.Scene,
    spawnX: number,
    spawnY: number,
    initialKeyBindings: KeyBindings = DEFAULT_KEY_BINDINGS
  ) {
    this.scene = scene;
    this.keyBindings = { ...initialKeyBindings };
    this.body = createInitialPlayerBody(spawnX, spawnY);

    const idleKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.PLAYER_IDLE);
    this.currentTextureKey = idleKey;

    this.trailGraphics = scene.add.graphics();
    this.trailGraphics.setDepth(19);

    this.grappleGraphics = scene.add.graphics();
    this.grappleGraphics.setDepth(22);

    this.sprite = scene.add.sprite(
      Math.round(this.body.x + this.body.width / 2),
      Math.round(this.body.y + this.body.height),
      idleKey
    );
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setDepth(20);

    this.weaponFxGraphics = scene.add.graphics();
    this.weaponFxGraphics.setDepth(21);

    this.heldItemSprite = scene.add.image(
      Math.round(this.body.x + this.body.width / 2),
      Math.round(this.body.y + this.body.height - 19),
      idleKey
    );
    this.heldItemSprite.setOrigin(0.22, 0.78);
    this.heldItemSprite.setDepth(21);
    this.heldItemSprite.setScale(1.05);
    this.heldItemSprite.setVisible(false);

    this.offhandItemSprite = scene.add.image(
      Math.round(this.body.x + this.body.width / 2),
      Math.round(this.body.y + this.body.height - 19),
      idleKey
    );
    this.offhandItemSprite.setOrigin(0.5, 0.75);
    this.offhandItemSprite.setDepth(OFFHAND_TORCH_FRONT_DEPTH);
    this.offhandItemSprite.setScale(0.76);
    this.offhandItemSprite.setVisible(false);

    const keyboard = scene.input.keyboard;
    if (keyboard) {
      keyboard.addCapture([
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.DOWN,
      ]);
    }

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (
        isEditableTarget(event.target) ||
        document.body.dataset.capturingKey === 'true' ||
        document.body.dataset.modalOpen === 'true'
      ) {
        return;
      }
      this.heldCodes.add(event.code);
    };

    this.handleKeyUp = (event: KeyboardEvent) => {
      this.heldCodes.delete(event.code);
    };

    this.handleWindowBlur = () => {
      this.clearInput();
    };

    this.handleVisibilityChange = () => {
      this.clearInput();
    };

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public applyKeyBindings(nextBindings: KeyBindings): void {
    this.keyBindings = { ...nextBindings };
    this.clearInput();
  }

  public getSprite(): Phaser.GameObjects.Sprite {
    return this.sprite;
  }

  public getBody(): PlayerBodyState {
    return this.body;
  }

  public getDashState(): DashRuntimeState {
    return this.dashState;
  }

  public getGrappleState(): GrappleState {
    return this.grappleState;
  }

  public isClimbingRope(): boolean {
    return this.isClimbing;
  }

  public isInvulnerable(): boolean {
    return this.dashState.isInvulnerable;
  }

  public getAnimTelemetry(): string {
    return formatPlayerAnimTelemetry(this.animState, this.animFrame);
  }

  public triggerGrappleToWorldPoint(
    targetX: number,
    targetY: number,
    hasGrapplingHook: boolean
  ): boolean {
    if (!hasGrapplingHook) {
      return false;
    }
    if (this.grappleState.phase === 'latched' || this.grappleState.phase === 'flying') {
      this.grappleState = cancelGrapplingHook(this.grappleState);
      return true;
    }
    const originX = this.body.x + this.body.width / 2;
    const originY = this.body.y + this.body.height * 0.45;
    const next = launchGrapplingHook(this.grappleState, originX, originY, targetX, targetY);
    if (next.phase === 'flying') {
      this.grappleState = next;
      this.isClimbing = false;
      this.body = {
        ...this.body,
        facing: targetX < originX ? 'left' : 'right',
      };
      soundEngine.playSfx('bow_shot');
      return true;
    }
    return false;
  }

  public applyLunge(direction: -1 | 1, speedPxPerSec: number, durationMs: number): void {
    this.lungeDirection = direction;
    this.lungeSpeedPx = Math.max(0, speedPxPerSec);
    this.lungeRemainingMs = Math.max(0, durationMs);
    this.body = {
      ...this.body,
      facing: direction < 0 ? 'left' : 'right',
    };
  }

  public applyKnockback(vx: number, vy: number = -110): void {
    if (this.knockbackImmune) {
      return;
    }
    this.isClimbing = false;
    this.grappleState = cancelGrapplingHook(this.grappleState);
    this.body = {
      ...this.body,
      vx,
      vy,
      grounded: false,
    };
  }

  public applyAirLeap(vx: number, vy: number): void {
    this.isClimbing = false;
    this.grappleState = cancelGrapplingHook(this.grappleState);
    this.body = {
      ...this.body,
      vx,
      vy,
      grounded: false,
      facing: vx < -10 ? 'left' : vx > 10 ? 'right' : this.body.facing,
    };
    this.scaleX = 0.84;
    this.scaleY = 1.22;
  }

  public triggerFlash(tintHex: number, durationMs: number): void {
    this.flashTint = tintHex;
    this.flashTimerSec = Math.max(this.flashTimerSec, durationMs / 1000);
  }

  /** Visual-only white blink cue while player invulnerability frames (i-frames) are active. */
  public setIframeBlinkRemainingMs(remainingMs: number): void {
    this.iframeBlinkRemainingMs = Math.max(0, remainingMs);
  }

  /** Visual-only hurt flinch pose timer (does not affect AABB). */
  public triggerHurtAnim(durationMs = 220): void {
    this.hurtAnimTimerMs = Math.max(this.hurtAnimTimerMs, Math.max(60, durationMs));
  }

  /** Visual-only directional lean when swinging a weapon or casting a spell (does not affect AABB). */
  public triggerAttackLean(direction: -1 | 1, intensity = 0.2): void {
    this.attackLeanRad = direction * intensity;
    this.scaleX = 1.08;
    this.scaleY = 0.94;
  }

  public setFacing(facing: 'left' | 'right'): void {
    if (this.body.facing !== facing) {
      this.body = { ...this.body, facing };
    }
  }

  /** v5.1.0: Attaches the real 16-bit Hero Knight pixel-art sprite sheet (~40px visual height, automatic foot pivot). */
  public attachHeroPixelSprite(): void {
    this.heroPixelSprite?.destroy();
    this.heroPixelSprite = null;
    this.heroCurrentAnimKey = '';

    if (!pixelSpriteLoader.isFamilyReady(this.scene, 'hero')) {
      this.sprite.setVisible(true);
      return;
    }

    const texKey = pixelSpriteLoader.getActionTextureKey(this.scene, 'hero', 'idle');
    if (!texKey) {
      this.sprite.setVisible(true);
      return;
    }

    const placement = pixelSpriteLoader.getPlacement(this.scene, 'hero', 40);
    this.heroPixelScale = placement.scale;
    const riderX = Math.round(this.body.x + this.body.width / 2);
    const riderY = Math.round(this.body.y + this.body.height);

    this.heroPixelSprite = this.scene.add
      .sprite(riderX, riderY, texKey)
      .setOrigin(placement.originX, placement.originY)
      .setScale(placement.scale)
      .setDepth(20);

    const idleAnim = pixelSpriteLoader.getActionAnimKey(this.scene, 'hero', 'idle');
    if (idleAnim) {
      this.heroPixelSprite.play(idleAnim);
      this.heroCurrentAnimKey = idleAnim;
    }

    this.sprite.setVisible(false);
  }

  /** Sets dead visual pose so Hero Knight plays its death animation on defeat. */
  public setDeadVisual(isDead: boolean): void {
    this.heroDeadVisual = isDead;
  }

  /** Visual-only held weapon/tool swing animation (slash, thrust, bash, mine, or bow_release). */
  public triggerWeaponSwing(
    durationMs = 185,
    style: 'slash' | 'thrust' | 'bash' | 'mine' | 'bow_release' = 'slash'
  ): void {
    this.weaponSwingTotalMs = Math.max(90, durationMs);
    this.weaponSwingRemainingMs = this.weaponSwingTotalMs;
    this.weaponSwingStyle = style;
    if (style !== 'mine' && style !== 'bow_release') {
      this.heroAttackCombo = (this.heroAttackCombo + 1) % 2;
      this.heroAttackRestartPending = true;
    }
  }

  /** Consumes one-shot flag indicating a Shift Dash was initiated this frame (for SFX/particles). */
  public consumeDashJustTriggered(): boolean {
    if (!this.dashJustTriggered) {
      return false;
    }
    this.dashJustTriggered = false;
    return true;
  }

  /** Consumes one-shot flag indicating an upward swim stroke occurred this frame. */
  public consumeSwimSplash(): boolean {
    if (!this.swimSplashPending) {
      return false;
    }
    this.swimSplashPending = false;
    return true;
  }

  public clearInput(): void {
    this.heldCodes.clear();
    this.wasJumpHeld = false;
    this.wasShiftHeld = false;
    this.wasHookKeyHeld = false;
    virtualInputBridge.resetAll();
    this.scene.input.keyboard?.resetKeys();
  }

  public reset(spawnX: number, spawnY: number): void {
    this.body = createInitialPlayerBody(spawnX, spawnY);
    this.dashState = createInitialDashState(this.dashState.cooldownTotalMs);
    this.grappleState = createIdleGrappleState();
    this.isClimbing = false;
    this.ropeRegrabBlockSec = 0;
    this.dropThroughTimerSec = 0;
    this.lungeRemainingMs = 0;
    this.flashTimerSec = 0;
    this.isShieldedVisual = false;
    this.isBlockingVisual = false;
    this.isStunnedVisual = false;
    this.statusTintVisual = null;
    this.weaponSwingRemainingMs = 0;
    this.dashGhosts.length = 0;
    this.trailGraphics.clear();
    this.grappleGraphics.clear();
    this.weaponFxGraphics.clear();
    this.scaleX = 1;
    this.scaleY = 1;
    this.attackLeanRad = 0;
    this.dashJustTriggered = false;
    this.isInWaterVisual = false;
    this.animState = 'idle';
    this.animFrame = 0;
    this.animTimerMs = 0;
    this.hurtAnimTimerMs = 0;
    this.airJumpsRemaining = 0;
    this.sprintState = INITIAL_SPRINT_STATE;
    this.wallSlideDustCooldownSec = 0;
    this.airbornePeakY = spawnY;
    this.airborneTrackingActive = false;
    this.pendingDoubleJumped = false;
    this.pendingSprintDust = false;
    this.pendingWallSlideDustDir = 0;
    this.pendingWallJumped = false;
    this.pendingLandedFallTiles = 0;
    this.clearInput();
    this.syncVisuals(0);
  }

  public setPositionAndFacing(
    x: number,
    y: number,
    facing: 'left' | 'right'
  ): void {
    this.body = {
      ...createInitialPlayerBody(x, y),
      facing,
    };
    this.dashState = createInitialDashState(this.dashState.cooldownTotalMs);
    this.grappleState = createIdleGrappleState();
    this.isClimbing = false;
    this.ropeRegrabBlockSec = 0;
    this.dropThroughTimerSec = 0;
    this.lungeRemainingMs = 0;
    this.flashTimerSec = 0;
    this.isShieldedVisual = false;
    this.isBlockingVisual = false;
    this.isStunnedVisual = false;
    this.statusTintVisual = null;
    this.weaponSwingRemainingMs = 0;
    this.dashGhosts.length = 0;
    this.trailGraphics.clear();
    this.grappleGraphics.clear();
    this.weaponFxGraphics.clear();
    this.scaleX = 1;
    this.scaleY = 1;
    this.attackLeanRad = 0;
    this.dashJustTriggered = false;
    this.isInWaterVisual = false;
    this.animState = 'idle';
    this.animFrame = 0;
    this.animTimerMs = 0;
    this.hurtAnimTimerMs = 0;
    this.airJumpsRemaining = 0;
    this.sprintState = INITIAL_SPRINT_STATE;
    this.wallSlideDustCooldownSec = 0;
    this.airbornePeakY = y;
    this.airborneTrackingActive = false;
    this.pendingDoubleJumped = false;
    this.pendingSprintDust = false;
    this.pendingWallSlideDustDir = 0;
    this.pendingWallJumped = false;
    this.pendingLandedFallTiles = 0;
    this.clearInput();
    this.syncVisuals(0);
  }

  public setArmorVisuals(visuals: PlayerArmorVisuals): void {
    this.armorVisuals = visuals;
    this.syncEquipmentTextures(visuals);
    this.syncVisuals(0);
  }

  public update(
    dtSec: number,
    platforms: readonly PlatformRect[],
    bounds: PhysicsWorldBounds
  ): PlayerBodyState {
    const input = this.readInput();
    this.body = stepPlayerPhysics(this.body, input, platforms, bounds, dtSec);
    this.applyBodyFeedback(dtSec);
    return this.body;
  }

  public updateWithWorld(
    dtSec: number,
    grid: SolidTileGrid,
    options?: PlayerMovementOptions
  ): PlayerBodyState {
    const dtMs = dtSec * 1000;
    const isStunned = options?.isStunned ?? false;
    this.isStunnedVisual = isStunned;
    this.isShieldedVisual = options?.isShielded ?? false;
    this.isBlockingVisual = options?.isBlocking ?? false;
    this.statusTintVisual = options?.activeStatusTint ?? null;
    if (options?.armorVisuals) {
      this.armorVisuals = options.armorVisuals;
      this.syncEquipmentTextures(options.armorVisuals);
    }
    this.heldItemVisual = options?.heldItemVisual ?? null;
    this.offhandLightVisual = options?.offhandLightVisual ?? null;
    const rawAmbient = options?.ambientLightRatio;
    this.ambientLightRatio =
      rawAmbient !== undefined && Number.isFinite(rawAmbient)
        ? Math.max(0, Math.min(1, rawAmbient))
        : 1;
    this.aimWorldPointVisual = options?.aimWorldPoint ?? null;
    this.graphicsQuality = options?.graphicsQuality ?? 'high';
    const abilities = options?.accessoryAbilities ?? DEFAULT_ACCESSORY_ABILITIES;
    this.knockbackImmune = abilities.knockbackImmune;
    const nextInWater = Boolean(options?.isInWater);
    if (nextInWater !== this.wasInWaterVisual) {
      this.pendingWaterSplash = true;
    }
    this.wasInWaterVisual = nextInWater;
    this.isInWaterVisual = nextInWater;

    if (this.weaponSwingRemainingMs > 0) {
      this.weaponSwingRemainingMs = Math.max(0, this.weaponSwingRemainingMs - dtMs);
    }
    if (this.ropeRegrabBlockSec > 0) {
      this.ropeRegrabBlockSec = Math.max(0, this.ropeRegrabBlockSec - dtSec);
    }
    if (this.dropThroughTimerSec > 0) {
      this.dropThroughTimerSec = Math.max(0, this.dropThroughTimerSec - dtSec);
    }
    if (this.swimStrokeCooldownSec > 0) {
      this.swimStrokeCooldownSec = Math.max(0, this.swimStrokeCooldownSec - dtSec);
    }
    if (this.wallSlideDustCooldownSec > 0) {
      this.wallSlideDustCooldownSec = Math.max(0, this.wallSlideDustCooldownSec - dtSec);
    }

    const rawInput = this.readInput();
    const verticalAxis = this.readVerticalAxis();
    const manualActive =
      rawInput.left ||
      rawInput.right ||
      rawInput.jumpHeld ||
      Math.abs(verticalAxis) > 0.25 ||
      this.heldCodes.has('ShiftLeft') ||
      this.heldCodes.has('ShiftRight');

    // v4.6.1 Playtest Noclip Free Flight (8-direction WASD + Joystick flight, zero tile collision / gravity / fall damage)
    if (options?.noclipFlight && !isStunned) {
      this.isClimbing = false;
      this.grappleState = cancelGrapplingHook(this.grappleState);
      const flySpeedPx = 420;
      const axisX = (rawInput.right ? 1 : 0) - (rawInput.left ? 1 : 0);
      const axisY =
        Math.abs(verticalAxis) > 0.1
          ? verticalAxis
          : rawInput.jumpHeld
            ? -1
            : 0;
      const mag = Math.hypot(axisX, axisY);
      const normX = mag > 1 ? axisX / mag : axisX;
      const normY = mag > 1 ? axisY / mag : axisY;
      const vx = normX * flySpeedPx;
      const vy = normY * flySpeedPx;
      const maxWorldX = Math.max(0, grid.width * TILE_SIZE - this.body.width);
      const maxWorldY = Math.max(0, grid.height * TILE_SIZE - this.body.height);
      const nextX = Math.max(0, Math.min(maxWorldX, this.body.x + vx * dtSec));
      const nextY = Math.max(0, Math.min(maxWorldY, this.body.y + vy * dtSec));
      this.body = {
        ...this.body,
        x: nextX,
        y: nextY,
        vx,
        vy,
        grounded: false,
        justJumped: false,
        justLanded: false,
        facing: axisX < 0 ? 'left' : axisX > 0 ? 'right' : this.body.facing,
      };
      this.airborneTrackingActive = false;
      this.airbornePeakY = nextY;
      this.maxAirFallVy = 0;
      this.applyBodyFeedback(dtSec);
      return this.body;
    }

    const botOverride = !manualActive && !isStunned ? (options?.botInputOverride ?? null) : null;
    const downHeld = verticalAxis > 0.35;
    if (downHeld && !isStunned && !this.isClimbing) {
      this.dropThroughTimerSec = Math.max(this.dropThroughTimerSec, PLATFORM_DROP_THROUGH_SEC);
    }

    const input: PlayerInputState = isStunned
      ? {
          left: false,
          right: false,
          jumpPressed: false,
          jumpHeld: false,
          droppingThrough: false,
        }
      : botOverride
        ? {
            left: botOverride.moveX < 0,
            right: botOverride.moveX > 0,
            jumpPressed: botOverride.jumpPressed,
            jumpHeld: botOverride.jumpHeld,
            droppingThrough: false,
          }
        : {
            ...rawInput,
            droppingThrough: this.dropThroughTimerSec > 0 || downHeld,
          };
    const dashCooldownMs = options?.dashCooldownMs ?? 1125;

    // Step existing dash timers before checking fresh Shift trigger
    this.dashState = stepDashState(this.dashState, dtMs);

    const shiftHeld = this.heldCodes.has('ShiftLeft') || this.heldCodes.has('ShiftRight');
    const shiftPressed =
      (shiftHeld && !this.wasShiftHeld) ||
      virtualInputBridge.consumeDashJustPressed() ||
      Boolean(botOverride?.dashPressed);
    this.wasShiftHeld = shiftHeld;

    // v1.2.0: Grappling Hook keyboard (G) or touch button trigger
    const hookKeyHeld = this.heldCodes.has('KeyG');
    const hookPressed =
      (hookKeyHeld && !this.wasHookKeyHeld) || virtualInputBridge.consumeHookJustPressed();
    this.wasHookKeyHeld = hookKeyHeld;

    if (hookPressed && !isStunned && options?.hasGrapplingHook) {
      const originX = this.body.x + this.body.width / 2;
      const originY = this.body.y + this.body.height * 0.45;
      const facingDir = this.body.facing === 'left' ? -1 : 1;
      const targetX = options.aimWorldPoint?.x ?? originX + facingDir * 150;
      const targetY = options.aimWorldPoint?.y ?? originY - 120;
      this.triggerGrappleToWorldPoint(targetX, targetY, true);
    }

    // Step grappling hook projectile / latch / pull
    const playerCenterX = this.body.x + this.body.width / 2;
    const playerCenterY = this.body.y + this.body.height * 0.5;
    const grappleStep = stepGrapplingHook(
      this.grappleState,
      playerCenterX,
      playerCenterY,
      grid,
      dtSec,
      input.jumpPressed
    );
    this.grappleState = grappleStep.state;
    if (grappleStep.latchedJustNow) {
      soundEngine.playSfx('mine_hit');
    }

    if (shiftPressed && !isStunned) {
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const dashDir: -1 | 1 =
        botOverride?.dashPressed && botOverride.dashDirection
          ? botOverride.dashDirection
          : moveDir !== 0
            ? moveDir < 0
              ? -1
              : 1
            : this.body.facing === 'left'
              ? -1
              : 1;
      const result = triggerDashState(this.dashState, dashDir, dashCooldownMs);
      this.dashState = result.next;
      if (result.triggered) {
        this.isClimbing = false;
        this.grappleState = cancelGrapplingHook(this.grappleState);
        this.scaleX = 1.28;
        this.scaleY = 0.78;
        this.dashGhostTimerSec = 0;
        this.dashJustTriggered = true;
      }
    }

    if (this.lungeRemainingMs > 0) {
      this.lungeRemainingMs = Math.max(0, this.lungeRemainingMs - dtMs);
    }

    // Check rope attachment when not dashing or actively pulled by hook
    const climbableTile =
      !isStunned && !this.dashState.isDashing && this.grappleState.phase !== 'latched'
        ? findOverlappingClimbableTile(this.body, grid)
        : null;

    if (!climbableTile) {
      this.isClimbing = false;
    } else if (!this.isClimbing && this.ropeRegrabBlockSec <= 0 && Math.abs(verticalAxis) > 0.35) {
      this.isClimbing = true;
      this.dropThroughTimerSec = 0;
    }

    if (grappleStep.releaseBoostVy !== null && !isStunned) {
      const releaseBody: PlayerBodyState = {
        ...this.body,
        vy: grappleStep.releaseBoostVy,
        grounded: false,
      };
      this.body = stepTileCollisionPhysics(
        releaseBody,
        { ...input, jumpPressed: false },
        grid,
        dtSec,
        TILE_PLAYER_PHYSICS
      );
      this.scaleX = 0.86;
      this.scaleY = 1.16;
    } else if (
      this.grappleState.phase === 'latched' &&
      grappleStep.pullVx !== null &&
      grappleStep.pullVy !== null &&
      !isStunned
    ) {
      this.isClimbing = false;
      const pullConfig: PlayerPhysicsConfig = {
        ...TILE_PLAYER_PHYSICS,
        moveSpeed: Math.max(TILE_PLAYER_PHYSICS.moveSpeed, Math.abs(grappleStep.pullVx)),
        groundAccel: 90000,
        airAccel: 90000,
        groundFriction: 0,
        airFriction: 0,
        gravity: 0,
        maxFallSpeed: 600,
      };
      const pullBody: PlayerBodyState = {
        ...this.body,
        vx: grappleStep.pullVx,
        vy: grappleStep.pullVy,
        grounded: false,
        facing: grappleStep.pullVx < -4 ? 'left' : grappleStep.pullVx > 4 ? 'right' : this.body.facing,
      };
      this.body = stepTileCollisionPhysics(
        pullBody,
        { left: false, right: false, jumpPressed: false, jumpHeld: false, droppingThrough: true },
        grid,
        dtSec,
        pullConfig
      );
    } else if (this.dashState.isDashing && !isStunned) {
      const dashInput: PlayerInputState = {
        left: this.dashState.direction < 0,
        right: this.dashState.direction > 0,
        jumpPressed: false,
        jumpHeld: false,
      };
      const dashConfig: PlayerPhysicsConfig = {
        ...TILE_PLAYER_PHYSICS,
        moveSpeed: DASH_SPEED_PX_PER_SEC,
        groundAccel: 90000,
        airAccel: 90000,
        gravity: 0,
      };
      const preDashBody: PlayerBodyState = {
        ...this.body,
        vx: this.dashState.direction * DASH_SPEED_PX_PER_SEC,
        vy: 0,
        facing: this.dashState.direction < 0 ? 'left' : 'right',
      };
      this.body = stepTileCollisionPhysics(preDashBody, dashInput, grid, dtSec, dashConfig);

      this.dashGhostTimerSec -= dtSec;
      if (this.dashGhostTimerSec <= 0) {
        this.dashGhostTimerSec = 0.032;
        this.dashGhosts.push({
          x: this.body.x + this.body.width / 2,
          y: this.body.y + this.body.height / 2,
          ageSec: 0,
          ttlSec: 0.18,
        });
      }
    } else if (this.isClimbing && climbableTile && !isStunned) {
      const moveAxisX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const climbStep = stepRopeClimbing(
        this.body,
        moveAxisX,
        verticalAxis,
        input.jumpPressed,
        climbableTile.centerX
      );
      if (climbStep.releasedByJump) {
        this.isClimbing = false;
        this.ropeRegrabBlockSec = 0.2;
        const jumpOffBody: PlayerBodyState = {
          ...this.body,
          vx: climbStep.vx,
          vy: climbStep.vy,
          grounded: false,
        };
        this.body = stepTileCollisionPhysics(
          jumpOffBody,
          { ...input, jumpPressed: false },
          grid,
          dtSec,
          TILE_PLAYER_PHYSICS
        );
      } else {
        const climbConfig: PlayerPhysicsConfig = {
          ...TILE_PLAYER_PHYSICS,
          moveSpeed: Math.max(Math.abs(climbStep.vx), 120),
          groundAccel: 90000,
          airAccel: 90000,
          groundFriction: 0,
          airFriction: 0,
          gravity: 0,
          maxFallSpeed: 200,
        };
        const preClimbBody: PlayerBodyState = {
          ...this.body,
          vx: climbStep.vx,
          vy: climbStep.vy,
          grounded: false,
          facing: moveAxisX < 0 ? 'left' : moveAxisX > 0 ? 'right' : this.body.facing,
        };
        this.body = stepTileCollisionPhysics(
          preClimbBody,
          {
            left: false,
            right: false,
            jumpPressed: false,
            jumpHeld: false,
            droppingThrough: verticalAxis > 0.25,
          },
          grid,
          dtSec,
          climbConfig
        );
      }
    } else if (this.lungeRemainingMs > 0 && !isStunned) {
      const lungeInput: PlayerInputState = {
        left: this.lungeDirection < 0,
        right: this.lungeDirection > 0,
        jumpPressed: false,
        jumpHeld: input.jumpHeld,
      };
      const lungeConfig: PlayerPhysicsConfig = {
        ...TILE_PLAYER_PHYSICS,
        moveSpeed: this.lungeSpeedPx,
        groundAccel: 50000,
        airAccel: 50000,
      };
      const preLungeBody: PlayerBodyState = {
        ...this.body,
        vx: this.lungeDirection * this.lungeSpeedPx,
        facing: this.lungeDirection < 0 ? 'left' : 'right',
      };
      this.body = stepTileCollisionPhysics(preLungeBody, lungeInput, grid, dtSec, lungeConfig);
    } else {
      const isInWater = Boolean(options?.isInWater);
      const moveAxis: -1 | 0 | 1 =
        input.left && !input.right ? -1 : input.right && !input.left ? 1 : 0;

      // Refresh double-jump charge whenever grounded or swimming
      if (this.body.grounded || isInWater) {
        this.airJumpsRemaining = abilities.canDoubleJump ? 1 : 0;
      }

      // Sprint build-up (0.65s continuous grounded run in same direction)
      const sprintStep = stepSprintState(this.sprintState, {
        grounded: this.body.grounded && !isInWater,
        moveAxis: isStunned || options?.isBlocking ? 0 : moveAxis,
        canSprint: abilities.canSprint,
        sprintSpeedMultiplier: abilities.sprintSpeedMultiplier,
        dtSec,
      });
      this.sprintState = sprintStep.state;
      if (sprintStep.sprintDustTriggered) {
        this.pendingSprintDust = true;
      }

      const waterSpeedMult = isInWater
        ? 0.8 *
          (options?.underwaterSpeedBonusMultiplier ?? 1) *
          (1 + abilities.swimSpeedBonusRatio)
        : 1;
      const speedMult =
        (options?.moveSpeedMultiplier ?? 1) *
        sprintStep.speedMultiplier *
        (options?.isBlocking ? SHIELD_MOVE_SPEED_MULTIPLIER : 1) *
        waterSpeedMult;

      if (isInWater && !isStunned) {
        this.airbornePeakY = this.body.y;
        this.airborneTrackingActive = false;
        let nextVy = this.body.vy;
        const wantsSwimUp =
          input.jumpPressed || (input.jumpHeld && this.swimStrokeCooldownSec <= 0);
        if (wantsSwimUp) {
          const swimImpulse = this.body.grounded ? -185 : input.jumpPressed ? -152 : -136;
          nextVy = Math.min(nextVy, swimImpulse);
          this.swimStrokeCooldownSec = 0.24;
          this.swimSplashPending = true;
        }
        const waterConfig: PlayerPhysicsConfig = {
          ...TILE_PLAYER_PHYSICS,
          moveSpeed: TILE_PLAYER_PHYSICS.moveSpeed * speedMult,
          gravity: TILE_PLAYER_PHYSICS.gravity * 0.4,
          maxFallSpeed: 112,
          airAccel: 760,
          airFriction: 420,
          jumpCutMultiplier: 0.92,
        };
        const externalPushVx = options?.externalPushVx ?? 0;
        const swimBody: PlayerBodyState = {
          ...this.body,
          vx:
            Math.abs(externalPushVx) > 0.5
              ? this.body.vx + externalPushVx * Math.min(0.25, dtSec * 4.5)
              : this.body.vx,
          vy: nextVy,
          grounded: wantsSwimUp ? false : this.body.grounded,
        };
        this.body = stepTileCollisionPhysics(
          swimBody,
          { ...input, jumpPressed: false },
          grid,
          dtSec,
          waterConfig
        );
      } else {
        // v2.7.0: Wall Cling / Wall Jump & Midair Double Jump checks before stepping tile physics
        let wallDir: -1 | 0 | 1 = 0;
        if (!this.body.grounded && !isStunned && abilities.canWallClimb) {
          if (this.hasAdjacentSolidWall(grid, -1) && (input.left || input.jumpPressed)) {
            wallDir = -1;
          } else if (this.hasAdjacentSolidWall(grid, 1) && (input.right || input.jumpPressed)) {
            wallDir = 1;
          }
        }

        let workingBody = this.body;
        let workingInput = input;
        let wallSlidingNow = false;

        if (!workingBody.grounded && !isStunned) {
          // 1) Wall Jump takes priority when clinging to a vertical wall and pressing Jump
          if (wallDir !== 0 && input.jumpPressed && workingBody.coyoteTimer <= 0) {
            workingBody = {
              ...workingBody,
              vx: -wallDir * WALL_JUMP_VX,
              vy: WALL_JUMP_VY,
              grounded: false,
              facing: wallDir < 0 ? 'right' : 'left',
              coyoteTimer: 0,
              jumpBufferTimer: 0,
            };
            workingInput = { ...input, jumpPressed: false };
            this.airJumpsRemaining = abilities.canDoubleJump ? 1 : 0;
            this.airbornePeakY = workingBody.y;
            this.maxAirFallVy = 0;
            this.scaleX = 0.84;
            this.scaleY = 1.18;
            this.pendingWallJumped = true;
          } else if (
            // 2) Midair Double Jump (Cloud in a Bottle / Storm Boots / Skywalker Boots)
            abilities.canDoubleJump &&
            this.airJumpsRemaining > 0 &&
            input.jumpPressed &&
            workingBody.coyoteTimer <= 0
          ) {
            this.airJumpsRemaining -= 1;
            workingBody = {
              ...workingBody,
              vy: DOUBLE_JUMP_VY,
              grounded: false,
              coyoteTimer: 0,
              jumpBufferTimer: 0,
            };
            workingInput = { ...input, jumpPressed: false };
            this.airbornePeakY = workingBody.y;
            this.maxAirFallVy = 0;
            this.scaleX = 0.84;
            this.scaleY = 1.2;
            this.pendingDoubleJumped = true;
          } else if (
            // 3) Wall Cling slow slide when falling and pressing toward solid wall
            wallDir !== 0 &&
            workingBody.vy > 0 &&
            ((wallDir === -1 && input.left) || (wallDir === 1 && input.right))
          ) {
            wallSlidingNow = true;
            this.airbornePeakY = workingBody.y;
            this.maxAirFallVy = Math.min(this.maxAirFallVy, WALL_SLIDE_MAX_VY);
            if (this.wallSlideDustCooldownSec <= 0) {
              this.pendingWallSlideDustDir = wallDir;
              this.wallSlideDustCooldownSec = 0.16;
            }
          }
        }

        this.isMountedVisual = Boolean(options?.isMounted);
        this.riderVisualOffsetX = options?.mountSaddleOffsetX ?? 0;
        this.riderVisualOffsetY = options?.mountSaddleOffsetY ?? 0;
        this.riderBobOffsetY = options?.mountBobOffsetY ?? 0;
        const mountFlight = options?.mountFlight ?? null;
        if (mountFlight && mountFlight.maxFuelSec > 0) {
          if (this.mountFlightMaxFuelSec !== mountFlight.maxFuelSec) {
            this.mountFlightMaxFuelSec = mountFlight.maxFuelSec;
            this.mountFlightFuelSec = mountFlight.maxFuelSec;
          }
          const wantsFlight =
            !workingBody.grounded &&
            !isStunned &&
            input.jumpHeld &&
            !input.jumpPressed &&
            workingBody.coyoteTimer <= 0;
          const fuelStep = stepMountFlightFuel(
            this.mountFlightFuelSec,
            mountFlight.maxFuelSec,
            mountFlight.regenPerSec,
            wantsFlight,
            workingBody.grounded,
            dtSec
          );
          this.mountFlightFuelSec = fuelStep.fuelSec;
          this.mountFlightThrusting = fuelStep.thrustActive;
          this.mountFlightGliding = fuelStep.glideActive;
          if (fuelStep.thrustActive) {
            workingBody = {
              ...workingBody,
              vy: Math.max(-mountFlight.maxAscentSpeed, workingBody.vy - mountFlight.liftAccel * dtSec),
              grounded: false,
            };
            this.airbornePeakY = workingBody.y;
            this.maxAirFallVy = 0;
          }
        } else {
          this.mountFlightThrusting = false;
          this.mountFlightGliding = false;
          if (this.mountFlightMaxFuelSec > 0) {
            this.mountFlightMaxFuelSec = 0;
            this.mountFlightFuelSec = 0;
          }
        }

        const isOnIce = Boolean(options?.isOnIce) && !options?.mountIceTraction;
        const jumpMult = (options?.jumpVelocityMultiplier ?? 1) * (1 + abilities.jumpBoostRatio);
        const harpyGlidingNow =
          abilities.canGlide &&
          !workingBody.grounded &&
          !isStunned &&
          input.jumpHeld &&
          workingBody.vy > 0;
        if (harpyGlidingNow) {
          this.airbornePeakY = workingBody.y;
          this.maxAirFallVy = Math.min(this.maxAirFallVy, HARPY_GLIDE_MAX_FALL_SPEED);
        }
        const mountOrWallCap =
          mountFlight && this.mountFlightGliding
            ? mountFlight.glideMaxFallSpeed
            : wallSlidingNow
              ? WALL_SLIDE_MAX_VY
              : undefined;
        const flightCapFallSpeed = harpyGlidingNow
          ? mountOrWallCap !== undefined
            ? Math.min(mountOrWallCap, HARPY_GLIDE_MAX_FALL_SPEED)
            : HARPY_GLIDE_MAX_FALL_SPEED
          : mountOrWallCap;
        const gravMult = Math.max(0.35, Math.min(1.5, options?.gravityMultiplier ?? 1));
        const fallMult = Math.max(0.35, Math.min(1.5, options?.maxFallSpeedMultiplier ?? 1));
        const scaledMaxFall = TILE_PLAYER_PHYSICS.maxFallSpeed * fallMult;
        const effectiveMaxFall =
          flightCapFallSpeed !== undefined
            ? Math.min(flightCapFallSpeed, scaledMaxFall)
            : scaledMaxFall;
        const movementConfig: PlayerPhysicsConfig =
          Math.abs(speedMult - 1) < 0.001 &&
          Math.abs(jumpMult - 1) < 0.001 &&
          Math.abs(gravMult - 1) < 0.001 &&
          Math.abs(fallMult - 1) < 0.001 &&
          !isOnIce &&
          flightCapFallSpeed === undefined
            ? TILE_PLAYER_PHYSICS
            : {
                ...TILE_PLAYER_PHYSICS,
                moveSpeed: TILE_PLAYER_PHYSICS.moveSpeed * speedMult,
                jumpVelocity: TILE_PLAYER_PHYSICS.jumpVelocity * jumpMult,
                gravity: TILE_PLAYER_PHYSICS.gravity * gravMult,
                maxFallSpeed: effectiveMaxFall,
                ...(isOnIce ? { groundAccel: 560, groundFriction: 380 } : {}),
              };
        const externalPushVx = options?.externalPushVx ?? 0;
        const bodyWithExternal: PlayerBodyState =
          Math.abs(externalPushVx) > 0.5
            ? {
                ...workingBody,
                vx: workingBody.vx + externalPushVx * Math.min(0.25, dtSec * 4.5),
              }
            : workingBody;
        this.body = stepTileCollisionPhysics(
          bodyWithExternal,
          workingInput,
          grid,
          dtSec,
          movementConfig
        );

        if (flightCapFallSpeed !== undefined && this.body.vy > flightCapFallSpeed) {
          this.body = { ...this.body, vy: flightCapFallSpeed };
        }
        if (this.body.grounded) {
          this.airJumpsRemaining = abilities.canDoubleJump ? 1 : 0;
          if (mountFlight && mountFlight.maxFuelSec > 0) {
            this.mountFlightFuelSec = Math.min(
              mountFlight.maxFuelSec,
              this.mountFlightFuelSec + mountFlight.regenPerSec * dtSec
            );
          }
        }
      }
    }

    if (this.isClimbing || this.grappleState.phase === 'latched') {
      this.airJumpsRemaining = abilities.canDoubleJump ? 1 : 0;
      this.airbornePeakY = this.body.y;
      this.airborneTrackingActive = false;
      this.sprintState = INITIAL_SPRINT_STATE;
    }

    if (options?.activeTileBounds) {
      const minPixelX = options.activeTileBounds.minTileX * TILE_SIZE;
      const maxPixelX = Math.max(
        minPixelX,
        options.activeTileBounds.maxTileX * TILE_SIZE - this.body.width
      );
      if (this.body.x < minPixelX) {
        this.body = {
          ...this.body,
          x: minPixelX,
          vx: Math.max(0, this.body.vx),
        };
        if (options.activeTileBounds.isLocked) {
          options.onBarrierHit?.('left', minPixelX, this.body.y + this.body.height * 0.5);
        }
      } else if (this.body.x > maxPixelX) {
        this.body = {
          ...this.body,
          x: maxPixelX,
          vx: Math.min(0, this.body.vx),
        };
        if (options.activeTileBounds.isLocked) {
          options.onBarrierHit?.(
            'right',
            maxPixelX + this.body.width,
            this.body.y + this.body.height * 0.5
          );
        }
      }
    }

    this.applyBodyFeedback(dtSec);
    return this.body;
  }

  public consumePolishEvents(): PlayerPolishEvents {
    const result: PlayerPolishEvents = {
      landedHard: this.pendingLandedHard,
      runningDust: this.pendingRunningDust,
      waterSplash: this.pendingWaterSplash,
      doubleJumped: this.pendingDoubleJumped,
      sprintDust: this.pendingSprintDust,
      wallSlideDustDir: this.pendingWallSlideDustDir,
      wallJumped: this.pendingWallJumped,
      landedFallTiles: this.pendingLandedFallTiles,
    };
    this.pendingLandedHard = false;
    this.pendingRunningDust = false;
    this.pendingWaterSplash = false;
    this.pendingDoubleJumped = false;
    this.pendingSprintDust = false;
    this.pendingWallSlideDustDir = 0;
    this.pendingWallJumped = false;
    this.pendingLandedFallTiles = 0;
    return result;
  }

  public getWeaponTipWorldPosition(): { readonly x: number; readonly y: number } | null {
    if (!this.weaponTipActive) {
      return null;
    }
    return { x: this.weaponTipWorldX, y: this.weaponTipWorldY };
  }

  public getMountFlightFuelSec(): number {
    return this.mountFlightFuelSec;
  }

  public resetMountFlightState(maxFuelSec: number = 0): void {
    this.mountFlightMaxFuelSec = Math.max(0, maxFuelSec);
    this.mountFlightFuelSec = Math.max(0, maxFuelSec);
    this.mountFlightThrusting = false;
    this.mountFlightGliding = false;
  }

  public isMountFlightActive(): boolean {
    return this.mountFlightThrusting || this.mountFlightGliding;
  }

  public isClimbingOrGrappling(): boolean {
    return this.isClimbing || this.grappleState.phase !== 'idle';
  }

  public setRiderVisualOffsetY(offsetY: number): void {
    this.riderVisualOffsetY = Math.max(0, offsetY);
  }

  public hasManualMovementInput(): boolean {
    const left =
      this.heldCodes.has(this.keyBindings.moveLeft) ||
      this.heldCodes.has('ArrowLeft') ||
      virtualInputBridge.moveLeft;
    const right =
      this.heldCodes.has(this.keyBindings.moveRight) ||
      this.heldCodes.has('ArrowRight') ||
      virtualInputBridge.moveRight;
    const jump =
      this.heldCodes.has(this.keyBindings.jump) || virtualInputBridge.jumpHeld;
    const vertical =
      this.heldCodes.has('KeyW') ||
      this.heldCodes.has('KeyS') ||
      this.heldCodes.has('ArrowUp') ||
      this.heldCodes.has('ArrowDown') ||
      Math.abs(virtualInputBridge.moveY) > 0.25;
    const shift = this.heldCodes.has('ShiftLeft') || this.heldCodes.has('ShiftRight');
    return left || right || jump || vertical || shift;
  }

  public hasSolidWallAtSide(grid: SolidTileGrid, sideDir: -1 | 1): boolean {
    return this.hasAdjacentSolidWall(grid, sideDir);
  }

  private hasAdjacentSolidWall(grid: SolidTileGrid, sideDir: -1 | 1): boolean {
    const probeX = sideDir < 0 ? this.body.x - 1.5 : this.body.x + this.body.width + 1.5;
    const tx = Math.floor(probeX / TILE_SIZE);
    if (tx < 0 || tx >= grid.width) {
      return false;
    }
    const topTy = Math.floor((this.body.y + 4) / TILE_SIZE);
    const botTy = Math.floor((this.body.y + this.body.height - 6) / TILE_SIZE);
    for (let ty = topTy; ty <= botTy; ty += 1) {
      if (ty >= 0 && ty < grid.height && isBlockSolid(grid.getFg(tx, ty))) {
        return true;
      }
    }
    return false;
  }

  private applyBodyFeedback(dtSec: number): void {
    if (!this.body.grounded && !this.isInWaterVisual && !this.isClimbing) {
      if (!this.airborneTrackingActive) {
        this.airborneTrackingActive = true;
        this.airbornePeakY = this.body.y;
      } else if (this.body.y < this.airbornePeakY) {
        this.airbornePeakY = this.body.y;
      }
      if (this.body.vy > this.maxAirFallVy) {
        this.maxAirFallVy = this.body.vy;
      }
    }

    if (this.body.justJumped) {
      this.scaleX = 0.86;
      this.scaleY = 1.16;
      this.maxAirFallVy = 0;
      this.airborneTrackingActive = true;
      this.airbornePeakY = this.body.y;
    } else if (this.body.justLanded) {
      const hardFall = this.maxAirFallVy >= 210 && !this.isInWaterVisual;
      this.scaleX = hardFall ? 1.18 : 1.12;
      this.scaleY = hardFall ? 0.84 : 0.9;
      if (hardFall) {
        this.pendingLandedHard = true;
      }
      if (this.airborneTrackingActive && !this.isInWaterVisual) {
        const fallTiles = Math.max(0, (this.body.y - this.airbornePeakY) / TILE_SIZE);
        if (fallTiles > 1) {
          this.pendingLandedFallTiles = Math.max(this.pendingLandedFallTiles, fallTiles);
        }
      }
      this.airborneTrackingActive = false;
      this.airbornePeakY = this.body.y;
      this.maxAirFallVy = 0;
    } else if (this.body.grounded) {
      this.airborneTrackingActive = false;
      this.airbornePeakY = this.body.y;
    }

    if (this.runningDustCooldownSec > 0) {
      this.runningDustCooldownSec = Math.max(0, this.runningDustCooldownSec - dtSec);
    }
    if (
      this.body.grounded &&
      !this.isInWaterVisual &&
      Math.abs(this.body.vx) > 90 &&
      this.runningDustCooldownSec <= 0
    ) {
      this.pendingRunningDust = true;
      this.runningDustCooldownSec = 0.17;
    }

    if (this.flashTimerSec > 0) {
      this.flashTimerSec = Math.max(0, this.flashTimerSec - dtSec);
    }
    this.auraPulseSec += dtSec;

    this.updateDashTrail(dtSec);
    this.syncVisuals(dtSec);
  }

  private updateDashTrail(dtSec: number): void {
    this.trailGraphics.clear();

    const centerX = this.body.x + this.body.width / 2;
    const centerY = this.body.y + this.body.height * 0.5;

    if (this.dashGhosts.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.dashGhosts.length; i += 1) {
        const g = this.dashGhosts[i];
        g.ageSec += dtSec;
        if (g.ageSec >= g.ttlSec) {
          continue;
        }
        const alpha = (1 - g.ageSec / g.ttlSec) * 0.42;
        this.trailGraphics.fillStyle(0x38bdf8, alpha);
        this.trailGraphics.fillRoundedRect(g.x - 7, g.y - 19, 14, 38, 4);
        this.dashGhosts[writeIdx] = g;
        writeIdx += 1;
      }
      this.dashGhosts.length = writeIdx;
    }

    // v2.0.0+: Subtle equipped armor pixel aura when upgraded (+3+) or gem-socketed
    const armorAuraColor = this.armorVisuals.armorAuraColor ?? null;
    if (armorAuraColor !== null && this.graphicsQuality !== 'performance') {
      const auraPulse = 0.22 + Math.sin(this.auraPulseSec * 4.2) * 0.08;
      this.trailGraphics.lineStyle(1.4, armorAuraColor, auraPulse);
      this.trailGraphics.strokeRoundedRect(
        Math.round(centerX - 10),
        Math.round(this.body.y - 3),
        20,
        44,
        4
      );
    }

    // Water Shield aura ring around 24x44 Terraria-scale player
    if (this.isShieldedVisual) {
      const pulse = 1 + Math.sin(this.auraPulseSec * 6) * 0.08;
      const radius = 24 * pulse;
      this.trailGraphics.fillStyle(0x38bdf8, 0.16);
      this.trailGraphics.fillCircle(centerX, centerY, radius);
      this.trailGraphics.lineStyle(1.8, 0x7dd3fc, 0.88);
      this.trailGraphics.strokeCircle(centerX, centerY, radius);
    }

    // Stunned orbiting star indicator above head
    if (this.isStunnedVisual) {
      const headY = this.body.y - 7;
      const starX = centerX + Math.cos(this.auraPulseSec * 10) * 7;
      const starX2 = centerX - Math.cos(this.auraPulseSec * 10) * 7;
      this.trailGraphics.fillStyle(0xfacc15, 0.95);
      this.trailGraphics.fillCircle(starX, headY, 2);
      this.trailGraphics.fillCircle(starX2, headY, 1.5);
    }
  }

  private readInput(): PlayerInputState {
    const left =
      this.heldCodes.has(this.keyBindings.moveLeft) ||
      this.heldCodes.has('ArrowLeft') ||
      virtualInputBridge.moveLeft;
    const right =
      this.heldCodes.has(this.keyBindings.moveRight) ||
      this.heldCodes.has('ArrowRight') ||
      virtualInputBridge.moveRight;
    const jumpHeld =
      this.heldCodes.has(this.keyBindings.jump) || virtualInputBridge.jumpHeld;
    const virtualJumpPressed = virtualInputBridge.consumeJumpJustPressed();
    const jumpPressed = (jumpHeld && !this.wasJumpHeld) || virtualJumpPressed;
    this.wasJumpHeld = jumpHeld;

    return {
      left,
      right,
      jumpPressed,
      jumpHeld,
    };
  }

  private readVerticalAxis(): number {
    const up = this.heldCodes.has('KeyW') || this.heldCodes.has('ArrowUp');
    const down = this.heldCodes.has('KeyS') || this.heldCodes.has('ArrowDown');
    const keyAxis = (down ? 1 : 0) - (up ? 1 : 0);
    if (keyAxis !== 0) {
      return keyAxis;
    }
    return Math.abs(virtualInputBridge.moveY) > 0.25 ? virtualInputBridge.moveY : 0;
  }

  private syncVisuals(dtSec: number): void {
    const damp = dtSec > 0 ? 1 - Math.exp(-16 * dtSec) : 1;
    this.scaleX += (1 - this.scaleX) * damp;
    this.scaleY += (1 - this.scaleY) * damp;
    this.attackLeanRad *= dtSec > 0 ? Math.exp(-14 * dtSec) : 0;
    if (Math.abs(this.attackLeanRad) < 0.002) {
      this.attackLeanRad = 0;
    }

    const isMovingGrounded = this.body.grounded && Math.abs(this.body.vx) > 8;
    const isIdleGrounded = this.body.grounded && Math.abs(this.body.vx) <= 8;
    const breathWave = isIdleGrounded ? Math.sin(this.auraPulseSec * 3.2) : 0;
    const visualScaleX = this.scaleX * (1 - breathWave * 0.015);
    const visualScaleY = this.scaleY * (1 + breathWave * 0.024);
    const walkTilt =
      !this.isMountedVisual && isMovingGrounded
        ? Math.sin(this.body.walkDistance * 0.25) * 0.04
        : 0;
    const airTilt = !this.body.grounded
      ? Math.max(-0.08, Math.min(0.08, (this.body.vx / 260) * 0.06)) *
        (this.isMountedVisual ? 0.55 : 1)
      : 0;
    const facingDir = this.body.facing === 'left' ? -1 : 1;
    const riderX = Math.round(
      this.body.x + this.body.width / 2 + this.riderVisualOffsetX * facingDir
    );
    const riderY = Math.round(
      this.body.y + this.body.height - this.riderVisualOffsetY + this.riderBobOffsetY
    );

    this.sprite.setPosition(riderX, riderY);
    this.sprite.setScale(visualScaleX, visualScaleY);
    this.sprite.setRotation(walkTilt + airTilt + this.attackLeanRad);
    this.sprite.setFlipX(this.body.facing === 'left');

    // v3.6.2 Natural Dark-Cave Character Shading: smoothly tint hero by local tile light (0..1)
    // Cool dark-blue cave floor at light 0 (R:0.38, G:0.42, B:0.50) -> full bright 0xffffff at light 15.
    const lightCurve = Math.pow(this.ambientLightRatio, 0.78);
    const r = Math.round((0.38 + 0.62 * lightCurve) * 255);
    const g = Math.round((0.42 + 0.58 * lightCurve) * 255);
    const b = Math.round((0.50 + 0.50 * lightCurve) * 255);
    this.currentAmbientTint = (r << 16) | (g << 8) | b;

    if (this.flashTimerSec > 0) {
      this.sprite.setTint(this.flashTint);
      this.sprite.setAlpha(1);
    } else if (this.iframeBlinkRemainingMs > 0) {
      const blinkWhite = Math.floor(this.iframeBlinkRemainingMs / 70) % 2 === 0;
      this.sprite.setTint(blinkWhite ? 0xffffff : 0xbae6fd);
      this.sprite.setAlpha(blinkWhite ? 0.52 : 0.92);
    } else if (this.dashState.isInvulnerable) {
      this.sprite.setTint(0x7dd3fc);
      this.sprite.setAlpha(0.62);
    } else if (this.statusTintVisual !== null) {
      this.sprite.setTint(this.statusTintVisual);
      this.sprite.setAlpha(1);
    } else if (this.ambientLightRatio < 0.98) {
      this.sprite.setTint(this.currentAmbientTint);
      this.sprite.setAlpha(1);
    } else {
      this.sprite.clearTint();
      this.sprite.setAlpha(1);
    }

    const dtMs = dtSec * 1000;
    if (this.hurtAnimTimerMs > 0) {
      this.hurtAnimTimerMs = Math.max(0, this.hurtAnimTimerMs - dtMs);
    }

    const nextAnimState = resolvePlayerAnimState({
      vx: this.body.vx,
      vy: this.body.vy,
      onGround: this.body.grounded,
      isClimbing: this.isClimbing,
      isSwimming: this.isInWaterVisual,
      isAttacking: this.weaponSwingRemainingMs > 0,
      hurtTimerMs: this.hurtAnimTimerMs,
    });

    if (nextAnimState !== this.animState) {
      this.animState = nextAnimState;
      this.animFrame = 0;
      this.animTimerMs = 0;
    } else if (this.animState === 'attack') {
      const progress =
        this.weaponSwingTotalMs > 0
          ? 1 - this.weaponSwingRemainingMs / this.weaponSwingTotalMs
          : 0;
      this.animFrame = progress < 0.45 ? 0 : 1;
    } else {
      const shouldAdvance =
        this.animState !== 'climb' || Math.abs(this.body.vy) > 4 || Math.abs(this.body.vx) > 4;
      if (shouldAdvance && dtMs > 0) {
        const stepped = advanceAnimFrame(
          this.animFrame,
          this.animTimerMs,
          dtMs,
          PLAYER_ANIM_FRAME_COUNTS[this.animState],
          PLAYER_ANIM_FRAME_DURATION_MS[this.animState]
        );
        this.animFrame = stepped.frame;
        this.animTimerMs = stepped.timerMs;
      }
    }

    if (this.heroPixelSprite) {
      this.sprite.setVisible(false);
      this.heroPixelSprite.setVisible(true);
      this.heroPixelSprite.setPosition(riderX, riderY);
      this.heroPixelSprite.setScale(
        this.heroPixelScale * visualScaleX,
        this.heroPixelScale * visualScaleY
      );
      this.heroPixelSprite.setRotation(!this.body.grounded ? airTilt * 0.4 : 0);
      this.heroPixelSprite.setFlipX(resolveSpriteFlipX('hero', facingDir as 1 | -1));

      if (this.flashTimerSec > 0) {
        this.heroPixelSprite.setTint(this.flashTint);
        this.heroPixelSprite.setAlpha(1);
      } else if (this.iframeBlinkRemainingMs > 0) {
        const blinkWhite = Math.floor(this.iframeBlinkRemainingMs / 70) % 2 === 0;
        this.heroPixelSprite.setTint(blinkWhite ? 0xffffff : 0xbae6fd);
        this.heroPixelSprite.setAlpha(blinkWhite ? 0.54 : 0.92);
      } else if (this.dashState.isInvulnerable) {
        this.heroPixelSprite.setTint(0x7dd3fc);
        this.heroPixelSprite.setAlpha(0.64);
      } else if (this.statusTintVisual !== null) {
        this.heroPixelSprite.setTint(this.statusTintVisual);
        this.heroPixelSprite.setAlpha(1);
      } else if (this.ambientLightRatio < 0.98) {
        this.heroPixelSprite.setTint(this.currentAmbientTint);
        this.heroPixelSprite.setAlpha(1);
      } else {
        this.heroPixelSprite.clearTint();
        this.heroPixelSprite.setAlpha(1);
      }

      const isMeleeAttackSwing =
        this.weaponSwingRemainingMs > 0 &&
        this.weaponSwingStyle !== 'mine' &&
        this.weaponSwingStyle !== 'bow_release' &&
        this.heldItemVisual?.kind === 'weapon' &&
        this.heldItemVisual.weaponType !== 'bow' &&
        this.heldItemVisual.weaponType !== 'crossbow' &&
        this.heldItemVisual.weaponType !== 'spellbook';

      let heroAction: PixelSpriteAction = 'idle';
      if (this.heroDeadVisual) {
        heroAction = 'death';
      } else if (this.hurtAnimTimerMs > 0) {
        heroAction = 'hit';
      } else if (isMeleeAttackSwing) {
        heroAction = this.heroAttackCombo === 0 ? 'attack1' : 'attack2';
      } else if (!this.body.grounded && !this.isClimbing && !this.isInWaterVisual) {
        heroAction = this.body.vy < -20 ? 'jump' : 'fall';
      } else if (
        Math.abs(this.body.vx) > 8 ||
        (this.isClimbing && Math.abs(this.body.vy) > 4) ||
        this.isInWaterVisual
      ) {
        heroAction = 'move';
      }

      const animKey = pixelSpriteLoader.getActionAnimKey(this.scene, 'hero', heroAction);
      if (animKey) {
        const shouldRestartAttack =
          this.heroAttackRestartPending &&
          (heroAction === 'attack1' || heroAction === 'attack2');
        if (animKey !== this.heroCurrentAnimKey || shouldRestartAttack) {
          this.heroPixelSprite.play(animKey, false);
          this.heroCurrentAnimKey = animKey;
          if (shouldRestartAttack) {
            this.heroAttackRestartPending = false;
          }
        }
      }
    } else {
      const activePose = resolveHeroPoseId(this.animState, this.animFrame, this.isMountedVisual);
      const bakedKey = this.activeBakedPoseKeys?.[activePose];
      if (bakedKey && this.scene.textures.exists(bakedKey)) {
        if (bakedKey !== this.currentTextureKey) {
          this.sprite.setTexture(bakedKey);
          this.currentTextureKey = bakedKey;
        }
      } else {
        const defaultKey = this.resolveDefaultAnimationAssetKey(activePose);
        if (defaultKey !== this.currentTextureKey) {
          const safeKey = assetRegistry.ensureTexture(this.scene, defaultKey);
          this.sprite.setTexture(safeKey);
          this.currentTextureKey = safeKey;
        }
      }
    }

    this.renderHeldItemVisual();
    this.renderOffhandLightVisual();
    this.renderGrappleChain();
  }

  /**
   * Bakes & caches 15 crisp 28x44 composite hero+armor textures ONLY when equipment or
   * hideHelmet changes (0 per-frame Graphics draw calls; bounded LRU cache max 6 loadouts).
   */
  private syncEquipmentTextures(visuals: PlayerArmorVisuals): void {
    const loadout: HeroVisualLoadout = {
      helmetItemId: visuals.helmetItemId,
      chestItemId: visuals.chestItemId,
      legsItemId: visuals.legsItemId,
      hideHelmet: visuals.hideHelmet,
    };
    const nextSig = buildEquipmentVisualSignature(loadout);
    if (nextSig === this.activeVisualSignature) {
      return;
    }
    this.activeVisualSignature = nextSig;

    if (isDefaultUnarmoredLoadout(loadout)) {
      this.activeBakedPoseKeys = null;
      return;
    }

    const cached = this.bakedLoadoutCache.get(nextSig);
    if (cached) {
      // Refresh LRU recency
      this.bakedLoadoutCache.delete(nextSig);
      this.bakedLoadoutCache.set(nextSig, cached);
      this.activeBakedPoseKeys = cached;
      return;
    }

    // Bounded LRU eviction (max 6 loadouts) so switching armor sets never leaks textures
    const MAX_CACHED_LOADOUTS = 6;
    if (this.bakedLoadoutCache.size >= MAX_CACHED_LOADOUTS) {
      const oldest = this.bakedLoadoutCache.entries().next();
      if (!oldest.done) {
        const [oldestSig, oldestKeys] = oldest.value;
        this.bakedLoadoutCache.delete(oldestSig);
        destroyHeroLoadoutTextures(this.scene, oldestKeys);
      }
    }

    const baked = bakeHeroLoadoutTextures(this.scene, loadout, nextSig);
    this.bakedLoadoutCache.set(nextSig, baked);
    this.activeBakedPoseKeys = baked;
  }

  private renderHeldItemVisual(): void {
    this.weaponFxGraphics.clear();
    const held = this.heldItemVisual;
    if (!held || !held.iconKey) {
      this.heldItemSprite.setVisible(false);
      this.weaponTipActive = false;
      return;
    }

    const overrideTex = itemIconOverrideLoader.resolvePhaserOverrideTexture(
      this.scene,
      held.iconKey
    );
    const desiredTexKey = overrideTex
      ? overrideTex.textureKey
      : assetRegistry.ensureIconTexture(this.scene, held.iconKey);
    if (held.iconKey !== this.heldItemTextureKey || desiredTexKey !== this.heldItemResolvedTexKey) {
      this.heldItemSprite.setTexture(desiredTexKey);
      this.heldItemTextureKey = held.iconKey;
      this.heldItemResolvedTexKey = desiredTexKey;
      this.heldItemBaseScale = overrideTex
        ? computeAspectFitWorldScale(
            overrideTex.width,
            overrideTex.height,
            HELD_ITEM_OVERRIDE_MAX_WORLD_PX
          )
        : 1;
    }

    const facingDir = this.body.facing === 'left' ? -1 : 1;
    const cx = Math.round(
      this.body.x + this.body.width / 2 + this.riderVisualOffsetX * facingDir
    );
    const feetY = Math.round(
      this.body.y + this.body.height - this.riderVisualOffsetY + this.riderBobOffsetY
    );
    const activePose = resolveHeroPoseId(this.animState, this.animFrame, this.isMountedVisual);
    const handAnchor = HERO_POSE_LAYOUTS[activePose].frontHand;
    const handBaseOffsetX = (handAnchor.x - HERO_CENTER_X) * facingDir;
    const handY = feetY - (HERO_SPRITE_HEIGHT - handAnchor.y);
    const idleBob = Math.sin(this.auraPulseSec * 3.4) * 0.45;
    const walkSway =
      this.body.grounded && Math.abs(this.body.vx) > 8
        ? Math.sin(this.body.walkDistance * 0.25) * 0.7
        : 0;
    const wType = held.weaponType;
    const isBlock = held.kind === 'block';

    // v3.4.1 Dedicated Cursor-Aimed Bow Rendering (zero melee thrust jabbing)
    if (wType === 'bow') {
      const shoulderX = cx + facingDir * 2;
      const shoulderY = handY - 4 + idleBob * 0.3;
      const aimAngle = this.aimWorldPointVisual
        ? Math.atan2(
            this.aimWorldPointVisual.y - shoulderY,
            this.aimWorldPointVisual.x - shoulderX
          )
        : facingDir < 0
          ? Math.PI
          : 0;
      const drawRatio = Math.max(0, Math.min(1, held.bowChargeRatio ?? 0));
      const releaseProgress =
        this.weaponSwingRemainingMs > 0 && this.weaponSwingStyle === 'bow_release'
          ? 1 - this.weaponSwingRemainingMs / this.weaponSwingTotalMs
          : 0;
      const recoilPx = releaseProgress > 0 ? Math.sin(releaseProgress * Math.PI) * 2.2 : 0;
      // Extend bow arm forward toward cursor while drawing; snap back subtly on arrow release
      const bowReach = 8.5 + drawRatio * 2.0 - recoilPx;
      const cosA = Math.cos(aimAngle);
      const sinA = Math.sin(aimAngle);
      const bowX = shoulderX + cosA * bowReach;
      const bowY = shoulderY + sinA * bowReach;
      const aimingLeft = cosA < 0;

      this.heldItemSprite.setVisible(true);
      this.heldItemSprite.setPosition(Math.round(bowX), Math.round(bowY));
      this.heldItemSprite.setOrigin(0.5, 0.5);
      // Bow icon grids curve on the left (x=2..4); flipX=true orients bow stave along +X at rotation=0
      this.heldItemSprite.setFlipX(true);
      this.heldItemSprite.setFlipY(aimingLeft);
      this.heldItemSprite.setRotation(aimAngle);
      this.heldItemSprite.setScale(1.0 + drawRatio * 0.06);
      this.heldItemSprite.setAlpha(this.dashState.isInvulnerable ? 0.62 : 1);
      if (this.ambientLightRatio < 0.98) {
        this.heldItemSprite.setTint(this.currentAmbientTint);
      } else {
        this.heldItemSprite.clearTint();
      }

      // Draw taut bowstring pull + nocked arrow shaft while charging, or subtle string flash on release
      const perpX = -sinA;
      const perpY = cosA;
      const tipHalfSpan = 6;
      const topTipX = bowX - cosA * 1.5 + perpX * tipHalfSpan;
      const topTipY = bowY - sinA * 1.5 + perpY * tipHalfSpan;
      const botTipX = bowX - cosA * 1.5 - perpX * tipHalfSpan;
      const botTipY = bowY - sinA * 1.5 - perpY * tipHalfSpan;

      if (drawRatio > 0.04) {
        const pullDepth = 3.0 + drawRatio * 5.0;
        const nockX = bowX - cosA * pullDepth;
        const nockY = bowY - sinA * pullDepth;
        const tipX = bowX + cosA * (8 + drawRatio * 2.5);
        const tipY = bowY + sinA * (8 + drawRatio * 2.5);

        this.weaponFxGraphics.lineStyle(1, 0xf8fafc, 0.88);
        this.weaponFxGraphics.lineBetween(topTipX, topTipY, nockX, nockY);
        this.weaponFxGraphics.lineBetween(botTipX, botTipY, nockX, nockY);
        this.weaponFxGraphics.lineStyle(1.6, drawRatio >= 0.85 ? 0xfef08a : 0xf1f5f9, 0.96);
        this.weaponFxGraphics.lineBetween(nockX, nockY, tipX, tipY);
        this.weaponFxGraphics.fillStyle(drawRatio >= 0.85 ? 0xfef08a : 0xf97316, 0.92);
        this.weaponFxGraphics.fillCircle(tipX, tipY, drawRatio >= 0.85 ? 2.4 : 1.7);
      } else if (releaseProgress > 0 && releaseProgress < 0.7) {
        const flashAlpha = (1 - releaseProgress / 0.7) * 0.75;
        this.weaponFxGraphics.lineStyle(1.2, 0xfef9c3, flashAlpha);
        this.weaponFxGraphics.lineBetween(topTipX, topTipY, botTipX, botTipY);
      }

      this.weaponTipActive = false;
      return;
    }

    let offsetX = handBaseOffsetX + (isBlock ? facingDir * 2 : facingDir * 1);
    let offsetY = isBlock ? 1 + idleBob + Math.abs(walkSway) * 0.4 : idleBob;
    let rotationRad = isBlock ? facingDir * 0.08 : facingDir > 0 ? 0.14 : -0.14;
    let scale = isBlock ? 0.55 : 1.0;

    if (wType === 'greatsword') {
      scale = 1.28;
      offsetX = handBaseOffsetX;
      offsetY = -2 + idleBob;
      rotationRad = facingDir * -0.42;
    } else if (wType === 'warhammer') {
      scale = 1.22;
      offsetX = handBaseOffsetX + facingDir * 1;
      offsetY = -2 + idleBob;
      rotationRad = facingDir * -0.26;
    } else if (wType === 'dagger') {
      scale = 0.88;
      offsetX = handBaseOffsetX + facingDir * 2;
      offsetY = 1 + idleBob;
      rotationRad = facingDir * 0.38;
    } else if (wType === 'crossbow') {
      scale = 1.0;
      offsetX = handBaseOffsetX + facingDir * 3;
      offsetY = -1 + idleBob * 0.5;
      rotationRad = 0;
    } else if (wType === 'spellbook') {
      scale = 0.92;
      offsetX = handBaseOffsetX + facingDir * 6;
      offsetY = -6 + Math.sin(this.auraPulseSec * 5.2) * 2.2;
      rotationRad = Math.sin(this.auraPulseSec * 3.1) * 0.12;
      // Subtle floating arcane aura behind grimoire
      this.weaponFxGraphics.lineStyle(1.2, 0x38bdf8, 0.72);
      this.weaponFxGraphics.strokeCircle(cx + offsetX, handY + offsetY - 1, 8.5);
    }

    if (this.isBlockingVisual && held.kind === 'shield') {
      offsetX = facingDir * 9;
      offsetY = -1;
      rotationRad = 0;
      scale = 1.08;
    } else if (this.weaponSwingRemainingMs > 0) {
      const progress = 1 - this.weaponSwingRemainingMs / this.weaponSwingTotalMs;
      if (wType === 'crossbow') {
        const recoil = Math.sin(progress * Math.PI);
        offsetX = facingDir * (9 - recoil * 3.2);
        rotationRad = facingDir * (-recoil * 0.14);
      } else if (wType === 'spellbook') {
        const pulse = Math.sin(progress * Math.PI);
        offsetX = facingDir * (13 + pulse * 3.2);
        offsetY = -7 - pulse * 2.2;
        scale = 0.92 + pulse * 0.16;
      } else if (this.weaponSwingStyle === 'thrust') {
        const thrustWave = Math.sin(progress * Math.PI);
        offsetX = facingDir * (7 + thrustWave * (wType === 'dagger' ? 6.5 : 9));
        offsetY = -1;
        rotationRad = facingDir * (0.45 + thrustWave * 0.24);
      } else if (this.weaponSwingStyle === 'bash') {
        const bashWave = Math.sin(progress * Math.PI);
        offsetX = facingDir * (8 + bashWave * 6);
        rotationRad = facingDir * (bashWave * 0.34);
      } else if (isBlock) {
        const placeWave = Math.sin(progress * Math.PI);
        offsetX = facingDir * (8 + placeWave * 3.5);
        offsetY = 2 - placeWave * 2;
        rotationRad = facingDir * (0.08 + placeWave * 0.25);
      } else {
        // Crisp overhead-to-forward slash arc (wider for greatsword/warhammer)
        const arcSpan = wType === 'greatsword' || wType === 'warhammer' ? 2.75 : 2.35;
        const swingAngle = -1.25 + progress * arcSpan;
        rotationRad = facingDir * swingAngle;
        offsetX = facingDir * (7 + Math.sin(progress * Math.PI) * 4.5);
        offsetY = -2 + progress * 3;
      }
    } else if (held.isMining) {
      const chopWave = Math.sin(this.auraPulseSec * 24);
      if (isBlock) {
        offsetX = facingDir * (8 + Math.max(0, chopWave) * 2.5);
        rotationRad = facingDir * (0.1 + chopWave * 0.25);
      } else {
        rotationRad = facingDir * (-0.35 + chopWave * 0.85);
        offsetX = facingDir * (7 + Math.max(0, chopWave) * 3);
      }
    }

    const useCenterOrigin = isBlock || wType === 'spellbook' || wType === 'crossbow';
    const handledByHeroPixelSprite =
      this.heroPixelSprite !== null &&
      held.kind === 'weapon' &&
      wType !== 'crossbow' &&
      wType !== 'spellbook';
    this.heldItemSprite.setVisible(!handledByHeroPixelSprite);
    this.heldItemSprite.setPosition(Math.round(cx + offsetX), Math.round(handY + offsetY));
    this.heldItemSprite.setFlipX(facingDir < 0);
    this.heldItemSprite.setFlipY(false);
    this.heldItemSprite.setOrigin(
      useCenterOrigin ? 0.5 : facingDir < 0 ? 0.78 : 0.22,
      useCenterOrigin ? 0.5 : 0.78
    );
    this.heldItemSprite.setRotation(rotationRad);
    this.heldItemSprite.setScale(scale * this.heldItemBaseScale);
    this.heldItemSprite.setAlpha(this.dashState.isInvulnerable ? 0.62 : 1);
    if (!held.isSelfLuminous && this.ambientLightRatio < 0.98) {
      this.heldItemSprite.setTint(this.currentAmbientTint);
    } else {
      this.heldItemSprite.clearTint();
    }

    // v2.0.0+: Held weapon tip glow for +3..+5 upgrades or socketed elemental gems
    const upgLvl = held.upgradeLevel ?? 0;
    const gemColors = held.gemColors ?? [];
    const hasGlow = (upgLvl >= 3 || gemColors.length > 0) && held.kind === 'weapon';
    if (hasGlow) {
      const tipDist = wType === 'greatsword' || wType === 'warhammer' ? 14 : 11;
      const tipAngle = rotationRad - (facingDir > 0 ? Math.PI * 0.25 : Math.PI * 0.75);
      const tipX = cx + offsetX + Math.cos(tipAngle) * tipDist;
      const tipY = handY + offsetY + Math.sin(tipAngle) * tipDist;
      this.weaponTipWorldX = tipX;
      this.weaponTipWorldY = tipY;
      this.weaponTipActive = true;

      if (this.graphicsQuality !== 'performance') {
        const primaryGlow = gemColors.length > 0 ? gemColors[0] : 0xfacc15;
        const pulse = 0.55 + Math.sin(this.auraPulseSec * 6.5) * 0.25;
        this.weaponFxGraphics.fillStyle(primaryGlow, 0.28 * pulse);
        this.weaponFxGraphics.fillCircle(tipX, tipY, upgLvl >= 5 ? 5.2 : 4);
        this.weaponFxGraphics.fillStyle(0xffffff, 0.65 * pulse);
        this.weaponFxGraphics.fillRect(Math.round(tipX - 1), Math.round(tipY - 1), 2, 2);
        if (gemColors.length > 1) {
          this.weaponFxGraphics.fillStyle(gemColors[1], 0.45 * pulse);
          this.weaponFxGraphics.fillCircle(tipX - facingDir * 2.5, tipY + 2, 2.2);
        }
      }
    } else {
      this.weaponTipActive = false;
    }
  }

  private renderOffhandLightVisual(): void {
    const offhand = this.offhandLightVisual;
    if (!offhand || !offhand.iconKey) {
      this.offhandItemSprite.setVisible(false);
      return;
    }

    if (offhand.iconKey !== this.offhandTextureKey) {
      const safeKey = assetRegistry.ensureIconTexture(this.scene, offhand.iconKey);
      this.offhandItemSprite.setTexture(safeKey);
      this.offhandTextureKey = offhand.iconKey;
    }

    const facingDir = this.body.facing === 'left' ? -1 : 1;
    const cx = Math.round(
      this.body.x + this.body.width / 2 + this.riderVisualOffsetX * facingDir
    );
    const feetY = Math.round(
      this.body.y + this.body.height - this.riderVisualOffsetY + this.riderBobOffsetY
    );
    const bob = Math.sin(this.auraPulseSec * 4.2 + 0.8) * 0.7;
    const flamePulse = 0.76 + Math.sin(this.auraPulseSec * 7.5) * 0.04;
    const torch = resolveOffhandTorchPosition(facingDir, this.isMountedVisual, bob);
    const offX = cx + torch.offsetX;
    const offY = feetY + torch.offsetY;

    this.offhandItemSprite.setVisible(true);
    this.offhandItemSprite.setDepth(torch.depth);
    this.offhandItemSprite.setPosition(Math.round(offX), Math.round(offY));
    this.offhandItemSprite.setFlipX(facingDir < 0);
    this.offhandItemSprite.setRotation(torch.rotationRad);
    this.offhandItemSprite.setScale(flamePulse);
    this.offhandItemSprite.setAlpha(this.dashState.isInvulnerable ? 0.62 : 0.96);
    this.offhandItemSprite.clearTint();

    if (this.graphicsQuality !== 'performance') {
      const tipX = offX + torch.flameTipOffsetX;
      const tipY = offY + torch.flameTipOffsetY;
      const glowPulse = 0.75 + Math.sin(this.auraPulseSec * 8.4) * 0.25;
      this.weaponFxGraphics.fillStyle(offhand.flameColor, 0.22 * glowPulse);
      this.weaponFxGraphics.fillCircle(tipX, tipY, 5.2);
      this.weaponFxGraphics.fillStyle(0xfff7cc, 0.68 * glowPulse);
      this.weaponFxGraphics.fillCircle(tipX, tipY, 1.8);
    }
  }

  private renderGrappleChain(): void {
    this.grappleGraphics.clear();
    if (this.grappleState.phase === 'idle') {
      return;
    }

    const startX = this.body.x + this.body.width / 2;
    const startY = this.body.y + this.body.height * 0.45;
    const endX = this.grappleState.hookX;
    const endY = this.grappleState.hookY;
    const dx = endX - startX;
    const dy = endY - startY;
    const dist = Math.hypot(dx, dy);

    // Metallic chain cable + segmented links
    this.grappleGraphics.lineStyle(2, 0x334155, 0.95);
    this.grappleGraphics.lineBetween(startX, startY, endX, endY);
    this.grappleGraphics.lineStyle(1, 0xcbd5e1, 0.9);
    this.grappleGraphics.lineBetween(startX, startY, endX, endY);

    if (dist > 8) {
      const linkCount = Math.min(24, Math.floor(dist / 8));
      this.grappleGraphics.fillStyle(0xe2e8f0, 0.92);
      for (let i = 1; i < linkCount; i += 1) {
        const t = i / linkCount;
        this.grappleGraphics.fillRect(
          Math.round(startX + dx * t - 1),
          Math.round(startY + dy * t - 1),
          2,
          2
        );
      }
    }

    // Iron claw head
    const angle = dist > 1 ? Math.atan2(dy, dx) : 0;
    const tipX = endX + Math.cos(angle) * 3;
    const tipY = endY + Math.sin(angle) * 3;
    const wingLeftX = endX + Math.cos(angle + 2.35) * 5;
    const wingLeftY = endY + Math.sin(angle + 2.35) * 5;
    const wingRightX = endX + Math.cos(angle - 2.35) * 5;
    const wingRightY = endY + Math.sin(angle - 2.35) * 5;

    this.grappleGraphics.lineStyle(2, 0x1e293b, 1);
    this.grappleGraphics.lineBetween(tipX, tipY, wingLeftX, wingLeftY);
    this.grappleGraphics.lineBetween(tipX, tipY, wingRightX, wingRightY);
    this.grappleGraphics.fillStyle(
      this.grappleState.phase === 'latched' ? 0xfbbf24 : 0xf1f5f9,
      1
    );
    this.grappleGraphics.fillCircle(endX, endY, 2.5);
  }

  private resolveDefaultAnimationAssetKey(activePose: HeroPoseId): AssetKey {
    switch (activePose) {
      case 'mount_sit':
        return ASSET_KEYS.PLAYER_MOUNT_SIT;
      case 'hurt':
        return ASSET_KEYS.PLAYER_HURT;
      case 'attack_0':
        return ASSET_KEYS.PLAYER_ATTACK_1;
      case 'attack_1':
        return ASSET_KEYS.PLAYER_ATTACK_2;
      case 'climb_0':
        return ASSET_KEYS.PLAYER_CLIMB_1;
      case 'climb_1':
        return ASSET_KEYS.PLAYER_CLIMB_2;
      case 'swim_0':
        return ASSET_KEYS.PLAYER_SWIM_1;
      case 'swim_1':
        return ASSET_KEYS.PLAYER_SWIM_2;
      case 'jump':
        return ASSET_KEYS.PLAYER_JUMP;
      case 'fall':
        return ASSET_KEYS.PLAYER_FALL;
      case 'walk_0':
        return ASSET_KEYS.PLAYER_WALK_1;
      case 'walk_1':
        return ASSET_KEYS.PLAYER_WALK_2;
      case 'walk_2':
        return ASSET_KEYS.PLAYER_WALK_3;
      case 'walk_3':
        return ASSET_KEYS.PLAYER_WALK_4;
      case 'idle_0':
        return ASSET_KEYS.PLAYER_IDLE;
      case 'idle_1':
      default:
        return ASSET_KEYS.PLAYER_IDLE_2;
    }
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.heldCodes.clear();
    this.dashGhosts.length = 0;
    for (const poseKeys of this.bakedLoadoutCache.values()) {
      destroyHeroLoadoutTextures(this.scene, poseKeys);
    }
    this.bakedLoadoutCache.clear();
    this.activeBakedPoseKeys = null;
    this.activeVisualSignature = '';
    this.trailGraphics.destroy();
    this.grappleGraphics.destroy();
    this.weaponFxGraphics.destroy();
    this.heldItemSprite.destroy();
    this.offhandItemSprite.destroy();
    this.heroPixelSprite?.destroy();
    this.heroPixelSprite = null;
    this.sprite.destroy();
  }
}
