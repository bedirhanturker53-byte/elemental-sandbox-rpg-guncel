import type {
  DamageType,
  ElementReactionId,
  ElementReactionResult,
  StatusEffectId,
} from '../data/types';

export const ELEMENT_REACTION_COOLDOWN_MS = 1500;

export interface ElementReactionGuideEntry {
  readonly id: ElementReactionId;
  readonly title: string;
  readonly icon: string;
  readonly formula: string;
  readonly effectSummary: string;
  readonly colorHex: string;
}

export const ELEMENT_REACTION_GUIDE: readonly ElementReactionGuideEntry[] = Object.freeze([
  Object.freeze({
    id: 'steam_burst',
    title: 'Buhar Patlaması',
    icon: '💥',
    formula: 'Islak + Ateş  veya  Yanma + Su',
    effectSummary: '3.5 karo alana +%45+12 ek buhar hasarı (durumu tüketir)',
    colorHex: '#fb923c',
  }),
  Object.freeze({
    id: 'flame_vortex',
    title: 'Alev Girdabı',
    icon: '🌪',
    formula: 'Yanma + Hava',
    effectSummary: '+%35 hasar, güçlü itme ve 5 karoda diğer düşmanlara Yanma yayılımı',
    colorHex: '#fde047',
  }),
  Object.freeze({
    id: 'mud_lock',
    title: 'Çamur Kilidi',
    icon: '🪨',
    formula: 'Islak + Toprak',
    effectSummary: '+%25 hasar, 1.4 sn Sersemletme ve 3 sn Yavaşlatma (Islak tüketir)',
    colorHex: '#a3e635',
  }),
  Object.freeze({
    id: 'magma_rupture',
    title: 'Magma Çatlağı',
    icon: '🌋',
    formula: 'Yanma + Toprak  veya  Sersem + Ateş',
    effectSummary: 'Savunma delen +%50+16 patlama + itme (Yanma tüketir)',
    colorHex: '#fb7185',
  }),
  Object.freeze({
    id: 'shatter_freeze',
    title: 'Donma Kırılması',
    icon: '❄️',
    formula: 'Islak + Buz  veya  Üşüme + Su',
    effectSummary: '+%40+14 ek buz hasarı ve 1.3 sn Donmuş kilidi (Islak/Üşüme tüketir)',
    colorHex: '#38bdf8',
  }),
  Object.freeze({
    id: 'thermal_melt',
    title: 'Termal Şok',
    icon: '🔥❄️',
    formula: 'Üşüme/Donmuş + Ateş  veya  Yanma + Buz',
    effectSummary: '+%55+18 yüksek termal patlama hasarı (durumu tüketir)',
    colorHex: '#f472b6',
  }),
  Object.freeze({
    id: 'electro_chain',
    title: 'Elektro-İletim',
    icon: '⚡💧',
    formula: 'Islak + Yıldırım  veya  Şok + Su',
    effectSummary: '+%35+12 ek hasar ve 5.5 karoda en fazla 3 düşmana zincir şimşek (durumu tüketir)',
    colorHex: '#67e8f9',
  }),
  Object.freeze({
    id: 'overload_blast',
    title: 'Aşırı Yüklenme',
    icon: '💥⚡',
    formula: 'Yanma + Yıldırım  veya  Şok + Ateş',
    effectSummary: '4 karoluk patlamada +%55+18 ek hasar ve güçlü geri itme (durumu tüketir)',
    colorHex: '#facc15',
  }),
]);

function hasStatus(
  activeStatuses: readonly StatusEffectId[] | ReadonlySet<StatusEffectId>,
  statusId: StatusEffectId
): boolean {
  if (activeStatuses instanceof Set) {
    return activeStatuses.has(statusId);
  }
  return (activeStatuses as readonly StatusEffectId[]).includes(statusId);
}

/**
 * Pure, Phaser/DOM-free 6-Element Reaction Evaluator (v1.8.0).
 * Evaluates whether an incoming elemental hit triggers one of the 8 elemental combos
 * on a target with existing statuses, respecting a per-target cooldown (default 1500 ms).
 */
export function evaluateElementReaction(
  activeStatuses: readonly StatusEffectId[] | ReadonlySet<StatusEffectId>,
  incomingDamageType: DamageType,
  baseHitDamage: number,
  nowMs: number,
  lastReactionMs: number,
  cooldownMs: number = ELEMENT_REACTION_COOLDOWN_MS
): ElementReactionResult | null {
  if (
    incomingDamageType !== 'fire' &&
    incomingDamageType !== 'water' &&
    incomingDamageType !== 'earth' &&
    incomingDamageType !== 'air' &&
    incomingDamageType !== 'frost' &&
    incomingDamageType !== 'lightning'
  ) {
    return null;
  }

  if (lastReactionMs > 0 && nowMs - lastReactionMs < cooldownMs) {
    return null;
  }

  const safeBase = Math.max(1, Math.round(baseHitDamage));
  const isWet = hasStatus(activeStatuses, 'wet');
  const isBurning = hasStatus(activeStatuses, 'burning');
  const isStunned = hasStatus(activeStatuses, 'stunned');
  const isChilled = hasStatus(activeStatuses, 'chilled');
  const isFrozen = hasStatus(activeStatuses, 'frozen');
  const isShocked = hasStatus(activeStatuses, 'shocked');

  // 8. Overload Blast (Aşırı Yüklenme): burning + lightning OR shocked + fire
  if (
    (isBurning && incomingDamageType === 'lightning') ||
    (isShocked && incomingDamageType === 'fire')
  ) {
    return {
      reactionId: 'overload_blast',
      label: '💥⚡ AŞIRI YÜKLENME!',
      shortTitle: 'Aşırı Yüklenme',
      bonusDamage: Math.round(safeBase * 0.55) + 18,
      ignoreDefense: false,
      aoeRadiusTiles: 4,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      applyFrozenDurationMs: 0,
      knockbackStrength: 20,
      consumeStatus: incomingDamageType === 'lightning' ? 'burning' : 'shocked',
      colorHex: '#facc15',
      accentColorNum: 0xf97316,
      element: 'lightning',
    };
  }

  // 7. Electro-Chain (Elektro-İletim): wet + lightning OR shocked + water
  if (
    (isWet && incomingDamageType === 'lightning') ||
    (isShocked && incomingDamageType === 'water')
  ) {
    return {
      reactionId: 'electro_chain',
      label: '⚡ ELEKTRO-İLETİM!',
      shortTitle: 'Elektro-İletim',
      bonusDamage: Math.round(safeBase * 0.35) + 12,
      ignoreDefense: false,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      applyFrozenDurationMs: 0,
      chainLightningRadiusTiles: 5.5,
      chainLightningMaxTargets: 3,
      knockbackStrength: 8,
      consumeStatus: incomingDamageType === 'lightning' ? 'wet' : 'shocked',
      colorHex: '#67e8f9',
      accentColorNum: 0xfacc15,
      element: 'lightning',
    };
  }

  // 5. Thermal Shock (Termal Şok): (chilled | frozen) + fire OR burning + frost
  if (
    ((isChilled || isFrozen) && incomingDamageType === 'fire') ||
    (isBurning && incomingDamageType === 'frost')
  ) {
    return {
      reactionId: 'thermal_melt',
      label: '🔥❄️ TERMAL ŞOK!',
      shortTitle: 'Termal Şok',
      bonusDamage: Math.round(safeBase * 0.55) + 18,
      ignoreDefense: false,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      applyFrozenDurationMs: 0,
      knockbackStrength: 10,
      consumeStatus:
        incomingDamageType === 'frost' ? 'burning' : isFrozen ? 'frozen' : 'chilled',
      colorHex: '#f472b6',
      accentColorNum: 0xf97316,
      element: incomingDamageType === 'fire' ? 'fire' : 'frost',
    };
  }

  // 6. Shatter Freeze (Donma Kırılması): wet + frost OR chilled + water
  if (
    (isWet && incomingDamageType === 'frost') ||
    (isChilled && incomingDamageType === 'water')
  ) {
    return {
      reactionId: 'shatter_freeze',
      label: '❄️ DONMA KIRILMASI!',
      shortTitle: 'Donma Kırılması',
      bonusDamage: Math.round(safeBase * 0.4) + 14,
      ignoreDefense: false,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      applyFrozenDurationMs: 1300,
      knockbackStrength: 5,
      consumeStatus: incomingDamageType === 'frost' ? 'wet' : 'chilled',
      colorHex: '#38bdf8',
      accentColorNum: 0x7dd3fc,
      element: 'frost',
    };
  }

  // 1. Steam Burst (Buhar Patlaması): wet + fire OR burning + water
  if ((isWet && incomingDamageType === 'fire') || (isBurning && incomingDamageType === 'water')) {
    return {
      reactionId: 'steam_burst',
      label: '💥 BUHAR PATLAMASI!',
      shortTitle: 'Buhar Patlaması',
      bonusDamage: Math.round(safeBase * 0.45) + 12,
      ignoreDefense: false,
      aoeRadiusTiles: 3.5,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      knockbackStrength: 8,
      consumeStatus: incomingDamageType === 'fire' ? 'wet' : 'burning',
      colorHex: '#fb923c',
      accentColorNum: 0x38bdf8,
      element: 'fire',
    };
  }

  // 2. Flame Vortex (Alev Girdabı): burning + air
  if (isBurning && incomingDamageType === 'air') {
    return {
      reactionId: 'flame_vortex',
      label: '🌪 ALEV GİRDABI!',
      shortTitle: 'Alev Girdabı',
      bonusDamage: Math.max(1, Math.round(safeBase * 0.35)),
      ignoreDefense: false,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 5,
      spreadBurningDurationMs: 3000,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      knockbackStrength: 18,
      consumeStatus: null,
      colorHex: '#fde047',
      accentColorNum: 0xf97316,
      element: 'air',
    };
  }

  // 3. Mud Lock (Çamur Kilidi): wet + earth
  if (isWet && incomingDamageType === 'earth') {
    return {
      reactionId: 'mud_lock',
      label: '🪨 ÇAMUR KİLİDİ!',
      shortTitle: 'Çamur Kilidi',
      bonusDamage: Math.max(1, Math.round(safeBase * 0.25)),
      ignoreDefense: false,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 1400,
      applySlowDurationMs: 3000,
      knockbackStrength: 6,
      consumeStatus: 'wet',
      colorHex: '#a3e635',
      accentColorNum: 0x84cc16,
      element: 'earth',
    };
  }

  // 4. Magma Rupture (Magma Çatlağı): burning + earth OR stunned + fire
  if (
    (isBurning && incomingDamageType === 'earth') ||
    (isStunned && incomingDamageType === 'fire')
  ) {
    return {
      reactionId: 'magma_rupture',
      label: '🌋 MAGMA ÇATLAĞI!',
      shortTitle: 'Magma Çatlağı',
      bonusDamage: Math.round(safeBase * 0.5) + 16,
      ignoreDefense: true,
      aoeRadiusTiles: 0,
      spreadBurningRadiusTiles: 0,
      spreadBurningDurationMs: 0,
      applyStunDurationMs: 0,
      applySlowDurationMs: 0,
      knockbackStrength: 11,
      consumeStatus: isBurning ? 'burning' : null,
      colorHex: '#fb7185',
      accentColorNum: 0xef4444,
      element: 'fire',
    };
  }

  return null;
}
