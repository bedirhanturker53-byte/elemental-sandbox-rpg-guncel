import { BLOCK_ID } from '../data/BlockRegistry';
import type { ItemData } from '../data/types';
import { TILE_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';
import { isTreeTrunkBlock } from './treeLogic';
import {
  canMineTile,
  INTERACTION_REACH_TILES,
  isTileInReach,
  validateToolForBlock,
  type PlayerAabb,
} from './worldInteractionLogic';

export type SmartCursorMode =
  | 'pickaxe_tunnel'
  | 'pickaxe_diagonal'
  | 'pickaxe_down'
  | 'pickaxe_up'
  | 'axe_tree';

export interface SmartCursorInput {
  readonly world: WorldData;
  readonly playerBody: PlayerAabb;
  readonly aimWorldX: number;
  readonly aimWorldY: number;
  readonly toolItem: ItemData | undefined;
  readonly reachTiles?: number;
  readonly tileSize?: number;
}

export interface SmartCursorTarget {
  readonly tx: number;
  readonly ty: number;
  readonly mode: SmartCursorMode;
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
  return item.toolRole === 'axe' || (item.toolRole !== 'pickaxe' && item.axePower !== undefined && item.axePower > 0);
}

function isPickaxeTool(item: ItemData | undefined): boolean {
  if (!item || isAxeTool(item)) {
    return false;
  }
  return item.toolRole === 'pickaxe' || (item.miningPower !== undefined && item.miningPower > 0);
}

/**
 * Pure Terraria-style Smart Cursor target selector (v2.5.1).
 * - Pickaxe: carves a 3-tile-tall horizontal tunnel (head -> torso -> foot), diagonal staircase,
 *   vertical shaft, or upward ceiling corridor along the aim direction, with ray-march fallback
 *   onto walls/ores in open caves.
 * - Axe: targets the lowest reachable tree trunk base (all 4 tree species) within reach so
 *   continuous hold-to-chop fells trees cleanly.
 * Strictly enforces tool/block compatibility and Euclidean reachTiles.
 */
export function selectSmartCursorTile(input: SmartCursorInput): SmartCursorTarget | null {
  const { world, playerBody, aimWorldX, aimWorldY, toolItem } = input;
  const reachTiles = input.reachTiles ?? INTERACTION_REACH_TILES;
  const tileSize = input.tileSize ?? TILE_SIZE;

  const pickaxe = isPickaxeTool(toolItem);
  const axe = !pickaxe && isAxeTool(toolItem);
  if (!pickaxe && !axe) {
    return null;
  }

  const centerX = playerBody.x + playerBody.width * 0.5;
  const centerY = playerBody.y + playerBody.height * 0.5;
  const playerTx = Math.floor(centerX / tileSize);
  const headTy = Math.floor((playerBody.y + 1) / tileSize);
  const footTy = Math.floor((playerBody.y + playerBody.height - 1) / tileSize);
  const dx = aimWorldX - centerX;
  const dy = aimWorldY - centerY;
  const maxStep = Math.ceil(reachTiles);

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
    return validateToolForBlock(fgId, 'fg', toolItem).allowed;
  };

  // --- AXE SMART CURSOR: lowest reachable trunk base (prefers aimed side) ---
  if (axe) {
    const aimDirX = Math.abs(dx) > 6 ? (dx >= 0 ? 1 : -1) : 0;
    const minTx = Math.max(0, playerTx - maxStep);
    const maxTx = Math.min(world.width - 1, playerTx + maxStep);
    const minTy = Math.max(0, headTy - maxStep);
    const maxTy = Math.min(world.height - 1, footTy + maxStep);

    let bestPreferred: { tx: number; ty: number; score: number } | null = null;
    let bestAny: { tx: number; ty: number; score: number } | null = null;

    for (let ty = maxTy; ty >= minTy; ty -= 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        const fgId = world.getFg(tx, ty);
        if (!isTreeTrunkBlock(fgId)) {
          continue;
        }
        if (!isValidMineTarget(tx, ty)) {
          continue;
        }
        const tileWorldX = (tx + 0.5) * tileSize;
        const tileWorldY = (ty + 0.5) * tileSize;
        const distToAim = Math.hypot(tileWorldX - aimWorldX, tileWorldY - aimWorldY);
        // Primary priority: lower Y (larger ty = trunk base), secondary: closer to aim cursor
        const score = ty * 10000 - distToAim;

        if (!bestAny || score > bestAny.score) {
          bestAny = { tx, ty, score };
        }
        if (aimDirX === 0 || Math.sign(tx - playerTx) === aimDirX || tx === playerTx) {
          if (!bestPreferred || score > bestPreferred.score) {
            bestPreferred = { tx, ty, score };
          }
        }
      }
    }

    const chosen = bestPreferred ?? bestAny;
    return chosen ? { tx: chosen.tx, ty: chosen.ty, mode: 'axe_tree' } : null;
  }

  // --- PICKAXE SMART CURSOR ---
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const dirX = dx >= 0 ? 1 : -1;
  const tunnelTopTy = Math.min(headTy, footTy - 2);
  const tunnelRows: readonly number[] = [tunnelTopTy, footTy - 1, footTy];

  // 1. Horizontal 3-tile-tall tunnel (head -> torso -> foot)
  if (absDx >= absDy * 1.45 || (absDx < 4 && absDy < 4)) {
    for (let step = 1; step <= maxStep; step += 1) {
      const tx = playerTx + dirX * step;
      for (let r = 0; r < tunnelRows.length; r += 1) {
        const ty = tunnelRows[r];
        if (isValidMineTarget(tx, ty)) {
          return { tx, ty, mode: 'pickaxe_tunnel' };
        }
      }
    }
  } else if (dy > 0 && absDy >= absDx * 1.8) {
    // 2. Straight downward 2-tile-wide mining shaft
    const cols: readonly number[] = [playerTx, playerTx + dirX, playerTx - dirX];
    for (let step = 1; step <= maxStep; step += 1) {
      const ty = footTy + step;
      for (let c = 0; c < cols.length; c += 1) {
        const tx = cols[c];
        if (isValidMineTarget(tx, ty)) {
          return { tx, ty, mode: 'pickaxe_down' };
        }
      }
    }
  } else if (dy > 0) {
    // 3. Diagonal downward staircase (v3.6.2: 4-tile vertical clearance per step so 2.75-tile player never hits head)
    for (let step = 1; step <= maxStep; step += 1) {
      const tx = playerTx + dirX * step;
      const baseTy = footTy + step;
      const diagRows: readonly number[] = [baseTy - 3, baseTy - 2, baseTy - 1, baseTy];
      for (let r = 0; r < diagRows.length; r += 1) {
        const ty = diagRows[r];
        if (isValidMineTarget(tx, ty)) {
          return { tx, ty, mode: 'pickaxe_diagonal' };
        }
      }
    }
    if (isValidMineTarget(playerTx, footTy + 1)) {
      return { tx: playerTx, ty: footTy + 1, mode: 'pickaxe_diagonal' };
    }
  } else if (absDy >= absDx * 1.8) {
    // 4a. Straight upward 2-tile-wide ceiling shaft
    const cols: readonly number[] = [playerTx, playerTx + dirX, playerTx - dirX];
    for (let step = 1; step <= maxStep; step += 1) {
      const ty = headTy - step;
      for (let c = 0; c < cols.length; c += 1) {
        const tx = cols[c];
        if (isValidMineTarget(tx, ty)) {
          return { tx, ty, mode: 'pickaxe_up' };
        }
      }
    }
  } else {
    // 4b. Diagonal upward staircase (v3.6.2: clear immediate overhead + 4-tile vertical column per step)
    if (isValidMineTarget(playerTx, headTy - 1)) {
      return { tx: playerTx, ty: headTy - 1, mode: 'pickaxe_up' };
    }
    for (let step = 1; step <= maxStep; step += 1) {
      const tx = playerTx + dirX * step;
      const topTy = headTy - step;
      const diagUpRows: readonly number[] = [topTy, topTy + 1, topTy + 2, topTy + 3];
      for (let r = 0; r < diagUpRows.length; r += 1) {
        const ty = diagUpRows[r];
        if (ty <= footTy && isValidMineTarget(tx, ty)) {
          return { tx, ty, mode: 'pickaxe_up' };
        }
      }
    }
  }

  // Fallback ray-march toward aim cursor so open-cave ore veins / distant walls within reach snap cleanly
  const aimLen = Math.hypot(dx, dy);
  if (aimLen > 1) {
    const ux = dx / aimLen;
    const uy = dy / aimLen;
    const maxDistPx = reachTiles * tileSize;
    const stepPx = tileSize * 0.35;
    let lastTx = -1;
    let lastTy = -1;
    for (let dist = tileSize * 0.6; dist <= maxDistPx; dist += stepPx) {
      const wx = centerX + ux * dist;
      const wy = centerY + uy * dist;
      const tx = Math.floor(wx / tileSize);
      const ty = Math.floor(wy / tileSize);
      if (tx === lastTx && ty === lastTy) {
        continue;
      }
      lastTx = tx;
      lastTy = ty;
      if (isValidMineTarget(tx, ty)) {
        const fallbackMode: SmartCursorMode =
          absDx >= absDy * 1.45
            ? 'pickaxe_tunnel'
            : dy > 0
              ? absDy >= absDx * 1.8
                ? 'pickaxe_down'
                : 'pickaxe_diagonal'
              : 'pickaxe_up';
        return { tx, ty, mode: fallbackMode };
      }
    }
  }

  return null;
}
