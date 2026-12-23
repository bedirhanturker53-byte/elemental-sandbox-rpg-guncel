/**
 * v4.0.2 — Fullscreen & Landscape Orientation Lock helpers.
 * Safe across Android Chrome, Desktop Chromium/Firefox, and iOS Safari (zero uncaught errors).
 */

export interface VendorFullscreenDocument {
  readonly fullscreenEnabled?: boolean;
  readonly webkitFullscreenEnabled?: boolean;
  readonly fullscreenElement?: Element | null;
  readonly webkitFullscreenElement?: Element | null;
  readonly documentElement?: VendorFullscreenElement | null;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export interface VendorFullscreenElement {
  requestFullscreen?: () => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export interface ScreenOrientationLike {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void> | void;
  unlock?: () => void;
}

export interface VendorScreenLike {
  readonly orientation?: ScreenOrientationLike;
}

export interface NavigatorCheckLike {
  readonly standalone?: boolean;
  readonly userAgent?: string;
  readonly platform?: string;
  readonly maxTouchPoints?: number;
}

export interface StandaloneCheckWindow {
  readonly matchMedia?: (query: string) => { readonly matches: boolean };
  readonly navigator?: NavigatorCheckLike;
}

export const IOS_FULLSCREEN_HINT = "iPhone'da tam ekran için: Paylaş → Ana Ekrana Ekle";

export interface FullscreenToggleResult {
  readonly supported: boolean;
  readonly active: boolean;
  readonly orientationLocked: boolean;
}

export interface OrientationGuardInput {
  readonly coarsePointer: boolean;
  readonly maxTouchPoints: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly dismissed: boolean;
}

export function isRunningStandalonePwa(
  win: StandaloneCheckWindow | undefined = typeof window !== 'undefined'
    ? (window as unknown as StandaloneCheckWindow)
    : undefined
): boolean {
  if (!win) {
    return false;
  }
  const matchesStandalone =
    typeof win.matchMedia === 'function'
      ? win.matchMedia('(display-mode: standalone)').matches ||
        win.matchMedia('(display-mode: fullscreen)').matches
      : false;
  return matchesStandalone || win.navigator?.standalone === true;
}

export function isFullscreenSupported(
  doc: VendorFullscreenDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as VendorFullscreenDocument)
    : undefined
): boolean {
  if (!doc || !doc.documentElement) {
    return false;
  }
  const hasRequestFn =
    typeof doc.documentElement.requestFullscreen === 'function' ||
    typeof doc.documentElement.webkitRequestFullscreen === 'function';
  if (!hasRequestFn) {
    return false;
  }
  if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled !== true) {
    return false;
  }
  return true;
}

export function isDocumentFullscreen(
  doc: VendorFullscreenDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as VendorFullscreenDocument)
    : undefined
): boolean {
  if (!doc) {
    return false;
  }
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

export function isIosDevice(
  nav: NavigatorCheckLike | undefined = typeof navigator !== 'undefined'
    ? (navigator as unknown as NavigatorCheckLike)
    : undefined
): boolean {
  if (!nav) {
    return false;
  }
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return true;
  }
  return nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1;
}

export function shouldShowFullscreenButton(
  doc: VendorFullscreenDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as VendorFullscreenDocument)
    : undefined,
  win: StandaloneCheckWindow | undefined = typeof window !== 'undefined'
    ? (window as unknown as StandaloneCheckWindow)
    : undefined
): boolean {
  if (isRunningStandalonePwa(win)) {
    return false;
  }
  return isFullscreenSupported(doc) || isIosDevice(win?.navigator);
}

export async function tryLockLandscapeOrientation(
  scr: VendorScreenLike | undefined = typeof screen !== 'undefined'
    ? (screen as unknown as VendorScreenLike)
    : undefined
): Promise<boolean> {
  const orientation = scr?.orientation;
  const lockFn = orientation?.lock;
  if (!orientation || typeof lockFn !== 'function') {
    return false;
  }
  try {
    await lockFn.call(orientation, 'landscape');
    return true;
  } catch (err: unknown) {
    // Expected on desktop browsers, iOS Safari, or embedded iframes without orientation lock support.
    return Boolean(err && false);
  }
}

export function tryUnlockOrientation(
  scr: VendorScreenLike | undefined = typeof screen !== 'undefined'
    ? (screen as unknown as VendorScreenLike)
    : undefined
): boolean {
  const orientation = scr?.orientation;
  const unlockFn = orientation?.unlock;
  if (!orientation || typeof unlockFn !== 'function') {
    return false;
  }
  try {
    unlockFn.call(orientation);
    return true;
  } catch (err: unknown) {
    return Boolean(err && false);
  }
}

export async function toggleAppFullscreen(
  doc: VendorFullscreenDocument | undefined = typeof document !== 'undefined'
    ? (document as unknown as VendorFullscreenDocument)
    : undefined,
  scr: VendorScreenLike | undefined = typeof screen !== 'undefined'
    ? (screen as unknown as VendorScreenLike)
    : undefined
): Promise<FullscreenToggleResult> {
  if (!isFullscreenSupported(doc) || !doc || !doc.documentElement) {
    return { supported: false, active: false, orientationLocked: false };
  }

  if (isDocumentFullscreen(doc)) {
    try {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
      tryUnlockOrientation(scr);
      return { supported: true, active: false, orientationLocked: false };
    } catch (err: unknown) {
      return {
        supported: true,
        active: isDocumentFullscreen(doc) && Boolean(err !== undefined),
        orientationLocked: false,
      };
    }
  }

  try {
    if (typeof doc.documentElement.requestFullscreen === 'function') {
      await doc.documentElement.requestFullscreen();
    } else if (typeof doc.documentElement.webkitRequestFullscreen === 'function') {
      await doc.documentElement.webkitRequestFullscreen();
    }
    const orientationLocked = await tryLockLandscapeOrientation(scr);
    return { supported: true, active: true, orientationLocked };
  } catch (err: unknown) {
    return {
      supported: true,
      active: isDocumentFullscreen(doc) && Boolean(err !== undefined),
      orientationLocked: false,
    };
  }
}

/**
 * Pure check for the mobile portrait orientation guard overlay:
 * - NEVER appears on desktop viewports or non-touch devices.
 * - Appears ONLY on touch small screens held in portrait (height > width) until dismissed.
 */
export function shouldShowOrientationGuard(input: OrientationGuardInput): boolean {
  if (input.dismissed) {
    return false;
  }
  const isTouchMobile =
    (input.coarsePointer || input.maxTouchPoints > 0) && input.viewportWidth < 768;
  if (!isTouchMobile) {
    return false;
  }
  return input.viewportHeight > input.viewportWidth;
}
