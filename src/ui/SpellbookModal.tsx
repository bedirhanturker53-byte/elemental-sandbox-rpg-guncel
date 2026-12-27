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

  const catalystTooltip = combat.activeCatalyst
    ? [
        `Aktif Katalizör: ${combat.activeCatalyst.itemName}`,
        combat.activeCatalyst.element !== 'all' &&
        combat.activeCatalyst.elementSpellDamageBonusPct > 0
          ? `${getElementById(combat.activeCatalyst.element)?.name ?? combat.activeCatalyst.element} +%${combat.activeCatalyst.elementSpellDamageBonusPct}`
          : null,
        combat.activeCatalyst.allSpellDamageBonusPct > 0
          ? `Tüm Büyüler +%${combat.activeCatalyst.allSpellDamageBonusPct}`
          : null,
        combat.activeCatalyst.manaCostReductionPct > 0
          ? `-%${combat.activeCatalyst.manaCostReductionPct} Mana`
          : null,
        combat.activeCatalyst.cooldownReductionPct > 0
          ? `-%${combat.activeCatalyst.cooldownReductionPct} Bekleme`
          : null,
      ]
        .filter((part): part is string => Boolean(part))
        .join(' · ')
    : 'Asa Sinerjisi: Elinde bir Katalizör Asası tutarken Q/E/R/F büyüleri ekstra hasar, Mana indirimi ve bekleme süresi avantajı kazanır. Bağımsız sol-tık büyüsü için Büyü Kitabı (Grimoire) kullan.';

  return (
    <RpgModalShell
      open={open}
      testId="spellbook-modal"
      closeBtnTestId="spellbook-close-btn"
      icon={<span className="text-base">📖</span>}
      title="Elemental Büyü Kitabı"
      accentHex={activeElementColor}
      maxWidthClass="max-w-5xl"
      onClose={onClose}
      headerRight={
        <div className="flex items-center gap-2">
          <span
            data-testid="spellbook-synergy-badge"
            title={catalystTooltip}
            className={`cursor-help rounded-md border px-2.5 py-1 text-xs font-bold ${
              combat.activeCatalyst
                ? 'border-[#a855f7]/80 bg-[#1a1033] text-[#e9d5ff]'
                : 'border-[#3b527a] bg-[#0b1426] text-[#93c5fd]'
            }`}
          >
            {combat.activeCatalyst ? `🪄 ${combat.activeCatalyst.itemName}` : '? Sinerji'}
          </span>
          <span
            data-testid="spellbook-unlocked-counter"
            className="rounded-md border border-[#3b527a] bg-[#0b1426] px-2.5 py-1 font-mono text-xs font-extrabold text-[#fde68a]"
          >
            {unlockedSpellIds.length}/{totalSpells}
          </span>
          <button
            type="button"
            data-testid="spellbook-reaction-toggle"
            onClick={() => setShowReactions((prev) => !prev)}
            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
              showReactions
                ? 'border-[#facc15] bg-[#423209] text-[#fef08a]'
                : 'border-[#3a5178] bg-[#13203a] text-[#cfe0f7] hover:border-[#facc15]/70 hover:text-white'
            }`}
          >
            ⚡ Reaksiyonlar {showReactions ? '▴' : '▾'}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3.5 p-4">
        {/* TIER 1: Active 4-Slot Spell Bar (Q / E / R / F) */}
        <section className="rpg-subpanel p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold tracking-wider text-[#f2b749] uppercase">
              Aktif Büyü Yuvaları
            </h3>
            <span className="font-mono text-xs text-[#93c5fd]">
              {slotKeyLabels.join(' · ')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border-2 bg-[#0a1325] p-2.5 text-left transition-colors hover:bg-[#101e38]"
                >
                  <div
                    className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-[#070e1c]"
                    style={{ borderColor: elMeta ? elMeta.colorHex : '#334a6e' }}
                  >
                    <span className="absolute -left-1.5 -top-1.5 rounded border border-[#f2b749] bg-[#2a1d08] px-1.5 font-mono text-xs font-extrabold text-[#fef08a]">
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
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs">
                        <span className="text-[#60a5fa]">{spell.manaCost} MP</span>
                        <span className="text-[#9cb3d4]">
                          {(spell.cooldownMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                    ) : (
                      <div className="mt-1 text-xs text-[#6d85aa]">Atanmadı</div>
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
            className="rounded-lg border border-[#eab308]/55 bg-[#12192b] p-3.5"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold tracking-wider text-[#fde047] uppercase">
                ⚡ Element Reaksiyonları
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ELEMENT_REACTION_GUIDE.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1.5 rounded-md border bg-[#091121] p-2.5"
                  style={{ borderColor: `${entry.colorHex}75` }}
                >
                  <span
                    className="text-xs font-extrabold"
                    style={{ color: entry.colorHex }}
                  >
                    {entry.icon} {entry.title}
                  </span>
                  <div className="rounded border border-[#2b3f63] bg-[#0f1a30] px-2 py-1 font-mono text-xs font-bold text-[#e2e8f0]">
                    {entry.formula}
                  </div>
                  <p className="text-xs leading-snug text-[#a9bedb]">{entry.effectSummary}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TIER 3: 6 Element Tabs + 2x2 Spell Cards */}
        <section className="flex flex-col gap-3">
          {/* 6 Element Tabs */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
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
                  className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border-2 px-3 py-2 text-left transition-colors hover:brightness-110"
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
                  <span className="shrink-0 font-mono text-xs font-bold text-[#b6cae6]">
                    {unlockedInEl}/{elSpells.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 2x2 Element Spell Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
                  className={`flex flex-col justify-between gap-3 rounded-lg border-2 p-3.5 ${
                    isUnlocked ? 'bg-[#0c162a]' : 'bg-[#080f1d] opacity-80'
                  }`}
                >
                  {/* Card Top Row */}
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border-2 bg-[#070e1c]"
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
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <h4 className="truncate text-sm font-extrabold text-white">
                          {spell.name}
                        </h4>
                        {!isUnlocked ? (
                          <span className="rounded border border-[#475569] bg-[#161f32] px-2 py-0.5 text-xs font-bold text-[#94a3b8]">
                            🔒 Kilitli
                          </span>
                        ) : (
                          <span className="rounded border border-[#2b3f63] bg-[#0e1b33] px-2 py-0.5 text-xs font-semibold text-[#9cb3d4]">
                            {EFFECT_TYPE_LABELS[spell.effectType] ?? spell.effectType}
                          </span>
                        )}
                      </div>

                      {/* Colored Icon-Number Stat Badges */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-xs">
                        <span
                          className="rounded border border-[#1d4ed8]/60 bg-[#0d1f44] px-2 py-0.5 font-bold text-[#93c5fd]"
                          title="Mana Maliyeti"
                        >
                          ✦ {spell.manaCost}
                        </span>
                        <span
                          className="rounded border border-[#334155] bg-[#0d1729] px-2 py-0.5 font-bold text-[#cbd5e1]"
                          title="Bekleme Süresi"
                        >
                          ⏱ {(spell.cooldownMs / 1000).toFixed(1)}s
                        </span>
                        {spell.baseDamage > 0 && (
                          <span
                            className="rounded border border-[#b91c1c]/60 bg-[#2e1015] px-2 py-0.5 font-bold text-[#fca5a5]"
                            title="Taban Hasar"
                          >
                            ⚔ {spell.baseDamage}
                          </span>
                        )}
                        {primaryStatus && (
                          <span
                            className="rounded border px-2 py-0.5 font-sans font-bold"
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
                            className="rounded border px-2 py-0.5 font-sans font-bold"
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

                  {/* Concise 1–2 Line Description */}
                  <p className="line-clamp-2 text-xs leading-relaxed text-[#bfd0e8]">
                    {spell.description}
                  </p>

                  {/* Footer Action: Locked condition OR Prominent Q / E / R / F Slot Buttons */}
                  {!isUnlocked ? (
                    <div className="rounded-md border border-[#334155] bg-[#0a1222] px-3 py-2 text-xs text-[#94a3b8]">
                      <span className="font-bold text-[#fbbf24]">Kilit:</span>{' '}
                      {spell.unlockConditionText ?? 'Keşif veya seviye ile açılır.'}
                    </div>
                  ) : (
                    <div
                      data-testid={`spellbook-equip-${spell.id}`}
                      className="flex items-center justify-between gap-2 border-t border-[#1e304f] pt-2.5"
                    >
                      <span className="text-xs font-bold text-[#9cb3d4]">
                        {equippedSlotIdx !== -1
                          ? `Yuva ${slotKeyLabels[equippedSlotIdx]} Aktif`
                          : 'Yuvaya Ata:'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {SLOT_INDICES.map((sIdx) => {
                          const isHere = equippedSlotIdx === sIdx;
                          return (
                            <button
                              key={`${spell.id}-assign-${sIdx}`}
                              type="button"
                              data-testid={`spellbook-assign-${spell.id}-${sIdx}`}
                              aria-pressed={isHere}
                              onClick={() => handleEquipSpell(sIdx, spell.id)}
                              title={`${spell.name} büyüsünü ${slotKeyLabels[sIdx]} yuvasına ata`}
                              className={`h-8 min-w-9 cursor-pointer rounded-md border px-2 font-mono text-xs font-extrabold transition-colors ${
                                isHere
                                  ? 'border-[#f2b749] bg-[#52370b] text-[#fef08a] shadow-[0_0_8px_rgba(242,183,73,0.35)]'
                                  : 'border-[#2f456b] bg-[#0e1a30] text-[#cfe0f7] hover:border-[#60a5fa] hover:bg-[#17284a] hover:text-white'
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
