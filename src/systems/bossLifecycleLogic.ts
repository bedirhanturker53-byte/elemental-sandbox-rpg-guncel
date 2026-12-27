/**
 * v4.7.4 Boss Visual & Entity Lifecycle Manager.
 * Pure, framework-agnostic ownership registry that guarantees ZERO ghost boss sprites,
 * containers, segments, tweens, hazards, or projectiles can survive player death, respawn,
 * PT clear, new boss spawn, or world/scene transitions.
 */

export type BossDespawnTrigger =
  | 'player_dead'
  | 'player_respawn'
  | 'out_of_range'
  | 'boss_defeated'
  | 'pt_clear'
  | 'new_spawn'
  | 'world_reset'
  | 'scene_shutdown';

export interface BossLifecycleSnapshot {
  readonly activeBossId: string | null;
  readonly spawnGeneration: number;
  readonly ownedVisualCount: number;
  readonly ownedSegmentCount: number;
  readonly ownedHazardCount: number;
  readonly ownedProjectileCount: number;
  readonly totalDespawns: number;
  readonly lastDespawnTrigger: BossDespawnTrigger | null;
}

export interface BossDespawnReport {
  readonly trigger: BossDespawnTrigger;
  readonly clearedBossId: string | null;
  readonly destroyedVisuals: number;
  readonly clearedSegments: number;
  readonly clearedHazards: number;
  readonly clearedProjectiles: number;
}

export interface BossDespawnHooks {
  readonly destroyRigAndVisuals?: () => void;
  readonly clearHazards?: () => void;
  readonly clearBossProjectiles?: () => number;
}

export class BossLifecycleRegistry {
  private activeBossId: string | null = null;
  private spawnGeneration = 0;
  private readonly ownedVisualIds = new Set<string>();
  private ownedSegmentCount = 0;
  private ownedHazardCount = 0;
  private ownedProjectileCount = 0;
  private totalDespawns = 0;
  private lastDespawnTrigger: BossDespawnTrigger | null = null;

  public registerBossSpawn(
    bossId: string,
    visualIds: ReadonlyArray<string>,
    segmentCount: number
  ): number {
    this.spawnGeneration += 1;
    this.activeBossId = bossId;
    this.ownedVisualIds.clear();
    for (const id of visualIds) {
      this.ownedVisualIds.add(id);
    }
    this.ownedSegmentCount = Math.max(0, segmentCount);
    this.ownedHazardCount = 0;
    this.ownedProjectileCount = 0;
    return this.spawnGeneration;
  }

  public registerVisualObject(visualId: string): void {
    if (!this.activeBossId) return;
    this.ownedVisualIds.add(visualId);
  }

  public syncRuntimeCounts(counts: {
    readonly segments?: number;
    readonly hazards?: number;
    readonly projectiles?: number;
  }): void {
    if (!this.activeBossId) {
      this.ownedSegmentCount = 0;
      this.ownedHazardCount = 0;
      this.ownedProjectileCount = 0;
      return;
    }
    if (counts.segments !== undefined) {
      this.ownedSegmentCount = Math.max(0, counts.segments);
    }
    if (counts.hazards !== undefined) {
      this.ownedHazardCount = Math.max(0, counts.hazards);
    }
    if (counts.projectiles !== undefined) {
      this.ownedProjectileCount = Math.max(0, counts.projectiles);
    }
  }

  /**
   * Re-entrancy guard called right before rendering any boss frame.
   * If the boss died/despawned synchronously mid-tick (e.g. contact damage killed player
   * and triggered handlePlayerDeath -> despawnAllBosses), this returns false so stale
   * local references can NEVER re-enable sprites on screen.
   */
  public canRenderFrame(bossId: string, generation: number): boolean {
    return this.activeBossId !== null && this.activeBossId === bossId && this.spawnGeneration === generation;
  }

  public isBossActive(): boolean {
    return this.activeBossId !== null;
  }

  public getActiveBossId(): string | null {
    return this.activeBossId;
  }

  public getSpawnGeneration(): number {
    return this.spawnGeneration;
  }

  public despawnAllBosses(
    trigger: BossDespawnTrigger,
    hooks?: BossDespawnHooks
  ): BossDespawnReport {
    const clearedBossId = this.activeBossId;
    const destroyedVisuals = this.ownedVisualIds.size;
    const clearedSegments = this.ownedSegmentCount;
    const clearedHazards = this.ownedHazardCount;
    const hookClearedProj = hooks?.clearBossProjectiles?.() ?? 0;
    const clearedProjectiles = Math.max(this.ownedProjectileCount, hookClearedProj);

    // Invalidate generation BEFORE invoking hooks so any re-entrant callbacks immediately fail canRenderFrame
    this.spawnGeneration += 1;
    this.activeBossId = null;
    this.ownedVisualIds.clear();
    this.ownedSegmentCount = 0;
    this.ownedHazardCount = 0;
    this.ownedProjectileCount = 0;
    this.totalDespawns += 1;
    this.lastDespawnTrigger = trigger;

    hooks?.clearHazards?.();
    hooks?.destroyRigAndVisuals?.();

    return {
      trigger,
      clearedBossId,
      destroyedVisuals,
      clearedSegments,
      clearedHazards,
      clearedProjectiles,
    };
  }

  public getSnapshot(): BossLifecycleSnapshot {
    return {
      activeBossId: this.activeBossId,
      spawnGeneration: this.spawnGeneration,
      ownedVisualCount: this.ownedVisualIds.size,
      ownedSegmentCount: this.ownedSegmentCount,
      ownedHazardCount: this.ownedHazardCount,
      ownedProjectileCount: this.ownedProjectileCount,
      totalDespawns: this.totalDespawns,
      lastDespawnTrigger: this.lastDespawnTrigger,
    };
  }
}
