import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllItems, getItemById } from '../../data/ItemRegistry';
import type { PlayerAnimState } from '../animationLogic';
import {
  ALL_HERO_POSE_IDS,
  buildEquipmentVisualSignature,
  HERO_CENTER_X,
  HERO_FOOT_Y,
  HERO_POSE_LAYOUTS,
  HERO_SPRITE_HEIGHT,
  HERO_SPRITE_WIDTH,
  isDefaultUnarmoredLoadout,
  resolveArmorVisualStyle,
  resolveHeroPoseId,
  type ArmorSilhouette,
  type HeroVisualLoadout,
} from './armorVisualLogic';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

test('v3.0.1 resolveArmorVisualStyle covers every armor piece in ItemRegistry with rich 5-tone palettes', () => {
  const allItems = getAllItems();
  const armorItems = allItems.filter((item) => item.category === 'armor');
  assert.equal(
    armorItems.length,
    49,
    `Expected 49 armor items (48 across 16 sets + 1 standalone helmet_miner_lamp), found ${armorItems.length}`
  );

  const validSilhouettes = new Set<ArmorSilhouette>([
    'light_wood',
    'knight_metal',
    'elemental',
    'ancient',
  ]);
  const seenSilhouettes = new Set<ArmorSilhouette>();

  for (const item of armorItems) {
    const style = resolveArmorVisualStyle(item);
    assert.ok(style !== null, `Armor item ${item.id} must resolve a visual style`);
    assert.equal(style.itemId, item.id);
    assert.ok(
      style.slot === 'helmet' || style.slot === 'chest' || style.slot === 'legs',
      `Unexpected armor slot ${style.slot} for ${item.id}`
    );
    assert.ok(validSilhouettes.has(style.silhouette), `Invalid silhouette for ${item.id}`);
    seenSilhouettes.add(style.silhouette);

    // Every armor palette must provide all 5 shading tones + accent + cape harmony
    const p = style.palette;
    for (const [toneName, hex] of Object.entries(p)) {
      assert.match(hex, HEX_COLOR_RE, `${item.id}.palette.${toneName} must be valid #rrggbb hex`);
    }
    assert.notEqual(p.outline, p.base, `${item.id} outline must differ from base`);
    assert.notEqual(p.shadow, p.highlight, `${item.id} shadow must differ from highlight`);
  }

  // All 4 armor silhouette tiers must be exercised across ItemRegistry
  assert.equal(seenSilhouettes.size, 4, 'All 4 armor silhouettes must be represented in ItemRegistry');

  // Spot-check distinctive armor identities
  const ironHelm = resolveArmorVisualStyle(getItemById('iron_helmet'));
  assert.equal(ironHelm?.silhouette, 'knight_metal');
  assert.equal(ironHelm?.helmetVariant, 'visored_helm');

  const ashWood = resolveArmorVisualStyle(getItemById('ash_wood_armor'));
  assert.equal(ashWood?.silhouette, 'light_wood');

  const fireHelm = resolveArmorVisualStyle(getItemById('fire_guardian_helm'));
  assert.equal(fireHelm?.silhouette, 'elemental');
  assert.equal(fireHelm?.helmetVariant, 'horned_helm');
  assert.equal(fireHelm?.hasRuneCore, true);

  const frostHelm = resolveArmorVisualStyle(getItemById('frost_helm'));
  assert.equal(frostHelm?.silhouette, 'elemental');
  assert.equal(frostHelm?.helmetVariant, 'frost_crown');

  const glacierChest = resolveArmorVisualStyle(getItemById('glacier_chestplate'));
  assert.equal(glacierChest?.silhouette, 'elemental');
  assert.equal(glacierChest?.hasWingedPauldrons, true);

  const crown = resolveArmorVisualStyle(getItemById('crown_of_balance'));
  assert.equal(crown?.silhouette, 'ancient');
  assert.equal(crown?.helmetVariant, 'royal_crown');
  assert.equal(crown?.hasRuneCore, true);

  // Spot-check v3.4.2 newly completed set pieces
  const balanceChest = resolveArmorVisualStyle(getItemById('balance_chestplate'));
  assert.equal(balanceChest?.silhouette, 'ancient');
  const elementalHood = resolveArmorVisualStyle(getItemById('elemental_hood'));
  const elementalCloak = resolveArmorVisualStyle(getItemById('elemental_cloak'));
  assert.equal(elementalHood?.silhouette, 'ancient');
  assert.equal(elementalHood?.silhouette, elementalCloak?.silhouette);
  const glacierGreaves = resolveArmorVisualStyle(getItemById('glacier_greaves'));
  assert.equal(glacierGreaves?.slot, 'legs');
  const tempestHelm = resolveArmorVisualStyle(getItemById('tempest_helm'));
  assert.equal(tempestHelm?.slot, 'helmet');

  // Spot-check v3.5.0 Meteor Armor Set (dark bronze + molten orange-violet rune core)
  const meteorHelm = resolveArmorVisualStyle(getItemById('meteor_helmet'));
  const meteorChest = resolveArmorVisualStyle(getItemById('meteor_chestplate'));
  const meteorLegs = resolveArmorVisualStyle(getItemById('meteor_leggings'));
  assert.equal(meteorHelm?.silhouette, 'elemental');
  assert.equal(meteorHelm?.hasRuneCore, true);
  assert.equal(meteorChest?.hasWingedPauldrons, true);
  assert.equal(meteorLegs?.slot, 'legs');
  assert.equal(meteorHelm?.palette.base, meteorChest?.palette.base);

  // Spot-check v4.1.0 Miner Lamp Helmet (standalone glowing headlamp)
  const minerHelm = resolveArmorVisualStyle(getItemById('helmet_miner_lamp'));
  assert.equal(minerHelm?.slot, 'helmet');
  assert.equal(minerHelm?.silhouette, 'knight_metal');
  assert.equal(minerHelm?.hasRuneCore, true);
  assert.equal(minerHelm?.palette.accent, '#fef08a');

  // Non-armor items and accessories must return null
  assert.equal(resolveArmorVisualStyle(getItemById('iron_sword')), null);
  assert.equal(resolveArmorVisualStyle(getItemById('hermes_boots')), null);
  assert.equal(resolveArmorVisualStyle(null), null);
  assert.equal(resolveArmorVisualStyle(undefined), null);
});

test('v3.0.1 buildEquipmentVisualSignature and isDefaultUnarmoredLoadout react deterministically to equipment & hideHelmet', () => {
  const bare: HeroVisualLoadout = {
    helmetItemId: null,
    chestItemId: null,
    legsItemId: null,
    hideHelmet: false,
  };
  assert.equal(isDefaultUnarmoredLoadout(bare), true);

  const helmetOnly: HeroVisualLoadout = {
    helmetItemId: 'iron_helmet',
    chestItemId: null,
    legsItemId: null,
    hideHelmet: false,
  };
  const helmetOnlyHidden: HeroVisualLoadout = {
    helmetItemId: 'iron_helmet',
    chestItemId: null,
    legsItemId: null,
    hideHelmet: true,
  };
  assert.equal(isDefaultUnarmoredLoadout(helmetOnly), false);
  assert.equal(
    isDefaultUnarmoredLoadout(helmetOnlyHidden),
    true,
    'When only helmet is equipped and hideHelmet=true, loadout falls back to unarmored base textures'
  );
  assert.notEqual(
    buildEquipmentVisualSignature(helmetOnly),
    buildEquipmentVisualSignature(helmetOnlyHidden)
  );

  const fullIron: HeroVisualLoadout = {
    helmetItemId: 'iron_helmet',
    chestItemId: 'iron_chestplate',
    legsItemId: 'iron_greaves',
    hideHelmet: false,
  };
  const fullIronHiddenHelm: HeroVisualLoadout = {
    ...fullIron,
    hideHelmet: true,
  };
  assert.equal(isDefaultUnarmoredLoadout(fullIron), false);
  assert.equal(isDefaultUnarmoredLoadout(fullIronHiddenHelm), false);
  assert.notEqual(
    buildEquipmentVisualSignature(fullIron),
    buildEquipmentVisualSignature(fullIronHiddenHelm),
    'Toggling hideHelmet must invalidate/switch cached composite textures'
  );

  const fullFrost: HeroVisualLoadout = {
    helmetItemId: 'frost_helm',
    chestItemId: 'glacier_chestplate',
    legsItemId: 'iron_greaves',
    hideHelmet: false,
  };
  assert.notEqual(
    buildEquipmentVisualSignature(fullIron),
    buildEquipmentVisualSignature(fullFrost)
  );
});

test('v3.3.1 all 16 hero animation poses (including mount_sit) have valid 28x44 layouts, hand pivots, and anim-state mappings', () => {
  assert.equal(HERO_SPRITE_WIDTH, 28);
  assert.equal(HERO_SPRITE_HEIGHT, 44);
  assert.equal(HERO_CENTER_X, 14);
  assert.equal(HERO_FOOT_Y, 43);
  assert.equal(ALL_HERO_POSE_IDS.length, 16);
  assert.ok(ALL_HERO_POSE_IDS.includes('mount_sit'));

  for (const poseId of ALL_HERO_POSE_IDS) {
    const layout = HERO_POSE_LAYOUTS[poseId];
    assert.ok(layout, `Missing HERO_POSE_LAYOUTS entry for ${poseId}`);
    assert.ok(
      layout.frontHand.x >= 2 && layout.frontHand.x <= HERO_SPRITE_WIDTH - 2,
      `${poseId}.frontHand.x (${layout.frontHand.x}) out of 28px bounds`
    );
    assert.ok(
      layout.frontHand.y >= 4 && layout.frontHand.y <= HERO_SPRITE_HEIGHT - 4,
      `${poseId}.frontHand.y (${layout.frontHand.y}) out of 44px bounds`
    );
  }

  // Every PlayerAnimState + frame combination on foot maps to one of the 15 on-foot poses
  const stateFrameMatrix: ReadonlyArray<readonly [PlayerAnimState, number]> = [
    ['idle', 0],
    ['idle', 1],
    ['walk', 0],
    ['walk', 1],
    ['walk', 2],
    ['walk', 3],
    ['jump', 0],
    ['fall', 0],
    ['attack', 0],
    ['attack', 1],
    ['climb', 0],
    ['climb', 1],
    ['swim', 0],
    ['swim', 1],
    ['hurt', 0],
  ];
  const resolvedSet = new Set<string>();
  for (const [state, frame] of stateFrameMatrix) {
    const pose = resolveHeroPoseId(state, frame, false);
    assert.ok(ALL_HERO_POSE_IDS.includes(pose), `Unexpected pose ${pose} for ${state}:${frame}`);
    resolvedSet.add(pose);
  }
  assert.equal(resolvedSet.size, 15, 'All 15 on-foot poses must be reachable from PlayerAnimState + frame');

  // Mounted state selects mount_sit for idle/walk/jump/fall/swim while preserving attack & hurt
  assert.equal(resolveHeroPoseId('idle', 0, true), 'mount_sit');
  assert.equal(resolveHeroPoseId('walk', 2, true), 'mount_sit');
  assert.equal(resolveHeroPoseId('jump', 0, true), 'mount_sit');
  assert.equal(resolveHeroPoseId('fall', 0, true), 'mount_sit');
  assert.equal(resolveHeroPoseId('attack', 0, true), 'attack_0');
  assert.equal(resolveHeroPoseId('attack', 1, true), 'attack_1');
  assert.equal(resolveHeroPoseId('hurt', 0, true), 'hurt');
});
