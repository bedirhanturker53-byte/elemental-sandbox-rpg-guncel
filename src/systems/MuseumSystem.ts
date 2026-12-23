import { BLOCK_ID } from '../data/BlockRegistry';
import type { PedestalDisplayEntry, Rarity } from '../data/types';
import type { WorldData } from '../world/WorldData';
import {
  makePedestalKey,
  placeItemOnPedestal,
  removePedestalAt,
  takeItemFromPedestal,
  type PedestalPlaceResult,
  type PedestalTakeResult,
} from './collectionLogic';

/**
 * Manages Museum Display Pedestals (placed BLOCK_ID.DISPLAY_PEDESTAL tiles and their displayed items).
 */
export class MuseumSystem {
  private occupiedPedestals = new Map<string, PedestalDisplayEntry>();
  private placedPedestalKeys = new Set<string>();

  public reset(): void {
    this.occupiedPedestals.clear();
    this.placedPedestalKeys.clear();
  }

  /**
   * Scans the current world for placed DISPLAY_PEDESTAL blocks so pedestal counts remain exact after load/reset.
   */
  public syncFromWorld(world: WorldData): void {
    this.placedPedestalKeys.clear();
    for (let y = 0; y < world.height; y += 1) {
      for (let x = 0; x < world.width; x += 1) {
        if (world.getFg(x, y) === BLOCK_ID.DISPLAY_PEDESTAL) {
          this.placedPedestalKeys.add(makePedestalKey(x, y));
        }
      }
    }

    // Prune any orphaned occupied entries whose pedestal block no longer exists
    for (const [key] of this.occupiedPedestals) {
      if (!this.placedPedestalKeys.has(key)) {
        this.occupiedPedestals.delete(key);
      }
    }
  }

  public registerPlacedPedestal(x: number, y: number): void {
    this.placedPedestalKeys.add(makePedestalKey(x, y));
  }

  public getDisplayedItemAt(x: number, y: number): PedestalDisplayEntry | null {
    return this.occupiedPedestals.get(makePedestalKey(x, y)) ?? null;
  }

  public placeItem(x: number, y: number, itemId: string, rarity?: Rarity): PedestalPlaceResult {
    this.placedPedestalKeys.add(makePedestalKey(x, y));
    const result = placeItemOnPedestal(this.occupiedPedestals, x, y, itemId, rarity);
    if (result.ok) {
      this.occupiedPedestals = new Map(result.pedestals);
    }
    return result;
  }

  public takeItem(x: number, y: number, canReceiveItem: boolean): PedestalTakeResult {
    const result = takeItemFromPedestal(this.occupiedPedestals, x, y, canReceiveItem);
    if (result.ok) {
      this.occupiedPedestals = new Map(result.pedestals);
    }
    return result;
  }

  public breakPedestalAt(x: number, y: number): PedestalDisplayEntry | null {
    const key = makePedestalKey(x, y);
    this.placedPedestalKeys.delete(key);
    const result = removePedestalAt(this.occupiedPedestals, x, y);
    this.occupiedPedestals = new Map(result.pedestals);
    return result.droppedDisplayItem;
  }

  public getAllOccupiedEntries(): readonly PedestalDisplayEntry[] {
    return Array.from(this.occupiedPedestals.values());
  }

  public getCounts(): { readonly total: number; readonly occupied: number } {
    return {
      total: Math.max(this.placedPedestalKeys.size, this.occupiedPedestals.size),
      occupied: this.occupiedPedestals.size,
    };
  }

  public serialize(): readonly PedestalDisplayEntry[] {
    return Array.from(this.occupiedPedestals.values()).sort((a, b) =>
      a.x !== b.x ? a.x - b.x : a.y - b.y
    );
  }

  public restore(entries: readonly PedestalDisplayEntry[], world?: WorldData): void {
    this.occupiedPedestals.clear();
    for (const entry of entries) {
      const key = makePedestalKey(entry.x, entry.y);
      this.occupiedPedestals.set(key, {
        x: Math.floor(entry.x),
        y: Math.floor(entry.y),
        itemId: entry.itemId,
        rarity: entry.rarity,
        ...(typeof entry.upgradeLevel === 'number' && entry.upgradeLevel > 0
          ? { upgradeLevel: Math.min(5, Math.floor(entry.upgradeLevel)) }
          : {}),
        ...(entry.enchantId ? { enchantId: entry.enchantId } : {}),
        ...(entry.socketedGems && entry.socketedGems.length > 0
          ? { socketedGems: [...entry.socketedGems] }
          : {}),
      });
      this.placedPedestalKeys.add(key);
    }
    if (world) {
      this.syncFromWorld(world);
    }
  }
}
