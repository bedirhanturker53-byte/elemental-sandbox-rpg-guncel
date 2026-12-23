import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { eventBus, type MinimapSize } from '../core/EventBus';
import { gameManager } from '../core/GameManager';
import type { ExplorationSnapshot, LastDeathPos, WorldPlayableBounds } from '../data/types';
import { getMapPinCategoryMeta, WAYSTONE_COLOR_HEX } from '../systems/explorationLogic';
import type { HudDeviceTier } from '../systems/touchInputLogic';
import { getActiveWorldBounds } from '../systems/worldBarrierLogic';
import { renderMinimapViewport } from './mapRenderer';

export interface MinimapSizeSpec {
  readonly id: MinimapSize;
  readonly shortLabel: 'S' | 'M' | 'L';
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

export const MINIMAP_SIZE_SPECS: Readonly<Record<MinimapSize, MinimapSizeSpec>> = Object.freeze({
  small: Object.freeze({
    id: 'small',
    shortLabel: 'S',
    label: 'Küçük',
    width: 152,
    height: 100,
  }),
  medium: Object.freeze({
    id: 'medium',
    shortLabel: 'M',
    label: 'Orta',
    width: 210,
    height: 138,
  }),
  large: Object.freeze({
    id: 'large',
    shortLabel: 'L',
    label: 'Büyük',
    width: 280,
    height: 184,
  }),
});

const MINIMAP_SIZE_ORDER: readonly MinimapSize[] = ['small', 'medium', 'large'];

interface MinimapProps {
  readonly tileX: number;
  readonly tileY: number;
  readonly exploration: ExplorationSnapshot;
  readonly lastDeathPos?: LastDeathPos | null;
  readonly outerRealmsUnlocked?: boolean;
  readonly worldPlayableBounds?: WorldPlayableBounds;
  readonly isVisible: boolean;
  readonly minimapSize?: MinimapSize;
  readonly hudDeviceTier?: HudDeviceTier;
  readonly hudScale?: number;
  readonly onChangeMinimapSize?: (size: MinimapSize) => void;
  readonly onToggleVisible: () => void;
  readonly onOpenWorldMap: () => void;
}

export function Minimap({
  tileX,
  tileY,
  exploration,
  lastDeathPos = null,
  outerRealmsUnlocked = true,
  worldPlayableBounds,
  isVisible,
  minimapSize = 'small',
  hudDeviceTier = 'desktop',
  hudScale = 1,
  onChangeMinimapSize,
  onToggleVisible,
  onOpenWorldMap,
}: MinimapProps) {
  const [zoomLevel, setZoomLevel] = useState<1 | 2>(1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);

  const isTabletOrCompact =
    hudDeviceTier === 'tablet' ||
    hudDeviceTier === 'phone' ||
    (typeof window !== 'undefined' && (window.innerWidth <= 1024 || window.innerHeight <= 520));
  const effectiveSize: MinimapSize =
    isTabletOrCompact && minimapSize === 'large' ? 'small' : minimapSize;
  const spec = MINIMAP_SIZE_SPECS[effectiveSize] ?? MINIMAP_SIZE_SPECS.small;
  const mapWidth = spec.width;
  const mapHeight = spec.height;
  const topOffsetStyle =
    hudDeviceTier === 'tablet'
      ? 'calc(3.15rem + env(safe-area-inset-top))'
      : 'calc(4rem + env(safe-area-inset-top))';
  const rightOffsetStyle = 'max(0.75rem, env(safe-area-inset-right))';
  const scaleTransformStyle =
    hudScale !== 1
      ? { transform: `scale(${hudScale})`, transformOrigin: 'top right' as const }
      : undefined;

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const canvas = canvasRef.current;
    const world = gameManager.getActiveWorld();
    if (!canvas || !world) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    if (
      !imageDataRef.current ||
      imageDataRef.current.width !== mapWidth ||
      imageDataRef.current.height !== mapHeight
    ) {
      imageDataRef.current = ctx.createImageData(mapWidth, mapHeight);
    }

    const tilesPerPixel = zoomLevel === 2 ? 0.5 : 1;
    const activeBounds = getActiveWorldBounds(
      world.width,
      worldPlayableBounds?.innerMinX ?? 0,
      worldPlayableBounds?.innerMaxX ?? world.width,
      outerRealmsUnlocked
    );
    const { startTileX, startTileY } = renderMinimapViewport(
      world,
      tileX,
      tileY,
      mapWidth,
      mapHeight,
      tilesPerPixel,
      imageDataRef.current.data,
      { minTileX: activeBounds.minTileX, maxTileX: activeBounds.maxTileX }
    );
    ctx.putImageData(imageDataRef.current, 0, 0);

    // Draw Personal Pins inside minimap viewport
    for (const pin of exploration.pins) {
      const px = Math.round((pin.tileX - startTileX) / tilesPerPixel);
      const py = Math.round((pin.tileY - startTileY) / tilesPerPixel);
      if (px < -2 || px > mapWidth + 2 || py < -2 || py > mapHeight + 2) {
        continue;
      }
      const meta = getMapPinCategoryMeta(pin.category);
      ctx.fillStyle = '#090e19';
      ctx.fillRect(px - 3, py - 3, 6, 6);
      ctx.fillStyle = meta.colorHex;
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }

    // Draw Active Ancient Waystones inside minimap viewport
    for (const ws of exploration.waystones) {
      const px = Math.round((ws.tileX - startTileX) / tilesPerPixel);
      const py = Math.round((ws.tileY - startTileY) / tilesPerPixel);
      if (px < -4 || px > mapWidth + 4 || py < -4 || py > mapHeight + 4) {
        continue;
      }
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#090e19';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.fillStyle = WAYSTONE_COLOR_HEX;
      ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // Draw Last Death Marker (high-contrast crimson ☠ badge)
    if (lastDeathPos) {
      const dx = Math.round((lastDeathPos.x - startTileX) / tilesPerPixel);
      const dy = Math.round((lastDeathPos.y - startTileY) / tilesPerPixel);
      if (dx >= -6 && dx <= mapWidth + 6 && dy >= -6 && dy <= mapHeight + 6) {
        ctx.save();
        ctx.fillStyle = '#090e19';
        ctx.fillRect(dx - 5, dy - 5, 11, 11);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(dx - 4, dy - 4, 9, 9);
        ctx.fillStyle = '#fef2f2';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('☠', dx + 0.5, dy + 1);
        ctx.restore();
      }
    }

    // Draw Player Marker at center
    const playerPx = Math.round((tileX - startTileX) / tilesPerPixel);
    const playerPy = Math.round((tileY - startTileY) / tilesPerPixel);
    ctx.fillStyle = '#090e19';
    ctx.fillRect(playerPx - 3, playerPy - 3, 7, 7);
    ctx.fillStyle = '#f2b749';
    ctx.fillRect(playerPx - 2, playerPy - 2, 5, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(playerPx - 1, playerPy - 1, 2, 2);
  }, [
    tileX,
    tileY,
    exploration.mapRevision,
    exploration.pins,
    exploration.waystones,
    lastDeathPos,
    zoomLevel,
    isVisible,
    mapWidth,
    mapHeight,
    outerRealmsUnlocked,
    worldPlayableBounds,
  ]);

  const handleToggleZoom = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    setZoomLevel((prev) => (prev === 1 ? 2 : 1));
  };

  const handleSelectSize = (event: MouseEvent<HTMLButtonElement>, nextSize: MinimapSize) => {
    event.currentTarget.blur();
    onChangeMinimapSize?.(nextSize);
  };

  const handleToggleCollapse = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    onToggleVisible();
  };

  const handleOpenMap = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur();
    onOpenWorldMap();
  };

  if (!isVisible) {
    return (
      <div
        className="pointer-events-auto fixed z-10 select-none"
        style={{
          top: topOffsetStyle,
          right: rightOffsetStyle,
          ...scaleTransformStyle,
        }}
      >
        <button
          type="button"
          tabIndex={-1}
          data-testid="minimap-toggle-btn"
          aria-expanded={false}
          aria-label="Minimap'i Göster (Tab)"
          title="Minimap'i Göster (Tab)"
          onClick={handleToggleCollapse}
          className="cursor-pointer border border-[#334666] bg-[#0e1729]/92 px-2.5 py-1 font-mono text-[10.5px] font-bold tracking-wider text-[#cbd8eb] shadow-[0_3px_0_rgba(6,10,18,0.75)] hover:border-[#f2b749] hover:text-[#f2b749]"
        >
          HARİTA · %{exploration.exploredPercent.toFixed(1)}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Minimap"
      data-testid="minimap-panel"
      data-size={effectiveSize}
      style={{
        top: topOffsetStyle,
        right: rightOffsetStyle,
        ...scaleTransformStyle,
      }}
      className="pointer-events-auto fixed z-10 border-2 border-[#334666] bg-[#0d1526]/95 p-1.5 text-[#e7eef8] shadow-[0_4px_0_rgba(6,10,18,0.82)] select-none"
    >
      <div className="mb-1 flex items-center justify-between gap-1.5 px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] font-bold tracking-wider text-[#f2b749] uppercase">
            Harita
          </span>
          <span
            data-testid="minimap-explored-percent"
            className="font-mono text-[10px] tabular-nums text-[#9fb2cf]"
          >
            %{exploration.exploredPercent.toFixed(1)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {onChangeMinimapSize && (
            <div
              data-testid="minimap-size-switcher"
              className="flex items-center border border-[#324463] bg-[#0e172a]"
            >
              {MINIMAP_SIZE_ORDER.map((sizeId) => {
                const sizeSpec = MINIMAP_SIZE_SPECS[sizeId];
                const isActive = effectiveSize === sizeId;
                return (
                  <button
                    key={sizeId}
                    type="button"
                    tabIndex={-1}
                    data-testid={`minimap-size-${sizeId}`}
                    aria-pressed={isActive}
                    aria-label={`Minimap Boyutu: ${sizeSpec.label}`}
                    title={`Minimap Boyutu: ${sizeSpec.label} (${sizeSpec.width}×${sizeSpec.height})`}
                    onClick={(event) => handleSelectSize(event, sizeId)}
                    className={`cursor-pointer px-1 py-0.5 font-mono text-[9px] font-extrabold transition-colors ${
                      isActive
                        ? 'bg-[#36260c] text-[#fde68a]'
                        : 'text-[#8ea6ca] hover:bg-[#162540] hover:text-white'
                    }`}
                  >
                    {sizeSpec.shortLabel}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-zoom-btn"
            aria-label={`Minimap Yakınlaştırma (${zoomLevel}x)`}
            title="Yakınlaştırma (1x / 2x)"
            onClick={handleToggleZoom}
            className="cursor-pointer border border-[#324463] bg-[#142038] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#e7eef8] hover:border-[#f2b749] hover:text-[#fde68a]"
          >
            {zoomLevel}x
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-open-map-btn"
            aria-label="Büyük Dünya Haritasını Aç (M)"
            title="Büyük Harita (M)"
            onClick={handleOpenMap}
            className="cursor-pointer border border-[#324463] bg-[#142038] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#7dd3fc] hover:border-[#38bdf8] hover:text-white"
          >
            M
          </button>
          <button
            type="button"
            tabIndex={-1}
            data-testid="minimap-toggle-btn"
            aria-expanded={true}
            aria-label="Minimap'i Gizle (Tab)"
            title="Gizle (Tab)"
            onClick={handleToggleCollapse}
            className="cursor-pointer border border-[#324463] bg-[#142038] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#9fb2cf] hover:border-[#f2b749] hover:text-white"
          >
            ×
          </button>
        </div>
      </div>

      <button
        type="button"
        tabIndex={-1}
        aria-label="Büyük Dünya Haritasını Açmak İçin Tıkla"
        onClick={(event) => {
          event.currentTarget.blur();
          eventBus.emit('UI_COMMAND', { type: 'MAP_TOGGLE' });
        }}
        className="block cursor-pointer border border-[#24344f] bg-[#080d18] p-0 focus-visible:outline-2 focus-visible:outline-[#f2b749]"
      >
        <canvas
          ref={canvasRef}
          width={mapWidth}
          height={mapHeight}
          data-testid="minimap-canvas"
          data-zoom={zoomLevel}
          data-size={effectiveSize}
          style={{ width: `${mapWidth}px`, height: `${mapHeight}px` }}
          className="block [image-rendering:pixelated]"
        />
      </button>

      <div className="mt-1 flex items-center justify-between px-0.5 font-mono text-[9px] tabular-nums text-[#8da3c4]">
        <span>
          {tileX}, {tileY}
        </span>
        <span>
          {exploration.waystones.length} Taş · {exploration.pins.length} İşaret
        </span>
      </div>
    </aside>
  );
}
