import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { AssetRegistry } from '../../assets/AssetRegistry';
import { getEnemyById } from '../../data/EnemyRegistry';
import { isValidPngHeader } from './TileOverrideManifest';
import {
  computeEnemyOverrideMotion,
  computeEnemyOverrideTargetHeight,
  computeEnemyOverrideUniformScale,
  computeEnemySpriteLoadPlan,
  ENEMY_SPRITE_OVERRIDE_BASE_URL,
  ENEMY_SPRITE_OVERRIDE_TEXTURE_PREFIX,
  ENEMY_SPRITE_OVERRIDES,
  getEnemySpriteOverrideEntry,
  getEnemySpriteOverrideUrl,
  hasEnemySpriteOverride,
  resolveEnemyOverrideFlipX,
} from './EnemySpriteOverrideManifest';

const EXPECTED_FLYING_IDS = [
  'water_elemental',
  'wind_fairy',
  'storm_creature',
  'ice_wraith',
  'ether_wisp',
  'abyssal_jelly',
  'astral_wisp',
  'scarlet_wraith',
  'void_reaper',
  'abyss_ether_bomber',
] as const;

test('Part 5 EnemySpriteOverrideManifest maps all 35 PNGs uniquely to real EnemyRegistry enemies', () => {
  assert.equal(ENEMY_SPRITE_OVERRIDES.length, 35);

  const seenEnemyIds = new Set<string>();
  const seenSpriteKeys = new Set<string>();
  const seenFilenames = new Set<string>();
  const seenTextureKeys = new Set<string>();

  for (const entry of ENEMY_SPRITE_OVERRIDES) {
    assert.ok(!seenEnemyIds.has(entry.enemyId), `duplicate enemyId: ${entry.enemyId}`);
    assert.ok(!seenSpriteKeys.has(entry.spriteKey), `duplicate spriteKey: ${entry.spriteKey}`);
    assert.ok(!seenFilenames.has(entry.filename), `duplicate filename: ${entry.filename}`);
    assert.ok(
      !seenTextureKeys.has(entry.phaserTextureKey),
      `duplicate phaserTextureKey: ${entry.phaserTextureKey}`
    );

    seenEnemyIds.add(entry.enemyId);
    seenSpriteKeys.add(entry.spriteKey);
    seenFilenames.add(entry.filename);
    seenTextureKeys.add(entry.phaserTextureKey);

    assert.equal(entry.url, `${ENEMY_SPRITE_OVERRIDE_BASE_URL}/${entry.filename}`);
    assert.equal(
      entry.phaserTextureKey,
      `${ENEMY_SPRITE_OVERRIDE_TEXTURE_PREFIX}${entry.spriteKey}`
    );
    assert.equal(entry.defaultFacesLeft, true);

    const enemyDef = getEnemyById(entry.enemyId);
    assert.ok(enemyDef, `EnemyRegistry must define ${entry.enemyId}`);
    assert.equal(
      enemyDef.spriteKey,
      entry.spriteKey,
      `spriteKey mismatch for ${entry.enemyId}: expected ${enemyDef.spriteKey}`
    );

    assert.equal(hasEnemySpriteOverride(entry.spriteKey), true);
    assert.equal(hasEnemySpriteOverride(entry.enemyId), true);
    assert.equal(getEnemySpriteOverrideEntry(entry.spriteKey)?.url, entry.url);
    assert.equal(getEnemySpriteOverrideEntry(entry.enemyId)?.url, entry.url);
  }

  // Verify scarlet_wraith <-> enemy_scarlet_wisp.png alias mapping
  const scarlet = getEnemySpriteOverrideEntry('enemy_scarlet_wraith');
  assert.ok(scarlet);
  assert.equal(scarlet.enemyId, 'scarlet_wraith');
  assert.equal(scarlet.filename, 'enemy_scarlet_wisp.png');
  assert.equal(scarlet.url, '/sprites/hazir_parca5/enemy_scarlet_wisp.png');
  assert.equal(getEnemySpriteOverrideEntry('enemy_scarlet_wisp')?.enemyId, 'scarlet_wraith');
  assert.equal(getEnemySpriteOverrideEntry('scarlet_wisp')?.enemyId, 'scarlet_wraith');
});

test('Part 5 flying vs ground origin alignment and left-facing flipX convention are enforced', () => {
  const flyingEntries = ENEMY_SPRITE_OVERRIDES.filter((e) => e.isFlying);
  const groundEntries = ENEMY_SPRITE_OVERRIDES.filter((e) => !e.isFlying);

  assert.equal(flyingEntries.length, 10);
  assert.equal(groundEntries.length, 25);

  const flyingIds = new Set(flyingEntries.map((e) => e.enemyId));
  for (const expectedId of EXPECTED_FLYING_IDS) {
    assert.ok(flyingIds.has(expectedId), `expected flying override: ${expectedId}`);
  }

  for (const entry of flyingEntries) {
    assert.equal(entry.originX, 0.5);
    assert.equal(entry.originY, 0.5, `${entry.enemyId} flying originY must be 0.5`);
  }

  for (const entry of groundEntries) {
    assert.equal(entry.originX, 0.5);
    assert.equal(entry.originY, 1.0, `${entry.enemyId} ground originY must be 1.0`);
  }

  // All asymmetric Part 5 sprites face LEFT by default:
  // facing = +1 (right) -> flipX = true; facing = -1 (left) -> flipX = false
  assert.equal(resolveEnemyOverrideFlipX(1), true);
  assert.equal(resolveEnemyOverrideFlipX(-1), false);
});

test('Part 5 scaling keeps aspect ratio and renders minibosses and colossi visibly larger than normal enemies', () => {
  const normalEntries = ENEMY_SPRITE_OVERRIDES.filter((e) => e.sizeTier === 'normal');
  const colossusEntries = ENEMY_SPRITE_OVERRIDES.filter((e) => e.sizeTier === 'colossus');
  const minibossEntries = ENEMY_SPRITE_OVERRIDES.filter((e) => e.sizeTier === 'miniboss');

  assert.ok(normalEntries.length > 0);
  assert.equal(colossusEntries.length, 2);
  assert.equal(minibossEntries.length, 6);

  const maxNormalHeight = Math.max(
    ...normalEntries.map((e) =>
      computeEnemyOverrideTargetHeight(e, {
        isElite: false,
        isGuardian: false,
        isSplitling: false,
      })
    )
  );
  const minColossusHeight = Math.min(
    ...colossusEntries.map((e) =>
      computeEnemyOverrideTargetHeight(e, {
        isElite: false,
        isGuardian: false,
        isSplitling: false,
      })
    )
  );
  const minMinibossHeight = Math.min(
    ...minibossEntries.map((e) =>
      computeEnemyOverrideTargetHeight(e, {
        isElite: false,
        isGuardian: false,
        isSplitling: false,
      })
    )
  );

  assert.ok(
    minColossusHeight >= maxNormalHeight + 14,
    `colossus (${minColossusHeight}px) must be noticeably taller than normal (${maxNormalHeight}px)`
  );
  assert.ok(
    minMinibossHeight >= minColossusHeight + 4,
    `miniboss (${minMinibossHeight}px) must be at least as imposing as colossus (${minColossusHeight}px)`
  );

  // Uniform scale preserves aspect ratio
  const scale = computeEnemyOverrideUniformScale(240, 60);
  assert.equal(scale, 0.25);
  assert.equal(Math.round(300 * scale), 75);
});

test('computeEnemyOverrideMotion produces hover, walk bob, attack lunge, and freezes cleanly when immobilized', () => {
  const frozen = computeEnemyOverrideMotion({
    isFlying: true,
    isImmobilized: true,
    isMovingHorizontally: true,
    animElapsedMs: 600,
    flyPhase: 1.2,
    attackAnimMs: 200,
    flashMs: 80,
    facing: 1,
  });
  assert.deepEqual(frozen, { offsetX: 0, offsetY: 0, rotationRad: 0 });

  const hovering = computeEnemyOverrideMotion({
    isFlying: true,
    isImmobilized: false,
    isMovingHorizontally: false,
    animElapsedMs: 0,
    flyPhase: 0.6,
    attackAnimMs: 0,
    flashMs: 0,
    facing: -1,
  });
  assert.notEqual(hovering.offsetY, 0);
  assert.notEqual(hovering.rotationRad, 0);

  const walking = computeEnemyOverrideMotion({
    isFlying: false,
    isImmobilized: false,
    isMovingHorizontally: true,
    animElapsedMs: 130,
    flyPhase: 0,
    attackAnimMs: 0,
    flashMs: 0,
    facing: 1,
  });
  assert.ok(walking.offsetY <= 0, 'ground walk bob should lift upwards');

  const attackingRight = computeEnemyOverrideMotion({
    isFlying: false,
    isImmobilized: false,
    isMovingHorizontally: false,
    animElapsedMs: 0,
    flyPhase: 0,
    attackAnimMs: 210,
    flashMs: 0,
    facing: 1,
  });
  assert.ok(attackingRight.offsetX > 0, 'rightward attack should lunge positively on X');
  assert.ok(attackingRight.rotationRad > 0, 'rightward attack should lean forward');
});

test('computeEnemySpriteLoadPlan and AssetRegistry Bestiary URLs fall back cleanly on failure', () => {
  const loaded = new Set<string>(['enemy_png_enemy_rock_golem', 'enemy_png_enemy_scarlet_wraith']);
  const failed = new Set<string>(['enemy_png_enemy_scarlet_wraith']);

  const plan = computeEnemySpriteLoadPlan(ENEMY_SPRITE_OVERRIDES, loaded, failed);
  assert.equal(plan.loadedEntries.length, 1);
  assert.equal(plan.loadedEntries[0].enemyId, 'rock_golem');
  assert.equal(plan.fallbackSpriteKeys.length, 34);
  assert.ok(plan.fallbackSpriteKeys.includes('enemy_scarlet_wraith'));

  // Bestiary UI lookup via AssetRegistry
  const registry = new AssetRegistry();
  assert.equal(
    registry.getIconDataUrl('enemy_miniboss_root_golem'),
    '/sprites/hazir_parca5/enemy_miniboss_root_golem.png'
  );
  assert.equal(
    registry.getIconDataUrl('enemy_scarlet_wraith'),
    '/sprites/hazir_parca5/enemy_scarlet_wisp.png'
  );

  // Marking failed suppresses override URL without throwing
  registry.markIconOverrideFailed('enemy_miniboss_root_golem');
  assert.equal(
    getEnemySpriteOverrideUrl(
      'enemy_miniboss_root_golem',
      new Set(['enemy_miniboss_root_golem'])
    ),
    null
  );
  const afterFailure = registry.getIconDataUrl('enemy_miniboss_root_golem');
  assert.notEqual(afterFailure, '/sprites/hazir_parca5/enemy_miniboss_root_golem.png');
});

test('public/sprites/hazir_parca5 contains all 35 valid PNG files matching the manifest 1-to-1', () => {
  const dirPath = join(process.cwd(), 'public', 'sprites', 'hazir_parca5');
  assert.ok(existsSync(dirPath), `directory missing: ${dirPath}`);

  const diskPngs = readdirSync(dirPath)
    .filter((f) => f.endsWith('.png'))
    .sort();
  const manifestPngs = ENEMY_SPRITE_OVERRIDES.map((e) => e.filename).sort();

  assert.equal(diskPngs.length, 35);
  assert.deepEqual(diskPngs, manifestPngs);

  for (const filename of manifestPngs) {
    const buf = readFileSync(join(dirPath, filename));
    assert.ok(
      isValidPngHeader(new Uint8Array(buf.subarray(0, 8))),
      `invalid PNG signature for ${filename}`
    );
  }
});
