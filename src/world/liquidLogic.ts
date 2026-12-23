import { BLOCK_ID } from '../data/BlockRegistry';
import type { BucketContents } from '../data/types';
import { MAX_LIQUID_LEVEL, type WorldData } from './WorldData';

export const LIQUID_TICK_INTERVAL_MS = 80;
export const LIQUID_MAX_STEPS_PER_TICK = 64;
export const LIQUID_MAX_LATERAL_SEEK = 12;

export interface LiquidTileChange {
  readonly x: number;
  readonly y: number;
  readonly oldId: number;
  readonly newId: number;
  readonly oldLevel?: number;
  readonly newLevel?: number;
}

export interface LiquidStepResult {
  readonly processedCount: number;
  readonly changedTiles: readonly LiquidTileChange[];
  readonly obsidianFormed: readonly { readonly x: number; readonly y: number }[];
}

export interface BucketUseResult {
  readonly ok: boolean;
  readonly action?: 'scooped_water' | 'scooped_lava' | 'placed_water' | 'placed_lava';
  readonly nextBucketItemId?: 'iron_bucket' | 'water_bucket' | 'lava_bucket';
  readonly changedTiles: readonly LiquidTileChange[];
  readonly obsidianFormed: readonly { readonly x: number; readonly y: number }[];
  readonly reason?: string;
}

const ORTHOGONAL_DIRS: readonly (readonly [number, number])[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

export function isLiquidBlock(blockId: number): boolean {
  return blockId === BLOCK_ID.WATER || blockId === BLOCK_ID.LAVA;
}

export function encodeLiquidKey(x: number, y: number, worldWidth: number): number {
  return y * worldWidth + x;
}

export function decodeLiquidKey(
  key: number,
  worldWidth: number
): { readonly x: number; readonly y: number } {
  const y = Math.floor(key / worldWidth);
  const x = key - y * worldWidth;
  return { x, y };
}

export function enqueueLiquidNeighbors(
  world: WorldData,
  activeQueue: Set<number>,
  cx: number,
  cy: number,
  radius = 2
): void {
  const w = world.width;
  const h = world.height;
  const safeRadius = Math.max(1, Math.floor(radius));
  for (let dy = -safeRadius; dy <= safeRadius; dy += 1) {
    const ny = cy + dy;
    if (ny < 0 || ny >= h) {
      continue;
    }
    for (let dx = -safeRadius; dx <= safeRadius; dx += 1) {
      const nx = cx + dx;
      if (nx < 0 || nx >= w) {
        continue;
      }
      const fg = world.getFg(nx, ny);
      if (isLiquidBlock(fg)) {
        if (world.getLiquidLevel(nx, ny) <= 0) {
          world.setLiquidLevel(nx, ny, MAX_LIQUID_LEVEL);
        }
        activeQueue.add(encodeLiquidKey(nx, ny, w));
      }
    }
  }
}

function enqueueTileIfLiquid(
  world: WorldData,
  activeQueue: Set<number>,
  x: number,
  y: number
): void {
  if (!world.inBounds(x, y)) {
    return;
  }
  const fg = world.getFg(x, y);
  if (isLiquidBlock(fg) && world.getLiquidLevel(x, y) > 0) {
    activeQueue.add(encodeLiquidKey(x, y, world.width));
  }
}

/**
 * When a liquid tile's level drops (e.g. 3 -> 2), walks across any adjacent equal-level
 * plateau up to LIQUID_MAX_LATERAL_SEEK tiles on both sides and wakes the first strictly
 * higher tile (>= baseLevel + 2) so distant pool levels equalize completely with zero
 * staircase residue and zero infinite oscillation.
 */
function enqueuePlateauHighNeighbors(
  world: WorldData,
  activeQueue: Set<number>,
  x: number,
  y: number,
  liquidId: number
): void {
  const fg = world.getFg(x, y);
  const baseLevel = fg === liquidId ? world.getLiquidLevel(x, y) : fg === BLOCK_ID.AIR ? 0 : -1;
  if (baseLevel < 0) {
    return;
  }

  for (const dir of [-1, 1] as const) {
    for (let step = 1; step <= LIQUID_MAX_LATERAL_SEEK; step += 1) {
      const tx = x + dir * step;
      if (tx < 0 || tx >= world.width) {
        break;
      }
      const lvl = getEffectiveLiquidLevel(world, tx, y, liquidId);
      if (lvl < 0 || lvl < baseLevel) {
        break;
      }
      if (lvl > baseLevel) {
        activeQueue.add(encodeLiquidKey(tx, y, world.width));
        break;
      }
    }
  }
}

/**
 * Chain-wakes source (if liquid remains), target, and source's up/left/right neighbors
 * plus immediate neighbors around target and any higher plateau tiles so lake breaches
 * cascade smoothly and equalize completely across entire basins.
 */
function enqueueFlowWakeup(
  world: WorldData,
  activeQueue: Set<number>,
  srcX: number,
  srcY: number,
  dstX: number,
  dstY: number,
  liquidId: number
): void {
  enqueueTileIfLiquid(world, activeQueue, dstX, dstY);
  enqueueTileIfLiquid(world, activeQueue, srcX, srcY);
  enqueueTileIfLiquid(world, activeQueue, srcX, srcY - 1);
  enqueueTileIfLiquid(world, activeQueue, srcX - 1, srcY);
  enqueueTileIfLiquid(world, activeQueue, srcX + 1, srcY);
  enqueueLiquidNeighbors(world, activeQueue, srcX, srcY, 1);
  enqueueLiquidNeighbors(world, activeQueue, dstX, dstY, 1);
  enqueuePlateauHighNeighbors(world, activeQueue, srcX, srcY, liquidId);
  enqueuePlateauHighNeighbors(world, activeQueue, dstX, dstY, liquidId);
}

function getEffectiveLiquidLevel(world: WorldData, x: number, y: number, expectedId: number): number {
  const fg = world.getFg(x, y);
  if (fg === BLOCK_ID.AIR) {
    return 0;
  }
  if (fg === expectedId) {
    return world.getLiquidLevel(x, y);
  }
  return -1; // Blocked (solid or opposite liquid)
}

function canDrainDownAt(world: WorldData, x: number, y: number, liquidId: number): boolean {
  if (y + 1 >= world.height) {
    return false;
  }
  const belowId = world.getFg(x, y + 1);
  if (belowId === BLOCK_ID.AIR) {
    return true;
  }
  if (belowId === liquidId && world.getLiquidLevel(x, y + 1) < MAX_LIQUID_LEVEL) {
    return true;
  }
  return false;
}

/**
 * Checks whether a tile with level === srcLevel - 1 in direction `dir` leads toward
 * either a lower drop-off or a strictly lower basin tile (<= srcLevel - 2) within
 * LIQUID_MAX_LATERAL_SEEK tiles, allowing smooth horizontal leveling without oscillation.
 */
function hasGradientOrDropInDirection(
  world: WorldData,
  startX: number,
  y: number,
  dir: -1 | 1,
  liquidId: number,
  srcLevel: number
): number {
  const neighborLevel = srcLevel - 1;
  for (let step = 1; step <= LIQUID_MAX_LATERAL_SEEK; step += 1) {
    const tx = startX + dir * step;
    if (tx < 0 || tx >= world.width) {
      return 0;
    }
    const lvl = getEffectiveLiquidLevel(world, tx, y, liquidId);
    if (lvl < 0 || lvl > neighborLevel) {
      return 0;
    }
    if (canDrainDownAt(world, tx, y, liquidId)) {
      return step;
    }
    if (lvl <= srcLevel - 2) {
      return step;
    }
  }
  return 0;
}

function tryConvertWaterLavaContact(
  world: WorldData,
  x: number,
  y: number,
  liquidId: number,
  activeQueue: Set<number>,
  changedTiles: LiquidTileChange[],
  obsidianFormed: { readonly x: number; readonly y: number }[]
): boolean {
  let converted = false;
  if (liquidId === BLOCK_ID.LAVA) {
    for (const [dx, dy] of ORTHOGONAL_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (
        world.inBounds(nx, ny) &&
        world.getFg(nx, ny) === BLOCK_ID.WATER &&
        world.getLiquidLevel(nx, ny) > 0
      ) {
        const oldLevel = world.getLiquidLevel(x, y);
        world.setFg(x, y, BLOCK_ID.OBSIDIAN, 0);
        changedTiles.push({
          x,
          y,
          oldId: BLOCK_ID.LAVA,
          newId: BLOCK_ID.OBSIDIAN,
          oldLevel,
          newLevel: 0,
        });
        obsidianFormed.push({ x, y });
        enqueueLiquidNeighbors(world, activeQueue, x, y);
        return true;
      }
    }
    return false;
  }

  if (liquidId === BLOCK_ID.WATER) {
    for (const [dx, dy] of ORTHOGONAL_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (
        world.inBounds(nx, ny) &&
        world.getFg(nx, ny) === BLOCK_ID.LAVA &&
        world.getLiquidLevel(nx, ny) > 0
      ) {
        const oldLevel = world.getLiquidLevel(nx, ny);
        world.setFg(nx, ny, BLOCK_ID.OBSIDIAN, 0);
        changedTiles.push({
          x: nx,
          y: ny,
          oldId: BLOCK_ID.LAVA,
          newId: BLOCK_ID.OBSIDIAN,
          oldLevel,
          newLevel: 0,
        });
        obsidianFormed.push({ x: nx, y: ny });
        enqueueLiquidNeighbors(world, activeQueue, nx, ny);
        converted = true;
      }
    }
  }
  return converted;
}

function setLiquidTileLevel(
  world: WorldData,
  x: number,
  y: number,
  liquidId: number,
  nextLevel: number,
  changedTiles: LiquidTileChange[]
): void {
  const oldId = world.getFg(x, y);
  const oldLevel = world.getLiquidLevel(x, y);
  const clamped = Math.max(0, Math.min(MAX_LIQUID_LEVEL, Math.floor(nextLevel)));
  const newId = clamped > 0 ? liquidId : BLOCK_ID.AIR;
  if (oldId === newId && oldLevel === clamped) {
    return;
  }
  world.setFg(x, y, newId, clamped);
  changedTiles.push({
    x,
    y,
    oldId,
    newId,
    oldLevel,
    newLevel: clamped,
  });
}

function shouldSpillUnitIntoNeighbor(
  world: WorldData,
  x: number,
  y: number,
  dir: -1 | 1,
  id: number,
  srcLevel: number,
  neighborLvl: number
): boolean {
  if (neighborLvl < 0 || srcLevel - neighborLvl !== 1) {
    return false;
  }
  const nx = x + dir;
  // Never leave even a thin 1-unit liquid stream hanging over a cliff edge
  if (neighborLvl === 0 && (srcLevel >= 2 || canDrainDownAt(world, nx, y, id))) {
    return true;
  }
  return hasGradientOrDropInDirection(world, x, y, dir, id, srcLevel) > 0;
}

function hasAnyValidLiquidMove(world: WorldData, x: number, y: number, id: number, srcLevel: number): boolean {
  if (canDrainDownAt(world, x, y, id)) {
    return true;
  }
  const leftLvl = x > 0 ? getEffectiveLiquidLevel(world, x - 1, y, id) : -1;
  const rightLvl = x + 1 < world.width ? getEffectiveLiquidLevel(world, x + 1, y, id) : -1;
  if (leftLvl >= 0 && srcLevel - leftLvl >= 2) {
    return true;
  }
  if (rightLvl >= 0 && srcLevel - rightLvl >= 2) {
    return true;
  }
  if (shouldSpillUnitIntoNeighbor(world, x, y, -1, id, srcLevel, leftLvl)) {
    return true;
  }
  if (shouldSpillUnitIntoNeighbor(world, x, y, 1, id, srcLevel, rightLvl)) {
    return true;
  }
  return false;
}

/**
 * Pure, deterministic, bounded local volumetric (0..8) liquid simulation step.
 * - Processes ONLY tiles in activeQueue (0 CPU when empty/settled).
 * - Preserves exact total liquid volume (zero duplication).
 * - Flows downward first, then equalizes horizontally to flat pools (<= 1 level delta).
 * - Moves lava at half cadence (even ticks only) and converts Water+Lava contact to Obsidian.
 */
export function stepLocalLiquidSimulation(
  world: WorldData,
  activeQueue: Set<number>,
  maxSteps = LIQUID_MAX_STEPS_PER_TICK,
  tickParity = 0
): LiquidStepResult {
  if (activeQueue.size === 0 || maxSteps <= 0) {
    return {
      processedCount: 0,
      changedTiles: [],
      obsidianFormed: [],
    };
  }

  const changedTiles: LiquidTileChange[] = [];
  const obsidianFormed: { readonly x: number; readonly y: number }[] = [];
  const deferredKeys: number[] = [];
  const batchKeys: number[] = [];

  for (const key of activeQueue) {
    batchKeys.push(key);
    activeQueue.delete(key);
    if (batchKeys.length >= maxSteps) {
      break;
    }
  }

  let processedCount = 0;

  for (const key of batchKeys) {
    processedCount += 1;
    const { x, y } = decodeLiquidKey(key, world.width);
    if (!world.inBounds(x, y)) {
      continue;
    }

    const id = world.getFg(x, y);
    if (!isLiquidBlock(id)) {
      continue;
    }

    let srcLevel = world.getLiquidLevel(x, y);
    if (srcLevel <= 0) {
      setLiquidTileLevel(world, x, y, id, 0, changedTiles);
      continue;
    }

    // 1. Immediate Water <-> Lava orthogonal contact -> Obsidian
    if (tryConvertWaterLavaContact(world, x, y, id, activeQueue, changedTiles, obsidianFormed)) {
      continue;
    }

    // Check if any move is possible; if fully settled, drop from queue (0 CPU at rest)
    if (!hasAnyValidLiquidMove(world, x, y, id, srcLevel)) {
      continue;
    }

    // Lava flows at half cadence (even ticks only); defer active lava tiles on odd ticks
    if (id === BLOCK_ID.LAVA && (tickParity & 1) === 1) {
      deferredKeys.push(key);
      continue;
    }

    // 2. Gravity: downward volume transfer first
    if (canDrainDownAt(world, x, y, id)) {
      const ny = y + 1;
      const belowId = world.getFg(x, ny);
      const belowLvl = belowId === id ? world.getLiquidLevel(x, ny) : 0;
      const transfer = Math.min(srcLevel, MAX_LIQUID_LEVEL - belowLvl);
      if (transfer > 0) {
        const nextSrc = srcLevel - transfer;
        const nextBelow = belowLvl + transfer;
        setLiquidTileLevel(world, x, y, id, nextSrc, changedTiles);
        setLiquidTileLevel(world, x, ny, id, nextBelow, changedTiles);
        if (!tryConvertWaterLavaContact(world, x, ny, id, activeQueue, changedTiles, obsidianFormed)) {
          enqueueFlowWakeup(world, activeQueue, x, y, x, ny, id);
        } else {
          enqueueLiquidNeighbors(world, activeQueue, x, y, 1);
        }
        srcLevel = nextSrc;
        // If source emptied or below still has room, wait for next tick before lateral spread
        if (srcLevel <= 0 || nextBelow < MAX_LIQUID_LEVEL) {
          continue;
        }
      }
    }

    // 3. Horizontal leveling (mass-conserving equalization, zero vertical walls)
    const leftLvl = x > 0 ? getEffectiveLiquidLevel(world, x - 1, y, id) : -1;
    const rightLvl = x + 1 < world.width ? getEffectiveLiquidLevel(world, x + 1, y, id) : -1;
    const leftDiff = leftLvl >= 0 ? srcLevel - leftLvl : 0;
    const rightDiff = rightLvl >= 0 ? srcLevel - rightLvl : 0;

    // Case A: Both sides strictly lower with diff >= 2 -> balanced 3-way equalization
    if (leftDiff >= 2 && rightDiff >= 2) {
      const avg = Math.floor((srcLevel + leftLvl + rightLvl) / 3);
      let toLeft = Math.max(0, avg - leftLvl);
      let toRight = Math.max(0, avg - rightLvl);
      if (toLeft === 0 && toRight === 0) {
        if (leftDiff > rightDiff) {
          toLeft = 1;
        } else if (rightDiff > leftDiff) {
          toRight = 1;
        } else if (((x + y + tickParity) & 1) === 0) {
          toLeft = 1;
        } else {
          toRight = 1;
        }
      }
      if (toLeft + toRight > srcLevel) {
        toLeft = Math.min(toLeft, Math.floor(srcLevel / 2));
        toRight = Math.min(toRight, srcLevel - toLeft);
      }
      const nextSrc = srcLevel - toLeft - toRight;
      setLiquidTileLevel(world, x, y, id, nextSrc, changedTiles);
      if (toLeft > 0) {
        setLiquidTileLevel(world, x - 1, y, id, leftLvl + toLeft, changedTiles);
        if (!tryConvertWaterLavaContact(world, x - 1, y, id, activeQueue, changedTiles, obsidianFormed)) {
          enqueueFlowWakeup(world, activeQueue, x, y, x - 1, y, id);
        }
      }
      if (toRight > 0) {
        setLiquidTileLevel(world, x + 1, y, id, rightLvl + toRight, changedTiles);
        if (!tryConvertWaterLavaContact(world, x + 1, y, id, activeQueue, changedTiles, obsidianFormed)) {
          enqueueFlowWakeup(world, activeQueue, x, y, x + 1, y, id);
        }
      }
      continue;
    }

    // Case B: One side has diff >= 2 -> equalize half the difference to lower neighbor
    if (leftDiff >= 2 || rightDiff >= 2) {
      const dir: -1 | 1 = leftDiff >= rightDiff ? -1 : 1;
      const nx = x + dir;
      const neighborLvl = dir === -1 ? leftLvl : rightLvl;
      const diff = srcLevel - neighborLvl;
      const transfer = Math.max(1, Math.floor(diff / 2));
      setLiquidTileLevel(world, x, y, id, srcLevel - transfer, changedTiles);
      setLiquidTileLevel(world, nx, y, id, neighborLvl + transfer, changedTiles);
      if (!tryConvertWaterLavaContact(world, nx, y, id, activeQueue, changedTiles, obsidianFormed)) {
        enqueueFlowWakeup(world, activeQueue, x, y, nx, y, id);
      } else {
        enqueueLiquidNeighbors(world, activeQueue, x, y, 1);
      }
      continue;
    }

    // Case C: diff === 1 -> spill 1 unit into cliff edge, air when srcLevel >= 2, or <= srcLevel - 2 basin gradient
    const leftCanSpill = shouldSpillUnitIntoNeighbor(world, x, y, -1, id, srcLevel, leftLvl);
    const rightCanSpill = shouldSpillUnitIntoNeighbor(world, x, y, 1, id, srcLevel, rightLvl);
    const leftGradDist = leftCanSpill
      ? Math.max(1, hasGradientOrDropInDirection(world, x, y, -1, id, srcLevel))
      : 0;
    const rightGradDist = rightCanSpill
      ? Math.max(1, hasGradientOrDropInDirection(world, x, y, 1, id, srcLevel))
      : 0;

    if (leftGradDist > 0 || rightGradDist > 0) {
      let dir: -1 | 1;
      if (leftGradDist > 0 && rightGradDist === 0) {
        dir = -1;
      } else if (rightGradDist > 0 && leftGradDist === 0) {
        dir = 1;
      } else if (leftGradDist < rightGradDist) {
        dir = -1;
      } else if (rightGradDist < leftGradDist) {
        dir = 1;
      } else {
        dir = ((x + y + tickParity) & 1) === 0 ? -1 : 1;
      }
      const nx = x + dir;
      const neighborLvl = dir === -1 ? leftLvl : rightLvl;
      setLiquidTileLevel(world, x, y, id, srcLevel - 1, changedTiles);
      setLiquidTileLevel(world, nx, y, id, neighborLvl + 1, changedTiles);
      if (!tryConvertWaterLavaContact(world, nx, y, id, activeQueue, changedTiles, obsidianFormed)) {
        enqueueFlowWakeup(world, activeQueue, x, y, nx, y, id);
      } else {
        enqueueLiquidNeighbors(world, activeQueue, x, y, 1);
      }
    }
  }

  for (const deferredKey of deferredKeys) {
    activeQueue.add(deferredKey);
  }

  return {
    processedCount,
    changedTiles,
    obsidianFormed,
  };
}

/**
 * Scoops WATER/LAVA (any level >= 1) with an empty iron bucket or pours a full bucket (level = 8)
 * onto AIR or an underfilled matching liquid tile. Forms OBSIDIAN immediately on Water+Lava contact.
 */
export function useBucketOnTile(
  world: WorldData,
  tileX: number,
  tileY: number,
  bucketContents: BucketContents,
  activeQueue?: Set<number>
): BucketUseResult {
  if (!world.inBounds(tileX, tileY)) {
    return {
      ok: false,
      changedTiles: [],
      obsidianFormed: [],
      reason: 'Hedef karo dünya sınırları dışında.',
    };
  }

  const currentId = world.getFg(tileX, tileY);
  const currentLevel = world.getLiquidLevel(tileX, tileY);
  const changedTiles: LiquidTileChange[] = [];
  const obsidianFormed: { readonly x: number; readonly y: number }[] = [];
  const queue = activeQueue ?? new Set<number>();

  if (bucketContents === 'empty') {
    if (currentId === BLOCK_ID.WATER && currentLevel >= 1) {
      world.setFg(tileX, tileY, BLOCK_ID.AIR, 0);
      changedTiles.push({
        x: tileX,
        y: tileY,
        oldId: BLOCK_ID.WATER,
        newId: BLOCK_ID.AIR,
        oldLevel: currentLevel,
        newLevel: 0,
      });
      enqueueLiquidNeighbors(world, queue, tileX, tileY);
      return {
        ok: true,
        action: 'scooped_water',
        nextBucketItemId: 'water_bucket',
        changedTiles,
        obsidianFormed,
      };
    }

    if (currentId === BLOCK_ID.LAVA && currentLevel >= 1) {
      world.setFg(tileX, tileY, BLOCK_ID.AIR, 0);
      changedTiles.push({
        x: tileX,
        y: tileY,
        oldId: BLOCK_ID.LAVA,
        newId: BLOCK_ID.AIR,
        oldLevel: currentLevel,
        newLevel: 0,
      });
      enqueueLiquidNeighbors(world, queue, tileX, tileY);
      return {
        ok: true,
        action: 'scooped_lava',
        nextBucketItemId: 'lava_bucket',
        changedTiles,
        obsidianFormed,
      };
    }

    return {
      ok: false,
      changedTiles: [],
      obsidianFormed: [],
      reason: 'Boş kova yalnızca Su veya Lav karolarından doldurulabilir.',
    };
  }

  const placedBlockId = bucketContents === 'water' ? BLOCK_ID.WATER : BLOCK_ID.LAVA;
  const canPourHere =
    currentId === BLOCK_ID.AIR ||
    (currentId === placedBlockId && currentLevel < MAX_LIQUID_LEVEL);

  if (!canPourHere) {
    return {
      ok: false,
      changedTiles: [],
      obsidianFormed: [],
      reason: 'Sıvı yalnızca boş veya eksik dolu sıvı karosuna dökülebilir.',
    };
  }

  world.setFg(tileX, tileY, placedBlockId, MAX_LIQUID_LEVEL);
  changedTiles.push({
    x: tileX,
    y: tileY,
    oldId: currentId,
    newId: placedBlockId,
    oldLevel: currentLevel,
    newLevel: MAX_LIQUID_LEVEL,
  });

  const formedNow = tryConvertWaterLavaContact(
    world,
    tileX,
    tileY,
    placedBlockId,
    queue,
    changedTiles,
    obsidianFormed
  );
  if (!formedNow) {
    enqueueLiquidNeighbors(world, queue, tileX, tileY);
  }

  return {
    ok: true,
    action: bucketContents === 'water' ? 'placed_water' : 'placed_lava',
    nextBucketItemId: 'iron_bucket',
    changedTiles,
    obsidianFormed,
  };
}
