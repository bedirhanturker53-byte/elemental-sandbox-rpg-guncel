import { getDifficultyProfileById } from '../data/DifficultyRegistry';
import type { DifficultyId, DifficultyProfile } from '../data/types';

export interface ScaledEnemyStats {
  readonly maxHealth: number;
  readonly physicalDamage: number;
  readonly elementalDamage: number;
  readonly moveSpeed: number;
  readonly attackCooldownMs: number;
}

export interface ScaledBossStats {
  readonly maxHealth: number;
  readonly physicalDamage: number;
  readonly elementalDamage: number;
  readonly attackCooldownMultiplier: number;
  readonly extraProjectiles: number;
}

export interface RewardCalculationInput {
  readonly baseXp: number;
  readonly baseCopper: number;
  readonly baseAncientTokens?: number;
  readonly isBoss?: boolean;
}

export interface ScaledRewards {
  readonly xp: number;
  readonly copper: number;
  readonly ancientTokens: number;
  readonly lootDropChanceMultiplier: number;
}

/**
 * Normalizes any raw/legacy difficulty value into a valid Phase 8.1 DifficultyId.
 * Maps legacy 'hard' -> 'expert' and 'journey' -> 'normal' for full backward compatibility.
 */
export function normalizeDifficultyId(raw: unknown): DifficultyId {
  if (raw === 'normal' || raw === 'expert' || raw === 'master' || raw === 'hardcore') {
    return raw;
  }
  if (raw === 'hard') {
    return 'expert';
  }
  if (raw === 'journey') {
    return 'normal';
  }
  return 'normal';
}

export function getDifficultyProfile(difficulty: DifficultyId | unknown): DifficultyProfile {
  return getDifficultyProfileById(normalizeDifficultyId(difficulty));
}

export function isPermadeathDifficulty(difficulty: DifficultyId | unknown): boolean {
  return getDifficultyProfile(difficulty).permadeath;
}

export function applyDifficultyToEnemyStats(
  base: {
    readonly maxHealth: number;
    readonly physicalDamage: number;
    readonly elementalDamage: number;
    readonly moveSpeed: number;
    readonly attackCooldownMs: number;
  },
  difficulty: DifficultyId
): ScaledEnemyStats {
  const profile = getDifficultyProfileById(difficulty);
  return {
    maxHealth: Math.max(1, Math.round(base.maxHealth * profile.enemyHpMultiplier)),
    physicalDamage:
      base.physicalDamage > 0
        ? Math.max(1, Math.round(base.physicalDamage * profile.enemyDamageMultiplier))
        : 0,
    elementalDamage:
      base.elementalDamage > 0
        ? Math.max(1, Math.round(base.elementalDamage * profile.enemyDamageMultiplier))
        : 0,
    moveSpeed: Math.max(20, Math.round(base.moveSpeed * profile.enemySpeedMultiplier)),
    attackCooldownMs: Math.max(
      250,
      Math.round(base.attackCooldownMs * profile.enemyAttackCooldownMultiplier)
    ),
  };
}

export function applyDifficultyToBossStats(
  base: {
    readonly maxHealth: number;
    readonly physicalDamage: number;
    readonly elementalDamage: number;
  },
  difficulty: DifficultyId
): ScaledBossStats {
  const profile = getDifficultyProfileById(difficulty);
  return {
    maxHealth: Math.max(1, Math.round(base.maxHealth * profile.bossHpMultiplier)),
    physicalDamage:
      base.physicalDamage > 0
        ? Math.max(1, Math.round(base.physicalDamage * profile.bossDamageMultiplier))
        : 0,
    elementalDamage:
      base.elementalDamage > 0
        ? Math.max(1, Math.round(base.elementalDamage * profile.bossDamageMultiplier))
        : 0,
    attackCooldownMultiplier: profile.bossAttackCooldownMultiplier,
    extraProjectiles: profile.bossExtraProjectiles,
  };
}

export function applyDifficultyToRewards(
  input: RewardCalculationInput,
  difficulty: DifficultyId
): ScaledRewards {
  const profile = getDifficultyProfileById(difficulty);
  const xp = Math.max(0, Math.round(input.baseXp * profile.xpMultiplier));
  const copper = Math.max(0, Math.round(input.baseCopper * profile.copperMultiplier));
  const baseTokens = Math.max(0, Math.floor(input.baseAncientTokens ?? 0));
  const bonusTokens = input.isBoss ? profile.bonusAncientTokensOnBoss : 0;

  return {
    xp,
    copper,
    ancientTokens: baseTokens + bonusTokens,
    lootDropChanceMultiplier: profile.lootDropChanceMultiplier,
  };
}

export function scaleDropChance(baseChance: number, difficulty: DifficultyId): number {
  const profile = getDifficultyProfileById(difficulty);
  return Math.min(1, Math.max(0, baseChance * profile.lootDropChanceMultiplier));
}

export interface DifficultyModifiers {
  readonly id: DifficultyId;
  readonly enemyHpMultiplier: number;
  readonly enemyDamageMultiplier: number;
  readonly enemySpeedMultiplier: number;
  readonly enemyAttackCooldownMultiplier: number;
  readonly bossHpMultiplier: number;
  readonly bossDamageMultiplier: number;
  readonly bossAttackCooldownMultiplier: number;
  readonly bossExtraProjectiles: number;
  readonly copperMultiplier: number;
  readonly xpMultiplier: number;
  readonly lootDropChanceMultiplier: number;
  readonly bonusAncientTokensOnBoss: number;
  readonly grantsExpertBossLoot: boolean;
  readonly permadeath: boolean;
}

/**
 * Returns normalized difficulty multipliers from a single source of truth.
 */
export function getDifficultyModifiers(difficulty: DifficultyId | unknown): DifficultyModifiers {
  const profile = getDifficultyProfile(difficulty);
  return {
    id: profile.id,
    enemyHpMultiplier: profile.enemyHpMultiplier,
    enemyDamageMultiplier: profile.enemyDamageMultiplier,
    enemySpeedMultiplier: profile.enemySpeedMultiplier,
    enemyAttackCooldownMultiplier: profile.enemyAttackCooldownMultiplier,
    bossHpMultiplier: profile.bossHpMultiplier,
    bossDamageMultiplier: profile.bossDamageMultiplier,
    bossAttackCooldownMultiplier: profile.bossAttackCooldownMultiplier,
    bossExtraProjectiles: profile.bossExtraProjectiles,
    copperMultiplier: profile.copperMultiplier,
    xpMultiplier: profile.xpMultiplier,
    lootDropChanceMultiplier: profile.lootDropChanceMultiplier,
    bonusAncientTokensOnBoss: profile.bonusAncientTokensOnBoss,
    grantsExpertBossLoot: profile.id !== 'normal',
    permadeath: profile.permadeath,
  };
}

export function isExpertOrHigherDifficulty(difficulty: DifficultyId | unknown): boolean {
  return normalizeDifficultyId(difficulty) !== 'normal';
}

/**
 * Parses a numeric OR alphanumeric custom world seed input into a deterministic positive 31-bit integer.
 * - Empty/whitespace string falls back to a random positive integer.
 * - Pure digit string parses deterministically (clamped to 1..2147483647).
 * - Any text string hashes via FNV-1a 32-bit for reproducible cross-device world generation.
 */
export function parseWorldSeedInput(
  raw: string,
  randomFn: () => number = Math.random
): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    const r = randomFn();
    const safeR = Number.isFinite(r) ? Math.abs(r) % 1 : 0.5;
    return Math.max(1, Math.floor(safeR * 899_999_999) + 100_000);
  }

  if (/^\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(2_147_483_647, Math.max(1, parsed % 2_147_483_647 || 1));
    }
  }

  let hash = 0x811c9dc5;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const positive = (hash >>> 0) % 2_147_483_646;
  return positive + 1;
}

