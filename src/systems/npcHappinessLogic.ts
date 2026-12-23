/**
 * v3.6.0 Pure Biome & Neighbor NPC Happiness Engine.
 *
 * Strictly Phaser-free and DOM-free. Evaluates real happiness scores for all 8 NPCs
 * based on biome preference, nearby neighbor count (<= 28 tiles), and valid housing,
 * deriving exact shop buy/sell multipliers, Blacksmith Reforge discounts, and
 * "Çok Mutlu" special bonus shop unlocks.
 */

import type {
  BiomeId,
  NpcHappinessEvaluation,
  NpcHappinessTier,
  NpcId,
} from '../data/types';

export const NPC_NEIGHBOR_RADIUS_TILES = 28;

export interface NpcHappinessProfile {
  readonly id: NpcId;
  readonly favoriteBiomes: readonly BiomeId[];
  readonly dislikedBiomes: readonly BiomeId[];
  readonly isWanderer?: boolean;
}

const BIOME_TURKISH_NAMES: Readonly<Record<BiomeId, string>> = Object.freeze({
  starter_forest: 'Başlangıç Ormanı',
  fire_volcanic: 'Volkanik Bölge',
  water_coast: 'Kıyı & Okyanus',
  earth_highlands: 'Toprak Yaylaları',
  air_sky: 'Gökyüzü Adaları',
  frost_glacier: 'Buzul Vadisi',
  storm_peaks: 'Fırtına Zirveleri',
  void_rift: 'Astral Hiçlik Yarığı',
  crimson_ruins: 'Kızıl Güneş Harabeleri',
});

export function getBiomeTurkishName(biomeId: BiomeId): string {
  return BIOME_TURKISH_NAMES[biomeId] ?? biomeId;
}

export const NPC_HAPPINESS_PROFILES: Readonly<Record<NpcId, NpcHappinessProfile>> = Object.freeze({
  guide: Object.freeze({
    id: 'guide',
    favoriteBiomes: Object.freeze(['starter_forest'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'storm_peaks'] as const),
  }),
  merchant: Object.freeze({
    id: 'merchant',
    favoriteBiomes: Object.freeze(['starter_forest', 'water_coast'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'storm_peaks'] as const),
  }),
  blacksmith: Object.freeze({
    id: 'blacksmith',
    favoriteBiomes: Object.freeze(['earth_highlands', 'fire_volcanic'] as const),
    dislikedBiomes: Object.freeze(['water_coast', 'frost_glacier'] as const),
  }),
  alchemist: Object.freeze({
    id: 'alchemist',
    favoriteBiomes: Object.freeze(['frost_glacier', 'starter_forest'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic'] as const),
  }),
  mage: Object.freeze({
    id: 'mage',
    favoriteBiomes: Object.freeze(['storm_peaks', 'air_sky'] as const),
    dislikedBiomes: Object.freeze(['earth_highlands'] as const),
  }),
  guard: Object.freeze({
    id: 'guard',
    favoriteBiomes: Object.freeze(['earth_highlands', 'storm_peaks'] as const),
    dislikedBiomes: Object.freeze(['water_coast'] as const),
  }),
  fisherman: Object.freeze({
    id: 'fisherman',
    favoriteBiomes: Object.freeze(['water_coast', 'frost_glacier'] as const),
    dislikedBiomes: Object.freeze(['fire_volcanic', 'earth_highlands'] as const),
  }),
  traveling_merchant: Object.freeze({
    id: 'traveling_merchant',
    favoriteBiomes: Object.freeze(['starter_forest', 'water_coast', 'air_sky'] as const),
    dislikedBiomes: Object.freeze([] as const),
    isWanderer: true,
  }),
});

export interface HappinessTierSpec {
  readonly tier: NpcHappinessTier;
  readonly label: string;
  readonly emoji: string;
  readonly priceMultiplier: number;
  readonly sellMultiplier: number;
  readonly unlocksBonusOffer: boolean;
}

export function resolveHappinessTier(score: number): HappinessTierSpec {
  if (score >= 120) {
    return {
      tier: 'very_happy',
      label: 'Çok Mutlu',
      emoji: '😊',
      priceMultiplier: 0.8,
      sellMultiplier: 1.15,
      unlocksBonusOffer: true,
    };
  }
  if (score >= 105) {
    return {
      tier: 'happy',
      label: 'Mutlu',
      emoji: '🙂',
      priceMultiplier: 0.9,
      sellMultiplier: 1.08,
      unlocksBonusOffer: false,
    };
  }
  if (score >= 90) {
    return {
      tier: 'neutral',
      label: 'Nötr',
      emoji: '😐',
      priceMultiplier: 1.0,
      sellMultiplier: 1.0,
      unlocksBonusOffer: false,
    };
  }
  return {
    tier: 'unhappy',
    label: 'Mutsuz',
    emoji: '😟',
    priceMultiplier: 1.15,
    sellMultiplier: 0.92,
    unlocksBonusOffer: false,
  };
}

/**
 * Evaluates real NPC happiness from current biome, nearby neighbor count (<= 28 tiles),
 * and valid housed room status.
 */
export function evaluateNpcHappiness(
  npcId: NpcId,
  currentBiomeId: BiomeId,
  nearbyNpcCount: number,
  isHoused: boolean
): NpcHappinessEvaluation {
  const profile = NPC_HAPPINESS_PROFILES[npcId];
  const safeNeighbors = Math.max(0, Math.floor(Number.isFinite(nearbyNpcCount) ? nearbyNpcCount : 0));

  let score = 100;
  const reasons: string[] = [];
  const biomeName = getBiomeTurkishName(currentBiomeId);

  if (profile.isWanderer) {
    // Vael loves traveling across biomes and never suffers biome hatred
    if (profile.favoriteBiomes.includes(currentBiomeId)) {
      score += 12;
      reasons.push(`${biomeName} rotasından çok memnun (+12)`);
    } else {
      score += 6;
      reasons.push(`${biomeName} keşfi keyifli (+6)`);
    }
  } else if (profile.favoriteBiomes.includes(currentBiomeId)) {
    score += 18;
    reasons.push(`${biomeName} biyomunu çok seviyor (+18)`);
  } else if (profile.dislikedBiomes.includes(currentBiomeId)) {
    score -= 12;
    reasons.push(`${biomeName} ikliminden hoşlanmıyor (-12)`);
  }

  if (safeNeighbors >= 1 && safeNeighbors <= 2) {
    score += 10;
    reasons.push(`ideal komşu dengesi (${safeNeighbors} komşu, +10)`);
  } else if (safeNeighbors >= 4) {
    const extraOvercrowding = (safeNeighbors - 4) * 4;
    const penalty = Math.min(24, 12 + extraOvercrowding);
    score -= penalty;
    reasons.push(`yerleşim çok kalabalık (${safeNeighbors} komşu, -${penalty})`);
  } else if (safeNeighbors === 0) {
    reasons.push('yakında komşu yok');
  }

  if (isHoused) {
    score += 5;
    reasons.push('aydınlık güvenli odası var (+5)');
  } else if (!profile.isWanderer) {
    reasons.push('henüz kendi odası yok');
  }

  const clampedScore = Math.max(50, Math.min(140, Math.round(score)));
  const tierSpec = resolveHappinessTier(clampedScore);

  const summary =
    reasons.length > 0
      ? `${reasons[0].charAt(0).toUpperCase()}${reasons[0].slice(1)}${reasons.length > 1 ? `, ${reasons.slice(1).join(', ')}.` : '.'}`
      : 'Yerleşim koşulları dengeli görünüyor.';

  return Object.freeze({
    score: clampedScore,
    tier: tierSpec.tier,
    tierLabel: tierSpec.label,
    emoji: tierSpec.emoji,
    priceMultiplier: tierSpec.priceMultiplier,
    sellMultiplier: tierSpec.sellMultiplier,
    unlocksBonusOffer: tierSpec.unlocksBonusOffer,
    currentBiomeId,
    nearbyNpcCount: safeNeighbors,
    isHoused,
    reasonSummary: summary,
  });
}

/**
 * Applies NPC happiness multiplier to a base copper buy or reforge price.
 */
export function applyHappinessBuyMultiplier(
  baseCopperPrice: number,
  priceMultiplier: number
): number {
  const safeBase = Math.max(1, Math.round(baseCopperPrice));
  const safeMult = Number.isFinite(priceMultiplier) ? Math.max(0.5, Math.min(1.5, priceMultiplier)) : 1.0;
  return Math.max(1, Math.round(safeBase * safeMult));
}

/**
 * Applies NPC happiness sell bonus while strictly enforcing sellPrice < buyPrice
 * so players can never exploit infinite copper loops even at Çok Mutlu (0.80x buy / 1.15x sell).
 */
export function applyHappinessSellMultiplier(
  baseSellCopper: number,
  sellMultiplier: number,
  effectiveBuyCopper: number
): number {
  const safeBase = Math.max(1, Math.round(baseSellCopper));
  const safeMult = Number.isFinite(sellMultiplier) ? Math.max(0.5, Math.min(1.3, sellMultiplier)) : 1.0;
  const scaled = Math.max(1, Math.round(safeBase * safeMult));
  const maxSafeSell = Math.max(1, Math.floor(effectiveBuyCopper) - 1);
  return Math.min(scaled, maxSafeSell);
}

/**
 * Counts how many other NPCs reside within NPC_NEIGHBOR_RADIUS_TILES (28 tiles) Euclidean distance.
 */
export function countNearbyNpcNeighbors(
  targetId: NpcId,
  targetX: number,
  targetY: number,
  others: ReadonlyArray<{ readonly id: NpcId; readonly tileX: number | null; readonly tileY: number | null }>,
  radiusTiles: number = NPC_NEIGHBOR_RADIUS_TILES
): number {
  const rSq = radiusTiles * radiusTiles;
  let count = 0;
  for (let i = 0; i < others.length; i += 1) {
    const other = others[i];
    if (other.id === targetId || other.tileX === null || other.tileY === null) {
      continue;
    }
    const dx = other.tileX - targetX;
    const dy = other.tileY - targetY;
    if (dx * dx + dy * dy <= rSq) {
      count += 1;
    }
  }
  return count;
}

export function getHappinessTierLabel(tier: NpcHappinessTier): string {
  switch (tier) {
    case 'very_happy':
      return 'Çok Mutlu';
    case 'happy':
      return 'Mutlu';
    case 'neutral':
      return 'Nötr';
    case 'unhappy':
      return 'Mutsuz';
  }
}

export function getHappinessTierColorHex(tier: NpcHappinessTier): string {
  switch (tier) {
    case 'very_happy':
      return '#34d399';
    case 'happy':
      return '#6ee7b7';
    case 'neutral':
      return '#f2b749';
    case 'unhappy':
      return '#f87171';
  }
}

export function formatHappinessPriceBadge(happiness: NpcHappinessEvaluation): string {
  const deltaPct = Math.round((happiness.priceMultiplier - 1) * 100);
  if (deltaPct < 0) {
    return `${happiness.emoji} ${happiness.tierLabel} · -%${Math.abs(deltaPct)}`;
  }
  if (deltaPct > 0) {
    return `${happiness.emoji} ${happiness.tierLabel} · +%${deltaPct}`;
  }
  return `${happiness.emoji} ${happiness.tierLabel}`;
}
