import { isGemId } from '../data/GemRegistry';
import type {
  ChestData,
  InventorySlot,
  ItemData,
  TileCoord,
} from '../data/types';
import { normalizePurity } from './itemQualityLogic';

export const BASE_MAIN_INVENTORY_SIZE = 30;
export const MAX_MAIN_INVENTORY_SIZE = 60;
export const SPECIALTY_POUCH_SIZE = 18;

export const BACKPACK_BONUS_SLOTS: Readonly<Record<string, number>> = Object.freeze({
  backpack_small: 10,
  backpack_medium: 20,
  backpack_large: 30,
});

export interface BackpackShrinkCheckResult {
  readonly ok: boolean;
  readonly targetCapacity: number;
  readonly compactedMain: Array<InventorySlot | null>;
  readonly relocatedCount: number;
  readonly overflowCount: number;
  readonly warningMessage: string | null;
}

export interface StorageTooltipLine {
  readonly icon: string;
  readonly text: string;
  readonly colorHex: string;
}

export interface LinkedChestResolution {
  readonly ok: boolean;
  readonly chest: ChestData | null;
  readonly shouldClearLink: boolean;
  readonly message: string | null;
}

const ORE_POUCH_EXPLICIT_IDS = new Set<string>([
  'coal',
  'obsidian',
  'crystal_shard',
  'echo_shard',
  'blood_shard',
  'prism_dust',
  'meteor_ore',
  'meteor_ingot',
  'meteor_bar',
  'copper_ore',
  'iron_ore',
  'gold_ore',
  'fire_iron_ore',
  'water_silver_ore',
  'earth_ore',
  'frost_iron_ore',
  'thunder_ore',
  'copper_ingot',
  'iron_ingot',
  'gold_ingot',
  'fire_iron_ingot',
  'water_silver_ingot',
  'frost_iron_ingot',
  'volt_ingot',
  'fire_crystal',
  'coral_crystal',
  'sky_crystal',
  'frost_crystal',
  'lightning_crystal',
]);

const HERB_POUCH_EXPLICIT_IDS = new Set<string>([
  'healing_herb',
  'plant_fiber',
  'wheat_seed',
  'carrot_seed',
  'herb_seed',
  'fire_pepper_seed',
  'frost_berry_seed',
  'wheat',
  'carrot',
  'fire_pepper',
  'frost_berry',
  'glowing_mushroom',
  'ember_bloom',
  'wild_flower_red',
  'wild_flower_blue',
  'forest_mushroom',
  'frost_shrub',
  'coastal_reeds',
  'ash_sapling',
  'pine_sapling',
  'palm_sapling',
  'sapling',
]);

/**
 * Resolves the active Main Inventory slot capacity based on the equipped backpack item ID.
 * - None / unrecognized: 30
 * - backpack_small: 40 (+10)
 * - backpack_medium: 50 (+20)
 * - backpack_large: 60 (+30)
 */
export function resolveMainInventoryCapacity(
  backpackItemId?: string | null
): number {
  if (!backpackItemId) {
    return BASE_MAIN_INVENTORY_SIZE;
  }
  const bonus = BACKPACK_BONUS_SLOTS[backpackItemId] ?? 0;
  return Math.max(
    BASE_MAIN_INVENTORY_SIZE,
    Math.min(MAX_MAIN_INVENTORY_SIZE, BASE_MAIN_INVENTORY_SIZE + bonus)
  );
}

/**
 * Clones a slot preserving every purity/quality/upgrade/enchant/gem attribute.
 */
function cloneStorageSlot(slot: InventorySlot, countOverride?: number): InventorySlot {
  const normalizedPurity = normalizePurity(slot.purity);
  return {
    itemId: slot.itemId,
    count: countOverride !== undefined ? countOverride : slot.count,
    rarity: slot.rarity,
    ...(slot.rolledRarity ? { rolledRarity: slot.rolledRarity } : {}),
    ...(normalizedPurity ? { purity: normalizedPurity } : {}),
    upgradeLevel: slot.upgradeLevel,
    ...(slot.enchantId ? { enchantId: slot.enchantId } : {}),
    ...(slot.socketedGems && slot.socketedGems.length > 0
      ? { socketedGems: [...slot.socketedGems] }
      : {}),
  };
}

/**
 * Checks whether two slots share an identical stack signature (including purity, rarity, rolledRarity,
 * upgradeLevel, enchantId, and socketedGems). Matches InventorySystem.canSlotsStackTogether strictly.
 */
export function canStorageSlotsStack(a: InventorySlot, b: InventorySlot): boolean {
  if (a.itemId !== b.itemId) {
    return false;
  }
  if (a.rarity !== b.rarity || a.rolledRarity !== b.rolledRarity) {
    return false;
  }
  if (normalizePurity(a.purity) !== normalizePurity(b.purity)) {
    return false;
  }
  if (a.upgradeLevel !== b.upgradeLevel || a.enchantId !== b.enchantId) {
    return false;
  }
  const gemsA = a.socketedGems ?? [];
  const gemsB = b.socketedGems ?? [];
  if (gemsA.length !== gemsB.length) {
    return false;
  }
  for (let i = 0; i < gemsA.length; i += 1) {
    if (gemsA[i] !== gemsB[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Lossless backpack unequip / downgrade guard:
 * - If expanding or equal capacity, copies all slots and pads trailing nulls.
 * - If shrinking, tries to relocate every occupied upper slot (index >= targetCapacity)
 *   into empty lower slots (0..targetCapacity-1).
 * - If even 1 upper slot cannot be relocated cleanly, BLOCKS the shrink/unequip and
 *   returns a clear Turkish warning message — NEVER deletes items!
 */
export function canUnequipOrShrinkBackpack(
  mainSlots: ReadonlyArray<InventorySlot | null>,
  targetCapacity: number
): BackpackShrinkCheckResult {
  const clampedTarget = Math.max(
    BASE_MAIN_INVENTORY_SIZE,
    Math.min(MAX_MAIN_INVENTORY_SIZE, Math.floor(targetCapacity))
  );

  if (mainSlots.length <= clampedTarget) {
    const padded = new Array<InventorySlot | null>(clampedTarget).fill(null);
    for (let i = 0; i < mainSlots.length; i += 1) {
      padded[i] = mainSlots[i] ? cloneStorageSlot(mainSlots[i]!) : null;
    }
    return {
      ok: true,
      targetCapacity: clampedTarget,
      compactedMain: padded,
      relocatedCount: 0,
      overflowCount: 0,
      warningMessage: null,
    };
  }

  const nextMain = new Array<InventorySlot | null>(clampedTarget).fill(null);
  for (let i = 0; i < clampedTarget; i += 1) {
    nextMain[i] = mainSlots[i] ? cloneStorageSlot(mainSlots[i]!) : null;
  }

  let relocatedCount = 0;
  let overflowCount = 0;

  for (let i = clampedTarget; i < mainSlots.length; i += 1) {
    const upperSlot = mainSlots[i];
    if (!upperSlot || upperSlot.count <= 0) {
      continue;
    }
    const emptyIdx = nextMain.findIndex((s) => s === null);
    if (emptyIdx !== -1) {
      nextMain[emptyIdx] = cloneStorageSlot(upperSlot);
      relocatedCount += 1;
    } else {
      overflowCount += 1;
    }
  }

  if (overflowCount > 0) {
    return {
      ok: false,
      targetCapacity: clampedTarget,
      compactedMain: mainSlots.map((s) => (s ? cloneStorageSlot(s) : null)),
      relocatedCount: 0,
      overflowCount,
      warningMessage: `Önce son ${overflowCount} yuvadaki eşyaları boşalt!`,
    };
  }

  return {
    ok: true,
    targetCapacity: clampedTarget,
    compactedMain: nextMain,
    relocatedCount,
    overflowCount: 0,
    warningMessage: null,
  };
}

/**
 * Returns true if the item belongs in the Ore Pouch (Maden Çantası):
 * raw ores, smelted ingots/bars, cut gems, elemental crystals, coal, obsidian, meteor ore/ingot.
 */
export function isOreBagEligible(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  const id = itemDef.id;
  if (itemDef.storageRole !== undefined) {
    return false;
  }
  if (ORE_POUCH_EXPLICIT_IDS.has(id) || isGemId(id)) {
    return true;
  }
  if (
    id.endsWith('_ore') ||
    id.endsWith('_ingot') ||
    id.endsWith('_bar') ||
    id.endsWith('_crystal')
  ) {
    return true;
  }
  return false;
}

/**
 * Returns true if the item belongs in the Herb Pouch (Bitki Çantası):
 * healing herbs, seeds, mushrooms, flowers, farmed crops, saplings, and natural plant fibers.
 */
export function isHerbBagEligible(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  const id = itemDef.id;
  if (itemDef.storageRole !== undefined) {
    return false;
  }
  if (HERB_POUCH_EXPLICIT_IDS.has(id)) {
    return true;
  }
  if (
    id.endsWith('_seed') ||
    id.endsWith('_herb') ||
    id.endsWith('_mushroom') ||
    id.endsWith('_flower') ||
    id.endsWith('_bloom') ||
    id.endsWith('_sapling')
  ) {
    return true;
  }
  return false;
}

export interface PouchDepositResult {
  readonly added: number;
  readonly leftover: number;
  readonly routedToPouch: boolean;
}

/**
 * Attempts to deposit an incoming item stack into a specialty pouch slot array,
 * merging into strictly compatible stacks (same purity/metadata) first, then empty slots.
 */
export function depositIntoSpecialtyPouch(
  pouchSlots: Array<InventorySlot | null>,
  incoming: InventorySlot,
  stackLimit: number
): PouchDepositResult {
  const safeLimit = Math.max(1, Math.floor(stackLimit));
  let remaining = Math.floor(incoming.count);
  if (remaining <= 0) {
    return { added: 0, leftover: 0, routedToPouch: false };
  }

  // Pass 1: Merge into matching stacks (purity preserved!)
  for (let i = 0; i < pouchSlots.length && remaining > 0; i += 1) {
    const existing = pouchSlots[i];
    if (!existing || !canStorageSlotsStack(existing, incoming) || existing.count >= safeLimit) {
      continue;
    }
    const space = safeLimit - existing.count;
    const toAdd = Math.min(space, remaining);
    pouchSlots[i] = cloneStorageSlot(existing, existing.count + toAdd);
    remaining -= toAdd;
  }

  // Pass 2: Fill empty slots
  for (let i = 0; i < pouchSlots.length && remaining > 0; i += 1) {
    if (pouchSlots[i] !== null) {
      continue;
    }
    const toAdd = Math.min(safeLimit, remaining);
    pouchSlots[i] = cloneStorageSlot(incoming, toAdd);
    remaining -= toAdd;
  }

  const added = Math.floor(incoming.count) - remaining;
  return {
    added,
    leftover: remaining,
    routedToPouch: added > 0,
  };
}

export interface RoutePickupWithBagsInput {
  readonly incoming: InventorySlot;
  readonly itemDef: ItemData;
  readonly oreBagEquipped: boolean;
  readonly oreBagAutoPickup: boolean;
  readonly oreBagSlots: ReadonlyArray<InventorySlot | null>;
  readonly herbBagEquipped: boolean;
  readonly herbBagAutoPickup: boolean;
  readonly herbBagSlots: ReadonlyArray<InventorySlot | null>;
}

export interface RoutePickupWithBagsResult {
  readonly targetPouch: 'oreBag' | 'herbBag' | null;
  readonly addedToPouch: number;
  readonly overflowCount: number;
  readonly nextOreBagSlots: Array<InventorySlot | null>;
  readonly nextHerbBagSlots: Array<InventorySlot | null>;
}

/**
 * Pure auto-pickup router:
 * - If Ore Pouch is equipped + auto-pickup enabled + item is ore-eligible -> fill Ore Pouch first.
 * - Else if Herb Pouch is equipped + auto-pickup enabled + item is herb-eligible -> fill Herb Pouch first.
 * - Any remaining overflow count is returned cleanly for hotbar/main inventory insertion.
 */
export function routePickupWithBags(
  input: RoutePickupWithBagsInput
): RoutePickupWithBagsResult {
  const nextOre = input.oreBagSlots.map((s) => (s ? cloneStorageSlot(s) : null));
  const nextHerb = input.herbBagSlots.map((s) => (s ? cloneStorageSlot(s) : null));

  if (input.oreBagEquipped && input.oreBagAutoPickup && isOreBagEligible(input.itemDef)) {
    const res = depositIntoSpecialtyPouch(nextOre, input.incoming, input.itemDef.stackLimit);
    return {
      targetPouch: 'oreBag',
      addedToPouch: res.added,
      overflowCount: res.leftover,
      nextOreBagSlots: nextOre,
      nextHerbBagSlots: nextHerb,
    };
  }

  if (input.herbBagEquipped && input.herbBagAutoPickup && isHerbBagEligible(input.itemDef)) {
    const res = depositIntoSpecialtyPouch(nextHerb, input.incoming, input.itemDef.stackLimit);
    return {
      targetPouch: 'herbBag',
      addedToPouch: res.added,
      overflowCount: res.leftover,
      nextOreBagSlots: nextOre,
      nextHerbBagSlots: nextHerb,
    };
  }

  return {
    targetPouch: null,
    addedToPouch: 0,
    overflowCount: Math.max(0, Math.floor(input.incoming.count)),
    nextOreBagSlots: nextOre,
    nextHerbBagSlots: nextHerb,
  };
}

/**
 * Validates and resolves a Dimensional Linked Chest Bag target coordinate against live world & chest state.
 * If the chest was broken or no longer exists, returns `shouldClearLink: true` with a safe Turkish message.
 */
export function resolveLinkedChest(
  linkedChestPos: TileCoord | null | undefined,
  getChestAt: (x: number, y: number) => ChestData | null,
  isWorldChestTile?: (x: number, y: number) => boolean
): LinkedChestResolution {
  if (!linkedChestPos) {
    return {
      ok: false,
      chest: null,
      shouldClearLink: false,
      message: 'Bağlı sandık yok — herhangi bir sandığa sağ tıklayarak bu keseyi bağla.',
    };
  }

  const tx = Math.floor(linkedChestPos.x);
  const ty = Math.floor(linkedChestPos.y);
  const worldHasChest = isWorldChestTile ? isWorldChestTile(tx, ty) : true;
  const chest = worldHasChest ? getChestAt(tx, ty) : null;

  if (!chest) {
    return {
      ok: false,
      chest: null,
      shouldClearLink: true,
      message: 'Bağlı sandık bulunamadı — yeni bir sandığa sağ tıklayarak tekrar bağla.',
    };
  }

  return {
    ok: true,
    chest,
    shouldClearLink: false,
    message: null,
  };
}

/**
 * Single-source tooltip lines for v3.7.1 Backpacks, Ore/Herb Pouches, and Dimensional Linked Chest Bag.
 */
export function getStorageItemTooltipLines(
  itemDef: ItemData | null | undefined,
  linkedChestPos?: TileCoord | null
): readonly StorageTooltipLine[] {
  if (!itemDef || !itemDef.storageRole) {
    return [];
  }

  if (itemDef.storageRole === 'backpack') {
    const bonus = itemDef.backpackBonusSlots ?? BACKPACK_BONUS_SLOTS[itemDef.id] ?? 10;
    const total = BASE_MAIN_INVENTORY_SIZE + bonus;
    return [
      {
        icon: '🎒',
        text: `+${bonus} Ana Çanta Yuvası (Toplam ${total} Yuva)`,
        colorHex: '#fde047',
      },
      {
        icon: '✦',
        text: 'Çanta yuvasına kuşanıldığında anında genişler',
        colorHex: '#93c5fd',
      },
    ];
  }

  if (itemDef.storageRole === 'ore_bag') {
    const cap = itemDef.pouchCapacity ?? SPECIALTY_POUCH_SIZE;
    return [
      {
        icon: '⛏',
        text: `${cap} Özel Yuva · Cevher, Külçe, Kristal ve Mücevher`,
        colorHex: '#fbbf24',
      },
      {
        icon: '⚡',
        text: 'Otomatik Toplama · Saflık Koruması · Üretimde Oto-Kullanım',
        colorHex: '#67e8f9',
      },
    ];
  }

  if (itemDef.storageRole === 'herb_bag') {
    const cap = itemDef.pouchCapacity ?? SPECIALTY_POUCH_SIZE;
    return [
      {
        icon: '🌿',
        text: `${cap} Özel Yuva · Bitki, Tohum, Mantar, Çiçek ve Lif`,
        colorHex: '#4ade80',
      },
      {
        icon: '⚡',
        text: 'Otomatik Toplama · Üretimde ve Simyada Oto-Kullanım',
        colorHex: '#86efac',
      },
    ];
  }

  if (itemDef.storageRole === 'linked_chest') {
    if (linkedChestPos) {
      return [
        {
          icon: '🔮',
          text: `Bağlı Sandık: (${Math.floor(linkedChestPos.x)}, ${Math.floor(linkedChestPos.y)})`,
          colorHex: '#e879f9',
        },
        {
          icon: '✦',
          text: 'Sol/Sağ Tık: Dünyanın her yerinden sandığı uzaktan aç',
          colorHex: '#c4b5fd',
        },
        {
          icon: '⚙',
          text: 'Başka bir sandığa Sağ Tıkla: Bağlantıyı değiştir',
          colorHex: '#93c5fd',
        },
      ];
    }
    return [
      {
        icon: '🔮',
        text: 'Bağlı Sandık: Henüz Bağlı Değil',
        colorHex: '#f472b6',
      },
      {
        icon: '✦',
        text: 'Herhangi bir sandığa Sağ Tıklayarak bağla · Sonra her yerden aç!',
        colorHex: '#c4b5fd',
      },
    ];
  }

  return [];
}
