/**
 * v5.1.5 — Part 5 Enemy & Miniboss PNG Override Manifest (35 Pixel-Art Sprites)
 *
 * Pure TypeScript manifest (zero Phaser/DOM imports) mapping all 35 custom pixel-art PNGs
 * under `public/sprites/hazir_parca5/<filename>` (runtime URL: `/sprites/hazir_parca5/<filename>`)
 * to their canonical `EnemyRegistry` `enemyId` and `spriteKey`.
 *
 * Facing convention:
 *   All asymmetric Part 5 sprites are drawn facing LEFT (`facing = -1`) by default.
 *   Therefore `resolveEnemyOverrideFlipX(facing)` returns `true` when facing RIGHT (`facing > 0`)
 *   and `false` when facing LEFT (`facing < 0`).
 *
 * Alignment convention:
 *   - The 10 flying/hovering sprites use center origin `(0.5, 0.5)`.
 *   - All 25 ground walkers, golems, sentinels, colossi, and dungeon minibosses use
 *     bottom-center origin `(0.5, 1.0)` so their feet sit flush on ground tiles.
 */

export const ENEMY_SPRITE_OVERRIDE_BASE_URL = '/sprites/hazir_parca5' as const;
export const ENEMY_SPRITE_OVERRIDE_TEXTURE_PREFIX = 'enemy_png_' as const;

export type EnemySpriteSizeTier = 'normal' | 'elite' | 'golem' | 'colossus' | 'miniboss';

export interface EnemySpriteOverrideEntry {
  /** Canonical enemy id in `EnemyRegistry` (e.g. `'scarlet_wraith'`, `'miniboss_root_golem'`). */
  readonly enemyId: string;
  /** Canonical sprite/icon key in `EnemyRegistry` & `AssetRegistry` (e.g. `'enemy_scarlet_wraith'`). */
  readonly spriteKey: string;
  /** Phaser canvas texture key installed by `EnemySpriteOverrideLoader` (`'enemy_png_<spriteKey>'`). */
  readonly phaserTextureKey: string;
  /** Actual PNG filename on disk under `public/sprites/hazir_parca5/`. */
  readonly filename: string;
  /** Runtime URL served by Vite (`'/sprites/hazir_parca5/<filename>'`). */
  readonly url: string;
  /** True for the 10 flying/hovering Part 5 sprites (`origin = (0.5, 0.5)`). */
  readonly isFlying: boolean;
  readonly originX: number;
  readonly originY: number;
  /** Visual hierarchy tier controlling in-world target height. */
  readonly sizeTier: EnemySpriteSizeTier;
  /** Target visual height in world pixels before subtle elite/guardian/splitling modifiers. */
  readonly targetVisualHeightPx: number;
  /** True for all Part 5 sprites (default art faces LEFT -> `facing > 0` flips horizontally). */
  readonly defaultFacesLeft: true;
  /** Optional filename stem alias (e.g. `'enemy_scarlet_wisp'` for `'enemy_scarlet_wraith'`). */
  readonly aliasKeys?: readonly string[];
}

interface RawEnemyOverrideDef {
  readonly enemyId: string;
  readonly filename?: string;
  readonly isFlying: boolean;
  readonly sizeTier: EnemySpriteSizeTier;
  readonly targetVisualHeightPx: number;
  readonly aliasKeys?: readonly string[];
}

const RAW_ENEMY_OVERRIDE_DEFS: readonly RawEnemyOverrideDef[] = [
  // ── Flying / Hovering Spirits, Wisps & Elementals (10, origin 0.5 / 0.5) ──
  { enemyId: 'water_elemental', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  { enemyId: 'wind_fairy', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 28 },
  { enemyId: 'storm_creature', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  { enemyId: 'ice_wraith', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  { enemyId: 'ether_wisp', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  { enemyId: 'abyssal_jelly', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  { enemyId: 'astral_wisp', isFlying: true, sizeTier: 'normal', targetVisualHeightPx: 30 },
  {
    enemyId: 'scarlet_wraith',
    filename: 'enemy_scarlet_wisp.png',
    isFlying: true,
    sizeTier: 'normal',
    targetVisualHeightPx: 32,
    aliasKeys: ['enemy_scarlet_wisp', 'scarlet_wisp'],
  },
  { enemyId: 'void_reaper', isFlying: true, sizeTier: 'elite', targetVisualHeightPx: 38 },
  { enemyId: 'abyss_ether_bomber', isFlying: true, sizeTier: 'elite', targetVisualHeightPx: 36 },

  // ── Ground Walkers, Golems, Sentinels, Colossi & Minibosses (25, origin 0.5 / 1.0) ──
  { enemyId: 'storm_acolyte', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 34 },
  { enemyId: 'rock_golem', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 38 },
  { enemyId: 'magma_golem', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 40 },
  { enemyId: 'crystal_golem', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 40 },
  { enemyId: 'glacier_sentinel', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 42 },
  { enemyId: 'volt_sentinel', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 36 },
  { enemyId: 'tempest_colossus', isFlying: false, sizeTier: 'colossus', targetVisualHeightPx: 50 },
  { enemyId: 'rift_golem', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 44 },
  { enemyId: 'abyssal_colossus', isFlying: false, sizeTier: 'colossus', targetVisualHeightPx: 54 },
  { enemyId: 'miniboss_root_golem', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 58 },
  { enemyId: 'miniboss_frost_knight', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 58 },
  { enemyId: 'miniboss_tide_warden', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 58 },
  { enemyId: 'miniboss_ember_smith', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 60 },
  { enemyId: 'miniboss_void_warden', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 62 },
  { enemyId: 'miniboss_solar_commander', isFlying: false, sizeTier: 'miniboss', targetVisualHeightPx: 62 },
  { enemyId: 'sun_sentinel', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 38 },
  { enemyId: 'briar_shieldbearer', isFlying: false, sizeTier: 'normal', targetVisualHeightPx: 34 },
  { enemyId: 'granite_bulwark', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 42 },
  { enemyId: 'phalanx_shield_guard', isFlying: false, sizeTier: 'golem', targetVisualHeightPx: 40 },
  { enemyId: 'frost_lancer', isFlying: false, sizeTier: 'normal', targetVisualHeightPx: 32 },
  { enemyId: 'crystal_lancer', isFlying: false, sizeTier: 'normal', targetVisualHeightPx: 34 },
  { enemyId: 'frost_sniper', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 34 },
  { enemyId: 'void_prism_sniper', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 36 },
  { enemyId: 'ash_assassin', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 34 },
  { enemyId: 'rift_flanker', isFlying: false, sizeTier: 'elite', targetVisualHeightPx: 36 },
];

export const ENEMY_SPRITE_OVERRIDES: readonly EnemySpriteOverrideEntry[] =
  RAW_ENEMY_OVERRIDE_DEFS.map((def): EnemySpriteOverrideEntry => {
    const spriteKey = `enemy_${def.enemyId}`;
    const filename = def.filename ?? `${spriteKey}.png`;
    return {
      enemyId: def.enemyId,
      spriteKey,
      phaserTextureKey: `${ENEMY_SPRITE_OVERRIDE_TEXTURE_PREFIX}${spriteKey}`,
      filename,
      url: `${ENEMY_SPRITE_OVERRIDE_BASE_URL}/${filename}`,
      isFlying: def.isFlying,
      originX: 0.5,
      originY: def.isFlying ? 0.5 : 1.0,
      sizeTier: def.sizeTier,
      targetVisualHeightPx: def.targetVisualHeightPx,
      defaultFacesLeft: true,
      ...(def.aliasKeys ? { aliasKeys: def.aliasKeys } : {}),
    };
  });

const OVERRIDE_BY_KEY = new Map<string, EnemySpriteOverrideEntry>();
for (const entry of ENEMY_SPRITE_OVERRIDES) {
  OVERRIDE_BY_KEY.set(entry.spriteKey, entry);
  OVERRIDE_BY_KEY.set(entry.enemyId, entry);
  OVERRIDE_BY_KEY.set(entry.phaserTextureKey, entry);
  if (entry.aliasKeys) {
    for (const alias of entry.aliasKeys) {
      OVERRIDE_BY_KEY.set(alias, entry);
    }
  }
}

export function getEnemySpriteOverrideEntry(
  keyOrEnemyId: string
): EnemySpriteOverrideEntry | undefined {
  return OVERRIDE_BY_KEY.get(keyOrEnemyId);
}

export function hasEnemySpriteOverride(keyOrEnemyId: string): boolean {
  return OVERRIDE_BY_KEY.has(keyOrEnemyId);
}

/**
 * Resolves the Bestiary / UI image URL for an enemy `spriteKey` or `enemyId`.
 * Returns `null` when no Part 5 override exists or when the key was marked as failed,
 * allowing callers to fall back silently to procedural sprites.
 */
export function getEnemySpriteOverrideUrl(
  keyOrEnemyId: string,
  failedKeys?: ReadonlySet<string>
): string | null {
  const entry = OVERRIDE_BY_KEY.get(keyOrEnemyId);
  if (!entry) {
    return null;
  }
  if (
    failedKeys &&
    (failedKeys.has(entry.spriteKey) ||
      failedKeys.has(entry.enemyId) ||
      failedKeys.has(entry.phaserTextureKey) ||
      failedKeys.has(keyOrEnemyId))
  ) {
    return null;
  }
  return entry.url;
}

/**
 * Facing convention for Part 5 sprites:
 * All asymmetric PNGs face LEFT (`facing = -1`) by default.
 * - `facing > 0` (facing RIGHT) -> `flipX = true`
 * - `facing < 0` (facing LEFT)  -> `flipX = false`
 */
export function resolveEnemyOverrideFlipX(facing: 1 | -1): boolean {
  return facing > 0;
}

export interface EnemyOverrideScaleContext {
  readonly isElite: boolean;
  readonly isGuardian: boolean;
  readonly isSplitling: boolean;
}

/**
 * Computes the target visual height in world pixels for a Part 5 enemy sprite,
 * preserving visual hierarchy (`miniboss_*` & `colossus` > `golem`/`elite` > `normal`)
 * without over-inflating dungeon minibosses.
 */
export function computeEnemyOverrideTargetHeight(
  entry: EnemySpriteOverrideEntry,
  ctx: EnemyOverrideScaleContext
): number {
  let target = entry.targetVisualHeightPx;
  if (ctx.isSplitling) {
    target *= 0.72;
  } else if (ctx.isGuardian && entry.sizeTier !== 'miniboss') {
    target *= 1.16;
  } else if (ctx.isElite && entry.sizeTier === 'normal') {
    target *= 1.12;
  }
  return Math.max(16, Math.round(target));
}

/**
 * Computes a uniform, aspect-ratio-preserving scale factor from trimmed native PNG height
 * to the desired world visual height.
 */
export function computeEnemyOverrideUniformScale(
  trimmedHeightPx: number,
  targetVisualHeightPx: number
): number {
  const safeHeight = Math.max(1, trimmedHeightPx);
  const safeTarget = Math.max(8, targetVisualHeightPx);
  return safeTarget / safeHeight;
}

export interface EnemyOverrideMotionInput {
  readonly isFlying: boolean;
  readonly isImmobilized: boolean;
  readonly isMovingHorizontally: boolean;
  readonly animElapsedMs: number;
  readonly flyPhase: number;
  readonly attackAnimMs: number;
  readonly flashMs: number;
  readonly facing: 1 | -1;
}

export interface EnemyOverrideMotionResult {
  /** Additional X offset in pixels (attack lunge / hit jitter). */
  readonly offsetX: number;
  /** Additional Y offset in pixels (hover float / walk bob). */
  readonly offsetY: number;
  /** Subtle sprite rotation in radians (walk sway / hover tilt / attack lean). */
  readonly rotationRad: number;
}

/**
 * Pure procedural motion synthesizer for static Part 5 pixel-art enemy PNGs:
 * provides hover float + tilt for flyers, grounded walk bob + stride sway for walkers,
 * and crisp lunge/recoil feedback during attacks and hit flashes.
 */
export function computeEnemyOverrideMotion(
  input: EnemyOverrideMotionInput
): EnemyOverrideMotionResult {
  if (input.isImmobilized) {
    return { offsetX: 0, offsetY: 0, rotationRad: 0 };
  }

  let offsetX = 0;
  let offsetY = 0;
  let rotationRad = 0;

  if (input.isFlying) {
    offsetY = Math.sin(input.flyPhase * 2.6) * 2.4;
    rotationRad = Math.sin(input.flyPhase * 1.8) * 0.055;
  } else if (input.isMovingHorizontally) {
    const stride = input.animElapsedMs * 0.012;
    offsetY = -Math.abs(Math.sin(stride)) * 1.9;
    rotationRad = Math.sin(stride) * 0.05;
  } else {
    const breathe = input.animElapsedMs * 0.004;
    offsetY = -Math.abs(Math.sin(breathe)) * 0.6;
  }

  if (input.attackAnimMs > 0) {
    const attackProgress = Math.min(1, input.attackAnimMs / 420);
    const pulse = Math.sin(attackProgress * Math.PI);
    offsetX += input.facing * pulse * 3.2;
    rotationRad += input.facing * pulse * 0.14;
  }

  if (input.flashMs > 0) {
    const jitterDir = Math.floor(input.flashMs / 28) % 2 === 0 ? 1 : -1;
    offsetX += jitterDir * 1.2;
  }

  return { offsetX, offsetY, rotationRad };
}

export interface EnemySpriteLoadPlan {
  readonly loadedEntries: readonly EnemySpriteOverrideEntry[];
  readonly fallbackSpriteKeys: readonly string[];
}

export function computeEnemySpriteLoadPlan(
  entries: readonly EnemySpriteOverrideEntry[],
  loadedTextureKeys: ReadonlySet<string>,
  failedTextureKeys: ReadonlySet<string>
): EnemySpriteLoadPlan {
  const loadedEntries: EnemySpriteOverrideEntry[] = [];
  const fallbackSpriteKeys: string[] = [];

  for (const entry of entries) {
    if (
      loadedTextureKeys.has(entry.phaserTextureKey) &&
      !failedTextureKeys.has(entry.phaserTextureKey)
    ) {
      loadedEntries.push(entry);
    } else {
      fallbackSpriteKeys.push(entry.spriteKey);
    }
  }

  return {
    loadedEntries,
    fallbackSpriteKeys,
  };
}
