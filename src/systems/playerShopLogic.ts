import { getEnchantById } from '../data/EnchantRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getNpcById } from '../data/NPCRegistry';
import type {
  EnchantId,
  ItemData,
  NpcId,
  PlayerShopDemandTier,
  PlayerShopListing,
  PlayerShopSaleLog,
  PlayerShopState,
  Rarity,
  SettlementTier,
} from '../data/types';
import { canSellItemToNpc, getItemBaseValueCopper } from './economyLogic';
import { clampUpgradeLevel, normalizeSocketedGems } from './upgradeGemLogic';

export const PLAYER_SHOP_SLOT_COUNT = 6;
export const PLAYER_SHOP_MAX_RECENT_SALES = 12;
export const PLAYER_SHOP_VISIT_INTERVAL_MINUTES = 45;
export const DEFAULT_PLAYER_SHOP_NAME = 'Gezginin Dükkânı';

const RARITY_PRICE_WEIGHT: Readonly<Record<Rarity, number>> = Object.freeze({
  common: 1,
  uncommon: 1.5,
  rare: 2.3,
  epic: 3.6,
  legendary: 5.4,
  mythic: 8.0,
});

const SETTLEMENT_DEMAND_BONUS: Readonly<Record<SettlementTier, number>> = Object.freeze({
  camp: 0,
  outpost: 0.06,
  village: 0.12,
  town: 0.18,
  city: 0.24,
});

const FALLBACK_CUSTOMER_NPCS: readonly NpcId[] = Object.freeze([
  'merchant',
  'guide',
  'blacksmith',
  'alchemist',
  'mage',
  'fisherman',
]);

export function normalizePlayerShopName(raw: unknown): string {
  if (typeof raw !== 'string') {
    return DEFAULT_PLAYER_SHOP_NAME;
  }
  const trimmed = raw.trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : DEFAULT_PLAYER_SHOP_NAME;
}

export function createEmptyPlayerShopState(): PlayerShopState {
  return {
    stallTile: null,
    shopName: DEFAULT_PLAYER_SHOP_NAME,
    isOpen: true,
    vaultCopper: 0,
    listings: [],
    recentSales: [],
    totalRevenueCopper: 0,
    totalItemsSold: 0,
  };
}

export interface PlayerShopEligibilityResult {
  readonly allowed: boolean;
  readonly reason?: string;
}

export function canListItemInPlayerShop(item: ItemData): PlayerShopEligibilityResult {
  const npcSell = canSellItemToNpc(item);
  if (!npcSell.allowed) {
    return {
      allowed: false,
      reason: npcSell.reason ?? 'Bu eşya dükkânda satışa konulamaz.',
    };
  }
  return { allowed: true };
}

export function computeRecommendedPriceCopper(
  item: ItemData,
  rarity: Rarity = item.baseRarity,
  enchantId?: EnchantId,
  upgradeLevel: number = 0
): number {
  const baseCopper = getItemBaseValueCopper(item);
  const baseWeight = RARITY_PRICE_WEIGHT[item.baseRarity] ?? 1;
  const actualWeight = RARITY_PRICE_WEIGHT[rarity] ?? baseWeight;
  const rarityFactor = actualWeight > baseWeight ? actualWeight / baseWeight : 1;
  const safeUpgrade = Math.max(0, Math.min(10, Math.floor(upgradeLevel)));
  const upgradeFactor = 1 + safeUpgrade * 0.12;
  const enchantFactor = enchantId && getEnchantById(enchantId) ? 1.25 : 1;
  // Retail value slightly above raw base so player shop beats NPC buyback (40%-55%)
  const recommended = Math.round(baseCopper * rarityFactor * upgradeFactor * enchantFactor * 1.1);
  return Math.max(5, recommended);
}

export interface CustomerPurchaseEvaluation {
  readonly chance: number;
  readonly demandTier: PlayerShopDemandTier;
  readonly priceRatio: number;
}

export function evaluateCustomerPurchaseChance(
  unitPriceCopper: number,
  recommendedPriceCopper: number,
  settlementTier: SettlementTier,
  isDay: boolean
): CustomerPurchaseEvaluation {
  const safePrice = Math.max(1, Math.floor(unitPriceCopper));
  const safeRec = Math.max(1, Math.floor(recommendedPriceCopper));
  const priceRatio = safePrice / safeRec;

  let baseChance = 0;
  let demandTier: PlayerShopDemandTier = 'overpriced';

  if (priceRatio <= 0.9) {
    baseChance = 0.78;
    demandTier = 'high';
  } else if (priceRatio <= 1.08) {
    baseChance = 0.58;
    demandTier = 'high';
  } else if (priceRatio <= 1.25) {
    baseChance = 0.36;
    demandTier = 'medium';
  } else if (priceRatio <= 1.45) {
    baseChance = 0.15;
    demandTier = 'low';
  } else {
    baseChance = 0;
    demandTier = 'overpriced';
  }

  if (baseChance <= 0) {
    return {
      chance: 0,
      demandTier: 'overpriced',
      priceRatio,
    };
  }

  const tierBonus = SETTLEMENT_DEMAND_BONUS[settlementTier] ?? 0;
  const dayFactor = isDay ? 1 : 0.55;
  const finalChance = Math.max(0, Math.min(0.95, (baseChance + tierBonus) * dayFactor));

  return {
    chance: finalChance,
    demandTier,
    priceRatio,
  };
}

export function getDemandTierMeta(tier: PlayerShopDemandTier): {
  readonly label: string;
  readonly badgeClass: string;
} {
  switch (tier) {
    case 'high':
      return {
        label: 'Yüksek Talep',
        badgeClass: 'border-[#10b981] bg-[#064e3b]/70 text-[#6ee7b7]',
      };
    case 'medium':
      return {
        label: 'Orta Talep',
        badgeClass: 'border-[#f59e0b] bg-[#451a03]/70 text-[#fde68a]',
      };
    case 'low':
      return {
        label: 'Düşük Talep',
        badgeClass: 'border-[#fb923c] bg-[#431407]/70 text-[#fdba74]',
      };
    case 'overpriced':
    default:
      return {
        label: 'Çok Pahalı',
        badgeClass: 'border-[#ef4444] bg-[#450a0a]/80 text-[#fca5a5]',
      };
  }
}

export interface ShopVisitContext {
  readonly settlementTier: SettlementTier;
  readonly isDay: boolean;
  readonly day: number;
  readonly minuteOfDay: number;
  readonly housedNpcIds?: readonly NpcId[];
  readonly forcePurchase?: boolean;
}

export interface ShopVisitOutcome {
  readonly purchased: boolean;
  readonly nextShop: PlayerShopState;
  readonly sale: PlayerShopSaleLog | null;
  readonly reason?: string;
}

export function simulateShopCustomerVisit(
  shop: PlayerShopState,
  context: ShopVisitContext,
  randomFn: () => number = Math.random
): ShopVisitOutcome {
  if (!shop.stallTile) {
    return { purchased: false, nextShop: shop, sale: null, reason: 'no_stall' };
  }
  if (!shop.isOpen) {
    return { purchased: false, nextShop: shop, sale: null, reason: 'closed' };
  }
  if (shop.listings.length === 0) {
    return { purchased: false, nextShop: shop, sale: null, reason: 'empty' };
  }

  const buyerPool: readonly NpcId[] =
    context.housedNpcIds && context.housedNpcIds.length > 0
      ? context.housedNpcIds
      : FALLBACK_CUSTOMER_NPCS;
  const safeRoll = (v: number): number => {
    if (!Number.isFinite(v)) {
      return 0.5;
    }
    return Math.max(0, Math.min(0.999999, v));
  };

  const buyerIndex = Math.floor(safeRoll(randomFn()) * buyerPool.length);
  const buyerNpcId = buyerPool[buyerIndex] ?? 'merchant';
  const buyerDef = getNpcById(buyerNpcId);
  const buyerName = buyerDef?.name ?? 'Gezgin Müşteri';

  const evaluated: Array<{
    readonly listing: PlayerShopListing;
    readonly item: ItemData;
    readonly chance: number;
    readonly preferred: boolean;
  }> = [];

  for (const listing of shop.listings) {
    if (listing.count <= 0) {
      continue;
    }
    const item = getItemById(listing.itemId);
    if (!item) {
      continue;
    }
    const recPrice = computeRecommendedPriceCopper(
      item,
      listing.rarity,
      listing.enchantId,
      listing.upgradeLevel
    );
    const evalRes = evaluateCustomerPurchaseChance(
      listing.unitPriceCopper,
      recPrice,
      context.settlementTier,
      context.isDay
    );
    if (evalRes.chance <= 0) {
      continue;
    }
    const preferred = buyerDef ? buyerDef.preferredCategories.includes(item.category) : false;
    const boostedChance = Math.min(0.95, evalRes.chance + (preferred ? 0.08 : 0));
    evaluated.push({
      listing,
      item,
      chance: boostedChance,
      preferred,
    });
  }

  if (evaluated.length === 0) {
    return { purchased: false, nextShop: shop, sale: null, reason: 'overpriced_all' };
  }

  // Pick candidate weighted by chance so better-priced and preferred items sell first
  const totalWeight = evaluated.reduce((acc, e) => acc + e.chance, 0);
  let pickRoll = safeRoll(randomFn()) * totalWeight;
  let chosen = evaluated[0];
  for (const cand of evaluated) {
    pickRoll -= cand.chance;
    if (pickRoll <= 0) {
      chosen = cand;
      break;
    }
  }

  const buyRoll = safeRoll(randomFn());
  if (!context.forcePurchase && buyRoll >= chosen.chance) {
    return { purchased: false, nextShop: shop, sale: null, reason: 'passed' };
  }

  const maxBuyQty =
    chosen.item.stackLimit > 1
      ? Math.min(chosen.listing.count, Math.max(1, 1 + Math.floor(safeRoll(randomFn()) * 3)))
      : 1;
  const boughtCount = Math.max(1, Math.min(chosen.listing.count, maxBuyQty));
  const totalCopper = Math.max(1, chosen.listing.unitPriceCopper * boughtCount);

  const nextListings: PlayerShopListing[] = [];
  for (const entry of shop.listings) {
    if (entry.slotIndex !== chosen.listing.slotIndex) {
      nextListings.push(entry);
    } else if (entry.count > boughtCount) {
      nextListings.push({
        ...entry,
        count: entry.count - boughtCount,
      });
    }
  }

  const saleLog: PlayerShopSaleLog = {
    id: `sale_${context.day}_${context.minuteOfDay}_${chosen.listing.slotIndex}_${shop.totalItemsSold + boughtCount}`,
    buyerNpcId,
    buyerName,
    itemId: chosen.item.id,
    itemName: chosen.item.name,
    count: boughtCount,
    totalCopper,
    day: Math.max(1, Math.floor(context.day)),
    minuteOfDay: Math.max(0, Math.min(1439, Math.floor(context.minuteOfDay))),
  };

  const nextRecentSales = [saleLog, ...shop.recentSales].slice(0, PLAYER_SHOP_MAX_RECENT_SALES);

  const nextShop: PlayerShopState = {
    ...shop,
    vaultCopper: shop.vaultCopper + totalCopper,
    listings: nextListings,
    recentSales: nextRecentSales,
    totalRevenueCopper: shop.totalRevenueCopper + totalCopper,
    totalItemsSold: shop.totalItemsSold + boughtCount,
  };

  return {
    purchased: true,
    nextShop,
    sale: saleLog,
  };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const VALID_RARITIES: ReadonlySet<string> = new Set([
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
]);

export function normalizePlayerShopSaveData(raw: unknown): PlayerShopState | null {
  if (!isPlainRecord(raw)) {
    return null;
  }

  let stallTile: { readonly x: number; readonly y: number } | null = null;
  if (
    isPlainRecord(raw.stallTile) &&
    typeof raw.stallTile.x === 'number' &&
    Number.isFinite(raw.stallTile.x) &&
    typeof raw.stallTile.y === 'number' &&
    Number.isFinite(raw.stallTile.y)
  ) {
    stallTile = {
      x: Math.floor(raw.stallTile.x),
      y: Math.floor(raw.stallTile.y),
    };
  }

  const usedSlots = new Set<number>();
  const listings: PlayerShopListing[] = [];
  if (Array.isArray(raw.listings)) {
    for (const entry of raw.listings) {
      if (!isPlainRecord(entry)) {
        continue;
      }
      const slotIndex =
        typeof entry.slotIndex === 'number' && Number.isInteger(entry.slotIndex)
          ? entry.slotIndex
          : -1;
      if (slotIndex < 0 || slotIndex >= PLAYER_SHOP_SLOT_COUNT || usedSlots.has(slotIndex)) {
        continue;
      }
      if (typeof entry.itemId !== 'string' || !getItemById(entry.itemId)) {
        continue;
      }
      const count =
        typeof entry.count === 'number' && Number.isFinite(entry.count)
          ? Math.floor(entry.count)
          : 0;
      if (count <= 0) {
        continue;
      }
      const unitPriceCopper =
        typeof entry.unitPriceCopper === 'number' && Number.isFinite(entry.unitPriceCopper)
          ? Math.max(1, Math.min(999999, Math.floor(entry.unitPriceCopper)))
          : 5;
      const rarity: Rarity =
        typeof entry.rarity === 'string' && VALID_RARITIES.has(entry.rarity)
          ? (entry.rarity as Rarity)
          : 'common';
      const upgradeLevel = clampUpgradeLevel(
        typeof entry.upgradeLevel === 'number' ? entry.upgradeLevel : 0
      );
      const enchantDef =
        typeof entry.enchantId === 'string' ? getEnchantById(entry.enchantId) : undefined;
      const socketedGems = normalizeSocketedGems(entry.socketedGems);

      usedSlots.add(slotIndex);
      listings.push({
        slotIndex,
        itemId: entry.itemId,
        count,
        rarity,
        upgradeLevel,
        ...(enchantDef ? { enchantId: enchantDef.id } : {}),
        ...(socketedGems && socketedGems.length > 0 ? { socketedGems } : {}),
        unitPriceCopper,
      });
    }
  }
  listings.sort((a, b) => a.slotIndex - b.slotIndex);

  const recentSales: PlayerShopSaleLog[] = [];
  if (Array.isArray(raw.recentSales)) {
    for (const entry of raw.recentSales) {
      if (recentSales.length >= PLAYER_SHOP_MAX_RECENT_SALES) {
        break;
      }
      if (!isPlainRecord(entry)) {
        continue;
      }
      if (
        typeof entry.id !== 'string' ||
        typeof entry.buyerNpcId !== 'string' ||
        typeof entry.buyerName !== 'string' ||
        typeof entry.itemId !== 'string' ||
        typeof entry.itemName !== 'string' ||
        typeof entry.count !== 'number' ||
        typeof entry.totalCopper !== 'number'
      ) {
        continue;
      }
      recentSales.push({
        id: entry.id,
        buyerNpcId: entry.buyerNpcId as NpcId,
        buyerName: entry.buyerName,
        itemId: entry.itemId,
        itemName: entry.itemName,
        count: Math.max(1, Math.floor(entry.count)),
        totalCopper: Math.max(1, Math.floor(entry.totalCopper)),
        day: typeof entry.day === 'number' && Number.isFinite(entry.day) ? Math.max(1, Math.floor(entry.day)) : 1,
        minuteOfDay:
          typeof entry.minuteOfDay === 'number' && Number.isFinite(entry.minuteOfDay)
            ? Math.max(0, Math.min(1439, Math.floor(entry.minuteOfDay)))
            : 600,
      });
    }
  }

  return {
    stallTile,
    shopName: normalizePlayerShopName(raw.shopName),
    isOpen: typeof raw.isOpen === 'boolean' ? raw.isOpen : true,
    vaultCopper:
      typeof raw.vaultCopper === 'number' && Number.isFinite(raw.vaultCopper)
        ? Math.max(0, Math.floor(raw.vaultCopper))
        : 0,
    listings,
    recentSales,
    totalRevenueCopper:
      typeof raw.totalRevenueCopper === 'number' && Number.isFinite(raw.totalRevenueCopper)
        ? Math.max(0, Math.floor(raw.totalRevenueCopper))
        : 0,
    totalItemsSold:
      typeof raw.totalItemsSold === 'number' && Number.isFinite(raw.totalItemsSold)
        ? Math.max(0, Math.floor(raw.totalItemsSold))
        : 0,
  };
}
