import type { AppEventMap, TypedEventBus } from '../core/EventBus';
import {
  getAllNpcs,
  getNpcById,
  getNpcContextualDialogue,
  TRAVELING_MERCHANT_DEFINITION,
} from '../data/NPCRegistry';
import type {
  BiomeId,
  HouseValidationResult,
  NpcHappinessEvaluation,
  NpcId,
  NpcRoutineState,
  NpcRuntimeState,
  NpcSaveData,
  NpcSaveEntry,
  NpcSnapshot,
  TravelingMerchantState,
  ValidatedHouseRecord,
  WalletData,
} from '../data/types';
import type { CraftingSystem } from './CraftingSystem';
import type { InventorySystem } from './InventorySystem';
import {
  buildNpcShopStock,
  executeBuyFromNpc,
  executeSellToNpc,
  type BuyFromNpcResult,
  type SellToNpcResult,
} from './economyLogic';
import {
  getSettlementTier,
  SETTLEMENT_TIER_LABELS,
  validateHousingRoom,
  type HousingWorldReader,
} from './housingLogic';
import {
  countNearbyNpcNeighbors,
  evaluateNpcHappiness,
} from './npcHappinessLogic';
import type { NpcHomePoint } from './spawnLogic';

export interface NpcEligibilityContext {
  readonly wallet: WalletData;
  readonly defeatedBossIds: readonly string[];
  readonly hasAnvil: boolean;
  readonly hasAlchemyTableOrPotion?: boolean;
  readonly unlockedSpellCount?: number;
  readonly totalEnemiesKilled?: number;
  readonly hasCaughtFishOrRod?: boolean;
}

export interface NpcSnapshotContext extends NpcEligibilityContext {
  readonly isNight: boolean;
  readonly activeMainQuestTitle?: string | null;
  readonly activeMainQuestHint?: string | null;
  readonly travelingMerchant?: TravelingMerchantState;
  readonly nearbyGuardThreats?: number;
  readonly biomeResolver?: (tileX: number, tileY: number) => BiomeId;
  readonly fallbackBiomeId?: BiomeId;
}

interface InternalNpcRecord {
  houseRoomId: string | null;
  homeTileX: number | null;
  homeTileY: number | null;
  currentTileX: number | null;
  currentTileY: number | null;
  routineState: NpcRoutineState;
  shopRemainingByItemId: Record<string, number>;
}

export interface AssignNpcResult {
  readonly ok: boolean;
  readonly reason?: string;
}

export interface TeachRecipeResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly alreadyLearned?: boolean;
}

/**
 * Pure/EventBus-driven Settlement, Housing, NPC & Shop Manager (Phase 6.3 + v3.6.0 Happiness).
 * Decoupled from Phaser so every behavior is deterministic and unit-testable in Node.
 */
export class NPCSystem {
  private readonly bus: TypedEventBus<AppEventMap>;
  private readonly houses = new Map<string, ValidatedHouseRecord>();
  private readonly npcs = new Map<NpcId, InternalNpcRecord>();
  private readonly learnedNpcRecipeIds = new Set<string>();
  private lastRestockDay = 1;
  private lastHousingCheck: HouseValidationResult | null = null;
  private biomeResolver: ((tileX: number, tileY: number) => BiomeId) | null = null;
  private fallbackBiomeId: BiomeId = 'starter_forest';

  public constructor(bus: TypedEventBus<AppEventMap>) {
    this.bus = bus;
    this.initializeNpcRecords();
  }

  public setBiomeResolver(
    resolver: ((tileX: number, tileY: number) => BiomeId) | null,
    fallbackBiomeId: BiomeId = 'starter_forest'
  ): void {
    this.biomeResolver = resolver;
    this.fallbackBiomeId = fallbackBiomeId;
  }

  public getNpcHappiness(
    npcId: NpcId,
    options?: {
      readonly travelingMerchant?: TravelingMerchantState;
      readonly biomeResolver?: (tileX: number, tileY: number) => BiomeId;
      readonly fallbackBiomeId?: BiomeId;
    }
  ): NpcHappinessEvaluation {
    const resolver = options?.biomeResolver ?? this.biomeResolver;
    const fallbackBiome = options?.fallbackBiomeId ?? this.fallbackBiomeId;
    const allCoords: Array<{ readonly id: NpcId; readonly tileX: number | null; readonly tileY: number | null }> = [];
    for (const [id, rec] of this.npcs.entries()) {
      const tx = rec.homeTileX ?? rec.currentTileX;
      const ty = rec.homeTileY ?? rec.currentTileY;
      allCoords.push({ id, tileX: tx, tileY: ty });
    }
    if (options?.travelingMerchant?.active) {
      allCoords.push({
        id: 'traveling_merchant',
        tileX: options.travelingMerchant.tileX,
        tileY: options.travelingMerchant.tileY,
      });
    }

    if (npcId === 'traveling_merchant') {
      const tm = options?.travelingMerchant;
      const tx = tm?.tileX ?? null;
      const ty = tm?.tileY ?? null;
      const biomeId =
        tx !== null && ty !== null && resolver ? resolver(tx, ty) : fallbackBiome;
      const nearby =
        tx !== null && ty !== null
          ? countNearbyNpcNeighbors('traveling_merchant', tx, ty, allCoords)
          : 0;
      return evaluateNpcHappiness('traveling_merchant', biomeId, nearby, Boolean(tm?.active));
    }

    const rec = this.npcs.get(npcId);
    const isHoused = Boolean(rec && rec.houseRoomId !== null);
    const tx = rec ? (rec.homeTileX ?? rec.currentTileX) : null;
    const ty = rec ? (rec.homeTileY ?? rec.currentTileY) : null;
    const biomeId =
      tx !== null && ty !== null && resolver ? resolver(tx, ty) : fallbackBiome;
    const nearby =
      tx !== null && ty !== null ? countNearbyNpcNeighbors(npcId, tx, ty, allCoords) : 0;
    return evaluateNpcHappiness(npcId, biomeId, nearby, isHoused);
  }

  private initializeNpcRecords(): void {
    this.npcs.clear();
    for (const def of getAllNpcs()) {
      const stockMap: Record<string, number> = {};
      for (const offer of def.shopOffers) {
        stockMap[offer.itemId] = offer.maxStock;
      }
      this.npcs.set(def.id, {
        houseRoomId: null,
        homeTileX: null,
        homeTileY: null,
        currentTileX: null,
        currentTileY: null,
        routineState: def.hasShop ? 'working' : 'wandering',
        shopRemainingByItemId: stockMap,
      });
    }
  }

  public reset(): void {
    this.houses.clear();
    this.learnedNpcRecipeIds.clear();
    this.lastRestockDay = 1;
    this.lastHousingCheck = null;
    this.initializeNpcRecords();
  }

  public isNpcHoused(npcId: NpcId): boolean {
    const rec = this.npcs.get(npcId);
    return Boolean(rec && rec.houseRoomId !== null);
  }

  public isNpcEligible(npcId: NpcId, ctx: NpcEligibilityContext): boolean {
    if (this.isNpcHoused(npcId)) {
      return true;
    }
    if (npcId === 'guide') {
      return true;
    }
    if (npcId === 'merchant') {
      return ctx.wallet.copper >= 100 || this.houses.size >= 1;
    }
    if (npcId === 'blacksmith') {
      return ctx.defeatedBossIds.includes('ancient_root_guardian') || ctx.hasAnvil;
    }
    if (npcId === 'alchemist') {
      return Boolean(ctx.hasAlchemyTableOrPotion);
    }
    if (npcId === 'mage') {
      return (
        ctx.defeatedBossIds.includes('ancient_root_guardian') ||
        (ctx.unlockedSpellCount ?? 0) >= 6
      );
    }
    if (npcId === 'guard') {
      return this.getHousedCount() >= 2 || (ctx.totalEnemiesKilled ?? 0) >= 10;
    }
    if (npcId === 'fisherman') {
      return Boolean(ctx.hasCaughtFishOrRod);
    }
    return true;
  }

  public getHousedCount(): number {
    let count = 0;
    for (const rec of this.npcs.values()) {
      if (rec.houseRoomId !== null) {
        count += 1;
      }
    }
    return count;
  }

  public getHousedHomePoints(): NpcHomePoint[] {
    const points: NpcHomePoint[] = [];
    for (const rec of this.npcs.values()) {
      if (rec.houseRoomId !== null && rec.homeTileX !== null && rec.homeTileY !== null) {
        points.push({ tileX: rec.homeTileX, tileY: rec.homeTileY });
      }
    }
    return points;
  }

  public getHousedNpcIds(): NpcId[] {
    const ids: NpcId[] = [];
    for (const [npcId, rec] of this.npcs.entries()) {
      if (rec.houseRoomId !== null) {
        ids.push(npcId);
      }
    }
    return ids;
  }

  public getValidatedHouses(): readonly ValidatedHouseRecord[] {
    return Array.from(this.houses.values());
  }

  /**
   * Runs flood-fill validation at (tileX, tileY) and registers/updates the room if valid.
   */
  public checkAndRegisterHouse(
    world: HousingWorldReader,
    tileX: number,
    tileY: number
  ): HouseValidationResult {
    const result = validateHousingRoom(world, tileX, tileY);
    this.lastHousingCheck = result;

    if (result.valid) {
      const existing = this.houses.get(result.roomId);
      const record: ValidatedHouseRecord = {
        roomId: result.roomId,
        area: result.area,
        bounds: { ...result.bounds },
        homeTileX: result.homeTileX,
        homeTileY: result.homeTileY,
        assignedNpcId: existing?.assignedNpcId ?? null,
      };
      this.houses.set(result.roomId, record);

      if (record.assignedNpcId) {
        const npcRec = this.npcs.get(record.assignedNpcId);
        if (npcRec) {
          npcRec.homeTileX = record.homeTileX;
          npcRec.homeTileY = record.homeTileY;
        }
      }
    }

    return result;
  }

  /**
   * Re-checks registered houses (e.g. after block edits) and unassigns NPCs whose home became invalid.
   */
  public revalidateHouses(world: HousingWorldReader): readonly string[] {
    const evictedNames: string[] = [];
    const currentEntries = Array.from(this.houses.values());

    for (const house of currentEntries) {
      const check = validateHousingRoom(world, house.homeTileX, house.homeTileY);
      if (!check.valid) {
        this.houses.delete(house.roomId);
        if (house.assignedNpcId) {
          const npcRec = this.npcs.get(house.assignedNpcId);
          const npcDef = getNpcById(house.assignedNpcId);
          if (npcRec) {
            npcRec.houseRoomId = null;
            npcRec.homeTileX = null;
            npcRec.homeTileY = null;
            npcRec.currentTileX = null;
            npcRec.currentTileY = null;
          }
          if (npcDef) {
            evictedNames.push(npcDef.name);
          }
        }
        continue;
      }

      if (check.roomId !== house.roomId) {
        this.houses.delete(house.roomId);
        const migrated: ValidatedHouseRecord = {
          roomId: check.roomId,
          area: check.area,
          bounds: { ...check.bounds },
          homeTileX: check.homeTileX,
          homeTileY: check.homeTileY,
          assignedNpcId: house.assignedNpcId,
        };
        this.houses.set(check.roomId, migrated);
        if (house.assignedNpcId) {
          const npcRec = this.npcs.get(house.assignedNpcId);
          if (npcRec) {
            npcRec.houseRoomId = check.roomId;
            npcRec.homeTileX = check.homeTileX;
            npcRec.homeTileY = check.homeTileY;
          }
        }
      }
    }

    return evictedNames;
  }

  public assignNpcToHouse(
    npcId: NpcId,
    roomId: string,
    ctx: NpcEligibilityContext,
    forceEligible: boolean = false
  ): AssignNpcResult {
    const def = getNpcById(npcId);
    const npcRec = this.npcs.get(npcId);
    if (!def || !npcRec) {
      return { ok: false, reason: 'Geçersiz NPC kimliği.' };
    }

    const house = this.houses.get(roomId);
    if (!house) {
      return { ok: false, reason: 'Seçilen geçerli konut bulunamadı.' };
    }

    if (!forceEligible && !this.isNpcEligible(npcId, ctx)) {
      return { ok: false, reason: def.arrivalHint };
    }

    // Already assigned to this exact house
    if (npcRec.houseRoomId === roomId && house.assignedNpcId === npcId) {
      return { ok: true };
    }

    // Vacate NPC's previous house if any
    if (npcRec.houseRoomId && npcRec.houseRoomId !== roomId) {
      const prevHouse = this.houses.get(npcRec.houseRoomId);
      if (prevHouse && prevHouse.assignedNpcId === npcId) {
        this.houses.set(prevHouse.roomId, { ...prevHouse, assignedNpcId: null });
      }
    }

    // Evict previous occupant of target house if different NPC
    if (house.assignedNpcId && house.assignedNpcId !== npcId) {
      const prevNpc = this.npcs.get(house.assignedNpcId);
      if (prevNpc) {
        prevNpc.houseRoomId = null;
        prevNpc.homeTileX = null;
        prevNpc.homeTileY = null;
        prevNpc.currentTileX = null;
        prevNpc.currentTileY = null;
      }
    }

    this.houses.set(roomId, { ...house, assignedNpcId: npcId });
    npcRec.houseRoomId = roomId;
    npcRec.homeTileX = house.homeTileX;
    npcRec.homeTileY = house.homeTileY;
    npcRec.currentTileX = house.homeTileX;
    npcRec.currentTileY = house.homeTileY;

    this.bus.emit('NPC_MOVED_IN', {
      npcId,
      npcName: def.name,
      roomId,
      homeTileX: house.homeTileX,
      homeTileY: house.homeTileY,
    });

    return { ok: true };
  }

  public unassignNpc(npcId: NpcId): boolean {
    const npcRec = this.npcs.get(npcId);
    if (!npcRec || !npcRec.houseRoomId) {
      return false;
    }
    const house = this.houses.get(npcRec.houseRoomId);
    if (house && house.assignedNpcId === npcId) {
      this.houses.set(house.roomId, { ...house, assignedNpcId: null });
    }
    npcRec.houseRoomId = null;
    npcRec.homeTileX = null;
    npcRec.homeTileY = null;
    npcRec.currentTileX = null;
    npcRec.currentTileY = null;
    return true;
  }

  /**
   * Restocks every NPC shop back to maxStock (triggered on DAY_CHANGED or DevTools restock).
   */
  public restockAllShops(day: number): void {
    this.lastRestockDay = Math.max(1, Math.floor(day));
    for (const def of getAllNpcs()) {
      const rec = this.npcs.get(def.id);
      if (!rec) {
        continue;
      }
      const fresh: Record<string, number> = {};
      for (const offer of def.shopOffers) {
        fresh[offer.itemId] = offer.maxStock;
      }
      rec.shopRemainingByItemId = fresh;
    }
  }

  public handleDayChanged(day: number): boolean {
    const normalizedDay = Math.max(1, Math.floor(day));
    if (normalizedDay > this.lastRestockDay) {
      this.restockAllShops(normalizedDay);
      return true;
    }
    return false;
  }

  public buyFromNpc(params: {
    readonly npcId: NpcId;
    readonly itemId: string;
    readonly quantity: number;
    readonly wallet: WalletData;
    readonly inventory: InventorySystem;
    readonly defeatedBossIds: readonly string[];
    readonly travelingMerchant?: TravelingMerchantState;
  }): BuyFromNpcResult {
    if (params.npcId === 'traveling_merchant') {
      if (!params.travelingMerchant?.active) {
        return {
          ok: false,
          reason: 'Gezgin Tüccar şu anda yerleşimde değil.',
          nextWallet: params.wallet,
          nextStock: [],
          totalCostCopper: 0,
          boughtCount: 0,
        };
      }
      const tmHappiness = this.getNpcHappiness('traveling_merchant', {
        travelingMerchant: params.travelingMerchant,
      });
      const stock = buildNpcShopStock(
        'traveling_merchant',
        params.defeatedBossIds,
        params.travelingMerchant.remainingByItemId,
        params.travelingMerchant.offers,
        tmHappiness
      );
      return executeBuyFromNpc({
        npcId: 'traveling_merchant',
        itemId: params.itemId,
        quantity: params.quantity,
        stock,
        wallet: params.wallet,
        inventory: params.inventory,
      });
    }

    const rec = this.npcs.get(params.npcId);
    if (!rec) {
      return {
        ok: false,
        reason: 'NPC bulunamadı.',
        nextWallet: params.wallet,
        nextStock: [],
        totalCostCopper: 0,
        boughtCount: 0,
      };
    }

    const happiness = this.getNpcHappiness(params.npcId, {
      travelingMerchant: params.travelingMerchant,
    });
    const stock = buildNpcShopStock(
      params.npcId,
      params.defeatedBossIds,
      rec.shopRemainingByItemId,
      undefined,
      happiness
    );
    const result = executeBuyFromNpc({
      npcId: params.npcId,
      itemId: params.itemId,
      quantity: params.quantity,
      stock,
      wallet: params.wallet,
      inventory: params.inventory,
    });

    if (result.ok) {
      const updatedMap: Record<string, number> = {};
      for (const entry of result.nextStock) {
        updatedMap[entry.itemId] = entry.remainingStock;
      }
      rec.shopRemainingByItemId = updatedMap;
    }

    return result;
  }

  public sellToNpc(params: {
    readonly npcId: NpcId;
    readonly container: 'hotbar' | 'main';
    readonly slotIndex: number;
    readonly quantity: number;
    readonly wallet: WalletData;
    readonly inventory: InventorySystem;
    readonly travelingMerchant?: TravelingMerchantState;
  }): SellToNpcResult {
    const happiness = this.getNpcHappiness(params.npcId, {
      travelingMerchant: params.travelingMerchant,
    });
    return executeSellToNpc({
      ...params,
      happiness,
    });
  }

  public teachRecipe(
    npcId: NpcId,
    recipeId: string,
    craftingSystem: CraftingSystem
  ): TeachRecipeResult {
    const def = getNpcById(npcId);
    if (!def) {
      return { ok: false, reason: 'NPC bulunamadı.' };
    }
    if (!def.teachesRecipeIds.includes(recipeId)) {
      return { ok: false, reason: 'Bu NPC bu tarifi öğretmiyor.' };
    }
    if (this.learnedNpcRecipeIds.has(recipeId) || craftingSystem.isRecipeUnlocked(recipeId)) {
      this.learnedNpcRecipeIds.add(recipeId);
      return { ok: true, alreadyLearned: true };
    }

    const unlocked = craftingSystem.unlockRecipe(recipeId);
    if (!unlocked) {
      return { ok: false, reason: 'Tarif kilidi açılamadı.' };
    }
    this.learnedNpcRecipeIds.add(recipeId);
    return { ok: true, alreadyLearned: false };
  }

  public hasLearnedRecipe(recipeId: string): boolean {
    return this.learnedNpcRecipeIds.has(recipeId);
  }

  /**
   * Updates daily routine states (daytime working/wandering, nighttime resting, danger sheltering).
   * Service NPCs never permanently die; danger transitions them safely into sheltering.
   */
  public updateRoutineStates(options: {
    readonly isNight: boolean;
    readonly activeBossPresent: boolean;
    readonly threatenedNpcIds?: ReadonlySet<NpcId>;
    readonly guardDefending?: boolean;
    readonly guardRecovering?: boolean;
  }): boolean {
    let changed = false;
    for (const def of getAllNpcs()) {
      const rec = this.npcs.get(def.id);
      if (!rec) {
        continue;
      }

      let nextRoutine: NpcRoutineState;
      if (def.id === 'guard') {
        if (options.guardRecovering) {
          nextRoutine = 'recovering';
        } else if (
          options.guardDefending ||
          options.activeBossPresent ||
          options.threatenedNpcIds?.has('guard')
        ) {
          nextRoutine = 'defending';
        } else {
          // Guard patrols both day and night instead of resting indoors
          nextRoutine = 'wandering';
        }
      } else if (options.activeBossPresent || options.threatenedNpcIds?.has(def.id)) {
        nextRoutine = 'sheltering';
      } else if (options.isNight) {
        nextRoutine = 'resting';
      } else {
        nextRoutine = def.hasShop ? 'working' : 'wandering';
      }

      if (rec.routineState !== nextRoutine) {
        rec.routineState = nextRoutine;
        changed = true;
      }
    }
    return changed;
  }

  public syncLivePositions(
    positions: ReadonlyMap<NpcId, { readonly tileX: number; readonly tileY: number }>
  ): void {
    for (const [npcId, pos] of positions.entries()) {
      const rec = this.npcs.get(npcId);
      if (rec && rec.houseRoomId !== null) {
        rec.currentTileX = pos.tileX;
        rec.currentTileY = pos.tileY;
      }
    }
  }

  public getSnapshot(ctx: NpcSnapshotContext): NpcSnapshot {
    const housedCount = this.getHousedCount();
    const settlementTier = getSettlementTier(housedCount);
    const hasLearnedBlacksmithRecipe = this.learnedNpcRecipeIds.has('recipe_masterwork_ring');
    const hasLearnedAlchemistRecipe = this.learnedNpcRecipeIds.has('recipe_water_breathing_potion');

    const npcStates: NpcRuntimeState[] = getAllNpcs().map((def) => {
      const rec = this.npcs.get(def.id);
      const happiness = this.getNpcHappiness(def.id, {
        travelingMerchant: ctx.travelingMerchant,
        biomeResolver: ctx.biomeResolver,
        fallbackBiomeId: ctx.fallbackBiomeId,
      });
      const shopStock = def.hasShop
        ? buildNpcShopStock(
            def.id,
            ctx.defeatedBossIds,
            rec?.shopRemainingByItemId,
            undefined,
            happiness
          )
        : [];
      const learnedRecipeIds = def.teachesRecipeIds.filter((id) =>
        this.learnedNpcRecipeIds.has(id)
      );

      return {
        id: def.id,
        name: def.name,
        roleTitle: def.roleTitle,
        personality: def.personality,
        personalityLabel: def.personalityLabel,
        accentHex: def.accentHex,
        spriteKey: def.spriteKey,
        eligible: this.isNpcEligible(def.id, ctx),
        arrivalHint: def.arrivalHint,
        housed: Boolean(rec && rec.houseRoomId !== null),
        houseRoomId: rec?.houseRoomId ?? null,
        homeTileX: rec?.homeTileX ?? null,
        homeTileY: rec?.homeTileY ?? null,
        currentTileX: rec?.currentTileX ?? null,
        currentTileY: rec?.currentTileY ?? null,
        routineState: rec?.routineState ?? (def.hasShop ? 'working' : 'wandering'),
        hasShop: def.hasShop,
        shopStock,
        teachesRecipeIds: def.teachesRecipeIds,
        learnedRecipeIds,
        dialogue: getNpcContextualDialogue(def.id, {
          defeatedBossIds: ctx.defeatedBossIds,
          housedCount,
          isNight: ctx.isNight,
          hasLearnedBlacksmithRecipe,
          hasLearnedAlchemistRecipe,
          nearbyGuardThreats: ctx.nearbyGuardThreats ?? 0,
          activeMainQuestTitle: ctx.activeMainQuestTitle,
          activeMainQuestHint: ctx.activeMainQuestHint,
        }),
        happiness,
      };
    });

    const permanentNpcCount = npcStates.length;

    if (ctx.travelingMerchant?.active) {
      const tm = ctx.travelingMerchant;
      const tmDef = TRAVELING_MERCHANT_DEFINITION;
      const tmHappiness = this.getNpcHappiness('traveling_merchant', {
        travelingMerchant: tm,
        biomeResolver: ctx.biomeResolver,
        fallbackBiomeId: ctx.fallbackBiomeId,
      });
      const tmStock = buildNpcShopStock(
        'traveling_merchant',
        ctx.defeatedBossIds,
        tm.remainingByItemId,
        tm.offers,
        tmHappiness
      );
      npcStates.push({
        id: tmDef.id,
        name: tmDef.name,
        roleTitle: tmDef.roleTitle,
        personality: tmDef.personality,
        personalityLabel: tmDef.personalityLabel,
        accentHex: tmDef.accentHex,
        spriteKey: tmDef.spriteKey,
        eligible: true,
        arrivalHint: tmDef.arrivalHint,
        housed: tm.tileX !== null && tm.tileY !== null,
        houseRoomId: null,
        homeTileX: tm.tileX,
        homeTileY: tm.tileY,
        currentTileX: tm.tileX,
        currentTileY: tm.tileY,
        routineState: 'working',
        hasShop: true,
        shopStock: tmStock,
        teachesRecipeIds: tmDef.teachesRecipeIds,
        learnedRecipeIds: [],
        dialogue: getNpcContextualDialogue('traveling_merchant', {
          defeatedBossIds: ctx.defeatedBossIds,
          housedCount,
          isNight: ctx.isNight,
          hasLearnedBlacksmithRecipe,
        }),
        isTemporaryVisitor: true,
        happiness: tmHappiness,
      });
    }

    return {
      houses: Array.from(this.houses.values()).map((h) => ({
        ...h,
        bounds: { ...h.bounds },
      })),
      npcs: npcStates,
      housedCount,
      totalNpcCount: permanentNpcCount,
      settlementTier,
      settlementTierLabel: SETTLEMENT_TIER_LABELS[settlementTier],
      lastRestockDay: this.lastRestockDay,
      lastHousingCheck: this.lastHousingCheck,
    };
  }

  public serializeSaveData(): NpcSaveData {
    const npcEntries: NpcSaveEntry[] = getAllNpcs().map((def) => {
      const rec = this.npcs.get(def.id);
      return {
        id: def.id,
        houseRoomId: rec?.houseRoomId ?? null,
        homeTileX: rec?.homeTileX ?? null,
        homeTileY: rec?.homeTileY ?? null,
        shopRemainingByItemId: rec ? { ...rec.shopRemainingByItemId } : {},
      };
    });

    return {
      houses: Array.from(this.houses.values()).map((h) => ({
        ...h,
        bounds: { ...h.bounds },
      })),
      npcs: npcEntries,
      lastRestockDay: this.lastRestockDay,
      learnedNpcRecipeIds: Array.from(this.learnedNpcRecipeIds),
    };
  }

  public restoreSaveData(
    saveData: NpcSaveData | undefined,
    craftingSystem?: CraftingSystem
  ): void {
    this.reset();
    if (!saveData) {
      return;
    }

    if (typeof saveData.lastRestockDay === 'number' && Number.isFinite(saveData.lastRestockDay)) {
      this.lastRestockDay = Math.max(1, Math.floor(saveData.lastRestockDay));
    }

    if (Array.isArray(saveData.houses)) {
      for (const h of saveData.houses) {
        if (!h || typeof h.roomId !== 'string') {
          continue;
        }
        this.houses.set(h.roomId, {
          roomId: h.roomId,
          area: Math.max(0, Math.floor(h.area)),
          bounds: {
            minX: Math.floor(h.bounds.minX),
            minY: Math.floor(h.bounds.minY),
            maxX: Math.floor(h.bounds.maxX),
            maxY: Math.floor(h.bounds.maxY),
          },
          homeTileX: Math.floor(h.homeTileX),
          homeTileY: Math.floor(h.homeTileY),
          assignedNpcId: h.assignedNpcId ?? null,
        });
      }
    }

    if (Array.isArray(saveData.npcs)) {
      for (const entry of saveData.npcs) {
        const rec = this.npcs.get(entry.id);
        const def = getNpcById(entry.id);
        if (!rec || !def) {
          continue;
        }
        const validRoom =
          entry.houseRoomId !== null && this.houses.has(entry.houseRoomId)
            ? entry.houseRoomId
            : null;
        rec.houseRoomId = validRoom;
        rec.homeTileX = validRoom !== null ? entry.homeTileX : null;
        rec.homeTileY = validRoom !== null ? entry.homeTileY : null;
        rec.currentTileX = rec.homeTileX;
        rec.currentTileY = rec.homeTileY;

        if (validRoom !== null) {
          const house = this.houses.get(validRoom);
          if (house) {
            this.houses.set(validRoom, { ...house, assignedNpcId: entry.id });
          }
        }

        const nextStock: Record<string, number> = {};
        for (const offer of def.shopOffers) {
          const savedQty = entry.shopRemainingByItemId?.[offer.itemId];
          nextStock[offer.itemId] =
            typeof savedQty === 'number' && Number.isFinite(savedQty)
              ? Math.max(0, Math.min(offer.maxStock, Math.floor(savedQty)))
              : offer.maxStock;
        }
        rec.shopRemainingByItemId = nextStock;
      }
    }

    if (Array.isArray(saveData.learnedNpcRecipeIds)) {
      for (const recipeId of saveData.learnedNpcRecipeIds) {
        if (typeof recipeId === 'string' && recipeId.length > 0) {
          this.learnedNpcRecipeIds.add(recipeId);
          craftingSystem?.unlockRecipe(recipeId);
        }
      }
    }
  }
}
