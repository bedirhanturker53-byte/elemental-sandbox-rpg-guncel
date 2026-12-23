import { useMemo, useState } from 'react';
import { eventBus, type KeyBindings } from '../core/EventBus';
import { getElementById } from '../data/ElementRegistry';
import {
  getAllSpells,
  getSpellById,
  getSpellsByElement,
} from '../data/SpellRegistry';
import type {
  CombatStateSnapshot,
  PlayableElementId,
  StatusEffectId,
} from '../data/types';
import { formatKeyCodeLabel } from '../core/SettingsManager';
import { ELEMENT_REACTION_GUIDE } from '../systems/elementReactionLogic';
import { PixelIcon } from './PixelIcon';
import { RpgModalShell } from './components/RpgModalShell';

interface SpellbookModalProps {
  readonly open?: boolean;
  readonly combat: CombatStateSnapshot;
  readonly keyBindings: KeyBindings;
  readonly onClose: () => void;
}

const PLAYABLE_ELEMENTS: readonly PlayableElementId[] = [
  'fire',
  'water',
  'earth',
  'air',
  'frost',
  'lightning',
];

const ELEMENT_EMOJI: Readonly<Record<PlayableElementId, string>> = {
  fire: '🔥',
  water: '💧',
  earth: '🪨',
  air: '🌪',
  frost: '❄️',
  lightning: '⚡',
};

const EFFECT_TYPE_LABELS: Readonly<Record<string, string>> = {
  projectile: 'Mermi',
  self_shield: 'Kalkan',
  ground_burst: 'Alan Patlaması',
  wave: 'Dalga',
  ring: 'Çember',
  barrier: 'Bariyer',
  leap: 'Sıçrama',
  chain: 'Zincir',
  sky_strike: 'Gök Yıldırımı',
};

const STATUS_BADGE_META: Readonly<
  Record<StatusEffectId, { readonly label: string; readonly color: string }>
> = {
  burning: { label: 'Yanma', color: '#fb923c' },
  wet: { label: 'Islak', color: '#38bdf8' },
  stunned: { label: 'Sersemletme', color: '#facc15' },
  knockback: { label: 'Geri İtme', color: '#cbd5e1' },
  slow: { label: 'Yavaşlatma', color: '#a3e635' },
  poisoned: { label: 'Zehir', color: '#4ade80' },
  shielded: { label: 'Kalkan', color: '#93c5fd' },
  chilled: { label: 'Üşüme', color: '#67e8f9' },
  frozen: { label: 'Donma', color: '#a5f3fc' },
  shocked: { label: 'Şok', color: '#fde047' },
};

const SLOT_INDICES: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];

export function SpellbookModal({
  open = true,
  combat,
  keyBindings,
  onClose,
}: SpellbookModalProps) {
  const [activeTab, setActiveTab] = useState<PlayableElementId>('fire');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<0 | 1 | 2 | 3>(0);
  const [showReactions, setShowReactions] = useState(false);

  const unlockedSpellIds = combat.unlockedSpellIds ?? [];
  const unlockedSet = useMemo(() => new Set(unlockedSpellIds), [unlockedSpellIds]);

  const slotKeyLabels = useMemo(
    () => [
      formatKeyCodeLabel(keyBindings.spell1),
      formatKeyCodeLabel(keyBindings.spell2),
      formatKeyCodeLabel(keyBindings.spell3),
      formatKeyCodeLabel(keyBindings.spell4),
    ],
    [keyBindings]
  );

  const tabSpells = useMemo(() => getSpellsByElement(activeTab), [activeTab]);
  const totalSpells = useMemo(() => getAllSpells().length, []);
  const activeElementMeta = getElementById(activeTab);
  const activeElementColor = activeElementMeta?.colorHex ?? '#38bdf8';

  if (!open) {
    return null;
  }

  const handleEquipSpell = (slotIndex: 0 | 1 | 2 | 3, spellId: string) => {
    eventBus.emit('UI_COMMAND', {
      type: 'SPELL_EQUIP_SLOT',
      slotIndex,
      spellId,
    });
  };

  return (
    <RpgModalShell
      open={open}
      testId="spellbook-modal"
      closeBtnTestId="spellbook-close-btn"
      icon={<span className="text-base">📖</span>}
      title="Elemental Büyü Kitabı"
      subtitle="6 Element · 24 Büyü · Q / E / R / F Aktif Yuvalarına Tek Tıkla Ata"
      accentHex={activeElementColor}
      maxWidthClass="max-w-5xl"
      onClose={onClose}
      headerRight={
        <div className="flex items-center gap-1.5">
          <span
            data-testid="spellbook-unlocked-counter"
            className="border border-[#3b527a] bg-[#0b1426] px-2 py-1 font-mono text-[11px] font-extrabold text-[#fde68a]"
          >
            {unlockedSpellIds.length}/{totalSpells} Açık
          </span>
          <button
            type="button"
            data-testid="spellbook-reaction-toggle"
            onClick={() => setShowReactions((prev) => !prev)}
            className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              showReactions
                ? 'border-[#facc15] bg-[#423209] text-[#fef08a]'
                : 'border-[#3a5178] bg-[#13203a] text-[#cfe0f7] hover:border-[#facc15]/70 hover:text-white'
            }`}
          >
            ⚡ Reaksiyon Rehberi ({ELEMENT_REACTION_GUIDE.length}) {showReactions ? '▲' : '▼'}
          </button>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#9cb3d4]">
          <span>
            Hedef yuva seç:{' '}
            <strong className="font-mono text-[#fef08a]">
              {slotKeyLabels[selectedSlotIndex]}
            </strong>{' '}
            · İstersen doğrudan kart üzerindeki Q / E / R / F butonlarına bas.
          </span>
          <span className="font-mono text-[10px] text-[#7c95ba]">
            B veya Esc: Büyü Kitabını Kapat
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-3 p-3 sm:p-4">
        {/* v3.0.0 Staff Catalyst Synergy Banner */}
        <section
          data-testid="spellbook-catalyst-banner"
          className={`flex flex-wrap items-center justify-between gap-2 border px-3 py-2 text-[11px] ${
            combat.activeCatalyst
              ? 'border-[#a855f7]/80 bg-[#1a1033]/95 text-[#ede9fe]'
              : 'border-[#2c3f63] bg-[#0c162b]/90 text-[#9cb3d4]'
          }`}
        >
          {combat.activeCatalyst ? (
            <>
              <div className="flex items-center gap-2 font-bold">
                <span className="text-sm">🪄</span>
                <span className="text-[#f5d0fe]">Aktif Katalizör: {combat.activeCatalyst.itemName}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] font-bold">
                {combat.activeCatalyst.element !== 'all' &&
                  combat.activeCatalyst.elementSpellDamageBonusPct > 0 && (
                    <span className="border border-[#f59e0b]/60 bg-[#2d1c07] px-1.5 py-0.5 text-[#fde68a]">
                      {getElementById(combat.activeCatalyst.element)?.name ??
                        combat.activeCatalyst.element}{' '}
                      +%{combat.activeCatalyst.elementSpellDamageBonusPct}
                    </span>
                  )}
                {combat.activeCatalyst.allSpellDamageBonusPct > 0 && (
                  <span className="border border-[#a855f7]/60 bg-[#271147] px-1.5 py-0.5 text-[#d8b4fe]">
                    Tüm Büyüler +%{combat.activeCatalyst.allSpellDamageBonusPct}
                  </span>
                )}
                {combat.activeCatalyst.manaCostReductionPct > 0 && (
                  <span className="border border-[#38bdf8]/60 bg-[#0b2338] px-1.5 py-0.5 text-[#7dd3fc]">
                    -%{combat.activeCatalyst.manaCostReductionPct} Mana
                  </span>
                )}
                {combat.activeCatalyst.cooldownReductionPct > 0 && (
                  <span className="border border-[#22c55e]/60 bg-[#0c2919] px-1.5 py-0.5 text-[#86efac]">
                    -%{combat.activeCatalyst.cooldownReductionPct} Bekleme
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm">🪄</span>
              <span>
                <strong className="text-[#e2e8f0]">Asa Sinerjisi:</strong> Elinde bir{' '}
                <span className="font-semibold text-[#d8b4fe]">Katalizör Asası</span> tutarken
                Q/E/R/F büyüleri ekstra hasar, Mana indirimi ve bekleme süresi avantajı kazanır.
                Bağımsız sol-tık büyüsü için <span className="font-semibold text-[#7dd3fc]">Büyü Kitabı (Grimoire)</span> kullan!
              </span>
            </div>
          )}
        </section>

        {/* TIER 1: Active 4-Slot Spell Bar (Q / E / R / F) */}
        <section className="rpg-subpanel p-2.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#f2b749]">
              Aktif Büyü Yuvaları (Tıkla &amp; Hedef Yuva Seç)
            </h3>
            <span className="font-mono text-[10px] text-[#93c5fd]">
              Aktif Hedef: Yuva {slotKeyLabels[selectedSlotIndex]}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SLOT_INDICES.map((slotIdx) => {
              const slotView = combat.activeSpells[slotIdx];
              const spell = slotView?.spellId ? getSpellById(slotView.spellId) : undefined;
              const elMeta = spell ? getElementById(spell.element as PlayableElementId) : undefined;
              const isSelected = selectedSlotIndex === slotIdx;

              return (
                <button
                  key={`active-spell-${slotIdx}`}
                  type="button"
                  data-testid={`spellbook-slot-${slotIdx}`}
                  onClick={() => setSelectedSlotIndex(slotIdx)}
                  style={{
                    borderColor: isSelected
                      ? '#f2b749'
                      : elMeta
                        ? `${elMeta.colorHex}85`
                        : '#2a3e60',
                    boxShadow: isSelected
                      ? 'inset 0 0 0 1px rgba(254,240,138,0.45), 0 0 12px rgba(242,183,73,0.28)'
                      : elMeta
                        ? `inset 0 0 10px ${elMeta.colorHex}1c`
                        : undefined,
                  }}
                  className="flex cursor-pointer items-center gap-2.5 border-2 bg-[#0a1325] p-2 text-left transition-colors hover:bg-[#101e38]"
                >
                  <div
                    className="relative flex h-11 w-11 shrink-0 items-center justify-center border bg-[#070e1c]"
                    style={{ borderColor: elMeta ? elMeta.colorHex : '#334a6e' }}
                  >
                    <span className="absolute -left-1 -top-1 border border-[#f2b749] bg-[#2a1d08] px-1 font-mono text-[9.5px] font-extrabold text-[#fef08a]">
                      {slotKeyLabels[slotIdx]}
                    </span>
                    {spell ? (
                      <PixelIcon
                        iconKey={spell.iconKey}
                        size={28}
                        alt={spell.name}
                        className="pixel-icon"
                      />
                    ) : (
                      <span className="text-xs text-[#4f678c]">—</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-extrabold text-white">
                      {spell ? spell.name : 'Boş Yuva'}
                    </div>
                    {spell && elMeta ? (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px]">
                        <span style={{ color: elMeta.colorHex }}>{elMeta.name}</span>
                        <span className="text-[#60a5fa]">{spell.manaCost} MP</span>
                        <span className="text-[#9cb3d4]">
                          {(spell.cooldownMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[10px] text-[#6d85aa]">Büyü seçip ata</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* TIER 2 (Collapsible): 8-Element Reaction Guide */}
        {showReactions && (
          <section
            data-testid="spellbook-reaction-guide"
            className="border-2 border-[#eab308]/55 bg-[#12192b] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#fde047]">
                ⚡ 8 Element Reaksiyon Komboları
              </h3>
              <span className="text-[10px] text-[#9cb3d4]">
                Önce durum etkisini uygula, ardından tetikleyici elementle vur!
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {ELEMENT_REACTION_GUIDE.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1 border bg-[#091121] p-2"
                  style={{ borderColor: `${entry.colorHex}75` }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[11px] font-extrabold"
                      style={{ color: entry.colorHex }}
                    >
                      {entry.icon} {entry.title}
                    </span>
                  </div>
                  <div className="border border-[#2b3f63] bg-[#0f1a30] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#e2e8f0]">
                    {entry.formula}
                  </div>
                  <p className="text-[10px] leading-snug text-[#a9bedb]">{entry.effectSummary}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TIER 3: 6 Element Tabs + 2x2 Spell Cards */}
        <section className="flex flex-col gap-2.5">
          {/* 6 Element Tabs */}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {PLAYABLE_ELEMENTS.map((elId) => {
              const el = getElementById(elId);
              const colorHex = el?.colorHex ?? '#60a5fa';
              const elName = el?.name ?? elId;
              const elSpells = getSpellsByElement(elId);
              const unlockedInEl = elSpells.filter((s) => unlockedSet.has(s.id)).length;
              const isTabActive = activeTab === elId;
              return (
                <button
                  key={elId}
                  type="button"
                  data-testid={`spellbook-tab-${elId}`}
                  onClick={() => setActiveTab(elId)}
                  style={{
                    borderColor: isTabActive ? colorHex : '#2a3e60',
                    backgroundColor: isTabActive ? `${colorHex}22` : '#0c1528',
                    boxShadow: isTabActive ? `inset 0 0 12px ${colorHex}26` : undefined,
                  }}
                  className="flex cursor-pointer items-center justify-between gap-1 border-2 px-2.5 py-1.5 text-left transition-colors hover:brightness-110"
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-xs font-extrabold">
                    <span>{ELEMENT_EMOJI[elId]}</span>
                    <span
                      className="truncate"
                      style={{ color: isTabActive ? '#ffffff' : colorHex }}
                    >
                      {elName}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-bold text-[#b6cae6]">
                    {unlockedInEl}/{elSpells.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 2x2 Element Spell Cards */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {tabSpells.map((spell) => {
              const isUnlocked = unlockedSet.has(spell.id);
              const equippedSlotIdx = combat.activeSpells.findIndex(
                (slot) => slot.spellId === spell.id
              );
              const primaryStatus = spell.statusEffectId
                ? STATUS_BADGE_META[spell.statusEffectId]
                : undefined;
              const secondaryStatus = spell.secondaryStatusEffectId
                ? STATUS_BADGE_META[spell.secondaryStatusEffectId]
                : undefined;

              return (
                <article
                  key={spell.id}
                  data-testid={`spellbook-card-${spell.id}`}
                  style={{
                    borderColor:
                      equippedSlotIdx !== -1
                        ? '#f2b749'
                        : isUnlocked
                          ? `${activeElementColor}70`
                          : '#263652',
                  }}
                  className={`flex flex-col justify-between gap-2 border-2 p-3 ${
                    isUnlocked ? 'bg-[#0c162a]' : 'bg-[#080f1d] opacity-80'
                  }`}
                >
                  {/* Card Top Row */}
                  <div className="flex items-start gap-2.5">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center border-2 bg-[#070e1c]"
                      style={{
                        borderColor: isUnlocked ? activeElementColor : '#324566',
                        boxShadow: isUnlocked
                          ? `inset 0 0 10px ${activeElementColor}28`
                          : undefined,
                      }}
                    >
                      <PixelIcon
                        iconKey={spell.iconKey}
                        size={32}
                        alt={spell.name}
                        className={`pixel-icon ${!isUnlocked ? 'grayscale opacity-50' : ''}`}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <h4 className="truncate text-sm font-extrabold text-white">
                          {spell.name}
                        </h4>
                        {equippedSlotIdx !== -1 ? (
                          <span className="border border-[#f2b749] bg-[#3b290c] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#fef08a]">
                            Aktif: {slotKeyLabels[equippedSlotIdx]}
                          </span>
                        ) : !isUnlocked ? (
                          <span className="border border-[#475569] bg-[#161f32] px-1.5 py-0.5 text-[10px] font-bold text-[#94a3b8]">
                            🔒 Kilitli
                          </span>
                        ) : (
                          <span className="border border-[#2b3f63] bg-[#0e1b33] px-1.5 py-0.5 text-[10px] font-semibold text-[#9cb3d4]">
                            {EFFECT_TYPE_LABELS[spell.effectType] ?? spell.effectType}
                          </span>
                        )}
                      </div>

                      {/* Stat chips */}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="border border-[#1d4ed8]/60 bg-[#0d1f44] px-1.5 py-0.5 font-bold text-[#93c5fd]">
                          ✦ {spell.manaCost} MP
                        </span>
                        <span className="border border-[#334155] bg-[#0d1729] px-1.5 py-0.5 font-bold text-[#cbd5e1]">
                          ⏱ {(spell.cooldownMs / 1000).toFixed(1)}s
                        </span>
                        {spell.baseDamage > 0 && (
                          <span className="border border-[#b91c1c]/60 bg-[#2e1015] px-1.5 py-0.5 font-bold text-[#fca5a5]">
                            ⚔ {spell.baseDamage} Hasar
                          </span>
                        )}
                        {primaryStatus && (
                          <span
                            className="border px-1.5 py-0.5 font-sans font-bold"
                            style={{
                              borderColor: `${primaryStatus.color}70`,
                              color: primaryStatus.color,
                              backgroundColor: `${primaryStatus.color}16`,
                            }}
                          >
                            {primaryStatus.label}
                          </span>
                        )}
                        {secondaryStatus && (
                          <span
                            className="border px-1.5 py-0.5 font-sans font-bold"
                            style={{
                              borderColor: `${secondaryStatus.color}70`,
                              color: secondaryStatus.color,
                              backgroundColor: `${secondaryStatus.color}16`,
                            }}
                          >
                            {secondaryStatus.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Description + Reaction Hint */}
                  <div className="space-y-1">
                    <p className="text-[11px] leading-snug text-[#bfd0e8]">{spell.description}</p>
                    {spell.reactionHint && (
                      <p className="text-[10px] font-semibold text-[#fde68a]">
                        ⚡ {spell.reactionHint}
                      </p>
                    )}
                  </div>

                  {/* Footer Action: Locked condition OR 1-Click Q/E/R/F Assign Buttons */}
                  {!isUnlocked ? (
                    <div className="border border-[#334155] bg-[#0a1222] px-2 py-1.5 text-[10.5px] text-[#94a3b8]">
                      <span className="font-bold text-[#fbbf24]">Kilit Açma:</span>{' '}
                      {spell.unlockConditionText ?? 'Keşif veya seviye ile açılır.'}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#1e304f] pt-2">
                      <button
                        type="button"
                        data-testid={`spellbook-equip-${spell.id}`}
                        onClick={() => handleEquipSpell(selectedSlotIndex, spell.id)}
                        className="rpg-btn-gold cursor-pointer px-2.5 py-1 text-[11px] font-extrabold"
                      >
                        {slotKeyLabels[selectedSlotIndex]} Yuvasına Ata
                      </button>

                      <div className="flex items-center gap-1">
                        {SLOT_INDICES.map((sIdx) => {
                          const isHere = equippedSlotIdx === sIdx;
                          return (
                            <button
                              key={`${spell.id}-assign-${sIdx}`}
                              type="button"
                              onClick={() => handleEquipSpell(sIdx, spell.id)}
                              title={`${spell.name} büyüsünü ${slotKeyLabels[sIdx]} yuvasına ata`}
                              className={`h-6 w-6 cursor-pointer border font-mono text-[10px] font-extrabold transition-colors ${
                                isHere
                                  ? 'border-[#f2b749] bg-[#4a330c] text-[#fef08a]'
                                  : 'border-[#2f456b] bg-[#0e1a30] text-[#b4c8e4] hover:border-[#60a5fa] hover:text-white'
                              }`}
                            >
                              {slotKeyLabels[sIdx]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </RpgModalShell>
  );
}
