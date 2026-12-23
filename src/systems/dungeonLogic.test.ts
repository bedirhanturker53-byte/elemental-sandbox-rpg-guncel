import test from 'node:test';
import assert from 'node:assert/strict';
import { CraftingSystem } from './CraftingSystem';
import {
  TRAP_CONFIGS,
  createPuzzleProgress,
  createTrapRuntimeState,
  evaluateDungeonChestUnlock,
  formatRuneOrderHint,
  generateShuffledRuneOrder,
  getScaledTrapDamage,
  inspectRecipeTome,
  interactWithPuzzleRune,
  isPlayerInFlameBurstArea,
  isPlayerInTrapZone,
  rollDungeonChestLoot,
  rollUniqueDungeonChestLoot,
  stepTrapState,
} from './dungeonLogic';

test('spike trap triggers immediately on contact, enforces cooldown, and stops when disabled', () => {
  const spike = createTrapRuntimeState({
    key: '10,20',
    type: 'spike',
    tileX: 10,
    tileY: 20,
    direction: 1,
    dungeonId: 'dungeon_ancient_crypt',
  });

  // Out of range
  const far = stepTrapState(spike, 16, 15, 20, true);
  assert.equal(far.fired, false);
  assert.equal(far.startedTelegraph, false);

  // In range -> immediate fire (telegraphMs === 0)
  const hit = stepTrapState(spike, 16, 10.2, 20.1, true);
  assert.equal(hit.fired, true);
  assert.equal(spike.cooldownRemainingMs, TRAP_CONFIGS.spike.cooldownMs);

  // Still on cooldown
  const duringCd = stepTrapState(spike, 300, 10.2, 20.1, true);
  assert.equal(duringCd.fired, false);

  // After cooldown expires -> fires again
  stepTrapState(spike, 600, 15, 20, true);
  const secondHit = stepTrapState(spike, 16, 10.0, 20.0, true);
  assert.equal(secondHit.fired, true);

  // Disabled trap never triggers
  spike.cooldownRemainingMs = 0;
  spike.disabled = true;
  const disabledStep = stepTrapState(spike, 16, 10.0, 20.0, true);
  assert.equal(disabledStep.fired, false);
});

test('dart and flame traps telegraph before firing and respect directional / upward zones', () => {
  const dart = createTrapRuntimeState({
    key: '50,30',
    type: 'dart',
    tileX: 50,
    tileY: 30,
    direction: -1,
    dungeonId: 'dungeon_fire_temple',
  });

  // Behind dart (direction = -1 means shoots left)
  assert.equal(isPlayerInTrapZone(dart, 53, 30), false);
  // In front of dart
  assert.equal(isPlayerInTrapZone(dart, 45, 30), true);

  const start = stepTrapState(dart, 16, 45, 30, true);
  assert.equal(start.startedTelegraph, true);
  assert.equal(start.fired, false);
  assert.equal(dart.telegraphRemainingMs, TRAP_CONFIGS.dart.telegraphMs);

  const mid = stepTrapState(dart, 300, 45, 30, true);
  assert.equal(mid.fired, false);

  const release = stepTrapState(dart, 300, 45, 30, true);
  assert.equal(release.fired, true);
  assert.equal(dart.cooldownRemainingMs, TRAP_CONFIGS.dart.cooldownMs);

  // Flame trap shoots upward
  const flame = createTrapRuntimeState({
    key: '70,40',
    type: 'flame',
    tileX: 70,
    tileY: 40,
    direction: 1,
    dungeonId: 'dungeon_fire_temple',
  });
  assert.equal(isPlayerInFlameBurstArea(flame, 70.5, 38), true);
  assert.equal(isPlayerInFlameBurstArea(flame, 70.5, 42), false);

  const flameStart = stepTrapState(flame, 16, 70.5, 38, true);
  assert.equal(flameStart.startedTelegraph, true);
  const flameFire = stepTrapState(flame, TRAP_CONFIGS.flame.telegraphMs, 70.5, 38, true);
  assert.equal(flameFire.fired, true);
});

test('sequence puzzle resets on wrong order, solves on I -> II -> III, and stays idempotent once solved', () => {
  let state = createPuzzleProgress('puzzle_crypt', 'sequence', 3);

  // Wrong first rune resets
  const wrong = interactWithPuzzleRune(state, 1);
  assert.equal(wrong.outcome, 'reset');
  assert.deepEqual(wrong.next.activatedIndices, []);
  state = wrong.next;

  // Correct order: 0 -> 1 -> 2
  const r1 = interactWithPuzzleRune(state, 0);
  assert.equal(r1.outcome, 'activated');
  state = r1.next;

  // Wrong second rune resets back to empty
  const wrongSecond = interactWithPuzzleRune(state, 2);
  assert.equal(wrongSecond.outcome, 'reset');
  assert.deepEqual(wrongSecond.next.activatedIndices, []);
  state = wrongSecond.next;

  // Complete cleanly
  state = interactWithPuzzleRune(state, 0).next;
  state = interactWithPuzzleRune(state, 1).next;
  const solved = interactWithPuzzleRune(state, 2);
  assert.equal(solved.outcome, 'solved');
  assert.equal(solved.next.solved, true);
  state = solved.next;

  // Idempotent after solved
  const after = interactWithPuzzleRune(state, 0);
  assert.equal(after.outcome, 'already_solved');
  assert.equal(after.next.solved, true);
});

test('activate_all puzzle solves in any order and ignores duplicate rune clicks', () => {
  let state = createPuzzleProgress('puzzle_water', 'activate_all', 3);

  const a = interactWithPuzzleRune(state, 2);
  assert.equal(a.outcome, 'activated');
  state = a.next;

  const dup = interactWithPuzzleRune(state, 2);
  assert.equal(dup.outcome, 'noop');
  state = dup.next;

  const b = interactWithPuzzleRune(state, 0);
  assert.equal(b.outcome, 'activated');
  state = b.next;

  const c = interactWithPuzzleRune(state, 1);
  assert.equal(c.outcome, 'solved');
  assert.equal(c.next.solved, true);
});

test('evaluateDungeonChestUnlock enforces lock and chooses puzzle over key consumption', () => {
  const locked = evaluateDungeonChestUnlock({
    alreadyOpened: false,
    puzzleSolved: false,
    hasDungeonKey: false,
  });
  assert.equal(locked.allowed, false);
  assert.equal(locked.method, 'locked');
  assert.equal(locked.consumeKey, false);

  const byKey = evaluateDungeonChestUnlock({
    alreadyOpened: false,
    puzzleSolved: false,
    hasDungeonKey: true,
  });
  assert.equal(byKey.allowed, true);
  assert.equal(byKey.method, 'key');
  assert.equal(byKey.consumeKey, true);

  const byPuzzle = evaluateDungeonChestUnlock({
    alreadyOpened: false,
    puzzleSolved: true,
    hasDungeonKey: true,
  });
  assert.equal(byPuzzle.allowed, true);
  assert.equal(byPuzzle.method, 'puzzle');
  assert.equal(byPuzzle.consumeKey, false);

  const reopened = evaluateDungeonChestUnlock({
    alreadyOpened: true,
    puzzleSolved: false,
    hasDungeonKey: false,
  });
  assert.equal(reopened.allowed, true);
  assert.equal(reopened.method, 'already_opened');
  assert.equal(reopened.consumeKey, false);
});

test('rollDungeonChestLoot is deterministic and yields expected recipe tomes per dungeon', () => {
  const cryptA = rollDungeonChestLoot('ancient_crypt', 998877);
  const cryptB = rollDungeonChestLoot('ancient_crypt', 998877);
  assert.deepEqual(cryptA, cryptB);
  assert.equal(cryptA.items.some((e) => e.itemId === 'ancient_staff_tome'), true);

  const fire = rollDungeonChestLoot('fire_temple', 998877);
  assert.equal(fire.items.some((e) => e.itemId === 'temple_traps_tome'), true);

  const water = rollDungeonChestLoot('water_temple', 998877);
  assert.equal(water.items.some((e) => e.itemId === 'dungeon_relic_tome'), true);
});

test('Discovery Recipe Tomes unlock exploration recipes cleanly and are idempotent on re-read', () => {
  const crafting = new CraftingSystem();

  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_dart_trap'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_flame_trap'), false);
  assert.equal(crafting.isRecipeUnlocked('recipe_relic_amulet'), false);

  // Reading ancient_staff_tome
  const staffCheck = inspectRecipeTome('ancient_staff_tome', (id) => crafting.isRecipeUnlocked(id));
  assert.equal(staffCheck.isTome, true);
  assert.deepEqual(staffCheck.newlyUnlockableIds, ['recipe_ancient_crystal_staff']);
  crafting.unlockRecipe('recipe_ancient_crystal_staff');
  assert.equal(crafting.isRecipeUnlocked('recipe_ancient_crystal_staff'), true);

  // Re-reading returns zero new unlocks
  const staffReCheck = inspectRecipeTome('ancient_staff_tome', (id) =>
    crafting.isRecipeUnlocked(id)
  );
  assert.equal(staffReCheck.newlyUnlockableIds.length, 0);

  // Reading temple_traps_tome unlocks both dart & flame traps
  const trapCheck = inspectRecipeTome('temple_traps_tome', (id) => crafting.isRecipeUnlocked(id));
  assert.deepEqual(trapCheck.newlyUnlockableIds, ['recipe_dart_trap', 'recipe_flame_trap']);
  for (const id of trapCheck.newlyUnlockableIds) {
    crafting.unlockRecipe(id);
  }
  assert.equal(crafting.isRecipeUnlocked('recipe_dart_trap'), true);
  assert.equal(crafting.isRecipeUnlocked('recipe_flame_trap'), true);

  // Reading dungeon_relic_tome unlocks relic amulet
  const relicCheck = inspectRecipeTome('dungeon_relic_tome', (id) => crafting.isRecipeUnlocked(id));
  assert.deepEqual(relicCheck.newlyUnlockableIds, ['recipe_relic_amulet']);
  crafting.unlockRecipe('recipe_relic_amulet');
  assert.equal(crafting.isRecipeUnlocked('recipe_relic_amulet'), true);
});

test('v3.6.3 generateShuffledRuneOrder never returns [0,1,2], triggers trap penalty on wrong order, and formats seal hint', () => {
  for (let seed = 100; seed < 125; seed += 1) {
    const seq = generateShuffledRuneOrder(seed, `dungeon_crypt_${seed}`);
    assert.equal(seq.length, 3);
    assert.notDeepEqual(seq, [0, 1, 2]);
    assert.deepEqual([...seq].sort((a, b) => a - b), [0, 1, 2]);
  }

  const order = [2, 0, 1] as const;
  const hint = formatRuneOrderHint(order);
  assert.ok(hint.includes('Kadim Rün İpucu'));
  assert.ok(hint.includes('→'));

  let state = createPuzzleProgress('puzzle_v4', 'sequence', 3, false, order);
  const wrong = interactWithPuzzleRune(state, 0);
  assert.equal(wrong.outcome, 'reset');
  assert.equal(wrong.triggerTrapPenalty, true);
  state = wrong.next;

  const s1 = interactWithPuzzleRune(state, 2);
  assert.equal(s1.outcome, 'activated');
  state = s1.next;

  const s2 = interactWithPuzzleRune(state, 0);
  assert.equal(s2.outcome, 'activated');
  state = s2.next;

  const s3 = interactWithPuzzleRune(state, 1);
  assert.equal(s3.outcome, 'solved');
  assert.equal(s3.next.solved, true);
});

test('v3.6.3 getScaledTrapDamage scales 20..35 across dungeon tiers and rollUniqueDungeonChestLoot prevents duplicate featured relics', () => {
  assert.ok(getScaledTrapDamage('spike', 'ancient_crypt') >= 20);
  assert.ok(getScaledTrapDamage('dart', 'fire_temple') >= 24);
  assert.ok(getScaledTrapDamage('flame', 'air_temple') >= 32);
  assert.ok(getScaledTrapDamage('flame', 'air_temple') <= 35);

  const used = new Set<string>();
  const mainLoot = rollUniqueDungeonChestLoot('ancient_crypt', 777111, used, 'main');
  const secretLoot = rollUniqueDungeonChestLoot('ancient_crypt', 777111, used, 'secret');
  const bossLoot = rollUniqueDungeonChestLoot('ancient_crypt', 777111, used, 'boss');

  const mainFeatured = mainLoot.items.filter((e) => e.count === 1).map((e) => e.itemId);
  const secretFeatured = secretLoot.items.filter((e) => e.count === 1).map((e) => e.itemId);
  const bossFeatured = bossLoot.items.filter((e) => e.count === 1).map((e) => e.itemId);

  for (const id of secretFeatured) {
    assert.equal(mainFeatured.includes(id), false, `Duplicate featured item across main & secret chest: ${id}`);
  }
  for (const id of bossFeatured) {
    assert.equal(mainFeatured.includes(id), false, `Duplicate featured item across main & boss chest: ${id}`);
    assert.equal(secretFeatured.includes(id), false, `Duplicate featured item across secret & boss chest: ${id}`);
  }
});

