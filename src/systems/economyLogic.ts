import { getBossById } from '../data/BossRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getNpcById } from '../data/NPCRegistry';
import type {
  EnchantId,
  InventorySlot,
  ItemCategory,
  ItemData,
  NpcHappinessEvaluation,
  NpcId,
  Rarity,
  ShopStockEntry,
  WalletData,
} from '../data/types';
import type { InventorySystem } from './InventorySystem';
import { addWalletCopper, normalizeWallet } from './LootSystem';
import {
  applyHappinessBuyMultiplier,
  applyHappinessSellMultiplier,
} from './npcHappinessLogic';

export const NON_SELLABLE_ITEM_IDS: ReadonlySet<string> = new Set([
  'fire_core',
  'water_core',
  'earth_core',
  'air_core',
  'frost_core',
  'storm_core',
  'balance_core',
  'ancient_balance_seal',
]);

const CATEGORY_BASE_COPPER: Readonly<Record<ItemCategory, number>> = Object.freeze({
  block: 4,
  material: 10,
  processed: 26,
  consumable: 24,
  station: 60,
  weapon: 110,
  armor: 120,
  accessory: 180,
  quest: 100,
  other: 12,
});

const RARITY_VALUE_MULTIPLIER: Readonly<Record<Rarity, number>> = Object.freeze({
  common: 1,
  uncommon: 1.8,
  rare: 3.2,
  epic: 5.5,
  legendary: 9,
  mythic: 15,
});

export const SHOP_MIN_SELL_MARKUP = 1.25;
export const SHOP_SPECIALIST_BUYBACK_RATE = 0.55;
export const SHOP_DEFAULT_BUYBACK_RATE = 0.4;

export function getItemBaseValueCopper(item: ItemData): number {
  if (
    typeof item.baseValueCopper === 'number' &&
    Number.isFinite(item.baseValueCopper) &&
    item.baseValueCopper > 0
  ) {
    return Math.max(4, Math.floor(item.baseValueCopper));
  }

  const catBase = CATEGORY_BASE_COPPER[item.category] ?? 10;
  const rarityMult = RARITY_VALUE_MULTIPLIER[item.baseRarity] ?? 1;
  const statBonus =
    (item.baseDamage ?? 0) * 3 +
    (item.stats?.defense ?? 0) * 8 +
    (item.stats?.elementalDamage ?? 0) * 10 +
    (item.stats?.maxHealth ?? 0) * 2 +
    (item.miningPower ?? 0) * 18;

  return Math.max(4, Math.round(catBase * rarityMult + statBonus));
}

/**
 * Deterministic NPC shop sell price (player buys from NPC).
 * Guaranteed >= 1.25x base value and >= 5 copper.
 */
export function getNpcSellPrice(
  item: ItemData,
  _npcId: NpcId,
  priceOverrideCopper?: number,
  happinessPriceMultiplier: number = 1.0
): number {
  const base = getItemBaseValueCopper(item);
  const minSell = Math.max(5, Math.ceil(base * SHOP_MIN_SELL_MARKUP));
  const rawPrice =
    typeof priceOverrideCopper === 'number' &&
    Number.isFinite(priceOverrideCopper) &&
    priceOverrideCopper >= minSell
      ? Math.floor(priceOverrideCopper)
      : minSell;
  if (Math.abs(happinessPriceMultiplier - 1) < 0.0001) {
    return rawPrice;
  }
  return Math.max(4, applyHappinessBuyMultiplier(rawPrice, happinessPriceMultiplier));
}

/**
 * Deterministic NPC buyback price (player sells to NPC).
 * Specialist categories receive 55% of base value; other categories receive 40%.
 * Strictly guaranteed < getNpcSellPrice(item, npcId) to prevent infinite-money buy/sell loops.
 */
export function getNpcBuybackPrice(
  item: ItemData,
  npcId: NpcId,
  happinessSellMultiplier: number = 1.0,
  happinessPriceMultiplier: number = 1.0
): number {
  const base = getItemBaseValueCopper(item);
  const sellPrice = getNpcSellPrice(item, npcId, undefined, happinessPriceMultiplier);
  const npcDef = getNpcById(npcId);
  const isFishSpecialist = npcId === 'fisherman' && item.subCategory === 'fish';
  const isSpecialist =
    isFishSpecialist || (npcDef ? npcDef.preferredCategories.includes(item.category) : false);
  const rate = isSpecialist ? SHOP_SPECIALIST_BUYBACK_RATE : SHOP_DEFAULT_BUYBACK_RATE;
  const raw = Math.max(1, Math.floor(base * rate));
  if (Math.abs(happinessSellMultiplier - 1) < 0.0001) {
    return Math.max(1, Math.min(sellPrice - 1, raw));
  }
  return applyHappinessSellMultiplier(raw, happinessSellMultiplier, sellPrice);
}

export interface SellEligibilityResult {
  readonly allowed: boolean;
  readonly reason?: string;
}

/**
 * Prevents selling quest items and mandatory progression cores/seals.
 */
export function canSellItemToNpc(item: ItemData): SellEligibilityResult {
  if (item.category === 'quest' || Boolean(item.summonBossId)) {
    return {
      allowed: false,
      reason: 'Görev ve boss çağırma eşyaları NPC’ye satılamaz.',
    };
  }
  if (NON_SELLABLE_ITEM_IDS.has(item.id)) {
    return {
      allowed: false,
      reason: 'Zorunlu element çekirdekleri ve kadim mühürler satılamaz.',
    };
  }
  return { allowed: true };
}

export function buildNpcShopStock(
  npcId: NpcId,
  defeatedBossIds: readonly string[],
  savedRemainingByItemId?: Readonly<Record<string, number>>,
  offersOverride?: readonly {
    readonly itemId: string;
    readonly maxStock: number;
    readonly unlockBossId?: string;
    readonly priceOverrideCopper?: number;
    readonly requiresVeryHappy?: boolean;
  }[],
  happiness?: NpcHappinessEvaluation
): ShopStockEntry[] {
  const npcDef = getNpcById(npcId);
  if (!npcDef || !npcDef.hasShop) {
    return [];
  }

  const defeated = new Set(defeatedBossIds);
  const entries: ShopStockEntry[] = [];
  const offers = offersOverride && offersOverride.length > 0 ? offersOverride : npcDef.shopOffers;
  const priceMult = happiness?.priceMultiplier ?? 1.0;

  for (const offer of offers) {
    const itemDef = getItemById(offer.itemId);
    if (!itemDef) {
      continue;
    }

    const bossUnlocked = !offer.unlockBossId || defeated.has(offer.unlockBossId);
    const happyUnlocked = !offer.requiresVeryHappy || Boolean(happiness?.unlocksBonusOffer);
    const unlocked = bossUnlocked && happyUnlocked;
    const bossDef = offer.unlockBossId ? getBossById(offer.unlockBossId) : undefined;
    let unlockHint: string | undefined;
    if (!bossUnlocked && offer.unlockBossId) {
      unlockHint = `${bossDef?.name ?? offer.unlockBossId} yenildiğinde açılır.`;
    } else if (!happyUnlocked && offer.requiresVeryHappy) {
      unlockHint = 'Bu özel stok NPC "Çok Mutlu" (≥120) olunca açılır.';
    }

    const savedVal = savedRemainingByItemId?.[offer.itemId];
    const remainingStock =
      typeof savedVal === 'number' && Number.isFinite(savedVal)
        ? Math.max(0, Math.min(offer.maxStock, Math.floor(savedVal)))
        : offer.maxStock;

    const basePriceCopper = getNpcSellPrice(itemDef, npcId, offer.priceOverrideCopper, 1.0);
    const priceCopper = getNpcSellPrice(itemDef, npcId, offer.priceOverrideCopper, priceMult);

    entries.push({
      itemId: offer.itemId,
      remainingStock,
      maxStock: offer.maxStock,
      priceCopper,
      basePriceCopper,
      unlocked,
      unlockHint,
      isHappinessBonus: Boolean(offer.requiresVeryHappy),
    });
  }

  return entries;
}

/**
 * Dry-run capacity check so buy transactions are strictly atomic (never take copper if inventory cannot hold full count).
 */
export function canFitItemInInventory(
  inventory: InventorySystem,
  itemId: string,
  quantity: number,
  rarity?: Rarity,
  upgradeLevel: number = 0,
  enchantId?: EnchantId
): boolean {
  const safeQty = Math.floor(quantity);
  if (safeQty <= 0) {
    return false;
  }
  const def = getItemById(itemId);
  if (!def) {
    return false;
  }

  const resolvedRarity = rarity ?? def.baseRarity;
  const stackLimit = Math.max(1, def.stackLimit);
  const snapshot = inventory.getFullSnapshot();
  let capacity = 0;

  const scanSlots = (slots: ReadonlyArray<InventorySlot | null>): void => {
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot) {
        capacity += stackLimit;
      } else if (
        slot.itemId === itemId &&
        slot.rarity === resolvedRarity &&
        slot.upgradeLevel === upgradeLevel &&
        slot.enchantId === enchantId &&
        slot.count < stackLimit
      ) {
        capacity += stackLimit - slot.count;
      }
    }
  };

  scanSlots(snapshot.hotbar);
  scanSlots(snapshot.main);
  return capacity >= safeQty;
}

export interface BuyFromNpcInput {
  readonly npcId: NpcId;
  readonly itemId: string;
  readonly quantity: number;
  readonly stock: readonly ShopStockEntry[];
  readonly wallet: WalletData;
  readonly inventory: InventorySystem;
}

export interface BuyFromNpcResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextWallet: WalletData;
  readonly nextStock: readonly ShopStockEntry[];
  readonly totalCostCopper: number;
  readonly boughtCount: number;
}

export function executeBuyFromNpc(input: BuyFromNpcInput): BuyFromNpcResult {
  const wallet = normalizeWallet(input.wallet);
  const qty = Math.floor(input.quantity);
  if (qty <= 0) {
    return {
      ok: false,
      reason: 'Geçersiz miktar.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  const entryIndex = input.stock.findIndex((s) => s.itemId === input.itemId);
  if (entryIndex < 0) {
    return {
      ok: false,
      reason: 'Bu eşya bu NPC’nin dükkânında bulunmuyor.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  const entry = input.stock[entryIndex];
  if (!entry.unlocked) {
    return {
      ok: false,
      reason: entry.unlockHint ?? 'Bu eşya henüz kilitli.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  if (entry.remainingStock < qty) {
    return {
      ok: false,
      reason: 'Dükkân stoğu yetersiz. Yeni günde stok yenilenir.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  const totalCostCopper = entry.priceCopper * qty;
  if (wallet.copper < totalCostCopper) {
    return {
      ok: false,
      reason: 'Yetersiz bakır para.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  if (!canFitItemInInventory(input.inventory, input.itemId, qty)) {
    return {
      ok: false,
      reason: 'Envanterde yeterli yer yok.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  const addResult = input.inventory.addItem(input.itemId, qty);
  if (addResult.added !== qty) {
    return {
      ok: false,
      reason: 'Envanter güncellemesi başarısız oldu.',
      nextWallet: wallet,
      nextStock: input.stock,
      totalCostCopper: 0,
      boughtCount: 0,
    };
  }

  const nextStock = input.stock.map((s, idx) =>
    idx === entryIndex ? { ...s, remainingStock: s.remainingStock - qty } : s
  );

  return {
    ok: true,
    nextWallet: {
      copper: wallet.copper - totalCostCopper,
      ancientTokens: wallet.ancientTokens,
    },
    nextStock,
    totalCostCopper,
    boughtCount: qty,
  };
}

export interface SellToNpcInput {
  readonly npcId: NpcId;
  readonly container: 'hotbar' | 'main';
  readonly slotIndex: number;
  readonly quantity: number;
  readonly wallet: WalletData;
  readonly inventory: InventorySystem;
  readonly happiness?: NpcHappinessEvaluation;
}

export interface SellToNpcResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextWallet: WalletData;
  readonly earnedCopper: number;
  readonly soldCount: number;
  readonly itemId: string | null;
}

export function executeSellToNpc(input: SellToNpcInput): SellToNpcResult {
  const wallet = normalizeWallet(input.wallet);
  const npcDef = getNpcById(input.npcId);
  if (!npcDef || !npcDef.hasShop) {
    return {
      ok: false,
      reason: 'Bu NPC eşya satın almıyor.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: null,
    };
  }

  const slot =
    input.container === 'hotbar'
      ? input.inventory.getSlot(input.slotIndex)
      : input.inventory.getMainSlot(input.slotIndex);

  if (!slot || slot.count <= 0) {
    return {
      ok: false,
      reason: 'Seçilen envanter yuvası boş.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: null,
    };
  }

  const itemDef = getItemById(slot.itemId);
  if (!itemDef) {
    return {
      ok: false,
      reason: 'Bilinmeyen eşya satılamaz.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: null,
    };
  }

  const eligibility = canSellItemToNpc(itemDef);
  if (!eligibility.allowed) {
    return {
      ok: false,
      reason: eligibility.reason ?? 'Bu eşya satılamaz.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: slot.itemId,
    };
  }

  const requested = Math.floor(input.quantity);
  if (requested <= 0) {
    return {
      ok: false,
      reason: 'Geçersiz satış miktarı.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: slot.itemId,
    };
  }

  const soldCount = Math.min(slot.count, requested);
  const unitPrice = getNpcBuybackPrice(
    itemDef,
    input.npcId,
    input.happiness?.sellMultiplier ?? 1.0,
    input.happiness?.priceMultiplier ?? 1.0
  );
  const earnedCopper = unitPrice * soldCount;
  const remaining = slot.count - soldCount;
  const nextSlot: InventorySlot | null = remaining > 0 ? { ...slot, count: remaining } : null;

  const written =
    input.container === 'hotbar'
      ? input.inventory.setHotbarSlot(input.slotIndex, nextSlot)
      : input.inventory.setMainSlot(input.slotIndex, nextSlot);

  if (!written) {
    return {
      ok: false,
      reason: 'Envanter yuvası güncellenemedi.',
      nextWallet: wallet,
      earnedCopper: 0,
      soldCount: 0,
      itemId: slot.itemId,
    };
  }

  return {
    ok: true,
    nextWallet: addWalletCopper(wallet, earnedCopper),
    earnedCopper,
    soldCount,
    itemId: slot.itemId,
  };
}
