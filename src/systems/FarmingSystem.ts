import { isBlockSolid } from '../data/BlockRegistry';
import { getCropById, getCropBySeedItemId } from '../data/CropRegistry';
import { getBiomeByNumericId } from '../data/ElementRegistry';
import type { CropId, CropPlotState, PlayableElementId } from '../data/types';
import type { WorldData } from '../world/WorldData';
import { isTileExposedToSky } from './weatherLogic';
import {
  advanceCropGrowth,
  canPlantSeed,
  createCropPlot,
  harvestCropPlot,
  isPlotMature,
  isPlotWatered,
  makeCropPlotKey,
  matureCropPlot,
  WATER_DURATION_GAME_MINUTES,
  waterCropPlot,
  type CropHarvestDrop,
} from './farmingLogic';

export interface FarmingHarvestOutcome {
  readonly harvested: boolean;
  readonly cropId: CropId;
  readonly cropName: string;
  readonly drops: readonly CropHarvestDrop[];
  readonly regrew: boolean;
}

export class FarmingSystem {
  private readonly plots = new Map<string, CropPlotState>();
  private lastTotalGameMinutes: number = 0;

  public reset(initialTotalGameMinutes: number = 0): void {
    this.plots.clear();
    this.lastTotalGameMinutes = Math.max(0, Math.floor(initialTotalGameMinutes));
  }

  public loadFromSave(
    savedCrops: readonly CropPlotState[],
    currentTotalGameMinutes: number
  ): void {
    this.plots.clear();
    this.lastTotalGameMinutes = Math.max(0, Math.floor(currentTotalGameMinutes));
    for (const plot of savedCrops) {
      if (!getCropById(plot.cropId)) {
        continue;
      }
      const key = makeCropPlotKey(plot.tileX, plot.tileY);
      this.plots.set(key, {
        ...plot,
        key,
      });
    }
  }

  public getSaveData(): readonly CropPlotState[] {
    return Array.from(this.plots.values());
  }

  public getAllPlots(): readonly CropPlotState[] {
    return Array.from(this.plots.values());
  }

  public getPlotAt(tileX: number, tileY: number): CropPlotState | undefined {
    return this.plots.get(makeCropPlotKey(tileX, tileY));
  }

  public hasCropAt(tileX: number, tileY: number): boolean {
    return this.plots.has(makeCropPlotKey(tileX, tileY));
  }

  public hasMatureCropAt(tileX: number, tileY: number): boolean {
    const plot = this.plots.get(makeCropPlotKey(tileX, tileY));
    if (!plot) {
      return false;
    }
    const def = getCropById(plot.cropId);
    return def ? isPlotMature(plot, def) : false;
  }

  public getStats(totalGameMinutes: number): {
    readonly plantedCropCount: number;
    readonly matureCropCount: number;
    readonly wateredCropCount: number;
  } {
    let matureCropCount = 0;
    let wateredCropCount = 0;
    for (const plot of this.plots.values()) {
      const def = getCropById(plot.cropId);
      if (def && isPlotMature(plot, def)) {
        matureCropCount += 1;
      }
      if (isPlotWatered(plot, totalGameMinutes)) {
        wateredCropCount += 1;
      }
    }
    return {
      plantedCropCount: this.plots.size,
      matureCropCount,
      wateredCropCount,
    };
  }

  public plantSeed(
    world: WorldData,
    cropTileX: number,
    cropTileY: number,
    seedItemId: string
  ): CropPlotState | null {
    const cropDef = getCropBySeedItemId(seedItemId);
    if (!cropDef) {
      return null;
    }
    if (
      cropTileX < 0 ||
      cropTileX >= world.width ||
      cropTileY < 0 ||
      cropTileY + 1 >= world.height
    ) {
      return null;
    }

    const airBlock = world.getFg(cropTileX, cropTileY);
    const soilBelow = world.getFg(cropTileX, cropTileY + 1);
    const key = makeCropPlotKey(cropTileX, cropTileY);

    if (!canPlantSeed(airBlock, soilBelow, this.plots.has(key))) {
      return null;
    }

    const plot = createCropPlot(cropTileX, cropTileY, cropDef.id, 0);
    this.plots.set(key, plot);
    return plot;
  }

  public waterPlotAt(
    tileX: number,
    tileY: number,
    totalGameMinutes: number
  ): CropPlotState | null {
    // Allow clicking either the crop air tile or the tilled soil block directly beneath it
    const direct = this.plots.get(makeCropPlotKey(tileX, tileY));
    const above = direct ?? this.plots.get(makeCropPlotKey(tileX, tileY - 1));
    if (!above) {
      return null;
    }
    const updated = waterCropPlot(above, totalGameMinutes, WATER_DURATION_GAME_MINUTES);
    this.plots.set(updated.key, updated);
    return updated;
  }

  /**
   * v1.7.0: Automatically waters sky-exposed surface crop plots during active surface rain.
   * Plots underneath a solid roof/ceiling or underground are left untouched.
   */
  public waterOpenCropsByRain(world: WorldData, totalGameMinutes: number): number {
    if (this.plots.size === 0) {
      return 0;
    }
    const isSolidAt = (x: number, y: number): boolean => {
      if (!world.inBounds(x, y)) {
        return false;
      }
      return isBlockSolid(world.getFg(x, y));
    };

    let wateredCount = 0;
    for (const [key, plot] of this.plots.entries()) {
      if (isPlotWatered(plot, totalGameMinutes)) {
        continue;
      }
      if (!isTileExposedToSky(plot.tileX, plot.tileY, isSolidAt)) {
        continue;
      }
      const updated = waterCropPlot(plot, totalGameMinutes, WATER_DURATION_GAME_MINUTES);
      this.plots.set(key, updated);
      wateredCount += 1;
    }
    return wateredCount;
  }

  public onTimeTick(
    world: WorldData,
    totalGameMinutes: number,
    growthMultiplier: number = 1
  ): boolean {
    const safeMinutes = Math.max(0, Math.floor(totalGameMinutes));
    const deltaMinutes = safeMinutes - this.lastTotalGameMinutes;
    this.lastTotalGameMinutes = safeMinutes;

    if (deltaMinutes <= 0 || this.plots.size === 0) {
      return false;
    }

    const effectiveDelta = deltaMinutes * Math.max(0.5, Math.min(3, growthMultiplier));
    let changed = false;
    for (const [key, plot] of this.plots.entries()) {
      const cropDef = getCropById(plot.cropId);
      if (!cropDef) {
        continue;
      }
      const biomeNumeric = world.getBiomeId(plot.tileX, plot.tileY);
      const biome = getBiomeByNumericId(biomeNumeric);
      const dominantElement: PlayableElementId = biome.dominantElement;

      const updated = advanceCropGrowth(
        plot,
        cropDef,
        effectiveDelta,
        safeMinutes,
        dominantElement
      );
      if (updated !== plot) {
        this.plots.set(key, updated);
        changed = true;
      }
    }

    return changed;
  }

  public harvestAt(
    tileX: number,
    tileY: number,
    farmingMasteryLevel: number
  ): FarmingHarvestOutcome | null {
    const plot =
      this.plots.get(makeCropPlotKey(tileX, tileY)) ??
      this.plots.get(makeCropPlotKey(tileX, tileY - 1));
    if (!plot) {
      return null;
    }

    const cropDef = getCropById(plot.cropId);
    if (!cropDef) {
      return null;
    }

    const result = harvestCropPlot(plot, cropDef, farmingMasteryLevel);
    if (!result.harvested) {
      return null;
    }

    if (result.nextPlot) {
      this.plots.set(plot.key, result.nextPlot);
    } else {
      this.plots.delete(plot.key);
    }

    return {
      harvested: true,
      cropId: cropDef.id,
      cropName: cropDef.name,
      drops: result.drops,
      regrew: result.nextPlot !== null,
    };
  }

  /**
   * Called when a tilled_soil block at (soilX, soilY) is mined or replaced.
   * Removes any crop sitting directly above it at (soilX, soilY - 1) and returns its seed item ID.
   */
  public removeCropAboveSoil(soilX: number, soilY: number): string | null {
    const key = makeCropPlotKey(soilX, soilY - 1);
    const plot = this.plots.get(key);
    if (!plot) {
      return null;
    }
    this.plots.delete(key);
    const def = getCropById(plot.cropId);
    return def?.seedItemId ?? null;
  }

  public matureAllCropsForTesting(): number {
    let maturedCount = 0;
    for (const [key, plot] of this.plots.entries()) {
      const def = getCropById(plot.cropId);
      if (!def) {
        continue;
      }
      if (!isPlotMature(plot, def)) {
        this.plots.set(key, matureCropPlot(plot, def));
        maturedCount += 1;
      }
    }
    return maturedCount;
  }
}
