import type { ItemData } from '../data/types';

export type ControlMode = 'auto' | 'desktop' | 'touch';
export type ActiveInputMode = 'desktop' | 'touch';
export type TouchActionMode = 'primary' | 'secondary';

export interface InputEnvironment {
  readonly coarsePointer: boolean;
  readonly maxTouchPoints: number;
  readonly viewportWidth: number;
}

export interface JoystickAxesResult {
  readonly moveX: number;
  readonly moveY: number;
  readonly clampedX: number;
  readonly clampedY: number;
  readonly magnitude: number;
}

export type TouchInspectableItem = Pick<
  ItemData,
  | 'category'
  | 'weaponType'
  | 'toolRole'
  | 'miningPower'
  | 'placeableBlockId'
  | 'placeableWallId'
  | 'seedCropId'
  | 'summonAnimalType'
>;

export const DEFAULT_JOYSTICK_MAX_RADIUS = 48;
export const DEFAULT_JOYSTICK_DEADZONE = 0.2;

export function resolveActiveInputMode(
  controlMode: ControlMode,
  env: InputEnvironment
): ActiveInputMode {
  if (controlMode === 'desktop') {
    return 'desktop';
  }
  if (controlMode === 'touch') {
    return 'touch';
  }
  if (env.coarsePointer) {
    return 'touch';
  }
  if (env.maxTouchPoints > 0 && env.viewportWidth <= 1024) {
    return 'touch';
  }
  return 'desktop';
}

export function computeJoystickAxes(
  originX: number,
  originY: number,
  currentX: number,
  currentY: number,
  maxRadius: number = DEFAULT_JOYSTICK_MAX_RADIUS,
  deadzone: number = DEFAULT_JOYSTICK_DEADZONE
): JoystickAxesResult {
  const safeRadius = Number.isFinite(maxRadius) && maxRadius > 1 ? maxRadius : DEFAULT_JOYSTICK_MAX_RADIUS;
  const safeDeadzone = Number.isFinite(deadzone)
    ? Math.min(0.95, Math.max(0, deadzone))
    : DEFAULT_JOYSTICK_DEADZONE;

  const dx = currentX - originX;
  const dy = currentY - originY;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist <= 0.0001) {
    return {
      moveX: 0,
      moveY: 0,
      clampedX: 0,
      clampedY: 0,
      magnitude: 0,
    };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const clampedDist = Math.min(dist, safeRadius);
  const clampedX = nx * clampedDist;
  const clampedY = ny * clampedDist;
  const rawMagnitude = clampedDist / safeRadius;

  if (rawMagnitude <= safeDeadzone) {
    return {
      moveX: 0,
      moveY: 0,
      clampedX,
      clampedY,
      magnitude: 0,
    };
  }

  const rescaled = Math.min(1, (rawMagnitude - safeDeadzone) / Math.max(0.0001, 1 - safeDeadzone));
  return {
    moveX: nx * rescaled,
    moveY: ny * rescaled,
    clampedX,
    clampedY,
    magnitude: rescaled,
  };
}

export function resolveTouchCanvasAction(
  touchActionMode: TouchActionMode,
  selectedItem: TouchInspectableItem | null | undefined
): 'primary' | 'secondary' {
  if (touchActionMode === 'secondary') {
    return 'secondary';
  }
  if (!selectedItem) {
    return 'primary';
  }
  if (selectedItem.weaponType) {
    return 'primary';
  }
  if (
    (selectedItem.miningPower !== undefined && selectedItem.miningPower > 0) ||
    selectedItem.toolRole === 'axe'
  ) {
    return 'primary';
  }
  if (
    selectedItem.placeableBlockId !== undefined ||
    selectedItem.placeableWallId !== undefined ||
    selectedItem.seedCropId !== undefined ||
    selectedItem.summonAnimalType !== undefined ||
    selectedItem.category === 'consumable' ||
    selectedItem.toolRole === 'hoe' ||
    selectedItem.toolRole === 'watering_can' ||
    selectedItem.toolRole === 'fishing_rod'
  ) {
    return 'secondary';
  }
  return 'primary';
}

export function shouldShowPortraitHint(
  viewportWidth: number,
  viewportHeight: number,
  inputMode: ActiveInputMode
): boolean {
  return inputMode === 'touch' && viewportHeight > viewportWidth && viewportWidth < 768;
}

export type HudDeviceTier = 'phone' | 'tablet' | 'desktop';

export function isCompactHudViewport(viewportWidth: number, viewportHeight: number): boolean {
  return viewportWidth < 900 || viewportHeight < 540;
}

export function resolveHudDeviceTier(
  viewportWidth: number,
  viewportHeight: number,
  isTouchCapable: boolean = false
): HudDeviceTier {
  if (viewportWidth < 900 || viewportHeight < 500) {
    return 'phone';
  }
  if (viewportWidth <= 1280 || isTouchCapable) {
    return 'tablet';
  }
  return 'desktop';
}
