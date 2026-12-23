import { BLOCK_ID } from '../data/BlockRegistry';
import type { CropDefinition, CropId, CropPlotState, PlayableElementId } from '../data/types';

export const WATER_DURATION_GAME_MINUTES = 360;
export const MINUTES_PER_GAME_DAY = 1440;

const OPPOSING_ELEMENT: Readonly<Record<PlayableElementId, PlayableElementId>> = Object.freeze({
  fire: 'water',
  water: 'fire',
  earth: 'air',
  air: 'earth',
  frost: 'fire',
  lightning: 'earth',
});

export interface CropHarvestDrop {
  readonly itemId: string;
  readonly count: number;
}

export interface CropHarvestResult {
  readonly harvested: boolean;
  readonly drops: readonly CropHarvestDrop[];
  readonly nextPlot: CropPlotState | null;
}

export function makeCropPlotKey(tileX: number, tileY: number): string {
  return `${Math.floor(tileX)},${Math.floor(tileY)}`;
}

export function getTotalGameMinutes(day: number, minuteOfDay: number): number {
  const safeDay = Math.max(1, Math.floor(day));
  const safeMinute = Math.max(0, Math.min(MINUTES_PER_GAME_DAY - 1, Math.floor(minuteOfDay)));
  return (safeDay - 1) * MINUTES_PER_GAME_DAY + safeMinute;
}

export function canTillTile(targetBlockId: number, blockAboveId: number): boolean {
  const isTillableGround = targetBlockId === BLOCK_ID.DIRT || targetBlockId === BLOCK_ID.GRASS;
  return isTillableGround && blockAboveId === BLOCK_ID.AIR;
}

export function canPlantSeed(
  cropTileBlockId: number,
  soilBelowBlockId: number,
  hasExistingCrop: boolean
): boolean {
  return (
    cropTileBlockId === BLOCK_ID.AIR &&
    soilBelowBlockId === BLOCK_ID.TILLED_SOIL &&
    !hasExistingCrop
  );
}

export function createCropPlot(
  tileX: number,
  tileY: number,
  cropId: CropId,
  wateredUntilTotalMinutes: number = 0
): CropPlotState {
  const x = Math.floor(tileX);
  const y = Math.floor(tileY);
  return {
    key: makeCropPlotKey(x, y),
    tileX: x,
    tileY: y,
    cropId,
    stage: 0,
    growthProgress: 0,
    wateredUntilTotalMinutes: Math.max(0, Math.floor(wateredUntilTotalMinutes)),
  };
}

export function getElementalGrowthMultiplier(
  cropDef: CropDefinition,
  tileDominantElement: PlayableElementId
): number {
  if (!cropDef.preferredElement) {
    return 1.0;
  }
  if (tileDominantElement === cropDef.preferredElement) {
    return 1.5;
  }
  if (OPPOSING_ELEMENT[cropDef.preferredElement] === tileDominantElement) {
    return 0.6;
  }
  return 1.0;
}

export function isPlotWatered(plot: CropPlotState, totalGameMinutes: number): boolean {
  return plot.wateredUntilTotalMinutes > totalGameMinutes;
}

export function isPlotMature(plot: CropPlotState, cropDef: CropDefinition): boolean {
  return plot.stage >= cropDef.stages || plot.growthProgress >= 1;
}

export function waterCropPlot(
  plot: CropPlotState,
  totalGameMinutes: number,
  durationMinutes: number = WATER_DURATION_GAME_MINUTES
): CropPlotState {
  const safeDuration = Math.max(1, Math.floor(durationMinutes));
  const nextWateredUntil = Math.max(
    plot.wateredUntilTotalMinutes,
    Math.floor(totalGameMinutes) + safeDuration
  );
  if (nextWateredUntil === plot.wateredUntilTotalMinutes) {
    return plot;
  }
  return {
    ...plot,
    wateredUntilTotalMinutes: nextWateredUntil,
  };
}

export function computeCropStage(growthProgress: number, maxStages: number): number {
  const safeMax = Math.max(1, Math.floor(maxStages));
  if (growthProgress >= 1) {
    return safeMax;
  }
  const clamped = Math.max(0, growthProgress);
  return Math.min(safeMax - 1, Math.floor(clamped * safeMax));
}

export function advanceCropGrowth(
  plot: CropPlotState,
  cropDef: CropDefinition,
  deltaGameMinutes: number,
  totalGameMinutesAfterTick: number,
  tileDominantElement: PlayableElementId
): CropPlotState {
  if (deltaGameMinutes <= 0 || isPlotMature(plot, cropDef)) {
    return plot;
  }

  const startMinute = totalGameMinutesAfterTick - deltaGameMinutes;
  const effectiveWateredMinutes = Math.max(
    0,
    Math.min(deltaGameMinutes, plot.wateredUntilTotalMinutes - startMinute)
  );
  if (effectiveWateredMinutes <= 0) {
    return plot;
  }

  const multiplier = getElementalGrowthMultiplier(cropDef, tileDominantElement);
  const progressGain = (effectiveWateredMinutes * multiplier) / Math.max(1, cropDef.baseGrowMinutes);
  const nextProgress = Math.min(1, Number((plot.growthProgress + progressGain).toFixed(6)));
  const nextStage = computeCropStage(nextProgress, cropDef.stages);

  if (nextProgress === plot.growthProgress && nextStage === plot.stage) {
    return plot;
  }

  return {
    ...plot,
    growthProgress: nextProgress,
    stage: nextStage,
  };
}

export function matureCropPlot(plot: CropPlotState, cropDef: CropDefinition): CropPlotState {
  if (isPlotMature(plot, cropDef)) {
    return plot;
  }
  return {
    ...plot,
    growthProgress: 1,
    stage: cropDef.stages,
  };
}

export function getFarmingExtraYieldChance(farmingMasteryLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(farmingMasteryLevel));
  return Math.min(0.6, Number(((safeLevel - 1) * 0.08).toFixed(4)));
}

export function harvestCropPlot(
  plot: CropPlotState,
  cropDef: CropDefinition,
  farmingMasteryLevel: number,
  rollFn: () => number = Math.random
): CropHarvestResult {
  if (!isPlotMature(plot, cropDef)) {
    return {
      harvested: false,
      drops: [],
      nextPlot: plot,
    };
  }

  const [minYield, maxYield] = cropDef.baseYield;
  const span = Math.max(0, maxYield - minYield);
  const baseRoll = Math.max(0, Math.min(0.999999, rollFn()));
  let harvestCount = minYield + Math.floor(baseRoll * (span + 1));

  const extraChance = getFarmingExtraYieldChance(farmingMasteryLevel);
  if (extraChance > 0 && rollFn() < extraChance) {
    harvestCount += 1;
  }

  const drops: CropHarvestDrop[] = [{ itemId: cropDef.harvestItemId, count: harvestCount }];

  if (cropDef.regrows) {
    if (rollFn() < 0.25) {
      drops.push({ itemId: cropDef.seedItemId, count: 1 });
    }
    const resetProgress = Number((1 / Math.max(1, cropDef.stages)).toFixed(4));
    return {
      harvested: true,
      drops,
      nextPlot: {
        ...plot,
        stage: 1,
        growthProgress: resetProgress,
      },
    };
  }

  const seedCount = rollFn() < 0.35 ? 2 : 1;
  drops.push({ itemId: cropDef.seedItemId, count: seedCount });
  return {
    harvested: true,
    drops,
    nextPlot: null,
  };
}
