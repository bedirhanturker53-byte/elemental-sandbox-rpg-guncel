export type ElementId = 'fire' | 'water' | 'earth' | 'air' | 'frost' | 'lightning' | (string & {});

export type BaseElementId = 'fire' | 'water' | 'earth' | 'air';

export type PlayableElementId = BaseElementId | 'frost' | 'lightning';

export type WorldLayer =
  | 'sky'
  | 'surface'
  | 'underground'
  | 'deep_caverns'
  | 'lava_world';

export type BaseBiomeId =
  | 'starter_forest'
  | 'fire_volcanic'
  | 'water_coast'
  | 'earth_highlands'
  | 'air_sky';

export type BiomeId =
  | BaseBiomeId
  | 'frost_glacier'
  | 'storm_peaks'
  | 'void_rift'
  | 'crimson_ruins';

export type TeleportTargetKey = BaseBiomeId | 'lava_world';

export type ExtendedTeleportTargetKey =
  | TeleportTargetKey
  | 'frost_glacier'
  | 'frost_sanctum'
  | 'storm_peaks'
  | 'storm_spire'
  | 'void_rift'
  | 'crimson_ruins';

export type WorldSize = 'small' | 'medium' | 'large';

export interface ElementDefinition {
  readonly id: ElementId;
  readonly name: string;
  readonly colorHex: string;
  readonly accentHex: string;
  readonly description: string;
}

export interface BiomeDefinition {
  readonly id: BiomeId;
  readonly numericId: number;
  readonly name: string;
  readonly dominantElement: PlayableElementId;
  readonly colorHex: string;
  readonly accentHex: string;
  readonly description: string;
}

export interface BlockDefinition {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly solid: boolean;
  readonly transparent: boolean;
  readonly hardness: number; // < 0 means unbreakable (e.g. Bedrock)
  readonly lightEmission: number; // 0..15
  readonly colorHex: string;
  readonly assetKey: string | null;
  readonly dropItemId: string | null;
  readonly dropCount: number;
  readonly layerTag?: WorldLayer;
  readonly elementTag?: PlayableElementId;
  readonly stationType?: StationType;
  readonly stationLevel?: number;
  readonly isDoor?: boolean;
  readonly isPlatform?: boolean;
  readonly isClimbable?: boolean;
  readonly slippery?: boolean;
  readonly housingRole?: 'table' | 'chair' | 'light';
  /** Minimum numeric pickaxe power (%) required to mine this block (v2.6.0). 999 = unmineable locked gate/door. */
  readonly requiredPickaxePower?: number;
  /** Multi-tile foreground width in tiles (v3.0.2). Default 1. Stored at bottom-left anchor tile. */
  readonly footprintWidth?: number;
  /** Multi-tile foreground height in tiles (v3.0.2). Default 1. Stored at bottom-left anchor tile. */
  readonly footprintHeight?: number;
  /** Surface support rule required for placement & cascade support (v3.6.0). Default 'floor' for multi-tile stations/turrets. */
  readonly placementSupport?: BlockPlacementSupport;
}

export type BlockPlacementSupport =
  | 'floor'
  | 'ceiling'
  | 'wall_or_floor'
  | 'ceiling_or_wall';

export type TurretTypeId = 'turret_arrow' | 'turret_flame' | 'turret_storm';

export interface TurretStateEntry {
  readonly enabled: boolean;
}

export type DisplayStandType = 'mannequin' | 'weapon_rack';

export interface DisplayStandData {
  readonly type: DisplayStandType;
  readonly items: ReadonlyArray<InventorySlot | null>;
}

export type NpcHappinessTier = 'very_happy' | 'happy' | 'neutral' | 'unhappy';

export interface NpcHappinessEvaluation {
  readonly score: number;
  readonly tier: NpcHappinessTier;
  readonly tierLabel: string;
  readonly emoji: string;
  readonly priceMultiplier: number;
  readonly sellMultiplier: number;
  readonly unlocksBonusOffer: boolean;
  readonly currentBiomeId: BiomeId;
  readonly nearbyNpcCount: number;
  readonly isHoused: boolean;
  readonly reasonSummary: string;
}

export interface WallDefinition {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly colorHex: string;
  readonly assetKey: string | null;
  readonly dropItemId: string | null;
  readonly dropCount: number;
  readonly layerTag?: WorldLayer;
}

export interface TileCoord {
  readonly x: number;
  readonly y: number;
}

export interface LayerBounds {
  readonly startY: number;
  readonly endY: number; // exclusive
}

export interface LayerBlockStats {
  readonly layer: WorldLayer;
  readonly startY: number;
  readonly endY: number;
  readonly solidBlocks: number;
  readonly emptyBlocks: number;
  readonly totalBlocks: number;
}

export interface GameTimeState {
  readonly day: number;
  readonly minuteOfDay: number; // 0..1439
  readonly isNight: boolean;
  readonly ambientSkyFactor: number; // 0.22..1.0
  readonly timePaused: boolean;
}

export interface WorldPlayableBounds {
  readonly innerMinX: number;
  readonly innerMaxX: number;
}

export interface WorldMetadata {
  readonly seed: number;
  readonly generatorVersion: number;
  readonly worldGenVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  readonly size: WorldSize;
  readonly width: number;
  readonly height: number;
  readonly generationTimeMs: number;
  readonly lightingTimeMs: number;
  readonly memoryBytes: number;
  readonly memoryMB: number;
}

export interface UndergroundCabinData {
  readonly id: string;
  readonly centerX: number;
  readonly centerY: number;
  readonly chestX: number;
  readonly chestY: number;
  readonly bounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
  };
  readonly layer: WorldLayer;
}

export interface WorldGenerationStats {
  readonly totalTiles: number;
  readonly totalSolid: number;
  readonly totalEmpty: number;
  readonly layers: Readonly<Record<WorldLayer, LayerBlockStats>>;
  readonly elementCounts: Readonly<Record<BaseElementId, number>>;
  readonly biomeCounts: Readonly<Record<BiomeId, number>>;
}

export interface WorldGenerationResult {
  readonly metadata: WorldMetadata;
  readonly stats: WorldGenerationStats;
  readonly spawnTile: TileCoord;
  readonly teleportTargets: Readonly<Record<TeleportTargetKey, TileCoord>>;
  readonly undergroundCabins?: readonly UndergroundCabinData[];
  readonly skyChests?: readonly TileCoord[];
  readonly worldPlayableBounds?: WorldPlayableBounds;
  readonly checksum: string;
}

export interface DeterminismCheckResult {
  readonly seed: number;
  readonly size: WorldSize;
  readonly expectedChecksum: string;
  readonly actualChecksum: string;
  readonly passed: boolean;
  readonly verifyTimeMs: number;
}

export type BlockLayer = 'fg' | 'bg';

export interface PlacementSelection {
  readonly id: string;
  readonly label: string;
  readonly layer: BlockLayer;
  readonly blockId: number;
  readonly colorHex: string;
  readonly hint?: string;
}

export type Rarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export type ItemCategory =
  | 'material'
  | 'processed'
  | 'weapon'
  | 'armor'
  | 'accessory'
  | 'consumable'
  | 'block'
  | 'station'
  | 'quest'
  | 'other';

export type StorageItemRole = 'backpack' | 'ore_bag' | 'herb_bag' | 'linked_chest';

export type ArmorSlotType =
  | 'helmet'
  | 'chest'
  | 'legs'
  | 'ring'
  | 'necklace'
  | 'trinket'
  | 'pet'
  | 'mount'
  | 'backpack'
  | 'ore_bag'
  | 'herb_bag';

export type EquipmentSlotKey =
  | 'helmet'
  | 'chest'
  | 'legs'
  | 'ring1'
  | 'ring2'
  | 'necklace'
  | 'trinket'
  | 'pet'
  | 'mount'
  | 'offhand'
  | 'backpack'
  | 'oreBag'
  | 'herbBag';

export type PetId =
  | 'pet_ember_wisp'
  | 'pet_frost_sprite'
  | 'pet_forest_owl'
  | 'pet_crystal_beetle'
  | 'pet_ancient_lantern';

export type MountId =
  | 'mount_forest_stag'
  | 'mount_ember_hound'
  | 'mount_frost_wolf'
  | 'mount_cloud_glider';

export interface CompanionHudSummary {
  readonly petItemId: PetId | null;
  readonly petName: string | null;
  readonly petLightRadiusTiles: number;
  readonly petAccentHex: string | null;
  readonly mountItemId: MountId | null;
  readonly mountName: string | null;
  readonly isMounted: boolean;
  readonly flightFuelSec: number;
  readonly flightFuelMaxSec: number;
}

export interface ItemStats {
  readonly defense?: number;
  readonly elementalDamage?: number;
  readonly maxHealth?: number;
  readonly maxMana?: number;
  readonly moveSpeed?: number;
  readonly critChance?: number;
  readonly agility?: number;
  readonly allDamageBonusPct?: number;
  readonly resistances?: ElementResistances;
}

export interface EquipmentSummaryStats {
  readonly defense: number;
  readonly elementalDamage: number;
  readonly maxHealth: number;
  readonly moveSpeed: number;
}

export type WeaponType =
  | 'sword'
  | 'spear'
  | 'bow'
  | 'staff'
  | 'shield'
  | 'dagger'
  | 'greatsword'
  | 'warhammer'
  | 'crossbow'
  | 'spellbook'
  | 'boomerang'
  | 'yoyo'
  | 'summon';

export type WeaponSubtype = 'boomerang' | 'yoyo' | 'summon';

export type AmmoType = 'arrow';

export type MinionTypeId = 'slime' | 'ember_imp' | 'storm_raven';

export interface BoomerangSpec {
  readonly maxRangePx: number;
  readonly throwSpeedPxPerSec: number;
  readonly returnSpeedPxPerSec: number;
  readonly returnDamageMultiplier: number;
  readonly pierceOnReturn: boolean;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
}

export interface YoyoSpec {
  readonly tetherRangePx: number;
  readonly maxDurationSec: number;
  readonly hitIntervalSec: number;
  readonly followSpring: number;
  readonly stringColorHex: string;
  readonly glowColorHex: string;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
}

export interface SummonSpec {
  readonly minionType: MinionTypeId;
  readonly minionName: string;
  readonly manaCost: number;
  readonly attackDamage: number;
  readonly attackCooldownMs: number;
  readonly element?: PlayableElementId;
  readonly accentHex: string;
}

export interface ArrowAmmoSpec {
  readonly bonusDamage: number;
  readonly speedMultiplier: number;
  readonly pierceCount: number;
  readonly element?: PlayableElementId;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
  readonly chainLightningCount?: number;
  readonly chainLightningRadiusPx?: number;
  readonly chainDamageRatio?: number;
  readonly effectLabel: string;
  readonly accentHex: string;
}

export interface ActiveArrowHudSummary {
  readonly itemId: string;
  readonly itemName: string;
  readonly count: number;
  readonly iconKey: string;
  readonly accentHex: string;
  readonly effectLabel: string;
}

export type AttackType = 'normal' | 'special';

export type MagicWeaponRole = 'catalyst' | 'grimoire';

export interface CatalystProfile {
  readonly element: PlayableElementId | 'all';
  readonly elementSpellDamageBonus: number;
  readonly allSpellDamageBonus: number;
  readonly manaCostReduction: number;
  readonly cooldownReduction: number;
}

export interface GrimoireProfile {
  readonly boundSpellId: string;
  readonly manaCostMultiplier: number;
  readonly cooldownMultiplier: number;
  readonly damageMultiplier: number;
}

export interface ActiveCatalystHudSummary {
  readonly itemId: string;
  readonly itemName: string;
  readonly element: PlayableElementId | 'all';
  readonly elementSpellDamageBonusPct: number;
  readonly allSpellDamageBonusPct: number;
  readonly manaCostReductionPct: number;
  readonly cooldownReductionPct: number;
}

export interface ActiveGrimoireHudSummary {
  readonly itemId: string;
  readonly itemName: string;
  readonly boundSpellId: string;
  readonly boundSpellName: string;
  readonly element: PlayableElementId;
  readonly effectiveManaCost: number;
  readonly effectiveCooldownMs: number;
  readonly cooldownRemainingMs: number;
  readonly damageMultiplier: number;
}

export interface ItemData {
  readonly id: string;
  readonly name: string;
  readonly category: ItemCategory;
  readonly subCategory?: string;
  readonly element?: PlayableElementId;
  readonly baseRarity: Rarity;
  readonly stackLimit: number;
  readonly placeableBlockId?: number;
  readonly placeableWallId?: number;
  readonly miningPower?: number;
  /** Terraria-style numeric pickaxe power percentage (35..110) for tier gating (v2.6.0). */
  readonly pickaxePower?: number;
  readonly miningSpeedMultiplier?: number;
  readonly armorSlot?: ArmorSlotType;
  readonly armorSetId?: string;
  readonly weaponType?: WeaponType;
  /** v3.4.0 weapon subtype for Terraria-style weapon classes (boomerang / yoyo / summon). */
  readonly weaponSubtype?: WeaponSubtype;
  readonly ammoType?: AmmoType;
  readonly boomerangSpec?: BoomerangSpec;
  readonly yoyoSpec?: YoyoSpec;
  readonly summonSpec?: SummonSpec;
  readonly arrowSpec?: ArrowAmmoSpec;
  /** v3.0.0 explicit magic gear role distinguishing Staff Catalyst vs Grimoire Spellbook. */
  readonly magicRole?: MagicWeaponRole;
  readonly catalystProfile?: CatalystProfile;
  readonly grimoireProfile?: GrimoireProfile;
  readonly baseDamage?: number;
  readonly attackCooldownMs?: number;
  readonly specialCooldownMs?: number;
  readonly rangeTiles?: number;
  readonly specialManaCost?: number;
  readonly lifestealOnHit?: number;
  readonly summonBossId?: string;
  readonly eventSummonKind?: 'blood_moon' | 'elemental_invasion' | 'meteor';
  readonly unlocksRecipeId?: string;
  readonly unlocksRecipeIds?: readonly string[];
  readonly baseValueCopper?: number;
  readonly toolRole?:
    | 'pickaxe'
    | 'hoe'
    | 'watering_can'
    | 'fishing_rod'
    | 'axe'
    | 'grappling_hook'
    | 'bucket'
    | 'wire_wrench'
    | 'wire_cutter';
  readonly bucketContents?: BucketContents;
  readonly axePower?: number;
  readonly woodChopSpeedMultiplier?: number;
  readonly fishingPower?: number;
  readonly isFishingBait?: boolean;
  readonly summonAnimalType?: AnimalTypeId;
  readonly seedCropId?: CropId;
  readonly isMeal?: boolean;
  readonly mealHealHp?: number;
  readonly mealDurationMs?: number;
  readonly mealBuff?: MealBuffStats;
  readonly stats?: ItemStats;
  /** v2.7.0 Terraria-style gameplay-changing passive/active accessory abilities. */
  readonly accessoryAbilities?: AccessoryAbilitySpec;
  /** Marks base/intermediate accessories that can be combined at the Tinkerer's Workshop. */
  readonly isCombinableAccessory?: boolean;
  /** v3.7.1 storage bag role (backpack / ore pouch / herb pouch / dimensional linked chest bag). */
  readonly storageRole?: StorageItemRole;
  /** v3.7.1 bonus Main Inventory slots granted while equipped in the backpack slot (+10 / +20 / +30). */
  readonly backpackBonusSlots?: number;
  /** v3.7.1 dedicated slot count for specialty pouches (default 18). */
  readonly pouchCapacity?: number;
  /** v4.4.0 marks non-craftable Biome Dungeon relic items with their source dungeon ID. */
  readonly dungeonRelicSourceId?: BiomeDungeonId;
  /** v4.4.0 marks Biome Dungeon key items with the dungeon ID they unlock. */
  readonly dungeonKeyTargetId?: BiomeDungeonId;
  /** v4.5.0 passive defense bonus granted while actively held in the hotbar (e.g. spear_phalanx_bastion). */
  readonly heldDefenseBonus?: number;
  readonly iconKey: string;
  readonly description: string;
}

export interface AccessoryAbilitySpec {
  readonly canDoubleJump?: boolean;
  readonly canSprint?: boolean;
  readonly sprintSpeedMultiplier?: number;
  readonly fallDamageImmune?: boolean;
  readonly fallDamageReductionRatio?: number;
  readonly jumpBoostRatio?: number;
  readonly canGlide?: boolean;
  readonly canWallClimb?: boolean;
  readonly knockbackImmune?: boolean;
  readonly oreSenseRadiusTiles?: number;
  readonly magnetRadiusMultiplier?: number;
  readonly bonusMagnetRadiusTiles?: number;
  readonly hpRegenPerSec?: number;
  readonly manaRegenMultiplier?: number;
  readonly lavaDamageMultiplier?: number;
  readonly fireDamageReductionRatio?: number;
  readonly damageReductionRatio?: number;
  readonly dashCooldownReductionRatio?: number;
  readonly manaCostReductionRatio?: number;
  readonly magicDamageBonusRatio?: number;
  readonly physicalDamageBonusRatio?: number;
  readonly bonusMaxMinionSlots?: number;
  readonly armorPenetration?: number;
  readonly copperDropBonusRatio?: number;
  readonly nightOrUndergroundDamageRatio?: number;
  readonly nightOrUndergroundCritBonus?: number;
  readonly meleeInflictsBurn?: boolean;
  readonly caveLightBonusTiles?: number;
  readonly helmetLightRadiusTiles?: number;
  readonly miningSpeedBonusRatio?: number;
  readonly crimsonAura?: boolean;
  // v4.3.0 Deep Abyss accessory abilities
  readonly etherDamageReductionRatio?: number;
  readonly periodicHealPulseHp?: number;
  readonly periodicHealPulseSec?: number;
  // v4.4.0 Biome Dungeon relic accessory abilities
  readonly meleeReflectFrostRatio?: number;
  readonly swimSpeedBonusRatio?: number;
  readonly unlimitedBreath?: boolean;
  readonly meleeDamageBonusRatio?: number;
  readonly critDamageBonusRatio?: number;
  // v4.5.0 Signature Drop accessory abilities
  readonly meleeReflectThornsRatio?: number;
  readonly inWaterHpRegenPerSec?: number;
  readonly onKillMagmaSpark?: boolean;
}

export interface AccessoryAbilities {
  readonly canDoubleJump: boolean;
  readonly canSprint: boolean;
  readonly sprintSpeedMultiplier: number;
  readonly fallDamageImmune: boolean;
  readonly fallDamageReductionRatio: number;
  readonly jumpBoostRatio: number;
  readonly canGlide: boolean;
  readonly canWallClimb: boolean;
  readonly knockbackImmune: boolean;
  readonly oreSenseRadiusTiles: number;
  readonly magnetRadiusMultiplier: number;
  readonly bonusMagnetRadiusTiles: number;
  readonly hpRegenPerSec: number;
  readonly manaRegenMultiplier: number;
  readonly lavaDamageMultiplier: number;
  readonly fireDamageReductionRatio: number;
  readonly damageReductionRatio: number;
  readonly dashCooldownReductionRatio: number;
  readonly manaCostReductionRatio: number;
  readonly magicDamageBonusRatio: number;
  readonly physicalDamageBonusRatio: number;
  readonly bonusMaxMinionSlots: number;
  readonly armorPenetration: number;
  readonly copperDropBonusRatio: number;
  readonly nightOrUndergroundDamageRatio: number;
  readonly nightOrUndergroundCritBonus: number;
  readonly meleeInflictsBurn: boolean;
  readonly caveLightBonusTiles: number;
  readonly helmetLightRadiusTiles: number;
  readonly miningSpeedBonusRatio: number;
  readonly crimsonAura: boolean;
  // v4.3.0 Deep Abyss accessory abilities
  readonly etherDamageReductionRatio: number;
  readonly periodicHealPulseHp: number;
  readonly periodicHealPulseSec: number;
  // v4.4.0 Biome Dungeon relic accessory abilities
  readonly meleeReflectFrostRatio: number;
  readonly swimSpeedBonusRatio: number;
  readonly unlimitedBreath: boolean;
  readonly meleeDamageBonusRatio: number;
  readonly critDamageBonusRatio: number;
  // v4.5.0 Signature Drop accessory abilities
  readonly meleeReflectThornsRatio: number;
  readonly inWaterHpRegenPerSec: number;
  readonly onKillMagmaSpark: boolean;
}

export type BucketContents = 'empty' | 'water' | 'lava';

export type EnchantId =
  | 'vampiric'
  | 'blazing_edge'
  | 'tidal_grip'
  | 'gale_strike'
  | 'wind_step'
  | 'stone_ward';

export type EnchantTargetKind = 'weapon' | 'armor_or_accessory';

export interface EnchantIngredientCost {
  readonly itemId: string;
  readonly count: number;
}

export interface EnchantDefinition {
  readonly id: EnchantId;
  readonly name: string;
  readonly targetKind: EnchantTargetKind;
  readonly accentHex: string;
  readonly summary: string;
  readonly description: string;
  readonly copperCost: number;
  readonly ingredients: readonly EnchantIngredientCost[];
  readonly weaponDamageBonusRatio?: number;
  readonly attackCooldownMultiplier?: number;
  readonly vampiricHealHp?: number;
  readonly vampiricCooldownMs?: number;
  readonly applyStatusIds?: readonly StatusEffectId[];
  readonly moveSpeedBonusRatio?: number;
  readonly dashCooldownReductionRatio?: number;
  readonly defenseBonus?: number;
  readonly allElementResistanceBonus?: number;
}

export type GemId =
  | 'fire_ruby'
  | 'water_sapphire'
  | 'earth_emerald'
  | 'air_topaz'
  | 'frost_diamond'
  | 'lightning_citrine';

export interface GemWeaponBonus {
  readonly elementalDamage?: number;
  readonly criticalChance?: number;
  readonly attackSpeedBonus?: number;
}

export interface GemArmorBonus {
  readonly defense?: number;
  readonly maxHealth?: number;
  readonly maxMana?: number;
  readonly moveSpeed?: number;
  readonly criticalChance?: number;
  readonly resistance?: number;
}

export interface GemDefinition {
  readonly id: GemId;
  readonly name: string;
  readonly element: PlayableElementId;
  readonly colorHex: string;
  readonly colorNum: number;
  readonly iconKey: string;
  readonly rarity: Rarity;
  readonly weaponBonus: GemWeaponBonus;
  readonly armorBonus: GemArmorBonus;
  readonly description: string;
}

export type ForgeTab = 'gems' | 'upgrade';

export type QualityTier = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type MaterialPurity = 'standard' | 'pure' | 'flawless';

export type PurityPreference = 'standard_first' | 'pure_first';

export interface InventorySlot {
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
  readonly rolledRarity?: Rarity;
  readonly purity?: MaterialPurity;
  readonly upgradeLevel: number;
  readonly enchantId?: EnchantId;
  readonly socketedGems?: readonly GemId[];
}

export interface HotbarSnapshot {
  readonly slots: ReadonlyArray<InventorySlot | null>;
  readonly selectedIndex: number;
}

export interface EquipmentState {
  readonly helmet: InventorySlot | null;
  readonly chest: InventorySlot | null;
  readonly legs: InventorySlot | null;
  readonly ring1: InventorySlot | null;
  readonly ring2: InventorySlot | null;
  readonly necklace: InventorySlot | null;
  readonly trinket: InventorySlot | null;
  readonly pet?: InventorySlot | null;
  readonly mount?: InventorySlot | null;
  readonly offhand?: InventorySlot | null;
  readonly backpack?: InventorySlot | null;
  readonly oreBag?: InventorySlot | null;
  readonly herbBag?: InventorySlot | null;
}

export type ChestTier = 1 | 2 | 3 | 4 | 5;

export interface ChestData {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly tier: ChestTier;
  readonly name: string;
  readonly capacity: number;
  readonly slots: ReadonlyArray<InventorySlot | null>;
}

export interface InventorySnapshot {
  readonly hotbar: ReadonlyArray<InventorySlot | null>;
  readonly selectedIndex: number;
  readonly main: ReadonlyArray<InventorySlot | null>;
  readonly mainCapacity?: number;
  readonly ammoSlots: ReadonlyArray<InventorySlot | null>;
  readonly oreBagSlots?: ReadonlyArray<InventorySlot | null>;
  readonly herbBagSlots?: ReadonlyArray<InventorySlot | null>;
  readonly oreBagAutoPickup?: boolean;
  readonly herbBagAutoPickup?: boolean;
  readonly linkedChestPos?: TileCoord | null;
  readonly equipment: EquipmentState;
  readonly activeChest: ChestData | null;
  readonly trashSlot?: InventorySlot | null;
}

export type SlotRef =
  | { readonly container: 'hotbar' | 'main' | 'ammo' | 'oreBag' | 'herbBag'; readonly index: number }
  | { readonly container: 'equipment'; readonly slotKey: EquipmentSlotKey }
  | { readonly container: 'chest'; readonly chestKey: string; readonly index: number };

export type DifficultyId = 'normal' | 'expert' | 'master' | 'hardcore';

export type GameDifficulty = DifficultyId;

export interface SaveMetadata {
  readonly saveSchemaVersion: number;
  readonly generatorVersion: number;
  readonly worldGenVersion?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  readonly worldSeed: number;
  readonly worldSize: WorldSize;
  readonly worldName?: string;
  readonly difficulty: GameDifficulty;
  readonly gameVersion: string;
  readonly savedAtIso: string;
  readonly devToolsUsed?: boolean;
  readonly dungeonVersion?: 1 | 2 | 3 | 4 | 5;
}

export interface BlockDeltaOp {
  readonly lx: number;
  readonly ly: number;
  readonly layer: BlockLayer;
  readonly blockId: number;
  readonly liquidLevel?: number;
}

export type ChunkDeltaEntry =
  | {
      readonly cx: number;
      readonly cy: number;
      readonly mode: 'delta';
      readonly changes: readonly BlockDeltaOp[];
    }
  | {
      readonly cx: number;
      readonly cy: number;
      readonly mode: 'override_raw';
      readonly fg: readonly number[];
      readonly bg: readonly number[];
      readonly liquid?: readonly number[];
    }
  | {
      readonly cx: number;
      readonly cy: number;
      readonly mode: 'override_rle';
      readonly fgRle: readonly number[];
      readonly bgRle: readonly number[];
      readonly liquidRle?: readonly number[];
    };

export interface SaveData {
  readonly id: string;
  readonly metadata: SaveMetadata;
  readonly gameTime: {
    readonly day: number;
    readonly minuteOfDay: number;
    readonly timePaused: boolean;
  };
  readonly player: {
    readonly x: number;
    readonly y: number;
    readonly facing: 'left' | 'right';
    readonly level?: number;
    readonly xp?: number;
    readonly unspentStatPoints?: number;
    readonly baseStats?: CharacterBaseStats;
    readonly hp?: number;
    readonly mana?: number;
    readonly activeSpells?: readonly (string | null)[];
    readonly unlockedSpellIds?: readonly string[];
    readonly wallet?: WalletData;
  };
  readonly inventory: {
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
  };
  readonly chests: readonly ChestData[];
  readonly worldDelta: readonly ChunkDeltaEntry[];
  readonly progression: {
    readonly discoveredBiomes: readonly BiomeId[];
    readonly discoveredRegions: number;
    readonly unlockedRecipeIds?: readonly string[];
    readonly favoriteRecipeIds?: readonly string[];
    readonly trackedRecipeIds?: readonly string[];
    readonly useNearbyChests?: boolean;
    readonly purityPreference?: PurityPreference;
    readonly defeatedBossIds?: readonly string[];
    readonly worldFlags?: readonly string[];
  };
  readonly exploration?: ExplorationSaveData;
  readonly dungeons?: DungeonSaveData;
  readonly npcs?: NpcSaveData;
  readonly quests?: QuestSaveData;
  readonly worldEvents?: WorldEventSaveData;
  readonly lifeSystems?: LifeSystemsSaveData;
  readonly collection?: CollectionSaveData;
  readonly playerShop?: PlayerShopState | null;
  readonly weather?: WeatherSaveData;
  readonly wiring?: WiringSaveData;
  readonly tutorial?: TutorialState;
  readonly turretStates?: Readonly<Record<string, TurretStateEntry>>;
  readonly displayStands?: Readonly<Record<string, DisplayStandData>>;
  readonly lastDeathPos?: LastDeathPos | null;
  readonly achievements?: AchievementsSaveData;
  readonly weatherState?: WeatherState;
  readonly activeFoodBuffs?: readonly ActiveMealBuff[];
  readonly outerRealmsUnlocked?: boolean;
  readonly worldPlayableBounds?: WorldPlayableBounds;
  readonly dungeonProgress?: BiomeDungeonProgressSaveData;
}

export interface LastDeathPos {
  readonly x: number;
  readonly y: number;
  readonly day: number;
}

export type SaveStorageStatus = 'unknown' | 'persisted' | 'best_effort' | 'unsupported';

export interface SaveOperationFeedback {
  readonly status: 'idle' | 'success' | 'error';
  readonly message: string;
  readonly timestamp: number;
}

// Phase 3.4 Crafting Types
export type RecipeUnlockType =
  | 'starter'
  | 'material_discovery'
  | 'boss_reward'
  | 'exploration'
  | 'npc';

export type RecipeStatus = 'locked' | 'learned' | 'unavailable' | 'craftable';

export type StationType =
  | 'workbench'
  | 'furnace'
  | 'anvil'
  | 'elemental_forge'
  | 'alchemy_table'
  | 'loom'
  | 'campfire'
  | 'mechanical_workbench'
  | 'jewelcrafting_table'
  | 'ancient_forge'
  | 'tinkerer_workbench';

export interface StationRequirement {
  readonly type: StationType;
  readonly minLevel: number;
}

export interface RecipeIngredient {
  readonly itemId: string;
  readonly count: number;
  /** Optional list of interchangeable item IDs (e.g., WOOD_GROUP_ITEM_IDS) that satisfy this ingredient (v2.6.0). */
  readonly acceptedItemIds?: readonly string[];
  /** Optional display label override for grouped ingredients (e.g., "Odun (Herhangi)"). */
  readonly labelOverride?: string;
}

export interface RecipeData {
  readonly id: string;
  readonly outputItemId: string;
  readonly outputCount: number;
  readonly outputRarity?: Rarity;
  readonly category: ItemCategory;
  readonly ingredients: readonly RecipeIngredient[];
  readonly requiredStation: StationRequirement | null;
  readonly alternativeStations?: readonly StationRequirement[];
  readonly unlockType: RecipeUnlockType;
  readonly unlockTriggerItemId?: string;
  readonly unlockRequirementId?: string;
  readonly unlockHint?: string;
}

export interface CraftingStateData {
  readonly unlockedRecipeIds: readonly string[];
  readonly favoriteRecipeIds: readonly string[];
  readonly trackedRecipeIds: readonly string[];
  readonly useNearbyChests: boolean;
  readonly purityPreference?: PurityPreference;
}

export type NearbyStationsMap = Readonly<Partial<Record<StationType, number>>>;

export interface CraftingIngredientView {
  readonly itemId: string;
  readonly required: number;
  readonly available: number;
  readonly acceptedItemIds?: readonly string[];
  readonly labelOverride?: string;
}

export interface CraftingRecipeView {
  readonly recipe: RecipeData;
  readonly status: RecipeStatus;
  readonly maxCraftable: number;
  readonly isFavorite: boolean;
  readonly isTracked: boolean;
  readonly ingredients: readonly CraftingIngredientView[];
}

export interface TrackedRecipeSummary {
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly outputCount: number;
  readonly status: RecipeStatus;
  readonly ingredients: readonly CraftingIngredientView[];
}

export interface CraftingSnapshot {
  readonly nearbyStations: NearbyStationsMap;
  readonly useNearbyChests: boolean;
  readonly purityPreference: PurityPreference;
  readonly nearbyChestCount: number;
  readonly recipes: readonly CraftingRecipeView[];
  readonly trackedRecipes: readonly TrackedRecipeSummary[];
  readonly unlockedCount: number;
  readonly totalCount: number;
}

// Phase 4.1 Character Stats, Armor Sets & Combat Types
export type CharacterStatKey =
  | 'strength'
  | 'agility'
  | 'intelligence'
  | 'vitality'
  | 'endurance';

export interface CharacterBaseStats {
  readonly strength: number;
  readonly agility: number;
  readonly intelligence: number;
  readonly vitality: number;
  readonly endurance: number;
}

export interface ArmorSetElementDamageBonus {
  readonly element: PlayableElementId;
  readonly pct: number;
}

export interface ArmorSetDefinition {
  readonly id: string;
  readonly name: string;
  readonly requiredPieces: number;
  readonly itemIds: readonly string[];
  readonly bonusDefense: number;
  readonly bonusMaxHealth: number;
  readonly bonusMaxMana: number;
  readonly bonusMoveSpeedPct?: number;
  readonly bonusCritChancePct?: number;
  readonly bonusCritDamagePct?: number;
  readonly bonusAllDamagePct?: number;
  readonly bonusPhysicalDamagePct?: number;
  readonly bonusMagicDamagePct?: number;
  readonly bonusHpRegenPerSec?: number;
  readonly bonusElementDamage?: ArmorSetElementDamageBonus;
  readonly bonusManaCostReductionPct?: number;
  readonly bonusKnockbackResistPct?: number;
  readonly burnImmune?: boolean;
  readonly bonusEtherLavaResistPct?: number;
  readonly bonusMaxMinionSlots?: number;
  readonly accentHex?: string;
  readonly description: string;
}

export interface ActiveArmorSetBonus {
  readonly setId: string;
  readonly name: string;
  readonly equippedCount: number;
  readonly requiredPieces: number;
  readonly active: boolean;
  readonly bonusDefense: number;
  readonly bonusMaxHealth: number;
  readonly bonusMaxMana: number;
  readonly bonusMoveSpeedPct: number;
  readonly bonusCritChancePct: number;
  readonly bonusCritDamagePct?: number;
  readonly bonusAllDamagePct: number;
  readonly bonusPhysicalDamagePct?: number;
  readonly bonusMagicDamagePct: number;
  readonly bonusHpRegenPerSec?: number;
  readonly bonusElementDamage?: ArmorSetElementDamageBonus;
  readonly bonusManaCostReductionPct: number;
  readonly bonusKnockbackResistPct: number;
  readonly burnImmune: boolean;
  readonly bonusEtherLavaResistPct?: number;
  readonly bonusMaxMinionSlots: number;
  readonly accentHex: string;
  readonly description: string;
}

export interface DerivedCharacterStats {
  readonly maxHealth: number;
  readonly maxMana: number;
  readonly physicalDamageBonus: number;
  readonly rangedDamageBonus: number;
  readonly magicDamageBonus: number;
  readonly defense: number;
  readonly critChance: number;
  readonly moveSpeedMultiplier: number;
  readonly dashCooldownMs: number;
  readonly equipmentDefense: number;
  readonly equipmentMaxHealth: number;
  readonly equipmentMaxMana: number;
  readonly equipmentElementalDamage: number;
  readonly equipmentMoveSpeedPct: number;
  readonly equipmentAgility: number;
  readonly equipmentAllDamageBonusRatio?: number;
  readonly equipmentResistances: ElementResistances;
  readonly activeSetBonuses: readonly ActiveArmorSetBonus[];
  readonly setAllDamageBonusRatio: number;
  readonly setPhysicalDamageBonusRatio?: number;
  readonly setMagicDamageBonusRatio?: number;
  readonly setCritDamageBonusRatio?: number;
  readonly setHpRegenPerSec?: number;
  readonly setElementDamageBonus: Readonly<Partial<Record<PlayableElementId, number>>>;
  readonly setManaCostReductionRatio: number;
  readonly setKnockbackResistRatio: number;
  readonly setBurnImmune: boolean;
  readonly setEtherLavaResistRatio?: number;
  readonly setBonusMaxMinionSlots: number;
  readonly accessoryDamageReductionRatio?: number;
  readonly accessoryDashCooldownReductionRatio?: number;
  readonly accessoryManaCostReductionRatio?: number;
  readonly accessoryMagicDamageBonusRatio?: number;
  readonly accessoryPhysicalDamageBonusRatio?: number;
  readonly accessoryArmorPenetration?: number;
  readonly accessoryBonusMaxMinionSlots?: number;
  // v3.9.0 Boss-Prep Meal buffs
  readonly mealAllDamageBonusRatio?: number;
  readonly mealMagicDamageBonusRatio?: number;
  readonly mealMeleeRangedDamageBonusRatio?: number;
  readonly mealManaRegenPerSec?: number;
}

export interface CharacterProgressionSaveData {
  readonly level: number;
  readonly xp: number;
  readonly unspentStatPoints: number;
  readonly baseStats: CharacterBaseStats;
  readonly hp: number;
  readonly mana: number;
}

// Phase 4.2 + v1.6.0 + v1.8.0 Elemental Spells, Independent Resistance & 10 Status Effects
export type StatusEffectId =
  | 'burning'
  | 'wet'
  | 'stunned'
  | 'knockback'
  | 'slow'
  | 'poisoned'
  | 'shielded'
  | 'chilled'
  | 'frozen'
  | 'shocked';

export interface StatusEffectInstance {
  readonly id: StatusEffectId;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly tickTimerMs: number;
  readonly power: number;
  readonly sourceElement?: ElementId;
  readonly sourceId?: string;
}

export type DamageType = 'physical' | ElementId;

export type ElementReactionId =
  | 'steam_burst'
  | 'flame_vortex'
  | 'mud_lock'
  | 'magma_rupture'
  | 'shatter_freeze'
  | 'thermal_melt'
  | 'electro_chain'
  | 'overload_blast';

export interface ElementReactionResult {
  readonly reactionId: ElementReactionId;
  readonly label: string;
  readonly shortTitle: string;
  readonly bonusDamage: number;
  readonly ignoreDefense: boolean;
  readonly aoeRadiusTiles: number;
  readonly spreadBurningRadiusTiles: number;
  readonly spreadBurningDurationMs: number;
  readonly applyStunDurationMs: number;
  readonly applySlowDurationMs: number;
  readonly applyFrozenDurationMs?: number;
  readonly chainLightningRadiusTiles?: number;
  readonly chainLightningMaxTargets?: number;
  readonly knockbackStrength: number;
  readonly consumeStatus: StatusEffectId | null;
  readonly colorHex: string;
  readonly accentColorNum: number;
  readonly element: PlayableElementId;
}

export interface SpellUnlockCondition {
  readonly starter?: boolean;
  readonly minLevel?: number;
  readonly anyItemIds?: readonly string[];
  readonly anyDefeatedBossIds?: readonly string[];
  readonly anyWorldFlags?: readonly string[];
  readonly anyDiscoveredBiomes?: readonly BiomeId[];
  readonly requiredDiscoveredBiomeAndFlag?: {
    readonly biomeId: BiomeId;
    readonly flag: string;
  };
}

export type SpellEffectType =
  | 'projectile'
  | 'self_shield'
  | 'ground_burst'
  | 'wave'
  | 'ring'
  | 'barrier'
  | 'leap'
  | 'chain'
  | 'sky_strike';

export interface SpellData {
  readonly id: string;
  readonly name: string;
  readonly element: ElementId;
  readonly manaCost: number;
  readonly cooldownMs: number;
  readonly baseDamage: number;
  readonly effectType: SpellEffectType;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
  readonly secondaryStatusEffectId?: StatusEffectId;
  readonly secondaryStatusDurationMs?: number;
  readonly secondaryStatusPower?: number;
  readonly starterUnlocked?: boolean;
  readonly unlockCondition?: SpellUnlockCondition;
  readonly unlockConditionText?: string;
  readonly reactionHint?: string;
  readonly iconKey: string;
  readonly description: string;
}

export type DummyResistanceProfileId = 'normal' | 'fire_resistant' | 'armored' | 'fire_weak';

export type ElementResistances = Readonly<Partial<Record<ElementId, number>>>;

export interface ActiveSpellSlotView {
  readonly slotIndex: number;
  readonly spellId: string | null;
  readonly cooldownRemainingMs: number;
  readonly cooldownTotalMs: number;
  readonly effectiveManaCost?: number;
  readonly effectiveCooldownMs?: number;
  readonly catalystBoostPct?: number;
}

export interface ActiveStatusEffectView {
  readonly id: StatusEffectId;
  readonly label?: string;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly power: number;
  readonly isDebuff?: boolean;
}

// Phase 4.3 Core Enemies, AI, Spawn, Loot & Wallet Types
export type EnemyRank = 'normal' | 'uncommon' | 'rare' | 'elite' | 'mini_boss';

export type EnemyBehaviorType = 'hopper' | 'melee' | 'ranged' | 'flying';

export type EnemyBehaviorArchetype =
  | 'front_shielded'
  | 'sniper_telegraph'
  | 'ceiling_ambush'
  | 'splitter_burst'
  | 'blink_flanker';

export type EnemyTimeCondition = 'any' | 'day' | 'night';

export type EnemyProjectileKind =
  | 'water_bolt'
  | 'magma_bolt'
  | 'storm_bolt'
  | 'ice_shard'
  | 'spark_bolt'
  | 'feather_dart'
  | 'void_bolt'
  | 'crimson_beam'
  | 'ether_wisp_orb'
  | 'crystal_lancer_beam'
  | 'frost_sniper_arrow'
  | 'void_prism_beam';

export interface LootDropEntry {
  readonly itemId: string;
  readonly chance: number;
  readonly minCount: number;
  readonly maxCount: number;
  readonly rarity?: Rarity;
  readonly eliteOnly?: boolean;
}

export interface LootTableData {
  readonly copperMin: number;
  readonly copperMax: number;
  readonly ancientTokenChance?: number;
  readonly entries: readonly LootDropEntry[];
}

export interface EnemyData {
  readonly id: string;
  readonly name: string;
  readonly rank: EnemyRank;
  readonly behavior: EnemyBehaviorType;
  /** v4.5.0 tactical AI archetype layered over base movement behavior. */
  readonly behaviorArchetype?: EnemyBehaviorArchetype;
  /** v4.5.0 splitter_burst death variant: AoE explosion or 2 fast splitlings. */
  readonly splitterMode?: 'explode' | 'split';
  /** v4.5.0 optional telegraph laser color for sniper_telegraph enemies. */
  readonly sniperTelegraphColorHex?: string;
  readonly elements: readonly PlayableElementId[];
  readonly attackDamageType: DamageType;
  readonly maxHp: number;
  readonly damage: number;
  readonly defense: number;
  readonly moveSpeed: number;
  readonly jumpVelocity: number;
  readonly detectionRangeTiles: number;
  readonly leashRangeTiles: number;
  readonly attackRangeTiles: number;
  readonly preferredMinRangeTiles?: number;
  readonly preferredMaxRangeTiles?: number;
  readonly attackCooldownMs: number;
  readonly projectileKind?: EnemyProjectileKind;
  readonly projectileSpeedPx?: number;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
  readonly secondaryStatusEffectId?: StatusEffectId;
  readonly secondaryStatusDurationMs?: number;
  readonly secondaryStatusPower?: number;
  readonly resistances: ElementResistances;
  readonly spawnBiomes: readonly BiomeId[];
  readonly spawnLayers: readonly WorldLayer[];
  readonly timeCondition: EnemyTimeCondition;
  readonly spawnWeight: number;
  readonly progressRequirement?: string | null;
  readonly xpReward: number;
  readonly lootTable: LootTableData;
  readonly spriteKey: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly accentHex: string;
  readonly phaseThroughBlocks?: boolean;
}

export interface WalletData {
  readonly copper: number;
  readonly ancientTokens: number;
}

export interface PlayerDeathSummary {
  readonly isDead: boolean;
  readonly lostCopper: number;
  readonly remainingCopper: number;
  readonly killedBy: string;
  readonly isHardcore?: boolean;
}

export interface CombatStateSnapshot {
  readonly level: number;
  readonly xp: number;
  readonly xpToNextLevel: number;
  readonly unspentStatPoints: number;
  readonly baseStats: CharacterBaseStats;
  readonly derived: DerivedCharacterStats;
  readonly hp: number;
  readonly maxHealth: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly inCombat: boolean;
  readonly manaRegenPerSec: number;
  readonly fireResistRemainingMs: number;
  readonly dashCooldownRemainingMs: number;
  readonly dashCooldownTotalMs: number;
  readonly specialCooldownRemainingMs: number;
  readonly specialCooldownTotalMs: number;
  readonly isDashing: boolean;
  readonly isInvulnerable: boolean;
  readonly isBlocking: boolean;
  readonly isParryWindow: boolean;
  readonly bowChargeRatio: number;
  readonly activeWeaponType: WeaponType | null;
  readonly activeWeaponName: string | null;
  readonly activeCatalyst?: ActiveCatalystHudSummary | null;
  readonly activeGrimoire?: ActiveGrimoireHudSummary | null;
  readonly activeSpells: readonly ActiveSpellSlotView[];
  readonly unlockedSpellIds?: readonly string[];
  readonly activeStatusEffects: readonly ActiveStatusEffectView[];
  readonly dummyProfileId: DummyResistanceProfileId;
  readonly wallet: WalletData;
  readonly deathState: PlayerDeathSummary;
  readonly autoSpawnEnabled: boolean;
  readonly godModeEnabled: boolean;
  readonly breathPercent?: number;
  readonly isSubmerged?: boolean;
  readonly waterBreathingRemainingMs?: number;
  // v3.4.0 Combat Variety (3-Hit Combo, Active Minions & Active Bow Ammo)
  readonly meleeComboStep?: 0 | 1 | 2 | 3;
  readonly activeMinionCount?: number;
  readonly maxMinionSlots?: number;
  readonly activeArrowAmmo?: ActiveArrowHudSummary | null;
}

// Phase 5.1, 5.2 & 5.3 Multi-Phase Boss Infrastructure, 4 Elemental Guardians & Final Boss
export type BossTier = 'starter' | 'elemental_guardian' | 'final' | 'optional' | 'echo';

export type BossPhaseNumber = 1 | 2 | 3 | 4 | 5;

export type BossActiveElement = PlayableElementId | 'balance';

export type BossMovementMode =
  | 'ground'
  | 'ground_aggressive'
  | 'glide_dive'
  | 'heavy_ground'
  | 'flying';

export type BossArenaEffectId =
  | 'lava_hazards'
  | 'water_currents'
  | 'armor_shattered'
  | 'shifting_winds'
  // Phase 8.2 Ancient Echoes enhanced arena mechanics
  | 'echo_inferno_floor'
  | 'echo_abyssal_surge'
  | 'echo_quake_shatter'
  | 'echo_cyclone_gale'
  // v1.6.1 Frost Lord Phase 2 Blizzard arena
  | 'blizzard_chill'
  // v1.8.1 Storm Titan Phase 2 Supercell Storm arena
  | 'supercell_storm'
  // v4.2.1 Outer Realm Boss Phase 2 arenas
  | 'astral_rift_enrage'
  | 'solar_wrath_halo'
  // v4.3.0 Deep Abyss Sovereign Phase 2 arena
  | 'abyss_sovereign_domain';

export type BossAttackPatternId =
  | 'root_strike'
  | 'earth_slam'
  | 'root_prison'
  | 'forest_call'
  // Fire Guardian
  | 'fireball_volley'
  | 'flame_wave'
  | 'flame_shield'
  // Water Guardian
  | 'water_bolts'
  | 'tidal_wave'
  | 'whirlpool'
  // Earth Guardian
  | 'stone_fist'
  | 'rock_pillars'
  | 'boulder_barrage'
  | 'seismic_tremor'
  // Air Guardian
  | 'wind_bolts'
  | 'air_vortex'
  | 'gust_blast'
  | 'sky_dive'
  // Final Boss (Lord of Ancient Balance)
  | 'prismatic_barrage'
  | 'balance_nova'
  // Phase 8.2 Ancient Echoes new attack patterns
  | 'echo_meteor_cross'
  | 'echo_maelstrom_ring'
  | 'echo_tectonic_barrage'
  | 'echo_tempest_spiral'
  // v1.6.1 Frost Lord (Optional 5th Element Expansion Boss)
  | 'frost_volley'
  | 'ice_pillars'
  | 'frost_shield'
  | 'glacial_nova'
  // v1.8.1 Storm Titan (Optional 6th Element Expansion Boss)
  | 'volt_barrage'
  | 'sky_lightning_pillars'
  | 'static_barrier'
  | 'titan_overload_nova'
  // v3.6.3 Active Anti-Cheese Boss Patterns
  | 'thorn_volley'
  | 'boss_lunge'
  | 'targeted_eruption'
  // v4.2.1 Outer Realm Bosses (Void Eye Devourer & Crimson Pharaoh)
  | 'void_blink_intercept'
  | 'astral_fan_volley'
  | 'void_wisp_summon'
  | 'solar_pillar_line'
  | 'solar_disk_volley'
  | 'pharaoh_chain_dash'
  | 'solar_rain_barrage'
  // v4.3.0 Deep Abyss Sovereign (15th Boss)
  | 'ether_rift_pillars'
  | 'abyss_crescent_volley'
  | 'abyss_blink_rend'
  | 'abyss_wisp_summon';

export interface BossPhaseData {
  readonly phaseNumber: BossPhaseNumber;
  readonly name: string;
  readonly minHpRatio: number;
  readonly maxHpRatio: number;
  readonly speedMultiplier: number;
  readonly cooldownMultiplier: number;
  readonly attacks: readonly BossAttackPatternId[];
  readonly summonMinionCount?: number;
  readonly arenaEffectId?: BossArenaEffectId;
  readonly defenseOverride?: number;
  readonly activeElement?: BossActiveElement;
  readonly resistancesOverride?: ElementResistances;
  readonly movementModeOverride?: BossMovementMode;
  readonly accentHex: string;
}

export interface BossStatsData {
  readonly maxHealth: number;
  readonly physicalDamage: number;
  readonly elementalDamage: number;
  readonly defense: number;
  readonly moveSpeed: number;
  readonly resistances: ElementResistances;
}

export interface BossData {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly tier: BossTier;
  readonly elements: readonly PlayableElementId[];
  readonly biomeTag: BiomeId;
  readonly layerTag: WorldLayer;
  readonly allowedLayers?: readonly WorldLayer[];
  readonly movementMode?: BossMovementMode;
  readonly summonItemId: string;
  readonly summonAltarBlockId: number;
  readonly repeatable: boolean;
  readonly spriteKey: string;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly accentHex: string;
  readonly stats: BossStatsData;
  readonly xpReward: number;
  readonly copperDrop: readonly [number, number];
  readonly ancientTokenDrop: number;
  readonly lootTable: readonly LootDropEntry[];
  readonly phases: readonly BossPhaseData[];
  readonly unlockFlags: readonly string[];
}

export interface BossTelegraphSnapshot {
  readonly attackId: BossAttackPatternId;
  readonly label: string;
  readonly progress: number;
  readonly unblockable: boolean;
}

export interface ActiveBossSnapshot {
  readonly bossId: string;
  readonly name: string;
  readonly title: string;
  readonly tier: BossTier;
  readonly elements: readonly PlayableElementId[];
  readonly activeElement: BossActiveElement;
  readonly hp: number;
  readonly maxHp: number;
  readonly phaseNumber: BossPhaseNumber;
  readonly totalPhases: number;
  readonly phaseName: string;
  readonly phaseThresholds: readonly number[];
  readonly activeStatusEffects: readonly ActiveStatusEffectView[];
  readonly activeTelegraph: BossTelegraphSnapshot | null;
  readonly arenaEffectId: BossArenaEffectId | null;
  readonly arenaEffectLabel: string | null;
  readonly effectiveDefense: number;
  readonly accentHex: string;
  readonly fantasticArchetype?: string;
  readonly fantasticName?: string;
  readonly fantasticTitle?: string;
  readonly phaseRoman?: string;
}

export interface BossStateSnapshot {
  readonly activeBoss: ActiveBossSnapshot | null;
  readonly defeatedBossIds: readonly string[];
  readonly worldFlags: readonly string[];
}

export interface WorldProgressionFlags {
  readonly defeatedBossIds: readonly string[];
  readonly worldFlags: readonly string[];
}

// Phase 6.1 World Map, Minimap, Fog of War, Exploration Journal, Pins, Compass & Waystones
export type MapPinCategory =
  | 'danger'
  | 'resource'
  | 'water'
  | 'settlement'
  | 'structure'
  | 'boss'
  | 'personal';

export type MapLayerFilter = 'all' | WorldLayer;

export interface MapPinData {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly category: MapPinCategory;
  readonly tileX: number;
  readonly tileY: number;
  readonly createdAtIso: string;
}

export interface WaystoneData {
  readonly id: string;
  readonly name: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly biomeId: BiomeId;
  readonly activatedAtIso: string;
}

export interface BiomeDiscoveryEntry {
  readonly biomeId: BiomeId;
  readonly biomeName: string;
  readonly dominantElement: PlayableElementId;
  readonly discoveredAtIso: string;
  readonly firstTileX: number;
  readonly firstTileY: number;
}

export interface CompassTarget {
  readonly type: 'pin' | 'waystone';
  readonly id: string;
  readonly name: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly colorHex: string;
}

export interface ExplorationSaveData {
  readonly fogEncoded: string;
  readonly discoveredBiomes: readonly BiomeDiscoveryEntry[];
  readonly pins: readonly MapPinData[];
  readonly waystones: readonly WaystoneData[];
}

export interface ExplorationSnapshot {
  readonly exploredPercent: number;
  readonly discoveredBiomes: readonly BiomeDiscoveryEntry[];
  readonly pins: readonly MapPinData[];
  readonly waystones: readonly WaystoneData[];
  readonly compassTarget: CompassTarget | null;
  readonly mapRevision: number;
}

// Phase 6.2 Procedural Room-Template Dungeons, Elemental Temples, Traps, Puzzles & Guardians
export type DungeonKind =
  | 'ancient_crypt'
  | 'fire_temple'
  | 'water_temple'
  | 'earth_temple'
  | 'air_temple';

export type DungeonRoomType =
  | 'entrance'
  | 'combat'
  | 'trap'
  | 'puzzle'
  | 'treasure'
  | 'guardian';

export type TrapType = 'spike' | 'dart' | 'flame';

export type DungeonPuzzleMode = 'sequence' | 'activate_all';

export interface DungeonRoomData {
  readonly id: string;
  readonly type: DungeonRoomType;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export interface DungeonTrapPlacement {
  readonly key: string;
  readonly type: TrapType;
  readonly tileX: number;
  readonly tileY: number;
  readonly direction: -1 | 1;
  readonly dungeonId: string | null;
}

export interface DungeonPuzzleRuneCoord {
  readonly index: number;
  readonly label: string;
  readonly tileX: number;
  readonly tileY: number;
}

export interface DungeonPuzzleDefinition {
  readonly id: string;
  readonly dungeonId: string;
  readonly mode: DungeonPuzzleMode;
  readonly element: BaseElementId | 'ancient';
  readonly runes: readonly DungeonPuzzleRuneCoord[];
  readonly targetChestKey: string;
  // v3.6.3 deterministic shuffled rune activation sequence (never default [0,1,2] in v4)
  readonly sequenceOrder?: readonly number[];
}

export interface DungeonRoomEnemySpawn {
  readonly id: string;
  readonly dungeonId: string;
  readonly roomId: string;
  readonly enemyId: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly isElite?: boolean;
}

export interface DungeonChestPlacement {
  readonly key: string;
  readonly dungeonId: string;
  readonly kind: DungeonKind;
  readonly tileX: number;
  readonly tileY: number;
  readonly puzzleId: string;
}

export interface DungeonGuardianSpawn {
  readonly id: string;
  readonly dungeonId: string;
  readonly enemyId: string;
  readonly displayName: string;
  readonly tileX: number;
  readonly tileY: number;
}

export interface DungeonSecretSwitchPlacement {
  readonly key: string;
  readonly dungeonId: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly index: 0 | 1 | 2;
}

export interface DungeonElementSealPlacement {
  readonly key: string;
  readonly dungeonId: string;
  readonly element: BaseElementId;
  readonly tileX: number;
  readonly tileY: number;
}

export interface DungeonSecretChestPlacement {
  readonly key: string;
  readonly dungeonId: string;
  readonly tileX: number;
  readonly tileY: number;
}

export interface DungeonBossChestPlacement {
  readonly key: string;
  readonly dungeonId: string;
  readonly kind: DungeonKind;
  readonly tileX: number;
  readonly tileY: number;
}

export interface DungeonAmbushZoneData {
  readonly dungeonId: string;
  readonly roomBounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly gateTiles: readonly TileCoord[];
  readonly spawnTiles: readonly TileCoord[];
  readonly wave1EnemyIds: readonly string[];
  readonly wave2EnemyIds: readonly string[];
}

export interface DungeonAmbushHudSnapshot {
  readonly dungeonId: string;
  readonly dungeonName: string;
  readonly wave: 1 | 2;
  readonly totalWaves: 2;
  readonly remainingEnemies: number;
}

export interface DungeonStructureData {
  readonly id: string;
  readonly kind: DungeonKind;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly dominantElement: BaseElementId | 'ancient';
  readonly colorHex: string;
  readonly dungeonVersion?: 1 | 2 | 3 | 4 | 5;
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly entranceSpawnTile: {
    readonly x: number;
    readonly y: number;
  };
  readonly rooms: readonly DungeonRoomData[];
  readonly traps: readonly DungeonTrapPlacement[];
  readonly puzzle: DungeonPuzzleDefinition;
  readonly chest: DungeonChestPlacement;
  readonly guardian: DungeonGuardianSpawn;
  // v2.1.0 Multi-Floor Puzzle & Ambush Dungeon Fields
  readonly secretSwitches?: readonly DungeonSecretSwitchPlacement[];
  readonly vaultGates?: readonly TileCoord[];
  readonly bridgeTiles?: readonly TileCoord[];
  readonly elementSeal?: DungeonElementSealPlacement;
  readonly secretChest?: DungeonSecretChestPlacement;
  readonly ambushZone?: DungeonAmbushZoneData;
  readonly wiredTiles?: readonly string[];
  // v2.6.0 Mystery Dungeon & Boss-Key Entrance / Vault Fields
  readonly templeEntranceDoors?: readonly TileCoord[];
  readonly bossChest?: DungeonBossChestPlacement;
  // v3.6.3 Multi-Room Dungeon Enemy Spawns
  readonly roomEnemies?: readonly DungeonRoomEnemySpawn[];
}

export interface DungeonSaveData {
  readonly solvedPuzzleIds: readonly string[];
  readonly disabledTrapKeys: readonly string[];
  readonly openedChestKeys: readonly string[];
  readonly defeatedGuardianIds: readonly string[];
  readonly discoveredDungeonIds: readonly string[];
  // v2.1.0 Multi-Floor Dungeon Persistence
  readonly clearedDungeonIds?: readonly string[];
  readonly activatedSwitchKeys?: readonly string[];
  readonly activatedRuneSealKeys?: readonly string[];
  readonly openedSecretChestKeys?: readonly string[];
  // v2.6.0 Boss-Key Temple Doors & Locked Boss Vault Chests
  readonly unlockedTempleDoorIds?: readonly string[];
  readonly openedBossChestKeys?: readonly string[];
}

export interface DungeonStructureStatusSnapshot {
  readonly id: string;
  readonly kind: DungeonKind;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly layer: WorldLayer;
  readonly colorHex: string;
  readonly entranceTileX: number;
  readonly entranceTileY: number;
  readonly chestTileX: number;
  readonly chestTileY: number;
  readonly discovered: boolean;
  readonly puzzleSolved: boolean;
  readonly chestOpened: boolean;
  readonly guardianDefeated: boolean;
  readonly ambushCleared?: boolean;
  readonly puzzleMode: DungeonPuzzleMode;
  readonly puzzleActivatedCount: number;
  readonly puzzleTotalRunes: number;
}

export type BiomeDungeonId =
  | 'dungeon_forest_vault'
  | 'dungeon_frost_citadel'
  | 'dungeon_sunken_temple'
  | 'dungeon_ash_foundry'
  | 'dungeon_astral_spire'
  | 'dungeon_solar_tomb';

export type BiomeDungeonRoomRole =
  | 'entrance'
  | 'corridor'
  | 'shaft'
  | 'combat'
  | 'trap'
  | 'treasure'
  | 'arena'
  | 'miniboss_arena';

export interface BiomeDungeonRoomData {
  readonly id: string;
  readonly role: BiomeDungeonRoomRole;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly connectedTo: readonly string[];
}

export interface BiomeDungeonMeta {
  readonly id: BiomeDungeonId;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly outerRealm: boolean;
  readonly colorHex: string;
  readonly miniBossEnemyId: string;
  readonly miniBossName: string;
  readonly relicItemIds: readonly [string, string];
  readonly bounds: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly entranceTile: TileCoord;
  readonly sealGateTiles: readonly TileCoord[];
  readonly altarTile: TileCoord;
  readonly treasureChestTiles: readonly TileCoord[];
  readonly arenaChestTile: TileCoord;
  readonly rooms: readonly BiomeDungeonRoomData[];
  readonly enemySpawns: readonly DungeonRoomEnemySpawn[];
}

export interface BiomeDungeonProgressSaveData {
  readonly unlockedDungeonIds: readonly string[];
  readonly clearedMiniBossIds: readonly string[];
  readonly discoveredDungeonIds?: readonly string[];
  readonly openedChestKeys?: readonly string[];
}

export interface BiomeDungeonStatusSnapshot {
  readonly id: BiomeDungeonId;
  readonly name: string;
  readonly biomeId: BiomeId;
  readonly colorHex: string;
  readonly outerRealm: boolean;
  readonly entranceTileX: number;
  readonly entranceTileY: number;
  readonly altarTileX: number;
  readonly altarTileY: number;
  readonly unlocked: boolean;
  readonly discovered: boolean;
  readonly miniBossCleared: boolean;
  readonly miniBossName: string;
  readonly roomCount: number;
  readonly requirementLabel: string;
}

export interface DungeonSnapshot {
  readonly structures: readonly DungeonStructureStatusSnapshot[];
  readonly discoveredCount: number;
  readonly solvedPuzzleCount: number;
  readonly defeatedGuardianCount: number;
  readonly openedChestCount: number;
  readonly activeTrapCount: number;
  readonly dungeonVersion?: 1 | 2 | 3 | 4 | 5;
  readonly clearedDungeonCount?: number;
  readonly activeAmbush?: DungeonAmbushHudSnapshot | null;
  readonly biomeDungeons?: readonly BiomeDungeonStatusSnapshot[];
  readonly frostSanctum?: {
    readonly id: 'frost_sanctum';
    readonly name: string;
    readonly tileX: number;
    readonly tileY: number;
    readonly discovered: boolean;
  };
  readonly stormSpire?: {
    readonly id: 'storm_spire';
    readonly name: string;
    readonly tileX: number;
    readonly tileY: number;
    readonly discovered: boolean;
  };
}

// Phase 6.3 Housing Validation, Core NPCs, Settlement & Economy Types
export type NpcId =
  | 'guide'
  | 'merchant'
  | 'blacksmith'
  | 'alchemist'
  | 'mage'
  | 'guard'
  | 'fisherman'
  | 'traveling_merchant'
  | (string & {});

export type NpcPersonality = 'wise' | 'friendly' | 'brave' | 'curious' | 'greedy';

export type NpcRoutineState =
  | 'working'
  | 'wandering'
  | 'resting'
  | 'sheltering'
  | 'defending'
  | 'recovering';

export type SettlementTier = 'camp' | 'outpost' | 'village' | 'town' | 'city';

export interface HouseValidationResult {
  readonly valid: boolean;
  readonly roomId: string;
  readonly area: number;
  readonly bounds: {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
  };
  readonly homeTileX: number;
  readonly homeTileY: number;
  readonly hasWalls: boolean;
  readonly hasDoor: boolean;
  readonly hasLight: boolean;
  readonly hasTable: boolean;
  readonly hasChair: boolean;
  readonly missingReasons: readonly string[];
}

export interface ValidatedHouseRecord {
  readonly roomId: string;
  readonly area: number;
  readonly bounds: {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
  };
  readonly homeTileX: number;
  readonly homeTileY: number;
  readonly assignedNpcId: NpcId | null;
}

export interface ShopItemOffer {
  readonly itemId: string;
  readonly maxStock: number;
  readonly unlockBossId?: string;
  readonly priceOverrideCopper?: number;
  /** Unlocked only when NPC happiness reaches 'very_happy' (score >= 120) (v3.6.0). */
  readonly requiresVeryHappy?: boolean;
}

export interface ShopStockEntry {
  readonly itemId: string;
  readonly remainingStock: number;
  readonly maxStock: number;
  readonly priceCopper: number;
  /** Base copper price before NPC happiness discount/markup (v3.6.0). */
  readonly basePriceCopper?: number;
  readonly unlocked: boolean;
  readonly unlockHint?: string;
  readonly isHappinessBonus?: boolean;
}

export interface NpcDefinition {
  readonly id: NpcId;
  readonly name: string;
  readonly roleTitle: string;
  readonly personality: NpcPersonality;
  readonly personalityLabel: string;
  readonly accentHex: string;
  readonly spriteKey: string;
  readonly hasShop: boolean;
  readonly preferredCategories: readonly ItemCategory[];
  readonly arrivalHint: string;
  readonly teachesRecipeIds: readonly string[];
  readonly shopOffers: readonly ShopItemOffer[];
  readonly isTemporaryVisitor?: boolean;
  /** Biomes where this NPC gains a happiness bonus (v3.6.0). */
  readonly favoriteBiomes?: readonly BiomeId[];
  /** Biomes where this NPC suffers a happiness penalty (v3.6.0). */
  readonly dislikedBiomes?: readonly BiomeId[];
}

export interface NpcRuntimeState {
  readonly id: NpcId;
  readonly name: string;
  readonly roleTitle: string;
  readonly personality: NpcPersonality;
  readonly personalityLabel: string;
  readonly accentHex: string;
  readonly spriteKey: string;
  readonly eligible: boolean;
  readonly arrivalHint: string;
  readonly housed: boolean;
  readonly houseRoomId: string | null;
  readonly homeTileX: number | null;
  readonly homeTileY: number | null;
  readonly currentTileX: number | null;
  readonly currentTileY: number | null;
  readonly routineState: NpcRoutineState;
  readonly hasShop: boolean;
  readonly shopStock: readonly ShopStockEntry[];
  readonly teachesRecipeIds: readonly string[];
  readonly learnedRecipeIds: readonly string[];
  readonly dialogue: string;
  readonly isTemporaryVisitor?: boolean;
  readonly happiness?: NpcHappinessEvaluation;
}

export interface NpcSaveEntry {
  readonly id: NpcId;
  readonly houseRoomId: string | null;
  readonly homeTileX: number | null;
  readonly homeTileY: number | null;
  readonly shopRemainingByItemId: Readonly<Record<string, number>>;
}

export interface NpcSaveData {
  readonly houses: readonly ValidatedHouseRecord[];
  readonly npcs: readonly NpcSaveEntry[];
  readonly lastRestockDay: number;
  readonly learnedNpcRecipeIds: readonly string[];
}

export interface NpcSnapshot {
  readonly houses: readonly ValidatedHouseRecord[];
  readonly npcs: readonly NpcRuntimeState[];
  readonly housedCount: number;
  readonly totalNpcCount: number;
  readonly settlementTier: SettlementTier;
  readonly settlementTierLabel: string;
  readonly lastRestockDay: number;
  readonly lastHousingCheck: HouseValidationResult | null;
}

// Phase 6.4 Quest System & 4 World Events Types
export type QuestCategory =
  | 'main'
  | 'side'
  | 'exploration'
  | 'hunt'
  | 'gather_craft'
  | 'repeatable';

export type QuestObjectiveType =
  | 'kill'
  | 'collect'
  | 'craft'
  | 'discover'
  | 'visit'
  | 'defeat_boss'
  | 'interact'
  | 'deliver'
  | 'build'
  | 'explore'
  | 'milestone';

export type QuestStatus = 'available' | 'active' | 'ready_to_claim' | 'completed';

export interface QuestObjectiveData {
  readonly id: string;
  readonly type: QuestObjectiveType;
  readonly description: string;
  readonly targetId?: string;
  readonly targetIds?: readonly string[];
  readonly requiredCount: number;
  readonly nightOnly?: boolean;
}

export interface QuestRewardItemData {
  readonly itemId: string;
  readonly count: number;
  readonly rarity?: Rarity;
}

export interface QuestRewardData {
  readonly xp: number;
  readonly copper: number;
  readonly ancientTokens?: number;
  readonly items?: readonly QuestRewardItemData[];
}

export interface QuestDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: QuestCategory;
  readonly chapterOrder?: number;
  readonly prerequisiteQuestIds?: readonly string[];
  readonly autoAccept?: boolean;
  readonly repeatable?: boolean;
  readonly objectives: readonly QuestObjectiveData[];
  readonly rewards: QuestRewardData;
  readonly guideHint?: string;
}

export interface QuestProgressState {
  readonly questId: string;
  readonly status: QuestStatus;
  readonly objectiveCounts: Readonly<Record<string, number>>;
  readonly completedCount: number;
}

export interface QuestSaveData {
  readonly quests: Readonly<Record<string, QuestProgressState>>;
  readonly claimedNonRepeatableIds: readonly string[];
  readonly trackedQuestIds: readonly string[];
}

export interface QuestRuntimeView {
  readonly definition: QuestDefinition;
  readonly progress: QuestProgressState;
  readonly unlocked: boolean;
  readonly tracked: boolean;
}

export interface QuestSnapshot {
  readonly quests: readonly QuestRuntimeView[];
  readonly trackedQuestIds: readonly string[];
  readonly activeCount: number;
  readonly readyToClaimCount: number;
  readonly completedCount: number;
  readonly activeMainQuestTitle: string | null;
  readonly activeMainQuestHint: string | null;
}

export type WorldEventId =
  | 'meteor_shower'
  | 'blood_night'
  | 'elemental_storm'
  | 'blizzard_event'
  | 'thunderstorm_event'
  | 'traveling_merchant';

export type WorldEventCategory = 'major' | 'minor';

export type WorldEventPhase = 'idle' | 'warning' | 'active' | 'cooldown';

export interface WorldEventDefinition {
  readonly id: WorldEventId;
  readonly name: string;
  readonly category: WorldEventCategory;
  readonly description: string;
  readonly warningText: string;
  readonly warningDurationSec: number;
  readonly activeDurationSec: number;
  readonly cooldownSec: number;
  readonly nightOnly?: boolean;
  readonly requiredWorldFlag?: string;
  readonly accentHex: string;
}

export interface ActiveWorldEventState {
  readonly eventId: WorldEventId;
  readonly category: WorldEventCategory;
  readonly phase: WorldEventPhase;
  readonly remainingSec: number;
  readonly totalPhaseSec: number;
  readonly stormElement?: BaseElementId;
  readonly meteorsRemaining?: number;
  readonly nextMeteorInSec?: number;
  readonly impactsLanded?: number;
  readonly suppressedByBoss?: boolean;
}

export interface TravelingMerchantState {
  readonly active: boolean;
  readonly visitIndex: number;
  readonly tileX: number | null;
  readonly tileY: number | null;
  readonly offers: readonly ShopItemOffer[];
  readonly remainingByItemId: Readonly<Record<string, number>>;
}

export type V350WorldEventType = 'none' | 'blood_moon' | 'elemental_invasion';

export interface MeteorSite {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly day: number;
}

export interface WorldEventState {
  readonly activeEvent: V350WorldEventType;
  readonly invasionKills: number;
  readonly invasionTargetKills: number;
  readonly bloodMoonsSurvived: number;
  readonly invasionsDefeated: number;
  readonly meteorSites: readonly MeteorSite[];
  readonly lastBloodMoonDay?: number;
}

export interface WorldEventSaveData {
  readonly activeMajor: ActiveWorldEventState | null;
  readonly activeMinor: ActiveWorldEventState | null;
  readonly cooldownRemainingSec: Readonly<Partial<Record<WorldEventId, number>>>;
  readonly travelingMerchant: TravelingMerchantState;
  readonly visitCounter: number;
  readonly totalMeteorImpacts: number;
  readonly worldEventState?: WorldEventState;
}

export interface WorldEventSnapshot {
  readonly activeMajor: ActiveWorldEventState | null;
  readonly activeMinor: ActiveWorldEventState | null;
  readonly cooldownRemainingSec: Readonly<Partial<Record<WorldEventId, number>>>;
  readonly travelingMerchant: TravelingMerchantState;
  readonly totalMeteorImpacts: number;
  readonly activeStormElement: BaseElementId | null;
  readonly isBloodNightActive: boolean;
  readonly isBlizzardActive?: boolean;
  readonly isThunderstormActive?: boolean;
  readonly worldEventState?: WorldEventState;
}

// Phase 7.1 Farming, Cooking, Bed Respawn & Profession Masteries (+ v2.9.0 Blacksmithing)
export type ProfessionId = 'farming' | 'cooking' | 'fishing' | 'husbandry' | 'blacksmithing';

export interface ProfessionMasteryState {
  readonly id: ProfessionId;
  readonly level: number;
  readonly xp: number;
  readonly xpToNextLevel: number;
}

export type CropId = 'wheat' | 'carrot' | 'medicinal_herb' | 'fire_pepper' | 'frost_berry';

export interface CropDefinition {
  readonly id: CropId;
  readonly name: string;
  readonly seedItemId: string;
  readonly harvestItemId: string;
  readonly stages: number;
  readonly baseGrowMinutes: number;
  readonly preferredElement?: PlayableElementId;
  readonly regrows: boolean;
  readonly baseYield: readonly [number, number];
}

export interface CropPlotState {
  readonly key: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly cropId: CropId;
  readonly stage: number;
  readonly growthProgress: number;
  readonly wateredUntilTotalMinutes: number;
}

export interface BiomeEnvironmentHudBadge {
  readonly icon: string;
  readonly label: string;
  readonly detail: string;
  readonly accentHex: string;
  readonly tone: 'buff' | 'warning' | 'neutral';
}

export interface MealBuffStats {
  readonly hpRegenPerSec?: number;
  readonly manaRegenPerSec?: number;
  readonly defenseBonus?: number;
  readonly moveSpeedBonus?: number;
  readonly miningSpeedBonus?: number;
  readonly fireDamageBonus?: number;
  readonly frostResistBonus?: number;
  readonly magicDamageBonus?: number;
  readonly meleeRangedDamageBonus?: number;
  readonly allDamageBonus?: number;
  // v4.5.0 Biome Potion timed buff fields
  readonly critChanceBonus?: number;
  readonly frostImmune?: boolean;
  readonly waterFluidity?: boolean;
  readonly fishingLuckBonus?: number;
  readonly fireLavaResistRatio?: number;
  readonly lowGravity?: boolean;
  readonly manaRegenMultiplierBonus?: number;
  readonly abyssSight?: boolean;
  readonly caveLightBonusTiles?: number;
  readonly isPotion?: boolean;
}

export interface ActiveMealBuff {
  readonly itemId: string;
  readonly name: string;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly hpRegenPerSec?: number;
  readonly manaRegenPerSec?: number;
  readonly defenseBonus?: number;
  readonly moveSpeedBonus?: number;
  readonly miningSpeedBonus?: number;
  readonly fireDamageBonus?: number;
  readonly frostResistBonus?: number;
  readonly magicDamageBonus?: number;
  readonly meleeRangedDamageBonus?: number;
  readonly allDamageBonus?: number;
  // v4.5.0 Biome Potion timed buff fields
  readonly critChanceBonus?: number;
  readonly frostImmune?: boolean;
  readonly waterFluidity?: boolean;
  readonly fishingLuckBonus?: number;
  readonly fireLavaResistRatio?: number;
  readonly lowGravity?: boolean;
  readonly manaRegenMultiplierBonus?: number;
  readonly abyssSight?: boolean;
  readonly caveLightBonusTiles?: number;
  readonly isPotion?: boolean;
}

export interface RespawnTilePoint {
  readonly x: number;
  readonly y: number;
}

// Phase 7.2 + v1.5.0 Husbandry (2 Farm + 4 Fantasy Elemental Animals) & Fishing
export type AnimalTypeId =
  | 'chicken'
  | 'cow'
  | 'fire_ram'
  | 'water_deer'
  | 'cloud_goat'
  | 'crystal_beetle';

export interface AnimalDefinition {
  readonly id: AnimalTypeId;
  readonly name: string;
  readonly summonItemId: string;
  readonly productItemId: string;
  readonly productName: string;
  readonly feedItemIds: readonly string[];
  readonly productionMinutes: number;
  readonly spriteKey: string;
  readonly moveSpeed: number;
  readonly preferredElement?: PlayableElementId;
  readonly description: string;
}

export interface AnimalRuntimeState {
  readonly id: string;
  readonly typeId: AnimalTypeId;
  readonly x: number;
  readonly y: number;
  readonly happiness: number;
  readonly fedUntilTotalMinutes: number;
  readonly productionProgress: number;
  readonly productReady: boolean;
  readonly sheltered: boolean;
}

export type FishId =
  | 'river_trout'
  | 'ocean_perch'
  | 'cave_catfish'
  | 'moon_carp'
  | 'golden_koi'
  | 'glacier_pike'
  | 'fish_forest_carp'
  | 'fish_frost_trout'
  | 'fish_cave_blindfish'
  | 'fish_sky_koi';

export type FishTimeCondition = 'any' | 'day' | 'night';

export interface FishDefinition {
  readonly id: FishId;
  readonly name: string;
  readonly itemId: string;
  readonly rarity: Rarity;
  readonly weight: number;
  readonly minRodPower: number;
  readonly timeCondition: FishTimeCondition;
  readonly allowedBiomes?: readonly BiomeId[];
  readonly allowedLayers?: readonly WorldLayer[];
  readonly allowDuringStorm?: boolean;
  readonly description: string;
}

export type FishingPhase = 'idle' | 'waiting' | 'bite';

export interface FishingStateSnapshot {
  readonly phase: FishingPhase;
  readonly usingBait: boolean;
  readonly poolSize: number;
  readonly rodPower: number;
  readonly message: string | null;
}

export interface LifeSystemsSaveData {
  readonly crops: readonly CropPlotState[];
  readonly animals?: readonly AnimalRuntimeState[];
  readonly respawnTile: RespawnTilePoint | null;
  readonly activeMealBuff: ActiveMealBuff | null;
  readonly activeFoodBuffs?: readonly ActiveMealBuff[];
  readonly masteries: Readonly<Record<ProfessionId, ProfessionMasteryState>>;
}

export interface LifeSystemsSnapshot {
  readonly plantedCropCount: number;
  readonly matureCropCount: number;
  readonly wateredCropCount: number;
  readonly activeAnimals: number;
  readonly animalPoolCapacity: number;
  readonly readyProductCount: number;
  readonly fishing: FishingStateSnapshot;
  readonly respawnTile: RespawnTilePoint | null;
  readonly activeMealBuff: ActiveMealBuff | null;
  readonly activeFoodBuffs?: readonly ActiveMealBuff[];
  readonly masteries: Readonly<Record<ProfessionId, ProfessionMasteryState>>;
}

// Phase 8.1 Difficulty Profiles, Multi-World Summaries & Auto-Save Status
export interface DifficultyProfile {
  readonly id: DifficultyId;
  readonly name: string;
  readonly shortDescription: string;
  readonly warningText?: string;
  readonly badgeColor: string;
  readonly enemyHpMultiplier: number;
  readonly enemyDamageMultiplier: number;
  readonly enemySpeedMultiplier: number;
  readonly enemyAttackCooldownMultiplier: number;
  readonly bossHpMultiplier: number;
  readonly bossDamageMultiplier: number;
  readonly bossAttackCooldownMultiplier: number;
  readonly bossExtraProjectiles: number;
  readonly eliteChanceBonus: number;
  readonly xpMultiplier: number;
  readonly copperMultiplier: number;
  readonly lootDropChanceMultiplier: number;
  readonly bonusAncientTokensOnBoss: number;
  readonly permadeath: boolean;
}

export interface WorldSlotSummary {
  readonly slotId: string;
  readonly worldName: string;
  readonly seed: number;
  readonly size: WorldSize;
  readonly difficulty: DifficultyId;
  readonly playerLevel: number;
  readonly day: number;
  readonly defeatedBossCount: number;
  readonly storyCompleted: boolean;
  readonly savedAtIso: string;
  readonly sizeBytes: number;
  readonly devToolsUsed?: boolean;
}

export interface AutoSaveStatusSnapshot {
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly lastSavedIso: string | null;
  readonly lastSavedAtMs: number | null;
  readonly lastReason: string | null;
  readonly lastError: string | null;
}

// Phase 8.2 Ancient Echoes, 9-Category Collection & Museum Pedestal Types
export type CollectionCategoryId =
  | 'biome'
  | 'ore'
  | 'plant'
  | 'fish'
  | 'enemy'
  | 'boss'
  | 'recipe'
  | 'rare_item'
  | 'structure';

export interface CollectionCategoryMeta {
  readonly id: CollectionCategoryId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly accentHex: string;
}

export interface CollectionEntryDef {
  readonly id: string;
  readonly category: CollectionCategoryId;
  readonly sourceId: string;
  readonly name: string;
  readonly hint: string;
  readonly iconKey: string;
  readonly rarity: Rarity;
  readonly accentHex?: string;
}

export type PlayerTitleRuleType = 'category_complete' | 'specific_entries' | 'overall_percent';

export interface PlayerTitleDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly requirementText: string;
  readonly accentHex: string;
  readonly ruleType: PlayerTitleRuleType;
  readonly categoryId?: CollectionCategoryId;
  readonly requiredEntryIds?: readonly string[];
  readonly requiredOverallPercent?: number;
}

export interface PedestalDisplayEntry {
  readonly x: number;
  readonly y: number;
  readonly itemId: string;
  readonly rarity: Rarity;
  readonly upgradeLevel?: number;
  readonly enchantId?: EnchantId;
  readonly socketedGems?: readonly GemId[];
}

export interface CollectionSaveData {
  readonly discoveredIds: readonly string[];
  readonly activeTitleId: string | null;
  readonly pedestals: readonly PedestalDisplayEntry[];
  readonly enemyKillCounts?: Readonly<Record<string, number>>;
  readonly discoveredItemIds?: readonly string[];
}

export interface CollectionCategoryProgress {
  readonly categoryId: CollectionCategoryId;
  readonly discoveredCount: number;
  readonly totalCount: number;
  readonly percent: number;
}

export interface CollectionSnapshot {
  readonly discoveredIds: readonly string[];
  readonly discoveredItemIds: readonly string[];
  readonly enemyKillCounts: Readonly<Record<string, number>>;
  readonly totalDiscovered: number;
  readonly totalEntries: number;
  readonly overallPercent: number;
  readonly byCategory: readonly CollectionCategoryProgress[];
  readonly unlockedTitleIds: readonly string[];
  readonly activeTitleId: string | null;
  readonly activeTitleName: string | null;
  readonly activeTitleColor: string | null;
  readonly pedestalCount: number;
  readonly occupiedPedestalCount: number;
  readonly defeatedEchoCount: number;
}

// v1.5.0 Player Shop, NPC Customer Simulation & Release Graphics Quality Types
export type GraphicsQuality = 'high' | 'balanced' | 'performance';

export type PlayerShopDemandTier = 'high' | 'medium' | 'low' | 'overpriced';

export interface PlayerShopListing {
  readonly slotIndex: number;
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
  readonly upgradeLevel: number;
  readonly enchantId?: EnchantId;
  readonly socketedGems?: readonly GemId[];
  readonly unitPriceCopper: number;
}

export interface PlayerShopSaleLog {
  readonly id: string;
  readonly buyerNpcId: NpcId;
  readonly buyerName: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly count: number;
  readonly totalCopper: number;
  readonly day: number;
  readonly minuteOfDay: number;
}

export interface PlayerShopState {
  readonly stallTile: { readonly x: number; readonly y: number } | null;
  readonly shopName: string;
  readonly isOpen: boolean;
  readonly vaultCopper: number;
  readonly listings: readonly PlayerShopListing[];
  readonly recentSales: readonly PlayerShopSaleLog[];
  readonly totalRevenueCopper: number;
  readonly totalItemsSold: number;
}

export interface PlayerShopSnapshot extends PlayerShopState {
  readonly maxListings: number;
  readonly settlementTierLabel: string;
  readonly isDay: boolean;
}

// v1.7.0 + v3.9.0 Dynamic Natural Weather Types
export type WeatherType =
  | 'clear'
  | 'rain'
  | 'storm'
  | 'snowstorm'
  | 'ashstorm'
  | 'snow_drift'
  | 'ash_breeze'
  | 'windy';

export interface WeatherState {
  readonly type: WeatherType;
  readonly remainingSec: number;
  readonly intensity: number;
}

export interface WeatherSaveData {
  readonly currentWeather: WeatherType;
  readonly remainingGameMinutes: number;
}

// v1.9.0 Mechanical Workbench, Separate Wire Layer & Animated Signal Circuits
export type TimerMode = 'off' | '1s' | '3s';

export interface WiringTimerState {
  readonly key: string;
  readonly tileX: number;
  readonly tileY: number;
  mode: TimerMode;
  elapsedMs: number;
}

export interface WirePulseNode {
  readonly x: number;
  readonly y: number;
  readonly hop: number;
}

export interface WirePulseWave {
  readonly id: number;
  readonly nodes: readonly WirePulseNode[];
  readonly maxHop: number;
  elapsedMs: number;
  readonly durationMs: number;
  readonly colorHex: number;
}

export interface WiringSaveData {
  readonly wiredTiles: readonly string[];
  readonly timers: readonly {
    readonly tileX: number;
    readonly tileY: number;
    readonly mode: TimerMode;
  }[];
}

// v3.4.2 Skippable & Replayable Interactive Tutorial Types
export type TutorialStatus = 'active' | 'completed' | 'skipped';

export type TutorialStepId =
  | 'move_dash'
  | 'gather_basic'
  | 'craft_station'
  | 'combat_magic'
  | 'inventory_tools'
  | 'codex_journal';

export interface TutorialStepReward {
  readonly xp: number;
  readonly copper: number;
  readonly items?: readonly {
    readonly itemId: string;
    readonly count: number;
    readonly rarity?: Rarity;
  }[];
  readonly label: string;
}

export interface TutorialStepDefinition {
  readonly id: TutorialStepId;
  readonly index: number;
  readonly title: string;
  readonly instruction: string;
  readonly shortHint: string;
  readonly targetCount: number;
  readonly reward: TutorialStepReward;
}

export interface TutorialState {
  readonly status: TutorialStatus;
  readonly currentStepIndex: number;
  readonly stepProgress: number;
  readonly completedStepIds: readonly TutorialStepId[];
  readonly rewardsClaimedStepIds: readonly TutorialStepId[];
  readonly isReplay: boolean;
}

export type AchievementCategoryId =
  | 'exploration'
  | 'crafting'
  | 'combat'
  | 'events'
  | 'mastery';

export interface AchievementDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: AchievementCategoryId;
  readonly icon: string;
  readonly secret?: boolean;
  readonly expertBadge?: boolean;
}

export interface AchievementStatsCounters {
  readonly totalKills: number;
  readonly veinMinerMaxBurst: number;
  readonly bloodMoonsSurvived: number;
  readonly invasionsRepelled: number;
  readonly turretsPlaced: number;
  readonly meteorOreCollected: number;
  readonly craftedLegendaryCount: number;
  readonly expertBossDefeatedCount: number;
  readonly expertBalanceLordDefeated: boolean;
  readonly dimensionalLinkCreated: boolean;
  readonly enteredDeepAbyss?: boolean;
  readonly unlockedBiomeDungeonCount?: number;
  readonly clearedMiniBossIds?: readonly string[];
}

export interface AchievementsSaveData {
  readonly unlockedIds: readonly string[];
  readonly unlockedAt: Readonly<Record<string, number>>;
  readonly stats?: AchievementStatsCounters;
}

export interface AchievementToastPayload {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly timestamp: number;
}
