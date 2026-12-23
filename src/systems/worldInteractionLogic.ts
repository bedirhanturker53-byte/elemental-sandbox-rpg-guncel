import {
  BLOCK_ID,
  getBlockById,
  getBlockRequiredPickaxePower,
  getWallById,
  isBlockSolid,
  WALL_ID,
} from '../data/BlockRegistry';
import { getItemPickaxePower } from '../data/ItemRegistry';
import type {
  BlockLayer,
  InventorySlot,
  ItemData,
  PlacementSelection,
  TileCoord,
} from '../data/types';
import { CHUNK_SIZE, TILE_SIZE } from '../world/ChunkPoolLogic';
import { getSlotScaledEquipmentStats } from './itemQualityLogic';
import { formatInsufficientPickaxeFeedback } from './progressionIntegrityLogic';

export const INTERACTION_REACH_TILES = 5.5;
export const LOCAL_LIGHTING_RADIUS = 16;
export const WALL_MINING_DURATION_SEC = 0.28;
export const CRACK_STAGE_COUNT = 4;
export const BARE_HAND_MINING_MULTIPLIER = 0.65;
export const TOOL_WARNING_COOLDOWN_SEC = 1.2;
export const AXE_REQUIRED_NOTICE = '🪓 Ağaç kesmek için Balta kullan!';
export const PICKAXE_REQUIRED_NOTICE = '⛏ Maden/blok kazmak için Kazma kullan!';
export const WALL_LOS_BLOCKED_MINE_NOTICE =
  '🧱 Aradaki katı duvar engel oluyor — önce ön yüzeyi kır veya içeri gir!';
export const WALL_LOS_BLOCKED_INTERACT_NOTICE =
  '🧱 Duvar arkasından sandık, kol veya rün ile etkileşime geçilemez!';

export function formatInsufficientPickaxeNotice(
  requiredPower: number,
  currentPower: number
): string {
  return formatInsufficientPickaxeFeedback(requiredPower, currentPower);
}

const AABB_OVERLAP_EPSILON = 1e-3;
const REACH_EPSILON = 1e-6;

/**
 * Temporary Phase 3.1 placement selector presets (until Phase 3.2 ItemRegistry & 10-slot Hotbar).
 */
export const TEST_PLACEMENT_OPTIONS: readonly PlacementSelection[] = Object.freeze([
  Object.freeze({
    id: 'dirt',
    label: 'Toprak',
    layer: 'fg' as const,
    blockId: BLOCK_ID.DIRT,
    colorHex: '#7a5136',
  }),
  Object.freeze({
    id: 'stone',
    label: 'Taş',
    layer: 'fg' as const,
    blockId: BLOCK_ID.STONE,
    colorHex: '#6a7a92',
  }),
  Object.freeze({
    id: 'torch',
    label: 'Meşale',
    layer: 'fg' as const,
    blockId: BLOCK_ID.TORCH,
    colorHex: '#ffd166',
    hint: 'Işık 13',
  }),
  Object.freeze({
    id: 'dirt_wall',
    label: 'Toprak Duvarı',
    layer: 'bg' as const,
    blockId: WALL_ID.DIRT_WALL,
    colorHex: '#4f3322',
    hint: 'Duvar',
  }),
  Object.freeze({
    id: 'stone_wall',
    label: 'Taş Duvarı',
    layer: 'bg' as const,
    blockId: WALL_ID.STONE_WALL,
    colorHex: '#3f4a5c',
    hint: 'Duvar',
  }),
]);

export const DEFAULT_PLACEMENT_ID = 'dirt';

export function getPlacementSelectionById(id: string): PlacementSelection {
  const found = TEST_PLACEMENT_OPTIONS.find((opt) => opt.id === id);
  return found ?? TEST_PLACEMENT_OPTIONS[0];
}

export interface InteractionWorldGrid {
  readonly width: number;
  readonly height: number;
  inBounds(x: number, y: number): boolean;
  getFg(x: number, y: number): number;
  getBg(x: number, y: number): number;
}

export interface PlayerAabb {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface MiningProgressState {
  readonly active: boolean;
  readonly targetX: number;
  readonly targetY: number;
  readonly layer: BlockLayer;
  readonly elapsedSec: number;
  readonly durationSec: number;
  readonly progress: number;
  readonly crackStage: number; // 0 = none, 1..4 = crack intensity
}

export interface AdvanceMiningInput {
  readonly active: boolean;
  readonly tileX: number;
  readonly tileY: number;
  readonly layer: BlockLayer;
  readonly blockId: number;
  readonly dtSec: number;
  readonly miningSpeedMultiplier?: number;
}

export interface AdvanceMiningResult {
  readonly state: MiningProgressState;
  readonly completed: boolean;
}

export function createIdleMiningState(): MiningProgressState {
  return {
    active: false,
    targetX: -1,
    targetY: -1,
    layer: 'fg',
    elapsedSec: 0,
    durationSec: 0,
    progress: 0,
    crackStage: 0,
  };
}

export function worldPixelToTile(
  worldX: number,
  worldY: number,
  tileSize: number = TILE_SIZE
): TileCoord {
  return {
    x: Math.floor(worldX / tileSize),
    y: Math.floor(worldY / tileSize),
  };
}

export function isLiquidBlock(blockId: number): boolean {
  return blockId === BLOCK_ID.WATER || blockId === BLOCK_ID.LAVA;
}

export function isTileInReach(
  playerBody: PlayerAabb,
  tileX: number,
  tileY: number,
  maxReachTiles: number = INTERACTION_REACH_TILES,
  tileSize: number = TILE_SIZE
): boolean {
  const playerCenterTileX = (playerBody.x + playerBody.width * 0.5) / tileSize;
  const playerCenterTileY = (playerBody.y + playerBody.height * 0.5) / tileSize;
  const tileCenterX = tileX + 0.5;
  const tileCenterY = tileY + 0.5;
  const dist = Math.hypot(tileCenterX - playerCenterTileX, tileCenterY - playerCenterTileY);
  return dist <= maxReachTiles + REACH_EPSILON;
}

export interface LineOfSightWorldGrid {
  readonly width: number;
  readonly height: number;
  getFg(x: number, y: number): number;
}

/**
 * v3.6.3 Pure Bresenham Line-of-Sight anti-exploit check.
 * Returns false if ANY strictly intermediate foreground tile between
 * (playerTileX, playerTileY) and (targetTileX, targetTileY) is solid,
 * or if a diagonal step attempts to squeeze between two solid orthogonal corners.
 * Start and target tiles themselves are permitted so front faces remain mineable/interactive.
 */
export function hasClearMineLineOfSight(
  world: LineOfSightWorldGrid,
  playerTileX: number,
  playerTileY: number,
  targetTileX: number,
  targetTileY: number,
  getBlockDef: (blockId: number) => { readonly solid: boolean } | undefined = getBlockById
): boolean {
  const x0 = Math.floor(playerTileX);
  const y0 = Math.floor(playerTileY);
  const x1 = Math.floor(targetTileX);
  const y1 = Math.floor(targetTileY);

  if (x0 === x1 && y0 === y1) {
    return true;
  }

  const isTileSolid = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) {
      return true;
    }
    const fg = world.getFg(tx, ty);
    if (fg === BLOCK_ID.AIR) {
      return false;
    }
    return getBlockDef(fg)?.solid === true;
  };

  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  const maxSteps = dx + dy + 2;
  for (let step = 0; step < maxSteps; step += 1) {
    const prevX = cx;
    const prevY = cy;
    const e2 = err * 2;
    let steppedX = false;
    let steppedY = false;

    if (e2 > -dy) {
      err -= dy;
      cx += sx;
      steppedX = true;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
      steppedY = true;
    }

    // Prevent diagonal corner-pinching through two solid dungeon wall tiles
    if (steppedX && steppedY) {
      if (isTileSolid(prevX + sx, prevY) && isTileSolid(prevX, prevY + sy)) {
        return false;
      }
    }

    if (cx === x1 && cy === y1) {
      return true;
    }

    if (isTileSolid(cx, cy)) {
      return false;
    }
  }

  return true;
}

/**
 * Checks line-of-sight from the player's eye tile or torso tile to the target tile.
 * Returning true if either sample point has clear LOS avoids false negatives near
 * floors/ceilings while completely blocking X-ray mining/interaction through solid walls.
 */
export function hasPlayerClearLineOfSight(
  world: LineOfSightWorldGrid,
  player: PlayerAabb,
  targetTileX: number,
  targetTileY: number,
  tileSize: number = TILE_SIZE,
  getBlockDef: (blockId: number) => { readonly solid: boolean } | undefined = getBlockById
): boolean {
  const centerX = Math.floor((player.x + player.width * 0.5) / tileSize);
  const eyeY = Math.floor((player.y + player.height * 0.3) / tileSize);
  if (hasClearMineLineOfSight(world, centerX, eyeY, targetTileX, targetTileY, getBlockDef)) {
    return true;
  }
  const torsoY = Math.floor((player.y + player.height * 0.72) / tileSize);
  if (
    torsoY !== eyeY &&
    hasClearMineLineOfSight(world, centerX, torsoY, targetTileX, targetTileY, getBlockDef)
  ) {
    return true;
  }
  return false;
}

/**
 * Returns deterministic mining duration (seconds) based on block hardness and optional tool speed multiplier.
 * Returns 0 if the tile cannot be mined (air, liquid, unbreakable bedrock, or empty wall).
 */
export function getMiningDurationSec(
  blockId: number,
  layer: BlockLayer = 'fg',
  speedMultiplier: number = 1.0
): number {
  const safeMult = Math.max(0.1, speedMultiplier);

  if (layer === 'bg') {
    if (blockId === WALL_ID.NONE || getWallById(blockId) === undefined) {
      return 0;
    }
    return Math.round((WALL_MINING_DURATION_SEC / safeMult) * 100) / 100;
  }

  if (blockId === BLOCK_ID.AIR || isLiquidBlock(blockId)) {
    return 0;
  }

  const def = getBlockById(blockId);
  if (!def || def.hardness <= 0 || def.hardness >= 999) {
    return 0;
  }

  // Dirt/Grass (h=1) => 0.25s, Stone (h=3) => 0.55s, Ores/Ancient (h=4..5) => 0.70..0.85s, LavaRock (h=6) => 1.00s, Torch (h=0.4) => 0.16s
  const baseSec = 0.1 + def.hardness * 0.15;
  return Math.round((baseSec / safeMult) * 100) / 100;
}

export type ToolBlockValidationReason =
  | 'ok'
  | 'requires_axe'
  | 'requires_pickaxe'
  | 'insufficient_pickaxe_power'
  | 'unbreakable';

export interface ToolBlockValidationResult {
  readonly allowed: boolean;
  readonly reason: ToolBlockValidationReason;
  readonly noticeMessage: string | null;
  readonly requiredPower?: number;
  readonly currentPower?: number;
}

function isPickaxeItem(selectedItem: ItemData | undefined): boolean {
  if (!selectedItem) {
    return false;
  }
  return selectedItem.toolRole === 'pickaxe' || selectedItem.subCategory === 'pickaxe';
}

function isAxeItem(selectedItem: ItemData | undefined): boolean {
  if (!selectedItem) {
    return false;
  }
  return selectedItem.toolRole === 'axe' || selectedItem.subCategory === 'axe';
}

/**
 * v2.1.0 Strict Tool Separation Rule:
 * - TREE_TRUNK can ONLY be chopped by an Axe (toolRole === 'axe').
 * - TREE_LEAVES, WILD_BUSH, TREE_SAPLING remain easily breakable by any tool or bare hand.
 * - Solid terrain/stone/ore/brick blocks, dungeon spikes, and background walls strictly require a Pickaxe.
 * - Unbreakable blocks (hardness <= 0 or >= 999) can never be mined.
 */
export function validateToolForBlock(
  blockId: number,
  layer: BlockLayer,
  selectedItem: ItemData | undefined,
  selectedSlot?: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null
): ToolBlockValidationResult {
  if (layer === 'bg') {
    if (blockId === WALL_ID.NONE || getWallById(blockId) === undefined) {
      return { allowed: false, reason: 'unbreakable', noticeMessage: null };
    }
    if (!isPickaxeItem(selectedItem)) {
      return {
        allowed: false,
        reason: 'requires_pickaxe',
        noticeMessage: PICKAXE_REQUIRED_NOTICE,
      };
    }
    return { allowed: true, reason: 'ok', noticeMessage: null };
  }

  if (blockId === BLOCK_ID.AIR || isLiquidBlock(blockId)) {
    return { allowed: false, reason: 'unbreakable', noticeMessage: null };
  }

  const def = getBlockById(blockId);
  if (!def || def.hardness <= 0 || def.hardness >= 999) {
    return { allowed: false, reason: 'unbreakable', noticeMessage: null };
  }

  // All 4 biome tree trunk types strictly require an Axe (v2.1.0 + v2.5.0)
  if (
    blockId === BLOCK_ID.TREE_TRUNK ||
    blockId === BLOCK_ID.ASH_TREE_TRUNK ||
    blockId === BLOCK_ID.PINE_TREE_TRUNK ||
    blockId === BLOCK_ID.PALM_TREE_TRUNK
  ) {
    if (!isAxeItem(selectedItem)) {
      return {
        allowed: false,
        reason: 'requires_axe',
        noticeMessage: AXE_REQUIRED_NOTICE,
      };
    }
    return { allowed: true, reason: 'ok', noticeMessage: null };
  }

  // Leaves, wild bushes, all 4 saplings, flowers, grasses, reeds, mushrooms, spires & cobwebs remain easy to clear
  if (
    blockId === BLOCK_ID.TREE_LEAVES ||
    blockId === BLOCK_ID.ASH_TREE_LEAVES ||
    blockId === BLOCK_ID.PINE_TREE_LEAVES ||
    blockId === BLOCK_ID.PALM_TREE_LEAVES ||
    blockId === BLOCK_ID.WILD_BUSH ||
    blockId === BLOCK_ID.TREE_SAPLING ||
    blockId === BLOCK_ID.ASH_SAPLING ||
    blockId === BLOCK_ID.PINE_SAPLING ||
    blockId === BLOCK_ID.PALM_SAPLING ||
    blockId === BLOCK_ID.WILD_FLOWER_RED ||
    blockId === BLOCK_ID.WILD_FLOWER_BLUE ||
    blockId === BLOCK_ID.TALL_GRASS ||
    blockId === BLOCK_ID.FOREST_MUSHROOM ||
    blockId === BLOCK_ID.MOSSY_ROCK ||
    blockId === BLOCK_ID.EMBER_BLOOM ||
    blockId === BLOCK_ID.VOLCANIC_SPIRE ||
    blockId === BLOCK_ID.ICE_SPIRE ||
    blockId === BLOCK_ID.FROST_SHRUB ||
    blockId === BLOCK_ID.COASTAL_REEDS ||
    blockId === BLOCK_ID.COBWEB ||
    blockId === BLOCK_ID.STALACTITE ||
    blockId === BLOCK_ID.STALAGMITE ||
    blockId === BLOCK_ID.GLOWING_MUSHROOM
  ) {
    return { allowed: true, reason: 'ok', noticeMessage: null };
  }

  // Solid terrain, stone, ores, bricks, and dungeon spikes strictly require a Pickaxe
  if (def.solid || blockId === BLOCK_ID.SPIKE_TRAP || def.key === 'dungeon_spikes') {
    if (!isPickaxeItem(selectedItem)) {
      return {
        allowed: false,
        reason: 'requires_pickaxe',
        noticeMessage: PICKAXE_REQUIRED_NOTICE,
      };
    }

    // v2.6.0 + v2.9.0 Numeric Pickaxe Power Gating (quality-scaled when slot has dynamic quality)
    const requiredPower = getBlockRequiredPickaxePower(blockId);
    const currentPower =
      selectedItem && selectedSlot
        ? getSlotScaledEquipmentStats(selectedSlot, selectedItem).pickaxePower
        : getItemPickaxePower(selectedItem);
    if (requiredPower >= 999) {
      return {
        allowed: false,
        reason: 'unbreakable',
        noticeMessage: '🔒 Bu blok kazma ile kırılamaz — mühürlü yapı!',
        requiredPower,
        currentPower,
      };
    }
    if (requiredPower > 0 && currentPower < requiredPower) {
      return {
        allowed: false,
        reason: 'insufficient_pickaxe_power',
        noticeMessage: formatInsufficientPickaxeNotice(requiredPower, currentPower),
        requiredPower,
        currentPower,
      };
    }

    return { allowed: true, reason: 'ok', noticeMessage: null, requiredPower, currentPower };
  }

  return { allowed: true, reason: 'ok', noticeMessage: null };
}

export function canMineTile(
  world: InteractionWorldGrid,
  tileX: number,
  tileY: number,
  layer: BlockLayer = 'fg'
): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }

  if (layer === 'bg') {
    const wallId = world.getBg(tileX, tileY);
    return wallId !== WALL_ID.NONE && getWallById(wallId) !== undefined;
  }

  const blockId = world.getFg(tileX, tileY);
  return getMiningDurationSec(blockId, 'fg') > 0;
}

export function advanceMiningProgress(
  prev: MiningProgressState,
  input: AdvanceMiningInput
): AdvanceMiningResult {
  if (!input.active) {
    return {
      state: createIdleMiningState(),
      completed: false,
    };
  }

  const durationSec = getMiningDurationSec(
    input.blockId,
    input.layer,
    input.miningSpeedMultiplier ?? 1.0
  );
  if (durationSec <= 0) {
    return {
      state: createIdleMiningState(),
      completed: false,
    };
  }

  const sameTarget =
    prev.active &&
    prev.targetX === input.tileX &&
    prev.targetY === input.tileY &&
    prev.layer === input.layer;

  const safeDt = Math.max(0, input.dtSec);
  const nextElapsed = (sameTarget ? prev.elapsedSec : 0) + safeDt;

  if (nextElapsed >= durationSec) {
    return {
      state: createIdleMiningState(),
      completed: true,
    };
  }

  const progress = Math.max(0, Math.min(1, nextElapsed / durationSec));
  const crackStage =
    progress > 0 ? Math.min(CRACK_STAGE_COUNT, Math.ceil(progress * CRACK_STAGE_COUNT)) : 0;

  return {
    state: {
      active: true,
      targetX: input.tileX,
      targetY: input.tileY,
      layer: input.layer,
      elapsedSec: nextElapsed,
      durationSec,
      progress,
      crackStage,
    },
    completed: false,
  };
}

export function doesTileIntersectPlayer(
  playerBody: PlayerAabb,
  tileX: number,
  tileY: number,
  tileSize: number = TILE_SIZE
): boolean {
  const tileLeft = tileX * tileSize;
  const tileRight = tileLeft + tileSize;
  const tileTop = tileY * tileSize;
  const tileBottom = tileTop + tileSize;

  return (
    playerBody.x + AABB_OVERLAP_EPSILON < tileRight &&
    playerBody.x + playerBody.width - AABB_OVERLAP_EPSILON > tileLeft &&
    playerBody.y + AABB_OVERLAP_EPSILON < tileBottom &&
    playerBody.y + playerBody.height - AABB_OVERLAP_EPSILON > tileTop
  );
}

function hasSupportiveForegroundAt(world: InteractionWorldGrid, x: number, y: number): boolean {
  if (!world.inBounds(x, y)) {
    return false;
  }
  const id = world.getFg(x, y);
  return id !== BLOCK_ID.AIR && !isLiquidBlock(id);
}

function hasSupportiveWallAt(world: InteractionWorldGrid, x: number, y: number): boolean {
  if (!world.inBounds(x, y)) {
    return false;
  }
  return world.getBg(x, y) !== WALL_ID.NONE;
}

export function hasPlacementSupport(
  world: InteractionWorldGrid,
  tileX: number,
  tileY: number,
  layer: BlockLayer
): boolean {
  if (layer === 'fg') {
    if (hasSupportiveWallAt(world, tileX, tileY)) {
      return true;
    }
    return (
      hasSupportiveForegroundAt(world, tileX - 1, tileY) ||
      hasSupportiveForegroundAt(world, tileX + 1, tileY) ||
      hasSupportiveForegroundAt(world, tileX, tileY - 1) ||
      hasSupportiveForegroundAt(world, tileX, tileY + 1)
    );
  }

  // Background wall placement: supported by existing wall/fg at target tile or any cardinal fg/bg neighbor
  if (hasSupportiveWallAt(world, tileX, tileY) || hasSupportiveForegroundAt(world, tileX, tileY)) {
    return true;
  }
  return (
    hasSupportiveWallAt(world, tileX - 1, tileY) ||
    hasSupportiveWallAt(world, tileX + 1, tileY) ||
    hasSupportiveWallAt(world, tileX, tileY - 1) ||
    hasSupportiveWallAt(world, tileX, tileY + 1) ||
    hasSupportiveForegroundAt(world, tileX - 1, tileY) ||
    hasSupportiveForegroundAt(world, tileX + 1, tileY) ||
    hasSupportiveForegroundAt(world, tileX, tileY - 1) ||
    hasSupportiveForegroundAt(world, tileX, tileY + 1)
  );
}

export function isTorchLikeBlock(blockId: number): boolean {
  return blockId === BLOCK_ID.TORCH;
}

/**
 * Checks whether a torch at (tileX, tileY) has valid physical support (v3.4.1):
 * - Solid block OR wooden platform directly below (tileX, tileY + 1)
 * - Solid block immediately to the left (tileX - 1, tileY) or right (tileX + 1, tileY)
 * - Background wall at (tileX, tileY)
 * Non-solid blocks like another torch NEVER provide support.
 */
export function hasTorchSupportAt(
  world: InteractionWorldGrid,
  tileX: number,
  tileY: number,
  resolveBlockDef: (id: number) => { readonly solid?: boolean } | undefined = getBlockById
): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }

  if (world.getBg(tileX, tileY) !== WALL_ID.NONE) {
    return true;
  }

  if (world.inBounds(tileX, tileY + 1)) {
    const belowId = world.getFg(tileX, tileY + 1);
    if (belowId === BLOCK_ID.WOODEN_PLATFORM || resolveBlockDef(belowId)?.solid === true) {
      return true;
    }
  }

  if (world.inBounds(tileX - 1, tileY)) {
    const leftId = world.getFg(tileX - 1, tileY);
    if (resolveBlockDef(leftId)?.solid === true) {
      return true;
    }
  }

  if (world.inBounds(tileX + 1, tileY)) {
    const rightId = world.getFg(tileX + 1, tileY);
    if (resolveBlockDef(rightId)?.solid === true) {
      return true;
    }
  }

  return false;
}

export function canPlaceTorchAt(
  world: InteractionWorldGrid,
  tileX: number,
  tileY: number,
  resolveBlockDef: (id: number) => { readonly solid?: boolean } | undefined = getBlockById
): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }
  if (world.getFg(tileX, tileY) !== BLOCK_ID.AIR) {
    return false;
  }
  return hasTorchSupportAt(world, tileX, tileY, resolveBlockDef);
}

export interface UnsupportedTorchEntry {
  readonly x: number;
  readonly y: number;
  readonly blockId: number;
}

/**
 * Finds any torches at or adjacent to a mined foreground/background tile that lost their last support (v3.4.1).
 */
export function findUnsupportedTorchesNear(
  world: InteractionWorldGrid,
  minedX: number,
  minedY: number,
  resolveBlockDef: (id: number) => { readonly solid?: boolean } | undefined = getBlockById
): readonly UnsupportedTorchEntry[] {
  const candidates: ReadonlyArray<readonly [number, number]> = [
    [minedX, minedY],
    [minedX, minedY - 1],
    [minedX - 1, minedY],
    [minedX + 1, minedY],
  ];
  const results: UnsupportedTorchEntry[] = [];
  for (const [cx, cy] of candidates) {
    if (!world.inBounds(cx, cy)) {
      continue;
    }
    const fgId = world.getFg(cx, cy);
    if (isTorchLikeBlock(fgId) && !hasTorchSupportAt(world, cx, cy, resolveBlockDef)) {
      results.push({ x: cx, y: cy, blockId: fgId });
    }
  }
  return results;
}

export function canPlaceBlock(
  world: InteractionWorldGrid,
  playerBody: PlayerAabb,
  tileX: number,
  tileY: number,
  blockId: number,
  layer: BlockLayer = 'fg',
  tileSize: number = TILE_SIZE
): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }

  if (layer === 'bg') {
    if (blockId === WALL_ID.NONE || getWallById(blockId) === undefined) {
      return false;
    }
    if (world.getBg(tileX, tileY) === blockId) {
      return false;
    }
    return hasPlacementSupport(world, tileX, tileY, 'bg');
  }

  // Foreground block placement
  if (blockId === BLOCK_ID.AIR || getBlockById(blockId) === undefined) {
    return false;
  }

  // v3.4.1 Strict Terraria-style torch support rule (never mid-air or stacked on another torch)
  if (isTorchLikeBlock(blockId)) {
    return canPlaceTorchAt(world, tileX, tileY);
  }

  const currentFg = world.getFg(tileX, tileY);
  if (currentFg !== BLOCK_ID.AIR && !isLiquidBlock(currentFg)) {
    return false;
  }

  if (!hasPlacementSupport(world, tileX, tileY, 'fg')) {
    return false;
  }

  if (isBlockSolid(blockId) && doesTileIntersectPlayer(playerBody, tileX, tileY, tileSize)) {
    return false;
  }

  return true;
}

export function getAffectedChunkCoords(
  tileX: number,
  tileY: number,
  radiusTiles: number,
  worldWidth: number,
  worldHeight: number,
  chunkSize: number = CHUNK_SIZE
): readonly { readonly cx: number; readonly cy: number }[] {
  const maxChunkX = Math.max(0, Math.ceil(worldWidth / chunkSize) - 1);
  const maxChunkY = Math.max(0, Math.ceil(worldHeight / chunkSize) - 1);

  const minTileX = Math.max(0, Math.floor(tileX - radiusTiles));
  const maxTileX = Math.min(worldWidth - 1, Math.floor(tileX + radiusTiles));
  const minTileY = Math.max(0, Math.floor(tileY - radiusTiles));
  const maxTileY = Math.min(worldHeight - 1, Math.floor(tileY + radiusTiles));

  const minCx = Math.max(0, Math.min(maxChunkX, Math.floor(minTileX / chunkSize)));
  const maxCx = Math.max(0, Math.min(maxChunkX, Math.floor(maxTileX / chunkSize)));
  const minCy = Math.max(0, Math.min(maxChunkY, Math.floor(minTileY / chunkSize)));
  const maxCy = Math.max(0, Math.min(maxChunkY, Math.floor(maxTileY / chunkSize)));

  const coords: Array<{ readonly cx: number; readonly cy: number }> = [];
  for (let cy = minCy; cy <= maxCy; cy += 1) {
    for (let cx = minCx; cx <= maxCx; cx += 1) {
      coords.push({ cx, cy });
    }
  }
  return coords;
}
