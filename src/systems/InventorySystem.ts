import { getItemById } from '../data/ItemRegistry';
import type {
  ArmorSlotType,
  ChestData,
  EnchantId,
  EquipmentSlotKey,
  EquipmentState,
  EquipmentSummaryStats,
  GemId,
  HotbarSnapshot,
  InventorySlot,
  InventorySnapshot,
  MaterialPurity,
  PurityPreference,
  Rarity,
  SlotRef,
  TileCoord,
} from '../data/types';
import {
  BASE_MAIN_INVENTORY_SIZE,
  canUnequipOrShrinkBackpack,
  isHerbBagEligible,
  isOreBagEligible,
  MAX_MAIN_INVENTORY_SIZE,
  resolveMainInventoryCapacity,
  SPECIALTY_POUCH_SIZE,
} from './bagStorageLogic';
import {
  comparePurityForConsumption,
  getEffectivePurity,
  getSlotScaledEquipmentStats,
  isDynamicQualityEligible,
  normalizePurity,
} from './itemQualityLogic';
import { isOffhandLightItemDef, sortInventorySlots } from './uiLogic';

export const HOTBAR_SIZE = 10;
export const MAIN_INVENTORY_SIZE = BASE_MAIN_INVENTORY_SIZE;
export const AMMO_SLOTS_SIZE = 4;
export const TOTAL_INVENTORY_SLOTS = HOTBAR_SIZE + MAIN_INVENTORY_SIZE;
export { MAX_MAIN_INVENTORY_SIZE, SPECIALTY_POUCH_SIZE };

export function isAmmoItem(itemId: string): boolean {
  const def = getItemById(itemId);
  return Boolean(def && (def.ammoType === 'arrow' || def.arrowSpec !== undefined));
}

export function isOffhandLightItem(itemId: string): boolean {
  const def = getItemById(itemId);
  return isOffhandLightItemDef(def);
}

export const EQUIPMENT_SLOT_KEYS: readonly EquipmentSlotKey[] = Object.freeze([
  'helmet',
  'chest',
  'legs',
  'ring1',
  'ring2',
  'necklace',
  'trinket',
  'pet',
  'mount',
  'offhand',
  'backpack',
  'oreBag',
  'herbBag',
]);

export const ACCESSORY_SLOT_KEYS: readonly EquipmentSlotKey[] = Object.freeze([
  'ring1',
  'ring2',
  'necklace',
  'trinket',
]);

export const EQUIPMENT_SLOT_LABELS: Readonly<Record<EquipmentSlotKey, string>> = Object.freeze({
  helmet: 'Miğfer',
  chest: 'Göğüslük',
  legs: 'Dizlik',
  ring1: 'Aksesuar 1',
  ring2: 'Aksesuar 2',
  necklace: 'Aksesuar 3',
  trinket: 'Aksesuar 4',
  pet: 'Yoldaş',
  mount: 'Binek',
  offhand: 'Yan El (Işık)',
  backpack: 'Sırt Çantası',
  oreBag: 'Maden Çantası',
  herbBag: 'Bitki Çantası',
});

export function isAccessorySlotKey(slotKey: EquipmentSlotKey): boolean {
  return (
    slotKey === 'ring1' ||
    slotKey === 'ring2' ||
    slotKey === 'necklace' ||
    slotKey === 'trinket'
  );
}

export function isAccessoryArmorSlot(armorSlot: ArmorSlotType | undefined): boolean {
  return armorSlot === 'ring' || armorSlot === 'necklace' || armorSlot === 'trinket';
}

export function findEquippedAccessorySlotByItemId(
  equipment: EquipmentState,
  itemId: string,
  excludeSlotKey?: EquipmentSlotKey
): EquipmentSlotKey | null {
  for (let i = 0; i < ACCESSORY_SLOT_KEYS.length; i += 1) {
    const key = ACCESSORY_SLOT_KEYS[i];
    if (key === excludeSlotKey) {
      continue;
    }
    if (equipment[key]?.itemId === itemId) {
      return key;
    }
  }
  return null;
}



export interface AddItemResult {
  readonly added: number;
  readonly leftover: number;
  readonly rarity: Rarity;
}

export interface ItemCollectedEventPayload {
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
}

export type ItemCollectedCallback = (payload: ItemCollectedEventPayload) => void;

export interface ExternalChestAccess {
  getSlot(chestKey: string, index: number): InventorySlot | null;
  setSlot(chestKey: string, index: number, value: InventorySlot | null): boolean;
  findFirstEmptySlot(chestKey: string): number;
}

export interface SerializedInventoryState {
  readonly hotbar: ReadonlyArray<InventorySlot | null>;
  readonly main: ReadonlyArray<InventorySlot | null>;
  readonly ammoSlots?: ReadonlyArray<InventorySlot | null>;
  readonly oreBagSlots?: ReadonlyArray<InventorySlot | null>;
  readonly herbBagSlots?: ReadonlyArray<InventorySlot | null>;
  readonly oreBagAutoPickup?: boolean;
  readonly herbBagAutoPickup?: boolean;
  readonly linkedChestPos?: TileCoord | null;
  readonly selectedIndex: number;
  readonly equipment: EquipmentState;
}

export function createEmptyEquipmentState(): Record<EquipmentSlotKey, InventorySlot | null> {
  return {
    helmet: null,
    chest: null,
    legs: null,
    ring1: null,
    ring2: null,
    necklace: null,
    trinket: null,
    pet: null,
    mount: null,
    offhand: null,
    backpack: null,
    oreBag: null,
    herbBag: null,
  };
}

function areSocketedGemsEqual(
  a?: readonly GemId[],
  b?: readonly GemId[]
): boolean {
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

export function canSlotsStackTogether(a: InventorySlot, b: InventorySlot): boolean {
  return (
    a.itemId === b.itemId &&
    a.rarity === b.rarity &&
    (a.rolledRarity ?? undefined) === (b.rolledRarity ?? undefined) &&
    normalizePurity(a.purity) === normalizePurity(b.purity) &&
    a.upgradeLevel === b.upgradeLevel &&
    a.enchantId === b.enchantId &&
    areSocketedGemsEqual(a.socketedGems, b.socketedGems)
  );
}

export function isSlotCompatibleForStack(a: InventorySlot, b: InventorySlot): boolean {
  return canSlotsStackTogether(a, b);
}

export function getSlotStackSignature(slot: InventorySlot): string {
  const purity = normalizePurity(slot.purity) ?? 'standard';
  const gems = slot.socketedGems && slot.socketedGems.length > 0 ? slot.socketedGems.join(',') : '';
  return `${slot.itemId}|${slot.rarity}|${slot.rolledRarity ?? ''}|${purity}|${slot.upgradeLevel}|${slot.enchantId ?? ''}|${gems}`;
}

export function mapEquipmentSlotToArmorType(slotKey: EquipmentSlotKey): ArmorSlotType | null {
  if (slotKey === 'offhand') {
    return null;
  }
  if (slotKey === 'ring1' || slotKey === 'ring2') {
    return 'ring';
  }
  if (slotKey === 'oreBag') {
    return 'ore_bag';
  }
  if (slotKey === 'herbBag') {
    return 'herb_bag';
  }
  return slotKey;
}

export function canEquipItemInSlot(itemId: string, slotKey: EquipmentSlotKey): boolean {
  if (slotKey === 'offhand') {
    return isOffhandLightItem(itemId);
  }
  const def = getItemById(itemId);
  if (!def || !def.armorSlot) {
    return false;
  }
  if (isAccessorySlotKey(slotKey)) {
    return isAccessoryArmorSlot(def.armorSlot);
  }
  return def.armorSlot === mapEquipmentSlotToArmorType(slotKey);
}

export function getPreferredEquipmentSlot(
  itemId: string,
  equipment: EquipmentState
): EquipmentSlotKey | null {
  if (isOffhandLightItem(itemId)) {
    return 'offhand';
  }
  const def = getItemById(itemId);
  if (!def || !def.armorSlot) {
    return null;
  }
  if (isAccessoryArmorSlot(def.armorSlot)) {
    for (let i = 0; i < ACCESSORY_SLOT_KEYS.length; i += 1) {
      const key = ACCESSORY_SLOT_KEYS[i];
      if (!equipment[key]) {
        return key;
      }
    }
    return 'ring1';
  }
  if (def.armorSlot === 'ore_bag') {
    return 'oreBag';
  }
  if (def.armorSlot === 'herb_bag') {
    return 'herbBag';
  }
  if (
    def.armorSlot === 'helmet' ||
    def.armorSlot === 'chest' ||
    def.armorSlot === 'legs' ||
    def.armorSlot === 'pet' ||
    def.armorSlot === 'mount' ||
    def.armorSlot === 'backpack'
  ) {
    return def.armorSlot;
  }
  return null;
}

export function computeEquipmentStats(equipment: EquipmentState): EquipmentSummaryStats {
  let defense = 0;
  let elementalDamage = 0;
  let maxHealth = 0;
  let moveSpeed = 0;

  for (const key of EQUIPMENT_SLOT_KEYS) {
    const slot = equipment[key];
    if (!slot) {
      continue;
    }
    const def = getItemById(slot.itemId);
    if (!def?.stats) {
      continue;
    }
    const scaled = getSlotScaledEquipmentStats(slot, def);
    defense += scaled.defense;
    elementalDamage += scaled.elementalDamage;
    maxHealth += scaled.maxHealth;
    moveSpeed += scaled.moveSpeed;
  }

  return { defense, elementalDamage, maxHealth, moveSpeed };
}

export interface EquipmentComparisonResult {
  readonly targetSlot: EquipmentSlotKey;
  readonly equippedSlot: InventorySlot | null;
  readonly candidateStats: EquipmentSummaryStats;
  readonly diffs: EquipmentSummaryStats;
}

export function compareItemWithEquipped(
  itemId: string,
  equipment: EquipmentState,
  candidateSlot?: Pick<InventorySlot, 'rarity' | 'rolledRarity'> | null
): EquipmentComparisonResult | null {
  const def = getItemById(itemId);
  if (!def || !def.armorSlot) {
    return null;
  }

  const targetSlot = getPreferredEquipmentSlot(itemId, equipment);
  if (!targetSlot) {
    return null;
  }

  const equippedSlot = equipment[targetSlot] ?? null;
  const equippedDef = equippedSlot ? getItemById(equippedSlot.itemId) : undefined;
  const candidateScaled = candidateSlot ? getSlotScaledEquipmentStats(candidateSlot, def) : null;
  const equippedScaled =
    equippedSlot && equippedDef ? getSlotScaledEquipmentStats(equippedSlot, equippedDef) : null;

  const candidateStats: EquipmentSummaryStats = {
    defense: candidateScaled ? candidateScaled.defense : (def.stats?.defense ?? 0),
    elementalDamage: candidateScaled
      ? candidateScaled.elementalDamage
      : (def.stats?.elementalDamage ?? 0),
    maxHealth: candidateScaled ? candidateScaled.maxHealth : (def.stats?.maxHealth ?? 0),
    moveSpeed: candidateScaled ? candidateScaled.moveSpeed : (def.stats?.moveSpeed ?? 0),
  };

  const equippedStats: EquipmentSummaryStats = {
    defense: equippedScaled ? equippedScaled.defense : (equippedDef?.stats?.defense ?? 0),
    elementalDamage: equippedScaled
      ? equippedScaled.elementalDamage
      : (equippedDef?.stats?.elementalDamage ?? 0),
    maxHealth: equippedScaled ? equippedScaled.maxHealth : (equippedDef?.stats?.maxHealth ?? 0),
    moveSpeed: equippedScaled ? equippedScaled.moveSpeed : (equippedDef?.stats?.moveSpeed ?? 0),
  };

  return {
    targetSlot,
    equippedSlot,
    candidateStats,
    diffs: {
      defense: candidateStats.defense - equippedStats.defense,
      elementalDamage: candidateStats.elementalDamage - equippedStats.elementalDamage,
      maxHealth: candidateStats.maxHealth - equippedStats.maxHealth,
      moveSpeed: candidateStats.moveSpeed - equippedStats.moveSpeed,
    },
  };
}

/**
 * Pure helper: merges strictly matching stacks (itemId + rarity + upgradeLevel + enchantId + socketedGems)
 * up to stackLimit and sorts deterministically via v2.3.0 uiLogic.sortInventorySlots.
 */
export function mergeAndSortSlotArray(
  slots: ReadonlyArray<InventorySlot | null>,
  capacity: number
): Array<InventorySlot | null> {
  return sortInventorySlots(slots, getItemById, capacity);
}

/**
 * Hybrid Inventory & Equipment System (Phase 3.2 Hotbar + Phase 3.3 30-slot Main Inventory + 7-slot Equipment).
 * Strict stack rules: items merge ONLY when itemId + rarity + upgradeLevel all match, up to stackLimit.
 */
export class InventorySystem {
  private readonly hotbar: Array<InventorySlot | null>;
  private mainInventory: Array<InventorySlot | null>;
  private readonly ammoSlots: Array<InventorySlot | null>;
  private readonly oreBagSlots: Array<InventorySlot | null>;
  private readonly herbBagSlots: Array<InventorySlot | null>;
  private readonly equipment: Record<EquipmentSlotKey, InventorySlot | null>;
  private oreBagAutoPickup = true;
  private herbBagAutoPickup = true;
  private linkedChestPos: TileCoord | null = null;
  private lastEquipWarning: string | null = null;
  private selectedHotbarIndex = 0;
  private trashSlot: InventorySlot | null = null;
  private readonly onItemCollected: ItemCollectedCallback | null;

  public constructor(
    initializeStarterKit: boolean = true,
    onItemCollected: ItemCollectedCallback | null = null
  ) {
    this.hotbar = new Array<InventorySlot | null>(HOTBAR_SIZE).fill(null);
    this.mainInventory = new Array<InventorySlot | null>(MAIN_INVENTORY_SIZE).fill(null);
    this.ammoSlots = new Array<InventorySlot | null>(AMMO_SLOTS_SIZE).fill(null);
    this.oreBagSlots = new Array<InventorySlot | null>(SPECIALTY_POUCH_SIZE).fill(null);
    this.herbBagSlots = new Array<InventorySlot | null>(SPECIALTY_POUCH_SIZE).fill(null);
    this.equipment = createEmptyEquipmentState();
    this.onItemCollected = onItemCollected;
    if (initializeStarterKit) {
      this.resetToStarterKit();
    }
  }

  public resetToStarterKit(): void {
    this.hotbar.fill(null);
    this.mainInventory = new Array<InventorySlot | null>(MAIN_INVENTORY_SIZE).fill(null);
    this.ammoSlots.fill(null);
    this.oreBagSlots.fill(null);
    this.herbBagSlots.fill(null);
    for (const key of EQUIPMENT_SLOT_KEYS) {
      this.equipment[key] = null;
    }
    this.oreBagAutoPickup = true;
    this.herbBagAutoPickup = true;
    this.linkedChestPos = null;
    this.lastEquipWarning = null;
    this.selectedHotbarIndex = 0;
    this.trashSlot = null;

    // v2.1.0 Terraria Starter Hotbar: Slot 1 Sword, Slot 2 Axe, Slot 3 Pickaxe (Slots 4-10 empty)
    this.hotbar[0] = { itemId: 'wooden_sword', count: 1, rarity: 'common', upgradeLevel: 0 };
    this.hotbar[1] = { itemId: 'wooden_axe', count: 1, rarity: 'common', upgradeLevel: 0 };
    this.hotbar[2] = { itemId: 'wooden_pickaxe', count: 1, rarity: 'common', upgradeLevel: 0 };
  }

  public getMainCapacity(): number {
    return this.mainInventory.length;
  }

  public getLastEquipWarning(): string | null {
    return this.lastEquipWarning;
  }

  public clearLastEquipWarning(): void {
    this.lastEquipWarning = null;
  }

  public hasOreBagEquipped(): boolean {
    return this.equipment.oreBag !== null;
  }

  public hasHerbBagEquipped(): boolean {
    return this.equipment.herbBag !== null;
  }

  public getOreBagAutoPickup(): boolean {
    return this.oreBagAutoPickup;
  }

  public setOreBagAutoPickup(enabled: boolean): void {
    this.oreBagAutoPickup = Boolean(enabled);
  }

  public toggleOreBagAutoPickup(): boolean {
    this.oreBagAutoPickup = !this.oreBagAutoPickup;
    return this.oreBagAutoPickup;
  }

  public getHerbBagAutoPickup(): boolean {
    return this.herbBagAutoPickup;
  }

  public setHerbBagAutoPickup(enabled: boolean): void {
    this.herbBagAutoPickup = Boolean(enabled);
  }

  public toggleHerbBagAutoPickup(): boolean {
    this.herbBagAutoPickup = !this.herbBagAutoPickup;
    return this.herbBagAutoPickup;
  }

  public getLinkedChestPos(): TileCoord | null {
    return this.linkedChestPos ? { x: this.linkedChestPos.x, y: this.linkedChestPos.y } : null;
  }

  public setLinkedChestPos(pos: TileCoord | null): void {
    this.linkedChestPos = pos
      ? { x: Math.floor(pos.x), y: Math.floor(pos.y) }
      : null;
  }

  /**
   * Add item order:
   * 1. Existing compatible stacks in Hotbar
   * 2. Existing compatible stacks in Main Inventory
   * 3. Empty slots in Hotbar
   * 4. Empty slots in Main Inventory
   */
  public canAcceptItem(
    itemId: string,
    count: number = 1,
    rarity?: Rarity,
    upgradeLevel: number = 0,
    enchantId?: EnchantId,
    socketedGems?: readonly GemId[],
    purity?: MaterialPurity,
    rolledRarity?: Rarity
  ): boolean {
    const itemDef = getItemById(itemId);
    const requestedCount = Math.floor(count);
    if (!itemDef || requestedCount <= 0) {
      return false;
    }
    const resolvedRarity: Rarity = rarity ?? itemDef.baseRarity;
    const resolvedPurity = normalizePurity(purity);
    const stackLimit = Math.max(1, itemDef.stackLimit);
    let capacity = 0;

    const scan = (slots: ReadonlyArray<InventorySlot | null>) => {
      for (const slot of slots) {
        if (!slot) {
          capacity += stackLimit;
        } else if (
          slot.itemId === itemId &&
          slot.rarity === resolvedRarity &&
          (slot.rolledRarity ?? undefined) === (rolledRarity ?? undefined) &&
          normalizePurity(slot.purity) === resolvedPurity &&
          slot.upgradeLevel === upgradeLevel &&
          slot.enchantId === enchantId &&
          areSocketedGemsEqual(slot.socketedGems, socketedGems) &&
          slot.count < stackLimit
        ) {
          capacity += stackLimit - slot.count;
        }
        if (capacity >= requestedCount) {
          return true;
        }
      }
      return false;
    };

    if (isAmmoItem(itemId) && scan(this.ammoSlots)) {
      return true;
    }
    if (this.hasOreBagEquipped() && this.oreBagAutoPickup && isOreBagEligible(itemDef) && scan(this.oreBagSlots)) {
      return true;
    }
    if (this.hasHerbBagEquipped() && this.herbBagAutoPickup && isHerbBagEligible(itemDef) && scan(this.herbBagSlots)) {
      return true;
    }
    return scan(this.hotbar) || scan(this.mainInventory);
  }

  public addItem(
    itemId: string,
    count: number,
    rarity?: Rarity,
    upgradeLevel: number = 0,
    emitCollectEvent: boolean = false,
    enchantId?: EnchantId,
    socketedGems?: readonly GemId[],
    purity?: MaterialPurity,
    rolledRarity?: Rarity
  ): AddItemResult {
    const itemDef = getItemById(itemId);
    const requestedCount = Math.floor(count);
    const dynamicEligible = isDynamicQualityEligible(itemDef);
    const effectiveRolledRarity: Rarity | undefined = dynamicEligible ? rolledRarity : undefined;
    const resolvedRarity: Rarity = dynamicEligible
      ? (effectiveRolledRarity ?? rarity ?? itemDef?.baseRarity ?? 'common')
      : (rarity ?? itemDef?.baseRarity ?? 'common');
    const resolvedPurity = normalizePurity(purity);

    if (!itemDef || requestedCount <= 0) {
      return {
        added: 0,
        leftover: Math.max(0, requestedCount),
        rarity: resolvedRarity,
      };
    }

    const stackLimit = Math.max(1, itemDef.stackLimit);
    let remaining = requestedCount;
    const ammoItem = isAmmoItem(itemId);

    // v3.4.1 Terraria-style Quiver priority: arrows/ammo fill the 4-slot quiver first
    if (ammoItem) {
      remaining = this.fillExistingStacks(
        this.ammoSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
      remaining = this.fillEmptySlots(
        this.ammoSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
    }

    // v3.7.1 Auto-Pickup Specialty Pouches (Ore Pouch / Herb Pouch) — preserves purity & overflows cleanly
    if (
      remaining > 0 &&
      this.hasOreBagEquipped() &&
      this.oreBagAutoPickup &&
      isOreBagEligible(itemDef)
    ) {
      remaining = this.fillExistingStacks(
        this.oreBagSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
      remaining = this.fillEmptySlots(
        this.oreBagSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
    } else if (
      remaining > 0 &&
      this.hasHerbBagEquipped() &&
      this.herbBagAutoPickup &&
      isHerbBagEligible(itemDef)
    ) {
      remaining = this.fillExistingStacks(
        this.herbBagSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
      remaining = this.fillEmptySlots(
        this.herbBagSlots,
        itemId,
        resolvedRarity,
        upgradeLevel,
        stackLimit,
        remaining,
        enchantId,
        socketedGems,
        resolvedPurity,
        effectiveRolledRarity
      );
    }

    remaining = this.fillExistingStacks(
      this.hotbar,
      itemId,
      resolvedRarity,
      upgradeLevel,
      stackLimit,
      remaining,
      enchantId,
      socketedGems,
      resolvedPurity,
      effectiveRolledRarity
    );
    remaining = this.fillExistingStacks(
      this.mainInventory,
      itemId,
      resolvedRarity,
      upgradeLevel,
      stackLimit,
      remaining,
      enchantId,
      socketedGems,
      resolvedPurity,
      effectiveRolledRarity
    );
    remaining = this.fillEmptySlots(
      this.hotbar,
      itemId,
      resolvedRarity,
      upgradeLevel,
      stackLimit,
      remaining,
      enchantId,
      socketedGems,
      resolvedPurity,
      effectiveRolledRarity
    );
    remaining = this.fillEmptySlots(
      this.mainInventory,
      itemId,
      resolvedRarity,
      upgradeLevel,
      stackLimit,
      remaining,
      enchantId,
      socketedGems,
      resolvedPurity,
      effectiveRolledRarity
    );

    const added = requestedCount - remaining;
    if (added > 0 && emitCollectEvent && this.onItemCollected) {
      this.onItemCollected({
        itemId,
        count: added,
        rarity: resolvedRarity,
      });
    }

    return {
      added,
      leftover: remaining,
      rarity: resolvedRarity,
    };
  }

  private fillExistingStacks(
    target: Array<InventorySlot | null>,
    itemId: string,
    rarity: Rarity,
    upgradeLevel: number,
    stackLimit: number,
    remaining: number,
    enchantId?: EnchantId,
    socketedGems?: readonly GemId[],
    purity?: MaterialPurity,
    rolledRarity?: Rarity
  ): number {
    let left = remaining;
    for (let i = 0; i < target.length && left > 0; i += 1) {
      const slot = target[i];
      if (
        !slot ||
        slot.itemId !== itemId ||
        slot.rarity !== rarity ||
        (slot.rolledRarity ?? undefined) === undefined !== (rolledRarity === undefined) ||
        slot.rolledRarity !== rolledRarity ||
        normalizePurity(slot.purity) !== purity ||
        slot.upgradeLevel !== upgradeLevel ||
        slot.enchantId !== enchantId ||
        !areSocketedGemsEqual(slot.socketedGems, socketedGems) ||
        slot.count >= stackLimit
      ) {
        continue;
      }
      const space = stackLimit - slot.count;
      const toAdd = Math.min(space, left);
      target[i] = { ...slot, count: slot.count + toAdd };
      left -= toAdd;
    }
    return left;
  }

  private fillEmptySlots(
    target: Array<InventorySlot | null>,
    itemId: string,
    rarity: Rarity,
    upgradeLevel: number,
    stackLimit: number,
    remaining: number,
    enchantId?: EnchantId,
    socketedGems?: readonly GemId[],
    purity?: MaterialPurity,
    rolledRarity?: Rarity
  ): number {
    let left = remaining;
    for (let i = 0; i < target.length && left > 0; i += 1) {
      if (target[i] !== null) {
        continue;
      }
      const toAdd = Math.min(stackLimit, left);
      target[i] = {
        itemId,
        count: toAdd,
        rarity,
        ...(rolledRarity ? { rolledRarity } : {}),
        ...(purity ? { purity } : {}),
        upgradeLevel,
        ...(enchantId ? { enchantId } : {}),
        ...(socketedGems && socketedGems.length > 0
          ? { socketedGems: [...socketedGems] }
          : {}),
      };
      left -= toAdd;
    }
    return left;
  }

  public consumeSelectedItem(amount: number = 1): boolean {
    const safeAmount = Math.floor(amount);
    if (safeAmount <= 0) {
      return false;
    }

    const slot = this.hotbar[this.selectedHotbarIndex];
    if (!slot || slot.count < safeAmount) {
      return false;
    }

    const nextCount = slot.count - safeAmount;
    this.hotbar[this.selectedHotbarIndex] =
      nextCount > 0 ? { ...slot, count: nextCount } : null;
    return true;
  }

  public countItem(itemId: string): number {
    let total = 0;
    const scan = (arr: ReadonlyArray<InventorySlot | null>): void => {
      for (let i = 0; i < arr.length; i += 1) {
        const slot = arr[i];
        if (slot && slot.itemId === itemId) {
          total += slot.count;
        }
      }
    };
    scan(this.ammoSlots);
    scan(this.oreBagSlots);
    scan(this.herbBagSlots);
    scan(this.hotbar);
    scan(this.mainInventory);
    return total;
  }

  public removeItem(itemId: string, amount: number = 1): boolean {
    const safeAmount = Math.floor(amount);
    if (safeAmount <= 0) {
      return false;
    }
    if (this.countItem(itemId) < safeAmount) {
      return false;
    }
    let remaining = safeAmount;
    const consumeFrom = (arr: (InventorySlot | null)[]): void => {
      for (let i = 0; i < arr.length && remaining > 0; i += 1) {
        const slot = arr[i];
        if (!slot || slot.itemId !== itemId) {
          continue;
        }
        const take = Math.min(slot.count, remaining);
        remaining -= take;
        const left = slot.count - take;
        arr[i] = left > 0 ? { ...slot, count: left } : null;
      }
    };
    // v3.4.1 / v3.7.1 Consumption priority: Ammo -> Specialty Pouches -> Hotbar -> Main Bag
    consumeFrom(this.ammoSlots);
    consumeFrom(this.oreBagSlots);
    consumeFrom(this.herbBagSlots);
    consumeFrom(this.hotbar);
    consumeFrom(this.mainInventory);
    return remaining === 0;
  }

  /**
   * Counts how many units of `itemId` are held in each MaterialPurity tier (standard / pure / flawless).
   */
  public countItemByPurity(itemId: string): Readonly<Record<MaterialPurity, number>> {
    const counts: Record<MaterialPurity, number> = {
      standard: 0,
      pure: 0,
      flawless: 0,
    };
    const scan = (arr: ReadonlyArray<InventorySlot | null>): void => {
      for (let i = 0; i < arr.length; i += 1) {
        const slot = arr[i];
        if (slot && slot.itemId === itemId) {
          const p = getEffectivePurity(slot.purity);
          counts[p] += slot.count;
        }
      }
    };
    scan(this.ammoSlots);
    scan(this.oreBagSlots);
    scan(this.herbBagSlots);
    scan(this.mainInventory);
    scan(this.hotbar);
    return counts;
  }

  /**
   * Removes `amount` units of `itemId`, either matching an exact `exactPurity` ('standard'|'pure'|'flawless')
   * or ordered by `preference` ('standard_first' | 'pure_first') when `exactPurity` is omitted.
   */
  public removeItemWithPurity(
    itemId: string,
    amount: number = 1,
    exactPurity?: MaterialPurity,
    preference: PurityPreference = 'standard_first'
  ): boolean {
    const safeAmount = Math.floor(amount);
    if (safeAmount <= 0) {
      return false;
    }
    const byPurity = this.countItemByPurity(itemId);
    const available = exactPurity
      ? byPurity[exactPurity]
      : byPurity.standard + byPurity.pure + byPurity.flawless;
    if (available < safeAmount) {
      return false;
    }

    interface SlotCandidate {
      readonly arr: Array<InventorySlot | null>;
      readonly index: number;
      readonly sourceOrder: number;
      readonly purity: MaterialPurity;
    }

    const candidates: SlotCandidate[] = [];
    const collect = (arr: Array<InventorySlot | null>, sourceOrder: number): void => {
      for (let i = 0; i < arr.length; i += 1) {
        const slot = arr[i];
        if (!slot || slot.itemId !== itemId) {
          continue;
        }
        const eff = getEffectivePurity(slot.purity);
        if (exactPurity && eff !== exactPurity) {
          continue;
        }
        candidates.push({ arr, index: i, sourceOrder, purity: eff });
      }
    };

    collect(this.oreBagSlots, 0);
    collect(this.herbBagSlots, 1);
    collect(this.mainInventory, 2);
    collect(this.hotbar, 3);
    collect(this.ammoSlots, 4);

    candidates.sort((a, b) => {
      const pCmp = comparePurityForConsumption(a.purity, b.purity, preference);
      if (pCmp !== 0) {
        return pCmp;
      }
      if (a.sourceOrder !== b.sourceOrder) {
        return a.sourceOrder - b.sourceOrder;
      }
      return a.index - b.index;
    });

    let remaining = safeAmount;
    for (const c of candidates) {
      if (remaining <= 0) {
        break;
      }
      const slot = c.arr[c.index];
      if (!slot) {
        continue;
      }
      const take = Math.min(slot.count, remaining);
      remaining -= take;
      const left = slot.count - take;
      c.arr[c.index] = left > 0 ? { ...slot, count: left } : null;
    }
    return remaining === 0;
  }

  public getSelectedSlot(): InventorySlot | null {
    return this.hotbar[this.selectedHotbarIndex];
  }

  public getSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= HOTBAR_SIZE) {
      return null;
    }
    return this.hotbar[index];
  }

  public setHotbarSlot(index: number, value: InventorySlot | null): boolean {
    if (index < 0 || index >= HOTBAR_SIZE) {
      return false;
    }
    this.hotbar[index] = value ? { ...value } : null;
    return true;
  }

  public getMainSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= this.mainInventory.length) {
      return null;
    }
    return this.mainInventory[index];
  }

  public setMainSlot(index: number, value: InventorySlot | null): boolean {
    if (index < 0 || index >= this.mainInventory.length) {
      return false;
    }
    this.mainInventory[index] = value ? { ...value } : null;
    return true;
  }

  public getAmmoSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= AMMO_SLOTS_SIZE) {
      return null;
    }
    return this.ammoSlots[index];
  }

  public setAmmoSlot(index: number, value: InventorySlot | null): boolean {
    if (index < 0 || index >= AMMO_SLOTS_SIZE) {
      return false;
    }
    if (value !== null && !isAmmoItem(value.itemId)) {
      return false;
    }
    this.ammoSlots[index] = value ? { ...value } : null;
    return true;
  }

  public getOreBagSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= this.oreBagSlots.length) {
      return null;
    }
    return this.oreBagSlots[index];
  }

  public setOreBagSlot(index: number, value: InventorySlot | null): boolean {
    if (index < 0 || index >= this.oreBagSlots.length) {
      return false;
    }
    if (value !== null && !isOreBagEligible(getItemById(value.itemId))) {
      return false;
    }
    this.oreBagSlots[index] = value ? { ...value } : null;
    return true;
  }

  public getHerbBagSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= this.herbBagSlots.length) {
      return null;
    }
    return this.herbBagSlots[index];
  }

  public setHerbBagSlot(index: number, value: InventorySlot | null): boolean {
    if (index < 0 || index >= this.herbBagSlots.length) {
      return false;
    }
    if (value !== null && !isHerbBagEligible(getItemById(value.itemId))) {
      return false;
    }
    this.herbBagSlots[index] = value ? { ...value } : null;
    return true;
  }

  public getEquipmentSlot(slotKey: EquipmentSlotKey): InventorySlot | null {
    return this.equipment[slotKey];
  }

  public getSlotByRef(ref: SlotRef): InventorySlot | null {
    const slot = this.readSlotRef(ref);
    return slot
      ? {
          ...slot,
          ...(slot.socketedGems ? { socketedGems: [...slot.socketedGems] } : {}),
        }
      : null;
  }

  public setSlotByRef(ref: SlotRef, value: InventorySlot | null): boolean {
    if (ref.container === 'chest') {
      return false;
    }
    return this.writeSlotRef(
      ref,
      value
        ? {
            ...value,
            ...(value.socketedGems && value.socketedGems.length > 0
              ? { socketedGems: [...value.socketedGems] }
              : {}),
          }
        : null
    );
  }

  public applyEnchantAtRef(ref: SlotRef, enchantId: EnchantId): boolean {
    if (ref.container === 'chest') {
      return false;
    }
    const existing = this.readSlotRef(ref);
    if (!existing || existing.count <= 0) {
      return false;
    }
    return this.writeSlotRef(ref, { ...existing, enchantId });
  }

  public getEquipment(): EquipmentState {
    return {
      helmet: this.equipment.helmet ? { ...this.equipment.helmet } : null,
      chest: this.equipment.chest ? { ...this.equipment.chest } : null,
      legs: this.equipment.legs ? { ...this.equipment.legs } : null,
      ring1: this.equipment.ring1 ? { ...this.equipment.ring1 } : null,
      ring2: this.equipment.ring2 ? { ...this.equipment.ring2 } : null,
      necklace: this.equipment.necklace ? { ...this.equipment.necklace } : null,
      trinket: this.equipment.trinket ? { ...this.equipment.trinket } : null,
      pet: this.equipment.pet ? { ...this.equipment.pet } : null,
      mount: this.equipment.mount ? { ...this.equipment.mount } : null,
      offhand: this.equipment.offhand ? { ...this.equipment.offhand } : null,
      backpack: this.equipment.backpack ? { ...this.equipment.backpack } : null,
      oreBag: this.equipment.oreBag ? { ...this.equipment.oreBag } : null,
      herbBag: this.equipment.herbBag ? { ...this.equipment.herbBag } : null,
    };
  }

  public getSelectedIndex(): number {
    return this.selectedHotbarIndex;
  }

  public selectSlot(index: number): number {
    const clamped = Math.max(0, Math.min(HOTBAR_SIZE - 1, Math.floor(index)));
    this.selectedHotbarIndex = clamped;
    return this.selectedHotbarIndex;
  }

  public cycleSlot(delta: number): number {
    if (delta === 0) {
      return this.selectedHotbarIndex;
    }
    const step = delta > 0 ? 1 : -1;
    this.selectedHotbarIndex =
      (((this.selectedHotbarIndex + step) % HOTBAR_SIZE) + HOTBAR_SIZE) % HOTBAR_SIZE;
    return this.selectedHotbarIndex;
  }

  public clearHotbar(): void {
    this.hotbar.fill(null);
  }

  public clearAll(): void {
    this.hotbar.fill(null);
    this.mainInventory = new Array<InventorySlot | null>(MAIN_INVENTORY_SIZE).fill(null);
    this.ammoSlots.fill(null);
    this.oreBagSlots.fill(null);
    this.herbBagSlots.fill(null);
    for (const key of EQUIPMENT_SLOT_KEYS) {
      this.equipment[key] = null;
    }
    this.linkedChestPos = null;
    this.lastEquipWarning = null;
    this.trashSlot = null;
  }

  public getTrashSlot(): InventorySlot | null {
    return this.trashSlot
      ? {
          ...this.trashSlot,
          ...(this.trashSlot.socketedGems && this.trashSlot.socketedGems.length > 0
            ? { socketedGems: [...this.trashSlot.socketedGems] }
            : {}),
        }
      : null;
  }

  /**
   * Terraria-style Trash Slot (v2.4.0):
   * Moves an unwanted item stack into the Trash Slot (overwriting any previously trashed item).
   * The most recently trashed item stays recoverable until another item is trashed.
   */
  public trashFromSlot(ref: SlotRef, chestAccess?: ExternalChestAccess): boolean {
    const source = this.readSlotRef(ref, chestAccess);
    if (!source || source.count <= 0) {
      return false;
    }
    if (ref.container === 'equipment' && ref.slotKey === 'backpack') {
      const shrinkCheck = canUnequipOrShrinkBackpack(this.mainInventory, BASE_MAIN_INVENTORY_SIZE);
      if (!shrinkCheck.ok) {
        this.lastEquipWarning = shrinkCheck.warningMessage;
        return false;
      }
      this.mainInventory = shrinkCheck.compactedMain;
      this.lastEquipWarning = null;
    }
    const cleared = this.writeSlotRef(ref, null, chestAccess);
    if (!cleared) {
      return false;
    }
    this.trashSlot = {
      ...source,
      ...(source.socketedGems && source.socketedGems.length > 0
        ? { socketedGems: [...source.socketedGems] }
        : {}),
    };
    return true;
  }

  /**
   * Recovers the last trashed item back into an optional target slot or the first free bag/hotbar slot.
   */
  public restoreTrashSlot(targetRef?: SlotRef, chestAccess?: ExternalChestAccess): boolean {
    if (!this.trashSlot || this.trashSlot.count <= 0) {
      return false;
    }
    const item = this.trashSlot;

    if (targetRef) {
      const existing = this.readSlotRef(targetRef, chestAccess);
      if (existing === null) {
        if (targetRef.container === 'equipment') {
          const duplicateBlocked =
            isAccessorySlotKey(targetRef.slotKey) &&
            findEquippedAccessorySlotByItemId(this.equipment, item.itemId, targetRef.slotKey) !==
              null;
          const validCount = targetRef.slotKey === 'offhand' ? item.count >= 1 : item.count === 1;
          if (
            !duplicateBlocked &&
            canEquipItemInSlot(item.itemId, targetRef.slotKey) &&
            validCount
          ) {
            if (this.writeSlotRef(targetRef, item, chestAccess)) {
              this.trashSlot = null;
              return true;
            }
          }
        } else if (targetRef.container === 'ammo') {
          if (isAmmoItem(item.itemId) && this.writeSlotRef(targetRef, item, chestAccess)) {
            this.trashSlot = null;
            return true;
          }
        } else if (this.writeSlotRef(targetRef, item, chestAccess)) {
          this.trashSlot = null;
          return true;
        }
      }
    }

    const def = getItemById(item.itemId);
    const limit = Math.max(1, def?.stackLimit ?? 999);
    let remaining = item.count;
    let movedAny = false;

    const placeInto = (arr: Array<InventorySlot | null>) => {
      for (let i = 0; i < arr.length && remaining > 0; i += 1) {
        const cur = arr[i];
        if (cur && isSlotCompatibleForStack(cur, item) && cur.count < limit) {
          const add = Math.min(limit - cur.count, remaining);
          arr[i] = { ...cur, count: cur.count + add };
          remaining -= add;
          movedAny = true;
        }
      }
      for (let i = 0; i < arr.length && remaining > 0; i += 1) {
        if (arr[i] === null) {
          const add = Math.min(limit, remaining);
          arr[i] = {
            ...item,
            count: add,
            ...(item.socketedGems && item.socketedGems.length > 0
              ? { socketedGems: [...item.socketedGems] }
              : {}),
          };
          remaining -= add;
          movedAny = true;
        }
      }
    };

    if (isAmmoItem(item.itemId)) {
      placeInto(this.ammoSlots);
    }
    if (remaining > 0) {
      placeInto(this.mainInventory);
    }
    if (remaining > 0) {
      placeInto(this.hotbar);
    }

    if (!movedAny) {
      return false;
    }
    this.trashSlot = remaining > 0 ? { ...item, count: remaining } : null;
    return true;
  }

  private readSlotRef(
    ref: SlotRef,
    chestAccess?: ExternalChestAccess
  ): InventorySlot | null {
    if (ref.container === 'hotbar') {
      return this.getSlot(ref.index);
    }
    if (ref.container === 'main') {
      return this.getMainSlot(ref.index);
    }
    if (ref.container === 'ammo') {
      return this.getAmmoSlot(ref.index);
    }
    if (ref.container === 'oreBag') {
      return this.getOreBagSlot(ref.index);
    }
    if (ref.container === 'herbBag') {
      return this.getHerbBagSlot(ref.index);
    }
    if (ref.container === 'equipment') {
      return this.equipment[ref.slotKey];
    }
    if (ref.container === 'chest') {
      return chestAccess ? chestAccess.getSlot(ref.chestKey, ref.index) : null;
    }
    return null;
  }

  private writeSlotRef(
    ref: SlotRef,
    value: InventorySlot | null,
    chestAccess?: ExternalChestAccess
  ): boolean {
    if (ref.container === 'hotbar') {
      return this.setHotbarSlot(ref.index, value);
    }
    if (ref.container === 'main') {
      return this.setMainSlot(ref.index, value);
    }
    if (ref.container === 'ammo') {
      return this.setAmmoSlot(ref.index, value);
    }
    if (ref.container === 'oreBag') {
      return this.setOreBagSlot(ref.index, value);
    }
    if (ref.container === 'herbBag') {
      return this.setHerbBagSlot(ref.index, value);
    }
    if (ref.container === 'equipment') {
      if (value !== null && !canEquipItemInSlot(value.itemId, ref.slotKey)) {
        return false;
      }
      if (ref.slotKey === 'backpack') {
        const nextCap = resolveMainInventoryCapacity(value?.itemId);
        const check = canUnequipOrShrinkBackpack(this.mainInventory, nextCap);
        if (!check.ok) {
          this.lastEquipWarning = check.warningMessage;
          return false;
        }
        this.mainInventory = check.compactedMain;
        this.lastEquipWarning = null;
      }
      this.equipment[ref.slotKey] = value ? { ...value } : null;
      return true;
    }
    if (ref.container === 'chest') {
      return chestAccess ? chestAccess.setSlot(ref.chestKey, ref.index, value) : false;
    }
    return false;
  }

  private areSameSlotRef(a: SlotRef, b: SlotRef): boolean {
    if (a.container !== b.container) {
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

  /**
   * Moves, merges, or swaps items between any two slots (Hotbar <-> Main <-> Ammo <-> Ore/Herb Pouch <-> Equipment <-> Open Chest).
   * Enforces equipment slot compatibility, specialty pouch eligibility, lossless backpack shrink protection,
   * and strict stack identity (itemId + rarity + rolledRarity + purity + upgradeLevel + enchant + gems).
   */
  public moveOrSwapSlot(
    from: SlotRef,
    to: SlotRef,
    chestAccess?: ExternalChestAccess
  ): boolean {
    this.lastEquipWarning = null;
    if (this.areSameSlotRef(from, to)) {
      return false;
    }

    const source = this.readSlotRef(from, chestAccess);
    if (!source) {
      return false;
    }
    const target = this.readSlotRef(to, chestAccess);

    // Ammo quiver validation (only arrows/ammo allowed)
    if (to.container === 'ammo' && !isAmmoItem(source.itemId)) {
      return false;
    }
    if (from.container === 'ammo' && target !== null && !isAmmoItem(target.itemId)) {
      return false;
    }

    // Specialty pouch validation (Ore Pouch / Herb Pouch)
    if (to.container === 'oreBag' && !isOreBagEligible(getItemById(source.itemId))) {
      return false;
    }
    if (from.container === 'oreBag' && target !== null && !isOreBagEligible(getItemById(target.itemId))) {
      return false;
    }
    if (to.container === 'herbBag' && !isHerbBagEligible(getItemById(source.itemId))) {
      return false;
    }
    if (from.container === 'herbBag' && target !== null && !isHerbBagEligible(getItemById(target.itemId))) {
      return false;
    }

    // Equipment slot validation for destination and swap-back source (including duplicate accessory prevention)
    if (to.container === 'equipment') {
      const validSourceCount = to.slotKey === 'offhand' ? source.count >= 1 : source.count === 1;
      if (!canEquipItemInSlot(source.itemId, to.slotKey) || !validSourceCount) {
        return false;
      }
      if (
        from.container !== 'equipment' &&
        isAccessorySlotKey(to.slotKey) &&
        findEquippedAccessorySlotByItemId(this.equipment, source.itemId, to.slotKey) !== null
      ) {
        return false;
      }
    }
    if (from.container === 'equipment' && target !== null) {
      const validTargetCount = from.slotKey === 'offhand' ? target.count >= 1 : target.count === 1;
      if (!canEquipItemInSlot(target.itemId, from.slotKey) || !validTargetCount) {
        return false;
      }
      if (
        to.container !== 'equipment' &&
        isAccessorySlotKey(from.slotKey) &&
        findEquippedAccessorySlotByItemId(this.equipment, target.itemId, from.slotKey) !== null
      ) {
        return false;
      }
    }

    // v3.7.1 Lossless backpack resize guard when swapping/moving into or out of the backpack equipment slot
    const touchesBackpack =
      (to.container === 'equipment' && to.slotKey === 'backpack') ||
      (from.container === 'equipment' && from.slotKey === 'backpack');
    if (touchesBackpack) {
      const nextBackpackSlot =
        to.container === 'equipment' && to.slotKey === 'backpack' ? source : target;
      const nextCap = resolveMainInventoryCapacity(nextBackpackSlot?.itemId);
      const simulatedMain = this.mainInventory.map((s) => (s ? { ...s } : null));
      if (from.container === 'main') {
        simulatedMain[from.index] = target ? { ...target } : null;
      }
      if (to.container === 'main') {
        simulatedMain[to.index] = source ? { ...source } : null;
      }
      const shrinkCheck = canUnequipOrShrinkBackpack(simulatedMain, nextCap);
      if (!shrinkCheck.ok) {
        this.lastEquipWarning = shrinkCheck.warningMessage;
        return false;
      }

      // Commit cleanly without losing any slot (including relocated upper slots)
      if (from.container !== 'main' && from.container !== 'equipment') {
        if (!this.writeSlotRef(from, target, chestAccess)) {
          return false;
        }
      }
      if (to.container !== 'main' && to.container !== 'equipment') {
        if (!this.writeSlotRef(to, source, chestAccess)) {
          if (from.container !== 'main' && from.container !== 'equipment') {
            this.writeSlotRef(from, source, chestAccess);
          }
          return false;
        }
      }
      this.mainInventory = shrinkCheck.compactedMain;
      this.equipment.backpack = nextBackpackSlot ? { ...nextBackpackSlot } : null;
      this.lastEquipWarning = null;
      return true;
    }

    // Attempt stack merge if target holds identical itemId + rarity + rolledRarity + purity + upgradeLevel (also allowed for offhand stacks)
    const allowStackMerge =
      (to.container !== 'equipment' || to.slotKey === 'offhand') &&
      (from.container !== 'equipment' || from.slotKey === 'offhand');
    if (
      target !== null &&
      allowStackMerge &&
      isSlotCompatibleForStack(source, target)
    ) {
      const def = getItemById(target.itemId);
      const limit = Math.max(1, def?.stackLimit ?? 999);
      if (target.count < limit) {
        const space = limit - target.count;
        const moved = Math.min(space, source.count);
        const remaining = source.count - moved;
        const wroteTarget = this.writeSlotRef(
          to,
          { ...target, count: target.count + moved },
          chestAccess
        );
        if (!wroteTarget) {
          return false;
        }
        this.writeSlotRef(
          from,
          remaining > 0 ? { ...source, count: remaining } : null,
          chestAccess
        );
        return true;
      }
    }

    // Otherwise swap
    const wroteTarget = this.writeSlotRef(to, source, chestAccess);
    if (!wroteTarget) {
      return false;
    }
    const wroteSource = this.writeSlotRef(from, target, chestAccess);
    if (!wroteSource) {
      // Roll back
      this.writeSlotRef(to, target, chestAccess);
      return false;
    }
    return true;
  }

  /**
   * Splits half of a stack (floor(count / 2)) into the first available empty slot in the same container
   * (or main inventory fallback for hotbar/main/pouches).
   */
  public splitStack(ref: SlotRef, chestAccess?: ExternalChestAccess): boolean {
    if (ref.container === 'equipment') {
      return false;
    }
    const source = this.readSlotRef(ref, chestAccess);
    if (!source || source.count < 2) {
      return false;
    }

    const splitCount = Math.floor(source.count / 2);
    const keepCount = source.count - splitCount;

    if (ref.container === 'chest') {
      if (!chestAccess) {
        return false;
      }
      const emptyIdx = chestAccess.findFirstEmptySlot(ref.chestKey);
      if (emptyIdx === -1) {
        return false;
      }
      chestAccess.setSlot(ref.chestKey, ref.index, { ...source, count: keepCount });
      chestAccess.setSlot(ref.chestKey, emptyIdx, { ...source, count: splitCount });
      return true;
    }

    // Prefer empty slot in same container, then fallback to other player containers
    const primaryArr =
      ref.container === 'ammo'
        ? this.ammoSlots
        : ref.container === 'oreBag'
          ? this.oreBagSlots
          : ref.container === 'herbBag'
            ? this.herbBagSlots
            : ref.container === 'hotbar'
              ? this.hotbar
              : this.mainInventory;
    const secondaryArrs =
      ref.container === 'ammo' || ref.container === 'oreBag' || ref.container === 'herbBag'
        ? [this.mainInventory, this.hotbar]
        : ref.container === 'hotbar'
          ? [this.mainInventory]
          : [this.hotbar];

    const primaryEmpty = primaryArr.findIndex((s) => s === null);
    if (primaryEmpty !== -1) {
      primaryArr[ref.index] = { ...source, count: keepCount };
      primaryArr[primaryEmpty] = { ...source, count: splitCount };
      return true;
    }

    for (const secArr of secondaryArrs) {
      const secondaryEmpty = secArr.findIndex((s) => s === null);
      if (secondaryEmpty !== -1) {
        primaryArr[ref.index] = { ...source, count: keepCount };
        secArr[secondaryEmpty] = { ...source, count: splitCount };
        return true;
      }
    }

    return false;
  }

  /**
   * Equips an armor/accessory/storage bag item from hotbar or main inventory into its matching equipment slot.
   * Swaps any previously equipped item back into the source slot (with lossless shrink guard for backpacks).
   */
  public equipItem(
    source: { readonly container: 'hotbar' | 'main'; readonly index: number },
    explicitSlotKey?: EquipmentSlotKey
  ): boolean {
    this.lastEquipWarning = null;
    const slot = this.readSlotRef(source);
    if (!slot || slot.count < 1) {
      return false;
    }

    const targetKey = explicitSlotKey ?? getPreferredEquipmentSlot(slot.itemId, this.equipment);
    if (!targetKey || !canEquipItemInSlot(slot.itemId, targetKey)) {
      return false;
    }
    if (targetKey !== 'offhand' && slot.count !== 1) {
      return false;
    }

    if (isAccessorySlotKey(targetKey)) {
      const duplicateSlot = explicitSlotKey
        ? findEquippedAccessorySlotByItemId(this.equipment, slot.itemId, targetKey)
        : findEquippedAccessorySlotByItemId(this.equipment, slot.itemId);
      if (duplicateSlot !== null) {
        return false;
      }
    }

    const previous = this.equipment[targetKey];
    if (targetKey === 'backpack') {
      const nextCap = resolveMainInventoryCapacity(slot.itemId);
      const simulatedMain = this.mainInventory.map((s) => (s ? { ...s } : null));
      if (source.container === 'main') {
        simulatedMain[source.index] = previous ? { ...previous } : null;
      }
      const shrinkCheck = canUnequipOrShrinkBackpack(simulatedMain, nextCap);
      if (!shrinkCheck.ok) {
        this.lastEquipWarning = shrinkCheck.warningMessage;
        return false;
      }
      this.mainInventory = shrinkCheck.compactedMain;
      this.equipment.backpack = { ...slot };
      if (source.container === 'hotbar') {
        this.hotbar[source.index] = previous ? { ...previous } : null;
      }
      this.lastEquipWarning = null;
      return true;
    }

    if (
      targetKey === 'offhand' &&
      previous !== null &&
      isSlotCompatibleForStack(slot, previous)
    ) {
      const def = getItemById(previous.itemId);
      const limit = Math.max(1, def?.stackLimit ?? 999);
      if (previous.count < limit) {
        const moved = Math.min(limit - previous.count, slot.count);
        const remaining = slot.count - moved;
        this.equipment.offhand = { ...previous, count: previous.count + moved };
        this.writeSlotRef(source, remaining > 0 ? { ...slot, count: remaining } : null);
        return true;
      }
    }
    this.equipment[targetKey] = { ...slot };
    this.writeSlotRef(source, previous);
    return true;
  }

  /**
   * Unequips an item from an equipment slot into the first available empty slot (Main first, then Hotbar).
   * For backpacks, enforces lossless capacity shrink protection so items in upper slots are NEVER lost.
   */
  public unequipItem(slotKey: EquipmentSlotKey): boolean {
    this.lastEquipWarning = null;
    const equipped = this.equipment[slotKey];
    if (!equipped) {
      return false;
    }

    if (slotKey === 'backpack') {
      const shrinkCheck = canUnequipOrShrinkBackpack(this.mainInventory, BASE_MAIN_INVENTORY_SIZE);
      if (!shrinkCheck.ok) {
        this.lastEquipWarning = shrinkCheck.warningMessage;
        return false;
      }
      const nextMain = shrinkCheck.compactedMain;
      const mainEmpty = nextMain.findIndex((s) => s === null);
      if (mainEmpty !== -1) {
        nextMain[mainEmpty] = { ...equipped };
        this.mainInventory = nextMain;
        this.equipment.backpack = null;
        return true;
      }
      const hotbarEmpty = this.hotbar.findIndex((s) => s === null);
      if (hotbarEmpty !== -1) {
        this.mainInventory = nextMain;
        this.hotbar[hotbarEmpty] = { ...equipped };
        this.equipment.backpack = null;
        return true;
      }
      this.lastEquipWarning = 'Sırt çantasını çıkarmak için önce en az 1 boş yuva aç!';
      return false;
    }

    const mainEmpty = this.mainInventory.findIndex((s) => s === null);
    if (mainEmpty !== -1) {
      this.mainInventory[mainEmpty] = { ...equipped };
      this.equipment[slotKey] = null;
      return true;
    }

    const hotbarEmpty = this.hotbar.findIndex((s) => s === null);
    if (hotbarEmpty !== -1) {
      this.hotbar[hotbarEmpty] = { ...equipped };
      this.equipment[slotKey] = null;
      return true;
    }

    return false;
  }

  /**
   * Moves all eligible ores/gems (for 'oreBag') or herbs/seeds/crops (for 'herbBag')
   * from Main Inventory into the specialty pouch, preserving purity and stacking cleanly.
   * Returns total number of items moved.
   */
  public transferEligibleFromMainToPouch(pouch: 'oreBag' | 'herbBag'): number {
    const targetArr = pouch === 'oreBag' ? this.oreBagSlots : this.herbBagSlots;
    const predicate = pouch === 'oreBag' ? isOreBagEligible : isHerbBagEligible;
    let movedTotal = 0;

    for (let i = 0; i < this.mainInventory.length; i += 1) {
      const slot = this.mainInventory[i];
      if (!slot || slot.count <= 0) {
        continue;
      }
      const def = getItemById(slot.itemId);
      if (!def || !predicate(def)) {
        continue;
      }
      const limit = Math.max(1, def.stackLimit);
      let remaining = slot.count;
      remaining = this.fillExistingStacks(
        targetArr,
        slot.itemId,
        slot.rarity,
        slot.upgradeLevel,
        limit,
        remaining,
        slot.enchantId,
        slot.socketedGems,
        normalizePurity(slot.purity),
        slot.rolledRarity
      );
      remaining = this.fillEmptySlots(
        targetArr,
        slot.itemId,
        slot.rarity,
        slot.upgradeLevel,
        limit,
        remaining,
        slot.enchantId,
        slot.socketedGems,
        normalizePurity(slot.purity),
        slot.rolledRarity
      );
      const moved = slot.count - remaining;
      if (moved > 0) {
        movedTotal += moved;
        this.mainInventory[i] = remaining > 0 ? { ...slot, count: remaining } : null;
      }
    }

    return movedTotal;
  }

  public sortPouch(pouch: 'oreBag' | 'herbBag'): void {
    const targetArr = pouch === 'oreBag' ? this.oreBagSlots : this.herbBagSlots;
    const sorted = mergeAndSortSlotArray(targetArr, SPECIALTY_POUCH_SIZE);
    for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
      targetArr[i] = sorted[i];
    }
  }

  /**
   * Explicit v2.3.0 main-inventory sorter: merges compatible stacks and orders deterministically
   * without touching the player's Hotbar layout.
   */
  public sortMainInventory(): void {
    this.sortInventory('main');
  }

  /**
   * Quick-transfers a slot between Hotbar, Main Inventory, Ammo Quiver, and Ore/Herb Pouches.
   */
  public quickTransferBetweenHotbarAndMain(
    sourceContainer: 'hotbar' | 'main' | 'ammo' | 'oreBag' | 'herbBag',
    index: number
  ): boolean {
    const srcArr =
      sourceContainer === 'ammo'
        ? this.ammoSlots
        : sourceContainer === 'oreBag'
          ? this.oreBagSlots
          : sourceContainer === 'herbBag'
            ? this.herbBagSlots
            : sourceContainer === 'hotbar'
              ? this.hotbar
              : this.mainInventory;
    if (index < 0 || index >= srcArr.length) {
      return false;
    }
    const source = srcArr[index];
    if (!source || source.count <= 0) {
      return false;
    }
    const def = getItemById(source.itemId);
    const limit = Math.max(1, def?.stackLimit ?? 999);
    let remaining = source.count;
    let movedAny = false;

    const transferInto = (dstArr: Array<InventorySlot | null>): void => {
      for (let i = 0; i < dstArr.length && remaining > 0; i += 1) {
        const target = dstArr[i];
        if (target && isSlotCompatibleForStack(target, source) && target.count < limit) {
          const space = limit - target.count;
          const move = Math.min(space, remaining);
          dstArr[i] = { ...target, count: target.count + move };
          remaining -= move;
          movedAny = true;
        }
      }

      for (let i = 0; i < dstArr.length && remaining > 0; i += 1) {
        if (dstArr[i] === null) {
          const move = Math.min(limit, remaining);
          dstArr[i] = {
            ...source,
            count: move,
            ...(source.socketedGems && source.socketedGems.length > 0
              ? { socketedGems: [...source.socketedGems] }
              : {}),
          };
          remaining -= move;
          movedAny = true;
        }
      }
    };

    if (
      sourceContainer === 'ammo' ||
      sourceContainer === 'oreBag' ||
      sourceContainer === 'herbBag'
    ) {
      transferInto(this.mainInventory);
      if (remaining > 0) {
        transferInto(this.hotbar);
      }
    } else if (isAmmoItem(source.itemId)) {
      transferInto(this.ammoSlots);
      if (!movedAny) {
        transferInto(sourceContainer === 'hotbar' ? this.mainInventory : this.hotbar);
      }
    } else {
      transferInto(sourceContainer === 'hotbar' ? this.mainInventory : this.hotbar);
    }

    if (!movedAny) {
      return false;
    }
    srcArr[index] = remaining > 0 ? { ...source, count: remaining } : null;
    return true;
  }

  /**
   * Auto-sorts and merges compatible stacks in the Main Inventory (30/40/50/60 slots, preserving Hotbar layout by default).
   */
  public sortInventory(scope: 'main' | 'all' = 'main'): void {
    const mainCap = this.mainInventory.length;
    if (scope === 'main') {
      const sortedMain = mergeAndSortSlotArray(this.mainInventory, mainCap);
      for (let i = 0; i < mainCap; i += 1) {
        this.mainInventory[i] = sortedMain[i];
      }
      return;
    }

    const combined = [...this.hotbar, ...this.mainInventory];
    const sortedAll = mergeAndSortSlotArray(combined, HOTBAR_SIZE + mainCap);
    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      this.hotbar[i] = sortedAll[i];
    }
    for (let i = 0; i < mainCap; i += 1) {
      this.mainInventory[i] = sortedAll[HOTBAR_SIZE + i];
    }
  }

  public getHotbarSnapshot(): HotbarSnapshot {
    return {
      slots: this.hotbar.map((slot) => (slot ? { ...slot } : null)),
      selectedIndex: this.selectedHotbarIndex,
    };
  }

  public getFullSnapshot(activeChest: ChestData | null = null): InventorySnapshot {
    return {
      hotbar: this.hotbar.map((slot) => (slot ? { ...slot } : null)),
      selectedIndex: this.selectedHotbarIndex,
      main: this.mainInventory.map((slot) => (slot ? { ...slot } : null)),
      mainCapacity: this.mainInventory.length,
      ammoSlots: this.ammoSlots.map((slot) => (slot ? { ...slot } : null)),
      oreBagSlots: this.oreBagSlots.map((slot) => (slot ? { ...slot } : null)),
      herbBagSlots: this.herbBagSlots.map((slot) => (slot ? { ...slot } : null)),
      oreBagAutoPickup: this.oreBagAutoPickup,
      herbBagAutoPickup: this.herbBagAutoPickup,
      linkedChestPos: this.getLinkedChestPos(),
      equipment: this.getEquipment(),
      activeChest,
      trashSlot: this.getTrashSlot(),
    };
  }

  public serializeState(): SerializedInventoryState {
    return {
      hotbar: this.hotbar.map((slot) => (slot ? { ...slot } : null)),
      main: this.mainInventory.map((slot) => (slot ? { ...slot } : null)),
      ammoSlots: this.ammoSlots.map((slot) => (slot ? { ...slot } : null)),
      oreBagSlots: this.oreBagSlots.map((slot) => (slot ? { ...slot } : null)),
      herbBagSlots: this.herbBagSlots.map((slot) => (slot ? { ...slot } : null)),
      oreBagAutoPickup: this.oreBagAutoPickup,
      herbBagAutoPickup: this.herbBagAutoPickup,
      linkedChestPos: this.getLinkedChestPos(),
      selectedIndex: this.selectedHotbarIndex,
      equipment: this.getEquipment(),
    };
  }

  public restoreState(state: SerializedInventoryState): void {
    this.hotbar.fill(null);
    this.ammoSlots.fill(null);
    this.oreBagSlots.fill(null);
    this.herbBagSlots.fill(null);
    this.trashSlot = null;
    this.lastEquipWarning = null;

    for (const key of EQUIPMENT_SLOT_KEYS) {
      const eq = state.equipment[key];
      this.equipment[key] = eq && canEquipItemInSlot(eq.itemId, key) ? { ...eq } : null;
    }

    const backpackCap = resolveMainInventoryCapacity(this.equipment.backpack?.itemId);
    const savedMainLen = Array.isArray(state.main) ? state.main.length : MAIN_INVENTORY_SIZE;
    const restoredCap = Math.max(
      MAIN_INVENTORY_SIZE,
      Math.min(MAX_MAIN_INVENTORY_SIZE, Math.max(backpackCap, savedMainLen))
    );
    this.mainInventory = new Array<InventorySlot | null>(restoredCap).fill(null);

    for (let i = 0; i < HOTBAR_SIZE; i += 1) {
      const s = state.hotbar[i];
      this.hotbar[i] = s ? { ...s } : null;
    }
    for (let i = 0; i < restoredCap; i += 1) {
      const s = state.main[i];
      this.mainInventory[i] = s ? { ...s } : null;
    }
    if (Array.isArray(state.ammoSlots)) {
      for (let i = 0; i < AMMO_SLOTS_SIZE; i += 1) {
        const s = state.ammoSlots[i];
        this.ammoSlots[i] = s && isAmmoItem(s.itemId) ? { ...s } : null;
      }
    }
    if (Array.isArray(state.oreBagSlots)) {
      for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
        const s = state.oreBagSlots[i];
        this.oreBagSlots[i] = s && isOreBagEligible(getItemById(s.itemId)) ? { ...s } : null;
      }
    }
    if (Array.isArray(state.herbBagSlots)) {
      for (let i = 0; i < SPECIALTY_POUCH_SIZE; i += 1) {
        const s = state.herbBagSlots[i];
        this.herbBagSlots[i] = s && isHerbBagEligible(getItemById(s.itemId)) ? { ...s } : null;
      }
    }
    this.oreBagAutoPickup =
      typeof state.oreBagAutoPickup === 'boolean' ? state.oreBagAutoPickup : true;
    this.herbBagAutoPickup =
      typeof state.herbBagAutoPickup === 'boolean' ? state.herbBagAutoPickup : true;
    this.linkedChestPos =
      state.linkedChestPos &&
      typeof state.linkedChestPos.x === 'number' &&
      typeof state.linkedChestPos.y === 'number'
        ? { x: Math.floor(state.linkedChestPos.x), y: Math.floor(state.linkedChestPos.y) }
        : null;
    this.selectSlot(state.selectedIndex);
  }
}
