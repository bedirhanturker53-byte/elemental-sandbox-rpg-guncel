import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getAllBlocks, getBlockByKey } from '../data/BlockRegistry';
import { getAllBosses, getBossById } from '../data/BossRegistry';
import { getAllEnemies, getEnemyById } from '../data/EnemyRegistry';
import {
  getAllArmorSets,
  getAllItems,
  getArmorSetById,
  getItemById,
  getItemPickaxePower,
} from '../data/ItemRegistry';
import { getAllNpcs } from '../data/NPCRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import { analyzeProgressionReachability } from './progressionIntegrityLogic';
import { getPickaxeMaxVeinBlocks } from './veinMineLogic';

const OUTER_REALM_NORMAL_ENEMY_IDS = [
  'void_stalker',
  'astral_wisp',
  'rift_golem',
  'void_prism_sniper',
  'rift_flanker',
  'sun_sentinel',
  'dune_scorpion',
  'scarlet_wraith',
  'phalanx_shield_guard',
] as const;

const INNER_ABYSS_ENEMY_IDS = ['abyss_crawler', 'ether_wisp'] as const;
const OUTER_ABYSS_ENEMY_IDS = ['void_reaper', 'abyssal_colossus', 'abyss_ether_bomber'] as const;

const INNER_MINIBOSS_IDS = [
  'miniboss_root_golem',
  'miniboss_frost_knight',
  'miniboss_tide_warden',
  'miniboss_ember_smith',
] as const;

const OUTER_MINIBOSS_IDS = ['miniboss_void_warden', 'miniboss_solar_commander'] as const;

function average(values: readonly number[]): number {
  assert.ok(values.length > 0, 'Cannot average empty numeric array');
  let sum = 0;
  for (const v of values) {
    sum += v;
  }
  return sum / values.length;
}

function computeFullSetTotalDefense(setId: string): number {
  const setDef = getArmorSetById(setId);
  assert.ok(setDef, `Expected armor set ${setId} to exist`);
  let totalDef = setDef.bonusDefense;
  for (const itemId of setDef.itemIds) {
    const item = getItemById(itemId);
    assert.ok(item, `Expected armor piece ${itemId} to exist`);
    totalDef += item.stats?.defense ?? 0;
  }
  return totalDef;
}

describe('v4.6.0 Automated Endgame Balance & Progression Gate', () => {
  it('Gate 1: Outer Realms normal enemies average HP & ATK >= 1.5x Inner World normal enemies and hold 18–32 DEF band', () => {
    const allEnemies = getAllEnemies();
    const outerIdSet = new Set<string>([
      ...OUTER_REALM_NORMAL_ENEMY_IDS,
      ...OUTER_ABYSS_ENEMY_IDS,
      ...OUTER_MINIBOSS_IDS,
    ]);
    const innerAbyssSet = new Set<string>(INNER_ABYSS_ENEMY_IDS);

    const innerNormalEnemies = allEnemies.filter(
      (enemy) =>
        enemy.rank !== 'mini_boss' &&
        !outerIdSet.has(enemy.id) &&
        !innerAbyssSet.has(enemy.id) &&
        enemy.spawnWeight > 0
    );
    const outerNormalEnemies = OUTER_REALM_NORMAL_ENEMY_IDS.map((id) => {
      const enemy = getEnemyById(id);
      assert.ok(enemy, `Expected outer enemy ${id}`);
      return enemy;
    });

    assert.ok(innerNormalEnemies.length >= 20, 'Should compare against full inner-world normal pool');
    assert.equal(outerNormalEnemies.length, 9);

    const innerAvgHp = average(innerNormalEnemies.map((e) => e.maxHp));
    const innerAvgAtk = average(innerNormalEnemies.map((e) => e.damage));
    const outerAvgHp = average(outerNormalEnemies.map((e) => e.maxHp));
    const outerAvgAtk = average(outerNormalEnemies.map((e) => e.damage));

    assert.ok(
      outerAvgHp >= innerAvgHp * 1.5,
      `Outer Realms avg HP (${outerAvgHp.toFixed(1)}) must be >= 1.5x Inner avg HP (${innerAvgHp.toFixed(1)})`
    );
    assert.ok(
      outerAvgAtk >= innerAvgAtk * 1.5,
      `Outer Realms avg ATK (${outerAvgAtk.toFixed(1)}) must be >= 1.5x Inner avg ATK (${innerAvgAtk.toFixed(1)})`
    );

    for (const enemy of outerNormalEnemies) {
      assert.ok(
        enemy.defense >= 18 && enemy.defense <= 32,
        `Outer enemy ${enemy.id} defense (${enemy.defense}) must sit within the 18-32 endgame band`
      );
      assert.ok(enemy.maxHp >= 400, `Outer enemy ${enemy.id} HP (${enemy.maxHp}) must be >= 400`);
      assert.ok(enemy.damage >= 60, `Outer enemy ${enemy.id} ATK (${enemy.damage}) must be >= 60`);
    }
  });

  it('Gate 2: Tier-2 Outer Deep Abyss enemies are >= 1.4x deadlier than Tier-1 Inner Deep Abyss and top all normal layers', () => {
    const innerAbyss = INNER_ABYSS_ENEMY_IDS.map((id) => {
      const e = getEnemyById(id);
      assert.ok(e, `Expected inner abyss enemy ${id}`);
      return e;
    });
    const outerAbyss = OUTER_ABYSS_ENEMY_IDS.map((id) => {
      const e = getEnemyById(id);
      assert.ok(e, `Expected outer abyss enemy ${id}`);
      return e;
    });
    const outerSurface = OUTER_REALM_NORMAL_ENEMY_IDS.map((id) => getEnemyById(id)!);

    const innerAvgHp = average(innerAbyss.map((e) => e.maxHp));
    const innerAvgAtk = average(innerAbyss.map((e) => e.damage));
    const outerAbyssAvgHp = average(outerAbyss.map((e) => e.maxHp));
    const outerAbyssAvgAtk = average(outerAbyss.map((e) => e.damage));
    const outerSurfaceAvgHp = average(outerSurface.map((e) => e.maxHp));
    const outerSurfaceAvgAtk = average(outerSurface.map((e) => e.damage));

    assert.ok(
      outerAbyssAvgHp >= innerAvgHp * 1.4,
      `Tier-2 Abyss avg HP (${outerAbyssAvgHp.toFixed(1)}) must be >= 1.4x Tier-1 Abyss (${innerAvgHp.toFixed(1)})`
    );
    assert.ok(
      outerAbyssAvgAtk >= innerAvgAtk * 1.4,
      `Tier-2 Abyss avg ATK (${outerAbyssAvgAtk.toFixed(1)}) must be >= 1.4x Tier-1 Abyss (${innerAvgAtk.toFixed(1)})`
    );
    assert.ok(
      outerAbyssAvgHp > outerSurfaceAvgHp && outerAbyssAvgAtk > outerSurfaceAvgAtk,
      'Tier-2 Deep Abyss must be deadlier than Outer Realms surface/cave biomes'
    );
  });

  it('Gate 3: Outer Realm Mini-Bosses decisively outscale Inner Mini-Bosses, and Bosses 13-15 form a monotonic endgame pinnacle above Inner Final Boss', () => {
    const innerMinis = INNER_MINIBOSS_IDS.map((id) => getEnemyById(id)!);
    const outerMinis = OUTER_MINIBOSS_IDS.map((id) => getEnemyById(id)!);
    const maxInnerMiniHp = Math.max(...innerMinis.map((e) => e.maxHp));
    const maxInnerMiniAtk = Math.max(...innerMinis.map((e) => e.damage));

    for (const mini of outerMinis) {
      assert.ok(
        mini.maxHp >= maxInnerMiniHp * 2.0,
        `Outer mini-boss ${mini.id} HP (${mini.maxHp}) must be >= 2.0x strongest inner mini-boss (${maxInnerMiniHp})`
      );
      assert.ok(
        mini.damage >= maxInnerMiniAtk * 1.8,
        `Outer mini-boss ${mini.id} ATK (${mini.damage}) must be >= 1.8x strongest inner mini-boss (${maxInnerMiniAtk})`
      );
    }

    const innerFinal = getBossById('lord_of_ancient_balance');
    const boss13 = getBossById('void_eye_devourer');
    const boss14 = getBossById('crimson_pharaoh');
    const boss15 = getBossById('abyss_sovereign');
    assert.ok(innerFinal && boss13 && boss14 && boss15);

    assert.ok(
      boss13.stats.maxHealth > innerFinal.stats.maxHealth &&
        boss14.stats.maxHealth > boss13.stats.maxHealth &&
        boss15.stats.maxHealth > boss14.stats.maxHealth,
      'Bosses 13 -> 14 -> 15 HP must scale strictly upward above Inner World Final Boss'
    );
    assert.ok(
      boss13.stats.defense > innerFinal.stats.defense &&
        boss14.stats.defense > boss13.stats.defense &&
        boss15.stats.defense > boss14.stats.defense,
      'Bosses 13 -> 14 -> 15 DEF must scale strictly upward above Inner World Final Boss'
    );
    assert.ok(
      boss15.stats.elementalDamage > boss14.stats.elementalDamage &&
        boss14.stats.elementalDamage > boss13.stats.elementalDamage &&
        boss13.stats.elementalDamage > innerFinal.stats.elementalDamage,
      'Bosses 13 -> 14 -> 15 elemental damage must scale strictly upward above Inner World Final Boss'
    );
    assert.equal(
      Math.max(...getAllBosses().map((b) => b.stats.maxHealth)),
      boss15.stats.maxHealth,
      'Boss 15 (Kara Uçurum Hükümdarı) must hold the highest boss HP in the game'
    );
  });

  it('Gate 4: Endgame armor sets and weapons deliver an unmistakable power jump with strict craftable < relic/signature < boss legendary hierarchy', () => {
    const allSets = getAllArmorSets();
    assert.equal(allSets.length, 16);

    const standardElementSetIds = [
      'fire_guardian_set',
      'tidal_set',
      'mountain_set',
      'gale_set',
      'frost_set',
      'tempest_set',
      'elemental_set',
      'meteor_set',
    ] as const;
    const maxStandardElementDef = Math.max(
      ...standardElementSetIds.map((id) => computeFullSetTotalDefense(id))
    );
    const balanceDef = computeFullSetTotalDefense('balance_set');
    const voidDef = computeFullSetTotalDefense('void_set');
    const solariumDef = computeFullSetTotalDefense('solarium_set');
    const abyssDef = computeFullSetTotalDefense('abyss_set');

    assert.ok(
      voidDef > maxStandardElementDef && voidDef > balanceDef,
      `Void Set (${voidDef} DEF) must surpass all standard Element sets (${maxStandardElementDef}) and inner Balance Set (${balanceDef})`
    );
    assert.ok(
      solariumDef > voidDef,
      `Solarium Set (${solariumDef} DEF) must provide heavier frontline defense than Void Set (${voidDef})`
    );
    assert.ok(
      abyssDef > solariumDef,
      `Abyss Set (${abyssDef} DEF) must surpass Solarium Set (${solariumDef})`
    );

    const highestDefAcrossAllSets = Math.max(
      ...allSets.map((s) => computeFullSetTotalDefense(s.id))
    );
    assert.equal(
      abyssDef,
      highestDefAcrossAllSets,
      'Kara Uçurum Seti (abyss_set) must have the highest total DEF across all 16 armor sets'
    );

    // Weapon hierarchy checks
    const topInnerWeaponDmg = Math.max(
      getItemById('blade_of_balance')?.baseDamage ?? 0,
      getItemById('storm_titan_hammer')?.baseDamage ?? 0,
      getItemById('storm_greatsword')?.baseDamage ?? 0
    );

    const craftableOuterDmgs = [
      getItemById('bow_crimson_sun')?.baseDamage ?? 0,
      getItemById('staff_astral_rift')?.baseDamage ?? 0,
      getItemById('sword_solarium_blade')?.baseDamage ?? 0,
    ];
    const relicAndSigDmgs = [
      getItemById('bow_astral_weaver')?.baseDamage ?? 0,
      getItemById('glaive_sun_phalanx')?.baseDamage ?? 0,
      getItemById('rifle_astral_prism')?.baseDamage ?? 0,
      getItemById('spear_phalanx_bastion')?.baseDamage ?? 0,
      getItemById('scythe_abyss')?.baseDamage ?? 0,
    ];
    const voidStaffDmg = getItemById('staff_void_singularity')?.baseDamage ?? 0;
    const eclipseBladeDmg = getItemById('blade_solar_eclipse')?.baseDamage ?? 0;
    const abyssRendDmg = getItemById('greatsword_abyss_rend')?.baseDamage ?? 0;

    assert.ok(
      Math.min(...craftableOuterDmgs) >= topInnerWeaponDmg + 15,
      `Craftable Outer Realms weapons (min ${Math.min(...craftableOuterDmgs)}) must jump clearly above top Inner weapons (${topInnerWeaponDmg})`
    );
    assert.ok(
      Math.max(...relicAndSigDmgs) > Math.max(...craftableOuterDmgs),
      'Outer dungeon relics / Abyss craftables must outscale base Outer craftable weapons'
    );
    assert.ok(
      voidStaffDmg > Math.max(...relicAndSigDmgs) &&
        eclipseBladeDmg > voidStaffDmg &&
        abyssRendDmg > eclipseBladeDmg,
      'Boss 13 -> 14 -> 15 Legendary weapons must sit unmistakably at the top of the damage pyramid'
    );
    assert.equal(
      Math.max(...getAllItems().map((item) => item.baseDamage ?? 0)),
      abyssRendDmg,
      'greatsword_abyss_rend must hold the highest baseDamage of any weapon in the game'
    );
  });

  it('Gate 5: Tightened ore/pickaxe ladder (60 -> 75 -> 88; pickaxe_void 90, pickaxe_abyss 100) has ZERO progression soft-locks', () => {
    const shadowOre = getBlockByKey('shadow_ore');
    const voidOre = getBlockByKey('void_ore');
    const solariumOre = getBlockByKey('solarium_ore');
    const abyssCoreOre = getBlockByKey('abyss_core_ore');
    assert.ok(shadowOre && voidOre && solariumOre && abyssCoreOre);

    assert.equal(shadowOre.requiredPickaxePower, 60);
    assert.equal(voidOre.requiredPickaxePower, 75);
    assert.equal(solariumOre.requiredPickaxePower, 75);
    assert.equal(abyssCoreOre.requiredPickaxePower, 88);

    assert.ok(
      shadowOre.requiredPickaxePower < voidOre.requiredPickaxePower &&
        voidOre.requiredPickaxePower === solariumOre.requiredPickaxePower &&
        solariumOre.requiredPickaxePower < abyssCoreOre.requiredPickaxePower
    );

    const pickVoid = getItemById('pickaxe_void');
    const pickAbyss = getItemById('pickaxe_abyss');
    assert.ok(pickVoid && pickAbyss);
    assert.equal(getItemPickaxePower(pickVoid), 90);
    assert.equal(getItemPickaxePower(pickAbyss), 100);
    assert.equal(getPickaxeMaxVeinBlocks(pickVoid), 16);
    assert.equal(getPickaxeMaxVeinBlocks(pickAbyss), 16);
    assert.ok(
      (pickAbyss.miningSpeedMultiplier ?? 0) > (pickVoid.miningSpeedMultiplier ?? 0),
      'pickaxe_abyss must mine faster than pickaxe_void'
    );

    // Zero soft-locks across the entire game BFS graph
    const report = analyzeProgressionReachability({
      blocks: getAllBlocks(),
      items: getAllItems(),
      recipes: getAllRecipes(),
      enemies: getAllEnemies(),
      bosses: getAllBosses(),
      npcs: getAllNpcs(),
    });
    assert.equal(report.maxReachablePickaxePower, 100);
    assert.deepEqual(report.unreachableOres, []);
    assert.deepEqual(report.unreachableStations, []);
    assert.deepEqual(report.unreachablePickaxes, []);
    assert.deepEqual(report.circularRecipes, []);
    assert.deepEqual(report.brokenBossSeals, []);
  });
});
