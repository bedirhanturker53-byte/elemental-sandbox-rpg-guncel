import assert from 'node:assert/strict';
import test from 'node:test';
import { getBossById } from '../data/BossRegistry';
import {
  DIFFICULTY_ORDER,
  getAllDifficultyProfiles,
  getDifficultyProfileById,
} from '../data/DifficultyRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getExpertBossAccessoryId, rollBossLoot } from './bossLogic';
import {
  applyDifficultyToBossStats,
  applyDifficultyToEnemyStats,
  applyDifficultyToRewards,
  getDifficultyModifiers,
  getDifficultyProfile,
  isPermadeathDifficulty,
  normalizeDifficultyId,
  parseWorldSeedInput,
  scaleDropChance,
} from './difficultyLogic';
import { rollEnemyLoot } from './LootSystem';
import { getEliteSpawnChance } from './spawnLogic';

test('DifficultyRegistry exposes 4 frozen profiles in exact progression order', () => {
  assert.deepEqual([...DIFFICULTY_ORDER], ['normal', 'expert', 'master', 'hardcore']);
  const all = getAllDifficultyProfiles();
  assert.equal(all.length, 4);
  for (const profile of all) {
    assert.equal(Object.isFrozen(profile), true);
  }
  assert.equal(getDifficultyProfileById('hardcore').permadeath, true);
});

test('normalizeDifficultyId maps legacy difficulty strings and unknowns safely', () => {
  assert.equal(normalizeDifficultyId('normal'), 'normal');
  assert.equal(normalizeDifficultyId('expert'), 'expert');
  assert.equal(normalizeDifficultyId('master'), 'master');
  assert.equal(normalizeDifficultyId('hardcore'), 'hardcore');
  assert.equal(normalizeDifficultyId('hard'), 'expert');
  assert.equal(normalizeDifficultyId('journey'), 'normal');
  assert.equal(normalizeDifficultyId(''), 'normal');
  assert.equal(normalizeDifficultyId(null), 'normal');
  assert.equal(normalizeDifficultyId(undefined), 'normal');
  assert.equal(normalizeDifficultyId('unknown_mode'), 'normal');
});

test('Only hardcore enables permadeath', () => {
  assert.equal(isPermadeathDifficulty('normal'), false);
  assert.equal(isPermadeathDifficulty('expert'), false);
  assert.equal(isPermadeathDifficulty('master'), false);
  assert.equal(isPermadeathDifficulty('hardcore'), true);
});

test('Enemy stats scale accurately across all 4 difficulty modes', () => {
  const base = {
    maxHealth: 100,
    physicalDamage: 20,
    elementalDamage: 10,
    moveSpeed: 100,
    attackCooldownMs: 1000,
  };

  const normal = applyDifficultyToEnemyStats(base, 'normal');
  assert.deepEqual(normal, base);

  const expert = applyDifficultyToEnemyStats(base, 'expert');
  assert.equal(expert.maxHealth, 145);
  assert.equal(expert.physicalDamage, 27);
  assert.equal(expert.elementalDamage, 14);
  assert.equal(expert.moveSpeed, 110);
  assert.equal(expert.attackCooldownMs, 900);

  const master = applyDifficultyToEnemyStats(base, 'master');
  assert.equal(master.maxHealth, 220);
  assert.equal(master.physicalDamage, 37);
  assert.equal(master.elementalDamage, 19);
  assert.equal(master.moveSpeed, 120);
  assert.equal(master.attackCooldownMs, 800);

  const hardcore = applyDifficultyToEnemyStats(base, 'hardcore');
  assert.equal(hardcore.maxHealth, 160);
  assert.equal(hardcore.physicalDamage, 30);
  assert.equal(hardcore.elementalDamage, 15);
  assert.equal(hardcore.moveSpeed, 112);
  assert.equal(hardcore.attackCooldownMs, 880);
});

test('Boss stats scale HP, damage, cooldown multipliers, and extra projectiles per difficulty', () => {
  const base = { maxHealth: 1000, physicalDamage: 50, elementalDamage: 40 };

  const normal = applyDifficultyToBossStats(base, 'normal');
  assert.equal(normal.maxHealth, 1000);
  assert.equal(normal.physicalDamage, 50);
  assert.equal(normal.elementalDamage, 40);
  assert.equal(normal.attackCooldownMultiplier, 1.0);
  assert.equal(normal.extraProjectiles, 0);

  const expert = applyDifficultyToBossStats(base, 'expert');
  assert.equal(expert.maxHealth, 1450);
  assert.equal(expert.physicalDamage, 64);
  assert.equal(expert.elementalDamage, 51);
  assert.equal(expert.attackCooldownMultiplier, 0.88);
  assert.equal(expert.extraProjectiles, 1);

  const master = applyDifficultyToBossStats(base, 'master');
  assert.equal(master.maxHealth, 2350);
  assert.equal(master.physicalDamage, 95);
  assert.equal(master.elementalDamage, 76);
  assert.equal(master.attackCooldownMultiplier, 0.75);
  assert.equal(master.extraProjectiles, 2);

  const hardcore = applyDifficultyToBossStats(base, 'hardcore');
  assert.equal(hardcore.maxHealth, 1700);
  assert.equal(hardcore.physicalDamage, 78);
  assert.equal(hardcore.elementalDamage, 62);
  assert.equal(hardcore.attackCooldownMultiplier, 0.82);
  assert.equal(hardcore.extraProjectiles, 1);
});

test('Rewards and drop chances scale properly and bonus Ancient Tokens apply only to bosses', () => {
  const enemyRewardMaster = applyDifficultyToRewards(
    { baseXp: 100, baseCopper: 100, baseAncientTokens: 1, isBoss: false },
    'master'
  );
  assert.equal(enemyRewardMaster.xp, 175);
  assert.equal(enemyRewardMaster.copper, 185);
  assert.equal(enemyRewardMaster.ancientTokens, 1);

  const bossRewardMaster = applyDifficultyToRewards(
    { baseXp: 1000, baseCopper: 1000, baseAncientTokens: 5, isBoss: true },
    'master'
  );
  assert.equal(bossRewardMaster.xp, 1750);
  assert.equal(bossRewardMaster.copper, 1850);
  assert.equal(bossRewardMaster.ancientTokens, 7);

  assert.equal(scaleDropChance(0.5, 'normal'), 0.5);
  assert.equal(scaleDropChance(0.5, 'master'), 0.75);
  assert.equal(scaleDropChance(0.9, 'master'), 1);
  assert.equal(scaleDropChance(0, 'master'), 0);
});

test('Elite spawn chance, LootSystem, and bossLogic integrate difficulty scaling cleanly', () => {
  const normalElite = getEliteSpawnChance(false, undefined, 0);
  const masterProfile = getDifficultyProfile('master');
  const masterElite = getEliteSpawnChance(false, undefined, masterProfile.eliteChanceBonus);
  assert.ok(masterElite > normalElite);
  assert.equal(
    Number((masterElite - normalElite).toFixed(4)),
    Number(masterProfile.eliteChanceBonus.toFixed(4))
  );

  const slime = getAllEnemies()[0];
  assert.ok(slime);
  const normalEnemyLoot = rollEnemyLoot(slime, false, () => 0.5, 'normal');
  const masterEnemyLoot = rollEnemyLoot(slime, false, () => 0.5, 'master');
  assert.ok(masterEnemyLoot.xp > normalEnemyLoot.xp);
  assert.ok(masterEnemyLoot.copper > normalEnemyLoot.copper);

  const rootBoss = getBossById('ancient_root_guardian');
  assert.ok(rootBoss);
  const normalBossLoot = rollBossLoot(rootBoss, () => 0.5, 'normal');
  const masterBossLoot = rollBossLoot(rootBoss, () => 0.5, 'master');
  assert.ok(masterBossLoot.xp > normalBossLoot.xp);
  assert.ok(masterBossLoot.copper > normalBossLoot.copper);
  assert.equal(
    masterBossLoot.ancientTokens,
    normalBossLoot.ancientTokens + masterProfile.bonusAncientTokensOnBoss
  );
});

test('v3.8.0 getDifficultyModifiers, parseWorldSeedInput, and 3 Expert Boss Accessories work deterministically', () => {
  const normalMod = getDifficultyModifiers('normal');
  assert.equal(normalMod.copperMultiplier, 1.0);
  assert.equal(normalMod.grantsExpertBossLoot, false);

  const expertMod = getDifficultyModifiers('expert');
  assert.equal(expertMod.enemyHpMultiplier, 1.45);
  assert.equal(expertMod.enemyDamageMultiplier, 1.35);
  assert.equal(expertMod.bossHpMultiplier, 1.45);
  assert.equal(expertMod.bossDamageMultiplier, 1.28);
  assert.equal(expertMod.bossAttackCooldownMultiplier, 0.88);
  assert.equal(expertMod.copperMultiplier, 1.6);
  assert.equal(expertMod.xpMultiplier, 1.3);
  assert.equal(expertMod.lootDropChanceMultiplier, 1.3);
  assert.equal(expertMod.grantsExpertBossLoot, true);

  // parseWorldSeedInput supports empty (random), numeric, and deterministic text hashes
  assert.equal(parseWorldSeedInput('   ', () => 0.5), 450_099_999);
  assert.equal(parseWorldSeedInput('4242'), 4242);
  const textSeedA = parseWorldSeedInput('KadimDunya');
  const textSeedB = parseWorldSeedInput('KadimDunya');
  const textSeedC = parseWorldSeedInput('FarkliTohum');
  assert.equal(textSeedA, textSeedB);
  assert.notEqual(textSeedA, textSeedC);
  assert.ok(textSeedA > 0 && Number.isInteger(textSeedA));

  // Expert Boss Accessories exist and drop only in Expert+ mode
  const rootHeart = getItemById('acc_expert_root_heart');
  const tempestCrest = getItemById('acc_expert_tempest_crest');
  const balanceCore = getItemById('acc_expert_balance_core');
  assert.ok(rootHeart && tempestCrest && balanceCore);
  assert.equal(getExpertBossAccessoryId('ancient_root_guardian'), 'acc_expert_root_heart');
  assert.equal(getExpertBossAccessoryId('air_guardian'), 'acc_expert_tempest_crest');
  assert.equal(getExpertBossAccessoryId('storm_titan'), 'acc_expert_tempest_crest');
  assert.equal(getExpertBossAccessoryId('lord_of_ancient_balance'), 'acc_expert_balance_core');

  const rootBoss = getBossById('ancient_root_guardian');
  assert.ok(rootBoss);
  const normalDrops = rollBossLoot(rootBoss, () => 0.99, 'normal');
  const expertDrops = rollBossLoot(rootBoss, () => 0.99, 'expert');
  assert.equal(
    normalDrops.items.some((i) => i.itemId === 'acc_expert_root_heart'),
    false
  );
  assert.equal(
    expertDrops.items.some((i) => i.itemId === 'acc_expert_root_heart'),
    true
  );
});
