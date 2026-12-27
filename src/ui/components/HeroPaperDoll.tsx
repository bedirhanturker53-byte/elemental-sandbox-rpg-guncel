import { useEffect, useRef } from 'react';
import { renderHeroPaperDoll } from '../../assets/heroSpriteRenderer';
import { getGemById } from '../../data/GemRegistry';
import { getItemById } from '../../data/ItemRegistry';
import type { EquipmentState, InventorySlot } from '../../data/types';
import { clampUpgradeLevel, normalizeSocketedGems } from '../../systems/upgradeGemLogic';
import { PixelIcon } from '../PixelIcon';

export interface HeroPaperDollProps {
  readonly equipment: EquipmentState;
  readonly heldSlot: InventorySlot | null;
  readonly level: number;
  readonly activeTitleName?: string | null;
  readonly activeTitleColor?: string | null;
  readonly totalDefense: number;
  readonly hideHelmet: boolean;
  readonly onToggleHideHelmet?: () => void;
}

function resolveEquipmentAuraHex(equipment: EquipmentState): string | null {
  const pieces = [
    equipment.helmet,
    equipment.chest,
    equipment.legs,
    equipment.ring1,
    equipment.ring2,
    equipment.necklace,
    equipment.trinket,
  ];
  for (const piece of pieces) {
    if (!piece) continue;
    const gems = normalizeSocketedGems(piece.socketedGems) ?? [];
    if (gems.length > 0) {
      const gem = getGemById(gems[0]);
      if (gem) {
        return gem.colorHex;
      }
    }
    if (clampUpgradeLevel(piece.upgradeLevel) >= 3) {
      return '#facc15';
    }
  }
  return null;
}

/**
 * Single-source 4x integer-scaled pixel-art Hero preview for the Inventory Paper-Doll pedestal.
 * Uses the exact same 28x44 heroSpriteRenderer.ts engine as in-world PlayerController sprites,
 * reflecting all 4 armor silhouettes, upgrade/gem aura, cosmetic hideHelmet, and held item.
 */
export function HeroPaperDoll({
  equipment,
  heldSlot,
  level,
  activeTitleName,
  activeTitleColor,
  totalDefense,
  hideHelmet,
  onToggleHideHelmet,
}: HeroPaperDollProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const helmetItemId = equipment.helmet?.itemId ?? null;
  const chestItemId = equipment.chest?.itemId ?? null;
  const legsItemId = equipment.legs?.itemId ?? null;
  const auraColorHex = resolveEquipmentAuraHex(equipment);
  const heldDef = heldSlot ? getItemById(heldSlot.itemId) : undefined;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    renderHeroPaperDoll(ctx, canvas.width, canvas.height, {
      loadout: {
        helmetItemId,
        chestItemId,
        legsItemId,
        hideHelmet,
      },
      auraColorHex,
      pose: 'idle_0',
    });
  }, [helmetItemId, chestItemId, legsItemId, hideHelmet, auraColorHex]);

  return (
    <div
      data-testid="paper-doll-preview"
      className="relative flex h-[204px] flex-1 flex-col items-center justify-between overflow-hidden rounded-md border border-[#30466b] bg-[radial-gradient(ellipse_at_50%_62%,rgba(46,80,136,0.34),rgba(7,12,24,0.96)_76%)] px-2.5 py-2"
      style={{
        boxShadow: 'inset 0 2px 14px rgba(0,0,0,0.72), inset 0 0 0 1px rgba(242,183,73,0.12)',
      }}
    >
      {/* Top level badge + cosmetic Hide/Show Helmet toggle */}
      <div className="flex w-full items-center justify-between gap-1.5 text-xs">
        <span className="rounded border border-[#f2b749]/60 bg-[#2b1f0b]/90 px-2 py-0.5 font-mono font-extrabold text-[#fef08a]">
          Sv.{level}
        </span>
        <button
          type="button"
          data-testid="toggle-hide-helmet-btn"
          aria-pressed={hideHelmet}
          onClick={onToggleHideHelmet}
          title={
            hideHelmet
              ? 'Miğfer kozmetik olarak gizli (statlar %100 aktif) — göstermek için tıkla'
              : 'Miğferi kozmetik olarak gizle (statlar %100 aktif kalır)'
          }
          className={`flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-bold transition-colors ${
            hideHelmet
              ? 'border-[#38bdf8]/75 bg-[#0f2942]/90 text-[#bae6fd] hover:border-[#7dd3fc]'
              : 'border-[#394d70] bg-[#0c1629]/90 text-[#c4d4eb] hover:border-[#f2b749]/70 hover:text-[#fef08a]'
          }`}
        >
          <span aria-hidden="true">{hideHelmet ? '🙈' : '👁'}</span>
          <span>{hideHelmet ? 'Gizli' : 'Miğfer'}</span>
        </button>
      </div>

      {/* Live 3x crisp integer-scaled Hero Canvas (exact 28x44 -> 84x132) + Held Item */}
      <div className="relative flex flex-1 items-center justify-center">
        {/* Pedestal floor rune ring */}
        <div className="pointer-events-none absolute bottom-1 h-3 w-24 rounded-full border border-[#f2b749]/35 bg-[#0a1324]/85 shadow-[0_0_12px_rgba(242,183,73,0.2)]" />

        <canvas
          ref={canvasRef}
          width={84}
          height={132}
          data-testid="paper-doll-canvas"
          data-hide-helmet={hideHelmet ? 'true' : 'false'}
          className="relative z-10 h-[132px] w-[84px]"
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Held weapon / tool / block positioned cleanly at hero's front hand */}
        {heldDef && (
          <div
            data-testid="paper-doll-held-icon"
            className="pointer-events-none absolute bottom-[38px] -right-2 z-20 flex h-8 w-8 items-center justify-center"
            title={heldDef.name}
          >
            <PixelIcon
              iconKey={heldDef.iconKey}
              size={heldDef.category === 'block' ? 20 : 28}
              alt={heldDef.name}
              className="pixel-icon drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
            />
          </div>
        )}
      </div>

      {/* Bottom pedestal title / defense strip */}
      <div className="flex w-full items-center justify-between gap-1.5 font-mono text-xs font-bold tracking-wide text-[#9cb3d4]">
        <span
          className="truncate"
          style={{ color: activeTitleColor ?? '#9cb3d4' }}
          title={activeTitleName ?? 'Maceracı'}
        >
          {activeTitleName ?? 'Maceracı'}
        </span>
        <span data-testid="paper-doll-defense" className="shrink-0 text-[#8fb4e8]">
          🛡 {totalDefense}
        </span>
      </div>
    </div>
  );
}
