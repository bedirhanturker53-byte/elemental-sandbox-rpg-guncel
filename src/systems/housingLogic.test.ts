import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import {
  getSettlementTier,
  HOUSING_MAX_AREA,
  HOUSING_MIN_AREA,
  validateHousingRoom,
  type HousingWorldReader,
} from './housingLogic';

class MockHousingWorld implements HousingWorldReader {
  public readonly width: number;
  public readonly height: number;
  private readonly fg: Uint16Array;
  private readonly bg: Uint16Array;

  public constructor(width = 64, height = 64) {
    this.width = width;
    this.height = height;
    this.fg = new Uint16Array(width * height);
    this.bg = new Uint16Array(width * height);
  }

  public inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  public getFg(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return BLOCK_ID.AIR;
    }
    return this.fg[y * this.width + x];
  }

  public getBg(x: number, y: number): number {
    if (!this.inBounds(x, y)) {
      return BLOCK_ID.AIR;
    }
    return this.bg[y * this.width + x];
  }

  public setFg(x: number, y: number, id: number): void {
    if (this.inBounds(x, y)) {
      this.fg[y * this.width + x] = id;
    }
  }

  public setBg(x: number, y: number, id: number): void {
    if (this.inBounds(x, y)) {
      this.bg[y * this.width + x] = id;
    }
  }
}

function buildSampleRoom(
  world: MockHousingWorld,
  originX: number,
  originY: number,
  innerW: number,
  innerH: number,
  options?: {
    doorBlock?: number | null;
    includeLight?: boolean;
    includeTable?: boolean;
    includeChair?: boolean;
    bgWallCoverage?: number; // 0..1
  }
): { readonly centerX: number; readonly centerY: number } {
  const doorBlock = options?.doorBlock === undefined ? BLOCK_ID.WOODEN_DOOR_CLOSED : options.doorBlock;
  const includeLight = options?.includeLight ?? true;
  const includeTable = options?.includeTable ?? true;
  const includeChair = options?.includeChair ?? true;
  const bgWallCoverage = options?.bgWallCoverage ?? 1;

  const left = originX - 1;
  const right = originX + innerW;
  const top = originY - 1;
  const bottom = originY + innerH;

  // Solid outer shell
  for (let x = left; x <= right; x += 1) {
    world.setFg(x, top, BLOCK_ID.STONE);
    world.setFg(x, bottom, BLOCK_ID.STONE);
  }
  for (let y = top; y <= bottom; y += 1) {
    world.setFg(left, y, BLOCK_ID.STONE);
    world.setFg(right, y, BLOCK_ID.STONE);
  }

  // Interior air + background wall
  const totalTiles = innerW * innerH;
  const bgLimit = Math.floor(totalTiles * bgWallCoverage);
  let tileIdx = 0;
  for (let y = originY; y < originY + innerH; y += 1) {
    for (let x = originX; x < originX + innerW; x += 1) {
      world.setFg(x, y, BLOCK_ID.AIR);
      world.setBg(x, y, tileIdx < bgLimit ? 1 : BLOCK_ID.AIR);
      tileIdx += 1;
    }
  }

  // Door on left wall (2 tiles tall)
  if (doorBlock !== null) {
    world.setFg(left, bottom - 1, doorBlock);
    world.setFg(left, bottom - 2, doorBlock);
  }

  // Furniture on interior floor
  if (includeTable) {
    world.setFg(originX + 1, bottom - 1, BLOCK_ID.WOODEN_TABLE);
  }
  if (includeChair) {
    world.setFg(originX + 2, bottom - 1, BLOCK_ID.WOODEN_CHAIR);
  }
  if (includeLight) {
    world.setFg(originX + Math.floor(innerW / 2), originY + 1, BLOCK_ID.TORCH);
  }

  return {
    centerX: originX + Math.floor(innerW / 2),
    centerY: originY + Math.floor(innerH / 2),
  };
}

test('validateHousingRoom accepts a valid 8x6 furnished room with closed door and open door', () => {
  const world = new MockHousingWorld(64, 64);
  const { centerX, centerY } = buildSampleRoom(world, 10, 10, 8, 6);

  const resClosed = validateHousingRoom(world, centerX, centerY);
  assert.equal(resClosed.valid, true);
  assert.equal(resClosed.area, 48);
  assert.equal(resClosed.hasWalls, true);
  assert.equal(resClosed.hasDoor, true);
  assert.equal(resClosed.hasLight, true);
  assert.equal(resClosed.hasTable, true);
  assert.equal(resClosed.hasChair, true);
  assert.equal(resClosed.missingReasons.length, 0);
  assert.equal(resClosed.homeTileY, 15); // grounded right above bottom floor y=16

  // Opening the door must keep the room enclosed and valid
  world.setFg(9, 15, BLOCK_ID.WOODEN_DOOR_OPEN);
  world.setFg(9, 14, BLOCK_ID.WOODEN_DOOR_OPEN);
  const resOpen = validateHousingRoom(world, centerX, centerY);
  assert.equal(resOpen.valid, true);
  assert.equal(resOpen.area, 48);
  assert.equal(resOpen.roomId, resClosed.roomId);
});

test('validateHousingRoom rejects leaking/open rooms, too-small rooms, and too-large rooms', () => {
  // 1. Open hole in roof (leaks to world bounds / exceeds 305 scan cap)
  const leakingWorld = new MockHousingWorld(64, 64);
  const { centerX, centerY } = buildSampleRoom(leakingWorld, 10, 10, 8, 6);
  leakingWorld.setFg(12, 9, BLOCK_ID.AIR);
  const leakRes = validateHousingRoom(leakingWorld, centerX, centerY);
  assert.equal(leakRes.valid, false);
  assert.ok(leakRes.missingReasons.some((r) => r.includes('açık') || r.includes('kapalı')));

  // 2. Too small (4x4 = 16 < 20)
  const smallWorld = new MockHousingWorld(64, 64);
  const smallCenter = buildSampleRoom(smallWorld, 10, 10, 4, 4);
  const smallRes = validateHousingRoom(smallWorld, smallCenter.centerX, smallCenter.centerY);
  assert.equal(smallRes.valid, false);
  assert.equal(smallRes.area, 16);
  assert.ok(smallRes.area < HOUSING_MIN_AREA);
  assert.ok(smallRes.missingReasons.some((r) => r.includes('küçük')));

  // 3. Too large (20x17 = 340 > 300; capped at 305 tiles)
  const hugeWorld = new MockHousingWorld(64, 64);
  const hugeCenter = buildSampleRoom(hugeWorld, 5, 5, 20, 17);
  const hugeRes = validateHousingRoom(hugeWorld, hugeCenter.centerX, hugeCenter.centerY);
  assert.equal(hugeRes.valid, false);
  assert.ok(hugeRes.area > HOUSING_MAX_AREA || hugeRes.missingReasons.some((r) => r.includes('büyük')));
});

test('validateHousingRoom reports specific Turkish missingReasons for walls, door, light, table, and chair', () => {
  // Missing bg walls (< 95%)
  const noWallsWorld = new MockHousingWorld(64, 64);
  const c1 = buildSampleRoom(noWallsWorld, 10, 10, 8, 6, { bgWallCoverage: 0.75 });
  const r1 = validateHousingRoom(noWallsWorld, c1.centerX, c1.centerY);
  assert.equal(r1.valid, false);
  assert.equal(r1.hasWalls, false);
  assert.ok(r1.missingReasons.some((m) => m.includes('duvar')));

  // Missing door
  const noDoorWorld = new MockHousingWorld(64, 64);
  const c2 = buildSampleRoom(noDoorWorld, 10, 10, 8, 6, { doorBlock: null });
  const r2 = validateHousingRoom(noDoorWorld, c2.centerX, c2.centerY);
  assert.equal(r2.valid, false);
  assert.equal(r2.hasDoor, false);
  assert.ok(r2.missingReasons.some((m) => m.includes('Kapı')));

  // Missing light
  const noLightWorld = new MockHousingWorld(64, 64);
  const c3 = buildSampleRoom(noLightWorld, 10, 10, 8, 6, { includeLight: false });
  const r3 = validateHousingRoom(noLightWorld, c3.centerX, c3.centerY);
  assert.equal(r3.valid, false);
  assert.equal(r3.hasLight, false);
  assert.ok(r3.missingReasons.some((m) => m.includes('Işık')));

  // Missing table
  const noTableWorld = new MockHousingWorld(64, 64);
  const c4 = buildSampleRoom(noTableWorld, 10, 10, 8, 6, { includeTable: false });
  const r4 = validateHousingRoom(noTableWorld, c4.centerX, c4.centerY);
  assert.equal(r4.valid, false);
  assert.equal(r4.hasTable, false);
  assert.ok(r4.missingReasons.some((m) => m.includes('Masa')));

  // Missing chair
  const noChairWorld = new MockHousingWorld(64, 64);
  const c5 = buildSampleRoom(noChairWorld, 10, 10, 8, 6, { includeChair: false });
  const r5 = validateHousingRoom(noChairWorld, c5.centerX, c5.centerY);
  assert.equal(r5.valid, false);
  assert.equal(r5.hasChair, false);
  assert.ok(r5.missingReasons.some((m) => m.includes('Sandalye')));
});

test('getSettlementTier maps housed NPC counts to camp, outpost, village, town, and city', () => {
  assert.equal(getSettlementTier(0), 'camp');
  assert.equal(getSettlementTier(1), 'camp');
  assert.equal(getSettlementTier(2), 'outpost');
  assert.equal(getSettlementTier(3), 'village');
  assert.equal(getSettlementTier(4), 'town');
  assert.equal(getSettlementTier(5), 'town');
  assert.equal(getSettlementTier(6), 'city');
  assert.equal(getSettlementTier(10), 'city');
});
