import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_SETTINGS } from '../core/SettingsManager';

const ROOT_DIR = process.cwd();

function readProjectFile(relPath: string): string {
  return readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

test('v4.7.7 Minimal RPG HUD removes top-left world card and gates bottom shortcut bar behind default-OFF setting', () => {
  assert.equal(DEFAULT_SETTINGS.showBottomShortcutBar, false);

  const hudSrc = readProjectFile('src/ui/HUD.tsx');
  const appSrc = readProjectFile('src/App.tsx');
  const settingsModalSrc = readProjectFile('src/ui/SettingsModal.tsx');

  // Top-left world/version card removed from in-game HUD, moved to Pause Menu
  assert.equal(hudSrc.includes('data-testid="hud-world-name"'), false);
  assert.ok(appSrc.includes('data-testid="pause-world-name"'));
  assert.ok(appSrc.includes('data-testid="pause-version-label"'));

  // Bottom shortcut strip is opt-in (default OFF) and controlled via SettingsModal
  assert.ok(hudSrc.includes('showBottomShortcutBar = false'));
  assert.ok(hudSrc.includes('showBottomShortcutBar && !isTouchMode'));
  assert.ok(hudSrc.includes('data-testid="hud-bottom-shortcut-bar"'));
  assert.ok(appSrc.includes('showBottomShortcutBar={settings.showBottomShortcutBar}'));
  assert.ok(settingsModalSrc.includes('Alt Kısayol Çubuğunu Göster'));
  assert.ok(settingsModalSrc.includes('data-testid="settings-bottom-shortcut-bar-toggle"'));
});

test('v4.7.7 Minimal RPG HUD keeps vitals, quest tracker, top-right menu, bottom item label, and minimap decluttered', () => {
  const hudSrc = readProjectFile('src/ui/HUD.tsx');
  const minimapSrc = readProjectFile('src/ui/Minimap.tsx');

  // Slim icon-based vitals (no uppercase CAN / MANA header clutter or verbose HAZIR boxes)
  assert.equal(hudSrc.includes('❤ CAN'), false);
  assert.equal(hudSrc.includes('✦ MANA'), false);
  assert.ok(hudSrc.includes('data-testid="hud-hp-value"'));
  assert.ok(hudSrc.includes('data-testid="hud-mana-value"'));
  assert.ok(hudSrc.includes('data-testid="hud-dash-badge"'));
  assert.ok(hudSrc.includes('data-testid="hud-special-badge"'));

  // Collapsible frameless quest tracker without noisy "J · Günlük" header
  assert.ok(hudSrc.includes('data-testid="hud-quest-tracker-toggle"'));
  assert.equal(hudSrc.includes('J · Günlük'), false);

  // Borderless auto-dimming active item label & compact icon+dot smart cursor button
  assert.ok(hudSrc.includes('data-dimmed={itemLabelDimmed'));
  assert.equal(hudSrc.includes('🎯 Akıllı Kazma:'), false);
  assert.ok(hudSrc.includes('data-testid="hud-smart-cursor-toggle"'));

  // Consolidated dev/playtest menu trigger
  assert.ok(hudSrc.includes('data-testid="hud-dev-menu-btn"'));

  // Clean hover-sharpening minimap without noisy header/footer text
  assert.ok(minimapSrc.includes('group-hover:opacity-100'));
  assert.equal(minimapSrc.includes('Taş · {exploration.pins.length} İşaret'), false);
});
