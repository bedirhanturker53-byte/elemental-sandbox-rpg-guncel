import { isBlockSolid } from '../data/BlockRegistry';
import type { AnimalDefinition, AnimalRuntimeState, AnimalTypeId } from '../data/types';
import type { WorldData } from '../world/WorldData';

export const ANIMAL_POOL_CAPACITY = 12;
export const ANIMAL_FEED_DURATION_MINUTES = 480; // 8 game hours
export const HUSBANDRY_COLLECT_XP = 18;
export const MIN_UNFED_HAPPINESS = 15;
export const MAX_ANIMAL_HAPPINESS = 100;
export const DEFAULT_ANIMAL_HAPPINESS = 65;
export const SHELTER_PRODUCTION_BONUS = 1.25;
export const ELEMENT_BIOME_PRODUCTION_BONUS = 1.3;

export function isAnimalFed(animal: AnimalRuntimeState, totalGameMinutes: number): boolean {
  return animal.fedUntilTotalMinutes > totalGameMinutes;
}

/**
 * An animal is considered sheltered if it stands in front of a placed background wall
 * OR has a solid roof block 1..5 tiles above it.
 */
export function isAnimalSheltered(world: WorldData, tileX: number, tileY: number): boolean {
  if (!world.inBounds(tileX, tileY)) {
    return false;
  }
  if (world.getBg(tileX, tileY) > 0) {
    return true;
  }
  for (let dy = 1; dy <= 5; dy += 1) {
    const checkY = tileY - dy;
    if (checkY < 0) {
      break;
    }
    if (isBlockSolid(world.getFg(tileX, checkY))) {
      return true;
    }
  }
  return false;
}

export function getHusbandryProductionSpeedMultiplier(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round((1 + (safeLevel - 1) * 0.06) * 1000) / 1000;
}

export function getHusbandryBonusProductChance(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.min(0.5, Math.round((safeLevel - 1) * 0.06 * 1000) / 1000);
}

export function feedAnimalState(
  animal: AnimalRuntimeState,
  totalGameMinutes: number
): AnimalRuntimeState {
  const baseMinutes = Math.max(totalGameMinutes, animal.fedUntilTotalMinutes);
  const maxFedUntil = totalGameMinutes + ANIMAL_FEED_DURATION_MINUTES * 2;
  const nextFedUntil = Math.min(maxFedUntil, baseMinutes + ANIMAL_FEED_DURATION_MINUTES);
  const nextHappiness = Math.min(
    MAX_ANIMAL_HAPPINESS,
    Math.round((animal.happiness + 20) * 10) / 10
  );

  return {
    ...animal,
    fedUntilTotalMinutes: nextFedUntil,
    happiness: nextHappiness,
  };
}

/**
 * Advances animal happiness and production over deltaGameMinutes.
 * MASTER_GDD 14.2 invariant: unfed animals lose happiness down to MIN_UNFED_HAPPINESS (15)
 * and pause production, but NEVER die or disappear automatically.
 */
export function advanceAnimalState(
  animal: AnimalRuntimeState,
  def: AnimalDefinition,
  deltaGameMinutes: number,
  totalGameMinutes: number,
  sheltered: boolean,
  husbandryMasteryLevel: number,
  biomeMatchesElement: boolean = false
): AnimalRuntimeState {
  if (deltaGameMinutes <= 0) {
    return animal.sheltered === sheltered ? animal : { ...animal, sheltered };
  }

  const fed = isAnimalFed(animal, totalGameMinutes);

  if (!fed) {
    const decayedHappiness = Math.max(
      MIN_UNFED_HAPPINESS,
      Math.round((animal.happiness - 0.05 * deltaGameMinutes) * 10) / 10
    );
    return {
      ...animal,
      happiness: decayedHappiness,
      sheltered,
    };
  }

  const happinessGainPerMin = 0.025 + (sheltered ? 0.015 : 0);
  const nextHappiness = Math.min(
    MAX_ANIMAL_HAPPINESS,
    Math.round((animal.happiness + happinessGainPerMin * deltaGameMinutes) * 10) / 10
  );

  if (animal.productReady) {
    return {
      ...animal,
      happiness: nextHappiness,
      sheltered,
    };
  }

  const shelterMultiplier = sheltered ? SHELTER_PRODUCTION_BONUS : 1.0;
  const elementBiomeMultiplier = biomeMatchesElement ? ELEMENT_BIOME_PRODUCTION_BONUS : 1.0;
  const happinessMultiplier = 0.75 + (nextHappiness / MAX_ANIMAL_HAPPINESS) * 0.5;
  const masteryMultiplier = getHusbandryProductionSpeedMultiplier(husbandryMasteryLevel);
  const deltaProgress =
    (deltaGameMinutes / Math.max(1, def.productionMinutes)) *
    shelterMultiplier *
    elementBiomeMultiplier *
    happinessMultiplier *
    masteryMultiplier;

  const nextProgress = Math.min(1, Math.round((animal.productionProgress + deltaProgress) * 10000) / 10000);
  const productReady = nextProgress >= 1;

  return {
    ...animal,
    happiness: nextHappiness,
    productionProgress: nextProgress,
    productReady,
    sheltered,
  };
}

export interface AnimalProductCollectionResult {
  readonly collected: boolean;
  readonly nextAnimal: AnimalRuntimeState;
  readonly itemId: string;
  readonly count: number;
  readonly bonusTriggered: boolean;
}

export function collectAnimalProduct(
  animal: AnimalRuntimeState,
  def: AnimalDefinition,
  husbandryMasteryLevel: number,
  randomFn: () => number = Math.random
): AnimalProductCollectionResult {
  if (!animal.productReady) {
    return {
      collected: false,
      nextAnimal: animal,
      itemId: def.productItemId,
      count: 0,
      bonusTriggered: false,
    };
  }

  const bonusChance = getHusbandryBonusProductChance(husbandryMasteryLevel);
  const bonusTriggered = bonusChance > 0 && randomFn() < bonusChance;
  const count = bonusTriggered ? 2 : 1;

  const nextAnimal: AnimalRuntimeState = {
    ...animal,
    productionProgress: 0,
    productReady: false,
    happiness: Math.min(MAX_ANIMAL_HAPPINESS, Math.round((animal.happiness + 4) * 10) / 10),
  };

  return {
    collected: true,
    nextAnimal,
    itemId: def.productItemId,
    count,
    bonusTriggered,
  };
}

function isValidAnimalTypeId(value: unknown): value is AnimalTypeId {
  return (
    value === 'chicken' ||
    value === 'cow' ||
    value === 'fire_ram' ||
    value === 'water_deer' ||
    value === 'cloud_goat' ||
    value === 'crystal_beetle'
  );
}

export function normalizeAnimalsSaveData(
  raw: readonly AnimalRuntimeState[] | undefined
): AnimalRuntimeState[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const out: AnimalRuntimeState[] = [];
  const seenIds = new Set<string>();

  for (const item of raw) {
    if (out.length >= ANIMAL_POOL_CAPACITY) {
      break;
    }
    if (!item || typeof item !== 'object') {
      continue;
    }
    if (!isValidAnimalTypeId(item.typeId)) {
      continue;
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0 || seenIds.has(item.id)) {
      continue;
    }
    if (!Number.isFinite(item.x) || !Number.isFinite(item.y)) {
      continue;
    }

    seenIds.add(item.id);
    const clampedProgress = Number.isFinite(item.productionProgress)
      ? Math.max(0, Math.min(1, item.productionProgress))
      : 0;
    const productReady = Boolean(item.productReady) || clampedProgress >= 1;
    const clampedHappiness = Number.isFinite(item.happiness)
      ? Math.max(MIN_UNFED_HAPPINESS, Math.min(MAX_ANIMAL_HAPPINESS, item.happiness))
      : DEFAULT_ANIMAL_HAPPINESS;
    const fedUntil = Number.isFinite(item.fedUntilTotalMinutes)
      ? Math.max(0, item.fedUntilTotalMinutes)
      : 0;

    out.push({
      id: item.id,
      typeId: item.typeId,
      x: Math.round(item.x * 10) / 10,
      y: Math.round(item.y * 10) / 10,
      happiness: Math.round(clampedHappiness * 10) / 10,
      fedUntilTotalMinutes: fedUntil,
      productionProgress: productReady ? 1 : clampedProgress,
      productReady,
      sheltered: Boolean(item.sheltered),
    });
  }

  return out;
}
