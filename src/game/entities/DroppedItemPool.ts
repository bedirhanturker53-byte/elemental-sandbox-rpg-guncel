import type Phaser from 'phaser';
import { ASSET_KEYS, assetRegistry } from '../../assets/AssetRegistry';
import { getItemById } from '../../data/ItemRegistry';
import type { MaterialPurity, Rarity } from '../../data/types';
import type { InventorySystem } from '../../systems/InventorySystem';
import type { PlayerAabb } from '../../systems/worldInteractionLogic';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { WorldData } from '../../world/WorldData';
import {
  allocateDroppedItemSlot,
  createDroppedItemPoolArray,
  DROPPED_ITEM_POOL_CAPACITY,
  stepDroppedItem,
  type DroppedItemState,
} from './droppedItemLogic';
import { itemIconOverrideLoader } from '../art/ItemIconOverrideLoader';
import {
  computeAspectFitWorldScale,
  DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX,
} from '../art/ItemIconOverrideManifest';

const DROPPED_ITEM_SPRITE_SCALE = 0.68;
const BOB_AMPLITUDE_PX = 1.6;

/**
 * Fixed-capacity (128-slot) pooled Phaser renderer for physical dropped resources.
 * Pre-allocates sprites once at startup — zero runtime sprite creation/destruction.
 */
export class DroppedItemPool {
  private readonly scene: Phaser.Scene;
  private readonly capacity: number;
  private readonly states: DroppedItemState[];
  private readonly sprites: Phaser.GameObjects.Sprite[] = [];
  private seqCounter = 0;
  private activeCount = 0;
  private destroyed = false;

  public constructor(scene: Phaser.Scene, capacity: number = DROPPED_ITEM_POOL_CAPACITY) {
    this.scene = scene;
    this.capacity = capacity;
    this.states = createDroppedItemPoolArray(capacity);

    const placeholderKey = assetRegistry.ensureTexture(scene, ASSET_KEYS.TILE_DIRT);
    for (let i = 0; i < capacity; i += 1) {
      const sprite = scene.add.sprite(0, 0, placeholderKey);
      sprite.setOrigin(0.5, 0.5);
      sprite.setScale(DROPPED_ITEM_SPRITE_SCALE);
      sprite.setDepth(18);
      sprite.setVisible(false);
      sprite.setActive(false);
      this.sprites.push(sprite);
    }
  }

  public spawnAtTile(
    tileX: number,
    tileY: number,
    itemId: string,
    count: number = 1,
    rarity?: Rarity,
    purity?: MaterialPurity
  ): boolean {
    if (this.destroyed || count <= 0) {
      return false;
    }

    const itemDef = getItemById(itemId);
    if (!itemDef) {
      return false;
    }

    this.seqCounter += 1;
    // Deterministic slight horizontal pop spread so multiple drops fan out cleanly
    const spreadSign = this.seqCounter % 2 === 0 ? 1 : -1;
    const spreadMag = 24 + ((this.seqCounter * 17) % 26);
    const vx = spreadSign * spreadMag;
    const vy = -(105 + ((this.seqCounter * 13) % 30));

    const worldX = (tileX + 0.5) * TILE_SIZE;
    const worldY = (tileY + 0.5) * TILE_SIZE;
    const resolvedRarity: Rarity = rarity ?? itemDef.baseRarity;
    const normalizedPurity =
      purity === 'pure' || purity === 'flawless' ? purity : undefined;

    const slotIndex = allocateDroppedItemSlot(
      this.states,
      {
        itemId,
        count,
        rarity: resolvedRarity,
        upgradeLevel: 0,
        purity: normalizedPurity,
        x: worldX,
        y: worldY,
        vx,
        vy,
        seqId: this.seqCounter,
      },
      itemDef.stackLimit
    );

    const sprite = this.sprites[slotIndex];
    this.applySpriteTextureAndScale(sprite, itemDef.iconKey);
    if (normalizedPurity === 'flawless') {
      sprite.setTint(0xfff0a8);
    } else if (normalizedPurity === 'pure') {
      sprite.setTint(0xc8f6ff);
    } else {
      sprite.clearTint();
    }
    sprite.setPosition(Math.round(worldX), Math.round(worldY));
    sprite.setVisible(true);
    sprite.setActive(true);
    this.recountActive();
    return true;
  }

  /**
   * Advances all active dropped items inside GameScene.update().
   * Returns true if any item was collected into the player's inventory.
   */
  public update(
    dtSec: number,
    world: WorldData | null,
    playerBody: PlayerAabb | null,
    inventory: InventorySystem | null,
    magnetRadiusMultiplier: number = 1
  ): boolean {
    if (this.destroyed || !world || !playerBody || !inventory) {
      return false;
    }

    let collectedAny = false;
    let liveCount = 0;

    for (let i = 0; i < this.capacity; i += 1) {
      const state = this.states[i];
      if (!state.active) {
        continue;
      }

      const canAccept = inventory.canAcceptItem(
        state.itemId,
        1,
        state.rarity,
        state.upgradeLevel,
        undefined,
        undefined,
        state.purity
      );
      const step = stepDroppedItem(
        state,
        playerBody,
        world,
        dtSec,
        TILE_SIZE,
        canAccept,
        magnetRadiusMultiplier
      );

      if (step.shouldCollect) {
        const result = inventory.addItem(
          state.itemId,
          state.count,
          state.rarity,
          state.upgradeLevel,
          true,
          undefined,
          undefined,
          state.purity
        );

        if (result.added > 0) {
          collectedAny = true;
        }

        if (result.leftover <= 0) {
          state.active = false;
          state.purity = undefined;
          const sprite = this.sprites[i];
          sprite.clearTint();
          sprite.setVisible(false);
          sprite.setActive(false);
          continue;
        }

        // Inventory full: leave uncollected remainder safely on the ground
        state.count = result.leftover;
      }

      const sprite = this.sprites[i];
      const bobOffset = state.grounded ? Math.sin(state.bobPhase) * BOB_AMPLITUDE_PX : 0;
      sprite.setPosition(Math.round(state.x), Math.round(state.y + bobOffset));
      liveCount += 1;
    }

    this.activeCount = liveCount;
    return collectedAny;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public getCapacity(): number {
    return this.capacity;
  }

  public refreshActiveTextures(): void {
    if (this.destroyed) {
      return;
    }
    for (let i = 0; i < this.capacity; i += 1) {
      const state = this.states[i];
      if (!state.active) {
        continue;
      }
      const itemDef = getItemById(state.itemId);
      const sprite = this.sprites[i];
      if (itemDef && sprite) {
        this.applySpriteTextureAndScale(sprite, itemDef.iconKey);
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < this.capacity; i += 1) {
      this.states[i].active = false;
      const sprite = this.sprites[i];
      if (sprite) {
        sprite.setVisible(false);
        sprite.setActive(false);
      }
    }
    this.activeCount = 0;
  }

  private applySpriteTextureAndScale(sprite: Phaser.GameObjects.Sprite, iconKey: string): void {
    const overrideTex = itemIconOverrideLoader.resolvePhaserOverrideTexture(this.scene, iconKey);
    if (overrideTex) {
      sprite.setTexture(overrideTex.textureKey);
      sprite.setScale(
        computeAspectFitWorldScale(
          overrideTex.width,
          overrideTex.height,
          DROPPED_ITEM_OVERRIDE_MAX_WORLD_PX
        )
      );
      return;
    }
    const texKey = assetRegistry.ensureIconTexture(this.scene, iconKey);
    sprite.setTexture(texKey);
    sprite.setScale(DROPPED_ITEM_SPRITE_SCALE);
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    for (const sprite of this.sprites) {
      sprite.destroy();
    }
    this.sprites.length = 0;
    this.activeCount = 0;
  }

  private recountActive(): void {
    let count = 0;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.states[i].active) {
        count += 1;
      }
    }
    this.activeCount = count;
  }
}
