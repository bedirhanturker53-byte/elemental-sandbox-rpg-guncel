import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID } from '../../data/BlockRegistry';
import {
  createInitialPlayerBody,
  PLAYER_BODY_HEIGHT,
  TILE_SIZE,
  type PlayerInputState,
} from './playerPhysics';
import {
  getSpawnPixelPosition,
  stepTileCollisionPhysics,
  TILE_PLAYER_PHYSICS,
  type SolidTileGrid,
} from './tileCollision';

const IDLE_INPUT: PlayerInputState = {
  left: false,
  right: false,
  jumpPressed: false,
  jumpHeld: false,
};

class TestTileGrid implements SolidTileGrid {
  public readonly width: number;
  public readonly height: number;
  private readonly tiles: Uint16Array;

  public constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint16Array(width * height);
  }

  public getFg(x: number, y: number): number {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      return BLOCK_ID.AIR;
    }
    return this.tiles[y * this.width + x];
  }

  public setFg(x: number, y: number, id: number): void {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      return;
    }
    this.tiles[y * this.width + x] = id;
  }

  public fillRow(y: number, id: number): void {
    for (let x = 0; x < this.width; x += 1) {
      this.setFg(x, y, id);
    }
  }
}

describe('tileCollision pure tile-grid AABB physics', () => {
  it('drops player onto solid ground and rests cleanly without tunneling', () => {
    const grid = new TestTileGrid(20, 20);
    grid.fillRow(10, BLOCK_ID.GRASS);

    let body = createInitialPlayerBody(5 * TILE_SIZE, 6 * TILE_SIZE);
    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);
    }

    assert.equal(body.grounded, true);
    assert.equal(body.vy, 0);
    assert.equal(body.y + body.height, 10 * TILE_SIZE);
  });

  it('stops player cleanly against left and right solid walls without passing through', () => {
    const grid = new TestTileGrid(20, 20);
    grid.fillRow(10, BLOCK_ID.STONE);
    // Right wall at x = 8, Left wall at x = 3
    for (let ty = 6; ty < 10; ty += 1) {
      grid.setFg(8, ty, BLOCK_ID.STONE);
      grid.setFg(3, ty, BLOCK_ID.STONE);
    }

    const spawn = getSpawnPixelPosition({ x: 5, y: 9 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);

    // Run right into wall at tx = 8 (x = 128)
    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }
    assert.equal(body.x + body.width, 8 * TILE_SIZE);
    assert.equal(body.vx, 0);

    // Run left into wall at tx = 3 (right edge = 4 * 16 = 64)
    for (let i = 0; i < 90; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: true, right: false, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }
    assert.equal(body.x, 4 * TILE_SIZE);
    assert.equal(body.vx, 0);
  });

  it('zeroes upward vertical velocity when hitting a solid ceiling', () => {
    const grid = new TestTileGrid(20, 20);
    grid.fillRow(10, BLOCK_ID.STONE);
    // Low ceiling at ty = 6 (bottom edge at y = 7 * 16 = 112; leaves 48px = 3 tiles for 36px-tall hero)
    grid.fillRow(6, BLOCK_ID.STONE);

    const spawn = getSpawnPixelPosition({ x: 6, y: 9 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);
    assert.equal(body.grounded, true);

    // Jump straight up into the ceiling
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: true, jumpHeld: true },
      grid,
      1 / 60
    );
    assert.ok(body.vy < 0);

    let hitCeiling = false;
    for (let i = 0; i < 20; i += 1) {
      const prevVy = body.vy;
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: false, jumpPressed: false, jumpHeld: true },
        grid,
        1 / 60
      );
      if (prevVy < 0 && body.vy === 0 && body.y === 7 * TILE_SIZE) {
        hitCeiling = true;
        break;
      }
    }

    assert.equal(hitCeiling, true, 'Player should stop cleanly under ceiling with vy === 0');
    assert.ok(body.y >= 7 * TILE_SIZE, 'Player must not penetrate ceiling tile');
  });

  it('clamps player horizontally to world left and right boundaries', () => {
    const grid = new TestTileGrid(12, 16);
    grid.fillRow(10, BLOCK_ID.GRASS);

    let body = createInitialPlayerBody(16, 10 * TILE_SIZE - PLAYER_BODY_HEIGHT);
    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: true, right: false, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }
    assert.equal(body.x, 0);
    assert.equal(body.vx, 0);

    for (let i = 0; i < 160; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }
    assert.equal(body.x + body.width, grid.width * TILE_SIZE);
    assert.equal(body.vx, 0);
  });

  it('glides across flat tile seams without snagging and jumps at least 3.5 tiles high', () => {
    const grid = new TestTileGrid(40, 20);
    grid.fillRow(12, BLOCK_ID.GRASS);

    const spawn = getSpawnPixelPosition({ x: 2, y: 11 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);
    assert.equal(body.grounded, true);

    // Walk across 15 contiguous tiles without any velocity drop or snagging
    let prevX = body.x;
    for (let i = 0; i < 90; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
      assert.ok(body.x > prevX, `Frame ${i}: player snagged on tile seam at x=${body.x}`);
      assert.equal(body.grounded, true);
      prevX = body.x;
    }
    assert.ok(
      Math.abs(body.vx - TILE_PLAYER_PHYSICS.moveSpeed) < 0.01,
      `Expected full moveSpeed ${TILE_PLAYER_PHYSICS.moveSpeed}, got ${body.vx}`
    );

    // Measure peak jump height on open terrain (should be >= 3.5 tiles = 56 px)
    const startY = body.y;
    let minY = startY;
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: true, jumpHeld: true },
      grid,
      1 / 60
    );
    for (let i = 0; i < 45; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: false, jumpPressed: false, jumpHeld: true },
        grid,
        1 / 60
      );
      if (body.y < minY) {
        minY = body.y;
      }
    }

    const peakHeightPx = startY - minY;
    assert.ok(
      peakHeightPx >= 3.5 * TILE_SIZE,
      `Expected peak jump height >= 56 px (3.5 tiles), got ${peakHeightPx.toFixed(1)} px`
    );
  });

  it('v2.2.0 Auto-Step smoothly climbs a 1-block step without pressing jump', () => {
    const grid = new TestTileGrid(24, 20);
    grid.fillRow(10, BLOCK_ID.GRASS);
    // 1-block step starting at tx = 8..15 on row ty = 9
    for (let x = 8; x <= 15; x += 1) {
      grid.setFg(x, 9, BLOCK_ID.GRASS);
    }

    const spawn = getSpawnPixelPosition({ x: 5, y: 9 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);
    assert.equal(body.grounded, true);
    assert.equal(body.y + body.height, 10 * TILE_SIZE);

    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }

    assert.equal(body.grounded, true);
    assert.equal(body.y + body.height, 9 * TILE_SIZE, 'Hero must stand cleanly on top of the 1-block step');
    assert.ok(body.x > 8 * TILE_SIZE, `Hero should advance past step edge, got x=${body.x}`);
  });

  it('v2.2.0 Auto-Step does NOT climb a 2-block wall', () => {
    const grid = new TestTileGrid(24, 20);
    grid.fillRow(10, BLOCK_ID.STONE);
    grid.setFg(8, 9, BLOCK_ID.STONE);
    grid.setFg(8, 8, BLOCK_ID.STONE);

    const spawn = getSpawnPixelPosition({ x: 5, y: 9 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);

    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }

    assert.equal(body.x + body.width, 8 * TILE_SIZE);
    assert.equal(body.y + body.height, 10 * TILE_SIZE);
    assert.equal(body.vx, 0);
  });

  it('v2.2.0 Auto-Step blocks stepping up when a low ceiling leaves insufficient headroom', () => {
    const grid = new TestTileGrid(24, 20);
    grid.fillRow(10, BLOCK_ID.STONE);
    // 1-block step at tx = 8, ty = 9
    grid.setFg(8, 9, BLOCK_ID.STONE);
    // Low ceiling at ty = 6 above step (leaves only 32px = 2 tiles < 36px hero height!)
    grid.setFg(8, 6, BLOCK_ID.STONE);

    const spawn = getSpawnPixelPosition({ x: 5, y: 9 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    body = stepTileCollisionPhysics(body, IDLE_INPUT, grid, 1 / 60);

    for (let i = 0; i < 60; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }

    assert.equal(body.x + body.width, 8 * TILE_SIZE, 'Hero must stop instead of clipping into low ceiling');
    assert.equal(body.y + body.height, 10 * TILE_SIZE);
    assert.equal(body.vx, 0);
  });

  it('v2.3.1 14x40 Terraria hero fits cleanly through 3-block (48px) doorway and jumps >= 4.3 tiles high', () => {
    const grid = new TestTileGrid(28, 20);
    grid.fillRow(12, BLOCK_ID.STONE);
    // Build a 3-block doorway at tx = 10: floor at ty = 12, open air at ty = 9, 10, 11 (48px), lintel at ty = 8
    grid.setFg(10, 8, BLOCK_ID.STONE);
    grid.setFg(10, 7, BLOCK_ID.STONE);

    const spawn = getSpawnPixelPosition({ x: 6, y: 11 });
    let body = createInitialPlayerBody(spawn.x, spawn.y);
    assert.equal(body.width, 14);
    assert.equal(body.height, 40);

    // Walk cleanly right through the 3-block doorway at tx = 10
    for (let i = 0; i < 90; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: true, jumpPressed: false, jumpHeld: false },
        grid,
        1 / 60
      );
    }
    assert.ok(body.x > 11 * TILE_SIZE, `14x40 hero must pass cleanly through 3-block door, got x=${body.x}`);
    assert.equal(body.grounded, true);

    // Measure open-air jump peak height (>= 4.3 tiles = 68.8 px)
    const startY = body.y;
    let minY = startY;
    body = stepTileCollisionPhysics(
      body,
      { left: false, right: false, jumpPressed: true, jumpHeld: true },
      grid,
      1 / 60
    );
    for (let i = 0; i < 48; i += 1) {
      body = stepTileCollisionPhysics(
        body,
        { left: false, right: false, jumpPressed: false, jumpHeld: true },
        grid,
        1 / 60
      );
      if (body.y < minY) {
        minY = body.y;
      }
    }
    const peakTiles = (startY - minY) / TILE_SIZE;
    assert.ok(peakTiles >= 4.3, `Expected 14x40 hero peak jump >= 4.3 tiles, got ${peakTiles.toFixed(2)}`);
  });
});


