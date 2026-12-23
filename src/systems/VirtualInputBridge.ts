import type { ActiveInputMode, TouchActionMode } from './touchInputLogic';

const MOVE_THRESHOLD = 0.15;

/**
 * Zero-re-render mutable bridge between React TouchControls (Pointer Events)
 * and the Phaser 60 FPS update loop (PlayerController, PlayerCombat, WorldInteractionSystem).
 */
export class VirtualInputBridge {
  public activeInputMode: ActiveInputMode = 'desktop';
  public touchActionMode: TouchActionMode = 'primary';

  public moveX = 0;
  public moveY = 0;
  public moveLeft = false;
  public moveRight = false;

  public jumpHeld = false;
  public jumpJustPressed = false;
  public dashJustPressed = false;
  public hookJustPressed = false;

  public primaryHeld = false;
  public primaryJustPressed = false;
  public primaryJustReleased = false;

  public secondaryHeld = false;
  public secondaryJustPressed = false;
  public secondaryJustReleased = false;

  public lastTouchWorldX: number | null = null;
  public lastTouchWorldY: number | null = null;
  public lastTouchWorldAtMs = 0;

  private readonly activeUiPointers = new Set<number>();

  public setModes(activeInputMode: ActiveInputMode, touchActionMode: TouchActionMode): void {
    const modeChanged = this.activeInputMode !== activeInputMode;
    this.activeInputMode = activeInputMode;
    this.touchActionMode = touchActionMode;
    if (modeChanged && activeInputMode === 'desktop') {
      this.resetAll();
    }
  }

  public setJoystick(moveX: number, moveY: number): void {
    this.moveX = moveX;
    this.moveY = moveY;
    this.moveLeft = moveX < -MOVE_THRESHOLD;
    this.moveRight = moveX > MOVE_THRESHOLD;
  }

  public resetJoystick(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.moveLeft = false;
    this.moveRight = false;
  }

  public setJump(held: boolean): void {
    if (held && !this.jumpHeld) {
      this.jumpJustPressed = true;
    }
    this.jumpHeld = held;
  }

  public triggerDash(): void {
    this.dashJustPressed = true;
  }

  public triggerHook(): void {
    this.hookJustPressed = true;
  }

  public setPrimary(held: boolean): void {
    if (held && !this.primaryHeld) {
      this.primaryJustPressed = true;
    } else if (!held && this.primaryHeld) {
      this.primaryJustReleased = true;
    }
    this.primaryHeld = held;
  }

  public setSecondary(held: boolean): void {
    if (held && !this.secondaryHeld) {
      this.secondaryJustPressed = true;
    } else if (!held && this.secondaryHeld) {
      this.secondaryJustReleased = true;
    }
    this.secondaryHeld = held;
  }

  public setWorldAim(worldX: number, worldY: number, nowMs: number): void {
    this.lastTouchWorldX = worldX;
    this.lastTouchWorldY = worldY;
    this.lastTouchWorldAtMs = nowMs;
  }

  public getRecentWorldAim(
    nowMs: number,
    maxAgeMs = 4500
  ): { readonly x: number; readonly y: number } | null {
    if (this.lastTouchWorldX === null || this.lastTouchWorldY === null) {
      return null;
    }
    if (nowMs - this.lastTouchWorldAtMs > maxAgeMs) {
      return null;
    }
    return { x: this.lastTouchWorldX, y: this.lastTouchWorldY };
  }

  public registerUiPointer(pointerId: number): void {
    this.activeUiPointers.add(pointerId);
  }

  public unregisterUiPointer(pointerId: number): void {
    this.activeUiPointers.delete(pointerId);
  }

  public isTouchUiPointer(pointerId: number): boolean {
    return this.activeUiPointers.has(pointerId);
  }

  public isTouchUiActive(): boolean {
    return this.activeUiPointers.size > 0;
  }

  public consumeJumpJustPressed(): boolean {
    if (!this.jumpJustPressed) {
      return false;
    }
    this.jumpJustPressed = false;
    return true;
  }

  public consumeDashJustPressed(): boolean {
    if (!this.dashJustPressed) {
      return false;
    }
    this.dashJustPressed = false;
    return true;
  }

  public consumeHookJustPressed(): boolean {
    if (!this.hookJustPressed) {
      return false;
    }
    this.hookJustPressed = false;
    return true;
  }

  public clearFrameEdges(): void {
    this.jumpJustPressed = false;
    this.dashJustPressed = false;
    this.hookJustPressed = false;
    this.primaryJustPressed = false;
    this.primaryJustReleased = false;
    this.secondaryJustPressed = false;
    this.secondaryJustReleased = false;
  }

  public resetAll(): void {
    this.resetJoystick();
    this.jumpHeld = false;
    this.primaryHeld = false;
    this.secondaryHeld = false;
    this.clearFrameEdges();
    this.activeUiPointers.clear();
  }
}

export const virtualInputBridge = new VirtualInputBridge();
