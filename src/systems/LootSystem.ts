import { ELITE_REWARD_MULTIPLIER } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import type { DifficultyId, EnemyData, Rarity, WalletData } from '../data/types';
import { applyDifficultyToRewards, scaleDropChance } from './difficultyLogic';

export const COPPER_PER_SILVER = 100;
export const SILVER_PER_GOLD = 100;
export const COPPER_PER_GOLD = COPPER_PER_SILVER * SILVER_PER_GOLD;
export const NORMAL_DEATH_COPPER_LOSS_RATIO = 0.2;

export interface WalletBreakdown {
  readonly gold: number;
  readonly silver: number;
  readonly copper: number;
}

export interface RolledLootDrop {
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
}

export interface EnemyLootRollResult {
  readonly xp: number;
  readonly copper: number;
  readonly ancientTokens: number;
  readonly drops: readonly RolledLootDrop[];
}

export interface NormalDeathPenaltyResult {
  readonly lostCopper: number;
  readonly nextWallet: WalletData;
}

export function createEmptyWallet(): WalletData {
  return { copper: 0, ancientTokens: 0 };
}

export function normalizeWallet(raw: Partial<WalletData> | null | undefined): WalletData {
  const copper =
    typeof raw?.copper === 'number' && Number.isFinite(raw.copper)
      ? Math.max(0, Math.floor(raw.copper))
      : 0;
  const ancientTokens =
    typeof raw?.ancientTokens === 'number' && Number.isFinite(raw.ancientTokens)
      ? Math.max(0, Math.floor(raw.ancientTokens))
      : 0;
  return { copper, ancientTokens };
}

export function breakDownCopper(totalCopper: number): WalletBreakdown {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalCopper) ? totalCopper : 0));
  const gold = Math.floor(safe / COPPER_PER_GOLD);
  const remAfterGold = safe % COPPER_PER_GOLD;
  const silver = Math.floor(remAfterGold / COPPER_PER_SILVER);
  const copper = remAfterGold % COPPER_PER_SILVER;
  return { gold, silver, copper };
}

export function formatCopperCoins(totalCopper: number): string {
  const { gold, silver, copper } = breakDownCopper(totalCopper);
  const parts: string[] = [];
  if (gold > 0) {
    parts.push(`${gold}A`);
  }
  if (silver > 0 || gold > 0) {
    parts.push(`${silver}G`);
  }
  parts.push(`${copper}B`);
  return parts.join(' ');
}

export function addWalletCopper(wallet: WalletData, amount: number): WalletData {
  const delta = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return {
    copper: wallet.copper + delta,
    ancientTokens: wallet.ancientTokens,
  };
}

export function addAncientTokens(wallet: WalletData, amount: number): WalletData {
  const delta = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  return {
    copper: wallet.copper,
    ancientTokens: wallet.ancientTokens + delta,
  };
}

/**
 * Normal mode death penalty:
 * Deducts 20% of carried copper (`Math.floor(copper * 0.2)`).
 * Ancient Tokens, Inventory, Hotbar, and Equipment are 100% preserved.
 */
export function applyNormalDeathPenalty(wallet: WalletData): NormalDeathPenaltyResult {
  const safeCopper = Math.max(0, Math.floor(wallet.copper));
  const lostCopper = Math.floor(safeCopper * NORMAL_DEATH_COPPER_LOSS_RATIO);
  return {
    lostCopper,
    nextWallet: {
      copper: Math.max(0, safeCopper - lostCopper),
      ancientTokens: Math.max(0, Math.floor(wallet.ancientTokens)),
    },
  };
}

function rollIntInclusive(min: number, max: number, randomFn: () => number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (lo === hi) {
    return lo;
  }
  return lo + Math.floor(randomFn() * (hi - lo + 1));
}

/**
 * Deterministic loot roller (supports custom randomFn for unit tests).
 * Elite enemies grant 2x XP/copper and unlock eliteOnly bonus drops + higher ancient token chance.
 */
export function rollEnemyLoot(
  enemy: EnemyData,
  isElite: boolean,
  randomFn: () => number = Math.random,
  difficulty: DifficultyId = 'normal'
): EnemyLootRollResult {
  const rewardMult = isElite ? ELITE_REWARD_MULTIPLIER : 1;
  const rawXp = Math.max(1, Math.round(enemy.xpReward * rewardMult));

  const baseCopper = rollIntInclusive(
    enemy.lootTable.copperMin,
    enemy.lootTable.copperMax,
    randomFn
  );
  const rawCopper = Math.max(0, Math.round(baseCopper * rewardMult));

  const baseTokenChance = enemy.lootTable.ancientTokenChance ?? 0;
  const effectiveTokenChance = scaleDropChance(
    isElite
      ? Math.min(1, Math.max(baseTokenChance * 2, baseTokenChance > 0 ? 0.35 : 0.15))
      : baseTokenChance,
    difficulty
  );
  const rawAncientTokens = effectiveTokenChance > 0 && randomFn() < effectiveTokenChance ? 1 : 0;

  const scaledRewards = applyDifficultyToRewards(
    {
      baseXp: rawXp,
      baseCopper: rawCopper,
      baseAncientTokens: rawAncientTokens,
      isBoss: false,
    },
    difficulty
  );

  const drops: RolledLootDrop[] = [];
  for (const entry of enemy.lootTable.entries) {
    if (entry.eliteOnly && !isElite) {
      continue;
    }
    const effectiveChance = scaleDropChance(entry.chance, difficulty);
    if (randomFn() < effectiveChance) {
      const count = rollIntInclusive(entry.minCount, entry.maxCount, randomFn);
      if (count > 0) {
        const itemDef = getItemById(entry.itemId);
        const rarity: Rarity = entry.rarity ?? itemDef?.baseRarity ?? 'common';
        drops.push({
          itemId: entry.itemId,
          count,
          rarity,
        });
      }
    }
  }

  return {
    xp: Math.max(1, scaledRewards.xp),
    copper: scaledRewards.copper,
    ancientTokens: scaledRewards.ancientTokens,
    drops,
  };
}
