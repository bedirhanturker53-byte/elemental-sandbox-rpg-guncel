import { useEffect, useMemo, useState } from 'react';
import { eventBus } from '../core/EventBus';
import { getElementById } from '../data/ElementRegistry';
import { getItemById, getItemPickaxePower } from '../data/ItemRegistry';
import type {
  CraftingRecipeView,
  CraftingSnapshot,
  InventorySlot,
  InventorySnapshot,
  MaterialPurity,
  RecipeData,
  RecipeStatus,
  StationType,
} from '../data/types';
import { getAccessoryAbilityLines } from '../systems/accessoryAbilityLogic';
import { isStationRequirementMet } from '../systems/craftingLogic';
import {
  ALL_QUALITY_TIERS,
  comparePurityForConsumption,
  formatQualityProbabilityPct,
  getConsumableEffectLines,
  getCraftQualityProbabilities,
  getEffectivePurity,
  getNonDynamicItemSubtitle,
  isDynamicQualityEligible,
  isEquipmentQualityEligible,
  isPurityEligibleItem,
  isPurityEligibleItemId,
  QUALITY_TIER_SPECS,
  shouldShowItemRarityPresentation,
} from '../systems/itemQualityLogic';
import {
  filterCraftingRecipes,
  getRarityVisualMeta,
} from '../systems/uiLogic';
import { PixelIcon } from './PixelIcon';
import { ItemSlotCard } from './components/ItemSlotCard';
import { ItemTooltip } from './components/ItemTooltip';
import { RpgModalShell } from './components/RpgModalShell';

interface CraftingModalProps {
  readonly open?: boolean;
  readonly crafting: CraftingSnapshot;
  readonly inventory?: InventorySnapshot;
  readonly blacksmithLevel?: number;
  readonly initialStationFilter: StationType | 'all' | 'hand';
  readonly onClose: () => void;
}

type StationFilter = StationType | 'all' | 'hand';
type StatusFilter = 'all' | 'craftable' | 'favorites' | 'locked';

const STATION_DISPLAY_NAMES: Readonly<Record<StationType, string>> = {
  workbench: 'Tezgâh',
  furnace: 'Fırın',
  anvil: 'Örs',
  elemental_forge: 'Element Ocağı',
  alchemy_table: 'Simya Masası',
  loom: 'Dokuma Tezgâhı',
  campfire: 'Kamp Ateşi',
  mechanical_workbench: 'Mekanik Tezgâh',
  jewelcrafting_table: 'Mücevher Tezgâhı',
  ancient_forge: 'Kadim Ocak',
  tinkerer_workbench: 'Birleştirme Tezgâhı',
};

function getStationRequirementLabel(recipe: RecipeData): string {
  if (!recipe.requiredStation) {
    return 'Elle Üretim';
  }
  const primary = `${STATION_DISPLAY_NAMES[recipe.requiredStation.type]} Sv.${recipe.requiredStation.minLevel}`;
  if (recipe.alternativeStations && recipe.alternativeStations.length > 0) {
    const alts = recipe.alternativeStations
      .map((s) => `${STATION_DISPLAY_NAMES[s.type]} Sv.${s.minLevel}`)
      .join(' / ');
    return `${primary} (${alts})`;
  }
  return primary;
}

function recipeMatchesStationFilter(recipe: RecipeData, filter: StationFilter): boolean {
  if (filter === 'all') {
    return true;
  }
  if (filter === 'hand') {
    return recipe.requiredStation === null;
  }
  if (recipe.requiredStation?.type === filter) {
    return true;
  }
  return Boolean(recipe.alternativeStations?.some((alt) => alt.type === filter));
}

const STATION_FILTER_OPTIONS: readonly {
  readonly id: StationFilter;
  readonly icon: string;
  readonly label: string;
}[] = [
  { id: 'all', icon: '✦', label: 'Tümü' },
  { id: 'hand', icon: '✋', label: 'Elle' },
  { id: 'workbench', icon: '🪵', label: 'Tezgâh' },
  { id: 'furnace', icon: '🔥', label: 'Fırın' },
  { id: 'anvil', icon: '⚒', label: 'Örs' },
  { id: 'alchemy_table', icon: '⚗', label: 'Simya' },
  { id: 'campfire', icon: '🏕', label: 'Ateş' },
  { id: 'loom', icon: '🧵', label: 'Dokuma' },
  { id: 'elemental_forge', icon: '🌋', label: 'Element' },
  { id: 'mechanical_workbench', icon: '⚙', label: 'Mekanik' },
  { id: 'jewelcrafting_table', icon: '💎', label: 'Mücevher' },
  { id: 'ancient_forge', icon: '🏛', label: 'Kadim' },
  { id: 'tinkerer_workbench', icon: '🔧', label: 'Birleştir' },
];

const CATEGORY_OPTIONS: readonly { readonly id: string; readonly label: string }[] = [
  { id: 'all', label: 'Tüm Kategoriler' },
  { id: 'weapon', label: 'Silahlar' },
  { id: 'tool', label: 'Aletler' },
  { id: 'armor', label: 'Zırhlar' },
  { id: 'accessory', label: 'Aksesuarlar' },
  { id: 'consumable', label: 'İksir & Yemek' },
  { id: 'block', label: 'Bloklar' },
  { id: 'station', label: 'İstasyonlar' },
  { id: 'material', label: 'Malzemeler' },
  { id: 'processed', label: 'İşlenmiş' },
];

const STATUS_BADGE: Readonly<
  Record<RecipeStatus, { readonly label: string; readonly dot: string; readonly text: string }>
> = {
  craftable: { label: 'Üretilebilir', dot: '#4ade80', text: '#86efac' },
  learned: { label: 'Malzeme / İstasyon Eksik', dot: '#f87171', text: '#fca5a5' },
  unavailable: { label: 'İstasyon / Malzeme Gerekli', dot: '#fbbf24', text: '#fde68a' },
  locked: { label: 'Kilitli', dot: '#64748b', text: '#94a3b8' },
};

const UNLOCK_LABELS: Readonly<Record<CraftingRecipeView['recipe']['unlockType'], string>> = {
  starter: 'Başlangıç Tarifi',
  material_discovery: 'Malzeme Keşfiyle Açılır',
  boss_reward: 'Boss Ödülüyle Açılır',
  exploration: 'Keşif / Zindan Kitabıyla Açılır',
  npc: 'NPC Öğretisiyle Açılır',
};

export function CraftingModal({
  open = true,
  crafting: snapshot,
  inventory,
  blacksmithLevel = 1,
  initialStationFilter,
  onClose,
}: CraftingModalProps) {
  const [stationFilter, setStationFilter] = useState<StationFilter>(initialStationFilter);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [showBagPanel, setShowBagPanel] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [materialFilterItemId, setMaterialFilterItemId] = useState<string | null>(null);
  const [showQualityDetails, setShowQualityDetails] = useState<boolean>(false);
  const [hoveredBagSlot, setHoveredBagSlot] = useState<{
    readonly slot: InventorySlot;
    readonly x: number;
    readonly y: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setStationFilter(initialStationFilter);
      setHoveredBagSlot(null);
      setShowQualityDetails(false);
      if (typeof window !== 'undefined') {
        setShowBagPanel(window.innerWidth >= 1024);
      }
    }
  }, [open, initialStationFilter]);

  const canCraftMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const view of snapshot.recipes) {
      map.set(view.recipe.id, view.status === 'craftable');
    }
    return map;
  }, [snapshot.recipes]);

  const recipeViewMap = useMemo(() => {
    const map = new Map<string, CraftingRecipeView>();
    for (const view of snapshot.recipes) {
      map.set(view.recipe.id, view);
    }
    return map;
  }, [snapshot.recipes]);

  const filteredRecipes = useMemo(() => {
    const baseMatched = filterCraftingRecipes(
      snapshot.recipes.map((v) => v.recipe),
      {
        query: searchQuery,
        craftableOnly: statusFilter === 'craftable',
        category: categoryFilter,
        canCraftMap,
        getItemName: (id) => getItemById(id)?.name ?? id,
        getItemDef: getItemById,
      }
    );

    const views: CraftingRecipeView[] = [];
    for (const r of baseMatched) {
      const view = recipeViewMap.get(r.id);
      if (!view) {
        continue;
      }
      if (!recipeMatchesStationFilter(view.recipe, stationFilter)) {
        continue;
      }
      if (statusFilter === 'favorites' && !view.isFavorite) {
        continue;
      }
      if (statusFilter === 'locked' && view.status !== 'locked') {
        continue;
      }
      if (materialFilterItemId) {
        const usesMaterial = view.recipe.ingredients.some((ing) => {
          if (ing.itemId === materialFilterItemId) {
            return true;
          }
          return Boolean(ing.acceptedItemIds?.includes(materialFilterItemId));
        });
        if (!usesMaterial) {
          continue;
        }
      }
      views.push(view);
    }

    const statusRank: Record<RecipeStatus, number> = {
      craftable: 0,
      learned: 1,
      unavailable: 2,
      locked: 3,
    };

    views.sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) {
        return a.isFavorite ? -1 : 1;
      }
      if (statusRank[a.status] !== statusRank[b.status]) {
        return statusRank[a.status] - statusRank[b.status];
      }
      const nameA = getItemById(a.recipe.outputItemId)?.name ?? a.recipe.outputItemId;
      const nameB = getItemById(b.recipe.outputItemId)?.name ?? b.recipe.outputItemId;
      return nameA.localeCompare(nameB, 'tr-TR');
    });

    return views;
  }, [
    snapshot.recipes,
    searchQuery,
    statusFilter,
    categoryFilter,
    stationFilter,
    materialFilterItemId,
    canCraftMap,
    recipeViewMap,
  ]);

  const selectedView = useMemo(() => {
    if (selectedRecipeId) {
      const exact = filteredRecipes.find((v) => v.recipe.id === selectedRecipeId);
      if (exact) {
        return exact;
      }
    }
    return filteredRecipes[0] ?? null;
  }, [filteredRecipes, selectedRecipeId]);

  useEffect(() => {
    if (!selectedView) {
      setQuantity(1);
      return;
    }
    setQuantity((prev) => {
      if (selectedView.maxCraftable <= 0) {
        return 1;
      }
      return Math.max(1, Math.min(prev, selectedView.maxCraftable));
    });
  }, [selectedView?.recipe.id, selectedView?.maxCraftable]);

  const nearbyStationList = useMemo(
    () =>
      Object.entries(snapshot.nearbyStations).filter(
        ([, lvl]) => typeof lvl === 'number' && lvl > 0
      ) as Array<[StationType, number]>,
    [snapshot.nearbyStations]
  );

  const bagSummary = useMemo(() => {
    if (!inventory) {
      return {
        entries: [] as Array<{
          readonly key: string;
          readonly slot: InventorySlot;
          readonly source: 'hotbar' | 'main' | 'oreBag' | 'herbBag';
          readonly index: number;
        }>,
        usedSlots: 0,
        totalSlots: 0,
        pureCount: 0,
        flawlessCount: 0,
        pouchItemCount: 0,
        hasPouches: false,
      };
    }
    const entries: Array<{
      readonly key: string;
      readonly slot: InventorySlot;
      readonly source: 'hotbar' | 'main' | 'oreBag' | 'herbBag';
      readonly index: number;
    }> = [];
    let pureCount = 0;
    let flawlessCount = 0;
    let pouchItemCount = 0;
    const collectFrom = (
      slots: ReadonlyArray<InventorySlot | null> | undefined,
      source: 'hotbar' | 'main' | 'oreBag' | 'herbBag',
      prefix: string
    ) => {
      if (!slots) return;
      for (let i = 0; i < slots.length; i += 1) {
        const s = slots[i];
        if (s && s.count > 0) {
          entries.push({ key: `${prefix}-${i}`, slot: s, source, index: i });
          if (source === 'oreBag' || source === 'herbBag') {
            pouchItemCount += s.count;
          }
          const def = getItemById(s.itemId);
          if (isPurityEligibleItem(def)) {
            if (s.purity === 'pure') pureCount += s.count;
            else if (s.purity === 'flawless') flawlessCount += s.count;
          }
        }
      }
    };
    collectFrom(inventory.hotbar, 'hotbar', 'hb');
    collectFrom(inventory.main, 'main', 'main');
    collectFrom(inventory.oreBagSlots, 'oreBag', 'ore');
    collectFrom(inventory.herbBagSlots, 'herbBag', 'herb');
    const hasPouches = Boolean(
      inventory.equipment.oreBag || inventory.equipment.herbBag || pouchItemCount > 0
    );
    return {
      entries,
      usedSlots: entries.length,
      totalSlots: inventory.hotbar.length + inventory.main.length,
      pureCount,
      flawlessCount,
      pouchItemCount,
      hasPouches,
    };
  }, [inventory]);

  if (!open) {
    return null;
  }

  const outputItem = selectedView ? getItemById(selectedView.recipe.outputItemId) : undefined;
  const outputRarity = selectedView
    ? getRarityVisualMeta(selectedView.recipe.outputRarity ?? outputItem?.baseRarity ?? 'common')
    : null;
  const outputElement = outputItem?.element ? getElementById(outputItem.element) : undefined;
  const outputConsumableEffects = getConsumableEffectLines(outputItem);
  const materialFilterDef = materialFilterItemId ? getItemById(materialFilterItemId) : undefined;

  const canCraftSelected = Boolean(
    selectedView && selectedView.status === 'craftable' && selectedView.maxCraftable >= quantity
  );
  const canCraft5 = Boolean(
    selectedView && selectedView.status === 'craftable' && selectedView.maxCraftable >= 5
  );
  const canCraftMax = Boolean(
    selectedView && selectedView.status === 'craftable' && selectedView.maxCraftable >= 1
  );

  const handleCraftRecipe = (view: CraftingRecipeView, qty: number) => {
    if (view.status !== 'craftable' || view.maxCraftable < qty || qty <= 0) {
      return;
    }
    eventBus.emit('UI_COMMAND', {
      type: 'CRAFT_RECIPE',
      recipeId: view.recipe.id,
      quantity: qty,
    });
  };

  const handleCraft = (qty: number) => {
    if (!selectedView) {
      return;
    }
    handleCraftRecipe(selectedView, qty);
  };

  return (
    <>
    <RpgModalShell
      open={open}
      testId="crafting-modal"
      closeBtnTestId="crafting-close-btn"
      icon={<span className="text-base">⚒</span>}
      title="Üretim & Tarifler"
      accentHex="#4ade80"
      maxWidthClass={showBagPanel && inventory ? 'max-w-6xl' : 'max-w-5xl'}
      heightClass="h-[min(92dvh,680px)] max-h-[92dvh]"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
      onClose={onClose}
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          {inventory && (
            <button
              type="button"
              data-testid="crafting-bag-toggle"
              aria-pressed={showBagPanel}
              onClick={() => setShowBagPanel((prev) => !prev)}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                showBagPanel
                  ? 'border-[#f2b749] bg-[#36260c] text-[#fef08a]'
                  : 'border-[#334155] bg-[#0f172a] text-[#cbd5e1] hover:border-[#60a5fa]'
              }`}
              title="Çantandaki malzemeleri görüntüle ve malzemeye göre tarif filtrele"
            >
              📦 Çanta ({bagSummary.usedSlots}/{bagSummary.totalSlots})
            </button>
          )}
          <span
            data-testid="crafting-unlocked-count"
            className="rounded-md border border-[#2f456b] bg-[#0b1426] px-2.5 py-1 font-mono text-xs font-bold text-[#cbd5e1]"
          >
            {snapshot.unlockedCount}/{snapshot.totalCount}
          </span>
          <button
            type="button"
            data-testid="crafting-purity-preference-toggle"
            onClick={() =>
              eventBus.emit('UI_COMMAND', {
                type: 'CRAFTING_SET_PURITY_PREFERENCE',
                preference:
                  snapshot.purityPreference === 'pure_first'
                    ? 'standard_first'
                    : 'pure_first',
              })
            }
            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
              snapshot.purityPreference === 'pure_first'
                ? 'border-[#38bdf8] bg-[#0d2e42] text-[#bae6fd]'
                : 'border-[#334155] bg-[#0f172a] text-[#cbd5e1]'
            }`}
            title="Cevher/Külçe/Mücevher tüketiminde önce Saf/Kusursuz yoksa Standart mı kullanılacağını seç"
          >
            {snapshot.purityPreference === 'pure_first' ? '✦ Önce Saf' : 'Standart'}
          </button>
          <button
            type="button"
            data-testid="crafting-nearby-chests-toggle"
            onClick={() =>
              eventBus.emit('UI_COMMAND', {
                type: 'CRAFTING_SET_NEARBY_CHESTS',
                enabled: !snapshot.useNearbyChests,
              })
            }
            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
              snapshot.useNearbyChests
                ? 'border-[#34d399] bg-[#10382d] text-[#a7f3d0]'
                : 'border-[#334155] bg-[#0f172a] text-[#94a3b8]'
            }`}
            title="8 blok içindeki sandıklardaki malzemeleri üretimde otomatik kullan"
          >
            📦 Sandık ({snapshot.nearbyChestCount})
          </button>
        </div>
      }
    >
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3 sm:gap-3.5 sm:p-4 ${
          showBagPanel && inventory
            ? 'sm:grid-cols-[1.12fr_1fr] lg:grid-cols-[1.06fr_1fr_0.82fr]'
            : 'sm:grid-cols-[1.12fr_1fr]'
        }`}
      >
        {/* LEFT PANE: Search, Craftable Toggle, Single-Row Scrollable Station Strip & Recipe List */}
        <div
          className={`${
            showBagPanel && inventory ? 'hidden lg:flex' : 'flex'
          } min-h-0 min-w-0 flex-col gap-2.5 overflow-hidden`}
        >
          {/* Search + Craftable Toggle + Category Select */}
          <div className="rpg-subpanel flex shrink-0 flex-col gap-2 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[140px] flex-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#6e87ac]">
                  🔍
                </span>
                <input
                  type="text"
                  data-testid="crafting-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tarif veya eşya ara..."
                  className="w-full rounded-md border border-[#2f456b] bg-[#08101f] py-1.5 pl-8 pr-7 text-xs text-[#e6eefb] placeholder-[#657ea3] focus:border-[#4ade80] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-xs text-[#8ba5c9] hover:text-white"
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                type="button"
                data-testid="status-filter-craftable"
                onClick={() =>
                  setStatusFilter((prev) => (prev === 'craftable' ? 'all' : 'craftable'))
                }
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  statusFilter === 'craftable'
                    ? 'border-[#4ade80] bg-[#103c2e] text-[#a7f3d0]'
                    : 'border-[#2f456b] bg-[#0c1629] text-[#a5bbd9] hover:border-[#4ade80]/70 hover:text-white'
                }`}
              >
                ✓ Üretilebilir
              </button>
            </div>

            {materialFilterItemId && (
              <div
                data-testid="crafting-material-filter-chip"
                className="flex items-center justify-between gap-2 rounded-md border border-[#38bdf8]/75 bg-[#0b253d] px-2.5 py-1.5 text-xs font-bold text-[#bae6fd]"
              >
                <span className="truncate">
                  🔍 Malzeme: {materialFilterDef?.name ?? materialFilterItemId}
                </span>
                <button
                  type="button"
                  data-testid="crafting-clear-material-filter"
                  onClick={() => setMaterialFilterItemId(null)}
                  className="shrink-0 cursor-pointer rounded border border-[#38bdf8]/60 bg-[#081a2c] px-2 py-0.5 text-xs text-white hover:bg-[#133859]"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Secondary Status & Category Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tümü' },
                    { id: 'favorites', label: '★ Favori' },
                    { id: 'locked', label: '🔒 Kilitli' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`status-filter-${st.id}`}
                    onClick={() => setStatusFilter(st.id)}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-xs font-bold ${
                      statusFilter === st.id
                        ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                        : 'border-[#263856] bg-[#0b1324] text-[#94adc9] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <select
                data-testid="crafting-category-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="cursor-pointer rounded-md border border-[#2f456b] bg-[#08101f] px-2 py-1 text-xs font-semibold text-[#dbe7f8] focus:border-[#4ade80] focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Single-Row Horizontally Scrollable Icon + Short Label Station Strip */}
            <div
              data-testid="crafting-station-strip"
              className="rpg-scroll-x flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1"
              title={
                nearbyStationList.length > 0
                  ? `Yakındaki İstasyonlar: ${nearbyStationList
                      .map(([k, lvl]) => `${STATION_DISPLAY_NAMES[k]} Sv.${lvl}`)
                      .join(', ')}`
                  : 'Yakında üretim istasyonu yok (Elle üretim)'
              }
            >
              {STATION_FILTER_OPTIONS.map((opt) => {
                const active = stationFilter === opt.id;
                const nearbyLvl =
                  opt.id !== 'all' && opt.id !== 'hand'
                    ? (snapshot.nearbyStations[opt.id] ?? 0)
                    : 0;
                const isNearby = nearbyLvl > 0;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`station-filter-${opt.id}`}
                    onClick={() => setStationFilter(opt.id)}
                    title={
                      isNearby
                        ? `${opt.label} (Yakında · Sv.${nearbyLvl})`
                        : opt.label
                    }
                    className={`flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#4ade80] bg-[#123d30] text-[#ecfdf5]'
                        : isNearby
                          ? 'border-[#34d399]/60 bg-[#0d2224] text-[#86efac] hover:border-[#4ade80]'
                          : 'border-[#253754] bg-[#0b1324] text-[#8ea6c8] hover:border-[#4c6b9c] hover:text-white'
                    }`}
                  >
                    <span aria-hidden="true">{opt.icon}</span>
                    <span>{opt.label}</span>
                    {isNearby && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#4ade80]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Recipe Rows */}
          <div
            data-testid="crafting-recipe-list"
            className="rpg-subpanel rpg-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2"
          >
            {filteredRecipes.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#7c95ba]">
                Filtreye uygun tarif bulunamadı.
              </div>
            ) : (
              filteredRecipes.map((view) => {
                const item = getItemById(view.recipe.outputItemId);
                const isDynamicQuality = isDynamicQualityEligible(item);
                const showRarity = shouldShowItemRarityPresentation(item);
                const rarity = getRarityVisualMeta(
                  view.recipe.outputRarity ?? item?.baseRarity ?? 'common'
                );
                const rowBorderHex = isDynamicQuality
                  ? '#b89444'
                  : showRarity
                    ? rarity.borderHex
                    : '#3b4f70';
                const rowIconBorderHex = isDynamicQuality
                  ? '#9c7c38'
                  : showRarity
                    ? rarity.borderHex
                    : '#465a7a';
                const rowIconGlowRgba = isDynamicQuality
                  ? 'rgba(212, 169, 78, 0.22)'
                  : showRarity
                    ? rarity.glowRgba
                    : 'rgba(148, 163, 184, 0.08)';
                const rowNameHex = isDynamicQuality
                  ? '#fef3c7'
                  : showRarity
                    ? rarity.textHex
                    : '#f1f5f9';
                const badge = STATUS_BADGE[view.status];
                const isSelected = selectedView?.recipe.id === view.recipe.id;
                const isCraftable = view.status === 'craftable';

                return (
                  <div
                    key={view.recipe.id}
                    role="button"
                    tabIndex={0}
                    data-testid={`recipe-row-${view.recipe.id}`}
                    onClick={() => setSelectedRecipeId(view.recipe.id)}
                    onDoubleClick={() => {
                      if (isCraftable) {
                        handleCraftRecipe(view, 1);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRecipeId(view.recipe.id);
                      }
                    }}
                    style={{
                      borderColor: isSelected
                        ? '#f2b749'
                        : isCraftable
                          ? rowBorderHex
                          : '#22334f',
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1a2b4a]'
                        : isCraftable
                          ? 'bg-[#0e1a30] hover:bg-[#142340]'
                          : 'bg-[#091121] opacity-75 hover:opacity-95'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-[#070e1c]"
                        style={{
                          borderColor: rowIconBorderHex,
                          boxShadow: `inset 0 0 6px ${rowIconGlowRgba}`,
                        }}
                      >
                        {item ? (
                          <PixelIcon
                            iconKey={item.iconKey}
                            size={24}
                            alt={item.name}
                            className={`pixel-icon ${view.status === 'locked' ? 'grayscale opacity-50' : ''}`}
                          />
                        ) : (
                          <span className="text-xs text-[#64748b]">?</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {view.isFavorite && <span className="text-xs text-[#fbbf24]">★</span>}
                          <span
                            className="truncate text-xs font-bold"
                            style={{ color: view.status === 'locked' ? '#94a3b8' : rowNameHex }}
                          >
                            {item?.name ?? view.recipe.outputItemId}
                          </span>
                          {view.recipe.outputCount > 1 && (
                            <span className="font-mono text-xs font-bold text-[#9cb3d4]">
                              ×{view.recipe.outputCount}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-xs text-[#8aa3c7]">
                          {getStationRequirementLabel(view.recipe)}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isCraftable && view.maxCraftable > 0 && (
                        <>
                          <span className="rounded border border-[#34d399]/60 bg-[#0d2f26] px-1.5 py-0.5 font-mono text-xs font-extrabold text-[#86efac]">
                            ×{view.maxCraftable}
                          </span>
                          <button
                            type="button"
                            data-testid={`quick-craft-${view.recipe.id}`}
                            title="Hızlı Üret (1 adet)"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRecipeId(view.recipe.id);
                              handleCraftRecipe(view, 1);
                            }}
                            className="cursor-pointer rounded border border-[#4ade80] bg-[#14532d] px-2 py-0.5 text-xs font-extrabold text-[#dcfce7] transition-colors hover:bg-[#166534]"
                          >
                            +1
                          </button>
                        </>
                      )}
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/60"
                        style={{ backgroundColor: badge.dot }}
                        title={badge.label}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* MIDDLE/RIGHT PANE: Prominent Output Card, Clean Stats, Expandable Quality Summary & Sticky Action Bar */}
        <section
          data-testid="crafting-detail-panel"
          className={`${
            showBagPanel && inventory ? 'hidden lg:flex' : 'flex'
          } rpg-subpanel h-full min-h-0 flex-col overflow-hidden p-3 sm:p-4`}
        >
          {selectedView && outputItem && outputRarity ? (
            <>
              {/* Top Output Header (shrink-0) */}
              {(() => {
                const isOutputDynamic = isDynamicQualityEligible(outputItem);
                const showOutputRarity = shouldShowItemRarityPresentation(outputItem);
                const detailBorderHex = isOutputDynamic
                  ? '#d4a94e'
                  : showOutputRarity
                    ? outputRarity.borderHex
                    : '#465a7a';
                const detailGlowRgba = isOutputDynamic
                  ? 'rgba(212, 169, 78, 0.25)'
                  : showOutputRarity
                    ? outputRarity.glowRgba
                    : 'rgba(148, 163, 184, 0.08)';
                const detailTitleHex = isOutputDynamic
                  ? '#fef3c7'
                  : showOutputRarity
                    ? outputRarity.textHex
                    : '#f1f5f9';
                return (
                  <div className="flex shrink-0 items-start gap-3 border-b border-[#223452] pb-3">
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border-2 bg-[#070e1c] sm:h-16 sm:w-16"
                      style={{
                        borderColor: detailBorderHex,
                        boxShadow: `inset 0 0 14px ${detailGlowRgba}`,
                      }}
                    >
                      <PixelIcon
                        iconKey={outputItem.iconKey}
                        size={40}
                        alt={outputItem.name}
                        className="pixel-icon"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          data-testid="detail-recipe-name"
                          className="truncate text-sm font-extrabold leading-tight sm:text-base"
                          style={{ color: detailTitleHex }}
                        >
                          {outputItem.name}
                          {selectedView.recipe.outputCount > 1
                            ? ` ×${selectedView.recipe.outputCount}`
                            : ''}
                        </h3>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              eventBus.emit('UI_COMMAND', {
                                type: 'CRAFTING_TOGGLE_FAVORITE',
                                recipeId: selectedView.recipe.id,
                              })
                            }
                            title="Favorilere ekle / çıkar"
                            className={`rpg-btn cursor-pointer px-2 py-1 text-xs ${
                              selectedView.isFavorite ? 'border-[#fbbf24] text-[#fbbf24]' : 'text-[#8ba5c9]'
                            }`}
                          >
                            {selectedView.isFavorite ? '★' : '☆'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              eventBus.emit('UI_COMMAND', {
                                type: 'CRAFTING_TOGGLE_TRACK',
                                recipeId: selectedView.recipe.id,
                              })
                            }
                            title="HUD'da takip et"
                            className={`rpg-btn cursor-pointer px-2 py-1 text-xs font-bold ${
                              selectedView.isTracked ? 'border-[#60a5fa] text-[#93c5fd]' : 'text-[#8ba5c9]'
                            }`}
                          >
                            {selectedView.isTracked ? '📌 Takipte' : '📌 Takip'}
                          </button>
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        {isOutputDynamic ? (
                          <span
                            data-testid="crafting-dynamic-quality-badge"
                            className="rounded border border-[#d4a94e]/85 bg-[#2a210f] px-2 py-0.5 font-bold text-[#fde68a]"
                          >
                            ✦ Dinamik Kalite
                          </span>
                        ) : (
                          <span
                            data-testid="crafting-static-rarity-badge"
                            className="rounded border border-[#384d70] bg-[#0b1426] px-2 py-0.5 font-bold text-[#cbd5e1]"
                          >
                            {getNonDynamicItemSubtitle(outputItem, outputElement?.name)}
                          </span>
                        )}
                        {isOutputDynamic && outputElement && (
                          <span
                            className="rounded border px-2 py-0.5 font-bold"
                            style={{
                              borderColor: `${outputElement.colorHex}80`,
                              color: outputElement.colorHex,
                            }}
                          >
                            {outputElement.name}
                          </span>
                        )}
                        <span
                          className="rounded border border-[#2b3f63] bg-[#0a1325] px-2 py-0.5 font-bold"
                          style={{ color: STATUS_BADGE[selectedView.status].text }}
                        >
                          {STATUS_BADGE[selectedView.status].label}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Middle Scrollable Details & Material Slots */}
              <div className="rpg-scroll min-h-0 flex-1 space-y-3 overflow-y-auto py-3 pr-1">
                <p className="text-xs leading-relaxed text-[#cbd8ec] sm:text-sm">
                  {outputItem.description}
                </p>

                {outputConsumableEffects.length > 0 && (
                  <div
                    data-testid="crafting-consumable-effects"
                    className="space-y-1.5 rounded-md border border-[#2a4569] bg-[#091529] px-3 py-2"
                  >
                    {outputConsumableEffects.map((line) => (
                      <div
                        key={`${line.icon}-${line.text}`}
                        className="flex items-center gap-2 text-xs font-bold leading-snug"
                        style={{ color: line.colorHex }}
                      >
                        <span className="shrink-0">{line.icon}</span>
                        <span>{line.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                  {outputItem.baseDamage !== undefined && outputItem.baseDamage > 0 && (
                    <span className="rounded-md border border-[#b91c1c]/60 bg-[#2b1016] px-2 py-1 font-bold text-[#fca5a5]">
                      ⚔ Hasar: {outputItem.baseDamage}
                    </span>
                  )}
                  {getItemPickaxePower(outputItem) > 0 && (
                    <span className="rounded-md border border-[#2563eb]/60 bg-[#0d1e42] px-2 py-1 font-bold text-[#93c5fd]">
                      ⛏ Kazma: %{getItemPickaxePower(outputItem)}
                    </span>
                  )}
                  {outputItem.axePower !== undefined && outputItem.axePower > 0 && (
                    <span className="rounded-md border border-[#15803d]/60 bg-[#0d291c] px-2 py-1 font-bold text-[#86efac]">
                      🪓 Balta: {outputItem.axePower}
                    </span>
                  )}
                  {outputItem.stats?.defense !== undefined && outputItem.stats.defense > 0 && (
                    <span className="rounded-md border border-[#2563eb]/60 bg-[#0d1e42] px-2 py-1 font-bold text-[#93c5fd]">
                      🛡 Savunma: +{outputItem.stats.defense}
                    </span>
                  )}
                  {outputItem.stats?.maxHealth !== undefined && outputItem.stats.maxHealth > 0 && (
                    <span className="rounded-md border border-[#15803d]/60 bg-[#0d291c] px-2 py-1 font-bold text-[#4ade80]">
                      ❤ Can: +{outputItem.stats.maxHealth}
                    </span>
                  )}
                  {outputItem.stats?.maxMana !== undefined && outputItem.stats.maxMana > 0 && (
                    <span className="rounded-md border border-[#2563eb]/60 bg-[#0d1e42] px-2 py-1 font-bold text-[#60a5fa]">
                      ✦ Mana: +{outputItem.stats.maxMana}
                    </span>
                  )}
                  {outputItem.stats?.moveSpeed !== undefined && outputItem.stats.moveSpeed > 0 && (
                    <span className="rounded-md border border-[#0891b2]/60 bg-[#0a2736] px-2 py-1 font-bold text-[#67e8f9]">
                      💨 Hız: +%{Math.round(outputItem.stats.moveSpeed)}
                    </span>
                  )}
                </div>

                {getAccessoryAbilityLines(outputItem).length > 0 && (
                  <div
                    data-testid="crafting-accessory-abilities"
                    className="space-y-1.5 rounded-md border border-[#38bdf8]/60 bg-[#082238]/85 px-3 py-2 text-xs"
                  >
                    {getAccessoryAbilityLines(outputItem).map((line) => (
                      <div key={line} className="flex items-start gap-1.5 leading-snug text-[#bae6fd]">
                        <span className="shrink-0 font-bold text-[#fde047]">✦</span>
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* v4.7.8 Clean Single-Line Quality Summary + Expandable / Hover Kalite Detayı */}
                {isEquipmentQualityEligible(outputItem) && (() => {
                  const previewPurities: MaterialPurity[] = [];
                  if (inventory) {
                    const allInvSlots = [...inventory.main, ...inventory.hotbar];
                    for (const ing of selectedView.recipe.ingredients) {
                      const accepted =
                        ing.acceptedItemIds && ing.acceptedItemIds.length > 0
                          ? ing.acceptedItemIds
                          : [ing.itemId];
                      if (!accepted.some((id) => isPurityEligibleItemId(id))) {
                        continue;
                      }
                      const matching = allInvSlots
                        .filter((s) => s !== null && accepted.includes(s.itemId))
                        .map((s) => ({
                          count: s!.count,
                          purity: getEffectivePurity(s!.purity),
                        }))
                        .sort((a, b) =>
                          comparePurityForConsumption(
                            a.purity,
                            b.purity,
                            snapshot.purityPreference
                          )
                        );
                      let need = ing.count;
                      for (const m of matching) {
                        if (need <= 0) break;
                        const take = Math.min(m.count, need);
                        for (let k = 0; k < take; k += 1) {
                          previewPurities.push(m.purity);
                        }
                        need -= take;
                      }
                    }
                  }
                  const probs = getCraftQualityProbabilities(previewPurities, blacksmithLevel);
                  const rareOrBetterPct =
                    probs.rare + probs.epic + probs.legendary;
                  const qualityTooltipSummary = ALL_QUALITY_TIERS.map(
                    (tier) =>
                      `${QUALITY_TIER_SPECS[tier].label}: ${formatQualityProbabilityPct(probs[tier])} (${QUALITY_TIER_SPECS[tier].sockets} Soket)`
                  ).join(' · ');

                  return (
                    <div
                      data-testid="crafting-quality-preview"
                      className="rounded-md border border-[#f59e0b]/45 bg-[#12192b] px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-bold text-[#fde68a]">
                            ✦ Kalite (Demircilik Sv.{blacksmithLevel})
                          </span>
                          <span className="font-mono font-bold text-[#60a5fa]">
                            Nadir+: {formatQualityProbabilityPct(rareOrBetterPct)}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid="crafting-quality-details-toggle"
                          aria-expanded={showQualityDetails}
                          title={qualityTooltipSummary}
                          onClick={() => setShowQualityDetails((prev) => !prev)}
                          className="cursor-pointer rounded border border-[#f59e0b]/60 bg-[#251b0c] px-2 py-0.5 text-xs font-bold text-[#fde68a] transition-colors hover:border-[#fbbf24] hover:text-white"
                        >
                          Kalite Detayı {showQualityDetails ? '▴' : '▾'}
                        </button>
                      </div>

                      {showQualityDetails && (
                        <div
                          data-testid="crafting-quality-details-popover"
                          className="mt-2 space-y-1.5 border-t border-[#243656] pt-2"
                        >
                          {ALL_QUALITY_TIERS.map((tier) => {
                            const spec = QUALITY_TIER_SPECS[tier];
                            const pct = probs[tier];
                            return (
                              <div
                                key={tier}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span
                                  className="font-bold"
                                  style={{ color: spec.colorHex }}
                                >
                                  {spec.label} ({spec.sockets} Soket)
                                </span>
                                <span className="font-mono font-extrabold text-white">
                                  {formatQualityProbabilityPct(pct)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Station Requirement */}
                <div className="flex items-center justify-between rounded-md border border-[#243656] bg-[#091223] px-3 py-2 text-xs">
                  <span className="text-[#8ba5c9]">Gerekli İstasyon</span>
                  <span
                    className={`font-bold ${
                      isStationRequirementMet(selectedView.recipe, snapshot.nearbyStations)
                        ? 'text-[#86efac]'
                        : 'text-[#fbbf24]'
                    }`}
                  >
                    {getStationRequirementLabel(selectedView.recipe)}
                  </span>
                </div>

                {/* Crisp Green/Red Material Slots */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-bold tracking-wide text-[#9cb3d4]">
                    <span>Gerekli Malzemeler (×{quantity})</span>
                    {selectedView.maxCraftable > 0 && (
                      <span className="font-mono text-[#4ade80]">
                        Maks: {selectedView.maxCraftable}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                    {selectedView.ingredients.map((ing) => {
                      const ingDef = getItemById(ing.itemId);
                      const needed = ing.required * quantity;
                      const enough = ing.available >= needed;
                      return (
                        <div
                          key={ing.itemId}
                          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs ${
                            enough
                              ? 'border-[#22c55e]/60 bg-[#0c291f]'
                              : 'border-[#ef4444]/65 bg-[#2c1118]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {ingDef && (
                              <PixelIcon
                                iconKey={ingDef.iconKey}
                                size={18}
                                alt={ingDef.name}
                                className="pixel-icon shrink-0"
                              />
                            )}
                            <span className="truncate font-semibold text-[#e8eef7]">
                              {ing.labelOverride ?? ingDef?.name ?? ing.itemId}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 font-mono text-xs font-extrabold ${
                              enough ? 'text-[#4ade80]' : 'text-[#fca5a5]'
                            }`}
                          >
                            {ing.available}/{needed}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedView.status === 'locked' && (
                  <div className="rounded-md border border-[#475569] bg-[#11192b] px-3 py-2 text-xs text-[#cbd5e1]">
                    <span className="font-bold text-[#fbbf24]">🔒 Kilitli:</span>{' '}
                    {UNLOCK_LABELS[selectedView.recipe.unlockType]}
                  </div>
                )}
              </div>

              {/* Sticky Bottom Action Bar (shrink-0 — ALWAYS visible without scrolling) */}
              <div
                data-testid="crafting-sticky-footer"
                className="shrink-0 space-y-2 border-t border-[#223452] pt-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#9cb3d4]">Miktar:</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 5, 10].map((q) => (
                      <button
                        key={q}
                        type="button"
                        data-testid={`craft-qty-${q}`}
                        disabled={selectedView.maxCraftable < q}
                        onClick={() => setQuantity(q)}
                        className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                          quantity === q
                            ? 'border-[#4ade80] bg-[#123d30] text-[#ecfdf5]'
                            : 'border-[#2c4063] bg-[#0b1426] text-[#cbd5e1] hover:border-[#60a5fa]'
                        }`}
                      >
                        ×{q}
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="craft-qty-max"
                      disabled={selectedView.maxCraftable <= 0}
                      onClick={() => setQuantity(Math.max(1, selectedView.maxCraftable))}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                        selectedView.maxCraftable > 0 && quantity === selectedView.maxCraftable
                          ? 'border-[#f2b749] bg-[#3b290c] text-[#fef08a]'
                          : 'border-[#2c4063] bg-[#0b1426] text-[#cbd5e1] hover:border-[#f2b749]'
                      }`}
                    >
                      Maks
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-[1.35fr_auto_auto] gap-2">
                  <button
                    type="button"
                    data-testid="craft-execute-btn"
                    disabled={!canCraftSelected}
                    onClick={() => handleCraft(quantity)}
                    className="rpg-btn-emerald cursor-pointer px-3 py-2 text-xs font-extrabold uppercase tracking-wider disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b] disabled:opacity-70"
                  >
                    ⚒ Üret ({quantity * selectedView.recipe.outputCount})
                  </button>
                  <button
                    type="button"
                    data-testid="craft-x5-btn"
                    disabled={!canCraft5}
                    onClick={() => handleCraft(5)}
                    className="rpg-btn-gold cursor-pointer px-3 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b] disabled:opacity-70"
                  >
                    ×5 Üret
                  </button>
                  <button
                    type="button"
                    data-testid="craft-max-btn"
                    disabled={!canCraftMax}
                    onClick={() => handleCraft(selectedView.maxCraftable)}
                    className="rpg-btn cursor-pointer border-[#38bdf8]/75 bg-[#0c2640] px-3 py-2 text-xs font-extrabold text-[#bae6fd] hover:border-[#7dd3fc] hover:bg-[#123659] disabled:cursor-not-allowed disabled:border-[#334155] disabled:bg-[#141d2e] disabled:text-[#64748b] disabled:opacity-70"
                  >
                    Maks Üret
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center py-12 text-sm text-[#7c95ba]">
              İncelemek için soldan bir tarif seç.
            </div>
          )}
        </section>

        {/* OPTIONAL 3RD PANE: Bag & Purity Material Summary Panel */}
        {showBagPanel && inventory && (
          <aside
            data-testid="crafting-bag-panel"
            className="rpg-subpanel col-span-full flex h-full min-h-0 flex-col gap-2.5 overflow-hidden p-3 lg:col-span-1"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#223452] pb-2">
              <h3 className="truncate text-xs font-extrabold text-[#fde68a]">
                📦 Çanta Malzemeleri
              </h3>
              <button
                type="button"
                data-testid="crafting-bag-back-mobile"
                onClick={() => setShowBagPanel(false)}
                className="rpg-btn shrink-0 cursor-pointer px-2.5 py-1 text-xs font-bold lg:hidden"
              >
                ← Tarifler
              </button>
            </div>

            {bagSummary.hasPouches && (
              <div
                data-testid="crafting-pouches-included-badge"
                className="flex shrink-0 items-center justify-between gap-2 rounded-md border border-[#1d4d73] bg-[#081a2c] px-2.5 py-1.5 font-mono text-xs font-bold text-[#7dd3fc]"
              >
                <span>⛏🌿 Çantalar Dahil</span>
                {bagSummary.pouchItemCount > 0 && (
                  <span className="text-[#86efac]">+{bagSummary.pouchItemCount}</span>
                )}
              </div>
            )}

            {(bagSummary.pureCount > 0 || bagSummary.flawlessCount > 0) && (
              <div
                data-testid="crafting-bag-purity-summary"
                className="flex shrink-0 flex-wrap items-center gap-2 rounded-md border border-[#243656] bg-[#091223] px-2.5 py-1.5 font-mono text-xs"
              >
                {bagSummary.pureCount > 0 && (
                  <span className="font-bold text-[#38bdf8]">
                    ✦ {bagSummary.pureCount} Saf
                  </span>
                )}
                {bagSummary.flawlessCount > 0 && (
                  <span className="font-bold text-[#fbbf24]">
                    ★ {bagSummary.flawlessCount} Kusursuz
                  </span>
                )}
              </div>
            )}

            <div className="rpg-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
              {bagSummary.entries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#7c95ba]">
                  Çantanda henüz eşya yok.
                </div>
              ) : (
                <div className="grid grid-cols-5 justify-items-center gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
                  {bagSummary.entries.map((entry) => {
                    const isActiveFilter = materialFilterItemId === entry.slot.itemId;
                    return (
                      <ItemSlotCard
                        key={entry.key}
                        slot={entry.slot}
                        size="sm"
                        selected={isActiveFilter}
                        testId={`crafting-bag-slot-${entry.key}`}
                        onClick={() => {
                          setMaterialFilterItemId((prev) =>
                            prev === entry.slot.itemId ? null : entry.slot.itemId
                          );
                          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                            setShowBagPanel(false);
                          }
                        }}
                        onMouseEnter={(e) =>
                          setHoveredBagSlot({
                            slot: entry.slot,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseMove={(e) =>
                          setHoveredBagSlot({
                            slot: entry.slot,
                            x: e.clientX,
                            y: e.clientY,
                          })
                        }
                        onMouseLeave={() => setHoveredBagSlot(null)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </RpgModalShell>

    {hoveredBagSlot && (
      <ItemTooltip
        slot={hoveredBagSlot.slot}
        anchorX={hoveredBagSlot.x}
        anchorY={hoveredBagSlot.y}
        contextHint="Tıkla: Bu malzemeyi kullanan tarifleri filtrele"
        equipment={inventory?.equipment}
        linkedChestPos={inventory?.linkedChestPos}
        testId="crafting-bag-tooltip"
      />
    )}
    </>
  );
}
