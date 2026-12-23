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
      subtitle={`HUD Takibi: ${quests.trackedQuestIds.length}/${MAX_TRACKED_QUESTS} · Sandbox özgürlüğü korunur`}
      accentHex="#f2b749"
      icon={<span className="font-mono text-sm font-black text-[#fde68a]">J</span>}
      maxWidthClass="max-w-5xl"
      heightClass="h-[min(92dvh,640px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
      headerRight={
        <span
          data-testid="quest-summary-counts"
          className="hidden border border-[#f2b749]/80 bg-[#271e0c] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#fde68a] sm:inline-block"
        >
          Aktif: {quests.activeCount} · Tamamlanan: {quests.completedCount}
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {selectedQuest && selectedQuest.progress.status === 'available' && (
              <button
                type="button"
                tabIndex={-1}
                data-testid={`quest-accept-${selectedQuest.definition.id}`}
                disabled={!selectedQuest.unlocked}
                onClick={(event) => handleAccept(selectedQuest.definition.id, event)}
                className={`px-4 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedQuest.unlocked
                    ? 'rpg-btn-gold cursor-pointer'
                    : 'cursor-not-allowed border border-[#24324a] bg-[#111929] text-[#5e7191]'
                }`}
              >
                {selectedQuest.unlocked ? 'Görevi Kabul Et' : 'Önceki Ana Bölüm Gerekli'}
              </button>
            )}

            {selectedQuest && selectedQuest.progress.status === 'ready_to_claim' && (
              <button
                type="button"
                tabIndex={-1}
                data-testid={`quest-claim-${selectedQuest.definition.id}`}
                onClick={(event) => handleClaim(selectedQuest.definition.id, event)}
                className="rpg-btn-emerald cursor-pointer px-4 py-1.5 text-xs font-extrabold whitespace-nowrap"
              >
                Ödülü Al ✓
              </button>
            )}

            {selectedQuest &&
              (selectedQuest.progress.status === 'active' ||
                selectedQuest.progress.status === 'ready_to_claim') && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid={`quest-track-${selectedQuest.definition.id}`}
                  onClick={(event) => handleToggleTrack(selectedQuest.definition.id, event)}
                  className={`cursor-pointer px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedQuest.tracked ? 'rpg-btn-gold' : 'rpg-btn'
                  }`}
                >
                  {selectedQuest.tracked
                    ? `HUD Takibinden Çıkar (${quests.trackedQuestIds.length}/${MAX_TRACKED_QUESTS})`
                    : `HUD'da Takip Et (${quests.trackedQuestIds.length}/${MAX_TRACKED_QUESTS})`}
                </button>
              )}

            {selectedQuest && selectedQuest.progress.status === 'completed' && (
              <span className="border border-[#166534] bg-[#0f291c] px-3 py-1.5 font-mono text-xs font-bold text-[#86efac]">
                Ödül Alındı · Tamamlandı ✓
              </span>
            )}
          </div>

          <span className="font-mono text-[10px] text-[#7dd3fc]">Kısayol: J · Esc</span>
        </div>
      }
    >
      {/* v3.4.2 Interactive Tutorial Status & Replay Banner */}
      <div
        data-testid="quest-tutorial-banner"
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#24344f] bg-[#0e1b30] px-3 py-2 sm:px-4"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
          <span className="border border-[#38bdf8]/70 bg-[#0c2640] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#7dd3fc]">
            🎓 Başlangıç Eğitimi
          </span>
          <span
            data-testid="quest-tutorial-status-label"
            className="font-mono text-[11px] font-semibold text-[#e2e8f0]"
          >
            Durum: {tutorialSummaryLabel}
          </span>
          {tutorial.rewardsClaimedStepIds.length > 0 && (
            <span className="hidden text-[10.5px] text-[#9fb2cf] sm:inline">
              · Tekrar açıldığında alınan ödüller tekrar verilmez
            </span>
          )}
        </div>
        <button
          type="button"
          tabIndex={-1}
          data-testid="quest-tutorial-restart-btn"
          onClick={handleRestartTutorial}
          className="rpg-btn-gold shrink-0 cursor-pointer px-3 py-1 text-[11px] font-bold whitespace-nowrap"
        >
          {tutorialHasHistory
            ? '🎓 Başlangıç Eğitimini Yeniden Başlat'
            : '🎓 Başlangıç Eğitimini Başlat'}
        </button>
      </div>

      {/* Category Filter Tabs */}
      <nav
        aria-label="Görev Kategorileri"
        className="flex shrink-0 flex-wrap items-center gap-1 border-b border-[#24344f] bg-[#101a2e] px-3 py-2 sm:px-4"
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
              className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                isCurrent
                  ? 'border-[#f2b749] bg-[#1c2f4d] text-[#fef08a]'
                  : 'border-[#253652] bg-[#111b2e] text-[#9fb2cf] hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[10px] text-[#7e95b8]">({count})</span>
              {readyCount > 0 && (
                <span className="h-1.5 w-1.5 bg-[#34d399]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Two-Column Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Left Quest List */}
        <aside className="flex max-h-36 shrink-0 flex-col border-b border-[#24344f] bg-[#0b1220] p-2.5 md:max-h-none md:w-72 md:border-r md:border-b-0 sm:p-3">
          <div className="rpg-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden pr-1">
            {filteredQuests.length === 0 ? (
              <div className="rpg-subpanel p-4 text-center text-xs text-[#8da3c4]">
                Bu sekmede henüz görev bulunmuyor.
              </div>
            ) : (
              filteredQuests.map((view) => {
                const isSelected = selectedQuest?.definition.id === view.definition.id;
                const badge = STATUS_BADGE[view.progress.status];
                const locked = !view.unlocked && view.progress.status === 'available';

                // Aggregate objective progress summary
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
                    className={`flex w-full cursor-pointer flex-col gap-1 border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#f2b749] bg-[#182742]'
                        : 'border-[#253652] bg-[#111b2e] hover:border-[#49638f]'
                    } ${locked ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-xs font-bold text-[#f4f7fb]">
                        {view.definition.title}
                      </span>
                      <span
                        className={`shrink-0 border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                          locked
                            ? 'border-[#334155] bg-[#111827] text-[#64748b]'
                            : badge.className
                        }`}
                      >
                        {locked ? 'Kilitli' : badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#9fb2cf]">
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

        {/* Right Quest Detail */}
        <section
          ref={detailScrollRef}
          className="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
        >
          {!selectedQuest ? (
            <div className="text-sm text-[#9fb2cf]">İncelemek için soldan bir görev seç.</div>
          ) : (
            <div className="space-y-3">
              {/* Story & Header Card */}
              <div className="rpg-subpanel p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="border border-[#364b6e] bg-[#17253e] px-2 py-0.5 font-mono text-[10px] font-bold text-[#cbd5e1]">
                      {QUEST_CATEGORY_LABELS[selectedQuest.definition.category]}
                    </span>
                    {selectedQuest.definition.repeatable && (
                      <span className="border border-[#7e22ce] bg-[#2a1242] px-2 py-0.5 font-mono text-[10px] font-bold text-[#e9d5ff]">
                        Tekrarlanabilir · {selectedQuest.progress.completedCount}×
                      </span>
                    )}
                  </div>
                  <span
                    data-testid={`quest-status-${selectedQuest.definition.id}`}
                    className={`border px-2 py-0.5 font-mono text-[10.5px] font-bold ${
                      STATUS_BADGE[selectedQuest.progress.status].className
                    }`}
                  >
                    {STATUS_BADGE[selectedQuest.progress.status].label}
                  </span>
                </div>

                <h3 className="mt-2 text-base font-extrabold tracking-wide text-[#f8fafc]">
                  {selectedQuest.definition.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#cbd8eb]">
                  {selectedQuest.definition.description}
                </p>
                {selectedQuest.definition.guideHint && (
                  <div className="mt-2.5 border-l-2 border-[#38bdf8] bg-[#0a1424] px-2.5 py-1.5 text-[11px] text-[#bae6fd]">
                    <span className="font-bold text-[#7dd3fc]">Rehber İpucu:</span>{' '}
                    {selectedQuest.definition.guideHint}
                  </div>
                )}
              </div>

              {/* Objectives */}
              <div className="rpg-subpanel p-3.5">
                <div className="mb-2 text-[11px] font-bold tracking-wider text-[#f2b749] uppercase">
                  Hedef İlerlemesi
                </div>
                <div className="space-y-2.5">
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
                      <div key={obj.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={
                              done
                                ? 'font-semibold text-[#6ee7b7]'
                                : 'font-medium text-[#e2e8f0]'
                            }
                          >
                            {done ? '✓ ' : '• '}
                            {obj.description}
                          </span>
                          <span
                            className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                              done ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                            }`}
                          >
                            {current}/{obj.requiredCount}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden border border-[#24344f] bg-[#09101d]">
                          <div
                            className={done ? 'h-full bg-[#10b981]' : 'h-full bg-[#f2b749]'}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Rewards (ItemSlotCard + XP/Coin Badges) */}
              <div className="rpg-subpanel p-3.5">
                <div className="mb-2 text-[11px] font-bold tracking-wider text-[#7dd3fc] uppercase">
                  Görev Ödülleri
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  {selectedQuest.definition.rewards.xp > 0 && (
                    <span className="border border-[#ca8a04] bg-[#2a210c] px-2.5 py-1 font-bold text-[#fde68a]">
                      +{selectedQuest.definition.rewards.xp} XP
                    </span>
                  )}
                  {selectedQuest.definition.rewards.copper > 0 && (
                    <span className="border border-[#b45309] bg-[#2b180b] px-2.5 py-1 font-bold text-[#fdba74]">
                      +{formatCopperCoins(selectedQuest.definition.rewards.copper)}
                    </span>
                  )}
                  {selectedQuest.definition.rewards.ancientTokens &&
                    selectedQuest.definition.rewards.ancientTokens > 0 && (
                      <span className="border border-[#7e22ce] bg-[#24103a] px-2.5 py-1 font-bold text-[#e9d5ff]">
                        +{selectedQuest.definition.rewards.ancientTokens} Kadim Para
                      </span>
                    )}
                </div>

                {selectedQuest.definition.rewards.items &&
                  selectedQuest.definition.rewards.items.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedQuest.definition.rewards.items.map((rewardItem) => {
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
                            className="flex items-center gap-2 border border-[#2c3f60] bg-[#121e35] pr-2.5"
                          >
                            <ItemSlotCard
                              slot={previewSlot}
                              size="xs"
                              title={itemDef?.name ?? rewardItem.itemId}
                              nonInteractive
                            />
                            <div className="min-w-0 py-1">
                              <div
                                className="truncate text-xs font-bold"
                                style={{ color: getRarityColor(rarity) }}
                              >
                                {itemDef?.name ?? rewardItem.itemId}
                              </div>
                              <div className="font-mono text-[10px] text-[#9fb2cf]">
                                ×{rewardItem.count}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
              </div>
            </div>
          )}
        </section>
      </div>
    </RpgModalShell>
  );
}
