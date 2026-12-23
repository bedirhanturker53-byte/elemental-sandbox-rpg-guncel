import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../../data/BlockRegistry';
import { TILE_SIZE } from '../../world/ChunkPoolLogic';
import {
  activateProjectileSlot,
  allocateProjectileSlot,
  createProjectileSlot,
  PROJECTILE_POOL_CAPACITY,
  projectileHitsCircle,
  stepProjectile,
  type ProjectileBlockGrid,
} from './projectileLogic';

function createTestGrid(solidTiles: ReadonlyArray<readonly [number, number]> = []): ProjectileBlockGrid {
  const solidSet = new Set(solidTiles.map(([x, y]) => `${x},${y}`));
  return {
    width: 100,
    height: 100,
    getFg(x: number, y: number): number {
      return solidSet.has(`${x},${y}`) ? BLOCK_ID.STONE : BLOCK_ID.AIR;
    },
  };
}

test('ProjectilePool slot allocator uses fixed 64 capacity and recycles oldest slot when full', () => {
  const slots = Array.from({ length: PROJECTILE_POOL_CAPACITY }, () => createProjectileSlot());
  assert.equal(slots.length, 64);

  for (let i = 0; i < PROJECTILE_POOL_CAPACITY; i += 1) {
    const idx = allocateProjectileSlot(slots);
    assert.equal(idx, i);
    activateProjectileSlot(slots[idx], {
      kind: 'bow_arrow',
      x: 100,
      y: 100,
      vx: 200,
      vy: 0,
      damage: 12,
      isCrit: false,
      label: 'Ok',
    });
    slots[idx].ageSec = i === 17 ? 1.9 : 0.2;
  }

  // Pool is full -> must recycle oldest slot (index 17)
  const recycledIndex = allocateProjectileSlot(slots);
  assert.equal(recycledIndex, 17);
});

test('Bow arrows follow parabolic gravity arc and rotate along velocity while staff projectiles fly straight with zero gravity', () => {
  const grid = createTestGrid();

  const arrow = createProjectileSlot();
  activateProjectileSlot(arrow, {
    kind: 'bow_arrow',
    x: 160,
    y: 160,
    vx: 300,
    vy: -40,
    damage: 15,
    isCrit: false,
    label: 'Ok',
  });
  const initialArrowRot = arrow.rotationRad;
  assert.ok(arrow.gravity > 0);

  for (let i = 0; i < 10; i += 1) {
    assert.equal(stepProjectile(arrow, grid, 0.03), 'alive');
  }
  assert.ok(arrow.vy > -40);
  assert.ok(arrow.rotationRad > initialArrowRot);

  const orb = createProjectileSlot();
  activateProjectileSlot(orb, {
    kind: 'staff_orb',
    x: 160,
    y: 160,
    vx: 200,
    vy: 0,
    damage: 28,
    isCrit: false,
    label: 'Enerji Küresi',
  });
  assert.equal(orb.gravity, 0);
  assert.equal(orb.aoeRadiusPx, 2.5 * TILE_SIZE);

  for (let i = 0; i < 10; i += 1) {
    assert.equal(stepProjectile(orb, grid, 0.03), 'alive');
  }
  assert.equal(orb.vy, 0);
  assert.equal(orb.y, 160);
  assert.ok(orb.x > 210);
});

test('Projectile collides cleanly with solid foreground tiles and target circles, and expires after TTL', () => {
  const grid = createTestGrid([[12, 10]]); // solid stone at x=[192..208), y=[160..176)
  const bolt = createProjectileSlot();
  activateProjectileSlot(bolt, {
    kind: 'staff_bolt',
    x: 170,
    y: 168,
    vx: 300,
    vy: 0,
    damage: 16,
    isCrit: false,
    label: 'Enerji Mermisi',
  });

  // Check circle hit before wall
  assert.equal(projectileHitsCircle(bolt, 174, 168, 10), true);
  assert.equal(projectileHitsCircle(bolt, 260, 168, 10), false);

  // Move into solid tile at x=192..208
  let hitWall = false;
  for (let i = 0; i < 10; i += 1) {
    const res = stepProjectile(bolt, grid, 0.03);
    if (res === 'hit_block') {
      hitWall = true;
      break;
    }
  }
  assert.equal(hitWall, true);
  assert.equal(bolt.active, false);

  // Verify TTL expiration
  const expiring = createProjectileSlot();
  activateProjectileSlot(expiring, {
    kind: 'staff_bolt',
    x: 80,
    y: 80,
    vx: 40,
    vy: 0,
    damage: 10,
    isCrit: false,
    label: 'Enerji Mermisi',
    ttlSec: 0.08,
  });
  assert.equal(stepProjectile(expiring, grid, 0.04), 'alive');
  assert.equal(stepProjectile(expiring, grid, 0.05), 'expired');
  assert.equal(expiring.active, false);
});

test('v4.3.0 abyss_crescent passes cleanly through solid blocks while abyss_rend_wave has pierce 4', () => {
  const solidWallGrid = createTestGrid([
    [12, 10],
    [13, 10],
    [14, 10],
  ]);

  const crescent = createProjectileSlot();
  activateProjectileSlot(crescent, {
    kind: 'abyss_crescent',
    x: 170,
    y: 168,
    vx: 300,
    vy: 0,
    damage: 45,
    isCrit: false,
    label: 'Uçurum Hilali',
  });
  assert.equal(crescent.pierceRemaining, 3);
  for (let i = 0; i < 12; i += 1) {
    const res = stepProjectile(crescent, solidWallGrid, 0.03);
    assert.equal(res, 'alive', 'abyss_crescent must phase through solid tiles without colliding');
  }
  assert.ok(crescent.x > 250, 'abyss_crescent must travel cleanly past the solid wall');

  const rendWave = createProjectileSlot();
  activateProjectileSlot(rendWave, {
    kind: 'abyss_rend_wave',
    x: 170,
    y: 168,
    vx: 360,
    vy: 0,
    damage: 90,
    isCrit: true,
    label: 'Uçurum Yarığı',
  });
  assert.equal(rendWave.pierceRemaining, 4);
  assert.equal(rendWave.gravity, 0);
  assert.equal(rendWave.ttlSec, 2.6);
});

