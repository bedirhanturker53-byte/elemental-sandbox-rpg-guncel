import {
  ACTIVE_SPELL_SLOT_COUNT,
  DEFAULT_ACTIVE_SPELL_IDS,
  STARTER_UNLOCKED_SPELL_IDS,
  getAllSpells,
  getSpellById,
  normalizeActiveSpellSlots,
  normalizeUnlockedSpellIds,
} from '../data/SpellRegistry';
import type {
  ActiveSpellSlotView,
  ElementResistances,
  SpellData,
  SpellUnlockCondition,
} from '../data/types';
import type { CharacterStatsSystem } from './CharacterStatsSystem';
import {
  applyCatalystToSpellCast,
  type ResolvedCatalystProfile,
  type ResolvedGrimoireCastSpec,
} from './magicGearLogic';

export const COMBAT_REGEN_DELAY_MS = 4000;
export const COMBAT_MANA_REGEN_MULTIPLIER = 0.35;
export const OUT_OF_COMBAT_BASE_MANA_REGEN = 6;
export const OUT_OF_COMBAT_INT_MANA_REGEN = 0.4;

export const HEALTH_POTION_HEAL = 50;
export const MANA_POTION_RESTORE = 45;
export const FIRE_RESIST_POTION_BONUS = 0.5;
export const FIRE_RESIST_POTION_DURATION_MS = 30000;

export type SpellCastFailureReason =
  | 'invalid_slot'
  | 'empty_slot'
  | 'on_cooldown'
  | 'insufficient_mana'
  | 'stunned';

export interface SpellCastAttemptResult {
  readonly ok: boolean;
  readonly slotIndex: number;
  readonly spell: SpellData | null;
  readonly effectiveManaCost?: number;
  readonly effectiveCooldownMs?: number;
  readonly cooldownRemainingMs?: number;
  readonly damageMultiplier?: number;
  readonly catalystBoostPct?: number;
  readonly reason?: SpellCastFailureReason;
}

export interface SpellKeyEventLike {
  readonly code: string;
  readonly key?: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
}

const DEFAULT_SPELL_KEY_FALLBACK: Readonly<Record<string, string>> = {
  KeyQ: 'q',
  KeyE: 'e',
  KeyR: 'r',
  KeyF: 'f',
};

/**
 * Resolves which active spell slot (0..3) a keyboard event targets.
 * Matches physical `event.code` first, then falls back to logical lowercase `event.key`
 * for default Q/E/R/F bindings (supporting Turkish-F / alternate keyboard layouts),
 * while ignoring Ctrl/Alt/Meta system shortcuts.
 */
export function resolveSpellSlotFromKeyEvent(
  event: SpellKeyEventLike,
  spellKeyCodes: readonly string[]
): number {
  if (event.ctrlKey || event.altKey || event.metaKey) {
    return -1;
  }
  const directIdx = spellKeyCodes.indexOf(event.code);
  if (directIdx !== -1) {
    return directIdx;
  }
  const normalizedKey = (event.key ?? '').toLowerCase();
  if (!normalizedKey) {
    return -1;
  }
  for (let i = 0; i < spellKeyCodes.length; i += 1) {
    const fallbackKey = DEFAULT_SPELL_KEY_FALLBACK[spellKeyCodes[i]];
    if (fallbackKey && normalizedKey === fallbackKey) {
      return i;
    }
  }
  return -1;
}

export interface GrimoireCastAttemptResult {
  readonly ok: boolean;
  readonly itemId: string;
  readonly spell: SpellData | null;
  readonly effectiveManaCost: number;
  readonly effectiveCooldownMs: number;
  readonly damageMultiplier: number;
  readonly cooldownRemainingMs: number;
  readonly reason?: 'invalid_grimoire' | 'on_cooldown' | 'insufficient_mana' | 'stunned';
}

export interface SpellEquipResult {
  readonly ok: boolean;
  readonly slotIndex: number;
  readonly spellId: string;
  readonly swappedWithSlot: number | null;
  readonly reason?: 'invalid_slot' | 'unknown_spell' | 'locked';
}

export interface SpellUnlockEvaluationContext {
  readonly level?: number;
  readonly ownedItemIds?: ReadonlySet<string> | readonly string[];
  readonly defeatedBossIds?: ReadonlySet<string> | readonly string[];
  readonly worldFlags?: Readonly<Record<string, boolean | number | string>>;
  readonly discoveredBiomes?: ReadonlySet<string> | readonly string[];
}

export interface PotionConsumeResult {
  readonly consumed: boolean;
  readonly itemId: string;
  readonly label: string;
  readonly colorHex: string;
  readonly hpRestored: number;
  readonly manaRestored: number;
  readonly fireResistAppliedMs: number;
}

export function computeOutOfCombatManaRegen(intelligence: number): number {
  const safeInt = Number.isFinite(intelligence) ? Math.max(0, intelligence) : 0;
  return Number(
    (OUT_OF_COMBAT_BASE_MANA_REGEN + safeInt * OUT_OF_COMBAT_INT_MANA_REGEN).toFixed(2)
  );
}

export function computeEffectiveManaRegen(intelligence: number, inCombat: boolean): number {
  const base = computeOutOfCombatManaRegen(intelligence);
  if (!inCombat) {
    return base;
  }
  return Number((base * COMBAT_MANA_REGEN_MULTIPLIER).toFixed(2));
}

export function isSupportedPotionItemId(itemId: string): boolean {
  return (
    itemId === 'health_potion' ||
    itemId === 'mana_potion' ||
    itemId === 'fire_resist_potion'
  );
}

function hasAnyInSetOrList(
  haystack: ReadonlySet<string> | readonly string[] | undefined,
  needles: readonly string[] | undefined
): boolean {
  if (!haystack || !needles || needles.length === 0) {
    return false;
  }
  if (haystack instanceof Set) {
    for (const needle of needles) {
      if (haystack.has(needle)) {
        return true;
      }
    }
    return false;
  }
  const list = haystack as readonly string[];
  for (const needle of needles) {
    if (list.includes(needle)) {
      return true;
    }
  }
  return false;
}

export function isSpellUnlockConditionMet(
  condition: SpellUnlockCondition | undefined,
  context: SpellUnlockEvaluationContext
): boolean {
  if (!condition) {
    return false;
  }
  if (condition.starter) {
    return true;
  }
  if (
    typeof condition.minLevel === 'number' &&
    typeof context.level === 'number' &&
    context.level >= condition.minLevel
  ) {
    return true;
  }
  if (hasAnyInSetOrList(context.ownedItemIds, condition.anyItemIds)) {
    return true;
  }
  if (hasAnyInSetOrList(context.defeatedBossIds, condition.anyDefeatedBossIds)) {
    return true;
  }
  if (context.worldFlags && condition.anyWorldFlags) {
    for (const flag of condition.anyWorldFlags) {
      if (Boolean(context.worldFlags[flag])) {
        return true;
      }
    }
  }
  if (hasAnyInSetOrList(context.discoveredBiomes, condition.anyDiscoveredBiomes)) {
    return true;
  }
  if (condition.requiredDiscoveredBiomeAndFlag) {
    const req = condition.requiredDiscoveredBiomeAndFlag;
    const hasBiome = hasAnyInSetOrList(context.discoveredBiomes, [req.biomeId]);
    const hasFlag = Boolean(context.worldFlags && context.worldFlags[req.flag]);
    if (hasBiome && hasFlag) {
      return true;
    }
  }
  return false;
}

/**
 * Manages the 16-spell Elemental Spellbook (v1.3.0), 4 active swappable slots (Q/E/R/F),
 * per-slot cooldowns, combat-slowed mana regeneration state, and temporary Fire Resist potion buff.
 */
export class SpellSystem {
  private activeSpellIds: Array<string | null> = [...DEFAULT_ACTIVE_SPELL_IDS];
  private unlockedSpellIds: Set<string> = new Set(STARTER_UNLOCKED_SPELL_IDS);
  private cooldownRemainingMs: number[] = [0, 0, 0, 0];
  private readonly grimoireCooldowns = new Map<string, number>();
  private combatRemainingMs = 0;
  private fireResistRemainingMs = 0;

  public getActiveSpellIds(): Array<string | null> {
    return [...this.activeSpellIds];
  }

  public isSpellUnlocked(spellId: string): boolean {
    return this.unlockedSpellIds.has(spellId);
  }

  public getUnlockedSpellIds(): string[] {
    return getAllSpells()
      .filter((spell) => this.unlockedSpellIds.has(spell.id))
      .map((spell) => spell.id);
  }

  public getUnlockedSpellCount(): number {
    return this.unlockedSpellIds.size;
  }

  public unlockSpell(spellId: string): boolean {
    if (!getSpellById(spellId) || this.unlockedSpellIds.has(spellId)) {
      return false;
    }
    this.unlockedSpellIds.add(spellId);
    return true;
  }

  public unlockAllSpells(): SpellData[] {
    const newlyUnlocked: SpellData[] = [];
    for (const spell of getAllSpells()) {
      if (!this.unlockedSpellIds.has(spell.id)) {
        this.unlockedSpellIds.add(spell.id);
        newlyUnlocked.push(spell);
      }
    }
    return newlyUnlocked;
  }

  public syncUnlocksFromContext(context: SpellUnlockEvaluationContext): SpellData[] {
    const newlyUnlocked: SpellData[] = [];
    for (const spell of getAllSpells()) {
      if (this.unlockedSpellIds.has(spell.id)) {
        continue;
      }
      if (isSpellUnlockConditionMet(spell.unlockCondition, context)) {
        this.unlockedSpellIds.add(spell.id);
        newlyUnlocked.push(spell);
      }
    }
    return newlyUnlocked;
  }

  public equipSpellToSlot(slotIndex: number, spellId: string): SpellEquipResult {
    if (slotIndex < 0 || slotIndex >= ACTIVE_SPELL_SLOT_COUNT) {
      return {
        ok: false,
        slotIndex,
        spellId,
        swappedWithSlot: null,
        reason: 'invalid_slot',
      };
    }
    if (!getSpellById(spellId)) {
      return {
        ok: false,
        slotIndex,
        spellId,
        swappedWithSlot: null,
        reason: 'unknown_spell',
      };
    }
    if (!this.unlockedSpellIds.has(spellId)) {
      return {
        ok: false,
        slotIndex,
        spellId,
        swappedWithSlot: null,
        reason: 'locked',
      };
    }

    const existingIndex = this.activeSpellIds.indexOf(spellId);
    if (existingIndex === slotIndex) {
      return {
        ok: true,
        slotIndex,
        spellId,
        swappedWithSlot: null,
      };
    }

    if (existingIndex !== -1) {
      const displacedSpell = this.activeSpellIds[slotIndex];
      const displacedCooldown = this.cooldownRemainingMs[slotIndex];
      this.activeSpellIds[slotIndex] = spellId;
      this.activeSpellIds[existingIndex] = displacedSpell;
      this.cooldownRemainingMs[slotIndex] = this.cooldownRemainingMs[existingIndex];
      this.cooldownRemainingMs[existingIndex] = displacedCooldown;
      return {
        ok: true,
        slotIndex,
        spellId,
        swappedWithSlot: existingIndex,
      };
    }

    this.activeSpellIds[slotIndex] = spellId;
    this.cooldownRemainingMs[slotIndex] = 0;
    return {
      ok: true,
      slotIndex,
      spellId,
      swappedWithSlot: null,
    };
  }

  public setSpellSlot(slotIndex: number, spellId: string | null): boolean {
    if (slotIndex < 0 || slotIndex >= ACTIVE_SPELL_SLOT_COUNT) {
      return false;
    }
    if (spellId !== null && !getSpellById(spellId)) {
      return false;
    }
    if (spellId !== null) {
      this.unlockedSpellIds.add(spellId);
    }
    this.activeSpellIds[slotIndex] = spellId;
    this.cooldownRemainingMs[slotIndex] = 0;
    return true;
  }

  public restoreActiveSpells(raw: ReadonlyArray<string | null> | undefined): void {
    this.activeSpellIds = normalizeActiveSpellSlots(raw);
    for (const id of this.activeSpellIds) {
      if (id && getSpellById(id)) {
        this.unlockedSpellIds.add(id);
      }
    }
    this.cooldownRemainingMs = [0, 0, 0, 0];
  }

  public restoreUnlockedSpells(raw: readonly string[] | undefined): void {
    const normalized = normalizeUnlockedSpellIds(raw, this.activeSpellIds);
    this.unlockedSpellIds = new Set(normalized);
  }

  public reset(): void {
    this.activeSpellIds = [...DEFAULT_ACTIVE_SPELL_IDS];
    this.unlockedSpellIds = new Set(STARTER_UNLOCKED_SPELL_IDS);
    this.cooldownRemainingMs = [0, 0, 0, 0];
    this.grimoireCooldowns.clear();
    this.combatRemainingMs = 0;
    this.fireResistRemainingMs = 0;
  }

  public resetCooldowns(): void {
    for (let i = 0; i < ACTIVE_SPELL_SLOT_COUNT; i += 1) {
      this.cooldownRemainingMs[i] = 0;
    }
    this.grimoireCooldowns.clear();
  }

  public getGrimoireCooldownRemainingMs(itemId: string): number {
    return Math.max(0, Math.round(this.grimoireCooldowns.get(itemId) ?? 0));
  }

  public notifyCombatActivity(): void {
    this.combatRemainingMs = COMBAT_REGEN_DELAY_MS;
  }

  public isInCombat(): boolean {
    return this.combatRemainingMs > 0;
  }

  public getCombatRemainingMs(): number {
    return Math.round(this.combatRemainingMs);
  }

  public getCurrentManaRegenPerSec(intelligence: number): number {
    return computeEffectiveManaRegen(intelligence, this.isInCombat());
  }

  public activateFireResistBuff(durationMs: number = FIRE_RESIST_POTION_DURATION_MS): void {
    const safeDuration = Math.max(0, Math.round(durationMs));
    this.fireResistRemainingMs = Math.max(this.fireResistRemainingMs, safeDuration);
  }

  public getFireResistRemainingMs(): number {
    return Math.round(this.fireResistRemainingMs);
  }

  public getPlayerResistances(
    equipmentResistances?: ElementResistances
  ): ElementResistances {
    const merged: Record<string, number> = {};
    if (equipmentResistances) {
      for (const [el, val] of Object.entries(equipmentResistances)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          merged[el] = val;
        }
      }
    }
    if (this.fireResistRemainingMs > 0) {
      merged.fire = Number(((merged.fire ?? 0) + FIRE_RESIST_POTION_BONUS).toFixed(4));
    }
    return merged as ElementResistances;
  }

  public update(dtMs: number): void {
    const safeDt = Math.max(0, dtMs);
    if (safeDt <= 0) {
      return;
    }

    for (let i = 0; i < ACTIVE_SPELL_SLOT_COUNT; i += 1) {
      if (this.cooldownRemainingMs[i] > 0) {
        this.cooldownRemainingMs[i] = Math.max(0, this.cooldownRemainingMs[i] - safeDt);
      }
    }

    if (this.grimoireCooldowns.size > 0) {
      for (const [itemId, remaining] of this.grimoireCooldowns.entries()) {
        const next = remaining - safeDt;
        if (next <= 0) {
          this.grimoireCooldowns.delete(itemId);
        } else {
          this.grimoireCooldowns.set(itemId, next);
        }
      }
    }

    if (this.combatRemainingMs > 0) {
      this.combatRemainingMs = Math.max(0, this.combatRemainingMs - safeDt);
    }

    if (this.fireResistRemainingMs > 0) {
      this.fireResistRemainingMs = Math.max(0, this.fireResistRemainingMs - safeDt);
    }
  }

  public tryCastSlot(
    slotIndex: number,
    currentMana: number,
    isStunned: boolean = false,
    catalystProfile?: ResolvedCatalystProfile | null,
    manaCostReductionRatio: number = 0
  ): SpellCastAttemptResult {
    if (slotIndex < 0 || slotIndex >= ACTIVE_SPELL_SLOT_COUNT) {
      return { ok: false, slotIndex, spell: null, reason: 'invalid_slot' };
    }

    if (isStunned) {
      return { ok: false, slotIndex, spell: null, reason: 'stunned' };
    }

    const spellId = this.activeSpellIds[slotIndex];
    if (!spellId) {
      return { ok: false, slotIndex, spell: null, reason: 'empty_slot' };
    }

    const spell = getSpellById(spellId);
    if (!spell) {
      return { ok: false, slotIndex, spell: null, reason: 'empty_slot' };
    }

    const applied = applyCatalystToSpellCast(spell, catalystProfile);
    const safeReduction = Math.max(0, Math.min(0.5, manaCostReductionRatio));
    const effectiveManaCost =
      applied.manaCost > 0
        ? Math.max(1, Math.round(applied.manaCost * (1 - safeReduction)))
        : 0;

    if (this.cooldownRemainingMs[slotIndex] > 0) {
      return {
        ok: false,
        slotIndex,
        spell,
        effectiveManaCost,
        effectiveCooldownMs: applied.cooldownMs,
        cooldownRemainingMs: Math.round(this.cooldownRemainingMs[slotIndex]),
        damageMultiplier: applied.damageMultiplier,
        catalystBoostPct: applied.boostPct,
        reason: 'on_cooldown',
      };
    }

    if (currentMana < effectiveManaCost) {
      return {
        ok: false,
        slotIndex,
        spell,
        effectiveManaCost,
        effectiveCooldownMs: applied.cooldownMs,
        cooldownRemainingMs: 0,
        damageMultiplier: applied.damageMultiplier,
        catalystBoostPct: applied.boostPct,
        reason: 'insufficient_mana',
      };
    }

    this.cooldownRemainingMs[slotIndex] = applied.cooldownMs;
    this.notifyCombatActivity();

    return {
      ok: true,
      slotIndex,
      spell,
      effectiveManaCost,
      effectiveCooldownMs: applied.cooldownMs,
      cooldownRemainingMs: applied.cooldownMs,
      damageMultiplier: applied.damageMultiplier,
      catalystBoostPct: applied.boostPct,
    };
  }

  /**
   * Casts a Grimoire's bound spell independently of Q/E/R/F slots and spellbook unlock state.
   * Tracks per-itemId cooldowns so switching between Grimoires works cleanly without touching Q/E/R/F.
   */
  public tryCastGrimoire(
    spec: ResolvedGrimoireCastSpec,
    currentMana: number,
    isStunned: boolean = false,
    manaCostReductionRatio: number = 0
  ): GrimoireCastAttemptResult {
    const safeReduction = Math.max(0, Math.min(0.5, manaCostReductionRatio));
    const effectiveManaCost =
      spec.manaCost > 0 ? Math.max(1, Math.round(spec.manaCost * (1 - safeReduction))) : 0;
    const spell = getSpellById(spec.spellId) ?? null;
    if (!spell) {
      return {
        ok: false,
        itemId: spec.itemId,
        spell: null,
        effectiveManaCost,
        effectiveCooldownMs: spec.cooldownMs,
        damageMultiplier: spec.damageMultiplier,
        cooldownRemainingMs: 0,
        reason: 'invalid_grimoire',
      };
    }

    const remainingMs = this.getGrimoireCooldownRemainingMs(spec.itemId);
    if (isStunned) {
      return {
        ok: false,
        itemId: spec.itemId,
        spell,
        effectiveManaCost,
        effectiveCooldownMs: spec.cooldownMs,
        damageMultiplier: spec.damageMultiplier,
        cooldownRemainingMs: remainingMs,
        reason: 'stunned',
      };
    }

    if (remainingMs > 0) {
      return {
        ok: false,
        itemId: spec.itemId,
        spell,
        effectiveManaCost,
        effectiveCooldownMs: spec.cooldownMs,
        damageMultiplier: spec.damageMultiplier,
        cooldownRemainingMs: remainingMs,
        reason: 'on_cooldown',
      };
    }

    if (currentMana < effectiveManaCost) {
      return {
        ok: false,
        itemId: spec.itemId,
        spell,
        effectiveManaCost,
        effectiveCooldownMs: spec.cooldownMs,
        damageMultiplier: spec.damageMultiplier,
        cooldownRemainingMs: 0,
        reason: 'insufficient_mana',
      };
    }

    this.grimoireCooldowns.set(spec.itemId, spec.cooldownMs);
    this.notifyCombatActivity();

    return {
      ok: true,
      itemId: spec.itemId,
      spell,
      effectiveManaCost,
      effectiveCooldownMs: spec.cooldownMs,
      damageMultiplier: spec.damageMultiplier,
      cooldownRemainingMs: spec.cooldownMs,
    };
  }

  public applyPotionEffect(
    itemId: string,
    stats: CharacterStatsSystem
  ): PotionConsumeResult {
    if (itemId === 'health_potion') {
      const healed = stats.heal(HEALTH_POTION_HEAL);
      return {
        consumed: true,
        itemId,
        label: healed > 0 ? `+${healed} Can` : 'Can Dolu (+0)',
        colorHex: '#4ade80',
        hpRestored: healed,
        manaRestored: 0,
        fireResistAppliedMs: 0,
      };
    }

    if (itemId === 'mana_potion') {
      const restored = stats.restoreMana(MANA_POTION_RESTORE);
      return {
        consumed: true,
        itemId,
        label: restored > 0 ? `+${restored} Mana` : 'Mana Dolu (+0)',
        colorHex: '#60a5fa',
        hpRestored: 0,
        manaRestored: restored,
        fireResistAppliedMs: 0,
      };
    }

    if (itemId === 'fire_resist_potion') {
      this.activateFireResistBuff(FIRE_RESIST_POTION_DURATION_MS);
      return {
        consumed: true,
        itemId,
        label: '+%50 Ateş Direnci (30s)',
        colorHex: '#fb923c',
        hpRestored: 0,
        manaRestored: 0,
        fireResistAppliedMs: FIRE_RESIST_POTION_DURATION_MS,
      };
    }

    return {
      consumed: false,
      itemId,
      label: '',
      colorHex: '#e2e8f0',
      hpRestored: 0,
      manaRestored: 0,
      fireResistAppliedMs: 0,
    };
  }

  public getSlotViews(
    catalystProfile?: ResolvedCatalystProfile | null
  ): ActiveSpellSlotView[] {
    const views: ActiveSpellSlotView[] = [];
    for (let i = 0; i < ACTIVE_SPELL_SLOT_COUNT; i += 1) {
      const spellId = this.activeSpellIds[i];
      const spell = spellId ? getSpellById(spellId) : undefined;
      const applied = spell ? applyCatalystToSpellCast(spell, catalystProfile) : null;
      views.push({
        slotIndex: i,
        spellId: spell ? spell.id : null,
        cooldownRemainingMs: Math.round(this.cooldownRemainingMs[i]),
        cooldownTotalMs: applied ? applied.cooldownMs : 0,
        effectiveManaCost: applied ? applied.manaCost : undefined,
        effectiveCooldownMs: applied ? applied.cooldownMs : undefined,
        catalystBoostPct: applied ? applied.boostPct : undefined,
      });
    }
    return views;
  }

  public hasActiveTimers(): boolean {
    if (this.combatRemainingMs > 0 || this.fireResistRemainingMs > 0) {
      return true;
    }
    if (this.grimoireCooldowns.size > 0) {
      return true;
    }
    for (let i = 0; i < ACTIVE_SPELL_SLOT_COUNT; i += 1) {
      if (this.cooldownRemainingMs[i] > 0) {
        return true;
      }
    }
    return false;
  }
}
