import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus, type TouchActionMode } from '../core/EventBus';
import { settingsManager } from '../core/SettingsManager';
import { getSpellById } from '../data/SpellRegistry';
import type { CombatStateSnapshot } from '../data/types';
import {
  AIM_STICK_ACTIVATION_HOLD_MS,
  AIM_STICK_DEADZONE_RATIO,
  AIM_STICK_MAX_RADIUS_PX,
  computeAimStickVector,
  shouldActivateAimStickRing,
  type AimStickSlot,
} from '../systems/SmartCursor';
import {
  computeJoystickAxes,
  DEFAULT_JOYSTICK_DEADZONE,
  DEFAULT_JOYSTICK_MAX_RADIUS,
} from '../systems/touchInputLogic';
import {
  computeClampedScreenPosition,
  DEFAULT_TOUCH_LAYOUT,
  getTouchGroupEstimatedSize,
  type TouchLayoutConfig,
} from '../systems/TouchLayoutManager';
import { virtualInputBridge } from '../systems/VirtualInputBridge';

interface TouchControlsProps {
  readonly visible: boolean;
  readonly touchControlScale: number;
  readonly hudScale?: number;
  readonly touchLayout?: TouchLayoutConfig;
  readonly viewportWidth?: number;
  readonly viewportHeight?: number;
  readonly touchActionMode: TouchActionMode;
  readonly smartCursorEnabled?: boolean;
  readonly terrariaAimJoystickEnabled?: boolean;
  readonly combat: CombatStateSnapshot;
  readonly hasGrapplingHook?: boolean;
  readonly hasEquippedMount?: boolean;
  readonly isMounted?: boolean;
}

interface AimStickDragRuntime {
  pointerId: number | null;
  originX: number;
  originY: number;
  downAtMs: number;
  ringActive: boolean;
  holdTimerId: number | null;
}

const PHONE_TOUCH_INSETS = Object.freeze({ top: 10, right: 10, bottom: 12, left: 10 });
const TABLET_TOUCH_INSETS = Object.freeze({ top: 12, right: 14, bottom: 24, left: 14 });

function clampEffectiveScale(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.round(Math.min(1.5, Math.max(0.55, value)) * 100) / 100;
}

function createEmptyAimRuntime(): AimStickDragRuntime {
  return {
    pointerId: null,
    originX: 0,
    originY: 0,
    downAtMs: 0,
    ringActive: false,
    holdTimerId: null,
  };
}

export function TouchControls({
  visible,
  touchControlScale,
  hudScale = 1,
  touchLayout = DEFAULT_TOUCH_LAYOUT,
  viewportWidth = 1024,
  viewportHeight = 600,
  touchActionMode,
  smartCursorEnabled = true,
  terrariaAimJoystickEnabled = true,
  combat,
  hasGrapplingHook = false,
  hasEquippedMount = false,
  isMounted = false,
}: TouchControlsProps) {
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);
  const joystickThumbRef = useRef<HTMLDivElement | null>(null);
  const joystickPointerIdRef = useRef<number | null>(null);
  const joystickOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const jumpPointerIdRef = useRef<number | null>(null);

  // Independent multi-touch runtimes + direct DOM refs for Primary (KAZ/SALDIR) & Secondary (KOY) Aim Sticks
  const primaryAimRef = useRef<AimStickDragRuntime>(createEmptyAimRuntime());
  const secondaryAimRef = useRef<AimStickDragRuntime>(createEmptyAimRuntime());
  const primaryRingRef = useRef<HTMLDivElement | null>(null);
  const primaryThumbRef = useRef<HTMLDivElement | null>(null);
  const secondaryRingRef = useRef<HTMLDivElement | null>(null);
  const secondaryThumbRef = useRef<HTMLDivElement | null>(null);

  const resetAimStickVisual = (slot: AimStickSlot) => {
    const ring = slot === 'primary' ? primaryRingRef.current : secondaryRingRef.current;
    const thumb = slot === 'primary' ? primaryThumbRef.current : secondaryThumbRef.current;
    if (ring) {
      ring.style.opacity = '0';
      ring.style.transform = 'translate(-50%, -50%) scale(0.75)';
    }
    if (thumb) {
      thumb.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  };

  const clearAimTimer = (rt: AimStickDragRuntime) => {
    if (rt.holdTimerId !== null) {
      window.clearTimeout(rt.holdTimerId);
      rt.holdTimerId = null;
    }
  };

  useEffect(() => {
    const primaryRt = primaryAimRef.current;
    const secondaryRt = secondaryAimRef.current;

    if (!visible) {
      joystickPointerIdRef.current = null;
      jumpPointerIdRef.current = null;
      clearAimTimer(primaryRt);
      clearAimTimer(secondaryRt);
      primaryRt.pointerId = null;
      primaryRt.ringActive = false;
      secondaryRt.pointerId = null;
      secondaryRt.ringActive = false;
      resetAimStickVisual('primary');
      resetAimStickVisual('secondary');
      if (joystickThumbRef.current) {
        joystickThumbRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      virtualInputBridge.resetAll();
    }
    return () => {
      clearAimTimer(primaryRt);
      clearAimTimer(secondaryRt);
      virtualInputBridge.resetAll();
    };
  }, [visible]);

  if (!visible) {
    return null;
  }

  const baseScaleMultiplier = touchControlScale * hudScale;
  const joystickGroup = touchLayout.groups.joystick;
  const spellsGroup = touchLayout.groups.spells;
  const modesGroup = touchLayout.groups.modes;
  const actionsGroup = touchLayout.groups.actions;

  const joystickScale = clampEffectiveScale(joystickGroup.scale * baseScaleMultiplier);
  const spellsScale = clampEffectiveScale(spellsGroup.scale * baseScaleMultiplier);
  const modesScale = clampEffectiveScale(modesGroup.scale * baseScaleMultiplier);
  const actionsScale = clampEffectiveScale(actionsGroup.scale * baseScaleMultiplier);

  const joystickEst = getTouchGroupEstimatedSize('joystick', joystickGroup, joystickScale);
  const spellsEst = getTouchGroupEstimatedSize('spells', spellsGroup, spellsScale);
  const modesEst = getTouchGroupEstimatedSize('modes', modesGroup, modesScale);
  const actionsEst = getTouchGroupEstimatedSize('actions', actionsGroup, actionsScale);

  const isPhoneLayout = viewportWidth < 900 || viewportHeight < 500;
  const safeTouchInsets = isPhoneLayout ? PHONE_TOUCH_INSETS : TABLET_TOUCH_INSETS;

  const joystickPos = computeClampedScreenPosition(
    joystickGroup.x,
    joystickGroup.y,
    viewportWidth,
    viewportHeight,
    joystickEst.width,
    joystickEst.height,
    safeTouchInsets
  );
  const spellsPos = computeClampedScreenPosition(
    spellsGroup.x,
    spellsGroup.y,
    viewportWidth,
    viewportHeight,
    spellsEst.width,
    spellsEst.height,
    safeTouchInsets
  );
  const modesPos = computeClampedScreenPosition(
    modesGroup.x,
    modesGroup.y,
    viewportWidth,
    viewportHeight,
    modesEst.width,
    modesEst.height,
    safeTouchInsets
  );
  const actionsPos = computeClampedScreenPosition(
    actionsGroup.x,
    actionsGroup.y,
    viewportWidth,
    viewportHeight,
    actionsEst.width,
    actionsEst.height,
    safeTouchInsets
  );

  const maxRadius = Math.round(DEFAULT_JOYSTICK_MAX_RADIUS * joystickScale);
  const maxAimRadius = Math.round(AIM_STICK_MAX_RADIUS_PX * actionsScale);

  const updateThumbVisual = (dx: number, dy: number, active: boolean) => {
    const thumb = joystickThumbRef.current;
    if (!thumb) {
      return;
    }
    thumb.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
    thumb.style.borderColor = active ? '#f2b749' : '#6482ad';
  };

  const updateAimStickVisual = (
    slot: AimStickSlot,
    ringActive: boolean,
    dxScaled: number,
    dyScaled: number
  ) => {
    const ring = slot === 'primary' ? primaryRingRef.current : secondaryRingRef.current;
    const thumb = slot === 'primary' ? primaryThumbRef.current : secondaryThumbRef.current;
    if (ring) {
      ring.style.opacity = ringActive ? '1' : '0';
      ring.style.transform = ringActive
        ? 'translate(-50%, -50%) scale(1)'
        : 'translate(-50%, -50%) scale(0.75)';
    }
    if (thumb) {
      thumb.style.transform = `translate3d(${dxScaled.toFixed(1)}px, ${dyScaled.toFixed(1)}px, 0px)`;
    }
  };

  const handleJoystickDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (joystickPointerIdRef.current !== null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const base = joystickBaseRef.current;
    if (!base) {
      return;
    }
    const rect = base.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    joystickOriginRef.current = { x: originX, y: originY };
    joystickPointerIdRef.current = event.pointerId;
    virtualInputBridge.registerUiPointer(event.pointerId);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events in tests may not support pointer capture
    }

    const axes = computeJoystickAxes(
      originX,
      originY,
      event.clientX,
      event.clientY,
      maxRadius,
      DEFAULT_JOYSTICK_DEADZONE
    );
    virtualInputBridge.setJoystick(axes.moveX, axes.moveY);
    updateThumbVisual(axes.clampedX / joystickScale, axes.clampedY / joystickScale, true);
  };

  const handleJoystickMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== joystickPointerIdRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const { x: originX, y: originY } = joystickOriginRef.current;
    const axes = computeJoystickAxes(
      originX,
      originY,
      event.clientX,
      event.clientY,
      maxRadius,
      DEFAULT_JOYSTICK_DEADZONE
    );
    virtualInputBridge.setJoystick(axes.moveX, axes.moveY);
    updateThumbVisual(axes.clampedX / joystickScale, axes.clampedY / joystickScale, true);
  };

  const handleJoystickEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== joystickPointerIdRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    joystickPointerIdRef.current = null;
    virtualInputBridge.unregisterUiPointer(event.pointerId);
    virtualInputBridge.resetJoystick();
    updateThumbVisual(0, 0, false);
  };

  const handleJumpDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    jumpPointerIdRef.current = event.pointerId;
    virtualInputBridge.registerUiPointer(event.pointerId);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    virtualInputBridge.setJump(true);
  };

  const handleJumpUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== jumpPointerIdRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    jumpPointerIdRef.current = null;
    virtualInputBridge.unregisterUiPointer(event.pointerId);
    virtualInputBridge.setJump(false);
  };

  // Dual-Mode Tap + Hold-Drag 360-degree Aim Stick handler shared by KAZ/SALDIR (primary) & KOY (secondary)
  const handleAimActionDown = (
    slot: AimStickSlot,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const rt = slot === 'primary' ? primaryAimRef.current : secondaryAimRef.current;
    if (rt.pointerId !== null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    // Dynamic center from live button bounding box guarantees 100% TouchLayoutManager compatibility
    const rect = event.currentTarget.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    clearAimTimer(rt);
    rt.pointerId = event.pointerId;
    rt.originX = originX;
    rt.originY = originY;
    rt.downAtMs = nowMs;
    rt.ringActive = false;

    virtualInputBridge.registerUiPointer(event.pointerId);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }

    if (slot === 'primary') {
      virtualInputBridge.setPrimary(true);
    } else {
      virtualInputBridge.setSecondary(true);
    }

    if (terrariaAimJoystickEnabled) {
      rt.holdTimerId = window.setTimeout(() => {
        rt.holdTimerId = null;
        if (rt.pointerId === null || rt.ringActive) {
          return;
        }
        rt.ringActive = true;
        updateAimStickVisual(slot, true, 0, 0);
        virtualInputBridge.setAimStick(slot, true, 0, 0, 0, 0, true);
      }, AIM_STICK_ACTIVATION_HOLD_MS);
    }
  };

  const handleAimActionMove = (
    slot: AimStickSlot,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const rt = slot === 'primary' ? primaryAimRef.current : secondaryAimRef.current;
    if (event.pointerId !== rt.pointerId || !terrariaAimJoystickEnabled) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const vec = computeAimStickVector(
      rt.originX,
      rt.originY,
      event.clientX,
      event.clientY,
      maxAimRadius,
      AIM_STICK_DEADZONE_RATIO
    );

    if (!rt.ringActive && shouldActivateAimStickRing(vec.rawDistPx, nowMs - rt.downAtMs)) {
      rt.ringActive = true;
      clearAimTimer(rt);
    }

    if (rt.ringActive) {
      updateAimStickVisual(
        slot,
        true,
        vec.clampedX / actionsScale,
        vec.clampedY / actionsScale
      );
      virtualInputBridge.setAimStick(
        slot,
        true,
        vec.aimX,
        vec.aimY,
        vec.angleRad,
        vec.magnitude,
        vec.inDeadzone
      );
    }
  };

  const handleAimActionEnd = (
    slot: AimStickSlot,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    const rt = slot === 'primary' ? primaryAimRef.current : secondaryAimRef.current;
    if (event.pointerId !== rt.pointerId) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();

    clearAimTimer(rt);
    rt.pointerId = null;
    rt.ringActive = false;
    resetAimStickVisual(slot);

    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore synthetic capture release errors
    }

    virtualInputBridge.unregisterUiPointer(event.pointerId);
    virtualInputBridge.clearAimStick(slot);
    if (slot === 'primary') {
      virtualInputBridge.setPrimary(false);
    } else {
      virtualInputBridge.setSecondary(false);
    }
  };

  const handleDashDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    virtualInputBridge.triggerDash();
  };

  const handleDashUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const handleHookDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    virtualInputBridge.triggerHook();
  };

  const handleHookUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const handleToggleActionMode = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    const nextMode: TouchActionMode = touchActionMode === 'primary' ? 'secondary' : 'primary';
    settingsManager.setTouchActionMode(nextMode);
  };

  const handleToggleActionModeUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const handleToggleSmartCursorDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    eventBus.emit('UI_COMMAND', { type: 'SMART_CURSOR_TOGGLE' });
  };

  const handleToggleSmartCursorUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const handleMountToggleDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    eventBus.emit('UI_COMMAND', { type: 'MOUNT_TOGGLE' });
  };

  const handleMountToggleUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const handleCastSpellDown = (slotIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.registerUiPointer(event.pointerId);
    eventBus.emit('UI_COMMAND', { type: 'CAST_SPELL_SLOT', slotIndex });
  };

  const handleCastSpellUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    virtualInputBridge.unregisterUiPointer(event.pointerId);
  };

  const dashReady = combat.dashCooldownRemainingMs <= 0;
  const isShieldEquipped = combat.activeWeaponType === 'shield';
  const spellsVertical = spellsGroup.orientation === 'vertical';
  const modesVertical = modesGroup.orientation === 'vertical';

  return (
    <div
      data-testid="touch-controls"
      data-touch-scale={touchControlScale.toFixed(2)}
      data-touch-preset={touchLayout.preset}
      data-touch-action-mode={touchActionMode}
      data-terraria-aim-stick={terrariaAimJoystickEnabled ? 'on' : 'off'}
      className="hud-overlay-clip pointer-events-none fixed inset-0 z-15 select-none"
    >
      {/* Group 1: Multi-Touch Virtual Movement Joystick */}
      <div
        data-testid="touch-group-joystick"
        className="pointer-events-none fixed"
        style={{
          left: `${joystickPos.centerX}px`,
          top: `${joystickPos.centerY}px`,
          transform: `translate(-50%, -50%) scale(${joystickScale})`,
          transformOrigin: 'center center',
          opacity: joystickGroup.opacity,
        }}
      >
        <div
          ref={joystickBaseRef}
          data-testid="touch-joystick"
          role="application"
          aria-label="Sanal Hareket Çubuğu"
          onPointerDown={handleJoystickDown}
          onPointerMove={handleJoystickMove}
          onPointerUp={handleJoystickEnd}
          onPointerCancel={handleJoystickEnd}
          className="touch-control-surface touch-joystick-base pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#46618a]/85 bg-[#0c1526]/65 shadow-[0_4px_0_rgba(5,9,18,0.7)]"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-2 font-mono text-[10px] font-bold text-[#7c94b8]/70"
          >
            ▲
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 font-mono text-[10px] font-bold text-[#7c94b8]/70"
          >
            ▼
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 font-mono text-[10px] font-bold text-[#7c94b8]/75"
          >
            ◀
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 font-mono text-[10px] font-bold text-[#7c94b8]/75"
          >
            ▶
          </span>

          <div
            ref={joystickThumbRef}
            data-testid="touch-joystick-thumb"
            className="touch-joystick-thumb pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#6482ad] bg-[#1b2d4a]/90 shadow-[0_3px_6px_rgba(4,8,16,0.75)]"
          >
            <div className="h-3 w-3 rounded-full bg-[#f2b749]/85" />
          </div>
        </div>
      </div>

      {/* Group 2: 4-Spell Touch Bar (Horizontal or Vertical) */}
      <div
        data-testid="touch-group-spells"
        className="pointer-events-none fixed"
        style={{
          left: `${spellsPos.centerX}px`,
          top: `${spellsPos.centerY}px`,
          transform: `translate(-50%, -50%) scale(${spellsScale})`,
          transformOrigin: 'center center',
          opacity: spellsGroup.opacity,
        }}
      >
        <div
          data-testid="touch-spell-row"
          data-orientation={spellsVertical ? 'vertical' : 'horizontal'}
          className={`pointer-events-auto flex items-center gap-1 ${
            spellsVertical ? 'flex-col' : 'flex-row'
          }`}
        >
          {combat.activeSpells.map((slot) => {
            const spell = slot.spellId ? getSpellById(slot.spellId) : undefined;
            const iconUrl = spell ? assetRegistry.getIconDataUrl(spell.iconKey) : null;
            const onCooldown = slot.cooldownRemainingMs > 0;
            const insufficientMana = spell ? combat.mana < spell.manaCost : false;
            const elementAccent =
              spell?.element === 'fire'
                ? '#f97316'
                : spell?.element === 'water'
                  ? '#38bdf8'
                  : spell?.element === 'earth'
                    ? '#f59e0b'
                    : spell?.element === 'air'
                      ? '#67e8f9'
                      : '#3b4e70';

            return (
              <button
                key={slot.slotIndex}
                type="button"
                tabIndex={-1}
                data-testid={`touch-spell-${slot.slotIndex}`}
                data-spell-id={slot.spellId ?? ''}
                aria-label={spell ? `Büyü: ${spell.name}` : `Büyü Yuvası ${slot.slotIndex + 1}`}
                onPointerDown={(e) => handleCastSpellDown(slot.slotIndex, e)}
                onPointerUp={handleCastSpellUp}
                onPointerCancel={handleCastSpellUp}
                style={{
                  borderColor: onCooldown || insufficientMana ? '#32415c' : elementAccent,
                }}
                className={`touch-control-surface touch-spell-btn relative flex h-9 w-9 cursor-pointer items-center justify-center border-2 bg-[#0e192e]/85 shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
                  insufficientMana ? 'opacity-45' : onCooldown ? 'opacity-75' : ''
                }`}
              >
                {iconUrl && spell && (
                  <img
                    src={iconUrl}
                    alt={spell.name}
                    width={22}
                    height={22}
                    draggable={false}
                    className="pointer-events-none h-5 w-5 [image-rendering:pixelated]"
                  />
                )}
                {onCooldown && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#090f1c]/80 font-mono text-[9px] font-bold tabular-nums text-[#f8fafc]">
                    {(slot.cooldownRemainingMs / 1000).toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Group 3: Mode / Utility Strip (Akıllı/Serbest, Kaz/Saldır, Binek, Kanca, ATIL) */}
      <div
        data-testid="touch-group-modes"
        className="pointer-events-none fixed"
        style={{
          left: `${modesPos.centerX}px`,
          top: `${modesPos.centerY}px`,
          transform: `translate(-50%, -50%) scale(${modesScale})`,
          transformOrigin: 'center center',
          opacity: modesGroup.opacity,
        }}
      >
        <div
          data-testid="touch-modes-row"
          className={`pointer-events-auto flex gap-1 ${
            modesVertical
              ? 'flex-col items-stretch'
              : 'flex-row flex-nowrap items-center justify-center'
          }`}
        >
          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-smart-cursor-toggle"
            aria-label="Akıllı Kazma Aç/Kapat"
            aria-pressed={smartCursorEnabled}
            onPointerDown={handleToggleSmartCursorDown}
            onPointerUp={handleToggleSmartCursorUp}
            onPointerCancel={handleToggleSmartCursorUp}
            className={`touch-control-surface touch-util-btn flex shrink-0 cursor-pointer items-center justify-center gap-0.5 whitespace-nowrap border-2 font-mono font-extrabold tracking-tight shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
              isPhoneLayout ? 'h-7 px-1.5 text-[9px]' : 'h-8 px-2 text-[10px]'
            } ${
              smartCursorEnabled
                ? 'border-[#facc15] bg-[#3b2c06]/95 text-[#fef08a]'
                : 'border-[#3b4761] bg-[#141d30]/85 text-[#94a3b8]'
            }`}
          >
            <span>🎯 {smartCursorEnabled ? 'Akıllı' : 'Serbest'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-action-mode-toggle"
            aria-label="Dokunmatik Eylem Modunu Değiştir"
            onPointerDown={handleToggleActionMode}
            onPointerUp={handleToggleActionModeUp}
            onPointerCancel={handleToggleActionModeUp}
            className={`touch-control-surface touch-util-btn flex shrink-0 cursor-pointer items-center justify-center gap-0.5 whitespace-nowrap border-2 font-mono font-bold tracking-tight shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
              isPhoneLayout ? 'h-7 px-1.5 text-[9px]' : 'h-8 px-2 text-[10px]'
            } ${
              touchActionMode === 'primary'
                ? 'border-[#f59e0b] bg-[#2c1c09]/90 text-[#fde68a]'
                : 'border-[#38bdf8] bg-[#0b233a]/90 text-[#bae6fd]'
            }`}
          >
            <span>{touchActionMode === 'primary' ? '⛏ Kaz/Saldır' : '🧱 Koy/Etkileş'}</span>
          </button>

          {hasEquippedMount && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-mount-btn"
              aria-label="Binek Çağır veya İn"
              aria-pressed={isMounted}
              onPointerDown={handleMountToggleDown}
              onPointerUp={handleMountToggleUp}
              onPointerCancel={handleMountToggleUp}
              className={`touch-control-surface touch-util-btn flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border-2 font-mono font-extrabold tracking-tight shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
                isPhoneLayout ? 'h-7 px-1.5 text-[9px]' : 'h-8 min-w-12 px-1.5 text-[10px]'
              } ${
                isMounted
                  ? 'border-[#f59e0b] bg-[#3b2507]/95 text-[#fef08a]'
                  : 'border-[#38bdf8] bg-[#0b233a]/90 text-[#bae6fd]'
              }`}
            >
              🐎 {isMounted ? 'İN' : 'BİNEK'}
            </button>
          )}

          {hasGrapplingHook && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-hook-btn"
              aria-label="Demir Kanca Fırlat"
              onPointerDown={handleHookDown}
              onPointerUp={handleHookUp}
              onPointerCancel={handleHookUp}
              className={`touch-control-surface touch-util-btn flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border-2 border-[#cbd5e1] bg-[#1e293b]/90 font-mono font-extrabold tracking-tight text-[#f1f5f9] shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
                isPhoneLayout ? 'h-7 px-1.5 text-[9px]' : 'h-8 min-w-13 px-1.5 text-[10px]'
              }`}
            >
              🪝 KANCA
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-dash-btn"
            aria-label="Atılma"
            onPointerDown={handleDashDown}
            onPointerUp={handleDashUp}
            onPointerCancel={handleDashUp}
            className={`touch-control-surface touch-util-btn flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap border-2 font-mono font-extrabold tracking-tight shadow-[0_3px_0_rgba(5,9,18,0.75)] active:scale-95 ${
              isPhoneLayout ? 'h-7 px-1.5 text-[9px]' : 'h-8 min-w-14 px-2 text-[10px]'
            } ${
              dashReady
                ? 'border-[#2dd4bf] bg-[#0f2e2b]/90 text-[#99f6e4]'
                : 'border-[#3b4761] bg-[#141d30]/85 text-[#94a3b8]'
            }`}
          >
            {dashReady ? '⚡ ATIL' : `${(combat.dashCooldownRemainingMs / 1000).toFixed(1)}s`}
          </button>
        </div>
      </div>

      {/* Group 4: Primary Action Cluster (Dual-Mode 360° Aim Sticks: Saldır/Kaz & Koy/Özel + Zıpla) */}
      <div
        data-testid="touch-group-actions"
        className="pointer-events-none fixed"
        style={{
          left: `${actionsPos.centerX}px`,
          top: `${actionsPos.centerY}px`,
          transform: `translate(-50%, -50%) scale(${actionsScale})`,
          transformOrigin: 'center center',
          opacity: actionsGroup.opacity,
        }}
      >
        <div className="pointer-events-auto flex items-end gap-1.5">
          {/* Primary Dual-Mode Button + 360° Aim Stick Ring (KAZ / SALDIR) */}
          <div className="relative flex items-center justify-center">
            <div
              ref={primaryRingRef}
              data-testid="touch-primary-aim-ring"
              aria-hidden="true"
              style={{
                opacity: 0,
                transform: 'translate(-50%, -50%) scale(0.75)',
                transition: 'opacity 90ms ease-out, transform 90ms ease-out',
              }}
              className="pointer-events-none absolute top-1/2 left-1/2 z-0 flex h-[116px] w-[116px] items-center justify-center rounded-full border-2 border-[#facc15]/85 bg-[#2b1506]/45 shadow-[0_0_16px_rgba(250,204,21,0.3)]"
            >
              <span className="absolute top-1.5 font-mono text-[8px] font-bold text-[#fde047]/80">
                ▲
              </span>
              <span className="absolute bottom-1.5 font-mono text-[8px] font-bold text-[#fde047]/80">
                ▼
              </span>
              <span className="absolute left-1.5 font-mono text-[8px] font-bold text-[#fde047]/80">
                ◀
              </span>
              <span className="absolute right-1.5 font-mono text-[8px] font-bold text-[#fde047]/80">
                ▶
              </span>
              <div
                ref={primaryThumbRef}
                data-testid="touch-primary-aim-thumb"
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#fef08a] bg-[#f97316]/90 shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
              >
                <div className="h-2.5 w-2.5 rounded-full bg-[#fef9c3]" />
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-primary-btn"
              aria-label="Saldır veya Kaz (Basılı tut ve 360° sürükle)"
              onPointerDown={(e) => handleAimActionDown('primary', e)}
              onPointerMove={(e) => handleAimActionMove('primary', e)}
              onPointerUp={(e) => handleAimActionEnd('primary', e)}
              onPointerCancel={(e) => handleAimActionEnd('primary', e)}
              className="touch-control-surface touch-btn-primary relative z-10 flex h-13 w-13 cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#f97316] bg-[#361608]/85 text-[#fed7aa] shadow-[0_4px_0_rgba(5,9,18,0.8)] active:scale-95 active:bg-[#54220c]"
            >
              <span className="text-sm leading-none" aria-hidden="true">
                {combat.activeWeaponType ? '⚔' : '⛏'}
              </span>
              <span className="mt-0.5 font-mono text-[8.5px] font-extrabold uppercase">
                {combat.activeWeaponType ? 'Saldır' : 'Kaz'}
              </span>
            </button>
          </div>

          {/* Secondary Dual-Mode Button + 360° Aim Stick Ring (KOY / ÖZEL / BLOK) */}
          <div className="relative flex items-center justify-center">
            <div
              ref={secondaryRingRef}
              data-testid="touch-secondary-aim-ring"
              aria-hidden="true"
              style={{
                opacity: 0,
                transform: 'translate(-50%, -50%) scale(0.75)',
                transition: 'opacity 90ms ease-out, transform 90ms ease-out',
              }}
              className="pointer-events-none absolute top-1/2 left-1/2 z-0 flex h-[112px] w-[112px] items-center justify-center rounded-full border-2 border-[#34d399]/85 bg-[#072636]/45 shadow-[0_0_16px_rgba(56,189,248,0.3)]"
            >
              <span className="absolute top-1.5 font-mono text-[8px] font-bold text-[#6ee7b7]/80">
                ▲
              </span>
              <span className="absolute bottom-1.5 font-mono text-[8px] font-bold text-[#6ee7b7]/80">
                ▼
              </span>
              <span className="absolute left-1.5 font-mono text-[8px] font-bold text-[#6ee7b7]/80">
                ◀
              </span>
              <span className="absolute right-1.5 font-mono text-[8px] font-bold text-[#6ee7b7]/80">
                ▶
              </span>
              <div
                ref={secondaryThumbRef}
                data-testid="touch-secondary-aim-thumb"
                className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#a7f3d0] bg-[#0ea5e9]/90 shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
              >
                <div className="h-2 w-2 rounded-full bg-[#e0f2fe]" />
              </div>
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="touch-secondary-btn"
              aria-label="Özel Saldırı, Blok veya Blok Koy (Basılı tut ve 360° sürükle)"
              onPointerDown={(e) => handleAimActionDown('secondary', e)}
              onPointerMove={(e) => handleAimActionMove('secondary', e)}
              onPointerUp={(e) => handleAimActionEnd('secondary', e)}
              onPointerCancel={(e) => handleAimActionEnd('secondary', e)}
              className="touch-control-surface touch-btn-secondary relative z-10 flex h-12 w-12 cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#38bdf8] bg-[#0a223a]/85 text-[#bae6fd] shadow-[0_4px_0_rgba(5,9,18,0.8)] active:scale-95 active:bg-[#113557]"
            >
              <span className="text-xs leading-none" aria-hidden="true">
                {isShieldEquipped ? '🛡' : combat.activeWeaponType ? '✦' : '🧱'}
              </span>
              <span className="mt-0.5 font-mono text-[8px] font-extrabold uppercase">
                {isShieldEquipped ? 'Blok' : combat.activeWeaponType ? 'Özel' : 'Koy'}
              </span>
            </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-jump-btn"
            aria-label="Zıpla"
            onPointerDown={handleJumpDown}
            onPointerUp={handleJumpUp}
            onPointerCancel={handleJumpUp}
            className="touch-control-surface touch-btn-jump flex h-16 w-16 cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#f2b749] bg-[#185951]/90 text-[#f8fafc] shadow-[0_4px_0_rgba(5,9,18,0.85)] active:scale-95 active:bg-[#22756b]"
          >
            <span className="text-base leading-none font-bold" aria-hidden="true">
              ▲
            </span>
            <span className="mt-0.5 font-mono text-[9.5px] font-extrabold tracking-wider uppercase">
              Zıpla
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
