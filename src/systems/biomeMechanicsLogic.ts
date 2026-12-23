import type {
  ActiveMealBuff,
  BiomeEnvironmentHudBadge,
  BiomeId,
  EquipmentState,
  WeatherType,
  WorldLayer,
} from '../data/types';

export type BiomePotionId =
  | 'potion_forest_sap'
  | 'potion_frost_warmth'
  | 'potion_tide_swift'
  | 'potion_volcanic_ward'
  | 'potion_astral_feather'
  | 'potion_solar_fury'
  | 'potion_abyss_sight';

export interface BiomePotionDefinition {
  readonly itemId: BiomePotionId;
  readonly name: string;
  readonly durationSec: number;
  readonly accentHex: string;
  readonly summaryText: string;
  readonly buff: Omit<ActiveMealBuff, 'itemId' | 'name' | 'remainingMs' | 'durationMs'>;
}

export const BIOME_POTION_DEFINITIONS: Readonly<Record<BiomePotionId, BiomePotionDefinition>> =
  Object.freeze({
    potion_forest_sap: Object.freeze({
      itemId: 'potion_forest_sap',
      name: 'Orman Özü İksiri',
      durationSec: 180,
      accentHex: '#4ade80',
      summaryText: '+2 Can/sn Yenilenme',
      buff: Object.freeze({
        hpRegenPerSec: 2,
        isPotion: true,
      }),
    }),
    potion_frost_warmth: Object.freeze({
      itemId: 'potion_frost_warmth',
      name: 'Ayaz Kalkanı İksiri',
      durationSec: 240,
      accentHex: '#38bdf8',
      summaryText: 'Buzul Ayazı Bağışıklığı · +4 Savunma',
      buff: Object.freeze({
        defenseBonus: 4,
        frostImmune: true,
        isPotion: true,
      }),
    }),
    potion_tide_swift: Object.freeze({
      itemId: 'potion_tide_swift',
      name: 'Gelgit Çevikliği İksiri',
      durationSec: 240,
      accentHex: '#22d3ee',
      summaryText: 'Suda Akıcı Hareket · +%15 Balık Şansı',
      buff: Object.freeze({
        waterFluidity: true,
        fishingLuckBonus: 0.15,
        isPotion: true,
      }),
    }),
    potion_volcanic_ward: Object.freeze({
      itemId: 'potion_volcanic_ward',
      name: 'Volkanik Siper İksiri',
      durationSec: 240,
      accentHex: '#f97316',
      summaryText: '%40 Ateş/Lav Direnci · +%10 Ateş Hasarı',
      buff: Object.freeze({
        fireLavaResistRatio: 0.4,
        fireDamageBonus: 0.1,
        isPotion: true,
      }),
    }),
    potion_astral_feather: Object.freeze({
      itemId: 'potion_astral_feather',
      name: 'Astral Tüy İksiri',
      durationSec: 180,
      accentHex: '#c084fc',
      summaryText: 'Her Yerde Düşük Yerçekimi · +%20 Mana Yenilenmesi',
      buff: Object.freeze({
        lowGravity: true,
        manaRegenMultiplierBonus: 0.2,
        isPotion: true,
      }),
    }),
    potion_solar_fury: Object.freeze({
      itemId: 'potion_solar_fury',
      name: 'Kızıl Güneş Öfkesi İksiri',
      durationSec: 180,
      accentHex: '#facc15',
      summaryText: '+%12 Kritik Şansı · +%10 Tüm Hasar',
      buff: Object.freeze({
        critChanceBonus: 0.12,
        allDamageBonus: 0.1,
        isPotion: true,
      }),
    }),
    potion_abyss_sight: Object.freeze({
      itemId: 'potion_abyss_sight',
      name: 'Uçurum Görüşü İksiri',
      durationSec: 300,
      accentHex: '#2dd4bf',
      summaryText: 'Derinlik Baskısını Kaldırır · +6 Blok Mağara Işığı',
      buff: Object.freeze({
        abyssSight: true,
        caveLightBonusTiles: 6,
        isPotion: true,
      }),
    }),
  });

export const BIOME_POTION_IDS: readonly BiomePotionId[] = Object.freeze(
  Object.keys(BIOME_POTION_DEFINITIONS) as BiomePotionId[]
);

export function isBiomePotionId(itemId: string): itemId is BiomePotionId {
  return itemId in BIOME_POTION_DEFINITIONS;
}

export function getBiomePotionDefinition(itemId: string): BiomePotionDefinition | null {
  if (!isBiomePotionId(itemId)) {
    return null;
  }
  return BIOME_POTION_DEFINITIONS[itemId];
}

export function createBiomePotionActiveBuff(itemId: BiomePotionId): ActiveMealBuff {
  const def = BIOME_POTION_DEFINITIONS[itemId];
  const durationMs = def.durationSec * 1000;
  return {
    itemId: def.itemId,
    name: def.name,
    remainingMs: durationMs,
    durationMs,
    ...def.buff,
  };
}

export interface AggregatedBiomePotionEffects {
  readonly frostImmune: boolean;
  readonly waterFluidity: boolean;
  readonly fishingLuckBonus: number;
  readonly fireLavaResistRatio: number;
  readonly lowGravity: boolean;
  readonly manaRegenMultiplierBonus: number;
  readonly critChanceBonus: number;
  readonly abyssSight: boolean;
  readonly caveLightBonusTiles: number;
}

export function aggregateBiomePotionBuffs(
  activeBuffs: readonly ActiveMealBuff[]
): AggregatedBiomePotionEffects {
  let frostImmune = false;
  let waterFluidity = false;
  let fishingLuckBonus = 0;
  let fireLavaResistRatio = 0;
  let lowGravity = false;
  let manaRegenMultiplierBonus = 0;
  let critChanceBonus = 0;
  let abyssSight = false;
  let caveLightBonusTiles = 0;

  for (let i = 0; i < activeBuffs.length; i += 1) {
    const b = activeBuffs[i];
    if (b.frostImmune) frostImmune = true;
    if (b.waterFluidity) waterFluidity = true;
    if (b.fishingLuckBonus && b.fishingLuckBonus > fishingLuckBonus) {
      fishingLuckBonus = b.fishingLuckBonus;
    }
    if (b.fireLavaResistRatio && b.fireLavaResistRatio > fireLavaResistRatio) {
      fireLavaResistRatio = b.fireLavaResistRatio;
    }
    if (b.lowGravity) lowGravity = true;
    if (b.manaRegenMultiplierBonus && b.manaRegenMultiplierBonus > manaRegenMultiplierBonus) {
      manaRegenMultiplierBonus = b.manaRegenMultiplierBonus;
    }
    if (b.critChanceBonus && b.critChanceBonus > critChanceBonus) {
      critChanceBonus = b.critChanceBonus;
    }
    if (b.abyssSight) abyssSight = true;
    if (b.caveLightBonusTiles && b.caveLightBonusTiles > caveLightBonusTiles) {
      caveLightBonusTiles = b.caveLightBonusTiles;
    }
  }

  return {
    frostImmune,
    waterFluidity,
    fishingLuckBonus,
    fireLavaResistRatio,
    lowGravity,
    manaRegenMultiplierBonus,
    critChanceBonus,
    abyssSight,
    caveLightBonusTiles,
  };
}

export interface BiomeEnvironmentContext {
  readonly layer: WorldLayer;
  readonly weather: WeatherType;
  readonly hasFrostProtection: boolean;
  readonly hasFireProtection: boolean;
  readonly hasAbyssProtection: boolean;
  readonly hasLowGravityPotion: boolean;
  readonly hasWaterFluidityPotion: boolean;
}

export interface BiomeEnvironmentModifiers {
  readonly badge: BiomeEnvironmentHudBadge | null;
  /** Natural HP regeneration multiplier bonus (e.g., 0.15 => +15%). */
  readonly regenMultiplierBonus: number;
  /** Flat bonus natural HP regen/sec on forest surface so player visibly benefits even at base regen. */
  readonly naturalHpRegenPerSec: number;
  /** Mining speed bonus ratio (e.g., 0.10 => +10%). */
  readonly miningSpeedBonusRatio: number;
  /** Fishing catch wait speed bonus (e.g., 0.20 => 20% faster bites). */
  readonly fishingSpeedBonusRatio: number;
  /** Underwater swim speed multiplier (1.0 default, > 1.0 in Water Coast / Tide Swift). */
  readonly underwaterSpeedMultiplier: number;
  /** Move speed multiplier from environmental chill (0.92 during unprotected snowstorm). */
  readonly moveSpeedMultiplier: number;
  /** Extra ice glide feel on Frost Glacier surfaces. */
  readonly frostSlipperyHint: boolean;
  /** Bonus fire / burn damage ratio (e.g., 0.10 => +10% in Fire Volcanic). */
  readonly fireDamageBonusRatio: number;
  /** Mild volcanic heat warning flag when unprotected in Fire Volcanic. */
  readonly volcanicHeatWarning: boolean;
  /** Jump velocity multiplier (1.28 in Void Rift or Astral Feather potion). */
  readonly jumpVelocityMultiplier: number;
  /** Gravity multiplier (0.70 in Void Rift or Astral Feather potion). */
  readonly gravityMultiplier: number;
  /** Max fall speed multiplier (0.70 in Void Rift or Astral Feather potion). */
  readonly maxFallSpeedMultiplier: number;
  /** Mana regeneration multiplier bonus (e.g., 0.20 => +20%). */
  readonly manaRegenMultiplierBonus: number;
  /** Bonus crit chance (e.g., 0.08 => +8% in Crimson Ruins). */
  readonly critChanceBonus: number;
  /** Golden solar wind particles active on Crimson Ruins surface. */
  readonly emitSolarWindParticles: boolean;
  /** Delta to player dynamic light radius in tiles (-4 under unprotected Depth Pressure). */
  readonly lightRadiusDeltaTiles: number;
  /** True when unprotected in Deep Abyss (`lava_world`). */
  readonly depthPressureActive: boolean;
}

export function hasAbyssLightOrRelicProtection(input: {
  readonly equipment: EquipmentState | null;
  readonly hasOffhandLight: boolean;
  readonly hasAbyssSightPotion: boolean;
  readonly hasHelmetMinerLamp?: boolean;
}): boolean {
  if (input.hasAbyssSightPotion || input.hasOffhandLight || input.hasHelmetMinerLamp) {
    return true;
  }
  const eq = input.equipment;
  if (!eq) {
    return false;
  }
  if (eq.helmet?.itemId === 'helmet_miner_lamp') {
    return true;
  }
  const accessories = [eq.ring1, eq.ring2, eq.necklace, eq.trinket];
  for (const acc of accessories) {
    if (acc?.itemId === 'acc_abyss_veil' || acc?.itemId === 'acc_obsidian_core') {
      return true;
    }
  }
  return false;
}

/**
 * Pure biome & layer environmental mechanics resolver (v4.5.0).
 * Every biome has a distinct tactical identity without unfair instant deaths.
 */
export function getBiomeEnvironmentModifiers(
  biomeId: BiomeId,
  context: BiomeEnvironmentContext
): BiomeEnvironmentModifiers {
  let badge: BiomeEnvironmentHudBadge | null = null;
  let regenMultiplierBonus = 0;
  let naturalHpRegenPerSec = 0;
  let miningSpeedBonusRatio = 0;
  let fishingSpeedBonusRatio = 0;
  let underwaterSpeedMultiplier = 1;
  let moveSpeedMultiplier = 1;
  let frostSlipperyHint = false;
  let fireDamageBonusRatio = 0;
  let volcanicHeatWarning = false;
  let jumpVelocityMultiplier = 1;
  let gravityMultiplier = 1;
  let maxFallSpeedMultiplier = 1;
  let manaRegenMultiplierBonus = 0;
  let critChanceBonus = 0;
  let emitSolarWindParticles = false;
  let lightRadiusDeltaTiles = 0;
  let depthPressureActive = false;

  // 1. Deep Abyss (`lava_world`) takes priority for Depth Pressure badge & light penalty
  if (context.layer === 'lava_world') {
    if (context.hasAbyssProtection) {
      depthPressureActive = false;
      lightRadiusDeltaTiles = 0;
      badge = {
        icon: '🛡',
        label: 'Baskı Dengelendi',
        detail: 'Işık veya Uçurum koruması Derinlik Baskısını dengeliyor.',
        accentHex: '#2dd4bf',
        tone: 'buff',
      };
    } else {
      depthPressureActive = true;
      lightRadiusDeltaTiles = -4;
      badge = {
        icon: '🌑',
        label: 'Derinlik Baskısı',
        detail: 'Karanlık ışık menzilini -4 blok daraltır (Meşale / Madenci Miğferi / Uçurum İksiri kullan).',
        accentHex: '#a855f7',
        tone: 'warning',
      };
    }
  }

  // 2. Biome-specific mechanics
  switch (biomeId) {
    case 'starter_forest': {
      if (context.layer === 'surface') {
        regenMultiplierBonus = 0.15;
        naturalHpRegenPerSec = 0.6;
        if (!badge) {
          badge = {
            icon: '🌿',
            label: 'Bereketli Esinti',
            detail: 'Yüzeyde +%15 doğal can ve yenilenme bonusu.',
            accentHex: '#4ade80',
            tone: 'buff',
          };
        }
      }
      break;
    }
    case 'earth_highlands': {
      miningSpeedBonusRatio = 0.1;
      if (!badge) {
        badge = {
          icon: '⛏',
          label: 'Sert Maden Damarı',
          detail: 'Kazma ve maden çıkarma hızı +%10.',
          accentHex: '#fbbf24',
          tone: 'buff',
        };
      }
      break;
    }
    case 'water_coast': {
      fishingSpeedBonusRatio = 0.2;
      underwaterSpeedMultiplier = 1.18;
      if (!badge) {
        badge = {
          icon: '🌊',
          label: 'Gelgit Akıntısı',
          detail: '+%20 hızlı balık tutma ve suda ek yüzme çevikliği.',
          accentHex: '#38bdf8',
          tone: 'buff',
        };
      }
      break;
    }
    case 'frost_glacier': {
      frostSlipperyHint = true;
      const stormChill = context.weather === 'snowstorm' && !context.hasFrostProtection;
      if (stormChill) {
        moveSpeedMultiplier = 0.92;
      }
      if (!badge) {
        badge = stormChill
          ? {
              icon: '❄',
              label: 'Buzul Ayazı (-%8 Hız)',
              detail: 'Kar fırtınasında hafif ayaz soğuğu (Ayaz Kalkanı İksiri ile korun).',
              accentHex: '#7dd3fc',
              tone: 'warning',
            }
          : {
              icon: '❄',
              label: 'Buzul Ayazı',
              detail: context.hasFrostProtection
                ? 'Ayaz koruması aktif · buzda akıcı kayma.'
                : 'Kar ve buz yüzeylerinde hafif kayma hissi.',
              accentHex: '#7dd3fc',
              tone: 'neutral',
            };
      }
      break;
    }
    case 'fire_volcanic': {
      fireDamageBonusRatio = 0.1;
      volcanicHeatWarning = !context.hasFireProtection;
      if (!badge) {
        badge = {
          icon: '🔥',
          label: 'Kavurucu Atmosfer',
          detail: context.hasFireProtection
            ? '+%10 Ateş/Yanma hasarı · Volkanik ısıya karşı korumalı.'
            : '+%10 Ateş/Yanma hasarı · Lav yakınında ısıya dikkat.',
          accentHex: '#fb923c',
          tone: context.hasFireProtection ? 'buff' : 'warning',
        };
      }
      break;
    }
    case 'void_rift': {
      jumpVelocityMultiplier = 1.28;
      gravityMultiplier = 0.7;
      maxFallSpeedMultiplier = 0.7;
      manaRegenMultiplierBonus = 0.2;
      if (!badge) {
        badge = {
          icon: '🌌',
          label: 'Düşük Yerçekimi',
          detail: '+%28 zıplama, -%30 düşüş hızı ve +%20 mana yenilenmesi.',
          accentHex: '#c084fc',
          tone: 'buff',
        };
      }
      break;
    }
    case 'crimson_ruins': {
      critChanceBonus = 0.08;
      emitSolarWindParticles = context.layer === 'surface';
      if (!badge) {
        badge = {
          icon: '☀',
          label: 'Güneşin Hızı',
          detail: '+%8 kritik şansı ve yüzeyde altın güneş rüzgârı.',
          accentHex: '#facc15',
          tone: 'buff',
        };
      }
      break;
    }
    case 'air_sky':
    case 'storm_peaks': {
      // Preserve existing sky/storm ambiance cleanly
      break;
    }
  }

  // 3. Apply potion overrides that grant biome powers anywhere
  if (context.hasLowGravityPotion) {
    jumpVelocityMultiplier = Math.max(jumpVelocityMultiplier, 1.28);
    gravityMultiplier = Math.min(gravityMultiplier, 0.7);
    maxFallSpeedMultiplier = Math.min(maxFallSpeedMultiplier, 0.7);
  }
  if (context.hasWaterFluidityPotion) {
    underwaterSpeedMultiplier = Math.max(underwaterSpeedMultiplier, 1.4);
  }

  return {
    badge,
    regenMultiplierBonus,
    naturalHpRegenPerSec,
    miningSpeedBonusRatio,
    fishingSpeedBonusRatio,
    underwaterSpeedMultiplier,
    moveSpeedMultiplier,
    frostSlipperyHint,
    fireDamageBonusRatio,
    volcanicHeatWarning,
    jumpVelocityMultiplier,
    gravityMultiplier,
    maxFallSpeedMultiplier,
    manaRegenMultiplierBonus,
    critChanceBonus,
    emitSolarWindParticles,
    lightRadiusDeltaTiles,
    depthPressureActive,
  };
}
