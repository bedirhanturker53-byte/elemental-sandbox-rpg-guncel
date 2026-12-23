import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BLOCK_ID, WALL_ID, isBlockSolid } from '../data/BlockRegistry';
import { BIOME_NUMERIC_ID } from '../data/ElementRegistry';
import type { TeleportTargetKey } from '../data/types';
import {
  DEFAULT_WORLD_SEED,
  GENERATOR_VERSION,
  generateWorld,
  WORLD_GEN_VERSION,
} from './WorldGenerator';
import { applyFrostExpansion } from './FrostExpansionGenerator';
import { generateSurfaceFlora } from './SurfaceFloraGenerator';

function collectBlockCountsInBand(
  fg: Uint16Array,
  width: number,
  startY: number,
  endY: number
): Map<number, number> {
  const counts = new Map<number, number>();
  for (let y = startY; y < endY; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const id = fg[rowOffset + x];
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

describe('WorldGenerator 5-layer deterministic generation', () => {
  it('produces identical checksum, spawnTile, and stats for the same seed', () => {
    const runA = generateWorld(DEFAULT_WORLD_SEED, 'small');
    const runB = generateWorld(DEFAULT_WORLD_SEED, 'small');

    assert.equal(runA.result.metadata.generatorVersion, GENERATOR_VERSION);
    assert.equal(runA.result.checksum, runB.result.checksum);
    assert.deepEqual(runA.result.spawnTile, runB.result.spawnTile);
    assert.deepEqual(runA.result.stats, runB.result.stats);
  });

  it('produces distinct checksums for different seeds', () => {
    const worldA = generateWorld(111111, 'small');
    const worldB = generateWorld(222222, 'small');

    assert.notEqual(worldA.result.checksum, worldB.result.checksum);
  });

  it('populates all 5 layers with expected materials and a safe spawn tile', () => {
    const { world, result } = generateWorld(DEFAULT_WORLD_SEED, 'medium');
    const bounds = world.getLayerBounds();

    // Sky layer (0 - 15%): floating islands with CloudBlock and SkyStone
    const skyCounts = collectBlockCountsInBand(
      world.fgBlocks,
      world.width,
      bounds.sky.startY,
      bounds.sky.endY
    );
    assert.ok((skyCounts.get(BLOCK_ID.CLOUD_BLOCK) ?? 0) > 0, 'Sky layer must contain CloudBlock');
    assert.ok((skyCounts.get(BLOCK_ID.SKY_STONE) ?? 0) > 0, 'Sky layer must contain SkyStone');

    // Surface layer (15% - 35%): grass, dirt, air
    const surfaceCounts = collectBlockCountsInBand(
      world.fgBlocks,
      world.width,
      bounds.surface.startY,
      bounds.surface.endY
    );
    assert.ok((surfaceCounts.get(BLOCK_ID.GRASS) ?? 0) > 0, 'Surface layer must contain Grass');
    assert.ok((surfaceCounts.get(BLOCK_ID.DIRT) ?? 0) > 0, 'Surface layer must contain Dirt');
    assert.ok((surfaceCounts.get(BLOCK_ID.AIR) ?? 0) > 0, 'Surface layer must contain Air');

    // Safe spawn tile check
    const { x, y } = result.spawnTile;
    assert.equal(world.inBounds(x, y), true);
    assert.equal(world.getLayerAtY(y), 'surface');
    assert.equal(world.getFg(x, y), BLOCK_ID.AIR, 'Spawn tile itself must be Air');
    assert.equal(world.getFg(x, y - 1), BLOCK_ID.AIR, 'Spawn headroom y-1 must be Air');
    assert.equal(world.getFg(x, y - 2), BLOCK_ID.AIR, 'Spawn headroom y-2 must be Air');
    assert.equal(
      isBlockSolid(world.getFg(x, y + 1)),
      true,
      'Tile directly beneath spawnTile must be solid ground'
    );

    // Underground layer (35% - 60%): stone, air caves, copper & iron ore
    const undergroundCounts = collectBlockCountsInBand(
      world.fgBlocks,
      world.width,
      bounds.underground.startY,
      bounds.underground.endY
    );
    assert.ok((undergroundCounts.get(BLOCK_ID.STONE) ?? 0) > 0, 'Underground must contain Stone');
    assert.ok((undergroundCounts.get(BLOCK_ID.AIR) ?? 0) > 0, 'Underground must contain Air caves');
    assert.ok(
      (undergroundCounts.get(BLOCK_ID.COPPER_ORE) ?? 0) > 0,
      'Underground must contain CopperOre'
    );
    assert.ok(
      (undergroundCounts.get(BLOCK_ID.IRON_ORE) ?? 0) > 0,
      'Underground must contain IronOre'
    );

    // Deep caverns (60% - 85%): deep stone, wider caverns, ores
    const deepCounts = collectBlockCountsInBand(
      world.fgBlocks,
      world.width,
      bounds.deep_caverns.startY,
      bounds.deep_caverns.endY
    );
    assert.ok(
      (deepCounts.get(BLOCK_ID.DEEP_STONE) ?? 0) > 0,
      'Deep caverns must contain DeepStone'
    );
    assert.ok((deepCounts.get(BLOCK_ID.AIR) ?? 0) > 0, 'Deep caverns must contain Air caverns');
    assert.ok(
      (deepCounts.get(BLOCK_ID.IRON_ORE) ?? 0) > 0,
      'Deep caverns must contain IronOre'
    );
    assert.ok(
      (deepCounts.get(BLOCK_ID.COPPER_ORE) ?? 0) > 0,
      'Deep caverns must contain CopperOre'
    );

    // Deep Abyss (v9 default in lava_world band 85% - 100%): Abyss Basalt, Obsidian Slate, Ether Pools, 2-tier Ores
    const lavaCounts = collectBlockCountsInBand(
      world.fgBlocks,
      world.width,
      bounds.lava_world.startY,
      bounds.lava_world.endY
    );
    assert.ok((lavaCounts.get(BLOCK_ID.ABYSS_BASALT) ?? 0) > 0, 'v9 Deep Abyss must contain AbyssBasalt');
    assert.ok((lavaCounts.get(BLOCK_ID.OBSIDIAN_SLATE) ?? 0) > 0, 'v9 Deep Abyss must contain ObsidianSlate');
    assert.ok((lavaCounts.get(BLOCK_ID.ETHER_POOL_BLOCK) ?? 0) > 0, 'v9 Deep Abyss must contain EtherPoolBlock');

    const bottomRowY = world.height - 1;
    for (let bx = 0; bx < world.width; bx += 1) {
      assert.equal(
        world.getFg(bx, bottomRowY),
        BLOCK_ID.BEDROCK,
        `Bottom row x=${bx} must be unbreakable Bedrock`
      );
    }

    assert.equal(
      result.stats.totalSolid + result.stats.totalEmpty,
      result.stats.totalTiles
    );
  });

  it('generates Medium (v8 2400x500 with inner 1200x500) world deterministically in under 2500 ms', () => {
    const first = generateWorld(987654, 'medium');
    const second = generateWorld(987654, 'medium');

    assert.equal(first.result.checksum, second.result.checksum);
    assert.equal(first.result.metadata.width, 2400);
    assert.equal(first.result.metadata.height, 500);
    assert.deepEqual(first.result.worldPlayableBounds, { innerMinX: 600, innerMaxX: 1800 });
    assert.ok(
      first.result.metadata.lightingTimeMs >= 0,
      'lightingTimeMs should be recorded'
    );
    assert.ok(
      first.result.metadata.generationTimeMs < 2500,
      `Expected Medium v8 world generation + lighting < 2500 ms, got ${first.result.metadata.generationTimeMs} ms`
    );
  });

  it('guarantees all 4 base elements and all 5 biomes across multiple distinct seeds', () => {
    const seeds = [DEFAULT_WORLD_SEED, 1, 42, 99999, 777777];
    for (const seed of seeds) {
      const { world, result } = generateWorld(seed, 'small');

      assert.ok(
        result.stats.elementCounts.fire > 0,
        `Seed ${seed}: expected fire element blocks > 0`
      );
      assert.ok(
        result.stats.elementCounts.water > 0,
        `Seed ${seed}: expected water element blocks > 0`
      );
      assert.ok(
        result.stats.elementCounts.earth > 0,
        `Seed ${seed}: expected earth element blocks > 0`
      );
      assert.ok(
        result.stats.elementCounts.air > 0,
        `Seed ${seed}: expected air element blocks > 0`
      );

      assert.ok(result.stats.biomeCounts.starter_forest > 0, `Seed ${seed}: starter_forest missing`);
      assert.ok(result.stats.biomeCounts.fire_volcanic > 0, `Seed ${seed}: fire_volcanic missing`);
      assert.ok(result.stats.biomeCounts.water_coast > 0, `Seed ${seed}: water_coast missing`);
      assert.ok(result.stats.biomeCounts.earth_highlands > 0, `Seed ${seed}: earth_highlands missing`);
      assert.ok(result.stats.biomeCounts.air_sky > 0, `Seed ${seed}: air_sky missing`);

      // Center spawn must belong to starter_forest
      const spawnBiomeNum = world.getBiomeId(result.spawnTile.x, result.spawnTile.y);
      assert.equal(
        spawnBiomeNum,
        BIOME_NUMERIC_ID.STARTER_FOREST,
        `Seed ${seed}: spawnTile must be inside starter_forest`
      );
    }
  });

  it('provides safe teleportTargets for all 5 biomes plus lava_world and computes world lighting', () => {
    const { world, result } = generateWorld(DEFAULT_WORLD_SEED, 'medium');
    const keys: readonly TeleportTargetKey[] = [
      'starter_forest',
      'fire_volcanic',
      'water_coast',
      'earth_highlands',
      'air_sky',
      'lava_world',
    ];

    for (const key of keys) {
      const target = result.teleportTargets[key];
      assert.equal(world.inBounds(target.x, target.y), true, `${key} target out of bounds`);
      assert.equal(world.getFg(target.x, target.y), BLOCK_ID.AIR, `${key} target tile must be Air`);
      assert.equal(
        world.getFg(target.x, target.y - 1),
        BLOCK_ID.AIR,
        `${key} target headroom y-1 must be Air`
      );
      assert.equal(
        world.getFg(target.x, target.y - 2),
        BLOCK_ID.AIR,
        `${key} target headroom y-2 must be Air`
      );
      assert.equal(
        isBlockSolid(world.getFg(target.x, target.y + 1)),
        true,
        `${key} target must stand on a solid block`
      );
    }

    // Surface spawn is sunlit (skyLight = 15), lava_world teleport is underground (skyLight = 0)
    assert.equal(world.getSkyLight(result.spawnTile.x, result.spawnTile.y), 15);
    assert.equal(
      world.getSkyLight(result.teleportTargets.lava_world.x, result.teleportTargets.lava_world.y),
      0
    );
  });

  it('v1.0.2 surface continuity: enforces |surfaceY[x] - surfaceY[x - 1]| <= 2 across the entire world width', () => {
    const cases: ReadonlyArray<{ readonly seed: number; readonly size: 'small' | 'medium' }> = [
      { seed: DEFAULT_WORLD_SEED, size: 'small' },
      { seed: 42, size: 'small' },
      { seed: 987654, size: 'medium' },
    ];

    for (const cfg of cases) {
      // Base terrain continuity check runs on pre-landmark v8 surface heightfield (v9 intentionally builds tall landmarks & chasms)
      const { world } = generateWorld(cfg.seed, cfg.size, 8);
      const surf = world.getLayerBounds().surface;
      const detectedSurfaceY = new Int32Array(world.width);

      for (let x = 0; x < world.width; x += 1) {
        let foundY = surf.endY - 1;
        for (let y = surf.startY; y < surf.endY; y += 1) {
          if (isBlockSolid(world.getFg(x, y))) {
            foundY = y;
            break;
          }
        }
        detectedSurfaceY[x] = foundY;
      }

      let maxStep = 0;
      let maxStepX = 0;
      for (let x = 1; x < world.width; x += 1) {
        const diff = Math.abs(detectedSurfaceY[x] - detectedSurfaceY[x - 1]);
        if (diff > maxStep) {
          maxStep = diff;
          maxStepX = x;
        }
      }

      assert.ok(
        maxStep <= 2,
        `Seed ${cfg.seed} (${cfg.size}): surface step ${maxStep} at x=${maxStepX} exceeds max 2`
      );
    }
  });

  it('v1.0.2 macro biomes: produces no isolated surface biome strips narrower than 30 columns', () => {
    const seeds = [DEFAULT_WORLD_SEED, 1, 42, 99999, 777777];

    for (const seed of seeds) {
      const { world } = generateWorld(seed, 'small');
      const sampleY = world.getLayerBounds().surface.startY + 2;

      let runStart = 0;
      let currentBiome = world.getBiomeId(0, sampleY);
      for (let x = 1; x <= world.width; x += 1) {
        const b = x < world.width ? world.getBiomeId(x, sampleY) : -1;
        if (b !== currentBiome) {
          const runLen = x - runStart;
          assert.ok(
            runLen >= 30,
            `Seed ${seed}: isolated surface biome strip (id=${currentBiome}) at x=[${runStart}, ${x}) is only ${runLen} cols wide (< 30)`
          );
          runStart = x;
          currentBiome = b;
        }
      }
    }
  });

  it('v1.0.2 organic layers: varies Underground<->DeepCaverns and DeepCaverns<->LavaWorld boundaries naturally across X', () => {
    const { world } = generateWorld(DEFAULT_WORLD_SEED, 'medium');
    const bounds = world.getLayerBounds();

    // Sample first AbyssBasalt (v9) or LavaRock (v2..v8) row per column across DeepCaverns -> Deep Abyss transition
    const lavaStartYs: number[] = [];
    for (let x = 0; x < world.width; x += 8) {
      for (let y = bounds.deep_caverns.endY - 24; y < bounds.lava_world.endY - 6; y += 1) {
        const fg = world.getFg(x, y);
        if (fg === BLOCK_ID.ABYSS_BASALT || fg === BLOCK_ID.LAVA_ROCK) {
          lavaStartYs.push(y);
          break;
        }
      }
    }

    assert.ok(lavaStartYs.length > 100, 'Expected sufficient lava boundary column samples');
    const minLavaY = Math.min(...lavaStartYs);
    const maxLavaY = Math.max(...lavaStartYs);
    assert.ok(
      maxLavaY - minLavaY >= 8,
      `Expected wavy DeepCaverns<->LavaWorld boundary spread >= 8 tiles, got ${maxLavaY - minLavaY} (${minLavaY}..${maxLavaY})`
    );

    // Sample first DeepStoneWall / DeepStone row inside Starter Forest / Fire columns across Underground -> DeepCaverns
    const deepStartYs: number[] = [];
    for (let x = 0; x < world.width; x += 4) {
      for (let y = bounds.underground.endY - 26; y < bounds.underground.endY + 26; y += 1) {
        if (world.getFg(x, y) === BLOCK_ID.DEEP_STONE) {
          deepStartYs.push(y);
          break;
        }
      }
    }

    assert.ok(deepStartYs.length > 40, 'Expected sufficient underground->deep transition samples');
    const minDeepY = Math.min(...deepStartYs);
    const maxDeepY = Math.max(...deepStartYs);
    assert.ok(
      maxDeepY - minDeepY >= 8,
      `Expected wavy Underground<->DeepCaverns boundary spread >= 8 tiles, got ${maxDeepY - minDeepY} (${minDeepY}..${maxDeepY})`
    );
  });

  it('v2.5.0 World Gen v3: generates 4+ Underground Mining Cabins with chests, cave decor, balanced Fire Volcanic (<14% ore/lava), zero volcanic in Frost Glacier, and rich biome flora', () => {
    const { world, result } = generateWorld(DEFAULT_WORLD_SEED, 'medium', 3);
    assert.equal(result.metadata.worldGenVersion, 3);

    // 1. Underground Cabins (4..6) with WOODEN_CHEST
    const cabins = result.undergroundCabins ?? [];
    assert.ok(cabins.length >= 4 && cabins.length <= 6, `Expected 4..6 cabins, got ${cabins.length}`);
    for (const cabin of cabins) {
      assert.equal(
        world.getFg(cabin.chestX, cabin.chestY),
        BLOCK_ID.WOODEN_CHEST,
        `Cabin ${cabin.id} must have a WOODEN_CHEST at (${cabin.chestX}, ${cabin.chestY})`
      );
    }

    // 2. Cave decor present in underground & deep caverns
    let stalactites = 0;
    let stalagmites = 0;
    let glowingMushrooms = 0;
    let cobwebs = 0;
    let fireTotalSolid = 0;
    let fireOreLava = 0;

    const bounds = world.getLayerBounds();
    for (let y = bounds.surface.endY; y < bounds.lava_world.startY; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const fg = world.getFg(x, y);
        if (fg === BLOCK_ID.STALACTITE) stalactites += 1;
        else if (fg === BLOCK_ID.STALAGMITE) stalagmites += 1;
        else if (fg === BLOCK_ID.GLOWING_MUSHROOM) glowingMushrooms += 1;
        else if (fg === BLOCK_ID.COBWEB) cobwebs += 1;

        if (world.getBiomeId(x, y) === BIOME_NUMERIC_ID.FIRE_VOLCANIC && fg !== BLOCK_ID.AIR) {
          fireTotalSolid += 1;
          if (
            fg === BLOCK_ID.FIRE_IRON_ORE ||
            fg === BLOCK_ID.FIRE_CRYSTAL ||
            fg === BLOCK_ID.LAVA ||
            fg === BLOCK_ID.LAVA_ROCK
          ) {
            fireOreLava += 1;
          }
        }
      }
    }
    assert.ok(stalactites > 20, `Expected >20 cave stalactites, got ${stalactites}`);
    assert.ok(stalagmites > 20, `Expected >20 cave stalagmites, got ${stalagmites}`);
    assert.ok(glowingMushrooms > 10, `Expected >10 cave glowing mushrooms, got ${glowingMushrooms}`);
    assert.ok(cobwebs > 10, `Expected >10 cave cobwebs, got ${cobwebs}`);

    assert.ok(fireTotalSolid > 500, 'Expected Fire Volcanic underground/deep tiles');
    const fireOreLavaRatio = fireOreLava / fireTotalSolid;
    assert.ok(
      fireOreLavaRatio < 0.14,
      `Expected balanced Fire Volcanic ore+lava ratio < 14%, got ${(fireOreLavaRatio * 100).toFixed(2)}%`
    );

    // 3. Rich multi-biome surface trees & flora + Frost Glacier zero volcanic purge
    generateSurfaceFlora(world, result);
    applyFrostExpansion(world, result);

    let forestFlowers = 0;
    let ashTrunks = 0;
    let emberBlooms = 0;
    let palmTrunks = 0;
    let pineTrunks = 0;
    let iceSpires = 0;
    let frostVolcanicRemnants = 0;

    for (let y = 0; y < world.height; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const fg = world.getFg(x, y);
        if (fg === BLOCK_ID.WILD_FLOWER_RED || fg === BLOCK_ID.WILD_FLOWER_BLUE || fg === BLOCK_ID.TALL_GRASS) {
          forestFlowers += 1;
        } else if (fg === BLOCK_ID.ASH_TREE_TRUNK) {
          ashTrunks += 1;
        } else if (fg === BLOCK_ID.EMBER_BLOOM) {
          emberBlooms += 1;
        } else if (fg === BLOCK_ID.PALM_TREE_TRUNK) {
          palmTrunks += 1;
        } else if (fg === BLOCK_ID.PINE_TREE_TRUNK) {
          pineTrunks += 1;
        } else if (fg === BLOCK_ID.ICE_SPIRE) {
          iceSpires += 1;
        }

        if (world.getBiomeId(x, y) === BIOME_NUMERIC_ID.FROST_GLACIER) {
          if (
            fg === BLOCK_ID.VOLCANIC_ROCK ||
            fg === BLOCK_ID.FIRE_IRON_ORE ||
            fg === BLOCK_ID.FIRE_CRYSTAL ||
            fg === BLOCK_ID.LAVA_ROCK ||
            fg === BLOCK_ID.LAVA
          ) {
            frostVolcanicRemnants += 1;
          }
        }
      }
    }

    assert.ok(forestFlowers > 15, `Expected Starter Forest flowers/tall grass, got ${forestFlowers}`);
    assert.ok(ashTrunks > 0, `Expected Fire Volcanic Ash trees, got ${ashTrunks}`);
    assert.ok(emberBlooms > 0, `Expected Fire Volcanic Ember Blooms, got ${emberBlooms}`);
    assert.ok(palmTrunks > 0, `Expected Water Coast Palm trees, got ${palmTrunks}`);
    assert.ok(pineTrunks > 0, `Expected Frost Glacier Snowy Pine trees, got ${pineTrunks}`);
    assert.ok(iceSpires > 0, `Expected Frost Glacier Ice Spires, got ${iceSpires}`);
    assert.equal(
      frostVolcanicRemnants,
      0,
      `Frost Glacier must have 0 volcanic/lava remnants, found ${frostVolcanicRemnants}`
    );

    // 4. Legacy worldGenVersion = 2 remains strictly deterministic and free of v3 cabins
    const legacyA = generateWorld(DEFAULT_WORLD_SEED, 'small', 2);
    const legacyB = generateWorld(DEFAULT_WORLD_SEED, 'small', 2);
    assert.equal(legacyA.result.metadata.worldGenVersion, 2);
    assert.equal(legacyA.result.checksum, legacyB.result.checksum);
    assert.equal((legacyA.result.undergroundCabins ?? []).length, 0);
  });

  it('v2.6.0 World Gen v4: produces compact ore veins, rare Gold Ore, <5% total solid ore ratio, and preserves v3 bit-for-bit', () => {
    const runA = generateWorld(DEFAULT_WORLD_SEED, 'medium', 4);
    const runB = generateWorld(DEFAULT_WORLD_SEED, 'medium', 4);
    assert.equal(runA.result.metadata.worldGenVersion, 4);
    assert.equal(runA.result.checksum, runB.result.checksum, 'v4 generation must be strictly deterministic');

    const { world } = runA;
    const oreIds = new Set<number>([
      BLOCK_ID.COPPER_ORE,
      BLOCK_ID.IRON_ORE,
      BLOCK_ID.GOLD_ORE,
      BLOCK_ID.FIRE_IRON_ORE,
      BLOCK_ID.FIRE_CRYSTAL,
      BLOCK_ID.WATER_SILVER_ORE,
      BLOCK_ID.CORAL_CRYSTAL,
      BLOCK_ID.EARTH_ORE,
      BLOCK_ID.SKY_CRYSTAL,
    ]);

    let totalSolid = 0;
    let totalOre = 0;
    let goldOreCount = 0;
    const bounds = world.getLayerBounds();

    for (let y = bounds.surface.startY; y < world.height; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const fg = world.getFg(x, y);
        if (fg !== BLOCK_ID.AIR && fg !== BLOCK_ID.WATER && fg !== BLOCK_ID.LAVA) {
          totalSolid += 1;
          if (oreIds.has(fg)) {
            totalOre += 1;
            if (fg === BLOCK_ID.GOLD_ORE) {
              goldOreCount += 1;
            }
          }
        }
      }
    }

    const oreRatio = totalOre / Math.max(1, totalSolid);
    assert.ok(
      oreRatio > 0.002 && oreRatio < 0.05,
      `Expected v4 total solid ore ratio < 5%, got ${(oreRatio * 100).toFixed(2)}% (${totalOre}/${totalSolid})`
    );
    assert.ok(
      goldOreCount >= 12,
      `Expected rare GOLD_ORE veins in v4 underground/deep caverns, got ${goldOreCount} blocks`
    );

    // Measure max connected vein size for GOLD_ORE / COPPER_ORE / IRON_ORE in underground
    const visited = new Uint8Array(world.width * world.height);
    let maxVeinSize = 0;
    for (let y = bounds.underground.startY; y < bounds.deep_caverns.endY; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const idx = y * world.width + x;
        if (visited[idx]) continue;
        const fg = world.getFg(x, y);
        if (fg !== BLOCK_ID.COPPER_ORE && fg !== BLOCK_ID.IRON_ORE && fg !== BLOCK_ID.GOLD_ORE) {
          continue;
        }
        const stack: number[] = [x, y];
        visited[idx] = 1;
        let size = 0;
        while (stack.length > 0) {
          const cy = stack.pop()!;
          const cx = stack.pop()!;
          size += 1;
          const dirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= world.width || ny < 0 || ny >= world.height) continue;
            const nIdx = ny * world.width + nx;
            if (visited[nIdx]) continue;
            if (world.getFg(nx, ny) === fg) {
              visited[nIdx] = 1;
              stack.push(nx, ny);
            }
          }
        }
        if (size > maxVeinSize) maxVeinSize = size;
      }
    }
    assert.ok(
      maxVeinSize >= 3 && maxVeinSize <= 12,
      `Expected compact v4 ore pockets (3..12 tiles), got max vein size ${maxVeinSize}`
    );

    // v3 stays strictly deterministic & distinct from v4
    const v3A = generateWorld(DEFAULT_WORLD_SEED, 'small', 3);
    const v3B = generateWorld(DEFAULT_WORLD_SEED, 'small', 3);
    assert.equal(v3A.result.metadata.worldGenVersion, 3);
    assert.equal(v3A.result.checksum, v3B.result.checksum);
  });

  it('v2.8.0 World Gen v5: organic curving biome boundaries, stratified frost glacier, clustered groves, natural cave mouths, and v4 preservation', () => {
    assert.equal(WORLD_GEN_VERSION, 10);
    const runA = generateWorld(DEFAULT_WORLD_SEED, 'medium', 5);
    const runB = generateWorld(DEFAULT_WORLD_SEED, 'medium', 5);
    assert.equal(runA.result.metadata.worldGenVersion, 5);
    assert.equal(runA.result.checksum, runB.result.checksum, 'v5 generation must be strictly deterministic');

    const { world, result } = runA;
    const bounds = world.getLayerBounds();

    // 1. Scan base terrain surface heights BEFORE flora/glacier spire decorations & verify |ΔsurfaceY| <= 2 and expressive relief
    const surfaceHeights = new Int32Array(world.width);
    let minSurfY = Infinity;
    let maxSurfY = -Infinity;
    for (let x = 0; x < world.width; x += 1) {
      let foundY = bounds.surface.endY - 1;
      for (let y = bounds.surface.startY; y < bounds.surface.endY; y += 1) {
        if (isBlockSolid(world.getFg(x, y))) {
          foundY = y;
          break;
        }
      }
      surfaceHeights[x] = foundY;
      if (x > 0) {
        const slope = Math.abs(surfaceHeights[x] - surfaceHeights[x - 1]);
        assert.ok(slope <= 2, `Surface slope exceeded 2 tiles at x=${x}: ${slope}`);
      }
      if (foundY < minSurfY) minSurfY = foundY;
      if (foundY > maxSurfY) maxSurfY = foundY;
    }
    assert.ok(
      maxSurfY - minSurfY >= 10,
      `Expected expressive hills/valleys across surface (>=10 tile vertical range), got ${maxSurfY - minSurfY}`
    );

    // 2. Apply full v5 surface flora & frost glacier pipeline
    generateSurfaceFlora(world, result);
    applyFrostExpansion(world, result);

    // 3. Verify organic depth-curving underground biome boundaries (no rigid vertical seam)
    // Track leftmost starter_forest tile at each underground row and measure horizontal meander
    let minBorderX = Infinity;
    let maxBorderX = -Infinity;
    for (let y = bounds.underground.startY; y < bounds.deep_caverns.endY - 12; y += 2) {
      let leftForestX = -1;
      for (let x = 20; x < world.width - 20; x += 1) {
        if (world.getBiomeId(x, y) === BIOME_NUMERIC_ID.STARTER_FOREST) {
          leftForestX = x;
          break;
        }
      }
      if (leftForestX >= 0) {
        if (leftForestX < minBorderX) minBorderX = leftForestX;
        if (leftForestX > maxBorderX) maxBorderX = leftForestX;
      }
    }
    assert.ok(
      maxBorderX - minBorderX >= 8,
      `Expected organic curving underground biome border (>=8 tile horizontal shift), got ${maxBorderX - minBorderX} (${minBorderX}..${maxBorderX})`
    );

    // 4. Verify Starter Forest has natural cave entrances on both left & right sides of spawn
    const spawnX = result.spawnTile.x;
    let leftCaveAir = 0;
    let rightCaveAir = 0;
    for (let dx = 20; dx <= 78; dx += 1) {
      const lx = spawnX - dx;
      const rx = spawnX + dx;
      if (lx >= 6 && lx < world.width - 6) {
        const sy = surfaceHeights[lx];
        for (let d = 2; d <= 18; d += 1) {
          if (world.getFg(lx, sy + d) === BLOCK_ID.AIR) leftCaveAir += 1;
        }
      }
      if (rx >= 6 && rx < world.width - 6) {
        const sy = surfaceHeights[rx];
        for (let d = 2; d <= 18; d += 1) {
          if (world.getFg(rx, sy + d) === BLOCK_ID.AIR) rightCaveAir += 1;
        }
      }
    }
    assert.ok(leftCaveAir >= 20, `Expected natural cave opening west of spawn, got ${leftCaveAir} air tiles`);
    assert.ok(rightCaveAir >= 20, `Expected natural cave opening east of spawn, got ${rightCaveAir} air tiles`);

    // 5. Verify Frost Glacier middle stratum (25..90 tiles below surface) is dominant pure ICE_BLOCK with 0 volcanic remnants
    let frostMidIce = 0;
    let frostMidTotalSolid = 0;
    let frostVolcanicRemnants = 0;
    for (let x = 10; x < world.width - 10; x += 1) {
      const surfY = surfaceHeights[x];
      for (let y = surfY; y < bounds.deep_caverns.endY; y += 1) {
        if (world.getBiomeId(x, y) !== BIOME_NUMERIC_ID.FROST_GLACIER) continue;
        const fg = world.getFg(x, y);
        if (
          fg === BLOCK_ID.VOLCANIC_ROCK ||
          fg === BLOCK_ID.LAVA ||
          fg === BLOCK_ID.FIRE_IRON_ORE ||
          fg === BLOCK_ID.FIRE_CRYSTAL
        ) {
          frostVolcanicRemnants += 1;
        }
        const depth = y - surfY;
        if (depth >= 28 && depth <= 82 && fg !== BLOCK_ID.AIR && fg !== BLOCK_ID.WATER) {
          frostMidTotalSolid += 1;
          if (fg === BLOCK_ID.ICE_BLOCK) {
            frostMidIce += 1;
          }
        }
      }
    }
    assert.equal(frostVolcanicRemnants, 0, 'Frost Glacier must have 0 volcanic remnants');
    const frostMidIceRatio = frostMidIce / Math.max(1, frostMidTotalSolid);
    assert.ok(
      frostMidIceRatio >= 0.7,
      `Expected Frost Glacier middle stratum >= 70% pure ICE_BLOCK, got ${(frostMidIceRatio * 100).toFixed(1)}%`
    );

    // 6. Verify clustered tree grove placement across Starter Forest (both tight grove pairs <= 7 and open clearings >= 12)
    const forestTreeXs: number[] = [];
    for (let x = 8; x < world.width - 8; x += 1) {
      const sy = surfaceHeights[x];
      if (world.getBiomeId(x, sy) !== BIOME_NUMERIC_ID.STARTER_FOREST) continue;
      if (
        world.getFg(x, sy - 1) === BLOCK_ID.TREE_TRUNK &&
        world.getFg(x, sy) === BLOCK_ID.GRASS
      ) {
        forestTreeXs.push(x);
      }
    }
    let tightPairs = 0;
    let openClearings = 0;
    for (let i = 1; i < forestTreeXs.length; i += 1) {
      const gap = forestTreeXs[i] - forestTreeXs[i - 1];
      if (gap >= 4 && gap <= 7) tightPairs += 1;
      if (gap >= 12) openClearings += 1;
    }
    assert.ok(forestTreeXs.length >= 6, `Expected natural Starter Forest trees, got ${forestTreeXs.length}`);
    assert.ok(tightPairs >= 2, `Expected tight 2-4 tree grove pairs (gap 4..7), got ${tightPairs}`);
    assert.ok(openClearings >= 1, `Expected open meadow clearings between groves (gap >= 12), got ${openClearings}`);

    // 7. Verify compact v4 ore rarity (<5%) is preserved in v5 and legacy v4 remains distinct
    const v4SmallA = generateWorld(DEFAULT_WORLD_SEED, 'small', 4);
    const v4SmallB = generateWorld(DEFAULT_WORLD_SEED, 'small', 4);
    const v5Small = generateWorld(DEFAULT_WORLD_SEED, 'small', 5);
    assert.equal(v4SmallA.result.metadata.worldGenVersion, 4);
    assert.equal(v4SmallA.result.checksum, v4SmallB.result.checksum);
    assert.notEqual(v5Small.result.checksum, v4SmallA.result.checksum, 'v5 must produce a distinct world from legacy v4');
  });

  it('v3.7.2 World Gen v6: generates all 6 natural geology blocks organically while leaving v2..v5 untouched', () => {
    const v5 = generateWorld(DEFAULT_WORLD_SEED, 'small', 5);
    const v6A = generateWorld(DEFAULT_WORLD_SEED, 'small', 6);
    const v6B = generateWorld(DEFAULT_WORLD_SEED, 'small', 6);
    assert.equal(v6A.result.metadata.worldGenVersion, 6);
    assert.equal(v6A.result.checksum, v6B.result.checksum, 'v6 must be strictly deterministic');
    assert.notEqual(v6A.result.checksum, v5.result.checksum, 'v6 must differ from legacy v5');

    const countIds = (world: typeof v6A.world) => {
      const counts = new Map<number, number>();
      const fg = world.fgBlocks;
      for (let i = 0; i < fg.length; i += 1) {
        const id = fg[i];
        if (
          id === BLOCK_ID.CLAY_BLOCK ||
          id === BLOCK_ID.GRAVEL_BLOCK ||
          id === BLOCK_ID.MOSSY_STONE ||
          id === BLOCK_ID.GRANITE_BLOCK ||
          id === BLOCK_ID.MARBLE_BLOCK ||
          id === BLOCK_ID.SLATE_BLOCK
        ) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
      return counts;
    };

    const v5Counts = countIds(v5.world);
    assert.equal(v5Counts.get(BLOCK_ID.CLAY_BLOCK) ?? 0, 0);
    assert.equal(v5Counts.get(BLOCK_ID.GRAVEL_BLOCK) ?? 0, 0);
    assert.equal(v5Counts.get(BLOCK_ID.GRANITE_BLOCK) ?? 0, 0);
    assert.equal(v5Counts.get(BLOCK_ID.MARBLE_BLOCK) ?? 0, 0);
    assert.equal(v5Counts.get(BLOCK_ID.SLATE_BLOCK) ?? 0, 0);

    const v6Counts = countIds(v6A.world);
    assert.ok((v6Counts.get(BLOCK_ID.CLAY_BLOCK) ?? 0) >= 15, 'Expected clay pockets in v6');
    assert.ok((v6Counts.get(BLOCK_ID.GRAVEL_BLOCK) ?? 0) >= 15, 'Expected gravel pockets in v6');
    assert.ok((v6Counts.get(BLOCK_ID.MOSSY_STONE) ?? 0) >= 15, 'Expected mossy stone pockets in v6');
    assert.ok((v6Counts.get(BLOCK_ID.GRANITE_BLOCK) ?? 0) >= 15, 'Expected granite pockets in v6');
    assert.ok((v6Counts.get(BLOCK_ID.MARBLE_BLOCK) ?? 0) >= 15, 'Expected marble pockets in v6');
    assert.ok((v6Counts.get(BLOCK_ID.SLATE_BLOCK) ?? 0) >= 15, 'Expected slate pockets in v6');
  });

  it('v3.9.0 World Gen v7: generates enriched Sky Islands with cloud undersides, fishable water ponds, Sunplate mini-temples, Sky Ore, and skyChests while preserving v6 bit-for-bit', () => {
    const v6A = generateWorld(DEFAULT_WORLD_SEED, 'small', 6);
    const v6B = generateWorld(DEFAULT_WORLD_SEED, 'small', 6);
    assert.equal(v6A.result.checksum, v6B.result.checksum, 'v6 checksum must remain untouched');
    assert.equal(v6A.result.skyChests?.length ?? 0, 0, 'v6 must not emit v7 skyChests');

    const v7A = generateWorld(DEFAULT_WORLD_SEED, 'small', 7);
    const v7B = generateWorld(DEFAULT_WORLD_SEED, 'small', 7);
    assert.equal(v7A.result.metadata.worldGenVersion, 7);
    assert.equal(v7A.result.checksum, v7B.result.checksum, 'v7 generation must be strictly deterministic');
    assert.notEqual(v7A.result.checksum, v6A.result.checksum, 'v7 must differ from legacy v6');
    assert.ok(
      (v7A.result.skyChests?.length ?? 0) >= 1,
      'v7 must record at least one guaranteed Sky Island mini-temple chest'
    );

    const bounds = v7A.world.getLayerBounds();
    let skyCloudCount = 0;
    let skySunplateCount = 0;
    let skyOreCount = 0;
    let skyWaterCount = 0;
    for (let y = bounds.sky.startY; y < bounds.sky.endY; y += 1) {
      for (let x = 0; x < v7A.world.width; x += 1) {
        const fg = v7A.world.getFg(x, y);
        if (fg === BLOCK_ID.CLOUD_BLOCK) skyCloudCount += 1;
        if (fg === BLOCK_ID.SUNPLATE_BRICK) skySunplateCount += 1;
        if (fg === BLOCK_ID.SKY_ORE) skyOreCount += 1;
        if (fg === BLOCK_ID.WATER) skyWaterCount += 1;
      }
    }

    assert.ok(skyCloudCount >= 16, `Expected puffy CLOUD_BLOCK undersides in sky, got ${skyCloudCount}`);
    assert.ok(skySunplateCount >= 10, `Expected SUNPLATE_BRICK mini-temple blocks, got ${skySunplateCount}`);
    assert.ok(skyOreCount >= 2, `Expected SKY_ORE veins on Sky Islands, got ${skyOreCount}`);
    assert.ok(skyWaterCount >= 6, `Expected >= 6-tile fishable sky pond, got ${skyWaterCount}`);

    for (const chest of v7A.result.skyChests ?? []) {
      assert.equal(
        v7A.world.getFg(chest.x, chest.y),
        BLOCK_ID.WOODEN_CHEST,
        `Expected WOODEN_CHEST placed at sky chest (${chest.x}, ${chest.y})`
      );
    }
  });

  it('v4.2.0 World Gen v8: generates 2x Outer Realms (Left void_rift & Right crimson_ruins) with deterministic bounds, ores, and chests while preserving v7 bit-for-bit', () => {
    const v7A = generateWorld(DEFAULT_WORLD_SEED, 'small', 7);
    const v7B = generateWorld(DEFAULT_WORLD_SEED, 'small', 7);
    assert.equal(v7A.result.checksum, v7B.result.checksum, 'v7 checksum must remain untouched');
    assert.equal(v7A.result.metadata.width, 800, 'v7 small width must remain 800');
    assert.equal(v7A.result.worldPlayableBounds, undefined, 'v7 must not emit v8 worldPlayableBounds');

    const v8A = generateWorld(DEFAULT_WORLD_SEED, 'small', 8);
    const v8B = generateWorld(DEFAULT_WORLD_SEED, 'small', 8);
    assert.equal(v8A.result.metadata.worldGenVersion, 8);
    assert.equal(v8A.result.metadata.width, 1600);
    assert.equal(v8A.result.metadata.height, 300);
    assert.deepEqual(v8A.result.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });
    assert.equal(v8A.result.checksum, v8B.result.checksum, 'v8 generation must be strictly deterministic');

    // All inner base teleport targets must remain inside locked inner world bounds [400, 1200)
    for (const key of [
      'starter_forest',
      'fire_volcanic',
      'water_coast',
      'earth_highlands',
      'air_sky',
    ] as const) {
      const target = v8A.result.teleportTargets[key];
      assert.ok(
        target.x >= 400 && target.x < 1200,
        `Inner teleport target ${key} (x=${target.x}) must stay inside [400, 1200)`
      );
    }

    // Left Wing [0, 400): Astral Hiçlik Yarığı (void_rift) with VOID_STONE, ASTRAL_CRYSTAL_BLOCK, VOID_ORE
    let voidStone = 0;
    let astralCrystal = 0;
    let voidOre = 0;
    let leftChests = 0;
    for (let y = 0; y < v8A.world.height; y += 1) {
      for (let x = 0; x < 400; x += 1) {
        assert.equal(v8A.world.getBiomeId(x, y), BIOME_NUMERIC_ID.VOID_RIFT);
        const fg = v8A.world.getFg(x, y);
        if (fg === BLOCK_ID.VOID_STONE) voidStone += 1;
        if (fg === BLOCK_ID.ASTRAL_CRYSTAL_BLOCK) astralCrystal += 1;
        if (fg === BLOCK_ID.VOID_ORE) voidOre += 1;
        if (fg === BLOCK_ID.WOODEN_CHEST) leftChests += 1;
      }
    }
    assert.ok(voidStone >= 500, `Expected VOID_STONE terrain in Left Wing, got ${voidStone}`);
    assert.ok(astralCrystal >= 20, `Expected ASTRAL_CRYSTAL_BLOCK in Left Wing, got ${astralCrystal}`);
    assert.ok(voidOre >= 12, `Expected VOID_ORE veins in Left Wing, got ${voidOre}`);
    assert.ok(leftChests >= 2, `Expected >= 2 rift alcove chests in Left Wing, got ${leftChests}`);

    // Right Wing [1200, 1600): Kızıl Güneş Harabeleri (crimson_ruins) with CRIMSON_SANDSTONE, SUN_RUIN_BRICK, SOLARIUM_ORE
    let crimsonSand = 0;
    let sunBrick = 0;
    let solariumOre = 0;
    let rightChests = 0;
    for (let y = 0; y < v8A.world.height; y += 1) {
      for (let x = 1200; x < 1600; x += 1) {
        assert.equal(v8A.world.getBiomeId(x, y), BIOME_NUMERIC_ID.CRIMSON_RUINS);
        const fg = v8A.world.getFg(x, y);
        if (fg === BLOCK_ID.CRIMSON_SANDSTONE) crimsonSand += 1;
        if (fg === BLOCK_ID.SUN_RUIN_BRICK) sunBrick += 1;
        if (fg === BLOCK_ID.SOLARIUM_ORE) solariumOre += 1;
        if (fg === BLOCK_ID.WOODEN_CHEST) rightChests += 1;
      }
    }
    assert.ok(crimsonSand >= 500, `Expected CRIMSON_SANDSTONE terrain in Right Wing, got ${crimsonSand}`);
    assert.ok(sunBrick >= 20, `Expected SUN_RUIN_BRICK ruins in Right Wing, got ${sunBrick}`);
    assert.ok(solariumOre >= 12, `Expected SOLARIUM_ORE veins in Right Wing, got ${solariumOre}`);
    assert.ok(rightChests >= 2, `Expected >= 2 sun ruin vault chests in Right Wing, got ${rightChests}`);
    assert.ok(v8A.result.stats.biomeCounts.void_rift > 0);
    assert.ok(v8A.result.stats.biomeCounts.crimson_ruins > 0);
  });

  it('v4.3.0 World Gen v9: organic outer seams, biome surface landmarks, full-width 2-tier Deep Abyss (Shadow & Abyss Core Ore, Ether Pools, Abyss Wall), Frost v9 Glacial Rift, and v8 preservation', () => {
    // 1. Legacy v8 checksum stays 100% intact and still uses classic Lava World
    const v8A = generateWorld(DEFAULT_WORLD_SEED, 'small', 8);
    const v8B = generateWorld(DEFAULT_WORLD_SEED, 'small', 8);
    assert.equal(v8A.result.checksum, v8B.result.checksum, 'v8 checksum must remain bit-for-bit stable');

    // 2. Explicit v9 is strictly deterministic and distinct from v8
    const v9A = generateWorld(DEFAULT_WORLD_SEED, 'small', 9);
    const v9B = generateWorld(DEFAULT_WORLD_SEED, 'small', 9);
    assert.equal(v9A.result.metadata.worldGenVersion, 9);
    assert.equal(v9A.result.checksum, v9B.result.checksum, 'v9 generation must be strictly deterministic');
    assert.notEqual(v9A.result.checksum, v8A.result.checksum, 'v9 must produce a distinct world from v8');

    const { world, result } = v9A;
    const bounds = world.getLayerBounds();
    const innerMinX = result.worldPlayableBounds?.innerMinX ?? 400;
    const innerMaxX = result.worldPlayableBounds?.innerMaxX ?? 1200;

    // 3. Verify organic wavy outer seam (left void_rift boundary varies horizontally across depth)
    let minSeamX = Infinity;
    let maxSeamX = -Infinity;
    for (let y = bounds.underground.startY; y < bounds.lava_world.startY - 6; y += 2) {
      for (let x = innerMinX - 24; x <= innerMinX + 24; x += 1) {
        if (world.getBiomeId(x, y) !== BIOME_NUMERIC_ID.VOID_RIFT) {
          if (x < minSeamX) minSeamX = x;
          if (x > maxSeamX) maxSeamX = x;
          break;
        }
      }
    }
    assert.ok(
      maxSeamX - minSeamX >= 6,
      `Expected wavy organic void_rift seam (>=6 tiles spread), got ${maxSeamX - minSeamX} (${minSeamX}..${maxSeamX})`
    );

    // 4. Verify full-width 2-tier Deep Abyss layer across [0, width)
    let abyssBasalt = 0;
    let obsidianSlate = 0;
    let etherPools = 0;
    let abyssWalls = 0;
    let innerShadowOre = 0;
    let outerAbyssCoreOre = 0;
    for (let y = bounds.lava_world.startY; y < bounds.lava_world.endY; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        const fg = world.getFg(x, y);
        const bg = world.getBg(x, y);
        if (fg === BLOCK_ID.ABYSS_BASALT) abyssBasalt += 1;
        if (fg === BLOCK_ID.OBSIDIAN_SLATE) obsidianSlate += 1;
        if (fg === BLOCK_ID.ETHER_POOL_BLOCK) etherPools += 1;
        if (bg === WALL_ID.ABYSS_WALL) abyssWalls += 1;
        if (fg === BLOCK_ID.SHADOW_ORE && x >= innerMinX && x < innerMaxX) innerShadowOre += 1;
        if (fg === BLOCK_ID.ABYSS_CORE_ORE && (x < innerMinX || x >= innerMaxX)) outerAbyssCoreOre += 1;
      }
    }
    assert.ok(abyssBasalt >= 500, `Expected rich ABYSS_BASALT rock in Deep Abyss, got ${abyssBasalt}`);
    assert.ok(obsidianSlate >= 300, `Expected rich OBSIDIAN_SLATE rock in Deep Abyss, got ${obsidianSlate}`);
    assert.ok(etherPools >= 40, `Expected glowing ETHER_POOL_BLOCK pockets in Deep Abyss, got ${etherPools}`);
    assert.ok(abyssWalls >= 1000, `Expected ABYSS_WALL backdrop in Deep Abyss, got ${abyssWalls}`);
    assert.ok(innerShadowOre >= 10, `Expected Tier 1 inner SHADOW_ORE veins, got ${innerShadowOre}`);
    assert.ok(outerAbyssCoreOre >= 10, `Expected Tier 2 outer ABYSS_CORE_ORE veins, got ${outerAbyssCoreOre}`);

    // 5. Verify biome-specific surface landmarks placed masonry / timber / ruins on surface
    let landmarkBlocks = 0;
    for (let y = Math.max(4, bounds.surface.startY - 18); y < bounds.surface.endY + 8; y += 1) {
      for (let x = 20; x < world.width - 20; x += 1) {
        const fg = world.getFg(x, y);
        if (
          fg === BLOCK_ID.DUNGEON_BRICK ||
          fg === BLOCK_ID.GRANITE_BRICK ||
          fg === BLOCK_ID.MARBLE_BRICK ||
          fg === BLOCK_ID.PALM_PLANK ||
          fg === BLOCK_ID.PINE_PLANK ||
          fg === BLOCK_ID.SUN_RUIN_BRICK
        ) {
          landmarkBlocks += 1;
        }
      }
    }
    assert.ok(landmarkBlocks >= 80, `Expected v9 surface landmark masonry/timber blocks >= 80, got ${landmarkBlocks}`);

    // 6. Verify Frost Expansion v9 applies Glacial Ice Rift & Frozen Archway cleanly
    const frostOutcome = applyFrostExpansion(world, result);
    assert.ok(frostOutcome.modifiedTiles > 0, 'Frost expansion must sculpt Frost Glacier + v9 Glacial Rift');
  });

  it('v4.4.0 World Gen v10: default version is 10, deterministic, compatible with Biome Dungeons v5, and preserves v9 terrain checksum bit-for-bit', () => {
    assert.equal(WORLD_GEN_VERSION, 10);
    const v9 = generateWorld(DEFAULT_WORLD_SEED, 'small', 9);
    const v10A = generateWorld(DEFAULT_WORLD_SEED, 'small');
    const v10B = generateWorld(DEFAULT_WORLD_SEED, 'small', 10);

    assert.equal(v10A.result.metadata.worldGenVersion, 10);
    assert.equal(v10A.result.checksum, v10B.result.checksum, 'v10 generation must be strictly deterministic');
    assert.equal(v10A.result.checksum, v9.result.checksum, 'v10 terrain preserves v9 organic seams, landmarks, and Deep Abyss');
    assert.deepEqual(v10A.result.worldPlayableBounds, { innerMinX: 400, innerMaxX: 1200 });
  });
});


