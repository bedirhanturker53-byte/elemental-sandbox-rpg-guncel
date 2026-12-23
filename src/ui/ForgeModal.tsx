import { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { eventBus } from '../core/EventBus';
import { getEnchantById } from '../data/EnchantRegistry';
import {
  formatGemBonusSummary,
  getAllGems,
  getGemById,
  isGemId,
} from '../data/GemRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  CombatStateSnapshot,
  CraftingSnapshot,
  ForgeTab,
  GemId,
  HotbarSnapshot,
  InventorySnapshot,
  SlotRef,
} from '../data/types';
import {
  getEffectiveEquipmentRarity,
  getEquipmentQualityBadgeText,
  getSlotScaledEquipmentStats,
} from '../systems/itemQualityLogic';
import { getRarityVisualMeta, splitCopperBreakdown } from '../systems/uiLogic';
import {
  MAX_UPGRADE_LEVEL,
  canAffordUpgradeCounts,
  clampUpgradeLevel,
  collectForgeableItems,
  getMaxGemSockets,
  getUpgradeCost,
  getUpgradeStatBonus,
  normalizeSocketedGems,
} from '../systems/upgradeGemLogic';
import { PixelIcon } from './PixelIcon';
import { ItemSlotCard } from './components/ItemSlotCard';
import { RpgModalShell } from './components/RpgModalShell';

interface ForgeModalProps {
  readonly inventory: InventorySnapshot;
  readonly hotbar: HotbarSnapshot;
  readonly crafting: CraftingSnapshot;
  readonly combat: CombatStateSnapshot;
  readonly initialTab: ForgeTab;
  readonly onClose: () => void;
}

function slotRefKey(ref: SlotRef): string {
  if (ref.container === 'equipment') {
    return `equipment:${ref.slotKey}`;
  }
  if (ref.container === 'chest') {
    return `chest:${ref.chestKey}:${ref.index}`;
  }
  return `${ref.container}:${ref.index}`;
}

export function ForgeModal({
  inventory,
  hotbar,
  crafting,
  combat,
  initialTab,
  onClose,
}: ForgeModalProps) {
  const [activeTab, setActiveTab] = useState<ForgeTab>(initialTab);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const forgeableItems = useMemo(
    () => collectForgeableItems(hotbar.slots, inventory.main, inventory.equipment),
    [hotbar.slots, inventory.main, inventory.equipment]
  );

  useEffect(() => {
    if (forgeableItems.length === 0) {
      setSelectedKey(null);
      return;
    }
    const stillExists =
      selectedKey !== null &&
      forgeableItems.some((entry) => slotRefKey(entry.ref) === selectedKey);
    if (!stillExists) {
      setSelectedKey(slotRefKey(forgeableItems[0].ref));
    }
  }, [forgeableItems, selectedKey]);

  const selectedEntry = useMemo(
    () =>
      forgeableItems.find((entry) => slotRefKey(entry.ref) === selectedKey) ??
      forgeableItems[0] ??
      null,
    [forgeableItems, selectedKey]
  );

  const inventoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    const addSlots = (slots: readonly (typeof hotbar.slots[number])[]) => {
      for (const s of slots) {
        if (!s || s.count <= 0) continue;
        map.set(s.itemId, (map.get(s.itemId) ?? 0) + s.count);
      }
    };
    addSlots(hotbar.slots);
    addSlots(inventory.main);
    return map;
  }, [hotbar.slots, inventory.main]);

  const ownedGems = useMemo(() => {
    const all = getAllGems();
    return all.map((gem) => ({
      gem,
      count: inventoryCounts.get(gem.id) ?? 0,
    }));
  }, [inventoryCounts]);

  const hasJewelcrafterNearby = (crafting.nearbyStations.jewelcrafting_table ?? 0) > 0;
  const hasAncientForgeNearby = (crafting.nearbyStations.ancient_forge ?? 0) > 0;
  const stationReady =
    activeTab === 'gems' ? hasJewelcrafterNearby : hasAncientForgeNearby;

  const selectedSlot = selectedEntry?.slot ?? null;
  const selectedDef = selectedEntry?.item ?? null;
  const currentUpgradeLevel = selectedSlot ? clampUpgradeLevel(selectedSlot.upgradeLevel) : 0;
  const nextUpgradeLevel = Math.min(MAX_UPGRADE_LEVEL, currentUpgradeLevel + 1);
  const currentBonus = selectedDef ? getUpgradeStatBonus(selectedDef, currentUpgradeLevel) : null;
  const nextBonus = selectedDef ? getUpgradeStatBonus(selectedDef, nextUpgradeLevel) : null;
  const upgradeCost =
    selectedDef && currentUpgradeLevel < MAX_UPGRADE_LEVEL
      ? getUpgradeCost(selectedDef, currentUpgradeLevel)
      : null;

  const canAffordUpgrade = Boolean(
    upgradeCost &&
      canAffordUpgradeCounts(
        upgradeCost,
        combat.wallet,
        (itemId) => inventoryCounts.get(itemId) ?? 0
      )
  );

  const socketedGems = selectedSlot ? normalizeSocketedGems(selectedSlot.socketedGems) ?? [] : [];
  const maxSockets =
    selectedDef && selectedSlot ? getMaxGemSockets(selectedDef, selectedSlot) : 0;
  const selectedEffectiveRarity =
    selectedDef && selectedSlot ? getEffectiveEquipmentRarity(selectedSlot, selectedDef) : 'common';
  const selectedScaledStats =
    selectedDef && selectedSlot ? getSlotScaledEquipmentStats(selectedSlot, selectedDef) : null;
  const isWeaponSelected = selectedDef?.category === 'weapon';
  const walletCoins = splitCopperBreakdown(combat.wallet.copper);

  const handleSocketGem = (gemId: GemId) => {
    if (!selectedEntry || !hasJewelcrafterNearby || !isGemId(gemId)) return;
    soundEngine.playSfx('ui_click');
    eventBus.emit('UI_COMMAND', {
      type: 'FORGE_SOCKET_GEM',
      targetRef: selectedEntry.ref,
      gemId,
    });
  };

  const handleUnsocketGem = (gemIndex: number) => {
    if (!selectedEntry || !hasJewelcrafterNearby) return;
    soundEngine.playSfx('ui_click');
    eventBus.emit('UI_COMMAND', {
      type: 'FORGE_UNSOCKET_GEM',
      targetRef: selectedEntry.ref,
      gemIndex,
    });
  };

  const handleUpgrade = () => {
    if (!selectedEntry || !hasAncientForgeNearby || !canAffordUpgrade) return;
    soundEngine.playSfx('ui_click');
    eventBus.emit('UI_COMMAND', {
      type: 'FORGE_UPGRADE_ITEM',
      targetRef: selectedEntry.ref,
    });
  };

  const handleOpenGemRecipes = () => {
    soundEngine.playSfx('ui_click');
    eventBus.emit('UI_COMMAND', { type: 'FORGE_OPEN_GEM_RECIPES' });
  };

  return (
    <RpgModalShell
      open
      testId="forge-modal"
      closeBtnTestId="forge-close-btn"
      icon={<span className="text-base">{activeTab === 'gems' ? '💎' : '🔥'}</span>}
      title={activeTab === 'gems' ? 'Mücevher Tezgâhı & Soketleme' : 'Kadim Ocak & Ekipman Yükseltme'}
      subtitle="Ekipmanlarına Element Mücevheri Tak veya +5 Seviyeye Kadar Güçlendir"
      accentHex={activeTab === 'gems' ? '#38bdf8' : '#fbbf24'}
      maxWidthClass="max-w-5xl"
      onClose={onClose}
      headerRight={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center border border-[#2f456b] bg-[#091223] p-0.5">
            <button
              type="button"
              data-testid="forge-tab-gems"
              onClick={() => setActiveTab('gems')}
              className={`cursor-pointer px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                activeTab === 'gems'
                  ? 'bg-[#0e3a5c] text-[#7dd3fc]'
                  : 'text-[#9ab1d1] hover:text-white'
              }`}
            >
              💎 Mücevher
            </button>
            <button
              type="button"
              data-testid="forge-tab-upgrade"
              onClick={() => setActiveTab('upgrade')}
              className={`cursor-pointer px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                activeTab === 'upgrade'
                  ? 'bg-[#4b310a] text-[#fde68a]'
                  : 'text-[#9ab1d1] hover:text-white'
              }`}
            >
              🔥 Yükseltme (+1..+5)
            </button>
          </div>
          <span
            data-testid="forge-station-status"
            className={`border px-2 py-1 text-[10px] font-bold ${
              stationReady
                ? 'border-[#34d399]/70 bg-[#0d2f26] text-[#86efac]'
                : 'border-[#f59e0b]/70 bg-[#362309] text-[#fde68a]'
            }`}
          >
            {activeTab === 'gems'
              ? hasJewelcrafterNearby
                ? '✓ Mücevher Tezgâhı Yakında'
                : '⚠ Mücevher Tezgâhı Gerekli'
              : hasAncientForgeNearby
                ? '✓ Kadim Ocak Yakında'
                : '⚠ Kadim Ocak Gerekli'}
          </span>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <div className="flex items-center gap-2 border border-[#2d4062] bg-[#091122] px-2 py-0.5">
              <span className="font-bold text-[#fbbf24]">{walletCoins.gold}A</span>
              <span className="font-bold text-[#cbd5e1]">{walletCoins.silver}G</span>
              <span className="font-bold text-[#d97706]">{walletCoins.copper}B</span>
            </div>
            <div className="flex items-center gap-1 border border-[#7c3aed]/60 bg-[#1a1030] px-2 py-0.5 font-bold text-[#d8b4fe]">
              <span>◆</span>
              <span>{combat.wallet.ancientTokens} Kadim Jeton</span>
            </div>
          </div>
          <span className="font-mono text-[10px] text-[#7c95ba]">
            Yükseltme &amp; Mücevher %100 Güvenlidir · Esc: Kapat
          </span>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-[296px_1fr]">
        {/* LEFT COLUMN: Forgeable Items List */}
        <section
          data-testid="forge-item-list"
          className="rpg-subpanel flex flex-col gap-2 p-2.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#f2b749]">
              İşlenebilir Ekipmanlar
            </h3>
            <span className="font-mono text-[10px] text-[#8ba5c9]">
              {forgeableItems.length} Eşya
            </span>
          </div>

          <div className="rpg-scroll flex max-h-[340px] flex-col gap-1.5 overflow-y-auto pr-0.5 sm:max-h-[440px]">
            {forgeableItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7c95ba]">
                Envanterinde işlenebilir silah, zırh veya aksesuar bulunamadı.
              </div>
            ) : (
              forgeableItems.map((entry) => {
                const key = slotRefKey(entry.ref);
                const isSelected = selectedEntry && slotRefKey(selectedEntry.ref) === key;
                const rarity = getRarityVisualMeta(entry.slot.rarity);
                const gemsCount = entry.slot.socketedGems?.length ?? 0;
                const socketsCap = getMaxGemSockets(entry.item, entry.slot.rarity);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    style={{
                      borderColor: isSelected
                        ? activeTab === 'gems'
                          ? '#38bdf8'
                          : '#fbbf24'
                        : '#253856',
                    }}
                    className={`flex cursor-pointer items-center gap-2 border p-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#172846]'
                        : 'bg-[#0a1324] hover:border-[#4b6796] hover:bg-[#101c34]'
                    }`}
                  >
                    <ItemSlotCard
                      slot={entry.slot}
                      size="sm"
                      selected={Boolean(isSelected)}
                      nonInteractive
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span
                          className="truncate text-xs font-extrabold"
                          style={{ color: rarity.textHex }}
                        >
                          {entry.item.name}
                        </span>
                        {entry.slot.upgradeLevel > 0 && (
                          <span className="font-mono text-[10px] font-extrabold text-[#fde68a]">
                            +{entry.slot.upgradeLevel}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[9.5px] text-[#8ba5c9]">
                        <span className="truncate">{entry.locationLabel}</span>
                        <span className="font-mono text-[#7dd3fc]">
                          💎 {gemsCount}/{socketsCap}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Selected Equipment Workbench */}
        <section className="rpg-subpanel flex flex-col gap-3 p-3">
          {selectedEntry && selectedSlot && selectedDef ? (
            <>
              {/* Selected Item Hero Card */}
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2f456b] bg-[#0b1529] p-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ItemSlotCard slot={selectedSlot} size="lg" active nonInteractive />
                  <div className="min-w-0">
                    <h3
                      data-testid="forge-selected-title"
                      className="truncate text-sm font-extrabold"
                      style={{ color: getRarityVisualMeta(selectedEffectiveRarity).textHex }}
                    >
                      {selectedDef.name}
                      {currentUpgradeLevel > 0 ? ` +${currentUpgradeLevel}` : ''}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-[#9cb3d4]">
                      <span>{selectedEntry.locationLabel}</span>
                      <span>•</span>
                      <span style={{ color: getRarityVisualMeta(selectedEffectiveRarity).textHex }}>
                        {getEquipmentQualityBadgeText(
                          selectedEffectiveRarity,
                          selectedDef,
                          selectedSlot
                        )}
                      </span>
                      {selectedSlot.enchantId && (
                        <>
                          <span>•</span>
                          <span className="font-bold text-[#d8b4fe]">
                            ✦ {getEnchantById(selectedSlot.enchantId)?.name}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {activeTab === 'gems' && (
                  <button
                    type="button"
                    onClick={handleOpenGemRecipes}
                    className="rpg-btn cursor-pointer px-2.5 py-1 text-[10.5px] font-bold text-[#7dd3fc]"
                  >
                    ⚒ Mücevher Tarifleri
                  </button>
                )}
              </div>

              {/* TAB 1: GEM SOCKETING */}
              {activeTab === 'gems' && (
                <div data-testid="forge-gems-panel" className="flex flex-col gap-3">
                  {/* Installed Sockets */}
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#7dd3fc]">
                      Takılı Mücevher Soketleri ({socketedGems.length}/{maxSockets})
                    </div>
                    {maxSockets === 0 ? (
                      <div
                        data-testid="forge-zero-sockets-hint"
                        className="border border-[#f59e0b]/70 bg-[#2a1c08] px-3 py-2.5 text-xs font-semibold text-[#fde68a]"
                      >
                        🔨 0 Soket — Demirci&apos;de Yeniden Döverek Soket Açabilirsin (Sıradışı: 1 · Nadir: 2 · Epik: 3 · Efsanevi: 4 Soket)
                      </div>
                    ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {Array.from({ length: maxSockets }).map((_, idx) => {
                        const gemId = socketedGems[idx];
                        const gem = gemId ? getGemById(gemId) : undefined;
                        return (
                          <div
                            key={`socket-${idx}`}
                            style={{
                              borderColor: gem ? `${gem.colorHex}85` : '#283c5e',
                            }}
                            className="flex items-center justify-between gap-2 border bg-[#091223] p-2"
                          >
                            {gem ? (
                              <>
                                <div className="flex min-w-0 items-center gap-2">
                                  <div
                                    className="flex h-8 w-8 shrink-0 items-center justify-center border bg-[#070e1c]"
                                    style={{ borderColor: gem.colorHex }}
                                  >
                                    <PixelIcon
                                      iconKey={gem.iconKey}
                                      size={22}
                                      alt={gem.name}
                                      className="pixel-icon"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      className="truncate text-xs font-extrabold"
                                      style={{ color: gem.colorHex }}
                                    >
                                      {gem.name}
                                    </div>
                                    <div className="truncate text-[10px] text-[#bfd0e8]">
                                      {formatGemBonusSummary(
                                        gem,
                                        isWeaponSelected ? 'weapon' : 'armor'
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={!hasJewelcrafterNearby}
                                  onClick={() => handleUnsocketGem(idx)}
                                  className="rpg-btn shrink-0 cursor-pointer px-2 py-1 text-[10px] font-bold text-[#fca5a5] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  Çıkar
                                </button>
                              </>
                            ) : (
                              <div className="flex items-center gap-2 py-1 text-[11px] text-[#6d85aa]">
                                <span className="flex h-7 w-7 items-center justify-center border border-dashed border-[#344c72] text-xs">
                                  ◇
                                </span>
                                <span>Boş Soket #{idx + 1}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </div>

                  {/* Available Gems to Socket */}
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#9cb3d4]">
                      Element Mücevherleri (Çantandaki Taşlar)
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {ownedGems.map(({ gem, count }) => {
                        const canSocket =
                          hasJewelcrafterNearby &&
                          count > 0 &&
                          socketedGems.length < maxSockets;
                        return (
                          <div
                            key={gem.id}
                            style={{ borderColor: count > 0 ? `${gem.colorHex}75` : '#20314d' }}
                            className={`flex items-center justify-between gap-2 border p-2 ${
                              count > 0 ? 'bg-[#0b1629]' : 'bg-[#08101f] opacity-55'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div
                                className="flex h-8 w-8 shrink-0 items-center justify-center border bg-[#070e1c]"
                                style={{ borderColor: gem.colorHex }}
                              >
                                <PixelIcon
                                  iconKey={gem.iconKey}
                                  size={22}
                                  alt={gem.name}
                                  className="pixel-icon"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="truncate text-xs font-extrabold"
                                    style={{ color: gem.colorHex }}
                                  >
                                    {gem.name}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-[#e2e8f0]">
                                    ×{count}
                                  </span>
                                </div>
                                <div className="truncate text-[10px] text-[#a9bedb]">
                                  {formatGemBonusSummary(
                                    gem,
                                    isWeaponSelected ? 'weapon' : 'armor'
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={!canSocket}
                              onClick={() => handleSocketGem(gem.id)}
                              className="rpg-btn-emerald shrink-0 cursor-pointer px-2 py-1 text-[10.5px] font-extrabold disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b]"
                            >
                              Tak
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ANCIENT FORGE UPGRADE (+1..+5) */}
              {activeTab === 'upgrade' && (
                <div data-testid="forge-upgrade-panel" className="flex flex-col gap-3">
                  {currentUpgradeLevel >= MAX_UPGRADE_LEVEL ? (
                    <div className="border-2 border-[#fbbf24] bg-[#2f2008] p-4 text-center">
                      <div className="text-sm font-extrabold text-[#fef08a]">
                        ★ MAKSİMUM SEVİYE (+{MAX_UPGRADE_LEVEL})
                      </div>
                      <p className="mt-1 text-xs text-[#fde68a]">
                        Bu ekipman Kadim Ocak&apos;ta ulaşabileceği en yüksek güce erişti!
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Current -> Next Stat Comparison */}
                      <div className="border border-[#f59e0b]/45 bg-[#12192b] p-2.5">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-extrabold">
                          <span className="text-[#cbd5e1]">
                            Seviye +{currentUpgradeLevel} →{' '}
                            <span className="text-[#fde68a]">+{nextUpgradeLevel}</span>
                          </span>
                          <span className="font-mono text-[10px] text-[#4ade80]">
                            %100 Başarı Oranı
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          {isWeaponSelected && selectedScaledStats && selectedScaledStats.baseDamage > 0 && (
                            <div className="flex items-center justify-between border border-[#243656] bg-[#0a1324] px-2 py-1">
                              <span className="text-[#fca5a5]">⚔ Hasar</span>
                              <span className="font-mono font-bold text-white">
                                {selectedScaledStats.baseDamage + (currentBonus?.damageBonus ?? 0)} →{' '}
                                <span className="text-[#4ade80]">
                                  {selectedScaledStats.baseDamage + (nextBonus?.damageBonus ?? 0)}
                                </span>
                              </span>
                            </div>
                          )}
                          {!isWeaponSelected && selectedScaledStats && (
                            <>
                              <div className="flex items-center justify-between border border-[#243656] bg-[#0a1324] px-2 py-1">
                                <span className="text-[#93c5fd]">🛡 Savunma</span>
                                <span className="font-mono font-bold text-white">
                                  {selectedScaledStats.defense +
                                    (currentBonus?.defenseBonus ?? 0)}{' '}
                                  →{' '}
                                  <span className="text-[#4ade80]">
                                    {selectedScaledStats.defense +
                                      (nextBonus?.defenseBonus ?? 0)}
                                  </span>
                                </span>
                              </div>
                              <div className="flex items-center justify-between border border-[#243656] bg-[#0a1324] px-2 py-1">
                                <span className="text-[#4ade80]">❤ Maks Can</span>
                                <span className="font-mono font-bold text-white">
                                  {selectedScaledStats.maxHealth +
                                    (currentBonus?.maxHealthBonus ?? 0)}{' '}
                                  →{' '}
                                  <span className="text-[#4ade80]">
                                    {selectedScaledStats.maxHealth +
                                      (nextBonus?.maxHealthBonus ?? 0)}
                                  </span>
                                </span>
                              </div>
                              {(nextBonus?.maxManaBonus ?? 0) > 0 && (
                                <div className="flex items-center justify-between border border-[#243656] bg-[#0a1324] px-2 py-1">
                                  <span className="text-[#60a5fa]">✦ Maks Mana</span>
                                  <span className="font-mono font-bold text-white">
                                    {selectedScaledStats.maxMana +
                                      (currentBonus?.maxManaBonus ?? 0)}{' '}
                                    →{' '}
                                    <span className="text-[#4ade80]">
                                      {selectedScaledStats.maxMana +
                                        (nextBonus?.maxManaBonus ?? 0)}
                                    </span>
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Upgrade Material & Currency Chips */}
                      {upgradeCost && (
                        <div>
                          <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#9cb3d4]">
                            Yükseltme Maliyeti (+{upgradeCost.nextLevel})
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            <div
                              className={`flex items-center justify-between border px-2 py-1.5 text-[11px] ${
                                combat.wallet.copper >= upgradeCost.copperCost
                                  ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                  : 'border-[#ef4444]/65 bg-[#2c1118]'
                              }`}
                            >
                              <span className="font-semibold text-[#fde68a]">🪙 Bakır</span>
                              <span
                                className={`font-mono font-extrabold ${
                                  combat.wallet.copper >= upgradeCost.copperCost
                                    ? 'text-[#4ade80]'
                                    : 'text-[#fca5a5]'
                                }`}
                              >
                                {combat.wallet.copper}/{upgradeCost.copperCost}
                              </span>
                            </div>

                            {upgradeCost.ancientTokensCost > 0 && (
                              <div
                                className={`flex items-center justify-between border px-2 py-1.5 text-[11px] ${
                                  combat.wallet.ancientTokens >= upgradeCost.ancientTokensCost
                                    ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                    : 'border-[#ef4444]/65 bg-[#2c1118]'
                                }`}
                              >
                                <span className="font-semibold text-[#d8b4fe]">◆ Kadim Jeton</span>
                                <span
                                  className={`font-mono font-extrabold ${
                                    combat.wallet.ancientTokens >= upgradeCost.ancientTokensCost
                                      ? 'text-[#4ade80]'
                                      : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {combat.wallet.ancientTokens}/{upgradeCost.ancientTokensCost}
                                </span>
                              </div>
                            )}

                            {upgradeCost.materials.map((mat) => {
                              const matDef = getItemById(mat.itemId);
                              const have = inventoryCounts.get(mat.itemId) ?? 0;
                              const enough = have >= mat.count;
                              return (
                                <div
                                  key={mat.itemId}
                                  className={`flex items-center justify-between gap-2 border px-2 py-1.5 text-[11px] ${
                                    enough
                                      ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                      : 'border-[#ef4444]/65 bg-[#2c1118]'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    {matDef && (
                                      <PixelIcon
                                        iconKey={matDef.iconKey}
                                        size={18}
                                        alt={matDef.name}
                                        className="pixel-icon shrink-0"
                                      />
                                    )}
                                    <span className="truncate font-semibold text-[#e6eefb]">
                                      {matDef?.name ?? mat.itemId}
                                    </span>
                                  </div>
                                  <span
                                    className={`shrink-0 font-mono font-extrabold ${
                                      enough ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                                    }`}
                                  >
                                    {have}/{mat.count}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Upgrade CTA */}
                      <button
                        type="button"
                        data-testid="forge-upgrade-btn"
                        disabled={!hasAncientForgeNearby || !canAffordUpgrade}
                        onClick={handleUpgrade}
                        className="rpg-btn-gold mt-1 w-full cursor-pointer py-2.5 text-xs font-extrabold uppercase tracking-wider disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b] disabled:opacity-70"
                      >
                        🔥 +{nextUpgradeLevel} Seviyeye Yükselt
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-[#7c95ba]">
              İşlemek için soldan bir ekipman seç.
            </div>
          )}
        </section>
      </div>
    </RpgModalShell>
  );
}
