import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import {
  buildOrganicLeafPixelGrid,
  computeLeafNeighborMask,
  computeLeafNeighborMaskFast,
  computeLeafVariationIndex,
  getLeafFrameKey,
  getLeafVariantForBlockId,
  getTrunkBranchFrameKey,
  getTrunkVariantForBlockId,
  isLeafBlockId,
  isTreeTrunkBlockId,
  LEAF_BIOME_PALETTES,
  LEAF_BIOME_VARIANTS,
  LEAF_BIT_BOTTOM,
  LEAF_BIT_LEFT,
  LEAF_BIT_RIGHT,
  LEAF_BIT_TOP,
  LEAF_TRUNK_JUNCTION_SHADOW_PALETTE,
  LEAF_TRUNK_JUNCTION_SHADOW_ROWS,
  LEAF_VARIATION_COUNT,
  TRUNK_BRANCH_PALETTES,
  TRUNK_BRANCH_TRANSITION_ROWS,
  TRUNK_CANOPY_SHADOW_PALETTE,
  TRUNK_CANOPY_SHADOW_ROWS,
} from './treeVisualLogic';

test('v3.4.1 computeLeafNeighborMask and computeLeafNeighborMaskFast produce exact 4-bit masks 0..15', () => {
  assert.equal(computeLeafNeighborMask(false, false, false, false), 0);
  assert.equal(computeLeafNeighborMask(true, false, false, false), LEAF_BIT_TOP);
  assert.equal(computeLeafNeighborMask(false, true, false, false), LEAF_BIT_RIGHT);
  assert.equal(computeLeafNeighborMask(false, false, true, false), LEAF_BIT_BOTTOM);
  assert.equal(computeLeafNeighborMask(false, false, false, true), LEAF_BIT_LEFT);
  assert.equal(computeLeafNeighborMask(true, true, true, true), 15);

  // Build a 3x3 cross of mixed biome leaves in a flat Uint8Array
  const w = 5;
  const h = 5;
  const fg = new Uint8Array(w * h);
  fg[2 * w + 2] = BLOCK_ID.TREE_LEAVES; // center
  fg[1 * w + 2] = BLOCK_ID.TREE_LEAVES; // top
  fg[2 * w + 3] = BLOCK_ID.PINE_TREE_LEAVES; // right
  fg[3 * w + 2] = BLOCK_ID.ASH_TREE_LEAVES; // bottom
  fg[2 * w + 1] = BLOCK_ID.PALM_TREE_LEAVES; // left

  assert.equal(computeLeafNeighborMaskFast(fg, w, h, 2, 2), 15);
  assert.equal(computeLeafNeighborMaskFast(fg, w, h, 2, 1), LEAF_BIT_BOTTOM);
  assert.equal(computeLeafNeighborMaskFast(fg, w, h, 3, 2), LEAF_BIT_LEFT);
  assert.equal(computeLeafNeighborMaskFast(fg, w, h, 2, 3), LEAF_BIT_TOP);
  assert.equal(computeLeafNeighborMaskFast(fg, w, h, 1, 2), LEAF_BIT_RIGHT);

  assert.equal(getLeafVariantForBlockId(BLOCK_ID.TREE_LEAVES), 'forest');
  assert.equal(getLeafVariantForBlockId(BLOCK_ID.ASH_TREE_LEAVES), 'ash');
  assert.equal(getLeafVariantForBlockId(BLOCK_ID.PINE_TREE_LEAVES), 'pine');
  assert.equal(getLeafVariantForBlockId(BLOCK_ID.PALM_TREE_LEAVES), 'palm');
  assert.equal(getLeafVariantForBlockId(BLOCK_ID.DIRT), null);
  assert.equal(getTrunkVariantForBlockId(BLOCK_ID.TREE_TRUNK), 'forest');
  assert.equal(getTrunkVariantForBlockId(BLOCK_ID.ASH_TREE_TRUNK), 'ash');
  assert.equal(getTrunkVariantForBlockId(BLOCK_ID.PINE_TREE_TRUNK), 'pine');
  assert.equal(getTrunkVariantForBlockId(BLOCK_ID.PALM_TREE_TRUNK), 'palm');
  assert.equal(getTrunkVariantForBlockId(BLOCK_ID.STONE), null);
  assert.equal(isLeafBlockId(BLOCK_ID.PINE_TREE_LEAVES), true);
  assert.equal(isTreeTrunkBlockId(BLOCK_ID.TREE_TRUNK), true);
  assert.equal(isTreeTrunkBlockId(BLOCK_ID.PALM_TREE_TRUNK), true);
  assert.equal(isTreeTrunkBlockId(BLOCK_ID.STONE), false);
});

test('v4.0.1 buildOrganicLeafPixelGrid builds rounded, seamless, multi-variation 16x16 grids across all 4 biomes and 16 masks', () => {
  const validTokens = new Set(['.', 'O', 'D', 'M', 'L', 'H']);

  for (const variant of LEAF_BIOME_VARIANTS) {
    assert.ok(LEAF_BIOME_PALETTES[variant].O);

    for (let mask = 0; mask < 16; mask += 1) {
      assert.equal(getLeafFrameKey(variant, mask), `tile_leaves_${variant}_${mask}`);
      assert.equal(getLeafFrameKey(variant, mask, 0), `tile_leaves_${variant}_${mask}`);
      assert.equal(getLeafFrameKey(variant, mask, 2), `tile_leaves_${variant}_${mask}_v2`);

      for (let v = 0; v < LEAF_VARIATION_COUNT; v += 1) {
        const grid = buildOrganicLeafPixelGrid(variant, mask, v);
        assert.equal(grid.length, 16, `${variant} mask ${mask} v${v} must have 16 rows`);

        for (let y = 0; y < 16; y += 1) {
          assert.equal(grid[y].length, 16, `${variant} mask ${mask} v${v} row ${y} must be 16 chars`);
          for (let x = 0; x < 16; x += 1) {
            assert.equal(
              validTokens.has(grid[y][x]),
              true,
              `Unexpected token '${grid[y][x]}' in ${variant} mask ${mask} v${v}`
            );
          }
        }
      }
    }

    // Interior tile (mask === 15) must have ZERO transparent '.' and ZERO outer outline 'O' across all 4 variations
    const interiorGrids: string[] = [];
    for (let v = 0; v < LEAF_VARIATION_COUNT; v += 1) {
      const interior = buildOrganicLeafPixelGrid(variant, 15, v);
      for (let y = 0; y < 16; y += 1) {
        assert.equal(interior[y].includes('.'), false, `${variant} mask 15 v${v} must be seamless`);
        assert.equal(interior[y].includes('O'), false, `${variant} mask 15 v${v} must have no interior outline`);
      }
      interiorGrids.push(interior.join(''));
    }
    // Distinct coordinate variations prevent square tile repetition
    assert.equal(new Set(interiorGrids).size, LEAF_VARIATION_COUNT);

    // Top-left exposed outer corner (hasRight + hasBottom = mask 6) must be deeply rounded (zero sharp 90° corner)
    const tlCorner = buildOrganicLeafPixelGrid(variant, LEAF_BIT_RIGHT | LEAF_BIT_BOTTOM, 0);
    assert.equal(tlCorner[0][0], '.', `${variant} TL corner (0,0) must be rounded`);
    assert.equal(tlCorner[0][1], '.', `${variant} TL corner (1,0) must be rounded`);
    assert.equal(tlCorner[1][0], '.', `${variant} TL corner (0,1) must be rounded`);
    assert.equal(tlCorner[1][1], '.', `${variant} TL corner (1,1) must be rounded`);
    // Connected right & bottom inner edges must remain seamless (no outline on x=15 middle or y=15 middle)
    assert.notEqual(tlCorner[8][15], 'O', `${variant} connected right seam must not have outline`);
    assert.notEqual(tlCorner[15][8], 'O', `${variant} connected bottom seam must not have outline`);

    // Isolated outer canopy puff (mask === 0) must carve rounded transparent outer corners and draw silhouette outline
    const isolated = buildOrganicLeafPixelGrid(variant, 0);
    assert.equal(isolated[0][0], '.', `${variant} mask 0 top-left corner must be rounded/transparent`);
    assert.equal(isolated[0][15], '.', `${variant} mask 0 top-right corner must be rounded/transparent`);
    assert.equal(isolated[15][0], '.', `${variant} mask 0 bottom-left corner must be rounded/transparent`);
    assert.equal(isolated[15][15], '.', `${variant} mask 0 bottom-right corner must be rounded/transparent`);
    assert.equal(
      isolated.some((row) => row.includes('O')),
      true,
      `${variant} mask 0 must have organic silhouette outline`
    );

    // Trunk branch transition overlay palette & key
    assert.equal(getTrunkBranchFrameKey(variant), `tile_trunk_branch_${variant}`);
    assert.ok(TRUNK_BRANCH_PALETTES[variant].B);
    for (const row of TRUNK_BRANCH_TRANSITION_ROWS) {
      assert.equal(row.length, 16);
      for (const ch of row) {
        assert.equal(ch === '.' || ch in TRUNK_BRANCH_PALETTES[variant], true);
      }
    }
  }

  // Deterministic tile-coordinate variation selector stays in [0..3] even for negative coords
  const seenVars = new Set<number>();
  for (let tx = -4; tx <= 12; tx += 1) {
    for (let ty = -4; ty <= 12; ty += 1) {
      const idx = computeLeafVariationIndex(tx, ty);
      assert.ok(idx >= 0 && idx < LEAF_VARIATION_COUNT);
      seenVars.add(idx);
    }
  }
  assert.equal(seenVars.size, LEAF_VARIATION_COUNT);

  // Trunk canopy cast shadow & leaf-trunk junction shadow overlays are valid 16x16 grids
  assert.equal(TRUNK_CANOPY_SHADOW_ROWS.length, 16);
  for (const row of TRUNK_CANOPY_SHADOW_ROWS) {
    assert.equal(row.length, 16);
    for (const ch of row) {
      assert.equal(ch === '.' || ch in TRUNK_CANOPY_SHADOW_PALETTE, true);
    }
  }
  assert.equal(LEAF_TRUNK_JUNCTION_SHADOW_ROWS.length, 16);
  for (const row of LEAF_TRUNK_JUNCTION_SHADOW_ROWS) {
    assert.equal(row.length, 16);
    for (const ch of row) {
      assert.equal(ch === '.' || ch in LEAF_TRUNK_JUNCTION_SHADOW_PALETTE, true);
    }
  }
});
