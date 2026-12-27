import { useEffect, useMemo, useRef, useState } from 'react';
import { eventBus, type UISnapshot } from '../core/EventBus';
import { getAllBosses } from '../data/BossRegistry';
import { getEnemyById } from '../data/EnemyRegistry';
import { GAME_VERSION } from '../storage/SaveManager';
import {
  formatPlaytestReport,
  runBalanceAudit,
  scanSingleSeedIntegrity,
  type BalanceAuditReport,
  type MultiSeedScanReport,
  type SeedScanResult,
} from '../systems/playtestAuditLogic';
import {
  createEmptyPlaytestTelemetry,
  PLAYTEST_AI_ARCHETYPE_BUTTONS,
  PLAYTEST_BIOME_SURFACE_BUTTONS,
  PLAYTEST_STAGE_PRESETS,
  type PlaytestTeleportTarget,
  type PlaytestTimeScale,
} from '../systems/playtestPresetsLogic';
import { BIOME_DUNGEON_DEFINITIONS } from '../world/biomeDungeonLogic';
import {
  getBossFantasticProfile,
  type BossFantasticArchetypeId,
} from '../systems/bossKinematicsLogic';

const ARCHETYPE_BADGE_META: Record<
  BossFantasticArchetypeId,
  { readonly icon: string; readonly shortLabel: string }
> = {
  giant_slime: { icon: '🫧', shortLabel: 'Slime Kralı' },
  ancient_treant: { icon: '🌳', shortLabel: 'Kadim Ağaç' },
  underground_worm: { icon: '🪱', shortLabel: 'Kaya Solucanı' },
  phoenix: { icon: '🔥', shortLabel: 'Anka Kuşu' },
  celestial_dragon: { icon: '🐉', shortLabel: 'Çin Ejderhası' },
  storm_griffin: { icon: '🦅', shortLabel: 'Fırtına Grifonu' },
  ash_knight: { icon: '⚔️', shortLabel: 'Kül Şövalyesi' },
  deep_kraken: { icon: '🐙', shortLabel: 'Derin Kraken' },
  magma_crystal_golem: { icon: '🌋', shortLabel: 'Magma Golemi' },
  spirit_lightning_tiger: { icon: '⚡', shortLabel: 'Yıldırım Kaplanı' },
  frost_lich: { icon: '❄️', shortLabel: 'Buzul Lich' },
  armored_lightning_titan: { icon: '🔨', shortLabel: 'Yıldırım Titanı' },
  cosmic_void_eye: { icon: '👁️', shortLabel: 'Hiçlik Gözü' },
  ancient_crimson_pharaoh: { icon: '🏺', shortLabel: 'Kızıl Firavun' },
  abyss_demon_lord: { icon: '😈', shortLabel: 'İblis Lordu' },
};

export interface PlaytestPluginDrawerProps {
  readonly snapshot: UISnapshot;
  readonly onClose: () => void;
}

type PlaytestTabId = 'travel' | 'bot' | 'audit';
type SummonCategory = 'boss' | 'miniboss' | 'archetype';

const SCAN_SEEDS: readonly number[] = [101, 202, 303];

export function PlaytestPluginDrawer({ snapshot, onClose }: PlaytestPluginDrawerProps) {
  const [activeTab, setActiveTab] = useState<PlaytestTabId>('travel');
  const [summonCategory, setSummonCategory] = useState<SummonCategory>('boss');
  const [selectedBossId, setSelectedBossId] = useState<string>('ancient_root_guardian');
  const [selectedMiniBossId, setSelectedMiniBossId] = useState<string>('miniboss_root_golem');
  const [selectedArchetypeEnemyId, setSelectedArchetypeEnemyId] =
    useState<string>('briar_shieldbearer');

  const [balanceReport, setBalanceReport] = useState<BalanceAuditReport | null>(null);
  const [seedScanReport, setSeedScanReport] = useState<MultiSeedScanReport | null>(null);
  const [seedScanProgress, setSeedScanProgress] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [showFallbackReport, setShowFallbackReport] = useState<boolean>(false);
  const scanCancelledRef = useRef<boolean>(false);

  useEffect(() => {
    scanCancelledRef.current = false;
    return () => {
      scanCancelledRef.current = true;
    };
  }, []);

  const allBosses = useMemo(() => getAllBosses(), []);
  const allMiniBosses = useMemo(
    () =>
      BIOME_DUNGEON_DEFINITIONS.map((d) => ({
        dungeonName: d.name,
        enemyId: d.miniBossEnemyId,
        name: getEnemyById(d.miniBossEnemyId)?.name ?? d.miniBossName,
      })),
    []
  );

  const telemetry = snapshot.playtest ?? createEmptyPlaytestTelemetry(true);

  const sendTeleport = (target: PlaytestTeleportTarget): void => {
    eventBus.emit('UI_COMMAND', { type: 'PLAYTEST_TELEPORT', target });
  };

  const handleSummon = (enableBot: boolean): void => {
    const targetId =
      summonCategory === 'boss'
        ? selectedBossId
        : summonCategory === 'miniboss'
          ? selectedMiniBossId
          : selectedArchetypeEnemyId;
    eventBus.emit('UI_COMMAND', {
      type: 'PLAYTEST_SUMMON_AND_FIGHT',
      kind: summonCategory,
      targetId,
      enableBot,
    });
  };

  const handleRunBalanceAudit = (): void => {
    setBalanceReport(runBalanceAudit());
  };

  const handleRunMultiSeedScan = (): void => {
    if (seedScanProgress !== null) {
      return;
    }
    scanCancelledRef.current = false;
    const collected: SeedScanResult[] = [];
    const startedAt = Date.now();
    setSeedScanReport(null);
    setSeedScanProgress(`Tohum 1/${SCAN_SEEDS.length} taranıyor (#${SCAN_SEEDS[0]})...`);

    const runStep = (index: number): void => {
      if (scanCancelledRef.current) {
        return;
      }
      const seed = SCAN_SEEDS[index];
      const result = scanSingleSeedIntegrity(seed);
      collected.push(result);
      if (index + 1 < SCAN_SEEDS.length) {
        const nextSeed = SCAN_SEEDS[index + 1];
        setSeedScanProgress(
          `Tohum ${index + 2}/${SCAN_SEEDS.length} taranıyor (#${nextSeed})...`
        );
        window.setTimeout(() => runStep(index + 1), 24);
      } else {
        setSeedScanProgress(null);
        setSeedScanReport({
          seeds: collected,
          allPassed: collected.every((r) => r.passed),
          totalElapsedMs: Math.max(1, Date.now() - startedAt),
        });
      }
    };

    window.setTimeout(() => runStep(0), 24);
  };

  const formattedReport = useMemo(
    () =>
      formatPlaytestReport({
        version: `v${GAME_VERSION}`,
        worldSeed: snapshot.worldSeed,
        telemetry,
        balanceAudit: balanceReport,
        seedScan: seedScanReport,
      }),
    [balanceReport, seedScanReport, snapshot.worldSeed, telemetry]
  );

  const handleCopyReport = (): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(formattedReport)
        .then(() => {
          setCopiedNotice(true);
          window.setTimeout(() => setCopiedNotice(false), 2000);
        })
        .catch(() => {
          setShowFallbackReport(true);
        });
    } else {
      setShowFallbackReport(true);
    }
  };

  const timeScales: readonly PlaytestTimeScale[] = [1, 1.5, 2];

  return (
    <aside
      role="dialog"
      aria-label="Playtest & Oto-Test Eklentisi"
      data-testid="playtest-plugin-drawer"
      className="safe-area-playtest-drawer pointer-events-auto fixed z-30 flex w-[min(calc(100vw-1rem-env(safe-area-inset-left)-env(safe-area-inset-right)),430px)] flex-col overflow-hidden border-2 border-[#38bdf8] bg-[#0b1322]/98 text-[#e7eef8] shadow-[0_10px_0_rgba(4,8,16,0.92)]"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#293d60] bg-[#101c33] px-3 py-2">
        <div className="min-w-0">
          <div className="truncate font-mono text-xs font-extrabold tracking-wide text-[#7dd3fc]">
            🧪 Playtest &amp; Oto-Test Eklentisi
          </div>
          <div className="truncate font-mono text-[10px] text-[#9fb2cf]">
            v{GAME_VERSION} · Tohum #{snapshot.worldSeed} · FPS {telemetry.fps}
            {telemetry.autoBotEnabled ? ' · 🤖 BOT AKTİF' : ''}
          </div>
        </div>
        <button
          type="button"
          data-testid="playtest-close-btn"
          onClick={onClose}
          className="shrink-0 cursor-pointer border border-[#3c5278] bg-[#16233c] px-2 py-1 font-mono text-[11px] font-bold text-[#e7eef8] hover:border-[#f2b749] hover:text-white"
        >
          ✕
        </button>
      </div>

      {/* 3 Compact Tabs */}
      <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-[#253655] bg-[#0e1729] p-1.5 font-mono text-[10.5px] font-bold">
        <button
          type="button"
          data-testid="playtest-tab-travel"
          onClick={() => setActiveTab('travel')}
          className={`cursor-pointer border px-1.5 py-1.5 transition-colors ${
            activeTab === 'travel'
              ? 'border-[#38bdf8] bg-[#163452] text-[#e0f2fe]'
              : 'border-[#253655] bg-[#111c32] text-[#9fb2cf] hover:text-white'
          }`}
        >
          🧭 Gezi &amp; Aşama
        </button>
        <button
          type="button"
          data-testid="playtest-tab-bot"
          onClick={() => setActiveTab('bot')}
          className={`cursor-pointer border px-1.5 py-1.5 transition-colors ${
            activeTab === 'bot'
              ? 'border-[#34d399] bg-[#10382e] text-[#d1fae5]'
              : 'border-[#253655] bg-[#111c32] text-[#9fb2cf] hover:text-white'
          }`}
        >
          🤖 Oto-Bot
        </button>
        <button
          type="button"
          data-testid="playtest-tab-audit"
          onClick={() => setActiveTab('audit')}
          className={`cursor-pointer border px-1.5 py-1.5 transition-colors ${
            activeTab === 'audit'
              ? 'border-[#f59e0b] bg-[#36260b] text-[#fef3c7]'
              : 'border-[#253655] bg-[#111c32] text-[#9fb2cf] hover:text-white'
          }`}
        >
          📊 Denge &amp; Tarama
        </button>
      </div>

      {/* Scrollable Body (zero horizontal overflow on mobile 844x390) */}
      <div className="modal-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-3 text-xs">
        {activeTab === 'travel' && (
          <>
            {/* 4 Stage Presets */}
            <section className="space-y-1.5">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#93c5fd]">
                1) Tek Tık Aşama Kitleri (Zırh + Kazma + Silah + Seviye)
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {PLAYTEST_STAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`playtest-preset-${preset.id}`}
                    onClick={() =>
                      eventBus.emit('UI_COMMAND', {
                        type: 'PLAYTEST_APPLY_STAGE_PRESET',
                        presetId: preset.id,
                      })
                    }
                    className="cursor-pointer border border-[#32476b] bg-[#132038] p-2 text-left transition-colors hover:border-[#38bdf8] hover:bg-[#192b4a]"
                  >
                    <div className="font-mono text-[11px] font-bold text-[#f8fafc]">
                      {preset.label}
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-[#9fb2cf]">
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Flight, God Mode, Speed, World Switches */}
            <section className="space-y-1.5 border-t border-[#223352] pt-2.5">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#93c5fd]">
                2) Hareket, Hız &amp; Dünya Kilitleri
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  data-testid="playtest-noclip-btn"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', {
                      type: 'PLAYTEST_SET_NOCLIP',
                      enabled: !telemetry.noclipEnabled,
                    })
                  }
                  className={`cursor-pointer border px-2 py-1.5 font-bold ${
                    telemetry.noclipEnabled
                      ? 'border-[#38bdf8] bg-[#164e63] text-white'
                      : 'border-[#32476b] bg-[#132038] text-[#cbd8eb] hover:border-[#38bdf8]'
                  }`}
                >
                  🕊 Uçuş: {telemetry.noclipEnabled ? 'AÇIK' : 'KAPALI'}
                </button>
                <button
                  type="button"
                  data-testid="playtest-godmode-btn"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', {
                      type: 'PLAYTEST_SET_GOD_MODE',
                      enabled: !telemetry.godModeEnabled,
                    })
                  }
                  className={`cursor-pointer border px-2 py-1.5 font-bold ${
                    telemetry.godModeEnabled
                      ? 'border-[#34d399] bg-[#14532d] text-white'
                      : 'border-[#32476b] bg-[#132038] text-[#cbd8eb] hover:border-[#34d399]'
                  }`}
                >
                  🛡 Ölümsüzlük: {telemetry.godModeEnabled ? 'AÇIK' : 'KAPALI'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <span className="text-[10.5px] text-[#9fb2cf]">⏩ Hız:</span>
                {timeScales.map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    data-testid={`playtest-speed-${scale}`}
                    onClick={() =>
                      eventBus.emit('UI_COMMAND', {
                        type: 'PLAYTEST_SET_TIME_SCALE',
                        scale,
                      })
                    }
                    className={`cursor-pointer border px-2.5 py-1 font-bold ${
                      telemetry.timeScale === scale
                        ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                        : 'border-[#32476b] bg-[#132038] text-[#cbd8eb] hover:border-[#f2b749]'
                    }`}
                  >
                    {scale}×
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
                <button
                  type="button"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', { type: 'DEV_TOGGLE_OUTER_REALMS_BARRIER' })
                  }
                  className="cursor-pointer border border-[#7c3aed]/70 bg-[#21153a] px-2 py-1.5 font-bold text-[#ddd6fe] hover:border-[#a78bfa]"
                >
                  🛡 Sınır: {snapshot.outerRealmsUnlocked ? 'AÇIK' : 'KİLİTLİ'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', { type: 'DEV_UNLOCK_ALL_BIOME_DUNGEONS' })
                  }
                  className="cursor-pointer border border-[#f59e0b]/70 bg-[#2f200a] px-2 py-1.5 font-bold text-[#fde68a] hover:border-[#fbbf24]"
                >
                  🔓 6 Zindanı Aç
                </button>
              </div>
            </section>

            {/* Teleports */}
            <section className="space-y-2 border-t border-[#223352] pt-2.5">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#93c5fd]">
                3) Tek Tık Işınlanma Noktaları
              </div>

              <div className="grid grid-cols-2 gap-1 font-mono text-[10.5px]">
                <button
                  type="button"
                  onClick={() => sendTeleport({ kind: 'spawn' })}
                  className="cursor-pointer border border-[#32476b] bg-[#132038] px-2 py-1 text-left hover:border-[#38bdf8]"
                >
                  📍 Başlangıç (Spawn)
                </button>
                <button
                  type="button"
                  onClick={() => sendTeleport({ kind: 'barrier', side: 'left' })}
                  className="cursor-pointer border border-[#32476b] bg-[#132038] px-2 py-1 text-left hover:border-[#a78bfa]"
                >
                  ⬅ Sol Sınır Kalkanı
                </button>
                <button
                  type="button"
                  onClick={() => sendTeleport({ kind: 'barrier', side: 'right' })}
                  className="cursor-pointer border border-[#32476b] bg-[#132038] px-2 py-1 text-left hover:border-[#f59e0b]"
                >
                  ➡ Sağ Sınır Kalkanı
                </button>
                <button
                  type="button"
                  onClick={() => sendTeleport({ kind: 'deep_abyss', tier: 'inner' })}
                  className="cursor-pointer border border-[#32476b] bg-[#132038] px-2 py-1 text-left hover:border-[#c084fc]"
                >
                  🕳 Kara Uçurum (K1)
                </button>
                <button
                  type="button"
                  onClick={() => sendTeleport({ kind: 'deep_abyss', tier: 'outer' })}
                  className="col-span-2 cursor-pointer border border-[#7c3aed]/70 bg-[#1a1330] px-2 py-1 text-left text-[#e9d5ff] hover:border-[#c084fc]"
                >
                  🕳 Kara Uçurum (K2 — Dış Diyar Derinliği)
                </button>
              </div>

              <div className="font-mono text-[10px] font-bold text-[#9fb2cf]">
                7 Biyom Yüzeyi
              </div>
              <div className="grid grid-cols-2 gap-1 font-mono text-[10px]">
                {PLAYTEST_BIOME_SURFACE_BUTTONS.map((b) => (
                  <button
                    key={b.biomeId}
                    type="button"
                    onClick={() => sendTeleport({ kind: 'biome_surface', biomeId: b.biomeId })}
                    className="cursor-pointer truncate border border-[#2a3f62] bg-[#111c31] px-2 py-1 text-left hover:border-[#38bdf8]"
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="font-mono text-[10px] font-bold text-[#9fb2cf]">
                6 Biyom Zindanı (Giriş / Mini-Boss Sunağı)
              </div>
              <div className="space-y-1">
                {BIOME_DUNGEON_DEFINITIONS.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-1.5 border border-[#263858] bg-[#101a2e] px-2 py-1 font-mono text-[10px]"
                  >
                    <span className="min-w-0 truncate text-[#dce6f5]" title={d.name}>
                      🏛 {d.name}
                    </span>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          sendTeleport({ kind: 'biome_dungeon', dungeonId: d.id, spot: 'entrance' })
                        }
                        className="cursor-pointer border border-[#32476b] bg-[#152542] px-1.5 py-0.5 text-[#bae6fd] hover:border-[#38bdf8]"
                      >
                        Giriş
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sendTeleport({ kind: 'biome_dungeon', dungeonId: d.id, spot: 'altar' })
                        }
                        className="cursor-pointer border border-[#7c3aed]/70 bg-[#251742] px-1.5 py-0.5 text-[#e9d5ff] hover:border-[#c084fc]"
                      >
                        Sunak
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'bot' && (
          <>
            {/* Live Auto-Bot Master Toggle */}
            <section className="space-y-2 border border-[#27463f] bg-[#0e201d] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-xs font-bold text-[#6ee7b7]">
                    🤖 Canlı Oto-Oyuncu AI Botu
                  </div>
                  <div className="text-[10.5px] text-[#a7f3d0]/80">
                    Mermi/nişancı kaçar, kalkan arkasına atılır, otomatik iksir içer. Sen dokununca
                    kontrol anında sana geçer.
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="playtest-autobot-toggle"
                onClick={() =>
                  eventBus.emit('UI_COMMAND', {
                    type: 'PLAYTEST_SET_AUTO_BOT',
                    enabled: !telemetry.autoBotEnabled,
                  })
                }
                className={`w-full cursor-pointer border px-3 py-2 font-mono text-xs font-extrabold transition-colors ${
                  telemetry.autoBotEnabled
                    ? 'border-[#f87171] bg-[#45141b] text-[#fecaca] hover:bg-[#5c1a23]'
                    : 'border-[#34d399] bg-[#14532d] text-[#ecfdf5] hover:bg-[#166534]'
                }`}
              >
                {telemetry.autoBotEnabled ? '⏹ Oto-Botu Durdur' : '▶ Oto-Botu Başlat'}
              </button>
              <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10.5px] text-[#a7f3d0]">
                <span>Durum: {telemetry.botStatusLabel}</span>
                <span>Hedef: {telemetry.activeTargetName ?? 'Yok'}</span>
              </div>
            </section>

            {/* v4.7.1 All 15 Existing Bosses — Pixel-Art 1-Click Inspector + Clear */}
            <section
              data-testid="playtest-fantastic-boss-quick-grid"
              className="space-y-2 border border-[#4c3575] bg-[#140f24] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#f0abfc]">
                  🐉 15 Piksel Boss · Tek Tık İncele
                </div>
                <button
                  type="button"
                  data-testid="playtest-clear-boss-btn"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', { type: 'PLAYTEST_CLEAR_ACTIVE_BOSS' })
                  }
                  className="cursor-pointer border border-[#ef4444]/80 bg-[#3b1219] px-2 py-0.5 font-mono text-[10px] font-bold text-[#fecaca] hover:bg-[#521822]"
                >
                  🧹 Aktif Bossu Temizle
                </button>
              </div>
              <div className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto pr-0.5 font-mono text-[10px]">
                {allBosses.map((boss, idx) => {
                  const profile = getBossFantasticProfile(boss.id);
                  const badge = ARCHETYPE_BADGE_META[profile.archetype];
                  return (
                    <button
                      key={boss.id}
                      type="button"
                      data-testid={`playtest-spawn-boss-${boss.id}`}
                      title={`${idx + 1}. ${boss.name} — ${profile.fantasticName} (${badge.shortLabel})`}
                      onClick={() => {
                        if (snapshot.activeBossName !== null) {
                          eventBus.emit('UI_COMMAND', { type: 'PLAYTEST_CLEAR_ACTIVE_BOSS' });
                        }
                        setSelectedBossId(boss.id);
                        eventBus.emit('UI_COMMAND', {
                          type: 'PLAYTEST_SUMMON_AND_FIGHT',
                          kind: 'boss',
                          targetId: boss.id,
                          enableBot: false,
                        });
                      }}
                      className="flex cursor-pointer flex-col border border-[#3a4f78] bg-[#111c33] px-1.5 py-1 text-left transition-colors hover:border-[#facc15] hover:bg-[#192846]"
                    >
                      <div className="flex items-center gap-1 font-bold text-[#f1f5f9]">
                        <span aria-hidden="true">{badge.icon}</span>
                        <span className="truncate">{boss.name}</span>
                      </div>
                      <div className="truncate text-[9px] text-[#a5b4fc]">
                        {idx + 1}. {badge.shortLabel}
                        {profile.isSegmented ? ` (${profile.segmentCount}p)` : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Quick Summon & Fight */}
            <section className="space-y-2 border border-[#2b3f63] bg-[#101a2e] p-2.5">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#fcd34d]">
                ⚔ Hızlı Çağır &amp; Dövüş
              </div>
              <div className="grid grid-cols-3 gap-1 font-mono text-[10px] font-bold">
                {(
                  [
                    ['boss', '15 Boss'],
                    ['miniboss', '6 Mini-Boss'],
                    ['archetype', '5 AI Kalıbı'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSummonCategory(cat)}
                    className={`cursor-pointer border py-1 ${
                      summonCategory === cat
                        ? 'border-[#f59e0b] bg-[#36260b] text-[#fef08a]'
                        : 'border-[#2d4061] bg-[#132038] text-[#9fb2cf]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {summonCategory === 'boss' && (
                <select
                  aria-label="Boss Seç"
                  value={selectedBossId}
                  onChange={(e) => setSelectedBossId(e.target.value)}
                  className="w-full border border-[#3a527a] bg-[#0b1322] px-2 py-1.5 font-mono text-[11px] text-[#f4f7fb]"
                >
                  {allBosses.map((boss, idx) => (
                    <option key={boss.id} value={boss.id}>
                      {idx + 1}. {boss.name} (HP {boss.stats.maxHealth})
                    </option>
                  ))}
                </select>
              )}

              {summonCategory === 'miniboss' && (
                <select
                  aria-label="Mini-Boss Seç"
                  value={selectedMiniBossId}
                  onChange={(e) => setSelectedMiniBossId(e.target.value)}
                  className="w-full border border-[#3a527a] bg-[#0b1322] px-2 py-1.5 font-mono text-[11px] text-[#f4f7fb]"
                >
                  {allMiniBosses.map((mb) => (
                    <option key={mb.enemyId} value={mb.enemyId}>
                      {mb.name} ({mb.dungeonName})
                    </option>
                  ))}
                </select>
              )}

              {summonCategory === 'archetype' && (
                <select
                  aria-label="AI Kalıbı Seç"
                  value={selectedArchetypeEnemyId}
                  onChange={(e) => setSelectedArchetypeEnemyId(e.target.value)}
                  className="w-full border border-[#3a527a] bg-[#0b1322] px-2 py-1.5 font-mono text-[11px] text-[#f4f7fb]"
                >
                  {PLAYTEST_AI_ARCHETYPE_BUTTONS.map((item) => (
                    <option key={item.enemyId} value={item.enemyId}>
                      {item.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10.5px]">
                <button
                  type="button"
                  data-testid="playtest-summon-and-bot-btn"
                  onClick={() => handleSummon(true)}
                  className="cursor-pointer border border-[#34d399] bg-[#124034] px-2 py-1.5 font-bold text-[#ecfdf5] hover:bg-[#175445]"
                >
                  🤖 Çağır &amp; Botla Dövüş
                </button>
                <button
                  type="button"
                  onClick={() => handleSummon(false)}
                  className="cursor-pointer border border-[#f59e0b] bg-[#36260b] px-2 py-1.5 font-bold text-[#fef3c7] hover:bg-[#4a3410]"
                >
                  ⚔ Sadece Çağır
                </button>
              </div>
            </section>

            {/* Live Throttled Telemetry (~4 Hz) */}
            <section className="space-y-2 border border-[#2b3f63] bg-[#101a2e] p-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#93c5fd]">
                  📡 Canlı Savaş Telemetrisi (~4 Hz)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    eventBus.emit('UI_COMMAND', { type: 'PLAYTEST_RESET_TELEMETRY' })
                  }
                  className="cursor-pointer border border-[#32476b] bg-[#15223b] px-2 py-0.5 font-mono text-[10px] text-[#cbd8eb] hover:border-[#38bdf8]"
                >
                  Sıfırla
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] tabular-nums">
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">FPS</div>
                  <div className="font-bold text-[#7dd3fc]">{telemetry.fps}</div>
                </div>
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">Bot DPS</div>
                  <div className="font-bold text-[#34d399]">{telemetry.botDps}</div>
                </div>
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">Süre</div>
                  <div className="font-bold text-[#e7eef8]">
                    {telemetry.combatDurationSec.toFixed(1)}s
                  </div>
                </div>
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">Verilen</div>
                  <div className="font-bold text-[#fde047]">{telemetry.damageDealt}</div>
                </div>
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">Alınan</div>
                  <div className="font-bold text-[#fca5a5]">{telemetry.damageTaken}</div>
                </div>
                <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                  <div className="text-[9.5px] text-[#9fb2cf]">Ölüm</div>
                  <div className="font-bold text-[#f87171]">{telemetry.deathCount}</div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'audit' && (
          <>
            {/* Action Buttons */}
            <section className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
              <button
                type="button"
                data-testid="playtest-run-balance-btn"
                onClick={handleRunBalanceAudit}
                className="cursor-pointer border border-[#f59e0b] bg-[#36260b] px-3 py-2 font-bold text-[#fef3c7] hover:bg-[#4a3510]"
              >
                ⚖ Otomatik Denge Karnesi Çalıştır (15 Boss + 6 Mini-Boss)
              </button>
              <button
                type="button"
                data-testid="playtest-run-seed-scan-btn"
                disabled={seedScanProgress !== null}
                onClick={handleRunMultiSeedScan}
                className="cursor-pointer border border-[#38bdf8] bg-[#12314a] px-3 py-2 font-bold text-[#e0f2fe] hover:bg-[#194263] disabled:opacity-60"
              >
                {seedScanProgress ?? '🌍 3 Seed Dünya & Zindan Tara (v10 + BFS)'}
              </button>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  data-testid="playtest-copy-report-btn"
                  onClick={handleCopyReport}
                  className="flex-1 cursor-pointer border border-[#34d399] bg-[#11382d] px-2.5 py-1.5 font-bold text-[#d1fae5] hover:bg-[#164a3b]"
                >
                  {copiedNotice ? '✓ Rapor Panoya Kopyalandı!' : '📋 Raporu Kopyala'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowFallbackReport((v) => !v)}
                  className="cursor-pointer border border-[#32476b] bg-[#132038] px-2.5 py-1.5 text-[#cbd8eb] hover:border-[#38bdf8]"
                >
                  {showFallbackReport ? 'Metni Gizle' : 'Metni Göster'}
                </button>
              </div>
            </section>

            {/* Balance Audit Results */}
            {balanceReport && (
              <section className="space-y-2 border border-[#3a4f73] bg-[#0f192d] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10.5px] font-bold">
                  <span className="text-[#fcd34d]">⚖ Denge Özeti</span>
                  <span className="text-[#86efac]">
                    ✅ {balanceReport.summaryCounts.balanced} · ⚠{' '}
                    {balanceReport.summaryCounts.tooFast} · 🔴{' '}
                    {balanceReport.summaryCounts.tooHarsh}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                    <div className="text-[#9fb2cf]">Dış / İç Can &amp; Saldırı</div>
                    <div className="font-bold text-[#c4b5fd]">
                      {balanceReport.outerVsInner.hpRatio}× HP ·{' '}
                      {balanceReport.outerVsInner.atkRatio}× ATK
                    </div>
                  </div>
                  <div className="border border-[#233554] bg-[#0b1322] p-1.5">
                    <div className="text-[#9fb2cf]">
                      {balanceReport.dropSummary.totalSignatureDrops} İmza +{' '}
                      {balanceReport.dropSummary.totalDungeonKeys} Anahtar
                    </div>
                    <div className="font-bold text-[#7dd3fc]">
                      N %{balanceReport.dropSummary.normalMinPct}-%
                      {balanceReport.dropSummary.normalMaxPct} · U %
                      {balanceReport.dropSummary.expertMinPct}-%
                      {balanceReport.dropSummary.expertMaxPct}
                    </div>
                  </div>
                </div>

                <div className="font-mono text-[10px] font-bold text-[#93c5fd]">
                  15 Boss Tahmini TTK &amp; Dayanım
                </div>
                <div className="max-h-48 space-y-1 overflow-y-auto pr-0.5 font-mono text-[10px]">
                  {balanceReport.bosses.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-1 border border-[#1f314f] bg-[#0b1322] px-2 py-1"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[#f1f5f9]">{row.name}</div>
                        <div className="text-[9.5px] text-[#9fb2cf]">
                          HP {row.maxHp} · DEF {row.defense} · ~{row.estimatedTtkSec}s ·{' '}
                          {row.estimatedHitsToDie} vuruş
                        </div>
                      </div>
                      <span className="shrink-0 text-[9.5px] font-bold">{row.statusBadge}</span>
                    </div>
                  ))}
                </div>

                <div className="font-mono text-[10px] font-bold text-[#93c5fd]">
                  6 Zindan Mini-Bossu
                </div>
                <div className="space-y-1 font-mono text-[10px]">
                  {balanceReport.miniBosses.map((row) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-1 border border-[#1f314f] bg-[#0b1322] px-2 py-1"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold text-[#f1f5f9]">{row.name}</div>
                        <div className="text-[9.5px] text-[#9fb2cf]">
                          HP {row.maxHp} · DEF {row.defense} · ~{row.estimatedTtkSec}s ·{' '}
                          {row.estimatedHitsToDie} vuruş
                        </div>
                      </div>
                      <span className="shrink-0 text-[9.5px] font-bold">{row.statusBadge}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Multi-Seed Scan Results */}
            {seedScanReport && (
              <section className="space-y-1.5 border border-[#3a4f73] bg-[#0f192d] p-2.5 font-mono text-[10px]">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[#7dd3fc]">🌍 3 Seed Tarama Sonucu</span>
                  <span className={seedScanReport.allPassed ? 'text-[#4ade80]' : 'text-[#f87171]'}>
                    {seedScanReport.allPassed ? 'TÜMÜ GEÇTİ ✅' : 'HATA VAR 🔴'} (
                    {seedScanReport.totalElapsedMs}ms)
                  </span>
                </div>
                {seedScanReport.seeds.map((s) => (
                  <div
                    key={s.seed}
                    className="space-y-0.5 border border-[#223556] bg-[#0b1322] p-2"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>
                        Seed #{s.seed} (v{s.worldGenVersion})
                      </span>
                      <span className={s.passed ? 'text-[#4ade80]' : 'text-[#f87171]'}>
                        {s.passed ? 'GEÇTİ ✅' : 'SORUN 🔴'} · {s.elapsedMs}ms
                      </span>
                    </div>
                    <div className="text-[9.5px] text-[#9fb2cf]">
                      Zindan BFS: {s.reachableDungeons}/{s.dungeonCount} · Sol Hiçlik:{' '}
                      {s.leftVoidRiftTiles} · Sağ Kızıl: {s.rightCrimsonRuinsTiles}
                    </div>
                    <div className="text-[9.5px] text-[#9fb2cf]">
                      Kara Uçurum: Gölge {s.shadowOreTiles} · Çekirdek {s.abyssCoreOreTiles}
                    </div>
                    {s.issues.length > 0 && (
                      <div className="text-[9.5px] text-[#fca5a5]">
                        ⚠ {s.issues.join(' | ')}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}

            {/* Readonly Copy Fallback Textarea */}
            {showFallbackReport && (
              <textarea
                readOnly
                aria-label="Playtest Rapor Metni"
                value={formattedReport}
                rows={8}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full border border-[#3a527a] bg-[#070d18] p-2 font-mono text-[10px] text-[#cbd8eb]"
              />
            )}
          </>
        )}
      </div>
    </aside>
  );
}
