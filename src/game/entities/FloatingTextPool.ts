import Phaser from 'phaser';
import {
  clearFloatingTextPool,
  countActiveFloatingTexts,
  createFloatingTextPoolState,
  FLOATING_TEXT_POOL_CAPACITY,
  spawnFloatingTextSlot,
  stepFloatingTextPool,
  type FloatingTextKind,
  type FloatingTextPoolState,
} from './floatingTextLogic';

/**
 * v2.0.0 — Fixed 24-Slot Parabolic Floating Combat Text Pool (Phaser 3 Renderer).
 * Pre-allocates 24 Phaser.GameObjects.Text objects at startup; zero runtime allocations.
 */
export class FloatingTextPool {
  private readonly state: FloatingTextPoolState;
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private destroyed = false;

  public constructor(scene: Phaser.Scene, capacity: number = FLOATING_TEXT_POOL_CAPACITY) {
    this.state = createFloatingTextPoolState(capacity);

    for (let i = 0; i < this.state.capacity; i += 1) {
      const label = scene.add.text(0, 0, '', {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#070b14',
        strokeThickness: 3,
      });
      label.setOrigin(0.5, 1);
      label.setDepth(38);
      label.setVisible(false);
      this.texts.push(label);
    }
  }

  public spawn(
    x: number,
    y: number,
    message: string,
    color: string,
    kind: FloatingTextKind = 'damage'
  ): void {
    if (this.destroyed) {
      return;
    }

    const slot = spawnFloatingTextSlot(this.state, {
      x,
      y,
      text: message,
      color,
      kind,
    });
    const idx = this.state.slots.indexOf(slot);
    if (idx < 0 || idx >= this.texts.length) {
      return;
    }

    const textObj = this.texts[idx];
    const fontSize =
      kind === 'reaction'
        ? '11px'
        : kind === 'crit'
          ? '10px'
          : kind === 'heal'
            ? '9.5px'
            : '8.5px';
    textObj.setFontSize(fontSize);
    textObj.setText(slot.text);
    textObj.setColor(slot.color);
    textObj.setPosition(Math.round(slot.x), Math.round(slot.y));
    textObj.setScale(slot.scale);
    textObj.setAlpha(slot.alpha);
    textObj.setVisible(true);
  }

  public update(dtSec: number): void {
    if (this.destroyed) {
      return;
    }

    stepFloatingTextPool(this.state, dtSec);
    for (let i = 0; i < this.state.slots.length; i += 1) {
      const slot = this.state.slots[i];
      const textObj = this.texts[i];
      if (!slot.active) {
        if (textObj.visible) {
          textObj.setVisible(false);
        }
        continue;
      }
      textObj.setPosition(Math.round(slot.x), Math.round(slot.y));
      textObj.setScale(slot.scale);
      textObj.setAlpha(slot.alpha);
      if (!textObj.visible) {
        textObj.setVisible(true);
      }
    }
  }

  public getActiveCount(): number {
    return countActiveFloatingTexts(this.state);
  }

  public getCapacity(): number {
    return this.state.capacity;
  }

  public clear(): void {
    clearFloatingTextPool(this.state);
    for (let i = 0; i < this.texts.length; i += 1) {
      this.texts[i].setVisible(false);
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    for (let i = 0; i < this.texts.length; i += 1) {
      this.texts[i].destroy();
    }
    this.texts.length = 0;
  }
}
