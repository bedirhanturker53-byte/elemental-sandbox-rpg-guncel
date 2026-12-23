import type {
  AchievementsSaveData,
  BiomeId,
  ChestData,
  ChunkDeltaEntry,
  EnchantId,
  EquipmentState,
  GameDifficulty,
  InventorySlot,
  LastDeathPos,
  SaveData,
  TileCoord,
  TutorialState,
  WorldPlayableBounds,
  WorldSize,
} from '../data/types';
import { getEnchantById } from '../data/EnchantRegistry';
import {
  AMMO_SLOTS_SIZE,
  createEmptyEquipmentState,
  EQUIPMENT_SLOT_KEYS,
  HOTBAR_SIZE,
  MAIN_INVENTORY_SIZE,
} from '../systems/InventorySystem';
import {
  MAX_MAIN_INVENTORY_SIZE,
  resolveMainInventoryCapacity,
  SPECIALTY_POUCH_SIZE,
} from '../systems/bagStorageLogic';
import { normalizeUnlockedSpellIds } from '../data/SpellRegistry';
import { normalizeDisplayStands, normalizeTurretStates } from '../systems/baseDefenseLogic';
import { normalizeAchievementsSaveData } from '../systems/achievementLogic';
import { normalizeDifficultyId } from '../systems/difficultyLogic';
import { sanitizeSlotForQualityPolicy } from '../systems/itemQualityLogic';
import { normalizeActiveFoodBuffs } from '../systems/lifeSystemsLogic';
import { normalizePlayerShopSaveData } from '../systems/playerShopLogic';
import { normalizeTutorialState } from '../systems/tutorialLogic';
import { clampUpgradeLevel, normalizeSocketedGems } from '../systems/upgradeGemLogic';
import { normalizeWeatherSaveData, normalizeWeatherState } from '../systems/weatherLogic';
import { normalizeWiringSaveData } from '../systems/wiringLogic';
import { normalizeWorldEventState } from '../systems/worldEventLogic';
import { getV8WorldSpec } from '../systems/worldBarrierLogic';
import { normalizeDungeonProgress } from '../world/biomeDungeonLogic';
import { WORLD_DIMENSIONS } from '../world/WorldData';
import { DEFAULT_WORLD_SEED, GENERATOR_VERSION } from '../world/WorldGenerator';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const DEFAULT_WORLD_NAME = 'Kadim Dünya';

export function normalizeWorldName(raw: unknown): string {
  if (typeof raw !== 'string') {
    return DEFAULT_WORLD_NAME;
  }
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : DEFAULT_WORLD_NAME;
}

export type SaveMigrationStep = (rawRecord: Record<string, unknown>) => Record<string, unknown>;

export interface MigrationResult {
  readonly data: SaveData;
  readonly migratedFromVersion: number;
  readonly stepsApplied: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeEnchantId(raw: unknown): EnchantId | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const found = getEnchantById(raw);
  return found ? found.id : undefined;
}

const VALID_RARITIES = new Set<string>([
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
]);

function normalizeRarity(raw: unknown): InventorySlot['rarity'] {
  return typeof raw === 'string' && VALID_RARITIES.has(raw)
    ? (raw as InventorySlot['rarity'])
    : 'common';
}

function normalizeOptionalRolledRarity(raw: unknown): InventorySlot['rolledRarity'] {
  return typeof raw === 'string' && VALID_RARITIES.has(raw)
    ? (raw as InventorySlot['rarity'])
    : undefined;
}

function normalizeOptionalPurity(raw: unknown): InventorySlot['purity'] {
  return raw === 'pure' || raw === 'flawless' ? raw : undefined;
}

/**
 * v4.0.1 Backward-compatible legacy item ID consolidation:
 * Preserves all player fishing rods across v0.3.3 - v4.0.0 saves without data loss.
 */
const LEGACY_ITEM_ID_REMAP: Readonly<Record<string, string>> = Object.freeze({
  basic_fishing_rod: 'wooden_fishing_rod',
  advanced_fishing_rod: 'iron_fishing_rod',
});

export function remapLegacyItemId(itemId: string): string {
  return LEGACY_ITEM_ID_REMAP[itemId] ?? itemId;
}

function normalizeSlotArray(raw: unknown, size: number): Array<InventorySlot | null> {
  const out = new Array<InventorySlot | null>(size).fill(null);
  if (!Array.isArray(raw)) {
    return out;
  }
  const len = Math.min(size, raw.length);
  for (let i = 0; i < len; i += 1) {
    const item = raw[i];
    if (
      isPlainObject(item) &&
      typeof item.itemId === 'string' &&
      typeof item.count === 'number' &&
      item.count > 0
    ) {
      const enchantId = normalizeEnchantId(item.enchantId);
      const socketedGems = normalizeSocketedGems(item.socketedGems);
      const rolledRarity = normalizeOptionalRolledRarity(item.rolledRarity);
      const purity = normalizeOptionalPurity(item.purity);
      const migratedId = remapLegacyItemId(item.itemId);
      out[i] = sanitizeSlotForQualityPolicy({
        itemId: migratedId,
        count: Math.floor(item.count),
        rarity: normalizeRarity(item.rarity),
        ...(rolledRarity ? { rolledRarity } : {}),
        ...(purity ? { purity } : {}),
        upgradeLevel: clampUpgradeLevel(
          typeof item.upgradeLevel === 'number' ? item.upgradeLevel : 0
        ),
        ...(enchantId ? { enchantId } : {}),
        ...(socketedGems && socketedGems.length > 0 ? { socketedGems } : {}),
      });
    }
  }
  return out;
}

function normalizeEquipment(raw: unknown): EquipmentState {
  const eq = createEmptyEquipmentState();
  if (!isPlainObject(raw)) {
    return eq;
  }
  for (const key of EQUIPMENT_SLOT_KEYS) {
    const candidate = raw[key];
    if (
      isPlainObject(candidate) &&
      typeof candidate.itemId === 'string' &&
      typeof candidate.count === 'number' &&
      candidate.count > 0
    ) {
      const enchantId = normalizeEnchantId(candidate.enchantId);
      const socketedGems = normalizeSocketedGems(candidate.socketedGems);
      const rolledRarity = normalizeOptionalRolledRarity(candidate.rolledRarity);
      const purity = normalizeOptionalPurity(candidate.purity);
      const migratedId = remapLegacyItemId(candidate.itemId);
      eq[key] = sanitizeSlotForQualityPolicy({
        itemId: migratedId,
        count: key === 'offhand' ? Math.max(1, Math.min(999, Math.floor(candidate.count))) : 1,
        rarity: normalizeRarity(candidate.rarity),
        ...(rolledRarity ? { rolledRarity } : {}),
        ...(purity ? { purity } : {}),
        upgradeLevel: clampUpgradeLevel(
          typeof candidate.upgradeLevel === 'number' ? candidate.upgradeLevel : 0
        ),
        ...(enchantId ? { enchantId } : {}),
        ...(socketedGems && socketedGems.length > 0 ? { socketedGems } : {}),
      });
    }
  }
  return eq;
}

function normalizeLastDeathPos(raw: unknown): LastDeathPos | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  if (
    typeof raw.x !== 'number' ||
    !Number.isFinite(raw.x) ||
    typeof raw.y !== 'number' ||
    !Number.isFinite(raw.y)
  ) {
    return null;
  }
  const day =
    typeof raw.day === 'number' && Number.isFinite(raw.day)
      ? Math.max(1, Math.floor(raw.day))
      : 1;
  return {
    x: Math.floor(raw.x),
    y: Math.floor(raw.y),
    day,
  };
}

function normalizeLinkedChestPos(raw: unknown): TileCoord | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  if (
    typeof raw.x !== 'number' ||
    !Number.isFinite(raw.x) ||
    typeof raw.y !== 'number' ||
    !Number.isFinite(raw.y)
  ) {
    return null;
  }
  return {
    x: Math.floor(raw.x),
    y: Math.floor(raw.y),
  };
}

function resolveMigratedMainCapacity(rawMain: unknown, equipment: EquipmentState): number {
  const eqCap = resolveMainInventoryCapacity(equipment.backpack?.itemId);
  const rawLen = Array.isArray(rawMain) ? rawMain.length : MAIN_INVENTORY_SIZE;
  return Math.max(
    MAIN_INVENTORY_SIZE,
    Math.min(MAX_MAIN_INVENTORY_SIZE, Math.max(eqCap, rawLen))
  );
}

function normalizeChests(raw: unknown): ChestData[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: ChestData[] = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) {
      continue;
    }
    const slotList = Array.isArray(entry.slots) ? entry.slots : [];
    out.push({
      ...(entry as unknown as ChestData),
      slots: normalizeSlotArray(slotList, slotList.length),
    });
  }
  return out;
}

/**
 * Sample v0 -> v1 migration: upgrades legacy Phase 3.2 hotbar-only / flat saves to V1.8.1 schema v1.
 */
function migrateV0ToV1(raw: Record<string, unknown>): Record<string, unknown> {
  const legacyMeta = isPlainObject(raw.metadata) ? raw.metadata : {};
  const legacyPlayer = isPlainObject(raw.player) ? raw.player : {};
  const legacyInv = isPlainObject(raw.inventory) ? raw.inventory : {};
  const legacyTime = isPlainObject(raw.gameTime) ? raw.gameTime : {};
  const legacyProg = isPlainObject(raw.progression) ? raw.progression : {};

  const rawSize = legacyMeta.worldSize ?? raw.worldSize;
  const worldSize: WorldSize =
    rawSize === 'small' || rawSize === 'medium' || rawSize === 'large' ? rawSize : 'medium';

  const difficulty: GameDifficulty = normalizeDifficultyId(legacyMeta.difficulty);
  const worldName = normalizeWorldName(legacyMeta.worldName ?? raw.worldName);

  const hotbarSource = legacyInv.hotbar ?? raw.hotbar;
  const mainSource = legacyInv.main ?? raw.mainInventory;
  const equipmentSource = legacyInv.equipment ?? raw.equipment;

  const worldSeed =
    typeof legacyMeta.worldSeed === 'number'
      ? legacyMeta.worldSeed
      : typeof raw.worldSeed === 'number'
        ? raw.worldSeed
        : DEFAULT_WORLD_SEED;

  return {
    id: typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : 'autosave_main',
    metadata: {
      saveSchemaVersion: 1,
      generatorVersion:
        typeof legacyMeta.generatorVersion === 'number'
          ? legacyMeta.generatorVersion
          : GENERATOR_VERSION,
      worldSeed,
      worldSize,
      worldName,
      difficulty,
      gameVersion: typeof legacyMeta.gameVersion === 'string' ? legacyMeta.gameVersion : '0.3.3',
      ...(legacyMeta.dungeonVersion === 1 ||
      legacyMeta.dungeonVersion === 2 ||
      legacyMeta.dungeonVersion === 3 ||
      legacyMeta.dungeonVersion === 4 ||
      legacyMeta.dungeonVersion === 5
        ? { dungeonVersion: legacyMeta.dungeonVersion }
        : {}),
      ...(legacyMeta.worldGenVersion === 2 ||
      legacyMeta.worldGenVersion === 3 ||
      legacyMeta.worldGenVersion === 4 ||
      legacyMeta.worldGenVersion === 5 ||
      legacyMeta.worldGenVersion === 6 ||
      legacyMeta.worldGenVersion === 7 ||
      legacyMeta.worldGenVersion === 8 ||
      legacyMeta.worldGenVersion === 9 ||
      legacyMeta.worldGenVersion === 10
        ? { worldGenVersion: legacyMeta.worldGenVersion }
        : {}),
      savedAtIso:
        typeof legacyMeta.savedAtIso === 'string'
          ? legacyMeta.savedAtIso
          : new Date().toISOString(),
      ...(legacyMeta.devToolsUsed === true ? { devToolsUsed: true } : {}),
    },
    gameTime: {
      day: typeof legacyTime.day === 'number' ? Math.max(1, Math.floor(legacyTime.day)) : 1,
      minuteOfDay:
        typeof legacyTime.minuteOfDay === 'number'
          ? ((Math.floor(legacyTime.minuteOfDay) % 1440) + 1440) % 1440
          : 660,
      timePaused: Boolean(legacyTime.timePaused),
    },
    player: {
      x: typeof legacyPlayer.x === 'number' ? legacyPlayer.x : 12808,
      y: typeof legacyPlayer.y === 'number' ? legacyPlayer.y : 1968,
      facing: legacyPlayer.facing === 'left' ? 'left' : 'right',
      ...(typeof legacyPlayer.level === 'number' ? { level: legacyPlayer.level } : {}),
      ...(typeof legacyPlayer.xp === 'number' ? { xp: legacyPlayer.xp } : {}),
      ...(typeof legacyPlayer.unspentStatPoints === 'number'
        ? { unspentStatPoints: legacyPlayer.unspentStatPoints }
        : {}),
      ...(isPlainObject(legacyPlayer.baseStats) ? { baseStats: legacyPlayer.baseStats } : {}),
      ...(typeof legacyPlayer.hp === 'number' ? { hp: legacyPlayer.hp } : {}),
      ...(typeof legacyPlayer.mana === 'number' ? { mana: legacyPlayer.mana } : {}),
      ...(Array.isArray(legacyPlayer.activeSpells)
        ? {
            activeSpells: legacyPlayer.activeSpells.map((s) =>
              typeof s === 'string' ? s : null
            ),
          }
        : {}),
      ...(Array.isArray(legacyPlayer.unlockedSpellIds)
        ? {
            unlockedSpellIds: normalizeUnlockedSpellIds(
              legacyPlayer.unlockedSpellIds.filter((s): s is string => typeof s === 'string')
            ),
          }
        : {}),
      ...(isPlainObject(legacyPlayer.wallet)
        ? {
            wallet: {
              copper:
                typeof legacyPlayer.wallet.copper === 'number'
                  ? Math.max(0, Math.floor(legacyPlayer.wallet.copper))
                  : 0,
              ancientTokens:
                typeof legacyPlayer.wallet.ancientTokens === 'number'
                  ? Math.max(0, Math.floor(legacyPlayer.wallet.ancientTokens))
                  : 0,
            },
          }
        : {}),
    },
    inventory: (() => {
      const normEquipment = normalizeEquipment(equipmentSource);
      const mainCap = resolveMigratedMainCapacity(mainSource, normEquipment);
      return {
        hotbar: normalizeSlotArray(hotbarSource, HOTBAR_SIZE),
        main: normalizeSlotArray(mainSource, mainCap),
        ammoSlots: normalizeSlotArray(legacyInv.ammoSlots, AMMO_SLOTS_SIZE),
        selectedIndex:
          typeof legacyInv.selectedIndex === 'number'
            ? Math.max(0, Math.min(HOTBAR_SIZE - 1, Math.floor(legacyInv.selectedIndex)))
            : 0,
        equipment: normEquipment,
        oreBagSlots: normalizeSlotArray(legacyInv.oreBagSlots, SPECIALTY_POUCH_SIZE),
        herbBagSlots: normalizeSlotArray(legacyInv.herbBagSlots, SPECIALTY_POUCH_SIZE),
        oreBagAutoPickup:
          typeof legacyInv.oreBagAutoPickup === 'boolean' ? legacyInv.oreBagAutoPickup : true,
        herbBagAutoPickup:
          typeof legacyInv.herbBagAutoPickup === 'boolean' ? legacyInv.herbBagAutoPickup : true,
        linkedChestPos: normalizeLinkedChestPos(legacyInv.linkedChestPos),
      };
    })(),
    chests: Array.isArray(raw.chests) ? (raw.chests as ChestData[]) : [],
    worldDelta: Array.isArray(raw.worldDelta) ? (raw.worldDelta as ChunkDeltaEntry[]) : [],
    progression: {
      discoveredBiomes: Array.isArray(legacyProg.discoveredBiomes)
        ? (legacyProg.discoveredBiomes as BiomeId[])
        : ['starter_forest'],
      discoveredRegions:
        typeof legacyProg.discoveredRegions === 'number' ? legacyProg.discoveredRegions : 1,
      ...(Array.isArray(legacyProg.unlockedRecipeIds)
        ? { unlockedRecipeIds: legacyProg.unlockedRecipeIds.filter((id): id is string => typeof id === 'string') }
        : {}),
      ...(Array.isArray(legacyProg.favoriteRecipeIds)
        ? { favoriteRecipeIds: legacyProg.favoriteRecipeIds.filter((id): id is string => typeof id === 'string') }
        : {}),
      ...(Array.isArray(legacyProg.trackedRecipeIds)
        ? { trackedRecipeIds: legacyProg.trackedRecipeIds.filter((id): id is string => typeof id === 'string') }
        : {}),
      ...(typeof legacyProg.useNearbyChests === 'boolean'
        ? { useNearbyChests: legacyProg.useNearbyChests }
        : {}),
      ...(legacyProg.purityPreference === 'standard_first' ||
      legacyProg.purityPreference === 'pure_first'
        ? { purityPreference: legacyProg.purityPreference }
        : {}),
      defeatedBossIds: Array.isArray(legacyProg.defeatedBossIds)
        ? legacyProg.defeatedBossIds.filter((id): id is string => typeof id === 'string')
        : [],
      worldFlags: Array.isArray(legacyProg.worldFlags)
        ? legacyProg.worldFlags.filter((flag): flag is string => typeof flag === 'string')
        : [],
    },
    ...(isPlainObject(raw.exploration) ? { exploration: raw.exploration } : {}),
    ...(isPlainObject(raw.dungeons) ? { dungeons: raw.dungeons } : {}),
    ...(isPlainObject(raw.npcs) ? { npcs: raw.npcs } : {}),
    ...(isPlainObject(raw.quests) ? { quests: raw.quests } : {}),
    ...(isPlainObject(raw.worldEvents) ? { worldEvents: raw.worldEvents } : {}),
    ...(isPlainObject(raw.lifeSystems) ? { lifeSystems: raw.lifeSystems } : {}),
    ...(isPlainObject(raw.collection) ? { collection: raw.collection } : {}),
    ...(isPlainObject(raw.playerShop) ? { playerShop: raw.playerShop } : {}),
    ...(isPlainObject(raw.weather) ? { weather: raw.weather } : {}),
    ...(isPlainObject(raw.wiring) ? { wiring: raw.wiring } : {}),
    ...(isPlainObject(raw.turretStates) ? { turretStates: raw.turretStates } : {}),
    ...(isPlainObject(raw.displayStands) ? { displayStands: raw.displayStands } : {}),
    ...(isPlainObject(raw.tutorial) ? { tutorial: raw.tutorial } : {}),
    ...(normalizeLastDeathPos(raw.lastDeathPos)
      ? { lastDeathPos: normalizeLastDeathPos(raw.lastDeathPos) }
      : {}),
    ...(isPlainObject(raw.achievements)
      ? { achievements: normalizeAchievementsSaveData(raw.achievements as Partial<AchievementsSaveData>) }
      : {}),
  };
}

export class MigrationManager {
  private readonly steps = new Map<number, SaveMigrationStep>();

  public constructor() {
    this.registerMigration(0, migrateV0ToV1);
  }

  public registerMigration(fromVersion: number, step: SaveMigrationStep): void {
    this.steps.set(fromVersion, step);
  }

  public migrate(raw: unknown): MigrationResult {
    if (!isPlainObject(raw)) {
      throw new Error('Kayıt verisi geçerli bir nesne değil.');
    }

    const meta = isPlainObject(raw.metadata) ? raw.metadata : null;
    const rawVersion =
      meta && typeof meta.saveSchemaVersion === 'number'
        ? meta.saveSchemaVersion
        : typeof raw.saveSchemaVersion === 'number'
          ? raw.saveSchemaVersion
          : null;

    if (rawVersion === null || !Number.isInteger(rawVersion) || rawVersion < 0) {
      throw new Error('Kayıt dosyasında geçerli bir saveSchemaVersion alanı bulunamadı.');
    }

    if (rawVersion > CURRENT_SAVE_SCHEMA_VERSION) {
      throw new Error(
        `Kayıt sürümü (v${rawVersion}) desteklenen sürümden (v${CURRENT_SAVE_SCHEMA_VERSION}) daha yeni.`
      );
    }

    let working: Record<string, unknown> = { ...raw };
    let version = rawVersion;
    let stepsApplied = 0;

    while (version < CURRENT_SAVE_SCHEMA_VERSION) {
      const step = this.steps.get(version);
      if (!step) {
        throw new Error(`v${version} -> v${version + 1} için kayıt göç adımı tanımlı değil.`);
      }
      working = step(working);
      version += 1;
      stepsApplied += 1;
    }

    const workingMeta = isPlainObject(working.metadata) ? working.metadata : null;
    if (workingMeta) {
      working = {
        ...working,
        metadata: {
          ...workingMeta,
          worldName: normalizeWorldName(workingMeta.worldName),
          difficulty: normalizeDifficultyId(workingMeta.difficulty),
          ...(workingMeta.dungeonVersion === 1 ||
          workingMeta.dungeonVersion === 2 ||
          workingMeta.dungeonVersion === 3 ||
          workingMeta.dungeonVersion === 4 ||
          workingMeta.dungeonVersion === 5
            ? { dungeonVersion: workingMeta.dungeonVersion }
            : {}),
          ...(workingMeta.worldGenVersion === 2 ||
          workingMeta.worldGenVersion === 3 ||
          workingMeta.worldGenVersion === 4 ||
          workingMeta.worldGenVersion === 5 ||
          workingMeta.worldGenVersion === 6 ||
          workingMeta.worldGenVersion === 7 ||
          workingMeta.worldGenVersion === 8 ||
          workingMeta.worldGenVersion === 9 ||
          workingMeta.worldGenVersion === 10
            ? { worldGenVersion: workingMeta.worldGenVersion }
            : {}),
          ...(workingMeta.devToolsUsed === true ? { devToolsUsed: true } : {}),
        },
      };
    }

    const workingPlayer = isPlainObject(working.player) ? working.player : null;
    if (workingPlayer && Array.isArray(workingPlayer.unlockedSpellIds)) {
      working = {
        ...working,
        player: {
          ...workingPlayer,
          unlockedSpellIds: normalizeUnlockedSpellIds(
            workingPlayer.unlockedSpellIds.filter((s): s is string => typeof s === 'string')
          ),
        },
      };
    }

    const workingInventory = isPlainObject(working.inventory) ? working.inventory : null;
    if (workingInventory) {
      const normEquipment = normalizeEquipment(workingInventory.equipment);
      const mainCap = resolveMigratedMainCapacity(workingInventory.main, normEquipment);
      working = {
        ...working,
        inventory: {
          hotbar: normalizeSlotArray(workingInventory.hotbar, HOTBAR_SIZE),
          main: normalizeSlotArray(workingInventory.main, mainCap),
          ammoSlots: normalizeSlotArray(workingInventory.ammoSlots, AMMO_SLOTS_SIZE),
          selectedIndex:
            typeof workingInventory.selectedIndex === 'number'
              ? Math.max(0, Math.min(HOTBAR_SIZE - 1, Math.floor(workingInventory.selectedIndex)))
              : 0,
          equipment: normEquipment,
          oreBagSlots: normalizeSlotArray(workingInventory.oreBagSlots, SPECIALTY_POUCH_SIZE),
          herbBagSlots: normalizeSlotArray(workingInventory.herbBagSlots, SPECIALTY_POUCH_SIZE),
          oreBagAutoPickup:
            typeof workingInventory.oreBagAutoPickup === 'boolean'
              ? workingInventory.oreBagAutoPickup
              : true,
          herbBagAutoPickup:
            typeof workingInventory.herbBagAutoPickup === 'boolean'
              ? workingInventory.herbBagAutoPickup
              : true,
          linkedChestPos: normalizeLinkedChestPos(workingInventory.linkedChestPos),
        },
      };
    }

    if (Array.isArray(working.chests)) {
      working = {
        ...working,
        chests: normalizeChests(working.chests),
      };
    }

    if (isPlainObject(working.collection) && Array.isArray(working.collection.discoveredItemIds)) {
      const remappedSet = new Set<string>();
      for (const rawId of working.collection.discoveredItemIds) {
        if (typeof rawId === 'string') {
          remappedSet.add(remapLegacyItemId(rawId));
        }
      }
      working = {
        ...working,
        collection: {
          ...working.collection,
          discoveredItemIds: Array.from(remappedSet),
        },
      };
    }

    if (working.progression && typeof working.progression === 'object') {
      const prog = working.progression as Record<string, unknown>;
      working = {
        ...working,
        progression: {
          ...prog,
          purityPreference: prog.purityPreference === 'pure_first' ? 'pure_first' : 'standard_first',
        },
      };
    }

    if (working.playerShop !== undefined && working.playerShop !== null) {
      const normalizedShop = normalizePlayerShopSaveData(working.playerShop);
      working = {
        ...working,
        playerShop: normalizedShop,
      };
    }

    if (working.weather !== undefined && working.weather !== null) {
      working = {
        ...working,
        weather: normalizeWeatherSaveData(working.weather),
      };
    }

    if (working.weatherState !== undefined && working.weatherState !== null) {
      working = {
        ...working,
        weatherState: normalizeWeatherState(working.weatherState),
      };
    }

    if (Array.isArray(working.activeFoodBuffs)) {
      working = {
        ...working,
        activeFoodBuffs: normalizeActiveFoodBuffs(
          working.activeFoodBuffs as readonly Partial<import('../data/types').ActiveMealBuff>[]
        ),
      };
    }

    if (isPlainObject(working.lifeSystems) && Array.isArray(working.lifeSystems.activeFoodBuffs)) {
      working = {
        ...working,
        lifeSystems: {
          ...working.lifeSystems,
          activeFoodBuffs: normalizeActiveFoodBuffs(
            working.lifeSystems.activeFoodBuffs as readonly Partial<
              import('../data/types').ActiveMealBuff
            >[]
          ),
        },
      };
    }

    if (working.wiring !== undefined && working.wiring !== null) {
      working = {
        ...working,
        wiring: normalizeWiringSaveData(working.wiring),
      };
    }

    if (working.turretStates !== undefined && working.turretStates !== null) {
      working = {
        ...working,
        turretStates: normalizeTurretStates(working.turretStates),
      };
    }

    if (working.displayStands !== undefined && working.displayStands !== null) {
      working = {
        ...working,
        displayStands: normalizeDisplayStands(working.displayStands),
      };
    }

    if (isPlainObject(working.worldEvents)) {
      const rawWorldEventState = working.worldEvents.worldEventState;
      working = {
        ...working,
        worldEvents: {
          ...working.worldEvents,
          worldEventState: normalizeWorldEventState(
            isPlainObject(rawWorldEventState)
              ? (rawWorldEventState as Partial<import('../data/types').WorldEventState>)
              : undefined
          ),
        },
      };
    }

    const normalizedLastDeathPos = normalizeLastDeathPos(working.lastDeathPos);
    const hasAchievements = isPlainObject(working.achievements);
    const metaForBounds = isPlainObject(working.metadata) ? working.metadata : null;
    const sizeForBounds: WorldSize =
      metaForBounds?.worldSize === 'small' ||
      metaForBounds?.worldSize === 'medium' ||
      metaForBounds?.worldSize === 'large'
        ? metaForBounds.worldSize
        : 'medium';
    const isV8Save =
      metaForBounds?.worldGenVersion === 8 ||
      metaForBounds?.worldGenVersion === 9 ||
      metaForBounds?.worldGenVersion === 10;
    const fallbackBounds: WorldPlayableBounds = isV8Save
      ? {
          innerMinX: getV8WorldSpec(sizeForBounds).innerMinX,
          innerMaxX: getV8WorldSpec(sizeForBounds).innerMaxX,
        }
      : {
          innerMinX: 0,
          innerMaxX: WORLD_DIMENSIONS[sizeForBounds].width,
        };
    const rawBounds = isPlainObject(working.worldPlayableBounds)
      ? working.worldPlayableBounds
      : null;
    const normalizedBounds: WorldPlayableBounds =
      rawBounds &&
      typeof rawBounds.innerMinX === 'number' &&
      Number.isFinite(rawBounds.innerMinX) &&
      typeof rawBounds.innerMaxX === 'number' &&
      Number.isFinite(rawBounds.innerMaxX) &&
      rawBounds.innerMaxX > rawBounds.innerMinX
        ? {
            innerMinX: Math.max(0, Math.floor(rawBounds.innerMinX)),
            innerMaxX: Math.floor(rawBounds.innerMaxX),
          }
        : fallbackBounds;
    const normalizedOuterUnlocked =
      typeof working.outerRealmsUnlocked === 'boolean'
        ? working.outerRealmsUnlocked
        : !isV8Save;

    working = {
      ...working,
      outerRealmsUnlocked: normalizedOuterUnlocked,
      worldPlayableBounds: normalizedBounds,
      lastDeathPos: normalizedLastDeathPos,
      ...(hasAchievements
        ? {
            achievements: normalizeAchievementsSaveData(
              working.achievements as Partial<AchievementsSaveData>
            ),
          }
        : {}),
      ...(isPlainObject(working.dungeonProgress)
        ? {
            dungeonProgress: normalizeDungeonProgress(working.dungeonProgress),
          }
        : {}),
      tutorial: normalizeTutorialState(
        isPlainObject(working.tutorial) ? (working.tutorial as Partial<TutorialState>) : undefined,
        { isLegacySave: true }
      ),
    };

    return {
      data: working as unknown as SaveData,
      migratedFromVersion: rawVersion,
      stepsApplied,
    };
  }
}

export const migrationManager = new MigrationManager();
