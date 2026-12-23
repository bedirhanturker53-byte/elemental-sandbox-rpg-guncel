import { ErrorLogger } from './ErrorLogger';

export const PWA_CACHE_PREFIX = 'elemental-rpg-';
export const PWA_CACHE_NAME = 'elemental-rpg-v4.6.3';
export const PWA_SW_URL = './sw.js';

export interface ServiceWorkerEnvironment {
  readonly isProd: boolean;
  readonly hasServiceWorker: boolean;
  readonly isSecureContext: boolean;
  readonly protocol?: string;
  readonly hostname?: string;
}

export interface WebManifestIconEntry {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose?: string;
}

export interface WebManifestValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

function isLocalhostHost(hostname?: string): boolean {
  if (!hostname) {
    return false;
  }
  const normalized = hostname.trim().toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '[::1]';
}

/**
 * Determines whether registering the production PWA service worker is safe.
 * Strictly disabled in development builds so Vite dev / AI Studio preview never caches stale bundles.
 */
export function shouldRegisterServiceWorker(env: ServiceWorkerEnvironment): boolean {
  if (!env.isProd || !env.hasServiceWorker) {
    return false;
  }
  if (env.protocol && env.protocol !== 'https:' && env.protocol !== 'http:') {
    return false;
  }
  if (env.isSecureContext) {
    return true;
  }
  return isLocalhostHost(env.hostname);
}

/**
 * Returns obsolete Elemental RPG cache keys to purge during Service Worker activation,
 * preserving the active version cache and leaving unrelated origin caches untouched.
 */
export function getObsoleteCacheNames(
  existingCacheNames: readonly string[],
  currentCacheName: string = PWA_CACHE_NAME
): string[] {
  return existingCacheNames.filter(
    (name) => name.startsWith(PWA_CACHE_PREFIX) && name !== currentCacheName
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isExternalUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim()) || value.trim().startsWith('//');
}

/**
 * Validates that public/manifest.webmanifest and public/manifest.json match all v4.0.2 local-only fullscreen PWA requirements.
 */
export function validateWebManifest(raw: unknown): WebManifestValidationResult {
  const errors: string[] = [];
  if (!isPlainRecord(raw)) {
    return { valid: false, errors: ['Manifest nesnesi geçerli değil.'] };
  }

  const requireString = (field: string, expected?: string): string | null => {
    const val = raw[field];
    if (typeof val !== 'string' || val.trim().length === 0) {
      errors.push(`Eksik veya boş alan: ${field}`);
      return null;
    }
    if (expected !== undefined && val !== expected) {
      errors.push(`${field} değeri "${expected}" olmalı (bulunan: "${val}").`);
    }
    return val;
  };

  requireString('name', 'Elemental Sandbox RPG');
  requireString('short_name', 'Elemental RPG');
  requireString('display', 'fullscreen');
  requireString('orientation', 'landscape');
  requireString('background_color', '#0b1120');
  requireString('theme_color', '#0f172a');
  requireString('start_url', './');
  requireString('scope', './');

  if (
    !Array.isArray(raw.display_override) ||
    !raw.display_override.includes('fullscreen') ||
    !raw.display_override.includes('standalone')
  ) {
    errors.push('display_override alanı ["fullscreen", "standalone"] içermeli.');
  }

  if (!Array.isArray(raw.icons) || raw.icons.length < 2) {
    errors.push('En az 192x192 ve 512x512 yerel ikon tanımlı olmalı.');
  } else {
    let has192Png = false;
    let has512Png = false;
    for (const icon of raw.icons) {
      if (!isPlainRecord(icon)) {
        errors.push('Geçersiz ikon girdisi.');
        continue;
      }
      const src = typeof icon.src === 'string' ? icon.src : '';
      const sizes = typeof icon.sizes === 'string' ? icon.sizes : '';
      const type = typeof icon.type === 'string' ? icon.type : '';
      if (src.length === 0 || isExternalUrl(src)) {
        errors.push(`İkon src yerel olmalı: "${src}"`);
      }
      if (type.length === 0) {
        errors.push(`İkon type eksik: "${src}"`);
      }
      if (sizes.includes('192x192') && type === 'image/png') {
        has192Png = true;
      }
      if (sizes.includes('512x512') && type === 'image/png') {
        has512Png = true;
      }
    }
    if (!has192Png) {
      errors.push('192x192 PNG ikon eksik.');
    }
    if (!has512Png) {
      errors.push('512x512 PNG ikon eksik.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Registers public/sw.js safely on window load in production environments only.
 */
export function registerPwaServiceWorker(isProd: boolean): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return;
  }

  const allowed = shouldRegisterServiceWorker({
    isProd,
    hasServiceWorker: 'serviceWorker' in navigator,
    isSecureContext: window.isSecureContext,
    protocol: window.location?.protocol,
    hostname: window.location?.hostname,
  });

  if (!allowed) {
    return;
  }

  const doRegister = () => {
    void navigator.serviceWorker
      .register(PWA_SW_URL, { scope: './' })
      .catch((err: unknown) => {
        ErrorLogger.capture('PWA.registerServiceWorker', err);
      });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}
