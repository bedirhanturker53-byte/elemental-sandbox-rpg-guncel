import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOCK_DEFINITIONS,
  BLOCK_FOOTPRINT_H_LUT,
  BLOCK_FOOTPRINT_W_LUT,
  BLOCK_ID,
  BLOCK_STATION_WORLD_FRAME_LUT,
  getBlockById,
  WALL_ID,
} from '../data/BlockRegistry';
import { WorldData } from '../world/WorldData';
import { scanNearbyStations } from './craftingLogic';
import {
  canPlaceMultiTileBlock,
  findMultiTileAnchorAt,
  findUnsupportedBlocksOnWallBreak,
  findUnsupportedMultiTileStations,
  getBlockFootprint,
  isMultiTileBlock,
  isReplaceableFloraBlock,
} from './stationFootprintLogic';

function createFlatTestWorld(width = 40, floorY = 16): WorldData {
  const world = new WorldData('small');
  for (let x = 0; x < width; x += 1) {
    world.setFg(x, floorY, BLOCK_ID.GRASS);
    for (let y = floorY + 1; y < floorY + 8; y += 1) {
      world.setFg(x, y, BLOCK_ID.DIRT);
    }
  }
  return world;
}

test('v3.0.2 BlockRegistry assigns exact 2x1, 2x2, and 3x2 footprints to all 14 crafting/forging stations while keeping chests 1x1', () => {
  const expectedFootprints: ReadonlyArray<readonly [number, number, number]> = [
    // 2x1
    [BLOCK_ID.WORKBENCH, 2, 1],
    [BLOCK_ID.ANVIL, 2, 1],
    [BLOCK_ID.ADVANCED_ANVIL, 2, 1],
    [BLOCK_ID.CAMPFIRE, 2, 1],
    // 2x2
    [BLOCK_ID.ALCHEMY_TABLE, 2, 2],
    [BLOCK_ID.LOOM, 2, 2],
    [BLOCK_ID.MECHANICAL_WORKBENCH, 2, 2],
    [BLOCK_ID.ENCHANTING_TABLE, 2, 2],
    [BLOCK_ID.JEWELCRAFTING_TABLE, 2, 2],
    [BLOCK_ID.TINKERER_WORKBENCH, 2, 2],
    // 3x2
    [BLOCK_ID.FURNACE, 3, 2],
    [BLOCK_ID.ADVANCED_FURNACE, 3, 2],
    [BLOCK_ID.ELEMENTAL_FORGE, 3, 2],
    [BLOCK_ID.ANCIENT_FORGE, 3, 2],
  ];

  for (const [id, w, h] of expectedFootprints) {
    const def = getBlockById(id);
    assert.ok(def, `Missing block definition for id ${id}`);
    assert.deepEqual(getBlockFootprint(def), { width: w, height: h });
    assert.equal(isMultiTileBlock(def), true);
    assert.equal(BLOCK_FOOTPRINT_W_LUT[id], w);
    assert.equal(BLOCK_FOOTPRINT_H_LUT[id], h);
    assert.equal(BLOCK_STATION_WORLD_FRAME_LUT[id], `station_world_${def.key}`);
  }

  // Chests strictly remain 1x1 for ChestSystem coordinate safety
  assert.deepEqual(getBlockFootprint(getBlockById(BLOCK_ID.WOODEN_CHEST)), { width: 1, height: 1 });
  assert.equal(isMultiTileBlock(getBlockById(BLOCK_ID.WOODEN_CHEST)), false);
  assert.equal(BLOCK_STATION_WORLD_FRAME_LUT[BLOCK_ID.WOODEN_CHEST], null);

  // Confirm total count of multi-tile blocks is exactly 19 (14 stations + 5 v3.6.0 display/decor blocks)
  const multiTileCount = BLOCK_DEFINITIONS.filter((d) => isMultiTileBlock(d)).length;
  assert.equal(multiTileCount, 19);
});

test('v3.0.2 canPlaceMultiTileBlock allows 2x1, 2x2, and 3x2 placement on solid ground and wooden platforms, and auto-clears replaceable surface flora', () => {
  const world = createFlatTestWorld(40, 16);

  // Place surface flora on top of solid grass
  world.setFg(10, 15, BLOCK_ID.TALL_GRASS);
  world.setFg(11, 15, BLOCK_ID.WILD_FLOWER_RED);
  world.setFg(12, 15, BLOCK_ID.FOREST_MUSHROOM);

  assert.equal(isReplaceableFloraBlock(BLOCK_ID.TALL_GRASS), true);
  assert.equal(isReplaceableFloraBlock(BLOCK_ID.WILD_FLOWER_RED), true);
  assert.equal(isReplaceableFloraBlock(BLOCK_ID.DIRT), false);

  // 3x2 Furnace anchored at (10, 15) over grass+flowers+mushroom should succeed & list all 3 flora tiles to clear
  const furnaceCheck = canPlaceMultiTileBlock(world, 10, 15, 3, 2, getBlockById);
  assert.equal(furnaceCheck.ok, true);
  assert.equal(furnaceCheck.reason, 'ok');
  assert.equal(furnaceCheck.floraTilesToClear.length, 3);

  // 2x1 Workbench on wooden platforms at y=11 (supported by platforms at y=12)
  world.setFg(20, 12, BLOCK_ID.WOODEN_PLATFORM);
  world.setFg(21, 12, BLOCK_ID.WOODEN_PLATFORM);
  const platformCheck = canPlaceMultiTileBlock(world, 20, 11, 2, 1, getBlockById);
  assert.equal(platformCheck.ok, true);
  assert.equal(platformCheck.reason, 'ok');
});

test('v3.0.2 canPlaceMultiTileBlock strictly rejects air, water, grass, flowers, or partial floor gaps with needs_solid_ground', () => {
  const world = createFlatTestWorld(40, 16);

  // Mid-air placement (support row is AIR)
  const airCheck = canPlaceMultiTileBlock(world, 10, 12, 2, 1, getBlockById);
  assert.equal(airCheck.ok, false);
  assert.equal(airCheck.reason, 'needs_solid_ground');

  // Floating over a 1-tile pit gap on the right side of a 3x2 station
  world.setFg(12, 16, BLOCK_ID.AIR);
  const gapCheck = canPlaceMultiTileBlock(world, 10, 15, 3, 2, getBlockById);
  assert.equal(gapCheck.ok, false);
  assert.equal(gapCheck.reason, 'needs_solid_ground');

  // Sitting on top of tall_grass or flower (non-solid support!)
  world.setFg(15, 15, BLOCK_ID.TALL_GRASS);
  world.setFg(16, 15, BLOCK_ID.WILD_FLOWER_BLUE);
  const onGrassCheck = canPlaceMultiTileBlock(world, 15, 14, 2, 1, getBlockById);
  assert.equal(onGrassCheck.ok, false);
  assert.equal(onGrassCheck.reason, 'needs_solid_ground');

  // Sitting on water (non-solid support!)
  world.setFg(18, 16, BLOCK_ID.WATER);
  world.setFg(19, 16, BLOCK_ID.WATER);
  const onWaterCheck = canPlaceMultiTileBlock(world, 18, 15, 2, 1, getBlockById);
  assert.equal(onWaterCheck.ok, false);
  assert.equal(onWaterCheck.reason, 'needs_solid_ground');

  // Overlapping an existing multi-tile station
  world.setFg(5, 15, BLOCK_ID.FURNACE);
  const overlapCheck = canPlaceMultiTileBlock(world, 7, 15, 2, 1, getBlockById);
  assert.equal(overlapCheck.ok, false);
  assert.equal(overlapCheck.reason, 'overlaps_station');
});

test('v3.0.2 findMultiTileAnchorAt resolves clicks/mining on upper-right tiles and findUnsupportedMultiTileStations cascades drops when floor is mined', () => {
  const world = createFlatTestWorld(40, 16);

  // Place a single bottom-left anchor for a 3x2 Furnace at (10, 15) -> covers x:10..12, y:14..15
  world.setFg(10, 15, BLOCK_ID.FURNACE);

  // Clicking/mining top-right tile (12, 14) must resolve back to anchor (10, 15)
  const hitTopRight = findMultiTileAnchorAt(world, 12, 14, getBlockById);
  assert.deepEqual(hitTopRight, {
    anchorX: 10,
    anchorY: 15,
    blockId: BLOCK_ID.FURNACE,
    width: 3,
    height: 2,
  });

  // Tile outside footprint (13, 14) must return null
  assert.equal(findMultiTileAnchorAt(world, 13, 14, getBlockById), null);

  // scanNearbyStations detects Furnace when standing near the right edge of the 3x2 station
  const nearby = scanNearbyStations(world, 14, 15, 5);
  assert.equal(nearby.furnace, 1);

  // Mining the right supporting grass block at (12, 16) must flag the 3x2 Furnace at (10, 15) as unsupported
  world.setFg(12, 16, BLOCK_ID.AIR);
  const unsupported = findUnsupportedMultiTileStations(world, 12, 16, getBlockById);
  assert.equal(unsupported.length, 1);
  assert.equal(unsupported[0].anchorX, 10);
  assert.equal(unsupported[0].anchorY, 15);
  assert.equal(unsupported[0].blockId, BLOCK_ID.FURNACE);
});

test('v3.6.0 supports ceiling chandeliers, wall/floor weapon racks, ceiling/wall banners, and 1x1 floor-supported turrets with cascading support drop', () => {
  const world = createFlatTestWorld(40, 16);

  // Build ceiling beam at y=10 (x=10..15)
  for (let x = 10; x <= 15; x += 1) {
    world.setFg(x, 10, BLOCK_ID.STONE);
  }

  // 2x1 Chandelier requires solid ceiling above
  const chandFail = canPlaceMultiTileBlock(world, 20, 11, 2, 1, getBlockById, 'ceiling');
  assert.equal(chandFail.ok, false);
  assert.equal(chandFail.reason, 'needs_ceiling');

  const chandOk = canPlaceMultiTileBlock(world, 10, 11, 2, 1, getBlockById, 'ceiling');
  assert.equal(chandOk.ok, true);
  world.setFg(10, 11, BLOCK_ID.CHANDELIER_IRON);

  // Breaking ceiling tile (11, 10) drops the chandelier
  world.setFg(11, 10, BLOCK_ID.AIR);
  const droppedChand = findUnsupportedMultiTileStations(world, 11, 10, getBlockById);
  assert.equal(droppedChand.length, 1);
  assert.equal(droppedChand[0].blockId, BLOCK_ID.CHANDELIER_IRON);

  // 2x1 Weapon Rack on background wall (floating in mid-air with wall backing)
  world.setBg(25, 13, WALL_ID.STONE_WALL);
  world.setBg(26, 13, WALL_ID.STONE_WALL);
  const rackWallOk = canPlaceMultiTileBlock(world, 25, 13, 2, 1, getBlockById, 'wall_or_floor');
  assert.equal(rackWallOk.ok, true);
  world.setFg(25, 13, BLOCK_ID.WEAPON_RACK);

  // Breaking backing wall drops weapon rack
  world.setBg(25, 13, WALL_ID.NONE);
  const droppedRack = findUnsupportedBlocksOnWallBreak(world, 25, 13, getBlockById);
  assert.equal(droppedRack.length, 1);
  assert.equal(droppedRack[0].blockId, BLOCK_ID.WEAPON_RACK);

  // 1x1 Turret requires solid floor and drops when floor breaks
  const turretAir = canPlaceMultiTileBlock(world, 5, 12, 1, 1, getBlockById, 'floor');
  assert.equal(turretAir.ok, false);
  const turretFloor = canPlaceMultiTileBlock(world, 5, 15, 1, 1, getBlockById, 'floor');
  assert.equal(turretFloor.ok, true);
  world.setFg(5, 15, BLOCK_ID.TURRET_ARROW);
  world.setFg(5, 16, BLOCK_ID.AIR);
  const droppedTurret = findUnsupportedMultiTileStations(world, 5, 16, getBlockById);
  assert.equal(droppedTurret.length, 1);
  assert.equal(droppedTurret[0].blockId, BLOCK_ID.TURRET_ARROW);
});
