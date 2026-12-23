import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus, type TouchActionMode } from '../core/EventBus';
import { settingsManager } from '../core/SettingsManager';
import { getSpellById } from '../data/SpellRegistry';
import type { CombatStateSnapshot } from '../data/types';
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
  readonly combat: CombatStateSnapshot;
  readonly hasGrapplingHook?: boolean;
  readonly hasEquippedMount?: boolean;
  readonly isMounted?: boolean;
}

const PHONE_TOUCH_INSETS = Object.freeze({ top: 10, right: 10, bottom: 12, left: 10 });
const TABLET_TOUCH_INSETS = Object.freeze({ top: 12, right: 14, bottom: 24, left: 14 });

function clampEffectiveScale(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.round(Math.min(1.5, Math.max(0.55, value)) * 100) / 100;
}

export function TouchControls({
  visible,
  touchControlScale,
  hudScale = 1,
  touchLayout = DEFAULT_TOUCH_LAYOUT,
  viewportWidth = 1024,
  viewportHeight = 600,
  touchActionMode,
  smartCursorEnabled = false,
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
  const primaryPointerIdRef = useRef<number | null>(null);
  const secondaryPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) {
      joystickPointerIdRef.current = null;
      jumpPointerIdRef.current = null;
      primaryPointerIdRef.current = null;
      secondaryPointerIdRef.current = null;
      if (joystickThumbRef.current) {
        joystickThumbRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
      }
      virtualInputBridge.resetAll();
    }
    return () => {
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

  const updateThumbVisual = (dx: number, dy: number, active: boolean) => {
    const thumb = joystickThumbRef.current;
    if (!thumb) {
      return;
    }
    thumb.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
    thumb.style.borderColor = active ? '#f2b749' : '#6482ad';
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

  const handlePrimaryDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    primaryPointerIdRef.current = event.pointerId;
    virtualInputBridge.registerUiPointer(event.pointerId);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    virtualInputBridge.setPrimary(true);
  };

  const handlePrimaryUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== primaryPointerIdRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    primaryPointerIdRef.current = null;
    virtualInputBridge.unregisterUiPointer(event.pointerId);
    virtualInputBridge.setPrimary(false);
  };

  const handleSecondaryDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    secondaryPointerIdRef.current = event.pointerId;
    virtualInputBridge.registerUiPointer(event.pointerId);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    virtualInputBridge.setSecondary(true);
  };

  const handleSecondaryUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== secondaryPointerIdRef.current) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    secondaryPointerIdRef.current = null;
    virtualInputBridge.unregisterUiPointer(event.pointerId);
    virtualInputBridge.setSecondary(false);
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

      {/* Group 3: Mode / Utility Strip (Serbest, Kaz/Saldır, Binek, Kanca, ATIL) */}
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

      {/* Group 4: Primary Action Cluster (Saldır/Kaz, Özel/Koy, Zıpla) */}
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
          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-primary-btn"
            aria-label="Saldır veya Kaz"
            onPointerDown={handlePrimaryDown}
            onPointerUp={handlePrimaryUp}
            onPointerCancel={handlePrimaryUp}
            className="touch-control-surface touch-btn-primary flex h-13 w-13 cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#f97316] bg-[#361608]/85 text-[#fed7aa] shadow-[0_4px_0_rgba(5,9,18,0.8)] active:scale-95 active:bg-[#54220c]"
          >
            <span className="text-sm leading-none" aria-hidden="true">
              {combat.activeWeaponType ? '⚔' : '⛏'}
            </span>
            <span className="mt-0.5 font-mono text-[8.5px] font-extrabold uppercase">
              {combat.activeWeaponType ? 'Saldır' : 'Kaz'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="touch-secondary-btn"
            aria-label="Özel Saldırı, Blok veya Blok Koy"
            onPointerDown={handleSecondaryDown}
            onPointerUp={handleSecondaryUp}
            onPointerCancel={handleSecondaryUp}
            className="touch-control-surface touch-btn-secondary flex h-12 w-12 cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#38bdf8] bg-[#0a223a]/85 text-[#bae6fd] shadow-[0_4px_0_rgba(5,9,18,0.8)] active:scale-95 active:bg-[#113557]"
          >
            <span className="text-xs leading-none" aria-hidden="true">
              {isShieldEquipped ? '🛡' : combat.activeWeaponType ? '✦' : '🧱'}
            </span>
            <span className="mt-0.5 font-mono text-[8px] font-extrabold uppercase">
              {isShieldEquipped ? 'Blok' : combat.activeWeaponType ? 'Özel' : 'Koy'}
            </span>
          </button>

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
