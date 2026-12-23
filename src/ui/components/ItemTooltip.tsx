import { getAllBlocks } from '../../data/BlockRegistry';
import { getElementById } from '../../data/ElementRegistry';
import { getEnchantById } from '../../data/EnchantRegistry';
import { getEnemyById } from '../../data/EnemyRegistry';
import { getGemById } from '../../data/GemRegistry';
import { getItemById, getItemPickaxePower } from '../../data/ItemRegistry';
import { getSpellById } from '../../data/SpellRegistry';
import {
  formatSignatureDropPercent,
  getSignatureDropForItem,
} from '../../systems/signatureDropLogic';
import type { EquipmentState, InventorySlot, ItemData, TileCoord } from '../../data/types';
import { getStorageItemTooltipLines } from '../../systems/bagStorageLogic';
import {
  getMinRequiredPickaxePowerForItem,
  getPickaxeUnlockTierSummary,
} from '../../systems/progressionIntegrityLogic';
import {
  clampTooltipPosition,
  getRarityVisualMeta,
} from '../../systems/uiLogic';
import { normalizeFishingRodPower } from '../../systems/fishingLogic';
import {
  getAccessoryAbilityLines,
  isCombinableAccessory,
} from '../../systems/accessoryAbilityLogic';
import { getArmorSetTooltipProgress } from '../../systems/armorSetLogic';
import {
  getMountTooltipLines,
  getPetTooltipLines,
} from '../../systems/companionMountLogic';
import {
  MINION_META_PROFILES,
  resolveMaxAirborneBoomerangs,
  resolveMaxMinionSlots,
} from '../../systems/combatVarietyLogic';
import {
  formatPurityDisplayPrefix,
  getConsumableEffectLines,
  getEffectiveEquipmentRarity,
  getEffectivePurity,
  getEquipmentQualityBadgeText,
  getNonDynamicItemSubtitle,
  getSlotScaledEquipmentStats,
  isEquipmentQualityEligible,
  isPurityEligibleItem,
  isSocketableEquipment,
  PURITY_VISUAL_META,
  shouldShowItemRarityPresentation,
} from '../../systems/itemQualityLogic';
import {
  resolveActiveCatalystProfile,
  resolveGrimoireCastSpec,
} from '../../systems/magicGearLogic';
import {
  getMaxGemSockets,
  getUpgradeStatBonus,
} from '../../systems/upgradeGemLogic';
import { getPickaxeMaxVeinBlocks } from '../../systems/veinMineLogic';
import {
  getDungeonKeyTargetName,
  getDungeonRelicSourceName,
} from '../../world/biomeDungeonLogic';
import { PixelIcon } from '../PixelIcon';

export interface ItemTooltipProps {
  readonly slot: InventorySlot;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly contextHint?: string;
  readonly comparisonLines?: readonly {
    readonly label: string;
    readonly diffText: string;
    readonly positive: boolean;
  }[];
  readonly equipment?: EquipmentState | null;
  readonly linkedChestPos?: TileCoord | null;
  readonly testId?: string;
}

const CATEGORY_LABELS: Readonly<Record<ItemData['category'], string>> = {
  weapon: 'Silah',
  armor: 'Zırh',
  accessory: 'Aksesuar',
  consumable: 'Tüketilebilir',
  block: 'Blok',
  station: 'İstasyon',
  material: 'Malzeme',
  processed: 'İşlenmiş',
  quest: 'Görev',
  other: 'Diğer',
};

const TOOL_LABELS: Readonly<Record<NonNullable<ItemData['toolRole']>, string>> = {
  pickaxe: 'Kazma',
  axe: 'Balta',
  hoe: 'Çapa',
  watering_can: 'Sulama Kabı',
  fishing_rod: 'Olta',
  grappling_hook: 'Kanca',
  bucket: 'Kova',
  wire_wrench: 'Kablo Anahtarı',
  wire_cutter: 'Kablo Kesici',
};

const TOOLTIP_ESTIMATED_WIDTH = 286;
const TOOLTIP_ESTIMATED_HEIGHT = 250;

/**
 * Floating viewport-clamped smart RPG ItemTooltip (v2.3.0).
 * Shows rarity title + upgrade level, category & element, primary stats,
 * purple Enchant block, colored Socketed Gems, short description, and action hint.
 */
export function ItemTooltip({
  slot,
  anchorX,
  anchorY,
  contextHint,
  comparisonLines,
  equipment,
  linkedChestPos,
  testId = 'inventory-tooltip',
}: ItemTooltipProps) {
  const def = getItemById(slot.itemId);
  if (!def) {
    return null;
  }

  const showRarity = shouldShowItemRarityPresentation(def);
  const effectiveRarity = getEffectiveEquipmentRarity(slot, def);
  const rarity = getRarityVisualMeta(effectiveRarity);
  const elementMeta = def.element ? getElementById(def.element) : undefined;
  const enchant = slot.enchantId ? getEnchantById(slot.enchantId) : undefined;
  const socketable = isSocketableEquipment(def);
  const maxGemSlots = getMaxGemSockets(def, slot);
  const gems = slot.socketedGems ?? [];
  const upgradeBonus = getUpgradeStatBonus(def, slot.upgradeLevel);
  const abilityLines = getAccessoryAbilityLines(def);
  const combinableAccessory = isCombinableAccessory(def);
  const armorSetProgress = getArmorSetTooltipProgress(def, equipment);
  const petTooltipLines = getPetTooltipLines(def.id);
  const mountTooltipLines = getMountTooltipLines(def.id);
  const storageTooltipLines = getStorageItemTooltipLines(def, linkedChestPos);
  const dungeonRelicSourceName = getDungeonRelicSourceName(def.id);
  const dungeonKeyTargetName = getDungeonKeyTargetName(def.id);
  const purityEligible = isPurityEligibleItem(def);
  const effectivePurity = purityEligible ? getEffectivePurity(slot.purity) : null;
  const purityMeta = effectivePurity ? PURITY_VISUAL_META[effectivePurity] : null;
  const qualityEligible = isEquipmentQualityEligible(def);
  const scaledStats = qualityEligible ? getSlotScaledEquipmentStats(slot, def) : null;
  const consumableEffects = getConsumableEffectLines(def);
  const resolvedCatalyst = resolveActiveCatalystProfile(slot, def);
  const boundGrimoireSpell =
    def.magicRole === 'grimoire' && def.grimoireProfile
      ? getSpellById(def.grimoireProfile.boundSpellId)
      : undefined;
  const resolvedGrimoire = boundGrimoireSpell
    ? resolveGrimoireCastSpec(slot, def, boundGrimoireSpell)
    : null;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 900;

  // Estimate height adaptively so clamping is super accurate even with enchants, gems & accessory abilities
  let estHeight = TOOLTIP_ESTIMATED_HEIGHT;
  if (qualityEligible || purityMeta) estHeight += 28;
  if (consumableEffects.length > 0) estHeight += 24 + consumableEffects.length * 18;
  if (resolvedCatalyst || resolvedGrimoire) estHeight += 86;
  if (def.boomerangSpec || def.yoyoSpec || def.summonSpec || def.arrowSpec) estHeight += 88;
  if (storageTooltipLines.length > 0) estHeight += 28 + storageTooltipLines.length * 18;
  if (petTooltipLines.length > 0) estHeight += 28 + petTooltipLines.length * 18;
  if (mountTooltipLines.length > 0) estHeight += 28 + mountTooltipLines.length * 18;
  if (enchant) estHeight += 48;
  if (gems.length > 0 || socketable) estHeight += 36 + gems.length * 16;
  if (abilityLines.length > 0) estHeight += 24 + abilityLines.length * 20;
  if (combinableAccessory) estHeight += 26;
  if (dungeonRelicSourceName || dungeonKeyTargetName) estHeight += 30;
  if (comparisonLines && comparisonLines.length > 0) estHeight += 42;

  const pos = clampTooltipPosition(
    anchorX,
    anchorY,
    TOOLTIP_ESTIMATED_WIDTH,
    Math.min(estHeight, viewportH - 24),
    viewportW,
    viewportH,
    12
  );

  const categoryText = def.toolRole
    ? TOOL_LABELS[def.toolRole]
    : CATEGORY_LABELS[def.category];

  // Build crisp stat rows (using v2.9.0 quality-scaled stats when applicable)
  const statChips: Array<{ label: string; value: string; accent: string }> = [];
  const baseDmg = scaledStats ? scaledStats.baseDamage : (def.baseDamage ?? 0);
  if (baseDmg > 0) {
    const effectiveDmg = baseDmg + upgradeBonus.damageBonus;
    statChips.push({
      label: 'Hasar',
      value:
        upgradeBonus.damageBonus > 0
          ? `${effectiveDmg} (+${upgradeBonus.damageBonus})`
          : `${effectiveDmg}`,
      accent: '#fca5a5',
    });
  }
  const pickaxePower = scaledStats ? scaledStats.pickaxePower : getItemPickaxePower(def);
  if (pickaxePower > 0) {
    statChips.push({
      label: '⛏ Kazma Gücü',
      value: `%${pickaxePower}`,
      accent: '#fde047',
    });
    const maxVeinBlocks = getPickaxeMaxVeinBlocks(def);
    if (maxVeinBlocks > 1) {
      statChips.push({
        label: '⛏ Damar Kazma',
        value: `${maxVeinBlocks} Blok`,
        accent: '#38bdf8',
      });
    }
  }
  const requiredBlockPickaxePower =
    pickaxePower <= 0 ? getMinRequiredPickaxePowerForItem(def.id, getAllBlocks()) : 0;
  const axePower = scaledStats ? scaledStats.axePower : (def.axePower ?? 0);
  if (axePower > 0) {
    statChips.push({ label: 'Balta Gücü', value: `${axePower}`, accent: '#86efac' });
  }
  if (def.fishingPower !== undefined && def.fishingPower > 0) {
    statChips.push({
      label: '🎣 Olta Gücü',
      value: `%${normalizeFishingRodPower(def.fishingPower)}`,
      accent: '#67e8f9',
    });
  }
  const baseDef = scaledStats ? scaledStats.defense : (def.stats?.defense ?? 0);
  if (baseDef + upgradeBonus.defenseBonus > 0) {
    const totalDef = baseDef + upgradeBonus.defenseBonus;
    statChips.push({
      label: 'Savunma',
      value:
        upgradeBonus.defenseBonus > 0
          ? `+${totalDef} (+${upgradeBonus.defenseBonus})`
          : `+${totalDef}`,
      accent: '#93c5fd',
    });
  }
  const baseHp = scaledStats ? scaledStats.maxHealth : (def.stats?.maxHealth ?? 0);
  if (baseHp + upgradeBonus.maxHealthBonus > 0) {
    const totalHp = baseHp + upgradeBonus.maxHealthBonus;
    statChips.push({
      label: 'Maks Can',
      value:
        upgradeBonus.maxHealthBonus > 0
          ? `+${totalHp} (+${upgradeBonus.maxHealthBonus})`
          : `+${totalHp}`,
      accent: '#4ade80',
    });
  }
  const baseMp = scaledStats ? scaledStats.maxMana : (def.stats?.maxMana ?? 0);
  if (baseMp + upgradeBonus.maxManaBonus > 0) {
    const totalMp = baseMp + upgradeBonus.maxManaBonus;
    statChips.push({ label: 'Maks Mana', value: `+${totalMp}`, accent: '#60a5fa' });
  }
  const elemDmg = scaledStats ? scaledStats.elementalDamage : (def.stats?.elementalDamage ?? 0);
  if (elemDmg > 0) {
    statChips.push({
      label: 'Element Hasarı',
      value: `+%${Math.round(elemDmg)}`,
      accent: '#fbbf24',
    });
  }
  const critChance = scaledStats ? scaledStats.critChance : (def.stats?.critChance ?? 0);
  if (critChance > 0) {
    statChips.push({
      label: 'Kritik',
      value: `+%${Math.round(critChance * 100)}`,
      accent: '#fde047',
    });
  }
  const moveSpd = scaledStats ? scaledStats.moveSpeed : (def.stats?.moveSpeed ?? 0);
  if (moveSpd > 0) {
    statChips.push({
      label: 'Hız',
      value: `+%${Math.round(moveSpd)}`,
      accent: '#67e8f9',
    });
  }
  const allDmgBonusPct =
    scaledStats?.allDamageBonusPct ?? def.stats?.allDamageBonusPct ?? 0;
  if (allDmgBonusPct > 0) {
    statChips.push({
      label: 'Tüm Hasar',
      value: `+%${Math.round(allDmgBonusPct)}`,
      accent: '#f9a8d4',
    });
  }
  if (def.lifestealOnHit && def.lifestealOnHit > 0) {
    statChips.push({
      label: 'Can Çalma',
      value: `+${def.lifestealOnHit} HP/Vuruş`,
      accent: '#fb7185',
    });
  }
  if (def.heldDefenseBonus && def.heldDefenseBonus > 0) {
    statChips.push({
      label: 'Savunma (Eldeyken)',
      value: `+${def.heldDefenseBonus}`,
      accent: '#93c5fd',
    });
  }
  if (def.mealHealHp) {
    statChips.push({ label: 'Can Yeniler', value: `+${def.mealHealHp} HP`, accent: '#4ade80' });
  }

  const displayName =
    purityEligible && effectivePurity && effectivePurity !== 'standard'
      ? `${formatPurityDisplayPrefix(effectivePurity)}${def.name}`
      : def.name;

  const tooltipBorderHex = showRarity
    ? rarity.borderHex
    : purityMeta && effectivePurity !== 'standard'
      ? purityMeta.borderHex
      : '#465a7a';
  const tooltipGlowRgba = showRarity
    ? rarity.glowRgba
    : purityMeta && effectivePurity !== 'standard'
      ? `${purityMeta.borderHex}28`
      : 'rgba(148, 163, 184, 0.08)';
  const titleHex =
    purityMeta && effectivePurity !== 'standard'
      ? purityMeta.colorHex
      : showRarity
        ? rarity.textHex
        : '#f1f5f9';

  return (
    <div
      data-testid={testId}
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        width: `${TOOLTIP_ESTIMATED_WIDTH}px`,
        borderColor: tooltipBorderHex,
      }}
      className="rpg-tooltip pointer-events-none fixed z-50 p-2.5 text-left text-[11px] text-[#e6eefb]"
    >
      {/* Header: Icon + Title + Upgrade */}
      <div className="flex items-start gap-2">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center border bg-[#0b1222]"
          style={{
            borderColor: tooltipBorderHex,
            boxShadow: `inset 0 0 8px ${tooltipGlowRgba}`,
          }}
        >
          <PixelIcon iconKey={def.iconKey} size={26} alt={def.name} className="pixel-icon" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="truncate text-xs font-extrabold leading-tight"
              style={{ color: titleHex }}
            >
              {displayName}
            </span>
            {slot.upgradeLevel > 0 && (
              <span className="shrink-0 border border-[#f59e0b]/80 bg-[#3a2408] px-1 font-mono text-[10px] font-extrabold text-[#fde68a]">
                +{slot.upgradeLevel}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#9cb3d4]">
            {showRarity ? (
              <>
                <span>{categoryText}</span>
                <span className="text-[#4b6285]">•</span>
                <span style={{ color: rarity.textHex }}>{rarity.label}</span>
                {elementMeta && (
                  <>
                    <span className="text-[#4b6285]">•</span>
                    <span className="font-bold" style={{ color: elementMeta.colorHex }}>
                      {elementMeta.name}
                    </span>
                  </>
                )}
              </>
            ) : (
              <span
                data-testid="tooltip-category-subtitle"
                className="font-semibold text-[#cbd5e1]"
              >
                {getNonDynamicItemSubtitle(def, elementMeta?.name)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* v2.9.0 Dynamic Equipment Quality Badge */}
      {qualityEligible && (
        <div
          data-testid="tooltip-quality-badge"
          style={{
            borderColor: rarity.borderHex,
            color: rarity.textHex,
          }}
          className="mt-2 border bg-[#0b1324] px-2 py-1 text-[10px] font-bold"
        >
          ✦ {getEquipmentQualityBadgeText(effectiveRarity, def, slot)}
        </div>
      )}

      {/* v2.9.0 Ore / Ingot / Gem Purity Badge */}
      {purityMeta && effectivePurity && (
        <div
          data-testid="tooltip-purity-badge"
          style={{
            borderColor: purityMeta.borderHex,
            color: purityMeta.colorHex,
          }}
          className="mt-2 border bg-[#0b1324] px-2 py-1 text-[10px]"
        >
          <div className="font-bold">
            {purityMeta.badge ? `${purityMeta.badge} ` : ''}Saflık: {purityMeta.label}
          </div>
          <div className="text-[9.5px] text-[#9cb3d4]">{purityMeta.description}</div>
        </div>
      )}

      {/* v3.7.0 Numeric Potion & Meal Effects */}
      {consumableEffects.length > 0 && (
        <div
          data-testid="tooltip-consumable-effects"
          className="mt-2 space-y-1 border border-[#2a4569] bg-[#091529] px-2 py-1.5"
        >
          {consumableEffects.map((line) => (
            <div
              key={`${line.icon}-${line.text}`}
              className="flex items-center gap-1.5 text-[10.5px] font-bold leading-snug"
              style={{ color: line.colorHex }}
            >
              <span className="shrink-0">{line.icon}</span>
              <span>{line.text}</span>
            </div>
          ))}
        </div>
      )}

      <div className="rpg-divider-gold my-2" />

      {/* Main Stats Grid */}
      {statChips.length > 0 && (
        <div className="mb-2 grid grid-cols-2 gap-1">
          {statChips.map((chip) => (
            <div
              key={chip.label}
              className="flex items-center justify-between border border-[#243656] bg-[#0b1426] px-1.5 py-0.5 text-[10px]"
            >
              <span className="text-[#94adc9]">{chip.label}</span>
              <span className="font-mono font-bold" style={{ color: chip.accent }}>
                {chip.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* v3.6.1 Pickaxe Minable Ore Tier Summary */}
      {pickaxePower > 0 && (
        <div
          data-testid="tooltip-pickaxe-tier-block"
          className="mb-2 border border-[#eab308]/60 bg-[#1f1909]/95 px-2 py-1 text-[10px] text-[#fef08a]"
        >
          <span className="font-bold">⛏ Maden Kademesi: </span>
          <span className="text-[#fde68a]">{getPickaxeUnlockTierSummary(pickaxePower)}</span>
        </div>
      )}

      {/* v3.6.1 Ore / Block Required Pickaxe Power (single source from BlockRegistry) */}
      {requiredBlockPickaxePower > 0 && (
        <div
          data-testid="tooltip-required-pickaxe-power"
          className="mb-2 border border-[#38bdf8]/55 bg-[#0a1b2e]/95 px-2 py-1 text-[10px] font-bold text-[#93c5fd]"
        >
          ⛏ Gereken Kazma Gücü: <span className="font-mono text-[#fde047]">%{requiredBlockPickaxePower}</span>
        </div>
      )}

      {/* v3.9.0 Starfury Blade Sky-Star Passive Block */}
      {def.id === 'starfury_blade' && (
        <div
          data-testid="tooltip-starfury-block"
          className="mb-2 border border-[#facc15]/75 bg-[#291b09]/95 px-2 py-1.5 text-[10px]"
        >
          <div className="font-bold text-[#fef08a]">★ Göksel Yıldız Yağmuru</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#fde68a]">
            Her kılıç savuruşunda gökyüzünden imleç yönüne parlayan yıldız mermisi indirir.
          </div>
        </div>
      )}

      {/* v4.1.0 Signature Weapon Passive Callouts */}
      {def.id === 'sword_wind_fang' && (
        <div className="mb-2 border border-[#2dd4bf]/70 bg-[#0b2326]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#99f6e4]">✦ Rüzgâr Kesiği</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#ccfbf1]">
            Her savuruşta kısa menzilli delici rüzgâr kesiği mermisi fırlatır.
          </div>
        </div>
      )}
      {def.id === 'staff_spore_bloom' && (
        <div className="mb-2 border border-[#4ade80]/70 bg-[#0c2416]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#86efac]">✦ Parlayan Spor Küresi</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#bbf7d0]">
            İsabet eden hedeflere zamanla Zehir (DoT) hasarı uygulayan ışıklı spor fırlatır.
          </div>
        </div>
      )}
      {def.id === 'bow_frostbite' && (
        <div className="mb-2 border border-[#38bdf8]/70 bg-[#0b1f33]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#bae6fd]">✦ Ayaz Isırığı</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#e0f2fe]">
            Oklar isabet ettiği düşmanları 2.5 sn boyunca Buz yavaşlatmasıyla dondurur.
          </div>
        </div>
      )}
      {def.id === 'spear_tide_trident' && (
        <div className="mb-2 border border-[#06b6d4]/70 bg-[#082230]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#67e8f9]">✦ Gelgit Hâkimiyeti</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#cffafe]">
            Uzun menzilli su mızrağı · Elde tutulurken su altı hareket hızı +%35 artar.
          </div>
        </div>
      )}
      {def.id === 'yoyo_static_spark' && (
        <div className="mb-2 border border-[#facc15]/75 bg-[#261f08]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#fef08a]">⚡ Statik Kıvılcım Halkası</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#fef9c3]">
            Yüksek tempolu (0.22 sn) vuruşlarda Şok uygular ve yakındaki hedefe kıvılcım sıçratır.
          </div>
        </div>
      )}

      {/* v4.2.0 Outer Realm Weapon Passive Callouts */}
      {def.id === 'sword_solarium_blade' && (
        <div className="mb-2 border border-[#fb923c]/75 bg-[#2c1509]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#fed7aa]">☀ Kızıl Güneş Dalgası</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#ffedd5]">
            Her savuruşta ileri fırlayan alevli güneş dalgası mermisi ateşler ve Yanma uygular.
          </div>
        </div>
      )}
      {def.id === 'bow_crimson_sun' && (
        <div className="mb-2 border border-[#ef4444]/75 bg-[#2a0f12]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#fecaca]">🔥 Delici Güneş Oku</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#fee2e2]">
            3 düşmanı delip geçen alevli kızıl güneş ışını fırlatır ve hedefi tutuşturur.
          </div>
        </div>
      )}
      {def.id === 'staff_astral_rift' && (
        <div className="mb-2 border border-[#c084fc]/75 bg-[#1e1033]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#e9d5ff]">✦ Astral Yarık Işını</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#f3e8ff]">
            3 hedefi delen mor hiçlik ışını fırlatır ve isabet edenlere Şok uygular.
          </div>
        </div>
      )}

      {/* v4.2.1 Outer Realm Boss Legendary Weapon Passive Callouts */}
      {def.id === 'staff_void_singularity' && (
        <div className="mb-2 border border-[#a855f7]/85 bg-[#1e0b36]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#f0abfc]">✦ Hiçlik Tekilliği Patlaması</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#f5d0fe]">
            Çarptığı noktada 52px mor tekillik alan patlaması oluşturur ve hedeflere Şok uygular.
          </div>
        </div>
      )}
      {def.id === 'blade_solar_eclipse' && (
        <div className="mb-2 border border-[#f59e0b]/85 bg-[#2e1008]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#fde047]">☀ Üçlü Güneş Tutulması Yelpazesi</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#fef08a]">
            Her savuruşta 2 hedefi delen 3’lü kızıl-altın güneş dalgası yelpazesi fırlatır ve Yanma uygular.
          </div>
        </div>
      )}

      {/* v4.3.0 Deep Abyss Weapon Passive Callouts */}
      {def.id === 'scythe_abyss' && (
        <div className="mb-2 border border-[#2dd4bf]/80 bg-[#0d1f26]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#5eead4]">☾ Karanlık Eter Hilali</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#ccfbf1]">
            Geniş kavisli savuruşu bloklardan geçebilen karanlık eter hilali fırlatır ve Şok uygular.
          </div>
        </div>
      )}
      {def.id === 'greatsword_abyss_rend' && (
        <div className="mb-2 border border-[#14b8a6]/90 bg-[#0b1724]/95 px-2 py-1.5 text-[10px]">
          <div className="font-bold text-[#99f6e4]">⚡ Uçurum Yaran Şok Dalgası</div>
          <div className="mt-0.5 text-[9.5px] leading-snug text-[#ccfbf1]">
            Ağır darbeleri 4 düşmanı delip geçen siyah-turkuaz eter şok dalgası fırlatır ve hedefleri sarsar.
          </div>
        </div>
      )}

      {/* v4.1.0 Monster Signature Drop Source */}
      {(() => {
        const sigDrop = getSignatureDropForItem(def.id);
        if (!sigDrop) return null;
        const enemy = getEnemyById(sigDrop.enemyId);
        return (
          <div
            data-testid="tooltip-signature-drop-source"
            className="mb-2 border border-[#facc15]/70 bg-[#211530]/95 px-2 py-1 text-[10px] text-[#fef08a]"
          >
            <span className="font-bold">🎯 Nadir Düşüş: </span>
            <span className="text-[#e9d5ff]">{enemy?.name ?? sigDrop.enemyId}</span>
            <span className="ml-1 font-mono font-extrabold text-[#fde047]">
              (%{formatSignatureDropPercent(sigDrop.baseChance)})
            </span>
          </div>
        );
      })()}

      {/* v3.0.0 Staff Catalyst Profile Block */}
      {resolvedCatalyst && (
        <div
          data-testid="tooltip-catalyst-block"
          className="mb-2 border border-[#a855f7]/70 bg-[#1a1030]/95 px-2 py-1.5 text-[10px]"
        >
          <div className="mb-1 flex items-center justify-between font-bold text-[#e9d5ff]">
            <span>🪄 Büyü Katalizörü (Asa)</span>
            <span className="font-mono text-[9px] text-[#c4b5fd]">
              {resolvedCatalyst.element === 'all'
                ? 'Tüm Elementler'
                : getElementById(resolvedCatalyst.element)?.name ?? resolvedCatalyst.element}
            </span>
          </div>
          <div className="space-y-0.5 font-mono text-[9.5px]">
            {resolvedCatalyst.element !== 'all' && resolvedCatalyst.elementSpellDamageBonus > 0 && (
              <div className="flex justify-between text-[#fde68a]">
                <span>
                  {getElementById(resolvedCatalyst.element)?.name ?? resolvedCatalyst.element} Büyü Hasarı
                </span>
                <span className="font-bold">
                  +%{Math.round(resolvedCatalyst.elementSpellDamageBonus * 100)}
                </span>
              </div>
            )}
            {resolvedCatalyst.allSpellDamageBonus > 0 && (
              <div className="flex justify-between text-[#d8b4fe]">
                <span>Tüm Büyü Hasarı</span>
                <span className="font-bold">
                  +%{Math.round(resolvedCatalyst.allSpellDamageBonus * 100)}
                </span>
              </div>
            )}
            {resolvedCatalyst.manaCostReduction > 0 && (
              <div className="flex justify-between text-[#7dd3fc]">
                <span>Mana Maliyeti</span>
                <span className="font-bold">
                  -%{Math.round(resolvedCatalyst.manaCostReduction * 100)}
                </span>
              </div>
            )}
            {resolvedCatalyst.cooldownReduction > 0 && (
              <div className="flex justify-between text-[#86efac]">
                <span>Bekleme Süresi</span>
                <span className="font-bold">
                  -%{Math.round(resolvedCatalyst.cooldownReduction * 100)}
                </span>
              </div>
            )}
          </div>
          <div className="mt-1 border-t border-[#4c1d95]/60 pt-1 text-[9px] text-[#c4b5fd]">
            Elde tutulurken Q/E/R/F büyülerini güçlendirir · Sol Tık: 0 Mana kıvılcım
          </div>
        </div>
      )}

      {/* v3.0.0 Grimoire Independent Spell Block */}
      {resolvedGrimoire && boundGrimoireSpell && (
        <div
          data-testid="tooltip-grimoire-block"
          className="mb-2 border border-[#38bdf8]/70 bg-[#0b1f36]/95 px-2 py-1.5 text-[10px]"
        >
          <div className="mb-1 flex items-center justify-between font-bold text-[#bae6fd]">
            <span>📖 Büyü Kitabı (Grimoire)</span>
            <span
              className="font-mono text-[9px] font-bold"
              style={{ color: getElementById(resolvedGrimoire.element)?.colorHex ?? '#7dd3fc' }}
            >
              {getElementById(resolvedGrimoire.element)?.name ?? resolvedGrimoire.element}
            </span>
          </div>
          <div className="space-y-0.5 font-mono text-[9.5px]">
            <div className="flex justify-between text-[#fef08a]">
              <span>Bağlı Büyü</span>
              <span className="font-bold">{boundGrimoireSpell.name}</span>
            </div>
            <div className="flex justify-between text-[#93c5fd]">
              <span>Mana / Bekleme</span>
              <span className="font-bold">
                {resolvedGrimoire.manaCost} Mana · {(resolvedGrimoire.cooldownMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="flex justify-between text-[#86efac]">
              <span>Büyü Gücü Çarpanı</span>
              <span className="font-bold">×{resolvedGrimoire.damageMultiplier.toFixed(2)}</span>
            </div>
          </div>
          <div className="mt-1 border-t border-[#1e40af]/60 pt-1 text-[9px] text-[#93c5fd]">
            Sol Tık ile Q/E/R/F slotundan ve büyü kilidinden bağımsız ateşler
          </div>
        </div>
      )}

      {/* v3.4.0 Boomerang Spec Block */}
      {def.boomerangSpec && (() => {
        const bSpec = def.boomerangSpec;
        const maxAirborne = resolveMaxAirborneBoomerangs(effectiveRarity);
        const returnBonusPct = Math.round((bSpec.returnDamageMultiplier - 1) * 100);
        return (
          <div
            data-testid="tooltip-boomerang-block"
            className="mb-2 border border-[#38bdf8]/75 bg-[#0a1d32]/95 px-2 py-1.5 text-[10px]"
          >
            <div className="mb-1 flex items-center justify-between font-bold text-[#bae6fd]">
              <span>🪃 Bumerang</span>
              <span className="font-mono text-[9px] text-[#7dd3fc]">
                Havada Limit: {maxAirborne}
              </span>
            </div>
            <div className="space-y-0.5 font-mono text-[9.5px]">
              <div className="flex justify-between text-[#e2e8f0]">
                <span>Menzil</span>
                <span className="font-bold text-[#7dd3fc]">{bSpec.maxRangePx} px</span>
              </div>
              <div className="flex justify-between text-[#fde68a]">
                <span>Dönüş Hasarı</span>
                <span className="font-bold">
                  {returnBonusPct > 0 ? `+%${returnBonusPct}` : '×1.00'}
                  {bSpec.pierceOnReturn ? ' · Delici' : ''}
                </span>
              </div>
            </div>
            <div className="mt-1 border-t border-[#1e40af]/60 pt-1 text-[9px] text-[#93c5fd]">
              Duvar veya düşmandan sekerek sana döner · Epik+ kalite: 2 bumerang
            </div>
          </div>
        );
      })()}

      {/* v3.4.0 Yoyo Spec Block */}
      {def.yoyoSpec && (() => {
        const ySpec = def.yoyoSpec;
        return (
          <div
            data-testid="tooltip-yoyo-block"
            className="mb-2 border border-[#f59e0b]/75 bg-[#261908]/95 px-2 py-1.5 text-[10px]"
          >
            <div className="mb-1 flex items-center justify-between font-bold text-[#fde68a]">
              <span>🪀 Yoyo (İpli Savaş)</span>
              <span className="font-mono text-[9px] text-[#fbbf24]">
                {ySpec.maxDurationSec.toFixed(1)} sn
              </span>
            </div>
            <div className="space-y-0.5 font-mono text-[9.5px]">
              <div className="flex justify-between text-[#fef3c7]">
                <span>İp Menzili</span>
                <span className="font-bold text-[#fde047]">{ySpec.tetherRangePx} px</span>
              </div>
              <div className="flex justify-between text-[#fed7aa]">
                <span>Vuruş Aralığı</span>
                <span className="font-bold">{ySpec.hitIntervalSec.toFixed(2)} sn</span>
              </div>
            </div>
            <div className="mt-1 border-t border-[#92400e]/60 pt-1 text-[9px] text-[#fcd34d]">
              Sol Tık basılı tutarak imleci takip ettir · Bırakınca geri çekilir
            </div>
          </div>
        );
      })()}

      {/* v3.4.0 Summoner Staff Spec Block */}
      {def.summonSpec && (() => {
        const sSpec = def.summonSpec;
        const profile = MINION_META_PROFILES[sSpec.minionType];
        const maxSlots = resolveMaxMinionSlots(effectiveRarity);
        return (
          <div
            data-testid="tooltip-summon-block"
            className="mb-2 border border-[#a855f7]/75 bg-[#1b1033]/95 px-2 py-1.5 text-[10px]"
          >
            <div className="mb-1 flex items-center justify-between font-bold text-[#e9d5ff]">
              <span>✦ Çağrı Asası (Summoner)</span>
              <span className="font-mono text-[9px] text-[#c4b5fd]">
                Minyon Slotu: {maxSlots}
              </span>
            </div>
            <div className="space-y-0.5 font-mono text-[9.5px]">
              <div className="flex justify-between text-[#f3e8ff]">
                <span>Çağrılan Minyon</span>
                <span className="font-bold" style={{ color: profile.accentHex }}>
                  {profile.name}
                </span>
              </div>
              <div className="flex justify-between text-[#93c5fd]">
                <span>Mana Bedeli</span>
                <span className="font-bold">{sSpec.manaCost} Mana</span>
              </div>
            </div>
            <div className="mt-1 border-t border-[#4c1d95]/60 pt-1 text-[9px] text-[#d8b4fe]">
              Sol Tık: Minyon çağır (300px oto-hedef) · Sağ Tık: Tümünü geri çağır
            </div>
          </div>
        );
      })()}

      {/* v3.4.0 Special Arrow Ammo Spec Block */}
      {def.arrowSpec && (() => {
        const aSpec = def.arrowSpec;
        return (
          <div
            data-testid="tooltip-arrow-block"
            className="mb-2 border border-[#10b981]/75 bg-[#09231d]/95 px-2 py-1.5 text-[10px]"
          >
            <div className="mb-1 flex items-center justify-between font-bold text-[#a7f3d0]">
              <span>🏹 Özel Yay Mühimmatı</span>
              <span className="font-mono text-[9px] text-[#6ee7b7]">Oto-Seçim</span>
            </div>
            <div className="space-y-0.5 font-mono text-[9.5px]">
              <div className="flex justify-between text-[#fde68a]">
                <span>Ek Hasar</span>
                <span className="font-bold">+{aSpec.bonusDamage}</span>
              </div>
              <div className="flex justify-between text-[#bae6fd]">
                <span>Ok Hızı</span>
                <span className="font-bold">×{aSpec.speedMultiplier.toFixed(2)}</span>
              </div>
              {aSpec.pierceCount > 0 && (
                <div className="flex justify-between text-[#cbd5e1]">
                  <span>Delme</span>
                  <span className="font-bold">{aSpec.pierceCount + 1} Hedef</span>
                </div>
              )}
              {(aSpec.chainLightningCount ?? 0) > 0 && (
                <div className="flex justify-between text-[#fef08a]">
                  <span>Zincir Şimşek</span>
                  <span className="font-bold">+{aSpec.chainLightningCount} Sıçrama</span>
                </div>
              )}
            </div>
            <div className="mt-1 border-t border-[#065f46]/60 pt-1 text-[9px] text-[#6ee7b7]">
              Yay/Arbalet ateşlerken çantadan otomatik tüketilir
            </div>
          </div>
        );
      })()}

      {/* v3.7.1 Storage Bag / Specialty Pouch / Dimensional Linked Chest Block */}
      {storageTooltipLines.length > 0 && (
        <div
          data-testid="tooltip-storage-bag-block"
          className={`mb-2 space-y-1 border px-2 py-1.5 text-[10px] ${
            def.storageRole === 'linked_chest'
              ? 'border-[#a855f7]/80 bg-[#1c0f33]/95'
              : def.storageRole === 'ore_bag'
                ? 'border-[#38bdf8]/75 bg-[#091f34]/95'
                : def.storageRole === 'herb_bag'
                  ? 'border-[#34d399]/75 bg-[#09241c]/95'
                  : 'border-[#f2b749]/80 bg-[#271b08]/95'
          }`}
        >
          <div
            className={`font-bold ${
              def.storageRole === 'linked_chest'
                ? 'text-[#e9d5ff]'
                : def.storageRole === 'ore_bag'
                  ? 'text-[#bae6fd]'
                  : def.storageRole === 'herb_bag'
                    ? 'text-[#a7f3d0]'
                    : 'text-[#fde68a]'
            }`}
          >
            {def.storageRole === 'linked_chest'
              ? '🔮 Boyutsal Sandık Bağlantısı'
              : def.storageRole === 'ore_bag'
                ? '⛏ Maden Çantası (Oto-Toplama)'
                : def.storageRole === 'herb_bag'
                  ? '🌿 Bitki Çantası (Oto-Toplama)'
                  : '🎒 Sırt Çantası Kapasitesi'}
          </div>
          {storageTooltipLines.map((line) => (
            <div
              key={line.text}
              className="flex items-start gap-1 leading-snug"
              style={{ color: line.colorHex }}
            >
              <span className="shrink-0 font-bold">{line.icon}</span>
              <span>{line.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* v3.3.0 Light-Emitting Companion Pet Block */}
      {petTooltipLines.length > 0 && (
        <div
          data-testid="tooltip-pet-block"
          className="mb-2 space-y-1 border border-[#34d399]/70 bg-[#082420]/95 px-2 py-1.5 text-[10px]"
        >
          <div className="font-bold text-[#6ee7b7]">🐾 Dinamik Işıklı Yoldaş Ruh</div>
          {petTooltipLines.map((line) => (
            <div key={line} className="flex items-start gap-1 leading-snug text-[#d1fae5]">
              <span className="shrink-0 font-bold text-[#fde047]">✦</span>
              <span>{line}</span>
            </div>
          ))}
        </div>
      )}

      {/* v3.3.0 Mount Block */}
      {mountTooltipLines.length > 0 && (
        <div
          data-testid="tooltip-mount-block"
          className="mb-2 space-y-1 border border-[#f59e0b]/75 bg-[#291b07]/95 px-2 py-1.5 text-[10px]"
        >
          <div className="font-bold text-[#fde68a]">🐎 Binek (V Tuşu ile Çağır / İn)</div>
          {mountTooltipLines.map((line) => (
            <div key={line} className="flex items-start gap-1 leading-snug text-[#fef3c7]">
              <span className="shrink-0 font-bold text-[#fbbf24]">▸</span>
              <span>{line}</span>
            </div>
          ))}
        </div>
      )}

      {/* v2.7.0 Special Accessory Abilities Block */}
      {abilityLines.length > 0 && (
        <div
          data-testid="tooltip-accessory-abilities"
          className="mb-2 space-y-1 border border-[#38bdf8]/65 bg-[#082238]/90 px-2 py-1.5 text-[10px]"
        >
          {abilityLines.map((line) => (
            <div key={line} className="flex items-start gap-1 leading-snug text-[#bae6fd]">
              <span className="shrink-0 font-bold text-[#fde047]">✦</span>
              <span>{line}</span>
            </div>
          ))}
        </div>
      )}

      {/* v3.4.2 Armor Set Progress & 3/3 Set Bonus Block */}
      {armorSetProgress && (
        <div
          data-testid="tooltip-armor-set-block"
          data-set-id={armorSetProgress.setDef.id}
          data-set-active={armorSetProgress.active ? 'true' : 'false'}
          className={`mb-2 border px-2 py-1.5 text-[10px] ${
            armorSetProgress.active
              ? 'border-[#f2b749] bg-[#2a1f09]/95'
              : 'border-[#2c436b] bg-[#0b1528]/95'
          }`}
        >
          <div className="mb-1 flex items-center justify-between font-bold">
            <span
              style={{
                color: armorSetProgress.active
                  ? '#fde68a'
                  : armorSetProgress.setDef.accentHex ?? '#93c5fd',
              }}
            >
              ✦ {armorSetProgress.setDef.name} ({armorSetProgress.equippedCount}/
              {armorSetProgress.requiredPieces})
            </span>
            {armorSetProgress.active && (
              <span className="border border-[#10b981] bg-[#064e3b] px-1 font-mono text-[8.5px] font-extrabold text-[#6ee7b7]">
                AKTİF
              </span>
            )}
          </div>
          <div className="mb-1.5 space-y-0.5 text-[9.5px]">
            {armorSetProgress.pieces.map((piece) => (
              <div
                key={piece.itemId}
                className={`flex items-center gap-1.5 ${
                  piece.equipped ? 'font-semibold text-[#e2f8ef]' : 'text-[#6c82a3]'
                }`}
              >
                <span className={piece.equipped ? 'text-[#34d399]' : 'text-[#475d7d]'}>
                  {piece.equipped ? '✓' : '○'}
                </span>
                <span>{piece.name}</span>
              </div>
            ))}
          </div>
          <div
            className={`border-t pt-1 text-[9.5px] leading-snug ${
              armorSetProgress.active
                ? 'border-[#f2b749]/40 font-bold text-[#fde68a]'
                : 'border-[#243656] text-[#8ba4c7]'
            }`}
          >
            Set Bonusu ({armorSetProgress.requiredPieces}/{armorSetProgress.requiredPieces}):{' '}
            {armorSetProgress.setDef.description}
          </div>
        </div>
      )}

      {/* v2.7.0 Tinkerer's Workshop Combinable Badge */}
      {combinableAccessory && (
        <div
          data-testid="tooltip-combinable-badge"
          className="mb-2 border border-[#f59e0b]/70 bg-[#2d1d08]/95 px-2 py-1 text-[10px] font-bold text-[#fde68a]"
        >
          ⚒ Birleştirme Tezgâhında Birleştirilebilir
        </div>
      )}

      {/* v4.4.0 Biome Dungeon Relic / Key Provenance Badge */}
      {dungeonRelicSourceName && (
        <div
          data-testid="tooltip-dungeon-relic-badge"
          className="mb-2 border border-[#c084fc]/75 bg-[#24133d]/95 px-2 py-1 text-[10px] font-bold text-[#f3e8ff]"
        >
          🏛 Zindan Kalıntısı · {dungeonRelicSourceName} (Üretilemez)
        </div>
      )}
      {dungeonKeyTargetName && (
        <div
          data-testid="tooltip-dungeon-key-badge"
          className="mb-2 border border-[#38bdf8]/75 bg-[#0b233a]/95 px-2 py-1 text-[10px] font-bold text-[#bae6fd]"
        >
          🗝 Zindan Anahtarı · {dungeonKeyTargetName} Mührünü Açar
        </div>
      )}

      {/* Equipped comparison diff */}
      {comparisonLines && comparisonLines.length > 0 && (
        <div className="mb-2 border border-[#293d61] bg-[#091223] px-2 py-1 text-[10px]">
          <div className="mb-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#8ba5c9]">
            Kuşanılı ile Karşılaştırma
          </div>
          <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono">
            {comparisonLines.map((line) => (
              <span
                key={line.label}
                className={line.positive ? 'text-[#4ade80]' : 'text-[#f87171]'}
              >
                {line.label}: {line.diffText}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Purple Enchant Block */}
      {enchant && (
        <div className="mb-2 border border-[#a855f7]/65 bg-[#24133a]/90 px-2 py-1 text-[10px]">
          <div className="font-bold text-[#e9d5ff]">✦ Efsun: {enchant.name}</div>
          <div className="text-[#d8b4fe]">{enchant.summary}</div>
        </div>
      )}

      {/* Socketed Gems Block (0..4 dynamic sockets in v2.9.0) */}
      {(gems.length > 0 || socketable) && (
        <div
          data-testid="tooltip-sockets-block"
          className="mb-2 border border-[#2b3f63] bg-[#0a1324] px-2 py-1 text-[10px]"
        >
          <div className="flex items-center justify-between text-[9.5px] font-bold text-[#9cb3d4]">
            <span>Mücevher Soketleri</span>
            <span className="font-mono text-[#cbd5e1]">
              {gems.length}/{maxGemSlots}
            </span>
          </div>
          {gems.length > 0 ? (
            <div className="mt-1 space-y-0.5">
              {gems.map((gemId, idx) => {
                const gem = getGemById(gemId);
                return (
                  <div key={`${gemId}-${idx}`} className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: gem?.colorHex ?? '#fbbf24' }}
                    />
                    <span className="font-semibold" style={{ color: gem?.colorHex ?? '#fde68a' }}>
                      {gem?.name ?? gemId}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : maxGemSlots === 0 ? (
            <div className="mt-0.5 text-[9.5px] text-[#f59e0b]">
              0 Soket — Demirci&apos;de Yeniden Döverek Soket Açabilirsin
            </div>
          ) : (
            <div className="mt-0.5 text-[9.5px] text-[#6d85aa]">
              {maxGemSlots} boş soket — Mücevher Tezgâhı&apos;nda taş takılabilir
            </div>
          )}
        </div>
      )}

      {/* Description */}
      <p className="text-[10.5px] leading-snug text-[#b7c8e0]">{def.description}</p>

      {/* Footer Contextual Hint */}
      {contextHint && (
        <div className="mt-2 border-t border-[#233452] pt-1.5 font-mono text-[9.5px] text-[#f2b749]">
          {contextHint}
        </div>
      )}
    </div>
  );
}
