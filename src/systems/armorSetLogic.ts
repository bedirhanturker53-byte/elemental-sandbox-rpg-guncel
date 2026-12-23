import { getAllArmorSets, getArmorSetById, getItemById } from '../data/ItemRegistry';
import type {
  ActiveArmorSetBonus,
  ArmorSetDefinition,
  EquipmentState,
  ItemData,
  PlayableElementId,
} from '../data/types';

export type ItemDefLookup = (itemId: string) => ItemData | undefined;

export interface ArmorSetPieceStatus {
  readonly itemId: string;
  readonly name: string;
  readonly slot: 'helmet' | 'chest' | 'legs';
  readonly equipped: boolean;
}

export interface ArmorSetTooltipProgress {
  readonly setDef: ArmorSetDefinition;
  readonly equippedCount: number;
  readonly requiredPieces: number;
  readonly active: boolean;
  readonly pieces: readonly ArmorSetPieceStatus[];
}

export interface ResolvedArmorSetSummary {
  /** All armor sets where at least 1 piece is currently equipped. */
  readonly setBonuses: readonly ActiveArmorSetBonus[];
  /** Currently active (full 3/3) armor set bonus, if any. */
  readonly activeSet: ActiveArmorSetBonus | null;
  readonly totalBonusDefense: number;
  readonly totalBonusMaxHealth: number;
  readonly totalBonusMaxMana: number;
  readonly totalBonusMoveSpeedPct: number;
  readonly totalBonusCritChancePct: number;
  readonly totalCritDamageBonusRatio: number;
  readonly totalAllDamageBonusRatio: number;
  readonly totalPhysicalDamageBonusRatio: number;
  readonly totalMagicDamageBonusRatio: number;
  readonly totalHpRegenPerSec: number;
  readonly elementDamageBonus: Readonly<Partial<Record<PlayableElementId, number>>>;
  readonly manaCostReductionRatio: number;
  readonly knockbackResistRatio: number;
  readonly burnImmune: boolean;
  readonly etherLavaResistRatio: number;
  readonly bonusMaxMinionSlots: number;
}

function collectEquippedArmorIds(equipment: EquipmentState): Set<string> {
  const equipped = new Set<string>();
  const armorSlots = [equipment.helmet, equipment.chest, equipment.legs];
  for (const slot of armorSlots) {
    if (slot) {
      equipped.add(slot.itemId);
    }
  }
  return equipped;
}

/**
 * Pure, deterministic armor set resolver (v3.4.2 + v4.2.0).
 * Evaluates all equipped helmet/chest/legs items against ARMOR_SET_DEFINITIONS,
 * guarantees zero double-counting, and returns both per-set progress and aggregated active bonuses.
 */
export function resolveActiveArmorSetBonus(
  equipment: EquipmentState,
  lookupItem: ItemDefLookup = getItemById
): ResolvedArmorSetSummary {
  const equippedIds = collectEquippedArmorIds(equipment);
  const setBonuses: ActiveArmorSetBonus[] = [];
  let activeSet: ActiveArmorSetBonus | null = null;
  let totalBonusDefense = 0;
  let totalBonusMaxHealth = 0;
  let totalBonusMaxMana = 0;
  let totalBonusMoveSpeedPct = 0;
  let totalBonusCritChancePct = 0;
  let totalCritDamagePct = 0;
  let totalAllDamagePct = 0;
  let totalPhysicalDamagePct = 0;
  let totalMagicDamagePct = 0;
  let totalHpRegenPerSec = 0;
  const elementDamageAccum: Partial<Record<PlayableElementId, number>> = {};
  let manaCostReductionPct = 0;
  let knockbackResistPct = 0;
  let burnImmune = false;
  let etherLavaResistPct = 0;
  let bonusMaxMinionSlots = 0;

  for (const setDef of getAllArmorSets()) {
    let equippedCount = 0;
    for (const pieceId of setDef.itemIds) {
      if (equippedIds.has(pieceId)) {
        const def = lookupItem(pieceId);
        if (!def || def.category === 'armor') {
          equippedCount += 1;
        }
      }
    }

    if (equippedCount <= 0) {
      continue;
    }

    const active = equippedCount >= setDef.requiredPieces;
    const entry: ActiveArmorSetBonus = {
      setId: setDef.id,
      name: setDef.name,
      equippedCount,
      requiredPieces: setDef.requiredPieces,
      active,
      bonusDefense: setDef.bonusDefense,
      bonusMaxHealth: setDef.bonusMaxHealth,
      bonusMaxMana: setDef.bonusMaxMana,
      bonusMoveSpeedPct: setDef.bonusMoveSpeedPct ?? 0,
      bonusCritChancePct: setDef.bonusCritChancePct ?? 0,
      bonusCritDamagePct: setDef.bonusCritDamagePct ?? 0,
      bonusAllDamagePct: setDef.bonusAllDamagePct ?? 0,
      bonusPhysicalDamagePct: setDef.bonusPhysicalDamagePct ?? 0,
      bonusMagicDamagePct: setDef.bonusMagicDamagePct ?? 0,
      bonusHpRegenPerSec: setDef.bonusHpRegenPerSec ?? 0,
      bonusElementDamage: setDef.bonusElementDamage,
      bonusManaCostReductionPct: setDef.bonusManaCostReductionPct ?? 0,
      bonusKnockbackResistPct: setDef.bonusKnockbackResistPct ?? 0,
      burnImmune: setDef.burnImmune === true,
      bonusEtherLavaResistPct: setDef.bonusEtherLavaResistPct ?? 0,
      bonusMaxMinionSlots: setDef.bonusMaxMinionSlots ?? 0,
      accentHex: setDef.accentHex ?? '#f2b749',
      description: setDef.description,
    };
    setBonuses.push(entry);

    if (active) {
      activeSet = entry;
      totalBonusDefense += entry.bonusDefense;
      totalBonusMaxHealth += entry.bonusMaxHealth;
      totalBonusMaxMana += entry.bonusMaxMana;
      totalBonusMoveSpeedPct += entry.bonusMoveSpeedPct;
      totalBonusCritChancePct += entry.bonusCritChancePct;
      totalCritDamagePct += entry.bonusCritDamagePct ?? 0;
      totalAllDamagePct += entry.bonusAllDamagePct;
      totalPhysicalDamagePct += entry.bonusPhysicalDamagePct ?? 0;
      totalMagicDamagePct += entry.bonusMagicDamagePct;
      totalHpRegenPerSec += entry.bonusHpRegenPerSec ?? 0;
      if (entry.bonusElementDamage && entry.bonusElementDamage.pct > 0) {
        const el = entry.bonusElementDamage.element;
        elementDamageAccum[el] = (elementDamageAccum[el] ?? 0) + entry.bonusElementDamage.pct / 100;
      }
      manaCostReductionPct += entry.bonusManaCostReductionPct;
      knockbackResistPct += entry.bonusKnockbackResistPct;
      if (entry.burnImmune) {
        burnImmune = true;
      }
      etherLavaResistPct += entry.bonusEtherLavaResistPct ?? 0;
      bonusMaxMinionSlots += entry.bonusMaxMinionSlots;
    }
  }

  return {
    setBonuses,
    activeSet,
    totalBonusDefense,
    totalBonusMaxHealth,
    totalBonusMaxMana,
    totalBonusMoveSpeedPct,
    totalBonusCritChancePct,
    totalCritDamageBonusRatio: totalCritDamagePct / 100,
    totalAllDamageBonusRatio: totalAllDamagePct / 100,
    totalPhysicalDamageBonusRatio: totalPhysicalDamagePct / 100,
    totalMagicDamageBonusRatio: totalMagicDamagePct / 100,
    totalHpRegenPerSec,
    elementDamageBonus: Object.freeze(elementDamageAccum),
    manaCostReductionRatio: Math.min(0.5, manaCostReductionPct / 100),
    knockbackResistRatio: Math.min(0.85, knockbackResistPct / 100),
    burnImmune,
    etherLavaResistRatio: Math.min(0.8, etherLavaResistPct / 100),
    bonusMaxMinionSlots,
  };
}

/**
 * Resolves set progress and per-piece checklist for ItemTooltip rendering.
 * Works both with live player equipment (showing equipped vs missing pieces)
 * and without equipment (e.g. Codex / shop catalog view where equippedCount = 0).
 */
export function getArmorSetTooltipProgress(
  itemDef: ItemData,
  equipment?: EquipmentState | null,
  lookupItem: ItemDefLookup = getItemById
): ArmorSetTooltipProgress | null {
  const setDef =
    (itemDef.armorSetId ? getArmorSetById(itemDef.armorSetId) : undefined) ??
    getAllArmorSets().find((s) => s.itemIds.includes(itemDef.id));

  if (!setDef) {
    return null;
  }

  const equippedIds = equipment ? collectEquippedArmorIds(equipment) : new Set<string>();
  const pieces: ArmorSetPieceStatus[] = [];
  let equippedCount = 0;

  for (const pieceId of setDef.itemIds) {
    const pieceDef = lookupItem(pieceId);
    const slot: 'helmet' | 'chest' | 'legs' =
      pieceDef?.armorSlot === 'helmet' ||
      pieceDef?.armorSlot === 'chest' ||
      pieceDef?.armorSlot === 'legs'
        ? pieceDef.armorSlot
        : 'chest';
    const equipped = equippedIds.has(pieceId);
    if (equipped) {
      equippedCount += 1;
    }
    pieces.push({
      itemId: pieceId,
      name: pieceDef?.name ?? pieceId,
      slot,
      equipped,
    });
  }

  return {
    setDef,
    equippedCount,
    requiredPieces: setDef.requiredPieces,
    active: equippedCount >= setDef.requiredPieces,
    pieces,
  };
}

/**
 * Type-safe lookup for elemental damage bonus ratio from active armor sets.
 * Handles arbitrary DamageType/ElementId inputs cleanly without unsafe casts.
 */
export function getSetElementDamageBonus(
  elementDamageBonus: Readonly<Partial<Record<PlayableElementId, number>>> | undefined,
  element: string
): number {
  if (!elementDamageBonus) {
    return 0;
  }
  switch (element) {
    case 'fire':
      return elementDamageBonus.fire ?? 0;
    case 'water':
      return elementDamageBonus.water ?? 0;
    case 'earth':
      return elementDamageBonus.earth ?? 0;
    case 'air':
      return elementDamageBonus.air ?? 0;
    case 'frost':
      return elementDamageBonus.frost ?? 0;
    case 'lightning':
      return elementDamageBonus.lightning ?? 0;
    default:
      return 0;
  }
}
