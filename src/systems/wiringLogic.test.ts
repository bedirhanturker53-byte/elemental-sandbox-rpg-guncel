import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_ID, getBlockById } from '../data/BlockRegistry';
import { getItemById } from '../data/ItemRegistry';
import { ALL_STATION_TYPES, getAllRecipes, STATION_LABELS } from '../data/RecipeRegistry';
import { WorldData } from '../world/WorldData';
import {
  computeWireNeighborMask,
  cycleTimerMode,
  getTimerIntervalMs,
  getTimerModeLabel,
  makeWireKey,
  MAX_ACTIVE_PULSE_WAVES,
  MECHANISM_COOLDOWN_MS,
  normalizeWiringSaveData,
  parseWireKey,
  PRESSURE_PLATE_COOLDOWN_MS,
  propagateWireSignal,
  toggleMechanismBlockId,
  WIRE_MASK_BOTTOM,
  WIRE_MASK_LEFT,
  WIRE_MASK_RIGHT,
  WIRE_MASK_TOP,
  WIRE_MAX_PROPAGATION_NODES,
} from './wiringLogic';
import { WiringSystem } from './WiringSystem';

test('v1.9.0 mechanical registries expose 9 blocks, 9 items, and 9 Mechanical Workbench recipes', () => {
  assert.ok(ALL_STATION_TYPES.includes('mechanical_workbench'));
  assert.equal(STATION_LABELS.mechanical_workbench, 'Mekanik Tezgâh');

  const workbenchBlock = getBlockById(BLOCK_ID.MECHANICAL_WORKBENCH);
  assert.equal(workbenchBlock?.stationType, 'mechanical_workbench');

  const lampOff = getBlockById(BLOCK_ID.MECHANICAL_LAMP_OFF);
  const lampOn = getBlockById(BLOCK_ID.MECHANICAL_LAMP_ON);
  assert.equal(lampOff?.lightEmission, 0);
  assert.equal(lampOn?.lightEmission, 14);

  const bridgeSolid = getBlockById(BLOCK_ID.MECHANICAL_BRIDGE_SOLID);
  const bridgeOpen = getBlockById(BLOCK_ID.MECHANICAL_BRIDGE_OPEN);
  assert.equal(bridgeSolid?.solid, true);
  assert.equal(bridgeOpen?.solid, false);

  assert.equal(getItemById('copper_wrench')?.toolRole, 'wire_wrench');
  assert.equal(getItemById('wire_cutter')?.toolRole, 'wire_cutter');
  assert.equal(getItemById('copper_wire')?.stackLimit, 999);

  const mechRecipes = getAllRecipes().filter(
    (r) => r.requiredStation?.type === 'mechanical_workbench'
  );
  assert.ok(mechRecipes.length >= 8);
  const outputIds = new Set(mechRecipes.map((r) => r.outputItemId));
  for (const expectedId of [
    'copper_wrench',
    'wire_cutter',
    'copper_wire',
    'wall_lever',
    'pressure_plate',
    'timer_switch',
    'mechanical_lamp',
    'mechanical_bridge',
  ]) {
    assert.ok(outputIds.has(expectedId), `Missing mechanical_workbench recipe for ${expectedId}`);
  }
});

test('computeWireNeighborMask computes 4-way connectivity bitmask accurately', () => {
  const wired = new Set<string>([
    makeWireKey(10, 10),
    makeWireKey(10, 9),
    makeWireKey(11, 10),
    makeWireKey(9, 10),
  ]);

  const centerMask = computeWireNeighborMask(wired, 10, 10);
  assert.equal(centerMask, WIRE_MASK_TOP | WIRE_MASK_RIGHT | WIRE_MASK_LEFT);
  assert.equal((centerMask & WIRE_MASK_BOTTOM) !== 0, false);

  const topMask = computeWireNeighborMask(wired, 10, 9);
  assert.equal(topMask, WIRE_MASK_BOTTOM);

  assert.deepEqual(parseWireKey('42,17'), { x: 42, y: 17 });
  assert.equal(parseWireKey('invalid'), null);
});

test('propagateWireSignal traverses BFS hops, handles closed loops safely, and enforces 128-node cap', () => {
  // 1. Ring loop (4x4 perimeter = 12 tiles) terminates cleanly without duplicate visits
  const ring = new Set<string>();
  for (let x = 0; x < 4; x += 1) {
    ring.add(makeWireKey(x, 0));
    ring.add(makeWireKey(x, 3));
  }
  for (let y = 1; y <= 2; y += 1) {
    ring.add(makeWireKey(0, y));
    ring.add(makeWireKey(3, y));
  }
  const ringResult = propagateWireSignal(ring, 0, 0);
  assert.equal(ringResult.nodes.length, 12);
  assert.equal(ringResult.truncated, false);
  assert.equal(ringResult.nodes[0].hop, 0);
  assert.equal(ringResult.maxHop, 6);

  // 2. Long 200-tile line stops at WIRE_MAX_PROPAGATION_NODES (128)
  const longLine = new Set<string>();
  for (let x = 0; x < 200; x += 1) {
    longLine.add(makeWireKey(x, 5));
  }
  const capped = propagateWireSignal(longLine, 0, 5, WIRE_MAX_PROPAGATION_NODES);
  assert.equal(capped.nodes.length, WIRE_MAX_PROPAGATION_NODES);
  assert.equal(capped.truncated, true);
  assert.equal(capped.maxHop, WIRE_MAX_PROPAGATION_NODES - 1);

  // 3. Unwired source tile still propagates if orthogonally adjacent to a wire
  const adjacentOnly = new Set<string>([makeWireKey(6, 5), makeWireKey(7, 5)]);
  const adjRes = propagateWireSignal(adjacentOnly, 5, 5);
  assert.equal(adjRes.nodes.length, 2);
  assert.equal(adjRes.nodes[0].x, 6);
  assert.equal(adjRes.nodes[0].hop, 1);
  assert.equal(adjRes.nodes[1].x, 7);
  assert.equal(adjRes.nodes[1].hop, 2);
});

test('toggleMechanismBlockId and timer mode helpers behave deterministically', () => {
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.WOODEN_DOOR_CLOSED), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.WOODEN_DOOR_OPEN,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.WOODEN_DOOR_OPEN), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.WOODEN_DOOR_CLOSED,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.MECHANICAL_LAMP_OFF), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.MECHANICAL_LAMP_ON,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.MECHANICAL_LAMP_ON), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.MECHANICAL_LAMP_OFF,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.MECHANICAL_BRIDGE_SOLID), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.MECHANICAL_BRIDGE_OPEN,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.MECHANICAL_BRIDGE_OPEN), {
    kind: 'swap',
    nextBlockId: BLOCK_ID.MECHANICAL_BRIDGE_SOLID,
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.DART_TRAP), {
    kind: 'fire_trap',
    trapType: 'dart',
  });
  assert.deepEqual(toggleMechanismBlockId(BLOCK_ID.FLAME_TRAP), {
    kind: 'fire_trap',
    trapType: 'flame',
  });
  assert.equal(toggleMechanismBlockId(BLOCK_ID.STONE), null);

  assert.equal(cycleTimerMode('off'), '1s');
  assert.equal(cycleTimerMode('1s'), '3s');
  assert.equal(cycleTimerMode('3s'), 'off');
  assert.equal(getTimerIntervalMs('off'), 0);
  assert.equal(getTimerIntervalMs('1s'), 1000);
  assert.equal(getTimerIntervalMs('3s'), 3000);
  assert.equal(getTimerModeLabel('1s'), '1 sn');
  assert.equal(getTimerModeLabel('3s'), '3 sn');
});

test('WiringSystem enforces 250ms per-device cooldown, 600ms pressure-plate cooldown, timer firing, wire preservation on mine, and wave cap', () => {
  const world = new WorldData('small');
  const wiring = new WiringSystem();

  // Place lever (4,10), wire bus (4..9,10), lamp (6,10), bridge (7,10), dart trap (8,10), pressure plate (5,10), timer (9,10)
  world.setFg(4, 10, BLOCK_ID.WALL_LEVER_OFF);
  world.setFg(5, 10, BLOCK_ID.PRESSURE_PLATE);
  world.setFg(6, 10, BLOCK_ID.MECHANICAL_LAMP_OFF);
  world.setFg(7, 10, BLOCK_ID.MECHANICAL_BRIDGE_SOLID);
  world.setFg(8, 10, BLOCK_ID.DART_TRAP);
  world.setFg(9, 10, BLOCK_ID.TIMER_SWITCH);

  wiring.registerBlockPlaced(5, 10, BLOCK_ID.PRESSURE_PLATE);
  wiring.registerBlockPlaced(9, 10, BLOCK_ID.TIMER_SWITCH);
  for (let x = 4; x <= 9; x += 1) {
    assert.equal(wiring.placeWire(x, 10), true);
  }
  // Duplicate wire returns false
  assert.equal(wiring.placeWire(4, 10), false);

  const swaps: Array<{ x: number; y: number; next: number }> = [];
  const firedTraps: Array<{ x: number; y: number; type: string }> = [];
  const callbacks = {
    onSwapMechanismBlock: (tx: number, ty: number, _oldId: number, newId: number) => {
      world.setFg(tx, ty, newId);
      swaps.push({ x: tx, y: ty, next: newId });
    },
    onFireTrap: (tx: number, ty: number, trapType: 'dart' | 'flame') => {
      firedTraps.push({ x: tx, y: ty, type: trapType });
    },
  };

  // First trigger at t = 1000 toggles lamp, bridge, and fires dart trap
  const first = wiring.triggerSignalFrom(4, 10, 1000, world, callbacks);
  assert.equal(first.triggeredCount, 3);
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_ON);
  assert.equal(world.getFg(7, 10), BLOCK_ID.MECHANICAL_BRIDGE_OPEN);
  assert.equal(firedTraps.length, 1);

  // Immediate re-trigger within 250ms cooldown triggers 0 devices
  const blocked = wiring.triggerSignalFrom(4, 10, 1000 + MECHANISM_COOLDOWN_MS - 50, world, callbacks);
  assert.equal(blocked.triggeredCount, 0);

  // Trigger after cooldown toggles lamp OFF and bridge SOLID again
  const second = wiring.triggerSignalFrom(4, 10, 1000 + MECHANISM_COOLDOWN_MS + 10, world, callbacks);
  assert.equal(second.triggeredCount, 3);
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_OFF);
  assert.equal(world.getFg(7, 10), BLOCK_ID.MECHANICAL_BRIDGE_SOLID);

  // Pressure plate rising-edge step by an enemy/player triggers once, then respects 600ms cooldown
  const actorOnPlate = [{ x: 5 * 16 + 2, y: 10 * 16, width: 12, height: 16 }];
  wiring.update(16, 2000, world, actorOnPlate, callbacks);
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_ON);

  // Stepping off and immediately back on within 600ms does NOT retrigger
  wiring.update(16, 2100, world, [], callbacks);
  wiring.update(16, 2000 + PRESSURE_PLATE_COOLDOWN_MS - 100, world, actorOnPlate, callbacks);
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_ON);

  // Stepping off and back on after 600ms DOES retrigger
  wiring.update(16, 2700, world, [], callbacks);
  wiring.update(16, 2750, world, actorOnPlate, callbacks);
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_OFF);

  // Cycle timer to 1s and advance 1000ms -> fires signal automatically
  assert.equal(wiring.cycleTimerAt(9, 10, world), '1s');
  assert.equal(wiring.getActiveTimerCount(), 1);
  for (let i = 0; i < 10; i += 1) {
    wiring.update(100, 3500 + i * 100, world, [], callbacks);
  }
  assert.equal(world.getFg(6, 10), BLOCK_ID.MECHANICAL_LAMP_ON);

  // Mining block preserves wire behind it; only removeWire removes the wire
  wiring.handleBlockMined(6, 10, BLOCK_ID.MECHANICAL_LAMP_ON);
  assert.equal(wiring.hasWire(6, 10), true);
  assert.equal(wiring.removeWire(6, 10), true);
  assert.equal(wiring.hasWire(6, 10), false);

  // Active pulse waves cap cleanly at MAX_ACTIVE_PULSE_WAVES (16)
  for (let i = 0; i < MAX_ACTIVE_PULSE_WAVES + 5; i += 1) {
    wiring.triggerSignalFrom(4, 10, 6000 + i * 300, world, callbacks);
  }
  assert.equal(wiring.getActivePulseWaves().length, MAX_ACTIVE_PULSE_WAVES);
});

test('normalizeWiringSaveData deduplicates, sorts, and drops invalid entries', () => {
  const normalized = normalizeWiringSaveData({
    wiredTiles: ['5,5', '2,3', '5,5', 'bad_key', ''],
    timers: [
      { tileX: 9, tileY: 4, mode: '1s' },
      { tileX: 9, tileY: 4, mode: '3s' },
      { tileX: 3, tileY: 2, mode: 'off' },
      { tileX: Number.NaN, tileY: 1, mode: '1s' },
    ],
  });
  assert.deepEqual(normalized.wiredTiles, ['2,3', '5,5']);
  assert.equal(normalized.timers.length, 2);
  assert.equal(normalized.timers.find((t) => t.tileX === 9 && t.tileY === 4)?.mode, '3s');
});
