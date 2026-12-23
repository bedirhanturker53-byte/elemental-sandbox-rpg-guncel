import assert from 'node:assert/strict';
import test from 'node:test';
import type { InventorySlot, ItemData } from '../data/types';
import { getEnemyById } from '../data/EnemyRegistry';
import { getItemById } from '../data/ItemRegistry';
import { getSpellById } from '../data/SpellRegistry';
import {
  advanceMeleeCombo,
  createInitialMeleeComboState,
  DEFAULT_YOYO_HIT_INTERVAL_SEC,
  MELEE_COMBO_WINDOW_MS,
  MINION_POOL_CAPACITY,
  MINION_TARGET_SEARCH_RADIUS_PX,
  planMinionSummonSlot,
  resolveMaxAirborneBoomerangs,
  resolveMaxMinionSlots,
  resolvePlayerMaxMinionSlots,
  selectBestAmmoArrow,
  selectMinionTarget,
  SPECIAL_ARROW_SPECS,
  stepBoomerangMotion,
  stepYoyoMotion,
} from './combatVarietyLogic';

test('v3.4.0 3-hit melee combo progresses 1->2->3 within 0.70s window and resets after timeout', () => {
  let state = createInitialMeleeComboState();

  const hit1 = advanceMeleeCombo(state, 1000);
  assert.equal(hit1.step, 1);
  assert.equal(hit1.damageMultiplier, 1.0);
  assert.equal(hit1.reverseArc, false);
  assert.equal(hit1.isFinisher, false);
  state = hit1.nextState;

  const hit2 = advanceMeleeCombo(state, 1000 + 350);
  assert.equal(hit2.step, 2);
  assert.equal(hit2.damageMultiplier, 1.06);
  assert.equal(hit2.reverseArc, true);
  assert.equal(hit2.isFinisher, false);
  state = hit2.nextState;

  const hit3 = advanceMeleeCombo(state, 1000 + 350 + 500);
  assert.equal(hit3.step, 3);
  assert.equal(hit3.damageMultiplier, 1.28);
  assert.equal(hit3.arcWidthMultiplier, 1.25);
  assert.equal(hit3.knockbackMultiplier, 1.4);
  assert.equal(hit3.isFinisher, true);
  assert.equal(hit3.hitstopMs, 35);
  state = hit3.nextState;

  // Next hit after finisher restarts at step 1 even within window
  const hit4 = advanceMeleeCombo(state, 1000 + 350 + 500 + 300);
  assert.equal(hit4.step, 1);
  state = hit4.nextState;

  // Exceeding 700ms window resets back to step 1 instead of advancing to 2
  const timedOut = advanceMeleeCombo(state, state.lastSwingAtMs + MELEE_COMBO_WINDOW_MS + 10);
  assert.equal(timedOut.step, 1);
});

test('v3.4.0 boomerang advances outward, switches to return at max range or hit, curves to player, and respects quality airborne cap', () => {
  assert.equal(resolveMaxAirborneBoomerangs('common'), 1);
  assert.equal(resolveMaxAirborneBoomerangs('rare'), 1);
  assert.equal(resolveMaxAirborneBoomerangs('epic'), 2);
  assert.equal(resolveMaxAirborneBoomerangs('legendary'), 2);

  let motion = {
    x: 100,
    y: 100,
    vx: 320,
    vy: 0,
    traveledPx: 0,
    maxRangePx: 180,
    returnSpeedPxPerSec: 360,
    returning: false,
    spinRad: 0,
  };

  let switched = false;
  let caught = false;
  for (let i = 0; i < 80; i += 1) {
    const res = stepBoomerangMotion(motion, 100, 100, 0.03);
    motion = res.next;
    if (res.justSwitchedToReturn) {
      switched = true;
    }
    if (res.caughtByPlayer) {
      caught = true;
      break;
    }
  }
  assert.equal(switched, true, 'Boomerang must switch to returning phase');
  assert.equal(caught, true, 'Boomerang must curve back and be caught by player');
  assert.ok(motion.spinRad > 5, 'Boomerang should spin continuously');

  // Force return immediately on enemy/block hit
  const earlyReturn = stepBoomerangMotion(
    { ...motion, x: 160, y: 100, returning: false, traveledPx: 40 },
    100,
    100,
    0.02,
    true
  );
  assert.equal(earlyReturn.justSwitchedToReturn, true);
  assert.equal(earlyReturn.next.returning, true);
});

test('v3.4.0 yoyo clamps within tether range while held and retracts quickly on release or max duration expiry', () => {
  let yoyo = {
    x: 100,
    y: 100,
    vx: 0,
    vy: 0,
    elapsedSec: 0,
    maxDurationSec: 4.0,
    tetherRangePx: 140,
    followSpring: 12,
    retracting: false,
    spinRad: 0,
  };

  // Hold primary with cursor far beyond tether range (500px away)
  for (let i = 0; i < 40; i += 1) {
    const res = stepYoyoMotion(yoyo, 100, 100, 600, 100, true, 0.025);
    yoyo = res.next;
    assert.equal(res.returnedToHand, false);
    const dist = Math.hypot(yoyo.x - 100, yoyo.y - 100);
    assert.ok(dist <= 140.5, `Yoyo exceeded tether range: ${dist}`);
  }
  assert.ok(yoyo.x > 180, 'Yoyo must track smoothly toward cursor');

  // Release primary -> rapidly retracts back to player hand
  let returned = false;
  for (let i = 0; i < 40; i += 1) {
    const res = stepYoyoMotion(yoyo, 100, 100, 600, 100, false, 0.025);
    yoyo = res.next;
    if (res.returnedToHand) {
      returned = true;
      break;
    }
  }
  assert.equal(returned, true, 'Released yoyo must retract cleanly back to hand');

  // Exceeding maxDurationSec while still holding forces retraction
  const timedYoyo = stepYoyoMotion(
    { ...yoyo, x: 200, y: 100, elapsedSec: 3.99, retracting: false },
    100,
    100,
    240,
    100,
    true,
    0.03
  );
  assert.equal(timedYoyo.next.retracting, true);
});

test('v3.4.0 selectBestAmmoArrow scans Hotbar before Main bag and returns special arrow specs', () => {
  const mockItems: Record<string, ItemData> = {
    arrow_fire: {
      id: 'arrow_fire',
      name: 'Alev Oku',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_fire,
      baseRarity: 'uncommon',
      stackLimit: 999,
      iconKey: 'item_arrow_fire',
      description: '',
    },
    arrow_pierce: {
      id: 'arrow_pierce',
      name: 'Delici Gümüş Ok',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_pierce,
      baseRarity: 'rare',
      stackLimit: 999,
      iconKey: 'item_arrow_pierce',
      description: '',
    },
    arrow_lightning: {
      id: 'arrow_lightning',
      name: 'Şimşek Oku',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_lightning,
      baseRarity: 'epic',
      stackLimit: 999,
      iconKey: 'item_arrow_lightning',
      description: '',
    },
  };
  const lookup = (id: string) => mockItems[id];

  const hotbar: Array<InventorySlot | null> = [
    null,
    { itemId: 'arrow_fire', count: 12, rarity: 'uncommon', upgradeLevel: 0 },
  ];
  const main: Array<InventorySlot | null> = [
    { itemId: 'arrow_lightning', count: 30, rarity: 'epic', upgradeLevel: 0 },
    { itemId: 'arrow_fire', count: 8, rarity: 'uncommon', upgradeLevel: 0 },
  ];

  // Hotbar takes priority over Main bag, and totalCount aggregates stacks of that arrow
  const selected = selectBestAmmoArrow(hotbar, main, lookup);
  assert.ok(selected);
  assert.equal(selected.container, 'hotbar');
  assert.equal(selected.slotIndex, 1);
  assert.equal(selected.itemId, 'arrow_fire');
  assert.equal(selected.totalCount, 20);
  assert.equal(selected.spec.statusEffectId, 'burning');

  // Without Hotbar arrows, falls back to Main bag first arrow
  const selectedMain = selectBestAmmoArrow([null, null], main, lookup);
  assert.ok(selectedMain);
  assert.equal(selectedMain.container, 'main');
  assert.equal(selectedMain.itemId, 'arrow_lightning');
  assert.equal(selectedMain.spec.chainLightningCount, 1);
  assert.equal(SPECIAL_ARROW_SPECS.arrow_pierce.pierceCount, 2);

  // Empty inventory returns null cleanly
  assert.equal(selectBestAmmoArrow([null], [null], lookup), null);
});

test('v3.4.0 Summoner minion capacity scales 1..3 by quality and AI selects nearest target within 300px', () => {
  assert.equal(MINION_POOL_CAPACITY, 4);
  assert.equal(resolveMaxMinionSlots('common'), 1);
  assert.equal(resolveMaxMinionSlots('uncommon'), 1);
  assert.equal(resolveMaxMinionSlots('rare'), 2);
  assert.equal(resolveMaxMinionSlots('epic'), 3);
  assert.equal(resolveMaxMinionSlots('legendary'), 3);
  assert.equal(resolveMaxMinionSlots(null), 1);

  const chosen = selectMinionTarget(100, 100, [
    { id: 'far_enemy', x: 500, y: 100, radiusPx: 12 }, // 400px > 300px
    { id: 'mid_enemy', x: 260, y: 100, radiusPx: 12 }, // 160px
    { id: 'near_boss', x: 180, y: 110, radiusPx: 22, isBoss: true }, // ~80.6px
  ]);
  assert.ok(chosen);
  assert.equal(chosen.id, 'near_boss');

  // Out of 300px search range returns null so minion falls back to player formation
  const none = selectMinionTarget(100, 100, [
    { id: 'too_far', x: 100 + MINION_TARGET_SEARCH_RADIUS_PX + 25, y: 100, radiusPx: 12 },
  ]);
  assert.equal(none, null);
});

test('v3.4.1 selectBestAmmoArrow prioritizes 4-slot Ammo Quiver before Hotbar and Main bag', () => {
  const mockItems: Record<string, ItemData> = {
    arrow_fire: {
      id: 'arrow_fire',
      name: 'Ateş Oku',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_fire,
      baseRarity: 'uncommon',
      stackLimit: 999,
      iconKey: 'item_arrow_fire',
      description: '',
    },
    arrow_frost: {
      id: 'arrow_frost',
      name: 'Buz Oku',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_frost,
      baseRarity: 'uncommon',
      stackLimit: 999,
      iconKey: 'item_arrow_frost',
      description: '',
    },
    arrow_lightning: {
      id: 'arrow_lightning',
      name: 'Şimşek Oku',
      category: 'consumable',
      ammoType: 'arrow',
      arrowSpec: SPECIAL_ARROW_SPECS.arrow_lightning,
      baseRarity: 'epic',
      stackLimit: 999,
      iconKey: 'item_arrow_lightning',
      description: '',
    },
  };
  const lookup = (id: string) => mockItems[id];

  const ammoSlots: Array<InventorySlot | null> = [
    null,
    { itemId: 'arrow_frost', count: 14, rarity: 'uncommon', upgradeLevel: 0 },
    { itemId: 'arrow_lightning', count: 25, rarity: 'epic', upgradeLevel: 0 },
    null,
  ];
  const hotbar: Array<InventorySlot | null> = [
    { itemId: 'arrow_fire', count: 30, rarity: 'uncommon', upgradeLevel: 0 },
  ];
  const main: Array<InventorySlot | null> = [
    { itemId: 'arrow_frost', count: 6, rarity: 'uncommon', upgradeLevel: 0 },
  ];

  // Quiver slot 1 beats Hotbar slot 0, and totalCount aggregates across quiver + hotbar + main
  const chosen = selectBestAmmoArrow(hotbar, main, lookup, ammoSlots);
  assert.ok(chosen);
  assert.equal(chosen.container, 'ammo');
  assert.equal(chosen.slotIndex, 1);
  assert.equal(chosen.itemId, 'arrow_frost');
  assert.equal(chosen.totalCount, 20);

  // Empty quiver falls back to hotbar seamlessly
  const fallback = selectBestAmmoArrow(hotbar, main, lookup, [null, null, null, null]);
  assert.ok(fallback);
  assert.equal(fallback.container, 'hotbar');
  assert.equal(fallback.itemId, 'arrow_fire');
});

test('v3.4.1 Summon staves support multiple identical minions up to max capacity and replace oldest deterministically', () => {
  const mockStaves: Record<string, ItemData> = {
    summon_slime_staff: {
      id: 'summon_slime_staff',
      name: 'Balçık Çağırma Asası',
      category: 'weapon',
      weaponSubtype: 'summon',
      baseRarity: 'uncommon',
      stackLimit: 1,
      iconKey: 'item_summon_slime_staff',
      description: '',
    },
    summon_storm_raven: {
      id: 'summon_storm_raven',
      name: 'Fırtına Kuzgunu Asası',
      category: 'weapon',
      weaponSubtype: 'summon',
      baseRarity: 'epic',
      stackLimit: 1,
      iconKey: 'item_summon_storm_raven',
      description: '',
    },
  };
  const lookup = (id: string) => mockStaves[id];

  // Player holding an Uncommon slime staff while also owning an Epic storm raven staff gets max capacity 3
  const cap = resolvePlayerMaxMinionSlots(
    'uncommon',
    [{ itemId: 'summon_slime_staff', count: 1, rarity: 'uncommon', upgradeLevel: 0 }],
    [{ itemId: 'summon_storm_raven', count: 1, rarity: 'epic', upgradeLevel: 0 }],
    lookup
  );
  assert.equal(cap, 3);

  // Summoning with the SAME staff 3 times fills slots 0, 1, 2 (does NOT overwrite slot 0!)
  const pool: Array<{ active: boolean; summonSeq: number; ageSec: number }> = [
    { active: false, summonSeq: 0, ageSec: 0 },
    { active: false, summonSeq: 0, ageSec: 0 },
    { active: false, summonSeq: 0, ageSec: 0 },
    { active: false, summonSeq: 0, ageSec: 0 },
  ];

  const s1 = planMinionSummonSlot(pool, cap);
  assert.equal(s1.targetIndex, 0);
  assert.equal(s1.replacedOldest, false);
  pool[0] = { active: true, summonSeq: 1, ageSec: 3 };

  const s2 = planMinionSummonSlot(pool, cap);
  assert.equal(s2.targetIndex, 1);
  assert.equal(s2.replacedOldest, false);
  pool[1] = { active: true, summonSeq: 2, ageSec: 2 };

  const s3 = planMinionSummonSlot(pool, cap);
  assert.equal(s3.targetIndex, 2);
  assert.equal(s3.replacedOldest, false);
  pool[2] = { active: true, summonSeq: 3, ageSec: 1 };

  // 4th summon at cap 3 replaces oldest active minion (slot 0, summonSeq 1)
  const s4 = planMinionSummonSlot(pool, cap);
  assert.equal(s4.targetIndex, 0);
  assert.equal(s4.replacedOldest, true);
  pool[0] = { active: true, summonSeq: 4, ageSec: 0 };

  // 5th summon replaces next oldest (slot 1, summonSeq 2)
  const s5 = planMinionSummonSlot(pool, cap);
  assert.equal(s5.targetIndex, 1);
  assert.equal(s5.replacedOldest, true);
});

test('v3.6.3 early combat balance: yoyos hit at >=0.28s, early swords buffed, and starter spells never 1-shot starter enemies', () => {
  assert.equal(DEFAULT_YOYO_HIT_INTERVAL_SEC, 0.3);

  const yoyoIron = getItemById('yoyo_iron');
  const yoyoObsidian = getItemById('yoyo_obsidian');
  const yoyoTempest = getItemById('yoyo_tempest');
  assert.ok(yoyoIron && yoyoObsidian && yoyoTempest);
  assert.equal(yoyoIron.yoyoSpec?.hitIntervalSec, 0.3);
  assert.equal(yoyoIron.baseDamage, 12);
  assert.ok((yoyoObsidian.yoyoSpec?.hitIntervalSec ?? 0) >= 0.28);
  assert.ok((yoyoTempest.yoyoSpec?.hitIntervalSec ?? 0) >= 0.28);

  assert.equal(getItemById('wooden_sword')?.baseDamage, 13);
  assert.equal(getItemById('iron_sword')?.baseDamage, 22);

  const fireball = getSpellById('fireball');
  const stoneSpikes = getSpellById('stone_spikes');
  const windBlade = getSpellById('wind_blade');
  const slime = getEnemyById('forest_slime');
  const wolf = getEnemyById('wolf');
  const goblin = getEnemyById('goblin');
  assert.ok(fireball && stoneSpikes && windBlade && slime && wolf && goblin);

  assert.equal(fireball.baseDamage, 17);
  assert.equal(stoneSpikes.baseDamage, 20);
  assert.equal(windBlade.baseDamage, 13);
  assert.equal(slime.maxHp, 56);
  assert.equal(wolf.maxHp, 78);
  assert.equal(goblin.maxHp, 94);

  // Even the strongest starter spell (stone_spikes: 20) takes >= 3 hits to defeat forest_slime (56 HP)
  assert.ok(Math.ceil(slime.maxHp / fireball.baseDamage) >= 4);
  assert.ok(Math.ceil(slime.maxHp / stoneSpikes.baseDamage) >= 3);
  assert.ok(Math.ceil(wolf.maxHp / fireball.baseDamage) >= 5);
  assert.ok(Math.ceil(goblin.maxHp / fireball.baseDamage) >= 6);
});


