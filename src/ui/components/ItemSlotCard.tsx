import type { MouseEvent, ReactNode } from 'react';
import { getItemById } from '../../data/ItemRegistry';
import { getGemById } from '../../data/GemRegistry';
import type { InventorySlot } from '../../data/types';
import {
  getEffectiveEquipmentRarity,
  isPurityEligibleItem,
  PURITY_VISUAL_META,
  shouldShowItemRarityPresentation,
} from '../../systems/itemQualityLogic';
import { getRarityVisualMeta } from '../../systems/uiLogic';
import { PixelIcon } from '../PixelIcon';

export interface ItemSlotCardProps {
  readonly slot: InventorySlot | null;
  readonly size?: 'xs' | 'sm' | 'md' | 'bag' | 'lg';
  readonly active?: boolean;
  readonly selected?: boolean;
  readonly dimmed?: boolean;
  readonly keyLabel?: string;
  readonly placeholderLabel?: string;
  readonly placeholderGlyph?: string;
  readonly placeholderIcon?: ReactNode;
  readonly testId?: string;
  readonly title?: string;
  readonly draggable?: boolean;
  readonly nonInteractive?: boolean;
  readonly onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onAuxClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onMouseEnter?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onMouseMove?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onMouseLeave?: () => void;
  readonly onDragStart?: () => void;
  readonly onDragOver?: (event: React.DragEvent<HTMLButtonElement>) => void;
  readonly onDrop?: () => void;
}

const SIZE_MAP = {
  xs: { box: 'h-9 w-9', icon: 22 },
  sm: { box: 'h-10 w-10 sm:h-11 sm:w-11', icon: 24 },
  md: { box: 'h-11 w-11 sm:h-12 sm:w-12', icon: 28 },
  bag: { box: 'h-11 w-11 sm:h-[52px] sm:w-[52px]', icon: 30 },
  lg: { box: 'h-12 w-12 sm:h-14 sm:w-14', icon: 32 },
} as const;

/**
 * Unified v2.3.0 / v2.4.0 Pixel-RPG Item Slot Card used across HUD Hotbar, Inventory, Chest, Enchant & Forge.
 * Displays rarity border + subtle inner glow, 16x16 pixelated icon, bottom-right count,
 * top-left gold +1..+5 upgrade badge, top-right purple enchant star (✦), and bottom gem color dots.
 */
export function ItemSlotCard({
  slot,
  size = 'md',
  active = false,
  selected = false,
  dimmed = false,
  keyLabel,
  placeholderLabel,
  placeholderGlyph,
  placeholderIcon,
  testId,
  title,
  draggable = false,
  nonInteractive = false,
  onClick,
  onAuxClick,
  onContextMenu,
  onMouseEnter,
  onMouseMove,
  onMouseLeave,
  onDragStart,
  onDragOver,
  onDrop,
}: ItemSlotCardProps) {
  const def = slot ? getItemById(slot.itemId) : undefined;
  const showRarityFrame = Boolean(slot && def && shouldShowItemRarityPresentation(def));
  const effectiveRarity = showRarityFrame && slot ? getEffectiveEquipmentRarity(slot, def) : null;
  const rarityMeta = effectiveRarity ? getRarityVisualMeta(effectiveRarity) : null;
  const dims = SIZE_MAP[size];

  const hasUpgrade = Boolean(slot && slot.upgradeLevel > 0);
  const hasEnchant = Boolean(slot && slot.enchantId);
  const showPurityBadge = Boolean(
    slot &&
      def &&
      isPurityEligibleItem(def) &&
      (slot.purity === 'pure' || slot.purity === 'flawless')
  );
  const purityMeta =
    showPurityBadge && slot?.purity ? PURITY_VISUAL_META[slot.purity] : null;
  const gems = slot?.socketedGems ?? [];

  const borderColor = active
    ? '#f2b749'
    : selected
      ? '#60a5fa'
      : rarityMeta
        ? rarityMeta.borderHex
        : purityMeta
          ? purityMeta.borderHex
          : slot
            ? '#465a7a'
            : '#2b3d5e';

  const boxShadow = active
    ? 'inset 0 0 0 1px rgba(254, 240, 138, 0.5), 0 0 10px rgba(242, 183, 73, 0.34)'
    : selected
      ? 'inset 0 0 0 1px rgba(147, 197, 253, 0.55), 0 0 9px rgba(96, 165, 250, 0.32)'
      : rarityMeta
        ? `inset 0 0 10px ${rarityMeta.glowRgba}, inset 0 2px 3px rgba(2, 5, 12, 0.72)`
        : purityMeta
          ? `inset 0 0 8px ${purityMeta.borderHex}33, inset 0 2px 3px rgba(2, 5, 12, 0.78)`
          : 'inset 0 2px 3px rgba(2, 5, 12, 0.84)';

  const backgroundColor = active
    ? 'rgba(34, 46, 68, 0.96)'
    : rarityMeta
      ? rarityMeta.bgTintRgba
      : 'rgba(10, 16, 30, 0.92)';

  const sharedStyle = {
    borderColor,
    boxShadow,
    backgroundColor,
  };
  const sharedClassName = `rpg-slot relative flex shrink-0 items-center justify-center overflow-hidden p-0.5 ${
    nonInteractive ? '' : 'cursor-pointer'
  } ${dims.box} ${dimmed ? 'opacity-45' : ''} focus-visible:outline-2 focus-visible:outline-[#f2b749]`;

  const innerContent = (
    <>
      {/* Keycap label (top-left if no upgrade badge, otherwise bottom-left so they never collide) */}
      {keyLabel && (
        <span
          className={`pointer-events-none absolute z-10 font-mono text-[8.5px] font-bold leading-none ${
            hasUpgrade ? 'bottom-0.5 left-0.5' : 'left-0.5 top-0.5'
          } ${active ? 'text-[#fef08a]' : 'text-[#8ea6ca]'}`}
        >
          {keyLabel}
        </span>
      )}

      {/* Top-left gold upgrade level badge (+1..+5) */}
      {hasUpgrade && slot && (
        <span
          data-testid={testId ? `${testId}-upgrade` : undefined}
          className="pointer-events-none absolute left-0.5 top-0.5 z-10 border border-[#f59e0b]/80 bg-[#3a2408]/95 px-0.5 font-mono text-[8.5px] font-extrabold leading-[1.05] text-[#fde68a]"
        >
          +{slot.upgradeLevel}
        </span>
      )}

      {/* Top-right purple enchant star (✦) or material purity badge (✦ Saf / ★ Kusursuz) */}
      {hasEnchant ? (
        <span
          data-testid={testId ? `${testId}-enchant` : undefined}
          className="pointer-events-none absolute right-0.5 top-0 z-10 text-[10px] font-black leading-none text-[#d8b4fe] [text-shadow:0_0_5px_rgba(168,85,247,0.95)]"
        >
          ✦
        </span>
      ) : (
        purityMeta && (
          <span
            data-testid={testId ? `${testId}-purity` : undefined}
            style={{ color: purityMeta.colorHex }}
            className="pointer-events-none absolute right-0.5 top-0 z-10 text-[10px] font-black leading-none [text-shadow:0_0_5px_rgba(0,0,0,0.95)]"
          >
            {purityMeta.badge}
          </span>
        )
      )}

      {/* Main 16x16 pixelated item icon or placeholder */}
      {slot && def ? (
        <PixelIcon
          iconKey={def.iconKey}
          size={dims.icon}
          alt={def.name}
          className="pixel-icon pointer-events-none"
        />
      ) : (
        <span className="pointer-events-none flex flex-col items-center justify-center text-center text-[9px] font-semibold leading-tight text-[#52698c]">
          {placeholderIcon ? (
            <span className="opacity-65">{placeholderIcon}</span>
          ) : (
            placeholderGlyph && <span className="text-xs opacity-65">{placeholderGlyph}</span>
          )}
          {placeholderLabel && <span className="max-w-full truncate px-0.5">{placeholderLabel}</span>}
        </span>
      )}

      {/* Bottom-left/center socketed gem color dots */}
      {gems.length > 0 && (
        <span className="pointer-events-none absolute bottom-0.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 bg-[#060b16]/80 px-0.5">
          {gems.map((gemId, idx) => {
            const gem = getGemById(gemId);
            return (
              <span
                key={`${gemId}-${idx}`}
                className="h-1.5 w-1.5 rounded-full border border-black/70"
                style={{ backgroundColor: gem?.colorHex ?? '#fde047' }}
              />
            );
          })}
        </span>
      )}

      {/* Bottom-right readable stack count */}
      {slot && slot.count > 1 && (
        <span className="pointer-events-none absolute bottom-0 right-0.5 z-10 font-mono text-[10px] font-extrabold leading-none text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.95),1px_0_1px_rgba(0,0,0,0.95)]">
          {slot.count}
        </span>
      )}
    </>
  );

  if (nonInteractive) {
    return (
      <div data-testid={testId} title={title} style={sharedStyle} className={sharedClassName}>
        {innerContent}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-testid={testId}
      title={title}
      draggable={draggable && Boolean(slot)}
      onClick={onClick}
      onAuxClick={onAuxClick}
      onContextMenu={onContextMenu}
      onMouseEnter={onMouseEnter}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      style={sharedStyle}
      className={sharedClassName}
    >
      {innerContent}
    </button>
  );
}
