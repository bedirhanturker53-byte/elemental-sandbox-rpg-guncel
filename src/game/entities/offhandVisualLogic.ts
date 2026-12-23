export interface OffhandTorchTransform {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly rotationRad: number;
  readonly flameTipOffsetX: number;
  readonly flameTipOffsetY: number;
  readonly depth: number;
}

export const OFFHAND_TORCH_FRONT_DEPTH = 20.6;

/**
 * Resolves the pixel-aligned front-side empty hand transform for an equipped off-hand light source.
 * When facing right (+1), the torch sits in front-right (+offsetX) tilted forward (+14 deg);
 * when facing left (-1), it mirrors symmetrically to front-left (-offsetX) tilted forward (-14 deg).
 * Rendered in front of the player body/cape (depth 20.6 > player sprite depth 20) and behind the main weapon (21).
 */
export function resolveOffhandTorchPosition(
  facingDir: -1 | 1,
  isMounted: boolean = false,
  bobPx: number = 0
): OffhandTorchTransform {
  const forwardDist = isMounted ? 8 : 9;
  const baseOffsetY = isMounted ? -18 : -17;
  const tiltRad = 0.28; // ~16 deg natural forward-upward hold (within 12-18 deg)
  return {
    offsetX: facingDir * forwardDist,
    offsetY: baseOffsetY + bobPx,
    rotationRad: facingDir * tiltRad,
    flameTipOffsetX: facingDir * 2.5,
    flameTipOffsetY: -7.2,
    depth: OFFHAND_TORCH_FRONT_DEPTH,
  };
}
