import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_MOUNT_IDS,
  ALL_PET_IDS,
  MOUNT_PROFILES,
  resolveMountFrameBobPx,
} from '../systems/companionMountLogic';
import {
  getMountFrameTextureKey,
  getPetFrameTextureKey,
  MOUNT_SPRITE_HEIGHT,
  MOUNT_SPRITE_WIDTH,
  PET_SPRITE_HEIGHT,
  PET_SPRITE_WIDTH,
  resolveMountVisualProfile,
  resolvePetVisualProfile,
  type CompanionAnimFrame4,
} from './companionVisualLogic';

test('all 5 pets have 20x20 sculpted profiles, 4 distinct frame keys, and zero #000000 tones', () => {
  const frames: readonly CompanionAnimFrame4[] = [0, 1, 2, 3];
  for (const petId of ALL_PET_IDS) {
    const profile = resolvePetVisualProfile(petId);
    assert.equal(profile.width, PET_SPRITE_WIDTH);
    assert.equal(profile.height, PET_SPRITE_HEIGHT);
    const colors = [
      profile.palette.outline,
      profile.palette.shadow,
      profile.palette.base,
      profile.palette.highlight,
      profile.palette.accent,
      profile.palette.eye,
      profile.secondaryAccent,
    ];
    for (const c of colors) {
      assert.notEqual(c.toLowerCase(), '#000000');
    }
    assert.ok(new Set(colors).size >= 5);
    const keys = frames.map((f) => getPetFrameTextureKey(petId, f));
    assert.equal(new Set(keys).size, 4);
  }
});

test('v3.3.1 all 4 mounts have 48x36 profiles matching MOUNT_PROFILES saddleOffsetX/Y, stride bob, and rich palettes', () => {
  assert.equal(MOUNT_SPRITE_WIDTH, 48);
  assert.equal(MOUNT_SPRITE_HEIGHT, 36);
  const frames: readonly CompanionAnimFrame4[] = [0, 1, 2, 3];
  for (const mountId of ALL_MOUNT_IDS) {
    const profile = resolveMountVisualProfile(mountId);
    assert.equal(profile.width, MOUNT_SPRITE_WIDTH);
    assert.equal(profile.height, MOUNT_SPRITE_HEIGHT);
    assert.equal(profile.saddleOffsetX, MOUNT_PROFILES[mountId].saddleOffsetX);
    assert.equal(profile.saddleOffsetY, MOUNT_PROFILES[mountId].saddleOffsetY);
    assert.ok(profile.saddleOffsetX <= 0 && profile.saddleOffsetX >= -6);
    assert.ok(profile.saddleOffsetY >= 8 && profile.saddleOffsetY <= 12);
    const colors = [
      profile.palette.outline,
      profile.palette.shadow,
      profile.palette.base,
      profile.palette.highlight,
      profile.palette.accent,
      profile.palette.eye,
      profile.saddleColor,
      profile.saddleTrim,
    ];
    for (const c of colors) {
      assert.notEqual(c.toLowerCase(), '#000000');
    }
    assert.ok(new Set(colors).size >= 6);
    const keys = frames.map((f) => getMountFrameTextureKey(mountId, f));
    assert.equal(new Set(keys).size, 4);

    // Stride bob values stay bounded within [-1, 1] px across all 4 frames
    const bobs = frames.map((f) => resolveMountFrameBobPx(mountId, f));
    for (const b of bobs) {
      assert.ok(b >= -1 && b <= 1, `${mountId} bob ${b} out of [-1, 1] range`);
    }
  }

  // Cloud glider glides gently (frame 1 = -1, frame 3 = 1); animal mounts step cleanly on odd frames
  assert.equal(resolveMountFrameBobPx('mount_cloud_glider', 0), 0);
  assert.equal(resolveMountFrameBobPx('mount_cloud_glider', 1), -1);
  assert.equal(resolveMountFrameBobPx('mount_cloud_glider', 3), 1);
  assert.equal(resolveMountFrameBobPx('mount_forest_stag', 0), 0);
  assert.equal(resolveMountFrameBobPx('mount_forest_stag', 1), -1);
});
