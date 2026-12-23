import { getAnimalById } from '../data/AnimalRegistry';
import { getBiomeByNumericId } from '../data/ElementRegistry';
import type { AnimalRuntimeState, AnimalTypeId } from '../data/types';
import { TILE_SIZE } from '../game/entities/playerPhysics';
import type { WorldData } from '../world/WorldData';
import {
  ANIMAL_POOL_CAPACITY,
  DEFAULT_ANIMAL_HAPPINESS,
  advanceAnimalState,
  collectAnimalProduct,
  feedAnimalState,
  isAnimalSheltered,
  normalizeAnimalsSaveData,
  type AnimalProductCollectionResult,
} from './husbandryLogic';

export interface SpawnAnimalResult {
  readonly ok: boolean;
  readonly animal?: AnimalRuntimeState;
  readonly reason?: string;
}

export class HusbandrySystem {
  private readonly animals = new Map<string, AnimalRuntimeState>();
  private lastTickTotalMinutes = 0;
  private nextAnimalSeq = 1;

  public reset(initialTotalMinutes: number = 0): void {
    this.animals.clear();
    this.lastTickTotalMinutes = Math.max(0, initialTotalMinutes);
    this.nextAnimalSeq = 1;
  }

  public loadFromSave(
    savedAnimals: readonly AnimalRuntimeState[] | undefined,
    currentTotalMinutes: number
  ): void {
    this.animals.clear();
    const normalized = normalizeAnimalsSaveData(savedAnimals);
    let maxSeq = 0;
    for (const animal of normalized) {
      this.animals.set(animal.id, { ...animal });
      const match = /_(\d+)$/.exec(animal.id);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
    this.nextAnimalSeq = Math.max(maxSeq + 1, this.animals.size + 1);
    this.lastTickTotalMinutes = Math.max(0, currentTotalMinutes);
  }

  public getSaveData(): AnimalRuntimeState[] {
    const list: AnimalRuntimeState[] = [];
    for (const animal of this.animals.values()) {
      list.push({ ...animal });
    }
    return list;
  }

  public getAllAnimals(): AnimalRuntimeState[] {
    return this.getSaveData();
  }

  public getAnimalById(animalId: string): AnimalRuntimeState | undefined {
    return this.animals.get(animalId);
  }

  public getActiveCount(): number {
    return this.animals.size;
  }

  public getCapacity(): number {
    return ANIMAL_POOL_CAPACITY;
  }

  public getReadyProductCount(): number {
    let count = 0;
    for (const animal of this.animals.values()) {
      if (animal.productReady) {
        count += 1;
      }
    }
    return count;
  }

  public spawnAnimal(
    world: WorldData,
    typeId: AnimalTypeId,
    tileX: number,
    tileY: number,
    totalGameMinutes: number
  ): SpawnAnimalResult {
    if (this.animals.size >= ANIMAL_POOL_CAPACITY) {
      return {
        ok: false,
        reason: `Hayvan kapasitesi dolu (${ANIMAL_POOL_CAPACITY}/${ANIMAL_POOL_CAPACITY}).`,
      };
    }

    const def = getAnimalById(typeId);
    if (!def) {
      return {
        ok: false,
        reason: 'Geçersiz hayvan türü.',
      };
    }

    const clampedX = Math.max(1, Math.min(world.width - 2, Math.floor(tileX)));
    const clampedY = Math.max(1, Math.min(world.height - 2, Math.floor(tileY)));
    const worldX = clampedX * TILE_SIZE + TILE_SIZE * 0.5;
    const worldY = (clampedY + 1) * TILE_SIZE;
    const sheltered = isAnimalSheltered(world, clampedX, clampedY);

    const id = `${typeId}_${this.nextAnimalSeq}`;
    this.nextAnimalSeq += 1;

    const state: AnimalRuntimeState = {
      id,
      typeId,
      x: worldX,
      y: worldY,
      happiness: DEFAULT_ANIMAL_HAPPINESS,
      fedUntilTotalMinutes: Math.max(0, totalGameMinutes) + 240,
      productionProgress: 0,
      productReady: false,
      sheltered,
    };

    this.animals.set(id, state);
    return {
      ok: true,
      animal: state,
    };
  }

  public syncPositionsFromPool(
    positions: ReadonlyMap<string, { readonly x: number; readonly y: number }>
  ): void {
    for (const [id, pos] of positions.entries()) {
      const existing = this.animals.get(id);
      if (!existing) {
        continue;
      }
      if (Math.abs(existing.x - pos.x) > 0.25 || Math.abs(existing.y - pos.y) > 0.25) {
        this.animals.set(id, {
          ...existing,
          x: Math.round(pos.x * 10) / 10,
          y: Math.round(pos.y * 10) / 10,
        });
      }
    }
  }

  public onTimeTick(
    world: WorldData,
    totalGameMinutes: number,
    husbandryMasteryLevel: number
  ): boolean {
    const safeTotal = Math.max(0, totalGameMinutes);
    const delta = safeTotal - this.lastTickTotalMinutes;
    this.lastTickTotalMinutes = safeTotal;

    if (delta <= 0 || this.animals.size === 0) {
      return false;
    }

    let changed = false;
    for (const [id, animal] of this.animals.entries()) {
      const def = getAnimalById(animal.typeId);
      if (!def) {
        continue;
      }
      const tileX = Math.floor(animal.x / TILE_SIZE);
      const tileY = Math.floor((animal.y - 4) / TILE_SIZE);
      const sheltered = isAnimalSheltered(world, tileX, tileY);
      const biomeMatchesElement =
        def.preferredElement !== undefined &&
        world.inBounds(tileX, tileY) &&
        getBiomeByNumericId(world.getBiomeId(tileX, tileY)).dominantElement === def.preferredElement;
      const next = advanceAnimalState(
        animal,
        def,
        delta,
        safeTotal,
        sheltered,
        husbandryMasteryLevel,
        biomeMatchesElement
      );
      if (
        next.productReady !== animal.productReady ||
        next.sheltered !== animal.sheltered ||
        Math.floor(next.happiness) !== Math.floor(animal.happiness) ||
        Math.floor(next.productionProgress * 10) !== Math.floor(animal.productionProgress * 10)
      ) {
        changed = true;
      }
      this.animals.set(id, next);
    }

    return changed;
  }

  public feedAnimal(animalId: string, totalGameMinutes: number): AnimalRuntimeState | null {
    const existing = this.animals.get(animalId);
    if (!existing) {
      return null;
    }
    const next = feedAnimalState(existing, totalGameMinutes);
    this.animals.set(animalId, next);
    return next;
  }

  public collectProduct(
    animalId: string,
    husbandryMasteryLevel: number,
    randomFn: () => number = Math.random
  ): AnimalProductCollectionResult | null {
    const existing = this.animals.get(animalId);
    if (!existing) {
      return null;
    }
    const def = getAnimalById(existing.typeId);
    if (!def) {
      return null;
    }
    const result = collectAnimalProduct(existing, def, husbandryMasteryLevel, randomFn);
    if (result.collected) {
      this.animals.set(animalId, result.nextAnimal);
    }
    return result;
  }

  public prepareAllProductsForTesting(): number {
    let count = 0;
    for (const [id, animal] of this.animals.entries()) {
      this.animals.set(id, {
        ...animal,
        productionProgress: 1,
        productReady: true,
        happiness: Math.max(animal.happiness, 85),
      });
      count += 1;
    }
    return count;
  }
}
