import { BLOCK_ID } from '../data/BlockRegistry';
import type { ItemData, TileCoord } from '../data/types';

export interface VeinMineWorldGrid {
  readonly width: number;
  readonly height: number;
  inBounds(x: number, y: number): boolean;
  getFg(x: number, y: number): number;
}

/**
 * All mineable ore & crystal foreground blocks eligible for graduated Vein Mining (v3.6.2).
 * Normal terrain (stone, dirt, sand, bricks, wood, obsidian) is explicitly excluded.
 */
export const ORE_BLOCK_IDS: ReadonlySet<number> = new Set<number>([
  BLOCK_ID.COPPER_ORE,
  BLOCK_ID.IRON_ORE,
  BLOCK_ID.GOLD_ORE,
  BLOCK_ID.FIRE_IRON_ORE,
  BLOCK_ID.FIRE_CRYSTAL,
  BLOCK_ID.WATER_SILVER_ORE,
  BLOCK_ID.CORAL_CRYSTAL,
  BLOCK_ID.EARTH_ORE,
  BLOCK_ID.SKY_CRYSTAL,
  BLOCK_ID.METEOR_ORE,
  BLOCK_ID.METEOR_ORE_BLOCK,
  BLOCK_ID.FROST_IRON_ORE,
  BLOCK_ID.FROST_CRYSTAL,
  BLOCK_ID.THUNDER_ORE,
  BLOCK_ID.LIGHTNING_CRYSTAL,
  BLOCK_ID.SKY_ORE,
  BLOCK_ID.VOID_ORE,
  BLOCK_ID.SOLARIUM_ORE,
  BLOCK_ID.SHADOW_ORE,
  BLOCK_ID.ABYSS_CORE_ORE,
]);

export function isOreBlock(blockId: number): boolean {
  return ORE_BLOCK_IDS.has(blockId);
}

/**
 * Returns the maximum number of connected matching ore/crystal blocks a pickaxe can break
 * in one swing (including the primary mined block):
 * - Wooden / Stone Pickaxe (power <= 35): 1 (no chain)
 * - Copper / Iron Pickaxe (power 40..50): 3
 * - Gold Pickaxe (power 55): 6
 * - Fire / Frost / Volt Pickaxe (power 65..85): 10
 * - Ancient Pickaxe (power >= 90): 16
 */
export function getPickaxeMaxVeinBlocks(
  itemDef: Pick<ItemData, 'id' | 'toolRole' | 'subCategory' | 'pickaxePower'> | undefined
): number {
  if (!itemDef) {
    return 1;
  }
  const isPick = itemDef.toolRole === 'pickaxe' || itemDef.subCategory === 'pickaxe';
  if (!isPick) {
    return 1;
  }
  if (itemDef.id === 'pickaxe_bone_claw') {
    return 5;
  }
  const power = itemDef.pickaxePower ?? 0;
  if (power >= 90 || itemDef.id === 'ancient_pickaxe') {
    return 16;
  }
  if (power >= 65) {
    return 10;
  }
  if (power >= 55) {
    return 6;
  }
  if (power >= 40) {
    return 3;
  }
  return 1;
}

const NEIGHBOR_OFFSETS_8: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * Collects up to `maxBlocks` connected matching ore tiles (8-directional BFS) starting from
 * `(startX, startY)`. The starting coordinate is always included first even if the primary tile
 * was just cleared to AIR before `BLOCK_MINED` fired; every subsequent tile strictly matches
 * `oreBlockId` in `world.getFg(x, y)`.
 */
export function collectConnectedOreVein(
  world: VeinMineWorldGrid,
  startX: number,
  startY: number,
  oreBlockId: number,
  maxBlocks: number
): TileCoord[] {
  const cap = Math.max(1, Math.floor(maxBlocks));
  if (!isOreBlock(oreBlockId) || !world.inBounds(startX, startY)) {
    return [];
  }

  const result: TileCoord[] = [{ x: startX, y: startY }];
  if (cap === 1) {
    return result;
  }

  const visited = new Set<number>();
  const width = world.width;
  visited.add(startY * width + startX);

  let head = 0;
  while (head < result.length && result.length < cap) {
    const cur = result[head];
    head += 1;

    for (let i = 0; i < NEIGHBOR_OFFSETS_8.length && result.length < cap; i += 1) {
      const nx = cur.x + NEIGHBOR_OFFSETS_8[i][0];
      const ny = cur.y + NEIGHBOR_OFFSETS_8[i][1];
      if (!world.inBounds(nx, ny)) {
        continue;
      }
      const key = ny * width + nx;
      if (visited.has(key)) {
        continue;
      }
      if (world.getFg(nx, ny) !== oreBlockId) {
        continue;
      }
      visited.add(key);
      result.push({ x: nx, y: ny });
    }
  }

  return result;
}
