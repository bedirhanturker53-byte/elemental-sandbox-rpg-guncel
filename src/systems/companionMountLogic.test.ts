import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_MOUNT_IDS,
  ALL_PET_IDS,
  buildCompanionHudSummary,
  canActivateMount,
  getMountProfile,
  getMountTooltipLines,
  getPetProfile,
  getPetTooltipLines,
  MOUNT_PROFILES,
  PET_FOLLOW_TELEPORT_DISTANCE_PX,
  PET_PROFILES,
  resolveCombinedOreSenseRadius,
  resolveEffectiveCompanionBonuses,
  stepMountFlightFuel,
  stepPetFollowPosition,
} from './companionMountLogic';
import { createEmptyEquipmentState } from './InventorySystem';

test('all 5 pets have distinct dynamic light radii, colors, and passive bonuses', () => {
  assert.equal(ALL_PET_IDS.length, 5);
  assert.equal(PET_PROFILES.pet_ember_wisp.lightRadiusTiles, 7);
  assert.equal(PET_PROFILES.pet_ember_wisp.fireResistanceBonus, 0.1);
  assert.equal(PET_PROFILES.pet_frost_sprite.lightRadiusTiles, 7);
  assert.equal(PET_PROFILES.pet_frost_sprite.manaRegenBonusPct, 0.12);
  assert.equal(PET_PROFILES.pet_forest_owl.lightRadiusTiles, 6);
  assert.equal(PET_PROFILES.pet_forest_owl.magnetRadiusBonusPct, 0.18);
  assert.equal(PET_PROFILES.pet_crystal_beetle.lightRadiusTiles, 8.5);
  assert.equal(PET_PROFILES.pet_crystal_beetle.oreSenseRadiusTiles, 7);
  assert.equal(PET_PROFILES.pet_ancient_lantern.lightRadiusTiles, 10);
  assert.equal(PET_PROFILES.pet_ancient_lantern.hpRegenPerSec, 1.0);

  for (const petId of ALL_PET_IDS) {
    const profile = getPetProfile(petId);
    assert.ok(profile);
    assert.ok(profile.lightRadiusTiles >= 6 && profile.lightRadiusTiles <= 10);
    assert.ok(getPetTooltipLines(petId).length >= 3);
  }
});

test('all 4 mounts expose distinct traversal stats and tooltip lines', () => {
  assert.equal(ALL_MOUNT_IDS.length, 4);
  assert.equal(MOUNT_PROFILES.mount_forest_stag.speedMultiplier, 1.45);
  assert.equal(MOUNT_PROFILES.mount_forest_stag.jumpMultiplier, 1.22);
  assert.equal(MOUNT_PROFILES.mount_forest_stag.fallDamageMultiplier, 0.5);

  assert.equal(MOUNT_PROFILES.mount_ember_hound.speedMultiplier, 1.58);
  assert.equal(MOUNT_PROFILES.mount_ember_hound.lavaDamageMultiplier, 0.25);

  assert.equal(MOUNT_PROFILES.mount_frost_wolf.speedMultiplier, 1.55);
  assert.equal(MOUNT_PROFILES.mount_frost_wolf.iceTraction, true);
  assert.ok(MOUNT_PROFILES.mount_frost_wolf.chargeKnockback > 0);

  assert.equal(MOUNT_PROFILES.mount_cloud_glider.speedMultiplier, 1.42);
  assert.equal(MOUNT_PROFILES.mount_cloud_glider.fallDamageMultiplier, 0);
  assert.equal(MOUNT_PROFILES.mount_cloud_glider.flightFuelMaxSec, 2.4);
  assert.equal(MOUNT_PROFILES.mount_cloud_glider.flightFuelRegenPerSec, 1.8);

  for (const mountId of ALL_MOUNT_IDS) {
    const profile = getMountProfile(mountId);
    assert.ok(profile);
    const lines = getMountTooltipLines(mountId);
    assert.ok(lines.some((line) => line.includes('V tuşuyla')));
  }
});

test('stepPetFollowPosition smoothly tracks nearby target and soft-teleports beyond 420px', () => {
  const start = { x: 100, y: 100 };
  const nearTarget = { x: 180, y: 120 };
  const next = stepPetFollowPosition(start, nearTarget, 0.05, 0.5, 4, 3);
  assert.ok(next.x > start.x && next.x < nearTarget.x);
  assert.ok(next.y > start.y);

  const farTarget = { x: 100 + PET_FOLLOW_TELEPORT_DISTANCE_PX + 100, y: 100 };
  const snapped = stepPetFollowPosition(start, farTarget, 0.016, 0, 4, 3);
  assert.equal(snapped.x, farTarget.x);
  assert.equal(snapped.y, farTarget.y);
});

test('canActivateMount rejects tight 2-block ceiling and allows open headroom', () => {
  const makeWorld = (ceilingTileY: number) => ({
    width: 32,
    height: 32,
    getFg(x: number, y: number): number {
      if (y === ceilingTileY && x >= 8 && x <= 14) {
        return 1; // solid stone ceiling
      }
      return 0;
    },
  });
  const blockDef = (id: number) => (id === 1 ? { solid: true, platform: false } : undefined);

  // Player feet at y = 160 (tile 10), body 14x40 => top = 120 (tile 7.5).
  // Tight 2-block ceiling at tile 7 (y = 112..128) blocks mounted headroom (needs 54px -> y=106, tile 6).
  const playerRect = { left: 161, right: 175, top: 120, bottom: 160 };
  const tightResult = canActivateMount(makeWorld(6), playerRect, blockDef);
  assert.equal(tightResult.allowed, false);
  assert.equal(tightResult.reason, 'insufficient_headroom');

  // Ceiling high up at tile 4 (y = 64..80) gives ample room.
  const openResult = canActivateMount(makeWorld(4), playerRect, blockDef);
  assert.equal(openResult.allowed, true);
  assert.equal(openResult.reason, 'ok');
});

test('stepMountFlightFuel drains while thrusting, glides when empty, and refills on ground', () => {
  const drained = stepMountFlightFuel(2.4, 2.4, 1.8, true, false, 0.1);
  assert.equal(drained.thrustActive, true);
  assert.equal(drained.glideActive, false);
  assert.ok(drained.fuelSec < 2.4 && drained.fuelSec >= 2.29);

  const emptyGlide = stepMountFlightFuel(0, 2.4, 1.8, true, false, 0.1);
  assert.equal(emptyGlide.thrustActive, false);
  assert.equal(emptyGlide.glideActive, true);
  assert.equal(emptyGlide.fuelSec, 0);

  const refilled = stepMountFlightFuel(0.5, 2.4, 1.8, false, true, 0.1);
  assert.equal(refilled.thrustActive, false);
  assert.equal(refilled.glideActive, false);
  assert.ok(Math.abs(refilled.fuelSec - 0.68) < 0.001);
});

test('resolveEffectiveCompanionBonuses separates unmounted vs mounted and never double-counts ore sense', () => {
  const petSlot = {
    itemId: 'pet_crystal_beetle',
    count: 1,
    rarity: 'epic' as const,
    upgradeLevel: 0,
  };
  const mountSlot = {
    itemId: 'mount_cloud_glider',
    count: 1,
    rarity: 'legendary' as const,
    upgradeLevel: 0,
  };

  const unmounted = resolveEffectiveCompanionBonuses(petSlot, mountSlot, false);
  assert.equal(unmounted.lightRadiusTiles, 8.5);
  assert.equal(unmounted.oreSenseRadiusTiles, 7);
  assert.equal(unmounted.moveSpeedMultiplier, 1);
  assert.equal(unmounted.fallDamageMultiplier, 1);
  assert.equal(unmounted.flightFuelMaxSec, 0);

  const mounted = resolveEffectiveCompanionBonuses(petSlot, mountSlot, true);
  assert.equal(mounted.moveSpeedMultiplier, 1.42);
  assert.equal(mounted.fallDamageMultiplier, 0);
  assert.equal(mounted.flightFuelMaxSec, 2.4);

  // Miner's Goggles (8 tiles) + Crystal Beetle (7 tiles) => Math.max = 8, NEVER 15.
  assert.equal(resolveCombinedOreSenseRadius(8, mounted.oreSenseRadiusTiles), 8);
  assert.equal(resolveCombinedOreSenseRadius(0, mounted.oreSenseRadiusTiles), 7);

  const eq = { ...createEmptyEquipmentState(), pet: petSlot, mount: mountSlot };
  const hud = buildCompanionHudSummary(eq, true, 1.75);
  assert.equal(hud.petItemId, 'pet_crystal_beetle');
  assert.equal(hud.mountItemId, 'mount_cloud_glider');
  assert.equal(hud.isMounted, true);
  assert.equal(hud.flightFuelSec, 1.75);
  assert.equal(hud.flightFuelMaxSec, 2.4);
});
