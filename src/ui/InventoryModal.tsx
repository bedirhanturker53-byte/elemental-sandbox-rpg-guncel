import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { eventBus } from '../core/EventBus';
import { getElementById } from '../data/ElementRegistry';
import { getEnchantById } from '../data/EnchantRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  CharacterStatKey,
  CombatStateSnapshot,
  EquipmentSlotKey,
  InventorySlot,
  InventorySnapshot,
  ItemCategory,
  ItemData,
  LifeSystemsSnapshot,
  PlayableElementId,
  ProfessionId,
  SlotRef,
} from '../data/types';
import {
  AMMO_SLOTS_SIZE,
  compareItemWithEquipped,
  EQUIPMENT_SLOT_LABELS,
  isAmmoItem,
  isOffhandLightItem,
  MAIN_INVENTORY_SIZE,
} from '../systems/InventorySystem';
import { SPECIALTY_POUCH_SIZE } from '../systems/bagStorageLogic';
import { evaluateChestUpgrade } from '../systems/ChestSystem';
import { getProfessionTooltipInfo } from '../systems/lifeSystemsLogic';
import { formatCopperCoins } from '../systems/LootSystem';
import { getUpgradeStatBonus } from '../systems/upgradeGemLogic';
import {
  clampTooltipPosition,
  normalizeTurkishText,
  resolveQuickTransferAction,
  splitCopperBreakdown,
} from '../systems/uiLogic';
import { PixelIcon } from './PixelIcon';
import { HeroPaperDoll } from './components/HeroPaperDoll';
import { ItemSlotCard } from './components/ItemSlotCard';
import { ItemTooltip } from './components/ItemTooltip';
import { RpgModalShell } from './components/RpgModalShell';

interface InventoryModalProps {
  readonly open?: boolean;
  readonly inventory: InventorySnapshot;
  readonly combat: CombatStateSnapshot;
  readonly lifeSystems?: LifeSystemsSnapshot;
  readonly activeTitleName?: string | null;
  readonly activeTitleColor?: string | null;
  readonly hideHelmet?: boolean;
  readonly onToggleHideHelmet?: () => void;
  readonly onClose: () => void;
}

const PLAYABLE_ELEMENTS: readonly PlayableElementId[] = [
  'fire',
  'water',
  'earth',
  'air',
  'frost',
  'lightning',
];

const ARMOR_LEFT_SLOTS: readonly EquipmentSlotKey[] = ['helmet', 'chest', 'legs'];
const ACCESSORY_RIGHT_SLOTS: readonly EquipmentSlotKey[] = [
  'ring1',
  'ring2',
  'necklace',
  'trinket',
];

const PROFESSION_LABELS: Readonly<Record<ProfessionId, string>> = {
  farming: 'Tarım',
  husbandry: 'Hayvancılık',
  fishing: 'Balıkçılık',
  cooking: 'Aşçılık',
  blacksmithing: 'Demircilik',
};

const PROFESSION_ICONS: Readonly<Record<ProfessionId, string>> = {
  farming: '🌾',
  husbandry: '🐄',
  fishing: '🎣',
  cooking: '🍲',
  blacksmithing: '⚒',
};

type FilterCategory = 'all' | 'gear' | 'consumable' | 'block' | 'material';
type CharacterTab = 'combat' | 'stats' | 'professions';
type BagTab = 'main' | 'ore' | 'herb';

const FILTER_OPTIONS: readonly { readonly id: FilterCategory; readonly label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'gear', label: 'Ekipman' },
  { id: 'consumable', label: 'Tüketim' },
  { id: 'block', label: 'Blok' },
  { id: 'material', label: 'Malzeme' },
];

const BASE_STAT_ROWS: readonly {
  readonly key: CharacterStatKey;
  readonly short: string;
  readonly label: string;
  readonly hint: string;
  readonly accent: string;
}[] = [
  { key: 'strength', short: 'STR', label: 'Güç', hint: '+1.2 Fiz. Hasar', accent: '#f87171' },
  { key: 'agility', short: 'AGI', label: 'Çeviklik', hint: '+1.1 Menz., +0.35% Kr.', accent: '#4ade80' },
  { key: 'intelligence', short: 'INT', label: 'Zeka', hint: '+5 Mana, +1.3 Büyü', accent: '#60a5fa' },
  { key: 'vitality', short: 'VIT', label: 'Canlılık', hint: '+6 Maks Can', accent: '#fbbf24' },
  { key: 'endurance', short: 'END', label: 'Dayanık.', hint: '+0.9 Savunma', accent: '#c084fc' },
];

/** Subtle monochrome pixel-RPG ghost silhouette SVGs for empty equipment slots. */
function renderEquipmentGhostIcon(slotKey: EquipmentSlotKey): ReactNode {
  const cls = 'h-5 w-5 text-[#627da6]';
  switch (slotKey) {
    case 'helmet':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M4 3h8v2h2v6h-2v2H9v-3H7v3H4v-2H2V5h2V3zm2 3v2h4V6H6z" />
        </svg>
      );
    case 'chest':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M4 2h2l1 2h2l1-2h2l2 3-1 3h-1v6H4V8H3L2 5l2-3z" />
        </svg>
      );
    case 'legs':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M4 2h8v12H9V8H7v6H4V2z" />
        </svg>
      );
    case 'ring1':
    case 'ring2':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M6 2h4l1 2H5l1-2zm2 3a4.5 4.5 0 100 9 4.5 4.5 0 000-9zm0 2a2.5 2.5 0 110 5 2.5 2.5 0 010-5z" />
        </svg>
      );
    case 'necklace':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M4 3h2v3a2 2 0 004 0V3h2v3a4 4 0 01-3 3.87V12l1 2H6l1-2V9.87A4 4 0 014 6V3z" />
        </svg>
      );
    case 'trinket':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M8 1l2.2 4.6L15 6.3l-3.5 3.4.8 4.8L8 12.2 3.7 14.5l.8-4.8L1 6.3l4.8-.7L8 1z" />
        </svg>
      );
    case 'pet':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M7 2h2v2h2v2h1v4h-1v2H5v-2H4V6h1V4h2V2zm0 5v2h2V7H7zm-3 6h8v1H4v-1z" />
        </svg>
      );
    case 'mount':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M10 2h2l2 2v3h-2V6h-1v3h1v5h-2v-3H6v3H4V9H3V7h2V5h3V3l2-1z" />
        </svg>
      );
    case 'offhand':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M8 1c1.4 1.5 2.4 2.7 2.4 4.1A2.4 2.4 0 018 7.5a2.4 2.4 0 01-2.4-2.4C5.6 3.7 6.6 2.5 8 1zM6.5 8h3v1.5h-.8V15H7.3V9.5h-.8V8z" />
        </svg>
      );
    case 'backpack':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M5 2h6v2h2v10H3V4h2V2zm1 2h4V3H6v1zm-1 3v4h6V7H5z" />
        </svg>
      );
    case 'oreBag':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M6 2h4l1 2H5l1-2zM4 5h8l2 4-2 5H4L2 9l2-4zm3 2L5 9l2 2h2l2-2-2-2H7z" />
        </svg>
      );
    case 'herbBag':
      return (
        <svg viewBox="0 0 16 16" fill="currentColor" className={cls} aria-hidden="true">
          <path d="M8 2c3 0 5 2 5 5 0 4-3 7-5 7s-5-3-5-7c0-3 2-5 5-5zm0 2v7m0-4l2.5-1.5M8 8L5.5 6.5" />
        </svg>
      );
  }
}

function renderAmmoGhostIcon(): ReactNode {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className="h-4 w-4 text-[#6c86ad]"
      aria-hidden="true"
    >
      <path d="M11 2h3v3l-1.2-1.2-6.1 6.1.3 2.1-2-2-2-2 2.1.3 6.1-6.1L11 2z" />
    </svg>
  );
}

function isSameSlotRef(a: SlotRef | null, b: SlotRef | null): boolean {
  if (!a || !b || a.container !== b.container) {
    return false;
  }
  if (a.container === 'equipment' && b.container === 'equipment') {
    return a.slotKey === b.slotKey;
  }
  if (a.container === 'chest' && b.container === 'chest') {
    return a.chestKey === b.chestKey && a.index === b.index;
  }
  if (
    (a.container === 'hotbar' ||
      a.container === 'main' ||
      a.container === 'ammo' ||
      a.container === 'oreBag' ||
      a.container === 'herbBag') &&
    (b.container === 'hotbar' ||
      b.container === 'main' ||
      b.container === 'ammo' ||
      b.container === 'oreBag' ||
      b.container === 'herbBag')
  ) {
    return a.index === b.index;
  }
  return false;
}

function matchesFilter(
  slot: InventorySlot | null,
  filter: FilterCategory,
  searchQuery: string
): boolean {
  if (filter === 'all' && searchQuery.trim() === '') {
    return true;
  }
  if (!slot) {
    return false;
  }
  const def = getItemById(slot.itemId);
  if (!def) {
    return false;
  }

  if (filter !== 'all') {
    const cat: ItemCategory = def.category;
    if (filter === 'gear' && cat !== 'weapon' && cat !== 'armor' && cat !== 'accessory') {
      return false;
    }
    if (filter === 'block' && cat !== 'block' && cat !== 'station') {
      return false;
    }
    if (filter === 'material' && cat !== 'material' && cat !== 'processed') {
      return false;
    }
    if (filter === 'consumable' && cat !== 'consumable' && !def.isMeal) {
      return false;
    }
  }

  const trimmed = normalizeTurkishText(searchQuery);
  if (trimmed.length > 0) {
    const nameMatch = normalizeTurkishText(def.name).includes(trimmed);
    const idMatch = normalizeTurkishText(def.id).includes(trimmed);
    if (!nameMatch && !idMatch) {
      return false;
    }
  }

  return true;
}

function isUsableFromInventory(def: ItemData | undefined): boolean {
  if (!def) {
    return false;
  }
  return Boolean(
    def.isMeal ||
      def.storageRole === 'linked_chest' ||
      def.id === 'health_potion' ||
      def.id === 'mana_potion' ||
      def.id === 'fire_resist_potion' ||
      def.id === 'elixir_of_renewal' ||
      def.id === 'water_breathing_potion' ||
      def.id === 'crate_wood' ||
      def.id === 'crate_golden'
  );
}

interface HoveredSlotState {
  readonly ref: SlotRef | 'trash';
  readonly slot: InventorySlot;
  readonly x: number;
  readonly y: number;
}

export function InventoryModal({
  open = true,
  inventory: snapshot,
  combat,
  lifeSystems,
  activeTitleName,
  activeTitleColor,
  hideHelmet = false,
  onToggleHideHelmet,
  onClose,
}: InventoryModalProps) {
  const [selectedRef, setSelectedRef] = useState<SlotRef | null>(null);
  const [dragSource, setDragSource] = useState<SlotRef | null>(null);
  const [hovered, setHovered] = useState<HoveredSlotState | null>(null);
  const [hoveredProfession, setHoveredProfession] = useState<{
    readonly id: ProfessionId;
    readonly level: number;
    readonly xp: number;
    readonly xpToNextLevel: number;
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const [filter, setFilter] = useState<FilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [charTab, setCharTab] = useState<CharacterTab>('combat');
  const [bagTab, setBagTab] = useState<BagTab>('main');
  const [quickTrashMode, setQuickTrashMode] = useState(false);

  // Auto-disable Quick Trash mode when modal closes so player never accidentally deletes on reopen
  useEffect(() => {
    if (!open && quickTrashMode) {
      setQuickTrashMode(false);
    }
  }, [open, quickTrashMode]);

  const ammoSlots = useMemo(
    () =>
      snapshot.ammoSlots && snapshot.ammoSlots.length === AMMO_SLOTS_SIZE
        ? snapshot.ammoSlots
        : new Array<InventorySlot | null>(AMMO_SLOTS_SIZE).fill(null),
    [snapshot.ammoSlots]
  );

  const oreBagSlots = useMemo(
    () =>
      snapshot.oreBagSlots && snapshot.oreBagSlots.length === SPECIALTY_POUCH_SIZE
        ? snapshot.oreBagSlots
        : new Array<InventorySlot | null>(SPECIALTY_POUCH_SIZE).fill(null),
    [snapshot.oreBagSlots]
  );

  const herbBagSlots = useMemo(
    () =>
      snapshot.herbBagSlots && snapshot.herbBagSlots.length === SPECIALTY_POUCH_SIZE
        ? snapshot.herbBagSlots
        : new Array<InventorySlot | null>(SPECIALTY_POUCH_SIZE).fill(null),
    [snapshot.herbBagSlots]
  );

  const ammoUsedCount = useMemo(
    () => ammoSlots.reduce((acc, s) => (s && s.count > 0 ? acc + 1 : acc), 0),
    [ammoSlots]
  );

  const mainCapacity = snapshot.mainCapacity ?? snapshot.main.length;
  const mainUsedCount = useMemo(
    () => snapshot.main.reduce((acc, s) => (s && s.count > 0 ? acc + 1 : acc), 0),
    [snapshot.main]
  );
  const oreUsedCount = useMemo(
    () => oreBagSlots.reduce((acc, s) => (s && s.count > 0 ? acc + 1 : acc), 0),
    [oreBagSlots]
  );
  const herbUsedCount = useMemo(
    () => herbBagSlots.reduce((acc, s) => (s && s.count > 0 ? acc + 1 : acc), 0),
    [herbBagSlots]
  );

  const oreBagEquipped = Boolean(snapshot.equipment.oreBag);
  const herbBagEquipped = Boolean(snapshot.equipment.herbBag);
  const oreBagAutoPickup = snapshot.oreBagAutoPickup ?? true;
  const herbBagAutoPickup = snapshot.herbBagAutoPickup ?? true;
  const linkedChestPos = snapshot.linkedChestPos ?? null;
  const hasLinkedChestBag = useMemo(() => {
    for (const s of snapshot.hotbar) {
      if (s?.itemId === 'bag_linked_chest') return true;
    }
    for (const s of snapshot.main) {
      if (s?.itemId === 'bag_linked_chest') return true;
    }
    return false;
  }, [snapshot.hotbar, snapshot.main]);

  const activeChest = snapshot.activeChest;
  const trashSlot = snapshot.trashSlot ?? null;
  const trashDef = trashSlot ? getItemById(trashSlot.itemId) : undefined;
  const chestUpgradeEval = useMemo(() => {
    if (!activeChest) {
      return null;
    }
    const countOwned = (itemId: string): number => {
      let total = 0;
      for (const s of snapshot.hotbar) {
        if (s && s.itemId === itemId) total += s.count;
      }
      for (const s of snapshot.main) {
        if (s && s.itemId === itemId) total += s.count;
      }
      for (const s of ammoSlots) {
        if (s && s.itemId === itemId) total += s.count;
      }
      for (const s of oreBagSlots) {
        if (s && s.itemId === itemId) total += s.count;
      }
      for (const s of herbBagSlots) {
        if (s && s.itemId === itemId) total += s.count;
      }
      return total;
    };
    return evaluateChestUpgrade(activeChest.tier, countOwned, combat.wallet.copper);
  }, [activeChest, snapshot.hotbar, snapshot.main, ammoSlots, oreBagSlots, herbBagSlots, combat.wallet.copper]);
  const walletCoins = splitCopperBreakdown(combat.wallet.copper);

  const activeHotbarSlot = snapshot.hotbar[snapshot.selectedIndex] ?? null;
  const activeHotbarDef = activeHotbarSlot ? getItemById(activeHotbarSlot.itemId) : undefined;
  const activeHotbarUpgrade =
    activeHotbarSlot && activeHotbarDef
      ? getUpgradeStatBonus(activeHotbarDef, activeHotbarSlot.upgradeLevel)
      : null;

  const selectedSlotData = useMemo(() => {
    if (!selectedRef) {
      return null;
    }
    if (selectedRef.container === 'hotbar') {
      return snapshot.hotbar[selectedRef.index] ?? null;
    }
    if (selectedRef.container === 'main') {
      return snapshot.main[selectedRef.index] ?? null;
    }
    if (selectedRef.container === 'ammo') {
      return ammoSlots[selectedRef.index] ?? null;
    }
    if (selectedRef.container === 'oreBag') {
      return oreBagSlots[selectedRef.index] ?? null;
    }
    if (selectedRef.container === 'herbBag') {
      return herbBagSlots[selectedRef.index] ?? null;
    }
    if (selectedRef.container === 'equipment') {
      return snapshot.equipment[selectedRef.slotKey] ?? null;
    }
    if (selectedRef.container === 'chest' && activeChest) {
      return activeChest.slots[selectedRef.index] ?? null;
    }
    return null;
  }, [selectedRef, snapshot, ammoSlots, oreBagSlots, herbBagSlots, activeChest]);

  const selectedItemDef = selectedSlotData ? getItemById(selectedSlotData.itemId) : undefined;

  if (!open) {
    return null;
  }

  const executeQuickTransfer = (ref: SlotRef, slot: InventorySlot) => {
    const def = getItemById(slot.itemId);
    const action = resolveQuickTransferAction(ref.container, def, Boolean(activeChest));

    if (ref.container === 'equipment') {
      eventBus.emit('UI_COMMAND', { type: 'INVENTORY_UNEQUIP', slotKey: ref.slotKey });
      setSelectedRef(null);
      return;
    }

    if (ref.container === 'chest' && activeChest) {
      eventBus.emit('UI_COMMAND', {
        type: 'CHEST_QUICK_TRANSFER',
        sourceContainer: 'chest',
        index: ref.index,
        chestKey: activeChest.key,
      });
      setSelectedRef(null);
      return;
    }

    if (ref.container === 'ammo') {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_QUICK_TRANSFER',
        container: 'ammo',
        index: ref.index,
      });
      setSelectedRef(null);
      return;
    }

    if (ref.container === 'oreBag' || ref.container === 'herbBag') {
      if (action === 'move_to_chest' && activeChest) {
        eventBus.emit('UI_COMMAND', {
          type: 'CHEST_QUICK_TRANSFER',
          sourceContainer: ref.container,
          index: ref.index,
          chestKey: activeChest.key,
        });
      } else {
        eventBus.emit('UI_COMMAND', {
          type: 'INVENTORY_QUICK_TRANSFER',
          container: ref.container,
          index: ref.index,
        });
      }
      setSelectedRef(null);
      return;
    }

    if (ref.container === 'hotbar' || ref.container === 'main') {
      if (action === 'move_to_chest' && activeChest) {
        eventBus.emit('UI_COMMAND', {
          type: 'CHEST_QUICK_TRANSFER',
          sourceContainer: ref.container,
          index: ref.index,
          chestKey: activeChest.key,
        });
        setSelectedRef(null);
        return;
      }
      if (action === 'equip_gear' && (def?.armorSlot || isOffhandLightItem(slot.itemId))) {
        eventBus.emit('UI_COMMAND', {
          type: 'INVENTORY_EQUIP',
          container: ref.container,
          index: ref.index,
        });
        setSelectedRef(null);
        return;
      }
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_QUICK_TRANSFER',
        container: ref.container,
        index: ref.index,
      });
      setSelectedRef(null);
    }
  };

  const handleSlotClick = (
    event: MouseEvent<HTMLButtonElement>,
    ref: SlotRef,
    slot: InventorySlot | null
  ) => {
    event.preventDefault();
    event.stopPropagation();

    // v3.4.1 Quick Trash: Ctrl+Click / Alt+Click OR Quick Trash toggle mode (Equipment slots strictly protected)
    if (quickTrashMode) {
      if (ref.container !== 'equipment' && slot) {
        eventBus.emit('UI_COMMAND', { type: 'INVENTORY_TRASH_SLOT', ref });
        setSelectedRef(null);
        setHovered(null);
      }
      return;
    }

    if ((event.ctrlKey || event.altKey) && slot && ref.container !== 'equipment') {
      eventBus.emit('UI_COMMAND', { type: 'INVENTORY_TRASH_SLOT', ref });
      setSelectedRef(null);
      setHovered(null);
      return;
    }

    if (event.shiftKey && slot) {
      executeQuickTransfer(ref, slot);
      return;
    }

    if (!selectedRef) {
      if (slot) {
        setSelectedRef(ref);
      }
      return;
    }

    if (isSameSlotRef(selectedRef, ref)) {
      setSelectedRef(null);
      return;
    }

    eventBus.emit('UI_COMMAND', {
      type: 'INVENTORY_MOVE_OR_SWAP',
      from: selectedRef,
      to: ref,
    });
    setSelectedRef(null);
  };

  const handleSlotContextMenu = (
    event: MouseEvent<HTMLButtonElement>,
    ref: SlotRef,
    slot: InventorySlot | null
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (!slot) {
      return;
    }

    if (ref.container === 'equipment') {
      eventBus.emit('UI_COMMAND', { type: 'INVENTORY_UNEQUIP', slotKey: ref.slotKey });
      setSelectedRef(null);
      return;
    }

    // v3.4.1 Right-Click quick-transfers arrows cleanly between Bag/Hotbar and Quiver
    if (ref.container === 'ammo') {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_QUICK_TRANSFER',
        container: 'ammo',
        index: ref.index,
      });
      setSelectedRef(null);
      return;
    }

    if (
      (ref.container === 'hotbar' || ref.container === 'main') &&
      isAmmoItem(slot.itemId)
    ) {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_QUICK_TRANSFER',
        container: ref.container,
        index: ref.index,
      });
      setSelectedRef(null);
      return;
    }

    const def = getItemById(slot.itemId);
    if (
      (ref.container === 'hotbar' || ref.container === 'main') &&
      ((def?.armorSlot && slot.count === 1) || isOffhandLightItem(slot.itemId))
    ) {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_EQUIP',
        container: ref.container,
        index: ref.index,
      });
      setSelectedRef(null);
      return;
    }

    if (
      (ref.container === 'hotbar' || ref.container === 'main') &&
      isUsableFromInventory(def) &&
      slot.count === 1
    ) {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_USE_SLOT',
        container: ref.container,
        index: ref.index,
      });
      setSelectedRef(null);
      return;
    }

    if (slot.count >= 2) {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_SPLIT_STACK',
        ref,
      });
    }
  };

  const handleDragStart = (ref: SlotRef, slot: InventorySlot | null) => {
    if (!slot) {
      return;
    }
    setDragSource(ref);
    setSelectedRef(null);
  };

  const handleDrop = (targetRef: SlotRef) => {
    if (!dragSource || isSameSlotRef(dragSource, targetRef)) {
      setDragSource(null);
      return;
    }
    eventBus.emit('UI_COMMAND', {
      type: 'INVENTORY_MOVE_OR_SWAP',
      from: dragSource,
      to: targetRef,
    });
    setDragSource(null);
  };

  const handleTrashClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (selectedRef && selectedSlotData) {
      eventBus.emit('UI_COMMAND', {
        type: 'INVENTORY_TRASH_SLOT',
        ref: selectedRef,
      });
      setSelectedRef(null);
      setHovered(null);
      return;
    }
    if (trashSlot) {
      eventBus.emit('UI_COMMAND', { type: 'INVENTORY_RESTORE_TRASH' });
      setHovered(null);
    }
  };

  const handleDropOnTrash = () => {
    if (!dragSource) {
      return;
    }
    eventBus.emit('UI_COMMAND', {
      type: 'INVENTORY_TRASH_SLOT',
      ref: dragSource,
    });
    setDragSource(null);
    setSelectedRef(null);
    setHovered(null);
  };

  const handleInspectInCodex = (itemId: string) => {
    setHovered(null);
    eventBus.emit('UI_COMMAND', {
      type: 'CODEX_OPEN',
      tab: 'inspect',
      itemId,
    });
  };

  const handleSlotAuxClick = (
    event: MouseEvent<HTMLButtonElement>,
    slot: InventorySlot | null
  ) => {
    if (event.button === 1 && slot) {
      event.preventDefault();
      handleInspectInCodex(slot.itemId);
    }
  };

  const handleHover = (
    event: MouseEvent<HTMLButtonElement>,
    ref: SlotRef | 'trash',
    slot: InventorySlot | null
  ) => {
    if (!slot) {
      setHovered(null);
      return;
    }
    setHovered({ ref, slot, x: event.clientX, y: event.clientY });
  };

  const buildTooltipMeta = (state: HoveredSlotState) => {
    if (state.ref === 'trash') {
      return {
        contextHint: 'Tıkla: Son çöpe atılan eşyayı çantaya geri al',
        comparisonLines: [],
      };
    }

    const def = getItemById(state.slot.itemId);
    const action = resolveQuickTransferAction(
      state.ref.container,
      def,
      Boolean(activeChest)
    );

    let contextHint = 'Tıkla: Seç/Taşı · Ctrl+Tık: Hızlı Çöp · Sağ Tık: Böl';
    if (state.ref.container === 'equipment') {
      contextHint = 'Shift+Tık / Sağ Tık: Envantere Çıkar';
    } else if (state.ref.container === 'ammo') {
      contextHint = 'Shift+Tık / Sağ Tık: Çantaya Çıkar · Ctrl+Tık: Çöp';
    } else if (state.ref.container === 'oreBag' || state.ref.container === 'herbBag') {
      contextHint = activeChest
        ? 'Shift+Tık: Sandığa Aktar · Sağ Tık: Böl · Ctrl+Tık: Çöp'
        : 'Shift+Tık: Ana Çantaya Aktar · Sağ Tık: Böl · Ctrl+Tık: Çöp';
    } else if (def?.storageRole === 'linked_chest') {
      contextHint = 'Sağ Tık: Bağlı Sandığı Aç · Dünyada Sandığa Sağ Tık: Bağla';
    } else if (action === 'move_to_ammo') {
      contextHint = 'Shift+Tık / Sağ Tık: Sadak Yuvasına Aktar · Ctrl+Tık: Çöp';
    } else if (action === 'move_to_chest') {
      contextHint = 'Shift+Tık: Sandığa Aktar · Ctrl+Tık: Çöp';
    } else if (action === 'equip_gear') {
      contextHint = 'Shift+Tık / Sağ Tık: Hızlı Kuşan · Ctrl+Tık: Çöp';
    } else if (action === 'move_to_hotbar') {
      contextHint = 'Shift+Tık: Hotbar\'a Aktar · Ctrl+Tık: Çöp';
    } else if (state.ref.container === 'chest') {
      contextHint = 'Shift+Tık: Envantere Aktar · Ctrl+Tık: Çöp';
    } else {
      contextHint = 'Shift+Tık: Çantaya Aktar · Ctrl+Tık: Çöp';
    }
    contextHint = `${contextHint} · Orta Tık: Kadim Kodeks`;

    const comparisonLines: Array<{ label: string; diffText: string; positive: boolean }> = [];
    if (def?.armorSlot && state.ref.container !== 'equipment') {
      const cmp = compareItemWithEquipped(state.slot.itemId, snapshot.equipment);
      if (cmp) {
        if (cmp.diffs.defense !== 0) {
          comparisonLines.push({
            label: 'Savunma',
            diffText: `${cmp.diffs.defense > 0 ? '+' : ''}${cmp.diffs.defense}`,
            positive: cmp.diffs.defense > 0,
          });
        }
        if (cmp.diffs.maxHealth !== 0) {
          comparisonLines.push({
            label: 'Can',
            diffText: `${cmp.diffs.maxHealth > 0 ? '+' : ''}${cmp.diffs.maxHealth}`,
            positive: cmp.diffs.maxHealth > 0,
          });
        }
        if (cmp.diffs.elementalDamage !== 0) {
          comparisonLines.push({
            label: 'Elem.',
            diffText: `${cmp.diffs.elementalDamage > 0 ? '+' : ''}${cmp.diffs.elementalDamage}%`,
            positive: cmp.diffs.elementalDamage > 0,
          });
        }
        if (cmp.diffs.moveSpeed !== 0) {
          comparisonLines.push({
            label: 'Hız',
            diffText: `${cmp.diffs.moveSpeed > 0 ? '+' : ''}${cmp.diffs.moveSpeed}%`,
            positive: cmp.diffs.moveSpeed > 0,
          });
        }
      }
    }

    return { contextHint, comparisonLines };
  };

  const tooltipMeta = hovered ? buildTooltipMeta(hovered) : null;
  const derived = combat.derived;
  const activeSetBonuses = derived.activeSetBonuses.filter((b) => b.active);
  const masteryList = lifeSystems ? Object.values(lifeSystems.masteries) : [];

  const renderEquipSlot = (slotKey: EquipmentSlotKey) => {
    const slot = snapshot.equipment[slotKey] ?? null;
    const ref: SlotRef = { container: 'equipment', slotKey };
    const isSel = isSameSlotRef(selectedRef, ref);
    return (
      <ItemSlotCard
        key={slotKey}
        slot={slot}
        size="sm"
        selected={isSel}
        testId={`equip-slot-${slotKey}`}
        title={EQUIPMENT_SLOT_LABELS[slotKey]}
        placeholderIcon={renderEquipmentGhostIcon(slotKey)}
        draggable={Boolean(slot)}
        onClick={(e) => handleSlotClick(e, ref, slot)}
        onAuxClick={(e) => handleSlotAuxClick(e, slot)}
        onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
        onMouseEnter={(e) => handleHover(e, ref, slot)}
        onMouseMove={(e) => handleHover(e, ref, slot)}
        onMouseLeave={() => setHovered(null)}
        onDragStart={() => handleDragStart(ref, slot)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => handleDrop(ref)}
      />
    );
  };

  return (
    <>
      <RpgModalShell
        open={open}
        testId="inventory-modal"
        closeBtnTestId="inventory-close-btn"
        icon={<span className="text-base">🎒</span>}
        title={activeChest ? `Envanter & ${activeChest.name}` : 'Karakter & Envanter'}
        subtitle={`Seviye ${combat.level} · ${combat.xp}/${combat.xpToNextLevel} XP · ${mainUsedCount}/${mainCapacity} Çanta`}
        accentHex="#f2b749"
        maxWidthClass={activeChest ? 'max-w-[1280px]' : 'max-w-[1120px]'}
        heightClass="max-h-[94dvh]"
        onClose={onClose}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2.5 font-mono">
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
            <div className="text-[10px] text-[#8da6cb]">
              Shift+Tık: Kuşan/Sadak · Ctrl/Alt+Tık: Hızlı Çöp · Sağ Tık: Böl/Aktar · Esc: Kapat
            </div>
          </div>
        }
      >
        <div
          className={`grid grid-cols-1 gap-3 p-3 ${
            activeChest
              ? 'md:grid-cols-[310px_1fr] lg:grid-cols-[332px_1fr_268px]'
              : 'md:grid-cols-[316px_1fr] lg:grid-cols-[342px_1fr]'
          }`}
        >
          {/* LEFT PANEL: Live Paper-Doll Showcase + 3-Tab Character Info (Zero-Scroll Compact!) */}
          <div className="flex flex-col gap-2.5">
            {/* Upper Half: Live Paper-Doll Pedestal Flanked by 3 Armor & 4 Accessory Slots */}
            <section
              data-testid="equipment-panel"
              className="rpg-subpanel p-2.5"
            >
              <div
                data-testid="paper-doll-showcase"
                className="flex items-stretch justify-between gap-2"
              >
                {/* Left Vertical Rail: 3 Armor Slots */}
                <div className="flex flex-col justify-center gap-2">
                  {ARMOR_LEFT_SLOTS.map(renderEquipSlot)}
                </div>

                {/* Center Live Pixel Hero Pedestal */}
                <HeroPaperDoll
                  equipment={snapshot.equipment}
                  heldSlot={activeHotbarSlot}
                  level={combat.level}
                  activeTitleName={activeTitleName}
                  activeTitleColor={activeTitleColor}
                  totalDefense={derived.defense}
                  hideHelmet={hideHelmet}
                  onToggleHideHelmet={onToggleHideHelmet}
                />

                {/* Right Vertical Rail: 4 Accessory Slots */}
                <div className="flex flex-col justify-between gap-1">
                  {ACCESSORY_RIGHT_SLOTS.map(renderEquipSlot)}
                </div>
              </div>

              {/* v3.3.0 Companion Pet, Mount & v3.6.2 Offhand Light Paper-Doll Row */}
              {(() => {
                const petSlot = snapshot.equipment.pet ?? null;
                const petDef = petSlot ? getItemById(petSlot.itemId) : undefined;
                const mountSlot = snapshot.equipment.mount ?? null;
                const mountDef = mountSlot ? getItemById(mountSlot.itemId) : undefined;
                const offhandSlot = snapshot.equipment.offhand ?? null;
                const offhandDef = offhandSlot ? getItemById(offhandSlot.itemId) : undefined;
                return (
                  <div
                    data-testid="companion-mount-slots"
                    className="mt-2 flex flex-col gap-1.5"
                  >
                    <div
                      data-testid="offhand-light-strip"
                      className="flex items-center gap-2 border border-[#78511a] bg-[#191208] px-1.5 py-1"
                    >
                      {renderEquipSlot('offhand')}
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[9.5px] font-extrabold tracking-wide text-[#fbbf24] uppercase">
                            🔦 Yan El (Işık)
                          </span>
                          <span className="font-mono text-[8.5px] text-[#f59e0b]">
                            {offhandDef ? 'Aydınlatma Aktif' : 'Meşale / Fener'}
                          </span>
                        </div>
                        <div className="truncate text-[10px] font-semibold text-[#fef3c7]">
                          {offhandDef ? offhandDef.name : 'Boş — Kazma tutarken mağara ışığı'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <div className="flex items-center gap-1.5 border border-[#244745] bg-[#081720] p-1">
                        {renderEquipSlot('pet')}
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-[9.5px] font-extrabold tracking-wide text-[#6ee7b7] uppercase">
                            🐾 Yoldaş
                          </div>
                          <div className="truncate text-[10px] font-semibold text-[#e2eefb]">
                            {petDef ? petDef.name : 'Boş'}
                          </div>
                          <div className="truncate font-mono text-[8.5px] text-[#7ca4a8]">
                            {petDef ? 'Işık & Pasif Aktif' : 'Işık + Pasif'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 border border-[#4a3921] bg-[#17130b] p-1">
                        {renderEquipSlot('mount')}
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-[9.5px] font-extrabold tracking-wide text-[#fde68a] uppercase">
                            🐎 Binek
                          </div>
                          <div className="truncate text-[10px] font-semibold text-[#fef3c7]">
                            {mountDef ? mountDef.name : 'Boş'}
                          </div>
                          <div className="truncate font-mono text-[8.5px] text-[#b89b6a]">
                            {mountDef ? '[V] Çağır / İn' : '[V] Binek Yuvası'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* v3.7.1 Storage Equipment Row: Backpack (+10/+20/+30) + Ore Pouch + Herb Pouch */}
                    <div
                      data-testid="storage-bags-equip-strip"
                      className="grid grid-cols-3 gap-1 border border-[#2b4064] bg-[#091224] p-1"
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        {renderEquipSlot('backpack')}
                        <span className="truncate text-[8.5px] font-bold text-[#fde68a]">
                          🎒 {mainCapacity} Yuva
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-0.5">
                        {renderEquipSlot('oreBag')}
                        <span className="truncate text-[8.5px] font-bold text-[#7dd3fc]">
                          ⛏ {oreBagEquipped ? `${oreUsedCount}/${SPECIALTY_POUCH_SIZE}` : 'Maden'}
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-0.5">
                        {renderEquipSlot('herbBag')}
                        <span className="truncate text-[8.5px] font-bold text-[#6ee7b7]">
                          🌿 {herbBagEquipped ? `${herbUsedCount}/${SPECIALTY_POUCH_SIZE}` : 'Bitki'}
                        </span>
                      </div>
                    </div>

                    {(hasLinkedChestBag || linkedChestPos) && (
                      <button
                        type="button"
                        data-testid="linked-chest-open-btn"
                        onClick={() => eventBus.emit('UI_COMMAND', { type: 'LINKED_CHEST_OPEN' })}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 border px-2 py-1 text-[10px] font-bold transition-colors ${
                          linkedChestPos
                            ? 'border-[#a855f7] bg-[#24103f] text-[#f3e8ff] hover:border-[#d8b4fe] hover:bg-[#321659]'
                            : 'border-[#4c2c73] bg-[#160b26] text-[#c4b5fd] hover:border-[#9333ea]'
                        }`}
                      >
                        <span className="truncate">
                          🔮{' '}
                          {linkedChestPos
                            ? `Bağlı Sandık (${linkedChestPos.x}, ${linkedChestPos.y})`
                            : 'Boyutsal Kese (Bağsız)'}
                        </span>
                        <span className="shrink-0 font-mono text-[9px] text-[#fde68a]">
                          {linkedChestPos ? 'Uzaktan Aç' : 'Sandığa Sağ Tık'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Compact Active Held Item Strip */}
              <div className="mt-2 flex items-center gap-2 border border-[#293c5e] bg-[#091223] px-2 py-1.5">
                {activeHotbarSlot && activeHotbarDef ? (
                  <>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#f2b749]/60 bg-[#0d172c]">
                      <PixelIcon
                        iconKey={activeHotbarDef.iconKey}
                        size={20}
                        alt={activeHotbarDef.name}
                        className="pixel-icon"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[11px] font-bold leading-tight text-[#f8fafc]">
                        <span className="truncate">{activeHotbarDef.name}</span>
                        {activeHotbarSlot.upgradeLevel > 0 && (
                          <span className="font-mono text-[10px] text-[#fde68a]">
                            +{activeHotbarSlot.upgradeLevel}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[9.5px] text-[#9cb3d4]">
                        {activeHotbarDef.baseDamage !== undefined && activeHotbarDef.baseDamage > 0 && (
                          <span className="text-[#fca5a5]">
                            ⚔ {activeHotbarDef.baseDamage + (activeHotbarUpgrade?.damageBonus ?? 0)}
                          </span>
                        )}
                        {activeHotbarDef.miningPower !== undefined && activeHotbarDef.miningPower > 0 && (
                          <span className="text-[#93c5fd]">⛏ {activeHotbarDef.miningPower}</span>
                        )}
                        {activeHotbarDef.axePower !== undefined && activeHotbarDef.axePower > 0 && (
                          <span className="text-[#86efac]">🪓 {activeHotbarDef.axePower}</span>
                        )}
                        {activeHotbarSlot.enchantId && (
                          <span className="truncate text-[#d8b4fe]">
                            ✦ {getEnchantById(activeHotbarSlot.enchantId)?.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[9px] text-[#7c95ba]">
                      Yuva {snapshot.selectedIndex + 1}
                    </span>
                  </>
                ) : (
                  <div className="flex w-full items-center justify-between text-[10.5px] text-[#6d85aa]">
                    <span>Eldeki Eşya: Boş el</span>
                    <span className="font-mono text-[9.5px]">Yuva {snapshot.selectedIndex + 1}</span>
                  </div>
                )}
              </div>
            </section>

            {/* Lower Half: 3-Tab Compact Character Info (Savaş | Nitelik | Meslek) */}
            <section
              data-testid="inventory-char-tabs"
              className="rpg-subpanel flex flex-col p-2.5"
            >
              {/* 3-Tab Header */}
              <div className="mb-2 grid grid-cols-3 gap-1 border-b border-[#253757] pb-2">
                <button
                  type="button"
                  data-testid="inventory-tab-combat"
                  aria-pressed={charTab === 'combat'}
                  onClick={() => setCharTab('combat')}
                  className={`cursor-pointer border px-2 py-1 text-[10.5px] font-extrabold tracking-wide ${
                    charTab === 'combat'
                      ? 'border-[#f2b749] bg-[#36260c] text-[#fef08a]'
                      : 'border-[#253757] bg-[#0b1426] text-[#94accf] hover:border-[#4b6a9c] hover:text-white'
                  }`}
                >
                  ⚔ Savaş
                </button>
                <button
                  type="button"
                  data-testid="inventory-tab-stats"
                  aria-pressed={charTab === 'stats'}
                  onClick={() => setCharTab('stats')}
                  className={`relative flex cursor-pointer items-center justify-center gap-1 border px-2 py-1 text-[10.5px] font-extrabold tracking-wide ${
                    charTab === 'stats'
                      ? 'border-[#f2b749] bg-[#36260c] text-[#fef08a]'
                      : 'border-[#253757] bg-[#0b1426] text-[#94accf] hover:border-[#4b6a9c] hover:text-white'
                  }`}
                >
                  <span>★ Nitelik</span>
                  {combat.unspentStatPoints > 0 && (
                    <span
                      data-testid="inventory-unspent-badge"
                      className="border border-[#facc15] bg-[#713f12] px-1 font-mono text-[9px] font-black leading-tight text-[#fef08a] shadow-[0_0_6px_rgba(250,204,21,0.65)]"
                    >
                      +{combat.unspentStatPoints}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="inventory-tab-professions"
                  aria-pressed={charTab === 'professions'}
                  onClick={() => setCharTab('professions')}
                  className={`cursor-pointer border px-2 py-1 text-[10.5px] font-extrabold tracking-wide ${
                    charTab === 'professions'
                      ? 'border-[#f2b749] bg-[#36260c] text-[#fef08a]'
                      : 'border-[#253757] bg-[#0b1426] text-[#94accf] hover:border-[#4b6a9c] hover:text-white'
                  }`}
                >
                  ⚒ Meslek
                </button>
              </div>

              {/* Fixed-height Tab Content Area (keeps total modal height compact & zero-scroll!) */}
              <div className="min-h-[184px]">
                {charTab === 'combat' && (
                  <div data-testid="equipment-stats-summary" className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#fca5a5]">❤ Can</span>
                        <span className="font-mono font-bold text-white">
                          {Math.round(combat.hp)}/{combat.maxHealth}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#93c5fd]">✦ Mana</span>
                        <span className="font-mono font-bold text-white">
                          {Math.round(combat.mana)}/{combat.maxMana}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#93c5fd]">🛡 Savunma</span>
                        <span className="font-mono font-bold text-white">{derived.defense}</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#fca5a5]">⚔ Fiz/Büyü</span>
                        <span className="font-mono font-bold text-white">
                          +{derived.physicalDamageBonus}/+{derived.magicDamageBonus}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#fde047]">★ Kritik</span>
                        <span className="font-mono font-bold text-white">
                          %{Math.round(derived.critChance * 100)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-2 py-1">
                        <span className="text-[#67e8f9]">💨 Hız</span>
                        <span className="font-mono font-bold text-white">
                          %{Math.round(derived.moveSpeedMultiplier * 100)}
                        </span>
                      </div>
                    </div>

                    {/* v3.4.2 Active 3/3 Armor Set Bonus Banner */}
                    {activeSetBonuses.length > 0 && (
                      <div
                        data-testid="active-armor-set-bonus"
                        data-set-id={activeSetBonuses[0].setId}
                        className="flex items-center justify-between gap-2 border border-[#f2b749] bg-[#2a1f09]/90 px-2 py-1 text-[10px]"
                      >
                        <span className="shrink-0 font-extrabold text-[#fde68a]">
                          ✦ {activeSetBonuses[0].name} (3/3)
                        </span>
                        <span className="truncate font-mono text-[9.5px] text-[#6ee7b7]">
                          {activeSetBonuses[0].description}
                        </span>
                      </div>
                    )}

                    {/* 6 Colored Elemental Resistance Badges */}
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-[#8ba5c9]">
                        <span>Element Dirençleri</span>
                        {activeSetBonuses.length > 0 && (
                          <span className="text-[#fde68a]">★ Set Aktif</span>
                        )}
                      </div>
                      <div
                        data-testid="element-resistance-matrix"
                        className="grid grid-cols-3 gap-1"
                      >
                        {PLAYABLE_ELEMENTS.map((elId) => {
                          const el = getElementById(elId);
                          const colorHex = el?.colorHex ?? '#94a3b8';
                          const name = el?.name ?? elId;
                          const baseRes = derived.equipmentResistances[elId] ?? 0;
                          const potionBonus =
                            elId === 'fire' && combat.fireResistRemainingMs > 0 ? 0.5 : 0;
                          const totalPct = Math.round((baseRes + potionBonus) * 100);
                          return (
                            <div
                              key={elId}
                              className="flex items-center justify-between border bg-[#091121] px-1.5 py-0.5 text-[10px]"
                              style={{ borderColor: totalPct > 0 ? `${colorHex}80` : '#20314d' }}
                            >
                              <span className="truncate font-semibold" style={{ color: colorHex }}>
                                {name}
                              </span>
                              <span
                                className={`font-mono font-bold ${
                                  totalPct > 0 ? 'text-white' : 'text-[#5b7396]'
                                }`}
                              >
                                %{totalPct}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {charTab === 'stats' && (
                  <div data-testid="character-base-stats" className="flex flex-col gap-1">
                    <div className="mb-0.5 flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-[#8ba5c9]">Seviye Nitelik Dağılımı</span>
                      {combat.unspentStatPoints > 0 ? (
                        <span className="font-mono font-extrabold text-[#fef08a]">
                          +{combat.unspentStatPoints} Boş Puan
                        </span>
                      ) : (
                        <span className="font-mono text-[#6d85aa]">0 puan</span>
                      )}
                    </div>
                    {BASE_STAT_ROWS.map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-1.5 border border-[#1f304c] bg-[#0a1324] px-2 py-1 text-[10.5px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-extrabold" style={{ color: row.accent }}>
                            {row.short}
                          </span>{' '}
                          <span className="text-[#c8d8f0]">{row.label}</span>
                          <span className="ml-1 text-[9.5px] text-[#728aad]">({row.hint})</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-mono font-bold text-white">
                            {combat.baseStats[row.key]}
                          </span>
                          {combat.unspentStatPoints > 0 && (
                            <button
                              type="button"
                              data-testid={`stat-plus-${row.key}`}
                              onClick={() =>
                                eventBus.emit('UI_COMMAND', {
                                  type: 'STAT_ALLOCATE',
                                  stat: row.key,
                                })
                              }
                              className="rpg-btn-gold flex h-5 w-5 cursor-pointer items-center justify-center font-mono text-xs font-extrabold leading-none"
                            >
                              +
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {charTab === 'professions' && (
                  <div data-testid="profession-masteries-panel" className="flex flex-col gap-1.5">
                    {masteryList.length > 0 ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {masteryList.map((prof) => {
                          const pct =
                            prof.xpToNextLevel > 0
                              ? Math.min(100, Math.round((prof.xp / prof.xpToNextLevel) * 100))
                              : 100;
                          const isHoveredProf = hoveredProfession?.id === prof.id;
                          return (
                            <div
                              key={prof.id}
                              data-testid={`profession-card-${prof.id}`}
                              onMouseEnter={(e) =>
                                setHoveredProfession({
                                  id: prof.id,
                                  level: prof.level,
                                  xp: prof.xp,
                                  xpToNextLevel: prof.xpToNextLevel,
                                  x: e.clientX,
                                  y: e.clientY,
                                })
                              }
                              onMouseMove={(e) =>
                                setHoveredProfession({
                                  id: prof.id,
                                  level: prof.level,
                                  xp: prof.xp,
                                  xpToNextLevel: prof.xpToNextLevel,
                                  x: e.clientX,
                                  y: e.clientY,
                                })
                              }
                              onMouseLeave={() => setHoveredProfession(null)}
                              onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                const anchorX =
                                  e.clientX > 0 ? e.clientX : Math.round(rect.right);
                                const anchorY =
                                  e.clientY > 0 ? e.clientY : Math.round(rect.top);
                                setHoveredProfession((prev) =>
                                  prev?.id === prof.id
                                    ? null
                                    : {
                                        id: prof.id,
                                        level: prof.level,
                                        xp: prof.xp,
                                        xpToNextLevel: prof.xpToNextLevel,
                                        x: anchorX,
                                        y: anchorY,
                                      }
                                );
                              }}
                              className={`cursor-help border px-2 py-1.5 text-[10px] transition-colors ${
                                isHoveredProf
                                  ? 'border-[#60a5fa] bg-[#10203b]'
                                  : 'border-[#223452] bg-[#091223] hover:border-[#4b6a9c]'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold">
                                <span className="truncate text-[#d5e3f7]">
                                  {PROFESSION_ICONS[prof.id] ?? '⚒'}{' '}
                                  {PROFESSION_LABELS[prof.id] ?? prof.id}
                                </span>
                                <span className="font-mono text-[#4ade80]">Sv.{prof.level}</span>
                              </div>
                              <div className="rpg-bar-track mt-1.5 h-1.5 w-full overflow-hidden">
                                <div
                                  className="h-full bg-[#34d399]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <div className="mt-0.5 flex items-center justify-between font-mono text-[9px] text-[#7c95ba]">
                                <span className="text-[#6280ab]">ⓘ Detay</span>
                                <span>
                                  {prof.xp}/{prof.xpToNextLevel} XP
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="border border-[#223452] bg-[#091223] p-3 text-center text-[11px] text-[#7c95ba]">
                        Meslek verisi bekleniyor.
                      </div>
                    )}

                    {lifeSystems?.activeMealBuff && (
                      <div className="border border-[#f59e0b]/55 bg-[#322109] px-2 py-1 text-[10px] font-semibold text-[#fde68a]">
                        🍲 Aktif Yemek: {lifeSystems.activeMealBuff.name} (
                        {Math.ceil(lifeSystems.activeMealBuff.remainingMs / 1000)}s)
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT PANEL: Single-Line Toolbar + Hotbar (Top) + 10x3 Main Bag + Bottom Trash & Action Strip */}
          <div className="flex min-w-0 flex-col gap-2.5">
            {/* Single-Line Top Toolbar: Search + Category Filter Pills + Sort + Quick Stack */}
            <div className="rpg-subpanel flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2">
              <div className="relative w-36 shrink-0 sm:w-44">
                <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[#6e87ac]">
                  🔍
                </span>
                <input
                  type="text"
                  data-testid="inventory-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Eşya ara..."
                  className="w-full border border-[#2f456b] bg-[#08101f] py-1 pl-6 pr-5 text-[11px] text-[#e6eefb] placeholder-[#657ea3] focus:border-[#f2b749] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer text-[10px] text-[#8ba5c9] hover:text-white"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {FILTER_OPTIONS.map((opt) => {
                  const active = filter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`inventory-filter-${opt.id}`}
                      onClick={() => setFilter(opt.id)}
                      className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                        active
                          ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                          : 'border-[#273a5a] bg-[#0c1629] text-[#9ab1d1] hover:border-[#4c6b9c] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                {activeChest && (
                  <button
                    type="button"
                    data-testid="inventory-quick-stack-btn"
                    onClick={() =>
                      eventBus.emit('UI_COMMAND', {
                        type: 'CHEST_QUICK_STACK',
                        chestKey: activeChest.key,
                      })
                    }
                    className="rpg-btn-emerald cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                    title="Çantadaki eşleşen eşyaları açık sandığa hızlıca yığ"
                  >
                    Hızlı Yığ
                  </button>
                )}
                <button
                  type="button"
                  data-testid="inventory-sort-btn"
                  onClick={() => eventBus.emit('UI_COMMAND', { type: 'INVENTORY_SORT' })}
                  className="rpg-btn-gold cursor-pointer px-2 py-1 text-[10.5px] font-bold tracking-wide"
                  title="Ana çantayı kategori, nadirlik ve ada göre sırala (Hotbar korunur)"
                >
                  ⇅ Sırala
                </button>
                <span
                  data-testid="inventory-slot-counter"
                  className={`border border-[#2a3e60] bg-[#091223] px-1.5 py-1 font-mono text-[10.5px] font-extrabold ${
                    mainUsedCount >= mainCapacity
                      ? 'text-[#f87171]'
                      : mainUsedCount >= mainCapacity - 4
                        ? 'text-[#fbbf24]'
                        : 'text-[#4ade80]'
                  }`}
                >
                  {mainUsedCount}/{mainCapacity}
                </span>
              </div>
            </div>

            {/* Unified Bag Card: Hotbar (Top Row) + 10x3 Main Bag Grid + Terraria 4-Slot Ammo Quiver */}
            <section
              className={`rpg-subpanel flex flex-col gap-3 p-3 transition-colors ${
                quickTrashMode
                  ? 'border-2 border-[#ef4444]/85 bg-[#1b0b12]/90 shadow-[0_0_16px_rgba(239,68,68,0.22)]'
                  : ''
              }`}
            >
              {quickTrashMode && (
                <div
                  data-testid="inventory-quick-trash-banner"
                  className="flex items-center justify-between gap-2 border border-[#ef4444]/75 bg-[#3b1019] px-2.5 py-1 text-[10.5px] font-bold text-[#fecaca]"
                >
                  <span>
                    🗑 Hızlı Sil Modu Açık — Çanta/Hotbar/Sadak eşyasına tek tık doğrudan Çöp Yuvasına atar (Ekipman korunur)
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuickTrashMode(false)}
                    className="shrink-0 cursor-pointer border border-[#f87171]/70 bg-[#521522] px-1.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-[#6b1a2b]"
                  >
                    Kapat
                  </button>
                </div>
              )}

              {/* Hızlı Çubuk (Hotbar 1–0) — Immediately Accessible at Top */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <h3 className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#f2b749]">
                    Hızlı Çubuk (1–0)
                  </h3>
                  <span className="text-[9.5px] text-[#7c95ba]">
                    Aktif yuva altın çerçeveli · Sıralamadan etkilenmez
                  </span>
                </div>

                <div
                  data-testid="modal-hotbar-grid"
                  className="grid grid-cols-5 justify-items-center gap-1.5 sm:grid-cols-10"
                >
                  {snapshot.hotbar.map((slot, index) => {
                    const ref: SlotRef = { container: 'hotbar', index };
                    const isSel = isSameSlotRef(selectedRef, ref);
                    const isActiveHotbar = snapshot.selectedIndex === index;
                    const visibleMatch = matchesFilter(slot, filter, searchQuery);
                    const keyCap = index === 9 ? '0' : String(index + 1);
                    return (
                      <ItemSlotCard
                        key={`hotbar-${index}`}
                        slot={slot}
                        size="bag"
                        active={isActiveHotbar}
                        selected={isSel}
                        dimmed={Boolean(slot && !visibleMatch)}
                        keyLabel={keyCap}
                        testId={`modal-hotbar-slot-${index}`}
                        draggable={Boolean(slot) && !quickTrashMode}
                        onClick={(e) => handleSlotClick(e, ref, slot)}
                        onAuxClick={(e) => handleSlotAuxClick(e, slot)}
                        onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
                        onMouseEnter={(e) => handleHover(e, ref, slot)}
                        onMouseMove={(e) => handleHover(e, ref, slot)}
                        onMouseLeave={() => setHovered(null)}
                        onDragStart={() => handleDragStart(ref, slot)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDrop(ref)}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Subtle Engraved Divider */}
              <div className="h-px bg-gradient-to-r from-transparent via-[#30476e] to-transparent" />

              {/* Main Bag (30..60 Slots) + Specialty Pouch Tabs (Maden / Bitki) + Terraria 4-Slot Ammo Quiver */}
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start">
                <div className="min-w-0 flex-1">
                  {/* v3.7.1 Bag Tab Strip */}
                  <div
                    data-testid="inventory-bag-tabs"
                    className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        data-testid="bag-tab-main"
                        aria-pressed={bagTab === 'main'}
                        onClick={() => setBagTab('main')}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                          bagTab === 'main'
                            ? 'border-[#f2b749] bg-[#36260c] text-[#fef08a]'
                            : 'border-[#273a5a] bg-[#0c1629] text-[#9ab1d1] hover:border-[#4c6b9c] hover:text-white'
                        }`}
                      >
                        🎒 Ana Çanta ({mainUsedCount}/{mainCapacity})
                      </button>
                      <button
                        type="button"
                        data-testid="bag-tab-ore"
                        aria-pressed={bagTab === 'ore'}
                        onClick={() => setBagTab('ore')}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                          bagTab === 'ore'
                            ? 'border-[#38bdf8] bg-[#0b2740] text-[#bae6fd]'
                            : oreBagEquipped
                              ? 'border-[#1d4d73] bg-[#0a1a2b] text-[#7dd3fc] hover:border-[#38bdf8]'
                              : 'border-[#24344f] bg-[#0b1322] text-[#6f86a8] hover:border-[#46608a] hover:text-[#cbd5e1]'
                        }`}
                      >
                        ⛏ Maden ({oreUsedCount}/{SPECIALTY_POUCH_SIZE})
                      </button>
                      <button
                        type="button"
                        data-testid="bag-tab-herb"
                        aria-pressed={bagTab === 'herb'}
                        onClick={() => setBagTab('herb')}
                        className={`cursor-pointer border px-2 py-0.5 text-[10px] font-extrabold transition-colors ${
                          bagTab === 'herb'
                            ? 'border-[#34d399] bg-[#0b2f24] text-[#a7f3d0]'
                            : herbBagEquipped
                              ? 'border-[#1a5943] bg-[#092019] text-[#6ee7b7] hover:border-[#34d399]'
                              : 'border-[#24344f] bg-[#0b1322] text-[#6f86a8] hover:border-[#46608a] hover:text-[#cbd5e1]'
                        }`}
                      >
                        🌿 Bitki ({herbUsedCount}/{SPECIALTY_POUCH_SIZE})
                      </button>
                    </div>
                    {selectedRef && (
                      <span className="font-mono text-[9.5px] text-[#60a5fa]">
                        Hedef yuvaya veya Çöp Yuvasına tıkla
                      </span>
                    )}
                  </div>

                  {bagTab === 'main' ? (
                    <div
                      className={
                        mainCapacity > MAIN_INVENTORY_SIZE
                          ? 'rpg-scroll max-h-[212px] overflow-y-auto pr-1'
                          : ''
                      }
                    >
                      <div
                        data-testid="main-inventory-grid"
                        className="grid grid-cols-5 justify-items-center gap-1.5 sm:grid-cols-6 md:grid-cols-10"
                      >
                        {snapshot.main.map((slot, index) => {
                          const ref: SlotRef = { container: 'main', index };
                          const isSel = isSameSlotRef(selectedRef, ref);
                          const visibleMatch = matchesFilter(slot, filter, searchQuery);
                          return (
                            <ItemSlotCard
                              key={`main-${index}`}
                              slot={slot}
                              size="bag"
                              selected={isSel}
                              dimmed={Boolean(slot && !visibleMatch)}
                              testId={`main-slot-${index}`}
                              draggable={Boolean(slot) && !quickTrashMode}
                              onClick={(e) => handleSlotClick(e, ref, slot)}
                              onAuxClick={(e) => handleSlotAuxClick(e, slot)}
                              onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
                              onMouseEnter={(e) => handleHover(e, ref, slot)}
                              onMouseMove={(e) => handleHover(e, ref, slot)}
                              onMouseLeave={() => setHovered(null)}
                              onDragStart={() => handleDragStart(ref, slot)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={() => handleDrop(ref)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ) : (() => {
                    const isOre = bagTab === 'ore';
                    const pouchKey: 'oreBag' | 'herbBag' = isOre ? 'oreBag' : 'herbBag';
                    const pouchSlots = isOre ? oreBagSlots : herbBagSlots;
                    const pouchEquipped = isOre ? oreBagEquipped : herbBagEquipped;
                    const pouchAuto = isOre ? oreBagAutoPickup : herbBagAutoPickup;
                    return (
                      <div
                        data-testid={isOre ? 'ore-pouch-panel' : 'herb-pouch-panel'}
                        className="space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 border border-[#253a5c] bg-[#081224] px-2 py-1 text-[10px]">
                          <span className="font-semibold text-[#cbd5e1]">
                            {isOre
                              ? '⛏ Cevherler, Külçeler & Değerli Taşlar (Üretimde Otomatik Kullanılır)'
                              : '🌿 Şifalı Bitkiler, Tohumlar & Mantarlar (Üretimde Otomatik Kullanılır)'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              data-testid="pouch-autopickup-toggle"
                              aria-pressed={pouchAuto}
                              onClick={() =>
                                eventBus.emit('UI_COMMAND', {
                                  type: 'BAG_TOGGLE_AUTO_PICKUP',
                                  pouch: pouchKey,
                                })
                              }
                              className={`cursor-pointer border px-1.5 py-0.5 text-[9.5px] font-bold transition-colors ${
                                pouchAuto
                                  ? 'border-[#22c55e] bg-[#0c2d21] text-[#86efac]'
                                  : 'border-[#475569] bg-[#131d2f] text-[#94a3b8]'
                              }`}
                            >
                              Oto-Topla: {pouchAuto ? 'AÇIK' : 'KAPALI'}
                            </button>
                            <button
                              type="button"
                              data-testid="pouch-quick-transfer-btn"
                              onClick={() =>
                                eventBus.emit('UI_COMMAND', {
                                  type: 'BAG_QUICK_TRANSFER_TO_POUCH',
                                  pouch: pouchKey,
                                })
                              }
                              className="rpg-btn-gold cursor-pointer px-1.5 py-0.5 text-[9.5px] font-bold"
                            >
                              ⬇ Çantadan Aktar
                            </button>
                            <button
                              type="button"
                              data-testid="pouch-sort-btn"
                              onClick={() =>
                                eventBus.emit('UI_COMMAND', {
                                  type: 'BAG_SORT_POUCH',
                                  pouch: pouchKey,
                                })
                              }
                              className="rpg-btn cursor-pointer px-1.5 py-0.5 text-[9.5px] font-bold"
                            >
                              ⇅ Sırala
                            </button>
                          </div>
                        </div>

                        {!pouchEquipped && (
                          <div className="border border-[#f59e0b]/55 bg-[#261a08] px-2 py-1 text-[10px] text-[#fde68a]">
                            ⓘ {isOre ? 'Maden Çantası' : 'Bitki Çantası'} sol ekipman paneline kuşanıldığında yerden toplanan eşyalar otomatik buraya aktarılır.
                          </div>
                        )}

                        <div
                          data-testid={isOre ? 'ore-pouch-grid' : 'herb-pouch-grid'}
                          className="grid grid-cols-6 justify-items-center gap-1.5 sm:grid-cols-9"
                        >
                          {pouchSlots.map((slot, index) => {
                            const ref: SlotRef = { container: pouchKey, index };
                            const isSel = isSameSlotRef(selectedRef, ref);
                            const visibleMatch = matchesFilter(slot, filter, searchQuery);
                            return (
                              <ItemSlotCard
                                key={`${pouchKey}-${index}`}
                                slot={slot}
                                size="bag"
                                selected={isSel}
                                dimmed={Boolean(slot && !visibleMatch)}
                                testId={`${pouchKey}-slot-${index}`}
                                draggable={Boolean(slot) && !quickTrashMode}
                                onClick={(e) => handleSlotClick(e, ref, slot)}
                                onAuxClick={(e) => handleSlotAuxClick(e, slot)}
                                onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
                                onMouseEnter={(e) => handleHover(e, ref, slot)}
                                onMouseMove={(e) => handleHover(e, ref, slot)}
                                onMouseLeave={() => setHovered(null)}
                                onDragStart={() => handleDragStart(ref, slot)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => handleDrop(ref)}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* v3.4.1 Terraria-Style 4-Slot Ammo Quiver (🏹 Sadak) */}
                <aside
                  data-testid="ammo-quiver-section"
                  className="shrink-0 border border-[#3a4f78] bg-[#0a1324] px-2 py-1.5 lg:w-[66px]"
                >
                  <div className="mb-1 flex items-center justify-between gap-1 lg:flex-col lg:items-center">
                    <h3 className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#fbbf24]">
                      🏹 Sadak
                    </h3>
                    <span className="font-mono text-[9px] font-bold text-[#93c5fd]">
                      {ammoUsedCount}/{AMMO_SLOTS_SIZE}
                    </span>
                  </div>
                  <div
                    data-testid="ammo-quiver-grid"
                    className="grid grid-cols-4 justify-items-center gap-1.5 lg:grid-cols-1 lg:gap-1"
                  >
                    {ammoSlots.map((slot, index) => {
                      const ref: SlotRef = { container: 'ammo', index };
                      const isSel = isSameSlotRef(selectedRef, ref);
                      const visibleMatch = matchesFilter(slot, filter, searchQuery);
                      return (
                        <ItemSlotCard
                          key={`ammo-${index}`}
                          slot={slot}
                          size="sm"
                          active={index === 0 && Boolean(slot)}
                          selected={isSel}
                          dimmed={Boolean(slot && !visibleMatch)}
                          keyLabel={String(index + 1)}
                          placeholderIcon={renderAmmoGhostIcon()}
                          testId={`ammo-slot-${index}`}
                          title={`Sadak Yuvası ${index + 1} (Yalnızca Ok · Yukarıdan Aşağıya Öncelik)`}
                          draggable={Boolean(slot) && !quickTrashMode}
                          onClick={(e) => handleSlotClick(e, ref, slot)}
                          onAuxClick={(e) => handleSlotAuxClick(e, slot)}
                          onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
                          onMouseEnter={(e) => handleHover(e, ref, slot)}
                          onMouseMove={(e) => handleHover(e, ref, slot)}
                          onMouseLeave={() => setHovered(null)}
                          onDragStart={() => handleDragStart(ref, slot)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDrop(ref)}
                        />
                      );
                    })}
                  </div>
                </aside>
              </div>
            </section>

            {/* Bottom Utility Row: Selected Item Quick Actions (Left) + Terraria Trash Slot (Right) */}
            <div className="flex items-stretch justify-between gap-2.5">
              {selectedRef && selectedSlotData && selectedItemDef ? (
                <section
                  data-testid="inventory-selected-actions"
                  className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 border-2 border-[#3b82f6]/75 bg-[#0f1c35] px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <PixelIcon
                      iconKey={selectedItemDef.iconKey}
                      size={22}
                      alt={selectedItemDef.name}
                      className="pixel-icon shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[11.5px] font-extrabold text-white">
                        {selectedItemDef.name}
                        {selectedSlotData.upgradeLevel > 0 ? ` +${selectedSlotData.upgradeLevel}` : ''}
                        {selectedSlotData.count > 1 ? ` ×${selectedSlotData.count}` : ''}
                      </div>
                      <div className="text-[9.5px] text-[#93c5fd]">
                        Taşımak için hedef yuvaya veya silmek için Çöp Yuvasına tıkla
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      data-testid="inventory-inspect-codex-btn"
                      onClick={() => handleInspectInCodex(selectedItemDef.id)}
                      className="cursor-pointer border border-[#c084fc] bg-[#2e1052] px-2 py-1 text-[10.5px] font-bold text-[#f5d0fe] hover:border-[#e879f9] hover:bg-[#431875] hover:text-white"
                    >
                      🔍 Kodeks&apos;te İncele
                    </button>
                    {selectedRef.container === 'equipment' ? (
                      <button
                        type="button"
                        onClick={() => executeQuickTransfer(selectedRef, selectedSlotData)}
                        className="rpg-btn-gold cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                      >
                        Çıkar
                      </button>
                    ) : (
                      <>
                        {selectedItemDef.armorSlot &&
                          (selectedRef.container === 'hotbar' || selectedRef.container === 'main') && (
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedRef.container !== 'hotbar' && selectedRef.container !== 'main') {
                                  return;
                                }
                                eventBus.emit('UI_COMMAND', {
                                  type: 'INVENTORY_EQUIP',
                                  container: selectedRef.container,
                                  index: selectedRef.index,
                                });
                                setSelectedRef(null);
                              }}
                              className="rpg-btn-gold cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                            >
                              Kuşan
                            </button>
                          )}
                        {isUsableFromInventory(selectedItemDef) &&
                          (selectedRef.container === 'hotbar' || selectedRef.container === 'main') && (
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedRef.container !== 'hotbar' && selectedRef.container !== 'main') {
                                  return;
                                }
                                eventBus.emit('UI_COMMAND', {
                                  type: 'INVENTORY_USE_SLOT',
                                  container: selectedRef.container,
                                  index: selectedRef.index,
                                });
                                if (selectedSlotData.count <= 1) {
                                  setSelectedRef(null);
                                }
                              }}
                              className="rpg-btn-emerald cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                            >
                              Kullan
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => executeQuickTransfer(selectedRef, selectedSlotData)}
                          className="rpg-btn cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                        >
                          {activeChest && selectedRef.container !== 'chest'
                            ? 'Sandığa'
                            : selectedRef.container === 'ammo' ||
                                selectedRef.container === 'chest' ||
                                selectedRef.container === 'oreBag' ||
                                selectedRef.container === 'herbBag'
                              ? 'Çantaya'
                              : isAmmoItem(selectedSlotData.itemId)
                                ? 'Sadağa'
                                : selectedRef.container === 'hotbar'
                                  ? 'Çantaya'
                                  : 'Hotbar'}
                        </button>
                        {selectedSlotData.count >= 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              eventBus.emit('UI_COMMAND', {
                                type: 'INVENTORY_SPLIT_STACK',
                                ref: selectedRef,
                              });
                              setSelectedRef(null);
                            }}
                            className="rpg-btn cursor-pointer px-2 py-1 text-[10.5px] font-bold"
                          >
                            Böl
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        eventBus.emit('UI_COMMAND', {
                          type: 'INVENTORY_TRASH_SLOT',
                          ref: selectedRef,
                        });
                        setSelectedRef(null);
                      }}
                      className="cursor-pointer border border-[#ef4444]/70 bg-[#3a1219] px-2 py-1 text-[10.5px] font-bold text-[#fca5a5] hover:bg-[#521822]"
                    >
                      🗑 Çöp
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedRef(null)}
                      className="rpg-btn cursor-pointer px-1.5 py-1 text-[10.5px] text-[#9cb3d4]"
                    >
                      ✕
                    </button>
                  </div>
                </section>
              ) : (
                <div className="rpg-subpanel flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2 text-[10.5px] text-[#8ba5c9]">
                  <div className="truncate">
                    💡 <strong className="text-[#fca5a5]">Ctrl/Alt+Tık</strong> veya{' '}
                    <strong className="text-[#fca5a5]">Hızlı Sil</strong> ile tek tıkta çöpe at — son eşya geri alınabilir.
                  </div>
                  {lifeSystems?.activeMealBuff && (
                    <span className="shrink-0 border border-[#f59e0b]/55 bg-[#322109] px-1.5 py-0.5 text-[10px] font-semibold text-[#fde68a]">
                      🍲 {lifeSystems.activeMealBuff.name} (
                      {Math.ceil(lifeSystems.activeMealBuff.remainingMs / 1000)}s)
                    </span>
                  )}
                </div>
              )}

              {/* Terraria-Style Quick Trash Mode Toggle + Trash Slot */}
              <div className="rpg-subpanel flex shrink-0 items-center gap-2 px-2.5 py-1.5">
                <button
                  type="button"
                  data-testid="inventory-quick-trash-toggle"
                  aria-pressed={quickTrashMode}
                  onClick={() => {
                    setQuickTrashMode((prev) => !prev);
                    setSelectedRef(null);
                  }}
                  title="Hızlı Sil Modu: Açıkken çanta/hotbar/sadak eşyalarına tek tık doğrudan Çöp Yuvasına gönderir"
                  className={`cursor-pointer border px-2 py-1.5 text-[10px] font-extrabold leading-tight transition-colors ${
                    quickTrashMode
                      ? 'border-[#f87171] bg-[#7f1d1d] text-white shadow-[0_0_10px_rgba(239,68,68,0.45)]'
                      : 'border-[#5a2936] bg-[#24101a] text-[#fca5a5] hover:border-[#ef4444] hover:bg-[#3a1219]'
                  }`}
                >
                  🗑 {quickTrashMode ? 'Hızlı Sil: AÇIK' : 'Hızlı Sil'}
                </button>
                <div className="hidden text-right leading-tight sm:block">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#fca5a5]">
                    Çöp
                  </div>
                  <div className="text-[9px] text-[#8ba5c9]">
                    {trashSlot ? 'Tıkla: Geri Al' : 'Sürükle / At'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="inventory-trash-slot"
                  title={
                    trashDef
                      ? `Son silinen: ${trashDef.name} (Tıkla: Geri Al)`
                      : 'Çöp Yuvası: İstenmeyen eşyayı sürükle veya seçip tıkla'
                  }
                  onClick={handleTrashClick}
                  onMouseEnter={(e) => handleHover(e, 'trash', trashSlot)}
                  onMouseMove={(e) => handleHover(e, 'trash', trashSlot)}
                  onMouseLeave={() => setHovered(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDropOnTrash}
                  className={`relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center border-2 transition-colors ${
                    selectedRef
                      ? 'border-[#ef4444] bg-[#3a1219] shadow-[0_0_10px_rgba(239,68,68,0.35)]'
                      : trashSlot
                        ? 'border-[#f59e0b]/80 bg-[#2a1912] hover:border-[#fde047]'
                        : 'border-[#5a2936] bg-[#190c14] hover:border-[#ef4444]/75'
                  }`}
                >
                  {trashSlot && trashDef ? (
                    <>
                      <PixelIcon
                        iconKey={trashDef.iconKey}
                        size={26}
                        alt={trashDef.name}
                        className="pixel-icon pointer-events-none opacity-80"
                      />
                      <span className="pointer-events-none absolute left-0.5 top-0 text-[9px] font-extrabold text-[#fde047]">
                        ↺
                      </span>
                      {trashSlot.count > 1 && (
                        <span className="pointer-events-none absolute bottom-0 right-0.5 font-mono text-[9.5px] font-extrabold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]">
                          {trashSlot.count}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="pointer-events-none text-lg opacity-70" aria-hidden="true">
                      🗑
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* OPTIONAL 3RD COLUMN: Open Chest Panel */}
          {activeChest && (
            <section
              data-testid="chest-panel"
              className="rpg-subpanel flex flex-col gap-2 p-2.5"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-extrabold text-[#f2b749]">
                    {activeChest.name}
                  </h3>
                  <p className="text-[10px] text-[#8ba5c9]">
                    Kademe {activeChest.tier} · {activeChest.capacity} Yuva
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="chest-quick-stack-btn"
                    onClick={() =>
                      eventBus.emit('UI_COMMAND', {
                        type: 'CHEST_QUICK_STACK',
                        chestKey: activeChest.key,
                      })
                    }
                    className="rpg-btn cursor-pointer px-1.5 py-0.5 text-[10px] font-bold"
                    title="Çantadaki eşleşen yığınları sandığa aktar"
                  >
                    Yığ
                  </button>
                  <button
                    type="button"
                    data-testid="chest-sort-btn"
                    onClick={() =>
                      eventBus.emit('UI_COMMAND', {
                        type: 'CHEST_SORT',
                        chestKey: activeChest.key,
                      })
                    }
                    className="rpg-btn cursor-pointer px-1.5 py-0.5 text-[10px] font-bold"
                  >
                    ⇅
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-5 justify-items-center gap-1">
                {activeChest.slots.map((slot, index) => {
                  const ref: SlotRef = {
                    container: 'chest',
                    chestKey: activeChest.key,
                    index,
                  };
                  const isSel = isSameSlotRef(selectedRef, ref);
                  return (
                    <ItemSlotCard
                      key={`chest-${index}`}
                      slot={slot}
                      size="sm"
                      selected={isSel}
                      testId={`chest-slot-${index}`}
                      draggable={Boolean(slot)}
                      onClick={(e) => handleSlotClick(e, ref, slot)}
                      onAuxClick={(e) => handleSlotAuxClick(e, slot)}
                      onContextMenu={(e) => handleSlotContextMenu(e, ref, slot)}
                      onMouseEnter={(e) => handleHover(e, ref, slot)}
                      onMouseMove={(e) => handleHover(e, ref, slot)}
                      onMouseLeave={() => setHovered(null)}
                      onDragStart={() => handleDragStart(ref, slot)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDrop(ref)}
                    />
                  );
                })}
              </div>

              {chestUpgradeEval && (
                <div
                  data-testid="chest-upgrade-panel"
                  className="mt-auto space-y-1.5 border-t border-[#253757] pt-2"
                >
                  {chestUpgradeEval.isMaxTier || !chestUpgradeEval.cost ? (
                    <div
                      data-testid="chest-max-tier-badge"
                      className="border border-[#34d399]/50 bg-[#0d281f] px-2 py-1.5 text-center text-[10.5px] font-extrabold text-[#86efac]"
                    >
                      ✓ Maksimum Kademe ({activeChest.capacity} Yuva)
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[9.5px] font-bold text-[#9cb3d4]">
                        <span>Sonraki: {chestUpgradeEval.cost.nextName}</span>
                        <span className="font-mono text-[#fde68a]">
                          +{chestUpgradeEval.cost.addedSlots} Yuva ({chestUpgradeEval.cost.nextCapacity})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[9.5px]">
                        {chestUpgradeEval.itemChecks.map((check) => {
                          const reqDef = getItemById(check.itemId);
                          return (
                            <span
                              key={check.itemId}
                              data-testid={`chest-upgrade-req-${check.itemId}`}
                              className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono font-bold ${
                                check.enough
                                  ? 'border-[#22c55e]/60 bg-[#0c291f] text-[#86efac]'
                                  : 'border-[#ef4444]/65 bg-[#2c1118] text-[#fca5a5]'
                              }`}
                            >
                              {reqDef && (
                                <PixelIcon
                                  iconKey={reqDef.iconKey}
                                  size={12}
                                  alt={reqDef.name}
                                  className="pixel-icon shrink-0"
                                />
                              )}
                              <span>
                                {reqDef?.name ?? check.itemId} {check.owned}/{check.required}
                              </span>
                            </span>
                          );
                        })}
                        <span
                          data-testid="chest-upgrade-req-copper"
                          className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono font-bold ${
                            chestUpgradeEval.copperEnough
                              ? 'border-[#22c55e]/60 bg-[#0c291f] text-[#fde68a]'
                              : 'border-[#ef4444]/65 bg-[#2c1118] text-[#fca5a5]'
                          }`}
                        >
                          🪙 {formatCopperCoins(chestUpgradeEval.cost.copperCost)}
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid="chest-upgrade-btn"
                        disabled={!chestUpgradeEval.canAfford}
                        title={
                          chestUpgradeEval.canAfford
                            ? `${chestUpgradeEval.cost.nextName} yükseltmesini uygula`
                            : `Eksik: ${chestUpgradeEval.missingSummary}`
                        }
                        onClick={() =>
                          eventBus.emit('UI_COMMAND', {
                            type: 'CHEST_UPGRADE',
                            chestKey: activeChest.key,
                          })
                        }
                        className="rpg-btn-gold w-full cursor-pointer px-2 py-1 text-[10.5px] font-bold disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b] disabled:opacity-75"
                      >
                        ⬆ Yükselt ({chestUpgradeEval.cost.nextCapacity} Yuva)
                      </button>
                      {!chestUpgradeEval.canAfford && chestUpgradeEval.missingSummary && (
                        <div
                          data-testid="chest-upgrade-missing-hint"
                          className="text-[9px] leading-tight text-[#fca5a5]"
                        >
                          Eksik: {chestUpgradeEval.missingSummary}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </RpgModalShell>

      {hovered && tooltipMeta && (
        <ItemTooltip
          slot={hovered.slot}
          anchorX={hovered.x}
          anchorY={hovered.y}
          contextHint={tooltipMeta.contextHint}
          comparisonLines={tooltipMeta.comparisonLines}
          equipment={snapshot.equipment}
          linkedChestPos={linkedChestPos}
        />
      )}

      {hoveredProfession && (() => {
        const info = getProfessionTooltipInfo(hoveredProfession.id, hoveredProfession.level);
        const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
        const viewportH = typeof window !== 'undefined' ? window.innerHeight : 900;
        const pos = clampTooltipPosition(
          hoveredProfession.x,
          hoveredProfession.y,
          276,
          176,
          viewportW,
          viewportH,
          12
        );
        return (
          <div
            data-testid="profession-tooltip"
            style={{
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              width: '276px',
              borderColor: info.accentHex,
            }}
            className="rpg-tooltip pointer-events-none fixed z-50 p-2.5 text-left text-[11px] text-[#e6eefb]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-xs" style={{ color: info.accentHex }}>
                {PROFESSION_ICONS[info.id] ?? '⚒'} {info.name}
              </span>
              <span className="font-mono text-[10px] font-bold text-[#4ade80]">
                Sv.{info.level} · {hoveredProfession.xp}/{hoveredProfession.xpToNextLevel} XP
              </span>
            </div>
            <div className="rpg-divider-gold my-1.5" />
            <div className="space-y-1.5 text-[10.5px] leading-snug">
              <div>
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#8ba5c9]">
                  Mevcut Etki
                </div>
                <div className="font-semibold text-[#86efac]">{info.currentEffect}</div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#8ba5c9]">
                  XP Kazanımı
                </div>
                <div className="text-[#cbd5e1]">{info.xpSource}</div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#8ba5c9]">
                  Sonraki Seviye
                </div>
                <div className="font-semibold text-[#fde68a]">{info.nextLevelBonus}</div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
