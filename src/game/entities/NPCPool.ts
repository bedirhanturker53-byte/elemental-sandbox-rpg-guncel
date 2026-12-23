import Phaser from 'phaser';
import { ensureNpcSculptedFrames, type NpcAnimFrameKeys } from '../../assets/npcSpriteRenderer';
import { getBlockById } from '../../data/BlockRegistry';
import type { NpcId, NpcRoutineState, NpcSnapshot } from '../../data/types';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { WorldData } from '../../world/WorldData';

export const NPC_POOL_CAPACITY = 8;
const NPC_PATROL_RADIUS_TILES = 3.2;
const NPC_WALK_SPEED_PX = 42;
const NPC_SHELTER_SPEED_PX = 64;

const GUARD_DETECT_RANGE_TILES = 10;
const GUARD_DETECT_RANGE_PX = GUARD_DETECT_RANGE_TILES * TILE_SIZE;
const GUARD_FIRE_COOLDOWN_SEC = 1.1;
const GUARD_DEFEND_SPEED_PX = 68;
const GUARD_MAX_CHASE_FROM_HOME_PX = 14 * TILE_SIZE;

const ROUTINE_SHORT_TAG: Readonly<Record<NpcRoutineState, string>> = Object.freeze({
  working: '',
  wandering: '',
  resting: ' · Dinleniyor',
  sheltering: ' · Sığındı',
  defending: ' · Savunmada',
  recovering: ' · Toparlanıyor',
});

export interface NpcGuardEnemyTarget {
  readonly x: number;
  readonly y: number;
}

export interface NpcPoolDefenseContext {
  readonly enemies: readonly NpcGuardEnemyTarget[];
  readonly onGuardFireProjectile?: (
    originX: number,
    originY: number,
    targetX: number,
    targetY: number
  ) => void;
}

interface NpcPoolSlot {
  active: boolean;
  npcId: NpcId | null;
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  homeTileX: number;
  homeTileY: number;
  x: number;
  y: number;
  targetX: number;
  idleTimerSec: number;
  guardFireCooldownSec: number;
  facing: 1 | -1;
  routineState: NpcRoutineState;
  displayName: string;
  accentHex: string;
  baseSpriteKey: string;
  animFrames: NpcAnimFrameKeys;
  animElapsedMs: number;
  lastTextureKey: string;
}

/**
 * Fixed-capacity (8) Phaser Object Pool for world NPCs (Phase 6.3).
 * Preallocates all sprite & label instances once; zero dynamic runtime allocations.
 * Fully cleaned up on destroy() for React StrictMode safety.
 */
export class NPCPool {
  private readonly scene: Phaser.Scene;
  private readonly slots: NpcPoolSlot[] = [];
  private activeCount = 0;
  private guardNearbyThreatCount = 0;

  public constructor(scene: Phaser.Scene, capacity: number = NPC_POOL_CAPACITY) {
    this.scene = scene;
    const safeCapacity = Math.max(1, Math.floor(capacity));
    for (let i = 0; i < safeCapacity; i += 1) {
      const sprite = scene.add.sprite(-9999, -9999, 'npc_guide');
      sprite.setOrigin(0.5, 1);
      sprite.setDepth(21);
      sprite.setVisible(false);
      sprite.setActive(false);

      const label = scene.add.text(-9999, -9999, '', {
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#020617',
        strokeThickness: 4,
        backgroundColor: 'rgba(6, 11, 22, 0.9)',
        padding: { x: 5, y: 2 },
        resolution: 2,
      });
      label.setOrigin(0.5, 1);
      label.setScale(0.46);
      label.setDepth(22);
      label.setVisible(false);
      label.setActive(false);

      this.slots.push({
        active: false,
        npcId: null,
        sprite,
        label,
        homeTileX: 0,
        homeTileY: 0,
        x: -9999,
        y: -9999,
        targetX: -9999,
        idleTimerSec: 0,
        guardFireCooldownSec: 0,
        facing: 1,
        routineState: 'working',
        displayName: '',
        accentHex: '#38bdf8',
        baseSpriteKey: 'npc_guide',
        animFrames: {
          idle0: 'npc_guide',
          idle1: 'npc_guide',
          walk0: 'npc_guide',
          walk1: 'npc_guide',
        },
        animElapsedMs: i * 160,
        lastTextureKey: 'npc_guide',
      });
    }
  }

  public getCapacity(): number {
    return this.slots.length;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public syncFromSnapshot(snapshot: NpcSnapshot): void {
    const desiredIds = new Set<NpcId>();
    for (const npc of snapshot.npcs) {
      if (npc.housed && npc.homeTileX !== null && npc.homeTileY !== null) {
        desiredIds.add(npc.id);
      }
    }

    // Release slots whose NPC is no longer housed
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.npcId && !desiredIds.has(slot.npcId)) {
        this.releaseSlot(slot);
      }
    }

    // Spawn or update active housed NPCs
    for (const npc of snapshot.npcs) {
      if (!npc.housed || npc.homeTileX === null || npc.homeTileY === null) {
        continue;
      }

      let slot = this.slots.find((s) => s.active && s.npcId === npc.id);
      const homeWorldX = (npc.homeTileX + 0.5) * TILE_SIZE;
      const homeWorldY = (npc.homeTileY + 1) * TILE_SIZE;

      if (!slot) {
        slot = this.slots.find((s) => !s.active);
        if (!slot) {
          continue;
        }
        slot.active = true;
        slot.npcId = npc.id;
        slot.homeTileX = npc.homeTileX;
        slot.homeTileY = npc.homeTileY;
        slot.x = homeWorldX;
        slot.y = homeWorldY;
        slot.targetX = homeWorldX;
        slot.idleTimerSec = 1.2 + (this.activeCount % 3) * 0.7;
        slot.facing = 1;
        slot.routineState = npc.routineState;
        slot.displayName = npc.name;
        slot.accentHex = npc.accentHex;
        slot.baseSpriteKey = npc.spriteKey;
        slot.animFrames = ensureNpcSculptedFrames(this.scene, npc.spriteKey);
        slot.animElapsedMs = this.activeCount * 180;
        slot.lastTextureKey = slot.animFrames.idle0;
        slot.sprite.setTexture(slot.animFrames.idle0);
        slot.sprite.setPosition(slot.x, slot.y);
        slot.sprite.setVisible(true);
        slot.sprite.setActive(true);
        slot.label.setColor(npc.accentHex);
        slot.label.setVisible(true);
        slot.label.setActive(true);
        this.refreshSlotLabel(slot);
        this.activeCount += 1;
      } else {
        const homeChanged =
          slot.homeTileX !== npc.homeTileX || slot.homeTileY !== npc.homeTileY;
        slot.homeTileX = npc.homeTileX;
        slot.homeTileY = npc.homeTileY;
        slot.displayName = npc.name;
        slot.accentHex = npc.accentHex;
        if (homeChanged) {
          slot.x = homeWorldX;
          slot.y = homeWorldY;
          slot.targetX = homeWorldX;
        }
        if (slot.routineState !== npc.routineState) {
          slot.routineState = npc.routineState;
          this.refreshSlotLabel(slot);
        }
      }
    }
  }

  private refreshSlotLabel(slot: NpcPoolSlot): void {
    const tag = ROUTINE_SHORT_TAG[slot.routineState] ?? '';
    slot.label.setText(`${slot.displayName}${tag}`);
    slot.label.setPosition(slot.x, slot.y - 48);
  }

  private releaseSlot(slot: NpcPoolSlot): void {
    if (!slot.active) {
      return;
    }
    slot.active = false;
    slot.npcId = null;
    slot.sprite.setVisible(false);
    slot.sprite.setActive(false);
    slot.sprite.setPosition(-9999, -9999);
    slot.label.setVisible(false);
    slot.label.setActive(false);
    slot.label.setPosition(-9999, -9999);
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  private isSolidAt(world: WorldData, tx: number, ty: number): boolean {
    if (!world.inBounds(tx, ty)) {
      return true;
    }
    return getBlockById(world.getFg(tx, ty))?.solid ?? false;
  }

  private canStandAt(world: WorldData, tx: number, ty: number): boolean {
    return (
      world.inBounds(tx, ty) &&
      !this.isSolidAt(world, tx, ty) &&
      !this.isSolidAt(world, tx, ty - 1) &&
      !this.isSolidAt(world, tx, ty - 2) &&
      this.isSolidAt(world, tx, ty + 1)
    );
  }

  public getGuardNearbyThreatCount(): number {
    return this.guardNearbyThreatCount;
  }

  public update(dtSec: number, world: WorldData, defense?: NpcPoolDefenseContext): void {
    this.guardNearbyThreatCount = 0;
    if (this.activeCount === 0 || dtSec <= 0) {
      return;
    }

    const clampedDt = Math.min(0.05, dtSec);
    const enemies = defense?.enemies ?? [];

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }

      if (slot.guardFireCooldownSec > 0) {
        slot.guardFireCooldownSec = Math.max(0, slot.guardFireCooldownSec - clampedDt);
      }

      const homeWorldX = (slot.homeTileX + 0.5) * TILE_SIZE;
      const homeWorldY = (slot.homeTileY + 1) * TILE_SIZE;
      const isGuard = slot.npcId === 'guard';

      let engagedTarget: NpcGuardEnemyTarget | null = null;
      if (isGuard && slot.routineState !== 'recovering' && enemies.length > 0) {
        let bestDistSq = GUARD_DETECT_RANGE_PX * GUARD_DETECT_RANGE_PX;
        let threatCount = 0;
        const guardCenterY = slot.y - 22;
        for (let e = 0; e < enemies.length; e += 1) {
          const enemy = enemies[e];
          const edx = enemy.x - slot.x;
          const edy = enemy.y - guardCenterY;
          const dSq = edx * edx + edy * edy;
          if (dSq <= GUARD_DETECT_RANGE_PX * GUARD_DETECT_RANGE_PX) {
            threatCount += 1;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              engagedTarget = enemy;
            }
          }
        }
        this.guardNearbyThreatCount = threatCount;
      }

      const mustReturnHome =
        !engagedTarget &&
        (slot.routineState === 'resting' ||
          slot.routineState === 'sheltering' ||
          slot.routineState === 'recovering');

      if (engagedTarget) {
        const dxToEnemy = engagedTarget.x - slot.x;
        slot.facing = dxToEnemy >= 0 ? 1 : -1;
        // Advance toward threat while keeping a 3-tile standoff & staying within patrol leash
        const desiredStandOffX = engagedTarget.x - slot.facing * (3.2 * TILE_SIZE);
        const clampedTargetX = Math.max(
          homeWorldX - GUARD_MAX_CHASE_FROM_HOME_PX,
          Math.min(homeWorldX + GUARD_MAX_CHASE_FROM_HOME_PX, desiredStandOffX)
        );
        slot.targetX = clampedTargetX;

        if (slot.guardFireCooldownSec <= 0 && defense?.onGuardFireProjectile) {
          slot.guardFireCooldownSec = GUARD_FIRE_COOLDOWN_SEC;
          defense.onGuardFireProjectile(slot.x, slot.y - 22, engagedTarget.x, engagedTarget.y);
        }
      } else if (mustReturnHome) {
        slot.targetX = homeWorldX;
      } else {
        slot.idleTimerSec -= clampedDt;
        if (slot.idleTimerSec <= 0) {
          slot.idleTimerSec = 2.0 + ((i * 1.37 + Math.abs(slot.x) * 0.01) % 2.4);
          const dir = slot.x >= homeWorldX ? -1 : 1;
          const patrolRadius = isGuard ? NPC_PATROL_RADIUS_TILES * 1.6 : NPC_PATROL_RADIUS_TILES;
          const offsetTiles = ((i + 1) * 1.15) % patrolRadius;
          slot.targetX = homeWorldX + dir * Math.max(0.8, offsetTiles) * TILE_SIZE;
        }
      }

      const dx = slot.targetX - slot.x;
      const speed = engagedTarget
        ? GUARD_DEFEND_SPEED_PX
        : mustReturnHome
          ? NPC_SHELTER_SPEED_PX
          : NPC_WALK_SPEED_PX;

      if (Math.abs(dx) > 1.5) {
        const dir: 1 | -1 = dx >= 0 ? 1 : -1;
        if (!engagedTarget) {
          slot.facing = dir;
        }
        const step = Math.min(Math.abs(dx), speed * clampedDt) * dir;
        const nextX = slot.x + step;
        const feetTileY = Math.floor((slot.y - 1) / TILE_SIZE);
        const probeTileX = Math.floor((nextX + dir * 5) / TILE_SIZE);

        if (this.canStandAt(world, probeTileX, feetTileY)) {
          slot.x = nextX;
        } else if (mustReturnHome && Math.abs(slot.x - homeWorldX) > TILE_SIZE * 5) {
          slot.x = homeWorldX;
          slot.y = homeWorldY;
        } else {
          slot.targetX = slot.x;
          slot.idleTimerSec = 1.4;
        }
      }

      // Keep grounded on floor tile
      const currTileX = Math.floor(slot.x / TILE_SIZE);
      const currTileY = Math.floor((slot.y - 1) / TILE_SIZE);
      if (world.inBounds(currTileX, currTileY + 1) && !this.isSolidAt(world, currTileX, currTileY + 1)) {
        slot.y = Math.min(homeWorldY, slot.y + 180 * clampedDt);
      }

      slot.animElapsedMs += clampedDt * 1000;
      const isMoving = Math.abs(dx) > 1.5;
      let nextTextureKey = slot.animFrames.idle0;
      if (isMoving) {
        const walkStep = Math.floor(slot.animElapsedMs / 170) % 4;
        nextTextureKey =
          walkStep === 0
            ? slot.animFrames.walk0
            : walkStep === 2
              ? slot.animFrames.walk1
              : slot.animFrames.idle0;
      } else {
        const idleStep = Math.floor(slot.animElapsedMs / 620) % 2;
        nextTextureKey = idleStep === 1 ? slot.animFrames.idle1 : slot.animFrames.idle0;
      }
      if (nextTextureKey !== slot.lastTextureKey) {
        slot.lastTextureKey = nextTextureKey;
        slot.sprite.setTexture(nextTextureKey);
      }

      slot.sprite.setFlipX(slot.facing < 0);
      slot.sprite.setPosition(Math.round(slot.x), Math.round(slot.y));
      slot.label.setPosition(Math.round(slot.x), Math.round(slot.y - 48));
    }
  }

  public getLiveTilePositions(): Map<NpcId, { readonly tileX: number; readonly tileY: number }> {
    const map = new Map<NpcId, { readonly tileX: number; readonly tileY: number }>();
    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (slot.active && slot.npcId) {
        map.set(slot.npcId, {
          tileX: Math.floor(slot.x / TILE_SIZE),
          tileY: Math.floor((slot.y - 1) / TILE_SIZE),
        });
      }
    }
    return map;
  }

  /**
   * Hit-tests active NPCs near a world-space pointer coordinate (for right-click interaction).
   */
  public findNpcAtWorldPoint(
    worldX: number,
    worldY: number,
    maxRadiusPx: number = 26
  ): NpcId | null {
    let bestId: NpcId | null = null;
    let bestDistSq = maxRadiusPx * maxRadiusPx;

    for (let i = 0; i < this.slots.length; i += 1) {
      const slot = this.slots[i];
      if (!slot.active || !slot.npcId) {
        continue;
      }
      const centerX = slot.x;
      const centerY = slot.y - 22;
      const dx = worldX - centerX;
      const dy = worldY - centerY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestId = slot.npcId;
      }
    }

    return bestId;
  }

  public clearAll(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.releaseSlot(this.slots[i]);
    }
    this.activeCount = 0;
  }

  public destroy(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i].sprite.destroy();
      this.slots[i].label.destroy();
    }
    this.slots.length = 0;
    this.activeCount = 0;
  }
}
