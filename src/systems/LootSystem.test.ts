import assert from 'node:assert/strict';
import test from 'node:test';
import { ELITE_REWARD_MULTIPLIER, getEnemyById } from '../data/EnemyRegistry';
import {
  addAncientTokens,
  addWalletCopper,
  applyNormalDeathPenalty,
  breakDownCopper,
  createEmptyWallet,
  formatCopperCoins,
  normalizeWallet,
  rollEnemyLoot,
} from './LootSystem';

test('breakDownCopper and formatCopperCoins convert 100 copper -> 1 silver -> 1 gold accurately', () => {
  assert.deepEqual(breakDownCopper(0), { gold: 0, silver: 0, copper: 0 });
  assert.equal(formatCopperCoins(0), '0B');

  assert.deepEqual(breakDownCopper(99), { gold: 0, silver: 0, copper: 99 });
  assert.equal(formatCopperCoins(99), '99B');

  assert.deepEqual(breakDownCopper(100), { gold: 0, silver: 1, copper: 0 });
  assert.equal(formatCopperCoins(100), '1G 0B');

  assert.deepEqual(breakDownCopper(500), { gold: 0, silver: 5, copper: 0 });
  assert.equal(formatCopperCoins(500), '5G 0B');

  assert.deepEqual(breakDownCopper(12345), { gold: 1, silver: 23, copper: 45 });
  assert.equal(formatCopperCoins(12345), '1A 23G 45B');
});

test('applyNormalDeathPenalty deducts 20% carried copper while keeping Ancient Tokens 100% intact', () => {
  let wallet = createEmptyWallet();
  wallet = addWalletCopper(wallet, 500);
  wallet = addAncientTokens(wallet, 7);

  const penalty = applyNormalDeathPenalty(wallet);
  assert.equal(penalty.lostCopper, 100);
  assert.equal(penalty.nextWallet.copper, 400);
  assert.equal(penalty.nextWallet.ancientTokens, 7, 'Ancient Tokens must never be lost on death');

  // Small copper amount floors 20% cleanly
  const tiny = applyNormalDeathPenalty({ copper: 4, ancientTokens: 2 });
  assert.equal(tiny.lostCopper, 0);
  assert.equal(tiny.nextWallet.copper, 4);
  assert.equal(tiny.nextWallet.ancientTokens, 2);

  // normalizeWallet clamps negative/NaN values cleanly
  assert.deepEqual(normalizeWallet({ copper: -50, ancientTokens: Number.NaN }), {
    copper: 0,
    ancientTokens: 0,
  });
});

test('rollEnemyLoot grants deterministic normal loot and Elite 2x XP/copper plus eliteOnly bonus drops', () => {
  const slime = getEnemyById('forest_slime');
  assert.ok(slime);

  // Always pass chance rolls (0.01) -> picks minimum count and passes every chance check
  const normalRoll = rollEnemyLoot(slime, false, () => 0.01);
  assert.equal(normalRoll.xp, slime.xpReward);
  assert.equal(normalRoll.copper, slime.lootTable.copperMin);
  assert.ok(normalRoll.drops.some((d) => d.itemId === 'slime_gel'));
  assert.ok(
    !normalRoll.drops.some((d) => d.itemId === 'health_potion'),
    'normal slime must not drop eliteOnly bonus items'
  );

  const eliteRoll = rollEnemyLoot(slime, true, () => 0.01);
  assert.equal(eliteRoll.xp, Math.round(slime.xpReward * ELITE_REWARD_MULTIPLIER));
  assert.equal(eliteRoll.copper, Math.round(slime.lootTable.copperMin * ELITE_REWARD_MULTIPLIER));
  assert.equal(eliteRoll.ancientTokens, 1, 'elite roll with 0.01 should award an Ancient Token');
  assert.ok(
    eliteRoll.drops.some((d) => d.itemId === 'health_potion'),
    'elite slime should unlock eliteOnly bonus drop'
  );
});
