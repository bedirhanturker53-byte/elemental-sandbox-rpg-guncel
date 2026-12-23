import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSpikeHazardContact,
  createInitialAmbushState,
  DUNGEON_SPIKE_COOLDOWN_MS,
  DUNGEON_SPIKE_DAMAGE,
  DUNGEON_SPIKE_KNOCKBACK_VY,
  evaluateDualSwitchPuzzle,
  evaluateElementRuneHit,
  resetAmbushOnPlayerDeath,
  stepAmbushEncounter,
  triggerAmbushEntry,
} from './dungeonPuzzleLogic';

test('evaluateDualSwitchPuzzle unlocks only when all hidden dungeon switches are active', () => {
  assert.deepEqual(evaluateDualSwitchPuzzle([]), {
    solved: false,
    activeCount: 0,
    totalCount: 0,
  });
  assert.deepEqual(evaluateDualSwitchPuzzle([false, false]), {
    solved: false,
    activeCount: 0,
    totalCount: 2,
  });
  assert.deepEqual(evaluateDualSwitchPuzzle([true, false]), {
    solved: false,
    activeCount: 1,
    totalCount: 2,
  });
  assert.deepEqual(evaluateDualSwitchPuzzle([true, true]), {
    solved: true,
    activeCount: 2,
    totalCount: 2,
  });
});

test('evaluateElementRuneHit activates only on matching base element and emits Turkish mismatch hint otherwise', () => {
  const fireMatch = evaluateElementRuneHit('fire', 'fire');
  assert.equal(fireMatch.activated, true);
  assert.equal(fireMatch.mismatch, false);
  assert.ok(fireMatch.noticeMessage.includes('Ateş'));

  const fireMismatch = evaluateElementRuneHit('fire', 'water');
  assert.equal(fireMismatch.activated, false);
  assert.equal(fireMismatch.mismatch, true);
  assert.equal(fireMismatch.noticeMessage, '✨ Bu mühür Ateş enerjisi gerektiriyor!');

  const physicalMismatch = evaluateElementRuneHit('air', 'physical');
  assert.equal(physicalMismatch.activated, false);
  assert.equal(physicalMismatch.noticeMessage, '✨ Bu mühür Hava enerjisi gerektiriyor!');

  assert.equal(evaluateElementRuneHit('water', 'water').activated, true);
  assert.equal(evaluateElementRuneHit('earth', 'earth').activated, true);
  assert.equal(evaluateElementRuneHit('air', 'air').activated, true);
});

test('Ambush encounter progresses cleanly through idle -> wave_1 -> wave_2 -> cleared and unlocks gate & chest', () => {
  const initial = createInitialAmbushState(false);
  assert.equal(initial.phase, 'idle');
  assert.equal(initial.gateLocked, false);
  assert.equal(initial.chestUnlocked, false);

  // Entering room locks gate and spawns Wave 1 (3 enemies)
  const entered = triggerAmbushEntry(initial, 3);
  assert.equal(entered.gateAction, 'close');
  assert.equal(entered.shouldSpawnWave, 1);
  assert.equal(entered.next.phase, 'wave_1');
  assert.equal(entered.next.gateLocked, true);
  assert.equal(entered.next.remainingEnemies, 3);

  // Re-entering while active is a no-op
  const duplicateEntry = triggerAmbushEntry(entered.next, 3);
  assert.equal(duplicateEntry.gateAction, 'none');
  assert.equal(duplicateEntry.shouldSpawnWave, 0);

  // Still 2 enemies alive in Wave 1
  const midWave1 = stepAmbushEncounter(entered.next, 2, 3);
  assert.equal(midWave1.next.phase, 'wave_1');
  assert.equal(midWave1.next.remainingEnemies, 2);
  assert.equal(midWave1.shouldSpawnWave, 0);
  assert.equal(midWave1.justCleared, false);

  // Wave 1 cleared (0 alive) -> triggers Wave 2 (3 enemies including elite)
  const toWave2 = stepAmbushEncounter(midWave1.next, 0, 3);
  assert.equal(toWave2.next.phase, 'wave_2');
  assert.equal(toWave2.shouldSpawnWave, 2);
  assert.equal(toWave2.next.gateLocked, true);
  assert.equal(toWave2.next.remainingEnemies, 3);

  // Wave 2 cleared -> opens gate and unlocks treasure chest
  const cleared = stepAmbushEncounter(toWave2.next, 0, 3);
  assert.equal(cleared.next.phase, 'cleared');
  assert.equal(cleared.gateAction, 'open');
  assert.equal(cleared.justCleared, true);
  assert.equal(cleared.next.gateLocked, false);
  assert.equal(cleared.next.chestUnlocked, true);
});

test('resetAmbushOnPlayerDeath opens locked gates and despawns active wave enemies with zero soft-lock', () => {
  const entered = triggerAmbushEntry(createInitialAmbushState(false), 3);
  const reset = resetAmbushOnPlayerDeath(entered.next);
  assert.equal(reset.gateAction, 'open');
  assert.equal(reset.shouldDespawnAmbushEnemies, true);
  assert.equal(reset.next.phase, 'idle');
  assert.equal(reset.next.gateLocked, false);

  // Already cleared ambush is NOT reset on later player death
  const clearedReset = resetAmbushOnPlayerDeath(createInitialAmbushState(true));
  assert.equal(clearedReset.gateAction, 'none');
  assert.equal(clearedReset.shouldDespawnAmbushEnemies, false);
  assert.equal(clearedReset.next.phase, 'cleared');
});

test('computeSpikeHazardContact enforces 600ms cooldown and upward knockback', () => {
  const hit1 = computeSpikeHazardContact(-1000, 1000);
  assert.equal(hit1.triggered, true);
  assert.equal(hit1.damage, DUNGEON_SPIKE_DAMAGE);
  assert.equal(hit1.knockbackVy, DUNGEON_SPIKE_KNOCKBACK_VY);
  assert.equal(hit1.nextLastHitAtMs, 1000);

  // Within 600ms cooldown -> blocked
  const blocked = computeSpikeHazardContact(hit1.nextLastHitAtMs, 1000 + DUNGEON_SPIKE_COOLDOWN_MS - 1);
  assert.equal(blocked.triggered, false);
  assert.equal(blocked.damage, 0);

  // At 600ms -> triggers again
  const hit2 = computeSpikeHazardContact(hit1.nextLastHitAtMs, 1000 + DUNGEON_SPIKE_COOLDOWN_MS);
  assert.equal(hit2.triggered, true);
  assert.equal(hit2.damage, DUNGEON_SPIKE_DAMAGE);
});

test('v2.6.0 mysterious rune mode hides element name spoilers and temple door / boss chest unlock evaluators enforce Boss Keys', async () => {
  const { evaluateTempleDoorUnlock, evaluateBossChestUnlock } = await import('./dungeonPuzzleLogic');
  const { getBossById } = await import('../data/BossRegistry');

  // Mysterious rune mismatch does NOT reveal "Ateş" or "Hava" text
  const mysteryMismatch = evaluateElementRuneHit('fire', 'water', true);
  assert.equal(mysteryMismatch.activated, false);
  assert.equal(mysteryMismatch.mismatch, true);
  assert.equal(mysteryMismatch.noticeMessage.includes('Ateş'), false);

  // Temple door unlock requires reusable ancient_temple_key (consumeKey = false)
  const doorLocked = evaluateTempleDoorUnlock({
    alreadyUnlocked: false,
    hasTempleKey: false,
    dungeonName: 'Ateş Tapınağı',
  });
  assert.equal(doorLocked.unlocked, false);
  assert.ok(doorLocked.noticeMessage.includes('Kadim Tapınak Anahtarı'));

  const doorOpen = evaluateTempleDoorUnlock({
    alreadyUnlocked: false,
    hasTempleKey: true,
    dungeonName: 'Ateş Tapınağı',
  });
  assert.equal(doorOpen.unlocked, true);
  assert.equal(doorOpen.consumeKey, false);

  // Boss chest unlock requires consumable boss_vault_key (consumeKey = true)
  const chestLocked = evaluateBossChestUnlock({ alreadyOpened: false, hasBossVaultKey: false });
  assert.equal(chestLocked.opened, false);
  const chestOpen = evaluateBossChestUnlock({ alreadyOpened: false, hasBossVaultKey: true });
  assert.equal(chestOpen.opened, true);
  assert.equal(chestOpen.consumeKey, true);

  // BossRegistry guarantees 100% key drops from Root Guardian and Elemental Guardians
  const rootGuardian = getBossById('ancient_root_guardian');
  assert.ok(
    rootGuardian?.lootTable.some((e) => e.itemId === 'ancient_temple_key' && e.chance === 1),
    'ancient_root_guardian must drop ancient_temple_key at 100% chance'
  );
  for (const guardianId of ['fire_guardian', 'water_guardian', 'earth_guardian', 'air_guardian', 'frost_lord', 'storm_titan']) {
    const boss = getBossById(guardianId);
    assert.ok(
      boss?.lootTable.some((e) => e.itemId === 'boss_vault_key' && e.chance === 1),
      `${guardianId} must drop boss_vault_key at 100% chance`
    );
  }
});

