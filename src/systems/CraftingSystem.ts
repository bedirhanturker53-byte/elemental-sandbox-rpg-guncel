import { getItemById } from '../data/ItemRegistry';
import {
  getAllRecipes,
  getRecipeById,
  getRecipesByBossReward,
  getRecipesByUnlockTrigger,
} from '../data/RecipeRegistry';
import type {
  CraftingIngredientView,
  CraftingRecipeView,
  CraftingSnapshot,
  CraftingStateData,
  InventorySlot,
  MaterialPurity,
  NearbyStationsMap,
  PurityPreference,
  QualityTier,
  Rarity,
  RecipeData,
  TrackedRecipeSummary,
} from '../data/types';
import {
  ELEMENTAL_CORE_ITEM_IDS,
  hasAllElementalGuardiansDefeated,
} from './bossLogic';
import type { ChestSystem } from './ChestSystem';
import {
  canFitItemInInventorySlots,
  countMaterialsAcrossSources,
  evaluateRecipeStatus,
  getIngredientAvailableCount,
  getMaxCraftableCount,
  getNearbyChestKeys,
  isStationRequirementMet,
  MAX_TRACKED_RECIPES,
  NEARBY_CHEST_RADIUS,
} from './craftingLogic';
import { isHerbBagEligible, isOreBagEligible } from './bagStorageLogic';
import {
  HOTBAR_SIZE,
  SPECIALTY_POUCH_SIZE,
  type InventorySystem,
} from './InventorySystem';
import {
  comparePurityForConsumption,
  getEffectivePurity,
  getQualitySpecForRarity,
  isEquipmentQualityEligible,
  isPurityEligibleItem,
  isPurityEligibleItemId,
  normalizePurity,
  resolveSmeltedBarPurity,
  rollCraftedEquipmentQuality,
} from './itemQualityLogic';

export interface CraftResult {
  readonly ok: boolean;
  readonly reason?:
    | 'unknown_recipe'
    | 'locked'
    | 'station_missing'
    | 'insufficient_materials'
    | 'inventory_full'
    | 'invalid_quantity';
  readonly recipeId: string;
  readonly craftedBatches: number;
  readonly outputItemId?: string;
  readonly outputCount?: number;
  readonly outputRarity?: Rarity;
  readonly outputPurity?: MaterialPurity;
  readonly craftedQualities?: readonly QualityTier[];
}

export interface CraftingCallbacks {
  readonly onRecipeUnlocked?: (payload: {
    readonly recipeId: string;
    readonly outputItemId: string;
    readonly unlockType: RecipeData['unlockType'];
  }) => void;
  readonly onItemCrafted?: (payload: {
    readonly recipeId: string;
    readonly outputItemId: string;
    readonly count: number;
    readonly rarity: Rarity;
    readonly purity?: MaterialPurity;
    readonly craftedQualities?: readonly QualityTier[];
  }) => void;
}

/**
 * Pure, Node-testable Crafting System (Phase 3.4).
 * Manages hybrid recipe unlocking, favorites, recipe tracking (max 3), nearby chest material sourcing (<= 8 blocks),
 * and atomic multi-stack bulk crafting that NEVER burns materials if inventory cannot hold the output.
 */
export class CraftingSystem {
  private readonly unlockedRecipeIds = new Set<string>();
  private readonly favoriteRecipeIds = new Set<string>();
  private readonly trackedRecipeIds: string[] = [];
  private useNearbyChests = true;
  private purityPreference: PurityPreference = 'standard_first';
  private readonly callbacks: CraftingCallbacks;

  public constructor(callbacks: CraftingCallbacks = {}) {
    this.callbacks = callbacks;
    this.resetToStarterState();
  }

  public resetToStarterState(): void {
    this.unlockedRecipeIds.clear();
    this.favoriteRecipeIds.clear();
    this.trackedRecipeIds.length = 0;
    this.useNearbyChests = true;
    this.purityPreference = 'standard_first';

    for (const recipe of getAllRecipes()) {
      if (recipe.unlockType === 'starter') {
        this.unlockedRecipeIds.add(recipe.id);
      }
    }
  }

  public isRecipeUnlocked(recipeId: string): boolean {
    return this.unlockedRecipeIds.has(recipeId);
  }

  public isFavorite(recipeId: string): boolean {
    return this.favoriteRecipeIds.has(recipeId);
  }

  public isTracked(recipeId: string): boolean {
    return this.trackedRecipeIds.includes(recipeId);
  }

  public getUseNearbyChests(): boolean {
    return this.useNearbyChests;
  }

  public setUseNearbyChests(enabled: boolean): boolean {
    if (this.useNearbyChests === enabled) {
      return false;
    }
    this.useNearbyChests = enabled;
    return true;
  }

  public toggleUseNearbyChests(): boolean {
    this.useNearbyChests = !this.useNearbyChests;
    return this.useNearbyChests;
  }

  public getPurityPreference(): PurityPreference {
    return this.purityPreference;
  }

  public setPurityPreference(preference: PurityPreference): boolean {
    if (preference !== 'standard_first' && preference !== 'pure_first') {
      return false;
    }
    if (this.purityPreference === preference) {
      return false;
    }
    this.purityPreference = preference;
    return true;
  }

  public toggleFavorite(recipeId: string): boolean {
    if (!getRecipeById(recipeId)) {
      return false;
    }
    if (this.favoriteRecipeIds.has(recipeId)) {
      this.favoriteRecipeIds.delete(recipeId);
      return false;
    }
    this.favoriteRecipeIds.add(recipeId);
    return true;
  }

  /**
   * Toggles tracking for a recipe (max 3 tracked recipes at once).
   * If already at MAX_TRACKED_RECIPES, evicts the oldest tracked recipe to keep UX responsive.
   */
  public toggleTrackRecipe(recipeId: string): boolean {
    if (!getRecipeById(recipeId)) {
      return false;
    }
    const idx = this.trackedRecipeIds.indexOf(recipeId);
    if (idx !== -1) {
      this.trackedRecipeIds.splice(idx, 1);
      return false;
    }
    if (this.trackedRecipeIds.length >= MAX_TRACKED_RECIPES) {
      this.trackedRecipeIds.shift();
    }
    this.trackedRecipeIds.push(recipeId);
    return true;
  }

  public untrackRecipe(recipeId: string): boolean {
    const idx = this.trackedRecipeIds.indexOf(recipeId);
    if (idx === -1) {
      return false;
    }
    this.trackedRecipeIds.splice(idx, 1);
    return true;
  }

  /**
   * Unlocks ONLY 'material_discovery' recipes whose unlockTriggerItemId matches the collected item.
   * NEVER unlocks boss_reward, exploration, or npc recipes.
   * Returns list of newly unlocked RecipeData objects.
   */
  public handleItemCollected(itemId: string): RecipeData[] {
    const candidates = getRecipesByUnlockTrigger(itemId);
    const newlyUnlocked: RecipeData[] = [];

    for (const recipe of candidates) {
      if (recipe.unlockType !== 'material_discovery') {
        continue;
      }
      if (this.unlockedRecipeIds.has(recipe.id)) {
        continue;
      }
      this.unlockedRecipeIds.add(recipe.id);
      newlyUnlocked.push(recipe);
      this.callbacks.onRecipeUnlocked?.({
        recipeId: recipe.id,
        outputItemId: recipe.outputItemId,
        unlockType: recipe.unlockType,
      });
    }

    return newlyUnlocked;
  }

  /**
   * Explicitly unlocks a specific recipe (used for boss rewards, exploration books, NPC teaching, or DevTools test).
   */
  public unlockRecipe(recipeId: string): boolean {
    const recipe = getRecipeById(recipeId);
    if (!recipe || this.unlockedRecipeIds.has(recipe.id)) {
      return false;
    }
    this.unlockedRecipeIds.add(recipe.id);
    this.callbacks.onRecipeUnlocked?.({
      recipeId: recipe.id,
      outputItemId: recipe.outputItemId,
      unlockType: recipe.unlockType,
    });
    return true;
  }

  /**
   * Unlocks non-boss-ID-gated special recipes (DevTools Phase 3.4 test button).
   */
  public unlockSpecialRecipes(): RecipeData[] {
    const newlyUnlocked: RecipeData[] = [];
    for (const recipe of getAllRecipes()) {
      if (
        (recipe.unlockType === 'boss_reward' && !recipe.unlockRequirementId) ||
        (recipe.unlockType === 'exploration' && !recipe.unlockRequirementId) ||
        (recipe.unlockType === 'npc' && !recipe.unlockRequirementId)
      ) {
        if (this.unlockRecipe(recipe.id)) {
          newlyUnlocked.push(recipe);
        }
      }
    }
    return newlyUnlocked;
  }

  /**
   * Unlocks all boss_reward recipes specifically gated behind `bossId` (Phase 5.1+).
   */
  public unlockBossRewardRecipes(bossId: string): RecipeData[] {
    const newlyUnlocked: RecipeData[] = [];
    for (const recipe of getRecipesByBossReward(bossId)) {
      if (this.unlockRecipe(recipe.id)) {
        newlyUnlocked.push(recipe);
      }
    }
    return newlyUnlocked;
  }

  /**
   * Re-locks boss-ID-gated recipes when DevTools resets boss progression.
   */
  public lockBossRewardRecipes(): void {
    for (const recipe of getAllRecipes()) {
      if (recipe.unlockType === 'boss_reward' && recipe.unlockRequirementId) {
        this.unlockedRecipeIds.delete(recipe.id);
      }
    }
  }

  /**
   * Unlocks `recipe_ancient_balance_seal` automatically when either:
   * - all 4 Elemental Guardians have been defeated (in any order), OR
   * - the player currently holds all 4 Elemental Cores in their inventory.
   */
  public unlockAncientBalanceSealIfReady(options: {
    readonly inventory?: InventorySystem;
    readonly defeatedBossIds?: ReadonlySet<string> | readonly string[];
  }): boolean {
    if (this.unlockedRecipeIds.has('recipe_ancient_balance_seal')) {
      return false;
    }

    const allDefeated =
      options.defeatedBossIds !== undefined &&
      hasAllElementalGuardiansDefeated(options.defeatedBossIds);

    let hasAllCores = false;
    if (!allDefeated && options.inventory) {
      const counts = this.collectMaterialCounts(options.inventory, null, []);
      hasAllCores = ELEMENTAL_CORE_ITEM_IDS.every((coreId) => (counts.get(coreId) ?? 0) >= 1);
    }

    if (allDefeated || hasAllCores) {
      return this.unlockRecipe('recipe_ancient_balance_seal');
    }

    return false;
  }

  /**
   * Scans current inventory slots and unlocks any material_discovery recipes for items already held.
   */
  public syncDiscoveryFromInventory(inventory: InventorySystem): RecipeData[] {
    const unlocked: RecipeData[] = [];
    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      const slot = inventory.getSlot(i);
      if (slot) {
        unlocked.push(...this.handleItemCollected(slot.itemId));
      }
    }
    const mainCap = inventory.getMainCapacity();
    for (let i = 0; i < mainCap; i += 1) {
      const slot = inventory.getMainSlot(i);
      if (slot) {
        unlocked.push(...this.handleItemCollected(slot.itemId));
      }
    }
    for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
      const oreSlot = inventory.getOreBagSlot(i);
      if (oreSlot) {
        unlocked.push(...this.handleItemCollected(oreSlot.itemId));
      }
      const herbSlot = inventory.getHerbBagSlot(i);
      if (herbSlot) {
        unlocked.push(...this.handleItemCollected(herbSlot.itemId));
      }
    }
    if (this.unlockAncientBalanceSealIfReady({ inventory })) {
      const sealRecipe = getRecipeById('recipe_ancient_balance_seal');
      if (sealRecipe) {
        unlocked.push(sealRecipe);
      }
    }
    return unlocked;
  }

  /**
   * Atomic bulk crafting:
   * 1. Validates unlock status, station proximity/level, and total materials (Inventory + optional <=8 block chests).
   * 2. Simulates consumption on a clone of player inventory to verify the output fits BEFORE mutating any real slot.
   * 3. Consumes ingredients across multiple stacks (Main -> Hotbar -> Nearby Chests <=8 blocks).
   * 4. Adds crafted output to InventorySystem and invokes onItemCrafted.
   */
  public craft(
    recipeId: string,
    quantity: number,
    inventory: InventorySystem,
    nearbyStations: NearbyStationsMap,
    chestSystem: ChestSystem | null = null,
    playerTileX: number = 0,
    playerTileY: number = 0,
    blacksmithLevel: number = 1,
    rng: () => number = Math.random
  ): CraftResult {
    const batches = Math.floor(quantity);
    if (batches <= 0 || !Number.isFinite(batches)) {
      return { ok: false, reason: 'invalid_quantity', recipeId, craftedBatches: 0 };
    }

    const recipe = getRecipeById(recipeId);
    if (!recipe) {
      return { ok: false, reason: 'unknown_recipe', recipeId, craftedBatches: 0 };
    }

    if (!this.unlockedRecipeIds.has(recipe.id)) {
      return { ok: false, reason: 'locked', recipeId, craftedBatches: 0 };
    }

    if (!isStationRequirementMet(recipe, nearbyStations)) {
      return { ok: false, reason: 'station_missing', recipeId, craftedBatches: 0 };
    }

    const nearbyChestKeys = this.resolveActiveNearbyChestKeys(
      chestSystem,
      playerTileX,
      playerTileY
    );
    const materialCounts = this.collectMaterialCounts(inventory, chestSystem, nearbyChestKeys);
    const maxCraftable = getMaxCraftableCount(recipe, materialCounts);
    if (maxCraftable < batches) {
      return { ok: false, reason: 'insufficient_materials', recipeId, craftedBatches: 0 };
    }

    const outputDef = getItemById(recipe.outputItemId);
    if (!outputDef) {
      return { ok: false, reason: 'unknown_recipe', recipeId, craftedBatches: 0 };
    }
    const baseOutputRarity: Rarity = recipe.outputRarity ?? outputDef.baseRarity;
    const totalOutputCount = recipe.outputCount * batches;
    const outputPurityEligible = isPurityEligibleItem(outputDef);
    const outputEquipmentQualityEligible = isEquipmentQualityEligible(outputDef);

    // Dry-run player inventory & specialty pouch slots after simulated ingredient deduction to guarantee zero material loss
    const serializedInv = inventory.serializeState();
    const mainCap = inventory.getMainCapacity();
    const dryMain: Array<InventorySlot | null> = serializedInv.main.map((s) =>
      s ? { ...s } : null
    );
    const dryHotbar: Array<InventorySlot | null> = serializedInv.hotbar.map((s) =>
      s ? { ...s } : null
    );
    const dryOreBag: Array<InventorySlot | null> = (serializedInv.oreBagSlots ?? []).map((s) =>
      s ? { ...s } : null
    );
    const dryHerbBag: Array<InventorySlot | null> = (serializedInv.herbBagSlots ?? []).map((s) =>
      s ? { ...s } : null
    );
    const dryChestSlotsByKey = new Map<string, Array<InventorySlot | null>>();
    if (chestSystem) {
      for (const chestKey of nearbyChestKeys) {
        const chest = chestSystem.getChest(chestKey);
        if (chest) {
          dryChestSlotsByKey.set(
            chestKey,
            chest.slots.map((s) => (s ? { ...s } : null))
          );
        }
      }
    }

    const dryConsumedPurities: MaterialPurity[] = [];
    for (const ing of recipe.ingredients) {
      const acceptedIds =
        ing.acceptedItemIds && ing.acceptedItemIds.length > 0
          ? ing.acceptedItemIds
          : [ing.itemId];
      this.deductIngredientAcrossSources(
        acceptedIds,
        ing.count * batches,
        dryMain,
        dryHotbar,
        dryChestSlotsByKey,
        nearbyChestKeys,
        dryConsumedPurities,
        dryOreBag,
        dryHerbBag
      );
    }

    const dryResolvedPurity = outputPurityEligible
      ? normalizePurity(resolveSmeltedBarPurity(dryConsumedPurities))
      : undefined;

    const extraFitTargets: Array<ReadonlyArray<InventorySlot | null>> = [];
    if (inventory.hasOreBagEquipped() && inventory.getOreBagAutoPickup() && isOreBagEligible(outputDef)) {
      extraFitTargets.push(dryOreBag);
    } else if (
      inventory.hasHerbBagEquipped() &&
      inventory.getHerbBagAutoPickup() &&
      isHerbBagEligible(outputDef)
    ) {
      extraFitTargets.push(dryHerbBag);
    }

    if (
      !canFitItemInInventorySlots(
        dryHotbar,
        dryMain,
        recipe.outputItemId,
        totalOutputCount,
        baseOutputRarity,
        0,
        dryResolvedPurity,
        undefined,
        extraFitTargets
      )
    ) {
      return { ok: false, reason: 'inventory_full', recipeId, craftedBatches: 0 };
    }

    // Commit consumption: Purity-ordered across Pouches -> Main -> Hotbar -> Nearby Chests (<= 8 blocks)
    const liveMain: Array<InventorySlot | null> = [];
    for (let i = 0; i < mainCap; i += 1) {
      const s = inventory.getMainSlot(i);
      liveMain.push(s ? { ...s } : null);
    }
    const liveHotbar: Array<InventorySlot | null> = [];
    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      const s = inventory.getSlot(i);
      liveHotbar.push(s ? { ...s } : null);
    }
    const liveOreBag: Array<InventorySlot | null> = [];
    const liveHerbBag: Array<InventorySlot | null> = [];
    for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
      const os = inventory.getOreBagSlot(i);
      liveOreBag.push(os ? { ...os } : null);
      const hs = inventory.getHerbBagSlot(i);
      liveHerbBag.push(hs ? { ...hs } : null);
    }
    const liveChestSlotsByKey = new Map<string, Array<InventorySlot | null>>();
    if (chestSystem) {
      for (const chestKey of nearbyChestKeys) {
        const chest = chestSystem.getChest(chestKey);
        if (chest) {
          liveChestSlotsByKey.set(
            chestKey,
            chest.slots.map((s) => (s ? { ...s } : null))
          );
        }
      }
    }

    const consumedPurities: MaterialPurity[] = [];
    for (const ing of recipe.ingredients) {
      const acceptedIds =
        ing.acceptedItemIds && ing.acceptedItemIds.length > 0
          ? ing.acceptedItemIds
          : [ing.itemId];
      this.deductIngredientAcrossSources(
        acceptedIds,
        ing.count * batches,
        liveMain,
        liveHotbar,
        liveChestSlotsByKey,
        nearbyChestKeys,
        consumedPurities,
        liveOreBag,
        liveHerbBag
      );
    }

    // Write back committed mutations
    for (let i = 0; i < mainCap; i += 1) {
      inventory.setMainSlot(i, liveMain[i]);
    }
    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      inventory.setHotbarSlot(i, liveHotbar[i]);
    }
    for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
      inventory.setOreBagSlot(i, liveOreBag[i]);
      inventory.setHerbBagSlot(i, liveHerbBag[i]);
    }
    if (chestSystem) {
      for (const [chestKey, slots] of liveChestSlotsByKey.entries()) {
        for (let i = 0; i < slots.length; i += 1) {
          chestSystem.setSlot(chestKey, i, slots[i]);
        }
      }
    }

    let finalOutputRarity: Rarity = baseOutputRarity;
    let finalOutputPurity: MaterialPurity | undefined;
    const craftedQualities: QualityTier[] = [];

    if (outputPurityEligible) {
      finalOutputPurity = normalizePurity(resolveSmeltedBarPurity(consumedPurities));
      inventory.addItem(
        recipe.outputItemId,
        totalOutputCount,
        baseOutputRarity,
        0,
        true,
        undefined,
        undefined,
        finalOutputPurity
      );
    } else if (outputEquipmentQualityEligible) {
      let bestOrder = -1;
      for (let unit = 0; unit < totalOutputCount; unit += 1) {
        const rolled = rollCraftedEquipmentQuality(rng, consumedPurities, blacksmithLevel);
        craftedQualities.push(rolled);
        const order = getQualitySpecForRarity(rolled).order;
        if (order > bestOrder) {
          bestOrder = order;
          finalOutputRarity = rolled;
        }
        inventory.addItem(
          recipe.outputItemId,
          1,
          rolled,
          0,
          true,
          undefined,
          undefined,
          undefined,
          rolled
        );
      }
    } else {
      inventory.addItem(recipe.outputItemId, totalOutputCount, baseOutputRarity, 0, true);
    }

    this.handleItemCollected(recipe.outputItemId);

    this.callbacks.onItemCrafted?.({
      recipeId: recipe.id,
      outputItemId: recipe.outputItemId,
      count: totalOutputCount,
      rarity: finalOutputRarity,
      ...(finalOutputPurity ? { purity: finalOutputPurity } : {}),
      ...(craftedQualities.length > 0 ? { craftedQualities } : {}),
    });

    return {
      ok: true,
      recipeId: recipe.id,
      craftedBatches: batches,
      outputItemId: recipe.outputItemId,
      outputCount: totalOutputCount,
      outputRarity: finalOutputRarity,
      ...(finalOutputPurity ? { outputPurity: finalOutputPurity } : {}),
      ...(craftedQualities.length > 0 ? { craftedQualities } : {}),
    };
  }

  public getSnapshot(
    inventory: InventorySystem,
    nearbyStations: NearbyStationsMap,
    chestSystem: ChestSystem | null = null,
    playerTileX: number = 0,
    playerTileY: number = 0
  ): CraftingSnapshot {
    const allNearbyChestKeys = chestSystem
      ? getNearbyChestKeys(
          chestSystem.serializeAll(),
          playerTileX,
          playerTileY,
          NEARBY_CHEST_RADIUS
        )
      : [];
    const activeChestKeys = this.useNearbyChests ? allNearbyChestKeys : [];
    const materialCounts = this.collectMaterialCounts(inventory, chestSystem, activeChestKeys);

    const allRecipes = getAllRecipes();
    const recipeViews: CraftingRecipeView[] = [];
    const viewById = new Map<string, CraftingRecipeView>();
    let unlockedCount = 0;

    for (const recipe of allRecipes) {
      const isUnlocked = this.unlockedRecipeIds.has(recipe.id);
      if (isUnlocked) {
        unlockedCount += 1;
      }

      const status = evaluateRecipeStatus(recipe, isUnlocked, nearbyStations, materialCounts);
      const maxCraftable =
        status === 'craftable' ? getMaxCraftableCount(recipe, materialCounts) : 0;

      const ingredients: CraftingIngredientView[] = recipe.ingredients.map((ing) => ({
        itemId: ing.itemId,
        required: ing.count,
        available: getIngredientAvailableCount(ing, materialCounts),
        ...(ing.acceptedItemIds ? { acceptedItemIds: ing.acceptedItemIds } : {}),
        ...(ing.labelOverride ? { labelOverride: ing.labelOverride } : {}),
      }));

      const view: CraftingRecipeView = {
        recipe,
        status,
        maxCraftable,
        isFavorite: this.favoriteRecipeIds.has(recipe.id),
        isTracked: this.trackedRecipeIds.includes(recipe.id),
        ingredients,
      };

      recipeViews.push(view);
      viewById.set(recipe.id, view);
    }

    const trackedRecipes: TrackedRecipeSummary[] = [];
    for (const trackedId of this.trackedRecipeIds) {
      const view = viewById.get(trackedId);
      if (!view) {
        continue;
      }
      trackedRecipes.push({
        recipeId: view.recipe.id,
        outputItemId: view.recipe.outputItemId,
        outputCount: view.recipe.outputCount,
        status: view.status,
        ingredients: view.ingredients,
      });
    }

    return {
      nearbyStations: { ...nearbyStations },
      useNearbyChests: this.useNearbyChests,
      purityPreference: this.purityPreference,
      nearbyChestCount: allNearbyChestKeys.length,
      recipes: recipeViews,
      trackedRecipes,
      unlockedCount,
      totalCount: allRecipes.length,
    };
  }

  public serializeState(): CraftingStateData {
    return {
      unlockedRecipeIds: Array.from(this.unlockedRecipeIds).sort(),
      favoriteRecipeIds: Array.from(this.favoriteRecipeIds).sort(),
      trackedRecipeIds: [...this.trackedRecipeIds],
      useNearbyChests: this.useNearbyChests,
      purityPreference: this.purityPreference,
    };
  }

  public restoreState(state?: Partial<CraftingStateData> | null): void {
    this.resetToStarterState();
    if (!state) {
      return;
    }

    if (Array.isArray(state.unlockedRecipeIds)) {
      for (const id of state.unlockedRecipeIds) {
        if (typeof id === 'string' && getRecipeById(id)) {
          this.unlockedRecipeIds.add(id);
        }
      }
    }

    if (Array.isArray(state.favoriteRecipeIds)) {
      for (const id of state.favoriteRecipeIds) {
        if (typeof id === 'string' && getRecipeById(id)) {
          this.favoriteRecipeIds.add(id);
        }
      }
    }

    if (Array.isArray(state.trackedRecipeIds)) {
      for (const id of state.trackedRecipeIds) {
        if (
          typeof id === 'string' &&
          getRecipeById(id) &&
          !this.trackedRecipeIds.includes(id) &&
          this.trackedRecipeIds.length < MAX_TRACKED_RECIPES
        ) {
          this.trackedRecipeIds.push(id);
        }
      }
    }

    if (typeof state.useNearbyChests === 'boolean') {
      this.useNearbyChests = state.useNearbyChests;
    }

    if (state.purityPreference === 'standard_first' || state.purityPreference === 'pure_first') {
      this.purityPreference = state.purityPreference;
    }
  }

  private resolveActiveNearbyChestKeys(
    chestSystem: ChestSystem | null,
    playerTileX: number,
    playerTileY: number
  ): string[] {
    if (!this.useNearbyChests || !chestSystem) {
      return [];
    }
    return getNearbyChestKeys(
      chestSystem.serializeAll(),
      playerTileX,
      playerTileY,
      NEARBY_CHEST_RADIUS
    );
  }

  private collectMaterialCounts(
    inventory: InventorySystem,
    chestSystem: ChestSystem | null,
    activeChestKeys: readonly string[]
  ): Map<string, number> {
    const serialized = inventory.serializeState();
    const extraSlotArrays: Array<ReadonlyArray<InventorySlot | null>> = [];

    if (serialized.oreBagSlots && serialized.oreBagSlots.length > 0) {
      extraSlotArrays.push(serialized.oreBagSlots);
    }
    if (serialized.herbBagSlots && serialized.herbBagSlots.length > 0) {
      extraSlotArrays.push(serialized.herbBagSlots);
    }

    if (chestSystem && activeChestKeys.length > 0) {
      for (const key of activeChestKeys) {
        const chest = chestSystem.getChest(key);
        if (chest) {
          extraSlotArrays.push(chest.slots);
        }
      }
    }

    return countMaterialsAcrossSources(serialized.hotbar, serialized.main, extraSlotArrays);
  }

  private deductIngredientAcrossSources(
    acceptedIds: readonly string[],
    needed: number,
    mainSlots: Array<InventorySlot | null>,
    hotbarSlots: Array<InventorySlot | null>,
    chestSlotsByKey: ReadonlyMap<string, Array<InventorySlot | null>>,
    chestKeys: readonly string[],
    consumedPuritiesOut: MaterialPurity[],
    oreBagSlots: Array<InventorySlot | null> = [],
    herbBagSlots: Array<InventorySlot | null> = []
  ): number {
    interface SourceSlotCandidate {
      readonly arr: Array<InventorySlot | null>;
      readonly index: number;
      readonly acceptedOrder: number;
      readonly sourceOrder: number;
      readonly purityEligible: boolean;
      readonly purity: MaterialPurity;
    }

    const acceptedRank = new Map<string, number>();
    for (let i = 0; i < acceptedIds.length; i += 1) {
      acceptedRank.set(acceptedIds[i], i);
    }

    const candidates: SourceSlotCandidate[] = [];
    const scanArray = (arr: Array<InventorySlot | null>, sourceOrder: number): void => {
      for (let i = 0; i < arr.length; i += 1) {
        const slot = arr[i];
        if (!slot) {
          continue;
        }
        const rank = acceptedRank.get(slot.itemId);
        if (rank === undefined) {
          continue;
        }
        const purityEligible = isPurityEligibleItemId(slot.itemId);
        candidates.push({
          arr,
          index: i,
          acceptedOrder: rank,
          sourceOrder,
          purityEligible,
          purity: purityEligible ? getEffectivePurity(slot.purity) : 'standard',
        });
      }
    };

    scanArray(oreBagSlots, 0);
    scanArray(herbBagSlots, 1);
    scanArray(mainSlots, 2);
    scanArray(hotbarSlots, 3);
    for (let c = 0; c < chestKeys.length; c += 1) {
      const chestSlots = chestSlotsByKey.get(chestKeys[c]);
      if (chestSlots) {
        scanArray(chestSlots, 4 + c);
      }
    }

    candidates.sort((a, b) => {
      if (a.purityEligible || b.purityEligible) {
        const pCmp = comparePurityForConsumption(a.purity, b.purity, this.purityPreference);
        if (pCmp !== 0) {
          return pCmp;
        }
      }
      if (a.acceptedOrder !== b.acceptedOrder) {
        return a.acceptedOrder - b.acceptedOrder;
      }
      if (a.sourceOrder !== b.sourceOrder) {
        return a.sourceOrder - b.sourceOrder;
      }
      return a.index - b.index;
    });

    let remaining = needed;
    for (const cand of candidates) {
      if (remaining <= 0) {
        break;
      }
      const slot = cand.arr[cand.index];
      if (!slot) {
        continue;
      }
      const take = Math.min(slot.count, remaining);
      const left = slot.count - take;
      cand.arr[cand.index] = left > 0 ? { ...slot, count: left } : null;
      remaining -= take;
      if (cand.purityEligible) {
        for (let k = 0; k < take; k += 1) {
          consumedPuritiesOut.push(cand.purity);
        }
      }
    }
    return remaining;
  }
}
