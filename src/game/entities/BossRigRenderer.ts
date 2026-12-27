import Phaser from 'phaser';
import {
  buildBossPixelSpriteBundle,
  getBossPixelAnatomyConfig,
  type BossPixelAnatomyConfig,
  type BossPixelSpriteBundle,
  type BossRigSpriteFrameSet,
} from '../../assets/BossPixelSpriteFactory';
import type { BakedArticulatedPartBuffer } from '../../assets/BossRigPartsPack2';
import {
  computeSegmentTaperScale,
  type BossArchetypeAiState,
  type BossFantasticProfile,
  type BossSegmentNode,
  type BossTelegraphVisual,
} from '../../systems/bossKinematicsLogic';
import { BossVfxFactory } from './BossVfxFactory';
import type { ModernVfxLayer } from '../art/ModernVfxLayer';
import type { SvgTextureBaker } from '../art/SvgTextureBaker';
import { pixelSpriteLoader } from '../art/PixelSpriteLoader';
import {
  PIXEL_SPRITE_FAMILIES,
  resolveBossPixelSpriteConfig,
  resolveSpriteFlipX,
  type BossPixelSpriteConfig,
  type PixelSpriteAction,
} from '../art/PixelSpriteManifest';

export interface BossFantasticRenderInput {
  readonly profile: BossFantasticProfile;
  readonly aiState: BossArchetypeAiState;
  readonly segments: ReadonlyArray<BossSegmentNode>;
  readonly x: number;
  readonly y: number;
  readonly bodyHeight?: number;
  readonly isEnraged: boolean;
  readonly isHurtFlashing: boolean;
  readonly visible: boolean;
  readonly playerX?: number;
  readonly hpRatio?: number;
  readonly attackPoseActive?: boolean;
  readonly dtMs?: number;
}

const BLANK_PIXEL_TEX_KEY = '__boss_px_blank_1x1';
const MAX_SEGMENT_RIG_SLOTS = 16;
const MAX_AFTERIMAGE_SPRITES = 6;
const KRAKEN_TENTACLE_COUNT = 8;
const KRAKEN_WHIP_LINKS = 6;

/**
 * v4.7.6 Unified Articulated 1:1 Terraria Hard Pixel-Art Boss Renderer (`BossRigRenderer`).
 *
 * - Renders ALL 15/15 bosses (Pack 1: 1–8 and Pack 2: 9–15) through ONE unified
 *   1:1 world-pixel articulated rig pipeline (`scale = 1`, `FilterMode.NEAREST`,
 *   `imageSmoothingEnabled = false`) matching the 28x44 hero and 16x16 terrain tiles.
 * - Every boss is assembled inside a single owned `Phaser.GameObjects.Container` from
 *   anatomical sub-parts pivoted at real joints (shoulders, wings, branch arms, jaws,
 *   mandibles, tentacles, greatsword, crown, hips, wrists, neck, iris) — ZERO detached gaps.
 * - Consistent 4 animation states across all 15 bosses: `idle/move`, `telegraph/windup`,
 *   `attack`, and crisp 70ms warm highlight-tint `hitFlash` + ±2px recoil shake.
 * - Guaranteed leak-free cleanup: `destroyActiveRig()` kills all tweens and calls
 *   `activeRigContainer.destroy(true)` so despawned bosses leave ZERO ghost layers on screen.
 * - Zero vector circles/ellipses/arcs anywhere — 100% integer pixel plots via `fillRect`.
 */
export class BossRigRenderer {
  private readonly scene: Phaser.Scene;
  private readonly telegraphGfx: Phaser.GameObjects.Graphics;
  private readonly fxGfx: Phaser.GameObjects.Graphics;
  private readonly afterimageSprites: Phaser.GameObjects.Sprite[] = [];
  private readonly bakedBossIds = new Set<string>();

  private activeRigContainer: Phaser.GameObjects.Container | null = null;
  private activeRigBossId: string | null = null;
  private activeRigMode: 'rig' | 'pixel_sheet' | null = null;
  private readonly activeRigParts = new Map<string, Phaser.GameObjects.Sprite>();
  private activePixelBossSprite: Phaser.GameObjects.Sprite | null = null;
  private activePixelBossScale = 1;
  private activePixelBossAnimKey = '';
  private activePixelBossAttackCombo = 0;
  private wasPixelBossAttacking = false;
  private lastPixelBossX = 0;
  private modernVfx: ModernVfxLayer | null = null;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ensureBlankTexture();

    this.telegraphGfx = scene.add.graphics();
    this.telegraphGfx.setDepth(28);

    for (let i = 0; i < MAX_AFTERIMAGE_SPRITES; i += 1) {
      const ghost = scene.add.sprite(0, 0, BLANK_PIXEL_TEX_KEY);
      ghost.setDepth(30);
      ghost.setOrigin(0.5, 0.5);
      ghost.setVisible(false);
      this.afterimageSprites.push(ghost);
    }

    this.fxGfx = scene.add.graphics();
    this.fxGfx.setDepth(35);
  }

  /** Attaches optional VFX layer (keeps signature compatible with BossEntity/GameScene). */
  public setArtEngine(_baker: SvgTextureBaker | null, modernVfx: ModernVfxLayer | null): void {
    this.modernVfx = modernVfx;
  }

  public setVisible(visible: boolean): void {
    this.telegraphGfx.setVisible(visible);
    this.fxGfx.setVisible(visible);
    if (!visible) {
      this.hideAfterimages();
      if (this.activeRigContainer) {
        this.activeRigContainer.setVisible(false);
      }
      this.activePixelBossSprite?.setVisible(false);
    }
  }

  /**
   * Immediately destroys any active articulated rig container or pixel boss sprite,
   * clears telegraph/FX graphics, and hides every pooled afterimage sprite.
   * Called on boss death, player death, respawn, PT clear, and before new boss spawn.
   */
  public clear(): void {
    this.telegraphGfx.clear();
    this.fxGfx.clear();
    this.hideAfterimages();
    this.destroyActiveRig();
  }

  public destroyActiveRig(): void {
    if (this.activeRigContainer) {
      this.scene.tweens?.killTweensOf(this.activeRigContainer);
      for (const child of this.activeRigParts.values()) {
        child.removeAllListeners?.();
        child.anims?.stop();
        this.scene.tweens?.killTweensOf(child);
      }
      this.activeRigContainer.destroy(true);
      this.activeRigContainer = null;
    }
    if (this.activePixelBossSprite) {
      this.activePixelBossSprite.anims?.stop();
      this.scene.tweens?.killTweensOf(this.activePixelBossSprite);
      this.activePixelBossSprite.destroy();
      this.activePixelBossSprite = null;
    }
    this.activeRigParts.clear();
    this.activeRigBossId = null;
    this.activeRigMode = null;
    this.activePixelBossAnimKey = '';
    this.activePixelBossAttackCombo = 0;
    this.wasPixelBossAttacking = false;
  }

  public getLiveVisualCount(): number {
    let count = 0;
    if (this.activeRigContainer && this.activeRigContainer.visible) {
      count += 1 + this.activeRigParts.size;
    }
    if (this.activePixelBossSprite && this.activePixelBossSprite.visible) {
      count += 1;
    }
    for (const ghost of this.afterimageSprites) {
      if (ghost.visible) count += 1;
    }
    return count;
  }

  public destroy(): void {
    this.destroyActiveRig();
    this.telegraphGfx.destroy();
    this.fxGfx.destroy();
    for (const ghost of this.afterimageSprites) {
      ghost.destroy();
    }
  }

  public render(input: BossFantasticRenderInput): void {
    this.telegraphGfx.clear();
    this.fxGfx.clear();

    if (!input.visible) {
      this.hideAfterimages();
      this.destroyActiveRig();
      return;
    }

    const { profile, aiState, segments, isEnraged, isHurtFlashing } = input;
    const safeX = Number.isFinite(input.x) ? input.x : 0;
    const safeY = Number.isFinite(input.y) ? input.y : 0;

    try {
      const anatomy = getBossPixelAnatomyConfig(profile.bossId);
      const pixelCfg = resolveBossPixelSpriteConfig(profile.bossId);
      const usePixelSheet =
        pixelCfg !== null && pixelSpriteLoader.isFamilyReady(this.scene, pixelCfg.family);

      // 1. Crisp attack telegraphs & warning runes behind boss
      if (aiState.telegraph) {
        this.drawPixelTelegraph(aiState.telegraph, aiState.elapsedMs);
      }

      // 2. v5.1.0 Real 16-Bit Pixel-Art Boss Sprite Sheets (7 designated showcase bosses)
      //    or unified 1:1 articulated procedural pixel rigs (remaining 8 bosses & safe fallback).
      if (usePixelSheet && pixelCfg) {
        this.renderPixelSheetBoss(
          profile,
          pixelCfg,
          safeX,
          safeY,
          input.bodyHeight ?? profile.baseRadiusPx * 2,
          aiState,
          isEnraged,
          isHurtFlashing,
          input.attackPoseActive ?? false,
          input.playerX
        );
      } else {
        const bundle = this.ensureBundleTexturesLoaded(profile.bossId);
        this.renderArticulatedRigBoss(
          bundle,
          profile,
          anatomy,
          segments,
          safeX,
          safeY,
          aiState,
          isEnraged,
          isHurtFlashing
        );
      }

      // 3. Phase 2 enrage aura sparks
      if (isEnraged) {
        this.drawPixelEnrageAura(
          safeX,
          safeY,
          profile,
          segments,
          pixelCfg ? pixelCfg.auraColorHex : anatomy.palette.enrageGlow,
          pixelCfg ? pixelCfg.auraSecondaryHex : anatomy.palette.accentBright,
          aiState.elapsedMs
        );
      }
    } catch (err: unknown) {
      console.error(
        `[BossRigRenderer] Safe render guard caught error for boss "${profile.bossId}":`,
        err
      );
    }
  }

  private hideAfterimages(): void {
    for (const ghost of this.afterimageSprites) {
      ghost.setVisible(false);
    }
  }

  private ensureBlankTexture(): void {
    if (this.scene.textures.exists(BLANK_PIXEL_TEX_KEY)) return;
    const tex = this.scene.textures.createCanvas(BLANK_PIXEL_TEX_KEY, 1, 1);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 1, 1);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  private registerPixelBuffer(buf: {
    readonly key: string;
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8ClampedArray;
  }): void {
    if (!buf || !buf.key || buf.width <= 0 || buf.height <= 0) return;
    if (buf.rgba.length !== buf.width * buf.height * 4) return;
    if (this.scene.textures.exists(buf.key)) return;
    const canvasTex = this.scene.textures.createCanvas(buf.key, buf.width, buf.height);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.imageSmoothingEnabled = false;
    const imgData = ctx.createImageData(buf.width, buf.height);
    imgData.data.set(buf.rgba);
    ctx.putImageData(imgData, 0, 0);
    canvasTex.refresh();
    canvasTex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  private ensureBundleTexturesLoaded(bossId: string): BossPixelSpriteBundle {
    const bundle = buildBossPixelSpriteBundle(bossId);
    if (this.bakedBossIds.has(bundle.bossId)) {
      return bundle;
    }

    for (const part of Object.values(bundle.normalParts)) {
      this.registerPixelBuffer(part);
    }
    for (const part of Object.values(bundle.enragedParts)) {
      this.registerPixelBuffer(part);
    }

    this.bakedBossIds.add(bundle.bossId);
    return bundle;
  }

  private ensureArticulatedRigContainer(bundle: BossRigSpriteFrameSet): Phaser.GameObjects.Container {
    if (
      this.activeRigContainer &&
      this.activeRigBossId === bundle.bossId &&
      this.activeRigMode === 'rig'
    ) {
      return this.activeRigContainer;
    }

    this.destroyActiveRig();

    const container = this.scene.add.container(0, 0);
    container.setDepth(32);

    const addPart = (
      slotKey: string,
      partBuf: BakedArticulatedPartBuffer | undefined
    ): Phaser.GameObjects.Sprite => {
      if (!partBuf || !partBuf.key) {
        console.error(
          `[BossRigRenderer] Missing articulated part buffer for boss "${bundle.bossId}" slot "${slotKey}" — falling back safely.`
        );
        const fallbackSp = this.scene.add.sprite(0, 0, BLANK_PIXEL_TEX_KEY);
        fallbackSp.setOrigin(0.5, 0.5);
        fallbackSp.setScale(1, 1);
        container.add(fallbackSp);
        this.activeRigParts.set(slotKey, fallbackSp);
        return fallbackSp;
      }
      const sp = this.scene.add.sprite(0, 0, partBuf.key);
      const ox = Number.isFinite(partBuf.originX) ? partBuf.originX : 0.5;
      const oy = Number.isFinite(partBuf.originY) ? partBuf.originY : 0.5;
      sp.setOrigin(ox, oy);
      sp.setScale(1, 1);
      container.add(sp);
      this.activeRigParts.set(slotKey, sp);
      return sp;
    };

    const np = bundle.normalParts;
    switch (bundle.bossId) {
      // === PACK 1 (1–8): UNIFIED 1:1 ARTICULATED RIGS ===
      case 'ancient_root_guardian': {
        addPart('trunk', np.trunk);
        addPart('canopy', np.canopy);
        addPart('arm_l', np.arm_l);
        addPart('arm_r', np.arm_r);
        break;
      }
      case 'fire_guardian': {
        addPart('tail', np.tail);
        addPart('wing_l', np.wing_l);
        addPart('wing_r', np.wing_r);
        addPart('body', np.body);
        break;
      }
      case 'water_guardian': {
        // Core & royal crown sit inside the translucent gel dome; specular glints ride on top
        addPart('core', np.core);
        addPart('crown', np.crown);
        addPart('gel_body', np.gel_body);
        addPart('glint', np.glint);
        break;
      }
      case 'earth_guardian': {
        // World-space segmented rig inside single owned container (tail drawn first -> head on top)
        for (let i = MAX_SEGMENT_RIG_SLOTS - 1; i >= 1; i -= 1) {
          addPart(`seg_${i}`, i === MAX_SEGMENT_RIG_SLOTS - 1 ? np.tail : np.body_a);
        }
        addPart('mandible_l', np.mandible_l);
        addPart('mandible_r', np.mandible_r);
        addPart('seg_0', np.head);
        break;
      }
      case 'air_guardian': {
        addPart('tail', np.tail);
        addPart('leg_b', np.leg);
        addPart('wing_l', np.wing_l);
        addPart('body', np.body);
        addPart('leg_f', np.leg);
        addPart('head', np.head);
        addPart('wing_r', np.wing_r);
        break;
      }
      case 'lord_of_ancient_balance': {
        // World-space segmented celestial dragon rig inside single owned container
        for (let i = MAX_SEGMENT_RIG_SLOTS - 1; i >= 1; i -= 1) {
          addPart(`seg_${i}`, i === MAX_SEGMENT_RIG_SLOTS - 1 ? np.tail : np.body_a);
        }
        addPart('claw_rear', np.claw);
        addPart('claw_front', np.claw);
        addPart('jaw', np.jaw);
        addPart('seg_0', np.head);
        addPart('whisker_l', np.whisker);
        addPart('whisker_r', np.whisker);
        break;
      }
      case 'echo_fire_guardian': {
        addPart('cape', np.cape);
        addPart('leg_l', np.leg);
        addPart('leg_r', np.leg);
        addPart('torso', np.torso);
        addPart('head', np.head);
        addPart('greatsword', np.greatsword);
        break;
      }
      case 'echo_water_guardian': {
        // 8 multi-jointed 1:1 pixel tentacles rooted cleanly into dome underside + extending whip
        for (let i = 0; i < KRAKEN_TENTACLE_COUNT; i += 1) {
          addPart(`t${i}_b`, np.tentacle_base);
          addPart(`t${i}_m`, np.tentacle_mid);
          addPart(`t${i}_t`, np.tentacle_tip);
        }
        for (let w = 0; w < KRAKEN_WHIP_LINKS; w += 1) {
          addPart(
            `whip_${w}`,
            w < 2 ? np.tentacle_base : w < 4 ? np.tentacle_mid : np.tentacle_tip
          );
        }
        addPart('dome', np.dome);
        break;
      }

      // === PACK 2 (9–15): ARTICULATED RIGS (100% MATCHED PART KEYS) ===
      case 'echo_earth_guardian': {
        addPart('crystal_0', np.crystal);
        addPart('torso', np.torso);
        addPart('head', np.head);
        addPart('fist_l', np.fist_l);
        addPart('fist_r', np.fist_r);
        addPart('crystal_1', np.crystal);
        addPart('crystal_2', np.crystal);
        break;
      }
      case 'echo_air_guardian': {
        addPart('leg_bl', np.leg_bl);
        addPart('leg_fl', np.leg_fl);
        addPart('tail', np.tail);
        addPart('torso', np.torso);
        addPart('head', np.head);
        addPart('leg_br', np.leg_br);
        addPart('leg_fr', np.leg_fr);
        break;
      }
      case 'frost_lord': {
        addPart('cloak', np.cloak);
        addPart('pauldron_l', np.pauldron_l);
        addPart('pauldron_r', np.pauldron_r);
        addPart('head', np.head);
        addPart('staff', np.staff);
        break;
      }
      case 'storm_titan': {
        addPart('cape', np.cape);
        addPart('torso', np.torso);
        addPart('head', np.head);
        addPart('hammer', np.hammer);
        break;
      }
      case 'void_eye_devourer': {
        addPart('tendril_0', np.tendril);
        addPart('tendril_1', np.tendril);
        addPart('tendril_2', np.tendril);
        addPart('tendril_3', np.tendril);
        addPart('orb', np.orb_p1);
        addPart('pupil', np.pupil);
        break;
      }
      case 'crimson_pharaoh': {
        addPart('wrap_l', np.wraps);
        addPart('wrap_r', np.wraps);
        addPart('torso', np.torso);
        addPart('head', np.head);
        addPart('staff', np.staff);
        break;
      }
      case 'abyss_sovereign': {
        addPart('wing_l', np.wing_l);
        addPart('wing_r', np.wing_r);
        addPart('torso', np.torso);
        addPart('void_core', np.void_core);
        addPart('head', np.head);
        addPart('claw_l', np.claw);
        addPart('claw_r', np.claw);
        break;
      }
      default: {
        for (const [partId, partBuf] of Object.entries(np)) {
          addPart(partId, partBuf);
        }
        break;
      }
    }

    this.activeRigContainer = container;
    this.activeRigBossId = bundle.bossId;
    this.activeRigMode = 'rig';
    return container;
  }

  private renderPixelSheetBoss(
    profile: BossFantasticProfile,
    cfg: BossPixelSpriteConfig,
    x: number,
    y: number,
    bodyHeight: number,
    aiState: BossArchetypeAiState,
    isEnraged: boolean,
    isHurtFlashing: boolean,
    attackPoseActive: boolean,
    playerX: number | undefined
  ): void {
    const fam = PIXEL_SPRITE_FAMILIES[cfg.family];
    if (
      this.activeRigMode !== 'pixel_sheet' ||
      this.activeRigBossId !== profile.bossId ||
      !this.activePixelBossSprite
    ) {
      this.destroyActiveRig();
      const texKey =
        pixelSpriteLoader.getActionTextureKey(this.scene, cfg.family, 'idle') ??
        BLANK_PIXEL_TEX_KEY;
      const placement = pixelSpriteLoader.getPlacement(
        this.scene,
        cfg.family,
        cfg.targetVisualHeight
      );
      this.activePixelBossScale = placement.scale;
      this.activePixelBossSprite = this.scene.add
        .sprite(Math.round(x), Math.round(y), texKey)
        .setOrigin(placement.originX, placement.originY)
        .setScale(placement.scale)
        .setDepth(32);
      this.activeRigBossId = profile.bossId;
      this.activeRigMode = 'pixel_sheet';
      this.activePixelBossAnimKey = '';
      this.activePixelBossAttackCombo = 0;
      this.wasPixelBossAttacking = false;
      this.lastPixelBossX = x;
    }

    const sp = this.activePixelBossSprite;
    sp.setVisible(true);

    // Subtle ±2px recoil shake on hit + ground-foot or flying-center anchor alignment
    const hitShakeX = isHurtFlashing ? ((Math.floor(aiState.elapsedMs / 24) % 2 === 0 ? 1 : -1) * 2) : 0;
    const drawX = Math.round(x + hitShakeX);
    const drawY = fam.isFlying
      ? Math.round(y + Math.sin(aiState.elapsedMs * 0.004) * 3)
      : Math.round(y + bodyHeight * 0.5);

    const facingDir: 1 | -1 =
      typeof playerX === 'number' && Number.isFinite(playerX) && Math.abs(playerX - x) > 4
        ? playerX < x
          ? -1
          : 1
        : aiState.facing < 0
          ? -1
          : 1;

    const movedDx = Math.abs(x - this.lastPixelBossX);
    this.lastPixelBossX = x;

    const isAttackingNow =
      attackPoseActive ||
      aiState.aiPhase === 'attack' ||
      aiState.swoopActive;

    if (isAttackingNow && !this.wasPixelBossAttacking) {
      this.activePixelBossAttackCombo = (this.activePixelBossAttackCombo + 1) % 2;
    }
    this.wasPixelBossAttacking = isAttackingNow;

    let action: PixelSpriteAction = 'idle';
    if (isHurtFlashing) {
      action = 'hit';
    } else if (isAttackingNow) {
      action = this.activePixelBossAttackCombo === 0 ? 'attack1' : 'attack2';
    } else if (movedDx > 0.45 || aiState.aiPhase === 'move') {
      action = 'move';
    }

    const animKey = pixelSpriteLoader.getActionAnimKey(this.scene, cfg.family, action);
    if (animKey && animKey !== this.activePixelBossAnimKey) {
      sp.play(animKey, false);
      this.activePixelBossAnimKey = animKey;
    }

    // Subtle squash/stretch breath for slime boss & crisp scale for all pixel bosses
    const breath =
      cfg.particleStyle === 'slime'
        ? Math.sin(aiState.elapsedMs * 0.0065) * 0.045
        : Math.sin(aiState.elapsedMs * 0.004) * 0.015;
    const scaleX = this.activePixelBossScale * (1 + breath);
    const scaleY = this.activePixelBossScale * (1 - breath);

    sp.setPosition(drawX, drawY);
    sp.setScale(scaleX, scaleY);
    sp.setFlipX(resolveSpriteFlipX(cfg.family, facingDir));

    if (isHurtFlashing) {
      sp.setTintFill(0xfff4d2);
    } else {
      sp.clearTint();
      const tint = isEnraged ? (cfg.phase2TintHex ?? cfg.baseTintHex) : cfg.baseTintHex;
      if (tint !== undefined) {
        sp.setTint(tint);
      }
    }

    // Elemental aura glow & crisp drifting pixel particles
    this.drawPixelBossAuraAndAccessories(
      cfg,
      drawX,
      fam.isFlying ? drawY : Math.round(drawY - cfg.targetVisualHeight * 0.5),
      drawY,
      cfg.targetVisualHeight * (1 - breath),
      isEnraged,
      aiState.elapsedMs
    );

    // Hide rig afterimages for pixel-sheet bosses (keeps silhouette crisp)
    this.hideAfterimages();
  }

  private drawPixelBossAuraAndAccessories(
    cfg: BossPixelSpriteConfig,
    cx: number,
    centerY: number,
    feetY: number,
    visibleHeight: number,
    isEnraged: boolean,
    elapsedMs: number
  ): void {
    const g = this.fxGfx;
    const t = elapsedMs * 0.003;
    const auraColor = isEnraged ? cfg.auraSecondaryHex : cfg.auraColorHex;
    const particleCount = isEnraged ? 12 : 8;
    const orbitRx = Math.round(cfg.targetVisualHeight * 0.42);
    const orbitRy = Math.round(cfg.targetVisualHeight * 0.36);

    // Crisp pixel ambient elemental particles around the boss
    for (let i = 0; i < particleCount; i += 1) {
      const phase = t + (i / particleCount) * Math.PI * 2;
      let px = cx;
      let py = centerY;
      let sz = i % 3 === 0 ? 3 : 2;
      const col = i % 2 === 0 ? auraColor : cfg.auraSecondaryHex;

      if (cfg.particleStyle === 'frost') {
        // Drifting snowflakes descending gently around Frost Lord
        const driftX = Math.sin(phase * 0.9 + i) * (orbitRx + 8);
        const fallY = ((elapsedMs * 0.028 + i * 19) % (visibleHeight + 22)) - visibleHeight * 0.55;
        px = Math.round(cx + driftX);
        py = Math.round(centerY + fallY);
      } else if (cfg.particleStyle === 'leaf') {
        // Floating moss & root embers rising from the forest floor
        const driftX = Math.cos(phase * 1.1 + i * 1.3) * (orbitRx + 10);
        const riseY = -((elapsedMs * 0.025 + i * 17) % (visibleHeight + 16));
        px = Math.round(cx + driftX);
        py = Math.round(feetY + riseY);
      } else if (cfg.particleStyle === 'ember' || cfg.particleStyle === 'solar') {
        // Rising flame/solar sparks
        const driftX = Math.sin(phase * 1.4 + i) * (orbitRx + 6);
        const riseY = -((elapsedMs * 0.045 + i * 15) % (visibleHeight + 18));
        px = Math.round(cx + driftX);
        py = Math.round(feetY + riseY);
      } else if (cfg.particleStyle === 'void') {
        // Orbiting cosmic/abyssal shards
        px = Math.round(cx + Math.cos(phase * 1.25) * (orbitRx + 8));
        py = Math.round(centerY + Math.sin(phase * 1.6) * (orbitRy + 6));
      } else {
        // Water Slime droplets hopping softly
        const driftX = Math.cos(phase + i * 1.1) * (orbitRx + 4);
        const hopY = -Math.abs(Math.sin(phase * 1.8)) * 22;
        px = Math.round(cx + driftX);
        py = Math.round(feetY - 6 + hopY);
      }

      g.fillStyle(col, isEnraged ? 0.92 : 0.72);
      g.fillRect(px, py, sz, sz);
    }

    // Giant Water Slime King: crisp 16-bit pixel gold crown resting cleanly atop its head
    if (cfg.showGoldCrown) {
      const crownY = Math.round(feetY - visibleHeight - 3 + Math.sin(elapsedMs * 0.008) * 1.5);
      const cw = 26;
      const leftX = Math.round(cx - cw * 0.5);
      // Dark outline
      g.fillStyle(0x451a03, 0.95);
      g.fillRect(leftX - 1, crownY - 12, cw + 2, 13);
      // Gold band + 3 regal spikes
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(leftX, crownY - 6, cw, 6);
      g.fillStyle(0xfde047, 1);
      g.fillRect(leftX + 1, crownY - 5, cw - 2, 3);
      // Left, center, right crown prongs
      g.fillRect(leftX, crownY - 11, 5, 6);
      g.fillRect(leftX + 10, crownY - 13, 6, 8);
      g.fillRect(leftX + cw - 5, crownY - 11, 5, 6);
      // Crown jewels (ruby center + sapphire sides)
      g.fillStyle(0xef4444, 1);
      g.fillRect(leftX + 12, crownY - 4, 2, 2);
      g.fillStyle(0x38bdf8, 1);
      g.fillRect(leftX + 4, crownY - 4, 2, 2);
      g.fillRect(leftX + cw - 6, crownY - 4, 2, 2);
    }

    // Optional subtle ModernVfx halo pulse for enraged pixel bosses
    if (isEnraged && this.modernVfx && Math.floor(elapsedMs / 180) !== Math.floor((elapsedMs - 16) / 180)) {
      this.modernVfx.spawnLightHalo(cx, centerY, Math.round(cfg.targetVisualHeight * 0.42), auraColor, 260, 0.28);
    }
  }

  private renderArticulatedRigBoss(
    bundle: BossRigSpriteFrameSet,
    profile: BossFantasticProfile,
    anatomy: BossPixelAnatomyConfig,
    segments: ReadonlyArray<BossSegmentNode>,
    x: number,
    y: number,
    aiState: BossArchetypeAiState,
    isEnraged: boolean,
    isHurtFlashing: boolean
  ): void {
    const container = this.ensureArticulatedRigContainer(bundle);
    const partSet = isEnraged ? bundle.enragedParts : bundle.normalParts;
    const t = aiState.elapsedMs * 0.004;
    const facing = aiState.facing < 0 ? -1 : 1;

    const isTelegraph = aiState.aiPhase === 'telegraph';
    const isAttack = aiState.aiPhase === 'attack' || aiState.dashActive;
    const teleProgress = aiState.telegraph?.progress ?? 0;

    // Consistent 70ms warm highlight tint + ±2px micro recoil shake across ALL 15 bosses
    const recoilX = isHurtFlashing
      ? (Math.floor(aiState.elapsedMs / 24) % 2 === 0 ? 1 : -1) * 2
      : 0;
    const recoilY = isHurtFlashing ? -1 : 0;

    // Stepped pixel ground shadow for grounded bosses (pure fillRect, zero ellipse)
    if (!profile.flies && !profile.isSegmented && aiState.isGrounded) {
      const shadowHalfW = Math.round(profile.baseRadiusPx * 0.95);
      const shadowY = Math.round(y + profile.baseRadiusPx * 0.85);
      this.telegraphGfx.fillStyle(0x050811, 0.36);
      this.telegraphGfx.fillRect(Math.round(x) - shadowHalfW, shadowY, shadowHalfW * 2, 4);
      this.telegraphGfx.fillStyle(0x050811, 0.22);
      this.telegraphGfx.fillRect(
        Math.round(x) - shadowHalfW + 6,
        shadowY - 2,
        (shadowHalfW - 6) * 2,
        2
      );
      this.telegraphGfx.fillRect(
        Math.round(x) - shadowHalfW + 6,
        shadowY + 4,
        (shadowHalfW - 6) * 2,
        2
      );
    }

    if (profile.isSegmented) {
      // Segmented rigs position each sub-part in world space inside the single owned container
      container.setPosition(0, 0);
      container.setScale(1, 1);
      container.setRotation(0);
    } else {
      container.setPosition(Math.round(x + recoilX), Math.round(y + recoilY));
      container.setScale(facing, 1);
      container.setRotation(0);
    }
    container.setVisible(true);

    const setTex = (
      slotKey: string,
      partId: string,
      flashing: boolean = isHurtFlashing
    ): Phaser.GameObjects.Sprite | undefined => {
      const sp = this.activeRigParts.get(slotKey);
      const buf = partSet[partId];
      if (!sp || !buf) return sp;
      if (sp.texture.key !== buf.key) {
        sp.setTexture(buf.key);
        sp.setOrigin(buf.originX, buf.originY);
      }
      if (flashing) {
        // Subtle warm highlight tint for 70ms — NEVER a solid flat white blob
        sp.setTint(0xfff1cc);
      } else {
        sp.clearTint();
      }
      sp.setAlpha(1);
      sp.setVisible(true);
      return sp;
    };

    switch (bundle.bossId) {
      // =========================================================================
      // PACK 1 (1–8) ARTICULATED RIG ANIMATIONS
      // =========================================================================
      case 'ancient_root_guardian': {
        // 1. Kadim Ağaç Adam: cracked-bark trunk, swaying canopy, shoulder-socketed slam branch arms
        const walkSpeed = Math.abs(aiState.vx);
        const stride = walkSpeed > 8 ? Math.sin(t * 3.8) : 0;
        const breath = Math.sin(t * 1.4) * 1.5;

        const trunk = setTex('trunk', 'trunk');
        const canopy = setTex('canopy', 'canopy');
        const armL = setTex('arm_l', 'arm_l');
        const armR = setTex('arm_r', 'arm_r');

        if (trunk) {
          trunk.setPosition(0, Math.round(4 + breath));
          trunk.setRotation(
            isTelegraph ? -0.07 * teleProgress : isAttack ? 0.09 : stride * 0.04
          );
        }
        if (canopy) {
          canopy.setPosition(0, Math.round(-18 + breath));
          canopy.setRotation(
            Math.sin(t * 1.9) * 0.06 + (isTelegraph ? -0.09 * teleProgress : isAttack ? 0.1 : 0)
          );
        }
        // Branch arms socketed tightly into left/right trunk shoulders (zero gap!)
        const armRaise = isTelegraph ? 1.18 * teleProgress : isAttack ? -0.45 : Math.sin(t * 2.1) * 0.12;
        if (armL) {
          armL.setPosition(-18, Math.round(-6 + breath));
          armL.setRotation(armRaise + stride * 0.18);
        }
        if (armR) {
          armR.setPosition(18, Math.round(-6 + breath));
          armR.setRotation(-armRaise - stride * 0.18);
        }
        break;
      }

      case 'fire_guardian': {
        // 2. Anka Kuşu: shoulder-socketed flame wings, swoop dive pitch, flowing tail plumes
        const hover = Math.sin(t * 2.2) * 3;
        const swoopPitch = aiState.swoopActive ? facing * 0.28 : Math.sin(t * 1.4) * 0.04;
        container.setRotation(swoopPitch);

        const flap = aiState.swoopActive
          ? -0.52
          : isTelegraph
            ? -0.62 * teleProgress
            : Math.sin(t * 4.2) * 0.46;

        const body = setTex('body', 'body');
        const wingL = setTex('wing_l', 'wing_l');
        const wingR = setTex('wing_r', 'wing_r');
        const tail = setTex('tail', 'tail');

        if (body) {
          body.setPosition(0, Math.round(hover));
          body.setRotation(0);
        }
        // Wings firmly anchored into raptor shoulders (zero gap!)
        if (wingL) {
          wingL.setPosition(-6, Math.round(-2 + hover));
          wingL.setRotation(flap);
        }
        if (wingR) {
          wingR.setPosition(6, Math.round(-2 + hover));
          wingR.setRotation(-flap);
        }
        if (tail) {
          tail.setPosition(0, Math.round(11 + hover));
          tail.setRotation(Math.sin(t * 3.8) * 0.18 + (aiState.swoopActive ? -0.22 : 0));
        }
        break;
      }

      case 'water_guardian': {
        // 3. Dev Slime Kralı: translucent 1:1 gel dome, inner pearl core, floating gold crown, sliding glints
        const sx = Math.max(0.76, Math.min(1.3, aiState.squashX || 1));
        const sy = Math.max(0.74, Math.min(1.28, aiState.squashY || 1));
        container.setScale(facing * sx, sy);

        const wobble = Math.sin(t * 2.4) * 2;
        const gelBody = setTex('gel_body', 'gel_body');
        const core = setTex('core', 'core');
        const crown = setTex('crown', 'crown');
        const glint = setTex('glint', 'glint');

        if (gelBody) {
          gelBody.setPosition(0, 22);
          gelBody.setRotation(0);
        }
        if (core) {
          core.setPosition(Math.round(Math.sin(t * 1.7) * 2), Math.round(1 + wobble));
          core.setRotation(Math.sin(t * 1.4) * 0.12);
        }
        if (crown) {
          const crownBounce = !aiState.isGrounded ? -5 : isTelegraph ? 3 * teleProgress : Math.sin(t * 2.6 - 0.5) * 2;
          crown.setPosition(0, Math.round(-6 + crownBounce));
          crown.setRotation(Math.sin(t * 2.1) * 0.08);
        }
        if (glint) {
          const slideX = Math.round(-12 + Math.sin(t * 1.9) * 5);
          const slideY = Math.round(-8 + Math.cos(t * 1.9) * 2.5);
          glint.setPosition(slideX, slideY);
          glint.setAlpha(0.85);
        }
        break;
      }

      case 'earth_guardian': {
        // 4. Yeraltı Solucanı: hinged snapping mandibles + tightly overlapping armored segments + drill tail
        const count = Math.min(segments.length, MAX_SEGMENT_RIG_SLOTS);
        const bodyAnimStep = Math.floor(aiState.elapsedMs / 280);

        for (let i = 0; i < MAX_SEGMENT_RIG_SLOTS; i += 1) {
          const slotKey = `seg_${i}`;
          const sp = this.activeRigParts.get(slotKey);
          if (!sp) continue;
          if (i >= count) {
            sp.setVisible(false);
            continue;
          }
          const seg = segments[i];
          const segFlash = isHurtFlashing || seg.flashMs > 0;
          const partId =
            i === 0
              ? 'head'
              : i === count - 1
                ? 'tail'
                : (i + bodyAnimStep) % 2 === 0
                  ? 'body_a'
                  : 'body_b';
          const updated = setTex(slotKey, partId, segFlash);
          if (!updated) continue;

          const taper = computeSegmentTaperScale(i, count);
          const drillJitter = i === count - 1 ? Math.sin(t * 22) * 0.14 : 0;
          updated.setPosition(Math.round(seg.x + recoilX), Math.round(seg.y + recoilY));
          updated.setRotation(seg.angleRad + drillJitter);
          updated.setScale(taper, taper);
          updated.setFlipX(false);
          updated.setFlipY(Math.cos(seg.angleRad) < 0);
        }

        // Hinged pincer mandibles locked onto head front socket
        const headSeg = segments[0];
        const mandL = setTex('mandible_l', 'mandible_l');
        const mandR = setTex('mandible_r', 'mandible_r');
        if (headSeg && mandL && mandR) {
          const ang = headSeg.angleRad;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const perpX = -sinA;
          const perpY = cosA;
          const chomp = isTelegraph
            ? 0.52 * teleProgress
            : isAttack
              ? 0.45
              : 0.18 + Math.abs(Math.sin(t * 4.6)) * 0.24;
          const jawFwd = 13;
          const jawSpread = 7;

          mandL.setPosition(
            Math.round(headSeg.x + recoilX + cosA * jawFwd + perpX * -jawSpread),
            Math.round(headSeg.y + recoilY + sinA * jawFwd + perpY * -jawSpread)
          );
          mandL.setRotation(ang - chomp);
          mandL.setScale(1, 1);

          mandR.setPosition(
            Math.round(headSeg.x + recoilX + cosA * jawFwd + perpX * jawSpread),
            Math.round(headSeg.y + recoilY + sinA * jawFwd + perpY * jawSpread)
          );
          mandR.setRotation(ang + chomp);
          mandR.setScale(1, 1);
        } else {
          mandL?.setVisible(false);
          mandR?.setVisible(false);
        }
        break;
      }

      case 'air_guardian': {
        // 5. Fırtına Grifonu: eagle head, armored chest, shoulder-socketed wings (zero gap!), lion legs & tail
        const hover = Math.sin(t * 2.1) * 3;
        const divePitch = aiState.swoopActive || aiState.dashActive ? facing * 0.24 : Math.sin(t * 1.4) * 0.04;
        container.setRotation(divePitch);

        const flap = aiState.swoopActive
          ? -0.45
          : isTelegraph
            ? -0.58 * teleProgress
            : Math.sin(t * 4.4) * 0.42;

        const body = setTex('body', 'body');
        const head = setTex('head', 'head');
        const wingL = setTex('wing_l', 'wing_l');
        const wingR = setTex('wing_r', 'wing_r');
        const legF = setTex('leg_f', 'leg');
        const legB = setTex('leg_b', 'leg');
        const tail = setTex('tail', 'tail');

        if (body) {
          body.setPosition(0, Math.round(hover));
          body.setRotation(0);
        }
        if (head) {
          head.setPosition(16, Math.round(-6 + hover));
          head.setRotation(isTelegraph ? -0.14 * teleProgress : aiState.swoopActive ? 0.16 : Math.sin(t * 1.8) * 0.06);
        }
        // Both wings deeply socketed at armored griffin shoulders (eliminates floating wing bug!)
        if (wingL) {
          wingL.setPosition(-2, Math.round(-6 + hover));
          wingL.setRotation(flap);
        }
        if (wingR) {
          wingR.setPosition(4, Math.round(-5 + hover));
          wingR.setRotation(-flap * 0.9);
        }
        const legSweep = aiState.swoopActive ? 0.55 : Math.sin(t * 3.2) * 0.22;
        if (legF) {
          legF.setPosition(12, Math.round(7 + hover));
          legF.setRotation(legSweep);
        }
        if (legB) {
          legB.setPosition(-14, Math.round(7 + hover));
          legB.setRotation(-legSweep + 0.15);
        }
        if (tail) {
          tail.setPosition(-20, Math.round(2 + hover));
          tail.setRotation(Math.sin(t * 4.2) * 0.28);
        }
        break;
      }

      case 'lord_of_ancient_balance': {
        // 6. Göksel Çin Ejderhası: antlered head, hinged breath jaw, swaying whiskers, scaled body, claws & flame tail
        const count = Math.min(segments.length, MAX_SEGMENT_RIG_SLOTS);
        const bodyAnimStep = Math.floor(aiState.elapsedMs / 300);
        const rearLegIdx = Math.min(Math.max(5, count - 3), Math.floor(count * 0.62));

        for (let i = 0; i < MAX_SEGMENT_RIG_SLOTS; i += 1) {
          const slotKey = `seg_${i}`;
          const sp = this.activeRigParts.get(slotKey);
          if (!sp) continue;
          if (i >= count) {
            sp.setVisible(false);
            continue;
          }
          const seg = segments[i];
          const segFlash = isHurtFlashing || seg.flashMs > 0;
          const partId =
            i === 0
              ? 'head'
              : i === count - 1
                ? 'tail'
                : (i + bodyAnimStep) % 2 === 0
                  ? 'body_a'
                  : 'body_b';
          const updated = setTex(slotKey, partId, segFlash);
          if (!updated) continue;

          const taper = computeSegmentTaperScale(i, count);
          updated.setPosition(Math.round(seg.x + recoilX), Math.round(seg.y + recoilY));
          updated.setRotation(seg.angleRad);
          updated.setScale(taper, taper);
          updated.setFlipX(false);
          updated.setFlipY(Math.cos(seg.angleRad) < 0);
        }

        // Articulated imperial dragon claws attached to body segments 3 and rearLegIdx
        const clawF = setTex('claw_front', 'claw');
        const clawR = setTex('claw_rear', 'claw');
        const segFront = segments[Math.min(3, count - 1)];
        const segRear = segments[Math.min(rearLegIdx, count - 1)];
        if (clawF && segFront) {
          const flipSign = Math.cos(segFront.angleRad) < 0 ? -1 : 1;
          clawF.setPosition(
            Math.round(segFront.x + recoilX - Math.sin(segFront.angleRad) * 9 * flipSign),
            Math.round(segFront.y + recoilY + Math.cos(segFront.angleRad) * 9 * flipSign)
          );
          clawF.setRotation(segFront.angleRad + Math.sin(t * 3.4) * 0.35);
          clawF.setScale(0.92, 0.92);
        } else {
          clawF?.setVisible(false);
        }
        if (clawR && segRear) {
          const flipSign = Math.cos(segRear.angleRad) < 0 ? -1 : 1;
          clawR.setPosition(
            Math.round(segRear.x + recoilX - Math.sin(segRear.angleRad) * 8 * flipSign),
            Math.round(segRear.y + recoilY + Math.cos(segRear.angleRad) * 8 * flipSign)
          );
          clawR.setRotation(segRear.angleRad - Math.sin(t * 3.4) * 0.35);
          clawR.setScale(0.84, 0.84);
        } else {
          clawR?.setVisible(false);
        }

        // Hinged lower jaw + flowing golden whiskers locked onto head segment
        const headSeg = segments[0];
        const jaw = setTex('jaw', 'jaw');
        const whiskL = setTex('whisker_l', 'whisker');
        const whiskR = setTex('whisker_r', 'whisker');
        if (headSeg && jaw && whiskL && whiskR) {
          const ang = headSeg.angleRad;
          const flipY = Math.cos(ang) < 0;
          const fSign = flipY ? -1 : 1;
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const perpX = -sinA * fSign;
          const perpY = cosA * fSign;

          const jawOpen = isTelegraph
            ? 0.42 * teleProgress
            : isAttack
              ? 0.48
              : 0.08 + Math.sin(t * 2.5) * 0.05;

          jaw.setPosition(
            Math.round(headSeg.x + recoilX + cosA * 4 + perpX * 8),
            Math.round(headSeg.y + recoilY + sinA * 4 + perpY * 8)
          );
          jaw.setRotation(ang + jawOpen * fSign);
          jaw.setFlipY(flipY);

          const wWave = Math.sin(t * 4.5) * 0.25;
          whiskL.setPosition(
            Math.round(headSeg.x + recoilX + cosA * 14 + perpX * 2),
            Math.round(headSeg.y + recoilY + sinA * 14 + perpY * 2)
          );
          whiskL.setRotation(ang + Math.PI - 0.35 + wWave);
          whiskL.setFlipY(false);

          whiskR.setPosition(
            Math.round(headSeg.x + recoilX + cosA * 14 + perpX * -4),
            Math.round(headSeg.y + recoilY + sinA * 14 + perpY * -4)
          );
          whiskR.setRotation(ang + Math.PI + 0.35 - wWave);
          whiskR.setFlipY(true);
        } else {
          jaw?.setVisible(false);
          whiskL?.setVisible(false);
          whiskR?.setVisible(false);
        }
        break;
      }

      case 'echo_fire_guardian': {
        // 7. Obsidyen Kül Şövalyesi: walking greave stride, billowing burning cape, shoulder-pivoted ember greatsword
        const moving = Math.abs(aiState.vx) > 8 || aiState.dashActive;
        const stridePhase = t * (aiState.dashActive ? 7.0 : 4.2);
        const strideAmp = aiState.dashActive ? 0.56 : moving ? 0.44 : 0.04;
        const bobY = moving ? Math.abs(Math.sin(stridePhase)) * -2.5 : Math.sin(t * 1.6) * 1.2;

        const cape = setTex('cape', 'cape');
        const legL = setTex('leg_l', 'leg');
        const legR = setTex('leg_r', 'leg');
        const torso = setTex('torso', 'torso');
        const head = setTex('head', 'head');
        const sword = setTex('greatsword', 'greatsword');

        if (cape) {
          cape.setPosition(-12, Math.round(-10 + bobY));
          cape.setRotation(
            (moving ? 0.24 : 0.06) + Math.sin(t * 3.8) * 0.16 + (aiState.dashActive ? 0.28 : 0)
          );
        }
        if (legL) {
          legL.setPosition(-6, Math.round(10 + bobY * 0.4));
          legL.setRotation(Math.sin(stridePhase) * strideAmp);
        }
        if (legR) {
          legR.setPosition(6, Math.round(10 + bobY * 0.4));
          legR.setRotation(-Math.sin(stridePhase) * strideAmp);
        }
        if (torso) {
          torso.setPosition(0, Math.round(bobY));
          torso.setRotation(
            isTelegraph ? -0.1 * teleProgress : isAttack ? 0.14 : aiState.dashActive ? 0.12 : 0
          );
        }
        if (head) {
          head.setPosition(1, Math.round(-15 + bobY));
          head.setRotation(isTelegraph ? -0.08 * teleProgress : 0);
        }
        if (sword) {
          // Real overhead shoulder windup -> blistering ember cleave!
          const swordRot = isTelegraph
            ? -1.82 * teleProgress
            : isAttack
              ? 0.92
              : -0.34 + Math.sin(t * 1.9) * 0.08;
          const sx = isTelegraph ? 6 - 6 * teleProgress : isAttack ? 14 : 10;
          const sy = isTelegraph ? -6 - 8 * teleProgress : isAttack ? 2 : -1;
          sword.setPosition(Math.round(sx), Math.round(sy + bobY));
          sword.setRotation(swordRot);
        }
        break;
      }

      case 'echo_water_guardian': {
        // 8. Derin Deniz Krakeni: armored abyssal dome + 8 multi-jointed 1:1 pixel tentacles + extending whip
        const hover = Math.sin(t * 1.8) * 3.5;
        const dome = setTex('dome', 'dome');
        if (dome) {
          dome.setPosition(0, Math.round(-4 + hover));
          dome.setRotation(Math.sin(t * 1.2) * 0.05 + (isTelegraph ? -0.08 * teleProgress : 0));
        }

        // 8 articulated tentacles rooted directly inside dome underside (zero gap!)
        const anchorXs = [-24, -17, -10, -4, 4, 10, 17, 24];
        const baseY = Math.round(8 + hover);
        for (let i = 0; i < KRAKEN_TENTACLE_COUNT; i += 1) {
          const ax = anchorXs[i];
          const splay = (i - 3.5) * 0.15;
          const phase = i * 0.92;
          const wave1 = Math.sin(t * 2.5 + phase) * 0.28 + splay;
          const wave2 = Math.sin(t * 2.5 + phase - 0.75) * 0.42 + splay * 0.7;
          const wave3 = Math.sin(t * 2.5 + phase - 1.5) * 0.52 + splay * 0.4;

          const tb = setTex(`t${i}_b`, 'tentacle_base');
          const tm = setTex(`t${i}_m`, 'tentacle_mid');
          const tt = setTex(`t${i}_t`, 'tentacle_tip');

          const segLen1 = 15;
          const segLen2 = 13;
          const midX = ax - Math.sin(wave1) * segLen1;
          const midY = baseY + Math.cos(wave1) * segLen1;
          const tipX = midX - Math.sin(wave2) * segLen2;
          const tipY = midY + Math.cos(wave2) * segLen2;

          if (tb) {
            tb.setPosition(Math.round(ax), baseY);
            tb.setRotation(wave1);
          }
          if (tm) {
            tm.setPosition(Math.round(midX), Math.round(midY));
            tm.setRotation(wave2);
          }
          if (tt) {
            tt.setPosition(Math.round(tipX), Math.round(tipY));
            tt.setRotation(wave3);
          }
        }

        // Extending articulated whip tentacle during tentacle_whip attacks
        const whipActive = aiState.activeWhipTimerMs > 0 && aiState.activeWhipMaxMs > 0;
        if (whipActive) {
          const progress = Math.max(
            0,
            Math.min(1, 1 - aiState.activeWhipTimerMs / aiState.activeWhipMaxMs)
          );
          const reachRatio =
            progress < 0.34 ? progress / 0.34 : Math.max(0, 1 - (progress - 0.34) / 0.66);
          const localDx = (aiState.activeWhipTargetX - x) * facing;
          const localDy = aiState.activeWhipTargetY - (y + 10);
          const dist = Math.max(1, Math.hypot(localDx, localDy));
          const perpX = -localDy / dist;
          const perpY = localDx / dist;
          const whipAngle = Math.atan2(localDy, localDx) - Math.PI / 2;

          for (let w = 0; w < KRAKEN_WHIP_LINKS; w += 1) {
            const partId =
              w < 2 ? 'tentacle_base' : w < 4 ? 'tentacle_mid' : 'tentacle_tip';
            const wsp = setTex(`whip_${w}`, partId);
            if (!wsp) continue;
            const u = ((w + 0.5) / KRAKEN_WHIP_LINKS) * reachRatio;
            const lash = Math.sin(u * Math.PI * 2.4 + t * 5) * 8 * (1 - u * 0.4);
            wsp.setPosition(
              Math.round(localDx * u + perpX * lash),
              Math.round(10 + localDy * u + perpY * lash)
            );
            wsp.setRotation(whipAngle + Math.cos(u * Math.PI * 2) * 0.2);
          }
        } else {
          for (let w = 0; w < KRAKEN_WHIP_LINKS; w += 1) {
            this.activeRigParts.get(`whip_${w}`)?.setVisible(false);
          }
        }
        break;
      }

      // =========================================================================
      // PACK 2 (9–15) ARTICULATED RIG ANIMATIONS (100% MATCHED PART KEYS)
      // =========================================================================
      case 'echo_earth_guardian': {
        // 9. Magma Kristal Golemi: angular basalt torso & head, floating twin fists, 3 orbiting crystals
        const breath = Math.sin(t * 1.4) * 2.5;
        const torso = setTex('torso', 'torso');
        const head = setTex('head', 'head');
        if (torso) {
          torso.setPosition(0, Math.round(4 + breath));
          torso.setRotation(isTelegraph ? -0.07 * teleProgress : isAttack ? 0.08 : 0);
        }
        if (head) {
          head.setPosition(0, Math.round(-20 + breath * 1.05));
          head.setRotation(isTelegraph ? -0.06 * teleProgress : Math.sin(t * 1.1) * 0.03);
        }

        const fistL = setTex('fist_l', 'fist_l');
        const fistR = setTex('fist_r', 'fist_r');
        const fistLift = isTelegraph ? -22 * teleProgress : isAttack ? 18 : Math.sin(t * 2.1) * 4;
        const fistSpread = isTelegraph ? 32 : isAttack ? 24 : 30;
        if (fistL) {
          fistL.setPosition(-fistSpread, Math.round(2 + fistLift));
          fistL.setRotation(
            isTelegraph ? -0.35 * teleProgress : isAttack ? 0.25 : Math.sin(t * 1.8) * 0.08
          );
          fistL.setFlipX(true);
        }
        if (fistR) {
          fistR.setPosition(
            fistSpread,
            Math.round(2 + fistLift + (isTelegraph || isAttack ? 0 : Math.cos(t * 2.1) * 3))
          );
          fistR.setRotation(
            isTelegraph ? 0.35 * teleProgress : isAttack ? -0.25 : -Math.sin(t * 1.8) * 0.08
          );
          fistR.setFlipX(false);
        }

        for (let c = 0; c < 3; c += 1) {
          const cry = setTex(`crystal_${c}`, 'crystal');
          if (!cry) continue;
          const angle = t * (isEnraged ? 1.85 : 1.25) + (c * Math.PI * 2) / 3;
          const orbitR = isTelegraph ? 44 : 38;
          const cx = Math.cos(angle) * orbitR;
          const cy = Math.sin(angle) * 16 - 18;
          cry.setPosition(Math.round(cx), Math.round(cy));
          cry.setRotation(Math.sin(angle) * 0.22);
        }
        break;
      }

      case 'echo_air_guardian': {
        // 10. Ruh Yıldırım Kaplanı: sleek armored feline, 4 galloping legs, electric whip tail
        const moving = Math.abs(aiState.vx) > 25 || aiState.dashActive;
        const gallop = t * (aiState.dashActive ? 7.5 : moving ? 4.8 : 1.6);
        const crouchY = isTelegraph
          ? 5 * teleProgress
          : aiState.dashActive
            ? -2
            : Math.sin(gallop) * 1.5;

        const torso = setTex('torso', 'torso');
        const head = setTex('head', 'head');
        const tail = setTex('tail', 'tail');
        if (torso) {
          torso.setPosition(0, Math.round(crouchY));
          torso.setRotation(isTelegraph ? -0.09 * teleProgress : aiState.dashActive ? 0.08 : 0);
        }
        if (head) {
          head.setPosition(18, Math.round(-6 + crouchY + (isTelegraph ? 3 : 0)));
          head.setRotation(
            isTelegraph ? 0.14 * teleProgress : aiState.dashActive ? -0.06 : Math.sin(t * 1.4) * 0.04
          );
        }
        if (tail) {
          tail.setPosition(-20, Math.round(-2 + crouchY));
          tail.setRotation(Math.sin(t * 4.5) * 0.36 + (isTelegraph ? -0.35 : 0));
        }

        const strideAmp = aiState.dashActive ? 0.68 : moving ? 0.48 : 0.06;
        const legFL = setTex('leg_fl', 'leg_fl');
        const legFR = setTex('leg_fr', 'leg_fr');
        const legBL = setTex('leg_bl', 'leg_bl');
        const legBR = setTex('leg_br', 'leg_br');
        if (legFL) {
          legFL.setPosition(11, Math.round(6 + crouchY));
          legFL.setRotation(isTelegraph ? 0.45 * teleProgress : Math.sin(gallop) * strideAmp);
        }
        if (legFR) {
          legFR.setPosition(15, Math.round(7 + crouchY));
          legFR.setRotation(isTelegraph ? 0.35 * teleProgress : Math.sin(gallop + 0.7) * strideAmp);
        }
        if (legBL) {
          legBL.setPosition(-14, Math.round(6 + crouchY));
          legBL.setRotation(
            isTelegraph ? -0.45 * teleProgress : Math.sin(gallop + Math.PI) * strideAmp
          );
        }
        if (legBR) {
          legBR.setPosition(-10, Math.round(7 + crouchY));
          legBR.setRotation(
            isTelegraph ? -0.35 * teleProgress : Math.sin(gallop + Math.PI + 0.7) * strideAmp
          );
        }
        break;
      }

      case 'frost_lord': {
        // 11. Buzul Lich'i: hovering ice-crowned skull, tattered navy cloak, pauldrons, rune staff
        const hover = Math.sin(t * 1.6) * 4;
        const cloak = setTex('cloak', 'cloak');
        const head = setTex('head', 'head');
        const paulL = setTex('pauldron_l', 'pauldron_l');
        const paulR = setTex('pauldron_r', 'pauldron_r');
        const staff = setTex('staff', 'staff');

        if (cloak) {
          cloak.setPosition(0, Math.round(8 + hover));
          cloak.setRotation(Math.sin(t * 1.4) * 0.05);
        }
        if (head) {
          head.setPosition(0, Math.round(-16 + hover * 1.15));
          head.setRotation(isTelegraph ? -0.08 * teleProgress : Math.sin(t * 1.1) * 0.04);
        }
        if (paulL) {
          paulL.setPosition(-19, Math.round(-6 + hover + Math.sin(t * 2) * 2));
          paulL.setFlipX(true);
          paulL.setRotation(isTelegraph ? -0.22 * teleProgress : 0);
        }
        if (paulR) {
          paulR.setPosition(19, Math.round(-6 + hover + Math.cos(t * 2) * 2));
          paulR.setFlipX(false);
          paulR.setRotation(isTelegraph ? 0.22 * teleProgress : 0);
        }
        if (staff) {
          const staffRaise = isTelegraph
            ? -12 * teleProgress
            : isAttack
              ? 6
              : Math.sin(t * 2.2) * 3;
          staff.setPosition(23, Math.round(2 + hover + staffRaise));
          staff.setRotation(
            isTelegraph ? -0.25 * teleProgress : isAttack ? 0.32 : Math.sin(t * 1.8) * 0.07
          );
        }
        break;
      }

      case 'storm_titan': {
        // 12. Zırhlı Yıldırım Titanı: horned storm helm, heavy warrior torso, billowing cape, colossal hammer
        const breath = Math.sin(t * 1.5) * 2;
        const cape = setTex('cape', 'cape');
        const torso = setTex('torso', 'torso');
        const head = setTex('head', 'head');
        const hammer = setTex('hammer', 'hammer');

        if (cape) {
          cape.setPosition(-14, Math.round(-4 + breath));
          cape.setRotation(Math.sin(t * 3.1) * 0.14 + (isAttack ? 0.18 : 0));
        }
        if (torso) {
          torso.setPosition(0, Math.round(4 + breath));
          torso.setRotation(isTelegraph ? -0.09 * teleProgress : isAttack ? 0.11 : 0);
        }
        if (head) {
          head.setPosition(1, Math.round(-20 + breath));
          head.setRotation(isTelegraph ? -0.08 * teleProgress : 0);
        }
        if (hammer) {
          const swingRot = isTelegraph
            ? -1.45 * teleProgress
            : isAttack
              ? 1.12
              : -0.22 + Math.sin(t * 1.7) * 0.07;
          const hx = isTelegraph ? 8 - 8 * teleProgress : isAttack ? 22 : 16;
          const hy = isTelegraph ? -6 - 10 * teleProgress : isAttack ? 8 : 2;
          hammer.setPosition(Math.round(hx), Math.round(hy + breath));
          hammer.setRotation(swingRot);
        }
        break;
      }

      case 'void_eye_devourer': {
        // 13. Kozmik Hiçlik Gözü: Phase 1 giant tracking eyeball -> Phase 2 fanged cosmic maw!
        const lookDx = aiState.playerLookX - x;
        const lookDy = aiState.playerLookY - y;
        const lookAngle = Math.atan2(lookDy, lookDx);
        const localLookX = Math.cos(lookAngle) * facing;
        const localLookY = Math.sin(lookAngle);
        const isPhase2Maw = aiState.phase2Transformed || isEnraged;

        for (let i = 0; i < 4; i += 1) {
          const tend = setTex(`tendril_${i}`, 'tendril');
          if (!tend) continue;
          const spread = (i - 1.5) * 9;
          const wave = Math.sin(t * 3.4 + i * 1.2) * 0.24;
          tend.setPosition(
            Math.round(-localLookX * 14 - 4),
            Math.round(-localLookY * 10 + spread)
          );
          tend.setRotation(Math.atan2(localLookY, localLookX) + Math.PI + wave);
        }

        const orb = setTex('orb', isPhase2Maw ? 'orb_p2' : 'orb_p1');
        if (orb) {
          const jitterX = isPhase2Maw && (isTelegraph || isAttack) ? Math.sin(t * 28) * 1.5 : 0;
          const jitterY = Math.sin(t * 2.1) * 2;
          orb.setPosition(Math.round(jitterX), Math.round(jitterY));
          orb.setRotation(
            isPhase2Maw ? Math.atan2(localLookY, localLookX) * 0.35 : Math.sin(t * 1.3) * 0.05
          );
        }

        const pupil = this.activeRigParts.get('pupil');
        if (pupil) {
          if (isPhase2Maw) {
            pupil.setVisible(false);
          } else {
            setTex('pupil', 'pupil');
            const irisRadius = isTelegraph ? 7.5 : 6;
            pupil.setPosition(
              Math.round(localLookX * irisRadius),
              Math.round(localLookY * irisRadius)
            );
            pupil.setScale(isTelegraph ? 1.15 : 1, isTelegraph ? 1.15 : 1);
          }
        }
        break;
      }

      case 'crimson_pharaoh': {
        // 14. Antik Kızıl Firavun: gold-navy Nemes headdress, ruby eyes, linen wraps, sun staff
        const floatY = Math.sin(t * 1.5) * 3.5;
        const wrapL = setTex('wrap_l', 'wraps');
        const wrapR = setTex('wrap_r', 'wraps');
        const torso = setTex('torso', 'torso');
        const head = setTex('head', 'head');
        const staff = setTex('staff', 'staff');

        if (wrapL) {
          wrapL.setPosition(-12, Math.round(2 + floatY));
          wrapL.setRotation(0.18 + Math.sin(t * 2.8) * 0.16);
        }
        if (wrapR) {
          wrapR.setPosition(12, Math.round(2 + floatY));
          wrapR.setFlipX(true);
          wrapR.setRotation(-0.18 - Math.cos(t * 2.8) * 0.16);
        }
        if (torso) {
          torso.setPosition(0, Math.round(8 + floatY));
          torso.setRotation(Math.sin(t * 1.2) * 0.03);
        }
        if (head) {
          head.setPosition(0, Math.round(-16 + floatY));
          head.setRotation(isTelegraph ? -0.05 * teleProgress : 0);
        }
        if (staff) {
          const raise = isTelegraph ? -14 * teleProgress : isAttack ? -8 : Math.sin(t * 2.0) * 3;
          staff.setPosition(22, Math.round(2 + floatY + raise));
          staff.setRotation(isTelegraph ? -0.18 * teleProgress : isAttack ? 0.2 : 0.05);
        }
        break;
      }

      case 'abyss_sovereign': {
        // 15. Uçurum İblis Lordu: shattered horns, rotating chest void core, shoulder-hinged demon wings, claws
        const hover = Math.sin(t * 1.6) * 4;
        const wingFlap = isTelegraph
          ? -0.45 * teleProgress
          : isAttack
            ? 0.32
            : Math.sin(t * 2.6) * 0.24;

        const wingL = setTex('wing_l', 'wing_l');
        const wingR = setTex('wing_r', 'wing_r');
        const torso = setTex('torso', 'torso');
        const voidCore = setTex('void_core', 'void_core');
        const head = setTex('head', 'head');
        const clawL = setTex('claw_l', 'claw');
        const clawR = setTex('claw_r', 'claw');

        if (wingL) {
          wingL.setPosition(-12, Math.round(-8 + hover));
          wingL.setRotation(wingFlap);
        }
        if (wingR) {
          wingR.setPosition(12, Math.round(-8 + hover));
          wingR.setRotation(-wingFlap);
        }
        if (torso) {
          torso.setPosition(0, Math.round(2 + hover));
          torso.setRotation(0);
        }
        if (voidCore) {
          voidCore.setPosition(0, Math.round(0 + hover));
          voidCore.setRotation(t * (isEnraged ? 2.4 : 1.3));
        }
        if (head) {
          head.setPosition(0, Math.round(-22 + hover * 1.05));
          head.setRotation(isTelegraph ? -0.07 * teleProgress : 0);
        }
        const clawRaise = isTelegraph ? -14 * teleProgress : isAttack ? 6 : Math.sin(t * 2.1) * 3;
        if (clawL) {
          clawL.setPosition(-24, Math.round(4 + hover + clawRaise));
          clawL.setFlipX(true);
          clawL.setRotation(isTelegraph ? -0.35 * teleProgress : isAttack ? 0.25 : 0);
        }
        if (clawR) {
          clawR.setPosition(24, Math.round(4 + hover + clawRaise));
          clawR.setFlipX(false);
          clawR.setRotation(isTelegraph ? 0.35 * teleProgress : isAttack ? -0.25 : 0);
        }
        break;
      }

      default:
        break;
    }

    // Crisp pixel warning rune above head during telegraph windup
    if (isTelegraph && teleProgress > 0.05) {
      BossVfxFactory.drawPixelRuneBadge(
        this.fxGfx,
        x,
        y - profile.baseRadiusPx - 14,
        10,
        teleProgress,
        anatomy.palette.glow,
        aiState.elapsedMs
      );
    }

    // Ghost afterimages for high-speed dash/swoop bosses (Pack 1 + Pack 2 unified)
    const afterimages = aiState.afterimages;
    const supportsRigAfterimage =
      profile.archetype === 'ash_knight' ||
      profile.archetype === 'storm_griffin' ||
      profile.archetype === 'phoenix' ||
      profile.archetype === 'spirit_lightning_tiger' ||
      (profile.archetype === 'cosmic_void_eye' && (aiState.phase2Transformed || isEnraged));
    const ghostPart =
      profile.archetype === 'storm_griffin' || profile.archetype === 'phoenix'
        ? partSet.body
        : profile.archetype === 'cosmic_void_eye'
          ? partSet.orb_p2 ?? partSet.orb_p1
          : partSet.torso;

    for (let i = 0; i < this.afterimageSprites.length; i += 1) {
      const ghost = this.afterimageSprites[i];
      if (supportsRigAfterimage && ghostPart && i < afterimages.length) {
        const ai = afterimages[i];
        ghost.setTexture(ghostPart.key);
        ghost.setPosition(Math.round(ai.x), Math.round(ai.y));
        ghost.setScale(1, 1);
        ghost.setFlipX(ai.facing < 0);
        ghost.setFlipY(false);
        ghost.setRotation(0);
        ghost.setTint(anatomy.palette.glow);
        ghost.setAlpha(Math.min(0.62, ai.alpha * 0.58));
        ghost.setVisible(true);
      } else {
        ghost.setVisible(false);
      }
    }
  }

  private drawPixelTelegraph(telegraph: BossTelegraphVisual, elapsedMs: number): void {
    const g = this.telegraphGfx;
    const pulse = 0.55 + Math.sin(elapsedMs * 0.024) * 0.35;
    const alpha = Math.min(0.95, 0.32 + telegraph.progress * 0.6);

    if (telegraph.kind === 'aim_line') {
      const dx = telegraph.targetX - telegraph.x;
      const dy = telegraph.targetY - telegraph.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const steps = Math.max(4, Math.floor(dist / 10));
      g.fillStyle(telegraph.color, alpha);
      for (let i = 0; i <= steps; i += 1) {
        if (i % 2 === 1 && telegraph.progress < 0.7) continue;
        const frac = i / steps;
        const px = Math.round(telegraph.x + dx * frac);
        const py = Math.round(telegraph.y + dy * frac);
        g.fillRect(px - 1, py - 1, 3, 3);
      }

      const tx = Math.round(telegraph.targetX);
      const ty = Math.round(telegraph.targetY);
      const r = Math.max(10, Math.round(telegraph.radiusPx * (1.2 - telegraph.progress * 0.42)));
      const arm = Math.max(4, Math.round(r * 0.45));
      g.fillStyle(0xfef08a, alpha);
      g.fillRect(tx - r, ty - r, arm, 2);
      g.fillRect(tx - r, ty - r, 2, arm);
      g.fillRect(tx + r - arm, ty - r, arm, 2);
      g.fillRect(tx + r - 2, ty - r, 2, arm);
      g.fillRect(tx - r, ty + r - 2, arm, 2);
      g.fillRect(tx - r, ty + r - arm, 2, arm);
      g.fillRect(tx + r - arm, ty + r - 2, arm, 2);
      g.fillRect(tx + r - 2, ty + r - arm, 2, arm);
      g.fillStyle(telegraph.color, alpha * 0.9);
      g.fillRect(tx - 4, ty - 1, 9, 2);
      g.fillRect(tx - 1, ty - 4, 2, 9);
      return;
    }

    if (telegraph.kind === 'ground_zone') {
      const halfW = Math.max(20, Math.round(telegraph.radiusPx));
      const gx = Math.round(telegraph.targetX);
      const gy = Math.round(telegraph.targetY);
      const zoneH = 12;

      g.fillStyle(telegraph.color, alpha * 0.32);
      g.fillRect(gx - halfW, gy - zoneH, halfW * 2, zoneH);
      g.fillStyle(telegraph.color, alpha);
      g.fillRect(gx - halfW, gy - 2, halfW * 2, 2);
      g.fillRect(gx - halfW, gy - zoneH, halfW * 2, 2);
      g.fillRect(gx - halfW, gy - zoneH, 2, zoneH);
      g.fillRect(gx + halfW - 2, gy - zoneH, 2, zoneH);

      const toothCount = Math.max(3, Math.floor(halfW / 14));
      const toothRise = Math.round(4 + telegraph.progress * 8);
      g.fillStyle(0xfef08a, alpha * pulse);
      for (let i = -toothCount; i <= toothCount; i += 1) {
        const px = gx + i * 14;
        g.fillRect(px - 2, gy - zoneH - toothRise, 4, 2);
        g.fillRect(px - 1, gy - zoneH - toothRise - 2, 2, 2);
      }
      return;
    }

    if (telegraph.kind === 'sky_pillars') {
      const spread = 86;
      const baseX = Math.round(telegraph.targetX);
      const baseY = Math.round(telegraph.targetY);
      const beamW = Math.max(8, Math.round(14 + telegraph.progress * 10));
      for (let i = -1; i <= 1; i += 1) {
        const px = baseX + i * spread;
        g.fillStyle(telegraph.color, alpha * 0.22);
        g.fillRect(px - Math.floor(beamW / 2), baseY - 260, beamW, 260);
        g.fillStyle(0xfef08a, alpha * pulse);
        g.fillRect(px - 1, baseY - 260, 2, 260);
        g.fillStyle(telegraph.color, alpha * 0.85);
        g.fillRect(px - 12, baseY - 4, 24, 4);
        g.fillStyle(0xfef08a, alpha);
        g.fillRect(px - 6, baseY - 6, 12, 2);
      }
      return;
    }

    if (telegraph.kind === 'ground_spikes') {
      const rise = Math.round(6 + telegraph.progress * 10);
      if (telegraph.markers && telegraph.markers.length > 0) {
        for (const m of telegraph.markers) {
          const mx = Math.round(m.x);
          const my = Math.round(m.y);
          const halfW = Math.max(8, Math.round(m.widthPx * 0.5));
          g.fillStyle(telegraph.color, alpha * 0.48);
          g.fillRect(mx - halfW, my - 5, halfW * 2, 5);
          g.fillStyle(0xfef08a, alpha * pulse);
          g.fillRect(mx - 4, my - 5 - rise, 8, 3);
          g.fillRect(mx - 2, my - 10 - rise, 4, 5);
          g.fillRect(mx - 1, my - 13 - rise, 2, 3);
          BossVfxFactory.drawPixelRuneBadge(
            g,
            mx,
            my - 22 - rise,
            8,
            telegraph.progress,
            telegraph.color,
            elapsedMs
          );
        }
        return;
      }
      const halfW = Math.max(24, Math.round(telegraph.radiusPx));
      const gx = Math.round(telegraph.targetX);
      const gy = Math.round(telegraph.targetY);
      const spikeCount = Math.max(3, Math.floor(halfW / 18));
      g.fillStyle(telegraph.color, alpha * 0.45);
      g.fillRect(gx - halfW, gy - 4, halfW * 2, 4);
      g.fillStyle(0xfef08a, alpha * pulse);
      for (let i = -spikeCount; i <= spikeCount; i += 1) {
        const px = gx + i * 18;
        g.fillRect(px - 3, gy - 4 - rise, 6, 3);
        g.fillRect(px - 1, gy - 8 - rise, 2, 4);
      }
      return;
    }

    if (telegraph.kind === 'charge_glow' || telegraph.kind === 'rebirth_ring') {
      BossVfxFactory.drawPixelRuneBadge(
        g,
        telegraph.x,
        telegraph.y,
        Math.max(14, Math.round(telegraph.radiusPx * (0.45 + telegraph.progress * 0.65))),
        telegraph.progress,
        telegraph.color,
        elapsedMs
      );
    }
  }

  private drawPixelEnrageAura(
    x: number,
    y: number,
    profile: BossFantasticProfile,
    segments: ReadonlyArray<BossSegmentNode>,
    enrageGlow: number,
    accentBright: number,
    elapsedMs: number
  ): void {
    const g = this.fxGfx;
    const t = elapsedMs * 0.004;

    if (profile.isSegmented && segments.length > 0) {
      for (let i = 0; i < segments.length; i += 2) {
        const seg = segments[i];
        const phase = t + i * 0.9;
        const ox = Math.round(Math.cos(phase) * (seg.radiusPx + 6));
        const oy = Math.round(
          Math.sin(phase * 1.3) * (seg.radiusPx + 5) - ((elapsedMs * 0.03 + i * 7) % 14)
        );
        const px = Math.round(seg.x) + ox;
        const py = Math.round(seg.y) + oy;
        const size = i === 0 ? 3 : 2;
        g.fillStyle(i % 4 === 0 ? enrageGlow : accentBright, 0.85);
        g.fillRect(px, py, size, size);
      }
      return;
    }

    const orbitR = profile.baseRadiusPx + 14;
    const sparkCount = 10;
    for (let i = 0; i < sparkCount; i += 1) {
      const a = t * 0.9 + (i / sparkCount) * Math.PI * 2;
      const lift = ((elapsedMs * 0.04 + i * 11) % 24) - 12;
      const px = Math.round(x + Math.cos(a) * orbitR);
      const py = Math.round(y + Math.sin(a) * (orbitR * 0.72) - lift * 0.5);
      const sz = i % 3 === 0 ? 3 : 2;
      g.fillStyle(i % 2 === 0 ? enrageGlow : accentBright, 0.88);
      g.fillRect(px, py, sz, sz);
    }
  }
}
