import { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../audio/SoundEngine';
import { eventBus } from '../core/EventBus';
import { getEnchantById, getEnchantsForTargetKind } from '../data/EnchantRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  EnchantId,
  InventorySlot,
  InventorySnapshot,
  SlotRef,
  WalletData,
} from '../data/types';
import { getItemEnchantTargetKind } from '../systems/enchantLogic';
import { EQUIPMENT_SLOT_KEYS, EQUIPMENT_SLOT_LABELS } from '../systems/InventorySystem';
import { getRarityVisualMeta, splitCopperBreakdown } from '../systems/uiLogic';
import { PixelIcon } from './PixelIcon';
import { ItemSlotCard } from './components/ItemSlotCard';
import { RpgModalShell } from './components/RpgModalShell';

interface EnchantModalProps {
  readonly isOpen: boolean;
  readonly inventory: InventorySnapshot;
  readonly wallet: WalletData;
  readonly onClose: () => void;
}

interface EnchantableEntry {
  readonly key: string;
  readonly ref: SlotRef;
  readonly slot: InventorySlot;
  readonly locationLabel: string;
}

function countInventoryItem(inventory: InventorySnapshot, itemId: string): number {
  let total = 0;
  for (const s of inventory.hotbar) {
    if (s && s.itemId === itemId) total += s.count;
  }
  for (const s of inventory.main) {
    if (s && s.itemId === itemId) total += s.count;
  }
  return total;
}

export function EnchantModal({
  isOpen,
  inventory,
  wallet,
  onClose,
}: EnchantModalProps) {
  const entries = useMemo<EnchantableEntry[]>(() => {
    const list: EnchantableEntry[] = [];
    for (const eqKey of EQUIPMENT_SLOT_KEYS) {
      const slot = inventory.equipment[eqKey];
      if (!slot) continue;
      const def = getItemById(slot.itemId);
      if (!def || !getItemEnchantTargetKind(def)) continue;
      list.push({
        key: `equipment:${eqKey}`,
        ref: { container: 'equipment', slotKey: eqKey },
        slot,
        locationLabel: `Kuşanılı (${EQUIPMENT_SLOT_LABELS[eqKey]})`,
      });
    }
    inventory.hotbar.forEach((slot, index) => {
      if (!slot) return;
      const def = getItemById(slot.itemId);
      if (!def || !getItemEnchantTargetKind(def)) return;
      list.push({
        key: `hotbar:${index}`,
        ref: { container: 'hotbar', index },
        slot,
        locationLabel: `Hotbar ${index === 9 ? '0' : index + 1}`,
      });
    });
    inventory.main.forEach((slot, index) => {
      if (!slot) return;
      const def = getItemById(slot.itemId);
      if (!def || !getItemEnchantTargetKind(def)) return;
      list.push({
        key: `main:${index}`,
        ref: { container: 'main', index },
        slot,
        locationLabel: `Çanta #${index + 1}`,
      });
    });
    return list;
  }, [inventory]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedEnchantId, setSelectedEnchantId] = useState<EnchantId | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (!selectedKey || !entries.some((e) => e.key === selectedKey)) {
      setSelectedKey(entries[0]?.key ?? null);
    }
  }, [isOpen, entries, selectedKey]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.key === selectedKey) ?? entries[0] ?? null,
    [entries, selectedKey]
  );

  const selectedDef = selectedEntry ? getItemById(selectedEntry.slot.itemId) : undefined;
  const targetKind = selectedDef ? getItemEnchantTargetKind(selectedDef) : null;
  const availableEnchants = useMemo(
    () => (targetKind ? getEnchantsForTargetKind(targetKind) : []),
    [targetKind]
  );

  useEffect(() => {
    if (availableEnchants.length === 0) {
      setSelectedEnchantId(null);
      return;
    }
    if (!selectedEnchantId || !availableEnchants.some((e) => e.id === selectedEnchantId)) {
      setSelectedEnchantId(availableEnchants[0].id);
    }
  }, [availableEnchants, selectedEnchantId]);

  if (!isOpen) {
    return null;
  }

  const chosenEnchant = selectedEnchantId ? getEnchantById(selectedEnchantId) : undefined;
  const currentEnchant = selectedEntry?.slot.enchantId
    ? getEnchantById(selectedEntry.slot.enchantId)
    : undefined;
  const walletCoins = splitCopperBreakdown(wallet.copper);

  const canAffordChosen = Boolean(
    chosenEnchant &&
      selectedEntry &&
      selectedEntry.slot.enchantId !== chosenEnchant.id &&
      wallet.copper >= chosenEnchant.copperCost &&
      chosenEnchant.ingredients.every(
        (ing) => countInventoryItem(inventory, ing.itemId) >= ing.count
      )
  );

  const handleApply = () => {
    if (!selectedEntry || !chosenEnchant || !canAffordChosen) {
      return;
    }
    soundEngine.playSfx('ui_click');
    eventBus.emit('UI_COMMAND', {
      type: 'ENCHANT_APPLY',
      targetRef: selectedEntry.ref,
      enchantId: chosenEnchant.id,
    });
  };

  return (
    <RpgModalShell
      open={isOpen}
      testId="enchant-modal"
      closeBtnTestId="enchant-close-btn"
      icon={<span className="text-base text-[#d8b4fe]">✦</span>}
      title="Efsun Masası"
      subtitle="Silah, Zırh ve Aksesuarlara Kalıcı Kadim Efsunlar İşle"
      accentHex="#c084fc"
      maxWidthClass="max-w-4xl"
      onClose={onClose}
      headerRight={
        <div className="flex items-center gap-1.5 border border-[#7c3aed]/65 bg-[#1a1030] px-2 py-1 font-mono text-[10.5px] font-bold">
          <span className="text-[#fbbf24]">{walletCoins.gold}A</span>
          <span className="text-[#cbd5e1]">{walletCoins.silver}G</span>
          <span className="text-[#d97706]">{walletCoins.copper}B</span>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#9cb3d4]">
          <span>Yeni efsun uygulamak mevcut efsunun üzerine yazar.</span>
          <span className="font-mono text-[10px] text-[#7c95ba]">Esc: Efsun Masasını Kapat</span>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-[290px_1fr]">
        {/* LEFT COLUMN: Enchantable Items List */}
        <section className="rpg-subpanel flex flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#d8b4fe]">
              Efsunlanabilir Eşyalar
            </h3>
            <span className="font-mono text-[10px] text-[#8ba5c9]">{entries.length} Eşya</span>
          </div>

          <div className="rpg-scroll flex max-h-[340px] flex-col gap-1.5 overflow-y-auto pr-0.5 sm:max-h-[430px]">
            {entries.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7c95ba]">
                Envanterinde efsunlanabilir silah veya zırh bulunamadı.
              </div>
            ) : (
              entries.map((entry) => {
                const def = getItemById(entry.slot.itemId);
                if (!def) return null;
                const rarity = getRarityVisualMeta(entry.slot.rarity);
                const ench = entry.slot.enchantId
                  ? getEnchantById(entry.slot.enchantId)
                  : undefined;
                const isSelected = selectedEntry?.key === entry.key;

                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setSelectedKey(entry.key)}
                    style={{
                      borderColor: isSelected ? '#c084fc' : '#253856',
                    }}
                    className={`flex cursor-pointer items-center gap-2 border p-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#21153b]'
                        : 'bg-[#0a1324] hover:border-[#4b6796] hover:bg-[#101c34]'
                    }`}
                  >
                    <ItemSlotCard
                      slot={entry.slot}
                      size="sm"
                      selected={isSelected}
                      nonInteractive
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span
                          className="truncate text-xs font-extrabold"
                          style={{ color: rarity.textHex }}
                        >
                          {def.name}
                        </span>
                        {entry.slot.upgradeLevel > 0 && (
                          <span className="font-mono text-[10px] font-bold text-[#fde68a]">
                            +{entry.slot.upgradeLevel}
                          </span>
                        )}
                      </div>
                      <div className="text-[9.5px] text-[#8ba5c9]">{entry.locationLabel}</div>
                      {ench && (
                        <div className="truncate text-[10px] font-bold text-[#d8b4fe]">
                          ✦ {ench.name}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Selected Item + Enchant Selection + Cost Chips + Apply */}
        <section className="rpg-subpanel flex flex-col justify-between gap-3 p-3">
          {selectedEntry && selectedDef ? (
            <>
              <div className="space-y-3">
                {/* Selected Item Comparison Header */}
                <div className="flex flex-wrap items-center gap-3 border border-[#3a285c] bg-[#140e27] p-2.5">
                  <ItemSlotCard slot={selectedEntry.slot} size="lg" active nonInteractive />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h3
                        className="truncate text-sm font-extrabold"
                        style={{ color: getRarityVisualMeta(selectedEntry.slot.rarity).textHex }}
                      >
                        {selectedDef.name}
                      </h3>
                      {selectedEntry.slot.upgradeLevel > 0 && (
                        <span className="border border-[#f59e0b]/80 bg-[#3a2408] px-1 font-mono text-[10px] font-extrabold text-[#fde68a]">
                          +{selectedEntry.slot.upgradeLevel}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px]">
                      <span className="text-[#8ba5c9]">
                        Mevcut:{' '}
                        <strong className={currentEnchant ? 'text-[#d8b4fe]' : 'text-[#64748b]'}>
                          {currentEnchant ? `✦ ${currentEnchant.name}` : 'Efsunsuz'}
                        </strong>
                      </span>
                      {chosenEnchant && (
                        <>
                          <span className="text-[#64748b]">→</span>
                          <span className="font-bold" style={{ color: chosenEnchant.accentHex }}>
                            ✦ {chosenEnchant.name}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Available Enchants Grid */}
                <div>
                  <div className="mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#d8b4fe]">
                    Uygun Efsunlar ({targetKind === 'weapon' ? 'Silah' : 'Zırh / Aksesuar'})
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {availableEnchants.map((ench) => {
                      const isPicked = selectedEnchantId === ench.id;
                      const alreadyApplied = selectedEntry.slot.enchantId === ench.id;
                      return (
                        <button
                          key={ench.id}
                          type="button"
                          onClick={() => setSelectedEnchantId(ench.id)}
                          style={{
                            borderColor: isPicked ? ench.accentHex : '#2a3d5f',
                            boxShadow: isPicked ? `inset 0 0 12px ${ench.accentHex}2a` : undefined,
                          }}
                          className={`flex cursor-pointer flex-col gap-1 border-2 p-2 text-left transition-colors ${
                            isPicked ? 'bg-[#1a1333]' : 'bg-[#0a1324] hover:bg-[#111d36]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className="text-xs font-extrabold"
                              style={{ color: ench.accentHex }}
                            >
                              ✦ {ench.name}
                            </span>
                            {alreadyApplied && (
                              <span className="border border-[#4ade80]/70 bg-[#0d2f23] px-1 font-mono text-[9px] font-bold text-[#86efac]">
                                Aktif
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] font-bold text-[#e6eefb]">{ench.summary}</div>
                          <p className="text-[10px] leading-snug text-[#9cb3d4]">
                            {ench.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cost & Colored Material Chips */}
                {chosenEnchant && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#9cb3d4]">
                      Efsun Maliyeti
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {/* Copper Cost */}
                      <div
                        className={`flex items-center justify-between border px-2 py-1.5 text-[11px] ${
                          wallet.copper >= chosenEnchant.copperCost
                            ? 'border-[#22c55e]/60 bg-[#0c291f]'
                            : 'border-[#ef4444]/65 bg-[#2c1118]'
                        }`}
                      >
                        <span className="font-semibold text-[#fde68a]">🪙 Ücret</span>
                        <span
                          className={`font-mono font-extrabold ${
                            wallet.copper >= chosenEnchant.copperCost
                              ? 'text-[#4ade80]'
                              : 'text-[#fca5a5]'
                          }`}
                        >
                          {chosenEnchant.copperCost} Bakır
                        </span>
                      </div>

                      {chosenEnchant.ingredients.map((ing) => {
                        const ingDef = getItemById(ing.itemId);
                        const have = countInventoryItem(inventory, ing.itemId);
                        const enough = have >= ing.count;
                        return (
                          <div
                            key={ing.itemId}
                            className={`flex items-center justify-between gap-2 border px-2 py-1.5 text-[11px] ${
                              enough
                                ? 'border-[#22c55e]/60 bg-[#0c291f]'
                                : 'border-[#ef4444]/65 bg-[#2c1118]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              {ingDef && (
                                <PixelIcon
                                  iconKey={ingDef.iconKey}
                                  size={18}
                                  alt={ingDef.name}
                                  className="pixel-icon shrink-0"
                                />
                              )}
                              <span className="truncate font-semibold text-[#e6eefb]">
                                {ingDef?.name ?? ing.itemId}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 font-mono font-extrabold ${
                                enough ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                              }`}
                            >
                              {have}/{ing.count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Apply Enchant CTA */}
              <div className="border-t border-[#263856] pt-3">
                <button
                  type="button"
                  data-testid="enchant-apply-btn"
                  disabled={!canAffordChosen}
                  onClick={handleApply}
                  className="w-full cursor-pointer border-2 border-[#c084fc] bg-gradient-to-b from-[#6b21a8] to-[#4c1d95] py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_2px_0_rgba(4,7,15,0.85)] transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:border-[#334155] disabled:from-[#161f33] disabled:to-[#111829] disabled:text-[#64748b]"
                >
                  {selectedEntry.slot.enchantId === chosenEnchant?.id
                    ? 'Bu Efsun Zaten İşli'
                    : `✦ Efsunu Uygula (${chosenEnchant?.name ?? 'Seç'})`}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center py-12 text-xs text-[#7c95ba]">
              Efsunlamak için soldan bir ekipman seç.
            </div>
          )}
        </section>
      </div>
    </RpgModalShell>
  );
}
