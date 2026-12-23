import type {
  CompanionHudSummary,
  EquipmentState,
  InventorySlot,
  ItemData,
  MountId,
  PetId,
  Rarity,
} from '../data/types';

const TILE_SIZE = 16;

export interface PetProfile {
  readonly id: PetId;
  readonly name: string;
  readonly rarity: Rarity;
  readonly lightRadiusTiles: number;
  readonly lightIntensity: number;
  readonly lightColorHex: string;
  readonly lightColorNumber: number;
  readonly fireResistanceBonus: number;
  readonly manaRegenBonusPct: number;
  readonly magnetRadiusBonusPct: number;
  readonly oreSenseRadiusTiles: number;
  readonly hpRegenPerSec: number;
  readonly passiveLabel: string;
  readonly followOffsetX: number;
  readonly followOffsetY: number;
  readonly bobAmplitudePx: number;
  readonly bobSpeedRad: number;
}

export interface MountProfile {
  readonly id: MountId;
  readonly name: string;
  readonly rarity: Rarity;
  readonly speedMultiplier: number;
  readonly jumpMultiplier: number;
  readonly fallDamageMultiplier: number;
  readonly lavaDamageMultiplier: number;
  readonly iceTraction: boolean;
  readonly chargeKnockback: number;
  readonly chargeDamage: number;
  readonly flightFuelMaxSec: number;
  readonly flightFuelRegenPerSec: number;
  readonly flightLiftAccel: number;
  readonly flightMaxAscentSpeed: number;
  readonly glideMaxFallSpeed: number;
  readonly saddleOffsetX: number;
  readonly saddleOffsetY: number;
  readonly accentColorHex: string;
  readonly accentColorNumber: number;
  readonly traitSummary: string;
}

export interface EffectiveCompanionBonuses {
  readonly activePet: PetProfile | null;
  readonly activeMount: MountProfile | null;
  readonly isMounted: boolean;
  readonly lightRadiusTiles: number;
  readonly lightIntensity: number;
  readonly lightColorHex: string | null;
  readonly lightColorNumber: number | null;
  readonly fireResistanceBonus: number;
  readonly manaRegenBonusPct: number;
  readonly magnetRadiusBonusPct: number;
  readonly oreSenseRadiusTiles: number;
  readonly hpRegenPerSec: number;
  readonly moveSpeedMultiplier: number;
  readonly jumpVelocityMultiplier: number;
  readonly fallDamageMultiplier: number;
  readonly lavaDamageMultiplier: number;
  readonly iceTraction: boolean;
  readonly chargeKnockback: number;
  readonly chargeDamage: number;
  readonly flightFuelMaxSec: number;
  readonly flightFuelRegenPerSec: number;
  readonly saddleOffsetX: number;
  readonly saddleOffsetY: number;
}

export const PET_FOLLOW_TELEPORT_DISTANCE_PX = 420;
export const PET_FOLLOW_SPRING_STIFFNESS = 6.8;
export const MOUNT_REQUIRED_HEADROOM_PX = 54;

export const PET_PROFILES: Readonly<Record<PetId, PetProfile>> = Object.freeze({
  pet_ember_wisp: Object.freeze({
    id: 'pet_ember_wisp',
    name: 'Kor Ruhu',
    rarity: 'rare',
    lightRadiusTiles: 7,
    lightIntensity: 12.5,
    lightColorHex: '#ff9248',
    lightColorNumber: 0xff9248,
    fireResistanceBonus: 0.1,
    manaRegenBonusPct: 0,
    magnetRadiusBonusPct: 0,
    oreSenseRadiusTiles: 0,
    hpRegenPerSec: 0,
    passiveLabel: '+%10 Ateş Direnci',
    followOffsetX: -24,
    followOffsetY: -26,
    bobAmplitudePx: 4.5,
    bobSpeedRad: 3.4,
  }),
  pet_frost_sprite: Object.freeze({
    id: 'pet_frost_sprite',
    name: 'Ayaz Perisi',
    rarity: 'rare',
    lightRadiusTiles: 7,
    lightIntensity: 12.2,
    lightColorHex: '#7ce8ff',
    lightColorNumber: 0x7ce8ff,
    fireResistanceBonus: 0,
    manaRegenBonusPct: 0.12,
    magnetRadiusBonusPct: 0,
    oreSenseRadiusTiles: 0,
    hpRegenPerSec: 0,
    passiveLabel: '+%12 Mana Yenileme',
    followOffsetX: -24,
    followOffsetY: -28,
    bobAmplitudePx: 5.0,
    bobSpeedRad: 3.1,
  }),
  pet_forest_owl: Object.freeze({
    id: 'pet_forest_owl',
    name: 'Orman Baykuşu',
    rarity: 'uncommon',
    lightRadiusTiles: 6,
    lightIntensity: 11.4,
    lightColorHex: '#ffd97d',
    lightColorNumber: 0xffd97d,
    fireResistanceBonus: 0,
    manaRegenBonusPct: 0,
    magnetRadiusBonusPct: 0.18,
    oreSenseRadiusTiles: 0,
    hpRegenPerSec: 0,
    passiveLabel: '+%18 Eşya Toplama Menzili',
    followOffsetX: -26,
    followOffsetY: -30,
    bobAmplitudePx: 3.8,
    bobSpeedRad: 2.8,
  }),
  pet_crystal_beetle: Object.freeze({
    id: 'pet_crystal_beetle',
    name: 'Kristal Böceği',
    rarity: 'epic',
    lightRadiusTiles: 8.5,
    lightIntensity: 13.4,
    lightColorHex: '#d49bff',
    lightColorNumber: 0xd49bff,
    fireResistanceBonus: 0,
    manaRegenBonusPct: 0,
    magnetRadiusBonusPct: 0,
    oreSenseRadiusTiles: 7,
    hpRegenPerSec: 0,
    passiveLabel: '7 Karo Cevher & Sandık Hissi',
    followOffsetX: -24,
    followOffsetY: -22,
    bobAmplitudePx: 3.4,
    bobSpeedRad: 4.0,
  }),
  pet_ancient_lantern: Object.freeze({
    id: 'pet_ancient_lantern',
    name: 'Kadim Fener Ruhu',
    rarity: 'legendary',
    lightRadiusTiles: 10,
    lightIntensity: 14.5,
    lightColorHex: '#fff0a6',
    lightColorNumber: 0xfff0a6,
    fireResistanceBonus: 0,
    manaRegenBonusPct: 0,
    magnetRadiusBonusPct: 0,
    oreSenseRadiusTiles: 0,
    hpRegenPerSec: 1.0,
    passiveLabel: '+1.0 Can/sn Yenilenme',
    followOffsetX: -25,
    followOffsetY: -31,
    bobAmplitudePx: 4.2,
    bobSpeedRad: 2.5,
  }),
});

export const MOUNT_PROFILES: Readonly<Record<MountId, MountProfile>> = Object.freeze({
  mount_forest_stag: Object.freeze({
    id: 'mount_forest_stag',
    name: 'Rüzgâr Geyiği',
    rarity: 'rare',
    speedMultiplier: 1.45,
    jumpMultiplier: 1.22,
    fallDamageMultiplier: 0.5,
    lavaDamageMultiplier: 1.0,
    iceTraction: false,
    chargeKnockback: 0,
    chargeDamage: 0,
    flightFuelMaxSec: 0,
    flightFuelRegenPerSec: 0,
    flightLiftAccel: 0,
    flightMaxAscentSpeed: 0,
    glideMaxFallSpeed: 0,
    saddleOffsetX: -3,
    saddleOffsetY: 10,
    accentColorHex: '#86efac',
    accentColorNumber: 0x86efac,
    traitSummary: 'Hız 1.45× · Zıplama 1.22× · Düşme Hasarı -%50',
  }),
  mount_ember_hound: Object.freeze({
    id: 'mount_ember_hound',
    name: 'Volkan Tazısı',
    rarity: 'epic',
    speedMultiplier: 1.58,
    jumpMultiplier: 1.16,
    fallDamageMultiplier: 0.6,
    lavaDamageMultiplier: 0.25,
    iceTraction: false,
    chargeKnockback: 0,
    chargeDamage: 0,
    flightFuelMaxSec: 0,
    flightFuelRegenPerSec: 0,
    flightLiftAccel: 0,
    flightMaxAscentSpeed: 0,
    glideMaxFallSpeed: 0,
    saddleOffsetX: -3,
    saddleOffsetY: 9,
    accentColorHex: '#fb923c',
    accentColorNumber: 0xfb923c,
    traitSummary: 'Hız 1.58× · Lav/Yanma Hasarı -%75 · Alev İzi',
  }),
  mount_frost_wolf: Object.freeze({
    id: 'mount_frost_wolf',
    name: 'Buzul Kurdu',
    rarity: 'epic',
    speedMultiplier: 1.55,
    jumpMultiplier: 1.28,
    fallDamageMultiplier: 0.5,
    lavaDamageMultiplier: 1.0,
    iceTraction: true,
    chargeKnockback: 185,
    chargeDamage: 12,
    flightFuelMaxSec: 0,
    flightFuelRegenPerSec: 0,
    flightLiftAccel: 0,
    flightMaxAscentSpeed: 0,
    glideMaxFallSpeed: 0,
    saddleOffsetX: -3,
    saddleOffsetY: 9,
    accentColorHex: '#7dd3fc',
    accentColorNumber: 0x7dd3fc,
    traitSummary: 'Hız 1.55× · Buzda Tam Tutunma · Önden İtme Hücumu',
  }),
  mount_cloud_glider: Object.freeze({
    id: 'mount_cloud_glider',
    name: 'Bulut Süzücüsü',
    rarity: 'legendary',
    speedMultiplier: 1.42,
    jumpMultiplier: 1.18,
    fallDamageMultiplier: 0,
    lavaDamageMultiplier: 1.0,
    iceTraction: false,
    chargeKnockback: 0,
    chargeDamage: 0,
    flightFuelMaxSec: 2.4,
    flightFuelRegenPerSec: 1.8,
    flightLiftAccel: 920,
    flightMaxAscentSpeed: 195,
    glideMaxFallSpeed: 72,
    saddleOffsetX: -2,
    saddleOffsetY: 9,
    accentColorHex: '#e0f2fe',
    accentColorNumber: 0xe0f2fe,
    traitSummary: '2.4sn Süzülme/Uçuş Yakıtı · %100 Düşme Hasarı Bağışıklığı',
  }),
});

/**
 * Returns the exact vertical stride/hover bob in pixels for a mount animation frame
 * so the seated hero moves in 1px lockstep with the mount's saddle.
 */
export function resolveMountFrameBobPx(mountId: MountId, frame: number): number {
  const safeFrame = ((frame % 4) + 4) % 4;
  if (mountId === 'mount_cloud_glider') {
    return safeFrame === 1 ? -1 : safeFrame === 3 ? 1 : 0;
  }
  return safeFrame === 1 || safeFrame === 3 ? -1 : 0;
}

export const ALL_PET_IDS: readonly PetId[] = Object.freeze([
  'pet_ember_wisp',
  'pet_frost_sprite',
  'pet_forest_owl',
  'pet_crystal_beetle',
  'pet_ancient_lantern',
]);

export const ALL_MOUNT_IDS: readonly MountId[] = Object.freeze([
  'mount_forest_stag',
  'mount_ember_hound',
  'mount_frost_wolf',
  'mount_cloud_glider',
]);

export function isPetId(id: string | null | undefined): id is PetId {
  return typeof id === 'string' && id in PET_PROFILES;
}

export function isMountId(id: string | null | undefined): id is MountId {
  return typeof id === 'string' && id in MOUNT_PROFILES;
}

export function getPetProfile(itemId: string | null | undefined): PetProfile | null {
  if (!isPetId(itemId)) {
    return null;
  }
  return PET_PROFILES[itemId];
}

export function getMountProfile(itemId: string | null | undefined): MountProfile | null {
  if (!isMountId(itemId)) {
    return null;
  }
  return MOUNT_PROFILES[itemId];
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

/**
 * Pure spring-damped pet follow step with vertical sine bobbing and soft-teleport guard (>420 px).
 */
export function stepPetFollowPosition(
  petPos: Point2D,
  targetPos: Point2D,
  dt: number,
  elapsedSec: number,
  bobAmplitudePx: number = 4.2,
  bobSpeedRad: number = 3.0
): Point2D {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  const bobY = Math.sin(elapsedSec * bobSpeedRad) * bobAmplitudePx;
  const desiredX = targetPos.x;
  const desiredY = targetPos.y + bobY;

  const dx = desiredX - petPos.x;
  const dy = desiredY - petPos.y;
  const distSq = dx * dx + dy * dy;

  if (distSq > PET_FOLLOW_TELEPORT_DISTANCE_PX * PET_FOLLOW_TELEPORT_DISTANCE_PX) {
    return {
      x: desiredX,
      y: desiredY,
    };
  }

  const alpha = 1 - Math.exp(-PET_FOLLOW_SPRING_STIFFNESS * safeDt);
  return {
    x: petPos.x + dx * alpha,
    y: petPos.y + dy * alpha,
  };
}

export interface TileWorldReader {
  readonly width: number;
  readonly height: number;
  getFg(x: number, y: number): number;
}

export interface PlayerHitboxRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface MountActivationCheck {
  readonly allowed: boolean;
  readonly reason: 'ok' | 'insufficient_headroom';
}

/**
 * Checks whether the player has enough vertical headroom (~3.4 tiles / 54 px from feet)
 * so summoning a mount in tight 2-block ceilings does not clip into solid terrain.
 */
export function canActivateMount(
  world: TileWorldReader,
  playerRect: PlayerHitboxRect,
  getBlockDef: (
    blockId: number
  ) => { readonly solid: boolean; readonly isPlatform?: boolean; readonly platform?: boolean } | undefined,
  requiredHeightPx: number = MOUNT_REQUIRED_HEADROOM_PX
): MountActivationCheck {
  const checkTop = playerRect.bottom - requiredHeightPx;
  const checkBottom = playerRect.bottom - 1;
  const leftTile = Math.floor((playerRect.left + 1) / TILE_SIZE);
  const rightTile = Math.floor((playerRect.right - 1) / TILE_SIZE);
  const topTile = Math.floor(checkTop / TILE_SIZE);
  const bottomTile = Math.floor(checkBottom / TILE_SIZE);

  for (let ty = topTile; ty <= bottomTile; ty += 1) {
    if (ty < 0 || ty >= world.height) {
      return { allowed: false, reason: 'insufficient_headroom' };
    }
    for (let tx = leftTile; tx <= rightTile; tx += 1) {
      if (tx < 0 || tx >= world.width) {
        return { allowed: false, reason: 'insufficient_headroom' };
      }
      const blockId = world.getFg(tx, ty);
      if (blockId === 0) {
        continue;
      }
      const def = getBlockDef(blockId);
      const isPlatformBlock = Boolean(def?.isPlatform || def?.platform);
      if (def && def.solid && !isPlatformBlock) {
        return { allowed: false, reason: 'insufficient_headroom' };
      }
    }
  }

  return { allowed: true, reason: 'ok' };
}

export interface FlightFuelStepResult {
  readonly fuelSec: number;
  readonly thrustActive: boolean;
  readonly glideActive: boolean;
}

/**
 * Pure flight fuel step for Cloud Glider (2.4s tank, 1.8s/s ground refill, slow parachute glide when empty).
 */
export function stepMountFlightFuel(
  fuelSec: number,
  maxFuelSec: number,
  regenPerSec: number,
  isThrusting: boolean,
  onGround: boolean,
  dt: number
): FlightFuelStepResult {
  const safeMax = Math.max(0, maxFuelSec);
  if (safeMax <= 0) {
    return { fuelSec: 0, thrustActive: false, glideActive: false };
  }
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let nextFuel = Math.max(0, Math.min(safeMax, fuelSec));

  if (onGround) {
    nextFuel = Math.min(safeMax, nextFuel + Math.max(0, regenPerSec) * safeDt);
    return {
      fuelSec: Number(nextFuel.toFixed(4)),
      thrustActive: false,
      glideActive: false,
    };
  }

  if (isThrusting && nextFuel > 0) {
    nextFuel = Math.max(0, nextFuel - safeDt);
    return {
      fuelSec: Number(nextFuel.toFixed(4)),
      thrustActive: true,
      glideActive: false,
    };
  }

  return {
    fuelSec: Number(nextFuel.toFixed(4)),
    thrustActive: false,
    glideActive: isThrusting && nextFuel <= 0,
  };
}

/**
 * Resolves all active companion & mount passive/movement bonuses cleanly without double-counting.
 */
export function resolveEffectiveCompanionBonuses(
  petSlot: InventorySlot | null | undefined,
  mountSlot: InventorySlot | null | undefined,
  isMounted: boolean,
  getItemDef?: (itemId: string) => ItemData | undefined
): EffectiveCompanionBonuses {
  const petItemDef = petSlot && getItemDef ? getItemDef(petSlot.itemId) : undefined;
  const validPetId =
    petSlot && (!getItemDef || petItemDef?.armorSlot === 'pet') ? petSlot.itemId : null;
  const activePet = getPetProfile(validPetId);

  const mountItemDef = mountSlot && getItemDef ? getItemDef(mountSlot.itemId) : undefined;
  const validMountId =
    mountSlot && (!getItemDef || mountItemDef?.armorSlot === 'mount') ? mountSlot.itemId : null;
  const activeMount = getMountProfile(validMountId);
  const mountedNow = Boolean(isMounted && activeMount);

  return {
    activePet,
    activeMount,
    isMounted: mountedNow,
    lightRadiusTiles: activePet ? activePet.lightRadiusTiles : 0,
    lightIntensity: activePet ? activePet.lightIntensity : 0,
    lightColorHex: activePet ? activePet.lightColorHex : null,
    lightColorNumber: activePet ? activePet.lightColorNumber : null,
    fireResistanceBonus: activePet ? activePet.fireResistanceBonus : 0,
    manaRegenBonusPct: activePet ? activePet.manaRegenBonusPct : 0,
    magnetRadiusBonusPct: activePet ? activePet.magnetRadiusBonusPct : 0,
    oreSenseRadiusTiles: activePet ? activePet.oreSenseRadiusTiles : 0,
    hpRegenPerSec: activePet ? activePet.hpRegenPerSec : 0,
    moveSpeedMultiplier: mountedNow && activeMount ? activeMount.speedMultiplier : 1,
    jumpVelocityMultiplier: mountedNow && activeMount ? activeMount.jumpMultiplier : 1,
    fallDamageMultiplier: mountedNow && activeMount ? activeMount.fallDamageMultiplier : 1,
    lavaDamageMultiplier: mountedNow && activeMount ? activeMount.lavaDamageMultiplier : 1,
    iceTraction: mountedNow && activeMount ? activeMount.iceTraction : false,
    chargeKnockback: mountedNow && activeMount ? activeMount.chargeKnockback : 0,
    chargeDamage: mountedNow && activeMount ? activeMount.chargeDamage : 0,
    flightFuelMaxSec: mountedNow && activeMount ? activeMount.flightFuelMaxSec : 0,
    flightFuelRegenPerSec: mountedNow && activeMount ? activeMount.flightFuelRegenPerSec : 0,
    saddleOffsetX: mountedNow && activeMount ? activeMount.saddleOffsetX : 0,
    saddleOffsetY: mountedNow && activeMount ? activeMount.saddleOffsetY : 0,
  };
}

/**
 * Combines Miner's Goggles (accessory) and Crystal Beetle (pet) ore-sense radius via Math.max
 * so the two sources NEVER double-count.
 */
export function resolveCombinedOreSenseRadius(
  accessoryOreSenseRadiusTiles: number,
  petOreSenseRadiusTiles: number
): number {
  return Math.max(
    Math.max(0, accessoryOreSenseRadiusTiles),
    Math.max(0, petOreSenseRadiusTiles)
  );
}

export function createEmptyCompanionHudSummary(): CompanionHudSummary {
  return {
    petItemId: null,
    petName: null,
    petLightRadiusTiles: 0,
    petAccentHex: null,
    mountItemId: null,
    mountName: null,
    isMounted: false,
    flightFuelSec: 0,
    flightFuelMaxSec: 0,
  };
}

export function buildCompanionHudSummary(
  equipment: EquipmentState,
  isMounted: boolean,
  flightFuelSec: number
): CompanionHudSummary {
  const pet = getPetProfile(equipment.pet?.itemId ?? null);
  const mount = getMountProfile(equipment.mount?.itemId ?? null);
  const mountedNow = Boolean(isMounted && mount);
  const maxFuel = mount ? mount.flightFuelMaxSec : 0;
  return {
    petItemId: pet ? pet.id : null,
    petName: pet ? pet.name : null,
    petLightRadiusTiles: pet ? pet.lightRadiusTiles : 0,
    petAccentHex: pet ? pet.lightColorHex : null,
    mountItemId: mount ? mount.id : null,
    mountName: mount ? mount.name : null,
    isMounted: mountedNow,
    flightFuelSec: maxFuel > 0 ? Number(Math.max(0, Math.min(maxFuel, flightFuelSec)).toFixed(2)) : 0,
    flightFuelMaxSec: maxFuel,
  };
}

export function getPetTooltipLines(itemId: string): readonly string[] {
  const pet = getPetProfile(itemId);
  if (!pet) {
    return [];
  }
  return [
    `Dinamik Işık Yarıçapı: ${pet.lightRadiusTiles} karo`,
    `Pasif Aura: ${pet.passiveLabel}`,
    'Yoldaş yuvasına takıldığında mağaraları otomatik aydınlatır.',
  ];
}

export function getMountTooltipLines(itemId: string): readonly string[] {
  const mount = getMountProfile(itemId);
  if (!mount) {
    return [];
  }
  const lines: string[] = [
    `Hareket Hızı: ${mount.speedMultiplier.toFixed(2)}× · Zıplama: ${mount.jumpMultiplier.toFixed(2)}×`,
  ];
  if (mount.fallDamageMultiplier === 0) {
    lines.push('Düşme Hasarı: %100 Bağışıklık');
  } else if (mount.fallDamageMultiplier < 1) {
    lines.push(`Düşme Hasarı: -%${Math.round((1 - mount.fallDamageMultiplier) * 100)}`);
  }
  if (mount.lavaDamageMultiplier < 1) {
    lines.push(`Lav & Yanma Hasarı: -%${Math.round((1 - mount.lavaDamageMultiplier) * 100)}`);
  }
  if (mount.iceTraction) {
    lines.push('Buzda Tam Tutunma & Koşarken Önden İtme Hücumu');
  }
  if (mount.flightFuelMaxSec > 0) {
    lines.push(
      `Uçuş / Süzülme Yakıtı: ${mount.flightFuelMaxSec.toFixed(1)} sn (Yerde ${mount.flightFuelRegenPerSec.toFixed(1)} sn/sn dolar)`
    );
  }
  lines.push('V tuşuyla çağır / in');
  return lines;
}
