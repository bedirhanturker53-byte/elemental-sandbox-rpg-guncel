import { useEffect } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { getAllBosses } from '../data/BossRegistry';

export interface StoryVictoryPayload {
  readonly bossId: string;
  readonly bossName: string;
  readonly unlockFlags: readonly string[];
  readonly defeatedBossIds: readonly string[];
}

interface StoryVictoryModalProps {
  readonly payload: StoryVictoryPayload;
  readonly playerLevel: number;
  readonly onContinue: () => void;
}

export function StoryVictoryModal({
  payload,
  playerLevel,
  onContinue,
}: StoryVictoryModalProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onContinue();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onContinue]);

  const allBosses = getAllBosses();
  const defeatedSet = new Set(payload.defeatedBossIds);
  const balanceCoreIcon = assetRegistry.getIconDataUrl('item_balance_core');
  const bladeIcon = assetRegistry.getIconDataUrl('item_blade_of_balance');
  const crownIcon = assetRegistry.getIconDataUrl('item_crown_of_balance');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-victory-title"
      data-testid="story-victory-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060914]/82 px-4 py-6 select-none"
    >
      <div className="w-full max-w-xl border-2 border-[#c084fc] bg-[#0e1529] p-6 text-[#f4f7fb] shadow-[0_10px_0_rgba(5,8,18,0.9)]">
        {/* Top Emblem & Title */}
        <div className="flex items-start gap-3.5 border-b border-[#2d264d] pb-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-[#f59e0b] bg-[#1e1438]">
            {balanceCoreIcon ? (
              <img
                src={balanceCoreIcon}
                alt="Kadim Denge Çekirdeği"
                width={32}
                height={32}
                draggable={false}
                onError={(e) =>
                  assetRegistry.handleIconImgError('item_balance_core', e.currentTarget)
                }
                className="h-8 w-8 object-contain [image-rendering:pixelated]"
              />
            ) : (
              <span className="text-lg font-black text-[#fde047]">✦</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10.5px] font-bold tracking-widest text-[#e879f9] uppercase">
              Final Boss Yenildi · {payload.bossName}
            </div>
            <h2
              id="story-victory-title"
              data-testid="story-victory-title"
              className="mt-0.5 text-lg font-extrabold tracking-wide text-[#fef9c3]"
            >
              Ana Hikâye Tamamlandı — Kadim Denge Yeniden Kuruldu!
            </h2>
          </div>
        </div>

        {/* Concise Epilogue */}
        <p className="mt-3.5 text-xs leading-relaxed text-[#cbd8eb]">
          Dört elementin kadim fırtınası dindi. Toprak, Ateş, Su ve Hava yeniden tek bir uyum
          içinde akıyor. Dünya artık senin ellerinde: mitik ekipmanlarını dövebilir, kaleni
          genişletebilir ve tüm bossları dilediğin zaman yeniden sınayabilirsin.
        </p>

        {/* Character & Defeated Bosses Summary */}
        <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs">
          <div className="border border-[#2b3b5c] bg-[#121d36] px-3 py-2">
            <div className="text-[10px] text-[#8da3c4]">Karakter Seviyesi</div>
            <div data-testid="story-victory-level" className="mt-0.5 text-sm font-bold text-[#fde68a]">
              Seviye {playerLevel}
            </div>
          </div>
          <div className="border border-[#2b3b5c] bg-[#121d36] px-3 py-2">
            <div className="text-[10px] text-[#8da3c4]">Yenilen Bosslar</div>
            <div
              data-testid="story-victory-boss-count"
              className="mt-0.5 text-sm font-bold text-[#a7f3d0]"
            >
              {payload.defeatedBossIds.length} / {allBosses.length}
            </div>
          </div>
          <div className="border border-[#5b21b6] bg-[#1e1438] px-3 py-2">
            <div className="text-[10px] text-[#d8b4fe]">Mod</div>
            <div className="mt-0.5 text-sm font-bold text-[#f5d0fe]">
              Endgame Sandbox
            </div>
          </div>
        </div>

        {/* Boss Checklist */}
        <div className="mt-3 border border-[#24344f] bg-[#0b1222] p-2.5">
          <div className="mb-1.5 font-mono text-[10px] font-bold tracking-wider text-[#9fb2cf]">
            Boss Zafer Kaydı
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
            {allBosses.map((boss) => {
              const done = defeatedSet.has(boss.id);
              return (
                <div
                  key={boss.id}
                  className={`flex items-center gap-1.5 border px-2 py-1 ${
                    done
                      ? 'border-[#2c7a6e] bg-[#102927] text-[#a7f3d0]'
                      : 'border-[#25334d] bg-[#121b2e] text-[#6e84a8]'
                  }`}
                >
                  <span>{done ? '✓' : '○'}</span>
                  <span className="truncate font-semibold">{boss.name}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unlocked Mythic Rewards */}
        <div className="mt-3 border border-[#7e22ce]/70 bg-[#1a1130] p-3">
          <div className="mb-2 font-mono text-[10.5px] font-bold tracking-wider text-[#e9d5ff]">
            Açılan Mitik Tarifler (Element Ocağı) &amp; Endgame
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-2 border border-[#581c87] bg-[#130d24] px-2.5 py-1.5">
              {bladeIcon && (
                <img
                  src={bladeIcon}
                  alt="Denge Kılıcı"
                  width={20}
                  height={20}
                  draggable={false}
                  className="h-5 w-5 shrink-0 [image-rendering:pixelated]"
                />
              )}
              <div className="min-w-0">
                <div className="truncate font-bold text-[#f0abfc]">Denge Kılıcı</div>
                <div className="truncate font-mono text-[9.5px] text-[#c4b5fd]">
                  Mitik · 4 Element Döngüsü
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 border border-[#581c87] bg-[#130d24] px-2.5 py-1.5">
              {crownIcon && (
                <img
                  src={crownIcon}
                  alt="Denge Tacı"
                  width={20}
                  height={20}
                  draggable={false}
                  className="h-5 w-5 shrink-0 [image-rendering:pixelated]"
                />
              )}
              <div className="min-w-0">
                <div className="truncate font-bold text-[#f0abfc]">Denge Tacı</div>
                <div className="truncate font-mono text-[9.5px] text-[#c4b5fd]">
                  Mitik · Tüm Dirençler +%15
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Primary Continue CTA */}
        <div className="mt-5 flex items-center justify-end gap-3">
          <span className="mr-auto font-mono text-[10px] text-[#8da3c4]">
            Dünya sıfırlanmaz · ESC ile de kapatılabilir
          </span>
          <button
            type="button"
            data-testid="story-victory-continue-btn"
            onClick={(event) => {
              event.currentTarget.blur();
              onContinue();
            }}
            className="cursor-pointer border-2 border-[#f59e0b] bg-[#581c87] px-5 py-2.5 text-sm font-bold tracking-wide text-[#fef9c3] transition-colors hover:bg-[#6b21a8] hover:text-white focus-visible:outline-2 focus-visible:outline-[#fde047]"
          >
            Dünyaya Devam Et (Endgame Sandbox)
          </button>
        </div>
      </div>
    </div>
  );
}
