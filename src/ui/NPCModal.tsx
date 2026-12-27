import { useMemo, useState, type MouseEvent } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus } from '../core/EventBus';
import { getItemById, getRarityColor } from '../data/ItemRegistry';
import { getRecipeById } from '../data/RecipeRegistry';
import type {
  InventorySlot,
  InventorySnapshot,
  MaterialPurity,
  NpcId,
  NpcRoutineState,
  NpcSnapshot,
  ProfessionMasteryState,
  SlotRef,
  WalletData,
} from '../data/types';
import { canSellItemToNpc, getNpcBuybackPrice } from '../systems/economyLogic';
import { SETTLEMENT_TIER_NEXT_HINTS } from '../systems/housingLogic';
import {
  formatHappinessPriceBadge,
  getHappinessTierColorHex,
  getHappinessTierLabel,
  NPC_HAPPINESS_PROFILES,
} from '../systems/npcHappinessLogic';
import {
  ALL_QUALITY_TIERS,
  getEffectiveEquipmentRarity,
  getEffectivePurity,
  getEquipmentQualityBadgeText,
  getEquipmentSocketCount,
  getQualitySpecForRarity,
  getReforgeCost,
  getReforgeProbabilities,
  getSlotScaledEquipmentStats,
  isSocketableEquipment,
  QUALITY_TIER_SPECS,
  type ReforgeCatalystOption,
} from '../systems/itemQualityLogic';
import { formatCopperCoins } from '../systems/LootSystem';
import { collectReforgeableItems } from '../systems/upgradeGemLogic';
import { ItemSlotCard } from './components/ItemSlotCard';
import { RpgModalShell } from './components/RpgModalShell';

interface NPCModalProps {
  readonly npcs: NpcSnapshot;
  readonly activeNpcId: NpcId;
  readonly inventory: InventorySnapshot;
  readonly wallet: WalletData;
  readonly blacksmithMastery?: ProfessionMasteryState;
  readonly onClose: () => void;
}

type NpcModalTab = 'dialogue' | 'shop' | 'reforge' | 'housing';

function reforgeRefKey(ref: SlotRef): string {
  if (ref.container === 'equipment') {
    return `equipment:${ref.slotKey}`;
  }
  if (ref.container === 'chest') {
    return `chest:${ref.chestKey}:${ref.index}`;
  }
  return `${ref.container}:${ref.index}`;
}

const ROUTINE_LABELS: Readonly<Record<NpcRoutineState, string>> = Object.freeze({
  working: 'Çalışıyor',
  wandering: 'Geziniyor',
  resting: 'Gece Dinleniyor',
  sheltering: 'Sığındı (Tehlike)',
  defending: 'Savunmada',
  recovering: 'Toparlanıyor',
});

interface SellableSlotView {
  readonly container: 'hotbar' | 'main';
  readonly slotIndex: number;
  readonly slot: InventorySlot;
}

export function NPCModal({
  npcs,
  activeNpcId,
  inventory,
  wallet,
  blacksmithMastery,
  onClose,
}: NPCModalProps) {
  const [activeTab, setActiveTab] = useState<NpcModalTab>('dialogue');
  const [selectedReforgeKey, setSelectedReforgeKey] = useState<string | null>(null);
  const [catalystPurity, setCatalystPurity] = useState<ReforgeCatalystOption>('none');

  const selectedNpc =
    npcs.npcs.find((n) => n.id === activeNpcId) ?? npcs.npcs[0] ?? null;

  const isBlacksmithSelected = selectedNpc?.id === 'blacksmith';
  const blacksmithLevel = blacksmithMastery?.level ?? 1;

  const reforgeableItems = useMemo(
    () => collectReforgeableItems(inventory.hotbar, inventory.main, inventory.equipment),
    [inventory.hotbar, inventory.main, inventory.equipment]
  );

  const selectedReforgeEntry = useMemo(() => {
    if (reforgeableItems.length === 0) {
      return null;
    }
    if (selectedReforgeKey) {
      const found = reforgeableItems.find((e) => reforgeRefKey(e.ref) === selectedReforgeKey);
      if (found) {
        return found;
      }
    }
    return reforgeableItems[0];
  }, [reforgeableItems, selectedReforgeKey]);

  const ingotCountsByPurity = useMemo(() => {
    const map = new Map<string, Record<MaterialPurity, number>>();
    const scan = (arr: ReadonlyArray<InventorySlot | null>) => {
      for (const s of arr) {
        if (!s) continue;
        let rec = map.get(s.itemId);
        if (!rec) {
          rec = { standard: 0, pure: 0, flawless: 0 };
          map.set(s.itemId, rec);
        }
        rec[getEffectivePurity(s.purity)] += s.count;
      }
    };
    scan(inventory.main);
    scan(inventory.hotbar);
    return map;
  }, [inventory.main, inventory.hotbar]);

  const sellableSlots: SellableSlotView[] = [];
  for (let i = 0; i < inventory.hotbar.length; i += 1) {
    const slot = inventory.hotbar[i];
    if (slot && slot.count > 0) {
      sellableSlots.push({ container: 'hotbar', slotIndex: i, slot });
    }
  }
  for (let i = 0; i < inventory.main.length; i += 1) {
    const slot = inventory.main[i];
    if (slot && slot.count > 0) {
      sellableSlots.push({ container: 'main', slotIndex: i, slot });
    }
  }

  const handleSelectNpc = (npcId: NpcId, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'NPC_SELECT', npcId });
  };

  const handleCheckCurrentHouse = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'HOUSING_CHECK_CURRENT' });
  };

  const handleAssignNpc = (
    npcId: NpcId,
    roomId: string,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'NPC_ASSIGN_HOUSE', npcId, roomId });
  };

  const handleUnassignNpc = (npcId: NpcId, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'NPC_UNASSIGN_HOUSE', npcId });
  };

  const handleBuyItem = (
    npcId: NpcId,
    itemId: string,
    quantity: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'SHOP_BUY_ITEM', npcId, itemId, quantity });
  };

  const handleSellSlot = (
    npcId: NpcId,
    container: 'hotbar' | 'main',
    slotIndex: number,
    quantity: number,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', {
      type: 'SHOP_SELL_SLOT',
      npcId,
      container,
      slotIndex,
      quantity,
    });
  };

  const handleLearnRecipe = (
    npcId: NpcId,
    recipeId: string,
    event: MouseEvent<HTMLButtonElement>
  ) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'NPC_LEARN_RECIPE', npcId, recipeId });
  };

  const portraitUrl = selectedNpc
    ? assetRegistry.getIconDataUrl(selectedNpc.spriteKey)
    : null;

  const selectedHappiness = selectedNpc?.happiness;
  const happinessScore = selectedHappiness?.score ?? 100;
  const happinessBarPct = Math.max(8, Math.min(100, Math.round(((happinessScore - 50) / 90) * 100)));
  const happinessColorHex = selectedHappiness
    ? getHappinessTierColorHex(selectedHappiness.tier)
    : '#f2b749';
  const happinessTierLabel = selectedHappiness
    ? getHappinessTierLabel(selectedHappiness.tier)
    : 'Nötr';
  const happinessPriceBadge = selectedHappiness
    ? formatHappinessPriceBadge(selectedHappiness)
    : null;

  const happinessStatusBadges = useMemo(() => {
    if (!selectedNpc || !selectedHappiness) {
      return [];
    }
    const profile = NPC_HAPPINESS_PROFILES[selectedNpc.id];
    const biomeFav = profile.isWanderer || profile.favoriteBiomes.includes(selectedHappiness.currentBiomeId);
    const biomeDisliked = !profile.isWanderer && profile.dislikedBiomes.includes(selectedHappiness.currentBiomeId);
    const biomeTone: 'pos' | 'neg' | 'neu' = biomeFav ? 'pos' : biomeDisliked ? 'neg' : 'neu';
    const roomTone: 'pos' | 'neg' | 'neu' = profile.isWanderer
      ? 'pos'
      : selectedHappiness.isHoused
        ? 'pos'
        : 'neg';
    const neighborTone: 'pos' | 'neg' | 'neu' =
      selectedHappiness.nearbyNpcCount >= 1 && selectedHappiness.nearbyNpcCount <= 2
        ? 'pos'
        : selectedHappiness.nearbyNpcCount >= 4
          ? 'neg'
          : 'neu';

    return [
      {
        id: 'biome',
        label: biomeTone === 'pos' ? '🗺 Biyom +' : biomeTone === 'neg' ? '🗺 Biyom -' : '🗺 Biyom •',
        tone: biomeTone,
      },
      {
        id: 'room',
        label: roomTone === 'pos' ? '🏠 Oda +' : '🏠 Oda -',
        tone: roomTone,
      },
      {
        id: 'neighbor',
        label:
          neighborTone === 'pos'
            ? '👥 Komşu +'
            : neighborTone === 'neg'
              ? '👥 Komşu -'
              : '👥 Komşu •',
        tone: neighborTone,
      },
    ];
  }, [selectedNpc, selectedHappiness]);

  return (
    <RpgModalShell
      testId="npc-modal"
      closeBtnTestId="npc-modal-close"
      title="Yerleşim & NPC"
      accentHex={selectedNpc?.accentHex ?? '#f2b749'}
      icon={
        portraitUrl ? (
          <img
            src={portraitUrl}
            alt={selectedNpc?.name ?? 'NPC'}
            width={18}
            height={28}
            draggable={false}
            style={{ imageRendering: 'pixelated' }}
            className="pixel-icon h-7 w-[18px] object-contain"
          />
        ) : (
          <span className="font-mono text-xs font-black text-[#fde68a]">N</span>
        )
      }
      maxWidthClass="max-w-5xl"
      heightClass="h-[min(92dvh,660px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row"
      onClose={onClose}
      headerRight={
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
          <span
            data-testid="npc-wallet"
            className="rounded-md border border-[#ca8a04]/70 bg-[#251d0b] px-2.5 py-1 font-bold text-[#fde047]"
            title="Cüzdan"
          >
            🪙 {formatCopperCoins(wallet.copper)}
          </span>
          <span
            className="hidden rounded-md border border-[#7e22ce]/70 bg-[#201036] px-2.5 py-1 font-bold text-[#e9d5ff] md:inline-block"
            title="Kadim Para"
          >
            ◆ {wallet.ancientTokens}
          </span>
          <span
            data-testid="npc-settlement-tier"
            data-tier={npcs.settlementTier}
            className="hidden rounded-md border border-[#f2b749]/70 bg-[#271e0c] px-2.5 py-1 font-bold text-[#fde68a] sm:inline-block"
          >
            {npcs.settlementTierLabel} · {npcs.housedCount}/{npcs.totalNpcCount}
          </span>
        </div>
      }
    >
      {/* Left Column: Selected NPC Portrait + Clean Happiness Bar & Short Badges + Resident Selector */}
      <aside className="flex shrink-0 flex-col border-b border-[#24344f] bg-[#0b1220] md:w-72 md:border-r md:border-b-0">
        {selectedNpc && (
          <div className="border-b border-[#22314d] bg-[#101a2e] p-3">
            <div className="flex items-center gap-3">
              <div
                data-testid="npc-modal-portrait-frame"
                className="flex h-[96px] w-[66px] shrink-0 items-center justify-center rounded-md border-2 bg-[#080e1a] shadow-[inset_0_0_16px_rgba(0,0,0,0.65)]"
                style={{ borderColor: selectedNpc.accentHex }}
              >
                {portraitUrl && (
                  <img
                    data-testid="npc-modal-portrait-img"
                    src={portraitUrl}
                    alt={selectedNpc.name}
                    width={56}
                    height={88}
                    draggable={false}
                    style={{ imageRendering: 'pixelated' }}
                    className="pixel-icon h-[88px] w-[56px] object-contain"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="truncate text-sm font-extrabold"
                  style={{ color: selectedNpc.accentHex }}
                >
                  {selectedNpc.name}
                </div>
                <div className="mt-0.5 truncate text-xs text-[#9fb2cf]">
                  {selectedNpc.isTemporaryVisitor
                    ? 'Gezgin'
                    : selectedNpc.housed
                      ? ROUTINE_LABELS[selectedNpc.routineState]
                      : 'Yerleşmedi'}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span
                    data-testid="npc-happiness-badge"
                    data-tier={selectedHappiness?.tier ?? 'neutral'}
                    className="font-mono text-xs font-bold"
                    style={{ color: happinessColorHex }}
                  >
                    {happinessTierLabel}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#253654] bg-[#09101d]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${happinessBarPct}%`,
                        backgroundColor: happinessColorHex,
                      }}
                    />
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums text-[#cbd8eb]">
                    {happinessScore}
                  </span>
                </div>
                {happinessPriceBadge && (
                  <div
                    data-testid="npc-happiness-price-badge"
                    className="mt-1 truncate font-mono text-xs font-semibold"
                    style={{ color: happinessColorHex }}
                  >
                    {happinessPriceBadge}
                  </div>
                )}
              </div>
            </div>

            {happinessStatusBadges.length > 0 && (
              <div
                data-testid="npc-happiness-badges"
                title={selectedHappiness?.reasonSummary}
                className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#1e2d47] pt-2"
              >
                {happinessStatusBadges.map((b) => (
                  <span
                    key={b.id}
                    className={`rounded border px-2 py-0.5 text-xs font-bold ${
                      b.tone === 'pos'
                        ? 'border-[#10b981]/60 bg-[#0c291f] text-[#86efac]'
                        : b.tone === 'neg'
                          ? 'border-[#ef4444]/60 bg-[#2c1118] text-[#fca5a5]'
                          : 'border-[#334155] bg-[#111b2e] text-[#94a3b8]'
                    }`}
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Resident List */}
        <div className="flex items-center justify-between px-3 pt-2.5 pb-1.5 text-xs font-bold tracking-wider text-[#8da3c4] uppercase">
          <span>Sakinler ({npcs.housedCount}/{npcs.totalNpcCount})</span>
        </div>

        <div className="rpg-scroll flex gap-2 overflow-x-auto px-3 pb-2.5 md:min-h-0 md:flex-1 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:pb-3">
          {npcs.npcs.map((npc) => {
            const isSelected = selectedNpc?.id === npc.id;
            const iconUrl = assetRegistry.getIconDataUrl(npc.spriteKey);
            return (
              <button
                key={npc.id}
                type="button"
                tabIndex={-1}
                data-testid={`npc-select-${npc.id}`}
                data-housed={npc.housed ? 'true' : 'false'}
                onClick={(event) => handleSelectNpc(npc.id, event)}
                className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border p-2 text-left transition-colors md:w-full ${
                  isSelected
                    ? 'border-[#f2b749] bg-[#182742]'
                    : 'border-[#253652] bg-[#111b2e] hover:border-[#49638f]'
                }`}
              >
                <div className="flex h-11 w-8 shrink-0 items-center justify-center rounded border border-[#2c3f60] bg-[#0c1424]">
                  {iconUrl && (
                    <img
                      src={iconUrl}
                      alt={npc.name}
                      width={28}
                      height={44}
                      draggable={false}
                      style={{ imageRendering: 'pixelated' }}
                      className="pixel-icon h-[44px] w-[28px] object-contain"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="truncate text-xs font-extrabold"
                    style={{ color: npc.accentHex }}
                  >
                    {npc.name}
                  </div>
                  <div className="hidden truncate font-mono text-xs md:block">
                    <span
                      className={
                        npc.isTemporaryVisitor
                          ? 'font-semibold text-[#d8b4fe]'
                          : npc.housed
                            ? 'font-semibold text-[#6ee7b7]'
                            : npc.eligible
                              ? 'font-semibold text-[#fde68a]'
                              : 'text-[#94a3b8]'
                      }
                    >
                      {npc.isTemporaryVisitor
                        ? 'Gezgin'
                        : npc.housed
                          ? ROUTINE_LABELS[npc.routineState]
                          : npc.eligible
                            ? 'Ev Bekliyor'
                            : 'Şart Gerekli'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Column: Tabs + Balanced Airy Content */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Tab Bar */}
        <nav
          aria-label="NPC Sekmeleri"
          className="flex flex-wrap items-center gap-2 border-b border-[#24344f] bg-[#101a2e] px-4 py-2.5"
        >
          <button
            type="button"
            tabIndex={-1}
            data-testid="npc-tab-dialogue"
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('dialogue');
            }}
            className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              activeTab === 'dialogue'
                ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
            }`}
          >
            Sohbet &amp; Hizmet
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="npc-tab-shop"
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('shop');
            }}
            className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              activeTab === 'shop'
                ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
            }`}
          >
            Ticaret (Al / Sat)
          </button>
          {isBlacksmithSelected && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="npc-tab-reforge"
              onClick={(event) => {
                event.currentTarget.blur();
                setActiveTab('reforge');
              }}
              className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'reforge'
                  ? 'border-[#f59e0b] bg-[#362009] text-[#fde68a]'
                  : 'border-[#5a3b18] bg-[#1a130b] text-[#fdba74] hover:border-[#f59e0b] hover:text-white'
              }`}
            >
              🔨 Yeniden Dövme
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            data-testid="npc-tab-housing"
            onClick={(event) => {
              event.currentTarget.blur();
              setActiveTab('housing');
            }}
            className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
              activeTab === 'housing'
                ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
            }`}
          >
            Konutlar ({npcs.houses.length})
          </button>
        </nav>

        {/* Scrollable Tab Body */}
        <div className="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
          {activeTab === 'dialogue' && selectedNpc && (
            <div className="space-y-4">
              {/* Prominent NPC Dialogue Card */}
              <section className="rpg-subpanel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className="text-base font-extrabold"
                      style={{ color: selectedNpc.accentHex }}
                    >
                      {selectedNpc.name}
                    </h3>
                    <span className="rounded border border-[#364b6e] bg-[#17253e] px-2.5 py-0.5 text-xs font-semibold text-[#cbd5e1]">
                      {selectedNpc.roleTitle}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[#8da3c4]">
                    {selectedNpc.isTemporaryVisitor
                      ? `Kervan (${selectedNpc.homeTileX ?? '?'}, ${selectedNpc.homeTileY ?? '?'})`
                      : selectedNpc.housed && selectedNpc.houseRoomId
                        ? `Konut: ${selectedNpc.houseRoomId}`
                        : 'Ev atanmadı'}
                  </span>
                </div>

                <div className="mt-3 rounded-md border-l-2 border-[#f2b749] bg-[#0a1220] px-4 py-3">
                  <p
                    data-testid="npc-dialogue-text"
                    className="text-sm leading-relaxed text-[#f1f5f9]"
                  >
                    “{selectedNpc.dialogue}”
                  </p>
                </div>
              </section>

              {/* Balanced Two-Column Grid: Housing Checklist & Services/Shop Actions */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Housing & Arrival Checklist Card */}
                <section className="rpg-subpanel flex flex-col justify-between gap-3 p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-extrabold tracking-wider text-[#fde68a] uppercase">
                        Yerleşim &amp; Konut Gereksinimleri
                      </h4>
                      <span
                        className={`font-mono text-xs font-bold ${
                          selectedNpc.eligible ? 'text-[#6ee7b7]' : 'text-[#fbbf24]'
                        }`}
                      >
                        {selectedNpc.eligible ? '✓ Hazır' : 'Bekleniyor'}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#cbd5e1]">
                      {selectedNpc.arrivalHint}
                    </p>

                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {[
                        { label: 'Kapalı Duvar', ok: npcs.lastHousingCheck?.hasWalls ?? selectedNpc.housed },
                        { label: 'Ahşap Kapı', ok: npcs.lastHousingCheck?.hasDoor ?? selectedNpc.housed },
                        { label: 'Işık Kaynağı', ok: npcs.lastHousingCheck?.hasLight ?? selectedNpc.housed },
                        { label: 'Masa & Sandalye', ok: (npcs.lastHousingCheck?.hasTable && npcs.lastHousingCheck?.hasChair) || selectedNpc.housed },
                      ].map((req) => (
                        <div
                          key={req.label}
                          className={`flex items-center gap-1.5 rounded border px-2 py-1 font-semibold ${
                            req.ok
                              ? 'border-[#10b981]/50 bg-[#0b231c] text-[#86efac]'
                              : 'border-[#2b3f63] bg-[#0a1324] text-[#9fb2cf]'
                          }`}
                        >
                          <span>{req.ok ? '✓' : '○'}</span>
                          <span className="truncate">{req.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={handleCheckCurrentHouse}
                      className="rpg-btn-emerald flex-1 cursor-pointer px-3 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      🏠 Odayı Kontrol Et
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(event) => {
                        event.currentTarget.blur();
                        setActiveTab('housing');
                      }}
                      className="rpg-btn flex-1 cursor-pointer px-3 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      Konutları Yönet
                    </button>
                  </div>
                </section>

                {/* Services & Shop Actions Card */}
                <section className="rpg-subpanel flex flex-col justify-between gap-3 p-4">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-extrabold tracking-wider text-[#7dd3fc] uppercase">
                      Hizmetler &amp; İşlemler
                    </h4>
                    <p className="text-xs leading-relaxed text-[#9fb2cf]">
                      {SETTLEMENT_TIER_NEXT_HINTS[npcs.settlementTier]}
                    </p>

                    <div className="grid grid-cols-1 gap-2 pt-1">
                      {selectedNpc.hasShop && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(event) => {
                            event.currentTarget.blur();
                            setActiveTab('shop');
                          }}
                          className="rpg-btn-emerald w-full cursor-pointer px-4 py-2.5 text-xs font-extrabold"
                        >
                          🛒 Dükkânı Aç (Al / Sat)
                        </button>
                      )}
                      {selectedNpc.id === 'guide' && (
                        <button
                          type="button"
                          tabIndex={-1}
                          data-testid="npc-guide-open-codex"
                          onClick={(event) => {
                            event.currentTarget.blur();
                            eventBus.emit('UI_COMMAND', { type: 'CODEX_OPEN', tab: 'inspect' });
                          }}
                          className="w-full cursor-pointer rounded-md border border-[#c084fc] bg-[#2e1052] px-4 py-2.5 text-xs font-extrabold text-[#f5d0fe] hover:border-[#e879f9] hover:bg-[#431875] hover:text-white"
                        >
                          📖 Rehber&apos;e Malzeme Sor (Kodeks)
                        </button>
                      )}
                      {isBlacksmithSelected && (
                        <button
                          type="button"
                          tabIndex={-1}
                          data-testid="npc-dialogue-open-reforge"
                          onClick={(event) => {
                            event.currentTarget.blur();
                            setActiveTab('reforge');
                          }}
                          className="rpg-btn-gold w-full cursor-pointer px-4 py-2.5 text-xs font-extrabold"
                        >
                          🔨 Ekipman Yeniden Döv
                        </button>
                      )}
                      {!selectedNpc.hasShop && selectedNpc.id !== 'guide' && !isBlacksmithSelected && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(event) => handleSelectNpc('merchant', event)}
                          className="rpg-btn-gold w-full cursor-pointer px-4 py-2.5 text-xs font-extrabold"
                        >
                          🛒 Tüccar Mira&apos;ya Geç
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              {/* Special NPC Recipe Teaching */}
              {selectedNpc.teachesRecipeIds.length > 0 && (
                <section className="rounded-lg border border-[#c2410c]/80 bg-[#24130b] p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold tracking-wide text-[#fdba74]">
                      {selectedNpc.id === 'alchemist'
                        ? 'Simya İksir Eğitimi (Özel Tarif)'
                        : 'Usta Demircilik Eğitimi (Özel Tarif)'}
                    </h4>
                    <span className="font-mono text-xs text-[#fed7aa]">Ücretsiz</span>
                  </div>
                  <div className="space-y-2">
                    {selectedNpc.teachesRecipeIds.map((recipeId) => {
                      const recipe = getRecipeById(recipeId);
                      const outputDef = recipe ? getItemById(recipe.outputItemId) : undefined;
                      const learned = selectedNpc.learnedRecipeIds.includes(recipeId);
                      return (
                        <div
                          key={recipeId}
                          className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-[#4a2614] bg-[#180d08] px-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-extrabold text-[#fef08a]">
                              {outputDef?.name ?? recipeId}
                            </div>
                            <div className="mt-0.5 text-xs text-[#d6b69d]">
                              {outputDef?.description ??
                                'Demir Örs istasyonunda üretilebilen özel aksesuar tarifi.'}
                            </div>
                          </div>
                          <button
                            type="button"
                            tabIndex={-1}
                            data-testid={`npc-learn-${recipeId}`}
                            disabled={learned}
                            onClick={(event) =>
                              handleLearnRecipe(selectedNpc.id, recipeId, event)
                            }
                            className={`shrink-0 rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                              learned
                                ? 'cursor-default border-[#166534] bg-[#0f291c] text-[#86efac]'
                                : 'cursor-pointer border-[#f2b749] bg-[#9a3412] text-white hover:bg-[#c2410c]'
                            }`}
                          >
                            {learned ? 'Öğrenildi ✓' : 'Tarifi Öğren'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {activeTab === 'shop' && selectedNpc && (
            <div className="space-y-3.5">
              {!selectedNpc.hasShop ? (
                <div className="rpg-subpanel p-5 text-center">
                  <p className="text-sm font-bold text-[#e7eef8]">
                    {selectedNpc.name} bir dükkân işletmiyor.
                  </p>
                  <p className="mt-1.5 text-xs text-[#9fb2cf]">
                    Alım-satım yapmak için Mira (Tüccar) veya Borin (Demirci) karakterini seç.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(event) => handleSelectNpc('merchant', event)}
                      className="rpg-btn-gold cursor-pointer px-3.5 py-2 text-xs font-bold"
                    >
                      Mira · Tüccar&apos;a Geç
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(event) => handleSelectNpc('blacksmith', event)}
                      className="rpg-btn cursor-pointer px-3.5 py-2 text-xs font-bold text-[#fdba74]"
                    >
                      Borin · Demirci&apos;ye Geç
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rpg-subpanel flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-extrabold"
                        style={{ color: selectedNpc.accentHex }}
                      >
                        {selectedNpc.name} Dükkânı
                      </span>
                      <span className="text-[#9fb2cf]">
                        · Geri alım %55 / %40
                      </span>
                    </div>
                    <span
                      data-testid="shop-restock-day"
                      className="font-mono text-xs text-[#7dd3fc]"
                    >
                      Yenileme: {npcs.lastRestockDay}. Gün
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                    {/* Buy Column */}
                    <section className="rpg-subpanel flex flex-col overflow-hidden">
                      <div className="border-b border-[#22324d] bg-[#111c32] px-3.5 py-2.5 text-xs font-extrabold text-[#fde68a]">
                        Satın Al
                      </div>
                      <div className="divide-y divide-[#1a2740]">
                        {selectedNpc.shopStock.map((entry) => {
                          const itemDef = getItemById(entry.itemId);
                          if (!itemDef) {
                            return null;
                          }
                          const iconUrl = assetRegistry.getIconDataUrl(itemDef.iconKey);
                          const canBuy1 =
                            entry.unlocked &&
                            entry.remainingStock >= 1 &&
                            wallet.copper >= entry.priceCopper;
                          const canBuy5 =
                            entry.unlocked &&
                            itemDef.stackLimit >= 5 &&
                            entry.remainingStock >= 5 &&
                            wallet.copper >= entry.priceCopper * 5;

                          return (
                            <div
                              key={entry.itemId}
                              data-testid={`shop-offer-${entry.itemId}`}
                              data-remaining={entry.remainingStock}
                              data-price={entry.priceCopper}
                              className="flex items-center justify-between gap-2 px-3 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <div className="rpg-slot flex h-9 w-9 shrink-0 items-center justify-center">
                                  {iconUrl && (
                                    <img
                                      src={iconUrl}
                                      alt={itemDef.name}
                                      width={24}
                                      height={24}
                                      draggable={false}
                                      onError={(e) =>
                                        assetRegistry.handleIconImgError(
                                          itemDef.iconKey,
                                          e.currentTarget
                                        )
                                      }
                                      className="pixel-icon h-6 w-6 object-contain"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className="truncate text-xs font-bold"
                                      style={{ color: getRarityColor(itemDef.baseRarity) }}
                                    >
                                      {itemDef.name}
                                    </span>
                                    {entry.isHappinessBonus && (
                                      <span className="shrink-0 rounded border border-[#34d399]/70 bg-[#0d2c24] px-1.5 font-mono text-xs font-bold text-[#6ee7b7]">
                                        ⭐
                                      </span>
                                    )}
                                  </div>
                                  {entry.unlocked ? (
                                    <div className="font-mono text-xs tabular-nums text-[#9fb2cf]">
                                      {entry.basePriceCopper !== undefined &&
                                      entry.basePriceCopper !== entry.priceCopper ? (
                                        <>
                                          <span className="mr-1 text-[#64748b] line-through">
                                            {formatCopperCoins(entry.basePriceCopper)}
                                          </span>
                                          <span
                                            className={
                                              entry.priceCopper < entry.basePriceCopper
                                                ? 'font-bold text-[#4ade80]'
                                                : 'font-bold text-[#fca5a5]'
                                            }
                                          >
                                            {formatCopperCoins(entry.priceCopper)}
                                          </span>
                                        </>
                                      ) : (
                                        formatCopperCoins(entry.priceCopper)
                                      )}{' '}
                                      ·{' '}
                                      <span
                                        className={
                                          entry.remainingStock > 0
                                            ? 'text-[#6ee7b7]'
                                            : 'text-[#f87171]'
                                        }
                                      >
                                        {entry.remainingStock}/{entry.maxStock}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-[#fca5a5]">
                                      Kilitli · {entry.unlockHint}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  data-testid={`shop-buy-${entry.itemId}-1`}
                                  disabled={!canBuy1}
                                  onClick={(event) =>
                                    handleBuyItem(selectedNpc.id, entry.itemId, 1, event)
                                  }
                                  className={`rounded border px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap ${
                                    canBuy1
                                      ? 'cursor-pointer border-[#2c7a6e] bg-[#133336] text-[#a7f3d0] hover:border-[#34d399]'
                                      : 'cursor-not-allowed border-[#24324a] bg-[#111929] text-[#5e7191]'
                                  }`}
                                >
                                  1 Al
                                </button>
                                {itemDef.stackLimit >= 5 && (
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    data-testid={`shop-buy-${entry.itemId}-5`}
                                    disabled={!canBuy5}
                                    onClick={(event) =>
                                      handleBuyItem(selectedNpc.id, entry.itemId, 5, event)
                                    }
                                    className={`rounded border px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap ${
                                      canBuy5
                                        ? 'cursor-pointer border-[#ca8a04] bg-[#2a210c] text-[#fde68a] hover:border-[#facc15]'
                                        : 'cursor-not-allowed border-[#24324a] bg-[#111929] text-[#5e7191]'
                                    }`}
                                  >
                                    5 Al
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Sell Column */}
                    <section className="rpg-subpanel flex flex-col overflow-hidden">
                      <div className="border-b border-[#22324d] bg-[#111c32] px-3.5 py-2.5 text-xs font-extrabold text-[#7dd3fc]">
                        Eşya Sat ({sellableSlots.length})
                      </div>
                      {sellableSlots.length === 0 ? (
                        <div className="p-5 text-center text-xs text-[#8da3c4]">
                          Envanterinde satılabilecek eşya bulunmuyor.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#1a2740]">
                          {sellableSlots.map(({ container, slotIndex, slot }) => {
                            const itemDef = getItemById(slot.itemId);
                            if (!itemDef) {
                              return null;
                            }
                            const iconUrl = assetRegistry.getIconDataUrl(itemDef.iconKey);
                            const sellCheck = canSellItemToNpc(itemDef);
                            const unitBuyback = getNpcBuybackPrice(
                              itemDef,
                              selectedNpc.id,
                              selectedNpc.happiness?.sellMultiplier ?? 1,
                              selectedNpc.happiness?.priceMultiplier ?? 1
                            );

                            return (
                              <div
                                key={`${container}-${slotIndex}`}
                                data-testid={`shop-sell-row-${slot.itemId}`}
                                data-buyback={unitBuyback}
                                className="flex items-center justify-between gap-2 px-3 py-2.5"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <div className="rpg-slot flex h-9 w-9 shrink-0 items-center justify-center">
                                    {iconUrl && (
                                      <img
                                        src={iconUrl}
                                        alt={itemDef.name}
                                        width={24}
                                        height={24}
                                        draggable={false}
                                        onError={(e) =>
                                          assetRegistry.handleIconImgError(
                                            itemDef.iconKey,
                                            e.currentTarget
                                          )
                                        }
                                        className="pixel-icon h-6 w-6 object-contain"
                                      />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      className="truncate text-xs font-bold"
                                      style={{ color: getRarityColor(slot.rarity) }}
                                    >
                                      {itemDef.name}{' '}
                                      {slot.count > 1 && (
                                        <span className="font-mono text-xs text-[#9fb2cf]">
                                          ×{slot.count}
                                        </span>
                                      )}
                                    </div>
                                    {sellCheck.allowed ? (
                                      <div className="font-mono text-xs tabular-nums text-[#86efac]">
                                        +{formatCopperCoins(unitBuyback)}
                                      </div>
                                    ) : (
                                      <div className="text-xs text-[#fca5a5]">
                                        {sellCheck.reason}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {sellCheck.allowed ? (
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                      type="button"
                                      tabIndex={-1}
                                      data-testid={`shop-sell-${slot.itemId}-1`}
                                      onClick={(event) =>
                                        handleSellSlot(
                                          selectedNpc.id,
                                          container,
                                          slotIndex,
                                          1,
                                          event
                                        )
                                      }
                                      className="cursor-pointer rounded border border-[#0284c7] bg-[#0e263d] px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap text-[#bae6fd] hover:border-[#38bdf8]"
                                    >
                                      1 Sat
                                    </button>
                                    {slot.count > 1 && (
                                      <button
                                        type="button"
                                        tabIndex={-1}
                                        data-testid={`shop-sell-${slot.itemId}-all`}
                                        onClick={(event) =>
                                          handleSellSlot(
                                            selectedNpc.id,
                                            container,
                                            slotIndex,
                                            slot.count,
                                            event
                                          )
                                        }
                                        className="cursor-pointer rounded border border-[#b45309] bg-[#2a1c10] px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap text-[#fde68a] hover:border-[#f59e0b]"
                                      >
                                        Tümü
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span
                                    data-testid={`shop-sell-locked-${slot.itemId}`}
                                    className="shrink-0 rounded border border-[#7f1d1d] bg-[#2a1215] px-2.5 py-1 font-mono text-xs font-bold text-[#fca5a5]"
                                  >
                                    Satılamaz
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'housing' && (
            <div className="space-y-4">
              <section className="rpg-subpanel flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-[#fde68a]">
                    {npcs.settlementTierLabel} ({npcs.housedCount}/{npcs.totalNpcCount} NPC)
                  </div>
                  <p className="mt-1 text-xs text-[#9fb2cf]">
                    {SETTLEMENT_TIER_NEXT_HINTS[npcs.settlementTier]}
                  </p>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="housing-check-btn"
                  onClick={handleCheckCurrentHouse}
                  className="rpg-btn-emerald cursor-pointer px-4 py-2 text-xs font-extrabold whitespace-nowrap"
                >
                  Bulunduğum Odayı Kontrol Et
                </button>
              </section>

              {npcs.lastHousingCheck && (
                <section
                  data-testid="housing-check-result"
                  data-valid={npcs.lastHousingCheck.valid ? 'true' : 'false'}
                  className={`rounded-lg border p-4 ${
                    npcs.lastHousingCheck.valid
                      ? 'border-[#16a34a] bg-[#0e261a]'
                      : 'border-[#b45309] bg-[#2a1a0c]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#f8fafc]">
                      {npcs.lastHousingCheck.valid
                        ? `✓ Geçerli Konut (${npcs.lastHousingCheck.area} karo · #${npcs.lastHousingCheck.roomId})`
                        : `✗ Konut Uygun Değil (${npcs.lastHousingCheck.area} karo)`}
                    </div>
                    <div className="flex flex-wrap gap-2 font-mono text-xs">
                      <span
                        className={
                          npcs.lastHousingCheck.hasWalls ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                        }
                      >
                        {npcs.lastHousingCheck.hasWalls ? '✓' : '✗'} Duvar
                      </span>
                      <span
                        className={
                          npcs.lastHousingCheck.hasDoor ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                        }
                      >
                        {npcs.lastHousingCheck.hasDoor ? '✓' : '✗'} Kapı
                      </span>
                      <span
                        className={
                          npcs.lastHousingCheck.hasLight ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                        }
                      >
                        {npcs.lastHousingCheck.hasLight ? '✓' : '✗'} Işık
                      </span>
                      <span
                        className={
                          npcs.lastHousingCheck.hasTable ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                        }
                      >
                        {npcs.lastHousingCheck.hasTable ? '✓' : '✗'} Masa
                      </span>
                      <span
                        className={
                          npcs.lastHousingCheck.hasChair ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                        }
                      >
                        {npcs.lastHousingCheck.hasChair ? '✓' : '✗'} Sandalye
                      </span>
                    </div>
                  </div>

                  {npcs.lastHousingCheck.missingReasons.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#fde68a]">
                      {npcs.lastHousingCheck.missingReasons.map((reason, idx) => (
                        <li key={idx}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              <section className="space-y-2.5">
                <div className="text-xs font-extrabold tracking-wider text-[#9fb2cf] uppercase">
                  Doğrulanmış Konutlar ({npcs.houses.length})
                </div>
                {npcs.houses.length === 0 ? (
                  <div className="rpg-subpanel p-4 text-xs leading-relaxed text-[#9fb2cf]">
                    Henüz doğrulanmış ev yok. 20–300 karoluk kapalı bir oda yap (duvar, Ahşap
                    Kapı, Meşale, Masa, Sandalye) ve içinde durup &ldquo;Bulunduğum Odayı Kontrol
                    Et&rdquo; düğmesine bas.
                  </div>
                ) : (
                  npcs.houses.map((house, index) => {
                    const occupant = house.assignedNpcId
                      ? npcs.npcs.find((n) => n.id === house.assignedNpcId)
                      : null;

                    return (
                      <div
                        key={house.roomId}
                        data-testid={`housing-room-${house.roomId}`}
                        className="rpg-subpanel flex flex-wrap items-center justify-between gap-3 p-3.5"
                      >
                        <div>
                          <div className="text-xs font-extrabold text-[#f8fafc]">
                            Konut #{index + 1}{' '}
                            <span className="font-mono text-xs font-normal text-[#8da3c4]">
                              ({house.area} karo · {house.homeTileX}, {house.homeTileY})
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-[#9fb2cf]">
                            Sakin:{' '}
                            {occupant ? (
                              <>
                                <span
                                  className="font-bold"
                                  style={{ color: occupant.accentHex }}
                                >
                                  {occupant.name}
                                </span>
                                {occupant.happiness && (
                                  <span
                                    className="ml-2 font-mono text-xs font-bold"
                                    style={{
                                      color: getHappinessTierColorHex(occupant.happiness.tier),
                                    }}
                                  >
                                    {getHappinessTierLabel(occupant.happiness.tier)} (
                                    {occupant.happiness.score})
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[#fde68a]">Boş</span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {npcs.npcs
                            .filter((npc) => !npc.isTemporaryVisitor)
                            .map((npc) => {
                              const isAssignedHere = house.assignedNpcId === npc.id;
                              return (
                                <button
                                  key={npc.id}
                                  type="button"
                                  tabIndex={-1}
                                  data-testid={`assign-${npc.id}-${index}`}
                                  disabled={!npc.eligible && !isAssignedHere}
                                  onClick={(event) =>
                                    isAssignedHere
                                      ? handleUnassignNpc(npc.id, event)
                                      : handleAssignNpc(npc.id, house.roomId, event)
                                  }
                                  title={npc.eligible ? npc.name : npc.arrivalHint}
                                  className={`rounded-md border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                                    isAssignedHere
                                      ? 'cursor-pointer border-[#16a34a] bg-[#0f2b1d] text-[#86efac]'
                                      : npc.eligible
                                        ? 'cursor-pointer border-[#3a4f73] bg-[#16233b] text-[#e2e8f0] hover:border-[#f2b749]'
                                        : 'cursor-not-allowed border-[#24324a] bg-[#0d1524] text-[#5e7191]'
                                  }`}
                                >
                                  {isAssignedHere
                                    ? `${npc.name.split(' · ')[0]} ✓`
                                    : `${npc.name.split(' · ')[0]} Ata`}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })
                )}
              </section>
            </div>
          )}

          {activeTab === 'reforge' && (
            <div data-testid="npc-reforge-panel" className="space-y-3.5">
              {!isBlacksmithSelected ? (
                <div className="rpg-subpanel p-5 text-center">
                  <p className="text-sm font-bold text-[#e7eef8]">
                    Ekipman Yeniden Dövme yalnızca Borin (Demirci) tarafından yapılır.
                  </p>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(event) => handleSelectNpc('blacksmith', event)}
                    className="rpg-btn-gold mt-3 cursor-pointer px-4 py-2 text-xs font-bold"
                  >
                    Borin · Demirci&apos;ye Geç
                  </button>
                </div>
              ) : (
                <>
                  {/* Blacksmithing Mastery Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f59e0b]/55 bg-[#20160a] px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-extrabold text-[#fde68a]">
                        ⚒ Demirci Borin — Yeniden Dövme
                      </div>
                      <div className="mt-0.5 text-xs text-[#d6b69d]">
                        +Yükseltme, Efsun ve takılı mücevherler korunur.
                      </div>
                    </div>
                    <div
                      data-testid="npc-blacksmithing-mastery"
                      className="shrink-0 rounded-md border border-[#f59e0b]/70 bg-[#140d06] px-2.5 py-1 text-right font-mono text-xs"
                    >
                      <div className="font-extrabold text-[#fbbf24]">
                        Demircilik Sv.{blacksmithLevel}
                      </div>
                    </div>
                  </div>

                  {reforgeableItems.length === 0 ? (
                    <div className="rpg-subpanel p-5 text-center text-xs text-[#9fb2cf]">
                      Yeniden dövülebilecek silah, alet, zırh veya aksesuar bulunmuyor.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[248px_1fr]">
                      {/* Equipment Selector List */}
                      <div className="rpg-subpanel flex max-h-[360px] flex-col gap-1.5 overflow-y-auto p-2.5">
                        <div className="px-1 text-xs font-bold text-[#9cb3d4]">
                          Ekipmanlar ({reforgeableItems.length})
                        </div>
                        {reforgeableItems.map((entry) => {
                          const key = reforgeRefKey(entry.ref);
                          const isSelected =
                            selectedReforgeEntry !== null &&
                            reforgeRefKey(selectedReforgeEntry.ref) === key;
                          const effRarity = getEffectiveEquipmentRarity(entry.slot, entry.item);
                          const socketable = isSocketableEquipment(entry.item);
                          const socketsCap = getEquipmentSocketCount(entry.item, entry.slot);
                          const gemsLen = entry.slot.socketedGems?.length ?? 0;
                          const qSpec = getQualitySpecForRarity(effRarity);
                          return (
                            <button
                              key={key}
                              type="button"
                              tabIndex={-1}
                              data-testid={`reforge-item-${key}`}
                              onClick={(event) => {
                                event.currentTarget.blur();
                                setSelectedReforgeKey(key);
                              }}
                              className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-left transition-colors ${
                                isSelected
                                  ? 'border-[#f59e0b] bg-[#241b0f]'
                                  : 'border-[#253652] bg-[#0c1424] hover:border-[#526c96]'
                              }`}
                            >
                              <ItemSlotCard
                                slot={entry.slot}
                                size="sm"
                                selected={isSelected}
                                nonInteractive
                              />
                              <div className="min-w-0 flex-1">
                                <div
                                  className="truncate text-xs font-extrabold"
                                  style={{ color: getRarityColor(effRarity) }}
                                >
                                  {entry.item.name}
                                  {entry.slot.upgradeLevel > 0 ? ` +${entry.slot.upgradeLevel}` : ''}
                                </div>
                                <div className="mt-0.5 flex items-center justify-between text-xs text-[#8da3c4]">
                                  <span className="truncate">{entry.locationLabel}</span>
                                  {socketable ? (
                                    <span className="font-mono text-[#7dd3fc]">
                                      💎 {gemsLen}/{socketsCap}
                                    </span>
                                  ) : (
                                    <span
                                      className="font-mono font-bold"
                                      style={{ color: qSpec.colorHex }}
                                    >
                                      {qSpec.label}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Selected Equipment Reforge Workbench */}
                      {selectedReforgeEntry && (() => {
                        const selSlot = selectedReforgeEntry.slot;
                        const selItem = selectedReforgeEntry.item;
                        const effRarity = getEffectiveEquipmentRarity(selSlot, selItem);
                        const scaled = getSlotScaledEquipmentStats(selSlot, selItem);
                        const existingGemsCount = selSlot.socketedGems?.length ?? 0;
                        const borinHappinessMult = selectedNpc?.happiness?.priceMultiplier ?? 1;
                        const cost = getReforgeCost(
                          selItem,
                          effRarity,
                          blacksmithLevel,
                          catalystPurity,
                          borinHappinessMult
                        );
                        const probs = getReforgeProbabilities(
                          blacksmithLevel,
                          catalystPurity,
                          existingGemsCount
                        );
                        const ingotDef = getItemById(cost.ingotItemId);
                        const ingotCounts = ingotCountsByPurity.get(cost.ingotItemId) ?? {
                          standard: 0,
                          pure: 0,
                          flawless: 0,
                        };
                        const totalIngots =
                          ingotCounts.standard + ingotCounts.pure + ingotCounts.flawless;
                        const neededPurityAvailable =
                          catalystPurity === 'flawless'
                            ? ingotCounts.flawless
                            : catalystPurity === 'pure'
                              ? ingotCounts.pure
                              : totalIngots;
                        const hasCopper = wallet.copper >= cost.copperCost;
                        const hasIngot = neededPurityAvailable >= cost.ingotCount;
                        const canReforge = hasCopper && hasIngot;

                        return (
                          <div className="rpg-subpanel flex flex-col gap-3 p-3.5">
                            {/* Current Item Summary */}
                            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-[#2f456b] bg-[#0a1324] p-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <ItemSlotCard slot={selSlot} size="lg" active nonInteractive />
                                <div className="min-w-0">
                                  <div
                                    data-testid="reforge-selected-title"
                                    className="truncate text-sm font-extrabold"
                                    style={{ color: getRarityColor(effRarity) }}
                                  >
                                    {selItem.name}
                                    {selSlot.upgradeLevel > 0 ? ` +${selSlot.upgradeLevel}` : ''}
                                  </div>
                                  <div
                                    data-testid="reforge-selected-quality"
                                    className="mt-0.5 text-xs font-bold"
                                    style={{ color: getRarityColor(effRarity) }}
                                  >
                                    ✦ {getEquipmentQualityBadgeText(effRarity, selItem, selSlot)}
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-2 font-mono text-xs text-[#cbd5e1]">
                                    {scaled.baseDamage > 0 && <span>⚔ {scaled.baseDamage}</span>}
                                    {scaled.pickaxePower > 0 && <span>⛏ %{scaled.pickaxePower}</span>}
                                    {scaled.axePower > 0 && <span>🪓 {scaled.axePower}</span>}
                                    {scaled.defense > 0 && <span>🛡 +{scaled.defense}</span>}
                                    {scaled.maxHealth > 0 && <span>❤ +{scaled.maxHealth}</span>}
                                    {scaled.maxMana > 0 && <span>✦ +{scaled.maxMana}</span>}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Catalyst Purity Selector */}
                            <div>
                              <div className="mb-1.5 text-xs font-bold text-[#9cb3d4]">
                                Katalizör ({ingotDef?.name ?? cost.ingotItemId})
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                {([
                                  {
                                    id: 'none' as const,
                                    label: 'Standart',
                                    count: totalIngots,
                                    color: '#cbd5e1',
                                    border: '#475569',
                                  },
                                  {
                                    id: 'pure' as const,
                                    label: '✦ Saf',
                                    count: ingotCounts.pure,
                                    color: '#67e8f9',
                                    border: '#22d3ee',
                                  },
                                  {
                                    id: 'flawless' as const,
                                    label: '★ Kusursuz',
                                    count: ingotCounts.flawless,
                                    color: '#fde047',
                                    border: '#f59e0b',
                                  },
                                ]).map((opt) => {
                                  const active = catalystPurity === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      tabIndex={-1}
                                      data-testid={`reforge-catalyst-${opt.id}`}
                                      onClick={(event) => {
                                        event.currentTarget.blur();
                                        setCatalystPurity(opt.id);
                                      }}
                                      style={{
                                        borderColor: active ? opt.border : '#253652',
                                        color: active ? opt.color : '#9fb2cf',
                                      }}
                                      className={`cursor-pointer rounded-md border px-2 py-2 text-center text-xs font-bold transition-colors ${
                                        active ? 'bg-[#1a2842]' : 'bg-[#0b1323] hover:bg-[#121e35]'
                                      }`}
                                    >
                                      <div>{opt.label}</div>
                                      <div className="font-mono text-xs opacity-85">
                                        {opt.count}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Probability Preview */}
                            <div>
                              <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#9cb3d4]">
                                <span>Kalite Olasılığı</span>
                                {existingGemsCount > 0 && (
                                  <span className="font-mono text-xs text-[#7dd3fc]">
                                    🔒 Min {existingGemsCount} Soket
                                  </span>
                                )}
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                                {ALL_QUALITY_TIERS.map((tier) => {
                                  const spec = QUALITY_TIER_SPECS[tier];
                                  const pct = probs[tier];
                                  return (
                                    <div
                                      key={tier}
                                      className="flex flex-col rounded-md border border-[#243656] bg-[#091223] p-2 text-center"
                                    >
                                      <span
                                        className="truncate text-xs font-bold"
                                        style={{ color: spec.colorHex }}
                                      >
                                        {spec.label}
                                      </span>
                                      <span className="font-mono text-xs font-extrabold text-white">
                                        %{pct.toFixed(0)}
                                      </span>
                                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#152238]">
                                        <div
                                          className="h-full rounded-full"
                                          style={{
                                            width: `${Math.min(100, pct)}%`,
                                            backgroundColor: spec.colorHex,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Cost Chips + Reforge Action Button */}
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div
                                className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                                  hasCopper
                                    ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                    : 'border-[#ef4444]/65 bg-[#2c1118]'
                                }`}
                              >
                                <span className="font-bold text-[#fde68a]">🪙 Ücret</span>
                                <span
                                  data-testid="reforge-copper-cost"
                                  className={`font-mono font-extrabold ${
                                    hasCopper ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {cost.preHappinessCopperCost !== undefined &&
                                    cost.preHappinessCopperCost !== cost.copperCost && (
                                    <span className="mr-1.5 text-xs font-normal text-[#64748b] line-through">
                                      {formatCopperCoins(cost.preHappinessCopperCost)}
                                    </span>
                                  )}
                                  {formatCopperCoins(cost.copperCost)}
                                </span>
                              </div>
                              <div
                                className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs ${
                                  hasIngot
                                    ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                    : 'border-[#ef4444]/65 bg-[#2c1118]'
                                }`}
                              >
                                <span className="truncate font-bold text-[#e2e8f0]">
                                  {catalystPurity === 'flawless'
                                    ? '★ '
                                    : catalystPurity === 'pure'
                                      ? '✦ '
                                      : ''}
                                  {ingotDef?.name ?? cost.ingotItemId}
                                </span>
                                <span
                                  className={`shrink-0 font-mono font-extrabold ${
                                    hasIngot ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {neededPurityAvailable}/{cost.ingotCount}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              tabIndex={-1}
                              data-testid="npc-reforge-btn"
                              disabled={!canReforge}
                              onClick={(event) => {
                                event.currentTarget.blur();
                                eventBus.emit('UI_COMMAND', {
                                  type: 'NPC_REFORGE_ITEM',
                                  targetRef: selectedReforgeEntry.ref,
                                  catalystPurity,
                                });
                              }}
                              className={`w-full rounded-md border-2 px-4 py-2.5 text-sm font-extrabold transition-colors ${
                                canReforge
                                  ? 'cursor-pointer border-[#fbbf24] bg-[#854d0e] text-[#fef9c3] hover:bg-[#a16207]'
                                  : 'cursor-not-allowed border-[#334155] bg-[#161f30] text-[#64748b]'
                              }`}
                            >
                              🔨 Yeniden Döv ({formatCopperCoins(cost.copperCost)} + {cost.ingotCount}×{' '}
                              {ingotDef?.name ?? cost.ingotItemId})
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </RpgModalShell>
  );
}
