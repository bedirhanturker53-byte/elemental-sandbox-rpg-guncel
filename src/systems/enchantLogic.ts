import { getEnchantById } from '../data/EnchantRegistry';
import { getItemById } from '../data/ItemRegistry';
import type {
  EnchantDefinition,
  EnchantId,
  EnchantTargetKind,
  EquipmentState,
  InventorySlot,
  ItemData,
  SlotRef,
  WalletData,
} from '../data/types';
import type { InventorySystem } from './InventorySystem';
import { normalizeWallet } from './LootSystem';

export interface EnchantEligibilityResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface EnchantAffordabilityResult {
  readonly canAfford: boolean;
  readonly missingCopper: number;
  readonly missingIngredients: readonly {
    readonly itemId: string;
    readonly required: number;
    readonly owned: number;
  }[];
}

export interface ApplyEnchantResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly nextWallet: WalletData;
  readonly itemId?: string;
  readonly enchant?: EnchantDefinition;
}

export interface EquipmentEnchantBonuses {
  readonly defenseBonus: number;
  readonly allElementResistanceBonus: number;
  readonly moveSpeedBonusRatio: number;
  readonly dashCooldownReductionRatio: number;
}

export function getItemEnchantTargetKind(item: ItemData | undefined): EnchantTargetKind | null {
  if (!item) {
    return null;
  }
  if (item.weaponType !== undefined) {
    return 'weapon';
  }
  if (item.armorSlot !== undefined) {
    return 'armor_or_accessory';
  }
  return null;
}

export function canApplyEnchantToItem(
  item: ItemData | undefined,
  enchantId: EnchantId
): EnchantEligibilityResult {
  if (!item) {
    return { ok: false, reason: 'Geçersiz eşya.' };
  }
  const enchant = getEnchantById(enchantId);
  if (!enchant) {
    return { ok: false, reason: 'Geçersiz efsun kimliği.' };
  }
  const itemTargetKind = getItemEnchantTargetKind(item);
  if (!itemTargetKind) {
    return { ok: false, reason: 'Yalnızca silah, zırh veya aksesuar efsunlanabilir.' };
  }
  if (itemTargetKind !== enchant.targetKind) {
    return {
      ok: false,
      reason:
        enchant.targetKind === 'weapon'
          ? 'Bu efsun yalnızca silahlara uygulanabilir.'
          : 'Bu efsun yalnızca zırh veya aksesuarlara uygulanabilir.',
    };
  }
  return { ok: true };
}

export function checkEnchantAffordability(
  enchantId: EnchantId,
  inventory: InventorySystem,
  wallet: WalletData
): EnchantAffordabilityResult {
  const enchant = getEnchantById(enchantId);
  if (!enchant) {
    return {
      canAfford: false,
      missingCopper: 0,
      missingIngredients: [],
    };
  }

  const safeWallet = normalizeWallet(wallet);
  const missingCopper = Math.max(0, enchant.copperCost - safeWallet.copper);
  const missingIngredients: {
    readonly itemId: string;
    readonly required: number;
    readonly owned: number;
  }[] = [];

  for (const ing of enchant.ingredients) {
    const owned = inventory.countItem(ing.itemId);
    if (owned < ing.count) {
      missingIngredients.push({
        itemId: ing.itemId,
        required: ing.count,
        owned,
      });
    }
  }

  return {
    canAfford: missingCopper === 0 && missingIngredients.length === 0,
    missingCopper,
    missingIngredients,
  };
}

function readSlotByRef(inventory: InventorySystem, ref: SlotRef): InventorySlot | null {
  if (ref.container === 'hotbar') {
    return inventory.getSlot(ref.index);
  }
  if (ref.container === 'main') {
    return inventory.getMainSlot(ref.index);
  }
  if (ref.container === 'equipment') {
    return inventory.getEquipmentSlot(ref.slotKey);
  }
  return null;
}

/**
 * Atomically checks eligibility + material/copper affordability and applies the enchant.
 * Never consumes materials or copper if any precondition fails.
 */
export function applyEnchantToSlot(params: {
  readonly targetRef: SlotRef;
  readonly enchantId: EnchantId;
  readonly inventory: InventorySystem;
  readonly wallet: WalletData;
}): ApplyEnchantResult {
  const safeWallet = normalizeWallet(params.wallet);
  if (params.targetRef.container === 'chest') {
    return {
      ok: false,
      reason: 'Sandıktaki eşyaları önce envanterine al.',
      nextWallet: safeWallet,
    };
  }

  const slot = readSlotByRef(params.inventory, params.targetRef);
  if (!slot || slot.count <= 0) {
    return {
      ok: false,
      reason: 'Seçilen yuvada efsunlanacak eşya yok.',
      nextWallet: safeWallet,
    };
  }

  const itemDef = getItemById(slot.itemId);
  const eligibility = canApplyEnchantToItem(itemDef, params.enchantId);
  if (!eligibility.ok || !itemDef) {
    return {
      ok: false,
      reason: eligibility.reason ?? 'Bu eşya efsunlanamaz.',
      nextWallet: safeWallet,
    };
  }

  if (slot.enchantId === params.enchantId) {
    return {
      ok: false,
      reason: 'Bu eşya zaten aynı efsuna sahip.',
      nextWallet: safeWallet,
    };
  }

  const enchant = getEnchantById(params.enchantId);
  if (!enchant) {
    return {
      ok: false,
      reason: 'Efsun tanımı bulunamadı.',
      nextWallet: safeWallet,
    };
  }

  const affordability = checkEnchantAffordability(params.enchantId, params.inventory, safeWallet);
  if (!affordability.canAfford) {
    if (affordability.missingCopper > 0) {
      return {
        ok: false,
        reason: `Yetersiz bakır (${affordability.missingCopper} Bakır eksik).`,
        nextWallet: safeWallet,
      };
    }
    return {
      ok: false,
      reason: 'Gerekli efsun malzemeleri eksik.',
      nextWallet: safeWallet,
    };
  }

  // Atomic consumption after all checks pass
  for (const ing of enchant.ingredients) {
    params.inventory.removeItem(ing.itemId, ing.count);
  }

  const applied = params.inventory.applyEnchantAtRef(params.targetRef, params.enchantId);
  if (!applied) {
    // Refund materials defensively if slot mutation unexpectedly failed
    for (const ing of enchant.ingredients) {
      params.inventory.addItem(ing.itemId, ing.count);
    }
    return {
      ok: false,
      reason: 'Efsun yuvaya yazılamadı.',
      nextWallet: safeWallet,
    };
  }

  return {
    ok: true,
    nextWallet: {
      copper: safeWallet.copper - enchant.copperCost,
      ancientTokens: safeWallet.ancientTokens,
    },
    itemId: slot.itemId,
    enchant,
  };
}

/**
 * Pure aggregation of permanent armor/accessory enchant bonuses across equipped slots.
 * Fed once into computeDerivedCharacterStats so stats are never double-counted.
 */
export function aggregateEquipmentEnchantBonuses(
  equipment: EquipmentState
): EquipmentEnchantBonuses {
  let defenseBonus = 0;
  let allElementResistanceBonus = 0;
  let moveSpeedBonusRatio = 0;
  let dashCooldownReductionRatio = 0;

  const slots: readonly (InventorySlot | null)[] = [
    equipment.helmet,
    equipment.chest,
    equipment.legs,
    equipment.ring1,
    equipment.ring2,
    equipment.necklace,
    equipment.trinket,
  ];

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (!slot?.enchantId) {
      continue;
    }
    const enchant = getEnchantById(slot.enchantId);
    if (!enchant || enchant.targetKind !== 'armor_or_accessory') {
      continue;
    }
    defenseBonus += enchant.defenseBonus ?? 0;
    allElementResistanceBonus += enchant.allElementResistanceBonus ?? 0;
    moveSpeedBonusRatio += enchant.moveSpeedBonusRatio ?? 0;
    dashCooldownReductionRatio += enchant.dashCooldownReductionRatio ?? 0;
  }

  return {
    defenseBonus,
    allElementResistanceBonus: Math.min(0.36, allElementResistanceBonus),
    moveSpeedBonusRatio: Math.min(0.4, moveSpeedBonusRatio),
    dashCooldownReductionRatio: Math.min(0.35, dashCooldownReductionRatio),
  };
}
