import { useMemo, useState } from 'react';
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_DEFINITIONS,
} from '../data/AchievementRegistry';
import type { AchievementCategoryId, AchievementsSaveData } from '../data/types';
import { computeAchievementProgress } from '../systems/achievementLogic';
import { RpgModalShell } from './components/RpgModalShell';

interface AchievementsModalProps {
  readonly achievements: AchievementsSaveData;
  readonly onClose: () => void;
}

export function AchievementsModal({ achievements, onClose }: AchievementsModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | AchievementCategoryId>('all');

  const unlockedSet = useMemo(
    () => new Set(achievements.unlockedIds),
    [achievements.unlockedIds]
  );

  const progress = useMemo(
    () => computeAchievementProgress(achievements.unlockedIds),
    [achievements.unlockedIds]
  );

  const filtered = useMemo(() => {
    if (selectedCategory === 'all') {
      return ACHIEVEMENT_DEFINITIONS;
    }
    return ACHIEVEMENT_DEFINITIONS.filter((def) => def.category === selectedCategory);
  }, [selectedCategory]);

  const formatUnlockDate = (ts: number | undefined): string | null => {
    if (!ts || !Number.isFinite(ts)) {
      return null;
    }
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) {
      return null;
    }
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  };

  return (
    <RpgModalShell
      testId="achievements-modal"
      closeBtnTestId="achievements-close-btn"
      title="Başarımlar"
      subtitle={`Toplam İlerleme: %${progress.percent} (${progress.unlockedCount}/${progress.totalCount})`}
      accentHex="#f59e0b"
      icon={<span className="text-base" aria-hidden="true">🏆</span>}
      maxWidthClass="max-w-4xl"
      heightClass="h-[min(90dvh,640px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
    >
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-[#24344f] bg-[#0e1729] px-3 py-2.5 sm:px-4">
        {/* Progress bar */}
        <div className="flex items-center gap-3">
          <div className="h-3 flex-1 overflow-hidden border border-[#4a3a19] bg-[#070c17]">
            <div
              data-testid="achievements-progress-fill"
              style={{ width: `${progress.percent}%` }}
              className="h-full bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#fde047] transition-all duration-300"
            />
          </div>
          <span
            data-testid="achievements-progress-text"
            className="shrink-0 font-mono text-xs font-extrabold tabular-nums text-[#fde68a]"
          >
            %{progress.percent} ({progress.unlockedCount}/{progress.totalCount})
          </span>
        </div>

        {/* Category filter tabs */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Başarım Kategorileri">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            data-testid="ach-filter-all"
            onClick={() => setSelectedCategory('all')}
            className={`cursor-pointer border px-2 py-1 text-[10.5px] font-bold transition-colors ${
              selectedCategory === 'all'
                ? 'border-[#f59e0b] bg-[#3b280b] text-[#fef08a]'
                : 'border-[#2c3e5e] bg-[#131f36] text-[#9fb2cf] hover:border-[#4b6796] hover:text-white'
            }`}
          >
            Tümü ({progress.totalCount})
          </button>
          {ACHIEVEMENT_CATEGORIES.map((cat) => {
            const catDefs = ACHIEVEMENT_DEFINITIONS.filter((d) => d.category === cat.id);
            const catUnlocked = catDefs.filter((d) => unlockedSet.has(d.id)).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`ach-filter-${cat.id}`}
                onClick={() => setSelectedCategory(cat.id)}
                className={`cursor-pointer border px-2 py-1 text-[10.5px] font-bold transition-colors ${
                  active
                    ? 'border-[#f59e0b] bg-[#3b280b] text-[#fef08a]'
                    : 'border-[#2c3e5e] bg-[#131f36] text-[#9fb2cf] hover:border-[#4b6796] hover:text-white'
                }`}
              >
                <span aria-hidden="true" className="mr-1">
                  {cat.icon}
                </span>
                {cat.label} ({catUnlocked}/{catDefs.length})
              </button>
            );
          })}
        </div>
      </div>

      {/* Achievement Grid */}
      <div className="modal-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((def) => {
            const unlocked = unlockedSet.has(def.id);
            const unlockedDate = unlocked ? formatUnlockDate(achievements.unlockedAt[def.id]) : null;
            const hiddenSecret = Boolean(def.secret && !unlocked);

            return (
              <article
                key={def.id}
                data-testid={`achievement-card-${def.id}`}
                data-unlocked={unlocked ? 'true' : 'false'}
                className={`flex min-w-0 flex-col justify-between border-2 p-3 transition-colors ${
                  unlocked
                    ? def.expertBadge
                      ? 'border-[#f97316] bg-[#2a170c]'
                      : 'border-[#f59e0b] bg-[#241c0d]'
                    : 'border-[#253552] bg-[#0e1627] opacity-80'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center border text-lg ${
                      unlocked
                        ? 'border-[#fde047] bg-[#3a2a0b] shadow-[0_0_8px_rgba(250,204,21,0.35)]'
                        : 'border-[#334666] bg-[#141f35] grayscale'
                    }`}
                  >
                    {hiddenSecret ? '❓' : def.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3
                        className={`truncate text-xs font-extrabold ${
                          unlocked ? 'text-[#fef3c7]' : 'text-[#9fb2cf]'
                        }`}
                      >
                        {hiddenSecret ? 'Gizli Başarım' : def.title}
                      </h3>
                      {def.expertBadge && (
                        <span className="border border-[#f97316] bg-[#3a160c] px-1 py-0.2 font-mono text-[8.5px] font-bold text-[#fed7aa] uppercase">
                          UZMAN
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[10.5px] leading-snug text-[#cbd8eb]">
                      {hiddenSecret
                        ? 'Uzman (Expert) zorlukta nihai mücadeleyi tamamlayarak bu mührü aç.'
                        : def.description}
                    </p>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-[#24344f]/80 pt-1.5 font-mono text-[9.5px]">
                  <span
                    className={
                      unlocked
                        ? 'font-bold text-[#4ade80]'
                        : 'font-semibold text-[#64748b]'
                    }
                  >
                    {unlocked ? '✓ AÇILDI' : '🔒 KİLİTLİ'}
                  </span>
                  {unlockedDate && <span className="text-[#fde68a]">{unlockedDate}</span>}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </RpgModalShell>
  );
}
