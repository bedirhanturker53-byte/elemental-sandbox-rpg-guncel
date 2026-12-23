import { getGemById, isGemId } from '../data/GemRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  EquipmentSlotKey,
  EquipmentState,
  GemId,
  InventorySlot,
  ItemData,
  PlayableElementId,
  Rarity,
  SlotRef,
  WalletData,
} from '../data/types';
import { EQUIPMENT_SLOT_KEYS, type InventorySystem } from './InventorySystem';
import {
  getEquipmentSocketCount,
  isEquipmentQualityEligible,
  MAX_QUALITY_SOCKETS,
} from './itemQualityLogic';

export const MAX_UPGRADE_LEVEL = 5;
export const MAX_GEM_SOCKETS_CAP = MAX_QUALITY_SOCKETS;

export interface UpgradeMaterialCost {
  readonly itemId: string;
  readonly count: number;
}

export interface UpgradeCost {
  readonly nextLevel: number;
  readonly copperCost: number;
  readonly ancientTokensCost: number;
  readonly materials: readonly UpgradeMaterialCost[];
}

export interface UpgradeStatBonus {
  readonly damageBonus: number;
  readonly defenseBonus: number;
  readonly maxHealthBonus: number;
  readonly maxManaBonus: number;
}

export interface UpgradeAndGemAggregate {
  readonly armorDefense: number;
  readonly armorMaxHealth: number;
  readonly armorMaxMana: number;
  readonly armorMoveSpeedPct: number;
  readonly armorCritChancePct: number;
  readonly armorResistances: Readonly<Record<PlayableElementId, number>>;
  readonly weaponDamageBonus: number;
  readonly weaponElementalDamage: number;
  readonly weaponCritChancePct: number;
  readonly weaponAttackSpeedPct: number;
  readonly weaponGemElements: readonly PlayableElementId[];
}

export function normalizeSocketedGems(raw: unknown): readonly GemId[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) {
    return undefined;
  }
  const valid: GemId[] = [];
  for (const entry of raw) {
    if (isGemId(entry)) {
      valid.push(entry);
      if (valid.length >= MAX_GEM_SOCKETS_CAP) {
        break;
      }
    }
  }
  return valid.length > 0 ? Object.freeze(valid) : undefined;
}

export function clampUpgradeLevel(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.min(MAX_UPGRADE_LEVEL, Math.floor(raw)));
}

export function areGemArraysEqual(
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

export function canUpgradeItem(item: ItemData): boolean {
  return (
    item.category === 'weapon' ||
    item.category === 'armor' ||
    item.category === 'accessory'
  );
}

/**
 * v2.9.0 Dynamic Gem Socket Count (0..4) based on equipment quality:
 * - Non-weapon / non-armor / non-accessory -> 0 sockets
 * - common -> 0, uncommon -> 1, rare -> 2, epic -> 3, legendary/mythic -> 4
 * - When a full InventorySlot is supplied, never returns fewer than already-socketed gems (legacy protection).
 */
export function getMaxGemSockets(
  item: ItemData,
  rarityOrSlot?: Rarity | Pick<InventorySlot, 'rarity' | 'rolledRarity' | 'socketedGems'>
): number {
  if (!canUpgradeItem(item)) {
    return 0;
  }
  return getEquipmentSocketCount(item, rarityOrSlot ?? item.baseRarity);
}

export function canSocketItem(
  item: ItemData,
  rarityOrSlot?: Rarity | Pick<InventorySlot, 'rarity' | 'rolledRarity' | 'socketedGems'>
): boolean {
  return getMaxGemSockets(item, rarityOrSlot) > 0;
}

function resolveElementCrystalId(element?: PlayableElementId): string {
  switch (element) {
    case 'water':
      return 'coral_crystal';
    case 'earth':
      return 'earth_ore';
    case 'air':
      return 'sky_crystal';
    case 'frost':
      return 'frost_crystal';
    case 'lightning':
      return 'lightning_crystal';
    case 'fire':
    default:
      return 'fire_crystal';
  }
}

export function getUpgradeCost(
  item: ItemData,
  currentLevel: number
): UpgradeCost | null {
  if (!canUpgradeItem(item)) {
    return null;
  }
  const safeLevel = Math.floor(currentLevel);
  if (!Number.isFinite(safeLevel) || safeLevel < 0 || safeLevel >= MAX_UPGRADE_LEVEL) {
    return null;
  }

  const nextLevel = safeLevel + 1;
  switch (nextLevel) {
    case 1:
      return Object.freeze({
        nextLevel: 1,
        copperCost: 120,
        ancientTokensCost: 0,
        materials: Object.freeze([
          Object.freeze({ itemId: 'iron_ingot', count: 3 }),
          Object.freeze({ itemId: 'obsidian', count: 2 }),
        ]),
      });
    case 2:
      return Object.freeze({
        nextLevel: 2,
        copperCost: 240,
        ancientTokensCost: 0,
        materials: Object.freeze([
          Object.freeze({ itemId: 'iron_ingot', count: 5 }),
          Object.freeze({ itemId: 'obsidian', count: 4 }),
        ]),
      });
    case 3:
      return Object.freeze({
        nextLevel: 3,
        copperCost: 420,
        ancientTokensCost: 0,
        materials: Object.freeze([
          Object.freeze({ itemId: 'fire_iron_ingot', count: 3 }),
          Object.freeze({ itemId: 'ancient_stone', count: 4 }),
        ]),
      });
    case 4:
      return Object.freeze({
        nextLevel: 4,
        copperCost: 680,
        ancientTokensCost: 0,
        materials: Object.freeze([
          Object.freeze({ itemId: 'fire_iron_ingot', count: 5 }),
          Object.freeze({ itemId: 'ancient_stone', count: 6 }),
        ]),
      });
    case 5:
    default:
      return Object.freeze({
        nextLevel: 5,
        copperCost: 1000,
        ancientTokensCost: 1,
        materials: Object.freeze([
          Object.freeze({ itemId: resolveElementCrystalId(item.element), count: 3 }),
          Object.freeze({ itemId: 'fire_iron_ingot', count: 6 }),
          Object.freeze({ itemId: 'ancient_stone', count: 8 }),
        ]),
      });
  }
}

export function getUpgradeStatBonus(
  item: ItemData,
  upgradeLevel: number
): UpgradeStatBonus {
  const lvl = clampUpgradeLevel(upgradeLevel);
  if (lvl <= 0 || !canUpgradeItem(item)) {
    return Object.freeze({
      damageBonus: 0,
      defenseBonus: 0,
      maxHealthBonus: 0,
      maxManaBonus: 0,
    });
  }

  if (item.category === 'weapon') {
    const baseDamage = item.baseDamage ?? 0;
    const damageBonus =
      baseDamage > 0 ? Math.max(lvl, Math.round(baseDamage * 0.1 * lvl)) : 0;
    return Object.freeze({
      damageBonus,
      defenseBonus: 0,
      maxHealthBonus: 0,
      maxManaBonus: 0,
    });
  }

  if (item.category === 'armor') {
    return Object.freeze({
      damageBonus: 0,
      defenseBonus: lvl * 2,
      maxHealthBonus: lvl * 8,
      maxManaBonus: 0,
    });
  }

  // accessory
  return Object.freeze({
    damageBonus: 0,
    defenseBonus: lvl * 1,
    maxHealthBonus: lvl * 6,
    maxManaBonus: lvl * 5,
  });
}

export interface SocketGemSlotResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextSlot?: InventorySlot;
}

export function socketGemIntoSlot(
  slot: InventorySlot,
  item: ItemData,
  gemId: GemId
): SocketGemSlotResult {
  if (!isGemId(gemId)) {
    return { ok: false, reason: 'Geçersiz mücevher.' };
  }
  const maxSockets = getMaxGemSockets(item, slot);
  if (maxSockets <= 0) {
    return {
      ok: false,
      reason: canUpgradeItem(item)
        ? 'Bu ekipmanın 0 soketi var — Demirci\'de Yeniden Döverek soket açabilirsin.'
        : 'Bu eşyaya mücevher soketlenemez.',
    };
  }
  if (slot.count > 1) {
    return { ok: false, reason: 'Yığınlanmış eşyalara soket takılamaz.' };
  }
  const existing = slot.socketedGems ?? [];
  if (existing.length >= maxSockets) {
    return {
      ok: false,
      reason: `Tüm soketler dolu (${existing.length}/${maxSockets}). Önce bir mücevher çıkar.`,
    };
  }
  const nextGems: readonly GemId[] = Object.freeze([...existing, gemId]);
  return {
    ok: true,
    nextSlot: {
      ...slot,
      socketedGems: nextGems,
    },
  };
}

export interface UnsocketGemSlotResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextSlot?: InventorySlot;
  readonly removedGemId?: GemId;
}

export function unsocketGemFromSlot(
  slot: InventorySlot,
  gemIndex: number
): UnsocketGemSlotResult {
  const existing = slot.socketedGems ?? [];
  if (
    !Number.isInteger(gemIndex) ||
    gemIndex < 0 ||
    gemIndex >= existing.length
  ) {
    return { ok: false, reason: 'Çıkarılacak mücevher bulunamadı.' };
  }
  const removedGemId = existing[gemIndex];
  const remaining = existing.filter((_, idx) => idx !== gemIndex);
  const nextSlot: InventorySlot =
    remaining.length > 0
      ? {
          ...slot,
          socketedGems: Object.freeze(remaining),
        }
      : {
          itemId: slot.itemId,
          count: slot.count,
          rarity: slot.rarity,
          ...(slot.rolledRarity ? { rolledRarity: slot.rolledRarity } : {}),
          ...(slot.purity ? { purity: slot.purity } : {}),
          upgradeLevel: slot.upgradeLevel,
          ...(slot.enchantId ? { enchantId: slot.enchantId } : {}),
        };

  return {
    ok: true,
    nextSlot,
    removedGemId,
  };
}

export interface UpgradeSlotResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextSlot?: InventorySlot;
  readonly newLevel?: number;
}

export function upgradeEquipmentSlot(
  slot: InventorySlot,
  item: ItemData
): UpgradeSlotResult {
  if (!canUpgradeItem(item)) {
    return { ok: false, reason: 'Bu eşya yükseltilemez.' };
  }
  const current = clampUpgradeLevel(slot.upgradeLevel);
  if (current >= MAX_UPGRADE_LEVEL) {
    return {
      ok: false,
      reason: `Eşya zaten maksimum seviyede (+${MAX_UPGRADE_LEVEL}).`,
    };
  }
  const newLevel = current + 1;
  return {
    ok: true,
    newLevel,
    nextSlot: {
      ...slot,
      upgradeLevel: newLevel,
    },
  };
}

/**
 * Single-source aggregation for all equipped armor/accessory upgrades + socketed gems,
 * plus the currently active held weapon slot's upgrade + socketed gems.
 */
export function aggregateUpgradeAndGemBonuses(
  equipment: EquipmentState,
  activeWeaponSlot: InventorySlot | null
): UpgradeAndGemAggregate {
  let armorDefense = 0;
  let armorMaxHealth = 0;
  let armorMaxMana = 0;
  let armorMoveSpeedPct = 0;
  let armorCritChancePct = 0;
  const resistances: Record<PlayableElementId, number> = {
    fire: 0,
    water: 0,
    earth: 0,
    air: 0,
    frost: 0,
    lightning: 0,
  };

  for (const key of EQUIPMENT_SLOT_KEYS) {
    const slot = equipment[key];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (!item) {
      continue;
    }
    const upg = getUpgradeStatBonus(item, slot.upgradeLevel);
    armorDefense += upg.defenseBonus;
    armorMaxHealth += upg.maxHealthBonus;
    armorMaxMana += upg.maxManaBonus;

    if (slot.socketedGems && slot.socketedGems.length > 0) {
      for (const gemId of slot.socketedGems) {
        const gem = getGemById(gemId);
        if (!gem) {
          continue;
        }
        armorDefense += gem.armorBonus.defense ?? 0;
        armorMaxHealth += gem.armorBonus.maxHealth ?? 0;
        armorMaxMana += gem.armorBonus.maxMana ?? 0;
        armorMoveSpeedPct += gem.armorBonus.moveSpeed ?? 0;
        armorCritChancePct += gem.armorBonus.criticalChance ?? 0;
        if (gem.armorBonus.resistance) {
          resistances[gem.element] =
            (resistances[gem.element] ?? 0) + gem.armorBonus.resistance;
        }
      }
    }
  }

  let weaponDamageBonus = 0;
  let weaponElementalDamage = 0;
  let weaponCritChancePct = 0;
  let weaponAttackSpeedPct = 0;
  const weaponGemElements: PlayableElementId[] = [];

  if (activeWeaponSlot) {
    const weaponItem = getItemById(activeWeaponSlot.itemId);
    if (weaponItem && weaponItem.category === 'weapon') {
      const upg = getUpgradeStatBonus(weaponItem, activeWeaponSlot.upgradeLevel);
      weaponDamageBonus += upg.damageBonus;
      if (activeWeaponSlot.socketedGems && activeWeaponSlot.socketedGems.length > 0) {
        for (const gemId of activeWeaponSlot.socketedGems) {
          const gem = getGemById(gemId);
          if (!gem) {
            continue;
          }
          weaponElementalDamage += gem.weaponBonus.elementalDamage ?? 0;
          weaponCritChancePct += gem.weaponBonus.criticalChance ?? 0;
          weaponAttackSpeedPct += gem.weaponBonus.attackSpeedBonus ?? 0;
          weaponGemElements.push(gem.element);
        }
      }
    }
  }

  return Object.freeze({
    armorDefense,
    armorMaxHealth,
    armorMaxMana,
    armorMoveSpeedPct,
    armorCritChancePct,
    armorResistances: Object.freeze(resistances),
    weaponDamageBonus,
    weaponElementalDamage,
    weaponCritChancePct,
    weaponAttackSpeedPct,
    weaponGemElements: Object.freeze(weaponGemElements),
  });
}

export interface ForgeTargetEntry {
  readonly ref: SlotRef;
  readonly slot: InventorySlot;
  readonly item: ItemData;
  readonly locationLabel: string;
}

const EQUIPMENT_LABELS: Readonly<Record<EquipmentSlotKey, string>> = Object.freeze({
  helmet: 'Kask',
  chest: 'Zırh',
  legs: 'Pantolon',
  ring1: 'Yüzük 1',
  ring2: 'Yüzük 2',
  necklace: 'Kolye',
  trinket: 'Tılsım',
  pet: 'Yoldaş',
  mount: 'Binek',
  offhand: 'Yan El (Işık)',
  backpack: 'Sırt Çantası',
  oreBag: 'Maden Çantası',
  herbBag: 'Bitki Çantası',
});

export function collectForgeableItems(
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  equipment: EquipmentState
): readonly ForgeTargetEntry[] {
  const entries: ForgeTargetEntry[] = [];

  for (const key of EQUIPMENT_SLOT_KEYS) {
    const slot = equipment[key];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && canUpgradeItem(item)) {
      entries.push({
        ref: { container: 'equipment', slotKey: key },
        slot,
        item,
        locationLabel: `Kuşanılı · ${EQUIPMENT_LABELS[key]}`,
      });
    }
  }

  for (let i = 0; i < hotbar.length; i += 1) {
    const slot = hotbar[i];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && canUpgradeItem(item)) {
      entries.push({
        ref: { container: 'hotbar', index: i },
        slot,
        item,
        locationLabel: `Hotbar #${i + 1}`,
      });
    }
  }

  for (let i = 0; i < main.length; i += 1) {
    const slot = main[i];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && canUpgradeItem(item)) {
      entries.push({
        ref: { container: 'main', index: i },
        slot,
        item,
        locationLabel: `Çanta #${i + 1}`,
      });
    }
  }

  return entries;
}

/**
 * Collects all Reforge-eligible equipment (weapons, armor, accessories, pickaxes, and axes)
 * from equipped slots, hotbar, and main inventory for the Blacksmith NPC Reforge tab.
 */
export function collectReforgeableItems(
  hotbar: ReadonlyArray<InventorySlot | null>,
  main: ReadonlyArray<InventorySlot | null>,
  equipment: EquipmentState
): readonly ForgeTargetEntry[] {
  const entries: ForgeTargetEntry[] = [];

  for (const key of EQUIPMENT_SLOT_KEYS) {
    const slot = equipment[key];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && isEquipmentQualityEligible(item)) {
      entries.push({
        ref: { container: 'equipment', slotKey: key },
        slot,
        item,
        locationLabel: `Kuşanılı · ${EQUIPMENT_LABELS[key]}`,
      });
    }
  }

  for (let i = 0; i < hotbar.length; i += 1) {
    const slot = hotbar[i];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && isEquipmentQualityEligible(item)) {
      entries.push({
        ref: { container: 'hotbar', index: i },
        slot,
        item,
        locationLabel: `Hotbar #${i + 1}`,
      });
    }
  }

  for (let i = 0; i < main.length; i += 1) {
    const slot = main[i];
    if (!slot) {
      continue;
    }
    const item = getItemById(slot.itemId);
    if (item && isEquipmentQualityEligible(item)) {
      entries.push({
        ref: { container: 'main', index: i },
        slot,
        item,
        locationLabel: `Çanta #${i + 1}`,
      });
    }
  }

  return entries;
}

export interface InventoryGemSocketOutcome {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextSlot?: InventorySlot;
  readonly gemId?: GemId;
}

export function applySocketGemToInventory(
  inventory: InventorySystem,
  targetRef: SlotRef,
  gemId: GemId
): InventoryGemSocketOutcome {
  const slot = inventory.getSlotByRef(targetRef);
  if (!slot) {
    return { ok: false, reason: 'Hedef yuva boş.' };
  }
  const item = getItemById(slot.itemId);
  if (!item) {
    return { ok: false, reason: 'Eşya tanımı bulunamadı.' };
  }
  if (inventory.countItem(gemId) < 1) {
    const gemDef = getGemById(gemId);
    return {
      ok: false,
      reason: `Envanterde ${gemDef?.name ?? gemId} bulunmuyor.`,
    };
  }
  const socketRes = socketGemIntoSlot(slot, item, gemId);
  if (!socketRes.ok || !socketRes.nextSlot) {
    return { ok: false, reason: socketRes.reason };
  }
  const consumed = inventory.removeItem(gemId, 1);
  if (!consumed) {
    return { ok: false, reason: 'Mücevher tüketilemedi.' };
  }
  const saved = inventory.setSlotByRef(targetRef, socketRes.nextSlot);
  if (!saved) {
    // Refund gem on unexpected ref failure
    const gemDef = getGemById(gemId);
    inventory.addItem(gemId, 1, gemDef?.rarity ?? 'rare');
    return { ok: false, reason: 'Hedef yuva güncellenemedi.' };
  }
  return { ok: true, nextSlot: socketRes.nextSlot, gemId };
}

export function applyUnsocketGemFromInventory(
  inventory: InventorySystem,
  targetRef: SlotRef,
  gemIndex: number
): InventoryGemSocketOutcome {
  const slot = inventory.getSlotByRef(targetRef);
  if (!slot) {
    return { ok: false, reason: 'Hedef yuva boş.' };
  }
  const unsocketRes = unsocketGemFromSlot(slot, gemIndex);
  if (!unsocketRes.ok || !unsocketRes.nextSlot || !unsocketRes.removedGemId) {
    return { ok: false, reason: unsocketRes.reason };
  }
  const gemDef = getGemById(unsocketRes.removedGemId);
  const gemRarity = gemDef?.rarity ?? 'rare';
  if (!inventory.canAcceptItem(unsocketRes.removedGemId, 1, gemRarity)) {
    return {
      ok: false,
      reason: 'Mücevheri geri koymak için envanterde boş yer yok.',
    };
  }
  const saved = inventory.setSlotByRef(targetRef, unsocketRes.nextSlot);
  if (!saved) {
    return { ok: false, reason: 'Hedef yuva güncellenemedi.' };
  }
  inventory.addItem(unsocketRes.removedGemId, 1, gemRarity);
  return {
    ok: true,
    nextSlot: unsocketRes.nextSlot,
    gemId: unsocketRes.removedGemId,
  };
}

export interface InventoryUpgradeOutcome {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextSlot?: InventorySlot;
  readonly newLevel?: number;
  readonly nextWallet?: WalletData;
}

export function canAffordUpgradeCounts(
  cost: UpgradeCost,
  wallet: WalletData,
  getCount: (itemId: string) => number
): { readonly ok: boolean; readonly reason?: string } {
  if (wallet.copper < cost.copperCost) {
    return { ok: false, reason: `Yetersiz Bakır (${cost.copperCost} gerekli).` };
  }
  if (wallet.ancientTokens < cost.ancientTokensCost) {
    return {
      ok: false,
      reason: `Yetersiz Kadim Jeton (${cost.ancientTokensCost} gerekli).`,
    };
  }
  for (const mat of cost.materials) {
    const have = getCount(mat.itemId);
    if (have < mat.count) {
      const def = getItemById(mat.itemId);
      return {
        ok: false,
        reason: `Eksik malzeme: ${def?.name ?? mat.itemId} (${have}/${mat.count}).`,
      };
    }
  }
  return { ok: true };
}

export function canAffordUpgrade(
  inventory: InventorySystem,
  wallet: WalletData,
  cost: UpgradeCost
): { readonly ok: boolean; readonly reason?: string } {
  return canAffordUpgradeCounts(cost, wallet, (itemId) => inventory.countItem(itemId));
}

export function applyUpgradeToInventory(
  inventory: InventorySystem,
  wallet: WalletData,
  targetRef: SlotRef
): InventoryUpgradeOutcome {
  const slot = inventory.getSlotByRef(targetRef);
  if (!slot) {
    return { ok: false, reason: 'Hedef yuva boş.' };
  }
  const item = getItemById(slot.itemId);
  if (!item) {
    return { ok: false, reason: 'Eşya tanımı bulunamadı.' };
  }
  const cost = getUpgradeCost(item, slot.upgradeLevel);
  if (!cost) {
    return {
      ok: false,
      reason:
        slot.upgradeLevel >= MAX_UPGRADE_LEVEL
          ? `Eşya zaten maksimum seviyede (+${MAX_UPGRADE_LEVEL}).`
          : 'Bu eşya yükseltilemez.',
    };
  }

  const afford = canAffordUpgrade(inventory, wallet, cost);
  if (!afford.ok) {
    return { ok: false, reason: afford.reason };
  }

  const upgradeRes = upgradeEquipmentSlot(slot, item);
  if (!upgradeRes.ok || !upgradeRes.nextSlot || upgradeRes.newLevel === undefined) {
    return { ok: false, reason: upgradeRes.reason };
  }

  const nextWallet: WalletData = {
    copper: Math.max(0, wallet.copper - cost.copperCost),
    ancientTokens: Math.max(0, wallet.ancientTokens - cost.ancientTokensCost),
  };

  // Consume required materials
  for (const mat of cost.materials) {
    inventory.removeItem(mat.itemId, mat.count);
  }

  const saved = inventory.setSlotByRef(targetRef, upgradeRes.nextSlot);
  if (!saved) {
    return { ok: false, reason: 'Hedef yuva güncellenemedi.' };
  }

  return {
    ok: true,
    nextSlot: upgradeRes.nextSlot,
    newLevel: upgradeRes.newLevel,
    nextWallet,
  };
}
