import { getItemById } from '../data/ItemRegistry';
import type {
  DamageType,
  DungeonKind,
  DungeonPuzzleMode,
  Rarity,
  StatusEffectId,
  TrapType,
} from '../data/types';
import { PRNG } from '../world/PRNG';

export interface TrapDefinitionConfig {
  readonly type: TrapType;
  readonly label: string;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly cooldownMs: number;
  readonly telegraphMs: number;
  readonly activeFlashMs: number;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
}

export const TRAP_CONFIGS: Readonly<Record<TrapType, TrapDefinitionConfig>> = Object.freeze({
  spike: Object.freeze({
    type: 'spike',
    label: 'Diken Tuzağı',
    damage: 20,
    damageType: 'physical',
    cooldownMs: 850,
    telegraphMs: 0,
    activeFlashMs: 260,
    statusEffectId: 'slow',
    statusDurationMs: 1800,
    statusPower: 28,
  }),
  dart: Object.freeze({
    type: 'dart',
    label: 'Ok Tuzağı',
    damage: 22,
    damageType: 'physical',
    cooldownMs: 2200,
    telegraphMs: 550,
    activeFlashMs: 300,
    statusEffectId: 'poisoned',
    statusDurationMs: 3600,
    statusPower: 4,
  }),
  flame: Object.freeze({
    type: 'flame',
    label: 'Alev Tuzağı',
    damage: 28,
    damageType: 'fire',
    cooldownMs: 2600,
    telegraphMs: 650,
    activeFlashMs: 540,
    statusEffectId: 'burning',
    statusDurationMs: 4000,
    statusPower: 6,
  }),
});

/**
 * v3.6.3 Scales trap damage by dungeon tier (range 20..35) so later elemental temples stay threatening.
 */
export function getScaledTrapDamage(
  trapType: TrapType,
  dungeonKind?: DungeonKind | null
): number {
  const base = TRAP_CONFIGS[trapType].damage;
  if (!dungeonKind || dungeonKind === 'ancient_crypt') {
    return base;
  }
  const tierMultiplier =
    dungeonKind === 'fire_temple' || dungeonKind === 'water_temple' ? 1.15 : 1.25;
  return Math.round(base * tierMultiplier);
}

export interface RuneSealTheme {
  readonly index: number;
  readonly id: 'flame' | 'frost' | 'storm';
  readonly label: string;
  readonly glyph: string;
  readonly colorHex: string;
}

export const RUNE_SEAL_THEMES: readonly RuneSealTheme[] = Object.freeze([
  Object.freeze({ index: 0, id: 'flame', label: 'Kızıl Alev', glyph: '🔥', colorHex: '#f97316' }),
  Object.freeze({ index: 1, id: 'frost', label: 'Saf Buz', glyph: '❄', colorHex: '#38bdf8' }),
  Object.freeze({ index: 2, id: 'storm', label: 'Yıldırım', glyph: '⚡', colorHex: '#facc15' }),
]);

const NON_IDENTITY_RUNE_PERMUTATIONS: ReadonlyArray<readonly [number, number, number]> =
  Object.freeze([
    [1, 2, 0] as const,
    [2, 0, 1] as const,
    [2, 1, 0] as const,
    [0, 2, 1] as const,
    [1, 0, 2] as const,
  ]);

/**
 * v3.6.3 Deterministically shuffles 3-rune sequence per worldSeed + dungeonId.
 * Guaranteed NEVER to be the trivial left-to-right [0, 1, 2] order.
 */
export function generateShuffledRuneOrder(
  worldSeed: number,
  dungeonId: string
): readonly number[] {
  const rng = new PRNG(worldSeed).fork(`rune_seq_v4_${dungeonId}`);
  const idx = rng.nextInt(0, NON_IDENTITY_RUNE_PERMUTATIONS.length - 1);
  return [...NON_IDENTITY_RUNE_PERMUTATIONS[idx]];
}

export function getRuneSealTheme(runeIndex: number): RuneSealTheme {
  const safe = Math.abs(Math.floor(runeIndex)) % RUNE_SEAL_THEMES.length;
  return RUNE_SEAL_THEMES[safe];
}

export function formatRuneOrderHint(sequenceOrder: readonly number[]): string {
  const numerals = ['I', 'II', 'III'] as const;
  const parts = sequenceOrder.map((runeIdx, step) => {
    const theme = getRuneSealTheme(runeIdx);
    const num = numerals[step] ?? `${step + 1}`;
    return `${num}. Mühür: ${theme.glyph} ${theme.label}`;
  });
  return `📜 Kadim Rün İpucu — ${parts.join(' → ')}`;
}

export interface TrapRuntimeState {
  readonly key: string;
  readonly type: TrapType;
  readonly tileX: number;
  readonly tileY: number;
  readonly direction: -1 | 1;
  readonly dungeonId: string | null;
  disabled: boolean;
  cooldownRemainingMs: number;
  telegraphRemainingMs: number;
  telegraphTotalMs: number;
  activeFlashMs: number;
}

export interface TrapStepResult {
  readonly fired: boolean;
  readonly startedTelegraph: boolean;
}

export function createTrapRuntimeState(input: {
  readonly key: string;
  readonly type: TrapType;
  readonly tileX: number;
  readonly tileY: number;
  readonly direction: -1 | 1;
  readonly dungeonId: string | null;
  readonly disabled?: boolean;
}): TrapRuntimeState {
  return {
    key: input.key,
    type: input.type,
    tileX: input.tileX,
    tileY: input.tileY,
    direction: input.direction,
    dungeonId: input.dungeonId,
    disabled: Boolean(input.disabled),
    cooldownRemainingMs: 0,
    telegraphRemainingMs: 0,
    telegraphTotalMs: TRAP_CONFIGS[input.type].telegraphMs,
    activeFlashMs: 0,
  };
}

export function isPlayerInTrapZone(
  trap: Pick<TrapRuntimeState, 'type' | 'tileX' | 'tileY' | 'direction'>,
  playerTileX: number,
  playerTileY: number
): boolean {
  if (trap.type === 'spike') {
    return (
      Math.abs(playerTileX - trap.tileX) <= 0.85 &&
      Math.abs(playerTileY - trap.tileY) <= 0.95
    );
  }
  if (trap.type === 'dart') {
    const dx = (playerTileX - trap.tileX) * trap.direction;
    return dx > 0.3 && dx <= 9.5 && Math.abs(playerTileY - trap.tileY) <= 1.75;
  }
  // Flame trap sits in the floor and erupts upward 3.5 tiles
  return (
    Math.abs(playerTileX - trap.tileX) <= 2.2 &&
    playerTileY <= trap.tileY + 0.4 &&
    playerTileY >= trap.tileY - 3.6
  );
}

export function isPlayerInFlameBurstArea(
  trap: Pick<TrapRuntimeState, 'tileX' | 'tileY'>,
  playerTileX: number,
  playerTileY: number
): boolean {
  return (
    Math.abs(playerTileX - trap.tileX) <= 1.35 &&
    playerTileY <= trap.tileY + 0.25 &&
    playerTileY >= trap.tileY - 3.3
  );
}

export function stepTrapState(
  trap: TrapRuntimeState,
  dtMs: number,
  playerTileX: number,
  playerTileY: number,
  playerAlive: boolean
): TrapStepResult {
  const safeDt = Math.max(0, dtMs);
  if (trap.activeFlashMs > 0) {
    trap.activeFlashMs = Math.max(0, trap.activeFlashMs - safeDt);
  }
  if (trap.cooldownRemainingMs > 0) {
    trap.cooldownRemainingMs = Math.max(0, trap.cooldownRemainingMs - safeDt);
  }

  if (trap.disabled || !playerAlive) {
    trap.telegraphRemainingMs = 0;
    return { fired: false, startedTelegraph: false };
  }

  const cfg = TRAP_CONFIGS[trap.type];

  if (trap.telegraphRemainingMs > 0) {
    trap.telegraphRemainingMs = Math.max(0, trap.telegraphRemainingMs - safeDt);
    if (trap.telegraphRemainingMs === 0) {
      trap.cooldownRemainingMs = cfg.cooldownMs;
      trap.activeFlashMs = cfg.activeFlashMs;
      return { fired: true, startedTelegraph: false };
    }
    return { fired: false, startedTelegraph: false };
  }

  if (trap.cooldownRemainingMs > 0) {
    return { fired: false, startedTelegraph: false };
  }

  if (!isPlayerInTrapZone(trap, playerTileX, playerTileY)) {
    return { fired: false, startedTelegraph: false };
  }

  if (cfg.telegraphMs <= 0) {
    trap.cooldownRemainingMs = cfg.cooldownMs;
    trap.activeFlashMs = cfg.activeFlashMs;
    return { fired: true, startedTelegraph: false };
  }

  trap.telegraphTotalMs = cfg.telegraphMs;
  trap.telegraphRemainingMs = cfg.telegraphMs;
  return { fired: false, startedTelegraph: true };
}

export interface DungeonPuzzleProgress {
  readonly puzzleId: string;
  readonly mode: DungeonPuzzleMode;
  readonly totalRunes: number;
  readonly activatedIndices: readonly number[];
  readonly solved: boolean;
  readonly sequenceOrder?: readonly number[];
}

export interface PuzzleRuneInteractResult {
  readonly next: DungeonPuzzleProgress;
  readonly outcome: 'activated' | 'solved' | 'reset' | 'noop' | 'already_solved';
  readonly message: string;
  readonly triggerTrapPenalty?: boolean;
}

export function createPuzzleProgress(
  puzzleId: string,
  mode: DungeonPuzzleMode,
  totalRunes: number,
  solved: boolean = false,
  sequenceOrder?: readonly number[]
): DungeonPuzzleProgress {
  const validSeq =
    sequenceOrder && sequenceOrder.length === totalRunes ? [...sequenceOrder] : undefined;
  const activatedIndices = solved
    ? validSeq
      ? [...validSeq]
      : Array.from({ length: totalRunes }, (_, i) => i)
    : [];
  return {
    puzzleId,
    mode,
    totalRunes,
    activatedIndices,
    solved,
    ...(validSeq ? { sequenceOrder: validSeq } : {}),
  };
}

export function interactWithPuzzleRune(
  progress: DungeonPuzzleProgress,
  runeIndex: number
): PuzzleRuneInteractResult {
  if (progress.solved) {
    return {
      next: progress,
      outcome: 'already_solved',
      message: 'Bu bulmaca zaten çözüldü.',
    };
  }

  if (runeIndex < 0 || runeIndex >= progress.totalRunes) {
    return {
      next: progress,
      outcome: 'noop',
      message: 'Geçersiz rün.',
    };
  }

  if (progress.mode === 'sequence') {
    const stepIndex = progress.activatedIndices.length;
    const expectedIndex =
      progress.sequenceOrder && stepIndex < progress.sequenceOrder.length
        ? progress.sequenceOrder[stepIndex]
        : stepIndex;
    if (runeIndex === expectedIndex) {
      const nextIndices = [...progress.activatedIndices, runeIndex];
      const solved = nextIndices.length >= progress.totalRunes;
      const nextStepTheme =
        !solved && progress.sequenceOrder
          ? getRuneSealTheme(progress.sequenceOrder[nextIndices.length] ?? 0)
          : null;
      return {
        next: {
          ...progress,
          activatedIndices: nextIndices,
          solved,
        },
        outcome: solved ? 'solved' : 'activated',
        message: solved
          ? 'Bulmaca çözüldü! Zindan Sandığının mührü açıldı!'
          : nextStepTheme
            ? `✨ Mühür rezonansa girdi (${nextIndices.length}/${progress.totalRunes}) — Sıradaki: ${nextStepTheme.glyph} ${nextStepTheme.label}`
            : `Rün sırası doğru (${nextIndices.length}/${progress.totalRunes}).`,
      };
    }

    if (progress.activatedIndices.includes(runeIndex)) {
      return {
        next: progress,
        outcome: 'noop',
        message: 'Bu rün zaten aktif. Sıradaki rünü etkinleştir.',
      };
    }

    const resetHint = progress.sequenceOrder
      ? `Yanlış rün sırası! Tuzak şoku tetiklendi — ${formatRuneOrderHint(progress.sequenceOrder)}`
      : 'Yanlış rün sırası! I → II → III sırasıyla yeniden etkinleştir.';
    return {
      next: {
        ...progress,
        activatedIndices: [],
        solved: false,
      },
      outcome: 'reset',
      triggerTrapPenalty: true,
      message: resetHint,
    };
  }

  // Multi-channel activate_all mode (any order)
  if (progress.activatedIndices.includes(runeIndex)) {
    return {
      next: progress,
      outcome: 'noop',
      message: 'Bu element kanalı zaten aktif.',
    };
  }

  const nextIndices = [...progress.activatedIndices, runeIndex];
  const solved = nextIndices.length >= progress.totalRunes;
  return {
    next: {
      ...progress,
      activatedIndices: nextIndices,
      solved,
    },
    outcome: solved ? 'solved' : 'activated',
    message: solved
      ? 'Tüm element kanalları mühürlendi! Zindan Sandığı açıldı!'
      : `Element kanalı etkinleştirildi (${nextIndices.length}/${progress.totalRunes}).`,
  };
}

export interface DungeonChestUnlockCheck {
  readonly allowed: boolean;
  readonly method: 'already_opened' | 'puzzle' | 'key' | 'locked';
  readonly consumeKey: boolean;
  readonly message: string;
}

export function evaluateDungeonChestUnlock(options: {
  readonly alreadyOpened: boolean;
  readonly puzzleSolved: boolean;
  readonly hasDungeonKey: boolean;
}): DungeonChestUnlockCheck {
  if (options.alreadyOpened) {
    return {
      allowed: true,
      method: 'already_opened',
      consumeKey: false,
      message: 'Zindan Sandığı açıldı.',
    };
  }

  if (options.puzzleSolved) {
    return {
      allowed: true,
      method: 'puzzle',
      consumeKey: false,
      message: 'Bulmaca mührü çözüldü — Zindan Sandığı açıldı!',
    };
  }

  if (options.hasDungeonKey) {
    return {
      allowed: true,
      method: 'key',
      consumeKey: true,
      message: '1 Zindan Anahtarı kullanıldı — Zindan Sandığı açıldı!',
    };
  }

  return {
    allowed: false,
    method: 'locked',
    consumeKey: false,
    message: 'Kilitli Zindan Sandığı! Önce odadaki rün bulmacasını çöz veya 1 Zindan Anahtarı kullan.',
  };
}

export interface DungeonLootItemEntry {
  readonly itemId: string;
  readonly count: number;
  readonly rarity: Rarity;
}

export interface DungeonChestLootBundle {
  readonly copper: number;
  readonly ancientTokens: number;
  readonly items: readonly DungeonLootItemEntry[];
}

export const ALL_DUNGEON_KINDS: readonly DungeonKind[] = Object.freeze([
  'ancient_crypt',
  'fire_temple',
  'water_temple',
  'earth_temple',
  'air_temple',
]);

export const DUNGEON_KIND_LABELS: Readonly<Record<DungeonKind, string>> = Object.freeze({
  ancient_crypt: 'Kadim Mahzen Sandığı',
  fire_temple: 'Ateş Tapınağı Sandığı',
  water_temple: 'Su Tapınağı Sandığı',
  earth_temple: 'Toprak Tapınağı Sandığı',
  air_temple: 'Hava Tapınağı Sandığı',
});

export const UNDERGROUND_CABIN_SPECIAL_LOOT_IDS = Object.freeze([
  'wind_boots',
  'cloud_bottle',
  'climbing_claws',
  'miner_goggles',
  'regen_band',
  'magnet_charm',
  'iron_sword',
  'iron_pickaxe',
  'boomerang_wood',
  'yoyo_iron',
] as const);

export const UNDERGROUND_CABIN_COMMON_LOOT_IDS = Object.freeze([
  'copper_ore',
  'iron_ore',
  'torch',
  'health_potion',
  'mana_potion',
  'glowing_mushroom',
  'iron_ingot',
  'crystal_shard',
  'arrow_fire',
] as const);

export function rollDungeonChestLoot(
  kind: DungeonKind,
  worldSeed: number
): DungeonChestLootBundle {
  const rng = new PRNG(worldSeed).fork(`dungeon_chest_loot_${kind}`);

  switch (kind) {
    case 'ancient_crypt':
      return {
        copper: rng.nextInt(240, 340),
        ancientTokens: 2,
        items: [
          { itemId: 'ancient_staff_tome', count: 1, rarity: 'epic' },
          { itemId: 'cobalt_emblem', count: 1, rarity: 'epic' },
          { itemId: 'pet_ancient_lantern', count: 1, rarity: 'legendary' },
          { itemId: 'grimoire_fire', count: 1, rarity: 'uncommon' },
          { itemId: 'yoyo_iron', count: 1, rarity: 'uncommon' },
          { itemId: 'arrow_pierce', count: 25, rarity: 'rare' },
          { itemId: 'iron_ingot', count: rng.nextInt(6, 10), rarity: 'uncommon' },
          { itemId: 'health_potion', count: 3, rarity: 'uncommon' },
          { itemId: 'mana_potion', count: 3, rarity: 'uncommon' },
        ],
      };
    case 'fire_temple':
      return {
        copper: rng.nextInt(320, 440),
        ancientTokens: 2,
        items: [
          { itemId: 'temple_traps_tome', count: 1, rarity: 'epic' },
          { itemId: 'obsidian_skull', count: 1, rarity: 'rare' },
          { itemId: 'pet_ember_wisp', count: 1, rarity: 'rare' },
          { itemId: 'grimoire_meteor', count: 1, rarity: 'epic' },
          { itemId: 'boomerang_ember', count: 1, rarity: 'epic' },
          { itemId: 'arrow_fire', count: 35, rarity: 'uncommon' },
          { itemId: 'fire_iron_ingot', count: rng.nextInt(5, 8), rarity: 'rare' },
          { itemId: 'fire_crystal', count: rng.nextInt(3, 5), rarity: 'rare' },
          { itemId: 'fire_resist_potion', count: 3, rarity: 'rare' },
        ],
      };
    case 'water_temple':
      return {
        copper: rng.nextInt(320, 440),
        ancientTokens: 2,
        items: [
          { itemId: 'dungeon_relic_tome', count: 1, rarity: 'epic' },
          { itemId: 'mana_band', count: 1, rarity: 'rare' },
          { itemId: 'pet_frost_sprite', count: 1, rarity: 'rare' },
          { itemId: 'grimoire_water', count: 1, rarity: 'uncommon' },
          { itemId: 'boomerang_frost', count: 1, rarity: 'rare' },
          { itemId: 'arrow_frost', count: 35, rarity: 'uncommon' },
          { itemId: 'water_silver_ingot', count: rng.nextInt(5, 8), rarity: 'rare' },
          { itemId: 'coral_crystal', count: rng.nextInt(3, 5), rarity: 'rare' },
          { itemId: 'mana_potion', count: 4, rarity: 'uncommon' },
        ],
      };
    case 'earth_temple':
      return {
        copper: rng.nextInt(340, 460),
        ancientTokens: 2,
        items: [
          { itemId: 'temple_traps_tome', count: 1, rarity: 'epic' },
          { itemId: 'miner_goggles', count: 1, rarity: 'uncommon' },
          { itemId: 'pet_crystal_beetle', count: 1, rarity: 'epic' },
          { itemId: 'grimoire_earth', count: 1, rarity: 'uncommon' },
          { itemId: 'yoyo_obsidian', count: 1, rarity: 'rare' },
          { itemId: 'ancient_stone', count: rng.nextInt(12, 18), rarity: 'uncommon' },
          { itemId: 'earth_ore', count: rng.nextInt(8, 12), rarity: 'rare' },
          { itemId: 'spike_trap', count: 4, rarity: 'uncommon' },
        ],
      };
    case 'air_temple':
      return {
        copper: rng.nextInt(360, 480),
        ancientTokens: 3,
        items: [
          { itemId: 'ancient_staff_tome', count: 1, rarity: 'epic' },
          { itemId: 'feather_horseshoe', count: 1, rarity: 'rare' },
          { itemId: 'mount_cloud_glider', count: 1, rarity: 'legendary' },
          { itemId: 'grimoire_air', count: 1, rarity: 'uncommon' },
          { itemId: 'yoyo_tempest', count: 1, rarity: 'epic' },
          { itemId: 'arrow_lightning', count: 30, rarity: 'rare' },
          { itemId: 'sky_crystal', count: rng.nextInt(3, 5), rarity: 'rare' },
          { itemId: 'storm_shard', count: rng.nextInt(3, 5), rarity: 'rare' },
          { itemId: 'dungeon_key', count: 1, rarity: 'rare' },
        ],
      };
  }
}

const FEATURED_DUNGEON_EQUIPMENT_POOL: Readonly<
  Record<DungeonKind, readonly DungeonLootItemEntry[]>
> = {
  ancient_crypt: [
    { itemId: 'yoyo_iron', count: 1, rarity: 'uncommon' },
    { itemId: 'cobalt_emblem', count: 1, rarity: 'epic' },
    { itemId: 'boomerang_wood', count: 1, rarity: 'uncommon' },
    { itemId: 'grimoire_fire', count: 1, rarity: 'uncommon' },
    { itemId: 'regen_band', count: 1, rarity: 'rare' },
    { itemId: 'magnet_charm', count: 1, rarity: 'rare' },
  ],
  fire_temple: [
    { itemId: 'boomerang_ember', count: 1, rarity: 'epic' },
    { itemId: 'obsidian_skull', count: 1, rarity: 'rare' },
    { itemId: 'grimoire_meteor', count: 1, rarity: 'epic' },
    { itemId: 'pet_ember_wisp', count: 1, rarity: 'rare' },
    { itemId: 'yoyo_obsidian', count: 1, rarity: 'rare' },
  ],
  water_temple: [
    { itemId: 'boomerang_frost', count: 1, rarity: 'rare' },
    { itemId: 'mana_band', count: 1, rarity: 'rare' },
    { itemId: 'grimoire_water', count: 1, rarity: 'uncommon' },
    { itemId: 'pet_frost_sprite', count: 1, rarity: 'rare' },
    { itemId: 'climbing_claws', count: 1, rarity: 'rare' },
  ],
  earth_temple: [
    { itemId: 'yoyo_obsidian', count: 1, rarity: 'rare' },
    { itemId: 'miner_goggles', count: 1, rarity: 'uncommon' },
    { itemId: 'grimoire_earth', count: 1, rarity: 'uncommon' },
    { itemId: 'pet_crystal_beetle', count: 1, rarity: 'epic' },
    { itemId: 'iron_greatsword', count: 1, rarity: 'rare' },
  ],
  air_temple: [
    { itemId: 'yoyo_tempest', count: 1, rarity: 'epic' },
    { itemId: 'feather_horseshoe', count: 1, rarity: 'rare' },
    { itemId: 'mount_cloud_glider', count: 1, rarity: 'legendary' },
    { itemId: 'grimoire_air', count: 1, rarity: 'uncommon' },
    { itemId: 'wind_boots', count: 1, rarity: 'rare' },
  ],
};

const STACKABLE_CONSUMABLE_OR_MAT_CATEGORIES = new Set<string>(['material', 'consumable', 'block']);

function isFeaturedUniqueItem(itemId: string): boolean {
  const def = getItemById(itemId);
  if (!def) {
    return true;
  }
  return !STACKABLE_CONSUMABLE_OR_MAT_CATEGORIES.has(def.category) && def.stackLimit === 1;
}

/**
 * v3.6.3 Rolls dungeon chest loot while strictly preventing duplicate featured equipment/relics
 * across multiple chests (main, secret, boss) inside the same dungeon via `usedFeaturedItemIds`.
 */
export function rollUniqueDungeonChestLoot(
  kind: DungeonKind,
  worldSeed: number,
  usedFeaturedItemIds: Set<string>,
  chestRole: 'main' | 'secret' | 'boss' = 'main'
): DungeonChestLootBundle {
  const roleSalt = chestRole === 'secret' ? 0x51a7 : chestRole === 'boss' ? 0x9e37 : 0;
  const rng = new PRNG(worldSeed ^ roleSalt).fork(`dungeon_unique_${kind}_${chestRole}`);
  const pool = FEATURED_DUNGEON_EQUIPMENT_POOL[kind];

  if (chestRole === 'main') {
    const base = rollDungeonChestLoot(kind, worldSeed);
    const items: DungeonLootItemEntry[] = [];
    for (const entry of base.items) {
      if (isFeaturedUniqueItem(entry.itemId)) {
        if (usedFeaturedItemIds.has(entry.itemId)) {
          const replacement = pool.find((cand) => !usedFeaturedItemIds.has(cand.itemId));
          if (replacement) {
            usedFeaturedItemIds.add(replacement.itemId);
            items.push(replacement);
          }
          continue;
        }
        usedFeaturedItemIds.add(entry.itemId);
      }
      items.push(entry);
    }
    return {
      copper: base.copper,
      ancientTokens: base.ancientTokens,
      items,
    };
  }

  // Secret or Boss side chests: select 1-2 guaranteed unused featured rare/epic items + consumables/mats
  const availableFeatured = pool.filter((cand) => !usedFeaturedItemIds.has(cand.itemId));
  const fallbackPool = UNDERGROUND_CABIN_SPECIAL_LOOT_IDS.filter(
    (id) => !usedFeaturedItemIds.has(id)
  );
  const items: DungeonLootItemEntry[] = [];

  if (availableFeatured.length > 0) {
    const chosen = availableFeatured[rng.nextInt(0, availableFeatured.length - 1)];
    usedFeaturedItemIds.add(chosen.itemId);
    items.push(chosen);
  } else if (fallbackPool.length > 0) {
    const chosenId = fallbackPool[rng.nextInt(0, fallbackPool.length - 1)];
    usedFeaturedItemIds.add(chosenId);
    items.push({ itemId: chosenId, count: 1, rarity: chestRole === 'boss' ? 'epic' : 'rare' });
  }

  if (chestRole === 'secret') {
    items.push(
      { itemId: 'iron_ingot', count: rng.nextInt(4, 7), rarity: 'uncommon' },
      { itemId: 'health_potion', count: 2, rarity: 'uncommon' },
      { itemId: 'mana_potion', count: 2, rarity: 'uncommon' },
      { itemId: 'arrow_pierce', count: 20, rarity: 'rare' }
    );
    return {
      copper: rng.nextInt(150, 230),
      ancientTokens: 1,
      items,
    };
  }

  // Boss vault bonus featured item bundle
  const elementalCrystalByKind: Record<DungeonKind, string> = {
    ancient_crypt: 'earth_crystal',
    fire_temple: 'fire_crystal',
    water_temple: 'water_crystal',
    earth_temple: 'earth_crystal',
    air_temple: 'sky_crystal',
  };
  const elementalGemByKind: Record<DungeonKind, string> = {
    ancient_crypt: 'fire_ruby',
    fire_temple: 'fire_ruby',
    water_temple: 'water_sapphire',
    earth_temple: 'earth_emerald',
    air_temple: 'air_topaz',
  };
  items.push(
    { itemId: 'gold_ingot', count: 5, rarity: 'rare' },
    { itemId: elementalCrystalByKind[kind], count: 4, rarity: 'epic' },
    { itemId: elementalGemByKind[kind], count: 1, rarity: 'epic' },
    { itemId: 'health_potion', count: 4, rarity: 'rare' },
    { itemId: 'mana_potion', count: 4, rarity: 'rare' }
  );
  return {
    copper: 320,
    ancientTokens: 5,
    items,
  };
}

export interface RecipeTomeCheckResult {
  readonly isTome: boolean;
  readonly recipeIds: readonly string[];
  readonly newlyUnlockableIds: readonly string[];
}

export function inspectRecipeTome(
  itemId: string,
  isRecipeUnlocked: (recipeId: string) => boolean
): RecipeTomeCheckResult {
  const item = getItemById(itemId);
  if (!item) {
    return { isTome: false, recipeIds: [], newlyUnlockableIds: [] };
  }
  const recipeIds =
    item.unlocksRecipeIds && item.unlocksRecipeIds.length > 0
      ? item.unlocksRecipeIds
      : item.unlocksRecipeId
        ? [item.unlocksRecipeId]
        : [];
  if (recipeIds.length === 0) {
    return { isTome: false, recipeIds: [], newlyUnlockableIds: [] };
  }
  const newlyUnlockableIds = recipeIds.filter((id) => !isRecipeUnlocked(id));
  return {
    isTome: true,
    recipeIds,
    newlyUnlockableIds,
  };
}
