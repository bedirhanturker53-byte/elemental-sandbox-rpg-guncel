import { isBlockSolid } from '../../data/BlockRegistry';
import type { MaterialPurity, Rarity } from '../../data/types';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import type { PlayerAabb } from '../../systems/worldInteractionLogic';
import type { SolidTileGrid } from './tileCollision';

export const DROPPED_ITEM_POOL_CAPACITY = 128;
export const MAGNET_PULL_RADIUS_TILES = 3.5;
export const MAGNET_COLLECT_RADIUS_TILES = 1.5;
export const MAGNET_COLLECT_MIN_RADIUS_PX = 24;
export const PICKUP_DELAY_SEC = 0.16;

const ITEM_GRAVITY = 420;
const ITEM_MAX_FALL_SPEED = 240;
const ITEM_GROUND_FRICTION = 520;
const ITEM_AIR_DRAG = 60;
const MAGNET_ACCEL = 1150;
const MAGNET_MIN_RADIAL_SPEED = 145;
const MAGNET_MAX_SPEED = 290;
const MAGNET_TANGENTIAL_DAMP_RATE = 24;
const ITEM_HALF_HEIGHT = 4.5;
const ITEM_HALF_WIDTH = 4.5;

export interface DroppedItemState {
  active: boolean;
  seqId: number;
  itemId: string;
  count: number;
  rarity: Rarity;
  upgradeLevel: number;
  purity?: MaterialPurity;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  ageSec: number;
  bobPhase: number;
}

export interface SpawnDroppedItemParams {
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
  readonly upgradeLevel?: number;
  readonly purity?: MaterialPurity;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly seqId: number;
}

export interface StepDroppedItemResult {
  readonly distanceTiles: number;
  readonly isMagnetized: boolean;
  readonly shouldCollect: boolean;
}

export function createEmptyDroppedItemState(): DroppedItemState {
  return {
    active: false,
    seqId: 0,
    itemId: '',
    count: 0,
    rarity: 'common',
    upgradeLevel: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    grounded: false,
    ageSec: 0,
    bobPhase: 0,
  };
}

export function createDroppedItemPoolArray(
  capacity: number = DROPPED_ITEM_POOL_CAPACITY
): DroppedItemState[] {
  const arr: DroppedItemState[] = [];
  for (let i = 0; i < capacity; i += 1) {
    arr.push(createEmptyDroppedItemState());
  }
  return arr;
}

/**
 * Allocates or recycles a slot in the fixed-size pool.
 * If full, merges into the oldest matching item stack (respecting stackLimit) before recycling the oldest slot.
 */
export function allocateDroppedItemSlot(
  pool: DroppedItemState[],
  params: SpawnDroppedItemParams,
  stackLimit: number = 999
): number {
  const upgradeLevel = params.upgradeLevel ?? 0;

  // 1. Prefer first inactive slot
  for (let i = 0; i < pool.length; i += 1) {
    if (!pool[i].active) {
      assignSlot(pool[i], params, upgradeLevel);
      return i;
    }
  }

  // 2. Pool is full: try merging with oldest active slot of identical (itemId, rarity, upgradeLevel, purity)
  const normalizedPurity =
    params.purity === 'pure' || params.purity === 'flawless' ? params.purity : undefined;
  let mergeIndex = -1;
  let oldestMergeSeq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pool.length; i += 1) {
    const slot = pool[i];
    if (
      slot.active &&
      slot.itemId === params.itemId &&
      slot.rarity === params.rarity &&
      slot.upgradeLevel === upgradeLevel &&
      slot.purity === normalizedPurity &&
      slot.count + params.count <= stackLimit &&
      slot.seqId < oldestMergeSeq
    ) {
      oldestMergeSeq = slot.seqId;
      mergeIndex = i;
    }
  }

  if (mergeIndex !== -1) {
    pool[mergeIndex].count += params.count;
    pool[mergeIndex].x = params.x;
    pool[mergeIndex].y = params.y;
    pool[mergeIndex].vx = params.vx;
    pool[mergeIndex].vy = params.vy;
    pool[mergeIndex].grounded = false;
    pool[mergeIndex].ageSec = 0;
    pool[mergeIndex].seqId = params.seqId;
    return mergeIndex;
  }

  // 3. Fallback: recycle oldest active slot to preserve fixed memory budget
  let recycleIndex = 0;
  let oldestSeq = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pool.length; i += 1) {
    if (pool[i].seqId < oldestSeq) {
      oldestSeq = pool[i].seqId;
      recycleIndex = i;
    }
  }

  assignSlot(pool[recycleIndex], params, upgradeLevel);
  return recycleIndex;
}

function assignSlot(
  slot: DroppedItemState,
  params: SpawnDroppedItemParams,
  upgradeLevel: number
): void {
  slot.active = true;
  slot.seqId = params.seqId;
  slot.itemId = params.itemId;
  slot.count = params.count;
  slot.rarity = params.rarity;
  slot.upgradeLevel = upgradeLevel;
  slot.purity =
    params.purity === 'pure' || params.purity === 'flawless' ? params.purity : undefined;
  slot.x = params.x;
  slot.y = params.y;
  slot.vx = params.vx;
  slot.vy = params.vy;
  slot.grounded = false;
  slot.ageSec = 0;
  slot.bobPhase = (params.seqId * 1.13) % (Math.PI * 2);
}

function isSolidTile(grid: SolidTileGrid, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= grid.width || ty < 0 || ty >= grid.height) {
    return true;
  }
  return isBlockSolid(grid.getFg(tx, ty));
}

function approachZero(val: number, maxDelta: number): number {
  if (val > 0) {
    return Math.max(0, val - maxDelta);
  }
  if (val < 0) {
    return Math.min(0, val + maxDelta);
  }
  return 0;
}

/**
 * Steps a single dropped item: gravity, WorldData solid floor collision, bobbing phase, and player magnet pull.
 */
export function stepDroppedItem(
  slot: DroppedItemState,
  playerBody: PlayerAabb,
  grid: SolidTileGrid,
  dtSec: number,
  tileSize: number = TILE_SIZE,
  canAcceptItem: boolean = true,
  magnetRadiusMultiplier: number = 1
): StepDroppedItemResult {
  const safeDt = Math.max(0, Math.min(dtSec, 0.05));
  slot.ageSec += safeDt;
  slot.bobPhase = (slot.bobPhase + safeDt * 4.5) % (Math.PI * 2);

  const playerCenterX = playerBody.x + playerBody.width * 0.5;
  const playerCenterY = playerBody.y + playerBody.height * 0.5;
  const dx = playerCenterX - slot.x;
  const dy = playerCenterY - slot.y;
  const distPx = Math.hypot(dx, dy);
  const distanceTiles = distPx / tileSize;
  const collectRadiusPx = Math.max(MAGNET_COLLECT_MIN_RADIUS_PX, MAGNET_COLLECT_RADIUS_TILES * tileSize);
  const effectivePullRadiusTiles =
    MAGNET_PULL_RADIUS_TILES * Math.max(1, Number.isFinite(magnetRadiusMultiplier) ? magnetRadiusMultiplier : 1);

  const canPickup = canAcceptItem && slot.ageSec >= PICKUP_DELAY_SEC;

  if (canPickup && distPx <= collectRadiusPx) {
    return {
      distanceTiles,
      isMagnetized: true,
      shouldCollect: true,
    };
  }

  const isMagnetized = canPickup && distanceTiles <= effectivePullRadiusTiles;

  if (isMagnetized && distPx > 0.001) {
    const dirX = dx / distPx;
    const dirY = dy / distPx;

    // Decompose into radial + tangential components and aggressively damp tangential velocity so items never orbit.
    const radialVel = slot.vx * dirX + slot.vy * dirY;
    const tanVx = slot.vx - radialVel * dirX;
    const tanVy = slot.vy - radialVel * dirY;
    const tanDamp = Math.exp(-MAGNET_TANGENTIAL_DAMP_RATE * safeDt);

    const pullRadiusPx = Math.max(1, effectivePullRadiusTiles * tileSize);
    const closeness = Math.max(0, Math.min(1, 1 - distPx / pullRadiusPx));
    const targetRadialSpeed =
      MAGNET_MIN_RADIAL_SPEED + closeness * (MAGNET_MAX_SPEED - MAGNET_MIN_RADIAL_SPEED);
    const nextRadialSpeed = Math.min(
      MAGNET_MAX_SPEED,
      Math.max(targetRadialSpeed, radialVel + MAGNET_ACCEL * safeDt)
    );

    slot.vx = dirX * nextRadialSpeed + tanVx * tanDamp;
    slot.vy = dirY * nextRadialSpeed + tanVy * tanDamp;

    const stepDistPx = Math.hypot(slot.vx * safeDt, slot.vy * safeDt);
    if (distPx <= stepDistPx + collectRadiusPx) {
      slot.x = playerCenterX;
      slot.y = playerCenterY;
      slot.grounded = false;
      return {
        distanceTiles: 0,
        isMagnetized: true,
        shouldCollect: true,
      };
    }

    slot.x += slot.vx * safeDt;
    slot.y += slot.vy * safeDt;
    slot.grounded = false;

    const postDistPx = Math.hypot(playerCenterX - slot.x, playerCenterY - slot.y);
    return {
      distanceTiles: postDistPx / tileSize,
      isMagnetized: true,
      shouldCollect: postDistPx <= collectRadiusPx,
    };
  }

  // Standard gravity & simple tile floor/wall collision
  slot.vy = Math.min(ITEM_MAX_FALL_SPEED, slot.vy + ITEM_GRAVITY * safeDt);
  slot.vx = approachZero(slot.vx, (slot.grounded ? ITEM_GROUND_FRICTION : ITEM_AIR_DRAG) * safeDt);

  const worldPixelW = grid.width * tileSize;
  const worldPixelH = grid.height * tileSize;

  // Horizontal move
  const nextX = Math.max(ITEM_HALF_WIDTH, Math.min(worldPixelW - ITEM_HALF_WIDTH, slot.x + slot.vx * safeDt));
  const checkCol = Math.floor((nextX + (slot.vx >= 0 ? ITEM_HALF_WIDTH : -ITEM_HALF_WIDTH)) / tileSize);
  const curRow = Math.floor(slot.y / tileSize);
  if (isSolidTile(grid, checkCol, curRow)) {
    slot.vx *= -0.25;
  } else {
    slot.x = nextX;
  }

  // Vertical move
  const nextY = Math.max(ITEM_HALF_HEIGHT, Math.min(worldPixelH - ITEM_HALF_HEIGHT, slot.y + slot.vy * safeDt));
  const col = Math.floor(slot.x / tileSize);
  if (slot.vy >= 0) {
    const bottomRow = Math.floor((nextY + ITEM_HALF_HEIGHT) / tileSize);
    if (isSolidTile(grid, col, bottomRow)) {
      slot.y = bottomRow * tileSize - ITEM_HALF_HEIGHT;
      slot.vy = 0;
      slot.grounded = true;
    } else {
      slot.y = nextY;
      slot.grounded = false;
    }
  } else {
    const topRow = Math.floor((nextY - ITEM_HALF_HEIGHT) / tileSize);
    if (isSolidTile(grid, col, topRow)) {
      slot.y = (topRow + 1) * tileSize + ITEM_HALF_HEIGHT;
      slot.vy = 0;
    } else {
      slot.y = nextY;
    }
    slot.grounded = false;
  }

  return {
    distanceTiles,
    isMagnetized: false,
    shouldCollect: false,
  };
}
