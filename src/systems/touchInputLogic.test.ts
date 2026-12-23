import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeJoystickAxes,
  isCompactHudViewport,
  resolveActiveInputMode,
  resolveHudDeviceTier,
  resolveTouchCanvasAction,
  shouldShowPortraitHint,
} from './touchInputLogic';
import { VirtualInputBridge } from './VirtualInputBridge';

test('resolveActiveInputMode honors explicit desktop and touch overrides regardless of device capabilities', () => {
  const desktopEnv = {
    coarsePointer: false,
    maxTouchPoints: 0,
    viewportWidth: 1440,
  };
  const phoneEnv = {
    coarsePointer: true,
    maxTouchPoints: 5,
    viewportWidth: 844,
  };

  assert.equal(resolveActiveInputMode('desktop', phoneEnv), 'desktop');
  assert.equal(resolveActiveInputMode('touch', desktopEnv), 'touch');
  assert.equal(resolveActiveInputMode('auto', desktopEnv), 'desktop');
  assert.equal(resolveActiveInputMode('auto', phoneEnv), 'touch');
});

test('resolveActiveInputMode distinguishes desktop touchscreen laptops (>1024px) from tablets/phones in auto mode', () => {
  // Desktop touchscreen laptop with fine pointer and wide viewport stays desktop
  assert.equal(
    resolveActiveInputMode('auto', {
      coarsePointer: false,
      maxTouchPoints: 10,
      viewportWidth: 1440,
    }),
    'desktop'
  );

  // Tablet <= 1024px with touch points switches to touch
  assert.equal(
    resolveActiveInputMode('auto', {
      coarsePointer: false,
      maxTouchPoints: 5,
      viewportWidth: 1024,
    }),
    'touch'
  );

  // Coarse pointer always selects touch in auto mode
  assert.equal(
    resolveActiveInputMode('auto', {
      coarsePointer: true,
      maxTouchPoints: 0,
      viewportWidth: 1280,
    }),
    'touch'
  );
});

test('computeJoystickAxes applies deadzone, clamps to maxRadius, and normalizes diagonals cleanly', () => {
  // Origin -> zeroed
  const origin = computeJoystickAxes(100, 100, 100, 100, 44, 0.2);
  assert.equal(origin.moveX, 0);
  assert.equal(origin.moveY, 0);
  assert.equal(origin.magnitude, 0);

  // Inside deadzone (5 / 44 = 0.113 < 0.2) -> zeroed axes
  const insideDz = computeJoystickAxes(100, 100, 105, 97, 44, 0.2);
  assert.equal(insideDz.moveX, 0);
  assert.equal(insideDz.moveY, 0);
  assert.equal(insideDz.magnitude, 0);

  // Beyond maxRadius -> clamped to magnitude 1, thumb clamped to maxRadius
  const farRight = computeJoystickAxes(100, 100, 220, 100, 44, 0.2);
  assert.equal(farRight.moveX, 1);
  assert.equal(farRight.moveY, 0);
  assert.equal(farRight.clampedX, 44);
  assert.equal(farRight.clampedY, 0);
  assert.equal(farRight.magnitude, 1);

  // Diagonal clamping stays within unit circle & maxRadius
  const diag = computeJoystickAxes(50, 50, -30, -30, 40, 0.2);
  assert.ok(Math.abs(Math.hypot(diag.moveX, diag.moveY) - 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(diag.clampedX, diag.clampedY) - 40) < 1e-6);
  assert.ok(diag.moveX < -0.5);
});

test('resolveTouchCanvasAction routes items intuitively in primary vs secondary modes', () => {
  // Explicit secondary mode always routes to secondary
  assert.equal(
    resolveTouchCanvasAction('secondary', { category: 'other', miningPower: 1 }),
    'secondary'
  );
  assert.equal(resolveTouchCanvasAction('secondary', null), 'secondary');

  // Primary mode with blocks/walls/seeds/consumables/farming/fishing/summon tools routes to secondary (place/use)
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'block', placeableBlockId: 2 }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'block', placeableWallId: 1 }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'consumable' }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'material', seedCropId: 'wheat' }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'other', toolRole: 'hoe' }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'other', toolRole: 'watering_can' }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'other', toolRole: 'fishing_rod' }),
    'secondary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'material', summonAnimalType: 'chicken' }),
    'secondary'
  );

  // Primary mode with pickaxe, axe, weapon, or empty hand routes to primary (mine/attack)
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'other', miningPower: 1 }),
    'primary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'other', toolRole: 'axe' }),
    'primary'
  );
  assert.equal(
    resolveTouchCanvasAction('primary', { category: 'weapon', weaponType: 'sword' }),
    'primary'
  );
  assert.equal(resolveTouchCanvasAction('primary', null), 'primary');
});

test('shouldShowPortraitHint and isCompactHudViewport classify desktop, landscape phone, and portrait phone correctly', () => {
  // Desktop 1440x900
  assert.equal(shouldShowPortraitHint(1440, 900, 'desktop'), false);
  assert.equal(isCompactHudViewport(1440, 900), false);

  // Mobile landscape 844x390
  assert.equal(shouldShowPortraitHint(844, 390, 'touch'), false);
  assert.equal(isCompactHudViewport(844, 390), true);

  // Mobile portrait 390x844
  assert.equal(shouldShowPortraitHint(390, 844, 'touch'), true);
  assert.equal(shouldShowPortraitHint(390, 844, 'desktop'), false);
  assert.equal(isCompactHudViewport(390, 844), true);
});

test('v4.6.3 resolveHudDeviceTier cleanly separates phone, tablet, and desktop viewports', () => {
  // Phone landscape & narrow viewports
  assert.equal(resolveHudDeviceTier(667, 375, true), 'phone');
  assert.equal(resolveHudDeviceTier(844, 390, true), 'phone');
  assert.equal(resolveHudDeviceTier(852, 393, true), 'phone');
  assert.equal(resolveHudDeviceTier(1024, 480, true), 'phone');

  // Tablet viewports (900..1280px or touch-capable wide tablets like iPad Pro)
  assert.equal(resolveHudDeviceTier(1024, 768, true), 'tablet');
  assert.equal(resolveHudDeviceTier(1180, 820, true), 'tablet');
  assert.equal(resolveHudDeviceTier(1366, 1024, true), 'tablet');
  assert.equal(resolveHudDeviceTier(1100, 700, false), 'tablet');

  // Desktop non-touch viewports > 1280px
  assert.equal(resolveHudDeviceTier(1440, 900, false), 'desktop');
  assert.equal(resolveHudDeviceTier(1920, 1080, false), 'desktop');
});

test('VirtualInputBridge tracks multi-touch UI pointers, one-shot edges, and recent world aim cleanly', () => {
  const bridge = new VirtualInputBridge();
  bridge.setModes('touch', 'primary');

  bridge.registerUiPointer(11);
  assert.equal(bridge.isTouchUiPointer(11), true);
  assert.equal(bridge.isTouchUiPointer(12), false);
  assert.equal(bridge.isTouchUiActive(), true);

  bridge.setJump(true);
  assert.equal(bridge.jumpHeld, true);
  assert.equal(bridge.consumeJumpJustPressed(), true);
  assert.equal(bridge.consumeJumpJustPressed(), false);

  bridge.triggerDash();
  assert.equal(bridge.consumeDashJustPressed(), true);
  assert.equal(bridge.consumeDashJustPressed(), false);

  bridge.setWorldAim(420, 180, 1000);
  const aimFresh = bridge.getRecentWorldAim(1500, 1000);
  assert.deepEqual(aimFresh, { x: 420, y: 180 });
  assert.equal(bridge.getRecentWorldAim(3000, 1000), null);

  bridge.resetAll();
  assert.equal(bridge.jumpHeld, false);
  assert.equal(bridge.isTouchUiActive(), false);
  assert.equal(bridge.moveLeft, false);
  assert.equal(bridge.moveRight, false);
});
