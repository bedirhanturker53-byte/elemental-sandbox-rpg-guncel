import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  getObsoleteCacheNames,
  isPreviewHost,
  PWA_CACHE_NAME,
  PWA_CACHE_PREFIX,
  shouldRegisterServiceWorker,
  validateWebManifest,
} from './pwaLogic';

const ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

test('v4.0.0 shouldRegisterServiceWorker allows registration ONLY in production + secure/localhost context', () => {
  // Never register in development / preview builds
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: false,
      hasServiceWorker: true,
      isSecureContext: true,
      protocol: 'https:',
      hostname: 'example.com',
    }),
    false
  );

  // Never register without browser serviceWorker API
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: false,
      isSecureContext: true,
      protocol: 'https:',
      hostname: 'example.com',
    }),
    false
  );

  // Never register on insecure remote HTTP origins
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: true,
      isSecureContext: false,
      protocol: 'http:',
      hostname: 'play.example.com',
    }),
    false
  );

  // Never register on file: protocol
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: true,
      isSecureContext: true,
      protocol: 'file:',
      hostname: '',
    }),
    false
  );

  // Allow production HTTPS
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: true,
      isSecureContext: true,
      protocol: 'https:',
      hostname: 'elemental-rpg.vercel.app',
    }),
    true
  );

  // Allow production preview on localhost
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: true,
      isSecureContext: false,
      protocol: 'http:',
      hostname: 'localhost',
    }),
    true
  );

  // Never register on Cloud Run / AI Studio preview domains (*.run.app)
  assert.equal(isPreviewHost('ais-pre-abc123.europe-west3.run.app'), true);
  assert.equal(isPreviewHost('ais-dev-abc123.europe-west3.run.app'), true);
  assert.equal(isPreviewHost('elemental-rpg.vercel.app'), false);
  assert.equal(
    shouldRegisterServiceWorker({
      isProd: true,
      hasServiceWorker: true,
      isSecureContext: true,
      protocol: 'https:',
      hostname: 'ais-pre-abc123.europe-west3.run.app',
    }),
    false
  );
});

test('v5.1.5 getObsoleteCacheNames purges older elemental-rpg caches while preserving active cache and foreign caches', () => {
  assert.equal(PWA_CACHE_NAME, 'elemental-rpg-v5.1.5');
  assert.equal(PWA_CACHE_PREFIX, 'elemental-rpg-');

  const existing = [
    'elemental-rpg-v5.1.3',
    'elemental-rpg-v5.1.4',
    'elemental-rpg-v5.1.5',
    'third-party-unrelated-cache',
  ];

  const obsolete = getObsoleteCacheNames(existing, PWA_CACHE_NAME);
  assert.deepEqual(obsolete, ['elemental-rpg-v5.1.3', 'elemental-rpg-v5.1.4']);
});

test('v4.0.2 public/manifest.webmanifest, public/manifest.json, public/sw.js, and local PNG/SVG icons satisfy fullscreen offline PWA contract', () => {
  const manifestWebPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
  const manifestJsonPath = path.join(PUBLIC_DIR, 'manifest.json');
  const swPath = path.join(PUBLIC_DIR, 'sw.js');
  const icon192PngPath = path.join(PUBLIC_DIR, 'icon-192.png');
  const icon512PngPath = path.join(PUBLIC_DIR, 'icon-512.png');
  const icon192SvgPath = path.join(PUBLIC_DIR, 'icon-192.svg');
  const icon512SvgPath = path.join(PUBLIC_DIR, 'icon-512.svg');

  assert.equal(fs.existsSync(manifestWebPath), true, 'public/manifest.webmanifest must exist');
  assert.equal(fs.existsSync(manifestJsonPath), true, 'public/manifest.json must exist');
  assert.equal(fs.existsSync(swPath), true, 'public/sw.js must exist');
  assert.equal(fs.existsSync(icon192PngPath), true, 'public/icon-192.png must exist');
  assert.equal(fs.existsSync(icon512PngPath), true, 'public/icon-512.png must exist');
  assert.equal(fs.existsSync(icon192SvgPath), true, 'public/icon-192.svg must exist');
  assert.equal(fs.existsSync(icon512SvgPath), true, 'public/icon-512.svg must exist');

  // Verify genuine PNG signature and exact 192x192 / 512x512 IHDR dimensions
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png192 = fs.readFileSync(icon192PngPath);
  const png512 = fs.readFileSync(icon512PngPath);
  assert.equal(png192.subarray(0, 8).equals(pngSig), true, 'icon-192.png must have valid PNG signature');
  assert.equal(png192.readUInt32BE(16), 192, 'icon-192.png width must be 192');
  assert.equal(png192.readUInt32BE(20), 192, 'icon-192.png height must be 192');
  assert.equal(png512.subarray(0, 8).equals(pngSig), true, 'icon-512.png must have valid PNG signature');
  assert.equal(png512.readUInt32BE(16), 512, 'icon-512.png width must be 512');
  assert.equal(png512.readUInt32BE(20), 512, 'icon-512.png height must be 512');

  for (const manifestPath of [manifestWebPath, manifestJsonPath]) {
    const manifestRaw: Record<string, unknown> = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    assert.equal(manifestRaw.display, 'fullscreen');
    const validation = validateWebManifest(manifestRaw);
    assert.equal(
      validation.valid,
      true,
      `Manifest validation failed (${path.basename(manifestPath)}): ${validation.errors.join('; ')}`
    );
  }

  const swContent = fs.readFileSync(swPath, 'utf8');
  assert.ok(swContent.includes("const CACHE_NAME = 'elemental-rpg-v5.1.5'"));
  assert.ok(swContent.includes("'./icon-192.png'"));
  assert.ok(swContent.includes("'./icon-512.png'"));
  assert.ok(swContent.includes('caches.delete'));
  assert.ok(swContent.includes("'.run.app'"));
  assert.ok(swContent.includes("'/@vite'"));
  assert.ok(swContent.includes("'/src/'"));
  assert.ok(swContent.includes("request.mode === 'navigate'"));
  assert.ok(!/https?:\/\//i.test(swContent), 'sw.js must not reference external URLs');

  const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('rel="apple-touch-icon" href="./icon-192.png"'));
  assert.ok(indexHtml.includes('maximum-scale=1.0, user-scalable=no, viewport-fit=cover'));
  assert.ok(indexHtml.includes('name="apple-mobile-web-app-capable" content="yes"'));
  assert.ok(indexHtml.includes('name="apple-mobile-web-app-status-bar-style" content="black-translucent"'));

  // Negative check: validateWebManifest rejects external icon URLs and non-fullscreen display modes
  const badValidation = validateWebManifest({
    name: 'Elemental Sandbox RPG',
    short_name: 'Elemental RPG',
    display: 'browser',
    orientation: 'portrait',
    background_color: '#000000',
    theme_color: '#000000',
    start_url: './',
    scope: './',
    icons: [{ src: 'https://cdn.example.com/icon.png', sizes: '192x192', type: 'image/png' }],
  });
  assert.equal(badValidation.valid, false);
  assert.ok(badValidation.errors.length >= 4);
});
