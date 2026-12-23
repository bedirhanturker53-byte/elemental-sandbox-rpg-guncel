import { getItemById } from '../data/ItemRegistry';
import type { ChestData, ChestTier, InventorySlot } from '../data/types';
import {
  canSlotsStackTogether,
  getSlotStackSignature,
  HOTBAR_SIZE,
  mergeAndSortSlotArray,
  type ExternalChestAccess,
  type InventorySystem,
} from './InventorySystem';
import { normalizePurity } from './itemQualityLogic';
import { formatCopperCoins } from './LootSystem';

export interface ChestTierSpec {
  readonly tier: ChestTier;
  readonly name: string;
  readonly capacity: number;
}

/**
 * v3.7.0 Chest Tiers:
 * - Active upgrade ladder: Tier 1 (24) -> Tier 2 (36) -> Tier 3 (48) [MAX_CHEST_TIER = 3].
 * - Legacy Tiers 4 & 5 remain readable strictly for backward-compatible save restore so ZERO legacy items are lost.
 */
export const CHEST_TIER_SPECS: Readonly<Record<ChestTier, ChestTierSpec>> = Object.freeze({
  1: Object.freeze({ tier: 1, name: 'Ahşap Sandık', capacity: 24 }),
  2: Object.freeze({ tier: 2, name: 'Demir Sandık', capacity: 36 }),
  3: Object.freeze({ tier: 3, name: 'Altın Sandık', capacity: 48 }),
  4: Object.freeze({ tier: 4, name: 'Element Sandığı', capacity: 48 }),
  5: Object.freeze({ tier: 5, name: 'Kadim Sandık', capacity: 56 }),
});

export const MAX_CHEST_TIER: ChestTier = 3;

export interface ChestUpgradeIngredient {
  readonly itemId: string;
  readonly count: number;
}

export interface ChestUpgradeCost {
  readonly fromTier: ChestTier;
  readonly toTier: ChestTier;
  readonly nextName: string;
  readonly nextCapacity: number;
  readonly addedSlots: number;
  readonly items: readonly ChestUpgradeIngredient[];
  readonly copperCost: number;
}

export interface ChestUpgradeItemCheck {
  readonly itemId: string;
  readonly required: number;
  readonly owned: number;
  readonly enough: boolean;
}

export interface ChestUpgradeEvaluation {
  readonly isMaxTier: boolean;
  readonly cost: ChestUpgradeCost | null;
  readonly canAfford: boolean;
  readonly itemChecks: readonly ChestUpgradeItemCheck[];
  readonly ownedCopper: number;
  readonly copperEnough: boolean;
  readonly missingSummary: string;
}

export interface ChestUpgradeWithCostResult {
  readonly upgraded: boolean;
  readonly reason?: 'not_found' | 'max_tier' | 'insufficient_resources';
  readonly chest: ChestData | null;
  readonly cost: ChestUpgradeCost | null;
  readonly evaluation: ChestUpgradeEvaluation | null;
  readonly copperSpent: number;
}

const CHEST_UPGRADE_COSTS: Readonly<Partial<Record<ChestTier, ChestUpgradeCost>>> = Object.freeze({
  1: Object.freeze({
    fromTier: 1,
    toTier: 2,
    nextName: CHEST_TIER_SPECS[2].name,
    nextCapacity: CHEST_TIER_SPECS[2].capacity,
    addedSlots: CHEST_TIER_SPECS[2].capacity - CHEST_TIER_SPECS[1].capacity,
    items: Object.freeze([
      Object.freeze({ itemId: 'iron_ingot', count: 8 }),
      Object.freeze({ itemId: 'wood', count: 20 }),
    ]),
    copperCost: 200,
  }),
  2: Object.freeze({
    fromTier: 2,
    toTier: 3,
    nextName: CHEST_TIER_SPECS[3].name,
    nextCapacity: CHEST_TIER_SPECS[3].capacity,
    addedSlots: CHEST_TIER_SPECS[3].capacity - CHEST_TIER_SPECS[2].capacity,
    items: Object.freeze([
      Object.freeze({ itemId: 'gold_ingot', count: 8 }),
      Object.freeze({ itemId: 'iron_ingot', count: 12 }),
    ]),
    copperCost: 500,
  }),
});

export function getChestUpgradeCost(currentTier: ChestTier): ChestUpgradeCost | null {
  if (currentTier >= MAX_CHEST_TIER) {
    return null;
  }
  return CHEST_UPGRADE_COSTS[currentTier] ?? null;
}

export function evaluateChestUpgrade(
  currentTier: ChestTier,
  countItem: (itemId: string) => number,
  availableCopper: number
): ChestUpgradeEvaluation {
  const safeCopper = Math.max(0, Math.floor(availableCopper));
  const cost = getChestUpgradeCost(currentTier);
  if (!cost) {
    return {
      isMaxTier: true,
      cost: null,
      canAfford: false,
      itemChecks: [],
      ownedCopper: safeCopper,
      copperEnough: true,
      missingSummary: '',
    };
  }

  const itemChecks: ChestUpgradeItemCheck[] = cost.items.map((ing) => {
    const owned = Math.max(0, Math.floor(countItem(ing.itemId)));
    return {
      itemId: ing.itemId,
      required: ing.count,
      owned,
      enough: owned >= ing.count,
    };
  });
  const copperEnough = safeCopper >= cost.copperCost;
  const canAfford = copperEnough && itemChecks.every((c) => c.enough);

  const missingParts: string[] = [];
  for (const check of itemChecks) {
    if (!check.enough) {
      const def = getItemById(check.itemId);
      const label = def?.name ?? check.itemId;
      missingParts.push(`${label} (${check.owned}/${check.required})`);
    }
  }
  if (!copperEnough) {
    missingParts.push(`${formatCopperCoins(cost.copperCost)} (${formatCopperCoins(safeCopper)})`);
  }

  return {
    isMaxTier: false,
    cost,
    canAfford,
    itemChecks,
    ownedCopper: safeCopper,
    copperEnough,
    missingSummary: missingParts.join(', '),
  };
}

export function makeChestKey(x: number, y: number): string {
  return `${Math.floor(x)},${Math.floor(y)}`;
}

export function getChestTierSpec(tier: ChestTier): ChestTierSpec {
  return CHEST_TIER_SPECS[tier];
}

function cloneChestSlot(slot: InventorySlot, countOverride?: number): InventorySlot {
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

interface MutableChestRecord {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  tier: ChestTier;
  name: string;
  capacity: number;
  slots: Array<InventorySlot | null>;
}

/**
 * Pure, Node-testable Upgradable Chest System (Phase 3.3, upgraded in v3.7.0).
 * Supports paid Tier 1 (24) -> Tier 2 (36) -> Tier 3 (48) upgrades, strict purity/quality/enchant/gem
 * preservation across all transfer/quick-stack/sort/save paths, and break protection for non-empty chests.
 */
export class ChestSystem implements ExternalChestAccess {
  private readonly chests = new Map<string, MutableChestRecord>();

  public createChest(x: number, y: number, tier: ChestTier = 1): ChestData {
    const key = makeChestKey(x, y);
    const existing = this.chests.get(key);
    if (existing) {
      return this.toSnapshot(existing);
    }

    const spec = CHEST_TIER_SPECS[tier];
    const record: MutableChestRecord = {
      key,
      x: Math.floor(x),
      y: Math.floor(y),
      tier: spec.tier,
      name: spec.name,
      capacity: spec.capacity,
      slots: new Array<InventorySlot | null>(spec.capacity).fill(null),
    };
    this.chests.set(key, record);
    return this.toSnapshot(record);
  }

  public getChest(key: string): ChestData | null {
    const record = this.chests.get(key);
    return record ? this.toSnapshot(record) : null;
  }

  public getChestAt(x: number, y: number): ChestData | null {
    return this.getChest(makeChestKey(x, y));
  }

  public hasChestAt(x: number, y: number): boolean {
    return this.chests.has(makeChestKey(x, y));
  }

  public getChestCount(): number {
    return this.chests.size;
  }

  public isChestEmpty(key: string): boolean {
    const record = this.chests.get(key);
    if (!record) {
      return true;
    }
    return record.slots.every((slot) => slot === null);
  }

  public canBreakChestAt(x: number, y: number): boolean {
    return this.isChestEmpty(makeChestKey(x, y));
  }

  public removeChestAt(x: number, y: number): boolean {
    const key = makeChestKey(x, y);
    if (!this.isChestEmpty(key)) {
      return false;
    }
    return this.chests.delete(key);
  }

  public getSlot(chestKey: string, index: number): InventorySlot | null {
    const record = this.chests.get(chestKey);
    if (!record || index < 0 || index >= record.capacity) {
      return null;
    }
    return record.slots[index];
  }

  public setSlot(chestKey: string, index: number, value: InventorySlot | null): boolean {
    const record = this.chests.get(chestKey);
    if (!record || index < 0 || index >= record.capacity) {
      return false;
    }
    record.slots[index] = value ? cloneChestSlot(value) : null;
    return true;
  }

  public findFirstEmptySlot(chestKey: string): number {
    const record = this.chests.get(chestKey);
    if (!record) {
      return -1;
    }
    return record.slots.findIndex((slot) => slot === null);
  }

  /**
   * Adds an item stack into the specified chest (merge matching stacks first, then empty slots).
   * Preserves purity, rolledRarity, enchantId, and socketedGems on every written slot.
   * Returns { added, leftover }.
   */
  public addItemToChest(
    chestKey: string,
    slotItem: InventorySlot
  ): { readonly added: number; readonly leftover: number } {
    const record = this.chests.get(chestKey);
    if (!record || slotItem.count <= 0) {
      return { added: 0, leftover: Math.max(0, slotItem.count) };
    }

    const def = getItemById(slotItem.itemId);
    const limit = Math.max(1, def?.stackLimit ?? 999);
    let remaining = Math.floor(slotItem.count);

    // Pass 1: Merge into strictly compatible stacks (same purity, rarity, rolledRarity, enchant, gems)
    for (let i = 0; i < record.capacity && remaining > 0; i += 1) {
      const existing = record.slots[i];
      if (!existing || !canSlotsStackTogether(existing, slotItem) || existing.count >= limit) {
        continue;
      }
      const space = limit - existing.count;
      const toAdd = Math.min(space, remaining);
      record.slots[i] = cloneChestSlot(existing, existing.count + toAdd);
      remaining -= toAdd;
    }

    // Pass 2: Empty slots (preserve ALL metadata including purity, rolledRarity, enchantId, socketedGems)
    for (let i = 0; i < record.capacity && remaining > 0; i += 1) {
      if (record.slots[i] !== null) {
        continue;
      }
      const toAdd = Math.min(limit, remaining);
      record.slots[i] = cloneChestSlot(slotItem, toAdd);
      remaining -= toAdd;
    }

    return {
      added: Math.floor(slotItem.count) - remaining,
      leftover: remaining,
    };
  }

  /**
   * Internal tier increment (Tier 1 -> 2 -> 3, max 48 slots), preserving every existing item at its exact index.
   */
  public upgradeChest(
    chestKey: string
  ): { readonly upgraded: boolean; readonly chest: ChestData | null } {
    const record = this.chests.get(chestKey);
    if (!record || record.tier >= MAX_CHEST_TIER) {
      return { upgraded: false, chest: record ? this.toSnapshot(record) : null };
    }

    const nextTier = (record.tier + 1) as ChestTier;
    const nextSpec = CHEST_TIER_SPECS[nextTier];
    const nextSlots = new Array<InventorySlot | null>(nextSpec.capacity).fill(null);

    for (let i = 0; i < record.slots.length; i += 1) {
      nextSlots[i] = record.slots[i] ? cloneChestSlot(record.slots[i]!) : null;
    }

    record.tier = nextSpec.tier;
    record.name = nextSpec.name;
    record.capacity = nextSpec.capacity;
    record.slots = nextSlots;

    return { upgraded: true, chest: this.toSnapshot(record) };
  }

  /**
   * v3.7.0 Paid Chest Upgrade:
   * Strictly validates required items + copper coin for Tier 1->2 or Tier 2->3,
   * deducts required items from inventory, and returns `copperSpent` for wallet deduction.
   */
  public upgradeChestWithCost(
    chestKey: string,
    inventory: InventorySystem,
    availableCopper: number
  ): ChestUpgradeWithCostResult {
    const record = this.chests.get(chestKey);
    if (!record) {
      return {
        upgraded: false,
        reason: 'not_found',
        chest: null,
        cost: null,
        evaluation: null,
        copperSpent: 0,
      };
    }

    const evaluation = evaluateChestUpgrade(
      record.tier,
      (itemId) => inventory.countItem(itemId),
      availableCopper
    );
    if (evaluation.isMaxTier || !evaluation.cost) {
      return {
        upgraded: false,
        reason: 'max_tier',
        chest: this.toSnapshot(record),
        cost: null,
        evaluation,
        copperSpent: 0,
      };
    }

    if (!evaluation.canAfford) {
      return {
        upgraded: false,
        reason: 'insufficient_resources',
        chest: this.toSnapshot(record),
        cost: evaluation.cost,
        evaluation,
        copperSpent: 0,
      };
    }

    for (const ing of evaluation.cost.items) {
      inventory.removeItem(ing.itemId, ing.count);
    }

    const upgraded = this.upgradeChest(chestKey);
    return {
      upgraded: upgraded.upgraded,
      chest: upgraded.chest,
      cost: evaluation.cost,
      evaluation,
      copperSpent: upgraded.upgraded ? evaluation.cost.copperCost : 0,
    };
  }

  /**
   * Shift+Click quick transfer between player inventory (hotbar/main) and an open chest.
   * Preserves purity, rolledRarity, enchantId, and socketedGems in BOTH directions.
   */
  public quickTransferSlot(
    sourceContainer: 'hotbar' | 'main' | 'oreBag' | 'herbBag' | 'chest',
    index: number,
    chestKey: string,
    inventory: InventorySystem
  ): boolean {
    const record = this.chests.get(chestKey);
    if (!record) {
      return false;
    }

    if (sourceContainer === 'chest') {
      const slot = this.getSlot(chestKey, index);
      if (!slot) {
        return false;
      }
      const res = inventory.addItem(
        slot.itemId,
        slot.count,
        slot.rarity,
        slot.upgradeLevel,
        false,
        slot.enchantId,
        slot.socketedGems,
        slot.purity,
        slot.rolledRarity
      );
      if (res.added <= 0) {
        return false;
      }
      record.slots[index] = res.leftover > 0 ? cloneChestSlot(slot, res.leftover) : null;
      return true;
    }

    const sourceSlot =
      sourceContainer === 'hotbar'
        ? inventory.getSlot(index)
        : sourceContainer === 'oreBag'
          ? inventory.getOreBagSlot(index)
          : sourceContainer === 'herbBag'
            ? inventory.getHerbBagSlot(index)
            : inventory.getMainSlot(index);
    if (!sourceSlot) {
      return false;
    }

    const res = this.addItemToChest(chestKey, sourceSlot);
    if (res.added <= 0) {
      return false;
    }

    const updatedSource = res.leftover > 0 ? cloneChestSlot(sourceSlot, res.leftover) : null;
    if (sourceContainer === 'hotbar') {
      inventory.setHotbarSlot(index, updatedSource);
    } else if (sourceContainer === 'oreBag') {
      inventory.setOreBagSlot(index, updatedSource);
    } else if (sourceContainer === 'herbBag') {
      inventory.setHerbBagSlot(index, updatedSource);
    } else {
      inventory.setMainSlot(index, updatedSource);
    }
    return true;
  }

  /**
   * "Hızlı Yığ" / "Mevcut Stack'leri Doldur": automatically transfers items from player Main Inventory
   * (30..60 slots) and Hotbar whose exact stack signature (including purity, rolledRarity, enchant, gems)
   * already exists in the chest. Returns total number of items moved.
   */
  public quickStackToChest(chestKey: string, inventory: InventorySystem): number {
    const record = this.chests.get(chestKey);
    if (!record) {
      return 0;
    }

    const existingSignatures = new Set<string>();
    for (const slot of record.slots) {
      if (slot) {
        existingSignatures.add(getSlotStackSignature(slot));
      }
    }

    if (existingSignatures.size === 0) {
      return 0;
    }

    let totalMoved = 0;

    // Transfer from dynamic Main Inventory (30..60 slots) first
    const mainCap = inventory.getMainCapacity();
    for (let i = 0; i < mainCap; i += 1) {
      const slot = inventory.getMainSlot(i);
      if (!slot) {
        continue;
      }
      const sig = getSlotStackSignature(slot);
      if (!existingSignatures.has(sig)) {
        continue;
      }
      const res = this.addItemToChest(chestKey, slot);
      if (res.added > 0) {
        totalMoved += res.added;
        inventory.setMainSlot(i, res.leftover > 0 ? cloneChestSlot(slot, res.leftover) : null);
      }
    }

    // Then transfer matching stacks from Hotbar
    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      const slot = inventory.getSlot(i);
      if (!slot) {
        continue;
      }
      const sig = getSlotStackSignature(slot);
      if (!existingSignatures.has(sig)) {
        continue;
      }
      const res = this.addItemToChest(chestKey, slot);
      if (res.added > 0) {
        totalMoved += res.added;
        inventory.setHotbarSlot(i, res.leftover > 0 ? cloneChestSlot(slot, res.leftover) : null);
      }
    }

    return totalMoved;
  }

  public sortChest(chestKey: string): boolean {
    const record = this.chests.get(chestKey);
    if (!record) {
      return false;
    }
    record.slots = mergeAndSortSlotArray(record.slots, record.capacity);
    return true;
  }

  public serializeAll(): ChestData[] {
    const list: ChestData[] = [];
    for (const record of this.chests.values()) {
      list.push(this.toSnapshot(record));
    }
    return list;
  }

  public restoreAll(chests: readonly ChestData[]): void {
    this.chests.clear();
    for (const chest of chests) {
      const clampedTier: ChestTier =
        chest.tier >= 1 && chest.tier <= 5 ? (chest.tier as ChestTier) : 1;
      const spec = CHEST_TIER_SPECS[clampedTier];
      const capacity = Math.max(spec.capacity, chest.slots.length);
      const key = makeChestKey(chest.x, chest.y);
      const slots = new Array<InventorySlot | null>(capacity).fill(null);
      const copyLen = Math.min(capacity, chest.slots.length);
      for (let i = 0; i < copyLen; i += 1) {
        const s = chest.slots[i];
        slots[i] = s ? cloneChestSlot(s) : null;
      }
      this.chests.set(key, {
        key,
        x: Math.floor(chest.x),
        y: Math.floor(chest.y),
        tier: spec.tier,
        name: spec.name,
        capacity,
        slots,
      });
    }
  }

  public clear(): void {
    this.chests.clear();
  }

  private toSnapshot(record: MutableChestRecord): ChestData {
    return {
      key: record.key,
      x: record.x,
      y: record.y,
      tier: record.tier,
      name: record.name,
      capacity: record.capacity,
      slots: record.slots.map((slot) => (slot ? cloneChestSlot(slot) : null)),
    };
  }
}
