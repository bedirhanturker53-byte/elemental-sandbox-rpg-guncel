import Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry } from '../../assets/AssetRegistry';
import { isBlockSolid } from '../../data/BlockRegistry';
import type {
  DamageType,
  DummyResistanceProfileId,
  ElementReactionResult,
  ElementResistances,
  StatusEffectId,
} from '../../data/types';
import { calculateDamage } from '../../systems/damageCalculator';
import { evaluateElementReaction } from '../../systems/elementReactionLogic';
import { StatusEffectManager } from '../../systems/StatusEffectManager';
import type { WorldData } from '../../world/WorldData';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { ProjectileHitTarget } from './ProjectilePool';
import type { FloatingTextPool } from './FloatingTextPool';

export interface ElementReactionTriggerEvent {
  readonly result: ElementReactionResult;
  readonly targetType: 'dummy' | 'enemy' | 'boss';
  readonly targetId: string;
  readonly x: number;
  readonly y: number;
  readonly knockbackDirX: -1 | 1;
}

export interface DummyResistanceProfile {
  readonly id: DummyResistanceProfileId;
  readonly label: string;
  readonly badge: string;
  readonly defense: number;
  readonly resistances: ElementResistances;
}

export const DUMMY_RESISTANCE_PROFILES: Readonly<
  Record<DummyResistanceProfileId, DummyResistanceProfile>
> = Object.freeze({
  normal: Object.freeze({
    id: 'normal',
    label: 'Normal',
    badge: 'DEF 0',
    defense: 0,
    resistances: Object.freeze({}),
  }),
  fire_resistant: Object.freeze({
    id: 'fire_resistant',
    label: 'Ateş Direnci %75',
    badge: 'DEF 5 · Ateş %75',
    defense: 5,
    resistances: Object.freeze({ fire: 0.75 }),
  }),
  armored: Object.freeze({
    id: 'armored',
    label: 'Ağır Zırh',
    badge: 'DEF 60',
    defense: 60,
    resistances: Object.freeze({}),
  }),
  fire_weak: Object.freeze({
    id: 'fire_weak',
    label: 'Ateş Zayıflığı',
    badge: 'Ateş -%30',
    defense: 0,
    resistances: Object.freeze({ fire: -0.3 }),
  }),
});

export interface DummyStatusApplication {
  readonly id: StatusEffectId;
  readonly durationMs: number;
  readonly power?: number;
}

export interface DummyIncomingAttack {
  /** Pre-mitigation raw damage (already includes weapon/spell base + stat + crit if pre-rolled). */
  readonly rawDamage: number;
  readonly damageType: DamageType;
  readonly isCrit: boolean;
  readonly label: string;
  readonly statuses?: readonly DummyStatusApplication[];
  readonly knockbackDirX?: -1 | 1;
  readonly knockbackStrength?: number;
  readonly isReactionSecondary?: boolean;
  /** v4.5.0: World X coordinate of attacker/source for directional front-shield checks. */
  readonly attackerX?: number;
  /** v4.5.0: Piercing attacks bypass front shields. */
  readonly isPiercing?: boolean;
  /** v4.5.0: AoE explosions bypass front shields. */
  readonly isAoe?: boolean;
}

interface FloatingCombatText {
  active: boolean;
  text: Phaser.GameObjects.Text;
  vy: number;
  ageSec: number;
  ttlSec: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  ageSec: number;
  ttlSec: number;
}

const FLOATING_TEXT_POOL_SIZE = 14;
const SPARK_POOL_SIZE = 18;

export function getDamageTextColor(
  damageType: DamageType | 'poison',
  isCrit: boolean
): string {
  if (isCrit) {
    return '#fde047';
  }
  switch (damageType) {
    case 'fire':
      return '#fb923c';
    case 'water':
      return '#38bdf8';
    case 'earth':
      return '#f59e0b';
    case 'air':
      return '#67e8f9';
    case 'frost':
      return '#7dd3fc';
    case 'lightning':
      return '#facc15';
    case 'poison':
      return '#4ade80';
    case 'physical':
    default:
      return '#f8fafc';
  }
}

function findDummySpawnTile(
  world: WorldData,
  desiredTileX: number,
  nearTileY: number
): { readonly x: number; readonly y: number } {
  const clampedX = Math.max(2, Math.min(world.width - 3, desiredTileX));

  const tryColumn = (tx: number): number | null => {
    const startY = Math.max(2, nearTileY - 6);
    const endY = Math.min(world.height - 3, nearTileY + 10);
    for (let ty = startY; ty <= endY; ty += 1) {
      const aboveSolid =
        !isBlockSolid(world.getFg(tx, ty)) && !isBlockSolid(world.getFg(tx, ty - 1));
      const groundSolid = isBlockSolid(world.getFg(tx, ty + 1));
      if (aboveSolid && groundSolid) {
        return ty;
      }
    }
    return null;
  };

  const offsets = [0, 1, -1, 2, -2, 3, -3, 4, -4];
  for (const offset of offsets) {
    const tx = Math.max(2, Math.min(world.width - 3, clampedX + offset));
    const foundY = tryColumn(tx);
    if (foundY !== null) {
      return { x: tx, y: foundY };
    }
  }

  return {
    x: clampedX,
    y: Math.max(2, Math.min(world.height - 3, nearTileY)),
  };
}

/**
 * Static Training Dummy (Phase 4.1 + 4.2, zero AI):
 * absorbs weapon & spell attacks via DamageCalculator against switchable resistance profiles,
 * tracks all 7 status effects (with 1000ms Burn/Poison DoT ticks), and displays color-coded combat numbers.
 */
export class TrainingDummy {
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly labelText: Phaser.GameObjects.Text;
  private readonly statusText: Phaser.GameObjects.Text;
  private readonly sparkGraphics: Phaser.GameObjects.Graphics;
  private readonly floatingTexts: FloatingCombatText[] = [];
  private readonly sparks: SparkParticle[] = [];
  private readonly statusEffects = new StatusEffectManager();
  private playerArmorPenetration = 0;

  public setPlayerArmorPenetration(armorPenetration: number): void {
    this.playerArmorPenetration = Math.max(0, armorPenetration);
  }

  private profileId: DummyResistanceProfileId = 'normal';
  private baseX = 0;
  private baseY = 0;
  private knockbackOffsetX = 0;
  private active = false;
  private shakeTimerSec = 0;
  private flashTimerSec = 0;
  private totalHitsReceived = 0;
  private lastDamageReceived = 0;
  private lastStatusDisplay = '';
  private lastReactionMs = 0;
  private onElementReaction: ((ev: ElementReactionTriggerEvent) => void) | null = null;
  private floatingTextPool: FloatingTextPool | null = null;
  private destroyed = false;

  public setFloatingTextPool(pool: FloatingTextPool | null): void {
    this.floatingTextPool = pool;
  }

  public constructor(scene: Phaser.Scene) {
    const textureKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.ENTITY_TRAINING_DUMMY);
    this.sprite = scene.add.sprite(0, 0, textureKey);
    this.sprite.setOrigin(0.5, 1);
    this.sprite.setDepth(19);
    this.sprite.setVisible(false);
    this.sprite.setActive(false);

    this.labelText = scene.add.text(0, 0, 'Eğitim Kuklası', {
      fontFamily: 'monospace',
      fontSize: '7px',
      color: '#fde68a',
      stroke: '#0b0f19',
      strokeThickness: 2,
    });
    this.labelText.setOrigin(0.5, 1);
    this.labelText.setResolution(3);
    this.labelText.setDepth(26);
    this.labelText.setVisible(false);

    this.statusText = scene.add.text(0, 0, '', {
      fontFamily: 'monospace',
      fontSize: '5.5px',
      fontStyle: 'bold',
      color: '#fb923c',
      stroke: '#090d16',
      strokeThickness: 2,
      align: 'center',
      wordWrap: { width: 108, useAdvancedWrap: true },
    });
    this.statusText.setOrigin(0.5, 1);
    this.statusText.setResolution(3);
    this.statusText.setDepth(27);
    this.statusText.setVisible(false);

    this.sparkGraphics = scene.add.graphics();
    this.sparkGraphics.setDepth(26);

    for (let i = 0; i < FLOATING_TEXT_POOL_SIZE; i += 1) {
      const text = scene.add.text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '8px',
        fontStyle: 'bold',
        color: '#fef08a',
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

    for (let i = 0; i < SPARK_POOL_SIZE; i += 1) {
      this.sparks.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        color: 0xfb923c,
        ageSec: 0,
        ttlSec: 0.4,
      });
    }

    this.refreshHeaderLabel();
  }

  public isActive(): boolean {
    return this.active && !this.destroyed;
  }

  public getPosition(): { readonly x: number; readonly y: number } {
    return { x: this.baseX + this.knockbackOffsetX, y: this.baseY - 8 };
  }

  public getProfileId(): DummyResistanceProfileId {
    return this.profileId;
  }

  public getProfile(): DummyResistanceProfile {
    return DUMMY_RESISTANCE_PROFILES[this.profileId];
  }

  public setProfile(profileId: DummyResistanceProfileId): DummyResistanceProfile {
    this.profileId = profileId;
    this.refreshHeaderLabel();
    if (this.active) {
      const profile = this.getProfile();
      this.spawnFloatingText(
        this.baseX,
        this.baseY - 26,
        `Profil: ${profile.label}`,
        '#7dd3fc',
        false
      );
    }
    return this.getProfile();
  }

  public getStatusManager(): StatusEffectManager {
    return this.statusEffects;
  }

  public setElementReactionCallback(
    callback: ((ev: ElementReactionTriggerEvent) => void) | null
  ): void {
    this.onElementReaction = callback;
  }

  public applyStatusForDev(id: StatusEffectId, durationMs = 6000, power = 1): void {
    if (!this.isActive()) {
      return;
    }
    this.statusEffects.apply({ id, durationMs, power });
    this.syncStatusText();
    this.spawnFloatingText(
      this.baseX + this.knockbackOffsetX,
      this.baseY - 26,
      id === 'wet'
        ? '💧 ISLAK UYGULANDI!'
        : id === 'chilled'
          ? '❄️ ÜŞÜME UYGULANDI!'
          : id === 'frozen'
            ? '🧊 DONMUŞ UYGULANDI!'
            : id === 'shocked'
              ? '⚡ ŞOK UYGULANDI!'
              : `Durum: ${id}`,
      id === 'shocked'
        ? '#facc15'
        : id === 'wet' || id === 'chilled' || id === 'frozen'
          ? '#38bdf8'
          : '#fb923c',
      true
    );
  }

  public getTotalHitsReceived(): number {
    return this.totalHitsReceived;
  }

  public getLastDamageReceived(): number {
    return this.lastDamageReceived;
  }

  public spawnNear(
    world: WorldData,
    originTileX: number,
    originTileY: number,
    facing: 'left' | 'right' = 'right'
  ): { readonly x: number; readonly y: number } {
    const dir = facing === 'left' ? -1 : 1;
    const tile = findDummySpawnTile(world, originTileX + dir * 4, originTileY);
    this.baseX = tile.x * TILE_SIZE + TILE_SIZE / 2;
    this.baseY = (tile.y + 1) * TILE_SIZE;
    this.knockbackOffsetX = 0;
    this.active = true;
    this.shakeTimerSec = 0;
    this.flashTimerSec = 0;
    this.statusEffects.clear();
    this.lastStatusDisplay = '';
    this.lastReactionMs = 0;

    this.sprite.setPosition(Math.round(this.baseX), Math.round(this.baseY));
    this.sprite.clearTint();
    this.sprite.setVisible(true);
    this.sprite.setActive(true);

    this.refreshHeaderLabel();
    this.labelText.setPosition(Math.round(this.baseX), Math.round(this.baseY - 19));
    this.labelText.setVisible(true);

    this.statusText.setPosition(Math.round(this.baseX), Math.round(this.baseY - 28));
    this.statusText.setText('');
    this.statusText.setVisible(false);

    return tile;
  }

  public hide(): void {
    this.active = false;
    this.knockbackOffsetX = 0;
    this.statusEffects.clear();
    this.lastStatusDisplay = '';
    this.lastReactionMs = 0;
    this.sprite.setVisible(false);
    this.sprite.setActive(false);
    this.labelText.setVisible(false);
    this.statusText.setVisible(false);
    this.sparkGraphics.clear();
    for (const entry of this.floatingTexts) {
      entry.active = false;
      entry.text.setVisible(false);
    }
    for (const spark of this.sparks) {
      spark.active = false;
    }
  }

  public getHitTarget(): ProjectileHitTarget | null {
    if (!this.isActive()) {
      return null;
    }
    return {
      id: 'training_dummy',
      x: this.baseX + this.knockbackOffsetX,
      y: this.baseY - 8,
      radiusPx: 10,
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
        this.receiveAttack({
          rawDamage: hit.damage,
          damageType: hit.damageType,
          isCrit: hit.isCrit,
          label: hit.isAoe ? `${hit.label} (AoE)` : hit.label,
          statuses,
          knockbackDirX: hit.knockbackDirX,
          knockbackStrength: hit.knockbackStrength,
        });
      },
    };
  }

  /**
   * Computes mitigated damage via DamageCalculator against this dummy's Defense & Elemental Resistances,
   * applies any status effects / knockback, and spawns color-coded floating combat numbers.
   */
  public receiveAttack(input: DummyIncomingAttack): number {
    if (!this.isActive()) {
      return 0;
    }

    const profile = this.getProfile();
    const isTargetShocked = this.statusEffects.has('shocked');
    const shockedAdjustedRaw =
      input.isCrit && isTargetShocked
        ? Math.max(1, Math.round(input.rawDamage * 1.2))
        : input.rawDamage;
    const calc = calculateDamage({
      baseDamage: shockedAdjustedRaw,
      damageType: input.damageType,
      critChance: 0, // crit already rolled by attacker & reflected in rawDamage if pre-scaled, or passed via isCrit
      targetDefense: profile.defense,
      armorPenetration: this.playerArmorPenetration,
      targetResistances: profile.resistances,
      isTargetShielded: this.statusEffects.isShielded(),
      isTargetShocked,
      randomFn: () => 0.99,
    });

    const finalDmg = calc.finalDamage;
    this.totalHitsReceived += 1;
    this.lastDamageReceived = finalDmg;
    this.shakeTimerSec = 0.22;
    this.flashTimerSec = 0.11;

    const flashColor = input.isCrit
      ? 0xfef08a
      : input.damageType === 'fire'
        ? 0xfb923c
        : input.damageType === 'water'
          ? 0x38bdf8
          : input.damageType === 'earth'
            ? 0xf59e0b
            : input.damageType === 'air'
              ? 0x67e8f9
              : input.damageType === 'frost'
                ? 0x7dd3fc
                : input.damageType === 'lightning'
                  ? 0xfacc15
                  : 0xffffff;
    this.sprite.setTintFill(flashColor);

    // v1.3.0 Evaluate 4-Element Reaction against pre-hit active statuses (respecting 1500ms per-target cooldown)
    let reactionTriggered: ElementReactionResult | null = null;
    if (!input.isReactionSecondary) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const activeStatusIds = this.statusEffects.getActive().map((s) => s.id);
      const reaction = evaluateElementReaction(
        activeStatusIds,
        input.damageType,
        finalDmg,
        nowMs,
        this.lastReactionMs
      );
      if (reaction) {
        this.lastReactionMs = nowMs;
        reactionTriggered = reaction;
        if (reaction.consumeStatus) {
          this.statusEffects.remove(reaction.consumeStatus);
        }
        if (reaction.applyStunDurationMs > 0) {
          this.statusEffects.apply({
            id: 'stunned',
            durationMs: reaction.applyStunDurationMs,
            power: 1,
          });
        }
        if (reaction.applySlowDurationMs > 0) {
          this.statusEffects.apply({
            id: 'slow',
            durationMs: reaction.applySlowDurationMs,
            power: 35,
          });
        }
        if (reaction.applyFrozenDurationMs && reaction.applyFrozenDurationMs > 0) {
          this.statusEffects.apply({
            id: 'frozen',
            durationMs: reaction.applyFrozenDurationMs,
            power: 1,
          });
        }
        if (reaction.knockbackStrength > 0) {
          const rDir = input.knockbackDirX ?? 1;
          this.knockbackOffsetX = Math.max(
            -18,
            Math.min(18, this.knockbackOffsetX + rDir * Math.min(14, reaction.knockbackStrength))
          );
        }
        this.lastDamageReceived = finalDmg + reaction.bonusDamage;
        this.syncStatusText();
      }
    }

    if (input.statuses && input.statuses.length > 0) {
      for (const st of input.statuses) {
        if (st.id === 'knockback') {
          this.statusEffects.apply({ id: 'knockback', durationMs: 450, power: st.power ?? 1 });
        } else {
          this.statusEffects.apply({
            id: st.id,
            durationMs: st.durationMs,
            power: st.power ?? 0,
          });
        }
      }
      this.syncStatusText();
    }

    if (input.knockbackStrength && input.knockbackStrength > 0) {
      const dir = input.knockbackDirX ?? 1;
      this.knockbackOffsetX = Math.max(
        -18,
        Math.min(18, this.knockbackOffsetX + dir * Math.min(14, input.knockbackStrength))
      );
      this.spawnSparks(this.baseX + this.knockbackOffsetX, this.baseY - 8, 0x67e8f9, 4);
    }

    const suffix = calc.resisted ? ' (Direnç)' : calc.weak ? ' (Zayıf!)' : '';
    const critBang = input.isCrit ? '!' : '';
    const display = `${finalDmg}${critBang} · ${input.label}${suffix}`;
    const color = getDamageTextColor(input.damageType, input.isCrit);
    const jitterX = ((this.totalHitsReceived % 3) - 1) * 5;
    this.spawnFloatingText(
      this.baseX + this.knockbackOffsetX + jitterX,
      this.baseY - 24,
      display,
      color,
      input.isCrit
    );

    if (reactionTriggered) {
      const rx = this.baseX + this.knockbackOffsetX;
      const ry = this.baseY - 8;
      this.spawnFloatingText(
        rx,
        this.baseY - 36,
        `${reactionTriggered.label} +${reactionTriggered.bonusDamage}`,
        reactionTriggered.colorHex,
        true,
        true
      );
      this.spawnSparks(rx, ry, reactionTriggered.accentColorNum, 10);
      this.onElementReaction?.({
        result: reactionTriggered,
        targetType: 'dummy',
        targetId: 'training_dummy',
        x: rx,
        y: ry,
        knockbackDirX: input.knockbackDirX ?? 1,
      });
    }

    if (input.damageType !== 'physical') {
      this.spawnSparks(this.baseX + this.knockbackOffsetX, this.baseY - 9, flashColor, 5);
    }

    return finalDmg + (reactionTriggered?.bonusDamage ?? 0);
  }

  /**
   * Backward-compatible physical hit shortcut (delegates to receiveAttack).
   */
  public receiveHit(damage: number, isCrit: boolean, label: string): void {
    this.receiveAttack({
      rawDamage: damage,
      damageType: 'physical',
      isCrit,
      label,
    });
  }

  public update(dtSec: number): void {
    if (this.destroyed) {
      return;
    }

    if (this.active) {
      const dtMs = dtSec * 1000;
      const stepped = this.statusEffects.update(dtMs);

      if (stepped.ticks.length > 0) {
        const profile = this.getProfile();
        for (const tick of stepped.ticks) {
          const isFire = tick.isFireElemental;
          const dotCalc = calculateDamage({
            baseDamage: tick.power,
            damageType: isFire ? 'fire' : 'physical',
            critChance: 0,
            targetDefense: 0, // Poison is non-elemental DoT, ignores armor; Fire ignores armor
            targetResistances: isFire ? profile.resistances : undefined,
            isTargetShielded: this.statusEffects.isShielded(),
            randomFn: () => 0.99,
          });
          this.totalHitsReceived += 1;
          this.lastDamageReceived = dotCalc.finalDamage;
          this.flashTimerSec = 0.08;
          this.sprite.setTintFill(isFire ? 0xfb923c : 0x4ade80);
          const tag = isFire ? 'Yanma' : 'Zehir';
          this.spawnFloatingText(
            this.baseX + this.knockbackOffsetX + (isFire ? -4 : 4),
            this.baseY - 22,
            `-${dotCalc.finalDamage} ${tag}`,
            getDamageTextColor(isFire ? 'fire' : 'poison', false),
            false
          );
          this.spawnSparks(
            this.baseX + this.knockbackOffsetX,
            this.baseY - 9,
            isFire ? 0xfb923c : 0x4ade80,
            4
          );
        }
      }

      if (this.statusEffects.getCount() > 0 || stepped.expired.length > 0) {
        this.syncStatusText();
      }

      // Smooth spring return from knockback
      if (Math.abs(this.knockbackOffsetX) > 0.1) {
        const springDamp = 1 - Math.exp(-8 * dtSec);
        this.knockbackOffsetX += (0 - this.knockbackOffsetX) * springDamp;
      } else {
        this.knockbackOffsetX = 0;
      }

      const drawBaseX = this.baseX + this.knockbackOffsetX;
      if (this.shakeTimerSec > 0) {
        this.shakeTimerSec = Math.max(0, this.shakeTimerSec - dtSec);
        const amp = (this.shakeTimerSec / 0.22) * 3.5;
        const offsetX = Math.sin(this.shakeTimerSec * 70) * amp;
        this.sprite.setPosition(Math.round(drawBaseX + offsetX), Math.round(this.baseY));
        this.sprite.setRotation(offsetX * 0.045);
      } else if (this.statusEffects.isStunned()) {
        const wobble = Math.sin(performance.now() * 0.025) * 1.2;
        this.sprite.setPosition(Math.round(drawBaseX + wobble), Math.round(this.baseY));
        this.sprite.setRotation(wobble * 0.03);
      } else {
        this.sprite.setPosition(Math.round(drawBaseX), Math.round(this.baseY));
        this.sprite.setRotation(0);
      }

      this.labelText.setPosition(Math.round(drawBaseX), Math.round(this.baseY - 19));
      this.statusText.setPosition(Math.round(drawBaseX), Math.round(this.baseY - 28));

      if (this.flashTimerSec > 0) {
        this.flashTimerSec = Math.max(0, this.flashTimerSec - dtSec);
        if (this.flashTimerSec <= 0) {
          this.applyPassiveStatusTint();
        }
      } else {
        this.applyPassiveStatusTint();
      }
    }

    this.updateSparks(dtSec);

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
      const alpha = Math.max(0, 1 - entry.ageSec / entry.ttlSec);
      entry.text.setAlpha(alpha);
    }
  }

  private refreshHeaderLabel(): void {
    const profile = this.getProfile();
    this.labelText.setText(`Kukla · ${profile.badge}`);
  }

  private syncStatusText(): void {
    const formatted = this.statusEffects.formatWorldTags();
    if (formatted === this.lastStatusDisplay) {
      return;
    }
    this.lastStatusDisplay = formatted;
    if (!formatted) {
      this.statusText.setVisible(false);
      this.statusText.setText('');
      return;
    }
    this.statusText.setText(formatted);
    this.statusText.setVisible(this.active);
  }

  private applyPassiveStatusTint(): void {
    if (this.statusEffects.isFrozen()) {
      this.sprite.setTint(0x7dd3fc);
    } else if (this.statusEffects.isStunned()) {
      this.sprite.setTint(0xfef08a);
    } else if (this.statusEffects.has('shocked')) {
      this.sprite.setTint(0xfde047);
    } else if (this.statusEffects.has('chilled')) {
      this.sprite.setTint(0xbae6fd);
    } else if (this.statusEffects.has('burning')) {
      this.sprite.setTint(0xfdba74);
    } else if (this.statusEffects.has('poisoned')) {
      this.sprite.setTint(0x86efac);
    } else if (this.statusEffects.has('wet') || this.statusEffects.has('slow')) {
      this.sprite.setTint(0x93c5fd);
    } else {
      this.sprite.clearTint();
    }
  }

  private spawnSparks(x: number, y: number, color: number, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i += 1) {
      const s = this.sparks[i];
      if (s.active) continue;
      const angle = ((spawned + 0.5) / count) * Math.PI * 2 + (this.totalHitsReceived % 5) * 0.3;
      const speed = 26 + (spawned % 3) * 14;
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - 18;
      s.color = color;
      s.ageSec = 0;
      s.ttlSec = 0.32;
      spawned += 1;
    }
  }

  private updateSparks(dtSec: number): void {
    this.sparkGraphics.clear();
    for (let i = 0; i < this.sparks.length; i += 1) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.ageSec += dtSec;
      if (s.ageSec >= s.ttlSec) {
        s.active = false;
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vy += 65 * dtSec;
      const alpha = Math.max(0, 1 - s.ageSec / s.ttlSec);
      this.sparkGraphics.fillStyle(s.color, alpha);
      this.sparkGraphics.fillRect(Math.round(s.x - 1), Math.round(s.y - 1), 2, 2);
    }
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
    chosen.ttlSec = isReaction ? 1.55 : isCrit ? 1.2 : 1.05;
    chosen.vy = isReaction ? -20 : isCrit ? -26 : -22;
    chosen.text.setFontSize(isReaction ? '11px' : isCrit ? '9.5px' : '8px');
    chosen.text.setText(message);
    chosen.text.setColor(color);
    chosen.text.setAlpha(1);
    chosen.text.setPosition(Math.round(x), Math.round(y));
    chosen.text.setVisible(true);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.active = false;
    this.statusEffects.clear();
    this.sprite.destroy();
    this.labelText.destroy();
    this.statusText.destroy();
    this.sparkGraphics.destroy();
    for (let i = 0; i < this.floatingTexts.length; i += 1) {
      this.floatingTexts[i].text.destroy();
    }
    this.floatingTexts.length = 0;
  }
}
