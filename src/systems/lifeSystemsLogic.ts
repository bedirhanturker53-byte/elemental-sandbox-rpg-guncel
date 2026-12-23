import { getCropById } from '../data/CropRegistry';
import type {
  ActiveMealBuff,
  CropId,
  CropPlotState,
  FishingStateSnapshot,
  ItemData,
  LifeSystemsSaveData,
  ProfessionId,
  ProfessionMasteryState,
  RespawnTilePoint,
  WorldEventId,
} from '../data/types';
import { computeCropStage, makeCropPlotKey } from './farmingLogic';
import { normalizeAnimalsSaveData } from './husbandryLogic';

export const ALL_PROFESSION_IDS: readonly ProfessionId[] = Object.freeze([
  'farming',
  'cooking',
  'fishing',
  'husbandry',
  'blacksmithing',
]);

export const MAX_PROFESSION_LEVEL = 50;
export const FARMING_HARVEST_XP = 15;
export const COOKING_MEAL_XP = 20;

export interface ProfessionMeta {
  readonly id: ProfessionId;
  readonly name: string;
  readonly shortBadge: string;
  readonly accentHex: string;
  readonly activeInPhase71: boolean;
  readonly getBonusSummary: (level: number) => string;
}

export const PROFESSION_META: Readonly<Record<ProfessionId, ProfessionMeta>> = Object.freeze({
  farming: Object.freeze({
    id: 'farming',
    name: 'Çiftçilik',
    shortBadge: 'ÇİF',
    accentHex: '#4ade80',
    activeInPhase71: true,
    getBonusSummary: (level: number) => {
      const pct = Math.min(60, Math.max(0, (Math.max(1, Math.floor(level)) - 1) * 8));
      return pct > 0
        ? `+%${pct} ekstra hasat şansı`
        : 'Hasat yaparak ekstra verim açılır';
    },
  }),
  cooking: Object.freeze({
    id: 'cooking',
    name: 'Aşçılık',
    shortBadge: 'AŞÇ',
    accentHex: '#fb923c',
    activeInPhase71: true,
    getBonusSummary: (level: number) => {
      const pct = Math.min(100, Math.max(0, (Math.max(1, Math.floor(level)) - 1) * 10));
      return pct > 0
        ? `+%${pct} yemek güçlendirme süresi`
        : 'Kamp Ateşinde yemek pişirerek süre bonusu açılır';
    },
  }),
  fishing: Object.freeze({
    id: 'fishing',
    name: 'Balıkçılık',
    shortBadge: 'BAL',
    accentHex: '#38bdf8',
    activeInPhase71: true,
    getBonusSummary: (level: number) => {
      const safeLv = Math.max(1, Math.floor(level));
      const rarePct = Math.max(0, (safeLv - 1) * 6);
      const speedPct = Math.min(35, Math.max(0, (safeLv - 1) * 4));
      return rarePct > 0
        ? `+%${rarePct} nadir av, -%${speedPct} bekleme süresi`
        : 'Balık tutarak nadir av ve hızlı vuruş bonusu açılır';
    },
  }),
  husbandry: Object.freeze({
    id: 'husbandry',
    name: 'Hayvancılık',
    shortBadge: 'HAY',
    accentHex: '#facc15',
    activeInPhase71: true,
    getBonusSummary: (level: number) => {
      const safeLv = Math.max(1, Math.floor(level));
      const speedPct = Math.max(0, (safeLv - 1) * 6);
      const bonusPct = Math.min(50, Math.max(0, (safeLv - 1) * 6));
      return speedPct > 0
        ? `+%${speedPct} üretim hızı, +%${bonusPct} çift ürün şansı`
        : 'Yumurta ve süt toplayarak çift ürün bonusu açılır';
    },
  }),
  blacksmithing: Object.freeze({
    id: 'blacksmithing',
    name: 'Demircilik',
    shortBadge: 'DEM',
    accentHex: '#f59e0b',
    activeInPhase71: true,
    getBonusSummary: (level: number) => {
      const safeLv = Math.max(1, Math.floor(level));
      const discountPct = Math.min(36, Math.max(0, (safeLv - 1) * 4));
      const qualityBonusPct = Math.min(24, Math.max(0, (safeLv - 1) * 3));
      return discountPct > 0
        ? `+%${qualityBonusPct} üst kalite şansı, -%${discountPct} Yeniden Dövme bakır indirimi`
        : 'Külçe eritme, ekipman üretimi ve Yeniden Dövme ile ustalık artar';
    },
  }),
});

export function xpForNextMasteryLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.floor(50 * Math.pow(safeLevel, 1.3));
}

export interface ProfessionTooltipInfo {
  readonly id: ProfessionId;
  readonly name: string;
  readonly level: number;
  readonly accentHex: string;
  readonly currentEffect: string;
  readonly xpSource: string;
  readonly nextLevelBonus: string;
}

export function getProfessionTooltipInfo(
  id: ProfessionId,
  level: number
): ProfessionTooltipInfo {
  const meta = PROFESSION_META[id];
  const safeLv = Math.max(1, Math.min(MAX_PROFESSION_LEVEL, Math.floor(level)));
  const nextLv = Math.min(MAX_PROFESSION_LEVEL, safeLv + 1);
  const atMax = safeLv >= MAX_PROFESSION_LEVEL;

  if (id === 'farming') {
    const curPct = Math.min(60, (safeLv - 1) * 8);
    const nextPct = Math.min(60, (nextLv - 1) * 8);
    return {
      id,
      name: meta.name,
      level: safeLv,
      accentHex: meta.accentHex,
      currentEffect:
        curPct > 0
          ? `+%${curPct} ekstra ekin hasadı şansı`
          : 'Başlangıç seviyesi (+%0 ekstra hasat)',
      xpSource: 'Olgunlaşmış ekinleri hasat ederek (+15 XP) kazanılır.',
      nextLevelBonus: atMax
        ? 'Maksimum ustalık seviyesine ulaşıldı.'
        : nextPct === curPct
          ? 'Maksimum +%60 ekstra hasat bonusuna ulaşıldı.'
          : `Sv.${nextLv}: +%${nextPct} ekstra hasat şansı (+%${nextPct - curPct})`,
    };
  }

  if (id === 'cooking') {
    const curPct = Math.min(100, (safeLv - 1) * 10);
    const nextPct = Math.min(100, (nextLv - 1) * 10);
    return {
      id,
      name: meta.name,
      level: safeLv,
      accentHex: meta.accentHex,
      currentEffect:
        curPct > 0
          ? `+%${curPct} yemek buff süresi`
          : 'Başlangıç seviyesi (+%0 yemek buff süresi)',
      xpSource: 'Kamp Ateşinde yemek pişirerek (+20 XP) kazanılır.',
      nextLevelBonus: atMax
        ? 'Maksimum ustalık seviyesine ulaşıldı.'
        : nextPct === curPct
          ? 'Maksimum +%100 yemek buff süresine ulaşıldı.'
          : `Sv.${nextLv}: +%${nextPct} yemek buff süresi (+%${nextPct - curPct})`,
    };
  }

  if (id === 'fishing') {
    const curRare = (safeLv - 1) * 6;
    const curSpeed = Math.min(35, (safeLv - 1) * 4);
    const nextRare = (nextLv - 1) * 6;
    const nextSpeed = Math.min(35, (nextLv - 1) * 4);
    return {
      id,
      name: meta.name,
      level: safeLv,
      accentHex: meta.accentHex,
      currentEffect:
        curRare > 0
          ? `+%${curRare} nadir av şansı · -%${curSpeed} bekleme süresi`
          : 'Başlangıç seviyesi (+%0 nadir av · -%0 bekleme)',
      xpSource: 'Su kenarında olta ile balık ve hazine yakalayarak kazanılır.',
      nextLevelBonus: atMax
        ? 'Maksimum ustalık seviyesine ulaşıldı.'
        : `Sv.${nextLv}: +%${nextRare} nadir av · -%${nextSpeed} bekleme süresi`,
    };
  }

  if (id === 'husbandry') {
    const curSpeed = (safeLv - 1) * 6;
    const curDouble = Math.min(50, (safeLv - 1) * 6);
    const nextSpeed = (nextLv - 1) * 6;
    const nextDouble = Math.min(50, (nextLv - 1) * 6);
    return {
      id,
      name: meta.name,
      level: safeLv,
      accentHex: meta.accentHex,
      currentEffect:
        curSpeed > 0
          ? `+%${curSpeed} üretim hızı · +%${curDouble} çift ürün şansı`
          : 'Başlangıç seviyesi (+%0 üretim hızı · +%0 çift ürün)',
      xpSource: 'Çiftlik hayvanlarını besleyip yumurta, süt veya yün toplayarak kazanılır.',
      nextLevelBonus: atMax
        ? 'Maksimum ustalık seviyesine ulaşıldı.'
        : `Sv.${nextLv}: +%${nextSpeed} üretim hızı · +%${nextDouble} çift ürün şansı`,
    };
  }

  const curQuality = Math.min(24, (safeLv - 1) * 3);
  const curDiscount = Math.min(36, (safeLv - 1) * 4);
  const nextQuality = Math.min(24, (nextLv - 1) * 3);
  const nextDiscount = Math.min(36, (nextLv - 1) * 4);
  return {
    id: 'blacksmithing',
    name: meta.name,
    level: safeLv,
    accentHex: meta.accentHex,
    currentEffect:
      curQuality > 0 || curDiscount > 0
        ? `+%${curQuality} üst kalite şansı · -%${curDiscount} Yeniden Dövme bakır indirimi`
        : 'Başlangıç seviyesi (+%0 kalite bonusu · -%0 Yeniden Dövme indirimi)',
    xpSource: 'Külçe eritme, ekipman üretimi ve Demirci Yeniden Dövme ile kazanılır.',
    nextLevelBonus: atMax
      ? 'Maksimum ustalık seviyesine ulaşıldı.'
      : nextQuality === curQuality && nextDiscount === curDiscount
        ? 'Maksimum kalite ve indirim bonuslarına ulaşıldı.'
        : `Sv.${nextLv}: +%${nextQuality} üst kalite şansı · -%${nextDiscount} Yeniden Dövme indirimi`,
  };
}

export function createDefaultMasteryState(id: ProfessionId): ProfessionMasteryState {
  return {
    id,
    level: 1,
    xp: 0,
    xpToNextLevel: xpForNextMasteryLevel(1),
  };
}

export function createDefaultMasteries(): Record<ProfessionId, ProfessionMasteryState> {
  return {
    farming: createDefaultMasteryState('farming'),
    cooking: createDefaultMasteryState('cooking'),
    fishing: createDefaultMasteryState('fishing'),
    husbandry: createDefaultMasteryState('husbandry'),
    blacksmithing: createDefaultMasteryState('blacksmithing'),
  };
}

export interface MasteryXpResult {
  readonly nextState: ProfessionMasteryState;
  readonly levelsGained: number;
}

export function addMasteryXp(
  state: ProfessionMasteryState,
  amount: number
): MasteryXpResult {
  const safeAmount = Math.max(0, Math.floor(amount));
  if (safeAmount <= 0) {
    return { nextState: state, levelsGained: 0 };
  }

  let level = Math.max(1, Math.min(MAX_PROFESSION_LEVEL, Math.floor(state.level)));
  let xp = Math.max(0, Math.floor(state.xp)) + safeAmount;
  let levelsGained = 0;

  while (level < MAX_PROFESSION_LEVEL) {
    const required = xpForNextMasteryLevel(level);
    if (xp < required) {
      break;
    }
    xp -= required;
    level += 1;
    levelsGained += 1;
  }

  return {
    nextState: {
      id: state.id,
      level,
      xp,
      xpToNextLevel: xpForNextMasteryLevel(level),
    },
    levelsGained,
  };
}

export function getCookingDurationMultiplier(cookingLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(cookingLevel));
  return Number((1 + Math.min(1.0, (safeLevel - 1) * 0.1)).toFixed(4));
}

export interface MealConsumeResult {
  readonly healHp: number;
  readonly buff: ActiveMealBuff;
}

/**
 * Consumes a cooked meal and returns instant HP heal + single active meal buff.
 * Replaces any previously active meal buff. Never causes hunger/thirst penalties.
 */
export function applyMealBuff(
  itemDef: ItemData,
  cookingMasteryLevel: number
): MealConsumeResult | null {
  if (!itemDef.isMeal || !itemDef.mealDurationMs || itemDef.mealDurationMs <= 0) {
    return null;
  }

  const durationMultiplier = getCookingDurationMultiplier(cookingMasteryLevel);
  const durationMs = Math.round(itemDef.mealDurationMs * durationMultiplier);
  const stats = itemDef.mealBuff ?? {};

  const buff: ActiveMealBuff = {
    itemId: itemDef.id,
    name: itemDef.name,
    remainingMs: durationMs,
    durationMs,
    ...(stats.hpRegenPerSec !== undefined ? { hpRegenPerSec: stats.hpRegenPerSec } : {}),
    ...(stats.manaRegenPerSec !== undefined ? { manaRegenPerSec: stats.manaRegenPerSec } : {}),
    ...(stats.defenseBonus !== undefined ? { defenseBonus: stats.defenseBonus } : {}),
    ...(stats.moveSpeedBonus !== undefined ? { moveSpeedBonus: stats.moveSpeedBonus } : {}),
    ...(stats.miningSpeedBonus !== undefined ? { miningSpeedBonus: stats.miningSpeedBonus } : {}),
    ...(stats.fireDamageBonus !== undefined ? { fireDamageBonus: stats.fireDamageBonus } : {}),
    ...(stats.frostResistBonus !== undefined ? { frostResistBonus: stats.frostResistBonus } : {}),
    ...(stats.magicDamageBonus !== undefined ? { magicDamageBonus: stats.magicDamageBonus } : {}),
    ...(stats.meleeRangedDamageBonus !== undefined
      ? { meleeRangedDamageBonus: stats.meleeRangedDamageBonus }
      : {}),
    ...(stats.allDamageBonus !== undefined ? { allDamageBonus: stats.allDamageBonus } : {}),
  };

  return {
    healHp: Math.max(0, Math.round(itemDef.mealHealHp ?? 0)),
    buff,
  };
}

export function tickActiveMealBuff(
  buff: ActiveMealBuff | null,
  dtMs: number
): ActiveMealBuff | null {
  if (!buff) {
    return null;
  }
  const safeDt = Math.max(0, dtMs);
  if (safeDt <= 0) {
    return buff;
  }
  const remainingMs = buff.remainingMs - safeDt;
  if (remainingMs <= 0) {
    return null;
  }
  return {
    ...buff,
    remainingMs,
  };
}

export const MAX_ACTIVE_FOOD_BUFFS = 4;

/**
 * Adds or refreshes a boss-prep / meal buff in the active food buff list (max 4 concurrent meals).
 * Same meal ID refreshes its duration rather than duplicating.
 */
export function upsertActiveFoodBuff(
  existing: readonly ActiveMealBuff[],
  nextBuff: ActiveMealBuff
): ActiveMealBuff[] {
  const filtered = existing.filter((b) => b.itemId !== nextBuff.itemId);
  filtered.push(nextBuff);
  if (filtered.length > MAX_ACTIVE_FOOD_BUFFS) {
    return filtered.slice(filtered.length - MAX_ACTIVE_FOOD_BUFFS);
  }
  return filtered;
}

export function tickActiveFoodBuffs(
  buffs: readonly ActiveMealBuff[],
  dtMs: number
): ActiveMealBuff[] {
  if (buffs.length === 0) {
    return [];
  }
  const next: ActiveMealBuff[] = [];
  for (let i = 0; i < buffs.length; i += 1) {
    const ticked = tickActiveMealBuff(buffs[i], dtMs);
    if (ticked) {
      next.push(ticked);
    }
  }
  return next;
}

/**
 * Aggregates multiple active food buffs into one combined ActiveMealBuff for derived stats & combat.
 */
export function aggregateActiveFoodBuffs(
  buffs: readonly ActiveMealBuff[]
): ActiveMealBuff | null {
  if (buffs.length === 0) {
    return null;
  }
  if (buffs.length === 1) {
    return buffs[0];
  }
  const latest = buffs[buffs.length - 1];
  let hpRegenPerSec = 0;
  let manaRegenPerSec = 0;
  let defenseBonus = 0;
  let moveSpeedBonus = 0;
  let miningSpeedBonus = 0;
  let fireDamageBonus = 0;
  let frostResistBonus = 0;
  let magicDamageBonus = 0;
  let meleeRangedDamageBonus = 0;
  let allDamageBonus = 0;
  let critChanceBonus = 0;
  let frostImmune = false;
  let waterFluidity = false;
  let fishingLuckBonus = 0;
  let fireLavaResistRatio = 0;
  let lowGravity = false;
  let manaRegenMultiplierBonus = 0;
  let abyssSight = false;
  let caveLightBonusTiles = 0;
  let hasPotion = false;

  for (let i = 0; i < buffs.length; i += 1) {
    const b = buffs[i];
    hpRegenPerSec += b.hpRegenPerSec ?? 0;
    manaRegenPerSec += b.manaRegenPerSec ?? 0;
    defenseBonus += b.defenseBonus ?? 0;
    moveSpeedBonus = Math.max(moveSpeedBonus, b.moveSpeedBonus ?? 0);
    miningSpeedBonus = Math.max(miningSpeedBonus, b.miningSpeedBonus ?? 0);
    fireDamageBonus = Math.max(fireDamageBonus, b.fireDamageBonus ?? 0);
    frostResistBonus = Math.max(frostResistBonus, b.frostResistBonus ?? 0);
    magicDamageBonus = Math.max(magicDamageBonus, b.magicDamageBonus ?? 0);
    meleeRangedDamageBonus = Math.max(meleeRangedDamageBonus, b.meleeRangedDamageBonus ?? 0);
    allDamageBonus = Math.max(allDamageBonus, b.allDamageBonus ?? 0);
    critChanceBonus += b.critChanceBonus ?? 0;
    if (b.frostImmune) frostImmune = true;
    if (b.waterFluidity) waterFluidity = true;
    fishingLuckBonus = Math.max(fishingLuckBonus, b.fishingLuckBonus ?? 0);
    fireLavaResistRatio = Math.max(fireLavaResistRatio, b.fireLavaResistRatio ?? 0);
    if (b.lowGravity) lowGravity = true;
    manaRegenMultiplierBonus = Math.max(manaRegenMultiplierBonus, b.manaRegenMultiplierBonus ?? 0);
    if (b.abyssSight) abyssSight = true;
    caveLightBonusTiles = Math.max(caveLightBonusTiles, b.caveLightBonusTiles ?? 0);
    if (b.isPotion) hasPotion = true;
  }

  return {
    itemId: latest.itemId,
    name: latest.name,
    remainingMs: latest.remainingMs,
    durationMs: latest.durationMs,
    ...(hpRegenPerSec > 0 ? { hpRegenPerSec: Number(hpRegenPerSec.toFixed(2)) } : {}),
    ...(manaRegenPerSec > 0 ? { manaRegenPerSec: Number(manaRegenPerSec.toFixed(2)) } : {}),
    ...(defenseBonus > 0 ? { defenseBonus: Math.round(defenseBonus) } : {}),
    ...(moveSpeedBonus > 0 ? { moveSpeedBonus: Number(moveSpeedBonus.toFixed(4)) } : {}),
    ...(miningSpeedBonus > 0 ? { miningSpeedBonus: Number(miningSpeedBonus.toFixed(4)) } : {}),
    ...(fireDamageBonus > 0 ? { fireDamageBonus: Number(fireDamageBonus.toFixed(4)) } : {}),
    ...(frostResistBonus > 0 ? { frostResistBonus: Number(frostResistBonus.toFixed(4)) } : {}),
    ...(magicDamageBonus > 0 ? { magicDamageBonus: Number(magicDamageBonus.toFixed(4)) } : {}),
    ...(meleeRangedDamageBonus > 0
      ? { meleeRangedDamageBonus: Number(meleeRangedDamageBonus.toFixed(4)) }
      : {}),
    ...(allDamageBonus > 0 ? { allDamageBonus: Number(allDamageBonus.toFixed(4)) } : {}),
    ...(critChanceBonus > 0 ? { critChanceBonus: Number(critChanceBonus.toFixed(4)) } : {}),
    ...(frostImmune ? { frostImmune: true } : {}),
    ...(waterFluidity ? { waterFluidity: true } : {}),
    ...(fishingLuckBonus > 0 ? { fishingLuckBonus: Number(fishingLuckBonus.toFixed(4)) } : {}),
    ...(fireLavaResistRatio > 0
      ? { fireLavaResistRatio: Number(fireLavaResistRatio.toFixed(4)) }
      : {}),
    ...(lowGravity ? { lowGravity: true } : {}),
    ...(manaRegenMultiplierBonus > 0
      ? { manaRegenMultiplierBonus: Number(manaRegenMultiplierBonus.toFixed(4)) }
      : {}),
    ...(abyssSight ? { abyssSight: true } : {}),
    ...(caveLightBonusTiles > 0 ? { caveLightBonusTiles: Math.round(caveLightBonusTiles) } : {}),
    ...(hasPotion ? { isPotion: true } : {}),
  };
}

export function formatMealBuffSummaryLines(buff: ActiveMealBuff): readonly string[] {
  const lines: string[] = [];
  if (buff.allDamageBonus && buff.allDamageBonus > 0) {
    lines.push(`+%${Math.round(buff.allDamageBonus * 100)} Tüm Hasar`);
  }
  if (buff.critChanceBonus && buff.critChanceBonus > 0) {
    lines.push(`+%${Math.round(buff.critChanceBonus * 100)} Kritik Şans`);
  }
  if (buff.magicDamageBonus && buff.magicDamageBonus > 0) {
    lines.push(`+%${Math.round(buff.magicDamageBonus * 100)} Büyü Hasarı`);
  }
  if (buff.meleeRangedDamageBonus && buff.meleeRangedDamageBonus > 0) {
    lines.push(`+%${Math.round(buff.meleeRangedDamageBonus * 100)} Yakın & Menzilli Hasar`);
  }
  if (buff.fireDamageBonus && buff.fireDamageBonus > 0) {
    lines.push(`+%${Math.round(buff.fireDamageBonus * 100)} Ateş Hasarı`);
  }
  if (buff.defenseBonus && buff.defenseBonus > 0) {
    lines.push(`+${buff.defenseBonus} Savunma`);
  }
  if (buff.hpRegenPerSec && buff.hpRegenPerSec > 0) {
    lines.push(`+${buff.hpRegenPerSec} Can/sn`);
  }
  if (buff.manaRegenPerSec && buff.manaRegenPerSec > 0) {
    lines.push(`+${buff.manaRegenPerSec} Mana/sn`);
  }
  if (buff.manaRegenMultiplierBonus && buff.manaRegenMultiplierBonus > 0) {
    lines.push(`+%${Math.round(buff.manaRegenMultiplierBonus * 100)} Mana Yenileme`);
  }
  if (buff.moveSpeedBonus && buff.moveSpeedBonus > 0) {
    lines.push(`+%${Math.round(buff.moveSpeedBonus * 100)} Hareket Hızı`);
  }
  if (buff.miningSpeedBonus && buff.miningSpeedBonus > 0) {
    lines.push(`+%${Math.round(buff.miningSpeedBonus * 100)} Kazma Hızı`);
  }
  if (buff.frostResistBonus && buff.frostResistBonus > 0) {
    lines.push(`+%${Math.round(buff.frostResistBonus * 100)} Buz Direnci`);
  }
  if (buff.frostImmune) {
    lines.push('Buzul Soğuğu Bağışıklığı');
  }
  if (buff.waterFluidity) {
    lines.push('Suda Serbest Hareket');
  }
  if (buff.fishingLuckBonus && buff.fishingLuckBonus > 0) {
    lines.push(`+%${Math.round(buff.fishingLuckBonus * 100)} Balık Şansı`);
  }
  if (buff.fireLavaResistRatio && buff.fireLavaResistRatio > 0) {
    lines.push(`-%${Math.round(buff.fireLavaResistRatio * 100)} Ateş/Lav Hasarı`);
  }
  if (buff.lowGravity) {
    lines.push('Düşük Yerçekimi');
  }
  if (buff.abyssSight) {
    lines.push('Derinlik Baskısı Bağışıklığı');
  }
  if (buff.caveLightBonusTiles && buff.caveLightBonusTiles > 0) {
    lines.push(`+${buff.caveLightBonusTiles} Karo Mağara Işığı`);
  }
  return lines;
}

export function normalizeSingleActiveMealBuff(
  raw: Partial<ActiveMealBuff> | null | undefined
): ActiveMealBuff | null {
  if (
    !raw ||
    typeof raw !== 'object' ||
    typeof raw.itemId !== 'string' ||
    typeof raw.name !== 'string' ||
    typeof raw.remainingMs !== 'number' ||
    !Number.isFinite(raw.remainingMs) ||
    raw.remainingMs <= 0 ||
    typeof raw.durationMs !== 'number' ||
    !Number.isFinite(raw.durationMs) ||
    raw.durationMs <= 0
  ) {
    return null;
  }
  return {
    itemId: raw.itemId,
    name: raw.name,
    remainingMs: Math.min(raw.durationMs, Math.round(raw.remainingMs)),
    durationMs: Math.round(raw.durationMs),
    ...(typeof raw.hpRegenPerSec === 'number' && Number.isFinite(raw.hpRegenPerSec)
      ? { hpRegenPerSec: raw.hpRegenPerSec }
      : {}),
    ...(typeof raw.manaRegenPerSec === 'number' && Number.isFinite(raw.manaRegenPerSec)
      ? { manaRegenPerSec: raw.manaRegenPerSec }
      : {}),
    ...(typeof raw.defenseBonus === 'number' && Number.isFinite(raw.defenseBonus)
      ? { defenseBonus: raw.defenseBonus }
      : {}),
    ...(typeof raw.moveSpeedBonus === 'number' && Number.isFinite(raw.moveSpeedBonus)
      ? { moveSpeedBonus: raw.moveSpeedBonus }
      : {}),
    ...(typeof raw.miningSpeedBonus === 'number' && Number.isFinite(raw.miningSpeedBonus)
      ? { miningSpeedBonus: raw.miningSpeedBonus }
      : {}),
    ...(typeof raw.fireDamageBonus === 'number' && Number.isFinite(raw.fireDamageBonus)
      ? { fireDamageBonus: raw.fireDamageBonus }
      : {}),
    ...(typeof raw.frostResistBonus === 'number' && Number.isFinite(raw.frostResistBonus)
      ? { frostResistBonus: raw.frostResistBonus }
      : {}),
    ...(typeof raw.magicDamageBonus === 'number' && Number.isFinite(raw.magicDamageBonus)
      ? { magicDamageBonus: raw.magicDamageBonus }
      : {}),
    ...(typeof raw.meleeRangedDamageBonus === 'number' &&
    Number.isFinite(raw.meleeRangedDamageBonus)
      ? { meleeRangedDamageBonus: raw.meleeRangedDamageBonus }
      : {}),
    ...(typeof raw.allDamageBonus === 'number' && Number.isFinite(raw.allDamageBonus)
      ? { allDamageBonus: raw.allDamageBonus }
      : {}),
    ...(typeof raw.critChanceBonus === 'number' && Number.isFinite(raw.critChanceBonus)
      ? { critChanceBonus: raw.critChanceBonus }
      : {}),
    ...(raw.frostImmune === true ? { frostImmune: true } : {}),
    ...(raw.waterFluidity === true ? { waterFluidity: true } : {}),
    ...(typeof raw.fishingLuckBonus === 'number' && Number.isFinite(raw.fishingLuckBonus)
      ? { fishingLuckBonus: raw.fishingLuckBonus }
      : {}),
    ...(typeof raw.fireLavaResistRatio === 'number' && Number.isFinite(raw.fireLavaResistRatio)
      ? { fireLavaResistRatio: raw.fireLavaResistRatio }
      : {}),
    ...(raw.lowGravity === true ? { lowGravity: true } : {}),
    ...(typeof raw.manaRegenMultiplierBonus === 'number' &&
    Number.isFinite(raw.manaRegenMultiplierBonus)
      ? { manaRegenMultiplierBonus: raw.manaRegenMultiplierBonus }
      : {}),
    ...(raw.abyssSight === true ? { abyssSight: true } : {}),
    ...(typeof raw.caveLightBonusTiles === 'number' && Number.isFinite(raw.caveLightBonusTiles)
      ? { caveLightBonusTiles: raw.caveLightBonusTiles }
      : {}),
    ...(raw.isPotion === true ? { isPotion: true } : {}),
  };
}

export function normalizeActiveFoodBuffs(
  rawList: readonly Partial<ActiveMealBuff>[] | undefined,
  fallbackSingle?: ActiveMealBuff | null
): ActiveMealBuff[] {
  const result: ActiveMealBuff[] = [];
  const seen = new Set<string>();
  if (Array.isArray(rawList)) {
    for (let i = 0; i < rawList.length; i += 1) {
      const normalized = normalizeSingleActiveMealBuff(rawList[i]);
      if (normalized && !seen.has(normalized.itemId)) {
        seen.add(normalized.itemId);
        result.push(normalized);
      }
    }
  }
  if (result.length === 0 && fallbackSingle) {
    result.push(fallbackSingle);
  }
  return result.slice(-MAX_ACTIVE_FOOD_BUFFS);
}

export interface SleepEligibilityResult {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export function canSleepInBed(
  isBossActive: boolean,
  activeMajorEventId: WorldEventId | null,
  playerAlive: boolean
): SleepEligibilityResult {
  if (!playerAlive) {
    return {
      allowed: false,
      reason: 'Yeniden doğmadan yatakta uyuyamazsın.',
    };
  }
  if (isBossActive) {
    return {
      allowed: false,
      reason: 'Aktif boss savaşı sürerken uyuyamazsın!',
    };
  }
  if (activeMajorEventId === 'blood_night') {
    return {
      allowed: false,
      reason: 'Kanlı Gece sırasında uyuyamazsın!',
    };
  }
  return {
    allowed: true,
    reason: null,
  };
}

export interface SleepTimeAdvanceResult {
  readonly nextDay: number;
  readonly nextMinuteOfDay: number;
  readonly minutesAdvanced: number;
  readonly sleptUntilMorning: boolean;
}

const NIGHT_START_MINUTE = 20 * 60; // 20:00
const MORNING_WAKE_MINUTE = 6 * 60; // 06:00
const DAY_NAP_MINUTES = 240; // +4 game hours
const MINUTES_PER_DAY = 1440;

export function calculateSleepTimeAdvance(
  currentDay: number,
  currentMinuteOfDay: number
): SleepTimeAdvanceResult {
  const safeDay = Math.max(1, Math.floor(currentDay));
  const safeMinute = ((Math.floor(currentMinuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;

  if (safeMinute >= NIGHT_START_MINUTE) {
    return {
      nextDay: safeDay + 1,
      nextMinuteOfDay: MORNING_WAKE_MINUTE,
      minutesAdvanced: MINUTES_PER_DAY - safeMinute + MORNING_WAKE_MINUTE,
      sleptUntilMorning: true,
    };
  }

  if (safeMinute < MORNING_WAKE_MINUTE) {
    return {
      nextDay: safeDay,
      nextMinuteOfDay: MORNING_WAKE_MINUTE,
      minutesAdvanced: MORNING_WAKE_MINUTE - safeMinute,
      sleptUntilMorning: true,
    };
  }

  const totalNext = safeMinute + DAY_NAP_MINUTES;
  const dayRollover = Math.floor(totalNext / MINUTES_PER_DAY);
  return {
    nextDay: safeDay + dayRollover,
    nextMinuteOfDay: totalNext % MINUTES_PER_DAY,
    minutesAdvanced: DAY_NAP_MINUTES,
    sleptUntilMorning: false,
  };
}

export function createIdleFishingSnapshot(): FishingStateSnapshot {
  return {
    phase: 'idle',
    usingBait: false,
    poolSize: 0,
    rodPower: 0,
    message: null,
  };
}

export function createDefaultLifeSystemsSaveData(): LifeSystemsSaveData {
  return {
    crops: [],
    animals: [],
    respawnTile: null,
    activeMealBuff: null,
    activeFoodBuffs: [],
    masteries: createDefaultMasteries(),
  };
}

function isValidCropId(value: unknown): value is CropId {
  return (
    value === 'wheat' ||
    value === 'carrot' ||
    value === 'medicinal_herb' ||
    value === 'fire_pepper' ||
    value === 'frost_berry'
  );
}

export function normalizeLifeSystemsSaveData(
  raw: Partial<LifeSystemsSaveData> | undefined
): LifeSystemsSaveData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultLifeSystemsSaveData();
  }

  const crops: CropPlotState[] = [];
  const seenKeys = new Set<string>();
  if (Array.isArray(raw.crops)) {
    for (const entry of raw.crops) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      if (
        typeof entry.tileX !== 'number' ||
        !Number.isFinite(entry.tileX) ||
        typeof entry.tileY !== 'number' ||
        !Number.isFinite(entry.tileY) ||
        !isValidCropId(entry.cropId)
      ) {
        continue;
      }
      const cropDef = getCropById(entry.cropId);
      if (!cropDef) {
        continue;
      }
      const tileX = Math.floor(entry.tileX);
      const tileY = Math.floor(entry.tileY);
      const key = makeCropPlotKey(tileX, tileY);
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      const rawProgress =
        typeof entry.growthProgress === 'number' && Number.isFinite(entry.growthProgress)
          ? Math.max(0, Math.min(1, entry.growthProgress))
          : 0;
      const stage =
        typeof entry.stage === 'number' && Number.isFinite(entry.stage)
          ? Math.max(0, Math.min(cropDef.stages, Math.floor(entry.stage)))
          : computeCropStage(rawProgress, cropDef.stages);
      const wateredUntilTotalMinutes =
        typeof entry.wateredUntilTotalMinutes === 'number' &&
        Number.isFinite(entry.wateredUntilTotalMinutes)
          ? Math.max(0, Math.floor(entry.wateredUntilTotalMinutes))
          : 0;

      crops.push({
        key,
        tileX,
        tileY,
        cropId: entry.cropId,
        stage,
        growthProgress: rawProgress,
        wateredUntilTotalMinutes,
      });
    }
  }

  let respawnTile: RespawnTilePoint | null = null;
  if (
    raw.respawnTile &&
    typeof raw.respawnTile === 'object' &&
    typeof raw.respawnTile.x === 'number' &&
    Number.isFinite(raw.respawnTile.x) &&
    typeof raw.respawnTile.y === 'number' &&
    Number.isFinite(raw.respawnTile.y)
  ) {
    respawnTile = {
      x: Math.floor(raw.respawnTile.x),
      y: Math.floor(raw.respawnTile.y),
    };
  }

  const activeMealBuff = normalizeSingleActiveMealBuff(raw.activeMealBuff);
  const activeFoodBuffs = normalizeActiveFoodBuffs(raw.activeFoodBuffs, activeMealBuff);

  const masteries = createDefaultMasteries();
  if (raw.masteries && typeof raw.masteries === 'object') {
    for (const id of ALL_PROFESSION_IDS) {
      const m = raw.masteries[id];
      if (!m || typeof m !== 'object') {
        continue;
      }
      const level =
        typeof m.level === 'number' && Number.isFinite(m.level)
          ? Math.max(1, Math.min(MAX_PROFESSION_LEVEL, Math.floor(m.level)))
          : 1;
      const xpToNextLevel = xpForNextMasteryLevel(level);
      const xp =
        typeof m.xp === 'number' && Number.isFinite(m.xp)
          ? Math.max(0, Math.min(xpToNextLevel - 1, Math.floor(m.xp)))
          : 0;
      masteries[id] = {
        id,
        level,
        xp,
        xpToNextLevel,
      };
    }
  }

  const animals = normalizeAnimalsSaveData(raw.animals);

  return {
    crops,
    animals,
    respawnTile,
    activeMealBuff: activeMealBuff ?? (activeFoodBuffs.length > 0 ? activeFoodBuffs[activeFoodBuffs.length - 1] : null),
    activeFoodBuffs,
    masteries,
  };
}
