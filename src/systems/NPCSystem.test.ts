import assert from 'node:assert/strict';
import test from 'node:test';
import { TypedEventBus, type AppEventMap } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { BLOCK_ID } from '../data/BlockRegistry';
import { CraftingSystem } from './CraftingSystem';
import { InventorySystem } from './InventorySystem';
import { NPCSystem } from './NPCSystem';
import type { HousingWorldReader } from './housingLogic';
import {
  isValidSpawnPosition,
  isWithinSettlementSafeZone,
  NPC_SAFE_SETTLEMENT_RADIUS_TILES,
} from './spawnLogic';

class TestWorld implements HousingWorldReader {
  public readonly width = 80;
  public readonly height = 60;
  private readonly fg = new Uint16Array(80 * 60);
  private readonly bg = new Uint16Array(80 * 60);

  public inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  public getFg(x: number, y: number): number {
    return this.inBounds(x, y) ? this.fg[y * this.width + x] : BLOCK_ID.AIR;
  }

  public getBg(x: number, y: number): number {
    return this.inBounds(x, y) ? this.bg[y * this.width + x] : BLOCK_ID.AIR;
  }

  public setFg(x: number, y: number, id: number): void {
    if (this.inBounds(x, y)) {
      this.fg[y * this.width + x] = id;
    }
  }

  public setBg(x: number, y: number, id: number): void {
    if (this.inBounds(x, y)) {
      this.bg[y * this.width + x] = id;
    }
  }

  public stampFurnishedHouse(originX: number, originY: number): { x: number; y: number } {
    const innerW = 8;
    const innerH = 6;
    const left = originX - 1;
    const right = originX + innerW;
    const top = originY - 1;
    const bottom = originY + innerH;

    for (let x = left; x <= right; x += 1) {
      this.setFg(x, top, BLOCK_ID.STONE);
      this.setFg(x, bottom, BLOCK_ID.STONE);
    }
    for (let y = top; y <= bottom; y += 1) {
      this.setFg(left, y, BLOCK_ID.STONE);
      this.setFg(right, y, BLOCK_ID.STONE);
    }
    for (let y = originY; y < originY + innerH; y += 1) {
      for (let x = originX; x < originX + innerW; x += 1) {
        this.setFg(x, y, BLOCK_ID.AIR);
        this.setBg(x, y, 1);
      }
    }
    this.setFg(left, bottom - 1, BLOCK_ID.WOODEN_DOOR_CLOSED);
    this.setFg(left, bottom - 2, BLOCK_ID.WOODEN_DOOR_CLOSED);
    this.setFg(originX + 1, bottom - 1, BLOCK_ID.WOODEN_TABLE);
    this.setFg(originX + 2, bottom - 1, BLOCK_ID.WOODEN_CHAIR);
    this.setFg(originX + 4, originY + 1, BLOCK_ID.TORCH);

    return { x: originX + 4, y: originY + 3 };
  }
}

test('NPCSystem enforces eligibility, assigns 3 NPCs with NPC_MOVED_IN events, and advances settlement tier', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const movedInEvents: Array<{ npcId: string; roomId: string }> = [];
  bus.on('NPC_MOVED_IN', (ev) => movedInEvents.push({ npcId: ev.npcId, roomId: ev.roomId }));

  const system = new NPCSystem(bus);
  const world = new TestWorld();

  // Initially: Guide eligible, Merchant & Blacksmith not yet eligible with 0 copper / 0 houses / no anvil / no boss
  const bareCtx = {
    wallet: { copper: 0, ancientTokens: 0 },
    defeatedBossIds: [],
    hasAnvil: false,
  };
  assert.equal(system.isNpcEligible('guide', bareCtx), true);
  assert.equal(system.isNpcEligible('merchant', bareCtx), false);
  assert.equal(system.isNpcEligible('blacksmith', bareCtx), false);

  // Stamp 3 valid houses
  const h1Center = world.stampFurnishedHouse(6, 20);
  const h2Center = world.stampFurnishedHouse(18, 20);
  const h3Center = world.stampFurnishedHouse(30, 20);

  const r1 = system.checkAndRegisterHouse(world, h1Center.x, h1Center.y);
  const r2 = system.checkAndRegisterHouse(world, h2Center.x, h2Center.y);
  const r3 = system.checkAndRegisterHouse(world, h3Center.x, h3Center.y);
  assert.equal(r1.valid, true);
  assert.equal(r2.valid, true);
  assert.equal(r3.valid, true);

  // Having >= 1 valid house unlocks Merchant eligibility even with 0 copper
  assert.equal(system.isNpcEligible('merchant', bareCtx), true);
  // Blacksmith unlocks with Anvil OR ancient_root_guardian defeat
  assert.equal(system.isNpcEligible('blacksmith', { ...bareCtx, hasAnvil: true }), true);
  assert.equal(
    system.isNpcEligible('blacksmith', {
      ...bareCtx,
      defeatedBossIds: ['ancient_root_guardian'],
    }),
    true
  );

  // Assign all 3 NPCs and verify settlement tier progression: camp(1) -> outpost(2) -> village(3)
  const fullCtx = {
    wallet: { copper: 200, ancientTokens: 0 },
    defeatedBossIds: ['ancient_root_guardian'],
    hasAnvil: true,
  };
  assert.equal(system.assignNpcToHouse('guide', r1.roomId, fullCtx).ok, true);
  assert.equal(system.getSnapshot({ ...fullCtx, isNight: false }).settlementTier, 'camp');

  assert.equal(system.assignNpcToHouse('merchant', r2.roomId, fullCtx).ok, true);
  assert.equal(system.getSnapshot({ ...fullCtx, isNight: false }).settlementTier, 'outpost');

  assert.equal(system.assignNpcToHouse('blacksmith', r3.roomId, fullCtx).ok, true);
  const snap = system.getSnapshot({ ...fullCtx, isNight: false });
  assert.equal(snap.settlementTier, 'village');
  assert.equal(snap.housedCount, 3);
  assert.equal(movedInEvents.length, 3);
});

test('NPCSystem restocks shops on new day and teaches Blacksmith NPC recipe', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const system = new NPCSystem(bus);
  const inventory = new InventorySystem(false);
  const crafting = new CraftingSystem();

  // Masterwork ring starts locked until Blacksmith teaches it
  assert.equal(crafting.isRecipeUnlocked('recipe_masterwork_ring'), false);
  const teachRes = system.teachRecipe('blacksmith', 'recipe_masterwork_ring', crafting);
  assert.equal(teachRes.ok, true);
  assert.equal(teachRes.alreadyLearned, false);
  assert.equal(crafting.isRecipeUnlocked('recipe_masterwork_ring'), true);

  // Buy torches from Merchant to deplete stock
  const buyRes = system.buyFromNpc({
    npcId: 'merchant',
    itemId: 'torch',
    quantity: 10,
    wallet: { copper: 1000, ancientTokens: 0 },
    inventory,
    defeatedBossIds: [],
  });
  assert.equal(buyRes.ok, true);
  const snapBefore = system.getSnapshot({
    wallet: buyRes.nextWallet,
    defeatedBossIds: [],
    hasAnvil: false,
    isNight: false,
  });
  const merchantBefore = snapBefore.npcs.find((n) => n.id === 'merchant');
  const torchBefore = merchantBefore?.shopStock.find((s) => s.itemId === 'torch');
  assert.ok(torchBefore);
  assert.equal(torchBefore.remainingStock, torchBefore.maxStock - 10);

  // Same day does not restock; Day 2 restocks back to maxStock
  assert.equal(system.handleDayChanged(1), false);
  assert.equal(system.handleDayChanged(2), true);

  const snapAfter = system.getSnapshot({
    wallet: buyRes.nextWallet,
    defeatedBossIds: [],
    hasAnvil: false,
    isNight: false,
  });
  const torchAfter = snapAfter.npcs
    .find((n) => n.id === 'merchant')
    ?.shopStock.find((s) => s.itemId === 'torch');
  assert.ok(torchAfter);
  assert.equal(torchAfter.remainingStock, torchAfter.maxStock);
});

test('Safe settlement radius (v2.4.0) blocks hostile enemy spawns near a housed NPC home (35-tile town aura)', () => {
  const npcHomes = [{ tileX: 40, tileY: 20 }];
  assert.equal(NPC_SAFE_SETTLEMENT_RADIUS_TILES, 35);
  assert.equal(isWithinSettlementSafeZone(40, 20, npcHomes), true);
  assert.equal(isWithinSettlementSafeZone(75, 20, npcHomes), true); // distance 35 -> safe
  assert.equal(isWithinSettlementSafeZone(76, 20, npcHomes), false); // distance 36 -> outside

  const flatReader = {
    width: 120,
    height: 60,
    inBounds: (x: number, y: number) => x >= 0 && y >= 0 && x < 120 && y < 60,
    getFg: (_x: number, y: number) => (y >= 21 ? BLOCK_ID.GRASS : BLOCK_ID.AIR),
    getBg: () => BLOCK_ID.AIR,
    getBlockLight: () => 0,
    getBiomeId: () => 0,
    getLayerAtY: () => 'surface' as const,
  };

  // Inside safe settlement hard-block radius -> spawn rejected
  assert.equal(isValidSpawnPosition(flatReader, 55, 20, false, npcHomes), false);
  // Outside 35-tile safe settlement radius -> spawn allowed
  assert.equal(isValidSpawnPosition(flatReader, 80, 20, false, npcHomes), true);
});

test('GameManager emits DAY_CHANGED when game time rolls over to a new day', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const gm = new GameManager(bus);
  const daysSeen: number[] = [];
  bus.on('DAY_CHANGED', (payload) => daysSeen.push(payload.day));

  gm.setGameTime(1, 1435, false);
  gm.advanceGameTime(10); // wraps to Day 2, minute 5
  assert.deepEqual(daysSeen, [2]);
});

test('NPCSystem v1.4.0 enforces eligibility for 4 new NPCs, advances to Şehir (city) at >=6 housed, teaches Alchemist recipe, and sets Guard defending routine', () => {
  const bus = new TypedEventBus<AppEventMap>();
  const system = new NPCSystem(bus);
  const crafting = new CraftingSystem();
  const world = new TestWorld();

  const bareCtx = {
    wallet: { copper: 0, ancientTokens: 0 },
    defeatedBossIds: [],
    hasAnvil: false,
    hasAlchemyTableOrPotion: false,
    unlockedSpellCount: 4,
    totalEnemiesKilled: 0,
    hasCaughtFishOrRod: false,
  };

  assert.equal(system.isNpcEligible('alchemist', bareCtx), false);
  assert.equal(system.isNpcEligible('mage', bareCtx), false);
  assert.equal(system.isNpcEligible('guard', bareCtx), false);
  assert.equal(system.isNpcEligible('fisherman', bareCtx), false);

  assert.equal(system.isNpcEligible('alchemist', { ...bareCtx, hasAlchemyTableOrPotion: true }), true);
  assert.equal(system.isNpcEligible('mage', { ...bareCtx, unlockedSpellCount: 6 }), true);
  assert.equal(system.isNpcEligible('guard', { ...bareCtx, totalEnemiesKilled: 10 }), true);
  assert.equal(system.isNpcEligible('fisherman', { ...bareCtx, hasCaughtFishOrRod: true }), true);

  // Alchemist teaches Water Breathing Potion recipe
  assert.equal(crafting.isRecipeUnlocked('recipe_water_breathing_potion'), false);
  const teachRes = system.teachRecipe('alchemist', 'recipe_water_breathing_potion', crafting);
  assert.equal(teachRes.ok, true);
  assert.equal(crafting.isRecipeUnlocked('recipe_water_breathing_potion'), true);

  // Build 7 houses on two rows in TestWorld
  const centers = [
    world.stampFurnishedHouse(4, 6),
    world.stampFurnishedHouse(15, 6),
    world.stampFurnishedHouse(26, 6),
    world.stampFurnishedHouse(37, 6),
    world.stampFurnishedHouse(48, 6),
    world.stampFurnishedHouse(4, 20),
    world.stampFurnishedHouse(15, 20),
  ];
  const rooms = centers.map((c) => system.checkAndRegisterHouse(world, c.x, c.y));
  for (const room of rooms) {
    assert.equal(room.valid, true);
  }

  const fullCtx = {
    wallet: { copper: 500, ancientTokens: 0 },
    defeatedBossIds: ['ancient_root_guardian'],
    hasAnvil: true,
    hasAlchemyTableOrPotion: true,
    unlockedSpellCount: 8,
    totalEnemiesKilled: 15,
    hasCaughtFishOrRod: true,
  };

  const npcOrder = [
    'guide',
    'merchant',
    'blacksmith',
    'alchemist',
    'mage',
    'guard',
    'fisherman',
  ] as const;

  for (let i = 0; i < npcOrder.length; i += 1) {
    assert.equal(system.assignNpcToHouse(npcOrder[i], rooms[i].roomId, fullCtx).ok, true);
  }

  system.updateRoutineStates({ isNight: false, activeBossPresent: false, guardDefending: true });
  const snap = system.getSnapshot({ ...fullCtx, isNight: false, nearbyGuardThreats: 2 });
  assert.equal(snap.totalNpcCount, 7);
  assert.equal(snap.housedCount, 7);
  assert.equal(snap.settlementTier, 'city');
  assert.equal(snap.settlementTierLabel, 'Şehir');

  const guardRuntime = snap.npcs.find((n) => n.id === 'guard');
  assert.ok(guardRuntime);
  assert.equal(guardRuntime.routineState, 'defending');
});

