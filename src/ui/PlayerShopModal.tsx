import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { soundEngine } from '../audio/SoundEngine';
import { eventBus } from '../core/EventBus';
import { formatGameClock } from '../core/GameManager';
import { getEnchantById } from '../data/EnchantRegistry';
import { getItemById, getRarityColor } from '../data/ItemRegistry';
import type {
  InventorySnapshot,
  InventorySlot,
  PlayerShopSnapshot,
  SettlementTier,
  WalletData,
} from '../data/types';
import { formatCopperCoins } from '../systems/LootSystem';
import {
  canListItemInPlayerShop,
  computeRecommendedPriceCopper,
  evaluateCustomerPurchaseChance,
  getDemandTierMeta,
  PLAYER_SHOP_SLOT_COUNT,
} from '../systems/playerShopLogic';
import { RpgModalShell } from './components/RpgModalShell';

interface PlayerShopModalProps {
  readonly shop: PlayerShopSnapshot;
  readonly inventory: InventorySnapshot;
  readonly wallet: WalletData;
  readonly settlementTier: SettlementTier;
  readonly onClose: () => void;
}

interface SellableEntry {
  readonly container: 'hotbar' | 'main';
  readonly slotIndex: number;
  readonly slot: InventorySlot;
  readonly name: string;
  readonly iconKey: string;
  readonly iconUrl: string | null;
  readonly recommendedPrice: number;
}

export function PlayerShopModal({
  shop,
  inventory,
  wallet,
  settlementTier,
  onClose,
}: PlayerShopModalProps) {
  const [nameDraft, setNameDraft] = useState<string>(shop.shopName);
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    setNameDraft(shop.shopName);
  }, [shop.shopName]);

  useEffect(() => {
    const nextDrafts: Record<number, string> = {};
    for (const listing of shop.listings) {
      nextDrafts[listing.slotIndex] = String(listing.unitPriceCopper);
    }
    setPriceDrafts(nextDrafts);
  }, [shop.listings]);

  const listingBySlot = useMemo(() => {
    const map = new Map<number, (typeof shop.listings)[number]>();
    for (const listing of shop.listings) {
      map.set(listing.slotIndex, listing);
    }
    return map;
  }, [shop.listings]);

  const sellableItems = useMemo<readonly SellableEntry[]>(() => {
    const out: SellableEntry[] = [];
    const scan = (slots: ReadonlyArray<InventorySlot | null>, container: 'hotbar' | 'main') => {
      for (let i = 0; i < slots.length; i += 1) {
        const slot = slots[i];
        if (!slot || slot.count <= 0) {
          continue;
        }
        const def = getItemById(slot.itemId);
        if (!def) {
          continue;
        }
        if (!canListItemInPlayerShop(def).allowed) {
          continue;
        }
        out.push({
          container,
          slotIndex: i,
          slot,
          name: def.name,
          iconKey: def.iconKey,
          iconUrl: assetRegistry.getIconDataUrl(def.iconKey),
          recommendedPrice: computeRecommendedPriceCopper(
            def,
            slot.rarity,
            slot.enchantId,
            slot.upgradeLevel
          ),
        });
      }
    };
    scan(inventory.hotbar, 'hotbar');
    scan(inventory.main, 'main');
    return out;
  }, [inventory.hotbar, inventory.main]);

  const handleSaveShopName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length > 0 && trimmed !== shop.shopName) {
      eventBus.emit('UI_COMMAND', { type: 'PLAYER_SHOP_SET_NAME', shopName: trimmed });
    }
  };

  const handleToggleOpen = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    eventBus.emit('UI_COMMAND', { type: 'PLAYER_SHOP_TOGGLE_OPEN', isOpen: !shop.isOpen });
  };

  const handleCollectVault = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('pickup', { fromUserGesture: true });
    eventBus.emit('UI_COMMAND', { type: 'PLAYER_SHOP_COLLECT_VAULT' });
  };

  const handleUpdatePrice = (slotIndex: number, nextPrice: number) => {
    const clamped = Math.max(1, Math.min(999999, Math.round(nextPrice)));
    setPriceDrafts((prev) => ({ ...prev, [slotIndex]: String(clamped) }));
    eventBus.emit('UI_COMMAND', {
      type: 'PLAYER_SHOP_UPDATE_PRICE',
      listingSlotIndex: slotIndex,
      unitPriceCopper: clamped,
    });
  };

  const handleRemoveListing = (slotIndex: number, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    eventBus.emit('UI_COMMAND', {
      type: 'PLAYER_SHOP_REMOVE_LISTING',
      listingSlotIndex: slotIndex,
    });
  };

  const handleListItem = (entry: SellableEntry, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    eventBus.emit('UI_COMMAND', {
      type: 'PLAYER_SHOP_LIST_FROM_SLOT',
      container: entry.container,
      slotIndex: entry.slotIndex,
      unitPriceCopper: entry.recommendedPrice,
    });
  };

  const shelfIndices = Array.from({ length: PLAYER_SHOP_SLOT_COUNT }, (_, idx) => idx);

  return (
    <RpgModalShell
      testId="player-shop-modal"
      closeBtnTestId="player-shop-close"
      title="Oyuncu Dükkânı"
      subtitle={`Yerleşim: ${shop.settlementTierLabel} · ${shop.isDay ? 'Gündüz (Aktif)' : 'Gece (Yavaş)'}`}
      accentHex="#f2b749"
      icon={<span className="text-sm font-black text-[#fde68a]">🏪</span>}
      maxWidthClass="max-w-5xl"
      heightClass="h-[min(92dvh,650px)]"
      bodyClassName="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
      onClose={() => {
        soundEngine.playSfx('ui_click', { fromUserGesture: true });
        onClose();
      }}
      headerRight={
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            maxLength={32}
            data-testid="player-shop-name-input"
            aria-label="Dükkân Adı"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={handleSaveShopName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
                handleSaveShopName();
              }
            }}
            className="w-28 border border-[#3a4f73] bg-[#0b1322] px-2 py-1 text-xs font-semibold text-[#f8fafc] focus:border-[#f2b749] focus:outline-none sm:w-44"
          />
          <button
            type="button"
            data-testid="player-shop-toggle-open"
            onClick={handleToggleOpen}
            className={`cursor-pointer border px-2 py-1 font-mono text-[10.5px] font-bold transition-colors ${
              shop.isOpen
                ? 'border-[#10b981] bg-[#064e3b] text-[#a7f3d0] hover:bg-[#065f46]'
                : 'border-[#ef4444] bg-[#450a0a] text-[#fca5a5] hover:bg-[#7f1d1d]'
            }`}
          >
            {shop.isOpen ? 'AÇIK' : 'KAPALI'}
          </button>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
            <div>
              <span className="text-[#8da3c4]">Kasa: </span>
              <span
                data-testid="player-shop-vault-copper"
                className="font-extrabold text-[#fde68a]"
              >
                {formatCopperCoins(shop.vaultCopper)} ({shop.vaultCopper}B)
              </span>
            </div>
            <div className="hidden text-[11px] text-[#9fb2cf] sm:block">
              Satış: <strong className="text-[#e7eef8]">{shop.totalItemsSold}</strong> · Ciro:{' '}
              <strong className="text-[#6ee7b7]">{formatCopperCoins(shop.totalRevenueCopper)}</strong>
            </div>
            <span className="hidden text-[11px] text-[#fde68a] md:inline">
              Cüzdan: {formatCopperCoins(wallet.copper)}
            </span>
          </div>

          <button
            type="button"
            data-testid="player-shop-collect-vault"
            disabled={shop.vaultCopper <= 0}
            onClick={handleCollectVault}
            className={`px-3.5 py-1.5 text-xs font-bold transition-colors ${
              shop.vaultCopper > 0
                ? 'rpg-btn-emerald cursor-pointer'
                : 'cursor-not-allowed border border-[#2c3c59] bg-[#182338] text-[#6b7f9e]'
            }`}
          >
            Kasadaki Parayı Topla
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        {/* Left: 6 Listing Shelves */}
        <section className="space-y-2 md:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="text-xs font-bold tracking-wider text-[#9fb2cf] uppercase">
              Satış Rafları ({shop.listings.length}/{PLAYER_SHOP_SLOT_COUNT})
            </h3>
            <span className="font-mono text-[10px] text-[#7e95b8]">
              NPC müşteriler ~45 oyun dk&apos;da bir uğrar
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {shelfIndices.map((slotIndex) => {
              const listing = listingBySlot.get(slotIndex);
              if (!listing) {
                return (
                  <div
                    key={slotIndex}
                    data-testid={`player-shop-shelf-${slotIndex}`}
                    className="flex min-h-[112px] flex-col items-center justify-center border border-dashed border-[#304466] bg-[#0b1322] p-3 text-center"
                  >
                    <span className="font-mono text-[11px] font-semibold text-[#6b7f9e]">
                      Raf #{slotIndex + 1} · Boş
                    </span>
                    <span className="mt-1 text-[10.5px] text-[#556a8a]">
                      Sağdaki envanterden eşya ekle
                    </span>
                  </div>
                );
              }

              const itemDef = getItemById(listing.itemId);
              const iconUrl = itemDef ? assetRegistry.getIconDataUrl(itemDef.iconKey) : null;
              const recPrice = itemDef
                ? computeRecommendedPriceCopper(
                    itemDef,
                    listing.rarity,
                    listing.enchantId,
                    listing.upgradeLevel
                  )
                : 10;
              const evalRes = evaluateCustomerPurchaseChance(
                listing.unitPriceCopper,
                recPrice,
                settlementTier,
                shop.isDay
              );
              const demandMeta = getDemandTierMeta(evalRes.demandTier);
              const enchantDef = listing.enchantId ? getEnchantById(listing.enchantId) : undefined;
              const rarityColor = getRarityColor(listing.rarity);
              const draftValue = priceDrafts[slotIndex] ?? String(listing.unitPriceCopper);

              return (
                <div
                  key={slotIndex}
                  data-testid={`player-shop-shelf-${slotIndex}`}
                  className="rpg-subpanel flex flex-col justify-between gap-2 p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="rpg-slot flex h-9 w-9 shrink-0 items-center justify-center">
                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt={itemDef?.name ?? listing.itemId}
                            onError={(e) => {
                              if (itemDef) {
                                assetRegistry.handleIconImgError(itemDef.iconKey, e.currentTarget);
                              }
                            }}
                            className="pixel-icon h-7 w-7 object-contain"
                          />
                        ) : (
                          <span className="font-mono text-xs text-[#8da3c4]">?</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          style={{ color: rarityColor }}
                          className="truncate text-xs font-bold"
                        >
                          {itemDef?.name ?? listing.itemId}
                          {listing.count > 1 ? ` ×${listing.count}` : ''}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-[#8da3c4]">
                          <span>Önerilen: {recPrice}B</span>
                          {enchantDef && (
                            <span className="text-[#c084fc]">· {enchantDef.name}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      data-testid={`player-shop-demand-${slotIndex}`}
                      className={`shrink-0 border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${demandMeta.badgeClass}`}
                    >
                      {demandMeta.label}
                    </span>
                  </div>

                  {/* Price Controls */}
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdatePrice(
                          slotIndex,
                          Math.max(1, Math.round(listing.unitPriceCopper * 0.9))
                        )
                      }
                      className="rpg-btn cursor-pointer px-1.5 py-1 font-mono text-[10px] font-bold"
                    >
                      -10%
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={999999}
                      data-testid={`player-shop-price-input-${slotIndex}`}
                      aria-label={`Raf ${slotIndex + 1} birim fiyat bakır`}
                      value={draftValue}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({ ...prev, [slotIndex]: e.target.value }))
                      }
                      onBlur={() => {
                        const parsed = Number.parseInt(draftValue, 10);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          handleUpdatePrice(slotIndex, parsed);
                        } else {
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [slotIndex]: String(listing.unitPriceCopper),
                          }));
                        }
                      }}
                      className="w-16 border border-[#3a4f73] bg-[#0b1322] px-1.5 py-1 text-center font-mono text-[11px] font-bold tabular-nums text-[#fde68a] focus:border-[#f2b749] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdatePrice(slotIndex, recPrice)}
                      className="rpg-btn cursor-pointer px-1.5 py-1 font-mono text-[10px] font-semibold text-[#93c5fd]"
                    >
                      Önerilen
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdatePrice(
                          slotIndex,
                          Math.max(
                            listing.unitPriceCopper + 1,
                            Math.round(listing.unitPriceCopper * 1.1)
                          )
                        )
                      }
                      className="rpg-btn cursor-pointer px-1.5 py-1 font-mono text-[10px] font-bold"
                    >
                      +10%
                    </button>
                    <button
                      type="button"
                      data-testid={`player-shop-remove-${slotIndex}`}
                      onClick={(e) => handleRemoveListing(slotIndex, e)}
                      className="ml-auto cursor-pointer border border-[#7f1d1d] bg-[#2a1216] px-2 py-1 font-mono text-[10px] font-semibold text-[#fca5a5] hover:border-[#ef4444] hover:text-white"
                    >
                      Kaldır
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Quick Add from Bag + Recent Sales Log */}
        <section className="flex flex-col gap-3 md:col-span-5">
          <div className="rpg-subpanel p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-[#9fb2cf] uppercase">
                Envanterden Rafa Ekle ({sellableItems.length})
              </h3>
              <span className="font-mono text-[10px] text-[#7e95b8]">Tek tık satış</span>
            </div>

            <div className="rpg-scroll max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {sellableItems.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#7e95b8]">
                  Satılabilir eşya bulunmuyor.
                </p>
              ) : (
                sellableItems.map((entry) => (
                  <div
                    key={`${entry.container}-${entry.slotIndex}`}
                    className="flex items-center justify-between gap-2 border border-[#24344f] bg-[#131f35] px-2 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="rpg-slot flex h-7 w-7 shrink-0 items-center justify-center">
                        {entry.iconUrl ? (
                          <img
                            src={entry.iconUrl}
                            alt={entry.name}
                            onError={(e) =>
                              assetRegistry.handleIconImgError(entry.iconKey, e.currentTarget)
                            }
                            className="pixel-icon h-5 w-5 object-contain"
                          />
                        ) : (
                          <span className="font-mono text-[10px]">?</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          style={{ color: getRarityColor(entry.slot.rarity) }}
                          className="truncate text-[11px] font-bold"
                        >
                          {entry.name} ×{entry.slot.count}
                        </div>
                        <div className="font-mono text-[10px] tabular-nums text-[#8da3c4]">
                          Önerilen: {entry.recommendedPrice}B / adet
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`player-shop-list-btn-${entry.container}-${entry.slotIndex}`}
                      onClick={(e) => handleListItem(entry, e)}
                      className="rpg-btn-emerald shrink-0 cursor-pointer px-2 py-1 font-mono text-[10.5px] font-bold"
                    >
                      Rafa Koy
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rpg-subpanel p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-[#9fb2cf] uppercase">
                Son Satışlar ({shop.recentSales.length}/12)
              </h3>
            </div>
            <div
              data-testid="player-shop-sales-log"
              className="rpg-scroll max-h-40 space-y-1 overflow-y-auto pr-1 font-mono text-[11px]"
            >
              {shop.recentSales.length === 0 ? (
                <p className="py-3 text-center text-[#7e95b8]">
                  Henüz satış gerçekleşmedi. Raflara adil fiyatlı eşyalar yerleştir!
                </p>
              ) : (
                shop.recentSales.map((sale) => (
                  <div
                    key={sale.id}
                    className="flex items-center justify-between gap-2 border border-[#22324d] bg-[#131e33] px-2 py-1"
                  >
                    <div className="min-w-0 truncate">
                      <span className="text-[#93c5fd]">{sale.buyerName}</span>{' '}
                      <span className="text-[#e7eef8]">
                        {sale.count}× {sale.itemName}
                      </span>
                    </div>
                    <div className="shrink-0 tabular-nums">
                      <span className="font-bold text-[#6ee7b7]">+{sale.totalCopper}B</span>{' '}
                      <span className="text-[10px] text-[#7e95b8]">
                        G{sale.day} {formatGameClock(sale.minuteOfDay)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </RpgModalShell>
  );
}
