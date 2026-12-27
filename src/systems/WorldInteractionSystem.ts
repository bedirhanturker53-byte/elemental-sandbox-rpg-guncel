import type Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { eventBus } from '../core/EventBus';
import { BLOCK_ID, getBlockById, WALL_ID } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import type { BlockLayer, NpcId } from '../data/types';
import type { ChunkPool } from '../world/ChunkPool';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import { recomputeRegion } from '../world/LightingEngine';
import type { WorldData } from '../world/WorldData';
import type { ChestSystem } from './ChestSystem';
import type { InventorySystem } from './InventorySystem';
import { getSlotScaledEquipmentStats } from './itemQualityLogic';
import {
  resolveAimRayTile,
  resolveAimStickDirection,
  selectSmartMineTile,
  selectSmartPlaceTile,
} from './SmartCursor';
import { selectSmartCursorTile } from './smartCursorLogic';
import { resolveTouchCanvasAction } from './touchInputLogic';
import { isDisplayStandBlockId, isTurretBlockId } from './baseDefenseLogic';
import {
  canPlaceMultiTileBlock,
  findMultiTileAnchorAt,
  findUnsupportedBlocksOnWallBreak,
  findUnsupportedMultiTileStations,
  getBlockFootprint,
  getSupportNoticeForReason,
  type MultiTilePlacementFailureReason,
} from './stationFootprintLogic';
import { canPlantSapling, getEffectiveMiningSpeedMultiplier, isSaplingBlock } from './treeLogic';
import { virtualInputBridge } from './VirtualInputBridge';
import {
  advanceMiningProgress,
  BARE_HAND_MINING_MULTIPLIER,
  canMineTile,
  canPlaceBlock,
  canPlaceTorchAt,
  createIdleMiningState,
  findUnsupportedTorchesNear,
  getAffectedChunkCoords,
  hasPlayerClearLineOfSight,
  INTERACTION_REACH_TILES,
  isTileInReach,
  isTorchLikeBlock,
  LOCAL_LIGHTING_RADIUS,
  TOOL_WARNING_COOLDOWN_SEC,
  validateToolForBlock,
  WALL_LOS_BLOCKED_INTERACT_NOTICE,
  WALL_LOS_BLOCKED_MINE_NOTICE,
  worldPixelToTile,
  type MiningProgressState,
  type PlayerAabb,
} from './worldInteractionLogic';

const PLACE_REPEAT_COOLDOWN_SEC = 0.16;

export interface WorldInteractionTelemetry {
  readonly lastLocalLightingMs: number;
  readonly modifiedBlocksCount: number;
}

/**
 * Phaser-side block mining & placement controller (Phase 3.1 + 3.2 Hotbar integration).
 * Runs exclusively inside GameScene.update() (single loop) and isolates all clicks over React UI.
 */
export class WorldInteractionSystem {
  private readonly scene: Phaser.Scene;
  private readonly canvas: HTMLCanvasElement;
  private readonly overlayGraphics: Phaser.GameObjects.Graphics;
  private readonly crackGraphics: Phaser.GameObjects.Graphics;

  private miningState: MiningProgressState = createIdleMiningState();
  private activeMiningFootprintW = 1;
  private activeMiningFootprintH = 1;
  private lastLocalLightingMs = 0;
  private modifiedBlocksCount = 0;

  private pointerClientX = 0;
  private pointerClientY = 0;
  private hasPointerPosition = false;
  private isPointerOverCanvas = false;
  private leftHeld = false;
  private leftJustPressed = false;
  private rightHeld = false;
  private rightJustPressed = false;
  private activeTouchPointerId: number | null = null;
  private touchCanvasHeld = false;
  private touchCanvasJustPressed = false;
  private shiftHeld = false;
  private placeCooldownSec = 0;
  private chestWarningCooldownSec = 0;
  private toolWarningCooldownSec = 0;
  private lastPlacedTileKey = '';
  private lastWireToolTileKey = '';
  private destroyed = false;

  private readonly handleContextMenu: (event: MouseEvent) => void;
  private readonly handlePointerDown: (event: PointerEvent) => void;
  private readonly handlePointerMove: (event: PointerEvent) => void;
  private readonly handlePointerUp: (event: PointerEvent) => void;
  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleWindowBlur: () => void;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.canvas = scene.game.canvas;

    this.overlayGraphics = scene.add.graphics();
    this.overlayGraphics.setDepth(30);

    this.crackGraphics = scene.add.graphics();
    this.crackGraphics.setDepth(31);

    this.handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    this.handlePointerDown = (event: PointerEvent) => {
      if (event.target !== this.canvas || virtualInputBridge.isTouchUiPointer(event.pointerId)) {
        return;
      }
      this.hasPointerPosition = true;
      this.isPointerOverCanvas = true;
      this.pointerClientX = event.clientX;
      this.pointerClientY = event.clientY;
      this.shiftHeld = event.shiftKey;

      if (event.pointerType === 'touch') {
        this.activeTouchPointerId = event.pointerId;
        this.touchCanvasHeld = true;
        this.touchCanvasJustPressed = true;
        const worldPt = this.pointerToWorldPoint();
        if (worldPt) {
          const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          virtualInputBridge.setWorldAim(worldPt.x, worldPt.y, nowMs);
        }
        return;
      }

      if (event.button === 0) {
        this.leftHeld = true;
        this.leftJustPressed = true;
      } else if (event.button === 2) {
        event.preventDefault();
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
        this.hasPointerPosition = true;
        this.isPointerOverCanvas = true;
        this.pointerClientX = event.clientX;
        this.pointerClientY = event.clientY;
        const worldPt = this.pointerToWorldPoint();
        if (worldPt) {
          const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          virtualInputBridge.setWorldAim(worldPt.x, worldPt.y, nowMs);
        }
        return;
      }

      this.hasPointerPosition = true;
      this.pointerClientX = event.clientX;
      this.pointerClientY = event.clientY;
      this.shiftHeld = event.shiftKey;
      this.isPointerOverCanvas = event.target === this.canvas;

      if (!this.isPointerOverCanvas) {
        this.leftHeld = false;
        this.leftJustPressed = false;
        this.rightHeld = false;
        this.rightJustPressed = false;
      }
    };

    this.handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        if (event.pointerId === this.activeTouchPointerId) {
          this.touchCanvasHeld = false;
          this.activeTouchPointerId = null;
          this.lastPlacedTileKey = '';
          this.lastWireToolTileKey = '';
        }
        return;
      }
      if (event.button === 0) {
        this.leftHeld = false;
        this.lastWireToolTileKey = '';
      } else if (event.button === 2) {
        this.rightHeld = false;
        this.lastPlacedTileKey = '';
        this.lastWireToolTileKey = '';
      }
    };

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        this.shiftHeld = true;
      }
    };

    this.handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        this.shiftHeld = false;
      }
    };

    this.handleWindowBlur = () => {
      this.clearInput();
    };

    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  public getTelemetry(): WorldInteractionTelemetry {
    return {
      lastLocalLightingMs: this.lastLocalLightingMs,
      modifiedBlocksCount: this.modifiedBlocksCount,
    };
  }

  public isActivelyMining(): boolean {
    return this.miningState.active;
  }

  public clearInput(): void {
    this.leftHeld = false;
    this.leftJustPressed = false;
    this.rightHeld = false;
    this.rightJustPressed = false;
    this.activeTouchPointerId = null;
    this.touchCanvasHeld = false;
    this.touchCanvasJustPressed = false;
    this.shiftHeld = false;
    this.lastPlacedTileKey = '';
    this.miningState = createIdleMiningState();
    this.overlayGraphics.clear();
    this.crackGraphics.clear();
  }

  public resetForNewWorld(): void {
    this.lastLocalLightingMs = 0;
    this.modifiedBlocksCount = 0;
    this.clearInput();
  }

  /**
   * Updates tile selection, mining progression, and Hotbar-driven placement.
   * Returns true if inventory changed (item consumed on placement).
   */
  public update(
    dtSec: number,
    isPlaying: boolean,
    world: WorldData | null,
    chunkPool: ChunkPool | null,
    playerBody: (PlayerAabb & { readonly facing?: 'left' | 'right' }) | null,
    inventory: InventorySystem | null,
    chestSystem: ChestSystem | null = null,
    npcHitTest: ((worldX: number, worldY: number) => NpcId | null) | null = null,
    lifeOptions?: {
      readonly extraMiningSpeedMultiplier?: number;
      readonly hasMatureCropAt?: (tx: number, ty: number) => boolean;
      readonly animalHitTest?: (worldX: number, worldY: number) => string | null;
      readonly isFishingActive?: boolean;
      readonly canBreakShopStallAt?: (tx: number, ty: number) => boolean;
      readonly smartCursorEnabled?: boolean;
      readonly onPickaxeDeflect?: (
        tx: number,
        ty: number,
        requiredPower?: number,
        currentPower?: number,
        showFloatingText?: boolean
      ) => void;
      readonly activePlayableBounds?: {
        readonly minTileX: number;
        readonly maxTileX: number;
        readonly isLocked: boolean;
      };
      readonly onBarrierBlocked?: (tx: number, ty: number) => void;
      readonly canMineDungeonTileAt?: (
        tx: number,
        ty: number
      ) => { readonly allowed: boolean; readonly reason?: string };
    }
  ): boolean {
    if (this.destroyed) {
      return false;
    }

    if (this.placeCooldownSec > 0) {
      this.placeCooldownSec = Math.max(0, this.placeCooldownSec - dtSec);
    }
    if (this.chestWarningCooldownSec > 0) {
      this.chestWarningCooldownSec = Math.max(0, this.chestWarningCooldownSec - dtSec);
    }
    if (this.toolWarningCooldownSec > 0) {
      this.toolWarningCooldownSec = Math.max(0, this.toolWarningCooldownSec - dtSec);
    }

    const virtualPrimaryActive =
      virtualInputBridge.primaryHeld || virtualInputBridge.primaryJustPressed;
    const virtualSecondaryActive =
      virtualInputBridge.secondaryHeld || virtualInputBridge.secondaryJustPressed;
    const hasVirtualAction = virtualPrimaryActive || virtualSecondaryActive;
    const hasActiveCanvasPointer =
      this.hasPointerPosition &&
      this.isPointerOverCanvas &&
      (virtualInputBridge.activeInputMode === 'desktop' || this.activeTouchPointerId !== null);

    if (
      !isPlaying ||
      !world ||
      !chunkPool ||
      !playerBody ||
      (!hasActiveCanvasPointer && !hasVirtualAction)
    ) {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    const selectedSlot = inventory?.getSelectedSlot() ?? null;
    const selectedItemDef = selectedSlot ? getItemById(selectedSlot.itemId) : undefined;
    const touchCanvasRoute = resolveTouchCanvasAction(
      virtualInputBridge.touchActionMode,
      selectedItemDef
    );

    const primaryHeld =
      this.leftHeld ||
      virtualInputBridge.primaryHeld ||
      (touchCanvasRoute === 'primary' && this.touchCanvasHeld);
    const primaryJustPressed =
      this.leftJustPressed ||
      virtualInputBridge.primaryJustPressed ||
      (touchCanvasRoute === 'primary' && this.touchCanvasJustPressed);
    const secondaryHeld =
      this.rightHeld ||
      virtualInputBridge.secondaryHeld ||
      (touchCanvasRoute === 'secondary' && this.touchCanvasHeld);
    const secondaryJustPressed =
      this.rightJustPressed ||
      virtualInputBridge.secondaryJustPressed ||
      (touchCanvasRoute === 'secondary' && this.touchCanvasJustPressed);

    const worldPoint = hasActiveCanvasPointer
      ? this.pointerToWorldPoint()
      : this.resolveVirtualTargetWorldPoint(world, playerBody, virtualPrimaryActive);
    const tileCoord = worldPoint ? worldPixelToTile(worldPoint.x, worldPoint.y, TILE_SIZE) : null;
    if (!worldPoint || !tileCoord || !world.inBounds(tileCoord.x, tileCoord.y)) {
      this.miningState = createIdleMiningState();
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    const activeBounds = lifeOptions?.activePlayableBounds;
    if (
      activeBounds &&
      (tileCoord.x < activeBounds.minTileX || tileCoord.x >= activeBounds.maxTileX)
    ) {
      if ((primaryHeld || secondaryJustPressed) && activeBounds.isLocked) {
        lifeOptions?.onBarrierBlocked?.(tileCoord.x, tileCoord.y);
      }
      this.miningState = createIdleMiningState();
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    let tx = tileCoord.x;
    let ty = tileCoord.y;
    let inReach = isTileInReach(playerBody, tx, ty, INTERACTION_REACH_TILES, TILE_SIZE);
    const mineLayer: BlockLayer = this.shiftHeld ? 'bg' : 'fg';
    let isSmartCursorActive = false;

    const placeLayer: BlockLayer | null =
      selectedItemDef?.placeableBlockId !== undefined
        ? 'fg'
        : selectedItemDef?.placeableWallId !== undefined
          ? 'bg'
          : null;
    const placeBlockId: number | null =
      placeLayer === 'fg'
        ? (selectedItemDef?.placeableBlockId ?? null)
        : placeLayer === 'bg'
          ? (selectedItemDef?.placeableWallId ?? null)
          : null;
    const placeBlockDef =
      placeLayer === 'fg' && placeBlockId !== null ? getBlockById(placeBlockId) : undefined;
    const placeFootprint = getBlockFootprint(placeBlockDef);
    const isMultiTilePlace =
      placeLayer === 'fg' && (placeFootprint.width > 1 || placeFootprint.height > 1);

    const aimStickPrimaryActive =
      !hasActiveCanvasPointer && virtualInputBridge.isAimStickActive('primary');
    const aimStickSecondaryActive =
      !hasActiveCanvasPointer && virtualInputBridge.isAimStickActive('secondary');
    const isWeaponEquipped = selectedItemDef?.weaponType !== undefined;

    // v4.7.2: Weapon aiming on the primary Aim Stick is owned exclusively by PlayerCombat.ts
    if (aimStickPrimaryActive && isWeaponEquipped) {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
        this.activeMiningFootprintW = 1;
        this.activeMiningFootprintH = 1;
      }
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    let aimStickVisual: {
      readonly kind: 'mine_valid' | 'place_valid' | 'invalid';
      readonly originX: number;
      readonly originY: number;
      readonly targetCenterX: number;
      readonly targetCenterY: number;
    } | null = null;

    if (aimStickPrimaryActive || aimStickSecondaryActive) {
      const aimDir = resolveAimStickDirection(
        {
          aimX: virtualInputBridge.aimStickDirX,
          aimY: virtualInputBridge.aimStickDirY,
          angleRad: virtualInputBridge.aimStickAngleRad,
          magnitude: virtualInputBridge.aimStickMagnitude,
          inDeadzone: virtualInputBridge.aimStickInDeadzone,
        },
        playerBody.facing ?? 'right'
      );
      const originX = playerBody.x + playerBody.width / 2;
      const originY = playerBody.y + playerBody.height * 0.45;
      const smartEnabled = Boolean(lifeOptions?.smartCursorEnabled);

      if (aimStickPrimaryActive) {
        const canMineHere = (cx: number, cy: number): boolean => {
          if (activeBounds && (cx < activeBounds.minTileX || cx >= activeBounds.maxTileX)) {
            return false;
          }
          return (
            canMineTile(world, cx, cy, mineLayer) &&
            (mineLayer === 'bg' ||
              hasPlayerClearLineOfSight(world, playerBody, cx, cy, TILE_SIZE))
          );
        };

        const smartMine =
          smartEnabled && mineLayer === 'fg'
            ? selectSmartMineTile({
                world,
                playerBody,
                aimDirX: aimDir.dirX,
                aimDirY: aimDir.dirY,
                toolItem: selectedItemDef,
                reachTiles: INTERACTION_REACH_TILES,
                tileSize: TILE_SIZE,
                canMineTileCheck: canMineHere,
              })
            : null;

        if (smartMine) {
          tx = smartMine.tx;
          ty = smartMine.ty;
          inReach = true;
          isSmartCursorActive = true;
        } else {
          const rayTile = resolveAimRayTile(
            world,
            playerBody,
            aimDir.dirX,
            aimDir.dirY,
            INTERACTION_REACH_TILES,
            TILE_SIZE
          );
          tx = rayTile.tx;
          ty = rayTile.ty;
          inReach = isTileInReach(playerBody, tx, ty, INTERACTION_REACH_TILES, TILE_SIZE);
        }

        const mineAnchor =
          mineLayer === 'fg' ? findMultiTileAnchorAt(world, tx, ty, getBlockById) : null;
        const evalX = mineAnchor ? mineAnchor.anchorX : tx;
        const evalY = mineAnchor ? mineAnchor.anchorY : ty;
        const targetBlockId =
          mineLayer === 'fg' ? world.getFg(evalX, evalY) : world.getBg(evalX, evalY);
        const dungeonCheck = lifeOptions?.canMineDungeonTileAt?.(evalX, evalY);
        const canBreakNow =
          inReach &&
          canMineHere(evalX, evalY) &&
          (dungeonCheck === undefined || dungeonCheck.allowed) &&
          validateToolForBlock(targetBlockId, mineLayer, selectedItemDef, selectedSlot).allowed;

        aimStickVisual = {
          kind: canBreakNow ? 'mine_valid' : 'invalid',
          originX,
          originY,
          targetCenterX: (tx + 0.5) * TILE_SIZE,
          targetCenterY: (ty + 0.5) * TILE_SIZE,
        };
      } else if (aimStickSecondaryActive && placeLayer !== null && placeBlockId !== null) {
        const isCellPlaceableNow = (cx: number, cy: number): boolean => {
          if (activeBounds && (cx < activeBounds.minTileX || cx >= activeBounds.maxTileX)) {
            return false;
          }
          if (isMultiTilePlace) {
            return canPlaceMultiTileBlock(
              world,
              cx,
              cy,
              placeFootprint.width,
              placeFootprint.height,
              getBlockById,
              placeBlockDef?.placementSupport ?? 'floor'
            ).ok;
          }
          if (placeLayer === 'fg') {
            if (findMultiTileAnchorAt(world, cx, cy, getBlockById) !== null) {
              return false;
            }
            if (isSaplingBlock(placeBlockId) && !canPlantSapling(world, cx, cy, placeBlockId)) {
              return false;
            }
            if (isTorchLikeBlock(placeBlockId) && !canPlaceTorchAt(world, cx, cy, getBlockById)) {
              return false;
            }
            if (
              placeBlockDef?.placementSupport !== undefined &&
              !canPlaceMultiTileBlock(
                world,
                cx,
                cy,
                1,
                1,
                getBlockById,
                placeBlockDef.placementSupport
              ).ok
            ) {
              return false;
            }
          }
          return canPlaceBlock(world, playerBody, cx, cy, placeBlockId, placeLayer, TILE_SIZE);
        };

        const smartPlace = smartEnabled
          ? selectSmartPlaceTile({
              world,
              playerBody,
              aimDirX: aimDir.dirX,
              aimDirY: aimDir.dirY,
              placeBlockId,
              placeLayer,
              reachTiles: INTERACTION_REACH_TILES,
              tileSize: TILE_SIZE,
              isTilePlaceableCheck: isCellPlaceableNow,
            })
          : null;

        if (smartPlace) {
          tx = smartPlace.tx;
          ty = smartPlace.ty;
          inReach = true;
          isSmartCursorActive = true;
          aimStickVisual = {
            kind: 'place_valid',
            originX,
            originY,
            targetCenterX: (tx + 0.5) * TILE_SIZE,
            targetCenterY: (ty + 0.5) * TILE_SIZE,
          };
        } else {
          const rayTile = resolveAimRayTile(
            world,
            playerBody,
            aimDir.dirX,
            aimDir.dirY,
            INTERACTION_REACH_TILES,
            TILE_SIZE
          );
          tx = rayTile.tx;
          ty = rayTile.ty;
          inReach = isTileInReach(playerBody, tx, ty, INTERACTION_REACH_TILES, TILE_SIZE);
          const validPlace = inReach && isCellPlaceableNow(tx, ty);
          aimStickVisual = {
            kind: validPlace ? 'place_valid' : 'invalid',
            originX,
            originY,
            targetCenterX: (tx + 0.5) * TILE_SIZE,
            targetCenterY: (ty + 0.5) * TILE_SIZE,
          };
        }
      }
    } else if (
      // v2.5.1: Terraria Smart Cursor override for Pickaxe & Axe on foreground layer (desktop / tap)
      lifeOptions?.smartCursorEnabled &&
      mineLayer === 'fg' &&
      !secondaryHeld &&
      !secondaryJustPressed &&
      selectedItemDef &&
      (selectedItemDef.toolRole === 'pickaxe' ||
        selectedItemDef.toolRole === 'axe' ||
        (selectedItemDef.miningPower ?? 0) > 0 ||
        (selectedItemDef.axePower ?? 0) > 0)
    ) {
      const smartTarget = selectSmartCursorTile({
        world,
        playerBody,
        aimWorldX: worldPoint.x,
        aimWorldY: worldPoint.y,
        toolItem: selectedItemDef,
        reachTiles: INTERACTION_REACH_TILES,
        tileSize: TILE_SIZE,
      });
      if (
        smartTarget &&
        (!activeBounds ||
          (smartTarget.tx >= activeBounds.minTileX && smartTarget.tx < activeBounds.maxTileX))
      ) {
        tx = smartTarget.tx;
        ty = smartTarget.ty;
        inReach = true;
        isSmartCursorActive = true;
      }
    }

    // Phase 6.3: Right-click / Secondary touch on an active NPC within reach opens NPCModal
    if (secondaryJustPressed && inReach && npcHitTest) {
      const hitNpcId = npcHitTest(worldPoint.x, worldPoint.y);
      if (hitNpcId) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        eventBus.emit('npc:interactRequested', { npcId: hitNpcId });
        this.overlayGraphics.clear();
        this.crackGraphics.clear();
        return false;
      }
    }

    // Phase 7.2: Active fishing line reel-in on left or right click / touch anywhere on canvas
    if (lifeOptions?.isFishingActive && (primaryJustPressed || secondaryJustPressed)) {
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.leftHeld = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      this.touchCanvasHeld = false;
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      eventBus.emit('fishing:reelRequested', {});
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    // Phase 7.2: Right-click / Secondary touch on an active farm animal within reach
    if (secondaryJustPressed && inReach && lifeOptions?.animalHitTest) {
      const hitAnimalId = lifeOptions.animalHitTest(worldPoint.x, worldPoint.y);
      if (hitAnimalId) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        eventBus.emit('animal:interactRequested', { animalId: hitAnimalId });
        this.overlayGraphics.clear();
        this.crackGraphics.clear();
        return false;
      }
    }

    // v1.9.0: Copper Wrench & Wire Cutter operate on the separate wire layer (click or drag)
    // Checked BEFORE door/lever/timer/station right-click handlers so wires can be placed/cut directly on mechanisms!
    if (
      selectedItemDef?.toolRole === 'wire_wrench' ||
      selectedItemDef?.toolRole === 'wire_cutter'
    ) {
      const wireActionHeld = secondaryHeld || primaryHeld;
      const wireActionJustPressed = secondaryJustPressed || primaryJustPressed;
      const wireActionActive = wireActionHeld || wireActionJustPressed;
      if (!wireActionActive) {
        this.lastWireToolTileKey = '';
      } else if (inReach) {
        const tileKey = `${tx},${ty}`;
        if (wireActionJustPressed || tileKey !== this.lastWireToolTileKey) {
          this.lastWireToolTileKey = wireActionHeld ? tileKey : '';
          if (selectedItemDef.toolRole === 'wire_wrench') {
            eventBus.emit('wire:placeRequested', { x: tx, y: ty });
          } else {
            eventBus.emit('wire:cutRequested', { x: tx, y: ty });
          }
        }
      }
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.crackGraphics.clear();
      return false;
    }

    // Phase 6.3 + v1.9.0 + v3.6.3: Right-click / Secondary touch on interactive blocks within reach & line-of-sight
    const hasLineOfSight = hasPlayerClearLineOfSight(world, playerBody, tx, ty, TILE_SIZE, getBlockById);
    const guardInteractLineOfSight = (): boolean => {
      if (hasLineOfSight) {
        return true;
      }
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      if (this.chestWarningCooldownSec <= 0) {
        this.chestWarningCooldownSec = 1.2;
        eventBus.emit('hud:notice', {
          message: WALL_LOS_BLOCKED_INTERACT_NOTICE,
          tone: 'warning',
        });
      }
      this.drawSelectionOverlay(tx, ty, false, mineLayer);
      this.drawMiningCracks();
      return false;
    };

    if (secondaryJustPressed && inReach) {
      const doorBlockId = world.getFg(tx, ty);
      if (
        doorBlockId === BLOCK_ID.WALL_LEVER_OFF ||
        doorBlockId === BLOCK_ID.WALL_LEVER_ON
      ) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('lever:toggleRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.TIMER_SWITCH) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('timer:cycleRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (
        doorBlockId === BLOCK_ID.WOODEN_DOOR_CLOSED ||
        doorBlockId === BLOCK_ID.WOODEN_DOOR_OPEN
      ) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('door:toggleRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:templeDoorInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.DUNGEON_SEAL_GATE) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:sealGateInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.DUNGEON_MINIBOSS_ALTAR) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:miniBossAltarInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.LOCKED_BOSS_CHEST) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:bossChestInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.DUNGEON_CHEST) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:chestInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.PUZZLE_RUNE) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('dungeon:runeInteractRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.DISPLAY_PEDESTAL) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('pedestal:interactRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      // v3.0.2: Resolve right-clicks on ANY tile covered by a multi-tile interactive station (2x1 / 2x2 / 3x2)
      const specialStationHit = findMultiTileAnchorAt(world, tx, ty, getBlockById);
      const interactiveBlockId = specialStationHit ? specialStationHit.blockId : doorBlockId;
      const interactiveX = specialStationHit ? specialStationHit.anchorX : tx;
      const interactiveY = specialStationHit ? specialStationHit.anchorY : ty;

      if (interactiveBlockId === BLOCK_ID.ENCHANTING_TABLE) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('enchant:openRequested', { x: interactiveX, y: interactiveY });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (doorBlockId === BLOCK_ID.SHOP_STALL) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('playerShop:openRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (interactiveBlockId === BLOCK_ID.JEWELCRAFTING_TABLE) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('forge:openRequested', { x: interactiveX, y: interactiveY, tab: 'gems' });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (interactiveBlockId === BLOCK_ID.ANCIENT_FORGE) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('forge:openRequested', { x: interactiveX, y: interactiveY, tab: 'upgrade' });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (isTurretBlockId(doorBlockId)) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('turret:toggleRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (isDisplayStandBlockId(interactiveBlockId)) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('displayStand:interactRequested', {
          x: interactiveX,
          y: interactiveY,
          blockId: interactiveBlockId,
        });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (interactiveBlockId === BLOCK_ID.TINKERER_WORKBENCH) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('station:openRequested', {
          x: interactiveX,
          y: interactiveY,
          stationType: 'tinkerer_workbench',
        });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
    }

    if (selectedItemDef?.weaponType !== undefined) {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      this.leftJustPressed = false;
      this.rightJustPressed = false;
      this.touchCanvasJustPressed = false;
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    // v1.2.0: Grappling Hook launch on right-click / secondary or primary when holding hook
    if (selectedItemDef?.toolRole === 'grappling_hook') {
      if (secondaryJustPressed || primaryJustPressed) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.leftHeld = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        if (this.miningState.active) {
          this.miningState = createIdleMiningState();
        }
        eventBus.emit('grapple:launchRequested', {
          targetX: worldPoint.x,
          targetY: worldPoint.y,
        });
      }
      this.overlayGraphics.clear();
      this.crackGraphics.clear();
      return false;
    }

    // v1.4.0: Bucket scoop / pour on primary or secondary press within reach
    if (selectedItemDef?.toolRole === 'bucket') {
      if (inReach && (secondaryJustPressed || primaryJustPressed)) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.leftHeld = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        if (this.miningState.active) {
          this.miningState = createIdleMiningState();
        }
        eventBus.emit('bucket:useRequested', {
          x: tx,
          y: ty,
          itemId: selectedItemDef.id,
        });
      }
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.crackGraphics.clear();
      return false;
    }

    // Phase 7.2 + v3.9.0: Fishing Rod cast/reel on left- or right-click / touch
    if (selectedItemDef?.toolRole === 'fishing_rod') {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      if (secondaryJustPressed || primaryJustPressed) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.leftHeld = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        eventBus.emit('fishing:castRequested', {
          x: tx,
          y: ty,
          itemId: selectedItemDef.id,
          fishingPower: selectedItemDef.fishingPower ?? 20,
        });
        this.drawSelectionOverlay(tx, ty, true, mineLayer);
        this.drawMiningCracks();
        return false;
      }
      if (lifeOptions?.isFishingActive) {
        this.leftJustPressed = false;
        this.touchCanvasJustPressed = false;
        this.overlayGraphics.clear();
        this.crackGraphics.clear();
        return false;
      }
      this.drawSelectionOverlay(tx, ty, true, mineLayer);
      this.crackGraphics.clear();
      return false;
    }

    // v3.7.1: Dimensional Linked Chest Bag — Right-click a Wooden Chest within reach to bind,
    // or left/right-click anywhere else to open the bound chest remotely.
    if (selectedItemDef?.storageRole === 'linked_chest') {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
      }
      if (secondaryJustPressed && inReach && world.getFg(tx, ty) === BLOCK_ID.WOODEN_CHEST) {
        if (!guardInteractLineOfSight()) return false;
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.leftHeld = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        eventBus.emit('linkedChest:bindRequested', { x: tx, y: ty });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.crackGraphics.clear();
        return false;
      }
      if (primaryJustPressed || secondaryJustPressed) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.leftJustPressed = false;
        this.leftHeld = false;
        this.touchCanvasJustPressed = false;
        this.touchCanvasHeld = false;
        eventBus.emit('linkedChest:openRequested', {});
        this.overlayGraphics.clear();
        this.crackGraphics.clear();
        return false;
      }
      if (inReach && world.getFg(tx, ty) === BLOCK_ID.WOODEN_CHEST) {
        this.drawSelectionOverlay(tx, ty, true, mineLayer);
      } else {
        this.overlayGraphics.clear();
      }
      this.crackGraphics.clear();
      return false;
    }

    const extraMiningMult = Math.max(0.1, lifeOptions?.extraMiningSpeedMultiplier ?? 1);
    const baseWallMiningSpeed =
      selectedItemDef && selectedSlot
        ? getSlotScaledEquipmentStats(selectedSlot, selectedItemDef).miningSpeedMultiplier ||
          selectedItemDef.miningSpeedMultiplier ||
          BARE_HAND_MINING_MULTIPLIER
        : (selectedItemDef?.miningSpeedMultiplier ?? BARE_HAND_MINING_MULTIPLIER);
    const miningSpeedMultiplier = baseWallMiningSpeed * extraMiningMult;

    // 0. Right-click / Secondary touch on an existing Chest within reach & LOS
    if (
      secondaryJustPressed &&
      inReach &&
      world.getFg(tx, ty) === BLOCK_ID.WOODEN_CHEST
    ) {
      if (!guardInteractLineOfSight()) return false;
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('chest:openRequested', { x: tx, y: ty });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0b. Right-click / Secondary touch on a placed Boss Altar within reach
    if (
      secondaryJustPressed &&
      inReach &&
      world.getFg(tx, ty) === BLOCK_ID.ANCIENT_ALTAR
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('altar:interactRequested', {
        x: tx,
        y: ty,
        blockId: BLOCK_ID.ANCIENT_ALTAR,
      });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0b2. Right-click / Secondary touch on a placed Ancient Waystone within reach
    if (
      secondaryJustPressed &&
      inReach &&
      world.getFg(tx, ty) === BLOCK_ID.ANCIENT_WAYSTONE
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('waystone:interactRequested', { x: tx, y: ty });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0b3–0b4 handled above before weapon early-return so players holding weapons can unlock temple doors, boss chests, dungeon chests & runes.

    // 0c. Right-click / Secondary touch on ANY tile of a placed Crafting Station within reach
    if (secondaryJustPressed && inReach) {
      const stationHit = findMultiTileAnchorAt(world, tx, ty, getBlockById);
      const targetFgId = stationHit ? stationHit.blockId : world.getFg(tx, ty);
      const targetFgDef = targetFgId !== 0 ? getBlockById(targetFgId) : undefined;
      if (targetFgDef?.stationType) {
        this.rightJustPressed = false;
        this.rightHeld = false;
        this.touchCanvasJustPressed = false;
        eventBus.emit('station:openRequested', {
          x: stationHit ? stationHit.anchorX : tx,
          y: stationHit ? stationHit.anchorY : ty,
          stationType: targetFgDef.stationType,
        });
        this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
        this.drawMiningCracks();
        return false;
      }
    }

    // 0c1. Right-click / Secondary touch on a placed Wooden Bed within reach
    if (
      secondaryJustPressed &&
      inReach &&
      world.getFg(tx, ty) === BLOCK_ID.WOODEN_BED
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('bed:interactRequested', { x: tx, y: ty });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0c2. Right-click (or left-click / touch) on a mature crop within reach harvests it
    const isMatureTarget =
      inReach &&
      lifeOptions?.hasMatureCropAt !== undefined &&
      (lifeOptions.hasMatureCropAt(tx, ty) || lifeOptions.hasMatureCropAt(tx, ty - 1));
    if (isMatureTarget && (secondaryJustPressed || primaryHeld)) {
      const harvestY = lifeOptions.hasMatureCropAt(tx, ty) ? ty : ty - 1;
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.leftHeld = false;
      this.touchCanvasJustPressed = false;
      this.touchCanvasHeld = false;
      eventBus.emit('farming:harvestRequested', { x: tx, y: harvestY });
      this.drawSelectionOverlay(tx, harvestY, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0c2b. Right-click / Secondary touch with an Animal Summon item within reach
    if (
      secondaryJustPressed &&
      inReach &&
      selectedItemDef?.summonAnimalType !== undefined
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.leftJustPressed = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('animal:summonRequested', {
        x: tx,
        y: ty,
        itemId: selectedItemDef.id,
        typeId: selectedItemDef.summonAnimalType,
      });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0c3. Right-click / Secondary touch with a Farming Tool or Seed within reach
    if (
      secondaryJustPressed &&
      inReach &&
      selectedItemDef &&
      (selectedItemDef.toolRole === 'hoe' ||
        selectedItemDef.toolRole === 'watering_can' ||
        selectedItemDef.seedCropId !== undefined)
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.leftJustPressed = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('farming:toolInteractRequested', {
        x: tx,
        y: ty,
        itemId: selectedItemDef.id,
      });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 0d. Right-click / Secondary touch with a consumable potion/meal/seal/tome or quest seal
    if (
      secondaryJustPressed &&
      (selectedItemDef?.category === 'consumable' || selectedItemDef?.category === 'quest')
    ) {
      this.rightJustPressed = false;
      this.rightHeld = false;
      this.touchCanvasJustPressed = false;
      eventBus.emit('consumable:useRequested', {
        itemId: selectedItemDef.id,
      });
      this.drawSelectionOverlay(tx, ty, inReach, mineLayer);
      this.drawMiningCracks();
      return false;
    }

    // 1. Mining (primary held) with non-empty / locked Chest safety guard + v3.0.2 multi-tile anchor hit resolution
    const stationMineHit =
      mineLayer === 'fg' ? findMultiTileAnchorAt(world, tx, ty, getBlockById) : null;
    const mineX = stationMineHit ? stationMineHit.anchorX : tx;
    const mineY = stationMineHit ? stationMineHit.anchorY : ty;

    const hasMineLos =
      hasLineOfSight ||
      (mineX !== tx || mineY !== ty
        ? hasPlayerClearLineOfSight(world, playerBody, mineX, mineY, TILE_SIZE, getBlockById)
        : false);

    if (primaryHeld && inReach && canMineTile(world, mineX, mineY, mineLayer) && !hasMineLos) {
      if (this.miningState.active) {
        this.miningState = createIdleMiningState();
        this.activeMiningFootprintW = 1;
        this.activeMiningFootprintH = 1;
      }
      if (this.toolWarningCooldownSec <= 0) {
        this.toolWarningCooldownSec = TOOL_WARNING_COOLDOWN_SEC;
        eventBus.emit('hud:notice', {
          message: WALL_LOS_BLOCKED_MINE_NOTICE,
          tone: 'warning',
        });
      }
    } else if (primaryHeld && inReach && canMineTile(world, mineX, mineY, mineLayer)) {
      const targetId = mineLayer === 'fg' ? world.getFg(mineX, mineY) : world.getBg(mineX, mineY);
      const isProtectedWoodenChest =
        mineLayer === 'fg' &&
        targetId === BLOCK_ID.WOODEN_CHEST &&
        chestSystem !== null &&
        !chestSystem.canBreakChestAt(mineX, mineY);
      const isProtectedDungeonChest =
        mineLayer === 'fg' &&
        targetId === BLOCK_ID.DUNGEON_CHEST &&
        (chestSystem === null ||
          chestSystem.getChestAt(mineX, mineY) === null ||
          !chestSystem.canBreakChestAt(mineX, mineY));
      const isProtectedShopStall =
        mineLayer === 'fg' &&
        targetId === BLOCK_ID.SHOP_STALL &&
        lifeOptions?.canBreakShopStallAt !== undefined &&
        !lifeOptions.canBreakShopStallAt(mineX, mineY);
      const isProtectedNonEmptyChest =
        isProtectedWoodenChest || isProtectedDungeonChest || isProtectedShopStall;

      const dungeonMineCheck = lifeOptions?.canMineDungeonTileAt?.(mineX, mineY);
      if (dungeonMineCheck && !dungeonMineCheck.allowed) {
        if (this.miningState.active) {
          this.miningState = createIdleMiningState();
        }
        if (this.toolWarningCooldownSec <= 0) {
          this.toolWarningCooldownSec = TOOL_WARNING_COOLDOWN_SEC;
          soundEngine.playSfx('pickaxe_clink');
          eventBus.emit('hud:notice', {
            message: dungeonMineCheck.reason ?? '🔒 Zindan Mühürlü: Önce giriş koşulunu sağla!',
            tone: 'warning',
          });
        }
      } else if (isProtectedNonEmptyChest) {
        if (this.miningState.active) {
          this.miningState = createIdleMiningState();
        }
        if (this.chestWarningCooldownSec <= 0) {
          this.chestWarningCooldownSec = 1.4;
          eventBus.emit('hud:notice', {
            message: isProtectedShopStall
              ? 'Satış Tezgâhı dolu veya kasada bakır var! Önce rafları ve kasayı boşalt.'
              : isProtectedDungeonChest
                ? 'Zindan Sandığı kilitli veya dolu! Önce açıp eşyaları boşalt.'
                : 'Dolu sandık kırılamaz! Önce eşyaları boşalt.',
            tone: 'warning',
          });
        }
      } else {
        const toolCheck = validateToolForBlock(
          targetId,
          mineLayer,
          selectedItemDef,
          selectedSlot
        );
        if (!toolCheck.allowed) {
          if (this.miningState.active) {
            this.miningState = createIdleMiningState();
          }
          const canEmitWarning = this.toolWarningCooldownSec <= 0;
          if (toolCheck.reason === 'insufficient_pickaxe_power') {
            if (soundEngine.playSfx('pickaxe_clink')) {
              lifeOptions?.onPickaxeDeflect?.(
                mineX,
                mineY,
                toolCheck.requiredPower,
                toolCheck.currentPower,
                canEmitWarning
              );
            } else if (this.leftJustPressed || canEmitWarning) {
              lifeOptions?.onPickaxeDeflect?.(
                mineX,
                mineY,
                toolCheck.requiredPower,
                toolCheck.currentPower,
                canEmitWarning
              );
            }
          }
          if (toolCheck.noticeMessage && canEmitWarning) {
            this.toolWarningCooldownSec = TOOL_WARNING_COOLDOWN_SEC;
            eventBus.emit('hud:notice', {
              message: toolCheck.noticeMessage,
              tone: 'warning',
            });
          }
        } else {
          const effectiveMiningMultiplier =
            mineLayer === 'fg'
              ? getEffectiveMiningSpeedMultiplier(
                  targetId,
                  selectedItemDef,
                  extraMiningMult,
                  selectedSlot
                )
              : miningSpeedMultiplier;
          const step = advanceMiningProgress(this.miningState, {
            active: true,
            tileX: mineX,
            tileY: mineY,
            layer: mineLayer,
            blockId: targetId,
            dtSec,
            miningSpeedMultiplier: effectiveMiningMultiplier,
          });

          this.miningState = step.state;
          this.activeMiningFootprintW = stationMineHit ? stationMineHit.width : 1;
          this.activeMiningFootprintH = stationMineHit ? stationMineHit.height : 1;

          if (!step.completed && step.state.active && step.state.progress > 0) {
            soundEngine.playSfx('mine_hit');
          }

          if (step.completed) {
            if (
              mineLayer === 'fg' &&
              (targetId === BLOCK_ID.WOODEN_CHEST || targetId === BLOCK_ID.DUNGEON_CHEST)
            ) {
              chestSystem?.removeChestAt(mineX, mineY);
            }
            const emptyId = mineLayer === 'fg' ? BLOCK_ID.AIR : WALL_ID.NONE;
            this.applyBlockChange(world, chunkPool, mineX, mineY, targetId, emptyId, mineLayer, true);
            this.activeMiningFootprintW = 1;
            this.activeMiningFootprintH = 1;

            // v3.0.2 + v3.6.0: Auto-drop any multi-tile station, ceiling decor, or floor-supported turret whose anchor block was mined
            if (mineLayer === 'fg') {
              const unsupportedStations = findUnsupportedMultiTileStations(
                world,
                mineX,
                mineY,
                getBlockById
              );
              for (const st of unsupportedStations) {
                this.applyBlockChange(
                  world,
                  chunkPool,
                  st.anchorX,
                  st.anchorY,
                  st.blockId,
                  BLOCK_ID.AIR,
                  'fg',
                  true
                );
              }
            } else {
              // v3.6.0: Auto-drop wall-supported weapon racks or victory banners when their last backing wall breaks
              const unsupportedWallBlocks = findUnsupportedBlocksOnWallBreak(
                world,
                mineX,
                mineY,
                getBlockById
              );
              for (const wb of unsupportedWallBlocks) {
                this.applyBlockChange(
                  world,
                  chunkPool,
                  wb.anchorX,
                  wb.anchorY,
                  wb.blockId,
                  BLOCK_ID.AIR,
                  'fg',
                  true
                );
              }
            }

            // v3.4.1: Auto-drop any torch whose last supporting block or background wall was mined
            const unsupportedTorches = findUnsupportedTorchesNear(
              world,
              mineX,
              mineY,
              getBlockById
            );
            for (const torch of unsupportedTorches) {
              this.applyBlockChange(
                world,
                chunkPool,
                torch.x,
                torch.y,
                torch.blockId,
                BLOCK_ID.AIR,
                'fg',
                true
              );
            }
          }
        }
      }
    } else if (this.miningState.active) {
      this.miningState = createIdleMiningState();
      this.activeMiningFootprintW = 1;
      this.activeMiningFootprintH = 1;
    }

    // 2. Placement (secondary press / hold) driven by active Hotbar slot
    let inventoryMutated = false;

    if (inventory && selectedSlot && placeLayer !== null && placeBlockId !== null) {
      const tileKey = `${tx},${ty},${selectedSlot.itemId}`;
      const shouldAttemptPlace =
        inReach &&
        (secondaryJustPressed ||
          (secondaryHeld && (this.placeCooldownSec <= 0 || tileKey !== this.lastPlacedTileKey)));

      if (shouldAttemptPlace) {
        if (isMultiTilePlace) {
          const check = canPlaceMultiTileBlock(
            world,
            tx,
            ty,
            placeFootprint.width,
            placeFootprint.height,
            getBlockById,
            placeBlockDef?.placementSupport ?? 'floor'
          );
          if (!check.ok) {
            if (secondaryJustPressed && this.chestWarningCooldownSec <= 0) {
              this.chestWarningCooldownSec = 1.2;
              eventBus.emit('hud:notice', {
                message: getSupportNoticeForReason(check.reason),
                tone: 'warning',
              });
            }
          } else if (inventory.consumeSelectedItem(1)) {
            // Auto-clear replaceable decorative surface flora (tall grass, flowers, bushes, mushrooms)
            for (const flora of check.floraTilesToClear) {
              const floraOldId = world.getFg(flora.x, flora.y);
              if (floraOldId !== BLOCK_ID.AIR) {
                this.applyBlockChange(
                  world,
                  chunkPool,
                  flora.x,
                  flora.y,
                  floraOldId,
                  BLOCK_ID.AIR,
                  'fg',
                  false
                );
              }
            }
            const anchorOldId = world.getFg(tx, ty);
            this.applyBlockChange(world, chunkPool, tx, ty, anchorOldId, placeBlockId, 'fg', false);
            this.placeCooldownSec = PLACE_REPEAT_COOLDOWN_SEC;
            this.lastPlacedTileKey = tileKey;
            inventoryMutated = true;
          }
        } else {
          const isSaplingPlace = placeLayer === 'fg' && isSaplingBlock(placeBlockId);
          const saplingAllowed = !isSaplingPlace || canPlantSapling(world, tx, ty, placeBlockId);
          const isTorchPlace = placeLayer === 'fg' && isTorchLikeBlock(placeBlockId);
          const torchAllowed = !isTorchPlace || canPlaceTorchAt(world, tx, ty, getBlockById);
          const singleSupportMode =
            placeLayer === 'fg' ? placeBlockDef?.placementSupport : undefined;
          const singleSupportCheck =
            singleSupportMode !== undefined
              ? canPlaceMultiTileBlock(world, tx, ty, 1, 1, getBlockById, singleSupportMode)
              : null;
          const blockedByMultiTile =
            placeLayer === 'fg' && findMultiTileAnchorAt(world, tx, ty, getBlockById) !== null;

          if (isSaplingPlace && !saplingAllowed) {
            if (secondaryJustPressed && this.chestWarningCooldownSec <= 0) {
              this.chestWarningCooldownSec = 1.2;
              const saplingMsg =
                placeBlockId === BLOCK_ID.ASH_SAPLING
                  ? 'Kül Fidanı üstü 6 blok açık volkanik kaya veya toprak üzerine dikilebilir.'
                  : placeBlockId === BLOCK_ID.PINE_SAPLING
                    ? 'Kar Çamı Fidanı üstü 6 blok açık kar, buz veya toprak üzerine dikilebilir.'
                    : placeBlockId === BLOCK_ID.PALM_SAPLING
                      ? 'Palmiye Fidanı üstü 6 blok açık kum veya toprak üzerine dikilebilir.'
                      : 'Fidan yalnızca üstü en az 6 blok açık çimen veya toprak üzerine dikilebilir.';
              eventBus.emit('hud:notice', {
                message: saplingMsg,
                tone: 'warning',
              });
            }
          } else if (isTorchPlace && !torchAllowed) {
            if (secondaryJustPressed && this.chestWarningCooldownSec <= 0) {
              this.chestWarningCooldownSec = 1.2;
              eventBus.emit('hud:notice', {
                message:
                  '🔥 Meşale yalnızca katı zemin, platform, yan duvar veya arka plan duvarı üzerine yerleştirilebilir.',
                tone: 'warning',
              });
            }
          } else if (singleSupportCheck !== null && !singleSupportCheck.ok) {
            if (secondaryJustPressed && this.chestWarningCooldownSec <= 0) {
              this.chestWarningCooldownSec = 1.2;
              eventBus.emit('hud:notice', {
                message: getSupportNoticeForReason(singleSupportCheck.reason),
                tone: 'warning',
              });
            }
          } else if (
            !blockedByMultiTile &&
            canPlaceBlock(world, playerBody, tx, ty, placeBlockId, placeLayer, TILE_SIZE)
          ) {
            const oldId = placeLayer === 'fg' ? world.getFg(tx, ty) : world.getBg(tx, ty);
            if (inventory.consumeSelectedItem(1)) {
              if (placeLayer === 'fg' && placeBlockId === BLOCK_ID.WOODEN_CHEST) {
                chestSystem?.createChest(tx, ty);
              }
              this.applyBlockChange(world, chunkPool, tx, ty, oldId, placeBlockId, placeLayer, false);
              // v2.2.0: Terraria-scale 3-tile wooden door auto-stack when vertical clearance is open
              if (placeLayer === 'fg' && placeBlockId === BLOCK_ID.WOODEN_DOOR_CLOSED) {
                for (let dy = 1; dy <= 2; dy += 1) {
                  const aboveY = ty - dy;
                  if (
                    world.inBounds(tx, aboveY) &&
                    world.getFg(tx, aboveY) === BLOCK_ID.AIR &&
                    findMultiTileAnchorAt(world, tx, aboveY, getBlockById) === null &&
                    canPlaceBlock(world, playerBody, tx, aboveY, placeBlockId, 'fg', TILE_SIZE)
                  ) {
                    this.applyBlockChange(
                      world,
                      chunkPool,
                      tx,
                      aboveY,
                      BLOCK_ID.AIR,
                      placeBlockId,
                      'fg',
                      false
                    );
                  } else {
                    break;
                  }
                }
              }
              this.placeCooldownSec = PLACE_REPEAT_COOLDOWN_SEC;
              this.lastPlacedTileKey = tileKey;
              inventoryMutated = true;
            }
          }
        }
      }
    }
    this.leftJustPressed = false;
    this.rightJustPressed = false;
    this.touchCanvasJustPressed = false;

    // 3. Render selection highlight (or v3.0.2 green/red multi-tile station ghost preview) & crack stage overlay
    let multiTilePreview: {
      readonly width: number;
      readonly height: number;
      readonly valid: boolean;
      readonly reason: MultiTilePlacementFailureReason;
    } | null = null;
    if (isMultiTilePlace) {
      const check = canPlaceMultiTileBlock(
        world,
        tx,
        ty,
        placeFootprint.width,
        placeFootprint.height,
        getBlockById,
        placeBlockDef?.placementSupport ?? 'floor'
      );
      multiTilePreview = {
        width: placeFootprint.width,
        height: placeFootprint.height,
        valid: inReach && check.ok,
        reason: check.reason,
      };
    }

    this.drawSelectionOverlay(
      tx,
      ty,
      inReach && hasMineLos,
      mineLayer,
      isSmartCursorActive,
      multiTilePreview,
      aimStickVisual
    );
    this.drawMiningCracks();

    return inventoryMutated;
  }

  private resolveVirtualTargetWorldPoint(
    world: WorldData,
    playerBody: PlayerAabb & { readonly facing?: 'left' | 'right' },
    preferMineable: boolean
  ): { readonly x: number; readonly y: number } {
    if (virtualInputBridge.isAimStickActive()) {
      const aimDir = resolveAimStickDirection(
        {
          aimX: virtualInputBridge.aimStickDirX,
          aimY: virtualInputBridge.aimStickDirY,
          angleRad: virtualInputBridge.aimStickAngleRad,
          magnitude: virtualInputBridge.aimStickMagnitude,
          inDeadzone: virtualInputBridge.aimStickInDeadzone,
        },
        playerBody.facing ?? 'right'
      );
      const rayTile = resolveAimRayTile(
        world,
        playerBody,
        aimDir.dirX,
        aimDir.dirY,
        INTERACTION_REACH_TILES,
        TILE_SIZE
      );
      return {
        x: (rayTile.tx + 0.5) * TILE_SIZE,
        y: (rayTile.ty + 0.5) * TILE_SIZE,
      };
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const recentAim = virtualInputBridge.getRecentWorldAim(nowMs, 4500);
    if (recentAim) {
      const recentTile = worldPixelToTile(recentAim.x, recentAim.y, TILE_SIZE);
      if (
        world.inBounds(recentTile.x, recentTile.y) &&
        isTileInReach(playerBody, recentTile.x, recentTile.y, INTERACTION_REACH_TILES, TILE_SIZE)
      ) {
        return recentAim;
      }
    }

    const dirX = playerBody.facing === 'left' ? -1 : 1;
    const baseTx = Math.floor((playerBody.x + playerBody.width / 2) / TILE_SIZE);
    const baseTy = Math.floor((playerBody.y + playerBody.height * 0.5) / TILE_SIZE);

    if (preferMineable) {
      const candidates: ReadonlyArray<readonly [number, number]> = [
        [baseTx + dirX, baseTy],
        [baseTx + dirX, baseTy + 1],
        [baseTx + dirX, baseTy - 1],
        [baseTx, baseTy + 1],
      ];
      for (const [cx, cy] of candidates) {
        if (
          world.inBounds(cx, cy) &&
          isTileInReach(playerBody, cx, cy, INTERACTION_REACH_TILES, TILE_SIZE) &&
          canMineTile(world, cx, cy, 'fg')
        ) {
          return { x: (cx + 0.5) * TILE_SIZE, y: (cy + 0.5) * TILE_SIZE };
        }
      }
    }

    const fallbackTx = Math.max(0, Math.min(world.width - 1, baseTx + dirX));
    const fallbackTy = Math.max(0, Math.min(world.height - 1, baseTy));
    return { x: (fallbackTx + 0.5) * TILE_SIZE, y: (fallbackTy + 0.5) * TILE_SIZE };
  }

  private pointerToWorldPoint(): { readonly x: number; readonly y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }

    const scaleWidth = this.scene.scale.width;
    const scaleHeight = this.scene.scale.height;
    const gameX = ((this.pointerClientX - rect.left) / rect.width) * scaleWidth;
    const gameY = ((this.pointerClientY - rect.top) / rect.height) * scaleHeight;

    const worldPoint = this.scene.cameras.main.getWorldPoint(gameX, gameY);
    return { x: worldPoint.x, y: worldPoint.y };
  }

  private applyBlockChange(
    world: WorldData,
    chunkPool: ChunkPool,
    x: number,
    y: number,
    oldId: number,
    newId: number,
    layer: BlockLayer,
    isMine: boolean
  ): void {
    if (layer === 'fg') {
      world.setFg(x, y, newId);
    } else {
      world.setBg(x, y, newId);
    }

    // Localized 0..15 BFS lighting recalculation ONLY (never full-world lighting)
    const localMs = recomputeRegion(
      world,
      x - LOCAL_LIGHTING_RADIUS,
      y - LOCAL_LIGHTING_RADIUS,
      x + LOCAL_LIGHTING_RADIUS,
      y + LOCAL_LIGHTING_RADIUS
    );

    this.lastLocalLightingMs = localMs;
    this.modifiedBlocksCount += 1;

    // Mark every affected chunk in the lighting radius dirty (respecting max 2 dirty/frame budget)
    const affectedChunks = getAffectedChunkCoords(
      x,
      y,
      LOCAL_LIGHTING_RADIUS,
      world.width,
      world.height
    );
    for (const chunk of affectedChunks) {
      chunkPool.markChunkDirty(chunk.cx, chunk.cy);
    }

    eventBus.emit('BLOCK_CHANGED', {
      x,
      y,
      oldId,
      newId,
      layer,
    });

    if (isMine && oldId !== 0) {
      eventBus.emit('BLOCK_MINED', {
        x,
        y,
        blockId: oldId,
        layer,
      });
    }
  }

  private drawSelectionOverlay(
    tx: number,
    ty: number,
    inReach: boolean,
    mineLayer: BlockLayer,
    isSmartCursor: boolean = false,
    multiTilePreview: {
      readonly width: number;
      readonly height: number;
      readonly valid: boolean;
      readonly reason: MultiTilePlacementFailureReason;
    } | null = null,
    aimStickVisual: {
      readonly kind: 'mine_valid' | 'place_valid' | 'invalid';
      readonly originX: number;
      readonly originY: number;
      readonly targetCenterX: number;
      readonly targetCenterY: number;
    } | null = null
  ): void {
    this.overlayGraphics.clear();

    // v4.7.2: Crisp pixel-art dashed aim direction line from player center toward the target tile
    if (aimStickVisual) {
      const dx = aimStickVisual.targetCenterX - aimStickVisual.originX;
      const dy = aimStickVisual.targetCenterY - aimStickVisual.originY;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        const lineColor =
          aimStickVisual.kind === 'mine_valid'
            ? 0xfbbf24
            : aimStickVisual.kind === 'place_valid'
              ? 0x34d399
              : 0xf87171;
        const lineAlpha = aimStickVisual.kind === 'invalid' ? 0.55 : 0.85;
        const stepPx = 6;
        const startDist = 10;
        const endDist = Math.max(startDist, dist - TILE_SIZE * 0.55);
        for (let d = startDist; d <= endDist; d += stepPx) {
          const t = d / dist;
          const sx = Math.round(aimStickVisual.originX + dx * t) - 1;
          const sy = Math.round(aimStickVisual.originY + dy * t) - 1;
          this.overlayGraphics.fillStyle(0x0b0f19, lineAlpha * 0.65);
          this.overlayGraphics.fillRect(sx - 1, sy - 1, 4, 4);
          this.overlayGraphics.fillStyle(lineColor, lineAlpha);
          this.overlayGraphics.fillRect(sx, sy, 2, 2);
        }
      }
    }

    // v3.0.2: Multi-tile station ghost placement preview (semi-transparent green = valid, red = invalid)
    if (multiTilePreview) {
      const gx = tx * TILE_SIZE;
      const gy = (ty - multiTilePreview.height + 1) * TILE_SIZE;
      const gw = multiTilePreview.width * TILE_SIZE;
      const gh = multiTilePreview.height * TILE_SIZE;
      const fillCol = multiTilePreview.valid ? 0x22c55e : 0xef4444;
      const strokeCol = multiTilePreview.valid ? 0x4ade80 : 0xf87171;

      // Translucent footprint fill
      this.overlayGraphics.fillStyle(fillCol, multiTilePreview.valid ? 0.28 : 0.3);
      this.overlayGraphics.fillRect(gx + 1, gy + 1, gw - 2, gh - 2);

      // Subtle inner tile grid lines so the 2x1 / 2x2 / 3x2 footprint is immediately legible
      this.overlayGraphics.lineStyle(1, strokeCol, 0.38);
      for (let ix = 1; ix < multiTilePreview.width; ix += 1) {
        this.overlayGraphics.lineBetween(gx + ix * TILE_SIZE, gy + 1, gx + ix * TILE_SIZE, gy + gh - 1);
      }
      for (let iy = 1; iy < multiTilePreview.height; iy += 1) {
        this.overlayGraphics.lineBetween(gx + 1, gy + iy * TILE_SIZE, gx + gw - 1, gy + iy * TILE_SIZE);
      }

      // Crisp dark contrast halo + colored outer frame
      this.overlayGraphics.lineStyle(2, 0x0b0f19, 0.72);
      this.overlayGraphics.strokeRect(gx - 0.5, gy - 0.5, gw + 1, gh + 1);
      this.overlayGraphics.lineStyle(2, strokeCol, 0.96);
      this.overlayGraphics.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

      // Ground-support bar along the bottom edge showing solid ground requirement
      this.overlayGraphics.fillStyle(
        multiTilePreview.valid ? 0x86efac : 0xfca5a5,
        multiTilePreview.valid ? 0.85 : 0.9
      );
      this.overlayGraphics.fillRect(gx + 1, gy + gh - 2, gw - 2, 2);
      return;
    }

    const px = tx * TILE_SIZE;
    const py = ty * TILE_SIZE;

    // v4.7.2: World-space pixel target box for Terraria mobile Aim Stick
    if (aimStickVisual) {
      const isMine = aimStickVisual.kind === 'mine_valid';
      const isPlace = aimStickVisual.kind === 'place_valid';
      const glowColor = isMine ? 0xf59e0b : isPlace ? 0x10b981 : 0xef4444;
      const frameColor = isMine ? 0xfacc15 : isPlace ? 0x38bdf8 : 0xf87171;
      const glintColor = isMine ? 0xfef08a : isPlace ? 0x6ee7b7 : 0xfca5a5;
      const fillAlpha = isMine ? 0.24 : isPlace ? 0.22 : 0.14;
      const frameAlpha = isMine || isPlace ? 0.98 : 0.68;

      // Soft outer glow + tinted inner tile wash
      this.overlayGraphics.fillStyle(glowColor, fillAlpha);
      this.overlayGraphics.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      // Dark pixel outline for high contrast over any biome tile
      this.overlayGraphics.lineStyle(2, 0x0b0f19, 0.78);
      this.overlayGraphics.strokeRect(px - 0.5, py - 0.5, TILE_SIZE + 1, TILE_SIZE + 1);

      // Crisp pixel-art corner brackets [ ]
      const arm = 5;
      const x0 = px;
      const y0 = py;
      const x1 = px + TILE_SIZE;
      const y1 = py + TILE_SIZE;

      this.overlayGraphics.lineStyle(2, frameColor, frameAlpha);
      this.overlayGraphics.beginPath();
      this.overlayGraphics.moveTo(x0, y0 + arm);
      this.overlayGraphics.lineTo(x0, y0);
      this.overlayGraphics.lineTo(x0 + arm, y0);

      this.overlayGraphics.moveTo(x1 - arm, y0);
      this.overlayGraphics.lineTo(x1, y0);
      this.overlayGraphics.lineTo(x1, y0 + arm);

      this.overlayGraphics.moveTo(x0, y1 - arm);
      this.overlayGraphics.lineTo(x0, y1);
      this.overlayGraphics.lineTo(x0 + arm, y1);

      this.overlayGraphics.moveTo(x1 - arm, y1);
      this.overlayGraphics.lineTo(x1, y1);
      this.overlayGraphics.lineTo(x1, y1 - arm);
      this.overlayGraphics.strokePath();

      // Inner bright glint pixels on valid targets
      if (isMine || isPlace) {
        this.overlayGraphics.fillStyle(glintColor, 0.95);
        this.overlayGraphics.fillRect(x0 + 1, y0 + 1, 2, 2);
        this.overlayGraphics.fillRect(x1 - 3, y0 + 1, 2, 2);
        this.overlayGraphics.fillRect(x0 + 1, y1 - 3, 2, 2);
        this.overlayGraphics.fillRect(x1 - 3, y1 - 3, 2, 2);
      }
      return;
    }

    if (isSmartCursor && inReach) {
      // v2.5.1: Distinctive Terraria Smart Cursor golden-yellow corner brackets [ ]
      this.overlayGraphics.fillStyle(0xfacc15, 0.2);
      this.overlayGraphics.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      // Subtle dark outer shadow for crisp contrast on bright terrain
      this.overlayGraphics.lineStyle(2, 0x0b0f19, 0.72);
      this.overlayGraphics.strokeRect(px - 0.5, py - 0.5, TILE_SIZE + 1, TILE_SIZE + 1);

      const arm = 5;
      const x0 = px;
      const y0 = py;
      const x1 = px + TILE_SIZE;
      const y1 = py + TILE_SIZE;

      this.overlayGraphics.lineStyle(2, 0xfacc15, 1);
      this.overlayGraphics.beginPath();
      // Top-left corner
      this.overlayGraphics.moveTo(x0, y0 + arm);
      this.overlayGraphics.lineTo(x0, y0);
      this.overlayGraphics.lineTo(x0 + arm, y0);
      // Top-right corner
      this.overlayGraphics.moveTo(x1 - arm, y0);
      this.overlayGraphics.lineTo(x1, y0);
      this.overlayGraphics.lineTo(x1, y0 + arm);
      // Bottom-left corner
      this.overlayGraphics.moveTo(x0, y1 - arm);
      this.overlayGraphics.lineTo(x0, y1);
      this.overlayGraphics.lineTo(x0 + arm, y1);
      // Bottom-right corner
      this.overlayGraphics.moveTo(x1 - arm, y1);
      this.overlayGraphics.lineTo(x1, y1);
      this.overlayGraphics.lineTo(x1, y1 - arm);
      this.overlayGraphics.strokePath();

      // Inner bright glint corner pixels
      this.overlayGraphics.fillStyle(0xfef08a, 0.95);
      this.overlayGraphics.fillRect(x0 + 1, y0 + 1, 2, 2);
      this.overlayGraphics.fillRect(x1 - 3, y0 + 1, 2, 2);
      this.overlayGraphics.fillRect(x0 + 1, y1 - 3, 2, 2);
      this.overlayGraphics.fillRect(x1 - 3, y1 - 3, 2, 2);
      return;
    }

    if (inReach) {
      const strokeColor = mineLayer === 'bg' ? 0x67e8f9 : 0xfde68a;
      const fillColor = mineLayer === 'bg' ? 0x22d3ee : 0xfef3c7;

      this.overlayGraphics.fillStyle(fillColor, 0.14);
      this.overlayGraphics.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);

      this.overlayGraphics.lineStyle(1, strokeColor, 0.92);
      this.overlayGraphics.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    } else {
      this.overlayGraphics.lineStyle(1, 0xf87171, 0.55);
      this.overlayGraphics.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    }
  }

  private drawMiningCracks(): void {
    this.crackGraphics.clear();

    const stage = this.miningState.crackStage;
    if (!this.miningState.active || stage <= 0) {
      return;
    }

    const fw = Math.max(1, this.activeMiningFootprintW);
    const fh = Math.max(1, this.activeMiningFootprintH);
    const basePx = this.miningState.targetX * TILE_SIZE;
    const basePy = (this.miningState.targetY - fh + 1) * TILE_SIZE;
    const totalW = fw * TILE_SIZE;
    const totalH = fh * TILE_SIZE;

    this.crackGraphics.fillStyle(0x070a12, 0.08 * stage);
    this.crackGraphics.fillRect(basePx, basePy, totalW, totalH);

    const px = basePx + Math.floor((totalW - TILE_SIZE) / 2);
    const py = basePy + Math.floor((totalH - TILE_SIZE) / 2);

    this.crackGraphics.lineStyle(1, 0x0b0f19, 0.88);
    this.crackGraphics.beginPath();

    // Stage 1: center fracture
    this.crackGraphics.moveTo(px + 6, py + 5);
    this.crackGraphics.lineTo(px + 9, py + 8);
    this.crackGraphics.lineTo(px + 7, py + 11);

    // Stage 2: diagonal branches
    if (stage >= 2) {
      this.crackGraphics.moveTo(px + 9, py + 8);
      this.crackGraphics.lineTo(px + 13, py + 6);
      this.crackGraphics.moveTo(px + 6, py + 5);
      this.crackGraphics.lineTo(px + 3, py + 3);
    }

    // Stage 3: expanding fissures toward edges
    if (stage >= 3) {
      this.crackGraphics.moveTo(px + 7, py + 11);
      this.crackGraphics.lineTo(px + 3, py + 13);
      this.crackGraphics.moveTo(px + 9, py + 8);
      this.crackGraphics.lineTo(px + 12, py + 13);
      this.crackGraphics.moveTo(px + 11, py + 3);
      this.crackGraphics.lineTo(px + 9, py + 7);
    }

    // Stage 4: dense shatter pattern right before break
    if (stage >= 4) {
      this.crackGraphics.moveTo(px + 2, py + 8);
      this.crackGraphics.lineTo(px + 8, py + 9);
      this.crackGraphics.lineTo(px + 14, py + 10);
      this.crackGraphics.moveTo(px + 5, py + 14);
      this.crackGraphics.lineTo(px + 8, py + 11);
      this.crackGraphics.lineTo(px + 14, py + 2);
    }

    this.crackGraphics.strokePath();

    if (stage >= 2) {
      this.crackGraphics.lineStyle(1, 0xe2e8f0, 0.35);
      this.crackGraphics.beginPath();
      this.crackGraphics.moveTo(px + 7, py + 5);
      this.crackGraphics.lineTo(px + 10, py + 8);
      if (stage >= 3) {
        this.crackGraphics.moveTo(px + 8, py + 11);
        this.crackGraphics.lineTo(px + 4, py + 13);
      }
      this.crackGraphics.strokePath();
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;

    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);

    this.overlayGraphics.destroy();
    this.crackGraphics.destroy();
  }
}
