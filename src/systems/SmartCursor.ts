import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import type { BlockLayer, ItemData } from '../data/types';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';
import { isTreeTrunkBlock } from './treeLogic';
import {
  canMineTile,
  canPlaceBlock,
  INTERACTION_REACH_TILES,
  isTileInReach,
  validateToolForBlock,
  type PlayerAabb,
} from './worldInteractionLogic';

export const AIM_STICK_ACTIVATION_DRAG_PX = 8;
export const AIM_STICK_ACTIVATION_HOLD_MS = 110;
export const AIM_STICK_MAX_RADIUS_PX = 52;
export const AIM_STICK_DEADZONE_RATIO = 0.16;
export const DEFAULT_MINE_CONE_HALF_ANGLE_RAD = (36 * Math.PI) / 180;
export const DEFAULT_PLACE_CONE_HALF_ANGLE_RAD = (42 * Math.PI) / 180;

export type AimStickSlot = 'primary' | 'secondary';

export interface AimStickVectorResult {
  readonly aimX: number;
  readonly aimY: number;
  readonly clampedX: number;
  readonly clampedY: number;
  readonly rawDistPx: number;
  readonly magnitude: number;
  readonly angleRad: number;
  readonly inDeadzone: boolean;
}

export interface ResolvedAimDirection {
  readonly dirX: number;
  readonly dirY: number;
  readonly angleRad: number;
  readonly isDirectional: boolean;
}

export interface SmartCursorSelection {
  readonly tx: number;
  readonly ty: number;
  readonly valid: boolean;
  readonly kind: 'mine' | 'place';
  readonly distanceTiles: number;
  readonly angleDiffRad: number;
}

export interface SmartMineInput {
  readonly world: WorldData;
  readonly playerBody: PlayerAabb;
  readonly aimDirX: number;
  readonly aimDirY: number;
  readonly toolItem: ItemData | undefined;
  readonly reachTiles?: number;
  readonly tileSize?: number;
  readonly coneHalfAngleRad?: number;
  readonly canMineTileCheck?: (tx: number, ty: number) => boolean;
}

export interface SmartPlaceInput {
  readonly world: WorldData;
  readonly playerBody: PlayerAabb;
  readonly aimDirX: number;
  readonly aimDirY: number;
  readonly placeBlockId: number;
  readonly placeLayer: BlockLayer;
  readonly reachTiles?: number;
  readonly tileSize?: number;
  readonly coneHalfAngleRad?: number;
  readonly isTilePlaceableCheck?: (tx: number, ty: number) => boolean;
}

function isProtectedContainer(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.WOODEN_CHEST ||
    blockId === BLOCK_ID.DUNGEON_CHEST ||
    blockId === BLOCK_ID.SHOP_STALL
  );
}

function isAxeTool(item: ItemData | undefined): boolean {
  if (!item) {
    return false;
  }
  return (
    item.toolRole === 'axe' ||
    (item.toolRole !== 'pickaxe' && item.axePower !== undefined && item.axePower > 0)
  );
}

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

/**
 * Computes normalized 360-degree aim stick vector, clamped thumb visual offset,
 * angle in radians, and deadzone flag from a touch origin and current pointer position.
 */
export function computeAimStickVector(
  originX: number,
  originY: number,
  currentX: number,
  currentY: number,
  maxRadiusPx: number = AIM_STICK_MAX_RADIUS_PX,
  deadzoneRatio: number = AIM_STICK_DEADZONE_RATIO
): AimStickVectorResult {
  const safeRadius =
    Number.isFinite(maxRadiusPx) && maxRadiusPx > 1 ? maxRadiusPx : AIM_STICK_MAX_RADIUS_PX;
  const safeDeadzone = Number.isFinite(deadzoneRatio)
    ? Math.min(0.95, Math.max(0, deadzoneRatio))
    : AIM_STICK_DEADZONE_RATIO;

  const dx = currentX - originX;
  const dy = currentY - originY;
  const rawDistPx = Math.hypot(dx, dy);

  if (!Number.isFinite(rawDistPx) || rawDistPx <= 0.0001) {
    return {
      aimX: 0,
      aimY: 0,
      clampedX: 0,
      clampedY: 0,
      rawDistPx: 0,
      magnitude: 0,
      angleRad: 0,
      inDeadzone: true,
    };
  }

  const nx = dx / rawDistPx;
  const ny = dy / rawDistPx;
  const clampedDist = Math.min(rawDistPx, safeRadius);
  const clampedX = nx * clampedDist;
  const clampedY = ny * clampedDist;
  const rawMagnitude = clampedDist / safeRadius;
  const angleRad = Math.atan2(ny, nx);

  if (rawMagnitude <= safeDeadzone) {
    return {
      aimX: 0,
      aimY: 0,
      clampedX,
      clampedY,
      rawDistPx,
      magnitude: 0,
      angleRad,
      inDeadzone: true,
    };
  }

  const magnitude = Math.min(
    1,
    (rawMagnitude - safeDeadzone) / Math.max(0.0001, 1 - safeDeadzone)
  );
  return {
    aimX: nx,
    aimY: ny,
    clampedX,
    clampedY,
    rawDistPx,
    magnitude,
    angleRad,
    inDeadzone: false,
  };
}

/**
 * Determines whether a dual-mode button (Tap vs Hold-Drag Aim Stick) has transitioned
 * into active 360-degree Aim Stick mode (> 8px drag or >= 110ms hold).
 */
export function shouldActivateAimStickRing(rawDragPx: number, holdDurationMs: number): boolean {
  const safeDrag = Number.isFinite(rawDragPx) ? rawDragPx : 0;
  const safeHold = Number.isFinite(holdDurationMs) ? holdDurationMs : 0;
  return safeDrag > AIM_STICK_ACTIVATION_DRAG_PX || safeHold >= AIM_STICK_ACTIVATION_HOLD_MS;
}

/**
 * Resolves the effective unit aim vector from an Aim Stick state, falling back cleanly
 * to the player's horizontal facing when the thumb rests inside the center deadzone.
 */
export function resolveAimStickDirection(
  vec: Pick<AimStickVectorResult, 'aimX' | 'aimY' | 'angleRad' | 'magnitude' | 'inDeadzone'>,
  fallbackFacing: 'left' | 'right' = 'right'
): ResolvedAimDirection {
  if (!vec.inDeadzone && vec.magnitude > 0 && (vec.aimX !== 0 || vec.aimY !== 0)) {
    const len = Math.hypot(vec.aimX, vec.aimY);
    if (len > 0.0001) {
      const dirX = vec.aimX / len;
      const dirY = vec.aimY / len;
      return {
        dirX,
        dirY,
        angleRad: Math.atan2(dirY, dirX),
        isDirectional: true,
      };
    }
  }
  const dirX = fallbackFacing === 'left' ? -1 : 1;
  return {
    dirX,
    dirY: 0,
    angleRad: dirX < 0 ? Math.PI : 0,
    isDirectional: false,
  };
}

/**
 * Terraria foreground placement rule: a tile is supported if at least one orthogonal neighbor
 * has a non-air foreground block OR the tile itself has a non-empty background wall.
 */
export function hasBlockPlacementSupport(world: WorldData, tx: number, ty: number): boolean {
  if (!world.inBounds(tx, ty)) {
    return false;
  }
  if (world.getBg(tx, ty) !== WALL_ID.NONE) {
    return true;
  }
  const neighbors: ReadonlyArray<readonly [number, number]> = [
    [tx - 1, ty],
    [tx + 1, ty],
    [tx, ty - 1],
    [tx, ty + 1],
  ];
  for (let i = 0; i < neighbors.length; i += 1) {
    const [nx, ny] = neighbors[i];
    if (world.inBounds(nx, ny) && world.getFg(nx, ny) !== BLOCK_ID.AIR) {
      return true;
    }
  }
  return false;
}

/**
 * Terraria Mobile Smart Cursor for 360-degree mining (Pickaxe / Axe / General tool).
 * Scans breakable blocks within reach inside an angular cone around `(aimDirX, aimDirY)`,
 * selecting the nearest best-aligned tile so continuous holding digs smooth horizontal,
 * vertical, or diagonal tunnels and automatically advances to the next block once broken.
 */
export function selectSmartMineTile(input: SmartMineInput): SmartCursorSelection | null {
  const { world, playerBody, aimDirX, aimDirY, toolItem } = input;
  const reachTiles = input.reachTiles ?? INTERACTION_REACH_TILES;
  const tileSize = input.tileSize ?? TILE_SIZE;
  const coneHalfAngleRad = input.coneHalfAngleRad ?? DEFAULT_MINE_CONE_HALF_ANGLE_RAD;

  const dirLen = Math.hypot(aimDirX, aimDirY);
  if (!Number.isFinite(dirLen) || dirLen <= 0.0001) {
    return null;
  }
  const ux = aimDirX / dirLen;
  const uy = aimDirY / dirLen;

  const centerX = playerBody.x + playerBody.width * 0.5;
  const centerY = playerBody.y + playerBody.height * 0.5;
  const playerTx = Math.floor(centerX / tileSize);
  const headTy = Math.floor((playerBody.y + 1) / tileSize);
  const footTy = Math.floor((playerBody.y + playerBody.height - 1) / tileSize);
  const maxStep = Math.ceil(reachTiles) + 1;

  const minTx = Math.max(0, playerTx - maxStep);
  const maxTx = Math.min(world.width - 1, playerTx + maxStep);
  const minTy = Math.max(0, headTy - maxStep);
  const maxTy = Math.min(world.height - 1, footTy + maxStep);

  const isValidMineTarget = (tx: number, ty: number): boolean => {
    if (!world.inBounds(tx, ty)) {
      return false;
    }
    if (!isTileInReach(playerBody, tx, ty, reachTiles, tileSize)) {
      return false;
    }
    if (!canMineTile(world, tx, ty, 'fg')) {
      return false;
    }
    const fgId = world.getFg(tx, ty);
    if (isProtectedContainer(fgId)) {
      return false;
    }
    if (!validateToolForBlock(fgId, 'fg', toolItem).allowed) {
      return false;
    }
    if (input.canMineTileCheck && !input.canMineTileCheck(tx, ty)) {
      return false;
    }
    return true;
  };

  const axeMode = isAxeTool(toolItem);
  const minCos = Math.cos(coneHalfAngleRad);
  const isHorizontalAim = Math.abs(ux) >= 0.78 && Math.abs(uy) <= 0.62;
  const isVerticalDownAim = uy >= 0.78 && Math.abs(ux) <= 0.62;
  const isVerticalUpAim = uy <= -0.78 && Math.abs(ux) <= 0.62;
  const isDiagonalAim = !isHorizontalAim && !isVerticalDownAim && !isVerticalUpAim;

  let bestTreeTrunk: { tx: number; ty: number; score: number; distTiles: number; angleDiff: number } | null =
    null;
  let bestCone: { tx: number; ty: number; score: number; distTiles: number; angleDiff: number } | null =
    null;

  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      if (!isValidMineTarget(tx, ty)) {
        continue;
      }

      const tcx = (tx + 0.5) * tileSize;
      const tcy = (ty + 0.5) * tileSize;
      const vx = tcx - centerX;
      const vy = tcy - centerY;
      const distPx = Math.hypot(vx, vy);
      if (distPx <= 0.001) {
        continue;
      }

      const cosAngle = clampUnit((vx * ux + vy * uy) / distPx);
      const angleDiff = Math.acos(cosAngle);
      const distTiles = distPx / tileSize;

      // Axe specialization: prefer lowest reachable tree trunk inside an enlarged cone
      if (axeMode && isTreeTrunkBlock(world.getFg(tx, ty))) {
        if (cosAngle >= Math.cos(Math.min(Math.PI * 0.45, coneHalfAngleRad * 1.45))) {
          // Larger ty = lower trunk base; prefer lower base then closer distance
          const treeScore = -ty * 20 + distTiles * 1.2 + angleDiff * 1.8;
          if (!bestTreeTrunk || treeScore < bestTreeTrunk.score) {
            bestTreeTrunk = { tx, ty, score: treeScore, distTiles, angleDiff };
          }
        }
      }

      // Check angular cone alignment; also allow immediate adjacent corridor tiles for horizontal/diagonal tunneling
      const inStrictCone = cosAngle >= minCos;
      const inHorizontalCorridor =
        isHorizontalAim &&
        Math.sign(tx - playerTx) === Math.sign(ux) &&
        ty >= Math.min(headTy, footTy - 2) &&
        ty <= footTy &&
        Math.abs(tx - playerTx) <= Math.ceil(reachTiles);
      const inVerticalCorridor =
        ((isVerticalDownAim && ty > footTy) || (isVerticalUpAim && ty < headTy)) &&
        Math.abs(tx - playerTx) <= 1;

      if (!inStrictCone && !inHorizontalCorridor && !inVerticalCorridor) {
        continue;
      }

      let corridorBonus = 0;
      if (inHorizontalCorridor) {
        // Favor head -> torso -> foot cleanly at the nearest forward column
        const rowOffset = Math.max(0, ty - Math.min(headTy, footTy - 2));
        corridorBonus = 0.55 - rowOffset * 0.04;
      } else if (inVerticalCorridor) {
        corridorBonus = tx === playerTx ? 0.55 : 0.25;
      } else if (isDiagonalAim && cosAngle >= Math.cos(coneHalfAngleRad * 0.65)) {
        corridorBonus = 0.3;
      }

      const normalizedAngle = angleDiff / Math.max(0.05, coneHalfAngleRad);
      // Nearest block along aim direction wins; breaking it immediately advances to the next block
      const score = distTiles * 1.2 + normalizedAngle * 1.65 - corridorBonus;

      if (!bestCone || score < bestCone.score) {
        bestCone = { tx, ty, score, distTiles, angleDiff };
      }
    }
  }

  if (axeMode && bestTreeTrunk) {
    return {
      tx: bestTreeTrunk.tx,
      ty: bestTreeTrunk.ty,
      valid: true,
      kind: 'mine',
      distanceTiles: bestTreeTrunk.distTiles,
      angleDiffRad: bestTreeTrunk.angleDiff,
    };
  }

  if (bestCone) {
    return {
      tx: bestCone.tx,
      ty: bestCone.ty,
      valid: true,
      kind: 'mine',
      distanceTiles: bestCone.distTiles,
      angleDiffRad: bestCone.angleDiff,
    };
  }

  // Fallback ray-march along aim vector so grazing thin corner blocks within reach still snap cleanly
  const maxDistPx = reachTiles * tileSize;
  const stepPx = tileSize * 0.3;
  let lastTx = -1;
  let lastTy = -1;
  for (let dist = tileSize * 0.45; dist <= maxDistPx; dist += stepPx) {
    const tx = Math.floor((centerX + ux * dist) / tileSize);
    const ty = Math.floor((centerY + uy * dist) / tileSize);
    if (tx === lastTx && ty === lastTy) {
      continue;
    }
    lastTx = tx;
    lastTy = ty;
    if (isValidMineTarget(tx, ty)) {
      return {
        tx,
        ty,
        valid: true,
        kind: 'mine',
        distanceTiles: dist / tileSize,
        angleDiffRad: 0,
      };
    }
  }

  return null;
}

/**
 * Terraria Mobile Smart Cursor for 360-degree block placement (`KOY` hold-drag).
 * Selects the best empty, supported (adjacent solid block or background wall for foreground),
 * non-overlapping tile within reach along `(aimDirX, aimDirY)`.
 */
export function selectSmartPlaceTile(input: SmartPlaceInput): SmartCursorSelection | null {
  const { world, playerBody, aimDirX, aimDirY, placeBlockId, placeLayer } = input;
  const reachTiles = input.reachTiles ?? INTERACTION_REACH_TILES;
  const tileSize = input.tileSize ?? TILE_SIZE;
  const coneHalfAngleRad = input.coneHalfAngleRad ?? DEFAULT_PLACE_CONE_HALF_ANGLE_RAD;

  const dirLen = Math.hypot(aimDirX, aimDirY);
  if (!Number.isFinite(dirLen) || dirLen <= 0.0001) {
    return null;
  }
  const ux = aimDirX / dirLen;
  const uy = aimDirY / dirLen;
  const minCos = Math.cos(coneHalfAngleRad);

  const centerX = playerBody.x + playerBody.width * 0.5;
  const centerY = playerBody.y + playerBody.height * 0.5;
  const playerTx = Math.floor(centerX / tileSize);
  const headTy = Math.floor((playerBody.y + 1) / tileSize);
  const footTy = Math.floor((playerBody.y + playerBody.height - 1) / tileSize);
  const maxStep = Math.ceil(reachTiles) + 1;

  const minTx = Math.max(0, playerTx - maxStep);
  const maxTx = Math.min(world.width - 1, playerTx + maxStep);
  const minTy = Math.max(0, headTy - maxStep);
  const maxTy = Math.min(world.height - 1, footTy + maxStep);

  let best: { tx: number; ty: number; score: number; distTiles: number; angleDiff: number } | null =
    null;

  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      if (!world.inBounds(tx, ty)) {
        continue;
      }
      if (!isTileInReach(playerBody, tx, ty, reachTiles, tileSize)) {
        continue;
      }
      if (!canPlaceBlock(world, playerBody, tx, ty, placeBlockId, placeLayer, tileSize)) {
        continue;
      }
      if (placeLayer === 'fg' && !hasBlockPlacementSupport(world, tx, ty)) {
        continue;
      }
      if (input.isTilePlaceableCheck && !input.isTilePlaceableCheck(tx, ty)) {
        continue;
      }

      const tcx = (tx + 0.5) * tileSize;
      const tcy = (ty + 0.5) * tileSize;
      const vx = tcx - centerX;
      const vy = tcy - centerY;
      const distPx = Math.hypot(vx, vy);
      if (distPx <= 0.001) {
        continue;
      }

      const cosAngle = clampUnit((vx * ux + vy * uy) / distPx);
      if (cosAngle < minCos) {
        continue;
      }

      const angleDiff = Math.acos(cosAngle);
      const distTiles = distPx / tileSize;
      const normalizedAngle = angleDiff / Math.max(0.05, coneHalfAngleRad);
      // Tight alignment with aim vector + closest reachable cell for smooth bridging & walling
      const score = distTiles * 0.95 + normalizedAngle * 2.15;

      if (!best || score < best.score) {
        best = { tx, ty, score, distTiles, angleDiff };
      }
    }
  }

  if (!best) {
    return null;
  }

  return {
    tx: best.tx,
    ty: best.ty,
    valid: true,
    kind: 'place',
    distanceTiles: best.distTiles,
    angleDiffRad: best.angleDiff,
  };
}

/**
 * Projects a fallback target tile along `(aimDirX, aimDirY)` within reach
 * (used when Smart Cursor is disabled or when drawing an invalid-target preview box).
 */
export function resolveAimRayTile(
  world: WorldData,
  playerBody: PlayerAabb,
  aimDirX: number,
  aimDirY: number,
  reachTiles: number = INTERACTION_REACH_TILES,
  tileSize: number = TILE_SIZE,
  preferredDistanceTiles: number = 2.1
): { readonly tx: number; readonly ty: number } {
  const centerX = playerBody.x + playerBody.width * 0.5;
  const centerY = playerBody.y + playerBody.height * 0.5;
  const dirLen = Math.hypot(aimDirX, aimDirY);
  const ux = dirLen > 0.0001 ? aimDirX / dirLen : 1;
  const uy = dirLen > 0.0001 ? aimDirY / dirLen : 0;
  const distTiles = Math.max(1, Math.min(reachTiles * 0.85, preferredDistanceTiles));
  const rawTx = Math.floor((centerX + ux * distTiles * tileSize) / tileSize);
  const rawTy = Math.floor((centerY + uy * distTiles * tileSize) / tileSize);
  return {
    tx: Math.max(0, Math.min(world.width - 1, rawTx)),
    ty: Math.max(0, Math.min(world.height - 1, rawTy)),
  };
}
