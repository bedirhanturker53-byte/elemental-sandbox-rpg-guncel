import type {
  BlockDefinition,
  BossData,
  EnemyData,
  ItemData,
  NpcDefinition,
  RecipeData,
  StationRequirement,
  StationType,
} from '../data/types';

export interface ProgressionAuditInput {
  readonly blocks: readonly BlockDefinition[];
  readonly items: readonly ItemData[];
  readonly recipes: readonly RecipeData[];
  readonly enemies: readonly EnemyData[];
  readonly bosses: readonly BossData[];
  readonly npcs: readonly NpcDefinition[];
  readonly startingItemIds?: readonly string[];
}

export interface ProgressionReachabilityReport {
  readonly maxReachablePickaxePower: number;
  readonly reachableItemIds: readonly string[];
  readonly reachableStations: Readonly<Record<string, number>>;
  readonly reachablePickaxeIds: readonly string[];
  readonly reachableBossIds: readonly string[];
  readonly unreachableOres: readonly string[];
  readonly unreachableStations: readonly string[];
  readonly unreachablePickaxes: readonly string[];
  readonly circularRecipes: readonly string[];
  readonly brokenBossSeals: readonly string[];
}

const DEFAULT_STARTING_ITEM_IDS: readonly string[] = Object.freeze([
  'wooden_sword',
  'wooden_axe',
  'wooden_pickaxe',
]);

const ELEMENTAL_GUARDIAN_BOSS_IDS: readonly string[] = Object.freeze([
  'fire_guardian',
  'water_guardian',
  'earth_guardian',
  'air_guardian',
]);

function resolvePickaxePower(item: ItemData | undefined): number {
  if (!item) {
    return 0;
  }
  if (typeof item.pickaxePower === 'number' && item.pickaxePower > 0) {
    return item.pickaxePower;
  }
  if (item.toolRole === 'pickaxe' && typeof item.miningPower === 'number' && item.miningPower > 0) {
    return item.miningPower >= 20 ? item.miningPower : Math.round(item.miningPower * 25);
  }
  return 0;
}

function isCraftablePickaxeItem(item: ItemData): boolean {
  return item.toolRole === 'pickaxe' || item.subCategory === 'pickaxe' || resolvePickaxePower(item) > 0;
}

function isStationSatisfied(
  req: StationRequirement | null,
  alternatives: readonly StationRequirement[] | undefined,
  stations: ReadonlyMap<StationType, number>
): boolean {
  if (req === null) {
    return true;
  }
  const primaryLevel = stations.get(req.type) ?? 0;
  if (primaryLevel >= req.minLevel) {
    return true;
  }
  if (alternatives && alternatives.length > 0) {
    for (const alt of alternatives) {
      if ((stations.get(alt.type) ?? 0) >= alt.minLevel) {
        return true;
      }
    }
  }
  return false;
}

function isRecipeUnlockedInAudit(
  recipe: RecipeData,
  reachableItems: ReadonlySet<string>,
  defeatedBosses: ReadonlySet<string>
): boolean {
  switch (recipe.unlockType) {
    case 'starter':
    case 'npc':
    case 'exploration':
      return true;
    case 'material_discovery':
      return Boolean(recipe.unlockTriggerItemId && reachableItems.has(recipe.unlockTriggerItemId));
    case 'boss_reward': {
      if (!recipe.unlockRequirementId) {
        return true;
      }
      if (recipe.unlockRequirementId === 'all_elemental_guardians') {
        return ELEMENTAL_GUARDIAN_BOSS_IDS.every((id) => defeatedBosses.has(id));
      }
      return defeatedBosses.has(recipe.unlockRequirementId);
    }
  }
}

function areIngredientsAvailable(
  recipe: RecipeData,
  reachableItems: ReadonlySet<string>
): boolean {
  for (const ing of recipe.ingredients) {
    if (reachableItems.has(ing.itemId)) {
      continue;
    }
    if (ing.acceptedItemIds && ing.acceptedItemIds.some((altId) => reachableItems.has(altId))) {
      continue;
    }
    return false;
  }
  return true;
}

function detectDirectCircularRecipes(
  recipes: readonly RecipeData[],
  itemById: ReadonlyMap<string, ItemData>,
  blockById: ReadonlyMap<number, BlockDefinition>
): readonly string[] {
  const circular: string[] = [];

  for (const recipe of recipes) {
    // 1. Self-ingredient check (requires its own output with no accepted alternative)
    const selfIngredient = recipe.ingredients.some((ing) => {
      if (ing.itemId !== recipe.outputItemId) {
        return false;
      }
      if (ing.acceptedItemIds && ing.acceptedItemIds.some((id) => id !== recipe.outputItemId)) {
        return false;
      }
      return true;
    });
    if (selfIngredient) {
      circular.push(recipe.id);
      continue;
    }

    // 2. Self-station check: crafting a level-L station cannot require that SAME station at >= L
    // unless a strictly lower-tier or different alternative station is also accepted.
    const outputItem = itemById.get(recipe.outputItemId);
    const placedBlock =
      outputItem?.placeableBlockId !== undefined
        ? blockById.get(outputItem.placeableBlockId)
        : undefined;
    if (placedBlock?.stationType && recipe.requiredStation) {
      const outType = placedBlock.stationType;
      const outLevel = placedBlock.stationLevel ?? 1;
      const primarySelfBlocked =
        recipe.requiredStation.type === outType && recipe.requiredStation.minLevel >= outLevel;
      const hasValidNonSelfAlternative = Boolean(
        recipe.alternativeStations?.some(
          (alt) => alt.type !== outType || alt.minLevel < outLevel
        )
      );
      if (primarySelfBlocked && !hasValidNonSelfAlternative) {
        circular.push(recipe.id);
      }
    }
  }

  return circular;
}

/**
 * Pure fixed-point BFS reachability auditor (v3.6.1).
 * Starts strictly from a fresh world's real starting inventory (`wooden_sword`, `wooden_axe`, `wooden_pickaxe`)
 * and verifies that EVERY minable ore, EVERY craftable workstation, EVERY craftable pickaxe,
 * and EVERY boss summon seal is reachable without NPC shop bypasses or circular deadlocks.
 */
export function analyzeProgressionReachability(
  input: ProgressionAuditInput
): ProgressionReachabilityReport {
  const itemById = new Map<string, ItemData>();
  for (const item of input.items) {
    itemById.set(item.id, item);
  }

  const blockById = new Map<number, BlockDefinition>();
  for (const block of input.blocks) {
    blockById.set(block.id, block);
  }

  // Collect all items that are gated by minable ore blocks (requiredPickaxePower > 0)
  // so enemy/boss loot drops NEVER mask a broken pickaxe-power mining gate!
  const pickaxeGatedOreDropIds = new Set<string>();
  const stationBlockItemIds = new Set<string>();
  const craftableItemIds = new Set<string>(input.recipes.map((r) => r.outputItemId));

  for (const block of input.blocks) {
    if (block.stationType && block.dropItemId) {
      stationBlockItemIds.add(block.dropItemId);
    }
    const reqPower = block.requiredPickaxePower ?? 0;
    if (reqPower > 0 && reqPower < 999 && block.dropItemId) {
      pickaxeGatedOreDropIds.add(block.dropItemId);
    }
  }

  const reachableItems = new Set<string>(input.startingItemIds ?? DEFAULT_STARTING_ITEM_IDS);
  const reachableStations = new Map<StationType, number>();
  const defeatedBosses = new Set<string>();

  // Non-boss enemy drops supply monster-only materials (e.g. frost_essence, volt_essence, gel),
  // NEVER pickaxe-gated ores/crystals, stations, or pickaxes.
  for (const enemy of input.enemies) {
    for (const drop of enemy.lootTable.entries) {
      const dropItem = itemById.get(drop.itemId);
      if (
        pickaxeGatedOreDropIds.has(drop.itemId) ||
        stationBlockItemIds.has(drop.itemId) ||
        (dropItem && isCraftablePickaxeItem(dropItem))
      ) {
        continue;
      }
      reachableItems.add(drop.itemId);
    }
  }

  let maxReachablePickaxePower = 0;

  const updateMaxPickaxePowerFromItem = (itemId: string): boolean => {
    const item = itemById.get(itemId);
    const power = resolvePickaxePower(item);
    if (power > maxReachablePickaxePower) {
      maxReachablePickaxePower = power;
      return true;
    }
    return false;
  };

  const registerStationFromItem = (itemId: string): boolean => {
    const item = itemById.get(itemId);
    if (item?.placeableBlockId === undefined) {
      return false;
    }
    const block = blockById.get(item.placeableBlockId);
    if (!block?.stationType) {
      return false;
    }
    const level = block.stationLevel ?? 1;
    const prev = reachableStations.get(block.stationType) ?? 0;
    if (level > prev) {
      reachableStations.set(block.stationType, level);
      return true;
    }
    return false;
  };

  for (const startId of reachableItems) {
    updateMaxPickaxePowerFromItem(startId);
    registerStationFromItem(startId);
  }

  // Fixed-point BFS loop
  let changed = true;
  let guardIterations = 0;
  while (changed && guardIterations < 128) {
    changed = false;
    guardIterations += 1;

    // 1. Mine natural world blocks whose requiredPickaxePower <= maxReachablePickaxePower
    // (strictly skips unbreakable >= 999 AND crafted stations/furniture so they MUST be crafted!)
    for (const block of input.blocks) {
      if (block.hardness <= 0 || block.hardness >= 999) {
        continue;
      }
      if (block.stationType) {
        continue;
      }
      const reqPower = block.requiredPickaxePower ?? 0;
      if (reqPower >= 999 || reqPower > maxReachablePickaxePower) {
        continue;
      }
      if (!block.dropItemId || stationBlockItemIds.has(block.dropItemId)) {
        continue;
      }
      // If a non-solid zero-power block is a player-crafted item (doors, chests, turrets, furniture),
      // do not grant it as a raw natural drop unless it is a natural solid/terrain/flora resource.
      if (!block.solid && reqPower === 0 && craftableItemIds.has(block.dropItemId)) {
        continue;
      }
      if (!reachableItems.has(block.dropItemId)) {
        reachableItems.add(block.dropItemId);
        updateMaxPickaxePowerFromItem(block.dropItemId);
        changed = true;
      }
    }

    // 2. Craft all unlocked recipes whose station & ingredients are available
    for (const recipe of input.recipes) {
      if (!isRecipeUnlockedInAudit(recipe, reachableItems, defeatedBosses)) {
        continue;
      }
      if (!isStationSatisfied(recipe.requiredStation, recipe.alternativeStations, reachableStations)) {
        continue;
      }
      if (!areIngredientsAvailable(recipe, reachableItems)) {
        continue;
      }
      if (!reachableItems.has(recipe.outputItemId)) {
        reachableItems.add(recipe.outputItemId);
        changed = true;
      }
      if (updateMaxPickaxePowerFromItem(recipe.outputItemId)) {
        changed = true;
      }
      if (registerStationFromItem(recipe.outputItemId)) {
        changed = true;
      }
    }

    // 3. Defeat bosses whose summon seal is reachable (honest boss progression; never masks gated ores)
    for (const boss of input.bosses) {
      if (defeatedBosses.has(boss.id)) {
        continue;
      }
      const canSummon = !boss.summonItemId || reachableItems.has(boss.summonItemId);
      if (!canSummon) {
        continue;
      }
      defeatedBosses.add(boss.id);
      changed = true;
      for (const drop of boss.lootTable) {
        if (
          pickaxeGatedOreDropIds.has(drop.itemId) ||
          stationBlockItemIds.has(drop.itemId)
        ) {
          continue;
        }
        if (!reachableItems.has(drop.itemId)) {
          reachableItems.add(drop.itemId);
          updateMaxPickaxePowerFromItem(drop.itemId);
        }
      }
    }
  }

  // Evaluate unreachable ores/minable gated blocks
  const unreachableOres: string[] = [];
  for (const block of input.blocks) {
    if (block.hardness <= 0 || block.hardness >= 999 || block.stationType) {
      continue;
    }
    const reqPower = block.requiredPickaxePower ?? 0;
    if (reqPower > 0 && reqPower < 999 && reqPower > maxReachablePickaxePower) {
      unreachableOres.push(`${block.key} (%${reqPower})`);
    }
  }

  // Evaluate unreachable craftable stations (both crafting stationType blocks AND interactive station items like enchanting_table)
  const unreachableStations: string[] = [];
  const checkedStationIds = new Set<string>();
  for (const block of input.blocks) {
    if (!block.stationType || !block.dropItemId) {
      continue;
    }
    if (!craftableItemIds.has(block.dropItemId)) {
      continue;
    }
    checkedStationIds.add(block.dropItemId);
    const reachedLevel = reachableStations.get(block.stationType) ?? 0;
    const targetLevel = block.stationLevel ?? 1;
    if (reachedLevel < targetLevel || !reachableItems.has(block.dropItemId)) {
      unreachableStations.push(block.dropItemId);
    }
  }
  for (const item of input.items) {
    if (
      (item.category === 'station' || item.subCategory === 'station') &&
      craftableItemIds.has(item.id) &&
      !checkedStationIds.has(item.id)
    ) {
      checkedStationIds.add(item.id);
      if (!reachableItems.has(item.id)) {
        unreachableStations.push(item.id);
      }
    }
  }

  // Evaluate unreachable craftable pickaxes
  const reachablePickaxeIds: string[] = [];
  const unreachablePickaxes: string[] = [];
  for (const item of input.items) {
    if (!isCraftablePickaxeItem(item)) {
      continue;
    }
    if (reachableItems.has(item.id)) {
      reachablePickaxeIds.push(item.id);
    } else if (craftableItemIds.has(item.id)) {
      unreachablePickaxes.push(item.id);
    }
  }

  // Check boss summon seals (boss seal must be craftable/reachable, not deadlocked on its own boss)
  const brokenBossSeals: string[] = [];
  for (const boss of input.bosses) {
    if (boss.summonItemId && !reachableItems.has(boss.summonItemId)) {
      brokenBossSeals.push(`${boss.id}:${boss.summonItemId}`);
    }
  }

  // Direct circular recipes
  const directCircular = detectDirectCircularRecipes(input.recipes, itemById, blockById);
  const circularSet = new Set<string>(directCircular);
  // Also flag any station/pickaxe recipe that remained unreachable after fixed-point BFS
  for (const recipe of input.recipes) {
    if (
      (unreachableStations.includes(recipe.outputItemId) ||
        unreachablePickaxes.includes(recipe.outputItemId)) &&
      !circularSet.has(recipe.id)
    ) {
      circularSet.add(recipe.id);
    }
  }

  const stationsRecord: Record<string, number> = {};
  for (const [k, v] of reachableStations.entries()) {
    stationsRecord[k] = v;
  }

  return {
    maxReachablePickaxePower,
    reachableItemIds: Array.from(reachableItems).sort(),
    reachableStations: stationsRecord,
    reachablePickaxeIds,
    reachableBossIds: Array.from(defeatedBosses).sort(),
    unreachableOres,
    unreachableStations,
    unreachablePickaxes,
    circularRecipes: Array.from(circularSet),
    brokenBossSeals,
  };
}

/**
 * Returns a short, actionable Turkish upgrade hint telling the player how to reach `requiredPower`.
 */
export function getPickaxeUpgradeGuidance(requiredPower: number): string {
  if (requiredPower <= 25) {
    return 'El ile veya Tezgâhta Ahşap Kazma (%25) üret!';
  }
  if (requiredPower <= 35) {
    return 'Tezgâhta Taş (%35) veya Bakır Kazma (%40) üret!';
  }
  if (requiredPower <= 40) {
    return 'Tezgâhta Bakır Kazma (%40) üret!';
  }
  if (requiredPower <= 50) {
    return "Demir Örs'te Demir Kazma (%50) üret!";
  }
  if (requiredPower <= 55) {
    return "Demir Örs'te Altın Kazma (%55) üret!";
  }
  if (requiredPower <= 65) {
    return "Element Ocağı/Örs'te Ateş Demiri Kazması (%65) üret!";
  }
  if (requiredPower <= 75) {
    return "Element Ocağı/Örs'te Ayaz Demiri Kazması (%75) üret!";
  }
  if (requiredPower <= 85) {
    return "Element Ocağı'nda Volt Kazması (%85) üret!";
  }
  if (requiredPower <= 90) {
    return "Kadim Ocak'ta Hiçlik Kazması (%90) veya Kadim Kazma (%100) üret!";
  }
  return "Kadim Ocak'ta Uçurum Kazması (%100) veya Kadim Kazma (%100) üret!";
}

/**
 * Formats the v3.6.1 player-facing insufficient pickaxe power HUD notice with actionable guidance.
 */
export function formatInsufficientPickaxeFeedback(
  requiredPower: number,
  currentPower: number
): string {
  const guidance = getPickaxeUpgradeGuidance(requiredPower);
  return `⛏ Kazma Gücü Yetersiz (%${currentPower} / %${requiredPower} Gerekli) — ${guidance}`;
}

/**
 * Returns a concise Turkish summary of the highest ore tier minable by a pickaxe of `pickaxePower` (for ItemTooltip).
 */
export function getPickaxeUnlockTierSummary(pickaxePower: number): string {
  if (pickaxePower >= 95) {
    return 'Zindan Tuğlası (%95), Uçurum Çekirdeği (%88), Hiçlik ve Güneş Altını dâhil kırılabilir tüm blokları kazar';
  }
  if (pickaxePower >= 88) {
    return 'Uçurum Çekirdeği (%88), Hiçlik (%75), Güneş Altını (%75), Gölge (%60) ve tüm Element cevherlerini kazar';
  }
  if (pickaxePower >= 75) {
    return 'Hiçlik (%75), Güneş Altını (%75), Kadim Kaya (%65), Gölge (%60) ve yüksek element madenlerini kazar';
  }
  if (pickaxePower >= 60) {
    return 'Gölge Cevheri (%60), Kadim Kaya (%65 — %65+ ile), Derin Meteor ve tüm Element cevherlerini kazar';
  }
  if (pickaxePower >= 55) {
    return 'Obsidyen (%55), Uçurum Bazaltı (%55) ve tüm Temel Element Cevher/Kristallerini (%55) kazar';
  }
  if (pickaxePower >= 45) {
    return 'Altın (%45), Göktaşı (%45) ve Derin Taşı (%45) kazar';
  }
  if (pickaxePower >= 35) {
    return 'Demir Cevheri (%35), Buz (%35) ve Çatlak Zindan Tuğlasını (%35) kazar';
  }
  return 'Taş (%20) ve Bakır Cevherini (%25) kazar';
}

/**
 * Single-source lookup of minimum requiredPickaxePower (> 0 and < 999) from BlockRegistry
 * for an ore/block item (e.g. iron_ore -> 35, gold_ore -> 45, obsidian -> 55).
 */
export function getMinRequiredPickaxePowerForItem(
  itemId: string,
  blocks: readonly BlockDefinition[]
): number {
  let minPower = Infinity;
  for (const block of blocks) {
    if (block.dropItemId !== itemId) {
      continue;
    }
    const req = block.requiredPickaxePower ?? 0;
    if (req > 0 && req < 999 && req < minPower) {
      minPower = req;
    }
  }
  return Number.isFinite(minPower) ? minPower : 0;
}
