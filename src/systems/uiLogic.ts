import type {
  InventorySlot,
  ItemData,
  Rarity,
  RecipeData,
} from '../data/types';
import { normalizePurity } from './itemQualityLogic';

export interface RarityVisualMeta {
  readonly label: string;
  readonly textHex: string;
  readonly borderHex: string;
  readonly glowRgba: string;
  readonly bgTintRgba: string;
}

export const RARITY_VISUAL_META: Readonly<Record<Rarity, RarityVisualMeta>> = Object.freeze({
  common: {
    label: 'Sıradan',
    textHex: '#e2e8f0',
    borderHex: '#465a7a',
    glowRgba: 'rgba(148, 163, 184, 0.08)',
    bgTintRgba: 'rgba(15, 24, 42, 0.85)',
  },
  uncommon: {
    label: 'Sıra Dışı',
    textHex: '#4ade80',
    borderHex: '#22c55e',
    glowRgba: 'rgba(34, 197, 94, 0.24)',
    bgTintRgba: 'rgba(12, 34, 27, 0.88)',
  },
  rare: {
    label: 'Nadir',
    textHex: '#60a5fa',
    borderHex: '#3b82f6',
    glowRgba: 'rgba(59, 130, 246, 0.28)',
    bgTintRgba: 'rgba(13, 28, 56, 0.9)',
  },
  epic: {
    label: 'Destansı',
    textHex: '#c084fc',
    borderHex: '#a855f7',
    glowRgba: 'rgba(168, 85, 247, 0.3)',
    bgTintRgba: 'rgba(31, 18, 52, 0.9)',
  },
  legendary: {
    label: 'Efsanevi',
    textHex: '#fbbf24',
    borderHex: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.34)',
    bgTintRgba: 'rgba(44, 29, 12, 0.9)',
  },
  mythic: {
    label: 'Mitik',
    textHex: '#f43f5e',
    borderHex: '#fb7185',
    glowRgba: 'rgba(244, 63, 94, 0.36)',
    bgTintRgba: 'rgba(48, 15, 28, 0.92)',
  },
});

export function getRarityVisualMeta(rarity: Rarity): RarityVisualMeta {
  return RARITY_VISUAL_META[rarity] ?? RARITY_VISUAL_META.common;
}

const RARITY_RANK: Readonly<Record<Rarity, number>> = Object.freeze({
  mythic: 6,
  legendary: 5,
  epic: 4,
  rare: 3,
  uncommon: 2,
  common: 1,
});

export function isToolItemDef(def: ItemData | undefined): boolean {
  if (!def) {
    return false;
  }
  return Boolean(
    def.toolRole ||
      def.miningPower !== undefined ||
      def.axePower !== undefined ||
      def.fishingPower !== undefined
  );
}

const OFFHAND_LIGHT_ITEM_IDS: ReadonlySet<string> = new Set([
  'torch',
  'glowing_mushroom',
  'chandelier_iron',
  'campfire',
  'copper_coil',
]);

/**
 * Pure check for portable light items allowed in the v3.6.2 Offhand Light slot (Yan El).
 * Explicitly rejects weapons, armor, pets, mounts, and non-luminous blocks/stations.
 */
export function isOffhandLightItemDef(
  def: Pick<ItemData, 'id' | 'category' | 'subCategory' | 'armorSlot'> | undefined
): boolean {
  if (!def) {
    return false;
  }
  if (def.armorSlot || def.category === 'weapon' || def.category === 'armor' || def.category === 'accessory') {
    return false;
  }
  if (def.subCategory === 'light') {
    return true;
  }
  return OFFHAND_LIGHT_ITEM_IDS.has(def.id);
}

/**
 * Deterministic v2.3.0 sort category priority:
 * Weapon -> Tool -> Armor -> Accessory -> Consumable/Food -> Block -> Station -> Ore/Material -> Processed -> Quest -> Other
 */
export function getInventorySortCategoryRank(def: ItemData | undefined): number {
  if (!def) {
    return 99;
  }
  if (isToolItemDef(def)) {
    return 1;
  }
  if (def.category === 'weapon') {
    return 0;
  }
  if (def.category === 'armor') {
    return 2;
  }
  if (def.category === 'accessory') {
    return 3;
  }
  if (def.category === 'consumable' || def.isMeal) {
    return 4;
  }
  if (def.category === 'block') {
    return 5;
  }
  if (def.category === 'station') {
    return 6;
  }
  if (def.category === 'material') {
    return 7;
  }
  if (def.category === 'processed') {
    return 8;
  }
  if (def.category === 'quest') {
    return 9;
  }
  return 10;
}

function areGemsEqual(a?: readonly string[], b?: readonly string[]): boolean {
  const lenA = a?.length ?? 0;
  const lenB = b?.length ?? 0;
  if (lenA !== lenB) {
    return false;
  }
  for (let i = 0; i < lenA; i += 1) {
    if (a![i] !== b![i]) {
      return false;
    }
  }
  return true;
}

function canMergeSlots(a: InventorySlot, b: InventorySlot): boolean {
  return (
    a.itemId === b.itemId &&
    a.rarity === b.rarity &&
    (a.rolledRarity ?? undefined) === (b.rolledRarity ?? undefined) &&
    normalizePurity(a.purity) === normalizePurity(b.purity) &&
    a.upgradeLevel === b.upgradeLevel &&
    a.enchantId === b.enchantId &&
    areGemsEqual(a.socketedGems, b.socketedGems)
  );
}

function cloneSlotWithCount(slot: InventorySlot, count: number): InventorySlot {
  const normalizedPurity = normalizePurity(slot.purity);
  return {
    itemId: slot.itemId,
    count,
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
 * Pure deterministic inventory sorter (v2.3.0).
 * - Merges strictly identical stacks (itemId + rarity + upgradeLevel + enchantId + socketedGems) up to stackLimit.
 * - Sorts by Category (Weapon -> Tool -> Armor/Accessory -> Consumable/Food -> Block -> Station -> Ore/Material -> Other),
 *   then Rarity descending, then Turkish alphabetical name, then upgradeLevel descending, then count descending.
 * - Preserves 100% of item counts, upgradeLevel, enchantId, and socketedGems.
 * - Pushes all empty (null) slots to the end while keeping the exact input array length (or explicit capacity).
 */
export function sortInventorySlots(
  slots: ReadonlyArray<InventorySlot | null>,
  getItemDef: (itemId: string) => ItemData | undefined,
  capacity: number = slots.length
): Array<InventorySlot | null> {
  const merged: InventorySlot[] = [];

  for (const slot of slots) {
    if (!slot || slot.count <= 0) {
      continue;
    }
    const def = getItemDef(slot.itemId);
    const limit = Math.max(1, def?.stackLimit ?? 999);
    let remaining = Math.floor(slot.count);

    for (let i = 0; i < merged.length && remaining > 0; i += 1) {
      const existing = merged[i];
      if (canMergeSlots(existing, slot) && existing.count < limit) {
        const space = limit - existing.count;
        const add = Math.min(space, remaining);
        merged[i] = cloneSlotWithCount(existing, existing.count + add);
        remaining -= add;
      }
    }

    while (remaining > 0) {
      const add = Math.min(limit, remaining);
      merged.push(cloneSlotWithCount(slot, add));
      remaining -= add;
    }
  }

  merged.sort((a, b) => {
    const defA = getItemDef(a.itemId);
    const defB = getItemDef(b.itemId);

    const catA = getInventorySortCategoryRank(defA);
    const catB = getInventorySortCategoryRank(defB);
    if (catA !== catB) {
      return catA - catB;
    }

    const rarA = RARITY_RANK[a.rarity] ?? 0;
    const rarB = RARITY_RANK[b.rarity] ?? 0;
    if (rarA !== rarB) {
      return rarB - rarA;
    }

    const nameA = defA?.name ?? a.itemId;
    const nameB = defB?.name ?? b.itemId;
    const nameCmp = nameA.localeCompare(nameB, 'tr-TR');
    if (nameCmp !== 0) {
      return nameCmp;
    }

    if (a.upgradeLevel !== b.upgradeLevel) {
      return b.upgradeLevel - a.upgradeLevel;
    }

    const gemCountA = a.socketedGems?.length ?? 0;
    const gemCountB = b.socketedGems?.length ?? 0;
    if (gemCountA !== gemCountB) {
      return gemCountB - gemCountA;
    }

    const enchantA = a.enchantId ?? '';
    const enchantB = b.enchantId ?? '';
    if (enchantA !== enchantB) {
      return enchantB.localeCompare(enchantA, 'tr-TR');
    }

    return b.count - a.count;
  });

  const targetLen = Math.max(0, Math.floor(capacity));
  const result = new Array<InventorySlot | null>(targetLen).fill(null);
  const copyCount = Math.min(targetLen, merged.length);
  for (let i = 0; i < copyCount; i += 1) {
    result[i] = merged[i];
  }
  return result;
}

export interface FilterCraftingRecipesOptions {
  readonly query: string;
  readonly craftableOnly: boolean;
  readonly category: string;
  readonly canCraftMap: ReadonlyMap<string, boolean>;
  readonly getItemName: (itemId: string) => string;
  readonly getItemDef?: (itemId: string) => ItemData | undefined;
}

export function normalizeTurkishText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

/**
 * Pure Turkish-aware recipe filtering helper (v2.3.0).
 * Filters by craftable status, category (including 'all', 'tool', or ItemCategory),
 * and Turkish locale case-insensitive search over output name, recipe id, and ingredient names.
 */
export function filterCraftingRecipes<T extends RecipeData>(
  recipes: readonly T[],
  options: FilterCraftingRecipesOptions
): T[] {
  const normalizedQuery = normalizeTurkishText(options.query);
  const normalizedCategory = options.category.trim().toLowerCase();

  return recipes.filter((recipe) => {
    if (options.craftableOnly && !options.canCraftMap.get(recipe.id)) {
      return false;
    }

    if (normalizedCategory !== '' && normalizedCategory !== 'all') {
      const def = options.getItemDef?.(recipe.outputItemId);
      const itemCat = def?.category ?? recipe.category ?? '';
      if (normalizedCategory === 'tool') {
        if (!isToolItemDef(def)) {
          return false;
        }
      } else if (itemCat !== normalizedCategory) {
        return false;
      }
    }

    if (normalizedQuery.length > 0) {
      const outputName = normalizeTurkishText(options.getItemName(recipe.outputItemId));
      const recipeId = normalizeTurkishText(recipe.id);
      const outputId = normalizeTurkishText(recipe.outputItemId);
      const matchesOutput =
        outputName.includes(normalizedQuery) ||
        recipeId.includes(normalizedQuery) ||
        outputId.includes(normalizedQuery);
      if (matchesOutput) {
        return true;
      }
      const matchesIngredient = recipe.ingredients.some((ing) =>
        normalizeTurkishText(options.getItemName(ing.itemId)).includes(normalizedQuery)
      );
      if (!matchesIngredient) {
        return false;
      }
    }

    return true;
  });
}

export interface ClampedTooltipPosition {
  readonly left: number;
  readonly top: number;
  readonly flippedX: boolean;
  readonly flippedY: boolean;
}

/**
 * Pure viewport-clamping tooltip positioning (v2.3.0).
 * Guarantees tooltips never clip outside 1440x900 desktop or 844x390 mobile viewports.
 */
export function clampTooltipPosition(
  anchorX: number,
  anchorY: number,
  tooltipWidth: number,
  tooltipHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin: number = 12
): ClampedTooltipPosition {
  const safeMargin = Math.max(0, Math.floor(margin));
  const safeW = Math.max(0, tooltipWidth);
  const safeH = Math.max(0, tooltipHeight);
  const safeVw = Math.max(safeMargin * 2, viewportWidth);
  const safeVh = Math.max(safeMargin * 2, viewportHeight);
  const offset = 14;

  let left = anchorX + offset;
  let flippedX = false;
  if (left + safeW + safeMargin > safeVw) {
    left = anchorX - safeW - offset;
    flippedX = true;
  }

  let top = anchorY + offset;
  let flippedY = false;
  if (top + safeH + safeMargin > safeVh) {
    top = anchorY - safeH - offset;
    flippedY = true;
  }

  const maxLeft = Math.max(safeMargin, safeVw - safeW - safeMargin);
  const maxTop = Math.max(safeMargin, safeVh - safeH - safeMargin);

  left = Math.min(maxLeft, Math.max(safeMargin, Math.round(left)));
  top = Math.min(maxTop, Math.max(safeMargin, Math.round(top)));

  return { left, top, flippedX, flippedY };
}

export type QuickTransferSourceArea =
  | 'hotbar'
  | 'main'
  | 'ammo'
  | 'oreBag'
  | 'herbBag'
  | 'chest'
  | 'equipment';

export type QuickTransferAction =
  | 'equip_gear'
  | 'move_to_ammo'
  | 'move_to_chest'
  | 'move_to_hotbar'
  | 'move_to_inventory';

/**
 * Resolves the contextual Shift+Click / Quick-Transfer action for a slot (v2.3.0 / v3.4.1 / v3.7.1).
 */
export function resolveQuickTransferAction(
  sourceArea: QuickTransferSourceArea,
  itemDef:
    | Pick<ItemData, 'id' | 'armorSlot' | 'category' | 'subCategory' | 'ammoType' | 'arrowSpec'>
    | undefined,
  hasOpenChest: boolean
): QuickTransferAction {
  if (sourceArea === 'oreBag' || sourceArea === 'herbBag') {
    return hasOpenChest ? 'move_to_chest' : 'move_to_inventory';
  }
  if (sourceArea === 'equipment' || sourceArea === 'chest' || sourceArea === 'ammo') {
    return 'move_to_inventory';
  }
  if (hasOpenChest) {
    return 'move_to_chest';
  }
  if (itemDef?.ammoType === 'arrow' || itemDef?.arrowSpec !== undefined) {
    return 'move_to_ammo';
  }
  if (itemDef?.armorSlot || isOffhandLightItemDef(itemDef)) {
    return 'equip_gear';
  }
  if (sourceArea === 'hotbar') {
    return 'move_to_inventory';
  }
  return 'move_to_hotbar';
}

export interface CopperBreakdown {
  readonly gold: number;
  readonly silver: number;
  readonly copper: number;
}

export function splitCopperBreakdown(totalCopper: number): CopperBreakdown {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalCopper) ? totalCopper : 0));
  const gold = Math.floor(safe / 10000);
  const silver = Math.floor((safe % 10000) / 100);
  const copper = safe % 100;
  return { gold, silver, copper };
}
