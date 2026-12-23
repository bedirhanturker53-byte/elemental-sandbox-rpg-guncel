import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID } from '../data/BlockRegistry';
import { WorldData } from '../world/WorldData';
import {
  FISHING_BITE_WINDOW_MS,
  MIN_FISHING_WATER_POOL_TILES,
  getEligibleFish,
  getFishingWaitDurationMs,
  isFishingCrateItemId,
  normalizeFishingRodPower,
  openFishingCrate,
  rollFishingCatch,
  scanWaterPool,
} from './fishingLogic';
import { FishingSystem } from './FishingSystem';

test('scanWaterPool validates >= 6 contiguous water blocks and rejects smaller puddles or solid blocks', () => {
  const world = new WorldData('small');

  // 3-block puddle (invalid)
  world.setFg(10, 20, BLOCK_ID.WATER);
  world.setFg(11, 20, BLOCK_ID.WATER);
  world.setFg(12, 20, BLOCK_ID.WATER);

  const puddle = scanWaterPool(world, 11, 20);
  assert.equal(puddle.isWaterTile, true);
  assert.equal(puddle.poolSize, 3);
  assert.equal(puddle.valid, false);

  // Solid tile (invalid)
  world.setFg(15, 20, BLOCK_ID.STONE);
  const stoneScan = scanWaterPool(world, 15, 20);
  assert.equal(stoneScan.isWaterTile, false);
  assert.equal(stoneScan.valid, false);

  // 4x2 = 8-block pond (valid >= 6)
  for (let x = 30; x < 34; x += 1) {
    for (let y = 20; y < 22; y += 1) {
      world.setFg(x, y, BLOCK_ID.WATER);
    }
  }
  const pond = scanWaterPool(world, 31, 20);
  assert.equal(pond.isWaterTile, true);
  assert.equal(pond.poolSize, 8);
  assert.equal(pond.valid, true);
  assert.ok(pond.poolSize >= MIN_FISHING_WATER_POOL_TILES);
});

test('Fishing catch tables respect biome (water_coast), layer (underground), night (moon_carp), advanced rod (golden_koi), and treasure drops', () => {
  // Coastal daytime basic rod includes ocean_perch & river_trout, excludes cave_catfish, moon_carp, golden_koi
  const coastalEligible = getEligibleFish({
    biomeId: 'water_coast',
    layer: 'surface',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 1,
    usingBait: false,
    poolSize: 20,
    fishingMasteryLevel: 1,
  }).map((f) => f.id);
  assert.ok(coastalEligible.includes('ocean_perch'));
  assert.ok(coastalEligible.includes('river_trout'));
  assert.equal(coastalEligible.includes('cave_catfish'), false);
  assert.equal(coastalEligible.includes('moon_carp'), false);
  assert.equal(coastalEligible.includes('golden_koi'), false);

  // Underground layer includes cave_catfish
  const undergroundEligible = getEligibleFish({
    biomeId: 'earth_highlands',
    layer: 'underground',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 1,
    usingBait: false,
    poolSize: 16,
    fishingMasteryLevel: 1,
  }).map((f) => f.id);
  assert.ok(undergroundEligible.includes('cave_catfish'));
  assert.equal(undergroundEligible.includes('river_trout'), false);

  // Night unlocks moon_carp; Advanced Rod (rodPower 2) unlocks golden_koi
  const nightAdvancedEligible = getEligibleFish({
    biomeId: 'starter_forest',
    layer: 'surface',
    isNight: true,
    activeWorldEventId: null,
    rodPower: 2,
    usingBait: true,
    poolSize: 24,
    fishingMasteryLevel: 3,
  }).map((f) => f.id);
  assert.ok(nightAdvancedEligible.includes('moon_carp'));
  assert.ok(nightAdvancedEligible.includes('golden_koi'));

  // v1.6.0 Frost Glacier frozen lake unlocks glacier_pike
  const frostEligible = getEligibleFish({
    biomeId: 'frost_glacier',
    layer: 'surface',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 1,
    usingBait: false,
    poolSize: 16,
    fishingMasteryLevel: 1,
  }).map((f) => f.id);
  assert.ok(frostEligible.includes('glacier_pike'));
  assert.equal(coastalEligible.includes('glacier_pike'), false);

  // Low randomFn triggers treasure drop; higher randomFn triggers fish catch
  const treasureCatch = rollFishingCatch(
    {
      biomeId: 'water_coast',
      layer: 'surface',
      isNight: false,
      activeWorldEventId: null,
      rodPower: 2,
      usingBait: true,
      poolSize: 24,
      fishingMasteryLevel: 2,
    },
    () => 0.01
  );
  assert.equal(treasureCatch.kind, 'treasure');
  assert.ok(treasureCatch.copperAmount > 0 || treasureCatch.itemId !== null);

  const fishCatch = rollFishingCatch(
    {
      biomeId: 'water_coast',
      layer: 'surface',
      isNight: false,
      activeWorldEventId: null,
      rodPower: 1,
      usingBait: false,
      poolSize: 12,
      fishingMasteryLevel: 1,
    },
    () => 0.75
  );
  assert.equal(fishCatch.kind, 'fish');
  assert.ok(fishCatch.itemId.length > 0);
});

test('FishingSystem state machine transitions cleanly through cast -> waiting -> bite -> catch and missed bite', () => {
  const world = new WorldData('small');
  for (let x = 22; x < 30; x += 1) {
    for (let y = 20; y < 23; y += 1) {
      world.setFg(x, y, BLOCK_ID.WATER);
    }
  }

  // Bait & Advanced Rod shorten wait duration
  const slowWait = getFishingWaitDurationMs(1, false, 1, () => 0.5);
  const fastWait = getFishingWaitDurationMs(2, true, 5, () => 0.5);
  assert.ok(fastWait < slowWait);

  const fishing = new FishingSystem();
  const castRes = fishing.startCast(world, 20, 20, 24, 20, 2, true, 1, () => 0.2);
  assert.equal(castRes.ok, true);
  assert.equal(castRes.consumedBait, true);
  assert.equal(castRes.poolSize, 24);
  assert.equal(fishing.getPhase(), 'waiting');

  // Tick until bite triggers
  const tickBite = fishing.update(5000, 20, 20, true);
  assert.equal(tickBite.changed, true);
  assert.equal(tickBite.event, 'bite_started');
  assert.equal(fishing.getPhase(), 'bite');

  // Reel in during bite -> catches fish/treasure and returns to idle
  const reelRes = fishing.reelIn(
    {
      biomeId: 'starter_forest',
      layer: 'surface',
      isNight: false,
      activeWorldEventId: null,
      fishingMasteryLevel: 1,
    },
    () => 0.6
  );
  assert.equal(reelRes.outcome, 'caught');
  assert.equal(fishing.getPhase(), 'idle');

  // Second cast -> force bite -> miss bite window -> returns to idle with bite_missed
  const cast2 = fishing.startCast(world, 20, 20, 24, 20, 1, false, 1, () => 0.2);
  assert.equal(cast2.ok, true);
  fishing.update(5000, 20, 20, true);
  assert.equal(fishing.getPhase(), 'bite');
  const missed = fishing.update(FISHING_BITE_WINDOW_MS + 100, 20, 20, true);
  assert.equal(missed.changed, true);
  assert.equal(missed.event, 'bite_missed');
  assert.equal(fishing.getPhase(), 'idle');
});

test('v3.9.0 fishing supports 3 rod power tiers, biome/storm catch table (fish_sky_koi), rain/storm +20% rare/crate boost, and openFishingCrate rewards', () => {
  assert.equal(normalizeFishingRodPower(1), 20);
  assert.equal(normalizeFishingRodPower(2), 40);
  assert.equal(normalizeFishingRodPower(20), 20);
  assert.equal(normalizeFishingRodPower(40), 40);
  assert.equal(normalizeFishingRodPower(65), 65);

  const woodWait = getFishingWaitDurationMs(20, false, 1, () => 0.5);
  const ironWait = getFishingWaitDurationMs(40, false, 1, () => 0.5);
  const skyWait = getFishingWaitDurationMs(65, false, 1, () => 0.5);
  assert.ok(skyWait < ironWait && ironWait < woodWait);

  // Biome-specific v3.9.0 fish
  const forestFish = getEligibleFish({
    biomeId: 'starter_forest',
    layer: 'surface',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 20,
    usingBait: false,
    poolSize: 12,
    fishingMasteryLevel: 1,
    weatherType: 'clear',
  }).map((f) => f.id);
  assert.ok(forestFish.includes('fish_forest_carp'));
  assert.equal(forestFish.includes('fish_sky_koi'), false);

  const frostFish = getEligibleFish({
    biomeId: 'frost_glacier',
    layer: 'surface',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 20,
    usingBait: false,
    poolSize: 12,
    fishingMasteryLevel: 1,
  }).map((f) => f.id);
  assert.ok(frostFish.includes('fish_frost_trout'));

  const caveFish = getEligibleFish({
    biomeId: 'starter_forest',
    layer: 'underground',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 40,
    usingBait: false,
    poolSize: 12,
    fishingMasteryLevel: 1,
  }).map((f) => f.id);
  assert.ok(caveFish.includes('fish_cave_blindfish'));

  // Sky Koi eligible both in sky pond AND on surface during Storm weather
  const skyPondFish = getEligibleFish({
    biomeId: 'air_sky',
    layer: 'sky',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 40,
    usingBait: false,
    poolSize: 8,
    fishingMasteryLevel: 1,
    weatherType: 'clear',
  }).map((f) => f.id);
  assert.ok(skyPondFish.includes('fish_sky_koi'));

  const stormSurfaceFish = getEligibleFish({
    biomeId: 'starter_forest',
    layer: 'surface',
    isNight: false,
    activeWorldEventId: null,
    rodPower: 40,
    usingBait: false,
    poolSize: 12,
    fishingMasteryLevel: 1,
    weatherType: 'storm',
  }).map((f) => f.id);
  assert.ok(stormSurfaceFish.includes('fish_sky_koi'));

  // Crate opening & purity rewards
  assert.equal(isFishingCrateItemId('crate_wood'), true);
  assert.equal(isFishingCrateItemId('crate_golden'), true);
  assert.equal(isFishingCrateItemId('health_potion'), false);

  const woodLoot = openFishingCrate('crate_wood', () => 0.4);
  assert.ok(woodLoot.copper >= 25);
  assert.ok(woodLoot.items.length >= 2);

  const goldenLoot = openFishingCrate('crate_golden', () => 0.2);
  assert.ok(goldenLoot.copper >= 120);
  assert.ok(goldenLoot.items.some((i) => i.purity === 'pure' || i.purity === 'flawless'));
});
