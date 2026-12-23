import Phaser from 'phaser';
import { assetRegistry } from '../../assets/AssetRegistry';
import { PROCEDURAL_TEXTURE_KEYS } from '../../assets/ProceduralAtlas';
import { getAnimalById } from '../../data/AnimalRegistry';
import { BLOCK_ID, isBlockSolid } from '../../data/BlockRegistry';
import type { AnimalRuntimeState, AnimalTypeId } from '../../data/types';
import { ANIMAL_POOL_CAPACITY, isAnimalFed } from '../../systems/husbandryLogic';
import type { WorldData } from '../../world/WorldData';
import {
  resolveCreatureAnimFrame4,
  type CreatureAnimFrame4,
} from '../../assets/creatureVisualLogic';
import { TILE_SIZE } from './playerPhysics';

interface PooledAnimalSlot {
  active: boolean;
  animalId: string | null;
  typeId: AnimalTypeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  wanderTimerSec: number;
  wanderDir: -1 | 0 | 1;
  moveSpeed: number;
  bobPhase: number;
  productReady: boolean;
  fed: boolean;
  baseTextureKey: string;
  frames4: readonly [string, string, string, string];
  animElapsedMs: number;
  lastAnimFrame: CreatureAnimFrame4;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly badgeText: Phaser.GameObjects.Text;
}

const ANIMAL_GRAVITY = 520;
const ANIMAL_MAX_FALL = 280;

function isLargeAnimal(typeId: AnimalTypeId): boolean {
  return (
    typeId === 'cow' ||
    typeId === 'fire_ram' ||
    typeId === 'water_deer' ||
    typeId === 'cloud_goat'
  );
}

/**
 * Fixed-capacity preallocated pool (12) for farm & fantasy elemental animals.
 * Zero runtime sprite allocations or destructions during gameplay.
 */
export class AnimalPool {
  private readonly scene: Phaser.Scene;
  private readonly capacity: number;
  private readonly slots: PooledAnimalSlot[] = [];

  public constructor(scene: Phaser.Scene, capacity: number = ANIMAL_POOL_CAPACITY) {
    this.scene = scene;
    this.capacity = capacity;

    for (let i = 0; i < capacity; i += 1) {
      const sprite = scene.add
        .sprite(-9999, -9999, PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN)
        .setOrigin(0.5, 1)
        .setDepth(21)
        .setVisible(false);

      const badgeText = scene.add
        .text(-9999, -9999, '', {
          fontFamily: 'monospace',
          fontSize: '9px',
          color: '#fde047',
          backgroundColor: 'rgba(10, 16, 28, 0.78)',
          padding: { left: 2, right: 2, top: 1, bottom: 1 },
        })
        .setResolution(2)
        .setScale(0.65)
        .setOrigin(0.5, 1)
        .setDepth(22)
        .setVisible(false);

      this.slots.push({
        active: false,
        animalId: null,
        typeId: 'chicken',
        x: -9999,
        y: -9999,
        vx: 0,
        vy: 0,
        facing: 1,
        wanderTimerSec: 1.5 + (i % 4) * 0.6,
        wanderDir: 0,
        moveSpeed: 24,
        bobPhase: i * 1.1,
        productReady: false,
        fed: true,
        baseTextureKey: PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN,
        frames4: [
          PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN,
          PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN,
          PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN,
          PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN,
        ],
        animElapsedMs: i * 140,
        lastAnimFrame: 0,
        sprite,
        badgeText,
      });
    }
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public getActiveCount(): number {
    let count = 0;
    for (const slot of this.slots) {
      if (slot.active) {
        count += 1;
      }
    }
    return count;
  }

  public syncFromAnimals(
    animals: readonly AnimalRuntimeState[],
    totalGameMinutes: number
  ): void {
    const wantedIds = new Set<string>();
    for (const animal of animals) {
      wantedIds.add(animal.id);
    }

    // Deactivate removed animals
    for (const slot of this.slots) {
      if (slot.active && (!slot.animalId || !wantedIds.has(slot.animalId))) {
        slot.active = false;
        slot.animalId = null;
        slot.sprite.setVisible(false);
        slot.badgeText.setVisible(false);
      }
    }

    // Update existing or claim free slot
    for (const animal of animals) {
      let slot = this.slots.find((s) => s.active && s.animalId === animal.id);
      const def = getAnimalById(animal.typeId);
      if (!def) {
        continue;
      }

      if (!slot) {
        slot = this.slots.find((s) => !s.active);
        if (!slot) {
          break;
        }
        slot.active = true;
        slot.animalId = animal.id;
        slot.typeId = animal.typeId;
        slot.x = animal.x;
        slot.y = animal.y;
        slot.vx = 0;
        slot.vy = 0;
        slot.facing = 1;
        slot.wanderDir = 0;
        slot.wanderTimerSec = 1.2 + Math.random() * 1.8;
        slot.moveSpeed = def.moveSpeed;

        const texKey = this.scene.textures.exists(def.spriteKey)
          ? def.spriteKey
          : PROCEDURAL_TEXTURE_KEYS.ANIMAL_CHICKEN;
        slot.baseTextureKey = texKey;
        slot.frames4 = assetRegistry.ensureAnimalFrames4(this.scene, texKey);
        slot.animElapsedMs = Math.floor(slot.bobPhase * 150);
        slot.lastAnimFrame = 0;
        slot.sprite.setTexture(slot.frames4[0]);
        slot.sprite.setScale(1.0);
        slot.sprite.setVisible(true);
      }

      slot.productReady = animal.productReady;
      slot.fed = isAnimalFed(animal, totalGameMinutes);
      this.refreshSlotBadge(slot);
      slot.sprite.setPosition(Math.round(slot.x), Math.round(slot.y));
      slot.badgeText.setPosition(
        Math.round(slot.x),
        Math.round(slot.y - (isLargeAnimal(slot.typeId) ? 25 : 21))
      );
    }
  }

  private refreshSlotBadge(slot: PooledAnimalSlot): void {
    if (!slot.active) {
      slot.badgeText.setVisible(false);
      return;
    }

    if (slot.productReady) {
      const def = getAnimalById(slot.typeId);
      const label = def ? `${def.productName} Hazır` : 'Ürün Hazır';
      slot.badgeText.setText(label);
      slot.badgeText.setColor('#fde047');
      slot.badgeText.setVisible(true);
    } else if (!slot.fed) {
      slot.badgeText.setText('Aç');
      slot.badgeText.setColor('#fdba74');
      slot.badgeText.setVisible(true);
    } else {
      slot.badgeText.setVisible(false);
    }
  }

  public update(dtSec: number, world: WorldData): void {
    const safeDt = Math.max(0, Math.min(0.05, dtSec));
    if (safeDt <= 0) {
      return;
    }

    for (const slot of this.slots) {
      if (!slot.active) {
        continue;
      }

      slot.wanderTimerSec -= safeDt;
      if (slot.wanderTimerSec <= 0) {
        if (slot.wanderDir !== 0) {
          slot.wanderDir = 0;
          slot.wanderTimerSec = 1.8 + Math.random() * 2.6;
        } else {
          slot.wanderDir = Math.random() < 0.5 ? -1 : 1;
          slot.facing = slot.wanderDir;
          slot.wanderTimerSec = 1.0 + Math.random() * 1.8;
        }
      }

      // Check ahead tile for wall, water/lava hazard, or steep cliff
      if (slot.wanderDir !== 0) {
        const aheadX = Math.floor((slot.x + slot.wanderDir * 10) / TILE_SIZE);
        const bodyY = Math.floor((slot.y - 6) / TILE_SIZE);
        const belowY = Math.floor((slot.y + 2) / TILE_SIZE);
        const deepBelowY = belowY + 1;

        const blockedAhead =
          !world.inBounds(aheadX, bodyY) ||
          isBlockSolid(world.getFg(aheadX, bodyY)) ||
          world.getFg(aheadX, bodyY) === BLOCK_ID.WATER ||
          world.getFg(aheadX, bodyY) === BLOCK_ID.LAVA;

        const hazardBelow =
          !world.inBounds(aheadX, belowY) ||
          world.getFg(aheadX, belowY) === BLOCK_ID.WATER ||
          world.getFg(aheadX, belowY) === BLOCK_ID.LAVA ||
          (!isBlockSolid(world.getFg(aheadX, belowY)) &&
            (!world.inBounds(aheadX, deepBelowY) || !isBlockSolid(world.getFg(aheadX, deepBelowY))));

        if (blockedAhead || hazardBelow) {
          slot.wanderDir = (slot.wanderDir * -1) as -1 | 1;
          slot.facing = slot.wanderDir;
          slot.wanderTimerSec = 0.9 + Math.random() * 1.1;
        }
      }

      slot.vx = slot.wanderDir * slot.moveSpeed;
      const nextX = Math.max(
        TILE_SIZE,
        Math.min((world.width - 1) * TILE_SIZE, slot.x + slot.vx * safeDt)
      );
      const checkCol = Math.floor((nextX + (slot.vx >= 0 ? 6 : -6)) / TILE_SIZE);
      const checkRow = Math.floor((slot.y - 6) / TILE_SIZE);
      if (world.inBounds(checkCol, checkRow) && !isBlockSolid(world.getFg(checkCol, checkRow))) {
        slot.x = nextX;
      } else {
        slot.wanderDir = 0;
      }

      // Gravity & ground snap
      slot.vy = Math.min(ANIMAL_MAX_FALL, slot.vy + ANIMAL_GRAVITY * safeDt);
      const nextY = slot.y + slot.vy * safeDt;
      const footCol = Math.floor(slot.x / TILE_SIZE);
      const footRow = Math.floor(nextY / TILE_SIZE);

      if (world.inBounds(footCol, footRow) && isBlockSolid(world.getFg(footCol, footRow))) {
        slot.y = footRow * TILE_SIZE;
        slot.vy = 0;
      } else {
        slot.y = Math.min((world.height - 2) * TILE_SIZE, nextY);
      }

      // Visual update + 4-frame sculpted pixel animation (animals painted facing left -> flipX when facing right)
      slot.animElapsedMs += safeDt * 1000;
      const isMoving = slot.wanderDir !== 0 && Math.abs(slot.vx) > 2;
      const nextFrame = resolveCreatureAnimFrame4({
        elapsedMs: slot.animElapsedMs,
        isMoving,
        behavior: 'animal',
      });
      if (nextFrame !== slot.lastAnimFrame) {
        slot.lastAnimFrame = nextFrame;
        slot.sprite.setTexture(slot.frames4[nextFrame]);
      }
      slot.sprite.setFlipX(slot.facing > 0);
      let bobY = 0;
      if (slot.wanderDir !== 0 && slot.vy === 0) {
        slot.bobPhase += safeDt * 10;
        bobY = -Math.abs(Math.sin(slot.bobPhase)) * 1.5;
      }
      slot.sprite.setPosition(Math.round(slot.x), Math.round(slot.y + bobY));

      if (slot.badgeText.visible) {
        const readyBob = slot.productReady ? Math.sin(slot.bobPhase * 0.5 + performance.now() * 0.005) * 1.5 : 0;
        slot.badgeText.setPosition(
          Math.round(slot.x),
          Math.round(slot.y - (isLargeAnimal(slot.typeId) ? 25 : 21) + readyBob)
        );
      }
    }
  }

  public findAnimalAtWorldPoint(
    worldX: number,
    worldY: number,
    hitRadiusPx: number = 22
  ): string | null {
    let bestId: string | null = null;
    let bestDistSq = hitRadiusPx * hitRadiusPx;

    for (const slot of this.slots) {
      if (!slot.active || !slot.animalId) {
        continue;
      }
      const centerX = slot.x;
      const centerY = slot.y - (isLargeAnimal(slot.typeId) ? 10 : 8);
      const dx = worldX - centerX;
      const dy = worldY - centerY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestId = slot.animalId;
      }
    }

    return bestId;
  }

  public getLivePositions(): Map<string, { readonly x: number; readonly y: number }> {
    const map = new Map<string, { readonly x: number; readonly y: number }>();
    for (const slot of this.slots) {
      if (slot.active && slot.animalId) {
        map.set(slot.animalId, { x: slot.x, y: slot.y });
      }
    }
    return map;
  }

  public clearAll(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.animalId = null;
      slot.vx = 0;
      slot.vy = 0;
      slot.wanderDir = 0;
      slot.sprite.setVisible(false);
      slot.badgeText.setVisible(false);
    }
  }

  public destroy(): void {
    for (const slot of this.slots) {
      slot.sprite.destroy();
      slot.badgeText.destroy();
    }
    this.slots.length = 0;
  }
}
