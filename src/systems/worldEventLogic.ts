import { BLOCK_ID, getBlockById } from '../data/BlockRegistry';
import type {
  ActiveWorldEventState,
  MeteorSite,
  PlayableElementId,
  WorldEventDefinition,
  WorldEventId,
  WorldEventSnapshot,
  WorldEventState,
} from '../data/types';

export const METEOR_SPAWN_MIN_DISTANCE = 30;
export const METEOR_NPC_HOME_MIN_DISTANCE = 20;
export const METEOR_PROTECTED_BLOCK_MIN_DISTANCE = 16;
export const METEOR_DUNGEON_MARGIN = 10;
export const METEOR_CRATER_INNER_RADIUS = 3.2;
export const METEOR_CRATER_ORE_RADIUS = 4.6;

export const BLOOD_NIGHT_EXTRA_MAX_ENEMIES = 4;
export const BLOOD_NIGHT_INTERVAL_MULTIPLIER = 0.62;
export const BLOOD_NIGHT_ELITE_CHANCE_BONUS = 0.18;
export const ELEMENTAL_STORM_WEIGHT_MULTIPLIER = 2.8;
export const BLIZZARD_EXTRA_MAX_ENEMIES = 2;
export const BLIZZARD_INTERVAL_MULTIPLIER = 0.85;
export const BLIZZARD_ELITE_CHANCE_BONUS = 0.06;
export const BLIZZARD_FROST_WEIGHT_MULTIPLIER = 3.0;
export const THUNDERSTORM_EXTRA_MAX_ENEMIES = 2;
export const THUNDERSTORM_INTERVAL_MULTIPLIER = 0.85;
export const THUNDERSTORM_ELITE_CHANCE_BONUS = 0.08;
export const THUNDERSTORM_LIGHTNING_WEIGHT_MULTIPLIER = 3.0;

export interface WorldEventEligibilityContext {
  readonly isNight: boolean;
  readonly isBossActive: boolean;
  readonly worldFlags: ReadonlySet<string>;
}

export interface WorldEventEligibilityState {
  readonly activeMajor: ActiveWorldEventState | null;
  readonly activeMinor: ActiveWorldEventState | null;
  readonly cooldownRemainingSec: Readonly<Partial<Record<WorldEventId, number>>>;
}

export interface WorldEventEligibilityResult {
  readonly allowed: boolean;
  readonly reason?: string;
}

export interface WorldEventSpawnModifiers {
  readonly extraMaxEnemies: number;
  readonly intervalMultiplier: number;
  readonly eliteChanceBonus: number;
  readonly boostedElement: PlayableElementId | null;
  readonly boostedElementWeightMultiplier: number;
}

export const NEUTRAL_EVENT_SPAWN_MODIFIERS: WorldEventSpawnModifiers = Object.freeze({
  extraMaxEnemies: 0,
  intervalMultiplier: 1,
  eliteChanceBonus: 0,
  boostedElement: null,
  boostedElementWeightMultiplier: 1,
});

export interface TilePoint {
  readonly tileX: number;
  readonly tileY: number;
}

export interface TileBoxBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface MeteorForbiddenZones {
  readonly spawnTile: TilePoint;
  readonly npcHomes: readonly TilePoint[];
  readonly protectedBlocks: readonly TilePoint[];
  readonly dungeonBounds: readonly TileBoxBounds[];
  readonly preferredNearX?: number;
}

export interface MeteorWorldReader {
  readonly width: number;
  readonly height: number;
  inBounds(x: number, y: number): boolean;
  getFg(x: number, y: number): number;
  getBg(x: number, y: number): number;
}

export interface MeteorWorldWriter extends MeteorWorldReader {
  setFg(x: number, y: number, blockId: number): void;
}

export interface MeteorLandingSpot {
  readonly tileX: number;
  readonly surfaceY: number;
}

export interface MeteorTileChange {
  readonly x: number;
  readonly y: number;
  readonly oldId: number;
  readonly newId: number;
}

export interface MeteorCraterResult {
  readonly centerX: number;
  readonly surfaceY: number;
  readonly modifiedTiles: readonly MeteorTileChange[];
  readonly oreCount: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

const PROTECTED_STATION_AND_STRUCTURE_IDS = new Set<number>([
  BLOCK_ID.BEDROCK,
  BLOCK_ID.WORKBENCH,
  BLOCK_ID.FURNACE,
  BLOCK_ID.ADVANCED_FURNACE,
  BLOCK_ID.ANVIL,
  BLOCK_ID.ELEMENTAL_FORGE,
  BLOCK_ID.ALCHEMY_TABLE,
  BLOCK_ID.LOOM,
  BLOCK_ID.ANCIENT_ALTAR,
  BLOCK_ID.ADVANCED_ANVIL,
  BLOCK_ID.WOODEN_CHEST,
  BLOCK_ID.ANCIENT_WAYSTONE,
  BLOCK_ID.DUNGEON_BRICK,
  BLOCK_ID.TEMPLE_PILLAR,
  BLOCK_ID.PUZZLE_RUNE,
  BLOCK_ID.DUNGEON_CHEST,
  BLOCK_ID.WOODEN_DOOR_CLOSED,
  BLOCK_ID.WOODEN_DOOR_OPEN,
  BLOCK_ID.WOODEN_TABLE,
  BLOCK_ID.WOODEN_CHAIR,
]);

function isBusyPhase(event: ActiveWorldEventState | null): boolean {
  return event !== null && (event.phase === 'warning' || event.phase === 'active');
}

/**
 * Enforces all Phase 6.4 conflict and eligibility rules:
 * - At most 1 major event in warning/active state.
 * - At most 1 minor event in warning/active state, and minor MAY overlap major.
 * - No new major event may start while a boss battle is active.
 * - Preconditions (requiredWorldFlag, nightOnly, cooldown) are checked unless bypassed (DevTools).
 */
export function canStartWorldEvent(
  eventDef: WorldEventDefinition,
  state: WorldEventEligibilityState,
  context: WorldEventEligibilityContext,
  options?: { readonly bypassPreconditions?: boolean }
): WorldEventEligibilityResult {
  if (eventDef.category === 'major') {
    if (isBusyPhase(state.activeMajor)) {
      return {
        allowed: false,
        reason: 'Zaten aktif bir ana dünya olayı devam ediyor.',
      };
    }
    if (context.isBossActive) {
      return {
        allowed: false,
        reason: 'Aktif boss savaşı sırasında yeni ana dünya olayı başlayamaz.',
      };
    }
  } else if (isBusyPhase(state.activeMinor)) {
    return {
      allowed: false,
      reason: 'Zaten aktif bir yan dünya olayı devam ediyor.',
    };
  }

  if (!options?.bypassPreconditions) {
    if (
      typeof eventDef.requiredWorldFlag === 'string' &&
      !context.worldFlags.has(eventDef.requiredWorldFlag)
    ) {
      return {
        allowed: false,
        reason: 'Bu olay için Kadim Kök Muhafızı yenilmiş olmalıdır.',
      };
    }
    if (eventDef.nightOnly && !context.isNight) {
      return {
        allowed: false,
        reason: 'Bu olay yalnızca gece saatlerinde başlayabilir.',
      };
    }
    const cooldown = state.cooldownRemainingSec[eventDef.id] ?? 0;
    if (cooldown > 0) {
      return {
        allowed: false,
        reason: 'Olay henüz bekleme süresinde.',
      };
    }
  }

  return { allowed: true };
}

/**
 * Computes active enemy spawn modifiers from current WorldEventSnapshot.
 * Automatically returns neutral modifiers when no major combat event is active or when suppressed by a boss.
 */
export function getWorldEventSpawnModifiers(
  snapshot: Pick<WorldEventSnapshot, 'activeMajor'>
): WorldEventSpawnModifiers {
  const major = snapshot.activeMajor;
  if (!major || major.phase !== 'active' || major.suppressedByBoss) {
    return NEUTRAL_EVENT_SPAWN_MODIFIERS;
  }

  if (major.eventId === 'blood_night') {
    return Object.freeze({
      extraMaxEnemies: BLOOD_NIGHT_EXTRA_MAX_ENEMIES,
      intervalMultiplier: BLOOD_NIGHT_INTERVAL_MULTIPLIER,
      eliteChanceBonus: BLOOD_NIGHT_ELITE_CHANCE_BONUS,
      boostedElement: null,
      boostedElementWeightMultiplier: 1,
    });
  }

  if (major.eventId === 'elemental_storm' && major.stormElement) {
    return Object.freeze({
      extraMaxEnemies: 1,
      intervalMultiplier: 0.9,
      eliteChanceBonus: 0.04,
      boostedElement: major.stormElement,
      boostedElementWeightMultiplier: ELEMENTAL_STORM_WEIGHT_MULTIPLIER,
    });
  }

  if (major.eventId === 'blizzard_event') {
    return Object.freeze({
      extraMaxEnemies: BLIZZARD_EXTRA_MAX_ENEMIES,
      intervalMultiplier: BLIZZARD_INTERVAL_MULTIPLIER,
      eliteChanceBonus: BLIZZARD_ELITE_CHANCE_BONUS,
      boostedElement: 'frost',
      boostedElementWeightMultiplier: BLIZZARD_FROST_WEIGHT_MULTIPLIER,
    });
  }

  if (major.eventId === 'thunderstorm_event') {
    return Object.freeze({
      extraMaxEnemies: THUNDERSTORM_EXTRA_MAX_ENEMIES,
      intervalMultiplier: THUNDERSTORM_INTERVAL_MULTIPLIER,
      eliteChanceBonus: THUNDERSTORM_ELITE_CHANCE_BONUS,
      boostedElement: 'lightning',
      boostedElementWeightMultiplier: THUNDERSTORM_LIGHTNING_WEIGHT_MULTIPLIER,
    });
  }

  return NEUTRAL_EVENT_SPAWN_MODIFIERS;
}

function isDistAtLeast(ax: number, ay: number, bx: number, by: number, minDist: number): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy >= minDist * minDist;
}

function findSurfaceSolidY(world: MeteorWorldReader, x: number): number | null {
  const maxScanY = Math.min(world.height - 8, Math.max(20, Math.floor(world.height * 0.52)));
  for (let y = 4; y <= maxScanY; y += 1) {
    const id = world.getFg(x, y);
    if (
      id === BLOCK_ID.AIR ||
      id === BLOCK_ID.CLOUD_BLOCK ||
      id === BLOCK_ID.SKY_STONE ||
      id === BLOCK_ID.SKY_CRYSTAL
    ) {
      continue;
    }
    if (id === BLOCK_ID.WATER || id === BLOCK_ID.LAVA) {
      return null;
    }
    const def = getBlockById(id);
    if (def?.solid) {
      return y;
    }
  }
  return null;
}

/**
 * Checks whether a specific surface coordinate is safe for a meteor impact.
 * Never allows landing near spawn (>=30), NPC homes (>=20), protected chests/stations/waystones (>=16),
 * inside/near dungeons, or anywhere with player-built background walls (above-ground or hollow walled rooms).
 */
export function isSafeMeteorLandingSpot(
  world: MeteorWorldReader,
  tileX: number,
  surfaceY: number,
  forbidden: MeteorForbiddenZones
): boolean {
  const edgeMargin = 12;
  if (
    tileX < edgeMargin ||
    tileX >= world.width - edgeMargin ||
    surfaceY < 6 ||
    surfaceY >= world.height - 10
  ) {
    return false;
  }

  // Distance from world spawn
  if (
    Math.abs(tileX - forbidden.spawnTile.tileX) < METEOR_SPAWN_MIN_DISTANCE &&
    !isDistAtLeast(
      tileX,
      surfaceY,
      forbidden.spawnTile.tileX,
      forbidden.spawnTile.tileY,
      METEOR_SPAWN_MIN_DISTANCE
    )
  ) {
    return false;
  }
  if (Math.abs(tileX - forbidden.spawnTile.tileX) < METEOR_SPAWN_MIN_DISTANCE) {
    return false;
  }

  // Distance from every NPC home
  for (let i = 0; i < forbidden.npcHomes.length; i += 1) {
    const home = forbidden.npcHomes[i];
    if (!isDistAtLeast(tileX, surfaceY, home.tileX, home.tileY, METEOR_NPC_HOME_MIN_DISTANCE)) {
      return false;
    }
  }

  // Distance from chests, crafting stations, and waystones
  for (let i = 0; i < forbidden.protectedBlocks.length; i += 1) {
    const pb = forbidden.protectedBlocks[i];
    if (
      !isDistAtLeast(tileX, surfaceY, pb.tileX, pb.tileY, METEOR_PROTECTED_BLOCK_MIN_DISTANCE)
    ) {
      return false;
    }
  }

  // Outside all dungeon bounds + safety margin
  for (let i = 0; i < forbidden.dungeonBounds.length; i += 1) {
    const d = forbidden.dungeonBounds[i];
    if (
      tileX >= d.x - METEOR_DUNGEON_MARGIN &&
      tileX <= d.x + d.width + METEOR_DUNGEON_MARGIN &&
      surfaceY >= d.y - METEOR_DUNGEON_MARGIN &&
      surfaceY <= d.y + d.height + METEOR_DUNGEON_MARGIN
    ) {
      return false;
    }
  }

  // Check crater footprint for player background walls (above surface or walled interiors) & protected blocks / liquids
  for (let dy = -5; dy <= 5; dy += 1) {
    for (let dx = -6; dx <= 6; dx += 1) {
      const cx = tileX + dx;
      const cy = surfaceY + dy;
      if (!world.inBounds(cx, cy)) {
        return false;
      }
      const fg = world.getFg(cx, cy);
      const bg = world.getBg(cx, cy);
      if (bg > 0 && (dy < 0 || fg === BLOCK_ID.AIR)) {
        return false;
      }
      if (PROTECTED_STATION_AND_STRUCTURE_IDS.has(fg)) {
        return false;
      }
      if (dy <= 1 && (fg === BLOCK_ID.WATER || fg === BLOCK_ID.LAVA)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Scans the world surface for a safe meteor landing column.
 * Prefers columns within 36–180 tiles of `preferredNearX` when available so the player can discover the crater,
 * falling back to any safe column across the world. Returns null if no safe column exists (cancels impact).
 */
export function findSafeMeteorLandingTile(
  world: MeteorWorldReader,
  forbidden: MeteorForbiddenZones,
  randomFn: () => number = Math.random
): MeteorLandingSpot | null {
  const nearCandidates: MeteorLandingSpot[] = [];
  const farCandidates: MeteorLandingSpot[] = [];

  const minX = 14;
  const maxX = world.width - 15;
  const step = world.width > 300 ? 3 : 1;

  for (let x = minX; x <= maxX; x += step) {
    const surfaceY = findSurfaceSolidY(world, x);
    if (surfaceY === null) {
      continue;
    }
    if (!isSafeMeteorLandingSpot(world, x, surfaceY, forbidden)) {
      continue;
    }
    const spot: MeteorLandingSpot = { tileX: x, surfaceY };
    if (typeof forbidden.preferredNearX === 'number') {
      const distX = Math.abs(x - forbidden.preferredNearX);
      if (distX >= 28 && distX <= 180) {
        nearCandidates.push(spot);
        continue;
      }
    }
    farCandidates.push(spot);
  }

  const pool = nearCandidates.length > 0 ? nearCandidates : farCandidates;
  if (pool.length === 0) {
    return null;
  }

  const idx = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * pool.length));
  return pool[idx];
}

/**
 * Carves a ~4-5 tile radius semicircular meteor crater lined with glowing METEOR_ORE blocks.
 * Returns every modified tile so the caller can persist deltas, recompute lighting, and refresh chunks.
 */
export function carveMeteorCrater(
  world: MeteorWorldWriter,
  centerX: number,
  surfaceY: number
): MeteorCraterResult {
  const modifiedTiles: MeteorTileChange[] = [];
  let oreCount = 0;
  let minX = centerX;
  let maxX = centerX;
  let minY = surfaceY;
  let maxY = surfaceY;

  const rBound = Math.ceil(METEOR_CRATER_ORE_RADIUS);

  for (let dy = -rBound; dy <= rBound; dy += 1) {
    for (let dx = -rBound; dx <= rBound; dx += 1) {
      const x = centerX + dx;
      const y = surfaceY + dy;
      if (!world.inBounds(x, y)) {
        continue;
      }

      const oldId = world.getFg(x, y);
      if (PROTECTED_STATION_AND_STRUCTURE_IDS.has(oldId)) {
        continue;
      }

      const dist = Math.hypot(dx, dy * 1.08);
      let newId: number | null = null;

      if (dist <= METEOR_CRATER_INNER_RADIUS) {
        if (oldId !== BLOCK_ID.AIR) {
          newId = BLOCK_ID.AIR;
        }
      } else if (dist <= METEOR_CRATER_ORE_RADIUS && dy >= -1) {
        // Line the crater floor & rim with glowing Meteor Ore
        if (oldId !== BLOCK_ID.AIR || dy >= 2) {
          newId = BLOCK_ID.METEOR_ORE;
        }
      }

      if (newId !== null && newId !== oldId) {
        world.setFg(x, y, newId);
        modifiedTiles.push({ x, y, oldId, newId });
        if (newId === BLOCK_ID.METEOR_ORE) {
          oreCount += 1;
        }
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    centerX,
    surfaceY,
    modifiedTiles,
    oreCount,
    minX,
    maxX,
    minY,
    maxY,
  };
}

// ============================================================================
// v3.5.0 Dynamic World Events & Invasions + Safe Meteor Crater Pure Engine
// ============================================================================

export const BLOOD_MOON_NATURAL_CHANCE = 0.15;
export const BLOOD_MOON_MIN_DAY = 2;
export const BLOOD_MOON_NIGHT_START_MINUTE = 19 * 60 + 30; // 19:30
export const BLOOD_MOON_DAWN_MINUTE = 6 * 60; // 06:00
export const BLOOD_MOON_SPAWN_RATE_MULTIPLIER = 1.6;
export const BLOOD_MOON_COPPER_MULTIPLIER = 1.5;

export const DEFAULT_INVASION_TARGET_KILLS = 24;
export const MAX_METEOR_SITES = 3;
export const DEFAULT_METEOR_CRATER_RADIUS = 7;
export const METEOR_V350_SPAWN_MIN_DISTANCE = 50;
export const METEOR_V350_NPC_MIN_DISTANCE = 25;
export const METEOR_V350_STATION_MIN_DISTANCE = 18;
export const METEOR_V350_CRATER_MIN_DISTANCE = 35;
export const METEOR_HEAD_PROXIMITY_TILES = 24;

export const BLOOD_MOON_ENEMY_IDS: readonly string[] = Object.freeze([
  'blood_slime',
  'blood_stalker',
]);

export const INVASION_ENEMY_IDS: readonly string[] = Object.freeze([
  'ember_raider',
  'frost_lancer',
  'storm_acolyte',
]);

export function createDefaultWorldEventState(): WorldEventState {
  return {
    activeEvent: 'none',
    invasionKills: 0,
    invasionTargetKills: DEFAULT_INVASION_TARGET_KILLS,
    bloodMoonsSurvived: 0,
    invasionsDefeated: 0,
    meteorSites: [],
  };
}

export function normalizeWorldEventState(
  raw: Partial<WorldEventState> | null | undefined
): WorldEventState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultWorldEventState();
  }
  const activeEvent =
    raw.activeEvent === 'blood_moon' || raw.activeEvent === 'elemental_invasion'
      ? raw.activeEvent
      : 'none';
  const invasionTargetKills =
    typeof raw.invasionTargetKills === 'number' && Number.isFinite(raw.invasionTargetKills)
      ? Math.max(1, Math.min(200, Math.floor(raw.invasionTargetKills)))
      : DEFAULT_INVASION_TARGET_KILLS;
  const invasionKills =
    typeof raw.invasionKills === 'number' && Number.isFinite(raw.invasionKills)
      ? Math.max(0, Math.min(invasionTargetKills, Math.floor(raw.invasionKills)))
      : 0;
  const bloodMoonsSurvived =
    typeof raw.bloodMoonsSurvived === 'number' && Number.isFinite(raw.bloodMoonsSurvived)
      ? Math.max(0, Math.floor(raw.bloodMoonsSurvived))
      : 0;
  const invasionsDefeated =
    typeof raw.invasionsDefeated === 'number' && Number.isFinite(raw.invasionsDefeated)
      ? Math.max(0, Math.floor(raw.invasionsDefeated))
      : 0;

  const meteorSites: MeteorSite[] = [];
  if (Array.isArray(raw.meteorSites)) {
    for (const site of raw.meteorSites) {
      if (meteorSites.length >= MAX_METEOR_SITES) {
        break;
      }
      if (
        site &&
        typeof site.x === 'number' &&
        Number.isFinite(site.x) &&
        typeof site.y === 'number' &&
        Number.isFinite(site.y)
      ) {
        meteorSites.push({
          x: Math.floor(site.x),
          y: Math.floor(site.y),
          radius:
            typeof site.radius === 'number' && Number.isFinite(site.radius)
              ? Math.max(4, Math.min(12, Math.floor(site.radius)))
              : DEFAULT_METEOR_CRATER_RADIUS,
          day:
            typeof site.day === 'number' && Number.isFinite(site.day)
              ? Math.max(1, Math.floor(site.day))
              : 1,
        });
      }
    }
  }

  return {
    activeEvent,
    invasionKills,
    invasionTargetKills,
    bloodMoonsSurvived,
    invasionsDefeated,
    meteorSites,
    lastBloodMoonDay:
      typeof raw.lastBloodMoonDay === 'number' && Number.isFinite(raw.lastBloodMoonDay)
        ? Math.max(1, Math.floor(raw.lastBloodMoonDay))
        : undefined,
  };
}

/**
 * Checks whether Blood Moon can trigger at night.
 * - Manual summon (`blood_moon_sigil`): allowed any night (minute >= 19:30 or < 06:00) when no event active.
 * - Natural roll: Day >= 2, no active event, hasn't already rolled today, night time, and rng < 0.15.
 */
export function canTriggerBloodMoon(
  state: WorldEventState,
  context: {
    readonly day: number;
    readonly isNight: boolean;
    readonly isManualSummon?: boolean;
    readonly rng?: () => number;
  }
): { readonly allowed: boolean; readonly reason?: string } {
  if (!context.isNight) {
    return {
      allowed: false,
      reason: 'Kanlı Mühür yalnızca gece saatlerinde kullanılabilir.',
    };
  }
  if (state.activeEvent !== 'none') {
    return {
      allowed: false,
      reason: 'Zaten aktif bir dünya olayı devam ediyor.',
    };
  }
  if (context.isManualSummon) {
    return { allowed: true };
  }
  if (context.day < BLOOD_MOON_MIN_DAY) {
    return { allowed: false, reason: 'Doğal Kanlı Ay 2. günden itibaren başlayabilir.' };
  }
  if (state.lastBloodMoonDay === context.day) {
    return { allowed: false, reason: 'Bu gece için Kanlı Ay zaten kontrol edildi.' };
  }
  const roll = (context.rng ?? Math.random)();
  if (roll >= BLOOD_MOON_NATURAL_CHANCE) {
    return { allowed: false, reason: 'Kanlı Ay şansı tutmadı.' };
  }
  return { allowed: true };
}

export function startBloodMoon(
  state: WorldEventState,
  day: number
): WorldEventState {
  return {
    ...state,
    activeEvent: 'blood_moon',
    lastBloodMoonDay: Math.max(1, Math.floor(day)),
  };
}

/**
 * Blood Moon lasts until dawn (06:00 = minuteOfDay 360).
 * Returns true if Blood Moon is active and it is now daytime (not night).
 */
export function shouldEndBloodMoonAtDawn(
  state: WorldEventState,
  minuteOfDay: number,
  isNight: boolean
): boolean {
  if (state.activeEvent !== 'blood_moon') {
    return false;
  }
  return !isNight || (minuteOfDay >= BLOOD_MOON_DAWN_MINUTE && minuteOfDay < BLOOD_MOON_NIGHT_START_MINUTE);
}

export function completeBloodMoonAtDawn(state: WorldEventState): WorldEventState {
  if (state.activeEvent !== 'blood_moon') {
    return state;
  }
  return {
    ...state,
    activeEvent: 'none',
    bloodMoonsSurvived: state.bloodMoonsSurvived + 1,
  };
}

export function startElementalInvasion(
  state: WorldEventState,
  targetKills: number = DEFAULT_INVASION_TARGET_KILLS
): WorldEventState {
  const safeTarget = Math.max(1, Math.min(200, Math.floor(targetKills)));
  return {
    ...state,
    activeEvent: 'elemental_invasion',
    invasionKills: 0,
    invasionTargetKills: safeTarget,
  };
}

export interface InvasionKillResult {
  readonly nextState: WorldEventState;
  readonly completed: boolean;
  readonly progressPct: number;
}

export function recordInvasionKill(
  state: WorldEventState,
  killsDelta: number = 1
): InvasionKillResult {
  if (state.activeEvent !== 'elemental_invasion') {
    return {
      nextState: state,
      completed: false,
      progressPct: getInvasionProgressPct(state),
    };
  }
  const safeDelta = Math.max(0, Math.floor(killsDelta));
  const nextKills = Math.min(state.invasionTargetKills, state.invasionKills + safeDelta);
  const completed = nextKills >= state.invasionTargetKills;

  if (completed) {
    const completedState: WorldEventState = {
      ...state,
      activeEvent: 'none',
      invasionKills: 0,
      invasionsDefeated: state.invasionsDefeated + 1,
    };
    return {
      nextState: completedState,
      completed: true,
      progressPct: 100,
    };
  }

  const nextState: WorldEventState = {
    ...state,
    invasionKills: nextKills,
  };
  return {
    nextState,
    completed: false,
    progressPct: getInvasionProgressPct(nextState),
  };
}

export function getInvasionProgressPct(state: WorldEventState): number {
  if (state.activeEvent !== 'elemental_invasion' || state.invasionTargetKills <= 0) {
    return 0;
  }
  return Math.max(
    0,
    Math.min(100, Math.round((state.invasionKills / state.invasionTargetKills) * 100))
  );
}

export function cancelActiveWorldEvent(state: WorldEventState): WorldEventState {
  if (state.activeEvent === 'none') {
    return state;
  }
  return {
    ...state,
    activeEvent: 'none',
    invasionKills: 0,
  };
}

export interface SafeMeteorSelectionInput {
  readonly worldWidth: number;
  readonly spawnX: number;
  readonly npcPositions: readonly TilePoint[];
  readonly protectedStationPositions: readonly TilePoint[];
  readonly existingMeteorSites: readonly MeteorSite[];
  readonly dungeonBounds?: readonly TileBoxBounds[];
  readonly preferredNearX?: number;
  readonly world?: MeteorWorldReader;
  readonly rng?: () => number;
}

/**
 * Selects a strictly safe X column for a v3.5.0 meteor strike:
 * - Never exceeds MAX_METEOR_SITES (3) per world
 * - Protects spawn (spawnX ± 50 tiles)
 * - Protects NPC homes & current positions (±25 tiles)
 * - Protects player-placed crafting stations & chests (±18 tiles)
 * - Protects existing meteor craters (±35 tiles) and dungeon bounds (±10 tiles)
 * - Avoids world edges (margin 20 tiles) and water/lava surfaces if `world` reader is provided.
 */
export function selectSafeMeteorImpactX(input: SafeMeteorSelectionInput): number | null {
  if (input.existingMeteorSites.length >= MAX_METEOR_SITES) {
    return null;
  }
  const edgeMargin = 20;
  if (input.worldWidth <= edgeMargin * 2 + 4) {
    return null;
  }

  const nearCandidates: number[] = [];
  const farCandidates: number[] = [];
  const step = input.worldWidth > 400 ? 2 : 1;

  for (let x = edgeMargin; x <= input.worldWidth - edgeMargin; x += step) {
    // 1. Spawn protection (±50 tiles)
    if (Math.abs(x - input.spawnX) < METEOR_V350_SPAWN_MIN_DISTANCE) {
      continue;
    }

    // 2. NPC homes & positions (±25 tiles)
    let unsafe = false;
    for (let i = 0; i < input.npcPositions.length; i += 1) {
      if (Math.abs(x - input.npcPositions[i].tileX) < METEOR_V350_NPC_MIN_DISTANCE) {
        unsafe = true;
        break;
      }
    }
    if (unsafe) continue;

    // 3. Player stations & chests (±18 tiles)
    for (let i = 0; i < input.protectedStationPositions.length; i += 1) {
      if (
        Math.abs(x - input.protectedStationPositions[i].tileX) <
        METEOR_V350_STATION_MIN_DISTANCE
      ) {
        unsafe = true;
        break;
      }
    }
    if (unsafe) continue;

    // 4. Existing meteor craters (±35 tiles)
    for (let i = 0; i < input.existingMeteorSites.length; i += 1) {
      if (Math.abs(x - input.existingMeteorSites[i].x) < METEOR_V350_CRATER_MIN_DISTANCE) {
        unsafe = true;
        break;
      }
    }
    if (unsafe) continue;

    // 5. Optional dungeon X-bounds + surface solidity/liquid/wall scan
    if (input.world) {
      const surfaceY = findSurfaceSolidY(input.world, x);
      if (surfaceY === null) {
        continue;
      }
      if (input.dungeonBounds) {
        for (let i = 0; i < input.dungeonBounds.length; i += 1) {
          const d = input.dungeonBounds[i];
          if (
            x >= d.x - METEOR_DUNGEON_MARGIN &&
            x <= d.x + d.width + METEOR_DUNGEON_MARGIN &&
            surfaceY >= d.y - METEOR_DUNGEON_MARGIN &&
            surfaceY <= d.y + d.height + METEOR_DUNGEON_MARGIN
          ) {
            unsafe = true;
            break;
          }
        }
        if (unsafe) continue;
      }

      // Scan crater footprint for player walls / protected blocks / liquids
      for (let dy = -6; dy <= 6 && !unsafe; dy += 1) {
        for (let dx = -8; dx <= 8; dx += 1) {
          const cx = x + dx;
          const cy = surfaceY + dy;
          if (!input.world.inBounds(cx, cy)) {
            unsafe = true;
            break;
          }
          const fg = input.world.getFg(cx, cy);
          const bg = input.world.getBg(cx, cy);
          if (bg > 0 && (dy < 0 || fg === BLOCK_ID.AIR)) {
            unsafe = true;
            break;
          }
          if (PROTECTED_STATION_AND_STRUCTURE_IDS.has(fg)) {
            unsafe = true;
            break;
          }
          if (dy <= 1 && (fg === BLOCK_ID.WATER || fg === BLOCK_ID.LAVA)) {
            unsafe = true;
            break;
          }
        }
      }
      if (unsafe) continue;
    }

    if (typeof input.preferredNearX === 'number') {
      const dist = Math.abs(x - input.preferredNearX);
      if (dist >= 40 && dist <= 180) {
        nearCandidates.push(x);
        continue;
      }
    }
    farCandidates.push(x);
  }

  const pool = nearCandidates.length > 0 ? nearCandidates : farCandidates;
  if (pool.length === 0) {
    return null;
  }

  const rng = input.rng ?? Math.random;
  const idx = Math.min(
    pool.length - 1,
    Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length)
  );
  return pool[idx];
}

export interface V350MeteorImpactResult extends MeteorCraterResult {
  readonly radius: number;
  readonly volcanicCount: number;
}

/**
 * Carves a safe v3.5.0 surface meteor crater of given radius (default 7):
 * - Shallow semi-circular air hollow inside (`dist <= radius * 0.56`)
 * - Glowing `BLOCK_ID.METEOR_ORE_BLOCK` rim & floor lining (`radius * 0.56 < dist <= radius * 0.86`)
 * - Warm volcanic scorched stone outer crust (`radius * 0.86 < dist <= radius`)
 * - Never overwrites Bedrock or protected crafting stations/chests.
 */
export function applyMeteorImpactToWorld(
  world: MeteorWorldWriter,
  impactX: number,
  surfaceY: number,
  radius: number = DEFAULT_METEOR_CRATER_RADIUS
): V350MeteorImpactResult {
  const safeRadius = Math.max(4, Math.min(10, Math.round(radius)));
  const innerAirRadius = safeRadius * 0.56;
  const oreShellRadius = safeRadius * 0.84;

  const modifiedTiles: MeteorTileChange[] = [];
  let oreCount = 0;
  let volcanicCount = 0;
  let minX = impactX;
  let maxX = impactX;
  let minY = surfaceY;
  let maxY = surfaceY;

  for (let dy = -safeRadius; dy <= safeRadius; dy += 1) {
    for (let dx = -safeRadius; dx <= safeRadius; dx += 1) {
      const x = impactX + dx;
      const y = surfaceY + dy;
      if (!world.inBounds(x, y)) {
        continue;
      }

      const oldId = world.getFg(x, y);
      if (PROTECTED_STATION_AND_STRUCTURE_IDS.has(oldId)) {
        continue;
      }

      // Shallow basin profile: slightly compressed vertically
      const dist = Math.hypot(dx, dy * 1.15);
      let newId: number | null = null;

      if (dist <= innerAirRadius) {
        if (oldId !== BLOCK_ID.AIR) {
          newId = BLOCK_ID.AIR;
        }
      } else if (dist <= oreShellRadius && dy >= -1) {
        if (oldId !== BLOCK_ID.AIR || dy >= 2) {
          newId = BLOCK_ID.METEOR_ORE_BLOCK;
        }
      } else if (dist <= safeRadius && dy >= 0 && oldId !== BLOCK_ID.AIR) {
        // Scorch surrounding terrain into warm volcanic rock rim
        newId = BLOCK_ID.VOLCANIC_ROCK;
      }

      if (newId !== null && newId !== oldId) {
        world.setFg(x, y, newId);
        modifiedTiles.push({ x, y, oldId, newId });
        if (newId === BLOCK_ID.METEOR_ORE_BLOCK) {
          oreCount += 1;
        } else if (newId === BLOCK_ID.VOLCANIC_ROCK) {
          volcanicCount += 1;
        }
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    centerX: impactX,
    surfaceY,
    radius: safeRadius,
    modifiedTiles,
    oreCount,
    volcanicCount,
    minX,
    maxX,
    minY,
    maxY,
  };
}

export function findSurfaceSolidYForMeteor(world: MeteorWorldReader, x: number): number | null {
  return findSurfaceSolidY(world, x);
}

export function isNearMeteorSite(
  playerTileX: number,
  meteorSites: readonly MeteorSite[],
  proximityTiles: number = METEOR_HEAD_PROXIMITY_TILES
): MeteorSite | null {
  for (let i = 0; i < meteorSites.length; i += 1) {
    if (Math.abs(playerTileX - meteorSites[i].x) <= proximityTiles) {
      return meteorSites[i];
    }
  }
  return null;
}

