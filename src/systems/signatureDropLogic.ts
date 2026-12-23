import type { DifficultyId, Rarity } from '../data/types';
import { scaleDropChance } from './difficultyLogic';

export interface SignatureDropEntry {
  readonly enemyId: string;
  readonly itemId: string;
  /** Base drop chance in Normal mode (0.02 .. 0.035 -> 2.0% .. 3.5%). */
  readonly baseChance: number;
  readonly rarity: Extract<Rarity, 'uncommon' | 'rare' | 'epic'>;
}

export interface SignatureDropRollResult {
  readonly dropped: boolean;
  readonly entry: SignatureDropEntry | null;
  readonly effectiveChance: number;
}

/**
 * v4.1.0 — 16 Terraria-style Monster-Specific Rare Signature Drops.
 * Every enemyId maps 1-to-1 to a real enemy in EnemyRegistry,
 * and every itemId maps 1-to-1 to a real item in ItemRegistry.
 */
export const SIGNATURE_DROP_TABLE: readonly SignatureDropEntry[] = Object.freeze([
  Object.freeze({
    enemyId: 'skeleton_miner',
    itemId: 'helmet_miner_lamp',
    baseChance: 0.035,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'rock_beetle',
    itemId: 'acc_carapace_shield',
    baseChance: 0.03,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'cave_bat',
    itemId: 'acc_echo_bell',
    baseChance: 0.025,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'forest_slime',
    itemId: 'acc_gel_boots',
    baseChance: 0.025,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'wolf',
    itemId: 'acc_wolf_fang',
    baseChance: 0.03,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'goblin',
    itemId: 'acc_thief_pouch',
    baseChance: 0.03,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'night_bat',
    itemId: 'acc_night_locket',
    baseChance: 0.025,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'glow_shroom_fiend',
    itemId: 'staff_spore_bloom',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'sky_harpy',
    itemId: 'acc_harpy_cloak',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'cloud_wyvern_mini',
    itemId: 'sword_wind_fang',
    baseChance: 0.035,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'dark_skeleton',
    itemId: 'pickaxe_bone_claw',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'magma_golem',
    itemId: 'acc_magma_signet',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'frost_wolf',
    itemId: 'bow_frostbite',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'water_elemental',
    itemId: 'spear_tide_trident',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'spark_slime',
    itemId: 'yoyo_static_spark',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'meteor_head',
    itemId: 'acc_meteor_heart',
    baseChance: 0.03,
    rarity: 'rare',
  }),
  // v4.2.0 Outer Realms Signature Drops (2 epic)
  Object.freeze({
    enemyId: 'void_stalker',
    itemId: 'acc_void_blink_band',
    baseChance: 0.025,
    rarity: 'epic',
  }),
  Object.freeze({
    enemyId: 'sun_sentinel',
    itemId: 'acc_solar_aegis',
    baseChance: 0.025,
    rarity: 'epic',
  }),
  // v4.3.0 Deep Abyss Tier 2 Signature Drops (2 epic)
  Object.freeze({
    enemyId: 'void_reaper',
    itemId: 'acc_abyss_veil',
    baseChance: 0.025,
    rarity: 'epic',
  }),
  Object.freeze({
    enemyId: 'abyssal_colossus',
    itemId: 'acc_obsidian_core',
    baseChance: 0.025,
    rarity: 'epic',
  }),
  // v4.5.0 Biome AI Monster-Specific Signature Drops (8 new -> 28 total)
  Object.freeze({
    enemyId: 'briar_shieldbearer',
    itemId: 'acc_briar_buckler',
    baseChance: 0.03,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'crystal_lancer',
    itemId: 'bow_crystal_rail',
    baseChance: 0.025,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'coral_crab_guard',
    itemId: 'acc_coral_shell',
    baseChance: 0.03,
    rarity: 'uncommon',
  }),
  Object.freeze({
    enemyId: 'frost_sniper',
    itemId: 'staff_frost_beam',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'magma_splitter',
    itemId: 'acc_magma_split_core',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'ash_assassin',
    itemId: 'dagger_ash_blink',
    baseChance: 0.025,
    rarity: 'rare',
  }),
  Object.freeze({
    enemyId: 'void_prism_sniper',
    itemId: 'rifle_astral_prism',
    baseChance: 0.025,
    rarity: 'epic',
  }),
  Object.freeze({
    enemyId: 'phalanx_shield_guard',
    itemId: 'spear_phalanx_bastion',
    baseChance: 0.025,
    rarity: 'epic',
  }),
]);

const SIGNATURE_DROP_BY_ENEMY_ID = new Map<string, SignatureDropEntry>();
const SIGNATURE_DROP_BY_ITEM_ID = new Map<string, SignatureDropEntry>();

for (const entry of SIGNATURE_DROP_TABLE) {
  SIGNATURE_DROP_BY_ENEMY_ID.set(entry.enemyId, entry);
  SIGNATURE_DROP_BY_ITEM_ID.set(entry.itemId, entry);
}

export function getAllSignatureDrops(): readonly SignatureDropEntry[] {
  return SIGNATURE_DROP_TABLE;
}

export function getSignatureDropForEnemy(enemyId: string): SignatureDropEntry | null {
  return SIGNATURE_DROP_BY_ENEMY_ID.get(enemyId) ?? null;
}

export function getSignatureDropForItem(itemId: string): SignatureDropEntry | null {
  return SIGNATURE_DROP_BY_ITEM_ID.get(itemId) ?? null;
}

/**
 * Formats a drop probability (e.g. 0.035 -> "3.5", 0.03 -> "3", 0.025 -> "2.5") for Turkish UI badges.
 */
export function formatSignatureDropPercent(chance: number): string {
  const pct = Number((Math.max(0, Math.min(1, chance)) * 100).toFixed(1));
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
}

/**
 * Scales a signature drop's base chance using difficultyLogic (`scaleDropChance`).
 * Normal = 1.0x, Hard = 1.15x, Expert = 1.35x, Master = 1.5x, Hardcore = 1.35x.
 */
export function getScaledSignatureDropChance(
  baseChance: number,
  difficulty: DifficultyId = 'normal'
): number {
  return scaleDropChance(baseChance, difficulty);
}

/**
 * Deterministic-ready signature rare drop roller for a defeated enemy.
 */
export function rollSignatureDrop(
  enemyId: string,
  difficulty: DifficultyId = 'normal',
  rng: () => number = Math.random
): SignatureDropRollResult {
  const entry = getSignatureDropForEnemy(enemyId);
  if (!entry) {
    return {
      dropped: false,
      entry: null,
      effectiveChance: 0,
    };
  }
  const effectiveChance = getScaledSignatureDropChance(entry.baseChance, difficulty);
  const roll = rng();
  const dropped = Number.isFinite(roll) && roll >= 0 && roll < effectiveChance;
  return {
    dropped,
    entry: dropped ? entry : null,
    effectiveChance,
  };
}
