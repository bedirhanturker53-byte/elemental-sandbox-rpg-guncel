import assert from 'node:assert/strict';
import test from 'node:test';
import { getAnimalById } from '../data/AnimalRegistry';
import { BLOCK_ID, WALL_ID } from '../data/BlockRegistry';
import { WorldData } from '../world/WorldData';
import { CharacterStatsSystem } from './CharacterStatsSystem';
import {
  ANIMAL_FEED_DURATION_MINUTES,
  ANIMAL_POOL_CAPACITY,
  HUSBANDRY_COLLECT_XP,
  MIN_UNFED_HAPPINESS,
  advanceAnimalState,
  collectAnimalProduct,
  feedAnimalState,
  isAnimalFed,
  isAnimalSheltered,
} from './husbandryLogic';
import { HusbandrySystem } from './HusbandrySystem';
import { createEmptyEquipmentState } from './InventorySystem';
import { ProfessionMasterySystem } from './ProfessionMasterySystem';

test('Fed animals increase happiness & production, sheltered animals produce 25% faster', () => {
  const world = new WorldData('small');
  const chickenDef = getAnimalById('chicken');
  assert.ok(chickenDef);

  // Build shelter (background wall + roof) at (20, 20), leave (40, 20) exposed
  world.setBg(20, 20, WALL_ID.DIRT_WALL);
  world.setFg(20, 17, BLOCK_ID.STONE);
  assert.equal(isAnimalSheltered(world, 20, 20), true);
  assert.equal(isAnimalSheltered(world, 40, 20), false);

  const system = new HusbandrySystem();
  system.reset(100);
  const shelteredRes = system.spawnAnimal(world, 'chicken', 20, 20, 100);
  const outdoorRes = system.spawnAnimal(world, 'chicken', 40, 20, 100);
  assert.ok(shelteredRes.ok && shelteredRes.animal);
  assert.ok(outdoorRes.ok && outdoorRes.animal);

  const fedSheltered = feedAnimalState(shelteredRes.animal, 100);
  const fedOutdoor = feedAnimalState(outdoorRes.animal, 100);
  assert.equal(isAnimalFed(fedSheltered, 100), true);
  assert.ok(fedSheltered.fedUntilTotalMinutes >= 100 + ANIMAL_FEED_DURATION_MINUTES);
  assert.ok(fedSheltered.happiness > shelteredRes.animal.happiness);

  // Advance 120 game minutes
  const nextSheltered = advanceAnimalState(fedSheltered, chickenDef, 120, 220, true, 1);
  const nextOutdoor = advanceAnimalState(fedOutdoor, chickenDef, 120, 220, false, 1);
  assert.ok(nextSheltered.productionProgress > nextOutdoor.productionProgress);
  assert.ok(nextSheltered.happiness >= nextOutdoor.happiness);
});

test('MASTER_GDD 14.2: Unfed animals pause production and floor happiness at 15, NEVER dying or disappearing', () => {
  const world = new WorldData('small');
  const cowDef = getAnimalById('cow');
  assert.ok(cowDef);

  const system = new HusbandrySystem();
  system.reset(500);
  const spawned = system.spawnAnimal(world, 'cow', 30, 30, 500);
  assert.ok(spawned.ok && spawned.animal);

  // Advance 10,000 minutes far beyond fedUntilTotalMinutes
  const unfedState = advanceAnimalState(spawned.animal, cowDef, 10_000, 15_000, false, 1);
  assert.equal(unfedState.happiness, MIN_UNFED_HAPPINESS);
  assert.equal(unfedState.productionProgress, 0);
  assert.equal(unfedState.productReady, false);

  // System retains animal alive even after long idle ticks
  system.onTimeTick(world, 25_000, 1);
  assert.equal(system.getActiveCount(), 1);
  const retained = system.getAnimalById(spawned.animal.id);
  assert.ok(retained);
  assert.equal(retained.happiness, MIN_UNFED_HAPPINESS);
  assert.equal(retained.productReady, false);
});

test('Product collection resets progress, yields egg/milk with mastery bonus, enforces 12-animal cap, and grants Husbandry XP independent of Character XP', () => {
  const world = new WorldData('small');
  const chickenDef = getAnimalById('chicken');
  const cowDef = getAnimalById('cow');
  assert.ok(chickenDef && cowDef);

  const system = new HusbandrySystem();
  system.reset(0);

  // Spawn 12 animals -> 13th is cleanly blocked by ANIMAL_POOL_CAPACITY
  for (let i = 0; i < ANIMAL_POOL_CAPACITY; i += 1) {
    const res = system.spawnAnimal(world, i % 2 === 0 ? 'chicken' : 'cow', 10 + i, 20, 0);
    assert.equal(res.ok, true);
  }
  const thirteenth = system.spawnAnimal(world, 'chicken', 50, 20, 0);
  assert.equal(thirteenth.ok, false);
  assert.equal(system.getActiveCount(), ANIMAL_POOL_CAPACITY);

  // Prepare products & collect egg from first animal
  const preparedCount = system.prepareAllProductsForTesting();
  assert.equal(preparedCount, ANIMAL_POOL_CAPACITY);
  const allAnimals = system.getAllAnimals();
  const firstChicken = allAnimals.find((a) => a.typeId === 'chicken');
  const firstCow = allAnimals.find((a) => a.typeId === 'cow');
  assert.ok(firstChicken && firstCow);

  const eggRes = collectAnimalProduct(firstChicken, chickenDef, 1, () => 0.99);
  assert.equal(eggRes.collected, true);
  assert.equal(eggRes.itemId, 'egg');
  assert.equal(eggRes.count, 1);
  assert.equal(eggRes.nextAnimal.productReady, false);
  assert.equal(eggRes.nextAnimal.productionProgress, 0);

  // High mastery bonus triggers double product
  const bonusMilkRes = collectAnimalProduct(firstCow, cowDef, 6, () => 0.01);
  assert.equal(bonusMilkRes.collected, true);
  assert.equal(bonusMilkRes.itemId, 'milk');
  assert.equal(bonusMilkRes.count, 2);
  assert.equal(bonusMilkRes.bonusTriggered, true);

  // Verify Husbandry XP does not modify CharacterStats XP/Level
  const charStats = new CharacterStatsSystem(createEmptyEquipmentState());
  const masteries = new ProfessionMasterySystem();
  masteries.grantXp('husbandry', HUSBANDRY_COLLECT_XP * 3); // 54 XP -> Lv 2
  assert.equal(masteries.getLevel('husbandry'), 2);
  assert.equal(charStats.getLevel(), 1);
  assert.equal(charStats.getXp(), 0);
});

test('v1.5.0: 4 Fantasy Elemental Animals produce unique materials, gain +30% speed in preferred biome, and never auto-die when unfed', () => {
  const world = new WorldData('small');
  const fantasyTypes = [
    { id: 'fire_ram', expectedProduct: 'ember_wool', preferredElement: 'fire' },
    { id: 'water_deer', expectedProduct: 'aqua_dew', preferredElement: 'water' },
    { id: 'cloud_goat', expectedProduct: 'cloud_fleece', preferredElement: 'air' },
    { id: 'crystal_beetle', expectedProduct: 'prism_dust', preferredElement: 'earth' },
  ] as const;

  const system = new HusbandrySystem();
  system.reset(200);

  for (let i = 0; i < fantasyTypes.length; i += 1) {
    const entry = fantasyTypes[i];
    const def = getAnimalById(entry.id);
    assert.ok(def);
    assert.equal(def.productItemId, entry.expectedProduct);
    assert.equal(def.preferredElement, entry.preferredElement);

    const spawned = system.spawnAnimal(world, entry.id, 15 + i * 2, 20, 200);
    assert.equal(spawned.ok, true);
    assert.ok(spawned.animal);

    const fed = feedAnimalState(spawned.animal, 200);
    // Preferred element biome grants +30% production speed over neutral biome
    const inNeutral = advanceAnimalState(fed, def, 120, 320, false, 1, false);
    const inPreferred = advanceAnimalState(fed, def, 120, 320, false, 1, true);
    assert.ok(
      inPreferred.productionProgress > inNeutral.productionProgress * 1.25,
      `${entry.id} should produce ~30% faster in preferred biome`
    );

    // Unfed for 20,000 minutes -> happiness floors at 15, never dies
    const longUnfed = advanceAnimalState(spawned.animal, def, 20_000, 25_000, false, 1, false);
    assert.equal(longUnfed.happiness, MIN_UNFED_HAPPINESS);
    assert.equal(longUnfed.productReady, false);
  }

  assert.equal(system.getActiveCount(), 4);
  system.prepareAllProductsForTesting();
  const collectedItems = system
    .getAllAnimals()
    .map((a) => system.collectProduct(a.id, 1)?.itemId)
    .sort();
  assert.deepEqual(collectedItems, ['aqua_dew', 'cloud_fleece', 'ember_wool', 'prism_dust']);
});

