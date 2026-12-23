import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_DEFINITIONS,
  TOTAL_ACHIEVEMENTS,
} from '../data/AchievementRegistry';
import { getAllBlocks } from '../data/BlockRegistry';
import { getAllBosses } from '../data/BossRegistry';
import { getAllEnemies } from '../data/EnemyRegistry';
import { ARMOR_SET_DEFINITIONS, getAllItems, getItemById } from '../data/ItemRegistry';
import { getAllNpcs } from '../data/NPCRegistry';
import { getAllRecipes } from '../data/RecipeRegistry';
import { GAME_VERSION } from '../storage/SaveManager';
import { auditItemRarityCatalog } from './itemRarityLogic';
import { analyzeProgressionReachability } from './progressionIntegrityLogic';

import { BIOME_POTION_IDS } from './biomeMechanicsLogic';
import { ALL_ENEMY_BEHAVIOR_ARCHETYPES } from './enemyBehaviorLogic';
import { SIGNATURE_DROP_TABLE } from './signatureDropLogic';

test('v4.6.4 Release Gate: GAME_VERSION is 4.6.4', () => {
  assert.equal(GAME_VERSION, '4.6.4');
});

test('v4.3.0 Release Gate: all 16 x 3/3 armor set families are complete, valid, and grant set bonuses', () => {
  assert.equal(ARMOR_SET_DEFINITIONS.length, 16, 'Expected exactly 16 armor set families');

  const seenSetIds = new Set<string>();
  for (const setDef of ARMOR_SET_DEFINITIONS) {
    assert.ok(!seenSetIds.has(setDef.id), `Duplicate armor set id: ${setDef.id}`);
    seenSetIds.add(setDef.id);

    assert.equal(setDef.requiredPieces, 3, `Armor set ${setDef.id} must require 3 pieces`);
    assert.equal(setDef.itemIds.length, 3, `Armor set ${setDef.id} must declare 3 itemIds`);

    const slotTypes = new Set<string>();
    for (const itemId of setDef.itemIds) {
      const item = getItemById(itemId);
      assert.ok(item, `Missing armor piece ${itemId} in set ${setDef.id}`);
      assert.equal(item.category, 'armor', `Item ${itemId} in set ${setDef.id} must be armor`);
      assert.ok(item.armorSlot, `Armor piece ${itemId} must specify armorSlot`);
      slotTypes.add(item.armorSlot);
    }

    assert.deepEqual(
      [...slotTypes].sort(),
      ['chest', 'helmet', 'legs'],
      `Armor set ${setDef.id} must have 1 helmet, 1 chest, and 1 legs piece`
    );

    const hasSetBonus =
      setDef.bonusDefense > 0 ||
      setDef.bonusMaxHealth > 0 ||
      setDef.bonusMaxMana > 0 ||
      (setDef.bonusAllDamagePct ?? 0) > 0 ||
      (setDef.bonusMagicDamagePct ?? 0) > 0 ||
      (setDef.bonusPhysicalDamagePct ?? 0) > 0 ||
      (setDef.bonusCritDamagePct ?? 0) > 0 ||
      (setDef.bonusHpRegenPerSec ?? 0) > 0 ||
      Boolean(setDef.bonusElementDamage);
    assert.equal(hasSetBonus, true, `Armor set ${setDef.id} must grant at least one set bonus`);
  }
});

test('v4.3.0 Release Gate: all 15 bosses have valid HP/DEF/damage curves and progression metadata', () => {
  const bosses = getAllBosses();
  assert.equal(bosses.length, 15, 'Expected exactly 15 bosses in BossRegistry');

  const seenBossIds = new Set<string>();
  const byId = new Map(bosses.map((b) => [b.id, b] as const));

  for (const boss of bosses) {
    assert.ok(!seenBossIds.has(boss.id), `Duplicate boss id: ${boss.id}`);
    seenBossIds.add(boss.id);

    assert.ok(boss.stats.maxHealth >= 1000, `Boss ${boss.id} maxHealth too low: ${boss.stats.maxHealth}`);
    assert.ok(boss.stats.defense >= 10, `Boss ${boss.id} defense too low: ${boss.stats.defense}`);
    assert.ok(
      boss.stats.physicalDamage >= 40 && boss.stats.elementalDamage >= 40,
      `Boss ${boss.id} damage values must be >= 40`
    );
    assert.ok(boss.stats.moveSpeed > 0, `Boss ${boss.id} moveSpeed must be positive`);
    assert.ok(boss.xpReward > 0, `Boss ${boss.id} xpReward must be positive`);
    assert.ok(boss.elements.length >= 1, `Boss ${boss.id} must declare at least 1 element`);
    assert.ok(boss.lootTable.length >= 1, `Boss ${boss.id} must have lootTable entries`);
  }

  // Verify core progression scaling curve: Starter < Elemental Guardians < Final Boss < Echo Bosses
  const root = byId.get('ancient_root_guardian');
  const fire = byId.get('fire_guardian');
  const water = byId.get('water_guardian');
  const earth = byId.get('earth_guardian');
  const air = byId.get('air_guardian');
  const frost = byId.get('frost_lord');
  const storm = byId.get('storm_titan');
  const finalBoss = byId.get('lord_of_ancient_balance');

  assert.ok(root && fire && water && earth && air && frost && storm && finalBoss);
  assert.ok(root.stats.maxHealth < fire.stats.maxHealth);
  assert.ok(fire.stats.maxHealth < finalBoss.stats.maxHealth);
  assert.ok(water.stats.maxHealth < finalBoss.stats.maxHealth);
  assert.ok(earth.stats.maxHealth < finalBoss.stats.maxHealth);
  assert.ok(air.stats.maxHealth < finalBoss.stats.maxHealth);
  assert.ok(frost.stats.maxHealth > root.stats.maxHealth);
  assert.ok(storm.stats.maxHealth > root.stats.maxHealth);

  for (const [echoId, baseId] of [
    ['echo_fire_guardian', 'fire_guardian'],
    ['echo_water_guardian', 'water_guardian'],
    ['echo_earth_guardian', 'earth_guardian'],
    ['echo_air_guardian', 'air_guardian'],
  ] as const) {
    const echo = byId.get(echoId);
    const base = byId.get(baseId);
    assert.ok(echo && base, `Missing echo/base boss pair ${echoId} / ${baseId}`);
    assert.equal(echo.tier, 'echo');
    assert.ok(
      echo.stats.maxHealth > base.stats.maxHealth,
      `Echo boss ${echoId} HP must exceed base ${baseId}`
    );
    assert.ok(
      echo.stats.defense > base.stats.defense,
      `Echo boss ${echoId} DEF must exceed base ${baseId}`
    );
    assert.ok(
      echo.stats.physicalDamage > base.stats.physicalDamage,
      `Echo boss ${echoId} damage must exceed base ${baseId}`
    );
    assert.ok(
      finalBoss.stats.maxHealth >= echo.stats.maxHealth,
      `Final Boss HP must remain >= Echo boss ${echoId}`
    );
  }
});

test('v4.4.0 Release Gate: all 32 achievements are unique and belong to valid categories', () => {
  assert.equal(TOTAL_ACHIEVEMENTS, 32);
  assert.equal(ACHIEVEMENT_DEFINITIONS.length, 32);

  const validCategoryIds = new Set(ACHIEVEMENT_CATEGORIES.map((c) => c.id));
  const seenIds = new Set<string>();

  for (const ach of ACHIEVEMENT_DEFINITIONS) {
    assert.ok(!seenIds.has(ach.id), `Duplicate achievement id: ${ach.id}`);
    seenIds.add(ach.id);
    assert.ok(validCategoryIds.has(ach.category), `Invalid achievement category: ${ach.category}`);
    assert.ok(ach.title.trim().length > 0, `Empty title on achievement ${ach.id}`);
    assert.ok(ach.description.trim().length > 0, `Empty description on achievement ${ach.id}`);
    assert.ok(ach.icon.trim().length > 0, `Empty icon on achievement ${ach.id}`);
  }
});

test('v4.0.0 Final Release Gate: progressionIntegrityLogic proves ZERO soft-locks across full game graph', () => {
  const report = analyzeProgressionReachability({
    blocks: getAllBlocks(),
    items: getAllItems(),
    recipes: getAllRecipes(),
    enemies: getAllEnemies(),
    bosses: getAllBosses(),
    npcs: getAllNpcs(),
  });

  assert.deepEqual(report.unreachableOres, []);
  assert.deepEqual(report.unreachableStations, []);
  assert.deepEqual(report.unreachablePickaxes, []);
  assert.deepEqual(report.circularRecipes, []);
  assert.deepEqual(report.brokenBossSeals, []);
  assert.equal(report.maxReachablePickaxePower, 100);
});

test('v4.0.1 Release Gate: consolidated 3-tier fishing rod ladder and strict 5-tier item rarity standard', () => {
  assert.equal(getItemById('basic_fishing_rod'), undefined);
  assert.equal(getItemById('advanced_fishing_rod'), undefined);
  assert.ok(getItemById('wooden_fishing_rod'));
  assert.ok(getItemById('iron_fishing_rod'));
  assert.ok(getItemById('sky_fishing_rod'));

  const rarityAudit = auditItemRarityCatalog(getAllItems());
  assert.equal(rarityAudit.mythicCount, 0);
  assert.deepEqual(rarityAudit.unclassifiedIds, []);
  assert.deepEqual(rarityAudit.issues, []);

  // v4.2.1 Outer Realm boss seals, trophies, legendary weapons, and Expert boss accessories
  for (const id of [
    'seal_void_eye',
    'seal_crimson_pharaoh',
    'trophy_void_eye',
    'trophy_crimson_pharaoh',
    'staff_void_singularity',
    'blade_solar_eclipse',
    'acc_expert_void_iris',
    'acc_expert_solar_crown',
  ] as const) {
    assert.ok(getItemById(id), `Expected v4.2.1 item ${id} in ItemRegistry`);
  }

  // v4.3.0 Deep Abyss blocks, ores, armor set, weapons, signature drops, boss seal/trophy/relic
  for (const id of [
    'abyss_basalt',
    'obsidian_slate',
    'shadow_ore',
    'shadow_bar',
    'abyss_core_ore',
    'abyss_core_bar',
    'abyss_helmet',
    'abyss_chestplate',
    'abyss_leggings',
    'pickaxe_abyss',
    'scythe_abyss',
    'seal_abyss_sovereign',
    'trophy_abyss_sovereign',
    'greatsword_abyss_rend',
    'acc_abyss_veil',
    'acc_obsidian_core',
    'acc_expert_abyss_heart',
  ] as const) {
    assert.ok(getItemById(id), `Expected v4.3.0 item ${id} in ItemRegistry`);
  }

  // v4.4.0 Biome Dungeon keys (5), non-craftable relics (12), and v4.5.0 65 total enemies (including 6 Mini-Bosses & 14 AI enemies)
  assert.equal(getAllEnemies().length, 65, 'Expected 65 enemies in v4.5.0');
  assert.equal(SIGNATURE_DROP_TABLE.length, 28, 'Expected 28 monster signature drops in v4.5.0');
  const recipeOutputs = new Set(getAllRecipes().map((r) => r.outputItemId));
  for (const keyId of [
    'key_frost_dungeon',
    'key_tide_dungeon',
    'key_ash_dungeon',
    'key_void_vault',
    'key_solar_tomb',
  ] as const) {
    assert.ok(getItemById(keyId), `Expected v4.4.0 dungeon key ${keyId} in ItemRegistry`);
  }
  for (const relicId of [
    'whip_briar_vine',
    'acc_moss_heart',
    'lance_glacier_piercer',
    'acc_frost_mirror',
    'tome_abyssal_surge',
    'acc_pearl_gill',
    'hammer_forge_breaker',
    'acc_ember_anvil',
    'bow_astral_weaver',
    'acc_rift_compass',
    'glaive_sun_phalanx',
    'acc_scarab_crest',
  ] as const) {
    assert.ok(getItemById(relicId), `Expected v4.4.0 relic ${relicId} in ItemRegistry`);
    assert.equal(
      recipeOutputs.has(relicId),
      false,
      `v4.4.0 dungeon relic ${relicId} must be non-craftable (0 recipes)`
    );
  }

  // v4.5.0: 8 new signature drops, 7 craftable biome potions, and all 5 AI behavior archetypes
  for (const dropId of [
    'acc_briar_buckler',
    'bow_crystal_rail',
    'acc_coral_shell',
    'staff_frost_beam',
    'acc_magma_split_core',
    'dagger_ash_blink',
    'rifle_astral_prism',
    'spear_phalanx_bastion',
  ] as const) {
    assert.ok(getItemById(dropId), `Expected v4.5.0 signature drop ${dropId} in ItemRegistry`);
  }
  assert.equal(BIOME_POTION_IDS.length, 7);
  for (const potionId of BIOME_POTION_IDS) {
    assert.ok(getItemById(potionId), `Expected v4.5.0 biome potion ${potionId} in ItemRegistry`);
    assert.equal(
      recipeOutputs.has(potionId),
      true,
      `v4.5.0 biome potion ${potionId} must be craftable at Alchemy Table`
    );
  }
  const activeArchetypes = new Set(
    getAllEnemies()
      .map((e) => e.behaviorArchetype)
      .filter((a): a is NonNullable<typeof a> => a !== undefined)
  );
  for (const archetype of ALL_ENEMY_BEHAVIOR_ARCHETYPES) {
    assert.equal(
      activeArchetypes.has(archetype),
      true,
      `Expected at least one enemy using v4.5.0 archetype ${archetype}`
    );
  }
});
