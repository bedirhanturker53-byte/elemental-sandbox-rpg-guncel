import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOT_HP_POTION_THRESHOLD,
  BOT_MANA_POTION_THRESHOLD,
  computeAutoPlayDecision,
  selectPriorityBotTarget,
  type AutoPlayBotPotionSlot,
  type AutoPlayBotSnapshot,
  type AutoPlayBotTarget,
} from './autoPlayBotLogic';

function createBaseSnapshot(overrides: Partial<AutoPlayBotSnapshot> = {}): AutoPlayBotSnapshot {
  return {
    playerX: 400,
    playerY: 300,
    playerWidth: 20,
    playerHeight: 36,
    playerGrounded: true,
    playerHp: 200,
    playerMaxHp: 200,
    playerMana: 100,
    playerMaxMana: 100,
    dashReady: true,
    weaponCategory: 'melee',
    weaponRangePx: 54,
    wallAheadLeft: false,
    wallAheadRight: false,
    manualInputActive: false,
    targets: [],
    incomingProjectiles: [],
    potions: [],
    ...overrides,
  };
}

test('v4.6.1 AutoPlayBot prioritizes Boss > Mini-Boss > regular Enemy regardless of distance', () => {
  const regularClose: AutoPlayBotTarget = {
    id: 'enemy-1',
    name: 'Orman Balçığı',
    kind: 'enemy',
    x: 425,
    y: 318,
    width: 24,
    height: 24,
    hp: 40,
    maxHp: 40,
    facing: -1,
  };
  const miniBossMid: AutoPlayBotTarget = {
    id: 'miniboss-1',
    name: 'Kök Golem',
    kind: 'miniboss',
    x: 560,
    y: 318,
    width: 36,
    height: 44,
    hp: 500,
    maxHp: 500,
    facing: -1,
  };
  const bossFar: AutoPlayBotTarget = {
    id: 'boss-1',
    name: 'Kara Uçurum Hükümdarı',
    kind: 'boss',
    x: 820,
    y: 318,
    width: 64,
    height: 64,
    hp: 5800,
    maxHp: 5800,
    facing: -1,
  };

  const chosenWithBoss = selectPriorityBotTarget(410, 318, [regularClose, miniBossMid, bossFar]);
  assert.equal(chosenWithBoss?.id, 'boss-1');

  const chosenWithoutBoss = selectPriorityBotTarget(410, 318, [regularClose, miniBossMid]);
  assert.equal(chosenWithoutBoss?.id, 'miniboss-1');

  const chosenDeadBoss = selectPriorityBotTarget(410, 318, [
    regularClose,
    { ...bossFar, hp: 0 },
  ]);
  assert.equal(chosenDeadBoss?.id, 'enemy-1');
});

test('v4.6.1 AutoPlayBot flanks front_shielded enemies via dash-through or jump-over when facing player', () => {
  // Player at x=400 (center 410), shielded enemy at x=470 facing left (-1) => player is in front of shield
  const shieldedEnemy: AutoPlayBotTarget = {
    id: 'shield-1',
    name: 'Dikenli Muhafız',
    kind: 'enemy',
    x: 470,
    y: 318,
    width: 26,
    height: 36,
    hp: 160,
    maxHp: 160,
    facing: -1,
    behaviorArchetype: 'front_shielded',
    shieldActive: true,
  };

  // With dash ready and close (60px <= 88px): dash through toward enemy
  const dashDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      dashReady: true,
      targets: [shieldedEnemy],
    })
  );
  assert.equal(dashDecision.dashPressed, true);
  assert.equal(dashDecision.dashDirection, 1);
  assert.equal(dashDecision.moveX, 1);
  assert.equal(dashDecision.attackPrimary, false);

  // Without dash ready: leap over the shield instead of attacking frontally
  const jumpDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      dashReady: false,
      targets: [shieldedEnemy],
    })
  );
  assert.equal(jumpDecision.dashPressed, false);
  assert.equal(jumpDecision.jumpPressed, true);
  assert.equal(jumpDecision.moveX, 1);
  assert.equal(jumpDecision.attackPrimary, false);

  // When enemy faces AWAY (+1) while player is behind it (left): normal attack engages!
  const behindDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      dashReady: true,
      targets: [{ ...shieldedEnemy, facing: 1 }],
    })
  );
  assert.equal(behindDecision.dashPressed, false);
  assert.equal(behindDecision.attackPrimary, true);
});

test('v4.6.1 AutoPlayBot dodges incoming enemy projectiles and active sniper_telegraph lock-ons', () => {
  const sniper: AutoPlayBotTarget = {
    id: 'sniper-1',
    name: 'Kristal Mızrakçı',
    kind: 'enemy',
    x: 590,
    y: 318,
    width: 24,
    height: 36,
    hp: 150,
    maxHp: 150,
    facing: -1,
    behaviorArchetype: 'sniper_telegraph',
    sniperAiming: true,
  };

  const sniperDash = computeAutoPlayDecision(
    createBaseSnapshot({
      dashReady: true,
      targets: [sniper],
    })
  );
  assert.equal(sniperDash.dashPressed, true);
  assert.equal(sniperDash.dashDirection, -1);

  const projJump = computeAutoPlayDecision(
    createBaseSnapshot({
      dashReady: false,
      incomingProjectiles: [
        {
          x: 470,
          y: 318,
          vx: -260,
          vy: 0,
          radiusPx: 8,
          damage: 45,
        },
      ],
    })
  );
  assert.equal(projJump.jumpPressed, true);
  assert.equal(projJump.moveX, -1);
});

test('v4.6.1 AutoPlayBot drinks best health potion below 45% HP and best mana potion below 25% Mana', () => {
  const potions: readonly AutoPlayBotPotionSlot[] = [
    { itemId: 'health_potion', kind: 'health', restoreAmount: 60, container: 'hotbar', slotIndex: 4 },
    { itemId: 'elixir_of_renewal', kind: 'health', restoreAmount: 140, container: 'hotbar', slotIndex: 5 },
    { itemId: 'mana_potion', kind: 'mana', restoreAmount: 80, container: 'main', slotIndex: 0 },
  ];

  // Low HP (< 45%) picks highest restore health potion
  const lowHpDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      playerHp: Math.floor(200 * (BOT_HP_POTION_THRESHOLD - 0.1)),
      playerMaxHp: 200,
      playerMana: 10,
      playerMaxMana: 100,
      potions,
    })
  );
  assert.equal(lowHpDecision.drinkPotion?.itemId, 'elixir_of_renewal');

  // Healthy HP, low Mana (< 25%) picks mana potion
  const lowManaDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      playerHp: 180,
      playerMaxHp: 200,
      playerMana: Math.floor(100 * (BOT_MANA_POTION_THRESHOLD - 0.1)),
      playerMaxMana: 100,
      potions,
    })
  );
  assert.equal(lowManaDecision.drinkPotion?.itemId, 'mana_potion');

  // Healthy HP and Mana drinks nothing
  const healthyDecision = computeAutoPlayDecision(
    createBaseSnapshot({
      playerHp: 180,
      playerMaxHp: 200,
      playerMana: 80,
      playerMaxMana: 100,
      potions,
    })
  );
  assert.equal(healthyDecision.drinkPotion, null);
});

test('v4.6.1 AutoPlayBot handles ranged kiting, obstacle jumps, and immediately yields to manual input', () => {
  const closeEnemy: AutoPlayBotTarget = {
    id: 'enemy-close',
    name: 'Gölge Avcı',
    kind: 'enemy',
    x: 455,
    y: 318,
    width: 24,
    height: 28,
    hp: 120,
    maxHp: 120,
    facing: -1,
  };

  // Ranged weapon backs away when enemy is closer than idealMin while shooting
  const rangedKite = computeAutoPlayDecision(
    createBaseSnapshot({
      weaponCategory: 'ranged',
      weaponRangePx: 220,
      targets: [closeEnemy],
    })
  );
  assert.equal(rangedKite.moveX, -1);
  assert.equal(rangedKite.attackPrimary, true);

  // Wall obstacle ahead triggers jump while closing in
  const wallJump = computeAutoPlayDecision(
    createBaseSnapshot({
      weaponCategory: 'melee',
      wallAheadRight: true,
      targets: [{ ...closeEnemy, x: 560 }],
    })
  );
  assert.equal(wallJump.moveX, 1);
  assert.equal(wallJump.jumpPressed, true);

  // Manual player input overrides movement and attacks immediately
  const manualYield = computeAutoPlayDecision(
    createBaseSnapshot({
      manualInputActive: true,
      targets: [closeEnemy],
    })
  );
  assert.equal(manualYield.moveX, 0);
  assert.equal(manualYield.attackPrimary, false);
  assert.equal(manualYield.dashPressed, false);
  assert.equal(manualYield.jumpPressed, false);
});
