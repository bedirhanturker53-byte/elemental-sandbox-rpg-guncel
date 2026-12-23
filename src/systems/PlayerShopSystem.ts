import { getItemById } from '../data/ItemRegistry';
import type {
  InventorySlot,
  PlayerShopListing,
  PlayerShopSaleLog,
  PlayerShopSnapshot,
  PlayerShopState,
  SettlementTier,
} from '../data/types';
import { canFitItemInInventory } from './economyLogic';
import type { InventorySystem } from './InventorySystem';
import {
  canListItemInPlayerShop,
  computeRecommendedPriceCopper,
  createEmptyPlayerShopState,
  normalizePlayerShopName,
  normalizePlayerShopSaveData,
  PLAYER_SHOP_SLOT_COUNT,
  PLAYER_SHOP_VISIT_INTERVAL_MINUTES,
  simulateShopCustomerVisit,
  type ShopVisitContext,
} from './playerShopLogic';
import { areGemArraysEqual, normalizeSocketedGems } from './upgradeGemLogic';

export interface PlayerShopActionResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface CollectVaultResult {
  readonly collectedCopper: number;
}

export class PlayerShopSystem {
  private state: PlayerShopState = createEmptyPlayerShopState();
  private minutesSinceLastVisit = 0;

  public reset(): void {
    this.state = createEmptyPlayerShopState();
    this.minutesSinceLastVisit = 0;
  }

  public getState(): PlayerShopState {
    return this.state;
  }

  public getSnapshot(settlementTierLabel: string, isDay: boolean): PlayerShopSnapshot {
    return {
      ...this.state,
      stallTile: this.state.stallTile ? { ...this.state.stallTile } : null,
      listings: this.state.listings.map((l) => ({ ...l })),
      recentSales: this.state.recentSales.map((s) => ({ ...s })),
      maxListings: PLAYER_SHOP_SLOT_COUNT,
      settlementTierLabel,
      isDay,
    };
  }

  public serializeState(): PlayerShopState | null {
    if (
      !this.state.stallTile &&
      this.state.listings.length === 0 &&
      this.state.vaultCopper === 0 &&
      this.state.recentSales.length === 0
    ) {
      return null;
    }
    return {
      ...this.state,
      stallTile: this.state.stallTile ? { ...this.state.stallTile } : null,
      listings: this.state.listings.map((l) => ({ ...l })),
      recentSales: this.state.recentSales.map((s) => ({ ...s })),
    };
  }

  public restoreState(raw: PlayerShopState | null | undefined): void {
    const normalized = normalizePlayerShopSaveData(raw);
    this.state = normalized ?? createEmptyPlayerShopState();
    this.minutesSinceLastVisit = 0;
  }

  public registerStall(x: number, y: number): void {
    this.state = {
      ...this.state,
      stallTile: { x: Math.floor(x), y: Math.floor(y) },
    };
  }

  public isStallAt(x: number, y: number): boolean {
    return (
      this.state.stallTile !== null &&
      this.state.stallTile.x === Math.floor(x) &&
      this.state.stallTile.y === Math.floor(y)
    );
  }

  public hasNonEmptyContents(): boolean {
    return this.state.listings.length > 0 || this.state.vaultCopper > 0;
  }

  public canBreakStallAt(x: number, y: number): boolean {
    if (!this.isStallAt(x, y)) {
      return true;
    }
    return !this.hasNonEmptyContents();
  }

  public removeStallAt(x: number, y: number): void {
    if (this.isStallAt(x, y)) {
      this.state = {
        ...this.state,
        stallTile: null,
      };
    }
  }

  public setShopName(rawName: string): void {
    this.state = {
      ...this.state,
      shopName: normalizePlayerShopName(rawName),
    };
  }

  public setOpen(isOpen: boolean): void {
    this.state = {
      ...this.state,
      isOpen: Boolean(isOpen),
    };
  }

  public listItemFromInventory(
    inventory: InventorySystem,
    container: 'hotbar' | 'main',
    slotIndex: number,
    quantity?: number,
    unitPriceOverride?: number
  ): PlayerShopActionResult {
    const slot =
      container === 'hotbar'
        ? inventory.getSlot(slotIndex)
        : inventory.getMainSlot(slotIndex);

    if (!slot || slot.count <= 0) {
      return { ok: false, reason: 'Seçilen envanter yuvası boş.' };
    }

    const itemDef = getItemById(slot.itemId);
    if (!itemDef) {
      return { ok: false, reason: 'Bilinmeyen eşya satışa konulamaz.' };
    }

    const eligibility = canListItemInPlayerShop(itemDef);
    if (!eligibility.allowed) {
      return { ok: false, reason: eligibility.reason };
    }

    const moveCount =
      typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0
        ? Math.min(slot.count, Math.floor(quantity))
        : slot.count;

    const recommendedPrice = computeRecommendedPriceCopper(
      itemDef,
      slot.rarity,
      slot.enchantId,
      slot.upgradeLevel
    );
    const resolvedPrice =
      typeof unitPriceOverride === 'number' && Number.isFinite(unitPriceOverride)
        ? Math.max(1, Math.min(999999, Math.floor(unitPriceOverride)))
        : recommendedPrice;

    // Try stacking onto an existing matching listing first if stackable
    const existingIdx =
      itemDef.stackLimit > 1
        ? this.state.listings.findIndex(
            (l) =>
              l.itemId === slot.itemId &&
              l.rarity === slot.rarity &&
              l.upgradeLevel === slot.upgradeLevel &&
              l.enchantId === slot.enchantId &&
              areGemArraysEqual(l.socketedGems, slot.socketedGems) &&
              l.count < itemDef.stackLimit
          )
        : -1;

    if (existingIdx >= 0) {
      const existing = this.state.listings[existingIdx];
      const addable = Math.min(moveCount, itemDef.stackLimit - existing.count);
      const remaining = slot.count - addable;
      const nextSlot: InventorySlot | null = remaining > 0 ? { ...slot, count: remaining } : null;
      const written =
        container === 'hotbar'
          ? inventory.setHotbarSlot(slotIndex, nextSlot)
          : inventory.setMainSlot(slotIndex, nextSlot);
      if (!written) {
        return { ok: false, reason: 'Envanter güncellenemedi.' };
      }

      const nextListings = this.state.listings.map((l, idx) =>
        idx === existingIdx ? { ...l, count: l.count + addable } : l
      );
      this.state = {
        ...this.state,
        listings: nextListings,
      };
      return { ok: true };
    }

    // Otherwise find first free shelf slot 0..5
    const usedSlots = new Set(this.state.listings.map((l) => l.slotIndex));
    let freeSlotIndex = -1;
    for (let i = 0; i < PLAYER_SHOP_SLOT_COUNT; i += 1) {
      if (!usedSlots.has(i)) {
        freeSlotIndex = i;
        break;
      }
    }

    if (freeSlotIndex < 0) {
      return {
        ok: false,
        reason: `Dükkân rafları dolu (en fazla ${PLAYER_SHOP_SLOT_COUNT} raf).`,
      };
    }

    const remaining = slot.count - moveCount;
    const nextSlot: InventorySlot | null = remaining > 0 ? { ...slot, count: remaining } : null;
    const written =
      container === 'hotbar'
        ? inventory.setHotbarSlot(slotIndex, nextSlot)
        : inventory.setMainSlot(slotIndex, nextSlot);
    if (!written) {
      return { ok: false, reason: 'Envanter güncellenemedi.' };
    }

    const normalizedGems = normalizeSocketedGems(slot.socketedGems);
    const newListing: PlayerShopListing = {
      slotIndex: freeSlotIndex,
      itemId: slot.itemId,
      count: moveCount,
      rarity: slot.rarity,
      upgradeLevel: slot.upgradeLevel,
      ...(slot.enchantId ? { enchantId: slot.enchantId } : {}),
      ...(normalizedGems && normalizedGems.length > 0 ? { socketedGems: normalizedGems } : {}),
      unitPriceCopper: resolvedPrice,
    };

    const nextListings = [...this.state.listings, newListing].sort(
      (a, b) => a.slotIndex - b.slotIndex
    );
    this.state = {
      ...this.state,
      listings: nextListings,
    };

    return { ok: true };
  }

  public updateListingPrice(listingSlotIndex: number, unitPriceCopper: number): PlayerShopActionResult {
    const safePrice = Math.max(1, Math.min(999999, Math.floor(unitPriceCopper)));
    const found = this.state.listings.some((l) => l.slotIndex === listingSlotIndex);
    if (!found) {
      return { ok: false, reason: 'Raf bulunamadı.' };
    }

    this.state = {
      ...this.state,
      listings: this.state.listings.map((l) =>
        l.slotIndex === listingSlotIndex ? { ...l, unitPriceCopper: safePrice } : l
      ),
    };
    return { ok: true };
  }

  public removeListingToInventory(
    inventory: InventorySystem,
    listingSlotIndex: number
  ): PlayerShopActionResult {
    const listing = this.state.listings.find((l) => l.slotIndex === listingSlotIndex);
    if (!listing) {
      return { ok: false, reason: 'Seçilen rafta ürün yok.' };
    }

    if (
      !canFitItemInInventory(
        inventory,
        listing.itemId,
        listing.count,
        listing.rarity,
        listing.upgradeLevel,
        listing.enchantId
      )
    ) {
      return { ok: false, reason: 'Envanterde yeterli boş yer yok.' };
    }

    const addRes = inventory.addItem(
      listing.itemId,
      listing.count,
      listing.rarity,
      listing.upgradeLevel,
      false,
      listing.enchantId,
      listing.socketedGems
    );
    if (addRes.added !== listing.count) {
      return { ok: false, reason: 'Eşya envantere geri alınamadı.' };
    }

    this.state = {
      ...this.state,
      listings: this.state.listings.filter((l) => l.slotIndex !== listingSlotIndex),
    };
    return { ok: true };
  }

  public collectVault(): CollectVaultResult {
    const collected = this.state.vaultCopper;
    if (collected <= 0) {
      return { collectedCopper: 0 };
    }
    this.state = {
      ...this.state,
      vaultCopper: 0,
    };
    return { collectedCopper: collected };
  }

  public onTimeTick(
    deltaGameMinutes: number,
    context: Omit<ShopVisitContext, 'forcePurchase'>
  ): PlayerShopSaleLog | null {
    if (!this.state.stallTile || !this.state.isOpen || this.state.listings.length === 0) {
      return null;
    }

    this.minutesSinceLastVisit += Math.max(0, deltaGameMinutes);
    if (this.minutesSinceLastVisit < PLAYER_SHOP_VISIT_INTERVAL_MINUTES) {
      return null;
    }

    this.minutesSinceLastVisit -= PLAYER_SHOP_VISIT_INTERVAL_MINUTES;
    const outcome = simulateShopCustomerVisit(this.state, context);
    if (outcome.purchased && outcome.sale) {
      this.state = outcome.nextShop;
      return outcome.sale;
    }
    return null;
  }

  public triggerVisitNow(
    context: Omit<ShopVisitContext, 'forcePurchase'>,
    forcePurchase: boolean = true
  ): { readonly purchased: boolean; readonly sale: PlayerShopSaleLog | null; readonly reason?: string } {
    const outcome = simulateShopCustomerVisit(this.state, {
      ...context,
      forcePurchase,
    });
    if (outcome.purchased && outcome.sale) {
      this.state = outcome.nextShop;
      return { purchased: true, sale: outcome.sale };
    }
    return { purchased: false, sale: null, reason: outcome.reason };
  }
}

export function getSettlementTierFromHousedCount(housedCount: number): SettlementTier {
  if (housedCount >= 7) {
    return 'city';
  }
  if (housedCount >= 5) {
    return 'town';
  }
  if (housedCount >= 3) {
    return 'village';
  }
  if (housedCount >= 2) {
    return 'outpost';
  }
  return 'camp';
}
