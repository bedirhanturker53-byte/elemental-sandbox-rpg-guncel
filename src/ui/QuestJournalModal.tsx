import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { eventBus } from '../core/EventBus';
import { getItemById, getRarityColor } from '../data/ItemRegistry';
import { QUEST_CATEGORY_LABELS } from '../data/QuestRegistry';
import type {
  InventorySlot,
  QuestRuntimeView,
  QuestSnapshot,
  QuestStatus,
  TutorialState,
} from '../data/types';
import { formatCopperCoins } from '../systems/LootSystem';
import { MAX_TRACKED_QUESTS } from '../systems/questLogic';
import { getTutorialStatusSummaryLabel } from '../systems/tutorialLogic';
import { ItemSlotCard } from './components/ItemSlotCard';
import { RpgModalShell } from './components/RpgModalShell';

interface QuestJournalModalProps {
  readonly quests: QuestSnapshot;
  readonly tutorial: TutorialState;
  readonly onClose: () => void;
}

type QuestTabId =
  | 'main'
  | 'side'
  | 'exploration'
  | 'hunt'
  | 'gather_craft'
  | 'completed';

const QUEST_TABS: ReadonlyArray<{ readonly id: QuestTabId; readonly label: string }> = [
  { id: 'main', label: 'Ana Hikâye' },
  { id: 'side', label: 'Yan / Günlük' },
  { id: 'exploration', label: 'Keşif' },
  { id: 'hunt', label: 'Avlanma' },
  { id: 'gather_craft', label: 'Toplama/Üretim' },
  { id: 'completed', label: 'Tamamlanan' },
];

const STATUS_BADGE: Readonly<
  Record<QuestStatus, { readonly label: string; readonly className: string }>
> = Object.freeze({
  available: {
    label: 'Kabul Et',
    className: 'border-[#3b82f6] bg-[#0f2544] text-[#93c5fd]',
  },
  active: {
    label: 'Aktif',
    className: 'border-[#f59e0b] bg-[#2e200a] text-[#fde68a]',
  },
  ready_to_claim: {
    label: 'Ödül Hazır!',
    className: 'border-[#10b981] bg-[#0c2d23] text-[#6ee7b7]',
  },
  completed: {
    label: 'Tamamlandı',
    className: 'border-[#475569] bg-[#162033] text-[#94a3b8]',
  },
});

function matchesQuestTab(view: QuestRuntimeView, tab: QuestTabId): boolean {
  if (tab === 'completed') {
    return view.progress.status === 'completed' || view.progress.completedCount > 0;
  }
  if (tab === 'side') {
    return (
      view.definition.category === 'side' || view.definition.category === 'repeatable'
    );
  }
  return view.definition.category === tab;
}

export function QuestJournalModal({ quests, tutorial, onClose }: QuestJournalModalProps) {
  const [activeTab, setActiveTab] = useState<QuestTabId>('main');
  const [selectedQuestId, setSelectedQuestId] = useState<string>('main_1_new_world');
  const detailScrollRef = useRef<HTMLElement | null>(null);
  const tutorialSummaryLabel = getTutorialStatusSummaryLabel(tutorial);
  const tutorialHasHistory =
    tutorial.status === 'completed' ||
    tutorial.completedStepIds.length > 0 ||
    tutorial.rewardsClaimedStepIds.length > 0;

  const filteredQuests = quests.quests.filter((q) => matchesQuestTab(q, activeTab));
  const selectedQuest =
    filteredQuests.find((q) => q.definition.id === selectedQuestId) ??
    filteredQuests[0] ??
    quests.quests.find((q) => q.definition.id === selectedQuestId) ??
    quests.quests[0] ??
    null;

  const activeQuestId = selectedQuest?.definition.id ?? null;
  useEffect(() => {
    if (detailScrollRef.current) {
      detailScrollRef.current.scrollTop = 0;
    }
  }, [activeQuestId]);

  const handleSelectTab = (tab: QuestTabId, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setActiveTab(tab);
    const firstInTab = quests.quests.find((q) => matchesQuestTab(q, tab));
    if (firstInTab) {
      setSelectedQuestId(firstInTab.definition.id);
    }
  };

  const handleAccept = (questId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'QUEST_ACCEPT', questId });
  };

  const handleClaim = (questId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'QUEST_CLAIM_REWARD', questId });
  };

  const handleToggleTrack = (questId: string, event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'QUEST_TOGGLE_TRACK', questId });
  };

  const handleRestartTutorial = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    eventBus.emit('UI_COMMAND', { type: 'TUTORIAL_RESTART' });
    onClose();
  };

  return (
    <RpgModalShell
      testId="quest-modal"
      closeBtnTestId="quest-modal-close"
      title="Görev Günlüğü"
      accentHex="#f2b749"
      icon={<span className="font-mono text-sm font-black text-[#fde68a]">J</span>}
      maxWidthClass="max-w-5xl"
      heightClass="h-[min(92dvh,660px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
      headerRight={
        <div className="flex items-center gap-2">
          <span
            data-testid="quest-summary-counts"
            className="hidden rounded-md border border-[#f2b749]/60 bg-[#271e0c] px-2.5 py-1 font-mono text-xs font-bold text-[#fde68a] sm:inline-block"
          >
            Aktif {quests.activeCount} · Biten {quests.completedCount}
          </span>
          <button
            type="button"
            tabIndex={-1}
            data-testid="quest-tutorial-restart-btn"
            onClick={handleRestartTutorial}
            title={`Başlangıç Eğitimi (${tutorialSummaryLabel})${
              tutorial.rewardsClaimedStepIds.length > 0
                ? ' · Alınan ödüller tekrar verilmez'
                : ''
            }`}
            className="rpg-btn cursor-pointer px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#bae6fd] hover:border-[#38bdf8]"
          >
            🎓 {tutorialHasHistory ? 'Eğitimi Tekrarla' : 'Eğitim'}
          </button>
        </div>
      }
    >
      {/* Category Filter Tabs */}
      <nav
        aria-label="Görev Kategorileri"
        className="rpg-scroll-x flex shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-[#24344f] bg-[#101a2e] px-4 py-2.5"
      >
        {QUEST_TABS.map((tab) => {
          const count = quests.quests.filter((q) => matchesQuestTab(q, tab.id)).length;
          const readyCount = quests.quests.filter(
            (q) => matchesQuestTab(q, tab.id) && q.progress.status === 'ready_to_claim'
          ).length;
          const isCurrent = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              tabIndex={-1}
              data-testid={`quest-tab-${tab.id}`}
              onClick={(event) => handleSelectTab(tab.id, event)}
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                isCurrent
                  ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                  : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-xs text-[#7e95b8]">({count})</span>
              {readyCount > 0 && (
                <span className="h-2 w-2 rounded-full bg-[#34d399]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Two-Column Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Left Quest List */}
        <aside className="flex max-h-40 shrink-0 flex-col border-b border-[#24344f] bg-[#0b1220] p-3 md:max-h-none md:w-80 md:border-r md:border-b-0">
          <div className="rpg-scroll min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-hidden pr-1">
            {filteredQuests.length === 0 ? (
              <div className="rpg-subpanel p-4 text-center text-xs text-[#8da3c4]">
                Bu sekmede henüz görev bulunmuyor.
              </div>
            ) : (
              filteredQuests.map((view) => {
                const isSelected = selectedQuest?.definition.id === view.definition.id;
                const badge = STATUS_BADGE[view.progress.status];
                const locked = !view.unlocked && view.progress.status === 'available';

                const totalObj = view.definition.objectives.length;
                const doneObj = view.definition.objectives.filter(
                  (o) => (view.progress.objectiveCounts[o.id] ?? 0) >= o.requiredCount
                ).length;

                return (
                  <button
                    key={view.definition.id}
                    type="button"
                    tabIndex={-1}
                    data-testid={`quest-item-${view.definition.id}`}
                    data-status={view.progress.status}
                    data-tracked={view.tracked ? 'true' : 'false'}
                    onClick={(event) => {
                      event.currentTarget.blur();
                      setSelectedQuestId(view.definition.id);
                    }}
                    className={`flex w-full cursor-pointer flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#f2b749] bg-[#182742]'
                        : 'border-[#253652] bg-[#111b2e] hover:border-[#49638f]'
                    } ${locked ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-xs font-extrabold leading-snug text-[#f4f7fb]">
                        {view.definition.title}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 font-mono text-xs font-bold ${
                          locked
                            ? 'border-[#334155] bg-[#111827] text-[#64748b]'
                            : badge.className
                        }`}
                      >
                        {locked ? 'Kilitli' : badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#9fb2cf]">
                      <span>
                        {QUEST_CATEGORY_LABELS[view.definition.category]} · {doneObj}/{totalObj}
                      </span>
                      <div className="flex items-center gap-1.5 font-mono">
                        {view.definition.repeatable && (
                          <span className="text-[#c084fc]">
                            ×{view.progress.completedCount}
                          </span>
                        )}
                        {view.tracked && (
                          <span className="font-bold text-[#f2b749]">★ HUD</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Quest Detail: Enlarged Story, Visual Checkbox Objectives, Icon Reward Cards & Actions */}
        <section
          ref={detailScrollRef}
          className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0c1425]"
        >
          {!selectedQuest ? (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-[#9fb2cf]">
              İncelemek için soldan bir görev seç.
            </div>
          ) : (
            <>
              <div className="rpg-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 sm:p-5">
                {/* Story & Header Card */}
                <div className="rpg-subpanel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#364b6e] bg-[#17253e] px-2.5 py-0.5 font-mono text-xs font-bold text-[#cbd5e1]">
                        {QUEST_CATEGORY_LABELS[selectedQuest.definition.category]}
                      </span>
                      {selectedQuest.definition.repeatable && (
                        <span className="rounded border border-[#7e22ce] bg-[#2a1242] px-2.5 py-0.5 font-mono text-xs font-bold text-[#e9d5ff]">
                          Tekrarlanabilir · {selectedQuest.progress.completedCount}×
                        </span>
                      )}
                    </div>
                    <span
                      data-testid={`quest-status-${selectedQuest.definition.id}`}
                      className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${
                        STATUS_BADGE[selectedQuest.progress.status].className
                      }`}
                    >
                      {STATUS_BADGE[selectedQuest.progress.status].label}
                    </span>
                  </div>

                  <h3 className="mt-3 text-lg font-extrabold tracking-wide text-[#f8fafc]">
                    {selectedQuest.definition.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#d4e1f2]">
                    {selectedQuest.definition.description}
                  </p>
                  {selectedQuest.definition.guideHint && (
                    <div className="mt-3 rounded-md border-l-2 border-[#38bdf8] bg-[#0a1424] px-3 py-2 text-xs leading-relaxed text-[#bae6fd]">
                      <span className="font-bold text-[#7dd3fc]">💡 Rehber İpucu:</span>{' '}
                      {selectedQuest.definition.guideHint}
                    </div>
                  )}
                </div>

                {/* Objectives with Visual Checkboxes & Progress Bars */}
                <div className="rpg-subpanel p-4">
                  <div className="mb-3 flex items-center justify-between text-xs font-extrabold tracking-wider text-[#f2b749] uppercase">
                    <span>Hedefler</span>
                    <span className="font-mono text-[#9fb2cf]">
                      {
                        selectedQuest.definition.objectives.filter(
                          (o) =>
                            (selectedQuest.progress.objectiveCounts[o.id] ?? 0) >=
                            o.requiredCount
                        ).length
                      }
                      /{selectedQuest.definition.objectives.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {selectedQuest.definition.objectives.map((obj) => {
                      const current = Math.min(
                        obj.requiredCount,
                        selectedQuest.progress.objectiveCounts[obj.id] ?? 0
                      );
                      const pct =
                        obj.requiredCount > 0
                          ? Math.round((current / obj.requiredCount) * 100)
                          : 100;
                      const done = current >= obj.requiredCount;

                      return (
                        <div
                          key={obj.id}
                          className={`rounded-md border p-3 ${
                            done
                              ? 'border-[#10b981]/50 bg-[#0b231c]'
                              : 'border-[#24344f] bg-[#0a1324]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border font-mono text-xs font-black ${
                                  done
                                    ? 'border-[#34d399] bg-[#065f46] text-[#ecfdf5]'
                                    : 'border-[#3b527a] bg-[#0e192e] text-[#64748b]'
                                }`}
                              >
                                {done ? '✓' : ''}
                              </span>
                              <span
                                className={
                                  done
                                    ? 'font-bold text-[#86efac]'
                                    : 'font-semibold text-[#e2e8f0]'
                                }
                              >
                                {obj.description}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-xs font-extrabold tabular-nums ${
                                done ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                              }`}
                            >
                              {current}/{obj.requiredCount}
                            </span>
                          </div>
                          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-[#24344f] bg-[#080f1d]">
                            <div
                              className={
                                done
                                  ? 'h-full rounded-full bg-[#10b981]'
                                  : 'h-full rounded-full bg-[#f2b749]'
                              }
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Icon-Backed Reward Cards */}
                <div className="rpg-subpanel p-4">
                  <div className="mb-3 text-xs font-extrabold tracking-wider text-[#7dd3fc] uppercase">
                    Ödüller
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {selectedQuest.definition.rewards.xp > 0 && (
                      <div className="flex items-center gap-2.5 rounded-md border border-[#ca8a04]/70 bg-[#251d0b] px-3 py-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#ca8a04] bg-[#3b2c0d] text-sm">
                          ✨
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-extrabold text-[#fde68a]">
                            +{selectedQuest.definition.rewards.xp} XP
                          </div>
                          <div className="text-xs text-[#cbb883]">Deneyim</div>
                        </div>
                      </div>
                    )}
                    {selectedQuest.definition.rewards.copper > 0 && (
                      <div className="flex items-center gap-2.5 rounded-md border border-[#b45309]/70 bg-[#29170a] px-3 py-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#d97706] bg-[#3d210b] text-sm">
                          🪙
                        </span>
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-extrabold text-[#fdba74]">
                            +{formatCopperCoins(selectedQuest.definition.rewards.copper)}
                          </div>
                          <div className="text-xs text-[#d6a97c]">Sikke</div>
                        </div>
                      </div>
                    )}
                    {selectedQuest.definition.rewards.ancientTokens &&
                      selectedQuest.definition.rewards.ancientTokens > 0 && (
                        <div className="flex items-center gap-2.5 rounded-md border border-[#7e22ce]/70 bg-[#220f38] px-3 py-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#a855f7] bg-[#341654] text-sm text-[#e9d5ff]">
                            ◆
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-extrabold text-[#e9d5ff]">
                              +{selectedQuest.definition.rewards.ancientTokens}
                            </div>
                            <div className="text-xs text-[#c4b5fd]">Kadim Para</div>
                          </div>
                        </div>
                      )}

                    {selectedQuest.definition.rewards.items &&
                      selectedQuest.definition.rewards.items.map((rewardItem) => {
                        const itemDef = getItemById(rewardItem.itemId);
                        const rarity = rewardItem.rarity ?? itemDef?.baseRarity ?? 'common';
                        const previewSlot: InventorySlot = {
                          itemId: rewardItem.itemId,
                          count: rewardItem.count,
                          rarity,
                          upgradeLevel: 0,
                        };
                        return (
                          <div
                            key={`${rewardItem.itemId}-${rewardItem.count}`}
                            className="flex items-center gap-2.5 rounded-md border border-[#2c3f60] bg-[#121e35] px-2.5 py-2"
                          >
                            <ItemSlotCard
                              slot={previewSlot}
                              size="xs"
                              title={itemDef?.name ?? rewardItem.itemId}
                              nonInteractive
                            />
                            <div className="min-w-0">
                              <div
                                className="truncate text-xs font-extrabold"
                                style={{ color: getRarityColor(rarity) }}
                              >
                                {itemDef?.name ?? rewardItem.itemId}
                              </div>
                              <div className="font-mono text-xs text-[#9fb2cf]">
                                ×{rewardItem.count}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Clean Anchored Quest Action Bar (no verbose hint strip) */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#24344f] bg-[#0f192f] px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedQuest.progress.status === 'available' && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid={`quest-accept-${selectedQuest.definition.id}`}
                      disabled={!selectedQuest.unlocked}
                      onClick={(event) => handleAccept(selectedQuest.definition.id, event)}
                      className={`px-4 py-2 text-xs font-extrabold whitespace-nowrap transition-colors ${
                        selectedQuest.unlocked
                          ? 'rpg-btn-gold cursor-pointer'
                          : 'cursor-not-allowed rounded-md border border-[#24324a] bg-[#111929] text-[#5e7191]'
                      }`}
                    >
                      {selectedQuest.unlocked ? 'Görevi Kabul Et' : 'Önceki Ana Bölüm Gerekli'}
                    </button>
                  )}

                  {selectedQuest.progress.status === 'ready_to_claim' && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid={`quest-claim-${selectedQuest.definition.id}`}
                      onClick={(event) => handleClaim(selectedQuest.definition.id, event)}
                      className="rpg-btn-emerald cursor-pointer px-4 py-2 text-xs font-extrabold whitespace-nowrap"
                    >
                      Ödülü Al ✓
                    </button>
                  )}

                  {(selectedQuest.progress.status === 'active' ||
                    selectedQuest.progress.status === 'ready_to_claim') && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid={`quest-track-${selectedQuest.definition.id}`}
                      onClick={(event) => handleToggleTrack(selectedQuest.definition.id, event)}
                      className={`cursor-pointer px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                        selectedQuest.tracked ? 'rpg-btn-gold' : 'rpg-btn'
                      }`}
                    >
                      {selectedQuest.tracked
                        ? `★ Takibi Bırak (${quests.trackedQuestIds.length}/${MAX_TRACKED_QUESTS})`
                        : `☆ HUD'da Takip Et (${quests.trackedQuestIds.length}/${MAX_TRACKED_QUESTS})`}
                    </button>
                  )}

                  {selectedQuest.progress.status === 'completed' && (
                    <span className="rounded-md border border-[#166534] bg-[#0f291c] px-3 py-1.5 font-mono text-xs font-bold text-[#86efac]">
                      ✓ Tamamlandı
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </RpgModalShell>
  );
}
