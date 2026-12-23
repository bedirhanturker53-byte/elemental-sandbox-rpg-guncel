import type {
  BiomeId,
  FishingPhase,
  FishingStateSnapshot,
  WeatherType,
  WorldEventId,
  WorldLayer,
} from '../data/types';
import { TILE_SIZE } from '../game/entities/playerPhysics';
import type { WorldData } from '../world/WorldData';
import {
  FISHING_BITE_WINDOW_MS,
  FISHING_CANCEL_DISTANCE_TILES,
  FISHING_CAST_RANGE_TILES,
  MIN_FISHING_WATER_POOL_TILES,
  getFishingWaitDurationMs,
  rollFishingCatch,
  scanWaterPool,
  type FishingCatchResult,
} from './fishingLogic';

export interface FishingCastResult {
  readonly ok: boolean;
  readonly consumedBait: boolean;
  readonly poolSize: number;
  readonly reason?: string;
}

export type FishingTickEvent =
  | null
  | 'bite_started'
  | 'bite_missed'
  | 'cancelled_far'
  | 'cancelled_unequipped';

export interface FishingTickResult {
  readonly changed: boolean;
  readonly event: FishingTickEvent;
}

export type FishingReelResult =
  | { readonly outcome: 'idle' }
  | { readonly outcome: 'early' }
  | { readonly outcome: 'caught'; readonly catchResult: FishingCatchResult };

export interface FishingRenderState {
  readonly active: boolean;
  readonly phase: FishingPhase;
  readonly bobberX: number;
  readonly bobberY: number;
  readonly bobberTileX: number;
  readonly bobberTileY: number;
  readonly usingBait: boolean;
  readonly biteProgress: number;
}

export class FishingSystem {
  private phase: FishingPhase = 'idle';
  private bobberTileX = 0;
  private bobberTileY = 0;
  private bobberX = 0;
  private bobberY = 0;
  private rodPower = 1;
  private usingBait = false;
  private poolSize = 0;
  private waitRemainingMs = 0;
  private biteRemainingMs = 0;
  private biteTotalMs = FISHING_BITE_WINDOW_MS;
  private message: string | null = null;

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  public getPhase(): FishingPhase {
    return this.phase;
  }

  public getBobberTile(): { readonly x: number; readonly y: number } {
    return { x: this.bobberTileX, y: this.bobberTileY };
  }

  public startCast(
    world: WorldData,
    playerTileX: number,
    playerTileY: number,
    targetTileX: number,
    targetTileY: number,
    rodPower: number,
    hasBait: boolean,
    fishingMasteryLevel: number,
    randomFn: () => number = Math.random,
    waitSpeedBonusRatio: number = 0
  ): FishingCastResult {
    const dx = targetTileX - playerTileX;
    const dy = targetTileY - playerTileY;
    const dist = Math.hypot(dx, dy);
    if (dist > FISHING_CAST_RANGE_TILES) {
      return {
        ok: false,
        consumedBait: false,
        poolSize: 0,
        reason: `Su çok uzak (en fazla ${FISHING_CAST_RANGE_TILES} blok mesafeye olta atılabilir).`,
      };
    }

    const scan = scanWaterPool(world, targetTileX, targetTileY);
    if (!scan.isWaterTile) {
      return {
        ok: false,
        consumedBait: false,
        poolSize: 0,
        reason: 'Olta atmak için suya sol veya sağ tıkla.',
      };
    }

    if (!scan.valid) {
      return {
        ok: false,
        consumedBait: false,
        poolSize: scan.poolSize,
        reason: `Su havuzu çok küçük (${scan.poolSize}/${MIN_FISHING_WATER_POOL_TILES} su bloğu gerekli).`,
      };
    }

    this.phase = 'waiting';
    this.bobberTileX = targetTileX;
    this.bobberTileY = targetTileY;
    this.bobberX = targetTileX * TILE_SIZE + TILE_SIZE * 0.5;
    this.bobberY = targetTileY * TILE_SIZE + 4;
    this.rodPower = Math.max(1, Math.floor(rodPower));
    this.usingBait = hasBait;
    this.poolSize = scan.poolSize;
    this.waitRemainingMs = getFishingWaitDurationMs(
      this.rodPower,
      this.usingBait,
      fishingMasteryLevel,
      randomFn,
      waitSpeedBonusRatio
    );
    this.biteRemainingMs = 0;
    this.biteTotalMs = FISHING_BITE_WINDOW_MS;
    this.message = hasBait
      ? `Şamandıra suda (${scan.poolSize} blok · Yemli)...`
      : `Şamandıra suda (${scan.poolSize} blok)...`;

    return {
      ok: true,
      consumedBait: hasBait,
      poolSize: scan.poolSize,
    };
  }

  public update(
    dtMs: number,
    playerTileX: number,
    playerTileY: number,
    holdingFishingRod: boolean
  ): FishingTickResult {
    if (this.phase === 'idle') {
      return { changed: false, event: null };
    }

    if (!holdingFishingRod) {
      this.cancel();
      return { changed: true, event: 'cancelled_unequipped' };
    }

    const dist = Math.hypot(this.bobberTileX - playerTileX, this.bobberTileY - playerTileY);
    if (dist > FISHING_CANCEL_DISTANCE_TILES) {
      this.cancel();
      return { changed: true, event: 'cancelled_far' };
    }

    const safeDt = Math.max(0, dtMs);

    if (this.phase === 'waiting') {
      this.waitRemainingMs -= safeDt;
      if (this.waitRemainingMs <= 0) {
        this.phase = 'bite';
        this.biteTotalMs = FISHING_BITE_WINDOW_MS;
        this.biteRemainingMs = FISHING_BITE_WINDOW_MS;
        this.message = 'BALIK VURDU! Çekmek için tıkla!';
        return { changed: true, event: 'bite_started' };
      }
      return { changed: false, event: null };
    }

    // phase === 'bite'
    this.biteRemainingMs -= safeDt;
    if (this.biteRemainingMs <= 0) {
      this.cancel();
      return { changed: true, event: 'bite_missed' };
    }

    return { changed: false, event: null };
  }

  public reelIn(
    context: {
      readonly biomeId: BiomeId;
      readonly layer: WorldLayer;
      readonly isNight: boolean;
      readonly activeWorldEventId: WorldEventId | null;
      readonly weatherType?: WeatherType;
      readonly fishingMasteryLevel: number;
      readonly fishingLuckBonus?: number;
    },
    randomFn: () => number = Math.random
  ): FishingReelResult {
    if (this.phase === 'idle') {
      return { outcome: 'idle' };
    }

    if (this.phase === 'waiting') {
      this.cancel();
      return { outcome: 'early' };
    }

    // phase === 'bite'
    const catchResult = rollFishingCatch(
      {
        biomeId: context.biomeId,
        layer: context.layer,
        isNight: context.isNight,
        activeWorldEventId: context.activeWorldEventId,
        weatherType: context.weatherType,
        rodPower: this.rodPower,
        usingBait: this.usingBait,
        poolSize: this.poolSize,
        fishingMasteryLevel: context.fishingMasteryLevel,
        fishingLuckBonus: context.fishingLuckBonus,
      },
      randomFn
    );

    this.cancel();
    return {
      outcome: 'caught',
      catchResult,
    };
  }

  public forceBiteForTesting(): boolean {
    if (this.phase === 'idle') {
      return false;
    }
    this.phase = 'bite';
    this.waitRemainingMs = 0;
    this.biteTotalMs = 6000;
    this.biteRemainingMs = 6000;
    this.message = 'BALIK VURDU! Çekmek için tıkla!';
    return true;
  }

  public cancel(): void {
    this.phase = 'idle';
    this.waitRemainingMs = 0;
    this.biteRemainingMs = 0;
    this.usingBait = false;
    this.poolSize = 0;
    this.rodPower = 0;
    this.message = null;
  }

  public getSnapshot(): FishingStateSnapshot {
    return {
      phase: this.phase,
      usingBait: this.usingBait,
      poolSize: this.poolSize,
      rodPower: this.rodPower,
      message: this.message,
    };
  }

  public getRenderState(): FishingRenderState {
    const biteProgress =
      this.phase === 'bite' && this.biteTotalMs > 0
        ? Math.max(0, Math.min(1, this.biteRemainingMs / this.biteTotalMs))
        : 0;

    return {
      active: this.phase !== 'idle',
      phase: this.phase,
      bobberX: this.bobberX,
      bobberY: this.bobberY,
      bobberTileX: this.bobberTileX,
      bobberTileY: this.bobberTileY,
      usingBait: this.usingBait,
      biteProgress,
    };
  }
}
