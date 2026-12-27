import Phaser from 'phaser';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus } from '../core/EventBus';
import { pixelSpriteLoader } from './art/PixelSpriteLoader';
import { enemySpriteOverrideLoader } from './art/EnemySpriteOverrideLoader';
import { itemIconOverrideLoader } from './art/ItemIconOverrideLoader';
import { tileOverrideLoader } from './art/TileOverrideLoader';
import { GAME_SCENE_KEY } from './GameScene';

export const BOOT_SCENE_KEY = 'BootScene';

export class BootScene extends Phaser.Scene {
  public constructor() {
    super({ key: BOOT_SCENE_KEY });
  }

  public preload(): void {
    pixelSpriteLoader.preloadAll(this);
    void tileOverrideLoader.startPreload();
    void itemIconOverrideLoader.startPreload();
    void enemySpriteOverrideLoader.startPreload();
  }

  public create(): void {
    pixelSpriteLoader.finalizeAfterPreload(this);
    const report = assetRegistry.preloadAll(this);
    eventBus.emit('assets:ready', {
      keys: report.keys,
      fallbackCount: report.fallbackCount,
    });
    this.scene.start(GAME_SCENE_KEY);
  }
}
