import {
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { soundEngine } from '../audio/SoundEngine';
import {
  clampTouchGroupOpacity,
  clampTouchGroupScale,
  cloneTouchLayoutConfig,
  computeClampedScreenPosition,
  createPresetTouchLayout,
  getTouchGroupEstimatedSize,
  MAX_TOUCH_GROUP_OPACITY,
  MAX_TOUCH_GROUP_SCALE,
  MIN_TOUCH_GROUP_OPACITY,
  MIN_TOUCH_GROUP_SCALE,
  screenPointToNormalized,
  TOUCH_CONTROL_GROUP_IDS,
  TOUCH_CONTROL_GROUP_META,
  TOUCH_LAYOUT_PRESET_LABELS,
  type TouchControlGroupId,
  type TouchGroupLayout,
  type TouchGroupOrientation,
  type TouchLayoutConfig,
  type TouchLayoutPresetId,
} from '../systems/TouchLayoutManager';

interface TouchLayoutEditorProps {
  readonly initialLayout: TouchLayoutConfig;
  readonly hudScale: number;
  readonly touchControlScale: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly onSave: (layout: TouchLayoutConfig) => void;
  readonly onCancel: () => void;
}

interface ActiveDragState {
  readonly groupId: TouchControlGroupId;
  readonly pointerId: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

const PRESET_ORDER: readonly TouchLayoutPresetId[] = ['default', 'compact_phone', 'left_handed'];
const EDITOR_SAFE_INSETS = Object.freeze({ top: 10, right: 10, bottom: 10, left: 10 });

function clampPreviewScale(value: number): number {
  return Math.round(Math.min(1.5, Math.max(0.55, value)) * 100) / 100;
}

export function TouchLayoutEditor({
  initialLayout,
  hudScale,
  touchControlScale,
  viewportWidth,
  viewportHeight,
  onSave,
  onCancel,
}: TouchLayoutEditorProps) {
  const [draft, setDraft] = useState<TouchLayoutConfig>(() =>
    cloneTouchLayoutConfig(initialLayout)
  );
  const [selectedGroup, setSelectedGroup] = useState<TouchControlGroupId>('joystick');
  const [inspectorMinimized, setInspectorMinimized] = useState<boolean>(false);
  const dragRef = useRef<ActiveDragState | null>(null);

  const selectedLayout = draft.groups[selectedGroup];
  const selectedMeta = TOUCH_CONTROL_GROUP_META[selectedGroup];

  const updateSelectedGroup = (patch: Partial<TouchGroupLayout>) => {
    setDraft((prev) => {
      const current = prev.groups[selectedGroup];
      return {
        version: 1,
        preset: 'custom',
        groups: {
          ...prev.groups,
          [selectedGroup]: {
            ...current,
            ...patch,
          },
        },
      };
    });
  };

  const handleSelectPreset = (preset: TouchLayoutPresetId) => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    setDraft(createPresetTouchLayout(preset));
  };

  const handleReset = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    setDraft(createPresetTouchLayout('default'));
  };

  const handleSave = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    onSave(draft);
  };

  const handleCancel = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    onCancel();
  };

  const handleScaleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      updateSelectedGroup({ scale: clampTouchGroupScale(val, selectedLayout.scale) });
    }
  };

  const handleOpacityChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = Number.parseFloat(event.target.value);
    if (Number.isFinite(val)) {
      updateSelectedGroup({ opacity: clampTouchGroupOpacity(val, selectedLayout.opacity) });
    }
  };

  const handleOrientationChange = (orientation: TouchGroupOrientation) => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    updateSelectedGroup({ orientation });
  };

  const handleToggleHotbarPin = () => {
    soundEngine.playSfx('ui_click', { fromUserGesture: true });
    const nextPinned = !(draft.groups.hotbar.pinnedBottomCenter ?? true);
    setDraft((prev) => ({
      version: 1,
      preset: 'custom',
      groups: {
        ...prev.groups,
        hotbar: {
          ...prev.groups.hotbar,
          pinnedBottomCenter: nextPinned,
          ...(nextPinned ? { x: 0.5, y: 0.9 } : {}),
        },
      },
    }));
  };

  const getGroupEffectiveScale = (groupId: TouchControlGroupId, g: TouchGroupLayout): number => {
    if (groupId === 'hotbar') {
      return clampPreviewScale(g.scale * hudScale);
    }
    return clampPreviewScale(g.scale * touchControlScale * hudScale);
  };

  const getGroupScreenCenter = (groupId: TouchControlGroupId, g: TouchGroupLayout) => {
    const effScale = getGroupEffectiveScale(groupId, g);
    const est = getTouchGroupEstimatedSize(groupId, g, effScale);
    const normX = groupId === 'hotbar' && g.pinnedBottomCenter ? 0.5 : g.x;
    const normY = groupId === 'hotbar' && g.pinnedBottomCenter ? 0.9 : g.y;
    const bottomInset = viewportWidth >= 900 && viewportHeight >= 500 ? 24 : 12;
    const pos = computeClampedScreenPosition(
      normX,
      normY,
      viewportWidth,
      viewportHeight,
      est.width,
      est.height,
      { ...EDITOR_SAFE_INSETS, bottom: bottomInset }
    );
    return { pos, effScale };
  };

  const handleGroupPointerDown = (
    groupId: TouchControlGroupId,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedGroup(groupId);
    const groupLayout = draft.groups[groupId];
    const { pos } = getGroupScreenCenter(groupId, groupLayout);
    dragRef.current = {
      groupId,
      pointerId: event.pointerId,
      offsetX: event.clientX - pos.centerX,
      offsetY: event.clientY - pos.centerY,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
  };

  const handleGroupPointerMove = (
    groupId: TouchControlGroupId,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const active = dragRef.current;
    if (!active || active.groupId !== groupId || active.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const targetX = event.clientX - active.offsetX;
    const targetY = event.clientY - active.offsetY;
    const normalized = screenPointToNormalized(targetX, targetY, viewportWidth, viewportHeight);
    setDraft((prev) => {
      const current = prev.groups[groupId];
      return {
        version: 1,
        preset: 'custom',
        groups: {
          ...prev.groups,
          [groupId]: {
            ...current,
            x: normalized.x,
            y: normalized.y,
            ...(groupId === 'hotbar' ? { pinnedBottomCenter: false } : {}),
          },
        },
      };
    });
  };

  const handleGroupPointerUp = (
    groupId: TouchControlGroupId,
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const active = dragRef.current;
    if (!active || active.groupId !== groupId || active.pointerId !== event.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = null;
  };

  const renderGroupPreview = (groupId: TouchControlGroupId, g: TouchGroupLayout) => {
    if (groupId === 'joystick') {
      return (
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#46618a] bg-[#0c1526]/75">
          <span className="absolute top-2 font-mono text-[10px] font-bold text-[#7c94b8]">▲</span>
          <span className="absolute bottom-2 font-mono text-[10px] font-bold text-[#7c94b8]">▼</span>
          <span className="absolute left-2.5 font-mono text-[10px] font-bold text-[#7c94b8]">◀</span>
          <span className="absolute right-2.5 font-mono text-[10px] font-bold text-[#7c94b8]">▶</span>
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#f2b749] bg-[#1b2d4a]/90">
            <div className="h-3 w-3 rounded-full bg-[#f2b749]" />
          </div>
        </div>
      );
    }

    if (groupId === 'spells') {
      const vertical = g.orientation === 'vertical';
      const colors = ['#f97316', '#38bdf8', '#f59e0b', '#67e8f9'];
      const labels = ['Q', 'E', 'R', 'F'];
      return (
        <div className={`flex items-center gap-1 ${vertical ? 'flex-col' : 'flex-row'}`}>
          {labels.map((lbl, idx) => (
            <div
              key={lbl}
              style={{ borderColor: colors[idx] }}
              className="flex h-9 w-9 items-center justify-center border-2 bg-[#0e192e]/90 font-mono text-xs font-extrabold text-[#f8fafc]"
            >
              {lbl}
            </div>
          ))}
        </div>
      );
    }

    if (groupId === 'modes') {
      const vertical = g.orientation === 'vertical';
      return (
        <div className={`flex gap-1 ${vertical ? 'flex-col items-stretch' : 'flex-row items-center'}`}>
          <div className="flex h-8 items-center justify-center border-2 border-[#3b4761] bg-[#141d30]/90 px-2 font-mono text-[10px] font-bold text-[#cbd5e1]">
            🎯 Serbest
          </div>
          <div className="flex h-8 items-center justify-center border-2 border-[#f59e0b] bg-[#2c1c09]/90 px-2 font-mono text-[10px] font-bold text-[#fde68a]">
            ⛏ Kaz/Saldır
          </div>
          <div className="flex h-8 items-center justify-center border-2 border-[#2dd4bf] bg-[#0f2e2b]/90 px-2 font-mono text-[10px] font-extrabold text-[#99f6e4]">
            ⚡ ATIL
          </div>
        </div>
      );
    }

    if (groupId === 'actions') {
      return (
        <div className="flex items-end gap-1.5">
          <div className="flex h-13 w-13 flex-col items-center justify-center rounded-full border-2 border-[#f97316] bg-[#361608]/90 font-mono text-[8.5px] font-extrabold text-[#fed7aa]">
            <span>⚔</span>
            <span>SALDIR</span>
          </div>
          <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-[#38bdf8] bg-[#0a223a]/90 font-mono text-[8px] font-extrabold text-[#bae6fd]">
            <span>✦</span>
            <span>ÖZEL</span>
          </div>
          <div className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-[#f2b749] bg-[#185951]/90 font-mono text-[9.5px] font-extrabold text-[#f8fafc]">
            <span>▲</span>
            <span>ZIPLA</span>
          </div>
        </div>
      );
    }

    return (
      <div className="rpg-panel-hud flex items-center gap-0.5 p-1">
        {Array.from({ length: 10 }, (_, idx) => (
          <div
            key={idx}
            className={`flex h-8 w-8 items-center justify-center border font-mono text-[9px] font-bold ${
              idx === 0
                ? 'border-[#f2b749] bg-[#2a2210] text-[#fef08a]'
                : 'border-[#2d4062] bg-[#0d1629] text-[#8da3c4]'
            }`}
          >
            {idx === 9 ? '0' : idx + 1}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dokunmatik Kontrol Düzeni Editörü"
      data-testid="touch-layout-editor"
      className="touch-editor-grid fixed inset-0 z-55 h-[100dvh] max-h-[100dvh] w-full touch-none overflow-hidden select-none"
    >
      {/* Top Action & Preset Bar */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-center gap-1.5 px-2"
        style={{ paddingTop: 'max(0.375rem, env(safe-area-inset-top))' }}
      >
        <div className="rpg-panel pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5">
          <span className="font-mono text-[10.5px] font-extrabold tracking-wider text-[#f2b749] uppercase">
            🎛️ Düzen Editörü
          </span>
          <span className="hidden h-4 w-px bg-[#2b3f63] sm:inline-block" aria-hidden="true" />
          <div className="flex flex-wrap items-center gap-1">
            {PRESET_ORDER.map((presetId) => {
              const active = draft.preset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  data-testid={`touch-editor-preset-${presetId}`}
                  aria-pressed={active}
                  onClick={() => handleSelectPreset(presetId)}
                  className={`cursor-pointer border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-[#f2b749] bg-[#2f230b] text-[#fef08a]'
                      : 'border-[#334666] bg-[#121e36] text-[#cbd8eb] hover:border-[#60a5fa] hover:text-white'
                  }`}
                >
                  {TOUCH_LAYOUT_PRESET_LABELS[presetId]}
                </button>
              );
            })}
          </div>
          <span className="hidden h-4 w-px bg-[#2b3f63] sm:inline-block" aria-hidden="true" />
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="touch-editor-reset-btn"
              onClick={handleReset}
              className="cursor-pointer border border-[#7c2d12] bg-[#2c1509] px-2 py-1 font-mono text-[10px] font-bold text-[#fdba74] hover:border-[#f97316] hover:text-white"
            >
              Sıfırla
            </button>
            <button
              type="button"
              data-testid="touch-editor-cancel-btn"
              onClick={handleCancel}
              className="cursor-pointer border border-[#3a4f73] bg-[#162238] px-2.5 py-1 font-mono text-[10px] font-bold text-[#dce6f5] hover:border-[#94a3b8] hover:text-white"
            >
              İptal
            </button>
            <button
              type="button"
              data-testid="touch-editor-save-btn"
              onClick={handleSave}
              className="rpg-btn-emerald cursor-pointer px-3 py-1 font-mono text-[10.5px] font-extrabold"
            >
              ✓ Kaydet
            </button>
          </div>
        </div>

        {/* Selected Group Compact Floating Inspector */}
        <div
          data-testid="touch-editor-inspector"
          className="rpg-panel-hud pointer-events-auto w-[min(460px,calc(100vw-16px))] px-2.5 py-1.5 text-[#e7eef8]"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {TOUCH_CONTROL_GROUP_IDS.map((gid) => {
                const meta = TOUCH_CONTROL_GROUP_META[gid];
                const isSelected = selectedGroup === gid;
                return (
                  <button
                    key={gid}
                    type="button"
                    data-testid={`touch-editor-select-${gid}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedGroup(gid)}
                    className={`cursor-pointer border px-1.5 py-0.5 font-mono text-[9.5px] font-bold transition-colors ${
                      isSelected
                        ? 'border-[#f2b749] bg-[#36270c] text-[#fef08a]'
                        : 'border-[#2c3f60] bg-[#0f1a30] text-[#9fb2cf] hover:text-white'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-testid="touch-editor-toggle-inspector-btn"
              onClick={() => setInspectorMinimized((prev) => !prev)}
              className="cursor-pointer border border-[#324668] bg-[#111e36] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#bae6fd] hover:border-[#38bdf8]"
            >
              {inspectorMinimized ? 'Ayarlar ▾' : 'Gizle ▴'}
            </button>
          </div>

          {!inspectorMinimized && (
            <div className="mt-1.5 space-y-1.5 border-t border-[#24344f] pt-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold text-[#f8fafc]">{selectedMeta.label}</span>
                <span className="font-mono tabular-nums text-[#7dd3fc]">
                  X: %{Math.round(selectedLayout.x * 100)} · Y: %{Math.round(selectedLayout.y * 100)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <div className="mb-0.5 flex items-center justify-between font-mono text-[10px]">
                    <label htmlFor="touch-editor-scale" className="text-[#cbd8eb]">
                      Boyut (Ölçek)
                    </label>
                    <span
                      data-testid="touch-editor-scale-value"
                      className="font-bold tabular-nums text-[#fde68a]"
                    >
                      {selectedLayout.scale.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="touch-editor-scale"
                    data-testid="touch-editor-scale-slider"
                    type="range"
                    min={MIN_TOUCH_GROUP_SCALE}
                    max={MAX_TOUCH_GROUP_SCALE}
                    step={0.05}
                    value={selectedLayout.scale}
                    onChange={handleScaleChange}
                    className="h-2 w-full cursor-pointer accent-[#f2b749]"
                  />
                </div>

                <div>
                  <div className="mb-0.5 flex items-center justify-between font-mono text-[10px]">
                    <label htmlFor="touch-editor-opacity" className="text-[#cbd8eb]">
                      Saydamlık (Opaklık)
                    </label>
                    <span
                      data-testid="touch-editor-opacity-value"
                      className="font-bold tabular-nums text-[#7dd3fc]"
                    >
                      %{Math.round(selectedLayout.opacity * 100)}
                    </span>
                  </div>
                  <input
                    id="touch-editor-opacity"
                    data-testid="touch-editor-opacity-slider"
                    type="range"
                    min={MIN_TOUCH_GROUP_OPACITY}
                    max={MAX_TOUCH_GROUP_OPACITY}
                    step={0.05}
                    value={selectedLayout.opacity}
                    onChange={handleOpacityChange}
                    className="h-2 w-full cursor-pointer accent-[#38bdf8]"
                  />
                </div>
              </div>

              {(selectedMeta.supportsOrientation || selectedMeta.supportsBottomCenterPin) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2d47] pt-1.5">
                  {selectedMeta.supportsOrientation && (
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-[#9fb2cf]">Dizilim:</span>
                      <button
                        type="button"
                        data-testid="touch-editor-orientation-horizontal"
                        aria-pressed={(selectedLayout.orientation ?? 'horizontal') === 'horizontal'}
                        onClick={() => handleOrientationChange('horizontal')}
                        className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          (selectedLayout.orientation ?? 'horizontal') === 'horizontal'
                            ? 'border-[#38bdf8] bg-[#0e2d4a] text-[#e0f2fe]'
                            : 'border-[#2c3f60] bg-[#101a2e] text-[#9fb2cf]'
                        }`}
                      >
                        ↔ Yatay
                      </button>
                      <button
                        type="button"
                        data-testid="touch-editor-orientation-vertical"
                        aria-pressed={selectedLayout.orientation === 'vertical'}
                        onClick={() => handleOrientationChange('vertical')}
                        className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          selectedLayout.orientation === 'vertical'
                            ? 'border-[#38bdf8] bg-[#0e2d4a] text-[#e0f2fe]'
                            : 'border-[#2c3f60] bg-[#101a2e] text-[#9fb2cf]'
                        }`}
                      >
                        ↕ Dikey
                      </button>
                    </div>
                  )}

                  {selectedMeta.supportsBottomCenterPin && (
                    <button
                      type="button"
                      data-testid="touch-editor-pin-hotbar-btn"
                      aria-pressed={Boolean(draft.groups.hotbar.pinnedBottomCenter)}
                      onClick={handleToggleHotbarPin}
                      className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                        draft.groups.hotbar.pinnedBottomCenter
                          ? 'border-[#34d399] bg-[#0f382f] text-[#a7f3d0]'
                          : 'border-[#334666] bg-[#121e36] text-[#cbd8eb]'
                      }`}
                    >
                      {draft.groups.hotbar.pinnedBottomCenter
                        ? '📌 Alt Ortaya Sabit (Sürükleyerek Serbest Bırak)'
                        : '📌 Alt Ortaya Sabitle'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 5 Freely Draggable Interactive Control Groups */}
      {TOUCH_CONTROL_GROUP_IDS.map((groupId) => {
        const g = draft.groups[groupId];
        const meta = TOUCH_CONTROL_GROUP_META[groupId];
        const isSelected = selectedGroup === groupId;
        const { pos, effScale } = getGroupScreenCenter(groupId, g);

        return (
          <div
            key={groupId}
            data-testid={`touch-editor-group-${groupId}`}
            data-selected={isSelected ? 'true' : 'false'}
            role="button"
            tabIndex={0}
            aria-label={`${meta.label} grubunu sürükle ve seç`}
            onPointerDown={(event) => handleGroupPointerDown(groupId, event)}
            onPointerMove={(event) => handleGroupPointerMove(groupId, event)}
            onPointerUp={(event) => handleGroupPointerUp(groupId, event)}
            onPointerCancel={(event) => handleGroupPointerUp(groupId, event)}
            style={{
              left: `${pos.centerX}px`,
              top: `${pos.centerY}px`,
              transform: `translate(-50%, -50%) scale(${effScale})`,
              transformOrigin: 'center center',
              opacity: g.opacity,
            }}
            className={`touch-control-surface fixed z-20 cursor-grab active:cursor-grabbing ${
              isSelected
                ? 'rounded-lg outline-2 outline-offset-4 outline-[#facc15] drop-shadow-[0_0_12px_rgba(250,204,21,0.55)]'
                : 'rounded-lg outline-1 outline-dashed outline-[#7dd3fc]/65 hover:outline-[#f2b749]'
            }`}
          >
            {/* Floating Drag Badge */}
            <div
              className={`pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap border px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${
                isSelected
                  ? 'border-[#facc15] bg-[#362609] text-[#fef08a]'
                  : 'border-[#334666] bg-[#0c1629]/95 text-[#bae6fd]'
              }`}
            >
              ✥ {meta.shortLabel}
            </div>

            <div className="pointer-events-none">{renderGroupPreview(groupId, g)}</div>
          </div>
        );
      })}
    </div>
  );
}
