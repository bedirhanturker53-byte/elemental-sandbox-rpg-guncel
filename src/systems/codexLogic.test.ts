import assert from 'node:assert/strict';
import test from 'node:test';
import { getBossById } from '../data/BossRegistry';
import { makeCollectionEntryId } from '../data/CollectionRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { getRecipeById } from '../data/RecipeRegistry';
import { ARMOR_SET_DEFINITIONS } from '../data/ItemRegistry';
import {
  BOSS_PROGRESSION_ORDER,
  buildCodexIndex,
  filterCodexEncyclopediaItems,
  getCodexIndex,
  resolveBestiaryEntryView,
  resolveBestiaryTier,
  resolveCodexItemSources,
  resolveCodexRecipeView,
  resolveCodexUsedInRecipes,
} from './codexLogic';

test('codexLogic: buildCodexIndex dynamically indexes wind_boots -> storm_boots and ash_wood WOOD_GROUP + specific recipes', () => {
  const index = buildCodexIndex();

  // wind_boots MUST appear in storm_boots Tinkerer's Workshop recipe
  const windBootsRecipes = index.usedInRecipes.get('wind_boots') ?? [];
  assert.ok(
    windBootsRecipes.some((r) => r.outputItemId === 'storm_boots'),
    'wind_boots should be indexed in storm_boots recipe'
  );

  // ash_wood MUST appear in BOTH generic WOOD_GROUP recipes (e.g. planks) AND ash_wood-specific recipes (ash_plank)
  const ashWoodRecipes = index.usedInRecipes.get('ash_wood') ?? [];
  assert.ok(
    ashWoodRecipes.some((r) => r.outputItemId === 'planks'),
    'ash_wood should appear in generic WOOD_GROUP planks recipe'
  );
  assert.ok(
    ashWoodRecipes.some((r) =>
      r.outputItemId === 'ash_plank' &&
      r.ingredients.some((ing) => ing.itemId === 'ash_wood' && !ing.acceptedItemIds)
    ),
    'ash_wood should also appear in ash_wood-specific recipes'
  );

  // Single-source caching returns identical reference
  assert.equal(getCodexIndex(), getCodexIndex());
});

test('codexLogic: anti-spoiler recipe masking hides undiscovered partner & output until all ingredients or output discovered', () => {
  const index = getCodexIndex();
  const stormBootsRecipes = index.craftedByRecipes.get('storm_boots') ?? [];
  assert.ok(stormBootsRecipes.length >= 1, 'storm_boots recipe must exist');
  const recipe = stormBootsRecipes[0];

  // Case 1: Only wind_boots discovered (cloud_bottle & storm_boots unknown)
  const partialDiscovered = new Set<string>(['wind_boots']);
  const maskedView = resolveCodexRecipeView(recipe, partialDiscovered, 'wind_boots', index);
  const windIng = maskedView.ingredients.find((i) => i.itemId === 'wind_boots');
  const cloudIng = maskedView.ingredients.find((i) => i.itemId === 'cloud_bottle');
  assert.ok(windIng && !windIng.masked, 'focus ingredient wind_boots must be visible');
  assert.ok(cloudIng && cloudIng.masked, 'undiscovered partner cloud_bottle must be masked');
  assert.equal(cloudIng.displayName, '???');
  assert.ok(cloudIng.hint.length > 0, 'masked ingredient must provide non-spoiler hint');
  assert.equal(maskedView.outputMasked, true, 'output must be masked when partner is undiscovered');
  assert.equal(maskedView.outputDisplayName, '???');
  assert.ok(maskedView.outputHint.includes('Birleştirme Tezgâhı'));

  // Case 2: Both wind_boots AND cloud_bottle discovered -> output unmasked!
  const allIngDiscovered = new Set<string>(['wind_boots', 'cloud_bottle']);
  const revealedByIngredients = resolveCodexRecipeView(
    recipe,
    allIngDiscovered,
    'wind_boots',
    index
  );
  assert.equal(revealedByIngredients.outputMasked, false);
  assert.equal(revealedByIngredients.isFullyRevealed, true);
  assert.notEqual(revealedByIngredients.outputDisplayName, '???');

  // Case 3: Output itself discovered even if a partner is missing -> output unmasked!
  const outputKnown = new Set<string>(['wind_boots', 'storm_boots']);
  const revealedByOutput = resolveCodexRecipeView(recipe, outputKnown, 'wind_boots', index);
  assert.equal(revealedByOutput.outputMasked, false);
  assert.notEqual(revealedByOutput.outputDisplayName, '???');
});

test('codexLogic: resolveBestiaryTier enforces 0 / 1 (1..4 kills) / 2 (5+ normal or 1+ boss)', () => {
  assert.equal(resolveBestiaryTier(0, false), 0);
  assert.equal(resolveBestiaryTier(-3, false), 0);
  assert.equal(resolveBestiaryTier(1, false), 1);
  assert.equal(resolveBestiaryTier(4, false), 1);
  assert.equal(resolveBestiaryTier(5, false), 2);
  assert.equal(resolveBestiaryTier(42, false), 2);

  assert.equal(resolveBestiaryTier(0, true), 0);
  assert.equal(resolveBestiaryTier(1, true), 2);
  assert.equal(resolveBestiaryTier(3, true), 2);
});

test('codexLogic: resolveBestiaryEntryView masks drops below tier 2 and reveals % rates at tier 2', () => {
  const slime = getEnemyById('forest_slime');
  const rootBoss = getBossById('ancient_root_guardian');
  assert.ok(slime, 'forest_slime must exist');
  assert.ok(rootBoss, 'ancient_root_guardian must exist');

  const biomes = new Set<string>([makeCollectionEntryId('biome', 'starter_forest')]);

  const tier0 = resolveBestiaryEntryView(slime, false, 0, biomes);
  assert.equal(tier0.tier, 0);
  assert.equal(tier0.showSprite, false);
  assert.equal(tier0.showStats, false);
  assert.equal(tier0.showLoot, false);
  assert.equal(tier0.isBiomeDiscovered, true);
  assert.ok(tier0.lootEntries.every((l) => l.masked && l.displayName === '???'));

  const tier1 = resolveBestiaryEntryView(slime, false, 3, biomes);
  assert.equal(tier1.tier, 1);
  assert.equal(tier1.showSprite, true);
  assert.equal(tier1.showStats, true);
  assert.equal(tier1.showLoot, false);
  assert.ok(tier1.lootEntries.every((l) => l.masked && l.displayName === '???'));

  const tier2 = resolveBestiaryEntryView(slime, false, 5, biomes);
  assert.equal(tier2.tier, 2);
  assert.equal(tier2.showLoot, true);
  assert.ok(tier2.lootEntries.some((l) => l.itemId === 'slime_gel' && !l.masked && l.chancePercent === 85));

  const bossTier2 = resolveBestiaryEntryView(rootBoss, true, 1, biomes);
  assert.equal(bossTier2.tier, 2);
  assert.equal(bossTier2.showLoot, true);
  assert.ok(
    bossTier2.lootEntries.some(
      (l) => l.itemId === 'ancient_root_fragment' && !l.masked && l.chancePercent === 100
    )
  );
});

test('codexLogic: resolveCodexItemSources masks enemy/boss names when tier < 2 and reveals them at tier 2', () => {
  // slime_gel drops from forest_slime; with 2 kills (tier 1), enemy name MUST NOT leak!
  const maskedSources = resolveCodexItemSources('slime_gel', {
    discoveredItemIds: new Set(['slime_gel']),
    discoveredCollectionIds: new Set(),
    enemyKillCounts: { forest_slime: 2 },
  });
  const enemyMasked = maskedSources.find((s) => s.kind === 'enemy_drop');
  assert.ok(enemyMasked, 'slime_gel should have an enemy_drop source');
  assert.equal(enemyMasked.masked, true);
  assert.ok(!enemyMasked.title.includes("Orman Slime'ı"), 'masked source must NOT leak enemy name');
  assert.ok(!enemyMasked.detail.includes("Orman Slime'ı"), 'masked detail must NOT leak enemy name');

  // With 5 kills (tier 2), Orman Slime'ı and %85 rate MUST appear with jumpToBestiary target!
  const unlockedSources = resolveCodexItemSources('slime_gel', {
    discoveredItemIds: new Set(['slime_gel']),
    discoveredCollectionIds: new Set(),
    enemyKillCounts: { forest_slime: 5 },
  });
  const enemyUnlocked = unlockedSources.find(
    (s) => s.kind === 'enemy_drop' && s.jumpToBestiary?.id === 'forest_slime'
  );
  assert.ok(enemyUnlocked, 'tier 2 enemy source must unlock with jumpToBestiary');
  assert.equal(enemyUnlocked.masked, false);
  assert.equal(enemyUnlocked.title, "Orman Slime'ı");
  assert.ok(enemyUnlocked.detail.includes('%85'));

  // Boss drop: ancient_root_fragment before defeating boss must mask boss name
  const maskedBossSources = resolveCodexItemSources('ancient_root_fragment', {
    discoveredItemIds: new Set(['ancient_root_fragment']),
    discoveredCollectionIds: new Set(),
    enemyKillCounts: {},
  });
  const maskedBoss = maskedBossSources.find((s) => s.kind === 'boss_drop');
  assert.ok(maskedBoss && maskedBoss.masked);
  assert.ok(!maskedBoss.title.includes('Kadim Kök Muhafızı'));

  const unlockedBossSources = resolveCodexItemSources('ancient_root_fragment', {
    discoveredItemIds: new Set(['ancient_root_fragment']),
    discoveredCollectionIds: new Set(),
    enemyKillCounts: { ancient_root_guardian: 1 },
  });
  const unlockedBoss = unlockedBossSources.find(
    (s) => s.kind === 'boss_drop' && s.jumpToBestiary?.id === 'ancient_root_guardian'
  );
  assert.ok(unlockedBoss && !unlockedBoss.masked);
  assert.equal(unlockedBoss.title, 'Kadim Kök Muhafızı');
});

test('codexLogic: anti-spoiler encyclopedia search does not reveal undiscovered items by secret name', () => {
  const index = getCodexIndex();
  const discovered = new Set<string>(['wind_boots']);
  const results = filterCodexEncyclopediaItems(index.allItems, {
    category: 'all',
    searchQuery: 'Fırtına',
    discoveredOnly: false,
    discoveredItemIds: discovered,
  });
  assert.equal(
    results.some((item) => item.id === 'storm_boots'),
    false,
    'undiscovered storm_boots must not appear when searching its unrevealed name'
  );

  // Used-in recipes helper returns generic WOOD_GROUP planks + specific ash_plank recipes for ash_wood
  const ashUsage = resolveCodexUsedInRecipes('ash_wood', new Set(['ash_wood']), index);
  const planksRecipe = getRecipeById('recipe_planks');
  assert.ok(planksRecipe);
  assert.ok(ashUsage.some((r) => r.recipeId === planksRecipe.id));
  assert.ok(ashUsage.some((r) => r.recipeId === 'recipe_ash_plank'));
});

test('v4.3.0 codexLogic: Bestiary bosses follow canonical 1->15 progression order and Encyclopedia sorts pickaxes & 16x3/3 armor sets smartly', () => {
  const index = buildCodexIndex();

  assert.equal(BOSS_PROGRESSION_ORDER.length, 15);
  assert.deepEqual(BOSS_PROGRESSION_ORDER.slice(-3), [
    'void_eye_devourer',
    'crimson_pharaoh',
    'abyss_sovereign',
  ]);
  assert.deepEqual(
    index.allBosses.map((b) => b.id),
    [...BOSS_PROGRESSION_ORDER]
  );

  // Consolidated 3-tier fishing rod ladder: no legacy duplicates
  assert.equal(index.allItems.some((item) => item.id === 'basic_fishing_rod'), false);
  assert.equal(index.allItems.some((item) => item.id === 'advanced_fishing_rod'), false);
  const rods = index.allItems.filter((item) => item.subCategory === 'fishing_rod');
  assert.deepEqual(
    rods.map((r) => r.id),
    ['wooden_fishing_rod', 'iron_fishing_rod', 'sky_fishing_rod']
  );

  // Pickaxes are ordered strictly by ascending pickaxePower (%25 -> %100)
  const pickaxes = index.allItems.filter((item) => item.subCategory === 'pickaxe');
  assert.ok(pickaxes.length >= 6);
  for (let i = 1; i < pickaxes.length; i += 1) {
    assert.ok(
      (pickaxes[i - 1].pickaxePower ?? 0) <= (pickaxes[i].pickaxePower ?? 0),
      `Pickaxes out of order: ${pickaxes[i - 1].id} before ${pickaxes[i].id}`
    );
  }

  // Every 3/3 armor set family stays contiguous in helmet -> chest -> legs order
  for (const setDef of ARMOR_SET_DEFINITIONS) {
    const indices = setDef.itemIds.map((id) => index.allItems.findIndex((item) => item.id === id));
    const minIdx = Math.min(...indices);
    const maxIdx = Math.max(...indices);
    assert.equal(
      maxIdx - minIdx,
      2,
      `Armor set ${setDef.id} pieces must appear side-by-side in Codex (indices: ${indices.join(',')})`
    );
  }
});

test('codexLogic: resolveCodexItemSources emits strictly unique keys for every item across zero-kill and full-kill Bestiary states', () => {
  const index = buildCodexIndex();
  const fullKills: Record<string, number> = {};
  for (const enemy of index.allEnemies) {
    fullKills[enemy.id] = 20;
  }
  for (const boss of index.allBosses) {
    fullKills[boss.id] = 5;
  }
  const allDiscovered = new Set(index.allItems.map((i) => i.id));

  for (const kills of [{}, fullKills]) {
    for (const item of index.allItems) {
      const sources = resolveCodexItemSources(
        item.id,
        {
          discoveredItemIds: allDiscovered,
          discoveredCollectionIds: new Set<string>(),
          enemyKillCounts: kills,
        },
        index
      );
      const seenKeys = new Set<string>();
      for (const src of sources) {
        assert.ok(
          !seenKeys.has(src.key),
          `Duplicate Codex source key "${src.key}" for item "${item.id}"`
        );
        seenKeys.add(src.key);
      }
    }
  }
});

