import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { eventBus } from '../core/EventBus';
import { gameManager } from '../core/GameManager';
import { BIOME_DEFINITIONS, getBiomeById, getElementById } from '../data/ElementRegistry';
import type {
  DungeonSnapshot,
  ExplorationSnapshot,
  LastDeathPos,
  MapLayerFilter,
  MapPinCategory,
  MapPinData,
  MeteorSite,
  WaystoneData,
  WorldPlayableBounds,
} from '../data/types';
import {
  getMapPinCategoryMeta,
  MAP_PIN_CATEGORIES,
  WAYSTONE_COLOR_HEX,
} from '../systems/explorationLogic';
import { getActiveWorldBounds } from '../systems/worldBarrierLogic';
import { MAX_METEOR_SITES } from '../systems/worldEventLogic';
import { RpgModalShell } from './components/RpgModalShell';
import { renderWorldToPixelBuffer } from './mapRenderer';

const LAYER_FILTER_OPTIONS: ReadonlyArray<{
  readonly id: MapLayerFilter;
  readonly label: string;
}> = [
  { id: 'all', label: 'Tümü' },
  { id: 'sky', label: 'Gökyüzü' },
  { id: 'surface', label: 'Yüzey' },
  { id: 'underground', label: 'Yer Altı' },
  { id: 'deep_caverns', label: 'Derin Mağara' },
  { id: 'lava_world', label: 'Kara Uçurum / Lav' },
];

const VIEWPORT_WIDTH = 760;
const VIEWPORT_HEIGHT = 480;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;

interface WorldMapModalProps {
  readonly playerTileX: number;
  readonly playerTileY: number;
  readonly exploration: ExplorationSnapshot;
  readonly dungeons: DungeonSnapshot;
  readonly meteorSites?: readonly MeteorSite[];
  readonly lastDeathPos?: LastDeathPos | null;
  readonly worldSeed?: number;
  readonly outerRealmsUnlocked?: boolean;
  readonly worldPlayableBounds?: WorldPlayableBounds;
  readonly hasActiveBoss: boolean;
  readonly onClose: () => void;
}

type MapModalTab = 'world' | 'journal';

function formatDiscoveryTime(iso: string): string {
  const idx = iso.indexOf('T');
  if (idx === -1) {
    return iso;
  }
  return iso.slice(idx + 1, idx + 9);
}

export function WorldMapModal({
  playerTileX,
  playerTileY,
  exploration,
  dungeons,
  meteorSites = [],
  lastDeathPos = null,
  worldSeed,
  outerRealmsUnlocked = true,
  worldPlayableBounds,
  hasActiveBoss,
  onClose,
}: WorldMapModalProps) {
  const [seedCopied, setSeedCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<MapModalTab>('world');
  const [layerFilter, setLayerFilter] = useState<MapLayerFilter>('all');
  const [zoom, setZoom] = useState<number>(1.5);
  const [camTileX, setCamTileX] = useState<number>(playerTileX);
  const [camTileY, setCamTileY] = useState<number>(playerTileY);
  const [selectedTile, setSelectedTile] = useState<{ readonly x: number; readonly y: number }>({
    x: playerTileX,
    y: playerTileY,
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // Personal Pin creation form state
  const [pinName, setPinName] = useState<string>('');
  const [pinNote, setPinNote] = useState<string>('');
  const [pinCategory, setPinCategory] = useState<MapPinCategory>('settlement');
  const [pinError, setPinError] = useState<string | null>(null);

  const viewportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenImageDataRef = useRef<ImageData | null>(null);
  const cacheSigRef = useRef<string>('');

  const dragStateRef = useRef<{
    dragging: boolean;
    startClientX: number;
    startClientY: number;
    startCamX: number;
    startCamY: number;
    movedPx: number;
  }>({
    dragging: false,
    startClientX: 0,
    startClientY: 0,
    startCamX: 0,
    startCamY: 0,
    movedPx: 0,
  });

  // 1. Rebuild cached full-world offscreen pixel buffer ONLY when world, layerFilter, or mapRevision changes
  useEffect(() => {
    if (activeTab !== 'world') {
      return;
    }
    const world = gameManager.getActiveWorld();
    if (!world) {
      return;
    }

    const activeBounds = getActiveWorldBounds(
      world.width,
      worldPlayableBounds?.innerMinX ?? 0,
      worldPlayableBounds?.innerMaxX ?? world.width,
      outerRealmsUnlocked
    );
    const regionW = activeBounds.widthTiles;
    const sig = `${activeBounds.minTileX}-${activeBounds.maxTileX}x${world.height}:${layerFilter}:${exploration.mapRevision}`;
    if (cacheSigRef.current === sig && offscreenCanvasRef.current) {
      return;
    }

    let offscreen = offscreenCanvasRef.current;
    if (!offscreen || offscreen.width !== regionW || offscreen.height !== world.height) {
      offscreen = document.createElement('canvas');
      offscreen.width = regionW;
      offscreen.height = world.height;
      offscreenCanvasRef.current = offscreen;
      offscreenImageDataRef.current = null;
    }

    const offCtx = offscreen.getContext('2d');
    if (!offCtx) {
      return;
    }

    if (
      !offscreenImageDataRef.current ||
      offscreenImageDataRef.current.width !== regionW ||
      offscreenImageDataRef.current.height !== world.height
    ) {
      offscreenImageDataRef.current = offCtx.createImageData(regionW, world.height);
    }

    renderWorldToPixelBuffer(world, layerFilter, offscreenImageDataRef.current.data, {
      minTileX: activeBounds.minTileX,
      maxTileX: activeBounds.maxTileX,
    });
    offCtx.putImageData(offscreenImageDataRef.current, 0, 0);
    cacheSigRef.current = sig;
  }, [activeTab, layerFilter, exploration.mapRevision, outerRealmsUnlocked, worldPlayableBounds]);

  // 2. Blit cached world bitmap + draw crisp markers on viewport canvas
  useEffect(() => {
    if (activeTab !== 'world') {
      return;
    }
    const canvas = viewportCanvasRef.current;
    const offscreen = offscreenCanvasRef.current;
    const world = gameManager.getActiveWorld();
    if (!canvas || !offscreen || !world) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);

    const activeBounds = getActiveWorldBounds(
      world.width,
      worldPlayableBounds?.innerMinX ?? 0,
      worldPlayableBounds?.innerMaxX ?? world.width,
      outerRealmsUnlocked
    );
    const worldToScreenX = (tx: number) => (tx - camTileX) * zoom + VIEWPORT_WIDTH / 2;
    const worldToScreenY = (ty: number) => (ty - camTileY) * zoom + VIEWPORT_HEIGHT / 2;

    const drawX = worldToScreenX(activeBounds.minTileX);
    const drawY = worldToScreenY(0);
    const drawW = activeBounds.widthTiles * zoom;
    const drawH = world.height * zoom;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offscreen, drawX, drawY, drawW, drawH);

    // Subtle border around active playable world bounds (purple-gold when barriers locked)
    ctx.strokeStyle = activeBounds.isLocked ? '#a855f7' : '#334666';
    ctx.lineWidth = activeBounds.isLocked ? 1.5 : 1;
    ctx.strokeRect(drawX, drawY, drawW, drawH);

    // Highlight active layer band if filtered
    if (layerFilter !== 'all') {
      const band = world.getLayerBounds()[layerFilter];
      const yTop = worldToScreenY(band.startY);
      const yBot = worldToScreenY(band.endY);
      ctx.strokeStyle = 'rgba(242, 183, 73, 0.55)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(drawX, yTop);
      ctx.lineTo(drawX + drawW, yTop);
      ctx.moveTo(drawX, yBot);
      ctx.lineTo(drawX + drawW, yBot);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Compass Target ring
    if (exploration.compassTarget) {
      const cx = worldToScreenX(exploration.compassTarget.tileX);
      const cy = worldToScreenY(exploration.compassTarget.tileY);
      ctx.strokeStyle = exploration.compassTarget.colorHex;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw Personal Pins
    for (const pin of exploration.pins) {
      const px = worldToScreenX(pin.tileX);
      const py = worldToScreenY(pin.tileY);
      if (px < -20 || px > VIEWPORT_WIDTH + 20 || py < -20 || py > VIEWPORT_HEIGHT + 20) {
        continue;
      }
      const meta = getMapPinCategoryMeta(pin.category);
      ctx.fillStyle = '#090e19';
      ctx.fillRect(px - 6, py - 6, 12, 12);
      ctx.fillStyle = meta.colorHex;
      ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.fillStyle = '#090e19';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.shortCode, px, py + 0.5);

      if (zoom >= 1.25) {
        ctx.font = '600 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#090e19';
        ctx.fillText(pin.name, px + 9, py + 1);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pin.name, px + 8, py);
      }
    }

    // Draw Active Ancient Waystones
    for (const ws of exploration.waystones) {
      const px = worldToScreenX(ws.tileX);
      const py = worldToScreenY(ws.tileY);
      if (px < -20 || px > VIEWPORT_WIDTH + 20 || py < -20 || py > VIEWPORT_HEIGHT + 20) {
        continue;
      }
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#090e19';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = WAYSTONE_COLOR_HEX;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#090e19';
      ctx.fillText(ws.name, px + 10, py + 1);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(ws.name, px + 9, py);
    }

    // Draw Discovered Dungeons & Elemental Temples
    for (const d of dungeons.structures) {
      if (!d.discovered) {
        continue;
      }
      const px = worldToScreenX(d.entranceTileX);
      const py = worldToScreenY(d.entranceTileY);
      if (px < -24 || px > VIEWPORT_WIDTH + 24 || py < -24 || py > VIEWPORT_HEIGHT + 24) {
        continue;
      }
      ctx.fillStyle = '#090e19';
      ctx.fillRect(px - 7, py - 7, 14, 14);
      ctx.fillStyle = d.colorHex;
      ctx.fillRect(px - 6, py - 6, 12, 12);
      ctx.fillStyle = '#090e19';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.puzzleSolved ? '✓' : 'Z', px, py + 0.5);

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#090e19';
      ctx.fillText(d.name, px + 10, py + 1);
      ctx.fillStyle = d.colorHex;
      ctx.fillText(d.name, px + 9, py);
    }

    // v4.4.0 Draw Discovered Biome Dungeons (DungeonGenerator v5)
    for (const bd of dungeons.biomeDungeons ?? []) {
      if (!bd.discovered) {
        continue;
      }
      if (bd.outerRealm && !outerRealmsUnlocked) {
        continue;
      }
      const px = worldToScreenX(bd.entranceTileX);
      const py = worldToScreenY(bd.entranceTileY);
      if (px < -28 || px > VIEWPORT_WIDTH + 28 || py < -28 || py > VIEWPORT_HEIGHT + 28) {
        continue;
      }
      const markerColor = bd.miniBossCleared
        ? '#4ade80'
        : bd.unlocked
          ? '#c084fc'
          : '#f59e0b';
      ctx.fillStyle = '#090e19';
      ctx.fillRect(px - 8, py - 8, 16, 16);
      ctx.fillStyle = markerColor;
      ctx.fillRect(px - 7, py - 7, 14, 14);
      ctx.fillStyle = '#090e19';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bd.miniBossCleared ? '✓' : bd.unlocked ? 'D' : '🔒', px, py + 0.5);

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#090e19';
      ctx.fillText(bd.name, px + 11, py + 1);
      ctx.fillStyle = markerColor;
      ctx.fillText(bd.name, px + 10, py);
    }

    // Draw Discovered Frost Sanctum
    if (dungeons.frostSanctum?.discovered) {
      const fs = dungeons.frostSanctum;
      const px = worldToScreenX(fs.tileX);
      const py = worldToScreenY(fs.tileY);
      if (px >= -24 && px <= VIEWPORT_WIDTH + 24 && py >= -24 && py <= VIEWPORT_HEIGHT + 24) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#090e19';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.restore();

        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#090e19';
        ctx.fillText(fs.name, px + 11, py + 1);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(fs.name, px + 10, py);
      }
    }

    // Draw Discovered Storm Spire
    if (dungeons.stormSpire?.discovered) {
      const sp = dungeons.stormSpire;
      const px = worldToScreenX(sp.tileX);
      const py = worldToScreenY(sp.tileY);
      if (px >= -24 && px <= VIEWPORT_WIDTH + 24 && py >= -24 && py <= VIEWPORT_HEIGHT + 24) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#090e19';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.restore();

        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#090e19';
        ctx.fillText(sp.name, px + 11, py + 1);
        ctx.fillStyle = '#fde047';
        ctx.fillText(sp.name, px + 10, py);
      }
    }

    // v3.5.0 Draw Meteor Crater Sites (☄ Göktaşı Krateri)
    for (let i = 0; i < meteorSites.length; i += 1) {
      const site = meteorSites[i];
      const px = worldToScreenX(site.x);
      const py = worldToScreenY(site.y);
      if (px >= -32 && px <= VIEWPORT_WIDTH + 32 && py >= -32 && py <= VIEWPORT_HEIGHT + 32) {
        ctx.save();
        ctx.translate(px, py);
        // Outer violet-orange crater glow ring
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(168, 85, 247, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Inner molten core diamond
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#090e19';
        ctx.fillRect(-5, -5, 10, 10);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();

        const craterLabel =
          meteorSites.length > 1
            ? `☄ Göktaşı Krateri #${i + 1}`
            : '☄ Göktaşı Krateri';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#090e19';
        ctx.fillText(craterLabel, px + 12, py + 1);
        ctx.fillStyle = '#fdba74';
        ctx.fillText(craterLabel, px + 11, py);
      }
    }

    // Draw Selected Coordinate Crosshair
    const sx = worldToScreenX(selectedTile.x);
    const sy = worldToScreenY(selectedTile.y);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy);
    ctx.lineTo(sx + 8, sy);
    ctx.moveTo(sx, sy - 8);
    ctx.lineTo(sx, sy + 8);
    ctx.stroke();

    // v3.6.2 Draw Last Death Marker (☠ Son Ölüm)
    if (lastDeathPos) {
      const dx = worldToScreenX(lastDeathPos.x);
      const dy = worldToScreenY(lastDeathPos.y);
      if (dx >= -36 && dx <= VIEWPORT_WIDTH + 36 && dy >= -36 && dy <= VIEWPORT_HEIGHT + 36) {
        ctx.save();
        ctx.translate(dx, dy);
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(220, 38, 38, 0.36)';
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#090e19';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.fillStyle = '#fef2f2';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('☠', 0, 0.5);
        ctx.restore();

        const deathLabel = `☠ Son Ölüm (${lastDeathPos.x}, ${lastDeathPos.y})`;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#090e19';
        ctx.fillText(deathLabel, dx + 13, dy + 1);
        ctx.fillStyle = '#fca5a5';
        ctx.fillText(deathLabel, dx + 12, dy);
      }
    }

    // Draw Player Marker
    const playerSx = worldToScreenX(playerTileX);
    const playerSy = worldToScreenY(playerTileY);
    ctx.save();
    ctx.translate(playerSx, playerSy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#090e19';
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.fillStyle = '#f2b749';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.5, -1.5, 3, 3);
    ctx.restore();
  }, [
    activeTab,
    layerFilter,
    zoom,
    camTileX,
    camTileY,
    selectedTile,
    playerTileX,
    playerTileY,
    exploration.mapRevision,
    exploration.pins,
    exploration.waystones,
    exploration.compassTarget,
    dungeons.structures,
    dungeons.frostSanctum,
    dungeons.stormSpire,
    meteorSites,
    lastDeathPos,
  ]);

  const clampCamera = (nx: number, ny: number) => {
    const world = gameManager.getActiveWorld();
    if (!world) {
      return { x: nx, y: ny };
    }
    return {
      x: Math.max(0, Math.min(world.width, nx)),
      y: Math.max(0, Math.min(world.height, ny)),
    };
  };

  const handleCanvasPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable.
    }
    dragStateRef.current = {
      dragging: true,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCamX: camTileX,
      startCamY: camTileY,
      movedPx: 0,
    };
  };

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag.dragging) {
      return;
    }
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    drag.movedPx = Math.max(drag.movedPx, Math.hypot(dx, dy));
    const clamped = clampCamera(drag.startCamX - dx / zoom, drag.startCamY - dy / zoom);
    setCamTileX(clamped.x);
    setCamTileY(clamped.y);
  };

  const handleCanvasPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag.dragging) {
      return;
    }
    drag.dragging = false;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors for synthetic pointers.
    }

    if (drag.movedPx < 8) {
      const canvas = viewportCanvasRef.current;
      const world = gameManager.getActiveWorld();
      if (canvas && world) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = VIEWPORT_WIDTH / rect.width;
        const scaleY = VIEWPORT_HEIGHT / rect.height;
        const localX = (event.clientX - rect.left) * scaleX;
        const localY = (event.clientY - rect.top) * scaleY;
        const clickedTileX = Math.max(
          0,
          Math.min(world.width - 1, Math.round((localX - VIEWPORT_WIDTH / 2) / zoom + camTileX))
        );
        const clickedTileY = Math.max(
          0,
          Math.min(world.height - 1, Math.round((localY - VIEWPORT_HEIGHT / 2) / zoom + camTileY))
        );
        setSelectedTile({ x: clickedTileX, y: clickedTileY });
      }
    }
  };

  const handleCanvasPointerCancel = () => {
    dragStateRef.current.dragging = false;
  };

  const handleCanvasWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.25 : 0.8;
    setZoom((prev) =>
      Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(prev * factor * 100) / 100))
    );
  };

  const handleCenterOnPlayer = () => {
    setCamTileX(playerTileX);
    setCamTileY(playerTileY);
    setSelectedTile({ x: playerTileX, y: playerTileY });
  };

  const handleAddPinSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = pinName.trim();
    if (!trimmed) {
      setPinError('Lütfen işaret için bir isim girin.');
      return;
    }
    setPinError(null);
    eventBus.emit('UI_COMMAND', {
      type: 'MAP_ADD_PIN',
      name: trimmed,
      note: pinNote.trim(),
      category: pinCategory,
      tileX: selectedTile.x,
      tileY: selectedTile.y,
    });
    setPinName('');
    setPinNote('');
  };

  const handleSetPinCompass = (pin: MapPinData) => {
    const meta = getMapPinCategoryMeta(pin.category);
    eventBus.emit('UI_COMMAND', {
      type: 'MAP_SET_COMPASS',
      target: {
        type: 'pin',
        id: pin.id,
        name: pin.name,
        tileX: pin.tileX,
        tileY: pin.tileY,
        colorHex: meta.colorHex,
      },
    });
  };

  const handleSetWaystoneCompass = (ws: WaystoneData) => {
    eventBus.emit('UI_COMMAND', {
      type: 'MAP_SET_COMPASS',
      target: {
        type: 'waystone',
        id: ws.id,
        name: ws.name,
        tileX: ws.tileX,
        tileY: ws.tileY,
        colorHex: WAYSTONE_COLOR_HEX,
      },
    });
  };

  const handleFastTravel = (waystoneId: string) => {
    eventBus.emit('UI_COMMAND', {
      type: 'MAP_FAST_TRAVEL',
      waystoneId,
    });
  };

  const discoveredMap = new Map(
    exploration.discoveredBiomes.map((entry) => [entry.biomeId, entry])
  );

  return (
    <RpgModalShell
      testId="world-map-modal"
      closeBtnTestId="map-close-btn"
      title="Dünya Haritası & Keşif Günlüğü"
      subtitle={`Keşif: %${exploration.exploredPercent.toFixed(1)} · Yol Taşı: ${exploration.waystones.length} · İşaret: ${exploration.pins.length}`}
      accentHex="#38bdf8"
      icon={<span className="font-mono text-sm font-black text-[#7dd3fc]">M</span>}
      maxWidthClass="max-w-6xl"
      heightClass="h-[min(92dvh,690px)]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
      headerRight={
        <div role="tablist" aria-label="Harita Sekmeleri" className="flex items-center gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'world'}
            data-testid="map-tab-world"
            onClick={() => setActiveTab('world')}
            className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              activeTab === 'world'
                ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                : 'border-[#324463] bg-[#131f35] text-[#9fb2cf] hover:text-white'
            }`}
          >
            Harita
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'journal'}
            data-testid="map-tab-journal"
            onClick={() => setActiveTab('journal')}
            className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              activeTab === 'journal'
                ? 'border-[#f2b749] bg-[#1f6b62] text-[#f8fafc]'
                : 'border-[#324463] bg-[#131f35] text-[#9fb2cf] hover:text-white'
            }`}
          >
            Günlük ({exploration.discoveredBiomes.length}/{BIOME_DEFINITIONS.length})
          </button>
          {worldSeed !== undefined && (
            <button
              type="button"
              data-testid="map-copy-seed-btn"
              title={`Dünya Tohumu: ${worldSeed}`}
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(String(worldSeed)).catch(() => {
                    // Clipboard permission may be restricted in headless contexts.
                  });
                }
                setSeedCopied(true);
                window.setTimeout(() => setSeedCopied(false), 1800);
              }}
              className="hidden cursor-pointer border border-[#324463] bg-[#131f35] px-2 py-1 font-mono text-[10px] font-bold text-[#bae6fd] hover:border-[#38bdf8] hover:text-white sm:inline-flex items-center gap-1"
            >
              <span>{seedCopied ? '✓ Kopyalandı' : `Tohum: ${worldSeed} 📋`}</span>
            </button>
          )}
          {activeTab === 'world' && (
            <button
              type="button"
              data-testid="map-mobile-sidebar-toggle"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="rpg-btn cursor-pointer px-2 py-1 text-[10.5px] font-bold lg:hidden"
            >
              {mobileSidebarOpen ? 'Harita' : 'İşaretler'}
            </button>
          )}
        </div>
      }
    >
      {activeTab === 'world' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Layer Filter & Zoom Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-[#24344f] bg-[#0c1424] px-3 py-1.5 sm:px-4">
            <div className="flex flex-wrap items-center gap-1">
              {LAYER_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`map-layer-${opt.id}`}
                  aria-pressed={layerFilter === opt.id}
                  onClick={() => setLayerFilter(opt.id)}
                  className={`cursor-pointer border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    layerFilter === opt.id
                      ? 'border-[#f2b749] bg-[#1f2f4d] text-[#fde68a]'
                      : 'border-[#2c3d5c] bg-[#111b2e] text-[#9fb2cf] hover:border-[#4a6491] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 font-mono text-xs">
              <button
                type="button"
                data-testid="map-zoom-out"
                aria-label="Haritayı Uzaklaştır"
                onClick={() =>
                  setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - 0.5) * 10) / 10))
                }
                className="rpg-btn flex h-6 w-6 cursor-pointer items-center justify-center font-bold"
              >
                −
              </button>
              <span
                data-testid="map-zoom-label"
                className="w-10 text-center text-[10.5px] font-bold tabular-nums text-[#fde68a]"
              >
                {zoom.toFixed(1)}x
              </span>
              <button
                type="button"
                data-testid="map-zoom-in"
                aria-label="Haritayı Yakınlaştır"
                onClick={() =>
                  setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + 0.5) * 10) / 10))
                }
                className="rpg-btn flex h-6 w-6 cursor-pointer items-center justify-center font-bold"
              >
                +
              </button>
              <button
                type="button"
                data-testid="map-center-player-btn"
                onClick={handleCenterOnPlayer}
                className="rpg-btn ml-1 cursor-pointer px-2 py-0.5 text-[10.5px] font-semibold"
              >
                Oyuncuya Odaklan
              </button>
            </div>
          </div>

          {/* Map Canvas + Collapsible Tidy Right Sidebar */}
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1fr_296px]">
            {/* Interactive Canvas Area */}
            <div
              className={`relative min-h-0 items-center justify-center overflow-hidden bg-[#070b14] p-2 ${
                mobileSidebarOpen ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <canvas
                ref={viewportCanvasRef}
                width={VIEWPORT_WIDTH}
                height={VIEWPORT_HEIGHT}
                data-testid="world-map-canvas"
                data-layer-filter={layerFilter}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerCancel}
                onWheel={handleCanvasWheel}
                className="pixel-icon touch-none h-full max-h-full w-full max-w-full cursor-grab border border-[#24344f] object-contain active:cursor-grabbing"
              />
              <div className="pointer-events-none absolute bottom-3 left-3 border border-[#2c3d5c] bg-[#0b1322]/90 px-2.5 py-1 font-mono text-[10px] tabular-nums text-[#a9bbd6]">
                Sürükle: Kaydır · +/−: Yakınlaştır · X {selectedTile.x}, Y {selectedTile.y}
              </div>
            </div>

            {/* Right Sidebar: Waystones + Dungeons + Personal Pins */}
            <aside
              className={`rpg-scroll min-h-0 flex-col gap-3 overflow-y-auto overflow-x-hidden border-t border-[#24344f] bg-[#101a2e] p-3 lg:flex lg:border-t-0 lg:border-l ${
                mobileSidebarOpen ? 'flex' : 'hidden'
              }`}
            >
              {/* v3.6.2 Last Death Marker Card */}
              {lastDeathPos && (
                <section
                  aria-label="Son Ölüm Noktası"
                  data-testid="map-death-marker-card"
                  className="border border-[#dc2626]/80 bg-[#2a0f14] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-wider text-[#fecaca] uppercase">
                      ☠ Son Ölüm Noktası
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[#fca5a5]">
                      Gün {lastDeathPos.day}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10.5px] tabular-nums text-[#f87171]">
                    Koordinat: ({lastDeathPos.x}, {lastDeathPos.y})
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="map-death-marker-focus-btn"
                      onClick={() => {
                        setCamTileX(lastDeathPos.x);
                        setCamTileY(lastDeathPos.y);
                        setSelectedTile({ x: lastDeathPos.x, y: lastDeathPos.y });
                        setMobileSidebarOpen(false);
                      }}
                      className="flex-1 cursor-pointer border border-[#ef4444]/80 bg-[#451219] px-2 py-1 text-[10.5px] font-bold text-[#fee2e2] hover:border-[#f87171] hover:bg-[#5c1620]"
                    >
                      Odaklan
                    </button>
                    <button
                      type="button"
                      data-testid="map-clear-death-marker-btn"
                      onClick={() => {
                        eventBus.emit('UI_COMMAND', { type: 'MAP_CLEAR_DEATH_MARKER' });
                      }}
                      className="cursor-pointer border border-[#7f1d1d] bg-[#1f0a0d] px-2 py-1 text-[10.5px] font-semibold text-[#fca5a5] hover:border-[#ef4444] hover:text-white"
                    >
                      ☠ İşareti Temizle
                    </button>
                  </div>
                </section>
              )}

              {/* Active Ancient Waystones */}
              <section aria-labelledby="map-waystones-heading">
                <div className="mb-1.5 flex items-center justify-between">
                  <h3
                    id="map-waystones-heading"
                    className="text-[11px] font-bold tracking-wider text-[#7dd3fc] uppercase"
                  >
                    Kadim Yol Taşları ({exploration.waystones.length})
                  </h3>
                  {hasActiveBoss && (
                    <span className="border border-[#b91c1c] bg-[#361116] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#fecaca]">
                      BOSS AKTİF
                    </span>
                  )}
                </div>

                {exploration.waystones.length === 0 ? (
                  <div className="rpg-subpanel p-2 text-[11px] leading-relaxed text-[#8da3c4]">
                    Henüz aktif Yol Taşı yok.{' '}
                    <strong className="text-[#7dd3fc]">Kadim Yol Taşı</strong> yerleştirip sağ
                    tıklayarak etkinleştirin.
                  </div>
                ) : (
                  <div className="space-y-1.5" data-testid="map-waystones-list">
                    {exploration.waystones.map((ws) => {
                      const biome = getBiomeById(ws.biomeId);
                      const isCompass =
                        exploration.compassTarget?.type === 'waystone' &&
                        exploration.compassTarget.id === ws.id;
                      return (
                        <div
                          key={ws.id}
                          data-testid={`waystone-item-${ws.id}`}
                          className="border border-[#1f4866] bg-[#102236] p-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCamTileX(ws.tileX);
                                setCamTileY(ws.tileY);
                                setSelectedTile({ x: ws.tileX, y: ws.tileY });
                                setMobileSidebarOpen(false);
                              }}
                              className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-bold text-[#e0f2fe] hover:text-[#f2b749]"
                            >
                              {ws.name}
                            </button>
                            <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#7dd3fc]">
                              {ws.tileX}, {ws.tileY}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-[#8da3c4]">{biome.name}</div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`waystone-travel-${ws.id}`}
                              onClick={() => handleFastTravel(ws.id)}
                              className={`flex-1 cursor-pointer border px-2 py-1 text-[11px] font-bold transition-colors ${
                                hasActiveBoss
                                  ? 'border-[#7f1d1d] bg-[#2a1216] text-[#fca5a5] hover:border-[#ef4444]'
                                  : 'border-[#0284c7] bg-[#0e344d] text-[#e0f2fe] hover:border-[#38bdf8] hover:bg-[#144769]'
                              }`}
                            >
                              {hasActiveBoss ? 'Işınlan (Kilitli)' : 'Işınlan'}
                            </button>
                            <button
                              type="button"
                              data-testid={`waystone-compass-${ws.id}`}
                              onClick={() => handleSetWaystoneCompass(ws)}
                              className={`cursor-pointer border px-2 py-1 text-[10.5px] font-semibold ${
                                isCompass
                                  ? 'border-[#f2b749] bg-[#2c210e] text-[#fde68a]'
                                  : 'border-[#324463] bg-[#142038] text-[#cbd8eb] hover:border-[#f2b749]'
                              }`}
                            >
                              {isCompass ? 'Pusulalı' : 'Pusula'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Discovered Dungeons & Elemental Temples */}
              <section
                aria-labelledby="map-dungeons-heading"
                data-testid="map-dungeons-section"
                className="border-t border-[#24344f] pt-3"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <h3
                    id="map-dungeons-heading"
                    className="text-[11px] font-bold tracking-wider text-[#c084fc] uppercase"
                  >
                    Keşfedilen Zindanlar
                  </h3>
                  <span
                    data-testid="map-dungeons-count"
                    className="font-mono text-[10px] text-[#9fb2cf]"
                  >
                    {dungeons.discoveredCount +
                      (dungeons.biomeDungeons?.filter(
                        (bd) => bd.discovered && (!bd.outerRealm || outerRealmsUnlocked)
                      ).length ?? 0) +
                      (dungeons.frostSanctum?.discovered ? 1 : 0) +
                      (dungeons.stormSpire?.discovered ? 1 : 0)}{' '}
                    /{' '}
                    {((dungeons.biomeDungeons?.length ?? 0) > 0
                      ? (dungeons.biomeDungeons?.filter(
                          (bd) => !bd.outerRealm || outerRealmsUnlocked
                        ).length ?? 0)
                      : dungeons.structures.length || 5) +
                      (dungeons.frostSanctum ? 1 : 0) +
                      (dungeons.stormSpire ? 1 : 0)}
                  </span>
                </div>

                {meteorSites.length > 0 && (
                  <div
                    data-testid="map-meteor-sites-section"
                    className="mb-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#fdba74]">
                      <span>☄ Göktaşı Kraterleri</span>
                      <span data-testid="map-meteor-count">
                        {meteorSites.length}/{MAX_METEOR_SITES}
                      </span>
                    </div>
                    {meteorSites.map((site, idx) => (
                      <div
                        key={`meteor-${site.x}-${site.y}-${site.day}-${idx}`}
                        data-testid={`map-meteor-site-${idx}`}
                        className="border border-[#f97316]/75 bg-[#2a1208] px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 bg-[#f97316]" />
                            <span className="text-[11.5px] font-bold text-[#ffedd5]">
                              ☄ Göktaşı Krateri #{idx + 1}
                            </span>
                          </div>
                          <button
                            type="button"
                            data-testid={`map-meteor-jump-${idx}`}
                            onClick={() => {
                              setCamTileX(site.x);
                              setCamTileY(site.y);
                              setSelectedTile({ x: site.x, y: site.y });
                              setMobileSidebarOpen(false);
                            }}
                            className="cursor-pointer border border-[#f97316]/80 bg-[#431807] px-1.5 py-0.5 font-mono text-[9.5px] text-[#fed7aa] hover:border-[#fb923c] hover:text-white"
                          >
                            ({site.x}, {site.y})
                          </button>
                        </div>
                        <div className="mt-1 font-mono text-[9.5px] text-[#fdba74]">
                          Gün {site.day} · Yarıçap {site.radius} karo · Göktaşı Cevheri
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {dungeons.discoveredCount === 0 &&
                !(dungeons.biomeDungeons ?? []).some(
                  (bd) => bd.discovered && (!bd.outerRealm || outerRealmsUnlocked)
                ) &&
                !dungeons.frostSanctum?.discovered &&
                !dungeons.stormSpire?.discovered ? (
                  <p className="rpg-subpanel px-2.5 py-2 text-[11px] text-[#8da3c4]">
                    Henüz zindan veya element tapınağı keşfedilmedi. Yeraltı ve biyomları keşfet!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {(dungeons.biomeDungeons ?? [])
                      .filter((bd) => bd.discovered && (!bd.outerRealm || outerRealmsUnlocked))
                      .map((bd) => {
                        const statusText = bd.miniBossCleared
                          ? '✓ Temizlendi'
                          : bd.unlocked
                            ? '🔓 Açık'
                            : '🔒 Kilitli';
                        const statusClass = bd.miniBossCleared
                          ? 'text-[#86efac]'
                          : bd.unlocked
                            ? 'text-[#e9d5ff]'
                            : 'text-[#fde68a]';
                        return (
                          <div
                            key={bd.id}
                            data-testid={`map-biome-dungeon-${bd.id}`}
                            className="border border-[#a855f7]/70 bg-[#1a102e] px-2.5 py-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span
                                  className="h-2.5 w-2.5 shrink-0"
                                  style={{
                                    backgroundColor: bd.miniBossCleared
                                      ? '#4ade80'
                                      : bd.unlocked
                                        ? '#c084fc'
                                        : '#f59e0b',
                                  }}
                                />
                                <span className="truncate text-[11.5px] font-bold text-[#f3e8ff]">
                                  🏛 {bd.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setCamTileX(bd.entranceTileX);
                                  setCamTileY(bd.entranceTileY);
                                  setSelectedTile({ x: bd.entranceTileX, y: bd.entranceTileY });
                                  setMobileSidebarOpen(false);
                                }}
                                className="shrink-0 cursor-pointer border border-[#a855f7]/70 bg-[#2d174d] px-1.5 py-0.5 font-mono text-[9.5px] text-[#e9d5ff] hover:border-[#c084fc] hover:text-white"
                              >
                                ({bd.entranceTileX}, {bd.entranceTileY})
                              </button>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 font-mono text-[9.5px]">
                              <span className={statusClass}>{statusText}</span>
                              <span className="text-[#9fb2cf]">
                                {bd.roomCount} Oda · ⚔ {bd.miniBossName}
                              </span>
                            </div>
                            {!bd.unlocked && (
                              <div className="mt-0.5 text-[9.5px] text-[#fcd34d]">
                                Koşul: {bd.requirementLabel}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    {dungeons.stormSpire?.discovered && (
                      <div
                        data-testid="map-dungeon-item-storm_spire"
                        className="border border-[#facc15]/75 bg-[#292009] px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 bg-[#facc15]" />
                            <span className="text-[11.5px] font-bold text-[#fef9c3]">
                              ⚡ {dungeons.stormSpire.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const sp = dungeons.stormSpire;
                              if (!sp) return;
                              setCamTileX(sp.tileX);
                              setCamTileY(sp.tileY);
                              setSelectedTile({ x: sp.tileX, y: sp.tileY });
                              setMobileSidebarOpen(false);
                            }}
                            className="cursor-pointer border border-[#facc15]/70 bg-[#3a2d0a] px-1.5 py-0.5 font-mono text-[9.5px] text-[#fef08a] hover:border-[#fde047] hover:text-white"
                          >
                            ({dungeons.stormSpire.tileX}, {dungeons.stormSpire.tileY})
                          </button>
                        </div>
                        <div className="mt-1 font-mono text-[9.5px] text-[#fde047]">
                          Fırtına Zirveleri Gökyüzü Kulesi
                        </div>
                      </div>
                    )}
                    {dungeons.frostSanctum?.discovered && (
                      <div
                        data-testid="map-dungeon-item-frost_sanctum"
                        className="border border-[#38bdf8]/70 bg-[#0d2238] px-2.5 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 bg-[#38bdf8]" />
                            <span className="text-[11.5px] font-bold text-[#e0f2fe]">
                              ❄️ {dungeons.frostSanctum.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const fs = dungeons.frostSanctum;
                              if (!fs) return;
                              setCamTileX(fs.tileX);
                              setCamTileY(fs.tileY);
                              setSelectedTile({ x: fs.tileX, y: fs.tileY });
                              setMobileSidebarOpen(false);
                            }}
                            className="cursor-pointer border border-[#38bdf8]/70 bg-[#0b3352] px-1.5 py-0.5 font-mono text-[9.5px] text-[#bae6fd] hover:border-[#7dd3fc] hover:text-white"
                          >
                            ({dungeons.frostSanctum.tileX}, {dungeons.frostSanctum.tileY})
                          </button>
                        </div>
                        <div className="mt-1 font-mono text-[9.5px] text-[#7dd3fc]">
                          Buzul Vadisi Yeraltı Sığınağı
                        </div>
                      </div>
                    )}
                    {dungeons.structures
                      .filter((d) => d.discovered)
                      .map((d) => (
                        <div
                          key={d.id}
                          data-testid={`map-dungeon-item-${d.kind}`}
                          className="rpg-subpanel px-2.5 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0"
                                style={{ backgroundColor: d.colorHex }}
                              />
                              <span className="text-[11.5px] font-bold text-[#f4f7fb]">
                                {d.name}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setCamTileX(d.entranceTileX);
                                setCamTileY(d.entranceTileY);
                                setSelectedTile({ x: d.entranceTileX, y: d.entranceTileY });
                                setMobileSidebarOpen(false);
                              }}
                              className="rpg-btn cursor-pointer px-1.5 py-0.5 font-mono text-[9.5px]"
                            >
                              ({d.entranceTileX}, {d.entranceTileY})
                            </button>
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[9.5px]">
                            <span
                              className={d.puzzleSolved ? 'text-[#4ade80]' : 'text-[#fde68a]'}
                            >
                              {d.puzzleSolved
                                ? '✓ Bulmaca Çözüldü'
                                : `Rün: ${d.puzzleActivatedCount}/${d.puzzleTotalRunes}`}
                            </span>
                            <span className="text-[#566d91]">·</span>
                            <span
                              className={
                                d.guardianDefeated ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                              }
                            >
                              {d.guardianDefeated ? '✓ Muhafız Yenildi' : 'Muhafız Aktif'}
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>

              {/* Personal Pin Creation Form */}
              <section
                aria-labelledby="map-add-pin-heading"
                className="border-t border-[#24344f] pt-3"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <h3
                    id="map-add-pin-heading"
                    className="text-[11px] font-bold tracking-wider text-[#f2b749] uppercase"
                  >
                    Kişisel İşaret Ekle
                  </h3>
                  <span className="font-mono text-[10px] tabular-nums text-[#9fb2cf]">
                    ({selectedTile.x}, {selectedTile.y})
                  </span>
                </div>

                <form onSubmit={handleAddPinSubmit} className="space-y-2">
                  <div
                    className="flex flex-wrap gap-1"
                    role="radiogroup"
                    aria-label="İşaret Kategorisi"
                  >
                    {MAP_PIN_CATEGORIES.map((cat) => {
                      const selected = pinCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="radio"
                          data-testid={`map-pin-cat-${cat.id}`}
                          aria-checked={selected}
                          onClick={() => setPinCategory(cat.id)}
                          className={`flex cursor-pointer items-center gap-1 border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                            selected
                              ? 'border-[#f2b749] bg-[#1e2f4d] text-white'
                              : 'border-[#2c3d5c] bg-[#131f35] text-[#9fb2cf] hover:border-[#4c6794] hover:text-white'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0"
                            style={{ backgroundColor: cat.colorHex }}
                          />
                          <span>{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label htmlFor="map-pin-name-input" className="sr-only">
                      İşaret Adı
                    </label>
                    <input
                      id="map-pin-name-input"
                      data-testid="map-pin-name-input"
                      type="text"
                      maxLength={32}
                      value={pinName}
                      onChange={(e) => {
                        setPinName(e.target.value);
                        if (pinError) setPinError(null);
                      }}
                      placeholder="İşaret adı (örn. Kıyı Üssü)"
                      className="w-full border border-[#324669] bg-[#0c1424] px-2.5 py-1.5 text-xs text-[#f4f7fb] placeholder:text-[#667c9e] focus:border-[#f2b749] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="map-pin-note-input" className="sr-only">
                      İşaret Notu
                    </label>
                    <input
                      id="map-pin-note-input"
                      data-testid="map-pin-note-input"
                      type="text"
                      maxLength={140}
                      value={pinNote}
                      onChange={(e) => setPinNote(e.target.value)}
                      placeholder="Kısa not (isteğe bağlı)"
                      className="w-full border border-[#324669] bg-[#0c1424] px-2.5 py-1.5 text-xs text-[#f4f7fb] placeholder:text-[#667c9e] focus:border-[#f2b749] focus:outline-none"
                    />
                  </div>

                  {pinError && (
                    <div className="text-[11px] font-semibold text-[#fca5a5]">{pinError}</div>
                  )}

                  <button
                    type="submit"
                    data-testid="map-pin-add-btn"
                    className="rpg-btn-emerald w-full cursor-pointer px-3 py-1.5 text-xs font-bold"
                  >
                    Seçili Konuma İşaret Ekle
                  </button>
                </form>
              </section>

              {/* Personal Pins List */}
              <section
                aria-labelledby="map-pins-list-heading"
                className="border-t border-[#24344f] pt-3"
              >
                <h3
                  id="map-pins-list-heading"
                  className="mb-1.5 text-[11px] font-bold tracking-wider text-[#cbd8eb] uppercase"
                >
                  İşaretlerim ({exploration.pins.length})
                </h3>

                {exploration.pins.length === 0 ? (
                  <div className="rpg-subpanel p-2 text-[11px] text-[#8da3c4]">
                    Haritada bir konuma tıklayıp kişisel işaret ekleyebilirsiniz.
                  </div>
                ) : (
                  <div className="space-y-1.5" data-testid="map-pins-list">
                    {exploration.pins.map((pin) => {
                      const meta = getMapPinCategoryMeta(pin.category);
                      const isCompass =
                        exploration.compassTarget?.type === 'pin' &&
                        exploration.compassTarget.id === pin.id;
                      return (
                        <div
                          key={pin.id}
                          data-testid={`pin-item-${pin.id}`}
                          className="rpg-subpanel p-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCamTileX(pin.tileX);
                                setCamTileY(pin.tileY);
                                setSelectedTile({ x: pin.tileX, y: pin.tileY });
                                setMobileSidebarOpen(false);
                              }}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
                            >
                              <span
                                className="h-2.5 w-2.5 shrink-0"
                                style={{ backgroundColor: meta.colorHex }}
                              />
                              <span className="truncate text-xs font-bold text-[#f4f7fb] hover:text-[#f2b749]">
                                {pin.name}
                              </span>
                            </button>
                            <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8da3c4]">
                              {pin.tileX}, {pin.tileY}
                            </span>
                          </div>
                          {pin.note && (
                            <p className="mt-1 truncate text-[10.5px] text-[#9fb2cf]">
                              {pin.note}
                            </p>
                          )}
                          <div className="mt-1.5 flex items-center justify-between gap-1.5">
                            <span
                              className="text-[10px] font-semibold"
                              style={{ color: meta.colorHex }}
                            >
                              {meta.label}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                data-testid={`pin-compass-${pin.id}`}
                                onClick={() => handleSetPinCompass(pin)}
                                className={`cursor-pointer border px-2 py-0.5 text-[10px] font-semibold ${
                                  isCompass
                                    ? 'border-[#f2b749] bg-[#2c210e] text-[#fde68a]'
                                    : 'border-[#324463] bg-[#172540] text-[#cbd8eb] hover:border-[#f2b749]'
                                }`}
                              >
                                {isCompass ? 'Pusulalı' : 'Pusula'}
                              </button>
                              <button
                                type="button"
                                data-testid={`pin-delete-${pin.id}`}
                                aria-label={`'${pin.name}' işaretini sil`}
                                onClick={() =>
                                  eventBus.emit('UI_COMMAND', {
                                    type: 'MAP_REMOVE_PIN',
                                    id: pin.id,
                                  })
                                }
                                className="cursor-pointer border border-[#5c2630] bg-[#2a1218] px-2 py-0.5 text-[10px] font-semibold text-[#fca5a5] hover:border-[#ef4444] hover:text-white"
                              >
                                Sil
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </aside>
          </div>
        </div>
      ) : (
        /* Tab 2: Exploration Journal */
        <div
          className="rpg-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5"
          data-testid="exploration-journal-panel"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rpg-subpanel p-4">
              <div className="text-[11px] font-semibold tracking-wider text-[#9fb2cf] uppercase">
                Keşfedilen Dünya Alanı
              </div>
              <div
                data-testid="journal-explored-percent"
                className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-[#f2b749]"
              >
                %{exploration.exploredPercent.toFixed(1)}
              </div>
              <div className="mt-2 h-2 w-full bg-[#0b1322]">
                <div
                  className="h-full bg-[#f2b749]"
                  style={{ width: `${Math.min(100, exploration.exploredPercent)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#8da3c4]">
                İsteğe bağlı keşif istatistiğidir; hikâye ve boss ilerlemesini kilitlemez.
              </p>
            </div>

            <div className="rpg-subpanel p-4">
              <div className="text-[11px] font-semibold tracking-wider text-[#9fb2cf] uppercase">
                Keşfedilen Biyomlar
              </div>
              <div
                data-testid="journal-biomes-count"
                className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-[#6ee7b7]"
              >
                {exploration.discoveredBiomes.length} / {BIOME_DEFINITIONS.length}
              </div>
              <p className="mt-2 text-[11px] text-[#8da3c4]">
                İlk kez girilen her yeni biyom kalıcı olarak kaydedilir ve +25 XP ödülü verir.
              </p>
            </div>

            <div className="rpg-subpanel p-4">
              <div className="text-[11px] font-semibold tracking-wider text-[#9fb2cf] uppercase">
                Seyahat Ağı &amp; İşaretler
              </div>
              <div className="mt-1 flex items-baseline gap-3 font-mono text-lg font-extrabold tabular-nums">
                <span className="text-[#7dd3fc]">{exploration.waystones.length} Yol Taşı</span>
                <span className="text-[#4a6085]">·</span>
                <span className="text-[#e7eef8]">{exploration.pins.length} İşaret</span>
              </div>
              <p className="mt-2 text-[11px] text-[#8da3c4]">
                Aktif Yol Taşları arasında (boss savaşı dışında) tek tıkla hızlı seyahat
                yapılabilir.
              </p>
            </div>
          </div>

          <h3 className="mt-5 mb-3 text-xs font-bold tracking-wider text-[#cbd8eb] uppercase">
            Biyom Keşif Kayıtları
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {BIOME_DEFINITIONS.map((biome) => {
              const entry = discoveredMap.get(biome.id);
              const isDiscovered = entry !== undefined;
              const element = getElementById(biome.dominantElement);

              return (
                <div
                  key={biome.id}
                  data-testid={`journal-biome-${biome.id}`}
                  data-discovered={isDiscovered ? 'true' : 'false'}
                  style={{
                    borderColor: isDiscovered ? biome.colorHex : '#273652',
                  }}
                  className={`border-2 p-3.5 ${
                    isDiscovered ? 'bg-[#121f36]' : 'bg-[#0c1424]/80 opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#f4f7fb]">
                        {isDiscovered ? biome.name : 'Bilinmeyen Biyom'}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#9fb2cf]">
                        Baskın Element:{' '}
                        <span
                          className="font-bold"
                          style={{ color: element?.accentHex ?? '#cbd8eb' }}
                        >
                          {element?.name ?? biome.dominantElement}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        isDiscovered
                          ? 'border-[#10b981] bg-[#0c2921] text-[#6ee7b7]'
                          : 'border-[#334666] bg-[#141f35] text-[#8da3c4]'
                      }`}
                    >
                      {isDiscovered ? 'KEŞFEDİLDİ' : 'KİLİTLİ'}
                    </span>
                  </div>

                  {isDiscovered && entry ? (
                    <div className="mt-3 space-y-1 border-t border-[#24344f] pt-2 font-mono text-[10.5px] tabular-nums text-[#a9bbd6]">
                      <div className="flex items-center justify-between">
                        <span>İlk Keşif Konumu</span>
                        <strong className="text-[#fde68a]">
                          X {entry.firstTileX}, Y {entry.firstTileY}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Kayıt Saati</span>
                        <span>{formatDiscoveryTime(entry.discoveredAtIso)}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 border-t border-[#1e2b42] pt-2 text-[11px] text-[#7e95b8]">
                      Bu bölgeye adım attığında keşif kaydı açılır ve +25 XP kazanırsın.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </RpgModalShell>
  );
}
