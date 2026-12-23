import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IOS_FULLSCREEN_HINT,
  isDocumentFullscreen,
  isFullscreenSupported,
  isIosDevice,
  isRunningStandalonePwa,
  shouldShowFullscreenButton,
  shouldShowOrientationGuard,
  toggleAppFullscreen,
  tryLockLandscapeOrientation,
  type VendorFullscreenDocument,
  type VendorScreenLike,
} from './fullscreenLogic';

test('v4.0.2 fullscreenLogic detects support, standalone PWA mode, and button visibility accurately', () => {
  const supportedDoc: VendorFullscreenDocument = {
    fullscreenEnabled: true,
    fullscreenElement: null,
    documentElement: { requestFullscreen: async () => undefined },
    exitFullscreen: async () => undefined,
  };
  const unsupportedDoc: VendorFullscreenDocument = {
    fullscreenEnabled: false,
    documentElement: {},
  };

  assert.equal(isFullscreenSupported(supportedDoc), true);
  assert.equal(isFullscreenSupported(unsupportedDoc), false);
  assert.equal(isFullscreenSupported(undefined), false);

  const browserWin = {
    matchMedia: () => ({ matches: false }),
    navigator: { standalone: false },
  };
  const standaloneWin = {
    matchMedia: (q: string) => ({ matches: q.includes('standalone') }),
    navigator: { standalone: false },
  };
  const fullscreenPwaWin = {
    matchMedia: (q: string) => ({ matches: q.includes('fullscreen') }),
    navigator: { standalone: false },
  };
  const iosStandaloneWin = {
    matchMedia: () => ({ matches: false }),
    navigator: { standalone: true },
  };

  assert.equal(isRunningStandalonePwa(browserWin), false);
  assert.equal(isRunningStandalonePwa(standaloneWin), true);
  assert.equal(isRunningStandalonePwa(fullscreenPwaWin), true);
  assert.equal(isRunningStandalonePwa(iosStandaloneWin), true);

  assert.equal(shouldShowFullscreenButton(supportedDoc, browserWin), true);
  assert.equal(shouldShowFullscreenButton(supportedDoc, standaloneWin), false);
  assert.equal(shouldShowFullscreenButton(supportedDoc, iosStandaloneWin), false);
  assert.equal(shouldShowFullscreenButton(unsupportedDoc, browserWin), false);
});

test('v4.0.2 toggleAppFullscreen requests fullscreen + locks landscape and exits cleanly without throwing on unsupported orientation API', async () => {
  let activeEl: Element | null = null;
  let lockedTarget: string | null = null;
  let unlocked = false;

  const doc: VendorFullscreenDocument = {
    fullscreenEnabled: true,
    get fullscreenElement() {
      return activeEl;
    },
    documentElement: {
      requestFullscreen: async () => {
        activeEl = {} as Element;
      },
    },
    exitFullscreen: async () => {
      activeEl = null;
    },
  };

  const scr: VendorScreenLike = {
    orientation: {
      lock: async (orientation) => {
        lockedTarget = orientation;
      },
      unlock: () => {
        unlocked = true;
      },
    },
  };

  assert.equal(isDocumentFullscreen(doc), false);

  const enterRes = await toggleAppFullscreen(doc, scr);
  assert.equal(enterRes.supported, true);
  assert.equal(enterRes.active, true);
  assert.equal(enterRes.orientationLocked, true);
  assert.equal(lockedTarget, 'landscape');
  assert.equal(isDocumentFullscreen(doc), true);

  const exitRes = await toggleAppFullscreen(doc, scr);
  assert.equal(exitRes.supported, true);
  assert.equal(exitRes.active, false);
  assert.equal(unlocked, true);
  assert.equal(isDocumentFullscreen(doc), false);

  // Safari / desktop orientation.lock rejection must never throw
  const failingScreen: VendorScreenLike = {
    orientation: {
      lock: async () => {
        throw new Error('NotSupportedError');
      },
    },
  };
  assert.equal(await tryLockLandscapeOrientation(failingScreen), false);
  const safeEnter = await toggleAppFullscreen(doc, failingScreen);
  assert.equal(safeEnter.active, true);
  assert.equal(safeEnter.orientationLocked, false);
});

test('v4.0.2 shouldShowOrientationGuard triggers ONLY on portrait touch mobile screens and NEVER on desktop', () => {
  // Desktop 1280x720 or narrow desktop portrait window (non-touch): NEVER show
  assert.equal(
    shouldShowOrientationGuard({
      coarsePointer: false,
      maxTouchPoints: 0,
      viewportWidth: 1280,
      viewportHeight: 720,
      dismissed: false,
    }),
    false
  );
  assert.equal(
    shouldShowOrientationGuard({
      coarsePointer: false,
      maxTouchPoints: 0,
      viewportWidth: 500,
      viewportHeight: 900,
      dismissed: false,
    }),
    false
  );

  // Mobile landscape 844x390: hide
  assert.equal(
    shouldShowOrientationGuard({
      coarsePointer: true,
      maxTouchPoints: 5,
      viewportWidth: 844,
      viewportHeight: 390,
      dismissed: false,
    }),
    false
  );

  // Mobile portrait 390x844: show until dismissed
  assert.equal(
    shouldShowOrientationGuard({
      coarsePointer: true,
      maxTouchPoints: 5,
      viewportWidth: 390,
      viewportHeight: 844,
      dismissed: false,
    }),
    true
  );
  assert.equal(
    shouldShowOrientationGuard({
      coarsePointer: true,
      maxTouchPoints: 5,
      viewportWidth: 390,
      viewportHeight: 844,
      dismissed: true,
    }),
    false
  );
});

test('v4.6.2 iOS Safari detection shows fullscreen guidance button in browser mode and fails safely without errors', async () => {
  const iosSafariDoc: VendorFullscreenDocument = {
    fullscreenEnabled: false,
    documentElement: {},
  };
  const iphoneBrowserWin = {
    matchMedia: () => ({ matches: false }),
    navigator: {
      standalone: false,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    },
  };
  const iphoneStandaloneWin = {
    matchMedia: () => ({ matches: false }),
    navigator: {
      standalone: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    },
  };
  const ipadDesktopUaNav = {
    platform: 'MacIntel',
    maxTouchPoints: 5,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
  };

  assert.equal(isIosDevice(iphoneBrowserWin.navigator), true);
  assert.equal(isIosDevice(ipadDesktopUaNav), true);
  assert.equal(isIosDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 5 }), false);
  assert.equal(shouldShowFullscreenButton(iosSafariDoc, iphoneBrowserWin), true);
  assert.equal(shouldShowFullscreenButton(iosSafariDoc, iphoneStandaloneWin), false);
  assert.ok(IOS_FULLSCREEN_HINT.includes('Paylaş → Ana Ekrana Ekle'));

  // Calling toggleAppFullscreen on unsupported iOS Safari must never throw
  const res = await toggleAppFullscreen(iosSafariDoc, {});
  assert.deepEqual(res, { supported: false, active: false, orientationLocked: false });
});

test('v4.6.2 orientation guard covers iPhone SE (667x375), iPhone 14 (844x390), and iPhone 15 (852x393) portrait vs landscape', () => {
  for (const [w, h] of [
    [375, 667],
    [390, 844],
    [393, 852],
  ] as const) {
    assert.equal(
      shouldShowOrientationGuard({
        coarsePointer: true,
        maxTouchPoints: 5,
        viewportWidth: w,
        viewportHeight: h,
        dismissed: false,
      }),
      true
    );
    assert.equal(
      shouldShowOrientationGuard({
        coarsePointer: true,
        maxTouchPoints: 5,
        viewportWidth: h,
        viewportHeight: w,
        dismissed: false,
      }),
      false
    );
  }
});
