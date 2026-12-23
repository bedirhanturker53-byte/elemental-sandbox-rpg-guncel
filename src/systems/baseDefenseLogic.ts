/**
 * v3.6.0 Pure Base Defense Turret & Display Stand Logic.
 *
 * Strictly Phaser-free and DOM-free so turret targeting, wired cooldown boosts,
 * armor mannequin / weapon rack slot validation, and save normalization are
 * 100% deterministic and unit-testable.
 */

import type {
  DamageType,
  DisplayStandData,
  DisplayStandType,
  InventorySlot,
  ItemData,
  StatusEffectId,
  TurretStateEntry,
  TurretTypeId,
} from '../data/types';
import type { ProjectileKind } from '../game/entities/projectileLogic';

/** Hard cap on active turrets evaluated per frame to keep CPU usage O(1) bounded. */
export const TURRET_MAX_ACTIVE_EVAL = 16;

/** Wired turrets fire 20% faster (cooldown * 0.80). */
export const TURRET_WIRED_COOLDOWN_MULTIPLIER = 0.8;

/** Numeric block IDs mirrored here to avoid circular imports with BlockRegistry. */
export const TURRET_BLOCK_IDS = Object.freeze({
  ARROW: 129,
  FLAME: 130,
  STORM: 131,
} as const);

export const DISPLAY_STAND_BLOCK_IDS = Object.freeze({
  ARMOR_MANNEQUIN: 132,
  WEAPON_RACK: 133,
} as const);

export interface TurretCombatProfile {
  readonly id: TurretTypeId;
  readonly blockId: number;
  readonly name: string;
  readonly rangePx: number;
  readonly baseCooldownSec: number;
  readonly damage: number;
  readonly projectileKind: ProjectileKind;
  readonly projectileSpeed: number;
  readonly element: DamageType;
  readonly colorHex: number;
  readonly statusEffectId?: StatusEffectId;
  readonly statusChance?: number;
  readonly chainLightningCount?: number;
  readonly knockback: number;
}

export const TURRET_PROFILES: Readonly<Record<TurretTypeId, TurretCombatProfile>> = Object.freeze({
  turret_arrow: Object.freeze({
    id: 'turret_arrow',
    blockId: TURRET_BLOCK_IDS.ARROW,
    name: 'Otomatik Ok Tareti',
    rangePx: 220,
    baseCooldownSec: 1.15,
    damage: 18,
    projectileKind: 'bow_arrow',
    projectileSpeed: 410,
    element: 'physical',
    colorHex: 0xe2e8f0,
    knockback: 75,
  }),
  turret_flame: Object.freeze({
    id: 'turret_flame',
    blockId: TURRET_BLOCK_IDS.FLAME,
    name: 'Alev Püskürtme Tareti',
    rangePx: 190,
    baseCooldownSec: 0.95,
    damage: 24,
    projectileKind: 'fireball',
    projectileSpeed: 340,
    element: 'fire',
    colorHex: 0xf97316,
    statusEffectId: 'burning',
    statusChance: 0.85,
    knockback: 85,
  }),
  turret_storm: Object.freeze({
    id: 'turret_storm',
    blockId: TURRET_BLOCK_IDS.STORM,
    name: 'Yıldırım Bobin Tareti',
    rangePx: 250,
    baseCooldownSec: 1.3,
    damage: 30,
    projectileKind: 'spark_bolt',
    projectileSpeed: 470,
    element: 'lightning',
    colorHex: 0x38bdf8,
    statusEffectId: 'shocked',
    statusChance: 0.9,
    chainLightningCount: 1,
    knockback: 95,
  }),
});

export function isTurretBlockId(blockId: number): boolean {
  return (
    blockId === TURRET_BLOCK_IDS.ARROW ||
    blockId === TURRET_BLOCK_IDS.FLAME ||
    blockId === TURRET_BLOCK_IDS.STORM
  );
}

export function getTurretProfileByBlockId(blockId: number): TurretCombatProfile | null {
  switch (blockId) {
    case TURRET_BLOCK_IDS.ARROW:
      return TURRET_PROFILES.turret_arrow;
    case TURRET_BLOCK_IDS.FLAME:
      return TURRET_PROFILES.turret_flame;
    case TURRET_BLOCK_IDS.STORM:
      return TURRET_PROFILES.turret_storm;
    default:
      return null;
  }
}

export function isDisplayStandBlockId(blockId: number): boolean {
  return (
    blockId === DISPLAY_STAND_BLOCK_IDS.ARMOR_MANNEQUIN ||
    blockId === DISPLAY_STAND_BLOCK_IDS.WEAPON_RACK
  );
}

export function getDisplayStandTypeByBlockId(blockId: number): DisplayStandType | null {
  if (blockId === DISPLAY_STAND_BLOCK_IDS.ARMOR_MANNEQUIN) {
    return 'mannequin';
  }
  if (blockId === DISPLAY_STAND_BLOCK_IDS.WEAPON_RACK) {
    return 'weapon_rack';
  }
  return null;
}

export function makeBaseTileKey(tx: number, ty: number): string {
  return `${Math.trunc(tx)},${Math.trunc(ty)}`;
}

export function parseBaseTileKey(key: string): { x: number; y: number } | null {
  const parts = key.split(',');
  if (parts.length !== 2) {
    return null;
  }
  const x = Number.parseInt(parts[0], 10);
  const y = Number.parseInt(parts[1], 10);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return { x, y };
}

/**
 * Computes effective turret cooldown in seconds.
 * Wired turrets receive a flat 20% faster fire rate (cooldown * 0.80).
 */
export function computeTurretCooldown(baseCooldownSec: number, isWired: boolean): number {
  const safeBase = Number.isFinite(baseCooldownSec) ? Math.max(0.2, baseCooldownSec) : 1.0;
  const effective = isWired ? safeBase * TURRET_WIRED_COOLDOWN_MULTIPLIER : safeBase;
  return Math.round(effective * 1000) / 1000;
}

export interface TurretTargetCandidate {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly isHostile: boolean;
  readonly alive: boolean;
}

/**
 * Selects the nearest alive hostile candidate strictly within rangePx.
 */
export function selectTurretTarget<T extends TurretTargetCandidate>(
  originX: number,
  originY: number,
  rangePx: number,
  candidates: readonly T[]
): T | null {
  const maxDistSq = rangePx * rangePx;
  let best: T | null = null;
  let bestDistSq = maxDistSq + 1;

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (!c.alive || !c.isHostile) {
      continue;
    }
    const dx = c.x - originX;
    const dy = c.y - originY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= maxDistSq && distSq < bestDistSq) {
      bestDistSq = distSq;
      best = c;
    }
  }
  return best;
}

/**
 * Returns mannequin slot index (0 = helmet, 1 = chest, 2 = legs) for an armor item,
 * or -1 if the item is not equippable on an Armor Mannequin.
 */
export function getMannequinSlotIndexForArmor(itemDef: ItemData | null | undefined): 0 | 1 | 2 | -1 {
  if (!itemDef || itemDef.category !== 'armor') {
    return -1;
  }
  if (itemDef.armorSlot === 'helmet') return 0;
  if (itemDef.armorSlot === 'chest') return 1;
  if (itemDef.armorSlot === 'legs') return 2;
  return -1;
}

export function canEquipToMannequin(itemDef: ItemData | null | undefined): boolean {
  return getMannequinSlotIndexForArmor(itemDef) !== -1;
}

/**
 * Returns true if an item can be hung visibly on a Weapon Rack (weapons, tools, bows,
 * boomerangs, yoyos, staffs, summon weapons, grimoires).
 */
export function canPlaceOnWeaponRack(itemDef: ItemData | null | undefined): boolean {
  if (!itemDef) {
    return false;
  }
  if (itemDef.category === 'weapon') {
    return true;
  }
  return Boolean(itemDef.weaponType || itemDef.toolRole || itemDef.grimoireProfile);
}

/**
 * Clones an InventorySlot preserving 100% of dynamic item metadata (quality, rolledRarity,
 * upgradeLevel, enchantId, socketedGems, purity) with count forced to 1 for display stands.
 */
export function cloneSingleDisplayItem(slot: InventorySlot): InventorySlot {
  if (slot.socketedGems) {
    return {
      ...slot,
      count: 1,
      socketedGems: [...slot.socketedGems],
    };
  }
  return {
    ...slot,
    count: 1,
  };
}

export function createEmptyDisplayStand(type: DisplayStandType): DisplayStandData {
  return {
    type,
    items: type === 'mannequin' ? [null, null, null] : [null],
  };
}

/**
 * Pure interaction step for Armor Mannequin (3 slots: helmet/chest/legs) or Weapon Rack (1 slot).
 * - If holding a compatible item: equips/hangs 1 unit and returns any displaced item cleanly.
 * - If holding an incompatible item or empty hand: retrieves the next occupied piece back to player.
 */
export interface DisplayStandInteractResult {
  readonly changed: boolean;
  readonly action: 'equipped' | 'swapped' | 'retrieved' | 'empty' | 'incompatible';
  readonly nextStand: DisplayStandData;
  readonly consumedFromHeld: boolean;
  readonly returnedItem: InventorySlot | null;
}

export function interactWithDisplayStand(
  currentStand: DisplayStandData,
  heldSlot: InventorySlot | null,
  heldItemDef: ItemData | null | undefined
): DisplayStandInteractResult {
  const items = currentStand.items.map((entry) => (entry ? cloneSingleDisplayItem(entry) : null));

  if (currentStand.type === 'mannequin') {
    while (items.length < 3) {
      items.push(null);
    }

    const armorIdx = heldSlot ? getMannequinSlotIndexForArmor(heldItemDef) : -1;
    if (heldSlot && armorIdx !== -1) {
      const displaced = items[armorIdx];
      items[armorIdx] = cloneSingleDisplayItem(heldSlot);
      return {
        changed: true,
        action: displaced ? 'swapped' : 'equipped',
        nextStand: { type: 'mannequin', items },
        consumedFromHeld: true,
        returnedItem: displaced ? cloneSingleDisplayItem(displaced) : null,
      };
    }

    // Retrieve top-down (helmet -> chest -> legs) when empty-handed or holding non-armor
    for (let i = 0; i < 3; i += 1) {
      if (items[i] !== null) {
        const retrieved = items[i]!;
        items[i] = null;
        return {
          changed: true,
          action: 'retrieved',
          nextStand: { type: 'mannequin', items },
          consumedFromHeld: false,
          returnedItem: cloneSingleDisplayItem(retrieved),
        };
      }
    }

    return {
      changed: false,
      action: heldSlot ? 'incompatible' : 'empty',
      nextStand: currentStand,
      consumedFromHeld: false,
      returnedItem: null,
    };
  }

  // Weapon Rack (1 slot)
  const existing = items[0] ?? null;
  if (heldSlot && canPlaceOnWeaponRack(heldItemDef)) {
    return {
      changed: true,
      action: existing ? 'swapped' : 'equipped',
      nextStand: { type: 'weapon_rack', items: [cloneSingleDisplayItem(heldSlot)] },
      consumedFromHeld: true,
      returnedItem: existing ? cloneSingleDisplayItem(existing) : null,
    };
  }

  if (existing) {
    return {
      changed: true,
      action: 'retrieved',
      nextStand: { type: 'weapon_rack', items: [null] },
      consumedFromHeld: false,
      returnedItem: cloneSingleDisplayItem(existing),
    };
  }

  return {
    changed: false,
    action: heldSlot ? 'incompatible' : 'empty',
    nextStand: currentStand,
    consumedFromHeld: false,
    returnedItem: null,
  };
}

export function normalizeTurretStates(
  raw: unknown
): Record<string, TurretStateEntry> {
  const result: Record<string, TurretStateEntry> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseBaseTileKey(key) || !value || typeof value !== 'object') {
      continue;
    }
    const enabled = (value as { enabled?: unknown }).enabled;
    result[key] = { enabled: typeof enabled === 'boolean' ? enabled : true };
  }
  return result;
}

export function normalizeDisplayStands(
  raw: unknown
): Record<string, DisplayStandData> {
  const result: Record<string, DisplayStandData> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseBaseTileKey(key) || !value || typeof value !== 'object') {
      continue;
    }
    const rec = value as { type?: unknown; items?: unknown };
    if (rec.type !== 'mannequin' && rec.type !== 'weapon_rack') {
      continue;
    }
    const expectedLen = rec.type === 'mannequin' ? 3 : 1;
    const rawItems = Array.isArray(rec.items) ? rec.items : [];
    const normalizedItems: Array<InventorySlot | null> = [];
    for (let i = 0; i < expectedLen; i += 1) {
      const slot = rawItems[i];
      if (
        slot &&
        typeof slot === 'object' &&
        typeof (slot as { itemId?: unknown }).itemId === 'string' &&
        (slot as { itemId: string }).itemId.length > 0
      ) {
        normalizedItems.push(cloneSingleDisplayItem(slot as InventorySlot));
      } else {
        normalizedItems.push(null);
      }
    }
    result[key] = {
      type: rec.type,
      items: normalizedItems,
    };
  }
  return result;
}
