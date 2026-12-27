import { assetRegistry } from '../assets/AssetRegistry';
import { getElementById } from '../data/ElementRegistry';
import type {
  ActiveBossSnapshot,
  BossActiveElement,
  BossArenaEffectId,
  PlayableElementId,
} from '../data/types';
import { STATUS_EFFECT_META } from '../systems/statusEffectLogic';

const BOSS_ELEMENT_BADGE: Readonly<Record<BossActiveElement, string>> = Object.freeze({
  fire: 'border-[#c2410c] bg-[#431407]/95 text-[#fdba74]',
  water: 'border-[#0284c7] bg-[#082f49]/95 text-[#7dd3fc]',
  earth: 'border-[#4d7c0f] bg-[#1a2e05]/95 text-[#bef264]',
  air: 'border-[#64748b] bg-[#1e293b]/95 text-[#e0f2fe]',
  frost: 'border-[#38bdf8] bg-[#082f49]/95 text-[#bae6fd]',
  lightning: 'border-[#facc15] bg-[#2e2408]/95 text-[#fef08a]',
  balance: 'border-[#c084fc] bg-[#2e1065]/95 text-[#f5d0fe]',
});

const ACTIVE_ELEMENT_LABEL: Readonly<Record<BossActiveElement, string>> = Object.freeze({
  fire: 'Ateş',
  water: 'Su',
  earth: 'Toprak',
  air: 'Hava',
  frost: '❄️ Buz',
  lightning: '⚡ Yıldırım',
  balance: 'Kadim Denge',
});

const ELEMENT_FRAME_THEME: Readonly<
  Record<
    BossActiveElement,
    {
      readonly border: string;
      readonly fill: string;
      readonly fillGradient?: string;
      readonly pill: string;
    }
  >
> = Object.freeze({
  fire: {
    border: 'border-[#f97316]',
    fill: '#ea580c',
    pill: 'border-[#ea580c] bg-[#3b1507] text-[#fed7aa]',
  },
  water: {
    border: 'border-[#0ea5e9]',
    fill: '#0284c7',
    pill: 'border-[#0284c7] bg-[#08283d] text-[#bae6fd]',
  },
  earth: {
    border: 'border-[#84cc16]',
    fill: '#65a30d',
    pill: 'border-[#65a30d] bg-[#1a2b0d] text-[#d9f99d]',
  },
  air: {
    border: 'border-[#38bdf8]',
    fill: '#0ea5e9',
    pill: 'border-[#38bdf8] bg-[#10263b] text-[#e0f2fe]',
  },
  frost: {
    border: 'border-[#7dd3fc]',
    fill: '#0284c7',
    fillGradient: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 55%, #bae6fd 100%)',
    pill: 'border-[#38bdf8] bg-[#082f49] text-[#bae6fd]',
  },
  lightning: {
    border: 'border-[#facc15]',
    fill: '#eab308',
    fillGradient: 'linear-gradient(90deg, #ca8a04 0%, #facc15 55%, #fef08a 100%)',
    pill: 'border-[#facc15] bg-[#2e2408] text-[#fef08a]',
  },
  balance: {
    border: 'border-[#c084fc]',
    fill: '#a855f7',
    fillGradient: 'linear-gradient(90deg, #ea580c 0%, #eab308 25%, #22c55e 50%, #06b6d4 75%, #a855f7 100%)',
    pill: 'border-[#c084fc] bg-[#2e1065] text-[#f5d0fe]',
  },
});

const ARENA_EFFECT_STYLE: Readonly<Record<BossArenaEffectId, string>> = Object.freeze({
  lava_hazards: 'border-[#f97316] bg-[#3b1407] text-[#fed7aa]',
  water_currents: 'border-[#38bdf8] bg-[#082c42] text-[#bae6fd]',
  armor_shattered: 'border-[#f59e0b] bg-[#33200a] text-[#fde68a]',
  shifting_winds: 'border-[#818cf8] bg-[#1b1f44] text-[#e0e7ff]',
  blizzard_chill: 'border-[#7dd3fc] bg-[#082f49] text-[#e0f2fe]',
  supercell_storm: 'border-[#facc15] bg-[#2e2408] text-[#fef08a]',
  echo_inferno_floor: 'border-[#c026d3] bg-[#3b0b2e] text-[#f5d0fe]',
  echo_abyssal_surge: 'border-[#a855f7] bg-[#211044] text-[#e9d5ff]',
  echo_quake_shatter: 'border-[#a3e635] bg-[#232f0c] text-[#ecfccb]',
  echo_cyclone_gale: 'border-[#c084fc] bg-[#27124d] text-[#f3e8ff]',
  astral_rift_enrage: 'border-[#c084fc] bg-[#240d42] text-[#f5d0fe]',
  solar_wrath_halo: 'border-[#f59e0b] bg-[#3b1208] text-[#fef08a]',
  abyss_sovereign_domain: 'border-[#2dd4bf] bg-[#0b1f2c] text-[#99f6e4]',
});

interface BossBarProps {
  readonly boss: ActiveBossSnapshot;
}

export function BossBar({ boss }: BossBarProps) {
  const hpPct = boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
  const activeElement: BossActiveElement = boss.activeElement ?? boss.elements[0] ?? 'earth';
  const isMultiElementFinal = boss.elements.length > 1;
  const isEchoBoss = boss.tier === 'echo';
  const theme = ELEMENT_FRAME_THEME[activeElement];

  const fillHex = isEchoBoss
    ? '#a855f7'
    : !isMultiElementFinal && boss.phaseNumber === 3
      ? '#dc2626'
      : !isMultiElementFinal && boss.phaseNumber === 2 && activeElement === 'earth'
        ? '#d97706'
        : theme.fill;
  const frameBorder = isEchoBoss
    ? 'border-[#c084fc]'
    : !isMultiElementFinal && boss.phaseNumber === 3
      ? 'border-[#ef4444]'
      : !isMultiElementFinal && boss.phaseNumber === 2 && activeElement === 'earth'
        ? 'border-[#f59e0b]'
        : theme.border;
  const phasePillClass = isEchoBoss
    ? 'border-[#c084fc] bg-[#2e1065] text-[#f5d0fe]'
    : !isMultiElementFinal && boss.phaseNumber === 3
      ? 'border-[#ef4444] bg-[#361116] text-[#fecaca]'
      : !isMultiElementFinal && boss.phaseNumber === 2 && activeElement === 'earth'
        ? 'border-[#f59e0b] bg-[#33200a] text-[#fde68a]'
        : theme.pill;
  const hasBottomRow =
    boss.arenaEffectLabel !== null ||
    boss.activeStatusEffects.length > 0 ||
    boss.activeTelegraph !== null;

  const displayName = boss.fantasticName ?? boss.name;
  const displayTitle = boss.fantasticTitle ?? boss.title;
  const phaseRoman =
    boss.phaseRoman ??
    (boss.phaseNumber === 1
      ? 'FAZ I'
      : boss.phaseNumber === 2
        ? 'FAZ II'
        : boss.phaseNumber === 3
          ? 'FAZ III'
          : `FAZ ${boss.phaseNumber}`);

  return (
    <section
      aria-label={`Boss: ${displayName}`}
      data-testid="boss-bar"
      data-boss-id={boss.bossId}
      data-boss-tier={boss.tier}
      data-boss-archetype={boss.fantasticArchetype ?? ''}
      data-phase={boss.phaseNumber}
      data-active-element={activeElement}
      data-arena-effect={boss.arenaEffectId ?? ''}
      className={`safe-area-bossbar pointer-events-none fixed left-1/2 z-20 w-[390px] [@media(min-width:1024px)]:w-[564px] max-w-[calc(100vw-2rem)] -translate-x-1/2 border-2 ${frameBorder} bg-[#0d1526]/94 px-2.5 py-1.5 [@media(min-height:560px)]:px-3.5 [@media(min-height:560px)]:py-2.5 text-[#f4f7fb] shadow-[0_6px_0_rgba(5,9,18,0.88)] select-none`}
    >
      {/* Top Row: Boss Name, Echo / Active Element Badge & Phase Label */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 shrink-0 rotate-45 border border-[#0b101b]"
            style={{ backgroundColor: fillHex }}
          />
          <h2
            data-testid="boss-bar-name"
            className="truncate text-sm font-extrabold tracking-wide text-[#f8fafc] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]"
          >
            {displayName}
          </h2>
          {isEchoBoss && (
            <span
              data-testid="boss-bar-echo-badge"
              className="shrink-0 border border-[#e879f9] bg-[#3b0764] px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold tracking-wider text-[#fae8ff]"
            >
              ⚡ KADİM YANKI
            </span>
          )}
          <div className="flex shrink-0 items-center gap-1">
            {isMultiElementFinal ? (
              <span
                data-testid="boss-bar-active-element"
                className={`border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide ${BOSS_ELEMENT_BADGE[activeElement]}`}
              >
                {ACTIVE_ELEMENT_LABEL[activeElement]}
              </span>
            ) : (
              boss.elements.map((el: PlayableElementId) => {
                const elDef = getElementById(el);
                return (
                  <span
                    key={el}
                    data-testid={`boss-bar-element-${el}`}
                    className={`border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide ${BOSS_ELEMENT_BADGE[el]}`}
                  >
                    {el === 'frost' ? '❄️ Buz' : el === 'lightning' ? '⚡ Yıldırım' : (elDef?.name ?? el)}
                  </span>
                );
              })
            )}
          </div>
        </div>

        <span
          data-testid="boss-bar-phase"
          className={`shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide ${phasePillClass}`}
        >
          {phaseRoman} · {boss.phaseName}
        </span>
      </div>

      {/* Main HP Bar with Phase Threshold Dividers */}
      <div className="relative h-5 w-full overflow-hidden border border-[#2f4263] bg-[#130d15]">
        <div
          data-testid="boss-bar-fill"
          className="h-full transition-[width] duration-150"
          style={{
            width: `${hpPct}%`,
            background: theme.fillGradient ?? fillHex,
          }}
        />

        {/* Phase threshold divider markers */}
        {boss.phaseThresholds.map((ratio) => {
          const leftPct = Math.round(ratio * 100);
          return (
            <span
              key={ratio}
              aria-hidden="true"
              data-testid={`boss-threshold-${leftPct}`}
              style={{ left: `${leftPct}%` }}
              className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[#090d16]/90 shadow-[0_0_2px_rgba(255,255,255,0.4)]"
            />
          );
        })}

        {/* Crisp HP Readout */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2 font-mono text-[11px] font-bold tabular-nums [text-shadow:0_1px_2px_rgba(0,0,0,0.95)]">
          <span className="truncate pr-2 text-[10px] tracking-wider text-[#e2e8f0]/90">
            {displayTitle}
          </span>
          <span data-testid="boss-bar-hp" className="shrink-0 text-[#ffffff]">
            {boss.hp} / {boss.maxHp} ({Math.ceil(hpPct)}%)
          </span>
        </div>
      </div>

      {/* Bottom Row: Arena Effect, Active Status Effects & Incoming Telegraph Warning */}
      {hasBottomRow && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {boss.arenaEffectId && boss.arenaEffectLabel && (
              <span
                data-testid="boss-bar-arena-effect"
                data-effect-id={boss.arenaEffectId}
                className={`border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide ${ARENA_EFFECT_STYLE[boss.arenaEffectId]}`}
              >
                Arena: {boss.arenaEffectLabel}
                {boss.arenaEffectId === 'armor_shattered' ||
                boss.arenaEffectId === 'echo_quake_shatter'
                  ? ` · DEF ${boss.effectiveDefense}`
                  : ''}
              </span>
            )}

            {boss.activeStatusEffects.length > 0 && (
              <div
                data-testid="boss-bar-statuses"
                className="flex flex-wrap items-center gap-1 font-mono text-[9.5px] tabular-nums"
              >
                {boss.activeStatusEffects.map((effect) => {
                  const meta = STATUS_EFFECT_META[effect.id];
                  const iconUrl = assetRegistry.getIconDataUrl(meta.iconKey);
                  return (
                    <div
                      key={effect.id}
                      data-testid={`boss-status-${effect.id}`}
                      style={{ borderColor: meta.colorHex }}
                      className="flex items-center gap-1 border bg-[#101c30] px-1.5 py-0.5"
                    >
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt={meta.label}
                          width={12}
                          height={12}
                          draggable={false}
                          className="h-3 w-3 shrink-0 [image-rendering:pixelated]"
                        />
                      )}
                      <span style={{ color: meta.colorHex }} className="font-bold">
                        {meta.shortLabel}
                      </span>
                      <span className="text-[#cbd8eb]">
                        {(effect.remainingMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {boss.activeTelegraph && (
            <div
              data-testid="boss-bar-telegraph"
              data-attack-id={boss.activeTelegraph.attackId}
              data-unblockable={boss.activeTelegraph.unblockable ? 'true' : 'false'}
              className={`ml-auto flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-bold ${
                boss.activeTelegraph.unblockable
                  ? 'border-[#ef4444] bg-[#361116] text-[#fecaca]'
                  : 'border-[#f59e0b] bg-[#33200a] text-[#fde68a]'
              }`}
            >
              <span>! {boss.activeTelegraph.label}</span>
              {boss.activeTelegraph.unblockable && (
                <span className="border border-[#f87171]/70 bg-[#521218] px-1 text-[8.5px] text-[#fee2e2]">
                  KIRILAMAZ
                </span>
              )}
              <span className="h-1.5 w-12 overflow-hidden bg-[#0c111d]">
                <span
                  className="block h-full"
                  style={{
                    width: `${Math.round(boss.activeTelegraph.progress * 100)}%`,
                    backgroundColor: boss.activeTelegraph.unblockable ? '#ef4444' : '#f59e0b',
                  }}
                />
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
