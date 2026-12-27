import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const UI_DIR = path.resolve(process.cwd(), 'src/ui');

function readUiFile(relPath: string): string {
  return fs.readFileSync(path.join(UI_DIR, relPath), 'utf-8');
}

const MODAL_FILES = [
  'CraftingModal.tsx',
  'InventoryModal.tsx',
  'QuestJournalModal.tsx',
  'SpellbookModal.tsx',
  'NPCModal.tsx',
  'components/HeroPaperDoll.tsx',
] as const;

test('v4.7.8: all 5 RPG modals and HeroPaperDoll eliminate sub-12px arbitrary micro-text classes', () => {
  const sub12Pattern = /text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/g;
  for (const file of MODAL_FILES) {
    const src = readUiFile(file);
    const matches = src.match(sub12Pattern) ?? [];
    assert.deepEqual(
      matches,
      [],
      `${file} should not contain <12px arbitrary font sizes, found: ${matches.join(', ')}`,
    );
  }
});

test('v4.7.8: all 5 RPG modals remove verbose subtitles and long bottom shortcut strips', () => {
  const crafting = readUiFile('CraftingModal.tsx');
  const inventory = readUiFile('InventoryModal.tsx');
  const quest = readUiFile('QuestJournalModal.tsx');
  const spellbook = readUiFile('SpellbookModal.tsx');
  const npc = readUiFile('NPCModal.tsx');

  assert.equal(crafting.includes('Anlık Arama · Hızlı Üretim'), false);
  assert.equal(crafting.includes('Çift Tık: Hızlı Üret'), false);

  assert.equal(inventory.includes('Shift+Tık: Kuşan/Sadak'), false);
  assert.equal(inventory.includes('Ekipman · Depolama · Zırh Setleri · Savaş İstatistikleri'), false);

  assert.equal(quest.includes('Sandbox özgürlüğü korunur'), false);
  assert.equal(quest.includes('Kısayol: J · Esc'), false);

  assert.equal(spellbook.includes('6 Element · 24 Büyü · Q / E / R / F'), false);
  assert.equal(spellbook.includes('B veya Esc: Büyü Kitabını Kapat'), false);

  assert.equal(npc.includes('Konut · Mutluluk · Ticaret · Ekipman Yeniden Dövme'), false);
  assert.equal(npc.includes('Kısayol: N · Esc'), false);
});

test('v4.7.8: CraftingModal uses single-row horizontal station strip and expandable quality details', () => {
  const crafting = readUiFile('CraftingModal.tsx');

  assert.equal(crafting.includes('data-testid="crafting-station-strip"'), true);
  assert.equal(crafting.includes('flex-nowrap'), true);
  assert.equal(crafting.includes('overflow-x-auto'), true);
  assert.equal(crafting.includes('data-testid="crafting-quality-details-toggle"'), true);
  assert.equal(crafting.includes('data-testid="crafting-quality-details-popover"'), true);
});

test('v4.7.8: InventoryModal moves inline empty-slot and delete-hint prose into tooltips', () => {
  const inventory = readUiFile('InventoryModal.tsx');

  assert.equal(inventory.includes('Boş — Kazma tutarken mağara ışığı'), false);
  assert.equal(inventory.includes('Ctrl/Alt+Tık ile tıkla-sil veya silme yuvasına sürükle'), false);
  assert.equal(inventory.includes('data-testid="inventory-quick-trash-toggle"'), true);
  assert.equal(inventory.includes('data-testid="inventory-trash-slot"'), true);
});

test('v4.7.8: QuestJournalModal replaces wide tutorial banner with compact header button', () => {
  const quest = readUiFile('QuestJournalModal.tsx');

  assert.equal(quest.includes('data-testid="quest-tutorial-banner"'), false);
  assert.equal(quest.includes('data-testid="quest-tutorial-restart-btn"'), true);
});

test('v4.7.8: SpellbookModal replaces wide catalyst banner with compact synergy badge and removes repetitive assign button', () => {
  const spellbook = readUiFile('SpellbookModal.tsx');

  assert.equal(spellbook.includes('data-testid="spellbook-catalyst-banner"'), false);
  assert.equal(spellbook.includes('Yuvasına Ata'), false);
  assert.equal(spellbook.includes('data-testid="spellbook-synergy-badge"'), true);
  assert.equal(spellbook.includes('? Sinerji'), true);
  assert.equal(spellbook.includes('spellbook-assign-'), true);
});

test('v4.7.8: NPCModal displays compact happiness status badges and balanced housing checklist', () => {
  const npc = readUiFile('NPCModal.tsx');

  assert.equal(npc.includes('data-testid="npc-happiness-badges"'), true);
  assert.equal(npc.includes('Biyom'), true);
  assert.equal(npc.includes('Oda'), true);
  assert.equal(npc.includes('Komşu'), true);
  assert.equal(npc.includes('Konut Gereksinimleri'), true);
});
