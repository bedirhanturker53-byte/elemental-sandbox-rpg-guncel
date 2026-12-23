import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllEnemies } from '../data/EnemyRegistry';
import { getAllAnimals } from '../data/AnimalRegistry';
import { getAllBosses } from '../data/BossRegistry';
import {
  ANIMAL_VISUAL_PROFILES,
  BOSS_VISUAL_PROFILES,
  ENEMY_VISUAL_PROFILES,
  getBossFrameTextureKey,
  getCreatureFrameTextureKey,
  resolveAnimalVisualProfile,
  resolveBossAnimFrame4,
  resolveBossVisualProfile,
  resolveCreatureAnimFrame4,
  resolveEnemyVisualProfile,
} from './creatureVisualLogic';

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function assertValidPalette(
  label: string,
  palette: {
    readonly outline: string;
    readonly shadow: string;
    readonly base: string;
    readonly highlight: string;
    readonly accent: string;
    readonly eyeGlow: string;
    readonly secondary: string;
    readonly secondaryShadow: string;
  }
): void {
  const keys = [
    'outline',
    'shadow',
    'base',
    'highlight',
    'accent',
    'eyeGlow',
    'secondary',
    'secondaryShadow',
  ] as const;
  for (const key of keys) {
    assert.match(palette[key], HEX_COLOR_RE, `${label}.${key} must be valid 6-digit hex`);
  }
  assert.notEqual(
    palette.outline.toLowerCase(),
    '#000000',
    `${label} must use colored sel-out outline, not flat #000000`
  );
  const distinctBodyTones = new Set([
    palette.outline.toLowerCase(),
    palette.shadow.toLowerCase(),
    palette.base.toLowerCase(),
    palette.highlight.toLowerCase(),
  ]);
  assert.equal(distinctBodyTones.size, 4, `${label} must have 4 distinct ramp tones`);
}

test('all 65 EnemyRegistry entries (including v3.5.0 event, v3.7.2 cave, v3.9.0 sky, v4.2.0 outer realm, v4.3.0 deep abyss, v4.4.0 dungeon mini-bosses, and v4.5.0 AI enemies) have complete sculpted visual profiles', () => {
  const enemies = getAllEnemies();
  assert.equal(enemies.length, 65);
  assert.equal(Object.keys(ENEMY_VISUAL_PROFILES).length, 65);

  for (const enemy of enemies) {
    const byId = resolveEnemyVisualProfile(enemy.id);
    const byKey = resolveEnemyVisualProfile(enemy.spriteKey);
    assert.ok(byId, `missing enemy visual profile for ${enemy.id}`);
    assert.strictEqual(byId, byKey, `spriteKey lookup must match id lookup for ${enemy.id}`);
    assert.equal(byId.spriteKey, enemy.spriteKey);
    assert.ok(byId.width === 24 || byId.width === 28);
    assert.equal(byId.width, byId.height);
    assertValidPalette(`enemy:${enemy.id}`, byId.palette);
  }

  const meteorHead = enemies.find((e) => e.id === 'meteor_head');
  assert.ok(meteorHead, 'Expected meteor_head in EnemyRegistry');
  assert.equal(meteorHead.phaseThroughBlocks, true);
  assert.equal(resolveEnemyVisualProfile('meteor_head')?.archetype, 'meteor_head');
  assert.equal(resolveEnemyVisualProfile('sky_harpy')?.archetype, 'sky_harpy');
  assert.equal(resolveEnemyVisualProfile('cloud_wyvern_mini')?.archetype, 'cloud_wyvern');
  assert.ok(resolveEnemyVisualProfile('void_stalker'), 'v4.2.0 void_stalker profile must exist');
  assert.ok(resolveEnemyVisualProfile('sun_sentinel'), 'v4.2.0 sun_sentinel profile must exist');
  assert.ok(resolveEnemyVisualProfile('abyss_crawler'), 'v4.3.0 abyss_crawler profile must exist');
  assert.ok(resolveEnemyVisualProfile('ether_wisp'), 'v4.3.0 ether_wisp profile must exist');
  assert.ok(resolveEnemyVisualProfile('void_reaper'), 'v4.3.0 void_reaper profile must exist');
  assert.ok(resolveEnemyVisualProfile('abyssal_colossus'), 'v4.3.0 abyssal_colossus profile must exist');
  for (const miniBossId of [
    'miniboss_root_golem',
    'miniboss_frost_knight',
    'miniboss_tide_warden',
    'miniboss_ember_smith',
    'miniboss_void_warden',
    'miniboss_solar_commander',
  ] as const) {
    assert.ok(resolveEnemyVisualProfile(miniBossId), `v4.4.0 ${miniBossId} profile must exist`);
  }
  for (const v450EnemyId of [
    'briar_shieldbearer',
    'canopy_stalker',
    'granite_bulwark',
    'crystal_lancer',
    'coral_crab_guard',
    'abyssal_jelly',
    'frost_sniper',
    'icicle_ambusher',
    'magma_splitter',
    'ash_assassin',
    'void_prism_sniper',
    'rift_flanker',
    'phalanx_shield_guard',
    'abyss_ether_bomber',
  ] as const) {
    assert.ok(resolveEnemyVisualProfile(v450EnemyId), `v4.5.0 ${v450EnemyId} profile must exist`);
  }
});

test('all 6 AnimalRegistry entries have complete sculpted visual profiles', () => {
  const animals = getAllAnimals();
  assert.equal(animals.length, 6);
  assert.equal(Object.keys(ANIMAL_VISUAL_PROFILES).length, 6);

  for (const animal of animals) {
    const byId = resolveAnimalVisualProfile(animal.id);
    const byKey = resolveAnimalVisualProfile(animal.spriteKey);
    assert.ok(byId, `missing animal visual profile for ${animal.id}`);
    assert.strictEqual(byId, byKey);
    assert.equal(byId.spriteKey, animal.spriteKey);
    assert.ok(byId.width === 20 || byId.width === 24);
    assert.equal(byId.width, byId.height);
    assertValidPalette(`animal:${animal.id}`, byId.palette);
  }
});

test('all 15 BossRegistry entries (including v4.2.1 Outer Realm and v4.3.0 Deep Abyss bosses) have 64x64 visual profiles and Phase 2 glow colors', () => {
  const bosses = getAllBosses();
  assert.equal(bosses.length, 15);
  assert.equal(Object.keys(BOSS_VISUAL_PROFILES).length, 15);

  for (const boss of bosses) {
    const byId = resolveBossVisualProfile(boss.id);
    const byKey = resolveBossVisualProfile(boss.spriteKey);
    assert.ok(byId, `missing boss visual profile for ${boss.id}`);
    assert.strictEqual(byId, byKey);
    assert.equal(byId.spriteKey, boss.spriteKey);
    assert.equal(byId.width, 64);
    assert.equal(byId.height, 64);
    assert.equal(byId.isEcho, boss.tier === 'echo');
    assertValidPalette(`boss:${boss.id}`, byId.palette);
    assert.match(byId.phase2EyeGlow, HEX_COLOR_RE);
    assert.match(byId.phase2CoreGlow, HEX_COLOR_RE);
    assert.match(byId.phase2AuraHex, HEX_COLOR_RE);
  }

  assert.equal(resolveBossVisualProfile('void_eye_devourer')?.archetype, 'void_eye');
  assert.equal(resolveBossVisualProfile('crimson_pharaoh')?.archetype, 'crimson_pharaoh');
  assert.equal(resolveBossVisualProfile('abyss_sovereign')?.archetype, 'abyss_sovereign');
});

test('4-frame creature and boss animation resolvers cycle cleanly across 0..3', () => {
  const seen = new Set<number>();
  for (let t = 0; t < 1200; t += 165) {
    seen.add(resolveCreatureAnimFrame4({ elapsedMs: t, isMoving: true, behavior: 'melee' }));
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3]);

  assert.equal(
    resolveBossAnimFrame4({ isTelegraphing: false, isAttacking: true, elapsedMs: 0 }),
    3
  );
  const telegraphFrame = resolveBossAnimFrame4({
    isTelegraphing: true,
    isAttacking: false,
    elapsedMs: 10,
  });
  assert.ok(telegraphFrame === 2 || telegraphFrame === 3);

  assert.equal(getCreatureFrameTextureKey('enemy_forest_slime', 0), 'enemy_forest_slime');
  assert.equal(getCreatureFrameTextureKey('enemy_forest_slime', 2), 'enemy_forest_slime_v31_f2');
  assert.equal(getBossFrameTextureKey('boss_fire_guardian', 0, false), 'boss_fire_guardian');
  assert.equal(
    getBossFrameTextureKey('boss_fire_guardian', 0, true),
    'boss_fire_guardian_v31_p2_f0'
  );
});
