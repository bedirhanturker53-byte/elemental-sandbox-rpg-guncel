import Phaser from 'phaser';
import { assetRegistry } from '../assets/AssetRegistry';
import { eventBus } from '../core/EventBus';
import { GAME_SCENE_KEY } from './GameScene';

export const BOOT_SCENE_KEY = 'BootScene';

export class BootScene extends Phaser.Scene {
  public constructor() {
    super({ key: BOOT_SCENE_KEY });
  }

  public create(): void {
    const report = assetRegistry.preloadAll(this);
    eventBus.emit('assets:ready', {
      keys: report.keys,
      fallbackCount: report.fallbackCount,
    });
    this.scene.start(GAME_SCENE_KEY);
  }
}
