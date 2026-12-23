import { BLOCK_ID, isBlockSolid } from '../data/BlockRegistry';
import type { ChunkDeltaEntry, InventorySlot, ItemData, TileCoord } from '../data/types';
import { CHUNK_SIZE } from '../world/ChunkPoolLogic';
import type { WorldData } from '../world/WorldData';
import { getSlotScaledEquipmentStats } from './itemQualityLogic';
import { BARE_HAND_MINING_MULTIPLIER, type InteractionWorldGrid } from './worldInteractionLogic';

export const MAX_TREE_FELL_BLOCKS = 36;
export const SAPLING_GROW_MINUTES = 180;
export const DEFAULT_SAPLING_GROW_HEIGHT = 5;
export const SAPLING_CLEARANCE_TILES = 6;

const PICKAXE_ON_WOOD_MULTIPLIER = 0.55;
const BARE_HAND_ON_WOOD_MULTIPLIER = 0.52;

export interface PlannedTreeTile {
  readonly x: number;
  readonly y: number;
  readonly blockId: number;
}

export interface TreeFellResult {
  readonly trunkTiles: readonly TileCoord[];
  readonly leafTiles: readonly TileCoord[];
  readonly allExtraTiles: readonly TileCoord[];
}

export interface TreeFellLoot {
  readonly woodCount: number;
  readonly saplingCount: number;
  readonly fiberCount: number;
  readonly woodItemId: string;
  readonly saplingItemId: string;
}

export interface AppliedBlockChange {
  readonly x: number;
  readonly y: number;
  readonly oldId: number;
  readonly newId: number;
}

export interface SaplingGrowResult {
  readonly grown: boolean;
  readonly changes: readonly AppliedBlockChange[];
}

export type TreeSpecies = 'forest' | 'ash' | 'pine' | 'palm';

export function isTreeTrunkBlock(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TREE_TRUNK ||
    blockId === BLOCK_ID.ASH_TREE_TRUNK ||
    blockId === BLOCK_ID.PINE_TREE_TRUNK ||
    blockId === BLOCK_ID.PALM_TREE_TRUNK
  );
}

export function isTreeLeafBlock(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TREE_LEAVES ||
    blockId === BLOCK_ID.ASH_TREE_LEAVES ||
    blockId === BLOCK_ID.PINE_TREE_LEAVES ||
    blockId === BLOCK_ID.PALM_TREE_LEAVES
  );
}

export function isSaplingBlock(blockId: number): boolean {
  return (
    blockId === BLOCK_ID.TREE_SAPLING ||
    blockId === BLOCK_ID.ASH_SAPLING ||
    blockId === BLOCK_ID.PINE_SAPLING ||
    blockId === BLOCK_ID.PALM_SAPLING
  );
}

export function getSaplingSpecies(blockId: number): TreeSpecies | null {
  switch (blockId) {
    case BLOCK_ID.TREE_SAPLING:
      return 'forest';
    case BLOCK_ID.ASH_SAPLING:
      return 'ash';
    case BLOCK_ID.PINE_SAPLING:
      return 'pine';
    case BLOCK_ID.PALM_SAPLING:
      return 'palm';
    default:
      return null;
  }
}

export function getTreeSpeciesFromTrunk(trunkBlockId: number): TreeSpecies {
  switch (trunkBlockId) {
    case BLOCK_ID.ASH_TREE_TRUNK:
      return 'ash';
    case BLOCK_ID.PINE_TREE_TRUNK:
      return 'pine';
    case BLOCK_ID.PALM_TREE_TRUNK:
      return 'palm';
    default:
      return 'forest';
  }
}

export function getWoodAndSaplingItemsForTrunk(trunkBlockId: number): {
  readonly woodItemId: string;
  readonly saplingItemId: string;
} {
  switch (trunkBlockId) {
    case BLOCK_ID.ASH_TREE_TRUNK:
      return { woodItemId: 'ash_wood', saplingItemId: 'ash_sapling' };
    case BLOCK_ID.PINE_TREE_TRUNK:
      return { woodItemId: 'pine_wood', saplingItemId: 'pine_sapling' };
    case BLOCK_ID.PALM_TREE_TRUNK:
      return { woodItemId: 'palm_wood', saplingItemId: 'palm_sapling' };
    default:
      return { woodItemId: 'wood', saplingItemId: 'tree_sapling' };
  }
}

export function isValidSaplingGround(species: TreeSpecies, groundBlockId: number): boolean {
  switch (species) {
    case 'ash':
      return (
        groundBlockId === BLOCK_ID.VOLCANIC_ROCK ||
        groundBlockId === BLOCK_ID.LAVA_ROCK ||
        groundBlockId === BLOCK_ID.DIRT ||
        groundBlockId === BLOCK_ID.GRASS
      );
    case 'pine':
      return (
        groundBlockId === BLOCK_ID.SNOW_BLOCK ||
        groundBlockId === BLOCK_ID.ICE_BLOCK ||
        groundBlockId === BLOCK_ID.DIRT ||
        groundBlockId === BLOCK_ID.GRASS
      );
    case 'palm':
      return (
        groundBlockId === BLOCK_ID.SAND ||
        groundBlockId === BLOCK_ID.DIRT ||
        groundBlockId === BLOCK_ID.GRASS
      );
    case 'forest':
    default:
      return groundBlockId === BLOCK_ID.GRASS || groundBlockId === BLOCK_ID.DIRT;
  }
}

export function getMatchingLeafBlockForTrunk(trunkBlockId: number): number {
  switch (trunkBlockId) {
    case BLOCK_ID.ASH_TREE_TRUNK:
      return BLOCK_ID.ASH_TREE_LEAVES;
    case BLOCK_ID.PINE_TREE_TRUNK:
      return BLOCK_ID.PINE_TREE_LEAVES;
    case BLOCK_ID.PALM_TREE_TRUNK:
      return BLOCK_ID.PALM_TREE_LEAVES;
    default:
      return BLOCK_ID.TREE_LEAVES;
  }
}

export function isSurfaceFloraBlock(blockId: number): boolean {
  return (
    isTreeTrunkBlock(blockId) ||
    isTreeLeafBlock(blockId) ||
    blockId === BLOCK_ID.TREE_SAPLING ||
    blockId === BLOCK_ID.WILD_BUSH ||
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
  );
}

/**
 * Computes effective mining speed multiplier for a block given the active tool.
 * - On any tree trunk (Forest, Ash, Pine, Palm):
 *   - Axes use woodChopSpeedMultiplier (Wooden Axe 2.2x, Iron Axe 3.4x).
 *   - Pickaxes / bare hand fall back to slow multipliers (and are blocked by v2.1.0 strict tool rule).
 * - On all other blocks: preserves standard miningSpeedMultiplier behavior.
 */
export function getEffectiveMiningSpeedMultiplier(
  blockId: number,
  selectedItem: ItemData | undefined,
  extraMultiplier: number = 1,
  selectedSlot?: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null
): number {
  const safeExtra = Math.max(0.1, extraMultiplier);
  const scaledTool =
    selectedItem && selectedSlot
      ? getSlotScaledEquipmentStats(selectedSlot, selectedItem)
      : null;

  if (isTreeTrunkBlock(blockId)) {
    const woodChopSpeed =
      scaledTool && scaledTool.woodChopSpeedMultiplier > 0
        ? scaledTool.woodChopSpeedMultiplier
        : selectedItem?.woodChopSpeedMultiplier;
    if (woodChopSpeed !== undefined && woodChopSpeed > 0) {
      return woodChopSpeed * safeExtra;
    }
    if (selectedItem?.miningSpeedMultiplier !== undefined && selectedItem.miningSpeedMultiplier > 0) {
      return PICKAXE_ON_WOOD_MULTIPLIER * safeExtra;
    }
    return BARE_HAND_ON_WOOD_MULTIPLIER * safeExtra;
  }

  const base =
    scaledTool && scaledTool.miningSpeedMultiplier > 0
      ? scaledTool.miningSpeedMultiplier
      : (selectedItem?.miningSpeedMultiplier ?? BARE_HAND_MINING_MULTIPLIER);
  return base * safeExtra;
}

/**
 * Pure tree block layout (shared by SurfaceFloraGenerator and sapling growth).
 * baseY is the tile immediately above ground (where the lowest trunk block sits).
 */
export function planTreeBlocks(
  trunkX: number,
  baseY: number,
  height: number = DEFAULT_SAPLING_GROW_HEIGHT
): readonly PlannedTreeTile[] {
  const clampedHeight = Math.max(4, Math.min(7, Math.floor(height)));
  const tiles: PlannedTreeTile[] = [];
  const topTrunkY = baseY - clampedHeight + 1;

  for (let i = 0; i < clampedHeight; i += 1) {
    tiles.push({
      x: trunkX,
      y: baseY - i,
      blockId: BLOCK_ID.TREE_TRUNK,
    });
  }

  if (clampedHeight >= 5) {
    // 5x3 lush rounded canopy
    for (const dx of [-2, -1, 1, 2]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY, blockId: BLOCK_ID.TREE_LEAVES });
    }
    for (const dx of [-2, -1, 0, 1, 2]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY - 1, blockId: BLOCK_ID.TREE_LEAVES });
    }
    for (const dx of [-1, 0, 1]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY - 2, blockId: BLOCK_ID.TREE_LEAVES });
    }
  } else {
    // Compact 3x3 canopy for 4-block trees
    for (const dx of [-1, 1]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY, blockId: BLOCK_ID.TREE_LEAVES });
    }
    for (const dx of [-1, 0, 1]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY - 1, blockId: BLOCK_ID.TREE_LEAVES });
    }
    for (const dx of [-1, 0, 1]) {
      tiles.push({ x: trunkX + dx, y: topTrunkY - 2, blockId: BLOCK_ID.TREE_LEAVES });
    }
  }

  return tiles;
}

/**
 * v2.5.0 Rich Biome Tree Planner (heights 5..9, 3 distinct canopy silhouettes per species).
 * All tiles stay within |x - trunkX| <= 3 so collectTreeBlocksAbove fells every species cleanly.
 */
export function planBiomeTreeBlocks(
  trunkX: number,
  baseY: number,
  height: number,
  species: TreeSpecies,
  canopyVariant: 0 | 1 | 2 = 0
): readonly PlannedTreeTile[] {
  const clampedHeight = Math.max(5, Math.min(9, Math.floor(height)));
  const trunkId =
    species === 'ash'
      ? BLOCK_ID.ASH_TREE_TRUNK
      : species === 'pine'
        ? BLOCK_ID.PINE_TREE_TRUNK
        : species === 'palm'
          ? BLOCK_ID.PALM_TREE_TRUNK
          : BLOCK_ID.TREE_TRUNK;
  const leafId = getMatchingLeafBlockForTrunk(trunkId);

  const tiles: PlannedTreeTile[] = [];
  const placed = new Set<number>();
  const addTile = (x: number, y: number, blockId: number): void => {
    const key = ((y & 0xffff) << 16) | (x & 0xffff);
    if (placed.has(key)) {
      return;
    }
    placed.add(key);
    tiles.push({ x, y, blockId });
  };

  const topTrunkY = baseY - clampedHeight + 1;
  for (let i = 0; i < clampedHeight; i += 1) {
    addTile(trunkX, baseY - i, trunkId);
  }

  if (species === 'pine') {
    // Tiered conical snow-pine silhouette (narrow tip, wider base skirt)
    addTile(trunkX, topTrunkY - 2, leafId);
    for (const dx of [-1, 0, 1]) {
      addTile(trunkX + dx, topTrunkY - 1, leafId);
    }
    const midWidth = canopyVariant === 1 ? 2 : 1;
    for (let dx = -midWidth; dx <= midWidth; dx += 1) {
      if (dx !== 0) addTile(trunkX + dx, topTrunkY, leafId);
    }
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY + 1, leafId);
    }
    if (clampedHeight >= 6) {
      const lowOffsets = canopyVariant === 2 ? [-3, -2, -1, 1, 2, 3] : [-2, -1, 1, 2];
      for (const dx of lowOffsets) {
        addTile(trunkX + dx, topTrunkY + 2, leafId);
      }
    }
    if (clampedHeight >= 8 && canopyVariant !== 0) {
      for (const dx of [-2, -1, 1, 2]) {
        addTile(trunkX + dx, topTrunkY + 3, leafId);
      }
    }
    return tiles;
  }

  if (species === 'palm') {
    // Arching coastal palm fronds fanning out left & right
    for (const dx of [-1, 0, 1]) {
      addTile(trunkX + dx, topTrunkY - 1, leafId);
    }
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY, leafId);
    }
    // Drooping palm frond tips
    const leftTip = canopyVariant === 1 ? -3 : -2;
    const rightTip = canopyVariant === 2 ? 3 : 2;
    addTile(trunkX - 3, topTrunkY, leafId);
    addTile(trunkX + 3, topTrunkY, leafId);
    addTile(trunkX + leftTip, topTrunkY + 1, leafId);
    addTile(trunkX + rightTip, topTrunkY + 1, leafId);
    if (canopyVariant === 0) {
      addTile(trunkX, topTrunkY - 2, leafId);
    }
    return tiles;
  }

  if (species === 'ash') {
    // Gnarled, ember-tipped ash canopy (wider asymmetric volcanic branches)
    const lean = canopyVariant === 1 ? 1 : canopyVariant === 2 ? -1 : 0;
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY, leafId);
    }
    for (const dx of [-2, -1, 0, 1, 2]) {
      addTile(trunkX + dx + lean, topTrunkY - 1, leafId);
    }
    for (const dx of [-1, 0, 1]) {
      addTile(trunkX + dx + lean, topTrunkY - 2, leafId);
    }
    if (canopyVariant !== 0) {
      addTile(trunkX + lean * 2, topTrunkY + 1, leafId);
    }
    return tiles;
  }

  // Forest / Highlands lush canopy with 3 organic variants
  if (canopyVariant === 0) {
    // Broad rounded oak crown
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY + 1, leafId);
    }
    for (const dx of [-3, -2, -1, 1, 2, 3]) {
      addTile(trunkX + dx, topTrunkY, leafId);
    }
    for (const dx of [-2, -1, 0, 1, 2]) {
      addTile(trunkX + dx, topTrunkY - 1, leafId);
    }
    for (const dx of [-1, 0, 1]) {
      addTile(trunkX + dx, topTrunkY - 2, leafId);
    }
  } else if (canopyVariant === 1) {
    // Tall tiered double-crown
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY + 1, leafId);
    }
    for (const dx of [-2, -1, 1, 2]) {
      addTile(trunkX + dx, topTrunkY, leafId);
    }
    for (const dx of [-2, -1, 0, 1, 2]) {
      addTile(trunkX + dx, topTrunkY - 1, leafId);
    }
    for (const dx of [-1, 0, 1]) {
      addTile(trunkX + dx, topTrunkY - 2, leafId);
    }
    addTile(trunkX, topTrunkY - 3, leafId);
  } else {
    // Slightly asymmetric wind-swept canopy
    for (const dx of [-2, -1, 1, 2, 3]) {
      addTile(trunkX + dx, topTrunkY, leafId);
    }
    for (const dx of [-2, -1, 0, 1, 2, 3]) {
      addTile(trunkX + dx, topTrunkY - 1, leafId);
    }
    for (const dx of [-1, 0, 1, 2]) {
      addTile(trunkX + dx, topTrunkY - 2, leafId);
    }
    for (const dx of [-1, 1]) {
      addTile(trunkX + dx, topTrunkY + 1, leafId);
    }
  }

  return tiles;
}

function tileKey(x: number, y: number): number {
  return (y << 16) | (x & 0xffff);
}

function isAdjacentToOtherTrunk(
  world: InteractionWorldGrid,
  x: number,
  y: number,
  cutTileX: number
): boolean {
  const dirs: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx === cutTileX) {
      continue;
    }
    if (world.inBounds(nx, ny) && isTreeTrunkBlock(world.getFg(nx, ny))) {
      return true;
    }
  }
  return false;
}

/**
 * Collects all continuous trunk tiles directly above (cutTileX, cutTileY)
 * plus the connected leaf crown belonging to this tree (max 36 extra blocks).
 * Works across all 4 tree species (Forest, Ash, Pine, Palm), stays within |x - cutTileX| <= 3,
 * and never harvests leaves anchored to another trunk.
 */
export function collectTreeBlocksAbove(
  world: InteractionWorldGrid,
  cutTileX: number,
  cutTileY: number,
  maxBlocks: number = MAX_TREE_FELL_BLOCKS
): TreeFellResult {
  const safeCap = Math.max(0, Math.floor(maxBlocks));
  if (!world.inBounds(cutTileX, cutTileY) || safeCap === 0) {
    return { trunkTiles: [], leafTiles: [], allExtraTiles: [] };
  }

  const baseTrunkId = world.getFg(cutTileX, cutTileY);
  const expectedTrunkId = isTreeTrunkBlock(baseTrunkId) ? baseTrunkId : BLOCK_ID.TREE_TRUNK;
  const expectedLeafId = getMatchingLeafBlockForTrunk(expectedTrunkId);

  const trunkTiles: TileCoord[] = [];
  let topTrunkY = cutTileY;

  for (let y = cutTileY - 1; y >= 0 && trunkTiles.length < safeCap; y -= 1) {
    const fg = world.getFg(cutTileX, y);
    if (fg !== expectedTrunkId && !(expectedTrunkId === BLOCK_ID.TREE_TRUNK && isTreeTrunkBlock(fg))) {
      break;
    }
    trunkTiles.push({ x: cutTileX, y });
    topTrunkY = y;
  }

  const leafTiles: TileCoord[] = [];
  const visitedLeaves = new Set<number>();
  const queue: TileCoord[] = [];

  const minCanopyY = Math.max(0, topTrunkY - 4);
  const maxCanopyY = Math.min(world.height - 1, cutTileY);
  const minCanopyX = Math.max(0, cutTileX - 3);
  const maxCanopyX = Math.min(world.width - 1, cutTileX + 3);

  const isTargetLeaf = (fg: number): boolean =>
    fg === expectedLeafId || (expectedTrunkId === BLOCK_ID.TREE_TRUNK && isTreeLeafBlock(fg));

  // Seed BFS from neighbors of the felled trunk column (including cutTileY and topTrunkY)
  const seedYs: number[] = [cutTileY];
  for (const t of trunkTiles) {
    seedYs.push(t.y);
  }

  const neighborOffsets: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [-1, -1],
    [1, -1],
  ];

  for (const sy of seedYs) {
    for (const [dx, dy] of neighborOffsets) {
      const nx = cutTileX + dx;
      const ny = sy + dy;
      if (nx < minCanopyX || nx > maxCanopyX || ny < minCanopyY || ny > maxCanopyY) {
        continue;
      }
      if (!world.inBounds(nx, ny) || !isTargetLeaf(world.getFg(nx, ny))) {
        continue;
      }
      if (isAdjacentToOtherTrunk(world, nx, ny, cutTileX)) {
        continue;
      }
      const key = tileKey(nx, ny);
      if (!visitedLeaves.has(key)) {
        visitedLeaves.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  const cardinalDirs: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  let head = 0;
  while (head < queue.length && trunkTiles.length + leafTiles.length < safeCap) {
    const curr = queue[head];
    head += 1;
    leafTiles.push(curr);

    for (const [dx, dy] of cardinalDirs) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (nx < minCanopyX || nx > maxCanopyX || ny < minCanopyY || ny > maxCanopyY) {
        continue;
      }
      if (!world.inBounds(nx, ny) || !isTargetLeaf(world.getFg(nx, ny))) {
        continue;
      }
      if (isAdjacentToOtherTrunk(world, nx, ny, cutTileX)) {
        continue;
      }
      const key = tileKey(nx, ny);
      if (!visitedLeaves.has(key)) {
        visitedLeaves.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  return {
    trunkTiles,
    leafTiles,
    allExtraTiles: [...trunkTiles, ...leafTiles],
  };
}

/**
 * Deterministic loot calculation for a felled tree (including the base trunk tile).
 * - 2 wood per trunk block (~10-14 wood for a 5-7 high tree)
 * - 1-2 guaranteed tree_sapling whenever at least 2 trunks or 3 leaves fall
 * - 1-3 plant_fiber from leaves
 */
export function computeTreeFellLoot(
  totalTrunkCount: number,
  leafCount: number,
  deterministicHint: number = 0,
  trunkBlockId: number = BLOCK_ID.TREE_TRUNK
): TreeFellLoot {
  const safeTrunks = Math.max(1, Math.floor(totalTrunkCount));
  const safeLeaves = Math.max(0, Math.floor(leafCount));

  const woodCount = safeTrunks * 2;
  let saplingCount = 0;
  if (safeTrunks >= 2 || safeLeaves >= 3) {
    saplingCount = safeTrunks >= 6 || (safeLeaves >= 10 && (deterministicHint & 1) === 0) ? 2 : 1;
  }
  const fiberCount =
    safeLeaves > 0 ? Math.max(1, Math.min(3, Math.round(safeLeaves / 4))) : 0;
  const items = getWoodAndSaplingItemsForTrunk(trunkBlockId);

  return {
    woodCount,
    saplingCount,
    fiberCount,
    woodItemId: items.woodItemId,
    saplingItemId: items.saplingItemId,
  };
}

/**
 * Deterministic bonus drop when harvesting a WILD_BUSH (in addition to its 2 plant_fiber drop):
 * ~20% healing_herb, ~15% wheat_seed (total 35% bonus chance).
 */
export function computeWildBushBonusDrop(
  tileX: number,
  tileY: number,
  worldSeed: number
): { readonly itemId: string; readonly count: number } | null {
  let h = (Math.imul(tileX | 0, 374761393) ^ Math.imul(tileY | 0, 668265263) ^ Math.imul(worldSeed | 0, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  const roll = (h ^ (h >>> 16)) % 100;
  if (roll < 20) {
    return { itemId: 'healing_herb', count: 1 };
  }
  if (roll < 35) {
    return { itemId: 'wheat_seed', count: 1 };
  }
  return null;
}

/**
 * Validates whether a sapling (Oak, Ash, Pine, or Palm) can be planted at (tileX, tileY):
 * - Target tile must be AIR.
 * - Tile directly below (tileY + 1) must match the sapling's biome ground rules.
 * - At least SAPLING_CLEARANCE_TILES (6) tiles directly above must be AIR.
 */
export function canPlantSapling(
  world: InteractionWorldGrid,
  tileX: number,
  tileY: number,
  saplingBlockId: number = BLOCK_ID.TREE_SAPLING
): boolean {
  if (!world.inBounds(tileX, tileY) || !world.inBounds(tileX, tileY + 1)) {
    return false;
  }
  if (world.getFg(tileX, tileY) !== BLOCK_ID.AIR) {
    return false;
  }

  const species = getSaplingSpecies(saplingBlockId) ?? 'forest';
  const below = world.getFg(tileX, tileY + 1);
  if (!isValidSaplingGround(species, below)) {
    return false;
  }

  for (let dy = 1; dy <= SAPLING_CLEARANCE_TILES; dy += 1) {
    const checkY = tileY - dy;
    if (!world.inBounds(tileX, checkY) || world.getFg(tileX, checkY) !== BLOCK_ID.AIR) {
      return false;
    }
  }

  return true;
}

/**
 * Grows a planted sapling (Oak, Ash, Pine, or Palm) at (tileX, tileY) into its matching biome tree.
 * Trunk tiles must be unobstructed (AIR above sapling); leaves only fill AIR tiles so player builds stay intact.
 */
export function growSaplingIntoTree(
  world: WorldData,
  tileX: number,
  tileY: number,
  height: number = DEFAULT_SAPLING_GROW_HEIGHT
): SaplingGrowResult {
  if (!world.inBounds(tileX, tileY) || !world.inBounds(tileX, tileY + 1)) {
    return { grown: false, changes: [] };
  }

  const currentFg = world.getFg(tileX, tileY);
  const detectedSpecies = getSaplingSpecies(currentFg);
  if (detectedSpecies === null && currentFg !== BLOCK_ID.AIR) {
    return { grown: false, changes: [] };
  }
  const species: TreeSpecies = detectedSpecies ?? 'forest';

  const below = world.getFg(tileX, tileY + 1);
  if (!isValidSaplingGround(species, below)) {
    return { grown: false, changes: [] };
  }

  const variant = (((tileX * 31 + tileY * 17) % 3) + 3) % 3 as 0 | 1 | 2;
  const planned =
    species === 'forest'
      ? planTreeBlocks(tileX, tileY, height)
      : planBiomeTreeBlocks(tileX, tileY, Math.max(5, height), species, variant);

  // Verify trunk column above base is strictly AIR/leaves (never grow through solid roof/blocks)
  for (const tile of planned) {
    if (!isTreeTrunkBlock(tile.blockId)) {
      continue;
    }
    if (!world.inBounds(tile.x, tile.y)) {
      return { grown: false, changes: [] };
    }
    if (tile.x === tileX && tile.y === tileY) {
      continue;
    }
    const existing = world.getFg(tile.x, tile.y);
    if (existing !== BLOCK_ID.AIR && !isTreeLeafBlock(existing)) {
      return { grown: false, changes: [] };
    }
  }

  const changes: AppliedBlockChange[] = [];
  for (const tile of planned) {
    if (!world.inBounds(tile.x, tile.y)) {
      continue;
    }
    const oldId = world.getFg(tile.x, tile.y);
    if (isTreeLeafBlock(tile.blockId) && oldId !== BLOCK_ID.AIR) {
      // Never overwrite existing solid blocks, stations, or other trunks with leaves
      if (isBlockSolid(oldId) || oldId !== BLOCK_ID.AIR) {
        continue;
      }
    }
    if (oldId === tile.blockId) {
      continue;
    }
    world.setFg(tile.x, tile.y, tile.blockId);
    changes.push({
      x: tile.x,
      y: tile.y,
      oldId,
      newId: tile.blockId,
    });
  }

  return {
    grown: changes.length > 0,
    changes,
  };
}

/**
 * Extracts exact packed tile keys ((y << 16) | x) for foreground tiles edited in saved WorldDelta entries.
 * Used on save restore so felled trees/harvested bushes stay cleared without affecting trees above underground tunnels.
 */
export function extractEditedFgTilesFromWorldDelta(
  entries: readonly ChunkDeltaEntry[],
  worldWidth: number,
  worldHeight: number
): Set<number> {
  const tiles = new Set<number>();

  for (const entry of entries) {
    const baseX = entry.cx * CHUNK_SIZE;
    const baseY = entry.cy * CHUNK_SIZE;
    if (entry.mode === 'delta') {
      for (const op of entry.changes) {
        if (op.layer !== 'fg') {
          continue;
        }
        const wx = baseX + op.lx;
        const wy = baseY + op.ly;
        if (wx >= 0 && wx < worldWidth && wy >= 0 && wy < worldHeight) {
          tiles.add((wy << 16) | (wx & 0xffff));
        }
      }
    } else {
      for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
        const wy = baseY + ly;
        if (wy < 0 || wy >= worldHeight) {
          continue;
        }
        for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
          const wx = baseX + lx;
          if (wx >= 0 && wx < worldWidth) {
            tiles.add((wy << 16) | (wx & 0xffff));
          }
        }
      }
    }
  }

  return tiles;
}

/**
 * Extracts world X columns touched by foreground edits in saved WorldDelta entries,
 * so SurfaceFloraGenerator skips stamping over columns already edited/cleared by the player.
 */
export function extractSkipColumnsFromWorldDelta(
  entries: readonly ChunkDeltaEntry[],
  worldWidth: number
): Set<number> {
  const cols = new Set<number>();

  for (const entry of entries) {
    const baseX = entry.cx * CHUNK_SIZE;
    if (entry.mode === 'delta') {
      for (const op of entry.changes) {
        if (op.layer !== 'fg') {
          continue;
        }
        const wx = baseX + op.lx;
        if (wx >= 0 && wx < worldWidth) {
          cols.add(wx);
        }
      }
    } else {
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const wx = baseX + lx;
        if (wx >= 0 && wx < worldWidth) {
          cols.add(wx);
        }
      }
    }
  }

  return cols;
}

/**
 * Scans WorldData for existing planted TREE_SAPLING tiles (e.g. after save load)
 * so they are re-registered into the live sapling growth queue.
 */
export function scanWorldSaplings(world: WorldData): TileCoord[] {
  const saplings: TileCoord[] = [];
  const fg = world.fgBlocks;
  const width = world.width;
  for (let idx = 0; idx < fg.length; idx += 1) {
    if (isSaplingBlock(fg[idx])) {
      const y = Math.floor(idx / width);
      const x = idx - y * width;
      saplings.push({ x, y });
    }
  }
  return saplings;
}
