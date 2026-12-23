import assert from 'node:assert/strict';
import test from 'node:test';
import { getItemById } from '../data/ItemRegistry';
import { getSpellById } from '../data/SpellRegistry';
import type { InventorySlot } from '../data/types';
import { getEquipmentSocketCount, getReforgeIngotIdForItem } from './itemQualityLogic';
import {
  applyCatalystToSpellCast,
  buildActiveCatalystHudSummary,
  buildActiveGrimoireHudSummary,
  CATALYST_MAX_COOLDOWN_REDUCTION,
  CATALYST_MAX_MANA_REDUCTION,
  resolveActiveCatalystProfile,
  resolveGrimoireCastSpec,
} from './magicGearLogic';
import { SpellSystem } from './SpellSystem';

function makeSlot(
  itemId: string,
  overrides: Partial<InventorySlot> = {}
): InventorySlot {
  return {
    itemId,
    count: 1,
    rarity: overrides.rarity ?? 'common',
    upgradeLevel: overrides.upgradeLevel ?? 0,
    ...overrides,
  };
}

test('v3.0.0 all Staves are Spell Catalysts and all 9 Grimoires have valid boundSpellId', () => {
  const staffIds = [
    'apprentice_staff',
    'fire_catalyst_staff',
    'ancient_crystal_staff',
    'frost_lord_scepter',
    'thunder_staff',
  ];
  for (const id of staffIds) {
    const def = getItemById(id);
    assert.ok(def, `Missing staff ${id}`);
    assert.equal(def.magicRole, 'catalyst', `${id} must have magicRole='catalyst'`);
    assert.ok(def.catalystProfile, `${id} must define catalystProfile`);
  }

  const grimoireIds = [
    'tidal_grimoire',
    'grimoire_fire',
    'grimoire_water',
    'grimoire_earth',
    'grimoire_air',
    'grimoire_frost',
    'grimoire_lightning',
    'grimoire_meteor',
    'grimoire_tempest',
  ];
  for (const id of grimoireIds) {
    const def = getItemById(id);
    assert.ok(def, `Missing grimoire ${id}`);
    assert.equal(def.magicRole, 'grimoire', `${id} must have magicRole='grimoire'`);
    assert.ok(def.grimoireProfile, `${id} must define grimoireProfile`);
    const bound = getSpellById(def.grimoireProfile.boundSpellId);
    assert.ok(bound, `${id} boundSpellId '${def.grimoireProfile.boundSpellId}' must exist`);
  }
});

test('Catalyst profile scales with v2.9.0 quality, +1..+5 upgrades, gem sockets, and enforces 35% mana / 30% cooldown caps', () => {
  const fireStaff = getItemById('fire_catalyst_staff');
  const ancientStaff = getItemById('ancient_crystal_staff');
  assert.ok(fireStaff && ancientStaff);

  // Legacy pre-v2.9.0 slot (no quality field) stays 1.00x baseline
  const legacyFire = resolveActiveCatalystProfile(makeSlot('fire_catalyst_staff', { rarity: 'rare' }), fireStaff);
  assert.ok(legacyFire);
  assert.equal(legacyFire.qualityMultiplier, 1);
  assert.equal(legacyFire.elementSpellDamageBonus, 0.18);
  assert.equal(legacyFire.allSpellDamageBonus, 0.06);
  assert.equal(legacyFire.manaCostReduction, 0.1);
  assert.equal(legacyFire.cooldownReduction, 0.06);

  // Legendary +5 Ancient Staff with Fire Ruby socket scales up and respects caps cleanly
  const maxedAncient = resolveActiveCatalystProfile(
    makeSlot('ancient_crystal_staff', {
      rarity: 'legendary',
      rolledRarity: 'legendary',
      upgradeLevel: 5,
      socketedGems: ['fire_ruby', 'water_sapphire'],
    }),
    ancientStaff
  );
  assert.ok(maxedAncient);
  assert.equal(maxedAncient.qualityMultiplier, 1.45);
  assert.ok(maxedAncient.allSpellDamageBonus > 0.3, 'Legendary +5 + gems must boost allSpellDamageBonus');
  assert.ok(maxedAncient.manaCostReduction <= CATALYST_MAX_MANA_REDUCTION);
  assert.ok(maxedAncient.cooldownReduction <= CATALYST_MAX_COOLDOWN_REDUCTION);
  assert.equal(getEquipmentSocketCount(ancientStaff, 'legendary'), 4);
});

test('applyCatalystToSpellCast applies matching element bonus without double-counting and respects min 1 mana', () => {
  const fireStaff = getItemById('fire_catalyst_staff');
  const fireball = getSpellById('fireball');
  const windBlade = getSpellById('wind_blade');
  assert.ok(fireStaff && fireball && windBlade);

  const resolved = resolveActiveCatalystProfile(
    makeSlot('fire_catalyst_staff', { rarity: 'rare', rolledRarity: 'rare' }),
    fireStaff
  );
  assert.ok(resolved);

  const fireCast = applyCatalystToSpellCast(fireball, resolved);
  const windCast = applyCatalystToSpellCast(windBlade, resolved);

  assert.equal(fireCast.isElementMatch, true);
  assert.equal(windCast.isElementMatch, false);
  assert.ok(
    fireCast.damageMultiplier > windCast.damageMultiplier,
    'Fire spell must gain elementSpellDamageBonus + allSpellDamageBonus while Air spell only gets allSpellDamageBonus'
  );
  assert.ok(fireCast.manaCost < fireball.manaCost, 'Catalyst must reduce mana cost');
  assert.ok(fireCast.cooldownMs < fireball.cooldownMs, 'Catalyst must reduce cooldown');
  assert.ok(fireCast.manaCost >= 1);

  // Low-mana edge case never drops below 1 mana
  const tinySpellCast = applyCatalystToSpellCast({ element: 'fire', manaCost: 1, cooldownMs: 100 }, resolved);
  assert.equal(tinySpellCast.manaCost, 1);
  assert.equal(tinySpellCast.cooldownMs, 150);
});

test('Grimoire casts locked spells via SpellSystem.tryCastGrimoire independently of Q/E/R/F slots and tracks per-item cooldowns', () => {
  const spells = new SpellSystem();
  // Confirm ice_shard and chain_lightning are LOCKED at fresh start
  assert.equal(spells.isSpellUnlocked('ice_shard'), false);
  assert.equal(spells.isSpellUnlocked('chain_lightning'), false);

  const frostGrimoireDef = getItemById('grimoire_frost');
  const lightningGrimoireDef = getItemById('grimoire_lightning');
  const iceShard = getSpellById('ice_shard');
  const chainLightning = getSpellById('chain_lightning');
  assert.ok(frostGrimoireDef && lightningGrimoireDef && iceShard && chainLightning);

  const frostSlot = makeSlot('grimoire_frost', { rarity: 'epic', rolledRarity: 'epic', upgradeLevel: 2 });
  const lightningSlot = makeSlot('grimoire_lightning', { rarity: 'rare', rolledRarity: 'rare' });

  const frostSpec = resolveGrimoireCastSpec(frostSlot, frostGrimoireDef, iceShard);
  const lightningSpec = resolveGrimoireCastSpec(lightningSlot, lightningGrimoireDef, chainLightning);
  assert.ok(frostSpec && lightningSpec);
  assert.ok(frostSpec.damageMultiplier > 1.3, 'Epic +2 Grimoire must scale damage multiplier');

  // Insufficient mana fails cleanly
  const lowMana = spells.tryCastGrimoire(frostSpec, frostSpec.manaCost - 1, false);
  assert.equal(lowMana.ok, false);
  assert.equal(lowMana.reason, 'insufficient_mana');

  // Casting locked ice_shard via Grimoire SUCCEEDS without unlocking or touching Q/E/R/F
  const castFrost = spells.tryCastGrimoire(frostSpec, 100, false);
  assert.equal(castFrost.ok, true);
  assert.equal(castFrost.spell?.id, 'ice_shard');
  assert.equal(spells.isSpellUnlocked('ice_shard'), false, 'Grimoire cast must not permanently unlock spell');
  assert.equal(spells.getSlotViews()[0]?.cooldownRemainingMs, 0, 'Q slot cooldown stays untouched');
  assert.ok(spells.getGrimoireCooldownRemainingMs('grimoire_frost') > 0);
  assert.equal(spells.hasActiveTimers(), true);

  // Immediately re-casting grimoire_frost is blocked by its own cooldown
  const retryFrost = spells.tryCastGrimoire(frostSpec, 100, false);
  assert.equal(retryFrost.ok, false);
  assert.equal(retryFrost.reason, 'on_cooldown');

  // Meanwhile, switching to grimoire_lightning casts independently!
  const castLightning = spells.tryCastGrimoire(lightningSpec, 100, false);
  assert.equal(castLightning.ok, true);
  assert.equal(castLightning.spell?.id, 'chain_lightning');

  // Stepping timers clears both Grimoire cooldowns cleanly
  spells.update(10_000);
  assert.equal(spells.getGrimoireCooldownRemainingMs('grimoire_frost'), 0);
  assert.equal(spells.getGrimoireCooldownRemainingMs('grimoire_lightning'), 0);
});

test('SpellSystem.tryCastSlot applies active Catalyst mana/cooldown discount & HUD summary helpers build compact views', () => {
  const spells = new SpellSystem();
  const ancientDef = getItemById('ancient_crystal_staff');
  const fireGrimoireDef = getItemById('grimoire_fire');
  const fireball = getSpellById('fireball');
  assert.ok(ancientDef && fireGrimoireDef && fireball);

  const staffSlot = makeSlot('ancient_crystal_staff', { rarity: 'epic', rolledRarity: 'epic' });
  const catalyst = resolveActiveCatalystProfile(staffSlot, ancientDef);
  assert.ok(catalyst);

  const views = spells.getSlotViews(catalyst);
  assert.ok((views[0]?.effectiveManaCost ?? 99) < fireball.manaCost);
  assert.ok((views[0]?.catalystBoostPct ?? 0) > 0);

  const attempt = spells.tryCastSlot(0, 100, false, catalyst);
  assert.equal(attempt.ok, true);
  assert.ok((attempt.effectiveManaCost ?? 99) < fireball.manaCost);
  assert.ok((attempt.effectiveCooldownMs ?? 9999) < fireball.cooldownMs);
  assert.ok((attempt.damageMultiplier ?? 1) > 1.2);

  const catHud = buildActiveCatalystHudSummary(staffSlot, ancientDef);
  assert.ok(catHud && catHud.allSpellDamageBonusPct > 0 && catHud.manaCostReductionPct > 0);

  const grimHud = buildActiveGrimoireHudSummary(
    makeSlot('grimoire_fire', { rarity: 'uncommon', rolledRarity: 'uncommon' }),
    fireGrimoireDef,
    fireball,
    1200
  );
  assert.ok(grimHud && grimHud.boundSpellId === 'fireball' && grimHud.cooldownRemainingMs === 1200);

  // Reforge ingot resolution for all v3.0.0 magic gear
  assert.equal(getReforgeIngotIdForItem(fireGrimoireDef), 'fire_iron_ingot');
  assert.equal(getReforgeIngotIdForItem(getItemById('grimoire_water')!), 'water_silver_ingot');
  assert.equal(getReforgeIngotIdForItem(getItemById('grimoire_frost')!), 'frost_iron_ingot');
  assert.equal(getReforgeIngotIdForItem(getItemById('grimoire_lightning')!), 'volt_ingot');
  assert.equal(getReforgeIngotIdForItem(getItemById('grimoire_meteor')!), 'meteor_ingot');
  assert.equal(getReforgeIngotIdForItem(getItemById('grimoire_tempest')!), 'volt_ingot');
});
