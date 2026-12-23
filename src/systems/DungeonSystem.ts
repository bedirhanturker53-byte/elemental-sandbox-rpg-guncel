import Phaser from 'phaser';
import { BLOCK_ID } from '../data/BlockRegistry';
import type {
  BaseElementId,
  DamageType,
  DungeonAmbushHudSnapshot,
  DungeonBossChestPlacement,
  DungeonChestPlacement,
  DungeonKind,
  DungeonSaveData,
  DungeonSecretChestPlacement,
  DungeonSnapshot,
  DungeonStructureData,
  DungeonStructureStatusSnapshot,
  StatusEffectId,
  TrapType,
} from '../data/types';
import { TILE_SIZE } from '../game/entities/playerPhysics';
import type { ProjectileHitTarget } from '../game/entities/ProjectilePool';
import type { SpawnProjectileInput } from '../game/entities/projectileLogic';
import { makeDungeonTileKey } from '../world/DungeonGenerator';
import type { WorldData } from '../world/WorldData';
import {
  createPuzzleProgress,
  createTrapRuntimeState,
  type DungeonPuzzleProgress,
  formatRuneOrderHint,
  getRuneSealTheme,
  getScaledTrapDamage,
  interactWithPuzzleRune,
  isPlayerInFlameBurstArea,
  type PuzzleRuneInteractResult,
  stepTrapState,
  TRAP_CONFIGS,
  type TrapRuntimeState,
} from './dungeonLogic';
import {
  type AmbushEncounterState,
  computeSpikeHazardContact,
  createInitialAmbushState,
  evaluateDualSwitchPuzzle,
  evaluateElementRuneHit,
  resetAmbushOnPlayerDeath,
  stepAmbushEncounter,
  triggerAmbushEntry,
} from './dungeonPuzzleLogic';

export interface TrapHitPlayerPayload {
  readonly trapType: TrapType;
  readonly label: string;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly statusEffectId?: StatusEffectId;
  readonly statusDurationMs?: number;
  readonly statusPower?: number;
  readonly knockbackDirX: -1 | 1;
  readonly knockbackVy?: number;
}

export interface DungeonSystemCallbacks {
  readonly onTrapHitPlayer: (payload: TrapHitPlayerPayload) => void;
  readonly onSpawnTrapProjectile: (input: SpawnProjectileInput) => void;
  readonly onSpawnGuardian: (input: {
    readonly dungeonId: string;
    readonly dungeonName: string;
    readonly guardianId: string;
    readonly enemyId: string;
    readonly displayName: string;
    readonly tileX: number;
    readonly tileY: number;
  }) => boolean;
  readonly onDungeonDiscovered: (structure: DungeonStructureData) => void;
  // v2.1.0 Multi-floor Puzzle & Ambush callbacks
  readonly onSwapDungeonBlock?: (
    tileX: number,
    tileY: number,
    oldBlockId: number,
    newBlockId: number
  ) => void;
  readonly onTriggerDungeonWire?: (tileX: number, tileY: number, colorHex: number) => void;
  readonly onSpawnAmbushEnemy?: (input: {
    readonly dungeonId: string;
    readonly enemyId: string;
    readonly tileX: number;
    readonly tileY: number;
    readonly isElite: boolean;
  }) => boolean;
  readonly onCountAmbushEnemies?: (dungeonId: string) => number;
  readonly onDespawnAmbushEnemies?: (dungeonId: string) => number;
  readonly onAmbushCleared?: (structure: DungeonStructureData) => void;
  readonly onDungeonNotice?: (
    message: string,
    tone: 'info' | 'warning' | 'success' | 'error'
  ) => void;
  readonly onSpawnRoomEnemy?: (input: {
    readonly dungeonId: string;
    readonly roomId: string;
    readonly enemyId: string;
    readonly tileX: number;
    readonly tileY: number;
    readonly isElite: boolean;
  }) => boolean;
  readonly onElementSealVfx?: (
    tileX: number,
    tileY: number,
    element: BaseElementId,
    activated: boolean
  ) => void;
}

const TRAP_ACTIVE_RADIUS_TILES = 24;
const GUARDIAN_TRIGGER_RADIUS_TILES = 14;
const DISCOVERY_RADIUS_TILES = 22;
const SEAL_MISMATCH_NOTICE_COOLDOWN_MS = 950;

const ELEMENT_SEAL_COLORS: Readonly<Record<BaseElementId, number>> = Object.freeze({
  fire: 0xf97316,
  water: 0x38bdf8,
  earth: 0xd97706,
  air: 0x67e8f9,
});

const ELEMENT_SEAL_SYMBOLS: Readonly<Record<BaseElementId, string>> = Object.freeze({
  fire: 'ATEŞ',
  water: 'SU',
  earth: 'TOPRAK',
  air: 'HAVA',
});

function blockIdToTrapType(blockId: number): TrapType | null {
  if (blockId === BLOCK_ID.SPIKE_TRAP) {
    return 'spike';
  }
  if (blockId === BLOCK_ID.DART_TRAP) {
    return 'dart';
  }
  if (blockId === BLOCK_ID.FLAME_TRAP) {
    return 'flame';
  }
  return null;
}

export class DungeonSystem {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: DungeonSystemCallbacks;
  private readonly overlayGraphics: Phaser.GameObjects.Graphics;
  private readonly runeLabels: Phaser.GameObjects.Text[] = [];
  private readonly sealLabels: Phaser.GameObjects.Text[] = [];

  private structures: readonly DungeonStructureData[] = [];
  private readonly traps = new Map<string, TrapRuntimeState>();
  private readonly puzzles = new Map<string, DungeonPuzzleProgress>();
  private readonly runeLookup = new Map<string, { readonly puzzleId: string; readonly runeIndex: number }>();
  private readonly chestLookup = new Map<string, DungeonChestPlacement>();
  private readonly secretChestLookup = new Map<string, DungeonSecretChestPlacement>();
  private readonly bossChestLookup = new Map<string, DungeonBossChestPlacement>();
  private readonly templeDoorLookup = new Map<string, DungeonStructureData>();
  private readonly ambushStates = new Map<string, AmbushEncounterState>();

  private readonly solvedPuzzleIds = new Set<string>();
  private readonly disabledTrapKeys = new Set<string>();
  private readonly openedChestKeys = new Set<string>();
  private readonly defeatedGuardianIds = new Set<string>();
  private readonly discoveredDungeonIds = new Set<string>();
  private readonly activeGuardianDungeonIds = new Set<string>();

  // v2.1.0 Multi-Floor Dungeon Persistence & Runtime State
  private readonly clearedDungeonIds = new Set<string>();
  private readonly activatedSwitchKeys = new Set<string>();
  private readonly activatedRuneSealKeys = new Set<string>();
  private readonly openedSecretChestKeys = new Set<string>();
  // v2.6.0 Sealed Temple Doors & Boss Vault Chests
  private readonly unlockedTempleDoorIds = new Set<string>();
  private readonly openedBossChestKeys = new Set<string>();
  // v3.6.3 Distributed Room Enemies & Rune Order Hint Tracking
  private readonly spawnedRoomEnemyIds = new Set<string>();
  private readonly announcedHintDungeonIds = new Set<string>();
  private clockMs = 0;
  private lastSpikeHitAtMs = -10_000;
  private lastSealMismatchNoticeMs = -10_000;

  public constructor(scene: Phaser.Scene, callbacks: DungeonSystemCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.overlayGraphics = scene.add.graphics();
    this.overlayGraphics.setDepth(28);
  }

  public bindStructures(
    structures: readonly DungeonStructureData[],
    world: WorldData,
    saved?: DungeonSaveData
  ): void {
    this.structures = structures;
    this.traps.clear();
    this.puzzles.clear();
    this.runeLookup.clear();
    this.chestLookup.clear();
    this.secretChestLookup.clear();
    this.bossChestLookup.clear();
    this.templeDoorLookup.clear();
    this.ambushStates.clear();
    this.solvedPuzzleIds.clear();
    this.disabledTrapKeys.clear();
    this.openedChestKeys.clear();
    this.defeatedGuardianIds.clear();
    this.discoveredDungeonIds.clear();
    this.activeGuardianDungeonIds.clear();
    this.clearedDungeonIds.clear();
    this.activatedSwitchKeys.clear();
    this.activatedRuneSealKeys.clear();
    this.openedSecretChestKeys.clear();
    this.unlockedTempleDoorIds.clear();
    this.openedBossChestKeys.clear();
    this.spawnedRoomEnemyIds.clear();
    this.announcedHintDungeonIds.clear();
    this.clockMs = 0;
    this.lastSpikeHitAtMs = -10_000;
    this.lastSealMismatchNoticeMs = -10_000;

    if (saved) {
      for (const id of saved.solvedPuzzleIds) {
        this.solvedPuzzleIds.add(id);
      }
      for (const key of saved.disabledTrapKeys) {
        this.disabledTrapKeys.add(key);
      }
      for (const key of saved.openedChestKeys) {
        this.openedChestKeys.add(key);
      }
      for (const id of saved.defeatedGuardianIds) {
        this.defeatedGuardianIds.add(id);
      }
      for (const id of saved.discoveredDungeonIds) {
        this.discoveredDungeonIds.add(id);
      }
      for (const id of saved.clearedDungeonIds ?? []) {
        this.clearedDungeonIds.add(id);
      }
      for (const key of saved.activatedSwitchKeys ?? []) {
        this.activatedSwitchKeys.add(key);
      }
      for (const key of saved.activatedRuneSealKeys ?? []) {
        this.activatedRuneSealKeys.add(key);
      }
      for (const key of saved.openedSecretChestKeys ?? []) {
        this.openedSecretChestKeys.add(key);
      }
      for (const id of saved.unlockedTempleDoorIds ?? []) {
        this.unlockedTempleDoorIds.add(id);
      }
      for (const key of saved.openedBossChestKeys ?? []) {
        this.openedBossChestKeys.add(key);
      }
    }

    for (const s of structures) {
      const solved = this.solvedPuzzleIds.has(s.puzzle.id) || this.clearedDungeonIds.has(s.id);
      if (solved) {
        this.solvedPuzzleIds.add(s.puzzle.id);
      }
      this.puzzles.set(
        s.puzzle.id,
        createPuzzleProgress(
          s.puzzle.id,
          s.puzzle.mode,
          s.puzzle.runes.length,
          solved,
          s.puzzle.sequenceOrder
        )
      );
      for (const rune of s.puzzle.runes) {
        this.runeLookup.set(makeDungeonTileKey(rune.tileX, rune.tileY), {
          puzzleId: s.puzzle.id,
          runeIndex: rune.index,
        });
      }
      this.chestLookup.set(s.chest.key, s.chest);
      if (s.secretChest) {
        this.secretChestLookup.set(s.secretChest.key, s.secretChest);
      }
      if (s.bossChest) {
        this.bossChestLookup.set(s.bossChest.key, s.bossChest);
      }
      if (s.templeEntranceDoors && s.templeEntranceDoors.length > 0) {
        for (const dt of s.templeEntranceDoors) {
          this.templeDoorLookup.set(makeDungeonTileKey(dt.x, dt.y), s);
          if (world.inBounds(dt.x, dt.y)) {
            if (world.getFg(dt.x, dt.y) === BLOCK_ID.LOCKED_TEMPLE_DOOR_OPEN) {
              this.unlockedTempleDoorIds.add(s.id);
            } else if (
              this.unlockedTempleDoorIds.has(s.id) &&
              world.getFg(dt.x, dt.y) === BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED
            ) {
              world.setFg(dt.x, dt.y, BLOCK_ID.LOCKED_TEMPLE_DOOR_OPEN);
            }
          }
        }
      }

      // Sync pre-activated switches from world blocks as well
      if (s.secretSwitches) {
        for (const sw of s.secretSwitches) {
          if (world.inBounds(sw.tileX, sw.tileY) && world.getFg(sw.tileX, sw.tileY) === BLOCK_ID.WALL_LEVER_ON) {
            this.activatedSwitchKeys.add(sw.key);
          }
        }
      }

      if (s.ambushZone) {
        const cleared = this.clearedDungeonIds.has(s.id);
        this.ambushStates.set(s.id, createInitialAmbushState(cleared));
      }

      for (const trap of s.traps) {
        const currentFg = world.getFg(trap.tileX, trap.tileY);
        const stillPresent = blockIdToTrapType(currentFg) === trap.type;
        const disabled = this.disabledTrapKeys.has(trap.key) || !stillPresent;
        if (disabled) {
          this.disabledTrapKeys.add(trap.key);
        }
        this.traps.set(
          trap.key,
          createTrapRuntimeState({
            ...trap,
            disabled,
          })
        );
      }
    }

    this.rebuildRuneLabels();
  }

  private rebuildRuneLabels(): void {
    for (const label of this.runeLabels) {
      label.destroy();
    }
    this.runeLabels.length = 0;
    for (const label of this.sealLabels) {
      label.destroy();
    }
    this.sealLabels.length = 0;

    for (const s of this.structures) {
      // v2.6.0 Mystery Dungeons (dungeonVersion === 3): zero floating Roman numeral or element text spoilers!
      if (s.dungeonVersion === 3) {
        continue;
      }
      // v3.6.3 Distributed Rune Dungeons (dungeonVersion === 4): non-spoiler elemental seal glyphs only (no Roman numerals!)
      if (s.dungeonVersion === 4) {
        for (const rune of s.puzzle.runes) {
          const theme = getRuneSealTheme(rune.index);
          const text = this.scene.add.text(
            rune.tileX * TILE_SIZE + TILE_SIZE / 2,
            rune.tileY * TILE_SIZE - 11,
            theme.glyph,
            {
              fontFamily: 'monospace',
              fontSize: '10px',
              fontStyle: 'bold',
              color: theme.colorHex,
              stroke: '#090e19',
              strokeThickness: 3,
            }
          );
          text.setOrigin(0.5, 0.5);
          text.setResolution(2);
          text.setDepth(29);
          text.setData('puzzleId', s.puzzle.id);
          text.setData('runeIndex', rune.index);
          this.runeLabels.push(text);
        }
        continue;
      }
      for (const rune of s.puzzle.runes) {
        const text = this.scene.add.text(
          rune.tileX * TILE_SIZE + TILE_SIZE / 2,
          rune.tileY * TILE_SIZE - 10,
          rune.label,
          {
            fontFamily: 'monospace',
            fontSize: '9px',
            fontStyle: 'bold',
            color: '#fde68a',
            stroke: '#090e19',
            strokeThickness: 3,
          }
        );
        text.setOrigin(0.5, 0.5);
        text.setDepth(29);
        text.setData('puzzleId', s.puzzle.id);
        text.setData('runeIndex', rune.index);
        this.runeLabels.push(text);
      }

      if (s.elementSeal) {
        const seal = s.elementSeal;
        const colorNum = ELEMENT_SEAL_COLORS[seal.element] ?? 0x38bdf8;
        const hexStr = `#${colorNum.toString(16).padStart(6, '0')}`;
        const label = this.scene.add.text(
          seal.tileX * TILE_SIZE + TILE_SIZE / 2,
          seal.tileY * TILE_SIZE - 10,
          ELEMENT_SEAL_SYMBOLS[seal.element],
          {
            fontFamily: 'monospace',
            fontSize: '7.5px',
            fontStyle: 'bold',
            color: hexStr,
            stroke: '#090e19',
            strokeThickness: 3,
          }
        );
        label.setOrigin(0.5, 0.5);
        label.setResolution(2);
        label.setDepth(29);
        label.setData('sealKey', seal.key);
        label.setData('baseColor', hexStr);
        this.sealLabels.push(label);
      }
    }
  }

  public getStructures(): readonly DungeonStructureData[] {
    return this.structures;
  }

  public getStructureByKind(kind: DungeonKind): DungeonStructureData | undefined {
    return this.structures.find((s) => s.kind === kind);
  }

  public getNearestStructure(playerTileX: number, playerTileY: number): DungeonStructureData | null {
    let best: DungeonStructureData | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const s of this.structures) {
      const dist = Math.hypot(
        playerTileX - s.entranceSpawnTile.x,
        playerTileY - s.entranceSpawnTile.y
      );
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
      }
    }
    return best;
  }

  public getChestAt(tileX: number, tileY: number): DungeonChestPlacement | undefined {
    return this.chestLookup.get(makeDungeonTileKey(tileX, tileY));
  }

  public getSecretChestAt(tileX: number, tileY: number): DungeonSecretChestPlacement | undefined {
    return this.secretChestLookup.get(makeDungeonTileKey(tileX, tileY));
  }

  public getBossChestAt(tileX: number, tileY: number): DungeonBossChestPlacement | undefined {
    return this.bossChestLookup.get(makeDungeonTileKey(tileX, tileY));
  }

  public getStructureForTempleDoor(tileX: number, tileY: number): DungeonStructureData | undefined {
    return this.templeDoorLookup.get(makeDungeonTileKey(tileX, tileY));
  }

  public isTempleDoorUnlocked(dungeonId: string): boolean {
    return this.unlockedTempleDoorIds.has(dungeonId);
  }

  public unlockTempleDoor(structure: DungeonStructureData, world: WorldData): boolean {
    if (!structure.templeEntranceDoors || structure.templeEntranceDoors.length === 0) {
      return false;
    }
    this.unlockedTempleDoorIds.add(structure.id);
    for (const dt of structure.templeEntranceDoors) {
      if (!world.inBounds(dt.x, dt.y)) {
        continue;
      }
      const cur = world.getFg(dt.x, dt.y);
      if (cur === BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED) {
        this.callbacks.onSwapDungeonBlock?.(
          dt.x,
          dt.y,
          BLOCK_ID.LOCKED_TEMPLE_DOOR_CLOSED,
          BLOCK_ID.LOCKED_TEMPLE_DOOR_OPEN
        );
      }
    }
    return true;
  }

  public isChestOpened(chestKey: string): boolean {
    return this.openedChestKeys.has(chestKey);
  }

  public isSecretChestOpened(chestKey: string): boolean {
    return this.openedSecretChestKeys.has(chestKey);
  }

  public isBossChestOpened(chestKey: string): boolean {
    return this.openedBossChestKeys.has(chestKey);
  }

  public isPuzzleSolved(puzzleId: string): boolean {
    return this.solvedPuzzleIds.has(puzzleId);
  }

  public markChestOpened(chestKey: string): void {
    this.openedChestKeys.add(chestKey);
  }

  public markSecretChestOpened(chestKey: string): void {
    this.openedSecretChestKeys.add(chestKey);
  }

  public markBossChestOpened(chestKey: string): void {
    this.openedBossChestKeys.add(chestKey);
  }

  public markGuardianDefeated(dungeonId: string): DungeonStructureData | null {
    this.activeGuardianDungeonIds.delete(dungeonId);
    const structure = this.structures.find((s) => s.id === dungeonId) ?? null;
    if (!structure) {
      return null;
    }
    this.defeatedGuardianIds.add(structure.guardian.id);
    return structure;
  }

  public handleBlockPlaced(tileX: number, tileY: number, blockId: number, facing: 'left' | 'right'): void {
    const trapType = blockIdToTrapType(blockId);
    if (!trapType) {
      return;
    }
    const key = makeDungeonTileKey(tileX, tileY);
    this.disabledTrapKeys.delete(key);
    this.traps.set(
      key,
      createTrapRuntimeState({
        key,
        type: trapType,
        tileX,
        tileY,
        direction: facing === 'left' ? -1 : 1,
        dungeonId: null,
        disabled: false,
      })
    );
  }

  public handleBlockMined(tileX: number, tileY: number, blockId: number): boolean {
    const trapType = blockIdToTrapType(blockId);
    if (!trapType) {
      return false;
    }
    const key = makeDungeonTileKey(tileX, tileY);
    this.disabledTrapKeys.add(key);
    const existing = this.traps.get(key);
    if (existing) {
      existing.disabled = true;
      existing.telegraphRemainingMs = 0;
      existing.activeFlashMs = 0;
    }
    return true;
  }

  public interactRuneAt(tileX: number, tileY: number, world?: WorldData): PuzzleRuneInteractResult | null {
    const key = makeDungeonTileKey(tileX, tileY);
    const info = this.runeLookup.get(key);
    if (!info) {
      return null;
    }
    const progress = this.puzzles.get(info.puzzleId);
    if (!progress) {
      return null;
    }
    const result = interactWithPuzzleRune(progress, info.runeIndex);
    this.puzzles.set(info.puzzleId, result.next);
    if (result.next.solved) {
      this.solvedPuzzleIds.add(info.puzzleId);
      const structure = this.structures.find((s) => s.puzzle.id === info.puzzleId);
      if (structure && world) {
        this.unlockStructurePassage(structure, world);
      }
    }
    return result;
  }

  /**
   * v2.1.0: Notifies DungeonSystem whenever a wall lever is toggled in the world.
   * Evaluates 2-switch secret puzzles across Floors 1 & 2 to open Vault Gates & solidify bridges.
   */
  public notifyLeverToggled(
    tileX: number,
    tileY: number,
    isOn: boolean,
    world: WorldData
  ): boolean {
    const key = makeDungeonTileKey(tileX, tileY);
    for (const s of this.structures) {
      if (!s.secretSwitches || s.secretSwitches.length === 0) {
        continue;
      }
      const matched = s.secretSwitches.find((sw) => sw.key === key);
      if (!matched) {
        continue;
      }

      if (isOn) {
        this.activatedSwitchKeys.add(key);
      } else {
        this.activatedSwitchKeys.delete(key);
      }

      const states = s.secretSwitches.map((sw) => this.activatedSwitchKeys.has(sw.key));
      const evaluation = evaluateDualSwitchPuzzle(states);

      if (evaluation.solved) {
        this.unlockStructurePassage(s, world);
        this.callbacks.onTriggerDungeonWire?.(tileX, tileY, 0x38bdf8);
        this.callbacks.onDungeonNotice?.(
          `⚙️ Çift Şalter Bulmacası Çözüldü! ${s.name} kasa kapısı ve köprüsü açıldı!`,
          'success'
        );
      } else if (isOn) {
        this.callbacks.onDungeonNotice?.(
          `⚙️ Gizli Şalter Aktif (${evaluation.activeCount}/${evaluation.totalCount}) — Diğer kattaki şalteri bul!`,
          'info'
        );
      }
      return true;
    }
    return false;
  }

  /**
   * v2.1.0: Evaluates an elemental melee/spell/projectile strike against v2 Element Rune Seals.
   */
  public handleElementalStrikeAt(
    worldX: number,
    worldY: number,
    radiusPx: number,
    damageType: DamageType,
    world: WorldData
  ): boolean {
    let hitAny = false;
    for (const s of this.structures) {
      const seal = s.elementSeal;
      if (!seal || this.activatedRuneSealKeys.has(seal.key)) {
        continue;
      }
      const sealCx = (seal.tileX + 0.5) * TILE_SIZE;
      const sealCy = (seal.tileY + 0.5) * TILE_SIZE;
      const dist = Math.hypot(worldX - sealCx, worldY - sealCy);
      if (dist > radiusPx + TILE_SIZE * 0.85) {
        continue;
      }

      hitAny = true;
      const res = evaluateElementRuneHit(seal.element, damageType, (s.dungeonVersion ?? 1) >= 3);
      if (res.activated) {
        this.activatedRuneSealKeys.add(seal.key);
        this.unlockStructurePassage(s, world);
        this.callbacks.onTriggerDungeonWire?.(
          seal.tileX,
          seal.tileY,
          ELEMENT_SEAL_COLORS[seal.element]
        );
        this.callbacks.onElementSealVfx?.(seal.tileX, seal.tileY, seal.element, true);
        this.callbacks.onDungeonNotice?.(res.noticeMessage, 'success');
      } else if (this.clockMs - this.lastSealMismatchNoticeMs >= SEAL_MISMATCH_NOTICE_COOLDOWN_MS) {
        this.lastSealMismatchNoticeMs = this.clockMs;
        this.callbacks.onElementSealVfx?.(seal.tileX, seal.tileY, seal.element, false);
        this.callbacks.onDungeonNotice?.(res.noticeMessage, 'warning');
      }
    }
    return hitAny;
  }

  /**
   * v2.1.0: Exposes active unactivated Element Rune Seals as projectile hit targets so elemental
   * arrows, staff orbs, and spell bolts activate seals seamlessly.
   */
  public getElementSealProjectileTargets(world: WorldData): ProjectileHitTarget[] {
    const targets: ProjectileHitTarget[] = [];
    for (const s of this.structures) {
      const seal = s.elementSeal;
      if (!seal || this.activatedRuneSealKeys.has(seal.key)) {
        continue;
      }
      if (!world.inBounds(seal.tileX, seal.tileY)) {
        continue;
      }
      if (world.getFg(seal.tileX, seal.tileY) !== BLOCK_ID.ELEMENT_RUNE_SEAL) {
        continue;
      }
      targets.push({
        id: `element_seal_${seal.key}`,
        x: (seal.tileX + 0.5) * TILE_SIZE,
        y: (seal.tileY + 0.5) * TILE_SIZE,
        radiusPx: 11,
        onProjectileHit: (hit) => {
          this.handleElementalStrikeAt(
            (seal.tileX + 0.5) * TILE_SIZE,
            (seal.tileY + 0.5) * TILE_SIZE,
            14,
            hit.damageType,
            world
          );
        },
      });
    }
    return targets;
  }

  /**
   * v2.1.0: Resets any active ambush room on player death (opens locked gates & despawns wave mobs)
   * so the player can never be soft-locked.
   */
  public handlePlayerDeath(world: WorldData): boolean {
    let anyReset = false;
    for (const s of this.structures) {
      if (!s.ambushZone) {
        continue;
      }
      const state = this.ambushStates.get(s.id);
      if (!state) {
        continue;
      }
      const res = resetAmbushOnPlayerDeath(state);
      if (res.gateAction === 'open' || res.shouldDespawnAmbushEnemies) {
        this.ambushStates.set(s.id, res.next);
        if (res.gateAction === 'open') {
          this.setVaultGateTiles(s.ambushZone.gateTiles, true, world);
        }
        if (res.shouldDespawnAmbushEnemies) {
          this.callbacks.onDespawnAmbushEnemies?.(s.id);
        }
        anyReset = true;
      }
    }
    return anyReset;
  }

  private unlockStructurePassage(structure: DungeonStructureData, world: WorldData): void {
    if (structure.vaultGates && structure.vaultGates.length > 0) {
      this.setVaultGateTiles(structure.vaultGates, true, world);
    }
    if (structure.bridgeTiles && structure.bridgeTiles.length > 0) {
      for (const bt of structure.bridgeTiles) {
        if (!world.inBounds(bt.x, bt.y)) {
          continue;
        }
        const cur = world.getFg(bt.x, bt.y);
        if (cur === BLOCK_ID.MECHANICAL_BRIDGE_OPEN) {
          this.callbacks.onSwapDungeonBlock?.(
            bt.x,
            bt.y,
            BLOCK_ID.MECHANICAL_BRIDGE_OPEN,
            BLOCK_ID.MECHANICAL_BRIDGE_SOLID
          );
        }
      }
    }
  }

  private setVaultGateTiles(
    tiles: readonly { readonly x: number; readonly y: number }[],
    open: boolean,
    world: WorldData
  ): void {
    const targetId = open ? BLOCK_ID.DUNGEON_VAULT_GATE_OPEN : BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED;
    for (const tile of tiles) {
      if (!world.inBounds(tile.x, tile.y)) {
        continue;
      }
      const current = world.getFg(tile.x, tile.y);
      if (
        current !== targetId &&
        (current === BLOCK_ID.DUNGEON_VAULT_GATE_CLOSED ||
          current === BLOCK_ID.DUNGEON_VAULT_GATE_OPEN ||
          current === BLOCK_ID.AIR)
      ) {
        this.callbacks.onSwapDungeonBlock?.(tile.x, tile.y, current, targetId);
      }
    }
  }

  public solveNearestPuzzleForDev(
    playerTileX: number,
    playerTileY: number,
    world?: WorldData
  ): DungeonStructureData | null {
    let best: DungeonStructureData | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const s of this.structures) {
      const dist = Math.hypot(playerTileX - s.chest.tileX, playerTileY - s.chest.tileY);
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
      }
    }
    if (!best) {
      return null;
    }
    this.solvedPuzzleIds.add(best.puzzle.id);
    this.puzzles.set(
      best.puzzle.id,
      createPuzzleProgress(
        best.puzzle.id,
        best.puzzle.mode,
        best.puzzle.runes.length,
        true,
        best.puzzle.sequenceOrder
      )
    );
    if (best.elementSeal) {
      this.activatedRuneSealKeys.add(best.elementSeal.key);
    }
    if (best.secretSwitches) {
      for (const sw of best.secretSwitches) {
        this.activatedSwitchKeys.add(sw.key);
      }
    }
    if (world) {
      this.unlockStructurePassage(best, world);
    }
    return best;
  }

  public update(
    dtMs: number,
    world: WorldData,
    playerTileX: number,
    playerTileY: number,
    playerAlive: boolean
  ): boolean {
    let stateChanged = false;
    this.clockMs += Math.max(0, dtMs);

    // 1. Dungeon Discovery, Guardian Proximity Spawning & v2 Ambush Chamber Encounters
    for (const s of this.structures) {
      const centerDist = Math.hypot(
        playerTileX - (s.bounds.x + s.bounds.width / 2),
        playerTileY - (s.bounds.y + s.bounds.height / 2)
      );
      if (centerDist <= DISCOVERY_RADIUS_TILES && !this.discoveredDungeonIds.has(s.id)) {
        this.discoveredDungeonIds.add(s.id);
        this.callbacks.onDungeonDiscovered(s);
        stateChanged = true;
      }

      if (
        playerAlive &&
        !this.defeatedGuardianIds.has(s.guardian.id) &&
        !this.activeGuardianDungeonIds.has(s.id)
      ) {
        const gDist = Math.hypot(
          playerTileX - s.guardian.tileX,
          playerTileY - s.guardian.tileY
        );
        if (gDist <= GUARDIAN_TRIGGER_RADIUS_TILES) {
          const spawned = this.callbacks.onSpawnGuardian({
            dungeonId: s.id,
            dungeonName: s.name,
            guardianId: s.guardian.id,
            enemyId: s.guardian.enemyId,
            displayName: s.guardian.displayName,
            tileX: s.guardian.tileX,
            tileY: s.guardian.tileY,
          });
          if (spawned) {
            this.activeGuardianDungeonIds.add(s.id);
          }
        }
      }

      // v3.6.3: Announce distributed shuffled rune seal order hint when player enters v4 dungeon
      if (
        s.dungeonVersion === 4 &&
        s.puzzle.sequenceOrder &&
        !this.solvedPuzzleIds.has(s.puzzle.id) &&
        !this.announcedHintDungeonIds.has(s.id)
      ) {
        const insideDungeon =
          playerTileX >= s.bounds.x - 1 &&
          playerTileX <= s.bounds.x + s.bounds.width + 1 &&
          playerTileY >= s.bounds.y - 1 &&
          playerTileY <= s.bounds.y + s.bounds.height + 1;
        if (insideDungeon) {
          this.announcedHintDungeonIds.add(s.id);
          this.callbacks.onDungeonNotice?.(
            formatRuneOrderHint(s.puzzle.sequenceOrder),
            'info'
          );
        }
      }

      // v3.6.3: Spawn multi-room dungeon enemies as the player explores different floors/chambers
      if (playerAlive && s.roomEnemies && s.roomEnemies.length > 0) {
        for (const mob of s.roomEnemies) {
          if (this.spawnedRoomEnemyIds.has(mob.id)) {
            continue;
          }
          const mobDist = Math.hypot(playerTileX - mob.tileX, playerTileY - mob.tileY);
          if (mobDist <= 13) {
            const spawned = this.callbacks.onSpawnRoomEnemy?.({
              dungeonId: s.id,
              roomId: mob.roomId,
              enemyId: mob.enemyId,
              tileX: mob.tileX,
              tileY: mob.tileY,
              isElite: Boolean(mob.isElite),
            });
            if (spawned) {
              this.spawnedRoomEnemyIds.add(mob.id);
            }
          }
        }
      }

      // v2.1.0 Ambush Room 2-Wave State Machine
      if (s.ambushZone) {
        const ambush = s.ambushZone;
        const currentState = this.ambushStates.get(s.id) ?? createInitialAmbushState(this.clearedDungeonIds.has(s.id));

        if (currentState.phase === 'idle' && playerAlive) {
          const b = ambush.roomBounds;
          const insideAmbush =
            playerTileX >= b.x + 1 &&
            playerTileX <= b.x + b.width - 2.6 &&
            playerTileY >= b.y &&
            playerTileY <= b.y + b.height;
          if (insideAmbush) {
            const entry = triggerAmbushEntry(currentState, ambush.wave1EnemyIds.length);
            this.ambushStates.set(s.id, entry.next);
            if (entry.gateAction === 'close') {
              this.setVaultGateTiles(ambush.gateTiles, false, world);
            }
            if (entry.shouldSpawnWave === 1) {
              this.spawnAmbushWave(s.id, ambush.wave1EnemyIds, ambush.spawnTiles, false);
              this.callbacks.onDungeonNotice?.(
                `⚔️ Zindan Pususu Başladı! Dalga 1/2 (${ambush.wave1EnemyIds.length} düşman)`,
                'warning'
              );
            }
            stateChanged = true;
          }
        } else if (currentState.phase === 'wave_1' || currentState.phase === 'wave_2') {
          const aliveCount = this.callbacks.onCountAmbushEnemies?.(s.id) ?? 0;
          const stepped = stepAmbushEncounter(currentState, aliveCount, ambush.wave2EnemyIds.length);
          const changed =
            stepped.next.phase !== currentState.phase ||
            stepped.next.remainingEnemies !== currentState.remainingEnemies;
          this.ambushStates.set(s.id, stepped.next);

          if (stepped.shouldSpawnWave === 2) {
            this.spawnAmbushWave(s.id, ambush.wave2EnemyIds, ambush.spawnTiles, true);
            this.callbacks.onDungeonNotice?.(
              `⚔️ Pusu Dalga 2/2! Son muhafızlar geliyor!`,
              'warning'
            );
            stateChanged = true;
          } else if (stepped.justCleared) {
            this.clearedDungeonIds.add(s.id);
            this.solvedPuzzleIds.add(s.puzzle.id);
            this.puzzles.set(
              s.puzzle.id,
              createPuzzleProgress(
                s.puzzle.id,
                s.puzzle.mode,
                s.puzzle.runes.length,
                true,
                s.puzzle.sequenceOrder
              )
            );
            if (stepped.gateAction === 'open') {
              this.setVaultGateTiles(ambush.gateTiles, true, world);
            }
            this.callbacks.onAmbushCleared?.(s);
            this.callbacks.onDungeonNotice?.(
              `🏆 Zindan Odası Temizlendi! ${s.name} Hazine Sandığı Açıldı!`,
              'success'
            );
            stateChanged = true;
          } else if (changed) {
            stateChanged = true;
          }
        }
      }
    }

    // 2. v2.1.0 Dungeon Spikes Static Contact Hazard (600ms cooldown + upward knockback)
    if (playerAlive) {
      const checkCoords: readonly [number, number][] = [
        [Math.floor(playerTileX), Math.floor(playerTileY)],
        [Math.floor(playerTileX), Math.floor(playerTileY + 0.65)],
      ];
      for (const [tx, ty] of checkCoords) {
        if (!world.inBounds(tx, ty)) {
          continue;
        }
        if (world.getFg(tx, ty) === BLOCK_ID.DUNGEON_SPIKES) {
          const spikeEval = computeSpikeHazardContact(this.lastSpikeHitAtMs, this.clockMs);
          if (spikeEval.triggered) {
            this.lastSpikeHitAtMs = spikeEval.nextLastHitAtMs;
            const hostStructure = this.structures.find(
              (s) =>
                tx >= s.bounds.x &&
                tx < s.bounds.x + s.bounds.width &&
                ty >= s.bounds.y &&
                ty < s.bounds.y + s.bounds.height
            );
            const scaledSpikeDamage = hostStructure
              ? Math.max(spikeEval.damage, getScaledTrapDamage('spike', hostStructure.kind))
              : spikeEval.damage;
            this.callbacks.onTrapHitPlayer({
              trapType: 'spike',
              label: 'Zindan Dikenleri',
              damage: scaledSpikeDamage,
              damageType: 'physical',
              statusEffectId: 'slow',
              statusDurationMs: 2200,
              statusPower: 2,
              knockbackDirX: playerTileX >= tx + 0.5 ? 1 : -1,
              knockbackVy: spikeEval.knockbackVy,
            });
          }
          break;
        }
      }
    }

    // 3. Active Trap Simulation (only traps within <= 24 tiles of player)
    for (const trap of this.traps.values()) {
      if (trap.disabled) {
        continue;
      }
      const dist = Math.hypot(playerTileX - trap.tileX, playerTileY - trap.tileY);
      if (dist > TRAP_ACTIVE_RADIUS_TILES) {
        trap.telegraphRemainingMs = 0;
        continue;
      }

      // Sync if block was removed externally
      if (blockIdToTrapType(world.getFg(trap.tileX, trap.tileY)) !== trap.type) {
        trap.disabled = true;
        this.disabledTrapKeys.add(trap.key);
        continue;
      }

      const step = stepTrapState(trap, dtMs, playerTileX, playerTileY, playerAlive);
      if (step.fired) {
        const cfg = TRAP_CONFIGS[trap.type];
        const hostStructure = trap.dungeonId
          ? this.structures.find((s) => s.id === trap.dungeonId)
          : undefined;
        const scaledDamage = getScaledTrapDamage(trap.type, hostStructure?.kind);
        if (trap.type === 'spike') {
          this.callbacks.onTrapHitPlayer({
            trapType: 'spike',
            label: cfg.label,
            damage: scaledDamage,
            damageType: cfg.damageType,
            statusEffectId: cfg.statusEffectId,
            statusDurationMs: cfg.statusDurationMs,
            statusPower: cfg.statusPower,
            knockbackDirX: playerTileX >= trap.tileX ? 1 : -1,
          });
        } else if (trap.type === 'dart') {
          const originX = (trap.tileX + 0.5 + trap.direction * 0.65) * TILE_SIZE;
          const originY = (trap.tileY + 0.5) * TILE_SIZE;
          this.callbacks.onSpawnTrapProjectile({
            owner: 'enemy',
            kind: 'trap_dart',
            x: originX,
            y: originY,
            vx: trap.direction * 240,
            vy: 0,
            damage: scaledDamage,
            damageType: cfg.damageType,
            isCrit: false,
            label: cfg.label,
            sourceName: cfg.label,
            statusEffectId: cfg.statusEffectId,
            statusDurationMs: cfg.statusDurationMs,
            statusPower: cfg.statusPower,
          });
        } else if (trap.type === 'flame') {
          if (isPlayerInFlameBurstArea(trap, playerTileX, playerTileY)) {
            this.callbacks.onTrapHitPlayer({
              trapType: 'flame',
              label: cfg.label,
              damage: scaledDamage,
              damageType: cfg.damageType,
              statusEffectId: cfg.statusEffectId,
              statusDurationMs: cfg.statusDurationMs,
              statusPower: cfg.statusPower,
              knockbackDirX: playerTileX >= trap.tileX ? 1 : -1,
            });
          }
        }
      }
    }

    // 4. Render Lightweight World Overlays (Rune Glows, Element Seals, Lock Indicator, Traps)
    this.renderOverlays(playerTileX, playerTileY);

    return stateChanged;
  }

  private spawnAmbushWave(
    dungeonId: string,
    enemyIds: readonly string[],
    spawnTiles: readonly { readonly x: number; readonly y: number }[],
    promoteLastToElite: boolean
  ): void {
    if (spawnTiles.length === 0) {
      return;
    }
    for (let i = 0; i < enemyIds.length; i += 1) {
      const tile = spawnTiles[i % spawnTiles.length];
      const isElite = promoteLastToElite && i === enemyIds.length - 1;
      this.callbacks.onSpawnAmbushEnemy?.({
        dungeonId,
        enemyId: enemyIds[i],
        tileX: tile.x,
        tileY: tile.y,
        isElite,
      });
    }
  }

  /**
   * v1.9.0: Fires a dart or flame trap immediately when triggered by a wiring signal.
   * Registers player-placed or dungeon traps lazily if not already tracked.
   */
  public triggerTrapAt(
    tileX: number,
    tileY: number,
    world: WorldData,
    playerTileX: number,
    playerTileY: number,
    playerAlive: boolean
  ): boolean {
    if (!world.inBounds(tileX, tileY)) {
      return false;
    }
    const fgId = world.getFg(tileX, tileY);
    const trapType = blockIdToTrapType(fgId);
    if (trapType !== 'dart' && trapType !== 'flame') {
      return false;
    }

    const key = makeDungeonTileKey(tileX, tileY);
    let trap = this.traps.get(key);
    if (!trap) {
      const facingDir: -1 | 1 =
        world.inBounds(tileX + 1, tileY) && world.getFg(tileX + 1, tileY) === BLOCK_ID.AIR
          ? 1
          : -1;
      trap = createTrapRuntimeState({
        key,
        type: trapType,
        tileX,
        tileY,
        direction: facingDir,
        dungeonId: null,
      });
      this.traps.set(key, trap);
    }
    trap.disabled = false;
    trap.activeFlashMs = 340;
    const cfg = TRAP_CONFIGS[trapType];

    if (trapType === 'dart') {
      const originX = (trap.tileX + 0.5 + trap.direction * 0.65) * TILE_SIZE;
      const originY = (trap.tileY + 0.5) * TILE_SIZE;
      this.callbacks.onSpawnTrapProjectile({
        owner: 'enemy',
        kind: 'trap_dart',
        x: originX,
        y: originY,
        vx: trap.direction * 240,
        vy: 0,
        damage: cfg.damage,
        damageType: cfg.damageType,
        isCrit: false,
        label: cfg.label,
        sourceName: cfg.label,
        statusEffectId: cfg.statusEffectId,
        statusDurationMs: cfg.statusDurationMs,
        statusPower: cfg.statusPower,
      });
      return true;
    }

    if (playerAlive && isPlayerInFlameBurstArea(trap, playerTileX, playerTileY)) {
      this.callbacks.onTrapHitPlayer({
        trapType: 'flame',
        label: cfg.label,
        damage: cfg.damage,
        damageType: cfg.damageType,
        statusEffectId: cfg.statusEffectId,
        statusDurationMs: cfg.statusDurationMs,
        statusPower: cfg.statusPower,
        knockbackDirX: playerTileX >= trap.tileX ? 1 : -1,
      });
    }
    return true;
  }

  private renderOverlays(playerTileX: number, playerTileY: number): void {
    const g = this.overlayGraphics;
    g.clear();

    // Update rune text colors & glow rings
    for (const label of this.runeLabels) {
      const puzzleId = label.getData('puzzleId') as string;
      const runeIndex = label.getData('runeIndex') as number;
      const progress = this.puzzles.get(puzzleId);
      const isLit = progress?.solved || (progress?.activatedIndices.includes(runeIndex) ?? false);
      label.setColor(progress?.solved ? '#4ade80' : isLit ? '#38bdf8' : '#fde68a');
    }

    for (const label of this.sealLabels) {
      const sealKey = label.getData('sealKey') as string;
      const baseColor = label.getData('baseColor') as string;
      label.setColor(this.activatedRuneSealKeys.has(sealKey) ? '#4ade80' : baseColor);
    }

    const pulse = 0.55 + 0.35 * Math.sin(this.clockMs * 0.005);

    for (const s of this.structures) {
      const distToStruct = Math.hypot(
        playerTileX - (s.bounds.x + s.bounds.width / 2),
        playerTileY - (s.bounds.y + s.bounds.height / 2)
      );
      if (distToStruct > TRAP_ACTIVE_RADIUS_TILES + 28) {
        continue;
      }

      const progress = this.puzzles.get(s.puzzle.id);
      for (const rune of s.puzzle.runes) {
        const isLit = progress?.solved || (progress?.activatedIndices.includes(rune.index) ?? false);
        if (isLit) {
          const cx = rune.tileX * TILE_SIZE + TILE_SIZE / 2;
          const cy = rune.tileY * TILE_SIZE + TILE_SIZE / 2;
          const color = progress?.solved ? 0x4ade80 : 0x38bdf8;
          g.lineStyle(1.5, color, 0.9);
          g.strokeCircle(cx, cy, 10);
          g.fillStyle(color, 0.2);
          g.fillCircle(cx, cy, 8);
        }
      }

      // v2.1.0 / v2.6.0 Element Rune Seal glowing aura (v3 adds orbiting elemental motes instead of text labels)
      if (s.elementSeal) {
        const seal = s.elementSeal;
        const sealActivated = this.activatedRuneSealKeys.has(seal.key);
        const cx = (seal.tileX + 0.5) * TILE_SIZE;
        const cy = (seal.tileY + 0.5) * TILE_SIZE;
        const color = sealActivated ? 0x4ade80 : ELEMENT_SEAL_COLORS[seal.element];
        g.lineStyle(1.6, color, sealActivated ? 0.9 : pulse);
        g.strokeCircle(cx, cy, sealActivated ? 11 : 10);
        g.fillStyle(color, sealActivated ? 0.24 : 0.18 * pulse);
        g.fillCircle(cx, cy, 8);
        if ((s.dungeonVersion ?? 1) >= 3 && !sealActivated) {
          const angle = this.clockMs * 0.0032;
          for (let m = 0; m < 3; m += 1) {
            const a = angle + (m * Math.PI * 2) / 3;
            g.fillStyle(color, 0.85);
            g.fillRect(cx + Math.cos(a) * 10 - 1, cy + Math.sin(a) * 10 - 1, 2, 2);
          }
        }
      }

      // v2.6.0 Sealed Temple Entrance Door golden keyhole aura
      if (s.templeEntranceDoors && s.templeEntranceDoors.length > 0 && !this.unlockedTempleDoorIds.has(s.id)) {
        const midDoor = s.templeEntranceDoors[Math.floor(s.templeEntranceDoors.length / 2)];
        const dcx = (midDoor.x + 0.5) * TILE_SIZE;
        const dcy = (midDoor.y + 0.5) * TILE_SIZE;
        g.lineStyle(1.5, 0xfacc15, 0.45 + 0.45 * pulse);
        g.strokeCircle(dcx, dcy, 9);
      }

      // v2.6.0 Locked Boss Vault Chest mystic shimmer
      if (s.bossChest) {
        const opened = this.openedBossChestKeys.has(s.bossChest.key);
        const bcx = (s.bossChest.tileX + 0.5) * TILE_SIZE;
        const bcy = (s.bossChest.tileY + 0.5) * TILE_SIZE;
        g.lineStyle(1.4, opened ? 0x4ade80 : 0xc084fc, opened ? 0.4 : 0.65 + 0.3 * pulse);
        g.strokeCircle(bcx, bcy, 10.5);
      }

      // v2.1.0 Secret Bonus Chest aura
      if (s.secretChest) {
        const opened = this.openedSecretChestKeys.has(s.secretChest.key);
        const scx = (s.secretChest.tileX + 0.5) * TILE_SIZE;
        const scy = (s.secretChest.tileY + 0.5) * TILE_SIZE;
        g.lineStyle(1.2, opened ? 0x4ade80 : 0xfacc15, opened ? 0.45 : 0.85);
        g.strokeCircle(scx, scy, 10);
      }

      // Main Chest lock / unlock aura
      const chestCx = s.chest.tileX * TILE_SIZE + TILE_SIZE / 2;
      const chestCy = s.chest.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (this.openedChestKeys.has(s.chest.key)) {
        g.lineStyle(1, 0x4ade80, 0.5);
        g.strokeRect(s.chest.tileX * TILE_SIZE - 1, s.chest.tileY * TILE_SIZE - 1, TILE_SIZE + 2, TILE_SIZE + 2);
      } else if (progress?.solved || this.clearedDungeonIds.has(s.id)) {
        g.lineStyle(1.5, 0xfacc15, 0.9);
        g.strokeCircle(chestCx, chestCy, 11);
      } else {
        g.lineStyle(1.5, 0xef4444, 0.75);
        g.strokeRect(s.chest.tileX * TILE_SIZE - 1, s.chest.tileY * TILE_SIZE - 1, TILE_SIZE + 2, TILE_SIZE + 2);
      }
    }

    // Trap telegraphs & active flame plumes
    for (const trap of this.traps.values()) {
      if (trap.disabled) {
        continue;
      }
      if (Math.hypot(playerTileX - trap.tileX, playerTileY - trap.tileY) > TRAP_ACTIVE_RADIUS_TILES) {
        continue;
      }
      const px = trap.tileX * TILE_SIZE;
      const py = trap.tileY * TILE_SIZE;

      if (trap.telegraphRemainingMs > 0) {
        const ratio =
          trap.telegraphTotalMs > 0
            ? 1 - trap.telegraphRemainingMs / trap.telegraphTotalMs
            : 1;
        const warnColor = trap.type === 'flame' ? 0xf97316 : 0xfef08a;
        g.lineStyle(2, warnColor, 0.45 + ratio * 0.55);
        g.strokeRect(px - 1, py - 1, TILE_SIZE + 2, TILE_SIZE + 2);

        if (trap.type === 'flame') {
          g.fillStyle(0xf97316, 0.14 + ratio * 0.2);
          g.fillRect(px - 4, py - TILE_SIZE * 3, TILE_SIZE + 8, TILE_SIZE * 3);
        } else if (trap.type === 'dart') {
          g.lineStyle(1.5, 0xfef08a, 0.5);
          g.beginPath();
          g.moveTo(px + TILE_SIZE / 2, py + TILE_SIZE / 2);
          g.lineTo(px + TILE_SIZE / 2 + trap.direction * TILE_SIZE * 6, py + TILE_SIZE / 2);
          g.strokePath();
        }
      } else if (trap.activeFlashMs > 0 && trap.type === 'flame') {
        const alpha = Math.min(1, trap.activeFlashMs / 350);
        g.fillStyle(0xf97316, 0.65 * alpha);
        g.fillRect(px - 2, py - TILE_SIZE * 3, TILE_SIZE + 4, TILE_SIZE * 3);
        g.fillStyle(0xfef08a, 0.75 * alpha);
        g.fillRect(px + 2, py - TILE_SIZE * 2.5, TILE_SIZE - 4, TILE_SIZE * 2.5);
      } else if (trap.activeFlashMs > 0 && trap.type === 'dart') {
        const alpha = Math.min(1, trap.activeFlashMs / 340);
        g.fillStyle(0xfef08a, 0.55 * alpha);
        g.fillCircle(
          px + TILE_SIZE / 2 + trap.direction * (TILE_SIZE * 0.45),
          py + TILE_SIZE / 2,
          5
        );
      } else if (trap.activeFlashMs > 0 && trap.type === 'spike') {
        g.fillStyle(0xef4444, 0.35);
        g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  public getActiveAmbushSnapshot(): DungeonAmbushHudSnapshot | null {
    for (const s of this.structures) {
      const st = this.ambushStates.get(s.id);
      if (st && (st.phase === 'wave_1' || st.phase === 'wave_2')) {
        return {
          dungeonId: s.id,
          dungeonName: s.name,
          wave: st.wave === 2 ? 2 : 1,
          totalWaves: 2,
          remainingEnemies: st.remainingEnemies,
        };
      }
    }
    return null;
  }

  public getSnapshot(): DungeonSnapshot {
    const items: DungeonStructureStatusSnapshot[] = this.structures.map((s) => {
      const progress = this.puzzles.get(s.puzzle.id);
      return {
        id: s.id,
        kind: s.kind,
        name: s.name,
        biomeId: s.biomeId,
        layer: s.layer,
        colorHex: s.colorHex,
        entranceTileX: s.entranceSpawnTile.x,
        entranceTileY: s.entranceSpawnTile.y,
        chestTileX: s.chest.tileX,
        chestTileY: s.chest.tileY,
        discovered: this.discoveredDungeonIds.has(s.id),
        puzzleSolved: this.solvedPuzzleIds.has(s.puzzle.id),
        chestOpened: this.openedChestKeys.has(s.chest.key),
        guardianDefeated: this.defeatedGuardianIds.has(s.guardian.id),
        ambushCleared: this.clearedDungeonIds.has(s.id),
        puzzleMode: s.puzzle.mode,
        puzzleActivatedCount: progress?.activatedIndices.length ?? 0,
        puzzleTotalRunes: s.puzzle.runes.length,
      };
    });

    let activeTrapCount = 0;
    for (const t of this.traps.values()) {
      if (!t.disabled) {
        activeTrapCount += 1;
      }
    }

    const detectedVersion: 1 | 2 | 3 | 4 = this.structures.some((s) => s.dungeonVersion === 4)
      ? 4
      : this.structures.some((s) => s.dungeonVersion === 3)
        ? 3
        : this.structures.some((s) => s.dungeonVersion === 2)
          ? 2
          : 1;

    return {
      structures: items,
      discoveredCount: items.filter((s) => s.discovered).length,
      solvedPuzzleCount: items.filter((s) => s.puzzleSolved).length,
      defeatedGuardianCount: items.filter((s) => s.guardianDefeated).length,
      openedChestCount: items.filter((s) => s.chestOpened).length,
      activeTrapCount,
      dungeonVersion: detectedVersion,
      clearedDungeonCount: this.clearedDungeonIds.size,
      activeAmbush: this.getActiveAmbushSnapshot(),
    };
  }

  public serializeSaveData(): DungeonSaveData {
    return {
      solvedPuzzleIds: Array.from(this.solvedPuzzleIds),
      disabledTrapKeys: Array.from(this.disabledTrapKeys),
      openedChestKeys: Array.from(this.openedChestKeys),
      defeatedGuardianIds: Array.from(this.defeatedGuardianIds),
      discoveredDungeonIds: Array.from(this.discoveredDungeonIds),
      clearedDungeonIds: Array.from(this.clearedDungeonIds),
      activatedSwitchKeys: Array.from(this.activatedSwitchKeys),
      activatedRuneSealKeys: Array.from(this.activatedRuneSealKeys),
      openedSecretChestKeys: Array.from(this.openedSecretChestKeys),
      unlockedTempleDoorIds: Array.from(this.unlockedTempleDoorIds),
      openedBossChestKeys: Array.from(this.openedBossChestKeys),
    };
  }

  public destroy(): void {
    this.overlayGraphics.destroy();
    for (const label of this.runeLabels) {
      label.destroy();
    }
    this.runeLabels.length = 0;
    for (const label of this.sealLabels) {
      label.destroy();
    }
    this.sealLabels.length = 0;
  }
}
