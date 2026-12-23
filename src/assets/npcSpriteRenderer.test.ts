import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_NPC_POSE_IDS,
  ALL_NPC_SPRITE_KEYS,
  getNpcVisualProfile,
  isSculptedNpcSpriteKey,
  NPC_SPRITE_HEIGHT,
  NPC_SPRITE_WIDTH,
  NPC_VISUAL_PROFILES,
} from './npcSpriteRenderer';
import { NPC_DEFINITIONS, TRAVELING_MERCHANT_DEFINITION } from '../data/NPCRegistry';

test('v3.0.2 sculptural 28x44 NPC renderer covers ALL 8 humanoid NPCs from NPCRegistry with distinct visual profiles', () => {
  assert.equal(NPC_SPRITE_WIDTH, 28);
  assert.equal(NPC_SPRITE_HEIGHT, 44);
  assert.equal(ALL_NPC_SPRITE_KEYS.length, 8);
  assert.deepEqual(ALL_NPC_POSE_IDS, ['idle_0', 'idle_1', 'walk_0', 'walk_1']);

  const allRegistryNpcs = [...NPC_DEFINITIONS, TRAVELING_MERCHANT_DEFINITION];
  assert.equal(allRegistryNpcs.length, 8);

  const seenHeadgear = new Set<string>();
  const seenBodyStyles = new Set<string>();

  for (const npc of allRegistryNpcs) {
    assert.equal(
      isSculptedNpcSpriteKey(npc.spriteKey),
      true,
      `NPC ${npc.id} (${npc.spriteKey}) must have a sculptural 28x44 renderer profile`
    );
    const profile = getNpcVisualProfile(npc.spriteKey);
    assert.ok(profile);
    assert.equal(profile.spriteKey, npc.spriteKey);
    assert.ok(profile.skin.outline.startsWith('#'));
    assert.ok(profile.primary.highlight.startsWith('#'));
    assert.ok(profile.boots.shadow.startsWith('#'));
    seenHeadgear.add(profile.headgear);
    seenBodyStyles.add(profile.bodyStyle);
  }

  // Every single one of the 8 NPCs has a unique headgear and unique body style silhouette
  assert.equal(seenHeadgear.size, 8);
  assert.equal(seenBodyStyles.size, 8);
  assert.equal(Object.keys(NPC_VISUAL_PROFILES).length, 8);
  assert.equal(isSculptedNpcSpriteKey('tile_dirt'), false);
  assert.equal(getNpcVisualProfile('unknown_npc'), null);
});
